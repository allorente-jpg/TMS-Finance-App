"""Tests for utils/data_loader.py"""
import textwrap
from pathlib import Path

import pandas as pd
import pytest

from utils.data_loader import parse_csv, _normalize_amount


# ─── _normalize_amount ──────────────────────────────────────────────────────

class TestNormalizeAmount:
    def test_positive_plain(self):
        assert _normalize_amount("1234.56") == pytest.approx(1234.56)

    def test_positive_with_comma(self):
        assert _normalize_amount("1,234.56") == pytest.approx(1234.56)

    def test_negative_parentheses(self):
        assert _normalize_amount("(5000.00)") == pytest.approx(-5000.0)

    def test_negative_parentheses_with_comma(self):
        assert _normalize_amount("(1,000.00)") == pytest.approx(-1000.0)

    def test_empty_string(self):
        assert _normalize_amount("") == 0.0

    def test_nan(self):
        assert _normalize_amount(float("nan")) == 0.0

    def test_dollar_sign(self):
        assert _normalize_amount("$500.00") == pytest.approx(500.0)

    def test_whitespace(self):
        assert _normalize_amount("  200.00  ") == pytest.approx(200.0)

    def test_negative_plain(self):
        assert _normalize_amount("-500.00") == pytest.approx(-500.0)


# ─── parse_csv ──────────────────────────────────────────────────────────────

class TestParseCsv:
    def test_loads_sample_2024(self, sample_2024_path, account_mapping, class_mapping):
        df, unmapped_accts, unmapped_cls = parse_csv(
            sample_2024_path, account_mapping, class_mapping
        )
        assert isinstance(df, pd.DataFrame)
        assert len(df) > 0

    def test_expected_columns_present(self, sample_2024_path, account_mapping, class_mapping):
        df, _, _ = parse_csv(sample_2024_path, account_mapping, class_mapping)
        for col in ["pl_category", "display_label", "customer_group", "lob", "sub_lob", "amount", "fiscal_year"]:
            assert col in df.columns, f"Missing column: {col}"

    def test_fiscal_year_extracted(self, sample_2024_path, account_mapping, class_mapping):
        df, _, _ = parse_csv(sample_2024_path, account_mapping, class_mapping)
        assert 2024 in df["fiscal_year"].values

    def test_revenue_sign_is_negative_raw(self, sample_2024_path, account_mapping, class_mapping):
        """QB revenue credits must be stored as NEGATIVE after parse (before aggregator negates)."""
        df, _, _ = parse_csv(sample_2024_path, account_mapping, class_mapping)
        revenue_rows = df[df["pl_category"] == "Revenue"]
        # The sample has -5000 and -3000 revenue credits, and +500 credit memo
        invoice_revenue = revenue_rows[revenue_rows["Type"] == "Invoice"]["amount"]
        assert (invoice_revenue < 0).all(), "Invoice revenue amounts should be negative (QB convention)"

    def test_balance_sheet_account_category(self, sample_2024_path, account_mapping, class_mapping):
        df, _, _ = parse_csv(sample_2024_path, account_mapping, class_mapping)
        ar_rows = df[df["Account"] == "Accounts Receivable"]
        # BS accounts are classified with "BS - " prefix or legacy "Exclude"
        assert (ar_rows["pl_category"].str.startswith("BS -").all() or
                (ar_rows["pl_category"] == "Exclude").all())

    def test_missing_column_raises_value_error(
        self, tmp_path, account_mapping, class_mapping
    ):
        bad_csv = tmp_path / "bad.csv"
        bad_csv.write_text("TxnId,Type,Date\n1,Invoice,2024-01-01\n")
        with pytest.raises(ValueError, match="Missing columns"):
            parse_csv(bad_csv, account_mapping, class_mapping)

    def test_unmapped_account_returned(self, tmp_path, account_mapping, class_mapping):
        csv_content = textwrap.dedent("""\
            TxnId,Type,Date,Num,Name,Memo,Account,Class,Clr,Debit/Credit
            9999,Invoice,2024-06-01,INV-X,Test,Memo,UNKNOWN_ACCOUNT_XYZ,RETAIL-DELL,,-100.00
            9999,Invoice,2024-06-01,INV-X,Test,Memo,Accounts Receivable,RETAIL-DELL,,100.00
        """)
        p = tmp_path / "test.csv"
        p.write_text(csv_content, encoding="cp1252")
        _, unmapped, _ = parse_csv(p, account_mapping, class_mapping)
        assert "UNKNOWN_ACCOUNT_XYZ" in unmapped

    def test_class_mapping_applied(self, sample_2024_path, account_mapping, class_mapping):
        df, _, _ = parse_csv(sample_2024_path, account_mapping, class_mapping)
        dell_rows = df[df["Class"] == "RETAIL-DELL"]
        assert (dell_rows["customer_group"] == "Dell").all()

    def test_amount_with_commas(self, tmp_path, account_mapping, class_mapping):
        csv_content = textwrap.dedent("""\
            TxnId,Type,Date,Num,Name,Memo,Account,Class,Clr,Debit/Credit
            1001,Invoice,2024-01-01,INV-1,Dell,Test,Service Revenue,RETAIL-DELL,,"-11,360,000.00"
            1001,Invoice,2024-01-01,INV-1,Dell,Test,Accounts Receivable,RETAIL-DELL,,"11,360,000.00"
        """)
        p = tmp_path / "big.csv"
        p.write_text(csv_content, encoding="cp1252")
        df, _, _ = parse_csv(p, account_mapping, class_mapping)
        rev_row = df[df["pl_category"] == "Revenue"].iloc[0]
        assert rev_row["amount"] == pytest.approx(-11_360_000.0)
