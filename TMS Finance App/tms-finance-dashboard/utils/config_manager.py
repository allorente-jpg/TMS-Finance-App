"""
Config manager — thin interface over the SQLite storage layer (utils/db.py).

Public function signatures are unchanged so api/data_api.py requires no edits.

Startup sequence (called from main.py):
    init_config(BASE_DIR / "config")
        └─ db.init_db()          — creates tables if absent
        └─ db.migrate_from_json() — one-time import of legacy JSON files
        └─ seeds default kv keys  — account_mapping, class_mapping, thresholds
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from utils import db


def _bundled_config_dir() -> Path:
    """Returns the bundled config dir for both frozen (PyInstaller) and source runs."""
    if getattr(sys, "frozen", False):
        return Path(sys._MEIPASS) / "config"
    return Path(__file__).parent.parent / "config"


def init_config(bundled_dir: Path | None = None) -> None:
    """Initialise the database and seed defaults for any missing keys."""
    db.init_db()
    db.migrate_from_json()

    src = bundled_dir or _bundled_config_dir()

    # Seed defaults from SQL files (preferred) or JSON files (fallback)
    kv_seeds = {
        "account_mapping": ("default_account_mapping.sql",
                            "default_account_mapping.json"),
        "class_mapping":   ("default_class_mapping.sql",
                            "default_class_mapping.json"),
        "thresholds":      ("default_thresholds.sql",
                            "default_thresholds.json"),
    }
    for key, (sql_file, json_file) in kv_seeds.items():
        if db.get_kv(key) is not None:
            continue  # already seeded
        sql_path = src / sql_file
        json_path = src / json_file
        if sql_path.exists():
            _seed_from_sql(sql_path, key)
        elif json_path.exists():
            db.set_kv(key, json.loads(json_path.read_text(encoding="utf-8")))
            db.log.info("Seeded default kv:%s from %s", key, json_file)

    # Migrate: upgrade "Exclude" accounts to "BS -" categories
    _migrate_exclude_to_bs(src)

    # Bootstrap admin user if the users table is empty.
    # This runs unconditionally — desktop installs benefit from having
    # an admin record on first run, and the web layer relies on it
    # so the first administrator can log in via Google.
    try:
        from utils import auth
        auth.seed_bootstrap_admin()
    except Exception as exc:
        db.log.warning("seed_bootstrap_admin failed: %s", exc)


def _seed_from_sql(sql_path: Path, key: str) -> None:
    """Execute a SQL seed file to insert a default value into kv_store."""
    try:
        sql = sql_path.read_text(encoding="utf-8")
        conn = db._conn()
        conn.executescript(sql)
        conn.commit()
        db.log.info("Seeded default kv:%s from %s", key, sql_path.name)
    except Exception as exc:
        db.log.error("Failed to seed from SQL %s: %s", sql_path.name, exc)


def _load_defaults_from_sql(src: Path, kv_key: str) -> dict | None:
    """Parse a bundled SQL seed file and extract the default kv value.

    Used by migrations that need to compare the user's saved mapping
    against the bundled defaults without re-applying them.
    """
    sql_file = f"default_{kv_key}.sql"
    sql_path = src / sql_file
    if not sql_path.exists():
        return None
    try:
        import sqlite3
        conn = sqlite3.connect(":memory:")
        conn.execute("CREATE TABLE kv_store (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
        conn.executescript(sql_path.read_text(encoding="utf-8"))
        row = conn.execute(
            "SELECT value FROM kv_store WHERE key=?", (kv_key,)
        ).fetchone()
        conn.close()
        return json.loads(row[0]) if row else None
    except Exception as exc:
        db.log.error("_load_defaults_from_sql failed for %s: %s", sql_file, exc)
        return None


def _migrate_exclude_to_bs(src: Path) -> None:
    """Migration: ensure all accounts match the bundled default BS categories.

    For any account in the bundled defaults that has a 'BS - ' category,
    update the saved mapping if it differs (Exclude OR wrong BS category).
    This corrects both legacy 'Exclude' entries and any misclassifications.
    """
    saved = db.get_kv("account_mapping")
    if not saved:
        return

    defaults = _load_defaults_from_sql(src, "account_mapping")
    if defaults is None:
        # Fallback to JSON for legacy installs
        json_path = src / "default_account_mapping.json"
        if not json_path.exists():
            return
        defaults = json.loads(json_path.read_text(encoding="utf-8"))

    updated = 0
    for acct_name, default_entry in defaults.items():
        default_cat = default_entry.get("category", "")
        if not default_cat.startswith("BS - "):
            continue
        saved_entry = saved.get(acct_name)
        if not saved_entry:
            continue
        saved_cat = saved_entry.get("category", "")
        # Update if still Exclude OR if BS category differs from default
        if saved_cat == "Exclude" or (
                saved_cat.startswith("BS - ") and saved_cat != default_cat):
            saved_entry["category"] = default_cat
            saved_entry["display_label"] = default_entry.get(
                "display_label", saved_entry.get("display_label", acct_name))
            updated += 1

    if updated > 0:
        db.set_kv("account_mapping", saved)
        db.log.info("Migrated %d accounts to correct BS categories",
                    updated)


def reset_to_defaults(bundled_dir: Path | None = None) -> None:
    """Overwrite mapping/threshold keys with bundled defaults."""
    src = bundled_dir or _bundled_config_dir()
    kv_resets = {
        "account_mapping": ("default_account_mapping.sql",
                            "default_account_mapping.json"),
        "class_mapping":   ("default_class_mapping.sql",
                            "default_class_mapping.json"),
        "thresholds":      ("default_thresholds.sql",
                            "default_thresholds.json"),
    }
    for key, (sql_file, json_file) in kv_resets.items():
        sql_path = src / sql_file
        json_path = src / json_file
        if sql_path.exists():
            # For reset, we need INSERT OR REPLACE, not INSERT OR IGNORE
            try:
                sql = sql_path.read_text(encoding="utf-8")
                sql = sql.replace("INSERT OR IGNORE", "INSERT OR REPLACE")
                conn = db._conn()
                conn.executescript(sql)
                conn.commit()
            except Exception as exc:
                db.log.error("Reset from SQL failed for %s: %s",
                             sql_file, exc)
        elif json_path.exists():
            db.set_kv(key, json.loads(json_path.read_text(encoding="utf-8")))


# ── Account mapping ────────────────────────────────────────────────────────────

def load_account_mapping() -> dict:
    return db.get_kv("account_mapping") or {}

def save_account_mapping(mapping: dict) -> None:
    db.set_kv("account_mapping", mapping)


# ── Class mapping ──────────────────────────────────────────────────────────────

def load_class_mapping() -> dict:
    return db.get_kv("class_mapping") or {}

def save_class_mapping(mapping: dict) -> None:
    db.set_kv("class_mapping", mapping)


# ── Thresholds ─────────────────────────────────────────────────────────────────

def load_thresholds() -> dict:
    return db.get_kv("thresholds") or {}

def save_thresholds(thresholds: dict) -> None:
    db.set_kv("thresholds", thresholds)


# ── Contracts ──────────────────────────────────────────────────────────────────

def load_contracts() -> list:
    return db.get_all("contracts")

def save_contracts(contracts: list) -> None:
    db.replace_all("contracts", contracts)


# ── Insurance ──────────────────────────────────────────────────────────────────

def load_insurance() -> list:
    return db.get_all("insurance")

def save_insurance(items: list) -> None:
    db.replace_all("insurance", items)


# ── Salaries (read-only; written by populate scripts) ─────────────────────────

def load_salaries() -> dict:
    return db.get_kv("salaries") or {}


# ── Company ────────────────────────────────────────────────────────────────────

def load_company() -> dict:
    return db.get_kv("company") or {}

def save_company(data: dict) -> None:
    db.set_kv("company", data)


# ── Users ──────────────────────────────────────────────────────────────────────

def load_users() -> list:
    return db.get_all("users")

def save_users(users: list) -> None:
    db.replace_all("users", users)


# ── Contractors ────────────────────────────────────────────────────────────────

def load_contractors() -> list:
    return db.get_all("contractors")

def save_contractors(contractors: list) -> None:
    db.replace_all("contractors", contractors)


# ── Employees ──────────────────────────────────────────────────────────────────

def load_employees() -> list:
    return db.get_all("employees")

def save_employees(employees: list) -> None:
    db.replace_all("employees", employees)


# ── Allocations ────────────────────────────────────────────────────────────────

def load_allocations() -> dict:
    return db.get_kv("allocations") or {}

def save_allocations(data: dict) -> None:
    db.set_kv("allocations", data)


# ── Payroll allocations ────────────────────────────────────────────────────────

def load_payroll_allocations() -> dict:
    return db.get_kv("payroll_allocations") or {}

def save_payroll_allocations(data: dict) -> None:
    db.set_kv("payroll_allocations", data)


# ── Performance ────────────────────────────────────────────────────────────────

def load_performance() -> dict:
    return db.get_kv("performance") or {}

def save_performance(data: dict) -> None:
    db.set_kv("performance", data)


# ── Compliance ─────────────────────────────────────────────────────────────────

def load_compliance() -> dict:
    return db.get_kv("compliance") or {}

def save_compliance(data: dict) -> None:
    db.set_kv("compliance", data)


# ── Strategic plan ─────────────────────────────────────────────────────────────

def load_strategic_plan() -> dict:
    return db.get_kv("strategic_plan") or {}

def save_strategic_plan(data: dict) -> None:
    db.set_kv("strategic_plan", data)


# ── TMS employee overrides ─────────────────────────────────────────────────────

def load_tms_employee_overrides() -> dict:
    return db.get_kv("tms_employee_overrides") or {}

def save_tms_employee_overrides(data: dict) -> None:
    db.set_kv("tms_employee_overrides", data)


# ── App settings (generic key-value) ──────────────────────────────────────────

def load_setting(key: str, default=None):
    return db.get_kv(f"setting:{key}", default)

def save_setting(key: str, value) -> None:
    db.set_kv(f"setting:{key}", value)


# ── New hires ──────────────────────────────────────────────────────────────────

def load_new_hires() -> list:
    return db.get_all("new_hires")

def save_new_hires(hires: list) -> None:
    db.replace_all("new_hires", hires)

def load_terminations() -> list:
    return db.get_all("terminations")

def save_terminations(records: list) -> None:
    db.replace_all("terminations", records)


# ── AR Invoices ────────────────────────────────────────────────────────────────

def load_ar_invoices() -> list:
    return db.get_kv("ar_invoices") or []

def save_ar_invoices(invoices: list) -> None:
    db.set_kv("ar_invoices", invoices)
