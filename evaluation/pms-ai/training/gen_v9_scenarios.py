"""Synthetic training rows for four multi-turn scenario types (v9 additions).

Types: no-data month with the nearest month, twin teams after a clarification,
follow-ups that keep the team-score shape, and per-team month coverage.
Teams are real catalog names; every number, month set and score is synthetic.
No employee names, no real data. The model only phrases the verified facts.
"""
from __future__ import annotations

import json
import random
import sys

SYSTEM = (
    "You are the PMS performance assistant. Use ONLY the verified facts given in the message. "
    "If no verified facts are given, say you need to look the data up and do not state any score, rank or name. "
    "Never invent numbers."
)
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October"]
TEAMS = [
    "Inbound", "Outbound", "Support Positions", "Coding", "Submission", "Re-Submission", "Pre-Approvals IP",
    "Pre-Approvals IP Offshore", "Pre-Approvals OP Dubai", "Marketing", "Pharmacy", "CSR", "Sales", "Finance",
    "Human Resources", "IT", "Offshore Admin & Management", "Quality Management", "CRM", "Nursing", "PMO",
]
TWINS = [("Coding", "Coding EGY"), ("Submission", "Submission EGY"), ("Re-Submission", "Resubmission")]


def _spans(idx: list[int]) -> str:
    """[0,1,2,4] -> 'January to March, May' (2026)."""
    out, i = [], 0
    while i < len(idx):
        j = i
        while j + 1 < len(idx) and idx[j + 1] == idx[j] + 1:
            j += 1
        out.append(MONTHS[idx[i]] if i == j else (f"{MONTHS[idx[i]]} and {MONTHS[idx[j]]}" if j == i + 1 else f"{MONTHS[idx[i]]} to {MONTHS[idx[j]]}"))
        i = j + 1
    return ", ".join(out)


def _coverage(rng: random.Random) -> list[int]:
    start = rng.randint(0, 6)
    end = rng.randint(start, 9)
    idx = list(range(start, end + 1))
    if rng.random() < 0.3 and len(idx) > 3:
        idx.remove(rng.choice(idx[1:-1]))
    return idx


def _row(i: int, cat: str, facts: str, q: str, a: str) -> dict:
    return {
        "messages": [
            {"role": "system", "content": SYSTEM},
            {"role": "user", "content": f"Verified facts: {facts}\n\nQuestion: {q}"},
            {"role": "assistant", "content": a},
        ],
        "meta": {"id": f"v9_{cat}_{i:05d}", "cat": cat, "source": "synthetic", "type": "grounded"},
    }


def nodata_rows(rng: random.Random, n: int) -> list[dict]:
    rows = []
    for i in range(n):
        team = rng.choice(TEAMS)
        cov = _coverage(rng)
        missing = [m for m in range(10) if m not in cov]
        if not missing:
            cov = cov[1:]
            missing = [0]
        m = rng.choice(missing)
        near = min(cov, key=lambda c: (abs(c - m), c))
        asked = f"{MONTHS[m]} 2026"
        q = rng.choice([
            f"how did {team} do in {asked}", f"{team} score {asked}", f"and {MONTHS[m]}?", f"what about {MONTHS[m]} 2026?",
            f"what about the month before? ({team}, {asked})", f"same question for {asked}",
        ])
        facts = (f"No published PMS evaluation records exist for {team} in {asked}. "
                 f"Months with published data for {team}: {_spans(cov)} 2026. The nearest month with data is {MONTHS[near]} 2026.")
        a = (f"There are no published PMS evaluation records for {team} in {asked}, so I have no score to report. "
             f"{team} has published data for {_spans(cov)} 2026, and the nearest month is {MONTHS[near]} 2026. I can look at that month instead.")
        rows.append(_row(i, "nodata_nearest", facts, q, a))
    return rows


def twin_rows(rng: random.Random, n: int) -> list[dict]:
    rows = []
    for i in range(n):
        uae, egy = rng.choice(TWINS)
        month = rng.choice(MONTHS)
        base = uae
        q = rng.choice([
            f"and {month}?", f"what about {month} 2026?", f"{base} {month} 2026", f"how did {base} do in {month} 2026",
            f"and for {base} in the same month?",
        ])
        facts = (f"{base} has separate teams and scorecards for the UAE ({uae}) and Egypt ({egy}). "
                 f"The requested month is {month} 2026. No country was chosen.")
        a = (f"{base} has separate teams and scorecards for the UAE ({uae}) and Egypt ({egy}). "
             f"Which one do you want to see for {month} 2026?")
        rows.append(_row(i, "twin_clarify", facts, q, a))
    return rows


def shape_rows(rng: random.Random, n: int) -> list[dict]:
    rows = []
    for i in range(n):
        team = rng.choice(TEAMS)
        m = rng.randint(1, 9)
        score = round(rng.uniform(55, 99), 1)
        prev = round(rng.uniform(55, 99), 1)
        delta = round(prev - score, 1)  # later month minus earlier month
        q = rng.choice(["and last month?", "what about the month before?", "and the previous month?", "how about last month?"])
        if rng.random() < 0.5:
            facts = f"{team} team Overall Score was {score}% in {MONTHS[m - 1]} 2026."
            a = f"{team} team Overall Score was {score}% in {MONTHS[m - 1]} 2026."
        else:
            facts = (f"{team} team Overall Score was {score}% in {MONTHS[m - 1]} 2026 and {prev}% in {MONTHS[m]} 2026, "
                     f"a change of {delta:+.1f} points.")
            a = (f"{team} scored {score}% in {MONTHS[m - 1]} 2026, compared with {prev}% in {MONTHS[m]} 2026. "
                 f"That is a change of {delta:+.1f} points between the two months.")
        rows.append(_row(i, "followup_shape", facts, q, a))
    return rows


def coverage_rows(rng: random.Random, n: int) -> list[dict]:
    rows = []
    for i in range(n):
        team = rng.choice(TEAMS)
        cov = _coverage(rng)
        q = rng.choice([
            f"which months do you have for {team}", f"what months are available for {team}", f"does {team} have data for all of 2026",
            f"when does {team} data start", f"what is the latest month for {team}",
        ])
        facts = f"Published months for {team} in 2026: {_spans(cov)}."
        if "start" in q:
            a = f"{team} data starts in {MONTHS[cov[0]]} 2026. Published months: {_spans(cov)}."
        elif "latest" in q:
            a = f"The latest published month for {team} is {MONTHS[cov[-1]]} 2026. Published months: {_spans(cov)}."
        else:
            a = f"{team} has published data for {_spans(cov)} 2026."
        rows.append(_row(i, "coverage", facts, q, a))
    return rows


def build(seed: int = 9, per_type: int = 300) -> list[dict]:
    rng = random.Random(seed)
    return nodata_rows(rng, per_type) + twin_rows(rng, per_type) + shape_rows(rng, per_type) + coverage_rows(rng, per_type)


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else "grounded_train_v9_add.jsonl"
    with open(out, "w", encoding="utf-8") as fh:
        for r in build():
            fh.write(json.dumps(r, ensure_ascii=False) + "\n")
