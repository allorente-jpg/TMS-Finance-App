"""
Data loader: parses QuickBooks Transaction Pro CSV exports.

Key behaviours:
- Encoding: cp1252
- Debit/Credit sign convention: revenue credits are NEGATIVE in QB exports.
  All negation happens here in _normalize_amount() — never downstream.
- Returns (DataFrame, unmapped_accounts: list, unmapped_classes: list)
"""
import re
from pathlib import Path

import pandas as pd

EXPECTED_COLUMNS = {
    "TxnId", "Type", "Date", "Num", "Name",
    "Memo", "Account", "Class", "Clr", "Debit/Credit",
}


def _normalize_amount(raw: str) -> float:
    """
    Parse a QB Debit/Credit string to a signed float.
    Parentheses denote negative: (1,234.56) → -1234.56
    """
    if pd.isna(raw) or str(raw).strip() == "":
        return 0.0
    s = str(raw).strip()
    negative = s.startswith("(") and s.endswith(")")
    s = s.strip("()")
    s = re.sub(r"[,$]", "", s)
    try:
        value = float(s)
    except ValueError:
        return 0.0
    return -value if negative else value


def _apply_account_mapping(df: pd.DataFrame, account_mapping: dict) -> tuple[pd.DataFrame, list]:
    """Add pl_category and display_label columns; collect unmapped accounts."""
    unmapped = []
    categories = []
    labels = []
    for account in df["Account"]:
        if pd.isna(account) or str(account).strip() == "":
            categories.append("Exclude")
            labels.append("")
            continue
        acct = str(account).strip()
        if acct in account_mapping:
            entry = account_mapping[acct]
            categories.append(entry.get("category", "Unmapped"))
            labels.append(entry.get("display_label", acct))
        else:
            categories.append("Unmapped")
            labels.append(acct)
            if acct not in unmapped:
                unmapped.append(acct)
    df = df.copy()
    df["pl_category"] = categories
    df["display_label"] = labels
    return df, unmapped


def _build_sorted_rules(class_mapping: dict) -> tuple[list, dict]:
    """
    Pre-process the class_mapping into a sorted rules list and a fallback dict.

    Specificity scoring (higher = checked first):
      name specified:         +4
      class specified:        +2
      memo_contains specified: +1

    Within the same score, original list order is preserved (stable sort).
    """
    rules = class_mapping.get("rules", [])
    fallback = class_mapping.get("fallback", {
        "customer_group": "Unclassified",
        "lob": "Unclassified",
        "sub_lob": "",
    })

    def _score(rule: dict) -> int:
        s = 0
        if rule.get("name", "").strip():         s += 4
        if rule.get("class", "").strip():        s += 2
        if rule.get("memo_contains", "").strip(): s += 1
        return s

    sorted_rules = sorted(rules, key=_score, reverse=True)
    return sorted_rules, fallback


