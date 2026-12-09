from pydantic import BaseModel


class LegacyClue(BaseModel):
    movie_id: int
    year: str
    runtime_minutes: int
