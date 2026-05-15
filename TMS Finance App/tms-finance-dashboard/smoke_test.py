#!/usr/bin/env python3
"""
Smoke test — validates P&L output against audited northstar figures.

Usage:
    python3 smoke_test.py <path_to_2024.csv> <path_to_2025.csv>

Exit codes:
    0 = all checks passed
    1 = one or more mismatches
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from utils.config_manager import init_config, load_account_mapping, load_class_mapping
from utils.data_loader import parse_csv
from utils.aggregator import calc_pnl, calc_pnl_by_account

# ── Tolerance ─────────────────────────────────────────────────────────────────
# Allow ±$1 rounding difference per line
TOLERANCE = 1.0

# ── Northstar: summary-level ──────────────────────────────────────────────────
# Notes on mapping to our system:
#   QB "Total Operating Expenses" = our opex + depreciation
#   QB "Operating Income"         = our net_ordinary_income
NORTHSTAR_SUMMARY = {
    2024: {
        "revenue":            11_357_944,
        "total_cogs":          7_186_669,   # includes TMS-01..08 reclassifications (Rent+Payroll→COGS)
        "gross_profit":        4_171_275,
        "total_opex":          3_674_229,
        "operating_income":      497_046,
        "other_income":           35_514,
        "other_expenses":        145_020,
        "net_income":            387_540,
    },
    2025: {
        "revenue":            17_582_569,
        "total_cogs":         11_924_514,   # includes TMS-01..08 reclassifications (Rent+Payroll→COGS)
        "gross_profit":        5_658_056,
        "total_opex":          4_330_578,
        "operating_income":    1_327_478,
        "other_income":          107_252,
        "other_expenses":        884_662,   # 2025 "Other Expense" acct has -$142,661 (QB data issue)
        "net_income":            550_067,
    },
}

# ── Northstar: OPEX + Depreciation account-level ──────────────────────────────
# Keys = our display_labels (not raw QB account names).
# QB shows "Depreciation Expense" inside Operating Expenses, so it's included here.
# display_label differences vs QB screen:
#   QB "Depreciation Expense"                  → our "Depreciation"
#   QB "Dues and Subscriptions"                → our "Dues & Subscriptions"
#   QB "Postage and Delivery"                  → our "Postage & Delivery"
#   QB "Small Furniture, Fixtures & Equipment" → our "Small Furniture & Equipment"
NORTHSTAR_OPEX_ACCOUNTS = {
    2024: {
        "Bank Service Charges":          30_294,
        "Business License & Fees":        1_007,
        "Car and Truck Expense":         24_835,
        "Cleaning Expense":              42_627,
        "Charitable Contributions":         842,
        "Depreciation":                 116_464,
        "Dues & Subscriptions":          54_525,
        "Insurance Expense":            352_097,
        "Interest Expense":              65_935,
        "Marketing Expense":             65_616,
        "Office Equipment":              13_428,
        "Office Expenses":                1_049,
        "Office Supplies":               19_314,
        "Office Taxes":                   1_084,
        "Payroll Service Fees":              55,
        "Payroll Taxes":                163_632,
        "Payroll Wages and Salaries":  1_052_354,   # post TMS-05/07 reclassification to COGS
        "Postage & Delivery":             1_093,
        "Printing and Reproduction":        472,
        "Professional Development":      14_230,
        "Professional Fees":          1_128_899,   # excl. Professional Fees LP ($60K)
        "Professional Fees LP":          60_000,
        "Reimbursable Expenses":          6_513,
        "Rent":                         125_196,   # post TMS-01/03 reclassification to COGS
        "Repairs":                       59_551,
        "Small Furniture & Equipment":   12_433,
        "Telephone and Fax":             58_791,
        "Transportation Expenses":        8_043,
        "Travel & Entertainment":       183_643,
        "Vendor Payment Advancement":    10_209,
    },
    2025: {
        "Bank Service Charges":          88_777,
        "Business License & Fees":        7_407,
        "Car and Truck Expense":         16_296,
        "Cleaning Expense":              38_342,
        "Charitable Contributions":       6_180,
        "Depreciation":                  34_242,
        "Dues & Subscriptions":          81_261,
        "Insurance Expense":            377_452,
        "Interest Expense":              50_447,
        "Marketing Expense":              9_102,
        "Office Equipment":              13_622,
        "Office Expenses":               11_795,
        "Office Supplies":               23_153,
        "Office Taxes":                   4_557,
        "Payroll Taxes":                190_718,
        "Payroll Wages and Salaries":  1_385_184,   # post TMS-05/07/09/10 reclassification to COGS
        "Postage & Delivery":               711,
        "Professional Development":      14_038,
        "Professional Fees":          1_145_629,   # excl. Professional Fees LP ($621K)
        "Professional Fees LP":         375_000,   # post TMS-09/10 reclassification to Payroll
        "Reimbursable Expenses":            849,
        "Rent":                         191_991,   # post TMS-01/03 reclassification to COGS
        "Repairs":                       14_057,
        "Telephone and Fax":             52_880,
        "Transportation Expenses":       13_848,
        "Travel & Entertainment":       183_040,
    },
}

# ── Northstar: Other Expenses (Note 8) account-level ─────────────────────────
NORTHSTAR_OTHER_EXP_ACCOUNTS = {
    2024: {
        "Allowance for Doubtful Accounts": 134_663,
        "Amortization Expense":           2_307,
        "Insurance Claims":               6_624,
        "Other Expense":                  1_426,
    },
    2025: {
        "Accrued Expenses":             275_000,
        "Allowance for Doubtful Accounts":   15,
        "Amortization Expense":           2_307,
        "Insurance Claims":             750_001,
        "Other Expense":               -142_661,   # QB data issue: needs reclassification
    },
}

# ─────────────────────────────────────────────────────────────────────────────

GREEN  = "\033[92m"
RED    = "\033[91m"
YELLOW = "\033[93m"
BOLD   = "\033[1m"
RESET  = "\033[0m"

def fmt(n: float) -> str:
    return f"{n:>14,.0f}"

def _check(label: str, actual: float, expected: float, failures: list) -> str:
    diff = actual - expected
    if abs(diff) <= TOLERANCE:
        return f"  {GREEN}✓{RESET}  {label:<45} {fmt(actual)}  expected {fmt(expected)}"
    else:
        failures.append(label)
        sign = "+" if diff > 0 else ""
        return (f"  {RED}✗{RESET}  {label:<45} {fmt(actual)}  expected {fmt(expected)}"
                f"  {RED}({sign}{diff:,.0f}){RESET}")


def run_year(year: int, csv_path: str,
             account_mapping: dict, class_mapping: dict,
             global_failures: list) -> None:

    print(f"\n{BOLD}{'─'*70}{RESET}")
    print(f"{BOLD}  {year}  —  {Path(csv_path).name}{RESET}")
    print(f"{BOLD}{'─'*70}{RESET}")

    try:
        df, unmapped_accts, unmapped_cls = parse_csv(csv_path, account_mapping, class_mapping)
    except Exception as e:
        print(f"  {RED}ERROR loading file: {e}{RESET}")
        global_failures.append(f"{year}: file load error")
        return

    # TMS reclassification JEs are dated 12/31 of prior year but belong to the
    # year in the Name field.  Reassign fiscal_year so they land in the correct period.
    import re as _re
    _TMS_IDS = {"TMS-01","TMS-02","TMS-03","TMS-04","TMS-05","TMS-06","TMS-07","TMS-08","TMS-09","TMS-10"}
    tms_mask = df["TxnId"].isin(_TMS_IDS)
    if tms_mask.any():
        for idx in df.index[tms_mask]:
            name = str(df.at[idx, "Name"])
            m = _re.search(r"(20\d{2})", name)
            if m:
                df.at[idx, "fiscal_year"] = int(m.group(1))

    # Filter to requested year
    df = df[df["fiscal_year"] == year]

    if unmapped_accts:
        print(f"  {YELLOW}⚠ Unmapped accounts ({len(unmapped_accts)}): {', '.join(unmapped_accts[:5])}"
              f"{'...' if len(unmapped_accts) > 5 else ''}{RESET}")
    if unmapped_cls:
        print(f"  {YELLOW}⚠ Unmapped classes  ({len(unmapped_cls)}): {', '.join(unmapped_cls[:5])}"
              f"{'...' if len(unmapped_cls) > 5 else ''}{RESET}")

    pnl = calc_pnl(df)
    account_rows = calc_pnl_by_account(df)

    # Build account lookup: display_label -> amount
    # For OPEX comparison, include both OPEX and Depreciation (QB shows Depn inside OpEx)
    opex_actuals: dict[str, float] = {}
    other_exp_actuals: dict[str, float] = {}
    for row in account_rows:
        label  = row["display_label"]
        amount = row["amount"]
        if row["pl_category"] in ("OPEX", "Depreciation"):
            opex_actuals[label] = opex_actuals.get(label, 0.0) + amount
        elif row["pl_category"] == "Other Expenses":
            other_exp_actuals[label] = other_exp_actuals.get(label, 0.0) + amount

    ns   = NORTHSTAR_SUMMARY[year]
    failures: list[str] = []

    # ── Summary ───────────────────────────────────────────────────────────────
    print(f"\n  {'Summary':}")
    print(_check("Revenue",          pnl["revenue"],                          ns["revenue"],          failures))
    print(_check("Total COGS",       pnl["total_cogs"],                       ns["total_cogs"],       failures))
    print(_check("Gross Profit",     pnl["gross_profit"],                     ns["gross_profit"],     failures))
    print(_check("Total OpEx (incl. Depn)", pnl["opex"] + pnl["depreciation"], ns["total_opex"],     failures))
    print(_check("Operating Income", pnl["net_ordinary_income"],              ns["operating_income"], failures))
    print(_check("Other Income",     pnl["other_income"],                     ns["other_income"],     failures))
    print(_check("Other Expenses",   pnl["other_expenses"],                   ns["other_expenses"],   failures))
    print(_check("Net Income",       pnl["net_income"],                       ns["net_income"],       failures))

    # ── OPEX account-level ────────────────────────────────────────────────────
    print(f"\n  {'OPEX + Depreciation accounts':}")
    ns_opex = NORTHSTAR_OPEX_ACCOUNTS[year]
    all_labels = sorted(set(list(ns_opex.keys()) + list(opex_actuals.keys())))
    for label in all_labels:
        actual   = opex_actuals.get(label, 0.0)
        expected = ns_opex.get(label, 0.0)
        if actual == 0.0 and expected == 0.0:
            continue
        print(_check(label, actual, expected, failures))

    # ── Other Expenses account-level ──────────────────────────────────────────
    print(f"\n  {'Other Expenses (Note 8) accounts':}")
    ns_oe = NORTHSTAR_OTHER_EXP_ACCOUNTS[year]
    all_oe_labels = sorted(set(list(ns_oe.keys()) + list(other_exp_actuals.keys())))
    for label in all_oe_labels:
        actual   = other_exp_actuals.get(label, 0.0)
        expected = ns_oe.get(label, 0.0)
        if actual == 0.0 and expected == 0.0:
            continue
        print(_check(label, actual, expected, failures))

    # ── Result ────────────────────────────────────────────────────────────────
    if failures:
        print(f"\n  {RED}{BOLD}FAIL — {len(failures)} mismatch(es){RESET}")
        global_failures.extend([f"{year}/{f}" for f in failures])
    else:
        print(f"\n  {GREEN}{BOLD}PASS — all checks match{RESET}")


def main() -> None:
    if len(sys.argv) < 3:
        print(f"Usage: python3 smoke_test.py <2024.csv> <2025.csv>")
        sys.exit(1)

    path_2024, path_2025 = sys.argv[1], sys.argv[2]

    # Always push the latest bundled defaults so stale user configs don't mask issues
    from utils.config_manager import reset_to_defaults
    reset_to_defaults()
    account_mapping = load_account_mapping()
    class_mapping   = load_class_mapping()

    global_failures: list[str] = []

    run_year(2024, path_2024, account_mapping, class_mapping, global_failures)
    run_year(2025, path_2025, account_mapping, class_mapping, global_failures)

    print(f"\n{'═'*70}")
    if global_failures:
        print(f"{RED}{BOLD}OVERALL: FAIL — {len(global_failures)} check(s) failed{RESET}")
        for f in global_failures:
            print(f"  {RED}• {f}{RESET}")
        sys.exit(1)
    else:
        print(f"{GREEN}{BOLD}OVERALL: PASS — all {2024} and {2025} checks match northstar{RESET}")
        sys.exit(0)


if __name__ == "__main__":
    main()
