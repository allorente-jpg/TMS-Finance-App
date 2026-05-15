"""Tests for utils/config_manager.py"""
import json
from pathlib import Path
from unittest.mock import patch

import pytest

from utils import config_manager


@pytest.fixture
def tmp_user_dir(tmp_path, monkeypatch):
    """Redirect all config I/O to a temp directory."""
    user_dir = tmp_path / ".tms-finance"
    monkeypatch.setattr(config_manager, "_user_config_dir", lambda: user_dir)
    return user_dir


@pytest.fixture
def bundled_dir():
    return Path(__file__).parent.parent / "config"


class TestInitConfig:
    def test_creates_user_dir(self, tmp_user_dir, bundled_dir):
        assert not tmp_user_dir.exists()
        config_manager.init_config(bundled_dir)
        assert tmp_user_dir.exists()

    def test_copies_account_mapping(self, tmp_user_dir, bundled_dir):
        config_manager.init_config(bundled_dir)
        assert (tmp_user_dir / "account_mapping.json").exists()

    def test_copies_class_mapping(self, tmp_user_dir, bundled_dir):
        config_manager.init_config(bundled_dir)
        assert (tmp_user_dir / "class_mapping.json").exists()

    def test_copies_thresholds(self, tmp_user_dir, bundled_dir):
        config_manager.init_config(bundled_dir)
        assert (tmp_user_dir / "thresholds.json").exists()

    def test_does_not_overwrite_existing(self, tmp_user_dir, bundled_dir):
        config_manager.init_config(bundled_dir)
        # Modify the user copy
        user_file = tmp_user_dir / "account_mapping.json"
        user_file.write_text('{"custom": "value"}', encoding="utf-8")
        # Run init again — should NOT overwrite
        config_manager.init_config(bundled_dir)
        content = json.loads(user_file.read_text(encoding="utf-8"))
        assert content == {"custom": "value"}


class TestResetToDefaults:
    def test_overwrites_existing(self, tmp_user_dir, bundled_dir):
        config_manager.init_config(bundled_dir)
        user_file = tmp_user_dir / "account_mapping.json"
        user_file.write_text('{"custom": "value"}', encoding="utf-8")
        config_manager.reset_to_defaults(bundled_dir)
        content = json.loads(user_file.read_text(encoding="utf-8"))
        assert "custom" not in content
        assert "Service Revenue" in content


class TestLoadSave:
    def test_load_account_mapping_roundtrip(self, tmp_user_dir, bundled_dir):
        config_manager.init_config(bundled_dir)
        mapping = config_manager.load_account_mapping()
        assert isinstance(mapping, dict)
        assert "Service Revenue" in mapping

    def test_save_and_reload_account_mapping(self, tmp_user_dir, bundled_dir):
        config_manager.init_config(bundled_dir)
        mapping = config_manager.load_account_mapping()
        mapping["NEW_ACCOUNT"] = {"category": "OPEX", "display_label": "New Account"}
        config_manager.save_account_mapping(mapping)
        reloaded = config_manager.load_account_mapping()
        assert "NEW_ACCOUNT" in reloaded
        assert reloaded["NEW_ACCOUNT"]["display_label"] == "New Account"

    def test_save_and_reload_thresholds(self, tmp_user_dir, bundled_dir):
        config_manager.init_config(bundled_dir)
        config_manager.save_thresholds({"revenue_pct": 10.0, "cost_pct_of_sales": 7.0, "overrides": {}})
        reloaded = config_manager.load_thresholds()
        assert reloaded["revenue_pct"] == pytest.approx(10.0)
        assert reloaded["cost_pct_of_sales"] == pytest.approx(7.0)

    def test_save_and_reload_class_mapping(self, tmp_user_dir, bundled_dir):
        config_manager.init_config(bundled_dir)
        mapping = config_manager.load_class_mapping()
        mapping["NEW_CLASS"] = {"customer_group": "TestCo", "lob": "TestLOB"}
        config_manager.save_class_mapping(mapping)
        reloaded = config_manager.load_class_mapping()
        assert "NEW_CLASS" in reloaded

    def test_default_account_mapping_has_service_revenue(self, tmp_user_dir, bundled_dir):
        config_manager.init_config(bundled_dir)
        mapping = config_manager.load_account_mapping()
        assert mapping["Service Revenue"]["category"] == "Revenue"

    def test_default_thresholds_values(self, tmp_user_dir, bundled_dir):
        config_manager.init_config(bundled_dir)
        thresholds = config_manager.load_thresholds()
        assert thresholds["revenue_pct"] == pytest.approx(5.0)
        assert thresholds["cost_pct_of_sales"] == pytest.approx(3.0)
        assert "overrides" in thresholds
