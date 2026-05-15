"""Shared pytest fixtures."""
import json
import sqlite3
from pathlib import Path

import pandas as pd
import pytest

FIXTURES_DIR = Path(__file__).parent / "fixtures"
CONFIG_DIR = Path(__file__).parent.parent / "config"


def _load_kv_from_sql(filename: str, key: str):
    """Read a bundled SQL seed file and extract the given kv value."""
    sql_path = CONFIG_DIR / filename
    conn = sqlite3.connect(":memory:")
    conn.execute(
        "CREATE TABLE kv_store (key TEXT PRIMARY KEY, value TEXT NOT NULL)"
    )
    conn.executescript(sql_path.read_text(encoding="utf-8"))
    row = conn.execute(
        "SELECT value FROM kv_store WHERE key=?", (key,)
    ).fetchone()
    conn.close()
    return json.loads(row[0]) if row else {}


@pytest.fixture
def account_mapping():
    return _load_kv_from_sql("default_account_mapping.sql", "account_mapping")


@pytest.fixture
def class_mapping():
    return _load_kv_from_sql("default_class_mapping.sql", "class_mapping")


@pytest.fixture
def thresholds():
    return {"revenue_pct": 5.0, "cost_pct_of_sales": 3.0, "overrides": {}}


@pytest.fixture
def sample_2024_path():
    return FIXTURES_DIR / "sample_2024.csv"


@pytest.fixture
def sample_2025_path():
    return FIXTURES_DIR / "sample_2025.csv"


@pytest.fixture
def parsed_2024(sample_2024_path, account_mapping, class_mapping):
    from utils.data_loader import parse_csv
    df, _, _ = parse_csv(sample_2024_path, account_mapping, class_mapping)
    return df


@pytest.fixture
def parsed_2025(sample_2025_path, account_mapping, class_mapping):
    from utils.data_loader import parse_csv
    df, _, _ = parse_csv(sample_2025_path, account_mapping, class_mapping)
    return df


@pytest.fixture
def pnl_2024(parsed_2024):
    from utils.aggregator import calc_pnl
    return calc_pnl(parsed_2024)


@pytest.fixture
def pnl_2025(parsed_2025):
    from utils.aggregator import calc_pnl
    return calc_pnl(parsed_2025)
