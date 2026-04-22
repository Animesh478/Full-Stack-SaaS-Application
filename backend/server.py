"""Finora — Premium fintech SaaS backend."""
from __future__ import annotations

import csv
import io
import logging
import os
import secrets
import uuid
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, File, Header, HTTPException, Query, Request, UploadFile
from fastapi.responses import PlainTextResponse, Response
from motor.motor_asyncio import AsyncIOMotorClient
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

from ai_service import ask_finora_ai, extract_invoice_details  # noqa: E402
from auth import (  # noqa: E402
    ROLE_LABELS,
    create_access_token,
    decode_token,
    get_current_user,
    has_permission,
    hash_password,
    require_permission,
    verify_password,
)
from models import (  # noqa: E402
    AuthResponse,
    BudgetIn,
    CategoryIn,
    ChatIn,
    CostCenterIn,
    ForgotPasswordIn,
    InviteMemberIn,
    LoginIn,
    OrganizationUpdateIn,
    ProfileUpdateIn,
    ResetPasswordIn,
    SignupIn,
    TransactionIn,
    TransactionUpdateIn,
    UpdateMemberIn,
    VendorIn,
)
from seed import seed_organization
from storage import APP_NAME, init_storage, mime_for_filename, put_object, get_object  # noqa: E402

# ---------- DB ----------
mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

app = FastAPI(title="Finora API", version="1.0.0")
api = APIRouter(prefix="/api")

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger("finora")


# ---------- Helpers ----------
def _uid() -> str:
    return str(uuid.uuid4())


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _month_range(dt: datetime) -> tuple[str, str]:
    start = dt.replace(day=1).strftime("%Y-%m-%d")
    # next month first day
    if dt.month == 12:
        nxt = dt.replace(year=dt.year + 1, month=1, day=1)
    else:
        nxt = dt.replace(month=dt.month + 1, day=1)
    return start, nxt.strftime("%Y-%m-%d")


async def _log_audit(
    org_id: str,
    user_id: str,
    user_name: str,
    action: str,
    entity_type: str,
    entity_id: str | None = None,
    details: str | None = None,
):
    await db.audit_logs.insert_one(
        {
            "id": _uid(),
            "org_id": org_id,
            "user_id": user_id,
            "user_name": user_name,
            "action": action,
            "entity_type": entity_type,
            "entity_id": entity_id,
            "details": details,
            "created_at": _now_iso(),
        }
    )


async def _get_user(user_id: str) -> Optional[dict]:
    return await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})


async def _get_org(org_id: str) -> Optional[dict]:
    return await db.organizations.find_one({"id": org_id}, {"_id": 0})


async def _scope_cost_centers(current: dict) -> Optional[List[str]]:
    """Return list of cost_center_ids to scope queries to, or None for no scope."""
    if current["role"] != "cost_center_admin":
        return None
    user = await _get_user(current["user_id"])
    return user.get("cost_center_ids") or []


def _period_range(period: str, period_type: str) -> tuple[str, str]:
    """Convert a period string + type to inclusive [start_date, end_date_exclusive]."""
    if period_type == "monthly":
        year, month = map(int, period.split("-"))
        start = f"{year:04d}-{month:02d}-01"
        if month == 12:
            end = f"{year + 1:04d}-01-01"
        else:
            end = f"{year:04d}-{month + 1:02d}-01"
        return start, end
    if period_type == "quarterly":
        # "2026-Q1"
        year_s, q = period.split("-Q")
        year, q = int(year_s), int(q)
        start_month = (q - 1) * 3 + 1
        end_month = start_month + 3
        start = f"{year:04d}-{start_month:02d}-01"
        if end_month > 12:
            end = f"{year + 1:04d}-01-01"
        else:
            end = f"{year:04d}-{end_month:02d}-01"
        return start, end
    if period_type == "yearly":
        year = int(period)
        return f"{year:04d}-01-01", f"{year + 1:04d}-01-01"
    raise ValueError(f"Invalid period_type: {period_type}")


# ---------- Health ----------
@api.get("/")
async def root():
    return {"service": "Finora API", "status": "ok"}


