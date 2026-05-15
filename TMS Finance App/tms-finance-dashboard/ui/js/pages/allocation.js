/**
 * allocation.js — Cost & OPEX Allocation + Payroll & Staffing Allocation
 * Grid editor: Sub LOB × Account/Employee → volume + pct per period
 * Periods: 2020–2025 (annual) + Jan–Dec 2026 (monthly)
 *
 * Allocation types:
 *   Overhead  — % auto-populated based on Sub LOB's share of total sales
 *   Variable  — manual entry (default)
 */
const AllocationPage = (() => {
  let _structure = null;   // { sub_lobs, accounts }
  let _allocations = {};   // sub_lob → account → period → {volume, pct}
  let _accountTypes = {};  // account → 'overhead' | 'variable'
  let _payrollAllocations = {};
  let _employeeTypes = {}; // employeeName → 'overhead' | 'variable'
  let _employees = [];
  let _contractors = [];
  let _revenueShares = {}; // year → {sub_lob: pct}
  let _currentSubLob = null;
  let _dirty = false;
  let _payrollDirty = false;

  const YEARS = [2020, 2021, 2022, 2023, 2024, 2025];
  const MONTHS_2026 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTH_KEYS = MONTHS_2026.map((_, i) => `2026-${String(i + 1).padStart(2, '0')}`);

  const ALL_PERIODS = [...YEARS.map(String), ...MONTH_KEYS];
  const PERIOD_HEADERS = [...YEARS.map(y => `FY${y}`), ...MONTHS_2026.map(m => `${m} 2026`)];

  async function load() {
    window.App.showSpinner();
    try {
      const [structure, allocations, payrollAlloc, employees, contractors, shares] = await Promise.all([
        API.getAllocationStructure(),
        API.getAllocations(),
        API.getPayrollAllocations(),
        API.getEmployees(),
        API.getContractors(),
        API.getSubLobRevenueShares().catch(() => ({})),
      ]);
      _structure = structure;

      // Separate account types from allocation data
      _accountTypes = allocations?.__account_types__ || {};
      _allocations = allocations || {};
      delete _allocations.__account_types__;

      // Separate employee types from payroll data
      _employeeTypes = payrollAlloc?.__employee_types__ || {};
      _payrollAllocations = payrollAlloc || {};
      delete _payrollAllocations.__employee_types__;

      _employees = employees || [];
      _contractors = contractors || [];
      _revenueShares = shares || {};
      _dirty = false;
      _payrollDirty = false;

      renderSubLobTabs();
      if (_structure.sub_lobs.length > 0) {
        selectSubLob(_currentSubLob && _structure.sub_lobs.includes(_currentSubLob)
          ? _currentSubLob : _structure.sub_lobs[0]);
      }
    } catch (e) {
      window.App.showError('Failed to load allocations: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  // ─── Sub LOB Tabs ─────────────────────────────────────────────────────
  function renderSubLobTabs() {
    const container = document.getElementById('allocSubLobTabs');
    if (!container || !_structure) return;

    container.innerHTML = _structure.sub_lobs.map(lob =>
      `<button class="alloc-tab${lob === _currentSubLob ? ' active' : ''}"
              onclick="window.AllocationPage.selectSubLob('${lob.replace(/'/g, "\\'")}')">${lob}</button>`
    ).join('');
  }

  function selectSubLob(lob) {
    _currentSubLob = lob;
    document.querySelectorAll('.alloc-tab').forEach(el => {
      el.classList.toggle('active', el.textContent === lob);
    });
    renderGrid();
    renderPayrollGrid();
  }

  // ─── Period helpers ───────────────────────────────────────────────────
  function _getPeriods() {
    const viewMode = document.getElementById('allocViewMode')?.value || 'annual';
    if (viewMode === 'annual') {
      return { periods: YEARS.map(String), headers: YEARS.map(y => `FY${y}`) };
    } else if (viewMode === 'monthly') {
      return { periods: MONTH_KEYS, headers: MONTHS_2026.map(m => `${m} 2026`) };
    }
    return { periods: ALL_PERIODS, headers: PERIOD_HEADERS };
  }

  // ─── Revenue share for current Sub LOB by period ──────────────────────
  function _getShareForPeriod(period) {
    if (!_currentSubLob) return null;
    // Annual periods: direct lookup
    if (_revenueShares[period]) {
      return _revenueShares[period][_currentSubLob] ?? null;
    }
    // Monthly 2026: use latest available year's share
    if (period.startsWith('2026-')) {
      const fallback = _revenueShares['2025'] || _revenueShares['2024'] || {};
      return fallback[_currentSubLob] ?? null;
    }
    return null;
  }

  // Check if current Sub LOB had any revenue in the given period
  function _hasRevenueForPeriod(period) {
    if (!_currentSubLob) return false;
    // Annual periods: direct lookup
    if (_revenueShares[period]) {
      const share = _revenueShares[period][_currentSubLob];
      return share != null && share > 0;
    }
    // Monthly 2026: fall back to latest available year
    if (period.startsWith('2026-')) {
      const fallback = _revenueShares['2025'] || _revenueShares['2024'] || {};
      const share = fallback[_currentSubLob];
      return share != null && share > 0;
    }
    return false;
  }

  // ─── Cost & OPEX Grid ────────────────────────────────────────────────
  function renderGrid() {
    const container = document.getElementById('allocGridContainer');
    if (!container || !_structure || !_currentSubLob) return;

    const accounts = _structure.accounts;
    const sections = [
      { title: 'COGS - Transportation', items: accounts['COGS - Transportation'] || [] },
      { title: 'COGS - Warehouse', items: accounts['COGS - Warehouse'] || [] },
      { title: 'OPEX', items: accounts['OPEX'] || [] },
    ];

    const { periods, headers } = _getPeriods();

    const thStyle = 'padding:6px 4px;font-size:9px;text-transform:uppercase;letter-spacing:0.3px;color:#6B7280;font-weight:700;white-space:nowrap;text-align:center;min-width:80px';
    const sectionColors = {
      'COGS - Transportation': '#2E75B6',
      'COGS - Warehouse': '#D97706',
      'OPEX': '#16A34A',
    };

    let html = `<table class="alloc-table">
      <thead>
        <tr>
          <th style="${thStyle};text-align:left;min-width:180px;position:sticky;left:0;background:#fff;z-index:2">Account</th>
          <th style="${thStyle};min-width:100px">Type</th>
          ${headers.map(h => `<th colspan="2" style="${thStyle};border-bottom:2px solid #E5E7EB">${h}</th>`).join('')}
        </tr>
        <tr>
          <th style="${thStyle};text-align:left;position:sticky;left:0;background:#fff;z-index:2"></th>
          <th style="${thStyle}"></th>
          ${periods.map(() => `<th style="${thStyle};font-size:8px;color:#9CA3AF">Vol</th><th style="${thStyle};font-size:8px;color:#9CA3AF">%</th>`).join('')}
        </tr>
      </thead>
      <tbody>`;

    sections.forEach(section => {
      if (!section.items.length) return;
      const color = sectionColors[section.title] || '#374151';

      html += `<tr style="background:#F8FAFC">
        <td colspan="${2 + periods.length * 2}" style="padding:10px 12px;font-size:12px;font-weight:800;color:${color};border-top:2px solid ${color}30">
          ${section.title} (${section.items.length} accounts)
        </td>
      </tr>`;

      section.items.forEach(account => {
        const lobData = _allocations[_currentSubLob] || {};
        const acctData = lobData[account] || {};
        const acctEsc = account.replace(/"/g, '&quot;');
        const allocType = _accountTypes[account] || 'variable';
        const isAutoType = allocType === 'overhead';
        const hasType = allocType !== 'variable';
        const stickyBg = hasType ? '#FFFBEB' : '#fff';

        html += `<tr style="border-bottom:1px solid #F3F4F6${hasType ? ';background:#FFFBEB' : ''}">
          <td style="padding:6px 8px;font-size:11px;font-weight:600;color:#374151;white-space:nowrap;position:sticky;left:0;background:${stickyBg};z-index:1">${account}</td>
          <td style="padding:2px 4px">
            <select class="alloc-type-select" data-account="${acctEsc}" onchange="window.AllocationPage.setAllocType('${acctEsc}', this.value)">
              <option value="variable"${allocType === 'variable' ? ' selected' : ''}>Variable</option>
              <option value="overhead"${allocType === 'overhead' ? ' selected' : ''}>Overhead</option>
              <option value="wh_positions"${allocType === 'wh_positions' ? ' selected' : ''}>Wh Positions</option>
              <option value="sqft"${allocType === 'sqft' ? ' selected' : ''}>Sqft</option>
              <option value="direct_cost"${allocType === 'direct_cost' ? ' selected' : ''}>Direct Cost</option>
            </select>
          </td>`;

        periods.forEach(period => {
          const cellData = acctData[period] || {};
          const vol = cellData.volume ?? '';
          const noRevenue = !_hasRevenueForPeriod(period);
          const blockedStyle = 'background:#F3F4F6;color:#D1D5DB;cursor:not-allowed';

          if (noRevenue) {
            html += `<td style="padding:2px"><input type="number" class="alloc-input" disabled style="${blockedStyle}" title="No revenue for ${_currentSubLob} in this period"></td>`;
            html += `<td style="padding:2px"><input type="number" class="alloc-input" disabled style="${blockedStyle}" title="No revenue for ${_currentSubLob} in this period"></td>`;
          } else if (isAutoType) {
            const share = _getShareForPeriod(period);
            const pctDisplay = share != null ? share.toFixed(1) : '';
            html += `<td style="padding:2px"><input type="number" class="alloc-input" data-store="cost" data-sub-lob="${_currentSubLob}" data-key="${acctEsc}" data-period="${period}" data-field="volume" value="${vol}" placeholder="—" step="1"></td>`;
            html += `<td style="padding:2px"><input type="number" class="alloc-input alloc-overhead-pct" value="${pctDisplay}" disabled style="background:#FEF3C7;color:#92400E;font-weight:600" title="Auto-calculated from ${_currentSubLob} sales share"></td>`;
          } else {
            const pct = cellData.pct ?? '';
            html += `<td style="padding:2px"><input type="number" class="alloc-input" data-store="cost" data-sub-lob="${_currentSubLob}" data-key="${acctEsc}" data-period="${period}" data-field="volume" value="${vol}" placeholder="—" step="1"></td>`;
            html += `<td style="padding:2px"><input type="number" class="alloc-input" data-store="cost" data-sub-lob="${_currentSubLob}" data-key="${acctEsc}" data-period="${period}" data-field="pct" value="${pct}" placeholder="—" step="0.1" min="0" max="100"></td>`;
          }
        });

        html += '</tr>';
      });
    });

    html += '</tbody></table>';
    container.innerHTML = html;

    container.querySelectorAll('.alloc-input:not([disabled])').forEach(input => {
      input.addEventListener('change', _onInputChange);
      input.addEventListener('focus', function () { this.select(); });
    });
  }

  // ─── Allocation Type Change ───────────────────────────────────────────
  function setAllocType(account, type) {
    // Decode HTML entities
    const acct = account.replace(/&quot;/g, '"');
    _accountTypes[acct] = type;

    // If switching to overhead, write the auto-calculated pct values into allocations
    if (type === 'overhead') {
      const { periods } = { periods: ALL_PERIODS }; // update for all periods
      const subLobs = _structure?.sub_lobs || [];
      subLobs.forEach(subLob => {
        periods.forEach(period => {
          const share = _getShareForSubLob(subLob, period);
          if (share != null) {
            if (!_allocations[subLob]) _allocations[subLob] = {};
            if (!_allocations[subLob][acct]) _allocations[subLob][acct] = {};
            if (!_allocations[subLob][acct][period]) _allocations[subLob][acct][period] = {};
            _allocations[subLob][acct][period].pct = share;
          }
        });
      });
    }

    _dirty = true;
    _updateSaveBtn();
    renderGrid();
  }

  function setPayrollAllocType(employee, type) {
    const emp = employee.replace(/&quot;/g, '"');
    _employeeTypes[emp] = type;

    if (type === 'overhead') {
      const subLobs = _structure?.sub_lobs || [];
      subLobs.forEach(subLob => {
        ALL_PERIODS.forEach(period => {
          const share = _getShareForSubLob(subLob, period);
          if (share != null) {
            if (!_payrollAllocations[subLob]) _payrollAllocations[subLob] = {};
            if (!_payrollAllocations[subLob][emp]) _payrollAllocations[subLob][emp] = {};
            if (!_payrollAllocations[subLob][emp][period]) _payrollAllocations[subLob][emp][period] = {};
            _payrollAllocations[subLob][emp][period].pct = share;
          }
        });
      });
    }

    _payrollDirty = true;
    _updateSaveBtn();
    renderPayrollGrid();
  }

  function _getShareForSubLob(subLob, period) {
    if (_revenueShares[period]) {
      return _revenueShares[period][subLob] ?? null;
    }
    if (period.startsWith('2026-')) {
      const fallback = _revenueShares['2025'] || _revenueShares['2024'] || {};
      return fallback[subLob] ?? null;
    }
    return null;
  }

  // ─── Payroll & Staffing Grid ──────────────────────────────────────────
  function renderPayrollGrid() {
    const container = document.getElementById('payrollGridContainer');
    if (!container || !_currentSubLob) return;

    const active = _employees.filter(e => (e.status || 'Active') === 'Active')
      .sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''));
    const inactive = _employees.filter(e => (e.status || 'Active') !== 'Active')
      .sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''));
    const contractors = [..._contractors].sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''));

    if (!_employees.length && !_contractors.length) {
      container.innerHTML = `<div style="padding:20px;text-align:center;color:#9CA3AF;font-size:13px">No employees or contractors found. Add them in the Employee / Contractor Files sections first.</div>`;
      return;
    }

    const { periods, headers } = _getPeriods();

    const thStyle = 'padding:6px 4px;font-size:9px;text-transform:uppercase;letter-spacing:0.3px;color:#6B7280;font-weight:700;white-space:nowrap;text-align:center;min-width:80px';

    let html = `<table class="alloc-table">
      <thead>
        <tr>
          <th style="${thStyle};text-align:left;min-width:200px;position:sticky;left:0;background:#fff;z-index:2">Employee</th>
          <th style="${thStyle};min-width:100px">Type</th>
          ${headers.map(h => `<th colspan="2" style="${thStyle};border-bottom:2px solid #E5E7EB">${h}</th>`).join('')}
        </tr>
        <tr>
          <th style="${thStyle};text-align:left;position:sticky;left:0;background:#fff;z-index:2"></th>
          <th style="${thStyle}"></th>
          ${periods.map(() => `<th style="${thStyle};font-size:8px;color:#9CA3AF">Vol</th><th style="${thStyle};font-size:8px;color:#9CA3AF">%</th>`).join('')}
        </tr>
      </thead>
      <tbody>`;

    html += _renderEmployeeSection('Active Employees', active, periods, '#16A34A');
    html += _renderEmployeeSection('Inactive / Terminated', inactive, periods, '#DC2626');
    html += _renderEmployeeSection('Contractors', contractors, periods, '#7C3AED');

    html += '</tbody></table>';
    container.innerHTML = html;

    container.querySelectorAll('.alloc-input:not([disabled])').forEach(input => {
      input.addEventListener('change', _onInputChange);
      input.addEventListener('focus', function () { this.select(); });
    });
  }

  // Determine the year (number) a period key falls in
  function _periodYear(period) {
    if (period.includes('-')) return parseInt(period.split('-')[0], 10);
    return parseInt(period, 10);
  }

  // Determine the month (1-12) for a monthly period, or null for annual
  function _periodMonth(period) {
    if (period.includes('-')) return parseInt(period.split('-')[1], 10);
    return null;
  }

  // Check if a period is within the person's active tenure
  function _isPeriodActive(emp, period) {
    // Determine start date: hire_date for employees, first_payment for contractors
    const startStr = emp.hire_date || emp.first_payment || null;
    // Determine end date: termination_date for employees, last_payment for contractors (only if inactive/terminated)
    const isTerminated = emp.status === 'Terminated' || emp.status === 'Inactive';
    const endStr = isTerminated ? (emp.termination_date || emp.last_payment || null) : null;

    const pYear = _periodYear(period);
    const pMonth = _periodMonth(period);

    // Check start boundary
    if (startStr) {
      const startDate = new Date(startStr);
      const startYear = startDate.getFullYear();
      const startMonth = startDate.getMonth() + 1;
      if (pMonth != null) {
        // Monthly period: block if before start month
        if (pYear < startYear || (pYear === startYear && pMonth < startMonth)) return false;
      } else {
        // Annual period: block if before start year
        if (pYear < startYear) return false;
      }
    }

    // Check end boundary (only for terminated/inactive)
    if (endStr) {
      const endDate = new Date(endStr);
      const endYear = endDate.getFullYear();
      const endMonth = endDate.getMonth() + 1;
      if (pMonth != null) {
        // Monthly period: block if after end month
        if (pYear > endYear || (pYear === endYear && pMonth > endMonth)) return false;
      } else {
        // Annual period: block if after end year
        if (pYear > endYear) return false;
      }
    }

    return true;
  }

  function _renderEmployeeSection(title, employees, periods, color) {
    if (!employees.length) return '';

    let html = `<tr style="background:#F8FAFC">
      <td colspan="${2 + periods.length * 2}" style="padding:10px 12px;font-size:12px;font-weight:800;color:${color};border-top:2px solid ${color}30">
        ${title} (${employees.length})
      </td>
    </tr>`;

    employees.forEach(emp => {
      const name = emp.full_name || '(No Name)';
      const dept = emp.department || '';
      const titleStr = emp.title || '';
      const lobData = _payrollAllocations[_currentSubLob] || {};
      const empData = lobData[name] || {};
      const nameEsc = name.replace(/"/g, '&quot;');
      const allocType = _employeeTypes[name] || 'variable';
      const isOverhead = allocType === 'overhead';

      const statusColor = (emp.status || 'Active') === 'Active' ? '#16A34A' : '#DC2626';
      const statusDot = `<span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:${statusColor};margin-right:6px;vertical-align:middle"></span>`;

      html += `<tr style="border-bottom:1px solid #F3F4F6${isOverhead ? ';background:#FFFBEB' : ''}">
        <td style="padding:6px 8px;position:sticky;left:0;background:${isOverhead ? '#FFFBEB' : '#fff'};z-index:1">
          <div style="font-size:11px;font-weight:600;color:#374151;white-space:nowrap">${statusDot}${name}</div>
          ${dept || titleStr ? `<div style="font-size:9px;color:#9CA3AF;white-space:nowrap">${[titleStr, dept].filter(Boolean).join(' · ')}</div>` : ''}
        </td>
        <td style="padding:2px 4px">
          <select class="alloc-type-select" onchange="window.AllocationPage.setPayrollAllocType('${nameEsc}', this.value)">
            <option value="variable"${allocType === 'variable' ? ' selected' : ''}>Variable</option>
            <option value="overhead"${allocType === 'overhead' ? ' selected' : ''}>Overhead</option>
          </select>
        </td>`;

      periods.forEach(period => {
        const cellData = empData[period] || {};
        const vol = cellData.volume ?? '';
        const blocked = !_isPeriodActive(emp, period);
        const blockedStyle = 'background:#F3F4F6;color:#D1D5DB;cursor:not-allowed';

        if (blocked) {
          html += `<td style="padding:2px"><input type="number" class="alloc-input" disabled style="${blockedStyle}" title="Not active during this period"></td>`;
          html += `<td style="padding:2px"><input type="number" class="alloc-input" disabled style="${blockedStyle}" title="Not active during this period"></td>`;
        } else if (isOverhead) {
          const share = _getShareForPeriod(period);
          const pctDisplay = share != null ? share.toFixed(1) : '';
          html += `<td style="padding:2px"><input type="number" class="alloc-input" data-store="payroll" data-sub-lob="${_currentSubLob}" data-key="${nameEsc}" data-period="${period}" data-field="volume" value="${vol}" placeholder="—" step="1"></td>`;
          html += `<td style="padding:2px"><input type="number" class="alloc-input alloc-overhead-pct" value="${pctDisplay}" disabled style="background:#FEF3C7;color:#92400E;font-weight:600" title="Auto-calculated from ${_currentSubLob} sales share"></td>`;
        } else {
          const pct = cellData.pct ?? '';
          html += `<td style="padding:2px"><input type="number" class="alloc-input" data-store="payroll" data-sub-lob="${_currentSubLob}" data-key="${nameEsc}" data-period="${period}" data-field="volume" value="${vol}" placeholder="—" step="1"></td>`;
          html += `<td style="padding:2px"><input type="number" class="alloc-input" data-store="payroll" data-sub-lob="${_currentSubLob}" data-key="${nameEsc}" data-period="${period}" data-field="pct" value="${pct}" placeholder="—" step="0.1" min="0" max="100"></td>`;
        }
      });

      html += '</tr>';
    });

    return html;
  }

  // ─── Input handling ───────────────────────────────────────────────────
  function _onInputChange(e) {
    const el = e.target;
    const store = el.dataset.store;
    const subLob = el.dataset.subLob;
    const key = el.dataset.key;
    const period = el.dataset.period;
    const field = el.dataset.field;
    const value = el.value.trim() === '' ? null : parseFloat(el.value);

    const data = store === 'payroll' ? _payrollAllocations : _allocations;

    if (!data[subLob]) data[subLob] = {};
    if (!data[subLob][key]) data[subLob][key] = {};
    if (!data[subLob][key][period]) data[subLob][key][period] = {};

    if (value === null) {
      delete data[subLob][key][period][field];
      if (!Object.keys(data[subLob][key][period]).length) delete data[subLob][key][period];
      if (!Object.keys(data[subLob][key]).length) delete data[subLob][key];
      if (!Object.keys(data[subLob]).length) delete data[subLob];
    } else {
      data[subLob][key][period][field] = value;
    }

    if (store === 'payroll') {
      _payrollDirty = true;
    } else {
      _dirty = true;
    }
    _updateSaveBtn();
  }

  function _updateSaveBtn() {
    const btn = document.getElementById('allocSaveBtn');
    if (btn) {
      const anyDirty = _dirty || _payrollDirty;
      btn.disabled = !anyDirty;
      btn.textContent = anyDirty ? 'Save Changes' : 'Saved';
    }
  }

  // ─── Save ─────────────────────────────────────────────────────────────
  async function save() {
    window.App.showSpinner();
    try {
      const promises = [];

      // Store account types inside allocations under a reserved key
      const allocToSave = { ..._allocations, __account_types__: _accountTypes };
      const payrollToSave = { ..._payrollAllocations, __employee_types__: _employeeTypes };
      if (_dirty) promises.push(API.saveAllocations(allocToSave));
      if (_payrollDirty) promises.push(API.savePayrollAllocations(payrollToSave));
      if (!promises.length) {
        // Types might have changed even if no cell edits
        promises.push(API.saveAllocations(allocToSave));
        promises.push(API.savePayrollAllocations(payrollToSave));
      }

      const results = await Promise.all(promises);
      const failed = results.find(r => !r.success);
      if (failed) {
        window.App.showError(failed.error || 'Save failed');
      } else {
        _dirty = false;
        _payrollDirty = false;
        _updateSaveBtn();
        window.App.showToast('Allocations saved');
      }
    } catch (e) {
      window.App.showError('Save failed: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  // ─── View mode toggle ────────────────────────────────────────────────
  function changeView() {
    renderGrid();
    renderPayrollGrid();
  }

  return { load, selectSubLob, save, changeView, setAllocType, setPayrollAllocType };
})();

window.AllocationPage = AllocationPage;
