"""Sample data, with every date relative to today (spec section 1.6).

`python -m backend.seed` replaces the data with the sample data. `--large` creates about
1,000 organizations, contacts and deals and 5,000 activities instead, to check NFR-2.
"""

from __future__ import annotations

import argparse
import random
from datetime import date, datetime, time, timedelta
from typing import Any

from sqlalchemy import Connection, insert

from backend import config
from backend.crm.deals import GAP, OPEN_STAGES, STAGES, USUAL_PROBABILITY
from backend.db import (
    activities,
    contacts,
    deals,
    metadata,
    organizations,
    stage_changes,
)

ORGANIZATIONS = [
    (
        "Kestrel Analytics",
        "kestrelanalytics.com",
        "Software",
        "Data platform buyer. Budget set each January.",
    ),
    (
        "Meridian Foods",
        "meridianfoods.com",
        "Food and beverage",
        "Three plants in the Midwest.",
    ),
    (
        "Northwind Logistics",
        "northwindlogistics.com",
        "Logistics",
        "Fleet of 400 trucks. Route planning is the priority.",
    ),
    ("Tidewater Marine", "tidewatermarine.com", "Marine", None),
    ("Alder Health", "alderhealth.org", "Healthcare", "Renews every November."),
    ("Brightline Solar", "brightlinesolar.com", "Energy", None),
    (
        "Summit Ridge Construction",
        "summitridge.build",
        "Construction",
        "Site safety is the main concern.",
    ),
    (
        "Fernway Schools",
        "fernwayschools.org",
        "Education",
        "Buys through the district office.",
    ),
    ("Copperleaf Studio", "copperleaf.studio", "Design", None),
    (
        "Harbor & Pine",
        "harborandpine.com",
        "Retail",
        "Twelve stores, two more opening in spring.",
    ),
    ("Bluegate Finance", "bluegatefinance.com", "Financial services", None),
    (
        "Orchard Lane Hotels",
        "orchardlanehotels.com",
        "Hospitality",
        "Seasonal. Decisions made in the off-season.",
    ),
]

FIRST = [
    "Priya",
    "Marcus",
    "Elena",
    "Tom",
    "Aisha",
    "Grace",
    "Ravi",
    "Sofia",
    "Daniel",
    "Hannah",
    "Omar",
    "Lucy",
    "Kenji",
    "Nadia",
    "Ben",
    "Chloe",
    "Diego",
    "Fatima",
    "George",
    "Ivy",
    "Jonah",
    "Keira",
    "Leo",
    "Maya",
    "Noah",
    "Olivia",
    "Pablo",
    "Quinn",
    "Rosa",
    "Sam",
    "Tara",
    "Umar",
    "Vera",
    "Wes",
    "Xena",
    "Yusuf",
    "Zoe",
    "Aaron",
    "Bianca",
    "Caleb",
]
LAST = [
    "Raman",
    "Bell",
    "Ortiz",
    "Haley",
    "Khan",
    "Lin",
    "Menon",
    "Rossi",
    "Park",
    "Weber",
    "Haddad",
    "Grant",
    "Sato",
    "Petrova",
    "Clarke",
    "Dubois",
    "Alvarez",
    "Noor",
    "Evans",
    "Chen",
    "Brooks",
    "Walsh",
    "Moreau",
    "Patel",
    "Fischer",
    "Hughes",
    "Romero",
    "Doyle",
    "Silva",
    "Turner",
    "Nash",
    "Farouk",
    "Novak",
    "Reid",
    "Lopez",
    "Aziz",
    "Young",
    "Price",
    "Costa",
    "Ward",
]
TITLES = [
    "Head of Operations",
    "IT Director",
    "Procurement Lead",
    "Chief Financial Officer",
    "Office Manager",
    "VP Sales",
    "Facilities Manager",
    "Project Lead",
    "Founder",
    "Operations Analyst",
]
PRODUCTS = [
    "data platform",
    "support plan",
    "training days",
    "pilot",
    "renewal",
    "site cameras",
    "portal",
    "sensors",
    "route planning",
    "kiosks",
    "scheduling",
    "fleet upgrade",
    "web build",
    "printers",
    "safety audit",
    "analytics add-on",
    "licence expansion",
    "onboarding",
]

