# TMS Finance Dashboard — Development Guidelines

## Unit Testing Requirement

**All new sections and features MUST have unit tests that pass before deployment.**

### Rules
1. Every new backend API method in `api/data_api.py` must have a corresponding test in `tests/`
2. Every new utility function in `utils/` must have a corresponding test
3. Tests must pass (`pytest tests/` exits 0) before any code is considered ready
4. Test files follow the naming convention `tests/test_<module_name>.py`
5. Use `pytest` with `pytest-mock` for mocking external dependencies

### Running Tests
```bash
cd tms-finance-dashboard
python3 -m pytest tests/ -v
```

### Test Structure
- `tests/conftest.py` — shared fixtures
- `tests/test_data_loader.py` — CSV parsing tests
- `tests/test_aggregator.py` — P&L calculation tests
- `tests/test_alerts.py` — variance detection tests
- `tests/test_config_manager.py` — configuration I/O tests

### What to Test
- **Data parsing**: CSV/PDF/Excel parsing produces expected output structure
- **Calculations**: P&L aggregation, revenue shares, currency conversion
- **API methods**: Return correct structure, handle missing data gracefully
- **Edge cases**: Empty data, missing files, invalid input, zero division

## Error Logging
- Frontend runtime errors are captured by `window.onerror` and `unhandledrejection`
- Errors are sent to `API.logError()` and stored in SQLite `kv_store` (key: `setting:error_log`)
- Last 200 errors are retained
- Viewable in Settings → Runtime Error Log section
- Backend errors are logged to `~/.tms-finance/logs/app.log` (rotating, 5MB x 5 files)
