"""Activities and follow-ups (BR-7, BR-9), the timeline that merges activities and stage changes, and the activity feed."""

from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Any, Literal

from fastapi import APIRouter, Query, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import Connection, and_, delete, or_, select, update

from backend import config
from backend.crm import validation as v
from backend.crm.contacts import contact_exists
from backend.crm.deals import deal_exists
from backend.db import Conn, activities, contacts, deals, insert_row, stage_changes

TYPES = ("note", "call", "email")
ActivityType = Literal["note", "call", "email"]
FollowUpState = Literal["overdue", "coming_up", "later", "done"]

router = APIRouter(tags=["activities"])


# ---------- Rules ----------


def follow_up_state(
    follow_up_date: date | None, done: bool, today: date | None = None
) -> str | None:
    """BR-9: overdue before today and not done; coming up today or within the next 7 days."""
    if follow_up_date is None:
        return None
    if done:
        return "done"
    today = today or config.today()
    if follow_up_date < today:
        return "overdue"
    if follow_up_date <= today + timedelta(days=7):
        return "coming_up"
    return "later"


# ---------- Models ----------


class ActivityIn(BaseModel):
    type: str | None = Field(default=None, validate_default=True)
    contact_id: int | None = None
    deal_id: int | None = None
    description: str | None = Field(default=None, validate_default=True)
    occurred_at: datetime | None = Field(default=None, validate_default=True)
    follow_up_date: date | None = None
    follow_up_done: bool = False

    @field_validator("type", mode="before")
    @classmethod
    def _type(cls, value: Any) -> str:
        return v.choice(value, TYPES, "type")

    @field_validator("contact_id", "deal_id", mode="before")
    @classmethod
    def _ids(cls, value: Any) -> int | None:
        return v.optional_id(value)

    @field_validator("description", mode="before")
    @classmethod
    def _description(cls, value: Any) -> str:
        text = v.clean(value)
        if not text:
            raise ValueError(v.MESSAGES["description"])
        return text

    @field_validator("occurred_at", mode="before")
    @classmethod
    def _occurred_at(cls, value: Any) -> datetime:
        return v.optional_datetime(value) or config.now()

    @field_validator("follow_up_date", mode="before")
    @classmethod
    def _follow_up_date(cls, value: Any) -> date | None:
        return v.optional_date(value)

    @field_validator("follow_up_done", mode="before")
    @classmethod
    def _done(cls, value: Any) -> bool:
        return bool(value)


class ActivityPatch(BaseModel):
    type: str | None = None
    contact_id: int | None = None
    deal_id: int | None = None
    description: str | None = None
    occurred_at: str | None = None
    follow_up_date: str | None = None
    follow_up_done: bool | None = None


class Activity(BaseModel):
    id: int
    type: ActivityType
    contact_id: int | None
    contact_name: str | None
    deal_id: int | None
    deal_name: str | None
    description: str
    occurred_at: datetime
    follow_up_date: date | None
    follow_up_done: bool
    follow_up_state: FollowUpState | None


class StageChange(BaseModel):
    id: int
    deal_id: int
    deal_name: str
    from_stage: str
    to_stage: str
    changed_at: datetime


class TimelineItem(BaseModel):
    kind: Literal["activity", "stage_change"]
    key: str
    at: datetime
    activity: Activity | None = None
    stage_change: StageChange | None = None


class FeedItem(BaseModel):
    key: str
    kind: Literal["call", "email", "note", "stage", "won", "lost"]
    at: datetime
    description: str | None = None
    contact_id: int | None = None
    contact_name: str | None = None
    deal_id: int | None = None
    deal_name: str | None = None
    to_stage: str | None = None
    value: int | None = None


class Feed(BaseModel):
    items: list[FeedItem]
    next_before: datetime | None
    next_key: str | None = None


# ---------- Queries ----------


def _base():
    return select(
        *activities.c,
        contacts.c.name.label("contact_name"),
        deals.c.name.label("deal_name"),
    ).select_from(
        activities.outerjoin(
            contacts, contacts.c.id == activities.c.contact_id
        ).outerjoin(deals, deals.c.id == activities.c.deal_id)
    )


def _activity(row: Any, today: date | None = None) -> dict[str, Any]:
    out = dict(row)
    out["follow_up_done"] = bool(out["follow_up_done"])
    out["follow_up_state"] = follow_up_state(
        out["follow_up_date"], out["follow_up_done"], today
    )
    return out


