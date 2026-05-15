/**
 * salesBreakdown.js — Sales Breakdown tabbed page
 * Tabs: Consolidated Sales | TMS Sales | Landstar Sales | QHE Mex Sales
 */
const SalesBreakdownPage = (() => {
  let _activeTab = 'consolidated';
  const fmt = Charts.fmt;

  const TABS = [
    { id: 'consolidated', label: 'Consolidated Sales', icon: '📊' },
    { id: 'tms',          label: 'TMS Sales',          icon: '💰' },
    { id: 'landstar',     label: 'Landstar Sales',     icon: '🚛' },
    { id: 'qhemex',       label: 'QHE Mex Sales',      icon: '🇲🇽' },
  ];

  async function load() {
    MonthFilter.render('mfSalesBreakdown', async () => { try { await _loadActiveTab(); } catch(e) { console.error('SalesBreakdown month filter error:', e); } });
    _renderTabs();
    await _loadActiveTab();
  }

  function switchTab(tabId) {
    _activeTab = tabId;
    _renderTabs();
    _loadActiveTab();
  }

  function _renderTabs() {
    const container = document.getElementById('salesBreakdownContent');
    if (!container) return;

    // Only render tabs bar if not already present, or update active state
    let tabBar = document.getElementById('sbTabBar');
    if (!tabBar) {
      tabBar = document.createElement('div');
      tabBar.id = 'sbTabBar';
      tabBar.className = 'strat-year-tabs';
      tabBar.style.marginBottom = '18px';
      container.prepend(tabBar);
    }

    tabBar.innerHTML = TABS.map(t =>
      `<button class="strat-year-tab${t.id === _activeTab ? ' active' : ''}"
        onclick="window.SalesBreakdownPage.switchTab('${t.id}')">
        <span class="strat-year-num">${t.icon}</span>
        <span class="strat-year-label">${t.label}</span>
      </button>`
    ).join('');

    // Ensure content area exists
    let contentArea = document.getElementById('sbContentArea');
    if (!contentArea) {
      contentArea = document.createElement('div');
      contentArea.id = 'sbContentArea';
      container.appendChild(contentArea);
    }
  }

  async function _loadActiveTab() {
    const area = document.getElementById('sbContentArea');
    if (!area) return;

    // Toggle filter visibility
    const tmsFilters = document.getElementById('sbTmsFilters');
    const landstarFilters = document.getElementById('sbLandstarFilters');
    if (tmsFilters) tmsFilters.style.display = _activeTab === 'tms' ? '' : 'none';
    if (landstarFilters) landstarFilters.style.display = _activeTab === 'landstar' ? '' : 'none';

    if (_activeTab === 'consolidated') {
      await _loadConsolidated(area);
    } else if (_activeTab === 'tms') {
      // Inject TMS sales content shell, then let SalesPage render into it
      area.innerHTML = `
        <div class="empty-state" id="salesEmpty">
          <div class="empty-state-icon">💰</div>
          <div class="empty-state-title">No data loaded</div>
          <div class="empty-state-desc">Upload your QuickBooks CSV files to view the sales breakdown.</div>
          <button class="empty-state-btn" onclick="window.App.openFileDialog()">Upload CSV Files</button>
        </div>
        <div id="salesDashboard" style="display:none">
          <div style="font-size:18px;font-weight:800;color:#1E293B;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">Revenue by Customer</div>
          <div class="chart-row two-col">
            <div class="chart-card"><div class="chart-title">Revenue by Customer</div><div class="chart-container" id="chartCustomerBar" style="height:240px"></div></div>
            <div class="chart-card"><div class="chart-title">Customer Mix %</div><div class="chart-container" id="chartDellLob" style="height:240px"></div></div>
          </div>
          <div class="table-card">
            <div class="table-header"><div class="table-header-title">Revenue by Customer</div></div>
            <div class="table-wrap"><table id="salesTable"><thead id="salesTableHead"></thead><tbody id="salesTableBody"></tbody></table></div>
          </div>
          <div id="lobSection" style="display:none">
            <div style="font-size:18px;font-weight:800;color:#1E293B;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">Revenue by Main LOB</div>
            <div class="chart-row two-col">
              <div class="chart-card"><div class="chart-title">Revenue by Main LOB</div><div class="chart-container" id="chartMainLob" style="height:240px"></div></div>
              <div class="chart-card"><div class="chart-title">Revenue by Sub LOB (Top 10)</div><div class="chart-container" id="chartSubLob" style="height:240px"></div></div>
            </div>
            <div class="table-card">
              <div class="table-header"><div class="table-header-title">Revenue by Main LOB</div></div>
              <div class="table-wrap"><table id="mainLobTable"><thead id="mainLobTableHead"></thead><tbody id="mainLobTableBody"></tbody></table></div>
            </div>
            <div style="font-size:18px;font-weight:800;color:#1E293B;margin-top:24px;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">Revenue by Sub LOB</div>
            <div id="subLobChangesPanel"></div>
            <div class="table-card">
              <div class="table-header"><div class="table-header-title">Revenue by Sub LOB</div></div>
              <div class="table-wrap"><table id="subLobTable"><thead id="subLobTableHead"></thead><tbody id="subLobTableBody"></tbody></table></div>
            </div>
          </div>
        </div>`;
      // Point filter containers for SalesPage
      _mirrorFilter('salesYearFilter', 'sbTmsYearFilter');
      _mirrorFilter('salesQuarterFilter', 'sbTmsQuarterFilter');
      _mirrorFilter('salesMonthFilter', 'sbTmsMonthFilter');
      await SalesPage.load();
    } else if (_activeTab === 'landstar') {
      area.innerHTML = `
        <div class="empty-state" id="salesLandstarEmpty">
          <div class="empty-state-icon">🚛</div>
          <div class="empty-state-title">No Landstar data loaded</div>
          <div class="empty-state-desc">Upload the Landstar Commission Review CSV to view the breakdown.</div>
          <button class="empty-state-btn" onclick="window.SalesLandstarPage.uploadFile()">Upload Commission CSV</button>
        </div>
        <div id="salesLandstarDashboard" style="display:none">
          <div class="kpi-row" id="landstarKpiRow"></div>
          <div class="table-card" style="margin-bottom:20px">
            <div class="table-header"><div class="table-header-title">Annual Summary</div></div>
            <div class="table-wrap"><table id="landstarSummaryTable"><thead id="landstarSummaryHead"></thead><tbody id="landstarSummaryBody"></tbody></table></div>
          </div>
          <div style="font-size:18px;font-weight:800;color:#1E293B;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">Revenue by Customer (Bill To)</div>
          <div class="chart-row two-col">
            <div class="chart-card"><div class="chart-title">Gross Revenue by Customer</div><div class="chart-container" id="chartLandstarCustomer" style="height:260px"></div></div>
            <div class="chart-card"><div class="chart-title">Customer Mix %</div><div class="chart-container" id="chartLandstarCustomerMix" style="height:260px"></div></div>
          </div>
          <div class="table-card">
            <div class="table-header"><div class="table-header-title">Revenue by Customer</div></div>
            <div class="table-wrap"><table id="landstarCustomerTable"><thead id="landstarCustomerHead"></thead><tbody id="landstarCustomerBody"></tbody></table></div>
          </div>
          <div style="font-size:18px;font-weight:800;color:#1E293B;margin-top:24px;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">Commission Analysis</div>
          <div class="chart-row two-col">
            <div class="chart-card"><div class="chart-title">Commission Revenue by Year</div><div class="chart-container" id="chartLandstarCommission" style="height:260px"></div></div>
            <div class="chart-card"><div class="chart-title">Average Commission Rate by Year</div><div class="chart-container" id="chartLandstarRate" style="height:260px"></div></div>
          </div>
          <div class="table-card">
            <div class="table-header"><div class="table-header-title">Top 5 Customers by Agent Commission</div></div>
            <div class="table-wrap"><table id="landstarTopCommTable"><thead id="landstarTopCommHead"></thead><tbody id="landstarTopCommBody"></tbody></table></div>
          </div>
          <div class="table-card">
            <div class="table-header"><div class="table-header-title">Top 5 Customers by Shipments</div></div>
            <div class="table-wrap"><table id="landstarTopShipmentsTable"><thead id="landstarTopShipmentsHead"></thead><tbody id="landstarTopShipmentsBody"></tbody></table></div>
          </div>
          <div class="table-card">
            <div class="table-header"><div class="table-header-title">Commission Detail by Customer</div></div>
            <div class="table-wrap"><table id="landstarCommissionTable"><thead id="landstarCommissionHead"></thead><tbody id="landstarCommissionBody"></tbody></table></div>
          </div>
        </div>`;
      _mirrorFilter('landstarYearFilter', 'sbLandstarYearFilter');
      await SalesLandstarPage.load();
    } else if (_activeTab === 'qhemex') {
      await _loadQheMexSales(area);
    }
  }

  async function _loadConsolidated(area) {
    area.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading consolidated data...</div>';
    window.App.showSpinner();

    let tmsData = null;
    let landstarData = null;
    let mxPnlData = null;
    let mxRates = {};

    try {
      const [tmsResult, landstarResult, mxPnlResult, ratesResult] = await Promise.all([
        API.getSales(MonthFilter.getSelected('mfSalesBreakdown')).catch(() => null),
        API.getLandstarData().catch(() => null),
        API.getQheMexPnl().catch(() => null),
        API.getMxnExchangeRates().catch(() => ({})),
      ]);
      if (tmsResult && !tmsResult.error) tmsData = tmsResult;
      if (landstarResult && !landstarResult.error) landstarData = landstarResult;
      if (mxPnlResult && !mxPnlResult.error) mxPnlData = mxPnlResult;
      mxRates = ratesResult || {};
    } catch (_) { /* ignore */ }
    finally { window.App.hideSpinner(); }

    if (!tmsData && !landstarData && !mxPnlData) {
      area.innerHTML = `<div class="empty-state">
        <div class="empty-state-icon">📊</div>
        <div class="empty-state-title">No data available</div>
        <div class="empty-state-desc">Upload QuickBooks files (TMS Sales), Landstar data, or QHE Mex RESULTADOS PDFs first.</div>
      </div>`;
      return;
    }

    // Get QHE Mex revenue by year (converted MXN→USD)
    const mxPnlByKey = {};
    if (mxPnlData) (mxPnlData.rows || []).forEach(r => { mxPnlByKey[r.key] = r; });
    function mxRev(yr) {
      const raw = (mxPnlByKey['revenue'] && mxPnlByKey['revenue'][String(yr)]) || 0;
      if (!raw) return 0;
      const rate = mxRates[String(yr)];
      return (rate && rate > 0) ? raw / rate : 0;
    }

    // Collect all years
    const yearSet = new Set();
    if (tmsData) tmsData.years.forEach(y => yearSet.add(y));
    if (landstarData) landstarData.years.forEach(y => yearSet.add(y));
    if (mxPnlData) mxPnlData.years.forEach(y => yearSet.add(y));
    const years = [...yearSet].sort();

    // Check for missing MXN rates
    const mxMissingRates = mxPnlData ? mxPnlData.years.filter(yr => !mxRates[String(yr)] || mxRates[String(yr)] <= 0) : [];

    // Build per-year totals
    const rows = [];
    years.forEach(yr => {
      let tmsRev = 0;
      if (tmsData) {
        (tmsData.concentration_table || []).forEach(r => { tmsRev += (r[String(yr)] || 0); });
      }
      const ld = landstarData ? (landstarData[String(yr)] || {}) : {};
      const landstarRev = ld.total_gross || 0;
      const landstarComm = ld.total_commission || 0;
      const landstarNet = ld.total_net || 0;
      const landstarAgent = ld.total_agent || 0;
      const qheMexRev = mxRev(yr);
      rows.push({ yr, tmsRev, landstarRev, landstarComm, landstarNet, landstarAgent, qheMexRev, combined: tmsRev + landstarRev + qheMexRev });
    });

    const latestRow = rows[rows.length - 1] || {};
    const priorRow = rows.length >= 2 ? rows[rows.length - 2] : null;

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
    if (mxMissingRates.length && mxPnlData) {
      html += `<div style="background:#FEF3C7;border:1px solid #F59E0B;border-radius:8px;padding:10px 16px;margin-bottom:14px;display:flex;align-items:center;gap:8px">
        <span style="font-size:16px">⚠️</span><div><div style="font-size:12px;font-weight:700;color:#92400E">QHE Mex exchange rates missing for: ${mxMissingRates.join(', ')}</div>
        <div style="font-size:11px;color:#92400E">QHE Mex revenue excluded for those years. Set rates in QHE Mex Sales tab.</div></div></div>`;
    }
    html += `<div style="display:inline-block;padding:3px 10px;border-radius:5px;background:#EFF6FF;color:#2563EB;font-size:10px;font-weight:600;margin-bottom:12px">Consolidated: TMS + Landstar + QHE Mex (USD)</div>`;

    // KPI cards
    html += `<div class="kpi-row" style="grid-template-columns:repeat(5,1fr)">
      <div class="kpi-card blue">
        <div class="kpi-label">Combined Revenue (${latestRow.yr})</div>
        <div class="kpi-value">${fmt(latestRow.combined)}</div>
        ${priorRow ? delta(latestRow.combined, priorRow.combined) : ''}
      </div>
      <div class="kpi-card green">
        <div class="kpi-label">TMS Revenue</div>
        <div class="kpi-value">${fmt(latestRow.tmsRev)}</div>
        ${priorRow ? delta(latestRow.tmsRev, priorRow.tmsRev) : ''}
      </div>
      <div class="kpi-card yellow">
        <div class="kpi-label">Landstar Gross Revenue</div>
        <div class="kpi-value">${fmt(latestRow.landstarRev)}</div>
        ${priorRow ? delta(latestRow.landstarRev, priorRow.landstarRev) : ''}
      </div>
      <div class="kpi-card" style="border-top:3px solid #16A34A">
        <div class="kpi-label">QHE Mex Revenue (USD)</div>
        <div class="kpi-value">${fmt(latestRow.qheMexRev)}</div>
        ${priorRow ? delta(latestRow.qheMexRev, priorRow.qheMexRev) : ''}
      </div>
      <div class="kpi-card navy">
        <div class="kpi-label">Landstar Commission</div>
        <div class="kpi-value">${fmt(latestRow.landstarComm)}</div>
        ${priorRow ? delta(latestRow.landstarComm, priorRow.landstarComm) : ''}
      </div>
    </div>`;

    // Annual Summary Table
    html += `<div class="table-card" style="margin-top:16px;margin-bottom:20px">
      <div class="table-header"><div class="table-header-title">Annual Summary — Consolidated</div></div>
      <div class="table-wrap"><table><thead><tr>
        <th style="text-align:left;min-width:180px">Metric</th>
        ${years.map(y => `<th style="text-align:right;min-width:110px">${y}</th>`).join('')}
      </tr></thead><tbody>`;

    const metrics = [
      { label: 'TMS Revenue',            key: 'tmsRev' },
      { label: 'Landstar Gross Revenue',  key: 'landstarRev' },
      { label: 'QHE Mex Revenue (USD)',   key: 'qheMexRev' },
      { label: 'Combined Revenue',        key: 'combined', bold: true },
    ];

    metrics.forEach(m => {
      html += `<tr${m.bold ? ' style="font-weight:700;border-top:2px solid #E5E7EB"' : ''}>
        <td style="font-weight:600">${m.label}</td>
        ${rows.map(r => `<td style="text-align:right">${fmt(r[m.key] || 0)}</td>`).join('')}
      </tr>`;
    });

    html += `</tbody></table></div></div>`;

    // Revenue mix chart container
    html += `<div style="font-size:18px;font-weight:800;color:#1E293B;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">Revenue by Source</div>`;
    html += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">Combined Revenue by Year</div><div class="chart-container" id="chartConsolidatedBar" style="height:280px"></div></div>
      <div class="chart-card"><div class="chart-title">Revenue Mix — ${latestRow.yr}</div><div class="chart-container" id="chartConsolidatedPie" style="height:280px"></div></div>
    </div>`;

    // Revenue by source table with bars
    html += `<div class="table-card">
      <div class="table-header"><div class="table-header-title">Revenue by Source</div></div>
      <div class="table-wrap"><table><thead><tr>
        <th style="min-width:160px">Source</th>
        ${years.map(y => `<th class="right" style="min-width:100px">${y}</th><th style="min-width:120px">${y} %</th>`).join('')}
      </tr></thead><tbody>`;

    const sources = [
      { label: 'TMS', key: 'tmsRev', color: '#2563EB' },
      { label: 'Landstar', key: 'landstarRev', color: '#D97706' },
      { label: 'QHE Mex', key: 'qheMexRev', color: '#16A34A' },
    ];
    sources.forEach(s => {
      html += `<tr><td class="label-cell"><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${s.color};margin-right:6px"></span>${s.label}</td>`;
      rows.forEach(r => {
        const pct = r.combined ? (r[s.key] / r.combined * 100) : 0;
        html += `<td class="right">${fmt(r[s.key])}</td>`;
        html += `<td><div style="display:flex;align-items:center;gap:6px">
          <div style="flex:1;background:#F3F4F6;border-radius:3px;height:14px;overflow:hidden">
            <div style="width:${Math.min(pct, 100)}%;height:100%;background:${s.color};border-radius:3px"></div>
          </div>
          <span style="font-size:11px;color:#6B7280;min-width:40px;text-align:right">${pct.toFixed(1)}%</span>
        </div></td>`;
      });
      html += `</tr>`;
    });

    // Total row
    html += `<tr style="font-weight:700;border-top:2px solid var(--border)"><td class="label-cell">Total</td>`;
    rows.forEach(r => {
      html += `<td class="right">${fmt(r.combined)}</td><td style="text-align:right;font-size:11px;padding-right:4px">100.0%</td>`;
    });
    html += `</tr></tbody></table></div></div>`;

    area.innerHTML = html;

    // Render Plotly charts
    _renderConsolidatedCharts(rows, years, latestRow);
  }

  function _renderConsolidatedCharts(rows, years, latestRow) {
    const barEl = document.getElementById('chartConsolidatedBar');
    const pieEl = document.getElementById('chartConsolidatedPie');

    if (barEl && typeof Plotly !== 'undefined') {
      const sbTmsVals = rows.map(r => r.tmsRev);
      const sbLsVals = rows.map(r => r.landstarRev);
      const sbMxVals = rows.map(r => r.qheMexRev);
      Plotly.newPlot(barEl, [
        { x: years, y: sbTmsVals, name: 'TMS', type: 'bar', marker: { color: '#2563EB' }, text: sbTmsVals.map(v => Charts.fmt(v)), textposition: 'inside', textfont: { size: 10, color: '#fff' }, insidetextanchor: 'middle' },
        { x: years, y: sbLsVals, name: 'Landstar', type: 'bar', marker: { color: '#D97706' }, text: sbLsVals.map(v => Charts.fmt(v)), textposition: 'inside', textfont: { size: 10, color: '#fff' }, insidetextanchor: 'middle' },
        { x: years, y: sbMxVals, name: 'QHE Mex', type: 'bar', marker: { color: '#16A34A' }, text: sbMxVals.map(v => Charts.fmt(v)), textposition: 'inside', textfont: { size: 10, color: '#fff' }, insidetextanchor: 'middle' },
      ], {
        barmode: 'stack',
        margin: { t: 10, b: 40, l: 60, r: 10 },
        legend: { orientation: 'h', y: -0.15 },
        yaxis: { showticklabels: false, showgrid: false, zeroline: false },
      }, { responsive: true, displayModeBar: false });
    }

    if (pieEl && typeof Plotly !== 'undefined') {
      Plotly.newPlot(pieEl, [{
        labels: ['TMS', 'Landstar', 'QHE Mex'],
        values: [latestRow.tmsRev, latestRow.landstarRev, latestRow.qheMexRev],
        type: 'pie',
        marker: { colors: ['#2563EB', '#D97706', '#16A34A'] },
        hole: 0.45,
        textinfo: 'label+percent',
        textposition: 'outside', cliponaxis: false,
      }], {
        margin: { t: 10, b: 10, l: 10, r: 10 },
        showlegend: false,
      }, { responsive: true, displayModeBar: false });
    }
  }

  function _extractSheets() {
    const area = document.getElementById('sbContentArea');
    if (!area) return null;
    const tables = area.querySelectorAll('table');
    if (!tables.length) return null;

    const sheets = [];
    tables.forEach((table, ti) => {
      const card = table.closest('.table-card');
      const titleEl = card ? card.querySelector('.table-header-title') : null;
      const name = (titleEl ? titleEl.textContent.trim() : `Table ${ti + 1}`).substring(0, 31);

      const headers = [];
      const thead = table.querySelector('thead');
      if (thead) {
        thead.querySelectorAll('th').forEach(th => headers.push(th.textContent.trim()));
      }

      const rows = [];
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
          rows.push(cells);
        });
      }

      sheets.push({ name, headers, rows });
    });
    return sheets;
  }

  async function _doExport(ext) {
    const sheets = _extractSheets();
    if (!sheets) {
      window.App.showToast('No data to export');
      return;
    }
    const tabLabel = TABS.find(t => t.id === _activeTab)?.label || 'Sales';
    const filename = `${tabLabel.replace(/\s+/g, '_')}_Export.${ext}`;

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

  async function exportCSV() { await _doExport('xlsx'); }
  async function exportExcel() { await _doExport('xlsx'); }

  function _mirrorFilter(sourceId, targetId) {
    const source = document.getElementById(sourceId);
    const target = document.getElementById(targetId);
    if (source && target) {
      target.innerHTML = source.innerHTML;
      target.style.display = source.style.display;
    }
  }

  // ─── QHE Mex Sales (from RESULTADOS PDFs) ──────────────────────────────
  let _mxSalesCurrency = 'MXN';
  let _mxSalesRates = {};
  let _mxSalesPnlData = null;

  async function _loadQheMexSales(area) {
    area.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading QHE Mexico sales...</div>';
    window.App.showSpinner();
    try {
      const [pnlRes, ratesRes] = await Promise.all([
        API.getQheMexPnl().catch(() => null),
        API.getMxnExchangeRates().catch(() => ({})),
      ]);
      if (pnlRes && !pnlRes.error) _mxSalesPnlData = pnlRes;
      _mxSalesRates = ratesRes || {};
    } catch (_) {}
    finally { window.App.hideSpinner(); }
    if (!_mxSalesPnlData) {
      area.innerHTML = `<div class="empty-state"><div class="empty-state-icon">🇲🇽</div><div class="empty-state-title">No QHE Mexico Sales Data</div><div class="empty-state-desc">RESULTADOS PDF files (2020-2025) not found.</div></div>`;
      return;
    }
    _renderQheMexSales(area);
  }

  function _switchMxSalesCurrency(mode) {
    _mxSalesCurrency = mode;
    const area = document.getElementById('sbContentArea');
    if (area && _mxSalesPnlData) _renderQheMexSales(area);
  }
  async function _saveMxSalesRate(year, value) {
    const rate = parseFloat(value);
    if (isNaN(rate) || rate <= 0) delete _mxSalesRates[String(year)];
    else _mxSalesRates[String(year)] = rate;
    await API.saveMxnExchangeRates(_mxSalesRates);
    if (_mxSalesCurrency === 'USD') { const area = document.getElementById('sbContentArea'); if (area && _mxSalesPnlData) _renderQheMexSales(area); }
  }

  function _renderQheMexSales(area) {
    const pnlData = _mxSalesPnlData;
    const pnlByKey = {};
    (pnlData.rows || []).forEach(r => { pnlByKey[r.key] = r; });
    function pv(key, yr) { return (pnlByKey[key] && pnlByKey[key][String(yr)]) || 0; }
    const isUSD = _mxSalesCurrency === 'USD';
    const cLabel = isUSD ? 'USD' : 'MXN';
    function cv(val, yr) { if (!isUSD || !val) return val; const rate = _mxSalesRates[String(yr)]; return (rate && rate > 0) ? val / rate : null; }
    function fmtC(val, yr) { if (isUSD) { const c = cv(val, yr); return c == null ? '<span style="color:#DC2626">N/A</span>' : fmt(c); } return fmt(val); }
    const allRatesSet = !isUSD || pnlData.years.every(y => _mxSalesRates[String(y)] > 0);

    const years = pnlData.years;
    const rows = years.map(yr => ({
      yr, revenue: pv('revenue',yr), cogs: pv('total_cogs',yr), cogs_original: pv('cogs_original',yr),
      cogs_from_venta: pv('cogs_from_venta',yr), gross_profit: pv('gross_profit',yr),
      opex: pv('opex',yr), ebitda: pv('ebitda',yr), net_income: pv('net_income',yr),
    }));
    const latest = rows[rows.length-1]||{};
    const prior = rows.length>=2 ? rows[rows.length-2] : null;
    function delta(c,p){if(!p||p===0)return '';const ch=c-p;const pc=(ch/Math.abs(p)*100).toFixed(1);return `<span class="kpi-delta ${ch>=0?'up':'down'}">${ch>=0?'▲':'▼'} ${ch>=0?'+':''}${pc}%</span>`;}

    let html = '';

    // Currency toggle
    const mxnAct = !isUSD ? 'background:#16A34A;color:#fff;border-color:#16A34A' : 'background:#fff;color:#374151;border-color:#E5E7EB';
    const usdAct = isUSD ? 'background:#2563EB;color:#fff;border-color:#2563EB' : 'background:#fff;color:#374151;border-color:#E5E7EB';
    html += `<div style="display:flex;align-items:center;gap:16px;margin-bottom:16px;flex-wrap:wrap">
      <div style="display:flex;align-items:center;gap:0">
        <button onclick="window.SalesBreakdownPage.switchMxSalesCurrency('MXN')" style="padding:8px 16px;border:2px solid;border-radius:8px 0 0 8px;font-size:12px;font-weight:700;cursor:pointer;${mxnAct}">🇲🇽 MXN Pesos</button>
        <button onclick="window.SalesBreakdownPage.switchMxSalesCurrency('USD')" style="padding:8px 16px;border:2px solid;border-radius:0 8px 8px 0;font-size:12px;font-weight:700;cursor:pointer;margin-left:-2px;${usdAct}">🇺🇸 USD Dollars</button>
      </div>
      <div style="font-size:11px;color:#6B7280">Source: RESULTADOS 2020-2025 PDFs</div>
    </div>`;

    // Exchange rate panel
    html += `<div style="background:${isUSD?'#EFF6FF':'#F9FAFB'};border:${isUSD?'2px solid #2563EB':'1px solid #E5E7EB'};border-radius:10px;padding:14px 18px;margin-bottom:16px">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
        <span style="font-size:13px;font-weight:700;color:${isUSD?'#1D4ED8':'#374151'}">MXN/USD Exchange Rates</span>
        <span style="font-size:10px;color:#6B7280;background:#F3F4F6;padding:2px 8px;border-radius:4px">Pesos per Dollar</span>
        ${isUSD && !allRatesSet ? '<span style="font-size:10px;color:#DC2626;font-weight:600">Set all rates to view USD values</span>' : ''}
      </div><div style="display:flex;gap:12px;flex-wrap:wrap">`;
    years.forEach(yr => {
      const rate = _mxSalesRates[String(yr)] || '';
      const hasRate = rate > 0;
      const bc = isUSD && !hasRate ? '#DC2626' : (hasRate ? '#16A34A' : '#E5E7EB');
      html += `<div style="display:flex;flex-direction:column;gap:2px"><label style="font-size:10px;font-weight:700;color:#6B7280;text-transform:uppercase">FY${yr}</label>
        <input type="number" step="0.01" min="0" placeholder="e.g. 17.05" value="${rate}" onchange="window.SalesBreakdownPage.saveMxSalesRate(${yr},this.value)"
          style="width:100px;padding:6px 8px;border:2px solid ${bc};border-radius:6px;font-size:12px;font-weight:600;text-align:center;${hasRate?'background:#F0FDF4':''}"></div>`;
    });
    html += `</div></div>`;

    // KPI cards
    html += `<div class="kpi-row">
      <div class="kpi-card blue"><div class="kpi-label">Revenue (${latest.yr}) ${cLabel}</div><div class="kpi-value">${fmtC(latest.revenue,latest.yr)}</div>${prior?delta(latest.revenue,prior.revenue):''}</div>
      <div class="kpi-card green"><div class="kpi-label">Gross Profit</div><div class="kpi-value">${fmtC(latest.gross_profit,latest.yr)}</div>${prior?delta(latest.gross_profit,prior.gross_profit):''}<div class="kpi-sub">${latest.revenue?(latest.gross_profit/latest.revenue*100).toFixed(1):0}% margin</div></div>
      <div class="kpi-card yellow"><div class="kpi-label">COGS</div><div class="kpi-value">${fmtC(latest.cogs,latest.yr)}</div>${prior?delta(latest.cogs,prior.cogs):''}</div>
      <div class="kpi-card navy"><div class="kpi-label">Net Income</div><div class="kpi-value">${fmtC(latest.net_income,latest.yr)}</div>${prior?delta(latest.net_income,prior.net_income):''}</div>
    </div>`;

    // Charts
    html += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">Revenue per Year (${cLabel})</div><div class="chart-container" id="chartMxSalesRev" style="height:260px"></div></div>
      <div class="chart-card"><div class="chart-title">Revenue Growth % (YoY)</div><div class="chart-container" id="chartMxSalesGrowth" style="height:260px"></div></div>
    </div><div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">Revenue vs COGS vs OPEX (${cLabel})</div><div class="chart-container" id="chartMxSalesBreakdown" style="height:260px"></div></div>
      <div class="chart-card"><div class="chart-title">Gross Margin % Trend</div><div class="chart-container" id="chartMxSalesMargin" style="height:260px"></div></div>
    </div>`;

    // Table
    html += `<div class="table-card" style="margin-bottom:20px"><div class="table-header"><div class="table-header-title">QHE Mexico — Revenue & Profitability (${cLabel})</div></div>
      <div class="table-wrap"><table><thead><tr><th style="text-align:left">Metric</th>${years.map(y=>`<th style="text-align:right">${y}</th>`).join('')}</tr></thead><tbody>`;
    [{l:'Revenue (Ventas)',k:'revenue',b:true},{l:'COGS (Total)',k:'cogs'},{l:'  Costo de Ventas (original)',k:'cogs_original'},{l:'  Gastos de Venta → COGS (reclass)',k:'cogs_from_venta'},{l:'Gross Profit',k:'gross_profit',b:true},{l:'OPEX',k:'opex'},{l:'EBITDA',k:'ebitda',b:true},{l:'Net Income',k:'net_income',b:true}].forEach(tr => {
      const st=tr.b?'font-weight:700;border-top:2px solid #E5E7EB':'';const ind=tr.l.startsWith('  ')?'padding-left:20px;color:#6B7280':'font-weight:600';
      html+=`<tr style="${st}"><td style="padding:8px 12px;${ind}">${tr.l.trim()}</td>`;
      rows.forEach(r=>{html+=`<td style="text-align:right;padding:8px 12px">${fmtC(r[tr.k]||0,r.yr)}</td>`;});
      html+=`</tr>`;
    });
    html+=`<tr style="border-top:2px solid #E5E7EB;background:#F8FAFC"><td style="padding:8px 12px;font-weight:600;color:#6B7280">Gross Margin %</td>`;
    rows.forEach(r=>{html+=`<td style="text-align:right;padding:8px 12px;color:#6B7280">${r.revenue?(r.gross_profit/r.revenue*100).toFixed(1):0}%</td>`;});
    html+=`</tr><tr style="background:#F8FAFC"><td style="padding:8px 12px;font-weight:600;color:#6B7280">Net Margin %</td>`;
    rows.forEach(r=>{html+=`<td style="text-align:right;padding:8px 12px;color:#6B7280">${r.revenue?(r.net_income/r.revenue*100).toFixed(1):0}%</td>`;});
    html+=`</tr></tbody></table></div></div>`;

    area.innerHTML = html;

    // Charts
    if (typeof Plotly !== 'undefined') {
      const cc={responsive:true,displayModeBar:false},mg={t:25,b:40,l:60,r:10},hy={showticklabels:false,showgrid:false,zeroline:false};
      const yrs=years.map(String);
      const rvs=rows.map(r=>isUSD?(cv(r.revenue,r.yr)||0):r.revenue);
      const cgs=rows.map(r=>isUSD?(cv(r.cogs,r.yr)||0):r.cogs);
      const ops=rows.map(r=>isUSD?(cv(r.opex,r.yr)||0):r.opex);

      const revEl=document.getElementById('chartMxSalesRev');
      if(revEl) Plotly.newPlot(revEl,[{x:yrs,y:rvs,type:'bar',marker:{color:'#16A34A'},text:rvs.map(v=>fmt(v)),textposition:'outside',cliponaxis:false,textfont:{size:10,color:'#374151'}}],{margin:mg,yaxis:hy,showlegend:false},cc);

      const grEl=document.getElementById('chartMxSalesGrowth');
      if(grEl&&rows.length>=2){const gv=[];for(let i=1;i<rows.length;i++){const p=rows[i-1].revenue||1;gv.push({yr:rows[i].yr,v:+((rows[i].revenue-p)/Math.abs(p)*100).toFixed(1)});}
        Plotly.newPlot(grEl,[{x:gv.map(g=>String(g.yr)),y:gv.map(g=>g.v),type:'scatter',mode:'lines+markers+text',line:{color:'#16A34A',width:2.5},marker:{color:gv.map(g=>g.v>=0?'#16A34A':'#DC2626'),size:8},text:gv.map(g=>(g.v>=0?'+':'')+g.v+'%'),textposition:'top center',cliponaxis:false,textfont:{size:11,color:'#374151'}}],{margin:mg,yaxis:hy,showlegend:false},cc);}

      const bkEl=document.getElementById('chartMxSalesBreakdown');
      if(bkEl) Plotly.newPlot(bkEl,[{x:yrs,y:rvs,name:'Revenue',type:'bar',marker:{color:'#16A34A'}},{x:yrs,y:cgs,name:'COGS',type:'bar',marker:{color:'#DC2626'}},{x:yrs,y:ops,name:'OPEX',type:'bar',marker:{color:'#D97706'}}],{barmode:'group',margin:mg,yaxis:hy,legend:{orientation:'h',y:-0.15,font:{size:10}}},cc);

      const gmEl=document.getElementById('chartMxSalesMargin');
      if(gmEl){const gmV=rows.map(r=>r.revenue?(r.gross_profit/r.revenue*100):0);Plotly.newPlot(gmEl,[{x:yrs,y:gmV,type:'scatter',mode:'lines+markers+text',line:{color:'#2563EB',width:2.5},marker:{size:7},text:gmV.map(v=>v.toFixed(1)+'%'),textposition:'top center',cliponaxis:false,textfont:{size:11,color:'#374151'}}],{margin:mg,yaxis:hy,showlegend:false},cc);}
    }
  }

  return { load, switchTab, exportCSV, exportExcel, switchMxSalesCurrency: _switchMxSalesCurrency, saveMxSalesRate: _saveMxSalesRate };
})();

window.SalesBreakdownPage = SalesBreakdownPage;
