"""
enrich_qhemex_salarios.py
Reads 'QHE Mexico' sheet from 'Salarios y Bonos 2023 a 2025 TMS and QHE.xlsm'
and enriches existing QHEMEX employee records in ~/.tms-finance/employees.json.

Fields added/updated:
  position, level, performance, tenure_years, hire_date (if available),
  monthly_salary_mxn_2023/2024/2025,
  annual_2023_mxn, annual_2024_mxn, annual_2025_mxn,
  market_salary_mxn, pct_of_market_mxn,
  bonus_2022_mxn, bonus_2023_mxn, bonus_2024_mxn,
  increase_pct_2025, new_salary_2026_mxn,
  new_market_salary_mxn, new_pct_of_market_mxn

Columns (0-indexed):
  0  Name
  1  Hiring Date
  2  H M L Performer
  3  Position
  4  Level
  5  Tenure Years
  7  Monthly Salary 2023
  8  Monthly Salary 2024
  9  Monthly Salary 2025
  11 Annual Salary 2023
  12 Annual Salary 2024
  14 Annual Salary 2025
  17 Salary Market Reference (MXN)
  18 % of Market (decimal)
  20 Bonus $ 2022
  21 Bonus $ 2023
  22 Bonus $ 2024
  36 Bonus $ 2025
  39 Salary Increase %
  40 New Salary 2026 (MXN)
  42 New Market Reference (MXN)
  43 New % of Market (decimal)
"""
import json
import re
import unicodedata
from pathlib import Path

import openpyxl

XLSM_PATH = Path(__file__).parent.parent / "Payroll" / "Salarios y Bonos 2023 a 2025 TMS and QHE.xlsm"
EMP_PATH  = Path.home() / ".tms-finance" / "employees.json"
ENTITY    = "QHEMEX"
SHEET     = "QHE Mexico"

# Manual overrides for names that don't auto-match
# Keys are normalized sheet names; values are normalized JSON full_names
MANUAL_MAP = {
    "fabian soto":              "hoyos perez fabian",   # same person, diff surname recorded
}


def _norm(s: str) -> str:
    """Lowercase, remove accents, collapse spaces, keep only letters+spaces."""
    s = unicodedata.normalize("NFD", str(s or ""))
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = re.sub(r"[^a-z\s]", "", s.lower())
    return re.sub(r"\s+", " ", s).strip()


def _match(sheet_name: str, employees: list) -> dict | None:
    """Find a QHEMEX employee whose full_name contains all tokens from sheet_name."""
    norm_sheet = _norm(sheet_name)

    # Check manual map first
    if norm_sheet in MANUAL_MAP:
        target = MANUAL_MAP[norm_sheet]
        for emp in employees:
            if emp.get("entity") == ENTITY and _norm(emp["full_name"]) == target:
                return emp

    tokens = norm_sheet.split()
    for emp in employees:
        if emp.get("entity") != ENTITY:
            continue
        norm_full = _norm(emp["full_name"])
        # Match if every token from the sheet name appears in the JSON full_name
        if all(t in norm_full for t in tokens):
            return emp

    # Fallback: match if at least 2 tokens match (for partial names)
    for emp in employees:
        if emp.get("entity") != ENTITY:
            continue
        norm_full = _norm(emp["full_name"])
        matched = sum(1 for t in tokens if t in norm_full)
        if matched >= 2:
            return emp

    return None


def _f(v, decimals=2):
    """Round a float value, return None if falsy."""
    if v is None or v == 0:
        return None
    return round(float(v), decimals)