def get_activity(conn: Connection, activity_id: int) -> dict[str, Any]:
    row = conn.execute(_base().where(activities.c.id == activity_id)).mappings().first()
    if row is None:
        raise v.NotFound()
    return _activity(row)


def _prepare(conn: Connection, clean: dict[str, Any]) -> dict[str, Any]:
    if clean["contact_id"] is None and clean["deal_id"] is None:
        raise v.ValidationFailed({"contact_id": v.MESSAGES["link"]})
    errors = {}
    if not contact_exists(conn, clean["contact_id"]):
        errors["contact_id"] = v.MESSAGES["contact"]
    if not deal_exists(conn, clean["deal_id"]):
        errors["deal_id"] = v.MESSAGES["deal"]
    if errors:
        raise v.ValidationFailed(errors)
    return link_main_contact(conn, clean)


def link_main_contact(conn: Connection, values: dict[str, Any]) -> dict[str, Any]:
    """BR-7: an activity on a deal is also linked to the deal's main contact, if it has one."""
    if values.get("deal_id") is not None and values.get("contact_id") is None:
        main = conn.execute(
            select(deals.c.contact_id).where(deals.c.id == values["deal_id"])
        ).scalar()
        values = values | {"contact_id": main}
    return values


def create_activity(conn: Connection, data: dict[str, Any]) -> dict[str, Any]:
    clean = _prepare(conn, v.validate(ActivityIn, data).model_dump())
    new_id = insert_row(conn, activities, **clean, created_at=config.now())
    return get_activity(conn, new_id)


def update_activity(
    conn: Connection, activity_id: int, patch: dict[str, Any]
) -> dict[str, Any]:
    current = get_activity(conn, activity_id)
    merged = {k: current[k] for k in ActivityIn.model_fields} | patch
    clean = _prepare(conn, v.validate(ActivityIn, merged).model_dump())
    conn.execute(
        update(activities).where(activities.c.id == activity_id).values(**clean)
    )
    return get_activity(conn, activity_id)


def delete_activity(conn: Connection, activity_id: int) -> None:
    get_activity(conn, activity_id)
    conn.execute(delete(activities).where(activities.c.id == activity_id))


def timeline(
    conn: Connection, *, contact_id: int | None = None, deal_id: int | None = None
) -> list[dict[str, Any]]:
    """Activities and stage changes, newest first (FR-41).

    A contact's timeline has its activities and the stage changes of deals it is the main contact for.
    """
    if (contact_id is None) == (deal_id is None):
        raise v.ValidationFailed({"body": "Give a contact or a deal."})
    if contact_id is not None:
        if (
            conn.execute(
                select(contacts.c.id).where(contacts.c.id == contact_id)
            ).first()
            is None
        ):
            raise v.NotFound()
        act_where = activities.c.contact_id == contact_id
        change_where = deals.c.contact_id == contact_id
    else:
        if (
            conn.execute(select(deals.c.id).where(deals.c.id == deal_id)).first()
            is None
        ):
            raise v.NotFound()
        act_where = activities.c.deal_id == deal_id
        change_where = stage_changes.c.deal_id == deal_id
    today = config.today()
    items = [
        {
            "kind": "activity",
            "key": f"a{r['id']}",
            "at": r["occurred_at"],
            "activity": _activity(r, today),
        }
        for r in conn.execute(_base().where(act_where)).mappings()
    ]
    changes = conn.execute(
        select(*stage_changes.c, deals.c.name.label("deal_name"))
        .select_from(stage_changes.join(deals, deals.c.id == stage_changes.c.deal_id))
        .where(change_where)
    ).mappings()
    items += [
        {
            "kind": "stage_change",
            "key": f"s{r['id']}",
            "at": r["changed_at"],
            "stage_change": dict(r),
        }
        for r in changes
    ]
    items.sort(key=lambda i: (i["at"], i["key"]), reverse=True)
    return items


def follow_ups(conn: Connection) -> dict[str, list[dict[str, Any]]]:
    """Overdue and coming-up follow-ups, each sorted by date (BR-9, FR-64)."""
    today = config.today()
    rows = conn.execute(
        _base()
        .where(
            activities.c.follow_up_date.is_not(None),
            activities.c.follow_up_done.is_(False),
            activities.c.follow_up_date <= today + timedelta(days=7),
        )
        .order_by(activities.c.follow_up_date, activities.c.id)
    ).mappings()
    items = [_activity(r, today) for r in rows]
    return {
        "overdue": [i for i in items if i["follow_up_state"] == "overdue"],
        "coming_up": [i for i in items if i["follow_up_state"] == "coming_up"],
    }


