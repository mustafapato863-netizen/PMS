import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import build_grounded_sft as b  # noqa: E402

ANS = "Nadia Mansour (H-IN-01 · Specialist) scored 96.0% (Grade A, Rank #1 of 4 in Inbound) in September 2026, up +7.0 pp vs August."


def test_grounded_and_thin_rows_never_leak_extras():
    rows = b.from_score_answer("Nadia score?", ANS, {}, random.Random(1))
    assert [r["meta"]["type"] for r in rows] == ["grounded", "thin"]
    thin = rows[1]
    assert "H-IN-01" not in thin["messages"][2]["content"] and "Rank" not in thin["messages"][2]["content"]
    assert "96.0" in thin["messages"][2]["content"]
    # every number in each target appears in its facts
    for r in rows:
        facts = r["messages"][1]["content"]
        assert b.re.findall(r"\d+(?:\.\d+)?", r["messages"][2]["content"]) and all(n in facts for n in b.re.findall(r"\d+(?:\.\d+)?", r["messages"][2]["content"]))


def test_refusal_has_no_numbers():
    r = b.refusal_for("what is X's score", {}, random.Random(1))
    assert not b.re.search(r"\d", r["messages"][2]["content"])


def test_leak_guard():
    assert b.leak_reasons("mail a.b@x.com", []) == ["email"]
    assert b.leak_reasons("Nadia Mansour did", ["nadia mansour"]) == ["name:nadia mansour"]


import json as _json
import subprocess as _sp

REC = {
    "trace_id": "t1", "reviewer_verified": True,
    "router_training_pair": {"sanitized_prompt": "What was <EMPLOYEE> waiting time in September 2026?", "tool_digest": {"waiting_time_min": 6.2, "period": "September 2026"}},
    "narrative_training_pair": {"headline": "Waiting time was 6.2 minutes in September 2026.", "narrative_bullets": []},
}


def test_reviewed_fields_uses_tool_digest_as_facts_not_the_answer():
    q, facts, ans = b.reviewed_fields(REC)
    assert q.startswith("What was <EMPLOYEE>")
    assert "6.2" in facts and "Waiting time was" not in facts
    assert ans == "Waiting time was 6.2 minutes in September 2026."


def test_reviewed_fields_missing_parts_are_empty():
    assert b.reviewed_fields({"router_training_pair": {}, "narrative_training_pair": None}) == ("", "", "")


def _run(tmp_path, export, *extra):
    f = tmp_path / "e.json"
    f.write_text(_json.dumps(export))
    return _sp.run(["python3", str(Path(b.__file__)), "--out", str(tmp_path / "out"), "--export", str(f), *extra], capture_output=True, text=True)


def test_export_rows_are_built_and_empty_export_fails_loudly(tmp_path):
    ok = _run(tmp_path, {"records": [REC]})
    assert ok.returncode == 0, ok.stderr
    assert "real_export/grounded" in (tmp_path / "out" / "grounded_train.jsonl").read_text() or "real_export" in (tmp_path / "out" / "grounded_train.jsonl").read_text()
    old_format = {"records": [{"trace_id": "t2", "reviewer_verified": True, "narrative_training_pair": {"input": "", "output": ""}}]}
    bad = _run(tmp_path, old_format)
    assert bad.returncode != 0 and "0 real rows" in bad.stderr
    assert _run(tmp_path, old_format, "--allow-empty-export").returncode == 0
