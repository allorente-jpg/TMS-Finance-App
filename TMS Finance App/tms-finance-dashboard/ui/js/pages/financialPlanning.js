/**
 * financialPlanning.js — Financial Planning section
 * Tabs: Consolidated | TMS | Landstar | QHE Mexico
 * Uses 2025 as base year, projects 2026-2032.
 */

var _fpData = null;
var _fpTab = 'consolidated';
var _fpCurrency = 'MXN'; // MXN or USD — only applies to QHE Mexico tab
var _fpRates = {}; // year → rate (MXN per USD)
var _fpDefaultRate = 18.0; // fallback for projected years

var _fpFmt = v => v != null ? '$' + Math.round(v).toLocaleString() : '—';
var _fpFmtK = v => { if (!v) return '$0'; const a = Math.abs(v); const s = v < 0 ? '-' : ''; if (a >= 1e6) return s+'$'+(a/1e6).toFixed(1)+'M'; if (a >= 1e3) return s+'$'+(a/1e3).toFixed(0)+'K'; return s+'$'+Math.round(a).toLocaleString(); };

// Get exchange rate for a year
function _fpRate(yr) { return _fpRates[String(yr)] || _fpDefaultRate; }

// Convert MXN value to USD for a given year
function _fpToUsd(v, yr) {
  // QHE Mexico tab: convert only when USD is selected
  if (_fpTab === 'qhemex' && _fpCurrency === 'USD') return v / _fpRate(yr);
  // All other tabs show native currency (no conversion needed — consolidated already has USD)
  return v;
}

// Currency label
function _fpCurrLabel() {
  if (_fpTab === 'qhemex') return _fpCurrency === 'USD' ? 'USD' : 'MXN';
  return 'USD';
}

// Save exchange rate
function _fpSaveRate(yr, val) {
  _fpRates[String(yr)] = parseFloat(val) || 0;
  API.saveMxnExchangeRates(_fpRates).catch(() => {});
}

var FP_TABS = [
  { id: 'consolidated', label: 'Consolidated', icon: '📊' },
  { id: 'tms', label: 'TMS', icon: '💰' },
  { id: 'landstar', label: 'Landstar', icon: '🚛' },
  { id: 'qhemex', label: 'QHE Mexico', icon: '🇲🇽' },
];

async function _fpLoad() {
  if (!_fpData) { try { _fpData = await API.getBudgetProjections(); } catch(_) {} }
  if (!Object.keys(_fpRates).length) { try { _fpRates = await API.getMxnExchangeRates() || {}; } catch(_) {} }
  // Ensure projected years have default rates
  for (var yr = 2026; yr <= 2032; yr++) {
    if (!_fpRates[String(yr)]) _fpRates[String(yr)] = _fpDefaultRate;
  }
  return _fpData;
}

function _fpGetData() {
  if (!_fpData) return null;
  return _fpData[_fpTab] || null;
}

