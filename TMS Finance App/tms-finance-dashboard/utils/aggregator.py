"""
Aggregator: all P&L math lives here.
All inputs are DataFrames produced by data_loader.parse_csv().
Sign convention: amounts are already normalised (revenue is positive).
"""
from __future__ import annotations

import csv
import pandas as pd

# ─── P&L category constants ────────────────────────────────────────────────
CAT_REVENUE = "Revenue"
CAT_OTHER_INCOME = "Other Income"
CAT_COGS_T = "COGS - Transportation"
CAT_COGS_W = "COGS - Warehouse"
CAT_OPEX = "OPEX"
CAT_DEPRECIATION = "Depreciation"
CAT_OTHER_EXPENSES = "Other Expenses"
CAT_EXCLUDE = "Exclude"
CAT_UNMAPPED = "Unmapped"

PNL_CATEGORIES = {CAT_REVENUE, CAT_OTHER_INCOME, CAT_COGS_T, CAT_COGS_W, CAT_OPEX, CAT_DEPRECIATION, CAT_OTHER_EXPENSES}


def _pnl_df(df: pd.DataFrame) -> pd.DataFrame:
    """Return only P&L rows (exclude balance-sheet, BS- prefixed, and unmapped)."""
    mask = df["pl_category"].isin(PNL_CATEGORIES)
    return df[mask].copy()


def _revenue_sign(df: pd.DataFrame) -> pd.DataFrame:
    """
    Revenue (and Other Income) appear as negative credits in QB exports.
    data_loader._normalize_amount already preserved the raw sign.
    Here we negate revenue rows so they display as positive numbers.
    """
    df = df.copy()
    mask = df["pl_category"].isin({CAT_REVENUE, CAT_OTHER_INCOME})
    df.loc[mask, "amount"] = -df.loc[mask, "amount"]
    return df


def _sum_category(df: pd.DataFrame, category: str) -> float:
    return float(df.loc[df["pl_category"] == category, "amount"].sum())


# ─── P&L summary ───────────────────────────────────────────────────────────

def calc_pnl(df: pd.DataFrame) -> dict:
    """
    Returns a flat dict of P&L line totals (all positive = good convention).

    Revenue/Other Income: negated from QB credits.
    COGS / OPEX / Depreciation: raw positive debit values.
    """
    df = _revenue_sign(_pnl_df(df))

    revenue = _sum_category(df, CAT_REVENUE)
    other_income = _sum_category(df, CAT_OTHER_INCOME)
    cogs_t = _sum_category(df, CAT_COGS_T)
    cogs_w = _sum_category(df, CAT_COGS_W)
    # Warehouse Rental sub-line
    wr_mask = (df["pl_category"] == CAT_COGS_W) & (df["display_label"].str.lower().str.contains("warehouse rental|warehouse rent", na=False))
    warehouse_rental = float(df.loc[wr_mask, "amount"].sum())
    # Warehouse Salaries and Taxes sub-line
    ws_mask = (df["pl_category"] == CAT_COGS_W) & (df["display_label"].str.lower().str.contains("warehouse salar", na=False))
    warehouse_salaries = float(df.loc[ws_mask, "amount"].sum())
    total_cogs = cogs_t + cogs_w
    gross_profit = revenue - total_cogs
    opex = _sum_category(df, CAT_OPEX)
    # Professional Fees LP sub-line
    pf_mask = (df["pl_category"] == CAT_OPEX) & (df["display_label"] == "Professional Fees LP")
    prof_fees_lp = float(df.loc[pf_mask, "amount"].sum())
    opex_ex_prof_lp = opex - prof_fees_lp
    depreciation = _sum_category(df, CAT_DEPRECIATION)
    other_expenses = _sum_category(df, CAT_OTHER_EXPENSES)
    # Insurance Claims sub-line (under Other Expenses)
    ic_mask = (df["pl_category"] == CAT_OTHER_EXPENSES) & (df["display_label"] == "Insurance Claims")
    insurance_claims = float(df.loc[ic_mask, "amount"].sum())
    net_ordinary_income = gross_profit - opex - depreciation
    ebitda = gross_profit - opex
    net_income = net_ordinary_income + other_income - other_expenses

    gross_margin_pct = (gross_profit / revenue * 100) if revenue else 0.0
    ebitda_margin_pct = (ebitda / revenue * 100) if revenue else 0.0
    net_income_margin_pct = (net_income / revenue * 100) if revenue else 0.0
    net_income_ex_partner = net_income + prof_fees_lp + insurance_claims
    net_income_ex_partner_margin_pct = (net_income_ex_partner / revenue * 100) if revenue else 0.0
    cogs_pct = (total_cogs / revenue * 100) if revenue else 0.0
    opex_pct = (opex / revenue * 100) if revenue else 0.0

    return {
        "revenue": revenue,
        "other_income": other_income,
        "cogs_transportation": cogs_t,
        "cogs_warehouse": cogs_w,
        "warehouse_rental": warehouse_rental,
        "warehouse_salaries": warehouse_salaries,
        "total_cogs": total_cogs,
        "gross_profit": gross_profit,
        "gross_margin_pct": gross_margin_pct,
        "opex": opex,
        "prof_fees_lp": prof_fees_lp,
        "opex_ex_prof_lp": opex_ex_prof_lp,
        "opex_pct": opex_pct,
        "net_ordinary_income": net_ordinary_income,
        "ebitda": ebitda,
        "ebitda_margin_pct": ebitda_margin_pct,
        "depreciation": depreciation,
        "other_expenses": other_expenses,
        "insurance_claims": insurance_claims,
        "net_income": net_income,
        "net_income_margin_pct": net_income_margin_pct,
        "net_income_ex_partner": net_income_ex_partner,
        "net_income_ex_partner_margin_pct": net_income_ex_partner_margin_pct,
        "cogs_pct": cogs_pct,
    }


