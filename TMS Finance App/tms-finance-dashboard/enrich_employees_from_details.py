"""
enrich_employees_from_details.py
Merges every extractable field from 'Employee Details TMS.xls' (Gusto HR export)
into ~/.tms-finance/employees.json.

Fields populated / updated:
  Core HR:
    address, dob, gender, ssn_last4, hire_date, work_location,
    employment_type, status (Active/Terminated from * prefix)

  Pay:
    salary (current rate), pay_type (Salary/Hourly),
    pay_frequency (Semi-Monthly / Weekly),
    dd_account (DD last-4 digits)

  Tax:
    filing_status      – Federal filing status  (new field)
    withholding_allowances – allowances count    (new field, where present)
    extra_withholding  – additional $ amount     (new field, where present)

  Deductions / benefits:
    deductions         – list of {name, amount}  (new field)
    health_insurance   – plan name + amount      (new field, where present)

  Documents (set to True when data confirms they exist):
    documents.directDeposit   if DD account present
    documents.w4              always True (being in Gusto means W4 was completed)

  Notes:
    notes              enriched with pay method, deductions, tax info
"""
import json
import re
import uuid
from pathlib import Path

import xlrd

XLS_PATH = Path(__file__).parent.parent / "Payroll" / "Employee Details TMS.xls"
EMP_PATH = Path.home() / ".tms-finance" / "employees.json"


# ── name normalisation ────────────────────────────────────────────────────────

def _norm(name: str) -> str:
    """Lowercase, strip punctuation, collapse spaces — for matching."""
    n = re.sub(r"[^a-z\s]", "", name.lower().strip())
    return re.sub(r"\s+", " ", n).strip()


def _last_first(raw: str) -> tuple[str, str]:
    """
    Parse 'Last, First M' or 'Last First' into (last_tokens, first_token).
    Returns lowercase strings.
    """
    raw = raw.lstrip("*").strip()
    if "," in raw:
        last, rest = raw.split(",", 1)
        first_parts = rest.strip().split()
        first = first_parts[0].lower() if first_parts else ""
        return last.strip().lower(), first
    parts = raw.split()
    if len(parts) >= 2:
        return parts[-1].lower(), parts[0].lower()
    return raw.lower(), ""


def _best_match(xls_name: str, employees: list) -> dict | None:
    """
    Find the best employee record matching xls_name.
    Requires last-name token + first-name token both present in full_name.
    """
    xls_last, xls_first = _last_first(xls_name)
    xls_last_tokens = set(_norm(xls_last).split())

    best, best_score = None, 1

    for emp in employees:
        full = emp.get("full_name", "")
        full_norm = _norm(full)
        full_tokens = set(full_norm.split())

        last_overlap = len(xls_last_tokens & full_tokens)
        first_match  = xls_first and xls_first in full_tokens

        score = last_overlap * 2 + (1 if first_match else 0)
        if score > best_score and last_overlap >= 1 and first_match:
            best_score = score
            best = emp

    return best


# ── parsers ───────────────────────────────────────────────────────────────────

def _parse_col0(raw: str) -> dict:
    """Parse personal info cell → name_raw, address, dob, gender, terminated."""
    lines = [l.strip() for l in raw.split("\n") if l.strip()]
    name_raw = lines[0]
    terminated = name_raw.startswith("*")
    name_raw = name_raw.lstrip("*").strip()

    address_parts, dob, gender = [], "", ""
    for line in lines[1:]:
        if line.startswith("DOB:"):
            dob = line.replace("DOB:", "").strip()
        elif line.startswith("Gender:"):
            gender = line.replace("Gender:", "").strip()
        else:
            address_parts.append(line)
    address = ", ".join(address_parts)
    return dict(name_raw=name_raw, address=address, dob=dob,
                gender=gender, terminated=terminated)


def _parse_col1(raw: str) -> str:
    """Parse hire date 'mm/dd/yyyy' → 'yyyy-mm-dd'."""
    raw = raw.strip()
    try:
        m, d, y = raw.split("/")
        return f"{y}-{m.zfill(2)}-{d.zfill(2)}"
    except Exception:
        return raw


