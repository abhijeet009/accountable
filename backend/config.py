"""Settings from the environment, and the only place the app reads the clock (BR-11)."""

from __future__ import annotations

import os
from datetime import date, datetime, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DATABASE_URL = "sqlite:///data/accountable.db"


def database_url() -> str:
    """The database URL. A relative SQLite path is resolved against the repo root."""
    url = os.environ.get("ACCOUNTABLE_DATABASE_URL") or DEFAULT_DATABASE_URL
    prefix = "sqlite:///"
    if (
        url.startswith(prefix)
        and not url.startswith(prefix + "/")
        and ":memory:" not in url
    ):
        url = prefix + str(ROOT / url[len(prefix) :])
    return url


def is_default_database(url: str | None = None) -> bool:
    """True when the URL points at the user's own database file (NFR-7)."""
    url = url or database_url()
    default = DEFAULT_DATABASE_URL.replace("sqlite:///", "sqlite:///" + str(ROOT) + "/")
    return url == default or url == DEFAULT_DATABASE_URL


def refuse_default_database() -> None:
    """Tests call this so they can never touch the user's data (NFR-7)."""
    if not os.environ.get("ACCOUNTABLE_DATABASE_URL") or is_default_database():
        raise RuntimeError(
            "Tests must set ACCOUNTABLE_DATABASE_URL to a temporary database, "
            "not the default data/accountable.db."
        )


def today() -> date:
    """Today in the computer's local time zone. ACCOUNTABLE_TODAY fixes it for tests."""
    fixed = os.environ.get("ACCOUNTABLE_TODAY")
    if fixed:
        return date.fromisoformat(fixed)
    return datetime.now().date()


def now() -> datetime:
    """The local date and time, without a time zone. Uses the fixed day in tests."""
    current = datetime.now().replace(microsecond=0)
    if os.environ.get("ACCOUNTABLE_TODAY"):
        return datetime.combine(today(), current.time())
    return current


def month_start(d: date) -> date:
    return d.replace(day=1)


def add_months(d: date, months: int) -> date:
    """The first day of the month `months` away from d's month."""
    index = d.year * 12 + (d.month - 1) + months
    return date(index // 12, index % 12 + 1, 1)


def month_range(d: date) -> tuple[date, date]:
    """First day of d's month, and first day of the next month (exclusive end)."""
    return month_start(d), add_months(d, 1)


def start_of_day(d: date) -> datetime:
    return datetime.combine(d, time.min)
