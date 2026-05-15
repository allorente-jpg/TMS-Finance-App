"""Tests for the C-TPAT procedure bulk importer."""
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
    """Return an API instance with HOME redirected so copies land in tmp_path."""
    monkeypatch.setenv("HOME", str(tmp_path))
    # Path.home() reads HOME on POSIX, so this reroutes ~/.tms-finance cleanly.
    from api.data_api import API as DataAPI
    return DataAPI()


# ── Unit-level helpers (no filesystem dependencies) ─────────────────────────

def test_language_detection_spanish_from_accents(api):
    assert api._detect_ctpat_language("Inspección de los Medios de Transporte.docx") == "es"
    assert api._detect_ctpat_language("Política de Seguridad.docx") == "es"


def test_language_detection_spanish_from_keywords(api):
    assert api._detect_ctpat_language("Procedimiento de Monitoreo en Ruta Terrestre.docx") == "es"
    assert api._detect_ctpat_language("Cuestionario de Seguridad Socio Comercial.xlsx") == "es"


def test_language_detection_english(api):
    assert api._detect_ctpat_language("TMS Security Statement2.pdf") == "en"
    assert api._detect_ctpat_language("Warehouse Security Policy and Procedures Manual.pdf") == "en"
    assert api._detect_ctpat_language("TMS - GPS Integration for Carriers.pdf") == "en"


def test_score_file_conveyance_inspection(api):
    p = Path("Auditoria Interna Seguridad/7.2 INSPECCION DE LOS MEDIOS DE TRANSPORTE/"
             "FO-QHEC-SEG-07 Inspección de los Medios de Transporte - ENTRADA Y SALIDA.docx")
    ref, score = api._score_ctpat_file(p)
    assert ref == "4.1"
    assert score >= 8


def test_score_file_seal_control(api):
    p = Path("Auditoria Interna Seguridad/7.1 INTEGRIDAD DE LA CARGA Y USO DE SELLOS/"
             "PR-QHEC-SEG-06 Control de Sellos.docx")
    ref, score = api._score_ctpat_file(p)
    assert ref == "5.3"


def test_score_file_cargo_tracking(api):
    p = Path("Auditoria Interna Seguridad/5.4 PROCEDIMIENTO DE SEGUIMIENTO DE LA MERCANCIA/"
             "PR-QHEC-SEG-18 Procedimiento de Monitoreo en Ruta Terreste.docx")
    ref, score = api._score_ctpat_file(p)
    assert ref == "4.2"


def test_score_file_threat_recognition(api):
    p = Path("Auditoria Interna Seguridad/11.1 REPORTE DE ANOMALÍAS Y-O ACTIVIDADES SOSPECHOSAS/"
             "PR-QHEC-SEG-01 Incidencias en Ruta Terrestre de Importación.docx")
    ref, score = api._score_ctpat_file(p)
    assert ref == "11.1"


def test_score_file_gps_english(api):
    p = Path("Global Freight Security-GPS Requirements/TMS - GPS Integration for Carriers.pdf")
    ref, score = api._score_ctpat_file(p)
    assert ref == "4.2"


def test_score_file_no_match(api):
    p = Path("BOLS 2/260101179.pdf")
    ref, score = api._score_ctpat_file(p)
    # BOL numbers have no meaningful content and no keyword matches.
    assert ref is None and score == 0


# ── Synthetic-folder end-to-end ─────────────────────────────────────────────

