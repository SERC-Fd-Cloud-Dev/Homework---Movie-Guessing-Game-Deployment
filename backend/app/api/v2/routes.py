from fastapi import APIRouter, Depends, Request

from app.api.common import Answer, MovieId, movie_answer, protected_errors, provider_errors
from app.api.v2.schemas import Clue, Duration, Guess, GuessResult
from app.core.security import require_game_key

router = APIRouter(prefix="/api/v2/games", tags=["Version 2"])


@router.get("/{movie_id}/clue", response_model=Clue, responses=provider_errors)
def clue(movie_id: MovieId, request: Request):
    movie = request.app.state.movies.movie(movie_id)
    return Clue(movie_id=movie.id, release_year=movie.release_date.year, duration=Duration(value=movie.runtime))


@router.get("/{movie_id}/answer", response_model=Answer, dependencies=[Depends(require_game_key)],
            responses=protected_errors)
def answer(movie_id: MovieId, request: Request):
    return movie_answer(movie_id, request)


@router.post("/{movie_id}/guess", response_model=GuessResult, responses=provider_errors)
def guess(movie_id: MovieId, payload: Guess, request: Request):
    movie = request.app.state.movies.movie(movie_id)
    return GuessResult(correct=payload.movie_title.casefold() == movie.title.casefold())
