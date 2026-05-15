/**
 * overviewMain.js — Overview tabbed page
 * Tabs: Consolidated Overview | TMS Overview | Landstar Overview | QHE Mex Overview
 */
const OverviewMainPage = (() => {
  let _activeTab = 'consolidated';
  const fmt = Charts.fmt;

  const TABS = [
    { id: 'consolidated', label: 'Consolidated Overview', icon: '📊' },
    { id: 'tms',          label: 'TMS Overview',          icon: '💰' },
    { id: 'landstar',     label: 'Landstar Overview',     icon: '🚛' },
    { id: 'qhemex',       label: 'QHE Mex Overview',      icon: '🇲🇽' },
  ];

  async function load() {
    MonthFilter.render('mfOverviewMain', () => { _loadActiveTab(); });
    _renderTabs();
    await _loadActiveTab();
  }

  function switchTab(tabId) {
    _activeTab = tabId;
    _renderTabs();
    _loadActiveTab();
  }

  function _renderTabs() {
    const container = document.getElementById('overviewMainContent');
    if (!container) return;

    let tabBar = document.getElementById('ovMainTabBar');
    if (!tabBar) {
      tabBar = document.createElement('div');
      tabBar.id = 'ovMainTabBar';
      tabBar.className = 'strat-year-tabs';
      tabBar.style.marginBottom = '18px';
      container.prepend(tabBar);
    }

    tabBar.innerHTML = TABS.map(t =>
      `<button class="strat-year-tab${t.id === _activeTab ? ' active' : ''}"
        onclick="window.OverviewMainPage.switchTab('${t.id}')">
        <span class="strat-year-num">${t.icon}</span>
        <span class="strat-year-label">${t.label}</span>
      </button>`
    ).join('');

    let contentArea = document.getElementById('ovMainArea');
    if (!contentArea) {
      contentArea = document.createElement('div');
      contentArea.id = 'ovMainArea';
      container.appendChild(contentArea);
    }
  }

  async function _loadActiveTab() {
    const area = document.getElementById('ovMainArea');
    if (!area) return;

    if (_activeTab === 'consolidated') {
      await _loadConsolidated(area);
    } else if (_activeTab === 'tms') {
      // Inject TMS overview shell then let OverviewPage render into it
      area.innerHTML = `
        <div class="empty-state" id="overviewEmpty">
          <div class="empty-state-icon">📈</div>
          <div class="empty-state-title">No data loaded</div>
          <div class="empty-state-desc">Upload your QuickBooks CSV files to view the executive dashboard.</div>
          <button class="empty-state-btn" onclick="window.App.openFileDialog()">Upload CSV Files</button>
        </div>
        <div id="overviewDashboard" style="display:none">
          <div class="kpi-row" id="kpiRow"></div>
          <div class="chart-row two-col">
            <div class="chart-card"><div class="chart-title">Total Revenue per Year</div><div class="chart-container" id="chartTotalRevenue" style="height:220px"></div></div>
            <div class="chart-card"><div class="chart-title">Sales Growth % (YoY)</div><div class="chart-container" id="chartSalesGrowth" style="height:220px"></div></div>
          </div>
          <div id="salesGrowthDrivers" style="display:none"></div>
          <div class="chart-row two-col">
            <div class="chart-card"><div class="chart-title">Net Income per Year</div><div class="chart-container" id="chartNetIncome" style="height:220px"></div></div>
            <div class="chart-card"><div class="chart-title">Net Income as % of Sales</div><div class="chart-container" id="chartNetIncomeMargin" style="height:220px"></div></div>
          </div>
          <div class="chart-row two-col">
            <div class="chart-card"><div class="chart-title">Net Income w/o Partner Distribution</div><div class="chart-container" id="chartNetIncomeExPartner" style="height:220px"></div></div>
            <div class="chart-card"><div class="chart-title">Net Margin % (excl. Partner Distribution)</div><div class="chart-container" id="chartNetMarginExPartner" style="height:220px"></div></div>
          </div>
          <div id="marginNarrative" style="display:none"></div>
          <div class="chart-row two-col">
            <div class="chart-card"><div class="chart-title">COGS as % of Sales</div><div class="chart-container" id="chartCogsPct" style="height:220px"></div></div>
            <div class="chart-card"><div class="chart-title">OPEX as % of Sales (excl. Prof. Fees)</div><div class="chart-container" id="chartOpexPct" style="height:220px"></div></div>
          </div>
          <div class="alerts-panel">
            <div class="alerts-panel-title">⚡ Variance Alerts</div>
            <div id="alertsPanel"></div>
          </div>
        </div>`;
      await OverviewPage.load();
    } else if (_activeTab === 'landstar') {
      await _loadLandstarOverview(area);
    } else if (_activeTab === 'qhemex') {
      await _loadQheMexOverview(area);
    }
  }

  // ─── Consolidated Overview ────────────────────────────────────────────
  async function _loadConsolidated(area) {
    area.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading consolidated overview...</div>';
    window.App.showSpinner();

    let tmsData = null;
    let landstarData = null;
    let mxPnlData = null;
    let consolMxRates = {};

    try {
      const [tmsResult, landstarResult, mxResult, ratesResult] = await Promise.all([
        API.getPnl(null, MonthFilter.getSelected('mfOverviewMain')).catch(() => null),
        API.getLandstarPnl().catch(() => null),
        API.getQheMexPnl().catch(() => null),
        API.getMxnExchangeRates().catch(() => ({})),
      ]);
      if (tmsResult && !tmsResult.error) tmsData = tmsResult;
      if (landstarResult && !landstarResult.error) landstarData = landstarResult;
      if (mxResult && !mxResult.error) mxPnlData = mxResult;
      consolMxRates = ratesResult || {};
    } catch (_) { /* ignore */ }
    finally { window.App.hideSpinner(); }

    if (!tmsData && !landstarData && !mxPnlData) {
      area.innerHTML = `<div class="empty-state">
        <div class="empty-state-icon">📊</div>
        <div class="empty-state-title">No data available</div>
        <div class="empty-state-desc">Upload QuickBooks files, Landstar P&amp;L, or QHE Mex RESULTADOS PDFs.</div>
      </div>`;
      return;
    }

    // Index rows by key
    const tmsByKey = {};
    if (tmsData) (tmsData.rows || []).forEach(r => { tmsByKey[r.key] = r; });
    const lsByKey = {};
    if (landstarData) (landstarData.rows || []).forEach(r => { lsByKey[r.key] = r; });
    const mxByKey = {};
    if (mxPnlData) (mxPnlData.rows || []).forEach(r => { mxByKey[r.key] = r; });

    function val(src, key, yr) { return (src[key] && src[key][String(yr)]) || 0; }
    function mxVal(key, yr) {
      const raw = val(mxByKey, key, yr);
      if (!raw || key.endsWith('_pct')) return 0;
      const rate = consolMxRates[String(yr)];
      return (rate && rate > 0) ? raw / rate : 0;
    }

    // Collect years
    const yearSet = new Set();
    if (tmsData) tmsData.years.forEach(y => yearSet.add(y));
    if (landstarData) landstarData.years.forEach(y => yearSet.add(y));
    if (mxPnlData) mxPnlData.years.forEach(y => yearSet.add(y));
    const years = [...yearSet].sort();

    // Build combined metrics per year (TMS + Landstar + QHE Mex USD)
    const rows = years.map(yr => {
      const tmsRev = val(tmsByKey, 'revenue', yr);
      const lsRev = val(lsByKey, 'revenue', yr);
      const mxRev = mxVal('revenue', yr);
      const rev = tmsRev + lsRev + mxRev;
      const gross = val(tmsByKey, 'gross_profit', yr) + val(lsByKey, 'gross_profit', yr) + mxVal('gross_profit', yr);
      const cogs = val(tmsByKey, 'total_cogs', yr) + val(lsByKey, 'total_cogs', yr) + mxVal('total_cogs', yr);
      const opex = val(tmsByKey, 'opex', yr) + val(lsByKey, 'opex', yr) + mxVal('opex', yr);
      const ebitda = val(tmsByKey, 'ebitda', yr) + val(lsByKey, 'ebitda', yr) + mxVal('ebitda', yr);
      const tmsNet = val(tmsByKey, 'net_income', yr);
      const lsNet = val(lsByKey, 'net_income', yr);
      const mxNet = mxVal('net_income', yr);
      const net = tmsNet + lsNet + mxNet;
      const tmsNetExPartner = val(tmsByKey, 'net_income_ex_partner', yr);
      const netExPartner = tmsNetExPartner + lsNet + mxNet;
      return {
        yr, rev, gross, cogs, opex, ebitda, net, tmsRev, lsRev, mxRev,
        netExPartner, tmsNetExPartner, lsNet,
        grossPct: rev ? (gross / rev * 100) : 0,
        cogsPct: rev ? (cogs / rev * 100) : 0,
        opexPct: rev ? (opex / rev * 100) : 0,
        netPct: rev ? (net / rev * 100) : 0,
        netExPartnerPct: rev ? (netExPartner / rev * 100) : 0,
      };
    });

    const latest = rows[rows.length - 1] || {};
    const prior = rows.length >= 2 ? rows[rows.length - 2] : null;

    function delta(cur, pri) {
      if (!pri || pri === 0) return '';
      const chg = cur - pri;
      const pct = (chg / Math.abs(pri) * 100).toFixed(1);
      const cls = chg >= 0 ? 'up' : 'down';
      const arrow = chg >= 0 ? '▲' : '▼';
      const sign = chg >= 0 ? '+' : '';
      return `<span class="kpi-delta ${cls}">${arrow} ${sign}${pct}%</span>`;
    }

    function growthPct(i) {
      if (i === 0) return 0;
      const prev = rows[i - 1].rev;
      return prev ? ((rows[i].rev - prev) / Math.abs(prev) * 100) : 0;
    }

    // Also compute ebitda margin
    rows.forEach(r => { r.ebitdaPct = r.rev ? (r.ebitda / r.rev * 100) : 0; });

    let html = '';

    // Consolidated badge + missing rates warning
    const mxMissing = mxPnlData ? mxPnlData.years.filter(yr => !consolMxRates[String(yr)] || consolMxRates[String(yr)] <= 0) : [];
    if (mxMissing.length && mxPnlData) {
      html += `<div style="background:#FEF3C7;border:1px solid #F59E0B;border-radius:8px;padding:10px 16px;margin-bottom:14px;display:flex;align-items:center;gap:8px">
        <span style="font-size:16px">⚠️</span><div><div style="font-size:12px;font-weight:700;color:#92400E">QHE Mex exchange rates missing for: ${mxMissing.join(', ')}</div>
        <div style="font-size:11px;color:#92400E">QHE Mex data excluded for those years. Set rates in QHE Mex Overview tab.</div></div></div>`;
    }
    html += `<div style="display:inline-block;padding:3px 10px;border-radius:5px;background:#EFF6FF;color:#2563EB;font-size:10px;font-weight:600;margin-bottom:12px">Consolidated: TMS + Landstar + QHE Mex (USD)</div>`;

    // KPI cards
    html += `<div class="kpi-row">
      <div class="kpi-card blue">
        <div class="kpi-label">Total Revenue (${latest.yr})</div>
        <div class="kpi-value">${fmt(latest.rev)}</div>
        ${prior ? delta(latest.rev, prior.rev) : ''}
      </div>
      <div class="kpi-card green">
        <div class="kpi-label">Gross Profit Margin</div>
        <div class="kpi-value">${latest.grossPct.toFixed(1)}%</div>
        ${prior ? `<div class="kpi-sub">Prior: ${prior.grossPct.toFixed(1)}%</div>` : ''}
      </div>
      <div class="kpi-card blue">
        <div class="kpi-label">EBITDA (${latest.yr})</div>
        <div class="kpi-value">${fmt(latest.ebitda)}</div>
        ${prior ? delta(latest.ebitda, prior.ebitda) : ''}
      </div>
      <div class="kpi-card yellow">
        <div class="kpi-label">Net Income (${latest.yr})</div>
        <div class="kpi-value">${fmt(latest.net)}</div>
        ${prior ? delta(latest.net, prior.net) : ''}
      </div>
    </div>`;

    // Row 1: Total Revenue (stacked TMS + Landstar) + Sales Growth %
    html += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">Total Revenue per Year</div><div class="chart-container" id="chartOvMainRev" style="height:220px"></div></div>
      <div class="chart-card"><div class="chart-title">Sales Growth % (YoY)</div><div class="chart-container" id="chartOvMainGrowth" style="height:220px"></div></div>
    </div>`;

    // Revenue Bridge: prior → latest
    if (prior) {
      const bPY = prior.yr;
      const bCY = latest.yr;
      const tmsRevPri = rows.find(r => r.yr === bPY)?.tmsRev || 0;
      const tmsRevCur = rows.find(r => r.yr === bCY)?.tmsRev || 0;
      const lsRevPri = rows.find(r => r.yr === bPY)?.lsRev || 0;
      const lsRevCur = rows.find(r => r.yr === bCY)?.lsRev || 0;
      const mxRevPri = rows.find(r => r.yr === bPY)?.mxRev || 0;
      const mxRevCur = rows.find(r => r.yr === bCY)?.mxRev || 0;
      const tmsDelta = tmsRevCur - tmsRevPri;
      const lsDelta = lsRevCur - lsRevPri;
      const mxDelta = mxRevCur - mxRevPri;
      const totalDelta = tmsDelta + lsDelta + mxDelta;
      const bSign = totalDelta >= 0 ? '+' : '';

      html += `<div class="chart-card" style="margin-bottom:16px">
        <div class="chart-title" style="font-size:14px;margin-bottom:12px">Revenue Bridge: FY${bPY} to FY${bCY}</div>
        <div style="display:flex;gap:16px;margin-bottom:16px;flex-wrap:wrap">
          <div style="flex:1;min-width:140px;background:${totalDelta >= 0 ? '#F0FDF4' : '#FEF2F2'};border-radius:8px;padding:12px 16px;border-left:4px solid ${totalDelta >= 0 ? '#16A34A' : '#DC2626'}">
            <div style="font-size:11px;color:#666;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">Net Change</div>
            <div style="font-size:22px;font-weight:700;color:${totalDelta >= 0 ? '#16A34A' : '#DC2626'}">${bSign}${fmt(totalDelta)}</div>
          </div>
          <div style="flex:1;min-width:140px;background:${tmsDelta >= 0 ? '#F0FDF4' : '#FEF2F2'};border-radius:8px;padding:12px 16px;border-left:4px solid #2563EB">
            <div style="font-size:11px;color:#666;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">TMS Change</div>
            <div style="font-size:22px;font-weight:700;color:${tmsDelta >= 0 ? '#16A34A' : '#DC2626'}">${tmsDelta >= 0 ? '+' : ''}${fmt(tmsDelta)}</div>
            <div style="font-size:11px;color:#666;margin-top:2px">${tmsRevPri ? ((tmsDelta / Math.abs(tmsRevPri)) * 100).toFixed(1) : '0.0'}% YoY</div>
          </div>
          <div style="flex:1;min-width:140px;background:${lsDelta >= 0 ? '#F0FDF4' : '#FEF2F2'};border-radius:8px;padding:12px 16px;border-left:4px solid #D97706">
            <div style="font-size:11px;color:#666;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">Landstar Change</div>
            <div style="font-size:22px;font-weight:700;color:${lsDelta >= 0 ? '#16A34A' : '#DC2626'}">${lsDelta >= 0 ? '+' : ''}${fmt(lsDelta)}</div>
            <div style="font-size:11px;color:#666;margin-top:2px">${lsRevPri ? ((lsDelta / Math.abs(lsRevPri)) * 100).toFixed(1) : '0.0'}% YoY</div>
          </div>
          <div style="flex:1;min-width:140px;background:${mxDelta >= 0 ? '#F0FDF4' : '#FEF2F2'};border-radius:8px;padding:12px 16px;border-left:4px solid #16A34A">
            <div style="font-size:11px;color:#666;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">QHE Mex Change (USD)</div>
            <div style="font-size:22px;font-weight:700;color:${mxDelta >= 0 ? '#16A34A' : '#DC2626'}">${mxDelta >= 0 ? '+' : ''}${fmt(mxDelta)}</div>
            <div style="font-size:11px;color:#666;margin-top:2px">${mxRevPri ? ((mxDelta / Math.abs(mxRevPri)) * 100).toFixed(1) : '0.0'}% YoY</div>
          </div>
        </div>
        <div id="chartConRevBridge" style="height:250px"></div>
      </div>`;
    }

    // Row 2: Net Income + Net Income as % of Sales
    html += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">Net Income per Year</div><div class="chart-container" id="chartOvMainNet" style="height:220px"></div></div>
      <div class="chart-card"><div class="chart-title">Net Income as % of Sales</div><div class="chart-container" id="chartOvMainNetPct" style="height:220px"></div></div>
    </div>`;

    // Row 3: Net Income w/o Partner Distribution + Margin %
    html += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">Net Income w/o Partner Distribution</div><div class="chart-container" id="chartOvMainNetExP" style="height:220px"></div></div>
      <div class="chart-card"><div class="chart-title">Net Margin % (excl. Partner Distribution)</div><div class="chart-container" id="chartOvMainNetExPPct" style="height:220px"></div></div>
    </div>`;

    // Row 4: Gross Profit + Gross Margin %
    html += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">Gross Profit per Year</div><div class="chart-container" id="chartOvMainGross" style="height:220px"></div></div>
      <div class="chart-card"><div class="chart-title">Gross Margin %</div><div class="chart-container" id="chartOvMainGrossPct" style="height:220px"></div></div>
    </div>`;

    // Row 4: COGS % + OPEX %
    html += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">COGS as % of Sales</div><div class="chart-container" id="chartOvMainCogsPct" style="height:220px"></div></div>
      <div class="chart-card"><div class="chart-title">OPEX as % of Sales</div><div class="chart-container" id="chartOvMainOpexPct" style="height:220px"></div></div>
    </div>`;

    // Variance Alerts
    const alerts = [];
    if (prior) {
      const revChg = latest.rev - prior.rev;
      const revPct = prior.rev ? ((revChg / Math.abs(prior.rev)) * 100) : 0;
      if (Math.abs(revPct) > 10) alerts.push({ label: 'Revenue', change: revChg, pct: revPct });
      const grossChg = latest.grossPct - prior.grossPct;
      if (Math.abs(grossChg) > 2) alerts.push({ label: 'Gross Margin %', change: grossChg, pct: grossChg, isPctPt: true });
      const cogsChg = latest.cogsPct - prior.cogsPct;
      if (Math.abs(cogsChg) > 2) alerts.push({ label: 'COGS %', change: cogsChg, pct: cogsChg, isPctPt: true });
      const opexChg = latest.opexPct - prior.opexPct;
      if (Math.abs(opexChg) > 2) alerts.push({ label: 'OPEX %', change: opexChg, pct: opexChg, isPctPt: true });
      const netChg = latest.net - prior.net;
      const netPctChg = prior.net ? ((netChg / Math.abs(prior.net)) * 100) : 0;
      if (Math.abs(netPctChg) > 15) alerts.push({ label: 'Net Income', change: netChg, pct: netPctChg });
    }
    html += `<div class="alerts-panel">
      <div class="alerts-panel-title">⚡ Variance Alerts</div>
      <div>`;
    if (alerts.length === 0) {
      html += '<div style="padding:12px;color:#6B7280;font-size:12px">No significant variances detected.</div>';
    } else {
      alerts.forEach(a => {
        const cls = a.change >= 0 ? 'var-green' : 'var-red';
        const sign = a.change >= 0 ? '+' : '';
        const valStr = a.isPctPt ? `${sign}${a.pct.toFixed(1)} pp` : `${sign}${a.pct.toFixed(1)}%`;
        html += `<div style="padding:8px 12px;border-bottom:1px solid #F3F4F6;display:flex;justify-content:space-between;align-items:center">
          <span style="font-size:12px;font-weight:600">${a.label}</span>
          <span class="${cls}" style="font-size:12px;font-weight:700">${valStr}</span>
        </div>`;
      });
    }
    html += `</div></div>`;

    area.innerHTML = html;

    // ─── Render charts ───────────────────────────────────────────────
    const chartCfg = { responsive: true, displayModeBar: false };
    const margin = { t: 40, b: 30, l: 60, r: 10 };

    // Revenue stacked bar (TMS + Landstar)
    const revEl = document.getElementById('chartOvMainRev');
    if (revEl && typeof Plotly !== 'undefined') {
      const tmsRevVals = rows.map(r => r.tmsRev);
      const lsRevVals = rows.map(r => r.lsRev);
      const mxRevVals = rows.map(r => r.mxRev || 0);
      const totalRevVals = years.map((_, i) => tmsRevVals[i] + lsRevVals[i] + mxRevVals[i]);
      const revAnnotations = years.map((yr, i) => ({ x: yr, y: totalRevVals[i], text: `<b>${fmt(totalRevVals[i])}</b>`, showarrow: false, yshift: 14, font: { size: 11, color: '#1B3A5C' } }));
      Plotly.newPlot(revEl, [
        { x: years, y: tmsRevVals, name: 'TMS', type: 'bar', marker: { color: '#2563EB' }, text: tmsRevVals.map(v => fmt(v)), textposition: 'inside', textfont: { size: 10, color: '#fff' }, insidetextanchor: 'middle' },
        { x: years, y: lsRevVals, name: 'Landstar', type: 'bar', marker: { color: '#D97706' }, text: lsRevVals.map(v => fmt(v)), textposition: 'inside', textfont: { size: 10, color: '#fff' }, insidetextanchor: 'middle' },
        { x: years, y: mxRevVals, name: 'QHE Mex', type: 'bar', marker: { color: '#16A34A' }, text: mxRevVals.map(v => fmt(v)), textposition: 'inside', textfont: { size: 10, color: '#fff' }, insidetextanchor: 'middle' },
      ], { barmode: 'stack', margin, annotations: revAnnotations, legend: { orientation: 'h', y: -0.2 }, yaxis: { showticklabels: false, showgrid: false, zeroline: false } }, chartCfg);
    }

    // Sales growth %
    const growthEl = document.getElementById('chartOvMainGrowth');
    if (growthEl && typeof Plotly !== 'undefined') {
      const growths = rows.map((_, i) => growthPct(i));
      Plotly.newPlot(growthEl, [{
        x: years, y: growths, type: 'bar',
        marker: { color: growths.map(g => g >= 0 ? '#16A34A' : '#DC2626') },
        text: growths.map(g => g.toFixed(1) + '%'), textposition: 'outside', cliponaxis: false,
      }], { margin, yaxis: { showticklabels: false, showgrid: false, zeroline: false }, showlegend: false }, chartCfg);
    }

    // Net Income bar
    const netEl = document.getElementById('chartOvMainNet');
    if (netEl && typeof Plotly !== 'undefined') {
      const netVals = rows.map(r => r.net);
      Plotly.newPlot(netEl, [{
        x: years, y: netVals, type: 'bar',
        marker: { color: netVals.map(v => v >= 0 ? '#16A34A' : '#DC2626') },
        text: netVals.map(v => fmt(v)), textposition: 'outside', cliponaxis: false, textfont: { size: 10, color: '#374151' },
      }], { margin: { ...margin, t: 25 }, yaxis: { showticklabels: false, showgrid: false, zeroline: false }, showlegend: false }, chartCfg);
    }

    // Net Income as % of Sales
    const netPctEl = document.getElementById('chartOvMainNetPct');
    if (netPctEl && typeof Plotly !== 'undefined') {
      const netPctVals = rows.map(r => r.netPct);
      Plotly.newPlot(netPctEl, [{
        x: years, y: netPctVals, type: 'scatter', mode: 'lines+markers+text',
        line: { color: '#7C3AED', width: 2.5 }, marker: { color: '#fff', size: 8, line: { color: '#7C3AED', width: 2 } },
        text: netPctVals.map(v => v.toFixed(1) + '%'), textposition: 'top center', cliponaxis: false, textfont: { size: 11, color: '#7C3AED' },
      }], { margin, yaxis: { showticklabels: false, showgrid: false, zeroline: false }, showlegend: false }, chartCfg);
    }

    // Net Income w/o Partner Distribution (stacked: TMS ex-partner + Landstar net)
    const netExPEl = document.getElementById('chartOvMainNetExP');
    if (netExPEl && typeof Plotly !== 'undefined') {
      const tmsExPVals = rows.map(r => r.tmsNetExPartner);
      const lsNetVals = rows.map(r => r.lsNet);
      const totalNetExP = years.map((_, i) => tmsExPVals[i] + lsNetVals[i]);
      const netExPAnnotations = years.map((yr, i) => ({ x: yr, y: totalNetExP[i], text: `<b>${fmt(totalNetExP[i])}</b>`, showarrow: false, yshift: 14, font: { size: 11, color: '#1B3A5C' } }));
      Plotly.newPlot(netExPEl, [
        { x: years, y: tmsExPVals, name: 'TMS (excl. Partner)', type: 'bar', marker: { color: '#2563EB' }, text: tmsExPVals.map(v => fmt(v)), textposition: 'inside', textfont: { size: 10, color: '#fff' }, insidetextanchor: 'middle' },
        { x: years, y: lsNetVals, name: 'Landstar Net Income', type: 'bar', marker: { color: '#D97706' }, text: lsNetVals.map(v => fmt(v)), textposition: 'inside', textfont: { size: 10, color: '#fff' }, insidetextanchor: 'middle' },
      ], { barmode: 'stack', margin, annotations: netExPAnnotations, legend: { orientation: 'h', y: -0.2 }, yaxis: { showticklabels: false, showgrid: false, zeroline: false } }, chartCfg);
    }

    // Net Margin % (excl. Partner Distribution)
    const netExPPctEl = document.getElementById('chartOvMainNetExPPct');
    if (netExPPctEl && typeof Plotly !== 'undefined') {
      const netExPPctVals = rows.map(r => r.netExPartnerPct);
      Plotly.newPlot(netExPPctEl, [{
        x: years, y: netExPPctVals, type: 'scatter', mode: 'lines+markers+text',
        line: { color: '#7C3AED', width: 2.5 }, marker: { color: '#fff', size: 8, line: { color: '#7C3AED', width: 2 } },
        text: netExPPctVals.map(v => v.toFixed(1) + '%'), textposition: 'top center', cliponaxis: false, textfont: { size: 11, color: '#7C3AED' },
      }], { margin, yaxis: { showticklabels: false, showgrid: false, zeroline: false }, showlegend: false }, chartCfg);
    }

    // Gross Profit bar
    const grossEl = document.getElementById('chartOvMainGross');
    if (grossEl && typeof Plotly !== 'undefined') {
      const grossVals = rows.map(r => r.gross);
      Plotly.newPlot(grossEl, [{
        x: years, y: grossVals, type: 'bar', marker: { color: '#16A34A' },
        text: grossVals.map(v => fmt(v)), textposition: 'outside', cliponaxis: false, textfont: { size: 10, color: '#374151' },
      }], { margin: { ...margin, t: 25 }, yaxis: { showticklabels: false, showgrid: false, zeroline: false }, showlegend: false }, chartCfg);
    }

    // Gross Margin %
    const grossPctEl = document.getElementById('chartOvMainGrossPct');
    if (grossPctEl && typeof Plotly !== 'undefined') {
      const grossPctVals = rows.map(r => r.grossPct);
      Plotly.newPlot(grossPctEl, [{
        x: years, y: grossPctVals, type: 'scatter', mode: 'lines+markers+text',
        line: { color: '#16A34A', width: 2.5 }, marker: { color: '#fff', size: 8, line: { color: '#16A34A', width: 2 } },
        text: grossPctVals.map(v => v.toFixed(1) + '%'), textposition: 'top center', cliponaxis: false, textfont: { size: 11, color: '#16A34A' },
      }], { margin, yaxis: { showticklabels: false, showgrid: false, zeroline: false }, showlegend: false }, chartCfg);
    }

    // COGS %
    const cogsEl = document.getElementById('chartOvMainCogsPct');
    if (cogsEl && typeof Plotly !== 'undefined') {
      const cogsPctVals = rows.map(r => r.cogsPct);
      Plotly.newPlot(cogsEl, [{
        x: years, y: cogsPctVals, type: 'scatter', mode: 'lines+markers+text',
        line: { color: '#DC2626', width: 2.5 }, marker: { color: '#fff', size: 8, line: { color: '#DC2626', width: 2 } },
        text: cogsPctVals.map(v => v.toFixed(1) + '%'), textposition: 'top center', cliponaxis: false, textfont: { size: 11, color: '#DC2626' },
      }], { margin, yaxis: { showticklabels: false, showgrid: false, zeroline: false }, showlegend: false }, chartCfg);
    }

    // OPEX %
    const opexEl = document.getElementById('chartOvMainOpexPct');
    if (opexEl && typeof Plotly !== 'undefined') {
      const opexPctVals = rows.map(r => r.opexPct);
      Plotly.newPlot(opexEl, [{
        x: years, y: opexPctVals, type: 'scatter', mode: 'lines+markers+text',
        line: { color: '#D97706', width: 2.5 }, marker: { color: '#fff', size: 8, line: { color: '#D97706', width: 2 } },
        text: opexPctVals.map(v => v.toFixed(1) + '%'), textposition: 'top center', cliponaxis: false, textfont: { size: 11, color: '#D97706' },
      }], { margin, yaxis: { showticklabels: false, showgrid: false, zeroline: false }, showlegend: false }, chartCfg);
    }

    // Revenue Bridge waterfall chart
    const bridgeEl = document.getElementById('chartConRevBridge');
    if (bridgeEl && typeof Plotly !== 'undefined' && prior) {
      const bPY = prior.yr;
      const bCY = latest.yr;
      const priorRev = prior.rev;
      const bTmsDelta = (rows.find(r => r.yr === bCY)?.tmsRev || 0) - (rows.find(r => r.yr === bPY)?.tmsRev || 0);
      const bLsDelta = (rows.find(r => r.yr === bCY)?.lsRev || 0) - (rows.find(r => r.yr === bPY)?.lsRev || 0);
      const bMxDelta = (rows.find(r => r.yr === bCY)?.mxRev || 0) - (rows.find(r => r.yr === bPY)?.mxRev || 0);

      Plotly.newPlot(bridgeEl, [{
        type: 'waterfall',
        orientation: 'v',
        x: [`FY${bPY} Revenue`, 'TMS Change', 'Landstar Change', 'QHE Mex Change', `FY${bCY} Revenue`],
        y: [priorRev, bTmsDelta, bLsDelta, bMxDelta, 0],
        measure: ['absolute', 'relative', 'relative', 'relative', 'total'],
        text: [fmt(priorRev), (bTmsDelta >= 0 ? '+' : '') + fmt(bTmsDelta), (bLsDelta >= 0 ? '+' : '') + fmt(bLsDelta), (bMxDelta >= 0 ? '+' : '') + fmt(bMxDelta), fmt(latest.rev)],
        textposition: 'outside', cliponaxis: false,
        textfont: { size: 11, color: '#374151' },
        connector: { line: { color: '#CBD5E1', width: 1.5 } },
        increasing: { marker: { color: '#16A34A' } },
        decreasing: { marker: { color: '#DC2626' } },
        totals: { marker: { color: '#2563EB' } },
        hovertemplate: '<b>%{x}</b><br>$%{y:,.0f}<extra></extra>',
      }], {
        margin: { t: 40, b: 60, l: 10, r: 10 },
        showlegend: false,
        xaxis: { tickfont: { size: 11, color: '#374151' } },
        yaxis: { showticklabels: false, showgrid: false, zeroline: false },
      }, chartCfg);
    }
  }

  // ─── Landstar Overview ────────────────────────────────────────────────
  async function _loadLandstarOverview(area) {
    area.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading Landstar overview...</div>';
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
        <div class="empty-state-title">No Landstar data</div>
        <div class="empty-state-desc">Profit and Loss Landstar.csv was not found.</div>
      </div>`;
      return;
    }

    const lsByKey = {};
    (data.rows || []).forEach(r => { lsByKey[r.key] = r; });
    function val(key, yr) { return (lsByKey[key] && lsByKey[key][String(yr)]) || 0; }

    const years = data.years;
    const rows = years.map(yr => {
      const rev = val('revenue', yr);
      const gross = val('gross_profit', yr);
      const cogs = val('total_cogs', yr);
      const opex = val('opex', yr);
      const ebitda = val('ebitda', yr);
      const net = val('net_income', yr);
      return {
        yr, rev, gross, cogs, opex, ebitda, net,
        grossPct: rev ? (gross / rev * 100) : 0,
        cogsPct: rev ? (cogs / rev * 100) : 0,
        opexPct: rev ? (opex / rev * 100) : 0,
        ebitdaPct: rev ? (ebitda / rev * 100) : 0,
        netPct: rev ? (net / rev * 100) : 0,
      };
    });

    const latest = rows[rows.length - 1] || {};
    const prior = rows.length >= 2 ? rows[rows.length - 2] : null;

    function delta(cur, pri) {
      if (!pri || pri === 0) return '';
      const chg = cur - pri;
      const pct = (chg / Math.abs(pri) * 100).toFixed(1);
      const cls = chg >= 0 ? 'up' : 'down';
      const arrow = chg >= 0 ? '▲' : '▼';
      const sign = chg >= 0 ? '+' : '';
      return `<span class="kpi-delta ${cls}">${arrow} ${sign}${pct}%</span>`;
    }

    function growthPct(i) {
      if (i === 0) return 0;
      const prev = rows[i - 1].rev;
      return prev ? ((rows[i].rev - prev) / Math.abs(prev) * 100) : 0;
    }

    let html = '';

    // KPI cards — same layout as TMS
    html += `<div class="kpi-row">
      <div class="kpi-card blue">
        <div class="kpi-label">Total Revenue (${latest.yr})</div>
        <div class="kpi-value">${fmt(latest.rev)}</div>
        ${prior ? delta(latest.rev, prior.rev) : ''}
      </div>
      <div class="kpi-card green">
        <div class="kpi-label">Gross Profit Margin</div>
        <div class="kpi-value">${latest.grossPct.toFixed(1)}%</div>
        ${prior ? `<div class="kpi-sub">Prior: ${prior.grossPct.toFixed(1)}%</div>` : ''}
      </div>
      <div class="kpi-card blue">
        <div class="kpi-label">EBITDA (${latest.yr})</div>
        <div class="kpi-value">${fmt(latest.ebitda)}</div>
        ${prior ? delta(latest.ebitda, prior.ebitda) : ''}
      </div>
      <div class="kpi-card yellow">
        <div class="kpi-label">Net Income (${latest.yr})</div>
        <div class="kpi-value">${fmt(latest.net)}</div>
        ${prior ? delta(latest.net, prior.net) : ''}
      </div>
    </div>`;

    // Row 1: Total Revenue + Sales Growth %
    html += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">Total Revenue per Year</div><div class="chart-container" id="chartOvLsRev" style="height:220px"></div></div>
      <div class="chart-card"><div class="chart-title">Sales Growth % (YoY)</div><div class="chart-container" id="chartOvLsGrowth" style="height:220px"></div></div>
    </div>`;

    // Row 2: Net Income + Net Income as % of Sales
    html += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">Net Income per Year</div><div class="chart-container" id="chartOvLsNet" style="height:220px"></div></div>
      <div class="chart-card"><div class="chart-title">Net Income as % of Sales</div><div class="chart-container" id="chartOvLsNetPct" style="height:220px"></div></div>
    </div>`;

    // Row 3: Gross Profit + Gross Margin %
    html += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">Gross Profit per Year</div><div class="chart-container" id="chartOvLsGross" style="height:220px"></div></div>
      <div class="chart-card"><div class="chart-title">Gross Margin %</div><div class="chart-container" id="chartOvLsGrossPct" style="height:220px"></div></div>
    </div>`;

    // Row 4: COGS % + OPEX %
    html += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">COGS as % of Sales</div><div class="chart-container" id="chartOvLsCogsPct" style="height:220px"></div></div>
      <div class="chart-card"><div class="chart-title">OPEX as % of Sales</div><div class="chart-container" id="chartOvLsOpexPct" style="height:220px"></div></div>
    </div>`;

    // Variance Alerts
    const alerts = [];
    if (prior) {
      const revChg = latest.rev - prior.rev;
      const revPct = prior.rev ? ((revChg / Math.abs(prior.rev)) * 100) : 0;
      if (Math.abs(revPct) > 10) alerts.push({ label: 'Revenue', change: revChg, pct: revPct });
      const grossChg = latest.grossPct - prior.grossPct;
      if (Math.abs(grossChg) > 2) alerts.push({ label: 'Gross Margin %', change: grossChg, pct: grossChg, isPctPt: true });
      const cogsChg = latest.cogsPct - prior.cogsPct;
      if (Math.abs(cogsChg) > 2) alerts.push({ label: 'COGS %', change: cogsChg, pct: cogsChg, isPctPt: true });
      const netChg = latest.net - prior.net;
      const netPctChg = prior.net ? ((netChg / Math.abs(prior.net)) * 100) : 0;
      if (Math.abs(netPctChg) > 15) alerts.push({ label: 'Net Income', change: netChg, pct: netPctChg });
    }
    html += `<div class="alerts-panel">
      <div class="alerts-panel-title">⚡ Variance Alerts</div>
      <div id="ovLsAlerts">`;
    if (alerts.length === 0) {
      html += '<div style="padding:12px;color:#6B7280;font-size:12px">No significant variances detected.</div>';
    } else {
      alerts.forEach(a => {
        const cls = a.change >= 0 ? 'var-green' : 'var-red';
        const sign = a.change >= 0 ? '+' : '';
        const valStr = a.isPctPt ? `${sign}${a.pct.toFixed(1)} pp` : `${sign}${a.pct.toFixed(1)}%`;
        html += `<div style="padding:8px 12px;border-bottom:1px solid #F3F4F6;display:flex;justify-content:space-between;align-items:center">
          <span style="font-size:12px;font-weight:600">${a.label}</span>
          <span class="${cls}" style="font-size:12px;font-weight:700">${valStr}</span>
        </div>`;
      });
    }
    html += `</div></div>`;

    area.innerHTML = html;

    // ─── Render charts ───────────────────────────────────────────────
    const chartCfg = { responsive: true, displayModeBar: false };
    const margin = { t: 40, b: 30, l: 60, r: 10 };

    // Revenue bar
    const revEl = document.getElementById('chartOvLsRev');
    if (revEl && typeof Plotly !== 'undefined') {
      const revVals = rows.map(r => r.rev);
      Plotly.newPlot(revEl, [{ x: years, y: revVals, type: 'bar', marker: { color: '#2563EB' },
        text: revVals.map(v => fmt(v)), textposition: 'outside', cliponaxis: false, textfont: { size: 10, color: '#374151' },
      }], { margin: { ...margin, t: 25 }, yaxis: { showticklabels: false, showgrid: false, zeroline: false }, showlegend: false }, chartCfg);
    }

    // Sales growth %
    const growthEl = document.getElementById('chartOvLsGrowth');
    if (growthEl && typeof Plotly !== 'undefined') {
      const growths = rows.map((_, i) => growthPct(i));
      Plotly.newPlot(growthEl, [{
        x: years, y: growths, type: 'bar',
        marker: { color: growths.map(g => g >= 0 ? '#16A34A' : '#DC2626') },
        text: growths.map(g => g.toFixed(1) + '%'), textposition: 'outside', cliponaxis: false,
      }], { margin, yaxis: { showticklabels: false, showgrid: false, zeroline: false }, showlegend: false }, chartCfg);
    }

    // Net Income bar
    const netEl = document.getElementById('chartOvLsNet');
    if (netEl && typeof Plotly !== 'undefined') {
      const lsNetVals2 = rows.map(r => r.net);
      Plotly.newPlot(netEl, [{ x: years, y: lsNetVals2, type: 'bar',
        marker: { color: lsNetVals2.map(v => v >= 0 ? '#16A34A' : '#DC2626') },
        text: lsNetVals2.map(v => fmt(v)), textposition: 'outside', cliponaxis: false, textfont: { size: 10, color: '#374151' },
      }], { margin: { ...margin, t: 25 }, yaxis: { showticklabels: false, showgrid: false, zeroline: false }, showlegend: false }, chartCfg);
    }

    // Net Income as % of Sales
    const netPctEl = document.getElementById('chartOvLsNetPct');
    if (netPctEl && typeof Plotly !== 'undefined') {
      const lsNetPctVals = rows.map(r => r.netPct);
      Plotly.newPlot(netPctEl, [{
        x: years, y: lsNetPctVals, type: 'scatter', mode: 'lines+markers+text',
        line: { color: '#7C3AED', width: 2.5 }, marker: { color: '#fff', size: 8, line: { color: '#7C3AED', width: 2 } },
        text: lsNetPctVals.map(v => v.toFixed(1) + '%'), textposition: 'top center', cliponaxis: false, textfont: { size: 11, color: '#7C3AED' },
      }], { margin, yaxis: { showticklabels: false, showgrid: false, zeroline: false }, showlegend: false }, chartCfg);
    }

    // Gross Profit bar
    const grossEl = document.getElementById('chartOvLsGross');
    if (grossEl && typeof Plotly !== 'undefined') {
      const lsGrossVals = rows.map(r => r.gross);
      Plotly.newPlot(grossEl, [{ x: years, y: lsGrossVals, type: 'bar',
        marker: { color: '#16A34A' },
        text: lsGrossVals.map(v => fmt(v)), textposition: 'outside', cliponaxis: false, textfont: { size: 10, color: '#374151' },
      }], { margin: { ...margin, t: 25 }, yaxis: { showticklabels: false, showgrid: false, zeroline: false }, showlegend: false }, chartCfg);
    }

    // Gross Margin %
    const grossPctEl = document.getElementById('chartOvLsGrossPct');
    if (grossPctEl && typeof Plotly !== 'undefined') {
      const lsGrossPctVals = rows.map(r => r.grossPct);
      Plotly.newPlot(grossPctEl, [{
        x: years, y: lsGrossPctVals, type: 'scatter', mode: 'lines+markers+text',
        line: { color: '#16A34A', width: 2.5 }, marker: { color: '#fff', size: 8, line: { color: '#16A34A', width: 2 } },
        text: lsGrossPctVals.map(v => v.toFixed(1) + '%'), textposition: 'top center', cliponaxis: false, textfont: { size: 11, color: '#16A34A' },
      }], { margin, yaxis: { showticklabels: false, showgrid: false, zeroline: false }, showlegend: false }, chartCfg);
    }

    // COGS %
    const cogsEl = document.getElementById('chartOvLsCogsPct');
    if (cogsEl && typeof Plotly !== 'undefined') {
      const lsCogsPctVals = rows.map(r => r.cogsPct);
      Plotly.newPlot(cogsEl, [{
        x: years, y: lsCogsPctVals, type: 'scatter', mode: 'lines+markers+text',
        line: { color: '#DC2626', width: 2.5 }, marker: { color: '#fff', size: 8, line: { color: '#DC2626', width: 2 } },
        text: lsCogsPctVals.map(v => v.toFixed(1) + '%'), textposition: 'top center', cliponaxis: false, textfont: { size: 11, color: '#DC2626' },
      }], { margin, yaxis: { showticklabels: false, showgrid: false, zeroline: false }, showlegend: false }, chartCfg);
    }

    // OPEX %
    const opexEl = document.getElementById('chartOvLsOpexPct');
    if (opexEl && typeof Plotly !== 'undefined') {
      const lsOpexPctVals = rows.map(r => r.opexPct);
      Plotly.newPlot(opexEl, [{
        x: years, y: lsOpexPctVals, type: 'scatter', mode: 'lines+markers+text',
        line: { color: '#D97706', width: 2.5 }, marker: { color: '#fff', size: 8, line: { color: '#D97706', width: 2 } },
        text: lsOpexPctVals.map(v => v.toFixed(1) + '%'), textposition: 'top center', cliponaxis: false, textfont: { size: 11, color: '#D97706' },
      }], { margin, yaxis: { showticklabels: false, showgrid: false, zeroline: false }, showlegend: false }, chartCfg);
    }
  }

  // ─── QHE Mexico Overview ─────────────────────────────────────────────
  let _mxOvCurrency = 'MXN';
  let _mxOvRates = {};
  let _mxOvPnl = null, _mxOvPay = null, _mxOvAr = null;

  function switchMxOvCurrency(mode) {
    _mxOvCurrency = mode;
    const area = document.getElementById('ovMainArea');
    if (area) _renderQheMexOverview(area);
  }
  async function saveMxOvRate(year, value) {
    const rate = parseFloat(value);
    if (isNaN(rate) || rate <= 0) delete _mxOvRates[String(year)];
    else _mxOvRates[String(year)] = rate;
    await API.saveMxnExchangeRates(_mxOvRates);
    if (_mxOvCurrency === 'USD') { const area = document.getElementById('ovMainArea'); if (area) _renderQheMexOverview(area); }
  }

  async function _loadQheMexOverview(area) {
    area.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading QHE Mexico overview...</div>';
    window.App.showSpinner();
    try {
      const [pnlRes, payRes, arRes, ratesRes] = await Promise.all([
        API.getQheMexPnl().catch(() => null),
        API.getQheMexPayroll().catch(() => null),
        API.getQheMexAr().catch(() => null),
        API.getMxnExchangeRates().catch(() => ({})),
      ]);
      if (pnlRes && !pnlRes.error) _mxOvPnl = pnlRes;
      if (payRes && !payRes.error) _mxOvPay = payRes;
      if (arRes && !arRes.error) _mxOvAr = arRes;
      _mxOvRates = ratesRes || {};
    } catch (_) {}
    finally { window.App.hideSpinner(); }

    if (!_mxOvPnl && !_mxOvPay && !_mxOvAr) {
      area.innerHTML = `<div class="empty-state"><div class="empty-state-icon">🇲🇽</div>
        <div class="empty-state-title">No QHE Mexico data</div>
        <div class="empty-state-desc">RESULTADOS, Concentrado Nomina, or BALANCE PDFs not found.</div></div>`;
      return;
    }
    _renderQheMexOverview(area);
  }

  function _renderQheMexOverview(area) {
    const pnlData = _mxOvPnl, payrollData = _mxOvPay, arData = _mxOvAr;
    const isUSD = _mxOvCurrency === 'USD';
    const cLabel = isUSD ? 'USD' : 'MXN';
    function cv(val, yr) { if (!isUSD || !val) return val; const r = _mxOvRates[String(yr)]; return (r && r > 0) ? val / r : null; }
    function fmtC(val, yr) { if (isUSD) { const c = cv(val, yr); return c == null ? '<span style="color:#DC2626">N/A</span>' : fmt(c); } return fmt(val); }
    const dataYears = pnlData ? pnlData.years : (payrollData ? payrollData.yearly.map(y => y.year) : []);
    const allRatesSet = !isUSD || dataYears.every(y => _mxOvRates[String(y)] > 0);

    let html = '';

    // Currency toggle
    const mxnAct = !isUSD ? 'background:#16A34A;color:#fff;border-color:#16A34A' : 'background:#fff;color:#374151;border-color:#E5E7EB';
    const usdAct = isUSD ? 'background:#2563EB;color:#fff;border-color:#2563EB' : 'background:#fff;color:#374151;border-color:#E5E7EB';
    html += `<div style="display:flex;align-items:center;gap:16px;margin-bottom:16px;flex-wrap:wrap">
      <div style="display:flex;align-items:center;gap:0">
        <button onclick="window.OverviewMainPage.switchMxOvCurrency('MXN')" style="padding:8px 16px;border:2px solid;border-radius:8px 0 0 8px;font-size:12px;font-weight:700;cursor:pointer;${mxnAct}">🇲🇽 MXN Pesos</button>
        <button onclick="window.OverviewMainPage.switchMxOvCurrency('USD')" style="padding:8px 16px;border:2px solid;border-radius:0 8px 8px 0;font-size:12px;font-weight:700;cursor:pointer;margin-left:-2px;${usdAct}">🇺🇸 USD Dollars</button>
      </div>
      <div style="font-size:11px;color:#6B7280">Source: RESULTADOS + Concentrado Nomina + BALANCE PDFs</div>
    </div>`;

    // Exchange rate panel
    html += `<div style="background:${isUSD?'#EFF6FF':'#F9FAFB'};border:${isUSD?'2px solid #2563EB':'1px solid #E5E7EB'};border-radius:10px;padding:14px 18px;margin-bottom:16px">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
        <span style="font-size:13px;font-weight:700;color:${isUSD?'#1D4ED8':'#374151'}">MXN/USD Exchange Rates</span>
        <span style="font-size:10px;color:#6B7280;background:#F3F4F6;padding:2px 8px;border-radius:4px">Pesos per Dollar</span>
        ${isUSD && !allRatesSet ? '<span style="font-size:10px;color:#DC2626;font-weight:600">Set all rates to view USD values</span>' : ''}
      </div><div style="display:flex;gap:12px;flex-wrap:wrap">`;
    dataYears.forEach(yr => {
      const rate = _mxOvRates[String(yr)] || '';
      const hasRate = rate > 0;
      const bc = isUSD && !hasRate ? '#DC2626' : (hasRate ? '#16A34A' : '#E5E7EB');
      html += `<div style="display:flex;flex-direction:column;gap:2px"><label style="font-size:10px;font-weight:700;color:#6B7280;text-transform:uppercase">FY${yr}</label>
        <input type="number" step="0.01" min="0" placeholder="e.g. 17.05" value="${rate}" onchange="window.OverviewMainPage.saveMxOvRate(${yr},this.value)"
          style="width:100px;padding:6px 8px;border:2px solid ${bc};border-radius:6px;font-size:12px;font-weight:600;text-align:center;${hasRate?'background:#F0FDF4':''}"></div>`;
    });
    html += `</div></div>`;

    // ── P&L KPIs + Charts ────────────────────────────────────────────
    if (pnlData) {
      const pnlByKey = {};
      (pnlData.rows || []).forEach(r => { pnlByKey[r.key] = r; });
      function pv(key, yr) { return (pnlByKey[key] && pnlByKey[key][String(yr)]) || 0; }
      const years = pnlData.years;
      const rows = years.map(yr => ({
        yr, rev: pv('revenue',yr), gross: pv('gross_profit',yr), cogs: pv('total_cogs',yr),
        opex: pv('opex',yr), ebitda: pv('ebitda',yr), net: pv('net_income',yr),
      }));
      rows.forEach(r => {
        r.grossPct = r.rev ? (r.gross/r.rev*100) : 0;
        r.cogsPct = r.rev ? (r.cogs/r.rev*100) : 0;
        r.opexPct = r.rev ? (r.opex/r.rev*100) : 0;
        r.ebitdaPct = r.rev ? (r.ebitda/r.rev*100) : 0;
        r.netPct = r.rev ? (r.net/r.rev*100) : 0;
      });
      const lat = rows[rows.length-1]||{};
      const pri = rows.length>=2 ? rows[rows.length-2] : null;
      function d(c,p){if(!p||p===0)return '';const ch=c-p;const pc=(ch/Math.abs(p)*100).toFixed(1);return `<span class="kpi-delta ${ch>=0?'up':'down'}">${ch>=0?'▲':'▼'} ${ch>=0?'+':''}${pc}%</span>`;}

      html += `<div class="kpi-row">
        <div class="kpi-card blue"><div class="kpi-label">Revenue (${lat.yr}) ${cLabel}</div><div class="kpi-value">${fmtC(lat.rev,lat.yr)}</div>${pri?d(lat.rev,pri.rev):''}</div>
        <div class="kpi-card green"><div class="kpi-label">Gross Margin</div><div class="kpi-value">${lat.grossPct.toFixed(1)}%</div>${pri?`<div class="kpi-sub">Prior: ${pri.grossPct.toFixed(1)}%</div>`:''}</div>
        <div class="kpi-card yellow"><div class="kpi-label">EBITDA (${cLabel})</div><div class="kpi-value">${fmtC(lat.ebitda,lat.yr)}</div>${pri?d(lat.ebitda,pri.ebitda):''}</div>
        <div class="kpi-card navy"><div class="kpi-label">Net Income (${cLabel})</div><div class="kpi-value">${fmtC(lat.net,lat.yr)}</div>${pri?d(lat.net,pri.net):''}</div>
      </div>`;

      // Charts
      html += `<div class="chart-row two-col">
        <div class="chart-card"><div class="chart-title">Revenue per Year (${cLabel})</div><div class="chart-container" id="chartOvMxRev" style="height:220px"></div></div>
        <div class="chart-card"><div class="chart-title">Sales Growth % (YoY)</div><div class="chart-container" id="chartOvMxGrowth" style="height:220px"></div></div>
      </div>
      <div class="chart-row two-col">
        <div class="chart-card"><div class="chart-title">Net Income per Year (${cLabel})</div><div class="chart-container" id="chartOvMxNet" style="height:220px"></div></div>
        <div class="chart-card"><div class="chart-title">Net Income as % of Sales</div><div class="chart-container" id="chartOvMxNetPct" style="height:220px"></div></div>
      </div>
      <div class="chart-row two-col">
        <div class="chart-card"><div class="chart-title">COGS as % of Sales</div><div class="chart-container" id="chartOvMxCogsPct" style="height:220px"></div></div>
        <div class="chart-card"><div class="chart-title">OPEX as % of Sales</div><div class="chart-container" id="chartOvMxOpexPct" style="height:220px"></div></div>
      </div>`;

      // P&L table
      html += `<div class="table-card" style="margin-bottom:20px"><div class="table-header"><div class="table-header-title">QHE Mexico — P&L Summary (${cLabel})</div></div>
        <div class="table-wrap"><table><thead><tr><th style="text-align:left">Metric</th>${years.map(y=>`<th style="text-align:right">${y}</th>`).join('')}</tr></thead><tbody>`;
      [{ l:'Revenue',k:'rev',b:true },{ l:'COGS',k:'cogs' },{ l:'Gross Profit',k:'gross',b:true },{ l:'OPEX',k:'opex' },{ l:'EBITDA',k:'ebitda',b:true },{ l:'Net Income',k:'net',b:true }].forEach(m => {
        html += `<tr style="${m.b?'font-weight:700;border-top:2px solid #E5E7EB':''}"><td style="padding:6px 12px;font-weight:600">${m.l}</td>${rows.map(r=>`<td style="text-align:right;padding:6px 12px">${fmtC(r[m.k],r.yr)}</td>`).join('')}</tr>`;
      });
      html += `</tbody></table></div></div>`;

      // Render P&L charts after innerHTML
      area.innerHTML = html + _buildPayrollAndAr(payrollData, arData, isUSD, cv, fmtC, cLabel);

      const cc = { responsive:true, displayModeBar:false };
      const mg = { t:25, b:30, l:60, r:10 };
      const hy = { showticklabels:false, showgrid:false, zeroline:false };

      const revEl = document.getElementById('chartOvMxRev');
      if (revEl && typeof Plotly !== 'undefined') {
        const rvs = rows.map(r => isUSD ? (cv(r.rev,r.yr)||0) : r.rev);
        Plotly.newPlot(revEl,[{x:years.map(String),y:rvs,type:'bar',marker:{color:'#16A34A'},text:rvs.map(v=>fmt(v)),textposition:'outside',cliponaxis:false,textfont:{size:10,color:'#374151'}}],{margin:mg,yaxis:hy,showlegend:false},cc);
      }
      const grEl = document.getElementById('chartOvMxGrowth');
      if (grEl && typeof Plotly !== 'undefined') {
        const gv=[]; for(let i=1;i<rows.length;i++){const p=rows[i-1].rev||1;gv.push({yr:rows[i].yr,v:+((rows[i].rev-p)/Math.abs(p)*100).toFixed(1)});}
        if(gv.length) Plotly.newPlot(grEl,[{x:gv.map(g=>String(g.yr)),y:gv.map(g=>g.v),type:'scatter',mode:'lines+markers+text',line:{color:'#16A34A',width:2.5},marker:{color:gv.map(g=>g.v>=0?'#16A34A':'#DC2626'),size:8},text:gv.map(g=>(g.v>=0?'+':'')+g.v+'%'),textposition:'top center',cliponaxis:false,textfont:{size:11,color:'#374151'}}],{margin:mg,yaxis:hy,showlegend:false},cc);
      }
      const neEl = document.getElementById('chartOvMxNet');
      if (neEl && typeof Plotly !== 'undefined') {
        const nvs = rows.map(r => isUSD ? (cv(r.net,r.yr)||0) : r.net);
        Plotly.newPlot(neEl,[{x:years.map(String),y:nvs,type:'bar',marker:{color:nvs.map(v=>v>=0?'#16A34A':'#DC2626')},text:nvs.map(v=>fmt(v)),textposition:'outside',cliponaxis:false,textfont:{size:10,color:'#374151'}}],{margin:mg,yaxis:hy,showlegend:false},cc);
      }
      const npEl = document.getElementById('chartOvMxNetPct');
      if (npEl && typeof Plotly !== 'undefined') {
        Plotly.newPlot(npEl,[{x:years.map(String),y:rows.map(r=>r.netPct),type:'scatter',mode:'lines+markers+text',line:{color:'#1B3A5C',width:2.5},marker:{size:7},text:rows.map(r=>r.netPct.toFixed(1)+'%'),textposition:'top center',cliponaxis:false,textfont:{size:11,color:'#374151'}}],{margin:mg,yaxis:hy,showlegend:false},cc);
      }
      const cgEl = document.getElementById('chartOvMxCogsPct');
      if (cgEl && typeof Plotly !== 'undefined') {
        Plotly.newPlot(cgEl,[{x:years.map(String),y:rows.map(r=>r.cogsPct),type:'scatter',mode:'lines+markers+text',line:{color:'#DC2626',width:2.5},marker:{size:7},text:rows.map(r=>r.cogsPct.toFixed(1)+'%'),textposition:'top center',cliponaxis:false,textfont:{size:11,color:'#374151'}}],{margin:mg,yaxis:hy,showlegend:false},cc);
      }
      const opEl = document.getElementById('chartOvMxOpexPct');
      if (opEl && typeof Plotly !== 'undefined') {
        Plotly.newPlot(opEl,[{x:years.map(String),y:rows.map(r=>r.opexPct),type:'scatter',mode:'lines+markers+text',line:{color:'#D97706',width:2.5},marker:{size:7},text:rows.map(r=>r.opexPct.toFixed(1)+'%'),textposition:'top center',cliponaxis:false,textfont:{size:11,color:'#374151'}}],{margin:mg,yaxis:hy,showlegend:false},cc);
      }
    } else {
      area.innerHTML = html + _buildPayrollAndAr(payrollData, arData, isUSD, cv, fmtC, cLabel);
    }
  }

  function _buildPayrollAndAr(payrollData, arData, isUSD, cv, fmtC, cLabel) {
    let html = '';

    if (payrollData && payrollData.yearly) {
      const py = payrollData.yearly;
      const cur = py[py.length-1]||{};
      const pri = py.length>=2 ? py[py.length-2] : null;
      function d2(c,p){if(!p||p===0)return '';const pc=((c-p)/Math.abs(p)*100).toFixed(1);return `<span class="kpi-delta ${c>=p?'up':'down'}">${c>=p?'▲':'▼'} ${c>=p?'+':''}${pc}%</span>`;}

      html += `<div style="font-size:16px;font-weight:800;color:#1E293B;margin-top:20px;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">Payroll (${cLabel})</div>`;
      html += `<div class="kpi-row">
        <div class="kpi-card blue"><div class="kpi-label">Headcount (${cur.year})</div><div class="kpi-value">${cur.headcount}</div>${pri?d2(cur.headcount,pri.headcount):''}</div>
        <div class="kpi-card green"><div class="kpi-label">Total Payroll Cost</div><div class="kpi-value">${fmtC(cur.total_cost,cur.year)}</div>${pri?d2(cur.total_cost,pri.total_cost):''}</div>
        <div class="kpi-card yellow"><div class="kpi-label">Avg Cost / Employee</div><div class="kpi-value">${fmtC(cur.avg_cost_per_emp,cur.year)}</div></div>
        <div class="kpi-card navy"><div class="kpi-label">Employer Taxes</div><div class="kpi-value">${fmtC(cur.employer_taxes,cur.year)}</div></div>
      </div>`;

      html += `<div class="table-card" style="margin-bottom:20px"><div class="table-header"><div class="table-header-title">Payroll Summary (${cLabel})</div></div>
        <div class="table-wrap"><table><thead><tr><th>Year</th><th style="text-align:right">Headcount</th><th style="text-align:right">Total Cost</th><th style="text-align:right">Avg Cost/Emp</th></tr></thead><tbody>`;
      py.forEach(yr => {
        html += `<tr><td style="font-weight:600">${yr.year}</td><td style="text-align:right">${yr.headcount}</td><td style="text-align:right">${fmtC(yr.total_cost,yr.year)}</td><td style="text-align:right">${fmtC(yr.avg_cost_per_emp,yr.year)}</td></tr>`;
      });
      html += `</tbody></table></div></div>`;
    }

    if (arData && arData.years) {
      const arYears = arData.years;
      html += `<div style="font-size:16px;font-weight:800;color:#1E293B;margin-top:20px;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">Accounts Receivable (${cLabel})</div>`;
      html += `<div class="table-card" style="margin-bottom:20px"><div class="table-header"><div class="table-header-title">Balance Sheet Summary (${cLabel})</div></div>
        <div class="table-wrap"><table><thead><tr><th style="text-align:left">Line Item</th>${arYears.map(y=>`<th style="text-align:right">Dec 31, ${y}</th>`).join('')}</tr></thead><tbody>`;
      [{k:'bancos',l:'Cash (Bancos)'},{k:'clientes',l:'AR (Clientes)',b:true},{k:'deudores_diversos',l:'Deudores Diversos'},{k:'total_ar',l:'Total Receivables',b:true},{k:'proveedores',l:'AP (Proveedores)'},{k:'total_activo',l:'Total Assets',b:true},{k:'total_pasivo',l:'Total Liabilities',b:true}].forEach(li => {
        const st = li.b ? 'font-weight:700;border-top:2px solid #E5E7EB' : '';
        html += `<tr style="${st}"><td style="padding:6px 12px;font-weight:600">${li.l}</td>${arYears.map(y=>`<td style="text-align:right;padding:6px 12px">${fmtC((arData.by_year[String(y)]||{})[li.k]||0,y)}</td>`).join('')}</tr>`;
      });
      html += `</tbody></table></div></div>`;
    }

    return html;
  }

  return { load, switchTab, switchMxOvCurrency, saveMxOvRate };
})();

window.OverviewMainPage = OverviewMainPage;
