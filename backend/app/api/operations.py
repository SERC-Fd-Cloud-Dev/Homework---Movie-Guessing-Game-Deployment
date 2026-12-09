from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from app.core.config import VERSION

router = APIRouter(tags=["Operations"])


@router.get("/health", responses={503: {"description": "Application not ready"}})
def health(request: Request):
    ready = request.app.state.ready
    return JSONResponse(
        status_code=200 if ready else 503,
        content={"status": "healthy" if ready else "unhealthy"},
        headers={"X-Game-Mode": request.app.state.settings.mode, "Cache-Control": "no-store"},
    )


@router.get("/status", responses={503: {"description": "Application not ready"}})
def status(request: Request):
    ready = request.app.state.ready
    upstream = ready and request.app.state.movies.ready()
    settings = request.app.state.settings
    return JSONResponse(
        status_code=200 if ready else 503,
        content={
            "status": "unhealthy" if not ready else "healthy" if upstream else "degraded",
            "version": VERSION,
            "release": settings.release,
            "mode": settings.mode,
            "checks": {"application": "up" if ready else "down", "external_api": "up" if upstream else "down"},
        },
    )
