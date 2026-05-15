/**
 * daysToInvoice.js — Days to Invoice cycle time analysis
 * Calculates days between Ship Date and TxnDate (Invoice Date).
 * Tabs: By Bill To | By Class | By Customer
 */
const DaysToInvoicePage = (() => {
  let _activeTab = 'bill_to';
  let _data = null;
  let _sortCol = 'name';
  let _sortAsc = true;
  const fmt = Charts.fmt;

  const TABS = [
    { id: 'bill_to',  label: 'By Bill To',  icon: '🏢' },
    { id: 'class',    label: 'By Class',     icon: '📂' },
    { id: 'customer', label: 'By Customer',  icon: '👤' },
  ];

  async function load() {
    const container = document.getElementById('daysToInvoiceContent');
    if (!container) return;
    container.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading Days to Invoice data...</div>';
    window.App.showSpinner();
    try {
      const res = await API.getDaysToInvoice().catch(() => null);
      _data = (res && !res.error) ? res : null;
      if (res && res.error) {
        container.innerHTML = `<div style="text-align:center;padding:40px;color:#DC2626"><div style="font-size:40px;margin-bottom:8px">⚠️</div>${res.error}</div>`;
        return;
      }
    } catch (_) {}
    finally { window.App.hideSpinner(); }
    _render();
  }

  function switchTab(t) { _activeTab = t; _sortCol = 'name'; _sortAsc = true; _render(); }

  function sort(col) {
    if (_sortCol === col) _sortAsc = !_sortAsc;
    else { _sortCol = col; _sortAsc = true; }
    _render();
  }

  function _render() {
    const container = document.getElementById('daysToInvoiceContent');
    if (!container) return;

    if (!_data) {
      container.innerHTML = `<div class="empty-state"><div class="empty-state-icon">📅</div>
        <div class="empty-state-title">No Data Available</div>
        <div class="empty-state-desc">Ensure "Cycle time Finance (1).csv" is in the Finance/TMS/ folder.</div></div>`;
      return;
    }

    const years = _data.years || [];
    let html = '';

    // Tab bar
    html += `<div style="display:flex;gap:4px;margin-bottom:16px;border-bottom:2px solid #E5E7EB;padding-bottom:0">`;
    TABS.forEach(tab => {
      const active = _activeTab === tab.id;
      html += `<button onclick="window.DaysToInvoicePage.switchTab('${tab.id}')"
        style="padding:10px 18px;font-size:12px;font-weight:${active ? '700' : '500'};color:${active ? '#2563EB' : '#6B7280'};
        background:${active ? '#EFF6FF' : 'transparent'};border:none;border-bottom:2px solid ${active ? '#2563EB' : 'transparent'};
        cursor:pointer;border-radius:6px 6px 0 0;margin-bottom:-2px;transition:all 0.15s">
        <span style="margin-right:4px">${tab.icon}</span>${tab.label}</button>`;
    });
    html += `</div>`;

    // KPI summary
    html += _renderKPIs(years);

    // Overall trend chart
    html += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">Average Days to Invoice — Trend</div><div class="chart-container" id="chartDtiTrend" style="height:280px"></div></div>
      <div class="chart-card"><div class="chart-title">Invoice Volume by Year</div><div class="chart-container" id="chartDtiVolume" style="height:280px"></div></div>
    </div>`;

    // Data table
    html += _renderTable(years);

    container.innerHTML = html;
    _renderCharts(years);
  }

  function _renderKPIs(years) {
    const overall = _data.overall || {};
    const latest = years[years.length - 1];
    const prior = years.length >= 2 ? years[years.length - 2] : null;
    const latestData = overall[latest] || {};
    const priorData = prior ? (overall[prior] || {}) : {};

    const avg = latestData.avg != null ? latestData.avg : '—';
    const count = latestData.count || 0;
    const priorAvg = priorData.avg;
    let delta = '';
    if (priorAvg != null && avg !== '—') {
      const chg = avg - priorAvg;
      const color = chg <= 0 ? '#16A34A' : '#DC2626';
      const arrow = chg <= 0 ? '▼' : '▲';
      delta = `<span style="font-size:11px;color:${color};font-weight:600;margin-left:6px">${arrow} ${Math.abs(chg).toFixed(1)} days</span>`;
    }

    // Best and worst years
    let bestYr = null, bestAvg = Infinity, worstYr = null, worstAvg = -1;
    years.forEach(yr => {
      const d = overall[yr];
      if (d && d.avg != null) {
        if (d.avg < bestAvg) { bestAvg = d.avg; bestYr = yr; }
        if (d.avg > worstAvg) { worstAvg = d.avg; worstYr = yr; }
      }
    });

    let html = `<div class="kpi-row" style="grid-template-columns:repeat(4,1fr)">
      <div class="kpi-card blue"><div class="kpi-label">Avg Days to Invoice (${latest || '—'})</div><div class="kpi-value">${avg !== '—' ? avg + ' days' : '—'}${delta}</div></div>
      <div class="kpi-card"><div class="kpi-label">Invoices Processed (${latest || '—'})</div><div class="kpi-value">${count.toLocaleString()}</div></div>
      <div class="kpi-card" style="border-top:3px solid #16A34A"><div class="kpi-label">Best Year</div><div class="kpi-value">${bestYr || '—'}</div><div class="kpi-sub">${bestAvg !== Infinity ? bestAvg + ' days avg' : ''}</div></div>
      <div class="kpi-card" style="border-top:3px solid #DC2626"><div class="kpi-label">Slowest Year</div><div class="kpi-value">${worstYr || '—'}</div><div class="kpi-sub">${worstAvg >= 0 ? worstAvg + ' days avg' : ''}</div></div>
    </div>`;
    return html;
  }

  function _renderTable(years) {
    const key = _activeTab === 'bill_to' ? 'by_bill_to' : _activeTab === 'class' ? 'by_class' : 'by_customer';
    const label = _activeTab === 'bill_to' ? 'Bill To' : _activeTab === 'class' ? 'Class' : 'Customer';
    let rows = _data[key] || [];

    // Sort
    rows = [...rows].sort((a, b) => {
      let va, vb;
      if (_sortCol === 'name') {
        va = a.name.toLowerCase(); vb = b.name.toLowerCase();
        return _sortAsc ? va.localeCompare(vb) : vb.localeCompare(va);
      } else {
        // Sort by a year column (avg days)
        va = (a.years[_sortCol] || {}).avg ?? 9999;
        vb = (b.years[_sortCol] || {}).avg ?? 9999;
        return _sortAsc ? va - vb : vb - va;
      }
    });

    const arrow = col => _sortCol === col ? (_sortAsc ? ' ▲' : ' ▼') : '';

    let html = `<div class="table-card"><div class="table-header">
      <div class="table-header-title">${TABS.find(t => t.id === _activeTab).icon} Days to Invoice — ${label} (${_data.total_processed.toLocaleString()} invoices)</div>
    </div><div class="table-wrap" style="overflow-x:auto;max-height:600px;overflow-y:auto"><table><thead><tr>
      <th style="text-align:left;min-width:200px;cursor:pointer;position:sticky;top:0;background:#1B3A5C;color:#fff;font-size:13px;font-weight:700;padding:10px 12px;z-index:1" onclick="window.DaysToInvoicePage.sort('name')">${label}${arrow('name')}</th>`;

    years.forEach(yr => {
      html += `<th style="text-align:center;min-width:140px;cursor:pointer;position:sticky;top:0;background:#1B3A5C;color:#fff;font-size:13px;font-weight:700;padding:10px 8px;z-index:1" onclick="window.DaysToInvoicePage.sort('${yr}')">${yr}${arrow(yr)}</th>`;
    });
    html += `</tr></thead><tbody>`;

    rows.forEach(row => {
      html += `<tr><td style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:300px" title="${row.name}">${row.name}</td>`;
      years.forEach(yr => {
        const d = row.years[yr];
        if (d) {
          const color = d.avg <= 3 ? '#16A34A' : d.avg <= 7 ? '#D97706' : '#DC2626';
          html += `<td style="text-align:center">
            <div style="font-weight:700;color:${color}">${d.avg} days</div>
            <div style="font-size:9px;color:#9CA3AF">${d.count} inv · ${d.min}-${d.max}d range</div>
          </td>`;
        } else {
          html += `<td style="text-align:center;color:#D1D5DB">—</td>`;
        }
      });
      html += `</tr>`;
    });

    html += `</tbody></table></div></div>`;
    return html;
  }

  function _renderCharts(years) {
    const cc = { responsive: true, displayModeBar: false };
    const mg = { t: 20, b: 40, l: 50, r: 10 };
    const overall = _data.overall || {};

    // Trend chart
    const trendEl = document.getElementById('chartDtiTrend');
    if (trendEl && typeof Plotly !== 'undefined') {
      const avgs = years.map(yr => (overall[yr] || {}).avg || 0);
      Plotly.newPlot(trendEl, [{
        x: years, y: avgs, type: 'scatter', mode: 'lines+markers+text',
        line: { color: '#2563EB', width: 3 },
        marker: { size: 8, color: '#2563EB' },
        text: avgs.map(v => v + 'd'), textposition: 'top center',
        textfont: { size: 10, color: '#374151' },
      }], {
        margin: mg, yaxis: { title: 'Avg Days', showgrid: true, gridcolor: '#F3F4F6' },
        xaxis: { type: 'category' }, showlegend: false,
      }, cc);
    }

    // Volume chart
    const volEl = document.getElementById('chartDtiVolume');
    if (volEl && typeof Plotly !== 'undefined') {
      const counts = years.map(yr => (overall[yr] || {}).count || 0);
      Plotly.newPlot(volEl, [{
        x: years, y: counts, type: 'bar',
        marker: { color: years.map((_, i) => ['#2563EB', '#7C3AED', '#0891B2', '#D97706', '#16A34A', '#DC2626', '#6366F1'][i % 7]) },
        text: counts.map(v => v.toLocaleString()), textposition: 'outside',
        textfont: { size: 10, color: '#374151' },
      }], {
        margin: mg, yaxis: { showticklabels: false, showgrid: false, zeroline: false },
        xaxis: { type: 'category' }, showlegend: false,
      }, cc);
    }
  }

  return { load, switchTab, sort };
})();

window.DaysToInvoicePage = DaysToInvoicePage;
