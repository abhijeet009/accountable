"""Every case in BR-10, and the delete impact counts (FR-25)."""

import pytest
from sqlalchemy import func, select

from backend.crm.activities import get_activity
from backend.crm.contacts import contact_delete_impact, delete_contact, get_contact
from backend.crm.deals import deal_delete_impact, delete_deal, get_deal, update_deal
from backend.crm.organizations import (
    delete_organization,
    get_organization,
    organization_delete_impact,
)
from backend.crm.validation import NotFound
from backend.db import stage_changes
from backend.tests.conftest import make_activity, make_contact, make_deal, make_org


def test_br10_delete_organization_keeps_contacts_and_deals(conn):
    org = make_org(conn)
    contact = make_contact(conn, organization_id=org["id"])
    deal = make_deal(conn, organization_id=org["id"])
    assert organization_delete_impact(conn, org["id"]) == {"contacts": 1, "deals": 1}
    delete_organization(conn, org["id"])
    with pytest.raises(NotFound):
        get_organization(conn, org["id"])
    assert get_contact(conn, contact["id"])["organization_id"] is None
    assert get_deal(conn, deal["id"])["organization_id"] is None


def test_br10_delete_contact_keeps_deals_and_deletes_its_activities(conn):
    contact = make_contact(conn)
    deal = make_deal(conn, contact_id=contact["id"])
    own = make_activity(conn, contact_id=contact["id"])
    both = make_activity(conn, deal_id=deal["id"])  # linked to the contact by BR-7
    other = make_activity(conn, contact_id=make_contact(conn, name="Other")["id"])
    assert contact_delete_impact(conn, contact["id"]) == {"deals": 1, "activities": 2}
    delete_contact(conn, contact["id"])
    assert get_deal(conn, deal["id"])["contact_id"] is None
    for act in (own, both):
        with pytest.raises(NotFound):
            get_activity(conn, act["id"])
    assert get_activity(conn, other["id"])


def test_br10_delete_deal_deletes_activities_and_stage_changes(conn):
    contact = make_contact(conn)
    deal = make_deal(conn, contact_id=contact["id"])
    update_deal(conn, deal["id"], {"stage": "qualified"})
    on_deal = make_activity(conn, deal_id=deal["id"])
    on_contact = make_activity(conn, contact_id=contact["id"])
    assert deal_delete_impact(conn, deal["id"]) == {"activities": 1, "stage_changes": 1}
    delete_deal(conn, deal["id"])
    with pytest.raises(NotFound):
        get_activity(conn, on_deal["id"])
    assert get_activity(conn, on_contact["id"])
    assert get_contact(conn, contact["id"])
    assert conn.execute(select(func.count()).select_from(stage_changes)).scalar() == 0


def test_delete_api_and_impact(client):
    org = client.post("/api/organizations", json={"name": "Alder Health"}).json()
    client.post("/api/contacts", json={"name": "A", "organization_id": org["id"]})
    assert client.get(f"/api/organizations/{org['id']}/delete-impact").json() == {
        "contacts": 1,
        "deals": 0,
    }
    assert client.delete(f"/api/organizations/{org['id']}").status_code == 204
    assert client.get(f"/api/organizations/{org['id']}").status_code == 404
    assert client.delete(f"/api/organizations/{org['id']}").status_code == 404
    deal = client.post(
        "/api/deals", json={"name": "D", "stage": "new", "value": 1}
    ).json()
    assert client.get(f"/api/deals/{deal['id']}/delete-impact").json() == {
        "activities": 0,
        "stage_changes": 0,
    }
    assert client.delete(f"/api/deals/{deal['id']}").status_code == 204
    contact = client.post("/api/contacts", json={"name": "C"}).json()
    assert client.get(f"/api/contacts/{contact['id']}/delete-impact").json() == {
        "deals": 0,
        "activities": 0,
    }
    assert client.delete(f"/api/contacts/{contact['id']}").status_code == 204
