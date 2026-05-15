"""Tests for vendor-master API methods + Accounts-Payable CSV import."""
import threading
from pathlib import Path
from unittest.mock import patch

import pytest


@pytest.fixture(autouse=True)
def _isolate_db(tmp_path, monkeypatch):
    """Use an in-memory DB for each test, patching db module globals."""
    from utils import db as db_mod

    test_db = tmp_path / "test.db"
    monkeypatch.setattr(db_mod, "DB_PATH", test_db)
    monkeypatch.setattr(db_mod, "_BASE", tmp_path)
    monkeypatch.setattr(db_mod, "LOG_DIR", tmp_path / "logs")
    monkeypatch.setattr(db_mod, "BACKUP_DIR", tmp_path / "backups")
    monkeypatch.setattr(db_mod, "_initialized", False)
    db_mod._local = threading.local()
    db_mod.init_db()


@pytest.fixture
def api():
    from api.data_api import API as DataAPI
    return DataAPI()


# ── save_vendor / get_vendors / delete_vendor ──────────────────────────────

def test_save_vendor_inserts_with_id_and_timestamps(api):
    res = api.save_vendor({"name": "Acme Co", "email": "pay@acme.test"})
    assert res["success"] is True
    vid = res["id"]

    v = api.get_vendor(vid)
    assert v is not None
    assert v["name"] == "Acme Co"
    assert v["email"] == "pay@acme.test"
    assert v["status"] == "active"
    assert v["currency"] == "USD"
    assert v["source"] == "manual"
    assert v["created_at"] and v["updated_at"]
    assert v["docs"] == []


def test_save_vendor_rejects_blank_name(api):
    res = api.save_vendor({"name": "   "})
    assert res["success"] is False
    assert "name" in res["error"].lower()


def test_save_vendor_rejects_duplicate_name_case_insensitively(api):
    api.save_vendor({"name": "FedEx"})
    res = api.save_vendor({"name": "fedex"})
    assert res["success"] is False
    assert "already exists" in res["error"].lower()


def test_save_vendor_update_preserves_id_and_updates_fields(api):
    res = api.save_vendor({"name": "Vendor A", "email": "old@x.test"})
    vid = res["id"]
    api.save_vendor({"id": vid, "name": "Vendor A", "email": "new@x.test", "payment_terms": "Net 30"})
    v = api.get_vendor(vid)
    assert v["email"] == "new@x.test"
    assert v["payment_terms"] == "Net 30"


def test_save_vendor_strips_unknown_columns(api):
    """Extra keys from the frontend must not reach SQLite as unknown columns."""
    res = api.save_vendor({"name": "Safe Vendor", "bogus_field": "x", "proveedor_nombre": "ignored"})
    assert res["success"] is True


def test_get_vendors_orders_active_first_then_alpha(api):
    api.save_vendor({"name": "Zeta", "status": "inactive"})
    api.save_vendor({"name": "Charlie"})
    api.save_vendor({"name": "Alpha"})
    rows = api.get_vendors()
    names = [r["name"] for r in rows]
    # Active first (Alpha, Charlie) then inactive (Zeta), each alpha-sorted.
    assert names == ["Alpha", "Charlie", "Zeta"]


def test_delete_vendor_removes_row(api):
    res = api.save_vendor({"name": "To Delete"})
    vid = res["id"]
    api.delete_vendor(vid)
    assert api.get_vendor(vid) is None


# ── upload_vendor_doc / delete_vendor_doc ───────────────────────────────────

def test_upload_vendor_doc_copies_file_and_records_meta(api, tmp_path, monkeypatch):
    res = api.save_vendor({"name": "Doc Vendor"})
    vid = res["id"]

    src = tmp_path / "w9.pdf"
    src.write_bytes(b"fake pdf content")

    # Mock the file picker to return our fixture file.
    monkeypatch.setattr(api, "open_file_dialog", lambda: [str(src)])

    res = api.upload_vendor_doc(vid)
    assert res["success"] is True
    assert res["doc"]["name"] == "w9.pdf"
    assert Path(res["doc"]["path"]).exists()

    v = api.get_vendor(vid)
    assert len(v["docs"]) == 1
    assert v["docs"][0]["name"] == "w9.pdf"


def test_upload_vendor_doc_cancelled(api, monkeypatch):
    res = api.save_vendor({"name": "Cancel Vendor"})
    vid = res["id"]
    monkeypatch.setattr(api, "open_file_dialog", lambda: [])
    res = api.upload_vendor_doc(vid)
    assert res["success"] is False
    assert res.get("cancelled") is True


