"""The sample data meets spec section 1.6. --large creates the stated numbers. Reseeding replaces the data."""

from datetime import timedelta

from sqlalchemy import func, select

from backend import config
from backend.crm.activities import follow_ups
from backend.crm.dashboard import month_series
from backend.crm.deals import STAGES, is_late
from backend.db import activities, contacts, deals, organizations, stage_changes
from backend.seed import seed


def count(conn, table, *where):
    return conn.execute(
        select(func.count()).select_from(table).where(*where)
    ).scalar_one()


def test_sample_data_meets_the_spec(conn):
    seed(conn)
    today = config.today()
    assert 10 <= count(conn, organizations) <= 14
    industries = conn.execute(
        select(func.count(func.distinct(organizations.c.industry)))
    ).scalar_one()
    assert industries >= 6
    assert 35 <= count(conn, contacts) <= 45
    for status in ("lead", "qualified", "customer"):
        assert count(conn, contacts, contacts.c.status == status) > 0
    assert count(conn, contacts, contacts.c.organization_id.is_(None)) > 0
    assert 40 <= count(conn, deals) <= 50
    for stage in STAGES:
        assert count(conn, deals, deals.c.stage == stage) > 0
    # Won and lost deals in each of the last 6 months, with revenue rising overall.
    months = month_series(conn, today)
    assert all(m["deals"] > 0 for m in months)
    assert months[-1]["revenue"] > months[0]["revenue"]
    for offset in range(-5, 1):
        start, end = (
            config.add_months(today, offset),
            config.add_months(today, offset + 1),
        )
        assert (
            count(
                conn,
                deals,
                deals.c.stage == "lost",
                deals.c.close_date >= start,
                deals.c.close_date < end,
            )
            > 0
        )
    # Open deals expected to close over the next 3 months, and at least 3 late deals.
    open_rows = conn.execute(
        select(deals.c.stage, deals.c.close_date).where(deals.c.stage.in_(STAGES[:4]))
    ).all()
    assert any(r.close_date > today + timedelta(days=30) for r in open_rows)
    assert all(r.close_date <= today + timedelta(days=92) for r in open_rows)
    assert sum(is_late(r.stage, r.close_date, today) for r in open_rows) >= 3
    # About 120 activities of all three types, and the follow-ups.
    assert 110 <= count(conn, activities) <= 130
    for kind in ("note", "call", "email"):
        assert count(conn, activities, activities.c.type == kind) > 0
    lists = follow_ups(conn)
    assert len(lists["overdue"]) >= 3 and len(lists["coming_up"]) >= 4
    assert count(conn, activities, activities.c.follow_up_done.is_(True)) > 0
    # Stage changes match each deal's history: the last change of each deal ends in its stage.
    for deal in conn.execute(select(deals.c.id, deals.c.stage)).all():
        last = conn.execute(
            select(stage_changes.c.to_stage)
            .where(stage_changes.c.deal_id == deal.id)
            .order_by(stage_changes.c.changed_at.desc())
            .limit(1)
        ).scalar()
        assert last in (None, deal.stage)
        if deal.stage != "new":
            assert last == deal.stage
    # Nothing happens in the future.
    assert count(conn, activities, activities.c.occurred_at > config.now()) == 0
    assert count(conn, stage_changes, stage_changes.c.changed_at > config.now()) == 0
    assert count(conn, deals, deals.c.stage == "won", deals.c.close_date > today) == 0


def test_sample_data_on_the_first_of_a_month(conn, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_TODAY", "2027-01-01")
    seed(conn)
    months = month_series(conn, config.today())
    assert months[-1]["deals"] > 0
    assert (
        count(conn, deals, deals.c.close_date > config.today(), deals.c.stage == "won")
        == 0
    )


def test_large_seed_counts(conn):
    counts = seed(conn, large=True)
    assert counts["organizations"] == counts["contacts"] == counts["deals"] == 1000
    assert counts["activities"] == 5000
    assert count(conn, deals) == 1000


def test_reseeding_replaces_the_data(conn):
    seed(conn)
    conn.execute(organizations.insert().values(name="Extra", created_at=config.now()))
    seed(conn)
    assert count(conn, organizations, organizations.c.name == "Extra") == 0
    assert count(conn, organizations) == 12


def test_sample_names_are_unique(conn):
    seed(conn)
    for table in (organizations, contacts, deals):
        names = conn.execute(select(table.c.name)).scalars().all()
        assert len(names) == len(set(names)), table.name
