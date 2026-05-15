/**
 * lobVolumes.js — LOB Volumes section
 * Tabs: TMS Warehouse (1DD+CCA+DAO) | DELL Mexico (DMX)
 */
const LobVolumesPage = (() => {
  let _data = null;
  let _activeTab = 'warehouse'; // warehouse | dmx
  const fmtN = v => v != null ? v.toLocaleString() : '—';
  const fmtK = v => { if (v >= 1e6) return (v/1e6).toFixed(1)+'M'; if (v >= 1e3) return (v/1e3).toFixed(1)+'K'; return v.toLocaleString(); };

  const MAIN_LOB_STYLE = {
    'Laptops':     { color: '#2563EB', icon: '💻' },
    'Desktops':    { color: '#7C3AED', icon: '🖥️' },
    'Monitors':    { color: '#D97706', icon: '🖵' },
    'Servers':     { color: '#DC2626', icon: '🗄️' },
    'Accessories': { color: '#6B7280', icon: '🔌' },
  };
  function _style(cat) { return MAIN_LOB_STYLE[cat] || { color: '#059669', icon: '📦' }; }

  const TABS = [
    { id: 'warehouse', label: 'TMS Warehouse', icon: '🏭', classes: ['1DD','CCA','DAO'] },
    { id: 'dmx', label: 'DELL Mexico', icon: '🇲🇽', classes: ['DMX'] },
  ];

  async function load() {
    MonthFilter.render('mfLobVolumes', () => { _loadData(); });
    const container = document.getElementById('lobVolumesContent');
    if (!container) return;
    _renderTabBar(container);
    await _loadData();
  }

  function switchTab(t) {
    _activeTab = t;
    const container = document.getElementById('lobVolumesContent');
    if (container) _renderTabBar(container);
    _loadData();
  }

  function _renderTabBar(container) {
    let bar = document.getElementById('lobVolTabBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'lobVolTabBar';
      bar.style.marginBottom = '16px';
      container.prepend(bar);
    }
    bar.innerHTML = `<div style="display:flex;gap:4px;border-bottom:2px solid #E5E7EB;padding-bottom:0">${
      TABS.map(t => {
        const a = _activeTab === t.id;
        return `<button onclick="window.LobVolumesPage.switchTab('${t.id}')"
          style="display:flex;align-items:center;gap:6px;padding:10px 20px;border:none;border-bottom:3px solid ${a?'#2563EB':'transparent'};
          background:${a?'#EFF6FF':'transparent'};cursor:pointer;font-family:inherit;font-size:13px;
          font-weight:${a?'700':'500'};color:${a?'#2563EB':'#6B7280'};margin-bottom:-2px;border-radius:8px 8px 0 0">
          <span>${t.icon}</span> ${t.label}</button>`;
      }).join('')
    }</div>`;
  }

  async function _loadData() {
    const container = document.getElementById('lobVolumesContent');
    let area = document.getElementById('lobVolArea');
    if (!area) {
      area = document.createElement('div');
      area.id = 'lobVolArea';
      container.appendChild(area);
    }
    area.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading LOB volume data...</div>';
    window.App.showSpinner();
    try {
      const tab = TABS.find(t => t.id === _activeTab);
      const res = await API.getLobVolumes(tab.classes, MonthFilter.getSelected('mfLobVolumes')).catch(() => null);
      _data = (res && !res.error) ? res : null;
      if (res && res.error) {
        area.innerHTML = `<div style="text-align:center;padding:40px;color:#DC2626">${res.error}</div>`;
        return;
      }
    } catch (_) {}
    finally { window.App.hideSpinner(); }
    _render();
  }

  function _render() {
    const area = document.getElementById('lobVolArea');
    if (!area || !_data) return;

    const years = _data.years || [];
    const categories = _data.categories || [];
    const byCat = _data.by_category || {};
    const latest = years[years.length - 1];
    const prior = years.length >= 2 ? years[years.length - 2] : null;
    const tab = TABS.find(t => t.id === _activeTab);

    let html = '';

    // KPI cards
    html += `<div class="kpi-row" style="grid-template-columns:repeat(${Math.min(categories.length + 1, 6)},1fr)">`;
    let grandOrders = 0, grandPieces = 0;
    categories.forEach(cat => {
      const yd = (byCat[cat] || []).find(y => y.year === latest) || {};
      const py = prior ? ((byCat[cat] || []).find(y => y.year === prior) || {}) : null;
      const s = _style(cat);
      const orders = yd.orders || 0;
      grandOrders += orders;
      grandPieces += yd.pieces || 0;
      let delta = '';
      if (py && py.orders) {
        const chg = ((orders - py.orders) / py.orders * 100).toFixed(1);
        const clr = orders >= py.orders ? '#16A34A' : '#DC2626';
        delta = `<span style="font-size:10px;color:${clr};font-weight:600">${orders >= py.orders ? '▲' : '▼'} ${Math.abs(chg)}%</span>`;
      }
      html += `<div class="kpi-card" style="border-top:3px solid ${s.color}">
        <div class="kpi-label">${s.icon} ${cat}</div>
        <div class="kpi-value">${fmtN(orders)}</div>
        <div class="kpi-sub">${fmtK(yd.pieces || 0)} pcs${delta}</div>
      </div>`;
    });
    html += `<div class="kpi-card blue">
      <div class="kpi-label">Total (${latest})</div>
      <div class="kpi-value">${fmtN(grandOrders)}</div>
      <div class="kpi-sub">${fmtK(grandPieces)} pcs· Classes: ${tab.classes.join(', ')}</div>
    </div></div>`;

    // Charts row 1: pies
    const prior2 = years.length >= 2 ? years[years.length - 2] : latest;
    html += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">LOB Mix — ${prior2}</div><div class="chart-container" id="chartLobVolPiePrior" style="height:320px"></div></div>
      <div class="chart-card"><div class="chart-title">LOB Mix — ${latest}</div><div class="chart-container" id="chartLobVolPie" style="height:320px"></div></div>
    </div>`;
    // Charts row 2: % share + pieces
    html += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">LOB % Share by Year</div><div class="chart-container" id="chartLobVolPct" style="height:320px"></div></div>
      <div class="chart-card"><div class="chart-title">Pieces by Main LOB</div><div class="chart-container" id="chartLobVolPieces" style="height:320px"></div></div>
    </div>`;
    // Charts row 3: orders + weight
    html += `<div class="chart-row two-col">
      <div class="chart-card"><div class="chart-title">Unique Orders by Main LOB</div><div class="chart-container" id="chartLobVolStack" style="height:320px"></div></div>
      <div class="chart-card"><div class="chart-title">Weight (lbs) by Main LOB</div><div class="chart-container" id="chartLobVolWeight" style="height:320px"></div></div>
    </div>`;

    // Tables
    html += _table('📊 Unique Orders by Main LOB — All Years', years, categories, byCat, 'orders');
    html += _table('📦 Pieces by Main LOB (Unique Orders) — All Years', years, categories, byCat, 'pieces');
    html += _table('⚖️ Weight (lbs) by Main LOB — All Years', years, categories, byCat, 'wgtlb');

    area.innerHTML = html;
    _charts(years, categories, byCat, latest, prior2);
  }

  function _table(title, years, categories, byCat, field) {
    let html = `<div class="table-card"><div class="table-header"><div class="table-header-title">${title}</div></div>
      <div class="table-wrap"><table><thead><tr>
        <th style="text-align:left;background:#1B3A5C;color:#fff;padding:10px 12px;font-size:13px;font-weight:700">Main LOB</th>`;
    years.forEach(yr => {
      html += `<th style="text-align:right;background:#1B3A5C;color:#fff;padding:10px 8px;font-size:13px;font-weight:700">${yr}</th>`;
    });
    html += `</tr></thead><tbody>`;
    let totals = {}; years.forEach(yr => { totals[yr] = 0; });
    categories.forEach(cat => {
      const s = _style(cat);
      html += `<tr><td style="padding:8px 12px;font-weight:600;font-size:12px"><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${s.color};margin-right:8px"></span>${s.icon} ${cat}</td>`;
      years.forEach(yr => {
        const yd = (byCat[cat] || []).find(y => y.year === yr) || {};
        const v = yd[field] || 0;
        totals[yr] += v;
        const formatted = field === 'wgtlb' ? Math.round(v).toLocaleString() : fmtN(v);
        html += `<td style="text-align:right;padding:8px;font-size:12px">${formatted}</td>`;
      });
      html += `</tr>`;
    });
    html += `<tr style="font-weight:700;border-top:2px solid #374151"><td style="padding:8px 12px">Total</td>`;
    years.forEach(yr => {
      const formatted = field === 'wgtlb' ? Math.round(totals[yr]).toLocaleString() : fmtN(totals[yr]);
      html += `<td style="text-align:right;padding:8px">${formatted}</td>`;
    });
    html += `</tr></tbody></table></div></div>`;
    return html;
  }

  function _charts(years, categories, byCat, latest, prior) {
    const cc = { responsive: true, displayModeBar: false };
    const mg = { t: 30, b: 40, l: 60, r: 10 };
    const yrs = years.map(String);

    function _tracesWithTotals(field) {
      const traces = categories.map(cat => {
        const vals = years.map(yr => ((byCat[cat] || []).find(y => y.year === yr) || {})[field] || 0);
        return {
          x: yrs, y: vals, name: cat, type: 'bar', marker: { color: _style(cat).color },
          text: vals.map(v => v > 0 ? fmtK(v) : ''), textposition: 'inside', insidetextanchor: 'middle',
          textfont: { size: 9, color: '#fff' },
        };
      });
      const totals = years.map(yr => categories.reduce((s, cat) => s + (((byCat[cat] || []).find(y => y.year === yr) || {})[field] || 0), 0));
      traces.push({ x: yrs, y: totals, type: 'scatter', mode: 'text', text: totals.map(v => fmtK(v)),
        textposition: 'top center', textfont: { size: 11, color: '#1E293B' }, showlegend: false, hoverinfo: 'skip' });
      return traces;
    }

    const layout = { barmode: 'stack', margin: mg, xaxis: { type: 'category' },
      yaxis: { showticklabels: false, showgrid: false, zeroline: false },
      legend: { orientation: 'h', y: -0.15, font: { size: 11 } } };

    // Stacked orders
    const el1 = document.getElementById('chartLobVolStack');
    if (el1 && typeof Plotly !== 'undefined') Plotly.newPlot(el1, _tracesWithTotals('orders'), layout, cc);

    // Pie prior
    function _pie(elId, yr) {
      const el = document.getElementById(elId);
      if (!el || typeof Plotly === 'undefined') return;
      const vals = categories.map(c => ((byCat[c] || []).find(y => y.year === yr) || {}).orders || 0);
      const colors = categories.map(c => _style(c).color);
      Plotly.newPlot(el, [{ labels: categories, values: vals, type: 'pie', marker: { colors },
        hole: 0.4, textinfo: 'label+percent', textposition: 'outside', cliponaxis: false, textfont: { size: 11 },
        hovertemplate: '%{label}<br>%{value:,} orders<br>%{percent}<extra></extra>' }],
        { margin: { t: 10, b: 10, l: 30, r: 30 }, showlegend: false }, cc);
    }
    _pie('chartLobVolPiePrior', prior);
    _pie('chartLobVolPie', latest);

    // % share
    const elPct = document.getElementById('chartLobVolPct');
    if (elPct && typeof Plotly !== 'undefined') {
      const pctTraces = categories.map(cat => {
        const vals = years.map(yr => {
          const catVal = ((byCat[cat] || []).find(y => y.year === yr) || {}).orders || 0;
          const total = categories.reduce((s, c) => s + (((byCat[c] || []).find(y => y.year === yr) || {}).orders || 0), 0);
          return total ? Math.round(catVal / total * 1000) / 10 : 0;
        });
        return { x: yrs, y: vals, name: cat, type: 'bar', marker: { color: _style(cat).color },
          text: vals.map(v => v > 0 ? v.toFixed(1) + '%' : ''), textposition: 'inside', insidetextanchor: 'middle',
          textfont: { size: 9, color: '#fff' } };
      });
      Plotly.newPlot(elPct, pctTraces, { barmode: 'stack', margin: mg, xaxis: { type: 'category' },
        yaxis: { showticklabels: false, showgrid: false, zeroline: false, range: [0, 100] },
        legend: { orientation: 'h', y: -0.15, font: { size: 11 } } }, cc);
    }

    // Pieces
    const el3 = document.getElementById('chartLobVolPieces');
    if (el3 && typeof Plotly !== 'undefined') Plotly.newPlot(el3, _tracesWithTotals('pieces'), layout, cc);

    // Weight
    const el4 = document.getElementById('chartLobVolWeight');
    if (el4 && typeof Plotly !== 'undefined') Plotly.newPlot(el4, _tracesWithTotals('wgtlb'), layout, cc);
  }

  return { load, switchTab };
})();

window.LobVolumesPage = LobVolumesPage;
