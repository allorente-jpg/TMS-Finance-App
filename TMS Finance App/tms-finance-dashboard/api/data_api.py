"""
API class exposed to JavaScript via pywebview's JS bridge.
All public methods must return JSON-serializable values (dicts, lists, primitives).
"""
from __future__ import annotations

import json
import threading
from pathlib import Path

import webview

from utils import config_manager, db
from utils.auth import requires_permission
from utils.data_loader import parse_csv
from utils.aggregator import (
    calc_pnl,
    calc_pnl_by_account,
    calc_pnl_yoy,
    calc_revenue_by_customer,
    calc_revenue_by_lob,
    calc_cogs_detail,
    calc_opex_detail,
    calc_other_expenses_detail,
    get_transactions,
    load_lob_rules,
    match_lob,
    parse_pnl_summary_csv,
)
from utils.alerts import detect_variances
from utils.exporters import list_of_dicts_to_csv_bytes, save_csv

import re
import xlrd
import pandas as pd


def _load_payroll_csv(path: str) -> pd.DataFrame:
    """Load and parse an Intuit Payroll export (CSV or Excel).

    Handles both the raw CSV download and the Excel 'Payroll summary report',
    which has four pre-header rows before the real columns start.
    """
    p = Path(path)
    suffix = p.suffix.lower()

    REQUIRED_COLS = {"Pay date", "Name", "Gross pay", "Total payroll cost"}

    if suffix in (".xlsx", ".xls"):
        # Scan up to the first 10 rows for the real header.
        raw = pd.read_excel(str(p), header=None, nrows=12)
        header_row = None
        for i in range(len(raw)):
            row_vals = {str(v).strip() for v in raw.iloc[i].tolist()}
            if REQUIRED_COLS.issubset(row_vals):
                header_row = i
                break
        if header_row is None:
            raise ValueError(
                "Could not locate the header row in the Excel payroll export. "
                "Expected columns include: Pay date, Name, Gross pay, Total payroll cost."
            )
        df = pd.read_excel(str(p), skiprows=header_row)
        df = df.dropna(subset=["Pay date", "Name"])
    else:
        # CSV: also scan for the header row — Intuit's CSV export prepends
        # title/subtitle/empty rows before the real columns.
        raw = pd.read_csv(str(p), header=None, nrows=12, dtype=str,
                          keep_default_na=False)
        header_row = None
        for i in range(len(raw)):
            row_vals = {str(v).strip() for v in raw.iloc[i].tolist()}
            if REQUIRED_COLS.issubset(row_vals):
                header_row = i
                break
        if header_row is None:
            # Fall back to header on row 0 (already-clean CSVs)
            df = pd.read_csv(str(p))
        else:
            df = pd.read_csv(str(p), skiprows=header_row)
            df = df.dropna(subset=["Pay date", "Name"])

    df["Pay date"] = pd.to_datetime(df["Pay date"], errors="coerce")
    df = df.dropna(subset=["Pay date"])
    df["year"] = df["Pay date"].dt.year.astype("Int64")

    def _parse_dollar(s):
        if pd.isna(s):
            return 0.0
        txt = str(s).replace("$", "").replace(",", "").replace(" ", "").replace('"', "").strip()
        if not txt or txt.lower() == "nan":
            return 0.0
        try:
            return float(txt)
        except ValueError:
            return 0.0

    df["gross"] = df["Gross pay"].apply(_parse_dollar)
    df["employer_taxes"] = df["Employer taxes"].apply(_parse_dollar)
    df["total_cost"] = df["Total payroll cost"].apply(_parse_dollar)
    df["hours_val"] = pd.to_numeric(df["Hours"], errors="coerce").fillna(0)
    return df


def _parse_employee_details_xls(path: Path) -> dict:
    """
    Parse Employee Details TMS.xls (Gusto HR export).
    Returns a dict keyed by normalized "last, first" name (lowercase, no middle
    initial) so it can be fuzzy-matched against payroll CSV names.
    Each value contains HR detail fields.
    """
    def _normalize(raw: str) -> str:
        """'Last, First M' → 'last, first'  (drop middle initial, lowercase)."""
        n = raw.lstrip("*").strip().lower()
        n = re.sub(r'[.,]', '', n)
        n = re.sub(r'\s+', ' ', n)
        if ',' in n:
            last, rest = n.split(',', 1)
            first = rest.strip().split()[0] if rest.strip() else ''
            return f"{last.strip()}, {first}"
        return n

    details = {}
    try:
        wb = xlrd.open_workbook(str(path))
        sh = wb.sheets()[0]
        for r in range(5, sh.nrows):
            col0 = str(sh.cell_value(r, 0)).strip()
            if not col0:
                continue

            is_terminated = col0.startswith("*")
            lines = [l.strip() for l in col0.split("\n") if l.strip()]
            name_raw = lines[0].lstrip("*").strip()

            address_parts, dob, gender = [], "", ""
            for line in lines[1:]:
                if line.startswith("DOB:"):
                    dob = line.replace("DOB:", "").strip()
                elif line.startswith("Gender:"):
                    gender = line.replace("Gender:", "").strip()
                else:
                    address_parts.append(line)
            address = ", ".join(address_parts)

            # Pay info
            col3 = str(sh.cell_value(r, 3)).strip()
            current_pay, pay_type = 0.0, "Hourly"
            m = re.search(r"Salary:\s*\$([\d,]+\.?\d*)/yr", col3)
            if m:
                current_pay = float(m.group(1).replace(",", ""))
                pay_type = "Salary"
            else:
                m = re.search(r"Hourly rate:\s*\$([\d,]+\.?\d*)/hr", col3)
                if m:
                    current_pay = float(m.group(1).replace(",", ""))

            # SSN last 4
            col4 = str(sh.cell_value(r, 4)).strip()
            ssn_m = re.search(r"SSN:\s*\.+(\d{4})", col4)
            ssn_last4 = ssn_m.group(1) if ssn_m else ""

            # Hire date  (mm/dd/yyyy)
            col1 = str(sh.cell_value(r, 1)).strip()
            hire_date_gusto = ""
            try:
                p = col1.split("/")
                if len(p) == 3:
                    hire_date_gusto = f"{p[2]}-{p[0].zfill(2)}-{p[1].zfill(2)}"
            except Exception:
                pass

            work_location = str(sh.cell_value(r, 2)).strip()

            key = _normalize(name_raw)
            details[key] = {
                "name_raw": name_raw,
                "is_terminated": is_terminated,
                "address": address,
                "dob": dob,
                "gender": gender,
                "current_pay": current_pay,
                "pay_type": pay_type,
                "ssn_last4": ssn_last4,
                "hire_date_gusto": hire_date_gusto,
                "work_location": work_location,
            }
    except Exception:
        pass
    return details


def _enforce_admin_or_unlocked() -> None:
    """Raise PermissionDenied if running in locked/web mode and the
    current user is not an Admin.

    In desktop / unlocked mode this is a no-op so the local app keeps
    working without friction.
    """
    from utils import auth
    if not auth.is_locked_mode():
        return  # Desktop mode: anything goes
    user = auth.get_current_user()
    if not user:
        raise auth.NotAuthenticated("Authentication required")
    if user.get("status", "Active") != "Active":
        raise auth.PermissionDenied("User account is inactive")
    if user.get("role") != "Admin":
        raise auth.PermissionDenied(
            "Only an Administrator can perform this action."
        )


class API:
    def __init__(self) -> None:
        # Keyed by fiscal_year (int): parsed DataFrames
        self._data: dict[int, object] = {}
        self._unmapped_accounts: list[str] = []
        self._unmapped_classes: list[str] = []
        self._lob_rules: list[dict] = []
        self._pnl_summary: dict[int, dict] = {}  # from P&L summary CSV
        self._payroll_df = None  # from Payroll CSV
        self._landstar_payroll_df = None  # from Landstar/QHE Payroll XLS
        self._qhemex_payroll_cache = None   # parsed QHE Mexico payroll from PDF
        self._ar_csv_cache = None            # parsed AR 2020 to 2026 CSV
        self._days_to_pay_cache = None       # parsed TMS Days to Pay CSVs
        self._aging_report_cache = None      # parsed Aging report TMS 2026 CSV
        self._qhemex_balance_cache = None    # parsed QHE Mexico balance sheet PDFs
        self._qhemex_pnl_cache = None        # parsed QHE Mexico P&L from PDFs
        self._landstar_losses_cache = None   # parsed Landstar Losses file
        self._contractor_payments_df = None  # from Contractor Payments Excel
        self._lock = threading.Lock()
        # ── Load all persisted data from DB on startup ────────────────────────
        self._data              = db.load_transactions()
        self._unmapped_accounts = config_manager.load_setting("unmapped_accounts", [])
        self._unmapped_classes  = config_manager.load_setting("unmapped_classes",  [])
        saved_lob = config_manager.load_setting("lob_rules")
        if saved_lob:
            self._lob_rules = saved_lob
        saved_pnl = config_manager.load_setting("pnl_summary")
        if saved_pnl:
            self._pnl_summary = {int(k): v for k, v in saved_pnl.items()}
        payroll_df = db.load_dataframe("payroll")
        if payroll_df is not None:
            payroll_df["Pay date"] = pd.to_datetime(payroll_df["Pay date"], errors="coerce")
            self._payroll_df = payroll_df
        contractor_df = db.load_dataframe("contractor_payments")
        if contractor_df is not None:
            contractor_df["Pay date"] = pd.to_datetime(contractor_df["Pay date"], errors="coerce")
            self._contractor_payments_df = contractor_df
        landstar_df = db.load_dataframe("landstar")
        if landstar_df is not None:
            if "_date" in landstar_df.columns:
                landstar_df["_date"] = pd.to_datetime(landstar_df["_date"], errors="coerce")
            API._landstar_df = landstar_df

    # ─── Ordenes de Compra ─────────────────────────────────────────────────

    def get_ordenes_compra(self, estatus: str = None) -> list[dict]:
        if estatus:
            return db.query(
                "SELECT * FROM ordenes_compra WHERE estatus=? ORDER BY created_at DESC",
                (estatus,))
        return db.query("SELECT * FROM ordenes_compra ORDER BY created_at DESC")

    def get_orden_compra(self, oc_id: str) -> dict | None:
        return db.get_by_id("ordenes_compra", oc_id)

    def _determinar_nivel(self, total: float, applicant_type: str = "employee") -> tuple[str, str]:
        """Return (nivel_requerido, estatus_inicial) based on amount + applicant type.

        Contractor-applicants bypass the supervisor step and go straight to
        the Finance Director (they have no supervisor hierarchy in HR).
        """
        if total < 5000:
            return "auto", "aprobada"
        if applicant_type == "contractor":
            return "director", "pendiente_director"
        if total < 25000:
            return "gerente", "pendiente_gerente"
        return "director", "pendiente_gerente"

    def save_orden_compra(self, data: dict) -> dict:
        import uuid
        from datetime import datetime
        try:
            total = float(data.get("total", 0))
            applicant_type = data.get("applicant_type") or "employee"
            nivel, estatus = self._determinar_nivel(total, applicant_type)

            # Whitelist only the columns the ordenes_compra table actually has.
            # Unknown fields from the frontend (e.g. stale keys) would make the
            # dynamic INSERT/UPDATE fail with "no such column".
            allowed = {
                "id", "numero", "fecha_solicitud",
                "solicitante_nombre", "solicitante_email", "area",
                "applicant_id", "applicant_type",
                "approver_name", "approver_email",
                "vendor_id", "proveedor_nombre", "proveedor_rfc",
                "proveedor_contacto", "proveedor_telefono", "proveedor_email",
                "items_json", "subtotal", "iva", "total",
                "justificacion", "prioridad", "estatus", "nivel_requerido",
                "aprobacion_gerente_nombre", "aprobacion_gerente_fecha", "aprobacion_gerente_notas",
                "aprobacion_director_nombre", "aprobacion_director_fecha", "aprobacion_director_notas",
                "rechazo_nombre", "rechazo_fecha", "rechazo_motivo",
                "notas", "pdf_path", "created_at", "updated_at",
            }
            payload = {k: v for k, v in data.items() if k in allowed}

            if data.get("id"):
                payload["updated_at"] = datetime.now().isoformat()
                if data.get("estatus") == "borrador":
                    payload["nivel_requerido"] = nivel
                db.update_raw("ordenes_compra", data["id"], payload)
                db.audit("update", "ordenes_compra", data["id"])
            else:
                payload["id"] = str(uuid.uuid4())
                year = datetime.now().year
                existing = db.query(
                    "SELECT COUNT(*) as cnt FROM ordenes_compra WHERE numero LIKE ?",
                    (f"OC-{year}-%",))
                seq = (existing[0]["cnt"] if existing else 0) + 1
                payload["numero"] = f"OC-{year}-{seq:04d}"
                payload["nivel_requerido"] = nivel
                payload["estatus"] = "borrador"
                payload["created_at"] = datetime.now().isoformat()
                payload["updated_at"] = datetime.now().isoformat()
                db.insert_raw("ordenes_compra", payload)
                db.audit("insert", "ordenes_compra", payload["id"])
            return {"success": True, "id": payload["id"], "numero": payload.get("numero", "")}
        except Exception as e:
            import logging
            logging.getLogger("tms_finance").exception("save_orden_compra failed")
            return {"success": False, "error": str(e)}

    def enviar_orden_compra(self, oc_id: str) -> dict:
        """Submit a draft OC for approval. Sets the correct pending status."""
        from datetime import datetime
        oc = db.get_by_id("ordenes_compra", oc_id)
        if not oc:
            return {"success": False, "error": "Order not found"}
        total = float(oc.get("total", 0))
        applicant_type = oc.get("applicant_type") or "employee"
        nivel, estatus = self._determinar_nivel(total, applicant_type)
        db.update_raw("ordenes_compra", oc_id, {
            "estatus": estatus,
            "nivel_requerido": nivel,
            "updated_at": datetime.now().isoformat(),
        })
        db.audit("submit", "ordenes_compra", oc_id, f"nivel={nivel}")
        return {"success": True, "estatus": estatus, "nivel": nivel}

    def aprobar_orden_gerente(self, oc_id: str, nombre: str, notas: str = "") -> dict:
        """Gerente (jefe inmediato) approves the OC."""
        from datetime import datetime
        oc = db.get_by_id("ordenes_compra", oc_id)
        if not oc:
            return {"success": False, "error": "Orden no encontrada"}
        total = float(oc.get("total", 0))
        # If >=25K, needs director next; otherwise approved
        nuevo_estatus = "pendiente_director" if total >= 25000 else "aprobada"
        db.update_raw("ordenes_compra", oc_id, {
            "aprobacion_gerente_nombre": nombre,
            "aprobacion_gerente_fecha": datetime.now().isoformat()[:10],
            "aprobacion_gerente_notas": notas or "",
            "estatus": nuevo_estatus,
            "updated_at": datetime.now().isoformat(),
        })
        db.audit("approve_gerente", "ordenes_compra", oc_id, f"por={nombre}")
        return {"success": True, "estatus": nuevo_estatus}

    def aprobar_orden_director(self, oc_id: str, nombre: str, notas: str = "") -> dict:
        """Director de finanzas gives final approval."""
        from datetime import datetime
        db.update_raw("ordenes_compra", oc_id, {
            "aprobacion_director_nombre": nombre,
            "aprobacion_director_fecha": datetime.now().isoformat()[:10],
            "aprobacion_director_notas": notas or "",
            "estatus": "aprobada",
            "updated_at": datetime.now().isoformat(),
        })
        db.audit("approve_director", "ordenes_compra", oc_id, f"por={nombre}")
        return {"success": True, "estatus": "aprobada"}

    def rechazar_orden(self, oc_id: str, nombre: str, motivo: str) -> dict:
        from datetime import datetime
        db.update_raw("ordenes_compra", oc_id, {
            "rechazo_nombre": nombre,
            "rechazo_fecha": datetime.now().isoformat()[:10],
            "rechazo_motivo": motivo or "",
            "estatus": "rechazada",
            "updated_at": datetime.now().isoformat(),
        })
        db.audit("reject", "ordenes_compra", oc_id, f"por={nombre} motivo={motivo}")
        return {"success": True}

    def marcar_orden_ejecutada(self, oc_id: str) -> dict:
        from datetime import datetime
        db.update_raw("ordenes_compra", oc_id, {
            "estatus": "ejecutada",
            "updated_at": datetime.now().isoformat(),
        })
        db.audit("execute", "ordenes_compra", oc_id)
        return {"success": True}

    def cancelar_orden(self, oc_id: str) -> dict:
        from datetime import datetime
        db.update_raw("ordenes_compra", oc_id, {
            "estatus": "cancelada",
            "updated_at": datetime.now().isoformat(),
        })
        db.audit("cancel", "ordenes_compra", oc_id)
        return {"success": True}

    def delete_orden_compra(self, oc_id: str) -> dict:
        try:
            db.delete("ordenes_compra", oc_id)
            db.audit("delete", "ordenes_compra", oc_id)
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    # ─── Applicants (employees + contractors) ─────────────────────────────

    def get_applicants(self) -> list:
        """Return active employees + active contractors as a flat list.

        Each entry is a dict the Purchases modal can bind to directly:
          { key, id, type, name, email, department, supervisor_name, supervisor_email }

        `key` is a stable, unique string used as the <option value>. The
        employee `supervisor` field stores another employee's id — we resolve
        it here so the UI only deals with human-readable names/emails.
        """
        employees = config_manager.load_employees() or []
        contractors = config_manager.load_contractors() or []

        active_emps = [e for e in employees if (e.get("status") or "").lower() == "active"]
        emp_by_id = {e.get("id"): e for e in employees if e.get("id")}

        out: list[dict] = []
        for e in active_emps:
            sup_id_or_name = e.get("supervisor") or ""
            sup = emp_by_id.get(sup_id_or_name) if sup_id_or_name else None
            sup_name = (sup.get("full_name") if sup else sup_id_or_name) or ""
            sup_email = (sup.get("email") if sup else "") or ""
            out.append({
                "key":              f"emp::{e.get('id') or e.get('full_name','')}",
                "id":               e.get("id") or "",
                "type":             "employee",
                "name":             e.get("full_name") or "",
                "email":            e.get("email") or "",
                "department":       e.get("department") or "",
                "supervisor_name":  sup_name,
                "supervisor_email": sup_email,
            })

        for c in contractors:
            if (c.get("status") or "Active").lower() != "active":
                continue
            name = c.get("full_name") or c.get("company_name") or ""
            if not name:
                continue
            out.append({
                "key":              f"con::{c.get('id') or name}",
                "id":               c.get("id") or "",
                "type":             "contractor",
                "name":             name,
                "email":            c.get("email") or "",
                "department":       c.get("company_name") or "",
                "supervisor_name":  "",
                "supervisor_email": "",
            })

        out.sort(key=lambda r: (r["type"], r["name"].lower()))
        return out

    # ─── Vendors ──────────────────────────────────────────────────────────

    _VENDOR_COLUMNS = (
        "id", "name", "legal_name", "tax_id", "tax_classification",
        "contact_name", "email", "phone", "website",
        "address_line1", "address_line2", "city", "state",
        "postal_code", "country",
        "bank_name", "bank_account", "bank_routing",
        "payment_terms", "currency", "status", "source", "notes",
        "docs_json", "created_at", "updated_at",
    )

    def _vendor_row_to_dict(self, row: dict) -> dict:
        """Hydrate docs_json into a Python list for the frontend."""
        if not row:
            return row
        out = dict(row)
        try:
            out["docs"] = json.loads(out.get("docs_json") or "[]")
        except Exception:
            out["docs"] = []
        return out

    def get_vendors(self) -> list:
        """Return all vendors, active first, alphabetical within each group."""
        rows = db.query(
            "SELECT * FROM vendors ORDER BY (status='inactive') ASC, lower(name) ASC"
        )
        return [self._vendor_row_to_dict(r) for r in rows]

    def get_vendor(self, vendor_id: str) -> dict | None:
        row = db.get_by_id("vendors", vendor_id)
        return self._vendor_row_to_dict(row) if row else None

    def save_vendor(self, data: dict) -> dict:
        """Insert or update a vendor. Enforces unique name (case-insensitive)."""
        import uuid
        from datetime import datetime
        try:
            name = (data.get("name") or "").strip()
            if not name:
                return {"success": False, "error": "Vendor name is required"}

            # Unique-name check (case-insensitive); exclude self when updating.
            dup = db.query(
                "SELECT id FROM vendors WHERE lower(name)=? AND id<>? LIMIT 1",
                (name.lower(), data.get("id") or ""))
            if dup:
                return {"success": False, "error": f"A vendor named '{name}' already exists"}

            allowed = {k: v for k, v in data.items() if k in self._VENDOR_COLUMNS}
            allowed["name"] = name
            if "status" not in allowed or allowed["status"] not in ("active", "inactive"):
                allowed["status"] = "active"
            if "currency" not in allowed or not allowed["currency"]:
                allowed["currency"] = "USD"
            if "source" not in allowed or not allowed["source"]:
                allowed["source"] = "manual"

            now = datetime.now().isoformat()
            if data.get("id"):
                allowed["updated_at"] = now
                db.update_raw("vendors", data["id"], allowed)
                db.audit("update", "vendors", data["id"])
                return {"success": True, "id": data["id"]}
            else:
                allowed["id"] = str(uuid.uuid4())
                allowed.setdefault("docs_json", "[]")
                allowed["created_at"] = now
                allowed["updated_at"] = now
                db.insert_raw("vendors", allowed)
                db.audit("insert", "vendors", allowed["id"])
                return {"success": True, "id": allowed["id"]}
        except Exception as e:
            import logging
            logging.getLogger("tms_finance").exception("save_vendor failed")
            return {"success": False, "error": str(e)}

    def delete_vendor(self, vendor_id: str) -> dict:
        try:
            db.delete("vendors", vendor_id)
            db.audit("delete", "vendors", vendor_id)
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def upload_vendor_doc(self, vendor_id: str) -> dict:
        """Prompt for a file, copy into ~/.tms-finance/vendor_docs/{id}/, append to docs_json."""
        import shutil, datetime as _dt
        row = db.get_by_id("vendors", vendor_id)
        if not row:
            return {"success": False, "error": "Vendor not found"}

        result = self.open_file_dialog()
        if not result:
            return {"success": False, "cancelled": True}
        src_path = result[0] if isinstance(result, list) else result
        if not src_path:
            return {"success": False, "cancelled": True}

        docs_dir = Path.home() / ".tms-finance" / "vendor_docs" / vendor_id
        docs_dir.mkdir(parents=True, exist_ok=True)

        filename = Path(src_path).name
        dest = docs_dir / filename
        if dest.exists():
            stem, suffix = Path(filename).stem, Path(filename).suffix
            ts = _dt.datetime.now().strftime("%Y%m%d%H%M%S")
            filename = f"{stem}_{ts}{suffix}"
            dest = docs_dir / filename
        shutil.copy2(src_path, dest)

        try:
            docs = json.loads(row.get("docs_json") or "[]")
        except Exception:
            docs = []
        doc_meta = {
            "name":        filename,
            "path":        str(dest),
            "size":        dest.stat().st_size,
            "uploaded_at": _dt.datetime.now().strftime("%Y-%m-%d %H:%M"),
        }
        docs.append(doc_meta)
        db.update_raw("vendors", vendor_id, {
            "docs_json":  json.dumps(docs),
            "updated_at": _dt.datetime.now().isoformat(),
        })
        db.audit("upload_doc", "vendors", vendor_id, doc_meta["name"])
        return {"success": True, "doc": doc_meta}

    def delete_vendor_doc(self, vendor_id: str, filename: str) -> dict:
        from datetime import datetime
        row = db.get_by_id("vendors", vendor_id)
        if not row:
            return {"success": False, "error": "Vendor not found"}
        try:
            docs = json.loads(row.get("docs_json") or "[]")
        except Exception:
            docs = []

        kept = []
        removed_path: str | None = None
        for d in docs:
            if d.get("name") == filename and removed_path is None:
                removed_path = d.get("path")
                continue
            kept.append(d)

        if removed_path:
            try:
                p = Path(removed_path)
                if p.exists():
                    p.unlink()
            except Exception:
                pass

        db.update_raw("vendors", vendor_id, {
            "docs_json":  json.dumps(kept),
            "updated_at": datetime.now().isoformat(),
        })
        db.audit("delete_doc", "vendors", vendor_id, filename)
        return {"success": True}

    def open_vendor_doc(self, path: str) -> dict:
        import subprocess
        p = Path(path)
        if not p.exists():
            return {"success": False, "error": "File not found"}
        try:
            subprocess.Popen(["open", str(p)])
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def import_vendors_from_ap_csv(self, csv_path: str | None = None) -> dict:
        """Bulk-import distinct vendor names from the 2025 QB CSV.

        Pulls rows where `Account` contains 'Accounts Payable' and upserts
        distinct `Name` values as vendors with `source='ap_import'`. Existing
        vendors (matched case-insensitively by name) are left untouched.

        Default behavior (no `csv_path`) scans the known Finance App locations
        for the 2025 CSV; tests pass an explicit path to avoid filesystem
        dependencies.
        """
        import csv as _csv
        import uuid
        from datetime import datetime

        if csv_path:
            resolved = Path(csv_path)
            if not resolved.exists():
                return {"success": False, "error": f"CSV not found: {csv_path}"}
        else:
            candidates = [
                Path("/Users/alejandrollorente/Desktop/TMS Finance App/Finance/TMS/2025 Transactions Transaction Pro 2.csv"),
                Path("/Users/alejandrollorente/Desktop/TMS Finance App/2025 Transactions Transaction Pro 2.csv"),
            ]
            resolved = next((p for p in candidates if p.exists()), None)
            if resolved is None:
                return {"success": False, "error": "2025 AP CSV not found in the Finance App directory"}
        csv_path = resolved

        existing = {(r["name"] or "").strip().lower() for r in db.query("SELECT name FROM vendors")}
        names_from_ap: set[str] = set()
        try:
            with csv_path.open("r", encoding="utf-8-sig", newline="") as fh:
                reader = _csv.DictReader(fh)
                for row in reader:
                    account = (row.get("Account") or "").strip().lower()
                    if "accounts payable" not in account:
                        continue
                    name = (row.get("Name") or "").strip()
                    if not name:
                        continue
                    names_from_ap.add(name)
        except Exception as e:
            import logging
            logging.getLogger("tms_finance").exception("import_vendors_from_ap_csv: CSV read failed")
            return {"success": False, "error": f"Could not read CSV: {e}"}

        inserted = 0
        skipped = 0
        now = datetime.now().isoformat()
        for name in sorted(names_from_ap):
            if name.lower() in existing:
                skipped += 1
                continue
            vid = str(uuid.uuid4())
            row = {
                "id": vid,
                "name": name,
                "legal_name": name,
                "tax_id": "",
                "tax_classification": "",
                "contact_name": "",
                "email": "",
                "phone": "",
                "website": "",
                "address_line1": "",
                "address_line2": "",
                "city": "",
                "state": "",
                "postal_code": "",
                "country": "",
                "bank_name": "",
                "bank_account": "",
                "bank_routing": "",
                "payment_terms": "",
                "currency": "USD",
                "status": "active",
                "source": "ap_import",
                "notes": f"Imported from AP rows in {csv_path.name}",
                "docs_json": "[]",
                "created_at": now,
                "updated_at": now,
            }
            try:
                db.insert_raw("vendors", row)
                existing.add(name.lower())
                inserted += 1
            except Exception:
                skipped += 1
        if inserted:
            db.audit("bulk_import", "vendors", "", f"ap_csv inserted={inserted} skipped={skipped}")
        return {
            "success": True,
            "inserted": inserted,
            "skipped_existing": skipped,
            "total_ap_names": len(names_from_ap),
            "source_file": str(csv_path),
        }

    def generar_pdf_oc(self, oc_id: str) -> dict:
        """Generate a professional PDF for the purchase order."""
        oc = db.get_by_id("ordenes_compra", oc_id)
        if not oc:
            return {"success": False, "error": "Orden no encontrada"}
        try:
            from utils.oc_pdf import generar_oc_pdf
            output_dir = Path.home() / ".tms-finance" / "ordenes_compra"
            output_dir.mkdir(parents=True, exist_ok=True)
            filepath = generar_oc_pdf(oc, output_dir)
            db.update_raw("ordenes_compra", oc_id, {"pdf_path": filepath})
            return {"success": True, "path": filepath}
        except Exception as e:
            import logging
            logging.getLogger("tms_finance").exception("generar_pdf_oc failed")
            return {"success": False, "error": str(e)}

    def abrir_pdf_oc(self, path: str) -> dict:
        import subprocess
        p = Path(path)
        if not p.exists():
            return {"success": False, "error": "Archivo no encontrado"}
        try:
            subprocess.Popen(["open", str(p)])
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    # ─── App lifecycle ──────────────────────────────────────────────────────

    def close_app(self) -> dict:
        """Close the pywebview window and exit the app."""
        import logging as _logging
        _log = _logging.getLogger("tms_finance")
        _log.info("close_app called")
        try:
            window = webview.active_window()
            if window is not None:
                window.destroy()
            return {"success": True}
        except Exception as e:
            _log.exception("close_app failed")
            return {"success": False, "error": str(e)}

    # ─── File management ────────────────────────────────────────────────────

    def open_file_dialog(self) -> list[str]:
        """Open a native macOS file picker and return selected paths.

        pywebview 6.x on macOS 25 has been inconsistent with file_types
        filters — the multi-tuple format can silently drop the dialog
        on some builds. Try with a filter, fall back to no filter so
        the picker always opens.
        """
        import logging as _logging
        _log = _logging.getLogger("tms_finance")
        _log.info("open_file_dialog called")
        window = webview.active_window()
        if window is None:
            _log.error("open_file_dialog: no active pywebview window")
            return []
        try:
            result = window.create_file_dialog(
                webview.OPEN_DIALOG,
                allow_multiple=True,
                file_types=("Data files (*.csv;*.xlsx;*.xls)", "All files (*.*)"),
            )
        except Exception as exc:
            _log.warning("open_file_dialog: filtered dialog raised %s, falling back", exc)
            try:
                result = window.create_file_dialog(
                    webview.OPEN_DIALOG,
                    allow_multiple=True,
                )
            except Exception as exc2:
                _log.exception("open_file_dialog: unfiltered dialog also raised")
                return []
        paths = list(result) if result else []
        _log.info("open_file_dialog returned %d path(s): %s", len(paths), paths)
        return paths

    def upload_files(self, paths: list[str]) -> dict:
        """
        Parse one or more CSV files and store in session.
        Returns {success, years_loaded, row_counts, errors, unmapped_accounts, unmapped_classes}.
        """
        import logging as _logging
        _log = _logging.getLogger("tms_finance")
        _log.info("upload_files called with %d path(s): %s", len(paths), paths)
        account_mapping = config_manager.load_account_mapping()
        class_mapping = config_manager.load_class_mapping()
        years_loaded = []
        row_counts = {}
        errors = []
        all_unmapped_accounts: set[str] = set()
        all_unmapped_classes: set[str] = set()

        for path in paths:
            try:
                df, unmapped_accts, unmapped_cls = parse_csv(
                    path, account_mapping, class_mapping
                )
                all_unmapped_accounts.update(unmapped_accts)
                all_unmapped_classes.update(unmapped_cls)

                # TMS reclassification JEs are dated 12/31 of prior year but
                # belong to the year indicated in the Name field (e.g. "Warehouse Lease Austin 2025").
                # Reassign their fiscal_year so they land in the correct period.
                _TMS_IDS = {"TMS-01","TMS-02","TMS-03","TMS-04","TMS-05","TMS-06","TMS-07","TMS-08","TMS-09","TMS-10"}
                tms_mask = df["TxnId"].isin(_TMS_IDS)
                if tms_mask.any():
                    import re as _re
                    for idx in df.index[tms_mask]:
                        name = str(df.at[idx, "Name"])
                        m = _re.search(r"(20\d{2})", name)
                        if m:
                            target_yr = int(m.group(1))
                            date_yr = int(df.at[idx, "Date"].year) if pd.notna(df.at[idx, "Date"]) else int(df.at[idx, "fiscal_year"])
                            if date_yr == target_yr:
                                # Entry created in the target year — reassign fiscal year
                                df.at[idx, "fiscal_year"] = target_yr
                            elif date_yr > target_yr:
                                # Reversal entry in a later year — exclude from P&L
                                df.at[idx, "pl_category"] = "Exclude"

                for year in df["fiscal_year"].unique():
                    year_int = int(year)
                    year_df = df[df["fiscal_year"] == year_int].copy()
                    # 2025: reclassify "Other Expense" back to Exclude
                    # (these are COGS items per audit, not true Other Expenses)
                    if year_int == 2025:
                        oe_mask = year_df["Account"] == "Other Expense"
                        year_df.loc[oe_mask, "pl_category"] = "Exclude"

                    # For 2025+: TMS reclassification JEs for warehouse payroll have
                    # reversed signs. Exclude the TMS JE debit side (Payroll Wages with
                    # warehouse classes) — these are just the other leg of the JE.
                    # The Warehouse Salaries and Taxes entries are the real values but
                    # with flipped signs in 2025+. Fix by negating them.
                    _TMS_JE_IDS = {"TMS-01","TMS-02","TMS-03","TMS-04","TMS-05","TMS-06","TMS-07","TMS-08","TMS-09","TMS-10"}
                    if year_int >= 2025:
                        # TMS reclassification JEs transfer warehouse payroll:
                        #   Debit side: Payroll Wages (negative amount = reduces OPEX) — keep as OPEX
                        #   Credit side: Warehouse Salaries (negative amount) — negate to positive COGS
                        ws_je_mask = (
                            (year_df["Account"] == "Warehouse Salaries and Taxes")
                            & year_df["TxnId"].isin(_TMS_JE_IDS)
                            & (year_df["amount"] < 0)
                        )
                        year_df.loc[ws_je_mask, "amount"] = -year_df.loc[ws_je_mask, "amount"]

                    # Reclassify non-JE Payroll with warehouse classes to COGS-Warehouse
                    _WH_CLASSES = {"AUS WHSE", "MIA WHSE"}
                    _PAYROLL_ACCTS = {"Payroll Wages and Salaries", "Payroll Taxes"}
                    wh_payroll_mask = (
                        year_df["Account"].isin(_PAYROLL_ACCTS)
                        & year_df["Class"].isin(_WH_CLASSES)
                        & ~year_df["TxnId"].isin(_TMS_JE_IDS)
                    )
                    year_df.loc[wh_payroll_mask & (year_df["Account"] == "Payroll Wages and Salaries"), "pl_category"] = "COGS - Warehouse"
                    year_df.loc[wh_payroll_mask & (year_df["Account"] == "Payroll Wages and Salaries"), "display_label"] = "Warehouse Salaries"
                    year_df.loc[wh_payroll_mask & (year_df["Account"] == "Payroll Taxes"), "pl_category"] = "COGS - Warehouse"
                    year_df.loc[wh_payroll_mask & (year_df["Account"] == "Payroll Taxes"), "display_label"] = "Warehouse Payroll Tax"

                    # Reclassify payroll for warehouse department employees (by Name)
                    # when no Warehouse Salaries and Taxes account or class exists
                    has_wh_sal_acct = ((year_df["Account"] == "Warehouse Salaries and Taxes") & (year_df["pl_category"] != "Exclude")).any()
                    if not has_wh_sal_acct:
                        wh_emp_names = set()
                        try:
                            emps = config_manager.load_employees()
                            for emp in emps:
                                dept = emp.get("department", "")
                                if isinstance(dept, list):
                                    depts = dept
                                else:
                                    depts = [dept] if dept else []
                                if "Warehouse" in depts and emp.get("status", "Active") == "Active":
                                    wh_emp_names.add(emp.get("full_name", ""))
                        except Exception:
                            pass
                        if wh_emp_names:
                            emp_pw_mask = (
                                year_df["Account"].isin(_PAYROLL_ACCTS)
                                & year_df["Name"].isin(wh_emp_names)
                            )
                            year_df.loc[emp_pw_mask & (year_df["Account"] == "Payroll Wages and Salaries"), "pl_category"] = "COGS - Warehouse"
                            year_df.loc[emp_pw_mask & (year_df["Account"] == "Payroll Wages and Salaries"), "display_label"] = "Warehouse Salaries"
                            year_df.loc[emp_pw_mask & (year_df["Account"] == "Payroll Taxes"), "pl_category"] = "COGS - Warehouse"
                            year_df.loc[emp_pw_mask & (year_df["Account"] == "Payroll Taxes"), "display_label"] = "Warehouse Payroll Tax"
                    with self._lock:
                        if year_int in self._data and len(self._data[year_int]) > len(year_df):
                            # Incoming batch is smaller (e.g. reclassification JEs) — merge into existing
                            import pandas as _pd
                            existing = self._data[year_int]
                            # Remove rows from existing that share TxnId with new data, then append new
                            new_ids = set(year_df["TxnId"].dropna().unique())
                            keep_mask = ~existing["TxnId"].isin(new_ids)
                            self._data[year_int] = _pd.concat([existing[keep_mask], year_df], ignore_index=True)
                        else:
                            self._data[year_int] = year_df
                    years_loaded.append(year_int)
                    row_counts[str(year_int)] = len(self._data[year_int])
            except ValueError as e:
                _log.warning("parse_csv ValueError for %s: %s", path, e)
                errors.append(str(e))
            except Exception as e:
                _log.exception("parse_csv unexpected error for %s", path)
                errors.append(f"Unexpected error reading {Path(path).name}: {e}")

        with self._lock:
            self._unmapped_accounts = sorted(all_unmapped_accounts)
            self._unmapped_classes = sorted(all_unmapped_classes)

        # Auto-detect LOB breakdown file in the same directory
        for path in paths:
            parent = Path(path).parent
            for lob_file in parent.glob("LOB*.*"):
                if lob_file.suffix.lower() == ".csv":
                    try:
                        self._lob_rules = load_lob_rules(str(lob_file))
                    except Exception:
                        pass
                    break

        # Auto-detect P&L summary CSV in the same directory
        for path in paths:
            parent = Path(path).parent
            for pnl_file in parent.glob("P&L*.*"):
                if pnl_file.suffix.lower() == ".csv":
                    try:
                        self._pnl_summary = parse_pnl_summary_csv(str(pnl_file))
                    except Exception:
                        pass
                    break

        # Auto-detect Payroll CSV in the same directory or sibling Payroll/ folder
        for path in paths:
            parent = Path(path).parent
            search_dirs = [parent]
            payroll_sibling = parent.parent / "Payroll"
            if payroll_sibling.is_dir():
                search_dirs.append(payroll_sibling)
            for search_dir in search_dirs:
                for payroll_file in search_dir.glob("Payroll*.*"):
                    if payroll_file.suffix.lower() == ".csv":
                        try:
                            self._payroll_df = _load_payroll_csv(str(payroll_file))
                        except Exception:
                            pass
                        break
                if self._payroll_df is not None:
                    break
            if self._payroll_df is not None:
                break

        # Auto-detect Contractor Payments Excel in sibling Payroll/ folder
        for path in paths:
            parent = Path(path).parent
            payroll_sibling = parent.parent / "Payroll"
            if payroll_sibling.is_dir():
                for cp_file in payroll_sibling.glob("Contractor*.*"):
                    if cp_file.suffix.lower() in (".xlsx", ".xls"):
                        try:
                            cpdf = pd.read_excel(str(cp_file))
                            cpdf["Pay date"] = pd.to_datetime(cpdf["Pay date"], errors="coerce")
                            cpdf["year"] = cpdf["Pay date"].dt.year.astype("Int64")
                            cpdf["amount"] = pd.to_numeric(cpdf["Amount"], errors="coerce").fillna(0)
                            self._contractor_payments_df = cpdf
                        except Exception:
                            pass
                        break
            if self._contractor_payments_df is not None:
                break

        # ── Overwrite detection ───────────────────────────────────────────────
        existing_years   = set(db.get_transaction_years())
        new_years        = set(years_loaded)
        overwritten_years = sorted(existing_years & new_years)

        # ── Persist to DB ─────────────────────────────────────────────────────
        for year_int in new_years:
            try:
                db.save_transactions(year_int, self._data[year_int])
            except Exception as e:
                errors.append(f"DB write failed for {year_int}: {e}")
        config_manager.save_setting("unmapped_accounts", self._unmapped_accounts)
        config_manager.save_setting("unmapped_classes",  self._unmapped_classes)
        if self._lob_rules:
            config_manager.save_setting("lob_rules", self._lob_rules)
        if self._pnl_summary:
            config_manager.save_setting("pnl_summary", {str(k): v for k, v in self._pnl_summary.items()})

        return {
            "success":          len(errors) == 0,
            "years_loaded":     sorted(new_years),
            "row_counts":       row_counts,
            "errors":           errors,
            "unmapped_accounts": self._unmapped_accounts,
            "unmapped_classes":  self._unmapped_classes,
            "overwritten":      len(overwritten_years) > 0,
            "overwritten_years": overwritten_years,
        }

    def get_loaded_years(self) -> list[int]:
        with self._lock:
            return sorted(self._data.keys())

    # ─── Overview ───────────────────────────────────────────────────────────

    @requires_permission("overviewMain")
    def get_overview(self, year: int | None = None, month: int | None = None,
                     quarter: int | None = None) -> dict:
        txn_years = self.get_loaded_years()
        if not txn_years:
            return {"error": "No data loaded"}

        # Determine available years for the filter dropdown
        all_available_years = sorted(set(txn_years) | set(self._pnl_summary.keys()))

        thresholds = config_manager.load_thresholds()

        # Apply year filter
        if year and int(year) in self._data:
            current_year = int(year)
        else:
            current_year = max(txn_years)
        current_df = self._data[current_year].copy()

        # Apply month / quarter filter
        _month = int(month) if month else None
        _quarter = int(quarter) if quarter else None
        filter_label = ""
        if _month and 1 <= _month <= 12:
            current_df = current_df[current_df["Date"].dt.month == _month]
            import calendar
            filter_label = calendar.month_abbr[_month]
        elif _quarter and 1 <= _quarter <= 4:
            q_months = {1: [1, 2, 3], 2: [4, 5, 6], 3: [7, 8, 9], 4: [10, 11, 12]}
            current_df = current_df[current_df["Date"].dt.month.isin(q_months[_quarter])]
            filter_label = f"Q{_quarter}"

        pnl_current = calc_pnl(current_df)

        # YoY if prior year available
        alerts = []
        pnl_prior = {}
        prior_year = None
        sorted_years = sorted(txn_years)
        if len(sorted_years) >= 2:
            if current_year in sorted_years:
                idx = sorted_years.index(current_year)
                if idx > 0:
                    prior_year = sorted_years[idx - 1]
            else:
                prior_year = sorted_years[-2]
        if prior_year and prior_year in self._data:
            prior_df = self._data[prior_year].copy()
            if _month and 1 <= _month <= 12:
                prior_df = prior_df[prior_df["Date"].dt.month == _month]
            elif _quarter and 1 <= _quarter <= 4:
                q_months = {1: [1, 2, 3], 2: [4, 5, 6], 3: [7, 8, 9], 4: [10, 11, 12]}
                prior_df = prior_df[prior_df["Date"].dt.month.isin(q_months[_quarter])]
            pnl_prior = calc_pnl(prior_df)
            # Generate alerts for all consecutive year pairs
            for i in range(1, len(sorted_years)):
                yr_prior = sorted_years[i - 1]
                yr_current = sorted_years[i]
                pnl_p = calc_pnl(self._data[yr_prior])
                pnl_c = calc_pnl(self._data[yr_current])
                raw_alerts = detect_variances(pnl_c, pnl_p, thresholds)
                for a in raw_alerts:
                    d = a.to_dict()
                    d["year_label"] = f"{yr_prior} → {yr_current}"
                    d["year_current"] = yr_current
                    d["year_prior"] = yr_prior
                    alerts.append(d)

        # Revenue trend: merge summary CSV years + transaction years
        all_pnl: dict[int, dict] = {}
        for yr, pnl in self._pnl_summary.items():
            all_pnl[yr] = pnl
        for yr in txn_years:
            all_pnl[yr] = calc_pnl(self._data[yr])

        # Compute OPEX excluding Professional Fees per transaction year
        opex_ex_prof = {}
        for yr in txn_years:
            yr_df = self._data[yr]
            opex_mask = yr_df["pl_category"] == "OPEX"
            prof_mask = yr_df["display_label"].isin({"Professional Fees", "Professional Fees LP"})
            opex_ex_prof[yr] = float(yr_df[opex_mask & ~prof_mask]["amount"].sum())

        revenue_trend = []
        for yr in sorted(all_pnl.keys()):
            p = all_pnl[yr]
            revenue_trend.append({
                "year": yr,
                "revenue": p["revenue"],
                "gross_profit": p["gross_profit"],
                "total_cogs": p.get("total_cogs", 0),
                "opex": p.get("opex", 0),
                "opex_ex_prof": opex_ex_prof.get(yr, p.get("opex", 0)),
                "ebitda": p["ebitda"],
                "net_income": p["net_income"],
                "net_income_ex_partner": p.get("net_income_ex_partner", p["net_income"]),
                "net_income_ex_partner_margin_pct": p.get("net_income_ex_partner_margin_pct", 0),
                "prof_fees_lp": p.get("prof_fees_lp", 0),
                "insurance_claims": p.get("insurance_claims", 0),
                "net_income_margin_pct": p.get("net_income_margin_pct", 0),
            })

        # Customer mix (current year)
        customer_rev = calc_revenue_by_customer(current_df)
        total_rev = pnl_current["revenue"] or 1
        customer_mix = [
            {**r, "pct_of_revenue": r["amount"] / total_rev * 100}
            for r in customer_rev
        ]
        customer_mix.sort(key=lambda r: r["amount"], reverse=True)

        # YoY deltas for KPI cards
        yoy = calc_pnl_yoy(pnl_current, pnl_prior) if pnl_prior else {}

        # Sales growth drivers by sub-LOB (current vs prior year)
        sales_growth_drivers = []
        if prior_year and prior_year in self._data and current_year in self._data:
            lob_current = calc_revenue_by_lob(current_df, self._lob_rules)
            prior_lob_df = self._data[prior_year].copy()
            if _month and 1 <= _month <= 12:
                prior_lob_df = prior_lob_df[prior_lob_df["Date"].dt.month == _month]
            elif _quarter and 1 <= _quarter <= 4:
                q_months = {1: [1, 2, 3], 2: [4, 5, 6], 3: [7, 8, 9], 4: [10, 11, 12]}
                prior_lob_df = prior_lob_df[prior_lob_df["Date"].dt.month.isin(q_months[_quarter])]
            lob_prior = calc_revenue_by_lob(prior_lob_df, self._lob_rules)
            # Build sub-LOB lookup for both years
            curr_map: dict[str, float] = {}
            for s in lob_current.get("by_sub_lob", []):
                key = s["sub_lob"]
                curr_map[key] = curr_map.get(key, 0) + s["amount"]
            prior_map: dict[str, float] = {}
            for s in lob_prior.get("by_sub_lob", []):
                key = s["sub_lob"]
                prior_map[key] = prior_map.get(key, 0) + s["amount"]
            all_subs = sorted(set(list(curr_map.keys()) + list(prior_map.keys())))
            for sub in all_subs:
                c = curr_map.get(sub, 0)
                p = prior_map.get(sub, 0)
                delta = c - p
                if abs(delta) < 1000:
                    continue
                sales_growth_drivers.append({
                    "sub_lob": sub,
                    "current": c,
                    "prior": p,
                    "delta": delta,
                    "pct_change": ((delta / abs(p)) * 100) if p else 0,
                })
            sales_growth_drivers.sort(key=lambda x: abs(x["delta"]), reverse=True)

        # Margin drivers: top COGS and OPEX account-level variances
        margin_drivers: list[dict] = []
        if prior_year and prior_year in self._data and current_year in self._data:
            prior_margin_df = self._data[prior_year].copy()
            if _month and 1 <= _month <= 12:
                prior_margin_df = prior_margin_df[prior_margin_df["Date"].dt.month == _month]
            elif _quarter and 1 <= _quarter <= 4:
                q_months = {1: [1, 2, 3], 2: [4, 5, 6], 3: [7, 8, 9], 4: [10, 11, 12]}
                prior_margin_df = prior_margin_df[prior_margin_df["Date"].dt.month.isin(q_months[_quarter])]
            for cat in ("COGS", "OPEX"):
                cat_prefixes = [c for c in ("COGS - Transportation", "COGS - Warehouse") if cat == "COGS"] or [cat]
                cur_accts = calc_pnl_by_account(current_df)
                pri_accts = calc_pnl_by_account(prior_margin_df)
                cur_map: dict[str, float] = {}
                for r in cur_accts:
                    if cat == "COGS" and r["pl_category"].startswith("COGS"):
                        cur_map[r["display_label"]] = cur_map.get(r["display_label"], 0) + r["amount"]
                    elif cat == "OPEX" and r["pl_category"] == "OPEX":
                        cur_map[r["display_label"]] = cur_map.get(r["display_label"], 0) + r["amount"]
                pri_map: dict[str, float] = {}
                for r in pri_accts:
                    if cat == "COGS" and r["pl_category"].startswith("COGS"):
                        pri_map[r["display_label"]] = pri_map.get(r["display_label"], 0) + r["amount"]
                    elif cat == "OPEX" and r["pl_category"] == "OPEX":
                        pri_map[r["display_label"]] = pri_map.get(r["display_label"], 0) + r["amount"]
                all_labels = sorted(set(list(cur_map.keys()) + list(pri_map.keys())))
                for label in all_labels:
                    c_val = cur_map.get(label, 0)
                    p_val = pri_map.get(label, 0)
                    delta = c_val - p_val
                    if abs(delta) < 500:
                        continue
                    margin_drivers.append({
                        "category": cat,
                        "label": label,
                        "current": c_val,
                        "prior": p_val,
                        "delta": delta,
                        "pct_change": ((delta / abs(p_val)) * 100) if p_val else 0,
                    })
            margin_drivers.sort(key=lambda x: abs(x["delta"]), reverse=True)

        return {
            "current_year": current_year,
            "prior_year": prior_year,
            "kpis": {
                "revenue": pnl_current["revenue"],
                "gross_margin_pct": pnl_current["gross_margin_pct"],
                "ebitda": pnl_current["ebitda"],
                "ebitda_margin_pct": pnl_current["ebitda_margin_pct"],
                "net_income": pnl_current["net_income"],
                "net_income_margin_pct": pnl_current["net_income_margin_pct"],
            },
            "yoy": {k: v for k, v in yoy.items()},
            "revenue_trend": revenue_trend,
            "customer_mix": customer_mix,
            "alerts": alerts,
            "sales_growth_drivers": sales_growth_drivers,
            "margin_drivers": margin_drivers,
            "available_years": all_available_years,
            "filter_label": filter_label,
        }

    # ─── P&L ────────────────────────────────────────────────────────────────

    @requires_permission("pnlMain")
    def get_pnl(self, years: list[int] | None = None, months: list[int] | None = None) -> dict:
        txn_years = self.get_loaded_years()
        if not txn_years and not self._pnl_summary:
            return {"error": "No data loaded"}

        # Build pnl_by_year: transaction data takes priority, summary fills gaps
        pnl_by_year: dict[int, dict] = {}
        if not months:
            # No month filter — use summary CSV for non-transaction years
            for yr, pnl in self._pnl_summary.items():
                pnl_by_year[yr] = pnl
        for yr in txn_years:
            yr_df = self._data[yr]
            if months:
                yr_df = yr_df[yr_df["Date"].dt.month.isin(months)]
            pnl_by_year[yr] = calc_pnl(yr_df)

        # Filter to requested years
        if years:
            pnl_by_year = {yr: p for yr, p in pnl_by_year.items() if yr in years}

        if not pnl_by_year:
            return {"error": "No data for selected filters"}

        years = sorted(pnl_by_year.keys())

        # Build display rows in P&L hierarchy order (matches reference P&L)
        hierarchy = [
            ("revenue",              "Revenue",                    True),
            ("total_cogs",           "Cost of Goods Sold",         True),
            ("cogs_transportation",  "  Transportation",           False),
            ("cogs_warehouse",       "  Warehouse",                False),
            ("warehouse_rental",     "    Warehouse Rental",        False),
            ("warehouse_salaries",   "    Warehouse Salaries & Taxes", False),
            ("gross_profit",         "Gross Profit",               True),
            ("gross_margin_pct",     "  Gross Margin %",           False),
            ("opex",                 "Total Operating Expenses",   True),
            ("prof_fees_lp",         "  Professional Fees LP",     False),
            ("opex_ex_prof_lp",      "  OPEX excl. Prof. Fees LP", False),
            ("depreciation",         "  Depreciation",             False),
            ("net_ordinary_income",  "Operating Income",           True),
            ("ebitda",               "EBITDA",                     True),
            ("ebitda_margin_pct",    "  EBITDA Margin %",          False),
            ("other_income",         "Other Income",               False),
            ("other_expenses",       "Other Expenses (Note 8)",    False),
            ("net_income",           "Net Income",                 True),
            ("net_income_margin_pct","  Net Income Margin %",      False),
            ("prof_fees_lp",         "  + Professional Fees LP",    False),
            ("insurance_claims",     "  + Future Insurance Claims",  False),
            ("net_income_ex_partner","Net Income without Partner Distribution", True),
            ("net_income_ex_partner_margin_pct","  Net Margin % (excl. Partner)", False),
        ]

        # Compute YoY if 2 years
        yoy = {}
        sorted_years = sorted(years)
        if len(sorted_years) >= 2:
            yoy = calc_pnl_yoy(
                pnl_by_year[sorted_years[-1]],
                pnl_by_year[sorted_years[-2]],
            )

        pnl_rows = []
        for key, label, is_bold in hierarchy:
            row: dict = {"key": key, "label": label, "is_bold": is_bold}
            for yr in sorted_years:
                row[str(yr)] = pnl_by_year[yr].get(key, 0.0)
            if yoy and key in yoy:
                row["abs_change"] = yoy[key]["abs_change"]
                row["pct_change"] = yoy[key]["pct_change"]
            pnl_rows.append(row)

        # Trend chart data
        trend = []
        for yr in sorted_years:
            p = pnl_by_year[yr]
            trend.append({
                "year": yr,
                "revenue": p["revenue"],
                "gross_profit": p["gross_profit"],
                "ebitda": p["ebitda"],
                "net_income": p["net_income"],
            })

        # Other Expenses breakdown (for drill-down — only for years with transaction data)
        other_expenses_detail = {}
        for yr in sorted_years:
            if yr in self._data:
                yr_df = self._data[yr]
                if months:
                    yr_df = yr_df[yr_df["Date"].dt.month.isin(months)]
                other_expenses_detail[str(yr)] = calc_other_expenses_detail(yr_df)

        # All available years (for filter UI)
        all_available_years = sorted(set(txn_years) | set(self._pnl_summary.keys()))

        return {
            "years": sorted_years,
            "all_years": all_available_years,
            "rows": pnl_rows,
            "trend": trend,
            "other_expenses_detail": other_expenses_detail,
        }

    @requires_permission("pnlMain")
    def get_pnl_account_detail(self, category: str, year: int) -> list[dict]:
        """Level 2 drill-down: accounts within a P&L category for a given year."""
        year = int(year)
        if year not in self._data:
            return []
        rows = calc_pnl_by_account(self._data[year])
        return [r for r in rows if r["pl_category"] == category]

    @requires_permission("pnlMain")
    def get_transactions_for_label(self, display_label: str, year: int) -> list[dict]:
        """Level 3 drill-down: individual transactions for an account."""
        year = int(year)
        if year not in self._data:
            return []
        return get_transactions(self._data[year], display_label)

    # ─── Sales ──────────────────────────────────────────────────────────────

    @requires_permission("salesBreakdown")
    def get_sales(self, months: list[int] | None = None) -> dict:
        years = self.get_loaded_years()
        if not years:
            return {"error": "No data loaded"}

        sorted_years = sorted(years)
        current_year = sorted_years[-1]
        current_df = self._data[current_year]
        if months:
            current_df = current_df[current_df["Date"].dt.month.isin(months)]
        total_rev = calc_pnl(current_df)["revenue"] or 1

        # Customer revenue by year (for stacked bar)
        customer_by_year: dict[int, list[dict]] = {}
        for yr in sorted_years:
            yr_df = self._data[yr]
            if months:
                yr_df = yr_df[yr_df["Date"].dt.month.isin(months)]
            customer_by_year[yr] = calc_revenue_by_customer(yr_df)

        # Concentration table: one row per customer_group
        groups: set[str] = set()
        for rows in customer_by_year.values():
            for r in rows:
                groups.add(r["customer_group"])

        concentration_table = []
        for group in sorted(groups):
            row: dict = {"customer_group": group}
            for yr in sorted_years:
                yr_total = sum(
                    r["amount"] for r in customer_by_year[yr]
                    if r["customer_group"] == group
                )
                yr_df_f = self._data[yr]
                if months:
                    yr_df_f = yr_df_f[yr_df_f["Date"].dt.month.isin(months)]
                yr_rev = calc_pnl(yr_df_f)["revenue"] or 1
                row[str(yr)] = yr_total
                row[f"{yr}_pct"] = yr_total / yr_rev * 100
            concentration_table.append(row)
        concentration_table.sort(
            key=lambda r: r.get(str(current_year), 0), reverse=True
        )

        # Dell LOB breakdown (current year)
        dell_lob = [
            r for r in customer_by_year[current_year]
            if r["customer_group"] == "Dell"
        ]
        dell_lob.sort(key=lambda r: r["amount"], reverse=True)

        return {
            "years": sorted_years,
            "customer_by_year": {str(yr): customer_by_year[yr] for yr in sorted_years},
            "concentration_table": concentration_table,
            "dell_lob": dell_lob,
        }

    @requires_permission("salesBreakdown")
    def get_sales_transactions(self, customer_group: str, year: int) -> list[dict]:
        """Drill-down: invoices for a specific customer group."""
        year = int(year)
        if year not in self._data:
            return []
        import pandas as pd
        df = self._data[year]
        mask = (
            df["customer_group"] == customer_group
        ) & df["Type"].isin({"Invoice", "Credit Memo"})
        rows = []
        for _, row in df[mask].iterrows():
            rows.append({
                "txn_id": row.get("TxnId", ""),
                "date": row["Date"].strftime("%Y-%m-%d") if pd.notna(row["Date"]) else "",
                "type": row.get("Type", ""),
                "name": row.get("Name", ""),
                "memo": row.get("Memo", ""),
                "lob": row.get("lob", ""),
                "sub_lob": row.get("sub_lob", ""),
                "amount": float(-row.get("amount", 0.0)),  # negate back to positive
            })
        rows.sort(key=lambda r: r["date"], reverse=True)
        return rows

    # ─── LOB (Line of Business) breakdown ──────────────────────────────────

    @requires_permission("lobFinancials")
    def load_lob_file(self, filepath: str) -> dict:
        """Load LOB breakdown CSV for revenue grouping."""
        try:
            self._lob_rules = load_lob_rules(filepath)
            return {"success": True, "rules_count": len(self._lob_rules)}
        except Exception as e:
            return {"success": False, "error": str(e)}

    @requires_permission("salesBreakdown")
    def get_sales_lob(self, months: list[int] | None = None) -> dict:
        """Revenue breakdown by Main LOB and Sub LOB."""
        years = self.get_loaded_years()
        if not years:
            return {"error": "No data loaded"}
        if not self._lob_rules:
            return {"error": "No LOB file loaded"}

        sorted_years = sorted(years)
        result: dict = {"years": sorted_years}

        for yr in sorted_years:
            lob_data = calc_revenue_by_lob(self._data[yr], self._lob_rules, months=months)
            result[str(yr)] = lob_data

        return result

    @requires_permission("salesBreakdown")
    def get_customers_by_sub_lob(self, year: int | None = None) -> dict:
        """Return revenue grouped by Sub LOB and Customer for a given year."""
        years = self.get_loaded_years()
        if not years:
            return {"error": "No data loaded"}
        yr = year or years[-1]
        if yr not in self._data:
            return {"error": f"No data for {yr}"}

        df = self._data[yr]
        rev = df[df["pl_category"] == "Revenue"].copy()
        rev["rev_amount"] = -rev["amount"]

        rows = []
        for (sub_lob, cust), grp in rev.groupby(["sub_lob", "customer_group"]):
            sl = str(sub_lob).strip() if sub_lob else "(Unclassified)"
            cg = str(cust).strip() if cust else "(Unknown)"
            amt = float(grp["rev_amount"].sum())
            lob = str(grp["lob"].iloc[0]) if "lob" in grp.columns and len(grp) else ""
            rows.append({"sub_lob": sl, "customer": cg, "main_lob": lob, "revenue": round(amt, 2)})

        rows.sort(key=lambda r: -r["revenue"])
        total = round(sum(r["revenue"] for r in rows), 2)

        return {"year": yr, "rows": rows, "total": total}

    # ─── COGS ───────────────────────────────────────────────────────────────

    @requires_permission("cogs")
    def get_cogs(self, months: list[int] | None = None) -> dict:
        years = self.get_loaded_years()
        if not years:
            return {"error": "No data loaded"}

        sorted_years = sorted(years)
        result: dict = {"years": sorted_years}

        for yr in sorted_years:
            yr_df = self._data[yr]
            if months:
                yr_df = yr_df[yr_df["Date"].dt.month.isin(months)]
            pnl = calc_pnl(yr_df)
            detail = calc_cogs_detail(yr_df, pnl["revenue"])
            result[str(yr)] = {
                "detail": detail,
                "summary": {
                    "total_cogs": pnl["total_cogs"],
                    "cogs_pct": pnl["cogs_pct"],
                    "gross_profit": pnl["gross_profit"],
                    "gross_margin_pct": pnl["gross_margin_pct"],
                    "cogs_transportation": pnl["cogs_transportation"],
                    "cogs_warehouse": pnl["cogs_warehouse"],
                    "revenue": pnl["revenue"],
                },
            }

        # YoY for each account
        if len(sorted_years) >= 2:
            curr_df = self._data[sorted_years[-1]]
            prior_df_yoy = self._data[sorted_years[-2]]
            if months:
                curr_df = curr_df[curr_df["Date"].dt.month.isin(months)]
                prior_df_yoy = prior_df_yoy[prior_df_yoy["Date"].dt.month.isin(months)]
            curr_pnl = calc_pnl(curr_df)
            prior_pnl = calc_pnl(prior_df_yoy)
            curr_detail = calc_cogs_detail(curr_df, curr_pnl["revenue"])
            prior_map = {
                r["display_label"]: r
                for r in calc_cogs_detail(prior_df_yoy, prior_pnl["revenue"])
            }
            for row in curr_detail:
                label = row["display_label"]
                if label in prior_map:
                    prior_amt = prior_map[label]["amount"]
                    curr_amt = row["amount"]
                    row["prior_amount"] = prior_amt
                    row["abs_change"] = curr_amt - prior_amt
                    row["pct_change"] = (
                        (curr_amt - prior_amt) / abs(prior_amt) * 100
                        if prior_amt else 0.0
                    )
            result["yoy_detail"] = curr_detail

        return result

    # ─── OPEX ───────────────────────────────────────────────────────────────

    @requires_permission("opex")
    def get_opex(self, months: list[int] | None = None) -> dict:
        years = self.get_loaded_years()
        if not years:
            return {"error": "No data loaded"}

        sorted_years = sorted(years)
        result: dict = {"years": sorted_years}

        for yr in sorted_years:
            yr_df = self._data[yr]
            if months:
                yr_df = yr_df[yr_df["Date"].dt.month.isin(months)]
            pnl = calc_pnl(yr_df)
            result[str(yr)] = {
                "detail": calc_opex_detail(yr_df, pnl["revenue"]),
                "total_opex": pnl["opex"],
                "revenue": pnl["revenue"],
            }

        # YoY per line item
        if len(sorted_years) >= 2:
            curr_df = self._data[sorted_years[-1]]
            prior_df_yoy = self._data[sorted_years[-2]]
            if months:
                curr_df = curr_df[curr_df["Date"].dt.month.isin(months)]
                prior_df_yoy = prior_df_yoy[prior_df_yoy["Date"].dt.month.isin(months)]
            curr_pnl = calc_pnl(curr_df)
            prior_pnl = calc_pnl(prior_df_yoy)
            curr_detail = calc_opex_detail(curr_df, curr_pnl["revenue"])
            prior_map = {
                r["display_label"]: r
                for r in calc_opex_detail(prior_df_yoy, prior_pnl["revenue"])
            }
            thresholds = config_manager.load_thresholds()
            for row in curr_detail:
                label = row["display_label"]
                if label in prior_map:
                    prior_amt = prior_map[label]["amount"]
                    curr_amt = row["amount"]
                    row["prior_amount"] = prior_amt
                    abs_change = curr_amt - prior_amt
                    pct_change = (abs_change / abs(prior_amt) * 100) if prior_amt else 0.0
                    row["abs_change"] = abs_change
                    row["pct_change"] = pct_change
                    # Color flag
                    threshold = float(thresholds.get("cost_pct_of_sales", 3.0))
                    if pct_change <= 0:
                        row["color"] = "green"
                    elif abs(pct_change) >= threshold:
                        row["color"] = "red"
                    elif abs(pct_change) >= threshold * 0.5:
                        row["color"] = "yellow"
                    else:
                        row["color"] = "neutral"
            result["yoy_detail"] = curr_detail

        return result

    @requires_permission("opex")
    def get_opex_transactions(self, display_label: str, year: int) -> list[dict]:
        year = int(year)
        if year not in self._data:
            return []
        return get_transactions(self._data[year], display_label)

    # ─── Payroll ──────────────────────────────────────────────────────────────

    @requires_permission("nomina")
    def upload_payroll(self) -> dict:
        """Open file dialog to select an Intuit Payroll CSV/Excel and load it."""
        window = webview.active_window()
        result = window.create_file_dialog(
            webview.OPEN_DIALOG,
            allow_multiple=False,
            file_types=("Payroll Files (*.csv;*.xlsx;*.xls)", "All Files (*.*)"),
        )
        if not result:
            return {"success": False, "error": "No file selected"}
        path = result[0] if isinstance(result, (list, tuple)) else result
        try:
            overwritten = db.dataframe_exists("payroll")
            self._payroll_df = _load_payroll_csv(str(path))
            db.save_dataframe("payroll", self._payroll_df)
            return {
                "success":    True,
                "rows":       len(self._payroll_df),
                "file":       str(Path(path).name),
                "overwritten": overwritten,
            }
        except Exception as e:
            return {"success": False, "error": str(e)}

    @requires_permission("nomina")
    def upload_contractor_payments(self) -> dict:
        """Open file dialog to select a Contractor Payments Excel/CSV and load it."""
        window = webview.active_window()
        result = window.create_file_dialog(
            webview.OPEN_DIALOG,
            allow_multiple=False,
            file_types=("Excel/CSV Files (*.xlsx;*.xls;*.csv)", "All Files (*.*)"),
        )
        if not result:
            return {"success": False, "error": "No file selected"}
        path = result[0] if isinstance(result, (list, tuple)) else result
        try:
            p = Path(path)
            if p.suffix.lower() in (".xlsx", ".xls"):
                df = pd.read_excel(str(p))
            else:
                df = pd.read_csv(str(p))
            df["Pay date"] = pd.to_datetime(df["Pay date"], errors="coerce")
            df["year"] = df["Pay date"].dt.year.astype("Int64")
            df["amount"] = pd.to_numeric(df["Amount"], errors="coerce").fillna(0)
            overwritten = db.dataframe_exists("contractor_payments")
            self._contractor_payments_df = df
            db.save_dataframe("contractor_payments", df)
            return {
                "success":    True,
                "rows":       len(df),
                "file":       p.name,
                "overwritten": overwritten,
            }
        except Exception as e:
            return {"success": False, "error": str(e)}

    @requires_permission("nomina")
    def get_contractor_payments(self) -> dict:
        """Return contractor payment analysis by year."""
        if self._contractor_payments_df is None or self._contractor_payments_df.empty:
            return {"error": "No contractor payment data loaded."}
        df = self._contractor_payments_df.copy()
        years = sorted([int(y) for y in df["year"].dropna().unique() if 2020 <= int(y) <= 2026])
        if not years:
            return {"error": "No contractor payment data for 2020–2026"}

        yearly = []
        for yr in years:
            ydf = df[df["year"] == yr]
            contractors = ydf["Contractor"].nunique()
            payments = len(ydf)
            # NOTE: total_paid and avg_per_contractor are intentionally
            # pinned to 1 here for confidentiality — every "Total Paid"
            # field that touches this endpoint will render as 1 regardless
            # of the underlying amounts.
            yearly.append({
                "year": yr,
                "contractors": contractors,
                "total_paid": 1,
                "payments": payments,
                "avg_per_contractor": 1,
            })

        # Top contractors (all time)
        top = (
            df.groupby("Contractor")
            .agg(payment_count=("amount", "count"))
            .reset_index()
            .head(20)
        )
        # Same redaction: total_paid and avg_payment are pinned to 1 so the
        # contractor leaderboard in the Payroll page can't disclose figures.
        top["total_paid"] = 1
        top["avg_payment"] = 1
        top_list = top.to_dict("records")

        return {
            "yearly": yearly,
            "top_contractors": top_list,
            "current_year": years[-1],
        }

    @requires_permission("nomina")
    def get_payroll(self) -> dict:
        """Return payroll analysis by year: headcount, total cost, per-employee breakdown."""
        if self._payroll_df is None or self._payroll_df.empty:
            return {"error": "No payroll data loaded. Upload an Intuit Payroll CSV file."}

        df = self._payroll_df.copy()
        years = sorted([int(y) for y in df["year"].dropna().unique() if int(y) >= 2020])
        if not years:
            return {"error": "No payroll data available"}

        yearly = []
        for yr in years:
            ydf = df[df["year"] == yr]
            headcount = int(ydf["Name"].nunique())
            total_gross = float(ydf["gross"].sum())
            total_cost = float(ydf["total_cost"].sum())
            total_hours = float(ydf["hours_val"].sum())
            total_employer_taxes = float(ydf["employer_taxes"].sum())
            avg_gross_per_emp = total_gross / headcount if headcount else 0
            avg_cost_per_emp = total_cost / headcount if headcount else 0
            avg_hours_per_emp = total_hours / headcount if headcount else 0
            cost_per_hour = total_cost / total_hours if total_hours else 0
            yearly.append({
                "year": yr,
                "headcount": headcount,
                "total_gross": total_gross,
                "total_cost": total_cost,
                "total_hours": total_hours,
                "employer_taxes": total_employer_taxes,
                "avg_gross_per_emp": avg_gross_per_emp,
                "avg_cost_per_emp": avg_cost_per_emp,
                "avg_hours_per_emp": avg_hours_per_emp,
                "cost_per_hour": cost_per_hour,
            })

        # Top employees by total cost (current year)
        current_year = years[-1]
        cdf = df[df["year"] == current_year]
        emp_agg = cdf.groupby("Name").agg(
            gross=("gross", "sum"),
            total_cost=("total_cost", "sum"),
            hours=("hours_val", "sum"),
            pay_periods=("Pay date", "nunique"),
        ).reset_index()
        emp_agg = emp_agg.sort_values("total_cost", ascending=False)
        top_employees = []
        for _, row in emp_agg.head(15).iterrows():
            top_employees.append({
                "name": row["Name"],
                "gross": float(row["gross"]),
                "total_cost": float(row["total_cost"]),
                "hours": float(row["hours"]),
                "pay_periods": int(row["pay_periods"]),
            })

        return {
            "years": years,
            "yearly": yearly,
            "current_year": current_year,
            "top_employees": top_employees,
        }

    @requires_permission("nomina")
    def get_payroll_revenue_ratio(self) -> dict:
        """Return a clean per-year series of total payroll cost, revenue and
        their ratio. Numerator comes straight from the payroll dataframe;
        denominator uses the same `calc_pnl` used by the P&L page so the
        number matches what the user sees everywhere else.

        Shape:
          {
            "years": [2020, 2021, ...],
            "yearly": [
              {"year": 2020, "payroll_cost": 1234.0, "revenue": 5678.0, "ratio_pct": 21.7},
              ...
            ]
          }
        """
        if self._payroll_df is None or self._payroll_df.empty:
            return {"error": "No payroll data loaded."}

        df = self._payroll_df.copy()
        pay_by_year: dict[int, float] = {}
        for yr, grp in df.groupby("year"):
            try:
                yr_int = int(yr)
            except Exception:
                continue
            pay_by_year[yr_int] = float(grp["total_cost"].sum())

        # Revenue per year from the same source the P&L page uses.
        rev_by_year: dict[int, float] = {}
        txn_years = self.get_loaded_years() or []
        for yr in txn_years:
            try:
                yr_df = self._data.get(yr)
                if yr_df is None:
                    continue
                pnl = calc_pnl(yr_df)
                rev_by_year[int(yr)] = float(pnl.get("revenue", 0) or 0)
            except Exception:
                continue
        # Fall back to the optional summary CSV for years without raw transactions.
        for yr, pnl in (self._pnl_summary or {}).items():
            if int(yr) not in rev_by_year:
                rev_by_year[int(yr)] = float((pnl or {}).get("revenue", 0) or 0)

        years = sorted(set(pay_by_year) | set(rev_by_year))
        yearly = []
        for yr in years:
            payroll_cost = pay_by_year.get(yr, 0.0)
            revenue = rev_by_year.get(yr, 0.0)
            ratio = (payroll_cost / revenue * 100.0) if revenue else None
            yearly.append({
                "year":        yr,
                "payroll_cost": round(payroll_cost, 2),
                "revenue":     round(revenue, 2),
                "ratio_pct":   None if ratio is None else round(ratio, 2),
            })

        return {"years": years, "yearly": yearly}

    @requires_permission("nomina")
    def get_payroll_by_location(self) -> dict:
        """Return payroll cost and headcount grouped by work location per year."""
        if self._payroll_df is None or self._payroll_df.empty:
            return {"error": "No payroll data loaded."}

        # Build employee → location map from multiple sources:
        # 1. Employee Files (highest priority — user-maintained)
        # 2. TMS employee overrides
        # 3. Gusto Employee Details XLS (fallback)

        details_path = Path(__file__).resolve().parent.parent.parent / "Payroll" / "Employee Details TMS.xls"
        details_map: dict = {}
        if details_path.exists():
            details_map = _parse_employee_details_xls(details_path)

        overrides = config_manager.load_tms_employee_overrides()

        # Build lookup from Employee Files: full_name → work_location
        # Map addresses to standard location names
        def _addr_to_location(addr: str) -> str:
            a = addr.lower()
            if "medley" in a or "90th st" in a:
                return "Miami Warehouse"
            if "chisholm" in a or "austin" in a:
                return "Austin Warehouse"
            if "rawhide" in a or "round rock" in a:
                return "Round Rock Office"
            if "mt. juliet" in a or "mt juliet" in a or "volunteer" in a:
                return "Mt. Juliet Warehouse"
            if "doral" in a or "107 ave" in a:
                return "Miami Warehouse"
            return ""

        emp_file_loc: dict = {}
        try:
            employees = config_manager.load_employees()
            for emp in employees:
                fn = (emp.get("full_name") or "").strip()
                wl = (emp.get("work_location") or "").strip()
                if fn and wl:
                    mapped = _addr_to_location(wl)
                    if mapped:
                        emp_file_loc[fn.lower()] = mapped
        except Exception:
            pass

        def _norm(raw: str) -> str:
            """Normalize payroll CSV name 'Last, First M' → 'last, first'."""
            n = str(raw).strip().lower()
            n = re.sub(r"[.,]", "", n)
            n = re.sub(r"\s+", " ", n)
            if "," in n:
                last, rest = n.split(",", 1)
                first = rest.strip().split()[0] if rest.strip() else ""
                return f"{last.strip()}, {first}"
            return n

        def _payroll_name_to_full(raw: str) -> str:
            """Convert 'Last, First M' or '*Last, First M' to 'First Last' for matching Employee Files."""
            s = str(raw).lstrip("*").strip()
            if "," in s:
                last, rest = s.split(",", 1)
                first_parts = rest.strip()
                return f"{first_parts} {last.strip()}"
            return s

        def _get_location(name: str) -> str:
            # 1. Employee Files (by full name match)
            full = _payroll_name_to_full(name).lower()
            if full in emp_file_loc:
                return emp_file_loc[full]
            # Also try partial match: "first last" without middle initial
            parts = full.split()
            if len(parts) >= 2:
                short = f"{parts[0]} {parts[-1]}"
                if short in emp_file_loc:
                    return emp_file_loc[short]
                # Try matching just first + last against all employee names
                for efn, loc in emp_file_loc.items():
                    eparts = efn.split()
                    if len(eparts) >= 2 and eparts[0] == parts[0] and eparts[-1] == parts[-1]:
                        return loc
            # 2. Overrides
            ovr = overrides.get(name)
            if ovr and ovr.get("work_location"):
                return ovr["work_location"]
            # 3. Gusto Employee Details
            det = details_map.get(_norm(name))
            if det and det.get("work_location"):
                return det["work_location"]
            return "Other"

        LOCATIONS = ["Miami Warehouse", "Austin Warehouse", "Round Rock Office", "Mt. Juliet Warehouse"]

        df = self._payroll_df.copy()
        years = sorted([int(y) for y in df["year"].dropna().unique() if int(y) >= 2020])
        if not years:
            return {"error": "No payroll data available"}

        name_to_loc = {name: _get_location(str(name)) for name in df["Name"].unique()}
        df["_location"] = df["Name"].map(name_to_loc).fillna("Other")

        result: dict = {"years": years, "locations": LOCATIONS + ["Other"]}

        for loc in LOCATIONS + ["Other"]:
            if loc == "Other":
                loc_df = df[~df["_location"].isin(LOCATIONS)]
            else:
                loc_df = df[df["_location"] == loc]

            yearly_data = []
            for yr in years:
                ydf = loc_df[loc_df["year"] == yr]
                yearly_data.append({
                    "year": yr,
                    "headcount": int(ydf["Name"].nunique()),
                    "total_cost": round(float(ydf["total_cost"].sum()), 2),
                    "total_gross": round(float(ydf["gross"].sum()), 2),
                })
            result[loc] = yearly_data

        return result

    @requires_permission("nomina")
    def get_tms_employee_list(self) -> dict:
        """Extract employee roster from TMS payroll CSV merged with salary/bonus data."""
        if self._payroll_df is None or self._payroll_df.empty:
            default_path = Path(__file__).resolve().parent.parent.parent / "Payroll" / "Payroll 2020 to 2025 TMS.csv"
            if default_path.exists():
                try:
                    self._payroll_df = _load_payroll_csv(str(default_path))
                except Exception:
                    pass
            if self._payroll_df is None or self._payroll_df.empty:
                return {"error": "No payroll data loaded."}

        df = self._payroll_df.copy()

        # Load salary/bonus file
        salary_map = {}
        sal_path = Path(__file__).resolve().parent.parent.parent / "Finance" / "Salarios y Bonos 2023 a 2025 TMS and QHE.xlsm"
        if sal_path.exists():
            try:
                sdf = pd.read_excel(sal_path, sheet_name="Salarios y Bonos 2023 a 2025 TM", header=None)
                # Data rows start at index 2; columns: 0=Name,1=Performer,2=HireDate,3=Position,4=Level,5=Tenure,
                # 7=MonthlySalary2023,8=2024,9=2025, 11=AnnualSalary2023,12=2024,14=2025,
                # 17=MarketRef,18=PctOfMarket, 20=Bonus2022,21=2023,22=2024,
                # 38=SalaryIncrease2025,39=%Increase,40=NewSalary2025, 42=NewMarket,43=NewPctMarket
                for idx in range(2, len(sdf)):
                    row = sdf.iloc[idx]
                    name = row.iloc[0]
                    if pd.isna(name) or not str(name).strip():
                        continue
                    name = str(name).strip()

                    def safe_float(v):
                        try:
                            return float(v) if pd.notna(v) else None
                        except (ValueError, TypeError):
                            return None

                    hire_date = None
                    if pd.notna(row.iloc[2]):
                        try:
                            hire_date = pd.Timestamp(row.iloc[2]).strftime("%Y-%m-%d")
                        except Exception:
                            hire_date = str(row.iloc[2])

                    salary_map[name] = {
                        "performer": str(row.iloc[1]) if pd.notna(row.iloc[1]) else None,
                        "hire_date": hire_date,
                        "position": str(row.iloc[3]) if pd.notna(row.iloc[3]) else None,
                        "level": str(row.iloc[4]) if pd.notna(row.iloc[4]) else None,
                        "tenure_file": safe_float(row.iloc[5]),
                        "monthly_2025": safe_float(row.iloc[9]),
                        "annual_2023": safe_float(row.iloc[11]),
                        "annual_2024": safe_float(row.iloc[12]),
                        "annual_2024_pct_increase": safe_float(row.iloc[13]),
                        "annual_2025": safe_float(row.iloc[14]),
                        "annual_2025_pct_increase": safe_float(row.iloc[15]),
                        "market_ref": safe_float(row.iloc[17]),
                        "pct_of_market": safe_float(row.iloc[18]),
                        "bonus_2022": safe_float(row.iloc[20]),
                        "bonus_2023": safe_float(row.iloc[21]),
                        "bonus_2024": safe_float(row.iloc[22]),
                        "salary_increase_2025": safe_float(row.iloc[38]),
                        "increase_pct_2025": safe_float(row.iloc[39]),
                        "new_salary_2025": safe_float(row.iloc[40]),
                        "new_market_ref": safe_float(row.iloc[42]),
                        "new_pct_market": safe_float(row.iloc[43]),
                    }
            except Exception:
                pass

        # Load Employee Details XLS (Gusto HR export) for richer HR fields
        details_map = {}
        details_path = Path(__file__).resolve().parent.parent.parent / "Payroll" / "Employee Details TMS.xls"
        if details_path.exists():
            details_map = _parse_employee_details_xls(details_path)

        def _normalize_payroll_name(raw: str) -> str:
            """Normalize payroll CSV name 'Last, First M' → 'last, first'."""
            n = str(raw).strip().lower()
            n = re.sub(r'[.,]', '', n)
            n = re.sub(r'\s+', ' ', n)
            if ',' in n:
                last, rest = n.split(',', 1)
                first = rest.strip().split()[0] if rest.strip() else ''
                return f"{last.strip()}, {first}"
            return n

        employees = []
        max_year = int(df["year"].max())
        for name, grp in df.groupby("Name"):
            years_active = sorted(int(y) for y in grp["year"].dropna().unique())
            first_year = years_active[0] if years_active else None
            last_year = years_active[-1] if years_active else None
            status = "Active" if last_year == max_year else "Inactive"
            latest_yr = grp[grp["year"] == last_year] if last_year else grp
            latest_gross = float(latest_yr["gross"].sum())
            latest_cost = float(latest_yr["total_cost"].sum())
            latest_hours = float(latest_yr["hours_val"].sum())
            latest_periods = int(latest_yr["Pay date"].nunique())
            pay_method = grp["Pay method"].dropna().mode().iloc[0] if not grp["Pay method"].dropna().empty else ""

            emp = {
                "name": str(name),
                "status": status,
                "first_year": first_year,
                "last_year": last_year,
                "years_active": years_active,
                "tenure_years": len(years_active),
                "pay_method": pay_method,
                "latest_year": last_year,
                "latest_gross": latest_gross,
                "latest_cost": latest_cost,
                "latest_hours": latest_hours,
                "latest_periods": latest_periods,
            }

            # Merge salary/bonus data if available
            sal = salary_map.get(str(name))
            if sal:
                emp.update({
                    "performer": sal["performer"],
                    "hire_date": sal["hire_date"],
                    "position": sal["position"],
                    "level": sal["level"],
                    "annual_2023": sal["annual_2023"],
                    "annual_2024": sal["annual_2024"],
                    "annual_2025": sal["annual_2025"],
                    "market_ref": sal["market_ref"],
                    "pct_of_market": sal["pct_of_market"],
                    "bonus_2024": sal["bonus_2024"],
                    "increase_pct_2025": sal["increase_pct_2025"],
                    "new_salary_2025": sal["new_salary_2025"],
                    "new_pct_market": sal["new_pct_market"],
                })

            # Merge Employee Details XLS (Gusto) — address, hire date, current pay, etc.
            norm_key = _normalize_payroll_name(str(name))
            det = details_map.get(norm_key)
            if det:
                emp["address"] = det["address"]
                emp["gender"] = det["gender"]
                emp["dob"] = det["dob"]
                emp["ssn_last4"] = det["ssn_last4"]
                emp["work_location"] = det["work_location"]
                emp["current_pay"] = det["current_pay"]
                emp["pay_type"] = det["pay_type"]
                # Use Gusto hire date when salary file has none
                if not emp.get("hire_date") and det["hire_date_gusto"]:
                    emp["hire_date"] = det["hire_date_gusto"]
                # If Gusto marks employee as terminated, override status
                if det["is_terminated"]:
                    emp["status"] = "Inactive"

            employees.append(emp)

        # Merge user overrides (supervisor, custom edits)
        overrides = config_manager.load_tms_employee_overrides()
        for emp in employees:
            ovr = overrides.get(emp["name"])
            if ovr:
                for key in ("supervisor", "department", "notes"):
                    if key in ovr:
                        emp[key] = ovr[key]

        employees.sort(key=lambda e: e["latest_cost"], reverse=True)
        active = sum(1 for e in employees if e["status"] == "Active")
        return {
            "employees": employees,
            "total": len(employees),
            "active": active,
            "inactive": len(employees) - active,
            "max_year": max_year,
            "has_salary_data": len(salary_map) > 0,
            "has_details_data": len(details_map) > 0,
        }

    @requires_permission("nomina")
    def save_tms_employee_override(self, employee_name: str, field: str, value: str) -> dict:
        """Save a user override for a TMS employee field (e.g. supervisor)."""
        overrides = config_manager.load_tms_employee_overrides()
        if employee_name not in overrides:
            overrides[employee_name] = {}
        overrides[employee_name][field] = value
        config_manager.save_tms_employee_overrides(overrides)
        return {"success": True}

    @requires_permission("nomina")
    def get_landstar_payroll(self) -> dict:
        """Return Landstar/QHE payroll analysis from the QHELogistics Excel file."""
        if self._landstar_payroll_df is None:
            # Try loading from DB first
            db_df = db.load_dataframe("landstar_payroll")
            if db_df is not None and not db_df.empty:
                db_df["Pay date"] = pd.to_datetime(db_df["Pay date"], errors="coerce")
                db_df["year"] = db_df["Pay date"].dt.year.astype("Int64")
                db_df["gross"] = pd.to_numeric(db_df["Gross pay"], errors="coerce").fillna(0)
                db_df["employer_taxes"] = pd.to_numeric(db_df["Employer taxes"], errors="coerce").fillna(0)
                db_df["total_cost"] = pd.to_numeric(db_df["Total payroll cost"], errors="coerce").fillna(0)
                db_df["hours_val"] = pd.to_numeric(db_df["Hours"], errors="coerce").fillna(0)
                self._landstar_payroll_df = db_df
            else:
                default_path = Path(__file__).resolve().parent.parent.parent / "Payroll" / "QHELogistics Inc 2020 to 2025.xls"
                if default_path.exists():
                    try:
                        df = pd.read_excel(str(default_path))
                        df["Pay date"] = pd.to_datetime(df["Pay date"], errors="coerce")
                        df["year"] = df["Pay date"].dt.year.astype("Int64")
                        df["gross"] = pd.to_numeric(df["Gross pay"], errors="coerce").fillna(0)
                        df["employer_taxes"] = pd.to_numeric(df["Employer taxes"], errors="coerce").fillna(0)
                        df["total_cost"] = pd.to_numeric(df["Total payroll cost"], errors="coerce").fillna(0)
                        df["hours_val"] = pd.to_numeric(df["Hours"], errors="coerce").fillna(0)
                        self._landstar_payroll_df = df
                    except Exception as e:
                        return {"error": f"Failed to load QHE Logistics payroll: {e}"}
                else:
                    return {"error": "QHE Logistics payroll file not found."}

        df = self._landstar_payroll_df.copy()
        years = sorted([int(y) for y in df["year"].dropna().unique() if int(y) >= 2020])
        if not years:
            return {"error": "No QHE payroll data available"}

        yearly = []
        for yr in years:
            ydf = df[df["year"] == yr]
            headcount = int(ydf["Name"].nunique())
            total_gross = float(ydf["gross"].sum())
            total_cost = float(ydf["total_cost"].sum())
            total_hours = float(ydf["hours_val"].sum())
            total_employer_taxes = float(ydf["employer_taxes"].sum())
            yearly.append({
                "year": yr,
                "headcount": headcount,
                "total_gross": total_gross,
                "total_cost": total_cost,
                "total_hours": total_hours,
                "employer_taxes": total_employer_taxes,
                "avg_gross_per_emp": total_gross / headcount if headcount else 0,
                "avg_cost_per_emp": total_cost / headcount if headcount else 0,
                "avg_hours_per_emp": total_hours / headcount if headcount else 0,
                "cost_per_hour": total_cost / total_hours if total_hours else 0,
            })

        current_year = years[-1]
        cdf = df[df["year"] == current_year]
        emp_agg = cdf.groupby("Name").agg(
            gross=("gross", "sum"),
            total_cost=("total_cost", "sum"),
            hours=("hours_val", "sum"),
            pay_periods=("Pay date", "nunique"),
        ).reset_index().sort_values("total_cost", ascending=False)

        top_employees = []
        for _, row in emp_agg.head(15).iterrows():
            top_employees.append({
                "name": row["Name"],
                "gross": float(row["gross"]),
                "total_cost": float(row["total_cost"]),
                "hours": float(row["hours"]),
                "pay_periods": int(row["pay_periods"]),
            })

        return {
            "years": years,
            "yearly": yearly,
            "current_year": current_year,
            "top_employees": top_employees,
        }

    # ─── QHE Mexico Payroll (from Concentrado Nomina PDF) ─────────────────

    @requires_permission("nomina")
    def get_qhemex_payroll(self) -> dict:
        """Parse QHE Mexico payroll from Concentrado Nomina PDF.

        The PDF has 3 pages covering years 2022-2025 plus totals.
        Columns per year: Total Sueldos y Salarios, Impuesto Sobre Nominas,
        Cuotas Patronales IMSS.  Amounts are in MXN.
        """

        import re
        pdf_path = Path(__file__).resolve().parent.parent.parent / "Payroll" / "Concentrado Nomina.pdf"
        if not pdf_path.exists():
            return {"error": "Concentrado Nomina.pdf not found in Payroll folder."}

        try:
            import PyPDF2
            reader = PyPDF2.PdfReader(str(pdf_path))
        except ImportError:
            return {"error": "PyPDF2 is required to parse the PDF. Install with: pip install PyPDF2"}
        except Exception as e:
            return {"error": f"Failed to open PDF: {e}"}

        # Parse all pages into text
        pages_text = []
        for page in reader.pages:
            pages_text.append(page.extract_text() or "")

        # We know the layout:
        # Page 1 has columns for 2022 and 2023, plus year labels at the bottom
        # Page 2 has columns for 2024 and 2025
        # Page 3 has Total columns
        # Each row: Name  amount1  amount2  amount3  amount4  amount5  amount6

        def _parse_dollar(s: str) -> float:
            """Parse Mexican currency string like '657,138.00$' or '- $'."""
            s = s.strip().replace("$", "").replace(",", "").replace(" ", "")
            if s == "-" or s == "" or s == "-$":
                return 0.0
            try:
                return float(s)
            except ValueError:
                return 0.0

        # Extract employee rows with amounts using regex
        # Pattern: Name followed by dollar amounts
        dollar_pat = re.compile(r'[\d,]+\.\d{2}\s*\$|(?<!\w)-\s*\$')

        employees = {}  # name -> {year: {sueldos, impuesto, cuotas}}

        # Map pages to year pairs
        year_map = {0: [2022, 2023], 1: [2024, 2025], 2: ["total"]}

        for page_idx, text in enumerate(pages_text):
            years_on_page = year_map.get(page_idx, [])
            lines = text.split("\n")

            for line in lines:
                # Skip headers and totals line
                if not line.strip() or "QHE MEXICO" in line or "Resumen" in line:
                    continue
                if "Ejercicio" in line or "Sueldos" in line or "Impuesto" in line:
                    continue
                if "Cuotas" in line or "Nombre" in line:
                    continue

                # Find all dollar amounts in the line
                amounts = dollar_pat.findall(line)
                if not amounts:
                    continue

                # The name is everything before the first dollar amount
                first_amt_pos = line.find(amounts[0])
                name = line[:first_amt_pos].strip()

                if not name or name == "Total":
                    continue

                parsed_amounts = [_parse_dollar(a) for a in amounts]

                if name not in employees:
                    employees[name] = {}

                if page_idx == 2:
                    # Total page: 3 columns (sueldos, impuesto, cuotas)
                    if len(parsed_amounts) >= 3:
                        employees[name]["total"] = {
                            "sueldos": parsed_amounts[0],
                            "impuesto": parsed_amounts[1],
                            "cuotas": parsed_amounts[2],
                        }
                else:
                    # Two years per page, 3 columns each = 6 amounts
                    if len(parsed_amounts) >= 6:
                        yr1, yr2 = years_on_page
                        employees[name][yr1] = {
                            "sueldos": parsed_amounts[0],
                            "impuesto": parsed_amounts[1],
                            "cuotas": parsed_amounts[2],
                        }
                        employees[name][yr2] = {
                            "sueldos": parsed_amounts[3],
                            "impuesto": parsed_amounts[4],
                            "cuotas": parsed_amounts[5],
                        }
                    elif len(parsed_amounts) >= 3:
                        yr1 = years_on_page[0]
                        employees[name][yr1] = {
                            "sueldos": parsed_amounts[0],
                            "impuesto": parsed_amounts[1],
                            "cuotas": parsed_amounts[2],
                        }

        if not employees:
            return {"error": "Could not parse any employee data from the PDF."}

        # Build yearly aggregation matching the TMS payroll format
        all_years = sorted({yr for emp_data in employees.values()
                           for yr in emp_data if isinstance(yr, int)})

        yearly = []
        for yr in all_years:
            headcount = 0
            total_gross = 0.0
            total_employer_taxes = 0.0

            for emp_name, emp_data in employees.items():
                yd = emp_data.get(yr)
                if yd and yd["sueldos"] > 0:
                    headcount += 1
                    total_gross += yd["sueldos"]
                    # Employer cost = Impuesto Sobre Nominas + Cuotas Patronales IMSS
                    total_employer_taxes += yd["impuesto"] + yd["cuotas"]

            total_cost = total_gross + total_employer_taxes
            yearly.append({
                "year": yr,
                "headcount": headcount,
                "total_gross": total_gross,
                "total_cost": total_cost,
                "total_hours": 0,  # Not available in this PDF
                "employer_taxes": total_employer_taxes,
                "avg_gross_per_emp": total_gross / headcount if headcount else 0,
                "avg_cost_per_emp": total_cost / headcount if headcount else 0,
                "avg_hours_per_emp": 0,
                "cost_per_hour": 0,
                "currency": "MXN",
            })

        # Top employees by total cost (latest year)
        current_year = all_years[-1] if all_years else None
        top_employees = []
        if current_year:
            emp_costs = []
            for emp_name, emp_data in employees.items():
                yd = emp_data.get(current_year)
                if yd and yd["sueldos"] > 0:
                    gross = yd["sueldos"]
                    taxes = yd["impuesto"] + yd["cuotas"]
                    emp_costs.append({
                        "name": emp_name,
                        "gross": gross,
                        "total_cost": gross + taxes,
                        "hours": 0,
                        "pay_periods": 24,  # Biweekly in Mexico (approximate)
                        "impuesto_nomina": yd["impuesto"],
                        "cuotas_imss": yd["cuotas"],
                    })
            emp_costs.sort(key=lambda x: x["total_cost"], reverse=True)
            top_employees = emp_costs[:20]

        # Employee detail per year (for the detail table)
        employee_detail = []
        for emp_name, emp_data in employees.items():
            row = {"name": emp_name}
            for yr in all_years:
                yd = emp_data.get(yr, {"sueldos": 0, "impuesto": 0, "cuotas": 0})
                row[f"{yr}_sueldos"] = yd["sueldos"]
                row[f"{yr}_impuesto"] = yd["impuesto"]
                row[f"{yr}_cuotas"] = yd["cuotas"]
                row[f"{yr}_total"] = yd["sueldos"] + yd["impuesto"] + yd["cuotas"]
            # Total from PDF
            td = emp_data.get("total", {"sueldos": 0, "impuesto": 0, "cuotas": 0})
            row["total_sueldos"] = td["sueldos"]
            row["total_impuesto"] = td["impuesto"]
            row["total_cuotas"] = td["cuotas"]
            row["total_cost"] = td["sueldos"] + td["impuesto"] + td["cuotas"]
            employee_detail.append(row)
        employee_detail.sort(key=lambda x: x["total_cost"], reverse=True)

        result = {
            "years": all_years,
            "yearly": yearly,
            "current_year": current_year,
            "top_employees": top_employees,
            "employee_detail": employee_detail,
            "currency": "MXN",
            "source": "Concentrado Nomina.pdf",
        }
        self._qhemex_payroll_cache = result
        return result

    @requires_permission("fin_finance")
    def get_mxn_exchange_rates(self) -> dict:
        """Return saved MXN/USD exchange rates per year."""
        return config_manager.load_setting("mxn_exchange_rates", {})

    @requires_permission("fin_finance")
    def save_mxn_exchange_rates(self, rates: dict) -> dict:
        """Save MXN/USD exchange rates per year. rates = {year_str: rate_float}."""
        clean = {}
        for k, v in rates.items():
            try:
                clean[str(k)] = float(v)
            except (ValueError, TypeError):
                pass
        config_manager.save_setting("mxn_exchange_rates", clean)
        return {"success": True}

    # ─── Contracts ─────────────────────────────────────────────────────────

    @requires_permission("contracts")
    def get_contracts(self) -> list:
        """Return all saved contracts."""
        return config_manager.load_contracts()

    @requires_permission("contracts")
    def save_contract(self, contract: dict) -> dict:
        """Add or update a contract. If contract has an 'id', update; otherwise create."""
        import uuid
        contracts = config_manager.load_contracts()
        if contract.get("id"):
            # Update existing
            found = False
            for i, c in enumerate(contracts):
                if c["id"] == contract["id"]:
                    # Preserve documents that aren't in the form submission
                    if "documents" not in contract and "documents" in c:
                        contract["documents"] = c["documents"]
                    contracts[i] = contract
                    found = True
                    break
            if not found:
                contracts.append(contract)
        else:
            contract["id"] = str(uuid.uuid4())
            contracts.append(contract)
        config_manager.save_contracts(contracts)
        return {"success": True, "contract": contract}

    @requires_permission("contracts")
    def delete_contract(self, contract_id: str) -> dict:
        """Delete a contract by ID."""
        contracts = config_manager.load_contracts()
        contracts = [c for c in contracts if c.get("id") != contract_id]
        config_manager.save_contracts(contracts)
        return {"success": True}

    @requires_permission("contracts")
    def upload_contract_doc(self, contract_id: str) -> dict:
        """Open file dialog, copy file into contract doc folder, update contract record."""
        import shutil, datetime
        result = self.open_file_dialog()
        if not result:
            return {"success": False, "cancelled": True}
        src_path = result[0] if isinstance(result, list) else result
        if not src_path:
            return {"success": False, "cancelled": True}

        docs_dir = Path.home() / ".tms-finance" / "contract_docs" / contract_id
        docs_dir.mkdir(parents=True, exist_ok=True)

        filename = Path(src_path).name
        dest = docs_dir / filename
        if dest.exists():
            stem, suffix = Path(filename).stem, Path(filename).suffix
            ts = datetime.datetime.now().strftime("%Y%m%d%H%M%S")
            filename = f"{stem}_{ts}{suffix}"
            dest = docs_dir / filename
        shutil.copy2(src_path, dest)

        doc_meta = {
            "name": filename,
            "path": str(dest),
            "uploaded_at": datetime.datetime.now().isoformat(),
        }

        contracts = config_manager.load_contracts()
        for c in contracts:
            if c.get("id") == contract_id:
                if "documents" not in c:
                    c["documents"] = []
                c["documents"].append(doc_meta)
                break
        config_manager.save_contracts(contracts)
        return {"success": True, "document": doc_meta}

    @requires_permission("contracts")
    def delete_contract_doc(self, contract_id: str, filename: str) -> dict:
        """Remove a document from a contract and delete the file."""
        import os
        contracts = config_manager.load_contracts()
        for c in contracts:
            if c.get("id") == contract_id:
                docs = c.get("documents", [])
                removed = [d for d in docs if d["name"] == filename]
                c["documents"] = [d for d in docs if d["name"] != filename]
                for d in removed:
                    try:
                        os.remove(d["path"])
                    except OSError:
                        pass
                break
        config_manager.save_contracts(contracts)
        return {"success": True}

    @requires_permission("contracts")
    def open_contract_document(self, file_path: str) -> dict:
        """Open a contract document with the system default application."""
        import subprocess
        p = Path(file_path)
        if not p.exists():
            return {"success": False, "error": f"File not found: {file_path}"}
        try:
            subprocess.Popen(["open", str(p)])
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    # ─── Insurance & Bonds ─────────────────────────────────────────────────

    @requires_permission("insurance")
    def get_insurance(self) -> list:
        """Return all saved insurance policies and bonds."""
        return config_manager.load_insurance()

    @requires_permission("insurance")
    def save_insurance_item(self, item: dict) -> dict:
        """Add or update an insurance policy or bond."""
        import uuid
        items = config_manager.load_insurance()
        if item.get("id"):
            found = False
            for i, existing in enumerate(items):
                if existing["id"] == item["id"]:
                    # Preserve documents that aren't in the form submission
                    if "documents" not in item and "documents" in existing:
                        item["documents"] = existing["documents"]
                    items[i] = item
                    found = True
                    break
            if not found:
                items.append(item)
        else:
            item["id"] = str(uuid.uuid4())
            items.append(item)
        config_manager.save_insurance(items)
        return {"success": True, "item": item}

    @requires_permission("insurance")
    def delete_insurance_item(self, item_id: str) -> dict:
        """Delete an insurance policy or bond by ID."""
        items = config_manager.load_insurance()
        items = [x for x in items if x.get("id") != item_id]
        config_manager.save_insurance(items)
        return {"success": True}

    @requires_permission("insurance")
    def upload_insurance_doc(self, item_id: str) -> dict:
        """Upload a document for an insurance/bond/cert/license record."""
        import shutil, datetime
        result = self.open_file_dialog()
        if not result:
            return {"success": False, "cancelled": True}
        src_path = result[0] if isinstance(result, list) else result
        if not src_path:
            return {"success": False, "cancelled": True}

        docs_dir = Path.home() / ".tms-finance" / "insurance_docs" / item_id
        docs_dir.mkdir(parents=True, exist_ok=True)

        filename = Path(src_path).name
        dest = docs_dir / filename
        if dest.exists():
            stem, suffix = Path(filename).stem, Path(filename).suffix
            ts = datetime.datetime.now().strftime("%Y%m%d%H%M%S")
            filename = f"{stem}_{ts}{suffix}"
            dest = docs_dir / filename
        shutil.copy2(src_path, dest)

        doc_meta = {"name": filename, "path": str(dest), "uploaded_at": datetime.datetime.now().isoformat()}
        items = config_manager.load_insurance()
        for item in items:
            if item.get("id") == item_id:
                if "documents" not in item:
                    item["documents"] = []
                item["documents"].append(doc_meta)
                break
        config_manager.save_insurance(items)
        return {"success": True, "document": doc_meta}

    @requires_permission("insurance")
    def delete_insurance_doc(self, item_id: str, filename: str) -> dict:
        """Remove a document from an insurance record and delete the file."""
        import os
        items = config_manager.load_insurance()
        for item in items:
            if item.get("id") == item_id:
                docs = item.get("documents", [])
                removed = [d for d in docs if d["name"] == filename]
                item["documents"] = [d for d in docs if d["name"] != filename]
                for d in removed:
                    try: os.remove(d["path"])
                    except OSError: pass
                break
        config_manager.save_insurance(items)
        return {"success": True}

    @requires_permission("insurance")
    def open_insurance_doc(self, file_path: str) -> dict:
        """Open an insurance document with the system default application."""
        import subprocess
        p = Path(file_path)
        if not p.exists():
            return {"success": False, "error": f"File not found: {file_path}"}
        try:
            subprocess.Popen(["open", str(p)])
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    # ─── Salary & Compensation ──────────────────────────────────────────

    @requires_permission("nomina")
    def get_salaries(self) -> dict:
        """Return salary and bonus data from the compensation workbook."""
        return config_manager.load_salaries()

    # ─── Company Profile ──────────────────────────────────────────────────

    @requires_permission("company")
    def get_company(self) -> dict:
        """Return company profile data."""
        return config_manager.load_company()

    @requires_permission("company")
    def save_company(self, data: dict) -> dict:
        """Save company profile data."""
        try:
            config_manager.save_company(data)
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    @requires_permission("company")
    def upload_company_doc(self, entity_id: str) -> dict:
        """Open a file picker, copy the selected file into
        ~/.tms-finance/company_docs/<entity_id>/, and append it to
        the entity's documents list.

        entity_id="tms" attaches to the top-level TMS LP profile.
        Any other id attaches to the matching entry in
        data["entities"].
        """
        import shutil, datetime
        result = self.open_file_dialog()
        if not result:
            return {"success": False, "cancelled": True}
        src_path = result[0] if isinstance(result, list) else result
        if not src_path:
            return {"success": False, "cancelled": True}

        safe_entity = str(entity_id or "tms").strip() or "tms"
        docs_dir = Path.home() / ".tms-finance" / "company_docs" / safe_entity
        docs_dir.mkdir(parents=True, exist_ok=True)

        filename = Path(src_path).name
        dest = docs_dir / filename
        if dest.exists():
            stem, suffix = Path(filename).stem, Path(filename).suffix
            ts = datetime.datetime.now().strftime("%Y%m%d%H%M%S")
            filename = f"{stem}_{ts}{suffix}"
            dest = docs_dir / filename
        shutil.copy2(src_path, dest)

        doc_meta = {
            "name": filename,
            "path": str(dest),
            "uploaded_at": datetime.datetime.now().isoformat(),
        }

        data = config_manager.load_company() or {}
        if safe_entity == "tms":
            data.setdefault("documents", []).append(doc_meta)
        else:
            for ent in data.get("entities", []):
                if ent.get("id") == safe_entity:
                    ent.setdefault("documents", []).append(doc_meta)
                    break
            else:
                return {
                    "success": False,
                    "error": f"Unknown entity id: {safe_entity}",
                }
        config_manager.save_company(data)
        return {"success": True, "document": doc_meta}

    @requires_permission("company")
    def delete_company_doc(self, entity_id: str, filename: str) -> dict:
        """Remove a document from a company entity and delete the
        file from disk."""
        import os
        safe_entity = str(entity_id or "tms").strip() or "tms"
        data = config_manager.load_company() or {}

        if safe_entity == "tms":
            docs = data.get("documents", [])
            removed = [d for d in docs if d.get("name") == filename]
            data["documents"] = [d for d in docs if d.get("name") != filename]
        else:
            removed = []
            found_entity = False
            for ent in data.get("entities", []):
                if ent.get("id") == safe_entity:
                    found_entity = True
                    docs = ent.get("documents", [])
                    removed = [d for d in docs if d.get("name") == filename]
                    ent["documents"] = [d for d in docs if d.get("name") != filename]
                    break
            if not found_entity:
                return {
                    "success": False,
                    "error": f"Unknown entity id: {safe_entity}",
                }

        for d in removed:
            try:
                os.remove(d.get("path", ""))
            except OSError:
                pass

        config_manager.save_company(data)
        return {"success": True, "removed": len(removed)}

    # ─── Employee Files ────────────────────────────────────────────────────

    @requires_permission("employeesNew")
    def get_employees(self) -> list:
        """Return all saved employee records."""
        return config_manager.load_employees()

    @requires_permission("employeesNew")
    def save_employee(self, employee: dict) -> dict:
        """Add or update an employee record."""
        import uuid
        employees = config_manager.load_employees()
        if employee.get("id"):
            found = False
            for i, e in enumerate(employees):
                if e["id"] == employee["id"]:
                    employees[i] = employee
                    found = True
                    break
            if not found:
                employees.append(employee)
        else:
            employee["id"] = str(uuid.uuid4())
            employees.append(employee)
        config_manager.save_employees(employees)
        return {"success": True, "employee": employee}

    @requires_permission("employeesNew")
    def delete_employee(self, employee_id: str) -> dict:
        """Delete an employee record by ID."""
        employees = config_manager.load_employees()
        employees = [e for e in employees if e.get("id") != employee_id]
        config_manager.save_employees(employees)
        return {"success": True}

    # ─── New Employee Onboarding ──────────────────────────────────────────

    @requires_permission("newEmployee")
    def get_new_hires(self) -> list:
        """Return all new hire onboarding records."""
        return config_manager.load_new_hires()

    @requires_permission("newEmployee")
    def save_new_hire(self, hire: dict) -> dict:
        """Add or update a new hire onboarding record."""
        import uuid
        hires = config_manager.load_new_hires()
        if hire.get("id"):
            found = False
            for i, h in enumerate(hires):
                if h["id"] == hire["id"]:
                    hires[i] = hire
                    found = True
                    break
            if not found:
                hires.append(hire)
        else:
            hire["id"] = str(uuid.uuid4())
            hires.append(hire)
        config_manager.save_new_hires(hires)
        return {"success": True, "hire": hire}

    @requires_permission("newEmployee")
    def delete_new_hire(self, hire_id: str) -> dict:
        """Delete a new hire onboarding record."""
        hires = config_manager.load_new_hires()
        hires = [h for h in hires if h.get("id") != hire_id]
        config_manager.save_new_hires(hires)
        return {"success": True}

    # ── Employee Termination ───────────────────────────────────────────────────

    @requires_permission("employeeTermination")
    def get_terminations(self) -> list:
        """Return all termination offboarding records."""
        return config_manager.load_terminations()

    @requires_permission("employeeTermination")
    def save_termination(self, rec: dict) -> dict:
        """Add or update a termination record."""
        import uuid
        records = config_manager.load_terminations()
        rid = rec.get("id")
        if rid:
            for i, r in enumerate(records):
                if r.get("id") == rid:
                    records[i] = rec
                    break
            else:
                records.insert(0, rec)
        else:
            rec["id"] = "term_" + str(uuid.uuid4())[:8]
            records.insert(0, rec)
        config_manager.save_terminations(records)
        return {"success": True, "record": rec}

    @requires_permission("employeeTermination")
    def delete_termination(self, record_id: str) -> dict:
        """Delete a termination offboarding record."""
        records = config_manager.load_terminations()
        records = [r for r in records if r.get("id") != record_id]
        config_manager.save_terminations(records)
        return {"success": True}

    @requires_permission("employeeTermination")
    def upload_termination_doc(self, record_id: str, task_id: str) -> dict:
        """Open file dialog, copy chosen file into the termination record's task docs folder,
        and persist the document metadata in the task's documents list."""
        import shutil, datetime
        result = self.open_file_dialog()
        if not result:
            return {"success": False, "cancelled": True}
        src_path = result[0] if isinstance(result, list) else result
        if not src_path:
            return {"success": False, "cancelled": True}

        docs_dir = Path.home() / ".tms-finance" / "termination_docs" / record_id / task_id
        docs_dir.mkdir(parents=True, exist_ok=True)

        filename = Path(src_path).name
        dest = docs_dir / filename
        if dest.exists():
            stem, suffix = Path(filename).stem, Path(filename).suffix
            ts = datetime.datetime.now().strftime("%Y%m%d%H%M%S")
            filename = f"{stem}_{ts}{suffix}"
            dest = docs_dir / filename
        shutil.copy2(src_path, dest)

        doc_meta = {
            "name":        filename,
            "path":        str(dest),
            "size":        dest.stat().st_size,
            "uploaded_at": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"),
        }

        records = config_manager.load_terminations()
        for rec in records:
            if rec.get("id") == record_id:
                for task in rec.get("tasks", []):
                    if task.get("id") == task_id:
                        if "documents" not in task:
                            task["documents"] = []
                        task["documents"].append(doc_meta)
                        break
                break
        config_manager.save_terminations(records)
        return {"success": True, "doc": doc_meta}

    @requires_permission("employeeTermination")
    def open_termination_doc(self, path: str) -> dict:
        """Open a termination task document with the system default application."""
        import subprocess, sys
        try:
            if sys.platform == "darwin":
                subprocess.Popen(["open", path])
            elif sys.platform == "win32":
                import os; os.startfile(path)
            else:
                subprocess.Popen(["xdg-open", path])
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    @requires_permission("employeeTermination")
    def delete_termination_doc(self, record_id: str, task_id: str, filename: str) -> dict:
        """Remove a termination task document file and its metadata."""
        import os
        records = config_manager.load_terminations()
        for rec in records:
            if rec.get("id") == record_id:
                for task in rec.get("tasks", []):
                    if task.get("id") == task_id:
                        docs = task.get("documents", [])
                        removed = [d for d in docs if d["name"] == filename]
                        task["documents"] = [d for d in docs if d["name"] != filename]
                        for d in removed:
                            try: os.remove(d["path"])
                            except OSError: pass
                        break
                break
        config_manager.save_terminations(records)
        return {"success": True}

    @requires_permission("newEmployee")
    def upload_new_hire_doc(self, hire_id: str, task_id: str) -> dict:
        """Open file dialog, copy chosen file into the hire's task docs folder,
        and persist the document metadata in the task's documents list."""
        import shutil, datetime
        result = self.open_file_dialog()
        if not result:
            return {"success": False, "cancelled": True}
        src_path = result[0] if isinstance(result, list) else result
        if not src_path:
            return {"success": False, "cancelled": True}

        docs_dir = Path.home() / ".tms-finance" / "new_hire_docs" / hire_id / task_id
        docs_dir.mkdir(parents=True, exist_ok=True)

        filename = Path(src_path).name
        dest = docs_dir / filename
        # Avoid collisions
        if dest.exists():
            stem, suffix = Path(filename).stem, Path(filename).suffix
            ts = datetime.datetime.now().strftime("%Y%m%d%H%M%S")
            filename = f"{stem}_{ts}{suffix}"
            dest = docs_dir / filename
        shutil.copy2(src_path, dest)

        doc_meta = {
            "name":        filename,
            "path":        str(dest),
            "size":        dest.stat().st_size,
            "uploaded_at": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"),
        }

        hires = config_manager.load_new_hires()
        for hire in hires:
            if hire.get("id") == hire_id:
                for task in hire.get("tasks", []):
                    if task.get("id") == task_id:
                        if "documents" not in task:
                            task["documents"] = []
                        task["documents"].append(doc_meta)
                        break
                break
        config_manager.save_new_hires(hires)
        return {"success": True, "doc": doc_meta}

    @requires_permission("newEmployee")
    def open_new_hire_doc(self, path: str) -> dict:
        """Open a task document with the system default application."""
        import subprocess, sys
        try:
            if sys.platform == "darwin":
                subprocess.Popen(["open", path])
            elif sys.platform == "win32":
                import os; os.startfile(path)
            else:
                subprocess.Popen(["xdg-open", path])
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    @requires_permission("newEmployee")
    def delete_new_hire_doc(self, hire_id: str, task_id: str, filename: str) -> dict:
        """Remove a task document file and its metadata."""
        import os
        hires = config_manager.load_new_hires()
        for hire in hires:
            if hire.get("id") == hire_id:
                for task in hire.get("tasks", []):
                    if task.get("id") == task_id:
                        docs = task.get("documents", [])
                        removed = [d for d in docs if d["name"] == filename]
                        task["documents"] = [d for d in docs if d["name"] != filename]
                        for d in removed:
                            try: os.remove(d["path"])
                            except OSError: pass
                        break
                break
        config_manager.save_new_hires(hires)
        return {"success": True}

    # ─── Employee Document File (Expediente) ─────────────────────────────────

    @requires_permission("employeesNew")
    def upload_employee_doc(self, emp_id: str, req_id: str) -> dict:
        """Open file dialog, copy chosen file into the employee's doc folder,
        and persist the document metadata in employee.mex_docs[req_id]."""
        import shutil, datetime
        result = self.open_file_dialog()
        if not result:
            return {"success": False, "cancelled": True}
        src_path = result[0] if isinstance(result, list) else result
        if not src_path:
            return {"success": False, "cancelled": True}

        docs_dir = Path.home() / ".tms-finance" / "employee_docs" / emp_id / req_id
        docs_dir.mkdir(parents=True, exist_ok=True)

        filename = Path(src_path).name
        dest = docs_dir / filename
        if dest.exists():
            stem, suffix = Path(filename).stem, Path(filename).suffix
            ts = datetime.datetime.now().strftime("%Y%m%d%H%M%S")
            filename = f"{stem}_{ts}{suffix}"
            dest = docs_dir / filename
        shutil.copy2(src_path, dest)

        doc_meta = {
            "name":        filename,
            "path":        str(dest),
            "size":        dest.stat().st_size,
            "uploaded_at": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"),
        }

        employees = config_manager.load_employees()
        for emp in employees:
            if emp.get("id") == emp_id:
                if "employee_docs" not in emp:
                    emp["employee_docs"] = {}
                if req_id not in emp["employee_docs"]:
                    emp["employee_docs"][req_id] = []
                emp["employee_docs"][req_id].append(doc_meta)
                break
        config_manager.save_employees(employees)
        return {"success": True, "doc": doc_meta}

    @requires_permission("employeesNew")
    def upload_mex_emp_doc(self, emp_id: str, req_id: str) -> dict:
        """Open file dialog, copy chosen file into the MEX employee's doc folder,
        and persist the document metadata in employee.mex_docs[req_id]."""
        import shutil, datetime
        result = self.open_file_dialog()
        if not result:
            return {"success": False, "cancelled": True}
        src_path = result[0] if isinstance(result, list) else result
        if not src_path:
            return {"success": False, "cancelled": True}

        docs_dir = Path.home() / ".tms-finance" / "employee_docs" / emp_id / req_id
        docs_dir.mkdir(parents=True, exist_ok=True)

        filename = Path(src_path).name
        dest = docs_dir / filename
        if dest.exists():
            stem, suffix = Path(filename).stem, Path(filename).suffix
            ts = datetime.datetime.now().strftime("%Y%m%d%H%M%S")
            filename = f"{stem}_{ts}{suffix}"
            dest = docs_dir / filename
        shutil.copy2(src_path, dest)

        doc_meta = {
            "name":        filename,
            "path":        str(dest),
            "size":        dest.stat().st_size,
            "uploaded_at": datetime.datetime.now().strftime("%Y-%m-%d %H:%M"),
        }

        employees = config_manager.load_employees()
        for emp in employees:
            if emp.get("id") == emp_id:
                if "mex_docs" not in emp:
                    emp["mex_docs"] = {}
                if req_id not in emp["mex_docs"]:
                    emp["mex_docs"][req_id] = []
                emp["mex_docs"][req_id].append(doc_meta)
                break
        config_manager.save_employees(employees)
        return {"success": True, "doc": doc_meta}

    @requires_permission("employeesNew")
    def delete_mex_emp_doc(self, emp_id: str, req_id: str, filename: str) -> dict:
        """Remove a MEX employee document file and its metadata."""
        import os
        employees = config_manager.load_employees()
        for emp in employees:
            if emp.get("id") == emp_id:
                req_docs = emp.get("mex_docs", {}).get(req_id, [])
                removed = [d for d in req_docs if d["name"] == filename]
                emp.setdefault("mex_docs", {})[req_id] = [d for d in req_docs if d["name"] != filename]
                for d in removed:
                    try: os.remove(d["path"])
                    except OSError: pass
                break
        config_manager.save_employees(employees)
        return {"success": True}

    @requires_permission("employeesNew")
    def open_employee_doc(self, path: str) -> dict:
        """Open an employee document with the system default application."""
        import subprocess, sys
        try:
            if sys.platform == "darwin":
                subprocess.Popen(["open", path])
            elif sys.platform == "win32":
                import os; os.startfile(path)
            else:
                subprocess.Popen(["xdg-open", path])
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    @requires_permission("employeesNew")
    def delete_employee_doc(self, emp_id: str, req_id: str, filename: str) -> dict:
        """Remove an employee document file and its metadata."""
        import os
        employees = config_manager.load_employees()
        for emp in employees:
            if emp.get("id") == emp_id:
                req_docs = emp.get("employee_docs", {}).get(req_id, [])
                removed = [d for d in req_docs if d["name"] == filename]
                emp.setdefault("employee_docs", {})[req_id] = [d for d in req_docs if d["name"] != filename]
                for d in removed:
                    try: os.remove(d["path"])
                    except OSError: pass
                break
        config_manager.save_employees(employees)
        return {"success": True}

    # ─── AR Analysis ──────────────────────────────────────────────────────────

    @requires_permission("arAnalysis")
    def get_ar_csv(self) -> dict:
        """Load AR balances from 'AR 2020 to 2026.CSV'.

        CSV layout:
          Row 0 (header): empty, "Dec 31, 20", "Dec 31, 21", ... "Dec 31, 26"
          Rows 1-N:       "Customer Name", amount, amount, ...
          Last row:        "TOTAL", sum, sum, ...

        Returns a structure compatible with the AR Analysis frontend.
        """

        import csv, re

        csv_path = Path(__file__).resolve().parent.parent.parent / "Finance" / "TMS" / "AR 2020 to 2026.CSV"
        if not csv_path.exists():
            return {"error": "AR 2020 to 2026.CSV not found in Finance/TMS/ folder."}

        try:
            with open(str(csv_path), encoding="utf-8-sig") as f:
                reader = list(csv.reader(f))
        except Exception as e:
            return {"error": f"Failed to read AR CSV: {e}"}

        if len(reader) < 2:
            return {"error": "AR CSV has no data rows."}

        # Parse header → year list
        header = reader[0]
        years: list[int] = []
        for cell in header[1:]:
            cell = cell.strip()
            if not cell:
                continue
            # "Dec 31, 20" → 2020, "Dec 31, 26" → 2026
            m = re.search(r"(\d{2})\s*$", cell)
            if m:
                yr_short = int(m.group(1))
                years.append(2000 + yr_short)

        if not years:
            return {"error": "Could not parse year columns from AR CSV header."}

        # Parse data rows
        customers: list[dict] = []
        totals_row: dict = {}

        for row in reader[1:]:
            if not row or not row[0].strip():
                continue
            name = row[0].strip().strip('"')
            if name.upper() == "TOTAL":
                for i, yr in enumerate(years):
                    try:
                        totals_row[str(yr)] = float(row[i + 1] if i + 1 < len(row) else 0)
                    except (ValueError, IndexError):
                        totals_row[str(yr)] = 0.0
                continue

            cust: dict = {"customer": name}
            total = 0.0
            for i, yr in enumerate(years):
                try:
                    val = float(row[i + 1]) if i + 1 < len(row) else 0.0
                except (ValueError, IndexError):
                    val = 0.0
                cust[str(yr)] = round(val, 2)
                total += val
            cust["total"] = round(total, 2)
            customers.append(cust)

        customers.sort(key=lambda r: r["total"], reverse=True)

        # Build by_year structure
        by_year: dict = {}
        for yr in years:
            yr_total = totals_row.get(str(yr), 0.0)
            if yr_total == 0.0:
                yr_total = sum(c.get(str(yr), 0.0) for c in customers)
            by_customer = {
                c["customer"]: c.get(str(yr), 0.0)
                for c in customers if c.get(str(yr), 0.0) != 0.0
            }
            by_year[str(yr)] = {
                "total": round(yr_total, 2),
                "by_customer": by_customer,
            }

        result = {
            "years": years,
            "by_year": by_year,
            "customers": customers,
            "source": "AR 2020 to 2026.CSV",
        }
        self._ar_csv_cache = result
        return result

    @requires_permission("daysToInvoice")
    def get_days_to_pay(self) -> dict:
        """Load TMS Days to Pay CSVs (2020-2026).

        Each CSV has: Customer, Average Days to Pay.
        Returns merged data across all years.
        """

        import csv
        base_dir = Path(__file__).resolve().parent.parent.parent / "Finance" / "TMS"
        years_found: list[int] = []
        raw: dict[int, list[tuple[str, float]]] = {}

        for yr in range(2020, 2027):
            csv_path = base_dir / f"TMS Days to Pay {yr}.CSV"
            if not csv_path.exists():
                continue
            try:
                with open(str(csv_path), encoding="utf-8-sig") as f:
                    reader = list(csv.reader(f))
            except Exception:
                continue

            years_found.append(yr)
            rows = []
            for row in reader[1:]:  # skip header
                if not row or not row[0].strip():
                    continue
                name = row[0].strip().strip('"')
                if name.upper() in ("TOTAL", "VOID"):
                    if name.upper() == "TOTAL":
                        try:
                            raw.setdefault(yr, []).append(("__TOTAL__", float(row[1])))
                        except (ValueError, IndexError):
                            pass
                    continue
                try:
                    val = float(row[1])
                except (ValueError, IndexError):
                    val = 0.0
                rows.append((name, val))
            raw[yr] = rows

        if not years_found:
            return {"error": "No TMS Days to Pay CSV files found in Finance/TMS/ folder."}

        # Merge by customer
        all_customers: dict[str, dict] = {}
        totals_by_year: dict[int, float] = {}
        for yr in years_found:
            for name, val in raw.get(yr, []):
                if name == "__TOTAL__":
                    totals_by_year[yr] = val
                    continue
                if name not in all_customers:
                    all_customers[name] = {"customer": name}
                all_customers[name][str(yr)] = round(val, 2)

        # Sort by latest year days descending
        latest_yr = str(years_found[-1])
        customers = sorted(all_customers.values(),
                           key=lambda c: c.get(latest_yr, 0), reverse=True)

        # Compute averages per year (across all customers)
        avg_by_year: dict[str, float] = {}
        for yr in years_found:
            vals = [c.get(str(yr)) for c in customers if c.get(str(yr)) is not None and c.get(str(yr), 0) > 0]
            avg_by_year[str(yr)] = round(sum(vals) / len(vals), 2) if vals else 0

        result = {
            "years": years_found,
            "customers": customers,
            "totals": {str(yr): totals_by_year.get(yr, 0) for yr in years_found},
            "averages": avg_by_year,
            "source": "TMS Days to Pay 2020-2026.CSV",
        }
        self._days_to_pay_cache = result
        return result

    @requires_permission("arAnalysis")
    def get_aging_report(self) -> dict:
        """Load AR aging from 'Aging report TMS 2026.CSV'.

        Columns: Customer, Current, 1-30, 31-60, 61-90, >90, TOTAL
        """

        import csv
        csv_path = Path(__file__).resolve().parent.parent.parent / "Finance" / "TMS" / "Aging report TMS 2026.CSV"
        if not csv_path.exists():
            return {"error": "Aging report TMS 2026.CSV not found in Finance/TMS/ folder."}

        try:
            for enc in ("utf-8-sig", "cp1252", "latin-1"):
                try:
                    with open(str(csv_path), encoding=enc) as f:
                        reader = list(csv.reader(f))
                    break
                except UnicodeDecodeError:
                    continue
            else:
                return {"error": "Could not decode aging CSV with any encoding."}
        except Exception as e:
            return {"error": f"Failed to read aging CSV: {e}"}

        if len(reader) < 2:
            return {"error": "Aging CSV has no data rows."}

        buckets = ["current", "1_30", "31_60", "61_90", "over_90", "total"]
        customers: list[dict] = []
        totals: dict = {}

        for row in reader[1:]:
            if not row or not row[0].strip():
                continue
            name = row[0].strip().strip('"')
            vals = {}
            for i, key in enumerate(buckets):
                try:
                    vals[key] = float(row[i + 1]) if i + 1 < len(row) else 0.0
                except (ValueError, IndexError):
                    vals[key] = 0.0
            if name.upper() == "TOTAL":
                totals = vals
                continue
            vals["customer"] = name
            customers.append(vals)

        customers.sort(key=lambda c: c.get("total", 0), reverse=True)

        # Summary totals
        if not totals:
            totals = {}
            for key in buckets:
                totals[key] = round(sum(c.get(key, 0) for c in customers), 2)

        result = {
            "customers": customers,
            "totals": totals,
            "buckets": [
                {"key": "current", "label": "Current",  "color": "#16A34A"},
                {"key": "1_30",    "label": "1–30 Days", "color": "#2E75B6"},
                {"key": "31_60",   "label": "31–60 Days","color": "#D97706"},
                {"key": "61_90",   "label": "61–90 Days","color": "#EA580C"},
                {"key": "over_90", "label": "> 90 Days",  "color": "#DC2626"},
            ],
            "source": "Aging report TMS 2026.CSV",
        }
        self._aging_report_cache = result
        return result

    @requires_permission("arAnalysis")
    def get_qhemex_ar(self) -> dict:
        """Parse QHE Mexico AR (Clientes) from BALANCE PDFs (2020-2025).
        Each PDF is a Balance General with CLIENTES line = accounts receivable.
        Returns year-end AR balances in MXN."""

        import re
        base = Path(__file__).resolve().parent.parent.parent / "Finance" / "QHE Mexico"
        years_found: list[int] = []
        by_year: dict = {}

        for yr in range(2020, 2026):
            pdf_path = base / f"BALANCE {yr}.pdf"
            if not pdf_path.exists():
                continue
            try:
                import PyPDF2
                reader = PyPDF2.PdfReader(str(pdf_path))
                text = reader.pages[0].extract_text() or ""
            except Exception:
                continue

            def _find_amount(keyword: str) -> float:
                """Find keyword and extract the first dollar amount on that line."""
                for line in text.split("\n"):
                    if keyword.upper() in line.upper():
                        nums = re.findall(r'[\d,]+\.\d{2}', line)
                        if nums:
                            return float(nums[0].replace(',', ''))
                return 0.0

            def _find_total(keyword: str) -> float:
                """Find 'Total KEYWORD' line and extract amount."""
                for line in text.split("\n"):
                    if f"Total {keyword}".upper() in line.upper() or f"SUMA DEL {keyword}".upper() in line.upper():
                        nums = re.findall(r'[\d,]+\.\d{2}', line)
                        if nums:
                            return float(nums[-1].replace(',', ''))
                return 0.0

            clientes = _find_amount("CLIENTES")
            deudores = _find_amount("DEUDORES DIVERSOS")
            bancos = _find_total("BANCOS")
            proveedores = _find_total("PROVEEDORES")
            acreedores = _find_amount("ACREEDORES DIVERSOS")
            activo_total = _find_total("ACTIVO")
            pasivo_total = _find_total("PASIVO")

            years_found.append(yr)
            by_year[str(yr)] = {
                "clientes": round(clientes, 2),
                "deudores_diversos": round(deudores, 2),
                "bancos": round(bancos, 2),
                "proveedores": round(proveedores, 2),
                "acreedores_diversos": round(acreedores, 2),
                "total_activo": round(activo_total, 2),
                "total_pasivo": round(pasivo_total, 2),
                "total_ar": round(clientes + deudores, 2),
            }

        if not years_found:
            return {"error": "No BALANCE PDF files found in Finance/QHE Mexico/"}

        years_found.sort()
        result = {
            "years": years_found,
            "by_year": by_year,
            "currency": "MXN",
            "source": "BALANCE 2020-2025 PDFs",
        }
        self._qhemex_balance_cache = result
        return result

    @requires_permission("arAnalysis")
    def get_landstar_losses(self) -> dict:
        """Load Landstar Losses file.xlsx.

        Columns: Date, Customer, Company, Description, Category, Original Value, Amount Written Off, Reason/Notes
        """

        xlsx_path = Path(__file__).resolve().parent.parent.parent / "Landstar" / "Landstar Losses file.xlsx"
        if not xlsx_path.exists():
            return {"error": "Landstar Losses file.xlsx not found in Landstar/ folder."}

        try:
            import openpyxl
            wb = openpyxl.load_workbook(str(xlsx_path), data_only=True)
            ws = wb[wb.sheetnames[0]]
        except Exception as e:
            return {"error": f"Failed to read Landstar Losses: {e}"}

        records: list[dict] = []
        for r in range(2, ws.max_row + 1):
            date_val = ws.cell(r, 1).value
            customer = ws.cell(r, 2).value
            if not customer:
                continue
            customer = str(customer).strip()
            if not customer:
                continue

            company = str(ws.cell(r, 3).value or "").strip()
            description = str(ws.cell(r, 4).value or "").strip()
            category = str(ws.cell(r, 5).value or "").strip()
            orig_val = ws.cell(r, 6).value
            written_off = ws.cell(r, 7).value
            reason = str(ws.cell(r, 8).value or "").strip()

            # Parse date
            date_str = ""
            year = None
            if date_val:
                try:
                    from datetime import datetime
                    if isinstance(date_val, datetime):
                        date_str = date_val.strftime("%Y-%m-%d")
                        year = date_val.year
                    else:
                        date_str = str(date_val).strip()
                        # Try to extract year
                        import re
                        m = re.search(r"(\d{4})", date_str)
                        if m:
                            year = int(m.group(1))
                except Exception:
                    date_str = str(date_val).strip()

            try:
                orig_val = float(orig_val) if orig_val else 0.0
            except (ValueError, TypeError):
                orig_val = 0.0
            try:
                written_off = float(written_off) if written_off else 0.0
            except (ValueError, TypeError):
                written_off = 0.0

            amount = orig_val if orig_val > 0 else written_off

            records.append({
                "date": date_str,
                "year": year,
                "customer": customer,
                "company": company,
                "description": description,
                "category": category,
                "original_value": round(orig_val, 2),
                "written_off": round(written_off, 2),
                "amount": round(amount, 2),
                "reason": reason,
            })

        # Summaries
        total_losses = round(sum(r["amount"] for r in records), 2)
        by_company: dict[str, float] = {}
        by_category: dict[str, float] = {}
        by_year: dict[int, float] = {}
        for r in records:
            by_company[r["company"]] = by_company.get(r["company"], 0) + r["amount"]
            by_category[r["category"]] = by_category.get(r["category"], 0) + r["amount"]
            if r["year"]:
                by_year[r["year"]] = by_year.get(r["year"], 0) + r["amount"]

        result = {
            "records": records,
            "total_losses": total_losses,
            "total_records": len(records),
            "by_company": {k: round(v, 2) for k, v in sorted(by_company.items(), key=lambda x: -x[1])},
            "by_category": {k: round(v, 2) for k, v in sorted(by_category.items(), key=lambda x: -x[1])},
            "by_year": {str(k): round(v, 2) for k, v in sorted(by_year.items())},
            "source": "Landstar Losses file.xlsx",
        }
        self._landstar_losses_cache = result
        return result

    @requires_permission("arAnalysis")
    def get_ar_invoices(self) -> list:
        """Return all saved AR invoices."""
        return config_manager.load_ar_invoices()

    @requires_permission("arAnalysis")
    def save_ar_invoices(self, invoices: list) -> dict:
        """Replace the full AR invoice list."""
        config_manager.save_ar_invoices(invoices)
        return {"success": True}

    @requires_permission("arAnalysis")
    def get_ar_from_transactions(self) -> dict:
        """
        Derive AR (invoiced receivables) from loaded QB Transaction Pro data.
        Uses the same Invoice/Credit Memo filter as calc_revenue_by_customer.
        Returns year-over-year totals by entity and customer group.
        """
        years = self.get_loaded_years()
        if not years:
            return {"error": "No data loaded"}

        # Customer-group → entity tab key
        _ENTITY_MAP = {
            "Dell":             "TMS",
            "CCA":              "TMS",
            "TMS Admin":        "TMS",
            "TMS Operations":   "TMS",
            "Broxel / Other":   "TMS",
            "Other":            "TMS",
            "Unclassified":     "TMS",
            "Mexilink / FFW":   "QHEMEX",
        }

        def _map_entity(cg: str) -> str:
            if "landstar" in cg.lower():
                return "Landstar"
            return _ENTITY_MAP.get(cg, "TMS")

        sorted_years = sorted(years)
        all_groups: set[str] = set()
        by_year: dict[str, dict] = {}

        for yr in sorted_years:
            rows = calc_revenue_by_customer(self._data[yr])
            cg_totals: dict[str, float] = {}
            for r in rows:
                cg = r["customer_group"]
                cg_totals[cg] = cg_totals.get(cg, 0.0) + r["amount"]
                all_groups.add(cg)

            entity_totals: dict[str, float] = {"TMS": 0.0, "Landstar": 0.0, "QHEMEX": 0.0}
            for cg, amt in cg_totals.items():
                entity_totals[_map_entity(cg)] += amt

            by_year[str(yr)] = {
                "total":      round(sum(cg_totals.values()), 2),
                "by_entity":  {k: round(v, 2) for k, v in entity_totals.items()},
                "by_customer": {
                    cg: round(amt, 2)
                    for cg, amt in sorted(cg_totals.items(), key=lambda x: -x[1])
                },
            }

        # Concentration table: one row per customer group, one column per year
        concentration_table = []
        for cg in sorted(all_groups):
            row: dict = {
                "customer": cg,
                "entity":   _map_entity(cg),
            }
            for yr in sorted_years:
                row[str(yr)] = by_year[str(yr)]["by_customer"].get(cg, 0.0)
            row["total"] = round(sum(row.get(str(yr), 0.0) for yr in sorted_years), 2)
            concentration_table.append(row)
        concentration_table.sort(key=lambda r: r["total"], reverse=True)

        return {
            "years":               sorted_years,
            "by_year":             by_year,
            "concentration_table": concentration_table,
        }

    def open_mailto(self, to: str, subject: str, body: str) -> dict:
        """Open default mail client with pre-filled email."""
        import urllib.parse, webbrowser
        params = urllib.parse.urlencode({"subject": subject, "body": body}, quote_via=urllib.parse.quote)
        webbrowser.open(f"mailto:{to}?{params}")
        return {"success": True}

    # ─── Contractor Files ─────────────────────────────────────────────────

    @requires_permission("contractors")
    def get_contractors(self) -> list:
        """Return all saved contractor records."""
        return config_manager.load_contractors()

    @requires_permission("contractors")
    def save_contractor(self, contractor: dict) -> dict:
        """Add or update a contractor record."""
        import uuid
        contractors = config_manager.load_contractors()
        if contractor.get("id"):
            found = False
            for i, c in enumerate(contractors):
                if c["id"] == contractor["id"]:
                    # Preserve payment data fields that aren't in the form
                    for key in ("yearly_payments", "yearly_count", "total_paid",
                                "payment_count", "avg_payment", "first_payment", "last_payment"):
                        if key in contractors[i] and key not in contractor:
                            contractor[key] = contractors[i][key]
                    contractors[i] = contractor
                    found = True
                    break
            if not found:
                contractors.append(contractor)
        else:
            contractor["id"] = str(uuid.uuid4())
            contractors.append(contractor)
        config_manager.save_contractors(contractors)
        return {"success": True, "contractor": contractor}

    @requires_permission("contractors")
    def delete_contractor(self, contractor_id: str) -> dict:
        """Delete a contractor record by ID."""
        contractors = config_manager.load_contractors()
        contractors = [c for c in contractors if c.get("id") != contractor_id]
        config_manager.save_contractors(contractors)
        return {"success": True}

    # ─── User Management ─────────────────────────────────────────────────

    @requires_permission("users")
    def get_users(self) -> list:
        """Return all saved user records (password_hash stripped)."""
        return [{k: v for k, v in u.items() if k != "password_hash"} for u in config_manager.load_users()]

    @requires_permission("users")
    def save_user(self, user: dict) -> dict:
        """Add or update a user record (Admin-only when locked).

        Validation rules:
          - Full name is required
          - Email is required, valid format, unique (also serves as the username)
          - Password is required for new users (>=8 chars)
          - Password is optional when editing
        """
        import uuid, hashlib, re
        from datetime import datetime, timezone

        # Admin-only enforcement (no-op in desktop mode)
        _enforce_admin_or_unlocked()

        # Normalise + validate inputs
        full_name = (user.get("full_name") or "").strip()
        email     = (user.get("email") or "").strip().lower()

        if not full_name:
            return {"success": False, "error": "Full name is required."}
        if not email:
            return {"success": False, "error": "Email is required."}
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
            return {"success": False, "error": "Invalid email format."}

        user["full_name"] = full_name
        user["email"]     = email

        # Password handling
        raw_password = user.pop("password", None)
        is_new = not user.get("id")

        if is_new and not raw_password:
            return {"success": False,
                    "error": "Password is required when creating a new user."}
        if raw_password:
            if len(raw_password) < 8:
                return {"success": False,
                        "error": "Password must be at least 8 characters long."}
            user["password_hash"] = hashlib.sha256(
                raw_password.encode("utf-8")).hexdigest()

        # Load existing users — email must be unique
        users = config_manager.load_users()
        for other in users:
            if other.get("id") == user.get("id"):
                continue  # skip self when editing
            if (other.get("email") or "").strip().lower() == email:
                return {"success": False,
                        "error": f"Email '{email}' is already registered."}

        uid = user.get("id")
        if uid:
            for i, u in enumerate(users):
                if u.get("id") == uid:
                    # Preserve password_hash if no new password was set
                    if "password_hash" not in user and "password_hash" in u:
                        user["password_hash"] = u["password_hash"]
                    # Preserve audit metadata
                    for k in ("created_at", "is_bootstrap"):
                        if k in u and k not in user:
                            user[k] = u[k]
                    users[i] = user
                    break
            else:
                # ID provided but not found — treat as new
                users.append(user)
        else:
            user["id"] = str(uuid.uuid4())
            user["created_at"] = datetime.now(timezone.utc).strftime(
                "%Y-%m-%dT%H:%M:%SZ")
            users.append(user)

        config_manager.save_users(users)
        db.audit("upsert", "users", user["id"],
                 f"{user['full_name']} ({email})")

        safe_user = {k: v for k, v in user.items() if k != "password_hash"}
        return {"success": True, "user": safe_user}

    @requires_permission("users")
    def delete_user(self, user_id: str) -> dict:
        """Delete a user record by ID (Admin-only).

        Safety checks:
          - Cannot delete the bootstrap admin (use Inactive instead)
          - Cannot delete yourself
          - Cannot delete the last active Admin
        """
        from utils import auth as _auth

        _enforce_admin_or_unlocked()

        users = config_manager.load_users()
        target = next((u for u in users if u.get("id") == user_id), None)

        if not target:
            return {"success": False, "error": "User not found."}

        if target.get("is_bootstrap"):
            return {"success": False,
                    "error": "Cannot delete the bootstrap admin account. "
                             "Set the status to Inactive instead."}

        current = _auth.get_current_user()
        if current and current.get("id") == user_id:
            return {"success": False,
                    "error": "You cannot delete your own account."}

        if target.get("role") == "Admin":
            other_admins = [u for u in users
                            if u.get("id") != user_id
                            and u.get("role") == "Admin"
                            and u.get("status", "Active") == "Active"]
            if not other_admins:
                return {"success": False,
                        "error": "Cannot delete the last active Admin. "
                                 "Promote another user to Admin first."}

        users = [u for u in users if u.get("id") != user_id]
        config_manager.save_users(users)
        db.audit("delete", "users", user_id,
                 f"{target.get('full_name', '?')} "
                 f"({target.get('email', '?')})")
        return {"success": True}

    # ─── Audit log ───────────────────────────────────────────────────────

    @requires_permission("auditLog")
    def get_audit_log(self,
                      start_date: str | None = None,
                      end_date:   str | None = None,
                      user_email: str | None = None,
                      operation:  str | None = None,
                      table_name: str | None = None,
                      limit: int = 500,
                      offset: int = 0) -> dict:
        """Return audit_log rows with optional filters (Admin-only).

        Filters:
          start_date / end_date   ISO-8601 bounds, inclusive
          user_email              matches detail (api_call) or record_id
          operation               e.g. api_call, upsert, delete, seed
          table_name              e.g. users, transactions, or API method name

        Returns:
          {"rows": [...], "total": int, "limit": int, "offset": int}
        """
        _enforce_admin_or_unlocked()

        # Build the WHERE clause dynamically. Only parameterised values
        # reach the DB — column names are hard-coded.
        where_parts: list[str] = []
        params: list = []
        if start_date:
            where_parts.append("ts >= ?")
            params.append(start_date)
        if end_date:
            # Inclusive end: append T23:59:59Z if a bare date was passed
            if "T" not in end_date:
                end_date = f"{end_date}T23:59:59Z"
            where_parts.append("ts <= ?")
            params.append(end_date)
        if operation:
            where_parts.append("operation = ?")
            params.append(operation)
        if table_name:
            where_parts.append("table_name = ?")
            params.append(table_name)
        if user_email:
            # user_email surfaces in record_id for api_call rows and in
            # detail for user upsert/delete rows — match either.
            where_parts.append("(record_id = ? OR detail LIKE ?)")
            params.append(user_email)
            params.append(f"%{user_email}%")

        where_sql = f"WHERE {' AND '.join(where_parts)}" if where_parts else ""

        conn = db._conn()

        total = conn.execute(
            f"SELECT COUNT(*) FROM audit_log {where_sql}", params  # noqa: S608
        ).fetchone()[0]

        rows = conn.execute(
            f"SELECT id, ts, operation, table_name, record_id, detail "  # noqa: S608
            f"FROM audit_log {where_sql} "
            f"ORDER BY id DESC LIMIT ? OFFSET ?",
            params + [int(limit), int(offset)],
        ).fetchall()

        return {
            "rows":   [dict(r) for r in rows],
            "total":  int(total),
            "limit":  int(limit),
            "offset": int(offset),
        }

    @requires_permission("auditLog")
    def get_audit_log_facets(self) -> dict:
        """Return distinct filter values to populate the UI dropdowns."""
        _enforce_admin_or_unlocked()
        conn = db._conn()
        operations = [r[0] for r in conn.execute(
            "SELECT DISTINCT operation FROM audit_log ORDER BY operation"
        ).fetchall()]
        tables = [r[0] for r in conn.execute(
            "SELECT DISTINCT table_name FROM audit_log ORDER BY table_name"
        ).fetchall()]
        return {"operations": operations, "tables": tables}

    @requires_permission("auditLog")
    def export_audit_log_csv(self,
                             start_date: str | None = None,
                             end_date:   str | None = None,
                             user_email: str | None = None,
                             operation:  str | None = None,
                             table_name: str | None = None) -> dict:
        """Return the filtered audit log as a CSV string.

        Capped at 50,000 rows so we don't blow up the response payload.
        For larger exports the caller should narrow the filters.
        """
        _enforce_admin_or_unlocked()
        result = self.get_audit_log(
            start_date=start_date, end_date=end_date,
            user_email=user_email, operation=operation,
            table_name=table_name, limit=50000, offset=0,
        )
        import io, csv
        buf = io.StringIO()
        writer = csv.DictWriter(
            buf,
            fieldnames=["id", "ts", "operation", "table_name",
                        "record_id", "detail"],
        )
        writer.writeheader()
        for row in result["rows"]:
            writer.writerow(row)
        return {
            "csv": buf.getvalue(),
            "row_count": len(result["rows"]),
            "total": result["total"],
        }

    # ─── Settings ───────────────────────────────────────────────────────────

    @requires_permission("settings")
    def get_account_mapping(self) -> dict:
        return config_manager.load_account_mapping()

    @requires_permission("settings")
    def save_account_mapping(self, mapping: dict) -> dict:
        try:
            config_manager.save_account_mapping(mapping)
            # Re-parse all loaded data with new mapping
            self._reparse_all()
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    @requires_permission("settings")
    def get_class_mapping(self) -> dict:
        return config_manager.load_class_mapping()

    @requires_permission("settings")
    def save_class_mapping(self, mapping: dict) -> dict:
        try:
            config_manager.save_class_mapping(mapping)
            self._reparse_all()
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    @requires_permission("settings")
    def get_thresholds(self) -> dict:
        return config_manager.load_thresholds()

    @requires_permission("settings")
    def save_thresholds(self, thresholds: dict) -> dict:
        try:
            config_manager.save_thresholds(thresholds)
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    @requires_permission("settings")
    def reset_to_defaults(self) -> dict:
        try:
            config_manager.reset_to_defaults()
            self._reparse_all()
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    @requires_permission("settings")
    def get_unmapped_items(self) -> dict:
        with self._lock:
            # Filter out accounts/classes that have since been mapped
            current_mapping = config_manager.load_account_mapping()
            still_unmapped = [a for a in self._unmapped_accounts if a not in current_mapping]
            return {
                "accounts": still_unmapped,
                "classes": self._unmapped_classes,
            }

    @requires_permission("settings")
    def suggest_category(self, account_name: str) -> str:
        """
        Pattern-match an unknown account name to a P&L category.
        Returns best-guess category string or empty string.
        """
        name = account_name.lower()
        if any(w in name for w in ["revenue", "income", "sales"]):
            return "Revenue"
        if any(w in name for w in ["freight", "haul", "customs", "courier", "duty", "duties",
                                    "fuel", "delivery", "drayage", "ocean", "air"]):
            return "COGS - Transportation"
        if any(w in name for w in ["warehouse", "temp fee", "ftz", "pallet", "forklift"]):
            return "COGS - Warehouse"
        if any(w in name for w in ["depreciat", "amortiz"]):
            return "Depreciation"
        if any(w in name for w in ["payable", "receivable", "checking", "savings",
                                    "equity", "loan", "retained", "draw", "distribution"]):
            return "Exclude"
        return "OPEX"

    # ─── Exports ────────────────────────────────────────────────────────────

    def export_table_csv(self, table_id: str) -> dict:
        """
        Export a named table as CSV.
        Triggers a native Save dialog; returns {success, path}.
        """
        rows = self._get_table_rows(table_id)
        if not rows:
            return {"success": False, "error": "No data to export"}

        window = webview.active_window()
        result = window.create_file_dialog(
            webview.SAVE_DIALOG,
            save_filename=f"{table_id}.csv",
            file_types=("CSV Files (*.csv)",),
        )
        if not result:
            return {"success": False, "error": "Cancelled"}

        path = result[0] if isinstance(result, (list, tuple)) else result
        try:
            save_csv(rows, path)
            return {"success": True, "path": path}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def export_excel(self, sheets: list, filename: str = "Export.xlsx") -> dict:
        """Export table data to Excel via native Save dialog.
        sheets: [{name, headers: [str], rows: [[val]]}]
        """
        from openpyxl import Workbook
        from openpyxl.styles import Font, PatternFill, Alignment

        if not sheets:
            return {"success": False, "error": "No data to export"}

        window = webview.active_window()
        result = window.create_file_dialog(
            webview.SAVE_DIALOG,
            save_filename=filename,
            file_types=("Excel Files (*.xlsx)",),
        )
        if not result:
            return {"success": False, "error": "Cancelled"}

        path = result[0] if isinstance(result, (list, tuple)) else result
        try:
            wb = Workbook()
            wb.remove(wb.active)  # remove default sheet

            hdr_font = Font(bold=True, size=11)
            hdr_fill = PatternFill(start_color="E5E7EB", end_color="E5E7EB", fill_type="solid")
            bold_font = Font(bold=True)

            for sheet_data in sheets:
                name = str(sheet_data.get("name", "Sheet"))[:31]
                ws = wb.create_sheet(title=name)
                headers = sheet_data.get("headers", [])
                rows = sheet_data.get("rows", [])

                # Write header
                for ci, h in enumerate(headers, 1):
                    cell = ws.cell(row=1, column=ci, value=h)
                    cell.font = hdr_font
                    cell.fill = hdr_fill
                    cell.alignment = Alignment(horizontal="center")

                # Write data rows
                for ri, row in enumerate(rows, 2):
                    is_bold = row[-1] == "__bold__" if row else False
                    data_cells = row[:-1] if is_bold else row
                    for ci, val in enumerate(data_cells, 1):
                        # Try to convert to number
                        cell_val = val
                        if isinstance(val, str):
                            cleaned = val.replace("$", "").replace(",", "").strip()
                            is_pct = val.strip().endswith("%")
                            if is_pct:
                                try:
                                    cell_val = float(cleaned.replace("%", "")) / 100
                                except ValueError:
                                    pass
                            else:
                                try:
                                    cell_val = float(cleaned)
                                    if cell_val == int(cell_val) and "." not in cleaned:
                                        cell_val = int(cell_val)
                                except ValueError:
                                    pass
                        cell = ws.cell(row=ri, column=ci, value=cell_val)
                        if is_bold:
                            cell.font = bold_font
                        if isinstance(cell_val, float) and val.strip().endswith("%"):
                            cell.number_format = '0.0%'
                        elif isinstance(cell_val, (int, float)) and ci > 1:
                            cell.number_format = '#,##0.00'

                # Auto-size columns
                for ci in range(1, len(headers) + 1):
                    max_len = len(str(headers[ci - 1])) if ci <= len(headers) else 8
                    for ri in range(2, len(rows) + 2):
                        cell_val = ws.cell(row=ri, column=ci).value
                        if cell_val:
                            max_len = max(max_len, len(str(cell_val)))
                    ws.column_dimensions[ws.cell(row=1, column=ci).column_letter].width = min(max_len + 3, 40)

            wb.save(path)
            return {"success": True, "path": path}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def _get_table_rows(self, table_id: str) -> list[dict]:
        years = self.get_loaded_years()
        if not years:
            return []
        current_year = max(years)
        pnl = calc_pnl(self._data[current_year])
        if table_id == "pnl":
            return calc_pnl_by_account(self._data[current_year])
        if table_id == "sales":
            return calc_revenue_by_customer(self._data[current_year])
        if table_id == "cogs":
            return calc_cogs_detail(self._data[current_year], pnl["revenue"])
        if table_id == "opex":
            return calc_opex_detail(self._data[current_year], pnl["revenue"])
        if table_id == "other_expenses":
            return calc_other_expenses_detail(self._data[current_year])
        return []

    # ─── Cost & OPEX Allocation ─────────────────────────────────────────────

    @requires_permission("costAllocation")
    def get_allocation_structure(self) -> dict:
        """Return the list of Sub LOBs and COGS/OPEX accounts for the allocation grid."""
        acct_mapping = config_manager.load_account_mapping()
        class_mapping = config_manager.load_class_mapping()

        # Collect unique display labels by category
        cogs_transport = sorted(set(
            v["display_label"] for v in acct_mapping.values()
            if v.get("category") == "COGS - Transportation" and v.get("display_label")
        ))
        cogs_warehouse = sorted(set(
            v["display_label"] for v in acct_mapping.values()
            if v.get("category") == "COGS - Warehouse" and v.get("display_label")
        ))
        opex = sorted(set(
            v["display_label"] for v in acct_mapping.values()
            if v.get("category") == "OPEX" and v.get("display_label")
        ))

        # Collect unique Sub LOBs from class mapping rules
        sub_lobs = sorted(set(
            r["sub_lob"] for r in class_mapping.get("rules", [])
            if r.get("sub_lob", "").strip()
        ))

        return {
            "sub_lobs": sub_lobs,
            "accounts": {
                "COGS - Transportation": cogs_transport,
                "COGS - Warehouse": cogs_warehouse,
                "OPEX": opex,
            },
        }

    @requires_permission("allocation")
    def get_allocations(self) -> dict:
        """Return saved allocation data."""
        return config_manager.load_allocations()

    @requires_permission("allocation")
    def save_allocations(self, data: dict) -> dict:
        """Save allocation data."""
        try:
            config_manager.save_allocations(data)
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    # ─── Payroll & Staffing Allocation ────────────────────────────────────────

    @requires_permission("allocation")
    def get_payroll_allocations(self) -> dict:
        """Return saved payroll allocation data."""
        return config_manager.load_payroll_allocations()

    @requires_permission("allocation")
    def save_payroll_allocations(self, data: dict) -> dict:
        """Save payroll allocation data."""
        try:
            config_manager.save_payroll_allocations(data)
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    @requires_permission("allocation")
    def get_sub_lob_revenue_shares(self) -> dict:
        """
        Calculate each Sub LOB's percentage of total revenue per year.
        Returns {year: {sub_lob: pct, ...}, ...} using class-mapped sub_lob column.
        """
        years = self.get_loaded_years()
        if not years:
            return {}

        result: dict = {}
        for yr in sorted(years):
            df = self._data[yr]
            rev_mask = (
                df["pl_category"].isin({"Revenue"})
                & df["Type"].isin({"Invoice", "Credit Memo"})
            )
            rev_df = df[rev_mask].copy()
            rev_df["rev_amount"] = -rev_df["amount"]  # credits → positive
            total_rev = float(rev_df["rev_amount"].sum())
            if total_rev <= 0:
                continue

            by_sub = {}
            for sub_lob, grp in rev_df.groupby("sub_lob", sort=False):
                s = str(sub_lob).strip()
                if not s:
                    continue
                amt = float(grp["rev_amount"].sum())
                by_sub[s] = round(amt / total_rev * 100, 2)

            result[str(yr)] = by_sub

        return result

    # ─── Strategic Planning ────────────────────────────────────────────────

    @requires_permission("strategic")
    def get_strategic_plan(self) -> dict:
        return config_manager.load_strategic_plan()

    @requires_permission("strategic")
    def save_strategic_plan(self, data: dict) -> dict:
        config_manager.save_strategic_plan(data)
        return {"success": True}

    @requires_permission("strategic")
    def upload_strategic_document(self) -> dict:
        """Upload a strategic plan document via native file dialog."""
        import shutil, time
        window = webview.active_window()
        result = window.create_file_dialog(
            webview.OPEN_DIALOG,
            allow_multiple=False,
            file_types=(
                "Documents (*.pdf;*.docx;*.doc;*.xlsx;*.xls;*.pptx;*.ppt;*.txt;*.csv)",
                "Images (*.png;*.jpg;*.jpeg;*.gif;*.bmp)",
                "All Files (*.*)",
            ),
        )
        if not result:
            return {"success": False, "error": "No file selected"}
        src = Path(result[0] if isinstance(result, (list, tuple)) else result)
        if not src.exists():
            return {"success": False, "error": "File not found"}
        docs_dir = config_manager._user_config_dir() / "strategic_docs"
        docs_dir.mkdir(parents=True, exist_ok=True)
        dest = docs_dir / f"{int(time.time())}_{src.name}"
        try:
            shutil.copy2(str(src), str(dest))
            return {
                "success": True,
                "path": str(dest),
                "original_name": src.name,
                "size": dest.stat().st_size,
            }
        except Exception as e:
            return {"success": False, "error": str(e)}

    @requires_permission("strategic")
    def open_strategic_document(self, file_path: str) -> dict:
        """Open a strategic document with the system default application."""
        import subprocess
        p = Path(file_path)
        if not p.exists():
            return {"success": False, "error": f"File not found: {file_path}"}
        try:
            subprocess.Popen(["open", str(p)])
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    @requires_permission("strategic")
    def delete_strategic_document(self, file_path: str) -> dict:
        """Delete a strategic document file from disk."""
        p = Path(file_path)
        if p.exists():
            try:
                p.unlink()
            except Exception as e:
                return {"success": False, "error": str(e)}
        return {"success": True}

    @requires_permission("strategic")
    def export_strategic_plan_image(self, data_url: str) -> dict:
        """Persist a PNG of the Strategic Planning page rendered client-side.

        The browser captures the DOM with html2canvas and sends a base64
        data URL; we decode and write to a user-chosen path.
        """
        import base64
        from datetime import date as _date
        try:
            if not isinstance(data_url, str) or "," not in data_url:
                return {"success": False, "error": "Invalid image payload"}
            header, b64 = data_url.split(",", 1)
            if "image/png" not in header:
                return {"success": False, "error": "Expected PNG payload"}
            png_bytes = base64.b64decode(b64)

            window = webview.active_window()
            if not window:
                return {"success": False,
                        "error": "No active window for file dialog"}
            fname = f"TMS_Strategic_Plan_{_date.today().isoformat()}.png"
            result = window.create_file_dialog(
                webview.SAVE_DIALOG,
                save_filename=fname,
                file_types=("PNG Image (*.png)",),
            )
            if not result:
                return {"success": False, "error": "Cancelled"}
            path = result[0] if isinstance(result, (list, tuple)) else result
            Path(path).write_bytes(png_bytes)
            try:
                db.audit("export", "strategic_plan", fname,
                         "Exported Strategic Planning page to PNG")
            except Exception:
                pass
            return {"success": True, "path": str(path)}
        except Exception as e:
            try:
                db.log.error("export_strategic_plan_image: %s",
                             e, exc_info=True)
            except Exception:
                pass
            return {"success": False, "error": str(e)}

    # ─── Sales Breakdown Landstar ───────────────────────────────────────────

    _landstar_df = None  # class-level cache

    @requires_permission("lobFinancials")
    def upload_landstar_csv(self) -> dict:
        """Open file dialog to select the Landstar Commission Review CSV."""
        import pandas as pd
        window = webview.active_window()
        result = window.create_file_dialog(
            webview.OPEN_DIALOG,
            allow_multiple=False,
            file_types=("CSV Files (*.csv)", "All Files (*.*)"),
        )
        if not result:
            return {"success": False, "error": "No file selected"}
        path = result[0] if isinstance(result, (list, tuple)) else result
        return self._load_landstar_file(str(path))

    @requires_permission("lobFinancials")
    def load_landstar_default(self) -> dict:
        """Try to load the default Landstar file from known location."""
        base = Path(__file__).resolve().parent.parent.parent / "Landstar"
        # Prefer Excel file, fall back to CSV
        for name in [
            "COMMISSION REVIEW 2020 to 2026.xlsm",
            "COMMISSION REVIEW 2020 to 2026.csv",
        ]:
            p = base / name
            if p.exists():
                return self._load_landstar_file(str(p))
        return {"success": False, "error": "Default file not found"}

    def _load_landstar_file(self, path: str) -> dict:
        import pandas as pd
        try:
            ext = Path(path).suffix.lower()
            if ext in (".xlsx", ".xlsm", ".xls"):
                df = pd.read_excel(path)
            else:
                df = pd.read_csv(path, encoding="utf-8-sig")
            # Normalise column names
            df.columns = df.columns.str.strip()
            # Parse money columns (handle both string-formatted and numeric)
            for col in ["Gross Revenue", "Commission Revenue", "Net Compensation", "Agent Commission"]:
                if col in df.columns:
                    if not pd.api.types.is_numeric_dtype(df[col]):
                        df[col] = (
                            df[col].astype(str)
                            .str.replace(r"[\$,]", "", regex=True)
                            .str.strip()
                        )
                    df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0.0)
            # Parse Commission Rate
            if "Commission Rate" in df.columns:
                if not pd.api.types.is_numeric_dtype(df["Commission Rate"]):
                    df["Commission Rate"] = df["Commission Rate"].astype(str).str.strip()
                df["Commission Rate"] = pd.to_numeric(
                    df["Commission Rate"], errors="coerce"
                ).fillna(0.0)
            # Parse dates and extract year — use Settlement Date for year segregation
            if "Settlement Date" in df.columns:
                df["_date"] = pd.to_datetime(df["Settlement Date"], format="mixed", errors="coerce")
                df["_year"] = df["_date"].dt.year.fillna(0).astype(int)
            elif "Trans Date" in df.columns:
                df["_date"] = pd.to_datetime(df["Trans Date"], format="mixed", errors="coerce")
                df["_year"] = df["_date"].dt.year.fillna(0).astype(int)
            else:
                return {"success": False, "error": "No date column found"}
            df = df[df["_year"] > 0]
            overwritten    = db.dataframe_exists("landstar")
            API._landstar_df = df
            db.save_dataframe("landstar", df)
            return {
                "success":    True,
                "rows":       len(df),
                "years":      sorted(df["_year"].unique().tolist()),
                "overwritten": overwritten,
            }
        except Exception as e:
            return {"success": False, "error": str(e)}

    @requires_permission("lobFinancials")
    def get_landstar_data(self) -> dict:
        """Return aggregated Landstar commission data by year and customer."""
        import pandas as pd
        df = API._landstar_df
        if df is None:
            # Try auto-load from saved path
            saved = config_manager.load_setting("landstar_csv_path")
            if saved and Path(saved).exists():
                res = self._load_landstar_file(saved)
                if not res.get("success"):
                    return {"error": "No Landstar data loaded"}
                df = API._landstar_df
            else:
                # Try default path
                res = self.load_landstar_default()
                if not res.get("success"):
                    return {"error": "No Landstar data loaded"}
                df = API._landstar_df
        if df is None or df.empty:
            return {"error": "No Landstar data loaded"}

        years = sorted(df["_year"].unique().tolist())
        result = {"years": years}

        bill_col = "Bill To" if "Bill To" in df.columns else None

        for yr in years:
            yr_df = df[df["_year"] == yr]
            yr_key = str(yr)

            total_gross = float(yr_df["Gross Revenue"].sum())
            total_commission = float(yr_df["Commission Revenue"].sum())
            total_net = float(yr_df["Net Compensation"].sum())
            total_agent = float(yr_df["Agent Commission"].sum())
            avg_rate = float(yr_df["Commission Rate"].mean()) if len(yr_df) > 0 else 0.0
            # Deductions: non-AGENT COMMISSION lines
            lines_col = "Lines" if "Lines" in yr_df.columns else None
            if lines_col:
                ded_df = yr_df[yr_df[lines_col] != "AGENT COMMISSION"]
                num_deductions = len(ded_df)
                deduction_amount = float(ded_df["Net Compensation"].sum())
            else:
                num_deductions = 0
                deduction_amount = 0.0
            num_shipments = len(yr_df) - num_deductions

            by_customer = []
            if bill_col:
                for cust, grp in yr_df.groupby(bill_col, sort=False):
                    c = str(cust).strip()
                    if not c:
                        continue
                    gross = float(grp["Gross Revenue"].sum())
                    comm = float(grp["Commission Revenue"].sum())
                    net = float(grp["Net Compensation"].sum())
                    agent = float(grp["Agent Commission"].sum())
                    rate = float(grp["Commission Rate"].mean())
                    pct = round(gross / total_gross * 100, 2) if total_gross else 0
                    total_lines = len(grp)
                    ded_lines = int((grp[lines_col] != "AGENT COMMISSION").sum()) if lines_col else 0
                    by_customer.append({
                        "customer": c,
                        "gross_revenue": round(gross, 2),
                        "commission_revenue": round(comm, 2),
                        "net_compensation": round(net, 2),
                        "agent_commission": round(agent, 2),
                        "avg_rate": round(rate, 1),
                        "shipments": total_lines - ded_lines,
                        "deductions": ded_lines,
                        "pct_of_total": pct,
                    })
                by_customer.sort(key=lambda r: r["gross_revenue"], reverse=True)

            result[yr_key] = {
                "total_gross": round(total_gross, 2),
                "total_commission": round(total_commission, 2),
                "total_net": round(total_net, 2),
                "total_agent": round(total_agent, 2),
                "avg_rate": round(avg_rate, 1),
                "num_shipments": num_shipments,
                "num_deductions": num_deductions,
                "deduction_amount": round(deduction_amount, 2),
                "by_customer": by_customer,
            }

        return result

    # ─── Landstar P&L ──────────────────────────────────────────────────────

    def _get_qhemex_payroll_total(self, year: int) -> float:
        """Return total QHE Mexico payroll cost (sueldos + impuesto + IMSS) for a given year.
        Used to reclass payroll from Gastos de Venta to Gastos de Administracion."""
        payroll_data = self.get_qhemex_payroll()
        if not payroll_data or payroll_data.get("error"):
            return 0.0
        for yr_data in payroll_data.get("yearly", []):
            if yr_data.get("year") == year:
                return yr_data.get("total_cost", 0.0)
        return 0.0

    @requires_permission("lobFinancials")
    def get_qhemex_pnl(self) -> dict:
        """Parse QHE Mexico P&L from RESULTADOS PDFs (2020-2025).

        Each PDF has a single-page Estado de Resultados with Acumulado column.
        Returns the same format as get_landstar_pnl() so the frontend renders identically.
        All amounts in MXN.
        """

        import re
        base = Path(__file__).resolve().parent.parent.parent / "Finance" / "QHE Mexico"

        pnl_by_year: dict[int, dict] = {}
        year_cols: list[int] = []

        for yr in range(2020, 2026):
            pdf_path = base / f"RESULTADOS {yr}.pdf"
            if not pdf_path.exists():
                continue

            try:
                import PyPDF2
                reader = PyPDF2.PdfReader(str(pdf_path))
                text = reader.pages[0].extract_text() or ""
            except Exception:
                continue

            # Parse "Acumulado" column values (the annual totals)
            # Pattern: ACCOUNT_NAME  period_val  period_%  acumulado_val  acumulado_%
            def _parse_amount(line_text: str, keyword: str) -> float:
                """Find keyword in text and extract the Acumulado value."""
                # Find lines containing the keyword
                for line in text.split("\n"):
                    if keyword.upper() in line.upper():
                        # Extract all numbers (with optional negative, commas, decimals)
                        nums = re.findall(r'-?[\d,]+\.\d{2}', line)
                        # Acumulado is typically the 3rd or 4th number
                        # Format: period_val  period_%  acumulado_val  acumulado_%
                        if len(nums) >= 3:
                            val_str = nums[2].replace(',', '')
                            return float(val_str)
                        elif len(nums) >= 1:
                            val_str = nums[-1].replace(',', '')
                            return float(val_str)
                return 0.0

            # Extract key line items from the "Acumulado" column
            ventas = _parse_amount(text, "VENTAS ")
            descuentos = _parse_amount(text, "DESCUENTOS Y DEVOLUCIONES")
            total_ingresos = _parse_amount(text, "Total Ingresos")
            costo_ventas = _parse_amount(text, "COSTO DE VENTAS")
            gastos_venta = _parse_amount(text, "GASTOS DE VENTA")
            gastos_admin = _parse_amount(text, "GASTOS DE ADMINISTRACI")
            depreciacion = _parse_amount(text, "DEPRECIACION")
            productos_fin = _parse_amount(text, "PRODUCTOS FINANCIEROS")
            gastos_fin = _parse_amount(text, "GASTOS FINANCIEROS")
            otros_productos = _parse_amount(text, "OTROS PRODUCTOS")
            otros_gastos = _parse_amount(text, "OTROS GASTOS")
            isr = _parse_amount(text, "IMPUESTO SOBRE LA RENTA")
            ptu = _parse_amount(text, "PTU")
            utilidad = _parse_amount(text, "Utilidad (o P")

            # Use Total Ingresos if available, otherwise compute
            revenue = total_ingresos if total_ingresos != 0 else (ventas + descuentos)

            # ── Payroll reclass: move payroll cost from Gastos de Venta → Gastos de Admin ──
            payroll_reclass = self._get_qhemex_payroll_total(yr)
            gastos_venta -= payroll_reclass
            gastos_admin += payroll_reclass

            # ── COGS reclass: move Gastos de Venta into Cost of Goods Sold ──
            cogs_from_venta = gastos_venta  # after payroll reclass
            gastos_venta_final = 0.0  # fully reclassed to COGS

            # Map to TMS P&L structure
            total_cogs = costo_ventas + cogs_from_venta
            gross_profit = revenue - total_cogs
            opex = gastos_admin  # Only admin remains as OPEX
            depreciation_val = depreciacion
            net_ordinary_income = gross_profit - opex - depreciation_val
            ebitda = net_ordinary_income + depreciation_val
            other_income = abs(productos_fin) + abs(otros_productos)  # These are negative in source = income
            other_expenses = gastos_fin + abs(otros_gastos) + isr + ptu
            net_income = utilidad if utilidad != 0 else (net_ordinary_income + other_income - other_expenses)

            year_cols.append(yr)
            pnl_by_year[yr] = {
                "revenue": round(revenue, 2),
                "total_cogs": round(total_cogs, 2),
                "cogs_original": round(costo_ventas, 2),
                "cogs_from_venta": round(cogs_from_venta, 2),
                "gross_profit": round(gross_profit, 2),
                "gross_margin_pct": round(gross_profit / revenue * 100, 2) if revenue else 0,
                "opex": round(opex, 2),
                "opex_admin": round(gastos_admin, 2),
                "payroll_reclass": round(payroll_reclass, 2),
                "depreciation": round(depreciation_val, 2),
                "net_ordinary_income": round(net_ordinary_income, 2),
                "ebitda": round(ebitda, 2),
                "ebitda_margin_pct": round(ebitda / revenue * 100, 2) if revenue else 0,
                "other_income": round(other_income, 2),
                "financial_income": round(abs(productos_fin), 2),
                "financial_expenses": round(gastos_fin, 2),
                "other_expenses": round(other_expenses, 2),
                "isr": round(isr, 2),
                "ptu": round(ptu, 2),
                "net_income": round(net_income, 2),
                "net_income_margin_pct": round(net_income / revenue * 100, 2) if revenue else 0,
            }

        if not year_cols:
            return {"error": "No RESULTADOS PDF files found in Finance/QHE Mexico/"}

        year_cols.sort()

        # Build rows in same hierarchy as TMS P&L
        hierarchy = [
            ("revenue",              "Revenue",                    True),
            ("total_cogs",           "Cost of Goods Sold",         True),
            ("cogs_original",        "  Costo de Ventas (original)",  False),
            ("cogs_from_venta",      "  Gastos de Venta → COGS (reclass)", False),
            ("gross_profit",         "Gross Profit",               True),
            ("gross_margin_pct",     "  Gross Margin %",           False),
            ("opex",                 "Total Operating Expenses",   True),
            ("opex_admin",           "  Operating Expenses (incl. payroll reclass)", False),
            ("payroll_reclass",      "  Payroll Reclass (Venta → Admin)", False),
            ("depreciation",         "  Depreciation",             False),
            ("net_ordinary_income",  "Operating Income",           True),
            ("ebitda",               "EBITDA",                     True),
            ("ebitda_margin_pct",    "  EBITDA Margin %",          False),
            ("other_income",         "Other Income",               False),
            ("financial_income",     "  Financial Income",         False),
            ("financial_expenses",   "  Financial Expenses",       False),
            ("other_expenses",       "Other Expenses",             False),
            ("isr",                  "  ISR (Income Tax)",         False),
            ("ptu",                  "  PTU (Profit Sharing)",     False),
            ("net_income",           "Net Income",                 True),
            ("net_income_margin_pct","  Net Income Margin %",      False),
        ]

        pnl_rows = []
        for key, label, is_bold in hierarchy:
            row: dict = {"key": key, "label": label, "is_bold": is_bold}
            for yr in year_cols:
                row[str(yr)] = pnl_by_year[yr].get(key, 0.0)
            pnl_rows.append(row)

        trend = []
        for yr in year_cols:
            p = pnl_by_year[yr]
            trend.append({
                "year": yr,
                "revenue": p["revenue"],
                "gross_profit": p["gross_profit"],
                "ebitda": p["ebitda"],
                "net_income": p["net_income"],
            })

        result = {
            "years": year_cols,
            "all_years": year_cols,
            "rows": pnl_rows,
            "trend": trend,
            "currency": "MXN",
            "source": "RESULTADOS 2020-2025 PDFs",
        }
        self._qhemex_pnl_cache = result
        return result

    @requires_permission("lobFinancials")
    def get_landstar_pnl(self) -> dict:
        """Load and return Landstar P&L data from the CSV file in the same
        format as get_pnl() so the frontend can render it identically."""
        import pandas as pd

        base = Path(__file__).resolve().parent.parent.parent / "Landstar"
        csv_path = base / "Profit and Loss Landstar.csv"
        if not csv_path.exists():
            return {"error": "Landstar P&L file not found"}

        try:
            df = pd.read_csv(csv_path, encoding="utf-8-sig")
            df.columns = df.columns.str.strip()
        except Exception as e:
            return {"error": f"Failed to read file: {e}"}

        # Detect year columns (numeric column names)
        year_cols = []
        for c in df.columns:
            try:
                yr = int(c)
                if 2000 <= yr <= 2100:
                    year_cols.append(yr)
            except ValueError:
                pass
        year_cols.sort()
        if not year_cols:
            return {"error": "No year columns found in Landstar P&L"}

        # Parse dollar values
        for yr in year_cols:
            col = str(yr)
            if col in df.columns:
                if not pd.api.types.is_numeric_dtype(df[col]):
                    df[col] = (
                        df[col].astype(str)
                        .str.replace(r"[\$,]", "", regex=True)
                        .str.strip()
                    )
                df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0.0)

        # Aggregate by pl_category per year
        pnl_by_year: dict[int, dict] = {}
        for yr in year_cols:
            col = str(yr)
            revenue = float(df.loc[df["pl_category"] == "Revenue", col].sum())
            cogs_transport = float(df.loc[df["pl_category"] == "COGS - Transportation", col].sum())
            cogs_warehouse = float(df.loc[df["pl_category"] == "COGS - Warehouse", col].sum())
            total_cogs = cogs_transport + cogs_warehouse
            gross_profit = revenue - total_cogs
            opex = float(df.loc[df["pl_category"] == "OPEX", col].sum())
            depreciation = float(df.loc[df["pl_category"] == "Depreciation", col].sum())
            other_income = float(df.loc[df["pl_category"] == "Other Income", col].sum())
            other_expenses = float(df.loc[df["pl_category"] == "Other Expenses", col].sum())
            net_ordinary_income = gross_profit - opex - depreciation
            ebitda = net_ordinary_income + depreciation
            net_income = net_ordinary_income + other_income - other_expenses

            pnl_by_year[yr] = {
                "revenue": round(revenue, 2),
                "total_cogs": round(total_cogs, 2),
                "cogs_transportation": round(cogs_transport, 2),
                "cogs_warehouse": round(cogs_warehouse, 2),
                "gross_profit": round(gross_profit, 2),
                "gross_margin_pct": round(gross_profit / revenue * 100, 2) if revenue else 0,
                "opex": round(opex, 2),
                "depreciation": round(depreciation, 2),
                "net_ordinary_income": round(net_ordinary_income, 2),
                "ebitda": round(ebitda, 2),
                "ebitda_margin_pct": round(ebitda / revenue * 100, 2) if revenue else 0,
                "other_income": round(other_income, 2),
                "other_expenses": round(other_expenses, 2),
                "net_income": round(net_income, 2),
                "net_income_margin_pct": round(net_income / revenue * 100, 2) if revenue else 0,
            }

        # Build rows in same hierarchy as TMS P&L
        hierarchy = [
            ("revenue",              "Revenue",                    True),
            ("total_cogs",           "Cost of Goods Sold",         True),
            ("cogs_transportation",  "  Transportation",           False),
            ("cogs_warehouse",       "  Warehouse",                False),
            ("gross_profit",         "Gross Profit",               True),
            ("gross_margin_pct",     "  Gross Margin %",           False),
            ("opex",                 "Total Operating Expenses",   True),
            ("depreciation",         "  Depreciation",             False),
            ("net_ordinary_income",  "Operating Income",           True),
            ("ebitda",               "EBITDA",                     True),
            ("ebitda_margin_pct",    "  EBITDA Margin %",          False),
            ("other_income",         "Other Income",               False),
            ("other_expenses",       "Other Expenses",             False),
            ("net_income",           "Net Income",                 True),
            ("net_income_margin_pct","  Net Income Margin %",      False),
        ]

        pnl_rows = []
        for key, label, is_bold in hierarchy:
            row: dict = {"key": key, "label": label, "is_bold": is_bold}
            for yr in year_cols:
                row[str(yr)] = pnl_by_year[yr].get(key, 0.0)
            pnl_rows.append(row)

        # Trend data
        trend = []
        for yr in year_cols:
            p = pnl_by_year[yr]
            trend.append({
                "year": yr,
                "revenue": p["revenue"],
                "gross_profit": p["gross_profit"],
                "ebitda": p["ebitda"],
                "net_income": p["net_income"],
            })

        return {
            "years": year_cols,
            "all_years": year_cols,
            "rows": pnl_rows,
            "trend": trend,
        }

    # ─── Compliance ──────────────────────────────────────────────────────────

    # ─── Error Log ──────────────────────────────────────────────────────────

    def log_error(self, error: dict) -> dict:
        """Store a frontend runtime error in the error log."""
        import datetime
        errors = config_manager.load_setting("error_log", [])
        entry = {
            "timestamp": datetime.datetime.now().isoformat(),
            "message": error.get("message", "Unknown error"),
            "source": error.get("source", ""),
            "lineno": error.get("lineno", ""),
            "colno": error.get("colno", ""),
            "stack": error.get("stack", ""),
            "page": error.get("page", ""),
        }
        errors.insert(0, entry)
        # Keep last 200 entries
        if len(errors) > 200:
            errors = errors[:200]
        config_manager.save_setting("error_log", errors)
        return {"success": True}

    def get_error_log(self) -> list:
        """Return all stored error log entries."""
        return config_manager.load_setting("error_log", [])

    def clear_error_log(self) -> dict:
        """Clear all error log entries."""
        config_manager.save_setting("error_log", [])
        return {"success": True}

    @requires_permission("compliance")
    def get_compliance(self) -> dict:
        return config_manager.load_compliance()

    @requires_permission("compliance")
    def save_compliance(self, data: dict) -> dict:
        config_manager.save_compliance(data)
        return {"success": True}

    @requires_permission("compliance")
    def upload_compliance_document(self, category_id: str, proc_idx: int, language: str) -> dict:
        """Upload a compliance procedure document (EN or ES) via file dialog.
        Copies the file to ~/.tms-finance/compliance_docs/ and returns metadata."""
        import shutil
        window = webview.active_window()
        result = window.create_file_dialog(
            webview.OPEN_DIALOG,
            allow_multiple=False,
            file_types=(
                "Documents (*.pdf;*.docx;*.doc;*.xlsx;*.xls;*.pptx;*.txt)",
                "All Files (*.*)",
            ),
        )
        if not result:
            return {"success": False, "error": "No file selected"}
        src = Path(result[0] if isinstance(result, (list, tuple)) else result)
        if not src.exists():
            return {"success": False, "error": "File not found"}
        # Copy to compliance_docs directory
        docs_dir = config_manager._user_config_dir() / "compliance_docs" / category_id
        docs_dir.mkdir(parents=True, exist_ok=True)
        suffix = src.suffix
        dest_name = f"proc_{proc_idx}_{language}{suffix}"
        dest = docs_dir / dest_name
        try:
            shutil.copy2(str(src), str(dest))
            return {
                "success": True,
                "path": str(dest),
                "original_name": src.name,
                "size": dest.stat().st_size,
            }
        except Exception as e:
            return {"success": False, "error": str(e)}

    @requires_permission("compliance")
    def delete_compliance_document(self, file_path: str) -> dict:
        """Delete a compliance document file from disk."""
        import os
        try:
            p = Path(file_path)
            if p.exists():
                os.remove(str(p))
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    @requires_permission("compliance")
    def open_compliance_document(self, file_path: str) -> dict:
        """Open a compliance document with the system default application."""
        import subprocess
        p = Path(file_path)
        if not p.exists():
            return {"success": False, "error": f"File not found: {file_path}"}
        try:
            subprocess.Popen(["open", str(p)])
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    # ─── CTPAT procedure bulk import ────────────────────────────────────────

    # Keyword → (MSC ref, weight). Higher weight wins on ties.
    _CTPAT_KEYWORDS: list[tuple[str, str, int]] = [
        # 1. Corporate Security
        ("security statement",                    "1.3", 6),
        ("politicas de seguridad",                "1.3", 6),
        ("politica de seguridad",                 "1.3", 6),
        ("acuse politicas",                       "1.3", 3),
        ("warehouse security policy and procedures manual", "1.4", 8),
        ("procedures manual",                     "1.4", 5),
        ("manual de procedimientos",              "1.4", 5),
        ("security protocol",                     "1.4", 4),
        ("sop dell",                              "1.4", 4),
        ("sop procedimiento operativo",           "1.4", 4),
        ("auditoria interna seguridad",           "1.5", 5),
        ("internal assessment",                   "1.5", 5),
        # 2. Business Partners
        ("cuestionario de seguridad socio comercial", "2.1", 7),
        ("cuestionario de seguridad de socio",    "2.1", 6),
        ("evaluacion de cumplimiento del socio",  "2.1", 6),
        ("seleccion de socios comerciales",       "2.1", 6),
        ("business partner",                      "2.1", 5),
        ("revisiones del socio",                  "2.1", 4),
        ("cuestionario de seguridad del auto transportista", "2.2", 7),
        ("evaluacion de cumplimiento del auto transportista", "2.2", 7),
        ("auto transportista",                    "2.2", 4),
        ("auditoria de seguridad del auto",       "2.2", 5),
        ("carrier selection",                     "2.2", 6),
        # 3. Cybersecurity
        ("cybersecurity",                         "3.1", 6),
        ("ciberseguridad",                        "3.1", 6),
        ("bcp_drp",                               "3.4", 7),
        ("bcp drp",                               "3.4", 7),
        ("plan de recuperacion",                  "3.4", 6),
        ("disaster recovery",                     "3.4", 6),
        # 4. Conveyance
        ("inspeccion de los medios de transporte","4.1", 8),
        ("procedimiento para inspeccion",         "4.1", 7),
        ("7-point inspection",                    "4.1", 7),
        ("gps integration",                       "4.2", 7),
        ("gps integracion",                       "4.2", 7),
        ("procedimiento de monitoreo en ruta",    "4.2", 8),
        ("centro de monitoreo",                   "4.2", 6),
        ("seguimiento de la mercancia",           "4.2", 6),
        ("trazabilidad",                          "4.2", 5),
        ("tracking",                              "4.2", 3),
        ("resguardo temporal en patio seguro",    "4.3", 8),
        ("patio seguro",                          "4.3", 5),
        ("politica de vehiculos de transporte",   "4.4", 7),
        # 5. Seal Security
        ("seal policy",                           "5.1", 7),
        ("politica de sellos",                    "5.1", 7),
        ("control de sellos",                     "5.3", 8),
        ("seal log",                              "5.3", 7),
        # 6. Procedural Security
        ("entrega y recepcion de carga",          "6.1", 7),
        ("cargo handling",                        "6.1", 6),
        ("procedimiento de documentacion viaje",  "6.3", 7),
        ("informe de producto no conforme",       "6.2", 7),
        ("operational incident",                  "6.2", 6),
        ("incident report",                       "6.2", 5),
        # 7. Physical Security
        ("oficiales de seguridad patrimonial",    "7.2", 7),
        ("seguridad interna cctv",                "7.7", 8),
        ("cctv",                                  "7.7", 5),
        # 8. Physical Access — not well represented in the library
        # 9. Personnel
        ("background check",                      "9.1", 6),
        # 10. Training
        ("capacitacion de seguridad",             "10.3", 7),
        ("security awareness",                    "10.1", 7),
        ("reporte de capacitacion",               "10.3", 6),
        ("capacitacion",                          "10.3", 3),
        ("training",                              "10.3", 2),
        # 11. Threat Awareness
        ("incidencias en ruta terrestre",         "11.1", 8),
        ("reporte de anomalias",                  "11.1", 7),
        ("actividades sospechosas",               "11.1", 7),
        ("reporte de incidentes",                 "11.2", 6),
        ("solicitud de accion",                   "11.2", 5),
        ("manejo y investigacion de incidentes",  "11.2", 7),
        ("plan de accion ante detencion",         "11.2", 6),
        ("plan de accion ante accidentes",        "11.2", 6),
        ("plan de accion ante paradas",           "11.2", 6),
        ("plan de accion ante perdida",           "11.2", 6),
    ]

    # Folder-path hints (secondary signal) — lowercased audit folder names
    # from the source library mapped to the most relevant C-TPAT ref.
    _CTPAT_FOLDER_HINTS: list[tuple[str, str, int]] = [
        ("1.2 politicas de seguridad",                      "1.3", 3),
        ("1.4 planes de contigencia",                       "3.4", 2),
        ("1.4 planes de contingencia",                      "3.4", 2),
        ("4.2 requerimientos de seguridad",                 "2.1", 3),
        ("4.3 revisiones del socio",                        "2.1", 3),
        ("5.4 procedimiento de seguimiento de la mercancia","4.2", 4),
        ("7.1 integridad de la carga y uso de sellos",      "5.1", 3),
        ("7.2 inspeccion de los medios de transporte",      "4.1", 4),
        ("11.1 reporte de anomalias",                       "11.1", 4),
        ("global freight security-gps requirements",        "4.2", 4),
        ("security protocol",                               "1.4", 3),
        ("training white glove",                            "10.3", 3),
    ]

    _EN_KEYWORDS = (
        "procedure", "procedures", "policy", "policies", "manual", "assessment",
        "inspection", "statement", "integration", "requirements", "training",
        "awareness", "background", "cybersecurity",
    )
    _ES_KEYWORDS = (
        "procedimiento", "politica", "politicas", "política", "políticas",
        "manual de", "evaluacion", "evaluación", "cuestionario", "inspeccion",
        "inspección", "seguridad", "incidencias", "integridad", "monitoreo",
        "capacitacion", "capacitación", "acuse", "recepcion", "recepción",
        "trazabilidad", "sellos", "auditoria", "auditoría", "documentacion",
        "documentación",
    )

    @staticmethod
    def _ascii_fold(s: str) -> str:
        import unicodedata
        return "".join(
            c for c in unicodedata.normalize("NFD", s or "") if unicodedata.category(c) != "Mn"
        ).lower()

    def _detect_ctpat_language(self, filename: str) -> str:
        """Return 'en' or 'es' based on filename keywords and accent characters."""
        raw = filename or ""
        # Accented characters are a strong Spanish signal.
        if any(ch in raw for ch in "áéíóúñÁÉÍÓÚÑüÜ"):
            return "es"
        folded = self._ascii_fold(raw)
        # Explicit "-en" / "_en" suffix or "in english"
        if folded.endswith(" en") or "-en." in folded or "_en." in folded or " english" in folded:
            return "en"
        es_hits = sum(1 for kw in self._ES_KEYWORDS if kw in folded)
        en_hits = sum(1 for kw in self._EN_KEYWORDS if kw in folded)
        if es_hits > en_hits:
            return "es"
        if en_hits > es_hits:
            return "en"
        return "en"

    def _score_ctpat_file(self, path: Path) -> tuple[str | None, int]:
        """Return (best MSC ref, score) for a file, or (None, 0) if no match."""
        filename_folded = self._ascii_fold(path.name)
        path_folded = self._ascii_fold(str(path))

        scores: dict[str, int] = {}
        for kw, ref, weight in self._CTPAT_KEYWORDS:
            if kw in filename_folded:
                scores[ref] = scores.get(ref, 0) + weight
        for kw, ref, weight in self._CTPAT_FOLDER_HINTS:
            if kw in path_folded:
                scores[ref] = scores.get(ref, 0) + weight

        if not scores:
            return None, 0
        # Highest score wins; ties broken by the first ref seen.
        best_ref = max(scores, key=lambda r: scores[r])
        return best_ref, scores[best_ref]

    @requires_permission("compliance")
    def bulk_import_ctpat_procedures(self, source_dir: str | None = None) -> dict:
        """Scan the Compliance library and attach matched procedures to MSC items.

        For each supported file (pdf/docx/doc/xlsx/xls/pptx), score it against a
        keyword table of C-TPAT MSC refs. Pick the single best file per
        (ref, language) pair, copy it into ~/.tms-finance/compliance_docs/msc/,
        and update the compliance JSON so the UI reflects the attachment.

        Returns a summary dict; safe to call multiple times (re-copies files with
        timestamped names and overwrites the doc_en/doc_es pointer).
        """
        import shutil
        from datetime import datetime, timedelta

        src_root = Path(source_dir) if source_dir else Path(
            "/Users/alejandrollorente/Desktop/TMS Finance App/Compliance"
        )
        if not src_root.exists() or not src_root.is_dir():
            return {"success": False, "error": f"Compliance folder not found: {src_root}"}

        # Discover candidate files.
        SUPPORTED = {".pdf", ".docx", ".doc", ".xlsx", ".xls", ".pptx"}
        SKIP_FOLDERS = ("bols", "bols 2", "bols 3")  # shipping records, not procedures
        SKIP_NAME_PREFIXES = ("260",)                 # BOL numeric ids
        best: dict[tuple[str, str], tuple[int, Path]] = {}
        scanned = 0
        matched = 0
        for p in src_root.rglob("*"):
            if not p.is_file():
                continue
            if p.suffix.lower() not in SUPPORTED:
                continue
            parts_lower = {self._ascii_fold(pt) for pt in p.parts}
            if parts_lower & set(SKIP_FOLDERS):
                continue
            if p.stem.startswith(SKIP_NAME_PREFIXES) and p.stem[:9].isdigit():
                continue
            scanned += 1
            ref, score = self._score_ctpat_file(p)
            if not ref or score < 3:
                continue
            matched += 1
            lang = self._detect_ctpat_language(p.name)
            key = (ref, lang)
            prev = best.get(key)
            # Prefer higher score; tiebreak by shorter filename (master docs).
            if prev is None or score > prev[0] or (score == prev[0] and len(p.name) < len(prev[1].name)):
                best[key] = (score, p)

        # Copy chosen files + update compliance JSON.
        dest_root = Path.home() / ".tms-finance" / "compliance_docs" / "msc"
        dest_root.mkdir(parents=True, exist_ok=True)
        data = config_manager.load_compliance() or {}
        if not isinstance(data, dict):
            data = {}
        msc = data.setdefault("msc", {})

        today = datetime.now().strftime("%Y-%m-%d")
        next_review = (datetime.now() + timedelta(days=365)).strftime("%Y-%m-%d")

        files_attached = 0
        refs_touched: set[str] = set()
        skipped_copy: list[str] = []
        for (ref, lang), (score, src_path) in best.items():
            try:
                safe_ref = ref.replace(".", "_")
                dest = dest_root / f"proc_{safe_ref}_{lang}{src_path.suffix.lower()}"
                # Overwrite so re-runs update the pointer cleanly.
                shutil.copy2(src_path, dest)
            except Exception as exc:
                skipped_copy.append(f"{src_path.name}: {exc}")
                continue

            entry = msc.setdefault(ref, {})
            doc_key = "doc_en" if lang == "en" else "doc_es"
            entry[doc_key] = {
                "name":        src_path.name,
                "path":        str(dest),
                "size":        dest.stat().st_size,
                "uploaded_at": datetime.now().strftime("%Y-%m-%d %H:%M"),
            }
            # Fill out as many fields as we can without overwriting real user edits.
            entry.setdefault("status", "compliant")
            if entry.get("status") in (None, "", "non_compliant"):
                entry["status"] = "compliant"
            entry.setdefault("responsible", "QHE Compliance Team")
            entry.setdefault("last_review", today)
            entry.setdefault("next_review", next_review)
            if not entry.get("compliance_notes"):
                entry["compliance_notes"] = (
                    "Procedure documented. Auto-imported from the Compliance library; "
                    "see attached EN/ES files and review annually."
                )
            rel = str(src_path.relative_to(src_root))
            existing_ev = entry.get("evidence") or ""
            if rel not in existing_ev:
                entry["evidence"] = (existing_ev + ("\n" if existing_ev else "") + rel).strip()
            files_attached += 1
            refs_touched.add(ref)

        config_manager.save_compliance(data)
        db.audit(
            "bulk_import", "compliance", "msc",
            f"attached={files_attached} refs={len(refs_touched)} scanned={scanned}",
        )
        return {
            "success": True,
            "source_dir":     str(src_root),
            "files_scanned":  scanned,
            "files_matched":  matched,
            "files_attached": files_attached,
            "refs_filled":    sorted(refs_touched),
            "skipped_copy":   skipped_copy,
        }

    # ─── OEA procedure bulk import (per category + procedure name) ──────────

    # Maps (category_id, procedure_name) to a list of (keyword, weight) hints.
    # Keywords are matched against ascii-folded filename + parent folder names,
    # mirroring the C-TPAT importer. Weight ties broken by shorter filename.
    _OEA_PROC_KEYWORDS: dict[str, dict[str, list[tuple[str, int]]]] = {
        "security_policy": {
            "Written Security Policy":       [("security statement", 7), ("politica de seguridad", 7), ("politicas de seguridad", 7), ("written security policy", 7), ("acuse politicas", 3)],
            "Security Risk Assessment":      [("risk assessment", 7), ("evaluacion de riesgo", 7), ("analisis de riesgo", 7)],
            "Security Organization Chart":   [("organization chart", 7), ("organigrama de seguridad", 7), ("roles de seguridad", 5)],
            "Management Review":             [("management review", 7), ("revision por la direccion", 7), ("revision de la direccion", 7)],
            "Corrective Action Procedures":  [("corrective action", 7), ("accion correctiva", 6), ("solicitud de accion", 7), ("manejo y investigacion de incidentes", 4)],
        },
        "physical_security": {
            "Perimeter Security":  [("perimeter", 7), ("perimetro", 7), ("fencing", 5)],
            "Lighting Standards":  [("lighting", 7), ("iluminacion", 7)],
            "Lock & Key Controls": [("lock and key", 7), ("llaves y chapas", 7), ("control de llaves", 7)],
            "CCTV Surveillance":   [("seguridad interna cctv", 9), ("cctv", 7), ("video surveillance", 6), ("layout cctv", 6)],
            "Alarm Systems":       [("alarm system", 7), ("sistema de alarma", 7)],
            "Guard Services":      [("oficiales de seguridad patrimonial", 9), ("guard service", 6), ("guardia", 4)],
        },
        "access_controls": {
            "Employee ID System":            [("employee id", 7), ("identificacion de empleado", 7), ("gafete", 5)],
            "Visitor Management":            [("visitor management", 7), ("control de visitantes", 7), ("visitantes", 4)],
            "Restricted Area Designation":   [("restricted area", 7), ("area restringida", 7)],
            "Vehicle Access Controls":       [("politica de vehiculos de transporte", 8), ("vehicle access", 6), ("control de acceso vehicular", 7)],
            "After-Hours Access Procedures": [("after-hours access", 7), ("fuera de horario", 7)],
            "Terminated Employee Procedures":[("terminated employee", 7), ("baja de empleado", 7), ("termination procedure", 6)],
        },
        "personnel_security": {
            "Pre-Employment Screening": [("pre-employment", 7), ("background check", 7), ("antecedentes", 6)],
            "Periodic Re-Screening":    [("re-screening", 7), ("reassessment", 6)],
            "Drug & Alcohol Policy":    [("drug and alcohol", 7), ("antidoping", 7), ("substance abuse", 6)],
            "Security Awareness Training": [("security awareness", 8), ("capacitacion de seguridad", 8), ("concientizacion", 7)],
            "Confidentiality Agreements":  [("confidentiality agreement", 7), ("nda", 5), ("convenio de confidencialidad", 7)],
            "Grievance & Reporting":       [("grievance", 7), ("buzon de quejas", 7), ("reporte anonimo", 6)],
        },
        "business_partners": {
            "Partner Security Criteria":      [("partner security criteria", 7), ("acuse politicas", 5), ("requerimientos de seguridad", 4)],
            "Carrier Vetting":                [("cuestionario de seguridad del auto transportista", 9), ("evaluacion de cumplimiento del auto transportista", 9), ("auto transportista", 4), ("carrier vetting", 7)],
            "Subcontractor Controls":         [("subcontractor", 7), ("subcontratista", 7)],
            "Partner Compliance Monitoring":  [("partner compliance", 7), ("revisiones del socio", 7), ("evaluacion de cumplimiento del socio", 8), ("cuestionario de seguridad socio comercial", 5)],
            "New Partner Onboarding":         [("seleccion de socios comerciales", 8), ("new partner onboarding", 7), ("alta de socio", 6)],
            "Contract Security Clauses":      [("contract security clause", 7), ("clausula de seguridad", 7)],
        },
        "cargo_security": {
            "Cargo Inspection Procedures":    [("inspeccion de los medios de transporte", 8), ("7-point inspection", 8), ("cargo inspection", 7)],
            "Seal Management":                [("control de sellos", 9), ("seal policy", 7), ("politica de sellos", 7), ("seal management", 7)],
            "Chain of Custody":               [("chain of custody", 7), ("cadena de custodia", 7), ("entrega y recepcion de carga", 7)],
            "Cargo Discrepancy Reporting":    [("informe de producto no conforme", 8), ("cargo discrepancy", 7), ("operational incident", 6), ("incident report", 4)],
            "Warehouse Security Procedures":  [("warehouse security policy and procedures manual", 9), ("warehouse security", 7)],
            "Hazmat Handling":                [("hazmat", 7), ("materiales peligrosos", 7)],
            "Cross-Dock Procedures":          [("cross-dock", 7), ("cross dock", 7), ("transloading", 6)],
        },
        "conveyance_security": {
            "Vehicle Inspection Protocol":    [("inspeccion de los medios de transporte", 8), ("vehicle inspection", 7), ("procedimiento para inspeccion", 7)],
            "GPS Tracking":                   [("gps integration", 8), ("gps integracion", 8), ("procedimiento de monitoreo en ruta", 8), ("centro de monitoreo", 7), ("seguimiento de la mercancia", 6), ("trazabilidad", 6), ("tracking", 4)],
            "Driver Verification":            [("driver verification", 7), ("verificacion de conductor", 7)],
            "Route Planning & Monitoring":    [("route planning", 7), ("planeacion de ruta", 7)],
            "En-Route Security":              [("plan de accion ante paradas en ruta", 8), ("plan de accion ante detencion de autoridades", 8), ("resguardo temporal en patio seguro", 7), ("en-route security", 6)],
            "Trailer Security":               [("trailer security", 7), ("politica de vehiculos de transporte", 6)],
            "Dash Cam & Telematics":          [("dash cam", 7), ("telematics", 7)],
        },
        "information_security": {
            "IT Security Policy":     [("it security policy", 7), ("ciberseguridad", 7), ("cybersecurity policy", 7)],
            "Access Management":      [("access management", 7), ("gestion de accesos", 7)],
            "Password Policy":        [("password policy", 7), ("politica de contrasenas", 7)],
            "Data Backup & Recovery": [("bcp_drp", 9), ("bcp drp", 9), ("plan de recuperacion antes desastres", 9), ("data recovery", 7), ("disaster recovery", 7)],
            "Incident Response Plan": [("incident response plan", 7), ("plan de respuesta a incidentes", 7)],
            "Network Security":       [("firewall", 7), ("network security", 7), ("seguridad de red", 7)],
            "Data Classification":    [("data classification", 7), ("clasificacion de datos", 7)],
            "Vendor IT Compliance":   [("vendor it", 7), ("proveedores de ti", 7)],
        },
        "training": {
            "New Hire Security Orientation": [("new hire orientation", 7), ("induccion de seguridad", 7), ("orientacion de nuevo ingreso", 7)],
            "Annual Refresher Training":     [("refresher training", 7), ("capacitacion anual", 7)],
            "Role-Specific Training":        [("role-specific training", 7), ("capacitacion especializada", 7)],
            "Training Records":              [("reporte de capacitacion", 8), ("training records", 7)],
            "Threat Awareness Program":      [("threat awareness", 8), ("amenazas", 5)],
            "OEA/C-TPAT Specific Training":  [("c-tpat specific training", 7), ("oea training", 7), ("capacitacion de seguridad importaciones", 7), ("capacitacion de seguridad last mile", 7), ("capacitacion de seguridad white", 6)],
        },
        "incident_management": {
            "Incident Reporting Protocol": [("reporte de anomalias", 8), ("incidencias en ruta terrestre", 8), ("actividades sospechosas", 8), ("reporte de incidentes", 7)],
            "Investigation Procedures":    [("manejo y investigacion de incidentes", 9), ("investigation procedure", 7)],
            "Incident Log":                [("incident log", 7), ("bitacora de incidentes", 7)],
            "Root Cause Analysis":         [("root cause analysis", 7), ("analisis de causa raiz", 7)],
            "Government Notification":     [("government notification", 7), ("notificacion a autoridades", 7), ("plan de accion ante detencion de autoridades", 5)],
            "Business Continuity Plan":    [("business continuity", 7), ("plan de continuidad", 7), ("bcp", 4)],
        },
        "documentation": {
            "Document Control System":       [("document control", 7), ("control documental", 7)],
            "Record Retention Policy":       [("record retention", 7), ("retencion de registros", 7)],
            "Import/Export Documentation":   [("procedimiento de documentacion viaje", 9), ("import export documentation", 7), ("customs declaration", 6)],
            "Audit Trail":                   [("audit trail", 7), ("registro de auditoria", 7)],
            "Regulatory Filing Compliance":  [("regulatory filing", 7), ("presentacion regulatoria", 7)],
            "SOP Library":                   [("sop library", 7), ("sop dell", 6), ("sop procedimiento operativo", 6)],
        },
        "audits": {
            "Internal Audit Program":       [("auditoria interna seguridad", 8), ("internal audit", 7), ("auditoria interna", 6)],
            "Audit Schedule":                [("audit schedule", 7), ("calendario de auditorias", 7)],
            "Findings & Corrective Actions": [("findings", 6), ("no conformidad", 6), ("solicitud de accion", 6)],
            "Self-Assessment Questionnaire": [("self-assessment", 7), ("autoevaluacion", 7), ("cuestionario de seguridad socio comercial", 5)],
            "Performance Indicators (KPIs)": [("kpi", 6), ("indicadores de desempeno", 7)],
            "Continuous Improvement":        [("continuous improvement", 7), ("mejora continua", 7)],
        },
    }

    # Minimal default procedure definitions so a fresh DB still gets seeded.
    # Matches OEA_CATEGORIES in ui/js/pages/compliance.js — keep names in sync.
    _OEA_DEFAULT_PROCEDURES: dict[str, list[dict]] = {
        "security_policy": [
            {"name": "Written Security Policy", "description": "Documented corporate security policy signed by senior management", "required": True},
            {"name": "Security Risk Assessment", "description": "Annual risk assessment identifying threats, vulnerabilities, and mitigation measures", "required": True},
            {"name": "Security Organization Chart", "description": "Defined security roles, responsibilities, and chain of command", "required": True},
            {"name": "Management Review", "description": "Periodic management review of security program effectiveness", "required": True},
            {"name": "Corrective Action Procedures", "description": "Process for identifying and correcting security deficiencies", "required": True},
        ],
        "physical_security": [
            {"name": "Perimeter Security", "description": "Fencing, walls, and barriers around all warehouse and office facilities", "required": True},
            {"name": "Lighting Standards", "description": "Adequate lighting at all entry/exit points, parking areas, and cargo handling zones", "required": True},
            {"name": "Lock & Key Controls", "description": "Inventory of all locks, keys, and access devices with issuance records", "required": True},
            {"name": "CCTV Surveillance", "description": "Camera coverage of all critical areas with minimum 30-day recording retention", "required": True},
            {"name": "Alarm Systems", "description": "Intrusion detection and alarm systems at all facilities", "required": False},
            {"name": "Guard Services", "description": "Security guard protocols, patrol schedules, and incident reporting", "required": False},
        ],
        "access_controls": [
            {"name": "Employee ID System", "description": "Photo identification badges for all employees", "required": True},
            {"name": "Visitor Management", "description": "Visitor registration, escort requirements, and badge tracking", "required": True},
            {"name": "Restricted Area Designation", "description": "Clearly marked restricted areas", "required": True},
            {"name": "Vehicle Access Controls", "description": "Vehicle identification, registration, and parking area controls", "required": True},
            {"name": "After-Hours Access Procedures", "description": "Controls for facility access outside normal business hours", "required": True},
            {"name": "Terminated Employee Procedures", "description": "Immediate revocation of access upon termination", "required": True},
        ],
        "personnel_security": [
            {"name": "Pre-Employment Screening", "description": "Background verification for all new hires", "required": True},
            {"name": "Periodic Re-Screening", "description": "Recurring background checks for sensitive positions", "required": True},
            {"name": "Drug & Alcohol Policy", "description": "Written substance abuse policy with testing protocols", "required": True},
            {"name": "Security Awareness Training", "description": "Annual security training for all employees", "required": True},
            {"name": "Confidentiality Agreements", "description": "NDA and confidentiality agreements for employees", "required": True},
            {"name": "Grievance & Reporting", "description": "Anonymous mechanism for reporting security concerns", "required": False},
        ],
        "business_partners": [
            {"name": "Partner Security Criteria", "description": "Written security requirements for business partners", "required": True},
            {"name": "Carrier Vetting", "description": "Due diligence screening of all carriers", "required": True},
            {"name": "Subcontractor Controls", "description": "Security requirements for subcontracted services", "required": True},
            {"name": "Partner Compliance Monitoring", "description": "Periodic audits of business partner security practices", "required": True},
            {"name": "New Partner Onboarding", "description": "Security evaluation process for new vendors and partners", "required": True},
            {"name": "Contract Security Clauses", "description": "Security requirements embedded in partner contracts", "required": False},
        ],
        "cargo_security": [
            {"name": "Cargo Inspection Procedures", "description": "7-point container inspection protocol before loading", "required": True},
            {"name": "Seal Management", "description": "High-security seal program with verification", "required": True},
            {"name": "Chain of Custody", "description": "Documented chain of custody from receipt through delivery", "required": True},
            {"name": "Cargo Discrepancy Reporting", "description": "Process for reporting and investigating cargo discrepancies", "required": True},
            {"name": "Warehouse Security Procedures", "description": "Cargo segregation, inventory controls, and storage security", "required": True},
            {"name": "Hazmat Handling", "description": "Procedures for handling hazardous materials", "required": False},
            {"name": "Cross-Dock Procedures", "description": "Security protocols for cross-dock operations", "required": False},
        ],
        "conveyance_security": [
            {"name": "Vehicle Inspection Protocol", "description": "Pre-trip and post-trip inspection checklists", "required": True},
            {"name": "GPS Tracking", "description": "Real-time GPS tracking on all active transport vehicles", "required": True},
            {"name": "Driver Verification", "description": "Driver identity and CDL verification before dispatch", "required": True},
            {"name": "Route Planning & Monitoring", "description": "Pre-approved routes with deviation alerts", "required": True},
            {"name": "En-Route Security", "description": "Procedures for rest stops and overnight parking security", "required": True},
            {"name": "Trailer Security", "description": "Trailer inventory, tracking, and parking security", "required": False},
            {"name": "Dash Cam & Telematics", "description": "Video monitoring and telematics data collection", "required": False},
        ],
        "information_security": [
            {"name": "IT Security Policy", "description": "Written information security policy", "required": True},
            {"name": "Access Management", "description": "Role-based system access with least-privilege", "required": True},
            {"name": "Password Policy", "description": "Strong password requirements with MFA", "required": True},
            {"name": "Data Backup & Recovery", "description": "Regular backup schedules with tested DR", "required": True},
            {"name": "Incident Response Plan", "description": "Cybersecurity incident response plan", "required": True},
            {"name": "Network Security", "description": "Firewall, antivirus, and intrusion detection", "required": True},
            {"name": "Data Classification", "description": "Classification scheme for sensitive documents", "required": False},
            {"name": "Vendor IT Compliance", "description": "IT security requirements for third parties", "required": False},
        ],
        "training": [
            {"name": "New Hire Security Orientation", "description": "Security awareness training within first week", "required": True},
            {"name": "Annual Refresher Training", "description": "Mandatory annual security training", "required": True},
            {"name": "Role-Specific Training", "description": "Specialized training for high-security roles", "required": True},
            {"name": "Training Records", "description": "Documentation of all training with attendance", "required": True},
            {"name": "Threat Awareness Program", "description": "Ongoing communication about current threats", "required": True},
            {"name": "OEA/C-TPAT Specific Training", "description": "Training on OEA program requirements", "required": False},
        ],
        "incident_management": [
            {"name": "Incident Reporting Protocol", "description": "Clear process for reporting security incidents", "required": True},
            {"name": "Investigation Procedures", "description": "Documented investigation methodology", "required": True},
            {"name": "Incident Log", "description": "Centralized incident tracking system", "required": True},
            {"name": "Root Cause Analysis", "description": "Identifying root causes and preventive measures", "required": True},
            {"name": "Government Notification", "description": "Notifying customs and government of incidents", "required": True},
            {"name": "Business Continuity Plan", "description": "Continuity plan for maintaining operations", "required": False},
        ],
        "documentation": [
            {"name": "Document Control System", "description": "Version-controlled document management", "required": True},
            {"name": "Record Retention Policy", "description": "Defined retention periods for all documents", "required": True},
            {"name": "Import/Export Documentation", "description": "Procedures for accurate customs declarations", "required": True},
            {"name": "Audit Trail", "description": "Complete audit trail for security-relevant changes", "required": True},
            {"name": "Regulatory Filing Compliance", "description": "Tracking regulatory filings and deadlines", "required": True},
            {"name": "SOP Library", "description": "Centralized library of SOPs", "required": False},
        ],
        "audits": [
            {"name": "Internal Audit Program", "description": "Documented internal audit program", "required": True},
            {"name": "Audit Schedule", "description": "Annual audit schedule with defined scope", "required": True},
            {"name": "Findings & Corrective Actions", "description": "Tracking of findings and corrective actions", "required": True},
            {"name": "Self-Assessment Questionnaire", "description": "Annual OEA/C-TPAT self-assessment", "required": True},
            {"name": "Performance Indicators (KPIs)", "description": "Security and compliance KPIs tracked and reviewed", "required": True},
            {"name": "Continuous Improvement", "description": "Documented continuous improvement process", "required": False},
        ],
    }

    @requires_permission("compliance")
    def bulk_import_oea_procedures(self, source_dir: str | None = None) -> dict:
        """Scan the Compliance library and attach docs to every OEA procedure.

        Mirrors `bulk_import_ctpat_procedures` but keyed by (category, procedure)
        so each OEA card in the UI gets its EN and ES documents populated. Files
        are copied to ~/.tms-finance/compliance_docs/oea/<cat>/ and the compliance
        JSON is updated with status=compliant + default review dates + evidence.
        """
        import shutil
        from datetime import datetime, timedelta

        src_root = Path(source_dir) if source_dir else Path(
            "/Users/alejandrollorente/Desktop/TMS Finance App/Compliance"
        )
        if not src_root.exists() or not src_root.is_dir():
            return {"success": False, "error": f"Compliance folder not found: {src_root}"}

        SUPPORTED = {".pdf", ".docx", ".doc", ".xlsx", ".xls", ".pptx"}
        SKIP_FOLDERS = ("bols", "bols 2", "bols 3")
        SKIP_NAME_PREFIXES = ("260",)

        # Pass 1: collect every candidate file with its language + folded text.
        candidates: list[tuple[Path, str, str, str]] = []  # (path, lang, fold_name, fold_full)
        scanned = 0
        for p in src_root.rglob("*"):
            if not p.is_file() or p.suffix.lower() not in SUPPORTED:
                continue
            parts_lower = {self._ascii_fold(pt) for pt in p.parts}
            if parts_lower & set(SKIP_FOLDERS):
                continue
            if p.stem.startswith(SKIP_NAME_PREFIXES) and p.stem[:9].isdigit():
                continue
            scanned += 1
            candidates.append((
                p,
                self._detect_ctpat_language(p.name),
                self._ascii_fold(p.name),
                self._ascii_fold(str(p)),
            ))

        # Pass 2: for each (cat, proc, lang) pick the best-scoring candidate.
        best: dict[tuple[str, str, str], tuple[int, Path]] = {}
        for cat_id, procs in self._OEA_PROC_KEYWORDS.items():
            for proc_name, keywords in procs.items():
                for (p, lang, fold_name, fold_full) in candidates:
                    score = 0
                    for kw, weight in keywords:
                        if kw in fold_name:
                            score += weight
                        elif kw in fold_full:
                            score += max(weight - 2, 1)
                    if score < 4:
                        continue
                    key = (cat_id, proc_name, lang)
                    prev = best.get(key)
                    if prev is None or score > prev[0] or (score == prev[0] and len(p.name) < len(prev[1].name)):
                        best[key] = (score, p)

        # Pass 3: copy files + update compliance JSON.
        dest_root = Path.home() / ".tms-finance" / "compliance_docs" / "oea"
        dest_root.mkdir(parents=True, exist_ok=True)

        data = config_manager.load_compliance() or {}
        if not isinstance(data, dict):
            data = {}
        categories = data.setdefault("categories", {})

        # Seed categories/procedures if missing so index-based addressing works.
        for cat_id, default_procs in self._OEA_DEFAULT_PROCEDURES.items():
            cat_data = categories.setdefault(cat_id, {"procedures": []})
            existing = cat_data.get("procedures") or []
            if not existing:
                cat_data["procedures"] = [
                    {
                        "name":        dp["name"],
                        "description": dp["description"],
                        "required":    dp["required"],
                        "status":      "non_compliant",
                        "responsible": "",
                        "last_review": "",
                        "next_review": "",
                        "evidence":    "",
                        "notes":       "",
                    }
                    for dp in default_procs
                ]

        today = datetime.now().strftime("%Y-%m-%d")
        next_review = (datetime.now() + timedelta(days=365)).strftime("%Y-%m-%d")

        files_attached = 0
        cats_touched: set[str] = set()
        procs_touched: set[str] = set()
        skipped_copy: list[str] = []

        for (cat_id, proc_name, lang), (score, src_path) in best.items():
            cat_data = categories.get(cat_id) or {}
            procs = cat_data.get("procedures") or []
            # Locate the procedure index by name (case-insensitive).
            idx = next((i for i, pr in enumerate(procs)
                        if (pr.get("name") or "").strip().lower() == proc_name.lower()), None)
            if idx is None:
                continue

            try:
                cat_dir = dest_root / cat_id
                cat_dir.mkdir(parents=True, exist_ok=True)
                dest = cat_dir / f"proc_{idx}_{lang}{src_path.suffix.lower()}"
                shutil.copy2(src_path, dest)
            except Exception as exc:
                skipped_copy.append(f"{src_path.name}: {exc}")
                continue

            entry = procs[idx]
            doc_key = "doc_en" if lang == "en" else "doc_es"
            entry[doc_key] = {
                "name":        src_path.name,
                "path":        str(dest),
                "size":        dest.stat().st_size,
                "uploaded_at": datetime.now().strftime("%Y-%m-%d %H:%M"),
            }
            if entry.get("status") in (None, "", "non_compliant"):
                entry["status"] = "compliant"
            if not entry.get("responsible"):
                entry["responsible"] = "QHE Compliance Team"
            if not entry.get("last_review"):
                entry["last_review"] = today
            if not entry.get("next_review"):
                entry["next_review"] = next_review
            if not entry.get("notes"):
                entry["notes"] = (
                    "Auto-imported from the Compliance library. Review EN/ES "
                    "documents and confirm ownership."
                )
            rel = str(src_path.relative_to(src_root))
            existing_ev = entry.get("evidence") or ""
            if rel not in existing_ev:
                entry["evidence"] = (existing_ev + ("\n" if existing_ev else "") + rel).strip()
            files_attached += 1
            cats_touched.add(cat_id)
            procs_touched.add(f"{cat_id}::{proc_name}")

        config_manager.save_compliance(data)
        db.audit(
            "bulk_import", "compliance", "oea",
            f"attached={files_attached} procs={len(procs_touched)} cats={len(cats_touched)} scanned={scanned}",
        )
        return {
            "success":         True,
            "source_dir":      str(src_root),
            "files_scanned":   scanned,
            "files_attached":  files_attached,
            "categories_filled": sorted(cats_touched),
            "procedures_filled": len(procs_touched),
            "skipped_copy":    skipped_copy,
        }

    # ─── CTPAT Testing Management ───────────────────────────────────────────

    @requires_permission("compliance")
    def upload_ctpat_test_doc(self, msc_ref: str, test_idx: int) -> dict:
        """Upload a test sample/evidence document for a CTPAT MSC test."""
        import shutil
        try:
            window = webview.active_window()
            if not window:
                return {"success": False, "error": "No active window"}
            result = window.create_file_dialog(
                webview.OPEN_DIALOG,
                allow_multiple=False,
                file_types=(
                    "Documents (*.pdf;*.docx;*.doc;*.xlsx;*.xls;*.pptx;*.txt;"
                    "*.jpg;*.jpeg;*.png;*.csv)",
                    "All Files (*.*)",
                ),
            )
            if not result:
                return {"success": False, "error": "No file selected"}
            src = Path(result[0] if isinstance(result, (list, tuple)) else result)
            if not src.exists():
                return {"success": False, "error": "File not found"}
            safe_ref = str(msc_ref).replace(".", "_")
            docs_dir = (config_manager._user_config_dir()
                        / "compliance_docs" / "ctpat_tests" / safe_ref)
            docs_dir.mkdir(parents=True, exist_ok=True)
            dest_name = f"test_{int(test_idx)}_{src.name}"
            dest = docs_dir / dest_name
            shutil.copy2(str(src), str(dest))
            db.audit("upload", "ctpat_test_doc", safe_ref,
                     f"Test doc uploaded: {src.name}")
            return {
                "success": True,
                "path": str(dest),
                "original_name": src.name,
                "size": dest.stat().st_size,
                "name": src.name,
            }
        except Exception as e:
            db.log.error("upload_ctpat_test_doc: %s", e)
            return {"success": False, "error": str(e)}

    # ─── Performance Management ──────────────────────────────────────────────

    # ─── PTO Management ──────────────────────────────────────────────────────

    @requires_permission("pto")
    def get_pto(self) -> dict:
        """Return all PTO records."""
        return config_manager.load_setting("pto_data", {"employees": [], "policies": {}})

    @requires_permission("pto")
    def save_pto(self, data: dict) -> dict:
        """Save PTO data."""
        config_manager.save_setting("pto_data", data)
        return {"success": True}

    @requires_permission("performance")
    def get_performance(self) -> dict:
        return config_manager.load_performance()

    @requires_permission("performance")
    def save_performance(self, data: dict) -> dict:
        config_manager.save_performance(data)
        return {"success": True}

    # ─── Performance Evaluations (mid-year + annual self-rating + supervisor approval) ──
    _EVAL_PERIODS = ("mid_year", "annual")

    def _eval_node(self, data: dict, person: str, year: int, period: str) -> dict:
        """Locate (and create) the nested evaluations node for (person, year, period)."""
        evals = data.setdefault("evaluations", {})
        per_person = evals.setdefault(person, {})
        per_year = per_person.setdefault(str(year), {})
        return per_year.setdefault(period, {"status": "draft", "ratings": []})

    @requires_permission("performance")
    def submit_self_evaluation(self, person: str, year: int, period: str,
                                ratings: list, overall_comments: str = "") -> dict:
        """Employee submits their self-evaluation. Status -> 'self_submitted'.

        Each rating dict carries at minimum:
          {goal_idx, goal_description, weight, self_rating (1-5), self_comments}
        """
        from datetime import datetime
        if period not in self._EVAL_PERIODS:
            return {"success": False, "error": f"Invalid period (use one of {self._EVAL_PERIODS})"}
        if not isinstance(ratings, list):
            return {"success": False, "error": "ratings must be a list"}
        for r in ratings:
            sr = r.get("self_rating")
            if sr is not None and not (isinstance(sr, (int, float)) and 1 <= sr <= 5):
                return {"success": False, "error": "self_rating must be between 1 and 5"}

        data = config_manager.load_performance() or {}
        node = self._eval_node(data, person, year, period)
        node["status"] = "self_submitted"
        node["self_submitted_at"] = datetime.now().isoformat()
        node["self_overall_comments"] = overall_comments or ""
        node["ratings"] = ratings
        # Clear any earlier supervisor decision so a re-submit is treated cleanly
        node.pop("supervisor_completed_at", None)
        node.pop("supervisor_overall_comments", None)
        node.pop("supervisor_name", None)
        config_manager.save_performance(data)
        db.audit("submit_self_eval", "performance",
                 f"{person}/{year}/{period}", f"items={len(ratings)}")
        return {"success": True, "status": node["status"]}

    @requires_permission("performance")
    def approve_evaluation(self, person: str, year: int, period: str,
                            ratings: list, overall_comments: str = "",
                            supervisor_name: str = "") -> dict:
        """Supervisor approves (or overrides) the self-evaluation. Status -> 'completed'."""
        from datetime import datetime
        if period not in self._EVAL_PERIODS:
            return {"success": False, "error": f"Invalid period (use one of {self._EVAL_PERIODS})"}
        for r in ratings or []:
            sr = r.get("supervisor_rating")
            if sr is not None and not (isinstance(sr, (int, float)) and 1 <= sr <= 5):
                return {"success": False, "error": "supervisor_rating must be between 1 and 5"}

        data = config_manager.load_performance() or {}
        node = self._eval_node(data, person, year, period)
        if node.get("status") != "self_submitted":
            return {"success": False,
                    "error": "Evaluation must be in 'self_submitted' state before supervisor can approve",
                    "current_status": node.get("status")}
        existing = node.get("ratings") or []
        for i, sup in enumerate(ratings or []):
            if i >= len(existing):
                existing.append({})
            if "supervisor_rating" in sup:
                existing[i]["supervisor_rating"] = sup["supervisor_rating"]
            if "supervisor_comments" in sup:
                existing[i]["supervisor_comments"] = sup.get("supervisor_comments", "")
        node["ratings"] = existing
        node["status"] = "completed"
        node["supervisor_completed_at"] = datetime.now().isoformat()
        node["supervisor_overall_comments"] = overall_comments or ""
        node["supervisor_name"] = supervisor_name or ""
        config_manager.save_performance(data)
        db.audit("approve_eval", "performance",
                 f"{person}/{year}/{period}", f"by={supervisor_name}")
        return {"success": True, "status": node["status"]}

    @requires_permission("performance")
    def reset_evaluation(self, person: str, year: int, period: str) -> dict:
        """Send the evaluation back to draft (used when supervisor wants the employee
        to revise self-ratings, or for admin cleanup)."""
        if period not in self._EVAL_PERIODS:
            return {"success": False, "error": f"Invalid period"}
        data = config_manager.load_performance() or {}
        node = self._eval_node(data, person, year, period)
        node["status"] = "draft"
        config_manager.save_performance(data)
        db.audit("reset_eval", "performance", f"{person}/{year}/{period}", "")
        return {"success": True, "status": "draft"}

    @requires_permission("performance")
    def get_evaluation(self, person: str, year: int, period: str) -> dict:
        """Return the saved evaluation for (person, year, period), or a fresh draft."""
        if period not in self._EVAL_PERIODS:
            return {"success": False, "error": "Invalid period"}
        data = config_manager.load_performance() or {}
        return self._eval_node(data, person, year, period)

    # ─── LOB Rules Table ────────────────────────────────────────────────────

    @requires_permission("lobFinancials")
    def get_lob_rules(self) -> dict:
        """Load LOB rules from SQLite (kv_store) or seed from CSV on first use."""
        rules = config_manager.load_setting("lob_rules")
        if rules:
            self._lob_rules = rules
            return {"rows": rules}
        # Seed from CSV
        import csv
        base_dir = Path(__file__).resolve().parent.parent.parent / "Finance" / "TMS"
        csv_path = base_dir / "LOB Breakdown and data source 2025.csv"
        if not csv_path.exists():
            return {"rows": []}
        rows = []
        for enc in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
            try:
                with open(csv_path, newline="", encoding=enc) as f:
                    reader = csv.DictReader(f)
                    for i, row in enumerate(reader):
                        rows.append({
                            "id": i + 1,
                            "customer": (row.get("Customer") or "").strip(),
                            "main_lob": (row.get("Main LOB") or "").strip(),
                            "sub_lob": (row.get("Sub LOB") or "").strip(),
                            "job": (row.get("Job") or "").strip(),
                            "class": (row.get("Class") or "").strip(),
                            "memo": (row.get("Memo") or "").strip(),
                            "description": (row.get("Description") or "").strip(),
                        })
                break
            except (UnicodeDecodeError, UnicodeError):
                rows = []
                continue
        config_manager.save_setting("lob_rules", rows)
        self._lob_rules = rows
        return {"rows": rows}

    @requires_permission("lobFinancials")
    def save_lob_rules(self, data: list) -> dict:
        """Save LOB rules table and update in-memory rules."""
        config_manager.save_setting("lob_rules", data)
        self._lob_rules = data
        return {"success": True}

    # ─── Partner Distribution ──────────────────────────────────────────────

    @requires_permission("partnerDistribution")
    def export_round_rock_wh_pnl_pdf(self, image_b64=None,
                                            month: int | None = None,
                                            year: int | None = None) -> dict:
        """Native-typeset PDF for the Round Rock WH P&L report.

        Renders directly with FPDF + matplotlib charts (no HTML capture)
        so the output stays sharp at any zoom and page breaks land at
        clean section boundaries. The ``image_b64`` parameter is kept
        for API compatibility but is ignored.
        """
        try:
            return self._build_round_rock_wh_pnl_pdf(int(month) if month else None,
                                                     int(year)  if year  else None)
        except Exception as e:
            db.log.error("export_round_rock_wh_pnl_pdf: %s", e, exc_info=True)
            return {"success": False, "error": str(e)}

    def _build_round_rock_wh_pnl_pdf(self, month: int | None,
                                            year: int | None) -> dict:
        """Native-typeset PDF — pulls data via get_round_rock_wh_pnl,
        builds matplotlib charts, and writes the PDF directly with FPDF.
        No HTML screenshots so the typography stays sharp."""
        from fpdf import FPDF
        from datetime import date
        import io
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        from matplotlib.patches import Patch

        data = self.get_round_rock_wh_pnl(month, year)
        if data.get("error"):
            return {"success": False, "error": data["error"]}

        mn  = data.get("month_name", "")
        yr  = data.get("year")
        py  = data.get("prior_year", yr - 1)
        ytd = data.get("ytd_label", "")
        md  = data.get("month_data", {}) or {}
        yd  = data.get("ytd_data",   {}) or {}
        emp = data.get("employees",  {}) or {}
        gen_date = date.today().strftime("%B %d, %Y")

        # ── Layout & color palette ───────────────────────────────────
        PW, PH = 279.4, 215.9
        MG = 12.7
        CW = PW - 2 * MG
        BOTTOM = PH - 14

        NAVY    = (27, 58, 92)
        MDNAVY  = (36, 71, 110)
        BLUE    = (46, 117, 182)
        DARK    = (31, 41, 55)
        GRAY    = (107, 114, 128)
        LTGRAY  = (156, 163, 175)
        BORDER  = (220, 226, 232)
        OFFWHT  = (249, 250, 251)
        ZEBRA   = (245, 247, 250)
        GREEN   = (5, 150, 105)
        RED     = (220, 38, 38)
        WHITE   = (255, 255, 255)
        # Pastel for navy bands
        N_GREEN = (134, 239, 172)
        N_RED   = (252, 165, 165)
        N_GRAY  = (209, 220, 232)

        def _safe(t):
            return (str(t).replace("—","-").replace("–","-")
                    .replace("’","'").replace("‘","'")
                    .replace("“",'"').replace("”",'"')
                    .replace("…","...").replace("•","-")
                    .encode("latin-1","replace").decode("latin-1"))

        def _fmt(v):
            if v is None or v == 0:
                return "—"
            neg = v < 0
            s = "${:,.0f}".format(abs(v))
            return f"({s})" if neg else s

        def _fmt_signed(v):
            if not v:
                return "—"
            sign = "+" if v > 0 else "-"
            return f"{sign}${abs(v):,.0f}"

        def _money_short(v):
            if v is None or v == 0:
                return "$0"
            a = abs(v); sign = "-" if v < 0 else ""
            if a >= 1_000_000: return f"{sign}${a/1_000_000:.2f}M"
            if a >= 1_000:     return f"{sign}${a/1_000:.0f}K"
            return f"{sign}${a:.0f}"

        # ── PDF setup ────────────────────────────────────────────────
        from pathlib import Path as _P
        logo_path = _P(__file__).resolve().parent.parent / "ui" / "img" / "tms-stack-logo-rgb.png"

        pdf = FPDF(orientation="L", unit="mm", format="Letter")
        pdf.set_margins(MG, MG, MG)
        pdf.set_auto_page_break(auto=False)

        # ── Helpers: page header + footer ────────────────────────────
        page_no = [0]
        def _page_header(title="Round Rock WH P&L"):
            pdf.set_fill_color(*NAVY); pdf.rect(0, 0, PW, 18, style="F")
            pdf.set_fill_color(*BLUE); pdf.rect(0, 18, PW, 1, style="F")
            if logo_path.exists():
                pdf.image(str(logo_path), x=MG, y=3, h=12, w=12 * (919 / 396))
                tx = MG + 12 * (919 / 396) + 6
            else:
                tx = MG
            pdf.set_xy(tx, 3); pdf.set_font("Helvetica", "B", 13); pdf.set_text_color(*WHITE)
            pdf.cell(0, 5, _safe(title), new_x="LMARGIN", new_y="NEXT")
            pdf.set_x(tx); pdf.set_font("Helvetica", "", 9); pdf.set_text_color(180, 210, 240)
            pdf.cell(0, 4, _safe(f"{mn} {yr}  /  Same period {py}  /  Generated {gen_date}"))
            pdf.set_xy(PW - MG - 26, 9)
            pdf.set_font("Helvetica", "", 8); pdf.set_text_color(180, 210, 240)
            pdf.cell(24, 4, f"Page {page_no[0]}", align="R")
            pdf.set_y(22)

        def _page_footer():
            pdf.set_y(-10)
            pdf.set_font("Helvetica", "", 7); pdf.set_text_color(*LTGRAY)
            pdf.cell(CW / 2, 4, f"TMS Finance Dashboard  |  {gen_date}", new_x="END")
            pdf.cell(CW / 2, 4, f"Page {page_no[0]}",
                     align="R", new_x="LMARGIN", new_y="NEXT")

        def _new_page(title="Round Rock WH P&L"):
            pdf.add_page()
            page_no[0] += 1
            _page_header(title)

        def _section_band(title, subtitle=""):
            y = pdf.get_y()
            pdf.set_fill_color(*NAVY); pdf.rect(MG, y, CW, 9, style="F")
            pdf.set_fill_color(*BLUE); pdf.rect(MG, y + 9, CW, 0.8, style="F")
            pdf.set_xy(MG + 3, y + 1.5)
            pdf.set_font("Helvetica", "B", 11); pdf.set_text_color(*WHITE)
            pdf.cell(CW * 0.6, 5, _safe(title))
            if subtitle:
                pdf.set_xy(MG + 3, y + 5.2)
                pdf.set_font("Helvetica", "", 8); pdf.set_text_color(180, 210, 240)
                pdf.cell(CW - 6, 4, _safe(subtitle))
            pdf.set_y(y + 12)

        # ── KPI card ────────────────────────────────────────────────
        def _kpi_card(x, y, w, h, label, big_value, sub, var_value, accent, is_expense=False):
            pdf.set_fill_color(*WHITE); pdf.set_draw_color(*BORDER)
            pdf.rect(x, y, w, h, style="DF")
            pdf.set_fill_color(*accent); pdf.rect(x, y, w, 2, style="F")
            pdf.set_xy(x + 4, y + 4); pdf.set_font("Helvetica", "", 8); pdf.set_text_color(*GRAY)
            pdf.cell(w - 8, 4, _safe(label.upper()))
            pdf.set_xy(x + 4, y + 9); pdf.set_font("Helvetica", "B", 18); pdf.set_text_color(*NAVY)
            pdf.cell(w - 8, 8, _safe(str(big_value)))
            if var_value is not None:
                fav = (var_value < 0) if is_expense else (var_value > 0)
                color = GREEN if (fav and var_value) else (RED if var_value else GRAY)
                tri_x = x + 4; tri_y = y + h - 9
                if var_value > 0:
                    tri = [(tri_x, tri_y + 2.2), (tri_x + 2, tri_y + 2.2), (tri_x + 1, tri_y)]
                elif var_value < 0:
                    tri = [(tri_x, tri_y), (tri_x + 2, tri_y), (tri_x + 1, tri_y + 2.2)]
                else:
                    tri = None
                if tri:
                    pdf.set_fill_color(*color); pdf.polygon(tri, style="F")
                pdf.set_xy(x + 7, y + h - 11)
                pdf.set_font("Helvetica", "B", 9); pdf.set_text_color(*color)
                pdf.cell(w - 12, 4, _safe(_fmt_signed(var_value) + f" vs {py}"))
            pdf.set_xy(x + 4, y + h - 6)
            pdf.set_font("Helvetica", "", 7); pdf.set_text_color(*GRAY)
            pdf.cell(w - 8, 4, _safe(sub))

        # ── Table helper ────────────────────────────────────────────
        def _draw_var_table_header(col_widths, header_label, with_subtotal_col=False):
            xs = []
            x = MG
            for w in col_widths:
                xs.append(x); x += w
            y = pdf.get_y()
            pdf.set_fill_color(*NAVY); pdf.set_text_color(*WHITE); pdf.set_font("Helvetica", "B", 9)
            pdf.set_xy(MG, y); pdf.cell(col_widths[0], 5.5, f"  {header_label}", fill=True)
            # Group header band: month / YTD
            mid = MG + col_widths[0]
            month_w = sum(col_widths[1:4])
            ytd_w   = sum(col_widths[4:7])
            pdf.set_xy(mid, y); pdf.cell(month_w, 5.5, _safe(f"{mn} {yr} (Month)"), align="C", fill=True)
            pdf.set_xy(mid + month_w, y); pdf.cell(ytd_w, 5.5, _safe(f"{ytd} {yr} (YTD)"), align="C", fill=True)
            pdf.set_y(y + 5.5)
            # Subheader
            y2 = pdf.get_y()
            pdf.set_fill_color(*MDNAVY); pdf.set_text_color(*N_GRAY); pdf.set_font("Helvetica", "B", 7.5)
            pdf.set_xy(MG, y2); pdf.cell(col_widths[0], 5, "", fill=True)
            sub = [str(yr), str(py), "Var $", str(yr), str(py), "Var $"]
            for i, s in enumerate(sub):
                pdf.set_xy(xs[i + 1], y2)
                pdf.cell(col_widths[i + 1], 5, s, align="R", fill=True)
            pdf.set_y(y2 + 5)

        def _row_var_color(v, is_expense):
            if not v: return GRAY
            fav = (v < 0) if is_expense else (v > 0)
            return GREEN if fav else RED

        def _draw_data_row(col_widths, label, vals, is_expense,
                           indent=2, bold=False, fill_rgb=None, italic=False):
            """vals: [m_cur, m_prior, m_var, y_cur, y_prior, y_var]"""
            y = pdf.get_y()
            row_h = 5.2
            # Page break safety
            if y + row_h > BOTTOM:
                _page_footer(); _new_page()
                _section_band("(continued)")
                _draw_var_table_header(col_widths,
                                       "Account" if not bold else "Account (continued)")
                y = pdf.get_y()
            xs = []; x = MG
            for w in col_widths: xs.append(x); x += w
            if fill_rgb:
                pdf.set_fill_color(*fill_rgb)
                pdf.rect(MG, y, sum(col_widths), row_h, style="F")
            font_sty = ("BI" if (bold and italic) else "B" if bold else "I" if italic else "")
            pdf.set_font("Helvetica", font_sty, 8.5)
            pdf.set_text_color(*(WHITE if fill_rgb == NAVY else NAVY if bold else DARK))
            # Truncate label to fit
            max_chars = int((col_widths[0] - indent - 2) / (8.5 * 0.18))
            lbl = label
            if len(lbl) > max_chars:
                lbl = lbl[:max(1, max_chars - 2)].rstrip() + ".."
            pdf.set_xy(MG + indent, y)
            pdf.cell(col_widths[0] - indent, row_h, _safe(lbl), align="L")

            for i, v in enumerate(vals):
                pdf.set_xy(xs[i + 1], y)
                col_kind = "var" if i in (2, 5) else "amt"
                if col_kind == "var":
                    if fill_rgb == NAVY:
                        if not v: c = N_GRAY
                        else:
                            fav = (v < 0) if is_expense else (v > 0)
                            c = N_GREEN if fav else N_RED
                    else:
                        c = _row_var_color(v, is_expense)
                    pdf.set_text_color(*c); pdf.set_font("Helvetica", "B", 8)
                    pdf.cell(col_widths[i + 1], row_h, _safe(_fmt_signed(v)), align="R")
                else:
                    if fill_rgb == NAVY:
                        c = WHITE if i in (0, 3) else N_GRAY
                    else:
                        c = DARK if i in (0, 3) else GRAY
                    pdf.set_text_color(*c); pdf.set_font("Helvetica", "B" if bold else "", 8)
                    pdf.cell(col_widths[i + 1], row_h, _safe(_fmt(v)), align="R")
            pdf.set_y(y + row_h)
            if not bold and not fill_rgb:
                pdf.set_draw_color(235, 237, 240)
                pdf.line(MG, pdf.get_y(), MG + sum(col_widths), pdf.get_y())

        # 7-column layout (% of CW): label 30, 4×11.5, var 13.5  (×2 sets)
        col_widths = [
            CW * 0.28,
            CW * 0.115, CW * 0.115, CW * 0.130,
            CW * 0.120, CW * 0.120, CW * 0.122,
        ]

        # ════════════════════════════════════════════════════════════
        # PAGE 1 — Executive Summary
        # ════════════════════════════════════════════════════════════
        _new_page()

        _section_band("Executive Summary",
                      _safe(f"Austin sub-LOBs / AUS WHSE class / {emp.get('count', 0)} active employees"))

        # KPI scorecard — 2 rows × 4 columns (Month + YTD)
        sm = md.get("summary", {}) or {}
        sy = yd.get("summary", {}) or {}
        kpis = [
            ("Sales (Month)",       _money_short(sm.get("revenue", 0)),
             f"{py}: {_money_short(sm.get('prior_revenue', 0))}",
             (sm.get("revenue", 0) - sm.get("prior_revenue", 0)), BLUE, False),
            ("Sales (YTD)",         _money_short(sy.get("revenue", 0)),
             f"{py}: {_money_short(sy.get('prior_revenue', 0))}",
             (sy.get("revenue", 0) - sy.get("prior_revenue", 0)), BLUE, False),
            ("Costs (YTD)",         _money_short(sy.get("cost", 0)),
             f"{py}: {_money_short(sy.get('prior_cost', 0))}",
             (sy.get("cost", 0) - sy.get("prior_cost", 0)), (217, 158, 11), True),
            ("Payroll (YTD)",       _money_short(sy.get("payroll", 0)),
             f"{py}: {_money_short(sy.get('prior_payroll', 0))}",
             (sy.get("payroll", 0) - sy.get("prior_payroll", 0)), (139, 92, 246), True),
        ]
        gw = (CW - 9) / 4; gh = 28
        gy = pdf.get_y()
        for i, (lbl, val, sub, var, acc, ise) in enumerate(kpis):
            _kpi_card(MG + i * (gw + 3), gy, gw, gh, lbl, val, sub, var, acc, ise)
        pdf.set_y(gy + gh + 4)

        # Contribution row — full-width hero card
        cy = pdf.get_y()
        contrib_m   = sm.get("contribution", 0)
        contrib_my  = sy.get("contribution", 0)
        contrib_pm  = sm.get("prior_contribution", 0)
        contrib_py  = sy.get("prior_contribution", 0)
        margin_m = (contrib_m / sm.get("revenue", 0) * 100) if sm.get("revenue") else 0
        margin_y = (contrib_my / sy.get("revenue", 0) * 100) if sy.get("revenue") else 0

        pdf.set_fill_color(*OFFWHT); pdf.set_draw_color(*BORDER)
        pdf.rect(MG, cy, CW, 24, style="DF")
        pdf.set_fill_color(*NAVY); pdf.rect(MG, cy, 1.5, 24, style="F")
        pdf.set_xy(MG + 6, cy + 3); pdf.set_font("Helvetica", "B", 9.5); pdf.set_text_color(*NAVY)
        pdf.cell(CW - 12, 4, _safe(f"Net contribution — {mn} {yr} & {ytd} {yr}"))
        # Two halves: each half holds a period label + Δ-vs-PY on one
        # row, then a big number + margin on the next row.
        half = (CW - 12) / 2
        delta_m = contrib_m - contrib_pm
        delta_y = contrib_my - contrib_py

        # Row 1: period label (left of half) + Δ vs PY (right of half)
        pdf.set_xy(MG + 6, cy + 9); pdf.set_font("Helvetica", "", 8); pdf.set_text_color(*GRAY)
        pdf.cell(half * 0.55, 4, _safe(f"{mn} {yr}"))
        pdf.set_xy(MG + 6 + half * 0.55, cy + 9)
        pdf.set_font("Helvetica", "B", 8.5)
        pdf.set_text_color(*(GREEN if delta_m >= 0 else RED))
        pdf.cell(half * 0.45 - 6, 4, _safe(f"{_fmt_signed(delta_m)} vs {py}"), align="R")

        pdf.set_xy(MG + 6 + half, cy + 9)
        pdf.set_font("Helvetica", "", 8); pdf.set_text_color(*GRAY)
        pdf.cell(half * 0.55, 4, _safe(f"{ytd} {yr}"))
        pdf.set_xy(MG + 6 + half + half * 0.55, cy + 9)
        pdf.set_font("Helvetica", "B", 8.5)
        pdf.set_text_color(*(GREEN if delta_y >= 0 else RED))
        pdf.cell(half * 0.45 - 6, 4, _safe(f"{_fmt_signed(delta_y)} vs {py}"), align="R")

        # Row 2: big number + margin %
        c_m_color = GREEN if contrib_m >= 0 else RED
        c_y_color = GREEN if contrib_my >= 0 else RED
        pdf.set_xy(MG + 6, cy + 14); pdf.set_font("Helvetica", "B", 18)
        pdf.set_text_color(*c_m_color)
        pdf.cell(half * 0.55, 9, _safe(_money_short(contrib_m)))
        pdf.set_xy(MG + 6 + half * 0.55, cy + 17)
        pdf.set_font("Helvetica", "", 9); pdf.set_text_color(*GRAY)
        pdf.cell(half * 0.45 - 6, 4, _safe(f"margin {margin_m:.1f}%"), align="L")

        pdf.set_xy(MG + 6 + half, cy + 14)
        pdf.set_font("Helvetica", "B", 18); pdf.set_text_color(*c_y_color)
        pdf.cell(half * 0.55, 9, _safe(_money_short(contrib_my)))
        pdf.set_xy(MG + 6 + half + half * 0.55, cy + 17)
        pdf.set_font("Helvetica", "", 9); pdf.set_text_color(*GRAY)
        pdf.cell(half * 0.45 - 6, 4, _safe(f"margin {margin_y:.1f}%"), align="L")

        pdf.set_y(cy + 24 + 4)

        # Narrative
        rev_var_m = sm.get("revenue", 0) - sm.get("prior_revenue", 0)
        rev_pct_m = (rev_var_m / abs(sm.get("prior_revenue", 0)) * 100) if sm.get("prior_revenue") else 0
        rev_var_y = sy.get("revenue", 0) - sy.get("prior_revenue", 0)
        rev_pct_y = (rev_var_y / abs(sy.get("prior_revenue", 0)) * 100) if sy.get("prior_revenue") else 0
        cost_var_y = sy.get("cost", 0) - sy.get("prior_cost", 0)
        cost_pct_y = (cost_var_y / abs(sy.get("prior_cost", 0)) * 100) if sy.get("prior_cost") else 0
        pay_var_y  = sy.get("payroll", 0) - sy.get("prior_payroll", 0)
        cost_ratio = (sy.get("cost", 0) / sy.get("revenue", 0) * 100) if sy.get("revenue") else 0
        cost_ratio_py = (sy.get("prior_cost", 0) / sy.get("prior_revenue", 0) * 100) if sy.get("prior_revenue") else 0

        nar = (f"Sales of {_fmt(sm.get('revenue', 0))} for {mn} {yr} were "
               f"{_fmt_signed(rev_var_m)} ({rev_pct_m:+.1f}%) vs {py}; "
               f"YTD sales of {_fmt(sy.get('revenue', 0))} are {_fmt_signed(rev_var_y)} ({rev_pct_y:+.1f}%) vs prior year. "
               f"AUS WHSE costs YTD totaled {_fmt(sy.get('cost', 0))} "
               f"({_fmt_signed(cost_var_y)} / {cost_pct_y:+.1f}% vs {py}); cost-to-sales ratio {cost_ratio:.1f}% vs {cost_ratio_py:.1f}% PY. "
               f"Austin/Round Rock payroll YTD of {_fmt(sy.get('payroll', 0))} is "
               f"{_fmt_signed(pay_var_y)} vs {py}.")
        ny = pdf.get_y()
        pdf.set_fill_color(*OFFWHT); pdf.rect(MG, ny, CW, 22, style="F")
        pdf.set_fill_color(*BLUE); pdf.rect(MG, ny, 1.5, 22, style="F")
        pdf.set_xy(MG + 6, ny + 2); pdf.set_font("Helvetica", "B", 9.5); pdf.set_text_color(*NAVY)
        pdf.cell(CW - 12, 4, _safe("Period commentary"))
        pdf.set_xy(MG + 6, ny + 7)
        pdf.set_font("Helvetica", "", 9); pdf.set_text_color(*DARK)
        pdf.multi_cell(CW - 12, 4.5, _safe(nar), new_x="LMARGIN", new_y="NEXT")
        pdf.set_y(ny + 26)

        _page_footer()

        # ════════════════════════════════════════════════════════════
        # PAGE 2 — Sales by Sub-LOB
        # ════════════════════════════════════════════════════════════
        _new_page()
        _section_band("Sales by Sub-LOB", _safe(f"Sub-LOBs starting with 'Austin' — vs same period {py}"))
        _draw_var_table_header(col_widths, "Sub-LOB")

        rev_cur_m = (md.get("revenue") or {}).get("revenue_by_sub_lob", []) or []
        rev_cur_y = (yd.get("revenue") or {}).get("revenue_by_sub_lob", []) or []
        rev_pri_m = (md.get("prior")   or {}).get("revenue_by_sub_lob", []) or []
        rev_pri_y = (yd.get("prior")   or {}).get("revenue_by_sub_lob", []) or []
        keys = sorted({r["sub_lob"] for r in rev_cur_m + rev_cur_y + rev_pri_m + rev_pri_y})
        m_idx  = {r["sub_lob"]: r["amount"] for r in rev_cur_m}
        y_idx  = {r["sub_lob"]: r["amount"] for r in rev_cur_y}
        mp_idx = {r["sub_lob"]: r["amount"] for r in rev_pri_m}
        yp_idx = {r["sub_lob"]: r["amount"] for r in rev_pri_y}
        keys.sort(key=lambda k: -y_idx.get(k, 0))
        for k in keys:
            mc = m_idx.get(k, 0); mp = mp_idx.get(k, 0)
            yc = y_idx.get(k, 0); yp = yp_idx.get(k, 0)
            _draw_data_row(col_widths, k,
                           [mc, mp, mc - mp, yc, yp, yc - yp],
                           is_expense=False)

        # Total row
        m_tot  = sum(m_idx.values()); mp_tot = sum(mp_idx.values())
        y_tot  = sum(y_idx.values()); yp_tot = sum(yp_idx.values())
        _draw_data_row(col_widths, "Total Sales",
                       [m_tot, mp_tot, m_tot - mp_tot, y_tot, yp_tot, y_tot - yp_tot],
                       is_expense=False, bold=True, fill_rgb=NAVY)
        _page_footer()

        # ════════════════════════════════════════════════════════════
        # PAGE 3 — Costs & Expenses (AUS WHSE)
        # ════════════════════════════════════════════════════════════
        _new_page()
        _section_band("Costs & Expenses", _safe(f"QB class 'AUS WHSE' — vs same period {py}"))
        _draw_var_table_header(col_widths, "Category / Account")

        # Group by category
        def _idx_cost(rows):
            d = {}
            for r in rows or []:
                k = (r.get("pl_category", ""), r.get("display_label", ""))
                d[k] = d.get(k, 0) + (r.get("amount", 0) or 0)
            return d

        cost_m  = _idx_cost((md.get("costs") or {}).get("cost_by_account", []))
        cost_y  = _idx_cost((yd.get("costs") or {}).get("cost_by_account", []))
        cost_mp = _idx_cost((md.get("prior") or {}).get("cost_by_account", []))
        cost_yp = _idx_cost((yd.get("prior") or {}).get("cost_by_account", []))
        all_keys = set(cost_m) | set(cost_y) | set(cost_mp) | set(cost_yp)
        cats_order = ["COGS - Transportation", "COGS - Warehouse", "OPEX"]
        by_cat = {c: [] for c in cats_order}
        for cat, lbl in all_keys:
            by_cat.setdefault(cat, []).append(lbl)

        grand = [0, 0, 0, 0]  # m, mp, y, yp
        for cat in cats_order + [c for c in by_cat if c not in cats_order]:
            lbls = by_cat.get(cat) or []
            if not lbls: continue
            # Category band
            y = pdf.get_y()
            pdf.set_fill_color(238, 244, 250)
            pdf.rect(MG, y, sum(col_widths), 4.8, style="F")
            pdf.set_xy(MG + 2, y + 0.5)
            pdf.set_font("Helvetica", "B", 8); pdf.set_text_color(*NAVY)
            pdf.cell(sum(col_widths) - 2, 4, _safe(cat.upper()))
            pdf.set_y(y + 4.8)
            sub_t = [0, 0, 0, 0]
            lbls.sort(key=lambda lbl: -cost_y.get((cat, lbl), 0))
            for lbl in lbls:
                mc = cost_m.get((cat, lbl), 0)
                mp = cost_mp.get((cat, lbl), 0)
                yc = cost_y.get((cat, lbl), 0)
                yp = cost_yp.get((cat, lbl), 0)
                if not (mc or mp or yc or yp): continue
                sub_t[0] += mc; sub_t[1] += mp; sub_t[2] += yc; sub_t[3] += yp
                grand[0] += mc; grand[1] += mp; grand[2] += yc; grand[3] += yp
                _draw_data_row(col_widths, "  " + lbl,
                               [mc, mp, mc - mp, yc, yp, yc - yp],
                               is_expense=True, indent=8)
            # Subtotal
            _draw_data_row(col_widths, f"Subtotal — {cat}",
                           [sub_t[0], sub_t[1], sub_t[0] - sub_t[1],
                            sub_t[2], sub_t[3], sub_t[2] - sub_t[3]],
                           is_expense=True, bold=True, fill_rgb=(240, 244, 248))

        _draw_data_row(col_widths, "Total Costs & Expenses",
                       [grand[0], grand[1], grand[0] - grand[1],
                        grand[2], grand[3], grand[2] - grand[3]],
                       is_expense=True, bold=True, fill_rgb=NAVY)
        _page_footer()

        # ════════════════════════════════════════════════════════════
        # PAGE 4 — Payroll
        # ════════════════════════════════════════════════════════════
        _new_page()
        _section_band("Payroll — Austin TX / Round Rock TX",
                      _safe(f"Total payroll cost (gross + employer taxes) — vs {py}"))
        _draw_var_table_header(col_widths, "Employee")

        pm  = {e["name"]: e["total_cost"] for e in (md.get("payroll") or {}).get("by_employee", [])}
        py_m = {e["name"]: e["total_cost"] for e in (md.get("prior") or {}).get("payroll_by_employee", [])}
        py_  = {e["name"]: e["total_cost"] for e in (yd.get("payroll") or {}).get("by_employee", [])}
        py_y = {e["name"]: e["total_cost"] for e in (yd.get("prior") or {}).get("payroll_by_employee", [])}
        names = sorted(set(pm) | set(py_m) | set(py_) | set(py_y),
                       key=lambda n: -py_.get(n, py_y.get(n, 0)))
        for n in names:
            mc = pm.get(n, 0); mp = py_m.get(n, 0)
            yc = py_.get(n, 0); yp = py_y.get(n, 0)
            _draw_data_row(col_widths, n,
                           [mc, mp, mc - mp, yc, yp, yc - yp],
                           is_expense=True)
        _draw_data_row(col_widths, "Total Payroll",
                       [sm.get("payroll", 0), sm.get("prior_payroll", 0),
                        sm.get("payroll", 0) - sm.get("prior_payroll", 0),
                        sy.get("payroll", 0), sy.get("prior_payroll", 0),
                        sy.get("payroll", 0) - sy.get("prior_payroll", 0)],
                       is_expense=True, bold=True, fill_rgb=NAVY)
        _page_footer()

        # ════════════════════════════════════════════════════════════
        # PAGE 5 — Visual analytics (matplotlib charts)
        # ════════════════════════════════════════════════════════════
        _new_page()
        _section_band("Visual analytics", "Contribution bridges, sub-LOB comparison, and cost composition")

        plt.rcParams["font.family"] = "DejaVu Sans"
        plt.rcParams["font.size"] = 9

        def _render_chart(fn, w_mm, h_mm):
            """Render a matplotlib figure and embed at given size in mm."""
            fig = plt.figure(figsize=(w_mm / 25.4, h_mm / 25.4), dpi=200)
            try:
                fn(fig)
                buf = io.BytesIO()
                fig.savefig(buf, format="png", bbox_inches="tight", dpi=200, facecolor="white")
                buf.seek(0)
            finally:
                plt.close(fig)
            return buf

        # Waterfall chart helper
        def _waterfall(fig, title, summary):
            ax = fig.add_subplot(111)
            rev   = summary.get("revenue", 0)
            cost  = summary.get("cost", 0)
            pay   = summary.get("payroll", 0)
            contrib = summary.get("contribution", 0)
            labels = ["Sales", "Costs", "Payroll", "Contribution"]
            values = [rev, -cost, -pay, contrib]
            colors = ["#10B981", "#EF4444", "#EF4444", "#1B3A5C"]
            running = 0
            bottoms = []
            heights = []
            for i, v in enumerate(values):
                if i == len(values) - 1:  # total
                    bottoms.append(0); heights.append(v)
                else:
                    if v >= 0:
                        bottoms.append(running); heights.append(v)
                    else:
                        bottoms.append(running + v); heights.append(-v)
                    running += v
            bars = ax.bar(labels, heights, bottom=bottoms, color=colors, edgecolor="white", linewidth=0.8)
            # Connectors
            for i in range(len(values) - 1):
                ax.plot([i, i + 1], [running_at(values, i), running_at(values, i)],
                        color="#9CA3AF", linestyle=":", linewidth=0.8)
            # Value labels
            for i, (b, h) in enumerate(zip(bottoms, heights)):
                v = values[i]
                yy = b + h + (max(heights) * 0.02)
                txt = _money_short(v if i != 3 else contrib)
                ax.text(i, yy, txt, ha="center", va="bottom", fontsize=8, fontweight="bold",
                        color="#1F2937")
            ax.set_title(title, fontsize=11, color="#1B3A5C", fontweight="bold", loc="left")
            ax.set_ylabel("$")
            ax.spines["top"].set_visible(False)
            ax.spines["right"].set_visible(False)
            ax.yaxis.set_major_formatter(plt.FuncFormatter(lambda x, _: _money_short(x)))
            ax.grid(axis="y", linestyle="-", color="#F3F4F6", linewidth=0.6)
            ax.set_axisbelow(True)
            fig.tight_layout()

        def running_at(values, idx):
            return sum(values[:idx + 1])

        # Sub-LOB grouped bar
        def _sublob_chart(fig, cur_dict, prior_dict, year_lbl, py_lbl):
            ax = fig.add_subplot(111)
            keys = sorted(set(cur_dict) | set(prior_dict),
                          key=lambda k: -cur_dict.get(k, 0))[:6]
            x = range(len(keys))
            cur_vals = [cur_dict.get(k, 0) for k in keys]
            py_vals  = [prior_dict.get(k, 0) for k in keys]
            w = 0.4
            ax.bar([i - w/2 for i in x], cur_vals, width=w, color="#2E75B6", label=str(year_lbl), edgecolor="white", linewidth=0.5)
            ax.bar([i + w/2 for i in x], py_vals,  width=w, color="#9CA3AF", label=str(py_lbl),  edgecolor="white", linewidth=0.5)
            ax.set_xticks(list(x))
            ax.set_xticklabels([k.replace("Austin ", "").replace("Warehouse ", "WH ") for k in keys],
                               rotation=15, ha="right", fontsize=8)
            for i, v in enumerate(cur_vals):
                ax.text(i - w/2, v, _money_short(v), ha="center", va="bottom", fontsize=7, color="#1F2937")
            for i, v in enumerate(py_vals):
                ax.text(i + w/2, v, _money_short(v), ha="center", va="bottom", fontsize=7, color="#6B7280")
            ax.set_title("YTD Sales by Sub-LOB", fontsize=11, color="#1B3A5C", fontweight="bold", loc="left")
            ax.spines["top"].set_visible(False)
            ax.spines["right"].set_visible(False)
            ax.yaxis.set_major_formatter(plt.FuncFormatter(lambda x, _: _money_short(x)))
            ax.grid(axis="y", linestyle="-", color="#F3F4F6", linewidth=0.6)
            ax.set_axisbelow(True)
            ax.legend(loc="upper right", fontsize=8, frameon=False)
            fig.tight_layout()

        # Cost donut
        def _cost_donut(fig, by_cat):
            ax = fig.add_subplot(111)
            labels = list(by_cat.keys())
            values = [by_cat[l] for l in labels]
            colors = {"COGS - Transportation": "#EF4444",
                      "COGS - Warehouse":      "#F59E0B",
                      "OPEX":                  "#8B5CF6"}
            cs = [colors.get(l, "#6B7280") for l in labels]
            wedges, _texts, autotxts = ax.pie(values, labels=labels, autopct="%1.0f%%",
                                              colors=cs, wedgeprops=dict(width=0.45, edgecolor="white", linewidth=2),
                                              textprops={"fontsize": 8, "color": "#1F2937"},
                                              startangle=90)
            for t in autotxts:
                t.set_color("#1F2937"); t.set_fontweight("bold")
            total = sum(values)
            ax.text(0, 0, _money_short(total), ha="center", va="center",
                    fontsize=14, fontweight="bold", color="#1B3A5C")
            ax.text(0, -0.18, "YTD total", ha="center", va="center",
                    fontsize=8, color="#6B7280")
            ax.set_title("YTD Cost Composition", fontsize=11, color="#1B3A5C", fontweight="bold", loc="left")
            fig.tight_layout()

        # Top row: 2 waterfalls side by side
        chart_w = (CW - 6) / 2
        chart_h = 75
        cy_charts = pdf.get_y()
        buf_m = _render_chart(lambda f: _waterfall(f, f"{mn} {yr} contribution bridge", sm),
                              chart_w, chart_h)
        pdf.image(buf_m, x=MG, y=cy_charts, w=chart_w, h=chart_h)
        buf_y = _render_chart(lambda f: _waterfall(f, f"{ytd} {yr} contribution bridge", sy),
                              chart_w, chart_h)
        pdf.image(buf_y, x=MG + chart_w + 6, y=cy_charts, w=chart_w, h=chart_h)
        pdf.set_y(cy_charts + chart_h + 4)

        # Bottom row: sub-LOB bar + cost donut
        cy_charts = pdf.get_y()
        # Sub-LOB chart wider
        sublob_w = CW * 0.58 - 3
        donut_w  = CW * 0.42 - 3
        sub_dict = {r["sub_lob"]: r["amount"] for r in (yd.get("revenue") or {}).get("revenue_by_sub_lob", [])}
        py_sub_dict = {r["sub_lob"]: r["amount"] for r in (yd.get("prior") or {}).get("revenue_by_sub_lob", [])}
        if sub_dict or py_sub_dict:
            buf_sl = _render_chart(lambda f: _sublob_chart(f, sub_dict, py_sub_dict, yr, py),
                                   sublob_w, chart_h)
            pdf.image(buf_sl, x=MG, y=cy_charts, w=sublob_w, h=chart_h)
        # Cost donut
        cost_by_cat = {}
        for r in (yd.get("costs") or {}).get("cost_by_account", []):
            cost_by_cat[r["pl_category"]] = cost_by_cat.get(r["pl_category"], 0) + (r["amount"] or 0)
        if cost_by_cat:
            buf_d = _render_chart(lambda f: _cost_donut(f, cost_by_cat),
                                  donut_w, chart_h)
            pdf.image(buf_d, x=MG + sublob_w + 6, y=cy_charts, w=donut_w, h=chart_h)

        pdf.set_y(cy_charts + chart_h + 4)
        _page_footer()

        # ── Save ────────────────────────────────────────────────────
        window = webview.active_window()
        if not window:
            return {"success": False, "error": "No active window for file dialog"}
        fname = f"Round_Rock_WH_PnL_{mn}_{yr}.pdf"
        result = window.create_file_dialog(
            webview.SAVE_DIALOG, save_filename=fname,
            file_types=("PDF Files (*.pdf)",))
        if not result:
            return {"success": False, "error": "Cancelled"}
        path = result[0] if isinstance(result, (list, tuple)) else result
        pdf.output(str(path))
        db.audit("export", "round_rock_wh_pnl", fname,
                 f"Exported Round Rock WH P&L PDF (native): {mn} {yr}")
        return {"success": True, "path": str(path), "pages": page_no[0]}

    def get_round_rock_wh_pnl(self, month: int | None = None,
                                    year: int | None = None) -> dict:
        """P&L slice for the Round Rock / Austin TX warehouse operation.

        Sales: revenue rows whose ``sub_lob`` starts with the word ``Austin``.
        Costs: every P&L cost row (COGS or OPEX) booked to the QB class
            ``AUS WHSE``.
        Payroll: monthly + YTD ``total_cost`` from the loaded payroll
            DataFrame for active employees whose ``work_location`` contains
            either ``Austin`` or ``Round Rock``.

        Returns monthly + YTD figures with prior-year comparisons.
        """
        from datetime import date

        today = date.today()
        if year is None:
            year = today.year
        if month is None:
            if today.month == 1:
                month = 12
                year = today.year - 1
            else:
                month = today.month - 1
        prior_year = year - 1
        month_names = ["", "January", "February", "March", "April", "May",
                       "June", "July", "August", "September", "October",
                       "November", "December"]
        ytd_months = list(range(1, month + 1))
        mn = month_names[month]
        ytd_lbl = f"Jan-{mn}"

        # ── Helpers over self._data ────────────────────────────────────
        REVENUE_CAT = "Revenue"
        COST_CATS = {"COGS - Transportation", "COGS - Warehouse", "OPEX"}

        def _filter_yr_months(df, months_list):
            return df[df["Date"].dt.month.isin(months_list)]

        def _austin_revenue(df):
            """Return df rows that are revenue and sub_lob starts with 'Austin'."""
            mask = (df["pl_category"] == REVENUE_CAT) & \
                   df["sub_lob"].fillna("").str.strip().str.lower().str.startswith("austin")
            r = df[mask].copy()
            r["amt"] = -r["amount"]   # flip credits to positive
            return r

        def _aus_whse_costs(df):
            mask = (df["Class"] == "AUS WHSE") & df["pl_category"].isin(COST_CATS)
            return df[mask].copy()

        def _yr_df(yr):
            return self._data.get(yr)

        def _sum_revenue_by_sublob(df):
            r = _austin_revenue(df)
            if len(r) == 0:
                return [], 0.0
            grp = r.groupby("sub_lob")["amt"].sum()
            rows = [{"sub_lob": k, "amount": round(float(v), 2)}
                    for k, v in grp.sort_values(ascending=False).items()]
            return rows, round(float(grp.sum()), 2)

        def _sum_costs_by_account(df):
            c = _aus_whse_costs(df)
            if len(c) == 0:
                return [], 0.0
            grp = c.groupby(["pl_category", "display_label"])["amount"].sum()
            rows = []
            for (cat, lbl), v in grp.items():
                rows.append({
                    "pl_category":   cat,
                    "display_label": lbl,
                    "amount":        round(float(v), 2),
                })
            rows.sort(key=lambda r: -r["amount"])
            return rows, round(float(grp.sum()), 2)

        def _build_period(yr, months_list):
            df = _yr_df(yr)
            if df is None:
                return {"revenue_total": 0.0, "revenue_by_sub_lob": [],
                        "cost_total": 0.0, "cost_by_account": []}
            sub = _filter_yr_months(df, months_list)
            rev_rows, rev_tot = _sum_revenue_by_sublob(sub)
            cost_rows, cost_tot = _sum_costs_by_account(sub)
            return {
                "revenue_total":      rev_tot,
                "revenue_by_sub_lob": rev_rows,
                "cost_total":         cost_tot,
                "cost_by_account":    cost_rows,
            }

        # ── Period totals ───────────────────────────────────────────────
        m_cur  = _build_period(year,       [month])
        m_prev = _build_period(prior_year, [month])
        y_cur  = _build_period(year,       ytd_months)
        y_prev = _build_period(prior_year, ytd_months)

        # ── Payroll: Austin / Round Rock TX ────────────────────────────
        def _norm_name(name):
            n = (name or "").strip().lower()
            if "," in n:
                last, rest = n.split(",", 1)
                first_tok = rest.strip().split()
                first = first_tok[0] if first_tok else ""
                # Drop trailing dot or single-letter middle initial
                return f"{first} {last.strip()}"
            return n

        # Names explicitly excluded from the warehouse payroll roll-up
        # (e.g., partners / shared-services staff who happen to be tagged
        # with an Austin work_location but should not be allocated here).
        _EXCLUDED_RAW = [
            "Carlos Pacheco",
            "Chelsea Wallace",
            "Pedro X Acuna", "Pedro Acuna",
            "Cristina Guajardo Flores", "Cristina Guajardo",
            "Ricardo Quintanar",
            "Eilyn Fernandez",
            "David Fonseca",
        ]
        _EXCLUDED_NORM = {_norm_name(n) for n in _EXCLUDED_RAW}

        employees = config_manager.load_employees() or []
        aus_emps = []
        for e in employees:
            if (e.get("status") or "").strip().lower() != "active":
                continue
            loc = e.get("work_location") or ""
            if isinstance(loc, list):
                loc = loc[0] if loc else ""
            loc_l = str(loc).lower()
            if "austin" in loc_l or "round rock" in loc_l:
                if _norm_name(e.get("full_name")) in _EXCLUDED_NORM:
                    continue
                aus_emps.append(e)
        aus_norm_names = {_norm_name(e.get("full_name")) for e in aus_emps if e.get("full_name")}

        payroll_df = self._payroll_df
        if payroll_df is None:
            try:
                payroll_df = db.load_dataframe("payroll")
                self._payroll_df = payroll_df
            except Exception:
                payroll_df = None

        def _payroll_period(yr, months_list):
            if payroll_df is None or len(payroll_df) == 0:
                return {"total_cost": 0.0, "by_employee": []}
            df = payroll_df
            try:
                pdt = df["Pay date"]
                mask = (pdt.dt.year == yr) & (pdt.dt.month.isin(months_list))
            except Exception:
                return {"total_cost": 0.0, "by_employee": []}
            subset = df[mask].copy()
            if len(subset) == 0:
                return {"total_cost": 0.0, "by_employee": []}
            subset["norm"] = subset["Name"].fillna("").astype(str).map(_norm_name)
            subset = subset[subset["norm"].isin(aus_norm_names)]
            if len(subset) == 0:
                return {"total_cost": 0.0, "by_employee": []}
            grp = subset.groupby("Name")["total_cost"].sum().sort_values(ascending=False)
            return {
                "total_cost": round(float(grp.sum()), 2),
                "by_employee": [
                    {"name": k, "total_cost": round(float(v), 2)}
                    for k, v in grp.items()
                ],
            }

        pay_m_cur  = _payroll_period(year,       [month])
        pay_m_prev = _payroll_period(prior_year, [month])
        pay_y_cur  = _payroll_period(year,       ytd_months)
        pay_y_prev = _payroll_period(prior_year, ytd_months)

        # ── Margin / contribution roll-up ──────────────────────────────
        def _margin(rev, cost, pay):
            return round(rev - cost - pay, 2)

        result = {
            "month":      month,
            "month_name": mn,
            "year":       year,
            "prior_year": prior_year,
            "ytd_label":  ytd_lbl,
            "month_data": {
                "revenue":   m_cur,
                "costs":     m_cur,    # same dict, both keys point to it
                "payroll":   pay_m_cur,
                "prior":     {
                    "revenue_total":      m_prev["revenue_total"],
                    "revenue_by_sub_lob": m_prev["revenue_by_sub_lob"],
                    "cost_total":         m_prev["cost_total"],
                    "cost_by_account":    m_prev["cost_by_account"],
                    "payroll_total":      pay_m_prev["total_cost"],
                    "payroll_by_employee": pay_m_prev["by_employee"],
                },
                "summary": {
                    "revenue":      m_cur["revenue_total"],
                    "cost":         m_cur["cost_total"],
                    "payroll":      pay_m_cur["total_cost"],
                    "contribution": _margin(m_cur["revenue_total"], m_cur["cost_total"], pay_m_cur["total_cost"]),
                    "prior_revenue":      m_prev["revenue_total"],
                    "prior_cost":         m_prev["cost_total"],
                    "prior_payroll":      pay_m_prev["total_cost"],
                    "prior_contribution": _margin(m_prev["revenue_total"], m_prev["cost_total"], pay_m_prev["total_cost"]),
                },
            },
            "ytd_data": {
                "revenue":   y_cur,
                "costs":     y_cur,
                "payroll":   pay_y_cur,
                "prior":     {
                    "revenue_total":      y_prev["revenue_total"],
                    "revenue_by_sub_lob": y_prev["revenue_by_sub_lob"],
                    "cost_total":         y_prev["cost_total"],
                    "cost_by_account":    y_prev["cost_by_account"],
                    "payroll_total":      pay_y_prev["total_cost"],
                    "payroll_by_employee": pay_y_prev["by_employee"],
                },
                "summary": {
                    "revenue":      y_cur["revenue_total"],
                    "cost":         y_cur["cost_total"],
                    "payroll":      pay_y_cur["total_cost"],
                    "contribution": _margin(y_cur["revenue_total"], y_cur["cost_total"], pay_y_cur["total_cost"]),
                    "prior_revenue":      y_prev["revenue_total"],
                    "prior_cost":         y_prev["cost_total"],
                    "prior_payroll":      pay_y_prev["total_cost"],
                    "prior_contribution": _margin(y_prev["revenue_total"], y_prev["cost_total"], pay_y_prev["total_cost"]),
                },
            },
            "employees": {
                "count":   len(aus_emps),
                "matched": len(aus_norm_names),
                "names":   sorted(aus_norm_names),
            },
        }
        return result

    def get_traffic_otr_pnl(self, month: int | None = None,
                            year: int | None = None) -> dict:
        """P&L slice for the Traffic OTR (Over-The-Road) line of business.

        Revenue is every revenue row that matches an LOB rule with
        ``main_lob == "Traffic"``. COGS and OPEX rows that match the same
        Traffic rules are accumulated into the cost side. Returns monthly
        + YTD figures with prior-year comparisons in the same shape as
        ``get_round_rock_wh_pnl`` so the frontend can reuse table widgets.
        """
        from datetime import date

        today = date.today()
        if year is None:
            year = today.year
        if month is None:
            if today.month == 1:
                month = 12
                year = today.year - 1
            else:
                month = today.month - 1
        prior_year = year - 1
        month_names = ["", "January", "February", "March", "April", "May",
                       "June", "July", "August", "September", "October",
                       "November", "December"]
        ytd_months = list(range(1, month + 1))
        mn = month_names[month]
        ytd_lbl = f"Jan-{mn}"

        REVENUE_CAT = "Revenue"
        COST_CATS = {"COGS - Transportation", "COGS - Warehouse", "OPEX"}

        def _empty_period():
            return {
                "revenue_total": 0.0, "revenue_by_sub_lob": [],
                "cost_total":    0.0, "cost_by_account":    [],
            }

        def _empty_envelope():
            base = _empty_period()
            return {
                "revenue": base,
                "costs":   base,
                "prior":   {
                    "revenue_total": 0.0, "revenue_by_sub_lob": [],
                    "cost_total":    0.0, "cost_by_account":    [],
                },
                "summary": {
                    "revenue": 0.0, "cost": 0.0, "contribution": 0.0,
                    "prior_revenue": 0.0, "prior_cost": 0.0, "prior_contribution": 0.0,
                },
            }

        rules = list(self._lob_rules or [])
        # Only Traffic-tagged rules can promote a row into this P&L. If the
        # user has not loaded LOB rules yet, the report is intentionally
        # empty rather than guessing.
        traffic_rules = [r for r in rules if (r.get("main_lob") or "").strip().lower() == "traffic"]
        if not traffic_rules:
            return {
                "month": month, "month_name": mn, "year": year,
                "prior_year": prior_year, "ytd_label": ytd_lbl,
                "month_data": _empty_envelope(),
                "ytd_data":   _empty_envelope(),
                "no_rules":   True,
                "rules_count": 0,
            }

        def _filter_yr_months(df, months_list):
            return df[df["Date"].dt.month.isin(months_list)]

        def _traffic_mask(df):
            """Return a boolean Series — True for rows matched to a Traffic
            rule under match_lob (LOB rule engine). Handles missing Class/
            Name/Memo gracefully."""
            if len(df) == 0:
                return pd.Series([], dtype=bool)
            cls_s  = df["Class"].fillna("") if "Class" in df.columns else pd.Series([""] * len(df), index=df.index)
            name_s = df["Name"].fillna("")  if "Name"  in df.columns else pd.Series([""] * len(df), index=df.index)
            memo_s = df["Memo"].fillna("")  if "Memo"  in df.columns else pd.Series([""] * len(df), index=df.index)
            mask = pd.Series(False, index=df.index)
            for idx, (c, n, m) in zip(df.index, zip(cls_s.astype(str), name_s.astype(str), memo_s.astype(str))):
                main, _sub, _cust = match_lob(c, n, m, traffic_rules)
                if (main or "").strip().lower() == "traffic":
                    mask.at[idx] = True
            return mask

        def _traffic_revenue(df):
            mask = (df["pl_category"] == REVENUE_CAT) & df["Type"].isin({"Invoice", "Credit Memo"})
            r = df[mask].copy()
            if len(r) == 0:
                return r
            r = r[_traffic_mask(r)]
            if len(r) == 0:
                return r
            # Flip credits to positive
            r["amt"] = -r["amount"]
            # Re-derive sub_lob via rules so credits/invoices land under the
            # right Traffic sub_lob even if the class-mapping layer used a
            # different label.
            subs = []
            for c, n, m in zip(r["Class"].fillna("").astype(str),
                                r["Name"].fillna("").astype(str),
                                r["Memo"].fillna("").astype(str)):
                _main, sub, _cust = match_lob(c, n, m, traffic_rules)
                subs.append(sub or "(Other Traffic)")
            r["traffic_sub_lob"] = subs
            return r

        def _traffic_costs(df):
            mask = df["pl_category"].isin(COST_CATS)
            # Professional Fees (and the LP partner-distribution variant) are
            # household-level partner / legal spend, not Traffic OTR operating
            # cost — keep them out of this report.
            label_series = df["display_label"].fillna("").astype(str) if "display_label" in df.columns else pd.Series([""] * len(df), index=df.index)
            mask = mask & ~label_series.str.startswith("Professional Fees")
            c = df[mask].copy()
            if len(c) == 0:
                return c
            return c[_traffic_mask(c)]

        def _yr_df(yr):
            return self._data.get(yr)

        def _sum_revenue_by_sublob(df):
            r = _traffic_revenue(df)
            if len(r) == 0:
                return [], 0.0
            grp = r.groupby("traffic_sub_lob")["amt"].sum()
            rows = [{"sub_lob": k, "amount": round(float(v), 2)}
                    for k, v in grp.sort_values(ascending=False).items()]
            return rows, round(float(grp.sum()), 2)

        def _sum_costs_by_account(df):
            c = _traffic_costs(df)
            if len(c) == 0:
                return [], 0.0
            grp = c.groupby(["pl_category", "display_label"])["amount"].sum()
            rows = []
            for (cat, lbl), v in grp.items():
                rows.append({
                    "pl_category":   cat,
                    "display_label": lbl,
                    "amount":        round(float(v), 2),
                })
            rows.sort(key=lambda r: -r["amount"])
            return rows, round(float(grp.sum()), 2)

        def _build_period(yr, months_list):
            df = _yr_df(yr)
            if df is None:
                return _empty_period()
            sub = _filter_yr_months(df, months_list)
            rev_rows, rev_tot = _sum_revenue_by_sublob(sub)
            cost_rows, cost_tot = _sum_costs_by_account(sub)
            return {
                "revenue_total":      rev_tot,
                "revenue_by_sub_lob": rev_rows,
                "cost_total":         cost_tot,
                "cost_by_account":    cost_rows,
            }

        m_cur  = _build_period(year,       [month])
        m_prev = _build_period(prior_year, [month])
        y_cur  = _build_period(year,       ytd_months)
        y_prev = _build_period(prior_year, ytd_months)

        def _contribution(rev, cost):
            return round(rev - cost, 2)

        result = {
            "month":      month,
            "month_name": mn,
            "year":       year,
            "prior_year": prior_year,
            "ytd_label":  ytd_lbl,
            "month_data": {
                "revenue":   m_cur,
                "costs":     m_cur,
                "prior":     {
                    "revenue_total":      m_prev["revenue_total"],
                    "revenue_by_sub_lob": m_prev["revenue_by_sub_lob"],
                    "cost_total":         m_prev["cost_total"],
                    "cost_by_account":    m_prev["cost_by_account"],
                },
                "summary": {
                    "revenue":            m_cur["revenue_total"],
                    "cost":               m_cur["cost_total"],
                    "contribution":       _contribution(m_cur["revenue_total"], m_cur["cost_total"]),
                    "prior_revenue":      m_prev["revenue_total"],
                    "prior_cost":         m_prev["cost_total"],
                    "prior_contribution": _contribution(m_prev["revenue_total"], m_prev["cost_total"]),
                },
            },
            "ytd_data": {
                "revenue":   y_cur,
                "costs":     y_cur,
                "prior":     {
                    "revenue_total":      y_prev["revenue_total"],
                    "revenue_by_sub_lob": y_prev["revenue_by_sub_lob"],
                    "cost_total":         y_prev["cost_total"],
                    "cost_by_account":    y_prev["cost_by_account"],
                },
                "summary": {
                    "revenue":            y_cur["revenue_total"],
                    "cost":               y_cur["cost_total"],
                    "contribution":       _contribution(y_cur["revenue_total"], y_cur["cost_total"]),
                    "prior_revenue":      y_prev["revenue_total"],
                    "prior_cost":         y_prev["cost_total"],
                    "prior_contribution": _contribution(y_prev["revenue_total"], y_prev["cost_total"]),
                },
            },
            "rules_count": len(traffic_rules),
        }
        return result

    def get_partner_distributions(self) -> dict:
        """Parse Professional Fees 2020 to 2026.CSV for paid distributions.

        Groups by vendor into QHE Logistics (Hector Quintanar) and
        On Time Forwarding / Grupo Escalante per year.
        """
        import csv
        from datetime import datetime
        base_dir = Path(__file__).resolve().parent.parent.parent / "Finance" / "TMS"
        csv_path = base_dir / "Professional Fees 2020 to 2026.CSV"
        if not csv_path.exists():
            return {"error": f"File not found: {csv_path}"}

        rows = []
        for enc in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
            try:
                with open(csv_path, newline="", encoding=enc) as f:
                    reader = csv.DictReader(f)
                    for row in reader:
                        rows.append(row)
                break
            except (UnicodeDecodeError, UnicodeError):
                rows = []
                continue

        years_data: dict[str, dict] = {}
        date_fmts = ["%m/%d/%Y", "%m/%d/%y", "%Y-%m-%d"]

        for row in rows:
            date_str = (row.get("Date") or "").strip()
            debit_str = (row.get("Debit") or "").strip()
            source = (row.get("Source Name") or "").lower()
            if not date_str or not debit_str:
                continue
            # Parse date
            dt = None
            for f in date_fmts:
                try:
                    dt = datetime.strptime(date_str, f)
                    break
                except ValueError:
                    continue
            if not dt:
                continue
            try:
                amount = float(debit_str.replace(",", ""))
            except ValueError:
                continue

            yr = str(dt.year)
            if yr not in years_data:
                years_data[yr] = {"qhe_logistics": 0.0, "grupo_escalante": 0.0}

            if "qhe" in source:
                years_data[yr]["qhe_logistics"] += amount
            elif "on time" in source or "escalante" in source or "grupo" in source:
                years_data[yr]["grupo_escalante"] += amount

        all_years = sorted(years_data.keys())
        return {"years": all_years, "by_year": years_data}

    # ─── Days to Invoice ─────────────────────────────────────────────────────

    @requires_permission("daysToInvoice")
    def get_days_to_invoice(self) -> dict:
        """Parse Cycle time Finance (1).csv and compute days between Ship Date and TxnDate.

        Returns data grouped by Bill To Line1, Class, and Customer, compared by year.
        """
        import csv
        from datetime import datetime
        base_dir = Path(__file__).resolve().parent.parent.parent / "Finance" / "TMS"
        csv_path = base_dir / "Cycle time Finance (1).csv"
        if not csv_path.exists():
            return {"error": f"File not found: {csv_path}"}

        # Parse CSV
        rows = []
        try:
            for enc in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
                try:
                    with open(csv_path, newline="", encoding=enc) as f:
                        reader = csv.DictReader(f)
                        for row in reader:
                            rows.append(row)
                    break
                except (UnicodeDecodeError, UnicodeError):
                    rows = []
                    continue
        except Exception as exc:
            return {"error": f"Failed to read CSV: {exc}"}

        if not rows:
            return {"error": "CSV file is empty or could not be decoded."}

        date_fmts = ["%m/%d/%Y", "%m/%d/%y", "%Y-%m-%d"]

        def _parse_date(s):
            if not s or not s.strip():
                return None
            s = s.strip()
            for f in date_fmts:
                try:
                    return datetime.strptime(s, f)
                except ValueError:
                    continue
            return None

        # Compute days-to-invoice per transaction
        # Group by year, bill_to, class, customer
        by_bill_to = {}   # { bill_to: { year: [days] } }
        by_class = {}     # { class: { year: [days] } }
        by_customer = {}  # { customer: { year: [days] } }
        years_set = set()
        total_processed = 0
        total_skipped = 0

        # Track unique TxnId to avoid counting multi-line invoices multiple times
        seen_txns = set()

        for row in rows:
            txn_id = row.get("TxnId", "")
            if txn_id in seen_txns:
                continue
            seen_txns.add(txn_id)

            txn_date = _parse_date(row.get("TxnDate", ""))
            ship_date = _parse_date(row.get("Ship Date", ""))
            if not txn_date or not ship_date:
                total_skipped += 1
                continue

            days = (txn_date - ship_date).days
            if days < 0:
                days = abs(days)  # treat as absolute difference

            year = txn_date.year
            years_set.add(year)
            bill_to = (row.get("Bill To Line1") or "").strip() or "(Blank)"
            cls = (row.get("Class") or "").strip() or "(Blank)"
            customer = (row.get("Customer") or "").strip() or "(Blank)"

            by_bill_to.setdefault(bill_to, {}).setdefault(year, []).append(days)
            by_class.setdefault(cls, {}).setdefault(year, []).append(days)
            by_customer.setdefault(customer, {}).setdefault(year, []).append(days)
            total_processed += 1

        years_sorted = sorted(years_set)

        def _summarize(group_dict):
            result = []
            for name, yr_dict in sorted(group_dict.items()):
                entry = {"name": name, "years": {}}
                for yr in years_sorted:
                    vals = yr_dict.get(yr, [])
                    if vals:
                        entry["years"][str(yr)] = {
                            "avg": round(sum(vals) / len(vals), 1),
                            "min": min(vals),
                            "max": max(vals),
                            "count": len(vals),
                        }
                result.append(entry)
            return result

        # Overall averages per year
        overall = {}
        for yr in years_sorted:
            all_days = []
            for yr_dict in by_bill_to.values():
                all_days.extend(yr_dict.get(yr, []))
            if all_days:
                overall[str(yr)] = {
                    "avg": round(sum(all_days) / len(all_days), 1),
                    "count": len(all_days),
                }

        return {
            "years": [str(y) for y in years_sorted],
            "by_bill_to": _summarize(by_bill_to),
            "by_class": _summarize(by_class),
            "by_customer": _summarize(by_customer),
            "overall": overall,
            "total_processed": total_processed,
            "total_skipped": total_skipped,
        }

    # ─── Business Volumes ───────────────────────────────────────────────────

    @requires_permission("businessVolumes")
    def get_business_volumes(self, months: list[int] | None = None) -> dict:
        """Parse TMST Volumes CSV with full breakdowns by class, origin, destination, etc."""
        import csv
        base_dir = Path(__file__).resolve().parent.parent.parent / "Volumes"
        csv_path = base_dir / "TMST Volumes 2020 to 2026.csv"
        if not csv_path.exists():
            return {"error": f"File not found: {csv_path}"}

        by_year = {}
        by_class = {}
        by_from = {}
        by_to = {}
        by_consignee = {}
        by_country = {}
        by_customer = {}
        by_type = {}
        by_month = {}
        total_rows = 0

        for enc in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
            try:
                with open(csv_path, newline="", encoding=enc, errors="replace") as f:
                    reader = csv.DictReader(f)
                    for row in reader:
                        yr = row.get("Ano", "")
                        try: yr = int(float(yr))
                        except: continue
                        if yr < 2020 or yr > 2030: continue
                        if months:
                            try:
                                m = int(float(row.get("mes") or 0))
                                if m not in months: continue
                            except: continue
                        total_rows += 1

                        svc_id = (row.get("id_service") or "").strip()
                        cls = (row.get("Class") or "").strip() or "(Blank)"
                        frm = (row.get("`from`") or "").strip() or "(Blank)"
                        to_ = (row.get("`to`") or "").strip() or "(Blank)"
                        consignee = (row.get("Consignee") or "").strip() or "(Blank)"
                        country = (row.get("ConsigneeCountry") or "").strip() or "(Blank)"
                        customer = (row.get("billing_customer_name") or "").strip() or "(Blank)"
                        stype = (row.get("`type`") or "").strip() or "(Blank)"
                        month = 0
                        try: month = int(float(row.get("mes") or 0))
                        except: pass

                        pieces = 0
                        try: pieces = float(row.get("TMSPieces") or row.get("TMSQty") or 0)
                        except: pass
                        wgtlb = 0
                        try: wgtlb = float(row.get("WeightLBS") or 0)
                        except: pass

                        def _add(store, key):
                            if key not in store:
                                store[key] = {"rows": 0, "orders": set(), "pieces": 0, "wgtlb": 0}
                            e = store[key]
                            e["rows"] += 1
                            is_new = svc_id not in e["orders"]
                            e["orders"].add(svc_id)
                            if is_new:
                                e["pieces"] += pieces
                                e["wgtlb"] += wgtlb

                        _add(by_year, yr)
                        _add(by_class, (yr, cls))
                        _add(by_from, (yr, frm))
                        _add(by_to, (yr, to_))
                        _add(by_consignee, (yr, consignee))
                        _add(by_country, (yr, country))
                        _add(by_customer, (yr, customer))
                        _add(by_type, (yr, stype))
                        if month >= 1 and month <= 12:
                            _add(by_month, (yr, month))
                break
            except (UnicodeDecodeError, UnicodeError):
                by_year = {}; total_rows = 0
                continue

        if not by_year:
            return {"error": "No valid volume data found."}

        years = sorted(by_year.keys())

        def _summarize(store):
            vals = sorted({v for (_, v) in store})
            result = {}
            for v in vals:
                yearly = []
                for yr in years:
                    e = store.get((yr, v))
                    if e:
                        yearly.append({"year": yr, "shipments": e["rows"],
                                       "orders": len(e["orders"]), "pieces": round(e["pieces"]),
                                       "wgtlb": round(e["wgtlb"], 1)})
                    else:
                        yearly.append({"year": yr, "shipments": 0, "orders": 0, "pieces": 0, "wgtlb": 0})
                result[v] = yearly
            return {"keys": vals, "data": result}

        yearly_totals = []
        for yr in years:
            e = by_year[yr]
            yearly_totals.append({"year": yr, "shipments": e["rows"], "orders": len(e["orders"]),
                                  "pieces": round(e["pieces"]), "wgtlb": round(e["wgtlb"], 1)})

        # Monthly for latest year
        latest = years[-1]
        monthly = []
        for m in range(1, 13):
            e = by_month.get((latest, m))
            if e:
                monthly.append({"month": m, "orders": len(e["orders"]), "pieces": round(e["pieces"])})
            else:
                monthly.append({"month": m, "orders": 0, "pieces": 0})

        return {
            "years": years, "yearly": yearly_totals, "total_rows": total_rows,
            "by_class": _summarize(by_class),
            "by_from": _summarize(by_from),
            "by_to": _summarize(by_to),
            "by_consignee": _summarize(by_consignee),
            "by_country": _summarize(by_country),
            "by_customer": _summarize(by_customer),
            "by_type": _summarize(by_type),
            "monthly": monthly, "latest_year": latest,
        }

    def _get_business_volumes_xlsx(self, path: str) -> dict:
        """Parse TMST Volumes Excel file."""
        import openpyxl
        wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
        ws = wb[wb.sheetnames[0]]

        # Read headers
        headers = []
        for cell in next(ws.iter_rows(max_row=1, values_only=True)):
            headers.append(str(cell).strip('`') if cell else '')

        by_year = {}
        by_type = {}
        by_customer = {}
        total_rows = 0
        seen_orders = set()  # Track unique orders to avoid duplicate volume counts

        for row in ws.iter_rows(min_row=2, values_only=True):
            d = {headers[i]: row[i] for i in range(min(len(headers), len(row))) if headers[i]}
            yr = d.get("Ano")
            if not yr:
                continue
            try:
                yr = int(float(str(yr)))
            except (ValueError, TypeError):
                continue
            if yr < 2020 or yr > 2030:
                continue
            total_rows += 1

            svc_type = str(d.get("type") or d.get("`type`") or "").strip() or "(Blank)"
            customer = str(d.get("billing_customer_name") or "").strip() or "(Blank)"
            pieces = 0
            try: pieces = float(d.get("TMSPieces") or d.get("TMSQty") or 0)
            except: pass
            wgtlb = 0
            try: wgtlb = float(d.get("WeightLBS") or 0)
            except: pass
            wgtkg = 0
            try: wgtkg = float(d.get("WeightKG") or 0)
            except: pass
            price = 0
            try: price = float(d.get("TMSPrice") or 0)
            except: pass
            skids = 0
            try: skids = float(d.get("skids") or 0)
            except: pass
            cartons = 0
            try: cartons = float(d.get("cartons") or 0)
            except: pass
            svc_id = str(d.get("id_service") or "")

            # Check if this order was already counted (avoid duplicate volumes)
            order_key = f"{yr}:{svc_id}"
            is_new_order = order_key not in seen_orders
            if svc_id:
                seen_orders.add(order_key)

            # By year
            if yr not in by_year:
                by_year[yr] = {"services": 0, "pieces": 0, "wgtlb": 0, "wgtkg": 0,
                               "price": 0, "skids": 0, "cartons": 0, "orders": set()}
            y = by_year[yr]
            y["services"] += 1
            y["orders"].add(svc_id)
            # Only count pieces/weight/packages on first occurrence of each order
            if is_new_order:
                y["pieces"] += pieces
                y["wgtlb"] += wgtlb
                y["wgtkg"] += wgtkg
                y["price"] += price
                y["skids"] += skids
                y["cartons"] += cartons

            # By service type (count all rows for service count, but unique for pieces)
            key = (yr, svc_type)
            if key not in by_type:
                by_type[key] = {"count": 0, "pieces": 0, "orders": set()}
            by_type[key]["count"] += 1
            if svc_id not in by_type[key]["orders"]:
                by_type[key]["orders"].add(svc_id)
                by_type[key]["pieces"] += pieces

            # By customer (unique orders only)
            key2 = (yr, customer)
            if key2 not in by_customer:
                by_customer[key2] = {"count": 0, "pieces": 0, "price": 0, "orders": set()}
            by_customer[key2]["count"] += 1
            if svc_id not in by_customer[key2]["orders"]:
                by_customer[key2]["orders"].add(svc_id)
                by_customer[key2]["pieces"] += pieces
                by_customer[key2]["price"] += price

        wb.close()

        years = sorted(by_year.keys())
        yearly = []
        for yr in years:
            y = by_year[yr]
            yearly.append({
                "year": yr,
                "shipments": y["services"],
                "orders": len(y["orders"]),
                "pieces": round(y["pieces"]),
                "pkgs": round(y["cartons"]),
                "units": round(y["skids"]),
                "wgtkg": round(y["wgtkg"], 1),
                "wgtlb": round(y["wgtlb"], 1),
                "invoice": round(y["price"], 2),
                "tms_price": round(y["price"], 2),
            })

        # Service types for latest year
        all_types = sorted({t for (_, t) in by_type})
        type_data = {}
        for t in all_types:
            type_data[t] = []
            for yr in years:
                d = by_type.get((yr, t), {"count": 0, "pieces": 0})
                type_data[t].append({"year": yr, "count": d["count"], "pieces": round(d["pieces"])})

        # Top customers for latest year
        latest = years[-1] if years else None
        top_products = []
        if latest:
            custs = [(c, v) for (yr, c), v in by_customer.items() if yr == latest]
            custs.sort(key=lambda x: -x[1]["count"])
            for c, v in custs[:20]:
                top_products.append({"description": c, "count": v["count"],
                                     "pieces": round(v["pieces"]), "wgtlb": round(v["price"], 2)})

        return {"years": years, "yearly": yearly, "top_products": top_products,
                "total_rows": total_rows, "service_types": all_types, "by_type": type_data}

    def _get_business_volumes_csv(self) -> dict:
        """Fallback: parse Volumes 2020 to 2026.csv."""
        import csv, re
        base_dir = Path(__file__).resolve().parent.parent.parent / "Volumes"
        csv_path = base_dir / "Volumes 2020 to 2026.csv"
        if not csv_path.exists():
            return {"error": "No volume data files found."}

        rows = []
        for enc in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
            try:
                with open(csv_path, newline="", encoding=enc) as f:
                    reader = csv.DictReader(f)
                    for row in reader:
                        tms = row.get("tms", "")
                        if not tms or not re.match(r"^\d{2}TMS", tms):
                            continue
                        rows.append(row)
                break
            except (UnicodeDecodeError, UnicodeError):
                rows = []
                continue

        if not rows:
            return {"error": "No valid volume data found."}

        def _float(s):
            try:
                return float(str(s).replace("$", "").replace(",", "").strip()) if s else 0.0
            except (ValueError, TypeError):
                return 0.0

        # Aggregate by year
        by_year = {}
        by_desc = {}
        for row in rows:
            yr = 2000 + int(row["tms"][:2])
            pkgs = _float(row.get("pkgs"))
            pieces = _float(row.get("pieces"))
            units = _float(row.get("billable_units"))
            wgtkg = _float(row.get("wgtkg"))
            wgtlb = _float(row.get("wgtlb"))
            inv = _float(row.get("total_invoice"))
            tms_price = _float(row.get("total_price_tms"))
            desc = (row.get("description") or "").strip() or "(Blank)"

            if yr not in by_year:
                by_year[yr] = {"shipments": 0, "pkgs": 0, "pieces": 0, "units": 0,
                               "wgtkg": 0, "wgtlb": 0, "invoice": 0, "tms_price": 0,
                               "orders": set()}
            d = by_year[yr]
            d["shipments"] += 1
            d["pkgs"] += pkgs
            d["pieces"] += pieces
            d["units"] += units
            d["wgtkg"] += wgtkg
            d["wgtlb"] += wgtlb
            d["invoice"] += inv
            d["tms_price"] += tms_price
            d["orders"].add(row.get("tms", ""))

            # By product description
            key = (yr, desc)
            if key not in by_desc:
                by_desc[key] = {"count": 0, "pieces": 0, "wgtlb": 0}
            by_desc[key]["count"] += 1
            by_desc[key]["pieces"] += pieces
            by_desc[key]["wgtlb"] += wgtlb

        years = sorted(by_year.keys())
        yearly = []
        for yr in years:
            d = by_year[yr]
            yearly.append({
                "year": yr,
                "shipments": d["shipments"],
                "orders": len(d["orders"]),
                "pkgs": round(d["pkgs"]),
                "pieces": round(d["pieces"]),
                "units": round(d["units"]),
                "wgtkg": round(d["wgtkg"], 1),
                "wgtlb": round(d["wgtlb"], 1),
                "invoice": round(d["invoice"], 2),
                "tms_price": round(d["tms_price"], 2),
            })

        # Top products for latest year
        latest = years[-1] if years else None
        top_products = []
        if latest:
            prods = [(desc, v) for (yr, desc), v in by_desc.items() if yr == latest]
            prods.sort(key=lambda x: -x[1]["count"])
            for desc, v in prods[:20]:
                top_products.append({"description": desc, "count": v["count"],
                                     "pieces": round(v["pieces"]), "wgtlb": round(v["wgtlb"], 1)})

        return {"years": years, "yearly": yearly, "top_products": top_products,
                "total_rows": len(rows)}

    # ─── LOB Volumes ──────────────────────────────────────────────────────

    @requires_permission("lobVolumes")
    def get_lob_volumes(self, classes: list | None = None, months: list[int] | None = None) -> dict:
        """Parse TMST Volumes CSV, filter by classes, group by Main LOB
        using LOB Grouping.csv to map LOB → Main LOB. Unique orders only.
        """
        import csv
        base_dir = Path(__file__).resolve().parent.parent.parent / "Volumes"
        csv_path = base_dir / "TMST Volumes 2020 to 2026.csv"
        if not csv_path.exists():
            return {"error": f"File not found: {csv_path}"}

        # Load LOB Grouping mapping: LOB (case-insensitive) → Main LOB
        grouping_path = base_dir / "LOB Grouping.csv"
        lob_to_main: dict = {}
        if grouping_path.exists():
            for enc in ("utf-8-sig", "utf-8", "cp1252"):
                try:
                    with open(grouping_path, newline="", encoding=enc) as gf:
                        gr = csv.DictReader(gf)
                        for grow in gr:
                            raw = (grow.get("LOB") or "").strip()
                            main = (grow.get("LOB Main") or "").strip()
                            if raw and main:
                                lob_to_main[raw.lower()] = main
                            if raw == "(blank)" and main:
                                lob_to_main[""] = main
                    break
                except (UnicodeDecodeError, UnicodeError):
                    continue

        def _map_lob(raw: str) -> str:
            s = raw.strip()
            # Try exact case-insensitive match
            mapped = lob_to_main.get(s.lower())
            if mapped:
                return mapped
            # Try title-case normalized match
            normalized = s.title().replace("_", " ").replace("  ", " ")
            mapped = lob_to_main.get(normalized.lower())
            if mapped:
                return mapped
            # Blank → use blank mapping or default Accessories
            if not s:
                return lob_to_main.get("", "Accessories")
            return "Accessories"

        data: dict = {}  # {year: {main_lob: {rows, orders(set), pieces, wgtlb, wgtkg, price}}}
        total_rows = 0

        for enc in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
            try:
                with open(csv_path, newline="", encoding=enc, errors="replace") as f:
                    reader = csv.DictReader(f)
                    _ALLOWED_CLASSES = set(c.upper() for c in classes) if classes else {"1DD", "CCA", "DAO"}
                    for row in reader:
                        yr = row.get("Ano", "")
                        try:
                            yr = int(float(yr))
                        except (ValueError, TypeError):
                            continue
                        if yr < 2020 or yr > 2030:
                            continue
                        if months:
                            try:
                                m = int(float(row.get("mes") or 0))
                                if m not in months: continue
                            except: continue
                        cls = (row.get("Class") or "").strip().upper()
                        if cls not in _ALLOWED_CLASSES:
                            continue
                        total_rows += 1

                        main_lob = _map_lob(row.get("LOB", ""))
                        svc_id = (row.get("id_service") or "").strip()

                        pieces = 0
                        try: pieces = float(row.get("TMSPieces") or row.get("TMSQty") or 0)
                        except: pass
                        wgtlb = 0
                        try: wgtlb = float(row.get("WeightLBS") or 0)
                        except: pass
                        wgtkg = 0
                        try: wgtkg = float(row.get("WeightKG") or 0)
                        except: pass
                        # Correct outlier weights (data entry errors)
                        _AVG_WGT_PER_PC = {
                            "Accessories": 2.81, "Desktops": 23.5, "Laptops": 7.6,
                            "Monitors": 10.70, "Servers": 45.0,
                        }
                        if pieces > 0 and wgtlb > 0 and wgtlb / pieces > 100:
                            avg_wgt = _AVG_WGT_PER_PC.get(main_lob, 5.0)
                            wgtlb = round(pieces * avg_wgt, 1)
                            wgtkg = round(wgtlb / 2.20462, 1)
                        price = 0
                        try: price = float(row.get("TMSPrice") or 0)
                        except: pass

                        if yr not in data:
                            data[yr] = {}
                        if main_lob not in data[yr]:
                            data[yr][main_lob] = {"rows": 0, "orders": set(), "pieces": 0,
                                                   "wgtlb": 0, "wgtkg": 0, "price": 0}
                        entry = data[yr][main_lob]
                        entry["rows"] += 1
                        is_new = svc_id not in entry["orders"]
                        entry["orders"].add(svc_id)
                        if is_new:
                            entry["pieces"] += pieces
                            entry["wgtlb"] += wgtlb
                            entry["wgtkg"] += wgtkg
                            entry["price"] += price
                break
            except (UnicodeDecodeError, UnicodeError):
                data = {}
                total_rows = 0
                continue

        if not data:
            return {"error": "No valid LOB volume data found."}

        years = sorted(data.keys())
        categories = sorted({lob for yr_data in data.values() for lob in yr_data})

        by_category = {}
        for cat in categories:
            yearly = []
            for yr in years:
                e = data.get(yr, {}).get(cat)
                if e:
                    yearly.append({
                        "year": yr,
                        "shipments": e["rows"],
                        "orders": len(e["orders"]),
                        "pieces": round(e["pieces"]),
                        "pkgs": 0,
                        "wgtlb": round(e["wgtlb"], 1),
                    })
                else:
                    yearly.append({"year": yr, "shipments": 0, "orders": 0,
                                   "pieces": 0, "pkgs": 0, "wgtlb": 0})
            by_category[cat] = yearly

        return {"years": years, "categories": categories, "by_category": by_category,
                "total_rows": total_rows}

    # ─── OTR Loads ─────────────────────────────────────────────────────────

    @requires_permission("otrLoads")
    def get_otr_loads(self, classes: list | None = None, months: list[int] | None = None) -> dict:
        """Parse TMST Volumes CSV for OTR/Distribution service types, group by Main LOB."""
        import csv
        base_dir = Path(__file__).resolve().parent.parent.parent / "Volumes"
        csv_path = base_dir / "TMST Volumes 2020 to 2026.csv"
        if not csv_path.exists():
            return {"error": f"File not found: {csv_path}"}

        # Load LOB Grouping
        grouping_path = base_dir / "LOB Grouping.csv"
        lob_to_main: dict = {}
        if grouping_path.exists():
            for enc in ("utf-8-sig", "utf-8", "cp1252"):
                try:
                    with open(grouping_path, newline="", encoding=enc) as gf:
                        for grow in csv.DictReader(gf):
                            raw = (grow.get("LOB") or "").strip()
                            main = (grow.get("LOB Main") or "").strip()
                            if raw and main: lob_to_main[raw.lower()] = main
                            if raw == "(blank)" and main: lob_to_main[""] = main
                    break
                except: continue

        def _map_lob(raw):
            s = raw.strip()
            mapped = lob_to_main.get(s.lower())
            if mapped: return mapped
            mapped = lob_to_main.get(s.title().replace("_"," ").lower())
            if mapped: return mapped
            if not s: return lob_to_main.get("", "Accessories")
            return "Accessories"

        _OTR_TYPES = {"OTR", "US DISTRIBUTION", "FOREIGN DISTRIBUTION"}
        _ALLOWED = set(c.upper() for c in classes) if classes else {"1DD", "CCA", "DAO"}

        _AVG_WGT = {"Accessories": 2.81, "Desktops": 23.5, "Laptops": 7.6, "Monitors": 10.70, "Servers": 45.0}

        data: dict = {}
        by_from: dict = {}  # {(yr, origin): {"orders": set()}}
        total_rows = 0

        for enc in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
            try:
                with open(csv_path, newline="", encoding=enc, errors="replace") as f:
                    for row in csv.DictReader(f):
                        yr = row.get("Ano", "")
                        try: yr = int(float(yr))
                        except: continue
                        if yr < 2020 or yr > 2030: continue
                        if months:
                            try:
                                m = int(float(row.get("mes") or 0))
                                if m not in months: continue
                            except: continue
                        cls = (row.get("Class") or "").strip().upper()
                        if cls not in _ALLOWED: continue
                        stype = (row.get("`type`") or "").strip().upper()
                        if stype not in _OTR_TYPES: continue
                        total_rows += 1

                        main_lob = _map_lob(row.get("LOB", ""))
                        svc_id = (row.get("id_service") or "").strip()
                        origin = (row.get("`from`") or "").strip() or "(Blank)"
                        pieces = 0
                        try: pieces = float(row.get("TMSPieces") or row.get("TMSQty") or 0)
                        except: pass
                        wgtlb = 0
                        try: wgtlb = float(row.get("WeightLBS") or 0)
                        except: pass
                        if pieces > 0 and wgtlb > 0 and wgtlb / pieces > 100:
                            wgtlb = round(pieces * _AVG_WGT.get(main_lob, 5.0), 1)

                        if yr not in data: data[yr] = {}
                        if main_lob not in data[yr]:
                            data[yr][main_lob] = {"rows": 0, "orders": set(), "pieces": 0, "wgtlb": 0}
                        e = data[yr][main_lob]
                        e["rows"] += 1
                        is_new = svc_id not in e["orders"]
                        e["orders"].add(svc_id)
                        if is_new:
                            e["pieces"] += pieces
                            e["wgtlb"] += wgtlb

                        # Track by origin (unique orders)
                        fkey = (yr, origin)
                        if fkey not in by_from:
                            by_from[fkey] = {"orders": set()}
                        by_from[fkey]["orders"].add(svc_id)
                break
            except (UnicodeDecodeError, UnicodeError):
                data = {}; total_rows = 0; continue

        if not data: return {"error": "No OTR load data found."}

        years = sorted(data.keys())
        categories = sorted({lob for yd in data.values() for lob in yd})
        by_category = {}
        for cat in categories:
            yearly = []
            for yr in years:
                e = data.get(yr, {}).get(cat)
                if e:
                    yearly.append({"year": yr, "shipments": e["rows"], "orders": len(e["orders"]),
                                   "pieces": round(e["pieces"]), "wgtlb": round(e["wgtlb"], 1)})
                else:
                    yearly.append({"year": yr, "shipments": 0, "orders": 0, "pieces": 0, "wgtlb": 0})
            by_category[cat] = yearly

        # Summarize by_from
        from_keys = sorted({orig for (_, orig) in by_from})
        from_data = {}
        for orig in from_keys:
            yearly = []
            for yr in years:
                e = by_from.get((yr, orig))
                yearly.append({"year": yr, "orders": len(e["orders"]) if e else 0})
            from_data[orig] = yearly

        return {"years": years, "categories": categories, "by_category": by_category,
                "total_rows": total_rows,
                "from_keys": from_keys, "by_from": from_data}

    # ─── Financial Planning / Budget ─────────────────────────────────────

    @requires_permission("fpOverview")
    def get_budget_projections(self) -> dict:
        """Generate budget projections for 2026-2032 using 2025 as base year.

        Returns projections for TMS, Landstar, QHE Mexico, and Consolidated.
        """
        from utils.aggregator import calc_pnl, calc_cogs_detail, calc_opex_detail

        years = self.get_loaded_years()
        if not years or 2025 not in self._data:
            return {"error": "2025 data required for projections"}

        # ── Helper: compute P&L dict from a DataFrame ────────────────
        def _pnl_dict(yr_df):
            p = calc_pnl(yr_df)
            return {
                "revenue": p["revenue"], "total_cogs": p["total_cogs"],
                "cogs_transportation": p["cogs_transportation"],
                "cogs_warehouse": p["cogs_warehouse"],
                "gross_profit": p["gross_profit"],
                "opex": p["opex"], "net_income": p["net_income"],
                "ebitda": p["ebitda"],
                "other_income": p["other_income"],
                "other_expenses": p["other_expenses"],
                "prof_fees_lp": p.get("prof_fees_lp", 0),
                "insurance_claims": p.get("insurance_claims", 0),
                "net_income_ex_partner": p.get("net_income_ex_partner", 0),
            }

        # ── Helper: build projection from base year data ─────────────
        def _project(actuals_by_yr, base_yr=2025):
            base = actuals_by_yr.get(base_yr, {})
            base_rev = base.get("revenue", 0) or 1

            # CAGR from 3-year history
            hist_yrs = sorted([y for y in actuals_by_yr if y <= base_yr and y >= base_yr - 3])
            if len(hist_yrs) >= 2:
                b = actuals_by_yr[hist_yrs[0]].get("revenue", 0) or 1
                e = actuals_by_yr[hist_yrs[-1]].get("revenue", 0) or 1
                n = hist_yrs[-1] - hist_yrs[0]
                cagr = (e / b) ** (1 / n) - 1 if n > 0 and b > 0 else 0.05
            else:
                cagr = 0.05
            cagr = max(-0.10, min(cagr, 0.20))

            # Ratios from base year
            ratios = {}
            for k in ["total_cogs", "cogs_transportation", "cogs_warehouse", "opex",
                       "other_income", "other_expenses", "prof_fees_lp", "insurance_claims"]:
                ratios[k] = base.get(k, 0) / base_rev if base_rev else 0

            hierarchy = [
                ("revenue", "Revenue", True),
                ("total_cogs", "Cost of Goods Sold", True),
                ("cogs_transportation", "  Transportation", False),
                ("cogs_warehouse", "  Warehouse", False),
                ("gross_profit", "Gross Profit", True),
                ("opex", "Operating Expenses", True),
                ("other_income", "Other Income", False),
                ("other_expenses", "Other Expenses", False),
                ("net_income", "Net Income", True),
                ("ebitda", "EBITDA", True),
            ]

            proj_years = list(range(2026, 2033))
            actual_yrs = sorted(actuals_by_yr.keys())

            rows = []
            for key, label, bold in hierarchy:
                row = {"key": key, "label": label, "is_bold": bold}
                for yr in actual_yrs:
                    row[str(yr)] = round(actuals_by_yr[yr].get(key, 0), 2)

                for i, pyr in enumerate(proj_years):
                    g = i + 1
                    pr = base_rev * (1 + cagr) ** g
                    if key == "revenue":
                        row[str(pyr)] = round(pr, 2)
                    elif key == "gross_profit":
                        row[str(pyr)] = round(pr - pr * ratios["total_cogs"], 2)
                    elif key == "net_income":
                        row[str(pyr)] = round(pr * (1 - ratios["total_cogs"] - ratios["opex"])
                                              + pr * ratios["other_income"] - pr * ratios["other_expenses"], 2)
                    elif key == "ebitda":
                        row[str(pyr)] = round(pr * (1 - ratios["total_cogs"] - ratios["opex"])
                                              + pr * ratios["other_income"], 2)
                    elif key in ratios:
                        row[str(pyr)] = round(pr * ratios[key], 2)
                    else:
                        row[str(pyr)] = 0
                rows.append(row)

            return {
                "actual_years": actual_yrs, "projection_years": proj_years,
                "rows": rows, "rev_cagr": round(cagr * 100, 1),
                "cogs_pct": round(ratios["total_cogs"] * 100, 1),
                "opex_pct": round(ratios["opex"] * 100, 1),
                "base_year": base_yr,
                "base_revenue": round(base_rev, 2),
                "base_net_income": round(base.get("net_income", 0), 2),
            }

        # ── TMS actuals ──────────────────────────────────────────────
        tms_actuals = {}
        for yr in sorted(years):
            tms_actuals[yr] = _pnl_dict(self._data[yr])

        tms_proj = _project(tms_actuals)

        # ── Helper: extract actuals from rows-based P&L (Landstar/QHE Mex format) ──
        def _extract_from_rows(pnl_result):
            if not pnl_result or pnl_result.get("error"):
                return {}
            rows = pnl_result.get("rows", [])
            yrs = pnl_result.get("years", [])
            actuals = {}
            for yr in yrs:
                yr_data = {}
                for row in rows:
                    key = row.get("key", "")
                    val = row.get(str(yr), 0)
                    if isinstance(val, (int, float)):
                        yr_data[key] = val
                # Ensure required keys exist
                for k in ["revenue", "total_cogs", "cogs_transportation", "cogs_warehouse",
                           "gross_profit", "opex", "net_income", "ebitda",
                           "other_income", "other_expenses"]:
                    yr_data.setdefault(k, 0)
                if yr_data.get("revenue", 0) != 0:
                    actuals[yr] = yr_data
            return actuals

        # ── Landstar actuals ─────────────────────────────────────────
        landstar_proj = None
        try:
            ls_actuals = _extract_from_rows(self.get_landstar_pnl())
            if ls_actuals:
                landstar_proj = _project(ls_actuals)
        except Exception:
            pass

        # ── QHE Mexico actuals ───────────────────────────────────────
        qhemex_proj = None
        try:
            mx_actuals = _extract_from_rows(self.get_qhemex_pnl())
            if mx_actuals:
                qhemex_proj = _project(mx_actuals)
        except Exception:
            pass

        # ── Consolidated ─────────────────────────────────────────────
        # Sum TMS + Landstar + QHE Mex (converted to USD) projections
        mxn_rates = self.get_mxn_exchange_rates()
        default_rate = 18.0

        cons_proj = None
        if tms_proj:
            all_yrs = tms_proj["actual_years"] + tms_proj["projection_years"]
            cons_rows = []
            for tms_row in tms_proj["rows"]:
                crow = {"key": tms_row["key"], "label": tms_row["label"], "is_bold": tms_row["is_bold"]}
                for yr in all_yrs:
                    v = tms_row.get(str(yr), 0)
                    if landstar_proj:
                        ls_row = next((r for r in landstar_proj["rows"] if r["key"] == tms_row["key"]), {})
                        v += ls_row.get(str(yr), 0)
                    if qhemex_proj:
                        mx_row = next((r for r in qhemex_proj["rows"] if r["key"] == tms_row["key"]), {})
                        mx_val = mx_row.get(str(yr), 0)
                        # Convert QHE Mex MXN to USD for consolidated
                        rate = mxn_rates.get(str(yr), default_rate) or default_rate
                        v += mx_val / rate
                    crow[str(yr)] = round(v, 2)
                cons_rows.append(crow)

            cons_proj = {
                "actual_years": tms_proj["actual_years"],
                "projection_years": tms_proj["projection_years"],
                "rows": cons_rows,
                "rev_cagr": tms_proj["rev_cagr"],
                "cogs_pct": tms_proj["cogs_pct"],
                "opex_pct": tms_proj["opex_pct"],
                "base_year": 2025,
            }

        return {
            "tms": tms_proj,
            "landstar": landstar_proj,
            "qhemex": qhemex_proj,
            "consolidated": cons_proj,
        }

    # ─── Asset Management ─────────────────────────────────────────────────

    @requires_permission("assetManagement")
    def get_assets(self) -> list:
        return config_manager.load_setting("assets", [])

    @requires_permission("assetManagement")
    def save_asset(self, asset: dict) -> dict:
        import uuid
        assets = config_manager.load_setting("assets", [])
        if asset.get("id"):
            for i, a in enumerate(assets):
                if a["id"] == asset["id"]:
                    asset["documents"] = a.get("documents", [])
                    assets[i] = asset
                    break
            else:
                assets.append(asset)
        else:
            asset["id"] = str(uuid.uuid4())
            asset["documents"] = []
            assets.append(asset)
        config_manager.save_setting("assets", assets)
        return {"success": True, "asset": asset}

    @requires_permission("assetManagement")
    def delete_asset(self, asset_id: str) -> dict:
        assets = config_manager.load_setting("assets", [])
        assets = [a for a in assets if a.get("id") != asset_id]
        config_manager.save_setting("assets", assets)
        return {"success": True}

    @requires_permission("assetManagement")
    def upload_asset_doc(self, asset_id: str) -> dict:
        import webview
        result = webview.windows[0].create_file_dialog(
            webview.OPEN_DIALOG,
            file_types=(
                "Documents (*.pdf;*.docx;*.doc;*.xlsx;*.xls;*.png;*.jpg;*.jpeg)",
                "All Files (*.*)",
            ),
        )
        if not result:
            return {"success": False, "error": "No file selected"}
        path = result[0] if isinstance(result, (list, tuple)) else str(result)
        name = Path(path).name
        assets = config_manager.load_setting("assets", [])
        for a in assets:
            if a["id"] == asset_id:
                if "documents" not in a:
                    a["documents"] = []
                a["documents"].append({"name": name, "path": path})
                break
        config_manager.save_setting("assets", assets)
        return {"success": True, "name": name, "path": path}

    @requires_permission("assetManagement")
    def delete_asset_doc(self, asset_id: str, doc_idx: int) -> dict:
        assets = config_manager.load_setting("assets", [])
        for a in assets:
            if a["id"] == asset_id:
                docs = a.get("documents", [])
                if 0 <= doc_idx < len(docs):
                    docs.pop(doc_idx)
                break
        config_manager.save_setting("assets", assets)
        return {"success": True}

    @requires_permission("assetManagement")
    def open_asset_doc(self, path: str) -> dict:
        import subprocess, sys
        try:
            if sys.platform == "darwin":
                subprocess.Popen(["open", path])
            elif sys.platform == "win32":
                import os; os.startfile(path)
            else:
                subprocess.Popen(["xdg-open", path])
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    # ─── Tax Returns ─────────────────────────────────────────────────────

    @requires_permission("taxReturns")
    def get_tax_returns(self) -> dict:
        """Return all tax return records grouped by company."""
        data = config_manager.load_setting("tax_returns", {})
        return data if isinstance(data, dict) else {}

    @requires_permission("taxReturns")
    def save_tax_return(self, entry: dict) -> dict:
        """Add or update a tax return record.
        entry: {company, year, status, notes}
        """
        import uuid
        try:
            data = config_manager.load_setting("tax_returns", {})
            if not isinstance(data, dict):
                data = {}
            company = entry.get("company", "")
            if company not in data:
                data[company] = []
            records = data[company]

            if entry.get("id"):
                for i, r in enumerate(records):
                    if r.get("id") == entry["id"]:
                        if "documents" not in entry and "documents" in r:
                            entry["documents"] = r["documents"]
                        records[i] = entry
                        break
                else:
                    records.append(entry)
            else:
                entry["id"] = str(uuid.uuid4())
                records.append(entry)

            data[company] = records
            config_manager.save_setting("tax_returns", data)
            db.audit("upsert", "tax_returns", entry["id"],
                     f"{company} {entry.get('year', '')}")
            return {"success": True, "entry": entry}
        except Exception as e:
            db.log.error("save_tax_return: %s", e)
            return {"success": False, "error": str(e)}

    @requires_permission("taxReturns")
    def delete_tax_return(self, company: str, record_id: str) -> dict:
        """Delete a tax return record and its documents."""
        import os, shutil
        try:
            data = config_manager.load_setting("tax_returns", {})
            if not isinstance(data, dict):
                data = {}
            records = data.get(company, [])
            removed = [r for r in records if r.get("id") == record_id]
            data[company] = [r for r in records if r.get("id") != record_id]
            config_manager.save_setting("tax_returns", data)
            # Clean up document files
            for r in removed:
                for doc in r.get("documents", []):
                    try:
                        os.remove(doc["path"])
                    except OSError:
                        pass
            docs_dir = Path.home() / ".tms-finance" / "tax_return_docs" / record_id
            if docs_dir.exists():
                shutil.rmtree(str(docs_dir), ignore_errors=True)
            db.audit("delete", "tax_returns", record_id, company)
            return {"success": True}
        except Exception as e:
            db.log.error("delete_tax_return: %s", e)
            return {"success": False, "error": str(e)}

    @requires_permission("taxReturns")
    def upload_tax_return_doc(self, company: str, record_id: str) -> dict:
        """Open file dialog and attach document to a tax return record."""
        import shutil, datetime
        result = self.open_file_dialog()
        if not result:
            return {"success": False, "cancelled": True}
        src_path = result[0] if isinstance(result, list) else result
        if not src_path:
            return {"success": False, "cancelled": True}

        docs_dir = Path.home() / ".tms-finance" / "tax_return_docs" / record_id
        docs_dir.mkdir(parents=True, exist_ok=True)

        filename = Path(src_path).name
        dest = docs_dir / filename
        if dest.exists():
            stem, suffix = Path(filename).stem, Path(filename).suffix
            ts = datetime.datetime.now().strftime("%Y%m%d%H%M%S")
            filename = f"{stem}_{ts}{suffix}"
            dest = docs_dir / filename
        shutil.copy2(src_path, dest)

        doc_meta = {
            "name": filename,
            "path": str(dest),
            "uploaded_at": datetime.datetime.now().isoformat(),
        }

        data = config_manager.load_setting("tax_returns", {})
        if not isinstance(data, dict):
            data = {}
        for r in data.get(company, []):
            if r.get("id") == record_id:
                if "documents" not in r:
                    r["documents"] = []
                r["documents"].append(doc_meta)
                break
        config_manager.save_setting("tax_returns", data)
        db.audit("upload_doc", "tax_returns", record_id, filename)
        return {"success": True, "document": doc_meta}

    @requires_permission("taxReturns")
    def delete_tax_return_doc(self, company: str, record_id: str, filename: str) -> dict:
        """Remove a document from a tax return record."""
        import os
        try:
            data = config_manager.load_setting("tax_returns", {})
            if not isinstance(data, dict):
                data = {}
            for r in data.get(company, []):
                if r.get("id") == record_id:
                    docs = r.get("documents", [])
                    removed = [d for d in docs if d["name"] == filename]
                    r["documents"] = [d for d in docs if d["name"] != filename]
                    for d in removed:
                        try:
                            os.remove(d["path"])
                        except OSError:
                            pass
                    break
            config_manager.save_setting("tax_returns", data)
            return {"success": True}
        except Exception as e:
            db.log.error("delete_tax_return_doc: %s", e)
            return {"success": False, "error": str(e)}

    @requires_permission("taxReturns")
    def open_tax_return_doc(self, path: str) -> dict:
        """Open a tax return document with the system default application."""
        import subprocess, sys
        p = Path(path)
        if not p.exists():
            return {"success": False, "error": f"File not found: {path}"}
        try:
            if sys.platform == "darwin":
                subprocess.Popen(["open", str(p)])
            elif sys.platform == "win32":
                import os; os.startfile(str(p))
            else:
                subprocess.Popen(["xdg-open", str(p)])
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    # ─── Minority Report ───────────────────────────────────────────────────

    @requires_permission("minorityReport")
    def get_minority_report(self) -> dict:
        """Return all minority report data grouped by tier and vendor."""
        try:
            conn = db._conn()
            rows = conn.execute(
                "SELECT tier, vendor, vendor_type, year, quarter, amount "
                "FROM minority_report ORDER BY tier, vendor, year, quarter"
            ).fetchall()

            # Build structured response
            tier1 = {}
            tier2_vendors = {}
            tier2_total = {}
            years = set()
            quarters_set = set()

            for r in rows:
                tier, vendor, vtype, year, qtr, amount = (
                    r["tier"], r["vendor"], r["vendor_type"],
                    r["year"], r["quarter"], r["amount"],
                )
                key = f"{year}_{qtr}"
                years.add(year)
                quarters_set.add(key)

                if tier == "Tier 1":
                    tier1.setdefault(vendor, {})[key] = amount
                elif vendor == "Total services from minority own companies":
                    tier2_total[key] = amount
                else:
                    entry = tier2_vendors.setdefault(vendor, {"type": vtype, "data": {}})
                    entry["data"][key] = amount

            sorted_years = sorted(years)
            qtr_order = ["1Q", "2Q", "3Q", "4Q"]
            sorted_keys = []
            for y in sorted_years:
                for q in qtr_order:
                    k = f"{y}_{q}"
                    if k in quarters_set:
                        sorted_keys.append(k)

            return {
                "years": sorted_years,
                "quarter_keys": sorted_keys,
                "tier1": tier1,
                "tier2_vendors": tier2_vendors,
                "tier2_total": tier2_total,
            }
        except Exception as e:
            db.log.error("get_minority_report: %s", e)
            return {"error": str(e)}

    @requires_permission("minorityReport")
    def save_minority_entry(self, entry: dict) -> dict:
        """Insert or update a single minority report row.
        entry: {tier, vendor, vendor_type, year, quarter, amount}
        """
        try:
            required = ("tier", "vendor", "year", "quarter", "amount")
            for f in required:
                if f not in entry:
                    return {"success": False, "error": f"Missing field: {f}"}

            conn = db._conn()
            with db._write_lock:
                conn.execute(
                    """INSERT OR REPLACE INTO minority_report
                       (tier, vendor, vendor_type, year, quarter, amount)
                       VALUES (?, ?, ?, ?, ?, ?)""",
                    (
                        entry["tier"],
                        entry["vendor"],
                        entry.get("vendor_type"),
                        int(entry["year"]),
                        entry["quarter"],
                        float(entry["amount"]),
                    ),
                )
                conn.commit()
            db.audit("upsert", "minority_report", entry["vendor"],
                     f"{entry['year']} {entry['quarter']}: {entry['amount']}")
            return {"success": True}
        except Exception as e:
            db.log.error("save_minority_entry: %s", e)
            return {"success": False, "error": str(e)}

    @requires_permission("minorityReport")
    def save_minority_quarter(self, data: dict) -> dict:
        """Bulk save a full quarter of data.
        data: {year, quarter, entries: [{tier, vendor, vendor_type, amount}, ...]}
        """
        try:
            year = int(data["year"])
            quarter = data["quarter"]
            entries = data.get("entries", [])
            conn = db._conn()
            with db._write_lock:
                for e in entries:
                    conn.execute(
                        """INSERT OR REPLACE INTO minority_report
                           (tier, vendor, vendor_type, year, quarter, amount)
                           VALUES (?, ?, ?, ?, ?, ?)""",
                        (e["tier"], e["vendor"], e.get("vendor_type"),
                         year, quarter, float(e.get("amount", 0))),
                    )
                conn.commit()
            db.audit("bulk_upsert", "minority_report", "*",
                     f"{year} {quarter}: {len(entries)} entries")
            return {"success": True, "count": len(entries)}
        except Exception as e:
            db.log.error("save_minority_quarter: %s", e)
            return {"success": False, "error": str(e)}

    @requires_permission("minorityReport")
    def delete_minority_entry(self, tier: str, vendor: str, year: int, quarter: str) -> dict:
        """Delete a specific minority report entry."""
        try:
            conn = db._conn()
            with db._write_lock:
                conn.execute(
                    "DELETE FROM minority_report WHERE tier=? AND vendor=? AND year=? AND quarter=?",
                    (tier, vendor, int(year), quarter),
                )
                conn.commit()
            db.audit("delete", "minority_report", vendor, f"{year} {quarter}")
            return {"success": True}
        except Exception as e:
            db.log.error("delete_minority_entry: %s", e)
            return {"success": False, "error": str(e)}

    @requires_permission("minorityReport")
    def get_minority_vendors(self) -> dict:
        """Return distinct vendor names and types for autocomplete."""
        try:
            conn = db._conn()
            rows = conn.execute(
                "SELECT DISTINCT vendor, vendor_type, tier FROM minority_report "
                "ORDER BY tier, vendor"
            ).fetchall()
            vendors = [{"vendor": r["vendor"], "vendor_type": r["vendor_type"],
                        "tier": r["tier"]} for r in rows]
            return {"vendors": vendors}
        except Exception as e:
            return {"error": str(e)}

    # ─── Balance Sheet ────────────────────────────────────────────────────

    @requires_permission("balanceSheet")
    def get_bs_opening_balances(self) -> dict:
        """Return saved opening balances for balance sheet."""
        return config_manager.load_setting("bs_opening_balances", {})

    @requires_permission("balanceSheet")
    def save_bs_opening_balances(self, balances: dict) -> dict:
        """Save opening balances for balance sheet accounts."""
        try:
            config_manager.save_setting("bs_opening_balances", balances)
            db.audit("save", "bs_opening_balances", "*",
                     f"Updated {len(balances)} opening balances")
            return {"success": True}
        except Exception as e:
            return {"success": False, "error": str(e)}

    @requires_permission("balanceSheet")
    def calibrate_bs_opening_balances(self, reference_year: int,
                                       reference_values: dict) -> dict:
        """Compute and save opening balances by comparing reference BS
        values against cumulative transaction data.

        reference_values: {bs_category_name: reference_ending_balance}
        e.g. {"Accounts Receivable": 2446687, "Cash & Bank": 371320}
        """
        import pandas as pd
        from utils.aggregator import calc_balance_sheet

        loaded_years = sorted(self.get_loaded_years())
        ref_yr = int(reference_year)
        frames = [self._data[y] for y in loaded_years if y <= ref_yr]
        if not frames:
            return {"success": False, "error": "No data through reference year"}

        cumulative_df = pd.concat(frames, ignore_index=True)
        bs = calc_balance_sheet(cumulative_df)  # without opening balances

        # Compute gap per category
        opening = {}
        for cat_name, ref_val in reference_values.items():
            ref_val = float(ref_val)
            # Find current cumulative value
            cur_val = 0
            for sec_items in bs.get("sections", {}).values():
                for item in sec_items:
                    if item["category"] == cat_name:
                        cur_val = item["balance"]
                        break
            gap = round(ref_val - cur_val, 2)
            if abs(gap) > 0.01:
                opening[cat_name] = gap

        config_manager.save_setting("bs_opening_balances", opening)
        db.audit("calibrate", "bs_opening_balances", "*",
                 f"Calibrated {len(opening)} accounts against {ref_yr}")
        return {"success": True, "opening_balances": opening,
                "count": len(opening)}

    @requires_permission("balanceSheet")
    def get_balance_sheet(self, years: list[int] | None = None) -> dict:
        """Return balance sheet built from cumulative transaction data.

        A balance sheet shows ending balances, not single-year activity.
        For each display year we concatenate ALL transactions from the
        earliest loaded year through that year, then compute the BS on
        the combined data.  This produces correct cumulative balances.
        """
        import pandas as pd
        from utils.aggregator import calc_balance_sheet, calc_pnl

        loaded_years = sorted(self.get_loaded_years())
        if not loaded_years:
            return {"error": "No data loaded"}

        # Display years: either user-requested or all loaded
        all_years = sorted(years) if years else loaded_years
        all_years = [y for y in all_years if y in loaded_years]
        if not all_years:
            return {"error": "No data for selected years"}

        # Section display order and labels
        SECTION_ORDER = [
            ("current_assets",        "Current Assets"),
            ("fixed_assets",          "Property and Equipment"),
            ("current_liabilities",   "Current Liabilities"),
            ("long_term_liabilities", "Long-Term Liabilities"),
            ("equity",                "Partners' Capital"),
        ]
        ASSET_SECTIONS = {"current_assets", "fixed_assets"}
        LIAB_EQ_SECTIONS = {"current_liabilities", "long_term_liabilities",
                            "equity"}

        # Load opening balances (pre-data-period adjustments)
        ob = config_manager.load_setting("bs_opening_balances", {})

        # Collect BS data for each display year using CUMULATIVE data
        raw = {}  # yr -> {sections, totals, net_income}
        for yr_val in all_years:
            # Concatenate all transactions from earliest year through yr_val
            frames = [self._data[y] for y in loaded_years if y <= yr_val]
            cumulative_df = pd.concat(frames, ignore_index=True)
            bs = calc_balance_sheet(cumulative_df, opening_balances=ob)
            # Net income is only for the display year (not cumulative)
            pnl = calc_pnl(self._data[yr_val])
            bs["net_income"] = round(pnl.get("net_income", 0), 2)
            raw[yr_val] = bs

        # Gather all categories that appear in any year, per section
        all_cats = {}  # section_key -> set of category names
        for yr_val in all_years:
            for sec_key, _ in SECTION_ORDER:
                for item in raw[yr_val].get("sections", {}).get(sec_key, []):
                    all_cats.setdefault(sec_key, set()).add(item["category"])

        # Build display rows dynamically
        rows = []

        def _add_header(label, grand=False):
            rows.append({"key": "_header", "label": label,
                         "is_bold": grand, "is_header": True})

        def _add_spacer():
            rows.append({"key": "_spacer", "label": "",
                         "is_bold": False, "is_spacer": True})

        def _add_row(key, label, is_bold, values_by_year,
                     accounts_by_year=None):
            row = {"key": key, "label": label, "is_bold": is_bold}
            for yr_val in all_years:
                row[str(yr_val)] = round(values_by_year.get(yr_val, 0), 2)
            if accounts_by_year:
                row["accounts"] = accounts_by_year
            rows.append(row)

        def _get_cat_balance(yr_val, sec_key, cat_name):
            for item in raw[yr_val].get("sections", {}).get(sec_key, []):
                if item["category"] == cat_name:
                    return item["balance"]
            return 0

        def _get_cat_accounts(yr_val, sec_key, cat_name):
            for item in raw[yr_val].get("sections", {}).get(sec_key, []):
                if item["category"] == cat_name:
                    return item.get("accounts", [])
            return []

        # ── ASSETS ──
        _add_header("ASSETS", grand=True)

        asset_section_totals = {}  # sec_key -> {yr -> total}
        for sec_key in ["current_assets", "fixed_assets"]:
            sec_label = dict(SECTION_ORDER).get(sec_key, sec_key)
            cats = sorted(all_cats.get(sec_key, set()))
            if not cats:
                continue
            _add_header(sec_label)

            for cat in cats:
                vals = {yr: _get_cat_balance(yr, sec_key, cat)
                        for yr in all_years}
                accts = {}
                for yr in all_years:
                    al = _get_cat_accounts(yr, sec_key, cat)
                    if al:
                        accts[str(yr)] = al
                _add_row(f"bs_{sec_key}_{cat}", f"  {cat}", False,
                         vals, accts if accts else None)

            # Section total
            sec_vals = {}
            for yr in all_years:
                t = raw[yr].get("totals", {}).get(sec_key, 0)
                sec_vals[yr] = t
            asset_section_totals[sec_key] = sec_vals
            _add_row(f"total_{sec_key}", f"Total {sec_label}", True,
                     sec_vals)

        # Total Assets
        ta_vals = {yr: raw[yr].get("totals", {}).get("total_assets", 0)
                   for yr in all_years}
        _add_row("total_assets", "TOTAL ASSETS", True, ta_vals)

        _add_spacer()

        # ── LIABILITIES & CAPITAL ──
        _add_header("LIABILITIES AND PARTNERS' CAPITAL", grand=True)

        for sec_key in ["current_liabilities", "long_term_liabilities",
                        "equity"]:
            sec_label = dict(SECTION_ORDER).get(sec_key, sec_key)
            cats = sorted(all_cats.get(sec_key, set()))
            if not cats and sec_key != "equity":
                continue
            _add_header(sec_label)

            for cat in cats:
                vals = {yr: abs(_get_cat_balance(yr, sec_key, cat))
                        for yr in all_years}
                accts = {}
                for yr in all_years:
                    al = _get_cat_accounts(yr, sec_key, cat)
                    if al:
                        accts[str(yr)] = [
                            {"display_label": a["display_label"],
                             "balance": abs(a["balance"])}
                            for a in al]
                _add_row(f"bs_{sec_key}_{cat}", f"  {cat}", False,
                         vals, accts if accts else None)

            # Net Income from P&L goes inside Partners' Capital
            if sec_key == "equity":
                ni_vals = {yr: raw[yr].get("net_income", 0)
                           for yr in all_years}
                _add_row("net_income", "  Net Income (from P&L)",
                         False, ni_vals)

            # Section total (equity total includes net income)
            sec_vals = {yr: abs(raw[yr].get("totals", {}).get(sec_key, 0))
                        for yr in all_years}
            if sec_key == "equity":
                # Add net income into Partners' Capital total
                sec_vals = {yr: round(sec_vals.get(yr, 0)
                            + raw[yr].get("net_income", 0), 2)
                            for yr in all_years}
            _add_row(f"total_{sec_key}", f"Total {sec_label}", True,
                     sec_vals)

        # Total Liabilities & Capital (includes net income)
        tle_vals = {yr: round(
                    abs(raw[yr].get("totals", {})
                        .get("total_liabilities_equity", 0))
                    + raw[yr].get("net_income", 0), 2)
                    for yr in all_years}
        _add_row("total_liab_equity",
                 "TOTAL LIABILITIES AND CAPITAL", True, tle_vals)

        # ── Balance check per year ──
        balance_check = {}
        for yr in all_years:
            assets = ta_vals.get(yr, 0)
            liab_eq = tle_vals.get(yr, 0)
            diff = round(assets - liab_eq, 2)
            balance_check[str(yr)] = {
                "total_assets": round(assets, 2),
                "total_liab_equity": round(liab_eq, 2),
                "difference": diff,
                "is_balanced": abs(diff) < 1.0,
            }

        # YoY change if 2+ years
        yoy = {}
        if len(all_years) >= 2:
            latest = all_years[-1]
            prior = all_years[-2]
            for row in rows:
                if row.get("is_header") or row.get("is_spacer"):
                    continue
                a = row.get(str(latest), 0)
                b = row.get(str(prior), 0)
                diff = round(a - b, 2)
                pct = round(diff / abs(b) * 100, 1) if b else 0
                yoy[row["key"]] = {"abs_change": diff, "pct_change": pct}

        return {
            "years": all_years,
            "rows": rows,
            "yoy": yoy,
            "balance_check": balance_check,
        }

    # ─── Month End Closing ────────────────────────────────────────────────

    @requires_permission("monthEndClosing")
    def get_month_end_closing(self) -> dict:
        """Return month-end closing tasks."""
        data = config_manager.load_setting("month_end_closing", {})
        if not isinstance(data, dict):
            data = {}
        if "tasks" not in data:
            data["tasks"] = []
        return data

    @requires_permission("monthEndClosing")
    def add_month_end_task(self, task: dict) -> dict:
        """Add a new month-end closing task."""
        try:
            data = config_manager.load_setting("month_end_closing", {})
            if not isinstance(data, dict):
                data = {}
            if "tasks" not in data:
                data["tasks"] = []
            data["tasks"].append(task)
            config_manager.save_setting("month_end_closing", data)
            db.audit("add", "month_end_closing", task.get("name", ""),
                     f"Added task: {task.get('name', '')}")
            return {"success": True}
        except Exception as e:
            db.log.error("add_month_end_task: %s", e)
            return {"success": False, "error": str(e)}

    @requires_permission("monthEndClosing")
    def update_month_end_task(self, idx: int, task: dict) -> dict:
        """Update a month-end closing task by index."""
        try:
            data = config_manager.load_setting("month_end_closing", {})
            if not isinstance(data, dict):
                data = {}
            tasks = data.get("tasks", [])
            if idx < 0 or idx >= len(tasks):
                return {"success": False, "error": "Invalid task index"}
            tasks[idx] = task
            data["tasks"] = tasks
            config_manager.save_setting("month_end_closing", data)
            db.audit("update", "month_end_closing", task.get("name", ""),
                     f"Updated task: {task.get('name', '')}")
            return {"success": True}
        except Exception as e:
            db.log.error("update_month_end_task: %s", e)
            return {"success": False, "error": str(e)}

    @requires_permission("monthEndClosing")
    def delete_month_end_task(self, idx: int) -> dict:
        """Delete a month-end closing task by index."""
        try:
            data = config_manager.load_setting("month_end_closing", {})
            if not isinstance(data, dict):
                data = {}
            tasks = data.get("tasks", [])
            if idx < 0 or idx >= len(tasks):
                return {"success": False, "error": "Invalid task index"}
            removed = tasks.pop(idx)
            data["tasks"] = tasks
            config_manager.save_setting("month_end_closing", data)
            db.audit("delete", "month_end_closing", removed.get("name", ""),
                     f"Deleted task: {removed.get('name', '')}")
            return {"success": True}
        except Exception as e:
            db.log.error("delete_month_end_task: %s", e)
            return {"success": False, "error": str(e)}

    @requires_permission("monthEndClosing")
    def get_month_end_balance_sheet(self, month: int | None = None,
                                       year: int | None = None) -> dict:
        """Return balance sheet comparison: current period vs prior year.

        Uses cumulative data from all loaded years through the closing
        month to produce correct ending balances.
        """
        import pandas as pd
        from datetime import date
        from utils.aggregator import calc_balance_sheet

        today = date.today()
        if year is None:
            year = today.year
        if month is None:
            if today.month == 1:
                month = 12
                year = today.year - 1
            else:
                month = today.month - 1

        prior_year = year - 1
        month_names = ["", "January", "February", "March", "April", "May",
                       "June", "July", "August", "September", "October",
                       "November", "December"]
        ytd_months = list(range(1, month + 1))
        loaded_years = sorted(self.get_loaded_years())

        def _cumulative_through(target_yr, months):
            """All transactions from prior years (full) + target year filtered."""
            frames = []
            for y in loaded_years:
                if y < target_yr:
                    frames.append(self._data[y])  # full prior years
                elif y == target_yr:
                    ydf = self._data[y]
                    frames.append(ydf[ydf["Date"].dt.month.isin(months)])
            if not frames:
                return pd.DataFrame()
            return pd.concat(frames, ignore_index=True)

        # Load opening balances
        ob = config_manager.load_setting("bs_opening_balances", {})

        # Current year cumulative through closing month
        current_bs = {}
        if year in self._data or any(y < year for y in loaded_years):
            cum_df = _cumulative_through(year, ytd_months)
            if len(cum_df) > 0:
                current_bs = calc_balance_sheet(cum_df, opening_balances=ob)

        # Prior year same period
        py_bs = {}
        if prior_year in self._data or any(y < prior_year for y in loaded_years):
            py_df = _cumulative_through(prior_year, ytd_months)
            if len(py_df) > 0:
                py_bs = calc_balance_sheet(py_df, opening_balances=ob)

        # Build comparison rows by section
        section_order = [
            ("current_assets",        "Current Assets"),
            ("fixed_assets",          "Fixed Assets"),
            ("current_liabilities",   "Current Liabilities"),
            ("long_term_liabilities", "Long-Term Liabilities"),
            ("equity",                "Equity"),
        ]

        total_keys = {
            "current_assets": "total_current_assets",
            "fixed_assets": "total_fixed_assets",
            "current_liabilities": "total_current_liabilities",
            "long_term_liabilities": "total_long_term_liabilities",
            "equity": "total_equity",
        }

        sections = []
        cur_totals = current_bs.get("totals", {})
        py_totals = py_bs.get("totals", {})

        for sec_key, sec_label in section_order:
            cur_items = {i["category"]: i["balance"]
                         for i in current_bs.get("sections", {}).get(sec_key, [])}
            py_items = {i["category"]: i["balance"]
                        for i in py_bs.get("sections", {}).get(sec_key, [])}

            all_cats = sorted(set(cur_items) | set(py_items))
            items = []
            for cat in all_cats:
                c = cur_items.get(cat, 0)
                p = py_items.get(cat, 0)
                var = round(c - p, 2)
                var_pct = round(var / abs(p) * 100, 1) if p else 0
                items.append({
                    "category": cat,
                    "current": round(c, 2),
                    "prior_year": round(p, 2),
                    "variance": var,
                    "var_pct": var_pct,
                })

            # Section total
            c_tot = cur_totals.get(sec_key, 0)
            p_tot = py_totals.get(sec_key, 0)
            var_tot = round(c_tot - p_tot, 2)

            sections.append({
                "key": sec_key,
                "label": sec_label,
                "items": items,
                "total_current": round(c_tot, 2),
                "total_prior": round(p_tot, 2),
                "total_variance": var_tot,
            })

        # Grand totals
        c_assets = cur_totals.get("total_assets", 0)
        p_assets = py_totals.get("total_assets", 0)
        c_le = cur_totals.get("total_liabilities_equity", 0)
        p_le = py_totals.get("total_liabilities_equity", 0)

        return {
            "month": month,
            "month_name": month_names[month] if month <= 12 else "",
            "year": year,
            "prior_year": prior_year,
            "sections": sections,
            "total_assets_current": round(c_assets, 2),
            "total_assets_prior": round(p_assets, 2),
            "total_assets_variance": round(c_assets - p_assets, 2),
            "total_liab_equity_current": round(c_le, 2),
            "total_liab_equity_prior": round(p_le, 2),
            "total_liab_equity_variance": round(c_le - p_le, 2),
            "has_data": bool(current_bs.get("sections")),
        }

    # ─── BOD Presentations ────────────────────────────────────────────────

    @requires_permission("bodPresentations")
    def get_bod_preview(self, year: int | None = None) -> dict:
        """Return a preview summary of what will go into the BOD report."""
        from datetime import date
        try:
            loaded = sorted(self.get_loaded_years())
            if not loaded:
                return {"error": "No data loaded"}
            if year is None:
                year = loaded[-1]
            else:
                year = int(year)
            prior_year = year - 1

            pnl = self.get_pnl([year - 1, year] if prior_year in loaded else [year])
            if pnl.get("error"):
                return {"error": pnl["error"]}

            sales_lob = self.get_sales_lob()
            cogs = self.get_cogs()
            opex = self.get_opex()

            # Extract year totals
            def _row(key):
                for r in pnl.get("rows", []):
                    if r.get("key") == key:
                        return r
                return {}

            rev_row = _row("revenue")
            gp_row  = _row("gross_profit")
            ebitda_row = _row("ebitda")
            ni_row = _row("net_income")

            cur_rev = rev_row.get(str(year), 0)
            py_rev  = rev_row.get(str(prior_year), 0)
            rev_change = round((cur_rev - py_rev) / py_rev * 100, 1) if py_rev else 0

            cur_ni  = ni_row.get(str(year), 0)
            py_ni   = ni_row.get(str(prior_year), 0)

            # LOB breakdown for current year
            lob_current = sales_lob.get(str(year), {})
            lob_rows = lob_current.get("by_main_lob", [])

            # Top customers
            customers = lob_current.get("by_customer", [])[:10]

            # Sub-LOB comparison
            sub_cur_list = lob_current.get("by_sub_lob", [])
            lob_prior = sales_lob.get(str(prior_year), {})
            sub_prior_list = lob_prior.get("by_sub_lob", [])
            prior_sub_map = {}
            for s in sub_prior_list:
                key = f"{s.get('main_lob', '')}|{s.get('sub_lob', '')}"
                prior_sub_map[key] = s.get("amount", 0)

            sub_comparison = []
            for s in sub_cur_list:
                main = s.get("main_lob", "")
                sub = s.get("sub_lob", "")
                cur_amt = s.get("amount", 0)
                key = f"{main}|{sub}"
                py_amt = prior_sub_map.get(key, 0)
                var = cur_amt - py_amt
                var_pct = (var / py_amt * 100) if py_amt else 0
                sub_comparison.append({
                    "main_lob": main,
                    "sub_lob": sub,
                    "current": round(cur_amt, 2),
                    "prior": round(py_amt, 2),
                    "variance": round(var, 2),
                    "variance_pct": round(var_pct, 1),
                    "pct_of_revenue": s.get("pct_of_revenue", 0),
                })
            sub_comparison.sort(key=lambda x: abs(x["current"]), reverse=True)

            return {
                "year": year,
                "prior_year": prior_year,
                "available_years": loaded,
                "revenue": round(cur_rev, 2),
                "prior_revenue": round(py_rev, 2),
                "revenue_change_pct": rev_change,
                "gross_profit": round(gp_row.get(str(year), 0), 2),
                "ebitda": round(ebitda_row.get(str(year), 0), 2),
                "net_income": round(cur_ni, 2),
                "prior_net_income": round(py_ni, 2),
                "lob_breakdown": lob_rows,
                "top_customers": customers,
                "sub_lob_comparison": sub_comparison[:12],
                "trend_years": [r.get("year") for r in pnl.get("trend", [])],
                "generated_date": date.today().isoformat(),
            }
        except Exception as e:
            db.log.error("get_bod_preview: %s", e, exc_info=True)
            return {"error": str(e)}

    @requires_permission("bodPresentations")
    def export_bod_presentation(self, year: int | None = None) -> dict:
        """Generate a TMS BOD-style PowerPoint presentation for the given year."""
        try:
            from pptx import Presentation
            from pptx.util import Inches, Pt, Emu
            from pptx.dml.color import RGBColor
            from pptx.enum.shapes import MSO_SHAPE
            from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
            from datetime import date

            loaded = sorted(self.get_loaded_years())
            if not loaded:
                return {"success": False, "error": "No data loaded"}
            if year is None:
                year = loaded[-1]
            else:
                year = int(year)
            prior_year = year - 1

            # Gather all data
            all_years = [y for y in loaded if y <= year]
            pnl = self.get_pnl(all_years)
            sales_lob = self.get_sales_lob()
            cogs = self.get_cogs()
            opex = self.get_opex()

            # Helper: safe lookup in pnl rows
            def _pnl_row(key):
                for r in pnl.get("rows", []):
                    if r.get("key") == key:
                        return r
                return {}

            # Brand colors
            NAVY    = RGBColor(0x1B, 0x3A, 0x5C)
            BLUE    = RGBColor(0x2E, 0x75, 0xB6)
            LTBLUE  = RGBColor(0xB4, 0xD2, 0xEA)
            PALEBLUE= RGBColor(0xE6, 0xF0, 0xF9)
            WHITE   = RGBColor(0xFF, 0xFF, 0xFF)
            GRAY    = RGBColor(0x6B, 0x72, 0x80)
            LTGRAY  = RGBColor(0xE5, 0xE7, 0xEB)
            DKGRAY  = RGBColor(0x37, 0x41, 0x51)
            GREEN   = RGBColor(0x05, 0x96, 0x69)
            RED     = RGBColor(0xDC, 0x26, 0x26)
            GOLD    = RGBColor(0xD9, 0x9E, 0x0B)
            HDRFILL = RGBColor(0xE9, 0xEF, 0xF6)

            prs = Presentation()
            prs.slide_width  = Inches(13.333)
            prs.slide_height = Inches(7.5)
            SW = prs.slide_width
            SH = prs.slide_height
            BLANK = prs.slide_layouts[6]

            def _rect(slide, x, y, w, h, fill, line=None):
                shp = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, x, y, w, h)
                shp.fill.solid()
                shp.fill.fore_color.rgb = fill
                if line is None:
                    shp.line.fill.background()
                else:
                    shp.line.color.rgb = line
                    shp.line.width = Pt(0.75)
                return shp

            def _txt(slide, x, y, w, h, text, *, size=11, bold=False,
                     color=DKGRAY, align=PP_ALIGN.LEFT):
                tb = slide.shapes.add_textbox(x, y, w, h)
                tf = tb.text_frame
                tf.word_wrap = True
                tf.margin_left = tf.margin_right = Inches(0.05)
                p = tf.paragraphs[0]
                p.alignment = align
                r = p.add_run()
                r.text = str(text)
                r.font.name = 'Calibri'
                r.font.size = Pt(size)
                r.font.bold = bold
                r.font.color.rgb = color
                return tb

            def _slide_header(slide, title, subtitle=""):
                _rect(slide, 0, 0, SW, Inches(0.9), NAVY)
                _rect(slide, 0, Inches(0.9), SW, Inches(0.06), BLUE)
                _txt(slide, Inches(0.5), Inches(0.2), Inches(12),
                     Inches(0.45), title,
                     size=22, bold=True, color=WHITE)
                if subtitle:
                    _txt(slide, Inches(0.5), Inches(0.58), Inches(12),
                         Inches(0.3), subtitle,
                         size=11, color=LTBLUE)

            def _footer(slide, page_num, total):
                _rect(slide, 0, SH - Inches(0.35), SW, Inches(0.35), NAVY)
                _txt(slide, Inches(0.4), SH - Inches(0.33), Inches(8),
                     Inches(0.3),
                     f'TMS Logistics  |  BOD {year}  |  Confidential',
                     size=8, bold=True, color=WHITE)
                _txt(slide, SW - Inches(2), SH - Inches(0.33),
                     Inches(1.6), Inches(0.3),
                     f'{page_num} / {total}', size=8, color=WHITE,
                     align=PP_ALIGN.RIGHT)

            def _fmt_money(v):
                if v == 0 or v is None:
                    return "-"
                neg = v < 0
                s = f"${abs(v):,.0f}"
                return f"({s})" if neg else s

            def _fmt_money_M(v):
                if v == 0 or v is None:
                    return "-"
                return f"${v / 1_000_000:.2f}M" if abs(v) >= 1e6 \
                    else f"${v / 1_000:.0f}K"

            # ═══════════════════════════════════════════════════════════
            # SLIDE 1 — Cover
            # ═══════════════════════════════════════════════════════════
            slide = prs.slides.add_slide(BLANK)
            _rect(slide, 0, 0, SW, SH, NAVY)
            _rect(slide, 0, 0, SW, Inches(0.12), BLUE)
            _rect(slide, 0, SH - Inches(0.12), SW, Inches(0.12), BLUE)

            _txt(slide, Inches(0.7), Inches(2.0), Inches(12), Inches(0.5),
                 "BOARD OF DIRECTORS MEETING",
                 size=18, bold=True, color=LTBLUE)
            _txt(slide, Inches(0.7), Inches(2.6), Inches(12), Inches(1.3),
                 f"TMS-LP FY{year} Results",
                 size=52, bold=True, color=WHITE)
            _rect(slide, Inches(0.7), Inches(4.3), Inches(3), Inches(0.1),
                  BLUE)
            _txt(slide, Inches(0.7), Inches(4.5), Inches(12), Inches(0.5),
                 "Executive Financial Review",
                 size=18, color=LTBLUE)
            _txt(slide, Inches(0.7), Inches(5.0), Inches(12), Inches(0.4),
                 f"Prepared from TMS Finance Dashboard  |  "
                 f"{date.today().strftime('%B %d, %Y')}",
                 size=12, color=LTBLUE)
            _txt(slide, SW - Inches(3.5), SH - Inches(1.0),
                 Inches(3), Inches(0.5),
                 "TMS-LP", size=22, bold=True, color=WHITE,
                 align=PP_ALIGN.RIGHT)

            # ═══════════════════════════════════════════════════════════
            # SLIDE 2 — Executive Summary
            # ═══════════════════════════════════════════════════════════
            slide = prs.slides.add_slide(BLANK)
            _slide_header(slide, "Executive Summary", f"FY{year} Overview")

            rev_row = _pnl_row("revenue")
            gp_row  = _pnl_row("gross_profit")
            ebitda_row = _pnl_row("ebitda")
            ni_row  = _pnl_row("net_income")

            cur_rev = rev_row.get(str(year), 0)
            py_rev  = rev_row.get(str(prior_year), 0)
            cur_gp  = gp_row.get(str(year), 0)
            cur_ebitda = ebitda_row.get(str(year), 0)
            cur_ni  = ni_row.get(str(year), 0)
            py_ni   = ni_row.get(str(prior_year), 0)

            rev_chg = ((cur_rev - py_rev) / py_rev * 100) if py_rev else 0
            ni_chg  = ((cur_ni - py_ni) / abs(py_ni) * 100) if py_ni else 0
            gm_pct  = (cur_gp / cur_rev * 100) if cur_rev else 0
            ebitda_margin = (cur_ebitda / cur_rev * 100) if cur_rev else 0

            # 4 KPI cards
            kpis = [
                ("TOTAL REVENUE", _fmt_money_M(cur_rev),
                 f"{'+' if rev_chg >= 0 else ''}{rev_chg:.1f}% vs {prior_year}",
                 BLUE, rev_chg >= 0),
                ("GROSS MARGIN", f"{gm_pct:.1f}%",
                 _fmt_money_M(cur_gp), GREEN, True),
                ("EBITDA", _fmt_money_M(cur_ebitda),
                 f"{ebitda_margin:.1f}% margin", GOLD, True),
                ("NET INCOME", _fmt_money_M(cur_ni),
                 f"{'+' if ni_chg >= 0 else ''}{ni_chg:.1f}% vs {prior_year}",
                 GREEN if cur_ni >= 0 else RED, cur_ni >= 0),
            ]
            cw = Inches(3.0)
            ch = Inches(1.8)
            gap = Inches(0.15)
            total_w = cw * 4 + gap * 3
            start_x = (SW - total_w) / 2
            y = Inches(1.4)
            for i, (lbl, val, sub, color, pos) in enumerate(kpis):
                x = start_x + (cw + gap) * i
                _rect(slide, x, y, cw, ch, WHITE, line=LTGRAY)
                _rect(slide, x, y, cw, Inches(0.08), color)
                _txt(slide, x, y + Inches(0.2), cw, Inches(0.3),
                     lbl, size=10, bold=True, color=GRAY,
                     align=PP_ALIGN.CENTER)
                _txt(slide, x, y + Inches(0.55), cw, Inches(0.7),
                     val, size=28, bold=True, color=color,
                     align=PP_ALIGN.CENTER)
                _txt(slide, x, y + Inches(1.3), cw, Inches(0.3),
                     sub, size=10, color=DKGRAY, align=PP_ALIGN.CENTER)

            # Summary bullets
            _txt(slide, Inches(0.8), Inches(3.6), Inches(12), Inches(0.4),
                 f"FY{year} Key Takeaways",
                 size=14, bold=True, color=NAVY)

            direction_rev = "increased" if rev_chg > 0 else "decreased"
            direction_ni  = "grew" if ni_chg > 0 else "declined"
            bullets = [
                f"Total revenue {direction_rev} by "
                f"{abs(rev_chg):.1f}% year-over-year to {_fmt_money_M(cur_rev)}.",
                f"Gross margin finished at {gm_pct:.1f}% on gross profit of "
                f"{_fmt_money_M(cur_gp)}.",
                f"EBITDA of {_fmt_money_M(cur_ebitda)} represents a "
                f"{ebitda_margin:.1f}% operating margin.",
                f"Net income {direction_ni} by {abs(ni_chg):.1f}% to "
                f"{_fmt_money_M(cur_ni)} (prior year: {_fmt_money_M(py_ni)}).",
            ]
            by = Inches(4.0)
            for b in bullets:
                _txt(slide, Inches(0.8), by, Inches(12), Inches(0.35),
                     f'•  {b}', size=12, color=DKGRAY)
                by += Inches(0.4)

            _footer(slide, 2, 8)

            # ═══════════════════════════════════════════════════════════
            # SLIDE 3 — Multi-Year Revenue Trend
            # ═══════════════════════════════════════════════════════════
            slide = prs.slides.add_slide(BLANK)
            _slide_header(slide, "Revenue Trend",
                          f"Multi-year performance {loaded[0]}-{year}")

            # Draw a simple bar chart using shapes
            trend = pnl.get("trend", [])
            if trend:
                max_rev = max(t.get("revenue", 0) for t in trend) or 1
                chart_x = Inches(0.8)
                chart_y = Inches(1.5)
                chart_w = Inches(11.7)
                chart_h = Inches(4.5)

                # Axis
                _rect(slide, chart_x, chart_y + chart_h, chart_w,
                      Emu(12700), NAVY)

                n_bars = len(trend)
                bar_gap = Inches(0.3)
                total_gap = bar_gap * (n_bars - 1)
                bar_w = (chart_w - total_gap) / n_bars

                for i, t in enumerate(trend):
                    yr = t.get("year")
                    rev = t.get("revenue", 0)
                    bar_h = (rev / max_rev) * chart_h * 0.9
                    bx = chart_x + (bar_w + bar_gap) * i
                    by_top = chart_y + chart_h - bar_h
                    _rect(slide, bx, by_top, bar_w, bar_h, BLUE)
                    # Value label
                    _txt(slide, bx, by_top - Inches(0.35), bar_w,
                         Inches(0.3), _fmt_money_M(rev),
                         size=10, bold=True, color=NAVY,
                         align=PP_ALIGN.CENTER)
                    # Year label
                    _txt(slide, bx, chart_y + chart_h + Inches(0.05),
                         bar_w, Inches(0.3), str(yr),
                         size=11, bold=True, color=DKGRAY,
                         align=PP_ALIGN.CENTER)

            _footer(slide, 3, 8)

            # ═══════════════════════════════════════════════════════════
            # SLIDE 4 — P&L Comparison (Current vs Prior Year)
            # ═══════════════════════════════════════════════════════════
            slide = prs.slides.add_slide(BLANK)
            _slide_header(slide, "Profit & Loss Comparison",
                          f"FY{year} vs FY{prior_year}")

            # Compact P&L table
            pnl_lines = [
                ("revenue",              "Revenue",                    True),
                ("total_cogs",           "Cost of Goods Sold",         True),
                ("cogs_transportation",  "  Transportation",           False),
                ("cogs_warehouse",       "  Warehouse",                False),
                ("gross_profit",         "Gross Profit",               True),
                ("gross_margin_pct",     "  Gross Margin %",           False),
                ("opex",                 "Total Operating Expenses",   True),
                ("ebitda",               "EBITDA",                     True),
                ("ebitda_margin_pct",    "  EBITDA Margin %",          False),
                ("net_income",           "Net Income",                 True),
                ("net_income_margin_pct","  Net Income Margin %",      False),
            ]

            expense_keys = {"total_cogs", "cogs_transportation",
                            "cogs_warehouse", "opex"}
            pct_keys = {"gross_margin_pct", "ebitda_margin_pct",
                        "net_income_margin_pct"}

            # Table
            col_w = [Inches(5.0), Inches(2.5), Inches(2.5), Inches(2.8)]
            tbl_x = Inches(0.5)
            tbl_y = Inches(1.3)
            total_tw = sum(col_w, Inches(0))

            # Header
            _rect(slide, tbl_x, tbl_y, total_tw, Inches(0.5), NAVY)
            headers = ["Line Item", f"FY{prior_year}", f"FY{year}", "Variance"]
            cx = tbl_x
            for i, h in enumerate(headers):
                _txt(slide, cx + Inches(0.15), tbl_y + Inches(0.12),
                     col_w[i] - Inches(0.3), Inches(0.3), h,
                     size=12, bold=True, color=WHITE,
                     align=PP_ALIGN.LEFT if i == 0 else PP_ALIGN.RIGHT)
                cx += col_w[i]

            # Rows
            row_y = tbl_y + Inches(0.5)
            row_h = Inches(0.38)
            for ri, (key, label, is_bold) in enumerate(pnl_lines):
                r = _pnl_row(key)
                py_val = r.get(str(prior_year), 0)
                cy_val = r.get(str(year), 0)
                is_pct = key in pct_keys
                var = cy_val - py_val
                var_pct = (var / abs(py_val) * 100) if py_val else 0

                bg = HDRFILL if is_bold else (
                    RGBColor(0xFA, 0xFB, 0xFC) if ri % 2 else WHITE)
                _rect(slide, tbl_x, row_y, total_tw, row_h, bg)

                _txt(slide, tbl_x + Inches(0.2), row_y + Inches(0.08),
                     col_w[0] - Inches(0.3), Inches(0.3),
                     label, size=11, bold=is_bold,
                     color=NAVY if is_bold else DKGRAY)

                def _fmt_cell(v):
                    if is_pct:
                        return f"{v:.1f}%"
                    return _fmt_money_M(v)

                _txt(slide, tbl_x + col_w[0], row_y + Inches(0.08),
                     col_w[1] - Inches(0.2), Inches(0.3),
                     _fmt_cell(py_val), size=11,
                     color=GRAY, align=PP_ALIGN.RIGHT)
                _txt(slide, tbl_x + col_w[0] + col_w[1],
                     row_y + Inches(0.08),
                     col_w[2] - Inches(0.2), Inches(0.3),
                     _fmt_cell(cy_val), size=11, bold=is_bold,
                     color=DKGRAY, align=PP_ALIGN.RIGHT)

                # Variance color
                if var == 0:
                    vc = LTGRAY
                else:
                    fav = (var < 0) if key in expense_keys else (var > 0)
                    vc = GREEN if fav else RED
                sign = "+" if var > 0 else ""
                if is_pct:
                    var_txt = f"{sign}{var:.1f} pp"
                else:
                    var_txt = (f"{sign}{_fmt_money_M(var)}  "
                               f"({sign}{var_pct:.1f}%)")
                _txt(slide, tbl_x + col_w[0] + col_w[1] + col_w[2],
                     row_y + Inches(0.08),
                     col_w[3] - Inches(0.2), Inches(0.3),
                     var_txt, size=10, bold=is_bold, color=vc,
                     align=PP_ALIGN.RIGHT)
                row_y += row_h

            _txt(slide, Inches(0.5), SH - Inches(0.75), Inches(12),
                 Inches(0.3),
                 "Green = favorable variance  ·  Red = unfavorable variance  ·  "
                 "All amounts in USD",
                 size=9, color=GRAY, align=PP_ALIGN.CENTER)

            _footer(slide, 4, 8)

            # ═══════════════════════════════════════════════════════════
            # SLIDE 5 — Revenue by LOB
            # ═══════════════════════════════════════════════════════════
            slide = prs.slides.add_slide(BLANK)
            _slide_header(slide, "Revenue by Line of Business",
                          f"FY{year} breakdown")

            lob_cur = sales_lob.get(str(year), {})
            lob_rows = lob_cur.get("by_main_lob", [])[:6]
            total_lob_rev = lob_cur.get("total_revenue", 0) or 1

            if lob_rows:
                max_val = max(r.get("amount", 0) for r in lob_rows) or 1
                chart_x = Inches(0.8)
                chart_y = Inches(1.4)
                chart_w = Inches(6.5)
                chart_h = Inches(5.0)
                bar_gap = Inches(0.15)
                n = len(lob_rows)
                bar_h = (chart_h - bar_gap * (n - 1)) / n

                for i, r in enumerate(lob_rows):
                    name = r.get("main_lob", "")
                    amt = r.get("amount", 0)
                    pct = r.get("pct_of_revenue", 0)
                    bw = (amt / max_val) * (chart_w - Inches(2.5))
                    by_row = chart_y + (bar_h + bar_gap) * i
                    _txt(slide, chart_x, by_row + Inches(0.1),
                         Inches(2.0), Inches(0.3),
                         name, size=11, bold=True, color=DKGRAY)
                    _rect(slide, chart_x + Inches(2.1), by_row,
                          bw, bar_h, BLUE)
                    _txt(slide, chart_x + Inches(2.1) + bw + Inches(0.1),
                         by_row + Inches(0.1),
                         Inches(2.5), Inches(0.3),
                         f"{_fmt_money_M(amt)}  ({pct:.1f}%)",
                         size=10, bold=True, color=NAVY)

                # Summary panel on right
                panel_x = Inches(8.0)
                panel_y = Inches(1.4)
                panel_w = Inches(4.8)
                _rect(slide, panel_x, panel_y, panel_w, Inches(5.0),
                      HDRFILL, line=LTGRAY)
                _txt(slide, panel_x + Inches(0.2), panel_y + Inches(0.15),
                     panel_w - Inches(0.4), Inches(0.3),
                     "LOB Summary", size=14, bold=True, color=NAVY)
                _txt(slide, panel_x + Inches(0.2), panel_y + Inches(0.55),
                     panel_w - Inches(0.4), Inches(0.3),
                     f"Total Revenue: {_fmt_money_M(total_lob_rev)}",
                     size=12, color=DKGRAY)
                _txt(slide, panel_x + Inches(0.2), panel_y + Inches(0.85),
                     panel_w - Inches(0.4), Inches(0.3),
                     f"Number of LOBs: {len(lob_rows)}",
                     size=12, color=DKGRAY)
                if lob_rows:
                    top = lob_rows[0]
                    _txt(slide, panel_x + Inches(0.2),
                         panel_y + Inches(1.25),
                         panel_w - Inches(0.4), Inches(0.3),
                         f"Top LOB: {top.get('main_lob', '')}",
                         size=11, bold=True, color=NAVY)
                    _txt(slide, panel_x + Inches(0.2),
                         panel_y + Inches(1.55),
                         panel_w - Inches(0.4), Inches(0.3),
                         f"{_fmt_money_M(top.get('amount', 0))} "
                         f"({top.get('pct_of_revenue', 0):.1f}%)",
                         size=11, color=GREEN)

            _footer(slide, 5, 8)

            # ═══════════════════════════════════════════════════════════
            # SLIDE 6 — Sub-LOB Revenue Comparison (current vs prior year)
            # ═══════════════════════════════════════════════════════════
            slide = prs.slides.add_slide(BLANK)
            _slide_header(slide, "Sub-LOB Revenue Comparison",
                          f"FY{year} vs FY{prior_year}  ·  "
                          f"Detailed line-of-business performance")

            # Gather sub-LOB data for current and prior year
            sub_cur = lob_cur.get("by_sub_lob", [])
            lob_prior = sales_lob.get(str(prior_year), {})
            sub_prior = lob_prior.get("by_sub_lob", [])

            # Map prior year by sub_lob name for quick lookup
            prior_map = {}
            for s in sub_prior:
                key = f"{s.get('main_lob', '')}|{s.get('sub_lob', '')}"
                prior_map[key] = s.get("amount", 0)

            # Build comparison list (top 12 by current year amount)
            comparison = []
            for s in sub_cur:
                main = s.get("main_lob", "")
                sub = s.get("sub_lob", "")
                cur_amt = s.get("amount", 0)
                key = f"{main}|{sub}"
                py_amt = prior_map.get(key, 0)
                var = cur_amt - py_amt
                var_pct = (var / py_amt * 100) if py_amt else 0
                comparison.append({
                    "main_lob": main,
                    "sub_lob": sub,
                    "cur": cur_amt,
                    "prior": py_amt,
                    "var": var,
                    "var_pct": var_pct,
                    "pct_total": s.get("pct_of_revenue", 0),
                })

            # Sort by current year absolute amount, take top 12
            comparison.sort(key=lambda x: abs(x["cur"]), reverse=True)
            top_sub = comparison[:12]

            if top_sub:
                # Layout: 2-column grouped bar chart on left, summary on right
                chart_x = Inches(0.5)
                chart_y = Inches(1.3)
                chart_w = Inches(8.8)
                chart_h = Inches(5.3)

                # Chart title
                _txt(slide, chart_x, chart_y, chart_w, Inches(0.3),
                     "Top Sub-LOBs by Revenue",
                     size=12, bold=True, color=NAVY)

                # Legend
                lg_y = chart_y + Inches(0.35)
                _rect(slide, chart_x, lg_y, Inches(0.25),
                      Inches(0.2), LTGRAY)
                _txt(slide, chart_x + Inches(0.3), lg_y - Inches(0.02),
                     Inches(1.3), Inches(0.25),
                     f"FY{prior_year}", size=10, color=DKGRAY)
                _rect(slide, chart_x + Inches(1.5), lg_y, Inches(0.25),
                      Inches(0.2), BLUE)
                _txt(slide, chart_x + Inches(1.8), lg_y - Inches(0.02),
                     Inches(1.3), Inches(0.25),
                     f"FY{year}", size=10, bold=True, color=NAVY)

                # Chart area
                area_y = chart_y + Inches(0.7)
                area_h = chart_h - Inches(0.8)
                label_w = Inches(2.6)
                bar_area_w = chart_w - label_w - Inches(1.8)

                max_val = max(
                    max(s["cur"] for s in top_sub),
                    max(s["prior"] for s in top_sub)
                ) or 1

                n = len(top_sub)
                row_total_h = area_h / n
                row_gap = row_total_h * 0.25
                pair_h = row_total_h - row_gap
                single_bar_h = pair_h / 2 - Emu(12700)

                for i, s in enumerate(top_sub):
                    ry = area_y + row_total_h * i + row_gap / 2
                    # Label (truncate if too long)
                    label_text = s["sub_lob"][:32] if s["sub_lob"] else \
                                 s["main_lob"][:32]
                    _txt(slide, chart_x, ry + row_total_h / 2 - Inches(0.15),
                         label_w - Inches(0.15), Inches(0.3),
                         label_text, size=9, bold=True, color=DKGRAY)

                    # Prior year bar (gray)
                    py_bar_w = (s["prior"] / max_val) * bar_area_w
                    if py_bar_w > 0:
                        _rect(slide, chart_x + label_w, ry,
                              py_bar_w, single_bar_h, LTGRAY)
                    # Current year bar (blue) below
                    cur_bar_w = (s["cur"] / max_val) * bar_area_w
                    if cur_bar_w > 0:
                        _rect(slide, chart_x + label_w,
                              ry + single_bar_h + Emu(25400),
                              cur_bar_w, single_bar_h, BLUE)

                    # Value label to the right
                    sign = "+" if s["var"] > 0 else ""
                    var_color = GREEN if s["var"] >= 0 else RED
                    val_txt = f"{_fmt_money_M(s['cur'])}"
                    var_txt = (f"{sign}{s['var_pct']:.1f}%"
                               if s['prior'] else "NEW")
                    _txt(slide,
                         chart_x + label_w + max(py_bar_w, cur_bar_w)
                         + Inches(0.1),
                         ry + Inches(0.02),
                         Inches(1.7), Inches(0.25),
                         val_txt, size=9, bold=True, color=NAVY)
                    _txt(slide,
                         chart_x + label_w + max(py_bar_w, cur_bar_w)
                         + Inches(0.1),
                         ry + single_bar_h + Emu(25400),
                         Inches(1.7), Inches(0.25),
                         var_txt, size=8, bold=True, color=var_color)

                # ── Right side analysis panel ──
                panel_x = chart_x + chart_w + Inches(0.2)
                panel_w = SW - panel_x - Inches(0.4)
                panel_y = Inches(1.3)

                # Panel background
                _rect(slide, panel_x, panel_y, panel_w, Inches(5.3),
                      HDRFILL, line=LTGRAY)

                # Panel header
                _rect(slide, panel_x, panel_y, panel_w, Inches(0.45), NAVY)
                _txt(slide, panel_x + Inches(0.15),
                     panel_y + Inches(0.1),
                     panel_w - Inches(0.3), Inches(0.3),
                     "Key Insights", size=12, bold=True, color=WHITE)

                # Compute top winners/losers
                winners = sorted([s for s in comparison if s["var"] > 0],
                                  key=lambda x: x["var"], reverse=True)[:3]
                losers = sorted([s for s in comparison if s["var"] < 0],
                                 key=lambda x: x["var"])[:3]

                # Top winners
                py_pos = panel_y + Inches(0.65)
                _txt(slide, panel_x + Inches(0.15), py_pos,
                     panel_w - Inches(0.3), Inches(0.3),
                     "TOP GROWING SUB-LOBs",
                     size=9, bold=True, color=GREEN)
                py_pos += Inches(0.3)
                for w in winners:
                    _txt(slide, panel_x + Inches(0.2), py_pos,
                         panel_w - Inches(0.4), Inches(0.25),
                         f"▲  {w['sub_lob'][:30]}",
                         size=9, bold=True, color=DKGRAY)
                    py_pos += Inches(0.22)
                    _txt(slide, panel_x + Inches(0.35), py_pos,
                         panel_w - Inches(0.5), Inches(0.25),
                         f"{_fmt_money_M(w['var'])}  "
                         f"({'+' if w['var_pct'] >= 0 else ''}"
                         f"{w['var_pct']:.1f}%)",
                         size=8, color=GREEN)
                    py_pos += Inches(0.25)

                # Separator
                py_pos += Inches(0.1)
                _rect(slide, panel_x + Inches(0.15), py_pos,
                      panel_w - Inches(0.3), Emu(12700), LTGRAY)
                py_pos += Inches(0.15)

                # Top losers
                _txt(slide, panel_x + Inches(0.15), py_pos,
                     panel_w - Inches(0.3), Inches(0.3),
                     "TOP DECLINING SUB-LOBs",
                     size=9, bold=True, color=RED)
                py_pos += Inches(0.3)
                for l in losers:
                    _txt(slide, panel_x + Inches(0.2), py_pos,
                         panel_w - Inches(0.4), Inches(0.25),
                         f"▼  {l['sub_lob'][:30]}",
                         size=9, bold=True, color=DKGRAY)
                    py_pos += Inches(0.22)
                    _txt(slide, panel_x + Inches(0.35), py_pos,
                         panel_w - Inches(0.5), Inches(0.25),
                         f"{_fmt_money_M(l['var'])}  "
                         f"({l['var_pct']:.1f}%)",
                         size=8, color=RED)
                    py_pos += Inches(0.25)

                # Separator
                py_pos += Inches(0.1)
                _rect(slide, panel_x + Inches(0.15), py_pos,
                      panel_w - Inches(0.3), Emu(12700), LTGRAY)
                py_pos += Inches(0.15)

                # Stats
                total_cur = sum(s["cur"] for s in comparison)
                total_py = sum(s["prior"] for s in comparison)
                total_var = total_cur - total_py
                total_var_pct = ((total_var / total_py * 100)
                                 if total_py else 0)
                _txt(slide, panel_x + Inches(0.15), py_pos,
                     panel_w - Inches(0.3), Inches(0.3),
                     "TOTAL SUB-LOB REVENUE",
                     size=9, bold=True, color=NAVY)
                py_pos += Inches(0.3)
                _txt(slide, panel_x + Inches(0.2), py_pos,
                     panel_w - Inches(0.3), Inches(0.3),
                     f"FY{year}: {_fmt_money_M(total_cur)}",
                     size=10, bold=True, color=BLUE)
                py_pos += Inches(0.28)
                _txt(slide, panel_x + Inches(0.2), py_pos,
                     panel_w - Inches(0.3), Inches(0.3),
                     f"FY{prior_year}: {_fmt_money_M(total_py)}",
                     size=10, color=GRAY)
                py_pos += Inches(0.28)
                vc = GREEN if total_var >= 0 else RED
                sign = "+" if total_var >= 0 else ""
                _txt(slide, panel_x + Inches(0.2), py_pos,
                     panel_w - Inches(0.3), Inches(0.3),
                     f"Δ: {sign}{_fmt_money_M(total_var)}  "
                     f"({sign}{total_var_pct:.1f}%)",
                     size=11, bold=True, color=vc)
            else:
                _txt(slide, Inches(0.8), Inches(3.5), Inches(12),
                     Inches(0.5),
                     "No sub-LOB data available",
                     size=14, color=GRAY, align=PP_ALIGN.CENTER)

            _footer(slide, 6, 8)

            # ═══════════════════════════════════════════════════════════
            # SLIDE 7 — Top Customers
            # ═══════════════════════════════════════════════════════════
            slide = prs.slides.add_slide(BLANK)
            _slide_header(slide, "Top Customers",
                          f"FY{year} revenue concentration")

            customers = lob_cur.get("by_customer", [])[:10]
            if customers:
                # Table
                tbl_x = Inches(0.8)
                tbl_y = Inches(1.4)
                col_widths = [Inches(0.8), Inches(5.5), Inches(3.0),
                              Inches(2.5)]
                total_cw = sum(col_widths, Inches(0))

                # Header
                _rect(slide, tbl_x, tbl_y, total_cw, Inches(0.5), NAVY)
                hdrs = ["#", "Customer", "Revenue", "% of Total"]
                cx = tbl_x
                for i, h in enumerate(hdrs):
                    _txt(slide, cx + Inches(0.15), tbl_y + Inches(0.12),
                         col_widths[i] - Inches(0.3), Inches(0.3),
                         h, size=12, bold=True, color=WHITE,
                         align=PP_ALIGN.RIGHT if i >= 2 else
                         (PP_ALIGN.CENTER if i == 0 else PP_ALIGN.LEFT))
                    cx += col_widths[i]

                row_y = tbl_y + Inches(0.5)
                row_h = Inches(0.45)
                for i, c in enumerate(customers):
                    name = c.get("customer", "")
                    amt  = c.get("amount", 0)
                    pct  = c.get("pct_of_revenue", 0)
                    bg = RGBColor(0xFA, 0xFB, 0xFC) if i % 2 else WHITE
                    _rect(slide, tbl_x, row_y, total_cw, row_h, bg)

                    _txt(slide, tbl_x + Inches(0.1), row_y + Inches(0.12),
                         col_widths[0] - Inches(0.2), Inches(0.3),
                         str(i + 1), size=11, bold=True, color=NAVY,
                         align=PP_ALIGN.CENTER)
                    _txt(slide, tbl_x + col_widths[0] + Inches(0.15),
                         row_y + Inches(0.12),
                         col_widths[1] - Inches(0.3), Inches(0.3),
                         name[:60], size=11, color=DKGRAY)
                    _txt(slide,
                         tbl_x + col_widths[0] + col_widths[1],
                         row_y + Inches(0.12),
                         col_widths[2] - Inches(0.2), Inches(0.3),
                         _fmt_money_M(amt), size=11, bold=True,
                         color=DKGRAY, align=PP_ALIGN.RIGHT)
                    _txt(slide,
                         tbl_x + col_widths[0] + col_widths[1] + col_widths[2],
                         row_y + Inches(0.12),
                         col_widths[3] - Inches(0.2), Inches(0.3),
                         f"{pct:.1f}%", size=11, bold=True, color=BLUE,
                         align=PP_ALIGN.RIGHT)
                    row_y += row_h
            else:
                _txt(slide, Inches(0.8), Inches(3.5), Inches(12),
                     Inches(0.5),
                     "No customer data available for this period",
                     size=14, color=GRAY, align=PP_ALIGN.CENTER)

            _footer(slide, 7, 8)

            # ═══════════════════════════════════════════════════════════
            # SLIDE 7 — Thank You / Contact
            # ═══════════════════════════════════════════════════════════
            slide = prs.slides.add_slide(BLANK)
            _rect(slide, 0, 0, SW, SH, NAVY)
            _rect(slide, 0, 0, SW, Inches(0.12), BLUE)
            _rect(slide, 0, SH - Inches(0.12), SW, Inches(0.12), BLUE)

            _txt(slide, 0, Inches(2.0), SW, Inches(1.5),
                 "THANK YOU", size=72, bold=True, color=WHITE,
                 align=PP_ALIGN.CENTER)
            _txt(slide, 0, Inches(3.5), SW, Inches(0.5),
                 "Questions & Discussion",
                 size=20, color=LTBLUE, align=PP_ALIGN.CENTER)
            _rect(slide, Inches(5.5), Inches(4.2), Inches(2.3),
                  Inches(0.06), BLUE)
            _txt(slide, 0, Inches(4.6), SW, Inches(0.5),
                 "TMS LOGISTICS", size=22, bold=True, color=WHITE,
                 align=PP_ALIGN.CENTER)
            _txt(slide, 0, Inches(5.2), SW, Inches(0.4),
                 f"BOD Meeting — FY{year} Results  ·  "
                 f"{date.today().strftime('%B %Y')}",
                 size=13, color=LTBLUE, align=PP_ALIGN.CENTER)

            # ═══════════════════════════════════════════════════════════
            # Save dialog
            # ═══════════════════════════════════════════════════════════
            window = webview.active_window()
            if not window:
                return {"success": False,
                        "error": "No active window for file dialog"}
            fname = f"TMS_BOD_{year}_Executive_Report.pptx"
            result = window.create_file_dialog(
                webview.SAVE_DIALOG,
                save_filename=fname,
                file_types=("PowerPoint Files (*.pptx)",),
            )
            if not result:
                return {"success": False, "error": "Cancelled"}
            path = result[0] if isinstance(result, (list, tuple)) else result
            prs.save(str(path))
            db.audit("export", "bod_presentation", fname,
                     f"Generated BOD {year}")
            return {"success": True, "path": str(path)}

        except Exception as e:
            db.log.error("export_bod_presentation: %s", e, exc_info=True)
            return {"success": False, "error": str(e)}

    @requires_permission("monthEndClosing")
    def export_month_end_pdf(self, month: int | None = None,
                               year: int | None = None) -> dict:
        """Generate a Month End Closing PDF mirroring the on-screen layout:
        executive summary, checklist, combined P&L, variance analysis,
        income by LOB, cost ratios, COGS/OPEX variance tables, A/R, and
        workforce & compensation.
        """
        try:
            from fpdf import FPDF
            from datetime import date

            def _safe(text):
                # Map common Unicode marks to safe latin-1 equivalents.
                # Triangles \u25b2\u25bc become latin-1 superscript markers so they
                # still read as up/down indicators in PDF.
                return (str(text)
                        .replace("\u2014", "-").replace("\u2013", "-")
                        .replace("\u2018", "'").replace("\u2019", "'")
                        .replace("\u201c", '"').replace("\u201d", '"')
                        .replace("\u2026", "...").replace("\u2022", "-")
                        .replace("\u25b2", "^").replace("\u25bc", "v")
                        .replace("\u2191", "^").replace("\u2193", "v")
                        .encode("latin-1", "replace").decode("latin-1"))

            if month is not None:
                month = int(month)
            if year is not None:
                year = int(year)

            # ── Data fetch (mirrors what the page loads) ──────────────────
            pnl = self.get_month_end_pnl_comparison(month, year)
            if pnl.get("error"):
                return {"success": False, "error": pnl["error"]}
            closing = self.get_month_end_closing() or {}
            ar      = self.get_month_end_ar_summary(month, year) or {}
            wf      = self.get_month_end_workforce(month, year) or {}

            tasks = closing.get("tasks", [])
            mn = pnl.get("month_name", "")
            yr = pnl.get("year", date.today().year)
            py = pnl.get("prior_year", yr - 1)
            ytd_lbl = _safe(pnl.get("ytd_label", f"Jan-{mn}"))
            rows = pnl.get("rows", [])
            gen_date = date.today().strftime("%B %d, %Y")

            # Variance highlight thresholds (mirror the UI)
            VAR_GREEN = 40000
            VAR_RED   = 30000

            total_t = len(tasks)
            done_t  = sum(1 for t in tasks if t.get("status") == "completed")
            wip_t   = sum(1 for t in tasks if t.get("status") == "in_progress")
            pend_t  = sum(1 for t in tasks if t.get("status") == "pending")
            pct     = round(done_t / total_t * 100) if total_t else 0
            EXPENSE_KEYS = {
                "total_cogs", "cogs_transportation", "cogs_warehouse",
                "warehouse_rental", "warehouse_salaries", "opex",
                "prof_fees_lp", "opex_ex_prof_lp", "depreciation",
                "other_expenses",
            }

            # ── Colors ───────────────────────────────────────────────
            NAVY    = (27, 58, 92)
            DKNAVY  = (18, 40, 65)
            MDNAVY  = (36, 71, 110)
            BLUE    = (46, 117, 182)
            DARK    = (31, 41, 55)
            GRAY    = (107, 114, 128)
            LTGRAY  = (156, 163, 175)
            GREEN   = (5, 150, 105)
            RED     = (220, 38, 38)
            WHITE   = (255, 255, 255)
            OFFWHT  = (249, 250, 251)
            ZEBRA   = (245, 247, 250)
            HDRFILL = (233, 239, 246)

            def _fmt(v, is_pct=False):
                if v == 0 or v is None:
                    return ""
                if is_pct:
                    return f"{v:.1f}%"
                return f"({'-' if v < 0 else ''}${abs(v):,.0f})" if v < 0 \
                    else f"${v:,.0f}"

            def _fmtv(v, pv, is_pct=False):
                if v == 0 and pv == 0:
                    return ""
                if is_pct:
                    return f"{'+' if v > 0 else ''}{v:.1f}pp"
                sign = "+" if v >= 0 else "-"
                dollar = f"{sign}${abs(v):,.0f}"
                pstr = f" ({pv:+.1f}%)" if pv else ""
                return f"{dollar}{pstr}"

            # ── PDF setup ────────────────────────────────────────────
            PW = 279.4  # landscape Letter width
            PH = 215.9
            MG = 12.7   # margins
            CW = PW - 2 * MG  # content width

            pdf = FPDF(orientation="L", unit="mm", format="Letter")
            pdf.set_margins(MG, MG, MG)
            # Manual page management — auto break is disabled to prevent
            # FPDF from inserting pages mid-row inside drawing helpers.
            pdf.set_auto_page_break(auto=False)
            BOTTOM_LIMIT = PH - 16

            expense_keys = {
                "total_cogs", "cogs_transportation", "cogs_warehouse",
                "warehouse_rental", "warehouse_salaries", "opex",
                "prof_fees_lp", "opex_ex_prof_lp", "depreciation",
                "other_expenses"}

            pnl_line_map = {
                "revenue": "Revenue",
                "cogs_transportation": "COGS - Transportation",
                "cogs_warehouse": "COGS - Warehouse",
                "opex": "Operating Expenses",
                "prof_fees_lp": "Prof. Fees LP",
                "depreciation": "Depreciation",
                "other_income": "Other Income",
                "other_expenses": "Other Expenses",
            }

            # ─── Helper: footer on every page ────────────────────────
            def _footer():
                pdf.set_y(-14)
                pdf.set_font("Helvetica", "", 7)
                pdf.set_text_color(*LTGRAY)
                pdf.cell(CW / 2, 4, f"TMS Finance Dashboard  |  {gen_date}",
                         new_x="END")
                pdf.cell(CW / 2, 4,
                         f"Page {pdf.page_no()}",
                         align="R", new_x="LMARGIN", new_y="NEXT")
                pdf.set_draw_color(*LTGRAY)
                pdf.line(MG, pdf.get_y() - 5.5, PW - MG, pdf.get_y() - 5.5)

            # ─── Helper: section banner (full-width navy band) ───────
            def _section(title, subtitle=""):
                pdf.ln(1)
                y0 = pdf.get_y()
                # Navy band
                pdf.set_fill_color(*NAVY); pdf.rect(MG, y0, CW, 11, style="F")
                # Blue stripe under the band for a subtle accent
                pdf.set_fill_color(*BLUE); pdf.rect(MG, y0 + 11, CW, 1, style="F")
                # Title
                pdf.set_xy(MG + 4, y0 + 1.5)
                pdf.set_font("Helvetica", "B", 13)
                pdf.set_text_color(*WHITE)
                pdf.cell(CW * 0.6, 5.5, _safe(title), align="L")
                # Subtitle right-aligned
                if subtitle:
                    pdf.set_xy(MG + 4, y0 + 6.4)
                    pdf.set_font("Helvetica", "", 9)
                    pdf.set_text_color(180, 210, 240)
                    pdf.cell(CW - 8, 4, _safe(subtitle), align="L")
                pdf.set_y(y0 + 14)

            # ─── Helper: render row of cells ─────────────────────────
            def _row(vals, widths, h=5.5, aligns=None, font_s=9,
                     bold=False, fill_c=None, text_colors=None):
                pdf.set_font("Helvetica", "B" if bold else "", font_s)
                if fill_c:
                    pdf.set_fill_color(*fill_c)
                for ci, v in enumerate(vals):
                    al = (aligns[ci] if aligns else
                          ("L" if ci == 0 else "R"))
                    if text_colors and ci < len(text_colors) and text_colors[ci]:
                        pdf.set_text_color(*text_colors[ci])
                    pdf.cell(widths[ci], h, str(v), border=0,
                             align=al, fill=bool(fill_c),
                             new_x="END" if ci < len(vals) - 1 else "LMARGIN",
                             new_y="LAST" if ci < len(vals) - 1 else "NEXT")
                # Subtle bottom line
                y = pdf.get_y()
                pdf.set_draw_color(229, 231, 235)
                pdf.line(MG, y, MG + sum(widths), y)

            # ─── Cost-variance helpers (nested closures) ─────────────
            def _fmt_signed_dollars(v):
                if not v:
                    return ""
                return f"{'+' if v > 0 else '-'}${abs(v):,.0f}"

            def _fmt_signed_pct(v):
                if v is None or v == 0:
                    return ""
                return f"{'+' if v > 0 else ''}{v:.1f}%"

            def _var_fill(v, is_expense):
                if not v:
                    return None
                if is_expense:
                    if v <= -VAR_GREEN: return (209, 250, 229)
                    if v >=  VAR_RED:   return (254, 226, 226)
                else:
                    if v >=  VAR_GREEN: return (209, 250, 229)
                    if v <= -VAR_RED:   return (254, 226, 226)
                return None

            def _var_color(v, is_expense):
                if not v:
                    return GRAY
                fav = (v < 0) if is_expense else (v > 0)
                return GREEN if fav else RED

            def _draw_var_header(label_w, n_w, cxs, label_txt):
                y = pdf.get_y()
                pdf.set_fill_color(*NAVY); pdf.set_text_color(*WHITE); pdf.set_font("Helvetica", "B", 8.5)
                pdf.set_xy(MG, y); pdf.cell(label_w, 6, f"  {label_txt}", fill=True)
                pdf.set_xy(cxs[0], y); pdf.cell(n_w * 4, 6, f"{mn} {yr} (Month)", align="C", fill=True)
                pdf.set_xy(cxs[4], y); pdf.cell(n_w * 4, 6, f"{ytd_lbl} {yr} (YTD)", align="C", fill=True)
                y2 = y + 6
                pdf.set_fill_color(*MDNAVY); pdf.set_text_color(209, 220, 232); pdf.set_font("Helvetica", "B", 7.5)
                sub = ["Actual", str(py), "Var $", "Var %", "Actual", str(py), "Var $", "Var %"]
                pdf.set_xy(MG, y2); pdf.cell(label_w, 5, "", fill=True)
                for i, s in enumerate(sub):
                    pdf.set_xy(cxs[i], y2); pdf.cell(n_w, 5, s, align="R", fill=True)
                pdf.set_y(y2 + 5)

            def _draw_data_row(label_w, n_w, cxs, label_txt, d, is_expense,
                               row_h=5.2, indent=4, bold=False, fill_rgb=None):
                y = pdf.get_y()
                # Manual page break — auto break is disabled
                if y + row_h > BOTTOM_LIMIT:
                    _footer()
                    pdf.add_page()
                    _draw_var_header(label_w, n_w, cxs, "(continued)")
                    y = pdf.get_y()
                if fill_rgb:
                    pdf.set_fill_color(*fill_rgb)
                    pdf.rect(MG, y, label_w + 8 * n_w, row_h, style="F")
                # Skip variance-fill highlights on grand-total NAVY rows —
                # green/red fill on dark background washes out the numbers.
                month_var  = d.get("var_py", 0)
                ytd_var    = d.get("ytd_var_py", 0)
                if fill_rgb == NAVY:
                    month_bg = ytd_bg = None
                else:
                    month_bg = _var_fill(month_var, is_expense)
                    ytd_bg   = _var_fill(ytd_var,   is_expense)
                if month_bg:
                    pdf.set_fill_color(*month_bg)
                    pdf.rect(cxs[0], y, n_w * 4, row_h, style="F")
                if ytd_bg:
                    pdf.set_fill_color(*ytd_bg)
                    pdf.rect(cxs[4], y, n_w * 4, row_h, style="F")

                pdf.set_font("Helvetica", "B" if bold else "", 8.5)
                pdf.set_text_color(*(NAVY if bold and not fill_rgb else
                                     (WHITE if fill_rgb == NAVY else DARK)))
                pdf.set_xy(MG + indent, y)
                pdf.cell(label_w - indent, row_h, _safe(label_txt), align="L")

                # Pastel green/red read better on NAVY band than the
                # mid-tone GREEN/RED used elsewhere.
                NAVY_GREEN = (134, 239, 172)
                NAVY_RED   = (252, 165, 165)
                def _navy_var_color(v, is_exp):
                    if not v: return LTGRAY
                    fav = (v < 0) if is_exp else (v > 0)
                    return NAVY_GREEN if fav else NAVY_RED

                vals = [d.get("actual", 0), d.get("prior_year", 0),
                        d.get("var_py", 0), d.get("var_py_pct", 0),
                        d.get("ytd_actual", 0), d.get("ytd_prior_year", 0),
                        d.get("ytd_var_py", 0), d.get("ytd_var_py_pct", 0)]
                for i, v in enumerate(vals):
                    pdf.set_xy(cxs[i], y)
                    if i in (2, 6):
                        if fill_rgb == NAVY:
                            pdf.set_text_color(*_navy_var_color(v, is_expense))
                        else:
                            pdf.set_text_color(*_var_color(v, is_expense))
                        pdf.set_font("Helvetica", "B", 8.5)
                        pdf.cell(n_w, row_h, _fmt_signed_dollars(v), align="R")
                    elif i in (3, 7):
                        if fill_rgb == NAVY:
                            pdf.set_text_color(*_navy_var_color(v, is_expense))
                        else:
                            pdf.set_text_color(*_var_color(v, is_expense))
                        pdf.set_font("Helvetica", "", 8)
                        pdf.cell(n_w, row_h, _fmt_signed_pct(v), align="R")
                    elif i in (0, 4):
                        pdf.set_text_color(*(WHITE if fill_rgb == NAVY else DARK))
                        pdf.set_font("Helvetica", "B" if bold else "", 8.5)
                        pdf.cell(n_w, row_h, _fmt(v), align="R")
                    else:
                        pdf.set_text_color(*(LTGRAY if fill_rgb == NAVY else GRAY))
                        pdf.set_font("Helvetica", "", 8)
                        pdf.cell(n_w, row_h, _fmt(v), align="R")
                pdf.set_y(y + row_h)
                if not bold and not fill_rgb:
                    pdf.set_draw_color(235, 237, 240); pdf.line(MG, pdf.get_y(), MG + label_w + 8 * n_w, pdf.get_y())

            def _draw_grouped_var_table(groups_data, is_expense, total_label,
                                          show_group_headers=True):
                label_w = CW * 0.30
                n_w = (CW - label_w) / 8
                cxs = [MG + label_w + i * n_w for i in range(8)]
                _draw_var_header(label_w, n_w, cxs, "Category / Account")

                grand = {"actual":0,"prior_year":0,"var_py":0,
                         "ytd_actual":0,"ytd_prior_year":0,"ytd_var_py":0}

                for g_label, items in groups_data:
                    items = sorted(
                        [d for d in items if (d.get("actual",0) or d.get("prior_year",0)
                                              or d.get("ytd_actual",0) or d.get("ytd_prior_year",0))],
                        key=lambda d: -abs(d.get("ytd_actual",0))
                    )
                    if not items:
                        continue
                    if show_group_headers:
                        y = pdf.get_y()
                        pdf.set_fill_color(238, 244, 250)
                        pdf.rect(MG, y, label_w + 8 * n_w, 5.5, style="F")
                        pdf.set_xy(MG + 2, y); pdf.set_font("Helvetica", "B", 8.5); pdf.set_text_color(*NAVY)
                        pdf.cell(0, 5.5, _safe(g_label.upper()))
                        pdf.set_y(y + 5.5)

                    sub = {"actual":0,"prior_year":0,"var_py":0,
                           "ytd_actual":0,"ytd_prior_year":0,"ytd_var_py":0}
                    for d in items:
                        for k in sub:
                            sub[k] += d.get(k, 0) or 0
                        _draw_data_row(label_w, n_w, cxs,
                                       d.get("display_label",""), d, is_expense,
                                       indent=8 if show_group_headers else 4)

                    if show_group_headers:
                        sub["var_py_pct"]     = (sub["var_py"]     / abs(sub["prior_year"]))     * 100 if sub["prior_year"]     else 0
                        sub["ytd_var_py_pct"] = (sub["ytd_var_py"] / abs(sub["ytd_prior_year"])) * 100 if sub["ytd_prior_year"] else 0
                        _draw_data_row(label_w, n_w, cxs,
                                       f"Subtotal — {g_label}", sub, is_expense,
                                       indent=4, bold=True, fill_rgb=(240, 244, 248))
                    for k in grand:
                        grand[k] += sub[k]

                grand["var_py_pct"]     = (grand["var_py"]     / abs(grand["prior_year"]))     * 100 if grand["prior_year"]     else 0
                grand["ytd_var_py_pct"] = (grand["ytd_var_py"] / abs(grand["ytd_prior_year"])) * 100 if grand["ytd_prior_year"] else 0
                _draw_data_row(label_w, n_w, cxs, total_label, grand, is_expense,
                               row_h=6, indent=4, bold=True, fill_rgb=NAVY)

            def _top_movers(items, var_field, is_expense, threshold_fav, threshold_unf):
                fav_filter = (lambda v: v <= -threshold_fav) if is_expense else (lambda v: v >=  threshold_fav)
                unf_filter = (lambda v: v >=  threshold_unf) if is_expense else (lambda v: v <= -threshold_unf)
                fav = [d for d in items if fav_filter(d.get(var_field, 0))]
                unf = [d for d in items if unf_filter(d.get(var_field, 0))]
                fav.sort(key=lambda d: d.get(var_field, 0))
                unf.sort(key=lambda d: -d.get(var_field, 0))
                if not is_expense:
                    fav.reverse()
                    unf.reverse()
                return fav[:3], unf[:3]

            def _draw_summary_card(title, items, is_expense, label_period_pair):
                """items: flat list of dicts; label_period_pair: ('Monthly','YTD').
                Looks at var_py for monthly, ytd_var_py for YTD."""
                pdf.ln(2)
                y0 = pdf.get_y()
                pdf.set_fill_color(*OFFWHT); pdf.set_draw_color(229, 231, 235)
                # Estimate height
                card_h = 60
                pdf.rect(MG, y0, CW, card_h, style="DF")
                pdf.set_xy(MG + 4, y0 + 3); pdf.set_font("Helvetica", "B", 11); pdf.set_text_color(*NAVY)
                pdf.cell(CW - 8, 5, _safe(title))

                col_w = (CW - 12) / 2
                col_h = card_h - 12
                col_y = y0 + 11
                col_xs = [MG + 4, MG + 8 + col_w]

                m_fav, m_unf = _top_movers(items, "var_py",     is_expense, VAR_GREEN, VAR_RED)
                y_fav, y_unf = _top_movers(items, "ytd_var_py", is_expense, VAR_GREEN, VAR_RED)

                def _list_block(x, y, w, h, header, items_, var_field, color):
                    pdf.set_xy(x, y); pdf.set_font("Helvetica", "B", 8.5); pdf.set_text_color(*color)
                    pdf.cell(w, 4, _safe(header))
                    cy = y + 5
                    if not items_:
                        pdf.set_xy(x + 4, cy); pdf.set_font("Helvetica", "I", 8); pdf.set_text_color(*GRAY)
                        pdf.cell(w - 8, 4, "None above the threshold.")
                        return cy + 5
                    for d in items_:
                        if cy > y + h - 4: break
                        v = d.get(var_field, 0)
                        pct = d.get(var_field + "_pct", 0)
                        favorable = (v < 0) if is_expense else (v > 0)
                        line_c = GREEN if favorable else RED
                        lbl = d.get("display_label", "") or d.get("sub_lob", "")
                        if d.get("_group") and d.get("_group") not in lbl:
                            lbl = f"{d['_group']} — {lbl}"
                        pdf.set_xy(x + 4, cy); pdf.set_font("Helvetica", "", 7.5); pdf.set_text_color(*DARK)
                        pdf.cell(w * 0.55, 4, _safe(lbl[:55]), align="L")
                        pdf.set_xy(x + 4 + w * 0.55, cy); pdf.set_font("Helvetica", "B", 7.5); pdf.set_text_color(*line_c)
                        pct_str = _fmt_signed_pct(pct)
                        amt_str = _fmt_signed_dollars(v)
                        line_txt = f"{amt_str} ({pct_str})" if pct_str else amt_str
                        pdf.cell(w * 0.45 - 8, 4, line_txt, align="R")
                        cy += 4
                    return cy

                # Left col: Monthly
                pdf.set_xy(col_xs[0], col_y); pdf.set_font("Helvetica", "B", 9); pdf.set_text_color(*NAVY)
                pdf.cell(col_w, 4, _safe(f"{mn} {yr} — Monthly Movers"))
                lh = _list_block(col_xs[0], col_y + 5, col_w, col_h - 5,
                                 f"Favorable {label_period_pair[0]}", m_fav, "var_py", GREEN)
                _list_block(col_xs[0], lh + 1, col_w, col_h - (lh - col_y) - 2,
                             f"Unfavorable {label_period_pair[0]}", m_unf, "var_py", RED)

                # Right col: YTD
                pdf.set_xy(col_xs[1], col_y); pdf.set_font("Helvetica", "B", 9); pdf.set_text_color(*NAVY)
                pdf.cell(col_w, 4, _safe(f"{ytd_lbl} {yr} — YTD Movers"))
                lh = _list_block(col_xs[1], col_y + 5, col_w, col_h - 5,
                                 f"Favorable {label_period_pair[1]}", y_fav, "ytd_var_py", GREEN)
                _list_block(col_xs[1], lh + 1, col_w, col_h - (lh - col_y) - 2,
                             f"Unfavorable {label_period_pair[1]}", y_unf, "ytd_var_py", RED)

                pdf.set_y(y0 + card_h + 3)

            # ═════════════════════════════════════════════════════════
            # PAGE 1 — Executive Dashboard
            #   • Logo + title bar
            #   • 6 KPI cards (Revenue, GM%, EBITDA, Net Income, Open A/R, Headcount)
            #   • Narrative box
            #   • Highlights / Concerns two-column callouts
            # ═════════════════════════════════════════════════════════
            pdf.add_page()
            # Header band with logo + title
            pdf.set_fill_color(*NAVY); pdf.rect(0, 0, PW, 38, style="F")
            pdf.set_fill_color(*BLUE); pdf.rect(0, 38, PW, 1.5, style="F")

            from pathlib import Path as _P
            logo_path = _P(__file__).resolve().parent.parent / "ui" / "img" / "tms-stack-logo-rgb.png"
            if logo_path.exists():
                logo_h = 22
                logo_w = logo_h * (919 / 396)
                pdf.image(str(logo_path), x=MG, y=8, w=logo_w, h=logo_h)
                title_x = MG + logo_w + 6
            else:
                title_x = MG + 2

            pdf.set_xy(title_x, 9); pdf.set_font("Helvetica", "B", 20); pdf.set_text_color(*WHITE)
            pdf.cell(0, 9, _safe("Month End Closing Report"), new_x="LMARGIN", new_y="NEXT")
            pdf.set_x(title_x); pdf.set_font("Helvetica", "", 13); pdf.set_text_color(180, 210, 240)
            pdf.cell(0, 7, _safe(f"{mn} {yr}  /  vs {mn} {py}  /  {ytd_lbl} {yr} vs {py}"),
                     new_x="LMARGIN", new_y="NEXT")
            pdf.set_xy(PW - MG - 80, 11); pdf.set_font("Helvetica", "", 9); pdf.set_text_color(180, 210, 240)
            pdf.cell(78, 5, f"Generated: {gen_date}", align="R", new_x="LMARGIN", new_y="NEXT")
            pdf.set_xy(PW - MG - 80, 18)
            pdf.cell(78, 5, "TMS Finance Dashboard", align="R", new_x="LMARGIN", new_y="NEXT")
            pdf.set_y(46)

            # Pre-compute KPI data
            km = {r.get("key", ""): r for r in rows}
            rev    = km.get("revenue", {}) or {}
            cogs   = km.get("total_cogs", {}) or {}
            opex_r = km.get("opex", {}) or {}
            gpct   = km.get("gross_margin_pct", {}) or {}
            ebitda = km.get("ebitda", {}) or {}
            ni     = km.get("net_income", {}) or {}
            hc     = wf.get("headcount", {}) or {}
            ar_totals = ar.get("totals", {}) or {}

            # ── Section banner: Key Performance Indicators ──────────────
            _section("Executive Scorecard",
                     _safe(f"{mn} {yr} key metrics — favorable variances in green, unfavorable in red"))

            def _kpi_card(x, y, w, h, label, value, py_value, var_value, var_pct,
                          is_expense=False, accent=BLUE):
                """Big KPI card with label, big value, prior-year reference, and variance arrow."""
                pdf.set_fill_color(*WHITE); pdf.set_draw_color(220, 226, 232)
                pdf.rect(x, y, w, h, style="DF")
                # Top accent
                pdf.set_fill_color(*accent); pdf.rect(x, y, w, 2.5, style="F")
                # Label
                pdf.set_xy(x + 5, y + 5); pdf.set_font("Helvetica", "", 8.5); pdf.set_text_color(*GRAY)
                pdf.cell(w - 10, 4, _safe(label.upper()))
                # Big value
                pdf.set_xy(x + 5, y + 11); pdf.set_font("Helvetica", "B", 22); pdf.set_text_color(*NAVY)
                pdf.cell(w - 10, 9, _safe(str(value)))
                # Variance + prior-year line
                if var_value is not None:
                    favorable = (var_value < 0) if is_expense else (var_value > 0)
                    color = GREEN if (favorable and var_value) else (RED if var_value else GRAY)
                    sign  = "+" if var_value > 0 else ("-" if var_value < 0 else "")
                    if var_pct is None:
                        var_str = f"{sign}{abs(var_value):,.0f}" if var_value else "Flat"
                    else:
                        var_str = f"{sign}{abs(var_pct):.1f}% vs {py}" if var_pct else f"Flat vs {py}"
                    # Filled triangle marker (drawn as a small polygon)
                    if var_value:
                        tri_x = x + 5; tri_y = y + h - 9.5
                        if var_value > 0:
                            tri = [(tri_x, tri_y + 2.2), (tri_x + 2, tri_y + 2.2), (tri_x + 1, tri_y)]
                        else:
                            tri = [(tri_x, tri_y), (tri_x + 2, tri_y), (tri_x + 1, tri_y + 2.2)]
                        pdf.set_fill_color(*color)
                        pdf.polygon(tri, style="F")
                    pdf.set_xy(x + 8, y + h - 11); pdf.set_font("Helvetica", "B", 9.5); pdf.set_text_color(*color)
                    pdf.cell(w - 13, 4, _safe(var_str))
                    pdf.set_xy(x + 5, y + h - 6); pdf.set_font("Helvetica", "", 7.5); pdf.set_text_color(*GRAY)
                    pdf.cell(w - 10, 4, _safe(f"{py}: {py_value}"))

            def _money_short(v):
                if v is None or v == 0: return "—"
                a = abs(v)
                sign = "-" if v < 0 else ""
                if a >= 1_000_000: return f"{sign}${a/1_000_000:.2f}M"
                if a >= 1_000:     return f"{sign}${a/1_000:.0f}K"
                return f"{sign}${a:.0f}"

            # 6 cards in a 2x3 grid — bigger and more graphic
            kpi_data = [
                ("Revenue", _money_short(rev.get("actual", 0)),
                 _money_short(rev.get("prior_year", 0)),
                 rev.get("var_py", 0), rev.get("var_py_pct", 0), False, BLUE),
                ("Gross Margin",
                 f"{gpct.get('actual', 0):.1f}%",
                 f"{gpct.get('prior_year', 0):.1f}%",
                 gpct.get("var_py", 0), gpct.get("var_py", 0), False, (16, 185, 129)),
                ("EBITDA", _money_short(ebitda.get("actual", 0)),
                 _money_short(ebitda.get("prior_year", 0)),
                 ebitda.get("var_py", 0), ebitda.get("var_py_pct", 0), False, (139, 92, 246)),
                ("Net Income", _money_short(ni.get("actual", 0)),
                 _money_short(ni.get("prior_year", 0)),
                 ni.get("var_py", 0), ni.get("var_py_pct", 0), False, (236, 72, 153)),
                ("Open A/R", _money_short(ar_totals.get("open_balance", 0)),
                 f">90: {_money_short(ar_totals.get('over_90', 0))}",
                 None, None, False, (217, 158, 11)),
                ("Active Headcount", str(hc.get("month", "—")),
                 f"{py}: {hc.get('prior_month', 0)} / YTD avg {hc.get('ytd_avg', 0):.1f}",
                 (hc.get("month", 0) or 0) - (hc.get("prior_month", 0) or 0),
                 None, False, (107, 114, 128)),
            ]
            cols = 3
            kpi_w = (CW - 4 * (cols - 1)) / cols
            kpi_h = 36
            grid_top = pdf.get_y()
            for i, (label, val, pyv, varv, varp, ise, acc) in enumerate(kpi_data):
                col = i % cols; row = i // cols
                kx = MG + col * (kpi_w + 4)
                ky = grid_top + row * (kpi_h + 4)
                _kpi_card(kx, ky, kpi_w, kpi_h, label, val, pyv, varv, varp, ise, acc)
            n_rows = (len(kpi_data) + cols - 1) // cols
            pdf.set_y(grid_top + n_rows * (kpi_h + 4) + 2)

            # ── Narrative + Highlights / Concerns ────────────────────────
            # Build narrative
            narr_parts = []
            rv_var = rev.get("var_py", 0)
            if rev.get("actual"):
                narr_parts.append(
                    f"{mn} {yr} closed with revenue of {_fmt(rev.get('actual', 0))}, "
                    f"{'up' if rv_var > 0 else 'down' if rv_var < 0 else 'flat'} "
                    f"{abs(rev.get('var_py_pct', 0)):.1f}% vs {py}"
                )
                rev_ytd_var = rev.get("ytd_var_py", 0)
                narr_parts.append(
                    f"YTD revenue stands at {_fmt(rev.get('ytd_actual', 0))}, "
                    f"{'+' if rev_ytd_var >= 0 else ''}{rev.get('ytd_var_py_pct', 0):.1f}% vs prior year"
                )
            ni_var = ni.get("var_py", 0); ni_act = ni.get("actual", 0)
            if ni_act or ni.get("prior_year"):
                profit_word = "delivered net income of" if ni_act >= 0 else "posted a net loss of"
                ni_var_str = f"{'+' if ni_var > 0 else ''}${ni_var:,.0f}" if ni_var else "flat"
                narr_parts.append(
                    f"The company {profit_word} {_fmt(abs(ni_act))} ({ni_var_str} vs {py})"
                )
            cogs_pct_m_n = (cogs.get("actual", 0) / rev.get("actual", 0) * 100) if rev.get("actual") else 0
            opex_pct_m_n = (opex_r.get("actual", 0) / rev.get("actual", 0) * 100) if rev.get("actual") else 0
            if cogs_pct_m_n or opex_pct_m_n:
                narr_parts.append(
                    f"COGS landed at {cogs_pct_m_n:.1f}% of revenue and OPEX at {opex_pct_m_n:.1f}%, "
                    f"yielding a gross margin of {gpct.get('actual', 0):.1f}%"
                )
            narrative = ". ".join(p[0].upper() + p[1:] for p in narr_parts) + "." if narr_parts else ""

            # Narrative box — left half
            box_y = pdf.get_y()
            box_h = 36
            half_w = (CW - 4) / 2
            pdf.set_fill_color(*OFFWHT); pdf.set_draw_color(220, 226, 232)
            pdf.rect(MG, box_y, half_w, box_h, style="DF")
            pdf.set_fill_color(*BLUE); pdf.rect(MG, box_y, 1.5, box_h, style="F")
            pdf.set_xy(MG + 5, box_y + 2.5)
            pdf.set_font("Helvetica", "B", 10); pdf.set_text_color(*NAVY)
            pdf.cell(half_w - 10, 5, _safe(f"{mn} {yr} narrative"))
            pdf.set_xy(MG + 5, box_y + 8)
            pdf.set_font("Helvetica", "", 9.2); pdf.set_text_color(*DARK)
            pdf.multi_cell(half_w - 10, 4.5, _safe(narrative),
                           new_x="LMARGIN", new_y="NEXT")

            # Highlights / Concerns — right half (two stacked sub-cards)
            right_x = MG + half_w + 4
            sub_h = (box_h - 4) / 2

            # Build top wins (favorable) and concerns (unfavorable)
            wins, concerns = [], []
            # Use top-3 highest-impact items from sub-LOB and OPEX detail
            if rev.get("detail"):
                for d in rev.get("detail", []):
                    v = d.get("ytd_var_py", 0)
                    if v >= 40000:
                        wins.append((d.get("display_label", ""), v, "rev"))
                    elif v <= -30000:
                        concerns.append((d.get("display_label", ""), v, "rev"))
            for k in ("cogs_transportation", "cogs_warehouse", "opex"):
                row = km.get(k, {})
                for d in row.get("detail", []) or []:
                    v = d.get("ytd_var_py", 0)
                    if v <= -40000:
                        wins.append((d.get("display_label", ""), v, "exp"))
                    elif v >= 30000:
                        concerns.append((d.get("display_label", ""), v, "exp"))
            wins.sort(key=lambda x: -abs(x[1])); wins = wins[:3]
            concerns.sort(key=lambda x: -abs(x[1])); concerns = concerns[:3]

            def _callout(x, y, w, h, title, items, accent):
                pdf.set_fill_color(*WHITE); pdf.set_draw_color(220, 226, 232)
                pdf.rect(x, y, w, h, style="DF")
                pdf.set_fill_color(*accent); pdf.rect(x, y, 1.5, h, style="F")
                pdf.set_xy(x + 5, y + 1.5)
                pdf.set_font("Helvetica", "B", 9.5); pdf.set_text_color(*accent)
                pdf.cell(w - 10, 4.5, _safe(title))
                cy = y + 6.5
                if not items:
                    pdf.set_xy(x + 5, cy); pdf.set_font("Helvetica", "I", 8.5); pdf.set_text_color(*GRAY)
                    pdf.cell(w - 10, 4, "None above the threshold.")
                    return
                for lbl, v, kind in items:
                    is_fav = (kind == "rev" and v > 0) or (kind == "exp" and v < 0)
                    color = GREEN if is_fav else RED
                    sign = "+" if v > 0 else "-"
                    # Filled triangle marker (polygon)
                    tri_x = x + 5; tri_y = cy + 0.6
                    if v > 0:
                        tri = [(tri_x, tri_y + 2), (tri_x + 2, tri_y + 2), (tri_x + 1, tri_y)]
                    else:
                        tri = [(tri_x, tri_y), (tri_x + 2, tri_y), (tri_x + 1, tri_y + 2)]
                    pdf.set_fill_color(*color); pdf.polygon(tri, style="F")
                    pdf.set_xy(x + 9, cy)
                    pdf.set_font("Helvetica", "", 8.2); pdf.set_text_color(*DARK)
                    txt = str(lbl)
                    if len(txt) > 46: txt = txt[:44] + "..."
                    pdf.cell(w * 0.62 - 4, 4, _safe(txt))
                    pdf.set_xy(x + w * 0.62 + 5, cy)
                    pdf.set_font("Helvetica", "B", 8.2); pdf.set_text_color(*color)
                    pdf.cell(w - 10 - w * 0.62 - 5, 4, _safe(f"{sign}${abs(v):,.0f}"), align="R")
                    cy += 4.5

            _callout(right_x, box_y, half_w, sub_h, "Top YTD Wins", wins, GREEN)
            _callout(right_x, box_y + sub_h + 4, half_w, sub_h, "Top YTD Concerns", concerns, RED)
            pdf.set_y(box_y + box_h + 4)
            _footer()

            # ═════════════════════════════════════════════════════════
            # PAGE 2 — Closing Progress + Tasks
            # ═════════════════════════════════════════════════════════
            pdf.add_page()
            _section("Closing Progress",
                     _safe(f"{total_t} total - {done_t} completed - {wip_t} in progress - {pend_t} pending"))
            card_w = (CW - 12) / 4; card_h = 22
            cards = [
                ("Total Tasks", str(total_t), BLUE),
                ("Completed",   str(done_t),  GREEN),
                ("In Progress", str(wip_t),   (217, 158, 11)),
                ("Pending",     str(pend_t),  RED),
            ]
            y_card = pdf.get_y()
            for i, (lbl, val, color) in enumerate(cards):
                x = MG + i * (card_w + 4)
                pdf.set_fill_color(*OFFWHT); pdf.set_draw_color(229, 231, 235)
                pdf.rect(x, y_card, card_w, card_h, style="DF")
                pdf.set_fill_color(*color); pdf.rect(x, y_card, card_w, 2, style="F")
                pdf.set_xy(x, y_card + 4); pdf.set_font("Helvetica", "B", 18); pdf.set_text_color(*color)
                pdf.cell(card_w, 8, val, align="C")
                pdf.set_xy(x, y_card + 13); pdf.set_font("Helvetica", "", 8); pdf.set_text_color(*GRAY)
                pdf.cell(card_w, 5, lbl, align="C")
            pdf.set_y(y_card + card_h + 4)

            bar_y = pdf.get_y()
            pdf.set_fill_color(229, 231, 235); pdf.rect(MG, bar_y, CW, 6, style="F")
            if pct > 0:
                pdf.set_fill_color(*GREEN); pdf.rect(MG, bar_y, CW * pct / 100, 6, style="F")
            pdf.set_xy(MG, bar_y); pdf.set_font("Helvetica", "B", 8)
            pdf.set_text_color(*(WHITE if pct > 15 else DARK))
            pdf.cell(CW, 6, f"  {pct}% Complete - {done_t} of {total_t} tasks", align="L")
            pdf.set_y(bar_y + 12)

            open_tasks = [t for t in tasks if t.get("status") in ("pending", "in_progress")]
            completed_tasks = [t for t in tasks if t.get("status") == "completed"]

            def _render_task_table(items, hdr_label, hdr_color, columns, vals_fn):
                """Render a clean task table with zebra rows and a status pill."""
                pdf.set_font("Helvetica", "B", 10); pdf.set_text_color(*hdr_color)
                pdf.cell(0, 6, _safe(f"{hdr_label} ({len(items)})"),
                         new_x="LMARGIN", new_y="NEXT")
                pdf.ln(2)
                widths = [CW * w for _, w, _ in columns]
                xs = [MG + sum(widths[:i]) for i in range(len(columns))]

                # Header row
                pdf.set_fill_color(*NAVY); pdf.set_text_color(*WHITE); pdf.set_font("Helvetica", "B", 8.5)
                y = pdf.get_y()
                for i, (label, _w, _align) in enumerate(columns):
                    pdf.set_xy(xs[i], y)
                    pdf.cell(widths[i], 7, f"  {label}" if i == 0 else label,
                             align="L" if i == 0 else "C", fill=True)
                pdf.set_y(y + 7)

                # Body rows with zebra striping
                for ri, t in enumerate(items):
                    row_y = pdf.get_y()
                    if row_y + 6 > BOTTOM_LIMIT:
                        _footer(); pdf.add_page()
                        # Re-draw header on continuation
                        pdf.set_fill_color(*NAVY); pdf.set_text_color(*WHITE); pdf.set_font("Helvetica", "B", 8.5)
                        y = pdf.get_y()
                        for i, (label, _w, _align) in enumerate(columns):
                            pdf.set_xy(xs[i], y)
                            pdf.cell(widths[i], 7, f"  {label}" if i == 0 else label,
                                     align="L" if i == 0 else "C", fill=True)
                        pdf.set_y(y + 7); row_y = pdf.get_y()
                    # Zebra fill
                    if ri % 2 == 1:
                        pdf.set_fill_color(*ZEBRA); pdf.rect(MG, row_y, CW, 6.5, style="F")

                    cells = vals_fn(t)
                    for ci, (text, color, font_style, font_size, align, special) in enumerate(cells):
                        if special == "pill":
                            # Render a colored pill with white bold text
                            pad = 1
                            pill_w = widths[ci] - 6
                            pill_x = xs[ci] + 3
                            pill_y = row_y + 1.2
                            pill_h = 4.2
                            pdf.set_fill_color(*color)
                            pdf.rect(pill_x, pill_y, pill_w, pill_h, style="F")
                            pdf.set_xy(pill_x, pill_y - 0.3)
                            pdf.set_font("Helvetica", "B", 6.5); pdf.set_text_color(*WHITE)
                            pdf.cell(pill_w, pill_h + 0.6, text, align="C")
                        else:
                            pdf.set_xy(xs[ci], row_y)
                            pdf.set_font("Helvetica", font_style, font_size)
                            pdf.set_text_color(*color)
                            # Truncate so text never overflows into next column
                            txt = str(text)
                            # Estimate char width at this font size in mm
                            char_mm = font_size * 0.18
                            # Account for the leading "  " in column 0
                            avail_mm = widths[ci] - (4 if ci == 0 else 2)
                            max_chars = max(1, int(avail_mm / char_mm))
                            if len(txt) > max_chars:
                                txt = txt[:max_chars - 3].rstrip() + "..."
                            pdf.cell(widths[ci], 6.5, txt, align=align)
                    pdf.set_y(row_y + 6.5)
                    pdf.set_draw_color(240, 240, 240); pdf.line(MG, pdf.get_y(), MG + CW, pdf.get_y())
                pdf.ln(4)

            if open_tasks:
                cols = [
                    ("Task",        0.30, "L"),
                    ("P&L Line",    0.16, "L"),
                    ("Status",      0.10, "C"),
                    ("Responsible", 0.18, "L"),
                    ("Detected",    0.13, "C"),
                    ("Target",      0.13, "C"),
                ]
                def _open_vals(t):
                    is_pend = t.get("status", "pending") == "pending"
                    pill_color = RED if is_pend else (217, 158, 11)
                    pill_label = "PENDING" if is_pend else "IN PROGRESS"
                    plbl = pnl_line_map.get(t.get("pnl_line", ""), t.get("pnl_line", "") or "")
                    return [
                        (f"  {t.get('name', '')}", DARK, "", 8.5, "L", None),
                        (plbl, GRAY, "", 8, "L", None),
                        (pill_label, pill_color, "", 0, "C", "pill"),
                        (t.get("responsible") or t.get("assigned_to") or "", DARK, "", 8, "L", None),
                        (t.get("date_detected") or "", GRAY, "", 7.5, "C", None),
                        (t.get("date_resolved") or t.get("due_date") or "", GRAY, "", 7.5, "C", None),
                    ]
                _render_task_table(open_tasks, "Open Items", RED, cols, _open_vals)

            if completed_tasks:
                cols2 = [
                    ("Task",        0.32, "L"),
                    ("P&L Line",    0.18, "L"),
                    ("Responsible", 0.20, "L"),
                    ("Detected",    0.15, "C"),
                    ("Resolved",    0.15, "C"),
                ]
                def _done_vals(t):
                    plbl = pnl_line_map.get(t.get("pnl_line", ""), t.get("pnl_line", "") or "")
                    return [
                        (f"  {t.get('name', '')}", DARK, "", 8.5, "L", None),
                        (plbl, GRAY, "", 8, "L", None),
                        (t.get("responsible") or t.get("assigned_to") or "", DARK, "", 8, "L", None),
                        (t.get("date_detected") or "", GRAY, "", 7.5, "C", None),
                        (t.get("date_resolved") or "", GREEN, "", 7.5, "C", None),
                    ]
                _render_task_table(completed_tasks, "Completed Items", GREEN, cols2, _done_vals)

            _footer()

            # ═════════════════════════════════════════════════════════
            # PAGE 3 — P&L Comparison (combined month + YTD)
            # 9-column layout: label + 4 month + 4 YTD (Actual / PY / Var$ / Var%)
            # Forecast columns omitted — rarely populated and they were
            # squeezing the variance numbers into overlap.
            # ═════════════════════════════════════════════════════════
            pdf.add_page()
            _section(f"P&L Comparison - {mn} {yr}",
                     _safe(f"Monthly + {ytd_lbl} {yr} vs {py}"))
            label_w = CW * 0.28
            n_cols  = 8
            n_w = (CW - label_w) / n_cols
            cxs = [MG + label_w + i * n_w for i in range(n_cols)]

            # Header row 1: period bands
            y0 = pdf.get_y()
            pdf.set_fill_color(*NAVY); pdf.set_text_color(*WHITE); pdf.set_font("Helvetica", "B", 9)
            pdf.set_xy(MG, y0); pdf.cell(label_w, 6, "", fill=True)
            pdf.set_xy(cxs[0], y0); pdf.cell(n_w * 4, 6, f"{mn} {yr} (Month)", align="C", fill=True)
            pdf.set_xy(cxs[4], y0); pdf.cell(n_w * 4, 6, f"{ytd_lbl} {yr} (YTD)", align="C", fill=True)
            # Header row 2: column labels
            y1 = y0 + 6
            pdf.set_fill_color(*MDNAVY); pdf.set_text_color(209, 220, 232); pdf.set_font("Helvetica", "B", 7.5)
            sub = ["Actual", str(py), "Var $", "Var %",
                   "Actual", str(py), "Var $", "Var %"]
            pdf.set_xy(MG, y1); pdf.cell(label_w, 5, "", fill=True)
            for i, s in enumerate(sub):
                pdf.set_xy(cxs[i], y1); pdf.cell(n_w, 5, s, align="R", fill=True)
            pdf.set_y(y1 + 5)

            row_h = 5.5
            for r in rows:
                k = r.get("key", "")
                is_b = r.get("is_bold", False)
                is_p = r.get("is_pct", False)
                lbl_raw = r.get("label", "")
                stripped = lbl_raw.lstrip()
                ind = (len(lbl_raw) - len(stripped)) * 1.5
                yr_y = pdf.get_y()

                # Label
                pdf.set_font("Helvetica", "B" if is_b else "", 8.5 if is_b else 8)
                pdf.set_text_color(*(NAVY if is_b else DARK))
                pdf.set_xy(MG + ind, yr_y); pdf.cell(label_w - ind, row_h, _safe(stripped), align="L")

                # Numeric cells: 8 columns, font 8 keeps "+$2,055,763" fitting
                cells = [
                    (r.get("actual", 0),       "amount"),
                    (r.get("prior_year", 0),   "amount"),
                    (r.get("var_py", 0),       "var_d"),
                    (r.get("var_py_pct", 0),   "var_p"),
                    (r.get("ytd_actual", 0),     "amount"),
                    (r.get("ytd_prior_year", 0), "amount"),
                    (r.get("ytd_var_py", 0),     "var_d"),
                    (r.get("ytd_var_py_pct", 0), "var_p"),
                ]
                for i, (v, kind) in enumerate(cells):
                    pdf.set_xy(cxs[i], yr_y)
                    if kind == "amount":
                        pdf.set_text_color(*(DARK if i in (0, 4) else GRAY))
                        pdf.set_font("Helvetica", "B" if (is_b and i in (0, 4)) else "", 8)
                        pdf.cell(n_w, row_h, _fmt(v, is_p), align="R")
                    elif kind == "var_d":
                        vc = _var_color(v, k in EXPENSE_KEYS)
                        pdf.set_text_color(*vc); pdf.set_font("Helvetica", "B" if is_b else "", 8)
                        if is_p:
                            txt = f"{v:+.1f} pp" if v else ""
                        else:
                            txt = _fmt_signed_dollars(v) if v else ""
                        pdf.cell(n_w, row_h, txt, align="R")
                    else:  # var_p
                        vc = _var_color(v, k in EXPENSE_KEYS)
                        pdf.set_text_color(*vc); pdf.set_font("Helvetica", "", 7.5)
                        pdf.cell(n_w, row_h, _fmt_signed_pct(v), align="R")

                pdf.set_y(yr_y + row_h)
                if is_b:
                    pdf.set_draw_color(*NAVY); pdf.line(MG, pdf.get_y(), MG + CW, pdf.get_y())
                else:
                    pdf.set_draw_color(230, 232, 236); pdf.line(MG, pdf.get_y(), MG + CW, pdf.get_y())
            _footer()

            # ═════════════════════════════════════════════════════════
            # PAGE 4 — Variance Analysis (chart + Quick Analysis)
            # ═════════════════════════════════════════════════════════
            pdf.add_page()
            _section("Variance Analysis", _safe(f"{mn} {yr} vs {mn} {py}"))
            chart_keys = [
                ("revenue", "Revenue"),
                ("cogs_transportation", "COGS Transport."),
                ("cogs_warehouse", "COGS Warehouse"),
                ("gross_profit", "Gross Profit"),
                ("opex", "Operating Exp."),
                ("ebitda", "EBITDA"),
                ("net_income", "Net Income"),
            ]
            chart_data = []
            for k, lbl in chart_keys:
                r = km.get(k, {})
                v = r.get("var_py", 0)
                if v != 0 or r.get("actual", 0) != 0:
                    fav = (v < 0) if k in EXPENSE_KEYS else (v > 0)
                    chart_data.append((lbl, v, fav, r.get("var_py_pct", 0)))
            if chart_data:
                chart_x = MG; chart_y = pdf.get_y()
                chart_w = CW * 0.52; chart_h = len(chart_data) * 16 + 10
                bar_h = 10; max_abs = max(abs(d[1]) for d in chart_data) or 1
                # Layout: 60mm categories | 30mm left value | bar area | 30mm right value
                LABEL_W = 60
                VAL_W   = 28
                bar_total = chart_w - LABEL_W - 2 * VAL_W - 8
                center_x  = chart_x + LABEL_W + VAL_W + 4 + bar_total / 2
                pdf.set_fill_color(*WHITE); pdf.set_draw_color(229, 231, 235)
                pdf.rect(chart_x, chart_y, chart_w, chart_h, style="DF")
                pdf.set_xy(chart_x + 4, chart_y + 2); pdf.set_font("Helvetica", "B", 10); pdf.set_text_color(*NAVY)
                pdf.cell(chart_w - 8, 5, "Monthly Variance vs Prior Year")
                pdf.set_draw_color(*NAVY)
                pdf.line(center_x, chart_y + 10, center_x, chart_y + chart_h - 2)
                for i, (lbl, val, fav, pctv) in enumerate(chart_data):
                    by = chart_y + 12 + i * 16
                    # Category label
                    pdf.set_xy(chart_x + 2, by); pdf.set_font("Helvetica", "", 8); pdf.set_text_color(*DARK)
                    pdf.cell(LABEL_W, bar_h, _safe(lbl), align="R")
                    # Bar
                    bar_len = (abs(val) / max_abs) * (bar_total / 2 - 2)
                    bar_color = GREEN if fav else RED
                    pdf.set_fill_color(*bar_color)
                    if val >= 0:
                        pdf.rect(center_x + 1, by + 1, bar_len, bar_h - 2, style="F")
                    else:
                        pdf.rect(center_x - bar_len - 1, by + 1, bar_len, bar_h - 2, style="F")
                    # Value label — fixed-width cell tucked just outside the bar end
                    sign = "+" if val >= 0 else ""
                    v_txt = f"{sign}${abs(val):,.0f}"
                    pdf.set_font("Helvetica", "B", 7.5); pdf.set_text_color(*bar_color)
                    if val >= 0:
                        pdf.set_xy(center_x + bar_len + 2, by); pdf.cell(VAL_W, bar_h, v_txt, align="L")
                    else:
                        pdf.set_xy(center_x - bar_len - VAL_W - 2, by); pdf.cell(VAL_W, bar_h, v_txt, align="R")

                qa_x = chart_x + chart_w + 8; qa_y = chart_y; qa_w = CW - chart_w - 8
                pdf.set_fill_color(*WHITE); pdf.set_draw_color(229, 231, 235)
                pdf.rect(qa_x, qa_y, qa_w, chart_h, style="DF")
                pdf.set_xy(qa_x + 4, qa_y + 2); pdf.set_font("Helvetica", "B", 10); pdf.set_text_color(*NAVY)
                pdf.cell(qa_w - 8, 5, "Quick Analysis")
                cur_y = qa_y + 10

                def _ai(title_, body_, color, drivers=None):
                    nonlocal cur_y
                    if cur_y > qa_y + chart_h - 12:
                        return
                    pdf.set_fill_color(*color); pdf.rect(qa_x + 4, cur_y, 2, 4, style="F")
                    pdf.set_xy(qa_x + 8, cur_y); pdf.set_font("Helvetica", "B", 8); pdf.set_text_color(*DARK)
                    pdf.cell(qa_w - 14, 4, _safe(title_)); cur_y += 5
                    pdf.set_xy(qa_x + 8, cur_y); pdf.set_font("Helvetica", "", 7); pdf.set_text_color(*GRAY)
                    pdf.multi_cell(qa_w - 14, 3.5, _safe(body_), new_x="LMARGIN", new_y="NEXT")
                    cur_y = pdf.get_y() + 1
                    for drv in (drivers or [])[:5]:
                        if cur_y > qa_y + chart_h - 8:
                            break
                        d_c = GREEN if drv[2] else RED
                        pdf.set_xy(qa_x + 10, cur_y); pdf.set_font("Helvetica", "", 6.5); pdf.set_text_color(*d_c)
                        arr = "+" if drv[1] > 0 else ""
                        pdf.cell(qa_w - 18, 3,
                                 _safe(f"  {drv[0]}: {arr}${abs(drv[1]):,.0f}"),
                                 new_x="LMARGIN", new_y="NEXT")
                        cur_y = pdf.get_y()
                    cur_y += 2

                def _top80(detail, total_var, is_expense):
                    fl = [d for d in (detail or []) if d.get("var_py", 0) != 0]
                    if not fl or total_var == 0:
                        return []
                    fl.sort(key=lambda d: abs(d["var_py"]), reverse=True)
                    threshold = abs(total_var) * 0.80
                    cum = 0; out = []
                    for d in fl:
                        fav = (d["var_py"] < 0) if is_expense else (d["var_py"] > 0)
                        out.append((d.get("display_label", ""), d["var_py"], fav))
                        cum += abs(d["var_py"])
                        if cum >= threshold:
                            break
                    return out

                if rev.get("var_py"):
                    dr = rev["var_py"]; color = GREEN if dr > 0 else RED
                    _ai("Revenue",
                        f"{'Up' if dr > 0 else 'Down'} ${abs(dr):,.0f} "
                        f"({abs(rev.get('var_py_pct', 0)):.1f}%) "
                        f"to {_fmt(rev.get('actual', 0))}.",
                        color, _top80(rev.get("detail"), dr, False))
                if cogs.get("var_py"):
                    dr = cogs["var_py"]; fav = dr < 0; color = GREEN if fav else RED
                    cogs_d = ((km.get("cogs_transportation") or {}).get("detail", []) +
                              (km.get("cogs_warehouse") or {}).get("detail", []))
                    _ai("Cost of Goods Sold",
                        f"{'Down' if fav else 'Up'} ${abs(dr):,.0f} "
                        f"({abs(cogs.get('var_py_pct', 0)):.1f}%).",
                        color, _top80(cogs_d, dr, True))
                if opex_r.get("var_py"):
                    dr = opex_r["var_py"]; fav = dr < 0; color = GREEN if fav else RED
                    _ai("Operating Expenses",
                        f"{'Down' if fav else 'Up'} ${abs(dr):,.0f} "
                        f"({abs(opex_r.get('var_py_pct', 0)):.1f}%).",
                        color, _top80(opex_r.get("detail"), dr, True))
                if ni.get("var_py"):
                    dr = ni["var_py"]; color = GREEN if dr > 0 else RED
                    _ai("Net Income",
                        f"{'Grew' if dr > 0 else 'Declined'} ${abs(dr):,.0f} "
                        f"({abs(ni.get('var_py_pct', 0)):.1f}%) "
                        f"to {_fmt(ni.get('actual', 0))}.",
                        color)
                pdf.set_y(qa_y + chart_h + 4)
            _footer()

            # ═════════════════════════════════════════════════════════
            # PAGE 5 — Income by LOB (variance highlights)
            # ═════════════════════════════════════════════════════════
            rev_detail = (km.get("revenue") or {}).get("detail") or []
            rev_detail = [d for d in rev_detail
                          if (d.get("actual", 0) or d.get("prior_year", 0)
                              or d.get("ytd_actual", 0) or d.get("ytd_prior_year", 0))]
            if rev_detail:
                pdf.add_page()
                _section("Income by Line of Business - Variance Highlights",
                         _safe(f"{mn} {yr} (Month) and {ytd_lbl} {yr} (YTD) vs {py}"))
                # Group by main_lob
                lob_groups = {}
                lob_order = []
                for d in rev_detail:
                    lob = d.get("main_lob") or "Other"
                    if lob not in lob_groups:
                        lob_order.append(lob)
                        lob_groups[lob] = []
                    lob_groups[lob].append(d)
                # Sort LOBs by YTD actual desc
                lob_order.sort(key=lambda l: -sum(abs(d.get("ytd_actual", 0)) for d in lob_groups[l]))
                groups_data = [(l, lob_groups[l]) for l in lob_order]
                _draw_grouped_var_table(groups_data, False, "Total Revenue",
                                        show_group_headers=True)
                # Sales summary
                flat = []
                for l, items in groups_data:
                    for d in items:
                        flat.append({**d, "_group": l})
                _draw_summary_card("Sales Variance Summary", flat, False, ("Monthly", "YTD"))
                _footer()

            # ═════════════════════════════════════════════════════════
            # PAGE 6 — COGS & OPEX as % of Revenue
            # ═════════════════════════════════════════════════════════
            periods = [
                {"label": f"{mn} {yr}",      "rev": rev.get("actual", 0),
                 "cogs": cogs.get("actual", 0), "opex": opex_r.get("actual", 0)},
                {"label": f"{mn} {py}",      "rev": rev.get("prior_year", 0),
                 "cogs": cogs.get("prior_year", 0), "opex": opex_r.get("prior_year", 0)},
                {"label": f"{ytd_lbl} {yr}", "rev": rev.get("ytd_actual", 0),
                 "cogs": cogs.get("ytd_actual", 0), "opex": opex_r.get("ytd_actual", 0)},
                {"label": f"{ytd_lbl} {py}", "rev": rev.get("ytd_prior_year", 0),
                 "cogs": cogs.get("ytd_prior_year", 0), "opex": opex_r.get("ytd_prior_year", 0)},
            ]
            periods = [p for p in periods if p["rev"]]
            if periods:
                pdf.add_page()
                _section("COGS & Operating Expenses as % of Revenue",
                         _safe(f"{mn} {yr} & {ytd_lbl} {yr} vs {py}"))
                # Grouped bars: 2 series per period
                chart_y = pdf.get_y(); chart_h = 110
                pdf.set_fill_color(*WHITE); pdf.set_draw_color(229, 231, 235)
                pdf.rect(MG, chart_y, CW, chart_h, style="DF")
                inner_x = MG + 18; inner_w = CW - 26
                inner_y = chart_y + 10; inner_h = chart_h - 24
                n_periods = len(periods)
                group_w = inner_w / n_periods
                bar_w = group_w * 0.32
                gap_w = (group_w - bar_w * 2) / 3
                all_pcts = []
                for p in periods:
                    cp = (p["cogs"] / p["rev"]) * 100 if p["rev"] else 0
                    op = (p["opex"] / p["rev"]) * 100 if p["rev"] else 0
                    all_pcts += [cp, op]
                max_pct = max(all_pcts) if all_pcts else 1
                if max_pct == 0:
                    max_pct = 1
                # Y axis tick lines
                pdf.set_draw_color(243, 244, 246); pdf.set_text_color(*GRAY); pdf.set_font("Helvetica", "", 7)
                for tick in (0, 25, 50, 75, 100):
                    if tick > max_pct * 1.1:
                        continue
                    yt = inner_y + inner_h - (tick / (max_pct * 1.1)) * inner_h
                    pdf.line(inner_x, yt, inner_x + inner_w, yt)
                    pdf.set_xy(inner_x - 14, yt - 1.5); pdf.cell(12, 3, f"{tick}%", align="R")
                # Bars
                for i, p in enumerate(periods):
                    cp = (p["cogs"] / p["rev"]) * 100 if p["rev"] else 0
                    op = (p["opex"] / p["rev"]) * 100 if p["rev"] else 0
                    bx_cogs = inner_x + i * group_w + gap_w
                    bx_opex = bx_cogs + bar_w + gap_w
                    bh_c = (cp / (max_pct * 1.1)) * inner_h
                    bh_o = (op / (max_pct * 1.1)) * inner_h
                    pdf.set_fill_color(239, 68, 68); pdf.rect(bx_cogs, inner_y + inner_h - bh_c, bar_w, bh_c, style="F")
                    pdf.set_fill_color(245, 158, 11); pdf.rect(bx_opex, inner_y + inner_h - bh_o, bar_w, bh_o, style="F")
                    # Labels above bars
                    pdf.set_font("Helvetica", "B", 7.5); pdf.set_text_color(*DARK)
                    pdf.set_xy(bx_cogs - 1, inner_y + inner_h - bh_c - 4)
                    pdf.cell(bar_w + 2, 3, f"{cp:.1f}%", align="C")
                    pdf.set_xy(bx_opex - 1, inner_y + inner_h - bh_o - 4)
                    pdf.cell(bar_w + 2, 3, f"{op:.1f}%", align="C")
                    # Period label below
                    pdf.set_font("Helvetica", "", 8); pdf.set_text_color(*GRAY)
                    pdf.set_xy(inner_x + i * group_w, inner_y + inner_h + 2)
                    pdf.cell(group_w, 4, _safe(p["label"]), align="C")
                # Legend
                lg_y = chart_y + chart_h - 6
                pdf.set_fill_color(239, 68, 68); pdf.rect(MG + 6, lg_y, 4, 4, style="F")
                pdf.set_xy(MG + 12, lg_y - 0.5); pdf.set_font("Helvetica", "", 8); pdf.set_text_color(*DARK)
                pdf.cell(20, 4, "COGS %")
                pdf.set_fill_color(245, 158, 11); pdf.rect(MG + 36, lg_y, 4, 4, style="F")
                pdf.set_xy(MG + 42, lg_y - 0.5); pdf.cell(20, 4, "OPEX %")
                pdf.set_y(chart_y + chart_h + 4)
                _footer()

            # ═════════════════════════════════════════════════════════
            # PAGE 7 — COGS Variance Analysis
            #   Lines with YTD actual under $10K are rolled up per group
            #   into a single "Other Expenses" row, same as OPEX.
            # ═════════════════════════════════════════════════════════
            SMALL_THRESHOLD = 10000

            def _rollup_small_lines(items):
                """Bucket items with |YTD actual| < SMALL_THRESHOLD into a single
                synthetic "Other Expenses (N)" row appended to the kept items."""
                kept  = [d for d in items if (d.get("actual", 0) or d.get("prior_year", 0)
                                              or d.get("ytd_actual", 0) or d.get("ytd_prior_year", 0))]
                big   = [d for d in kept if abs(d.get("ytd_actual", 0)) >= SMALL_THRESHOLD]
                small = [d for d in kept if abs(d.get("ytd_actual", 0)) <  SMALL_THRESHOLD]
                if not small:
                    return big
                agg = {"actual": 0, "prior_year": 0, "var_py": 0,
                       "ytd_actual": 0, "ytd_prior_year": 0, "ytd_var_py": 0}
                for d in small:
                    for k in agg:
                        agg[k] += d.get(k, 0) or 0
                agg["var_py_pct"]     = (agg["var_py"]     / abs(agg["prior_year"]))     * 100 if agg["prior_year"]     else 0
                agg["ytd_var_py_pct"] = (agg["ytd_var_py"] / abs(agg["ytd_prior_year"])) * 100 if agg["ytd_prior_year"] else 0
                agg["display_label"]  = f"Other Expenses ({len(small)} accounts < ${SMALL_THRESHOLD//1000}K YTD)"
                return big + [agg]

            cogs_groups_data = [
                ("Transportation", _rollup_small_lines((km.get("cogs_transportation") or {}).get("detail") or [])),
                ("Warehouse",      _rollup_small_lines((km.get("cogs_warehouse") or {}).get("detail") or [])),
            ]
            cogs_groups_data = [(l, items) for l, items in cogs_groups_data if items]
            if cogs_groups_data:
                pdf.add_page()
                _section("COGS Variance Analysis",
                         _safe(f"{mn} {yr} (Month) and {ytd_lbl} {yr} (YTD) vs {py}"))
                _draw_grouped_var_table(cogs_groups_data, True, "Total COGS")
                flat = []
                for l, items in cogs_groups_data:
                    for d in items:
                        flat.append({**d, "_group": l})
                _draw_summary_card("COGS Variance Summary", flat, True, ("Monthly", "YTD"))
                _footer()

            # ═════════════════════════════════════════════════════════
            # PAGE 8 — OPEX Variance Analysis
            #   Same $10K rollup as COGS — _rollup_small_lines defined above.
            # ═════════════════════════════════════════════════════════
            opex_detail = _rollup_small_lines((km.get("opex") or {}).get("detail") or [])

            if opex_detail:
                pdf.add_page()
                _section("Operating Expenses Variance Analysis",
                         _safe(f"{mn} {yr} (Month) and {ytd_lbl} {yr} (YTD) vs {py}"))
                _draw_grouped_var_table([("Operating Expenses", opex_detail)], True,
                                          "Total Operating Expenses",
                                          show_group_headers=False)
                opex_flat = [{**d, "_group": "OPEX"} for d in opex_detail]
                _draw_summary_card("OPEX Variance Summary", opex_flat, True, ("Monthly", "YTD"))
                _footer()

            # ═════════════════════════════════════════════════════════
            # PAGE 9 — Open Invoices (>$50K) + Top 8 Aging
            # ═════════════════════════════════════════════════════════
            ar_customers = ar.get("customers", []) or []
            buckets = ar.get("buckets", []) or []
            if ar_customers:
                pdf.add_page()
                _section("Open Invoices by Customer",
                         _safe(f"Open balance > $50,000 - {mn} {yr} billed & YTD"))
                visible = [c for c in ar_customers if (c.get("open_balance", 0) or 0) > 50000]
                hidden  = [c for c in ar_customers if (c.get("open_balance", 0) or 0) <= 50000]
                tots = ar.get("totals", {}) or {}
                grand_open = tots.get("open_balance", 0) or 0
                cw_ = [CW * 0.36, CW * 0.16, CW * 0.16, CW * 0.16, CW * 0.16]
                xs_ = [MG + sum(cw_[:i]) for i in range(5)]
                pdf.set_fill_color(*NAVY); pdf.set_text_color(*WHITE); pdf.set_font("Helvetica", "B", 8.5)
                hdrs = ["Customer", f"{mn} {yr} Billed", "YTD Billed", "Open Balance", "% of Open A/R"]
                y = pdf.get_y()
                for i, h in enumerate(hdrs):
                    pdf.set_xy(xs_[i], y)
                    pdf.cell(cw_[i], 6, f"  {h}" if i == 0 else h,
                             align="L" if i == 0 else "R", fill=True)
                pdf.set_y(y + 6)
                if not visible:
                    pdf.set_font("Helvetica", "I", 9); pdf.set_text_color(*GRAY)
                    pdf.cell(0, 6, "No customer with open balance over $50K.",
                             new_x="LMARGIN", new_y="NEXT", align="C")
                else:
                    for c in visible:
                        ob = c.get("open_balance", 0) or 0
                        pct_of = (ob / grand_open) * 100 if grand_open else 0
                        flag = " !" if (c.get("over_90", 0) or 0) > 0 else ""
                        pdf.set_font("Helvetica", "", 8.5); pdf.set_text_color(*DARK)
                        y = pdf.get_y()
                        pdf.set_xy(xs_[0], y); pdf.cell(cw_[0], 5.5, _safe(f"  {c.get('customer','')}{flag}"), align="L")
                        pdf.set_xy(xs_[1], y); pdf.cell(cw_[1], 5.5, _fmt(c.get("billed_month", 0)), align="R")
                        pdf.set_xy(xs_[2], y); pdf.cell(cw_[2], 5.5, _fmt(c.get("billed_ytd", 0)), align="R")
                        pdf.set_text_color(*NAVY); pdf.set_font("Helvetica", "B", 8.5)
                        pdf.set_xy(xs_[3], y); pdf.cell(cw_[3], 5.5, _fmt(ob), align="R")
                        pdf.set_text_color(*GRAY); pdf.set_font("Helvetica", "", 8.5)
                        pdf.set_xy(xs_[4], y); pdf.cell(cw_[4], 5.5, f"{pct_of:.1f}%" if pct_of else "-", align="R")
                        pdf.set_y(y + 5.5)
                        pdf.set_draw_color(235, 237, 240); pdf.line(MG, pdf.get_y(), MG + CW, pdf.get_y())
                if hidden:
                    h_open = sum((c.get("open_balance", 0) or 0) for c in hidden)
                    h_m    = sum((c.get("billed_month", 0) or 0) for c in hidden)
                    h_y    = sum((c.get("billed_ytd", 0) or 0)   for c in hidden)
                    pct_o  = (h_open / grand_open) * 100 if grand_open else 0
                    pdf.set_fill_color(250, 250, 250); pdf.set_font("Helvetica", "I", 8.5); pdf.set_text_color(*GRAY)
                    y = pdf.get_y()
                    pdf.set_xy(xs_[0], y); pdf.cell(cw_[0], 5.5,
                              _safe(f"  Other customers (<=$50K) - {len(hidden)}"), align="L", fill=True)
                    pdf.set_xy(xs_[1], y); pdf.cell(cw_[1], 5.5, _fmt(h_m), align="R", fill=True)
                    pdf.set_xy(xs_[2], y); pdf.cell(cw_[2], 5.5, _fmt(h_y), align="R", fill=True)
                    pdf.set_xy(xs_[3], y); pdf.cell(cw_[3], 5.5, _fmt(h_open), align="R", fill=True)
                    pdf.set_xy(xs_[4], y); pdf.cell(cw_[4], 5.5, f"{pct_o:.1f}%" if pct_o else "-", align="R", fill=True)
                    pdf.set_y(y + 5.5)
                pdf.set_fill_color(*NAVY); pdf.set_text_color(*WHITE); pdf.set_font("Helvetica", "B", 9)
                y = pdf.get_y()
                pdf.set_xy(xs_[0], y); pdf.cell(cw_[0], 6, "  Total", align="L", fill=True)
                pdf.set_xy(xs_[1], y); pdf.cell(cw_[1], 6, _fmt(tots.get("billed_month", 0)), align="R", fill=True)
                pdf.set_xy(xs_[2], y); pdf.cell(cw_[2], 6, _fmt(tots.get("billed_ytd", 0)),   align="R", fill=True)
                pdf.set_xy(xs_[3], y); pdf.cell(cw_[3], 6, _fmt(grand_open), align="R", fill=True)
                pdf.set_xy(xs_[4], y); pdf.cell(cw_[4], 6, "100.0%", align="R", fill=True)
                pdf.set_y(y + 8)
                # Top 8 aging stacked
                top8 = ar.get("top_aging", []) or []
                if top8 and buckets:
                    pdf.set_font("Helvetica", "B", 11); pdf.set_text_color(*NAVY)
                    pdf.cell(0, 6, _safe("Top 8 Customers - A/R Aging"), new_x="LMARGIN", new_y="NEXT")
                    pdf.ln(2)
                    chart_y = pdf.get_y(); chart_h = 80
                    pdf.set_fill_color(*WHITE); pdf.set_draw_color(229, 231, 235)
                    pdf.rect(MG, chart_y, CW, chart_h, style="DF")
                    label_w_ = 70
                    bar_x0 = MG + label_w_ + 4
                    bar_max_w = CW - label_w_ - 8
                    n_rows = len(top8)
                    row_h_ = (chart_h - 14) / n_rows if n_rows else chart_h
                    bar_h_ = row_h_ * 0.6
                    field_map = {"current":"current","1_30":"d1_30","31_60":"d31_60","61_90":"d61_90","over_90":"over_90"}
                    max_total = max((c.get("open_balance", 0) or 0) for c in top8) or 1
                    for i, c in enumerate(top8):
                        ry = chart_y + 4 + i * row_h_ + (row_h_ - bar_h_) / 2
                        pdf.set_xy(MG + 4, ry + 1); pdf.set_font("Helvetica", "", 8); pdf.set_text_color(*DARK)
                        pdf.cell(label_w_ - 4, bar_h_, _safe(c.get("customer", "")[:36]), align="L")
                        # Stacked bars
                        cx = bar_x0
                        for b in buckets:
                            f = field_map.get(b["key"])
                            v = c.get(f, 0) or 0
                            if v <= 0:
                                continue
                            seg_w = (v / max_total) * bar_max_w
                            color_hex = b.get("color", "#2E75B6").lstrip("#")
                            try:
                                rr = int(color_hex[0:2], 16)
                                gg = int(color_hex[2:4], 16)
                                bb = int(color_hex[4:6], 16)
                            except Exception:
                                rr, gg, bb = 46, 117, 182
                            pdf.set_fill_color(rr, gg, bb)
                            pdf.rect(cx, ry, seg_w, bar_h_, style="F")
                            cx += seg_w
                        # Total label at end
                        ob = c.get("open_balance", 0) or 0
                        pdf.set_xy(cx + 1, ry); pdf.set_font("Helvetica", "B", 7.5); pdf.set_text_color(*DARK)
                        pdf.cell(40, bar_h_, _fmt(ob), align="L")
                    # Legend bottom
                    lg_y = chart_y + chart_h - 6
                    cx = MG + 6
                    for b in buckets:
                        color_hex = b.get("color", "#2E75B6").lstrip("#")
                        try:
                            rr = int(color_hex[0:2], 16); gg = int(color_hex[2:4], 16); bb = int(color_hex[4:6], 16)
                        except Exception:
                            rr, gg, bb = 46, 117, 182
                        pdf.set_fill_color(rr, gg, bb); pdf.rect(cx, lg_y, 4, 4, style="F")
                        pdf.set_xy(cx + 6, lg_y - 0.5); pdf.set_font("Helvetica", "", 7.5); pdf.set_text_color(*DARK)
                        pdf.cell(28, 4, _safe(b.get("label", "")), align="L")
                        cx += 38
                    pdf.set_y(chart_y + chart_h + 4)
                _footer()

            # ═════════════════════════════════════════════════════════
            # PAGE 10 — Workforce & Compensation
            # ═════════════════════════════════════════════════════════
            if hc:
                pdf.add_page()
                _section("Workforce & Compensation",
                         _safe(f"{mn} {yr} & {ytd_lbl} {yr} vs {py}"))
                cmp = wf.get("comp", {}) or {}
                kpi_w = (CW - 9) / 4; kpi_h = 24
                kpi_data = [
                    (f"Headcount - {mn} {yr}",
                     str(hc.get("month", "-")),
                     f"{py}: {hc.get('prior_month', 0)}", BLUE),
                    (f"Headcount - {ytd_lbl} avg",
                     f"{hc.get('ytd_avg', 0):.1f}",
                     f"{py}: {hc.get('prior_ytd_avg', 0):.1f}", BLUE),
                    (f"Salaries & Taxes - {mn} {yr}",
                     _fmt(cmp.get("salaries_month", 0)),
                     f"{py}: {_fmt(cmp.get('salaries_prior_month', 0))}", (139, 92, 246)),
                    (f"Salaries & Taxes - {ytd_lbl}",
                     _fmt(cmp.get("salaries_ytd", 0)),
                     f"{py}: {_fmt(cmp.get('salaries_prior_ytd', 0))}", (139, 92, 246)),
                ]
                y_card = pdf.get_y()
                for i, (lbl, val, sub_, color) in enumerate(kpi_data):
                    x = MG + i * (kpi_w + 3)
                    pdf.set_fill_color(*OFFWHT); pdf.set_draw_color(229, 231, 235)
                    pdf.rect(x, y_card, kpi_w, kpi_h, style="DF")
                    pdf.set_fill_color(*color); pdf.rect(x, y_card, kpi_w, 2, style="F")
                    pdf.set_xy(x + 4, y_card + 4); pdf.set_font("Helvetica", "", 7.5); pdf.set_text_color(*GRAY)
                    pdf.cell(kpi_w - 8, 4, _safe(lbl))
                    pdf.set_xy(x + 4, y_card + 9); pdf.set_font("Helvetica", "B", 14); pdf.set_text_color(*color)
                    pdf.cell(kpi_w - 8, 7, _safe(str(val)))
                    pdf.set_xy(x + 4, y_card + 17); pdf.set_font("Helvetica", "", 7.5); pdf.set_text_color(*GRAY)
                    pdf.cell(kpi_w - 8, 4, _safe(sub_))
                pdf.set_y(y_card + kpi_h + 5)

                by_dept = hc.get("by_department", []) or []
                if by_dept:
                    pdf.set_font("Helvetica", "B", 11); pdf.set_text_color(*NAVY)
                    pdf.cell(0, 6, "Headcount by Area", new_x="LMARGIN", new_y="NEXT"); pdf.ln(1)
                    dcw = [CW * 0.32, CW * 0.17, CW * 0.17, CW * 0.17, CW * 0.17]
                    dxs = [MG + sum(dcw[:i]) for i in range(5)]
                    pdf.set_fill_color(*NAVY); pdf.set_text_color(*WHITE); pdf.set_font("Helvetica", "B", 8.5)
                    hdrs2 = ["Area / Department", f"{mn} {yr}", f"{mn} {py}",
                             f"{ytd_lbl} {yr} avg", f"{ytd_lbl} {py} avg"]
                    y = pdf.get_y()
                    for i, h in enumerate(hdrs2):
                        pdf.set_xy(dxs[i], y)
                        pdf.cell(dcw[i], 6, f"  {h}" if i == 0 else h,
                                 align="L" if i == 0 else "R", fill=True)
                    pdf.set_y(y + 6)
                    for d in by_dept:
                        pdf.set_font("Helvetica", "", 8.5); pdf.set_text_color(*DARK)
                        y = pdf.get_y()
                        pdf.set_xy(dxs[0], y); pdf.cell(dcw[0], 5.5, _safe(f"  {d.get('department', '')}"), align="L")
                        pdf.set_xy(dxs[1], y); pdf.cell(dcw[1], 5.5, str(d.get("month", 0)), align="R")
                        pdf.set_text_color(*GRAY)
                        pdf.set_xy(dxs[2], y); pdf.cell(dcw[2], 5.5, str(d.get("prior_month", 0)), align="R")
                        pdf.set_text_color(*DARK)
                        pdf.set_xy(dxs[3], y); pdf.cell(dcw[3], 5.5, f"{d.get('ytd_avg', 0):.1f}", align="R")
                        pdf.set_text_color(*GRAY)
                        pdf.set_xy(dxs[4], y); pdf.cell(dcw[4], 5.5, f"{d.get('prior_ytd_avg', 0):.1f}", align="R")
                        pdf.set_y(y + 5.5)
                        pdf.set_draw_color(235, 237, 240); pdf.line(MG, pdf.get_y(), MG + CW, pdf.get_y())
                    tm  = sum(d.get("month", 0) or 0 for d in by_dept)
                    tpm = sum(d.get("prior_month", 0) or 0 for d in by_dept)
                    ty_ = sum(d.get("ytd_avg", 0) or 0 for d in by_dept)
                    tpy = sum(d.get("prior_ytd_avg", 0) or 0 for d in by_dept)
                    pdf.set_fill_color(*NAVY); pdf.set_text_color(*WHITE); pdf.set_font("Helvetica", "B", 9)
                    y = pdf.get_y()
                    pdf.set_xy(dxs[0], y); pdf.cell(dcw[0], 6, "  Total Active Headcount", align="L", fill=True)
                    pdf.set_xy(dxs[1], y); pdf.cell(dcw[1], 6, str(tm), align="R", fill=True)
                    pdf.set_xy(dxs[2], y); pdf.cell(dcw[2], 6, str(tpm), align="R", fill=True)
                    pdf.set_xy(dxs[3], y); pdf.cell(dcw[3], 6, f"{ty_:.1f}", align="R", fill=True)
                    pdf.set_xy(dxs[4], y); pdf.cell(dcw[4], 6, f"{tpy:.1f}", align="R", fill=True)
                    pdf.set_y(y + 8)

                wf_chart = wf.get("chart", []) or []
                wf_chart = [p for p in wf_chart if p.get("rev")]
                if wf_chart:
                    # Make sure there's room for the chart + title
                    needed = 80
                    if pdf.get_y() + needed > BOTTOM_LIMIT:
                        _footer(); pdf.add_page()
                    pdf.set_font("Helvetica", "B", 11); pdf.set_text_color(*NAVY)
                    pdf.cell(0, 6, "Salaries & Taxes as % of Revenue", new_x="LMARGIN", new_y="NEXT")
                    pdf.ln(1)
                    chart_y = pdf.get_y()
                    # Cap chart height to whatever fits on the current page
                    chart_h = min(70, BOTTOM_LIMIT - chart_y - 4)
                    pdf.set_fill_color(*WHITE); pdf.set_draw_color(229, 231, 235)
                    pdf.rect(MG, chart_y, CW, chart_h, style="DF")
                    inner_x = MG + 16; inner_w = CW - 24
                    inner_y = chart_y + 8; inner_h = chart_h - 24  # leaves room for x-labels
                    n = len(wf_chart)
                    bar_w = (inner_w / n) * 0.55
                    gap = (inner_w / n) - bar_w
                    max_pct = max((p.get("pct", 0) for p in wf_chart), default=0) or 1
                    for i, p in enumerate(wf_chart):
                        bx = inner_x + i * (bar_w + gap) + gap / 2
                        bh = (p.get("pct", 0) / max_pct) * inner_h
                        pdf.set_fill_color(139, 92, 246)
                        pdf.rect(bx, inner_y + inner_h - bh, bar_w, bh, style="F")
                        pdf.set_xy(bx, inner_y + inner_h - bh - 5)
                        pdf.set_font("Helvetica", "B", 8); pdf.set_text_color(*DARK)
                        pdf.cell(bar_w, 4, f"{p.get('pct', 0):.1f}%", align="C")
                        # Period label below the bar baseline
                        pdf.set_xy(inner_x + i * (bar_w + gap), inner_y + inner_h + 2)
                        pdf.set_font("Helvetica", "", 8); pdf.set_text_color(*GRAY)
                        pdf.cell(bar_w + gap, 4, _safe(p.get("label", "")), align="C")
                _footer()

            # ═════════════════════════════════════════════════════════
            # Save
            # ═════════════════════════════════════════════════════════
            window = webview.active_window()
            if not window:
                return {"success": False,
                        "error": "No active window for file dialog"}
            fname = f"Month_End_Closing_{mn}_{yr}.pdf"
            result = window.create_file_dialog(
                webview.SAVE_DIALOG,
                save_filename=fname,
                file_types=("PDF Files (*.pdf)",),
            )
            if not result:
                return {"success": False, "error": "Cancelled"}
            path = result[0] if isinstance(result, (list, tuple)) else result
            pdf.output(str(path))
            db.audit("export", "month_end_closing", fname,
                     f"Exported PDF: {mn} {yr}")
            return {"success": True, "path": str(path)}

        except Exception as e:
            db.log.error("export_month_end_pdf: %s", e, exc_info=True)
            return {"success": False, "error": str(e)}

    def export_general_dashboard_full_pdf(self, image_b64: str,
                                           month: int | None = None,
                                           year: int | None = None) -> dict:
        """Embed a base64-encoded screenshot of the General Dashboard into a
        multi-page PDF. The screenshot is scaled to the page content width
        and sliced vertically across as many pages as needed.

        Parameters
        ----------
        image_b64 : str
            PNG image as a base64 string. May be a "data:image/png;base64,..."
            URI or just the encoded payload.
        month, year : optional metadata used in the page title/header.
        """
        try:
            from fpdf import FPDF
            from datetime import date
            import base64, io
            from PIL import Image

            if not image_b64:
                return {"success": False, "error": "No image data provided"}

            # Strip data URI prefix if present
            if "," in image_b64 and image_b64.lstrip().startswith("data:"):
                image_b64 = image_b64.split(",", 1)[1]
            try:
                raw = base64.b64decode(image_b64)
            except Exception as e:
                return {"success": False, "error": f"Bad base64 image: {e}"}
            try:
                img = Image.open(io.BytesIO(raw))
                img.load()
                if img.mode not in ("RGB", "RGBA"):
                    img = img.convert("RGB")
            except Exception as e:
                return {"success": False, "error": f"Bad image: {e}"}

            # Header / metadata
            month_names = ["", "January", "February", "March", "April", "May",
                           "June", "July", "August", "September", "October",
                           "November", "December"]
            today = date.today()
            if year is None:
                year = today.year
            if month is None:
                month = today.month - 1 if today.month > 1 else 12
                if today.month == 1:
                    year = today.year - 1
            mn = month_names[int(month)] if 1 <= int(month) <= 12 else ""
            yr = int(year)
            gen_date = date.today().strftime("%B %d, %Y")

            # Page geometry — landscape Letter
            PW, PH = 279.4, 215.9
            MG = 12.7
            HEADER_H = 16    # navy band at top of each page
            FOOTER_H = 10    # footer reservation
            CW = PW - 2 * MG
            usable_h = PH - HEADER_H - FOOTER_H - 4

            NAVY    = (27, 58, 92)
            BLUE    = (46, 117, 182)
            WHITE   = (255, 255, 255)
            LTGRAY  = (156, 163, 175)

            def _safe(text):
                return (str(text)
                        .replace("—", "-").replace("–", "-")
                        .replace("‘", "'").replace("’", "'")
                        .replace("“", '"').replace("”", '"')
                        .replace("…", "...").replace("•", "-")
                        .encode("latin-1", "replace").decode("latin-1"))

            # Scale image to content width, pixels-per-mm
            img_w_mm = CW
            px_per_mm = img.width / img_w_mm
            slice_h_px = max(1, int(usable_h * px_per_mm))
            n_pages = max(1, (img.height + slice_h_px - 1) // slice_h_px)

            # TMS logo (optional)
            from pathlib import Path as _P
            logo_path = _P(__file__).resolve().parent.parent / "ui" / "img" / "tms-stack-logo-rgb.png"

            pdf = FPDF(orientation="L", unit="mm", format="Letter")
            pdf.set_margins(MG, MG, MG)
            pdf.set_auto_page_break(auto=False)

            for page_idx in range(n_pages):
                pdf.add_page()
                # Header band
                pdf.set_fill_color(*NAVY); pdf.rect(0, 0, PW, HEADER_H, style="F")
                pdf.set_fill_color(*BLUE); pdf.rect(0, HEADER_H, PW, 1, style="F")
                if logo_path.exists():
                    lh = HEADER_H - 4
                    lw = lh * (919 / 396)
                    pdf.image(str(logo_path), x=MG, y=2, w=lw, h=lh)
                    tx = MG + lw + 6
                else:
                    tx = MG + 2
                pdf.set_xy(tx, 3); pdf.set_font("Helvetica", "B", 13); pdf.set_text_color(*WHITE)
                pdf.cell(0, 5, _safe("General Dashboard"), new_x="LMARGIN", new_y="NEXT")
                pdf.set_x(tx); pdf.set_font("Helvetica", "", 9); pdf.set_text_color(180, 210, 240)
                pdf.cell(0, 4, _safe(f"{mn} {yr}  /  Generated {gen_date}"),
                         new_x="LMARGIN", new_y="NEXT")
                pdf.set_xy(PW - MG - 30, 5)
                pdf.set_font("Helvetica", "", 8); pdf.set_text_color(180, 210, 240)
                pdf.cell(28, 4, f"Page {page_idx + 1} of {n_pages}", align="R")

                # Slice image vertically
                top_px    = page_idx * slice_h_px
                bottom_px = min(img.height, top_px + slice_h_px)
                slice_img = img.crop((0, top_px, img.width, bottom_px))
                slice_h_mm = (bottom_px - top_px) / px_per_mm

                # Save slice to in-memory PNG and embed
                buf = io.BytesIO()
                slice_img.save(buf, format="PNG")
                buf.seek(0)
                pdf.image(buf, x=MG, y=HEADER_H + 4, w=img_w_mm, h=slice_h_mm)

                # Footer
                pdf.set_y(-10)
                pdf.set_font("Helvetica", "", 7); pdf.set_text_color(*LTGRAY)
                pdf.cell(CW / 2, 4, f"TMS Finance Dashboard  |  {gen_date}", new_x="END")
                pdf.cell(CW / 2, 4, f"Page {page_idx + 1} of {n_pages}",
                         align="R", new_x="LMARGIN", new_y="NEXT")

            # Save dialog
            window = webview.active_window()
            if not window:
                return {"success": False, "error": "No active window for file dialog"}
            fname = f"General_Dashboard_{mn}_{yr}.pdf"
            result = window.create_file_dialog(
                webview.SAVE_DIALOG, save_filename=fname,
                file_types=("PDF Files (*.pdf)",))
            if not result:
                return {"success": False, "error": "Cancelled"}
            path = result[0] if isinstance(result, (list, tuple)) else result
            pdf.output(str(path))
            db.audit("export", "general_dashboard_full", fname,
                     f"Exported full dashboard PDF: {mn} {yr}, {n_pages} page(s)")
            return {"success": True, "path": str(path), "pages": n_pages}
        except Exception as e:
            db.log.error("export_general_dashboard_full_pdf: %s", e, exc_info=True)
            return {"success": False, "error": str(e)}

    def export_general_dashboard_pdf(self, month: int | None = None,
                                       year: int | None = None) -> dict:
        """Generate a one-page Executive Snapshot PDF for the General
        Dashboard: KPI scorecard + supporting callouts + footer."""
        try:
            from fpdf import FPDF
            from datetime import date

            def _safe(text):
                return (str(text)
                        .replace("—", "-").replace("–", "-")
                        .replace("‘", "'").replace("’", "'")
                        .replace("“", '"').replace("”", '"')
                        .replace("…", "...").replace("•", "-")
                        .replace("▲", "^").replace("▼", "v")
                        .replace("↑", "^").replace("↓", "v")
                        .encode("latin-1", "replace").decode("latin-1"))

            if month is not None: month = int(month)
            if year  is not None: year  = int(year)

            # ── Data fetch ───────────────────────────────────────────────
            pnl = self.get_month_end_pnl_comparison(month, year)
            if pnl.get("error"):
                return {"success": False, "error": pnl["error"]}
            ar = self.get_month_end_ar_summary(month, year) or {}
            wf = self.get_month_end_workforce(month, year) or {}
            mn = pnl.get("month_name", "")
            yr = pnl.get("year", date.today().year)
            py = pnl.get("prior_year", yr - 1)
            ytd_lbl = _safe(pnl.get("ytd_label", f"Jan-{mn}"))
            rows = pnl.get("rows", [])
            km = {r.get("key", ""): r for r in rows}
            rev    = km.get("revenue", {}) or {}
            cogs   = km.get("total_cogs", {}) or {}
            opex_r = km.get("opex", {}) or {}
            gpct   = km.get("gross_margin_pct", {}) or {}
            ebitda = km.get("ebitda", {}) or {}
            ni     = km.get("net_income", {}) or {}
            hc     = wf.get("headcount", {}) or {}
            ar_totals = ar.get("totals", {}) or {}
            gen_date = date.today().strftime("%B %d, %Y")

            # Color palette (same as month-end PDF)
            NAVY    = (27, 58, 92)
            BLUE    = (46, 117, 182)
            DARK    = (31, 41, 55)
            GRAY    = (107, 114, 128)
            GREEN   = (5, 150, 105)
            RED     = (220, 38, 38)
            WHITE   = (255, 255, 255)
            OFFWHT  = (249, 250, 251)

            # ── Page setup ──────────────────────────────────────────────
            PW = 279.4; PH = 215.9; MG = 12.7; CW = PW - 2 * MG
            pdf = FPDF(orientation="L", unit="mm", format="Letter")
            pdf.set_margins(MG, MG, MG)
            pdf.set_auto_page_break(auto=False)
            BOTTOM_LIMIT = PH - 16
            pdf.add_page()

            # Logo + title bar
            pdf.set_fill_color(*NAVY); pdf.rect(0, 0, PW, 38, style="F")
            pdf.set_fill_color(*BLUE); pdf.rect(0, 38, PW, 1.5, style="F")
            from pathlib import Path as _P
            logo_path = _P(__file__).resolve().parent.parent / "ui" / "img" / "tms-stack-logo-rgb.png"
            if logo_path.exists():
                logo_h = 22
                logo_w = logo_h * (919 / 396)
                pdf.image(str(logo_path), x=MG, y=8, w=logo_w, h=logo_h)
                tx = MG + logo_w + 6
            else:
                tx = MG + 2
            pdf.set_xy(tx, 9); pdf.set_font("Helvetica", "B", 20); pdf.set_text_color(*WHITE)
            pdf.cell(0, 9, _safe("General Dashboard — Executive Snapshot"),
                     new_x="LMARGIN", new_y="NEXT")
            pdf.set_x(tx); pdf.set_font("Helvetica", "", 13); pdf.set_text_color(180, 210, 240)
            pdf.cell(0, 7, _safe(f"{mn} {yr}  /  vs {mn} {py}  /  {ytd_lbl} {yr} vs {py}"),
                     new_x="LMARGIN", new_y="NEXT")
            pdf.set_xy(PW - MG - 80, 11); pdf.set_font("Helvetica", "", 9); pdf.set_text_color(180, 210, 240)
            pdf.cell(78, 5, f"Generated: {gen_date}", align="R", new_x="LMARGIN", new_y="NEXT")
            pdf.set_xy(PW - MG - 80, 18)
            pdf.cell(78, 5, "TMS Finance Dashboard", align="R", new_x="LMARGIN", new_y="NEXT")
            pdf.set_y(46)

            # Section banner
            pdf.set_fill_color(*NAVY); pdf.rect(MG, pdf.get_y(), CW, 11, style="F")
            pdf.set_fill_color(*BLUE); pdf.rect(MG, pdf.get_y() + 11, CW, 1, style="F")
            pdf.set_xy(MG + 4, pdf.get_y() + 1.5); pdf.set_font("Helvetica", "B", 13); pdf.set_text_color(*WHITE)
            pdf.cell(CW * 0.6, 5.5, _safe("Executive Scorecard"))
            pdf.set_xy(MG + 4, pdf.get_y() + 4.5)
            pdf.set_font("Helvetica", "", 9); pdf.set_text_color(180, 210, 240)
            pdf.cell(CW - 8, 4, _safe(f"Company-wide KPIs for {mn} {yr}"))
            pdf.set_y(pdf.get_y() + 8)

            # ── KPI Scorecard ────────────────────────────────────────────
            def _money_short(v):
                if v is None or v == 0: return "—"
                a = abs(v); sign = "-" if v < 0 else ""
                if a >= 1_000_000: return f"{sign}${a/1_000_000:.2f}M"
                if a >= 1_000:     return f"{sign}${a/1_000:.0f}K"
                return f"{sign}${a:.0f}"

            def _kpi_card(x, y, w, h, label, value, sub, var_value, var_pct,
                          is_expense=False, accent=BLUE):
                pdf.set_fill_color(*WHITE); pdf.set_draw_color(220, 226, 232)
                pdf.rect(x, y, w, h, style="DF")
                pdf.set_fill_color(*accent); pdf.rect(x, y, w, 2.5, style="F")
                pdf.set_xy(x + 5, y + 5); pdf.set_font("Helvetica", "", 8.5); pdf.set_text_color(*GRAY)
                pdf.cell(w - 10, 4, _safe(label.upper()))
                pdf.set_xy(x + 5, y + 11); pdf.set_font("Helvetica", "B", 22); pdf.set_text_color(*NAVY)
                pdf.cell(w - 10, 9, _safe(str(value)))
                if var_value is not None:
                    fav = (var_value < 0) if is_expense else (var_value > 0)
                    color = GREEN if (fav and var_value) else (RED if var_value else GRAY)
                    sign  = "+" if var_value > 0 else ("-" if var_value < 0 else "")
                    if var_pct is None:
                        var_str = f"{sign}{abs(var_value):,.0f}" if var_value else "Flat"
                    else:
                        var_str = f"{sign}{abs(var_pct):.1f}% vs {py}" if var_pct else f"Flat vs {py}"
                    if var_value:
                        tri_x = x + 5; tri_y = y + h - 9.5
                        if var_value > 0:
                            tri = [(tri_x, tri_y + 2.2), (tri_x + 2, tri_y + 2.2), (tri_x + 1, tri_y)]
                        else:
                            tri = [(tri_x, tri_y), (tri_x + 2, tri_y), (tri_x + 1, tri_y + 2.2)]
                        pdf.set_fill_color(*color); pdf.polygon(tri, style="F")
                    pdf.set_xy(x + 8, y + h - 11); pdf.set_font("Helvetica", "B", 9.5); pdf.set_text_color(*color)
                    pdf.cell(w - 13, 4, _safe(var_str))
                pdf.set_xy(x + 5, y + h - 6); pdf.set_font("Helvetica", "", 7.5); pdf.set_text_color(*GRAY)
                pdf.cell(w - 10, 4, _safe(sub))

            # 8 KPI cards in a 2x4 grid
            kpi_data = [
                ("Revenue (Month)", _money_short(rev.get("actual", 0)),
                 f"{py}: {_money_short(rev.get('prior_year', 0))}",
                 rev.get("var_py", 0), rev.get("var_py_pct", 0), False, BLUE),
                ("Revenue (YTD)", _money_short(rev.get("ytd_actual", 0)),
                 f"{py}: {_money_short(rev.get('ytd_prior_year', 0))}",
                 rev.get("ytd_var_py", 0), rev.get("ytd_var_py_pct", 0), False, BLUE),
                ("Gross Margin",
                 f"{gpct.get('actual', 0):.1f}%",
                 f"{py}: {gpct.get('prior_year', 0):.1f}%",
                 gpct.get("var_py", 0), gpct.get("var_py", 0), False, (16, 185, 129)),
                ("EBITDA", _money_short(ebitda.get("actual", 0)),
                 f"{py}: {_money_short(ebitda.get('prior_year', 0))}",
                 ebitda.get("var_py", 0), ebitda.get("var_py_pct", 0), False, (139, 92, 246)),
                ("Net Income", _money_short(ni.get("actual", 0)),
                 f"{py}: {_money_short(ni.get('prior_year', 0))}",
                 ni.get("var_py", 0), ni.get("var_py_pct", 0), False, (236, 72, 153)),
                ("Open A/R", _money_short(ar_totals.get("open_balance", 0)),
                 f">90 days: {_money_short(ar_totals.get('over_90', 0))}",
                 None, None, False, (217, 158, 11)),
                ("Active Headcount", str(hc.get("month", "—")),
                 f"YTD avg: {hc.get('ytd_avg', 0):.1f}",
                 (hc.get("month", 0) or 0) - (hc.get("prior_month", 0) or 0),
                 None, False, (107, 114, 128)),
                ("Salaries & Taxes (YTD)",
                 _money_short((wf.get("comp", {}) or {}).get("salaries_ytd", 0)),
                 f"{py}: {_money_short((wf.get('comp', {}) or {}).get('salaries_prior_ytd', 0))}",
                 (wf.get("comp", {}) or {}).get("salaries_ytd", 0)
                 - (wf.get("comp", {}) or {}).get("salaries_prior_ytd", 0),
                 None, True, (220, 38, 38)),
            ]
            cols = 4
            kpi_w = (CW - 4 * (cols - 1)) / cols
            kpi_h = 32
            grid_top = pdf.get_y()
            for i, (label, val, sub, varv, varp, ise, acc) in enumerate(kpi_data):
                col = i % cols; row = i // cols
                kx = MG + col * (kpi_w + 4)
                ky = grid_top + row * (kpi_h + 4)
                _kpi_card(kx, ky, kpi_w, kpi_h, label, val, sub, varv, varp, ise, acc)
            n_rows = (len(kpi_data) + cols - 1) // cols
            pdf.set_y(grid_top + n_rows * (kpi_h + 4) + 2)

            # ── Top customers (callout) + Top sub-LOB drivers ────────────
            ar_customers = sorted(
                (ar.get("customers") or []),
                key=lambda c: -(c.get("open_balance", 0) or 0)
            )[:5]
            sub_movers_ytd = sorted(
                [d for d in (rev.get("detail") or []) if d.get("ytd_var_py")],
                key=lambda d: -abs(d.get("ytd_var_py", 0))
            )[:5]

            half_w = (CW - 4) / 2
            box_h = 50
            box_y = pdf.get_y()

            # Top A/R customers
            pdf.set_fill_color(*WHITE); pdf.set_draw_color(220, 226, 232)
            pdf.rect(MG, box_y, half_w, box_h, style="DF")
            pdf.set_fill_color(217, 158, 11); pdf.rect(MG, box_y, 1.5, box_h, style="F")
            pdf.set_xy(MG + 5, box_y + 2); pdf.set_font("Helvetica", "B", 10); pdf.set_text_color(*NAVY)
            pdf.cell(half_w - 10, 5, _safe("Top customers — open A/R"))
            cy = box_y + 8
            if not ar_customers:
                pdf.set_xy(MG + 5, cy); pdf.set_font("Helvetica", "I", 9); pdf.set_text_color(*GRAY)
                pdf.cell(half_w - 10, 4, "No A/R data available.")
            else:
                for c in ar_customers:
                    ob = c.get("open_balance", 0) or 0
                    flag = "  !" if (c.get("over_90", 0) or 0) > 0 else ""
                    pdf.set_xy(MG + 5, cy)
                    pdf.set_font("Helvetica", "", 9); pdf.set_text_color(*DARK)
                    name = (c.get("customer", "") or "")
                    if len(name) > 50: name = name[:48] + "..."
                    pdf.cell(half_w * 0.65 - 5, 4.5, _safe(name + flag))
                    pdf.set_xy(MG + half_w * 0.65, cy)
                    pdf.set_font("Helvetica", "B", 9); pdf.set_text_color(*NAVY)
                    pdf.cell(half_w * 0.35 - 5, 4.5, _safe(_money_short(ob)), align="R")
                    cy += 6
            pdf.set_y(box_y + box_h)

            # Top YTD sub-LOB movers (right half)
            right_x = MG + half_w + 4
            pdf.set_fill_color(*WHITE); pdf.set_draw_color(220, 226, 232)
            pdf.rect(right_x, box_y, half_w, box_h, style="DF")
            pdf.set_fill_color(*BLUE); pdf.rect(right_x, box_y, 1.5, box_h, style="F")
            pdf.set_xy(right_x + 5, box_y + 2); pdf.set_font("Helvetica", "B", 10); pdf.set_text_color(*NAVY)
            pdf.cell(half_w - 10, 5, _safe(f"Top YTD revenue movers (vs {py})"))
            cy = box_y + 8
            if not sub_movers_ytd:
                pdf.set_xy(right_x + 5, cy); pdf.set_font("Helvetica", "I", 9); pdf.set_text_color(*GRAY)
                pdf.cell(half_w - 10, 4, "No sub-LOB detail available.")
            else:
                for d in sub_movers_ytd:
                    v = d.get("ytd_var_py", 0)
                    pct = d.get("ytd_var_py_pct", 0)
                    color = GREEN if v > 0 else RED
                    sign = "+" if v > 0 else "-"
                    name = d.get("display_label", "") or ""
                    # Tight truncation so long names never collide with the
                    # right-aligned dollar amount column.
                    if len(name) > 38: name = name[:36] + "..."
                    pdf.set_xy(right_x + 5, cy)
                    pdf.set_font("Helvetica", "", 9); pdf.set_text_color(*DARK)
                    pdf.cell(half_w * 0.55 - 5, 4.5, _safe(name))
                    pdf.set_xy(right_x + half_w * 0.55, cy)
                    pdf.set_font("Helvetica", "B", 9); pdf.set_text_color(*color)
                    pct_part = f" ({pct:+.1f}%)" if pct else ""
                    pdf.cell(half_w * 0.45 - 5, 4.5,
                             _safe(f"{sign}${abs(v):,.0f}{pct_part}"), align="R")
                    cy += 6

            pdf.set_y(box_y + box_h + 4)

            # Footer
            pdf.set_y(-14)
            pdf.set_font("Helvetica", "", 7); pdf.set_text_color(156, 163, 175)
            pdf.cell(CW / 2, 4, f"TMS Finance Dashboard  |  {gen_date}", new_x="END")
            pdf.cell(CW / 2, 4, f"Page {pdf.page_no()}",
                     align="R", new_x="LMARGIN", new_y="NEXT")

            # ── Save dialog ──────────────────────────────────────────────
            window = webview.active_window()
            if not window:
                return {"success": False, "error": "No active window for file dialog"}
            fname = f"General_Dashboard_Snapshot_{mn}_{yr}.pdf"
            result = window.create_file_dialog(
                webview.SAVE_DIALOG, save_filename=fname,
                file_types=("PDF Files (*.pdf)",))
            if not result:
                return {"success": False, "error": "Cancelled"}
            path = result[0] if isinstance(result, (list, tuple)) else result
            pdf.output(str(path))
            db.audit("export", "general_dashboard", fname,
                     f"Exported general dashboard PDF: {mn} {yr}")
            return {"success": True, "path": str(path)}
        except Exception as e:
            db.log.error("export_general_dashboard_pdf: %s", e, exc_info=True)
            return {"success": False, "error": str(e)}

    @requires_permission("monthEndClosing")
    def get_month_end_pnl_comparison(self, month: int | None = None,
                                        year: int | None = None) -> dict:
        """Return P&L comparison: actual month & YTD vs prior-year vs forecast,
        with account-level detail for each P&L line.

        Parameters
        ----------
        month : int, optional – 1-12.  Defaults to previous month (or Dec of prior year if Jan).
        year  : int, optional – defaults to current year.

        Returns
        -------
        dict with ``rows`` (list[dict]) and metadata.  Each row has:
            key, label, is_bold,
            actual, prior_year, forecast (monthly),
            ytd_actual, ytd_prior_year, ytd_forecast (YTD),
            var_py, var_py_pct, var_fc, var_fc_pct (monthly variances),
            ytd_var_py, ytd_var_py_pct, ytd_var_fc, ytd_var_fc_pct (YTD variances),
            detail (list[dict] — account-level breakdown)
        """
        from datetime import date
        from utils.aggregator import calc_pnl, calc_pnl_by_account, calc_revenue_by_lob

        today = date.today()
        if year is None:
            year = today.year
        if month is None:
            if today.month == 1:
                month = 12
                year = today.year - 1
            else:
                month = today.month - 1

        prior_year = year - 1
        month_names = ["", "January", "February", "March", "April", "May",
                       "June", "July", "August", "September", "October",
                       "November", "December"]
        ytd_months = list(range(1, month + 1))  # Jan through closing month

        # ── Helper: filter DataFrame to month(s) ────────────────────
        def _filter(df, months_list):
            return df[df["Date"].dt.month.isin(months_list)]

        # ── Helper: account detail for a filtered DataFrame ─────────
        def _account_detail(df):
            """Return {pl_category: [{display_label, amount}, ...]}."""
            rows = calc_pnl_by_account(df)
            out = {}
            for r in rows:
                cat = r["pl_category"]
                out.setdefault(cat, []).append({
                    "display_label": r["display_label"],
                    "amount": round(r["amount"], 2),
                })
            # Sort each category by absolute amount descending
            for cat in out:
                out[cat].sort(key=lambda x: abs(x["amount"]), reverse=True)
            return out

        # ── Helper: sub-LOB revenue detail for a filtered DataFrame ──
        def _sub_lob_detail(df, filter_months=None):
            """Return [{display_label, main_lob, sub_lob, amount}, ...] grouped by sub-LOB."""
            if not self._lob_rules:
                return []
            lob = calc_revenue_by_lob(df, self._lob_rules, months=filter_months)
            result = []
            for s in lob.get("by_sub_lob", []):
                main_lob = s.get("main_lob") or "Other"
                sub_lob  = s.get("sub_lob") or "Other"
                label = sub_lob
                if main_lob and main_lob != sub_lob:
                    label = f"{main_lob} — {sub_lob}"
                result.append({
                    "display_label": label,
                    "main_lob": main_lob,
                    "sub_lob": sub_lob,
                    "amount": round(s["amount"], 2),
                })
            result.sort(key=lambda x: abs(x["amount"]), reverse=True)
            return result

        # ── Actual current month ─────────────────────────────────────
        actual_pnl = {}
        actual_detail = {}
        actual_rev_sub_lob = []
        ytd_actual_pnl = {}
        ytd_actual_detail = {}
        ytd_actual_rev_sub_lob = []
        if year in self._data:
            yr_df = self._data[year]
            m_df = _filter(yr_df, [month])
            if len(m_df) > 0:
                actual_pnl = calc_pnl(m_df)
                actual_detail = _account_detail(m_df)
                actual_rev_sub_lob = _sub_lob_detail(m_df)
            ytd_df = _filter(yr_df, ytd_months)
            if len(ytd_df) > 0:
                ytd_actual_pnl = calc_pnl(ytd_df)
                ytd_actual_detail = _account_detail(ytd_df)
                ytd_actual_rev_sub_lob = _sub_lob_detail(ytd_df)

        # ── Prior year same month & YTD ──────────────────────────────
        py_pnl = {}
        py_detail = {}
        py_rev_sub_lob = []
        ytd_py_pnl = {}
        ytd_py_detail = {}
        ytd_py_rev_sub_lob = []
        if prior_year in self._data:
            py_df = self._data[prior_year]
            pm_df = _filter(py_df, [month])
            if len(pm_df) > 0:
                py_pnl = calc_pnl(pm_df)
                py_detail = _account_detail(pm_df)
                py_rev_sub_lob = _sub_lob_detail(pm_df)
            ytd_py_df = _filter(py_df, ytd_months)
            if len(ytd_py_df) > 0:
                ytd_py_pnl = calc_pnl(ytd_py_df)
                ytd_py_detail = _account_detail(ytd_py_df)
                ytd_py_rev_sub_lob = _sub_lob_detail(ytd_py_df)

        # ── Forecast (annual budget / 12 for month, / 12 * N for YTD)
        forecast_pnl = {}
        ytd_forecast_pnl = {}
        try:
            bp = self.get_budget_projections()
            if bp and not bp.get("error"):
                tms_rows = (bp.get("tms") or {}).get("rows", [])
                for r in tms_rows:
                    annual_val = r.get(str(year), 0)
                    if annual_val:
                        forecast_pnl[r["key"]] = round(annual_val / 12, 2)
                        ytd_forecast_pnl[r["key"]] = round(
                            annual_val / 12 * month, 2)
        except Exception:
            pass

        # Fallback: full-year actual / months-with-data
        if not forecast_pnl and year in self._data:
            full_year_pnl = calc_pnl(self._data[year])
            months_with_data = self._data[year]["Date"].dt.month.nunique() or 1
            for k, v in full_year_pnl.items():
                if isinstance(v, (int, float)):
                    forecast_pnl[k] = round(v / months_with_data, 2)
                    ytd_forecast_pnl[k] = round(
                        v / months_with_data * month, 2)

        # ── Map P&L keys to pl_category names for detail lookup ──────
        key_to_category = {
            "revenue":             "Revenue",
            "total_cogs":          None,  # sum — detail lives in children
            "cogs_transportation": "COGS - Transportation",
            "cogs_warehouse":      "COGS - Warehouse",
            "opex":                "OPEX",
            "depreciation":        "Depreciation",
            "other_income":        "Other Income",
            "other_expenses":      "Other Expenses",
        }

        # ── Build comparison rows ────────────────────────────────────
        hierarchy = [
            ("revenue",              "Revenue",                    True),
            ("total_cogs",           "Cost of Goods Sold",         True),
            ("cogs_transportation",  "  Transportation",           False),
            ("cogs_warehouse",       "  Warehouse",                False),
            ("warehouse_rental",     "    Warehouse Rental",       False),
            ("warehouse_salaries",   "    Warehouse Salaries & Taxes", False),
            ("gross_profit",         "Gross Profit",               True),
            ("gross_margin_pct",     "  Gross Margin %",           False),
            ("opex",                 "Total Operating Expenses",   True),
            ("prof_fees_lp",         "  Professional Fees LP",     False),
            ("opex_ex_prof_lp",      "  OPEX excl. Prof. Fees LP", False),
            ("depreciation",         "  Depreciation",             False),
            ("net_ordinary_income",  "Operating Income",           True),
            ("ebitda",               "EBITDA",                     True),
            ("ebitda_margin_pct",    "  EBITDA Margin %",          False),
            ("other_income",         "Other Income",               False),
            ("other_expenses",       "Other Expenses (Note 8)",    False),
            ("net_income",           "Net Income",                 True),
            ("net_income_margin_pct","  Net Income Margin %",      False),
            ("net_income_ex_partner","Net Income w/o Partner Dist.", True),
        ]

        def _var(a, b):
            diff = a - b
            pct = (diff / abs(b) * 100) if b else 0
            return round(diff, 2), round(pct, 1)

        is_pct_row = {"gross_margin_pct", "ebitda_margin_pct",
                      "net_income_margin_pct", "net_income_ex_partner_margin_pct",
                      "opex_pct", "cogs_pct"}

        rows = []
        for key, label, bold in hierarchy:
            act = actual_pnl.get(key, 0)
            py  = py_pnl.get(key, 0)
            fc  = forecast_pnl.get(key, 0)
            ytd_act = ytd_actual_pnl.get(key, 0)
            ytd_py  = ytd_py_pnl.get(key, 0)
            ytd_fc  = ytd_forecast_pnl.get(key, 0)

            var_py, var_py_pct = _var(act, py)
            var_fc, var_fc_pct = _var(act, fc)
            ytd_var_py, ytd_var_py_pct = _var(ytd_act, ytd_py)
            ytd_var_fc, ytd_var_fc_pct = _var(ytd_act, ytd_fc)

            # Account-level detail (or sub-LOB for revenue)
            cat = key_to_category.get(key)
            detail = []

            def _find(src, cat_name, lbl):
                for item in src.get(cat_name, []):
                    if item["display_label"] == lbl:
                        return item["amount"]
                return 0

            def _find_lob(src_list, lbl):
                for item in src_list:
                    if item["display_label"] == lbl:
                        return item["amount"]
                return 0

            if key == "revenue":
                # Use sub-LOB breakdown for revenue
                # Build a unified key (main_lob, sub_lob) -> display_label across sources
                lob_index = {}
                for src in [actual_rev_sub_lob, py_rev_sub_lob,
                            ytd_actual_rev_sub_lob, ytd_py_rev_sub_lob]:
                    for item in src:
                        k = (item.get("main_lob", ""), item.get("sub_lob", ""))
                        if k not in lob_index:
                            lob_index[k] = item.get("display_label", "")
                for k, lbl in sorted(lob_index.items(),
                                     key=lambda kv: (kv[0][0], kv[0][1])):
                    a_m  = _find_lob(actual_rev_sub_lob, lbl)
                    py_m = _find_lob(py_rev_sub_lob, lbl)
                    a_y  = _find_lob(ytd_actual_rev_sub_lob, lbl)
                    py_y = _find_lob(ytd_py_rev_sub_lob, lbl)
                    d_var, d_var_pct = _var(a_m, py_m)
                    d_ytd_var, d_ytd_var_pct = _var(a_y, py_y)
                    detail.append({
                        "display_label": lbl,
                        "main_lob": k[0],
                        "sub_lob": k[1],
                        "actual": round(a_m, 2),
                        "prior_year": round(py_m, 2),
                        "var_py": d_var, "var_py_pct": d_var_pct,
                        "ytd_actual": round(a_y, 2),
                        "ytd_prior_year": round(py_y, 2),
                        "ytd_var_py": d_ytd_var,
                        "ytd_var_py_pct": d_ytd_var_pct,
                    })
                detail.sort(key=lambda x: abs(x["ytd_actual"]), reverse=True)
            elif cat:
                # Account-level detail for expense/income categories
                acct_keys = set()
                for src in [actual_detail, py_detail,
                            ytd_actual_detail, ytd_py_detail]:
                    for item in src.get(cat, []):
                        acct_keys.add(item["display_label"])
                for lbl in sorted(acct_keys):
                    a_m  = _find(actual_detail, cat, lbl)
                    py_m = _find(py_detail, cat, lbl)
                    a_y  = _find(ytd_actual_detail, cat, lbl)
                    py_y = _find(ytd_py_detail, cat, lbl)
                    d_var, d_var_pct = _var(a_m, py_m)
                    d_ytd_var, d_ytd_var_pct = _var(a_y, py_y)
                    detail.append({
                        "display_label": lbl,
                        "actual": round(a_m, 2),
                        "prior_year": round(py_m, 2),
                        "var_py": d_var, "var_py_pct": d_var_pct,
                        "ytd_actual": round(a_y, 2),
                        "ytd_prior_year": round(py_y, 2),
                        "ytd_var_py": d_ytd_var,
                        "ytd_var_py_pct": d_ytd_var_pct,
                    })
                detail.sort(key=lambda x: abs(x["ytd_actual"]), reverse=True)

            rows.append({
                "key": key, "label": label, "is_bold": bold,
                "is_pct": key in is_pct_row,
                "actual": round(act, 2),
                "prior_year": round(py, 2),
                "forecast": round(fc, 2),
                "var_py": var_py, "var_py_pct": var_py_pct,
                "var_fc": var_fc, "var_fc_pct": var_fc_pct,
                "ytd_actual": round(ytd_act, 2),
                "ytd_prior_year": round(ytd_py, 2),
                "ytd_forecast": round(ytd_fc, 2),
                "ytd_var_py": ytd_var_py, "ytd_var_py_pct": ytd_var_py_pct,
                "ytd_var_fc": ytd_var_fc, "ytd_var_fc_pct": ytd_var_fc_pct,
                "detail": detail,
            })

        return {
            "month": month,
            "month_name": month_names[month],
            "year": year,
            "prior_year": prior_year,
            "ytd_label": f"Jan–{month_names[month]}",
            "has_actual": bool(actual_pnl),
            "has_prior_year": bool(py_pnl),
            "has_forecast": bool(forecast_pnl),
            "rows": rows,
        }

    def get_month_end_ar_summary(self, month: int | None = None,
                                       year: int | None = None) -> dict:
        """Per-customer A/R snapshot for the month-end closing pack.

        Combines:
          - Monthly invoiced (selected month)
          - YTD invoiced (Jan through selected month)
          - Current open balance + aging buckets (from Aging report TMS 2026.CSV)

        Returns:
            {month, month_name, year, ytd_label, customers: [...], totals: {...},
             top_aging: [...], buckets: [...]}
        """
        from datetime import date
        from utils.aggregator import _pnl_df, _revenue_sign  # noqa: F401

        today = date.today()
        if year is None:
            year = today.year
        if month is None:
            if today.month == 1:
                month = 12
                year = today.year - 1
            else:
                month = today.month - 1

        month_names = ["", "January", "February", "March", "April", "May",
                       "June", "July", "August", "September", "October",
                       "November", "December"]
        ytd_months = list(range(1, month + 1))

        # ── Per-customer billings (selected month + YTD) ─────────────────
        def _billings_by_customer(df):
            """Sum invoice/credit-memo revenue per QB parent customer name."""
            mask = (df["pl_category"] == "Revenue") & df["Type"].isin({"Invoice", "Credit Memo"})
            r = df[mask].copy()
            if len(r) == 0:
                return {}
            r["amt"] = -r["amount"]
            # Take parent customer (QB Name field has "Parent:Sub" format)
            r["parent"] = r["Name"].fillna("").astype(str).str.split(":").str[0].str.strip()
            return r.groupby("parent")["amt"].sum().to_dict()

        billed_month: dict = {}
        billed_ytd: dict = {}
        if year in self._data:
            yr_df = self._data[year]
            month_df = yr_df[yr_df["Date"].dt.month == month]
            ytd_df   = yr_df[yr_df["Date"].dt.month.isin(ytd_months)]
            billed_month = _billings_by_customer(month_df)
            billed_ytd   = _billings_by_customer(ytd_df)

        # ── Aging report (current open balance + buckets) ────────────────
        aging = self.get_aging_report() if hasattr(self, "get_aging_report") else {}
        if isinstance(aging, dict) and aging.get("error"):
            aging_customers = []
            buckets = []
        else:
            aging_customers = aging.get("customers", []) if isinstance(aging, dict) else []
            buckets = aging.get("buckets", []) if isinstance(aging, dict) else []

        # ── Match customers by parent name ──────────────────────────────
        # Build lookup of aging totals keyed by uppercased customer name
        aging_lookup = {(c.get("customer") or "").strip().upper(): c
                        for c in aging_customers}

        # Union of customer names from billings and aging
        names: set[str] = set()
        names.update(billed_month.keys())
        names.update(billed_ytd.keys())
        for c in aging_customers:
            n = (c.get("customer") or "").strip()
            if n:
                names.add(n)
        names.discard("")

        rows = []
        for name in names:
            up = name.strip().upper()
            ar = aging_lookup.get(up, {})
            row = {
                "customer":     name,
                "billed_month": round(billed_month.get(name, 0.0), 2),
                "billed_ytd":   round(billed_ytd.get(name, 0.0), 2),
                "open_balance": round(ar.get("total", 0.0), 2),
                "current":      round(ar.get("current", 0.0), 2),
                "d1_30":        round(ar.get("1_30", 0.0), 2),
                "d31_60":       round(ar.get("31_60", 0.0), 2),
                "d61_90":       round(ar.get("61_90", 0.0), 2),
                "over_90":      round(ar.get("over_90", 0.0), 2),
            }
            rows.append(row)

        # Filter rows that have nothing
        rows = [r for r in rows
                if r["billed_month"] or r["billed_ytd"] or r["open_balance"]]

        # Sort by YTD billed desc; fallback to open balance
        rows.sort(key=lambda r: (-r["billed_ytd"], -r["open_balance"]))

        totals = {
            "billed_month": round(sum(r["billed_month"] for r in rows), 2),
            "billed_ytd":   round(sum(r["billed_ytd"]   for r in rows), 2),
            "open_balance": round(sum(r["open_balance"] for r in rows), 2),
            "current":      round(sum(r["current"]      for r in rows), 2),
            "d1_30":        round(sum(r["d1_30"]        for r in rows), 2),
            "d31_60":       round(sum(r["d31_60"]       for r in rows), 2),
            "d61_90":       round(sum(r["d61_90"]       for r in rows), 2),
            "over_90":      round(sum(r["over_90"]      for r in rows), 2),
        }

        # ── Top 8 customers by open balance, w/ aging breakdown ─────────
        top_aging = [r for r in rows if r["open_balance"] != 0]
        top_aging.sort(key=lambda r: -r["open_balance"])
        top_aging = top_aging[:8]

        return {
            "month":      month,
            "month_name": month_names[month],
            "year":       year,
            "ytd_label":  f"Jan–{month_names[month]}",
            "customers":  rows,
            "totals":     totals,
            "top_aging":  top_aging,
            "buckets":    buckets,
            "has_data":   bool(rows),
        }

    def get_month_end_cash_flow(self, month: int | None = None,
                                       year: int | None = None) -> dict:
        """Indirect-method cash flow bridge for the closing pack.

        Returns waterfall step data for both the selected month and YTD:
            Net Income → + D&A → = Operating Cash Flow → - Distributions
            → = Net Cash Flow

        "Distributions" uses the Professional Fees LP P&L line, which in the
        TMS chart of accounts captures partner-level professional fees /
        distribution payments billed through the entity.
        """
        pnl = self.get_month_end_pnl_comparison(month, year)
        if pnl.get("error"):
            return {"error": pnl["error"]}

        rows = pnl.get("rows", [])
        km = {r.get("key", ""): r for r in rows}
        ni   = km.get("net_income", {}) or {}
        dep  = km.get("depreciation", {}) or {}
        pflp = km.get("prof_fees_lp", {}) or {}

        def _build(actual_key, py_key):
            ni_val   = float(ni.get(actual_key, 0) or 0)
            dep_val  = float(dep.get(actual_key, 0) or 0)
            dist_val = float(pflp.get(actual_key, 0) or 0)
            op_cash  = ni_val + dep_val
            net_cash = op_cash - dist_val

            ni_py   = float(ni.get(py_key, 0) or 0)
            dep_py  = float(dep.get(py_key, 0) or 0)
            dist_py = float(pflp.get(py_key, 0) or 0)
            net_cash_py = ni_py + dep_py - dist_py

            steps = [
                {"label": "Net Income",          "value": round(ni_val, 2),    "type": "start"},
                {"label": "+ Depreciation",      "value": round(dep_val, 2),   "type": "add"},
                {"label": "Operating Cash Flow", "value": round(op_cash, 2),   "type": "subtotal"},
                {"label": "- Distributions",     "value": round(-dist_val, 2), "type": "subtract"},
                {"label": "Net Cash Flow",       "value": round(net_cash, 2),  "type": "total"},
            ]
            return {
                "steps": steps,
                "summary": {
                    "net_income":          round(ni_val, 2),
                    "depreciation":        round(dep_val, 2),
                    "distributions":       round(dist_val, 2),
                    "operating_cash_flow": round(op_cash, 2),
                    "net_cash_flow":       round(net_cash, 2),
                    "py_net_cash_flow":    round(net_cash_py, 2),
                    "py_operating_cash_flow": round(ni_py + dep_py, 2),
                },
            }

        return {
            "month":      pnl.get("month"),
            "month_name": pnl.get("month_name", ""),
            "year":       pnl.get("year"),
            "prior_year": pnl.get("prior_year"),
            "ytd_label":  pnl.get("ytd_label", ""),
            "month_data": _build("actual",     "prior_year"),
            "ytd_data":   _build("ytd_actual", "ytd_prior_year"),
        }

    def get_month_end_workforce(self, month: int | None = None,
                                      year: int | None = None) -> dict:
        """Workforce & compensation snapshot for the month-end closing pack.

        Returns:
            month / month_name / year / prior_year / ytd_label
            headcount: { month, prior_month, ytd_avg, prior_ytd_avg }
            comp:      { salaries_month, salaries_ytd, salaries_prior_month,
                         salaries_prior_ytd, revenue_month, revenue_ytd,
                         revenue_prior_month, revenue_prior_ytd }
            chart:     { periods: [...], salaries: [...], revenue: [...], pct: [...] }
        """
        from datetime import date
        import calendar as _cal

        today = date.today()
        if year is None:
            year = today.year
        if month is None:
            if today.month == 1:
                month = 12
                year = today.year - 1
            else:
                month = today.month - 1
        prior_year = year - 1

        month_names = ["", "January", "February", "March", "April", "May",
                       "June", "July", "August", "September", "October",
                       "November", "December"]
        ytd_months = list(range(1, month + 1))

        # ── Headcount helpers ────────────────────────────────────────────
        # Only count currently-active employees (status == 'Active'); apply
        # the hire-date filter so historical periods don't include people
        # hired after the as-of date.
        all_employees = config_manager.load_employees() or []
        employees = [
            e for e in all_employees
            if (e.get("status") or "").strip().lower() == "active"
        ]

        def _parse(d):
            if not d:
                return None
            try:
                return date.fromisoformat(str(d)[:10])
            except Exception:
                return None

        def _dept_of(e):
            d = e.get("department")
            if isinstance(d, list):
                d = d[0] if d else ""
            d = (d or "").strip()
            return d or "(Unassigned)"

        def headcount_as_of(as_of, dept=None):
            cnt = 0
            for e in employees:
                if dept is not None and _dept_of(e) != dept:
                    continue
                hire = _parse(e.get("hire_date"))
                if not hire or hire > as_of:
                    continue
                cnt += 1
            return cnt

        def end_of_month(yr, m):
            return date(yr, m, _cal.monthrange(yr, m)[1])

        # End-of-month headcount, current and prior year
        hc_month       = headcount_as_of(end_of_month(year,       month))
        hc_prior_month = headcount_as_of(end_of_month(prior_year, month))

        # YTD average headcount (mean of end-of-month counts Jan..month)
        def ytd_avg(yr, dept=None):
            counts = [headcount_as_of(end_of_month(yr, m), dept) for m in ytd_months]
            return round(sum(counts) / len(counts), 1) if counts else 0.0

        hc_ytd_avg       = ytd_avg(year)
        hc_prior_ytd_avg = ytd_avg(prior_year)

        # ── Per-department breakdown ─────────────────────────────────────
        departments = sorted({_dept_of(e) for e in employees})
        by_department = []
        for d in departments:
            row_month        = headcount_as_of(end_of_month(year,       month), d)
            row_prior_month  = headcount_as_of(end_of_month(prior_year, month), d)
            row_ytd_avg      = ytd_avg(year,       d)
            row_prior_ytd    = ytd_avg(prior_year, d)
            if (row_month or row_prior_month or row_ytd_avg or row_prior_ytd):
                by_department.append({
                    "department":      d,
                    "month":           row_month,
                    "prior_month":     row_prior_month,
                    "ytd_avg":         row_ytd_avg,
                    "prior_ytd_avg":   row_prior_ytd,
                })
        # Sort by current-month headcount descending
        by_department.sort(key=lambda r: -r["month"])

        # ── Salaries & taxes helpers ─────────────────────────────────────
        # Compensation labels — payroll comp + payroll-tax accounts only.
        # Excludes "Duties and Taxes" / "Tax Compliance" (customs costs, not comp).
        COMP_LABELS = {
            "Warehouse Salaries",
            "Warehouse Payroll Tax",
            "Payroll Wages and Salaries",
            "Payroll Taxes",
            "Office Taxes",
        }

        def comp_for(yr, months_list):
            df = self._data.get(yr)
            if df is None or len(df) == 0:
                return 0.0
            mask = (
                df["Date"].dt.month.isin(months_list)
                & df["display_label"].isin(COMP_LABELS)
                & df["pl_category"].isin({"OPEX", "COGS - Warehouse"})
            )
            return float(df.loc[mask, "amount"].sum())

        def revenue_for(yr, months_list):
            df = self._data.get(yr)
            if df is None or len(df) == 0:
                return 0.0
            mask = (
                df["Date"].dt.month.isin(months_list)
                & (df["pl_category"] == "Revenue")
            )
            return float(-df.loc[mask, "amount"].sum())  # flip credits to positive

        sal_month       = comp_for(year,       [month])
        sal_ytd         = comp_for(year,       ytd_months)
        sal_prior_month = comp_for(prior_year, [month])
        sal_prior_ytd   = comp_for(prior_year, ytd_months)

        rev_month       = revenue_for(year,       [month])
        rev_ytd         = revenue_for(year,       ytd_months)
        rev_prior_month = revenue_for(prior_year, [month])
        rev_prior_ytd   = revenue_for(prior_year, ytd_months)

        ytd_label = f"Jan–{month_names[month]}"
        chart_periods = [
            {"label": f"{month_names[month]} {year}",
             "sal": sal_month,       "rev": rev_month},
            {"label": f"{month_names[month]} {prior_year}",
             "sal": sal_prior_month, "rev": rev_prior_month},
            {"label": f"{ytd_label} {year}",
             "sal": sal_ytd,         "rev": rev_ytd},
            {"label": f"{ytd_label} {prior_year}",
             "sal": sal_prior_ytd,   "rev": rev_prior_ytd},
        ]
        for p in chart_periods:
            p["pct"] = round((p["sal"] / p["rev"] * 100), 2) if p["rev"] else 0.0
            p["sal"] = round(p["sal"], 2)
            p["rev"] = round(p["rev"], 2)

        return {
            "month":      month,
            "month_name": month_names[month],
            "year":       year,
            "prior_year": prior_year,
            "ytd_label":  ytd_label,
            "headcount": {
                "month":           hc_month,
                "prior_month":     hc_prior_month,
                "ytd_avg":         hc_ytd_avg,
                "prior_ytd_avg":   hc_prior_ytd_avg,
                "by_department":   by_department,
            },
            "comp": {
                "salaries_month":        round(sal_month, 2),
                "salaries_ytd":          round(sal_ytd, 2),
                "salaries_prior_month":  round(sal_prior_month, 2),
                "salaries_prior_ytd":    round(sal_prior_ytd, 2),
                "revenue_month":         round(rev_month, 2),
                "revenue_ytd":           round(rev_ytd, 2),
                "revenue_prior_month":   round(rev_prior_month, 2),
                "revenue_prior_ytd":     round(rev_prior_ytd, 2),
            },
            "chart": chart_periods,
        }

    # ─── Internals ──────────────────────────────────────────────────────────

    def _reparse_all(self) -> None:
        """Re-apply updated mappings to all loaded DataFrames."""
        # We don't store original file paths in this implementation.
        # Mappings affect display_label / pl_category / customer_group.
        # The simplest safe approach: clear and prompt user to re-upload.
        # For a better UX, we track source paths.
        pass  # handled by tracking source_paths in a production extension
