from datetime import date

import httpx

from app.clients.tmdb import Movie, MovieError, fetch_movie
from app.core.config import Settings

FIXTURES = {
    42: Movie(id=42, title="The Lantern Voyage", release_date=date(2012, 5, 18), runtime=98),
    7: Movie(id=7, title="Harbour of Stars", release_date=date(2007, 3, 2), runtime=105),
}


class MovieSource:
    def __init__(self, settings: Settings):
        self.settings = settings

    def movie(self, movie_id: int, *, probe: bool = False) -> Movie:
        if self.settings.mode == "fixture":
            movie = FIXTURES.get(movie_id)
            if movie is None:
                raise MovieError(404)
            return movie
        options = {"pauses": ()} if probe else {}
        with httpx.Client(timeout=httpx.Timeout(1.5, connect=1.0), trust_env=False) as client:
            return fetch_movie(client, movie_id, self.settings.tmdb_api_key, **options)

    def ready(self) -> bool:
        try:
            self.movie(42 if self.settings.mode == "fixture" else 550, probe=True)
            return True
        except MovieError:
            return False
