from dataclasses import dataclass
import os
import re

VERSION = "2.0.0"


@dataclass(frozen=True)
class Settings:
    mode: str
    game_api_key: str
    tmdb_api_key: str
    release: str

    @classmethod
    def from_env(cls):
        mode = os.environ.get("GAME_MODE", "fixture")
        key = os.environ.get("GAME_API_KEY", "")
        tmdb = os.environ.get("TMDB_API_KEY", "")
        revision = os.environ.get("RENDER_GIT_COMMIT", "")
        if mode not in {"fixture", "live"}:
            raise ValueError("GAME_MODE must be fixture or live")
        if not key or (mode == "live" and not tmdb):
            raise ValueError("Set the required server-side game configuration")
        return cls(mode, key, tmdb, revision if re.fullmatch(r"[0-9a-f]{40}", revision) else "local")
