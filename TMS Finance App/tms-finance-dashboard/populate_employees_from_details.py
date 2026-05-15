"""
Populate employees.json from 'Employee Details TMS.xls' (Gusto export).

This is an alternative/supplement to populate_employees.py (which reads
the payroll CSV). This script reads the richer HR details file and produces
the same employees.json schema.

Output: ~/.tms-finance/employees.json
"""
import re
import json
import uuid
from pathlib import Path

import xlrd

XLS_PATH = Path(__file__).parent.parent / "Payroll" / "Employee Details TMS.xls"
OUT_PATH = Path.home() / ".tms-finance" / "employees.json"

# Work location → (entity, location_label)
LOCATION_MAP = {
    "medley":       ("TMS",  "Miami, FL"),
    "doral":        ("TMS",  "Miami, FL"),
    "hialeah":      ("TMS",  "Miami, FL"),
    "homestead":    ("TMS",  "Miami, FL"),
    "round rock":   ("TMS",  "Austin, TX"),
    "austin":       ("TMS",  "Austin, TX"),
    "chisholm":     ("TMS",  "Austin, TX"),
}


# ── helpers ──────────────────────────────────────────────────────────────────

def parse_name(raw: str):
    """
    'Last, First M\\n\\nAddress\\n\\nDOB: ...\\n\\nGender: ...'
    → full_name, address, dob, gender
    """
    lines = [l.strip() for l in raw.split("\n") if l.strip()]
    name_line = lines[0].lstrip("*").strip()

    # Convert "Last, First M" → "First M Last"
    if "," in name_line:
        last, rest = name_line.split(",", 1)
        full_name = f"{rest.strip()} {last.strip()}"
    else:
        full_name = name_line

    address = ""
    dob = ""
    gender = ""
    addr_parts = []
    for line in lines[1:]:
        if line.startswith("DOB:"):
            # DOB: mm/dd/yyyy  — year is redacted as "yyyy"
            dob = line.replace("DOB:", "").strip()
        elif line.startswith("Gender:"):
            gender = line.replace("Gender:", "").strip()
        else:
            addr_parts.append(line)
    address = ", ".join(addr_parts)

    return full_name, address, dob, gender


def parse_hire_date(raw: str) -> str:
    raw = raw.strip()
    if not raw:
        return ""
    try:
        m, d, y = raw.split("/")
        return f"{y}-{m.zfill(2)}-{d.zfill(2)}"
    except Exception:
        return raw


def parse_pay_info(raw: str):
    """
    Returns salary (float), pay_type ('Salary'|'Hourly'), pay_method (str),
    dd_account (str), deductions (str).
    """
    salary = 0.0
    pay_type = "Hourly"
    pay_method = ""
    dd_account = ""
    deductions = ""

    # Salary
    m = re.search(r"Salary:\s*\$([\d,]+\.?\d*)/yr", raw)
    if m:
        salary = float(m.group(1).replace(",", ""))
        pay_type = "Salary"

    # Hourly rate
    m = re.search(r"Hourly rate:\s*\$([\d,]+\.?\d*)/hr", raw)
    if m:
        salary = float(m.group(1).replace(",", ""))
        pay_type = "Hourly"

    # Pay method / DD account(s)
    # "Pay method: DD, ....8080" or "Pay method: \nDD1, ....6393\nDD2, ....5159"
    m = re.search(r"Pay method:(.*?)(?:Deductions:|$)", raw, re.DOTALL)
    if m:
        pm_block = m.group(1).strip()
        # Grab last-4 digits
        accounts = re.findall(r"\.{2,4}(\d{4})", pm_block)
        dd_account = ", ".join(f"....{a}" for a in accounts)
        pay_method = "Direct deposit" if accounts else pm_block.split("\n")[0].strip()

    # Deductions summary
    m = re.search(r"Deductions:(.*?)(?:Contributions:|$)", raw, re.DOTALL)
    if m:
        ded = m.group(1).strip()
        if ded.lower() != "none":
            deductions = ded

    return salary, pay_type, pay_method, dd_account, deductions


def parse_tax_info(raw: str):
    """Returns ssn_last4, filing_status."""
    ssn_last4 = ""
    filing_status = ""

    m = re.search(r"SSN:\s*\.+(\d{4})", raw)
    if m:
        ssn_last4 = m.group(1)

    m = re.search(r"Fed:\s*(.+?)(?:\n|$)", raw)
    if m:
        filing_status = m.group(1).strip()

    return ssn_last4, filing_status


