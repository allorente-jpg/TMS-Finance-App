/**
 * businessVolumes.js — Volume Summary section
 * Comprehensive volume analysis from TMST Volumes CSV with multiple breakdowns.
 */
const BusinessVolumesPage = (() => {
  let _data = null;
  const fmtN = v => v != null ? v.toLocaleString() : '—';
  const fmtK = v => { if (v >= 1e6) return (v/1e6).toFixed(1)+'M'; if (v >= 1e3) return (v/1e3).toFixed(1)+'K'; return v.toLocaleString(); };
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  async function load() {
    MonthFilter.render('mfVolSummary', () => { load(); });
    const container = document.getElementById('businessVolumesContent');
    if (!container) return;
    container.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading volume data...</div>';
    window.App.showSpinner();
    try {
      const res = await API.getBusinessVolumes(MonthFilter.getSelected('mfVolSummary')).catch(() => null);
      _data = (res && !res.error) ? res : null;
      if (res && res.error) {
        container.innerHTML = `<div style="text-align:center;padding:40px;color:#DC2626">${res.error}</div>`;
        return;
      }
    } catch (_) {}
    finally { window.App.hideSpinner(); }
    _render();
  }

  function _render() {
    const container = document.getElementById('businessVolumesContent');
    if (!container || !_data) return;

    const years = _data.years || [];
    const yearly = _data.yearly || [];
    const latest = yearly[yearly.length - 1] || {};
    const prior = yearly.length >= 2 ? yearly[yearly.length - 2] : null;

    let html = '';

    // KPIs
    const delta = (cur, pri) => {
      if (!pri) return '';
      const pct = pri ? ((cur - pri) / pri * 100).toFixed(1) : 0;
      const c = cur >= pri ? '#16A34A' : '#DC2626';
      return `<span style="font-size:10px;color:${c};font-weight:600">${cur >= pri ? '▲' : '▼'} ${Math.abs(pct)}%</span>`;
    };

    html += `<div class="kpi-row" style="grid-template-columns:repeat(5,1fr)">
      <div class="kpi-card blue"><div class="kpi-label">Unique Orders (${latest.year||''})</div><div class="kpi-value">${fmtN(latest.orders)}</div>${prior ? delta(latest.orders, prior.orders) : ''}</div>
      <div class="kpi-card" style="border-top:3px solid #7C3AED"><div class="kpi-label">Total Pieces</div><div class="kpi-value">${fmtK(latest.pieces)}</div>${prior ? delta(latest.pieces, prior.pieces) : ''}</div>
      <div class="kpi-card" style="border-top:3px solid #D97706"><div class="kpi-label">Total Weight</div><div class="kpi-value">${fmtK(Math.round(latest.wgtlb))} lbs</div></div>
      <div class="kpi-card" style="border-top:3px solid #059669"><div class="kpi-label">Service Lines</div><div class="kpi-value">${fmtN(latest.shipments)}</div></div>
      <div class="kpi-card" style="border-top:3px solid #DC2626"><div class="kpi-label">Total Rows</div><div class="kpi-value">${fmtN(_data.total_rows)}</div></div>
    </div>`;

    // Monthly trend for latest year
    html += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">Monthly Orders — ${_data.latest_year}</div><div class="chart-container" id="chartVolMonthly" style="height:280px"></div></div>
      <div class="chart-card"><div class="chart-title">Unique Orders by Year</div><div class="chart-container" id="chartVolYearly" style="height:280px"></div></div>
    </div>`;

    // By Class — charts + table
    html += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">Pieces by Class — % Share</div><div class="chart-container" id="chartClassPct" style="height:300px"></div></div>
      <div class="chart-card"><div class="chart-title">Pieces by Class</div><div class="chart-container" id="chartClassPieces" style="height:300px"></div></div>
    </div>`;
    html += _section('by_class', '📂 By Class', years);

    // By Service Type — charts + table
    html += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">Pieces by Service Type — % Share</div><div class="chart-container" id="chartTypePct" style="height:300px"></div></div>
      <div class="chart-card"><div class="chart-title">Pieces by Service Type</div><div class="chart-container" id="chartTypePieces" style="height:300px"></div></div>
    </div>`;
    html += _section('by_type', '🔄 By Service Type', years);

    // By Origin (from)
    html += _section('by_from', '📤 By Origin (From)', years);

    // By Destination (to)
    html += _section('by_to', '📥 By Destination (To)', years);

    // By Billing Customer
    html += _section('by_customer', '🏢 By Billing Customer', years);

    // By Consignee
    html += _section('by_consignee', '👤 By Consignee', years);

    // By Country
    html += _section('by_country', '🌍 By Consignee Country', years);

    container.innerHTML = html;
    _renderCharts(years, yearly);
    _renderBreakdownCharts(years);
  }

  function _section(dataKey, title, years) {
    const section = _data[dataKey];
    if (!section) return '';
    const keys = section.keys || [];
    const data = section.data || {};
    const latest = years[years.length - 1];

    // Sort by latest year orders descending
    const sorted = [...keys].sort((a, b) => {
      const aOrd = ((data[a] || []).find(y => y.year === latest) || {}).orders || 0;
      const bOrd = ((data[b] || []).find(y => y.year === latest) || {}).orders || 0;
      return bOrd - aOrd;
    });

    let html = `<div class="table-card"><div class="table-header"><div class="table-header-title">${title} (${keys.length})</div></div>
      <div class="table-wrap" style="max-height:500px;overflow-y:auto"><table><thead><tr>
        <th style="text-align:left;background:#1B3A5C;color:#fff;padding:8px 12px;font-size:11px;font-weight:700;position:sticky;top:0;z-index:1">${title.split('By ')[1] || 'Name'}</th>`;
    years.forEach(yr => {
      html += `<th style="text-align:right;background:#1B3A5C;color:#fff;padding:8px 6px;font-size:11px;font-weight:700;position:sticky;top:0;z-index:1" colspan="2">${yr}<div style="display:flex;justify-content:space-around;font-size:8px;opacity:0.7;margin-top:2px"><span>Orders</span><span>Pieces</span></div></th>`;
    });
    html += `</tr></thead><tbody>`;

    let oTotals = {}, pTotals = {};
    years.forEach(yr => { oTotals[yr] = 0; pTotals[yr] = 0; });

    sorted.forEach(key => {
      html += `<tr><td style="padding:6px 12px;font-weight:600;font-size:11px;white-space:nowrap;max-width:200px;overflow:hidden;text-overflow:ellipsis" title="${key}">${key}</td>`;
      years.forEach(yr => {
        const yd = (data[key] || []).find(y => y.year === yr) || {};
        const o = yd.orders || 0;
        const p = yd.pieces || 0;
        oTotals[yr] += o;
        pTotals[yr] += p;
        html += `<td style="text-align:right;padding:6px 4px;font-size:10px;border-left:1px solid #F3F4F6">${fmtN(o)}</td>`;
        html += `<td style="text-align:right;padding:6px 4px;font-size:10px">${fmtK(p)}</td>`;
      });
      html += `</tr>`;
    });

    html += `<tr style="font-weight:700;border-top:2px solid #374151"><td style="padding:6px 12px">Total</td>`;
    years.forEach(yr => {
      html += `<td style="text-align:right;padding:6px 4px;font-size:10px;border-left:1px solid #E5E7EB">${fmtN(oTotals[yr])}</td>`;
      html += `<td style="text-align:right;padding:6px 4px;font-size:10px">${fmtK(pTotals[yr])}</td>`;
    });
    html += `</tr></tbody></table></div></div>`;
    return html;
  }

  function _renderCharts(years, yearly) {
    const cc = { responsive: true, displayModeBar: false };
    const mg = { t: 30, b: 40, l: 50, r: 10 };

    // Monthly trend
    const mEl = document.getElementById('chartVolMonthly');
    if (mEl && typeof Plotly !== 'undefined') {
      const monthly = _data.monthly || [];
      const mOrders = monthly.map(m => m.orders);
      const mPieces = monthly.map(m => m.pieces);
      Plotly.newPlot(mEl, [
        { x: MONTHS, y: mOrders, name: 'Orders', type: 'bar', marker: { color: '#2563EB' },
          text: mOrders.map(v => fmtK(v)), textposition: 'outside', cliponaxis: false, textfont: { size: 9, color: '#374151' } },
        { x: MONTHS, y: mPieces, name: 'Pieces', type: 'scatter', mode: 'lines+markers+text', yaxis: 'y2',
          line: { color: '#16A34A', width: 2 }, marker: { size: 6 },
          text: mPieces.map(v => fmtK(v)), textposition: 'bottom center', textfont: { size: 9, color: '#16A34A' } },
      ], {
        margin: mg, xaxis: { type: 'category' },
        yaxis: { showticklabels: false, showgrid: false, zeroline: false, title: '' },
        yaxis2: { showticklabels: false, showgrid: false, zeroline: false, overlaying: 'y', side: 'right' },
        legend: { orientation: 'h', y: -0.15, font: { size: 10 } },
      }, cc);
    }

    // Yearly orders bar
    const yEl = document.getElementById('chartVolYearly');
    if (yEl && typeof Plotly !== 'undefined') {
      const yrs = years.map(String);
      const orders = yearly.map(y => y.orders);
      const pieces = yearly.map(y => y.pieces);
      Plotly.newPlot(yEl, [
        { x: yrs, y: orders, name: 'Orders', type: 'bar', marker: { color: '#2563EB' },
          text: orders.map(v => fmtK(v)), textposition: 'outside', cliponaxis: false, textfont: { size: 10, color: '#374151' } },
        { x: yrs, y: pieces, name: 'Pieces', type: 'scatter', mode: 'lines+markers+text', yaxis: 'y2',
          line: { color: '#16A34A', width: 2.5 }, marker: { size: 7 },
          text: pieces.map(v => fmtK(v)), textposition: 'bottom center', textfont: { size: 9, color: '#16A34A' } },
      ], {
        margin: mg, xaxis: { type: 'category' },
        yaxis: { showticklabels: false, showgrid: false, zeroline: false },
        yaxis2: { showticklabels: false, showgrid: false, zeroline: false, overlaying: 'y', side: 'right' },
        legend: { orientation: 'h', y: -0.15, font: { size: 10 } },
      }, cc);
    }
  }

  const BREAKDOWN_COLORS = [
    '#2563EB','#DC2626','#16A34A','#D97706','#7C3AED','#0891B2','#EA580C',
    '#6366F1','#DB2777','#059669','#1B3A5C','#9333EA','#CA8A04','#4F46E5',
    '#BE185D','#6B7280',
  ];

  function _renderBreakdownCharts(years) {
    const cc = { responsive: true, displayModeBar: false };
    const mg = { t: 30, b: 40, l: 50, r: 10 };
    const yrs = years.map(String);

    // Helper: build stacked bar traces from a section
    function _stackedTraces(sectionKey, field) {
      const section = _data[sectionKey];
      if (!section) return [];
      const keys = section.keys || [];
      const data = section.data || {};
      const latest = years[years.length - 1];
      // Sort by latest year descending
      const sorted = [...keys].sort((a, b) => {
        const aV = ((data[a] || []).find(y => y.year === latest) || {})[field] || 0;
        const bV = ((data[b] || []).find(y => y.year === latest) || {})[field] || 0;
        return bV - aV;
      });
      return sorted.map((key, i) => {
        const vals = years.map(yr => ((data[key] || []).find(y => y.year === yr) || {})[field] || 0);
        return {
          x: yrs, y: vals, name: key, type: 'bar',
          marker: { color: BREAKDOWN_COLORS[i % BREAKDOWN_COLORS.length] },
          text: vals.map(v => v > 0 ? fmtK(v) : ''),
          textposition: 'inside', insidetextanchor: 'middle',
          textfont: { size: 9, color: '#fff' },
        };
      });
    }

    // Helper: build 100% stacked bar traces
    function _pctTraces(sectionKey, field) {
      const section = _data[sectionKey];
      if (!section) return [];
      const keys = section.keys || [];
      const data = section.data || {};
      const latest = years[years.length - 1];
      const sorted = [...keys].sort((a, b) => {
        const aV = ((data[a] || []).find(y => y.year === latest) || {})[field] || 0;
        const bV = ((data[b] || []).find(y => y.year === latest) || {})[field] || 0;
        return bV - aV;
      });
      // Compute totals per year
      const totals = {};
      years.forEach(yr => {
        totals[yr] = keys.reduce((s, k) => s + (((data[k] || []).find(y => y.year === yr) || {})[field] || 0), 0);
      });
      return sorted.map((key, i) => {
        const vals = years.map(yr => {
          const v = ((data[key] || []).find(y => y.year === yr) || {})[field] || 0;
          return totals[yr] ? Math.round(v / totals[yr] * 1000) / 10 : 0;
        });
        return {
          x: yrs, y: vals, name: key, type: 'bar',
          marker: { color: BREAKDOWN_COLORS[i % BREAKDOWN_COLORS.length] },
          text: vals.map(v => v > 0 ? v.toFixed(1) + '%' : ''),
          textposition: 'inside', insidetextanchor: 'middle',
          textfont: { size: 9, color: '#fff' },
        };
      });
    }

    const stackLayout = { barmode: 'stack', margin: mg, xaxis: { type: 'category' },
      yaxis: { showticklabels: false, showgrid: false, zeroline: false },
      legend: { orientation: 'h', y: -0.18, font: { size: 9 } } };

    const pctLayout = { barmode: 'stack', margin: mg, xaxis: { type: 'category' },
      yaxis: { showticklabels: false, showgrid: false, zeroline: false, range: [0, 100] },
      legend: { orientation: 'h', y: -0.18, font: { size: 9 } } };

    // Class — % share
    const elClassPct = document.getElementById('chartClassPct');
    if (elClassPct && typeof Plotly !== 'undefined') {
      Plotly.newPlot(elClassPct, _pctTraces('by_class', 'pieces'), pctLayout, cc);
    }

    // Class — pieces
    const elClassPcs = document.getElementById('chartClassPieces');
    if (elClassPcs && typeof Plotly !== 'undefined') {
      const traces = _stackedTraces('by_class', 'pieces');
      // Add totals on top
      const section = _data.by_class;
      if (section) {
        const totals = years.map(yr =>
          section.keys.reduce((s, k) => s + (((section.data[k] || []).find(y => y.year === yr) || {}).pieces || 0), 0)
        );
        traces.push({
          x: yrs, y: totals, type: 'scatter', mode: 'text',
          text: totals.map(v => fmtK(v)), textposition: 'top center',
          textfont: { size: 10, color: '#1E293B' }, showlegend: false, hoverinfo: 'skip',
        });
      }
      Plotly.newPlot(elClassPcs, traces, stackLayout, cc);
    }

    // Service Type — % share
    const elTypePct = document.getElementById('chartTypePct');
    if (elTypePct && typeof Plotly !== 'undefined') {
      Plotly.newPlot(elTypePct, _pctTraces('by_type', 'pieces'), pctLayout, cc);
    }

    // Service Type — pieces
    const elTypePcs = document.getElementById('chartTypePieces');
    if (elTypePcs && typeof Plotly !== 'undefined') {
      const traces = _stackedTraces('by_type', 'pieces');
      const section = _data.by_type;
      if (section) {
        const totals = years.map(yr =>
          section.keys.reduce((s, k) => s + (((section.data[k] || []).find(y => y.year === yr) || {}).pieces || 0), 0)
        );
        traces.push({
          x: yrs, y: totals, type: 'scatter', mode: 'text',
          text: totals.map(v => fmtK(v)), textposition: 'top center',
          textfont: { size: 10, color: '#1E293B' }, showlegend: false, hoverinfo: 'skip',
        });
      }
      Plotly.newPlot(elTypePcs, traces, stackLayout, cc);
    }
  }

  return { load };
})();

window.BusinessVolumesPage = BusinessVolumesPage;
