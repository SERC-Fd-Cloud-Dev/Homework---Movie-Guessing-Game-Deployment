from fastapi import APIRouter, Depends, Request

from app.api.common import Answer, MovieId, movie_answer, protected_errors, provider_errors
from app.api.v1.schemas import LegacyClue
from app.core.security import require_game_key

router = APIRouter(prefix="/games", tags=["Legacy"])


@router.get("/{movie_id}/clue", response_model=LegacyClue, responses=provider_errors)
def clue(movie_id: MovieId, request: Request):
    movie = request.app.state.movies.movie(movie_id)
    return LegacyClue(movie_id=movie.id, year=f"{movie.release_date.year:04d}", runtime_minutes=movie.runtime)


@router.get("/{movie_id}/answer", response_model=Answer, dependencies=[Depends(require_game_key)],
            responses=protected_errors)
def answer(movie_id: MovieId, request: Request):
    return movie_answer(movie_id, request)
