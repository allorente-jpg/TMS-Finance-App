"""
populate_mex_expedientes.py
Scans Expedientes 6, matches each employee folder to a QHEMEX employee,
classifies every file to a LFT document req_id, copies files into
~/.tms-finance/employee_docs/{emp_id}/{req_id}/, and writes mex_docs
metadata into the SQLite database via utils.db.

Run from the tms-finance-dashboard directory:
    python3 populate_mex_expedientes.py
"""
from __future__ import annotations
import sys, shutil, unicodedata, re
from datetime import datetime
from pathlib import Path

# Allow running from tms-finance-dashboard directly
sys.path.insert(0, str(Path(__file__).resolve().parent))
from utils import db  # noqa: E402

# ── Paths ─────────────────────────────────────────────────────────────────────
EXPEDIENTES_DIR = (
    Path(__file__).resolve().parent.parent
    / "Payroll" / "Expendientes 6"
)
DOCS_BASE = Path.home() / ".tms-finance" / "employee_docs"

# ── Employee folder → QHEMEX employee ID ──────────────────────────────────────
# Keys are normalised (ascii-folded, lower-cased, leading digits stripped)
FOLDER_TO_EMP_ID: dict[str, str] = {
    "pirsch aguila eder alexis":          "6e16ded7-7167-4b2f-bb6a-6b0f0a96d5f7",
    "arellano hernandez tania lorena":    "b9e5cb86-046b-4601-8cc7-8bf4722da8a9",
    "montiel cruz jose roberto":          "89b7d35c-1348-4726-b8a6-633651917ecc",
    "gonzalez lagunas jesus josue":       "9e60ab50-ccd0-46c1-a10f-221babae80f5",
    "barrera morales claudia":            "5af351c7-fd31-429f-802f-e0de86b14f56",
    "vergara atrian danae":               "fcaf667e-a26b-4dac-bb58-a0546deed7a9",
    "gavino ramirez jacqueline yameli":   "448971a8-5981-40df-8158-5b2af53010bd",
    # Encoding-garbled variants of Gaviño (after _norm strips non-ASCII):
    "gavi ramirez jacqueline yameli":     "448971a8-5981-40df-8158-5b2af53010bd",
    "gavio ramirez jacqueline yameli":    "448971a8-5981-40df-8158-5b2af53010bd",
    "benoit rosas lani lisette":          "269cde53-48c6-48a4-b3dc-2a0e21612062",
    "hernandez mercado rafael":           "4447eee1-fbbf-431d-80d6-50b73bad7b4c",
    "garcia marin julian":                "196092ef-ea97-4686-9c4b-5eb5ca4cbf9f",
    "robles centell mitzi lorena":        "b268d8ed-5145-4346-9ebf-0e41b5dad0c6",
    "diaz navarro christian":             "04ed5f1b-b3a0-4764-b53a-427cbd58cec7",
    "pirsch maciel yhair":                "f67709f6-31fc-4802-b9c6-ebb3e37393d7",
    "fabian hoyos":                       "add27d61-5648-4345-bc13-d2d3cd75f5d7",
    "hoyos perez fabian":                 "add27d61-5648-4345-bc13-d2d3cd75f5d7",
    "cardenas rodriguez ruben":           "a054078c-489a-4dc4-9a87-bffafc2f1fc7",
}

