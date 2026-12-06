"""Deals: stage rules (BR-1 to BR-6, BR-8), the late flag, positions, the pipeline board, moves and BR-10 for deals."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal

from fastapi import APIRouter, Query, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import (
    Connection,
    and_,
    case,
    delete,
    func,
    insert,
    literal,
    select,
    update,
)

from backend import config
from backend.crm import validation as v
from backend.crm.contacts import contact_exists
from backend.crm.listing import Direction, Page, apply_search, paged
from backend.crm.organizations import organization_exists
from backend.db import (
    Conn,
    activities,
    contacts,
    deals,
    insert_row,
    organizations,
    stage_changes,
)

STAGES = ("new", "qualified", "proposal", "negotiation", "won", "lost")
OPEN_STAGES = ("new", "qualified", "proposal", "negotiation")
CLOSED_STAGES = ("won", "lost")
Stage = Literal["new", "qualified", "proposal", "negotiation", "won", "lost"]

# BR-1: the usual probability for each stage.
USUAL_PROBABILITY = {
    "new": 10,
    "qualified": 25,
    "proposal": 50,
    "negotiation": 75,
    "won": 100,
    "lost": 0,
}

# Cards are spaced this far apart, so most moves change one row (see the plan's risks).
GAP = 1024

router = APIRouter(tags=["deals"])


# ---------- Rules as plain functions ----------


def is_open(stage: str) -> bool:
    """BR-4: open means any stage except Won and Lost."""
    return stage in OPEN_STAGES


def is_late(stage: str, close_date: date | None, today: date | None = None) -> bool:
    """BR-5: open and past its close date."""
    today = today or config.today()
    return is_open(stage) and close_date is not None and close_date < today


def expected_revenue(value: int, probability: int) -> int:
    """BR-8: value × probability ÷ 100, rounded to whole dollars (halves round up)."""
    return (value * probability + 50) // 100


def record_stage_change(
    conn: Connection,
    deal_id: int,
    from_stage: str,
    to_stage: str,
    at: datetime | None = None,
) -> None:
    """BR-6: one entry for each change of stage."""
    conn.execute(
        insert(stage_changes).values(
            deal_id=deal_id,
            from_stage=from_stage,
            to_stage=to_stage,
            changed_at=at or config.now(),
        )
    )


def stage_change_values(
    current: dict[str, Any], new_stage: str, patch: dict[str, Any] | None = None
) -> dict[str, Any]:
    """The values that follow from changing stage (BR-2 and BR-3).

    A probability or close date sent in the same change, and different from the stored one,
    was set by hand and is kept.
    """
    patch = patch or {}
    values: dict[str, Any] = {"stage": new_stage}
    hand_probability = patch.get("probability")
    if hand_probability is not None and hand_probability != current["probability"]:
        values["probability"] = hand_probability
    else:
        values["probability"] = USUAL_PROBABILITY[new_stage]
    if new_stage in CLOSED_STAGES:
        hand_date = patch.get("close_date", current["close_date"])
        values["close_date"] = (
            hand_date if hand_date != current["close_date"] else config.today()
        )
    return values


# ---------- Models ----------


class DealIn(BaseModel):
    name: str | None = Field(default=None, validate_default=True)
    organization_id: int | None = None
    contact_id: int | None = None
    stage: str | None = Field(default=None, validate_default=True)
    value: int | None = Field(default=None, validate_default=True)
    probability: int | None = None
    close_date: date | None = None

    @field_validator("name", mode="before")
    @classmethod
    def _name(cls, value: Any) -> str:
        return v.required_name(value, "deal")

    @field_validator("organization_id", "contact_id", mode="before")
    @classmethod
    def _ids(cls, value: Any) -> int | None:
        return v.optional_id(value)

    @field_validator("stage", mode="before")
    @classmethod
    def _stage(cls, value: Any) -> str:
        return v.choice(value, STAGES, "stage")

    @field_validator("value", mode="before")
    @classmethod
    def _value(cls, value: Any) -> int:
        return v.deal_value(value)

    @field_validator("probability", mode="before")
    @classmethod
    def _probability(cls, value: Any) -> int | None:
        return v.probability(value)

    @field_validator("close_date", mode="before")
    @classmethod
    def _close_date(cls, value: Any) -> date | None:
        return v.optional_date(value)


class DealPatch(BaseModel):
    name: str | None = None
    organization_id: int | None = None
    contact_id: int | None = None
    stage: str | None = None
    value: int | float | str | None = None
    probability: int | float | str | None = None
    close_date: str | None = None


class Deal(BaseModel):
    id: int
    name: str
    organization_id: int | None
    organization_name: str | None
    contact_id: int | None
    contact_name: str | None
    stage: Stage
    value: int
    probability: int
    expected_revenue: int
    close_date: date | None
    position: int
    late: bool
    created_at: datetime


class DealPage(Page[Deal]):
    open_value: int


class DealImpact(BaseModel):
    activities: int
    stage_changes: int


class MoveIn(BaseModel):
    stage: str
    index: int = Field(ge=0)


class ColumnTotals(BaseModel):
    stage: Stage
    count: int
    value: int
    expected_revenue: int


class BoardTotals(BaseModel):
    open_value: int
    open_expected_revenue: int
    open_count: int


class Card(BaseModel):
    id: int
    name: str
    organization_name: str | None
    value: int
    probability: int
    close_date: date | None
    late: bool


class Column(ColumnTotals):
    cards: list[Card]


class Pipeline(BaseModel):
    columns: list[Column]
    totals: BoardTotals


class MoveResult(BaseModel):
    deal: Deal
    columns: list[ColumnTotals]
    totals: BoardTotals


# ---------- Queries ----------


def _late_expr(today: date):
    return and_(
        deals.c.stage.in_(OPEN_STAGES),
        deals.c.close_date.is_not(None),
        deals.c.close_date < today,
    )


def _expected_expr():
    return (deals.c.value * deals.c.probability + 50) // 100


def _stage_order():
    return case({s: i for i, s in enumerate(STAGES)}, value=deals.c.stage)


def _base():
    return select(
        *deals.c,
        organizations.c.name.label("organization_name"),
        contacts.c.name.label("contact_name"),
        _expected_expr().label("expected_revenue"),
        case((_late_expr(config.today()), literal(True)), else_=literal(False)).label(
            "late"
        ),
    ).select_from(
        deals.outerjoin(
            organizations, organizations.c.id == deals.c.organization_id
        ).outerjoin(contacts, contacts.c.id == deals.c.contact_id)
    )


def _row(row: Any) -> dict[str, Any]:
    out = dict(row)
    out["late"] = bool(out["late"])
    return out


def list_deals(
    conn: Connection,
    *,
    q: str | None = None,
    stage: str | None = None,
    sort: str | None = None,
    direction: Direction | None = None,
    page: int = 1,
    page_size: int = 25,
    organization_id: int | None = None,
    contact_id: int | None = None,
) -> dict[str, Any]:
    stmt = apply_search(
        _base(), q, [deals.c.name, organizations.c.name, contacts.c.name, deals.c.stage]
    )
    if stage in STAGES:
        stmt = stmt.where(deals.c.stage == stage)
    if organization_id is not None:
        stmt = stmt.where(deals.c.organization_id == organization_id)
    if contact_id is not None:
        stmt = stmt.where(deals.c.contact_id == contact_id)
    filtered = stmt.subquery()
    open_value = conn.execute(
        select(func.coalesce(func.sum(filtered.c.value), 0)).where(
            filtered.c.stage.in_(OPEN_STAGES)
        )
    ).scalar_one()
    sub = stmt.add_columns(_stage_order().label("stage_order")).subquery()
    sort_columns = {
        "name": func.lower(sub.c.name),
        "organization_name": func.lower(sub.c.organization_name),
        "contact_name": func.lower(sub.c.contact_name),
        "stage": sub.c.stage_order,
        "value": sub.c.value,
        "probability": sub.c.probability,
        "close_date": sub.c.close_date,
    }
    rows, total, page = paged(
        conn,
        select(sub),
        sort_columns=sort_columns,
        sort=sort,
        direction=direction,
        default_sort="close_date",
        tiebreak=sub.c.id,
        page=page,
        page_size=page_size,
    )
    return {
        "items": [_row(r) for r in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
        "open_value": int(open_value),
    }


def get_deal(conn: Connection, deal_id: int) -> dict[str, Any]:
    row = conn.execute(_base().where(deals.c.id == deal_id)).mappings().first()
    if row is None:
        raise v.NotFound()
    return _row(row)


def _check_links(conn: Connection, clean: dict[str, Any]) -> None:
    errors = {}
    if not organization_exists(conn, clean.get("organization_id")):
        errors["organization_id"] = v.MESSAGES["organization"]
    if not contact_exists(conn, clean.get("contact_id")):
        errors["contact_id"] = v.MESSAGES["contact"]
    if errors:
        raise v.ValidationFailed(errors)


def _top_position(conn: Connection, stage: str, exclude_id: int | None = None) -> int:
    """A position above every card in the column, so a new card goes to the top (FR-56)."""
    stmt = select(func.min(deals.c.position)).where(deals.c.stage == stage)
    if exclude_id is not None:
        stmt = stmt.where(deals.c.id != exclude_id)
    lowest = conn.execute(stmt).scalar()
    return 0 if lowest is None else lowest - GAP


def create_deal(conn: Connection, data: dict[str, Any]) -> dict[str, Any]:
    clean = v.validate(DealIn, data).model_dump()
    _check_links(conn, clean)
    if clean["probability"] is None:
        clean["probability"] = USUAL_PROBABILITY[clean["stage"]]
    if clean["stage"] in CLOSED_STAGES and clean["close_date"] is None:
        clean["close_date"] = config.today()
    clean["position"] = _top_position(conn, clean["stage"])
    new_id = insert_row(conn, deals, **clean, created_at=config.now())
    return get_deal(conn, new_id)


def update_deal(
    conn: Connection, deal_id: int, patch: dict[str, Any]
) -> dict[str, Any]:
    """Edit a deal. A change of stage applies BR-2, BR-3 and BR-6 and puts the card at the top of its new column."""
    current = get_deal(conn, deal_id)
    merged = {k: current[k] for k in DealIn.model_fields} | patch
    clean = v.validate(DealIn, merged).model_dump()
    _check_links(conn, clean)
    sent = {k: clean[k] for k in patch if k in clean}
    if clean["stage"] != current["stage"]:
        clean |= stage_change_values(current, clean["stage"], sent)
        clean["position"] = _top_position(conn, clean["stage"], exclude_id=deal_id)
        record_stage_change(conn, deal_id, current["stage"], clean["stage"])
    elif clean["probability"] is None:
        clean["probability"] = USUAL_PROBABILITY[clean["stage"]]
    conn.execute(update(deals).where(deals.c.id == deal_id).values(**clean))
    return get_deal(conn, deal_id)


def move_deal(conn: Connection, deal_id: int, stage: str, index: int) -> dict[str, Any]:
    """Move a card to a column and place (FR-53). Positions are renumbered only when the gaps run out."""
    if stage not in STAGES:
        raise v.ValidationFailed({"stage": v.MESSAGES["stage"]})
    current = get_deal(conn, deal_id)
    column = conn.execute(
        select(deals.c.id, deals.c.position)
        .where(deals.c.stage == stage, deals.c.id != deal_id)
        .order_by(deals.c.position, deals.c.id)
    ).all()
    index = max(0, min(index, len(column)))
    values: dict[str, Any] = {}
    if not column:
        values["position"] = 0
    elif index == 0:
        values["position"] = column[0].position - GAP
    elif index == len(column):
        values["position"] = column[-1].position + GAP
    else:
        before, after = column[index - 1].position, column[index].position
        if after - before >= 2:
            values["position"] = (before + after) // 2
        else:
            ids = [r.id for r in column]
            ids.insert(index, deal_id)
            for i, other_id in enumerate(ids):
                if other_id != deal_id:
                    conn.execute(
                        update(deals)
                        .where(deals.c.id == other_id)
                        .values(position=i * GAP)
                    )
            values["position"] = index * GAP
    if stage != current["stage"]:
        values |= stage_change_values(current, stage)
        record_stage_change(conn, deal_id, current["stage"], stage)
    conn.execute(update(deals).where(deals.c.id == deal_id).values(**values))
    summary = pipeline_totals(conn)
    return {"deal": get_deal(conn, deal_id), **summary}


def pipeline_totals(conn: Connection) -> dict[str, Any]:
    """Count, value and expected revenue for each column, and the open totals (FR-50, FR-51)."""
    rows = {
        r.stage: r
        for r in conn.execute(
            select(
                deals.c.stage,
                func.count().label("count"),
                func.coalesce(func.sum(deals.c.value), 0).label("value"),
                func.coalesce(func.sum(_expected_expr()), 0).label("expected_revenue"),
            ).group_by(deals.c.stage)
        ).all()
    }
    columns: list[dict[str, Any]] = [
        {
            "stage": s,
            "count": rows[s].count if s in rows else 0,
            "value": int(rows[s].value) if s in rows else 0,
            "expected_revenue": int(rows[s].expected_revenue) if s in rows else 0,
        }
        for s in STAGES
    ]
    open_cols = [c for c in columns if c["stage"] in OPEN_STAGES]
    totals = {
        "open_value": sum(c["value"] for c in open_cols),
        "open_expected_revenue": sum(c["expected_revenue"] for c in open_cols),
        "open_count": sum(c["count"] for c in open_cols),
    }
    return {"columns": columns, "totals": totals}


def pipeline(conn: Connection) -> dict[str, Any]:
    summary = pipeline_totals(conn)
    cards: dict[str, list[dict[str, Any]]] = {s: [] for s in STAGES}
    rows = (
        conn.execute(
            select(
                deals.c.id,
                deals.c.name,
                deals.c.stage,
                deals.c.value,
                deals.c.probability,
                deals.c.close_date,
                organizations.c.name.label("organization_name"),
            )
            .select_from(
                deals.outerjoin(
                    organizations, organizations.c.id == deals.c.organization_id
                )
            )
            .order_by(deals.c.position, deals.c.id)
        )
        .mappings()
        .all()
    )
    today = config.today()
    for r in rows:
        card = dict(r)
        card["late"] = is_late(card["stage"], card["close_date"], today)
        cards[card.pop("stage")].append(card)
    columns = [c | {"cards": cards[c["stage"]]} for c in summary["columns"]]
    return {"columns": columns, "totals": summary["totals"]}


def deal_delete_impact(conn: Connection, deal_id: int) -> dict[str, int]:
    get_deal(conn, deal_id)
    n_acts = conn.execute(
        select(func.count()).where(activities.c.deal_id == deal_id)
    ).scalar_one()
    n_changes = conn.execute(
        select(func.count()).where(stage_changes.c.deal_id == deal_id)
    ).scalar_one()
    return {"activities": n_acts, "stage_changes": n_changes}


def delete_deal(conn: Connection, deal_id: int) -> None:
    """BR-10: a deal's activities and stage changes are deleted with it."""
    get_deal(conn, deal_id)
    conn.execute(delete(activities).where(activities.c.deal_id == deal_id))
    conn.execute(delete(stage_changes).where(stage_changes.c.deal_id == deal_id))
    conn.execute(delete(deals).where(deals.c.id == deal_id))