# ---------- Auth ----------
@api.post("/auth/signup", response_model=AuthResponse)
async def signup(data: SignupIn):
    existing = await db.users.find_one({"email": data.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    org_id = _uid()
    user_id = _uid()
    now = _now_iso()

    org_doc = {
        "id": org_id,
        "name": data.organization_name,
        "plan": "free",
        "industry": None,
        "created_at": now,
    }
    user_doc = {
        "id": user_id,
        "org_id": org_id,
        "email": data.email.lower(),
        "full_name": data.full_name,
        "password_hash": hash_password(data.password),
        "role": "org_admin",
        "job_title": "Founder",
        "avatar_url": None,
        "status": "active",
        "created_at": now,
    }
    await db.organizations.insert_one(org_doc)
    await db.users.insert_one(user_doc)

    # Seed demo data for instant wow
    try:
        await seed_organization(db, org_id, user_id, data.full_name)
    except Exception as e:
        logger.exception("Seed failed: %s", e)

    token = create_access_token(user_id, org_id, "org_admin")
    user_public = {k: v for k, v in user_doc.items() if k not in ("password_hash", "_id")}
    org_public = {k: v for k, v in org_doc.items() if k != "_id"}
    return AuthResponse(token=token, user=user_public, organization=org_public)


@api.post("/auth/login", response_model=AuthResponse)
async def login(data: LoginIn):
    user = await db.users.find_one({"email": data.email.lower()})
    if not user or not verify_password(data.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if user.get("status") == "inactive":
        raise HTTPException(status_code=403, detail="Account deactivated")
    org = await _get_org(user["org_id"])
    token = create_access_token(user["id"], user["org_id"], user["role"])
    user.pop("password_hash", None)
    user.pop("_id", None)
    return AuthResponse(token=token, user=user, organization=org)


@api.post("/auth/forgot-password")
async def forgot_password(data: ForgotPasswordIn):
    user = await db.users.find_one({"email": data.email.lower()})
    if not user:
        # Do not leak existence
        return {"message": "If the email exists, a reset token has been generated."}
    token = secrets.token_urlsafe(24)
    await db.password_resets.update_one(
        {"email": data.email.lower()},
        {
            "$set": {
                "email": data.email.lower(),
                "token": token,
                "created_at": _now_iso(),
            }
        },
        upsert=True,
    )
    # In a real setup we'd email. For now return the token so the demo UI can show it.
    return {
        "message": "Reset token generated.",
        "reset_token": token,
        "demo_note": "Email delivery is disabled. Use this token to complete reset.",
    }


@api.post("/auth/reset-password")
async def reset_password(data: ResetPasswordIn):
    record = await db.password_resets.find_one({"email": data.email.lower()})
    if not record or record.get("token") != data.reset_token:
        raise HTTPException(status_code=400, detail="Invalid reset token")
    await db.users.update_one(
        {"email": data.email.lower()},
        {"$set": {"password_hash": hash_password(data.new_password)}},
    )
    await db.password_resets.delete_one({"email": data.email.lower()})
    return {"message": "Password updated successfully"}


@api.get("/auth/me")
async def me(current=Depends(get_current_user)):
    user = await _get_user(current["user_id"])
    org = await _get_org(current["org_id"])
    return {"user": user, "organization": org}


@api.patch("/auth/profile")
async def update_profile(data: ProfileUpdateIn, current=Depends(get_current_user)):
    update = {k: v for k, v in data.model_dump().items() if v is not None}
    if update:
        await db.users.update_one({"id": current["user_id"]}, {"$set": update})
    return await _get_user(current["user_id"])


@api.get("/organization")
async def get_organization(current=Depends(get_current_user)):
    org = await _get_org(current["org_id"])
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found")
    # stats
    member_count = await db.users.count_documents({"org_id": current["org_id"]})
    cc_count = await db.cost_centers.count_documents({"org_id": current["org_id"]})
    tx_count = await db.transactions.count_documents({"org_id": current["org_id"]})
    org["stats"] = {"members": member_count, "cost_centers": cc_count, "transactions": tx_count}
    return org


@api.patch("/organization")
async def update_organization(
    data: OrganizationUpdateIn, current=Depends(require_permission("*"))
):
    update = {k: v for k, v in data.model_dump(exclude_unset=True).items() if v is not None}
    if update:
        await db.organizations.update_one({"id": current["org_id"]}, {"$set": update})
        user = await _get_user(current["user_id"])
        await _log_audit(
            current["org_id"],
            current["user_id"],
            user["full_name"],
            "updated",
            "organization",
            current["org_id"],
            ", ".join(update.keys()),
        )
    return await _get_org(current["org_id"])


# ---------- Categories ----------
@api.get("/categories")
async def list_categories(current=Depends(get_current_user)):
    items = await db.categories.find({"org_id": current["org_id"]}, {"_id": 0}).to_list(500)
    return items


@api.post("/categories")
async def create_category(
    data: CategoryIn, current=Depends(require_permission("manage_category"))
):
    user = await _get_user(current["user_id"])
    # org_admin auto-approves their own categories
    status = "approved" if current["role"] == "org_admin" else "pending"
    doc = {
        "id": _uid(),
        "org_id": current["org_id"],
        "name": data.name,
        "type": data.type,
        "color": data.color or "#10B981",
        "status": status,
        "created_by": current["user_id"],
        "created_at": _now_iso(),
    }
    await db.categories.insert_one(doc)
    doc.pop("_id", None)
    await _log_audit(
        current["org_id"],
        current["user_id"],
        user["full_name"],
        "created",
        "category",
        doc["id"],
        f"{data.name} ({data.type})",
    )
    return doc


@api.post("/categories/{cat_id}/approve")
async def approve_category(cat_id: str, current=Depends(require_permission("*"))):
    res = await db.categories.update_one(
        {"id": cat_id, "org_id": current["org_id"]}, {"$set": {"status": "approved"}}
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Category not found")
    user = await _get_user(current["user_id"])
    await _log_audit(
        current["org_id"],
        current["user_id"],
        user["full_name"],
        "approved",
        "category",
        cat_id,
    )
    return {"ok": True}


@api.post("/categories/{cat_id}/reject")
async def reject_category(cat_id: str, current=Depends(require_permission("*"))):
    await db.categories.update_one(
        {"id": cat_id, "org_id": current["org_id"]}, {"$set": {"status": "rejected"}}
    )
    return {"ok": True}


@api.delete("/categories/{cat_id}")
async def delete_category(cat_id: str, current=Depends(require_permission("*"))):
    await db.categories.delete_one({"id": cat_id, "org_id": current["org_id"]})
    return {"ok": True}


# ---------- Cost Centers ----------
@api.get("/cost-centers")
async def list_cost_centers(current=Depends(get_current_user)):
    items = await db.cost_centers.find({"org_id": current["org_id"]}, {"_id": 0}).to_list(
        200
    )
    return items


@api.post("/cost-centers")
async def create_cost_center(
    data: CostCenterIn, current=Depends(require_permission("*"))
):
    head_name = None
    if data.head_id:
        head_user = await db.users.find_one(
            {"id": data.head_id, "org_id": current["org_id"]},
            {"_id": 0, "full_name": 1},
        )
        if head_user:
            head_name = head_user.get("full_name")
    doc = {
        "id": _uid(),
        "org_id": current["org_id"],
        "name": data.name,
        "description": data.description,
        "head_id": data.head_id,
        "head_name": head_name,
        "created_at": _now_iso(),
    }
    await db.cost_centers.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.patch("/cost-centers/{cc_id}")
async def update_cost_center(
    cc_id: str, data: CostCenterIn, current=Depends(require_permission("*"))
):
    update = {"name": data.name, "description": data.description, "head_id": data.head_id}
    if data.head_id:
        head_user = await db.users.find_one(
            {"id": data.head_id, "org_id": current["org_id"]}, {"_id": 0, "full_name": 1}
        )
        update["head_name"] = head_user.get("full_name") if head_user else None
    else:
        update["head_name"] = None
    await db.cost_centers.update_one(
        {"id": cc_id, "org_id": current["org_id"]}, {"$set": update}
    )
    doc = await db.cost_centers.find_one({"id": cc_id}, {"_id": 0})
    return doc


@api.delete("/cost-centers/{cc_id}")
async def delete_cost_center(cc_id: str, current=Depends(require_permission("*"))):
    await db.cost_centers.delete_one({"id": cc_id, "org_id": current["org_id"]})
    return {"ok": True}


# ---------- Vendors ----------
@api.get("/vendors")
async def list_vendors(current=Depends(get_current_user)):
    items = await db.vendors.find({"org_id": current["org_id"]}, {"_id": 0}).to_list(500)
    return items


@api.post("/vendors")
async def create_vendor(
    data: VendorIn, current=Depends(require_permission("manage_vendor"))
):
    doc = {
        "id": _uid(),
        "org_id": current["org_id"],
        "name": data.name,
        "type": data.type,
        "contact": data.contact,
        "created_at": _now_iso(),
    }
    await db.vendors.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.delete("/vendors/{vendor_id}")
async def delete_vendor(
    vendor_id: str, current=Depends(require_permission("manage_vendor"))
):
    await db.vendors.delete_one({"id": vendor_id, "org_id": current["org_id"]})
    return {"ok": True}


# ---------- Transactions ----------
def _tx_permission(tx_type: str) -> str:
    return "manage_expense" if tx_type == "expense" else "manage_income"


@api.get("/transactions")
async def list_transactions(
    current=Depends(get_current_user),
    type: Optional[str] = None,
    category_id: Optional[str] = None,
    cost_center_id: Optional[str] = None,
    payment_method: Optional[str] = None,
    user_id: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    limit: int = Query(200, le=1000),
):
    q: Dict[str, Any] = {"org_id": current["org_id"]}
    if type:
        q["type"] = type
    if category_id:
        q["category_id"] = category_id
    if cost_center_id:
        q["cost_center_id"] = cost_center_id
    if payment_method:
        q["payment_method"] = payment_method
    if user_id:
        q["created_by"] = user_id
    if date_from or date_to:
        q["date"] = {}
        if date_from:
            q["date"]["$gte"] = date_from
        if date_to:
            q["date"]["$lte"] = date_to
    # Cost center admin scope
    scope_ccs = await _scope_cost_centers(current)
    if scope_ccs is not None:
        if cost_center_id and cost_center_id not in scope_ccs:
            return []
        q["cost_center_id"] = {"$in": scope_ccs} if not cost_center_id else cost_center_id
    items = (
        await db.transactions.find(q, {"_id": 0})
        .sort("date", -1)
        .to_list(limit)
    )
    return items


@api.post("/transactions")
async def create_transaction(data: TransactionIn, current=Depends(get_current_user)):
    if not has_permission(current["role"], _tx_permission(data.type)):
        raise HTTPException(status_code=403, detail="Not allowed for your role")
    # Cost center admin scope enforcement
    scope_ccs = await _scope_cost_centers(current)
    if scope_ccs is not None:
        if not data.cost_center_id or data.cost_center_id not in scope_ccs:
            raise HTTPException(
                status_code=403,
                detail="Cost Center Admin can only create transactions in their assigned cost centers",
            )
    user = await _get_user(current["user_id"])

    cat = None
    if data.category_id:
        cat = await db.categories.find_one(
            {"id": data.category_id, "org_id": current["org_id"]}, {"_id": 0}
        )
    cc = None
    if data.cost_center_id:
        cc = await db.cost_centers.find_one(
            {"id": data.cost_center_id, "org_id": current["org_id"]}, {"_id": 0}
        )
    vendor = None
    if data.vendor_id:
        vendor = await db.vendors.find_one(
            {"id": data.vendor_id, "org_id": current["org_id"]}, {"_id": 0}
        )

    receipt_file = None
    if data.receipt_file_id:
        receipt_file = await db.files.find_one(
            {"id": data.receipt_file_id, "org_id": current["org_id"], "is_deleted": False},
            {"_id": 0},
        )

    doc = {
        "id": _uid(),
        "org_id": current["org_id"],
        "type": data.type,
        "amount": float(data.amount),
        "date": data.date,
        "category_id": data.category_id,
        "category_name": cat["name"] if cat else None,
        "cost_center_id": data.cost_center_id,
        "cost_center_name": cc["name"] if cc else None,
        "vendor_id": data.vendor_id,
        "vendor_name": vendor["name"] if vendor else None,
        "payment_method": data.payment_method or "bank_transfer",
        "note": data.note,
        "receipt_url": None,
        "receipt_file_id": data.receipt_file_id,
        "receipt_filename": receipt_file["original_filename"] if receipt_file else None,
        "recurring": data.recurring,
        "recurring_interval": data.recurring_interval,
        "recurring_end_date": data.recurring_end_date,
        "created_by": current["user_id"],
        "created_by_name": user["full_name"],
        "created_at": _now_iso(),
    }
    await db.transactions.insert_one(doc)
    doc.pop("_id", None)
    await _log_audit(
        current["org_id"],
        current["user_id"],
        user["full_name"],
        "created",
        "transaction",
        doc["id"],
        f"{data.type} ${data.amount}",
    )
    await _maybe_budget_alert(current["org_id"], data.cost_center_id, data.date)
    return doc


@api.delete("/transactions/{tx_id}")
async def delete_transaction(tx_id: str, current=Depends(get_current_user)):
    tx = await db.transactions.find_one({"id": tx_id, "org_id": current["org_id"]})
    if not tx:
        raise HTTPException(status_code=404, detail="Transaction not found")
    if not has_permission(current["role"], _tx_permission(tx["type"])):
        raise HTTPException(status_code=403, detail="Not allowed for your role")
    scope_ccs = await _scope_cost_centers(current)
    if scope_ccs is not None and tx.get("cost_center_id") not in scope_ccs:
        raise HTTPException(status_code=403, detail="Out of scope for your cost center")
    await db.transactions.delete_one({"id": tx_id})
    user = await _get_user(current["user_id"])
    await _log_audit(
        current["org_id"],
        current["user_id"],
        user["full_name"],
        "deleted",
        "transaction",
        tx_id,
    )
    return {"ok": True}


@api.get("/transactions/{tx_id}")
async def get_transaction(tx_id: str, current=Depends(get_current_user)):
    tx = await db.transactions.find_one(
        {"id": tx_id, "org_id": current["org_id"]}, {"_id": 0}
    )
    if not tx:
        raise HTTPException(status_code=404, detail="Transaction not found")
    scope_ccs = await _scope_cost_centers(current)
    if scope_ccs is not None and tx.get("cost_center_id") not in scope_ccs:
        raise HTTPException(status_code=403, detail="Out of scope")
    return tx


@api.patch("/transactions/{tx_id}")
async def update_transaction(
    tx_id: str, data: TransactionUpdateIn, current=Depends(get_current_user)
):
    tx = await db.transactions.find_one({"id": tx_id, "org_id": current["org_id"]})
    if not tx:
        raise HTTPException(status_code=404, detail="Transaction not found")
    new_type = data.type or tx["type"]
    if not has_permission(current["role"], _tx_permission(new_type)):
        raise HTTPException(status_code=403, detail="Not allowed for your role")

    scope_ccs = await _scope_cost_centers(current)
    if scope_ccs is not None:
        if tx.get("cost_center_id") not in scope_ccs:
            raise HTTPException(status_code=403, detail="Out of scope")
        target_cc = data.cost_center_id if data.cost_center_id is not None else tx.get("cost_center_id")
        if target_cc not in scope_ccs:
            raise HTTPException(status_code=403, detail="Target cost center out of scope")

    update: Dict[str, Any] = {}
    fields = data.model_dump(exclude_unset=True)
    for k, v in fields.items():
        update[k] = v
    if "amount" in update:
        update["amount"] = float(update["amount"])

    # Resolve names for FK changes
    if "category_id" in update:
        if update["category_id"]:
            cat = await db.categories.find_one(
                {"id": update["category_id"], "org_id": current["org_id"]}, {"_id": 0}
            )
            update["category_name"] = cat["name"] if cat else None
        else:
            update["category_name"] = None
    if "cost_center_id" in update:
        if update["cost_center_id"]:
            cc = await db.cost_centers.find_one(
                {"id": update["cost_center_id"], "org_id": current["org_id"]}, {"_id": 0}
            )
            update["cost_center_name"] = cc["name"] if cc else None
        else:
            update["cost_center_name"] = None
    if "vendor_id" in update:
        if update["vendor_id"]:
            vendor = await db.vendors.find_one(
                {"id": update["vendor_id"], "org_id": current["org_id"]}, {"_id": 0}
            )
            update["vendor_name"] = vendor["name"] if vendor else None
        else:
            update["vendor_name"] = None
    if "receipt_file_id" in update:
        if update["receipt_file_id"]:
            f = await db.files.find_one(
                {"id": update["receipt_file_id"], "org_id": current["org_id"], "is_deleted": False},
                {"_id": 0},
            )
            update["receipt_filename"] = f["original_filename"] if f else None
        else:
            update["receipt_filename"] = None

    await db.transactions.update_one({"id": tx_id}, {"$set": update})
    user = await _get_user(current["user_id"])
    await _log_audit(
        current["org_id"],
        current["user_id"],
        user["full_name"],
        "updated",
        "transaction",
        tx_id,
        ", ".join(f"{k}={v}" for k, v in update.items() if k in ("amount", "type", "date")),
    )
    new_doc = await db.transactions.find_one({"id": tx_id}, {"_id": 0})
    return new_doc


# ---------- File Uploads ----------
MAX_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB
ALLOWED_EXTS = {"jpg", "jpeg", "png", "gif", "webp", "pdf"}


@api.post("/uploads/receipt")
async def upload_receipt(
    file: UploadFile = File(...),
    current=Depends(get_current_user),
):
    filename = file.filename or "upload.bin"
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in ALLOWED_EXTS:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: .{ext}")
    data = await file.read()
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="File exceeds 10 MB limit")

    file_id = _uid()
    storage_path = f"{APP_NAME}/receipts/{current['org_id']}/{file_id}.{ext}"
    content_type = file.content_type or mime_for_filename(filename)
    try:
        result = put_object(storage_path, data, content_type)
    except Exception as e:
        logger.exception("Upload failed")
        raise HTTPException(status_code=500, detail=f"Upload failed: {e}")

    doc = {
        "id": file_id,
        "org_id": current["org_id"],
        "storage_path": result["path"],
        "original_filename": filename,
        "content_type": content_type,
        "size": result.get("size", len(data)),
        "uploaded_by": current["user_id"],
        "is_deleted": False,
        "created_at": _now_iso(),
    }
    await db.files.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api.get("/files/{file_id}")
async def download_file(
    file_id: str,
    authorization: Optional[str] = Header(None),
    auth: Optional[str] = Query(None),
):
    token = None
    if authorization and authorization.startswith("Bearer "):
        token = authorization[7:]
    elif auth:
        token = auth
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    payload = decode_token(token)
    org_id = payload.get("org_id")

    record = await db.files.find_one(
        {"id": file_id, "org_id": org_id, "is_deleted": False}, {"_id": 0}
    )
    if not record:
        raise HTTPException(status_code=404, detail="File not found")
    try:
        data, content_type = get_object(record["storage_path"])
    except Exception as e:
        logger.exception("Download failed")
        raise HTTPException(status_code=500, detail=f"Download failed: {e}")
    return Response(
        content=data,
        media_type=record.get("content_type") or content_type,
        headers={
            "Content-Disposition": f'inline; filename="{record["original_filename"]}"',
        },
    )


@api.delete("/files/{file_id}")
async def delete_file(file_id: str, current=Depends(get_current_user)):
    await db.files.update_one(
        {"id": file_id, "org_id": current["org_id"]},
        {"$set": {"is_deleted": True}},
    )
    # also detach from any transactions
    await db.transactions.update_many(
        {"receipt_file_id": file_id, "org_id": current["org_id"]},
        {"$set": {"receipt_file_id": None, "receipt_filename": None}},
    )
    return {"ok": True}


# ---------- CSV/XLSX Templates ----------
TEMPLATE_COLUMNS = ["date", "type", "amount", "category", "cost_center", "vendor", "payment_method", "note"]
TEMPLATE_SAMPLE = [
    ["2026-02-10", "expense", "250.00", "Software & SaaS", "Engineering", "Slack Technologies", "credit_card", "Monthly team plan"],
    ["2026-02-12", "expense", "1200.00", "Marketing & Ads", "Marketing", "Meta Ads", "bank_transfer", "Lead campaign"],
    ["2026-02-15", "income", "5000.00", "Consulting", "Sales", "ACME Corp", "wire", "Retainer Feb"],
]


@api.get("/templates/transactions.csv")
async def transactions_template_csv(current=Depends(get_current_user)):
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(TEMPLATE_COLUMNS)
    for row in TEMPLATE_SAMPLE:
        writer.writerow(row)
    return PlainTextResponse(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=finora-transactions-template.csv"},
    )


@api.get("/templates/transactions.xlsx")
async def transactions_template_xlsx(current=Depends(get_current_user)):
    import openpyxl
    from openpyxl.styles import Font, PatternFill

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Transactions"
    ws.append(TEMPLATE_COLUMNS)
    header_font = Font(bold=True, color="FFFFFF")
    header_fill = PatternFill("solid", fgColor="10B981")
    for cell in ws[1]:
        cell.font = header_font
        cell.fill = header_fill
    for row in TEMPLATE_SAMPLE:
        ws.append(row)
    for i, col in enumerate(TEMPLATE_COLUMNS, 1):
        ws.column_dimensions[openpyxl.utils.get_column_letter(i)].width = max(15, len(col) + 4)

    info = wb.create_sheet("Instructions")
    info.append(["Column", "Required", "Description"])
    for cell in info[1]:
        cell.font = header_font
        cell.fill = header_fill
    for row in [
        ["date", "YES", "YYYY-MM-DD"],
        ["type", "YES", "income OR expense"],
        ["amount", "YES", "decimal, e.g. 1234.56"],
        ["category", "no", "Must match an approved category name in your org"],
        ["cost_center", "no", "Must match a cost center name"],
        ["vendor", "no", "Must match a vendor name"],
        ["payment_method", "no", "bank_transfer | credit_card | ach | wire | cash"],
        ["note", "no", "free text"],
    ]:
        info.append(row)
    for i in range(1, 4):
        info.column_dimensions[openpyxl.utils.get_column_letter(i)].width = 28

    out = io.BytesIO()
    wb.save(out)
    out.seek(0)
    return Response(
        content=out.read(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=finora-transactions-template.xlsx"},
    )


def _parse_xlsx_rows(data: bytes) -> List[Dict[str, str]]:
    import openpyxl
    wb = openpyxl.load_workbook(io.BytesIO(data), data_only=True)
    ws = wb.active
    rows = list(ws.iter_rows(values_only=True))
    if not rows:
        return []
    headers = [str(h).strip().lower().replace(" ", "_") if h is not None else "" for h in rows[0]]
    out = []
    for r in rows[1:]:
        if all((c is None or str(c).strip() == "") for c in r):
            continue
        row = {}
        for i, h in enumerate(headers):
            if not h:
                continue
            v = r[i] if i < len(r) else None
            if v is None:
                row[h] = ""
            elif hasattr(v, "strftime"):
                row[h] = v.strftime("%Y-%m-%d")
            else:
                row[h] = str(v).strip()
        out.append(row)
    return out


# ---------- CSV / XLSX Bulk Import (Pro) ----------
@api.post("/transactions/import-csv")
async def import_transactions_csv(
    file: UploadFile = File(...),
    current=Depends(get_current_user),
):
    """Import transactions from CSV or XLSX. PRO feature — gated by org.plan."""
    org = await _get_org(current["org_id"])
    if org.get("plan") != "pro":
        raise HTTPException(
            status_code=402,
            detail="Bulk import is a Pro feature. Upgrade your plan to unlock.",
        )

    user = await _get_user(current["user_id"])
    raw = await file.read()
    filename = (file.filename or "").lower()

    rows: List[Dict[str, str]] = []
    if filename.endswith(".xlsx") or filename.endswith(".xlsm"):
        try:
            rows = _parse_xlsx_rows(raw)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Could not read Excel file: {e}")
    else:
        try:
            text = raw.decode("utf-8-sig")
        except UnicodeDecodeError:
            text = raw.decode("latin-1")
        reader = csv.DictReader(io.StringIO(text))
        for r in reader:
            rows.append(
                {(k or "").strip().lower().replace(" ", "_"): (v or "").strip() for k, v in r.items()}
            )

    cats = await db.categories.find({"org_id": current["org_id"]}, {"_id": 0}).to_list(500)
    ccs = await db.cost_centers.find({"org_id": current["org_id"]}, {"_id": 0}).to_list(500)
    vds = await db.vendors.find({"org_id": current["org_id"]}, {"_id": 0}).to_list(500)
    cats_map = {c["name"].lower(): c for c in cats}
    ccs_map = {c["name"].lower(): c for c in ccs}
    vds_map = {v["name"].lower(): v for v in vds}

    scope_ccs = await _scope_cost_centers(current)

    inserted, skipped, errors = 0, 0, []
    to_insert = []
    for idx, row in enumerate(rows, start=2):
        try:
            tx_type = (row.get("type") or "").lower()
            if tx_type not in ("income", "expense"):
                raise ValueError(f"invalid type '{tx_type}'")
            if not has_permission(current["role"], _tx_permission(tx_type)):
                raise ValueError(f"role cannot create {tx_type}")
            amount_str = str(row.get("amount") or "0")
            amount = float(amount_str.replace("$", "").replace(",", ""))
            date_str = row.get("date") or ""
            datetime.strptime(date_str, "%Y-%m-%d")

            cat = cats_map.get((row.get("category") or "").lower())
            cc = ccs_map.get((row.get("cost_center") or row.get("costcenter") or "").lower())
            vendor = vds_map.get((row.get("vendor") or "").lower())
            payment_method = (row.get("payment_method") or "bank_transfer").lower().replace(" ", "_")

            if scope_ccs is not None:
                if not cc or cc["id"] not in scope_ccs:
                    raise ValueError("row cost center out of your scope")

            to_insert.append({
                "id": _uid(),
                "org_id": current["org_id"],
                "type": tx_type,
                "amount": amount,
                "date": date_str,
                "category_id": cat["id"] if cat else None,
                "category_name": cat["name"] if cat else None,
                "cost_center_id": cc["id"] if cc else None,
                "cost_center_name": cc["name"] if cc else None,
                "vendor_id": vendor["id"] if vendor else None,
                "vendor_name": vendor["name"] if vendor else None,
                "payment_method": payment_method,
                "note": row.get("note") or None,
                "receipt_url": None,
                "receipt_file_id": None,
                "receipt_filename": None,
                "recurring": False,
                "recurring_interval": None,
                "recurring_end_date": None,
                "created_by": current["user_id"],
                "created_by_name": user["full_name"],
                "created_at": _now_iso(),
            })
        except Exception as e:
            skipped += 1
            errors.append({"row": idx, "error": str(e)})

    if to_insert:
        await db.transactions.insert_many(to_insert)
        inserted = len(to_insert)
        await _log_audit(
            current["org_id"],
            current["user_id"],
            user["full_name"],
            "imported",
            "transactions",
            None,
            f"Imported {inserted} rows from {file.filename}",
        )

    return {"inserted": inserted, "skipped": skipped, "errors": errors[:20]}


# ---------- Invoice AI Extract (Pro) ----------
@api.post("/transactions/extract-from-invoice")
async def extract_from_invoice(
    file: UploadFile = File(...),
    current=Depends(get_current_user),
):
    """Upload an invoice/receipt image or PDF. Gemini 3 Pro extracts structured details."""
    org = await _get_org(current["org_id"])
    if org.get("plan") != "pro":
        raise HTTPException(
            status_code=402,
            detail="AI invoice scanning is a Pro feature. Upgrade your plan to unlock.",
        )

    filename = file.filename or "invoice"
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in {"jpg", "jpeg", "png", "webp", "gif", "pdf"}:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: .{ext}")

    data = await file.read()
    if len(data) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File exceeds 10 MB limit")

    mime = file.content_type or mime_for_filename(filename)

    cats = await db.categories.find(
        {"org_id": current["org_id"], "status": "approved", "type": "expense"}, {"_id": 0}
    ).to_list(200)
    vds = await db.vendors.find({"org_id": current["org_id"]}, {"_id": 0}).to_list(300)

    try:
        parsed = await extract_invoice_details(
            data,
            mime,
            [c["name"] for c in cats],
            [v["name"] for v in vds],
        )
    except Exception as e:
        logger.exception("Invoice extract failed")
        raise HTTPException(status_code=500, detail=f"Extraction failed: {e}")

    # Save invoice to storage as the receipt
    file_id = _uid()
    storage_path = f"{APP_NAME}/receipts/{current['org_id']}/{file_id}.{ext}"
    receipt_file_id: Optional[str] = None
    try:
        result = put_object(storage_path, data, mime)
        await db.files.insert_one({
            "id": file_id,
            "org_id": current["org_id"],
            "storage_path": result["path"],
            "original_filename": filename,
            "content_type": mime,
            "size": result.get("size", len(data)),
            "uploaded_by": current["user_id"],
            "is_deleted": False,
            "created_at": _now_iso(),
        })
        receipt_file_id = file_id
    except Exception:
        logger.exception("Invoice storage save failed (non-fatal)")

    category_id = None
    category_name = parsed.get("category_hint")
    if category_name:
        for c in cats:
            if c["name"].lower() == str(category_name).lower():
                category_id = c["id"]
                category_name = c["name"]
                break
        else:
            category_name = None

    vendor_id = None
    vendor_name = parsed.get("vendor_name")
    if vendor_name:
        for v in vds:
            if v["name"].lower() == str(vendor_name).lower():
                vendor_id = v["id"]
                vendor_name = v["name"]
                break

    return {
        "receipt_file_id": receipt_file_id,
        "receipt_filename": filename,
        "extracted": {
            "type": parsed.get("type") or "expense",
            "amount": parsed.get("amount"),
            "date": parsed.get("date"),
            "vendor_id": vendor_id,
            "vendor_name": vendor_name,
            "category_id": category_id,
            "category_name": category_name,
            "payment_method": parsed.get("payment_method"),
            "note": parsed.get("note"),
            "confidence": parsed.get("confidence"),
        },
    }


async def _maybe_budget_alert(org_id: str, cost_center_id: str | None, date_str: str):
    if not cost_center_id:
        return
    period = date_str[:7]
    budget = await db.budgets.find_one(
        {"org_id": org_id, "cost_center_id": cost_center_id, "period": period}
    )
    if not budget:
        return
    pipeline = [
        {
            "$match": {
                "org_id": org_id,
                "cost_center_id": cost_center_id,
                "type": "expense",
                "date": {"$gte": f"{period}-01", "$lte": f"{period}-31"},
            }
        },
        {"$group": {"_id": None, "total": {"$sum": "$amount"}}},
    ]
    agg = await db.transactions.aggregate(pipeline).to_list(1)
    spent = agg[0]["total"] if agg else 0
    pct = (spent / budget["amount"] * 100) if budget["amount"] else 0
    if pct >= 100:
        await db.notifications.insert_one(
            {
                "id": _uid(),
                "org_id": org_id,
                "title": f"Budget exceeded: {budget['cost_center_name']}",
                "message": f"{budget['cost_center_name']} spent ${spent:,.0f} — {pct:.0f}% of ${budget['amount']:,.0f}.",
                "type": "budget",
                "read": False,
                "created_at": _now_iso(),
            }
        )


# ---------- Budgets ----------
@api.get("/budgets")
async def list_budgets(
    current=Depends(get_current_user),
    period: Optional[str] = None,
    period_type: Optional[str] = None,
):
    q: Dict[str, Any] = {"org_id": current["org_id"]}
    if period:
        q["period"] = period
    if period_type:
        q["period_type"] = period_type
    scope_ccs = await _scope_cost_centers(current)
    if scope_ccs is not None:
        q["cost_center_id"] = {"$in": scope_ccs}
    items = await db.budgets.find(q, {"_id": 0}).to_list(500)
    return items


@api.post("/budgets")
async def upsert_budget(data: BudgetIn, current=Depends(require_permission("*"))):
    cc = await db.cost_centers.find_one(
        {"id": data.cost_center_id, "org_id": current["org_id"]}
    )
    if not cc:
        raise HTTPException(status_code=404, detail="Cost center not found")
    # Validate period format by trying to compute range
    try:
        _period_range(data.period, data.period_type)
    except Exception:
        raise HTTPException(status_code=400, detail=f"Invalid period '{data.period}' for type '{data.period_type}'")

    await db.budgets.update_one(
        {
            "org_id": current["org_id"],
            "cost_center_id": data.cost_center_id,
            "period": data.period,
            "period_type": data.period_type,
        },
        {
            "$set": {
                "amount": float(data.amount),
                "cost_center_name": cc["name"],
            },
            "$setOnInsert": {
                "id": _uid(),
                "org_id": current["org_id"],
                "cost_center_id": data.cost_center_id,
                "period": data.period,
                "period_type": data.period_type,
                "created_at": _now_iso(),
            },
        },
        upsert=True,
    )
    doc = await db.budgets.find_one(
        {
            "org_id": current["org_id"],
            "cost_center_id": data.cost_center_id,
            "period": data.period,
            "period_type": data.period_type,
        },
        {"_id": 0},
    )
    return doc


@api.delete("/budgets/{budget_id}")
async def delete_budget(budget_id: str, current=Depends(require_permission("*"))):
    await db.budgets.delete_one({"id": budget_id, "org_id": current["org_id"]})
    return {"ok": True}


@api.get("/budgets/actuals")
async def budget_actuals(
    period: str,
    period_type: str = "monthly",
    current=Depends(get_current_user),
):
    """Return the spend vs budget for a given period, scoped to cost-center admins' CCs."""
    start, end = _period_range(period, period_type)
    q_budget: Dict[str, Any] = {
        "org_id": current["org_id"],
        "period": period,
        "period_type": period_type,
    }
    scope_ccs = await _scope_cost_centers(current)
    if scope_ccs is not None:
        q_budget["cost_center_id"] = {"$in": scope_ccs}

    budgets = await db.budgets.find(q_budget, {"_id": 0}).to_list(200)

    # actuals per cost-center
    match: Dict[str, Any] = {
        "org_id": current["org_id"],
        "type": "expense",
        "date": {"$gte": start, "$lt": end},
    }
    if scope_ccs is not None:
        match["cost_center_id"] = {"$in": scope_ccs}

    pipeline = [
        {"$match": match},
        {"$group": {"_id": "$cost_center_id", "total": {"$sum": "$amount"}}},
    ]
    agg = await db.transactions.aggregate(pipeline).to_list(500)
    actual_by = {r["_id"]: round(r["total"], 2) for r in agg}

    rows = []
    for b in budgets:
        rows.append({
            **b,
            "actual": actual_by.get(b["cost_center_id"], 0),
        })
    return {"period": period, "period_type": period_type, "start": start, "end": end, "rows": rows}


# ---------- Members ----------
@api.get("/members")
async def list_members(current=Depends(get_current_user)):
    items = await db.users.find(
        {"org_id": current["org_id"]},
        {"_id": 0, "password_hash": 0},
    ).to_list(100)
    for it in items:
        it["role_label"] = ROLE_LABELS.get(it["role"], it["role"])
    return items


@api.post("/members")
async def invite_member(
    data: InviteMemberIn, current=Depends(require_permission("*"))
):
    existing = await db.users.find_one({"email": data.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    temp_password = secrets.token_urlsafe(8)
    doc = {
        "id": _uid(),
        "org_id": current["org_id"],
        "email": data.email.lower(),
        "full_name": data.full_name,
        "password_hash": hash_password(temp_password),
        "role": data.role,
        "job_title": data.job_title,
        "avatar_url": None,
        "cost_center_ids": list(data.cost_center_ids or []),
        "status": "invited",
        "created_at": _now_iso(),
    }
    await db.users.insert_one(doc)
    doc.pop("password_hash", None)
    doc.pop("_id", None)
    doc["temp_password"] = temp_password  # returned once for demo
    user = await _get_user(current["user_id"])
    await _log_audit(
        current["org_id"],
        current["user_id"],
        user["full_name"],
        "invited",
        "member",
        doc["id"],
        f"{data.email} as {data.role}",
    )
    return doc


@api.patch("/members/{member_id}")
async def update_member(
    member_id: str,
    data: UpdateMemberIn,
    current=Depends(require_permission("*")),
):
    update = {k: v for k, v in data.model_dump().items() if v is not None}
    if update:
        await db.users.update_one(
            {"id": member_id, "org_id": current["org_id"]}, {"$set": update}
        )
    doc = await db.users.find_one(
        {"id": member_id}, {"_id": 0, "password_hash": 0}
    )
    return doc


@api.delete("/members/{member_id}")
async def remove_member(member_id: str, current=Depends(require_permission("*"))):
    if member_id == current["user_id"]:
        raise HTTPException(status_code=400, detail="Cannot remove yourself")
    await db.users.delete_one({"id": member_id, "org_id": current["org_id"]})
    return {"ok": True}


# ---------- Notifications ----------
@api.get("/notifications")
async def list_notifications(current=Depends(get_current_user)):
    items = (
        await db.notifications.find({"org_id": current["org_id"]}, {"_id": 0})
        .sort("created_at", -1)
        .to_list(100)
    )
    return items


@api.post("/notifications/{notif_id}/read")
async def mark_read(notif_id: str, current=Depends(get_current_user)):
    await db.notifications.update_one(
        {"id": notif_id, "org_id": current["org_id"]}, {"$set": {"read": True}}
    )
    return {"ok": True}


@api.post("/notifications/mark-all-read")
async def mark_all_read(current=Depends(get_current_user)):
    await db.notifications.update_many(
        {"org_id": current["org_id"], "read": False}, {"$set": {"read": True}}
    )
    return {"ok": True}


# ---------- Audit Logs ----------
@api.get("/audit-logs")
async def list_audit_logs(current=Depends(require_permission("audit"))):
    items = (
        await db.audit_logs.find({"org_id": current["org_id"]}, {"_id": 0})
        .sort("created_at", -1)
        .to_list(300)
    )
    return items


# ---------- Dashboard ----------
async def _dashboard_snapshot(org_id: str, scope_ccs: Optional[List[str]] = None) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    cur_start, cur_end = _month_range(now)
    prev_end = cur_start
    prev_start = _month_range(now.replace(day=1) - timedelta(days=1))[0]

    def _scope(match: Dict[str, Any]) -> Dict[str, Any]:
        if scope_ccs is not None:
            match["cost_center_id"] = {"$in": scope_ccs}
        return match

    async def _sum(match):
        pipeline = [
            {"$match": _scope(match)},
            {"$group": {"_id": "$type", "total": {"$sum": "$amount"}}},
        ]
        agg = await db.transactions.aggregate(pipeline).to_list(10)
        out = {"income": 0.0, "expense": 0.0}
        for row in agg:
            out[row["_id"]] = row["total"]
        return out

    cur = await _sum(
        {"org_id": org_id, "date": {"$gte": cur_start, "$lt": cur_end}}
    )
    prev = await _sum(
        {"org_id": org_id, "date": {"$gte": prev_start, "$lt": prev_end}}
    )

    # Category breakdown current month
    cat_pipeline = [
        {
            "$match": _scope({
                "org_id": org_id,
                "type": "expense",
                "date": {"$gte": cur_start, "$lt": cur_end},
            })
        },
        {
            "$group": {
                "_id": {"id": "$category_id", "name": "$category_name"},
                "total": {"$sum": "$amount"},
            }
        },
        {"$sort": {"total": -1}},
    ]
    cat_rows = await db.transactions.aggregate(cat_pipeline).to_list(20)
    categories = [
        {
            "id": r["_id"]["id"],
            "name": r["_id"]["name"] or "Uncategorized",
            "total": round(r["total"], 2),
        }
        for r in cat_rows
    ]

    # Cost center breakdown current month
    cc_pipeline = [
        {
            "$match": _scope({
                "org_id": org_id,
                "type": "expense",
                "date": {"$gte": cur_start, "$lt": cur_end},
            })
        },
        {
            "$group": {
                "_id": {"id": "$cost_center_id", "name": "$cost_center_name"},
                "total": {"$sum": "$amount"},
            }
        },
        {"$sort": {"total": -1}},
    ]
    cc_rows = await db.transactions.aggregate(cc_pipeline).to_list(20)
    cost_centers = [
        {
            "id": r["_id"]["id"],
            "name": r["_id"]["name"] or "Unassigned",
            "total": round(r["total"], 2),
        }
        for r in cc_rows
    ]

    # 6-month trend — proper month decrement
    trend: List[Dict[str, Any]] = []
    base = now.replace(day=1)
    for i in range(5, -1, -1):
        year = base.year
        month = base.month - i
        while month <= 0:
            month += 12
            year -= 1
        month_date = base.replace(year=year, month=month, day=1)
        s, e = _month_range(month_date)
        totals = await _sum({"org_id": org_id, "date": {"$gte": s, "$lt": e}})
        trend.append(
            {
                "month": month_date.strftime("%b"),
                "period": month_date.strftime("%Y-%m"),
                "income": round(totals["income"], 2),
                "expense": round(totals["expense"], 2),
            }
        )

    # Budgets current month
    period = now.strftime("%Y-%m")
    q_b: Dict[str, Any] = {"org_id": org_id, "period": period, "period_type": "monthly"}
    if scope_ccs is not None:
        q_b["cost_center_id"] = {"$in": scope_ccs}
    budgets = await db.budgets.find(q_b, {"_id": 0}).to_list(100)
    actual_by_cc: Dict[str, float] = defaultdict(float)
    for cc in cost_centers:
        actual_by_cc[cc["id"]] = cc["total"]
    budget_compare = []
    total_budget = 0.0
    for b in budgets:
        total_budget += b["amount"]
        budget_compare.append(
            {
                "cost_center_id": b["cost_center_id"],
                "cost_center_name": b["cost_center_name"],
                "budget": b["amount"],
                "actual": round(actual_by_cc.get(b["cost_center_id"], 0), 2),
            }
        )
    utilization = (cur["expense"] / total_budget * 100) if total_budget > 0 else 0

    org = await _get_org(org_id)

    top_categories_text = "\n".join(
        [f"  - {c['name']}: ${c['total']:,.2f}" for c in categories[:5]]
    ) or "  (none)"
    cost_center_text = "\n".join(
        [f"  - {c['name']}: ${c['total']:,.2f}" for c in cost_centers[:5]]
    ) or "  (none)"
    budget_text = "\n".join(
        [
            f"  - {b['cost_center_name']}: actual ${b['actual']:,.0f} / budget ${b['budget']:,.0f}"
            for b in budget_compare
        ]
    ) or "  (none set)"

    return {
        "org_name": org["name"] if org else "",
        "current_month": now.strftime("%B %Y"),
        "previous_month": (now.replace(day=1) - timedelta(days=1)).strftime("%B %Y"),
        "income_current": round(cur["income"], 2),
        "expense_current": round(cur["expense"], 2),
        "net_current": round(cur["income"] - cur["expense"], 2),
        "income_previous": round(prev["income"], 2),
        "expense_previous": round(prev["expense"], 2),
        "net_previous": round(prev["income"] - prev["expense"], 2),
        "budget_total": round(total_budget, 2),
        "budget_utilization": round(utilization, 2),
        "highest_category": categories[0] if categories else None,
        "categories": categories,
        "cost_centers": cost_centers,
        "trend": trend,
        "budget_compare": budget_compare,
        "top_categories_text": top_categories_text,
        "cost_center_text": cost_center_text,
        "budget_text": budget_text,
    }


@api.get("/dashboard/overview")
async def dashboard_overview(current=Depends(get_current_user)):
    scope_ccs = await _scope_cost_centers(current)
    return await _dashboard_snapshot(current["org_id"], scope_ccs)


# ---------- AI Chat ----------
@api.post("/ai/chat")
async def ai_chat(data: ChatIn, current=Depends(get_current_user)):
    # Pro plan gating — but we'll allow for demo purposes; flag response
    org = await _get_org(current["org_id"])
    scope_ccs = await _scope_cost_centers(current)
    snapshot = await _dashboard_snapshot(current["org_id"], scope_ccs)
    session_id = data.session_id or f"{current['org_id']}-{current['user_id']}"
    try:
        answer = await ask_finora_ai(data.message, session_id, snapshot)
    except Exception as e:
        logger.exception("AI chat failed")
        raise HTTPException(status_code=500, detail=f"AI error: {e}")
    return {
        "response": answer,
        "plan": org.get("plan", "free"),
        "session_id": session_id,
    }


@api.get("/ai/suggested-prompts")
async def suggested_prompts(current=Depends(get_current_user)):
    return {
        "prompts": [
            "Why did expenses increase this month?",
            "Which category has the highest spending?",
            "How can I reduce expenses next quarter?",
            "Compare this month vs last month.",
            "Which cost center is overspending?",
            "Forecast our burn rate at current pace.",
        ]
    }


# ---------- Billing (mock) ----------
@api.post("/billing/upgrade")
async def upgrade_plan(current=Depends(require_permission("*"))):
    await db.organizations.update_one(
        {"id": current["org_id"]}, {"$set": {"plan": "pro"}}
    )
    await db.notifications.insert_one(
        {
            "id": _uid(),
            "org_id": current["org_id"],
            "title": "Plan upgraded to Pro",
            "message": "Your organization is now on the Pro plan. All features unlocked.",
            "type": "subscription",
            "read": False,
            "created_at": _now_iso(),
        }
    )
    return {"ok": True, "plan": "pro"}


@api.post("/billing/downgrade")
async def downgrade_plan(current=Depends(require_permission("*"))):
    await db.organizations.update_one(
        {"id": current["org_id"]}, {"$set": {"plan": "free"}}
    )
    return {"ok": True, "plan": "free"}


# ---------- Reports ----------
@api.get("/reports/transactions.csv")
async def export_transactions_csv(current=Depends(require_permission("export"))):
    items = await db.transactions.find(
        {"org_id": current["org_id"]}, {"_id": 0}
    ).sort("date", -1).to_list(5000)
    headers = [
        "date",
        "type",
        "amount",
        "category_name",
        "cost_center_name",
        "vendor_name",
        "payment_method",
        "note",
        "created_by_name",
    ]
    lines = [",".join(headers)]
    for it in items:
        row = []
        for h in headers:
            v = it.get(h, "") or ""
            v = str(v).replace(",", " ").replace("\n", " ")
            row.append(v)
        lines.append(",".join(row))
    csv_text = "\n".join(lines)
    return PlainTextResponse(
        content=csv_text,
        media_type="text/csv",
        headers={
            "Content-Disposition": "attachment; filename=finora-transactions.csv",
        },
    )


# Mount & CORS
app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def _startup():
    try:
        init_storage()
    except Exception as e:
        logger.warning("Object storage init deferred: %s", e)


@app.on_event("shutdown")
async def _close():
    client.close()
