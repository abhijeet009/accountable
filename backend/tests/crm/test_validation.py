"""Every rule and message in spec section 1.4, returned as 422 with a message for each field (FR-21)."""

import pytest


def errors(res):
    assert res.status_code == 422, res.text
    return res.json()["errors"]


@pytest.mark.parametrize(
    "path, kind",
    [("organizations", "organization"), ("contacts", "contact"), ("deals", "deal")],
)
def test_required_name(client, path, kind):
    assert (
        errors(client.post(f"/api/{path}", json={"name": "   "}))["name"]
        == f"Enter a name for the {kind}."
    )
    assert (
        errors(client.post(f"/api/{path}", json={}))["name"]
        == f"Enter a name for the {kind}."
    )


def test_name_length(client):
    assert (
        errors(client.post("/api/organizations", json={"name": "x" * 201}))["name"]
        == "Keep the name to 200 characters or fewer."
    )
    assert (
        client.post(
            "/api/organizations", json={"name": "  " + "x" * 200 + "  "}
        ).status_code
        == 201
    )


def test_deal_messages_together(client):
    errs = errors(
        client.post("/api/deals", json={"name": "", "probability": 140, "value": -5})
    )
    assert errs == {
        "name": "Enter a name for the deal.",
        "stage": "Choose a stage.",
        "value": "Value can't be negative.",
        "probability": "Enter a number from 0 to 100.",
    }


@pytest.mark.parametrize("value", [None, "", "abc", 12.5])
def test_deal_value_empty_or_not_a_number(client, value):
    errs = errors(
        client.post("/api/deals", json={"name": "D", "stage": "new", "value": value})
    )
    assert errs == {"value": "Enter a value in US dollars."}


@pytest.mark.parametrize("probability", [-1, 101, "high"])
def test_probability_range(client, probability):
    errs = errors(
        client.post(
            "/api/deals",
            json={"name": "D", "stage": "new", "value": 1, "probability": probability},
        )
    )
    assert errs == {"probability": "Enter a number from 0 to 100."}


def test_value_zero_and_probability_bounds_are_fine(client):
    assert (
        client.post(
            "/api/deals",
            json={"name": "D", "stage": "new", "value": 0, "probability": 0},
        ).status_code
        == 201
    )
    assert (
        client.post(
            "/api/deals",
            json={"name": "D", "stage": "new", "value": "12,500", "probability": 100},
        ).status_code
        == 201
    )


@pytest.mark.parametrize("email", ["priya", "priya@", "priya@company", "a b@c.com"])
def test_email(client, email):
    assert errors(client.post("/api/contacts", json={"name": "P", "email": email})) == {
        "email": "Enter an email address like name@company.com."
    }


def test_email_ok_and_empty_ok(client):
    assert (
        client.post(
            "/api/contacts", json={"name": "P", "email": "name@company.com"}
        ).status_code
        == 201
    )
    assert (
        client.post("/api/contacts", json={"name": "P", "email": ""}).json()["email"]
        is None
    )


@pytest.mark.parametrize(
    "website", ["not a site", "company", "http://", "https://.com"]
)
def test_website(client, website):
    assert errors(
        client.post("/api/organizations", json={"name": "O", "website": website})
    ) == {"website": "Enter a web address like company.com."}


def test_website_gets_https_added(client):
    assert (
        client.post(
            "/api/organizations", json={"name": "O", "website": "company.com"}
        ).json()["website"]
        == "https://company.com"
    )
    assert (
        client.post(
            "/api/organizations", json={"name": "O", "website": "http://a.co/x"}
        ).json()["website"]
        == "http://a.co/x"
    )


def test_activity_description_and_link(client):
    contact = client.post("/api/contacts", json={"name": "P"}).json()
    assert errors(
        client.post(
            "/api/activities",
            json={"type": "note", "contact_id": contact["id"], "description": " "},
        )
    ) == {"description": "Describe what happened."}
    assert errors(
        client.post("/api/activities", json={"type": "note", "description": "x"})
    ) == {"contact_id": "Choose a contact or a deal for this activity."}
    assert "type" in errors(
        client.post(
            "/api/activities",
            json={"type": "fax", "contact_id": contact["id"], "description": "x"},
        )
    )


def test_contact_status_and_unknown_links(client):
    assert errors(
        client.post("/api/contacts", json={"name": "P", "status": "vip"})
    ) == {"status": "Choose a status."}
    assert client.post("/api/contacts", json={"name": "P"}).json()["status"] == "lead"
    assert errors(
        client.post("/api/contacts", json={"name": "P", "organization_id": 999})
    ) == {"organization_id": "Choose an organization from the list."}
    assert errors(
        client.post(
            "/api/deals",
            json={"name": "D", "stage": "new", "value": 1, "contact_id": 999},
        )
    ) == {"contact_id": "Choose a contact from the list."}


def test_length_limits(client):
    assert errors(
        client.post("/api/contacts", json={"name": "P", "phone": "1" * 51})
    ) == {"phone": "Keep this to 50 characters or fewer."}
    assert errors(
        client.post("/api/organizations", json={"name": "O", "industry": "x" * 101})
    ) == {"industry": "Keep this to 100 characters or fewer."}


def test_patch_validates_the_merged_record(client):
    org = client.post("/api/organizations", json={"name": "O"}).json()
    assert errors(
        client.patch(f"/api/organizations/{org['id']}", json={"name": ""})
    ) == {"name": "Enter a name for the organization."}
    assert (
        client.patch(f"/api/organizations/{org['id']}", json={"notes": "Fine"}).json()[
            "name"
        ]
        == "O"
    )


def test_bad_query_parameters_are_422_with_field_errors(client):
    assert "page" in errors(client.get("/api/organizations", params={"page": "abc"}))


def test_unknown_records_are_404(client):
    for path in ("organizations/999", "contacts/999", "deals/999", "activities/999"):
        assert client.get(f"/api/{path}").status_code == 404
    assert client.get("/api/timeline", params={"deal_id": 999}).status_code == 404
