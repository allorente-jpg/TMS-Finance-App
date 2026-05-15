/**
 * cogs.js — COGS Analysis page (redesigned)
 */
const CogsPage = (() => {
  const fmt = Charts.fmt;

  async function load() {
    MonthFilter.render('mfCogs', () => { load(); });
    window.App.showSpinner();
    try {
      const data = await API.getCogs(MonthFilter.getSelected('mfCogs'));
      if (data.error) { window.App.showError(data.error); return; }
      render(data);
    } catch (e) {
      window.App.showError('Failed to load COGS: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  function render(data) {
    const { years } = data;
    const currentYear = years[years.length - 1];
    const priorYear = years.length >= 2 ? years[years.length - 2] : null;

    document.getElementById('cogsEmpty').style.display = 'none';
    document.getElementById('cogsDashboard').style.display = '';

    const curSummary = data[String(currentYear)]?.summary || {};
    const priSummary = priorYear ? (data[String(priorYear)]?.summary || {}) : null;

    // ─── KPI Cards ─────────────────────────────────────────────────────
    renderKpis(curSummary, priSummary, currentYear, priorYear);

    // ─── Trend Charts ──────────────────────────────────────────────────
    renderTrendCharts(data, years);

    // ─── Stacked & Mix Charts ──────────────────────────────────────────
    renderSplitCharts(data, years);

    // ─── YoY Variance Panel ────────────────────────────────────────────
    renderVariancePanel(data, years, currentYear, priorYear);

    // ─── Detail: grouped bar charts ────────────────────────────────────
    buildCogsChart(data, years, 'COGS - Transportation', 'chartCogsTransport');
    buildCogsChart(data, years, 'COGS - Warehouse', 'chartCogsWarehouse');

    // ─── Top accounts horizontal bars ──────────────────────────────────
    renderTopAccounts(data, currentYear, 'COGS - Transportation', 'chartCogsTransportTop');
    renderTopAccounts(data, currentYear, 'COGS - Warehouse', 'chartCogsWarehouseTop');

    // ─── Detail Tables ─────────────────────────────────────────────────
    const yoyDetail = data.yoy_detail || (data[String(currentYear)]?.detail || []);
    const transport = yoyDetail.filter(r => r.pl_category === 'COGS - Transportation');
    const warehouse = yoyDetail.filter(r => r.pl_category === 'COGS - Warehouse');

    [...transport, ...warehouse].forEach(row => {
      if (!row.color) {
        if (row.pct_change == null) row.color = 'neutral';
        else if (row.pct_change <= 0) row.color = 'green';
        else if (Math.abs(row.pct_change) >= 3) row.color = 'red';
        else row.color = 'yellow';
      }
    });

    renderCogsTable(
      document.getElementById('cogsTransportHead'),
      document.getElementById('cogsTransportBody'),
      transport, years, data
    );
    renderCogsTable(
      document.getElementById('cogsWarehouseHead'),
      document.getElementById('cogsWarehouseBody'),
      warehouse, years, data
    );
  }

  // ─── KPI Cards ───────────────────────────────────────────────────────
  function renderKpis(cur, pri, currentYear, priorYear) {
    const container = document.getElementById('cogsKpiRow');
    if (!container) return;

    function delta(curVal, priVal, isCost) {
      if (!pri || priVal == null || priVal === 0) return '';
      const change = curVal - priVal;
      const pct = (change / Math.abs(priVal) * 100).toFixed(1);
      const favorable = isCost ? change <= 0 : change >= 0;
      const cls = favorable ? 'up' : 'down';
      const arrow = favorable ? '▲' : '▼';
      const sign = change >= 0 ? '+' : '';
      return `<span class="kpi-delta ${cls}">${arrow} ${sign}${pct}%</span>
        <div class="kpi-sub">FY${priorYear}: ${fmt(priVal)}</div>`;
    }

    function deltaPct(curVal, priVal) {
      if (!pri || priVal == null) return '';
      const change = curVal - priVal;
      const favorable = change <= 0; // lower COGS% = good
      const cls = favorable ? 'up' : 'down';
      const arrow = favorable ? '▲' : '▼';
      const sign = change >= 0 ? '+' : '';
      return `<span class="kpi-delta ${cls}">${arrow} ${sign}${change.toFixed(1)} pts</span>
        <div class="kpi-sub">FY${priorYear}: ${(priVal).toFixed(1)}%</div>`;
    }

    const cogsPct = cur.revenue ? (cur.total_cogs / cur.revenue * 100) : 0;
    const priCogsPct = pri && pri.revenue ? (pri.total_cogs / pri.revenue * 100) : null;
    container.innerHTML = `
      <div class="kpi-card yellow">
        <div class="kpi-label">Total COGS (FY${currentYear})</div>
        <div class="kpi-value">${fmt(cur.total_cogs)}</div>
        ${delta(cur.total_cogs, pri?.total_cogs, true)}
      </div>
      <div class="kpi-card blue">
        <div class="kpi-label">COGS % of Revenue</div>
        <div class="kpi-value">${cogsPct.toFixed(1)}%</div>
        ${deltaPct(cogsPct, priCogsPct)}
      </div>
      <div class="kpi-card green">
        <div class="kpi-label">Gross Profit</div>
        <div class="kpi-value">${fmt(cur.gross_profit)}</div>
        ${delta(cur.gross_profit, pri?.gross_profit, false)}
      </div>
      <div class="kpi-card navy">
        <div class="kpi-label">Gross Margin</div>
        <div class="kpi-value">${cur.gross_margin_pct?.toFixed(1) || '0.0'}%</div>
        ${pri ? deltaPct(cur.gross_margin_pct, pri.gross_margin_pct) : ''}
      </div>
    `;
  }

  // ─── Trend Charts ────────────────────────────────────────────────────
  function renderTrendCharts(data, years) {
    // Total COGS bar chart
    const trendData = years.map(yr => {
      const s = data[String(yr)]?.summary || {};
      return { year: yr, total_cogs: s.total_cogs || 0, revenue: s.revenue || 0 };
    });

    // COGS trend bar
    Plotly.newPlot('chartCogsTrend', [{
      x: trendData.map(d => String(d.year)),
      y: trendData.map(d => d.total_cogs),
      type: 'bar',
      marker: { color: trendData.map((_d, i) => i === trendData.length - 1 ? '#D97706' : '#FCD34D'), cornerradius: 4 },
      text: trendData.map(d => fmt(d.total_cogs)),
      textposition: 'outside', cliponaxis: false,
      textfont: { size: 11, color: '#374151', family: 'Inter, system-ui' },
      hovertemplate: 'FY%{x}<br>COGS: %{text}<extra></extra>',
    }], {
      margin: { l: 50, r: 20, t: 40, b: 40 },
      paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
      xaxis: { tickfont: { size: 11, color: '#6B7280' } },
      yaxis: { showticklabels: false, showgrid: false, zeroline: false },
    }, { displayModeBar: false, responsive: true });

    // COGS % line
    Plotly.newPlot('chartCogsPctTrend', [{
      x: trendData.map(d => String(d.year)),
      y: trendData.map(d => d.revenue ? (d.total_cogs / d.revenue * 100) : 0),
      type: 'scatter', mode: 'lines+markers+text',
      line: { color: '#D97706', width: 3, shape: 'spline' },
      marker: { size: 8, color: '#D97706' },
      text: trendData.map(d => d.revenue ? (d.total_cogs / d.revenue * 100).toFixed(1) + '%' : ''),
      textposition: 'top center', cliponaxis: false,
      textfont: { size: 11, color: '#D97706', family: 'Inter, system-ui' },
      hovertemplate: 'FY%{x}<br>COGS: %{y:.1f}%<extra></extra>',
    }], {
      margin: { l: 50, r: 20, t: 40, b: 40 },
      paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
      xaxis: { tickfont: { size: 11, color: '#6B7280' } },
      yaxis: { showticklabels: false, showgrid: false, zeroline: false },
    }, { displayModeBar: false, responsive: true });
  }

  // ─── Stacked & Mix Charts ───────────────────────────────────────────
  function renderSplitCharts(data, years) {
    const transData = years.map(yr => (data[String(yr)]?.summary?.cogs_transportation || 0));
    const wareData = years.map(yr => (data[String(yr)]?.summary?.cogs_warehouse || 0));
    const yearLabels = years.map(String);

    // Stacked bar
    const cogsStackTotals = years.map((_yr, i) => transData[i] + wareData[i]);
    const cogsStackAnnotations = yearLabels.map((yr, i) => ({
      x: yr, y: cogsStackTotals[i], text: `<b>${fmt(cogsStackTotals[i])}</b>`, showarrow: false, yshift: 14, font: { size: 11, color: '#374151' },
    }));
    Plotly.newPlot('chartCogsStack', [
      {
        x: yearLabels, y: transData, name: 'Transportation', type: 'bar',
        marker: { color: '#2E75B6', cornerradius: 2 },
        text: transData.map(v => fmt(v)), textposition: 'inside', textfont: { size: 10, color: '#fff' }, insidetextanchor: 'middle',
        hovertemplate: 'Transportation: $%{y:,.0f}<extra></extra>',
      },
      {
        x: yearLabels, y: wareData, name: 'Warehouse', type: 'bar',
        marker: { color: '#D97706', cornerradius: 2 },
        text: wareData.map(v => fmt(v)), textposition: 'inside', textfont: { size: 10, color: '#fff' }, insidetextanchor: 'middle',
        hovertemplate: 'Warehouse: $%{y:,.0f}<extra></extra>',
      },
    ], {
      barmode: 'stack',
      margin: { l: 50, r: 20, t: 40, b: 40 },
      paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
      annotations: cogsStackAnnotations,
      xaxis: { tickfont: { size: 11, color: '#6B7280' } },
      yaxis: { showticklabels: false, showgrid: false, zeroline: false },
      legend: { orientation: 'h', y: -0.15, font: { size: 11, color: '#374151' } },
    }, { displayModeBar: false, responsive: true });

    // Mix % (100% stacked)
    const totals = years.map((_yr, i) => transData[i] + wareData[i]);
    const transPct = totals.map((t, i) => t ? (transData[i] / t * 100) : 0);
    const warePct = totals.map((t, i) => t ? (wareData[i] / t * 100) : 0);

    Plotly.newPlot('chartCogsMix', [
      {
        x: yearLabels, y: transPct, name: 'Transportation', type: 'bar',
        marker: { color: '#2E75B6' },
        text: transPct.map(v => v.toFixed(1) + '%'), textposition: 'inside', textfont: { size: 11, color: '#fff' },
        hovertemplate: 'Transportation: %{y:.1f}%<extra></extra>',
      },
      {
        x: yearLabels, y: warePct, name: 'Warehouse', type: 'bar',
        marker: { color: '#D97706' },
        text: warePct.map(v => v.toFixed(1) + '%'), textposition: 'inside', textfont: { size: 11, color: '#fff' },
        hovertemplate: 'Warehouse: %{y:.1f}%<extra></extra>',
      },
    ], {
      barmode: 'stack', barnorm: '',
      margin: { l: 40, r: 20, t: 40, b: 40 },
      paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
      xaxis: { tickfont: { size: 11, color: '#6B7280' } },
      yaxis: { showticklabels: false, showgrid: false, zeroline: false, range: [0, 100] },
      legend: { orientation: 'h', y: -0.15, font: { size: 11, color: '#374151' } },
    }, { displayModeBar: false, responsive: true });
  }

  // ─── YoY Variance Panel ──────────────────────────────────────────────
  function renderVariancePanel(data, _years, currentYear, priorYear) {
    const panel = document.getElementById('cogsVariancePanel');
    if (!panel) return;

    if (!priorYear) { panel.innerHTML = ''; return; }

    const curDetail = data[String(currentYear)]?.detail || [];
    const priDetail = data[String(priorYear)]?.detail || [];
    const priMap = {};
    priDetail.forEach(r => { priMap[r.display_label] = r.amount; });

    const changes = [];
    curDetail.forEach(r => {
      const pri = priMap[r.display_label] || 0;
      const delta = r.amount - pri;
      if (Math.abs(delta) < 100) return;
      const pct = pri ? (delta / Math.abs(pri) * 100) : (r.amount ? 100 : 0);
      changes.push({ label: r.display_label, category: r.pl_category, current: r.amount, prior: pri, delta, pct });
    });
    // Also add items in prior but not in current
    priDetail.forEach(r => {
      if (!curDetail.find(c => c.display_label === r.display_label) && Math.abs(r.amount) >= 100) {
        changes.push({ label: r.display_label, category: r.pl_category, current: 0, prior: r.amount, delta: -r.amount, pct: -100 });
      }
    });

    if (!changes.length) { panel.innerHTML = ''; return; }

    changes.sort((a, b) => b.delta - a.delta);

    const increases = changes.filter(c => c.delta > 0);
    const decreases = changes.filter(c => c.delta < 0);
    const totalIncrease = increases.reduce((s, c) => s + c.delta, 0);
    const totalDecrease = decreases.reduce((s, c) => s + c.delta, 0);
    const netChange = totalIncrease + totalDecrease;
    const maxAbs = Math.max(...changes.map(c => Math.abs(c.delta)), 1);

    const RED = '#DC2626';
    const GREEN = '#16A34A';
    const signFn = v => v >= 0 ? '+' : '';

    let html = `
      <div style="margin-bottom:20px;border-radius:12px;overflow:hidden;border:1px solid #E5E7EB;background:#fff">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:16px 20px;background:#1E293B;border-bottom:1px solid #374151">
          <div>
            <div style="font-size:14px;font-weight:700;color:#fff">COGS Variance Analysis</div>
            <div style="font-size:11px;color:#94A3B8;margin-top:2px">FY${priorYear} → FY${currentYear} · Account-level changes</div>
          </div>
          <div style="display:flex;gap:12px">
            <div style="text-align:center;padding:6px 14px;border-radius:8px;background:${netChange <= 0 ? '#16A34A22' : '#DC262622'}">
              <div style="font-size:10px;color:#94A3B8;text-transform:uppercase;letter-spacing:0.5px">Net Change</div>
              <div style="font-size:16px;font-weight:800;color:${netChange <= 0 ? '#4ADE80' : '#F87171'}">${signFn(netChange)}${fmt(netChange)}</div>
            </div>
            <div style="text-align:center;padding:6px 14px;border-radius:8px;background:#DC262622">
              <div style="font-size:10px;color:#94A3B8;text-transform:uppercase;letter-spacing:0.5px">Increases</div>
              <div style="font-size:16px;font-weight:800;color:#F87171">+${fmt(totalIncrease)}</div>
            </div>
            <div style="text-align:center;padding:6px 14px;border-radius:8px;background:#16A34A22">
              <div style="font-size:10px;color:#94A3B8;text-transform:uppercase;letter-spacing:0.5px">Savings</div>
              <div style="font-size:16px;font-weight:800;color:#4ADE80">${fmt(totalDecrease)}</div>
            </div>
          </div>
        </div>

        <div style="padding:16px 20px">
          <div style="display:flex;gap:24px;flex-wrap:wrap">
            <!-- Cost increases (unfavorable) -->
            <div style="flex:1;min-width:280px">
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #FEE2E2">
                <div style="width:10px;height:10px;border-radius:2px;background:${RED}"></div>
                <span style="font-size:12px;font-weight:700;color:#374151;text-transform:uppercase;letter-spacing:0.5px">Cost Increases (${increases.length})</span>
                <span style="margin-left:auto;font-size:12px;font-weight:700;color:${RED}">+${fmt(totalIncrease)}</span>
              </div>
              ${increases.length ? increases.map(c => _varianceRow(c, maxAbs, RED, '+')).join('') : '<div style="padding:12px 0;font-size:11px;color:#9CA3AF;text-align:center">No cost increases</div>'}
            </div>

            <!-- Cost savings (favorable) -->
            <div style="flex:1;min-width:280px">
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #DCFCE7">
                <div style="width:10px;height:10px;border-radius:2px;background:${GREEN}"></div>
                <span style="font-size:12px;font-weight:700;color:#374151;text-transform:uppercase;letter-spacing:0.5px">Cost Savings (${decreases.length})</span>
                <span style="margin-left:auto;font-size:12px;font-weight:700;color:${GREEN}">${fmt(totalDecrease)}</span>
              </div>
              ${decreases.length ? decreases.map(c => _varianceRow(c, maxAbs, GREEN, '')).join('') : '<div style="padding:12px 0;font-size:11px;color:#9CA3AF;text-align:center">No cost savings</div>'}
            </div>
          </div>
        </div>
      </div>`;

    panel.innerHTML = html;
  }

  function _varianceRow(c, maxAbs, color) {
    const barW = Math.min(Math.abs(c.delta) / maxAbs * 100, 100).toFixed(1);
    const bgLight = color === '#DC2626' ? '#FEF2F2' : '#F0FDF4';
    const bgGrad = color === '#DC2626' ? '#FECACA' : '#BBF7D0';
    const sign = c.delta >= 0 ? '+' : '';
    return `
      <div style="display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid #F3F4F6">
        <div style="width:150px;font-size:11px;color:#374151;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${c.label}">${c.label}</div>
        <div style="flex:1;height:18px;background:${bgLight};border-radius:4px;overflow:hidden">
          <div style="height:100%;width:${barW}%;background:linear-gradient(90deg,${bgGrad},${color});border-radius:4px;transition:width 0.4s ease"></div>
        </div>
        <div style="width:90px;text-align:right;font-size:11px;font-weight:700;color:${color};font-family:'JetBrains Mono',monospace">${sign}${fmt(c.delta)}</div>
        <div style="width:50px;text-align:right;font-size:10px;color:#6B7280;font-family:'JetBrains Mono',monospace">${sign}${c.pct.toFixed(1)}%</div>
      </div>`;
  }

  // ─── Top Accounts Horizontal Bar ─────────────────────────────────────
  function renderTopAccounts(data, currentYear, category, elementId) {
    const detail = data[String(currentYear)]?.detail || [];
    const filtered = detail.filter(r => r.pl_category === category).sort((a, b) => b.amount - a.amount).slice(0, 8);
    if (!filtered.length) return;

    const colors = category.includes('Transportation') ? '#2E75B6' : '#D97706';

    Plotly.newPlot(elementId, [{
      y: filtered.map(r => r.display_label).reverse(),
      x: filtered.map(r => r.amount).reverse(),
      type: 'bar',
      orientation: 'h',
      marker: { color: colors, cornerradius: 3 },
      text: filtered.map(r => fmt(r.amount)).reverse(),
      textposition: 'outside', cliponaxis: false,
      textfont: { size: 10, color: '#374151', family: 'Inter, system-ui' },
      hovertemplate: '%{y}<br>$%{x:,.0f}<extra></extra>',
    }], {
      margin: { l: 140, r: 80, t: 10, b: 30 },
      paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
      xaxis: { showticklabels: false, showgrid: false, zeroline: false },
      yaxis: { tickfont: { size: 10, color: '#374151' }, automargin: true },
    }, { displayModeBar: false, responsive: true });
  }

  // ─── Detail Charts (grouped bar by year) ─────────────────────────────
  function buildCogsChart(data, years, category, elementId) {
    const byYear = {};
    years.forEach(yr => {
      const detail = data[String(yr)]?.detail || [];
      byYear[yr] = detail.filter(r => r.pl_category === category);
    });
    Charts.cogsGroupedBar({ years, byYear }, elementId);
  }

  // ─── Detail Tables (multi-year) ─────────────────────────────────────
  function renderCogsTable(headEl, bodyEl, _rows, years, data) {
    if (!headEl || !bodyEl) return;
    const category = _rows[0]?.pl_category || '';

    // Build a map: label → { yr1: amount, yr2: amount, ... }
    const labelSet = new Set();
    const byLabel = {};
    years.forEach(yr => {
      const detail = data[String(yr)]?.detail || [];
      detail.filter(r => r.pl_category === category).forEach(r => {
        labelSet.add(r.display_label);
        if (!byLabel[r.display_label]) byLabel[r.display_label] = {};
        byLabel[r.display_label][yr] = r.amount || 0;
      });
    });
    const labels = [...labelSet].sort((a, b) => {
      const curYr = years[years.length - 1];
      return (byLabel[b]?.[curYr] || 0) - (byLabel[a]?.[curYr] || 0);
    });

    const currentYear = years[years.length - 1];
    const priorYear = years.length >= 2 ? years[years.length - 2] : null;
    const curSummary = data[String(currentYear)]?.summary || {};

    // Header
    let hHtml = '<tr><th>Line Item</th>';
    years.forEach(yr => {
      hHtml += `<th class="right">FY ${yr} $</th>`;
      hHtml += `<th class="right">FY ${yr} %</th>`;
    });
    if (priorYear) {
      hHtml += '<th class="right">YoY $</th><th class="right">YoY %</th>';
    }
    hHtml += '</tr>';
    headEl.innerHTML = hHtml;

    // Body
    bodyEl.innerHTML = '';
    labels.forEach(label => {
      const amounts = byLabel[label] || {};
      const curAmt = amounts[currentYear] || 0;
      const priAmt = priorYear ? (amounts[priorYear] || 0) : null;
      const absChange = priAmt != null ? curAmt - priAmt : null;
      const pctChange = priAmt ? (absChange / Math.abs(priAmt) * 100) : (curAmt && priAmt === 0 ? 100 : null);
      const color = absChange == null ? '' : absChange > 0 ? 'var-red' : absChange < 0 ? 'var-green' : '';

      const tr = document.createElement('tr');
      let html = `<td class="label-cell">${label}</td>`;
      years.forEach(yr => {
        const a = amounts[yr] || 0;
        const yrSummary = data[String(yr)]?.summary || {};
        const pctRev = yrSummary.revenue ? (a / yrSummary.revenue * 100) : 0;
        html += `<td class="right">${Tables.fmt(a)}</td>`;
        html += `<td class="right" style="color:var(--text-secondary);font-size:11px">${Tables.fmtPct(pctRev)}</td>`;
      });
      if (priorYear) {
        html += `<td class="right ${color}">${Tables.fmtChange(absChange)}</td>`;
        html += `<td class="right">${Tables.varBadge(pctChange, false, true)}</td>`;
      }
      tr.innerHTML = html;
      bodyEl.appendChild(tr);
    });

    // Total row
    if (curSummary) {
      const totalLabel = category === 'COGS - Transportation' ? 'Total Transportation' : 'Total Warehouse';
      const totalKey = category === 'COGS - Transportation' ? 'cogs_transportation' : 'cogs_warehouse';
      const tr = document.createElement('tr');
      tr.classList.add('bold-row');
      let html = `<td class="label-cell">${totalLabel}</td>`;
      years.forEach(yr => {
        const s = data[String(yr)]?.summary || {};
        const total = s[totalKey] || 0;
        const pctRev = s.revenue ? (total / s.revenue * 100) : 0;
        html += `<td class="right">${Tables.fmt(total)}</td>`;
        html += `<td class="right" style="color:var(--text-secondary);font-size:11px">${Tables.fmtPct(pctRev)}</td>`;
      });
      if (priorYear) {
        const priSummary = data[String(priorYear)]?.summary || {};
        const curTotal = curSummary[totalKey] || 0;
        const priTotal = priSummary[totalKey] || 0;
        const absChange = curTotal - priTotal;
        const pctChange = priTotal ? (absChange / Math.abs(priTotal) * 100) : 0;
        const color = absChange > 0 ? 'var-red' : absChange < 0 ? 'var-green' : '';
        html += `<td class="right ${color}">${Tables.fmtChange(absChange)}</td>`;
        html += `<td class="right">${Tables.varBadge(pctChange, false, true)}</td>`;
      }
      tr.innerHTML = html;
      bodyEl.appendChild(tr);
    }
  }

  return { load };
})();
