"""
db.py — SQLite storage layer for TMS Finance.

Replaces all JSON flat-file reads/writes.

  Database : ~/.tms-finance/tms_finance.db
  Backups  : ~/.tms-finance/backups/tms_finance_{ts}.db  (last 10 kept)
  App log  : ~/.tms-finance/logs/app.log  (rotating 5 MB × 5 files)

Tables
------
  employees   (id PK, entity, full_name, status, data JSON)
  contractors (id PK, company_name, data JSON)
  contracts   (id PK, name, data JSON)
  insurance   (id PK, name, data JSON)
  users       (id PK, name, role, data JSON)
  new_hires   (id PK, full_name, data JSON)
  kv_store    (key PK, value JSON)  — config, mappings, settings
  audit_log   (id AUTOINCREMENT, ts, operation, table_name, record_id, detail)
"""
from __future__ import annotations

import json
import logging
import shutil
import sqlite3
import threading
from datetime import datetime, timezone
from logging.handlers import RotatingFileHandler
from pathlib import Path
from typing import Any

# ── Paths ──────────────────────────────────────────────────────────────────────
_BASE      = Path.home() / ".tms-finance"
DB_PATH    = _BASE / "tms_finance.db"
BACKUP_DIR = _BASE / "backups"
LOG_DIR    = _BASE / "logs"
MAX_BACKUPS = 10

# ── Logging ────────────────────────────────────────────────────────────────────
def _setup_logging() -> logging.Logger:
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    logger = logging.getLogger("tms_finance")
    if not logger.handlers:
        logger.setLevel(logging.DEBUG)
        fh = RotatingFileHandler(
            LOG_DIR / "app.log",
            maxBytes=5 * 1024 * 1024,
            backupCount=5,
            encoding="utf-8",
        )
        fh.setFormatter(logging.Formatter(
            "%(asctime)s  %(levelname)-8s  %(name)s  %(message)s",
            datefmt="%Y-%m-%d %H:%M:%S",
        ))
        logger.addHandler(fh)
    return logger

log = _setup_logging()

