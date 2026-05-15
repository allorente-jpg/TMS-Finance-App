"""Tests for the performance-evaluation workflow:
submit_self_evaluation → approve_evaluation / reset_evaluation / get_evaluation.

The flow we're guarding:
  1. Employee submits self-ratings → status 'self_submitted'.
  2. Supervisor approves with their ratings → status 'completed'.
  3. Status transitions cannot be skipped (supervisor can't approve a draft).
  4. Period must be 'mid_year' or 'annual'.
  5. Ratings must be 1-5.
"""
from __future__ import annotations

import threading
import pytest


@pytest.fixture(autouse=True)
def _isolate_db(tmp_path, monkeypatch):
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
def isolated_perf(tmp_path, monkeypatch):
    """Redirect performance load/save to an in-memory dict so tests don't touch disk."""
    store = {}

    def _load_performance():
        return store.get("data", {})

    def _save_performance(data):
        store["data"] = data

    from utils import config_manager
    monkeypatch.setattr(config_manager, "load_performance", _load_performance)
    monkeypatch.setattr(config_manager, "save_performance", _save_performance)
    return store


@pytest.fixture
def api():
    from api.data_api import API as DataAPI
    return DataAPI()


PERSON = "Alex Llorente"
YEAR = 2025
SAMPLE_RATINGS = [
    {"goal_idx": 0, "goal_description": "Increase revenue 15%",
     "weight": 40, "self_rating": 4, "self_comments": "On track."},
    {"goal_idx": 1, "goal_description": "Launch new module",
     "weight": 30, "self_rating": 3, "self_comments": "Met scope."},
]


# ── Validation ──────────────────────────────────────────────────────────────

def test_invalid_period_rejected(api, isolated_perf):
    res = api.submit_self_evaluation(PERSON, YEAR, "quarterly", SAMPLE_RATINGS)
    assert res["success"] is False
    assert "Invalid period" in res["error"]


def test_self_rating_out_of_range_rejected(api, isolated_perf):
    bad = [{"goal_idx": 0, "self_rating": 6}]
    res = api.submit_self_evaluation(PERSON, YEAR, "annual", bad)
    assert res["success"] is False
    assert "between 1 and 5" in res["error"]


def test_supervisor_rating_out_of_range_rejected(api, isolated_perf):
    api.submit_self_evaluation(PERSON, YEAR, "mid_year", SAMPLE_RATINGS)
    res = api.approve_evaluation(PERSON, YEAR, "mid_year",
                                 [{"supervisor_rating": 0}])
    assert res["success"] is False
    assert "between 1 and 5" in res["error"]


def test_ratings_not_a_list_rejected(api, isolated_perf):
    res = api.submit_self_evaluation(PERSON, YEAR, "annual", "not a list")
    assert res["success"] is False
    assert "list" in res["error"]


# ── Submit (employee) ───────────────────────────────────────────────────────

def test_submit_self_evaluation_sets_state(api, isolated_perf):
    res = api.submit_self_evaluation(PERSON, YEAR, "mid_year",
                                     SAMPLE_RATINGS, "Strong half.")
    assert res["success"] is True
    assert res["status"] == "self_submitted"
    node = api.get_evaluation(PERSON, YEAR, "mid_year")
    assert node["status"] == "self_submitted"
    assert node["self_overall_comments"] == "Strong half."
    assert len(node["ratings"]) == 2
    assert node["ratings"][0]["self_rating"] == 4
    assert "self_submitted_at" in node


def test_submit_replaces_prior_supervisor_decision(api, isolated_perf):
    """Re-submitting after a supervisor reset should clear stale supervisor data."""
    api.submit_self_evaluation(PERSON, YEAR, "annual", SAMPLE_RATINGS)
    api.approve_evaluation(PERSON, YEAR, "annual",
                           [{"supervisor_rating": 4}, {"supervisor_rating": 3}],
                           supervisor_name="Erika")
    api.reset_evaluation(PERSON, YEAR, "annual")
    api.submit_self_evaluation(PERSON, YEAR, "annual",
                               [{"goal_idx": 0, "self_rating": 5}])
    node = api.get_evaluation(PERSON, YEAR, "annual")
    assert node["status"] == "self_submitted"
    assert "supervisor_completed_at" not in node
    assert "supervisor_name" not in node


# ── Approve (supervisor) ────────────────────────────────────────────────────

