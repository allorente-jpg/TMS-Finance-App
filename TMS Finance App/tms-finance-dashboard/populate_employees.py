"""
One-time script to populate employees.json from payroll CSV data.
"""
import csv
import json
import uuid
import re
from pathlib import Path
from collections import defaultdict

CSV_PATH = Path(__file__).parent.parent / "Payroll 2020 to 2025 TMS.csv"
OUT_PATH = Path.home() / ".tms-finance" / "employees.json"

def parse_dollar(val):
    if not val:
        return 0.0
    val = val.strip().replace("$", "").replace(",", "").replace('"', '')
    try:
        return float(val)
    except ValueError:
        return 0.0

def main():
    # Read all rows
    rows = []
    with open(CSV_PATH, "r", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        for row in reader:
            rows.append(row)

    # Group by employee name
    by_name = defaultdict(list)
    for row in rows:
        name = row.get("Name", "").strip().strip('"').lstrip('*').strip()
        if name:
            by_name[name].append(row)

    employees = []
    for name, pay_rows in sorted(by_name.items()):
        # Parse name: "Last, First M" -> full_name
        parts = name.split(",", 1)
        if len(parts) == 2:
            last = parts[0].strip()
            first = parts[1].strip()
            full_name = f"{first} {last}"
        else:
            full_name = name

        # Determine dates
        dates = []
        for r in pay_rows:
            d = r.get("Pay date", "").strip()
            if d:
                try:
                    month, day, year = d.split("/")
                    dates.append(f"{year}-{month.zfill(2)}-{day.zfill(2)}")
                except:
                    pass
        dates.sort()
        first_date = dates[0] if dates else ""
        last_date = dates[-1] if dates else ""

        # Determine if active (last pay date >= 2025-10-01)
        is_active = last_date >= "2025-10-01" if last_date else False

        # Determine employment type: salaried vs hourly
        # Salaried = semi-monthly (86.67 hrs), Hourly = weekly (~40 hrs)
        hours_list = []
        gross_list = []
        for r in pay_rows:
            h = r.get("Hours", "").strip().replace('"', '')
            g = parse_dollar(r.get("Gross pay", ""))
            try:
                h = float(h)
            except:
                h = 0
            hours_list.append(h)
            gross_list.append(g)

        avg_hours = sum(hours_list) / len(hours_list) if hours_list else 0

        # Check if most entries have ~86.67 hours (salaried semi-monthly)
        salaried_count = sum(1 for h in hours_list if 85 <= h <= 90)
        is_salaried = salaried_count > len(hours_list) * 0.4

        if is_salaried:
            employment_type = "Full-Time"
            pay_frequency = "Semi-Monthly"
            # Calculate annual salary from recent gross pay
            recent_gross = [g for g in gross_list[-6:] if g > 0]
            if recent_gross:
                semi_monthly = sum(recent_gross) / len(recent_gross)
                salary = round(semi_monthly * 24)
            else:
                salary = 0
        else:
            # Hourly
            # Determine rate from recent entries
            recent = pay_rows[-10:]
            rates = []
            for r in recent:
                h = r.get("Hours", "").strip().replace('"', '')
                g = parse_dollar(r.get("Gross pay", ""))
                try:
                    h = float(h)
                except:
                    h = 0
                if h > 0 and g > 0:
                    rates.append(g / h)
            hourly_rate = round(sum(rates) / len(rates), 2) if rates else 0

            if avg_hours < 25:
                employment_type = "Part-Time"
            else:
                employment_type = "Full-Time"
            pay_frequency = "Weekly"
            salary = hourly_rate  # Store hourly rate

        # Pay method
        methods = set()
        for r in pay_rows:
            m = r.get("Pay method", "").strip()
            if m:
                methods.add(m)
        pay_method = ", ".join(sorted(methods)) if methods else "Direct deposit"

        # Status
        if is_active:
            status = "Active"
        else:
            status = "Terminated"

        # Determine department heuristic based on pay level and type
        department = ""
        position = ""

        # Some known roles based on name/pay patterns
        name_lower = name.lower()
        if "llorente" in name_lower:
            department = "Executive"
            position = "CEO / Managing Partner"
        elif is_salaried and salary and salary > 90000:
            department = "Management"
        elif is_salaried:
            department = "Administration"
        else:
            department = "Warehouse"

        emp = {
            "id": str(uuid.uuid4()),
            "full_name": full_name,
            "position": position,
            "department": department,
            "employment_type": employment_type,
            "status": status,
            "hire_date": first_date,
            "termination_date": last_date if status == "Terminated" else "",
            "phone": "",
            "email": "",
            "address": "",
            "dob": "",
            "ssn_last4": "",
            "salary": str(salary) if salary else "",
            "pay_frequency": pay_frequency,
            "emergency_name": "",
            "emergency_phone": "",
            "emergency_relation": "",
            "documents": {
                "i9": False,
                "w4": False,
                "offerLetter": False,
                "nda": False,
                "handbook": False,
                "directDeposit": "Direct deposit" in pay_method,
                "driversLicense": False,
                "backgroundCheck": False,
                "drugTest": False,
                "nonCompete": False
            },
            "notes": f"Pay method: {pay_method}. {'Hourly rate: $' + str(salary) + '/hr' if pay_frequency == 'Weekly' else 'Annual salary: $' + f'{salary:,}'}. Total payroll entries: {len(pay_rows)}."
        }
        employees.append(emp)

    # Write output
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(employees, f, indent=2, ensure_ascii=False)

    print(f"Wrote {len(employees)} employee records to {OUT_PATH}")
    active = sum(1 for e in employees if e["status"] == "Active")
    terminated = sum(1 for e in employees if e["status"] == "Terminated")
    print(f"  Active: {active}, Terminated: {terminated}")

if __name__ == "__main__":
    main()
