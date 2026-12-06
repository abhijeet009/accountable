"""Search, sorting, paging and the status filter (FR-10, FR-12, FR-14, FR-16)."""

from backend.tests.conftest import make_contact, make_deal, make_org


def names(res):
    return [i["name"] for i in res.json()["items"]]


def test_fr10_search_ignores_case_across_columns(client, conn):
    org = make_org(conn, name="Kestrel Analytics", industry="Software")
    make_org(
        conn, name="Alder Health", industry="Healthcare", website="alderhealth.org"
    )
    make_contact(
        conn,
        name="Priya Raman",
        email="priya@kestrel.com",
        organization_id=org["id"],
        job_title="CFO",
    )
    make_contact(conn, name="Marcus Bell", phone="+1 555 0100")
    make_deal(conn, name="Data platform", organization_id=org["id"])
    conn.commit()
    assert names(client.get("/api/organizations", params={"q": "HEALTH"})) == [
        "Alder Health"
    ]
    assert names(client.get("/api/organizations", params={"q": "software"})) == [
        "Kestrel Analytics"
    ]
    assert names(client.get("/api/organizations", params={"q": "alderhealth.org"})) == [
        "Alder Health"
    ]
    assert names(client.get("/api/contacts", params={"q": "kestrel"})) == [
        "Priya Raman"
    ]  # organization name
    assert names(client.get("/api/contacts", params={"q": "cfo"})) == ["Priya Raman"]
    assert names(client.get("/api/contacts", params={"q": "0100"})) == ["Marcus Bell"]
    assert names(client.get("/api/deals", params={"q": "KESTREL"})) == ["Data platform"]
    assert names(client.get("/api/contacts", params={"q": "nothing like this"})) == []


def test_fr10_search_treats_wildcards_as_text(client, conn):
    make_org(conn, name="100% Organic")
    make_org(conn, name="Plain Co")
    conn.commit()
    assert names(client.get("/api/organizations", params={"q": "%"})) == [
        "100% Organic"
    ]


def test_fr11_empty_search_shows_every_row(client, conn):
    for n in ("B", "A"):
        make_org(conn, name=n)
    conn.commit()
    assert names(client.get("/api/organizations", params={"q": "  "})) == ["A", "B"]


def test_fr12_sorting_both_directions_and_defaults(client, conn):
    make_org(conn, name="beta", industry="Zoo")
    make_org(conn, name="Alpha", industry="Bank")
    make_deal(conn, name="Late close", close_date="2027-03-01")
    make_deal(conn, name="Early close", close_date="2026-12-01")
    make_deal(conn, name="No date")
    conn.commit()
    assert names(client.get("/api/organizations")) == ["Alpha", "beta"]
    assert names(
        client.get("/api/organizations", params={"sort": "name", "dir": "desc"})
    ) == ["beta", "Alpha"]
    assert names(client.get("/api/organizations", params={"sort": "industry"})) == [
        "Alpha",
        "beta",
    ]
    assert names(client.get("/api/deals")) == ["Early close", "Late close", "No date"]
    assert names(
        client.get("/api/deals", params={"sort": "close_date", "dir": "desc"})
    ) == ["Late close", "Early close", "No date"]


def test_fr12_sort_deals_by_stage_order_and_value(client, conn):
    make_deal(conn, name="W", stage="won", value=5)
    make_deal(conn, name="N", stage="new", value=50)
    make_deal(conn, name="P", stage="proposal", value=500)
    conn.commit()
    assert names(client.get("/api/deals", params={"sort": "stage"})) == ["N", "P", "W"]
    assert names(client.get("/api/deals", params={"sort": "value", "dir": "desc"})) == [
        "P",
        "N",
        "W",
    ]


def test_fr14_paging_counts(client, conn):
    for i in range(30):
        make_org(conn, name=f"Org {i:02d}")
    conn.commit()
    first = client.get("/api/organizations").json()
    assert (len(first["items"]), first["total"], first["page"], first["page_size"]) == (
        25,
        30,
        1,
        25,
    )
    second = client.get("/api/organizations", params={"page": 2}).json()
    assert [i["name"] for i in second["items"]] == [f"Org {i}" for i in range(25, 30)]
    beyond = client.get("/api/organizations", params={"page": 9}).json()
    assert beyond["page"] == 2


