/**
 * auditLog.js — Admin-only audit log viewer.
 *
 * Surfaces the audit_log table with filters (date range, user email,
 * operation, table name) and CSV export. Loads in pages of 500 rows
 * ordered newest-first.
 */
const AuditLogPage = (() => {
  let _rows = [];
  let _total = 0;
  let _offset = 0;
  const PAGE_SIZE = 500;

  let _facets = { operations: [], tables: [] };
  let _filters = {
    start_date: '',
    end_date:   '',
    user_email: '',
    operation:  '',
    table_name: '',
  };

  async function load() {
    try {
      _facets = await API.getAuditLogFacets() || { operations: [], tables: [] };
    } catch { _facets = { operations: [], tables: [] }; }

    _offset = 0;
    await _fetchRows();
    _render();
  }

  async function _fetchRows() {
    try {
      const res = await API.getAuditLog({
        ..._filters,
        limit:  PAGE_SIZE,
        offset: _offset,
      });
      _rows  = (res && res.rows)  || [];
      _total = (res && res.total) || 0;
    } catch (e) {
      _rows = []; _total = 0;
      App.showError && App.showError('Failed to load audit log: ' + e.message);
    }
  }

  function _esc(s) {
    if (s == null) return '';
    return String(s).replace(/[&<>"']/g, c => ({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;',
    }[c]));
  }

  function _render() {
    const container = document.getElementById('auditLogContent');
    if (!container) return;

    const operationOptions = ['<option value="">All operations</option>']
      .concat((_facets.operations || []).map(op =>
        `<option value="${_esc(op)}" ${op === _filters.operation ? 'selected' : ''}>${_esc(op)}</option>`
      )).join('');

    const tableOptions = ['<option value="">All tables</option>']
      .concat((_facets.tables || []).map(t =>
        `<option value="${_esc(t)}" ${t === _filters.table_name ? 'selected' : ''}>${_esc(t)}</option>`
      )).join('');

    const shown = _rows.length;
    const pageStart = _total === 0 ? 0 : _offset + 1;
    const pageEnd   = _offset + shown;

    const rowsHtml = _rows.length === 0
      ? `<tr><td colspan="5" style="padding:24px;text-align:center;color:#9CA3AF;font-style:italic">No audit log entries match these filters.</td></tr>`
      : _rows.map(r => `
          <tr>
            <td style="padding:8px 10px;border-bottom:1px solid #F3F4F6;font-size:11px;color:#6B7280;white-space:nowrap">${_esc(r.ts)}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #F3F4F6;font-size:11px;font-weight:600;color:#1F3864;white-space:nowrap">${_esc(r.operation)}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #F3F4F6;font-size:11px;color:#1F2937;white-space:nowrap">${_esc(r.table_name)}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #F3F4F6;font-size:11px;color:#374151">${_esc(r.record_id)}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #F3F4F6;font-size:11px;color:#4B5563">${_esc(r.detail)}</td>
          </tr>
        `).join('');

    container.innerHTML = `
      <!-- Filters -->
      <div style="background:#fff;border-radius:10px;padding:16px 20px;margin-bottom:16px;box-shadow:0 1px 3px rgba(0,0,0,0.06)">
        <div style="display:grid;grid-template-columns:repeat(5, 1fr) auto;gap:12px;align-items:end">
          <div>
            <label style="display:block;font-size:10px;font-weight:600;color:#6B7280;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">From</label>
            <input id="alStart" type="date" value="${_esc(_filters.start_date)}" style="width:100%;padding:7px 10px;border:1px solid #D1D5DB;border-radius:6px;font-size:12px;font-family:inherit">
          </div>
          <div>
            <label style="display:block;font-size:10px;font-weight:600;color:#6B7280;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">To</label>
            <input id="alEnd" type="date" value="${_esc(_filters.end_date)}" style="width:100%;padding:7px 10px;border:1px solid #D1D5DB;border-radius:6px;font-size:12px;font-family:inherit">
          </div>
          <div>
            <label style="display:block;font-size:10px;font-weight:600;color:#6B7280;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">User (email)</label>
            <input id="alUser" type="text" placeholder="name@tms-lp.com" value="${_esc(_filters.user_email)}" style="width:100%;padding:7px 10px;border:1px solid #D1D5DB;border-radius:6px;font-size:12px;font-family:inherit">
          </div>
          <div>
            <label style="display:block;font-size:10px;font-weight:600;color:#6B7280;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">Operation</label>
            <select id="alOp" style="width:100%;padding:7px 10px;border:1px solid #D1D5DB;border-radius:6px;font-size:12px;font-family:inherit;background:#fff">${operationOptions}</select>
          </div>
          <div>
            <label style="display:block;font-size:10px;font-weight:600;color:#6B7280;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">Table / method</label>
            <select id="alTable" style="width:100%;padding:7px 10px;border:1px solid #D1D5DB;border-radius:6px;font-size:12px;font-family:inherit;background:#fff">${tableOptions}</select>
          </div>
          <div style="display:flex;gap:8px">
            <button onclick="window.AuditLogPage.applyFilters()" style="padding:8px 14px;border-radius:6px;border:none;background:#2E75B6;color:#fff;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit">Apply</button>
            <button onclick="window.AuditLogPage.resetFilters()" style="padding:8px 14px;border-radius:6px;border:1px solid #D1D5DB;background:#fff;color:#6B7280;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">Reset</button>
          </div>
        </div>
      </div>

      <!-- Toolbar -->
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <div style="font-size:12px;color:#6B7280">
          Showing <strong style="color:#1F2937">${pageStart.toLocaleString()}-${pageEnd.toLocaleString()}</strong>
          of <strong style="color:#1F2937">${_total.toLocaleString()}</strong> entries
        </div>
        <div style="display:flex;gap:8px">
          <button onclick="window.AuditLogPage.prevPage()" ${_offset === 0 ? 'disabled' : ''} style="padding:7px 12px;border-radius:6px;border:1px solid #D1D5DB;background:#fff;color:${_offset === 0 ? '#D1D5DB' : '#374151'};font-size:11px;font-weight:600;cursor:${_offset === 0 ? 'not-allowed' : 'pointer'};font-family:inherit">◀ Prev</button>
          <button onclick="window.AuditLogPage.nextPage()" ${pageEnd >= _total ? 'disabled' : ''} style="padding:7px 12px;border-radius:6px;border:1px solid #D1D5DB;background:#fff;color:${pageEnd >= _total ? '#D1D5DB' : '#374151'};font-size:11px;font-weight:600;cursor:${pageEnd >= _total ? 'not-allowed' : 'pointer'};font-family:inherit">Next ▶</button>
          <button onclick="window.AuditLogPage.exportCsv()" style="padding:7px 14px;border-radius:6px;border:none;background:#059669;color:#fff;font-size:11px;font-weight:700;cursor:pointer;font-family:inherit">⬇ Export CSV</button>
        </div>
      </div>

      <!-- Table -->
      <div style="background:#fff;border-radius:10px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.06)">
        <table style="width:100%;border-collapse:collapse;font-family:inherit">
          <thead>
            <tr style="background:#F9FAFB">
              <th style="padding:10px;text-align:left;font-size:10px;color:#6B7280;text-transform:uppercase;letter-spacing:0.5px;border-bottom:1px solid #E5E7EB">Timestamp (UTC)</th>
              <th style="padding:10px;text-align:left;font-size:10px;color:#6B7280;text-transform:uppercase;letter-spacing:0.5px;border-bottom:1px solid #E5E7EB">Operation</th>
              <th style="padding:10px;text-align:left;font-size:10px;color:#6B7280;text-transform:uppercase;letter-spacing:0.5px;border-bottom:1px solid #E5E7EB">Table / Method</th>
              <th style="padding:10px;text-align:left;font-size:10px;color:#6B7280;text-transform:uppercase;letter-spacing:0.5px;border-bottom:1px solid #E5E7EB">Record / User</th>
              <th style="padding:10px;text-align:left;font-size:10px;color:#6B7280;text-transform:uppercase;letter-spacing:0.5px;border-bottom:1px solid #E5E7EB">Detail</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
  }

  async function applyFilters() {
    _filters.start_date = document.getElementById('alStart').value;
    _filters.end_date   = document.getElementById('alEnd').value;
    _filters.user_email = document.getElementById('alUser').value.trim();
    _filters.operation  = document.getElementById('alOp').value;
    _filters.table_name = document.getElementById('alTable').value;
    _offset = 0;
    App.showSpinner && App.showSpinner();
    try { await _fetchRows(); _render(); }
    finally { App.hideSpinner && App.hideSpinner(); }
  }

  async function resetFilters() {
    _filters = {
      start_date: '', end_date: '', user_email: '',
      operation: '', table_name: '',
    };
    _offset = 0;
    App.showSpinner && App.showSpinner();
    try { await _fetchRows(); _render(); }
    finally { App.hideSpinner && App.hideSpinner(); }
  }

  async function nextPage() {
    if (_offset + PAGE_SIZE >= _total) return;
    _offset += PAGE_SIZE;
    App.showSpinner && App.showSpinner();
    try { await _fetchRows(); _render(); }
    finally { App.hideSpinner && App.hideSpinner(); }
  }

  async function prevPage() {
    if (_offset === 0) return;
    _offset = Math.max(0, _offset - PAGE_SIZE);
    App.showSpinner && App.showSpinner();
    try { await _fetchRows(); _render(); }
    finally { App.hideSpinner && App.hideSpinner(); }
  }

  async function exportCsv() {
    App.showSpinner && App.showSpinner();
    try {
      const res = await API.exportAuditLogCsv(_filters);
      if (!res || !res.csv) {
        App.showError && App.showError('Export failed');
        return;
      }
      const blob = new Blob([res.csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const ts = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
      const a = document.createElement('a');
      a.href = url;
      a.download = `audit_log_${ts}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      App.showToast && App.showToast(`Exported ${res.row_count.toLocaleString()} rows`);
    } catch (e) {
      App.showError && App.showError('Export failed: ' + e.message);
    } finally {
      App.hideSpinner && App.hideSpinner();
    }
  }

  return {
    load,
    applyFilters,
    resetFilters,
    nextPage,
    prevPage,
    exportCsv,
  };
})();
window.AuditLogPage = AuditLogPage;