# ─── P&L from summary CSV ──────────────────────────────────────────────────

def parse_pnl_summary_csv(filepath: str) -> dict[int, dict]:
    """
    Parse a QuickBooks P&L-by-year summary CSV into per-year dicts
    matching the calc_pnl() output format.

    Returns {year_int: {revenue, total_cogs, gross_profit, ...}, ...}.
    """
    import re

    with open(filepath, encoding="utf-8-sig") as f:
        reader = csv.reader(f)
        header = next(reader)

    # Parse year columns from header like "Jan - Dec 20" → 2020
    year_cols: list[tuple[int, int]] = []  # (col_index, year_int)
    for i, h in enumerate(header):
        m = re.search(r"(\d{2,4})\s*$", h.strip())
        if m:
            yr = int(m.group(1))
            if yr < 100:
                yr += 2000
            year_cols.append((i, yr))

    # Re-read and build label→values map
    rows_map: dict[str, dict[int, float]] = {}
    with open(filepath, encoding="utf-8-sig") as f:
        reader = csv.reader(f)
        next(reader)  # skip header
        for row in reader:
            label = row[0].strip().strip('"') if row else ""
            if not label:
                continue
            vals: dict[int, float] = {}
            for col_idx, yr in year_cols:
                raw = row[col_idx].strip().strip('"').replace(",", "") if col_idx < len(row) else ""
                try:
                    vals[yr] = float(raw)
                except (ValueError, TypeError):
                    vals[yr] = 0.0
            rows_map[label] = vals

    def _get(label: str, yr: int) -> float:
        return rows_map.get(label, {}).get(yr, 0.0)

    result: dict[int, dict] = {}
    for _, yr in year_cols:
        revenue = _get("Total Income", yr)
        total_cogs = _get("Total COGS", yr)
        cogs_w = _get("Total Warehouse Expenses", yr)
        warehouse_rental = _get("Warehouse Rental", yr)
        warehouse_salaries = _get("Warehouse Salaries and Taxes", yr)
        # Transportation = Total COGS minus Warehouse minus the generic "Cost of Goods Sold" line
        cogs_t = total_cogs - cogs_w - _get("Cost of Goods Sold", yr)

        gross_profit = _get("Gross Profit", yr)
        opex = _get("Total Expense", yr)
        depreciation = _get("Depreciation Expense", yr)
        other_income = _get("Total Other Income", yr)
        other_expenses = _get("Total Other Expense", yr)
        # The CSV has two "Total Other Expense" rows — the outer one is the true total
        # Use the last occurrence which is the outer total
        net_ordinary_income = _get("Net Ordinary Income", yr)
        net_income = _get("Net Income", yr)

        ebitda = gross_profit - opex + depreciation
        gross_margin_pct = (gross_profit / revenue * 100) if revenue else 0.0
        ebitda_margin_pct = (ebitda / revenue * 100) if revenue else 0.0
        net_income_margin_pct = (net_income / revenue * 100) if revenue else 0.0
        prof_fees_lp = _get("Professional Fees LP", yr) + _get("Professional Sales Fees LP", yr)
        opex_ex_prof_lp = opex - prof_fees_lp
        insurance_claims = _get("Insurance Claims", yr)
        net_income_ex_partner = net_income + prof_fees_lp + insurance_claims
        net_income_ex_partner_margin_pct = (net_income_ex_partner / revenue * 100) if revenue else 0.0
        cogs_pct = (total_cogs / revenue * 100) if revenue else 0.0
        opex_pct = (opex / revenue * 100) if revenue else 0.0

        result[yr] = {
            "revenue": revenue,
            "other_income": other_income,
            "cogs_transportation": cogs_t,
            "cogs_warehouse": cogs_w,
            "warehouse_rental": warehouse_rental,
            "warehouse_salaries": warehouse_salaries,
            "total_cogs": total_cogs,
            "gross_profit": gross_profit,
            "gross_margin_pct": gross_margin_pct,
            "opex": opex,
            "prof_fees_lp": prof_fees_lp,
            "opex_ex_prof_lp": opex_ex_prof_lp,
            "opex_pct": opex_pct,
            "net_ordinary_income": net_ordinary_income,
            "ebitda": ebitda,
            "ebitda_margin_pct": ebitda_margin_pct,
            "depreciation": depreciation,
            "other_expenses": other_expenses,
            "insurance_claims": insurance_claims,
            "net_income": net_income,
            "net_income_margin_pct": net_income_margin_pct,
            "net_income_ex_partner": net_income_ex_partner,
            "net_income_ex_partner_margin_pct": net_income_ex_partner_margin_pct,
            "cogs_pct": cogs_pct,
        }

    return result


