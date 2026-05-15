"""Tests for utils/aggregator.py"""
import pytest

from utils.aggregator import (
    calc_pnl,
    calc_pnl_by_account,
    calc_revenue_by_customer,
    calc_cogs_detail,
    calc_opex_detail,
    calc_yoy,
    calc_pnl_yoy,
    get_transactions,
)


# ─── calc_pnl ───────────────────────────────────────────────────────────────

class TestCalcPnl:
    def test_revenue_is_positive(self, pnl_2024):
        """Revenue must be positive after aggregator negation."""
        assert pnl_2024["revenue"] > 0

    def test_revenue_correct_amount(self, pnl_2024):
        """
        Sample 2024: Invoice 1001 = 5000, Invoice 1002 = 3000, Credit Memo 1003 = -500
        Net revenue = 5000 + 3000 - 500 = 7500
        Note: calc_pnl sums ALL revenue rows (Invoice + Credit Memo).
        Invoice amounts are -5000 and -3000 (QB negates). Negate → +5000, +3000.
        Credit memo amount is +500 (positive in QB). Negate → -500.
        Total = 7500.
        """
        assert pnl_2024["revenue"] == pytest.approx(7500.0)

    def test_cogs_transportation_positive(self, pnl_2024):
        assert pnl_2024["cogs_transportation"] > 0

    def test_cogs_transportation_amount(self, pnl_2024):
        # US Line Haul 1200 + Mexican Line Haul 800 = 2000
        assert pnl_2024["cogs_transportation"] == pytest.approx(2000.0)

    def test_cogs_warehouse_amount(self, pnl_2024):
        # Temp Fees = 600
        assert pnl_2024["cogs_warehouse"] == pytest.approx(600.0)

    def test_gross_profit_formula(self, pnl_2024):
        expected = pnl_2024["revenue"] - pnl_2024["total_cogs"]
        assert pnl_2024["gross_profit"] == pytest.approx(expected)

    def test_ebitda_formula(self, pnl_2024):
        expected = pnl_2024["net_ordinary_income"] + pnl_2024["depreciation"]
        assert pnl_2024["ebitda"] == pytest.approx(expected)

    def test_net_income_formula(self, pnl_2024):
        expected = (
            pnl_2024["net_ordinary_income"]
            + pnl_2024["other_income"]
            - pnl_2024["depreciation"]
        )
        assert pnl_2024["net_income"] == pytest.approx(expected)

    def test_gross_margin_pct_range(self, pnl_2024):
        assert 0 <= pnl_2024["gross_margin_pct"] <= 100

    def test_opex_amount(self, pnl_2024):
        # Rent 2000 + Salaries 3500 = 5500
        assert pnl_2024["opex"] == pytest.approx(5500.0)

    def test_depreciation_amount(self, pnl_2024):
        assert pnl_2024["depreciation"] == pytest.approx(500.0)

    def test_balance_sheet_excluded(self, pnl_2024):
        """AR and AP rows must NOT be counted anywhere in P&L."""
        # If AR/AP were included, revenue would be wrong
        assert pnl_2024["revenue"] == pytest.approx(7500.0)

    def test_no_double_counting(self, parsed_2024):
        """Each TxnId has both a P&L row and a balance sheet offset row.
        Only the P&L row should be counted."""
        pnl = calc_pnl(parsed_2024)
        # Invoice 1001: Service Revenue (-5000) + AR (5000). Only SR counts.
        assert pnl["revenue"] == pytest.approx(7500.0)


# ─── calc_pnl_by_account ────────────────────────────────────────────────────

class TestCalcPnlByAccount:
    def test_returns_list(self, parsed_2024):
        rows = calc_pnl_by_account(parsed_2024)
        assert isinstance(rows, list)

    def test_each_row_has_keys(self, parsed_2024):
        rows = calc_pnl_by_account(parsed_2024)
        for row in rows:
            assert "pl_category" in row
            assert "display_label" in row
            assert "amount" in row

    def test_us_line_haul_present(self, parsed_2024):
        rows = calc_pnl_by_account(parsed_2024)
        labels = [r["display_label"] for r in rows]
        assert "US Line Haul" in labels

    def test_accounts_receivable_absent(self, parsed_2024):
        rows = calc_pnl_by_account(parsed_2024)
        categories = [r["pl_category"] for r in rows]
        assert "Exclude" not in categories


# ─── calc_revenue_by_customer ───────────────────────────────────────────────

