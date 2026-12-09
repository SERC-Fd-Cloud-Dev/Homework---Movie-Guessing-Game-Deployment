# Exercise 1 — Deploy and verify the Movie Guessing Game

The supplied game has a React interface and a separate FastAPI service. Build, run and publish each application independently. Then check what happens to the game when the frontend is ready but its backend is unavailable.

**Estimated time:** 60 minutes. Preflight your accounts and overlap build/deploy waits with local checks.  
**Work:** Individual  
**Prerequisites:** A Docker build/run, runtime environment variables, Git, HTTP and basic Render settings  
**Starting point:** Your learner repo on main, with backend/, frontend/, CI and [API-CONTRACT.md](API-CONTRACT.md)  
**What you will produce:** Four container files, two web services, a browser round and a dependency failure/recovery record

[Back to the lab overview](README.md)

## Learning outcomes

1. Build two independent images and choose the correct build context, port and runtime environment for each.
2. Check frontend readiness and backend reachability independently through HTTP and the browser indicator.
3. Verify public clue/guess behaviour and protected answers while keeping keys server-side.

## Before you start

### Key idea

~~~mermaid
flowchart LR
    B["Browser game"] -->|"Same-origin game request"| F["Node frontend"]
    F -->|"Runtime API_BASE_URL"| A["FastAPI backend"]
    F -->|"GET /health for dependency check"| A
    A --> D["Synthetic fixture data"]
~~~

The browser loads the UI and talks to the Node frontend through the same origin. The Node server uses the runtime **API_BASE_URL** to reach public backend routes. **GAME_API_KEY** and an optional **TMDB_API_KEY** belong only to the backend and an authorised test client as applicable. Build-time browser variables such as **VITE_*** can be included in the client bundle, so keep keys out of them.

The frontend’s **/health** checks that the built interface is ready to serve. Its **/status** asks the configured backend for **/health** and only considers a healthy response ready. A backend outage leaves the frontend available to explain the failure and offer retry. Read the corresponding routes in the [API contract](API-CONTRACT.md).

### Check your starting environment

