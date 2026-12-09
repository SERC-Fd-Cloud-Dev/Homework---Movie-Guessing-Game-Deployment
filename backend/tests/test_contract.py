from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app

AUTH = {"X-API-Key": "movie-local-test"}


def api():
    return create_app(Settings("fixture", AUTH["X-API-Key"], "", "a" * 40))


def test_legacy_and_v2_clues_and_guess():
    with TestClient(api()) as client:
        assert client.get("/games/42/clue").json() == {
            "movie_id": 42, "year": "2012", "runtime_minutes": 98,
        }
        expected = {"movie_id": 42, "release_year": 2012, "duration": {"value": 98, "unit": "minutes"}}
        assert client.get("/api/v2/games/42/clue").json() == expected
        path = "/api/v2/games/42/guess"
        assert client.post(path, json={"movie_title": "  THE LANTERN VOYAGE  "}).json() == {"correct": True}
        assert client.post(path, json={"movie_title": "Different"}).json() == {"correct": False}
        assert client.post(path, json={"movie_title": " "}).status_code == 422
        assert client.post(path, json={"movie_title": "x" * 101}).status_code == 422
        assert client.post(path, json={"movie_title": "Valid", "extra": True}).status_code == 422
        assert client.get("/games/0/clue").status_code == 422
        assert client.get("/api/v2/games/999/clue").status_code == 404


def test_answers_deny_before_lookup(monkeypatch):
    app = api()
    hits = []
    original = app.state.movies.movie

    def count(movie_id):
        hits.append(movie_id)
        return original(movie_id)

    monkeypatch.setattr(app.state.movies, "movie", count)
    with TestClient(app) as client:
        for path in ("/games/42/answer", "/api/v2/games/42/answer"):
            for headers in ({}, {"X-API-Key": "wrong"}):
                response = client.get(path, headers=headers)
                assert response.status_code == 401
                assert response.json() == {"detail": "Valid game API key required"}
            assert client.get(path, headers=AUTH).json() == {
                "movie_id": 42, "title": "The Lantern Voyage",
            }
    assert hits == [42, 42]


def test_readiness_status_and_openapi(monkeypatch):
    app = api()
    with TestClient(app) as client:
        assert client.get("/health").json() == {"status": "healthy"}
        assert client.get("/health").headers["X-Game-Mode"] == "fixture"
        assert client.get("/status").json() == {
            "status": "healthy",
            "version": "2.0.0",
            "release": "a" * 40,
            "mode": "fixture",
            "checks": {"application": "up", "external_api": "up"},
        }
        monkeypatch.setattr(app.state.movies, "ready", lambda: False)
        assert client.get("/health").status_code == 200
        assert client.get("/status").json()["status"] == "degraded"
        assert client.get("/docs").status_code == 200
        paths = client.get("/openapi.json").json()["paths"]
        assert {(method, path) for path, methods in paths.items() for method in methods} == {
            ("get", "/health"), ("get", "/status"), ("get", "/games/{movie_id}/clue"),
            ("get", "/games/{movie_id}/answer"), ("get", "/api/v2/games/{movie_id}/clue"),
            ("get", "/api/v2/games/{movie_id}/answer"), ("post", "/api/v2/games/{movie_id}/guess"),
        }
        for path in ("/games/{movie_id}/answer", "/api/v2/games/{movie_id}/answer"):
            assert paths[path]["get"]["security"]
        for path in ("/games/{movie_id}/clue", "/api/v2/games/{movie_id}/clue"):
            assert "security" not in paths[path]["get"]
