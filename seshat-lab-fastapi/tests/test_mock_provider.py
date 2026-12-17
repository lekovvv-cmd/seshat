from app.providers.mock import MockProvider
from app.services.unknowns import group_unknowns


def test_group_unknowns_is_deterministic() -> None:
    groups = group_unknowns(["[worker] INFO cache warmup completed", "[api] INFO cache warmup completed"])
    assert groups[0]["normalized_pattern"] == "cache warmup completed"
    assert groups[0]["count"] == 2


def test_group_unknowns_only_strips_leading_log_levels() -> None:
    groups = group_unknowns([" [app] warn retry 42ms", "ERROR retry 7ms", "info panel error", "information"])
    assert groups == [
        {"normalized_pattern": "retry [duration]", "count": 2},
        {"normalized_pattern": "information", "count": 1},
        {"normalized_pattern": "panel error", "count": 1},
    ]


def test_mock_provider_marks_draft_only() -> None:
    payload = MockProvider().draft_schema(["cache warmup completed"])
    assert payload["draft_only"] is True
    assert payload["requires_human_review"] is True
    assert payload["provider"] == "mock"


def test_shared_normalization_examples() -> None:
    import json
    from pathlib import Path
    from app.services.normalization import normalize_unknown

    path = Path(__file__).resolve().parents[2] / "fixtures" / "unknown-patterns.json"
    for line, expected in json.loads(path.read_text(encoding="utf-8")):
        assert normalize_unknown(line) == expected
