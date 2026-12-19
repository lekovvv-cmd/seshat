from fastapi import APIRouter

from app import __version__
from app.providers.offline import configured_provider
from app.schemas.requests import DraftRequest, ReviewRequest, UnknownAnalyzeRequest
from app.services.unknowns import group_unknowns

router = APIRouter()
provider = configured_provider()


@router.get("/health")
def health() -> dict[str, str]:
    return {
        "status": "ok",
        "service": "seshat-lab-fastapi",
        "version": __version__,
        "mode": "offline-lab",
        "provider": provider.name,
    }


@router.post("/lab/unknowns/analyze")
def analyze_unknowns(request: UnknownAnalyzeRequest) -> dict[str, object]:
    return {
        "draft_only": True,
        "requires_human_review": True,
        "groups": group_unknowns(request.logs),
    }


@router.post("/lab/schema/draft")
def draft_schema(request: DraftRequest) -> dict[str, object]:
    return provider.draft_schema(request.input_logs())


@router.post("/lab/schema/review")
def review_schema(request: ReviewRequest) -> dict[str, object]:
    return provider.review_schema(request.schema_text)
