"""A no-data month answer carries the team's published months and the nearest month as verified facts."""
from __future__ import annotations

import json

import pytest

from models.ai_schemas import AiChatRequest, SessionFilterContext
from services.ai.catalog import ai_evidence_cache, describe_period_coverage
from services.ai.orchestrator import PmsAiOrchestrator
from tests.test_ai_flexible_scenarios import _in_memory_db, _multi_department_records, _patch_records


def test_coverage_names_runs_and_the_nearest_month():
    cov = describe_period_coverage(["January 2026", "February 2026", "March 2026", "May 2026", "September 2026", "October 2026"], "July", 2026)
    assert cov == {"published": "January 2026 to March 2026, May 2026, September 2026 and October 2026", "nearest": "May 2026"}
    assert describe_period_coverage(["September 2026"], "February", 2026)["nearest"] == "September 2026"
    assert describe_period_coverage([], "May", 2026) is None
    # ties go to the earlier month, so the answer is stable
    assert describe_period_coverage(["March 2026", "May 2026"], "April", 2026)["nearest"] == "March 2026"


@pytest.mark.parametrize("word,month", [("January", "2026-01"), ("December", "2026-12")])
def test_no_data_month_lists_published_months(monkeypatch, word, month):
    from services.ai.provider_engine import ProviderResponse

    monkeypatch.setenv("PMS_AI_MODEL_LED_PILOT_ENABLED", "true")

    class Planner:
        def generate(self, req):
            return ProviderResponse(
                content=json.dumps({"response_type": "tool_call", "tool_name": "get_kpi_diagnosis",
                                    "tool_arguments": {"team": "Marketing", "metric_id": "overall_score", "period": month}}),
                provider="mock", model="mock-v1", latency_ms=1.0, outcome="success",
            )

    monkeypatch.setattr("services.ai.provider_engine.get_unified_provider_engine", lambda: Planner())
    _patch_records(monkeypatch, _multi_department_records())
    ai_evidence_cache.clear()
    db = _in_memory_db()
    try:
        orch = PmsAiOrchestrator(db, {"role": "Admin", "user_id": "cov-1", "has_unrestricted_team_access": True})
        r = orch.run_chat_turn(AiChatRequest(prompt=f"how did Marketing do in {word} 2026", session_state=SessionFilterContext()))
        text = (r.headline + " " + " ".join(r.narrative_bullets or [])).casefold()
        assert r.outcome == "unavailable_data", (r.outcome, r.headline)
        assert "months with published data" in text and "nearest month" in text, text
    finally:
        db.close()


@pytest.mark.parametrize("prompt", [
    "what is the overall score for Marketing in January 2026",
    "how did Marketing do in March 2026",
    "Marketing score May 2026",
])
def test_every_team_no_data_reply_lists_months_and_the_nearest(monkeypatch, prompt):
    _patch_records(monkeypatch, _multi_department_records())
    ai_evidence_cache.clear()
    db = _in_memory_db()
    try:
        orch = PmsAiOrchestrator(db, {"role": "Admin", "user_id": "cov-2", "has_unrestricted_team_access": True})
        r = orch.run_chat_turn(AiChatRequest(prompt=prompt, session_state=SessionFilterContext(), provider_override="deterministic"))
        text = (r.headline + " " + " ".join(r.narrative_bullets or [])).casefold()
        assert r.outcome == "unavailable_data", (r.outcome, r.headline)
        assert "months with published data" in text and "nearest month" in text, text
        assert "october 2026" in text
    finally:
        db.close()
