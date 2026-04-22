"""Finora iteration 2 — new features tests: uploads, CSV import, recurring, vendors, files."""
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


@pytest.fixture(scope="module")
def viewer_headers(admin_headers):
    email = f"viewer_{uuid.uuid4().hex[:6]}@finora-test.com"
    inv = requests.post(f"{API}/members", headers=admin_headers, json={
        "email": email, "full_name": "Viewer", "role": "viewer"
    })
    if inv.status_code != 200:
        pytest.skip(f"invite viewer failed: {inv.text}")
    body = inv.json()
    tk = requests.post(f"{API}/auth/login", json={"email": email, "password": body["temp_password"]}).json()["token"]
    return {"Authorization": f"Bearer {tk}"}


# Tiny PNG (1x1) bytes
PNG_BYTES = bytes.fromhex(
    "89504E470D0A1A0A0000000D49484452000000010000000108060000001F15C4"
    "890000000D49444154789C636060606000000005000119F6F35900000000494E"
    "44AE426082"
)


# ---------- File Upload module ----------
class TestUploads:
    def test_upload_png_success(self, admin_headers):
        files = {"file": ("test.png", PNG_BYTES, "image/png")}
        r = requests.post(f"{API}/uploads/receipt", headers=admin_headers, files=files)
        assert r.status_code == 200, r.text
        d = r.json()
        for k in ("id", "storage_path", "original_filename", "content_type", "size"):
            assert k in d, f"missing {k} in {d}"
        assert d["original_filename"] == "test.png"
        assert d["content_type"].startswith("image/")
        assert d["size"] > 0
        # store for download test
        pytest.shared_file_id = d["id"]
        pytest.shared_file_filename = d["original_filename"]

    def test_upload_rejects_unknown_ext(self, admin_headers):
        files = {"file": ("evil.exe", b"MZ\x90\x00", "application/octet-stream")}
        r = requests.post(f"{API}/uploads/receipt", headers=admin_headers, files=files)
        assert r.status_code == 400, r.text

    def test_upload_pdf_success(self, admin_headers):
        pdf = b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n%%EOF\n"
        files = {"file": ("doc.pdf", pdf, "application/pdf")}
        r = requests.post(f"{API}/uploads/receipt", headers=admin_headers, files=files)
        assert r.status_code == 200, r.text
        assert r.json()["content_type"] == "application/pdf"

    def test_upload_requires_auth(self):
        files = {"file": ("test.png", PNG_BYTES, "image/png")}
        r = requests.post(f"{API}/uploads/receipt", files=files)
        assert r.status_code in (401, 403)


# ---------- File Download (header + query auth) ----------
class TestFileDownload:
    def test_download_with_header(self, admin_headers):
        fid = getattr(pytest, "shared_file_id", None)
        if not fid:
            pytest.skip("no uploaded file id")
        r = requests.get(f"{API}/files/{fid}", headers=admin_headers)
        assert r.status_code == 200, r.text
        assert r.headers.get("content-type", "").startswith("image/")
        assert r.content == PNG_BYTES

    def test_download_with_query_auth(self, admin_token):
        fid = getattr(pytest, "shared_file_id", None)
        if not fid:
            pytest.skip("no uploaded file id")
        r = requests.get(f"{API}/files/{fid}", params={"auth": admin_token})
        assert r.status_code == 200, r.text
        assert r.content == PNG_BYTES

    def test_download_no_auth(self):
        fid = getattr(pytest, "shared_file_id", None)
        if not fid:
            pytest.skip("no uploaded file id")
        r = requests.get(f"{API}/files/{fid}")
        assert r.status_code == 401