# ── Schema ─────────────────────────────────────────────────────────────────────
_SCHEMA = """
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS employees (
    id        TEXT PRIMARY KEY,
    entity    TEXT,
    full_name TEXT,
    status    TEXT,
    data      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contractors (
    id           TEXT PRIMARY KEY,
    company_name TEXT,
    data         TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contracts (
    id   TEXT PRIMARY KEY,
    name TEXT,
    data TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS insurance (
    id   TEXT PRIMARY KEY,
    name TEXT,
    data TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
    id   TEXT PRIMARY KEY,
    name TEXT,
    role TEXT,
    data TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS new_hires (
    id        TEXT PRIMARY KEY,
    full_name TEXT,
    data      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS terminations (
    id            TEXT PRIMARY KEY,
    employee_name TEXT,
    status        TEXT,
    last_day      TEXT,
    data          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS kv_store (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    ts         TEXT NOT NULL,
    operation  TEXT NOT NULL,
    table_name TEXT NOT NULL,
    record_id  TEXT,
    detail     TEXT
);

CREATE TABLE IF NOT EXISTS transactions (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    fiscal_year    INTEGER NOT NULL,
    txn_id         TEXT,
    type           TEXT,
    date           TEXT,
    num            TEXT,
    name           TEXT,
    memo           TEXT,
    account        TEXT,
    class          TEXT,
    clr            TEXT,
    amount         REAL,
    pl_category    TEXT,
    display_label  TEXT,
    customer_group TEXT,
    lob            TEXT,
    sub_lob        TEXT
);

CREATE INDEX IF NOT EXISTS idx_txn_year ON transactions(fiscal_year);

CREATE TABLE IF NOT EXISTS minority_report (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    tier        TEXT NOT NULL,
    vendor      TEXT NOT NULL,
    vendor_type TEXT,
    year        INTEGER NOT NULL,
    quarter     TEXT NOT NULL,
    amount      REAL NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_minority_vendor_qtr
    ON minority_report(tier, vendor, year, quarter);

CREATE TABLE IF NOT EXISTS ordenes_compra (
    id                TEXT PRIMARY KEY,
    numero            TEXT NOT NULL,
    fecha_solicitud   TEXT NOT NULL,
    solicitante_nombre TEXT NOT NULL,
    solicitante_email  TEXT DEFAULT '',
    area              TEXT DEFAULT '',
    proveedor_nombre  TEXT DEFAULT '',
    proveedor_rfc     TEXT DEFAULT '',
    proveedor_contacto TEXT DEFAULT '',
    proveedor_telefono TEXT DEFAULT '',
    proveedor_email   TEXT DEFAULT '',
    items_json        TEXT DEFAULT '[]',
    subtotal          REAL NOT NULL DEFAULT 0,
    iva               REAL NOT NULL DEFAULT 0,
    total             REAL NOT NULL DEFAULT 0,
    justificacion     TEXT DEFAULT '',
    prioridad         TEXT DEFAULT 'normal' CHECK(prioridad IN ('normal','urgente')),
    estatus           TEXT DEFAULT 'borrador'
                      CHECK(estatus IN ('borrador','pendiente_gerente','pendiente_director',
                                        'aprobada','rechazada','cancelada','ejecutada')),
    nivel_requerido   TEXT DEFAULT 'auto',
    aprobacion_gerente_nombre TEXT DEFAULT '',
    aprobacion_gerente_fecha  TEXT,
    aprobacion_gerente_notas  TEXT DEFAULT '',
    aprobacion_director_nombre TEXT DEFAULT '',
    aprobacion_director_fecha  TEXT,
    aprobacion_director_notas  TEXT DEFAULT '',
    rechazo_nombre    TEXT DEFAULT '',
    rechazo_fecha     TEXT,
    rechazo_motivo    TEXT DEFAULT '',
    notas             TEXT DEFAULT '',
    pdf_path          TEXT DEFAULT '',
    created_at        TEXT NOT NULL,
    updated_at        TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_oc_estatus ON ordenes_compra(estatus);
CREATE INDEX IF NOT EXISTS idx_oc_numero ON ordenes_compra(numero);

CREATE TABLE IF NOT EXISTS vendors (
    id               TEXT PRIMARY KEY,
    name             TEXT NOT NULL,
    legal_name       TEXT DEFAULT '',
    tax_id           TEXT DEFAULT '',
    tax_classification TEXT DEFAULT '',
    contact_name     TEXT DEFAULT '',
    email            TEXT DEFAULT '',
    phone            TEXT DEFAULT '',
    website          TEXT DEFAULT '',
    address_line1    TEXT DEFAULT '',
    address_line2    TEXT DEFAULT '',
    city             TEXT DEFAULT '',
    state            TEXT DEFAULT '',
    postal_code      TEXT DEFAULT '',
    country          TEXT DEFAULT '',
    bank_name        TEXT DEFAULT '',
    bank_account     TEXT DEFAULT '',
    bank_routing     TEXT DEFAULT '',
    payment_terms    TEXT DEFAULT '',
    currency         TEXT DEFAULT 'USD',
    status           TEXT DEFAULT 'active' CHECK(status IN ('active','inactive')),
    source           TEXT DEFAULT 'manual',
    notes            TEXT DEFAULT '',
    docs_json        TEXT DEFAULT '[]',
    created_at       TEXT NOT NULL,
    updated_at       TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_vendors_name_ci ON vendors(lower(name));
CREATE INDEX IF NOT EXISTS idx_vendors_status ON vendors(status);
"""

# Columns added in later releases. `_migrate()` runs these ALTERs with
# "duplicate column" errors caught so the call is idempotent.
_ADDED_COLUMNS: list[tuple[str, str, str]] = [
    ("ordenes_compra", "applicant_id",   "TEXT DEFAULT ''"),
    ("ordenes_compra", "applicant_type", "TEXT DEFAULT 'employee'"),
    ("ordenes_compra", "approver_name",  "TEXT DEFAULT ''"),
    ("ordenes_compra", "approver_email", "TEXT DEFAULT ''"),
    ("ordenes_compra", "vendor_id",      "TEXT DEFAULT ''"),
]


