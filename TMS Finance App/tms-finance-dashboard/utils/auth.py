"""
auth.py — Permission enforcement for the TMS Finance Dashboard.

Two modes of operation:
  1. **Desktop / unlocked mode** (default): no session is set, all permission
     checks pass through. The desktop pywebview app keeps working as it does
     today.
  2. **Web mode**: a session is set per request via `set_current_user()`.
     The @requires_permission decorator checks the user's `permissions`
     dict and raises PermissionDenied if access is not granted.

This module also provides bootstrap admin seeding — on first run with an
empty users table, it creates a single Admin account so the first
administrator can log in.

Permission keys match section/sub IDs in ui/js/pages/users.js — these in
turn match the page IDs in index.html.
"""
from __future__ import annotations

import functools
import hashlib
import os
import threading
import uuid
from datetime import datetime, timezone
from typing import Any, Callable

from utils import db
from utils import config_manager


# ─── Bootstrap admin configuration ───────────────────────────────────
BOOTSTRAP_ADMIN_EMAIL = "allorente@tms-lp.com"
BOOTSTRAP_ADMIN_NAME  = "Alejandro Llorente"
ALLOWED_GOOGLE_DOMAIN = "tms-lp.com"


# ─── Custom exceptions ───────────────────────────────────────────────
class AuthError(Exception):
    """Base class for auth-related errors."""


class NotAuthenticated(AuthError):
    """Raised when a request has no valid session and one is required."""


class PermissionDenied(AuthError):
    """Raised when an authenticated user lacks the required permission."""


class UserNotAllowed(AuthError):
    """Raised when a Google login succeeds but the user is not in the
    whitelist (or is inactive)."""


# ─── Per-request user context (thread-local) ─────────────────────────
# In the desktop app, this stays None forever and all checks pass.
# In the web app, FastAPI middleware sets this on each request.
_local = threading.local()


def set_current_user(user: dict | None) -> None:
    """Set the current user for this thread/request.
    Pass None to clear (desktop mode)."""
    _local.user = user


def get_current_user() -> dict | None:
    """Return the current user dict, or None if no session."""
    return getattr(_local, "user", None)


def clear_current_user() -> None:
    """Clear the current user (after a request finishes)."""
    _local.user = None


def is_locked_mode() -> bool:
    """True when permission enforcement is active (web mode).
    False when running locally with no session (desktop mode)."""
    return getattr(_local, "locked", False)


def set_locked_mode(locked: bool) -> None:
    """Enable/disable permission enforcement for this thread.
    Web servers call set_locked_mode(True) at startup."""
    _local.locked = locked


# ─── Permission check helpers ────────────────────────────────────────
def has_permission(permission_key: str, user: dict | None = None) -> bool:
    """Check if the current user (or a specific user) has a permission.

    Returns True if:
      - We're in unlocked mode (desktop) and no session is set
      - The user is an Admin (admins implicitly have everything)
      - The user's permissions dict has the key set to truthy
    """
    if not is_locked_mode():
        return True  # Desktop mode: everything is allowed

    if user is None:
        user = get_current_user()
    if not user:
        return False  # Locked mode + no session = denied

    if user.get("status", "Active") != "Active":
        return False  # Deactivated users are blocked immediately

    if user.get("role") == "Admin":
        return True  # Admins have full access

    perms = user.get("permissions") or {}
    return bool(perms.get(permission_key))


def require_permission(permission_key: str) -> None:
    """Raise PermissionDenied if the current user lacks the permission.
    Use this inside method bodies for ad-hoc checks."""
    if not is_locked_mode():
        return
    user = get_current_user()
    if not user:
        raise NotAuthenticated("No active session")
    if not has_permission(permission_key, user):
        raise PermissionDenied(
            f"User '{user.get('email', '?')}' "
            f"lacks permission '{permission_key}'"
        )


