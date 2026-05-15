/**
 * opex.js — OPEX Tracking page (COGS-style layout)
 */
const OpexPage = (() => {
  const fmt = Charts.fmt;

  // Palette for top-N stacked breakdown
  const PALETTE = ['#3B82F6','#8B5CF6','#10B981','#F59E0B','#EF4444','#06B6D4','#EC4899','#6366F1'];

  async function load() {
    MonthFilter.render('mfOpex', () => { load(); });
    window.App.showSpinner();
    try {
      const data = await API.getOpex(MonthFilter.getSelected('mfOpex'));
      if (data.error) { window.App.showError(data.error); return; }
      render(data);
    } catch (e) {
      window.App.showError('Failed to load OPEX: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  function render(data) {
    const { years } = data;
    const currentYear = years[years.length - 1];
    const priorYear   = years.length >= 2 ? years[years.length - 2] : null;

    document.getElementById('opexEmpty').style.display     = 'none';
    document.getElementById('opexDashboard').style.display = '';

    const curData = data[String(currentYear)] || {};
    const priData = priorYear ? (data[String(priorYear)] || {}) : null;

    renderKpis(curData, priData, currentYear, priorYear);
    renderTrendCharts(data, years);
    renderSplitCharts(data, years);
    renderVariancePanel(data, years, currentYear, priorYear);
    renderTopAccounts(data, currentYear);
    renderOpexTable(data, years, currentYear, priorYear);
  }

  // ─── KPI Cards ───────────────────────────────────────────────────────────
  function renderKpis(cur, pri, currentYear, priorYear) {
    const container = document.getElementById('opexKpiRow');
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
      const favorable = change <= 0;
      const cls = favorable ? 'up' : 'down';
      const arrow = favorable ? '▲' : '▼';
      const sign = change >= 0 ? '+' : '';
      return `<span class="kpi-delta ${cls}">${arrow} ${sign}${change.toFixed(1)} pts</span>
        <div class="kpi-sub">FY${priorYear}: ${(priVal).toFixed(1)}%</div>`;
    }

    const opexPct    = cur.revenue ? (cur.total_opex / cur.revenue * 100) : 0;
    const priOpexPct = pri && pri.revenue ? (pri.total_opex / pri.revenue * 100) : null;

    // YoY absolute change
    const yoyChange = pri ? (cur.total_opex - pri.total_opex) : null;
    const yoyFav    = yoyChange != null && yoyChange <= 0;
    const yoySign   = yoyChange != null && yoyChange >= 0 ? '+' : '';
    const yoyHtml   = yoyChange != null
      ? `<span class="kpi-delta ${yoyFav ? 'up' : 'down'}">${yoyFav ? '▲' : '▼'} ${yoySign}${fmt(yoyChange)}</span>
         <div class="kpi-sub">vs FY${priorYear}</div>`
      : '';

    container.innerHTML = `
      <div class="kpi-card yellow">
        <div class="kpi-label">Total OPEX (FY${currentYear})</div>
        <div class="kpi-value">${fmt(cur.total_opex || 0)}</div>
        ${delta(cur.total_opex, pri?.total_opex, true)}
      </div>
      <div class="kpi-card blue">
        <div class="kpi-label">OPEX % of Revenue</div>
        <div class="kpi-value">${opexPct.toFixed(1)}%</div>
        ${deltaPct(opexPct, priOpexPct)}
      </div>
      <div class="kpi-card green">
        <div class="kpi-label">Revenue (FY${currentYear})</div>
        <div class="kpi-value">${fmt(cur.revenue || 0)}</div>
        ${delta(cur.revenue, pri?.revenue, false)}
      </div>
      <div class="kpi-card navy">
        <div class="kpi-label">YoY OPEX Change</div>
        <div class="kpi-value">${yoyChange != null ? (yoySign + fmt(yoyChange)) : '—'}</div>
        ${yoyHtml}
      </div>
    `;
  }

  const EXCL_LABEL = 'Professional Fees LP';

  function _plotTrendBar(elementId, trendData, valKey, color1, color2) {
    Plotly.newPlot(elementId, [{
      x: trendData.map(d => String(d.year)),
      y: trendData.map(d => d[valKey]),
      type: 'bar',
      marker: { color: trendData.map((_d, i) => i === trendData.length - 1 ? color1 : color2), cornerradius: 4 },
      text: trendData.map(d => fmt(d[valKey])),
      textposition: 'outside', cliponaxis: false,
      textfont: { size: 11, color: '#374151', family: 'Inter, system-ui' },
      hovertemplate: 'FY%{x}<br>OPEX: %{text}<extra></extra>',
    }], {
      margin: { l: 50, r: 20, t: 40, b: 40 },
      paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
      xaxis: { tickfont: { size: 11, color: '#6B7280' } },
      yaxis: { showticklabels: false, showgrid: false, zeroline: false },
    }, { displayModeBar: false, responsive: true });
  }

  function _plotTrendLine(elementId, trendData, valKey, color) {
    Plotly.newPlot(elementId, [{
      x: trendData.map(d => String(d.year)),
      y: trendData.map(d => d[valKey]),
      type: 'scatter', mode: 'lines+markers+text',
      line: { color, width: 3, shape: 'spline' },
      marker: { size: 8, color },
      text: trendData.map(d => d[valKey].toFixed(1) + '%'),
      textposition: 'top center', cliponaxis: false,
      textfont: { size: 11, color, family: 'Inter, system-ui' },
      hovertemplate: 'FY%{x}<br>OPEX: %{y:.1f}%<extra></extra>',
    }], {
      margin: { l: 50, r: 20, t: 40, b: 40 },
      paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
      xaxis: { tickfont: { size: 11, color: '#6B7280' } },
      yaxis: { showticklabels: false, showgrid: false, zeroline: false },
    }, { displayModeBar: false, responsive: true });
  }

  // ─── Trend Charts ────────────────────────────────────────────────────────
  function renderTrendCharts(data, years) {
    const trendData = years.map(yr => {
      const d = data[String(yr)] || {};
      const exPF = (d.detail || [])
        .filter(r => r.display_label !== EXCL_LABEL)
        .reduce((s, r) => s + r.amount, 0);
      return {
        year: yr,
        total_opex: d.total_opex || 0,
        revenue:    d.revenue || 0,
        opex_ex_pf: exPF,
        pct:        d.revenue ? (d.total_opex / d.revenue * 100) : 0,
        pct_ex_pf:  d.revenue ? (exPF / d.revenue * 100) : 0,
      };
    });

    _plotTrendBar('chartOpexTrend',      trendData, 'total_opex', '#D97706', '#FCD34D');
    _plotTrendLine('chartOpexPctTrend',  trendData, 'pct',        '#D97706');
    _plotTrendBar('chartOpexTrendExPF',  trendData, 'opex_ex_pf', '#3B82F6', '#93C5FD');
    _plotTrendLine('chartOpexPctTrendExPF', trendData, 'pct_ex_pf', '#3B82F6');
  }

  // ─── Split / Mix Charts (top-N line items stacked) ───────────────────────
  function renderSplitCharts(data, years) {
    // Determine top-5 labels by current-year spend
    const currentYear = years[years.length - 1];
    const curDetail   = data[String(currentYear)]?.detail || [];
    const top5Labels  = curDetail.slice(0, 5).map(r => r.display_label);
    const yearLabels  = years.map(String);

    // Build traces: one per top label + "Other"
    const traces = top5Labels.map((label, i) => {
      const vals = years.map(yr => {
        const d = (data[String(yr)]?.detail || []).find(r => r.display_label === label);
        return d ? d.amount : 0;
      });
      return { label, vals, color: PALETTE[i] };
    });

    // "Other" = total - top5
    const otherVals = years.map((yr, yi) => {
      const total = data[String(yr)]?.total_opex || 0;
      const top5sum = traces.reduce((s, t) => s + t.vals[yi], 0);
      return Math.max(0, total - top5sum);
    });

    const stackTraces = traces.map(t => ({
      x: yearLabels, y: t.vals, name: t.label, type: 'bar',
      marker: { color: t.color, cornerradius: 2 },
      text: t.vals.map(v => v > 0 ? fmt(v) : ''), textposition: 'inside', textfont: { size: 9, color: '#fff' }, insidetextanchor: 'middle',
      hovertemplate: `${t.label}: $%{y:,.0f}<extra></extra>`,
    }));
    stackTraces.push({
      x: yearLabels, y: otherVals, name: 'Other', type: 'bar',
      marker: { color: '#9CA3AF', cornerradius: 2 },
      text: otherVals.map(v => v > 0 ? fmt(v) : ''), textposition: 'inside', textfont: { size: 9, color: '#fff' }, insidetextanchor: 'middle',
      hovertemplate: 'Other: $%{y:,.0f}<extra></extra>',
    });

    // Stacked totals for annotations
    const stackTotals = years.map((yr) => data[String(yr)]?.total_opex || 0);
    const stackAnnotations = yearLabels.map((yr, i) => ({
      x: yr, y: stackTotals[i], text: `<b>${fmt(stackTotals[i])}</b>`,
      showarrow: false, yshift: 14, font: { size: 11, color: '#374151' },
    }));

    Plotly.newPlot('chartOpexStack', stackTraces, {
      barmode: 'stack',
      margin: { l: 50, r: 20, t: 40, b: 40 },
      paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
      annotations: stackAnnotations,
      xaxis: { tickfont: { size: 11, color: '#6B7280' } },
      yaxis: { showticklabels: false, showgrid: false, zeroline: false },
      legend: { orientation: 'h', y: -0.2, font: { size: 10, color: '#374151' } },
    }, { displayModeBar: false, responsive: true });

    // Mix (100% stacked)
    const allLabels = [...top5Labels, 'Other'];
    const allVals   = [...traces.map(t => t.vals), otherVals];
    const allColors = [...traces.map(t => t.color), '#9CA3AF'];

    const mixTraces = allLabels.map((label, i) => {
      const pctVals = years.map((yr, yi) => {
        const total = stackTotals[yi];
        return total ? (allVals[i][yi] / total * 100) : 0;
      });
      return {
        x: yearLabels, y: pctVals, name: label, type: 'bar',
        marker: { color: allColors[i] },
        text: pctVals.map(v => v > 1 ? v.toFixed(1) + '%' : ''), textposition: 'inside', textfont: { size: 10, color: '#fff' },
        hovertemplate: `${label}: %{y:.1f}%<extra></extra>`,
      };
    });

    Plotly.newPlot('chartOpexMix', mixTraces, {
      barmode: 'stack',
      margin: { l: 40, r: 20, t: 40, b: 40 },
      paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
      xaxis: { tickfont: { size: 11, color: '#6B7280' } },
      yaxis: { showticklabels: false, showgrid: false, zeroline: false, range: [0, 100] },
      legend: { orientation: 'h', y: -0.2, font: { size: 10, color: '#374151' } },
    }, { displayModeBar: false, responsive: true });
  }

  // ─── YoY Variance Panel ──────────────────────────────────────────────────
  function renderVariancePanel(data, _years, currentYear, priorYear) {
    const panel = document.getElementById('opexVariancePanel');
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
      changes.push({ label: r.display_label, current: r.amount, prior: pri, delta, pct });
    });
    priDetail.forEach(r => {
      if (!curDetail.find(c => c.display_label === r.display_label) && Math.abs(r.amount) >= 100) {
        changes.push({ label: r.display_label, current: 0, prior: r.amount, delta: -r.amount, pct: -100 });
      }
    });

    if (!changes.length) { panel.innerHTML = ''; return; }
    changes.sort((a, b) => b.delta - a.delta);

    const increases     = changes.filter(c => c.delta > 0);
    const decreases     = changes.filter(c => c.delta < 0);
    const totalIncrease = increases.reduce((s, c) => s + c.delta, 0);
    const totalDecrease = decreases.reduce((s, c) => s + c.delta, 0);
    const netChange     = totalIncrease + totalDecrease;
    const maxAbs        = Math.max(...changes.map(c => Math.abs(c.delta)), 1);

    const RED   = '#DC2626';
    const GREEN = '#16A34A';
    const signFn = v => v >= 0 ? '+' : '';

    panel.innerHTML = `
      <div style="margin-bottom:20px;border-radius:12px;overflow:hidden;border:1px solid #E5E7EB;background:#fff">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:16px 20px;background:#1E293B;border-bottom:1px solid #374151">
          <div>
            <div style="font-size:14px;font-weight:700;color:#fff">OPEX Variance Analysis</div>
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
            <div style="flex:1;min-width:280px">
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #FEE2E2">
                <div style="width:10px;height:10px;border-radius:2px;background:${RED}"></div>
                <span style="font-size:12px;font-weight:700;color:#374151;text-transform:uppercase;letter-spacing:0.5px">Cost Increases (${increases.length})</span>
                <span style="margin-left:auto;font-size:12px;font-weight:700;color:${RED}">+${fmt(totalIncrease)}</span>
              </div>
              ${increases.length ? increases.map(c => _varianceRow(c, maxAbs, RED)).join('') : '<div style="padding:12px 0;font-size:11px;color:#9CA3AF;text-align:center">No cost increases</div>'}
            </div>
            <div style="flex:1;min-width:280px">
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #DCFCE7">
                <div style="width:10px;height:10px;border-radius:2px;background:${GREEN}"></div>
                <span style="font-size:12px;font-weight:700;color:#374151;text-transform:uppercase;letter-spacing:0.5px">Cost Savings (${decreases.length})</span>
                <span style="margin-left:auto;font-size:12px;font-weight:700;color:${GREEN}">${fmt(totalDecrease)}</span>
              </div>
              ${decreases.length ? decreases.map(c => _varianceRow(c, maxAbs, GREEN)).join('') : '<div style="padding:12px 0;font-size:11px;color:#9CA3AF;text-align:center">No cost savings</div>'}
            </div>
          </div>
        </div>
      </div>`;
  }

  function _varianceRow(c, maxAbs, color) {
    const barW  = Math.min(Math.abs(c.delta) / maxAbs * 100, 100).toFixed(1);
    const bgLight = color === '#DC2626' ? '#FEF2F2' : '#F0FDF4';
    const bgGrad  = color === '#DC2626' ? '#FECACA' : '#BBF7D0';
    const sign  = c.delta >= 0 ? '+' : '';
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

  // ─── Top Accounts Horizontal Bar ─────────────────────────────────────────
  function renderTopAccounts(data, currentYear) {
    const detail   = data[String(currentYear)]?.detail || [];
    const filtered = detail.slice(0, 8);
    if (!filtered.length) return;

    Plotly.newPlot('chartOpexTop', [{
      y: filtered.map(r => r.display_label).reverse(),
      x: filtered.map(r => r.amount).reverse(),
      type: 'bar', orientation: 'h',
      marker: { color: '#3B82F6', cornerradius: 3 },
      text: filtered.map(r => fmt(r.amount)).reverse(),
      textposition: 'outside', cliponaxis: false,
      textfont: { size: 10, color: '#374151', family: 'Inter, system-ui' },
      hovertemplate: '%{y}<br>$%{x:,.0f}<extra></extra>',
    }], {
      margin: { l: 160, r: 80, t: 10, b: 30 },
      paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
      xaxis: { showticklabels: false, showgrid: false, zeroline: false },
      yaxis: { tickfont: { size: 10, color: '#374151' }, automargin: true },
    }, { displayModeBar: false, responsive: true });
  }

  // ─── Detail Table (multi-year + drill-down) ───────────────────────────────
  function renderOpexTable(data, years, currentYear, priorYear) {
    const head = document.getElementById('opexTableHead');
    const body = document.getElementById('opexTableBody');
    if (!head || !body) return;

    // Collect all labels across years, split Prof Fees LP out
    const labelSet = new Set();
    const byLabel  = {};
    years.forEach(yr => {
      (data[String(yr)]?.detail || []).forEach(r => {
        labelSet.add(r.display_label);
        if (!byLabel[r.display_label]) byLabel[r.display_label] = {};
        byLabel[r.display_label][yr] = r.amount || 0;
      });
    });
    const regularLabels = [...labelSet]
      .filter(l => l !== EXCL_LABEL)
      .sort((a, b) => (byLabel[b]?.[currentYear] || 0) - (byLabel[a]?.[currentYear] || 0));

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
    head.innerHTML = hHtml;

    body.innerHTML = '';
    const colCount = 1 + years.length * 2 + (priorYear ? 2 : 0);

    function _appendDrillRow(label) {
      const amounts   = byLabel[label] || {};
      const curAmt    = amounts[currentYear] || 0;
      const priAmt    = priorYear ? (amounts[priorYear] || 0) : null;
      const absChange = priAmt != null ? curAmt - priAmt : null;
      const pctChange = priAmt ? (absChange / Math.abs(priAmt) * 100) : (curAmt && priAmt === 0 ? 100 : null);
      const colorCls  = absChange == null ? '' : absChange > 0 ? 'var-red' : absChange < 0 ? 'var-green' : '';

      const tr = document.createElement('tr');
      tr.classList.add('drilldown-row');
      let html = `<td class="label-cell">${label}</td>`;
      years.forEach(yr => {
        const a = amounts[yr] || 0;
        const rev = data[String(yr)]?.revenue || 0;
        const pctRev = rev ? (a / rev * 100) : 0;
        html += `<td class="right">${Tables.fmt(a)}</td>`;
        html += `<td class="right" style="color:var(--text-secondary);font-size:11px">${Tables.fmtPct(pctRev)}</td>`;
      });
      if (priorYear) {
        html += `<td class="right ${colorCls}">${Tables.fmtChange(absChange)}</td>`;
        html += `<td class="right">${Tables.varBadge(pctChange, false, true)}</td>`;
      }
      tr.innerHTML = html;

      const detailTr = document.createElement('tr');
      detailTr.classList.add('drilldown-detail');
      detailTr.innerHTML = `<td colspan="${colCount}"><div class="drilldown-inner" id="opex-drill-${CSS.escape(label)}"></div></td>`;

      tr.addEventListener('click', async () => {
        const isOpen = detailTr.classList.contains('open');
        body.querySelectorAll('.drilldown-detail.open').forEach(el => {
          el.classList.remove('open');
          el.previousElementSibling?.classList.remove('expanded');
        });
        if (!isOpen) {
          tr.classList.add('expanded');
          detailTr.classList.add('open');
          const inner = document.getElementById(`opex-drill-${CSS.escape(label)}`);
          if (inner && inner.dataset.loaded !== 'true') {
            inner.innerHTML = '<em style="color:var(--text-secondary);font-size:12px">Loading…</em>';
            const txns = await API.getOpexTransactions(label, currentYear);
            Tables.renderTransactions(inner, txns);
            inner.dataset.loaded = 'true';
          }
        } else {
          tr.classList.remove('expanded');
        }
      });

      body.appendChild(tr);
      body.appendChild(detailTr);
    }

    function _appendTotalRow(labelText, getTotal) {
      const tr = document.createElement('tr');
      tr.classList.add('bold-row');
      let html = `<td class="label-cell">${labelText}</td>`;
      years.forEach(yr => {
        const total  = getTotal(yr);
        const rev    = data[String(yr)]?.revenue || 0;
        const pctRev = rev ? (total / rev * 100) : 0;
        html += `<td class="right">${Tables.fmt(total)}</td>`;
        html += `<td class="right" style="color:var(--text-secondary);font-size:11px">${Tables.fmtPct(pctRev)}</td>`;
      });
      if (priorYear) {
        const curTotal = getTotal(currentYear);
        const priTotal = getTotal(priorYear);
        const absChange = curTotal - priTotal;
        const pctChange = priTotal ? (absChange / Math.abs(priTotal) * 100) : 0;
        const colorCls  = absChange > 0 ? 'var-red' : absChange < 0 ? 'var-green' : '';
        html += `<td class="right ${colorCls}">${Tables.fmtChange(absChange)}</td>`;
        html += `<td class="right">${Tables.varBadge(pctChange, false, true)}</td>`;
      }
      tr.innerHTML = html;
      body.appendChild(tr);
    }

    // 1. Regular line items (excl. Prof. Fees LP)
    regularLabels.forEach(label => _appendDrillRow(label));

    // 2. Subtotal excl. Prof. Fees LP
    _appendTotalRow('Total OPEX (excl. Prof. Fees LP)', yr => {
      const pfAmt = byLabel[EXCL_LABEL]?.[yr] || 0;
      return (data[String(yr)]?.total_opex || 0) - pfAmt;
    });

    // 3. Professional Fees LP (drilldown row)
    if (byLabel[EXCL_LABEL]) _appendDrillRow(EXCL_LABEL);

    // 4. Grand total
    _appendTotalRow('Total OPEX', yr => data[String(yr)]?.total_opex || 0);
  }

  return { load };
})();