class TestCalcRevenueByCustomer:
    def test_returns_list(self, parsed_2024):
        rows = calc_revenue_by_customer(parsed_2024)
        assert isinstance(rows, list)

    def test_dell_present(self, parsed_2024):
        rows = calc_revenue_by_customer(parsed_2024)
        groups = [r["customer_group"] for r in rows]
        assert "Dell" in groups

    def test_each_row_has_sub_lob(self, parsed_2024):
        rows = calc_revenue_by_customer(parsed_2024)
        for row in rows:
            assert "sub_lob" in row

    def test_dell_revenue_positive(self, parsed_2024):
        rows = calc_revenue_by_customer(parsed_2024)
        dell_total = sum(r["amount"] for r in rows if r["customer_group"] == "Dell")
        # Invoice 1001 = 5000, minus Credit Memo 1003 = 500 → 4500
        assert dell_total == pytest.approx(4500.0)

    def test_mexilink_ffW_present(self, parsed_2024):
        rows = calc_revenue_by_customer(parsed_2024)
        groups = [r["customer_group"] for r in rows]
        assert "Mexilink / FFW" in groups


# ─── calc_cogs_detail ────────────────────────────────────────────────────────

class TestCalcCogsDetail:
    def test_returns_list(self, parsed_2024, pnl_2024):
        rows = calc_cogs_detail(parsed_2024, pnl_2024["revenue"])
        assert isinstance(rows, list)

    def test_pct_of_revenue_present(self, parsed_2024, pnl_2024):
        rows = calc_cogs_detail(parsed_2024, pnl_2024["revenue"])
        for row in rows:
            assert "pct_of_revenue" in row
            assert row["pct_of_revenue"] >= 0

    def test_us_line_haul_in_cogs(self, parsed_2024, pnl_2024):
        rows = calc_cogs_detail(parsed_2024, pnl_2024["revenue"])
        labels = [r["display_label"] for r in rows]
        assert "US Line Haul" in labels


# ─── calc_opex_detail ────────────────────────────────────────────────────────

class TestCalcOpexDetail:
    def test_returns_list(self, parsed_2024, pnl_2024):
        rows = calc_opex_detail(parsed_2024, pnl_2024["revenue"])
        assert isinstance(rows, list)

    def test_sorted_descending(self, parsed_2024, pnl_2024):
        rows = calc_opex_detail(parsed_2024, pnl_2024["revenue"])
        amounts = [r["amount"] for r in rows]
        assert amounts == sorted(amounts, reverse=True)

    def test_rent_present(self, parsed_2024, pnl_2024):
        rows = calc_opex_detail(parsed_2024, pnl_2024["revenue"])
        labels = [r["display_label"] for r in rows]
        assert "Rent" in labels


# ─── calc_yoy ────────────────────────────────────────────────────────────────

class TestCalcYoy:
    def test_positive_growth(self):
        result = calc_yoy(1100.0, 1000.0)
        assert result["abs_change"] == pytest.approx(100.0)
        assert result["pct_change"] == pytest.approx(10.0)

    def test_negative_change(self):
        result = calc_yoy(800.0, 1000.0)
        assert result["abs_change"] == pytest.approx(-200.0)
        assert result["pct_change"] == pytest.approx(-20.0)

    def test_zero_prior_returns_zero_pct(self):
        result = calc_yoy(500.0, 0.0)
        assert result["pct_change"] == pytest.approx(0.0)

    def test_no_change(self):
        result = calc_yoy(1000.0, 1000.0)
        assert result["pct_change"] == pytest.approx(0.0)
        assert result["abs_change"] == pytest.approx(0.0)


# ─── calc_pnl_yoy ────────────────────────────────────────────────────────────

class TestCalcPnlYoy:
    def test_all_pnl_keys_present(self, pnl_2024, pnl_2025):
        yoy = calc_pnl_yoy(pnl_2025, pnl_2024)
        for key in pnl_2024:
            assert key in yoy

    def test_revenue_growth_2025_vs_2024(self, pnl_2024, pnl_2025):
        # 2025 revenue = 8000, 2024 = 7500 → growth
        yoy = calc_pnl_yoy(pnl_2025, pnl_2024)
        assert yoy["revenue"]["abs_change"] == pytest.approx(8000.0 - 7500.0)


# ─── get_transactions ────────────────────────────────────────────────────────

class TestGetTransactions:
    def test_returns_list(self, parsed_2024):
        rows = get_transactions(parsed_2024, "US Line Haul")
        assert isinstance(rows, list)

    def test_us_line_haul_transactions(self, parsed_2024):
        rows = get_transactions(parsed_2024, "US Line Haul")
        assert len(rows) == 1
        assert rows[0]["amount"] == pytest.approx(1200.0)

    def test_each_row_has_expected_keys(self, parsed_2024):
        rows = get_transactions(parsed_2024, "US Line Haul")
        for row in rows:
            for key in ["txn_id", "date", "type", "name", "memo", "account", "amount"]:
                assert key in row

    def test_unknown_label_returns_empty(self, parsed_2024):
        rows = get_transactions(parsed_2024, "NONEXISTENT_LABEL")
        assert rows == []
