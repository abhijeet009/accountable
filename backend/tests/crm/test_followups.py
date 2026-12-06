"""BR-9: overdue and coming-up follow-ups, including today, day 7, day 8 and done items."""

from datetime import date, timedelta

from backend.crm.activities import follow_up_state, follow_ups
from backend.tests.conftest import make_activity, make_contact

TODAY = date(2026, 11, 29)


def test_br9_states():
    assert follow_up_state(None, False, TODAY) is None
    assert follow_up_state(TODAY - timedelta(days=1), False, TODAY) == "overdue"
    assert follow_up_state(TODAY, False, TODAY) == "coming_up"
    assert follow_up_state(TODAY + timedelta(days=7), False, TODAY) == "coming_up"
    assert follow_up_state(TODAY + timedelta(days=8), False, TODAY) == "later"
    assert follow_up_state(TODAY - timedelta(days=3), True, TODAY) == "done"


def test_br9_dashboard_lists_sorted_by_date(conn):
    contact = make_contact(conn)
    for days, done in [
        (-2, False),
        (-5, False),
        (0, False),
        (7, False),
        (8, False),
        (3, False),
        (-1, True),
        (1, True),
    ]:
        make_activity(
            conn,
            contact_id=contact["id"],
            description=f"d{days}",
            follow_up_date=(TODAY + timedelta(days=days)).isoformat(),
            follow_up_done=done,
        )
    make_activity(conn, contact_id=contact["id"], description="no follow-up")
    lists = follow_ups(conn)
    assert [a["description"] for a in lists["overdue"]] == ["d-5", "d-2"]
    assert [a["description"] for a in lists["coming_up"]] == ["d0", "d3", "d7"]
