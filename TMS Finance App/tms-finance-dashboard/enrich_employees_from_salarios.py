"""
Enrich employees.json with data from 'Salarios y Bonos 2023 a 2025 TMS and QHE.xlsm'.

Reads the TMS salary sheet and merges the following fields into each matching
employee record in ~/.tms-finance/employees.json:

  position, level, performance, tenure_years,
  annual_2023, annual_2024, annual_pct_change_2024,
  annual_2025, annual_pct_change_2025,
  market_salary, pct_of_market,
  bonus_2022, bonus_2023, bonus_2024, bonus_months_target,
  salary_increase_2025, increase_pct_2025, new_salary_2025,
  new_market_ref, new_pct_market

Matching strategy: tokenise both "Last, First M" (salary sheet) and
"First M Last" (employees.json) and find the best overlap on last+first name.
"""
import json
import re
import uuid
from pathlib import Path

import pandas as pd

XLSM_PATH = Path(__file__).parent.parent / "Salarios y Bonos 2023 a 2025 TMS and QHE.xlsm"
ALT_PATH  = Path(__file__).parent.parent / "Finance" / "Salarios y Bonos 2023 a 2025 TMS and QHE.xlsm"
EMP_PATH  = Path.home() / ".tms-finance" / "employees.json"

SHEET = "Salarios y Bonos 2023 a 2025 TM"

# Column indices (0-based) in the salary sheet
COL = {
    "name":              0,
    "performance":       1,
    "hire_date":         2,
    "position":          3,
    "level":             4,
    "tenure_years":      5,
    "monthly_2023":      7,
    "monthly_2024":      8,
    "monthly_2025":      9,
    "annual_2023":      11,
    "annual_2024":      12,
    "annual_pct_2024":  13,
    "annual_2025":      14,
    "annual_pct_2025":  15,
    "market_salary":    17,
    "pct_of_market":    18,
    "bonus_2022":       20,
    "bonus_2023":       21,
    "bonus_2024":       22,
    "bonus_months":     24,
    "sal_increase_2025":38,
    "increase_pct_2025":39,
    "new_salary_2025":  40,
    "new_market_ref":   42,
    "new_pct_market":   43,
}


# ── name normalisation ────────────────────────────────────────────────────────

def _tokens(name: str) -> set:
    """Lowercase word tokens, punctuation stripped."""
    n = re.sub(r"[^a-z\s]", "", name.lower())
    return set(n.split())


def _sal_to_first_last(sal_name: str) -> str:
    """'Last, First M' → 'first m last'"""
    if "," in sal_name:
        last, rest = sal_name.split(",", 1)
        return f"{rest.strip()} {last.strip()}"
    return sal_name  # no comma → already "First Last" style


def _best_match(emp_name: str, sal_records: list[dict]) -> dict | None:
    """
    Find the salary record whose name best overlaps with emp_name.
    Requires at least 2 tokens in common (first + last name).
    Prefers records where the last-name token matches specifically.
    """
    emp_tok = _tokens(emp_name)

    # Extract likely last name: last word for "First M Last", or first part for "Last, First"
    emp_words = emp_name.strip().split()
    emp_last = emp_words[-1].lower() if emp_words else ""

    best, best_score = None, 1  # require > 1 token

    for rec in sal_records:
        sal_first_last = _sal_to_first_last(rec["name"])
        sal_tok = _tokens(sal_first_last)
        overlap = len(emp_tok & sal_tok)

        if overlap > best_score:
            # Extra guard: if overlap is exactly 2, verify last-name token matches
            # to avoid false positives on common first names (e.g. "Jose")
            if overlap == 2:
                sal_words = sal_first_last.strip().split()
                sal_last = sal_words[-1].lower() if sal_words else ""
                # Require last names to share a token
                if emp_last and sal_last and emp_last not in sal_tok:
                    continue
            best_score = overlap
            best = rec

    return best


# ── helpers ───────────────────────────────────────────────────────────────────

def _safe(v):
    """Return float or None."""
    try:
        f = float(v)
        return None if pd.isna(f) else f
    except (TypeError, ValueError):
        return None


def _safe_str(v) -> str:
    s = str(v).strip() if pd.notna(v) else ""
    return "" if s in ("nan", "-", " -   ", "None") else s


