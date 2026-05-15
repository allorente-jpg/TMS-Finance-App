/**
 * nomina.js — Nomina (Payroll) tabbed page
 * Tabs: Consolidated | TMS | Landstar | QHE Mex
 */
const NominaPage = (() => {
  let _activeTab = 'tms';
  const fmt = Charts.fmt;

  const TABS = [
    { id: 'consolidated', label: 'Consolidated',    icon: '📊' },
    { id: 'tms',          label: 'TMS Payroll',     icon: '💰' },
    { id: 'landstar',     label: 'QHE USA Payroll', icon: '🚛' },
    { id: 'qhemex',       label: 'QHE Mex Payroll', icon: '🇲🇽' },
  ];

  async function load() {
    MonthFilter.render('mfNomina', () => { _loadActiveTab(); });
    _renderTabs();
    await _loadActiveTab();
  }

  function switchTab(tabId) {
    _activeTab = tabId;
    _renderTabs();
    _loadActiveTab();
  }

  function _renderTabs() {
    const container = document.getElementById('nominaContent');
    if (!container) return;

    let tabBar = document.getElementById('nominaTabBar');
    if (!tabBar) {
      tabBar = document.createElement('div');
      tabBar.id = 'nominaTabBar';
      tabBar.className = 'strat-year-tabs';
      tabBar.style.marginBottom = '18px';
      container.prepend(tabBar);
    }

    tabBar.innerHTML = TABS.map(t =>
      `<button class="strat-year-tab${t.id === _activeTab ? ' active' : ''}"
        onclick="window.NominaPage.switchTab('${t.id}')">
        <span class="strat-year-num">${t.icon}</span>
        <span class="strat-year-label">${t.label}</span>
      </button>`
    ).join('');

    let contentArea = document.getElementById('nominaArea');
    if (!contentArea) {
      contentArea = document.createElement('div');
      contentArea.id = 'nominaArea';
      container.appendChild(contentArea);
    }
  }

  async function _loadActiveTab() {
    const area = document.getElementById('nominaArea');
    if (!area) return;

    if (_activeTab === 'tms') {
      area.innerHTML = `
        <div class="empty-state" id="payrollEmpty">
          <div class="empty-state-icon">💰</div>
          <div class="empty-state-title">No payroll data loaded</div>
          <div class="empty-state-desc">Upload your Intuit Payroll CSV file to view headcount, cost trends, and employee breakdowns.</div>
          <button class="empty-state-btn" onclick="window.PayrollPage.uploadPayroll()">Upload Intuit Payroll CSV</button>
        </div>
        <div id="payrollDashboard" style="display:none">
          <div class="kpi-row" id="payrollKpiRow"></div>
          <div class="chart-row two-col">
            <div class="chart-card">
              <div class="chart-title">Headcount by Year</div>
              <div class="chart-container" id="chartPayrollHeadcount" style="height:260px"></div>
            </div>
            <div class="chart-card">
              <div class="chart-title">Total Payroll Cost by Year</div>
              <div class="chart-container" id="chartPayrollCost" style="height:260px"></div>
            </div>
          </div>
          <div class="chart-row two-col">
            <div class="chart-card">
              <div class="chart-title">Avg Cost per Employee</div>
              <div class="chart-container" id="chartPayrollAvgCost" style="height:260px"></div>
            </div>
            <div class="chart-card">
              <div class="chart-title">Cost per Hour</div>
              <div class="chart-container" id="chartPayrollCostPerHour" style="height:260px"></div>
            </div>
          </div>
          <div id="payrollTopEmployees"></div>
          <div id="payrollLocCostTable" style="margin-top:16px"></div>
          <div id="payrollLocHcTable" style="margin-top:16px"></div>
          <div id="payrollYearlySummary" style="margin-top:16px"></div>
        </div>
        <div id="contractorPayrollSection" style="margin-top:32px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;padding-bottom:8px;border-bottom:2px solid #D97706">
            <span style="font-size:16px;font-weight:700;color:#1E293B">Contractor Payments — Source: Intuit Payroll</span>
            <button class="export-btn" onclick="window.PayrollPage.uploadContractorPayments()" style="font-size:11px">Upload Contractor Payments</button>
          </div>
          <div class="empty-state" id="contractorPayEmpty">
            <div class="empty-state-icon">📋</div>
            <div class="empty-state-title">No contractor payment data loaded</div>
            <div class="empty-state-desc">Upload the Contractor Payments Excel file from Intuit Payroll.</div>
            <button class="empty-state-btn" onclick="window.PayrollPage.uploadContractorPayments()">Upload Contractor Payments</button>
          </div>
          <div class="kpi-row" id="contractorPayKpiRow"></div>
          <div id="contractorPayYearly" style="margin-top:16px"></div>
          <div id="contractorPayTop" style="margin-top:16px"></div>
        </div>`;
      await PayrollPage.load();
    } else if (_activeTab === 'consolidated') {
      await _loadConsolidated(area);
    } else if (_activeTab === 'landstar') {
      await _loadLandstarPayroll(area);
    } else if (_activeTab === 'qhemex') {
      await _loadQheMexPayroll(area);
    }
  }

  // ─── Consolidated Payroll ──────────────────────────────────────────────
  async function _loadConsolidated(area) {
    area.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading consolidated payroll...</div>';
    window.App.showSpinner();

    let tmsData = null, lsData = null, mxData = null, mxRates = {};
    try {
      const results = await Promise.allSettled([
        API.getPayroll(),
        API.getLandstarPayroll(),
        API.getQheMexPayroll(),
        API.getMxnExchangeRates(),
      ]);
      const val = i => results[i].status === 'fulfilled' ? results[i].value : null;
      tmsData = val(0);
      lsData  = val(1);
      mxData  = val(2);
      mxRates = val(3) || {};
    } catch (_) { /* ignore */ }

    window.App.hideSpinner();

    const tmsYearly = (tmsData && !tmsData.error) ? (tmsData.yearly || []) : [];
    const lsYearly = (lsData && !lsData.error) ? (lsData.yearly || []) : [];
    const mxYearlyRaw = (mxData && !mxData.error) ? (mxData.yearly || []) : [];

    // Convert QHE Mex from MXN to USD using saved exchange rates
    const mxYearlyUsd = mxYearlyRaw.map(yr => {
      const rate = mxRates[String(yr.year)];
      if (!rate || rate <= 0) return null; // skip years without a rate
      return {
        year: yr.year,
        headcount: yr.headcount,
        total_gross: yr.total_gross / rate,
        employer_taxes: yr.employer_taxes / rate,
        total_cost: yr.total_cost / rate,
        total_hours: yr.total_hours || 0,
        avg_cost_per_emp: yr.avg_cost_per_emp / rate,
        cost_per_hour: 0,
      };
    }).filter(Boolean);

    // Track which MXN years are missing rates for a warning
    const mxMissingRates = mxYearlyRaw.filter(yr => !mxRates[String(yr.year)] || mxRates[String(yr.year)] <= 0).map(yr => yr.year);

    if (!tmsYearly.length && !lsYearly.length && !mxYearlyUsd.length && !mxMissingRates.length) {
      area.innerHTML = `<div class="empty-state"><div class="empty-state-icon">📊</div>
        <div class="empty-state-title">No Payroll Data</div>
        <div class="empty-state-desc">Load TMS, QHE USA, or QHE Mex payroll data first.</div></div>`;
      return;
    }

    // Merge by year
    const yearMap = {};
    const addToMap = (rows, source) => {
      rows.forEach(yr => {
        if (!yearMap[yr.year]) yearMap[yr.year] = { year: yr.year, headcount: 0, total_gross: 0, employer_taxes: 0, total_cost: 0, total_hours: 0, sources: [] };
        const m = yearMap[yr.year];
        m.headcount += yr.headcount || 0;
        m.total_gross += yr.total_gross || 0;
        m.employer_taxes += yr.employer_taxes || 0;
        m.total_cost += yr.total_cost || 0;
        m.total_hours += yr.total_hours || 0;
        m.sources.push(source);
      });
    };
    addToMap(tmsYearly, 'TMS');
    addToMap(lsYearly, 'QHE USA');
    addToMap(mxYearlyUsd, 'QHE Mex');

    // Always add QHE Mex headcount even when rate is missing (headcount is not currency-dependent)
    mxYearlyRaw.forEach(yr => {
      const rate = mxRates[String(yr.year)];
      if (!rate || rate <= 0) {
        // Rate missing — only add headcount, not financial data
        if (!yearMap[yr.year]) yearMap[yr.year] = { year: yr.year, headcount: 0, total_gross: 0, employer_taxes: 0, total_cost: 0, total_hours: 0, sources: [] };
        yearMap[yr.year].headcount += yr.headcount || 0;
        if (!yearMap[yr.year].sources.includes('QHE Mex')) yearMap[yr.year].sources.push('QHE Mex*');
      }
    });

    const consolidated = Object.values(yearMap).sort((a, b) => a.year - b.year);
    consolidated.forEach(yr => {
      yr.avg_cost_per_emp = yr.headcount > 0 ? yr.total_cost / yr.headcount : 0;
      yr.cost_per_hour = yr.total_hours > 0 ? yr.total_cost / yr.total_hours : 0;
    });

    _renderConsolidated(area, consolidated, tmsYearly, lsYearly, mxYearlyUsd, mxYearlyRaw, mxMissingRates);
  }

  function _renderConsolidated(area, consolidated, tmsYearly, lsYearly, mxYearlyUsd, mxYearlyRaw, mxMissingRates) {
    const cur = consolidated[consolidated.length - 1];
    const pri = consolidated.length >= 2 ? consolidated[consolidated.length - 2] : null;

    function delta(c, p) {
      if (!p) return '';
      const pct = ((c - p) / Math.abs(p) * 100).toFixed(1);
      const cls = c >= p ? 'kpi-delta positive' : 'kpi-delta negative';
      return `<div class="${cls}">${c >= p ? '+' : ''}${pct}% YoY</div>`;
    }

    let html = '';

    // Warning if QHE Mex rates are missing
    if (mxMissingRates && mxMissingRates.length) {
      html += `<div style="background:#FEF3C7;border:1px solid #F59E0B;border-radius:8px;padding:10px 16px;margin-bottom:14px;display:flex;align-items:center;gap:8px">
        <span style="font-size:16px">⚠️</span>
        <div>
          <div style="font-size:12px;font-weight:700;color:#92400E">QHE Mex exchange rates missing for: ${mxMissingRates.join(', ')}</div>
          <div style="font-size:11px;color:#92400E">QHE Mex payroll for those years is excluded from consolidated totals. Set rates in the QHE Mex Payroll tab.</div>
        </div>
      </div>`;
    }

    html += `<div style="display:inline-block;padding:3px 10px;border-radius:5px;background:#EFF6FF;color:#2563EB;font-size:10px;font-weight:600;margin-bottom:12px">All amounts in USD · QHE Mex converted at saved MXN/USD rates</div>`;

    // KPIs
    html += `<div class="kpi-row">
      <div class="kpi-card blue">
        <div class="kpi-label">Total Headcount (${cur.year})</div>
        <div class="kpi-value">${cur.headcount}</div>
        ${pri ? delta(cur.headcount, pri.headcount) : ''}
      </div>
      <div class="kpi-card green">
        <div class="kpi-label">Total Payroll Cost</div>
        <div class="kpi-value">${fmt(cur.total_cost)}</div>
        ${pri ? delta(cur.total_cost, pri.total_cost) : ''}
      </div>
      <div class="kpi-card yellow">
        <div class="kpi-label">Avg Cost / Employee</div>
        <div class="kpi-value">${fmt(cur.avg_cost_per_emp)}</div>
        ${pri ? delta(cur.avg_cost_per_emp, pri.avg_cost_per_emp) : ''}
      </div>
      <div class="kpi-card navy">
        <div class="kpi-label">Cost per Hour</div>
        <div class="kpi-value">$${cur.cost_per_hour.toFixed(2)}</div>
        ${pri ? delta(cur.cost_per_hour, pri.cost_per_hour) : ''}
      </div>
    </div>`;

    // Charts
    html += `<div class="chart-row two-col" style="margin-top:16px">
      <div class="chart-card"><div class="chart-title">Headcount by Year — Consolidated</div><div class="chart-container" id="chartConPayHeadcount" style="height:260px"></div></div>
      <div class="chart-card"><div class="chart-title">Total Payroll Cost by Year — Consolidated</div><div class="chart-container" id="chartConPayCost" style="height:260px"></div></div>
    </div>
    <div class="chart-row two-col" style="margin-top:12px">
      <div class="chart-card"><div class="chart-title">Avg Cost per Employee — Consolidated</div><div class="chart-container" id="chartConPayAvg" style="height:260px"></div></div>
      <div class="chart-card"><div class="chart-title">Cost per Hour — Consolidated</div><div class="chart-container" id="chartConPayHour" style="height:260px"></div></div>
    </div>`;

    // Yearly Summary Table
    html += `<div class="table-card" style="margin-top:16px">
      <div class="table-header"><div class="table-header-title">Consolidated Yearly Payroll Summary</div></div>
      <div class="table-wrap"><table><thead><tr>
        <th style="text-align:left">Year</th>
        <th style="text-align:right">Headcount</th>
        <th style="text-align:right">Total Gross</th>
        <th style="text-align:right">Employer Taxes</th>
        <th style="text-align:right">Total Cost</th>
        <th style="text-align:right">Avg Cost/Emp</th>
        <th style="text-align:right">Total Hours</th>
        <th style="text-align:right">Cost/Hour</th>
        <th style="text-align:left">Sources</th>
      </tr></thead><tbody>`;
    consolidated.forEach(yr => {
      html += `<tr>
        <td style="font-weight:600">${yr.year}</td>
        <td style="text-align:right">${yr.headcount}</td>
        <td style="text-align:right">${fmt(yr.total_gross)}</td>
        <td style="text-align:right">${fmt(yr.employer_taxes)}</td>
        <td style="text-align:right">${fmt(yr.total_cost)}</td>
        <td style="text-align:right">${fmt(yr.avg_cost_per_emp)}</td>
        <td style="text-align:right">${yr.total_hours.toFixed(0)}</td>
        <td style="text-align:right">$${yr.cost_per_hour.toFixed(2)}</td>
        <td>${[...new Set(yr.sources)].join(', ')}</td>
      </tr>`;
    });
    html += `</tbody></table></div></div>`;

    area.innerHTML = html;

    // Render charts — stacked bars by entity
    const allYears = consolidated.map(y => String(y.year));
    const chartCfg = { responsive: true, displayModeBar: false };
    const margin = { t: 40, b: 30, l: 50, r: 10 };
    const hiddenY = { showticklabels: false, showgrid: false, zeroline: false };
    const tmsMap = Object.fromEntries(tmsYearly.map(y => [y.year, y]));
    const lsMap = Object.fromEntries(lsYearly.map(y => [y.year, y]));
    const mxUsdMap = Object.fromEntries((mxYearlyUsd || []).map(y => [y.year, y]));
    const mxRawMap = Object.fromEntries((mxYearlyRaw || []).map(y => [y.year, y]));

    // Headcount — stacked (use raw headcount, not USD-dependent)
    const hcEl = document.getElementById('chartConPayHeadcount');
    if (hcEl && typeof Plotly !== 'undefined') {
      const tmsHc = allYears.map(yr => (tmsMap[yr]?.headcount || 0));
      const lsHc = allYears.map(yr => (lsMap[yr]?.headcount || 0));
      const mxHc = allYears.map(yr => (mxRawMap[yr]?.headcount || 0));
      const totalHc = allYears.map((_, i) => tmsHc[i] + lsHc[i] + mxHc[i]);
      const hcAnnotations = allYears.map((yr, i) => ({
        x: yr, y: totalHc[i], text: `<b>${totalHc[i]}</b>`, showarrow: false, yshift: 14, font: { size: 12, color: '#1B3A5C' },
      }));
      Plotly.newPlot(hcEl, [
        { x: allYears, y: tmsHc, name: 'TMS', type: 'bar', marker: { color: '#2563EB' }, text: tmsHc.map(v => v || ''), textposition: 'inside', cliponaxis: false, textfont: { size: 10, color: '#fff' }, insidetextanchor: 'middle' },
        { x: allYears, y: lsHc, name: 'QHE USA', type: 'bar', marker: { color: '#D97706' }, text: lsHc.map(v => v || ''), textposition: 'inside', cliponaxis: false, textfont: { size: 10, color: '#fff' }, insidetextanchor: 'middle' },
        { x: allYears, y: mxHc, name: 'QHE Mex', type: 'bar', marker: { color: '#16A34A' }, text: mxHc.map(v => v || ''), textposition: 'inside', cliponaxis: false, textfont: { size: 10, color: '#fff' }, insidetextanchor: 'middle' },
      ], { barmode: 'stack', margin, yaxis: hiddenY, annotations: hcAnnotations, legend: { orientation: 'h', y: -0.15, font: { size: 11 } } }, chartCfg);
    }

    // Total Cost — stacked
    const costEl = document.getElementById('chartConPayCost');
    if (costEl && typeof Plotly !== 'undefined') {
      const tmsCost = allYears.map(yr => (tmsMap[yr]?.total_cost || 0));
      const lsCost = allYears.map(yr => (lsMap[yr]?.total_cost || 0));
      const mxCost = allYears.map(yr => (mxUsdMap[yr]?.total_cost || 0));
      const totalCost = allYears.map((_, i) => tmsCost[i] + lsCost[i] + mxCost[i]);
      const costAnnotations = allYears.map((yr, i) => ({
        x: yr, y: totalCost[i], text: `<b>${fmt(totalCost[i])}</b>`, showarrow: false, yshift: 14, font: { size: 11, color: '#1B3A5C' },
      }));
      Plotly.newPlot(costEl, [
        { x: allYears, y: tmsCost, name: 'TMS', type: 'bar', marker: { color: '#2563EB' }, text: tmsCost.map(v => fmt(v)), textposition: 'inside', cliponaxis: false, textfont: { size: 10, color: '#fff' }, insidetextanchor: 'middle' },
        { x: allYears, y: lsCost, name: 'QHE USA', type: 'bar', marker: { color: '#D97706' }, text: lsCost.map(v => fmt(v)), textposition: 'inside', cliponaxis: false, textfont: { size: 10, color: '#fff' }, insidetextanchor: 'middle' },
        { x: allYears, y: mxCost, name: 'QHE Mex', type: 'bar', marker: { color: '#16A34A' }, text: mxCost.map(v => fmt(v)), textposition: 'inside', cliponaxis: false, textfont: { size: 10, color: '#fff' }, insidetextanchor: 'middle' },
      ], { barmode: 'stack', margin, yaxis: hiddenY, annotations: costAnnotations, legend: { orientation: 'h', y: -0.15, font: { size: 11 } } }, chartCfg);
    }

    // Avg Cost per Employee — line (consolidated only)
    const avgEl = document.getElementById('chartConPayAvg');
    if (avgEl && typeof Plotly !== 'undefined') {
      const avgs = consolidated.map(y => y.avg_cost_per_emp);
      Plotly.newPlot(avgEl, [{
        x: allYears, y: avgs, type: 'scatter', mode: 'lines+markers+text',
        line: { color: '#16A34A', width: 2.5 }, marker: { color: '#fff', size: 8, line: { color: '#16A34A', width: 2 } },
        text: avgs.map(v => fmt(v)), textposition: 'top center', cliponaxis: false, textfont: { size: 11, color: '#16A34A' },
      }], { margin, yaxis: hiddenY, showlegend: false }, chartCfg);
    }

    // Cost per Hour — line (consolidated only)
    const hourEl = document.getElementById('chartConPayHour');
    if (hourEl && typeof Plotly !== 'undefined') {
      const hours = consolidated.map(y => y.cost_per_hour);
      Plotly.newPlot(hourEl, [{
        x: allYears, y: hours, type: 'scatter', mode: 'lines+markers+text',
        line: { color: '#DC2626', width: 2.5 }, marker: { color: '#fff', size: 8, line: { color: '#DC2626', width: 2 } },
        text: hours.map(v => '$' + v.toFixed(2)), textposition: 'top center', cliponaxis: false, textfont: { size: 11, color: '#DC2626' },
      }], { margin, yaxis: hiddenY, showlegend: false }, chartCfg);
    }
  }

  // ─── Landstar Payroll ──────────────────────────────────────────────────
  async function _loadLandstarPayroll(area) {
    area.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading Landstar payroll...</div>';
    try {
      const data = await API.getLandstarPayroll();
      if (data.error) {
        area.innerHTML = `<div class="empty-state">
          <div class="empty-state-icon">🚛</div>
          <div class="empty-state-title">Landstar Nomina</div>
          <div class="empty-state-desc">${data.error}</div>
        </div>`;
        return;
      }
      _renderLandstarPayroll(area, data);
    } catch (e) {
      area.innerHTML = `<div class="empty-state"><div class="empty-state-icon">⚠️</div><div class="empty-state-title">Error</div><div class="empty-state-desc">${e.message}</div></div>`;
    }
  }

  function _renderLandstarPayroll(area, data) {
    const { yearly, current_year, top_employees } = data;
    if (!yearly || !yearly.length) { area.innerHTML = '<div class="empty-state"><div class="empty-state-desc">No data available</div></div>'; return; }

    const cur = yearly.find(y => y.year === current_year) || yearly[yearly.length - 1];
    const pri = yearly.length >= 2 ? yearly[yearly.length - 2] : null;

    function delta(cur, pri) {
      if (!pri || !pri) return '';
      const pct = pri ? ((cur - pri) / Math.abs(pri) * 100).toFixed(1) : 0;
      const cls = cur >= pri ? 'kpi-delta positive' : 'kpi-delta negative';
      return `<div class="${cls}">${cur >= pri ? '+' : ''}${pct}% YoY</div>`;
    }

    let html = '';

    // KPIs
    html += `<div class="kpi-row">
      <div class="kpi-card blue">
        <div class="kpi-label">Headcount (${current_year})</div>
        <div class="kpi-value">${cur.headcount}</div>
        ${pri ? delta(cur.headcount, pri.headcount) : ''}
      </div>
      <div class="kpi-card green">
        <div class="kpi-label">Total Payroll Cost</div>
        <div class="kpi-value">${fmt(cur.total_cost)}</div>
        ${pri ? delta(cur.total_cost, pri.total_cost) : ''}
      </div>
      <div class="kpi-card yellow">
        <div class="kpi-label">Avg Cost / Employee</div>
        <div class="kpi-value">${fmt(cur.avg_cost_per_emp)}</div>
        ${pri ? delta(cur.avg_cost_per_emp, pri.avg_cost_per_emp) : ''}
      </div>
      <div class="kpi-card navy">
        <div class="kpi-label">Cost per Hour</div>
        <div class="kpi-value">$${cur.cost_per_hour.toFixed(2)}</div>
        ${pri ? delta(cur.cost_per_hour, pri.cost_per_hour) : ''}
      </div>
    </div>`;

    // Charts
    html += `<div class="chart-row two-col" style="margin-top:16px">
      <div class="chart-card"><div class="chart-title">Headcount by Year</div><div class="chart-container" id="chartLsPayHeadcount" style="height:260px"></div></div>
      <div class="chart-card"><div class="chart-title">Total Payroll Cost by Year</div><div class="chart-container" id="chartLsPayCost" style="height:260px"></div></div>
    </div>
    <div class="chart-row two-col" style="margin-top:12px">
      <div class="chart-card"><div class="chart-title">Avg Cost per Employee</div><div class="chart-container" id="chartLsPayAvg" style="height:260px"></div></div>
      <div class="chart-card"><div class="chart-title">Cost per Hour</div><div class="chart-container" id="chartLsPayHour" style="height:260px"></div></div>
    </div>`;

    // Top Employees table
    html += `<div class="table-card" style="margin-top:16px">
      <div class="table-header"><div class="table-header-title">Top Employees — ${current_year}</div></div>
      <div class="table-wrap"><table><thead><tr>
        <th style="text-align:left">Employee</th>
        <th style="text-align:right">Gross Pay</th>
        <th style="text-align:right">Total Cost</th>
        <th style="text-align:right">Hours</th>
        <th style="text-align:right">Pay Periods</th>
      </tr></thead><tbody>`;
    (top_employees || []).forEach(emp => {
      html += `<tr>
        <td>${emp.name}</td>
        <td style="text-align:right">${fmt(emp.gross)}</td>
        <td style="text-align:right">${fmt(emp.total_cost)}</td>
        <td style="text-align:right">${emp.hours.toFixed(0)}</td>
        <td style="text-align:right">${emp.pay_periods}</td>
      </tr>`;
    });
    html += `</tbody></table></div></div>`;

    // Yearly Summary table
    html += `<div class="table-card" style="margin-top:16px">
      <div class="table-header"><div class="table-header-title">Yearly Payroll Summary</div></div>
      <div class="table-wrap"><table><thead><tr>
        <th style="text-align:left">Year</th>
        <th style="text-align:right">Headcount</th>
        <th style="text-align:right">Total Gross</th>
        <th style="text-align:right">Employer Taxes</th>
        <th style="text-align:right">Total Cost</th>
        <th style="text-align:right">Avg Cost/Emp</th>
        <th style="text-align:right">Total Hours</th>
        <th style="text-align:right">Cost/Hour</th>
      </tr></thead><tbody>`;
    yearly.forEach(yr => {
      html += `<tr>
        <td style="font-weight:600">${yr.year}</td>
        <td style="text-align:right">${yr.headcount}</td>
        <td style="text-align:right">${fmt(yr.total_gross)}</td>
        <td style="text-align:right">${fmt(yr.employer_taxes)}</td>
        <td style="text-align:right">${fmt(yr.total_cost)}</td>
        <td style="text-align:right">${fmt(yr.avg_cost_per_emp)}</td>
        <td style="text-align:right">${yr.total_hours.toFixed(0)}</td>
        <td style="text-align:right">$${yr.cost_per_hour.toFixed(2)}</td>
      </tr>`;
    });
    html += `</tbody></table></div></div>`;

    area.innerHTML = html;

    // Render charts
    const years = yearly.map(y => String(y.year));
    const chartCfg = { responsive: true, displayModeBar: false };
    const margin = { t: 40, b: 30, l: 50, r: 10 };
    const hiddenY = { showticklabels: false, showgrid: false, zeroline: false };

    // Headcount
    const hcEl = document.getElementById('chartLsPayHeadcount');
    if (hcEl && typeof Plotly !== 'undefined') {
      const counts = yearly.map(y => y.headcount);
      Plotly.newPlot(hcEl, [{
        x: years, y: counts, type: 'bar', marker: { color: '#2563EB' },
        text: counts.map(String), textposition: 'outside', cliponaxis: false, textfont: { size: 12, color: '#1B3A5C' },
      }], { margin, yaxis: hiddenY, showlegend: false }, chartCfg);
    }

    // Total Cost
    const costEl = document.getElementById('chartLsPayCost');
    if (costEl && typeof Plotly !== 'undefined') {
      const costs = yearly.map(y => y.total_cost);
      Plotly.newPlot(costEl, [{
        x: years, y: costs, type: 'bar', marker: { color: '#16A34A' },
        text: costs.map(v => fmt(v)), textposition: 'outside', cliponaxis: false, textfont: { size: 11, color: '#1B3A5C' },
      }], { margin, yaxis: hiddenY, showlegend: false }, chartCfg);
    }

    // Avg Cost per Employee
    const avgEl = document.getElementById('chartLsPayAvg');
    if (avgEl && typeof Plotly !== 'undefined') {
      const avgs = yearly.map(y => y.avg_cost_per_emp);
      Plotly.newPlot(avgEl, [{
        x: years, y: avgs, type: 'scatter', mode: 'lines+markers+text',
        line: { color: '#16A34A', width: 2.5 }, marker: { color: '#fff', size: 8, line: { color: '#16A34A', width: 2 } },
        text: avgs.map(v => fmt(v)), textposition: 'top center', cliponaxis: false, textfont: { size: 11, color: '#16A34A' },
      }], { margin, yaxis: hiddenY, showlegend: false }, chartCfg);
    }

    // Cost per Hour
    const hourEl = document.getElementById('chartLsPayHour');
    if (hourEl && typeof Plotly !== 'undefined') {
      const hours = yearly.map(y => y.cost_per_hour);
      Plotly.newPlot(hourEl, [{
        x: years, y: hours, type: 'scatter', mode: 'lines+markers+text',
        line: { color: '#DC2626', width: 2.5 }, marker: { color: '#fff', size: 8, line: { color: '#DC2626', width: 2 } },
        text: hours.map(v => '$' + v.toFixed(2)), textposition: 'top center', cliponaxis: false, textfont: { size: 11, color: '#DC2626' },
      }], { margin, yaxis: hiddenY, showlegend: false }, chartCfg);
    }
  }

  // ─── QHE Mexico Payroll ────────────────────────────────────────────────
  let _mxCurrency = 'MXN';  // 'MXN' or 'USD'
  let _mxRates = {};        // { "2022": 20.13, "2023": 17.05, ... }
  let _mxData = null;       // cached API response

  async function _loadQheMexPayroll(area) {
    area.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading QHE Mexico payroll...</div>';
    try {
      const [data, rates] = await Promise.all([
        API.getQheMexPayroll(),
        API.getMxnExchangeRates().catch(() => ({})),
      ]);
      if (data.error) {
        area.innerHTML = `<div class="empty-state">
          <div class="empty-state-icon">🇲🇽</div>
          <div class="empty-state-title">QHE Mex Nomina</div>
          <div class="empty-state-desc">${data.error}</div>
        </div>`;
        return;
      }
      _mxData = data;
      _mxRates = rates || {};
      _renderQheMexPayroll(area);
    } catch (e) {
      area.innerHTML = `<div class="empty-state"><div class="empty-state-icon">⚠️</div><div class="empty-state-title">Error</div><div class="empty-state-desc">${e.message}</div></div>`;
    }
  }

  function _mxConvert(val, year) {
    if (_mxCurrency === 'MXN' || !val) return val;
    const rate = _mxRates[String(year)];
    if (!rate || rate <= 0) return null;  // null = cannot convert
    return val / rate;
  }

  function _mxFmt(val, year) {
    if (val == null) return '';
    if (_mxCurrency === 'USD') {
      const converted = _mxConvert(val, year);
      if (converted == null) return '<span style="color:#DC2626" title="Set exchange rate for this year">N/A</span>';
      return Charts.fmt(converted);
    }
    const abs = Math.abs(val);
    if (abs >= 1000000) return `$${(val / 1000000).toFixed(1)}M`;
    if (abs >= 1000) return `$${(val / 1000).toFixed(0)}K`;
    return `$${val.toFixed(0)}`;
  }

  function _mxLabel() { return _mxCurrency === 'USD' ? 'USD' : 'MXN'; }

  function _mxAllRatesSet() {
    if (_mxCurrency === 'MXN') return true;
    const years = _mxData?.years || [];
    return years.every(y => _mxRates[String(y)] > 0);
  }

  function _switchMxCurrency(mode) {
    _mxCurrency = mode;
    const area = document.getElementById('nominaArea');
    if (area && _mxData) _renderQheMexPayroll(area);
  }

  async function _saveMxRate(year, value) {
    const rate = parseFloat(value);
    if (isNaN(rate) || rate <= 0) {
      delete _mxRates[String(year)];
    } else {
      _mxRates[String(year)] = rate;
    }
    await API.saveMxnExchangeRates(_mxRates);
    // Re-render if in USD mode
    if (_mxCurrency === 'USD') {
      const area = document.getElementById('nominaArea');
      if (area && _mxData) _renderQheMexPayroll(area);
    }
  }

  function _renderQheMexPayroll(area) {
    const data = _mxData;
    const { yearly, current_year, top_employees, employee_detail } = data;
    if (!yearly || !yearly.length) { area.innerHTML = '<div class="empty-state"><div class="empty-state-desc">No data available</div></div>'; return; }

    const cur = yearly.find(y => y.year === current_year) || yearly[yearly.length - 1];
    const pri = yearly.length >= 2 ? yearly[yearly.length - 2] : null;
    const isUSD = _mxCurrency === 'USD';
    const cLabel = _mxLabel();

    function delta(curVal, priVal) {
      if (!pri || priVal == null || priVal === 0) return '';
      const pct = ((curVal - priVal) / Math.abs(priVal) * 100).toFixed(1);
      const cls = curVal >= priVal ? 'kpi-delta positive' : 'kpi-delta negative';
      return `<div class="${cls}">${curVal >= priVal ? '+' : ''}${pct}% YoY</div>`;
    }

    let html = '';

    // ── Currency toggle + Exchange rate panel ──────────────────────────
    const mxnActive = !isUSD ? 'background:#16A34A;color:#fff;border-color:#16A34A' : 'background:#fff;color:#374151;border-color:#E5E7EB';
    const usdActive = isUSD ? 'background:#2563EB;color:#fff;border-color:#2563EB' : 'background:#fff;color:#374151;border-color:#E5E7EB';

    html += `<div style="display:flex;align-items:center;gap:16px;margin-bottom:16px;flex-wrap:wrap">
      <div style="display:flex;align-items:center;gap:0">
        <button onclick="window.NominaPage.switchMxCurrency('MXN')" style="padding:8px 16px;border:2px solid;border-radius:8px 0 0 8px;font-size:12px;font-weight:700;cursor:pointer;transition:all 0.15s;${mxnActive}">🇲🇽 MXN Pesos</button>
        <button onclick="window.NominaPage.switchMxCurrency('USD')" style="padding:8px 16px;border:2px solid;border-radius:0 8px 8px 0;font-size:12px;font-weight:700;cursor:pointer;transition:all 0.15s;margin-left:-2px;${usdActive}">🇺🇸 USD Dollars</button>
      </div>
      <div style="font-size:11px;color:#6B7280">Source: Concentrado Nomina.pdf</div>
    </div>`;

    // Exchange rate inputs (always visible, highlighted when in USD mode)
    const dataYears = data.years || [];
    html += `<div id="mxRatePanel" style="background:${isUSD ? '#EFF6FF' : '#F9FAFB'};border:${isUSD ? '2px solid #2563EB' : '1px solid #E5E7EB'};border-radius:10px;padding:14px 18px;margin-bottom:16px;transition:all 0.2s">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
        <span style="font-size:13px;font-weight:700;color:${isUSD ? '#1D4ED8' : '#374151'}">MXN/USD Exchange Rates</span>
        <span style="font-size:10px;color:#6B7280;background:#F3F4F6;padding:2px 8px;border-radius:4px">Pesos per Dollar</span>
        ${isUSD && !_mxAllRatesSet() ? '<span style="font-size:10px;color:#DC2626;font-weight:600">Set all rates to view USD values</span>' : ''}
      </div>
      <div style="display:flex;gap:12px;flex-wrap:wrap">`;

    dataYears.forEach(yr => {
      const rate = _mxRates[String(yr)] || '';
      const hasRate = rate > 0;
      const borderColor = isUSD && !hasRate ? '#DC2626' : (hasRate ? '#16A34A' : '#E5E7EB');
      html += `<div style="display:flex;flex-direction:column;gap:2px">
        <label style="font-size:10px;font-weight:700;color:#6B7280;text-transform:uppercase;letter-spacing:0.5px">FY${yr}</label>
        <input type="number" step="0.01" min="0" placeholder="e.g. 17.05"
          value="${rate}" id="mxRate_${yr}"
          onchange="window.NominaPage.saveMxRate(${yr}, this.value)"
          style="width:100px;padding:6px 8px;border:2px solid ${borderColor};border-radius:6px;font-size:12px;font-weight:600;text-align:center;transition:border-color 0.2s;${hasRate ? 'background:#F0FDF4' : ''}">
      </div>`;
    });

    html += `</div></div>`;

    // KPIs
    html += `<div class="kpi-row">
      <div class="kpi-card blue">
        <div class="kpi-label">Headcount (${current_year})</div>
        <div class="kpi-value">${cur.headcount}</div>
        ${pri ? delta(cur.headcount, pri.headcount) : ''}
      </div>
      <div class="kpi-card green">
        <div class="kpi-label">Total Payroll Cost (${cLabel})</div>
        <div class="kpi-value">${_mxFmt(cur.total_cost, current_year)}</div>
        ${pri ? delta(cur.total_cost, pri.total_cost) : ''}
      </div>
      <div class="kpi-card yellow">
        <div class="kpi-label">Avg Cost / Employee (${cLabel})</div>
        <div class="kpi-value">${_mxFmt(cur.avg_cost_per_emp, current_year)}</div>
        ${pri ? delta(cur.avg_cost_per_emp, pri.avg_cost_per_emp) : ''}
      </div>
      <div class="kpi-card navy">
        <div class="kpi-label">Employer Taxes (${cLabel})</div>
        <div class="kpi-value">${_mxFmt(cur.employer_taxes, current_year)}</div>
        ${pri ? delta(cur.employer_taxes, pri.employer_taxes) : ''}
      </div>
    </div>`;

    // Charts
    html += `<div class="chart-row two-col" style="margin-top:16px">
      <div class="chart-card"><div class="chart-title">Headcount by Year</div><div class="chart-container" id="chartMxPayHeadcount" style="height:260px"></div></div>
      <div class="chart-card"><div class="chart-title">Total Payroll Cost by Year (${cLabel})</div><div class="chart-container" id="chartMxPayCost" style="height:260px"></div></div>
    </div>
    <div class="chart-row two-col" style="margin-top:12px">
      <div class="chart-card"><div class="chart-title">Avg Cost per Employee (${cLabel})</div><div class="chart-container" id="chartMxPayAvg" style="height:260px"></div></div>
      <div class="chart-card"><div class="chart-title">Cost Breakdown: Sueldos vs Impuestos + IMSS (${cLabel})</div><div class="chart-container" id="chartMxPayBreakdown" style="height:260px"></div></div>
    </div>`;

    // Top Employees table
    html += `<div class="table-card" style="margin-top:16px">
      <div class="table-header"><div class="table-header-title">Employees — FY${current_year} (${cLabel})</div></div>
      <div class="table-wrap"><table><thead><tr>
        <th style="text-align:left">#</th>
        <th style="text-align:left;min-width:200px">Employee</th>
        <th style="text-align:right">Sueldos y Salarios</th>
        <th style="text-align:right">Impuesto Nominas</th>
        <th style="text-align:right">Cuotas IMSS</th>
        <th style="text-align:right">Total Cost</th>
      </tr></thead><tbody>`;
    (top_employees || []).forEach((emp, i) => {
      html += `<tr>
        <td style="color:#9CA3AF;font-weight:600">${i + 1}</td>
        <td style="font-weight:600">${emp.name}</td>
        <td style="text-align:right">${_mxFmt(emp.gross, current_year)}</td>
        <td style="text-align:right">${_mxFmt(emp.impuesto_nomina || 0, current_year)}</td>
        <td style="text-align:right">${_mxFmt(emp.cuotas_imss || 0, current_year)}</td>
        <td style="text-align:right;font-weight:700">${_mxFmt(emp.total_cost, current_year)}</td>
      </tr>`;
    });
    html += `</tbody></table></div></div>`;

    // Yearly Summary table
    html += `<div class="table-card" style="margin-top:16px">
      <div class="table-header"><div class="table-header-title">Yearly Payroll Summary (${cLabel})</div></div>
      <div class="table-wrap"><table><thead><tr>
        <th style="text-align:left">Year</th>
        <th style="text-align:right">Headcount</th>
        <th style="text-align:right">Total Sueldos</th>
        <th style="text-align:right">Employer Taxes</th>
        <th style="text-align:right">Total Cost</th>
        <th style="text-align:right">Avg Cost/Emp</th>
        ${isUSD ? '<th style="text-align:right">Rate MXN/USD</th>' : ''}
      </tr></thead><tbody>`;
    yearly.forEach(yr => {
      const rate = _mxRates[String(yr.year)] || '';
      html += `<tr>
        <td style="font-weight:600">${yr.year}</td>
        <td style="text-align:right">${yr.headcount}</td>
        <td style="text-align:right">${_mxFmt(yr.total_gross, yr.year)}</td>
        <td style="text-align:right">${_mxFmt(yr.employer_taxes, yr.year)}</td>
        <td style="text-align:right;font-weight:700">${_mxFmt(yr.total_cost, yr.year)}</td>
        <td style="text-align:right">${_mxFmt(yr.avg_cost_per_emp, yr.year)}</td>
        ${isUSD ? `<td style="text-align:right;color:#6B7280">${rate ? rate.toFixed(2) : '—'}</td>` : ''}
      </tr>`;
    });
    html += `</tbody></table></div></div>`;

    // Multi-year employee detail table
    if (employee_detail && employee_detail.length) {
      const years = data.years || [];
      html += `<div class="table-card" style="margin-top:16px">
        <div class="table-header"><div class="table-header-title">Employee Detail — All Years (${cLabel})</div></div>
        <div class="table-wrap" style="overflow-x:auto"><table><thead><tr>
          <th style="text-align:left;min-width:200px;position:sticky;left:0;background:#fff;z-index:2">Employee</th>
          ${years.map(y => `<th style="text-align:right;min-width:110px">FY${y}</th>`).join('')}
          <th style="text-align:right;min-width:120px;font-weight:800">Grand Total</th>
        </tr></thead><tbody>`;
      employee_detail.forEach(emp => {
        // For grand total in USD, sum each year's converted value
        let grandTotal = 0;
        const cells = years.map(y => {
          const v = emp[y + '_total'] || 0;
          const converted = _mxConvert(v, y);
          if (converted != null) grandTotal += converted;
          return `<td style="text-align:right">${_mxFmt(v, y)}</td>`;
        }).join('');
        const gtDisplay = isUSD ? (_mxAllRatesSet() ? Charts.fmt(grandTotal) : '<span style="color:#DC2626">N/A</span>') : _mxFmt(emp.total_cost || 0, null);
        html += `<tr>
          <td style="font-weight:600;position:sticky;left:0;background:#fff;z-index:1;white-space:nowrap">${emp.name}</td>
          ${cells}
          <td style="text-align:right;font-weight:700">${isUSD ? gtDisplay : _mxFmt(emp.total_cost || 0, current_year)}</td>
        </tr>`;
      });
      // Totals row
      html += `<tr style="font-weight:700;border-top:2px solid #374151;background:#F8FAFC">
        <td style="position:sticky;left:0;background:#F8FAFC;z-index:1">Total</td>
        ${years.map(y => {
          const sum = employee_detail.reduce((s, e) => s + (e[y + '_total'] || 0), 0);
          return `<td style="text-align:right">${_mxFmt(sum, y)}</td>`;
        }).join('')}
        <td style="text-align:right">${isUSD && _mxAllRatesSet()
          ? Charts.fmt(years.reduce((s, y) => s + (employee_detail.reduce((ss, e) => ss + ((_mxConvert(e[y + '_total'] || 0, y)) || 0), 0)), 0))
          : _mxFmt(employee_detail.reduce((s, e) => s + (e.total_cost || 0), 0), current_year)}</td>
      </tr>`;
      html += `</tbody></table></div></div>`;
    }

    area.innerHTML = html;

    // Render charts
    const chartYears = yearly.map(y => String(y.year));
    const chartCfg = { responsive: true, displayModeBar: false };
    const margin = { t: 40, b: 30, l: 50, r: 10 };
    const hiddenY = { showticklabels: false, showgrid: false, zeroline: false };

    // Headcount
    const hcEl = document.getElementById('chartMxPayHeadcount');
    if (hcEl && typeof Plotly !== 'undefined') {
      const counts = yearly.map(y => y.headcount);
      Plotly.newPlot(hcEl, [{
        x: chartYears, y: counts, type: 'bar', marker: { color: '#16A34A' },
        text: counts.map(String), textposition: 'outside', cliponaxis: false, textfont: { size: 12, color: '#1B3A5C' },
      }], { margin, yaxis: hiddenY, showlegend: false }, chartCfg);
    }

    // Total Cost — stacked (sueldos + taxes)
    const costEl = document.getElementById('chartMxPayCost');
    if (costEl && typeof Plotly !== 'undefined') {
      const grossVals = yearly.map(y => isUSD ? (_mxConvert(y.total_gross, y.year) || 0) : y.total_gross);
      const taxVals = yearly.map(y => isUSD ? (_mxConvert(y.employer_taxes, y.year) || 0) : y.employer_taxes);
      const totals = yearly.map((y, i) => grossVals[i] + taxVals[i]);
      const annotations = chartYears.map((yr, i) => ({
        x: yr, y: totals[i], text: `<b>${isUSD ? Charts.fmt(totals[i]) : _mxFmt(yearly[i].total_cost, yearly[i].year)}</b>`, showarrow: false, yshift: 14, font: { size: 11, color: '#1B3A5C' },
      }));
      Plotly.newPlot(costEl, [
        { x: chartYears, y: grossVals, name: 'Sueldos', type: 'bar', marker: { color: '#16A34A' }, text: grossVals.map((v, i) => isUSD ? Charts.fmt(v) : _mxFmt(yearly[i].total_gross, yearly[i].year)), textposition: 'inside', textfont: { size: 10, color: '#fff' }, insidetextanchor: 'middle' },
        { x: chartYears, y: taxVals, name: 'Impuestos + IMSS', type: 'bar', marker: { color: '#D97706' }, text: taxVals.map((v, i) => isUSD ? Charts.fmt(v) : _mxFmt(yearly[i].employer_taxes, yearly[i].year)), textposition: 'inside', textfont: { size: 10, color: '#fff' }, insidetextanchor: 'middle' },
      ], { barmode: 'stack', margin, yaxis: hiddenY, annotations, legend: { orientation: 'h', y: -0.15, font: { size: 11 } } }, chartCfg);
    }

    // Avg Cost per Employee
    const avgEl = document.getElementById('chartMxPayAvg');
    if (avgEl && typeof Plotly !== 'undefined') {
      const avgs = yearly.map(y => isUSD ? (_mxConvert(y.avg_cost_per_emp, y.year) || 0) : y.avg_cost_per_emp);
      Plotly.newPlot(avgEl, [{
        x: chartYears, y: avgs, type: 'scatter', mode: 'lines+markers+text',
        line: { color: '#16A34A', width: 2.5 }, marker: { color: '#fff', size: 8, line: { color: '#16A34A', width: 2 } },
        text: avgs.map((v, i) => isUSD ? Charts.fmt(v) : _mxFmt(yearly[i].avg_cost_per_emp, yearly[i].year)), textposition: 'top center', cliponaxis: false, textfont: { size: 11, color: '#16A34A' },
      }], { margin, yaxis: hiddenY, showlegend: false }, chartCfg);
    }

    // Breakdown: Sueldos vs Impuesto vs IMSS per year
    const brkEl = document.getElementById('chartMxPayBreakdown');
    if (brkEl && typeof Plotly !== 'undefined' && employee_detail) {
      const sueldosVals = yearly.map(y => isUSD ? (_mxConvert(y.total_gross, y.year) || 0) : y.total_gross);
      const impuestoVals = [];
      const imssVals = [];
      data.years.forEach(yr => {
        let impSum = 0, imssSum = 0;
        employee_detail.forEach(emp => {
          impSum += emp[yr + '_impuesto'] || 0;
          imssSum += emp[yr + '_cuotas'] || 0;
        });
        impuestoVals.push(isUSD ? (_mxConvert(impSum, yr) || 0) : impSum);
        imssVals.push(isUSD ? (_mxConvert(imssSum, yr) || 0) : imssSum);
      });
      Plotly.newPlot(brkEl, [
        { x: chartYears, y: sueldosVals, name: 'Sueldos', type: 'bar', marker: { color: '#16A34A' } },
        { x: chartYears, y: impuestoVals, name: 'Impuesto Nominas', type: 'bar', marker: { color: '#2563EB' } },
        { x: chartYears, y: imssVals, name: 'Cuotas IMSS', type: 'bar', marker: { color: '#DC2626' } },
      ], { barmode: 'stack', margin, yaxis: hiddenY, legend: { orientation: 'h', y: -0.15, font: { size: 11 } } }, chartCfg);
    }
  }

  return { load, switchTab, switchMxCurrency: _switchMxCurrency, saveMxRate: _saveMxRate };
})();

window.NominaPage = NominaPage;
