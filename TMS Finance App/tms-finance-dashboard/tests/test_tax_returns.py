"""Tests for tax returns API methods."""
import threading
import pytest


@pytest.fixture(autouse=True)
def _isolate_db(tmp_path, monkeypatch):
    """Use a temp DB for each test."""
    from utils import db as db_mod

    test_db = tmp_path / "test.db"
    monkeypatch.setattr(db_mod, "DB_PATH", test_db)
    monkeypatch.setattr(db_mod, "_BASE", tmp_path)
    monkeypatch.setattr(db_mod, "LOG_DIR", tmp_path / "logs")
    monkeypatch.setattr(db_mod, "BACKUP_DIR", tmp_path / "backups")
    monkeypatch.setattr(db_mod, "_initialized", False)
    db_mod._local = threading.local()

    db_mod.init_db()


@pytest.fixture
def api():
    from api.data_api import API
    return API()


class TestGetTaxReturns:
    def test_empty(self, api):
        result = api.get_tax_returns()
        assert result == {}

    def test_returns_saved_data(self, api):
        api.save_tax_return({"company": "TMS", "year": 2024, "status": "Filed", "notes": "Complete"})
        result = api.get_tax_returns()
        assert "TMS" in result
        assert len(result["TMS"]) == 1
        assert result["TMS"][0]["year"] == 2024
        assert result["TMS"][0]["status"] == "Filed"


class TestSaveTaxReturn:
    def test_add_new(self, api):
        result = api.save_tax_return({"company": "QHE US", "year": 2023, "status": "Pending"})
        assert result["success"] is True
        assert "id" in result["entry"]

    def test_update_existing(self, api):
        r1 = api.save_tax_return({"company": "TMS", "year": 2024, "status": "Pending"})
        rec_id = r1["entry"]["id"]
        r2 = api.save_tax_return({"company": "TMS", "year": 2024, "status": "Filed", "id": rec_id})
        assert r2["success"] is True
        data = api.get_tax_returns()
        assert len(data["TMS"]) == 1
        assert data["TMS"][0]["status"] == "Filed"

    def test_multiple_companies(self, api):
        api.save_tax_return({"company": "TMS", "year": 2024, "status": "Filed"})
        api.save_tax_return({"company": "QHE US", "year": 2024, "status": "Pending"})
        api.save_tax_return({"company": "QHE Mexico", "year": 2024, "status": "In Progress"})
        data = api.get_tax_returns()
        assert len(data["TMS"]) == 1
        assert len(data["QHE US"]) == 1
        assert len(data["QHE Mexico"]) == 1

    def test_multiple_years(self, api):
        api.save_tax_return({"company": "TMS", "year": 2022, "status": "Filed"})
        api.save_tax_return({"company": "TMS", "year": 2023, "status": "Filed"})
        api.save_tax_return({"company": "TMS", "year": 2024, "status": "Pending"})
        data = api.get_tax_returns()
        assert len(data["TMS"]) == 3
        years = [r["year"] for r in data["TMS"]]
        assert 2022 in years and 2023 in years and 2024 in years


class TestDeleteTaxReturn:
    def test_delete(self, api):
        r = api.save_tax_return({"company": "TMS", "year": 2024, "status": "Filed"})
        rec_id = r["entry"]["id"]
        result = api.delete_tax_return("TMS", rec_id)
        assert result["success"] is True
        data = api.get_tax_returns()
        assert len(data.get("TMS", [])) == 0

    def test_delete_one_preserves_others(self, api):
        r1 = api.save_tax_return({"company": "TMS", "year": 2023, "status": "Filed"})
        r2 = api.save_tax_return({"company": "TMS", "year": 2024, "status": "Filed"})
        api.delete_tax_return("TMS", r1["entry"]["id"])
        data = api.get_tax_returns()
        assert len(data["TMS"]) == 1
        assert data["TMS"][0]["year"] == 2024
