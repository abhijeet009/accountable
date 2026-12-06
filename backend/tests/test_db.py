"""Tables, foreign keys, the automatic seed (FR-71) and saving each change (FR-73)."""

from sqlalchemy import func, inspect, select, text

from backend import db


def test_tables_are_created(test_database):
    names = set(inspect(test_database).get_table_names())
    assert {
        "organizations",
        "contacts",
        "deals",
        "activities",
        "stage_changes",
    } <= names


def test_indexes_exist(test_database):
    deal_indexes = {i["name"] for i in inspect(test_database).get_indexes("deals")}
    assert "ix_deals_stage_position" in deal_indexes
    act_indexes = {i["name"] for i in inspect(test_database).get_indexes("activities")}
    assert "ix_activities_follow_up" in act_indexes


def test_foreign_keys_are_on(conn):
    assert conn.execute(text("PRAGMA foreign_keys")).scalar() == 1


def test_fr71_new_database_is_seeded(tmp_path):
    engine = db.get_engine(f"sqlite:///{tmp_path / 'fresh.db'}")
    assert db.init_db(engine) is True
    with engine.connect() as conn:
        assert (
            conn.execute(
                select(func.count()).select_from(db.organizations)
            ).scalar_one()
            > 0
        )
    # An existing database is left as it is.
    assert db.init_db(engine) is False


def test_fr73_each_change_is_saved_when_made(client, test_database):
    created = client.post("/api/organizations", json={"name": "Alder Health"}).json()
    client.patch(f"/api/organizations/{created['id']}", json={"industry": "Healthcare"})
    # A brand-new connection, as after a restart, sees the change.
    db.dispose_engines()
    with db.get_engine().connect() as conn:
        row = (
            conn.execute(
                select(db.organizations).where(db.organizations.c.id == created["id"])
            )
            .mappings()
            .one()
        )
    assert row["industry"] == "Healthcare"


def test_health(client):
    assert client.get("/api/health").json() == {"status": "ok"}
