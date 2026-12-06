"""The dashboard: six key figures, the 6-month series, the funnel and follow-ups, all as SQL aggregates (FR-60 to FR-67)."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import Connection, and_, case, func, select

from backend import config
from backend.crm.activities import Activity, Feed, activity_feed, follow_ups
from backend.crm.deals import OPEN_STAGES, BoardTotals, ColumnTotals, pipeline_totals
from backend.db import Conn, activities, deals

MONTHS = 6

router = APIRouter(tags=["dashboard"])


class MonthFigure(BaseModel):
    month: date
    label: str
    revenue: int
    deals: int
    current: bool


class Tiles(BaseModel):
    open_value: int
    open_count: int
    expected_revenue: int
    won_this_month: int
    won_last_month: int
    won_change_pct: int | None
    deals_won_this_month: int
    deals_won_last_month: int
    average_won_deal: int
    overdue_follow_ups: int
    coming_up_follow_ups: int
    month_label: str
    last_month_label: str


class FollowUps(BaseModel):
    overdue: list[Activity]
    coming_up: list[Activity]


class Dashboard(BaseModel):
    today: date
    tiles: Tiles
    months: list[MonthFigure]
    funnel: list[ColumnTotals]
    totals: BoardTotals
    follow_ups: FollowUps
    recent: Feed


def month_series(conn: Connection, today: date) -> list[dict[str, Any]]:
    """Revenue won and deals won for each of the last 6 months, current month last (FR-61, FR-62).

    A deal counts in the month of its close date.
    """
    starts = [config.add_months(today, i) for i in range(-(MONTHS - 1), 1)]
    ends = starts[1:] + [config.add_months(today, 1)]
    columns = []
    for i, (start, end) in enumerate(zip(starts, ends)):
        in_month = and_(deals.c.close_date >= start, deals.c.close_date < end)
        columns.append(
            func.coalesce(func.sum(case((in_month, deals.c.value), else_=0)), 0).label(
                f"r{i}"
            )
        )
        columns.append(
            func.coalesce(func.sum(case((in_month, 1), else_=0)), 0).label(f"n{i}")
        )
    row = conn.execute(select(*columns).where(deals.c.stage == "won")).mappings().one()
    return [
        {
            "month": start,
            "label": start.strftime("%b"),
            "revenue": int(row[f"r{i}"]),
            "deals": int(row[f"n{i}"]),
            "current": i == MONTHS - 1,
        }
        for i, start in enumerate(starts)
    ]


def follow_up_counts(conn: Connection, today: date) -> tuple[int, int]:
    open_follow_up = and_(
        activities.c.follow_up_date.is_not(None), activities.c.follow_up_done.is_(False)
    )
    overdue = func.sum(
        case((and_(open_follow_up, activities.c.follow_up_date < today), 1), else_=0)
    )
    coming = func.sum(
        case(
            (
                and_(
                    open_follow_up,
                    activities.c.follow_up_date >= today,
                    activities.c.follow_up_date <= today + timedelta(days=7),
                ),
                1,
            ),
            else_=0,
        )
    )
    row = conn.execute(
        select(func.coalesce(overdue, 0), func.coalesce(coming, 0))
    ).one()
    return int(row[0]), int(row[1])


def dashboard(conn: Connection) -> dict[str, Any]:
    today = config.today()
    summary = pipeline_totals(conn)
    months = month_series(conn, today)
    this_month, last_month = months[-1], months[-2]
    won_6 = sum(m["revenue"] for m in months)
    n_6 = sum(m["deals"] for m in months)
    overdue, coming_up = follow_up_counts(conn, today)
    change = None
    if last_month["revenue"] > 0:
        change = round(
            (this_month["revenue"] - last_month["revenue"])
            * 100
            / last_month["revenue"]
        )
    totals = summary["totals"]
    tiles = {
        "open_value": totals["open_value"],
        "open_count": totals["open_count"],
        "expected_revenue": totals["open_expected_revenue"],
        "won_this_month": this_month["revenue"],
        "won_last_month": last_month["revenue"],
        "won_change_pct": change,
        "deals_won_this_month": this_month["deals"],
        "deals_won_last_month": last_month["deals"],
        "average_won_deal": round(won_6 / n_6) if n_6 else 0,
        "overdue_follow_ups": overdue,
        "coming_up_follow_ups": coming_up,
        "month_label": this_month["label"],
        "last_month_label": last_month["label"],
    }
    return {
        "today": today,
        "tiles": tiles,
        "months": months,
        "funnel": [c for c in summary["columns"] if c["stage"] in OPEN_STAGES],
        "totals": totals,
        "follow_ups": follow_ups(conn),
        "recent": activity_feed(conn, limit=10),
    }


@router.get("/dashboard", response_model=Dashboard)
def route_dashboard(conn: Conn):
    return dashboard(conn)