function _fpTabBarHtml(rerenderId) {
  let h = `<div style="display:flex;gap:4px;margin-bottom:18px;border-bottom:2px solid #E5E7EB;padding-bottom:0;align-items:center">`;
  FP_TABS.forEach(t => {
    var a = _fpTab === t.id;
    h += `<button onclick="_fpTab='${t.id}';window._fpRR_${rerenderId}()" style="display:flex;align-items:center;gap:6px;padding:10px 20px;border:none;border-bottom:3px solid ${a?'#2563EB':'transparent'};background:${a?'#EFF6FF':'transparent'};cursor:pointer;font-family:inherit;font-size:13px;font-weight:${a?'700':'500'};color:${a?'#2563EB':'#6B7280'};margin-bottom:-2px;border-radius:8px 8px 0 0"><span>${t.icon}</span> ${t.label}</button>`;
  });
  // Currency toggle for QHE Mexico
  if (_fpTab === 'qhemex') {
    var isUSD = _fpCurrency === 'USD';
    var mxnSt = !isUSD ? 'background:#16A34A;color:#fff;border-color:#16A34A' : 'background:#fff;color:#374151;border-color:#E5E7EB';
    var usdSt = isUSD ? 'background:#2563EB;color:#fff;border-color:#2563EB' : 'background:#fff;color:#374151;border-color:#E5E7EB';
    h += `<div style="margin-left:auto;display:flex;gap:0;align-items:center;margin-bottom:-2px">
      <button onclick="_fpCurrency='MXN';window._fpRR_${rerenderId}()" style="padding:6px 14px;border:2px solid;border-radius:6px 0 0 6px;font-size:11px;font-weight:700;cursor:pointer;${mxnSt}">🇲🇽 MXN</button>
      <button onclick="_fpCurrency='USD';window._fpRR_${rerenderId}()" style="padding:6px 14px;border:2px solid;border-radius:0 6px 6px 0;font-size:11px;font-weight:700;cursor:pointer;margin-left:-2px;${usdSt}">🇺🇸 USD</button>
    </div>`;
  }
  h += `</div>`;

  // Exchange rate panel for QHE Mexico
  if (_fpTab === 'qhemex') {
    var d = _fpGetData();
    var allYrs = d ? [...(d.actual_years||[]), ...(d.projection_years||[])] : [];
    var isU = _fpCurrency === 'USD';
    h += `<div style="background:${isU?'#EFF6FF':'#F9FAFB'};border:${isU?'2px solid #2563EB':'1px solid #E5E7EB'};border-radius:10px;padding:14px 18px;margin-bottom:16px">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
        <span style="font-size:13px;font-weight:700;color:${isU?'#1D4ED8':'#374151'}">MXN/USD Exchange Rates</span>
        <span style="font-size:10px;color:#6B7280;background:#F3F4F6;padding:2px 8px;border-radius:4px">Pesos per Dollar</span>
      </div><div style="display:flex;gap:10px;flex-wrap:wrap">`;
    allYrs.forEach(function(yr) {
      var rate = _fpRates[String(yr)] || '';
      var hasRate = rate > 0;
      var bc = isU && !hasRate ? '#DC2626' : (hasRate ? '#16A34A' : '#E5E7EB');
      h += `<div style="display:flex;flex-direction:column;gap:2px"><label style="font-size:9px;font-weight:700;color:#6B7280;text-transform:uppercase">${yr}</label>
        <input type="number" step="0.01" min="0" placeholder="e.g. 18" value="${rate}" onchange="_fpSaveRate(${yr},this.value);window._fpRR_${rerenderId}()"
          style="width:80px;padding:5px 6px;border:2px solid ${bc};border-radius:6px;font-size:11px;font-weight:600;text-align:center;${hasRate?'background:#F0FDF4':''}"></div>`;
    });
    h += `</div></div>`;
  }
  return h;
}

function _fpKpis(d) {
  const cl = _fpCurrLabel();
  const baseRev = _fpToUsd(d.base_revenue || 0, d.base_year || 2025);
  const baseNI = _fpToUsd(d.base_net_income || 0, d.base_year || 2025);
  return `<div class="kpi-row" style="grid-template-columns:repeat(5,1fr)">
    <div class="kpi-card blue"><div class="kpi-label">Revenue CAGR</div><div class="kpi-value">${d.rev_cagr||0}%</div><div class="kpi-sub">Base: ${d.base_year||2025}</div></div>
    <div class="kpi-card" style="border-top:3px solid #7C3AED"><div class="kpi-label">COGS %</div><div class="kpi-value">${d.cogs_pct||0}%</div></div>
    <div class="kpi-card" style="border-top:3px solid #D97706"><div class="kpi-label">OPEX %</div><div class="kpi-value">${d.opex_pct||0}%</div></div>
    <div class="kpi-card" style="border-top:3px solid #16A34A"><div class="kpi-label">Base Revenue (${cl})</div><div class="kpi-value">${_fpFmtK(baseRev)}</div></div>
    <div class="kpi-card" style="border-top:3px solid #059669"><div class="kpi-label">Base Net Income (${cl})</div><div class="kpi-value">${_fpFmtK(baseNI)}</div></div>
  </div>`;
}