def location_to_dept(work_location: str, pay_type: str, salary: float):
    """Infer department from work location and pay info."""
    loc_lower = work_location.lower()

    # Office locations
    office_locations = ["rawhide", "suite 316", "suite 830", "suite 100", "chisholm"]
    is_office = any(kw in loc_lower for kw in office_locations)

    if pay_type == "Salary":
        if salary >= 80000:
            return "Management"
        return "Administration"
    elif is_office:
        return "Administration"
    else:
        return "Warehouse"


def location_to_entity_label(work_location: str):
    loc_lower = work_location.lower()
    for key, (entity, label) in LOCATION_MAP.items():
        if key in loc_lower:
            return entity, label
    return "TMS", ""


# ── main ─────────────────────────────────────────────────────────────────────

def main():
    wb = xlrd.open_workbook(str(XLS_PATH))
    sh = wb.sheets()[0]

    employees = []

    for r in range(sh.nrows):
        col0 = str(sh.cell_value(r, 0)).strip()

        # Skip header rows (rows 0-4) and empty rows
        if not col0 or r < 5:
            continue

        # Detect terminated employees (name prefixed with *)
        is_terminated = col0.startswith("*")

        col1 = str(sh.cell_value(r, 1)).strip()
        col2 = str(sh.cell_value(r, 2)).strip()
        col3 = str(sh.cell_value(r, 3)).strip()
        col4 = str(sh.cell_value(r, 4)).strip()

        full_name, address, dob, gender = parse_name(col0)
        hire_date = parse_hire_date(col1)
        salary, pay_type, pay_method, dd_account, deductions = parse_pay_info(col3)
        ssn_last4, filing_status = parse_tax_info(col4)

        entity, location_label = location_to_entity_label(col2)
        department = location_to_dept(col2, pay_type, salary)
        status = "Terminated" if is_terminated else "Active"

        if pay_type == "Salary":
            employment_type = "Full-Time"
            pay_frequency = "Semi-Monthly"
            salary_display = str(int(salary))
        else:
            # Hourly
            employment_type = "Full-Time"
            pay_frequency = "Weekly"
            salary_display = str(salary)

        has_dd = bool(dd_account)

        notes_parts = []
        if pay_type == "Salary":
            notes_parts.append(f"Annual salary: ${int(salary):,}/yr")
        else:
            notes_parts.append(f"Hourly rate: ${salary}/hr")
        if dd_account:
            notes_parts.append(f"DD account: {dd_account}")
        if deductions:
            notes_parts.append(f"Deductions: {deductions}")
        if filing_status:
            notes_parts.append(f"Fed filing: {filing_status}")
        if location_label:
            notes_parts.append(f"Work location: {location_label}")

        emp = {
            "id": str(uuid.uuid4()),
            "full_name": full_name,
            "position": "",
            "department": department,
            "entity": entity,
            "employment_type": employment_type,
            "status": status,
            "hire_date": hire_date,
            "termination_date": "",
            "phone": "",
            "email": "",
            "address": address,
            "dob": dob,
            "ssn_last4": ssn_last4,
            "gender": gender,
            "salary": salary_display,
            "pay_frequency": pay_frequency,
            "pay_type": pay_type,
            "work_location": col2,
            "emergency_name": "",
            "emergency_phone": "",
            "emergency_relation": "",
            "documents": {
                "i9": False,
                "w4": False,
                "offerLetter": False,
                "nda": False,
                "handbook": False,
                "directDeposit": has_dd,
                "driversLicense": False,
                "backgroundCheck": False,
                "drugTest": False,
                "nonCompete": False,
            },
            "notes": ". ".join(notes_parts),
        }
        employees.append(emp)

    # Write output
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(employees, f, indent=2, ensure_ascii=False)

    active = sum(1 for e in employees if e["status"] == "Active")
    terminated = sum(1 for e in employees if e["status"] == "Terminated")
    salaried = sum(1 for e in employees if e["pay_type"] == "Salary")
    hourly = sum(1 for e in employees if e["pay_type"] == "Hourly")

    print(f"Wrote {len(employees)} employee records to {OUT_PATH}")
    print(f"  Active: {active}, Terminated: {terminated}")
    print(f"  Salaried: {salaried}, Hourly: {hourly}")


if __name__ == "__main__":
    main()