def test_approve_requires_self_submitted_state(api, isolated_perf):
    res = api.approve_evaluation(PERSON, YEAR, "annual",
                                 [{"supervisor_rating": 4}],
                                 supervisor_name="Sup")
    assert res["success"] is False
    assert "self_submitted" in res["error"]


def test_approve_overlays_supervisor_ratings(api, isolated_perf):
    api.submit_self_evaluation(PERSON, YEAR, "annual", SAMPLE_RATINGS, "x")
    res = api.approve_evaluation(PERSON, YEAR, "annual",
                                 [{"supervisor_rating": 5, "supervisor_comments": "Above expectations"},
                                  {"supervisor_rating": 4, "supervisor_comments": ""}],
                                 overall_comments="Solid year.",
                                 supervisor_name="Erika Llorente")
    assert res["success"] is True
    assert res["status"] == "completed"
    node = api.get_evaluation(PERSON, YEAR, "annual")
    assert node["status"] == "completed"
    assert node["supervisor_name"] == "Erika Llorente"
    assert node["supervisor_overall_comments"] == "Solid year."
    # Self-ratings preserved AND supervisor ratings layered on
    assert node["ratings"][0]["self_rating"] == 4
    assert node["ratings"][0]["supervisor_rating"] == 5
    assert node["ratings"][0]["supervisor_comments"] == "Above expectations"
    assert node["ratings"][1]["supervisor_rating"] == 4


def test_approve_with_extra_ratings_extends_list(api, isolated_perf):
    api.submit_self_evaluation(PERSON, YEAR, "mid_year", SAMPLE_RATINGS)
    # Pass 3 supervisor entries while self had 2 — the function should extend
    api.approve_evaluation(PERSON, YEAR, "mid_year",
                           [{"supervisor_rating": 3}, {"supervisor_rating": 4}, {"supervisor_rating": 5}])
    node = api.get_evaluation(PERSON, YEAR, "mid_year")
    assert len(node["ratings"]) == 3


# ── Reset ───────────────────────────────────────────────────────────────────

def test_reset_evaluation_returns_to_draft(api, isolated_perf):
    api.submit_self_evaluation(PERSON, YEAR, "mid_year", SAMPLE_RATINGS)
    res = api.reset_evaluation(PERSON, YEAR, "mid_year")
    assert res["success"] is True
    assert res["status"] == "draft"
    assert api.get_evaluation(PERSON, YEAR, "mid_year")["status"] == "draft"


# ── Independence between (person, year, period) ─────────────────────────────

def test_periods_are_independent(api, isolated_perf):
    api.submit_self_evaluation(PERSON, YEAR, "mid_year", SAMPLE_RATINGS, "mid")
    api.submit_self_evaluation(PERSON, YEAR, "annual",   SAMPLE_RATINGS, "annual")
    midyr = api.get_evaluation(PERSON, YEAR, "mid_year")
    annual = api.get_evaluation(PERSON, YEAR, "annual")
    assert midyr["self_overall_comments"] == "mid"
    assert annual["self_overall_comments"] == "annual"
    api.approve_evaluation(PERSON, YEAR, "mid_year",
                           [{"supervisor_rating": 4}, {"supervisor_rating": 4}],
                           supervisor_name="S")
    assert api.get_evaluation(PERSON, YEAR, "mid_year")["status"] == "completed"
    assert api.get_evaluation(PERSON, YEAR, "annual")["status"] == "self_submitted"


def test_people_are_independent(api, isolated_perf):
    api.submit_self_evaluation("Alex",  YEAR, "annual", SAMPLE_RATINGS)
    api.submit_self_evaluation("Erika", YEAR, "annual", SAMPLE_RATINGS)
    api.approve_evaluation("Alex", YEAR, "annual",
                           [{"supervisor_rating": 5}, {"supervisor_rating": 5}],
                           supervisor_name="Boss")
    assert api.get_evaluation("Alex",  YEAR, "annual")["status"] == "completed"
    assert api.get_evaluation("Erika", YEAR, "annual")["status"] == "self_submitted"


# ── Get evaluation ──────────────────────────────────────────────────────────

def test_get_evaluation_returns_draft_for_unknown(api, isolated_perf):
    node = api.get_evaluation("Nobody", YEAR, "annual")
    assert node["status"] == "draft"
    assert node["ratings"] == []


def test_get_evaluation_invalid_period(api, isolated_perf):
    res = api.get_evaluation(PERSON, YEAR, "weekly")
    assert res["success"] is False
