"""FR-41: activities and stage changes merged newest first, for contacts and deals."""

from datetime import datetime

from sqlalchemy import update

from backend.crm.activities import timeline
from backend.crm.deals import update_deal
from backend.db import stage_changes
from backend.tests.conftest import make_activity, make_contact, make_deal


def test_deal_timeline_merges_newest_first(conn):
    contact = make_contact(conn)
    deal = make_deal(conn, contact_id=contact["id"])
    make_activity(
        conn, deal_id=deal["id"], description="first", occurred_at="2026-11-20T09:00:00"
    )
    update_deal(conn, deal["id"], {"stage": "qualified"})
    conn.execute(update(stage_changes).values(changed_at=datetime(2026, 11, 22, 9)))
    make_activity(
        conn,
        deal_id=deal["id"],
        description="latest",
        occurred_at="2026-11-25T09:00:00",
    )
    items = timeline(conn, deal_id=deal["id"])
    assert [i["kind"] for i in items] == ["activity", "stage_change", "activity"]
    assert items[0]["activity"]["description"] == "latest"
    assert (
        items[1]["stage_change"]["from_stage"] == "new"
        and items[1]["stage_change"]["to_stage"] == "qualified"
    )


def test_contact_timeline_has_deal_activities_and_stage_changes(conn):
    contact = make_contact(conn)
    deal = make_deal(conn, name="Data platform", contact_id=contact["id"])
    make_activity(
        conn,
        contact_id=contact["id"],
        description="own",
        occurred_at="2026-11-10T09:00:00",
    )
    make_activity(
        conn,
        deal_id=deal["id"],
        description="on deal",
        occurred_at="2026-11-12T09:00:00",
    )
    update_deal(conn, deal["id"], {"stage": "proposal"})
    other = make_contact(conn, name="Other")
    make_activity(conn, contact_id=other["id"], description="not mine")
    items = timeline(conn, contact_id=contact["id"])
    assert [i["kind"] for i in items] == ["stage_change", "activity", "activity"]
    on_deal = items[1]["activity"]
    assert (
        on_deal["description"] == "on deal" and on_deal["deal_name"] == "Data platform"
    )


def test_timeline_api(client):
    contact = client.post("/api/contacts", json={"name": "P"}).json()
    client.post(
        "/api/activities",
        json={"type": "call", "contact_id": contact["id"], "description": "Called."},
    )
    items = client.get("/api/timeline", params={"contact_id": contact["id"]}).json()
    assert len(items) == 1 and items[0]["activity"]["type"] == "call"
    assert client.get("/api/timeline").status_code == 422
