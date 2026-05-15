"""
populate_qhemex_employees.py
Reads 'Nomina_QHE_Mexico_2025.xlsx' (Employee Summary sheet) and
upserts QHE Mexico employee records into ~/.tms-finance/employees.json.

Each unique employee gets its own QHEMEX record.
Existing non-QHEMEX records are never modified.

Fields populated:
  full_name, entity='QHEMEX', hiring_company='QHE Logistics Mexico S de RL de CV',
  status='Active', pay_type='Salary',
  salary_mxn_quincena, internet_allowance_mxn, annual_2025_mxn,
  hire_date (inferred from first period seen), notes
"""
import json
import re
import uuid
from pathlib import Path

import openpyxl

XLSX_PATH = Path(__file__).parent.parent / "Payroll" / "Nomina_QHE_Mexico_2025.xlsx"
EMP_PATH  = Path.home() / ".tms-finance" / "employees.json"

ENTITY          = "QHEMEX"
HIRING_COMPANY  = "QHE Logistics Mexico S de RL de CV"

# Approximate start date from period label → YYYY-MM-DD
PERIOD_DATE_MAP = {
    "Jan 1–15, 2025":  "2025-01-01",
    "Jan 16–31, 2025": "2025-01-16",
    "Feb 1–15, 2025":  "2025-02-01",
    "Feb 16–28, 2025": "2025-02-16",
    "Mar 1–15, 2025":  "2025-03-01",
    "Mar 16–31, 2025": "2025-03-16",
    "Apr 1–15, 2025":  "2025-04-01",
    "Apr 16–30, 2025": "2025-04-16",
}


def _norm(name: str) -> str:
    n = re.sub(r"[^a-záéíóúüñ\s]", "", name.lower().strip())
    return re.sub(r"\s+", " ", n).strip()


def _find_qhemex(full_name: str, employees: list) -> dict | None:
    norm_target = _norm(full_name)
    for emp in employees:
        if emp.get("entity") != ENTITY:
            continue
        if _norm(emp.get("full_name", "")) == norm_target:
            return emp
    return None


def _period_to_date(period_label) -> str:
    if not period_label:
        return ""
    s = str(period_label).strip()
    return PERIOD_DATE_MAP.get(s, "2025-01-01")


def main():
    if not XLSX_PATH.exists():
        print(f"ERROR: {XLSX_PATH} not found")
        return

    print(f"Reading: {XLSX_PATH}")
    wb = openpyxl.load_workbook(str(XLSX_PATH), data_only=True)

    if "Employee Summary" not in wb.sheetnames:
        print("ERROR: 'Employee Summary' sheet not found")
        return

    ws = wb["Employee Summary"]
    print(f"  {ws.max_row - 2} employee rows in Employee Summary sheet")

    # Columns (0-indexed): #, Name, Base Salary/quincena, Internet Allowance,
    #                       Periods Present, First Period Seen, Last Period Seen, Notes
    rows = []
    for row in ws.iter_rows(min_row=3, values_only=True):  # skip header rows
        num = row[0]
        if num is None or not str(num).strip().isdigit() and not isinstance(num, (int, float)):
            continue
        name    = str(row[1]).strip() if row[1] else ""
        base    = float(row[2]) if row[2] else 0.0
        internet = float(row[3]) if row[3] else 0.0
        first_period = row[5]
        notes_raw = str(row[7]).strip() if row[7] else ""
        if not name:
            continue
        rows.append({
            "full_name":    name,
            "base_salary":  base,
            "internet":     internet,
            "first_period": first_period,
            "notes_raw":    notes_raw,
        })

    print(f"  {len(rows)} employees found")

    employees = json.loads(EMP_PATH.read_text(encoding="utf-8"))

    created = 0
    updated = 0

    for r in rows:
        full_name    = r["full_name"]
        base_sal     = r["base_salary"]
        internet     = r["internet"]
        hire_date    = _period_to_date(r["first_period"])
        annual_mxn   = round(base_sal * 24, 2)   # 24 quincenas per year

        note_parts = [f"QHE Mexico nómina 2025. Sueldo base: MXN ${base_sal:,.2f}/quincena"]
        if internet:
            note_parts.append(f"Ayuda internet: MXN ${internet:,.2f}")
        note_parts.append(f"Sueldo anual aprox: MXN ${annual_mxn:,.0f}")
        if r["notes_raw"]:
            note_parts.append(r["notes_raw"])
        notes = ". ".join(note_parts)

        emp = _find_qhemex(full_name, employees)
        if emp:
            emp["salary_mxn_quincena"]    = base_sal
            emp["internet_allowance_mxn"] = internet or None
            emp["annual_2025_mxn"]        = annual_mxn
            emp["hiring_company"]         = HIRING_COMPANY
            emp["pay_type"]               = emp.get("pay_type") or "Salary"
            emp["hire_date"]              = emp.get("hire_date") or hire_date
            if not emp.get("notes"):
                emp["notes"] = notes
            updated += 1
            print(f"  Updated: {full_name}")
        else:
            new_emp = {
                "id":                     str(uuid.uuid4()),
                "full_name":              full_name,
                "entity":                 ENTITY,
                "hiring_company":         HIRING_COMPANY,
                "status":                 "Active",
                "pay_type":               "Salary",
                "hire_date":              hire_date,
                "salary_mxn_quincena":    base_sal,
                "internet_allowance_mxn": internet or None,
                "annual_2025_mxn":        annual_mxn,
                "notes":                  notes,
            }
            employees.append(new_emp)
            created += 1
            print(f"  Created: {full_name}")

    EMP_PATH.write_text(
        json.dumps(employees, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    print(f"\nResults: {updated} updated, {created} created")
    print(f"Saved to {EMP_PATH}")

    mex = [e for e in employees if e.get("entity") == ENTITY]
    print(f"\nQHE Mexico employees in JSON ({len(mex)}):")
    for e in sorted(mex, key=lambda x: x["full_name"]):
        print(f"  {e['full_name']:<40} base={e.get('salary_mxn_quincena',0):>10,.2f} MXN/quincena  "
              f"annual≈{e.get('annual_2025_mxn',0):>12,.0f} MXN")


if __name__ == "__main__":
    main()