# ── File classification rules ─────────────────────────────────────────────────
# Each rule: (list-of-keywords, req_id)
# First matching rule wins. Keywords are matched against the lower-cased filename.
# All keywords in a rule must appear in the filename.
RULES: list[tuple[list[str], str]] = [
    # Contrato de Trabajo
    (["contrato individual"],          "contrato_trabajo"),
    (["contrato"],                     "contrato_trabajo"),
    (["mxga", "dhr"],                  "contrato_trabajo"),   # MXGA y DHR contract

    # Alta IMSS
    (["conf. alta"],                   "alta_imss"),
    (["conf.", "alta"],                "alta_imss"),
    (["alta ante el imss"],            "alta_imss"),
    (["alta imss"],                    "alta_imss"),
    (["idse_"],                        "alta_imss"),
    (["confirmaci", "alta"],           "alta_imss"),

    # Acta de Nacimiento
    (["acta", "nacimiento"],           "acta_nacimiento"),
    (["acta n."],                      "acta_nacimiento"),
    # Combined file "Acta N. 3 Comp dom 4 NSS 5 IFE.pdf"
    (["acta n"],                       "acta_nacimiento"),

    # Identificación Oficial
    (["identificaci"],                 "id_oficial"),          # Identificación/Identificacion
    (["cedula"],                       "id_oficial"),

    # Comprobante de Domicilio
    (["comprobante", "domicilio"],     "comprobante_domicilio"),
    (["comprobante domicilio"],        "comprobante_domicilio"),
    (["dom. actual"],                  "comprobante_domicilio"),

    # CURP
    (["curp"],                         "curp"),

    # NSS
    (["seguridad social"],             "nss"),
    (["nss"],                          "nss"),

    # Constancia de Situación Fiscal (SAT)
    (["constancia fiscal"],            "csf_sat"),
    (["constancia", "situaci", "fiscal"], "csf_sat"),
    (["constancia de situaci"],        "csf_sat"),
    (["constancia fiscal"],            "csf_sat"),
    (["qlm"],                          "csf_sat"),              # RFC / fiscal

    # Comprobante de Estudios
    (["comprobante", "estudio"],       "comprobante_estudios"),
    (["constancia", "estudio"],        "comprobante_estudios"),
    (["constancias", "estudio"],       "comprobante_estudios"),
    (["diploma"],                      "comprobante_estudios"),
    (["cedula professional"],          "comprobante_estudios"),
    (["titulo"],                       "comprobante_estudios"),
    (["grado m"],                      "comprobante_estudios"),  # grado máximo
    (["calificaciones"],               "comprobante_estudios"),

    # Referencias (CV + recommendation letters)
    (["curriculum"],                   "referencias"),
    (["curr"],                         "referencias"),          # Currículum
    (["cv "],                          "referencias"),          # "CV Christian.pdf"
    ([".-cv."],                        "referencias"),          # "1a.-CV.pdf"
    (["carta", "recomendaci"],         "referencias"),
    (["carta", "recomendation"],       "referencias"),
    (["carta", "recommendation"],      "referencias"),
    (["recomendaci"],                  "referencias"),
    (["recomendation"],                "referencias"),
    (["recommendation"],               "referencias"),
    (["referencia"],                   "referencias"),

    # Oferta de Trabajo
    (["job offer"],                    "oferta_trabajo"),
    (["aplicaci"],                     "oferta_trabajo"),       # Aplicación de empleo
    (["aplicacion"],                   "oferta_trabajo"),

    # Cuenta Bancaria
    (["estado de cuenta"],             "cuenta_bancaria"),
    (["caratula", "cuenta"],           "cuenta_bancaria"),
    (["datos bancarios"],              "cuenta_bancaria"),

    # Fotografías
    (["foto"],                         "fotografias"),
    (["jacqueline."],                  "fotografias"),
    (["claudia barrera."],             "fotografias"),
    (["danae."],                       "fotografias"),
    (["mitzi."],                       "fotografias"),
    (["josue."],                       "fotografias"),
    (["tania."],                       "fotografias"),
    (["lani."],                        "fotografias"),
    (["fabian hoyos profile"],         "fotografias"),

    # RFC (additional)
    (["rfc"],                          "rfc"),
    (["situaci", "fiscal"],            "csf_sat"),
]

# Files to skip entirely
SKIP_PATTERNS = [
    "check list expediente",
    "fo-qhem-rh-03",
    "fo-qhem-rh-02",
    ".ds_store",
    ".zip",
    "baja",
    "cifjul25",
    "re_ ingreso",
    "2025-05-30 17-15",           # unknown file in Cardenas
]


