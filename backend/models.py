"""Pydantic models for Finora."""
from datetime import datetime, timezone
from typing import List, Literal, Optional
import uuid

from pydantic import BaseModel, ConfigDict, EmailStr, Field


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _uid() -> str:
    return str(uuid.uuid4())


# ---------- Auth ----------
class SignupIn(BaseModel):
    full_name: str
    email: EmailStr
    password: str = Field(min_length=6)
    organization_name: str


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordIn(BaseModel):
    email: EmailStr


class ResetPasswordIn(BaseModel):
    email: EmailStr
    reset_token: str
    new_password: str = Field(min_length=6)


class AuthResponse(BaseModel):
    token: str
    user: dict
    organization: dict


# ---------- Core ----------
class Organization(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=_uid)
    name: str
    plan: Literal["free", "pro"] = "free"
    industry: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    country: Optional[str] = None
    tax_id: Optional[str] = None  # TAX/VAT/GST number
    email_domain: Optional[str] = None
    phone: Optional[str] = None
    website: Optional[str] = None
    logo_url: Optional[str] = None
    created_at: str = Field(default_factory=_now_iso)


class OrganizationUpdateIn(BaseModel):
    name: Optional[str] = None
    industry: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    country: Optional[str] = None
    tax_id: Optional[str] = None
    email_domain: Optional[str] = None
    phone: Optional[str] = None
    website: Optional[str] = None


class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=_uid)
    org_id: str
    email: EmailStr
    full_name: str
    role: Literal[
        "org_admin",
        "viewer",
        "auditor",
        "expense_manager",
        "income_manager",
        "accounts_manager",
        "cost_center_admin",
    ] = "org_admin"
    job_title: Optional[str] = None
    avatar_url: Optional[str] = None
    cost_center_ids: List[str] = Field(default_factory=list)
    status: Literal["active", "invited", "inactive"] = "active"
    created_at: str = Field(default_factory=_now_iso)


class InviteMemberIn(BaseModel):
    email: EmailStr
    full_name: str
    role: Literal[
        "viewer",
        "auditor",
        "expense_manager",
        "income_manager",
        "accounts_manager",
        "org_admin",
        "cost_center_admin",
    ]
    job_title: Optional[str] = None
    cost_center_ids: List[str] = Field(default_factory=list)


class UpdateMemberIn(BaseModel):
    role: Optional[str] = None
    status: Optional[str] = None
    job_title: Optional[str] = None
    cost_center_ids: Optional[List[str]] = None


class Category(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=_uid)
    org_id: str
    name: str
    type: Literal["income", "expense"]
    color: str = "#10B981"
    status: Literal["pending", "approved", "rejected"] = "pending"
    created_by: str
    created_at: str = Field(default_factory=_now_iso)


class CategoryIn(BaseModel):
    name: str
    type: Literal["income", "expense"]
    color: Optional[str] = "#10B981"


class CostCenter(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=_uid)
    org_id: str
    name: str
    description: Optional[str] = None
    head_id: Optional[str] = None
    head_name: Optional[str] = None
    created_at: str = Field(default_factory=_now_iso)


class CostCenterIn(BaseModel):
    name: str
    description: Optional[str] = None
    head_id: Optional[str] = None


class Vendor(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=_uid)
    org_id: str
    name: str
    contact: Optional[str] = None
    type: Optional[str] = None
    created_at: str = Field(default_factory=_now_iso)


class VendorIn(BaseModel):
    name: str
    contact: Optional[str] = None
    type: Optional[str] = None


class Transaction(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=_uid)
    org_id: str
    type: Literal["income", "expense"]
    amount: float
    date: str  # ISO date
    category_id: Optional[str] = None
    category_name: Optional[str] = None
    cost_center_id: Optional[str] = None
    cost_center_name: Optional[str] = None
    vendor_id: Optional[str] = None
    vendor_name: Optional[str] = None
    payment_method: Optional[str] = "bank_transfer"
    note: Optional[str] = None
    receipt_url: Optional[str] = None
    recurring: bool = False
    recurring_interval: Optional[str] = None  # monthly, weekly
    recurring_end_date: Optional[str] = None  # ISO date when recurring ends
    receipt_url: Optional[str] = None  # kept for backward compatibility
    receipt_file_id: Optional[str] = None
    receipt_filename: Optional[str] = None
    created_by: str
    created_by_name: Optional[str] = None
    created_at: str = Field(default_factory=_now_iso)


class TransactionIn(BaseModel):
    type: Literal["income", "expense"]
    amount: float
    date: str
    category_id: Optional[str] = None
    cost_center_id: Optional[str] = None
    vendor_id: Optional[str] = None
    payment_method: Optional[str] = "bank_transfer"
    note: Optional[str] = None
    recurring: bool = False
    recurring_interval: Optional[str] = None
    recurring_end_date: Optional[str] = None
    receipt_file_id: Optional[str] = None


class TransactionUpdateIn(BaseModel):
    type: Optional[Literal["income", "expense"]] = None
    amount: Optional[float] = None
    date: Optional[str] = None
    category_id: Optional[str] = None
    cost_center_id: Optional[str] = None
    vendor_id: Optional[str] = None
    payment_method: Optional[str] = None
    note: Optional[str] = None
    recurring: Optional[bool] = None
    recurring_interval: Optional[str] = None
    recurring_end_date: Optional[str] = None
    receipt_file_id: Optional[str] = None


class Budget(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=_uid)
    org_id: str
    cost_center_id: str
    cost_center_name: Optional[str] = None
    period: str  # "YYYY-MM" | "YYYY-Q1..Q4" | "YYYY"
    period_type: Literal["monthly", "quarterly", "yearly"] = "monthly"
    amount: float
    created_at: str = Field(default_factory=_now_iso)


class BudgetIn(BaseModel):
    cost_center_id: str
    period: str
    period_type: Literal["monthly", "quarterly", "yearly"] = "monthly"
    amount: float


class Notification(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=_uid)
    org_id: str
    title: str
    message: str
    type: Literal["budget", "spike", "subscription", "info"] = "info"
    read: bool = False
    created_at: str = Field(default_factory=_now_iso)


class AuditLog(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=_uid)
    org_id: str
    user_id: str
    user_name: Optional[str] = None
    action: str
    entity_type: str
    entity_id: Optional[str] = None
    details: Optional[str] = None
    created_at: str = Field(default_factory=_now_iso)


class ChatIn(BaseModel):
    message: str
    session_id: Optional[str] = None


class ProfileUpdateIn(BaseModel):
    full_name: Optional[str] = None
    job_title: Optional[str] = None
    avatar_url: Optional[str] = None