def _migrate(c: sqlite3.Connection) -> None:
    """Apply idempotent column additions. Safe to run on every startup."""
    for table, col, coltype in _ADDED_COLUMNS:
        try:
            c.execute(f"ALTER TABLE {table} ADD COLUMN {col} {coltype}")
        except sqlite3.OperationalError as exc:
            if "duplicate column" not in str(exc).lower():
                log.warning("Migration ALTER TABLE %s ADD %s failed: %s", table, col, exc)
    c.commit()

# ── Connection management ──────────────────────────────────────────────────────
_local      = threading.local()
_write_lock = threading.Lock()
_initialized = False


def _conn() -> sqlite3.Connection:
    """Return a per-thread SQLite connection, initialising the schema on first use."""
    global _initialized
    c = getattr(_local, "conn", None)
    if c is None:
        _BASE.mkdir(parents=True, exist_ok=True)
        c = sqlite3.connect(str(DB_PATH), check_same_thread=False)
        c.row_factory = sqlite3.Row
        _local.conn = c
    if not _initialized:
        c.executescript(_SCHEMA)
        c.commit()
        _migrate(c)
        _initialized = True
    return c


def init_db() -> None:
    """Create all tables if not present. Safe to call multiple times."""
    _conn()
    log.info("Database ready at %s", DB_PATH)


# ── Backup ─────────────────────────────────────────────────────────────────────
def backup() -> Path:
    """Copy the live DB to backups dir using SQLite's online backup API.
    Keeps the last MAX_BACKUPS files. Returns the path of the new backup."""
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    ts   = datetime.now().strftime("%Y%m%d_%H%M%S")
    dest = BACKUP_DIR / f"tms_finance_{ts}.db"
    src  = _conn()
    dst  = sqlite3.connect(str(dest))
    try:
        src.backup(dst)
    finally:
        dst.close()
    # Prune oldest backups beyond MAX_BACKUPS
    all_backups = sorted(BACKUP_DIR.glob("tms_finance_*.db"))
    for old in all_backups[:-MAX_BACKUPS]:
        old.unlink(missing_ok=True)
    log.info("Backup created: %s", dest.name)
    return dest


# ── Audit log ─────────────────────────────────────────────────────────────────
def audit(operation: str, table: str, record_id: str = "*", detail: str = "") -> None:
    """Append one row to audit_log. Failures are logged but never raised."""
    ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    try:
        c = _conn()
        c.execute(
            "INSERT INTO audit_log (ts, operation, table_name, record_id, detail)"
            " VALUES (?,?,?,?,?)",
            (ts, operation, table, record_id, detail),
        )
        c.commit()
    except Exception as exc:
        log.warning("audit_log write failed: %s", exc)


# ── Extra columns extracted from record dicts ──────────────────────────────────
def _extra_cols(table: str, rec: dict) -> dict[str, Any]:
    if table == "employees":
        return {
            "entity":    rec.get("entity", ""),
            "full_name": rec.get("full_name", ""),
            "status":    rec.get("status", ""),
        }
    if table == "contractors":
        return {"company_name": rec.get("company", "")}
    if table == "contracts":
        return {"name": rec.get("name", "")}
    if table == "insurance":
        return {"name": rec.get("name", "")}
    if table == "users":
        return {"name": rec.get("name", ""), "role": rec.get("role", "")}
    if table == "new_hires":
        return {"full_name": rec.get("full_name", "")}
    if table == "terminations":
        return {
            "employee_name": rec.get("employee_name", ""),
            "status":        rec.get("status", "active"),
            "last_day":      rec.get("last_day", ""),
        }
    return {}


# ── Collection operations ──────────────────────────────────────────────────────
# ── Generic SQL helpers (for normalized tables like ordenes_compra) ────────────

def query(sql: str, params: tuple = ()) -> list[dict]:
    """Run a SELECT and return rows as dicts."""
    rows = _conn().execute(sql, params).fetchall()
    return [dict(r) for r in rows]


def get_by_id(table: str, record_id: str) -> dict | None:
    """Get a single row from a normalized table by primary key."""
    row = _conn().execute(
        f'SELECT * FROM "{table}" WHERE id=?', (record_id,)
    ).fetchone()
    return dict(row) if row else None


