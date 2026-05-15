"""
Populate contractors.json from Contractor Payments 2020 to 2025 TMS.xlsx.
Extracts per-contractor: name, pay method, status, first/last payment,
yearly totals, payment count, average payment.
"""
import json
import re
import uuid
from collections import defaultdict
from datetime import datetime
from pathlib import Path

import openpyxl

SRC = Path(__file__).parent.parent / "Payroll" / "Contractor Payments 2020 to 2025 TMS.xlsx"
OUT = Path.home() / ".tms-finance" / "contractors.json"


def clean_name(name: str) -> str:
    """Remove suffixes like (deleted-1), (deleted), trailing ' 1'."""
    n = re.sub(r'\s*\(deleted(?:-\d+)?\)', '', name).strip()
    n = re.sub(r'\s+1$', '', n).strip()
    n = re.sub(r'\s+', ' ', n)  # collapse double spaces
    return n


def main():
    wb = openpyxl.load_workbook(str(SRC), data_only=True)
    ws = wb["Sheet1"]

    # Parse all rows
    payments = []
    for row in ws.iter_rows(min_row=2, values_only=True):
        pay_date, contractor, typ, pay_method, pay_status, category, amount = row
        if not contractor or not pay_date:
            continue
        if isinstance(pay_date, str):
            pay_date = datetime.strptime(pay_date, "%m/%d/%Y")
        payments.append({
            "date": pay_date,
            "name": clean_name(str(contractor)),
            "pay_method": str(pay_method or ""),
            "amount": float(amount or 0),
        })

    # Group by contractor
    by_name = defaultdict(list)
    for p in payments:
        by_name[p["name"]].append(p)

    contractors = []
    for name, pays in sorted(by_name.items()):
        dates = sorted(p["date"] for p in pays)
        first_date = dates[0].strftime("%Y-%m-%d") if dates else ""
        last_date = dates[-1].strftime("%Y-%m-%d") if dates else ""

        # Yearly totals
        yearly = defaultdict(float)
        yearly_count = defaultdict(int)
        for p in pays:
            yr = p["date"].year
            yearly[yr] += p["amount"]
            yearly_count[yr] += 1

        # Most common pay method
        methods = [p["pay_method"] for p in pays if p["pay_method"]]
        pay_method = max(set(methods), key=methods.count) if methods else ""

        total_paid = sum(p["amount"] for p in pays)
        payment_count = len(pays)
        avg_payment = total_paid / payment_count if payment_count else 0

        # Active if last payment in 2025
        last_year = dates[-1].year if dates else 0
        status = "Active" if last_year >= 2025 else "Inactive"

        contractors.append({
            "id": str(uuid.uuid4()),
            "full_name": name,
            "employment_type": "Contractor",
            "pay_method": pay_method,
            "status": status,
            "first_payment": first_date,
            "last_payment": last_date,
            "total_paid": round(total_paid, 2),
            "payment_count": payment_count,
            "avg_payment": round(avg_payment, 2),
            "yearly_payments": {str(yr): round(amt, 2) for yr, amt in sorted(yearly.items())},
            "yearly_count": {str(yr): cnt for yr, cnt in sorted(yearly_count.items())},
            "phone": "",
            "email": "",
            "address": "",
            "ein_ssn_last4": "",
            "w9_on_file": False,
            "notes": "",
        })

    OUT.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(contractors, f, indent=2, ensure_ascii=False)

    active = sum(1 for c in contractors if c["status"] == "Active")
    total_all = sum(c["total_paid"] for c in contractors)
    print(f"Wrote {len(contractors)} contractors to {OUT}")
    print(f"  Active: {active}, Inactive: {len(contractors) - active}")
    print(f"  Total paid (all time): ${total_all:,.2f}")


if __name__ == "__main__":
    main()