# ─── P&L by account ────────────────────────────────────────────────────────

def calc_pnl_by_account(df: pd.DataFrame) -> list[dict]:
    """
    Returns a list of dicts, one per display_label within each P&L category.
    Used for drill-down Level 2.
    """
    df = _revenue_sign(_pnl_df(df))
    rows = []
    for (category, label), grp in df.groupby(["pl_category", "display_label"], sort=False):
        total = float(grp["amount"].sum())
        rows.append({
            "pl_category": category,
            "display_label": label,
            "amount": total,
        })
    return rows


# ─── Revenue by customer / LOB ─────────────────────────────────────────────

def calc_revenue_by_customer(df: pd.DataFrame) -> list[dict]:
    """
    Revenue breakdown by customer_group and lob.
    Only Invoice-type rows on Service Revenue accounts.
    Credit Memos are treated as revenue reductions (negative).
    """
    mask = (
        df["pl_category"].isin({CAT_REVENUE}) &
        df["Type"].isin({"Invoice", "Credit Memo"})
    )
    rev_df = df[mask].copy()
    # Negate all: Invoice revenue credits are negative in QB → flip to positive.
    # Credit Memo entries are positive debits in QB (they debit/reduce revenue)
    # → flip to negative. One negation handles both correctly.
    rev_df["amount"] = -rev_df["amount"]

    rows = []
    for (group, lob, sub_lob), grp in rev_df.groupby(
        ["customer_group", "lob", "sub_lob"], sort=False
    ):
        rows.append({
            "customer_group": group,
            "lob": lob,
            "sub_lob": sub_lob,
            "amount": float(grp["amount"].sum()),
        })
    return rows


# ─── COGS detail ───────────────────────────────────────────────────────────

