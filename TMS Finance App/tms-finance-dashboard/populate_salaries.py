"""
One-time script to populate salaries.json from the
'Salarios y Bonos 2023 a 2025 TMS and QHE.xlsm' workbook.
"""
import json
import openpyxl
from pathlib import Path
from datetime import datetime

XLSX_PATH = Path(__file__).parent.parent / "Salarios y Bonos 2023 a 2025 TMS and QHE.xlsm"
OUT_PATH = Path.home() / ".tms-finance" / "salaries.json"


def _num(v, default=0):
    if v is None:
        return default
    s = str(v).strip().replace(",", "").replace("$", "").replace(" ", "")
    if s in ("", "-", " -   ", " -    "):
        return default
    try:
        return float(s)
    except ValueError:
        return default


def _date(v):
    if v is None:
        return ""
    if isinstance(v, datetime):
        return v.strftime("%Y-%m-%d")
    return str(v)[:10]


def _pct(v):
    n = _num(v, None)
    if n is None:
        return None
    if abs(n) < 1:
        return round(n * 100, 1)
    return round(n, 1)


def parse_tms_sheet(wb):
    ws = wb["Salarios y Bonos 2023 a 2025 TM"]
    employees = []

    for row in ws.iter_rows(min_row=3, values_only=True):
        name = row[0]
        if not name or str(name).strip() in ("", "Total"):
            continue
        if str(name).strip().startswith("Peterson"):
            # Contractor — still include
            pass

        emp = {
            "entity": "TMS",
            "name": str(name).strip(),
            "performance": str(row[1] or "").strip(),  # H M L
            "hire_date": _date(row[2]),
            "position": str(row[3] or "").strip(),
            "level": str(row[4] or "").strip(),
            "tenure_years": round(_num(row[5]), 1),

            # Monthly salary
            "monthly_2023": _num(row[7]),
            "monthly_2024": _num(row[8]),
            "monthly_2025": _num(row[9]),

            # Annual salary
            "annual_2023": _num(row[11]),
            "annual_2024": _num(row[12]),
            "annual_pct_change_2024": _pct(row[13]),
            "annual_2025": _num(row[14]),
            "annual_pct_change_2025": _pct(row[15]),

            # Market reference
            "market_salary": _num(row[17]),
            "pct_of_market": _pct(row[18]),

            # Bonus $
            "bonus_2022": _num(row[20]),
            "bonus_2023": _num(row[21]),
            "bonus_2024": _num(row[22]),

            # Bonus in months
            "bonus_months_target": _num(row[24]),
            "bonus_months_2022": _num(row[25]),
            "bonus_months_2023": _num(row[26]),
            "bonus_months_2024": _num(row[27]),

            # Salary increase 2025
            "increase_2025_pct": _pct(row[39]),
            "new_salary_2025": _num(row[40]),
        }

        employees.append(emp)

    return employees


def parse_qhe_sheet(wb):
    ws = wb["QHE Mexico"]
    employees = []

    for row in ws.iter_rows(min_row=3, values_only=True):
        name = row[0]
        if not name or str(name).strip() in ("", "Total"):
            continue

        emp = {
            "entity": "QHE Mexico",
            "name": str(name).strip(),
            "performance": str(row[2] or "").strip(),  # col C (H M L)
            "hire_date": _date(row[1]),
            "position": str(row[3] or "").strip(),
            "level": str(row[4] or "").strip(),
            "tenure_years": round(_num(row[5]), 1),

            # Monthly salary (MXN)
            "monthly_2023": _num(row[7]),
            "monthly_2024": _num(row[8]),
            "monthly_2025": _num(row[9]),

            # Annual salary (MXN)
            "annual_2023": _num(row[11]),
            "annual_2024": _num(row[12]),
            "annual_pct_change_2024": _pct(row[13]),
            "annual_2025": _num(row[14]),
            "annual_pct_change_2025": _pct(row[15]),

            # Market reference
            "market_salary": _num(row[17]),
            "pct_of_market": _pct(row[18]),

            # Bonus $
            "bonus_2022": _num(row[20]),
            "bonus_2023": _num(row[21]),
            "bonus_2024": _num(row[22]),

            # Bonus in months
            "bonus_months_target": _num(row[24]),
            "bonus_months_2022": _num(row[25]),
            "bonus_months_2023": _num(row[26]),
            "bonus_months_2024": _num(row[27]),

            # Salary increase
            "increase_2025_pct": _pct(row[39]),
            "new_salary_2025": _num(row[40]),
        }

        employees.append(emp)

    return employees


def main():
    wb = openpyxl.load_workbook(str(XLSX_PATH), read_only=True, data_only=True)

    tms = parse_tms_sheet(wb)
    qhe = parse_qhe_sheet(wb)

    data = {
        "tms_employees": tms,
        "qhe_employees": qhe,
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)

    print(f"Wrote salary data to {OUT_PATH}")
    print(f"  TMS employees: {len(tms)}")
    print(f"  QHE Mexico employees: {len(qhe)}")

    # Print summary
    tms_total_2025 = sum(e["annual_2025"] for e in tms)
    qhe_total_2025 = sum(e["annual_2025"] for e in qhe)
    tms_bonus_2024 = sum(e["bonus_2024"] for e in tms)
    qhe_bonus_2024 = sum(e["bonus_2024"] for e in qhe)
    print(f"  TMS total annual salaries 2025: ${tms_total_2025:,.0f}")
    print(f"  QHE total annual salaries 2025: ${qhe_total_2025:,.0f} MXN")
    print(f"  TMS total bonuses 2024: ${tms_bonus_2024:,.0f}")
    print(f"  QHE total bonuses 2024: ${qhe_bonus_2024:,.0f} MXN")


if __name__ == "__main__":
    main()
