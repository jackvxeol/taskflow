# Taskflow

A demo portfolio project: a full-stack task management app. Register an
account, create projects, and manage tasks on a kanban board with statuses,
priorities, due dates, filters, and search.

This is a **demo portfolio project** — it is not a production service. It runs
locally with a SQLite database, uses a dev-default JWT secret unless you set
one, and has no email, payments, or hosted deployment. It exists to show a
working full-stack build: a real API, a real frontend, tests, and Docker
packaging.

## Stack

- **Backend:** Python 3.12, FastAPI, SQLAlchemy, SQLite, JWT auth (PyJWT +
  bcrypt). Tests with pytest.
- **Frontend:** React 18 + Vite 5 + TypeScript, plain CSS (no UI kits).
- **Packaging:** Docker Compose — `api` service (FastAPI + uvicorn) and
  `web` service (production build served by nginx). SQLite is persisted in a
  Docker volume.

## Project layout

```
taskflow/
├── backend/            # FastAPI app (app/, routers/, tests/), Dockerfile
├── frontend/           # React + Vite + TS app (src/), Dockerfile, nginx.conf
├── docker-compose.yml  # api + web services, SQLite volume
├── LICENSE             # MIT
└── README.md
```

## Run locally

### Backend

```bash
cd taskflow
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
.venv/bin/uvicorn app.main:app --app-dir backend --port 8000
```

The API listens at `http://localhost:8000`. Interactive docs at
`http://localhost:8000/docs`.

Copy `backend/.env.example` to `backend/.env` and set `JWT_SECRET` to run with
your own secret; the default is a dev-only value. `DATABASE_URL` can point at
a different SQLite file (default `backend/taskflow.db`).

### Frontend

```bash
cd taskflow/frontend
npm install
npm run dev        # dev server at http://localhost:5173
```

The frontend talks to the API at `VITE_API_URL` (default
`http://localhost:8000`). For a production build: `npm run build`, output in
`frontend/dist/`.

Note: on a network that intercepts TLS (for example this VM), `npm install`
may fail with `SELF_SIGNED_CERT_IN_CHAIN`; in that case
`npm install --strict-ssl=false` works. That flag is not saved in any config
file, and the same issue can appear inside the Docker build on such a
network.

### Tests

```bash
cd taskflow
.venv/bin/python -m pytest backend/tests -v
```

Tests use a temporary SQLite database and never touch the real one.

## Run with Docker

```bash
cd taskflow
docker compose up --build
```

- API: `http://localhost:8000`
- Web UI: `http://localhost:5173`

Set `JWT_SECRET` in the environment (or a `.env` file next to
`docker-compose.yml`) for a non-default secret. Task data is persisted in the
`taskflow-data` volume. The compose file was not validated with
`docker compose config` on the machine where this was built because Docker
is not installed there; it was written to the standard Compose spec.

## API endpoints

Base URL: `http://localhost:8000`. All `/api/*` endpoints except health,
register, and login require `Authorization: Bearer <token>`.

| Method | Path | Description |
| ------ | ---- | ----------- |
| GET | `/health` | `{"status": "ok"}` |
| POST | `/api/auth/register` | `{username, email, password}` → 201 user |
| POST | `/api/auth/login` | `{username, password}` (JSON) → `{access_token, token_type}` |
| GET | `/api/auth/me` | Current user |
| GET / POST | `/api/projects` | List / create projects (owner-scoped) |
| GET / PUT / DELETE | `/api/projects/{id}` | Get / update / delete a project |
| GET / POST | `/api/projects/{id}/tasks` | List (with filters) / create tasks |
| GET / PUT / DELETE | `/api/tasks/{id}` | Get / update / delete a task |

Task list filters: `?status=todo|in_progress|done&priority=low|medium|high&search=...&due_before=YYYY-MM-DD&due_after=YYYY-MM-DD`.

Task fields: `id, project_id, title, description, status (todo | in_progress | done), priority (low | medium | high), due_date (ISO date or null), created_at, updated_at`.

## Verification done on the build machine

- `pytest backend/tests -v`: **10 passed** (run multiple times).
- `npm run build` in `frontend/`: **succeeds** (35 modules, `dist/` produced).
- Live API round-trip with curl against a running server: health → register
  → login → create project → create task → filtered list → status update →
  unauthenticated request correctly returned 401.
- Production frontend build served over HTTP: `index.html` returned 200.

## License

MIT — see `LICENSE`.