def calc_cogs_detail(df: pd.DataFrame, revenue: float) -> list[dict]:
    """COGS breakdown by category + account, with % of revenue."""
    df = _pnl_df(df)
    cogs_df = df[df["pl_category"].isin({CAT_COGS_T, CAT_COGS_W})]
    rows = []
    for (category, label), grp in cogs_df.groupby(["pl_category", "display_label"], sort=False):
        amount = float(grp["amount"].sum())
        rows.append({
            "pl_category": category,
            "display_label": label,
            "amount": amount,
            "pct_of_revenue": (amount / revenue * 100) if revenue else 0.0,
        })
    return rows


# ─── OPEX detail ───────────────────────────────────────────────────────────

def calc_opex_detail(df: pd.DataFrame, revenue: float) -> list[dict]:
    """OPEX breakdown by account, sorted descending by amount."""
    df = _pnl_df(df)
    opex_df = df[df["pl_category"] == CAT_OPEX]
    rows = []
    for label, grp in opex_df.groupby("display_label", sort=False):
        amount = float(grp["amount"].sum())
        rows.append({
            "display_label": label,
            "amount": amount,
            "pct_of_revenue": (amount / revenue * 100) if revenue else 0.0,
        })
    rows.sort(key=lambda r: r["amount"], reverse=True)
    return rows


# ─── Other Expenses detail ─────────────────────────────────────────────────

def calc_other_expenses_detail(df: pd.DataFrame) -> list[dict]:
    """Other Expenses breakdown (Note 8 items: insurance claims, accruals, etc.)."""
    df = _pnl_df(df)
    oe_df = df[df["pl_category"] == CAT_OTHER_EXPENSES]
    rows = []
    for label, grp in oe_df.groupby("display_label", sort=False):
        amount = float(grp["amount"].sum())
        rows.append({
            "display_label": label,
            "amount": amount,
        })
    rows.sort(key=lambda r: r["amount"], reverse=True)
    return rows


# ─── YoY comparison ────────────────────────────────────────────────────────

def calc_yoy(current: float, prior: float) -> dict:
    """
    Compute year-over-year variance.
    Returns abs_change, pct_change (%), and a direction hint for coloring.
    """
    abs_change = current - prior
    pct_change = (abs_change / abs(prior) * 100) if prior != 0 else 0.0
    return {
        "current": current,
        "prior": prior,
        "abs_change": abs_change,
        "pct_change": pct_change,
    }


def calc_pnl_yoy(pnl_current: dict, pnl_prior: dict) -> dict:
    """
    Build a full YoY comparison dict for all P&L lines.
    Each key maps to {current, prior, abs_change, pct_change}.
    """
    result = {}
    for key in pnl_current:
        curr = pnl_current.get(key, 0.0)
        prior = pnl_prior.get(key, 0.0)
        result[key] = calc_yoy(curr, prior)
    return result


# ─── Transaction drill-down ────────────────────────────────────────────────

def get_transactions(df: pd.DataFrame, display_label: str) -> list[dict]:
    """
    Return individual transaction rows for a given display_label.
    Used for drill-down Level 3.
    """
    mask = df["display_label"] == display_label
    rows = []
    for _, row in df[mask].iterrows():
        rows.append({
            "txn_id": row.get("TxnId", ""),
            "date": row["Date"].strftime("%Y-%m-%d") if pd.notna(row["Date"]) else "",
            "type": row.get("Type", ""),
            "name": row.get("Name", ""),
            "memo": row.get("Memo", ""),
            "account": row.get("Account", ""),
            "amount": float(row.get("amount", 0.0)),
        })
    rows.sort(key=lambda r: r["date"], reverse=True)
    return rows


# ─── Balance Sheet ─────────────────────────────────────────────────────────