def main():
    if not XLSM_PATH.exists():
        print(f"ERROR: {XLSM_PATH} not found")
        return

    print(f"Reading: {XLSM_PATH}  [{SHEET}]")
    wb = openpyxl.load_workbook(str(XLSM_PATH), data_only=True)
    if SHEET not in wb.sheetnames:
        print(f"ERROR: sheet '{SHEET}' not found. Available: {wb.sheetnames}")
        return

    ws = wb[SHEET]

    # Collect data rows (skip rows 1-2 headers, stop at blank name)
    data_rows = []
    for row in ws.iter_rows(min_row=3, values_only=True):
        name = str(row[0]).strip() if row[0] else ""
        if not name or name.lower() == "none":
            continue
        # Skip totals row
        if row[4] and str(row[4]).strip().lower() == "total":
            continue
        data_rows.append(row)

    print(f"  {len(data_rows)} employee rows found in sheet")

    employees = json.loads(EMP_PATH.read_text(encoding="utf-8"))

    updated = 0
    skipped = []

    for row in data_rows:
        sheet_name = str(row[0]).strip()
        emp = _match(sheet_name, employees)

        if not emp:
            skipped.append(sheet_name)
            print(f"  NO MATCH: '{sheet_name}'")
            continue

        hire_date_raw = row[1]
        performance   = str(row[2]).strip() if row[2] else None
        position      = str(row[3]).strip() if row[3] else None
        level         = str(row[4]).strip() if row[4] else None
        tenure        = _f(row[5], 0)

        monthly_2023  = _f(row[7])
        monthly_2024  = _f(row[8])
        monthly_2025  = _f(row[9])
        annual_2023   = _f(row[11])
        annual_2024   = _f(row[12])
        annual_2025   = _f(row[14])
        market_sal    = _f(row[17])
        pct_market    = _f(row[18], 6)
        bonus_2022    = _f(row[20])
        bonus_2023    = _f(row[21])
        bonus_2024    = _f(row[22])
        bonus_2025    = _f(row[36])
        inc_pct       = _f(row[39], 6)
        new_sal_2026  = _f(row[40])
        new_market    = _f(row[42])
        new_pct_mkt   = _f(row[43], 6)

        # Parse hire date if it's a date object
        if hire_date_raw and hasattr(hire_date_raw, "strftime"):
            hire_date = hire_date_raw.strftime("%Y-%m-%d")
        else:
            hire_date = None

        # Update fields — never overwrite existing non-null values
        def _set(field, value):
            if value is not None:
                emp[field] = value

        def _set_new(field, value):
            """Only set if field not already populated."""
            if value is not None and not emp.get(field):
                emp[field] = value

        _set("position",               position)
        _set("level",                  level)
        _set("performance",            performance)
        _set("tenure_years",           tenure)
        _set_new("hire_date",          hire_date)

        _set("monthly_salary_mxn_2023", monthly_2023)
        _set("monthly_salary_mxn_2024", monthly_2024)
        _set("monthly_salary_mxn_2025", monthly_2025)

        # Update annual MXN fields (from this authoritative workbook)
        _set("annual_2023_mxn",         annual_2023)
        _set("annual_2024_mxn",         annual_2024)
        _set("annual_2025_mxn",         annual_2025)

        _set("market_salary_mxn",      market_sal)
        _set("pct_of_market_mxn",      pct_market)
        _set("bonus_2022_mxn",         bonus_2022)
        _set("bonus_2023_mxn",         bonus_2023)
        _set("bonus_2024_mxn",         bonus_2024)
        _set("bonus_2025_mxn",         bonus_2025)
        _set("increase_pct_2025",      inc_pct)
        _set("new_salary_2026_mxn",    new_sal_2026)
        _set("new_market_salary_mxn",  new_market)
        _set("new_pct_of_market_mxn",  new_pct_mkt)

        updated += 1
        print(f"  Enriched: {emp['full_name']:<40} ← '{sheet_name}'")

    EMP_PATH.write_text(
        json.dumps(employees, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    print(f"\nResults: {updated} enriched, {len(skipped)} skipped (no JSON match)")
    if skipped:
        print(f"Skipped (not in QHEMEX JSON): {skipped}")

    # Summary
    mex = [e for e in employees if e.get("entity") == ENTITY]
    print(f"\nQHE Mexico employees — enrichment summary ({len(mex)} total):")
    for e in sorted(mex, key=lambda x: x["full_name"]):
        pos  = e.get("position", "—")
        lvl  = e.get("level", "—")
        perf = e.get("performance", "—")
        sal  = e.get("annual_2025_mxn") or e.get("annual_2025_mxn") or "—"
        mkt  = e.get("pct_of_market_mxn")
        print(f"  {e['full_name']:<40} {lvl:<4} {perf}  {pos:<38} "
              f"annual={sal:>12,}  mkt={f'{mkt*100:.1f}%' if mkt else '—'}")


if __name__ == "__main__":
    main()