function _fpTable(title, d, filterKeys) {
  const aYrs = d.actual_years || [], pYrs = d.projection_years || [];
  const rows = (d.rows || []).filter(r => !filterKeys || filterKeys.includes(r.key));
  const cl = _fpCurrLabel();
  let h = `<div class="table-card"><div class="table-header"><div class="table-header-title">${title} (${cl})</div></div>
    <div class="table-wrap" style="overflow-x:auto"><table><thead><tr>
      <th style="text-align:left;background:#1B3A5C;color:#fff;padding:10px 12px;font-size:12px;font-weight:700;position:sticky;left:0;z-index:2;min-width:200px">Line Item</th>`;
  aYrs.forEach(yr => { h += `<th style="text-align:right;background:#1B3A5C;color:#fff;padding:10px 8px;font-size:12px;font-weight:700;min-width:110px">${yr}</th>`; });
  pYrs.forEach(yr => { h += `<th style="text-align:right;background:#059669;color:#fff;padding:10px 8px;font-size:12px;font-weight:700;min-width:110px">${yr} (P)</th>`; });
  h += `</tr></thead><tbody>`;
  rows.forEach(row => {
    const b = row.is_bold;
    h += `<tr style="${b?'background:#F8FAFC':''}"><td style="padding:8px 12px;font-weight:${b?'700':'400'};font-size:12px;position:sticky;left:0;background:${b?'#F8FAFC':'#fff'};z-index:1">${row.label}</td>`;
    aYrs.forEach(yr => { const v=_fpToUsd(row[String(yr)]||0, yr); h+=`<td style="text-align:right;padding:8px;font-size:12px;font-weight:${b?'600':'400'};color:${v<0?'#DC2626':'#1E293B'}">${_fpFmt(v)}</td>`; });
    pYrs.forEach(yr => { const v=_fpToUsd(row[String(yr)]||0, yr); h+=`<td style="text-align:right;padding:8px;font-size:12px;font-weight:${b?'600':'400'};color:${v<0?'#DC2626':'#059669'};background:#F0FDF4">${_fpFmt(v)}</td>`; });
    h += `</tr>`;
  });
  h += `</tbody></table></div></div>`;
  return h;
}

function _fpChart(elId, d, rowKey) {
  const el = document.getElementById(elId);
  if (!el || typeof Plotly === 'undefined') return;
  const row = (d.rows||[]).find(r => r.key === rowKey) || {};
  const aYrs = d.actual_years||[], pYrs = d.projection_years||[];
  const allYrs = [...aYrs, ...pYrs];
  const labels = [...aYrs.map(String), ...pYrs.map(y => y+'(P)')];
  const vals = allYrs.map(yr => _fpToUsd(row[String(yr)]||0, yr));
  const colors = [...aYrs.map(() => '#2563EB'), ...pYrs.map(() => '#16A34A')];
  Plotly.newPlot(el, [{ x: labels, y: vals, type: 'bar',
    marker: { color: vals.map((v,i) => v<0?'#DC2626':colors[i]) },
    text: vals.map(v => _fpFmtK(v)), textposition: 'outside', cliponaxis: false,
    textfont: { size: 9, color: '#374151' } }],
    { margin: { t: 20, b: 50, l: 50, r: 10 }, xaxis: { type: 'category', tickangle: -30, tickfont: { size: 9 } },
      yaxis: { showticklabels: false, showgrid: false, zeroline: false } },
    { responsive: true, displayModeBar: false });
}

function _fpNoData(cid, title) {
  const tab = FP_TABS.find(t => t.id === _fpTab)?.label || '';
  document.getElementById(cid).innerHTML = _fpTabBarHtml(cid) +
    `<div class="empty-state"><div class="empty-state-icon">📋</div><div class="empty-state-title">${title}</div><div class="empty-state-desc">No projection data for ${tab}.</div></div>`;
}

