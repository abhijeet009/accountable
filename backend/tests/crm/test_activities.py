"""BR-7, editing and deleting activities, and marking follow-ups done (FR-42)."""

import pytest

from backend.crm.activities import delete_activity, get_activity, update_activity
from backend.crm.validation import NotFound
from backend.tests.conftest import make_activity, make_contact, make_deal


def test_br7_activity_on_a_deal_links_its_main_contact(conn):
    contact = make_contact(conn)
    deal = make_deal(conn, contact_id=contact["id"])
    act = make_activity(conn, deal_id=deal["id"])
    assert act["contact_id"] == contact["id"]
    assert act["deal_id"] == deal["id"]


def test_br7_deal_without_main_contact(conn):
    deal = make_deal(conn)
    act = make_activity(conn, deal_id=deal["id"])
    assert act["contact_id"] is None


def test_br7_given_contact_is_kept(conn):
    main, other = make_contact(conn), make_contact(conn, name="Marcus Bell")
    deal = make_deal(conn, contact_id=main["id"])
    assert (
        make_activity(conn, deal_id=deal["id"], contact_id=other["id"])["contact_id"]
        == other["id"]
    )


def test_occurred_at_defaults_to_now(conn):
    act = make_activity(conn, contact_id=make_contact(conn)["id"])
    assert act["occurred_at"].date().isoformat() == "2026-11-29"


def test_edit_activity(conn):
    act = make_activity(conn, contact_id=make_contact(conn)["id"])
    act = update_activity(
        conn, act["id"], {"type": "call", "description": "Called about the quote."}
    )
    assert act["type"] == "call" and act["description"] == "Called about the quote."


def test_mark_follow_up_done_and_not_done(conn):
    act = make_activity(
        conn, contact_id=make_contact(conn)["id"], follow_up_date="2026-11-27"
    )
    assert act["follow_up_state"] == "overdue"
    act = update_activity(conn, act["id"], {"follow_up_done": True})
    assert act["follow_up_done"] is True and act["follow_up_state"] == "done"
    act = update_activity(conn, act["id"], {"follow_up_done": False})
    assert act["follow_up_state"] == "overdue"


def test_delete_activity(conn):
    act = make_activity(conn, contact_id=make_contact(conn)["id"])
    delete_activity(conn, act["id"])
    with pytest.raises(NotFound):
        get_activity(conn, act["id"])


def test_activity_api(client):
    contact = client.post("/api/contacts", json={"name": "Priya Raman"}).json()
    created = client.post(
        "/api/activities",
        json={
            "type": "email",
            "contact_id": contact["id"],
            "description": "Sent the proposal.",
            "occurred_at": "2026-11-28T10:30:00",
            "follow_up_date": "2026-12-02",
        },
    )
    assert created.status_code == 201
    act = created.json()
    assert act["occurred_at"] == "2026-11-28T10:30:00"
    assert act["follow_up_state"] == "coming_up"
    assert client.get(f"/api/activities/{act['id']}").status_code == 200
    patched = client.patch(
        f"/api/activities/{act['id']}", json={"follow_up_done": True}
    ).json()
    assert patched["follow_up_done"] is True
    assert client.delete(f"/api/activities/{act['id']}").status_code == 204
    assert client.get(f"/api/activities/{act['id']}").status_code == 404