def _norm(text: str) -> str:
    """Normalise: strip accents, lower-case."""
    return unicodedata.normalize("NFD", text).encode("ascii", "ignore").decode("ascii").lower()


def _strip_number_prefix(name: str) -> str:
    """Remove leading '1.-', '19.-' etc. from folder names."""
    return re.sub(r"^\d+\.-\s*", "", name).strip()


def _classify_file(filename: str) -> str | None:
    """Return req_id or None if the file should be skipped."""
    fn_lower = _norm(filename)

    # Skip patterns
    for pat in SKIP_PATTERNS:
        if pat in fn_lower:
            return None

    # Apply classification rules
    for keywords, req_id in RULES:
        if all(k in fn_lower for k in keywords):
            return req_id

    return None   # unclassified → skip


def _match_folder(folder_name: str) -> str | None:
    """Return employee ID for a folder name, or None."""
    stripped = _strip_number_prefix(folder_name)
    key      = _norm(stripped)
    if key in FOLDER_TO_EMP_ID:
        return FOLDER_TO_EMP_ID[key]
    # Partial match: check if key contains any known name
    for known, emp_id in FOLDER_TO_EMP_ID.items():
        if known in key or key in known:
            return emp_id
    return None


def _dest_path(emp_id: str, req_id: str, filename: str) -> Path:
    dest_dir = DOCS_BASE / emp_id / req_id
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / filename
    if dest.exists():
        stem, suffix = Path(filename).stem, Path(filename).suffix
        ts = datetime.now().strftime("%Y%m%d%H%M%S")
        dest = dest_dir / f"{stem}_{ts}{suffix}"
    return dest


def main() -> None:
    if not EXPEDIENTES_DIR.exists():
        print(f"ERROR: {EXPEDIENTES_DIR} not found")
        return

    db.init_db()
    employees: list[dict] = db.get_all("employees")
    emp_index = {e["id"]: e for e in employees}

    uploaded = 0
    skipped  = 0
    no_match = []
    dirty: set[str] = set()  # emp_ids whose records changed

    for emp_dir in sorted(EXPEDIENTES_DIR.iterdir()):
        if not emp_dir.is_dir():
            continue

        emp_id = _match_folder(emp_dir.name)
        if emp_id is None:
            no_match.append(emp_dir.name)
            print(f"  [NO MATCH] {emp_dir.name}")
            continue

        emp = emp_index.get(emp_id)
        if emp is None:
            print(f"  [MISSING IN DB] {emp_dir.name} → {emp_id}")
            continue

        if "mex_docs" not in emp:
            emp["mex_docs"] = {}

        print(f"\n{'='*60}")
        print(f"  {emp['full_name']} ({emp_id[:8]}…)")

        for src in sorted(emp_dir.iterdir()):
            if not src.is_file():
                continue

            req_id = _classify_file(src.name)
            if req_id is None:
                print(f"    [SKIP] {src.name}")
                skipped += 1
                continue

            dest = _dest_path(emp_id, req_id, src.name)
            shutil.copy2(src, dest)

            doc_meta = {
                "name":        dest.name,
                "path":        str(dest),
                "size":        dest.stat().st_size,
                "uploaded_at": datetime.now().strftime("%Y-%m-%d %H:%M"),
            }

            emp["mex_docs"].setdefault(req_id, []).append(doc_meta)
            dirty.add(emp_id)

            print(f"    [OK] {src.name}  →  {req_id}")
            uploaded += 1

    # Persist only changed employee records
    for emp_id in dirty:
        db.upsert("employees", emp_id, emp_index[emp_id])

    print(f"\n{'='*60}")
    print(f"Done.  Uploaded: {uploaded}  |  Skipped: {skipped}  |  Employees updated: {len(dirty)}")
    if no_match:
        print(f"Folders with no QHEMEX match: {no_match}")


if __name__ == "__main__":
    main()
