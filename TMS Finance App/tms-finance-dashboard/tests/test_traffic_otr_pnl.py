"""Tests for the Traffic OTR P&L slice exposed by data_api.get_traffic_otr_pnl.

The aggregation logic delegates to utils.aggregator.match_lob (public alias
for _match_to_lob) and re-applies it on revenue + COGS/OPEX rows. The tests
exercise:

  • match_lob is publicly importable and identical to the private helper
  • get_traffic_otr_pnl returns the expected envelope shape
  • Traffic-matched revenue rows roll into revenue_by_sub_lob
  • COGS / OPEX rows that match a Traffic rule roll into cost_by_account
  • Rows not matched to a Traffic rule are excluded
  • Empty LOB rules → no_rules envelope, zero totals
  • Prior-year buckets are populated independently of the active year
"""
from __future__ import annotations

import pandas as pd
import pytest

from utils.aggregator import _match_to_lob, match_lob


# ─── match_lob (public alias) ────────────────────────────────────────────────

class TestMatchLobAlias:
    def test_public_alias_matches_private(self):
        rules = [
            {"customer": "Acme",      "main_lob": "Traffic",   "sub_lob": "OTR Carrier",
             "job": "", "class": "OTR", "memo": ""},
            {"customer": "Bigbox",    "main_lob": "Warehouse", "sub_lob": "MIA WHSE Misc",
             "job": "", "class": "MIA WHSE", "memo": ""},
        ]
        assert match_lob("OTR", "", "", rules) == _match_to_lob("OTR", "", "", rules)
        assert match_lob("MIA WHSE", "", "", rules) == _match_to_lob("MIA WHSE", "", "", rules)


# ─── get_traffic_otr_pnl envelope shape ──────────────────────────────────────

def _build_api_with(data_dict: dict, lob_rules: list[dict]):
    """Construct a DataAPI instance without going through __init__'s heavy
    bootstrap. Direct attribute injection is enough for this method."""
    from api.data_api import API as DataAPI
    api = DataAPI.__new__(DataAPI)
    api._data = data_dict
    api._lob_rules = lob_rules
    return api


def _make_df(rows: list[dict]) -> pd.DataFrame:
    """Build a DataFrame with the columns get_traffic_otr_pnl reads."""
    df = pd.DataFrame(rows)
    # Force Date dtype so .dt.month works
    if "Date" in df.columns:
        df["Date"] = pd.to_datetime(df["Date"])
    # Required columns get defaults so callers can omit them
    for col, default in [
        ("Type", "Invoice"),
        ("Class", ""), ("Name", ""), ("Memo", ""),
        ("pl_category", "Revenue"),
        ("display_label", ""),
        ("amount", 0.0),
    ]:
        if col not in df.columns:
            df[col] = default
    return df


class TestGetTrafficOtrPnlEmpty:
    def test_no_rules_returns_no_rules_envelope(self):
        api = _build_api_with({2024: _make_df([])}, [])
        res = api.get_traffic_otr_pnl(month=6, year=2024)
        assert res["no_rules"] is True
        assert res["rules_count"] == 0
        assert res["month_data"]["summary"]["revenue"] == 0.0
        assert res["ytd_data"]["summary"]["revenue"] == 0.0

    def test_missing_year_returns_zeros(self):
        rules = [{"customer": "", "main_lob": "Traffic", "sub_lob": "OTR",
                  "job": "", "class": "OTR", "memo": ""}]
        api = _build_api_with({}, rules)
        res = api.get_traffic_otr_pnl(month=6, year=2024)
        assert res["month_data"]["summary"]["revenue"] == 0.0
        assert res["ytd_data"]["summary"]["cost"] == 0.0


# ─── Aggregation behaviour ──────────────────────────────────────────────────

@pytest.fixture
def traffic_rules():
    return [
        # Revenue side — invoices on these classes land in Traffic
        {"customer": "Acme",  "main_lob": "Traffic", "sub_lob": "OTR Carrier",
         "job": "", "class": "OTR", "memo": ""},
        {"customer": "Hub",   "main_lob": "Traffic", "sub_lob": "Drayage",
         "job": "", "class": "OTR-DRAY", "memo": ""},
        # Warehouse rule — should NOT pull rows into the Traffic report
        {"customer": "Bigbox","main_lob": "Warehouse", "sub_lob": "MIA WHSE Misc",
         "job": "", "class": "MIA WHSE", "memo": ""},
    ]


