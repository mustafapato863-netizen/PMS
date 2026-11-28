"""The v9 scenario generator is deterministic, synthetic, and every number in an answer is in its facts."""
from __future__ import annotations

import importlib.util
import re
from pathlib import Path

GEN = Path(__file__).resolve().parents[2] / "evaluation" / "pms-ai" / "training" / "gen_v9_scenarios.py"


def _load():
    spec = importlib.util.spec_from_file_location("gen_v9_scenarios", GEN)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_generator_is_deterministic_and_covers_the_four_scenarios():
    gen = _load()
    a, b = gen.build(seed=9, per_type=40), gen.build(seed=9, per_type=40)
    assert a == b
    assert {r["meta"]["cat"] for r in a} == {"nodata_nearest", "twin_clarify", "followup_shape", "coverage"}
    assert all(r["meta"]["source"] == "synthetic" for r in a)


def test_answers_only_use_numbers_from_the_facts():
    gen = _load()
    for r in gen.build(seed=3, per_type=150):
        facts = r["messages"][1]["content"].split("Question:")[0]
        answer = r["messages"][2]["content"]
        nums = set(re.findall(r"\d+(?:\.\d+)?", answer))
        assert nums <= set(re.findall(r"\d+(?:\.\d+)?", facts)), (facts, answer)


def test_change_is_later_month_minus_earlier_month():
    gen = _load()
    for r in gen.shape_rows(__import__("random").Random(1), 100):
        facts = r["messages"][1]["content"]
        m = re.search(r"was ([\d.]+)% in \w+ 2026 and ([\d.]+)% in \w+ 2026, a change of ([+-][\d.]+)", facts)
        if m:
            assert abs((float(m.group(2)) - float(m.group(1))) - float(m.group(3))) < 0.051