// ═══════════════════════════════════════════════════════════════
// OVERVIEW — Full P&L
// ═══════════════════════════════════════════════════════════════
const FpOverviewPage = (() => ({
  async load() {
    await _fpLoad();
    window._fpRR_fpOverviewContent = () => this.load();
    const c = document.getElementById('fpOverviewContent');
    const d = _fpGetData();
    if (!c) return;
    if (!d) { _fpNoData('fpOverviewContent', 'Overview'); return; }
    let h = _fpTabBarHtml('fpOverviewContent');
    h += _fpKpis(d);
    h += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">Revenue — Actual vs Projected</div><div class="chart-container" id="cFpOvRev" style="height:300px"></div></div>
      <div class="chart-card"><div class="chart-title">Net Income — Actual vs Projected</div><div class="chart-container" id="cFpOvNI" style="height:300px"></div></div>
    </div>`;
    h += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">Gross Profit</div><div class="chart-container" id="cFpOvGP" style="height:280px"></div></div>
      <div class="chart-card"><div class="chart-title">EBITDA</div><div class="chart-container" id="cFpOvEB" style="height:280px"></div></div>
    </div>`;
    h += _fpTable('📊 P&L Projection — Full', d);
    c.innerHTML = h;
    _fpChart('cFpOvRev', d, 'revenue'); _fpChart('cFpOvNI', d, 'net_income');
    _fpChart('cFpOvGP', d, 'gross_profit'); _fpChart('cFpOvEB', d, 'ebitda');
  }
}))();

