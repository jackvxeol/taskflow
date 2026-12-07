# Taskflow Backend

FastAPI + SQLAlchemy + SQLite backend for the Taskflow task manager, with JWT auth.

## Run

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

The API listens on http://localhost:8000. Health check: `GET /health`.

Set `JWT_SECRET` in production (see `.env.example`). `DATABASE_URL` is
optional and defaults to `sqlite:///./taskflow.db`; for Docker use
`sqlite:////data/taskflow.db`.

## Tests

```bash
python -m pytest tests -v
```

Tests use a separate temporary SQLite database and never touch `taskflow.db`.