def test_organization_counts_on_each_row(client, conn):
    org = make_org(conn, name="Kestrel")
    make_contact(conn, organization_id=org["id"])
    make_deal(conn, organization_id=org["id"], stage="proposal", value=1000)
    make_deal(conn, organization_id=org["id"], stage="won", value=5000)
    conn.commit()
    row = client.get("/api/organizations").json()["items"][0]
    assert (row["contact_count"], row["open_deal_count"], row["open_value"]) == (
        1,
        1,
        1000,
    )
    assert client.get(f"/api/organizations/{org['id']}").json()["won_value"] == 5000


def test_fr16_status_filter_with_counts(client, conn):
    make_contact(conn, name="Lead One", status="lead")
    make_contact(conn, name="Lead Two", status="lead")
    make_contact(conn, name="Qual", status="qualified")
    make_contact(conn, name="Cust", status="customer")
    conn.commit()
    res = client.get("/api/contacts", params={"status": "lead"}).json()
    assert [i["name"] for i in res["items"]] == ["Lead One", "Lead Two"]
    assert res["counts"] == {"all": 4, "lead": 2, "qualified": 1, "customer": 1}
    # The filter works together with the search, and the counts follow the search.
    res = client.get("/api/contacts", params={"status": "lead", "q": "two"}).json()
    assert [i["name"] for i in res["items"]] == ["Lead Two"]
    assert res["counts"] == {"all": 1, "lead": 1, "qualified": 0, "customer": 0}


def test_deals_list_has_late_flag_and_stage_filter(client, conn):
    make_deal(conn, name="Late", stage="proposal", close_date="2026-11-01")
    make_deal(conn, name="Fine", stage="new", close_date="2026-12-20")
    conn.commit()
    items = {i["name"]: i for i in client.get("/api/deals").json()["items"]}
    assert items["Late"]["late"] is True and items["Fine"]["late"] is False
    assert names(client.get("/api/deals", params={"stage": "new"})) == ["Fine"]


def test_fr23_contact_options_list_the_organizations_contacts_first(client, conn):
    org = make_org(conn)
    make_contact(conn, name="Aaron Outside")
    make_contact(conn, name="Zoe Inside", organization_id=org["id"])
    conn.commit()
    opts = client.get(
        "/api/contact-options", params={"organization_id": org["id"]}
    ).json()
    assert [o["name"] for o in opts] == ["Zoe Inside", "Aaron Outside"]
    assert [
        o["name"]
        for o in client.get("/api/contact-options", params={"q": "aar"}).json()
    ] == ["Aaron Outside"]


def test_fr30_fr31_lists_for_record_pages(client, conn):
    org = make_org(conn)
    inside = make_contact(conn, name="Inside", organization_id=org["id"])
    make_contact(conn, name="Outside")
    make_deal(
        conn, name="Org deal", organization_id=org["id"], stage="proposal", value=700
    )
    make_deal(
        conn, name="Contact deal", contact_id=inside["id"], stage="won", value=300
    )
    make_deal(conn, name="Other", value=50)
    conn.commit()
    assert names(
        client.get("/api/contacts", params={"organization_id": org["id"]})
    ) == ["Inside"]
    assert names(client.get("/api/deals", params={"organization_id": org["id"]})) == [
        "Org deal"
    ]
    assert names(client.get("/api/deals", params={"contact_id": inside["id"]})) == [
        "Contact deal"
    ]


def test_deals_list_open_value_follows_the_search(client, conn):
    make_deal(conn, name="Alpha", stage="proposal", value=700)
    make_deal(conn, name="Alpha won", stage="won", value=300)
    make_deal(conn, name="Beta", stage="new", value=50)
    conn.commit()
    assert client.get("/api/deals").json()["open_value"] == 750
    assert client.get("/api/deals", params={"q": "alpha"}).json()["open_value"] == 700
