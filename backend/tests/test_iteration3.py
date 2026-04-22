"""Finora iteration 3 — templates download, CSV/XLSX gated import, AI invoice OCR,
tx detail GET/PATCH, organization endpoints, budgets period_type, cost_center
admin role scoping, cost-center head_id.
"""
import io
import os
import uuid

import pytest
import requests

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
API = f"{BASE_URL}/api"


# ---------- Fixtures ----------
@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{API}/auth/login", json={"email": "sarah@demo.com", "password": "demo1234"})
    if r.status_code != 200:
        pytest.skip(f"admin login failed: {r.status_code} {r.text}")
    return r.json()["token"]


@pytest.fixture(scope="module")
def admin_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}"}


@pytest.fixture(scope="module", autouse=True)
def ensure_pro_plan(admin_headers):
    # Start by upgrading to pro so most tests can exercise the gated features.
    requests.post(f"{API}/billing/upgrade", headers=admin_headers)
    yield
    # Restore pro at the end too (tests may downgrade temporarily)
    requests.post(f"{API}/billing/upgrade", headers=admin_headers)


@pytest.fixture(scope="module")
def cost_centers(admin_headers):
    r = requests.get(f"{API}/cost-centers", headers=admin_headers)
    assert r.status_code == 200
    return r.json()


@pytest.fixture(scope="module")
def categories(admin_headers):
    r = requests.get(f"{API}/categories", headers=admin_headers)
    assert r.status_code == 200
    return r.json()


@pytest.fixture(scope="module")
def members(admin_headers):
    r = requests.get(f"{API}/members", headers=admin_headers)
    assert r.status_code == 200
    return r.json()


# ---------- Template downloads ----------
class TestTemplates:
    def test_csv_template_requires_auth(self):
        r = requests.get(f"{API}/templates/transactions.csv")
        assert r.status_code in (401, 403)

    def test_csv_template_content(self, admin_headers):
        r = requests.get(f"{API}/templates/transactions.csv", headers=admin_headers)
        assert r.status_code == 200
        assert "text/csv" in r.headers.get("content-type", "")
        text = r.text
        lines = [ln for ln in text.splitlines() if ln.strip()]
        # header + >=3 sample rows
        assert len(lines) >= 4, f"expected header+3 samples, got {len(lines)} lines"
        header = lines[0].lower()
        for col in ["date", "type", "amount"]:
            assert col in header, f"missing {col} in CSV header: {header}"

    def test_xlsx_template_content(self, admin_headers):
        r = requests.get(f"{API}/templates/transactions.xlsx", headers=admin_headers)
        assert r.status_code == 200
        assert "spreadsheetml" in r.headers.get("content-type", "")
        import openpyxl
        wb = openpyxl.load_workbook(io.BytesIO(r.content))
        assert "Transactions" in wb.sheetnames
        assert "Instructions" in wb.sheetnames


