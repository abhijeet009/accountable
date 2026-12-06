"""Shared search, sorting and paging for the three tables (FR-10, FR-12, FR-14)."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from typing import Any, Literal

from pydantic import BaseModel
from sqlalchemy import ColumnElement, Connection, Select, func, or_, select

PAGE_SIZE = 25
Direction = Literal["asc", "desc"]


class Page[T](BaseModel):
    items: list[T]
    total: int
    page: int
    page_size: int


def search_filter(
    q: str | None, columns: Sequence[ColumnElement[Any]]
) -> ColumnElement[bool] | None:
    """Case-insensitive match of q anywhere in any of the columns. Works on SQLite and Postgres."""
    text = (q or "").strip()
    if not text:
        return None
    escaped = text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    pattern = f"%{escaped}%"
    return or_(*[col.ilike(pattern, escape="\\") for col in columns])


def apply_search(
    stmt: Select, q: str | None, columns: Sequence[ColumnElement[Any]]
) -> Select:
    condition = search_filter(q, columns)
    return stmt if condition is None else stmt.where(condition)


def paged(
    conn: Connection,
    stmt: Select,
    *,
    sort_columns: Mapping[str, ColumnElement[Any]],
    sort: str | None,
    direction: Direction | None,
    default_sort: str,
    tiebreak: ColumnElement[Any],
    page: int,
    page_size: int = PAGE_SIZE,
) -> tuple[list[dict[str, Any]], int, int]:
    """Count, sort and cut one page. Empty values sort last in either direction.

    Returns the rows, the total and the page actually used (clamped to the last page).
    """
    total = conn.execute(
        select(func.count()).select_from(stmt.order_by(None).subquery())
    ).scalar_one()
    key = sort if sort is not None and sort in sort_columns else default_sort
    column = sort_columns[key]
    ordered = column.desc() if direction == "desc" else column.asc()
    stmt = stmt.order_by(column.is_(None), ordered, tiebreak)
    page_size = max(1, min(page_size, 200))
    last_page = max(1, -(-total // page_size))
    page = max(1, min(page, last_page))
    rows = (
        conn.execute(stmt.limit(page_size).offset((page - 1) * page_size))
        .mappings()
        .all()
    )
    return [dict(r) for r in rows], total, page
