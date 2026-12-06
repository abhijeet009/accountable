"""FR-60 to FR-65: key figures, the 6-month series, the funnel and the feed, against hand-calculated values."""

from datetime import date, datetime

import pytest
from sqlalchemy import update

from backend.crm.activities import activity_feed
from backend.crm.dashboard import dashboard, month_series
from backend.db import deals, stage_changes
from backend.tests.conftest import make_activity, make_contact, make_deal


@pytest.fixture
def data(conn):
    """A fixed data set. Today is Sun Nov 29, 2026."""
    contact = make_contact(conn)
    # Won: Nov 30,000 + 20,000; Oct 40,000; Jun 10,000; May (outside 6 months) 99,000.
    for value, close in [
        (30000, "2026-11-02"),
        (20000, "2026-11-29"),
        (40000, "2026-10-31"),
        (10000, "2026-06-01"),
        (99000, "2026-05-31"),
    ]:
        make_deal(conn, stage="won", value=value, close_date=close)
    make_deal(conn, stage="lost", value=5000, close_date="2026-11-10")
    # Open: 10,000 new (1,000), 20,000 proposal (10,000), 12,345 negotiation (9,258.75 → 9,259).
    make_deal(conn, stage="new", value=10000)
    make_deal(conn, stage="proposal", value=20000)
    make_deal(conn, stage="negotiation", value=12345)
    # Follow-ups: 2 overdue, 3 coming up (today, day 7), 1 later, 1 done.
    for days, done in [
        ("2026-11-20", False),
        ("2026-11-28", False),
        ("2026-11-29", False),
        ("2026-12-01", False),
        ("2026-12-06", False),
        ("2026-12-07", False),
        ("2026-11-25", True),
    ]:
        make_activity(
            conn, contact_id=contact["id"], follow_up_date=days, follow_up_done=done
        )
    return conn


def test_fr60_key_figures(data):
    tiles = dashboard(data)["tiles"]
    assert tiles["open_value"] == 42345
    assert tiles["open_count"] == 3
    assert tiles["expected_revenue"] == 1000 + 10000 + 9259
    assert tiles["won_this_month"] == 50000
    assert tiles["won_last_month"] == 40000
    assert tiles["won_change_pct"] == 25
    assert tiles["deals_won_this_month"] == 2
    assert tiles["deals_won_last_month"] == 1
    assert tiles["average_won_deal"] == round(100000 / 4)
    assert tiles["overdue_follow_ups"] == 2
    assert tiles["coming_up_follow_ups"] == 3
    assert (tiles["month_label"], tiles["last_month_label"]) == ("Nov", "Oct")


def test_fr61_fr62_six_months_including_the_current_month(data):
    months = dashboard(data)["months"]
    assert [m["label"] for m in months] == ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"]
    assert [m["revenue"] for m in months] == [10000, 0, 0, 0, 40000, 50000]
    assert [m["deals"] for m in months] == [1, 0, 0, 0, 1, 2]
    assert [m["current"] for m in months] == [False] * 5 + [True]


