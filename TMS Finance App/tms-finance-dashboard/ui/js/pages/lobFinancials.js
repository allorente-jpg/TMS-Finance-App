/**
 * lobFinancials.js — LOB Financials page
 * Tabs: Overview LOB | P&L Summary by LOB | P&L Warehouse | P&L Traffic | P&L FFWD
 */
const LobFinancialsPage = (() => {
  let _activeTab = 'overview';
  let _lobData = null;
  let _pnlData = null;
  let _custBySubLob = null;
  const fmt = Charts.fmt;

  const TABS = [
    { id: 'overview',  label: 'Overview LOB',         icon: '📊' },
    { id: 'pnl',       label: 'P&L Summary by LOB',   icon: '📋' },
    { id: 'warehouse', label: 'P&L Warehouse LOB',    icon: '🏭' },
    { id: 'traffic',   label: 'P&L Traffic LOB',      icon: '🚛' },
    { id: 'ffwd',      label: 'P&L FFWD LOB',         icon: '🌐' },
  ];

  async function load() {
    MonthFilter.render('mfLobFinancials', () => { load(); });
    const container = document.getElementById('lobFinancialsContent');
    if (!container) return;
    container.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading LOB data...</div>';
    window.App.showSpinner();
    const _mfMonths = MonthFilter.getSelected('mfLobFinancials');
    try {
      const [lobRes, pnlRes, custRes] = await Promise.all([
        API.getSalesLob(_mfMonths).catch(() => null),
        API.getPnl(null, _mfMonths).catch(() => null),
        API.getCustomersBySubLob().catch(() => null),
      ]);
      _lobData = (lobRes && !lobRes.error) ? lobRes : null;
      _pnlData = (pnlRes && !pnlRes.error) ? pnlRes : null;
      _custBySubLob = (custRes && !custRes.error) ? custRes : null;
    } catch (_) {}
    finally { window.App.hideSpinner(); }
    _render();
  }

  function switchTab(t) { _activeTab = t; _render(); }

  function _render() {
    const container = document.getElementById('lobFinancialsContent');
    if (!container) return;

    let html = _renderTabBar();
    if (!_lobData) {
      html += `<div class="empty-state"><div class="empty-state-icon">📊</div>
        <div class="empty-state-title">No LOB Data</div>
        <div class="empty-state-desc">Upload QuickBooks CSV files and ensure a LOB rules file is loaded.</div>
        <button class="empty-state-btn" onclick="window.App.openFileDialog()">Upload CSV Files</button></div>`;
      container.innerHTML = html;
      return;
    }

    if (_activeTab === 'overview') html += _renderOverview();
    else if (_activeTab === 'pnl') html += _renderPnlSummary();
    else if (_activeTab === 'warehouse') html += _renderLobPnl('Warehouse', '🏭', '#7C3AED');
    else if (_activeTab === 'traffic') html += _renderLobPnl('Traffic', '🚛', '#2563EB');
    else if (_activeTab === 'ffwd') html += _renderLobPnl('FFWD', '🌐', '#D97706');

    container.innerHTML = html;

    // Render charts after innerHTML
    if (_activeTab === 'overview') _renderOverviewCharts();
    else if (_activeTab === 'pnl') _renderPnlCharts();
    else _renderLobCharts();
  }

  function _renderTabBar() {
    let html = `<div style="display:flex;gap:4px;margin-bottom:20px;border-bottom:2px solid #E5E7EB;padding-bottom:0">`;
    TABS.forEach(t => {
      const a = _activeTab === t.id;
      html += `<button onclick="window.LobFinancialsPage.switchTab('${t.id}')"
        style="display:flex;align-items:center;gap:6px;padding:10px 16px;border:none;border-bottom:3px solid ${a?'#2E75B6':'transparent'};background:${a?'#EFF6FF':'transparent'};cursor:pointer;font-family:inherit;font-size:12px;font-weight:${a?'700':'500'};color:${a?'#2E75B6':'#6B7280'};margin-bottom:-2px;border-radius:8px 8px 0 0;transition:all 0.15s">
        <span>${t.icon}</span> ${t.label}</button>`;
    });
    return html + `</div>`;
  }

  function _getYears() { return _lobData ? _lobData.years : []; }

  function _getLobRevenue(mainLob, yr) {
    const yd = _lobData[String(yr)];
    if (!yd) return 0;
    const m = (yd.by_main_lob || []).find(l => l.main_lob === mainLob);
    return m ? m.amount : 0;
  }

  function _getSubLobs(mainLob, yr) {
    const yd = _lobData[String(yr)];
    if (!yd) return [];
    return (yd.by_sub_lob || []).filter(s => s.main_lob === mainLob);
  }

  function _getTotalRevenue(yr) {
    const yd = _lobData[String(yr)];
    return yd ? (yd.total_revenue || 0) : 0;
  }

  function _delta(cur, pri) {
    if (!pri || pri === 0) return '';
    const chg = cur - pri;
    const pct = (chg / Math.abs(pri) * 100).toFixed(1);
    return `<span class="kpi-delta ${chg >= 0 ? 'up' : 'down'}">${chg >= 0 ? '▲' : '▼'} ${chg >= 0 ? '+' : ''}${pct}%</span>`;
  }

  // ═══════════════════════════════════════════════════════════════════
  // OVERVIEW TAB
  // ═══════════════════════════════════════════════════════════════════
  function _renderOverview() {
    const years = _getYears();
    const latest = years[years.length - 1];
    const prior = years.length >= 2 ? years[years.length - 2] : null;
    const lobs = ['Warehouse', 'Traffic', 'FFWD', 'Other'];
    const lobColors = { Warehouse: '#7C3AED', Traffic: '#2563EB', FFWD: '#D97706', Other: '#6B7280' };
    const lobIcons = { Warehouse: '🏭', Traffic: '🚛', FFWD: '🌐', Other: '📦' };

    const totalRev = _getTotalRevenue(latest);
    const totalRevPrior = prior ? _getTotalRevenue(prior) : 0;

    let html = '';

    // KPIs
    html += `<div class="kpi-row" style="grid-template-columns:repeat(5,1fr)">
      <div class="kpi-card blue"><div class="kpi-label">Total Revenue (${latest})</div><div class="kpi-value">${fmt(totalRev)}</div>${prior ? _delta(totalRev, totalRevPrior) : ''}</div>`;
    lobs.forEach(lob => {
      if (lob === 'Other') return;
      const rev = _getLobRevenue(lob, latest);
      const revPri = prior ? _getLobRevenue(lob, prior) : 0;
      const pct = totalRev ? (rev / totalRev * 100).toFixed(1) : '0.0';
      html += `<div class="kpi-card" style="border-top:3px solid ${lobColors[lob]}">
        <div class="kpi-label">${lobIcons[lob]} ${lob} Revenue</div>
        <div class="kpi-value">${fmt(rev)}</div>
        ${prior ? _delta(rev, revPri) : ''}
        <div class="kpi-sub">${pct}% of total</div>
      </div>`;
    });
    html += `</div>`;

    // Charts
    html += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">Revenue by LOB — Stacked</div><div class="chart-container" id="chartLobRevStack" style="height:300px"></div></div>
      <div class="chart-card"><div class="chart-title">Revenue Mix — ${latest}</div><div class="chart-container" id="chartLobRevPie" style="height:300px"></div></div>
    </div>`;

    // Annual summary table
    html += `<div class="table-card"><div class="table-header"><div class="table-header-title">Revenue by LOB — All Years</div></div>
      <div class="table-wrap"><table><thead><tr><th style="text-align:left">LOB</th>${years.map(y => `<th style="text-align:right">${y}</th>`).join('')}</tr></thead><tbody>`;
    lobs.forEach(lob => {
      html += `<tr><td style="font-weight:600"><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${lobColors[lob]};margin-right:6px"></span>${lobIcons[lob]} ${lob}</td>`;
      years.forEach(yr => { html += `<td style="text-align:right">${fmt(_getLobRevenue(lob, yr))}</td>`; });
      html += `</tr>`;
    });
    html += `<tr style="font-weight:700;border-top:2px solid #374151"><td>Total</td>`;
    years.forEach(yr => { html += `<td style="text-align:right">${fmt(_getTotalRevenue(yr))}</td>`; });
    html += `</tr></tbody></table></div></div>`;

    // Sub LOB detail — all years
    html += `<div style="font-size:16px;font-weight:800;color:#1E293B;margin-top:20px;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">Sub LOB Detail</div>`;
    lobs.forEach(lob => {
      const allSubNames = [...new Set(years.flatMap(yr => _getSubLobs(lob, yr).map(s => s.sub_lob)))];
      if (!allSubNames.length) return;
      html += `<div class="table-card" style="margin-bottom:12px"><div class="table-header"><div class="table-header-title">${lobIcons[lob]} ${lob} — Sub LOBs</div></div>
        <div class="table-wrap"><table><thead><tr><th style="text-align:left">Sub LOB</th>${years.map(y => `<th style="text-align:right">${y}</th>`).join('')}</tr></thead><tbody>`;
      allSubNames.forEach(subName => {
        html += `<tr><td style="font-weight:500">${subName}</td>`;
        years.forEach(yr => {
          const subs = _getSubLobs(lob, yr);
          const s = subs.find(x => x.sub_lob === subName);
          html += `<td style="text-align:right">${s ? fmt(s.amount) : '—'}</td>`;
        });
        html += `</tr>`;
      });
      html += `<tr style="font-weight:700;border-top:2px solid #374151"><td>Total</td>`;
      years.forEach(yr => { html += `<td style="text-align:right">${fmt(_getLobRevenue(lob, yr))}</td>`; });
      html += `</tr>`;
      html += `</tbody></table></div></div>`;
    });

    // Customer by Sub LOB table
    if (_custBySubLob && _custBySubLob.rows) {
      const custRows = _custBySubLob.rows;
      const custYear = _custBySubLob.year;
      const custTotal = _custBySubLob.total || 0;

      html += `<div style="font-size:16px;font-weight:800;color:#1E293B;margin-top:20px;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">Customers by Sub LOB — ${custYear}</div>`;
      html += `<div class="table-card"><div class="table-header"><div class="table-header-title">Annual Revenue by Customer × Sub LOB (${custYear})</div></div>
        <div class="table-wrap" style="overflow-x:auto"><table><thead><tr>
          <th style="text-align:left;min-width:250px">Sub LOB</th>
          <th style="text-align:left;min-width:180px">Customer</th>
          <th style="text-align:right;min-width:120px">Revenue</th>
          <th style="text-align:right;min-width:100px">% of Total</th>
        </tr></thead><tbody>`;

      let lastSubLob = '';
      custRows.forEach(r => {
        const isNew = r.sub_lob !== lastSubLob;
        lastSubLob = r.sub_lob;
        const borderTop = isNew ? 'border-top:2px solid #E5E7EB;' : '';
        html += `<tr style="${borderTop}">
          <td style="padding:8px 12px;font-weight:${isNew ? '700' : '400'};color:${isNew ? '#1E293B' : '#9CA3AF'}">${isNew ? r.sub_lob : ''}</td>
          <td style="padding:8px 12px;font-weight:500">${r.customer}</td>
          <td style="text-align:right;padding:8px 12px">${fmt(r.revenue)}</td>
          <td style="text-align:right;padding:8px 12px;color:#6B7280">${custTotal ? (r.revenue / custTotal * 100).toFixed(1) : 0}%</td>
        </tr>`;
      });

      html += `<tr style="font-weight:700;border-top:2px solid #374151;background:#F8FAFC">
        <td style="padding:8px 12px" colspan="2">TOTAL</td>
        <td style="text-align:right;padding:8px 12px">${fmt(custTotal)}</td>
        <td style="text-align:right;padding:8px 12px">100.0%</td>
      </tr>`;

      html += `</tbody></table></div></div>`;
    }

    return html;
  }

  function _renderOverviewCharts() {
    const years = _getYears();
    const lobs = ['Warehouse', 'Traffic', 'FFWD', 'Other'];
    const colors = ['#7C3AED', '#2563EB', '#D97706', '#6B7280'];
    const cc = { responsive: true, displayModeBar: false };

    // Stacked bar
    const stackEl = document.getElementById('chartLobRevStack');
    if (stackEl && typeof Plotly !== 'undefined') {
      const traces = lobs.map((lob, i) => ({
        x: years.map(String), y: years.map(yr => _getLobRevenue(lob, yr)),
        name: lob, type: 'bar', marker: { color: colors[i] },
        text: years.map(yr => fmt(_getLobRevenue(lob, yr))), textposition: 'inside', textfont: { size: 9, color: '#fff' }, insidetextanchor: 'middle',
      }));
      Plotly.newPlot(stackEl, traces, { barmode: 'stack', margin: { t: 10, b: 40, l: 60, r: 10 }, yaxis: { showticklabels: false, showgrid: false, zeroline: false }, legend: { orientation: 'h', y: -0.15, font: { size: 10 } } }, cc);
    }

    // Pie
    const pieEl = document.getElementById('chartLobRevPie');
    if (pieEl && typeof Plotly !== 'undefined') {
      const latest = years[years.length - 1];
      const vals = lobs.map(l => _getLobRevenue(l, latest));
      Plotly.newPlot(pieEl, [{ labels: lobs, values: vals, type: 'pie', marker: { colors: colors }, hole: 0.45, textinfo: 'label+percent', textposition: 'outside', cliponaxis: false }], { margin: { t: 10, b: 10, l: 10, r: 10 }, showlegend: false }, cc);
    }
  }

  // ═══════════════════════════════════════════════════════════════════
  // P&L SUMMARY BY LOB
  // ═══════════════════════════════════════════════════════════════════
  function _renderPnlSummary() {
    const years = _getYears();
    const latest = years[years.length - 1];
    const lobs = ['Warehouse', 'Traffic', 'FFWD'];
    const lobColors = { Warehouse: '#7C3AED', Traffic: '#2563EB', FFWD: '#D97706' };
    const totalRev = _getTotalRevenue(latest);

    let html = `<div style="font-size:13px;color:#6B7280;margin-bottom:16px">Revenue share by LOB used to estimate cost allocation. Actual P&L items from TMS consolidated data.</div>`;

    // Comparison table: LOB side by side for latest year
    html += `<div class="table-card"><div class="table-header"><div class="table-header-title">P&L by LOB — ${latest} (Revenue-Based Allocation)</div></div>
      <div class="table-wrap"><table><thead><tr><th style="text-align:left;min-width:200px">Line Item</th>`;
    lobs.forEach(l => { html += `<th style="text-align:right;min-width:120px;color:${lobColors[l]}">${l}</th>`; });
    html += `<th style="text-align:right;min-width:120px;font-weight:800">Total</th></tr></thead><tbody>`;

    // Get P&L totals from TMS data
    const pnlByKey = {};
    if (_pnlData) (_pnlData.rows || []).forEach(r => { pnlByKey[r.key] = r; });
    function pv(key) { return (pnlByKey[key] && pnlByKey[key][String(latest)]) || 0; }

    const items = [
      { label: 'Revenue', key: 'revenue', bold: true },
      { label: 'Cost of Goods Sold', key: 'total_cogs', bold: false },
      { label: 'Gross Profit', key: 'gross_profit', bold: true },
      { label: 'OPEX', key: 'opex', bold: false },
      { label: 'EBITDA', key: 'ebitda', bold: true },
      { label: 'Net Income', key: 'net_income', bold: true },
    ];

    items.forEach(item => {
      const total = pv(item.key);
      const st = item.bold ? 'font-weight:700;border-top:2px solid #E5E7EB' : '';
      html += `<tr style="${st}"><td style="padding:8px 12px;font-weight:600">${item.label}</td>`;
      lobs.forEach(lob => {
        // For revenue, use actual LOB data; for others, allocate by revenue share
        if (item.key === 'revenue') {
          html += `<td style="text-align:right;padding:8px 12px">${fmt(_getLobRevenue(lob, latest))}</td>`;
        } else {
          const share = totalRev ? (_getLobRevenue(lob, latest) / totalRev) : 0;
          html += `<td style="text-align:right;padding:8px 12px">${fmt(total * share)}</td>`;
        }
      });
      html += `<td style="text-align:right;padding:8px 12px;font-weight:700">${fmt(total)}</td></tr>`;
    });

    // Margin rows
    html += `<tr style="background:#F8FAFC"><td style="padding:8px 12px;font-weight:600;color:#6B7280">Gross Margin %</td>`;
    lobs.forEach(lob => {
      const lobRev = _getLobRevenue(lob, latest);
      const share = totalRev ? (lobRev / totalRev) : 0;
      const gp = pv('gross_profit') * share;
      html += `<td style="text-align:right;padding:8px 12px;color:#6B7280">${lobRev ? (gp / lobRev * 100).toFixed(1) : 0}%</td>`;
    });
    const totalGP = pv('gross_profit');
    html += `<td style="text-align:right;padding:8px 12px;color:#6B7280;font-weight:700">${totalRev ? (totalGP / totalRev * 100).toFixed(1) : 0}%</td></tr>`;

    html += `</tbody></table></div></div>`;

    // Chart
    html += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">Revenue by LOB — ${latest}</div><div class="chart-container" id="chartLobPnlBar" style="height:280px"></div></div>
      <div class="chart-card"><div class="chart-title">Revenue Share Trend</div><div class="chart-container" id="chartLobPnlTrend" style="height:280px"></div></div>
    </div>`;

    return html;
  }

  function _renderPnlCharts() {
    const years = _getYears();
    const latest = years[years.length - 1];
    const lobs = ['Warehouse', 'Traffic', 'FFWD'];
    const colors = ['#7C3AED', '#2563EB', '#D97706'];
    const cc = { responsive: true, displayModeBar: false };

    // Bar
    const barEl = document.getElementById('chartLobPnlBar');
    if (barEl && typeof Plotly !== 'undefined') {
      const vals = lobs.map(l => _getLobRevenue(l, latest));
      Plotly.newPlot(barEl, [{ x: lobs, y: vals, type: 'bar', marker: { color: colors }, text: vals.map(v => fmt(v)), textposition: 'outside', cliponaxis: false, textfont: { size: 11, color: '#374151' } }], { margin: { t: 20, b: 40, l: 60, r: 20 }, yaxis: { showticklabels: false, showgrid: false, zeroline: false } }, cc);
    }

    // Trend — revenue share % per LOB over years
    const trendEl = document.getElementById('chartLobPnlTrend');
    if (trendEl && typeof Plotly !== 'undefined') {
      const traces = lobs.map((lob, i) => ({
        x: years.map(String),
        y: years.map(yr => { const t = _getTotalRevenue(yr); return t ? (_getLobRevenue(lob, yr) / t * 100) : 0; }),
        name: lob, type: 'scatter', mode: 'lines+markers',
        line: { color: colors[i], width: 2.5 }, marker: { size: 7 },
      }));
      Plotly.newPlot(trendEl, traces, { margin: { t: 20, b: 40, l: 40, r: 10 }, yaxis: { title: '%', ticksuffix: '%' }, legend: { orientation: 'h', y: -0.2, font: { size: 10 } } }, cc);
    }
  }

  // ═══════════════════════════════════════════════════════════════════
  // INDIVIDUAL LOB P&L
  // ═══════════════════════════════════════════════════════════════════
  function _renderLobPnl(lobName, icon, color) {
    const years = _getYears();
    const latest = years[years.length - 1];
    const prior = years.length >= 2 ? years[years.length - 2] : null;
    const rev = _getLobRevenue(lobName, latest);
    const revPri = prior ? _getLobRevenue(lobName, prior) : 0;
    const totalRev = _getTotalRevenue(latest);
    const share = totalRev ? (rev / totalRev * 100) : 0;

    // P&L allocation by revenue share
    const pnlByKey = {};
    if (_pnlData) (_pnlData.rows || []).forEach(r => { pnlByKey[r.key] = r; });
    function pv(key, yr) { return (pnlByKey[key] && pnlByKey[key][String(yr)]) || 0; }
    function lobShare(yr) { const t = _getTotalRevenue(yr); return t ? (_getLobRevenue(lobName, yr) / t) : 0; }

    let html = '';
    html += `<div style="display:inline-block;padding:4px 12px;border-radius:6px;background:${color}15;color:${color};font-size:11px;font-weight:600;margin-bottom:14px">${icon} ${lobName} LOB · Revenue share: ${share.toFixed(1)}% of total</div>`;

    // KPIs
    html += `<div class="kpi-row">
      <div class="kpi-card" style="border-top:3px solid ${color}"><div class="kpi-label">${lobName} Revenue (${latest})</div><div class="kpi-value">${fmt(rev)}</div>${prior ? _delta(rev, revPri) : ''}<div class="kpi-sub">${share.toFixed(1)}% of total</div></div>
      <div class="kpi-card green"><div class="kpi-label">Gross Profit (est.)</div><div class="kpi-value">${fmt(pv('gross_profit', latest) * lobShare(latest))}</div></div>
      <div class="kpi-card yellow"><div class="kpi-label">EBITDA (est.)</div><div class="kpi-value">${fmt(pv('ebitda', latest) * lobShare(latest))}</div></div>
      <div class="kpi-card navy"><div class="kpi-label">Net Income (est.)</div><div class="kpi-value">${fmt(pv('net_income', latest) * lobShare(latest))}</div></div>
    </div>`;

    // Revenue trend chart
    html += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">${lobName} Revenue Trend</div><div class="chart-container" id="chartLobIndRev" style="height:260px"></div></div>
      <div class="chart-card"><div class="chart-title">${lobName} Revenue Growth % (YoY)</div><div class="chart-container" id="chartLobIndGrowth" style="height:260px"></div></div>
    </div>`;

    // P&L table
    html += `<div class="table-card" style="margin-bottom:20px"><div class="table-header"><div class="table-header-title">${icon} ${lobName} — Estimated P&L (Revenue-Based Allocation)</div></div>
      <div class="table-wrap"><table><thead><tr><th style="text-align:left">Line Item</th>${years.map(y => `<th style="text-align:right">${y}</th>`).join('')}</tr></thead><tbody>`;

    const items = [
      { label: 'Revenue', key: 'revenue', useActual: true, bold: true },
      { label: 'Cost of Goods Sold', key: 'total_cogs', bold: false },
      { label: 'Gross Profit', key: 'gross_profit', bold: true },
      { label: 'OPEX', key: 'opex', bold: false },
      { label: 'Depreciation', key: 'depreciation', bold: false },
      { label: 'EBITDA', key: 'ebitda', bold: true },
      { label: 'Other Income', key: 'other_income', bold: false },
      { label: 'Other Expenses', key: 'other_expenses', bold: false },
      { label: 'Net Income', key: 'net_income', bold: true },
    ];

    items.forEach(item => {
      const st = item.bold ? 'font-weight:700;border-top:2px solid #E5E7EB' : '';
      html += `<tr style="${st}"><td style="padding:8px 12px;font-weight:600">${item.label}</td>`;
      years.forEach(yr => {
        const val = item.useActual ? _getLobRevenue(lobName, yr) : (pv(item.key, yr) * lobShare(yr));
        html += `<td style="text-align:right;padding:8px 12px">${fmt(val)}</td>`;
      });
      html += `</tr>`;
    });

    // Margins
    html += `<tr style="background:#F8FAFC"><td style="padding:8px 12px;font-weight:600;color:#6B7280">Gross Margin %</td>`;
    years.forEach(yr => {
      const lobRev = _getLobRevenue(lobName, yr);
      const gp = pv('gross_profit', yr) * lobShare(yr);
      html += `<td style="text-align:right;padding:8px 12px;color:#6B7280">${lobRev ? (gp / lobRev * 100).toFixed(1) : 0}%</td>`;
    });
    html += `</tr>`;
    html += `<tr style="background:#F8FAFC"><td style="padding:8px 12px;font-weight:600;color:#6B7280">Revenue Share %</td>`;
    years.forEach(yr => { html += `<td style="text-align:right;padding:8px 12px;color:#6B7280">${(lobShare(yr) * 100).toFixed(1)}%</td>`; });
    html += `</tr>`;

    html += `</tbody></table></div></div>`;

    // Sub LOB breakdown — all years
    html += `<div style="font-size:16px;font-weight:800;color:#1E293B;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid ${color}">Sub LOB Breakdown</div>`;
    // Collect all unique sub LOBs across all years for this LOB
    const allSubNames = [...new Set(years.flatMap(yr => _getSubLobs(lobName, yr).map(s => s.sub_lob)))];
    if (allSubNames.length) {
      html += `<div class="table-card"><div class="table-wrap"><table><thead><tr><th style="text-align:left">Sub LOB</th>${years.map(y => `<th style="text-align:right">${y}</th>`).join('')}</tr></thead><tbody>`;
      allSubNames.forEach(subName => {
        html += `<tr><td style="font-weight:500">${subName}</td>`;
        years.forEach(yr => {
          const subs = _getSubLobs(lobName, yr);
          const s = subs.find(x => x.sub_lob === subName);
          html += `<td style="text-align:right">${s ? fmt(s.amount) : '—'}</td>`;
        });
        html += `</tr>`;
      });
      // Totals row
      html += `<tr style="font-weight:700;border-top:2px solid #374151"><td>Total</td>`;
      years.forEach(yr => { html += `<td style="text-align:right">${fmt(_getLobRevenue(lobName, yr))}</td>`; });
      html += `</tr>`;
      html += `</tbody></table></div></div>`;
    }

    return html;
  }

  function _renderLobCharts() {
    const years = _getYears();
    const tab = _activeTab;
    const lobName = tab === 'warehouse' ? 'Warehouse' : tab === 'traffic' ? 'Traffic' : 'FFWD';
    const color = tab === 'warehouse' ? '#7C3AED' : tab === 'traffic' ? '#2563EB' : '#D97706';
    const cc = { responsive: true, displayModeBar: false };
    const mg = { t: 20, b: 40, l: 60, r: 10 };
    const hy = { showticklabels: false, showgrid: false, zeroline: false };

    // Revenue trend
    const revEl = document.getElementById('chartLobIndRev');
    if (revEl && typeof Plotly !== 'undefined') {
      const vals = years.map(yr => _getLobRevenue(lobName, yr));
      Plotly.newPlot(revEl, [{ x: years.map(String), y: vals, type: 'bar', marker: { color: color }, text: vals.map(v => fmt(v)), textposition: 'outside', cliponaxis: false, textfont: { size: 10, color: '#374151' } }], { margin: mg, yaxis: hy, showlegend: false }, cc);
    }

    // Growth %
    const grEl = document.getElementById('chartLobIndGrowth');
    if (grEl && typeof Plotly !== 'undefined' && years.length >= 2) {
      const gv = [];
      for (let i = 1; i < years.length; i++) {
        const p = _getLobRevenue(lobName, years[i - 1]) || 1;
        const c = _getLobRevenue(lobName, years[i]);
        gv.push({ yr: years[i], v: +((c - p) / Math.abs(p) * 100).toFixed(1) });
      }
      Plotly.newPlot(grEl, [{ x: gv.map(g => String(g.yr)), y: gv.map(g => g.v), type: 'scatter', mode: 'lines+markers+text', line: { color: color, width: 2.5 }, marker: { color: gv.map(g => g.v >= 0 ? '#16A34A' : '#DC2626'), size: 8 }, text: gv.map(g => (g.v >= 0 ? '+' : '') + g.v + '%'), textposition: 'top center', cliponaxis: false, textfont: { size: 11 } }], { margin: mg, yaxis: hy, showlegend: false }, cc);
    }
  }

  return { load, switchTab };
})();

window.LobFinancialsPage = LobFinancialsPage;
