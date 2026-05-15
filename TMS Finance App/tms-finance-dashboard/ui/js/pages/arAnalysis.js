/**
 * arAnalysis.js — Accounts Receivable Analysis
 * Mirrors Sales Breakdown layout (strat-year-tab style).
 * Tabs: Consolidated AR | TMS AR | Landstar AR | QHE Mex AR
 * Data sourced from loaded QB Transaction Pro CSV files.
 */
const ArAnalysisPage = (() => {
  let _activeTab = 'consolidated';
  let _arData    = null;   // result from API.getArFromTransactions()
  let _arCsvData = null;   // result from API.getArCsv() — AR 2020 to 2026.CSV
  let _dtpData   = null;   // result from API.getDaysToPay() — Days to Pay CSVs
  let _agingData = null;   // result from API.getAgingReport() — Aging report CSV
  let _lossesData = null;  // result from API.getLandstarLosses()
  let _qheMexArData = null; // result from API.getQheMexAr()
  const fmt = Charts.fmt;
  const fmtFull = Charts.fmt;
  const _esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const TABS = [
    { id: 'consolidated', label: 'Consolidated AR', icon: '📊' },
    { id: 'tms',          label: 'TMS AR',          icon: '💼' },
    { id: 'landstar',     label: 'Landstar AR',      icon: '🚛' },
    { id: 'qhemex',       label: 'QHE Mex AR',       icon: '🇲🇽' },
  ];

  // ── Main load (mirrors SalesBreakdownPage.load) ───────────────────────────

  async function load() {
    _renderTabs();
    await _loadActiveTab();
  }

  function switchTab(tabId) {
    _activeTab = tabId;
    _renderTabs();
    _loadActiveTab();
  }

  // ── Tab bar (same DOM pattern as salesBreakdown.js) ───────────────────────

  function _renderTabs() {
    const container = document.getElementById('arAnalysisContent');
    if (!container) return;

    let tabBar = document.getElementById('arTabBar');
    if (!tabBar) {
      container.innerHTML = '';
      tabBar = document.createElement('div');
      tabBar.id = 'arTabBar';
      tabBar.className = 'strat-year-tabs';
      tabBar.style.marginBottom = '18px';
      container.appendChild(tabBar);
    }

    tabBar.innerHTML = TABS.map(t =>
      `<button class="strat-year-tab${t.id === _activeTab ? ' active' : ''}"
        onclick="window.ArAnalysisPage.switchTab('${t.id}')">
        <span class="strat-year-num">${t.icon}</span>
        <span class="strat-year-label">${t.label}</span>
      </button>`
    ).join('');

    let contentArea = document.getElementById('arContentArea');
    if (!contentArea) {
      contentArea = document.createElement('div');
      contentArea.id = 'arContentArea';
      container.appendChild(contentArea);
    }
  }

  // ── Load active tab ───────────────────────────────────────────────────────

  async function _loadActiveTab() {
    const area = document.getElementById('arContentArea');
    if (!area) return;

    area.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading AR data...</div>';
    App.showSpinner();

    try {
      const res = await API.getArFromTransactions().catch(() => null);
      _arData = (res && !res.error) ? res : null;
    } catch (_) { _arData = null; }
    finally { App.hideSpinner(); }

    // Also load TMS AR CSV + Days to Pay + Aging data
    let arCsv = null, dtpData = null, agingData = null, lossesData = null, qheMexAr = null;
    try {
      const [csvRes, dtpRes, agingRes, lossesRes, mxArRes] = await Promise.all([
        API.getArCsv().catch(() => null),
        API.getDaysToPay().catch(() => null),
        API.getAgingReport().catch(() => null),
        API.getLandstarLosses().catch(() => null),
        API.getQheMexAr().catch(() => null),
      ]);
      arCsv = csvRes;
      dtpData = dtpRes;
      agingData = agingRes;
      lossesData = lossesRes;
      qheMexAr = mxArRes;
    } catch (_) {}
    if (arCsv && !arCsv.error) _arCsvData = arCsv;
    if (dtpData && !dtpData.error) _dtpData = dtpData;
    if (agingData && !agingData.error) _agingData = agingData;
    if (lossesData && !lossesData.error) _lossesData = lossesData;
    if (qheMexAr && !qheMexAr.error) _qheMexArData = qheMexAr;
    // Load MXN exchange rates for QHE Mex
    try { _mxArRates = await API.getMxnExchangeRates() || {}; } catch(_) { _mxArRates = {}; }

    if (_activeTab === 'consolidated') {
      _renderConsolidated(area);
    } else if (_activeTab === 'tms') {
      _renderTmsAr(area);
    } else if (_activeTab === 'landstar') {
      _renderLandstar(area);
    } else if (_activeTab === 'qhemex') {
      _renderQheMexAr(area);
    }
  }

  // ── Empty / no-data state ─────────────────────────────────────────────────

  function _emptyState(area, icon, title, desc) {
    area.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">${icon}</div>
        <div class="empty-state-title">${title}</div>
        <div class="empty-state-desc">${desc}</div>
        <button class="empty-state-btn" onclick="window.App.openFileDialog()">Upload QuickBooks CSV</button>
      </div>`;
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  function _delta(cur, pri) {
    if (!pri || pri === 0) return '';
    const chg = cur - pri;
    const pct = (chg / Math.abs(pri) * 100).toFixed(1);
    const cls = chg >= 0 ? 'up' : 'down';
    const arrow = chg >= 0 ? '▲' : '▼';
    const sign  = chg >= 0 ? '+' : '';
    return `<span class="kpi-delta ${cls}">${arrow} ${sign}${pct}%</span>`;
  }

  // ── Consolidated view ─────────────────────────────────────────────────────

  function _renderConsolidated(area) {
    if (!_arData && !_arCsvData && !_qheMexArData) {
      _emptyState(area, '📊', 'No data available',
        'Upload QuickBooks Transaction Pro CSV files (2020–2025) to view AR analysis.');
      return;
    }

    // Collect years from all sources
    const useCsv = !!_arCsvData;
    const txYears = _arData ? (_arData.years || []) : [];
    const csvYears = _arCsvData ? (_arCsvData.years || []) : [];
    const mxArYears = _qheMexArData ? (_qheMexArData.years || []) : [];
    const years = [...new Set([...txYears, ...csvYears, ...mxArYears])].sort((a, b) => a - b);

    const byYear = _arData ? (_arData.by_year || {}) : {};

    // Build merged by_year:
    // TMS: prefer CSV, fallback to transaction-derived
    // Landstar: from transaction-derived
    // QHE Mex: from balance sheet PDFs converted MXN→USD
    const mergedByYear = {};
    years.forEach(yr => {
      const txD = byYear[String(yr)] || {};
      const csvD = useCsv ? ((_arCsvData.by_year || {})[String(yr)] || {}) : {};
      const tmsVal = useCsv && csvD.total != null ? csvD.total : (txD.by_entity?.TMS || 0);
      const landstarVal = txD.by_entity?.Landstar || 0;

      // QHE Mex: use balance sheet Clientes (AR) converted to USD
      let qheVal = 0;
      if (_qheMexArData && _qheMexArData.by_year && _qheMexArData.by_year[String(yr)]) {
        const mxClientes = _qheMexArData.by_year[String(yr)].clientes || 0;
        const rate = _mxArRates[String(yr)];
        if (rate && rate > 0) {
          qheVal = mxClientes / rate;
        }
      }

      mergedByYear[String(yr)] = {
        total: tmsVal + landstarVal + qheVal,
        tms: tmsVal,
        landstar: landstarVal,
        qhemex: qheVal,
      };
    });

    const latest = years[years.length - 1];
    const prior  = years.length >= 2 ? years[years.length - 2] : null;
    const latestD = mergedByYear[String(latest)] || {};
    const priorD  = prior ? (mergedByYear[String(prior)] || {}) : null;

    const tmsLatest      = latestD.tms || 0;
    const landstarLatest = latestD.landstar || 0;
    const qheLatest      = latestD.qhemex || 0;
    const totalLatest    = latestD.total || 0;
    const tmsPrior       = priorD?.tms || 0;
    const totalPrior     = priorD?.total || 0;

    let html = '';

    // QHE Mex missing rates warning
    const mxMissingRates = mxArYears.filter(yr => !_mxArRates[String(yr)] || _mxArRates[String(yr)] <= 0);
    if (mxMissingRates.length && _qheMexArData) {
      html += `<div style="background:#FEF3C7;border:1px solid #F59E0B;border-radius:8px;padding:10px 16px;margin-bottom:14px;display:flex;align-items:center;gap:8px">
        <span style="font-size:16px">⚠️</span>
        <div><div style="font-size:12px;font-weight:700;color:#92400E">QHE Mex exchange rates missing for: ${mxMissingRates.join(', ')}</div>
        <div style="font-size:11px;color:#92400E">QHE Mex AR for those years is excluded. Set rates in the QHE Mex AR tab.</div></div>
      </div>`;
    }
    html += `<div style="display:inline-block;padding:3px 10px;border-radius:5px;background:#EFF6FF;color:#2563EB;font-size:10px;font-weight:600;margin-bottom:12px">All amounts in USD · QHE Mex converted at saved MXN/USD rates</div>`;

    // KPI row
    html += `<div class="kpi-row">
      <div class="kpi-card blue">
        <div class="kpi-label">Total AR (${latest})</div>
        <div class="kpi-value">${fmt(totalLatest)}</div>
        ${priorD ? _delta(totalLatest, totalPrior) : ''}
      </div>
      <div class="kpi-card green">
        <div class="kpi-label">TMS AR (${latest})</div>
        <div class="kpi-value">${fmt(tmsLatest)}</div>
        ${priorD ? _delta(tmsLatest, tmsPrior) : ''}
      </div>
      <div class="kpi-card yellow">
        <div class="kpi-label">Landstar AR (${latest})</div>
        <div class="kpi-value">${fmt(landstarLatest)}</div>
      </div>
      <div class="kpi-card navy">
        <div class="kpi-label">QHE Mex AR (${latest})</div>
        <div class="kpi-value">${fmt(qheLatest)}</div>
      </div>
    </div>`;

    // Annual summary table
    html += `
      <div class="table-card" style="margin-bottom:20px">
        <div class="table-header"><div class="table-header-title">Annual AR Summary</div></div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Year</th>
                <th style="text-align:right">TMS AR</th>
                <th style="text-align:right">Landstar AR</th>
                <th style="text-align:right">QHE Mex AR</th>
                <th style="text-align:right">Total AR</th>
                <th style="text-align:right">YoY Change</th>
              </tr>
            </thead>
            <tbody>
              ${years.map((yr, i) => {
                const d  = mergedByYear[String(yr)] || {};
                const pd = i > 0 ? (mergedByYear[String(years[i-1])] || {}) : null;
                const chg = pd ? (d.total || 0) - (pd.total || 0) : null;
                const chgPct = (pd && pd.total) ? (chg / pd.total * 100).toFixed(1) : null;
                return `<tr>
                  <td style="font-weight:700">${yr}</td>
                  <td style="text-align:right">${fmt(d.tms || 0)}</td>
                  <td style="text-align:right">${fmt(d.landstar || 0)}</td>
                  <td style="text-align:right">${fmt(d.qhemex || 0)}</td>
                  <td style="text-align:right;font-weight:700">${fmt(d.total || 0)}</td>
                  <td style="text-align:right;color:${chg === null ? '#6B7280' : chg >= 0 ? '#D97706' : '#16A34A'}">
                    ${chgPct !== null ? `${chg >= 0 ? '▲ +' : '▼ '}${chgPct}%` : '—'}
                  </td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>`;

    // Customer breakdown (top 10)
    const top10 = (_arData.concentration_table || []).slice(0, 10);
    if (top10.length > 0) {
      html += `
        <div style="font-size:18px;font-weight:800;color:#1E293B;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">
          AR by Customer Group
        </div>
        <div class="table-card">
          <div class="table-header"><div class="table-header-title">Customer Group Breakdown</div></div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Customer Group</th>
                  <th>Entity</th>
                  ${years.map(y => `<th style="text-align:right">${y}</th>`).join('')}
                  <th style="text-align:right">Total</th>
                </tr>
              </thead>
              <tbody>
                ${top10.map(r => `
                  <tr>
                    <td style="font-weight:600">${_esc(r.customer)}</td>
                    <td><span style="font-size:10px;font-weight:700;padding:2px 8px;border-radius:10px;
                      ${r.entity==='QHEMEX'?'background:#8B5CF620;color:#8B5CF6;border:1px solid #8B5CF640':
                        r.entity==='Landstar'?'background:#10B98120;color:#10B981;border:1px solid #10B98140':
                        'background:#2E75B620;color:#2E75B6;border:1px solid #2E75B640'}">${
                      r.entity==='QHEMEX'?'QHE Mex':r.entity}</span></td>
                    ${years.map(y => `<td style="text-align:right">${fmt(r[String(y)] || 0)}</td>`).join('')}
                    <td style="text-align:right;font-weight:700">${fmt(r.total || 0)}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>`;
    }

    // ── Charts: AR Trend + Entity stacked bar ────────────────────────────
    html += `<div class="chart-row two-col">
      <div class="chart-card">
        <div class="chart-title">Total AR Balance — Year-End Trend</div>
        <div class="chart-container" id="chartConArTrend" style="height:280px"></div>
      </div>
      <div class="chart-card">
        <div class="chart-title">AR by Entity — ${latest}</div>
        <div class="chart-container" id="chartConArEntity" style="height:280px"></div>
      </div>
    </div>`;

    // ── Aging Summary ────────────────────────────────────────────────────
    if (_agingData && _agingData.customers) {
      const agBuckets = _agingData.buckets || [];
      const agTotals = _agingData.totals || {};
      const agGrandTotal = agTotals.total || 0;

      html += `<div style="font-size:18px;font-weight:800;color:#1E293B;margin-top:16px;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">AR Aging Summary — 2026</div>`;
      html += `<div style="display:inline-block;padding:4px 12px;border-radius:6px;background:#FEF3C7;color:#D97706;font-size:10px;font-weight:600;margin-bottom:12px">Source: Aging report TMS 2026.CSV</div>`;

      html += `<div class="kpi-row" style="grid-template-columns:repeat(${agBuckets.length + 1},1fr)">`;
      agBuckets.forEach(b => {
        const val = agTotals[b.key] || 0;
        const pct = agGrandTotal ? (val / agGrandTotal * 100).toFixed(1) : '0.0';
        html += `<div class="kpi-card" style="border-top:3px solid ${b.color}">
          <div class="kpi-label">${b.label}</div>
          <div class="kpi-value">${fmt(val)}</div>
          <div class="kpi-sub">${pct}% of total</div>
        </div>`;
      });
      html += `<div class="kpi-card navy">
        <div class="kpi-label">Total AR</div>
        <div class="kpi-value">${fmt(agGrandTotal)}</div>
      </div></div>`;

      html += `<div class="chart-row two-col">
        <div class="chart-card">
          <div class="chart-title">Aging Distribution</div>
          <div class="chart-container" id="chartConAgingBar" style="height:240px"></div>
        </div>
        <div class="chart-card">
          <div class="chart-title">Aging Mix %</div>
          <div class="chart-container" id="chartConAgingPie" style="height:240px"></div>
        </div>
      </div>`;
    }

    // ── Days to Pay Summary ──────────────────────────────────────────────
    if (_dtpData && _dtpData.years) {
      const dtpYears = _dtpData.years;
      const dtpTotals = _dtpData.totals || {};
      const dtpAvg = _dtpData.averages || {};

      html += `<div style="font-size:18px;font-weight:800;color:#1E293B;margin-top:16px;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">Average Days to Pay</div>`;

      html += `<div class="kpi-row" style="grid-template-columns:repeat(${Math.min(dtpYears.length, 7)},1fr)">`;
      dtpYears.forEach(yr => {
        const val = dtpTotals[String(yr)] || dtpAvg[String(yr)] || 0;
        html += `<div class="kpi-card" style="border-top:3px solid #D97706">
          <div class="kpi-label">FY${yr}</div>
          <div class="kpi-value" style="font-size:22px">${val.toFixed(1)}<span style="font-size:12px;color:#6B7280"> days</span></div>
        </div>`;
      });
      html += `</div>`;

      html += `<div class="chart-row one-col">
        <div class="chart-card">
          <div class="chart-title">Average Days to Pay — Trend</div>
          <div class="chart-container" id="chartConDtpTrend" style="height:240px"></div>
        </div>
      </div>`;
    }

    // ── Losses Summary ───────────────────────────────────────────────────
    if (_lossesData && _lossesData.records) {
      const totalLosses = _lossesData.total_losses || 0;
      const byCompany = _lossesData.by_company || {};
      const records = _lossesData.records || [];

      html += `<div style="font-size:18px;font-weight:800;color:#1E293B;margin-top:16px;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #DC2626">Losses & Write-Offs Summary</div>`;
      html += `<div style="display:inline-block;padding:4px 12px;border-radius:6px;background:#FEE2E2;color:#DC2626;font-size:10px;font-weight:600;margin-bottom:12px">Source: Landstar Losses file.xlsx</div>`;

      html += `<div class="kpi-row">
        <div class="kpi-card" style="border-top:3px solid #DC2626">
          <div class="kpi-label">Total Losses</div>
          <div class="kpi-value" style="color:#DC2626">${fmt(totalLosses)}</div>
          <div class="kpi-sub">${records.length} incidents</div>
        </div>`;
      Object.entries(byCompany).forEach(([company, amount]) => {
        const color = company === 'QHE Logistics' ? '#D97706' : '#2E75B6';
        html += `<div class="kpi-card" style="border-top:3px solid ${color}">
          <div class="kpi-label">${_esc(company)}</div>
          <div class="kpi-value">${fmt(amount)}</div>
          <div class="kpi-sub">${records.filter(r => r.company === company).length} incidents</div>
        </div>`;
      });
      html += `</div>`;

      html += `<div class="chart-row two-col">
        <div class="chart-card">
          <div class="chart-title">Losses by Year</div>
          <div class="chart-container" id="chartConLossesYear" style="height:240px"></div>
        </div>
        <div class="chart-card">
          <div class="chart-title">Losses by Company</div>
          <div class="chart-container" id="chartConLossesPie" style="height:240px"></div>
        </div>
      </div>`;
    }

    area.innerHTML = html;

    // ── Render Plotly charts ─────────────────────────────────────────────
    if (typeof Plotly !== 'undefined') {
      const chartCfg = { responsive: true, displayModeBar: false };
      const transBg = { paper_bgcolor: 'transparent', plot_bgcolor: 'transparent' };

      // AR Trend — stacked bar by entity
      const trendEl = document.getElementById('chartConArTrend');
      if (trendEl) {
        const tmsVals = years.map(y => (mergedByYear[String(y)] || {}).tms || 0);
        const lsVals = years.map(y => (mergedByYear[String(y)] || {}).landstar || 0);
        const mxVals = years.map(y => (mergedByYear[String(y)] || {}).qhemex || 0);
        const totals = years.map(y => (mergedByYear[String(y)] || {}).total || 0);
        const annotations = years.map((yr, i) => ({
          x: String(yr), y: totals[i], text: `<b>${fmt(totals[i])}</b>`, showarrow: false, yshift: 14, font: { size: 10, color: '#1B3A5C' },
        }));
        Plotly.newPlot(trendEl, [
          { x: years.map(String), y: tmsVals, name: 'TMS', type: 'bar', marker: { color: '#2563EB' }, text: tmsVals.map(v => v > 0 ? fmt(v) : ''), textposition: 'inside', textfont: { size: 9, color: '#fff' }, insidetextanchor: 'middle' },
          { x: years.map(String), y: lsVals, name: 'Landstar', type: 'bar', marker: { color: '#D97706' }, text: lsVals.map(v => v > 0 ? fmt(v) : ''), textposition: 'inside', textfont: { size: 9, color: '#fff' }, insidetextanchor: 'middle' },
          { x: years.map(String), y: mxVals, name: 'QHE Mex', type: 'bar', marker: { color: '#16A34A' }, text: mxVals.map(v => v > 0 ? fmt(v) : ''), textposition: 'inside', textfont: { size: 9, color: '#fff' }, insidetextanchor: 'middle' },
        ], { barmode: 'stack', margin: { t: 30, b: 40, l: 60, r: 10 }, yaxis: { showticklabels: false, showgrid: false, zeroline: false }, annotations, legend: { orientation: 'h', y: -0.15, font: { size: 11 } }, ...transBg }, chartCfg);
      }

      // AR by Entity pie
      const entityEl = document.getElementById('chartConArEntity');
      if (entityEl) {
        Plotly.newPlot(entityEl, [{
          labels: ['TMS', 'Landstar', 'QHE Mex'], values: [tmsLatest, landstarLatest, qheLatest],
          type: 'pie', marker: { colors: ['#2563EB', '#D97706', '#16A34A'] },
          hole: 0.45, textinfo: 'label+percent', textposition: 'outside', cliponaxis: false,
          hovertemplate: '<b>%{label}</b><br>%{value:$,.0f} (%{percent})<extra></extra>',
        }], { margin: { t: 10, b: 10, l: 10, r: 10 }, showlegend: false, ...transBg }, chartCfg);
      }

      // Aging charts
      if (_agingData && _agingData.buckets) {
        const agBuckets = _agingData.buckets;
        const agTotals = _agingData.totals || {};

        const agBarEl = document.getElementById('chartConAgingBar');
        if (agBarEl) {
          Plotly.newPlot(agBarEl, [{
            x: agBuckets.map(b => b.label), y: agBuckets.map(b => agTotals[b.key] || 0),
            type: 'bar', marker: { color: agBuckets.map(b => b.color) },
            text: agBuckets.map(b => fmt(agTotals[b.key] || 0)), textposition: 'outside', cliponaxis: false,
            textfont: { size: 11, color: '#1B3A5C' },
          }], { margin: { t: 20, b: 50, l: 60, r: 20 }, yaxis: { showticklabels: false, showgrid: false, zeroline: false }, ...transBg }, chartCfg);
        }

        const agPieEl = document.getElementById('chartConAgingPie');
        if (agPieEl) {
          Plotly.newPlot(agPieEl, [{
            labels: agBuckets.map(b => b.label), values: agBuckets.map(b => Math.max(agTotals[b.key] || 0, 0)),
            type: 'pie', marker: { colors: agBuckets.map(b => b.color) },
            hole: 0.45, textinfo: 'label+percent', textposition: 'outside', cliponaxis: false,
          }], { margin: { t: 10, b: 10, l: 10, r: 10 }, showlegend: false, ...transBg }, chartCfg);
        }
      }

      // DTP Trend
      if (_dtpData && _dtpData.years) {
        const dtpEl = document.getElementById('chartConDtpTrend');
        if (dtpEl) {
          const dtpYears = _dtpData.years;
          const dtpTotals = _dtpData.totals || {};
          const dtpAvg = _dtpData.averages || {};
          const vals = dtpYears.map(y => dtpTotals[String(y)] || dtpAvg[String(y)] || 0);
          Plotly.newPlot(dtpEl, [{
            x: dtpYears.map(String), y: vals, type: 'scatter', mode: 'lines+markers+text',
            line: { color: '#D97706', width: 3 },
            marker: { color: '#fff', size: 9, line: { color: '#D97706', width: 2.5 } },
            text: vals.map(v => v.toFixed(1) + 'd'), textposition: 'top center', cliponaxis: false,
            textfont: { size: 11, color: '#D97706' },
          }], { margin: { t: 20, b: 40, l: 50, r: 20 }, yaxis: { showticklabels: false, showgrid: false, zeroline: false }, ...transBg }, chartCfg);
        }
      }

      // Losses charts
      if (_lossesData) {
        const byYear = _lossesData.by_year || {};
        const byCompany = _lossesData.by_company || {};

        const lYearEl = document.getElementById('chartConLossesYear');
        if (lYearEl) {
          const yrs = Object.keys(byYear).sort();
          Plotly.newPlot(lYearEl, [{
            x: yrs, y: yrs.map(y => byYear[y] || 0), type: 'bar', marker: { color: '#DC2626' },
            text: yrs.map(y => fmt(byYear[y] || 0)), textposition: 'outside', cliponaxis: false,
            textfont: { size: 10, color: '#1B3A5C' },
          }], { margin: { t: 20, b: 40, l: 60, r: 20 }, yaxis: { showticklabels: false, showgrid: false, zeroline: false }, ...transBg }, chartCfg);
        }

        const lPieEl = document.getElementById('chartConLossesPie');
        if (lPieEl) {
          const companies = Object.keys(byCompany);
          Plotly.newPlot(lPieEl, [{
            labels: companies, values: companies.map(c => byCompany[c]),
            type: 'pie', marker: { colors: ['#D97706', '#2E75B6'] },
            hole: 0.45, textinfo: 'label+percent', textposition: 'outside', cliponaxis: false,
          }], { margin: { t: 10, b: 10, l: 10, r: 10 }, showlegend: false, ...transBg }, chartCfg);
        }
      }
    }
  }

  // ── Entity view (TMS or QHE Mex) ─────────────────────────────────────────

  function _renderEntity(area, entityKey, title) {
    if (!_arData) {
      _emptyState(area, '📊', 'No data available',
        'Upload QuickBooks Transaction Pro CSV files to view AR data.');
      return;
    }

    const years  = _arData.years || [];
    const byYear = _arData.by_year || {};
    const rows   = (_arData.concentration_table || []).filter(r => r.entity === entityKey);
    const latest = years[years.length - 1];
    const prior  = years.length >= 2 ? years[years.length - 2] : null;

    const latestTotal = byYear[String(latest)]?.by_entity?.[entityKey] || 0;
    const priorTotal  = prior ? (byYear[String(prior)]?.by_entity?.[entityKey] || 0) : null;

    if (rows.length === 0 && latestTotal === 0) {
      _emptyState(area, entityKey === 'QHEMEX' ? '🇲🇽' : '💼',
        `No ${entityKey === 'QHEMEX' ? 'QHE Mex' : 'TMS'} AR data`,
        'No invoiced receivables found for this entity in the loaded transaction files.');
      return;
    }

    let html = '';

    // KPI cards per year (last 4)
    const kpiYears = years.slice(-4);
    html += `<div class="kpi-row">
      ${kpiYears.map(yr => {
        const amt = byYear[String(yr)]?.by_entity?.[entityKey] || 0;
        return `<div class="kpi-card blue">
          <div class="kpi-label">AR Invoiced ${yr}</div>
          <div class="kpi-value">${fmt(amt)}</div>
        </div>`;
      }).join('')}
    </div>`;

    // Annual trend table
    html += `
      <div class="table-card" style="margin-bottom:20px">
        <div class="table-header"><div class="table-header-title">${_esc(title)} — Annual Summary</div></div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Year</th>
                <th style="text-align:right">AR Invoiced</th>
                <th style="text-align:right">YoY Change</th>
                <th style="text-align:right">YoY %</th>
              </tr>
            </thead>
            <tbody>
              ${years.map((yr, i) => {
                const amt  = byYear[String(yr)]?.by_entity?.[entityKey] || 0;
                const pAmt = i > 0 ? (byYear[String(years[i-1])]?.by_entity?.[entityKey] || 0) : null;
                const chg  = pAmt !== null ? amt - pAmt : null;
                const pct  = (pAmt !== null && pAmt !== 0) ? (chg / pAmt * 100).toFixed(1) : null;
                return `<tr>
                  <td style="font-weight:700">${yr}</td>
                  <td style="text-align:right;font-weight:600">${fmt(amt)}</td>
                  <td style="text-align:right;color:${chg === null ? '#6B7280' : chg >= 0 ? '#10B981' : '#EF4444'}">
                    ${chg !== null ? `${chg >= 0 ? '+' : ''}${fmt(chg)}` : '—'}
                  </td>
                  <td style="text-align:right;color:${pct === null ? '#6B7280' : chg >= 0 ? '#10B981' : '#EF4444'}">
                    ${pct !== null ? `${chg >= 0 ? '▲ +' : '▼ '}${pct}%` : '—'}
                  </td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>`;

    // By-customer group table
    if (rows.length > 0) {
      html += `
        <div style="font-size:18px;font-weight:800;color:#1E293B;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">
          AR by Customer Group
        </div>
        <div class="table-card">
          <div class="table-header"><div class="table-header-title">Customer Group Detail</div></div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Customer Group</th>
                  ${years.map(y => `<th style="text-align:right">${y}</th>`).join('')}
                  <th style="text-align:right">Total</th>
                </tr>
              </thead>
              <tbody>
                ${rows.map(r => `
                  <tr>
                    <td style="font-weight:600">${_esc(r.customer)}</td>
                    ${years.map(y => `<td style="text-align:right">${fmt(r[String(y)] || 0)}</td>`).join('')}
                    <td style="text-align:right;font-weight:700">${fmt(r.total || 0)}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>`;
    }

    area.innerHTML = html;
  }

  // ── TMS AR (from AR 2020 to 2026.CSV) ────────────────────────────────────

  function _renderTmsAr(area) {
    if (!_arCsvData) {
      // Fall back to transaction-derived data
      _renderEntity(area, 'TMS', '💼 TMS AR');
      return;
    }

    const { years, by_year, customers } = _arCsvData;
    if (!years || !years.length) {
      _emptyState(area, '💼', 'No TMS AR data', 'AR 2020 to 2026.CSV could not be parsed.');
      return;
    }

    const latest = years[years.length - 1];
    const prior = years.length >= 2 ? years[years.length - 2] : null;
    const latestD = by_year[String(latest)] || {};
    const priorD = prior ? (by_year[String(prior)] || {}) : null;

    let html = '';

    html += `<div style="display:inline-block;padding:4px 12px;border-radius:6px;background:#EFF6FF;color:#2563EB;font-size:10px;font-weight:600;margin-bottom:12px">Source: AR 2020 to 2026.CSV · Year-end AR balances (Dec 31)</div>`;

    // KPI cards — last 4 years
    const kpiYears = years.slice(-4);
    html += `<div class="kpi-row">`;
    kpiYears.forEach((yr, i) => {
      const amt = (by_year[String(yr)] || {}).total || 0;
      const prevYr = i > 0 ? kpiYears[i - 1] : (years.length > kpiYears.length ? years[years.length - kpiYears.length - 1] : null);
      const prevAmt = prevYr ? ((by_year[String(prevYr)] || {}).total || 0) : null;
      const colors = ['blue', 'green', 'yellow', 'navy'];
      html += `<div class="kpi-card ${colors[i]}">
        <div class="kpi-label">AR Balance Dec 31, ${yr}</div>
        <div class="kpi-value">${fmt(amt)}</div>
        ${prevAmt ? _delta(amt, prevAmt) : ''}
      </div>`;
    });
    html += `</div>`;

    // AR Trend chart
    html += `<div class="chart-row two-col">
      <div class="chart-card">
        <div class="chart-title">AR Balance Trend (Year-End)</div>
        <div class="chart-container" id="chartTmsArTrend" style="height:280px"></div>
      </div>
      <div class="chart-card">
        <div class="chart-title">Top 10 Customers — Dec 31, ${latest}</div>
        <div class="chart-container" id="chartTmsArTop10" style="height:280px"></div>
      </div>
    </div>`;

    // ── Aging Report ──────────────────────────────────────────────────────
    if (_agingData && _agingData.customers) {
      const agBuckets = _agingData.buckets || [];
      const agTotals = _agingData.totals || {};
      const agCustomers = _agingData.customers || [];
      const agGrandTotal = agTotals.total || agCustomers.reduce((s, c) => s + (c.total || 0), 0);

      html += `<div style="font-size:18px;font-weight:800;color:#1E293B;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">AR Aging Report — 2026</div>`;
      html += `<div style="display:inline-block;padding:4px 12px;border-radius:6px;background:#FEF3C7;color:#D97706;font-size:10px;font-weight:600;margin-bottom:14px">Source: Aging report TMS 2026.CSV</div>`;

      // Aging KPI cards
      html += `<div class="kpi-row" style="grid-template-columns:repeat(${agBuckets.length + 1},1fr)">`;
      agBuckets.forEach(b => {
        const val = agTotals[b.key] || 0;
        const pct = agGrandTotal ? (val / agGrandTotal * 100).toFixed(1) : '0.0';
        html += `<div class="kpi-card" style="border-top:3px solid ${b.color}">
          <div class="kpi-label">${b.label}</div>
          <div class="kpi-value">${fmt(val)}</div>
          <div class="kpi-sub">${pct}% of total</div>
        </div>`;
      });
      html += `<div class="kpi-card navy">
        <div class="kpi-label">Total AR</div>
        <div class="kpi-value">${fmt(agGrandTotal)}</div>
      </div>`;
      html += `</div>`;

      // Aging bar chart + pie
      html += `<div class="chart-row two-col">
        <div class="chart-card">
          <div class="chart-title">AR Aging Distribution</div>
          <div class="chart-container" id="chartAgingBar" style="height:260px"></div>
        </div>
        <div class="chart-card">
          <div class="chart-title">Aging Mix %</div>
          <div class="chart-container" id="chartAgingPie" style="height:260px"></div>
        </div>
      </div>`;

      // Aging by customer table — top 20 + Other
      const agSorted = [...agCustomers].filter(c => Math.abs(c.total || 0) >= 0.01).sort((a, b) => (b.total || 0) - (a.total || 0));
      const agTop = agSorted.slice(0, 20);
      const agRest = agSorted.slice(20);

      html += `<div class="table-card" style="margin-bottom:20px">
        <div class="table-header"><div class="table-header-title">Aging by Customer — 2026</div></div>
        <div class="table-wrap" style="overflow-x:auto"><table><thead><tr>
          <th style="text-align:left;min-width:240px">Customer</th>
          ${agBuckets.map(b => `<th style="text-align:right;min-width:100px">${b.label}</th>`).join('')}
          <th style="text-align:right;min-width:110px;font-weight:800">Total</th>
        </tr></thead><tbody>`;

      agTop.forEach(c => {
        html += `<tr>
          <td style="font-weight:600;white-space:nowrap">${_esc(c.customer)}</td>
          ${agBuckets.map(b => {
            const val = c[b.key] || 0;
            const color = val < 0 ? 'color:#DC2626' : (val > 0 ? '' : 'color:#D1D5DB');
            return `<td style="text-align:right;${color}">${val !== 0 ? fmt(val) : '—'}</td>`;
          }).join('')}
          <td style="text-align:right;font-weight:700">${fmt(c.total)}</td>
        </tr>`;
      });

      if (agRest.length > 0) {
        html += `<tr style="border-top:1px solid #E5E7EB;background:#FAFBFC;font-style:italic">
          <td style="font-weight:600;color:#6B7280">Other (${agRest.length} customers)</td>
          ${agBuckets.map(b => {
            const val = agRest.reduce((s, c) => s + (c[b.key] || 0), 0);
            return `<td style="text-align:right;color:#6B7280">${val !== 0 ? fmt(val) : '—'}</td>`;
          }).join('')}
          <td style="text-align:right;color:#6B7280;font-weight:700">${fmt(agRest.reduce((s, c) => s + (c.total || 0), 0))}</td>
        </tr>`;
      }

      html += `<tr style="font-weight:700;border-top:2px solid #374151;background:#F8FAFC">
        <td>TOTAL</td>
        ${agBuckets.map(b => `<td style="text-align:right">${fmt(agTotals[b.key] || 0)}</td>`).join('')}
        <td style="text-align:right">${fmt(agGrandTotal)}</td>
      </tr>`;

      html += `</tbody></table></div></div>`;
    }

    // Annual summary table
    html += `<div class="table-card" style="margin-bottom:20px">
      <div class="table-header"><div class="table-header-title">💼 TMS AR — Annual Summary (Year-End Balances)</div></div>
      <div class="table-wrap"><table><thead><tr>
        <th>Year</th>
        <th style="text-align:right">AR Balance</th>
        <th style="text-align:right">YoY Change</th>
        <th style="text-align:right">YoY %</th>
        <th style="text-align:right">Active Customers</th>
      </tr></thead><tbody>`;

    years.forEach((yr, i) => {
      const d = by_year[String(yr)] || {};
      const amt = d.total || 0;
      const pAmt = i > 0 ? ((by_year[String(years[i - 1])] || {}).total || 0) : null;
      const chg = pAmt !== null ? amt - pAmt : null;
      const pct = (pAmt !== null && pAmt !== 0) ? (chg / Math.abs(pAmt) * 100).toFixed(1) : null;
      const custCount = Object.keys(d.by_customer || {}).length;
      html += `<tr>
        <td style="font-weight:700">Dec 31, ${yr}</td>
        <td style="text-align:right;font-weight:600">${fmt(amt)}</td>
        <td style="text-align:right;color:${chg === null ? '#6B7280' : chg >= 0 ? '#D97706' : '#16A34A'}">
          ${chg !== null ? `${chg >= 0 ? '+' : ''}${fmt(chg)}` : '—'}
        </td>
        <td style="text-align:right;color:${pct === null ? '#6B7280' : chg >= 0 ? '#D97706' : '#16A34A'}">
          ${pct !== null ? `${chg >= 0 ? '▲ +' : '▼ '}${pct}%` : '—'}
        </td>
        <td style="text-align:right">${custCount}</td>
      </tr>`;
    });
    html += `</tbody></table></div></div>`;

    // Customer detail table — top 10 + Other
    const nonZero = customers.filter(c => Math.abs(c.total || 0) >= 0.01);
    if (nonZero.length) {
      // Sort by latest year descending for top-10 ranking
      const sortedByLatest = [...nonZero].sort((a, b) => (b[String(latest)] || 0) - (a[String(latest)] || 0));
      const top10 = sortedByLatest.slice(0, 20);
      const rest = sortedByLatest.slice(20);

      // Build "Other" row by summing the rest
      const otherRow = { customer: 'Other' };
      years.forEach(y => { otherRow[String(y)] = rest.reduce((s, c) => s + (c[String(y)] || 0), 0); });

      html += `<div style="font-size:18px;font-weight:800;color:#1E293B;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">AR by Customer</div>`;
      html += `<div class="table-card">
        <div class="table-header"><div class="table-header-title">Customer AR Balances — All Years</div></div>
        <div class="table-wrap" style="overflow-x:auto"><table><thead><tr>
          <th style="text-align:left;min-width:240px;position:sticky;left:0;background:#fff;z-index:2">Customer</th>
          ${years.map(y => `<th style="text-align:right;min-width:110px">Dec 31, ${y}</th>`).join('')}
        </tr></thead><tbody>`;

      top10.forEach(c => {
        html += `<tr>
          <td style="font-weight:600;position:sticky;left:0;background:#fff;z-index:1;white-space:nowrap">${_esc(c.customer)}</td>
          ${years.map(y => {
            const val = c[String(y)] || 0;
            const cellColor = val < 0 ? 'color:#DC2626' : (val > 0 ? '' : 'color:#D1D5DB');
            return `<td style="text-align:right;${cellColor}">${val !== 0 ? fmtFull(val) : '—'}</td>`;
          }).join('')}
        </tr>`;
      });

      // Other row
      if (rest.length > 0) {
        html += `<tr style="border-top:1px solid #E5E7EB;background:#FAFBFC;font-style:italic">
          <td style="font-weight:600;position:sticky;left:0;background:#FAFBFC;z-index:1;color:#6B7280">Other (${rest.length} customers)</td>
          ${years.map(y => {
            const val = otherRow[String(y)] || 0;
            const cellColor = val < 0 ? 'color:#DC2626' : (val > 0 ? 'color:#6B7280' : 'color:#D1D5DB');
            return `<td style="text-align:right;${cellColor}">${val !== 0 ? fmtFull(val) : '—'}</td>`;
          }).join('')}
        </tr>`;
      }

      // Total row
      html += `<tr style="font-weight:700;border-top:2px solid #374151;background:#F8FAFC">
        <td style="position:sticky;left:0;background:#F8FAFC;z-index:1">TOTAL</td>
        ${years.map(y => `<td style="text-align:right">${fmt((by_year[String(y)] || {}).total || 0)}</td>`).join('')}
      </tr>`;

      html += `</tbody></table></div></div>`;
    }

    // ── Days to Pay section ─────────────────────────────────────────────
    if (_dtpData && _dtpData.years && _dtpData.years.length) {
      const dtpYears = _dtpData.years;
      const dtpCustomers = _dtpData.customers || [];
      const dtpTotals = _dtpData.totals || {};
      const dtpAvg = _dtpData.averages || {};
      const dtpLatest = String(dtpYears[dtpYears.length - 1]);
      const dtpPrior = dtpYears.length >= 2 ? String(dtpYears[dtpYears.length - 2]) : null;

      html += `<div style="font-size:18px;font-weight:800;color:#1E293B;margin-top:28px;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">Average Days to Pay</div>`;
      html += `<div style="display:inline-block;padding:4px 12px;border-radius:6px;background:#FEF3C7;color:#D97706;font-size:10px;font-weight:600;margin-bottom:14px">Source: TMS Days to Pay 2020–2026.CSV</div>`;

      // DTP KPI cards
      const latestAvg = dtpTotals[dtpLatest] || dtpAvg[dtpLatest] || 0;
      const priorAvg = dtpPrior ? (dtpTotals[dtpPrior] || dtpAvg[dtpPrior] || 0) : null;
      const latestCount = dtpCustomers.filter(c => c[dtpLatest] != null && c[dtpLatest] > 0).length;

      html += `<div class="kpi-row">
        <div class="kpi-card yellow">
          <div class="kpi-label">Avg Days to Pay (${dtpLatest})</div>
          <div class="kpi-value">${latestAvg.toFixed(1)}</div>
          ${priorAvg ? (() => {
            const chg = latestAvg - priorAvg;
            const cls = chg <= 0 ? 'up' : 'down';
            const arrow = chg <= 0 ? '▼' : '▲';
            return `<span class="kpi-delta ${cls}">${arrow} ${chg > 0 ? '+' : ''}${chg.toFixed(1)} days</span>`;
          })() : ''}
          <div class="kpi-sub">Weighted average across all customers</div>
        </div>
        <div class="kpi-card blue">
          <div class="kpi-label">Active Customers (${dtpLatest})</div>
          <div class="kpi-value">${latestCount}</div>
        </div>
        <div class="kpi-card green">
          <div class="kpi-label">Best Payer</div>
          <div class="kpi-value" style="font-size:16px">${(() => {
            const best = dtpCustomers.filter(c => c[dtpLatest] > 0).sort((a, b) => a[dtpLatest] - b[dtpLatest])[0];
            return best ? _esc(best.customer.length > 25 ? best.customer.substring(0, 23) + '...' : best.customer) : '—';
          })()}</div>
          <div class="kpi-sub">${(() => {
            const best = dtpCustomers.filter(c => c[dtpLatest] > 0).sort((a, b) => a[dtpLatest] - b[dtpLatest])[0];
            return best ? best[dtpLatest].toFixed(1) + ' days' : '';
          })()}</div>
        </div>
        <div class="kpi-card navy">
          <div class="kpi-label">Slowest Payer</div>
          <div class="kpi-value" style="font-size:16px">${(() => {
            const worst = dtpCustomers.filter(c => c[dtpLatest] > 0).sort((a, b) => b[dtpLatest] - a[dtpLatest])[0];
            return worst ? _esc(worst.customer.length > 25 ? worst.customer.substring(0, 23) + '...' : worst.customer) : '—';
          })()}</div>
          <div class="kpi-sub">${(() => {
            const worst = dtpCustomers.filter(c => c[dtpLatest] > 0).sort((a, b) => b[dtpLatest] - a[dtpLatest])[0];
            return worst ? worst[dtpLatest].toFixed(1) + ' days' : '';
          })()}</div>
        </div>
      </div>`;

      // DTP Trend + Top 10 charts
      html += `<div class="chart-row two-col">
        <div class="chart-card">
          <div class="chart-title">Average Days to Pay — Trend</div>
          <div class="chart-container" id="chartDtpTrend" style="height:260px"></div>
        </div>
        <div class="chart-card">
          <div class="chart-title">Slowest Payers — ${dtpLatest}</div>
          <div class="chart-container" id="chartDtpSlowest" style="height:260px"></div>
        </div>
      </div>`;

      // DTP Customer table — same order as AR Balances table (top 20 by AR balance)
      const dtpByName = {};
      dtpCustomers.forEach(c => { dtpByName[c.customer] = c; });

      // Use the AR Balances top-20 customer order (sortedByLatest defined earlier)
      const arTop20Names = (typeof sortedByLatest !== 'undefined' ? sortedByLatest : nonZero).slice(0, 20).map(c => c.customer);
      const dtpTop = arTop20Names.map(name => dtpByName[name]).filter(Boolean);
      const dtpMatchedNames = new Set(dtpTop.map(c => c.customer));
      const dtpRest = dtpCustomers.filter(c => !dtpMatchedNames.has(c.customer) && dtpYears.some(y => c[String(y)] > 0));

      html += `<div class="table-card" style="margin-top:16px">
        <div class="table-header"><div class="table-header-title">Days to Pay by Customer — ${dtpLatest}</div></div>
        <div class="table-wrap"><table><thead><tr>
          <th style="text-align:left;min-width:240px">Customer</th>
          <th style="text-align:right;min-width:110px">Avg Days to Pay</th>
        </tr></thead><tbody>`;

      dtpTop.forEach(c => {
        const val = c[dtpLatest];
        if (val == null || val === 0) return;
        const color = val > 60 ? 'color:#DC2626;font-weight:600' : val > 45 ? 'color:#D97706' : 'color:#16A34A';
        html += `<tr>
          <td style="font-weight:600;white-space:nowrap">${_esc(c.customer)}</td>
          <td style="text-align:right;${color}">${val.toFixed(1)}</td>
        </tr>`;
      });

      if (dtpRest.length > 0) {
        const restVals = dtpRest.filter(c => c[dtpLatest] > 0).map(c => c[dtpLatest]);
        const restAvg = restVals.length ? (restVals.reduce((s, v) => s + v, 0) / restVals.length) : 0;
        html += `<tr style="border-top:1px solid #E5E7EB;background:#FAFBFC;font-style:italic">
          <td style="font-weight:600;color:#6B7280">Other (${dtpRest.length} customers)</td>
          <td style="text-align:right;color:#6B7280">${restAvg > 0 ? restAvg.toFixed(1) : '—'}</td>
        </tr>`;
      }

      html += `<tr style="font-weight:700;border-top:2px solid #374151;background:#F8FAFC">
        <td>AVERAGE</td>
        <td style="text-align:right">${(dtpTotals[dtpLatest] || dtpAvg[dtpLatest] || 0).toFixed(1)}</td>
      </tr>`;

      html += `</tbody></table></div></div>`;
    }

    // ── TMS Losses & Write-Offs ─────────────────────────────────────────
    if (_lossesData && _lossesData.records) {
      const tmsLosses = _lossesData.records.filter(r => r.company === 'TMS');
      if (tmsLosses.length > 0) {
        const tmsTotal = tmsLosses.reduce((s, r) => s + r.amount, 0);

        html += `<div style="font-size:18px;font-weight:800;color:#1E293B;margin-top:28px;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #DC2626">TMS Write-Offs</div>`;
        html += `<div style="display:inline-block;padding:4px 12px;border-radius:6px;background:#FEE2E2;color:#DC2626;font-size:10px;font-weight:600;margin-bottom:14px">Source: Landstar Losses file.xlsx · TMS records only · ${tmsLosses.length} write-offs · Total: ${fmt(tmsTotal)}</div>`;

        html += `<div class="table-card" style="margin-bottom:20px">
          <div class="table-header"><div class="table-header-title">TMS Write-Off Detail</div></div>
          <div class="table-wrap" style="overflow-x:auto"><table><thead><tr>
            <th style="text-align:left;min-width:100px">Date</th>
            <th style="text-align:left;min-width:200px">Customer</th>
            <th style="text-align:left;min-width:120px">Description</th>
            <th style="text-align:right;min-width:110px">Amount</th>
          </tr></thead><tbody>`;

        tmsLosses.forEach(r => {
          html += `<tr>
            <td style="font-size:12px">${r.date || '—'}</td>
            <td style="font-weight:600;font-size:12px">${_esc(r.customer)}</td>
            <td style="font-size:12px;color:#6B7280">${_esc(r.description)}</td>
            <td style="text-align:right;font-weight:600;color:#DC2626">${fmt(r.amount)}</td>
          </tr>`;
        });

        html += `<tr style="font-weight:700;border-top:2px solid #374151;background:#FEE2E2">
          <td colspan="3">TOTAL</td>
          <td style="text-align:right;color:#DC2626">${fmt(tmsTotal)}</td>
        </tr>`;

        html += `</tbody></table></div></div>`;
      }
    }

    area.innerHTML = html;

    // Render charts
    if (typeof Plotly !== 'undefined') {
      // AR Trend bar chart
      const trendEl = document.getElementById('chartTmsArTrend');
      if (trendEl) {
        const vals = years.map(y => (by_year[String(y)] || {}).total || 0);
        Plotly.newPlot(trendEl, [{
          x: years.map(y => String(y)),
          y: vals,
          type: 'bar',
          marker: { color: vals.map(v => v >= 0 ? '#2E75B6' : '#DC2626'), line: { color: '#fff', width: 0.5 } },
          text: vals.map(v => fmt(v)),
          textposition: 'outside',
          cliponaxis: false,
          textfont: { size: 12, color: '#1B3A5C', family: 'DM Sans, system-ui' },
          hovertemplate: '<b>Dec 31, %{x}</b><br>AR Balance: %{y:$,.0f}<extra></extra>',
        }], {
          margin: { t: 20, b: 40, l: 60, r: 20 },
          yaxis: { showticklabels: false, showgrid: false, zeroline: true, zerolinecolor: '#E5E7EB' },
          xaxis: { tickfont: { size: 12 } },
          paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
        }, { responsive: true, displayModeBar: false });
      }

      // Top 10 customers horizontal bar
      const top10El = document.getElementById('chartTmsArTop10');
      if (top10El && customers.length) {
        const top10 = customers.filter(c => (c[String(latest)] || 0) > 0).slice(0, 10).reverse();
        const palette = ['#2E75B6','#16A34A','#D97706','#7C3AED','#DB2777','#0891B2','#EA580C','#65A30D','#DC2626','#6366F1'];
        Plotly.newPlot(top10El, [{
          x: top10.map(c => c[String(latest)] || 0),
          y: top10.map(c => c.customer.length > 30 ? c.customer.substring(0, 28) + '...' : c.customer),
          type: 'bar',
          orientation: 'h',
          marker: { color: top10.map((_, i) => palette[i % palette.length]) },
          text: top10.map(c => fmt(c[String(latest)] || 0)),
          textposition: 'outside',
          cliponaxis: false,
          textfont: { size: 10, color: '#1B3A5C' },
          hovertemplate: '<b>%{y}</b><br>AR: %{x:$,.0f}<extra></extra>',
        }], {
          margin: { t: 10, r: 80, b: 30, l: 200 },
          xaxis: { showticklabels: false, showgrid: false, zeroline: false },
          yaxis: { autorange: 'reversed', tickfont: { size: 10 } },
          bargap: 0.3,
          paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
        }, { responsive: true, displayModeBar: false });
      }

      // Aging charts
      if (_agingData && _agingData.buckets) {
        const agBuckets = _agingData.buckets;
        const agTotals = _agingData.totals || {};

        const agBarEl = document.getElementById('chartAgingBar');
        if (agBarEl) {
          Plotly.newPlot(agBarEl, [{
            x: agBuckets.map(b => b.label),
            y: agBuckets.map(b => agTotals[b.key] || 0),
            type: 'bar',
            marker: { color: agBuckets.map(b => b.color), line: { color: '#fff', width: 0.5 } },
            text: agBuckets.map(b => fmt(agTotals[b.key] || 0)),
            textposition: 'outside',
            cliponaxis: false,
            textfont: { size: 11, color: '#1B3A5C', family: 'DM Sans, system-ui' },
            hovertemplate: '<b>%{x}</b><br>%{y:$,.0f}<extra></extra>',
          }], {
            margin: { t: 20, b: 50, l: 60, r: 20 },
            yaxis: { showticklabels: false, showgrid: false, zeroline: false },
            xaxis: { tickfont: { size: 11 } },
            paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
          }, { responsive: true, displayModeBar: false });
        }

        const agPieEl = document.getElementById('chartAgingPie');
        if (agPieEl) {
          const vals = agBuckets.map(b => Math.max(agTotals[b.key] || 0, 0));
          Plotly.newPlot(agPieEl, [{
            labels: agBuckets.map(b => b.label),
            values: vals,
            type: 'pie',
            marker: { colors: agBuckets.map(b => b.color) },
            hole: 0.45,
            textinfo: 'label+percent',
            textposition: 'outside',
            cliponaxis: false,
            textfont: { size: 10 },
            hovertemplate: '<b>%{label}</b><br>%{value:$,.0f} (%{percent})<extra></extra>',
          }], {
            margin: { t: 10, b: 10, l: 10, r: 10 },
            showlegend: false,
            paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
          }, { responsive: true, displayModeBar: false });
        }
      }

      // DTP charts
      if (_dtpData && _dtpData.years) {
        const dtpYears = _dtpData.years;
        const dtpTotals = _dtpData.totals || {};
        const dtpAvg = _dtpData.averages || {};
        const dtpCustomers = _dtpData.customers || [];

        // DTP Trend line
        const dtpTrendEl = document.getElementById('chartDtpTrend');
        if (dtpTrendEl) {
          const dtpVals = dtpYears.map(y => dtpTotals[String(y)] || dtpAvg[String(y)] || 0);
          Plotly.newPlot(dtpTrendEl, [{
            x: dtpYears.map(String),
            y: dtpVals,
            type: 'scatter',
            mode: 'lines+markers+text',
            line: { color: '#D97706', width: 3 },
            marker: { color: '#fff', size: 9, line: { color: '#D97706', width: 2.5 } },
            text: dtpVals.map(v => v.toFixed(1) + 'd'),
            textposition: 'top center',
            cliponaxis: false,
            textfont: { size: 11, color: '#D97706', family: 'DM Sans, system-ui' },
            hovertemplate: '<b>%{x}</b><br>Avg Days to Pay: %{y:.1f}<extra></extra>',
          }], {
            margin: { t: 20, b: 40, l: 50, r: 20 },
            yaxis: { showticklabels: false, showgrid: false, zeroline: false },
            xaxis: { tickfont: { size: 12 } },
            paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
          }, { responsive: true, displayModeBar: false });
        }

        // DTP Slowest payers horizontal bar
        const dtpSlowestEl = document.getElementById('chartDtpSlowest');
        if (dtpSlowestEl) {
          const dtpLatestStr = String(dtpYears[dtpYears.length - 1]);
          const slowest = dtpCustomers
            .filter(c => c[dtpLatestStr] > 0)
            .sort((a, b) => b[dtpLatestStr] - a[dtpLatestStr])
            .slice(0, 10).reverse();
          if (slowest.length) {
            Plotly.newPlot(dtpSlowestEl, [{
              x: slowest.map(c => c[dtpLatestStr]),
              y: slowest.map(c => c.customer.length > 30 ? c.customer.substring(0, 28) + '...' : c.customer),
              type: 'bar',
              orientation: 'h',
              marker: { color: slowest.map(c => c[dtpLatestStr] > 60 ? '#DC2626' : c[dtpLatestStr] > 45 ? '#D97706' : '#16A34A') },
              text: slowest.map(c => c[dtpLatestStr].toFixed(1) + ' days'),
              textposition: 'outside',
              cliponaxis: false,
              textfont: { size: 10, color: '#1B3A5C' },
              hovertemplate: '<b>%{y}</b><br>Days to Pay: %{x:.1f}<extra></extra>',
            }], {
              margin: { t: 10, r: 80, b: 30, l: 200 },
              xaxis: { showticklabels: false, showgrid: false, zeroline: false },
              yaxis: { autorange: 'reversed', tickfont: { size: 10 } },
              bargap: 0.25,
              paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
            }, { responsive: true, displayModeBar: false });
          }
        }
      }
    }
  }

  // ── QHE Mex AR view (from Balance Sheet PDFs) ────────────────────────────
  let _mxArCurrency = 'MXN';
  let _mxArRates = {};

  async function _loadMxArRates() {
    try { _mxArRates = await API.getMxnExchangeRates() || {}; } catch(_) { _mxArRates = {}; }
  }

  function switchMxArCurrency(mode) {
    _mxArCurrency = mode;
    const area = document.getElementById('arContentArea');
    if (area && _qheMexArData) _renderQheMexAr(area);
  }

  async function saveMxArRate(year, value) {
    const rate = parseFloat(value);
    if (isNaN(rate) || rate <= 0) delete _mxArRates[String(year)];
    else _mxArRates[String(year)] = rate;
    await API.saveMxnExchangeRates(_mxArRates);
    if (_mxArCurrency === 'USD') {
      const area = document.getElementById('arContentArea');
      if (area && _qheMexArData) _renderQheMexAr(area);
    }
  }

  function _renderQheMexAr(area) {
    if (!_qheMexArData) {
      _renderEntity(area, 'QHEMEX', '🇲🇽 QHE Mex AR');
      return;
    }

    const { years, by_year } = _qheMexArData;
    const latest = years[years.length - 1];
    const prior = years.length >= 2 ? years[years.length - 2] : null;
    const latestD = by_year[String(latest)] || {};
    const priorD = prior ? (by_year[String(prior)] || {}) : null;
    const isUSD = _mxArCurrency === 'USD';
    const cLabel = isUSD ? 'USD' : 'MXN';

    function cv(val, yr) {
      if (!isUSD || !val) return val;
      const rate = _mxArRates[String(yr)];
      if (!rate || rate <= 0) return null;
      return val / rate;
    }
    function fmtC(val, yr) {
      if (isUSD) { const c = cv(val, yr); return c == null ? '<span style="color:#DC2626" title="Set exchange rate">N/A</span>' : fmt(c); }
      return fmt(val);
    }
    const allRatesSet = !isUSD || years.every(y => _mxArRates[String(y)] > 0);

    let html = '';

    // Currency toggle
    const mxnAct = !isUSD ? 'background:#16A34A;color:#fff;border-color:#16A34A' : 'background:#fff;color:#374151;border-color:#E5E7EB';
    const usdAct = isUSD ? 'background:#2563EB;color:#fff;border-color:#2563EB' : 'background:#fff;color:#374151;border-color:#E5E7EB';
    html += `<div style="display:flex;align-items:center;gap:16px;margin-bottom:16px;flex-wrap:wrap">
      <div style="display:flex;align-items:center;gap:0">
        <button onclick="window.ArAnalysisPage.switchMxArCurrency('MXN')" style="padding:8px 16px;border:2px solid;border-radius:8px 0 0 8px;font-size:12px;font-weight:700;cursor:pointer;transition:all 0.15s;${mxnAct}">🇲🇽 MXN Pesos</button>
        <button onclick="window.ArAnalysisPage.switchMxArCurrency('USD')" style="padding:8px 16px;border:2px solid;border-radius:0 8px 8px 0;font-size:12px;font-weight:700;cursor:pointer;transition:all 0.15s;margin-left:-2px;${usdAct}">🇺🇸 USD Dollars</button>
      </div>
      <div style="font-size:11px;color:#6B7280">Source: BALANCE 2020-2025 PDFs</div>
    </div>`;

    // Exchange rate panel
    html += `<div style="background:${isUSD?'#EFF6FF':'#F9FAFB'};border:${isUSD?'2px solid #2563EB':'1px solid #E5E7EB'};border-radius:10px;padding:14px 18px;margin-bottom:16px;transition:all 0.2s">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
        <span style="font-size:13px;font-weight:700;color:${isUSD?'#1D4ED8':'#374151'}">MXN/USD Exchange Rates</span>
        <span style="font-size:10px;color:#6B7280;background:#F3F4F6;padding:2px 8px;border-radius:4px">Pesos per Dollar</span>
        ${isUSD && !allRatesSet ? '<span style="font-size:10px;color:#DC2626;font-weight:600">Set all rates to view USD values</span>' : ''}
      </div>
      <div style="display:flex;gap:12px;flex-wrap:wrap">`;
    years.forEach(yr => {
      const rate = _mxArRates[String(yr)] || '';
      const hasRate = rate > 0;
      const bc = isUSD && !hasRate ? '#DC2626' : (hasRate ? '#16A34A' : '#E5E7EB');
      html += `<div style="display:flex;flex-direction:column;gap:2px">
        <label style="font-size:10px;font-weight:700;color:#6B7280;text-transform:uppercase;letter-spacing:0.5px">FY${yr}</label>
        <input type="number" step="0.01" min="0" placeholder="e.g. 17.05" value="${rate}"
          onchange="window.ArAnalysisPage.saveMxArRate(${yr}, this.value)"
          style="width:100px;padding:6px 8px;border:2px solid ${bc};border-radius:6px;font-size:12px;font-weight:600;text-align:center;${hasRate?'background:#F0FDF4':''}">
      </div>`;
    });
    html += `</div></div>`;

    // KPI cards
    html += `<div class="kpi-row">
      <div class="kpi-card blue">
        <div class="kpi-label">Clientes / AR (${latest})</div>
        <div class="kpi-value">${fmtC(latestD.clientes || 0, latest)}</div>
        ${priorD ? _delta(latestD.clientes, priorD.clientes) : ''}
      </div>
      <div class="kpi-card green">
        <div class="kpi-label">Bancos / Cash (${latest})</div>
        <div class="kpi-value">${fmtC(latestD.bancos || 0, latest)}</div>
        ${priorD ? _delta(latestD.bancos, priorD.bancos) : ''}
      </div>
      <div class="kpi-card yellow">
        <div class="kpi-label">Proveedores / AP (${latest})</div>
        <div class="kpi-value">${fmtC(latestD.proveedores || 0, latest)}</div>
        ${priorD ? _delta(latestD.proveedores, priorD.proveedores) : ''}
      </div>
      <div class="kpi-card navy">
        <div class="kpi-label">Total Assets (${latest})</div>
        <div class="kpi-value">${fmtC(latestD.total_activo || 0, latest)}</div>
        ${priorD ? _delta(latestD.total_activo, priorD.total_activo) : ''}
      </div>
    </div>`;

    // Charts
    html += `<div class="chart-row two-col">
      <div class="chart-card">
        <div class="chart-title">Clientes (AR) Balance — Year-End Trend (${cLabel})</div>
        <div class="chart-container" id="chartMxArTrend" style="height:280px"></div>
      </div>
      <div class="chart-card">
        <div class="chart-title">Balance Sheet Summary (${cLabel})</div>
        <div class="chart-container" id="chartMxBalanceSummary" style="height:280px"></div>
      </div>
    </div>`;

    // Table
    html += `<div class="table-card" style="margin-bottom:20px">
      <div class="table-header"><div class="table-header-title">🇲🇽 QHE Mexico — Balance Sheet Summary (${cLabel})</div></div>
      <div class="table-wrap"><table><thead><tr>
        <th style="text-align:left;min-width:220px">Line Item</th>
        ${years.map(y => `<th style="text-align:right;min-width:110px">Dec 31, ${y}</th>`).join('')}
      </tr></thead><tbody>`;

    const lineItems = [
      { key: 'bancos', label: 'Bancos (Cash)', bold: false },
      { key: 'clientes', label: 'Clientes (AR)', bold: true },
      { key: 'deudores_diversos', label: 'Deudores Diversos', bold: false },
      { key: 'total_ar', label: 'Total Receivables', bold: true },
      { key: 'total_activo', label: 'Total Assets', bold: true },
      { key: 'proveedores', label: 'Proveedores (AP)', bold: false },
      { key: 'acreedores_diversos', label: 'Acreedores Diversos', bold: false },
      { key: 'total_pasivo', label: 'Total Liabilities', bold: true },
    ];

    lineItems.forEach(li => {
      const style = li.bold ? 'font-weight:700;border-top:2px solid #E5E7EB' : '';
      html += `<tr style="${style}"><td style="padding:8px 12px;font-weight:600">${li.label}</td>
        ${years.map(y => `<td style="text-align:right;padding:8px 12px">${fmtC((by_year[String(y)]||{})[li.key]||0, y)}</td>`).join('')}</tr>`;
    });

    html += `</tbody></table></div></div>`;
    area.innerHTML = html;

    // Charts
    if (typeof Plotly !== 'undefined') {
      const trendEl = document.getElementById('chartMxArTrend');
      if (trendEl) {
        const vals = years.map(y => { const v = (by_year[String(y)]||{}).clientes||0; return isUSD ? (cv(v,y)||0) : v; });
        Plotly.newPlot(trendEl, [{ x: years.map(String), y: vals, type: 'bar',
          marker: { color: '#16A34A' }, text: vals.map(v => fmt(v)), textposition: 'outside', cliponaxis: false, textfont: { size: 11, color: '#1B3A5C' },
        }], { margin:{t:20,b:40,l:60,r:20}, yaxis:{showticklabels:false,showgrid:false,zeroline:false}, paper_bgcolor:'transparent',plot_bgcolor:'transparent' }, {responsive:true,displayModeBar:false});
      }
      const sumEl = document.getElementById('chartMxBalanceSummary');
      if (sumEl) {
        const arV = years.map(y => { const v=(by_year[String(y)]||{}).clientes||0; return isUSD?(cv(v,y)||0):v; });
        const caV = years.map(y => { const v=(by_year[String(y)]||{}).bancos||0; return isUSD?(cv(v,y)||0):v; });
        const apV = years.map(y => { const v=(by_year[String(y)]||{}).proveedores||0; return isUSD?(cv(v,y)||0):v; });
        Plotly.newPlot(sumEl, [
          { x:years.map(String), y:caV, name:'Cash', type:'bar', marker:{color:'#2563EB'} },
          { x:years.map(String), y:arV, name:'AR', type:'bar', marker:{color:'#16A34A'} },
          { x:years.map(String), y:apV, name:'AP', type:'bar', marker:{color:'#DC2626'} },
        ], { barmode:'group', margin:{t:20,b:40,l:60,r:10}, yaxis:{showticklabels:false,showgrid:false,zeroline:false}, legend:{orientation:'h',y:-0.15,font:{size:10}}, paper_bgcolor:'transparent',plot_bgcolor:'transparent' }, {responsive:true,displayModeBar:false});
      }
    }
  }

  // ── Landstar AR view ──────────────────────────────────────────────────────

  function _renderLandstar(area) {
    if (!_lossesData && !_arData) {
      _emptyState(area, '🚛', 'No Landstar data available',
        'Landstar Losses file.xlsx not found and no QB transaction data loaded.');
      return;
    }

    let html = '';

    // Show entity AR data if available
    if (_arData) {
      const years  = _arData.years || [];
      const byYear = _arData.by_year || {};
      const rows   = (_arData.concentration_table || []).filter(r => r.entity === 'Landstar');
      const hasArData = rows.length > 0 || years.some(y => (byYear[String(y)]?.by_entity?.Landstar || 0) > 0);

      if (hasArData) {
        // Render Landstar entity AR (reuse entity renderer logic inline)
        const latest = years[years.length - 1];
        const kpiYears = years.slice(-4);
        html += `<div class="kpi-row">
          ${kpiYears.map(yr => {
            const amt = byYear[String(yr)]?.by_entity?.Landstar || 0;
            return `<div class="kpi-card blue">
              <div class="kpi-label">Landstar AR ${yr}</div>
              <div class="kpi-value">${fmt(amt)}</div>
            </div>`;
          }).join('')}
        </div>`;

        if (rows.length > 0) {
          html += `<div class="table-card" style="margin-bottom:20px">
            <div class="table-header"><div class="table-header-title">🚛 Landstar AR by Customer Group</div></div>
            <div class="table-wrap"><table><thead><tr>
              <th style="text-align:left">Customer Group</th>
              ${years.map(y => `<th style="text-align:right">${y}</th>`).join('')}
            </tr></thead><tbody>
              ${rows.map(r => `<tr>
                <td style="font-weight:600">${_esc(r.customer)}</td>
                ${years.map(y => `<td style="text-align:right">${fmt(r[String(y)] || 0)}</td>`).join('')}
              </tr>`).join('')}
            </tbody></table></div></div>`;
        }
      }
    }

    // ── QHE Logistics Commission Losses ──────────────────────────────────
    if (_lossesData) {
      const qheRecords = (_lossesData.records || []).filter(r => r.company === 'QHE Logistics');
      if (qheRecords.length > 0) {
        const qheTotal = qheRecords.reduce((s, r) => s + r.amount, 0);
        const qheByYear = {};
        qheRecords.forEach(r => { if (r.year) qheByYear[r.year] = (qheByYear[r.year] || 0) + r.amount; });

        html += `<div style="font-size:18px;font-weight:800;color:#1E293B;margin-top:20px;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #D97706">QHE Logistics — Commission Losses</div>`;
        html += `<div style="display:inline-block;padding:4px 12px;border-radius:6px;background:#FEF3C7;color:#D97706;font-size:10px;font-weight:600;margin-bottom:14px">Source: Landstar Losses file.xlsx · QHE Logistics records only · ${qheRecords.length} incidents · Total: ${fmt(qheTotal)}</div>`;

        // KPI cards
        html += `<div class="kpi-row">
          <div class="kpi-card" style="border-top:3px solid #D97706">
            <div class="kpi-label">Total Commission Losses</div>
            <div class="kpi-value" style="color:#D97706">${fmt(qheTotal)}</div>
            <div class="kpi-sub">${qheRecords.length} incidents</div>
          </div>
          <div class="kpi-card" style="border-top:3px solid #DC2626">
            <div class="kpi-label">Largest Loss</div>
            <div class="kpi-value">${fmt(Math.max(...qheRecords.map(r => r.amount)))}</div>
            <div class="kpi-sub">${qheRecords.sort((a, b) => b.amount - a.amount)[0]?.customer || ''}</div>
          </div>
          <div class="kpi-card" style="border-top:3px solid #2E75B6">
            <div class="kpi-label">Most Common Reason</div>
            <div class="kpi-value" style="font-size:16px">${(() => {
              const reasons = {};
              qheRecords.forEach(r => { reasons[r.reason || r.description] = (reasons[r.reason || r.description] || 0) + 1; });
              return _esc(Object.entries(reasons).sort((a, b) => b[1] - a[1])[0]?.[0] || '—');
            })()}</div>
          </div>
          <div class="kpi-card" style="border-top:3px solid #16A34A">
            <div class="kpi-label">Year Range</div>
            <div class="kpi-value" style="font-size:18px">${Math.min(...qheRecords.filter(r => r.year).map(r => r.year))} – ${Math.max(...qheRecords.filter(r => r.year).map(r => r.year))}</div>
          </div>
        </div>`;

        // Chart: losses by year
        html += `<div class="chart-row two-col">
          <div class="chart-card">
            <div class="chart-title">QHE Commission Losses by Year</div>
            <div class="chart-container" id="chartLossesYear" style="height:260px"></div>
          </div>
          <div class="chart-card">
            <div class="chart-title">Losses by Reason</div>
            <div class="chart-container" id="chartLossesCompany" style="height:260px"></div>
          </div>
        </div>`;

        // Detail table — QHE Logistics only
        html += `<div class="table-card" style="margin-bottom:20px">
          <div class="table-header"><div class="table-header-title">QHE Logistics — Commission Loss Detail</div></div>
          <div class="table-wrap" style="overflow-x:auto"><table><thead><tr>
            <th style="text-align:left;min-width:100px">Date</th>
            <th style="text-align:left;min-width:200px">Customer</th>
            <th style="text-align:left;min-width:120px">Description</th>
            <th style="text-align:left;min-width:150px">Category</th>
            <th style="text-align:right;min-width:110px">Amount</th>
            <th style="text-align:left;min-width:100px">Reason</th>
          </tr></thead><tbody>`;

        qheRecords.forEach(r => {
          html += `<tr>
            <td style="font-size:12px">${r.date || '—'}</td>
            <td style="font-weight:600;font-size:12px">${_esc(r.customer)}</td>
            <td style="font-size:12px;color:#6B7280">${_esc(r.description)}</td>
            <td style="font-size:11px">${_esc(r.category)}</td>
            <td style="text-align:right;font-weight:600;color:#D97706">${fmt(r.amount)}</td>
            <td style="font-size:11px;color:#6B7280">${_esc(r.reason)}</td>
          </tr>`;
        });

        html += `<tr style="font-weight:700;border-top:2px solid #374151;background:#FEF3C7">
          <td colspan="4">TOTAL</td>
          <td style="text-align:right;color:#D97706">${fmt(qheTotal)}</td>
          <td></td>
        </tr>`;

        html += `</tbody></table></div></div>`;
      }
    }

    if (!html) {
      _emptyState(area, '🚛', 'No Landstar AR or losses data',
        'No data found for Landstar entity.');
      return;
    }

    area.innerHTML = html;

    // Render QHE losses charts
    if (_lossesData && typeof Plotly !== 'undefined') {
      const qheRecs = (_lossesData.records || []).filter(r => r.company === 'QHE Logistics');
      const qheByYear = {};
      qheRecs.forEach(r => { if (r.year) qheByYear[r.year] = (qheByYear[r.year] || 0) + r.amount; });
      const qheByReason = {};
      qheRecs.forEach(r => { const k = r.reason || r.description || 'Other'; qheByReason[k] = (qheByReason[k] || 0) + r.amount; });

      const yearEl = document.getElementById('chartLossesYear');
      if (yearEl) {
        const yrs = Object.keys(qheByYear).sort();
        const vals = yrs.map(y => qheByYear[y] || 0);
        Plotly.newPlot(yearEl, [{
          x: yrs, y: vals, type: 'bar',
          marker: { color: '#D97706', line: { color: '#fff', width: 0.5 } },
          text: vals.map(v => fmt(v)), textposition: 'outside', cliponaxis: false,
          textfont: { size: 11, color: '#1B3A5C', family: 'DM Sans, system-ui' },
          hovertemplate: '<b>%{x}</b><br>Loss: %{y:$,.0f}<extra></extra>',
        }], {
          margin: { t: 20, b: 40, l: 60, r: 20 },
          yaxis: { showticklabels: false, showgrid: false, zeroline: false },
          paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
        }, { responsive: true, displayModeBar: false });
      }

      const compEl = document.getElementById('chartLossesCompany');
      if (compEl) {
        const reasons = Object.keys(qheByReason);
        const vals = reasons.map(r => qheByReason[r] || 0);
        Plotly.newPlot(compEl, [{
          labels: reasons, values: vals, type: 'pie',
          marker: { colors: ['#D97706', '#DC2626', '#2E75B6', '#16A34A'] },
          hole: 0.45, textinfo: 'label+percent', textposition: 'outside', cliponaxis: false,
          hovertemplate: '<b>%{label}</b><br>%{value:$,.0f} (%{percent})<extra></extra>',
        }], {
          margin: { t: 10, b: 10, l: 10, r: 10 },
          showlegend: false,
          paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
        }, { responsive: true, displayModeBar: false });
      }
    }
  }

  return { load, switchTab, switchMxArCurrency, saveMxArRate };
})();

window.ArAnalysisPage = ArAnalysisPage;
