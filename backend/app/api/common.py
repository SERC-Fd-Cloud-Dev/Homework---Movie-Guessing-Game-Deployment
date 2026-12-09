from typing import Annotated

from fastapi import Path, Request
from pydantic import BaseModel

MovieId = Annotated[int, Path(gt=0)]

provider_errors = {
    404: {"description": "Movie not found"},
    502: {"description": "Movie provider returned an invalid response"},
    503: {"description": "Movie provider temporarily unavailable"},
    504: {"description": "Movie provider timed out"},
}

protected_errors = {**provider_errors, 401: {"description": "Valid game API key required"}}


class Answer(BaseModel):
    movie_id: int
    title: str


def movie_answer(movie_id: int, request: Request) -> Answer:
    movie = request.app.state.movies.movie(movie_id)
    return Answer(movie_id=movie.id, title=movie.title)