def deal_exists(conn: Connection, deal_id: int | None) -> bool:
    if deal_id is None:
        return True
    return (
        conn.execute(select(deals.c.id).where(deals.c.id == deal_id)).first()
        is not None
    )


# ---------- Routes ----------


@router.get("/deals", response_model=DealPage)
def route_list(
    conn: Conn,
    q: str | None = None,
    stage: Stage | None = None,
    sort: str | None = None,
    dir: Direction | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=200),
    organization_id: int | None = None,
    contact_id: int | None = None,
):
    return list_deals(
        conn,
        q=q,
        stage=stage,
        sort=sort,
        direction=dir,
        page=page,
        page_size=page_size,
        organization_id=organization_id,
        contact_id=contact_id,
    )


@router.post("/deals", response_model=Deal, status_code=201)
def route_create(conn: Conn, body: DealPatch):
    return create_deal(conn, body.model_dump(exclude_unset=True))


@router.get("/deals/{deal_id}", response_model=Deal)
def route_get(conn: Conn, deal_id: int):
    return get_deal(conn, deal_id)


@router.patch("/deals/{deal_id}", response_model=Deal)
def route_update(conn: Conn, deal_id: int, body: DealPatch):
    return update_deal(conn, deal_id, body.model_dump(exclude_unset=True))


@router.get("/deals/{deal_id}/delete-impact", response_model=DealImpact)
def route_impact(conn: Conn, deal_id: int):
    return deal_delete_impact(conn, deal_id)


@router.delete("/deals/{deal_id}", status_code=204)
def route_delete(conn: Conn, deal_id: int):
    delete_deal(conn, deal_id)
    return Response(status_code=204)


@router.post("/deals/{deal_id}/move", response_model=MoveResult)
def route_move(conn: Conn, deal_id: int, body: MoveIn):
    return move_deal(conn, deal_id, body.stage, body.index)


@router.get("/pipeline", response_model=Pipeline)
def route_pipeline(conn: Conn):
    return pipeline(conn)