# Map display_label (from account mapping) to BS categories
_BS_MAP = {
    # Current Assets
    "Checking": "Cash & Bank", "Bank Account": "Cash & Bank",
    "Savings": "Cash & Bank", "Petty Cash": "Cash & Bank",
    "Undeposited Funds": "Cash & Bank",
    "Accounts Receivable": "Accounts Receivable",
    "A/R - QHE Logistics": "Accounts Receivable",
    "A/R Contra": "Accounts Receivable",
    "Insurance Claims Receivable": "Accounts Receivable",
    "Inventory Asset": "Inventory",
    "Prepaid Expenses": "Prepaid Expenses",
    "Other Asset": "Other Current Assets",
    "Security Deposits": "Other Current Assets",
    "Security Deposit": "Other Current Assets",
    "Notes Receivable": "Other Current Assets",
    "Clearing Account": "Other Current Assets",
    "Employee Loans": "Other Current Assets",
    "Due from Officer": "Other Current Assets",
    "Payroll Tax Overpayment": "Other Current Assets",
    # Fixed Assets
    "Fixed Assets": "Fixed Assets",
    "Leasehold Improvement": "Fixed Assets",
    "Warehouse Equipment": "Fixed Assets",
    "Computers": "Fixed Assets",
    "Accumulated Depreciation": "Accumulated Depreciation",
    "Accumulated Amortization": "Accumulated Depreciation",
    "Goodwill": "Intangible Assets",
    # Current Liabilities
    "Accounts Payable": "Accounts Payable",
    "A/P Contra": "Accounts Payable",
    "Accruals Offset": "Accrued Liabilities",
    "Payroll Liabilities": "Payroll Liabilities",
    "Sales Tax Payable": "Sales Tax Payable",
    "Unearned Revenue": "Unearned Revenue",
    "Line of Credit": "Line of Credit",
    "Tax Retention": "Other Current Liabilities",
    "International Taxes": "Other Current Liabilities",
    "Child Support": "Other Current Liabilities",
    "Due to Officer": "Other Current Liabilities",
    # Long-Term Liabilities
    "Notes Payable": "Notes Payable",
    "Loans Payable": "Long-Term Debt",
    "Long Term Debt": "Long-Term Debt",
    "Loan": "Long-Term Debt",
    "Loans": "Long-Term Debt",
    "Equipment Loan": "Long-Term Debt",
    "Shareholder Loan": "Long-Term Debt",
    # Equity
    "Owner's Equity": "Owner's Equity",
    "Opening Balance Equity": "Owner's Equity",
    "Partner Equity": "Partner Equity",
    "Partner Draw": "Partner Draws",
    "Member Draws": "Partner Draws",
    "Distributions": "Distributions",
    "Retained Earnings": "Retained Earnings",
    "Owner's Draw": "Owner's Draws",
    "Intercompany": "Intercompany",
    "Suspense": "Other",
    "Amex Corporate": "Other Current Liabilities",
}

# Classify BS subcategories into sections
_BS_SECTION = {
    "Cash & Bank": "current_assets",
    "Accounts Receivable": "current_assets",
    "Inventory": "current_assets",
    "Prepaid Expenses": "current_assets",
    "Other Current Assets": "current_assets",
    "Fixed Assets": "fixed_assets",
    "Accumulated Depreciation": "fixed_assets",
    "Intangible Assets": "fixed_assets",
    "Accounts Payable": "current_liabilities",
    "Accrued Liabilities": "current_liabilities",
    "Payroll Liabilities": "current_liabilities",
    "Sales Tax Payable": "current_liabilities",
    "Unearned Revenue": "current_liabilities",
    "Line of Credit": "current_liabilities",
    "Other Current Liabilities": "current_liabilities",
    "Notes Payable": "long_term_liabilities",
    "Long-Term Debt": "long_term_liabilities",
    "Equipment Loan": "long_term_liabilities",
    "Shareholder Loan": "long_term_liabilities",
    "Owner's Equity": "equity",
    "Opening Balance Equity": "equity",
    "Partner Equity": "equity",
    "Partner Draws": "equity",
    "Distributions": "equity",
    "Retained Earnings": "equity",
    "Owner's Draws": "equity",
    "Intercompany": "equity",
    "Other": "equity",
}


