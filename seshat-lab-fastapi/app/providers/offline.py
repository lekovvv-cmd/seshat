import os
from typing import Any

from app.providers.base import LabProvider
from app.providers.mock import MockProvider
from app.services.unknowns import group_unknowns


class FrequencyProvider(MockProvider):
    name = "frequency"

    def draft_schema(self, logs: list[str]) -> dict[str, Any]:
        groups = group_unknowns(logs)
        if not groups:
            return {
                "provider": self.name,
                "draft_only": True,
                "requires_human_review": True,
                "schema_suggestions": [],
                "next_steps": ["Supply sanitized examples"],
            }
        result = self._draft(str(groups[0]["normalized_pattern"]))
        result["matching_examples"] = groups[0]["count"]
        return result


def configured_provider() -> LabProvider:
    name = os.environ.get("SESHAT_LAB_PROVIDER", "mock")
    if name == "frequency":
        return FrequencyProvider()
    if name == "mock":
        return MockProvider()
    raise ValueError("SESHAT_LAB_PROVIDER must be mock or frequency")
