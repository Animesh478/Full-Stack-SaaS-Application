"""Finora — comprehensive backend API tests."""
import os
import time
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://finora-analytics-1.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

# ---------- Fixtures ----------
@pytest.fixture(scope="session")
def admin_token():
    """Login as the seeded org admin."""
    r = requests.post(f"{API}/auth/login", json={"email": "sarah@demo.com", "password": "demo1234"})
    if r.status_code != 200:
        pytest.skip(f"Seed admin login failed: {r.status_code} {r.text}")
    return r.json()["token"]


@pytest.fixture(scope="session")
def admin_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}"}


@pytest.fixture(scope="session")
def fresh_signup():
    """Sign up a brand-new org (auto-seeded)."""
    email = f"test_{uuid.uuid4().hex[:8]}@finora-test.com"
    r = requests.post(f"{API}/auth/signup", json={
        "email": email,
        "password": "Password123!",
        "full_name": "Test User",
        "organization_name": f"TEST_Org_{uuid.uuid4().hex[:6]}",
    })
    assert r.status_code == 200, r.text
    data = r.json()
    return {"email": email, "token": data["token"], "org": data["organization"], "user": data["user"]}


# ---------- Health ----------
def test_health():
    r = requests.get(f"{API}/")
    assert r.status_code == 200
    assert r.json().get("status") == "ok"


# ---------- Auth ----------
class TestAuth:
    def test_login_success(self):
        r = requests.post(f"{API}/auth/login", json={"email": "sarah@demo.com", "password": "demo1234"})
        assert r.status_code == 200
        d = r.json()
        assert "token" in d and d["user"]["email"] == "sarah@demo.com"
        assert d["organization"]["name"]

    def test_login_invalid(self):
        r = requests.post(f"{API}/auth/login", json={"email": "sarah@demo.com", "password": "wrong"})
        assert r.status_code == 401

    def test_signup_seeds_data(self, fresh_signup, admin_headers):
        h = {"Authorization": f"Bearer {fresh_signup['token']}"}
        cats = requests.get(f"{API}/categories", headers=h).json()
        ccs = requests.get(f"{API}/cost-centers", headers=h).json()
        txs = requests.get(f"{API}/transactions", headers=h, params={"limit": 1000}).json()
        assert len(cats) >= 8, f"Expected seeded categories, got {len(cats)}"
        assert len(ccs) >= 3, f"Expected seeded cost centers, got {len(ccs)}"
        assert len(txs) >= 50, f"Expected seeded transactions, got {len(txs)}"

    def test_me(self, admin_headers):
        r = requests.get(f"{API}/auth/me", headers=admin_headers)
        assert r.status_code == 200
        assert r.json()["user"]["email"] == "sarah@demo.com"

    def test_profile_update(self, admin_headers):
        new_title = f"CFO-{uuid.uuid4().hex[:4]}"
        r = requests.patch(f"{API}/auth/profile", headers=admin_headers, json={"job_title": new_title})
        assert r.status_code == 200
        assert r.json()["job_title"] == new_title

    def test_forgot_and_reset_password(self):
        # Signup new user we can safely reset
        email = f"reset_{uuid.uuid4().hex[:8]}@finora-test.com"
        requests.post(f"{API}/auth/signup", json={
            "email": email, "password": "Old123!", "full_name": "R", "organization_name": "TEST_R"
        })
        f = requests.post(f"{API}/auth/forgot-password", json={"email": email})
        assert f.status_code == 200
        token = f.json().get("reset_token")
        assert token
        r = requests.post(f"{API}/auth/reset-password", json={
            "email": email, "reset_token": token, "new_password": "New456!"
        })
        assert r.status_code == 200
        # login with new password
        r2 = requests.post(f"{API}/auth/login", json={"email": email, "password": "New456!"})
        assert r2.status_code == 200


