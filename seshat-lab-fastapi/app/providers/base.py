from abc import ABC, abstractmethod
from typing import Any


class LabProvider(ABC):
    name = "base"

    @abstractmethod
    def draft_schema(self, logs: list[str]) -> dict[str, Any]:
        raise NotImplementedError

    @abstractmethod
    def review_schema(self, schema_text: str) -> dict[str, Any]:
        raise NotImplementedError