def _parse_col3(raw: str) -> dict:
    """Parse pay info cell."""
    result = dict(salary=0.0, pay_type="Hourly", pay_frequency="Weekly",
                  dd_accounts=[], deductions=[], health_insurance="",
                  contributions=[])

    # Salary
    m = re.search(r"Salary:\s*\$([\d,]+\.?\d*)/yr", raw)
    if m:
        result["salary"] = float(m.group(1).replace(",", ""))
        result["pay_type"] = "Salary"
        result["pay_frequency"] = "Semi-Monthly"

    # Hourly
    m = re.search(r"Hourly rate:\s*\$([\d,]+\.?\d*)/hr", raw)
    if m:
        result["salary"] = float(m.group(1).replace(",", ""))
        result["pay_type"] = "Hourly"
        result["pay_frequency"] = "Weekly"

    # DD accounts (last 4 digits)
    result["dd_accounts"] = re.findall(r"\.{2,4}(\d{4})", raw)

    # Deductions block
    ded_m = re.search(r"Deductions:(.*?)(?:Contributions:|$)", raw, re.DOTALL)
    if ded_m:
        ded_block = ded_m.group(1).strip()
        if ded_block.lower() not in ("none", "", "nan"):
            for line in ded_block.split("\n"):
                line = line.strip()
                if not line or line.lower() == "none":
                    continue
                # Parse "Name: $amount" or "Name : $amount"
                dm = re.match(r"(.+?):\s*\$([\d,]+\.?\d*)", line)
                if dm:
                    name = dm.group(1).strip()
                    amount = float(dm.group(2).replace(",", ""))
                    if any(kw in name.lower() for kw in ("health", "dental", "vision",
                                                          "medical", "united")):
                        if amount > 0:
                            result["health_insurance"] = f"{name}: ${amount:.2f}"
                        else:
                            result["health_insurance"] = name
                    else:
                        result["deductions"].append({"name": name, "amount": amount})

    # Contributions block
    con_m = re.search(r"Contributions:(.*?)(?:Time off:|$)", raw, re.DOTALL)
    if con_m:
        con_block = con_m.group(1).strip()
        if con_block.lower() not in ("none", "", "nan"):
            for line in con_block.split("\n"):
                line = line.strip()
                if not line or line.lower() == "none":
                    continue
                cm = re.match(r"(.+?):\s*\$([\d,]+\.?\d*)", line)
                if cm:
                    name = cm.group(1).strip()
                    amount = float(cm.group(2).replace(",", ""))
                    result["contributions"].append({"name": name, "amount": amount})

    return result


def _parse_col4(raw: str) -> dict:
    """Parse tax info cell."""
    result = dict(ssn_last4="", filing_status="",
                  withholding_allowances=None, extra_withholding=None,
                  deduction_amount=None)

    m = re.search(r"SSN:\s*\.+(\d{4})", raw)
    if m:
        result["ssn_last4"] = m.group(1)

    m = re.search(r"Fed:\s*(.+?)(?:\n|$)", raw)
    if m:
        result["filing_status"] = m.group(1).strip()

    m = re.search(r"Withholding allowances:\s*(\d+)", raw)
    if m:
        result["withholding_allowances"] = int(m.group(1))

    for pattern in (r"Extra withholding:\s*\$([\d,]+\.?\d*)",
                    r"Additional amount to withhold:\s*\$([\d,]+\.?\d*)"):
        m = re.search(pattern, raw)
        if m:
            result["extra_withholding"] = float(m.group(1).replace(",", ""))
            break

    m = re.search(r"Deductions amount:\s*\$([\d,]+\.?\d*)", raw)
    if m:
        result["deduction_amount"] = float(m.group(1).replace(",", ""))

    return result


def _location_to_state(work_location: str) -> str:
    loc = work_location.lower()
    if ", tx" in loc or "texas" in loc:
        return "TX"
    if ", fl" in loc or "florida" in loc:
        return "FL"
    if ", tn" in loc or "tennessee" in loc:
        return "TN"
    return ""


def _build_notes(pay: dict, tax: dict, col2: str) -> str:
    parts = []

    # Pay
    if pay["pay_type"] == "Salary":
        parts.append(f"Annual salary: ${int(pay['salary']):,}/yr")
    else:
        parts.append(f"Hourly rate: ${pay['salary']}/hr")

    if pay["dd_accounts"]:
        parts.append(f"DD account(s): {', '.join('....' + a for a in pay['dd_accounts'])}")

    # Federal tax
    if tax["filing_status"]:
        parts.append(f"Fed filing: {tax['filing_status']}")
    if tax["withholding_allowances"] is not None:
        parts.append(f"Withholding allowances: {tax['withholding_allowances']}")
    if tax["extra_withholding"]:
        parts.append(f"Extra withholding: ${tax['extra_withholding']:.2f}")
    if tax["deduction_amount"]:
        parts.append(f"Fed deduction: ${tax['deduction_amount']:.2f}")

    # Deductions
    for d in pay["deductions"]:
        parts.append(f"{d['name']}: ${d['amount']:.2f}")

    # Health insurance
    if pay["health_insurance"]:
        parts.append(f"Health ins: {pay['health_insurance']}")

    # Work location (short)
    if col2:
        state = _location_to_state(col2)
        city_map = {
            "medley": "Miami, FL", "doral": "Miami, FL",
            "hialeah": "Miami, FL", "homestead": "Miami, FL",
            "round rock": "Round Rock, TX", "rawhide": "Round Rock, TX",
            "austin": "Austin, TX", "chisholm": "Austin, TX",
            "mt. juliet": "Mt. Juliet, TN",
        }
        loc_short = next((v for k, v in city_map.items() if k in col2.lower()), col2)
        parts.append(f"Work location: {loc_short}")

    return ". ".join(parts)


