"""Moves within and across columns, positions, renumbering and totals (FR-50 to FR-56, BR-8)."""

from sqlalchemy import select, update

from backend.crm.deals import GAP, create_deal, move_deal, pipeline
from backend.db import deals
from backend.tests.conftest import make_deal


def column(conn, stage):
    return [
        c["name"]
        for c in next(
            col for col in pipeline(conn)["columns"] if col["stage"] == stage
        )["cards"]
    ]


def three(conn, stage="new"):
    # Each new card goes to the top, so create in reverse to read A, B, C.
    for name in ("C", "B", "A"):
        make_deal(conn, name=name, stage=stage)


def test_fr56_new_deal_goes_to_the_top(conn):
    three(conn)
    create_deal(conn, {"name": "Top", "stage": "new", "value": 1})
    assert column(conn, "new") == ["Top", "A", "B", "C"]


def test_move_within_column_to_bottom_middle_and_top(conn):
    three(conn)
    a = next(c for c in pipeline(conn)["columns"][0]["cards"] if c["name"] == "A")
    move_deal(conn, a["id"], "new", 2)
    assert column(conn, "new") == ["B", "C", "A"]
    move_deal(conn, a["id"], "new", 1)
    assert column(conn, "new") == ["B", "A", "C"]
    move_deal(conn, a["id"], "new", 0)
    assert column(conn, "new") == ["A", "B", "C"]


def test_move_across_columns_keeps_others_in_place(conn):
    three(conn, "new")
    for name in ("Z", "Y"):
        make_deal(conn, name=name, stage="proposal")
    b = next(c for c in pipeline(conn)["columns"][0]["cards"] if c["name"] == "B")
    result = move_deal(conn, b["id"], "proposal", 1)
    assert result["deal"]["stage"] == "proposal"
    assert column(conn, "new") == ["A", "C"]
    assert column(conn, "proposal") == ["Y", "B", "Z"]


def test_positions_are_kept(conn):
    three(conn)
    c = next(x for x in pipeline(conn)["columns"][0]["cards"] if x["name"] == "C")
    move_deal(conn, c["id"], "new", 0)
    # A fresh read returns the same order.
    assert column(conn, "new") == ["C", "A", "B"]


def test_renumbers_when_the_gaps_run_out(conn):
    three(conn)
    ids = {c["name"]: c["id"] for c in pipeline(conn)["columns"][0]["cards"]}
    for pos, name in enumerate("ABC"):
        conn.execute(update(deals).where(deals.c.id == ids[name]).values(position=pos))
    move_deal(conn, ids["C"], "new", 1)
    assert column(conn, "new") == ["A", "C", "B"]
    positions = (
        conn.execute(
            select(deals.c.position)
            .where(deals.c.stage == "new")
            .order_by(deals.c.position)
        )
        .scalars()
        .all()
    )
    assert positions == [0, GAP, 2 * GAP]


def test_move_returns_totals_and_open_totals_leave_out_won_and_lost(conn):
    make_deal(conn, stage="new", value=10000)  # expected 1,000
    make_deal(conn, stage="negotiation", value=20000)  # expected 15,000
    make_deal(conn, stage="won", value=50000)
    lost = make_deal(conn, stage="lost", value=7000)
    result = move_deal(conn, lost["id"], "proposal", 0)  # expected 3,500
    assert result["totals"] == {
        "open_value": 37000,
        "open_expected_revenue": 19500,
        "open_count": 3,
    }
    cols = {c["stage"]: c for c in result["columns"]}
    assert cols["proposal"] == {
        "stage": "proposal",
        "count": 1,
        "value": 7000,
        "expected_revenue": 3500,
    }
    assert cols["won"]["value"] == 50000 and cols["won"]["expected_revenue"] == 50000
    assert cols["lost"]["count"] == 0


def test_br8_column_expected_revenue_sums_rounded_deals(conn):
    make_deal(conn, stage="new", value=10005)  # 1,000.5 → 1,001
    make_deal(conn, stage="new", value=10005)
    new = pipeline(conn)["columns"][0]
    assert new["expected_revenue"] == 2002


def test_move_api(client):
    deal = client.post(
        "/api/deals", json={"name": "X", "stage": "new", "value": 100}
    ).json()
    res = client.post(
        f"/api/deals/{deal['id']}/move", json={"stage": "qualified", "index": 0}
    )
    assert res.status_code == 200
    assert res.json()["deal"]["stage"] == "qualified"
    assert res.json()["totals"]["open_count"] == 1
    bad = client.post(
        f"/api/deals/{deal['id']}/move", json={"stage": "nowhere", "index": 0}
    )
    assert bad.status_code == 422 and bad.json()["errors"]["stage"] == "Choose a stage."
    board = client.get("/api/pipeline").json()
    assert [c["stage"] for c in board["columns"]] == [
        "new",
        "qualified",
        "proposal",
        "negotiation",
        "won",
        "lost",
    ]
    assert board["columns"][1]["cards"][0]["name"] == "X"