NOTES = [
    "Budget approved for next quarter.",
    "Asked for a reference customer.",
    "Prefers email over calls.",
    "Decision expected after the board meeting.",
    "Wants a phased rollout.",
    "Comparing us with two vendors.",
    "Legal is reviewing the contract.",
    "Interested in the annual plan.",
]
CALLS = [
    "Discussed pricing and the 12-month term.",
    "Walked through the demo.",
    "Talked about rollout dates.",
    "Answered questions about support hours.",
    "Checked in after the trial.",
    "Agreed next steps.",
]
EMAILS = [
    "Sent the proposal PDF.",
    "Shared two case studies.",
    "Sent the revised quote.",
    "Followed up on the demo.",
    "Sent the security questionnaire.",
    "Confirmed the meeting time.",
]
TASKS = [
    "Send revised quote",
    "Call about contract terms",
    "Check in after demo",
    "Book onsite visit",
    "Send case studies",
    "Share pilot results",
    "Confirm legal review",
    "Send training agenda",
    "Chase signed order",
    "Plan kickoff call",
    "Ask for referral",
    "Send renewal reminder",
]


def _at(d: date, hour: int, minute: int = 0) -> datetime:
    """A time on day d, never later than now."""
    return min(
        datetime.combine(d, time(hour, minute)), config.now() - timedelta(minutes=5)
    )


def clear(conn: Connection) -> None:
    metadata.drop_all(conn)
    metadata.create_all(conn)


def seed(conn: Connection, large: bool = False) -> dict[str, int]:
    """Delete everything and load the sample data. Returns the number of rows in each table."""
    clear(conn)
    if large:
        return _seed_large(conn)
    return _seed_sample(conn)


