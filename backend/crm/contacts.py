"""Contacts: models, listing with the status filter and counts, create/read/update/delete, BR-10 for contacts."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, Query, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import Connection, case, delete, func, select, update

from backend import config
from backend.crm import validation as v
from backend.crm.listing import Direction, Page, apply_search, paged, search_filter
from backend.crm.organizations import organization_exists
from backend.db import Conn, activities, contacts, deals, insert_row, organizations

STATUSES = ("lead", "qualified", "customer")
Status = Literal["lead", "qualified", "customer"]

router = APIRouter(tags=["contacts"])


class ContactIn(BaseModel):
    name: str | None = Field(default=None, validate_default=True)
    email: str | None = None
    phone: str | None = None
    job_title: str | None = None
    organization_id: int | None = None
    status: str | None = Field(default=None, validate_default=True)

    @field_validator("name", mode="before")
    @classmethod
    def _name(cls, value: Any) -> str:
        return v.required_name(value, "contact")

    @field_validator("email", mode="before")
    @classmethod
    def _email(cls, value: Any) -> str | None:
        return v.optional_email(value)

    @field_validator("phone", mode="before")
    @classmethod
    def _phone(cls, value: Any) -> str | None:
        return v.optional_text(value, 50)

    @field_validator("job_title", mode="before")
    @classmethod
    def _job_title(cls, value: Any) -> str | None:
        return v.optional_text(value, 100)

    @field_validator("organization_id", mode="before")
    @classmethod
    def _org(cls, value: Any) -> int | None:
        return v.optional_id(value)

    @field_validator("status", mode="before")
    @classmethod
    def _status(cls, value: Any) -> str:
        return v.choice(value, STATUSES, "status", default="lead")


class ContactPatch(BaseModel):
    name: str | None = None
    email: str | None = None
    phone: str | None = None
    job_title: str | None = None
    organization_id: int | None = None
    status: str | None = None


class Contact(BaseModel):
    id: int
    name: str
    email: str | None
    phone: str | None
    job_title: str | None
    organization_id: int | None
    organization_name: str | None
    status: Status
    created_at: datetime


class StatusCounts(BaseModel):
    all: int
    lead: int
    qualified: int
    customer: int


class ContactPage(Page[Contact]):
    counts: StatusCounts


class ContactImpact(BaseModel):
    deals: int
    activities: int


def _base():
    return select(
        *contacts.c, organizations.c.name.label("organization_name")
    ).select_from(
        contacts.outerjoin(
            organizations, organizations.c.id == contacts.c.organization_id
        )
    )


SEARCH_COLUMNS = [
    contacts.c.name,
    organizations.c.name,
    contacts.c.job_title,
    contacts.c.email,
    contacts.c.phone,
]


def list_contacts(
    conn: Connection,
    *,
    q: str | None = None,
    status: str | None = None,
    sort: str | None = None,
    direction: Direction | None = None,
    page: int = 1,
    page_size: int = 25,
    organization_id: int | None = None,
) -> dict[str, Any]:
    stmt = apply_search(_base(), q, SEARCH_COLUMNS)
    if organization_id is not None:
        stmt = stmt.where(contacts.c.organization_id == organization_id)
    if status in STATUSES:
        stmt = stmt.where(contacts.c.status == status)
    sub = stmt.subquery()
    sort_columns = {
        "name": func.lower(sub.c.name),
        "organization_name": func.lower(sub.c.organization_name),
        "job_title": func.lower(sub.c.job_title),
        "email": func.lower(sub.c.email),
        "phone": sub.c.phone,
        "status": sub.c.status,
    }
    rows, total, page = paged(
        conn,
        select(sub),
        sort_columns=sort_columns,
        sort=sort,
        direction=direction,
        default_sort="name",
        tiebreak=sub.c.id,
        page=page,
        page_size=page_size,
    )
    return {
        "items": rows,
        "total": total,
        "page": page,
        "page_size": page_size,
        "counts": status_counts(conn, q),
    }


def status_counts(conn: Connection, q: str | None = None) -> dict[str, int]:
    """Counts for each status, matching the search but not the status filter (FR-16)."""
    stmt = (
        select(contacts.c.status, func.count())
        .select_from(
            contacts.outerjoin(
                organizations, organizations.c.id == contacts.c.organization_id
            )
        )
        .group_by(contacts.c.status)
    )
    condition = search_filter(q, SEARCH_COLUMNS)
    if condition is not None:
        stmt = stmt.where(condition)
    counts = {s: 0 for s in STATUSES} | {s: n for s, n in conn.execute(stmt).all()}
    return {"all": sum(counts.values()), **counts}


def get_contact(conn: Connection, contact_id: int) -> dict[str, Any]:
    row = conn.execute(_base().where(contacts.c.id == contact_id)).mappings().first()
    if row is None:
        raise v.NotFound()
    return dict(row)


def _check_links(conn: Connection, clean: dict[str, Any]) -> None:
    if not organization_exists(conn, clean.get("organization_id")):
        raise v.ValidationFailed({"organization_id": v.MESSAGES["organization"]})


def create_contact(conn: Connection, data: dict[str, Any]) -> dict[str, Any]:
    clean = v.validate(ContactIn, data).model_dump()
    _check_links(conn, clean)
    new_id = insert_row(conn, contacts, **clean, created_at=config.now())
    return get_contact(conn, new_id)


def update_contact(
    conn: Connection, contact_id: int, patch: dict[str, Any]
) -> dict[str, Any]:
    current = get_contact(conn, contact_id)
    merged = {k: current[k] for k in ContactIn.model_fields} | patch
    clean = v.validate(ContactIn, merged).model_dump()
    _check_links(conn, clean)
    conn.execute(update(contacts).where(contacts.c.id == contact_id).values(**clean))
    return get_contact(conn, contact_id)


def contact_delete_impact(conn: Connection, contact_id: int) -> dict[str, int]:
    get_contact(conn, contact_id)
    n_deals = conn.execute(
        select(func.count()).where(deals.c.contact_id == contact_id)
    ).scalar_one()
    n_acts = conn.execute(
        select(func.count()).where(activities.c.contact_id == contact_id)
    ).scalar_one()
    return {"deals": n_deals, "activities": n_acts}


def delete_contact(conn: Connection, contact_id: int) -> None:
    """BR-10: deals are kept without a main contact; the contact's own activities are deleted."""
    get_contact(conn, contact_id)
    conn.execute(
        update(deals).where(deals.c.contact_id == contact_id).values(contact_id=None)
    )
    conn.execute(delete(activities).where(activities.c.contact_id == contact_id))
    conn.execute(delete(contacts).where(contacts.c.id == contact_id))


