import re


def normalize_unknown(value: str) -> str:
    normalized = re.sub(r"^\[[^\]]+\]\s*", "", value.strip())
    normalized = re.sub(
        r"^(?:TRACE|DEBUG|INFO|WARN(?:ING)?|ERROR|FATAL|CRITICAL)(?:\s+|$)",
        "",
        normalized,
        flags=re.IGNORECASE,
    )
    normalized = re.sub(r"\b\d+ms\b", "[duration]", normalized, flags=re.IGNORECASE)
    normalized = re.sub(r"\b\d+\b", "[number]", normalized)
    normalized = re.sub(r"\s+", " ", normalized.lower()).strip()
    return normalized or "unknown pattern"


def keyword_list(pattern: str) -> list[str]:
    words = re.findall(r"[a-z][a-z0-9_]+", pattern.lower())
    blocked = {"the", "and", "for", "with", "from", "into", "unknown", "pattern", "number", "duration"}
    result: list[str] = []
    for word in words:
        if word in blocked or word in result:
            continue
        result.append(word)
    return result[:8]
