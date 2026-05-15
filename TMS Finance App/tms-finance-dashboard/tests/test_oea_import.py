"""Tests for the OEA per-category procedure bulk importer."""
import threading
from pathlib import Path

import pytest


COMPLIANCE_DIR = Path(
    "/Users/alejandrollorente/Desktop/TMS Finance App/Compliance"
)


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
def api(tmp_path, monkeypatch):
    monkeypatch.setenv("HOME", str(tmp_path))
    from api.data_api import API as DataAPI
    return DataAPI()


def test_oea_import_seeds_categories_when_missing(api, tmp_path):
    """First run should backfill the default procedure list for every category."""
    fake = tmp_path / "Compliance"
    fake.mkdir()  # empty — no files, but call should still seed defaults

    res = api.bulk_import_oea_procedures(source_dir=str(fake))
    assert res["success"] is True
    assert res["files_attached"] == 0

    from utils import config_manager
    data = config_manager.load_compliance()
    categories = data["categories"]
    # Every OEA category must have at least one procedure after seeding.
    for cat_id in [
        "security_policy", "physical_security", "access_controls",
        "personnel_security", "business_partners", "cargo_security",
        "conveyance_security", "information_security", "training",
        "incident_management", "documentation", "audits",
    ]:
        assert cat_id in categories
        assert len(categories[cat_id]["procedures"]) > 0


def test_oea_import_attaches_seal_management_spanish(api, tmp_path):
    fake = tmp_path / "Compliance"
    seal_dir = fake / "Auditoria/7.1 INTEGRIDAD DE LA CARGA Y USO DE SELLOS"
    seal_dir.mkdir(parents=True)
    (seal_dir / "PR-QHEC-SEG-06 Control de Sellos.docx").write_bytes(b"doc")

    res = api.bulk_import_oea_procedures(source_dir=str(fake))
    assert res["success"] is True
    assert "cargo_security" in res["categories_filled"]

    from utils import config_manager
    procs = config_manager.load_compliance()["categories"]["cargo_security"]["procedures"]
    seal_proc = next(p for p in procs if p["name"] == "Seal Management")
    assert seal_proc["doc_es"]["name"] == "PR-QHEC-SEG-06 Control de Sellos.docx"
    assert Path(seal_proc["doc_es"]["path"]).exists()
    assert seal_proc["status"] == "compliant"
    assert seal_proc["responsible"] == "QHE Compliance Team"
    assert seal_proc["last_review"] and seal_proc["next_review"]
    assert "Control de Sellos" in seal_proc["evidence"]


def test_oea_import_attaches_gps_tracking_both_languages(api, tmp_path):
    fake = tmp_path / "Compliance"
    gps_dir = fake / "Global Freight Security-GPS Requirements"
    gps_dir.mkdir(parents=True)
    (gps_dir / "TMS - GPS Integration for Carriers.pdf").write_bytes(b"en")
    (gps_dir / "TMS - GPS Integración para transportistas.pdf").write_bytes(b"es")

    res = api.bulk_import_oea_procedures(source_dir=str(fake))
    from utils import config_manager
    procs = config_manager.load_compliance()["categories"]["conveyance_security"]["procedures"]
    gps = next(p for p in procs if p["name"] == "GPS Tracking")
    assert gps["doc_en"]["name"] == "TMS - GPS Integration for Carriers.pdf"
    assert gps["doc_es"]["name"] == "TMS - GPS Integración para transportistas.pdf"


def test_oea_import_respects_existing_user_edits(api, tmp_path):
    from utils import config_manager
    # Seed Seal Management procedure with a human-written note.
    config_manager.save_compliance({
        "categories": {
            "cargo_security": {
                "procedures": [
                    {
                        "name": "Seal Management",
                        "description": "...",
                        "required": True,
                        "status": "in_progress",
                        "responsible": "Jane Real",
                        "last_review": "2026-01-01",
                        "next_review": "2027-01-01",
                        "evidence": "Manual evidence.",
                        "notes": "User-written notes.",
                    }
                ]
            }
        }
    })

    fake = tmp_path / "Compliance"
    (fake / "Seals").mkdir(parents=True)
    (fake / "Seals" / "PR-QHEC-SEG-06 Control de Sellos.docx").write_bytes(b"x")
    api.bulk_import_oea_procedures(source_dir=str(fake))

    procs = config_manager.load_compliance()["categories"]["cargo_security"]["procedures"]
    seal = next(p for p in procs if p["name"] == "Seal Management")
    # Human edits preserved.
    assert seal["responsible"] == "Jane Real"
    assert seal["last_review"] == "2026-01-01"
    assert seal["notes"] == "User-written notes."
    # Evidence appended, not replaced.
    assert "Manual evidence." in seal["evidence"]
    assert "Control de Sellos" in seal["evidence"]
    # Document pointer populated.
    assert seal["doc_es"]["name"] == "PR-QHEC-SEG-06 Control de Sellos.docx"
    # Status stays at 'in_progress' because it wasn't 'non_compliant'.
    assert seal["status"] == "in_progress"


def test_oea_import_missing_source_returns_error(api, tmp_path):
    res = api.bulk_import_oea_procedures(source_dir=str(tmp_path / "nope"))
    assert res["success"] is False
    assert "not found" in res["error"].lower()


@pytest.mark.skipif(not COMPLIANCE_DIR.exists(), reason="Real Compliance folder not present")
def test_real_compliance_folder_fills_multiple_categories(api):
    res = api.bulk_import_oea_procedures(source_dir=str(COMPLIANCE_DIR))
    assert res["success"] is True
    # We expect several categories to receive at least one document.
    assert res["files_attached"] >= 10
    assert len(res["categories_filled"]) >= 5
    for cat in ("cargo_security", "conveyance_security", "business_partners"):
        assert cat in res["categories_filled"], f"expected {cat} to be filled"