def contact_exists(conn: Connection, contact_id: int | None) -> bool:
    if contact_id is None:
        return True
    return (
        conn.execute(select(contacts.c.id).where(contacts.c.id == contact_id)).first()
        is not None
    )


def contact_options(
    conn: Connection, q: str | None, organization_id: int | None, limit: int = 20
) -> list[dict[str, Any]]:
    """Contacts for a picker. The chosen organization's contacts come first (FR-23)."""
    stmt = apply_search(
        _base(), q, [contacts.c.name, organizations.c.name, contacts.c.email]
    )
    order = [func.lower(contacts.c.name), contacts.c.id]
    if organization_id:
        order.insert(
            0, case((contacts.c.organization_id == organization_id, 0), else_=1)
        )
    rows = conn.execute(stmt.order_by(*order).limit(limit)).mappings().all()
    return [dict(r) for r in rows]


@router.get("/contacts", response_model=ContactPage)
def route_list(
    conn: Conn,
    q: str | None = None,
    status: Status | None = None,
    sort: str | None = None,
    dir: Direction | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=200),
    organization_id: int | None = None,
):
    return list_contacts(
        conn,
        q=q,
        status=status,
        sort=sort,
        direction=dir,
        page=page,
        page_size=page_size,
        organization_id=organization_id,
    )


@router.get("/contact-options", response_model=list[Contact])
def route_options(conn: Conn, q: str | None = None, organization_id: int | None = None):
    return contact_options(conn, q, organization_id)


@router.post("/contacts", response_model=Contact, status_code=201)
def route_create(conn: Conn, body: ContactPatch):
    return create_contact(conn, body.model_dump(exclude_unset=True))


@router.get("/contacts/{contact_id}", response_model=Contact)
def route_get(conn: Conn, contact_id: int):
    return get_contact(conn, contact_id)


@router.patch("/contacts/{contact_id}", response_model=Contact)
def route_update(conn: Conn, contact_id: int, body: ContactPatch):
    return update_contact(conn, contact_id, body.model_dump(exclude_unset=True))


@router.get("/contacts/{contact_id}/delete-impact", response_model=ContactImpact)
def route_impact(conn: Conn, contact_id: int):
    return contact_delete_impact(conn, contact_id)


@router.delete("/contacts/{contact_id}", status_code=204)
def route_delete(conn: Conn, contact_id: int):
    delete_contact(conn, contact_id)
    return Response(status_code=204)