def _dept_from_level(level: str, position: str) -> str:
    """Infer department from level code and position title."""
    lvl = (level or "").upper()
    pos = (position or "").lower()
    if lvl in ("E0", "E1"):
        return "Executive"
    if lvl == "E2":
        return "Management"
    if any(w in pos for w in ("finance", "accounting", "it ", "hr ", "admin", "marketing", "sales")):
        return "Administration"
    if any(w in pos for w in ("warehouse", "wh ", "forklift", "inbound", "outbound", "inventory")):
        return "Warehouse"
    if any(w in pos for w in ("traffic", "logistics", "coordinator")):
        return "Operations"
    return "Administration"


def _safe_date(v) -> str:
    try:
        return pd.Timestamp(v).strftime("%Y-%m-%d")
    except Exception:
        return ""


# ── main ──────────────────────────────────────────────────────────────────────

def main():
    # Locate salary file
    sal_path = XLSM_PATH if XLSM_PATH.exists() else ALT_PATH
    if not sal_path.exists():
        print(f"ERROR: Could not find salary file at:\n  {XLSM_PATH}\n  {ALT_PATH}")
        return

    print(f"Reading salary data from: {sal_path}")
    df = pd.read_excel(sal_path, sheet_name=SHEET, header=None)

    # Build list of salary records (rows 2+, skip header rows 0–1 and Total row)
    sal_records = []
    for i in range(2, len(df)):
        raw_name = _safe_str(df.iloc[i, COL["name"]])
        if not raw_name or raw_name.lower() in ("total", ""):
            continue

        rec = {
            "name":              raw_name,
            "performance":       _safe_str(df.iloc[i, COL["performance"]]),
            "position":          _safe_str(df.iloc[i, COL["position"]]),
            "level":             _safe_str(df.iloc[i, COL["level"]]),
            "tenure_years":      _safe(df.iloc[i, COL["tenure_years"]]),
            "hire_date_sal":     _safe_date(df.iloc[i, COL["hire_date"]]),
            "annual_2023":       _safe(df.iloc[i, COL["annual_2023"]]),
            "annual_2024":       _safe(df.iloc[i, COL["annual_2024"]]),
            "annual_pct_2024":   _safe(df.iloc[i, COL["annual_pct_2024"]]),
            "annual_2025":       _safe(df.iloc[i, COL["annual_2025"]]),
            "annual_pct_2025":   _safe(df.iloc[i, COL["annual_pct_2025"]]),
            "market_salary":     _safe(df.iloc[i, COL["market_salary"]]),
            "pct_of_market":     _safe(df.iloc[i, COL["pct_of_market"]]),
            "bonus_2022":        _safe(df.iloc[i, COL["bonus_2022"]]),
            "bonus_2023":        _safe(df.iloc[i, COL["bonus_2023"]]),
            "bonus_2024":        _safe(df.iloc[i, COL["bonus_2024"]]),
            "bonus_months":      _safe(df.iloc[i, COL["bonus_months"]]),
            "sal_increase_2025": _safe(df.iloc[i, COL["sal_increase_2025"]]),
            "increase_pct_2025": _safe(df.iloc[i, COL["increase_pct_2025"]]),
            "new_salary_2025":   _safe(df.iloc[i, COL["new_salary_2025"]]),
            "new_market_ref":    _safe(df.iloc[i, COL["new_market_ref"]]),
            "new_pct_market":    _safe(df.iloc[i, COL["new_pct_market"]]),
        }
        sal_records.append(rec)

    print(f"  → {len(sal_records)} salary records loaded")

    # Load employees.json
    employees = json.loads(EMP_PATH.read_text(encoding="utf-8"))
    tms_emps  = [e for e in employees if (e.get("entity") or "TMS") == "TMS"]
    print(f"  → {len(tms_emps)} TMS employees in employees.json")

    matched, unmatched_sal = 0, set(r["name"] for r in sal_records)

    for emp in employees:
        if (emp.get("entity") or "TMS") != "TMS":
            continue

        rec = _best_match(emp.get("full_name", ""), sal_records)
        if not rec:
            continue

        matched += 1
        unmatched_sal.discard(rec["name"])

        # Always fill position from salary file (Employee Details had it blank)
        if rec["position"]:
            emp["position"] = rec["position"]

        # Level & performance
        if rec["level"]:
            emp["level"] = rec["level"]
        if rec["performance"]:
            emp["performance"] = rec["performance"]

        # Tenure
        if rec["tenure_years"] is not None:
            emp["tenure_years"] = round(rec["tenure_years"], 2)

        # Hire date — use salary file date if employees.json has none
        if not emp.get("hire_date") and rec["hire_date_sal"]:
            emp["hire_date"] = rec["hire_date_sal"]

        # Salary history & market data
        for key in ("annual_2023", "annual_2024", "annual_pct_2024",
                    "annual_2025", "annual_pct_2025",
                    "market_salary", "pct_of_market"):
            v = rec[key]
            if v is not None:
                emp[key] = v

        # Bonuses
        for key in ("bonus_2022", "bonus_2023", "bonus_2024", "bonus_months"):
            v = rec[key]
            if v is not None:
                emp[key] = v

        # 2025 increase plan
        for key in ("sal_increase_2025", "increase_pct_2025",
                    "new_salary_2025", "new_market_ref", "new_pct_market"):
            v = rec[key]
            if v is not None:
                emp[key] = v

    # ── Create new employee records for salary entries with no employees.json match ──
    # Skip entries that are clearly vendors/companies (no comma and > 2 words with
    # no plausible personal name structure), and skip "Total" row.
    # Names to skip — vendors, companies, or header rows
    SKIP_NORMALIZED = {"peterson technologies", "total"}
    created = 0

    for rec in sal_records:
        if rec["name"] not in unmatched_sal:
            continue
        norm = " ".join(sorted(_tokens(rec["name"])))
        if any(skip in rec["name"].lower() for skip in SKIP_NORMALIZED):
            print(f"  Skipping (vendor/company): {rec['name']!r}")
            continue

        # Build full_name: "Last, First M" → "First M Last"
        full_name = _sal_to_first_last(rec["name"])

        emp = {
            "id":               str(uuid.uuid4()),
            "full_name":        full_name,
            "position":         rec["position"],
            "department":       _dept_from_level(rec["level"], rec["position"]),
            "entity":           "TMS",
            "employment_type":  "Full-Time",
            "status":           "Active",
            "hire_date":        rec["hire_date_sal"],
            "termination_date": "",
            "phone":            "",
            "email":            "",
            "address":          "",
            "dob":              "",
            "ssn_last4":        "",
            "gender":           "",
            "salary":           str(int(rec["annual_2025"])) if rec["annual_2025"] else "",
            "pay_frequency":    "Semi-Monthly",
            "pay_type":         "Salary",
            "work_location":    "",
            "emergency_name":   "",
            "emergency_phone":  "",
            "emergency_relation": "",
            "documents": {
                "i9": False, "w4": False, "offerLetter": False, "nda": False,
                "handbook": False, "directDeposit": False, "driversLicense": False,
                "backgroundCheck": False, "drugTest": False, "nonCompete": False,
            },
            "notes":            f"Created from Salarios y Bonos file. Original name: {rec['name']}",
            "level":            rec["level"],
            "performance":      rec["performance"],
            "tenure_years":     round(rec["tenure_years"], 2) if rec["tenure_years"] else None,
            "annual_2023":      rec["annual_2023"],
            "annual_2024":      rec["annual_2024"],
            "annual_pct_2024":  rec["annual_pct_2024"],
            "annual_2025":      rec["annual_2025"],
            "annual_pct_2025":  rec["annual_pct_2025"],
            "market_salary":    rec["market_salary"],
            "pct_of_market":    rec["pct_of_market"],
            "bonus_2022":       rec["bonus_2022"],
            "bonus_2023":       rec["bonus_2023"],
            "bonus_2024":       rec["bonus_2024"],
            "bonus_months":     rec["bonus_months"],
            "sal_increase_2025":rec["sal_increase_2025"],
            "increase_pct_2025":rec["increase_pct_2025"],
            "new_salary_2025":  rec["new_salary_2025"],
            "new_market_ref":   rec["new_market_ref"],
            "new_pct_market":   rec["new_pct_market"],
        }
        employees.append(emp)
        created += 1
        print(f"  Created new record: {full_name!r}")

    # Save
    EMP_PATH.write_text(json.dumps(employees, indent=2, ensure_ascii=False),
                        encoding="utf-8")

    print(f"\nResults:")
    print(f"  Matched & enriched: {matched} / {len(tms_emps)} TMS employees")
    print(f"  New records created: {created}")
    print(f"  Skipped (vendor/unknown): {len(unmatched_sal) - created}")
    print(f"\nSaved enriched data to {EMP_PATH}")


if __name__ == "__main__":
    main()
