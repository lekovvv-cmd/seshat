from app.services.normalization import normalize_unknown


def group_unknowns(logs: list[str]) -> list[dict[str, object]]:
    counts: dict[str, int] = {}
    for log in logs:
        pattern = normalize_unknown(log)
        counts[pattern] = counts.get(pattern, 0) + 1
    return [
        {"normalized_pattern": pattern, "count": count}
        for pattern, count in sorted(counts.items(), key=lambda item: (-item[1], item[0]))
    ]