# ---------- Dashboard ----------
class TestDashboard:
    def test_overview_shape(self, admin_headers):
        r = requests.get(f"{API}/dashboard/overview", headers=admin_headers)
        assert r.status_code == 200
        d = r.json()
        for k in ["income_current", "expense_current", "trend", "categories",
                  "cost_centers", "budget_compare", "budget_utilization", "highest_category"]:
            assert k in d, f"Missing {k}"
        assert isinstance(d["trend"], list) and len(d["trend"]) == 6


# ---------- Transactions ----------
class TestTransactions:
    def test_list(self, admin_headers):
        r = requests.get(f"{API}/transactions", headers=admin_headers)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_filters(self, admin_headers):
        r = requests.get(f"{API}/transactions", headers=admin_headers, params={"type": "expense"})
        assert r.status_code == 200
        for t in r.json():
            assert t["type"] == "expense"

    def test_create_and_delete(self, admin_headers):
        cats = requests.get(f"{API}/categories", headers=admin_headers).json()
        ccs = requests.get(f"{API}/cost-centers", headers=admin_headers).json()
        exp_cat = next((c for c in cats if c["type"] == "expense" and c["status"] == "approved"), None)
        assert exp_cat
        payload = {
            "type": "expense", "amount": 123.45, "date": "2026-01-15",
            "category_id": exp_cat["id"], "cost_center_id": ccs[0]["id"],
            "payment_method": "card", "note": "TEST_tx"
        }
        c = requests.post(f"{API}/transactions", headers=admin_headers, json=payload)
        assert c.status_code == 200, c.text
        tx = c.json()
        assert tx["category_name"] == exp_cat["name"]
        assert tx["cost_center_name"] == ccs[0]["name"]
        # delete
        d = requests.delete(f"{API}/transactions/{tx['id']}", headers=admin_headers)
        assert d.status_code == 200


# ---------- Role-based access ----------
class TestRoles:
    def _invite(self, admin_headers, role):
        email = f"{role}_{uuid.uuid4().hex[:6]}@finora-test.com"
        r = requests.post(f"{API}/members", headers=admin_headers, json={
            "email": email, "full_name": f"T {role}", "role": role
        })
        assert r.status_code == 200, r.text
        body = r.json()
        login = requests.post(f"{API}/auth/login", json={"email": email, "password": body["temp_password"]})
        assert login.status_code == 200
        return {"Authorization": f"Bearer {login.json()['token']}"}, body["id"]

    def test_viewer_cannot_create_tx(self, admin_headers):
        h, mid = self._invite(admin_headers, "viewer")
        cats = requests.get(f"{API}/categories", headers=admin_headers).json()
        ccs = requests.get(f"{API}/cost-centers", headers=admin_headers).json()
        cat = next(c for c in cats if c["type"] == "expense" and c["status"] == "approved")
        r = requests.post(f"{API}/transactions", headers=h, json={
            "type": "expense", "amount": 10, "date": "2026-01-10",
            "category_id": cat["id"], "cost_center_id": ccs[0]["id"]
        })
        assert r.status_code == 403
        requests.delete(f"{API}/members/{mid}", headers=admin_headers)

    def test_expense_manager_cannot_create_income(self, admin_headers):
        h, mid = self._invite(admin_headers, "expense_manager")
        cats = requests.get(f"{API}/categories", headers=admin_headers).json()
        income_cat = next(c for c in cats if c["type"] == "income" and c["status"] == "approved")
        r = requests.post(f"{API}/transactions", headers=h, json={
            "type": "income", "amount": 100, "date": "2026-01-10", "category_id": income_cat["id"]
        })
        assert r.status_code == 403
        requests.delete(f"{API}/members/{mid}", headers=admin_headers)

    def test_income_manager_cannot_create_expense(self, admin_headers):
        h, mid = self._invite(admin_headers, "income_manager")
        cats = requests.get(f"{API}/categories", headers=admin_headers).json()
        exp_cat = next(c for c in cats if c["type"] == "expense" and c["status"] == "approved")
        r = requests.post(f"{API}/transactions", headers=h, json={
            "type": "expense", "amount": 50, "date": "2026-01-10", "category_id": exp_cat["id"]
        })
        assert r.status_code == 403
        requests.delete(f"{API}/members/{mid}", headers=admin_headers)

    def test_viewer_cannot_invite(self, admin_headers):
        h, mid = self._invite(admin_headers, "viewer")
        r = requests.post(f"{API}/members", headers=h, json={
            "email": f"x_{uuid.uuid4().hex[:6]}@finora-test.com", "full_name": "x", "role": "viewer"
        })
        assert r.status_code == 403
        requests.delete(f"{API}/members/{mid}", headers=admin_headers)


