/**
 * payroll.js — Payroll Analysis page
 */
const PayrollPage = (() => {
  const fmt = Charts.fmt;

  async function load() {
    window.App.showSpinner();
    try {
      const data = await API.getPayroll();
      if (data.error) { window.App.showError(data.error); return; }
      render(data);
    } catch (e) {
      window.App.showError('Failed to load Payroll: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
    // Load contractor payment data
    try {
      const cpData = await API.getContractorPayments();
      if (cpData && !cpData.error) {
        renderContractorSection(cpData);
      }
    } catch (_) {}
  }

  function render(data) {
    const { yearly, current_year, top_employees } = data;

    document.getElementById('payrollEmpty').style.display = 'none';
    document.getElementById('payrollDashboard').style.display = '';

    // KPI cards for current year
    const cur = yearly.find(y => y.year === current_year);
    const pri = yearly.length >= 2 ? yearly[yearly.length - 2] : null;
    renderKpis(cur, pri, current_year);

    // Charts
    Charts.payrollHeadcountBar(yearly, 'chartPayrollHeadcount');
    Charts.payrollCostBar(yearly, 'chartPayrollCost');
    Charts.payrollAvgCostLine(yearly, 'chartPayrollAvgCost');
    Charts.payrollCostPerHourLine(yearly, 'chartPayrollCostPerHour');

    // Payroll ÷ Revenue ratio (async — depends on P&L which we fetch here)
    renderPayrollToRevenueChart(yearly);

    // Top employees table
    renderTopEmployees(top_employees, current_year);

    // Payroll cost + headcount by work location
    API.getPayrollByLocation().then(locData => {
      if (locData && !locData.error) renderLocationTables(locData, current_year);
    }).catch(() => {});

    // Yearly summary table
    renderYearlySummary(yearly);
  }

  function renderKpis(cur, pri, currentYear) {
    const container = document.getElementById('payrollKpiRow');
    if (!container || !cur) return;

    function delta(curVal, priVal, isCost) {
      if (!pri) return '';
      const d = curVal - priVal;
      const pct = priVal ? ((d / Math.abs(priVal)) * 100).toFixed(1) : '0.0';
      const favorable = isCost ? d <= 0 : d >= 0;
      const cls = favorable ? 'up' : 'down';
      const arrow = favorable ? '▲' : '▼';
      const sign = d >= 0 ? '+' : '';
      return `<span class="kpi-delta ${cls}">${arrow} ${sign}${pct}%</span>
              <div class="kpi-sub">FY${pri.year}: ${fmt(priVal)}</div>`;
    }

    function deltaCount(curVal, priVal) {
      if (!pri) return '';
      const d = curVal - priVal;
      const sign = d >= 0 ? '+' : '';
      const cls = d >= 0 ? 'up' : 'down';
      const arrow = d >= 0 ? '▲' : '▼';
      return `<span class="kpi-delta ${cls}">${arrow} ${sign}${d}</span>
              <div class="kpi-sub">FY${pri.year}: ${priVal}</div>`;
    }

    container.innerHTML = `
      <div class="kpi-card blue">
        <div class="kpi-label">Headcount</div>
        <div class="kpi-value">${cur.headcount}</div>
        ${deltaCount(cur.headcount, pri ? pri.headcount : 0)}
      </div>
      <div class="kpi-card green">
        <div class="kpi-label">Total Payroll Cost</div>
        <div class="kpi-value">${fmt(cur.total_cost)}</div>
        ${delta(cur.total_cost, pri ? pri.total_cost : 0, true)}
      </div>
      <div class="kpi-card blue">
        <div class="kpi-label">Avg Cost / Employee</div>
        <div class="kpi-value">${fmt(cur.avg_cost_per_emp)}</div>
        ${delta(cur.avg_cost_per_emp, pri ? pri.avg_cost_per_emp : 0, true)}
      </div>
      <div class="kpi-card yellow">
        <div class="kpi-label">Cost / Hour</div>
        <div class="kpi-value">$${cur.cost_per_hour.toFixed(2)}</div>
        ${pri ? (() => {
          const d = cur.cost_per_hour - pri.cost_per_hour;
          const pct = pri.cost_per_hour ? ((d / pri.cost_per_hour) * 100).toFixed(1) : '0.0';
          const cls = d <= 0 ? 'up' : 'down';
          const arrow = d <= 0 ? '▲' : '▼';
          const sign = d >= 0 ? '+' : '';
          return `<span class="kpi-delta ${cls}">${arrow} ${sign}${pct}%</span>
                  <div class="kpi-sub">FY${pri.year}: $${pri.cost_per_hour.toFixed(2)}</div>`;
        })() : ''}
      </div>
    `;
  }

  async function renderPayrollToRevenueChart(_yearlyUnused) {
    const el = document.getElementById('chartPayrollToRevenue');
    if (!el) { console.warn('[payroll] chartPayrollToRevenue element missing'); return; }

    function fallback(msg) {
      el.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#9CA3AF;font-size:13px;text-align:center;padding:20px">${msg}</div>`;
    }

    if (typeof Plotly === 'undefined') { fallback('Plotly not loaded — reload the page (Cmd+R).'); return; }

    // Single authoritative server-side payload: payroll totals + revenue totals
    // per year, pre-joined. No client-side parsing of P&L shapes.
    let payload = null;
    try {
      payload = await API.getPayrollRevenueRatio();
    } catch (e) {
      fallback('Could not load ratio: ' + (e.message || e));
      return;
    }

    if (!payload || payload.error) {
      fallback(payload && payload.error ? payload.error : 'No data available.');
      return;
    }

    const rows = Array.isArray(payload.yearly) ? payload.yearly : [];
    if (!rows.length) { fallback('No payroll data loaded yet.'); return; }

    const hasAny = rows.some(r => r.ratio_pct != null);
    if (!hasAny) {
      fallback(
        'No revenue data available for the payroll years.<br>' +
        'Load QuickBooks transactions (Financials → Overview → Upload CSV) to see the ratio.'
      );
      return;
    }

    const labels  = rows.map(r => r.year);
    const pctVals = rows.map(r => r.ratio_pct);
    const text    = rows.map(r => r.ratio_pct == null ? 'n/a' : r.ratio_pct.toFixed(1) + '%');
    const hover   = rows.map(r =>
      r.ratio_pct == null
        ? `FY${r.year}<br>Payroll: ${fmt(r.payroll_cost)}<br>Revenue: no data`
        : `FY${r.year}<br>Payroll: ${fmt(r.payroll_cost)}<br>Revenue: ${fmt(r.revenue)}<br>Ratio: ${r.ratio_pct.toFixed(2)}%`
    );
    const colors  = pctVals.map(v => v == null ? '#CBD5E1' : v >= 45 ? '#DC2626' : v >= 30 ? '#D97706' : '#16A34A');

    try {
      Plotly.newPlot(el, [
        {
          x: labels,
          y: pctVals.map(v => v == null ? 0 : v),
          type: 'bar',
          name: 'Payroll ÷ Revenue',
          marker: { color: colors },
          text: text,
          textposition: 'outside',
          cliponaxis: false,
          hovertext: hover,
          hoverinfo: 'text',
        },
        {
          x: labels,
          y: pctVals.map(v => v == null ? null : v),
          type: 'scatter',
          mode: 'lines+markers',
          name: 'Trend',
          line: { color: '#1E40AF', width: 2 },
          marker: { size: 7, color: '#1E40AF' },
          hoverinfo: 'skip',
        },
      ], {
        margin: { t: 20, b: 50, l: 60, r: 20 },
        yaxis: { title: 'Payroll as % of Revenue', ticksuffix: '%', gridcolor: '#F1F5F9', zeroline: false },
        xaxis: { tickmode: 'array', tickvals: labels, ticktext: labels.map(y => 'FY' + y) },
        legend: { orientation: 'h', y: -0.22 },
        font: { family: 'DM Sans, system-ui, sans-serif' },
        paper_bgcolor: 'transparent',
        plot_bgcolor: 'transparent',
      }, { responsive: true, displayModeBar: false });
    } catch (err) {
      console.error('[payroll] chart render failed:', err);
      fallback('Chart render error: ' + (err.message || err));
    }
  }

  function renderTopEmployees(employees, currentYear) {
    const container = document.getElementById('payrollTopEmployees');
    if (!container || !employees || !employees.length) return;

    const maxCost = Math.max(...employees.map(e => e.total_cost), 1);

    const rows = employees.map((e, i) => {
      const barWidth = (e.total_cost / maxCost * 100).toFixed(1);
      return `
        <tr>
          <td style="width:30px;color:#999;font-size:11px;text-align:center">${i + 1}</td>
          <td style="font-weight:600;font-size:12px">${e.name}</td>
          <td style="text-align:right;font-size:12px">${fmt(e.gross)}</td>
          <td style="text-align:right;font-size:12px;font-weight:600">${fmt(e.total_cost)}</td>
          <td style="width:200px">
            <div style="background:#E5E7EB;border-radius:3px;height:16px;overflow:hidden">
              <div style="background:#2E75B6;height:100%;width:${barWidth}%;border-radius:3px"></div>
            </div>
          </td>
          <td style="text-align:right;font-size:12px">${e.hours.toLocaleString(undefined, {maximumFractionDigits: 0})}</td>
          <td style="text-align:right;font-size:12px">${e.pay_periods}</td>
        </tr>`;
    }).join('');

    container.innerHTML = `
      <div class="chart-card">
        <div class="chart-title" style="font-size:14px;margin-bottom:12px">Top Employees by Total Payroll Cost — FY${currentYear}</div>
        <table style="width:100%;border-collapse:collapse;font-size:12px">
          <thead>
            <tr style="border-bottom:2px solid #E5E7EB">
              <th style="width:30px;text-align:center;padding:8px 4px;color:#666;font-size:10px;text-transform:uppercase">#</th>
              <th style="text-align:left;padding:8px 4px;color:#666;font-size:10px;text-transform:uppercase">Employee</th>
              <th style="text-align:right;padding:8px 4px;color:#666;font-size:10px;text-transform:uppercase">Gross Pay</th>
              <th style="text-align:right;padding:8px 4px;color:#666;font-size:10px;text-transform:uppercase">Total Cost</th>
              <th style="padding:8px 4px;color:#666;font-size:10px;text-transform:uppercase"></th>
              <th style="text-align:right;padding:8px 4px;color:#666;font-size:10px;text-transform:uppercase">Hours</th>
              <th style="text-align:right;padding:8px 4px;color:#666;font-size:10px;text-transform:uppercase">Pay Periods</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderLocationTables(locData, currentYear) {
    const costEl = document.getElementById('payrollLocCostTable');
    const hcEl   = document.getElementById('payrollLocHcTable');
    if (!costEl && !hcEl) return;

    const { years, locations } = locData;
    const priorYear = years.length >= 2 ? years[years.length - 2] : null;
    const GREEN = '#16A34A';
    const RED   = '#DC2626';

    const LOC_LABELS = {
      'Miami Warehouse':   '🏭 Miami Warehouse',
      'Austin Warehouse':  '🏭 Austin Warehouse',
      'Round Rock Office': '🏢 Round Rock Office',
      'Other':             '· Other / Unassigned',
    };

    function getRow(loc, yr) {
      return (locData[loc] || []).find(r => r.year === yr) || { total_cost: 0, total_gross: 0, headcount: 0 };
    }

    // ── shared helpers ──────────────────────────────────────────────────────
    function th(label, align = 'right') {
      return `<th style="text-align:${align};padding:8px 10px;color:#6B7280;font-size:10px;text-transform:uppercase;letter-spacing:.5px">${label}</th>`;
    }

    // ── Table 1: Payroll Cost by Work Location ──────────────────────────────
    if (costEl) {
      const costHeader = `<tr style="border-bottom:2px solid #E5E7EB">
        ${th('Work Location', 'left')}
        ${th('Headcount', 'center')}
        ${th('Total Gross')}
        ${th('Total Payroll Cost')}
        ${th('Avg Cost / Emp')}
        ${priorYear ? th('YoY $') + th('YoY %') : ''}
      </tr>`;

      function buildCostRow(label, cur, pri, isBold) {
        const yoyAbs  = pri != null ? cur.total_cost - pri.total_cost : null;
        const yoyPct  = pri && pri.total_cost ? (yoyAbs / Math.abs(pri.total_cost) * 100) : null;
        const yoyColor = yoyAbs == null ? '#888' : yoyAbs <= 0 ? GREEN : RED;
        const avgCost  = cur.headcount ? cur.total_cost / cur.headcount : 0;
        const bold     = isBold ? 'font-weight:700' : '';
        const rowBg    = isBold ? 'background:#F8FAFC;border-top:2px solid #E5E7EB' : 'border-bottom:1px solid #F3F4F6';
        const sign     = yoyAbs != null && yoyAbs >= 0 ? '+' : '';
        return `<tr style="${rowBg}">
          <td style="padding:10px;font-size:12px;${bold}">${label}</td>
          <td style="padding:10px;text-align:center;font-size:12px;${bold}">${cur.headcount}</td>
          <td style="padding:10px;text-align:right;font-size:12px">${fmt(cur.total_gross)}</td>
          <td style="padding:10px;text-align:right;font-size:12px;${bold}">${fmt(cur.total_cost)}</td>
          <td style="padding:10px;text-align:right;font-size:12px">${cur.headcount ? fmt(avgCost) : '—'}</td>
          ${priorYear ? `
            <td style="padding:10px;text-align:right;font-size:12px;font-weight:600;color:${yoyColor}">${yoyAbs != null ? sign + fmt(yoyAbs) : '—'}</td>
            <td style="padding:10px;text-align:right;font-size:12px;color:${yoyColor}">${yoyPct != null ? (yoyPct >= 0 ? '+' : '') + yoyPct.toFixed(1) + '%' : '—'}</td>
          ` : ''}
        </tr>`;
      }

      const costRows = locations.map(loc =>
        buildCostRow(LOC_LABELS[loc] || loc, getRow(loc, currentYear), priorYear ? getRow(loc, priorYear) : null, false)
      ).join('');

      const costTotal = buildCostRow(
        'Total Payroll Cost',
        { headcount: locations.reduce((s, l) => s + getRow(l, currentYear).headcount, 0),
          total_gross: locations.reduce((s, l) => s + getRow(l, currentYear).total_gross, 0),
          total_cost:  locations.reduce((s, l) => s + getRow(l, currentYear).total_cost, 0) },
        priorYear ? { headcount: locations.reduce((s, l) => s + getRow(l, priorYear).headcount, 0),
          total_gross: locations.reduce((s, l) => s + getRow(l, priorYear).total_gross, 0),
          total_cost:  locations.reduce((s, l) => s + getRow(l, priorYear).total_cost, 0) } : null,
        true
      );

      costEl.innerHTML = `
        <div class="chart-card">
          <div class="chart-title" style="font-size:14px;margin-bottom:12px">Payroll Cost by Work Location — FY${currentYear}</div>
          <div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12px">
            <thead>${costHeader}</thead>
            <tbody>${costRows}${costTotal}</tbody>
          </table></div>
        </div>`;
    }

    // ── Table 2: Headcount by Work Location (all years) ─────────────────────
    if (hcEl) {
      const hcHeader = `<tr style="border-bottom:2px solid #E5E7EB">
        ${th('Work Location', 'left')}
        ${years.map(yr => th(`FY ${yr}`)).join('')}
        ${priorYear ? th('YoY Δ') + th('YoY %') : ''}
      </tr>`;

      function buildHcRow(label, getVal, isBold) {
        const curVal  = getVal(years[years.length - 1]);
        const priVal  = priorYear ? getVal(priorYear) : null;
        const delta   = priVal != null ? curVal - priVal : null;
        const pct     = priVal ? (delta / Math.abs(priVal) * 100) : null;
        const color   = delta == null ? '#888' : delta >= 0 ? GREEN : RED;
        const bold    = isBold ? 'font-weight:700' : '';
        const rowBg   = isBold ? 'background:#F8FAFC;border-top:2px solid #E5E7EB' : 'border-bottom:1px solid #F3F4F6';
        const sign    = delta != null && delta >= 0 ? '+' : '';
        return `<tr style="${rowBg}">
          <td style="padding:10px;font-size:12px;${bold}">${label}</td>
          ${years.map(yr => `<td style="padding:10px;text-align:right;font-size:12px;${bold}">${getVal(yr)}</td>`).join('')}
          ${priorYear ? `
            <td style="padding:10px;text-align:right;font-size:12px;font-weight:600;color:${color}">${delta != null ? sign + delta : '—'}</td>
            <td style="padding:10px;text-align:right;font-size:12px;color:${color}">${pct != null ? (pct >= 0 ? '+' : '') + pct.toFixed(1) + '%' : '—'}</td>
          ` : ''}
        </tr>`;
      }

      const hcRows = locations.map(loc =>
        buildHcRow(LOC_LABELS[loc] || loc, yr => getRow(loc, yr).headcount, false)
      ).join('');

      const hcTotal = buildHcRow(
        'Total Headcount',
        yr => locations.reduce((s, l) => s + getRow(l, yr).headcount, 0),
        true
      );

      hcEl.innerHTML = `
        <div class="chart-card">
          <div class="chart-title" style="font-size:14px;margin-bottom:12px">Headcount by Work Location</div>
          <div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12px">
            <thead>${hcHeader}</thead>
            <tbody>${hcRows}${hcTotal}</tbody>
          </table></div>
        </div>`;
    }
  }

  function renderYearlySummary(yearly) {
    const container = document.getElementById('payrollYearlySummary');
    if (!container || !yearly || !yearly.length) return;

    const rows = yearly.map((y, i) => {
      const prev = i > 0 ? yearly[i - 1] : null;
      const costChange = prev ? ((y.total_cost - prev.total_cost) / prev.total_cost * 100).toFixed(1) : '—';
      const hcChange = prev ? (y.headcount - prev.headcount) : null;
      const GREEN = '#16A34A';
      const RED = '#DC2626';

      return `
        <tr style="border-bottom:1px solid #F3F4F6">
          <td style="padding:10px 8px;font-weight:700">${y.year}</td>
          <td style="padding:10px 8px;text-align:center">${y.headcount}
            ${hcChange !== null ? `<span style="font-size:10px;color:${hcChange >= 0 ? GREEN : RED};margin-left:4px">${hcChange >= 0 ? '+' : ''}${hcChange}</span>` : ''}
          </td>
          <td style="padding:10px 8px;text-align:right">${fmt(y.total_gross)}</td>
          <td style="padding:10px 8px;text-align:right;font-weight:600">${fmt(y.total_cost)}</td>
          <td style="padding:10px 8px;text-align:right;color:${costChange !== '—' && parseFloat(costChange) <= 0 ? GREEN : costChange !== '—' ? RED : '#888'}">
            ${costChange !== '—' ? (parseFloat(costChange) >= 0 ? '+' : '') + costChange + '%' : '—'}
          </td>
          <td style="padding:10px 8px;text-align:right">${y.total_hours.toLocaleString(undefined, {maximumFractionDigits: 0})}</td>
          <td style="padding:10px 8px;text-align:right">${fmt(y.avg_cost_per_emp)}</td>
          <td style="padding:10px 8px;text-align:right">$${y.cost_per_hour.toFixed(2)}</td>
        </tr>`;
    }).join('');

    container.innerHTML = `
      <div class="chart-card">
        <div class="chart-title" style="font-size:14px;margin-bottom:12px">Yearly Payroll Summary (2020–2025)</div>
        <table style="width:100%;border-collapse:collapse;font-size:12px">
          <thead>
            <tr style="border-bottom:2px solid #E5E7EB">
              <th style="text-align:left;padding:8px;color:#666;font-size:10px;text-transform:uppercase">Year</th>
              <th style="text-align:center;padding:8px;color:#666;font-size:10px;text-transform:uppercase">Headcount</th>
              <th style="text-align:right;padding:8px;color:#666;font-size:10px;text-transform:uppercase">Total Gross</th>
              <th style="text-align:right;padding:8px;color:#666;font-size:10px;text-transform:uppercase">Total Cost</th>
              <th style="text-align:right;padding:8px;color:#666;font-size:10px;text-transform:uppercase">YoY Change</th>
              <th style="text-align:right;padding:8px;color:#666;font-size:10px;text-transform:uppercase">Total Hours</th>
              <th style="text-align:right;padding:8px;color:#666;font-size:10px;text-transform:uppercase">Avg Cost/Emp</th>
              <th style="text-align:right;padding:8px;color:#666;font-size:10px;text-transform:uppercase">Cost/Hour</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
      </div>
    `;
  }

  /* ── Contractor Payments Section ── */

  function renderContractorSection(data) {
    const section = document.getElementById('contractorPayrollSection');
    if (!section) return;
    const emptyState = document.getElementById('contractorPayEmpty');
    if (emptyState) emptyState.style.display = 'none';

    const { yearly, top_contractors, current_year } = data;
    const totalPaid = yearly.reduce((s, y) => s + y.total_paid, 0);
    const curYear = yearly.find(y => y.year === current_year);
    const prevYear = yearly.find(y => y.year === current_year - 1);

    // KPI row
    const kpiContainer = document.getElementById('contractorPayKpiRow');
    if (kpiContainer) {
      const yoyPct = prevYear ? ((curYear.total_paid - prevYear.total_paid) / prevYear.total_paid * 100).toFixed(1) : null;
      kpiContainer.innerHTML = `
        <div class="kpi-card blue">
          <div class="kpi-label">Contractors ${current_year}</div>
          <div class="kpi-value">${curYear ? curYear.contractors : 0}</div>
        </div>
        <div class="kpi-card green">
          <div class="kpi-label">Total Paid (All Time)</div>
          <div class="kpi-value">${fmt(totalPaid)}</div>
        </div>
        <div class="kpi-card yellow">
          <div class="kpi-label">Paid ${current_year}</div>
          <div class="kpi-value">${fmt(curYear ? curYear.total_paid : 0)}</div>
          ${yoyPct ? `<span class="kpi-delta ${parseFloat(yoyPct) <= 0 ? 'up' : 'down'}">${parseFloat(yoyPct) >= 0 ? '+' : ''}${yoyPct}% vs ${current_year - 1}</span>` : ''}
        </div>
        <div class="kpi-card navy">
          <div class="kpi-label">Total Payments</div>
          <div class="kpi-value">${yearly.reduce((s, y) => s + y.payments, 0).toLocaleString()}</div>
        </div>
      `;
    }

    // Yearly summary
    const yearlyContainer = document.getElementById('contractorPayYearly');
    if (yearlyContainer) {
      const GREEN = '#16A34A';
      const RED = '#DC2626';

      const rows = yearly.map((y, i) => {
        const prev = i > 0 ? yearly[i - 1].total_paid : null;
        const chg = prev ? ((y.total_paid - prev) / prev * 100).toFixed(1) : '—';

        return `<tr style="border-bottom:1px solid #F3F4F6">
          <td style="padding:10px 8px;font-weight:700">${y.year}</td>
          <td style="padding:10px 8px;text-align:center">${y.contractors}</td>
          <td style="padding:10px 8px;text-align:center">${y.payments}</td>
          <td style="padding:10px 8px;text-align:right;font-weight:600">${fmt(y.total_paid)}</td>
          <td style="padding:10px 8px;text-align:right;color:${chg !== '—' && parseFloat(chg) <= 0 ? GREEN : chg !== '—' ? RED : '#888'}">
            ${chg !== '—' ? (parseFloat(chg) >= 0 ? '+' : '') + chg + '%' : '—'}
          </td>
          <td style="padding:10px 8px;text-align:right">${fmt(y.avg_per_contractor)}</td>
        </tr>`;
      }).join('');

      yearlyContainer.innerHTML = `
        <div class="chart-card">
          <div class="chart-title" style="font-size:14px;margin-bottom:12px">Contractor Payments by Year — Source: Intuit Payroll</div>
          <table style="width:100%;border-collapse:collapse;font-size:12px">
            <thead>
              <tr style="border-bottom:2px solid #E5E7EB">
                <th style="text-align:left;padding:8px;color:#666;font-size:10px;text-transform:uppercase">Year</th>
                <th style="text-align:center;padding:8px;color:#666;font-size:10px;text-transform:uppercase">Contractors</th>
                <th style="text-align:center;padding:8px;color:#666;font-size:10px;text-transform:uppercase">Payments</th>
                <th style="text-align:right;padding:8px;color:#666;font-size:10px;text-transform:uppercase">Total Paid</th>
                <th style="text-align:right;padding:8px;color:#666;font-size:10px;text-transform:uppercase">YoY Change</th>
                <th style="text-align:right;padding:8px;color:#666;font-size:10px;text-transform:uppercase">Avg / Contractor</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>`;
    }

    // Top contractors
    const topContainer = document.getElementById('contractorPayTop');
    if (topContainer && top_contractors && top_contractors.length) {
      const maxPaid = top_contractors[0].total_paid || 1;

      const rows = top_contractors.map((c, i) => {
        const barWidth = (c.total_paid / maxPaid * 100).toFixed(1);
        return `<tr>
          <td style="width:30px;color:#999;font-size:11px;text-align:center">${i + 1}</td>
          <td style="font-weight:600;font-size:12px">${c.Contractor}</td>
          <td style="text-align:right;font-size:12px;font-weight:600">${fmt(c.total_paid)}</td>
          <td style="width:200px">
            <div style="background:#E5E7EB;border-radius:3px;height:16px;overflow:hidden">
              <div style="background:#D97706;height:100%;width:${barWidth}%;border-radius:3px"></div>
            </div>
          </td>
          <td style="text-align:right;font-size:12px">${c.payment_count}</td>
          <td style="text-align:right;font-size:12px">${fmt(c.avg_payment)}</td>
        </tr>`;
      }).join('');

      topContainer.innerHTML = `
        <div class="chart-card">
          <div class="chart-title" style="font-size:14px;margin-bottom:12px">Top Contractors by Total Payments</div>
          <table style="width:100%;border-collapse:collapse;font-size:12px">
            <thead>
              <tr style="border-bottom:2px solid #E5E7EB">
                <th style="width:30px;text-align:center;padding:8px 4px;color:#666;font-size:10px;text-transform:uppercase">#</th>
                <th style="text-align:left;padding:8px 4px;color:#666;font-size:10px;text-transform:uppercase">Contractor</th>
                <th style="text-align:right;padding:8px 4px;color:#666;font-size:10px;text-transform:uppercase">Total Paid</th>
                <th style="padding:8px 4px;color:#666;font-size:10px;text-transform:uppercase"></th>
                <th style="text-align:right;padding:8px 4px;color:#666;font-size:10px;text-transform:uppercase">Payments</th>
                <th style="text-align:right;padding:8px 4px;color:#666;font-size:10px;text-transform:uppercase">Avg Payment</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>`;
    }
  }

  async function uploadPayroll() {
    App.showSpinner();
    try {
      const result = await API.uploadPayroll();
      if (result.success) {
        const msg = 'Loaded ' + result.file + ' (' + result.rows + ' records)';
        if (result.overwritten) {
          App.showWarning('⚠ Payroll data overwritten — ' + msg);
        } else {
          App.showToast(msg);
        }
        await load();
      } else {
        if (result.error !== 'No file selected') App.showError(result.error);
      }
    } catch (e) {
      App.showError('Upload failed: ' + e.message);
    } finally {
      App.hideSpinner();
    }
  }

  async function uploadContractorPayments() {
    App.showSpinner();
    try {
      const result = await API.uploadContractorPayments();
      if (result.success) {
        const msg = 'Loaded ' + result.file + ' (' + result.rows + ' records)';
        if (result.overwritten) {
          App.showWarning('⚠ Contractor payments overwritten — ' + msg);
        } else {
          App.showToast(msg);
        }
        const cpData = await API.getContractorPayments();
        if (cpData && !cpData.error) renderContractorSection(cpData);
      } else {
        if (result.error !== 'No file selected') App.showError(result.error);
      }
    } catch (e) {
      App.showError('Upload failed: ' + e.message);
    } finally {
      App.hideSpinner();
    }
  }

  return { load, uploadPayroll, uploadContractorPayments };
})();

window.PayrollPage = PayrollPage;