# ─── Decorator ───────────────────────────────────────────────────────
def requires_permission(permission_key: str) -> Callable:
    """Decorator that enforces a permission on a DataAPI method.

    Usage:
        @requires_permission('balanceSheet')
        def get_balance_sheet(self, ...): ...

    In desktop mode (no session set), the decorator is a no-op.
    In web mode, it checks the current user's permissions and either
    proceeds or raises PermissionDenied.
    """
    def decorator(func: Callable) -> Callable:
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            if is_locked_mode():
                user = get_current_user()
                if not user:
                    raise NotAuthenticated(
                        f"Authentication required for {func.__name__}"
                    )
                if not has_permission(permission_key, user):
                    raise PermissionDenied(
                        f"User '{user.get('email', '?')}' lacks "
                        f"permission '{permission_key}' "
                        f"(required by {func.__name__})"
                    )
            # Audit the call (only when locked + a user is present)
            if is_locked_mode() and get_current_user():
                _audit_api_call(func.__name__, permission_key)
            return func(*args, **kwargs)
        # Tag the function so we can introspect later
        wrapper.__permission__ = permission_key
        return wrapper
    return decorator


def _audit_api_call(method_name: str, permission_key: str) -> None:
    """Log an API call to the audit_log table when in locked/web mode."""
    user = get_current_user()
    if not user:
        return
    try:
        ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        c = db._conn()
        c.execute(
            "INSERT INTO audit_log (ts, operation, table_name, record_id, detail)"
            " VALUES (?,?,?,?,?)",
            (ts, "api_call", method_name,
             user.get("email", "?"), permission_key),
        )
        c.commit()
    except Exception as exc:
        db.log.warning("audit_api_call failed: %s", exc)


# ─── Bootstrap admin seeding ─────────────────────────────────────────
def _full_admin_permissions() -> dict:
    """Build a permission dict that grants every section + sub key.
    Mirrors the SECTIONS structure in ui/js/pages/users.js.

    Note: this is the source of truth for the BOOTSTRAP admin only.
    Per-user permissions are managed via the User Management UI which
    builds dynamically from the JS SECTIONS array.
    """
    ALL_KEYS = [
        # Section IDs
        "dashboard", "profile", "strategic_planning",
        "fin_finance", "fin_volumes", "fin_lob", "fin_planning", "fin_close",
        "risk", "compliance_section", "hr", "reports", "system",
        # Page IDs (sub items)
        "generalDashboard", "company",
        "strategic", "performance",
        "overviewMain", "pnlMain", "salesBreakdown", "cogs", "opex",
        "arAnalysis", "daysToInvoice", "taxReturns", "balanceSheet",
        "businessVolumes", "lobVolumes", "otrLoads", "customerVolumes",
        "lobFinancials", "lobPnl", "lobWarehouse", "lobTraffic", "lobFfwd",
        "fpOverview", "fpPnl", "fpSales", "fpCogs", "fpOpex", "fpAr",
        "fpDaysToInvoice",
        "monthEndClosing",
        "assetManagement", "contracts", "insurance",
        "compliance", "oshaCompliance", "fdaCompliance", "fiveSCompliance",
        "employeesNew", "orgChart", "nomina", "pto", "newEmployee",
        "employeeTermination", "contractors",
        "partnerDistribution", "minorityReport", "bodPresentations",
        "settings", "users", "auditLog", "allocation", "costAllocation",
    ]
    return {k: True for k in ALL_KEYS}


