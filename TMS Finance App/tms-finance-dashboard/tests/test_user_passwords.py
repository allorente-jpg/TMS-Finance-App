"""End-to-end tests proving user passwords are persisted by save_user.

These tests use a temporary SQLite DB so they don't touch ~/.tms-finance/.
They cover:
  - New user: password hashed and saved
  - Edit without password: existing hash preserved
  - Edit with new password: hash updated
  - Round-trip authenticate_local works after save
"""
import hashlib
from pathlib import Path

import pytest


@pytest.fixture
def isolated_db(tmp_path, monkeypatch):
    """Point utils.db at a temp SQLite file and reset its thread-local cache."""
    import threading
    from utils import db

    monkeypatch.setattr(db, "_BASE", tmp_path)
    monkeypatch.setattr(db, "DB_PATH", tmp_path / "tms_finance.db")
    monkeypatch.setattr(db, "BACKUP_DIR", tmp_path / "backups")
    # Reset thread-local conn + the one-shot init flag so a fresh DB is opened
    monkeypatch.setattr(db, "_local", threading.local())
    monkeypatch.setattr(db, "_initialized", False)
    db.init_db()
    yield db


@pytest.fixture
def api(isolated_db):
    from api.data_api import API
    return API()


def _sha(pw: str) -> str:
    return hashlib.sha256(pw.encode("utf-8")).hexdigest()


class TestSaveUserPassword:

    def test_new_user_password_is_hashed_and_saved(self, api, isolated_db):
        res = api.save_user({
            "full_name": "Jane Doe",
            "email": "jane@tms-lp.com",
            "role": "Viewer",
            "status": "Active",
            "password": "supersecret123",
        })
        assert res["success"] is True

        # Read the raw record straight from the DB (bypassing get_users which
        # strips password_hash) to confirm the hash made it to disk.
        from utils import config_manager
        users = config_manager.load_users()
        jane = next(u for u in users if u["email"] == "jane@tms-lp.com")
        assert jane["password_hash"] == _sha("supersecret123")

    def test_edit_without_password_preserves_existing_hash(self, api):
        api.save_user({
            "full_name": "Bob",
            "email": "bob@tms-lp.com",
            "role": "Viewer",
            "status": "Active",
            "password": "originalpass",
        })
        from utils import config_manager
        bob = next(u for u in config_manager.load_users()
                   if u["email"] == "bob@tms-lp.com")
        original_hash = bob["password_hash"]

        # Edit Bob WITHOUT supplying a new password
        api.save_user({
            "id": bob["id"],
            "full_name": "Bob Smith",
            "email": "bob@tms-lp.com",
            "role": "Viewer",
            "status": "Active",
        })

        bob2 = next(u for u in config_manager.load_users()
                    if u["email"] == "bob@tms-lp.com")
        assert bob2["full_name"] == "Bob Smith"
        assert bob2["password_hash"] == original_hash

    def test_edit_with_new_password_replaces_hash(self, api):
        api.save_user({
            "full_name": "Carol",
            "email": "carol@tms-lp.com",
            "role": "Viewer",
            "status": "Active",
            "password": "firstpass1",
        })
        from utils import config_manager
        carol = next(u for u in config_manager.load_users()
                     if u["email"] == "carol@tms-lp.com")
        old_hash = carol["password_hash"]

        api.save_user({
            "id": carol["id"],
            "full_name": "Carol",
            "email": "carol@tms-lp.com",
            "role": "Viewer",
            "status": "Active",
            "password": "brandnew2024",
        })

        carol2 = next(u for u in config_manager.load_users()
                      if u["email"] == "carol@tms-lp.com")
        assert carol2["password_hash"] == _sha("brandnew2024")
        assert carol2["password_hash"] != old_hash

    def test_password_too_short_is_rejected(self, api):
        res = api.save_user({
            "full_name": "Short",
            "email": "short@tms-lp.com",
            "role": "Viewer",
            "status": "Active",
            "password": "abc",
        })
        assert res["success"] is False
        assert "8 characters" in res["error"]

    def test_new_user_without_password_is_rejected(self, api):
        res = api.save_user({
            "full_name": "Nopw",
            "email": "nopw@tms-lp.com",
            "role": "Viewer",
            "status": "Active",
        })
        assert res["success"] is False
        assert "Password is required" in res["error"]

    def test_authenticate_local_works_after_save(self, api):
        api.save_user({
            "full_name": "Dave",
            "email": "dave@tms-lp.com",
            "role": "Admin",
            "status": "Active",
            "password": "letmein99",
        })
        from utils import auth
        # Correct password authenticates
        u = auth.authenticate_local("dave@tms-lp.com", "letmein99")
        assert u["email"] == "dave@tms-lp.com"
        assert "password_hash" not in u  # auth strips it on return

        # Wrong password rejected
        with pytest.raises(auth.UserNotAllowed):
            auth.authenticate_local("dave@tms-lp.com", "wrongpass")

    def test_get_users_strips_password_hash_from_response(self, api):
        api.save_user({
            "full_name": "Eve",
            "email": "eve@tms-lp.com",
            "role": "Viewer",
            "status": "Active",
            "password": "evepassword",
        })
        users = api.get_users()
        eve = next(u for u in users if u["email"] == "eve@tms-lp.com")
        assert "password_hash" not in eve
        assert "password" not in eve