// ═══════════════════════════════════════════════════════════════
// P&L SUMMARY — Full P&L with margin rows
// ═══════════════════════════════════════════════════════════════
const FpPnlPage = (() => ({
  async load() {
    await _fpLoad();
    window._fpRR_fpPnlContent = () => this.load();
    const c = document.getElementById('fpPnlContent'), d = _fpGetData();
    if (!c) return;
    if (!d) { _fpNoData('fpPnlContent', 'P&L Summary'); return; }
    let h = _fpTabBarHtml('fpPnlContent');
    h += _fpKpis(d);
    // Margin table
    const aYrs = d.actual_years||[], pYrs = d.projection_years||[], rows = d.rows||[];
    const rev = rows.find(r=>r.key==='revenue')||{};
    h += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">Revenue Trend</div><div class="chart-container" id="cFpPnlRev" style="height:280px"></div></div>
      <div class="chart-card"><div class="chart-title">Net Income Trend</div><div class="chart-container" id="cFpPnlNI" style="height:280px"></div></div>
    </div>`;
    h += _fpTable('📋 P&L Summary', d);
    // Margins
    h += `<div class="table-card"><div class="table-header"><div class="table-header-title">📈 Margin Analysis</div></div><div class="table-wrap" style="overflow-x:auto"><table><thead><tr><th style="text-align:left;background:#1B3A5C;color:#fff;padding:10px 12px;min-width:200px">Margin</th>`;
    [...aYrs,...pYrs].forEach(yr => { const isP = pYrs.includes(yr); h += `<th style="text-align:right;background:${isP?'#059669':'#1B3A5C'};color:#fff;padding:10px 8px;min-width:90px">${yr}${isP?' (P)':''}</th>`; });
    h += `</tr></thead><tbody>`;
    [['Gross Margin %','gross_profit'],['OPEX % of Rev','opex'],['Net Margin %','net_income'],['EBITDA Margin %','ebitda']].forEach(([label,key]) => {
      const r = rows.find(x=>x.key===key)||{};
      h += `<tr><td style="padding:8px 12px;font-weight:600">${label}</td>`;
      [...aYrs,...pYrs].forEach(yr => { const rv=rev[String(yr)]||1; const v=r[String(yr)]||0; h += `<td style="text-align:right;padding:8px;font-size:12px">${(v/rv*100).toFixed(1)}%</td>`; });
      h += `</tr>`;
    });
    h += `</tbody></table></div></div>`;
    c.innerHTML = h;
    _fpChart('cFpPnlRev', d, 'revenue'); _fpChart('cFpPnlNI', d, 'net_income');
  }
}))();

// ═══════════════════════════════════════════════════════════════
// SALES — Revenue focused
// ═══════════════════════════════════════════════════════════════
const FpSalesPage = (() => ({
  async load() {
    await _fpLoad();
    window._fpRR_fpSalesContent = () => this.load();
    const c = document.getElementById('fpSalesContent'), d = _fpGetData();
    if (!c) return;
    if (!d) { _fpNoData('fpSalesContent', 'Sales Projection'); return; }
    const rev = (d.rows||[]).find(r=>r.key==='revenue')||{};
    const aYrs = d.actual_years||[], pYrs = d.projection_years||[];
    let h = _fpTabBarHtml('fpSalesContent');
    h += `<div class="chart-card" style="margin-bottom:16px"><div class="chart-title">Revenue Projection</div><div class="chart-container" id="cFpSalesRev" style="height:320px"></div></div>`;
    h += `<div class="table-card"><div class="table-header"><div class="table-header-title">📊 Revenue by Year with YoY Growth</div></div><div class="table-wrap"><table><thead><tr>
      <th style="background:#1B3A5C;color:#fff;padding:10px 12px">Year</th><th style="text-align:right;background:#1B3A5C;color:#fff;padding:10px 8px">Revenue</th><th style="text-align:right;background:#1B3A5C;color:#fff;padding:10px 8px">YoY Growth</th><th style="text-align:right;background:#1B3A5C;color:#fff;padding:10px 8px">Gross Profit</th><th style="text-align:right;background:#1B3A5C;color:#fff;padding:10px 8px">Gross Margin</th></tr></thead><tbody>`;
    const gp = (d.rows||[]).find(r=>r.key==='gross_profit')||{};
    let prev = 0;
    [...aYrs,...pYrs].forEach(yr => {
      const v = _fpToUsd(rev[String(yr)]||0, yr); const g = _fpToUsd(gp[String(yr)]||0, yr); const isP = pYrs.includes(yr);
      const growth = prev ? ((v-prev)/Math.abs(prev)*100).toFixed(1)+'%' : '—';
      const margin = v ? (g/v*100).toFixed(1)+'%' : '—';
      h += `<tr><td style="padding:8px 12px;font-weight:700">${yr}${isP?' (Proj)':''}</td><td style="text-align:right;padding:8px;color:${isP?'#059669':'#1E293B'}">${_fpFmt(v)}</td><td style="text-align:right;padding:8px;color:#6B7280">${growth}</td><td style="text-align:right;padding:8px">${_fpFmt(g)}</td><td style="text-align:right;padding:8px;color:#6B7280">${margin}</td></tr>`;
      prev = v;
    });
    h += `</tbody></table></div></div>`;
    c.innerHTML = h;
    _fpChart('cFpSalesRev', d, 'revenue');
  }
}))();

// ═══════════════════════════════════════════════════════════════
// COGS — Cost breakdown
// ═══════════════════════════════════════════════════════════════
const FpCogsPage = (() => ({
  async load() {
    await _fpLoad();
    window._fpRR_fpCogsContent = () => this.load();
    const c = document.getElementById('fpCogsContent'), d = _fpGetData();
    if (!c) return;
    if (!d) { _fpNoData('fpCogsContent', 'COGS Projection'); return; }
    let h = _fpTabBarHtml('fpCogsContent');
    h += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">Total COGS</div><div class="chart-container" id="cFpCogsTot" style="height:280px"></div></div>
      <div class="chart-card"><div class="chart-title">Gross Profit</div><div class="chart-container" id="cFpCogsGP" style="height:280px"></div></div>
    </div>`;
    h += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">Transportation</div><div class="chart-container" id="cFpCogsTrans" style="height:280px"></div></div>
      <div class="chart-card"><div class="chart-title">Warehouse</div><div class="chart-container" id="cFpCogsWH" style="height:280px"></div></div>
    </div>`;
    h += _fpTable('🏭 COGS Projection', d, ['total_cogs','cogs_transportation','cogs_warehouse','gross_profit']);
    c.innerHTML = h;
    _fpChart('cFpCogsTot', d, 'total_cogs'); _fpChart('cFpCogsGP', d, 'gross_profit');
    _fpChart('cFpCogsTrans', d, 'cogs_transportation'); _fpChart('cFpCogsWH', d, 'cogs_warehouse');
  }
}))();

// ═══════════════════════════════════════════════════════════════
// OPEX — Operating expenses
// ═══════════════════════════════════════════════════════════════
const FpOpexPage = (() => ({
  async load() {
    await _fpLoad();
    window._fpRR_fpOpexContent = () => this.load();
    const c = document.getElementById('fpOpexContent'), d = _fpGetData();
    if (!c) return;
    if (!d) { _fpNoData('fpOpexContent', 'OPEX Projection'); return; }
    let h = _fpTabBarHtml('fpOpexContent');
    h += `<div class="chart-card" style="margin-bottom:16px"><div class="chart-title">OPEX Projection</div><div class="chart-container" id="cFpOpex" style="height:300px"></div></div>`;
    // OPEX as % of revenue table
    const opexRow = (d.rows||[]).find(r=>r.key==='opex')||{};
    const revRow = (d.rows||[]).find(r=>r.key==='revenue')||{};
    const aYrs = d.actual_years||[], pYrs = d.projection_years||[];
    h += `<div class="table-card"><div class="table-header"><div class="table-header-title">📑 OPEX Projection with % of Revenue</div></div><div class="table-wrap"><table><thead><tr>
      <th style="background:#1B3A5C;color:#fff;padding:10px 12px">Year</th><th style="text-align:right;background:#1B3A5C;color:#fff;padding:10px 8px">OPEX</th><th style="text-align:right;background:#1B3A5C;color:#fff;padding:10px 8px">Revenue</th><th style="text-align:right;background:#1B3A5C;color:#fff;padding:10px 8px">% of Revenue</th><th style="text-align:right;background:#1B3A5C;color:#fff;padding:10px 8px">Operating Income</th></tr></thead><tbody>`;
    const oiRow = (d.rows||[]).find(r=>r.key==='gross_profit')||{}; // approx
    [...aYrs,...pYrs].forEach(yr => {
      const o = _fpToUsd(opexRow[String(yr)]||0, yr); const rv = _fpToUsd(revRow[String(yr)]||0, yr); const r = rv||1; const isP = pYrs.includes(yr);
      const gpRow = (d.rows||[]).find(x=>x.key==='gross_profit')||{}; const oi = _fpToUsd((gpRow[String(yr)]||0) - (opexRow[String(yr)]||0), yr);
      h += `<tr><td style="padding:8px 12px;font-weight:700">${yr}${isP?' (P)':''}</td><td style="text-align:right;padding:8px;color:${isP?'#059669':'#1E293B'}">${_fpFmt(o)}</td><td style="text-align:right;padding:8px;color:#6B7280">${_fpFmt(rv)}</td><td style="text-align:right;padding:8px">${(o/r*100).toFixed(1)}%</td><td style="text-align:right;padding:8px;font-weight:600;color:${oi<0?'#DC2626':'#16A34A'}">${_fpFmt(oi)}</td></tr>`;
    });
    h += `</tbody></table></div></div>`;
    c.innerHTML = h;
    _fpChart('cFpOpex', d, 'opex');
  }
}))();

// ═══════════════════════════════════════════════════════════════
// AR — Accounts Receivable projection
// ═══════════════════════════════════════════════════════════════
const FpArPage = (() => ({
  async load() {
    await _fpLoad();
    window._fpRR_fpArContent = () => this.load();
    const c = document.getElementById('fpArContent'), d = _fpGetData();
    if (!c) return;
    if (!d) { _fpNoData('fpArContent', 'AR Projection'); return; }
    const revRow = (d.rows||[]).find(r=>r.key==='revenue')||{};
    const aYrs = d.actual_years||[], pYrs = d.projection_years||[];
    let h = _fpTabBarHtml('fpArContent');
    // Estimate AR as ~45 days of revenue (DSO assumption)
    h += `<div class="table-card"><div class="table-header"><div class="table-header-title">🧾 AR Projection (Estimated at 45 DSO)</div></div><div class="table-wrap"><table><thead><tr>
      <th style="background:#1B3A5C;color:#fff;padding:10px 12px">Year</th><th style="text-align:right;background:#1B3A5C;color:#fff;padding:10px 8px">Revenue</th><th style="text-align:right;background:#1B3A5C;color:#fff;padding:10px 8px">Est. AR Balance</th><th style="text-align:right;background:#1B3A5C;color:#fff;padding:10px 8px">Monthly Billing</th></tr></thead><tbody>`;
    [...aYrs,...pYrs].forEach(yr => {
      const rev = _fpToUsd(revRow[String(yr)]||0, yr); const isP = pYrs.includes(yr);
      const ar = rev / 365 * 45; const monthly = rev / 12;
      h += `<tr><td style="padding:8px 12px;font-weight:700">${yr}${isP?' (P)':''}</td><td style="text-align:right;padding:8px">${_fpFmt(rev)}</td><td style="text-align:right;padding:8px;color:${isP?'#059669':'#1E293B'};font-weight:600">${_fpFmt(ar)}</td><td style="text-align:right;padding:8px;color:#6B7280">${_fpFmt(monthly)}</td></tr>`;
    });
    h += `</tbody></table></div></div>`;
    c.innerHTML = h;
  }
}))();

// ═══════════════════════════════════════════════════════════════
// DAYS TO INVOICE — Cycle time targets
// ═══════════════════════════════════════════════════════════════
const FpDaysToInvoicePage = (() => ({
  async load() {
    await _fpLoad();
    window._fpRR_fpDaysToInvoiceContent = () => this.load();
    const c = document.getElementById('fpDaysToInvoiceContent'), d = _fpGetData();
    if (!c) return;
    if (!d) { _fpNoData('fpDaysToInvoiceContent', 'Days to Invoice'); return; }
    const revRow = (d.rows||[]).find(r=>r.key==='revenue')||{};
    const pYrs = d.projection_years||[];
    let h = _fpTabBarHtml('fpDaysToInvoiceContent');
    // Target DSO improvement plan
    h += `<div class="table-card"><div class="table-header"><div class="table-header-title">📅 Days to Invoice — Improvement Targets</div></div><div class="table-wrap"><table><thead><tr>
      <th style="background:#1B3A5C;color:#fff;padding:10px 12px">Year</th><th style="text-align:right;background:#1B3A5C;color:#fff;padding:10px 8px">Target DSO</th><th style="text-align:right;background:#1B3A5C;color:#fff;padding:10px 8px">Revenue</th><th style="text-align:right;background:#1B3A5C;color:#fff;padding:10px 8px">Est. AR at Target</th><th style="text-align:right;background:#1B3A5C;color:#fff;padding:10px 8px">Improvement</th></tr></thead><tbody>`;
    const baseDSO = 45;
    pYrs.forEach((yr, i) => {
      const targetDSO = Math.max(25, baseDSO - (i + 1) * 3); // improve 3 days/year
      const rev = _fpToUsd(revRow[String(yr)]||0, yr);
      const ar = rev / 365 * targetDSO;
      const improve = baseDSO - targetDSO;
      h += `<tr><td style="padding:8px 12px;font-weight:700">${yr}</td><td style="text-align:right;padding:8px;font-weight:700;color:#2563EB">${targetDSO} days</td><td style="text-align:right;padding:8px">${_fpFmt(rev)}</td><td style="text-align:right;padding:8px">${_fpFmt(ar)}</td><td style="text-align:right;padding:8px;color:#16A34A;font-weight:600">-${improve} days</td></tr>`;
    });
    h += `</tbody></table></div></div>`;
    c.innerHTML = h;
  }
}))();

window.FpOverviewPage = FpOverviewPage;
window.FpPnlPage = FpPnlPage;
window.FpSalesPage = FpSalesPage;
window.FpCogsPage = FpCogsPage;
window.FpOpexPage = FpOpexPage;
window.FpArPage = FpArPage;
window.FpDaysToInvoicePage = FpDaysToInvoicePage;