def _bootstrap_password_hash() -> str | None:
    """Return the bootstrap admin's initial password hash, or None.

    Reads `BOOTSTRAP_ADMIN_PASSWORD` at call time. If set (recommended
    in production — supply via Secret Manager), the hash is computed
    and baked into the bootstrap record so local login works without
    requiring the admin to log in via Google first.

    Rejects passwords shorter than 8 characters so we don't seed a
    trivially weak credential.
    """
    raw = os.environ.get("BOOTSTRAP_ADMIN_PASSWORD")
    if not raw:
        return None
    if len(raw) < 8:
        db.log.warning(
            "BOOTSTRAP_ADMIN_PASSWORD is shorter than 8 characters — ignoring"
        )
        return None
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def seed_bootstrap_admin() -> dict | None:
    """Create the bootstrap admin account if no users exist yet.

    Runs on every app start but is idempotent:
      * First run: creates a single Admin user with `BOOTSTRAP_ADMIN_EMAIL`
        and, if `BOOTSTRAP_ADMIN_PASSWORD` is set, a seeded password hash
        so local login works from day one.
      * Subsequent runs:
          - Corrects the bootstrap admin's email if it was seeded with
            an outdated value on an older install.
          - Backfills a password_hash if `BOOTSTRAP_ADMIN_PASSWORD` is
            now set but the record has no hash yet. This gives you a
            zero-downtime break-glass: deploy with the env var, next
            request heals the record.

    Returns the created user dict on first run, or None otherwise.
    """
    existing = config_manager.load_users()
    if existing:
        changed = False
        for u in existing:
            if not u.get("is_bootstrap"):
                continue
            # Email backfill
            if u.get("email") != BOOTSTRAP_ADMIN_EMAIL:
                old = u.get("email")
                u["email"] = BOOTSTRAP_ADMIN_EMAIL
                changed = True
                db.log.info("Updated bootstrap admin email: %s -> %s",
                            old, BOOTSTRAP_ADMIN_EMAIL)
            # Password backfill — only if the record has no hash yet.
            # Never overwrites an existing password (the admin may have
            # rotated it via User Management).
            if not u.get("password_hash"):
                hashed = _bootstrap_password_hash()
                if hashed:
                    u["password_hash"] = hashed
                    changed = True
                    db.log.info("Backfilled bootstrap admin password hash")
        if changed:
            config_manager.save_users(existing)
        return None  # Already have users, nothing more to do

    admin = {
        "id":         str(uuid.uuid4()),
        "full_name":  BOOTSTRAP_ADMIN_NAME,
        "email":      BOOTSTRAP_ADMIN_EMAIL,
        "phone":      "",
        "department": "Executive",
        "role":       "Admin",
        "status":     "Active",
        "notes":      "Bootstrap admin account — created automatically on "
                      "first run. Edit or delete via User Management.",
        "permissions": _full_admin_permissions(),
        "created_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "is_bootstrap": True,
    }
    initial_hash = _bootstrap_password_hash()
    if initial_hash:
        admin["password_hash"] = initial_hash
        db.log.info("Seeded bootstrap admin with initial password")

    config_manager.save_users([admin])
    db.log.info("Seeded bootstrap admin: %s", BOOTSTRAP_ADMIN_EMAIL)
    db.audit("seed", "users", admin["id"], "Bootstrap admin created")
    return admin


# ─── Login helper for the future web layer ───────────────────────────
def authenticate_google_user(email: str) -> dict:
    """Look up a user by email after a successful Google OAuth login.

    Validates:
      1. Email belongs to the allowed Google Workspace domain
      2. User exists in the users table
      3. User is Active

    Returns the user dict on success.
    Raises UserNotAllowed if any check fails.
    """
    if not email:
        raise UserNotAllowed("Empty email from Google")

    email_lower = email.lower().strip()

    # Domain check
    if not email_lower.endswith(f"@{ALLOWED_GOOGLE_DOMAIN}"):
        raise UserNotAllowed(
            f"Email '{email_lower}' is not in the allowed Google "
            f"Workspace domain ({ALLOWED_GOOGLE_DOMAIN})"
        )

    # User lookup
    users = config_manager.load_users()
    matched = next(
        (u for u in users if u.get("email", "").lower().strip() == email_lower),
        None
    )
    if not matched:
        raise UserNotAllowed(
            f"User '{email_lower}' is not authorized to access this "
            f"application. Contact your administrator to request access."
        )

    # Active check
    if matched.get("status", "Active") != "Active":
        raise UserNotAllowed(
            f"User '{email_lower}' is currently inactive. "
            f"Contact your administrator to reactivate access."
        )

    # Strip password_hash before returning
    return {k: v for k, v in matched.items() if k != "password_hash"}


# ─── Local password authentication (optional) ────────────────────────
def authenticate_local(email: str, password: str) -> dict:
    """Verify a username/password combination for local login.
    Used as a fallback when Google OAuth is not available."""
    if not email or not password:
        raise UserNotAllowed("Email and password required")

    users = config_manager.load_users()
    matched = next(
        (u for u in users if u.get("email", "").lower().strip() == email.lower().strip()),
        None
    )
    if not matched:
        raise UserNotAllowed("Invalid credentials")

    if matched.get("status", "Active") != "Active":
        raise UserNotAllowed("Account is inactive")

    expected_hash = matched.get("password_hash", "")
    if not expected_hash:
        raise UserNotAllowed("No password set on this account")

    actual_hash = hashlib.sha256(password.encode("utf-8")).hexdigest()
    if actual_hash != expected_hash:
        raise UserNotAllowed("Invalid credentials")

    return {k: v for k, v in matched.items() if k != "password_hash"}
