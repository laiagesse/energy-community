import pytest
from fastapi.testclient import TestClient

import api
from services import db


@pytest.fixture()
def temp_db(tmp_path, monkeypatch):
    """Crea una base de dades SQLite temporal i aïllada per a cada test."""
    test_db_path = tmp_path / "test_app.db"
    monkeypatch.setattr(db, "DB_PATH", test_db_path)
    db.init_db()
    return test_db_path


@pytest.fixture()
def client(temp_db):
    """Client HTTP de FastAPI connectat a la base de dades temporal."""
    return TestClient(api.app)


@pytest.fixture()
def auth_headers(client):
    """Crea dos usuaris de prova i retorna les seves capçaleres Authorization."""
    user_a = db.create_user("Usuari A", "user_a@test.com", "Password123!")
    user_b = db.create_user("Usuari B", "user_b@test.com", "Password123!")
    token_a = api._create_access_token(user_a["id"])
    token_b = api._create_access_token(user_b["id"])
    return {
        "a": {"headers": {"Authorization": f"Bearer {token_a}"}, "user": user_a},
        "b": {"headers": {"Authorization": f"Bearer {token_b}"}, "user": user_b},
    }