# ── main ──────────────────────────────────────────────────────────────────────

def main():
    if not XLS_PATH.exists():
        print(f"ERROR: {XLS_PATH} not found")
        return

    print(f"Reading: {XLS_PATH}")
    wb   = xlrd.open_workbook(str(XLS_PATH))
    sh   = wb.sheets()[0]
    print(f"  {sh.nrows - 5} employee rows in XLS")

    employees = json.loads(EMP_PATH.read_text(encoding="utf-8"))
    tms_emps  = [e for e in employees if (e.get("entity") or "TMS") == "TMS"]
    print(f"  {len(tms_emps)} TMS employees in employees.json")

    matched = 0
    unmatched_xls = []

    for r in range(5, sh.nrows):
        raw0 = str(sh.cell_value(r, 0)).strip()
        if not raw0:
            continue

        p0  = _parse_col0(raw0)
        col1 = str(sh.cell_value(r, 1)).strip()
        col2 = str(sh.cell_value(r, 2)).strip()
        pay  = _parse_col3(str(sh.cell_value(r, 3)).strip())
        tax  = _parse_col4(str(sh.cell_value(r, 4)).strip())

        hire_date = _parse_col1(col1) if col1 else ""

        emp = _best_match(p0["name_raw"], tms_emps)
        if not emp:
            unmatched_xls.append(p0["name_raw"])
            continue

        matched += 1

        # ── Core HR ──────────────────────────────────────────────────────────
        emp["address"]          = p0["address"]      or emp.get("address", "")
        emp["dob"]              = p0["dob"]          or emp.get("dob", "")
        emp["gender"]           = p0["gender"]       or emp.get("gender", "")
        emp["hire_date"]        = hire_date          or emp.get("hire_date", "")
        emp["work_location"]    = col2               or emp.get("work_location", "")
        emp["status"]           = "Terminated" if p0["terminated"] else "Active"

        # ── Pay ──────────────────────────────────────────────────────────────
        emp["salary"]           = str(pay["salary"])
        emp["pay_type"]         = pay["pay_type"]
        emp["pay_frequency"]    = pay["pay_frequency"]
        emp["employment_type"]  = "Full-Time"

        if pay["dd_accounts"]:
            emp["dd_account"]   = ", ".join(f"....{a}" for a in pay["dd_accounts"])

        # ── Tax ──────────────────────────────────────────────────────────────
        emp["ssn_last4"]                = tax["ssn_last4"] or emp.get("ssn_last4", "")
        emp["filing_status"]            = tax["filing_status"]
        if tax["withholding_allowances"] is not None:
            emp["withholding_allowances"] = tax["withholding_allowances"]
        if tax["extra_withholding"] is not None:
            emp["extra_withholding"]      = tax["extra_withholding"]
        if tax["deduction_amount"] is not None:
            emp["fed_deduction_amount"]   = tax["deduction_amount"]

        # ── Deductions / benefits ─────────────────────────────────────────────
        if pay["deductions"]:
            emp["deductions"]       = pay["deductions"]
        if pay["health_insurance"]:
            emp["health_insurance"] = pay["health_insurance"]
        if pay["contributions"]:
            emp["contributions"]    = pay["contributions"]

        # ── Documents ────────────────────────────────────────────────────────
        docs = emp.setdefault("documents", {})
        # W-4: confirmed by presence of federal filing status in Gusto
        if tax["filing_status"]:
            docs["w4"] = True
        # Direct deposit: confirmed by DD account number
        docs["directDeposit"] = bool(pay["dd_accounts"])

        # ── Notes ─────────────────────────────────────────────────────────────
        emp["notes"] = _build_notes(pay, tax, col2)

    # Save
    EMP_PATH.write_text(
        json.dumps(employees, indent=2, ensure_ascii=False), encoding="utf-8"
    )

    print(f"\nResults:")
    print(f"  Matched & enriched: {matched}")
    print(f"  Unmatched XLS rows ({len(unmatched_xls)}):")
    for n in unmatched_xls:
        print(f"    - {n}")
    print(f"\nSaved to {EMP_PATH}")

    # Field fill summary
    tms_after = [e for e in employees if (e.get("entity") or "TMS") == "TMS"]
    check_fields = [
        "address", "dob", "gender", "ssn_last4", "hire_date", "work_location",
        "salary", "pay_type", "filing_status", "withholding_allowances",
        "dd_account", "health_insurance", "deductions",
        "documents.w4", "documents.directDeposit",
    ]
    print(f"\nField fill rates after enrichment ({len(tms_after)} TMS employees):")
    for f in check_fields:
        if "." in f:
            outer, inner = f.split(".", 1)
            count = sum(1 for e in tms_after if e.get(outer, {}).get(inner))
        else:
            count = sum(1 for e in tms_after if e.get(f))
        print(f"  {f:<35} {count:>3}/{len(tms_after)}")


if __name__ == "__main__":
    main()