@pytest.fixture
def mixed_year_df():
    """One year with: 2 Traffic invoices, 1 Warehouse invoice (excluded),
    1 OTR COGS bill, 1 OTR OPEX bill, 1 Warehouse OPEX bill (excluded)."""
    return _make_df([
        # Revenue rows
        {"Date": "2024-06-10", "Type": "Invoice", "Class": "OTR",
         "Name": "Acme",  "Memo": "",
         "pl_category": "Revenue", "display_label": "Service Revenue",
         "amount": -5000.0},  # negated in QB → flipped to +5000
        {"Date": "2024-06-15", "Type": "Invoice", "Class": "OTR-DRAY",
         "Name": "Hub", "Memo": "",
         "pl_category": "Revenue", "display_label": "Service Revenue",
         "amount": -3000.0},
        {"Date": "2024-06-20", "Type": "Invoice", "Class": "MIA WHSE",
         "Name": "Bigbox", "Memo": "",
         "pl_category": "Revenue", "display_label": "Service Revenue",
         "amount": -2000.0},  # excluded (Warehouse rule)
        # COGS rows
        {"Date": "2024-06-12", "Type": "Bill", "Class": "OTR",
         "Name": "Carrier", "Memo": "Line haul",
         "pl_category": "COGS - Transportation", "display_label": "US Line Haul",
         "amount": 1200.0},
        # OPEX rows
        {"Date": "2024-06-22", "Type": "Bill", "Class": "OTR",
         "Name": "Office Supply Co", "Memo": "",
         "pl_category": "OPEX", "display_label": "Office Supplies",
         "amount": 300.0},
        {"Date": "2024-06-25", "Type": "Bill", "Class": "MIA WHSE",
         "Name": "Warehouse Co", "Memo": "",
         "pl_category": "OPEX", "display_label": "Warehouse Rent",
         "amount": 1500.0},  # excluded (Warehouse, not Traffic)
    ])


class TestTrafficRevenueRollup:
    def test_only_traffic_rows_contribute_to_revenue(self, traffic_rules, mixed_year_df):
        api = _build_api_with({2024: mixed_year_df}, traffic_rules)
        res = api.get_traffic_otr_pnl(month=6, year=2024)
        m = res["month_data"]
        # Sales = 5000 + 3000 = 8000 (Bigbox invoice excluded)
        assert m["summary"]["revenue"] == pytest.approx(8000.0)
        assert m["summary"]["cost"] == pytest.approx(1500.0)        # 1200 + 300
        assert m["summary"]["contribution"] == pytest.approx(6500.0)

    def test_revenue_grouped_by_sub_lob(self, traffic_rules, mixed_year_df):
        api = _build_api_with({2024: mixed_year_df}, traffic_rules)
        res = api.get_traffic_otr_pnl(month=6, year=2024)
        rows = res["month_data"]["revenue"]["revenue_by_sub_lob"]
        labels = {r["sub_lob"]: r["amount"] for r in rows}
        assert labels["OTR Carrier"] == pytest.approx(5000.0)
        assert labels["Drayage"] == pytest.approx(3000.0)
        # No warehouse sub_lob leakage
        assert "MIA WHSE Misc" not in labels

    def test_cost_grouped_by_pl_category_and_label(self, traffic_rules, mixed_year_df):
        api = _build_api_with({2024: mixed_year_df}, traffic_rules)
        res = api.get_traffic_otr_pnl(month=6, year=2024)
        cost_rows = res["month_data"]["costs"]["cost_by_account"]
        entries = {(r["pl_category"], r["display_label"]): r["amount"] for r in cost_rows}
        assert entries[("COGS - Transportation", "US Line Haul")] == pytest.approx(1200.0)
        assert entries[("OPEX", "Office Supplies")] == pytest.approx(300.0)
        # Warehouse OPEX row excluded
        assert ("OPEX", "Warehouse Rent") not in entries


