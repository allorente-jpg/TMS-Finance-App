"""Tests for utils/alerts.py"""
import pytest

from utils.alerts import detect_variances, Alert


def make_pnl(**overrides):
    base = {
        "revenue": 10_000.0,
        "other_income": 0.0,
        "cogs_transportation": 3_000.0,
        "cogs_warehouse": 1_000.0,
        "total_cogs": 4_000.0,
        "gross_profit": 6_000.0,
        "gross_margin_pct": 60.0,
        "opex": 2_000.0,
        "net_ordinary_income": 4_000.0,
        "ebitda": 4_200.0,
        "ebitda_margin_pct": 42.0,
        "depreciation": 200.0,
        "net_income": 3_800.0,
        "net_income_margin_pct": 38.0,
        "cogs_pct": 40.0,
    }
    base.update(overrides)
    return base


DEFAULT_THRESHOLDS = {"revenue_pct": 5.0, "cost_pct_of_sales": 3.0, "overrides": {}}


class TestDetectVariances:
    def test_no_alerts_when_no_change(self):
        pnl = make_pnl()
        alerts = detect_variances(pnl, pnl, DEFAULT_THRESHOLDS)
        # Only favorable/green alerts allowed for zero change or within range
        non_green = [a for a in alerts if a.severity != "green"]
        assert non_green == []

    def test_red_alert_on_large_revenue_drop(self):
        prior = make_pnl(revenue=10_000.0)
        current = make_pnl(revenue=7_000.0)  # -30% drop
        alerts = detect_variances(current, prior, DEFAULT_THRESHOLDS)
        revenue_alerts = [a for a in alerts if a.metric == "revenue"]
        assert len(revenue_alerts) == 1
        assert revenue_alerts[0].severity == "red"
        assert not revenue_alerts[0].is_favorable

    def test_green_alert_on_revenue_increase(self):
        prior = make_pnl(revenue=10_000.0)
        current = make_pnl(revenue=11_500.0)  # +15% increase
        alerts = detect_variances(current, prior, DEFAULT_THRESHOLDS)
        revenue_alerts = [a for a in alerts if a.metric == "revenue"]
        assert len(revenue_alerts) == 1
        assert revenue_alerts[0].severity == "green"
        assert revenue_alerts[0].is_favorable

    def test_yellow_alert_in_warning_zone(self):
        prior = make_pnl(revenue=10_000.0)
        current = make_pnl(revenue=9_650.0)  # -3.5%: above 50% of 5% threshold
        alerts = detect_variances(current, prior, DEFAULT_THRESHOLDS)
        revenue_alerts = [a for a in alerts if a.metric == "revenue"]
        assert len(revenue_alerts) == 1
        assert revenue_alerts[0].severity == "yellow"

    def test_cost_decrease_is_favorable(self):
        prior = make_pnl(opex=2_000.0)
        current = make_pnl(opex=1_000.0)  # -50% — good!
        alerts = detect_variances(current, prior, DEFAULT_THRESHOLDS)
        opex_alerts = [a for a in alerts if a.metric == "opex"]
        assert len(opex_alerts) == 1
        assert opex_alerts[0].is_favorable
        assert opex_alerts[0].severity == "green"

    def test_cost_increase_is_unfavorable(self):
        prior = make_pnl(total_cogs=4_000.0)
        current = make_pnl(total_cogs=5_000.0)  # +25%
        alerts = detect_variances(current, prior, DEFAULT_THRESHOLDS)
        cogs_alerts = [a for a in alerts if a.metric == "total_cogs"]
        assert len(cogs_alerts) == 1
        assert not cogs_alerts[0].is_favorable
        assert cogs_alerts[0].severity == "red"

    def test_sorted_red_before_yellow_before_green(self):
        prior = make_pnl(revenue=10_000.0, opex=2_000.0, total_cogs=4_000.0)
        current = make_pnl(revenue=6_000.0, opex=1_500.0, total_cogs=5_500.0)
        alerts = detect_variances(current, prior, DEFAULT_THRESHOLDS)
        severities = [a.severity for a in alerts]
        # All reds should come before yellows, which come before greens
        red_indices = [i for i, s in enumerate(severities) if s == "red"]
        yellow_indices = [i for i, s in enumerate(severities) if s == "yellow"]
        green_indices = [i for i, s in enumerate(severities) if s == "green"]
        if red_indices and yellow_indices:
            assert max(red_indices) < min(yellow_indices)
        if yellow_indices and green_indices:
            assert max(yellow_indices) < min(green_indices)

    def test_no_alert_when_prior_is_zero(self):
        prior = make_pnl(other_income=0.0)
        current = make_pnl(other_income=500.0)
        alerts = detect_variances(current, prior, DEFAULT_THRESHOLDS)
        other_alerts = [a for a in alerts if a.metric == "other_income"]
        assert other_alerts == []

    def test_threshold_override_applied(self):
        thresholds = {"revenue_pct": 5.0, "cost_pct_of_sales": 3.0, "overrides": {"opex": 50.0}}
        prior = make_pnl(opex=2_000.0)
        current = make_pnl(opex=2_200.0)  # +10% — would normally be red at 3%, but override = 50%
        alerts = detect_variances(current, prior, thresholds)
        opex_alerts = [a for a in alerts if a.metric == "opex"]
        # 10% change < 50% threshold → no alert (below even 50% of threshold)
        assert opex_alerts == []

    def test_alert_fields_complete(self):
        prior = make_pnl(revenue=10_000.0)
        current = make_pnl(revenue=7_000.0)
        alerts = detect_variances(current, prior, DEFAULT_THRESHOLDS)
        a = alerts[0]
        assert isinstance(a.metric, str)
        assert isinstance(a.display_label, str)
        assert isinstance(a.prior, float)
        assert isinstance(a.current, float)
        assert isinstance(a.abs_change, float)
        assert isinstance(a.pct_change, float)
        assert isinstance(a.is_favorable, bool)
        assert a.severity in ("red", "yellow", "green")

    def test_to_dict_serializable(self):
        prior = make_pnl(revenue=10_000.0)
        current = make_pnl(revenue=7_000.0)
        alerts = detect_variances(current, prior, DEFAULT_THRESHOLDS)
        d = alerts[0].to_dict()
        import json
        json.dumps(d)  # must not raise
