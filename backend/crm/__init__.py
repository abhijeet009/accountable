"""The CRM area. Collects each record's router into one `router` for main.py."""

from fastapi import APIRouter

from backend.crm import activities, contacts, dashboard, deals, organizations

router = APIRouter()
for module in (organizations, contacts, deals, activities, dashboard):
    router.include_router(module.router)
