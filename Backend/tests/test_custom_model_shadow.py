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


class FakeRedis:
    def __init__(self):
        self.kv, self.h = {}, {}

    def incr(self, k):
        self.kv[k] = self.kv.get(k, 0) + 1
        return self.kv[k]

    def decr(self, k):
        self.kv[k] -= 1

    def expire(self, *a):
        pass

    def hincrby(self, k, f, n):
        self.h.setdefault(k, {})[f] = self.h.get(k, {}).get(f, 0) + n

    def hgetall(self, k):
        return dict(self.h.get(k, {}))


def _shadow_env(monkeypatch, sample="1", cap="100"):
    monkeypatch.setenv("PMS_AI_CUSTOM_MODEL", "shadow")
    monkeypatch.setenv("PMS_AI_CUSTOM_MODEL_SAMPLE", sample)
    monkeypatch.setenv("PMS_AI_CUSTOM_MODEL_DAILY_CAP", cap)
    fake = FakeRedis()
    monkeypatch.setattr(m, "_redis", lambda: fake)
    return fake


def test_shared_cap_is_one_budget_across_workers(monkeypatch):
    _shadow_env(monkeypatch, cap="3")
    # two "workers" share the same Redis, so the cap is 3 in total, not 3 each
    assert [m._take_daily_slot() for _ in range(5)] == [True, True, True, False, False]


def test_cap_falls_back_to_per_process_share_when_redis_down(monkeypatch):
    monkeypatch.setenv("PMS_AI_CUSTOM_MODEL_DAILY_CAP", "10")
    monkeypatch.setenv("WEB_CONCURRENCY", "2")
    monkeypatch.setattr(m, "_redis", lambda: None)
    monkeypatch.setattr(m, "_day", "")
    monkeypatch.setattr(m, "_count", 0)
    assert sum(m._take_daily_slot() for _ in range(9)) == 5


def test_begin_counts_eligible_sampled_and_skipped(monkeypatch):
    fake = _shadow_env(monkeypatch, sample="1", cap="1")
    assert m.begin() is True
    assert m.begin() is False  # cap used
    monkeypatch.setenv("PMS_AI_CUSTOM_MODEL_SAMPLE", "0")
    assert m.begin() is False
    c = m.counts_today()
    assert (c["eligible"], c["sampled"], c["skipped_cap"], c["skipped_sample"]) == (3, 1, 1, 1)


def test_failed_live_turn_is_still_sampled_and_timeouts_stay_in_denominator(monkeypatch):
    _shadow_env(monkeypatch)
    started = []
    monkeypatch.setattr(m.threading, "Thread", lambda target, args, daemon: type("T", (), {"start": lambda self: started.append(args)})())
    sampled = m.begin()  # decided before the live answer exists
    assert m.finish(sampled, "q", {"v": 1}, "deterministic fallback text", "invalid_or_unverified_response") is True
    assert started and started[0][3] == "invalid_or_unverified_response"
    assert m.counts_today()["live_fallback"] == 1

    def boom(_):
        raise TimeoutError("timed out")

    monkeypatch.setattr(m, "_call_model", boom)
    m._run("q", {"v": 1}, "live")
    c = m.counts_today()
    assert c["timeout"] == 1 and c["sampled"] == 1  # timeout counted, not dropped