def test_upload_vendor_doc_renames_on_collision(api, tmp_path, monkeypatch):
    res = api.save_vendor({"name": "Collision Vendor"})
    vid = res["id"]
    src = tmp_path / "contract.pdf"
    src.write_bytes(b"v1")
    monkeypatch.setattr(api, "open_file_dialog", lambda: [str(src)])
    api.upload_vendor_doc(vid)
    # Same filename again — should get a timestamped suffix.
    src.write_bytes(b"v2")
    res2 = api.upload_vendor_doc(vid)
    assert res2["doc"]["name"] != "contract.pdf"
    assert res2["doc"]["name"].startswith("contract_") and res2["doc"]["name"].endswith(".pdf")

    v = api.get_vendor(vid)
    assert len(v["docs"]) == 2


def test_delete_vendor_doc_removes_entry_and_file(api, tmp_path, monkeypatch):
    res = api.save_vendor({"name": "Del Doc Vendor"})
    vid = res["id"]
    src = tmp_path / "csf.pdf"
    src.write_bytes(b"x")
    monkeypatch.setattr(api, "open_file_dialog", lambda: [str(src)])
    up = api.upload_vendor_doc(vid)
    doc_path = Path(up["doc"]["path"])
    assert doc_path.exists()

    res = api.delete_vendor_doc(vid, "csf.pdf")
    assert res["success"] is True
    assert not doc_path.exists()
    v = api.get_vendor(vid)
    assert v["docs"] == []


# ── import_vendors_from_ap_csv ──────────────────────────────────────────────

def _ap_csv(path: Path) -> None:
    path.write_text(
        "TxnId,Type,Date,Num,Name,Memo,Account,Class,Clr,Debit/Credit\n"
        '1,Bill,1/1/25,A,"R-Landstar Ranger, INC.",,Accounts Payable,,NotCleared,-4800\n'
        "1,Bill,1/1/25,A,1DD C -  DELL 1DD,,US Line Haul,RETAIL-DELL,NotCleared,4800\n"
        "2,Bill,1/2/25,B,FedEx,,Accounts Payable,,NotCleared,-100\n"
        "3,Bill,1/3/25,C,FedEx,,Accounts Payable,,NotCleared,-50\n"
        "4,Bill,1/4/25,D,,,Accounts Payable,,NotCleared,-10\n"
        "5,Bill,1/5/25,E,Other Co,,Office Supplies,,NotCleared,-25\n",
        encoding="utf-8",
    )


def test_import_from_ap_csv_inserts_distinct_ap_names(api, tmp_path):
    csv = tmp_path / "2025.csv"
    _ap_csv(csv)

    res = api.import_vendors_from_ap_csv(csv_path=str(csv))
    assert res["success"] is True
    # "R-Landstar Ranger, INC." + "FedEx" — blank Name skipped, non-AP "Other Co" skipped.
    assert res["inserted"] == 2
    assert res["skipped_existing"] == 0

    names = sorted(v["name"] for v in api.get_vendors())
    assert names == ["FedEx", "R-Landstar Ranger, INC."]
    for v in api.get_vendors():
        assert v["source"] == "ap_import"


def test_import_from_ap_csv_is_idempotent(api, tmp_path):
    csv = tmp_path / "2025.csv"
    _ap_csv(csv)
    api.import_vendors_from_ap_csv(csv_path=str(csv))
    res2 = api.import_vendors_from_ap_csv(csv_path=str(csv))
    assert res2["inserted"] == 0
    assert res2["skipped_existing"] == 2


def test_import_from_ap_csv_missing_file(api, tmp_path):
    res = api.import_vendors_from_ap_csv(csv_path=str(tmp_path / "nope.csv"))
    assert res["success"] is False
    assert "not found" in res["error"].lower()


def test_import_preserves_existing_manual_vendor(api, tmp_path):
    """Manually-created vendors with a matching name must not be overwritten."""
    api.save_vendor({"name": "FedEx", "email": "manual@fedex.test", "payment_terms": "Net 15"})
    csv = tmp_path / "2025.csv"
    _ap_csv(csv)
    api.import_vendors_from_ap_csv(csv_path=str(csv))
    v = next(v for v in api.get_vendors() if v["name"] == "FedEx")
    assert v["email"] == "manual@fedex.test"
    assert v["payment_terms"] == "Net 15"
    assert v["source"] == "manual"
