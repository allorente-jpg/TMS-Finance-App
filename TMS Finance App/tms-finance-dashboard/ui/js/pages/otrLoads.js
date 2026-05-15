/**
 * otrLoads.js — OTR Loads section
 * Tabs: DELL Co20 (1DD+CCA+DAO) | DELL Mexico (DMX)
 * Filters OTR, US Distribution, Foreign Distribution service types.
 */
const OtrLoadsPage = (() => {
  let _data = null;
  let _activeTab = 'co20';
  const fmtN = v => v != null ? v.toLocaleString() : '—';
  const fmtK = v => { if (v >= 1e6) return (v/1e6).toFixed(1)+'M'; if (v >= 1e3) return (v/1e3).toFixed(1)+'K'; return v.toLocaleString(); };

  const STYLE = {
    'Laptops':     { color: '#2563EB', icon: '💻' },
    'Desktops':    { color: '#7C3AED', icon: '🖥️' },
    'Monitors':    { color: '#D97706', icon: '🖵' },
    'Servers':     { color: '#DC2626', icon: '🗄️' },
    'Accessories': { color: '#6B7280', icon: '🔌' },
  };
  function _s(c) { return STYLE[c] || { color: '#059669', icon: '📦' }; }

  const TABS = [
    { id: 'co20', label: 'DELL Co20', icon: '🏭', classes: ['1DD'] },
    { id: 'dmx', label: 'DELL Mexico', icon: '🇲🇽', classes: ['DMX'] },
  ];

  async function load() {
    MonthFilter.render('mfOtrLoads', () => { _loadData(); });
    const container = document.getElementById('otrLoadsContent');
    if (!container) return;
    _renderTabBar(container);
    await _loadData();
  }

  function switchTab(t) { _activeTab = t; const c = document.getElementById('otrLoadsContent'); if (c) _renderTabBar(c); _loadData(); }

  function _renderTabBar(container) {
    let bar = document.getElementById('otrTabBar');
    if (!bar) { bar = document.createElement('div'); bar.id = 'otrTabBar'; bar.style.marginBottom = '16px'; container.prepend(bar); }
    bar.innerHTML = `<div style="display:flex;gap:4px;border-bottom:2px solid #E5E7EB;padding-bottom:0">${
      TABS.map(t => {
        const a = _activeTab === t.id;
        return `<button onclick="window.OtrLoadsPage.switchTab('${t.id}')" style="display:flex;align-items:center;gap:6px;padding:10px 20px;border:none;border-bottom:3px solid ${a?'#2563EB':'transparent'};background:${a?'#EFF6FF':'transparent'};cursor:pointer;font-family:inherit;font-size:13px;font-weight:${a?'700':'500'};color:${a?'#2563EB':'#6B7280'};margin-bottom:-2px;border-radius:8px 8px 0 0"><span>${t.icon}</span> ${t.label}</button>`;
      }).join('')}</div>`;
  }

  async function _loadData() {
    let area = document.getElementById('otrArea');
    const container = document.getElementById('otrLoadsContent');
    if (!area) { area = document.createElement('div'); area.id = 'otrArea'; container.appendChild(area); }
    area.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading OTR data...</div>';
    window.App.showSpinner();
    try {
      const tab = TABS.find(t => t.id === _activeTab);
      const res = await API.getOtrLoads(tab.classes, MonthFilter.getSelected('mfOtrLoads')).catch(() => null);
      _data = (res && !res.error) ? res : null;
      if (res && res.error) { area.innerHTML = `<div style="text-align:center;padding:40px;color:#DC2626">${res.error}</div>`; return; }
    } catch (_) {}
    finally { window.App.hideSpinner(); }
    _render();
  }

  function _render() {
    const area = document.getElementById('otrArea');
    if (!area || !_data) return;
    const years = _data.years || [], categories = _data.categories || [], byCat = _data.by_category || {};
    const latest = years[years.length - 1], prior = years.length >= 2 ? years[years.length - 2] : latest;
    const tab = TABS.find(t => t.id === _activeTab);
    let html = '';

    // KPIs — total orders/pieces by year
    let gO = 0, gP = 0;
    categories.forEach(cat => {
      const yd = (byCat[cat] || []).find(y => y.year === latest) || {};
      gO += yd.orders || 0; gP += yd.pieces || 0;
    });
    let priorO = 0;
    if (prior !== latest) categories.forEach(cat => { priorO += ((byCat[cat] || []).find(y => y.year === prior) || {}).orders || 0; });
    let deltaHtml = '';
    if (priorO) { const ch = ((gO - priorO) / priorO * 100).toFixed(1); deltaHtml = `<span style="font-size:10px;color:${gO >= priorO ? '#16A34A' : '#DC2626'};font-weight:600">${gO >= priorO ? '▲' : '▼'} ${Math.abs(ch)}%</span>`; }

    const unitLabel = _activeTab === 'co20' ? 'Loads' : 'Orders';
    html += `<div class="kpi-row" style="grid-template-columns:repeat(4,1fr)">
      <div class="kpi-card blue"><div class="kpi-label">Unique OTR ${unitLabel} (${latest})</div><div class="kpi-value">${fmtN(gO)}</div><div class="kpi-sub">${deltaHtml}</div></div>
      <div class="kpi-card" style="border-top:3px solid #7C3AED"><div class="kpi-label">Total Pieces (${latest})</div><div class="kpi-value">${fmtK(gP)}</div></div>
      <div class="kpi-card" style="border-top:3px solid #D97706"><div class="kpi-label">OTR Rows Processed</div><div class="kpi-value">${fmtN(_data.total_rows)}</div></div>
      <div class="kpi-card" style="border-top:3px solid #059669"><div class="kpi-label">Classes</div><div class="kpi-value">${tab.classes.join(', ')}</div><div class="kpi-sub">${tab.label}</div></div>
    </div>`;

    // By Origin (from) — charts + table
    // Consolidate origins: show only specific ones per tab, group rest as "Other"
    let fromKeys = _data.from_keys || [];
    let byFrom = _data.by_from || {};
    const _SHOW_MAP = {
      co20: ['FG3', '3PA', '3 EP'],
      dmx: ['FG3', 'FOXCONN'],
    };
    if (fromKeys.length) {
      const _SHOW = _SHOW_MAP[_activeTab] || [];
      const _SHOW_UPPER = _SHOW.map(s => s.toUpperCase());
      const _match = k => _SHOW_UPPER.some(s => k.toUpperCase() === s || k.toUpperCase().startsWith(s));
      const keptKeys = fromKeys.filter(k => _match(k));

      if (_activeTab === 'co20') {
        // Co20: show only matched origins, no "Other"
        fromKeys = keptKeys;
      } else {
        // DMX: show matched + group rest as "Other"
        const otherKeys = fromKeys.filter(k => !_match(k));
        if (otherKeys.length) {
          const otherYearly = years.map(yr => ({
            year: yr,
            orders: otherKeys.reduce((s, k) => s + (((byFrom[k] || []).find(y => y.year === yr) || {}).orders || 0), 0),
          }));
          byFrom = { ...byFrom, 'Other': otherYearly };
          fromKeys = [...keptKeys, 'Other'];
        } else {
          fromKeys = keptKeys;
        }
      }
    }
    if (fromKeys.length) {
      html += `<div style="font-size:16px;font-weight:800;color:#1E293B;margin-top:24px;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">📤 OTR Loads by Origin</div>`;
      html += `<div class="chart-row two-col">
        <div class="chart-card"><div class="chart-title">Origin % Share by Year</div><div class="chart-container" id="chartFromPct" style="height:350px"></div></div>
        <div class="chart-card"><div class="chart-title">${unitLabel} by Origin</div><div class="chart-container" id="chartFromOrders" style="height:350px"></div></div>
      </div>`;

      // From table
      const fromSorted = [...fromKeys].sort((a, b) => {
        const aO = ((byFrom[a] || []).find(y => y.year === latest) || {}).orders || 0;
        const bO = ((byFrom[b] || []).find(y => y.year === latest) || {}).orders || 0;
        return bO - aO;
      });
      html += `<div class="table-card"><div class="table-header"><div class="table-header-title">📤 OTR Unique ${unitLabel} by Origin — All Years (${fromKeys.length} origins)</div></div>
        <div class="table-wrap" style="max-height:500px;overflow-y:auto"><table><thead><tr>
          <th style="text-align:left;background:#1B3A5C;color:#fff;padding:8px 12px;font-size:11px;font-weight:700;position:sticky;top:0;z-index:1">Origin (From)</th>`;
      years.forEach(yr => {
        html += `<th style="text-align:right;background:#1B3A5C;color:#fff;padding:8px 6px;font-size:11px;font-weight:700;position:sticky;top:0;z-index:1" colspan="2">${yr}<div style="display:flex;justify-content:space-around;font-size:8px;opacity:0.7;margin-top:2px"><span>${unitLabel}</span><span>%</span></div></th>`;
      });
      html += `</tr></thead><tbody>`;

      // Compute totals per year
      const fromTotals = {};
      years.forEach(yr => { fromTotals[yr] = fromKeys.reduce((s, k) => s + (((byFrom[k] || []).find(y => y.year === yr) || {}).orders || 0), 0); });

      fromSorted.forEach(key => {
        html += `<tr><td style="padding:6px 12px;font-weight:600;font-size:11px;white-space:nowrap;max-width:250px;overflow:hidden;text-overflow:ellipsis" title="${key}">${key}</td>`;
        years.forEach(yr => {
          const o = ((byFrom[key] || []).find(y => y.year === yr) || {}).orders || 0;
          const pct = fromTotals[yr] ? (o / fromTotals[yr] * 100).toFixed(1) : '0.0';
          html += `<td style="text-align:right;padding:6px 4px;font-size:10px;border-left:1px solid #F3F4F6">${fmtN(o)}</td>`;
          html += `<td style="text-align:right;padding:6px 4px;font-size:10px;color:#6B7280">${pct}%</td>`;
        });
        html += `</tr>`;
      });

      html += `<tr style="font-weight:700;border-top:2px solid #374151"><td style="padding:6px 12px">Total</td>`;
      years.forEach(yr => {
        html += `<td style="text-align:right;padding:6px 4px;font-size:10px;border-left:1px solid #E5E7EB">${fmtN(fromTotals[yr])}</td>`;
        html += `<td style="text-align:right;padding:6px 4px;font-size:10px">100%</td>`;
      });
      html += `</tr></tbody></table></div></div>`;
    }

    area.innerHTML = html;
    _renderFromCharts(years, fromKeys, byFrom, latest);
  }




  function _renderFromCharts(years, fromKeys, byFrom, latest) {
    if (!fromKeys || !fromKeys.length) return;
    const cc = { responsive: true, displayModeBar: false };
    const mg = { t: 30, b: 60, l: 50, r: 10 };
    const yrs = years.map(String);
    const COLORS = ['#2563EB','#DC2626','#16A34A','#D97706','#7C3AED','#0891B2','#EA580C','#6366F1','#DB2777','#059669','#1B3A5C','#9333EA','#CA8A04','#4F46E5','#BE185D','#6B7280'];

    // Top 10 origins by latest year
    const ranked = fromKeys.map(k => ({ k, o: ((byFrom[k]||[]).find(y=>y.year===latest)||{}).orders||0 })).sort((a,b) => b.o - a.o);
    const top = ranked.slice(0, 10).map(r => r.k);
    const rest = ranked.slice(10).map(r => r.k);

    // Totals per year
    const totals = {};
    years.forEach(yr => { totals[yr] = fromKeys.reduce((s, k) => s + (((byFrom[k]||[]).find(y=>y.year===yr)||{}).orders||0), 0); });

    // % share chart
    const elPct = document.getElementById('chartFromPct');
    if (elPct && typeof Plotly !== 'undefined') {
      const traces = top.map((k, i) => {
        const vals = years.map(yr => {
          const o = ((byFrom[k]||[]).find(y=>y.year===yr)||{}).orders||0;
          return totals[yr] ? Math.round(o/totals[yr]*1000)/10 : 0;
        });
        return { x: yrs, y: vals, name: k, type: 'bar', marker: { color: COLORS[i % COLORS.length] },
          text: vals.map(v => v > 0 ? v.toFixed(1)+'%' : ''), textposition: 'inside', insidetextanchor: 'middle',
          textfont: { size: 8, color: '#fff' } };
      });
      if (rest.length) {
        const vals = years.map(yr => {
          const o = rest.reduce((s, k) => s + (((byFrom[k]||[]).find(y=>y.year===yr)||{}).orders||0), 0);
          return totals[yr] ? Math.round(o/totals[yr]*1000)/10 : 0;
        });
        traces.push({ x: yrs, y: vals, name: 'Other ('+rest.length+')', type: 'bar', marker: { color: '#D1D5DB' },
          text: vals.map(v => v > 0 ? v.toFixed(1)+'%' : ''), textposition: 'inside', insidetextanchor: 'middle',
          textfont: { size: 8, color: '#374151' } });
      }
      Plotly.newPlot(elPct, traces, { barmode: 'stack', margin: mg, xaxis: { type: 'category' },
        yaxis: { showticklabels: false, showgrid: false, zeroline: false, range: [0, 100] },
        legend: { orientation: 'h', y: -0.2, font: { size: 8 } } }, cc);
    }

    // Orders stacked chart
    const elOrd = document.getElementById('chartFromOrders');
    if (elOrd && typeof Plotly !== 'undefined') {
      const traces = top.map((k, i) => {
        const vals = years.map(yr => ((byFrom[k]||[]).find(y=>y.year===yr)||{}).orders||0);
        return { x: yrs, y: vals, name: k, type: 'bar', marker: { color: COLORS[i % COLORS.length] },
          text: vals.map(v => v > 0 ? fmtK(v) : ''), textposition: 'inside', insidetextanchor: 'middle',
          textfont: { size: 8, color: '#fff' } };
      });
      if (rest.length) {
        const vals = years.map(yr => rest.reduce((s, k) => s + (((byFrom[k]||[]).find(y=>y.year===yr)||{}).orders||0), 0));
        traces.push({ x: yrs, y: vals, name: 'Other ('+rest.length+')', type: 'bar', marker: { color: '#D1D5DB' },
          text: vals.map(v => v > 0 ? fmtK(v) : ''), textposition: 'inside', insidetextanchor: 'middle',
          textfont: { size: 8, color: '#374151' } });
      }
      // Totals on top
      const totVals = years.map(yr => totals[yr]);
      traces.push({ x: yrs, y: totVals, type: 'scatter', mode: 'text', text: totVals.map(v => fmtK(v)),
        textposition: 'top center', textfont: { size: 10, color: '#1E293B' }, showlegend: false, hoverinfo: 'skip' });
      Plotly.newPlot(elOrd, traces, { barmode: 'stack', margin: mg, xaxis: { type: 'category' },
        yaxis: { showticklabels: false, showgrid: false, zeroline: false },
        legend: { orientation: 'h', y: -0.2, font: { size: 8 } } }, cc);
    }
  }

  return { load, switchTab };
})();

window.OtrLoadsPage = OtrLoadsPage;
