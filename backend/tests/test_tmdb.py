import httpx
import pytest

from app.clients.tmdb import MovieError, fetch_movie


def test_transient_retries_then_returns_validated_movie():
    calls = []
    delays = []
    replies = iter([503, 429, 200])

    def upstream(request):
        assert request.headers["Authorization"] == "Bearer local-test-token"
        calls.append(request.url.path)
        return httpx.Response(next(replies), json={
            "id": 42, "title": "Synthetic", "runtime": 98, "release_date": "2012-05-18",
        })

    with httpx.Client(transport=httpx.MockTransport(upstream)) as client:
        assert fetch_movie(client, 42, "local-test-token", wait=delays.append).runtime == 98
    assert calls == ["/3/movie/42"] * 3
    assert delays == [0.1, 0.2]


@pytest.mark.parametrize("status,expected", [(401, 502), (404, 404), (200, 502)])
def test_permanent_or_malformed_response_is_not_retried(status, expected):
    def upstream(_):
        return httpx.Response(status, json={"id": 41, "runtime": -1})

    with httpx.Client(transport=httpx.MockTransport(upstream)) as client:
        with pytest.raises(MovieError) as caught:
            fetch_movie(client, 42, "dummy", wait=lambda _: pytest.fail("Unexpected retry"))
    assert caught.value.status == expected


def test_timeout_is_bounded_and_sanitised():
    calls = []

    def upstream(request):
        calls.append(request)
        raise httpx.ReadTimeout("Secret or provider-specific diagnostic")

    with httpx.Client(transport=httpx.MockTransport(upstream)) as client:
        with pytest.raises(MovieError) as caught:
            fetch_movie(client, 42, "dummy", wait=lambda _: None)
    assert len(calls) == 3
    assert caught.value.status == 504
    assert str(caught.value) == "Movie provider timed out"
