/**
 * monthEndClosing.js — Month End Closing page
 * Track month-end closing checklists and P&L comparison
 * (actual vs prior year vs forecast — monthly + YTD with account detail).
 */
const MonthEndClosingPage = (() => {
  let _data = {};
  let _pnlData = {};
  let _bsData = {};
  let _arData = {};
  let _wfData = {};
  let _cfData = {};
  let _employees = [];
  let _selectedMonth = null;
  let _selectedYear  = null;
  let _expandedRows  = new Set();
  let _showForm      = false;
  let _editIdx       = null;     // null = new task, number = editing

  const MONTH_NAMES = ['','January','February','March','April','May','June',
                       'July','August','September','October','November','December'];

  // P&L line options for the dropdown (matches hierarchy keys)
  const PNL_LINES = [
    { key: 'revenue',             label: 'Revenue' },
    { key: 'cogs_transportation', label: 'COGS — Transportation' },
    { key: 'cogs_warehouse',      label: 'COGS — Warehouse' },
    { key: 'opex',                label: 'Operating Expenses' },
    { key: 'prof_fees_lp',        label: 'Professional Fees LP' },
    { key: 'depreciation',        label: 'Depreciation' },
    { key: 'other_income',        label: 'Other Income' },
    { key: 'other_expenses',      label: 'Other Expenses' },
  ];

  async function load() {
    const container = document.getElementById('monthEndClosingContent');
    if (!container) return;
    container.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading Month End Closing...</div>';
    window.App.showSpinner();
    try {
      const [closing, pnl, ar, wf, cf, emps] = await Promise.all([
        API.getMonthEndClosing(),
        API.getMonthEndPnlComparison(_selectedMonth, _selectedYear),
        API.getMonthEndArSummary(_selectedMonth, _selectedYear),
        API.getMonthEndWorkforce(_selectedMonth, _selectedYear),
        API.getMonthEndCashFlow(_selectedMonth, _selectedYear),
        API.getEmployees(),
      ]);
      _data = (closing && !closing.error) ? closing : {};
      _pnlData = (pnl && !pnl.error) ? pnl : {};
      _arData = (ar && !ar.error) ? ar : {};
      _wfData = (wf && !wf.error) ? wf : {};
      _cfData = (cf && !cf.error) ? cf : {};
      _bsData = {};
      _employees = Array.isArray(emps) ? emps : [];
    } catch (_) { _data = {}; _pnlData = {}; _arData = {}; _wfData = {}; _cfData = {}; _bsData = {}; _employees = []; }
    finally { window.App.hideSpinner(); }
    _render();
  }

  /* ═══════════════════════════════════════════════════════════════════════ */
  /*  Render                                                                */
  /* ═══════════════════════════════════════════════════════════════════════ */

  function _render() {
    const container = document.getElementById('monthEndClosingContent');
    if (!container) return;

    const now = new Date();
    const displayMonth = _pnlData.month_name || MONTH_NAMES[now.getMonth()] || '';
    const displayYear  = _pnlData.year || now.getFullYear();

    let html = '';

    // Top action bar with Export PDF
    html += `<div style="display:flex;justify-content:flex-end;margin-bottom:16px">
      <button class="btn" onclick="MonthEndClosingPage.exportPdf()"
        style="padding:8px 18px;border:1px solid #2E75B6;border-radius:6px;background:#2E75B6;cursor:pointer;font-size:13px;color:#fff;display:flex;align-items:center;gap:6px;font-weight:600">
        <span style="font-size:15px">📄</span> Export to PDF
      </button>
    </div>`;

    html += _renderMonthSummary(displayMonth, displayYear);
    html += _renderChecklist(displayMonth, displayYear);
    html += _renderPnlComparison(displayMonth, displayYear);
    html += _renderCashFlowSection(displayMonth, displayYear);
    html += _renderVarianceAnalysis(displayMonth, displayYear);
    html += _renderSubLobAnalysis(displayMonth, displayYear);
    html += _renderCostRatioSection(displayMonth, displayYear);
    html += _renderCogsVariance(displayMonth, displayYear);
    html += _renderOpexVariance(displayMonth, displayYear);
    html += _renderArAnalysis(displayMonth, displayYear);
    html += _renderWorkforceSection(displayMonth, displayYear);
    container.innerHTML = html;

    // Render Plotly charts after DOM is ready
    setTimeout(() => {
      _renderVarianceChart();
      _renderCostRatioChart();
      _renderTopAgingChart();
      _renderSalariesPctChart();
      _renderCashFlowCharts();
    }, 50);
  }

  /* ── Executive month summary (top of page) ─────────────────────────── */

  function _renderMonthSummary(displayMonth, displayYear) {
    const rows = (_pnlData && _pnlData.rows) || [];
    if (rows.length === 0) return '';
    const find = k => rows.find(r => r.key === k) || {};
    const rev   = find('revenue');
    const cogs  = find('total_cogs');
    const opex  = find('opex');
    const gp    = find('gross_profit');
    const gpct  = find('gross_margin_pct');
    const ebitda = find('ebitda');
    const ni    = find('net_income');
    const py    = _pnlData.prior_year || (displayYear - 1);
    const ytdL  = _pnlData.ytd_label  || `Jan–${displayMonth}`;

    const cogsPctMonth = rev.actual ? (cogs.actual / rev.actual) * 100 : 0;
    const opexPctMonth = rev.actual ? (opex.actual / rev.actual) * 100 : 0;
    const cogsPctYtd   = rev.ytd_actual ? (cogs.ytd_actual / rev.ytd_actual) * 100 : 0;
    const opexPctYtd   = rev.ytd_actual ? (opex.ytd_actual / rev.ytd_actual) * 100 : 0;

    // Top sub-LOB driver (largest absolute YTD variance)
    const subDetail = (rev.detail || []).filter(d => d.ytd_var_py);
    let topDriver = null;
    if (subDetail.length > 0) {
      topDriver = subDetail.slice().sort(
        (a, b) => Math.abs(b.ytd_var_py) - Math.abs(a.ytd_var_py)
      )[0];
    }

    // AR + workforce
    const arTotals = (_arData && _arData.totals) || {};
    const openBal  = arTotals.open_balance || 0;
    const over90   = arTotals.over_90 || 0;
    const hc       = (_wfData && _wfData.headcount) || {};

    const dirArrow = v => v > 0 ? '▲' : v < 0 ? '▼' : '•';
    const incomeColor   = v => v > 0 ? '#059669' : v < 0 ? '#DC2626' : '#6B7280';
    const expenseColor  = v => v < 0 ? '#059669' : v > 0 ? '#DC2626' : '#6B7280';

    const fmtVarLine = (label, item, isExpense) => {
      const colorM = isExpense ? expenseColor(item.var_py)     : incomeColor(item.var_py);
      const colorY = isExpense ? expenseColor(item.ytd_var_py) : incomeColor(item.ytd_var_py);
      const m = `${dirArrow(item.var_py)} ${_fmtSignedDollars(item.var_py)} (${_fmtSignedPct(item.var_py_pct)})`;
      const y = `${dirArrow(item.ytd_var_py)} ${_fmtSignedDollars(item.ytd_var_py)} (${_fmtSignedPct(item.ytd_var_py_pct)})`;
      return `<div><b>${label}:</b> ${_fmtVal(item.actual)} <span style="color:${colorM};font-weight:600">${m}</span> vs ${py}
        &nbsp;·&nbsp; YTD ${_fmtVal(item.ytd_actual)} <span style="color:${colorY};font-weight:600">${y}</span></div>`;
    };

    let highlights = [];
    highlights.push(fmtVarLine('Revenue', rev, false));
    if (cogs.actual || cogs.ytd_actual)
      highlights.push(`<div><b>Cost ratios:</b> COGS ${cogsPctMonth.toFixed(1)}% &nbsp;·&nbsp; OPEX ${opexPctMonth.toFixed(1)}% &nbsp;·&nbsp; Gross margin ${(gpct.actual || 0).toFixed(1)}% &nbsp;<span style="color:#6B7280">(YTD: COGS ${cogsPctYtd.toFixed(1)}%, OPEX ${opexPctYtd.toFixed(1)}%, GM ${(gpct.ytd_actual || 0).toFixed(1)}%)</span></div>`);
    if (ebitda.actual || ni.actual)
      highlights.push(`<div><b>Bottom line:</b> EBITDA ${_fmtVal(ebitda.actual)} <span style="color:${incomeColor(ebitda.var_py)};font-weight:600">${_fmtSignedDollars(ebitda.var_py)}</span>
        &nbsp;·&nbsp; Net Income ${_fmtVal(ni.actual)} <span style="color:${incomeColor(ni.var_py)};font-weight:600">${_fmtSignedDollars(ni.var_py)}</span> vs ${py}</div>`);
    if (topDriver) {
      const c = incomeColor(topDriver.ytd_var_py);
      const dl = topDriver.display_label || topDriver.sub_lob || '';
      highlights.push(`<div><b>Top YTD revenue driver:</b> ${_esc(dl)} <span style="color:${c};font-weight:600">${_fmtSignedDollars(topDriver.ytd_var_py)} (${_fmtSignedPct(topDriver.ytd_var_py_pct)})</span></div>`);
    }
    if (openBal) {
      const flag = over90 > 0 ? ` <span style="color:#DC2626;font-weight:600">· &gt; 90 days: ${_fmtVal(over90)}</span>` : '';
      highlights.push(`<div><b>Open A/R:</b> ${_fmtVal(openBal)}${flag}</div>`);
    }
    if (hc.month != null) {
      const delta = (hc.month || 0) - (hc.prior_month || 0);
      const dColor = delta > 0 ? '#059669' : delta < 0 ? '#DC2626' : '#6B7280';
      const dStr = delta ? ` <span style="color:${dColor};font-weight:600">(${delta > 0 ? '+' : ''}${delta} vs ${py})</span>` : '';
      highlights.push(`<div><b>Active headcount:</b> ${hc.month} EOM &nbsp;·&nbsp; ${(hc.ytd_avg || 0).toFixed(1)} ${ytdL} avg${dStr}</div>`);
    }

    return `<div style="background:linear-gradient(135deg,#1B3A5C 0%,#2E75B6 100%);color:#fff;border-radius:10px;padding:18px 22px;margin-bottom:20px">
      <div style="display:flex;align-items:baseline;gap:12px;margin-bottom:10px;flex-wrap:wrap">
        <div style="font-size:11px;font-weight:600;letter-spacing:1.5px;text-transform:uppercase;color:#A8C5E2">Month End Closing — Executive Summary</div>
        <div style="font-size:18px;font-weight:700">${displayMonth} ${displayYear}</div>
        <div style="font-size:11px;color:#A8C5E2">vs ${displayMonth} ${py} &amp; ${ytdL} ${displayYear} vs ${py}</div>
      </div>
      <div style="font-size:13px;line-height:1.7">${highlights.join('')}</div>
    </div>`;
  }

  /* ── Checklist section ─────────────────────────────────────────────── */

  function _renderChecklist(displayMonth, displayYear) {
    let html = '';
    const tasks = _data.tasks || [];
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter(t => t.status === 'completed').length;
    const inProgressTasks = tasks.filter(t => t.status === 'in_progress').length;
    const pendingTasks = tasks.filter(t => t.status === 'pending').length;
    const pctComplete = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    // Status cards
    html += `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:16px;margin-bottom:24px">`;
    html += _statusCard('Total Tasks', totalTasks, '#2E75B6', '📋');
    html += _statusCard('Completed', completedTasks, '#10B981', '✅');
    html += _statusCard('In Progress', inProgressTasks, '#F59E0B', '🔄');
    html += _statusCard('Pending', pendingTasks, '#EF4444', '⏳');
    html += `</div>`;

    // Progress bar
    html += `<div style="background:#F3F4F6;border-radius:8px;padding:16px;margin-bottom:24px">
      <div style="display:flex;justify-content:space-between;margin-bottom:8px">
        <span style="font-weight:600;color:#1B3A5C">${displayMonth} ${displayYear} Closing Progress</span>
        <span style="font-weight:700;color:#2E75B6">${pctComplete}%</span>
      </div>
      <div style="background:#E5E7EB;border-radius:4px;height:12px;overflow:hidden">
        <div style="background:linear-gradient(90deg,#2E75B6,#10B981);height:100%;width:${pctComplete}%;border-radius:4px;transition:width .3s"></div>
      </div>
    </div>`;

    // Task table
    if (totalTasks === 0 && !_showForm) {
      html += `<div class="empty-state">
        <div class="empty-state-icon">📅</div>
        <div class="empty-state-title">No Month End Closing Tasks</div>
        <div class="empty-state-desc">Click "+ Add Task" to create your first month-end closing checklist item.</div>
      </div>`;
    } else if (totalTasks > 0) {
      html += `<div style="background:#fff;border-radius:8px;border:1px solid #E5E7EB;overflow-x:auto;margin-bottom:8px">`;
      html += `<table style="width:100%;border-collapse:collapse;font-size:12px;min-width:1100px">
        <thead>
          <tr style="background:#F9FAFB;border-bottom:2px solid #E5E7EB">
            <th style="padding:10px 12px;text-align:left;color:#6B7280;font-weight:600">Task</th>
            <th style="padding:10px 12px;text-align:left;color:#6B7280;font-weight:600">P&amp;L Line</th>
            <th style="padding:10px 12px;text-align:left;color:#6B7280;font-weight:600">Category</th>
            <th style="padding:10px 12px;text-align:center;color:#6B7280;font-weight:600">Status</th>
            <th style="padding:10px 12px;text-align:left;color:#6B7280;font-weight:600">Responsible</th>
            <th style="padding:10px 12px;text-align:center;color:#6B7280;font-weight:600">Date Detected</th>
            <th style="padding:10px 12px;text-align:center;color:#6B7280;font-weight:600">Date Resolved</th>
            <th style="padding:10px 12px;text-align:center;color:#6B7280;font-weight:600">Actions</th>
          </tr>
        </thead>
        <tbody>`;
      tasks.forEach((t, i) => {
        const statusBadge = _statusBadge(t.status);
        const pnlLabel = PNL_LINES.find(p => p.key === t.pnl_line);
        const pnlDisplay = pnlLabel ? pnlLabel.label : (t.pnl_line || '—');
        const resolvedStyle = t.date_resolved ? 'color:#059669' : 'color:#9CA3AF';
        html += `<tr style="border-bottom:1px solid #F3F4F6">
          <td style="padding:10px 12px;font-weight:500;color:#1F2937">${_esc(t.name || '')}</td>
          <td style="padding:10px 12px;color:#4B5563;font-size:11px">${_esc(pnlDisplay)}</td>
          <td style="padding:10px 12px;color:#6B7280">${_esc(t.category || '')}</td>
          <td style="padding:10px 12px;text-align:center">${statusBadge}</td>
          <td style="padding:10px 12px;color:#1F2937">${_esc(t.responsible || t.assigned_to || '—')}</td>
          <td style="padding:10px 12px;text-align:center;color:#6B7280;font-size:11px">${_esc(t.date_detected || '—')}</td>
          <td style="padding:10px 12px;text-align:center;font-size:11px;${resolvedStyle}">${_esc(t.date_resolved || '—')}</td>
          <td style="padding:10px 12px;text-align:center;white-space:nowrap">
            <button onclick="MonthEndClosingPage.editTask(${i})" style="background:none;border:none;cursor:pointer;font-size:14px" title="Edit">✏️</button>
            <button onclick="MonthEndClosingPage.toggleStatus(${i})" style="background:none;border:none;cursor:pointer;font-size:14px" title="Toggle status">🔄</button>
            <button onclick="MonthEndClosingPage.deleteTask(${i})" style="background:none;border:none;cursor:pointer;font-size:14px" title="Delete">🗑️</button>
          </td>
        </tr>`;
      });
      html += `</tbody></table></div>`;
    }

    // Add / Edit form
    if (_showForm) {
      html += _renderTaskForm();
    }

    html += `<div style="margin-bottom:32px">
      <button class="btn btn-primary" onclick="MonthEndClosingPage.showAddForm()" ${_showForm ? 'disabled' : ''}>+ Add Task</button>
    </div>`;
    return html;
  }

  /* ── Task add/edit form ────────────────────────────────────────────── */

  function _renderTaskForm() {
    const isEdit = _editIdx !== null;
    const task = isEdit ? (_data.tasks || [])[_editIdx] || {} : {};
    const today = new Date().toISOString().slice(0, 10);
    const title = isEdit ? 'Edit Task' : 'New Task';

    // Build employee options
    const activeEmps = _employees.filter(e => (e.status || '').toLowerCase() === 'active');
    const empOptions = activeEmps
      .map(e => e.full_name || '')
      .filter(Boolean)
      .sort()
      .map(n => `<option value="${_esc(n)}" ${n === (task.responsible || task.assigned_to || '') ? 'selected' : ''}>${_esc(n)}</option>`)
      .join('');

    // Build P&L line options
    const pnlOptions = PNL_LINES
      .map(p => `<option value="${p.key}" ${p.key === (task.pnl_line || '') ? 'selected' : ''}>${_esc(p.label)}</option>`)
      .join('');

    const fs = 'style="padding:8px 10px;border:1px solid #D1D5DB;border-radius:6px;font-size:13px;width:100%;box-sizing:border-box"';

    return `<div style="background:#F9FAFB;border:1px solid #E5E7EB;border-radius:8px;padding:20px;margin-bottom:16px">
      <h3 style="margin:0 0 16px;font-size:15px;font-weight:700;color:#1B3A5C">${title}</h3>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px 16px">

        <div>
          <label style="display:block;font-size:12px;font-weight:600;color:#374151;margin-bottom:4px">Task Name *</label>
          <input id="mecTaskName" type="text" ${fs} value="${_escAttr(task.name || '')}" placeholder="Describe the issue or task">
        </div>
        <div>
          <label style="display:block;font-size:12px;font-weight:600;color:#374151;margin-bottom:4px">Category</label>
          <select id="mecTaskCategory" ${fs}>
            <option value="">— Select —</option>
            <option value="Reconciliation" ${task.category === 'Reconciliation' ? 'selected' : ''}>Reconciliation</option>
            <option value="Accruals" ${task.category === 'Accruals' ? 'selected' : ''}>Accruals</option>
            <option value="Review" ${task.category === 'Review' ? 'selected' : ''}>Review</option>
            <option value="Adjustment" ${task.category === 'Adjustment' ? 'selected' : ''}>Adjustment</option>
            <option value="Reclassification" ${task.category === 'Reclassification' ? 'selected' : ''}>Reclassification</option>
            <option value="Investigation" ${task.category === 'Investigation' ? 'selected' : ''}>Investigation</option>
            <option value="Other" ${task.category === 'Other' ? 'selected' : ''}>Other</option>
          </select>
        </div>

        <div>
          <label style="display:block;font-size:12px;font-weight:600;color:#374151;margin-bottom:4px">P&amp;L Line</label>
          <select id="mecTaskPnlLine" ${fs}>
            <option value="">— Select P&amp;L Line —</option>
            ${pnlOptions}
          </select>
        </div>
        <div>
          <label style="display:block;font-size:12px;font-weight:600;color:#374151;margin-bottom:4px">Responsible</label>
          <select id="mecTaskResponsible" ${fs}>
            <option value="">— Select Employee —</option>
            ${empOptions}
          </select>
        </div>

        <div>
          <label style="display:block;font-size:12px;font-weight:600;color:#374151;margin-bottom:4px">Date Detected</label>
          <input id="mecTaskDateDetected" type="date" ${fs} value="${_escAttr(task.date_detected || today)}">
        </div>
        <div>
          <label style="display:block;font-size:12px;font-weight:600;color:#374151;margin-bottom:4px">Date Resolved</label>
          <input id="mecTaskDateResolved" type="date" ${fs} value="${_escAttr(task.date_resolved || '')}">
        </div>

      </div>
      <div style="display:flex;gap:8px;margin-top:16px">
        <button class="btn btn-primary" onclick="MonthEndClosingPage.saveTaskForm()">${isEdit ? 'Update Task' : 'Add Task'}</button>
        <button class="btn" onclick="MonthEndClosingPage.cancelForm()" style="padding:8px 16px;border:1px solid #D1D5DB;border-radius:6px;background:#fff;cursor:pointer;font-size:13px;color:#374151">Cancel</button>
      </div>
    </div>`;
  }

  /* ── Variance Analysis section (chart + commentary) ─────────────────── */

  function _renderVarianceAnalysis(displayMonth, displayYear) {
    const rows = _pnlData.rows || [];
    if (rows.length === 0) return '';
    const priorYear = _pnlData.prior_year || (displayYear - 1);

    let html = '';

    html += `<div style="display:flex;align-items:center;gap:8px;margin-bottom:16px">
      <h2 style="margin:0;font-size:18px;font-weight:700;color:#1B3A5C">Variance Analysis</h2>
      <span style="font-size:12px;color:#6B7280">${displayMonth} ${displayYear} vs ${displayMonth} ${priorYear}</span>
    </div>`;

    html += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-bottom:28px">`;

    // Left: chart container
    html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:16px;min-height:320px">
      <div style="font-size:13px;font-weight:700;color:#1B3A5C;margin-bottom:8px">Key P&L Variances vs Prior Year</div>
      <div id="mecVarianceChart" style="width:100%;height:280px"></div>
    </div>`;

    // Right: quick analysis card
    html += _buildQuickAnalysis(rows);

    html += `</div>`;
    return html;
  }

  function _buildQuickAnalysis(rows) {
    // Gather key metrics
    const m = {};
    rows.forEach(r => { m[r.key] = r; });

    const items = [];

    // Helper: build top-80%-of-variance driver HTML from a detail array
    function _driversHtml(detailArr, totalVar, isExpense) {
      const filtered = (detailArr || []).filter(d => d.var_py !== 0);
      if (filtered.length === 0 || totalVar === 0) return '';
      const sorted = filtered.slice().sort((a, b) => Math.abs(b.var_py) - Math.abs(a.var_py));
      const threshold = Math.abs(totalVar) * 0.80;
      let cumulative = 0;
      const drivers = [];
      for (const d of sorted) {
        drivers.push(d);
        cumulative += Math.abs(d.var_py);
        if (cumulative >= threshold) break;
      }
      if (drivers.length === 0) return '';
      let html = '<div style="margin-top:6px;padding-top:6px;border-top:1px solid #E5E7EB">' +
        '<div style="font-size:10px;font-weight:600;color:#6B7280;margin-bottom:4px">Key drivers (top 80% of variance):</div>';
      drivers.forEach(d => {
        const favorable = isExpense ? (d.var_py < 0) : (d.var_py > 0);
        const dColor = favorable ? '#059669' : '#DC2626';
        const dIcon = d.var_py > 0 ? '&#9650;' : '&#9660;';
        const sign = d.var_py > 0 ? '+' : '';
        const pctStr = d.var_py_pct ? ` (${sign}${d.var_py_pct.toFixed(1)}%)` : '';
        html += `<div style="display:flex;align-items:center;gap:4px;padding:2px 0;font-size:10px">
          <span style="color:${dColor};font-size:9px;width:10px">${dIcon}</span>
          <span style="color:#374151;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${d.display_label}</span>
          <span style="color:${dColor};font-weight:600;white-space:nowrap">${sign}${_fmtVal(Math.abs(d.var_py))}${pctStr}</span>
        </div>`;
      });
      html += '</div>';
      return html;
    }

    // Revenue — with sub-LOB drivers
    const rev = m.revenue || {};
    if (rev.actual && rev.prior_year) {
      const dir = rev.var_py > 0 ? 'increased' : 'decreased';
      const icon = rev.var_py > 0 ? '&#9650;' : '&#9660;';
      const color = rev.var_py > 0 ? '#059669' : '#DC2626';
      const subHtml = _driversHtml(rev.detail, rev.var_py, false);
      items.push({
        icon, color, title: 'Revenue',
        text: `Revenue ${dir} by ${_fmtVal(Math.abs(rev.var_py))} (${Math.abs(rev.var_py_pct).toFixed(1)}%) to ${_fmtVal(rev.actual)} from ${_fmtVal(rev.prior_year)} in the prior year.` + subHtml,
        severity: Math.abs(rev.var_py_pct) > 10 ? 'high' : 'normal',
      });
    }

    // Gross Margin
    const gm = m.gross_margin_pct || {};
    if (gm.actual && gm.prior_year) {
      const dir = gm.var_py > 0 ? 'improved' : 'contracted';
      const color = gm.var_py > 0 ? '#059669' : '#DC2626';
      items.push({
        icon: gm.var_py > 0 ? '&#9650;' : '&#9660;', color, title: 'Gross Margin',
        text: `Gross margin ${dir} by ${Math.abs(gm.var_py).toFixed(1)} percentage points to ${gm.actual.toFixed(1)}% from ${gm.prior_year.toFixed(1)}%.`,
        severity: Math.abs(gm.var_py) > 3 ? 'high' : 'normal',
      });
    }

    // COGS — with account-level drivers (merge transportation + warehouse detail)
    const cogs = m.total_cogs || {};
    if (cogs.actual && cogs.prior_year) {
      const dir = cogs.var_py > 0 ? 'increased' : 'decreased';
      const favorable = cogs.var_py < 0;
      const color = favorable ? '#059669' : '#DC2626';
      const cogsDetail = [
        ...((m.cogs_transportation || {}).detail || []),
        ...((m.cogs_warehouse || {}).detail || []),
      ];
      const subHtml = _driversHtml(cogsDetail, cogs.var_py, true);
      items.push({
        icon: favorable ? '&#9660;' : '&#9650;', color, title: 'Cost of Goods Sold',
        text: `COGS ${dir} by ${_fmtVal(Math.abs(cogs.var_py))} (${Math.abs(cogs.var_py_pct).toFixed(1)}%). ` +
              (favorable ? 'Cost efficiency improved.' : 'Cost pressure may require attention.') + subHtml,
        severity: Math.abs(cogs.var_py_pct) > 10 ? 'high' : 'normal',
      });
    }

    // OPEX — with account-level drivers
    const opex = m.opex || {};
    if (opex.actual && opex.prior_year) {
      const dir = opex.var_py > 0 ? 'increased' : 'decreased';
      const favorable = opex.var_py < 0;
      const color = favorable ? '#059669' : '#DC2626';
      const subHtml = _driversHtml(opex.detail, opex.var_py, true);
      items.push({
        icon: favorable ? '&#9660;' : '&#9650;', color, title: 'Operating Expenses',
        text: `OPEX ${dir} by ${_fmtVal(Math.abs(opex.var_py))} (${Math.abs(opex.var_py_pct).toFixed(1)}%). ` +
              (favorable ? 'Spending discipline maintained.' : 'Review discretionary spending.') + subHtml,
        severity: Math.abs(opex.var_py_pct) > 10 ? 'high' : 'normal',
      });
    }

    // Net Income
    const ni = m.net_income || {};
    if (ni.actual && ni.prior_year) {
      const dir = ni.var_py > 0 ? 'grew' : 'declined';
      const color = ni.var_py > 0 ? '#059669' : '#DC2626';
      items.push({
        icon: ni.var_py > 0 ? '&#9650;' : '&#9660;', color, title: 'Net Income',
        text: `Net income ${dir} by ${_fmtVal(Math.abs(ni.var_py))} (${Math.abs(ni.var_py_pct).toFixed(1)}%) to ${_fmtVal(ni.actual)}.`,
        severity: Math.abs(ni.var_py_pct) > 15 ? 'high' : 'normal',
      });
    }

    // EBITDA
    const ebitda = m.ebitda || {};
    if (ebitda.actual && ebitda.prior_year) {
      const dir = ebitda.var_py > 0 ? 'improved' : 'declined';
      const color = ebitda.var_py > 0 ? '#059669' : '#DC2626';
      items.push({
        icon: ebitda.var_py > 0 ? '&#9650;' : '&#9660;', color, title: 'EBITDA',
        text: `EBITDA ${dir} by ${_fmtVal(Math.abs(ebitda.var_py))} (${Math.abs(ebitda.var_py_pct).toFixed(1)}%) to ${_fmtVal(ebitda.actual)}.`,
        severity: Math.abs(ebitda.var_py_pct) > 15 ? 'high' : 'normal',
      });
    }

    // Build card HTML
    let html = `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:20px;display:flex;flex-direction:column">`;
    html += `<div style="font-size:13px;font-weight:700;color:#1B3A5C;margin-bottom:12px">Quick Analysis</div>`;

    if (items.length === 0) {
      html += `<div style="color:#6B7280;font-size:12px;padding:20px;text-align:center">No variance data available for analysis.</div>`;
    } else {
      items.forEach(item => {
        const border = item.severity === 'high' ? `border-left:3px solid ${item.color}` : `border-left:3px solid #E5E7EB`;
        html += `<div style="padding:8px 12px;margin-bottom:8px;background:#FAFBFC;border-radius:6px;${border}">
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:3px">
            <span style="color:${item.color};font-size:11px">${item.icon}</span>
            <span style="font-size:12px;font-weight:700;color:#1F2937">${item.title}</span>
          </div>
          <div style="font-size:11px;color:#4B5563;line-height:1.4">${item.text}</div>
        </div>`;
      });
    }

    html += `</div>`;
    return html;
  }

  function _renderVarianceChart() {
    const el = document.getElementById('mecVarianceChart');
    if (!el) return;
    const rows = _pnlData.rows || [];
    if (rows.length === 0) return;

    // Select key P&L lines for the chart
    const chartKeys = [
      { key: 'revenue',             label: 'Revenue' },
      { key: 'cogs_transportation', label: 'COGS Transport.' },
      { key: 'cogs_warehouse',      label: 'COGS Warehouse' },
      { key: 'gross_profit',        label: 'Gross Profit' },
      { key: 'opex',                label: 'Operating Exp.' },
      { key: 'ebitda',              label: 'EBITDA' },
      { key: 'net_income',          label: 'Net Income' },
    ];

    const expenseKeys = new Set(['total_cogs','cogs_transportation','cogs_warehouse',
      'warehouse_rental','warehouse_salaries','opex','prof_fees_lp','opex_ex_prof_lp',
      'depreciation','other_expenses']);

    const m = {};
    rows.forEach(r => { m[r.key] = r; });

    const labels = [];
    const values = [];
    const colors = [];
    const hoverTexts = [];

    chartKeys.forEach(ck => {
      const r = m[ck.key];
      if (!r || (r.var_py === 0 && r.actual === 0)) return;
      const v = r.var_py || 0;
      const favorable = expenseKeys.has(ck.key) ? (v < 0) : (v > 0);
      labels.push(ck.label);
      values.push(v);
      colors.push(favorable ? '#10B981' : '#EF4444');
      const pct = r.var_py_pct || 0;
      const sign = v >= 0 ? '+' : '';
      hoverTexts.push(
        `<b>${ck.label}</b><br>` +
        `Variance: ${sign}$${Math.abs(v).toLocaleString()}<br>` +
        `Change: ${sign}${pct.toFixed(1)}%<br>` +
        `Actual: $${(r.actual || 0).toLocaleString()}<br>` +
        `Prior Year: $${(r.prior_year || 0).toLocaleString()}`
      );
    });

    if (labels.length === 0) return;

    const trace = {
      y: labels.reverse(),
      x: values.reverse(),
      type: 'bar',
      orientation: 'h',
      marker: {
        color: colors.reverse(),
        line: { width: 0 },
      },
      text: values.map(v => {
        const sign = v >= 0 ? '+' : '';
        const abs = Math.abs(v);
        return abs >= 1000000 ? `${sign}$${(v/1000000).toFixed(1)}M`
             : abs >= 1000 ? `${sign}$${(v/1000).toFixed(0)}K`
             : `${sign}$${v.toFixed(0)}`;
      }),
      textposition: 'outside',
      textfont: { family: 'DM Sans, system-ui, sans-serif', size: 11 },
      hovertext: hoverTexts.reverse(),
      hoverinfo: 'text',
      cliponaxis: false,
    };

    const layout = {
      font: { family: 'DM Sans, system-ui, sans-serif', color: '#1F2937' },
      paper_bgcolor: 'transparent',
      plot_bgcolor: 'transparent',
      margin: { t: 5, r: 80, b: 30, l: 110 },
      xaxis: {
        gridcolor: '#F3F4F6',
        linecolor: '#E5E7EB',
        tickfont: { size: 10 },
        zeroline: true,
        zerolinecolor: '#1B3A5C',
        zerolinewidth: 1.5,
        tickformat: '$,.0f',
      },
      yaxis: {
        gridcolor: 'transparent',
        linecolor: 'transparent',
        tickfont: { size: 11 },
      },
      bargap: 0.25,
      shapes: [{
        type: 'line', x0: 0, x1: 0,
        y0: -0.5, y1: labels.length - 0.5,
        yref: 'y',
        line: { color: '#1B3A5C', width: 1.5, dash: 'dot' },
      }],
    };

    const config = {
      displaylogo: false,
      modeBarButtonsToRemove: ['select2d', 'lasso2d', 'autoScale2d'],
      responsive: true,
    };

    Plotly.react('mecVarianceChart', [trace], layout, config);
  }

  /* ── Sub-LOB Revenue Comparison Table (grouped by LOB, w/ subtotals) ── */

  // Variance highlight thresholds (absolute $ amounts)
  const VAR_GREEN_THRESHOLD = 40000;   // favorable >= +$40k → green cell
  const VAR_RED_THRESHOLD   = 30000;   // unfavorable >= $30k drop → red cell

  function _renderSubLobAnalysis(displayMonth, displayYear) {
    const rows = _pnlData.rows || [];
    const revRow = rows.find(r => r.key === 'revenue');
    const detail = ((revRow && revRow.detail) || [])
      .filter(d => (d.actual || 0) !== 0 || (d.prior_year || 0) !== 0
                || (d.ytd_actual || 0) !== 0 || (d.ytd_prior_year || 0) !== 0);
    if (detail.length === 0) return '';

    const priorYear = _pnlData.prior_year || (displayYear - 1);
    const ytdLabel = _pnlData.ytd_label || `Jan–${displayMonth}`;

    // Group by main_lob; keep insertion order by first-seen
    const groups = new Map();   // main_lob -> { items: [], subtotals }
    detail.forEach(d => {
      const lob = d.main_lob || 'Other';
      if (!groups.has(lob)) {
        groups.set(lob, {
          items: [],
          act:0, py:0, var:0, yact:0, ypy:0, yvar:0,
        });
      }
      const g = groups.get(lob);
      g.items.push(d);
      g.act  += d.actual         || 0;
      g.py   += d.prior_year     || 0;
      g.var  += d.var_py         || 0;
      g.yact += d.ytd_actual     || 0;
      g.ypy  += d.ytd_prior_year || 0;
      g.yvar += d.ytd_var_py     || 0;
    });

    // Sort groups by YTD actual descending; sort items within group
    const sortedGroups = [...groups.entries()]
      .sort((a, b) => Math.abs(b[1].yact) - Math.abs(a[1].yact));
    sortedGroups.forEach(([, g]) => {
      g.items.sort((a, b) => Math.abs(b.ytd_actual || 0) - Math.abs(a.ytd_actual || 0));
    });

    // Grand total
    const grand = sortedGroups.reduce((acc, [, g]) => {
      acc.act += g.act;   acc.py  += g.py;   acc.var  += g.var;
      acc.yact+= g.yact;  acc.ypy += g.ypy;  acc.yvar += g.yvar;
      return acc;
    }, { act:0, py:0, var:0, yact:0, ypy:0, yvar:0 });
    const grandVarPct  = grand.py  ? (grand.var  / Math.abs(grand.py))  * 100 : 0;
    const grandYvarPct = grand.ypy ? (grand.yvar / Math.abs(grand.ypy)) * 100 : 0;

    let html = '';
    html += `<div style="display:flex;align-items:center;gap:8px;margin-bottom:16px;margin-top:8px">
      <h2 style="margin:0;font-size:18px;font-weight:700;color:#1B3A5C">Income by Line of Business — Variance Highlights</h2>
      <span style="font-size:12px;color:#6B7280">${displayYear} vs ${priorYear} — Monthly &amp; YTD</span>
    </div>`;

    html += `<div style="background:#fff;border-radius:8px;border:1px solid #E5E7EB;overflow-x:auto;margin-bottom:8px">`;
    html += `<table style="width:100%;border-collapse:collapse;font-size:12px;min-width:900px">
      <thead>
        <tr style="background:#1B3A5C;color:#fff">
          <th rowspan="2" style="padding:10px 12px;text-align:left;font-weight:600;min-width:240px;border-right:1px solid #2d5a8c">LOB / Sub-LOB</th>
          <th colspan="4" style="padding:8px 12px;text-align:center;font-weight:700;border-bottom:1px solid #2d5a8c;border-right:1px solid #2d5a8c">${displayMonth} ${displayYear} (Month)</th>
          <th colspan="4" style="padding:8px 12px;text-align:center;font-weight:700;border-bottom:1px solid #2d5a8c">${ytdLabel} ${displayYear} (YTD)</th>
        </tr>
        <tr style="background:#24476e;color:#d1dce8">
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px">Actual</th>
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px">${priorYear}</th>
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px">Var $</th>
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px;border-right:1px solid #2d5a8c">Var %</th>
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px">Actual</th>
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px">${priorYear}</th>
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px">Var $</th>
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px">Var %</th>
        </tr>
      </thead>
      <tbody>`;

    sortedGroups.forEach(([lob, g]) => {
      // LOB header row
      html += `<tr style="background:#EFF4FA;border-top:2px solid #2E75B6">
        <td colspan="9" style="padding:8px 12px;font-weight:700;color:#1B3A5C;font-size:12px;letter-spacing:.3px;text-transform:uppercase">${_esc(lob)}</td>
      </tr>`;

      // Sub-LOB rows
      g.items.forEach(d => {
        const monthCellBg = _varHighlightBg(d.var_py);
        const ytdCellBg   = _varHighlightBg(d.ytd_var_py);
        // Strip "{LOB} — " prefix from the display_label for cleaner indented look
        let lbl = d.display_label || d.sub_lob || '';
        const prefix = `${lob} — `;
        if (lbl.startsWith(prefix)) lbl = lbl.slice(prefix.length);

        html += `<tr style="border-bottom:1px solid #F3F4F6">
          <td style="padding:7px 12px 7px 28px;color:#1F2937;border-right:1px solid #F3F4F6">${_esc(lbl)}</td>
          <td style="padding:7px 10px;text-align:right;color:#2E75B6;${monthCellBg}">${_fmtVal(d.actual)}</td>
          <td style="padding:7px 10px;text-align:right;color:#6B7280;${monthCellBg}">${_fmtVal(d.prior_year)}</td>
          <td style="padding:7px 10px;text-align:right;${_revVarStyle(d.var_py)};${monthCellBg}">${_fmtSignedDollars(d.var_py)}</td>
          <td style="padding:7px 10px;text-align:right;border-right:1px solid #F3F4F6;${_revVarStyle(d.var_py)};${monthCellBg}">${_fmtSignedPct(d.var_py_pct)}</td>
          <td style="padding:7px 10px;text-align:right;color:#2E75B6;${ytdCellBg}">${_fmtVal(d.ytd_actual)}</td>
          <td style="padding:7px 10px;text-align:right;color:#6B7280;${ytdCellBg}">${_fmtVal(d.ytd_prior_year)}</td>
          <td style="padding:7px 10px;text-align:right;${_revVarStyle(d.ytd_var_py)};${ytdCellBg}">${_fmtSignedDollars(d.ytd_var_py)}</td>
          <td style="padding:7px 10px;text-align:right;${_revVarStyle(d.ytd_var_py)};${ytdCellBg}">${_fmtSignedPct(d.ytd_var_py_pct)}</td>
        </tr>`;
      });

      // LOB subtotal row
      const subVarPct  = g.py  ? (g.var  / Math.abs(g.py))  * 100 : 0;
      const subYvarPct = g.ypy ? (g.yvar / Math.abs(g.ypy)) * 100 : 0;
      const stMonthBg = _varHighlightBg(g.var);
      const stYtdBg   = _varHighlightBg(g.yvar);
      html += `<tr style="background:#F0F4F8;border-top:1px solid #B6C7D8;font-weight:700">
        <td style="padding:8px 12px 8px 16px;color:#1B3A5C;border-right:1px solid #E5E7EB">Subtotal — ${_esc(lob)}</td>
        <td style="padding:8px 10px;text-align:right;color:#1B3A5C;${stMonthBg}">${_fmtVal(g.act)}</td>
        <td style="padding:8px 10px;text-align:right;color:#1B3A5C;${stMonthBg}">${_fmtVal(g.py)}</td>
        <td style="padding:8px 10px;text-align:right;${_revVarStyle(g.var)};${stMonthBg}">${_fmtSignedDollars(g.var)}</td>
        <td style="padding:8px 10px;text-align:right;border-right:1px solid #E5E7EB;${_revVarStyle(g.var)};${stMonthBg}">${_fmtSignedPct(subVarPct)}</td>
        <td style="padding:8px 10px;text-align:right;color:#1B3A5C;${stYtdBg}">${_fmtVal(g.yact)}</td>
        <td style="padding:8px 10px;text-align:right;color:#1B3A5C;${stYtdBg}">${_fmtVal(g.ypy)}</td>
        <td style="padding:8px 10px;text-align:right;${_revVarStyle(g.yvar)};${stYtdBg}">${_fmtSignedDollars(g.yvar)}</td>
        <td style="padding:8px 10px;text-align:right;${_revVarStyle(g.yvar)};${stYtdBg}">${_fmtSignedPct(subYvarPct)}</td>
      </tr>`;
    });

    // Grand total
    html += `<tr style="background:#1B3A5C;color:#fff;border-top:2px solid #1B3A5C;font-weight:700">
      <td style="padding:10px 12px;border-right:1px solid #2d5a8c">Total Revenue</td>
      <td style="padding:10px;text-align:right">${_fmtVal(grand.act)}</td>
      <td style="padding:10px;text-align:right;color:#d1dce8">${_fmtVal(grand.py)}</td>
      <td style="padding:10px;text-align:right;color:${grand.var >= 0 ? '#86EFAC' : '#FCA5A5'}">${_fmtSignedDollars(grand.var)}</td>
      <td style="padding:10px;text-align:right;border-right:1px solid #2d5a8c;color:${grand.var >= 0 ? '#86EFAC' : '#FCA5A5'}">${_fmtSignedPct(grandVarPct)}</td>
      <td style="padding:10px;text-align:right">${_fmtVal(grand.yact)}</td>
      <td style="padding:10px;text-align:right;color:#d1dce8">${_fmtVal(grand.ypy)}</td>
      <td style="padding:10px;text-align:right;color:${grand.yvar >= 0 ? '#86EFAC' : '#FCA5A5'}">${_fmtSignedDollars(grand.yvar)}</td>
      <td style="padding:10px;text-align:right;color:${grand.yvar >= 0 ? '#86EFAC' : '#FCA5A5'}">${_fmtSignedPct(grandYvarPct)}</td>
    </tr>`;

    html += `</tbody></table></div>`;

    // Legend
    html += `<div style="display:flex;gap:16px;margin-top:6px;margin-bottom:16px;font-size:11px;color:#6B7280;flex-wrap:wrap">
      <span><span style="display:inline-block;width:14px;height:10px;border-radius:2px;background:#D1FAE5;border:1px solid #10B981;margin-right:4px"></span>Favorable variance ≥ +$${(VAR_GREEN_THRESHOLD/1000).toFixed(0)}k</span>
      <span><span style="display:inline-block;width:14px;height:10px;border-radius:2px;background:#FEE2E2;border:1px solid #DC2626;margin-right:4px"></span>Unfavorable variance ≥ −$${(VAR_RED_THRESHOLD/1000).toFixed(0)}k</span>
    </div>`;

    // Written summary
    html += _renderSalesVarianceSummary(sortedGroups, grand, displayMonth, displayYear, priorYear, ytdLabel);

    return html;
  }

  // Color cell background only when variance crosses the user-specified thresholds
  function _varHighlightBg(v) {
    if (v ===  null || v === undefined || isNaN(v)) return '';
    if (v >=  VAR_GREEN_THRESHOLD) return 'background:#D1FAE5;';   // favorable
    if (v <= -VAR_RED_THRESHOLD)   return 'background:#FEE2E2;';   // unfavorable
    return '';
  }

  // Revenue is income — positive variance is favorable (green), negative is unfavorable (red)
  function _revVarStyle(v) {
    if (!v) return 'color:#9CA3AF';
    return v > 0 ? 'color:#059669;font-weight:600' : 'color:#DC2626;font-weight:600';
  }

  function _fmtSignedDollars(v) {
    if (!v) return '—';
    const abs = Math.abs(v);
    const sign = v > 0 ? '+' : '−';
    return `${sign}$${abs.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  }

  function _fmtSignedPct(v) {
    if (!v) return '—';
    const sign = v > 0 ? '+' : '';
    return `${sign}${v.toFixed(1)}%`;
  }

  /* ── Sales variance written summary ───────────────────────────────── */

  function _renderSalesVarianceSummary(sortedGroups, grand, displayMonth, displayYear, priorYear, ytdLabel) {
    // Flatten all sub-LOB items for ranking
    const flat = [];
    sortedGroups.forEach(([lob, g]) => {
      g.items.forEach(it => flat.push({ ...it, _lob: lob }));
    });

    // Top movers (monthly + YTD), respecting the highlight thresholds
    const monthGains = flat.filter(d => (d.var_py     || 0) >=  VAR_GREEN_THRESHOLD)
                           .sort((a, b) => b.var_py - a.var_py).slice(0, 3);
    const monthLoss  = flat.filter(d => (d.var_py     || 0) <= -VAR_RED_THRESHOLD)
                           .sort((a, b) => a.var_py - b.var_py).slice(0, 3);
    const ytdGains   = flat.filter(d => (d.ytd_var_py || 0) >=  VAR_GREEN_THRESHOLD)
                           .sort((a, b) => b.ytd_var_py - a.ytd_var_py).slice(0, 3);
    const ytdLoss    = flat.filter(d => (d.ytd_var_py || 0) <= -VAR_RED_THRESHOLD)
                           .sort((a, b) => a.ytd_var_py - b.ytd_var_py).slice(0, 3);

    const lobRank = sortedGroups.slice().sort((a, b) => b[1].yvar - a[1].yvar);
    const topLob  = lobRank[0];
    const botLob  = lobRank[lobRank.length - 1];

    const grandMonthDir = grand.var  >= 0 ? 'up' : 'down';
    const grandYtdDir   = grand.yvar >= 0 ? 'up' : 'down';
    const grandVarPct   = grand.py   ? (grand.var  / Math.abs(grand.py))   * 100 : 0;
    const grandYvarPct  = grand.ypy  ? (grand.yvar / Math.abs(grand.ypy))  * 100 : 0;

    const li = arr => arr.length === 0
      ? '<li style="color:#9CA3AF;font-style:italic">None above the threshold.</li>'
      : arr.map(d => {
          const sign = d.ytd_var_py !== undefined ? '' : '';
          const lblBits = (d._lob && d.sub_lob && d.sub_lob !== d._lob)
            ? `<span style="color:#6B7280">${_esc(d._lob)} — </span>${_esc(d.sub_lob)}`
            : _esc(d.display_label || '');
          const v = d._varCtx === 'ytd' ? d.ytd_var_py : d.var_py;
          const pct = d._varCtx === 'ytd' ? d.ytd_var_py_pct : d.var_py_pct;
          const color = v >= 0 ? '#059669' : '#DC2626';
          return `<li style="margin:3px 0">${lblBits}: <span style="color:${color};font-weight:600">${_fmtSignedDollars(v)}${pct ? ` (${_fmtSignedPct(pct)})` : ''}</span></li>`;
        }).join('');

    // Tag with context to drive correct field lookup
    monthGains.forEach(d => d._varCtx = 'month');
    monthLoss.forEach(d => d._varCtx = 'month');
    ytdGains.forEach(d => d._varCtx = 'ytd');
    ytdLoss.forEach(d => d._varCtx = 'ytd');

    let html = `<div style="background:#F9FAFB;border:1px solid #E5E7EB;border-radius:10px;padding:18px 22px;margin-bottom:28px">
      <div style="font-size:14px;font-weight:700;color:#1B3A5C;margin-bottom:10px">Sales Variance Summary</div>
      <div style="font-size:13px;color:#374151;line-height:1.55;margin-bottom:14px">
        <b>${displayMonth} ${displayYear}</b> revenue is <b style="color:${grand.var >= 0 ? '#059669' : '#DC2626'}">${_fmtSignedDollars(grand.var)} (${_fmtSignedPct(grandVarPct)})</b>
        ${grandMonthDir === 'up' ? 'ahead of' : 'behind'} ${displayMonth} ${priorYear}.
        On a <b>${ytdLabel} ${displayYear}</b> basis, revenue is <b style="color:${grand.yvar >= 0 ? '#059669' : '#DC2626'}">${_fmtSignedDollars(grand.yvar)} (${_fmtSignedPct(grandYvarPct)})</b>
        ${grandYtdDir === 'up' ? 'ahead of' : 'behind'} prior year.
        ${topLob ? `Largest YTD growth driver: <b>${_esc(topLob[0])}</b> (${_fmtSignedDollars(topLob[1].yvar)}).` : ''}
        ${botLob && botLob !== topLob && botLob[1].yvar < 0 ? ` Largest YTD decline: <b>${_esc(botLob[0])}</b> (${_fmtSignedDollars(botLob[1].yvar)}).` : ''}
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:18px">
        <div>
          <div style="font-size:12px;font-weight:700;color:#1B3A5C;margin-bottom:4px">${displayMonth} ${displayYear} — Monthly Movers</div>
          <div style="font-size:11px;color:#059669;font-weight:600;margin-top:6px">Favorable (≥ +$${(VAR_GREEN_THRESHOLD/1000).toFixed(0)}k)</div>
          <ul style="font-size:12px;color:#374151;margin:2px 0 6px;padding-left:18px">${li(monthGains)}</ul>
          <div style="font-size:11px;color:#DC2626;font-weight:600;margin-top:4px">Unfavorable (≥ −$${(VAR_RED_THRESHOLD/1000).toFixed(0)}k)</div>
          <ul style="font-size:12px;color:#374151;margin:2px 0 0;padding-left:18px">${li(monthLoss)}</ul>
        </div>
        <div>
          <div style="font-size:12px;font-weight:700;color:#1B3A5C;margin-bottom:4px">${ytdLabel} ${displayYear} — YTD Movers</div>
          <div style="font-size:11px;color:#059669;font-weight:600;margin-top:6px">Favorable (≥ +$${(VAR_GREEN_THRESHOLD/1000).toFixed(0)}k)</div>
          <ul style="font-size:12px;color:#374151;margin:2px 0 6px;padding-left:18px">${li(ytdGains)}</ul>
          <div style="font-size:11px;color:#DC2626;font-weight:600;margin-top:4px">Unfavorable (≥ −$${(VAR_RED_THRESHOLD/1000).toFixed(0)}k)</div>
          <ul style="font-size:12px;color:#374151;margin:2px 0 0;padding-left:18px">${li(ytdLoss)}</ul>
        </div>
      </div>
    </div>`;

    return html;
  }

  /* ── COGS Variance Analysis (grouped by Transportation / Warehouse) ── */

  function _renderCogsVariance(displayMonth, displayYear) {
    const rows = _pnlData.rows || [];
    const trRow = rows.find(r => r.key === 'cogs_transportation');
    const whRow = rows.find(r => r.key === 'cogs_warehouse');
    if (!trRow && !whRow) return '';

    // Roll up small expense lines (YTD actual under $10K) per group into a
    // single "Other Expenses (N)" row so the table stays focused.
    const SMALL_THRESHOLD = 10000;
    function _rollupSmall(items) {
      const big   = items.filter(d => Math.abs(d.ytd_actual || 0) >= SMALL_THRESHOLD);
      const small = items.filter(d => Math.abs(d.ytd_actual || 0) <  SMALL_THRESHOLD);
      if (small.length === 0) return big;
      const agg = small.reduce((acc, d) => {
        acc.actual         += d.actual         || 0;
        acc.prior_year     += d.prior_year     || 0;
        acc.var_py         += d.var_py         || 0;
        acc.ytd_actual     += d.ytd_actual     || 0;
        acc.ytd_prior_year += d.ytd_prior_year || 0;
        acc.ytd_var_py     += d.ytd_var_py     || 0;
        return acc;
      }, { actual:0, prior_year:0, var_py:0,
           ytd_actual:0, ytd_prior_year:0, ytd_var_py:0 });
      agg.var_py_pct     = agg.prior_year     ? (agg.var_py     / Math.abs(agg.prior_year))     * 100 : 0;
      agg.ytd_var_py_pct = agg.ytd_prior_year ? (agg.ytd_var_py / Math.abs(agg.ytd_prior_year)) * 100 : 0;
      agg.display_label  = `Other Expenses (${small.length} accounts < $${(SMALL_THRESHOLD/1000).toFixed(0)}K YTD)`;
      return [...big, agg];
    }

    const groups = [
      { label: 'Transportation', items: _rollupSmall((trRow && trRow.detail) || []) },
      { label: 'Warehouse',      items: _rollupSmall((whRow && whRow.detail) || []) },
    ].filter(g => g.items.some(d => (d.actual||0) || (d.prior_year||0)
                                 || (d.ytd_actual||0) || (d.ytd_prior_year||0)));
    if (groups.length === 0) return '';

    const priorYear = _pnlData.prior_year || (displayYear - 1);
    const ytdLabel  = _pnlData.ytd_label  || `Jan–${displayMonth}`;

    return _renderCostVarianceTable({
      title: 'COGS Variance Analysis',
      idPrefix: 'cogs',
      isExpense: true,
      groups,
      displayMonth, displayYear, priorYear, ytdLabel,
      summaryNoun: 'COGS account',
    });
  }

  /* ── Operating Expenses Variance Analysis ──────────────────────────── */

  function _renderOpexVariance(displayMonth, displayYear) {
    const rows = _pnlData.rows || [];
    const opexRow = rows.find(r => r.key === 'opex');
    if (!opexRow || !opexRow.detail || opexRow.detail.length === 0) return '';

    // Roll up small expense lines (YTD actual under $10K) into a single
    // "Other Expenses" line so the table stays focused on material items.
    const SMALL_THRESHOLD = 10000;
    const big   = opexRow.detail.filter(d => Math.abs(d.ytd_actual || 0) >= SMALL_THRESHOLD);
    const small = opexRow.detail.filter(d => Math.abs(d.ytd_actual || 0) <  SMALL_THRESHOLD);
    let items = big;
    if (small.length > 0) {
      const agg = small.reduce((acc, d) => {
        acc.actual         += d.actual         || 0;
        acc.prior_year     += d.prior_year     || 0;
        acc.var_py         += d.var_py         || 0;
        acc.ytd_actual     += d.ytd_actual     || 0;
        acc.ytd_prior_year += d.ytd_prior_year || 0;
        acc.ytd_var_py     += d.ytd_var_py     || 0;
        return acc;
      }, { actual:0, prior_year:0, var_py:0,
           ytd_actual:0, ytd_prior_year:0, ytd_var_py:0 });
      agg.var_py_pct     = agg.prior_year     ? (agg.var_py     / Math.abs(agg.prior_year))     * 100 : 0;
      agg.ytd_var_py_pct = agg.ytd_prior_year ? (agg.ytd_var_py / Math.abs(agg.ytd_prior_year)) * 100 : 0;
      agg.display_label  = `Other Expenses (${small.length} accounts < $${(SMALL_THRESHOLD/1000).toFixed(0)}K YTD)`;
      items = [...big, agg];
    }

    const groups = [{ label: 'Operating Expenses', items }];
    const priorYear = _pnlData.prior_year || (displayYear - 1);
    const ytdLabel  = _pnlData.ytd_label  || `Jan–${displayMonth}`;

    return _renderCostVarianceTable({
      title: 'Operating Expenses Variance Analysis',
      idPrefix: 'opex',
      isExpense: true,
      groups,
      displayMonth, displayYear, priorYear, ytdLabel,
      summaryNoun: 'expense account',
    });
  }

  /* ── Shared cost-variance table renderer ───────────────────────────── */

  function _renderCostVarianceTable(opts) {
    const { title, isExpense, groups, displayMonth, displayYear,
            priorYear, ytdLabel, summaryNoun } = opts;

    // Filter zero-only rows; sort items within each group by YTD actual desc
    groups.forEach(g => {
      g.items = g.items
        .filter(d => (d.actual||0) || (d.prior_year||0) || (d.ytd_actual||0) || (d.ytd_prior_year||0))
        .slice()
        .sort((a, b) => Math.abs(b.ytd_actual || 0) - Math.abs(a.ytd_actual || 0));
    });

    // Per-group subtotals
    groups.forEach(g => {
      g.act=0; g.py=0; g.var=0; g.yact=0; g.ypy=0; g.yvar=0;
      g.items.forEach(d => {
        g.act  += d.actual         || 0;
        g.py   += d.prior_year     || 0;
        g.var  += d.var_py         || 0;
        g.yact += d.ytd_actual     || 0;
        g.ypy  += d.ytd_prior_year || 0;
        g.yvar += d.ytd_var_py     || 0;
      });
    });

    // Grand totals
    const grand = groups.reduce((acc, g) => {
      acc.act+=g.act; acc.py+=g.py; acc.var+=g.var;
      acc.yact+=g.yact; acc.ypy+=g.ypy; acc.yvar+=g.yvar;
      return acc;
    }, { act:0, py:0, var:0, yact:0, ypy:0, yvar:0 });
    const grandVarPct  = grand.py  ? (grand.var  / Math.abs(grand.py))  * 100 : 0;
    const grandYvarPct = grand.ypy ? (grand.yvar / Math.abs(grand.ypy)) * 100 : 0;

    let html = '';
    html += `<div style="display:flex;align-items:center;gap:8px;margin-bottom:16px;margin-top:8px">
      <h2 style="margin:0;font-size:18px;font-weight:700;color:#1B3A5C">${title}</h2>
      <span style="font-size:12px;color:#6B7280">${displayYear} vs ${priorYear} — Monthly &amp; YTD</span>
    </div>`;

    html += `<div style="background:#fff;border-radius:8px;border:1px solid #E5E7EB;overflow-x:auto;margin-bottom:8px">`;
    html += `<table style="width:100%;border-collapse:collapse;font-size:12px;min-width:900px">
      <thead>
        <tr style="background:#1B3A5C;color:#fff">
          <th rowspan="2" style="padding:10px 12px;text-align:left;font-weight:600;min-width:240px;border-right:1px solid #2d5a8c">Category / Account</th>
          <th colspan="4" style="padding:8px 12px;text-align:center;font-weight:700;border-bottom:1px solid #2d5a8c;border-right:1px solid #2d5a8c">${displayMonth} ${displayYear} (Month)</th>
          <th colspan="4" style="padding:8px 12px;text-align:center;font-weight:700;border-bottom:1px solid #2d5a8c">${ytdLabel} ${displayYear} (YTD)</th>
        </tr>
        <tr style="background:#24476e;color:#d1dce8">
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px">Actual</th>
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px">${priorYear}</th>
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px">Var $</th>
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px;border-right:1px solid #2d5a8c">Var %</th>
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px">Actual</th>
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px">${priorYear}</th>
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px">Var $</th>
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px">Var %</th>
        </tr>
      </thead>
      <tbody>`;

    const showGroupHeader = groups.length > 1;

    groups.forEach(g => {
      if (showGroupHeader) {
        html += `<tr style="background:#EFF4FA;border-top:2px solid #2E75B6">
          <td colspan="9" style="padding:8px 12px;font-weight:700;color:#1B3A5C;font-size:12px;letter-spacing:.3px;text-transform:uppercase">${_esc(g.label)}</td>
        </tr>`;
      }

      g.items.forEach(d => {
        const monthBg = _expVarHighlightBg(d.var_py,     isExpense);
        const ytdBg   = _expVarHighlightBg(d.ytd_var_py, isExpense);
        html += `<tr style="border-bottom:1px solid #F3F4F6">
          <td style="padding:7px 12px 7px ${showGroupHeader ? '28px' : '16px'};color:#1F2937;border-right:1px solid #F3F4F6">${_esc(d.display_label)}</td>
          <td style="padding:7px 10px;text-align:right;color:#374151;${monthBg}">${_fmtVal(d.actual)}</td>
          <td style="padding:7px 10px;text-align:right;color:#6B7280;${monthBg}">${_fmtVal(d.prior_year)}</td>
          <td style="padding:7px 10px;text-align:right;${_expVarStyle(d.var_py, isExpense)};${monthBg}">${_fmtSignedDollars(d.var_py)}</td>
          <td style="padding:7px 10px;text-align:right;border-right:1px solid #F3F4F6;${_expVarStyle(d.var_py, isExpense)};${monthBg}">${_fmtSignedPct(d.var_py_pct)}</td>
          <td style="padding:7px 10px;text-align:right;color:#374151;${ytdBg}">${_fmtVal(d.ytd_actual)}</td>
          <td style="padding:7px 10px;text-align:right;color:#6B7280;${ytdBg}">${_fmtVal(d.ytd_prior_year)}</td>
          <td style="padding:7px 10px;text-align:right;${_expVarStyle(d.ytd_var_py, isExpense)};${ytdBg}">${_fmtSignedDollars(d.ytd_var_py)}</td>
          <td style="padding:7px 10px;text-align:right;${_expVarStyle(d.ytd_var_py, isExpense)};${ytdBg}">${_fmtSignedPct(d.ytd_var_py_pct)}</td>
        </tr>`;
      });

      if (showGroupHeader) {
        const subVarPct  = g.py  ? (g.var  / Math.abs(g.py))  * 100 : 0;
        const subYvarPct = g.ypy ? (g.yvar / Math.abs(g.ypy)) * 100 : 0;
        const stMonthBg = _expVarHighlightBg(g.var,  isExpense);
        const stYtdBg   = _expVarHighlightBg(g.yvar, isExpense);
        html += `<tr style="background:#F0F4F8;border-top:1px solid #B6C7D8;font-weight:700">
          <td style="padding:8px 12px 8px 16px;color:#1B3A5C;border-right:1px solid #E5E7EB">Subtotal — ${_esc(g.label)}</td>
          <td style="padding:8px 10px;text-align:right;color:#1B3A5C;${stMonthBg}">${_fmtVal(g.act)}</td>
          <td style="padding:8px 10px;text-align:right;color:#1B3A5C;${stMonthBg}">${_fmtVal(g.py)}</td>
          <td style="padding:8px 10px;text-align:right;${_expVarStyle(g.var, isExpense)};${stMonthBg}">${_fmtSignedDollars(g.var)}</td>
          <td style="padding:8px 10px;text-align:right;border-right:1px solid #E5E7EB;${_expVarStyle(g.var, isExpense)};${stMonthBg}">${_fmtSignedPct(subVarPct)}</td>
          <td style="padding:8px 10px;text-align:right;color:#1B3A5C;${stYtdBg}">${_fmtVal(g.yact)}</td>
          <td style="padding:8px 10px;text-align:right;color:#1B3A5C;${stYtdBg}">${_fmtVal(g.ypy)}</td>
          <td style="padding:8px 10px;text-align:right;${_expVarStyle(g.yvar, isExpense)};${stYtdBg}">${_fmtSignedDollars(g.yvar)}</td>
          <td style="padding:8px 10px;text-align:right;${_expVarStyle(g.yvar, isExpense)};${stYtdBg}">${_fmtSignedPct(subYvarPct)}</td>
        </tr>`;
      }
    });

    // Grand total
    const totalLabel = title.startsWith('COGS') ? 'Total COGS' : 'Total Operating Expenses';
    html += `<tr style="background:#1B3A5C;color:#fff;border-top:2px solid #1B3A5C;font-weight:700">
      <td style="padding:10px 12px;border-right:1px solid #2d5a8c">${totalLabel}</td>
      <td style="padding:10px;text-align:right">${_fmtVal(grand.act)}</td>
      <td style="padding:10px;text-align:right;color:#d1dce8">${_fmtVal(grand.py)}</td>
      <td style="padding:10px;text-align:right;color:${_expVarBandColor(grand.var, isExpense)}">${_fmtSignedDollars(grand.var)}</td>
      <td style="padding:10px;text-align:right;border-right:1px solid #2d5a8c;color:${_expVarBandColor(grand.var, isExpense)}">${_fmtSignedPct(grandVarPct)}</td>
      <td style="padding:10px;text-align:right">${_fmtVal(grand.yact)}</td>
      <td style="padding:10px;text-align:right;color:#d1dce8">${_fmtVal(grand.ypy)}</td>
      <td style="padding:10px;text-align:right;color:${_expVarBandColor(grand.yvar, isExpense)}">${_fmtSignedDollars(grand.yvar)}</td>
      <td style="padding:10px;text-align:right;color:${_expVarBandColor(grand.yvar, isExpense)}">${_fmtSignedPct(grandYvarPct)}</td>
    </tr>`;

    html += `</tbody></table></div>`;

    // Legend
    html += `<div style="display:flex;gap:16px;margin-top:6px;margin-bottom:14px;font-size:11px;color:#6B7280;flex-wrap:wrap">
      <span><span style="display:inline-block;width:14px;height:10px;border-radius:2px;background:#D1FAE5;border:1px solid #10B981;margin-right:4px"></span>Favorable variance — cost down ≥ $${(VAR_GREEN_THRESHOLD/1000).toFixed(0)}k</span>
      <span><span style="display:inline-block;width:14px;height:10px;border-radius:2px;background:#FEE2E2;border:1px solid #DC2626;margin-right:4px"></span>Unfavorable variance — cost up ≥ $${(VAR_RED_THRESHOLD/1000).toFixed(0)}k</span>
    </div>`;

    // Brief written summary
    html += _renderCostVarianceSummary({ title, groups, grand, displayMonth, displayYear,
                                          priorYear, ytdLabel, summaryNoun, isExpense });

    return html;
  }

  // For expenses: cost UP (positive variance) is unfavorable (red), cost DOWN is favorable (green)
  function _expVarHighlightBg(v, isExpense) {
    if (v === null || v === undefined || isNaN(v)) return '';
    if (isExpense) {
      if (v <= -VAR_GREEN_THRESHOLD) return 'background:#D1FAE5;';   // cost dropped → favorable
      if (v >=  VAR_RED_THRESHOLD)   return 'background:#FEE2E2;';   // cost rose   → unfavorable
    } else {
      if (v >=  VAR_GREEN_THRESHOLD) return 'background:#D1FAE5;';
      if (v <= -VAR_RED_THRESHOLD)   return 'background:#FEE2E2;';
    }
    return '';
  }

  function _expVarStyle(v, isExpense) {
    if (!v) return 'color:#9CA3AF';
    const favorable = isExpense ? (v < 0) : (v > 0);
    return favorable ? 'color:#059669;font-weight:600' : 'color:#DC2626;font-weight:600';
  }

  function _expVarBandColor(v, isExpense) {
    if (!v) return '#d1dce8';
    const favorable = isExpense ? (v < 0) : (v > 0);
    return favorable ? '#86EFAC' : '#FCA5A5';
  }

  function _renderCostVarianceSummary(opts) {
    const { title, groups, grand, displayMonth, displayYear,
            priorYear, ytdLabel, summaryNoun, isExpense } = opts;

    // Flatten all rows for top-mover ranking
    const flat = [];
    groups.forEach(g => g.items.forEach(d => flat.push({ ...d, _group: g.label })));

    // For expenses: favorable = cost DOWN (negative), unfavorable = cost UP (positive)
    const sortAsc  = (a, b) => a - b;   // ascending (most negative first)
    const sortDesc = (a, b) => b - a;   // descending (most positive first)

    let monthFav, monthUnf, ytdFav, ytdUnf;
    if (isExpense) {
      monthFav = flat.filter(d => (d.var_py     || 0) <= -VAR_GREEN_THRESHOLD)
                     .sort((a, b) => sortAsc (a.var_py,     b.var_py)).slice(0, 3);
      monthUnf = flat.filter(d => (d.var_py     || 0) >=  VAR_RED_THRESHOLD)
                     .sort((a, b) => sortDesc(a.var_py,     b.var_py)).slice(0, 3);
      ytdFav   = flat.filter(d => (d.ytd_var_py || 0) <= -VAR_GREEN_THRESHOLD)
                     .sort((a, b) => sortAsc (a.ytd_var_py, b.ytd_var_py)).slice(0, 3);
      ytdUnf   = flat.filter(d => (d.ytd_var_py || 0) >=  VAR_RED_THRESHOLD)
                     .sort((a, b) => sortDesc(a.ytd_var_py, b.ytd_var_py)).slice(0, 3);
    }

    const grandVarPct  = grand.py  ? (grand.var  / Math.abs(grand.py))  * 100 : 0;
    const grandYvarPct = grand.ypy ? (grand.yvar / Math.abs(grand.ypy)) * 100 : 0;
    // For expenses, "favorable" means cost decrease
    const monthFavorable = isExpense ? grand.var  < 0 : grand.var  > 0;
    const ytdFavorable   = isExpense ? grand.yvar < 0 : grand.yvar > 0;
    const monthDirWord = isExpense ? (grand.var  > 0 ? 'higher than' : 'lower than') : (grand.var  > 0 ? 'ahead of' : 'behind');
    const ytdDirWord   = isExpense ? (grand.yvar > 0 ? 'higher than' : 'lower than') : (grand.yvar > 0 ? 'ahead of' : 'behind');

    const li = arr => arr.length === 0
      ? '<li style="color:#9CA3AF;font-style:italic">None above the threshold.</li>'
      : arr.map(d => {
          const v = d._varCtx === 'ytd' ? d.ytd_var_py : d.var_py;
          const pct = d._varCtx === 'ytd' ? d.ytd_var_py_pct : d.var_py_pct;
          const favorable = isExpense ? (v < 0) : (v > 0);
          const color = favorable ? '#059669' : '#DC2626';
          const lbl = (d._group && groups.length > 1)
            ? `<span style="color:#6B7280">${_esc(d._group)} — </span>${_esc(d.display_label)}`
            : _esc(d.display_label);
          return `<li style="margin:3px 0">${lbl}: <span style="color:${color};font-weight:600">${_fmtSignedDollars(v)}${pct ? ` (${_fmtSignedPct(pct)})` : ''}</span></li>`;
        }).join('');

    monthFav.forEach(d => d._varCtx = 'month');
    monthUnf.forEach(d => d._varCtx = 'month');
    ytdFav.forEach(d => d._varCtx = 'ytd');
    ytdUnf.forEach(d => d._varCtx = 'ytd');

    const summaryTitle = title.replace('Variance Analysis', 'Variance Summary');

    return `<div style="background:#F9FAFB;border:1px solid #E5E7EB;border-radius:10px;padding:18px 22px;margin-bottom:28px">
      <div style="font-size:14px;font-weight:700;color:#1B3A5C;margin-bottom:10px">${summaryTitle}</div>
      <div style="font-size:13px;color:#374151;line-height:1.55;margin-bottom:14px">
        <b>${displayMonth} ${displayYear}</b> ${title.startsWith('COGS') ? 'COGS' : 'OPEX'} totals
        <b>${_fmtVal(grand.act)}</b>, <b style="color:${monthFavorable ? '#059669' : '#DC2626'}">${_fmtSignedDollars(grand.var)} (${_fmtSignedPct(grandVarPct)})</b>
        ${monthDirWord} ${displayMonth} ${priorYear}.
        <b>${ytdLabel} ${displayYear}</b> ${title.startsWith('COGS') ? 'COGS' : 'OPEX'} runs
        <b>${_fmtVal(grand.yact)}</b>, <b style="color:${ytdFavorable ? '#059669' : '#DC2626'}">${_fmtSignedDollars(grand.yvar)} (${_fmtSignedPct(grandYvarPct)})</b>
        ${ytdDirWord} prior year.
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:18px">
        <div>
          <div style="font-size:12px;font-weight:700;color:#1B3A5C;margin-bottom:4px">${displayMonth} ${displayYear} — Monthly Movers</div>
          <div style="font-size:11px;color:#059669;font-weight:600;margin-top:6px">Favorable (cost ↓ ≥ $${(VAR_GREEN_THRESHOLD/1000).toFixed(0)}k)</div>
          <ul style="font-size:12px;color:#374151;margin:2px 0 6px;padding-left:18px">${li(monthFav)}</ul>
          <div style="font-size:11px;color:#DC2626;font-weight:600;margin-top:4px">Unfavorable (cost ↑ ≥ $${(VAR_RED_THRESHOLD/1000).toFixed(0)}k)</div>
          <ul style="font-size:12px;color:#374151;margin:2px 0 0;padding-left:18px">${li(monthUnf)}</ul>
        </div>
        <div>
          <div style="font-size:12px;font-weight:700;color:#1B3A5C;margin-bottom:4px">${ytdLabel} ${displayYear} — YTD Movers</div>
          <div style="font-size:11px;color:#059669;font-weight:600;margin-top:6px">Favorable (cost ↓ ≥ $${(VAR_GREEN_THRESHOLD/1000).toFixed(0)}k)</div>
          <ul style="font-size:12px;color:#374151;margin:2px 0 6px;padding-left:18px">${li(ytdFav)}</ul>
          <div style="font-size:11px;color:#DC2626;font-weight:600;margin-top:4px">Unfavorable (cost ↑ ≥ $${(VAR_RED_THRESHOLD/1000).toFixed(0)}k)</div>
          <ul style="font-size:12px;color:#374151;margin:2px 0 0;padding-left:18px">${li(ytdUnf)}</ul>
        </div>
      </div>
    </div>`;
  }

  /* ── Cost Ratio Chart (COGS & OPEX as % of Revenue) ────────────────── */

  function _renderCostRatioSection(displayMonth, displayYear) {
    const rows = _pnlData.rows || [];
    const rev = rows.find(r => r.key === 'revenue');
    if (!rev || !(rev.actual || rev.prior_year || rev.ytd_actual || rev.ytd_prior_year)) return '';

    const priorYear = _pnlData.prior_year || (displayYear - 1);
    const ytdLabel  = _pnlData.ytd_label  || `Jan–${displayMonth}`;

    return `<div style="display:flex;align-items:center;gap:8px;margin-bottom:16px;margin-top:8px">
        <h2 style="margin:0;font-size:18px;font-weight:700;color:#1B3A5C">COGS &amp; Operating Expenses as % of Revenue</h2>
        <span style="font-size:12px;color:#6B7280">${displayMonth} ${displayYear} &amp; ${ytdLabel} ${displayYear} vs ${priorYear}</span>
      </div>
      <div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:16px;margin-bottom:32px">
        <div id="mecCostRatioChart" style="width:100%;height:360px"></div>
      </div>`;
  }

  function _renderCostRatioChart() {
    const el = document.getElementById('mecCostRatioChart');
    if (!el) return;
    const rows = _pnlData.rows || [];
    const rev   = rows.find(r => r.key === 'revenue');
    const cogs  = rows.find(r => r.key === 'total_cogs');
    const opex  = rows.find(r => r.key === 'opex');
    if (!rev) return;

    const displayYear = _pnlData.year       || new Date().getFullYear();
    const priorYear   = _pnlData.prior_year || (displayYear - 1);
    const monthName   = _pnlData.month_name || '';

    const periods = [
      { label: `${monthName} ${displayYear}`,
        rev: rev.actual,         cogs: cogs ? cogs.actual         : 0, opex: opex ? opex.actual         : 0 },
      { label: `${monthName} ${priorYear}`,
        rev: rev.prior_year,     cogs: cogs ? cogs.prior_year     : 0, opex: opex ? opex.prior_year     : 0 },
      { label: `${_pnlData.ytd_label || 'YTD'} ${displayYear}`,
        rev: rev.ytd_actual,     cogs: cogs ? cogs.ytd_actual     : 0, opex: opex ? opex.ytd_actual     : 0 },
      { label: `${_pnlData.ytd_label || 'YTD'} ${priorYear}`,
        rev: rev.ytd_prior_year, cogs: cogs ? cogs.ytd_prior_year : 0, opex: opex ? opex.ytd_prior_year : 0 },
    ].filter(p => (p.rev || 0) !== 0);

    if (periods.length === 0) return;

    const labels  = periods.map(p => p.label);
    const cogsPct = periods.map(p => p.rev ? (p.cogs / p.rev) * 100 : 0);
    const opexPct = periods.map(p => p.rev ? (p.opex / p.rev) * 100 : 0);

    const fmtPct = v => `${v.toFixed(1)}%`;

    const traces = [
      {
        x: labels, y: cogsPct, name: 'COGS %',
        type: 'bar', marker: { color: '#EF4444', line:{width:0} },
        text: cogsPct.map(fmtPct), textposition: 'outside',
        textfont: { color: '#1F2937', size: 11, family: 'DM Sans, system-ui, sans-serif' },
        hovertemplate: '<b>%{x}</b><br>COGS: %{y:.1f}% of Revenue<extra></extra>',
        cliponaxis: false,
      },
      {
        x: labels, y: opexPct, name: 'OPEX %',
        type: 'bar', marker: { color: '#F59E0B', line:{width:0} },
        text: opexPct.map(fmtPct), textposition: 'outside',
        textfont: { color: '#1F2937', size: 11, family: 'DM Sans, system-ui, sans-serif' },
        hovertemplate: '<b>%{x}</b><br>OPEX: %{y:.1f}% of Revenue<extra></extra>',
        cliponaxis: false,
      },
    ];

    const yMax = Math.max(...cogsPct, ...opexPct, 1) * 1.18;
    const layout = {
      barmode: 'group',
      bargap: 0.25,
      bargroupgap: 0.06,
      font: { family: 'DM Sans, system-ui, sans-serif', color: '#1F2937' },
      paper_bgcolor: 'transparent',
      plot_bgcolor: 'transparent',
      margin: { t: 10, r: 30, b: 50, l: 60 },
      legend: {
        orientation: 'h', x: 0, y: 1.10,
        bgcolor: 'transparent', font: { size: 11 },
      },
      xaxis: {
        gridcolor: 'transparent', linecolor: '#E5E7EB',
        tickfont: { size: 11 },
      },
      yaxis: {
        gridcolor: '#F3F4F6', linecolor: '#E5E7EB',
        tickfont: { size: 10 },
        ticksuffix: '%',
        range: [0, yMax],
      },
    };

    const config = {
      displaylogo: false,
      modeBarButtonsToRemove: ['select2d', 'lasso2d', 'autoScale2d'],
      responsive: true,
    };

    Plotly.react('mecCostRatioChart', traces, layout, config);
  }

  /* ── A/R Analysis (open balance + aging) ──────────────────────────── */

  function _renderArAnalysis(displayMonth, displayYear) {
    const customers = (_arData && _arData.customers) || [];
    const totals    = (_arData && _arData.totals)    || {};
    const topAging  = (_arData && _arData.top_aging) || [];
    const buckets   = (_arData && _arData.buckets)   || [];

    if (customers.length === 0 && topAging.length === 0) return '';

    let html = '';
    html += `<div style="display:flex;align-items:center;gap:8px;margin-bottom:16px;margin-top:8px">
      <h2 style="margin:0;font-size:18px;font-weight:700;color:#1B3A5C">Open Invoices by Customer</h2>
      <span style="font-size:12px;color:#6B7280">${displayMonth} ${displayYear} billed &amp; YTD; current open balance</span>
    </div>`;

    const OPEN_BAL_MIN = 50000;
    const visibleCustomers = customers.filter(c => (c.open_balance || 0) > OPEN_BAL_MIN);
    const hiddenCount = customers.length - visibleCustomers.length;
    const hiddenOpen  = customers.reduce((s, c) =>
      (c.open_balance || 0) <= OPEN_BAL_MIN ? s + (c.open_balance || 0) : s, 0);
    const hiddenMonth = customers.reduce((s, c) =>
      (c.open_balance || 0) <= OPEN_BAL_MIN ? s + (c.billed_month || 0) : s, 0);
    const hiddenYtd   = customers.reduce((s, c) =>
      (c.open_balance || 0) <= OPEN_BAL_MIN ? s + (c.billed_ytd   || 0) : s, 0);

    if (visibleCustomers.length === 0) {
      html += `<div class="empty-state">
        <div class="empty-state-icon">📂</div>
        <div class="empty-state-title">No customer with open balance over $50K</div>
        <div class="empty-state-desc">All open balances are below the $50,000 threshold.</div>
      </div>`;
    } else {
      const grandOpen = totals.open_balance || 0;
      html += `<div style="background:#fff;border-radius:8px;border:1px solid #E5E7EB;overflow-x:auto;margin-bottom:8px">`;
      html += `<table style="width:100%;border-collapse:collapse;font-size:12px;min-width:800px">
        <thead>
          <tr style="background:#1B3A5C;color:#fff">
            <th style="padding:10px 12px;text-align:left;font-weight:600;min-width:240px;border-right:1px solid #2d5a8c">Customer</th>
            <th style="padding:10px 12px;text-align:right;font-weight:600">${displayMonth} ${displayYear} Billed</th>
            <th style="padding:10px 12px;text-align:right;font-weight:600">YTD Billed</th>
            <th style="padding:10px 12px;text-align:right;font-weight:600">Open Balance</th>
            <th style="padding:10px 12px;text-align:right;font-weight:600">% of Open A/R</th>
          </tr>
        </thead>
        <tbody>`;
      visibleCustomers.forEach(c => {
        const pct = grandOpen ? (c.open_balance / grandOpen) * 100 : 0;
        const overdueFlag = (c.over_90 || 0) > 0
          ? ` <span title="Has balance over 90 days" style="color:#DC2626;font-size:10px">&#9888;</span>` : '';
        html += `<tr style="border-bottom:1px solid #F3F4F6">
          <td style="padding:7px 12px;color:#1F2937;border-right:1px solid #F3F4F6">${_esc(c.customer)}${overdueFlag}</td>
          <td style="padding:7px 12px;text-align:right;color:#374151">${_fmtVal(c.billed_month)}</td>
          <td style="padding:7px 12px;text-align:right;color:#374151">${_fmtVal(c.billed_ytd)}</td>
          <td style="padding:7px 12px;text-align:right;color:#1B3A5C;font-weight:600">${_fmtVal(c.open_balance)}</td>
          <td style="padding:7px 12px;text-align:right;color:#6B7280">${pct ? pct.toFixed(1) + '%' : '—'}</td>
        </tr>`;
      });

      if (hiddenCount > 0) {
        const pctOther = grandOpen ? (hiddenOpen / grandOpen) * 100 : 0;
        html += `<tr style="border-bottom:1px solid #F3F4F6;background:#FAFAFA;font-style:italic;color:#6B7280">
          <td style="padding:7px 12px;border-right:1px solid #F3F4F6">Other customers (≤ $50K open balance) — ${hiddenCount}</td>
          <td style="padding:7px 12px;text-align:right">${_fmtVal(hiddenMonth)}</td>
          <td style="padding:7px 12px;text-align:right">${_fmtVal(hiddenYtd)}</td>
          <td style="padding:7px 12px;text-align:right">${_fmtVal(hiddenOpen)}</td>
          <td style="padding:7px 12px;text-align:right">${pctOther ? pctOther.toFixed(1) + '%' : '—'}</td>
        </tr>`;
      }

      html += `<tr style="background:#1B3A5C;color:#fff;border-top:2px solid #1B3A5C;font-weight:700">
        <td style="padding:10px 12px;border-right:1px solid #2d5a8c">Total</td>
        <td style="padding:10px 12px;text-align:right">${_fmtVal(totals.billed_month)}</td>
        <td style="padding:10px 12px;text-align:right">${_fmtVal(totals.billed_ytd)}</td>
        <td style="padding:10px 12px;text-align:right">${_fmtVal(totals.open_balance)}</td>
        <td style="padding:10px 12px;text-align:right">100.0%</td>
      </tr>`;
      html += `</tbody></table></div>`;
      html += `<div style="font-size:11px;color:#6B7280;margin-bottom:24px">Showing customers with open balance &gt; $50,000.</div>`;
    }

    // ── Top 8 customers aging chart ──────────────────────────────────
    if (topAging.length > 0 && buckets.length > 0) {
      html += `<div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;margin-top:12px">
        <h3 style="margin:0;font-size:15px;font-weight:700;color:#1B3A5C">Top 8 Customers — A/R Aging</h3>
        <span style="font-size:11px;color:#6B7280">Stacked aging buckets, sorted by total open balance</span>
      </div>
      <div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:16px;margin-bottom:32px">
        <div id="mecTopAgingChart" style="width:100%;height:380px"></div>
      </div>`;
    }

    return html;
  }

  function _renderTopAgingChart() {
    const el = document.getElementById('mecTopAgingChart');
    if (!el) return;
    const top     = (_arData && _arData.top_aging) || [];
    const buckets = (_arData && _arData.buckets)   || [];
    if (top.length === 0 || buckets.length === 0) return;

    // Reverse so largest balance ends up at the TOP of horizontal bars
    const items = top.slice().reverse();
    const labels = items.map(c => c.customer);

    // Map backend bucket key -> the row field name
    const fieldMap = {
      'current': 'current',
      '1_30':    'd1_30',
      '31_60':   'd31_60',
      '61_90':   'd61_90',
      'over_90': 'over_90',
    };

    const fmt = v => {
      const abs = Math.abs(v);
      const sign = v < 0 ? '-' : '';
      return abs >= 1000000 ? `${sign}$${(abs/1000000).toFixed(1)}M`
           : abs >= 1000    ? `${sign}$${(abs/1000).toFixed(0)}K`
           : `${sign}$${abs.toFixed(0)}`;
    };

    const traces = buckets.map(b => {
      const field = fieldMap[b.key];
      const values = items.map(it => it[field] || 0);
      return {
        y: labels,
        x: values,
        type: 'bar',
        orientation: 'h',
        name: b.label,
        marker: { color: b.color, line: { width: 0 } },
        text: values.map(v => v ? fmt(v) : ''),
        textposition: 'inside',
        insidetextanchor: 'middle',
        textfont: { color: '#fff', size: 10, family: 'DM Sans, system-ui, sans-serif' },
        hovertemplate: `<b>%{y}</b><br>${b.label}: %{x:$,.0f}<extra></extra>`,
      };
    });

    const layout = {
      barmode: 'stack',
      font: { family: 'DM Sans, system-ui, sans-serif', color: '#1F2937' },
      paper_bgcolor: 'transparent',
      plot_bgcolor: 'transparent',
      margin: { t: 10, r: 60, b: 40, l: 240 },
      legend: {
        orientation: 'h', x: 0, y: 1.10,
        bgcolor: 'transparent', font: { size: 11 },
      },
      xaxis: {
        gridcolor: '#F3F4F6', linecolor: '#E5E7EB',
        tickfont: { size: 10 }, tickformat: '$,.0f',
      },
      yaxis: {
        gridcolor: 'transparent', linecolor: 'transparent',
        tickfont: { size: 11 }, automargin: true,
      },
    };

    const config = {
      displaylogo: false,
      modeBarButtonsToRemove: ['select2d', 'lasso2d', 'autoScale2d'],
      responsive: true,
    };

    Plotly.react('mecTopAgingChart', traces, layout, config);
  }

  /* ── Workforce & Compensation section ─────────────────────────────── */

  function _renderWorkforceSection(displayMonth, displayYear) {
    const wf = _wfData || {};
    if (!wf.headcount && !wf.comp) return '';

    const hc   = wf.headcount || {};
    const cmp  = wf.comp      || {};
    const py   = wf.prior_year || (displayYear - 1);
    const ytdL = wf.ytd_label  || `Jan–${displayMonth}`;

    const hcMonthDelta    = (hc.month        || 0) - (hc.prior_month   || 0);
    const hcYtdDelta      = (hc.ytd_avg      || 0) - (hc.prior_ytd_avg || 0);
    const salMonthPct     = cmp.revenue_month       ? (cmp.salaries_month       / cmp.revenue_month)       * 100 : 0;
    const salYtdPct       = cmp.revenue_ytd         ? (cmp.salaries_ytd         / cmp.revenue_ytd)         * 100 : 0;
    const salPriorMonthPct= cmp.revenue_prior_month ? (cmp.salaries_prior_month / cmp.revenue_prior_month) * 100 : 0;
    const salPriorYtdPct  = cmp.revenue_prior_ytd   ? (cmp.salaries_prior_ytd   / cmp.revenue_prior_ytd)   * 100 : 0;

    let html = '';
    html += `<div style="display:flex;align-items:center;gap:8px;margin-bottom:16px;margin-top:8px">
      <h2 style="margin:0;font-size:18px;font-weight:700;color:#1B3A5C">Workforce &amp; Compensation</h2>
      <span style="font-size:12px;color:#6B7280">${displayMonth} ${displayYear} &amp; ${ytdL} ${displayYear} vs ${py}</span>
    </div>`;

    // KPI cards
    html += `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin-bottom:18px">`;
    html += _wfCard(
      `Headcount — ${displayMonth} ${displayYear}`,
      hc.month != null ? hc.month : '—',
      hc.prior_month != null ? `${py}: ${hc.prior_month}` : '',
      hcMonthDelta, false, '👤'
    );
    html += _wfCard(
      `Headcount — ${ytdL} avg`,
      hc.ytd_avg != null ? hc.ytd_avg : '—',
      hc.prior_ytd_avg != null ? `${py}: ${hc.prior_ytd_avg}` : '',
      hcYtdDelta, false, '👥'
    );
    html += _wfCard(
      `Salaries &amp; Taxes — ${displayMonth} ${displayYear}`,
      _fmtVal(cmp.salaries_month || 0),
      `${py}: ${_fmtVal(cmp.salaries_prior_month || 0)} &middot; ${salMonthPct.toFixed(1)}% of rev`,
      (cmp.salaries_month || 0) - (cmp.salaries_prior_month || 0), true, '💰'
    );
    html += _wfCard(
      `Salaries &amp; Taxes — ${ytdL}`,
      _fmtVal(cmp.salaries_ytd || 0),
      `${py}: ${_fmtVal(cmp.salaries_prior_ytd || 0)} &middot; ${salYtdPct.toFixed(1)}% of rev`,
      (cmp.salaries_ytd || 0) - (cmp.salaries_prior_ytd || 0), true, '📊'
    );
    html += `</div>`;

    // Headcount by area / department
    const byDept = hc.by_department || [];
    if (byDept.length > 0) {
      const totMonth      = byDept.reduce((s, d) => s + (d.month         || 0), 0);
      const totPriorMonth = byDept.reduce((s, d) => s + (d.prior_month   || 0), 0);
      const totYtd        = byDept.reduce((s, d) => s + (d.ytd_avg       || 0), 0);
      const totPriorYtd   = byDept.reduce((s, d) => s + (d.prior_ytd_avg || 0), 0);

      html += `<div style="background:#fff;border-radius:8px;border:1px solid #E5E7EB;overflow-x:auto;margin-bottom:18px">`;
      html += `<table style="width:100%;border-collapse:collapse;font-size:12px;min-width:640px">
        <thead>
          <tr style="background:#1B3A5C;color:#fff">
            <th style="padding:10px 12px;text-align:left;font-weight:600;min-width:200px;border-right:1px solid #2d5a8c">Area / Department</th>
            <th style="padding:10px 12px;text-align:right;font-weight:600">${displayMonth} ${displayYear}</th>
            <th style="padding:10px 12px;text-align:right;font-weight:600;color:#d1dce8">${displayMonth} ${py}</th>
            <th style="padding:10px 12px;text-align:right;font-weight:600">${ytdL} ${displayYear} avg</th>
            <th style="padding:10px 12px;text-align:right;font-weight:600;color:#d1dce8">${ytdL} ${py} avg</th>
          </tr>
        </thead>
        <tbody>`;
      byDept.forEach(d => {
        const monthDelta = (d.month || 0) - (d.prior_month || 0);
        const ytdDelta   = (d.ytd_avg || 0) - (d.prior_ytd_avg || 0);
        html += `<tr style="border-bottom:1px solid #F3F4F6">
          <td style="padding:7px 12px;color:#1F2937;border-right:1px solid #F3F4F6">${_esc(d.department)}</td>
          <td style="padding:7px 12px;text-align:right;color:#1B3A5C;font-weight:600">${d.month || 0}${_hcDeltaBadge(monthDelta)}</td>
          <td style="padding:7px 12px;text-align:right;color:#6B7280">${d.prior_month || 0}</td>
          <td style="padding:7px 12px;text-align:right;color:#1B3A5C;font-weight:600">${(d.ytd_avg || 0).toFixed(1)}${_hcDeltaBadge(ytdDelta)}</td>
          <td style="padding:7px 12px;text-align:right;color:#6B7280">${(d.prior_ytd_avg || 0).toFixed(1)}</td>
        </tr>`;
      });
      html += `<tr style="background:#1B3A5C;color:#fff;border-top:2px solid #1B3A5C;font-weight:700">
        <td style="padding:10px 12px;border-right:1px solid #2d5a8c">Total Active Headcount</td>
        <td style="padding:10px 12px;text-align:right">${totMonth}</td>
        <td style="padding:10px 12px;text-align:right;color:#d1dce8">${totPriorMonth}</td>
        <td style="padding:10px 12px;text-align:right">${totYtd.toFixed(1)}</td>
        <td style="padding:10px 12px;text-align:right;color:#d1dce8">${totPriorYtd.toFixed(1)}</td>
      </tr>`;
      html += `</tbody></table></div>`;
    }

    // % of revenue chart
    html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:16px;margin-bottom:32px">
      <div style="font-size:13px;font-weight:700;color:#1B3A5C;margin-bottom:6px">Salaries &amp; Taxes as % of Revenue</div>
      <div style="font-size:11px;color:#6B7280;margin-bottom:8px">
        ${displayMonth} ${displayYear}: ${salMonthPct.toFixed(1)}% &nbsp;·&nbsp;
        ${displayMonth} ${py}: ${salPriorMonthPct.toFixed(1)}% &nbsp;·&nbsp;
        ${ytdL} ${displayYear}: ${salYtdPct.toFixed(1)}% &nbsp;·&nbsp;
        ${ytdL} ${py}: ${salPriorYtdPct.toFixed(1)}%
      </div>
      <div id="mecSalariesPctChart" style="width:100%;height:320px"></div>
    </div>`;

    return html;
  }

  function _hcDeltaBadge(delta) {
    if (!delta || isNaN(delta)) return '';
    const v = Math.round(delta * 10) / 10;
    const color = delta > 0 ? '#059669' : '#DC2626';
    const arrow = delta > 0 ? '&#9650;' : '&#9660;';
    const sign  = delta > 0 ? '+' : '';
    return ` <span style="color:${color};font-size:10px;font-weight:600;margin-left:4px">${arrow} ${sign}${v}</span>`;
  }

  function _wfCard(label, value, subtext, delta, deltaIsExpense, icon) {
    let deltaHtml = '';
    if (delta !== null && delta !== undefined && delta !== 0 && !isNaN(delta)) {
      const favorable = deltaIsExpense ? (delta < 0) : (delta > 0);
      const color = favorable ? '#059669' : '#DC2626';
      const arrow = delta > 0 ? '&#9650;' : '&#9660;';
      const fmt   = deltaIsExpense ? _fmtSignedDollars(delta) :
                    (delta > 0 ? '+' : '') + (Math.round(delta * 10) / 10);
      deltaHtml = `<span style="margin-left:8px;color:${color};font-size:11px;font-weight:600">${arrow} ${fmt}</span>`;
    }
    return `<div style="background:#fff;border-radius:8px;padding:16px;border:1px solid #E5E7EB">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
        <span style="font-size:18px">${icon}</span>
        <span style="font-size:11px;color:#6B7280;text-transform:uppercase;letter-spacing:.5px">${label}</span>
      </div>
      <div style="display:flex;align-items:baseline;gap:6px">
        <span style="font-size:22px;font-weight:700;color:#1B3A5C">${value}</span>
        ${deltaHtml}
      </div>
      ${subtext ? `<div style="font-size:11px;color:#6B7280;margin-top:4px">${subtext}</div>` : ''}
    </div>`;
  }

  function _renderSalariesPctChart() {
    const el = document.getElementById('mecSalariesPctChart');
    if (!el) return;
    const periods = ((_wfData && _wfData.chart) || [])
      .filter(p => (p.rev || 0) !== 0);
    if (periods.length === 0) return;

    const labels  = periods.map(p => p.label);
    const pct     = periods.map(p => p.pct || 0);
    const fmtPct  = v => `${v.toFixed(1)}%`;

    const trace = {
      x: labels,
      y: pct,
      type: 'bar',
      marker: {
        color: '#8B5CF6',
        line: { width: 0 },
      },
      text: pct.map(fmtPct),
      textposition: 'outside',
      textfont: { color: '#1F2937', size: 12, family: 'DM Sans, system-ui, sans-serif' },
      hovertemplate: '<b>%{x}</b><br>Salaries &amp; Taxes: %{y:.2f}% of Revenue<extra></extra>',
      cliponaxis: false,
    };

    const yMax = Math.max(...pct, 1) * 1.25;

    const layout = {
      font: { family: 'DM Sans, system-ui, sans-serif', color: '#1F2937' },
      paper_bgcolor: 'transparent',
      plot_bgcolor: 'transparent',
      margin: { t: 10, r: 30, b: 50, l: 60 },
      xaxis: {
        gridcolor: 'transparent', linecolor: '#E5E7EB',
        tickfont: { size: 11 },
      },
      yaxis: {
        gridcolor: '#F3F4F6', linecolor: '#E5E7EB',
        tickfont: { size: 10 }, ticksuffix: '%',
        range: [0, yMax],
      },
      bargap: 0.35,
    };

    const config = {
      displaylogo: false,
      modeBarButtonsToRemove: ['select2d', 'lasso2d', 'autoScale2d'],
      responsive: true,
    };

    Plotly.react('mecSalariesPctChart', [trace], layout, config);
  }

  /* ── Cash Flow Analysis (waterfall chart) ──────────────────────────── */

  function _renderCashFlowSection(displayMonth, displayYear) {
    const cf = _cfData || {};
    const md = cf.month_data;
    const yd = cf.ytd_data;
    if (!md && !yd) return '';

    const py    = cf.prior_year || (displayYear - 1);
    const ytdL  = cf.ytd_label  || `Jan–${displayMonth}`;

    const _kpi = (label, value, color, sub) =>
      `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:8px;padding:10px 12px;flex:1;min-width:130px">
        <div style="font-size:10px;color:#6B7280;text-transform:uppercase;letter-spacing:.4px;font-weight:600">${label}</div>
        <div style="font-size:18px;font-weight:700;color:${color};margin-top:2px">${_fmtVal(value)}</div>
        ${sub ? `<div style="font-size:10px;color:#6B7280;margin-top:2px">${sub}</div>` : ''}
      </div>`;

    let html = '';
    html += `<div style="display:flex;align-items:center;gap:8px;margin-top:8px;margin-bottom:14px">
      <h2 style="margin:0;font-size:18px;font-weight:700;color:#1B3A5C">Cash Flow Analysis</h2>
      <span style="font-size:12px;color:#6B7280">Indirect-method bridge — ${displayMonth} ${displayYear} &amp; ${ytdL} ${displayYear}</span>
    </div>`;

    // Two side-by-side panels: Month + YTD waterfalls
    html += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-bottom:8px">`;

    // Month panel
    if (md) {
      const s = md.summary || {};
      const ncf = s.net_cash_flow || 0;
      const pyNcf = s.py_net_cash_flow || 0;
      const delta = ncf - pyNcf;
      const dColor = delta >= 0 ? '#059669' : '#DC2626';
      const dStr = delta ? `${delta >= 0 ? '+' : '−'}${_fmtVal(Math.abs(delta))}` : '—';
      html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:16px">
        <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:10px">
          <div style="font-size:13px;font-weight:700;color:#1B3A5C">${displayMonth} ${displayYear} — Cash Bridge</div>
          <div style="font-size:11px;color:${dColor};font-weight:600">${dStr} vs ${py}</div>
        </div>
        <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap">
          ${_kpi('Net Income',  s.net_income,          '#1B3A5C')}
          ${_kpi('+ D&amp;A',   s.depreciation,        '#059669')}
          ${_kpi('Op. Cash',    s.operating_cash_flow, '#2E75B6')}
          ${_kpi('- Distr.',    s.distributions,       '#DC2626')}
          ${_kpi('Net Cash',    ncf, ncf >= 0 ? '#059669' : '#DC2626')}
        </div>
        <div id="mecCashFlowMonth" style="width:100%;height:280px"></div>
      </div>`;
    }

    // YTD panel
    if (yd) {
      const s = yd.summary || {};
      const ncf = s.net_cash_flow || 0;
      const pyNcf = s.py_net_cash_flow || 0;
      const delta = ncf - pyNcf;
      const dColor = delta >= 0 ? '#059669' : '#DC2626';
      const dStr = delta ? `${delta >= 0 ? '+' : '−'}${_fmtVal(Math.abs(delta))}` : '—';
      html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:16px">
        <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:10px">
          <div style="font-size:13px;font-weight:700;color:#1B3A5C">${ytdL} ${displayYear} — Cash Bridge</div>
          <div style="font-size:11px;color:${dColor};font-weight:600">${dStr} vs ${py}</div>
        </div>
        <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap">
          ${_kpi('Net Income',  s.net_income,          '#1B3A5C')}
          ${_kpi('+ D&amp;A',   s.depreciation,        '#059669')}
          ${_kpi('Op. Cash',    s.operating_cash_flow, '#2E75B6')}
          ${_kpi('- Distr.',    s.distributions,       '#DC2626')}
          ${_kpi('Net Cash',    ncf, ncf >= 0 ? '#059669' : '#DC2626')}
        </div>
        <div id="mecCashFlowYtd" style="width:100%;height:280px"></div>
      </div>`;
    }

    html += `</div>`;

    // Caption
    html += `<div style="font-size:11px;color:#6B7280;margin-top:6px;margin-bottom:24px;font-style:italic">
      Bridge: Net Income + Depreciation = Operating Cash Flow; less Professional Fees LP (treated as partner distributions) = Net Cash Flow. A directional indicator — does not include working-capital movements or CapEx.
    </div>`;

    return html;
  }

  function _renderCashFlowCharts() {
    const cf = _cfData || {};
    if (cf.month_data) _renderCashWaterfall('mecCashFlowMonth', cf.month_data.steps);
    if (cf.ytd_data)   _renderCashWaterfall('mecCashFlowYtd',   cf.ytd_data.steps);
  }

  function _renderCashWaterfall(elId, steps) {
    const el = document.getElementById(elId);
    if (!el || !steps || steps.length === 0) return;

    const x = steps.map(s => s.label);
    // Plotly waterfall: 'relative' uses y as a delta; 'total' shows the
    // running total (y is ignored for totals, but pass 0 for safety).
    const measure = steps.map(s => (s.type === 'subtotal' || s.type === 'total') ? 'total' : 'relative');
    const y = steps.map(s => (s.type === 'subtotal' || s.type === 'total') ? 0 : s.value);

    const fmt = v => {
      const a = Math.abs(v);
      if (a >= 1_000_000) return `$${(a/1_000_000).toFixed(2)}M`;
      if (a >= 1_000)     return `$${(a/1_000).toFixed(0)}K`;
      return `$${a.toFixed(0)}`;
    };
    const text = steps.map(s => {
      if (s.type === 'subtotal' || s.type === 'total') return `<b>${fmt(s.value)}</b>`;
      const sign = s.value >= 0 ? '+' : '−';
      return `${sign}${fmt(Math.abs(s.value))}`;
    });

    const trace = {
      x: x, y: y, measure: measure,
      type: 'waterfall',
      orientation: 'v',
      text: text,
      textposition: 'outside',
      textfont: { family: 'DM Sans, system-ui, sans-serif', size: 10, color: '#1F2937' },
      hovertemplate: '<b>%{x}</b><br>%{text}<extra></extra>',
      connector: { line: { color: '#9CA3AF', dash: 'dot', width: 1 } },
      increasing: { marker: { color: '#10B981' } },
      decreasing: { marker: { color: '#EF4444' } },
      totals:     { marker: { color: '#1B3A5C' } },
    };

    const layout = {
      font: { family: 'DM Sans, system-ui, sans-serif', color: '#1F2937' },
      paper_bgcolor: 'transparent',
      plot_bgcolor:  'transparent',
      margin: { t: 18, r: 10, b: 50, l: 60 },
      xaxis: {
        gridcolor: 'transparent',
        linecolor: '#E5E7EB',
        tickfont:  { size: 10 },
        tickangle: -15,
      },
      yaxis: {
        gridcolor: '#F3F4F6',
        linecolor: '#E5E7EB',
        tickfont:  { size: 9 },
        tickformat: '$,.0f',
        zeroline:   true,
        zerolinecolor: '#1B3A5C',
        zerolinewidth: 1,
      },
      showlegend: false,
    };

    const config = {
      displaylogo: false,
      modeBarButtonsToRemove: ['select2d', 'lasso2d', 'autoScale2d'],
      responsive: true,
    };

    Plotly.react(elId, [trace], layout, config);
  }

  /* ── P&L Comparison section ────────────────────────────────────────── */

  function _renderPnlComparison(displayMonth, displayYear) {
    let html = '';
    const rows = _pnlData.rows || [];
    const priorYear = _pnlData.prior_year || (displayYear - 1);
    const selMonth = _pnlData.month || (_selectedMonth || '');
    const selYear  = _pnlData.year  || (_selectedYear  || '');
    const ytdLabel = _pnlData.ytd_label || `Jan–${displayMonth}`;

    // Section header with month selector
    html += `<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;flex-wrap:wrap;gap:12px">
      <h2 style="margin:0;font-size:18px;font-weight:700;color:#1B3A5C">P&amp;L Comparison — ${displayMonth} ${displayYear}</h2>
      <div style="display:flex;gap:8px;align-items:center">
        <select id="mecMonthSel" onchange="MonthEndClosingPage.changeMonth()"
          style="padding:6px 10px;border:1px solid #D1D5DB;border-radius:6px;font-size:13px;color:#374151">
          ${MONTH_NAMES.slice(1).map((m,i) => `<option value="${i+1}" ${(i+1)===selMonth?'selected':''}>${m}</option>`).join('')}
        </select>
        <input id="mecYearSel" type="number" min="2020" max="2035" value="${selYear}"
          onchange="MonthEndClosingPage.changeMonth()"
          style="width:80px;padding:6px 10px;border:1px solid #D1D5DB;border-radius:6px;font-size:13px;color:#374151">
      </div>
    </div>`;

    if (rows.length === 0) {
      html += `<div class="empty-state">
        <div class="empty-state-icon">📊</div>
        <div class="empty-state-title">No P&amp;L Data Available</div>
        <div class="empty-state-desc">Upload transaction data for this period to see the P&amp;L comparison.</div>
      </div>`;
      return html;
    }

    // Legend
    html += `<div style="display:flex;gap:16px;margin-bottom:12px;font-size:12px;color:#6B7280;flex-wrap:wrap">
      <span><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:#2E75B6;margin-right:4px"></span>Actual</span>
      <span><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:#6B7280;margin-right:4px"></span>Prior Year (${priorYear})</span>
      <span><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:#8B5CF6;margin-right:4px"></span>Forecast</span>
      <span style="margin-left:8px;font-style:italic">Click a row with ▸ to expand account detail</span>
    </div>`;

    // Table
    html += `<div style="background:#fff;border-radius:8px;border:1px solid #E5E7EB;overflow-x:auto">`;
    html += `<table style="width:100%;border-collapse:collapse;font-size:12px;min-width:900px">
      <thead>
        <tr style="background:#1B3A5C;color:#fff">
          <th rowspan="2" style="padding:10px 12px;text-align:left;font-weight:600;min-width:220px;border-right:1px solid #2d5a8c"></th>
          <th colspan="4" style="padding:8px 12px;text-align:center;font-weight:700;border-bottom:1px solid #2d5a8c;border-right:1px solid #2d5a8c">${displayMonth} ${displayYear} (Month)</th>
          <th colspan="4" style="padding:8px 12px;text-align:center;font-weight:700;border-bottom:1px solid #2d5a8c">${ytdLabel} ${displayYear} (YTD)</th>
        </tr>
        <tr style="background:#24476e;color:#d1dce8">
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px">Actual</th>
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px">${priorYear}</th>
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px">Var PY</th>
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px;border-right:1px solid #2d5a8c">Forecast</th>
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px">Actual</th>
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px">${priorYear}</th>
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px">Var PY</th>
          <th style="padding:8px 10px;text-align:right;font-weight:600;font-size:11px">Forecast</th>
        </tr>
      </thead>
      <tbody>`;

    rows.forEach(r => {
      const bold = r.is_bold;
      const fw = bold ? '700' : '400';
      const bg = bold ? '#F0F4F8' : '#fff';
      const hasDetail = r.detail && r.detail.length > 0;
      const isExpanded = _expandedRows.has(r.key);
      const lbl = r.label.replace(/^ +/, m => '&nbsp;'.repeat(m.length * 2));
      const isPct = r.is_pct;
      const arrow = hasDetail ? `<span style="font-size:10px;margin-right:4px;color:#9CA3AF">${isExpanded ? '▾' : '▸'}</span>` : '';
      const cursor = hasDetail ? 'cursor:pointer' : '';

      html += `<tr style="border-bottom:1px solid #F3F4F6;background:${bg};${cursor}" ${hasDetail ? `onclick="MonthEndClosingPage.toggleDetail('${r.key}')"` : ''}>
        <td style="padding:8px 12px;font-weight:${fw};color:#1F2937;border-right:1px solid #F3F4F6;white-space:nowrap">${arrow}${lbl}</td>
        <td style="padding:8px 10px;text-align:right;font-weight:${fw};color:#2E75B6">${_fmtVal(r.actual, isPct)}</td>
        <td style="padding:8px 10px;text-align:right;color:#6B7280">${_fmtVal(r.prior_year, isPct)}</td>
        <td style="padding:8px 10px;text-align:right;${_varStyle(r.var_py, r.key)}">${_fmtVarPct(r.var_py, r.var_py_pct, isPct)}</td>
        <td style="padding:8px 10px;text-align:right;border-right:1px solid #F3F4F6;color:#8B5CF6">${_fmtVal(r.forecast, isPct)}</td>
        <td style="padding:8px 10px;text-align:right;font-weight:${fw};color:#2E75B6">${_fmtVal(r.ytd_actual, isPct)}</td>
        <td style="padding:8px 10px;text-align:right;color:#6B7280">${_fmtVal(r.ytd_prior_year, isPct)}</td>
        <td style="padding:8px 10px;text-align:right;${_varStyle(r.ytd_var_py, r.key)}">${_fmtVarPct(r.ytd_var_py, r.ytd_var_py_pct, isPct)}</td>
        <td style="padding:8px 10px;text-align:right;color:#8B5CF6">${_fmtVal(r.ytd_forecast, isPct)}</td>
      </tr>`;

      // Expanded account detail rows
      if (hasDetail && isExpanded) {
        r.detail.forEach(d => {
          const needsAttention = _needsAttention(d, r.key);
          const alertBar = needsAttention
            ? 'border-left:4px solid #DC2626;background:#FEF2F2'
            : 'background:#FAFBFC';
          const alertIcon = needsAttention ? ' <span title="Requires attention — significant YTD variance vs prior year" style="color:#DC2626;font-size:10px">&#9888;</span>' : '';

          html += `<tr style="border-bottom:1px solid #F9FAFB;${alertBar}">
            <td style="padding:6px 12px 6px ${needsAttention ? '32px' : '36px'};color:${needsAttention ? '#991B1B' : '#6B7280'};font-size:11px;font-weight:${needsAttention ? '600' : '400'};border-right:1px solid #F3F4F6">${_esc(d.display_label)}${alertIcon}</td>
            <td style="padding:6px 10px;text-align:right;color:#4B7BB5;font-size:11px">${_fmtVal(d.actual)}</td>
            <td style="padding:6px 10px;text-align:right;color:#9CA3AF;font-size:11px">${_fmtVal(d.prior_year)}</td>
            <td style="padding:6px 10px;text-align:right;font-size:11px;${_varStyle(d.var_py, r.key)}">${_fmtVarPct(d.var_py, d.var_py_pct)}</td>
            <td style="padding:6px 10px;text-align:right;color:#9CA3AF;font-size:11px;border-right:1px solid #F3F4F6">—</td>
            <td style="padding:6px 10px;text-align:right;color:#4B7BB5;font-size:11px">${_fmtVal(d.ytd_actual)}</td>
            <td style="padding:6px 10px;text-align:right;color:#9CA3AF;font-size:11px">${_fmtVal(d.ytd_prior_year)}</td>
            <td style="padding:6px 10px;text-align:right;font-size:11px;${_varStyle(d.ytd_var_py, r.key)}">${_fmtVarPct(d.ytd_var_py, d.ytd_var_py_pct)}</td>
            <td style="padding:6px 10px;text-align:right;color:#9CA3AF;font-size:11px">—</td>
          </tr>`;
        });
      }
    });

    html += `</tbody></table></div>`;
    return html;
  }

  /* ── Balance Sheet section ────────────────────────────────────────── */

  function _renderBalanceSheet(displayMonth, displayYear) {
    const sections = (_bsData.sections || []);
    if (sections.length === 0 || !_bsData.has_data) return '';
    const priorYear = _bsData.prior_year || (displayYear - 1);

    let html = '';
    html += `<div style="margin-top:28px;display:flex;align-items:center;gap:8px;margin-bottom:16px">
      <h2 style="margin:0;font-size:18px;font-weight:700;color:#1B3A5C">Balance Sheet</h2>
      <span style="font-size:12px;color:#6B7280">As of ${displayMonth} ${displayYear} vs ${displayMonth} ${priorYear}</span>
    </div>`;

    // Two-column layout: Assets on left, Liabilities & Equity on right
    const assetSections = sections.filter(s => s.key === 'current_assets' || s.key === 'fixed_assets');
    const liabEqSections = sections.filter(s => s.key !== 'current_assets' && s.key !== 'fixed_assets');

    html += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-bottom:20px">`;

    // ── Left: Assets ──
    html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;overflow:hidden">`;
    html += `<div style="background:#1B3A5C;color:#fff;padding:10px 16px;font-size:13px;font-weight:700">ASSETS</div>`;
    html += _bsColumnHeaders(displayYear, priorYear);

    assetSections.forEach(sec => {
      html += _bsSectionBlock(sec);
    });

    // Total Assets
    const ta_c = _bsData.total_assets_current || 0;
    const ta_p = _bsData.total_assets_prior || 0;
    const ta_v = _bsData.total_assets_variance || 0;
    html += _bsTotalRow('Total Assets', ta_c, ta_p, ta_v, true);
    html += `</div>`;

    // ── Right: Liabilities & Equity ──
    html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;overflow:hidden">`;
    html += `<div style="background:#1B3A5C;color:#fff;padding:10px 16px;font-size:13px;font-weight:700">LIABILITIES & EQUITY</div>`;
    html += _bsColumnHeaders(displayYear, priorYear);

    liabEqSections.forEach(sec => {
      html += _bsSectionBlock(sec);
    });

    // Total L&E
    const tle_c = _bsData.total_liab_equity_current || 0;
    const tle_p = _bsData.total_liab_equity_prior || 0;
    const tle_v = _bsData.total_liab_equity_variance || 0;
    html += _bsTotalRow('Total Liabilities & Equity', tle_c, tle_p, tle_v, true);
    html += `</div>`;

    html += `</div>`; // grid

    return html;
  }

  function _bsColumnHeaders(yr, py) {
    return `<div style="display:flex;padding:6px 16px;border-bottom:2px solid #E5E7EB;background:#F9FAFB">
      <div style="flex:1;font-size:10px;font-weight:600;color:#6B7280"></div>
      <div style="width:90px;text-align:right;font-size:10px;font-weight:600;color:#2E75B6">${yr}</div>
      <div style="width:90px;text-align:right;font-size:10px;font-weight:600;color:#6B7280">${py}</div>
      <div style="width:90px;text-align:right;font-size:10px;font-weight:600;color:#374151">Variance</div>
    </div>`;
  }

  function _bsSectionBlock(sec) {
    let html = '';
    // Section sub-header
    html += `<div style="padding:8px 16px 4px;font-size:11px;font-weight:700;color:#1B3A5C;border-top:1px solid #F3F4F6">${sec.label}</div>`;

    // Line items
    (sec.items || []).forEach(item => {
      const varColor = item.variance > 0 ? '#059669' : item.variance < 0 ? '#DC2626' : '#9CA3AF';
      const sign = item.variance > 0 ? '+' : '';
      const pctStr = item.var_pct ? ` (${sign}${item.var_pct.toFixed(1)}%)` : '';
      html += `<div style="display:flex;padding:3px 16px 3px 28px;align-items:center;border-bottom:1px solid #FAFAFA">
        <div style="flex:1;font-size:11px;color:#374151;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${_esc(item.category)}</div>
        <div style="width:90px;text-align:right;font-size:11px;color:#1F2937;font-family:monospace">${_fmtVal(item.current)}</div>
        <div style="width:90px;text-align:right;font-size:11px;color:#9CA3AF;font-family:monospace">${_fmtVal(item.prior_year)}</div>
        <div style="width:90px;text-align:right;font-size:10px;color:${varColor};font-weight:500">${item.variance !== 0 ? sign + _fmtVal(Math.abs(item.variance)) + pctStr : ''}</div>
      </div>`;
    });

    // Section total
    html += _bsTotalRow(`Total ${sec.label}`, sec.total_current, sec.total_prior, sec.total_variance, false);
    return html;
  }

  function _bsTotalRow(label, current, prior, variance, isGrand) {
    const bg = isGrand ? '#1B3A5C' : '#F0F4F8';
    const textColor = isGrand ? '#fff' : '#1B3A5C';
    const varColor = isGrand
      ? (variance > 0 ? '#86EFAC' : variance < 0 ? '#FCA5A5' : '#d1dce8')
      : (variance > 0 ? '#059669' : variance < 0 ? '#DC2626' : '#9CA3AF');
    const sign = variance > 0 ? '+' : '';
    return `<div style="display:flex;padding:8px 16px;background:${bg};border-top:${isGrand ? '2px' : '1px'} solid ${isGrand ? '#1B3A5C' : '#E5E7EB'}">
      <div style="flex:1;font-size:${isGrand ? '12' : '11'}px;font-weight:700;color:${textColor}">${label}</div>
      <div style="width:90px;text-align:right;font-size:${isGrand ? '12' : '11'}px;font-weight:700;color:${textColor};font-family:monospace">${_fmtVal(current)}</div>
      <div style="width:90px;text-align:right;font-size:${isGrand ? '12' : '11'}px;color:${isGrand ? '#d1dce8' : '#6B7280'};font-family:monospace">${_fmtVal(prior)}</div>
      <div style="width:90px;text-align:right;font-size:${isGrand ? '11' : '10'}px;font-weight:600;color:${varColor}">${variance !== 0 ? sign + _fmtVal(Math.abs(variance)) : ''}</div>
    </div>`;
  }

  /* ── Formatting helpers ─────────────────────────────────────────────── */

  function _fmtVal(v, isPct) {
    if (v === 0 || v === null || v === undefined) return '—';
    if (isPct) return v.toFixed(1) + '%';
    const neg = v < 0;
    const formatted = '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
    return neg ? `(${formatted})` : formatted;
  }

  function _fmtVarPct(varVal, pctVal, isPct) {
    if (varVal === 0 && pctVal === 0) return '—';
    const sign = varVal > 0 ? '+' : '';
    let dollar;
    if (isPct) {
      dollar = sign + varVal.toFixed(1) + ' pp';
    } else {
      const neg = varVal < 0;
      dollar = (neg ? '-' : '+') + '$' + Math.abs(varVal).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
    }
    const pct = pctVal !== 0 ? ` (${pctVal > 0 ? '+' : ''}${pctVal.toFixed(1)}%)` : '';
    return `${dollar}${pct}`;
  }

  function _needsAttention(d, parentKey) {
    if (!d.ytd_prior_year || d.ytd_prior_year === 0) return false;
    const pct = d.ytd_var_py_pct;
    const expenseKeys = new Set(['total_cogs','cogs_transportation','cogs_warehouse',
      'warehouse_rental','warehouse_salaries','opex','prof_fees_lp','opex_ex_prof_lp',
      'depreciation','other_expenses']);
    if (expenseKeys.has(parentKey)) {
      return pct > 10;
    }
    return pct < -10;
  }

  function _varStyle(v, key) {
    if (v === 0) return '';
    const expenseKeys = new Set(['total_cogs','cogs_transportation','cogs_warehouse',
      'warehouse_rental','warehouse_salaries','opex','prof_fees_lp','opex_ex_prof_lp',
      'depreciation','other_expenses']);
    const favorable = expenseKeys.has(key) ? (v < 0) : (v > 0);
    return favorable ? 'color:#059669' : 'color:#DC2626';
  }

  function _statusCard(label, value, color, icon) {
    return `<div style="background:#fff;border-radius:8px;padding:20px;border:1px solid #E5E7EB;display:flex;align-items:center;gap:12px">
      <div style="font-size:28px">${icon}</div>
      <div>
        <div style="font-size:12px;color:#6B7280;text-transform:uppercase;letter-spacing:.5px">${label}</div>
        <div style="font-size:24px;font-weight:700;color:${color}">${value}</div>
      </div>
    </div>`;
  }

  function _statusBadge(status) {
    const map = {
      completed:   { bg: '#D1FAE5', color: '#065F46', label: 'Completed' },
      in_progress: { bg: '#FEF3C7', color: '#92400E', label: 'In Progress' },
      pending:     { bg: '#FEE2E2', color: '#991B1B', label: 'Pending' }
    };
    const s = map[status] || map.pending;
    return `<span style="display:inline-block;padding:4px 10px;border-radius:12px;font-size:11px;font-weight:600;background:${s.bg};color:${s.color}">${s.label}</span>`;
  }

  function _esc(str) { const d = document.createElement('div'); d.textContent = str; return d.innerHTML; }
  function _escAttr(str) { return String(str).replace(/"/g, '&quot;').replace(/</g, '&lt;'); }

  /* ── Expand / collapse detail ───────────────────────────────────────── */

  function toggleDetail(key) {
    if (_expandedRows.has(key)) {
      _expandedRows.delete(key);
    } else {
      _expandedRows.add(key);
    }
    _render();
  }

  /* ── Month/Year selector ────────────────────────────────────────────── */

  function changeMonth() {
    const mSel = document.getElementById('mecMonthSel');
    const ySel = document.getElementById('mecYearSel');
    if (mSel) _selectedMonth = parseInt(mSel.value, 10);
    if (ySel) _selectedYear  = parseInt(ySel.value, 10);
    _expandedRows.clear();
    load();
  }

  /* ── CRUD actions ───────────────────────────────────────────────── */

  function showAddForm() {
    _editIdx = null;
    _showForm = true;
    _render();
  }

  function editTask(idx) {
    _editIdx = idx;
    _showForm = true;
    _render();
  }

  function cancelForm() {
    _showForm = false;
    _editIdx = null;
    _render();
  }

  async function saveTaskForm() {
    const name = (document.getElementById('mecTaskName') || {}).value || '';
    if (!name.trim()) { alert('Task name is required.'); return; }

    const task = {
      name: name.trim(),
      category:      (document.getElementById('mecTaskCategory') || {}).value || '',
      pnl_line:      (document.getElementById('mecTaskPnlLine') || {}).value || '',
      responsible:   (document.getElementById('mecTaskResponsible') || {}).value || '',
      date_detected: (document.getElementById('mecTaskDateDetected') || {}).value || '',
      date_resolved: (document.getElementById('mecTaskDateResolved') || {}).value || '',
      status: 'pending',
    };

    window.App.showSpinner();
    try {
      if (_editIdx !== null) {
        // Preserve existing status when editing
        const existing = (_data.tasks || [])[_editIdx] || {};
        task.status = existing.status || 'pending';
        await API.updateMonthEndTask(_editIdx, task);
      } else {
        await API.addMonthEndTask(task);
      }
      _showForm = false;
      _editIdx = null;
      await load();
    } catch (e) { alert('Error saving task: ' + e.message); }
    finally { window.App.hideSpinner(); }
  }

  async function toggleStatus(idx) {
    const tasks = (_data.tasks || []);
    if (idx < 0 || idx >= tasks.length) return;
    const cycle = { pending: 'in_progress', in_progress: 'completed', completed: 'pending' };
    const task = { ...tasks[idx] };
    task.status = cycle[task.status] || 'pending';
    // Auto-fill date_resolved when completing
    if (task.status === 'completed' && !task.date_resolved) {
      task.date_resolved = new Date().toISOString().slice(0, 10);
    }
    // Clear date_resolved if moving back from completed
    if (task.status !== 'completed') {
      task.date_resolved = '';
    }
    window.App.showSpinner();
    try {
      await API.updateMonthEndTask(idx, task);
      await load();
    } catch (e) { alert('Error updating task: ' + e.message); }
    finally { window.App.hideSpinner(); }
  }

  async function exportPdf() {
    window.App.showSpinner();
    try {
      const res = await API.exportMonthEndPdf(_selectedMonth, _selectedYear);
      if (res && res.success) {
        window.App.showToast('PDF exported successfully');
      } else if (res && res.error === 'Cancelled') {
        // user cancelled save dialog — no message needed
      } else {
        alert('Export failed: ' + (res ? res.error : 'Unknown error'));
      }
    } catch (e) { alert('Export error: ' + e.message); }
    finally { window.App.hideSpinner(); }
  }

  async function deleteTask(idx) {
    if (!confirm('Delete this task?')) return;
    window.App.showSpinner();
    try {
      await API.deleteMonthEndTask(idx);
      await load();
    } catch (e) { alert('Error deleting task: ' + e.message); }
    finally { window.App.hideSpinner(); }
  }

  return { load, showAddForm, editTask, cancelForm, saveTaskForm,
           toggleStatus, deleteTask, changeMonth, toggleDetail, exportPdf };
})();