def _seed_sample(conn: Connection) -> dict[str, int]:
    rng = random.Random(7)
    today = config.today()
    now = config.now()
    created = now - timedelta(days=200)

    org_rows = [
        {
            "id": i + 1,
            "name": n,
            "website": f"https://{w}",
            "industry": ind,
            "notes": notes,
            "created_at": created,
        }
        for i, (n, w, ind, notes) in enumerate(ORGANIZATIONS)
    ]
    conn.execute(insert(organizations), org_rows)

    # 40 contacts: 3 for each organization, plus 4 without one. Every status is covered.
    statuses = ["customer", "qualified", "lead"]
    contact_rows = []
    for i in range(40):
        org_id = i // 3 + 1 if i < 36 else None
        first, last = FIRST[i], LAST[i]
        domain = ORGANIZATIONS[org_id - 1][1] if org_id else "example.com"
        contact_rows.append(
            {
                "id": i + 1,
                "name": f"{first} {last}",
                "email": f"{first.lower()}.{last.lower()}@{domain}",
                "phone": f"+1 555 {100 + i:03d} {rng.randint(1000, 9999)}"
                if i % 5
                else None,
                "job_title": TITLES[i % len(TITLES)],
                "organization_id": org_id,
                "status": statuses[i % 3] if org_id else "lead",
                "created_at": created,
            }
        )
    conn.execute(insert(contacts), contact_rows)

    def main_contact(org_id: int) -> int:
        return (org_id - 1) * 3 + 1 + rng.randint(0, 2)

    plan = _sample_deal_plan(today)
    deal_rows: list[dict[str, Any]] = []
    change_rows: list[dict[str, Any]] = []
    positions = {s: 0 for s in STAGES}
    for i, (stage, value, close) in enumerate(plan):
        deal_id = i + 1
        org_id = i % len(ORGANIZATIONS) + 1
        product = PRODUCTS[(i * 7 + i // len(ORGANIZATIONS)) % len(PRODUCTS)]
        short = ORGANIZATIONS[org_id - 1][0].split()[0].replace("&", "and")
        path = (
            list(OPEN_STAGES[: OPEN_STAGES.index(stage) + 1])
            if stage in OPEN_STAGES
            else [*OPEN_STAGES[: 2 + i % 3], stage]
        )
        end = (
            min(datetime.combine(close, time(11, 0)), now - timedelta(hours=1))
            if stage in ("won", "lost")
            else (now - timedelta(days=1 + i % 9, hours=i % 5))
        )
        start = end - timedelta(days=20 + 6 * len(path))
        steps = len(path) - 1
        for s in range(steps):
            at = start + (end - start) * (s + 1) / max(steps, 1)
            change_rows.append(
                {
                    "deal_id": deal_id,
                    "from_stage": path[s],
                    "to_stage": path[s + 1],
                    "changed_at": at.replace(microsecond=0),
                }
            )
        deal_rows.append(
            {
                "id": deal_id,
                "name": f"{short} {product}",
                "organization_id": org_id,
                "contact_id": main_contact(org_id) if i % 9 else None,
                "stage": stage,
                "value": value,
                "probability": USUAL_PROBABILITY[stage],
                "close_date": close,
                "position": positions[stage],
                "created_at": start.replace(microsecond=0),
            }
        )
        positions[stage] += GAP
    # Open deals are ordered by close date in their columns.
    for stage in OPEN_STAGES:
        in_stage = sorted(
            (d for d in deal_rows if d["stage"] == stage), key=lambda d: d["close_date"]
        )
        for k, d in enumerate(in_stage):
            d["position"] = k * GAP
    conn.execute(insert(deals), deal_rows)
    conn.execute(insert(stage_changes), change_rows)

    # Activities: about 120, of all three types, on contacts and deals (with BR-7 applied).
    act_rows: list[dict[str, Any]] = []

    def add(
        kind: str,
        contact_id: int | None,
        deal_id: int | None,
        when: datetime,
        text: str,
        follow: date | None = None,
        done: bool = False,
    ) -> None:
        act_rows.append(
            {
                "type": kind,
                "contact_id": contact_id,
                "deal_id": deal_id,
                "description": text,
                "occurred_at": when.replace(microsecond=0),
                "follow_up_date": follow,
                "follow_up_done": done,
                "created_at": when.replace(microsecond=0),
            }
        )

    texts = {"note": NOTES, "call": CALLS, "email": EMAILS}
    for n in range(104):
        kind = ("call", "email", "note")[n % 3]
        when = now - timedelta(
            days=rng.randint(1, 90), hours=rng.randint(0, 8), minutes=rng.randint(0, 59)
        )
        if n % 2 == 0:
            deal = deal_rows[n % len(deal_rows)]
            add(kind, deal["contact_id"], deal["id"], when, rng.choice(texts[kind]))
        else:
            add(kind, (n * 7) % 40 + 1, None, when, rng.choice(texts[kind]))
    # Today's activity, so the feed shows times.
    add("call", 2, None, now - timedelta(minutes=50), "Discussed the 12-month term.")
    # Follow-ups: overdue, coming up (today to day 7), later, and done.
    follow_plan = [
        (-5, False),
        (-3, False),
        (-2, False),
        (0, False),
        (2, False),
        (3, False),
        (5, False),
        (7, False),
        (12, False),
        (20, False),
        (-10, True),
        (-6, True),
        (-1, True),
        (1, True),
    ]
    for k, (days, done) in enumerate(follow_plan):
        contact_id = [1, 2, 3, 4, 5, 6, 7, 2, 9, 10, 11, 12, 13, 14][k]
        deal = next(
            (
                d
                for d in deal_rows
                if d["contact_id"] == contact_id and d["stage"] in OPEN_STAGES
            ),
            None,
        )
        when = now - timedelta(days=4 + k % 5, hours=k)
        add(
            ("call", "email", "note")[k % 3],
            contact_id,
            deal["id"] if deal else None,
            when,
            TASKS[k % len(TASKS)] + ".",
            today + timedelta(days=days),
            done,
        )
    conn.execute(insert(activities), act_rows)
    return {
        "organizations": len(org_rows),
        "contacts": len(contact_rows),
        "deals": len(deal_rows),
        "activities": len(act_rows),
        "stage_changes": len(change_rows),
    }


def _sample_deal_plan(today: date) -> list[tuple[str, int, date]]:
    """(stage, value, close_date) for each sample deal.

    Won and lost deals in each of the last 6 months, with revenue rising.
    """
    plan: list[tuple[str, int, date]] = []
    won_by_month = [
        [18000, 22000],
        [24000, 15000, 19000],
        [21000, 32000],
        [28000, 26000, 30500],
        [35000, 24000, 33000],
        [42000, 26000, 38000, 31000],
    ]
    for offset, values in zip(range(-5, 1), won_by_month):
        start = config.add_months(today, offset)
        for k, value in enumerate(values):
            day = 4 + k * 7
            if offset == 0:
                day = max(1, min(day, today.day))
            plan.append(("won", value, start.replace(day=min(day, 28))))
        lost_day = 15 if offset < 0 else max(1, min(15, today.day))
        plan.append(
            ("lost", 9000 + 2500 * (offset + 5), start.replace(day=min(lost_day, 28)))
        )
    open_plan = [
        ("new", [26000, 40000, 22000, 18500, 14000, 12000, 30000]),
        ("qualified", [38200, 54000, 31000, 16000, 27500, 45000]),
        ("proposal", [48000, 120000, 9800, 36000, 21000]),
        ("negotiation", [72000, 95000, 27000, 58000]),
    ]
    late_offsets = {("proposal", 0): -14, ("negotiation", 0): -7, ("qualified", 3): -3}
    for stage, values in open_plan:
        for k, value in enumerate(values):
            close = today + timedelta(
                days=late_offsets.get((stage, k), 10 + (k * 13 + len(stage) * 5) % 80)
            )
            plan.append((stage, value, close))
    return plan


def _seed_large(conn: Connection) -> dict[str, int]:
    rng = random.Random(11)
    today = config.today()
    now = config.now()
    n = 1000
    industries = sorted({o[2] for o in ORGANIZATIONS})
    org_rows = [
        {
            "id": i + 1,
            "name": f"{rng.choice(LAST)} {rng.choice(['Group', 'Labs', 'Partners', 'Works', 'Co'])} {i + 1}",
            "website": f"https://company{i + 1}.com",
            "industry": industries[i % len(industries)],
            "notes": None,
            "created_at": now,
        }
        for i in range(n)
    ]
    conn.execute(insert(organizations), org_rows)
    contact_rows = [
        {
            "id": i + 1,
            "name": f"{FIRST[i % 40]} {LAST[(i * 7) % 40]} {i + 1}",
            "email": f"person{i + 1}@company{i % n + 1}.com",
            "phone": f"+1 555 {i:04d}",
            "job_title": TITLES[i % len(TITLES)],
            "organization_id": rng.randint(1, n) if i % 10 else None,
            "status": ("lead", "qualified", "customer")[i % 3],
            "created_at": now,
        }
        for i in range(n)
    ]
    conn.execute(insert(contacts), contact_rows)
    deal_rows = []
    change_rows = []
    for i in range(n):
        stage = STAGES[i % 6]
        close = today + timedelta(days=rng.randint(-180, 90))
        if stage in ("won", "lost"):
            close = min(close, today)
        deal_rows.append(
            {
                "id": i + 1,
                "name": f"{rng.choice(PRODUCTS).capitalize()} {i + 1}",
                "organization_id": rng.randint(1, n),
                "contact_id": rng.randint(1, n),
                "stage": stage,
                "value": rng.randint(1, 200) * 500,
                "probability": USUAL_PROBABILITY[stage],
                "close_date": close,
                "position": (i // 6) * GAP,
                "created_at": now,
            }
        )
        if stage != "new":
            change_rows.append(
                {
                    "deal_id": i + 1,
                    "from_stage": "new",
                    "to_stage": stage,
                    "changed_at": now - timedelta(days=rng.randint(1, 120)),
                }
            )
    conn.execute(insert(deals), deal_rows)
    conn.execute(insert(stage_changes), change_rows)
    act_rows = []
    for i in range(5 * n):
        when = now - timedelta(days=rng.randint(0, 180), minutes=rng.randint(0, 600))
        follow = today + timedelta(days=rng.randint(-20, 30)) if i % 8 == 0 else None
        act_rows.append(
            {
                "type": ("note", "call", "email")[i % 3],
                "contact_id": rng.randint(1, n),
                "deal_id": rng.randint(1, n) if i % 2 else None,
                "description": rng.choice(NOTES + CALLS + EMAILS),
                "occurred_at": when,
                "follow_up_date": follow,
                "follow_up_done": bool(follow and i % 3 == 0),
                "created_at": when,
            }
        )
    conn.execute(insert(activities), act_rows)
    return {
        "organizations": n,
        "contacts": n,
        "deals": n,
        "activities": len(act_rows),
        "stage_changes": len(change_rows),
    }


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Replace the data with the sample data."
    )
    parser.add_argument(
        "--large",
        action="store_true",
        help="about 1,000 of each record and 5,000 activities",
    )
    args = parser.parse_args()
    from backend.db import get_engine

    engine = get_engine()
    with engine.begin() as conn:
        counts = seed(conn, large=args.large)
    summary = ", ".join(f"{v} {k.replace('_', ' ')}" for k, v in counts.items())
    print(f"Loaded the {'large' if args.large else 'sample'} data: {summary}.")


if __name__ == "__main__":
    main()
