"""Organizations: models, listing with counts, create/read/update/delete, and BR-10 for organizations."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from fastapi import APIRouter, Query, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import Connection, case, delete, func, select, update

from backend import config
from backend.crm import validation as v
from backend.crm.listing import Direction, Page, apply_search, paged
from backend.db import Conn, contacts, deals, insert_row, organizations

OPEN_STAGES = ("new", "qualified", "proposal", "negotiation")

router = APIRouter(tags=["organizations"])


class OrganizationIn(BaseModel):
    name: str | None = Field(default=None, validate_default=True)
    website: str | None = None
    industry: str | None = None
    notes: str | None = None

    @field_validator("name", mode="before")
    @classmethod
    def _name(cls, value: Any) -> str:
        return v.required_name(value, "organization")

    @field_validator("website", mode="before")
    @classmethod
    def _website(cls, value: Any) -> str | None:
        return v.optional_website(value)

    @field_validator("industry", mode="before")
    @classmethod
    def _industry(cls, value: Any) -> str | None:
        return v.optional_text(value, 100)

    @field_validator("notes", mode="before")
    @classmethod
    def _notes(cls, value: Any) -> str | None:
        return v.optional_text(value)


class OrganizationPatch(BaseModel):
    name: str | None = None
    website: str | None = None
    industry: str | None = None
    notes: str | None = None


class Organization(BaseModel):
    id: int
    name: str
    website: str | None
    industry: str | None
    notes: str | None
    created_at: datetime


class OrganizationRow(Organization):
    contact_count: int
    open_deal_count: int
    open_value: int


class OrganizationDetail(OrganizationRow):
    won_value: int


class OrganizationImpact(BaseModel):
    contacts: int
    deals: int


def _counts():
    """Contact count, open deal count, open value and won value for each organization."""
    contact_counts = (
        select(contacts.c.organization_id.label("oid"), func.count().label("n"))
        .where(contacts.c.organization_id.is_not(None))
        .group_by(contacts.c.organization_id)
        .subquery()
    )
    is_open = deals.c.stage.in_(OPEN_STAGES)
    deal_sums = (
        select(
            deals.c.organization_id.label("oid"),
            func.sum(case((is_open, 1), else_=0)).label("open_n"),
            func.sum(case((is_open, deals.c.value), else_=0)).label("open_v"),
            func.sum(case((deals.c.stage == "won", deals.c.value), else_=0)).label(
                "won_v"
            ),
        )
        .where(deals.c.organization_id.is_not(None))
        .group_by(deals.c.organization_id)
        .subquery()
    )
    stmt = (
        select(
            *organizations.c,
            func.coalesce(contact_counts.c.n, 0).label("contact_count"),
            func.coalesce(deal_sums.c.open_n, 0).label("open_deal_count"),
            func.coalesce(deal_sums.c.open_v, 0).label("open_value"),
            func.coalesce(deal_sums.c.won_v, 0).label("won_value"),
        )
        .select_from(organizations)
        .outerjoin(contact_counts, contact_counts.c.oid == organizations.c.id)
        .outerjoin(deal_sums, deal_sums.c.oid == organizations.c.id)
    )
    return stmt


def list_organizations(
    conn: Connection,
    *,
    q: str | None = None,
    sort: str | None = None,
    direction: Direction | None = None,
    page: int = 1,
    page_size: int = 25,
) -> dict[str, Any]:
    stmt = _counts()
    stmt = apply_search(
        stmt,
        q,
        [organizations.c.name, organizations.c.industry, organizations.c.website],
    )
    sub = stmt.subquery()
    sort_columns = {
        "name": func.lower(sub.c.name),
        "industry": func.lower(sub.c.industry),
        "website": func.lower(sub.c.website),
        "contact_count": sub.c.contact_count,
        "open_deal_count": sub.c.open_deal_count,
        "open_value": sub.c.open_value,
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
    return {"items": rows, "total": total, "page": page, "page_size": page_size}


def get_organization(conn: Connection, org_id: int) -> dict[str, Any]:
    row = conn.execute(_counts().where(organizations.c.id == org_id)).mappings().first()
    if row is None:
        raise v.NotFound()
    return dict(row)


def create_organization(conn: Connection, data: dict[str, Any]) -> dict[str, Any]:
    clean = v.validate(OrganizationIn, data).model_dump()
    new_id = insert_row(conn, organizations, **clean, created_at=config.now())
    return get_organization(conn, new_id)


def update_organization(
    conn: Connection, org_id: int, patch: dict[str, Any]
) -> dict[str, Any]:
    current = get_organization(conn, org_id)
    merged = {k: current[k] for k in OrganizationIn.model_fields} | patch
    clean = v.validate(OrganizationIn, merged).model_dump()
    conn.execute(
        update(organizations).where(organizations.c.id == org_id).values(**clean)
    )
    return get_organization(conn, org_id)


def organization_delete_impact(conn: Connection, org_id: int) -> dict[str, int]:
    get_organization(conn, org_id)
    n_contacts = conn.execute(
        select(func.count()).where(contacts.c.organization_id == org_id)
    ).scalar_one()
    n_deals = conn.execute(
        select(func.count()).where(deals.c.organization_id == org_id)
    ).scalar_one()
    return {"contacts": n_contacts, "deals": n_deals}


def delete_organization(conn: Connection, org_id: int) -> None:
    """BR-10: contacts and deals are kept, without an organization."""
    get_organization(conn, org_id)
    conn.execute(
        update(contacts)
        .where(contacts.c.organization_id == org_id)
        .values(organization_id=None)
    )
    conn.execute(
        update(deals)
        .where(deals.c.organization_id == org_id)
        .values(organization_id=None)
    )
    conn.execute(delete(organizations).where(organizations.c.id == org_id))


def organization_exists(conn: Connection, org_id: int | None) -> bool:
    if org_id is None:
        return True
    return (
        conn.execute(
            select(organizations.c.id).where(organizations.c.id == org_id)
        ).first()
        is not None
    )


@router.get("/organizations", response_model=Page[OrganizationRow])
def route_list(
    conn: Conn,
    q: str | None = None,
    sort: str | None = None,
    dir: Direction | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=200),
):
    return list_organizations(
        conn, q=q, sort=sort, direction=dir, page=page, page_size=page_size
    )


@router.post("/organizations", response_model=OrganizationDetail, status_code=201)
def route_create(conn: Conn, body: OrganizationPatch):
    return create_organization(conn, body.model_dump(exclude_unset=True))


@router.get("/organizations/{org_id}", response_model=OrganizationDetail)
def route_get(conn: Conn, org_id: int):
    return get_organization(conn, org_id)


@router.patch("/organizations/{org_id}", response_model=OrganizationDetail)
def route_update(conn: Conn, org_id: int, body: OrganizationPatch):
    return update_organization(conn, org_id, body.model_dump(exclude_unset=True))


@router.get("/organizations/{org_id}/delete-impact", response_model=OrganizationImpact)
def route_impact(conn: Conn, org_id: int):
    return organization_delete_impact(conn, org_id)


@router.delete("/organizations/{org_id}", status_code=204)
def route_delete(conn: Conn, org_id: int):
    delete_organization(conn, org_id)
    return Response(status_code=204)
