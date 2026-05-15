"""Tests for API.export_strategic_plan_image.

Covers the happy path (PNG bytes written to the chosen path), payload
validation (rejects non-PNG / malformed data URLs), and the user-cancel
case (no file written, no exception).
"""
import base64
import threading
from pathlib import Path

import pytest


# 1x1 transparent PNG
_PNG_1X1 = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
)
_VALID_DATA_URL = "data:image/png;base64," + base64.b64encode(_PNG_1X1).decode()


@pytest.fixture
def isolated_db(tmp_path, monkeypatch):
    """Point utils.db at a temp SQLite file (mirrors test_user_passwords)."""
    from utils import db

    monkeypatch.setattr(db, "_BASE", tmp_path)
    monkeypatch.setattr(db, "DB_PATH", tmp_path / "tms_finance.db")
    monkeypatch.setattr(db, "BACKUP_DIR", tmp_path / "backups")
    monkeypatch.setattr(db, "_local", threading.local())
    monkeypatch.setattr(db, "_initialized", False)
    db.init_db()
    yield db


@pytest.fixture
def api(isolated_db):
    from api.data_api import API
    return API()


class _FakeWindow:
    def __init__(self, save_path):
        self._save_path = save_path
        self.calls = []

    def create_file_dialog(self, dialog_type, save_filename=None,
                           file_types=None, allow_multiple=False):
        self.calls.append({
            "dialog_type": dialog_type,
            "save_filename": save_filename,
            "file_types": file_types,
        })
        return [str(self._save_path)] if self._save_path else None


class TestExportStrategicPlanImage:

    def test_writes_png_to_chosen_path(self, api, tmp_path, monkeypatch):
        target = tmp_path / "strategic.png"
        fake = _FakeWindow(target)
        from api import data_api
        monkeypatch.setattr(data_api.webview, "active_window", lambda: fake)

        res = api.export_strategic_plan_image(_VALID_DATA_URL)

        assert res["success"] is True
        assert res["path"] == str(target)
        assert target.exists()
        # File on disk matches the bytes we encoded into the data URL
        assert target.read_bytes() == _PNG_1X1
        # Save dialog was offered with a sensible default filename
        assert fake.calls and fake.calls[0]["save_filename"].endswith(".png")
        assert fake.calls[0]["save_filename"].startswith("TMS_Strategic_Plan_")

    def test_user_cancel_returns_cancelled(self, api, monkeypatch):
        fake = _FakeWindow(None)  # dialog returns None
        from api import data_api
        monkeypatch.setattr(data_api.webview, "active_window", lambda: fake)

        res = api.export_strategic_plan_image(_VALID_DATA_URL)
        assert res["success"] is False
        assert res["error"] == "Cancelled"

    def test_rejects_non_png_data_url(self, api, monkeypatch):
        # No file dialog should be opened — we should bail before that
        from api import data_api
        monkeypatch.setattr(
            data_api.webview, "active_window",
            lambda: pytest.fail("dialog opened for invalid payload"),
        )
        bad = "data:image/jpeg;base64," + base64.b64encode(b"x").decode()
        res = api.export_strategic_plan_image(bad)
        assert res["success"] is False
        assert "PNG" in res["error"]

    def test_rejects_malformed_payload(self, api, monkeypatch):
        from api import data_api
        monkeypatch.setattr(
            data_api.webview, "active_window",
            lambda: pytest.fail("dialog opened for invalid payload"),
        )
        res = api.export_strategic_plan_image("not-a-data-url")
        assert res["success"] is False
        assert "Invalid" in res["error"]

    def test_rejects_non_string_payload(self, api, monkeypatch):
        from api import data_api
        monkeypatch.setattr(
            data_api.webview, "active_window",
            lambda: pytest.fail("dialog opened for invalid payload"),
        )
        res = api.export_strategic_plan_image(None)
        assert res["success"] is False
        assert "Invalid" in res["error"]