# Map "BS - X" category values (from settings dropdown) to
# the internal bs_category name and section.
_BS_PREFIX_MAP = {
    "BS - Cash & Bank":              ("Cash & Bank",           "current_assets"),
    "BS - Accounts Receivable":      ("Accounts Receivable",   "current_assets"),
    "BS - Inventory":                ("Inventory",             "current_assets"),
    "BS - Prepaid Expenses":         ("Prepaid Expenses",      "current_assets"),
    "BS - Other Current Assets":     ("Other Current Assets",  "current_assets"),
    "BS - Fixed Assets":             ("Fixed Assets",          "fixed_assets"),
    "BS - Accumulated Depreciation": ("Accumulated Depreciation", "fixed_assets"),
    "BS - Intangible Assets":        ("Intangible Assets",     "fixed_assets"),
    "BS - Accounts Payable":         ("Accounts Payable",      "current_liabilities"),
    "BS - Accrued Liabilities":      ("Accrued Liabilities",   "current_liabilities"),
    "BS - Payroll Liabilities":      ("Payroll Liabilities",   "current_liabilities"),
    "BS - Unearned Revenue":         ("Unearned Revenue",      "current_liabilities"),
    "BS - Line of Credit":           ("Line of Credit",        "current_liabilities"),
    "BS - Other Current Liabilities": ("Other Current Liabilities", "current_liabilities"),
    "BS - Notes Payable":            ("Notes Payable",         "long_term_liabilities"),
    "BS - Long-Term Debt":           ("Long-Term Debt",        "long_term_liabilities"),
    "BS - Partner Equity":           ("Partner Equity",        "equity"),
    "BS - Partner Draws":            ("Partner Draws",         "equity"),
    "BS - Retained Earnings":        ("Retained Earnings",     "equity"),
    "BS - Distributions":            ("Distributions",         "equity"),
}


def calc_balance_sheet(df: pd.DataFrame,
                       opening_balances: dict | None = None) -> dict:
    """Build a balance sheet from transaction-level data.

    Accounts are classified in two ways (in priority order):
    1. Accounts whose pl_category starts with "BS - " (set via Settings).
    2. Accounts with pl_category == "Exclude" — classified using the
       built-in _BS_MAP lookup on display_label.

    Parameters
    ----------
    opening_balances : dict, optional
        Pre-data-period balances keyed by bs_category name
        (e.g. {"Accounts Receivable": 732977.18, "Cash & Bank": 401502.67}).
        Added to the computed cumulative balances.

    Returns dict with sections, line items, and totals.
    """
    # 1. Rows explicitly mapped to a "BS -" category in settings
    bs_explicit = df[df["pl_category"].str.startswith("BS - ", na=False)].copy()
    # 2. Rows mapped to "Exclude" (legacy fallback)
    bs_exclude = df[df["pl_category"] == CAT_EXCLUDE].copy()

    bs_df = pd.concat([bs_explicit, bs_exclude], ignore_index=True)
    if bs_df.empty:
        return {"sections": {}, "totals": {}}

    # Classify each row: assign (bs_category, bs_section)
    def _classify(row):
        cat = row.get("pl_category", "")
        if cat in _BS_PREFIX_MAP:
            return _BS_PREFIX_MAP[cat]  # (category_name, section)
        bs_cat = _BS_MAP.get(row.get("display_label", ""), "Other")
        bs_sec = _BS_SECTION.get(bs_cat, "equity")
        return (bs_cat, bs_sec)

    classified = bs_df.apply(_classify, axis=1, result_type="expand")
    bs_df["bs_category"] = classified[0]
    bs_df["bs_section"]  = classified[1]

    # Aggregate by (section, category) using display_label for detail
    agg = {}
    for (section, cat, label), grp in bs_df.groupby(
            ["bs_section", "bs_category", "display_label"], sort=False):
        balance = float(grp["amount"].sum())
        agg.setdefault(section, {}).setdefault(cat, []).append({
            "display_label": label,
            "balance": round(balance, 2),
        })

    # Flatten to section -> [{category, balance, accounts: [...]}]
    flat = {}
    for section, cats in agg.items():
        items = []
        for cat, accounts in cats.items():
            cat_total = round(sum(a["balance"] for a in accounts), 2)
            accounts.sort(key=lambda x: abs(x["balance"]), reverse=True)
            items.append({
                "category": cat,
                "balance": cat_total,
                "accounts": accounts,
            })
        items.sort(key=lambda x: abs(x["balance"]), reverse=True)
        flat[section] = items

    # Apply opening balances (pre-data-period adjustments)
    if opening_balances:
        for cat_name, ob_amount in opening_balances.items():
            if ob_amount == 0:
                continue
            section = _BS_SECTION.get(cat_name, "equity")
            found = False
            for item in flat.get(section, []):
                if item["category"] == cat_name:
                    item["balance"] = round(item["balance"] + ob_amount, 2)
                    # Add as a pseudo-account for transparency
                    item.setdefault("accounts", []).append({
                        "display_label": "Opening Balance (pre-2020)",
                        "balance": round(ob_amount, 2),
                    })
                    found = True
                    break
            if not found:
                flat.setdefault(section, []).append({
                    "category": cat_name,
                    "balance": round(ob_amount, 2),
                    "accounts": [{
                        "display_label": "Opening Balance (pre-2020)",
                        "balance": round(ob_amount, 2),
                    }],
                })

    # Compute section totals
    def _sec_total(sec_key):
        return round(sum(item["balance"]
                         for item in flat.get(sec_key, [])), 2)

    ca = _sec_total("current_assets")
    fa = _sec_total("fixed_assets")
    total_assets = round(ca + fa, 2)
    cl = _sec_total("current_liabilities")
    ltl = _sec_total("long_term_liabilities")
    total_liabilities = round(cl + ltl, 2)
    eq = _sec_total("equity")
    total_le = round(total_liabilities + eq, 2)

    # Balance check: Assets should equal Liabilities + Equity
    difference = round(total_assets - total_le, 2)

    return {
        "sections": flat,
        "totals": {
            "current_assets": ca,
            "fixed_assets": fa,
            "total_assets": total_assets,
            "current_liabilities": cl,
            "long_term_liabilities": ltl,
            "total_liabilities": total_liabilities,
            "equity": eq,
            "total_liabilities_equity": total_le,
            "balance_difference": difference,
            "is_balanced": abs(difference) < 0.01,
        },
    }