def insert_raw(table: str, data: dict) -> str:
    """Insert a row into a normalized table (not JSON-blob pattern)."""
    cols = ", ".join(f'"{k}"' for k in data.keys())
    ph = ", ".join(["?"] * len(data))
    with _write_lock:
        c = _conn()
        c.execute(f'INSERT INTO "{table}" ({cols}) VALUES ({ph})', list(data.values()))
        c.commit()
    log.debug("insert_raw %s id=%s", table, data.get("id", "?"))
    return data.get("id", "")


def update_raw(table: str, record_id: str, data: dict) -> None:
    """Update specific columns in a normalized table."""
    sets = ", ".join(f'"{k}"=?' for k in data.keys())
    with _write_lock:
        c = _conn()
        c.execute(f'UPDATE "{table}" SET {sets} WHERE id=?', list(data.values()) + [record_id])
        c.commit()
    log.debug("update_raw %s id=%s", table, record_id)


# ── JSON-blob CRUD (employees, contracts, etc.) ──────────────────────────────

def get_all(table: str) -> list[dict]:
    """Return all records in insertion order."""
    rows = _conn().execute(
        f"SELECT data FROM {table} ORDER BY rowid"  # noqa: S608
    ).fetchall()
    return [json.loads(r["data"]) for r in rows]


def get_one(table: str, id_: str) -> dict | None:
    """Return a single record by primary key, or None."""
    row = _conn().execute(
        f"SELECT data FROM {table} WHERE id=?", (id_,)  # noqa: S608
    ).fetchone()
    return json.loads(row["data"]) if row else None


def upsert(table: str, id_: str, record: dict) -> None:
    """Insert or replace a single record."""
    extra     = _extra_cols(table, record)
    col_names = ["id", "data"] + list(extra.keys())
    values    = [id_, json.dumps(record, ensure_ascii=False)] + list(extra.values())
    ph        = ", ".join("?" * len(col_names))
    sql       = f"INSERT OR REPLACE INTO {table} ({', '.join(col_names)}) VALUES ({ph})"  # noqa: S608
    try:
        with _write_lock:
            c = _conn()
            c.execute(sql, values)
            c.commit()
        audit("upsert", table, id_)
        log.debug("upsert %s id=%s", table, id_)
    except Exception as exc:
        log.error("upsert failed [%s id=%s]: %s", table, id_, exc, exc_info=True)
        raise


def delete(table: str, id_: str) -> None:
    """Delete a single record by primary key."""
    try:
        with _write_lock:
            c = _conn()
            c.execute(f"DELETE FROM {table} WHERE id=?", (id_,))  # noqa: S608
            c.commit()
        audit("delete", table, id_)
        log.info("delete %s id=%s", table, id_)
    except Exception as exc:
        log.error("delete failed [%s id=%s]: %s", table, id_, exc, exc_info=True)
        raise


def replace_all(table: str, records: list[dict]) -> None:
    """Atomically replace every row in a collection table (DELETE + INSERT all)."""
    rows = []
    for rec in records:
        extra     = _extra_cols(table, rec)
        col_names = ["id", "data"] + list(extra.keys())
        values    = [rec["id"], json.dumps(rec, ensure_ascii=False)] + list(extra.values())
        ph        = ", ".join("?" * len(col_names))
        sql       = f"INSERT INTO {table} ({', '.join(col_names)}) VALUES ({ph})"  # noqa: S608
        rows.append((sql, values))
    try:
        with _write_lock:
            c = _conn()
            c.execute(f"DELETE FROM {table}")  # noqa: S608
            for sql, values in rows:
                c.execute(sql, values)
            c.commit()
        audit("replace_all", table, "*", f"count={len(records)}")
        log.debug("replace_all %s count=%d", table, len(records))
    except Exception as exc:
        log.error("replace_all failed [%s]: %s", table, exc, exc_info=True)
        raise


# ── Key-value store ────────────────────────────────────────────────────────────
def get_kv(key: str, default=None):
    """Return a deserialized value from kv_store, or *default* if absent."""
    row = _conn().execute(
        "SELECT value FROM kv_store WHERE key=?", (key,)
    ).fetchone()
    if row is None:
        return default
    return json.loads(row["value"])


