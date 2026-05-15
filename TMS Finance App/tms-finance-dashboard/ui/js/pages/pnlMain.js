/**
 * pnlMain.js — P&L Summary tabbed page
 * Tabs: Consolidated P&L | TMS P&L | Landstar P&L | QHE Mex P&L
 */
const PnlMainPage = (() => {
  let _activeTab = 'consolidated';
  const fmt = Charts.fmt;

  const TABS = [
    { id: 'consolidated', label: 'Consolidated P&L', icon: '📊' },
    { id: 'tms',          label: 'TMS P&L',          icon: '💰' },
    { id: 'landstar',     label: 'Landstar P&L',     icon: '🚛' },
    { id: 'qhemex',       label: 'QHE Mex P&L',      icon: '🇲🇽' },
  ];

  async function load() {
    MonthFilter.render('mfPnlMain', () => { _loadActiveTab(); });
    _renderTabs();
    await _loadActiveTab();
  }

  function switchTab(tabId) {
    _activeTab = tabId;
    _renderTabs();
    _loadActiveTab();
  }

  function _renderTabs() {
    const container = document.getElementById('pnlMainContent');
    if (!container) return;

    let tabBar = document.getElementById('pnlMainTabBar');
    if (!tabBar) {
      tabBar = document.createElement('div');
      tabBar.id = 'pnlMainTabBar';
      tabBar.className = 'strat-year-tabs';
      tabBar.style.marginBottom = '18px';
      container.prepend(tabBar);
    }

    tabBar.innerHTML = TABS.map(t =>
      `<button class="strat-year-tab${t.id === _activeTab ? ' active' : ''}"
        onclick="window.PnlMainPage.switchTab('${t.id}')">
        <span class="strat-year-num">${t.icon}</span>
        <span class="strat-year-label">${t.label}</span>
      </button>`
    ).join('');

    let contentArea = document.getElementById('pnlMainArea');
    if (!contentArea) {
      contentArea = document.createElement('div');
      contentArea.id = 'pnlMainArea';
      container.appendChild(contentArea);
    }
  }

  // ─── Professional gradient area chart helper ────────────────────────
  function _renderFinancialTrend(elementId, years, seriesData) {
    const el = document.getElementById(elementId);
    if (!el || typeof Plotly === 'undefined') return;

    const colorMap = {
      'Revenue':      { line: '#2563EB', fill: 'rgba(37,99,235,0.12)' },
      'Gross Profit': { line: '#16A34A', fill: 'rgba(22,163,74,0.10)' },
      'EBITDA':       { line: '#D97706', fill: 'rgba(217,119,6,0.10)' },
      'Net Income':   { line: '#7C3AED', fill: 'rgba(124,58,237,0.10)' },
    };

    const traces = seriesData.map((s, i) => {
      const cm = colorMap[s.name] || { line: '#6B7280', fill: 'rgba(107,114,128,0.08)' };
      return {
        x: years,
        y: s.values,
        name: s.name,
        type: 'scatter',
        mode: 'lines+markers+text',
        fill: i === 0 ? 'tozeroy' : 'tonexty',
        fillcolor: cm.fill,
        line: { color: cm.line, width: 3, shape: 'spline', smoothing: 0.8 },
        marker: { color: '#fff', size: 8, line: { color: cm.line, width: 2.5 } },
        text: s.values.map(v => {
          if (Math.abs(v) >= 1e6) return '$' + (v / 1e6).toFixed(1) + 'M';
          if (Math.abs(v) >= 1e3) return '$' + (v / 1e3).toFixed(0) + 'K';
          return '$' + v.toFixed(0);
        }),
        textposition: 'top center',
        cliponaxis: false,
        textfont: { size: 10, color: cm.line, family: 'DM Sans, system-ui, sans-serif' },
        hovertemplate: `<b>${s.name}</b><br>%{x}: $%{y:,.0f}<extra></extra>`,
      };
    });

    Plotly.newPlot(el, traces, {
      font: { family: 'DM Sans, system-ui, sans-serif', color: '#374151' },
      paper_bgcolor: 'transparent',
      plot_bgcolor: 'transparent',
      margin: { t: 40, b: 40, l: 70, r: 20 },
      legend: {
        orientation: 'h', y: -0.18, x: 0.5, xanchor: 'center',
        font: { size: 11, color: '#374151' },
        bgcolor: 'transparent',
      },
      xaxis: {
        showgrid: false,
        tickfont: { size: 12, color: '#6B7280' },
        linecolor: '#E5E7EB',
        linewidth: 1,
      },
      yaxis: {
        tickprefix: '$',
        separatethousands: true,
        tickfont: { size: 11, color: '#6B7280' },
        gridcolor: '#F3F4F6',
        gridwidth: 1,
        zeroline: true,
        zerolinecolor: '#E5E7EB',
        zerolinewidth: 1,
      },
    }, { responsive: true, displayModeBar: false });
  }

  async function _loadActiveTab() {
    const area = document.getElementById('pnlMainArea');
    if (!area) return;

    if (_activeTab === 'consolidated') {
      await _loadConsolidated(area);
    } else if (_activeTab === 'tms') {
      area.innerHTML = `
        <div class="empty-state" id="pnlEmpty">
          <div class="empty-state-icon">💰</div>
          <div class="empty-state-title">No data loaded</div>
          <div class="empty-state-desc">Upload your QuickBooks CSV files to view the P&amp;L summary.</div>
          <button class="empty-state-btn" onclick="window.App.openFileDialog()">Upload CSV Files</button>
        </div>
        <div id="pnlDashboard" style="display:none">
          <div class="chart-card" style="margin-bottom:24px">
            <div class="chart-title">Financial Trend</div>
            <div class="chart-container" id="chartPnlTrend" style="height:320px"></div>
          </div>
          <div class="table-card">
            <div class="table-header"><div class="table-header-title">Profit &amp; Loss Statement</div></div>
            <div class="table-wrap"><table id="pnlTable"><thead id="pnlTableHead"></thead><tbody id="pnlTableBody"></tbody></table></div>
          </div>
        </div>`;
      await PnlPage.load();
    } else if (_activeTab === 'landstar') {
      await _loadLandstarPnl(area);
    } else if (_activeTab === 'qhemex') {
      await _loadQheMexPnl(area);
    }
  }

  // ─── Consolidated P&L ─────────────────────────────────────────────────
  async function _loadConsolidated(area) {
    area.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading consolidated P&amp;L...</div>';
    window.App.showSpinner();

    let tmsData = null;
    let landstarData = null;
    let mxData = null;
    let mxRates = {};

    try {
      const [tmsResult, landstarResult, mxResult, ratesResult] = await Promise.all([
        API.getPnl(null, MonthFilter.getSelected('mfPnlMain')).catch(() => null),
        API.getLandstarPnl().catch(() => null),
        API.getQheMexPnl().catch(() => null),
        API.getMxnExchangeRates().catch(() => ({})),
      ]);
      if (tmsResult && !tmsResult.error) tmsData = tmsResult;
      if (landstarResult && !landstarResult.error) landstarData = landstarResult;
      if (mxResult && !mxResult.error) mxData = mxResult;
      mxRates = ratesResult || {};
    } catch (_) { /* ignore */ }
    finally { window.App.hideSpinner(); }

    if (!tmsData && !landstarData && !mxData) {
      area.innerHTML = `<div class="empty-state">
        <div class="empty-state-icon">📊</div>
        <div class="empty-state-title">No data available</div>
        <div class="empty-state-desc">Upload QuickBooks files (TMS P&amp;L tab) or load Landstar / QHE Mex P&amp;L data first.</div>
      </div>`;
      return;
    }

    // Collect all years from all sources
    const yearSet = new Set();
    if (tmsData) tmsData.years.forEach(y => yearSet.add(y));
    if (landstarData) landstarData.years.forEach(y => yearSet.add(y));
    if (mxData) mxData.years.forEach(y => yearSet.add(y));
    const years = [...yearSet].sort();

    // Index rows by key for quick lookup
    const tmsByKey = {};
    if (tmsData) (tmsData.rows || []).forEach(r => { tmsByKey[r.key] = r; });
    const lsByKey = {};
    if (landstarData) (landstarData.rows || []).forEach(r => { lsByKey[r.key] = r; });
    // QHE Mex: convert MXN→USD using rates, indexed by key
    const mxByKey = {};
    if (mxData) (mxData.rows || []).forEach(r => { mxByKey[r.key] = r; });

    // Helper to get MXN value converted to USD for a given key/year
    function mxVal(key, yr) {
      const raw = (mxByKey[key] && mxByKey[key][String(yr)]) || 0;
      if (!raw) return 0;
      if (key.endsWith('_pct')) return 0; // percentages are recalculated
      const rate = mxRates[String(yr)];
      if (!rate || rate <= 0) return 0; // no rate = exclude
      return raw / rate;
    }

    // Track missing MXN rates for warning
    const mxMissingRates = mxData ? mxData.years.filter(yr => !mxRates[String(yr)] || mxRates[String(yr)] <= 0) : [];

    // Helper: get value for a key/year from a source
    function val(src, key, yr) { return (src[key] && src[key][String(yr)]) || 0; }

    // Build consolidated P&L hierarchy (same structure as individual P&Ls)
    const hierarchy = [
      { key: 'revenue_tms',          label: '  TMS Sales',                bold: false, src: 'tms' },
      { key: 'revenue_ls',           label: '  Landstar Sales',           bold: false, src: 'ls' },
      { key: 'revenue_mx',           label: '  QHE Mex Sales (USD)',      bold: false, src: 'mx' },
      { key: 'revenue',              label: 'Revenue',                    bold: true },
      { key: 'total_cogs',           label: 'Cost of Goods Sold',         bold: true },
      { key: 'total_cogs_tms',  label: '  TMS COGS',            bold: false, src: 'tms' },
      { key: 'total_cogs_ls',  label: '  Landstar COGS',        bold: false, src: 'ls' },
      { key: 'total_cogs_mx',  label: '  QHE Mex COGS (USD)',   bold: false, src: 'mx' },
      { key: 'gross_profit',         label: 'Gross Profit',               bold: true },
      { key: 'gross_margin_pct',     label: '  Gross Margin %',           bold: false, isPct: true },
      { key: 'opex',                 label: 'Total Operating Expenses',   bold: true },
      { key: 'depreciation',         label: '  Depreciation',             bold: false },
      { key: 'net_ordinary_income',  label: 'Operating Income',           bold: true },
      { key: 'ebitda',               label: 'EBITDA',                     bold: true },
      { key: 'ebitda_margin_pct',    label: '  EBITDA Margin %',          bold: false, isPct: true },
      { key: 'other_income',         label: 'Other Income',               bold: false },
      { key: 'prof_fees_lp',         label: '  Professional Fees LP',     bold: false, src: 'tms' },
      { key: 'insurance_claims',     label: '  Future Insurance Claims',  bold: false, src: 'tms' },
      { key: 'other_expenses',       label: 'Other Expenses',             bold: false },
      { key: 'net_income_adj',       label: 'Net Income',                 bold: true, custom: 'net_income_adj' },
      { key: 'net_income_adj_margin_pct', label: '  Net Income Margin %', bold: false, isPct: true, custom: 'net_income_adj_pct' },
    ];

    // Build combined rows — add TMS + Landstar for each key/year
    // Percentages are recalculated from combined values
    const combinedRows = [];
    years.forEach(yr => {
      const tmsRev = val(tmsByKey, 'revenue', yr);
      const lsRev = val(lsByKey, 'revenue', yr);
      const mxRev = mxVal('revenue', yr);
      const combinedRev = tmsRev + lsRev + mxRev;

      const tmsGross = val(tmsByKey, 'gross_profit', yr);
      const lsGross = val(lsByKey, 'gross_profit', yr);
      const mxGross = mxVal('gross_profit', yr);
      const combinedGross = tmsGross + lsGross + mxGross;

      const tmsEbitda = val(tmsByKey, 'ebitda', yr);
      const lsEbitda = val(lsByKey, 'ebitda', yr);
      const mxEbitda = mxVal('ebitda', yr);
      const combinedEbitda = tmsEbitda + lsEbitda + mxEbitda;

      const tmsNet = val(tmsByKey, 'net_income', yr);
      const lsNet = val(lsByKey, 'net_income', yr);
      const mxNet = mxVal('net_income', yr);
      const profFeesLp = val(tmsByKey, 'prof_fees_lp', yr);
      const insuranceClaims = val(tmsByKey, 'insurance_claims', yr);
      const combinedNet = tmsNet + lsNet + mxNet + profFeesLp + insuranceClaims;

      combinedRows.push({
        yr, combinedRev, combinedGross, combinedEbitda, combinedNet,
        tmsRev, lsRev,
      });
    });

    // Build pnl row data: for each hierarchy item, sum TMS + Landstar per year
    const pnlRows = hierarchy.map(h => {
      const row = { key: h.key, label: h.label, is_bold: h.bold, isPct: h.isPct || false };
      years.forEach(yr => {
        if (h.custom === 'net_income_adj') {
          const ni = val(tmsByKey, 'net_income', yr) + val(lsByKey, 'net_income', yr) + mxVal('net_income', yr);
          const pf = val(tmsByKey, 'prof_fees_lp', yr);
          const ic = val(tmsByKey, 'insurance_claims', yr);
          row[String(yr)] = ni + pf + ic;
        } else if (h.custom === 'net_income_adj_pct') {
          const cRev = val(tmsByKey, 'revenue', yr) + val(lsByKey, 'revenue', yr) + mxVal('revenue', yr);
          const ni = val(tmsByKey, 'net_income', yr) + val(lsByKey, 'net_income', yr) + mxVal('net_income', yr);
          const pf = val(tmsByKey, 'prof_fees_lp', yr);
          const ic = val(tmsByKey, 'insurance_claims', yr);
          const adj = ni + pf + ic;
          row[String(yr)] = cRev ? (adj / cRev * 100) : 0;
        } else if (h.src === 'tms') {
          const baseKey = h.key.replace('_tms', '').replace('_ls', '').replace('_mx', '');
          row[String(yr)] = val(tmsByKey, baseKey, yr);
        } else if (h.src === 'ls') {
          const baseKey = h.key.replace('_tms', '').replace('_ls', '').replace('_mx', '');
          row[String(yr)] = val(lsByKey, baseKey, yr);
        } else if (h.src === 'mx') {
          const baseKey = h.key.replace('_tms', '').replace('_ls', '').replace('_mx', '');
          row[String(yr)] = mxVal(baseKey, yr);
        } else if (h.isPct) {
          const cRev = val(tmsByKey, 'revenue', yr) + val(lsByKey, 'revenue', yr) + mxVal('revenue', yr);
          if (h.key === 'gross_margin_pct') {
            const gp = val(tmsByKey, 'gross_profit', yr) + val(lsByKey, 'gross_profit', yr) + mxVal('gross_profit', yr);
            row[String(yr)] = cRev ? (gp / cRev * 100) : 0;
          } else if (h.key === 'ebitda_margin_pct') {
            const eb = val(tmsByKey, 'ebitda', yr) + val(lsByKey, 'ebitda', yr) + mxVal('ebitda', yr);
            row[String(yr)] = cRev ? (eb / cRev * 100) : 0;
          }
        } else {
          row[String(yr)] = val(tmsByKey, h.key, yr) + val(lsByKey, h.key, yr) + mxVal(h.key, yr);
        }
      });
      return row;
    });

    const latest = combinedRows[combinedRows.length - 1] || {};
    const prior = combinedRows.length >= 2 ? combinedRows[combinedRows.length - 2] : null;

    function delta(cur, pri) {
      if (!pri || pri === 0) return '';
      const chg = cur - pri;
      const pct = (chg / Math.abs(pri) * 100).toFixed(1);
      const cls = chg >= 0 ? 'up' : 'down';
      const arrow = chg >= 0 ? '▲' : '▼';
      const sign = chg >= 0 ? '+' : '';
      return `<span class="kpi-delta ${cls}">${arrow} ${sign}${pct}%</span>`;
    }

    let html = '';

    // Warning for missing MXN rates
    if (mxMissingRates.length > 0 && mxData) {
      html += `<div style="background:#FEF3C7;border:1px solid #F59E0B;border-radius:8px;padding:10px 16px;margin-bottom:14px;display:flex;align-items:center;gap:8px">
        <span style="font-size:16px">⚠️</span>
        <div>
          <div style="font-size:12px;font-weight:700;color:#92400E">QHE Mex exchange rates missing for: ${mxMissingRates.join(', ')}</div>
          <div style="font-size:11px;color:#92400E">QHE Mex P&amp;L for those years is excluded from consolidated totals. Set rates in Payroll → QHE Mex tab.</div>
        </div>
      </div>`;
    }

    html += `<div style="display:inline-block;padding:3px 10px;border-radius:5px;background:#EFF6FF;color:#2563EB;font-size:10px;font-weight:600;margin-bottom:12px">All amounts in USD · QHE Mex converted at saved MXN/USD rates</div>`;

    // KPI cards
    html += `<div class="kpi-row">
      <div class="kpi-card blue">
        <div class="kpi-label">Combined Revenue (${latest.yr})</div>
        <div class="kpi-value">${fmt(latest.combinedRev)}</div>
        ${prior ? delta(latest.combinedRev, prior.combinedRev) : ''}
      </div>
      <div class="kpi-card green">
        <div class="kpi-label">Combined Gross Profit</div>
        <div class="kpi-value">${fmt(latest.combinedGross)}</div>
        ${prior ? delta(latest.combinedGross, prior.combinedGross) : ''}
      </div>
      <div class="kpi-card yellow">
        <div class="kpi-label">Combined EBITDA</div>
        <div class="kpi-value">${fmt(latest.combinedEbitda)}</div>
        ${prior ? delta(latest.combinedEbitda, prior.combinedEbitda) : ''}
      </div>
      <div class="kpi-card navy">
        <div class="kpi-label">Combined Net Income</div>
        <div class="kpi-value">${fmt(latest.combinedNet)}</div>
        ${prior ? delta(latest.combinedNet, prior.combinedNet) : ''}
      </div>
    </div>`;

    // Trend chart
    html += `<div class="chart-card" style="margin-top:16px;margin-bottom:24px">
      <div class="chart-title">Consolidated Financial Trend</div>
      <div class="chart-container" id="chartConsPnlTrend" style="height:320px"></div>
    </div>`;

    // Consolidated P&L table (same format as TMS and Landstar)
    html += `<div class="table-card">
      <div class="table-header"><div class="table-header-title">Consolidated Profit &amp; Loss Statement</div></div>
      <div class="table-wrap"><table><thead><tr>
        <th style="text-align:left;min-width:240px">Line Item</th>
        ${years.map(y => `<th style="text-align:right;min-width:110px">${y}</th>`).join('')}
      </tr></thead><tbody>`;

    pnlRows.forEach(row => {
      const rowStyle = row.is_bold ? ' style="font-weight:700;border-top:2px solid #E5E7EB"' : '';
      const labelStyle = row.label.startsWith('  ') ? 'padding-left:20px;color:#6B7280' : 'font-weight:600';
      html += `<tr${rowStyle}>`;
      html += `<td style="${labelStyle}">${row.label.trim()}</td>`;
      years.forEach(yr => {
        const v = row[String(yr)] || 0;
        html += `<td style="text-align:right">${row.isPct ? v.toFixed(1) + '%' : fmt(v)}</td>`;
      });
      html += `</tr>`;
    });

    html += `</tbody></table></div></div>`;

    // Revenue breakdown chart + waterfall
    html += `<div class="chart-row two-col" style="margin-top:16px">
      <div class="chart-card"><div class="chart-title">Revenue by Source</div><div class="chart-container" id="chartPnlMainBar" style="height:280px"></div></div>
      <div class="chart-card"><div class="chart-title">P&amp;L Waterfall — ${latest.yr}</div><div class="chart-container" id="chartPnlMainWaterfall" style="height:280px"></div></div>
    </div>`;

    area.innerHTML = html;

    // Render trend chart
    _renderFinancialTrend('chartConsPnlTrend', years, [
      { name: 'Revenue',      values: combinedRows.map(r => r.combinedRev) },
      { name: 'Gross Profit', values: combinedRows.map(r => r.combinedGross) },
      { name: 'EBITDA',       values: combinedRows.map(r => r.combinedEbitda) },
      { name: 'Net Income',   values: combinedRows.map(r => r.combinedNet) },
    ]);

    // Revenue breakdown stacked bar
    const barEl = document.getElementById('chartPnlMainBar');
    if (barEl && typeof Plotly !== 'undefined') {
      const pnlTmsVals = combinedRows.map(r => r.tmsRev);
      const pnlLsVals = combinedRows.map(r => r.lsRev);
      Plotly.newPlot(barEl, [
        { x: years, y: pnlTmsVals, name: 'TMS', type: 'bar', marker: { color: '#2563EB' }, text: pnlTmsVals.map(v => fmt(v)), textposition: 'inside', textfont: { size: 10, color: '#fff' }, insidetextanchor: 'middle' },
        { x: years, y: pnlLsVals, name: 'Landstar', type: 'bar', marker: { color: '#D97706' }, text: pnlLsVals.map(v => fmt(v)), textposition: 'inside', textfont: { size: 10, color: '#fff' }, insidetextanchor: 'middle' },
      ], {
        barmode: 'stack',
        margin: { t: 10, b: 40, l: 60, r: 10 },
        legend: { orientation: 'h', y: -0.15 },
        yaxis: { showticklabels: false, showgrid: false, zeroline: false },
      }, { responsive: true, displayModeBar: false });
    }

    // Waterfall for latest year
    const wfEl = document.getElementById('chartPnlMainWaterfall');
    if (wfEl && typeof Plotly !== 'undefined') {
      const lRev = pnlRows.find(r => r.key === 'revenue');
      const lCogs = pnlRows.find(r => r.key === 'total_cogs');
      const lOpex = pnlRows.find(r => r.key === 'opex');
      const ly = String(latest.yr);
      Plotly.newPlot(wfEl, [{
        type: 'waterfall',
        x: ['Revenue', 'COGS', 'Gross Profit', 'OPEX', 'Net Income'],
        y: [lRev?.[ly] || 0, -(lCogs?.[ly] || 0), null, -(lOpex?.[ly] || 0), null],
        measure: ['absolute', 'relative', 'total', 'relative', 'total'],
        connector: { line: { color: '#E5E7EB' } },
        increasing: { marker: { color: '#16A34A' } },
        decreasing: { marker: { color: '#DC2626' } },
        totals: { marker: { color: '#2563EB' } },
      }], {
        margin: { t: 10, b: 40, l: 60, r: 10 },
        yaxis: { tickprefix: '$', separatethousands: true },
        showlegend: false,
      }, { responsive: true, displayModeBar: false });
    }
  }

  // ─── Landstar P&L ─────────────────────────────────────────────────────
  async function _loadLandstarPnl(area) {
    area.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading Landstar P&amp;L...</div>';
    window.App.showSpinner();

    let data = null;
    try {
      const result = await API.getLandstarPnl();
      if (result && !result.error) data = result;
    } catch (_) { /* ignore */ }
    finally { window.App.hideSpinner(); }

    if (!data) {
      area.innerHTML = `<div class="empty-state">
        <div class="empty-state-icon">🚛</div>
        <div class="empty-state-title">No Landstar P&amp;L data</div>
        <div class="empty-state-desc">Profit and Loss Landstar.csv was not found in the Landstar folder.</div>
      </div>`;
      return;
    }

    // Render using same layout as TMS P&L (PnlPage)
    const years = data.years;
    const pnlRows = data.rows || [];
    const trend = data.trend || [];

    // Trend chart + P&L table (same HTML structure as TMS tab)
    let html = '';

    // Trend chart
    html += `<div class="chart-card" style="margin-bottom:24px">
      <div class="chart-title">Financial Trend — Landstar</div>
      <div class="chart-container" id="chartLandstarPnlTrend" style="height:320px"></div>
    </div>`;

    // P&L table
    html += `<div class="table-card">
      <div class="table-header"><div class="table-header-title">Landstar Profit &amp; Loss Statement</div></div>
      <div class="table-wrap"><table id="landstarPnlTable"><thead><tr>
        <th style="text-align:left;min-width:240px">Line Item</th>
        ${years.map(y => `<th style="text-align:right;min-width:110px">${y}</th>`).join('')}
      </tr></thead><tbody>`;

    pnlRows.forEach(row => {
      const isPct = row.key && row.key.endsWith('_pct');
      const isBold = row.is_bold;
      const rowStyle = isBold ? ' style="font-weight:700;border-top:2px solid #E5E7EB"' : '';
      const labelStyle = row.label.startsWith('  ') ? 'padding-left:20px;color:#6B7280' : 'font-weight:600';

      html += `<tr${rowStyle}>`;
      html += `<td style="${labelStyle}">${row.label.trim()}</td>`;
      years.forEach(yr => {
        const val = row[String(yr)] || 0;
        if (isPct) {
          html += `<td style="text-align:right">${val.toFixed(1)}%</td>`;
        } else {
          html += `<td style="text-align:right">${fmt(val)}</td>`;
        }
      });
      html += `</tr>`;
    });

    html += `</tbody></table></div></div>`;

    area.innerHTML = html;

    // Render trend chart
    if (trend.length) {
      _renderFinancialTrend('chartLandstarPnlTrend', trend.map(d => d.year), [
        { name: 'Revenue',      values: trend.map(t => t.revenue) },
        { name: 'Gross Profit', values: trend.map(t => t.gross_profit) },
        { name: 'EBITDA',       values: trend.map(t => t.ebitda) },
        { name: 'Net Income',   values: trend.map(t => t.net_income) },
      ]);
    }
  }

  // ─── QHE Mexico P&L ──────────────────────────────────────────────────
  let _mxPnlCurrency = 'MXN';
  let _mxPnlRates = {};
  let _mxPnlData = null;

  async function _loadQheMexPnl(area) {
    area.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading QHE Mexico P&amp;L...</div>';
    window.App.showSpinner();

    try {
      const [result, rates] = await Promise.all([
        API.getQheMexPnl().catch(() => null),
        API.getMxnExchangeRates().catch(() => ({})),
      ]);
      if (result && !result.error) _mxPnlData = result;
      _mxPnlRates = rates || {};
    } catch (_) { /* ignore */ }
    finally { window.App.hideSpinner(); }

    if (!_mxPnlData) {
      area.innerHTML = `<div class="empty-state">
        <div class="empty-state-icon">🇲🇽</div>
        <div class="empty-state-title">No QHE Mexico P&amp;L data</div>
        <div class="empty-state-desc">RESULTADOS PDF files (2020-2025) were not found in Finance/QHE Mexico/.</div>
      </div>`;
      return;
    }
    _renderQheMexPnl(area);
  }

  function _switchMxPnlCurrency(mode) {
    _mxPnlCurrency = mode;
    const area = document.getElementById('pnlMainArea');
    if (area && _mxPnlData) _renderQheMexPnl(area);
  }

  async function _saveMxPnlRate(year, value) {
    const rate = parseFloat(value);
    if (isNaN(rate) || rate <= 0) {
      delete _mxPnlRates[String(year)];
    } else {
      _mxPnlRates[String(year)] = rate;
    }
    await API.saveMxnExchangeRates(_mxPnlRates);
    if (_mxPnlCurrency === 'USD') {
      const area = document.getElementById('pnlMainArea');
      if (area && _mxPnlData) _renderQheMexPnl(area);
    }
  }

  function _renderQheMexPnl(area) {
    const data = _mxPnlData;
    const years = data.years;
    const pnlRows = data.rows || [];
    const trend = data.trend || [];
    const isUSD = _mxPnlCurrency === 'USD';
    const cLabel = isUSD ? 'USD' : 'MXN';

    function convert(val, yr) {
      if (!isUSD || !val) return val;
      const rate = _mxPnlRates[String(yr)];
      if (!rate || rate <= 0) return null;
      return val / rate;
    }

    function fmtC(val, yr) {
      if (isUSD) {
        const c = convert(val, yr);
        if (c == null) return '<span style="color:#DC2626" title="Set exchange rate">N/A</span>';
        return fmt(c);
      }
      return fmt(val);
    }

    const allRatesSet = !isUSD || years.every(y => _mxPnlRates[String(y)] > 0);

    let html = '';

    // Currency toggle
    const mxnActive = !isUSD ? 'background:#16A34A;color:#fff;border-color:#16A34A' : 'background:#fff;color:#374151;border-color:#E5E7EB';
    const usdActive = isUSD ? 'background:#2563EB;color:#fff;border-color:#2563EB' : 'background:#fff;color:#374151;border-color:#E5E7EB';

    html += `<div style="display:flex;align-items:center;gap:16px;margin-bottom:16px;flex-wrap:wrap">
      <div style="display:flex;align-items:center;gap:0">
        <button onclick="window.PnlMainPage.switchMxPnlCurrency('MXN')" style="padding:8px 16px;border:2px solid;border-radius:8px 0 0 8px;font-size:12px;font-weight:700;cursor:pointer;transition:all 0.15s;${mxnActive}">🇲🇽 MXN Pesos</button>
        <button onclick="window.PnlMainPage.switchMxPnlCurrency('USD')" style="padding:8px 16px;border:2px solid;border-radius:0 8px 8px 0;font-size:12px;font-weight:700;cursor:pointer;transition:all 0.15s;margin-left:-2px;${usdActive}">🇺🇸 USD Dollars</button>
      </div>
      <div style="font-size:11px;color:#6B7280">Source: RESULTADOS 2020-2025 PDFs</div>
    </div>`;

    // Exchange rate panel
    html += `<div style="background:${isUSD ? '#EFF6FF' : '#F9FAFB'};border:${isUSD ? '2px solid #2563EB' : '1px solid #E5E7EB'};border-radius:10px;padding:14px 18px;margin-bottom:16px;transition:all 0.2s">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
        <span style="font-size:13px;font-weight:700;color:${isUSD ? '#1D4ED8' : '#374151'}">MXN/USD Exchange Rates</span>
        <span style="font-size:10px;color:#6B7280;background:#F3F4F6;padding:2px 8px;border-radius:4px">Pesos per Dollar</span>
        ${isUSD && !allRatesSet ? '<span style="font-size:10px;color:#DC2626;font-weight:600">Set all rates to view USD values</span>' : ''}
      </div>
      <div style="display:flex;gap:12px;flex-wrap:wrap">`;

    years.forEach(yr => {
      const rate = _mxPnlRates[String(yr)] || '';
      const hasRate = rate > 0;
      const borderColor = isUSD && !hasRate ? '#DC2626' : (hasRate ? '#16A34A' : '#E5E7EB');
      html += `<div style="display:flex;flex-direction:column;gap:2px">
        <label style="font-size:10px;font-weight:700;color:#6B7280;text-transform:uppercase;letter-spacing:0.5px">FY${yr}</label>
        <input type="number" step="0.01" min="0" placeholder="e.g. 17.05"
          value="${rate}" id="mxPnlRate_${yr}"
          onchange="window.PnlMainPage.saveMxPnlRate(${yr}, this.value)"
          style="width:100px;padding:6px 8px;border:2px solid ${borderColor};border-radius:6px;font-size:12px;font-weight:600;text-align:center;transition:border-color 0.2s;${hasRate ? 'background:#F0FDF4' : ''}">
      </div>`;
    });
    html += `</div></div>`;

    // Trend chart
    html += `<div class="chart-card" style="margin-bottom:24px">
      <div class="chart-title">Financial Trend — QHE Mexico (${cLabel})</div>
      <div class="chart-container" id="chartQheMexPnlTrend" style="height:320px"></div>
    </div>`;

    // P&L table
    html += `<div class="table-card">
      <div class="table-header"><div class="table-header-title">QHE Mexico — P&amp;L Statement (${cLabel})</div></div>
      <div class="table-wrap"><table id="qhemexPnlTable"><thead><tr>
        <th style="text-align:left;min-width:260px">Line Item</th>
        ${years.map(y => `<th style="text-align:right;min-width:110px">${y}</th>`).join('')}
      </tr></thead><tbody>`;

    pnlRows.forEach(row => {
      const isPct = row.key && row.key.endsWith('_pct');
      const isBold = row.is_bold;
      const rowStyle = isBold ? ' style="font-weight:700;border-top:2px solid #E5E7EB"' : '';
      const labelStyle = row.label.startsWith('  ') ? 'padding-left:20px;color:#6B7280' : 'font-weight:600';

      html += `<tr${rowStyle}>`;
      html += `<td style="${labelStyle}">${row.label.trim()}</td>`;
      years.forEach(yr => {
        const val = row[String(yr)] || 0;
        if (isPct) {
          html += `<td style="text-align:right">${val.toFixed(1)}%</td>`;
        } else {
          html += `<td style="text-align:right">${fmtC(val, yr)}</td>`;
        }
      });
      html += `</tr>`;
    });

    html += `</tbody></table></div></div>`;

    area.innerHTML = html;

    // Render trend chart with converted values
    if (trend.length) {
      _renderFinancialTrend('chartQheMexPnlTrend', trend.map(d => d.year), [
        { name: 'Revenue',      values: trend.map(t => isUSD ? (convert(t.revenue, t.year) || 0) : t.revenue) },
        { name: 'Gross Profit', values: trend.map(t => isUSD ? (convert(t.gross_profit, t.year) || 0) : t.gross_profit) },
        { name: 'EBITDA',       values: trend.map(t => isUSD ? (convert(t.ebitda, t.year) || 0) : t.ebitda) },
        { name: 'Net Income',   values: trend.map(t => isUSD ? (convert(t.net_income, t.year) || 0) : t.net_income) },
      ]);
    }
  }

  // ─── Export ───────────────────────────────────────────────────────────
  async function exportExcel() {
    const area = document.getElementById('pnlMainArea');
    if (!area) return;

    const tables = area.querySelectorAll('table');
    if (!tables.length) {
      window.App.showToast('No data to export');
      return;
    }

    const sheets = [];
    tables.forEach((table, ti) => {
      const card = table.closest('.table-card');
      const titleEl = card ? card.querySelector('.table-header-title') : null;
      const name = (titleEl ? titleEl.textContent.trim() : `Table ${ti + 1}`).substring(0, 31);

      const headers = [];
      const thead = table.querySelector('thead');
      if (thead) thead.querySelectorAll('th').forEach(th => headers.push(th.textContent.trim()));

      const dataRows = [];
      const tbody = table.querySelector('tbody');
      if (tbody) {
        tbody.querySelectorAll('tr').forEach(tr => {
          const cells = [];
          tr.querySelectorAll('td').forEach(td => {
            const input = td.querySelector('input, select');
            const val = input ? input.value : td.textContent;
            cells.push(val.trim().replace(/\s+/g, ' '));
          });
          const isBold = tr.style.fontWeight === 'bold' || tr.style.fontWeight >= 700;
          if (isBold) cells.push('__bold__');
          dataRows.push(cells);
        });
      }
      sheets.push({ name, headers, rows: dataRows });
    });

    const tabLabel = TABS.find(t => t.id === _activeTab)?.label || 'PnL';
    const filename = `${tabLabel.replace(/[&]/g, '').replace(/\s+/g, '_')}_Export.xlsx`;

    window.App.showSpinner();
    try {
      const result = await API.exportExcel(sheets, filename);
      if (result.success) {
        window.App.showToast(`Exported to ${result.path.split('/').pop()}`);
      } else if (result.error !== 'Cancelled') {
        window.App.showError(result.error || 'Export failed');
      }
    } catch (e) {
      window.App.showError('Export failed: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  return { load, switchTab, exportExcel, switchMxPnlCurrency: _switchMxPnlCurrency, saveMxPnlRate: _saveMxPnlRate };
})();

window.PnlMainPage = PnlMainPage;