# ---------- Categories ----------
class TestCategories:
    def test_admin_creates_approved(self, admin_headers):
        r = requests.post(f"{API}/categories", headers=admin_headers, json={
            "name": f"TEST_cat_{uuid.uuid4().hex[:5]}", "type": "expense"
        })
        assert r.status_code == 200
        assert r.json()["status"] == "approved"
        requests.delete(f"{API}/categories/{r.json()['id']}", headers=admin_headers)

    def test_non_admin_creates_pending_and_admin_approves(self, admin_headers):
        # invite expense_manager
        email = f"em_{uuid.uuid4().hex[:6]}@finora-test.com"
        inv = requests.post(f"{API}/members", headers=admin_headers, json={
            "email": email, "full_name": "EM", "role": "expense_manager"
        }).json()
        h = {"Authorization": "Bearer " + requests.post(f"{API}/auth/login", json={
            "email": email, "password": inv["temp_password"]
        }).json()["token"]}
        r = requests.post(f"{API}/categories", headers=h, json={
            "name": f"TEST_pending_{uuid.uuid4().hex[:5]}", "type": "expense"
        })
        assert r.status_code == 200
        cid = r.json()["id"]
        assert r.json()["status"] == "pending"
        # non-admin cannot approve
        bad = requests.post(f"{API}/categories/{cid}/approve", headers=h)
        assert bad.status_code == 403
        # admin approves
        ok = requests.post(f"{API}/categories/{cid}/approve", headers=admin_headers)
        assert ok.status_code == 200
        requests.delete(f"{API}/categories/{cid}", headers=admin_headers)
        requests.delete(f"{API}/members/{inv['id']}", headers=admin_headers)


# ---------- Cost Centers / Vendors ----------
class TestCC:
    def test_create_delete(self, admin_headers):
        r = requests.post(f"{API}/cost-centers", headers=admin_headers, json={"name": f"TEST_cc_{uuid.uuid4().hex[:5]}"})
        assert r.status_code == 200
        cid = r.json()["id"]
        d = requests.delete(f"{API}/cost-centers/{cid}", headers=admin_headers)
        assert d.status_code == 200


class TestVendors:
    def test_list_and_create(self, admin_headers):
        l = requests.get(f"{API}/vendors", headers=admin_headers)
        assert l.status_code == 200
        c = requests.post(f"{API}/vendors", headers=admin_headers, json={"name": f"TEST_vendor_{uuid.uuid4().hex[:5]}", "type": "saas"})
        assert c.status_code == 200
        requests.delete(f"{API}/vendors/{c.json()['id']}", headers=admin_headers)


# ---------- Budgets ----------
class TestBudgets:
    def test_upsert(self, admin_headers):
        ccs = requests.get(f"{API}/cost-centers", headers=admin_headers).json()
        r = requests.post(f"{API}/budgets", headers=admin_headers, json={
            "cost_center_id": ccs[0]["id"], "period": "2026-01", "amount": 5000
        })
        assert r.status_code == 200
        assert r.json()["amount"] == 5000


