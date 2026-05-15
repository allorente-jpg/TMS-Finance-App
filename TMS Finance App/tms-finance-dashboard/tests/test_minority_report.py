"""Tests for minority report API methods."""
import sqlite3
import threading
from unittest.mock import patch, MagicMock

import pytest


@pytest.fixture(autouse=True)
def _isolate_db(tmp_path, monkeypatch):
    """Use an in-memory DB for each test, patching db module globals."""
    from utils import db as db_mod

    test_db = tmp_path / "test.db"
    monkeypatch.setattr(db_mod, "DB_PATH", test_db)
    monkeypatch.setattr(db_mod, "_BASE", tmp_path)
    monkeypatch.setattr(db_mod, "LOG_DIR", tmp_path / "logs")
    monkeypatch.setattr(db_mod, "BACKUP_DIR", tmp_path / "backups")
    monkeypatch.setattr(db_mod, "_initialized", False)
    # Reset thread-local connection
    db_mod._local = threading.local()
    db_mod.init_db()


@pytest.fixture
def api():
    from api.data_api import API as DataAPI
    return DataAPI()


def _seed(api):
    """Insert sample minority report data."""
    api.save_minority_quarter({
        "year": 2024,
        "quarter": "1Q",
        "entries": [
            {"tier": "Tier 1", "vendor": "TOTAL SALES TMS", "amount": 4467810.12},
            {"tier": "Tier 1", "vendor": "Tier 1 - TMS Invoice/Sales to DELL", "amount": 2347350.89},
            {"tier": "Tier 1", "vendor": "TMS Minority Supplier Number", "amount": 0.53},
            {"tier": "Tier 2", "vendor": "Rivas Delivery", "vendor_type": "SBE", "amount": 46100},
            {"tier": "Tier 2", "vendor": "A&A World Logistic", "vendor_type": "SBE", "amount": 35545.21},
        ],
    })


class TestGetMinorityReport:
    def test_empty(self, api):
        result = api.get_minority_report()
        assert result["quarter_keys"] == []
        assert result["tier1"] == {}

    def test_with_data(self, api):
        _seed(api)
        result = api.get_minority_report()
        assert "2024" in [str(y) for y in result["years"]]
        assert "2024_1Q" in result["quarter_keys"]
        assert "TOTAL SALES TMS" in result["tier1"]
        assert result["tier1"]["TOTAL SALES TMS"]["2024_1Q"] == pytest.approx(4467810.12)
        assert "Rivas Delivery" in result["tier2_vendors"]
        assert result["tier2_vendors"]["Rivas Delivery"]["type"] == "SBE"
        assert result["tier2_vendors"]["Rivas Delivery"]["data"]["2024_1Q"] == pytest.approx(46100)


class TestSaveMinorityEntry:
    def test_save_single(self, api):
        result = api.save_minority_entry({
            "tier": "Tier 2",
            "vendor": "Test Vendor",
            "vendor_type": "MBE",
            "year": 2025,
            "quarter": "2Q",
            "amount": 12345.67,
        })
        assert result["success"] is True

        data = api.get_minority_report()
        assert "Test Vendor" in data["tier2_vendors"]
        assert data["tier2_vendors"]["Test Vendor"]["data"]["2025_2Q"] == pytest.approx(12345.67)

    def test_missing_field(self, api):
        result = api.save_minority_entry({"tier": "Tier 1", "vendor": "X"})
        assert result["success"] is False
        assert "Missing field" in result["error"]

    def test_upsert(self, api):
        entry = {
            "tier": "Tier 2", "vendor": "V1", "vendor_type": "SBE",
            "year": 2025, "quarter": "1Q", "amount": 100,
        }
        api.save_minority_entry(entry)
        entry["amount"] = 200
        api.save_minority_entry(entry)
        data = api.get_minority_report()
        assert data["tier2_vendors"]["V1"]["data"]["2025_1Q"] == pytest.approx(200)


class TestSaveMinorityQuarter:
    def test_bulk_save(self, api):
        result = api.save_minority_quarter({
            "year": 2025,
            "quarter": "3Q",
            "entries": [
                {"tier": "Tier 1", "vendor": "TOTAL SALES TMS", "amount": 5000000},
                {"tier": "Tier 2", "vendor": "Vendor A", "vendor_type": "MBE", "amount": 50000},
                {"tier": "Tier 2", "vendor": "Vendor B", "vendor_type": "SBE", "amount": 30000},
            ],
        })
        assert result["success"] is True
        assert result["count"] == 3

        data = api.get_minority_report()
        assert "2025_3Q" in result or "2025_3Q" in data["quarter_keys"]
        assert data["tier1"]["TOTAL SALES TMS"]["2025_3Q"] == pytest.approx(5000000)


class TestDeleteMinorityEntry:
    def test_delete(self, api):
        _seed(api)
        result = api.delete_minority_entry("Tier 2", "Rivas Delivery", 2024, "1Q")
        assert result["success"] is True

        data = api.get_minority_report()
        assert "Rivas Delivery" not in data["tier2_vendors"]


class TestGetMinorityVendors:
    def test_vendors_list(self, api):
        _seed(api)
        result = api.get_minority_vendors()
        names = [v["vendor"] for v in result["vendors"]]
        assert "Rivas Delivery" in names
        assert "TOTAL SALES TMS" in names
