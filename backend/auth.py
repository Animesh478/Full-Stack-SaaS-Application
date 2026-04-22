"""JWT auth helpers for Finora."""
import os
from datetime import datetime, timedelta, timezone
from typing import Optional

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_HOURS = int(os.environ.get("JWT_EXPIRE_HOURS", "168"))

security = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_access_token(user_id: str, org_id: str, role: str) -> str:
    payload = {
        "sub": user_id,
        "org_id": org_id,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRE_HOURS),
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")


async def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
) -> dict:
    if not credentials:
        raise HTTPException(status_code=401, detail="Not authenticated")
    payload = decode_token(credentials.credentials)
    return {
        "user_id": payload["sub"],
        "org_id": payload["org_id"],
        "role": payload["role"],
    }


# Role-based permissions
ROLE_PERMISSIONS = {
    "org_admin": {"*"},
    "viewer": {"read"},
    "auditor": {"read", "export", "audit"},
    "expense_manager": {"read", "manage_expense", "manage_vendor", "manage_category"},
    "income_manager": {"read", "manage_income", "manage_category"},
    "accounts_manager": {
        "read",
        "manage_expense",
        "manage_income",
        "manage_vendor",
        "manage_category",
    },
    "cost_center_admin": {
        "read",
        "manage_expense",
        "manage_income",
        "manage_vendor",
        "manage_category",
        "manage_cost_center_scoped",
    },
}

ROLE_LABELS = {
    "org_admin": "Org Admin",
    "viewer": "Viewer",
    "auditor": "Auditor",
    "expense_manager": "Expense Manager",
    "income_manager": "Income Manager",
    "accounts_manager": "Accounts Manager",
    "cost_center_admin": "Cost Center Admin",
}


def has_permission(role: str, permission: str) -> bool:
    perms = ROLE_PERMISSIONS.get(role, set())
    return "*" in perms or permission in perms


def require_permission(permission: str):
    async def checker(current=Depends(get_current_user)):
        if not has_permission(current["role"], permission):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Role '{current['role']}' lacks permission '{permission}'",
            )
        return current

    return checker
