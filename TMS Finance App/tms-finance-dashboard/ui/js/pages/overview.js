/**
 * overview.js — Executive Overview page
 */
const OverviewPage = (() => {
  const fmt = Charts.fmt;
  const fmtPct = Tables.fmtPct;
  let _filtersInitialized = false;

  async function load() {
    window.App.showSpinner();
    try {
      const yr = document.getElementById('filterYear');
      const mo = document.getElementById('filterMonth');
      const qtr = document.getElementById('filterQuarter');
      const selYear = yr ? yr.value : null;
      const selMonth = mo ? mo.value : null;
      const selQuarter = qtr ? qtr.value : null;
      const data = await API.getOverview(selYear, selMonth, selQuarter);
      if (data.error) { window.App.showError(data.error); return; }
      render(data);
    } catch (e) {
      window.App.showError('Failed to load overview: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  function initFilters(availableYears, currentYear) {
    const filtersContainer = document.getElementById('overviewFilters');
    if (filtersContainer) filtersContainer.style.display = 'flex';

    const yearSelect = document.getElementById('filterYear');
    if (!yearSelect) return;

    // Only rebuild options if years changed
    const existingYears = Array.from(yearSelect.options).map(o => o.value);
    const newYears = ['', ...availableYears.map(String)];
    if (existingYears.join(',') !== newYears.join(',')) {
      yearSelect.innerHTML = '<option value="">All Years</option>' +
        availableYears.map(y => `<option value="${y}"${y === currentYear ? ' selected' : ''}>FY${y}</option>`).join('');
    } else {
      // Just update selection
      yearSelect.value = String(currentYear);
    }

    if (!_filtersInitialized) {
      _filtersInitialized = true;
      const reload = () => load();
      yearSelect.addEventListener('change', reload);
      document.getElementById('filterMonth').addEventListener('change', () => {
        // Clear quarter when month is selected
        document.getElementById('filterQuarter').value = '';
        load();
      });
      document.getElementById('filterQuarter').addEventListener('change', () => {
        // Clear month when quarter is selected
        document.getElementById('filterMonth').value = '';
        load();
      });
    }
  }

  function render(data) {
    const { current_year, prior_year, kpis, yoy, revenue_trend, customer_mix, alerts, sales_growth_drivers, margin_drivers, available_years, filter_label } = data;

    // Init filters
    if (available_years && available_years.length) {
      initFilters(available_years, current_year);
    }

    // Update page description
    const desc = document.getElementById('overviewDesc');
    if (desc) {
      let label = `FY${current_year}`;
      if (filter_label) label += ` — ${filter_label}`;
      else if (revenue_trend && revenue_trend.length === 1) label += ' (YTD)';
      if (prior_year) label += ` vs FY${prior_year}`;
      desc.textContent = label;
    }

    // Show dashboard, hide empty state
    document.getElementById('overviewEmpty').style.display    = 'none';
    document.getElementById('overviewDashboard').style.display = '';

    // KPI cards
    renderKpiCards(kpis, yoy, current_year, prior_year, revenue_trend);

    // Charts
    Charts.totalRevenueBar(revenue_trend, 'chartTotalRevenue');
    Charts.salesGrowthLine(revenue_trend, 'chartSalesGrowth');
    Charts.netIncomeBar(revenue_trend, 'chartNetIncome');
    Charts.netIncomeMarginBar(revenue_trend, 'chartNetIncomeMargin');
    Charts.netIncomeExPartnerBar(revenue_trend, 'chartNetIncomeExPartner');
    Charts.netMarginExPartnerLine(revenue_trend, 'chartNetMarginExPartner');
    Charts.cogsPctLine(revenue_trend, 'chartCogsPct');
    Charts.opexPctLine(revenue_trend, 'chartOpexPct');

    // Sales growth drivers
    renderSalesGrowthDrivers(sales_growth_drivers, prior_year, current_year);

    // Margin narrative (excl. partner)
    renderMarginNarrative(revenue_trend, margin_drivers, prior_year, current_year);


    // Alerts
    AlertsUI.render('alertsPanel', alerts);
  }

  function renderKpiCards(kpis, yoy, currentYear, priorYear, trend) {
    const container = document.getElementById('kpiRow');
    if (!container) return;

    const isYtd = trend && trend.length === 1;
    const ytdWarning = isYtd
      ? `<span class="partial-year-warning" data-tooltip="FY${currentYear} is partial year (YTD) — not a full-year figure">⚠ YTD</span>`
      : '';

    function deltaHTML(key, isPercentMetric = false, isCost = false) {
      if (!yoy || !yoy[key]) return '';
      const v = yoy[key];
      const favorable = isCost ? v.pct_change <= 0 : v.pct_change >= 0;
      const cls = favorable ? 'up' : 'down';
      const arrow = favorable ? '▲' : '▼';
      const sign = v.pct_change >= 0 ? '+' : '';
      const suffix = isPercentMetric ? ' pts' : '%';
      const subText = priorYear
        ? `<div class="kpi-sub">FY${priorYear}: ${isPercentMetric ? fmtPct(v.prior) : fmt(v.prior)}</div>`
        : '';
      return `<span class="kpi-delta ${cls}">${arrow} ${sign}${v.pct_change.toFixed(1)}${suffix}</span>${subText}`;
    }

    // Annualized run-rate (for partial year)
    function annualized(val, yr, data) {
      if (!isYtd) return '';
      const entry = data.find(d => d.year === yr);
      if (!entry) return '';
      const now = new Date();
      const elapsed = now.getMonth() + 1; // months elapsed this year (approx)
      const ann = elapsed > 0 ? (val / elapsed) * 12 : val;
      return `<div class="kpi-sub" data-tooltip="Annualized estimate based on ${elapsed} months">~${fmt(ann)} annualized</div>`;
    }

    container.innerHTML = `
      <div class="kpi-card blue">
        <div class="kpi-label">Total Revenue ${ytdWarning}</div>
        <div class="kpi-value">${fmt(kpis.revenue)}</div>
        ${deltaHTML('revenue')}
        ${annualized(kpis.revenue, currentYear, trend)}
      </div>
      <div class="kpi-card green">
        <div class="kpi-label">Gross Profit Margin</div>
        <div class="kpi-value">${fmtPct(kpis.gross_margin_pct)}</div>
        ${deltaHTML('gross_margin_pct', true)}
      </div>
      <div class="kpi-card blue">
        <div class="kpi-label">EBITDA ${ytdWarning}</div>
        <div class="kpi-value">${fmt(kpis.ebitda)}</div>
        ${deltaHTML('ebitda')}
        <div class="kpi-sub">${fmtPct(kpis.ebitda_margin_pct)} margin</div>
      </div>
      <div class="kpi-card yellow">
        <div class="kpi-label">Net Income ${ytdWarning}</div>
        <div class="kpi-value">${fmt(kpis.net_income)}</div>
        ${deltaHTML('net_income')}
        <div class="kpi-sub">${fmtPct(kpis.net_income_margin_pct)} margin</div>
      </div>
    `;
  }

  function renderSalesGrowthDrivers(drivers, priorYear, currentYear) {
    const container = document.getElementById('salesGrowthDrivers');
    if (!container || !drivers || !drivers.length || !priorYear) {
      if (container) container.style.display = 'none';
      return;
    }

    const growth = drivers.filter(d => d.delta > 0);
    const decline = drivers.filter(d => d.delta < 0);
    const totalDelta = drivers.reduce((s, d) => s + d.delta, 0);
    const totalGrowth = growth.reduce((s, d) => s + d.delta, 0);
    const totalDecline = decline.reduce((s, d) => s + d.delta, 0);
    const sign = totalDelta >= 0 ? '+' : '';
    const newLobs = drivers.filter(d => !d.prior && d.delta > 0);

    container.innerHTML = `
      <div class="chart-card" style="margin-bottom:16px">
        <div class="chart-title" style="font-size:14px;margin-bottom:12px">
          Revenue Bridge: FY${priorYear} to FY${currentYear}
        </div>

        <!-- Summary KPI strip -->
        <div style="display:flex;gap:16px;margin-bottom:16px;flex-wrap:wrap">
          <div style="flex:1;min-width:140px;background:#F0FDF4;border-radius:8px;padding:12px 16px;border-left:4px solid #16A34A">
            <div style="font-size:11px;color:#666;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">Net Change</div>
            <div style="font-size:22px;font-weight:700;color:${totalDelta >= 0 ? '#16A34A' : '#DC2626'}">${sign}${fmt(totalDelta)}</div>
          </div>
          <div style="flex:1;min-width:140px;background:#F0FDF4;border-radius:8px;padding:12px 16px;border-left:4px solid #16A34A">
            <div style="font-size:11px;color:#666;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">Total Growth</div>
            <div style="font-size:22px;font-weight:700;color:#16A34A">+${fmt(totalGrowth)}</div>
            <div style="font-size:11px;color:#666;margin-top:2px">${growth.length} sub-LOBs grew</div>
          </div>
          <div style="flex:1;min-width:140px;background:#FEF2F2;border-radius:8px;padding:12px 16px;border-left:4px solid #DC2626">
            <div style="font-size:11px;color:#666;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">Total Decline</div>
            <div style="font-size:22px;font-weight:700;color:#DC2626">${fmt(totalDecline)}</div>
            <div style="font-size:11px;color:#666;margin-top:2px">${decline.length} sub-LOBs declined</div>
          </div>
          ${newLobs.length ? `
          <div style="flex:1;min-width:140px;background:#EFF6FF;border-radius:8px;padding:12px 16px;border-left:4px solid #2E75B6">
            <div style="font-size:11px;color:#666;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">New Revenue Streams</div>
            <div style="font-size:22px;font-weight:700;color:#2E75B6">${newLobs.length}</div>
            <div style="font-size:11px;color:#666;margin-top:2px">+${fmt(newLobs.reduce((s, d) => s + d.delta, 0))}</div>
          </div>` : ''}
        </div>

        <!-- Chart -->
        <div id="chartSalesDrivers" style="height:300px"></div>
      </div>
    `;
    container.style.display = '';

    // Render the horizontal bar chart
    Charts.salesGrowthDriversChart(drivers, 'chartSalesDrivers');
  }

  function renderMarginNarrative(trend, drivers, priorYear, currentYear) {
    const container = document.getElementById('marginNarrative');
    if (!container || !priorYear || !trend || trend.length < 2) {
      if (container) container.style.display = 'none';
      return;
    }

    const cur = trend.find(t => t.year === currentYear);
    const pri = trend.find(t => t.year === priorYear);
    if (!cur || !pri) { container.style.display = 'none'; return; }

    // Core metrics
    const curMargin = cur.net_income_ex_partner_margin_pct || 0;
    const priMargin = pri.net_income_ex_partner_margin_pct || 0;
    const marginDelta = curMargin - priMargin;
    const marginUp = marginDelta >= 0;

    const curNI = cur.net_income_ex_partner || 0;
    const priNI = pri.net_income_ex_partner || 0;
    const niDelta = curNI - priNI;
    const niPct = priNI ? ((niDelta / Math.abs(priNI)) * 100).toFixed(1) : '0.0';

    const curRev = cur.revenue || 0;
    const priRev = pri.revenue || 0;
    const revGrowth = priRev ? ((curRev - priRev) / priRev * 100).toFixed(1) : '0.0';

    // Colors
    const GREEN = '#16A34A';
    const RED = '#DC2626';
    const marginColor = marginUp ? GREEN : RED;
    const niColor = niDelta >= 0 ? GREEN : RED;
    const marginArrow = marginUp ? '▲' : '▼';

    // Gauge percentage (0-100 range for visual, clamped)
    const gaugeWidth = Math.min(Math.max(Math.abs(curMargin), 0), 30) / 30 * 100;
    const priGaugeWidth = Math.min(Math.max(Math.abs(priMargin), 0), 30) / 30 * 100;

    // Split margin drivers by category — top 5 each
    const cogsDrivers = (drivers || []).filter(d => d.category === 'COGS').slice(0, 5);
    const opexDrivers = (drivers || []).filter(d => d.category === 'OPEX').slice(0, 5);
    const maxDriverAbs = Math.max(
      ...cogsDrivers.map(d => Math.abs(d.delta)),
      ...opexDrivers.map(d => Math.abs(d.delta)),
      1
    );

    function driverRow(d) {
      const sign = d.delta >= 0 ? '+' : '';
      const barColor = d.delta >= 0 ? RED : GREEN; // cost increase = bad, decrease = good
      const barWidth = Math.min(Math.abs(d.delta) / maxDriverAbs * 100, 100);
      const pctLabel = d.prior ? ` (${sign}${d.pct_change.toFixed(0)}%)` : ' (new)';
      return `
        <div style="display:flex;align-items:center;gap:8px;padding:6px 0">
          <div style="width:170px;font-size:11px;color:#555;flex-shrink:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${d.label}">${d.label}</div>
          <div style="flex:1;height:20px;position:relative">
            <div style="position:absolute;left:0;top:0;height:100%;width:${barWidth}%;background:${barColor};border-radius:3px;opacity:0.8"></div>
          </div>
          <div style="width:100px;text-align:right;font-size:11px;font-weight:600;color:${barColor}">${sign}${fmt(d.delta)}</div>
          <div style="width:55px;text-align:right;font-size:10px;color:#888">${pctLabel}</div>
        </div>`;
    }

    const cogsHTML = cogsDrivers.length ? cogsDrivers.map(driverRow).join('') : '<div style="font-size:11px;color:#999;padding:8px 0">No significant variances</div>';
    const opexHTML = opexDrivers.length ? opexDrivers.map(driverRow).join('') : '<div style="font-size:11px;color:#999;padding:8px 0">No significant variances</div>';

    // Summary-level COGS and OPEX totals
    const cogsTotalDelta = (cur.total_cogs || 0) - (pri.total_cogs || 0);
    const opexTotalDelta = (cur.opex || 0) - (pri.opex || 0);
    const cogsPctOfRev = curRev ? ((cur.total_cogs || 0) / curRev * 100).toFixed(1) : '0.0';
    const opexPctOfRev = curRev ? ((cur.opex || 0) / curRev * 100).toFixed(1) : '0.0';
    const priCogsPct = priRev ? ((pri.total_cogs || 0) / priRev * 100).toFixed(1) : '0.0';
    const priOpexPct = priRev ? ((pri.opex || 0) / priRev * 100).toFixed(1) : '0.0';

    container.innerHTML = `
      <div class="chart-card" style="margin-bottom:16px">
        <div class="chart-title" style="font-size:14px;margin-bottom:14px">
          Net Margin Analysis (excl. Partner Distribution): FY${priorYear} → FY${currentYear}
        </div>

        <!-- Margin gauge comparison -->
        <div style="display:flex;gap:20px;margin-bottom:20px;flex-wrap:wrap">
          <div style="flex:1;min-width:220px;background:#FAFAFA;border-radius:10px;padding:16px 20px;border:1px solid #E5E7EB">
            <div style="font-size:11px;color:#666;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:8px">FY${currentYear} Net Margin</div>
            <div style="font-size:32px;font-weight:800;color:${curMargin >= 0 ? GREEN : RED};margin-bottom:8px">${curMargin.toFixed(1)}%</div>
            <div style="background:#E5E7EB;border-radius:6px;height:10px;overflow:hidden;margin-bottom:6px">
              <div style="background:${curMargin >= 0 ? GREEN : RED};height:100%;width:${gaugeWidth}%;border-radius:6px;transition:width 0.5s ease"></div>
            </div>
            <div style="font-size:11px;color:#888">Net Income: ${fmt(curNI)}</div>
          </div>
          <div style="flex:1;min-width:220px;background:#FAFAFA;border-radius:10px;padding:16px 20px;border:1px solid #E5E7EB">
            <div style="font-size:11px;color:#666;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:8px">FY${priorYear} Net Margin</div>
            <div style="font-size:32px;font-weight:800;color:${priMargin >= 0 ? GREEN : RED};margin-bottom:8px">${priMargin.toFixed(1)}%</div>
            <div style="background:#E5E7EB;border-radius:6px;height:10px;overflow:hidden;margin-bottom:6px">
              <div style="background:${priMargin >= 0 ? GREEN : RED};height:100%;width:${priGaugeWidth}%;border-radius:6px;transition:width 0.5s ease"></div>
            </div>
            <div style="font-size:11px;color:#888">Net Income: ${fmt(priNI)}</div>
          </div>
          <div style="flex:1;min-width:220px;background:${marginUp ? '#F0FDF4' : '#FEF2F2'};border-radius:10px;padding:16px 20px;border-left:4px solid ${marginColor}">
            <div style="font-size:11px;color:#666;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:8px">YoY Change</div>
            <div style="font-size:32px;font-weight:800;color:${marginColor}">${marginArrow} ${marginDelta >= 0 ? '+' : ''}${marginDelta.toFixed(1)} pts</div>
            <div style="font-size:12px;color:#555;margin-top:6px">
              NI ${niDelta >= 0 ? '+' : ''}${fmt(niDelta)} (${niDelta >= 0 ? '+' : ''}${niPct}%)
            </div>
          </div>
        </div>

        <!-- COGS & OPEX variance drivers side by side -->
        <div style="display:flex;gap:20px;margin-bottom:20px;flex-wrap:wrap">
          <!-- COGS Drivers -->
          <div style="flex:1;min-width:300px;background:#FAFAFA;border-radius:10px;padding:16px 20px;border:1px solid #E5E7EB">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
              <div style="font-size:12px;font-weight:700;color:#374151;text-transform:uppercase;letter-spacing:0.5px">COGS Variances</div>
              <div style="display:flex;align-items:center;gap:8px">
                <span style="font-size:11px;color:#888">${priCogsPct}% → ${cogsPctOfRev}% of rev</span>
                <span style="font-size:12px;font-weight:700;color:${cogsTotalDelta <= 0 ? GREEN : RED}">${cogsTotalDelta >= 0 ? '+' : ''}${fmt(cogsTotalDelta)}</span>
              </div>
            </div>
            <div style="border-top:1px solid #E5E7EB;padding-top:6px">
              ${cogsHTML}
            </div>
          </div>
          <!-- OPEX Drivers -->
          <div style="flex:1;min-width:300px;background:#FAFAFA;border-radius:10px;padding:16px 20px;border:1px solid #E5E7EB">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
              <div style="font-size:12px;font-weight:700;color:#374151;text-transform:uppercase;letter-spacing:0.5px">OPEX Variances</div>
              <div style="display:flex;align-items:center;gap:8px">
                <span style="font-size:11px;color:#888">${priOpexPct}% → ${opexPctOfRev}% of rev</span>
                <span style="font-size:12px;font-weight:700;color:${opexTotalDelta <= 0 ? GREEN : RED}">${opexTotalDelta >= 0 ? '+' : ''}${fmt(opexTotalDelta)}</span>
              </div>
            </div>
            <div style="border-top:1px solid #E5E7EB;padding-top:6px">
              ${opexHTML}
            </div>
          </div>
        </div>

        <!-- Executive summary -->
        <div style="background:${marginUp ? '#F0FDF4' : '#FEF2F2'};border-radius:10px;padding:14px 20px;border-left:4px solid ${marginColor}">
          <div style="font-size:13px;line-height:1.7;color:#374151">
            <strong>Summary:</strong> Net margin (excl. partner distribution) ${marginUp ? 'improved' : 'declined'} by
            <span style="color:${marginColor};font-weight:700">${marginDelta >= 0 ? '+' : ''}${marginDelta.toFixed(1)} percentage points</span>
            to <strong>${curMargin.toFixed(1)}%</strong> in FY${currentYear}.
            Revenue grew <strong>${revGrowth}%</strong> while
            COGS ${cogsTotalDelta >= 0 ? 'increased' : 'decreased'} by <span style="color:${cogsTotalDelta <= 0 ? GREEN : RED};font-weight:600">${fmt(Math.abs(cogsTotalDelta))}</span>${cogsDrivers.length ? `, led by ${cogsDrivers[0].label}` : ''}${cogsTotalDelta > 0 && parseFloat(cogsPctOfRev) > parseFloat(priCogsPct) ? ' (margin headwind)' : cogsTotalDelta > 0 && parseFloat(cogsPctOfRev) <= parseFloat(priCogsPct) ? ' (absorbed by revenue growth)' : ''}.
            OPEX ${opexTotalDelta >= 0 ? 'rose' : 'fell'} by <span style="color:${opexTotalDelta <= 0 ? GREEN : RED};font-weight:600">${fmt(Math.abs(opexTotalDelta))}</span>${opexDrivers.length ? `, driven by ${opexDrivers[0].label}` : ''}.
            Net income (excl. partner) ${niDelta >= 0 ? 'increased' : 'decreased'} by
            <span style="color:${niColor};font-weight:600">${niDelta >= 0 ? '+' : ''}${niPct}%</span>
            (${fmt(priNI)} → ${fmt(curNI)})${Math.abs(parseFloat(revGrowth)) > 0 && parseFloat(niPct) > parseFloat(revGrowth)
              ? ', outpacing revenue growth and signaling improved operational efficiency'
              : parseFloat(niPct) < parseFloat(revGrowth)
                ? ', trailing revenue growth — indicating margin compression'
                : ''}.
          </div>
        </div>
      </div>
    `;
    container.style.display = '';
  }

  return { load };
})();
