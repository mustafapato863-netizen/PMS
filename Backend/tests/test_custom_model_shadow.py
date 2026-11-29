from services.ai import custom_model_shadow as m


def test_default_off(monkeypatch):
    monkeypatch.delenv("PMS_AI_CUSTOM_MODEL", raising=False)
    assert m.mode() == "off"
    assert m.maybe_shadow("q", {"a": 1}, "x") is False


def test_on_value_is_not_enabled(monkeypatch):
    monkeypatch.setenv("PMS_AI_CUSTOM_MODEL", "on")
    assert m.mode() == "off"


def test_shadow_respects_sample_and_cap(monkeypatch):
    monkeypatch.setenv("PMS_AI_CUSTOM_MODEL", "shadow")
    monkeypatch.setenv("PMS_AI_CUSTOM_MODEL_SAMPLE", "0")
    assert m.maybe_shadow("q", {}, "x") is False
    monkeypatch.setenv("PMS_AI_CUSTOM_MODEL_SAMPLE", "1")
    monkeypatch.setenv("PMS_AI_CUSTOM_MODEL_DAILY_CAP", "0")
    assert m.maybe_shadow("q", {}, "x") is False


def test_shadow_never_raises_without_credentials(monkeypatch):
    monkeypatch.setenv("PMS_AI_CUSTOM_MODEL", "shadow")
    monkeypatch.setenv("PMS_AI_CUSTOM_MODEL_SAMPLE", "1")
    monkeypatch.setenv("PMS_AI_CUSTOM_MODEL_DAILY_CAP", "5")
    monkeypatch.delenv("CLOUDFLARE_ACCOUNT_ID", raising=False)
    monkeypatch.delenv("CF_ACCOUNT_ID", raising=False)
    m._run("q", {"score": 96.0}, "live")  # logs an error outcome, does not raise


def test_invented_numbers():
    assert m.invented_numbers("Nadia scored 96.0, rank 1 of 4", "Nadia 96.0") == ["1", "4"]
    assert m.invented_numbers("scored 1,250", "1250") == []


def test_review_cases_wrong_unit_and_question_suggested_number():
    facts = {"scope": "Nadia", "period": "September 2026", "waiting_time_min": 6.2}
    # old metric: both pass with zero invented numbers
    assert m.invented_numbers("Waiting time was 6.2% in September 2026.", str(facts)) == []
    assert m.invented_numbers("It was 10 minutes.", str(facts) + " is it 10 minutes?") == []
    # new metrics catch them
    assert m.percent_unit_mismatch("Waiting time was 6.2% in September 2026.", facts) is True
    assert m.percent_unit_mismatch("Waiting time was 6.2 minutes.", facts) is False
    assert m.invented_vs_facts("It was 10 minutes.", facts) == ["10"]


def test_facts_recalled_counts_numeric_facts_only():
    facts = {"scope": "Nadia", "waiting_time_min": 6.2, "target": 5.0, "met": False}
    assert m.facts_recalled("Nadia: 6.2 minutes vs target 5.", facts) == (2, 2)
    assert m.facts_recalled("Nadia was fine.", facts) == (0, 2)
    assert m.facts_recalled("anything", {"scope": "Nadia"}) == (0, 0)


def test_percent_facts_are_not_flagged():
    assert m.percent_unit_mismatch("Scored 96.0%.", {"overall_score_percent": 96.0}) is False
