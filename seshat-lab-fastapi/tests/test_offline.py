from itertools import permutations
import socket

import pytest

from app.providers.offline import configured_provider


def test_provider_choice(monkeypatch):
    monkeypatch.delenv("SESHAT_LAB_PROVIDER", raising=False)
    logs = ["cache miss", "INFO retry 4ms", "retry 50ms"]
    first = configured_provider().draft_schema(logs)
    assert first["schema_suggestions"][0]["patterns"] == ["cache miss"]
    monkeypatch.setenv("SESHAT_LAB_PROVIDER", "frequency")
    monkeypatch.setattr(socket, "socket", lambda *args: pytest.fail("network"))
    provider = configured_provider()
    result = provider.draft_schema(logs)
    assert result["matching_examples"] == 2
    assert result["schema_suggestions"][0]["patterns"] == ["retry [duration]"]
    for batch in permutations(logs):
        assert provider.draft_schema(list(batch)) == result
    assert provider.draft_schema(["z", "a"])["schema_suggestions"][0]["patterns"] == ["a"]
    assert provider.draft_schema([])["schema_suggestions"] == []
    for output in (result, provider.review_schema("events: []")):
        assert output["draft_only"] and output["requires_human_review"]
        assert output["provider"] == "frequency"
    monkeypatch.setenv("SESHAT_LAB_PROVIDER", "other")
    with pytest.raises(ValueError):
        configured_provider()
