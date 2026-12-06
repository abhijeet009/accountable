"""BR-1 to BR-6: probability, close date, open and late, and stage change entries."""

from datetime import date

import pytest
from sqlalchemy import select

from backend.crm.deals import (
    USUAL_PROBABILITY,
    expected_revenue,
    get_deal,
    is_late,
    is_open,
    move_deal,
    update_deal,
)
from backend.db import stage_changes
from backend.tests.conftest import make_deal

TODAY = date(2026, 11, 29)


def changes(conn, deal_id):
    return conn.execute(
        select(stage_changes.c.from_stage, stage_changes.c.to_stage)
        .where(stage_changes.c.deal_id == deal_id)
        .order_by(stage_changes.c.id)
    ).all()


def test_br1_usual_probability_for_each_stage():
    assert USUAL_PROBABILITY == {
        "new": 10,
        "qualified": 25,
        "proposal": 50,
        "negotiation": 75,
        "won": 100,
        "lost": 0,
    }


@pytest.mark.parametrize("stage", list(USUAL_PROBABILITY))
def test_br1_new_deal_gets_its_stage_probability(conn, stage):
    assert make_deal(conn, stage=stage)["probability"] == USUAL_PROBABILITY[stage]


def test_br2_probability_follows_the_stage(conn):
    deal = make_deal(conn, stage="new")
    assert update_deal(conn, deal["id"], {"stage": "proposal"})["probability"] == 50


def test_br2_hand_probability_is_kept_until_next_stage_change(conn):
    deal = make_deal(conn, stage="qualified")
    deal = update_deal(conn, deal["id"], {"probability": 40})
    assert deal["probability"] == 40
    deal = update_deal(conn, deal["id"], {"name": "Renamed"})
    assert deal["probability"] == 40
    deal = update_deal(conn, deal["id"], {"stage": "negotiation"})
    assert deal["probability"] == 75


def test_br2_hand_probability_sent_with_a_stage_change_is_kept(conn):
    deal = make_deal(conn, stage="qualified")
    deal = update_deal(conn, deal["id"], {"stage": "proposal", "probability": 60})
    assert deal["probability"] == 60


def test_br2_move_also_sets_probability(conn):
    deal = make_deal(conn, stage="new", probability=33)
    moved = move_deal(conn, deal["id"], "negotiation", 0)["deal"]
    assert moved["probability"] == 75


def test_br3_won_sets_close_date_to_today(conn):
    deal = make_deal(conn, stage="negotiation", close_date="2027-01-15")
    deal = update_deal(conn, deal["id"], {"stage": "won"})
    assert deal["close_date"] == TODAY


def test_br3_lost_by_move_sets_close_date_to_today(conn):
    deal = make_deal(conn, stage="proposal", close_date="2026-10-01")
    assert move_deal(conn, deal["id"], "lost", 0)["deal"]["close_date"] == TODAY


def test_br3_moving_back_to_open_keeps_the_date(conn):
    deal = make_deal(conn, stage="negotiation", close_date="2027-01-15")
    update_deal(conn, deal["id"], {"stage": "won"})
    deal = update_deal(conn, deal["id"], {"stage": "proposal"})
    assert deal["close_date"] == TODAY


def test_br3_close_date_can_be_edited_by_hand(conn):
    deal = make_deal(conn, stage="negotiation")
    update_deal(conn, deal["id"], {"stage": "won"})
    deal = update_deal(conn, deal["id"], {"close_date": "2026-11-20"})
    assert deal["close_date"] == date(2026, 11, 20)


def test_br3_new_won_deal_without_date_gets_today(conn):
    assert make_deal(conn, stage="won")["close_date"] == TODAY


@pytest.mark.parametrize(
    "stage, expected",
    [
        ("new", True),
        ("qualified", True),
        ("proposal", True),
        ("negotiation", True),
        ("won", False),
        ("lost", False),
    ],
)
def test_br4_open_stages(stage, expected):
    assert is_open(stage) is expected


def test_br5_late_is_open_and_past_close_date():
    assert is_late("proposal", date(2026, 11, 28), TODAY)
    assert not is_late("proposal", TODAY, TODAY)
    assert not is_late("proposal", None, TODAY)
    assert not is_late("won", date(2026, 1, 1), TODAY)
    assert not is_late("lost", date(2026, 1, 1), TODAY)


def test_br5_late_flag_on_the_record(conn):
    assert make_deal(conn, stage="proposal", close_date="2026-11-15")["late"] is True
    assert make_deal(conn, stage="proposal", close_date="2026-12-15")["late"] is False


def test_br6_stage_change_entry_on_each_change(conn):
    deal = make_deal(conn, stage="new")
    update_deal(conn, deal["id"], {"stage": "qualified"})
    move_deal(conn, deal["id"], "won", 0)
    move_deal(conn, deal["id"], "proposal", 0)
    assert changes(conn, deal["id"]) == [
        ("new", "qualified"),
        ("qualified", "won"),
        ("won", "proposal"),
    ]


def test_br6_no_entry_on_reorder_or_other_edits(conn):
    a = make_deal(conn, stage="new")
    make_deal(conn, stage="new")
    move_deal(conn, a["id"], "new", 1)
    update_deal(conn, a["id"], {"value": 5000})
    assert changes(conn, a["id"]) == []


def test_br8_expected_revenue_rounds_to_whole_dollars(conn):
    assert expected_revenue(12500, 75) == 9375
    assert expected_revenue(10001, 50) == 5001  # 5000.5 rounds up
    assert expected_revenue(999, 10) == 100  # 99.9
    assert (
        get_deal(conn, make_deal(conn, stage="qualified", value=12500)["id"])[
            "expected_revenue"
        ]
        == 3125
    )
