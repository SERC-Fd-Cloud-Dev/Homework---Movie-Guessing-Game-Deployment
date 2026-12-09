"""Bounded, validated access to live movie details."""

from datetime import date
import logging
from time import sleep

import httpx
from pydantic import BaseModel, ConfigDict, Field, ValidationError

LOGGER = logging.getLogger("movie-game")
MOVIE_ROOT = "https://api.themoviedb.org/3/movie/"


class Movie(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    id: int = Field(strict=True, gt=0)
    title: str = Field(min_length=1)
    release_date: date
    runtime: int = Field(strict=True, gt=0)


class MovieError(Exception):
    messages = {
        404: "Movie not found",
        502: "Movie provider returned an invalid response",
        503: "Movie provider temporarily unavailable",
        504: "Movie provider timed out",
    }

    def __init__(self, status: int):
        self.status = status
        super().__init__(self.messages[status])


def fetch_movie(client: httpx.Client, movie_id: int, token: str, *, pauses=(0.1, 0.2), wait=sleep) -> Movie:
    for attempt in range(len(pauses) + 1):
        try:
            response = client.get(MOVIE_ROOT + str(movie_id), headers={"Authorization": f"Bearer {token}"})
        except httpx.TimeoutException:
            transient = 504
        except httpx.RequestError:
            transient = 503
        else:
            if response.status_code == 404:
                raise MovieError(404)
            if response.status_code == 429 or 500 <= response.status_code < 600:
                transient = 503
            elif response.status_code != 200:
                raise MovieError(502)
            else:
                try:
                    movie = Movie.model_validate(response.json())
                except (ValidationError, ValueError):
                    raise MovieError(502) from None
                if movie.id != movie_id:
                    raise MovieError(502)
                return movie
        if attempt < len(pauses):
            wait(pauses[attempt])
    LOGGER.warning("Optional movie provider unavailable after bounded attempts")
    raise MovieError(transient)
