# Lab - Deploying the Movie Guessing Game

Package a supplied React frontend and FastAPI backend, then deploy and verify how the two services communicate. Start in fixture mode with synthetic movies.

**Time**: 60 minutes, with deployment waits overlapped where possible  
**Prerequisites**: Docker builds and run options, HTTP/JSON, Git and basic Render deployment

[Skip to exercises](#exercises)

---

### Learning Objectives
- Build separate frontend and backend images from one repository.
- Configure a frontend runtime URL and verify independent readiness and dependency checks.
- Complete a browser round and collect evidence of a failure and recovery.

---

## Getting Started

<details>
<summary>Option if starting from the template repo</summary>
Use the exercise repository your tutor supplies. If your copy has only the generic template files, obtain the supplied exercise repository before continuing.
</details>

### Option 1: GitHub Codespace (Recommended)
1. Open your lab repository on GitHub.
2. Click Code → Codespaces → Create codespace on main.
3. Wait for the environment to start.
4. Verify you are at the repository root.
5. Follow the exercise instructions in this README.

### Option 2: Local Setup (Clone)
<details>
<summary>Before starting, ensure you have the required tools installed.</summary>
- Runtime(s): Python 3.14 and Node.js 26 with npm.
- Database(s): none for this exercise.
- Other tools: Git, Docker, curl, a browser and a POSIX-compatible shell.
- Environment variables: use the examples in each application root as described in Exercise 1.
</details>

1. Clone your student repository.
2. Confirm you are at the repository root.
3. Open the folder in VS Code.
4. Follow the exercise instructions in this README.

---

## Exercises

1. [Deploy and verify two services](exercise-1.md)

Use the supplied [API contract](API-CONTRACT.md) to choose and interpret checks.

---

## General Tips

- Use your own copy of the repository and your own disposable services.
- Compare the status code, response body and relevant logs before changing a setting.

---

## Submitting Your Work

Keep both service URLs, relevant commit IDs and redacted evidence for the homework review. Keep your game key private.

---

> **AI use notice**: Follow the module's current GenAI guidance and the [lab Copilot instructions](.github/copilot-instructions.md). Keep credentials and personal data out of tools, commits and evidence.

Report material issues through [GitHub Issues](https://github.com/SERC-Fd-Cloud-Dev/Homework---Movie-Guessing-Game-Deployment/issues).