# ---------- Members ----------
class TestMembers:
    def test_list_invite_update_delete(self, admin_headers):
        l = requests.get(f"{API}/members", headers=admin_headers)
        assert l.status_code == 200
        assert any("role_label" in m for m in l.json())
        email = f"m_{uuid.uuid4().hex[:6]}@finora-test.com"
        inv = requests.post(f"{API}/members", headers=admin_headers, json={
            "email": email, "full_name": "M", "role": "viewer"
        })
        assert inv.status_code == 200
        mid = inv.json()["id"]
        assert inv.json().get("temp_password")
        upd = requests.patch(f"{API}/members/{mid}", headers=admin_headers, json={"role": "auditor"})
        assert upd.status_code == 200 and upd.json()["role"] == "auditor"
        d = requests.delete(f"{API}/members/{mid}", headers=admin_headers)
        assert d.status_code == 200

    def test_cannot_remove_self(self, admin_headers):
        me = requests.get(f"{API}/auth/me", headers=admin_headers).json()["user"]
        r = requests.delete(f"{API}/members/{me['id']}", headers=admin_headers)
        assert r.status_code == 400


# ---------- Notifications ----------
class TestNotifications:
    def test_list_and_mark_all(self, admin_headers):
        r = requests.get(f"{API}/notifications", headers=admin_headers)
        assert r.status_code == 200
        m = requests.post(f"{API}/notifications/mark-all-read", headers=admin_headers)
        assert m.status_code == 200


# ---------- Audit Logs ----------
class TestAudit:
    def test_admin_can_access(self, admin_headers):
        r = requests.get(f"{API}/audit-logs", headers=admin_headers)
        assert r.status_code == 200

    def test_viewer_cannot_access(self, admin_headers):
        email = f"v_{uuid.uuid4().hex[:6]}@finora-test.com"
        inv = requests.post(f"{API}/members", headers=admin_headers, json={
            "email": email, "full_name": "V", "role": "viewer"
        }).json()
        tk = requests.post(f"{API}/auth/login", json={"email": email, "password": inv["temp_password"]}).json()["token"]
        r = requests.get(f"{API}/audit-logs", headers={"Authorization": f"Bearer {tk}"})
        assert r.status_code == 403
        requests.delete(f"{API}/members/{inv['id']}", headers=admin_headers)


# ---------- AI ----------
class TestAI:
    def test_suggested_prompts(self, admin_headers):
        r = requests.get(f"{API}/ai/suggested-prompts", headers=admin_headers)
        assert r.status_code == 200
        assert len(r.json()["prompts"]) >= 3

    def test_chat(self, admin_headers):
        r = requests.post(f"{API}/ai/chat", headers=admin_headers, json={
            "message": "What is my total expense this month?"
        }, timeout=60)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d.get("response") and len(d["response"]) > 10


# ---------- Billing (mocked) ----------
class TestBilling:
    def test_upgrade_downgrade(self, admin_headers):
        u = requests.post(f"{API}/billing/upgrade", headers=admin_headers)
        assert u.status_code == 200 and u.json()["plan"] == "pro"
        d = requests.post(f"{API}/billing/downgrade", headers=admin_headers)
        assert d.status_code == 200 and d.json()["plan"] == "free"


# ---------- Reports ----------
class TestReports:
    def test_csv_admin(self, admin_headers):
        r = requests.get(f"{API}/reports/transactions.csv", headers=admin_headers)
        assert r.status_code == 200
        # JSONResponse wraps the csv as JSON string; ensure header present
        assert "date,type,amount" in r.text

    def test_csv_viewer_forbidden(self, admin_headers):
        email = f"rv_{uuid.uuid4().hex[:6]}@finora-test.com"
        inv = requests.post(f"{API}/members", headers=admin_headers, json={
            "email": email, "full_name": "RV", "role": "viewer"
        }).json()
        tk = requests.post(f"{API}/auth/login", json={"email": email, "password": inv["temp_password"]}).json()["token"]
        r = requests.get(f"{API}/reports/transactions.csv", headers={"Authorization": f"Bearer {tk}"})
        assert r.status_code == 403
        requests.delete(f"{API}/members/{inv['id']}", headers=admin_headers)
