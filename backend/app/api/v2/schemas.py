from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, StringConstraints


class Duration(BaseModel):
    value: int
    unit: Literal["minutes"] = "minutes"


class Clue(BaseModel):
    movie_id: int
    release_year: int
    duration: Duration


class Guess(BaseModel):
    model_config = ConfigDict(extra="forbid")
    movie_title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class GuessResult(BaseModel):
    correct: bool
