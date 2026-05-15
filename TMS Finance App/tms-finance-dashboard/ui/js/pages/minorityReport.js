/**
 * minorityReport.js — Minority Report by Tiers
 * Displays Tier 1 (DELL sales / minority supplier ratio) and
 * Tier 2 (minority vendor spend) by quarter.
 * Supports inline editing of existing data and new quarter entry.
 */
const MinorityReportPage = (() => {
  let _data = null;
  let _editMode = false;
  let _newQtrMode = false;
  const fmt = Charts.fmt;

  async function load() {
    const container = document.getElementById('minorityReportContent');
    if (!container) return;
    container.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading Minority Report data...</div>';
    window.App.showSpinner();
    try {
      _data = await API.getMinorityReport();
    } catch (_) { _data = null; }
    finally { window.App.hideSpinner(); }
    _editMode = false;
    _newQtrMode = false;
    _render();
  }

  /* ── Format helpers ───────────────────────────────────────────────── */

  function _fmtQtr(key) {
    const [y, q] = key.split('_');
    return q + ' ' + y;
  }

  function _pct(v) {
    if (v == null || isNaN(v)) return '-';
    return (v * 100).toFixed(1) + '%';
  }

  function _inputStyle() {
    return 'width:100%;padding:3px 6px;border:1px solid #93C5FD;border-radius:4px;font-size:11px;text-align:right;background:#EFF6FF;box-sizing:border-box;';
  }

  /* ── Render ───────────────────────────────────────────────────────── */

  function _render() {
    const container = document.getElementById('minorityReportContent');
    if (!container) return;

    if (!_data || _data.error || !_data.quarter_keys || _data.quarter_keys.length === 0) {
      container.innerHTML = `<div class="empty-state"><div class="empty-state-icon">🏢</div>
        <div class="empty-state-title">No Minority Report Data</div>
        <div class="empty-state-desc">Run populate_minority_report.py to load data from the spreadsheet, or add data manually.</div>
        <button class="btn btn-primary" onclick="MinorityReportPage.showNewQuarter()" style="margin-top:16px">+ Add New Quarter</button></div>`;
      return;
    }

    const keys = _data.quarter_keys;
    const displayKeys = keys.slice(-12);

    let html = '';

    // ── Toolbar ──
    html += `<div style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap;align-items:center">`;
    if (_editMode) {
      html += `<button class="btn btn-primary" onclick="MinorityReportPage.saveEdits()" style="background:#059669">Save Changes</button>`;
      html += `<button class="btn btn-secondary" onclick="MinorityReportPage.cancelEdit()">Cancel</button>`;
      html += `<span style="font-size:12px;color:#2563EB;font-weight:600;margin-left:8px">Editing — click any value to adjust</span>`;
    } else {
      html += `<button class="btn btn-primary" onclick="MinorityReportPage.showNewQuarter()">+ New Quarter</button>`;
      html += `<button class="btn btn-secondary" onclick="MinorityReportPage.toggleEdit()" style="border-color:#2563EB;color:#2563EB">Edit Data</button>`;
      html += `<button class="btn btn-secondary" onclick="MinorityReportPage.exportCSV()">Export CSV</button>`;
    }
    html += `</div>`;

    // ── Tier 1 Table ──
    html += _renderTier1(displayKeys);

    // ── Tier 2 Table ──
    html += _renderTier2(displayKeys);

    // ── New Quarter Form ──
    if (_newQtrMode) {
      html += _renderNewQuarterForm();
    }

    container.innerHTML = html;
  }

  /* ── Tier 1 ───────────────────────────────────────────────────────── */

  function _renderTier1(keys) {
    const tier1 = _data.tier1 || {};
    const totalSales = tier1['TOTAL SALES TMS'] || {};
    const dellSales = tier1['Tier 1 - TMS Invoice/Sales to DELL'] || {};
    const supplierNum = tier1['TMS Minority Supplier Number'] || {};

    const thStyle = 'text-align:right;min-width:110px;background:#1B3A5C;color:#fff;font-size:11px;font-weight:600;padding:8px 6px';
    const stickyTd = 'padding:8px 10px;font-size:12px;position:sticky;left:0;z-index:1;';

    let html = `<div class="table-card" style="margin-bottom:24px">
      <div class="table-header"><div class="table-header-title">Tier 1 — TMS Sales to DELL (Minority Supplier)</div></div>
      <div class="table-wrap" style="overflow-x:auto"><table id="tblMinorityTier1">
      <thead><tr>
        <th style="text-align:left;min-width:260px;background:#1B3A5C;color:#fff;font-size:12px;font-weight:700;padding:8px 10px;position:sticky;left:0;z-index:2">Description</th>`;
    keys.forEach(k => { html += `<th style="${thStyle}">${_fmtQtr(k)}</th>`; });
    html += `</tr></thead><tbody>`;

    // Row builder
    const tier1Rows = [
      { label: 'Total Sales TMS', vendor: 'TOTAL SALES TMS', data: totalSales, bold: true, isPct: false },
      { label: 'TMS Invoice/Sales to DELL', vendor: 'Tier 1 - TMS Invoice/Sales to DELL', data: dellSales, bold: false, isPct: false },
      { label: 'Minority Supplier %', vendor: 'TMS Minority Supplier Number', data: supplierNum, bold: true, isPct: true,
        rowStyle: 'border-top:2px solid #374151;background:#F0F4F8', labelColor: '#1B3A5C', bgOverride: '#F0F4F8' },
    ];

    tier1Rows.forEach(row => {
      const bg = row.bgOverride || '#fff';
      const fw = row.bold ? 'font-weight:700;' : '';
      const lc = row.labelColor ? `color:${row.labelColor};` : 'color:#1E293B;';
      html += `<tr${row.rowStyle ? ` style="${row.rowStyle}"` : ''}>`;
      html += `<td style="${stickyTd}${fw}${lc}background:${bg}">${row.label}</td>`;
      keys.forEach(k => {
        const v = row.data[k];
        if (_editMode) {
          const val = v != null ? v : '';
          const step = row.isPct ? '0.01' : '0.01';
          const placeholder = row.isPct ? '0.00' : '0.00';
          html += `<td style="padding:4px 4px"><input type="number" step="${step}" class="ed-tier1"
            data-vendor="${row.vendor}" data-key="${k}" value="${val}" placeholder="${placeholder}"
            style="${_inputStyle()}${fw}"></td>`;
        } else {
          const display = row.isPct ? _pct(v) : fmt(v || 0);
          const vc = row.labelColor ? `color:${row.labelColor};` : '';
          html += `<td style="text-align:right;padding:8px 6px;font-size:12px;${fw}${vc}">${display}</td>`;
        }
      });
      html += `</tr>`;
    });

    html += `</tbody></table></div></div>`;
    return html;
  }

  /* ── Tier 2 ───────────────────────────────────────────────────────── */

  function _renderTier2(keys) {
    const vendors = _data.tier2_vendors || {};
    const totals = _data.tier2_total || {};
    const vendorNames = Object.keys(vendors).sort();

    const thStyle = 'text-align:right;min-width:110px;background:#1B3A5C;color:#fff;font-size:11px;font-weight:600;padding:8px 6px';
    const stickyTd = 'padding:8px 10px;font-size:12px;color:#1E293B;position:sticky;left:0;background:#fff;z-index:1';

    let html = `<div class="table-card">
      <div class="table-header"><div class="table-header-title">Tier 2 — Contracted Services from Minority-Owned Companies</div></div>
      <div class="table-wrap" style="overflow-x:auto"><table id="tblMinorityTier2">
      <thead><tr>
        <th style="text-align:left;min-width:260px;background:#1B3A5C;color:#fff;font-size:12px;font-weight:700;padding:8px 10px;position:sticky;left:0;z-index:2">Vendor</th>
        <th style="text-align:center;min-width:50px;background:#1B3A5C;color:#fff;font-size:11px;font-weight:600;padding:8px 4px">Type</th>`;
    keys.forEach(k => { html += `<th style="${thStyle}">${_fmtQtr(k)}</th>`; });
    html += `</tr></thead><tbody>`;

    vendorNames.forEach(name => {
      const v = vendors[name];
      const vtype = v.type || '-';
      const typeBg = vtype === 'MBE' ? '#DBEAFE' : vtype === 'SBE' ? '#FEF3C7' : '#F3F4F6';
      const typeColor = vtype === 'MBE' ? '#1D4ED8' : vtype === 'SBE' ? '#92400E' : '#6B7280';
      const escapedName = name.replace(/"/g, '&quot;');

      html += `<tr>`;
      html += `<td style="${stickyTd}">${name}</td>`;

      if (_editMode) {
        html += `<td style="padding:4px;text-align:center">
          <select class="ed-vtype" data-vendor="${escapedName}" style="padding:2px 4px;border:1px solid #93C5FD;border-radius:4px;font-size:10px;background:#EFF6FF">
            <option value="SBE" ${vtype==='SBE'?'selected':''}>SBE</option>
            <option value="MBE" ${vtype==='MBE'?'selected':''}>MBE</option>
            <option value="WBE" ${vtype==='WBE'?'selected':''}>WBE</option>
            <option value="VBE" ${vtype==='VBE'?'selected':''}>VBE</option>
          </select></td>`;
      } else {
        html += `<td style="text-align:center;padding:4px"><span style="background:${typeBg};color:${typeColor};padding:2px 8px;border-radius:10px;font-size:10px;font-weight:700">${vtype}</span></td>`;
      }

      keys.forEach(k => {
        const val = v.data[k] || 0;
        if (_editMode) {
          html += `<td style="padding:4px 4px"><input type="number" step="0.01" class="ed-tier2"
            data-vendor="${escapedName}" data-vtype="${vtype}" data-key="${k}" value="${val || ''}" placeholder="0.00"
            style="${_inputStyle()}"></td>`;
        } else {
          html += `<td style="text-align:right;padding:8px 6px;font-size:12px">${val ? fmt(val) : '-'}</td>`;
        }
      });
      html += `</tr>`;
    });

    // Total row (read-only, auto-computed in edit mode)
    html += `<tr style="border-top:2px solid #374151;background:#F0F4F8">`;
    html += `<td style="padding:8px 10px;font-size:12px;font-weight:700;color:#1B3A5C;position:sticky;left:0;background:#F0F4F8;z-index:1">Total Minority Vendor Spend</td>`;
    html += `<td></td>`;
    keys.forEach(k => {
      const v = totals[k] || 0;
      html += `<td style="text-align:right;padding:8px 6px;font-size:12px;font-weight:700;color:#1B3A5C" class="ed-tier2-total" data-key="${k}">${fmt(v)}</td>`;
    });
    html += `</tr>`;

    html += `</tbody></table></div></div>`;
    return html;
  }

  /* ── Edit mode actions ────────────────────────────────────────────── */

  function toggleEdit() {
    _editMode = true;
    _newQtrMode = false;
    _render();
  }

  function cancelEdit() {
    _editMode = false;
    _render();
  }

  async function saveEdits() {
    window.App.showSpinner();
    try {
      const entries = [];

      // Collect Tier 1 edits
      document.querySelectorAll('.ed-tier1').forEach(input => {
        const vendor = input.dataset.vendor;
        const key = input.dataset.key;
        const [year, quarter] = key.split('_');
        const amount = parseFloat(input.value);
        const original = (_data.tier1[vendor] || {})[key];
        // Save if changed or has a value
        if (!isNaN(amount) && amount !== (original || 0)) {
          entries.push({ tier: 'Tier 1', vendor, vendor_type: null, year: parseInt(year), quarter, amount });
        }
      });

      // Collect Tier 2 edits — also track vendor type changes
      const vtypeChanges = {};
      document.querySelectorAll('.ed-vtype').forEach(sel => {
        const vendor = sel.dataset.vendor;
        vtypeChanges[vendor] = sel.value;
      });

      // Tier 2 totals per quarter for auto-recompute
      const tier2Totals = {};

      document.querySelectorAll('.ed-tier2').forEach(input => {
        const vendor = input.dataset.vendor;
        const key = input.dataset.key;
        const [year, quarter] = key.split('_');
        const amount = parseFloat(input.value);
        const vEntry = _data.tier2_vendors[vendor];
        const original = vEntry ? (vEntry.data[key] || 0) : 0;
        const originalType = vEntry ? vEntry.type : input.dataset.vtype;
        const newType = vtypeChanges[vendor] || originalType;

        // Always include if value or type changed
        const amountVal = isNaN(amount) ? 0 : amount;
        const typeChanged = newType !== originalType;
        const amountChanged = amountVal !== original;

        if (typeChanged || amountChanged) {
          entries.push({ tier: 'Tier 2', vendor, vendor_type: newType, year: parseInt(year), quarter, amount: amountVal });
        }

        // Accumulate totals
        if (!isNaN(amount) && amount !== 0) {
          tier2Totals[key] = (tier2Totals[key] || 0) + amount;
        }
      });

      // Update Tier 2 totals
      for (const [key, total] of Object.entries(tier2Totals)) {
        const [year, quarter] = key.split('_');
        const oldTotal = _data.tier2_total[key] || 0;
        if (Math.abs(total - oldTotal) > 0.005) {
          entries.push({
            tier: 'Tier 2', vendor: 'Total services from minority own companies',
            vendor_type: null, year: parseInt(year), quarter, amount: total,
          });
        }
      }

      if (entries.length === 0) {
        window.App.showToast('No changes detected');
        _editMode = false;
        _render();
        return;
      }

      // Save all changes in bulk by quarter
      const byQtr = {};
      entries.forEach(e => {
        const qKey = `${e.year}_${e.quarter}`;
        if (!byQtr[qKey]) byQtr[qKey] = { year: e.year, quarter: e.quarter, entries: [] };
        byQtr[qKey].entries.push(e);
      });

      let totalSaved = 0;
      for (const data of Object.values(byQtr)) {
        const result = await API.saveMinorityQuarter(data);
        if (!result.success) {
          window.App.showError(result.error || 'Save failed');
          return;
        }
        totalSaved += result.count;
      }

      window.App.showToast(`Saved ${totalSaved} changes`);
      await load();
    } catch (e) {
      window.App.showError('Save failed: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  /* ── New Quarter Form ─────────────────────────────────────────────── */

  function _renderNewQuarterForm() {
    const vendors = _data.tier2_vendors || {};
    const vendorNames = Object.keys(vendors).sort();
    const tier1Labels = ['TOTAL SALES TMS', 'Tier 1 - TMS Invoice/Sales to DELL', 'TMS Minority Supplier Number'];

    const lastKey = _data.quarter_keys[_data.quarter_keys.length - 1] || '2025_4Q';
    const [lastY, lastQ] = lastKey.split('_');
    let nextY = parseInt(lastY);
    let nextQNum = parseInt(lastQ.replace('Q', '')) + 1;
    if (nextQNum > 4) { nextQNum = 1; nextY++; }
    const nextQtr = nextQNum + 'Q';

    let html = `<div class="table-card" style="margin-top:24px;border:2px solid #3B82F6">
      <div class="table-header" style="background:#EFF6FF">
        <div class="table-header-title" style="color:#1D4ED8">Add / Edit Quarter Data</div>
      </div>
      <div style="padding:20px">
        <div style="display:flex;gap:16px;margin-bottom:20px;align-items:end;flex-wrap:wrap">
          <div>
            <label style="display:block;font-size:12px;font-weight:600;color:#374151;margin-bottom:4px">Year</label>
            <input type="number" id="nqYear" value="${nextY}" min="2013" max="2030" style="width:80px;padding:6px 8px;border:1px solid #D1D5DB;border-radius:6px;font-size:13px">
          </div>
          <div>
            <label style="display:block;font-size:12px;font-weight:600;color:#374151;margin-bottom:4px">Quarter</label>
            <select id="nqQuarter" style="padding:6px 8px;border:1px solid #D1D5DB;border-radius:6px;font-size:13px">
              <option value="1Q" ${nextQtr==='1Q'?'selected':''}>1Q</option>
              <option value="2Q" ${nextQtr==='2Q'?'selected':''}>2Q</option>
              <option value="3Q" ${nextQtr==='3Q'?'selected':''}>3Q</option>
              <option value="4Q" ${nextQtr==='4Q'?'selected':''}>4Q</option>
            </select>
          </div>
          <button class="btn btn-secondary" onclick="MinorityReportPage.addVendorRow()" style="font-size:12px">+ Add Vendor</button>
        </div>

        <h4 style="font-size:13px;font-weight:700;color:#1B3A5C;margin:0 0 10px">Tier 1</h4>
        <table style="width:100%;margin-bottom:20px">
          <thead><tr>
            <th style="text-align:left;font-size:11px;padding:6px;background:#F3F4F6">Description</th>
            <th style="text-align:right;font-size:11px;padding:6px;background:#F3F4F6;width:180px">Amount</th>
          </tr></thead>
          <tbody>`;

    tier1Labels.forEach(label => {
      const placeholder = label === 'TMS Minority Supplier Number' ? '0.00 (ratio)' : '0.00';
      html += `<tr>
        <td style="padding:6px;font-size:12px">${label}</td>
        <td style="padding:6px"><input type="number" step="0.01" class="nq-tier1" data-vendor="${label}" placeholder="${placeholder}" style="width:100%;padding:5px 8px;border:1px solid #D1D5DB;border-radius:4px;font-size:12px;text-align:right"></td>
      </tr>`;
    });

    html += `</tbody></table>

        <h4 style="font-size:13px;font-weight:700;color:#1B3A5C;margin:0 0 10px">Tier 2 — Minority Vendors</h4>
        <table style="width:100%" id="nqTier2Table">
          <thead><tr>
            <th style="text-align:left;font-size:11px;padding:6px;background:#F3F4F6">Vendor Name</th>
            <th style="text-align:center;font-size:11px;padding:6px;background:#F3F4F6;width:80px">Type</th>
            <th style="text-align:right;font-size:11px;padding:6px;background:#F3F4F6;width:180px">Amount</th>
            <th style="width:40px;background:#F3F4F6"></th>
          </tr></thead>
          <tbody id="nqTier2Body">`;

    vendorNames.forEach(name => {
      if (name === 'Total services from minority own companies') return;
      const vtype = vendors[name]?.type || 'SBE';
      html += _vendorRowHtml(name, vtype);
    });

    html += `</tbody></table>

        <div style="display:flex;gap:10px;margin-top:20px;justify-content:flex-end">
          <button class="btn btn-secondary" onclick="MinorityReportPage.cancelNewQuarter()">Cancel</button>
          <button class="btn btn-primary" onclick="MinorityReportPage.saveNewQuarter()">Save Quarter</button>
        </div>
      </div>
    </div>`;
    return html;
  }

  function _vendorRowHtml(name, vtype) {
    const nameAttr = name ? `value="${name.replace(/"/g, '&quot;')}"` : '';
    return `<tr class="nq-vendor-row">
      <td style="padding:4px"><input type="text" class="nq-vname" ${nameAttr} placeholder="Vendor name" style="width:100%;padding:5px 8px;border:1px solid #D1D5DB;border-radius:4px;font-size:12px"></td>
      <td style="padding:4px"><select class="nq-vtype" style="width:100%;padding:5px 4px;border:1px solid #D1D5DB;border-radius:4px;font-size:11px">
        <option value="SBE" ${vtype==='SBE'?'selected':''}>SBE</option>
        <option value="MBE" ${vtype==='MBE'?'selected':''}>MBE</option>
        <option value="WBE" ${vtype==='WBE'?'selected':''}>WBE</option>
        <option value="VBE" ${vtype==='VBE'?'selected':''}>VBE</option>
      </select></td>
      <td style="padding:4px"><input type="number" step="0.01" class="nq-vamount" placeholder="0.00" style="width:100%;padding:5px 8px;border:1px solid #D1D5DB;border-radius:4px;font-size:12px;text-align:right"></td>
      <td style="padding:4px;text-align:center"><button onclick="this.closest('tr').remove()" style="background:none;border:none;color:#EF4444;cursor:pointer;font-size:16px" title="Remove">&times;</button></td>
    </tr>`;
  }

  /* ── Actions ──────────────────────────────────────────────────────── */

  function showNewQuarter() {
    _newQtrMode = true;
    _editMode = false;
    _render();
    setTimeout(() => {
      const form = document.querySelector('.table-card[style*="border:2px solid #3B82F6"]');
      if (form) form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  }

  function cancelNewQuarter() {
    _newQtrMode = false;
    _render();
  }

  function addVendorRow() {
    const tbody = document.getElementById('nqTier2Body');
    if (!tbody) return;
    const tmp = document.createElement('tbody');
    tmp.innerHTML = _vendorRowHtml('', 'SBE');
    tbody.appendChild(tmp.firstElementChild);
    const rows = tbody.querySelectorAll('.nq-vendor-row');
    const lastRow = rows[rows.length - 1];
    if (lastRow) lastRow.querySelector('.nq-vname').focus();
  }

  async function saveNewQuarter() {
    const year = parseInt(document.getElementById('nqYear').value);
    const quarter = document.getElementById('nqQuarter').value;
    if (!year || !quarter) {
      window.App.showError('Please select a year and quarter.');
      return;
    }

    const entries = [];

    document.querySelectorAll('.nq-tier1').forEach(input => {
      const amount = parseFloat(input.value);
      if (!isNaN(amount) && amount !== 0) {
        entries.push({ tier: 'Tier 1', vendor: input.dataset.vendor, vendor_type: null, amount });
      }
    });

    let tier2Total = 0;
    document.querySelectorAll('.nq-vendor-row').forEach(row => {
      const name = row.querySelector('.nq-vname').value.trim();
      const vtype = row.querySelector('.nq-vtype').value;
      const amount = parseFloat(row.querySelector('.nq-vamount').value);
      if (name && !isNaN(amount) && amount !== 0) {
        entries.push({ tier: 'Tier 2', vendor: name, vendor_type: vtype, amount });
        tier2Total += amount;
      }
    });

    if (tier2Total > 0) {
      entries.push({ tier: 'Tier 2', vendor: 'Total services from minority own companies', vendor_type: null, amount: tier2Total });
    }

    if (entries.length === 0) {
      window.App.showError('No data to save. Please enter at least one value.');
      return;
    }

    window.App.showSpinner();
    try {
      const result = await API.saveMinorityQuarter({ year, quarter, entries });
      if (result.success) {
        window.App.showToast(`Saved ${result.count} entries for ${quarter} ${year}`);
        await load();
      } else {
        window.App.showError(result.error || 'Save failed');
      }
    } catch (e) {
      window.App.showError('Save failed: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  function exportCSV() {
    window.App.exportCSV('tblMinorityTier2');
  }

  return { load, showNewQuarter, cancelNewQuarter, addVendorRow, saveNewQuarter, exportCSV, toggleEdit, cancelEdit, saveEdits };
})();

window.MinorityReportPage = MinorityReportPage;
