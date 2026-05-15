/**
 * settings.js — Settings & Configuration page
 */
const SettingsPage = (() => {
  const P_AND_L_CATEGORIES = [
    'Revenue', 'COGS - Transportation', 'COGS - Warehouse',
    'OPEX', 'Depreciation', 'Other Income', 'Other Expenses', 'Exclude',
  ];

  const BS_CATEGORIES = [
    'BS - Cash & Bank',
    'BS - Accounts Receivable',
    'BS - Inventory',
    'BS - Prepaid Expenses',
    'BS - Other Current Assets',
    'BS - Fixed Assets',
    'BS - Accumulated Depreciation',
    'BS - Intangible Assets',
    'BS - Accounts Payable',
    'BS - Accrued Liabilities',
    'BS - Payroll Liabilities',
    'BS - Unearned Revenue',
    'BS - Line of Credit',
    'BS - Other Current Liabilities',
    'BS - Notes Payable',
    'BS - Long-Term Debt',
    'BS - Partner Equity',
    'BS - Partner Draws',
    'BS - Retained Earnings',
    'BS - Distributions',
  ];

  const ALL_CATEGORIES = [...P_AND_L_CATEGORIES, ...BS_CATEGORIES];

  let _accountMapping  = {};
  let _classMapping    = {};
  let _thresholds      = {};
  let _lobRules        = [];

  async function load() {
    window.App.showSpinner();
    try {
      const [acct, cls, thr, unmapped, lobRes] = await Promise.all([
        API.getAccountMapping(),
        API.getClassMapping(),
        API.getThresholds(),
        API.getUnmappedItems(),
        API.getLobRules().catch(() => ({ rows: [] })),
      ]);
      _accountMapping = acct;
      _classMapping   = cls;
      _thresholds     = thr;
      _lobRules       = (lobRes && lobRes.rows) ? lobRes.rows : [];
      renderUnmapped(unmapped);
      renderAccountMapping(acct);
      renderClassMapping(cls);
      renderThresholds(thr);
      renderLobRules();
      loadErrorLog();
    } catch (e) {
      window.App.showError('Failed to load settings: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  function renderUnmapped(unmapped) {
    const section = document.getElementById('unmappedSection');
    const list    = document.getElementById('unmappedList');
    if (!section || !list) return;

    const all = [
      ...(unmapped.accounts || []).map(a => ({ label: a, type: 'account' })),
      ...(unmapped.classes  || []).map(c => ({ label: c, type: 'class'   })),
    ];

    if (all.length === 0) {
      section.style.display = 'none';
      return;
    }
    section.style.display = '';
    list.innerHTML = all.map(item =>
      `<span class="unmapped-chip" title="${item.type}">${item.label}</span>`
    ).join('');
  }

  function renderAccountMapping(mapping) {
    const container = document.getElementById('accountMappingEditor');
    if (!container) return;
    const _esc = s => String(s || '').replace(/"/g, '&quot;').replace(/</g, '&lt;');

    const entries = Object.entries(mapping);
    let html = `<div class="mapping-row header">
      <div>Account Name</div><div>Category</div><div>Display Label</div><div></div>
    </div>`;

    entries.forEach(([account, info], i) => {
      const _opt = (c) => `<option value="${c}" ${info.category === c ? 'selected' : ''}>${c}</option>`;
      const categoryOptions =
        `<optgroup label="P&L Categories">${P_AND_L_CATEGORIES.map(_opt).join('')}</optgroup>` +
        `<optgroup label="Balance Sheet">${BS_CATEGORIES.map(_opt).join('')}</optgroup>`;
      const isNew = !!info._isNew;
      html += `<div class="mapping-row" id="acct-row-${i}">
        ${isNew
          ? `<input class="mapping-input" data-oldaccount="${account}" data-field="account_name" value="${_esc(account)}" placeholder="Account name..." style="font-weight:600">`
          : `<div class="mapping-account">${_esc(account)}</div>`}
        <select class="mapping-select" data-account="${account}" data-field="category">${categoryOptions}</select>
        <input  class="mapping-input" data-account="${account}" data-field="display_label" value="${_esc(info.display_label || account)}">
        <button onclick="window.SettingsPage.removeAccountMapping('${_esc(account)}')" style="background:none;border:none;cursor:pointer;color:#DC2626;font-size:13px" title="Delete">✕</button>
      </div>`;
    });
    container.innerHTML = html;

    // Live-update internal state on change
    container.querySelectorAll('select[data-account], input[data-account], input[data-oldaccount]').forEach(el => {
      const handler = () => {
        const field = el.dataset.field;
        if (field === 'account_name') {
          // Rename: remove old key, add new key
          const oldName = el.dataset.oldaccount;
          const newName = el.value.trim();
          if (oldName !== newName && newName) {
            const info = _accountMapping[oldName];
            delete _accountMapping[oldName];
            info._isNew = true;
            _accountMapping[newName] = info;
            el.dataset.oldaccount = newName;
            // Update sibling data-account attributes
            el.parentElement.querySelectorAll('[data-account]').forEach(sib => { sib.dataset.account = newName; });
          }
        } else {
          const account = el.dataset.account;
          if (account && _accountMapping[account]) {
            _accountMapping[account][field] = el.value;
          }
        }
      };
      el.addEventListener('change', handler);
      el.addEventListener('input', handler);
    });
  }

  function _onMappingChange(e, mapping) {
    const target = e.target;
    const account = target.dataset.account;
    const field   = target.dataset.field;
    if (!account || !field) return;
    if (!mapping[account]) mapping[account] = {};
    mapping[account][field] = target.value;
  }

  async function autoSuggestAll() {
    const selects = document.querySelectorAll('#accountMappingEditor select[data-account]');
    let changed = 0;
    for (const sel of selects) {
      const account = sel.dataset.account;
      if (_accountMapping[account]?.category === 'Unmapped' || _accountMapping[account]?.category === '') {
        const suggested = await API.suggestCategory(account);
        if (suggested) {
          sel.value = suggested;
          _accountMapping[account].category = suggested;
          changed++;
        }
      }
    }
    window.App.showToast(`Auto-suggested ${changed} categories`);
  }

  async function saveAccountMapping() {
    // Strip internal flags before saving
    Object.values(_accountMapping).forEach(info => { delete info._isNew; });
    window.App.showSpinner();
    try {
      const result = await API.saveAccountMapping(_accountMapping);
      if (result.success) {
        window.App.showToast('Account mapping saved');
      } else {
        window.App.showError(result.error || 'Failed to save mapping');
      }
    } finally {
      window.App.hideSpinner();
    }
  }

  function renderClassMapping(mapping) {
    const container = document.getElementById('classMappingEditor');
    if (!container) return;

    const entries = Object.entries(mapping);
    let html = `<div class="mapping-row header" style="grid-template-columns:1.5fr 1.5fr 1.5fr 80px">
      <div>Class Value</div><div>Customer Group</div><div>Line of Business</div><div></div>
    </div>`;

    entries.forEach(([cls, info], i) => {
      html += `<div class="mapping-row" style="grid-template-columns:1.5fr 1.5fr 1.5fr 80px">
        <div class="mapping-account">${cls || '(empty)'}</div>
        <input class="mapping-input" data-class="${cls}" data-field="customer_group"
               value="${info.customer_group || ''}">
        <input class="mapping-input" data-class="${cls}" data-field="lob"
               value="${info.lob || ''}">
        <div></div>
      </div>`;
    });
    container.innerHTML = html;
    container.addEventListener('input', e => {
      const cls   = e.target.dataset.class;
      const field = e.target.dataset.field;
      if (cls === undefined || !field) return;
      if (!_classMapping[cls]) _classMapping[cls] = {};
      _classMapping[cls][field] = e.target.value;
    });
  }

  async function saveClassMapping() {
    window.App.showSpinner();
    try {
      const result = await API.saveClassMapping(_classMapping);
      if (result.success) window.App.showToast('Class mapping saved');
      else window.App.showError(result.error || 'Failed to save');
    } finally {
      window.App.hideSpinner();
    }
  }

  function renderThresholds(thr) {
    const container = document.getElementById('thresholdsEditor');
    if (!container) return;

    const items = [
      { key: 'revenue_pct',       label: 'Revenue Alert Threshold',
        desc: 'Flag revenue line items when YoY % change exceeds this value',
        min: 1, max: 30, step: 0.5 },
      { key: 'cost_pct_of_sales', label: 'Cost Alert Threshold',
        desc: 'Flag COGS & OPEX items when YoY % change exceeds this value',
        min: 1, max: 20, step: 0.5 },
    ];

    let html = '';
    items.forEach(item => {
      const val = thr[item.key] ?? 5;
      html += `<div class="threshold-row">
        <div>
          <div class="threshold-label">${item.label}</div>
          <div class="threshold-desc">${item.desc}</div>
        </div>
        <input type="range" min="${item.min}" max="${item.max}" step="${item.step}"
               value="${val}" id="range-${item.key}"
               oninput="document.getElementById('val-${item.key}').textContent = this.value + '%'">
        <div class="threshold-value" id="val-${item.key}">${val}%</div>
      </div>`;
    });
    container.innerHTML = html;
  }

  async function saveThresholds() {
    const rev  = parseFloat(document.getElementById('range-revenue_pct')?.value || 5);
    const cost = parseFloat(document.getElementById('range-cost_pct_of_sales')?.value || 3);
    const updated = { ..._thresholds, revenue_pct: rev, cost_pct_of_sales: cost };
    window.App.showSpinner();
    try {
      const result = await API.saveThresholds(updated);
      if (result.success) {
        _thresholds = updated;
        window.App.showToast('Thresholds saved');
      } else {
        window.App.showError(result.error || 'Failed to save');
      }
    } finally {
      window.App.hideSpinner();
    }
  }

  // ─── Error Log ──────────────────────────────────────────────────────
  async function loadErrorLog() {
    const container = document.getElementById('errorLogContainer');
    if (!container) return;
    container.innerHTML = '<div style="color:#6B7280;font-size:12px">Loading...</div>';
    try {
      const errors = await API.getErrorLog();
      if (!errors || !errors.length) {
        container.innerHTML = '<div style="text-align:center;padding:20px;color:#16A34A;font-size:13px;font-weight:600">No errors recorded</div>';
        return;
      }
      let html = `<div style="font-size:11px;color:#6B7280;margin-bottom:8px">${errors.length} error${errors.length !== 1 ? 's' : ''} recorded</div>`;
      html += `<table style="width:100%;border-collapse:collapse;font-size:11px"><thead><tr style="border-bottom:2px solid #E5E7EB">
        <th style="text-align:left;padding:6px;color:#6B7280;font-size:10px">Timestamp</th>
        <th style="text-align:left;padding:6px;color:#6B7280;font-size:10px">Source</th>
        <th style="text-align:left;padding:6px;color:#6B7280;font-size:10px">Message</th>
        <th style="text-align:left;padding:6px;color:#6B7280;font-size:10px">Line</th>
      </tr></thead><tbody>`;
      errors.forEach(e => {
        const ts = e.timestamp ? new Date(e.timestamp).toLocaleString() : '—';
        const msg = (e.message || '').substring(0, 120);
        html += `<tr style="border-bottom:1px solid #F3F4F6" title="${(e.stack || '').replace(/"/g, '&quot;').substring(0, 500)}">
          <td style="padding:6px;white-space:nowrap;color:#6B7280;font-size:10px">${ts}</td>
          <td style="padding:6px;color:#2563EB;font-family:Consolas,monospace;font-size:10px">${e.source || '—'}</td>
          <td style="padding:6px;color:#DC2626;font-weight:500">${msg}</td>
          <td style="padding:6px;color:#6B7280;font-size:10px">${e.lineno || '—'}:${e.colno || '—'}</td>
        </tr>`;
      });
      html += `</tbody></table>`;
      container.innerHTML = html;
    } catch (err) {
      container.innerHTML = `<div style="color:#DC2626;font-size:12px">Failed to load error log: ${err.message}</div>`;
    }
  }

  async function clearErrorLog() {
    if (!confirm('Clear all error log entries? This cannot be undone.')) return;
    try {
      await API.clearErrorLog();
      window.App.showToast('Error log cleared');
      loadErrorLog();
    } catch (e) {
      window.App.showError('Failed to clear: ' + e.message);
    }
  }

  // ─── Add / Remove Account Mapping ──────────────────────────────────
  function addAccountMapping() {
    const name = '(New Account)';
    let unique = name;
    let n = 1;
    while (_accountMapping[unique]) { unique = name + ' ' + n; n++; }
    _accountMapping[unique] = { category: 'Exclude', display_label: unique, _isNew: true };
    renderAccountMapping(_accountMapping);
    // Scroll to bottom
    const container = document.getElementById('accountMappingEditor');
    if (container) container.scrollTop = container.scrollHeight;
  }

  function removeAccountMapping(account) {
    if (_accountMapping[account]) {
      delete _accountMapping[account];
      renderAccountMapping(_accountMapping);
    }
  }

  // ─── LOB Rules ──────────────────────────────────────────────────────
  const LOB_OPTIONS = ['Warehouse', 'Traffic', 'FFWD', 'Other'];

  function renderLobRules() {
    const container = document.getElementById('lobRulesContainer');
    if (!container) return;
    if (!_lobRules.length) {
      container.innerHTML = '<div style="text-align:center;padding:20px;color:#9CA3AF;font-size:12px">No LOB rules defined. Click "+ Add LOB Rule" to create one.</div>';
      return;
    }
    const _esc = s => String(s || '').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    const COLS = [
      { key: 'customer',    label: 'Customer',    width: '120px' },
      { key: 'main_lob',    label: 'Main LOB',    width: '100px', type: 'select' },
      { key: 'sub_lob',     label: 'Sub LOB',     width: '160px' },
      { key: 'job',         label: 'Job',          width: '160px' },
      { key: 'class',       label: 'Class',        width: '140px' },
      { key: 'memo',        label: 'Memo',         width: '120px' },
      { key: 'description', label: 'Description',  width: '200px' },
    ];

    let html = `<table style="width:100%;border-collapse:collapse;font-size:11px"><thead><tr style="border-bottom:2px solid #E5E7EB">`;
    COLS.forEach(c => { html += `<th style="text-align:left;padding:6px;color:#6B7280;font-size:10px;font-weight:600;text-transform:uppercase;min-width:${c.width}">${c.label}</th>`; });
    html += `<th style="width:40px"></th></tr></thead><tbody>`;

    _lobRules.forEach((rule, i) => {
      html += `<tr style="border-bottom:1px solid #F3F4F6">`;
      COLS.forEach(c => {
        if (c.type === 'select') {
          html += `<td style="padding:4px"><select data-idx="${i}" data-field="${c.key}" style="width:100%;padding:4px 6px;border:1px solid #E5E7EB;border-radius:4px;font-size:11px;font-family:inherit">`;
          LOB_OPTIONS.forEach(o => { html += `<option value="${o}" ${rule[c.key] === o ? 'selected' : ''}>${o}</option>`; });
          html += `</select></td>`;
        } else {
          html += `<td style="padding:4px"><input type="text" value="${_esc(rule[c.key])}" data-idx="${i}" data-field="${c.key}" style="width:100%;padding:4px 6px;border:1px solid #E5E7EB;border-radius:4px;font-size:11px;font-family:inherit"></td>`;
        }
      });
      html += `<td style="padding:4px;text-align:center"><button onclick="window.SettingsPage.removeLobRule(${i})" style="background:none;border:none;cursor:pointer;color:#DC2626;font-size:13px" title="Delete">✕</button></td>`;
      html += `</tr>`;
    });
    html += `</tbody></table>`;
    container.innerHTML = html;

    // Live edit — use onchange/oninput directly on each input/select to avoid duplicate listeners
    container.querySelectorAll('input[data-idx], select[data-idx]').forEach(el => {
      const handler = () => {
        const idx = parseInt(el.dataset.idx);
        const field = el.dataset.field;
        if (!isNaN(idx) && field && _lobRules[idx]) {
          _lobRules[idx][field] = el.value;
        }
      };
      el.addEventListener('input', handler);
      el.addEventListener('change', handler);
    });
  }

  function addLobRule() {
    const nextId = _lobRules.length ? Math.max(..._lobRules.map(r => r.id || 0)) + 1 : 1;
    _lobRules.push({ id: nextId, customer: '', main_lob: 'Warehouse', sub_lob: '', job: '', class: '', memo: '', description: '' });
    renderLobRules();
    // Scroll to bottom
    const container = document.getElementById('lobRulesContainer');
    if (container) container.scrollTop = container.scrollHeight;
  }

  function removeLobRule(idx) {
    _lobRules.splice(idx, 1);
    renderLobRules();
  }

  async function saveLobRules() {
    window.App.showSpinner();
    try {
      const result = await API.saveLobRules(_lobRules);
      if (result.success) window.App.showToast('LOB rules saved');
      else window.App.showError(result.error || 'Failed to save LOB rules');
    } finally {
      window.App.hideSpinner();
    }
  }

  return { load, saveAccountMapping, saveClassMapping, saveThresholds, autoSuggestAll, addAccountMapping, removeAccountMapping, loadErrorLog, clearErrorLog, renderLobRules, addLobRule, removeLobRule, saveLobRules };
})();

window.SettingsPage = SettingsPage;
