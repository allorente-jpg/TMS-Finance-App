-- Default seed data for kv_store key: thresholds
-- Auto-generated from default_thresholds.json
-- Used by config_manager.init_config() to seed defaults.
-- Content: 3 entries

INSERT OR IGNORE INTO kv_store (key, value)
VALUES ('thresholds', '{"revenue_pct": 5.0, "cost_pct_of_sales": 3.0, "overrides": {}}');
