"""
Alerts engine: detects variance breaches and assigns severity.

Severity rules:
  red    — |pct_change| > threshold  (unfavorable direction)
  yellow — |pct_change| > threshold * 0.5  (warning zone)
  green  — favorable movement (revenue up / cost down), even if large
"""
from __future__ import annotations

from dataclasses import dataclass, asdict

# Revenue items: favorable = INCREASE; cost items: favorable = DECREASE
_REVENUE_METRICS = {
    "revenue", "gross_profit", "net_ordinary_income", "ebitda", "net_income", "other_income"
}
_COST_METRICS = {
    "cogs_transportation", "cogs_warehouse", "total_cogs", "opex", "depreciation"
}
_PCT_METRICS = {
    "gross_margin_pct", "ebitda_margin_pct", "net_income_margin_pct", "cogs_pct"
}


@dataclass
class Alert:
    metric: str
    display_label: str
    prior: float
    current: float
    abs_change: float
    pct_change: float
    is_favorable: bool
    severity: str  # 'red' | 'yellow' | 'green'

    def to_dict(self) -> dict:
        return asdict(self)


def _is_favorable(metric: str, pct_change: float) -> bool:
    if metric in _REVENUE_METRICS or metric in _PCT_METRICS:
        return pct_change >= 0
    # Cost metrics: decrease is favorable
    return pct_change <= 0


_METRIC_LABELS = {
    "revenue": "Total Revenue",
    "gross_profit": "Gross Profit",
    "gross_margin_pct": "Gross Margin %",
    "net_ordinary_income": "Net Ordinary Income",
    "ebitda": "EBITDA",
    "ebitda_margin_pct": "EBITDA Margin %",
    "net_income": "Net Income",
    "net_income_margin_pct": "Net Income Margin %",
    "cogs_transportation": "COGS – Transportation",
    "cogs_warehouse": "COGS – Warehouse",
    "total_cogs": "Total COGS",
    "cogs_pct": "COGS % of Revenue",
    "opex": "Total OPEX",
    "other_income": "Other Income",
    "depreciation": "Depreciation",
}


def detect_variances(
    pnl_current: dict,
    pnl_prior: dict,
    thresholds: dict,
    *,
    account_variances: list[dict] | None = None,
) -> list[Alert]:
    """
    Compare current vs prior P&L dicts and return a list of Alerts.

    Args:
        pnl_current: output of aggregator.calc_pnl() for current year
        pnl_prior:   output of aggregator.calc_pnl() for prior year
        thresholds:  {revenue_pct, cost_pct_of_sales, overrides: {metric: pct}}
        account_variances: optional list of {display_label, category, current, prior}
                           for account-level alerts
    """
    rev_threshold = float(thresholds.get("revenue_pct", 5.0))
    cost_threshold = float(thresholds.get("cost_pct_of_sales", 3.0))
    overrides = thresholds.get("overrides", {})

    alerts: list[Alert] = []

    # ── P&L summary metrics ─────────────────────────────────────────────────
    check_metrics = list(_REVENUE_METRICS | _COST_METRICS | _PCT_METRICS)
    for metric in check_metrics:
        curr = pnl_current.get(metric, 0.0)
        prior = pnl_prior.get(metric, 0.0)
        if prior == 0:
            continue

        abs_change = curr - prior
        pct_change = abs_change / abs(prior) * 100

        # Determine threshold for this metric
        if metric in overrides:
            threshold = float(overrides[metric])
        elif metric in _REVENUE_METRICS or metric in _PCT_METRICS:
            threshold = rev_threshold
        else:
            threshold = cost_threshold

        if abs(pct_change) < threshold * 0.5:
            continue  # within normal range, no alert

        favorable = _is_favorable(metric, pct_change)
        abs_pct = abs(pct_change)

        if favorable:
            severity = "green"
        elif abs_pct >= threshold:
            severity = "red"
        else:
            severity = "yellow"

        alerts.append(Alert(
            metric=metric,
            display_label=_METRIC_LABELS.get(metric, metric),
            prior=prior,
            current=curr,
            abs_change=abs_change,
            pct_change=pct_change,
            is_favorable=favorable,
            severity=severity,
        ))

    # ── Account-level variances (optional) ──────────────────────────────────
    if account_variances:
        for item in account_variances:
            prior = item.get("prior", 0.0)
            curr = item.get("current", 0.0)
            if prior == 0:
                continue
            abs_change = curr - prior
            pct_change = abs_change / abs(prior) * 100
            label = item.get("display_label", "")
            category = item.get("category", "")

            threshold = cost_threshold if "COGS" in category or category == "OPEX" else rev_threshold
            if abs(pct_change) < threshold * 0.5:
                continue

            is_cost = "COGS" in category or category == "OPEX"
            favorable = pct_change <= 0 if is_cost else pct_change >= 0

            if favorable:
                severity = "green"
            elif abs(pct_change) >= threshold:
                severity = "red"
            else:
                severity = "yellow"

            alerts.append(Alert(
                metric=f"account_{label}",
                display_label=label,
                prior=prior,
                current=curr,
                abs_change=abs_change,
                pct_change=pct_change,
                is_favorable=favorable,
                severity=severity,
            ))

    # Sort: red first, then yellow, then green; within each group by |pct_change| desc
    order = {"red": 0, "yellow": 1, "green": 2}
    alerts.sort(key=lambda a: (order[a.severity], -abs(a.pct_change)))
    return alerts