def test_series_across_a_year_boundary(conn, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_TODAY", "2027-02-01")
    make_deal(conn, stage="won", value=700, close_date="2026-09-30")  # outside
    make_deal(conn, stage="won", value=100, close_date="2026-12-31")
    make_deal(conn, stage="won", value=200, close_date="2027-01-01")
    make_deal(conn, stage="won", value=300, close_date="2027-02-01")
    months = month_series(conn, date(2027, 2, 1))
    assert [m["month"] for m in months] == [
        date(2026, 9, 1),
        date(2026, 10, 1),
        date(2026, 11, 1),
        date(2026, 12, 1),
        date(2027, 1, 1),
        date(2027, 2, 1),
    ]
    assert [m["revenue"] for m in months] == [700, 0, 0, 100, 200, 300]


def test_change_pct_is_empty_when_last_month_had_nothing(conn):
    make_deal(conn, stage="won", value=100, close_date="2026-11-03")
    assert dashboard(conn)["tiles"]["won_change_pct"] is None


def test_fr63_funnel_open_stages_only(data):
    funnel = dashboard(data)["funnel"]
    assert [(f["stage"], f["count"], f["value"]) for f in funnel] == [
        ("new", 1, 10000),
        ("qualified", 0, 0),
        ("proposal", 1, 20000),
        ("negotiation", 1, 12345),
    ]


def test_fr64_follow_ups(data):
    lists = dashboard(data)["follow_ups"]
    assert [a["follow_up_date"] for a in lists["overdue"]] == [
        date(2026, 11, 20),
        date(2026, 11, 28),
    ]
    assert [a["follow_up_date"] for a in lists["coming_up"]] == [
        date(2026, 11, 29),
        date(2026, 12, 1),
        date(2026, 12, 6),
    ]


def test_fr65_feed_limit_order_and_paging(conn):
    contact = make_contact(conn)
    for day in range(1, 15):
        make_activity(
            conn,
            contact_id=contact["id"],
            description=f"day {day}",
            occurred_at=f"2026-11-{day:02d}T10:00:00",
        )
    won = make_deal(conn, name="Big win", stage="negotiation", value=24000)
    from backend.crm.deals import update_deal

    update_deal(conn, won["id"], {"stage": "won"})
    conn.execute(update(stage_changes).values(changed_at=datetime(2026, 11, 20, 9)))
    feed = activity_feed(conn, limit=10)
    assert len(feed["items"]) == 10
    assert feed["items"][0]["kind"] == "won" and feed["items"][0]["value"] == 24000
    assert feed["items"][1]["description"] == "day 14"
    more = activity_feed(
        conn, limit=10, before=feed["next_before"], before_key=feed["next_key"]
    )
    assert [i["description"] for i in more["items"]] == [
        f"day {d}" for d in range(5, 0, -1)
    ]
    assert more["next_before"] is None


def test_fr65_feed_paging_keeps_items_that_share_a_time(conn):
    contact = make_contact(conn)
    for n in range(25):
        make_activity(
            conn,
            contact_id=contact["id"],
            description=f"same {n}",
            occurred_at="2026-11-20T10:00:00",
        )
    deal = make_deal(conn, name="Tied", stage="new", value=1000)
    from backend.crm.deals import update_deal

    update_deal(conn, deal["id"], {"stage": "qualified"})
    conn.execute(update(stage_changes).values(changed_at=datetime(2026, 11, 20, 10)))
    seen, before, key = [], None, None
    while True:
        page = activity_feed(conn, limit=10, before=before, before_key=key)
        seen += [i["key"] for i in page["items"]]
        if page["next_before"] is None:
            break
        before, key = page["next_before"], page["next_key"]
    assert len(seen) == 26 and len(set(seen)) == 26


def test_fr65_feed_api_pages_with_the_key(client):
    contact = client.post("/api/contacts", json={"name": "Ada"}).json()
    for n in range(12):
        client.post(
            "/api/activities",
            json={
                "type": "note",
                "contact_id": contact["id"],
                "description": f"n{n}",
                "occurred_at": "2026-11-20T10:00:00",
            },
        )
    first = client.get("/api/activity-feed", params={"limit": 10}).json()
    rest = client.get(
        "/api/activity-feed",
        params={
            "limit": 10,
            "before": first["next_before"],
            "before_key": first["next_key"],
        },
    ).json()
    assert len({i["key"] for i in first["items"] + rest["items"]}) == 12


def test_fr67_dashboard_api_recalculates(client):
    before = client.get("/api/dashboard").json()["tiles"]["won_this_month"]
    deal = client.post(
        "/api/deals", json={"name": "X", "stage": "negotiation", "value": 5000}
    ).json()
    client.post(f"/api/deals/{deal['id']}/move", json={"stage": "won", "index": 0})
    after = client.get("/api/dashboard").json()
    assert after["tiles"]["won_this_month"] == before + 5000
    assert after["recent"]["items"][0]["kind"] == "won"
    _ = deals
