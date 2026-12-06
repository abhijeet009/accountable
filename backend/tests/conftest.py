"""A temporary database for each test, a fixed "today", and an API test client."""

from __future__ import annotations

from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Connection, Engine

from backend import config, db

TODAY = "2026-11-29"


@pytest.fixture(autouse=True)
def test_database(tmp_path, monkeypatch) -> Iterator[Engine]:
    monkeypatch.setenv("ACCOUNTABLE_DATABASE_URL", f"sqlite:///{tmp_path / 'test.db'}")
    monkeypatch.setenv("ACCOUNTABLE_TODAY", TODAY)
    monkeypatch.setenv("ACCOUNTABLE_SEED_ON_START", "0")
    config.refuse_default_database()
    engine = db.get_engine()
    db.init_db(engine, seed_if_new=False)
    yield engine
    db.dispose_engines()


@pytest.fixture
def conn(test_database: Engine) -> Iterator[Connection]:
    with test_database.begin() as connection:
        yield connection


@pytest.fixture
def client(test_database: Engine) -> TestClient:
    from backend.main import app

    return TestClient(app)


@pytest.fixture
def seeded(test_database: Engine) -> Engine:
    from backend.seed import seed

    with test_database.begin() as connection:
        seed(connection)
    return test_database


# ---------- Small factories that go through the real module functions ----------


def make_org(conn: Connection, **values: Any) -> dict[str, Any]:
    from backend.crm.organizations import create_organization

    return create_organization(conn, {"name": "Kestrel Analytics"} | values)


def make_contact(conn: Connection, **values: Any) -> dict[str, Any]:
    from backend.crm.contacts import create_contact

    return create_contact(conn, {"name": "Priya Raman"} | values)


def make_deal(conn: Connection, **values: Any) -> dict[str, Any]:
    from backend.crm.deals import create_deal

    return create_deal(
        conn, {"name": "Data platform", "stage": "new", "value": 10000} | values
    )


def make_activity(conn: Connection, **values: Any) -> dict[str, Any]:
    from backend.crm.activities import create_activity

    return create_activity(
        conn, {"type": "note", "description": "Spoke briefly."} | values
    )