# ---------- Transaction with receipt + recurring ----------
class TestTransactionFeatures:
    def test_create_with_receipt(self, admin_headers):
        # upload fresh file
        files = {"file": ("rec.png", PNG_BYTES, "image/png")}
        up = requests.post(f"{API}/uploads/receipt", headers=admin_headers, files=files).json()
        cats = requests.get(f"{API}/categories", headers=admin_headers).json()
        cat = next(c for c in cats if c["type"] == "expense" and c["status"] == "approved")
        ccs = requests.get(f"{API}/cost-centers", headers=admin_headers).json()
        payload = {
            "type": "expense", "amount": 42.0, "date": "2026-01-10",
            "category_id": cat["id"], "cost_center_id": ccs[0]["id"],
            "receipt_file_id": up["id"], "note": "TEST_receipt_tx"
        }
        r = requests.post(f"{API}/transactions", headers=admin_headers, json=payload)
        assert r.status_code == 200, r.text
        tx = r.json()
        assert tx["receipt_file_id"] == up["id"]
        assert tx["receipt_filename"] == "rec.png"
        pytest.shared_tx_id = tx["id"]
        pytest.shared_tx_file_id = up["id"]

    def test_create_recurring(self, admin_headers):
        cats = requests.get(f"{API}/categories", headers=admin_headers).json()
        cat = next(c for c in cats if c["type"] == "expense" and c["status"] == "approved")
        payload = {
            "type": "expense", "amount": 50, "date": "2026-01-05",
            "category_id": cat["id"], "recurring": True,
            "recurring_interval": "monthly", "recurring_end_date": "2026-12-31",
            "note": "TEST_recurring"
        }
        r = requests.post(f"{API}/transactions", headers=admin_headers, json=payload)
        assert r.status_code == 200, r.text
        tx = r.json()
        assert tx["recurring"] is True
        assert tx["recurring_interval"] == "monthly"
        assert tx["recurring_end_date"] == "2026-12-31"

    def test_delete_file_detaches_from_tx(self, admin_headers):
        tx_id = getattr(pytest, "shared_tx_id", None)
        fid = getattr(pytest, "shared_tx_file_id", None)
        if not (tx_id and fid):
            pytest.skip("no shared tx/file ids")
        d = requests.delete(f"{API}/files/{fid}", headers=admin_headers)
        assert d.status_code == 200, d.text
        # Confirm download now 404
        g = requests.get(f"{API}/files/{fid}", headers=admin_headers)
        assert g.status_code == 404
        # Confirm tx receipt fields cleared
        txs = requests.get(f"{API}/transactions", headers=admin_headers, params={"limit": 1000}).json()
        target = next((t for t in txs if t["id"] == tx_id), None)
        assert target is not None
        assert target["receipt_file_id"] is None
        assert target["receipt_filename"] is None


# ---------- CSV Import ----------
CSV_DATA = """date,type,amount,category,cost_center,vendor,payment_method,note
2026-01-12,expense,150.00,Software,Engineering,Notion,card,TEST_csv_a
2026-01-13,income,2500.00,Consulting,Sales,,bank_transfer,TEST_csv_b
not-a-date,expense,10,Software,Engineering,,card,bad row
2026-01-14,foobar,99,Software,,,card,bad type row
2026-01-15,expense,77.5,UnknownCat,UnknownCC,UnknownVendor,card,TEST_csv_unknowns
"""


class TestCSVImport:
    def test_admin_import(self, admin_headers):
        files = {"file": ("import.csv", CSV_DATA.encode("utf-8"), "text/csv")}
        r = requests.post(f"{API}/transactions/import-csv", headers=admin_headers, files=files)
        assert r.status_code == 200, r.text
        d = r.json()
        assert "inserted" in d and "skipped" in d and "errors" in d
        assert d["inserted"] == 3, f"expected 3 inserted, got {d}"
        assert d["skipped"] == 2, f"expected 2 skipped, got {d}"
        assert isinstance(d["errors"], list) and len(d["errors"]) == 2

    def test_unknown_names_leave_null(self, admin_headers):
        # find the imported "TEST_csv_unknowns" tx
        txs = requests.get(f"{API}/transactions", headers=admin_headers, params={"limit": 1000}).json()
        match = next((t for t in txs if (t.get("note") or "") == "TEST_csv_unknowns"), None)
        assert match is not None, "TEST_csv_unknowns row not inserted"
        assert match["category_id"] is None
        assert match["cost_center_id"] is None
        assert match["vendor_id"] is None

    def test_viewer_csv_import_skips_all(self, viewer_headers):
        files = {"file": ("import.csv", CSV_DATA.encode("utf-8"), "text/csv")}
        r = requests.post(f"{API}/transactions/import-csv", headers=viewer_headers, files=files)
        assert r.status_code == 200, r.text
        d = r.json()
        # viewer cannot create — every valid row should be skipped
        assert d["inserted"] == 0
        assert d["skipped"] >= 3


# ---------- Vendors RBAC ----------
class TestVendorsRBAC:
    def test_admin_create_delete(self, admin_headers):
        name = f"TEST_vendor_{uuid.uuid4().hex[:5]}"
        c = requests.post(f"{API}/vendors", headers=admin_headers,
                          json={"name": name, "type": "saas", "contact": "x@y.com"})
        assert c.status_code == 200
        vid = c.json()["id"]
        d = requests.delete(f"{API}/vendors/{vid}", headers=admin_headers)
        assert d.status_code == 200

    def test_viewer_cannot_create(self, viewer_headers):
        r = requests.post(f"{API}/vendors", headers=viewer_headers,
                          json={"name": "TEST_no", "type": "saas"})
        assert r.status_code == 403