# ---------- Plan-gated bulk import ----------
class TestBulkImportGating:
    def test_free_plan_blocked(self, admin_headers):
        # Downgrade
        dr = requests.post(f"{API}/billing/downgrade", headers=admin_headers)
        assert dr.status_code == 200
        try:
            csv_data = b"date,type,amount,note\n2026-01-10,expense,12.5,TEST_gated\n"
            files = {"file": ("x.csv", csv_data, "text/csv")}
            r = requests.post(f"{API}/transactions/import-csv", headers=admin_headers, files=files)
            assert r.status_code == 402, f"expected 402, got {r.status_code}: {r.text}"
        finally:
            # Re-upgrade
            requests.post(f"{API}/billing/upgrade", headers=admin_headers)

    def test_pro_plan_import_csv_ok(self, admin_headers):
        csv_data = (
            b"date,type,amount,category,cost_center,vendor,payment_method,note\n"
            b"2026-01-14,expense,55.00,,,,card,TEST_it3_csv_1\n"
            b"2026-01-15,income,200.00,,,,bank_transfer,TEST_it3_csv_2\n"
        )
        files = {"file": ("it3.csv", csv_data, "text/csv")}
        r = requests.post(f"{API}/transactions/import-csv", headers=admin_headers, files=files)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["inserted"] >= 2
        assert "skipped" in body and "errors" in body

    def test_pro_plan_import_xlsx_ok(self, admin_headers):
        import openpyxl
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.append(["date", "type", "amount", "category", "cost_center", "vendor", "payment_method", "note"])
        ws.append(["2026-01-16", "expense", 77.25, "", "", "", "card", "TEST_it3_xlsx_1"])
        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)
        files = {
            "file": (
                "it3.xlsx",
                buf.getvalue(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        }
        r = requests.post(f"{API}/transactions/import-csv", headers=admin_headers, files=files)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["inserted"] >= 1


# ---------- Organization endpoints ----------
class TestOrganization:
    def test_get_organization(self, admin_headers):
        r = requests.get(f"{API}/organization", headers=admin_headers)
        assert r.status_code == 200
        body = r.json()
        assert "stats" in body
        for k in ("members", "cost_centers", "transactions"):
            assert k in body["stats"], f"missing stats.{k}"
        assert isinstance(body["stats"]["members"], int)

    def test_patch_organization_admin(self, admin_headers):
        new_city = f"TEST_city_{uuid.uuid4().hex[:4]}"
        r = requests.patch(
            f"{API}/organization",
            headers=admin_headers,
            json={"city": new_city, "industry": "SaaS", "tax_id": "TAX-123"},
        )
        assert r.status_code == 200, r.text
        r2 = requests.get(f"{API}/organization", headers=admin_headers)
        body = r2.json()
        assert body["city"] == new_city
        assert body.get("industry") == "SaaS"
        assert body.get("tax_id") == "TAX-123"


# ---------- Budgets period_type ----------
class TestBudgetsPeriods:
    def test_list_monthly_filter(self, admin_headers):
        r = requests.get(f"{API}/budgets?period_type=monthly", headers=admin_headers)
        assert r.status_code == 200
        rows = r.json()
        for b in rows:
            assert b.get("period_type") == "monthly"

    def test_create_quarterly_and_yearly(self, admin_headers, cost_centers):
        cc = cost_centers[0]
        # quarterly
        r = requests.post(
            f"{API}/budgets",
            headers=admin_headers,
            json={
                "cost_center_id": cc["id"],
                "period": "2026-Q1",
                "period_type": "quarterly",
                "amount": 15000,
            },
        )
        assert r.status_code == 200, r.text
        # yearly
        r2 = requests.post(
            f"{API}/budgets",
            headers=admin_headers,
            json={
                "cost_center_id": cc["id"],
                "period": "2026",
                "period_type": "yearly",
                "amount": 50000,
            },
        )
        assert r2.status_code == 200, r2.text

    def test_invalid_period_format_400(self, admin_headers, cost_centers):
        cc = cost_centers[0]
        r = requests.post(
            f"{API}/budgets",
            headers=admin_headers,
            json={
                "cost_center_id": cc["id"],
                "period": "invalid",
                "period_type": "quarterly",
                "amount": 100,
            },
        )
        assert r.status_code == 400, f"expected 400, got {r.status_code}: {r.text}"

    def test_actuals_quarterly_range(self, admin_headers):
        r = requests.get(
            f"{API}/budgets/actuals?period=2026-Q1&period_type=quarterly",
            headers=admin_headers,
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["period"] == "2026-Q1"
        assert body["period_type"] == "quarterly"
        # Range Jan 1 → Apr 1
        assert body["start"].startswith("2026-01-01")
        assert body["end"].startswith("2026-04-01")
        assert "rows" in body and isinstance(body["rows"], list)


# ---------- Transaction GET/PATCH ----------
class TestTransactionDetail:
    def test_get_by_id_and_patch(self, admin_headers, categories, cost_centers):
        cat = next((c for c in categories if c.get("type") == "expense"), categories[0])
        cc = cost_centers[0]
        create = requests.post(
            f"{API}/transactions",
            headers=admin_headers,
            json={
                "date": "2026-01-20",
                "type": "expense",
                "amount": 10.0,
                "category_id": cat["id"],
                "cost_center_id": cc["id"],
                "payment_method": "card",
                "note": "TEST_it3_detail",
            },
        )
        assert create.status_code == 200, create.text
        tx_id = create.json()["id"]

        # GET single
        r = requests.get(f"{API}/transactions/{tx_id}", headers=admin_headers)
        assert r.status_code == 200
        t = r.json()
        assert t["id"] == tx_id
        assert t["amount"] == 10.0

        # 404
        r404 = requests.get(f"{API}/transactions/{uuid.uuid4().hex}", headers=admin_headers)
        assert r404.status_code == 404

        # PATCH re-resolve category_name
        cat2 = next((c for c in categories if c["id"] != cat["id"] and c.get("type") == "expense"), None)
        if cat2:
            p = requests.patch(
                f"{API}/transactions/{tx_id}",
                headers=admin_headers,
                json={"amount": 22.5, "category_id": cat2["id"], "note": "TEST_it3_detail_patched"},
            )
            assert p.status_code == 200, p.text
            body = p.json()
            assert body["amount"] == 22.5
            assert body.get("category_name") == cat2["name"]
            assert body.get("note") == "TEST_it3_detail_patched"


# ---------- Cost center head_id ----------
class TestCostCenterHead:
    def test_create_with_head_populates_name(self, admin_headers, members):
        admin_user = next(m for m in members if m["email"] == "sarah@demo.com")
        name = f"TEST_cc_{uuid.uuid4().hex[:5]}"
        r = requests.post(
            f"{API}/cost-centers",
            headers=admin_headers,
            json={"name": name, "head_id": admin_user["id"]},
        )
        assert r.status_code == 200, r.text
        cc = r.json()
        assert cc.get("head_id") == admin_user["id"]
        assert cc.get("head_name") and "Sarah" in cc["head_name"]

        # PATCH: clear head by sending empty id/None → head_name should clear
        # Also PATCH name
        p = requests.patch(
            f"{API}/cost-centers/{cc['id']}",
            headers=admin_headers,
            json={"name": name + "_p"},
        )
        assert p.status_code == 200, p.text

    def test_create_invalid_head_leaves_name_none(self, admin_headers):
        name = f"TEST_cc_{uuid.uuid4().hex[:5]}"
        r = requests.post(
            f"{API}/cost-centers",
            headers=admin_headers,
            json={"name": name, "head_id": "does-not-exist"},
        )
        assert r.status_code == 200, r.text
        cc = r.json()
        assert not cc.get("head_name")


# ---------- Cost Center Admin role + scoping ----------
class TestCostCenterAdminScope:
    @pytest.fixture(scope="class")
    def cca_ctx(self, admin_headers, cost_centers, categories):
        cc_scope = cost_centers[0]
        cc_other = cost_centers[1]
        email = f"cca_{uuid.uuid4().hex[:6]}@finora-test.com"
        inv = requests.post(
            f"{API}/members",
            headers=admin_headers,
            json={
                "email": email,
                "full_name": "CCA User",
                "role": "cost_center_admin",
                "cost_center_ids": [cc_scope["id"]],
            },
        )
        if inv.status_code != 200:
            pytest.skip(f"cca invite failed: {inv.status_code} {inv.text}")
        body = inv.json()
        tk = requests.post(
            f"{API}/auth/login", json={"email": email, "password": body["temp_password"]}
        ).json()["token"]
        return {
            "headers": {"Authorization": f"Bearer {tk}"},
            "cc_scope": cc_scope,
            "cc_other": cc_other,
            "member_id": body.get("user", {}).get("id") or body.get("id"),
            "cat": next((c for c in categories if c.get("type") == "expense"), categories[0]),
        }

    def test_member_record_has_cc_ids(self, admin_headers, cca_ctx):
        r = requests.get(f"{API}/members", headers=admin_headers)
        assert r.status_code == 200
        cca_email = None
        for m in r.json():
            if m.get("role") == "cost_center_admin" and m.get("email", "").startswith("cca_"):
                cca_email = m
                break
        assert cca_email is not None
        assert cca_ctx["cc_scope"]["id"] in (cca_email.get("cost_center_ids") or [])

    def test_list_tx_scoped(self, cca_ctx):
        r = requests.get(f"{API}/transactions", headers=cca_ctx["headers"])
        assert r.status_code == 200
        for t in r.json():
            assert t.get("cost_center_id") in (cca_ctx["cc_scope"]["id"], None) or t["cost_center_id"] == cca_ctx["cc_scope"]["id"]

    def test_dashboard_scoped(self, cca_ctx):
        r = requests.get(f"{API}/dashboard/overview", headers=cca_ctx["headers"])
        assert r.status_code == 200
        body = r.json()
        cc_rows = body.get("cost_centers") or []
        # Only scoped cc should be present
        ids = [c.get("cost_center_id") or c.get("id") for c in cc_rows]
        assert all(i in (cca_ctx["cc_scope"]["id"], None) for i in ids), f"scope leak: {ids}"

    def test_create_tx_out_of_scope_forbidden(self, cca_ctx):
        r = requests.post(
            f"{API}/transactions",
            headers=cca_ctx["headers"],
            json={
                "date": "2026-01-21",
                "type": "expense",
                "amount": 5,
                "category_id": cca_ctx["cat"]["id"],
                "cost_center_id": cca_ctx["cc_other"]["id"],
                "payment_method": "card",
                "note": "TEST_it3_cca_out",
            },
        )
        assert r.status_code == 403, f"expected 403, got {r.status_code}: {r.text}"

    def test_patch_member_cc_ids(self, admin_headers, cca_ctx):
        # fetch the cca member
        mrows = requests.get(f"{API}/members", headers=admin_headers).json()
        cca = next(m for m in mrows if m.get("role") == "cost_center_admin" and m.get("email", "").startswith("cca_"))
        new_list = [cca_ctx["cc_scope"]["id"], cca_ctx["cc_other"]["id"]]
        p = requests.patch(
            f"{API}/members/{cca['id']}",
            headers=admin_headers,
            json={"cost_center_ids": new_list},
        )
        assert p.status_code == 200, p.text
        # verify
        mrows2 = requests.get(f"{API}/members", headers=admin_headers).json()
        cca2 = next(m for m in mrows2 if m["id"] == cca["id"])
        assert sorted(cca2.get("cost_center_ids") or []) == sorted(new_list)


# ---------- Invoice OCR (Gemini) ----------
class TestInvoiceOCR:
    def _make_invoice_png(self):
        try:
            from PIL import Image, ImageDraw
        except Exception:
            pytest.skip("Pillow not available")
        img = Image.new("RGB", (600, 400), "white")
        d = ImageDraw.Draw(img)
        d.text((20, 20), "VENDOR: Notion Labs Inc.", fill="black")
        d.text((20, 60), "DATE: 2026-01-18", fill="black")
        d.text((20, 100), "INVOICE #INV-42", fill="black")
        d.text((20, 180), "SaaS Subscription - Notion Team", fill="black")
        d.text((20, 260), "TOTAL DUE: $128.00", fill="black")
        d.text((20, 300), "Payment: Credit Card", fill="black")
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        return buf.getvalue()

    def test_free_plan_blocked(self, admin_headers):
        requests.post(f"{API}/billing/downgrade", headers=admin_headers)
        try:
            png = self._make_invoice_png()
            files = {"file": ("inv.png", png, "image/png")}
            r = requests.post(f"{API}/transactions/extract-from-invoice", headers=admin_headers, files=files)
            assert r.status_code == 402, f"expected 402, got {r.status_code}: {r.text}"
        finally:
            requests.post(f"{API}/billing/upgrade", headers=admin_headers)

    def test_pro_plan_extract_success(self, admin_headers):
        png = self._make_invoice_png()
        files = {"file": ("inv.png", png, "image/png")}
        r = requests.post(
            f"{API}/transactions/extract-from-invoice",
            headers=admin_headers,
            files=files,
            timeout=90,
        )
        assert r.status_code == 200, f"extract failed: {r.status_code} {r.text[:400]}"
        body = r.json()
        assert body.get("receipt_file_id"), "receipt should be stored"
        assert body.get("receipt_filename")
        ex = body.get("extracted") or {}
        # Just verify keys exist (values come from LLM, may vary)
        for k in ("type", "amount", "date", "vendor_name", "category_name", "payment_method", "confidence"):
            assert k in ex, f"missing extracted.{k}"
