"""API tests for Taskflow.

Uses a separate temporary SQLite database via dependency override —
the real taskflow.db is never touched.
"""

import os
import tempfile

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app.main import app

_tmp = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp.close()
TEST_DATABASE_URL = f"sqlite:///{_tmp.name}"

engine = create_engine(TEST_DATABASE_URL, connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base.metadata.create_all(bind=engine)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db

client = TestClient(app)


@pytest.fixture(autouse=True)
def _clean_tables():
    yield
    # Wipe data between tests so usernames/projects don't collide.
    with TestingSessionLocal() as db:
        for table in reversed(Base.metadata.sorted_tables):
            db.execute(table.delete())
        db.commit()


def register(username="alice", email="alice@example.com", password="secret123"):
    return client.post(
        "/api/auth/register",
        json={"username": username, "email": email, "password": password},
    )


def login(username="alice", password="secret123"):
    resp = client.post("/api/auth/login", json={"username": username, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


def auth_headers(token):
    return {"Authorization": f"Bearer {token}"}


def make_project(token, name="Demo", description=None):
    body = {"name": name}
    if description is not None:
        body["description"] = description
    resp = client.post("/api/projects", json=body, headers=auth_headers(token))
    assert resp.status_code == 201, resp.text
    return resp.json()


def test_health():
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


def test_register_and_me():
    resp = register()
    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert data["username"] == "alice"
    assert data["email"] == "alice@example.com"
    assert "id" in data
    assert "password" not in data

    token = login()
    resp = client.get("/api/auth/me", headers=auth_headers(token))
    assert resp.status_code == 200
    assert resp.json()["username"] == "alice"


def test_register_duplicate_username():
    assert register().status_code == 201
    assert register().status_code == 400


def test_login_wrong_password():
    assert register().status_code == 201
    resp = client.post("/api/auth/login", json={"username": "alice", "password": "wrong"})
    assert resp.status_code == 401


def test_me_requires_auth():
    assert client.get("/api/auth/me").status_code == 401
    assert (
        client.get("/api/auth/me", headers={"Authorization": "Bearer bogus"}).status_code
        == 401
    )


def test_projects_crud():
    token = login() if register().status_code == 201 else None
    headers = auth_headers(token)

    assert client.get("/api/projects").status_code == 401

    project = make_project(token, "Work", "Stuff to do")
    pid = project["id"]
    assert project["name"] == "Work"
    assert project["description"] == "Stuff to do"
    assert project["owner_id"] is not None
    assert project["created_at"]

    resp = client.get("/api/projects", headers=headers)
    assert resp.status_code == 200
    assert len(resp.json()) == 1

    resp = client.get(f"/api/projects/{pid}", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["name"] == "Work"

    resp = client.put(f"/api/projects/{pid}", json={"name": "Renamed"}, headers=headers)
    assert resp.status_code == 200
    assert resp.json()["name"] == "Renamed"

    resp = client.delete(f"/api/projects/{pid}", headers=headers)
    assert resp.status_code == 204
    assert client.get(f"/api/projects/{pid}", headers=headers).status_code == 404


def test_projects_owner_scoped():
    register()
    token_a = login()
    project = make_project(token_a)
    pid = project["id"]

    register("bob", "bob@example.com", "secret123")
    token_b = login("bob")
    headers_b = auth_headers(token_b)

    assert client.get(f"/api/projects/{pid}", headers=headers_b).status_code == 404
    assert client.put(f"/api/projects/{pid}", json={"name": "Hijack"}, headers=headers_b).status_code == 404
    assert client.delete(f"/api/projects/{pid}", headers=headers_b).status_code == 404
    assert client.get("/api/projects", headers=headers_b).json() == []


def test_tasks_crud_and_filters():
    register()
    token = login()
    headers = auth_headers(token)
    project = make_project(token)
    pid = project["id"]

    def make_task(title, **kw):
        body = {"title": title}
        body.update(kw)
        resp = client.post(f"/api/projects/{pid}/tasks", json=body, headers=headers)
        assert resp.status_code == 201, resp.text
        return resp.json()

    t1 = make_task("Buy milk", priority="low", due_date="2026-12-10")
    t2 = make_task("Write report", status="in_progress", priority="high", due_date="2026-12-20")
    t3 = make_task("Buy bread", status="done", priority="low", due_date="2026-12-05")

    assert t1["status"] == "todo"  # default
    assert t1["priority"] == "low"
    assert t1["due_date"] == "2026-12-10"
    assert t1["project_id"] == pid
    assert t1["created_at"] and t1["updated_at"]

    resp = client.get(f"/api/projects/{pid}/tasks", headers=headers)
    assert resp.status_code == 200
    assert len(resp.json()) == 3

    resp = client.get(f"/api/projects/{pid}/tasks?status=done", headers=headers)
    assert [t["id"] for t in resp.json()] == [t3["id"]]

    resp = client.get(f"/api/projects/{pid}/tasks?priority=low", headers=headers)
    assert {t["id"] for t in resp.json()} == {t1["id"], t3["id"]}

    resp = client.get(f"/api/projects/{pid}/tasks?search=buy", headers=headers)
    assert {t["id"] for t in resp.json()} == {t1["id"], t3["id"]}

    resp = client.get(f"/api/projects/{pid}/tasks?due_before=2026-12-15", headers=headers)
    assert {t["id"] for t in resp.json()} == {t1["id"], t3["id"]}

    resp = client.get(f"/api/projects/{pid}/tasks?due_after=2026-12-15", headers=headers)
    assert [t["id"] for t in resp.json()] == [t2["id"]]

    resp = client.get(f"/api/tasks/{t2['id']}", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["title"] == "Write report"

    resp = client.put(
        f"/api/tasks/{t2['id']}",
        json={"status": "done", "priority": "medium"},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "done"
    assert resp.json()["priority"] == "medium"

    resp = client.delete(f"/api/tasks/{t2['id']}", headers=headers)
    assert resp.status_code == 204
    assert client.get(f"/api/tasks/{t2['id']}", headers=headers).status_code == 404


def test_tasks_require_auth_and_owner():
    register()
    token_a = login()
    project = make_project(token_a)
    pid = project["id"]
    resp = client.post(
        f"/api/projects/{pid}/tasks", json={"title": "Secret"}, headers=auth_headers(token_a)
    )
    task_id = resp.json()["id"]

    assert client.get(f"/api/projects/{pid}/tasks").status_code == 401
    assert client.get(f"/api/projects/999999/tasks", headers=auth_headers(token_a)).status_code == 404

    register("bob", "bob@example.com", "secret123")
    headers_b = auth_headers(login("bob"))
    assert client.get(f"/api/tasks/{task_id}", headers=headers_b).status_code == 404
    assert client.get(f"/api/projects/{pid}/tasks", headers=headers_b).status_code == 404


def test_task_defaults():
    register()
    token = login()
    project = make_project(token)
    resp = client.post(
        f"/api/projects/{project['id']}/tasks",
        json={"title": "Plain"},
        headers=auth_headers(token),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["status"] == "todo"
    assert data["priority"] == "medium"
    assert data["description"] is None
    assert data["due_date"] is None