def test_bulk_import_end_to_end_synthetic(api, tmp_path):
    """Build a tiny Compliance-like tree and verify attachments land correctly."""
    fake = tmp_path / "Compliance"
    (fake / "SECURITY TMS").mkdir(parents=True)
    (fake / "SECURITY TMS" / "TMS Security Statement2.pdf").write_bytes(b"pdf")

    seal_dir = fake / "Auditoria Interna Seguridad" / "7.1 INTEGRIDAD DE LA CARGA Y USO DE SELLOS"
    seal_dir.mkdir(parents=True)
    (seal_dir / "PR-QHEC-SEG-06 Control de Sellos.docx").write_bytes(b"docx")

    gps_en = fake / "Global Freight Security-GPS Requirements"
    gps_en.mkdir(parents=True)
    (gps_en / "TMS - GPS Integration for Carriers.pdf").write_bytes(b"en")
    (gps_en / "TMS - GPS Integración para transportistas.pdf").write_bytes(b"es")

    bol_dir = fake / "Control Center Lani" / "BOLS 2"
    bol_dir.mkdir(parents=True)
    (bol_dir / "260101179.pdf").write_bytes(b"bol")  # must be ignored

    res = api.bulk_import_ctpat_procedures(source_dir=str(fake))
    assert res["success"] is True
    assert res["files_attached"] >= 3  # security statement + seals + GPS pair
    assert "5.3" in res["refs_filled"]
    assert "4.2" in res["refs_filled"]
    assert "1.3" in res["refs_filled"]

    from utils import config_manager
    data = config_manager.load_compliance()
    msc = data["msc"]

    seals = msc["5.3"]
    assert seals["doc_es"]["name"] == "PR-QHEC-SEG-06 Control de Sellos.docx"
    assert Path(seals["doc_es"]["path"]).exists()
    assert seals["status"] == "compliant"
    assert seals["responsible"] == "QHE Compliance Team"
    assert seals["last_review"] and seals["next_review"]
    assert "Control de Sellos" in seals["evidence"]

    gps = msc["4.2"]
    assert gps["doc_en"]["name"] == "TMS - GPS Integration for Carriers.pdf"
    assert gps["doc_es"]["name"] == "TMS - GPS Integración para transportistas.pdf"

    stmt = msc["1.3"]
    assert stmt["doc_en"]["name"] == "TMS Security Statement2.pdf"


def test_bulk_import_missing_source_returns_error(api, tmp_path):
    res = api.bulk_import_ctpat_procedures(source_dir=str(tmp_path / "nope"))
    assert res["success"] is False
    assert "not found" in res["error"].lower()


def test_bulk_import_preserves_user_notes(api, tmp_path):
    from utils import config_manager
    # Seed the compliance data with a human-written note on ref 5.3
    config_manager.save_compliance({
        "msc": {
            "5.3": {
                "responsible": "Jane Real",
                "compliance_notes": "Hand-written notes from the auditor.",
                "evidence": "Manual evidence entry.",
            }
        }
    })

    fake = tmp_path / "Compliance"
    seal_dir = fake / "7.1 INTEGRIDAD DE LA CARGA Y USO DE SELLOS"
    seal_dir.mkdir(parents=True)
    (seal_dir / "PR-QHEC-SEG-06 Control de Sellos.docx").write_bytes(b"x")
    api.bulk_import_ctpat_procedures(source_dir=str(fake))

    data = config_manager.load_compliance()
    entry = data["msc"]["5.3"]
    # User-authored fields are preserved.
    assert entry["responsible"] == "Jane Real"
    assert entry["compliance_notes"] == "Hand-written notes from the auditor."
    # Evidence is appended with the import path rather than overwritten.
    assert "Manual evidence entry." in entry["evidence"]
    assert "Control de Sellos" in entry["evidence"]
    # And the document pointer lands in doc_es.
    assert entry["doc_es"]["name"] == "PR-QHEC-SEG-06 Control de Sellos.docx"


# ── Sanity smoke over the real Compliance folder (skipped if absent) ────────

@pytest.mark.skipif(not COMPLIANCE_DIR.exists(), reason="Real Compliance folder not present")
def test_real_compliance_folder_produces_reasonable_matches(api):
    res = api.bulk_import_ctpat_procedures(source_dir=str(COMPLIANCE_DIR))
    assert res["success"] is True
    # We expect the real library to fill a broad set of C-TPAT refs.
    assert res["files_attached"] >= 10
    assert len(res["refs_filled"]) >= 6
    # Specific refs we can be confident about based on folder content.
    for ref in ("4.1", "4.2", "5.3", "11.1"):
        assert ref in res["refs_filled"], f"expected ref {ref} to be filled"
