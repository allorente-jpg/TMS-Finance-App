"""
populate_qheusa_employees.py
Reads 'QHELogistics Inc 2020 to 2025.xls' (payroll summary report) and
upserts QHE USA employee records into ~/.tms-finance/employees.json.

Each unique name in the XLS (including middle initial) gets its own
QHEUSA record. Existing non-QHEUSA records are never modified.

Fields populated:
  full_name, entity='QHEUSA', hiring_company='QHE Logistics Inc.',
  status='Active', pay_type, hire_date,
  annual_2020 .. annual_2025  (gross pay by calendar year),
  notes
"""
import json
import re
import uuid
import datetime
from collections import defaultdict
from pathlib import Path

import xlrd

XLS_PATH = Path(__file__).parent.parent / "Payroll" / "QHELogistics Inc 2020 to 2025.xls"
EMP_PATH = Path.home() / ".tms-finance" / "employees.json"

HIRING_COMPANY = "QHE Logistics Inc."
ENTITY         = "QHEUSA"
YEARS          = ["2020", "2021", "2022", "2023", "2024", "2025"]


# ── name helpers ─────────────────────────────────────────────────────────────

def _norm(name: str) -> str:
    n = re.sub(r"[^a-z\s]", "", name.lower().strip())
    return re.sub(r"\s+", " ", n).strip()


def _to_full_name(xls_name: str) -> str:
    """'Quintanar, Hector A' → 'Hector A Quintanar' (keeps middle initial)."""
    xls_name = xls_name.strip()
    if "," in xls_name:
        last, rest = xls_name.split(",", 1)
        return f"{rest.strip()} {last.strip()}"
    return xls_name


def _find_qhe_existing(full_name: str, employees: list) -> dict | None:
    """
    Match within QHEUSA records only, requiring exact full_name match
    (after normalisation) so Hector A ≠ Hector P.
    """
    norm_target = _norm(full_name)
    for emp in employees:
        if emp.get("entity") != ENTITY:
            continue
        if _norm(emp.get("full_name", "")) == norm_target:
            return emp
    return None


# ── main ─────────────────────────────────────────────────────────────────────

def main():
    if not XLS_PATH.exists():
        print(f"ERROR: {XLS_PATH} not found")
        return

    print(f"Reading: {XLS_PATH}")
    wb = xlrd.open_workbook(str(XLS_PATH))
    sh = wb.sheets()[0]
    print(f"  {sh.nrows - 1} payroll rows")

    # Aggregate per employee (keyed by exact XLS name including middle initial)
    data = defaultdict(lambda: {
        "dates":         [],
        "gross_by_year": defaultdict(float),
        "hours_by_year": defaultdict(float),
    })

    for r in range(1, sh.nrows):
        name  = str(sh.cell_value(r, 1)).strip()
        date  = str(sh.cell_value(r, 0)).strip()
        gross = sh.cell_value(r, 3) or 0.0
        hours = sh.cell_value(r, 2) or 0.0
        if not name or not date:
            continue
        parts = date.split("/")
        year  = parts[2] if len(parts) == 3 else ""
        data[name]["dates"].append(date)
        data[name]["gross_by_year"][year] += gross
        data[name]["hours_by_year"][year] += hours

    # Earliest pay date → hire date proxy
    for rec in data.values():
        parsed = []
        for d in rec["dates"]:
            try:
                parsed.append(datetime.datetime.strptime(d, "%m/%d/%Y"))
            except Exception:
                pass
        rec["earliest"] = min(parsed).strftime("%Y-%m-%d") if parsed else ""

    print(f"  {len(data)} unique QHE USA employees in XLS")

    employees = json.loads(EMP_PATH.read_text(encoding="utf-8"))

    created = 0
    updated = 0

    for xls_name, rec in data.items():
        full_name   = _to_full_name(xls_name)
        total_hours = sum(rec["hours_by_year"].values())
        pay_type    = "Hourly" if total_hours > 0 else "Salary"

        annual_fields = {
            f"annual_{yr}": round(rec["gross_by_year"][yr], 2)
            for yr in YEARS
            if rec["gross_by_year"].get(yr, 0) > 0
        }

        note_parts = [f"QHE USA payroll. Pay type: {pay_type}"]
        for yr in YEARS:
            g = rec["gross_by_year"].get(yr, 0.0)
            if g:
                note_parts.append(f"{yr} gross: ${g:,.0f}")
        notes = ". ".join(note_parts)

        emp = _find_qhe_existing(full_name, employees)
        if emp:
            emp.update(annual_fields)
            emp["hiring_company"] = HIRING_COMPANY
            emp["pay_type"]       = emp.get("pay_type") or pay_type
            emp["hire_date"]      = emp.get("hire_date") or rec["earliest"]
            if not emp.get("notes"):
                emp["notes"] = notes
            updated += 1
            print(f"  Updated:  {full_name}")
        else:
            new_emp = {
                "id":             str(uuid.uuid4()),
                "full_name":      full_name,
                "entity":         ENTITY,
                "hiring_company": HIRING_COMPANY,
                "status":         "Active",
                "pay_type":       pay_type,
                "hire_date":      rec["earliest"],
                "notes":          notes,
            }
            new_emp.update(annual_fields)
            employees.append(new_emp)
            created += 1
            print(f"  Created:  {full_name}")

    EMP_PATH.write_text(
        json.dumps(employees, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    print(f"\nResults: {updated} updated, {created} created")
    print(f"Saved to {EMP_PATH}")

    qhe = [e for e in employees if e.get("entity") == ENTITY]
    print(f"\nQHE USA employees in JSON ({len(qhe)}):")
    for e in sorted(qhe, key=lambda x: x["full_name"]):
        print(f"  {e['full_name']:<35} pay_type={e.get('pay_type','?'):<8} "
              f"2025=${e.get('annual_2025', 0):,.0f}")


if __name__ == "__main__":
    main()