class TestYtdAndPriorYear:
    def test_prior_year_filled_independently(self, traffic_rules):
        df_2023 = _make_df([
            {"Date": "2023-06-10", "Type": "Invoice", "Class": "OTR",
             "Name": "Acme", "Memo": "",
             "pl_category": "Revenue", "display_label": "Service Revenue",
             "amount": -2500.0},
        ])
        df_2024 = _make_df([
            {"Date": "2024-06-10", "Type": "Invoice", "Class": "OTR",
             "Name": "Acme", "Memo": "",
             "pl_category": "Revenue", "display_label": "Service Revenue",
             "amount": -5000.0},
        ])
        api = _build_api_with({2023: df_2023, 2024: df_2024}, traffic_rules)
        res = api.get_traffic_otr_pnl(month=6, year=2024)
        s = res["month_data"]["summary"]
        assert s["revenue"] == pytest.approx(5000.0)
        assert s["prior_revenue"] == pytest.approx(2500.0)
        assert s["prior_contribution"] == pytest.approx(2500.0)  # no prior costs

    def test_ytd_covers_jan_through_month(self, traffic_rules):
        rows = [
            {"Date": "2024-01-15", "Type": "Invoice", "Class": "OTR",
             "Name": "Acme", "Memo": "",
             "pl_category": "Revenue", "display_label": "Service Revenue",
             "amount": -1000.0},
            {"Date": "2024-03-15", "Type": "Invoice", "Class": "OTR",
             "Name": "Acme", "Memo": "",
             "pl_category": "Revenue", "display_label": "Service Revenue",
             "amount": -2000.0},
            {"Date": "2024-08-15", "Type": "Invoice", "Class": "OTR",
             "Name": "Acme", "Memo": "",
             "pl_category": "Revenue", "display_label": "Service Revenue",
             "amount": -4000.0},  # past the YTD window when month=6
        ]
        api = _build_api_with({2024: _make_df(rows)}, traffic_rules)
        res = api.get_traffic_otr_pnl(month=6, year=2024)
        # Month June: nothing in June → 0
        assert res["month_data"]["summary"]["revenue"] == pytest.approx(0.0)
        # YTD Jan-Jun: 1000 + 2000 = 3000
        assert res["ytd_data"]["summary"]["revenue"] == pytest.approx(3000.0)


class TestEnvelopeShape:
    def test_required_keys_present(self, traffic_rules, mixed_year_df):
        api = _build_api_with({2024: mixed_year_df}, traffic_rules)
        res = api.get_traffic_otr_pnl(month=6, year=2024)
        for k in ["month", "month_name", "year", "prior_year", "ytd_label",
                  "month_data", "ytd_data", "rules_count"]:
            assert k in res, f"missing key: {k}"
        for env_key in ["month_data", "ytd_data"]:
            env = res[env_key]
            for sub in ["revenue", "costs", "prior", "summary"]:
                assert sub in env, f"{env_key}.{sub} missing"
            for s in ["revenue", "cost", "contribution",
                      "prior_revenue", "prior_cost", "prior_contribution"]:
                assert s in env["summary"], f"{env_key}.summary.{s} missing"

    def test_professional_fees_excluded_from_costs(self, traffic_rules):
        """Professional Fees / Professional Fees LP are partner-distribution
        and legal spend — they should not appear in the Traffic OTR P&L
        even if the underlying row is tagged with a Traffic-rule class."""
        df = _make_df([
            {"Date": "2024-06-10", "Type": "Bill", "Class": "OTR",
             "Name": "Lawyer", "Memo": "",
             "pl_category": "OPEX", "display_label": "Professional Fees",
             "amount": 1000.0},
            {"Date": "2024-06-11", "Type": "Bill", "Class": "OTR",
             "Name": "Partner",  "Memo": "",
             "pl_category": "OPEX", "display_label": "Professional Fees LP",
             "amount": 4000.0},
            {"Date": "2024-06-12", "Type": "Bill", "Class": "OTR",
             "Name": "Office", "Memo": "",
             "pl_category": "OPEX", "display_label": "Office Supplies",
             "amount": 250.0},
            {"Date": "2024-06-13", "Type": "Bill", "Class": "OTR",
             "Name": "School", "Memo": "",
             "pl_category": "OPEX", "display_label": "Professional Development",
             "amount": 500.0},  # NOT Professional Fees — should still be included
        ])
        api = _build_api_with({2024: df}, traffic_rules)
        res = api.get_traffic_otr_pnl(month=6, year=2024)
        rows = res["month_data"]["costs"]["cost_by_account"]
        labels = {r["display_label"] for r in rows}
        assert "Professional Fees" not in labels
        assert "Professional Fees LP" not in labels
        # Professional Development is a separate account — keep it.
        assert "Professional Development" in labels
        assert "Office Supplies" in labels
        # Total cost reflects exclusion: 250 + 500 = 750 (not 5750)
        assert res["month_data"]["summary"]["cost"] == pytest.approx(750.0)

    def test_credit_memos_reduce_traffic_revenue(self, traffic_rules):
        df = _make_df([
            {"Date": "2024-06-10", "Type": "Invoice",     "Class": "OTR",
             "Name": "Acme", "Memo": "",
             "pl_category": "Revenue", "display_label": "Service Revenue",
             "amount": -5000.0},
            {"Date": "2024-06-12", "Type": "Credit Memo", "Class": "OTR",
             "Name": "Acme", "Memo": "",
             "pl_category": "Revenue", "display_label": "Service Revenue",
             "amount": 500.0},  # credit memo (positive in QB) → flips to -500
        ])
        api = _build_api_with({2024: df}, traffic_rules)
        res = api.get_traffic_otr_pnl(month=6, year=2024)
        assert res["month_data"]["summary"]["revenue"] == pytest.approx(4500.0)
