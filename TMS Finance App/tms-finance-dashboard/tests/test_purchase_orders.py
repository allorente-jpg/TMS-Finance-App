"""Tests for Purchase Order routing + applicant resolution (employees + contractors)."""
import threading

import pytest


@pytest.fixture(autouse=True)
def _isolate_db(tmp_path, monkeypatch):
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


# ── _determinar_nivel ───────────────────────────────────────────────────────

def test_nivel_under_5000_auto_approves(api):
    assert api._determinar_nivel(4999.99, "employee") == ("auto", "aprobada")
    assert api._determinar_nivel(4999.99, "contractor") == ("auto", "aprobada")


def test_nivel_mid_range_employee_needs_supervisor(api):
    assert api._determinar_nivel(10000, "employee") == ("gerente", "pendiente_gerente")


def test_nivel_high_employee_needs_supervisor_then_director(api):
    nivel, estatus = api._determinar_nivel(30000, "employee")
    assert nivel == "director"
    assert estatus == "pendiente_gerente"  # supervisor step first, director after


def test_nivel_contractor_skips_supervisor(api):
    """Contractors have no supervisor hierarchy — route straight to Finance Director."""
    assert api._determinar_nivel(10000, "contractor") == ("director", "pendiente_director")
    assert api._determinar_nivel(30000, "contractor") == ("director", "pendiente_director")


# ── get_applicants ──────────────────────────────────────────────────────────

def test_get_applicants_filters_to_active_and_resolves_supervisor(api):
    from utils import config_manager
    # Supervisor employee (must exist BEFORE the reportee so supervisor lookup works)
    sup = {
        "id": "sup-1", "full_name": "Jane Boss", "email": "jane@tms.test",
        "department": "Finance", "status": "Active",
    }
    alice = {
        "id": "e-1", "full_name": "Alice Doe", "email": "alice@tms.test",
        "department": "Ops", "status": "Active", "supervisor": "sup-1",
    }
    bob_inactive = {
        "id": "e-2", "full_name": "Bob Old", "email": "bob@tms.test",
        "department": "Ops", "status": "Inactive",
    }
    config_manager.save_employees([sup, alice, bob_inactive])

    con_active = {"id": "c-1", "full_name": "Carla Consultant", "email": "carla@x.test", "status": "Active"}
    con_inactive = {"id": "c-2", "full_name": "Old Contractor", "status": "Inactive"}
    config_manager.save_contractors([con_active, con_inactive])

    apps = api.get_applicants()
    names = [(a["type"], a["name"]) for a in apps]

    # Bob and the inactive contractor are filtered out.
    assert ("employee", "Bob Old") not in names
    assert ("contractor", "Old Contractor") not in names

    # Active entries present
    assert ("employee", "Alice Doe") in names
    assert ("employee", "Jane Boss") in names
    assert ("contractor", "Carla Consultant") in names

    # Supervisor resolution: Alice's supervisor id → Jane's name + email
    alice_rec = next(a for a in apps if a["name"] == "Alice Doe")
    assert alice_rec["supervisor_name"] == "Jane Boss"
    assert alice_rec["supervisor_email"] == "jane@tms.test"
    assert alice_rec["email"] == "alice@tms.test"
    assert alice_rec["department"] == "Ops"

    # Contractor has no supervisor info
    carla = next(a for a in apps if a["name"] == "Carla Consultant")
    assert carla["supervisor_name"] == ""
    assert carla["supervisor_email"] == ""


def test_get_applicants_supervisor_fallback_to_raw_string(api):
    """If the `supervisor` field stores a plain name (not an id), return it verbatim."""
    from utils import config_manager
    emp = {
        "id": "e-1", "full_name": "Solo", "email": "solo@tms.test",
        "status": "Active", "supervisor": "External Manager (no id)",
    }
    config_manager.save_employees([emp])
    apps = api.get_applicants()
    solo = next(a for a in apps if a["name"] == "Solo")
    assert solo["supervisor_name"] == "External Manager (no id)"
    assert solo["supervisor_email"] == ""


def test_get_applicants_keys_are_unique(api):
    from utils import config_manager
    config_manager.save_employees([
        {"id": "e-1", "full_name": "Same Name", "status": "Active"},
    ])
    config_manager.save_contractors([
        {"id": "c-1", "full_name": "Same Name", "status": "Active"},
    ])
    apps = api.get_applicants()
    keys = [a["key"] for a in apps]
    assert len(keys) == len(set(keys)), "applicant keys must be unique"


# ── save_orden_compra / enviar_orden_compra with applicant_type ─────────────

def test_save_po_stores_applicant_and_approver_fields(api):
    from utils import db
    res = api.save_orden_compra({
        "solicitante_nombre": "Alice Doe",
        "solicitante_email":  "alice@tms.test",
        "area":               "Ops",
        "fecha_solicitud":    "2026-04-20",
        "applicant_id":       "e-1",
        "applicant_type":     "employee",
        "approver_name":      "Jane Boss",
        "approver_email":     "jane@tms.test",
        "proveedor_nombre":   "FedEx",
        "items_json":         '[{"descripcion":"Toner","cantidad":1,"precio_unitario":100,"subtotal":100}]',
        "subtotal":           100,
        "iva":                16,
        "total":              116,
    })
    assert res["success"] is True
    row = db.get_by_id("ordenes_compra", res["id"])
    assert row["applicant_id"] == "e-1"
    assert row["applicant_type"] == "employee"
    assert row["approver_name"] == "Jane Boss"
    assert row["approver_email"] == "jane@tms.test"
    assert row["numero"].startswith("OC-")


def test_submit_contractor_po_routes_direct_to_finance_director(api):
    # Create the PO (defaults to estatus='borrador')
    res = api.save_orden_compra({
        "solicitante_nombre": "Carla Consultant",
        "applicant_type":     "contractor",
        "fecha_solicitud":    "2026-04-20",
        "total":              12000,  # would normally go to supervisor first
        "items_json":         '[{"descripcion":"Consulting","cantidad":1,"precio_unitario":12000,"subtotal":12000}]',
    })
    oc_id = res["id"]
    submit = api.enviar_orden_compra(oc_id)
    assert submit["success"] is True
    assert submit["estatus"] == "pendiente_director", "contractors skip the supervisor step"
    assert submit["nivel"] == "director"


def test_submit_employee_po_still_uses_supervisor_step(api):
    res = api.save_orden_compra({
        "solicitante_nombre": "Alice Doe",
        "applicant_type":     "employee",
        "fecha_solicitud":    "2026-04-20",
        "total":              12000,
        "items_json":         '[{"descripcion":"Laptop","cantidad":1,"precio_unitario":12000,"subtotal":12000}]',
    })
    submit = api.enviar_orden_compra(res["id"])
    assert submit["estatus"] == "pendiente_gerente"
    assert submit["nivel"] == "gerente"


def test_save_po_ignores_unknown_frontend_fields(api):
    """Legacy/unused fields on the payload must not break the dynamic insert."""
    res = api.save_orden_compra({
        "solicitante_nombre": "Alice Doe",
        "applicant_type":     "employee",
        "fecha_solicitud":    "2026-04-20",
        "total":              100,
        "items_json":         "[]",
        "vendor_id":          "fake-vendor-id",
        "unexpected_junk":    "ignore-me",
    })
    assert res["success"] is True