def _apply_class_mapping(df: pd.DataFrame, class_mapping: dict) -> tuple[pd.DataFrame, list]:
    """
    Add customer_group, lob, and sub_lob columns.

    Matching hierarchy (highest specificity first):
      1. name (exact)  +  class (exact / prefix)  +  memo_contains (substring)
      2. name (exact)  +  class (exact / prefix)
      3. name (exact)  +  memo_contains (substring)
      4. class (exact / prefix)  +  memo_contains (substring)
      5. name (exact) only
      6. class (exact / prefix) only
      7. memo_contains (substring) only
      8. fallback

    Within each tier, original JSON order is preserved.
    """
    sorted_rules, fallback = _build_sorted_rules(class_mapping)

    unmapped = []
    groups: list = []
    lobs: list = []
    sub_lobs: list = []

    for name_val, cls_val, memo_val in zip(df["Name"], df["Class"], df["Memo"]):
        name_str = "" if (pd.isna(name_val) or str(name_val).strip() == "") else str(name_val).strip()
        cls_str  = "" if (pd.isna(cls_val)  or str(cls_val).strip()  == "") else str(cls_val).strip()
        memo_str = "" if (pd.isna(memo_val) or str(memo_val).strip() == "") else str(memo_val).strip()

        matched = None
        for rule in sorted_rules:
            rule_name  = rule.get("name", "").strip()
            rule_class = rule.get("class", "").strip()
            rule_memo  = rule.get("memo_contains", "").strip()

            # name: exact match
            if rule_name and name_str != rule_name:
                continue

            # class: exact match OR prefix (transaction class starts with rule class)
            if rule_class and cls_str != rule_class and not cls_str.startswith(rule_class):
                continue

            # memo_contains: case-insensitive substring
            if rule_memo and rule_memo.lower() not in memo_str.lower():
                continue

            matched = rule
            break

        if matched:
            groups.append(matched.get("customer_group", "Unclassified"))
            lobs.append(matched.get("lob", "Unclassified"))
            sub_lobs.append(matched.get("sub_lob", "") or "")
        else:
            groups.append(fallback.get("customer_group", "Unclassified"))
            lobs.append(fallback.get("lob", "Unclassified"))
            sub_lobs.append(fallback.get("sub_lob", "") or "")
            if cls_str and cls_str not in unmapped:
                unmapped.append(cls_str)

    df = df.copy()
    df["customer_group"] = groups
    df["lob"]            = lobs
    df["sub_lob"]        = sub_lobs
    return df, unmapped


def parse_csv(
    filepath: str | Path,
    account_mapping: dict,
    class_mapping: dict,
) -> tuple[pd.DataFrame, list, list]:
    """
    Parse a QuickBooks Transaction Pro CSV export.

    Returns:
        (df, unmapped_accounts, unmapped_classes)

    Raises:
        ValueError with a user-friendly message on schema / encoding issues.
    """
    filepath = Path(filepath)

    # --- Read ---
    # Try cp1252 (QB default) → utf-8 → latin-1 (always succeeds; rescues
    # files with mixed cp1252/utf-8 byte sequences).
    df = None
    last_err = None
    for enc in ("cp1252", "utf-8", "latin-1"):
        try:
            df = pd.read_csv(
                filepath,
                encoding=enc,
                dtype=str,
                keep_default_na=False,
                low_memory=False,
            )
            break
        except UnicodeDecodeError as e:
            last_err = e
            continue
        except Exception as e:
            raise ValueError(f"Could not open '{filepath.name}': {e}") from e
    if df is None:
        raise ValueError(
            f"Could not read '{filepath.name}'. "
            "Make sure this is a QuickBooks Transaction Pro CSV export."
        ) from last_err

    # Strip column names
    df.columns = [c.strip() for c in df.columns]

    # --- Schema validation ---
    missing = EXPECTED_COLUMNS - set(df.columns)
    if missing:
        raise ValueError(
            f"Missing columns in '{filepath.name}': {', '.join(sorted(missing))}. "
            "Is this a QuickBooks Transaction Pro export?"
        )

    # --- Clean fields ---
    df["TxnId"] = df["TxnId"].str.strip()
    df["Type"] = df["Type"].str.strip()
    df["Account"] = df["Account"].str.strip()
    df["Class"] = df["Class"].str.strip()
    df["Name"] = df["Name"].str.strip()
    df["Memo"] = df["Memo"].str.strip()

    # --- Parse amounts (sign convention normalised here) ---
    df["amount"] = df["Debit/Credit"].apply(_normalize_amount)

    # --- Parse dates ---
    df["Date"] = pd.to_datetime(df["Date"], errors="coerce")
    invalid_dates = df["Date"].isna().sum()
    if invalid_dates > df.shape[0] * 0.5:
        raise ValueError(
            f"More than 50% of dates could not be parsed in '{filepath.name}'. "
            "Check the date format (expected YYYY-MM-DD)."
        )
    df["fiscal_year"] = df["Date"].dt.year.fillna(0).astype(int)

    # --- Apply mappings ---
    df, unmapped_accounts = _apply_account_mapping(df, account_mapping)
    df, unmapped_classes = _apply_class_mapping(df, class_mapping)

    return df, unmapped_accounts, unmapped_classes