def set_kv(key: str, value) -> None:
    """Persist any JSON-serializable value to kv_store."""
    serialized = json.dumps(value, ensure_ascii=False)
    try:
        with _write_lock:
            c = _conn()
            c.execute(
                "INSERT OR REPLACE INTO kv_store (key, value) VALUES (?,?)",
                (key, serialized),
            )
            c.commit()
        audit("set_kv", "kv_store", key)
        log.debug("set_kv key=%s", key)
    except Exception as exc:
        log.error("set_kv failed [key=%s]: %s", key, exc, exc_info=True)
        raise


# ── One-time JSON → SQLite migration ──────────────────────────────────────────
def migrate_from_json() -> None:
    """
    Read any existing JSON files from ~/.tms-finance/ and insert into SQLite.
    Skips tables/keys that already have data (idempotent).
    Archives migrated files to ~/.tms-finance/json_archive/.
    """
    archive = _BASE / "json_archive"
    archive.mkdir(exist_ok=True)

    # ── Collections (list[dict] with 'id' field) ──────────────────────────────
    collection_files = {
        "employees":   "employees.json",
        "contractors": "contractors.json",
        "contracts":   "contracts.json",
        "insurance":   "insurance.json",
        "users":       "users.json",
        "new_hires":   "new_hires.json",
    }
    for table, fname in collection_files.items():
        p = _BASE / fname
        if not p.exists():
            continue
        count = _conn().execute(
            f"SELECT COUNT(*) FROM {table}"  # noqa: S608
        ).fetchone()[0]
        if count > 0:
            log.info("Migration skip %s (already has %d rows)", table, count)
            continue
        try:
            records = json.loads(p.read_text(encoding="utf-8"))
            if records:
                replace_all(table, records)
                log.info("Migrated %d records → %s", len(records), table)
            dest = archive / fname
            if not dest.exists():
                shutil.move(str(p), str(dest))
        except Exception as exc:
            log.error("Migration failed for %s: %s", fname, exc, exc_info=True)

    # ── KV blobs ──────────────────────────────────────────────────────────────
    kv_files = {
        "account_mapping":        "account_mapping.json",
        "class_mapping":          "class_mapping.json",
        "thresholds":             "thresholds.json",
        "company":                "company.json",
        "salaries":               "salaries.json",
        "allocations":            "allocations.json",
        "performance":            "performance.json",
        "compliance":             "compliance.json",
        "strategic_plan":         "strategic_plan.json",
        "tms_employee_overrides": "tms_employee_overrides.json",
        "payroll_allocations":    "payroll_allocations.json",
    }
    for key, fname in kv_files.items():
        p = _BASE / fname
        if not p.exists():
            continue
        if get_kv(key) is not None:
            log.info("Migration skip kv:%s (already present)", key)
            continue
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
            set_kv(key, data)
            log.info("Migrated kv:%s from %s", key, fname)
            dest = archive / fname
            if not dest.exists():
                shutil.move(str(p), str(dest))
        except Exception as exc:
            log.error("Migration failed for %s: %s", fname, exc, exc_info=True)

    # ── app_settings.json → individual setting:{key} entries ─────────────────
    p = _BASE / "app_settings.json"
    if p.exists():
        try:
            settings = json.loads(p.read_text(encoding="utf-8"))
            for k, v in settings.items():
                full_key = f"setting:{k}"
                if get_kv(full_key) is None:
                    set_kv(full_key, v)
            dest = archive / "app_settings.json"
            if not dest.exists():
                shutil.move(str(p), str(dest))
            log.info("Migrated app_settings.json (%d keys)", len(settings))
        except Exception as exc:
            log.error("Migration failed for app_settings.json: %s", exc, exc_info=True)

    log.info("JSON → SQLite migration complete")


# ── DataFrame persistence (generic) ───────────────────────────────────────────

def save_dataframe(key: str, df) -> None:
    """Serialize a pandas DataFrame to JSON and store in kv_store."""
    import pandas as pd
    serialized = df.to_json(orient="split", date_format="iso", default_handler=str)
    set_kv(f"df:{key}", json.loads(serialized))
    audit("save_dataframe", "kv_store", f"df:{key}", f"rows={len(df)}")
    log.info("Saved dataframe key=%s rows=%d", key, len(df))


