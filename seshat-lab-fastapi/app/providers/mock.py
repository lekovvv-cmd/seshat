from typing import Any

from app.providers.base import LabProvider
from app.services.normalization import keyword_list, normalize_unknown


class MockProvider(LabProvider):
    name = "mock"

    def draft_schema(self, logs: list[str]) -> dict[str, Any]:
        pattern = normalize_unknown(logs[0]) if logs else "cache warmup completed"
        return self._draft(pattern)

    def _draft(self, pattern: str) -> dict[str, Any]:
        keywords = keyword_list(pattern)
        event_name = "_".join(word.upper() for word in keywords[:4]) or "DRAFT_EVENT"
        return {
            "draft_only": True,
            "requires_human_review": True,
            "provider": self.name,
            "schema_suggestions": [
                {
                    "name": event_name,
                    "description": f"Draft event suggested by offline lab {self.name} provider.",
                    "severity": "low",
                    "component": keywords[0] if keywords else "unknown",
                    "patterns": [pattern],
                    "keywords": keywords,
                }
            ],
            "next_steps": [
                "Review suggestion manually",
                "Add examples",
                "Run schema lint",
                "Run schema coverage",
                "Run regression fixtures",
            ],
        }

    def review_schema(self, schema_text: str) -> dict[str, Any]:
        findings: list[dict[str, str]] = []
        lowered = schema_text.lower()
        if "examples:" not in lowered:
            findings.append(
                {
                    "severity": "warning",
                    "code": "MISSING_EXAMPLES",
                    "message": "Schema fragment does not include examples.",
                }
            )
        for broad in ["error", "failed", "timeout", "warn"]:
            if f'- "{broad}"' in lowered or f"- '{broad}'" in lowered:
                findings.append(
                    {
                        "severity": "warning",
                        "code": "BROAD_PATTERN",
                        "message": f'Pattern "{broad}" may overmatch.',
                    }
                )
        for keyword in ["error", "failed", "request", "service"]:
            if f"- {keyword}" in lowered:
                findings.append(
                    {
                        "severity": "info",
                        "code": "GENERIC_KEYWORD",
                        "message": f'Keyword "{keyword}" is generic; verify precision.',
                    }
                )
        return {
            "draft_only": True,
            "requires_human_review": True,
            "provider": self.name,
            "findings": findings,
            "next_steps": [
                "Run schema lint",
                "Run schema coverage",
                "Run regression fixtures",
                "Apply only after human review",
            ],
        }
