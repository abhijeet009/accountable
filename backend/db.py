"""The engine, every table and index, and the per-request connection."""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path
from typing import Annotated, Any

from fastapi import Depends
from sqlalchemy import (
    Boolean,
    Column,
    Connection,
    Date,
    DateTime,
    Engine,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    create_engine,
    event,
    insert,
    inspect,
)

from backend import config

metadata = MetaData()

organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(200), nullable=False),
    Column("website", String(500)),
    Column("industry", String(100)),
    Column("notes", Text),
    Column("created_at", DateTime, nullable=False),
)

contacts = Table(
    "contacts",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(200), nullable=False),
    Column("email", String(320)),
    Column("phone", String(50)),
    Column("job_title", String(100)),
    Column(
        "organization_id",
        Integer,
        ForeignKey("organizations.id", ondelete="SET NULL"),
        index=True,
    ),
    Column("status", String(20), nullable=False, default="lead"),
    Column("created_at", DateTime, nullable=False),
)

deals = Table(
    "deals",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(200), nullable=False),
    Column(
        "organization_id",
        Integer,
        ForeignKey("organizations.id", ondelete="SET NULL"),
        index=True,
    ),
    Column(
        "contact_id",
        Integer,
        ForeignKey("contacts.id", ondelete="SET NULL"),
        index=True,
    ),
    Column("stage", String(20), nullable=False),
    Column("value", Integer, nullable=False),
    Column("probability", Integer, nullable=False),
    Column("close_date", Date, index=True),
    Column("position", Integer, nullable=False, default=0),
    Column("created_at", DateTime, nullable=False),
    Index("ix_deals_stage_position", "stage", "position"),
)

# The contact and deal modules delete activities explicitly (BR-10). CASCADE is a backstop.
activities = Table(
    "activities",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("type", String(10), nullable=False),
    Column(
        "contact_id", Integer, ForeignKey("contacts.id", ondelete="CASCADE"), index=True
    ),
    Column("deal_id", Integer, ForeignKey("deals.id", ondelete="CASCADE"), index=True),
    Column("description", Text, nullable=False),
    Column("occurred_at", DateTime, nullable=False, index=True),
    Column("follow_up_date", Date),
    Column("follow_up_done", Boolean, nullable=False, default=False),
    Column("created_at", DateTime, nullable=False),
    Index("ix_activities_follow_up", "follow_up_date", "follow_up_done"),
)

stage_changes = Table(
    "stage_changes",
    metadata,
    Column("id", Integer, primary_key=True),
    Column(
        "deal_id",
        Integer,
        ForeignKey("deals.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    ),
    Column("from_stage", String(20), nullable=False),
    Column("to_stage", String(20), nullable=False),
    Column("changed_at", DateTime, nullable=False, index=True),
)

_engines: dict[str, Engine] = {}


def _enable_sqlite_foreign_keys(dbapi_connection, _record) -> None:
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.execute("PRAGMA busy_timeout=5000")
    cursor.close()


def get_engine(url: str | None = None) -> Engine:
    """One engine per database URL. Turns on foreign keys only for SQLite."""
    url = url or config.database_url()
    engine = _engines.get(url)
    if engine is None:
        if url.startswith("sqlite:///") and ":memory:" not in url:
            Path(url[len("sqlite:///") :]).parent.mkdir(parents=True, exist_ok=True)
        engine = create_engine(url)
        if engine.dialect.name == "sqlite":
            event.listen(engine, "connect", _enable_sqlite_foreign_keys)
        _engines[url] = engine
    return engine


def dispose_engines() -> None:
    for engine in _engines.values():
        engine.dispose()
    _engines.clear()


def init_db(engine: Engine | None = None, *, seed_if_new: bool = True) -> bool:
    """Create the tables. Fill a new database with the sample data (FR-71). Returns True if seeded."""
    engine = engine or get_engine()
    is_new = not inspect(engine).has_table("organizations")
    metadata.create_all(engine)
    if is_new and seed_if_new:
        from backend.seed import seed

        with engine.begin() as conn:
            seed(conn)
        return True
    return False


def insert_row(conn: Connection, table: Table, **values: Any) -> int:
    """Insert one row and return the id the database gave it."""
    new_key = conn.execute(insert(table).values(**values)).inserted_primary_key
    if new_key is None:
        raise RuntimeError(f"No id was returned for the new {table.name} row.")
    return new_key[0]


def get_conn() -> Iterator[Connection]:
    """One connection and one transaction for each request, committed before the response."""
    with get_engine().begin() as conn:
        yield conn


Conn = Annotated[Connection, Depends(get_conn, scope="function")]
