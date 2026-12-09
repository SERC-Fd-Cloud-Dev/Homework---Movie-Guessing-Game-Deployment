# Movie Guessing Game API contract

The frontend and backend are separate services. Use local backend **http://127.0.0.1:8000** and frontend **http://127.0.0.1:3000**. On Render substitute each service’s own **https://…onrender.com** origin. Send JSON bodies as **application/json**. Examples use synthetic fixture 42. FastAPI’s interactive docs at /docs and the OpenAPI schema at /openapi.json are available once the backend is running. The paths also work on the deployed backend.

## Backend routes

Unless listed as key-protected, these are public. A **movie_id** is a positive integer. For any backend protected route pass **X-API-Key** equal to your service’s secret **GAME_API_KEY**. Only successful protected answer responses include a title.

| Method and path | Purpose and auth | Expected result for fixture 42 | Other results |
|---|---|---|---|
| GET /games/{movie_id}/clue | Legacy, public clue | 200 {"movie_id":42,"year":"2012","runtime_minutes":98} | 422 invalid ID; provider errors below |
| GET /games/{movie_id}/answer | Legacy, protected answer | 200 {"movie_id":42,"title":"The Lantern Voyage"} | 401 missing/wrong key; 422 invalid ID with valid key; provider errors below |
| GET /api/v2/games/{movie_id}/clue | Version 2, public clue | 200 {"movie_id":42,"release_year":2012,"duration":{"value":98,"unit":"minutes"}} | 422 invalid ID; provider errors below |
| GET /api/v2/games/{movie_id}/answer | Version 2, protected answer | 200 {"movie_id":42,"title":"The Lantern Voyage"} | 401 missing/wrong key; 422 invalid ID with valid key; provider errors below |
| POST /api/v2/games/{movie_id}/guess | Public guess | With {"movie_title":"The Lantern Voyage"}, 200 {"correct":true}. A different valid guess returns {"correct":false}. | 422 invalid ID or body; provider errors below |
| GET /health | Public process readiness | 200 {"status":"healthy"}, with header X-Game-Mode set to fixture or live | 503 {"status":"unhealthy"} if the process can respond but is unready |
| GET /status | Public diagnostics | 200 {"status":"healthy","version":"2.0.0","release":"local","mode":"fixture","checks":{"application":"up","external_api":"up"}} | 200 degraded with external_api down in live mode; 503 unhealthy if the app can respond but is unready |
| GET /docs | FastAPI Swagger UI | 200 HTML for the API explorer | Schema endpoints are also usable by regular HTTP clients |
| GET /openapi.json | Generated API description | 200 JSON OpenAPI document | A stopped or unreachable backend returns no application response |

A wrong or missing answer key yields **{"detail":"Valid game API key required"}** before any movie lookup. Guess validation trims leading and trailing whitespace, rejects blank values, limits the title to 100 characters and rejects extra fields. Comparisons are case-insensitive. Successful clue and guess payloads contain no title. In deployment, **release** comes from the Render image’s Git commit context as a full SHA. A local process reports **local**.

| Backend movie error | Condition | Example response |
|---|---|---|
| 404 | Unknown movie | {"detail":"Movie not found"} |
| 422 | Invalid ID, body or guess length | FastAPI validation detail with the failing input location |
| 502 | Rejected or malformed upstream response | {"detail":"Movie provider returned an invalid response"} |
| 503 | Exhausted transient network/HTTP failure | {"detail":"Movie provider temporarily unavailable"} |
| 504 | Exhausted timeout | {"detail":"Movie provider timed out"} |

### Example requests

~~~http
GET /api/v2/games/42/clue

POST /api/v2/games/42/guess
Content-Type: application/json

{"movie_title":"  the lantern voyage  "}

GET /api/v2/games/42/answer
X-API-Key: <your-private-backend-key>
~~~

The same protected answer example works at **/games/42/answer**. Do not send keys from the browser or put an actual key in a saved request collection.

## Frontend routes

The browser calls its own frontend origin. Node uses the configured **API_BASE_URL** to reach the backend through the following allowlist. The proxy forwards public functionality only, strips auth headers and sends safe error descriptions.

| Method and path | Purpose | Expected result | Other results |
|---|---|---|---|
| GET / | Game interface | 200 HTML; browser loads JS/CSS and requests /status | 503 if the UI was not built or cannot be read |
| GET /assets/{filename} | Built JS/CSS or referenced images | 200 with appropriate content type for a generated file | 404 missing asset |
| GET /health | Frontend’s own readiness | 200 {"status":"healthy"}, even when the backend is unreachable | 503 {"status":"unhealthy"} if the built interface is unavailable |
| GET /status | Probe actual backend /health | 200 {"status":"healthy","checks":{"frontend":"up","backend":"up"}}; supplies X-Game-Mode when available | 200 with {"status":"degraded","checks":{"frontend":"up","backend":"down"}} for failed backend probe; 503 unhealthy when frontend itself is unready |
| GET /game-api/games/{movie_id}/clue | Forward to public v2 clue | 200 with the same public v2 clue fields | 404 unknown movie; 422 invalid ID; safe 502/503/504 for dependency errors |
| POST /game-api/games/{movie_id}/guess | Forward to public v2 guess | Same JSON body and boolean success result as backend guess | Same safe dependency/validation errors; 413 for body over 2 KiB; 415 when Content-Type is not JSON |

The frontend proxy accepts positive IDs up to 15 digits for its two routes. An unsupported method on a mapped route yields 405. The frontend’s response **{"detail":"Route not found."}** (404) applies to answer paths, unrecognised routes and methods that don’t have a mapping. A connection failure gives 502 on a game proxy request. A timed-out backend call gives 504. For **/status**, a timeout, non-200 response, wrong readiness payload or unreachable backend all produce degraded status when the frontend itself is ready.

~~~http
GET /status

GET /game-api/games/42/clue

POST /game-api/games/42/guess
Content-Type: application/json

{"movie_title":"A different film"}
~~~

## Fixture and live modes

- **Fixture mode (core):** The backend ships synthetic movies 42 and 7. There is no provider account or database required. The fixture status checks the supplied movie source. These are practice answers and the backend source includes fixture records. The browser receives only the public clue/guess responses.
- **Live mode (optional):** Set **GAME_MODE=live** and **TMDB_API_KEY** to a valid API Read Access Token in the backend only. The backend retrieves movie details from TMDB and validates IDs, dates and positive runtimes. A transient failure gets at most three attempts, with pauses of 0.1 and 0.2 seconds. Invalid or rejected payloads fail immediately. Status uses one probe against a known movie ID. The frontend displays credits when it detects live mode. [TMDB application authentication](https://developer.themoviedb.org/docs/authentication-application) · [TMDB attribution](https://www.themoviedb.org/about/logos-attribution)

The browser’s connection indicator shows **Checking backend**, **Backend available** or **Backend unavailable**. Use **Retry connection** after restoring the backend. A backend can be ready while live TMDB is degraded. In that case a game request may report a safe provider error and the backend’s own **/status** identifies the upstream dependency.