# ─── LOB (Line of Business) breakdown ────────────────────────────────────

def load_lob_rules(filepath: str) -> list[dict]:
    """Load LOB breakdown CSV and return list of matching rules."""
    rules = []
    with open(filepath, encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        for row in reader:
            rules.append({
                "customer": row.get("Customer", "").strip(),
                "main_lob": row["Main LOB"].strip(),
                "sub_lob": row["Sub LOB"].strip(),
                "job": row.get("Job", "").strip(),
                "class": row.get("Class", "").strip(),
                "memo": row.get("Memo", "").strip(),
            })
    return rules


def _match_to_lob(
    txn_class: str, txn_name: str, txn_memo: str, rules: list[dict]
) -> tuple[str, str, str]:
    """
    Find the best-matching LOB rule for a transaction.
    Priority: 1) Job (Name startsWith), 2) Class, 3) Memo.
    Returns (main_lob, sub_lob, customer).
    """
    txn_class = (txn_class or "").strip()
    txn_name = (txn_name or "").strip()
    txn_memo = (txn_memo or "").strip().lower()

    best = None
    best_score = -1

    for rule in rules:
        score = 0

        # 1) Job/Name match (primary — highest weight)
        if rule["job"] and txn_name:
            if txn_name == rule["job"]:
                score += 8  # exact match
            elif txn_name.startswith(rule["job"]):
                score += 7  # txn name starts with rule job
            elif rule["job"].startswith(txn_name):
                score += 6  # rule job starts with txn name
            # no job match → skip if there are better candidates
        elif rule["job"] and not txn_name:
            continue  # rule requires a job but transaction has none

        # 2) Class match (secondary)
        if rule["class"] and txn_class:
            if txn_class == rule["class"]:
                score += 4  # exact class match
            elif txn_class.startswith(rule["class"] + ":"):
                score += 3  # txn class is sub-class of rule

        # 3) Memo match (tertiary — disambiguates lines with same Job+Class)
        #    Match first words of txn memo against rule memo.
        #    Normalise by collapsing spaces for fuzzy comparison
        #    (e.g. "Line Haul" matches "Linehaul").
        if rule["memo"] and txn_memo:
            rule_memo_lower = rule["memo"].lower()
            # Get first segment of txn memo (before multi-space gap)
            first_segment = txn_memo.split("   ")[0].strip().lower()
            # Normalised versions (no spaces) for fuzzy match
            rule_norm = rule_memo_lower.replace(" ", "")
            first_norm = first_segment.replace(" ", "")
            if first_segment.startswith(rule_memo_lower):
                score += 2  # exact prefix match
            elif first_norm.startswith(rule_norm) or rule_norm in first_norm:
                score += 2  # normalised match (e.g. "linehaul" vs "line haul")

        # Must have at least a job or class match to be considered
        if score < 4:
            continue

        if score > best_score:
            best_score = score
            best = rule

    if best:
        return best["main_lob"], best["sub_lob"], best.get("customer", "Other")
    return "Other", "Other", "Other"


# Public alias so other modules can run the same rule engine on cost rows
# (not just revenue) — the leading underscore is historical, kept for the
# existing call site in calc_revenue_by_lob.
def match_lob(txn_class: str, txn_name: str, txn_memo: str, rules: list[dict]) -> tuple[str, str, str]:
    return _match_to_lob(txn_class, txn_name, txn_memo, rules)


def calc_revenue_by_lob(df: pd.DataFrame, lob_rules: list[dict], months: list[int] | None = None) -> dict:
    """
    Revenue breakdown by Main LOB and Sub LOB.
    Returns {'by_main_lob': [...], 'by_sub_lob': [...], 'total_revenue': float}.
    If months is provided, only include transactions in those months (1-12).
    """
    mask = (
        df["pl_category"].isin({CAT_REVENUE})
        & df["Type"].isin({"Invoice", "Credit Memo"})
    )
    rev_df = df[mask].copy()
    if months:
        rev_df = rev_df[rev_df["Date"].dt.month.isin(months)]
    rev_df["amount"] = -rev_df["amount"]  # flip credits to positive

    # Match each transaction to LOB
    matches = rev_df.apply(
        lambda r: _match_to_lob(
            r.get("Class", ""), r.get("Name", ""), r.get("Memo", ""), lob_rules
        ),
        axis=1,
        result_type="expand",
    )
    rev_df["main_lob"] = matches[0]
    rev_df["sub_lob_mapped"] = matches[1]
    rev_df["customer_lob"] = matches[2]

    total_revenue = float(rev_df["amount"].sum())

    # Group by Main LOB
    by_main = []
    for lob, grp in rev_df.groupby("main_lob", sort=False):
        amt = float(grp["amount"].sum())
        by_main.append({
            "main_lob": lob,
            "amount": amt,
            "pct_of_revenue": (amt / total_revenue * 100) if total_revenue else 0.0,
        })
    by_main.sort(key=lambda r: r["amount"], reverse=True)

    # Group by Sub LOB (with Main LOB context)
    by_sub = []
    for (main, sub), grp in rev_df.groupby(["main_lob", "sub_lob_mapped"], sort=False):
        amt = float(grp["amount"].sum())
        by_sub.append({
            "main_lob": main,
            "sub_lob": sub,
            "amount": amt,
            "pct_of_revenue": (amt / total_revenue * 100) if total_revenue else 0.0,
        })
    by_sub.sort(key=lambda r: r["amount"], reverse=True)

    # Group by Customer (from LOB rules)
    by_customer = []
    for cust, grp in rev_df.groupby("customer_lob", sort=False):
        amt = float(grp["amount"].sum())
        by_customer.append({
            "customer": cust,
            "amount": amt,
            "pct_of_revenue": (amt / total_revenue * 100) if total_revenue else 0.0,
        })
    by_customer.sort(key=lambda r: r["amount"], reverse=True)

    # Duties & Taxes account revenue (Invoice/Credit Memo on the D&T COGS account)
    dt_mask = (
        df["Account"].str.strip() == "Duties and Taxes"
    ) & df["Type"].isin({"Invoice", "Credit Memo"})
    dt_revenue = float(-df.loc[dt_mask, "amount"].sum())  # negate credits → positive

    return {
        "by_main_lob": by_main,
        "by_sub_lob": by_sub,
        "by_customer": by_customer,
        "total_revenue": total_revenue,
        "duties_and_taxes_revenue": dt_revenue,
    }