1. In your own Codespace or local clone use **python --version**, **node --version**, **npm --version** and **docker version**. Use Python 3.14, Node.js 26 and working Docker. In a local clone activate a Python virtual environment outside the image. Use fixture mode throughout the core.
2. Confirm your Render workspace can run two Free Docker web services. Free web services share an allowance of 750 instance-hours per workspace per month and can spin down when idle. Include your classroom web service in that check. Arrange an alternative with the tutor if capacity is unavailable. [Render free plan details](https://render.com/docs/free)
3. In two terminals, start the supplied applications locally from the repository root. Check the local UI before making any container changes. The two processes use ports 8000 and 3000. Establish a working directory for each terminal before running its commands.

~~~bash
# Terminal 1
cd backend
python -m pip install -r requirements-dev.txt
cp -n .env.example .env
set -a
. ./.env
set +a
sh start.sh
~~~

~~~bash
# Terminal 2
cd frontend
npm ci
npm run build
API_BASE_URL=http://127.0.0.1:8000 PORT=3000 npm start
~~~

   **npm ci** installs versions from the lockfile. **npm run build** creates **dist/**. **npm start** runs the supplied Node server from the frontend directory. In Codespaces use **Ports → Forward a Port** for 3000 and open its private browser URL. Use **http://localhost:3000** in a local clone.

**Initial checkpoint**

- **Run or inspect:** **curl -fsS http://127.0.0.1:8000/health** and **curl -fsS http://127.0.0.1:3000/status**. Confirm the browser says **Backend available**.
- **Expected result:** Backend is healthy and frontend checks show both components up in fixture mode.
- **Why this matters:** You can compare the working application to the containerised result.
- **If it differs:** Check the backend’s listening port and the Node terminal’s runtime URL, then inspect the local health requests individually.

> **Environment help:** See [Using your Cloud Development Codespace](README-codespace.md). Check the [API contract](API-CONTRACT.md) for the exact status and response shape.

## Part 1 — Guided walkthrough (minutes 5–15)

**Goal:** Containerise the supplied Python backend using the classroom pattern.

1. **Understand** The **backend** directory is the build context. A Dockerfile in that directory can copy its requirements, app/ and start.sh. Installing dependencies belongs to image build; setting the game key belongs to container runtime. The supplied start script binds to **0.0.0.0** and reads **PORT**.
2. **Predict** Identify whether **COPY app/ ./app/** should find the package when you run **docker build -t movie-backend:week12 backend** from the repository root.
3. **Do** Create **backend/Dockerfile**. Use a Python 3.14 slim base, a working directory, copy and install **requirements.txt** first, then copy **app/** and **start.sh**. Declare port 8000 and use exec-form CMD via **sh** to run **start.sh**. Write **backend/.dockerignore** excluding .env variants, virtual environments, caches and any irrelevant local files. The runtime image needs no game data outside the supplied package.
4. **Do** Stop the two native app processes with Ctrl+C so ports are free. From the repository root create a private Docker network named **week12-movie** or reuse your own existing one after inspection. Start the backend on that network.

~~~bash
docker network create week12-movie
docker build -t movie-backend:week12 backend
docker run -d --name game-backend --network week12-movie --env-file backend/.env \
  -p 127.0.0.1:8000:8000 movie-backend:week12
curl -fsS http://127.0.0.1:8000/health
curl -fsS http://127.0.0.1:8000/api/v2/games/42/clue
~~~

### Checkpoint 1

- **Check:** The v2 clue gives release year 2012 and a duration of 98 minutes. Read its fields and compare the asset configuration with the contract.
- **Expected:** The API responds from Docker with no title in the clue.
- **Explain:** Which file determines the process started? Which setting chooses fixture mode?
- **If stuck:** Inspect **docker logs game-backend**. Check the Dockerfile context and the runtime game key/mode settings.

## Part 2 — Guided application (minutes 15–25)

**Goal:** Containerise the built UI and verify the proxy can reach the backend.

1. Inspect the smaller [Node message image](examples/node-message/Dockerfile). It starts a Node server with an exec-form CMD. For the React service, the server must also have a **dist/** directory built at image-build time. Use the same Node 26 major as your Codespace.
2. Create **frontend/Dockerfile**. Copy **package.json** and **package-lock.json** before running **npm ci**. Include the site entry **index.html**, **src/** and **server.mjs**. Run **npm run build** during the build, declare port 3000 and run **node server.mjs** at runtime. Decide how to group copy steps and explain what happens to cache reuse when source changes.
3. Create **frontend/.dockerignore** so host **node_modules**, host **dist** and .env variants stay out of the build context. The build itself generates dependency and output directories independently. The backend URL enters the Node container only when it runs.

~~~bash
docker build -t movie-frontend:week12 frontend
docker run -d --name game-frontend --network week12-movie \
  -e API_BASE_URL=http://game-backend:8000 -p 127.0.0.1:3000:3000 movie-frontend:week12
curl -fsS http://127.0.0.1:3000/health
curl -fsS http://127.0.0.1:3000/status
~~~

### Checkpoint 2

- **Check:** Reload the locally forwarded browser tab. Read the indicator and load clue 42.
- **Expected:** The UI reports **Backend available**, and the clue gives 2012 and 98 minutes.
- **Explain:** Where does Docker resolve **game-backend**? Why does the browser request a frontend URL instead?
- **If stuck:** Inspect **docker ps**, the two service logs and **docker network inspect week12-movie** with the format filter from class. If frontend /health fails, inspect its build before changing the backend URL.

## Part 3 — Supported practice (minutes 25–45)

**Goal:** Deploy two source-based Docker web services from the same pushed Git repository.

**Requirements**

- Commit your four container files and push the branch you will connect. Use separate Free web services. Create and verify the backend first.
- For each service in Render, use **New → Web Service**, connect your repo/branch, choose **Docker** and **Free**, apply the root and relevant settings below. Render resolves the Dockerfile path and Docker build context relative to the service root. Review the final settings before creating the service and use **Off** for Auto-Deploy when you want to control later changes.
- Verify each service at its own public HTTPS origin. The frontend’s configured URL is the backend’s public HTTPS origin. Do not enter a localhost address, a Docker alias or a protected answer path.

| Setting | Backend | Frontend |
|---|---|---|
| Root Directory | backend | frontend |
| Dockerfile path and context | ./Dockerfile and . | ./Dockerfile and . |
| Health Check Path | /health | /health |
| Runtime environment | GAME_MODE=fixture and private GAME_API_KEY | API_BASE_URL=your backend’s public HTTPS origin |
| Listening port | Render PORT, read by start.sh | Render PORT, read by server.mjs |

**Suggested milestones:** While Render builds the backend, open its expected checks in the [API contract](API-CONTRACT.md). When the backend’s URL works, configure the frontend and check its Events/logs. While waiting, write your chosen additional assertion and predict the outage cases. [Render monorepo settings](https://render.com/docs/monorepo-support) · [Render Docker](https://render.com/docs/docker)

### Checkpoint 3

- **Check:** Call both **/health** paths and the frontend **/status**. Open the frontend public HTTPS URL and compare the status indicator against HTTP observations.
- **Expected:** Each /health returns 200, frontend /status reports both checks up, and the browser indicator is available.
- **Explain:** What passes if the backend URL is wrong but the interface still serves?
- **If stuck:** Use each Render Events/log view. Check for a doubled folder prefix in Dockerfile path/context, a still-sleeping backend or a wrong public URL.

## Part 4 — Partially independent task (required, minutes 45–55)

**Challenge:** Verify a full round, choose an extra endpoint assertion and diagnose a dependency failure.

**Your task**

- Start from the frontend public HTTPS page. Load fixture 42. Submit one incorrect guess, then a correct one. Compare the browser’s Network requests with the documented clue and guess responses. The fixture’s known title is in the [API contract](API-CONTRACT.md) for verification.
- Check the backend’s protected versioned answer directly from your terminal. First omit the key and expect 401. Then use your private key via an environment variable. The successful response contains the synthetic fixture title. For example, the curl option **--config -** can load the header from standard input without placing the key in arguments. Replace the illustrative origin.

~~~bash
export GAME_BACKEND='https://your-movie-backend.onrender.com'
curl -sS -o /dev/null -w '%{http_code}\n' "$GAME_BACKEND/api/v2/games/42/answer"
read -rsp 'Your game key: ' GAME_API_KEY
printf '\n'
printf 'header = "X-API-Key: %s"\n' "$GAME_API_KEY" | \
  curl --config - -fsS "$GAME_BACKEND/api/v2/games/42/answer"
unset GAME_API_KEY
~~~

- Choose and justify one more meaningful assertion, such as legacy clue compatibility, a validation case or a rejected proxy route. Use the contract to choose its inputs and expected response.
- Rehearse a failed backend dependency. In your local two-container run stop only **game-backend**, or start your own frontend instance with a deliberately wrong **API_BASE_URL**. Use the UI’s Retry connection button and compare /health and /status. Correct the URL or restore the backend and re-check. Choose the diagnostic sequence yourself. You can rehearse locally while the cloud builds complete.

**Acceptance criteria**

- [ ] A public browser round shows an incorrect and a correct guess. Neither public payload exposes the movie title or a key.
- [ ] Direct answer requests show denied and authorised control behaviour. My additional assertion has a clear observed outcome.
- [ ] During the outage frontend /health stays 200, /status reports degraded with backend down, and game actions pause. After recovery, the indicator reports availability and a round can continue.

**Verify your solution:** Use the same frontend URL before and after recovery. Confirm that no browser request uses a protected answer proxy path or contains the write key. Treat a frontend that cannot be reached as a separate failure with no response.

## Finish and reflect (minutes 55–60)

### Core completion checklist

- [ ] I built and checked both images.
- [ ] I reached both deployed services and verified the frontend dependency check.
- [ ] I checked clue, guess, protected answer and a student-chosen assertion.
- [ ] I verified a failed dependency and recovery.

**Keep as evidence:** Both public HTTPS origins, relevant commit IDs, redacted health/status and endpoint results, browser feedback and your local or cloud outage/recovery observations.

**Save your work:** Stage the four intended container files and commit them. Keep the two URLs and evidence for the homework review.

**Reflection (2–3 sentences):** Why should the frontend remain ready when its backend is unavailable? Which checks establish that a browser round works beyond platform readiness?

## If you get stuck

### Progressive hints

<details>
<summary>Hint 1 — Recall the concept</summary>

Start with each service’s own readiness. The frontend’s dependency status tests a different path.

</details>

<details>
<summary>Hint 2 — Narrow the investigation</summary>

Read the backend /health directly from the place that can reach it. Compare that origin with the frontend runtime configuration.

</details>

<details>
<summary>Hint 3 — More specific guidance</summary>

Use the Docker network name from your container run locally and the public HTTPS origin on Render. The browser calls its own frontend address in both cases.

</details>

### Troubleshooting and recovery

| Symptom | What to inspect | Safe next step |
|---|---|---|
| npm ci fails | Node version, lockfile and build context | Use Node 26 and run the install in frontend/. |
| Render build cannot find a file | Root Directory, Dockerfile path, build context | Compare the relative settings with the table above and pushed files. |
| Frontend ready, backend unavailable | /status, backend /health, API_BASE_URL | Check exact scheme/host/port, and wait for an idle backend to wake if required. |
| Both platform checks pass, game request fails | Documented proxy path, payload and actual status | Test clue and guess separately and compare with the API contract. |
| Free capacity or access missing | Workspace eligibility and usage | Finish the two-container flow, demonstrate diagnosis locally and book the live check in review. |

**Restart or retry:** Stop/remove only your own named local containers. Preserve your commits and service settings. Retain your disposable cloud services only for the agreed review and remove them when no longer needed.

**Minimum catch-up route:** Run the apps, build both images, prove local connectivity and degraded/recovered status, then deploy backend before frontend and complete the browser/HTTP checks.

**Accessibility or environment alternative:** Use the terminal and the contract’s text examples for equivalent route and dependency observations. If the browser is unavailable, validate the browser-facing clue/guess proxy by HTTP, then complete the browser evidence during review.

## Optional extension

Try redeploying only the backend from an API-compatible revision and verify that the unchanged frontend still plays. If your tutor approves live TMDB use, check the [attribution and live-mode guidance](API-CONTRACT.md#fixture-and-live-modes) and keep the read token only on the backend.

## What comes next?

Bring the two service URLs, any delayed deploy step and your health-policy explanation to the homework review.

---

> **AI use:** Follow the module’s current GenAI guidance and the [lab Copilot instructions](.github/copilot-instructions.md). Keep credentials and personal data out of tools and evidence.