def load_dataframe(key: str):
    """Load a DataFrame previously saved with save_dataframe. Returns None if absent."""
    import pandas as pd
    from io import StringIO
    raw = get_kv(f"df:{key}")
    if raw is None:
        return None
    try:
        return pd.read_json(StringIO(json.dumps(raw)), orient="split")
    except Exception as exc:
        log.error("load_dataframe failed [key=%s]: %s", key, exc)
        return None


def dataframe_exists(key: str) -> bool:
    """Return True if a DataFrame has been saved under this key."""
    return get_kv(f"df:{key}") is not None


# ── Transaction persistence ────────────────────────────────────────────────────

def save_transactions(fiscal_year: int, df) -> None:
    """
    Replace all stored transactions for *fiscal_year* with the given DataFrame.
    Also writes unmapped_accounts/classes to kv_store if present as df attrs.
    """
    import pandas as pd  # local import — db.py has no hard dep on pandas

    rows = []
    for _, r in df.iterrows():
        rows.append((
            fiscal_year,
            str(r.get("TxnId", "") or ""),
            str(r.get("Type", "")   or ""),
            r["Date"].isoformat() if pd.notna(r.get("Date")) else None,
            str(r.get("Num", "")   or ""),
            str(r.get("Name", "")  or ""),
            str(r.get("Memo", "")  or ""),
            str(r.get("Account", "") or ""),
            str(r.get("Class", "")  or ""),
            str(r.get("Clr", "")    or ""),
            float(r.get("amount", 0) or 0),
            str(r.get("pl_category",   "") or ""),
            str(r.get("display_label", "") or ""),
            str(r.get("customer_group","") or ""),
            str(r.get("lob",     "") or ""),
            str(r.get("sub_lob", "") or ""),
        ))

    try:
        with _write_lock:
            c = _conn()
            c.execute("DELETE FROM transactions WHERE fiscal_year=?", (fiscal_year,))
            c.executemany(
                """INSERT INTO transactions
                   (fiscal_year,txn_id,type,date,num,name,memo,account,class,clr,
                    amount,pl_category,display_label,customer_group,lob,sub_lob)
                   VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                rows,
            )
            c.commit()
        audit("save_transactions", "transactions", str(fiscal_year), f"rows={len(rows)}")
        log.info("Saved %d transactions for fiscal_year=%d", len(rows), fiscal_year)
    except Exception as exc:
        log.error("save_transactions failed [year=%d]: %s", fiscal_year, exc, exc_info=True)
        raise


def load_transactions() -> dict:
    """
    Load all persisted transactions from DB.
    Returns dict[fiscal_year (int) → pd.DataFrame], empty dict if none stored.
    """
    import pandas as pd

    try:
        rows = _conn().execute(
            "SELECT * FROM transactions ORDER BY fiscal_year, id"
        ).fetchall()
    except Exception as exc:
        log.error("load_transactions failed: %s", exc, exc_info=True)
        return {}

    if not rows:
        return {}

    df = pd.DataFrame([dict(r) for r in rows])
    df["Date"]   = pd.to_datetime(df["date"],   errors="coerce")
    df["amount"] = pd.to_numeric(df["amount"],  errors="coerce").fillna(0.0)
    # Restore column names to match what the rest of the app expects
    df = df.rename(columns={
        "txn_id":        "TxnId",
        "type":          "Type",
        "num":           "Num",
        "name":          "Name",
        "memo":          "Memo",
        "account":       "Account",
        "class":         "Class",
        "clr":           "Clr",
    })

    result = {}
    for year, group in df.groupby("fiscal_year"):
        result[int(year)] = group.copy()
    log.info("Loaded transactions for years: %s", sorted(result.keys()))
    return result


def get_transaction_years() -> list:
    """Return list of fiscal years that have stored transactions."""
    try:
        rows = _conn().execute(
            "SELECT DISTINCT fiscal_year FROM transactions ORDER BY fiscal_year"
        ).fetchall()
        return [r[0] for r in rows]
    except Exception:
        return []
