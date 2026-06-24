from pydantic import BaseModel, Field


class UnknownAnalyzeRequest(BaseModel):
    logs: list[str] = Field(default_factory=list)


class DraftRequest(BaseModel):
    logs: list[str] = Field(default_factory=list)
    unknown_logs: list[str] = Field(default_factory=list)

    def input_logs(self) -> list[str]:
        return self.unknown_logs or self.logs


class ReviewRequest(BaseModel):
    schema_text: str = ""
