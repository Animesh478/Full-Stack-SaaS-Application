"""Seed demo data for a new Finora organization."""
from __future__ import annotations

import random
import uuid
from datetime import datetime, timedelta, timezone


def _uid() -> str:
    return str(uuid.uuid4())


def _iso(dt: datetime) -> str:
    return dt.isoformat()


async def seed_organization(db, org_id: str, admin_user_id: str, admin_name: str):
    """Populate an org with categories, cost centers, vendors, transactions, budgets."""
    now = datetime.now(timezone.utc)

    # Categories — expenses + income (approved by default for demo org)
    expense_cats = [
        ("Software & SaaS", "#10B981"),
        ("Marketing & Ads", "#F59E0B"),
        ("Office Supplies", "#8B5CF6"),
        ("Travel", "#EF4444"),
        ("Utilities", "#06B6D4"),
        ("Payroll", "#EC4899"),
        ("Professional Services", "#14B8A6"),
        ("Meals & Entertainment", "#F97316"),
    ]
    income_cats = [
        ("Product Sales", "#10B981"),
        ("Consulting", "#3B82F6"),
        ("Subscription Revenue", "#A855F7"),
        ("Other Income", "#64748B"),
    ]
    categories = []
    for name, color in expense_cats:
        categories.append(
            {
                "id": _uid(),
                "org_id": org_id,
                "name": name,
                "type": "expense",
                "color": color,
                "status": "approved",
                "created_by": admin_user_id,
                "created_at": _iso(now),
            }
        )
    for name, color in income_cats:
        categories.append(
            {
                "id": _uid(),
                "org_id": org_id,
                "name": name,
                "type": "income",
                "color": color,
                "status": "approved",
                "created_by": admin_user_id,
                "created_at": _iso(now),
            }
        )
    await db.categories.insert_many([dict(c) for c in categories])

    # Cost Centers
    cost_centers_data = [
        ("Marketing", "Brand, growth and campaigns"),
        ("Operations", "Ops, infrastructure and logistics"),
        ("Human Resources", "People and culture"),
        ("Sales", "Revenue and partnerships"),
        ("Engineering", "Product engineering & R&D"),
    ]
    cost_centers = []
    for name, desc in cost_centers_data:
        cost_centers.append(
            {
                "id": _uid(),
                "org_id": org_id,
                "name": name,
                "description": desc,
                "head_id": admin_user_id,
                "head_name": admin_name,
                "created_at": _iso(now),
            }
        )
    await db.cost_centers.insert_many([dict(c) for c in cost_centers])

    # Vendors
    vendor_names = [
        ("Slack Technologies", "SaaS"),
        ("Google Workspace", "SaaS"),
        ("AWS", "Cloud"),
        ("Notion Labs", "SaaS"),
        ("Figma Inc", "SaaS"),
        ("LinkedIn Ads", "Marketing"),
        ("Meta Ads", "Marketing"),
        ("HubSpot", "Marketing"),
        ("WeWork", "Real Estate"),
        ("Uber for Business", "Travel"),
        ("Delta Airlines", "Travel"),
        ("Stripe", "Payments"),
        ("McKinsey & Co", "Consulting"),
        ("ACME Corp", "Client"),
        ("Globex Inc", "Client"),
        ("Initech", "Client"),
    ]
    vendors = []
    for name, vtype in vendor_names:
        vendors.append(
            {
                "id": _uid(),
                "org_id": org_id,
                "name": name,
                "type": vtype,
                "contact": f"contact@{name.lower().replace(' ', '').replace('&','').replace('.','')}.com",
                "created_at": _iso(now),
            }
        )
    await db.vendors.insert_many([dict(v) for v in vendors])

    # Budgets for current month across cost centers
    period = now.strftime("%Y-%m")
    budgets = []
    budget_amounts = [18000, 25000, 12000, 15000, 30000]
    for cc, amt in zip(cost_centers, budget_amounts):
        budgets.append(
            {
                "id": _uid(),
                "org_id": org_id,
                "cost_center_id": cc["id"],
                "cost_center_name": cc["name"],
                "period": period,
                "amount": amt,
                "created_at": _iso(now),
            }
        )
    # Also previous month budgets
    prev = (now.replace(day=1) - timedelta(days=1)).strftime("%Y-%m")
    for cc, amt in zip(cost_centers, budget_amounts):
        budgets.append(
            {
                "id": _uid(),
                "org_id": org_id,
                "cost_center_id": cc["id"],
                "cost_center_name": cc["name"],
                "period": prev,
                "amount": amt,
                "created_at": _iso(now),
            }
        )
    await db.budgets.insert_many([dict(b) for b in budgets])

    # Transactions — 6 months of realistic data
    expense_cat_objs = [c for c in categories if c["type"] == "expense"]
    income_cat_objs = [c for c in categories if c["type"] == "income"]
    payment_methods = ["bank_transfer", "credit_card", "ach", "wire", "cash"]

    transactions = []
    rng = random.Random(42)
    for months_ago in range(6):
        month_start = (now.replace(day=1) - timedelta(days=30 * months_ago)).replace(day=1)
        # 25-40 expenses per month
        for _ in range(rng.randint(28, 42)):
            cat = rng.choice(expense_cat_objs)
            cc = rng.choice(cost_centers)
            vendor = rng.choice(vendors)
            day_offset = rng.randint(0, 27)
            tx_date = month_start + timedelta(days=day_offset)
            amount = round(rng.uniform(80, 4800), 2)
            transactions.append(
                {
                    "id": _uid(),
                    "org_id": org_id,
                    "type": "expense",
                    "amount": amount,
                    "date": tx_date.strftime("%Y-%m-%d"),
                    "category_id": cat["id"],
                    "category_name": cat["name"],
                    "cost_center_id": cc["id"],
                    "cost_center_name": cc["name"],
                    "vendor_id": vendor["id"],
                    "vendor_name": vendor["name"],
                    "payment_method": rng.choice(payment_methods),
                    "note": f"{cat['name']} - {vendor['name']}",
                    "receipt_url": None,
                    "recurring": rng.random() < 0.15,
                    "recurring_interval": "monthly" if rng.random() < 0.15 else None,
                    "created_by": admin_user_id,
                    "created_by_name": admin_name,
                    "created_at": _iso(tx_date.replace(tzinfo=timezone.utc)),
                }
            )
        # 6-12 incomes per month
        for _ in range(rng.randint(6, 12)):
            cat = rng.choice(income_cat_objs)
            cc = rng.choice(cost_centers)
            vendor = rng.choice(vendors[-4:])  # clients
            day_offset = rng.randint(0, 27)
            tx_date = month_start + timedelta(days=day_offset)
            amount = round(rng.uniform(2500, 22000), 2)
            transactions.append(
                {
                    "id": _uid(),
                    "org_id": org_id,
                    "type": "income",
                    "amount": amount,
                    "date": tx_date.strftime("%Y-%m-%d"),
                    "category_id": cat["id"],
                    "category_name": cat["name"],
                    "cost_center_id": cc["id"],
                    "cost_center_name": cc["name"],
                    "vendor_id": vendor["id"],
                    "vendor_name": vendor["name"],
                    "payment_method": rng.choice(payment_methods),
                    "note": f"{cat['name']} - {vendor['name']}",
                    "receipt_url": None,
                    "recurring": False,
                    "recurring_interval": None,
                    "created_by": admin_user_id,
                    "created_by_name": admin_name,
                    "created_at": _iso(tx_date.replace(tzinfo=timezone.utc)),
                }
            )
    await db.transactions.insert_many(transactions)

    # Notifications
    notifs = [
        {
            "id": _uid(),
            "org_id": org_id,
            "title": "Budget alert: Marketing",
            "message": "Marketing spend is at 82% of this month's budget.",
            "type": "budget",
            "read": False,
            "created_at": _iso(now - timedelta(hours=3)),
        },
        {
            "id": _uid(),
            "org_id": org_id,
            "title": "Spending spike detected",
            "message": "Software & SaaS expenses increased 34% vs last month.",
            "type": "spike",
            "read": False,
            "created_at": _iso(now - timedelta(days=1)),
        },
        {
            "id": _uid(),
            "org_id": org_id,
            "title": "Welcome to Finora",
            "message": "Your organization is set up. Explore the AI Assistant to get started.",
            "type": "info",
            "read": False,
            "created_at": _iso(now - timedelta(days=2)),
        },
    ]
    await db.notifications.insert_many(notifs)

    # Audit log
    await db.audit_logs.insert_one(
        {
            "id": _uid(),
            "org_id": org_id,
            "user_id": admin_user_id,
            "user_name": admin_name,
            "action": "created",
            "entity_type": "organization",
            "entity_id": org_id,
            "details": "Organization created with seed data",
            "created_at": _iso(now),
        }
    )
