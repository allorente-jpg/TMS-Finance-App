/**
 * salesLandstar.js — Sales Breakdown Landstar page
 * Mirrors the Sales Breakdown layout for Landstar commission data.
 */
const SalesLandstarPage = (() => {
  const fmt = Charts.fmt;
  let _data = null;
  let _selectedYears = null;

  // ─── Load ──────────────────────────────────────────────────────────────
  async function load() {
    window.App.showSpinner();
    try {
      const data = await API.getLandstarData();
      if (data.error) {
        // Show empty state
        document.getElementById('salesLandstarEmpty').style.display = '';
        document.getElementById('salesLandstarDashboard').style.display = 'none';
        return;
      }
      _data = data;
      _selectedYears = [...data.years];
      buildYearFilter(data.years);
      render();
    } catch (e) {
      document.getElementById('salesLandstarEmpty').style.display = '';
      document.getElementById('salesLandstarDashboard').style.display = 'none';
    } finally {
      window.App.hideSpinner();
    }
  }

  // ─── Upload file ───────────────────────────────────────────────────────
  async function uploadFile() {
    window.App.showSpinner();
    try {
      const result = await API.uploadLandstarCsv();
      if (!result || !result.success) {
        if (result && result.error && result.error !== 'No file selected') {
          window.App.showError(result.error);
        }
        return;
      }
      const msg = `Loaded ${result.rows} rows (${result.years.join(', ')})`;
      if (result.overwritten) {
        window.App.showWarning('⚠ Landstar data overwritten — ' + msg);
      } else {
        window.App.showToast(msg);
      }
      await load();
    } catch (e) {
      window.App.showError('Upload failed: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  // ─── Year filter ───────────────────────────────────────────────────────
  function buildYearFilter(allYears) {
    const container = document.getElementById('landstarYearFilter');
    if (!container) return;
    container.style.display = '';
    container.className = 'year-filter';

    const btn = document.createElement('button');
    btn.className = 'year-dropdown-btn';
    btn.type = 'button';
    function updateBtnLabel() {
      const sel = _selectedYears || allYears;
      btn.innerHTML = sel.length === allYears.length
        ? 'All Years <span class="arrow">&#9660;</span>'
        : sel.join(', ') + ' <span class="arrow">&#9660;</span>';
    }
    updateBtnLabel();

    const menu = document.createElement('div');
    menu.className = 'year-dropdown-menu';

    const allItem = document.createElement('label');
    allItem.className = 'year-dropdown-item';
    const allCb = document.createElement('input');
    allCb.type = 'checkbox';
    allCb.checked = true;
    allItem.appendChild(allCb);
    allItem.appendChild(document.createTextNode('All Years'));
    menu.appendChild(allItem);

    const divider = document.createElement('div');
    divider.className = 'year-dropdown-divider';
    menu.appendChild(divider);

    const yearCbs = [];
    allYears.forEach(yr => {
      const item = document.createElement('label');
      item.className = 'year-dropdown-item';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = true;
      cb.value = yr;
      yearCbs.push(cb);
      item.appendChild(cb);
      item.appendChild(document.createTextNode(String(yr)));
      menu.appendChild(item);
    });

    allCb.addEventListener('change', () => {
      yearCbs.forEach(cb => { cb.checked = allCb.checked; });
      if (allCb.checked) {
        _selectedYears = [...allYears];
      } else {
        allCb.checked = true;
        yearCbs.forEach(cb => { cb.checked = true; });
        _selectedYears = [...allYears];
        return;
      }
      updateBtnLabel();
      render();
    });

    yearCbs.forEach(cb => {
      cb.addEventListener('change', () => {
        const checked = yearCbs.filter(c => c.checked).map(c => Number(c.value));
        if (checked.length === 0) { cb.checked = true; return; }
        _selectedYears = checked.sort((a, b) => a - b);
        allCb.checked = checked.length === allYears.length;
        updateBtnLabel();
        render();
      });
    });

    container.innerHTML = '';
    const label = document.createElement('span');
    label.className = 'year-filter-label';
    label.textContent = 'Select Year';
    container.appendChild(label);
    container.appendChild(btn);
    container.appendChild(menu);

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      container.classList.toggle('open');
    });
    document.addEventListener('click', (e) => {
      if (!container.contains(e.target)) container.classList.remove('open');
    });
  }

  // ─── Render ────────────────────────────────────────────────────────────
  function render() {
    if (!_data) return;
    const allYears = _data.years;
    const years = _selectedYears ? _selectedYears.filter(y => allYears.includes(y)) : allYears;
    if (!years.length) return;

    document.getElementById('salesLandstarEmpty').style.display = 'none';
    document.getElementById('salesLandstarDashboard').style.display = '';

    const currentYear = years[years.length - 1];
    const priorYear = years.length >= 2 ? years[years.length - 2] : null;
    const curYd = _data[String(currentYear)] || {};
    const priYd = priorYear ? (_data[String(priorYear)] || {}) : null;

    // KPI cards
    renderKpis(curYd, priYd, currentYear, priorYear);

    // Summary table
    renderSummaryTable(years);

    // Charts
    renderCustomerChart(years);
    renderCustomerMixChart(years);
    renderCommissionChart(years);
    renderRateChart(years);

    // Tables
    renderCustomerTable(years);
    renderTopCommissionTable(years);
    renderTopShipmentsTable(years);
    renderCommissionTable(years);
  }

  // ─── KPI Cards ─────────────────────────────────────────────────────────
  function renderKpis(cur, pri, currentYear, priorYear) {
    const container = document.getElementById('landstarKpiRow');
    if (!container) return;

    function delta(curVal, priVal, favorable) {
      if (!pri || priVal == null || priVal === 0) return '';
      const change = curVal - priVal;
      const pct = (change / Math.abs(priVal) * 100).toFixed(1);
      const isFav = favorable ? change >= 0 : change <= 0;
      const cls = isFav ? 'up' : 'down';
      const arrow = isFav ? '▲' : '▼';
      const sign = change >= 0 ? '+' : '';
      return `<span class="kpi-delta ${cls}">${arrow} ${sign}${pct}%</span>
        <div class="kpi-sub">FY${priorYear}: ${fmt(priVal)}</div>`;
    }

    container.innerHTML = `
      <div class="kpi-card blue">
        <div class="kpi-label">Gross Revenue (FY${currentYear})</div>
        <div class="kpi-value">${fmt(cur.total_gross)}</div>
        ${delta(cur.total_gross, pri?.total_gross, true)}
      </div>
      <div class="kpi-card green">
        <div class="kpi-label">Commission Revenue</div>
        <div class="kpi-value">${fmt(cur.total_commission)}</div>
        ${delta(cur.total_commission, pri?.total_commission, true)}
      </div>
      <div class="kpi-card yellow">
        <div class="kpi-label">Net Compensation</div>
        <div class="kpi-value">${fmt(cur.total_net)}</div>
        ${delta(cur.total_net, pri?.total_net, true)}
      </div>
      <div class="kpi-card navy">
        <div class="kpi-label">Avg Commission Rate</div>
        <div class="kpi-value">${(cur.avg_rate || 0).toFixed(1)}%</div>
        ${pri ? `<div class="kpi-sub">FY${priorYear}: ${(pri.avg_rate || 0).toFixed(1)}%</div>` : ''}
      </div>
      <div class="kpi-card purple">
        <div class="kpi-label">Shipments</div>
        <div class="kpi-value">${(cur.num_shipments || 0).toLocaleString()}</div>
        ${pri ? `<div class="kpi-sub">FY${priorYear}: ${(pri.num_shipments || 0).toLocaleString()}</div>` : ''}
      </div>
    `;
  }

  // ─── Annual Summary Table ──────────────────────────────────────────────
  function renderSummaryTable(years) {
    const thead = document.getElementById('landstarSummaryHead');
    const tbody = document.getElementById('landstarSummaryBody');
    if (!thead || !tbody) return;

    // Header row: Metric | Year1 | Year2 | ...
    thead.innerHTML = `<tr>
      <th style="text-align:left;min-width:180px">Metric</th>
      ${years.map(yr => `<th style="text-align:right;min-width:110px">${yr}</th>`).join('')}
    </tr>`;

    const metrics = [
      { key: 'total_gross',      label: 'Gross Revenue',      format: fmt },
      { key: 'total_commission',  label: 'Commission Revenue', format: fmt },
      { key: 'total_net',         label: 'Net Compensation',   format: fmt },
      { key: 'total_agent',       label: 'Agent Commission',   format: fmt },
      { key: 'deduction_amount',  label: 'Deductions',         format: fmt },
      { key: 'avg_rate',          label: 'Avg Commission Rate', format: v => (v || 0).toFixed(1) + '%' },
      { key: 'num_shipments',     label: 'Shipments',          format: v => (v || 0).toLocaleString() },
    ];

    tbody.innerHTML = metrics.map(m => {
      return `<tr>
        <td style="font-weight:600">${m.label}</td>
        ${years.map(yr => {
          const yd = _data[String(yr)] || {};
          return `<td style="text-align:right">${m.format(yd[m.key] || 0)}</td>`;
        }).join('')}
      </tr>`;
    }).join('');
  }

  // ─── Customer Revenue Chart ────────────────────────────────────────────
  function renderCustomerChart(years) {
    const el = document.getElementById('chartLandstarCustomer');
    if (!el) return;

    const traces = years.map((yr, i) => {
      const yd = _data[String(yr)] || {};
      const custs = (yd.by_customer || []).slice(0, 5);
      const colors = ['#2563EB', '#D97706', '#16A34A', '#7C3AED', '#DC2626', '#0891B2', '#DB2777'];
      return {
        x: custs.map(c => c.customer),
        y: custs.map(c => c.gross_revenue),
        name: String(yr),
        type: 'bar',
        marker: { color: colors[i % colors.length], cornerradius: 3 },
        text: custs.map(c => fmt(c.gross_revenue)),
        textposition: 'outside', cliponaxis: false,
        textfont: { size: 9, color: '#374151' },
        hovertemplate: '%{x}<br>FY' + yr + ': %{text}<extra></extra>',
      };
    });

    Plotly.newPlot(el, traces, {
      barmode: 'group',
      margin: { l: 50, r: 20, t: 40, b: 100 },
      paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
      xaxis: { tickfont: { size: 9, color: '#6B7280' }, tickangle: -30 },
      yaxis: { showticklabels: false, showgrid: false, zeroline: false },
      legend: { orientation: 'h', y: -0.35, font: { size: 11 } },
      showlegend: years.length > 1,
    }, { displayModeBar: false, responsive: true });
  }

  // ─── Customer Mix % Chart ──────────────────────────────────────────────
  function renderCustomerMixChart(years) {
    const el = document.getElementById('chartLandstarCustomerMix');
    if (!el) return;

    const colors = ['#2563EB', '#D97706', '#16A34A', '#7C3AED', '#DC2626', '#0891B2', '#DB2777'];
    const traces = years.map((yr, i) => {
      const yd = _data[String(yr)] || {};
      const custs = (yd.by_customer || []).slice(0, 5);
      return {
        x: custs.map(c => c.customer),
        y: custs.map(c => c.pct_of_total),
        name: String(yr),
        type: 'bar',
        marker: { color: colors[i % colors.length] },
        text: custs.map(c => c.pct_of_total.toFixed(1) + '%'),
        textposition: 'outside', cliponaxis: false,
        textfont: { size: 9 },
        hovertemplate: '%{x}: %{y:.1f}%<extra></extra>',
      };
    });

    Plotly.newPlot(el, traces, {
      barmode: 'group',
      margin: { l: 40, r: 20, t: 40, b: 100 },
      paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
      xaxis: { tickfont: { size: 9, color: '#6B7280' }, tickangle: -30 },
      yaxis: { showticklabels: false, showgrid: false, zeroline: false },
      legend: { orientation: 'h', y: -0.35, font: { size: 11 } },
      showlegend: years.length > 1,
    }, { displayModeBar: false, responsive: true });
  }

  // ─── Commission Revenue by Year Chart ──────────────────────────────────
  function renderCommissionChart(years) {
    const el = document.getElementById('chartLandstarCommission');
    if (!el) return;

    const grossData = years.map(yr => (_data[String(yr)]?.total_gross || 0));
    const commData = years.map(yr => (_data[String(yr)]?.total_commission || 0));
    const netData = years.map(yr => (_data[String(yr)]?.total_net || 0));
    const labels = years.map(String);

    Plotly.newPlot(el, [
      {
        x: labels, y: grossData, name: 'Gross Revenue', type: 'bar',
        marker: { color: '#2563EB', cornerradius: 3 },
        text: grossData.map(v => fmt(v)), textposition: 'outside', cliponaxis: false, textfont: { size: 9, color: '#2563EB' },
        hovertemplate: 'Gross: $%{y:,.0f}<extra></extra>',
      },
      {
        x: labels, y: commData, name: 'Commission Revenue', type: 'bar',
        marker: { color: '#16A34A', cornerradius: 3 },
        text: commData.map(v => fmt(v)), textposition: 'outside', cliponaxis: false, textfont: { size: 9, color: '#16A34A' },
        hovertemplate: 'Commission: $%{y:,.0f}<extra></extra>',
      },
      {
        x: labels, y: netData, name: 'Net Compensation', type: 'bar',
        marker: { color: '#D97706', cornerradius: 3 },
        text: netData.map(v => fmt(v)), textposition: 'outside', cliponaxis: false, textfont: { size: 9, color: '#D97706' },
        hovertemplate: 'Net: $%{y:,.0f}<extra></extra>',
      },
    ], {
      barmode: 'group',
      margin: { l: 50, r: 20, t: 40, b: 40 },
      paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
      xaxis: { tickfont: { size: 11, color: '#6B7280' } },
      yaxis: { showticklabels: false, showgrid: false, zeroline: false },
      legend: { orientation: 'h', y: -0.15, font: { size: 11, color: '#374151' } },
    }, { displayModeBar: false, responsive: true });
  }

  // ─── Avg Commission Rate by Year Chart ─────────────────────────────────
  function renderRateChart(years) {
    const el = document.getElementById('chartLandstarRate');
    if (!el) return;

    const rateData = years.map(yr => (_data[String(yr)]?.avg_rate || 0));
    const labels = years.map(String);

    Plotly.newPlot(el, [{
      x: labels, y: rateData,
      type: 'scatter', mode: 'lines+markers+text',
      line: { color: '#7C3AED', width: 3, shape: 'spline' },
      marker: { size: 8, color: '#7C3AED' },
      text: rateData.map(r => r.toFixed(1) + '%'),
      textposition: 'top center', cliponaxis: false,
      textfont: { size: 11, color: '#7C3AED' },
      hovertemplate: 'FY%{x}<br>Rate: %{y:.1f}%<extra></extra>',
    }], {
      margin: { l: 40, r: 20, t: 40, b: 40 },
      paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
      xaxis: { tickfont: { size: 11, color: '#6B7280' } },
      yaxis: { showticklabels: false, showgrid: false, zeroline: false },
    }, { displayModeBar: false, responsive: true });
  }

  // ─── Customer Revenue Table (Top 10 + Other) ──────────────────────────
  function renderCustomerTable(years) {
    const head = document.getElementById('landstarCustomerHead');
    const body = document.getElementById('landstarCustomerBody');
    if (!head || !body) return;

    const sortYear = years.length >= 2 ? years[years.length - 2] : years[years.length - 1];
    const COLORS = ['#2563EB','#D97706','#16A34A','#7C3AED','#DC2626','#0891B2','#DB2777','#4F46E5','#059669','#EA580C'];

    // Top 10 by gross revenue, union across all years, sorted by 2025
    const topCustSet = new Set();
    years.forEach(yr => {
      const custs = (_data[String(yr)]?.by_customer || [])
        .slice().sort((a, b) => b.gross_revenue - a.gross_revenue);
      custs.slice(0, 5).forEach(c => topCustSet.add(c.customer));
    });
    const topCustomers = [...topCustSet].sort((a, b) => {
      const aM = (_data[String(sortYear)]?.by_customer || []).find(r => r.customer === a);
      const bM = (_data[String(sortYear)]?.by_customer || []).find(r => r.customer === b);
      return (bM?.gross_revenue || 0) - (aM?.gross_revenue || 0);
    });

    // Header
    let hHtml = '<tr><th style="min-width:200px">Customer</th>';
    years.forEach(yr => {
      hHtml += `<th class="right" style="min-width:100px">${yr}</th>`;
      hHtml += `<th style="min-width:130px">${yr} %</th>`;
    });
    hHtml += '</tr>';
    head.innerHTML = hHtml;

    body.innerHTML = '';
    topCustomers.forEach((cust, ci) => {
      const color = COLORS[ci % COLORS.length];
      const tr = document.createElement('tr');
      let html = `<td class="label-cell"><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${color};margin-right:6px"></span>${cust}</td>`;
      years.forEach(yr => {
        const yd = _data[String(yr)] || {};
        const totalGross = yd.total_gross || 0;
        const match = (yd.by_customer || []).find(r => r.customer === cust);
        const amt = match ? match.gross_revenue : 0;
        const pct = totalGross ? (amt / totalGross * 100) : 0;
        html += `<td class="right">${fmt(amt)}</td>`;
        html += `<td><div style="display:flex;align-items:center;gap:6px">
          <div style="flex:1;background:#F3F4F6;border-radius:3px;height:14px;overflow:hidden">
            <div style="width:${Math.min(pct, 100)}%;height:100%;background:${color};border-radius:3px;transition:width 0.3s"></div>
          </div>
          <span style="font-size:11px;color:#6B7280;min-width:40px;text-align:right">${pct.toFixed(1)}%</span>
        </div></td>`;
      });
      tr.innerHTML = html;
      body.appendChild(tr);
    });

    // Other row
    const otherTr = document.createElement('tr');
    otherTr.style.borderTop = '1px solid var(--border)';
    let otherHtml = '<td class="label-cell" style="font-style:italic"><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#9CA3AF;margin-right:6px"></span>Other</td>';
    years.forEach(yr => {
      const yd = _data[String(yr)] || {};
      const totalGross = yd.total_gross || 0;
      const otherAmt = (yd.by_customer || [])
        .filter(c => !topCustSet.has(c.customer))
        .reduce((s, c) => s + c.gross_revenue, 0);
      const otherPct = totalGross ? (otherAmt / totalGross * 100) : 0;
      otherHtml += `<td class="right">${fmt(otherAmt)}</td>`;
      otherHtml += `<td><div style="display:flex;align-items:center;gap:6px">
        <div style="flex:1;background:#F3F4F6;border-radius:3px;height:14px;overflow:hidden">
          <div style="width:${Math.min(otherPct, 100)}%;height:100%;background:#9CA3AF;border-radius:3px"></div>
        </div>
        <span style="font-size:11px;color:#6B7280;min-width:40px;text-align:right">${otherPct.toFixed(1)}%</span>
      </div></td>`;
    });
    otherTr.innerHTML = otherHtml;
    body.appendChild(otherTr);

    // Total row
    const totalTr = document.createElement('tr');
    totalTr.style.fontWeight = 'bold';
    totalTr.style.borderTop = '2px solid var(--border)';
    let totalHtml = '<td class="label-cell">Total</td>';
    years.forEach(yr => {
      const total = _data[String(yr)]?.total_gross || 0;
      totalHtml += `<td class="right">${fmt(total)}</td>`;
      totalHtml += `<td style="text-align:right;font-size:11px;padding-right:4px">100.0%</td>`;
    });
    totalTr.innerHTML = totalHtml;
    body.appendChild(totalTr);
  }

  // ─── Top 10 Customers by Agent Commission ─────────────────────────────
  function renderTopCommissionTable(years) {
    const head = document.getElementById('landstarTopCommHead');
    const body = document.getElementById('landstarTopCommBody');
    if (!head || !body) return;

    const sortYear = years.length >= 2 ? years[years.length - 2] : years[years.length - 1];
    const COLORS = ['#7C3AED','#2563EB','#D97706','#16A34A','#DC2626','#0891B2','#DB2777','#4F46E5','#059669','#EA580C'];

    // Top 10 by agent commission, union across all years, sorted by 2025
    const topCustSet = new Set();
    years.forEach(yr => {
      const custs = (_data[String(yr)]?.by_customer || [])
        .slice().sort((a, b) => b.agent_commission - a.agent_commission);
      custs.slice(0, 5).forEach(c => topCustSet.add(c.customer));
    });
    const topCustomers = [...topCustSet].sort((a, b) => {
      const aM = (_data[String(sortYear)]?.by_customer || []).find(r => r.customer === a);
      const bM = (_data[String(sortYear)]?.by_customer || []).find(r => r.customer === b);
      return (bM?.agent_commission || 0) - (aM?.agent_commission || 0);
    });

    // Header
    let hHtml = '<tr><th style="min-width:200px">Customer</th>';
    years.forEach(yr => {
      hHtml += `<th class="right" style="min-width:90px">${yr}</th>`;
      hHtml += `<th style="min-width:130px">${yr} %</th>`;
    });
    hHtml += '</tr>';
    head.innerHTML = hHtml;

    body.innerHTML = '';
    topCustomers.forEach((cust, ci) => {
      const color = COLORS[ci % COLORS.length];
      const tr = document.createElement('tr');
      let html = `<td class="label-cell"><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${color};margin-right:6px"></span>${cust}</td>`;
      years.forEach(yr => {
        const yd = _data[String(yr)] || {};
        const totalAgent = yd.total_agent || 0;
        const match = (yd.by_customer || []).find(r => r.customer === cust);
        const amt = match ? match.agent_commission : 0;
        const pct = totalAgent ? (amt / totalAgent * 100) : 0;
        html += `<td class="right">${fmt(amt)}</td>`;
        html += `<td><div style="display:flex;align-items:center;gap:6px">
          <div style="flex:1;background:#F3F4F6;border-radius:3px;height:14px;overflow:hidden">
            <div style="width:${Math.min(pct, 100)}%;height:100%;background:${color};border-radius:3px;transition:width 0.3s"></div>
          </div>
          <span style="font-size:11px;color:#6B7280;min-width:40px;text-align:right">${pct.toFixed(1)}%</span>
        </div></td>`;
      });
      tr.innerHTML = html;
      body.appendChild(tr);
    });

    // Other row
    const otherTr = document.createElement('tr');
    otherTr.style.borderTop = '1px solid var(--border)';
    let otherHtml = '<td class="label-cell" style="font-style:italic"><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#9CA3AF;margin-right:6px"></span>Other</td>';
    years.forEach(yr => {
      const yd = _data[String(yr)] || {};
      const totalAgent = yd.total_agent || 0;
      const otherAmt = (yd.by_customer || [])
        .filter(c => !topCustSet.has(c.customer))
        .reduce((s, c) => s + c.agent_commission, 0);
      const otherPct = totalAgent ? (otherAmt / totalAgent * 100) : 0;
      otherHtml += `<td class="right">${fmt(otherAmt)}</td>`;
      otherHtml += `<td><div style="display:flex;align-items:center;gap:6px">
        <div style="flex:1;background:#F3F4F6;border-radius:3px;height:14px;overflow:hidden">
          <div style="width:${Math.min(otherPct, 100)}%;height:100%;background:#9CA3AF;border-radius:3px"></div>
        </div>
        <span style="font-size:11px;color:#6B7280;min-width:40px;text-align:right">${otherPct.toFixed(1)}%</span>
      </div></td>`;
    });
    otherTr.innerHTML = otherHtml;
    body.appendChild(otherTr);

    // Total row
    const totalTr = document.createElement('tr');
    totalTr.style.fontWeight = 'bold';
    totalTr.style.borderTop = '2px solid var(--border)';
    let totalHtml = '<td class="label-cell">Total</td>';
    years.forEach(yr => {
      const totalAgent = _data[String(yr)]?.total_agent || 0;
      totalHtml += `<td class="right">${fmt(totalAgent)}</td>`;
      totalHtml += `<td style="text-align:right;font-size:11px;padding-right:4px">100.0%</td>`;
    });
    totalTr.innerHTML = totalHtml;
    body.appendChild(totalTr);
  }

  // ─── Top 10 Customers by Shipments ────────────────────────────────────
  function renderTopShipmentsTable(years) {
    const head = document.getElementById('landstarTopShipmentsHead');
    const body = document.getElementById('landstarTopShipmentsBody');
    if (!head || !body) return;

    const sortYear = years.length >= 2 ? years[years.length - 2] : years[years.length - 1];
    const COLORS = ['#0891B2','#2563EB','#16A34A','#D97706','#7C3AED','#DC2626','#DB2777','#4F46E5','#059669','#EA580C'];

    // Top 10 by shipments (net of deductions), sorted by sortYear
    const topCustSet = new Set();
    years.forEach(yr => {
      const custs = (_data[String(yr)]?.by_customer || [])
        .slice().sort((a, b) => b.shipments - a.shipments);
      custs.slice(0, 5).forEach(c => topCustSet.add(c.customer));
    });
    const topCustomers = [...topCustSet].sort((a, b) => {
      const aM = (_data[String(sortYear)]?.by_customer || []).find(r => r.customer === a);
      const bM = (_data[String(sortYear)]?.by_customer || []).find(r => r.customer === b);
      return (bM?.shipments || 0) - (aM?.shipments || 0);
    });

    // Find max shipments across all years for bar scaling
    let maxShipments = 0;
    years.forEach(yr => {
      (_data[String(yr)]?.by_customer || []).forEach(c => {
        if (c.shipments > maxShipments) maxShipments = c.shipments;
      });
    });

    // Header
    let hHtml = '<tr><th style="min-width:200px">Customer</th>';
    years.forEach(yr => {
      hHtml += `<th class="right" style="min-width:60px">${yr} #</th>`;
      hHtml += `<th style="min-width:130px">${yr} %</th>`;
    });
    hHtml += '</tr>';
    head.innerHTML = hHtml;

    // Total shipments per year for percentage calc
    const yearTotals = {};
    years.forEach(yr => { yearTotals[yr] = _data[String(yr)]?.num_shipments || 0; });

    body.innerHTML = '';
    topCustomers.forEach((cust, ci) => {
      const color = COLORS[ci % COLORS.length];
      const tr = document.createElement('tr');
      let html = `<td class="label-cell"><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${color};margin-right:6px"></span>${cust}</td>`;
      years.forEach(yr => {
        const match = (_data[String(yr)]?.by_customer || []).find(r => r.customer === cust);
        const ships = match ? match.shipments : 0;
        const pct = yearTotals[yr] ? (ships / yearTotals[yr] * 100) : 0;
        const barW = maxShipments ? (ships / maxShipments * 100) : 0;
        html += `<td class="right">${ships.toLocaleString()}</td>`;
        html += `<td><div style="display:flex;align-items:center;gap:6px">
          <div style="flex:1;background:#F3F4F6;border-radius:3px;height:14px;overflow:hidden">
            <div style="width:${barW}%;height:100%;background:${color};border-radius:3px;transition:width 0.3s"></div>
          </div>
          <span style="font-size:11px;color:#6B7280;min-width:40px;text-align:right">${pct.toFixed(1)}%</span>
        </div></td>`;
      });
      tr.innerHTML = html;
      body.appendChild(tr);
    });

    // Other row
    const otherTr = document.createElement('tr');
    otherTr.style.borderTop = '1px solid var(--border)';
    let otherHtml = '<td class="label-cell" style="font-style:italic"><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#9CA3AF;margin-right:6px"></span>Other</td>';
    years.forEach(yr => {
      const allCusts = _data[String(yr)]?.by_customer || [];
      const otherShips = allCusts
        .filter(c => !topCustSet.has(c.customer))
        .reduce((s, c) => s + c.shipments, 0);
      const pct = yearTotals[yr] ? (otherShips / yearTotals[yr] * 100) : 0;
      const barW = maxShipments ? (otherShips / maxShipments * 100) : 0;
      otherHtml += `<td class="right">${otherShips.toLocaleString()}</td>`;
      otherHtml += `<td><div style="display:flex;align-items:center;gap:6px">
        <div style="flex:1;background:#F3F4F6;border-radius:3px;height:14px;overflow:hidden">
          <div style="width:${barW}%;height:100%;background:#9CA3AF;border-radius:3px"></div>
        </div>
        <span style="font-size:11px;color:#6B7280;min-width:40px;text-align:right">${pct.toFixed(1)}%</span>
      </div></td>`;
    });
    otherTr.innerHTML = otherHtml;
    body.appendChild(otherTr);

    // Total row
    const totalTr = document.createElement('tr');
    totalTr.style.fontWeight = 'bold';
    totalTr.style.borderTop = '2px solid var(--border)';
    let totalHtml = '<td class="label-cell">Total</td>';
    years.forEach(yr => {
      totalHtml += `<td class="right">${(yearTotals[yr] || 0).toLocaleString()}</td>`;
      totalHtml += `<td style="text-align:right;font-size:11px;padding-right:4px">100.0%</td>`;
    });
    totalTr.innerHTML = totalHtml;
    body.appendChild(totalTr);
  }

  // ─── Commission Detail Table ───────────────────────────────────────────
  function renderCommissionTable(years) {
    const head = document.getElementById('landstarCommissionHead');
    const body = document.getElementById('landstarCommissionBody');
    if (!head || !body) return;

    const hasYoy = years.length >= 2;
    const currentYear = years[years.length - 1];
    const priorYear = hasYoy ? years[years.length - 2] : null;

    // Collect all unique customers
    const custSet = new Set();
    years.forEach(yr => {
      (_data[String(yr)]?.by_customer || []).forEach(r => custSet.add(r.customer));
    });

    // Header: Customer | [yr Commission $] [yr Rate] ... | YoY
    let hHtml = '<tr><th>Customer</th>';
    years.forEach(yr => {
      hHtml += `<th class="right">${yr} Comm $</th>`;
      hHtml += `<th class="right">${yr} Net $</th>`;
      hHtml += `<th class="right">${yr} Rate</th>`;
      hHtml += `<th class="right">${yr} #</th>`;
    });
    if (hasYoy) {
      hHtml += '<th class="right">YoY Comm $</th><th class="right">YoY %</th>';
    }
    hHtml += '</tr>';
    head.innerHTML = hHtml;

    // Build rows
    const customers = [...custSet].map(cust => {
      const row = { customer: cust };
      years.forEach(yr => {
        const match = (_data[String(yr)]?.by_customer || []).find(r => r.customer === cust);
        row[`${yr}_comm`] = match ? match.commission_revenue : 0;
        row[`${yr}_net`] = match ? match.net_compensation : 0;
        row[`${yr}_rate`] = match ? match.avg_rate : 0;
        row[`${yr}_ships`] = match ? match.shipments : 0;
      });
      return row;
    });
    customers.sort((a, b) => (b[`${currentYear}_comm`] || 0) - (a[`${currentYear}_comm`] || 0));

    body.innerHTML = '';
    customers.forEach(row => {
      const tr = document.createElement('tr');
      let html = `<td class="label-cell">${row.customer}</td>`;
      years.forEach(yr => {
        html += `<td class="right">${fmt(row[`${yr}_comm`])}</td>`;
        html += `<td class="right">${fmt(row[`${yr}_net`])}</td>`;
        html += `<td class="right">${(row[`${yr}_rate`] || 0).toFixed(1)}%</td>`;
        html += `<td class="right">${(row[`${yr}_ships`] || 0).toLocaleString()}</td>`;
      });
      if (hasYoy) {
        const currComm = row[`${currentYear}_comm`] || 0;
        const priorComm = row[`${priorYear}_comm`] || 0;
        const yoyAbs = currComm - priorComm;
        const yoyPctVal = priorComm !== 0 ? (yoyAbs / Math.abs(priorComm) * 100) : (currComm !== 0 ? 100 : 0);
        const cls = yoyAbs >= 0 ? 'var-green' : 'var-red';
        const sign = yoyAbs >= 0 ? '+' : '';
        html += `<td class="right ${cls}">${sign}${fmt(yoyAbs)}</td>`;
        html += `<td class="right ${cls}">${sign}${yoyPctVal.toFixed(1)}%</td>`;
      }
      tr.innerHTML = html;
      body.appendChild(tr);
    });

    // Total row
    const totalTr = document.createElement('tr');
    totalTr.style.fontWeight = 'bold';
    totalTr.style.borderTop = '2px solid var(--border)';
    let totalHtml = '<td class="label-cell">Total</td>';
    years.forEach(yr => {
      const yd = _data[String(yr)] || {};
      totalHtml += `<td class="right">${fmt(yd.total_commission || 0)}</td>`;
      totalHtml += `<td class="right">${fmt(yd.total_net || 0)}</td>`;
      totalHtml += `<td class="right">${(yd.avg_rate || 0).toFixed(1)}%</td>`;
      totalHtml += `<td class="right">${(yd.num_shipments || 0).toLocaleString()}</td>`;
    });
    if (hasYoy) {
      const currComm = _data[String(currentYear)]?.total_commission || 0;
      const priorComm = _data[String(priorYear)]?.total_commission || 0;
      const yoyAbs = currComm - priorComm;
      const yoyPct = priorComm !== 0 ? (yoyAbs / Math.abs(priorComm) * 100) : 0;
      const cls = yoyAbs >= 0 ? 'var-green' : 'var-red';
      const sign = yoyAbs >= 0 ? '+' : '';
      totalHtml += `<td class="right ${cls}">${sign}${fmt(yoyAbs)}</td>`;
      totalHtml += `<td class="right ${cls}">${sign}${yoyPct.toFixed(1)}%</td>`;
    }
    totalTr.innerHTML = totalHtml;
    body.appendChild(totalTr);
  }

  return { load, uploadFile };
})();

window.SalesLandstarPage = SalesLandstarPage;