def _feed_order(item: dict[str, Any]) -> tuple[datetime, int, int]:
    """Newest first; at the same time, stage changes before activities, then the higher id first."""
    return item["at"], 1 if item["key"][0] == "s" else 0, int(item["key"][1:])


def activity_feed(
    conn: Connection,
    *,
    limit: int = 10,
    before: datetime | None = None,
    before_key: str | None = None,
) -> dict[str, Any]:
    """The newest activities and stage changes, paged by time (FR-65).

    The next page starts after the item (`before`, `before_key`), so items that share a time are never skipped.
    """
    act_stmt = (
        _base()
        .order_by(activities.c.occurred_at.desc(), activities.c.id.desc())
        .limit(limit)
    )
    change_stmt = (
        select(
            *stage_changes.c,
            deals.c.name.label("deal_name"),
            deals.c.value.label("value"),
        )
        .select_from(stage_changes.join(deals, deals.c.id == stage_changes.c.deal_id))
        .order_by(stage_changes.c.changed_at.desc(), stage_changes.c.id.desc())
        .limit(limit)
    )
    if before is not None:
        kind, key_id = _parse_key(before_key)
        if kind is None:
            act_stmt = act_stmt.where(activities.c.occurred_at < before)
            change_stmt = change_stmt.where(stage_changes.c.changed_at < before)
        elif kind == "s":
            # Every activity at this time comes after the stage changes at this time.
            act_stmt = act_stmt.where(activities.c.occurred_at <= before)
            change_stmt = change_stmt.where(
                or_(
                    stage_changes.c.changed_at < before,
                    and_(
                        stage_changes.c.changed_at == before,
                        stage_changes.c.id < key_id,
                    ),
                )
            )
        else:
            act_stmt = act_stmt.where(
                or_(
                    activities.c.occurred_at < before,
                    and_(activities.c.occurred_at == before, activities.c.id < key_id),
                )
            )
            change_stmt = change_stmt.where(stage_changes.c.changed_at < before)
    items = [
        {
            "key": f"a{r['id']}",
            "kind": r["type"],
            "at": r["occurred_at"],
            "description": r["description"],
            "contact_id": r["contact_id"],
            "contact_name": r["contact_name"],
            "deal_id": r["deal_id"],
            "deal_name": r["deal_name"],
        }
        for r in conn.execute(act_stmt).mappings()
    ]
    for r in conn.execute(change_stmt).mappings():
        kind = r["to_stage"] if r["to_stage"] in ("won", "lost") else "stage"
        items.append(
            {
                "key": f"s{r['id']}",
                "kind": kind,
                "at": r["changed_at"],
                "deal_id": r["deal_id"],
                "deal_name": r["deal_name"],
                "to_stage": r["to_stage"],
                "value": r["value"],
            }
        )
    items.sort(key=_feed_order, reverse=True)
    items = items[:limit]
    last = items[-1] if len(items) == limit else None
    return {
        "items": items,
        "next_before": last["at"] if last else None,
        "next_key": last["key"] if last else None,
    }


def _parse_key(key: str | None) -> tuple[str | None, int]:
    """A feed key such as "a12" or "s4". Anything else means "no key"."""
    if key and key[0] in ("a", "s") and key[1:].isdigit():
        return key[0], int(key[1:])
    return None, 0


# ---------- Routes ----------


@router.post("/activities", response_model=Activity, status_code=201)
def route_create(conn: Conn, body: ActivityPatch):
    return create_activity(conn, body.model_dump(exclude_unset=True))


@router.get("/activities/{activity_id}", response_model=Activity)
def route_get(conn: Conn, activity_id: int):
    return get_activity(conn, activity_id)


@router.patch("/activities/{activity_id}", response_model=Activity)
def route_update(conn: Conn, activity_id: int, body: ActivityPatch):
    return update_activity(conn, activity_id, body.model_dump(exclude_unset=True))


@router.delete("/activities/{activity_id}", status_code=204)
def route_delete(conn: Conn, activity_id: int):
    delete_activity(conn, activity_id)
    return Response(status_code=204)


@router.get("/timeline", response_model=list[TimelineItem])
def route_timeline(
    conn: Conn, contact_id: int | None = None, deal_id: int | None = None
):
    return timeline(conn, contact_id=contact_id, deal_id=deal_id)


@router.get("/activity-feed", response_model=Feed)
def route_feed(
    conn: Conn,
    limit: int = Query(10, ge=1, le=100),
    before: datetime | None = None,
    before_key: str | None = None,
):
    return activity_feed(conn, limit=limit, before=before, before_key=before_key)
