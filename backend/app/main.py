from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.api.operations import router as operations
from app.api.v1.routes import router as legacy_routes
from app.api.v2.routes import router as v2_routes
from app.clients.tmdb import MovieError
from app.core.config import Settings, VERSION
from app.services.movies import MovieSource


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings.from_env()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.ready = True
        try:
            yield
        finally:
            app.state.ready = False

    app = FastAPI(title="Movie Guessing Game API", version=VERSION, lifespan=lifespan, redoc_url=None, swagger_ui_oauth2_redirect_url=None)
    app.state.settings = settings
    app.state.movies = MovieSource(settings)
    app.state.ready = False
    app.include_router(operations)
    app.include_router(legacy_routes)
    app.include_router(v2_routes)

    @app.exception_handler(MovieError)
    async def provider_error(_: Request, error: MovieError):
        return JSONResponse(status_code=error.status, content={"detail": str(error)})

    return app
