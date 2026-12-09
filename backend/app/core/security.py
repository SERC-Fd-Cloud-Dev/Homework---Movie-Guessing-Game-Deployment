from secrets import compare_digest
from typing import Annotated

from fastapi import HTTPException, Request, Security
from fastapi.security import APIKeyHeader

game_header = APIKeyHeader(name="X-API-Key", auto_error=False)


def require_game_key(request: Request, key: Annotated[str | None, Security(game_header)]) -> None:
    expected = request.app.state.settings.game_api_key
    if key is None or not compare_digest(key.encode(), expected.encode()):
        raise HTTPException(401, "Valid game API key required")
