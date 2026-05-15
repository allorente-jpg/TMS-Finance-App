/**
 * generalDashboard.js — General Dashboard (Company-wide Executive Summary)
 * Pulls key metrics from every section: Finance, Sales, COGS, OPEX, Payroll,
 * Strategic Planning, Compliance, Contracts, Insurance, HR, AR Analysis.
 */
const GeneralDashboardPage = (() => {
  const fmt = Charts.fmt;

  function _pct(val, total) {
    if (!total) return 0;
    return +(val / total * 100).toFixed(1);
  }

  function _delta(cur, pri) {
    if (!pri || pri === 0) return '';
    const chg = cur - pri;
    const pct = (chg / Math.abs(pri) * 100).toFixed(1);
    const cls = chg >= 0 ? 'up' : 'down';
    const arrow = chg >= 0 ? '▲' : '▼';
    const sign = chg >= 0 ? '+' : '';
    return `<span class="kpi-delta ${cls}">${arrow} ${sign}${pct}%</span>`;
  }

  function _deltaCost(cur, pri) {
    if (!pri || pri === 0) return '';
    const chg = cur - pri;
    const pct = (chg / Math.abs(pri) * 100).toFixed(1);
    const favorable = chg <= 0;
    const cls = favorable ? 'up' : 'down';
    const arrow = favorable ? '▼' : '▲';
    const sign = chg >= 0 ? '+' : '';
    return `<span class="kpi-delta ${cls}">${arrow} ${sign}${pct}%</span>`;
  }

  async function load() {
    MonthFilter.render('mfGeneralDashboard', () => { load(); });
    const container = document.getElementById('generalDashboardContent');
    if (!container) return;

    container.innerHTML = '<div style="text-align:center;padding:60px;color:#6B7280">Loading executive dashboard...</div>';
    window.App.showSpinner();

    // Fetch all data sources in parallel — each one is optional
    let overview = null, sales = null, cogs = null, opex = null;
    let payroll = null, strategic = null, compliance = null;
    let contracts = null, insurance = null, employees = null;
    let contractors = null, landstar = null, arData = null;
    let performance = null, salesLob = null;

    let tmsPnl = null, landstarPnl = null, qhemexPnl = null, mxRates = {};
    let arCsvData = null, qheMexArData = null, dtpData = null, agingData = null, lossesData = null;

    try {
      const results = await Promise.allSettled([
        API.getOverview(),                         // 0
        API.getSales(MonthFilter.getSelected('mfGeneralDashboard')), // 1
        API.getCogs(MonthFilter.getSelected('mfGeneralDashboard')),  // 2
        API.getOpex(MonthFilter.getSelected('mfGeneralDashboard')), // 3
        API.getPayroll(),                          // 4
        API.getStrategicPlan(),                    // 5
        API.getCompliance(),                       // 6
        API.getContracts(),                        // 7
        API.getInsurance(),                        // 8
        API.getEmployees(),                        // 9
        API.getContractors(),                      // 10
        API.getLandstarData(),                     // 11
        API.getArFromTransactions(),               // 12
        API.getPerformance(),                      // 13
        API.getSalesLob(MonthFilter.getSelected('mfGeneralDashboard')), // 14
        API.getPnl(null, MonthFilter.getSelected('mfGeneralDashboard')), // 15 — TMS P&L
        API.getLandstarPnl(),                      // 16 — Landstar P&L
        API.getQheMexPnl(),                        // 17 — QHE Mex P&L
        API.getMxnExchangeRates(),                 // 18 — MXN/USD rates
        API.getLandstarPayroll(),                   // 19 — Landstar payroll
        API.getQheMexPayroll(),                    // 20 — QHE Mex payroll
        API.getArCsv(),                            // 21 — TMS AR CSV
        API.getQheMexAr(),                         // 22 — QHE Mex AR balance sheets
        API.getDaysToPay(),                        // 23 — Days to Pay
        API.getAgingReport(),                      // 24 — Aging report
        API.getLandstarLosses(),                    // 25 — Losses
      ]);

      const val = i => results[i].status === 'fulfilled' ? results[i].value : null;
      overview    = val(0);
      sales       = val(1);
      cogs        = val(2);
      opex        = val(3);
      payroll     = val(4);
      strategic   = val(5);
      compliance  = val(6);
      contracts   = val(7);
      insurance   = val(8);
      employees   = val(9);
      contractors = val(10);
      landstar    = val(11);
      arData      = val(12);
      performance = val(13);
      salesLob    = val(14);
      tmsPnl      = val(15);
      landstarPnl = val(16);
      qhemexPnl   = val(17);
      mxRates     = val(18) || {};

      // New data sources
      arCsvData = val(21);
      qheMexArData = val(22);
      dtpData = val(23);
      agingData = val(24);
      lossesData = val(25);

      // Consolidated payroll: merge TMS + Landstar + QHE Mex (USD)
      const lsPayroll = val(19);
      const mxPayroll = val(20);
      const tmsPayYearly = (payroll && !payroll.error) ? (payroll.yearly || []) : [];
      const lsPayYearly = (lsPayroll && !lsPayroll.error) ? (lsPayroll.yearly || []) : [];
      const mxPayYearly = (mxPayroll && !mxPayroll.error) ? (mxPayroll.yearly || []) : [];
      // Build consolidated payroll
      const payMap = {};
      const addPay = (rows, src) => {
        rows.forEach(yr => {
          if (!payMap[yr.year]) payMap[yr.year] = { year: yr.year, headcount: 0, total_gross: 0, employer_taxes: 0, total_cost: 0, total_hours: 0 };
          payMap[yr.year].headcount += yr.headcount || 0;
          payMap[yr.year].total_gross += yr.total_gross || 0;
          payMap[yr.year].employer_taxes += yr.employer_taxes || 0;
          payMap[yr.year].total_cost += yr.total_cost || 0;
          payMap[yr.year].total_hours += yr.total_hours || 0;
        });
      };
      addPay(tmsPayYearly, 'TMS');
      addPay(lsPayYearly, 'QHE USA');
      // QHE Mex: convert to USD
      mxPayYearly.forEach(yr => {
        const rate = mxRates[String(yr.year)];
        if (!rate || rate <= 0) { // headcount only
          if (!payMap[yr.year]) payMap[yr.year] = { year: yr.year, headcount: 0, total_gross: 0, employer_taxes: 0, total_cost: 0, total_hours: 0 };
          payMap[yr.year].headcount += yr.headcount || 0;
          return;
        }
        if (!payMap[yr.year]) payMap[yr.year] = { year: yr.year, headcount: 0, total_gross: 0, employer_taxes: 0, total_cost: 0, total_hours: 0 };
        payMap[yr.year].headcount += yr.headcount || 0;
        payMap[yr.year].total_gross += (yr.total_gross || 0) / rate;
        payMap[yr.year].employer_taxes += (yr.employer_taxes || 0) / rate;
        payMap[yr.year].total_cost += (yr.total_cost || 0) / rate;
      });
      const consolPayYearly = Object.values(payMap).sort((a, b) => a.year - b.year);
      consolPayYearly.forEach(yr => {
        yr.avg_cost_per_emp = yr.headcount > 0 ? yr.total_cost / yr.headcount : 0;
        yr.cost_per_hour = yr.total_hours > 0 ? yr.total_cost / yr.total_hours : 0;
      });
      // Override payroll with consolidated
      payroll = { yearly: consolPayYearly, current_year: consolPayYearly.length ? consolPayYearly[consolPayYearly.length - 1].year : null };
    } catch (_) { /* best effort */ }
    finally { window.App.hideSpinner(); }

    // ─── Extract key metrics ────────────────────────────────────────────
    try {
    // Build consolidated P&L from TMS + Landstar + QHE Mex (same logic as pnlMain consolidated)
    const _tmsPnlByKey = {};
    if (tmsPnl && !tmsPnl.error) (tmsPnl.rows || []).forEach(r => { _tmsPnlByKey[r.key] = r; });
    const _lsPnlByKey = {};
    if (landstarPnl && !landstarPnl.error) (landstarPnl.rows || []).forEach(r => { _lsPnlByKey[r.key] = r; });
    const _mxPnlByKey = {};
    if (qhemexPnl && !qhemexPnl.error) (qhemexPnl.rows || []).forEach(r => { _mxPnlByKey[r.key] = r; });

    function _pnlVal(src, key, yr) { return (src[key] && src[key][String(yr)]) || 0; }
    function _mxPnlVal(key, yr) {
      const raw = _pnlVal(_mxPnlByKey, key, yr);
      if (!raw || key.endsWith('_pct')) return 0;
      const rate = mxRates[String(yr)];
      return (rate && rate > 0) ? raw / rate : 0;
    }

    // Collect all years across all entities
    const pnlYearSet = new Set();
    if (tmsPnl && !tmsPnl.error) tmsPnl.years.forEach(y => pnlYearSet.add(y));
    if (landstarPnl && !landstarPnl.error) landstarPnl.years.forEach(y => pnlYearSet.add(y));
    if (qhemexPnl && !qhemexPnl.error) qhemexPnl.years.forEach(y => pnlYearSet.add(y));
    const pnlYears = [...pnlYearSet].sort((a, b) => a - b);

    // Build consolidated revenue_trend equivalent
    const revTrend = pnlYears.map(yr => {
      const rev = _pnlVal(_tmsPnlByKey, 'revenue', yr) + _pnlVal(_lsPnlByKey, 'revenue', yr) + _mxPnlVal('revenue', yr);
      const gp = _pnlVal(_tmsPnlByKey, 'gross_profit', yr) + _pnlVal(_lsPnlByKey, 'gross_profit', yr) + _mxPnlVal('gross_profit', yr);
      const totalCogs = _pnlVal(_tmsPnlByKey, 'total_cogs', yr) + _pnlVal(_lsPnlByKey, 'total_cogs', yr) + _mxPnlVal('total_cogs', yr);
      const opexVal = _pnlVal(_tmsPnlByKey, 'opex', yr) + _pnlVal(_lsPnlByKey, 'opex', yr) + _mxPnlVal('opex', yr);
      const opexExProf = opexVal; // simplified
      const ebitdaVal = _pnlVal(_tmsPnlByKey, 'ebitda', yr) + _pnlVal(_lsPnlByKey, 'ebitda', yr) + _mxPnlVal('ebitda', yr);
      const ni = _pnlVal(_tmsPnlByKey, 'net_income', yr) + _pnlVal(_lsPnlByKey, 'net_income', yr) + _mxPnlVal('net_income', yr);
      const dep = _pnlVal(_tmsPnlByKey, 'depreciation', yr) + _pnlVal(_lsPnlByKey, 'depreciation', yr) + _mxPnlVal('depreciation', yr);
      const profFees = _pnlVal(_tmsPnlByKey, 'prof_fees_lp', yr);
      const insClaims = _pnlVal(_tmsPnlByKey, 'insurance_claims', yr);
      const niExPartner = ni + profFees + insClaims;
      return {
        year: yr, revenue: rev, gross_profit: gp, total_cogs: totalCogs,
        opex: opexVal, opex_ex_prof: opexExProf,
        ebitda: ebitdaVal, net_income: ni, depreciation: dep,
        prof_fees_lp: profFees, insurance_claims: insClaims,
        net_income_ex_partner: niExPartner,
      };
    });

    // TMS-only overview for alerts/drivers (still useful)
    const ovAlerts = overview?.alerts || [];
    const currentYear = pnlYears.length ? pnlYears[pnlYears.length - 1] : (overview?.current_year || null);
    const priorYear = pnlYears.length >= 2 ? pnlYears[pnlYears.length - 2] : (overview?.prior_year || null);
    const latest = revTrend.length ? revTrend[revTrend.length - 1] : {};
    const prior = revTrend.length >= 2 ? revTrend[revTrend.length - 2] : null;

    // Consolidated KPIs
    const ovKpis = {
      revenue: latest.revenue || 0,
      gross_margin_pct: latest.revenue ? _pct(latest.gross_profit, latest.revenue) : 0,
      ebitda: latest.ebitda || 0,
      ebitda_margin_pct: latest.revenue ? _pct(latest.ebitda, latest.revenue) : 0,
      net_income: latest.net_income || 0,
      net_income_margin_pct: latest.revenue ? _pct(latest.net_income, latest.revenue) : 0,
    };

    // Landstar
    const landstarYears = (landstar && !landstar.error) ? (landstar.years || []).sort() : [];
    const latestLsYear = landstarYears[landstarYears.length - 1];
    const latestLs = latestLsYear ? (landstar[String(latestLsYear)] || {}) : {};

    // Payroll
    const payYearly = (payroll && !payroll.error) ? (payroll.yearly || []) : [];
    const payLatest = payYearly[payYearly.length - 1] || {};
    const payPrior = payYearly.length >= 2 ? payYearly[payYearly.length - 2] : null;

    // Employees
    const activeEmps = (employees || []).filter(e => (e.status || 'Active') === 'Active');
    const totalEmps = activeEmps.length;

    // Contractors
    const totalContractors = (contractors || []).length;

    // Contracts
    const allContracts = Array.isArray(contracts) ? contracts : [];
    const now = new Date();
    const in90 = new Date(now.getTime() + 90 * 86400000);
    const expiringContracts = allContracts.filter(c => {
      if (!c.end_date) return false;
      const d = new Date(c.end_date);
      return d >= now && d <= in90;
    });

    // Insurance
    const allInsurance = Array.isArray(insurance) ? insurance : [];
    const expiringInsurance = allInsurance.filter(item => {
      if (!item.expiry_date) return false;
      const d = new Date(item.expiry_date);
      return d >= now && d <= in90;
    });

    // Strategic plan
    const PILLARS = [
      { id: 'process',        name: 'Process Standardization',       icon: '📐', color: '#2E75B6' },
      { id: 'technology',     name: 'Technology & Innovation',        icon: '💻', color: '#7C3AED' },
      { id: 'customer',       name: 'Customer Experience',            icon: '🤝', color: '#0891B2' },
      { id: 'partners',       name: 'Supplier & Partner Engagement',  icon: '🌐', color: '#059669' },
      { id: 'security',       name: 'Security & Compliance',          icon: '🔒', color: '#DC2626' },
      { id: 'financial',      name: 'Financial Performance',          icon: '📈', color: '#D97706' },
      { id: 'employees',      name: 'Employee Engagement',            icon: '👥', color: '#7C3AED' },
      { id: 'sustainability', name: 'Sustainability',                 icon: '🌱', color: '#16A34A' },
    ];

    function _strategicCompletion(plan) {
      if (!plan || typeof plan !== 'object') return { overall: 0, byPillar: {} };
      let totalMetrics = 0, completed = 0;
      const byPillar = {};
      ['2026', '2027', '2028'].forEach(yr => {
        const yd = plan[yr] || {};
        PILLARS.forEach(p => {
          const pd = yd[p.id] || {};
          const metrics = pd.metrics || [];
          metrics.forEach(m => {
            totalMetrics++;
            if (m.status === 'completed') completed++;
          });
          if (!byPillar[p.id]) byPillar[p.id] = { total: 0, completed: 0 };
          byPillar[p.id].total += metrics.length;
          byPillar[p.id].completed += metrics.filter(m => m.status === 'completed').length;
        });
      });
      return { overall: totalMetrics ? Math.round(completed / totalMetrics * 100) : 0, byPillar };
    }
    const stratCompletion = _strategicCompletion(strategic);

    // Compliance — reads the current shape of the compliance JSON:
    //   { categories: { <catId>: { procedures: [...] }, ... },
    //     msc:        { "1.1": { status, ... }, "1.2": {...}, ... },
    //     findings:   [...] }
    // Previous versions stored `categories` as an array; we still handle that
    // case so legacy DBs don't break the dashboard.
    function _complianceScore(data) {
      if (!data || typeof data !== 'object') return { pct: 0, open: 0 };
      let total = 0, compliant = 0;
      const tally = (status) => {
        if (!status || status === 'N/A') return;
        total++;
        if (status === 'compliant') compliant++;
      };
      const cats = data.categories;
      if (Array.isArray(cats)) {
        cats.forEach(cat => (cat.procedures || []).forEach(p => tally(p.status)));
      } else if (cats && typeof cats === 'object') {
        Object.values(cats).forEach(cat => (cat && cat.procedures ? cat.procedures : []).forEach(p => tally(p.status)));
      }
      // MSC requirements (54 items post-refactor) count toward the same score.
      if (data.msc && typeof data.msc === 'object') {
        Object.values(data.msc).forEach(item => tally(item && item.status));
      }
      const openFindings = (data.findings || []).filter(f => f.status === 'open' || f.status === 'in_progress');
      return { pct: total ? Math.round(compliant / total * 100) : 0, open: openFindings.length };
    }
    const compScore = _complianceScore(compliance);

    // COGS: data is cogs["2024"].detail[] / .summary{}
    const cogsYears = (cogs && !cogs.error) ? (cogs.years || []) : [];
    const cogsLatestYear = cogsYears[cogsYears.length - 1];
    const cogsLatestData = cogsLatestYear ? (cogs[String(cogsLatestYear)] || {}) : {};
    const cogsLatestSummary = cogsLatestData.summary || {};
    const cogsPriorYear = cogsYears.length >= 2 ? cogsYears[cogsYears.length - 2] : null;
    const cogsPriorData = cogsPriorYear ? (cogs[String(cogsPriorYear)] || {}) : {};
    const cogsPriorSummary = cogsPriorData.summary || {};

    // OPEX: data is opex["2024"].detail[] / .total_opex / .revenue
    const opexYears = (opex && !opex.error) ? (opex.years || []) : [];
    const opexLatestYear = opexYears[opexYears.length - 1];
    const opexLatestData = opexLatestYear ? (opex[String(opexLatestYear)] || {}) : {};
    const opexPriorYear = opexYears.length >= 2 ? opexYears[opexYears.length - 2] : null;
    const opexPriorData = opexPriorYear ? (opex[String(opexPriorYear)] || {}) : {};

    // Sales
    const salesYears = (sales && !sales.error) ? (sales.years || []) : [];
    const customerByYear = sales?.customer_by_year || {};

    // AR: by_year dict, by_customer is an Object
    const arByYear = (arData && !arData.error) ? (arData.by_year || {}) : {};
    const arYears = (arData && !arData.error) ? (arData.years || []) : [];
    const arConcentration = (arData && !arData.error) ? (arData.concentration_table || []) : [];

    // Performance / Goals
    const companyGoals = performance?.company_goals || [];
    const totalGoals = companyGoals.length;
    const onTargetGoals = companyGoals.filter(g =>
      g.status === 'on_target' || g.status === 'On Track'
    ).length;

    // ─── Build HTML ─────────────────────────────────────────────────────

    let html = '';

    // ──────────────────────── ROW 1: TOP KPI CARDS ──────────────────────
    html += `<div style="font-size:20px;font-weight:800;color:#1E293B;margin-bottom:4px">Executive Summary${currentYear ? ' — FY' + currentYear : ''}</div>`;
    html += `<div style="display:inline-block;padding:3px 10px;border-radius:5px;background:#EFF6FF;color:#2563EB;font-size:10px;font-weight:600;margin-bottom:12px">Consolidated: TMS + Landstar + QHE Mex (USD) · QHE Mex converted at saved MXN/USD rates</div>`;
    html += `<div class="kpi-row" style="grid-template-columns:repeat(6,1fr)">`;

    // Revenue
    html += `<div class="kpi-card blue">
      <div class="kpi-label">Consolidated Revenue</div>
      <div class="kpi-value">${fmt(ovKpis.revenue)}</div>
      ${prior ? _delta(latest.revenue, prior.revenue) : ''}
    </div>`;

    // Gross Margin %
    const gmVal = ovKpis.gross_margin_pct;
    const gmPrior = prior ? _pct(prior.gross_profit, prior.revenue) : null;
    html += `<div class="kpi-card green">
      <div class="kpi-label">Gross Margin</div>
      <div class="kpi-value">${gmVal.toFixed(1)}%</div>
      ${gmPrior != null ? _delta(gmVal, gmPrior) : ''}
    </div>`;

    // EBITDA
    html += `<div class="kpi-card yellow">
      <div class="kpi-label">EBITDA</div>
      <div class="kpi-value">${fmt(ovKpis.ebitda)}</div>
      ${prior ? _delta(latest.ebitda, prior.ebitda) : ''}
      <div class="kpi-sub">${ovKpis.ebitda_margin_pct.toFixed(1)}% margin</div>
    </div>`;

    // Net Income
    html += `<div class="kpi-card navy">
      <div class="kpi-label">Net Income</div>
      <div class="kpi-value">${fmt(ovKpis.net_income)}</div>
      ${prior ? _delta(latest.net_income, prior.net_income) : ''}
      <div class="kpi-sub">${ovKpis.net_income_margin_pct.toFixed(1)}% margin</div>
    </div>`;

    // Headcount
    html += `<div class="kpi-card blue">
      <div class="kpi-label">Headcount</div>
      <div class="kpi-value">${payLatest.headcount || totalEmps || 0}</div>
      ${payPrior ? _delta(payLatest.headcount, payPrior.headcount) : ''}
    </div>`;

    // Strategic Completion
    html += `<div class="kpi-card green">
      <div class="kpi-label">Strategic Plan</div>
      <div class="kpi-value">${stratCompletion.overall}%</div>
      <div class="kpi-sub">3-year completion</div>
    </div>`;

    html += `</div>`;

    // ──────────── STRATEGIC SCORECARD (moved to top) ────────────────────
    html += `<div style="font-size:16px;font-weight:800;color:#1E293B;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">Strategic Plan Scorecard</div>`;
    html += `<div style="display:flex;gap:16px;margin-bottom:24px">`;
    html += `<div style="flex:1;background:#fff;border-radius:10px;padding:20px;box-shadow:var(--shadow);border:1px solid #E5E7EB">`;
    PILLARS.forEach(p => {
      const bp = stratCompletion.byPillar[p.id] || { total: 0, completed: 0 };
      const pctVal = bp.total ? Math.round(bp.completed / bp.total * 100) : 0;
      const inProgress = (strategic && strategic['2026'] && strategic['2026'][p.id]) ? (strategic['2026'][p.id].metrics || []).filter(m => m.status === 'in-progress' || m.status === 'in_progress').length : 0;
      html += `<div style="margin-bottom:12px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
          <span style="font-size:12px;font-weight:600;color:#374151">${p.icon} ${p.name}</span>
          <div style="display:flex;gap:8px;align-items:center">
            ${inProgress > 0 ? `<span style="font-size:10px;color:#D97706;font-weight:600">${inProgress} in progress</span>` : ''}
            <span style="font-size:11px;font-weight:700;color:${p.color}">${pctVal}%</span>
          </div>
        </div>
        <div style="background:#F3F4F6;border-radius:6px;height:8px;overflow:hidden">
          <div style="width:${pctVal}%;height:100%;background:${p.color};border-radius:6px;transition:width 0.5s"></div>
        </div>
      </div>`;
    });
    html += `</div>`;
    html += `<div style="width:240px;background:#fff;border-radius:10px;padding:20px;box-shadow:var(--shadow);border:1px solid #E5E7EB;display:flex;flex-direction:column;align-items:center;justify-content:center">
      <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#6B7280;font-weight:600;margin-bottom:12px">Overall Score</div>
      <div id="gdStrategicGauge" style="width:160px;height:160px"></div>
      <div style="font-size:11px;color:#6B7280;margin-top:8px">3-Year Plan Progress</div>
    </div>`;
    html += `</div>`;

    // ──────────── RISK & ALERTS (moved to top) ──────────────────────────
    html += `<div style="font-size:16px;font-weight:800;color:#1E293B;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">Risk & Alerts</div>`;
    html += `<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px;margin-bottom:24px">`;

    // Contracts & Insurance expiring
    html += `<div style="background:#fff;border-radius:10px;padding:18px 20px;box-shadow:var(--shadow);border:1px solid #E5E7EB;border-top:3px solid #D97706">
      <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:#D97706;margin-bottom:10px">Contracts & Insurance</div>`;
    if (expiringContracts.length || expiringInsurance.length) {
      html += `<div style="display:flex;gap:12px;margin-bottom:10px">
        <div style="background:#FEF3C7;border-radius:8px;padding:10px 14px;flex:1;text-align:center">
          <div style="font-size:22px;font-weight:800;color:#D97706">${expiringContracts.length}</div>
          <div style="font-size:10px;color:#92400E;text-transform:uppercase">Contracts</div>
        </div>
        <div style="background:#FEF3C7;border-radius:8px;padding:10px 14px;flex:1;text-align:center">
          <div style="font-size:22px;font-weight:800;color:#D97706">${expiringInsurance.length}</div>
          <div style="font-size:10px;color:#92400E;text-transform:uppercase">Insurance</div>
        </div>
      </div>
      <div style="font-size:11px;color:#6B7280;margin-bottom:6px">Expiring in next 90 days</div>`;
      const topExpiring = [...expiringContracts.map(c => ({ name: c.name || c.vendor || 'Contract', date: c.end_date })), ...expiringInsurance.map(i => ({ name: i.name || i.provider || 'Policy', date: i.expiry_date }))].sort((a, b) => new Date(a.date) - new Date(b.date)).slice(0, 4);
      topExpiring.forEach(item => {
        html += `<div style="font-size:11px;padding:4px 0;border-bottom:1px solid #F3F4F6;display:flex;justify-content:space-between">
          <span style="color:#374151;font-weight:500">${item.name}</span>
          <span style="color:#9CA3AF">${item.date}</span>
        </div>`;
      });
    } else {
      html += `<div style="text-align:center;padding:16px 0">
        <div style="font-size:28px;margin-bottom:6px">✅</div>
        <div style="font-size:12px;color:#16A34A;font-weight:600">All Clear</div>
        <div style="font-size:11px;color:#6B7280">No expirations in next 90 days</div>
      </div>`;
    }
    html += `<div style="font-size:10px;color:#9CA3AF;margin-top:8px">${allContracts.length} contracts · ${allInsurance.length} insurance items total</div>`;
    html += `</div>`;

    // Compliance
    html += `<div style="background:#fff;border-radius:10px;padding:18px 20px;box-shadow:var(--shadow);border:1px solid #E5E7EB;border-top:3px solid ${compScore.pct >= 80 ? '#16A34A' : compScore.pct >= 50 ? '#D97706' : '#DC2626'}">
      <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:#374151;margin-bottom:10px">Compliance</div>
      <div style="display:flex;gap:12px;margin-bottom:10px">
        <div style="background:${compScore.pct >= 80 ? '#DCFCE7' : compScore.pct >= 50 ? '#FEF3C7' : '#FEE2E2'};border-radius:8px;padding:10px 14px;flex:1;text-align:center">
          <div style="font-size:22px;font-weight:800;color:${compScore.pct >= 80 ? '#16A34A' : compScore.pct >= 50 ? '#D97706' : '#DC2626'}">${compScore.pct}%</div>
          <div style="font-size:10px;color:#6B7280;text-transform:uppercase">Compliant</div>
        </div>
        <div style="background:${compScore.open > 0 ? '#FEE2E2' : '#DCFCE7'};border-radius:8px;padding:10px 14px;flex:1;text-align:center">
          <div style="font-size:22px;font-weight:800;color:${compScore.open > 0 ? '#DC2626' : '#16A34A'}">${compScore.open}</div>
          <div style="font-size:10px;color:#6B7280;text-transform:uppercase">Open Findings</div>
        </div>
      </div>
      <div style="font-size:11px;color:#6B7280">OEA / C-TPAT / AEO status</div>
    </div>`;

    // Variance alerts
    html += `<div style="background:#fff;border-radius:10px;padding:18px 20px;box-shadow:var(--shadow);border:1px solid #E5E7EB;border-top:3px solid #DC2626">
      <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:#DC2626;margin-bottom:10px">Cost Variance Alerts</div>`;
    const varianceItems2 = [];
    const cogsYoyDetail2 = cogs?.yoy_detail || [];
    cogsYoyDetail2.forEach(a => { if (a.pct_change != null && Math.abs(a.pct_change) > 10) varianceItems2.push({ label: a.display_label, pct: a.pct_change, type: 'COGS' }); });
    const opexYoyDetail2 = opex?.yoy_detail || [];
    opexYoyDetail2.forEach(a => { if (a.pct_change != null && Math.abs(a.pct_change) > 10) varianceItems2.push({ label: a.display_label, pct: a.pct_change, type: 'OPEX' }); });
    if (ovAlerts.length && !varianceItems2.length) {
      ovAlerts.slice(0, 5).forEach(a => varianceItems2.push({ label: a.metric, pct: a.variance_pct, type: a.severity }));
    }
    varianceItems2.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
    const topVar2 = varianceItems2.slice(0, 6);
    if (topVar2.length) {
      topVar2.forEach(v => {
        const cls = v.pct > 0 ? 'color:#DC2626' : 'color:#16A34A';
        const arrow = v.pct > 0 ? '▲' : '▼';
        html += `<div style="font-size:11px;padding:5px 0;border-bottom:1px solid #F3F4F6;display:flex;justify-content:space-between;align-items:center">
          <span style="color:#374151;font-weight:500">${v.label} <span style="font-size:9px;color:#9CA3AF">${v.type}</span></span>
          <span style="${cls};font-weight:600;font-size:11px">${arrow} ${v.pct > 0 ? '+' : ''}${v.pct.toFixed(1)}%</span>
        </div>`;
      });
      html += `<div style="font-size:10px;color:#9CA3AF;margin-top:6px">YoY change > 10%</div>`;
    } else {
      html += `<div style="text-align:center;padding:16px 0">
        <div style="font-size:28px;margin-bottom:6px">✅</div>
        <div style="font-size:12px;color:#16A34A;font-weight:600">No Major Variances</div>
        <div style="font-size:11px;color:#6B7280">All cost lines within threshold</div>
      </div>`;
    }
    html += `</div></div>`;

    // ──────────────── FINANCIAL TRENDS (2 charts) ──────────────────────
    html += `<div style="font-size:16px;font-weight:800;color:#1E293B;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">Financial Trends</div>`;
    html += `<div class="chart-row two-col">
      <div class="chart-card">
        <div class="chart-title">Revenue, Gross Profit, EBITDA & Net Income Trend</div>
        <div class="chart-container" id="gdChartRevenueTrend" style="height:280px"></div>
      </div>
      <div class="chart-card">
        <div class="chart-title">Sales Growth % (YoY)</div>
        <div class="chart-container" id="gdChartSalesGrowth" style="height:280px"></div>
      </div>
    </div>`;

    // ──────────────── ROW 3: REVENUE COMPOSITION ────────────────────────
    html += `<div style="font-size:16px;font-weight:800;color:#1E293B;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">Revenue Composition (Consolidated)</div>`;
    html += `<div class="chart-row two-col">
      <div class="chart-card">
        <div class="chart-title">Revenue by Customer (All Years)</div>
        <div class="chart-container" id="gdChartCustomerBar" style="height:300px"></div>
      </div>
      <div class="chart-card">
        <div class="chart-title">Customer Concentration %</div>
        <div class="chart-container" id="gdChartCustomerMix" style="height:300px"></div>
      </div>
    </div>`;

    // ──────────── ROW 4: P&L WATERFALL TABLE ────────────────────────────
    if (revTrend.length > 0) {
      html += `<div style="font-size:16px;font-weight:800;color:#1E293B;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">P&L Summary</div>`;
      html += `<div class="table-card" style="margin-bottom:24px"><div class="table-header"><div class="table-header-title">Profit & Loss — Annual Comparison</div></div>
        <div class="table-wrap"><table><thead><tr>
          <th style="text-align:left;min-width:200px">Metric</th>
          ${revTrend.map(d => `<th style="text-align:right;min-width:120px">FY${d.year}</th>`).join('')}
        </tr></thead><tbody>`;

      const pnlRows = [
        { label: 'Revenue',        key: 'revenue',        bold: true,  color: '#2E75B6' },
        { label: 'COGS',           key: 'total_cogs',     bold: false, color: '' },
        { label: 'Gross Profit',   key: 'gross_profit',   bold: true,  color: '#16A34A' },
        { label: 'OPEX',           key: 'opex',           bold: false, color: '' },
        { label: 'EBITDA',         key: 'ebitda',         bold: true,  color: '#D97706' },
        { label: 'Depreciation',   key: 'depreciation',   bold: false, color: '' },
        { label: 'Prof. Fees LP',  key: 'prof_fees_lp',   bold: false, color: '' },
        { label: 'Insurance Claims', key: 'insurance_claims', bold: false, color: '' },
        { label: 'Net Income',     key: 'net_income',     bold: true,  color: '#1B3A5C' },
        { label: 'NI w/o Partner', key: 'net_income_ex_partner', bold: true, color: '#059669' },
      ];

      pnlRows.forEach(row => {
        const hasData = revTrend.some(d => d[row.key] != null);
        if (!hasData) return;
        const style = row.bold ? 'font-weight:700;' : '';
        const borderTop = row.bold ? 'border-top:2px solid #E5E7EB;' : '';
        const labelColor = row.color ? `color:${row.color};` : '';
        html += `<tr style="${style}${borderTop}">
          <td style="padding:8px 12px;font-weight:600;${labelColor}">${row.label}</td>
          ${revTrend.map(d => `<td style="text-align:right;padding:8px 12px;${labelColor}">${fmt(d[row.key] || 0)}</td>`).join('')}
        </tr>`;
      });

      // Margin rows
      html += `<tr style="border-top:2px solid #E5E7EB;background:#F8FAFC">
        <td style="padding:8px 12px;font-weight:600;color:#6B7280">Gross Margin %</td>
        ${revTrend.map(d => `<td style="text-align:right;padding:8px 12px;color:#6B7280">${_pct(d.gross_profit, d.revenue)}%</td>`).join('')}
      </tr>`;
      html += `<tr style="background:#F8FAFC">
        <td style="padding:8px 12px;font-weight:600;color:#6B7280">EBITDA Margin %</td>
        ${revTrend.map(d => `<td style="text-align:right;padding:8px 12px;color:#6B7280">${_pct(d.ebitda, d.revenue)}%</td>`).join('')}
      </tr>`;
      html += `<tr style="background:#F8FAFC">
        <td style="padding:8px 12px;font-weight:600;color:#6B7280">Net Margin %</td>
        ${revTrend.map(d => `<td style="text-align:right;padding:8px 12px;color:#6B7280">${_pct(d.net_income, d.revenue)}%</td>`).join('')}
      </tr>`;

      html += `</tbody></table></div></div>`;
    }

    // ──────────── ROW 5: COST STRUCTURE ─────────────────────────────────
    // COGS + OPEX KPI cards
    html += `<div style="font-size:16px;font-weight:800;color:#1E293B;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">Cost Structure (Consolidated)</div>`;
    html += `<div class="kpi-row">`;

    html += `<div class="kpi-card blue">
      <div class="kpi-label">Total COGS${currentYear ? ' (' + currentYear + ')' : ''}</div>
      <div class="kpi-value">${fmt(latest.total_cogs || 0)}</div>
      ${prior ? _deltaCost(latest.total_cogs, prior.total_cogs) : ''}
      <div class="kpi-sub">${latest.revenue ? _pct(latest.total_cogs, latest.revenue).toFixed(1) + '% of revenue' : ''}</div>
    </div>`;

    html += `<div class="kpi-card green">
      <div class="kpi-label">Gross Profit</div>
      <div class="kpi-value">${fmt(latest.gross_profit || 0)}</div>
      ${prior ? _delta(latest.gross_profit, prior.gross_profit) : ''}
      <div class="kpi-sub">${latest.revenue ? _pct(latest.gross_profit, latest.revenue).toFixed(1) + '% margin' : ''}</div>
    </div>`;

    html += `<div class="kpi-card yellow">
      <div class="kpi-label">Total OPEX${currentYear ? ' (' + currentYear + ')' : ''}</div>
      <div class="kpi-value">${fmt(latest.opex || 0)}</div>
      ${prior ? _deltaCost(latest.opex, prior.opex) : ''}
      <div class="kpi-sub">${latest.revenue ? _pct(latest.opex, latest.revenue).toFixed(1) + '% of revenue' : ''}</div>
    </div>`;

    html += `<div class="kpi-card navy">
      <div class="kpi-label">Depreciation</div>
      <div class="kpi-value">${fmt(latest.depreciation || 0)}</div>
      ${prior ? _deltaCost(latest.depreciation, prior.depreciation) : ''}
    </div>`;

    html += `</div>`;

    // Cost charts
    html += `<div class="chart-row two-col">
      <div class="chart-card">
        <div class="chart-title">COGS as % of Sales (Trend)</div>
        <div class="chart-container" id="gdChartCogsPct" style="height:240px"></div>
      </div>
      <div class="chart-card">
        <div class="chart-title">OPEX as % of Sales (Trend)</div>
        <div class="chart-container" id="gdChartOpexPct" style="height:240px"></div>
      </div>
    </div>`;
    html += `<div class="chart-row two-col">
      <div class="chart-card">
        <div class="chart-title">Net Income per Year</div>
        <div class="chart-container" id="gdChartNetIncome" style="height:240px"></div>
      </div>
      <div class="chart-card">
        <div class="chart-title">Net Income Margin %</div>
        <div class="chart-container" id="gdChartNetMargin" style="height:240px"></div>
      </div>
    </div>`;

    // COGS breakdown table
    if (cogsLatestYear) {
      const cogsDetail = cogsLatestData.detail || [];
      if (cogsDetail.length) {
        html += `<div class="table-card" style="margin-bottom:24px"><div class="table-header"><div class="table-header-title">COGS Breakdown — FY${cogsLatestYear}</div></div>
          <div class="table-wrap"><table><thead><tr>
            <th style="text-align:left;min-width:200px">Account</th>
            <th style="text-align:left;min-width:140px">Category</th>
            <th style="text-align:right;min-width:120px">Amount</th>
            <th style="text-align:right;min-width:100px">% of Rev</th>
          </tr></thead><tbody>`;
        cogsDetail.sort((a, b) => b.amount - a.amount).slice(0, 12).forEach(row => {
          html += `<tr><td style="padding:6px 12px;font-weight:500">${row.display_label}</td>
            <td style="padding:6px 12px;font-size:11px;color:#6B7280">${row.pl_category || ''}</td>
            <td style="text-align:right;padding:6px 12px">${fmt(row.amount)}</td>
            <td style="text-align:right;padding:6px 12px;color:#6B7280">${(row.pct_of_revenue || 0).toFixed(1)}%</td></tr>`;
        });
        html += `<tr style="font-weight:700;border-top:2px solid #E5E7EB"><td style="padding:8px 12px">Total COGS</td><td></td>
          <td style="text-align:right;padding:8px 12px">${fmt(cogsLatestSummary.total_cogs || 0)}</td>
          <td style="text-align:right;padding:8px 12px;color:#6B7280">${(cogsLatestSummary.cogs_pct || 0).toFixed(1)}%</td></tr>`;
        html += `</tbody></table></div></div>`;
      }
    }

    // OPEX breakdown table
    if (opexLatestYear) {
      const opexDetail = opexLatestData.detail || [];
      if (opexDetail.length) {
        html += `<div class="table-card" style="margin-bottom:24px"><div class="table-header"><div class="table-header-title">OPEX Breakdown — FY${opexLatestYear}</div></div>
          <div class="table-wrap"><table><thead><tr>
            <th style="text-align:left;min-width:200px">Account</th>
            <th style="text-align:right;min-width:120px">Amount</th>
            <th style="text-align:right;min-width:100px">% of Rev</th>
          </tr></thead><tbody>`;
        opexDetail.sort((a, b) => b.amount - a.amount).slice(0, 12).forEach(row => {
          html += `<tr><td style="padding:6px 12px;font-weight:500">${row.display_label}</td>
            <td style="text-align:right;padding:6px 12px">${fmt(row.amount)}</td>
            <td style="text-align:right;padding:6px 12px;color:#6B7280">${(row.pct_of_revenue || 0).toFixed(1)}%</td></tr>`;
        });
        html += `<tr style="font-weight:700;border-top:2px solid #E5E7EB"><td style="padding:8px 12px">Total OPEX</td>
          <td style="text-align:right;padding:8px 12px">${fmt(opexLatestData.total_opex || 0)}</td>
          <td style="text-align:right;padding:8px 12px;color:#6B7280">${opexLatestData.revenue ? _pct(opexLatestData.total_opex, opexLatestData.revenue).toFixed(1) : 0}%</td></tr>`;
        html += `</tbody></table></div></div>`;
      }
    }

    // (Strategic Scorecard moved to top of page)

    // ──────────── HR & PAYROLL ──────────────────────────────────────────
    html += `<div style="font-size:16px;font-weight:800;color:#1E293B;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">Human Resources & Payroll</div>`;
    html += `<div class="kpi-row">`;

    html += `<div class="kpi-card blue">
      <div class="kpi-label">Total Payroll Cost${payLatest.year ? ' (' + payLatest.year + ')' : ''}</div>
      <div class="kpi-value">${fmt((payLatest.total_gross || 0) + (payLatest.employer_taxes || 0))}</div>
      ${payPrior ? _delta((payLatest.total_gross || 0) + (payLatest.employer_taxes || 0), (payPrior.total_gross || 0) + (payPrior.employer_taxes || 0)) : ''}
    </div>`;

    html += `<div class="kpi-card green">
      <div class="kpi-label">Avg Cost / Employee</div>
      <div class="kpi-value">${fmt(payLatest.avg_cost_per_emp || 0)}</div>
      ${payPrior ? _delta(payLatest.avg_cost_per_emp, payPrior.avg_cost_per_emp) : ''}
    </div>`;

    html += `<div class="kpi-card yellow">
      <div class="kpi-label">Active Contractors</div>
      <div class="kpi-value">${totalContractors}</div>
      <div class="kpi-sub">${totalEmps} active employees</div>
    </div>`;

    html += `<div class="kpi-card navy">
      <div class="kpi-label">Goals On Target</div>
      <div class="kpi-value">${onTargetGoals} / ${totalGoals}</div>
      <div class="kpi-sub">${totalGoals ? Math.round(onTargetGoals / totalGoals * 100) : 0}% on track</div>
    </div>`;

    html += `</div>`;

    // Payroll charts
    html += `<div class="chart-row two-col">
      <div class="chart-card">
        <div class="chart-title">Headcount by Year</div>
        <div class="chart-container" id="gdChartHeadcount" style="height:240px"></div>
      </div>
      <div class="chart-card">
        <div class="chart-title">Total Payroll Cost by Year</div>
        <div class="chart-container" id="gdChartPayrollCost" style="height:240px"></div>
      </div>
    </div>`;

    // Top employees table
    if (payroll && payroll.top_employees && payroll.top_employees.length) {
      html += `<div class="table-card" style="margin-bottom:24px"><div class="table-header"><div class="table-header-title">Top Employees by Payroll Cost</div></div>
        <div class="table-wrap"><table><thead><tr>
          <th style="text-align:left">#</th>
          <th style="text-align:left;min-width:180px">Name</th>
          <th style="text-align:right;min-width:110px">Gross Pay</th>
          <th style="text-align:right;min-width:110px">Total Cost</th>
          <th style="text-align:right;min-width:90px">Hours</th>
        </tr></thead><tbody>`;
      payroll.top_employees.slice(0, 8).forEach((emp, i) => {
        html += `<tr><td style="padding:6px 12px;color:#9CA3AF;font-weight:600">${i + 1}</td>
          <td style="padding:6px 12px;font-weight:600">${emp.name}</td>
          <td style="text-align:right;padding:6px 12px">${fmt(emp.gross)}</td>
          <td style="text-align:right;padding:6px 12px">${fmt(emp.total_cost)}</td>
          <td style="text-align:right;padding:6px 12px;color:#6B7280">${emp.hours ? emp.hours.toLocaleString() : '—'}</td></tr>`;
      });
      html += `</tbody></table></div></div>`;
    }

    // (Risk & Alerts moved to top — skip rendering here, already rendered above)
    if (false) { // SKIP — moved to after Strategic Scorecard
    html += `<div style="font-size:16px;font-weight:800;color:#1E293B;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">Risk & Alerts</div>`;
    html += `<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px;margin-bottom:24px">`;

    // Contracts & Insurance expiring
    html += `<div style="background:#fff;border-radius:10px;padding:18px 20px;box-shadow:var(--shadow);border:1px solid #E5E7EB;border-top:3px solid #D97706">
      <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:#D97706;margin-bottom:10px">Contracts & Insurance</div>`;
    if (expiringContracts.length || expiringInsurance.length) {
      html += `<div style="display:flex;gap:12px;margin-bottom:10px">
        <div style="background:#FEF3C7;border-radius:8px;padding:10px 14px;flex:1;text-align:center">
          <div style="font-size:22px;font-weight:800;color:#D97706">${expiringContracts.length}</div>
          <div style="font-size:10px;color:#92400E;text-transform:uppercase">Contracts</div>
        </div>
        <div style="background:#FEF3C7;border-radius:8px;padding:10px 14px;flex:1;text-align:center">
          <div style="font-size:22px;font-weight:800;color:#D97706">${expiringInsurance.length}</div>
          <div style="font-size:10px;color:#92400E;text-transform:uppercase">Insurance</div>
        </div>
      </div>
      <div style="font-size:11px;color:#6B7280;margin-bottom:6px">Expiring in next 90 days</div>`;
      const topExpiring = [...expiringContracts.map(c => ({ name: c.name || c.vendor || 'Contract', date: c.end_date })), ...expiringInsurance.map(i => ({ name: i.name || i.provider || 'Policy', date: i.expiry_date }))].sort((a, b) => new Date(a.date) - new Date(b.date)).slice(0, 4);
      topExpiring.forEach(item => {
        html += `<div style="font-size:11px;padding:4px 0;border-bottom:1px solid #F3F4F6;display:flex;justify-content:space-between">
          <span style="color:#374151;font-weight:500">${item.name}</span>
          <span style="color:#9CA3AF">${item.date}</span>
        </div>`;
      });
    } else {
      html += `<div style="text-align:center;padding:16px 0">
        <div style="font-size:28px;margin-bottom:6px">✅</div>
        <div style="font-size:12px;color:#16A34A;font-weight:600">All Clear</div>
        <div style="font-size:11px;color:#6B7280">No expirations in next 90 days</div>
      </div>`;
    }
    html += `<div style="font-size:10px;color:#9CA3AF;margin-top:8px">${allContracts.length} contracts · ${allInsurance.length} insurance items total</div>`;
    html += `</div>`;

    // Compliance
    html += `<div style="background:#fff;border-radius:10px;padding:18px 20px;box-shadow:var(--shadow);border:1px solid #E5E7EB;border-top:3px solid ${compScore.pct >= 80 ? '#16A34A' : compScore.pct >= 50 ? '#D97706' : '#DC2626'}">
      <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:#374151;margin-bottom:10px">Compliance</div>
      <div style="display:flex;gap:12px;margin-bottom:10px">
        <div style="background:${compScore.pct >= 80 ? '#DCFCE7' : compScore.pct >= 50 ? '#FEF3C7' : '#FEE2E2'};border-radius:8px;padding:10px 14px;flex:1;text-align:center">
          <div style="font-size:22px;font-weight:800;color:${compScore.pct >= 80 ? '#16A34A' : compScore.pct >= 50 ? '#D97706' : '#DC2626'}">${compScore.pct}%</div>
          <div style="font-size:10px;color:#6B7280;text-transform:uppercase">Compliant</div>
        </div>
        <div style="background:${compScore.open > 0 ? '#FEE2E2' : '#DCFCE7'};border-radius:8px;padding:10px 14px;flex:1;text-align:center">
          <div style="font-size:22px;font-weight:800;color:${compScore.open > 0 ? '#DC2626' : '#16A34A'}">${compScore.open}</div>
          <div style="font-size:10px;color:#6B7280;text-transform:uppercase">Open Findings</div>
        </div>
      </div>
      <div style="font-size:11px;color:#6B7280">OEA / C-TPAT / AEO status</div>
    </div>`;

    // Variance alerts — use overview alerts if available, otherwise build from COGS/OPEX
    html += `<div style="background:#fff;border-radius:10px;padding:18px 20px;box-shadow:var(--shadow);border:1px solid #E5E7EB;border-top:3px solid #DC2626">
      <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:#DC2626;margin-bottom:10px">Cost Variance Alerts</div>`;

    const varianceItems = [];
    // Use yoy_detail from COGS/OPEX which has pre-computed pct_change
    const cogsYoyDetail = cogs?.yoy_detail || [];
    cogsYoyDetail.forEach(a => {
      if (a.pct_change != null && Math.abs(a.pct_change) > 10) {
        varianceItems.push({ label: a.display_label, pct: a.pct_change, type: 'COGS' });
      }
    });
    const opexYoyDetail = opex?.yoy_detail || [];
    opexYoyDetail.forEach(a => {
      if (a.pct_change != null && Math.abs(a.pct_change) > 10) {
        varianceItems.push({ label: a.display_label, pct: a.pct_change, type: 'OPEX' });
      }
    });

    // Also include overview alerts
    if (ovAlerts.length && !varianceItems.length) {
      ovAlerts.slice(0, 5).forEach(a => {
        varianceItems.push({ label: a.metric, pct: a.variance_pct, type: a.severity });
      });
    }

    varianceItems.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
    const topVariance = varianceItems.slice(0, 6);

    if (topVariance.length) {
      topVariance.forEach(v => {
        const isCostIncrease = v.pct > 0;
        const cls = isCostIncrease ? 'color:#DC2626' : 'color:#16A34A';
        const arrow = isCostIncrease ? '▲' : '▼';
        html += `<div style="font-size:11px;padding:5px 0;border-bottom:1px solid #F3F4F6;display:flex;justify-content:space-between;align-items:center">
          <span style="color:#374151;font-weight:500">${v.label} <span style="font-size:9px;color:#9CA3AF">${v.type}</span></span>
          <span style="${cls};font-weight:600;font-size:11px">${arrow} ${v.pct > 0 ? '+' : ''}${v.pct.toFixed(1)}%</span>
        </div>`;
      });
      html += `<div style="font-size:10px;color:#9CA3AF;margin-top:6px">YoY change > 10%</div>`;
    } else {
      html += `<div style="text-align:center;padding:16px 0">
        <div style="font-size:28px;margin-bottom:6px">✅</div>
        <div style="font-size:12px;color:#16A34A;font-weight:600">No Major Variances</div>
        <div style="font-size:11px;color:#6B7280">All cost lines within threshold</div>
      </div>`;
    }
    html += `</div></div>`;
    } // end if(false) skip block for Risk & Alerts

    // ──────────── AR ANALYSIS (Consolidated) ─────────────────────────────
    {
      // Build consolidated AR from TMS CSV + QHE Mex balance sheets (USD)
      const tmsArByYear = (arCsvData && !arCsvData.error) ? (arCsvData.by_year || {}) : {};
      const tmsArYears = (arCsvData && !arCsvData.error) ? (arCsvData.years || []) : [];
      const mxArByYear = (qheMexArData && !qheMexArData.error) ? (qheMexArData.by_year || {}) : {};
      const mxArYears = (qheMexArData && !qheMexArData.error) ? (qheMexArData.years || []) : [];
      const allArYears = [...new Set([...tmsArYears, ...mxArYears, ...arYears])].sort((a,b)=>a-b);

      if (allArYears.length) {
        // Merge: TMS from CSV, QHE Mex from balance sheets (USD), Landstar from transactions
        const consolAr = {};
        allArYears.forEach(yr => {
          const tms = (tmsArByYear[String(yr)] || {}).total || 0;
          const ls = arByYear[String(yr)]?.by_entity?.Landstar || 0;
          let mx = 0;
          if (mxArByYear[String(yr)]) {
            const mxClientes = mxArByYear[String(yr)].clientes || 0;
            const rate = mxRates[String(yr)];
            if (rate > 0) mx = mxClientes / rate;
          }
          consolAr[yr] = { tms, ls, mx, total: tms + ls + mx };
        });

        const arLatest = allArYears[allArYears.length - 1];
        const arPrior = allArYears.length >= 2 ? allArYears[allArYears.length - 2] : null;
        const arL = consolAr[arLatest] || {};
        const arP = arPrior ? (consolAr[arPrior] || {}) : null;

        html += `<div style="font-size:16px;font-weight:800;color:#1E293B;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">Accounts Receivable (Consolidated)</div>`;
        html += `<div style="display:inline-block;padding:3px 10px;border-radius:5px;background:#EFF6FF;color:#2563EB;font-size:10px;font-weight:600;margin-bottom:12px">TMS from AR CSV + QHE Mex from Balance Sheets (USD) + Landstar from transactions</div>`;

        // KPI cards
        html += `<div class="kpi-row">
          <div class="kpi-card blue"><div class="kpi-label">Total AR (${arLatest})</div><div class="kpi-value">${fmt(arL.total)}</div>${arP ? _delta(arL.total, arP.total) : ''}</div>
          <div class="kpi-card green"><div class="kpi-label">TMS AR</div><div class="kpi-value">${fmt(arL.tms)}</div>${arP ? _delta(arL.tms, arP.tms) : ''}</div>
          <div class="kpi-card yellow"><div class="kpi-label">QHE Mex AR (USD)</div><div class="kpi-value">${fmt(arL.mx)}</div>${arP ? _delta(arL.mx, arP.mx) : ''}</div>
          <div class="kpi-card navy"><div class="kpi-label">Landstar AR</div><div class="kpi-value">${fmt(arL.ls)}</div></div>
        </div>`;

        // Aging summary
        if (agingData && !agingData.error && agingData.buckets) {
          const agTotals = agingData.totals || {};
          const agGrand = agTotals.total || 0;
          html += `<div style="font-size:13px;font-weight:700;color:#374151;margin-bottom:8px">AR Aging — 2026</div>`;
          html += `<div style="display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap">`;
          agingData.buckets.forEach(b => {
            const val = agTotals[b.key] || 0;
            const pct = agGrand ? (val / agGrand * 100).toFixed(0) : 0;
            html += `<div style="flex:1;min-width:100px;background:#fff;border:1px solid #E5E7EB;border-top:3px solid ${b.color};border-radius:8px;padding:8px 10px;text-align:center">
              <div style="font-size:10px;color:#6B7280;text-transform:uppercase">${b.label}</div>
              <div style="font-size:14px;font-weight:700;color:#1E293B">${fmt(val)}</div>
              <div style="font-size:9px;color:#6B7280">${pct}%</div>
            </div>`;
          });
          html += `</div>`;
        }

        // Days to Pay summary
        if (dtpData && !dtpData.error && dtpData.years) {
          const dtpLatest = String(dtpData.years[dtpData.years.length - 1]);
          const avgDtp = dtpData.totals?.[dtpLatest] || dtpData.averages?.[dtpLatest] || 0;
          html += `<div style="display:flex;gap:12px;margin-bottom:16px">
            <div style="background:#fff;border:1px solid #E5E7EB;border-left:4px solid #D97706;border-radius:8px;padding:10px 16px">
              <div style="font-size:10px;color:#6B7280;text-transform:uppercase">Avg Days to Pay (${dtpLatest})</div>
              <div style="font-size:20px;font-weight:700;color:#D97706">${avgDtp.toFixed(1)} <span style="font-size:11px;color:#6B7280">days</span></div>
            </div>`;
          // Losses summary
          if (lossesData && !lossesData.error) {
            html += `<div style="background:#fff;border:1px solid #E5E7EB;border-left:4px solid #DC2626;border-radius:8px;padding:10px 16px">
              <div style="font-size:10px;color:#6B7280;text-transform:uppercase">Total Losses & Write-Offs</div>
              <div style="font-size:20px;font-weight:700;color:#DC2626">${fmt(lossesData.total_losses || 0)}</div>
              <div style="font-size:9px;color:#6B7280">${lossesData.total_records || 0} incidents</div>
            </div>`;
          }
          html += `</div>`;
        }

        // Annual AR table
        html += `<div class="table-card" style="margin-bottom:20px"><div class="table-header"><div class="table-header-title">Consolidated AR — Annual Summary (USD)</div></div>
          <div class="table-wrap"><table><thead><tr><th>Year</th><th style="text-align:right">TMS</th><th style="text-align:right">QHE Mex</th><th style="text-align:right">Landstar</th><th style="text-align:right;font-weight:700">Total</th></tr></thead><tbody>`;
        allArYears.forEach(yr => {
          const d = consolAr[yr] || {};
          html += `<tr><td style="font-weight:600">${yr}</td><td style="text-align:right">${fmt(d.tms)}</td><td style="text-align:right">${fmt(d.mx)}</td><td style="text-align:right">${fmt(d.ls)}</td><td style="text-align:right;font-weight:700">${fmt(d.total)}</td></tr>`;
        });
        html += `</tbody></table></div></div>`;
      }
    }

    // ──────────── COMPLIANCE SUMMARY ────────────────────────────────────
    {
      const compData = compliance || {};
      // Count across all compliance programs
      const programs = [
        { name: 'CTPAT', key: 'categories', icon: '📋', color: '#2E75B6' },
        { name: 'OSHA', key: 'osha', icon: '⚠️', color: '#D97706' },
        { name: 'FDA', key: 'fda', icon: '🏥', color: '#4F46E5' },
        { name: '5S', key: 'fiveS', icon: '🏅', color: '#16A34A' },
      ];
      let hasAny = false;
      const progStats = programs.map(prog => {
        const data = compData[prog.key];
        if (!data || typeof data !== 'object') return { ...prog, total: 0, compliant: 0, pct: 0 };
        let total = 0, comp = 0;
        if (prog.key === 'categories') {
          // CTPAT: data.categories[catId].procedures[]
          Object.values(data).forEach(cat => {
            (cat.procedures || []).forEach(p => { total++; if (p.status === 'compliant') comp++; });
          });
        } else {
          // OSHA/FDA/5S: data[catId][idx].status
          Object.values(data).forEach(cat => {
            if (typeof cat === 'object') Object.values(cat).forEach(item => {
              if (item && typeof item === 'object' && 'status' in item) { total++; if (item.status === 'compliant') comp++; }
            });
          });
        }
        if (total > 0) hasAny = true;
        return { ...prog, total, compliant: comp, pct: total ? Math.round(comp / total * 100) : 0 };
      });

      if (hasAny) {
        html += `<div style="font-size:16px;font-weight:800;color:#1E293B;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">Compliance Summary</div>`;
        html += `<div style="display:flex;gap:12px;margin-bottom:24px;flex-wrap:wrap">`;
        progStats.forEach(p => {
          if (p.total === 0) return;
          html += `<div style="flex:1;min-width:200px;background:#fff;border:1px solid #E5E7EB;border-left:4px solid ${p.color};border-radius:10px;padding:14px 16px;box-shadow:var(--shadow)">
            <div style="display:flex;align-items:center;gap:6px;margin-bottom:8px"><span style="font-size:16px">${p.icon}</span><span style="font-size:13px;font-weight:700;color:#1E293B">${p.name}</span></div>
            <div style="display:flex;align-items:center;gap:10px">
              <div style="flex:1;background:#F3F4F6;border-radius:4px;height:8px;overflow:hidden"><div style="width:${p.pct}%;height:100%;background:${p.color};border-radius:4px"></div></div>
              <span style="font-size:14px;font-weight:700;color:${p.pct>=80?'#16A34A':p.pct>=50?'#D97706':'#DC2626'}">${p.pct}%</span>
            </div>
            <div style="font-size:10px;color:#6B7280;margin-top:4px">${p.compliant} of ${p.total} items compliant</div>
          </div>`;
        });
        html += `</div>`;
      }
    }

    // ──────────── ROW 10: BUSINESS UNIT COMPARISON ──────────────────────
    if (revTrend.length > 0 || landstarYears.length > 0) {
      html += `<div style="font-size:16px;font-weight:800;color:#1E293B;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #E5E7EB">Business Unit Comparison</div>`;

      const buYear = currentYear || latestLsYear || '';
      html += `<div class="table-card" style="margin-bottom:24px"><div class="table-header"><div class="table-header-title">TMS vs Landstar — FY${buYear}</div></div>
        <div class="table-wrap"><table><thead><tr>
          <th style="text-align:left;min-width:200px">Metric</th>
          <th style="text-align:right;min-width:140px">TMS</th>
          <th style="text-align:right;min-width:140px">Landstar</th>
          <th style="text-align:right;min-width:140px">Combined</th>
        </tr></thead><tbody>`;

      const tmsRev = latest.revenue || 0;
      const lsRev = latestLs.total_gross || 0;
      const lsComm = latestLs.total_commission || 0;
      const lsShipments = latestLs.num_shipments || 0;

      const buRows = [
        { label: 'Revenue', tms: tmsRev, ls: lsRev },
        { label: 'Gross Profit / Commission', tms: latest.gross_profit || 0, ls: lsComm },
        { label: 'EBITDA', tms: latest.ebitda || 0, ls: null },
        { label: 'Net Income', tms: latest.net_income || 0, ls: latestLs.total_agent || null },
        { label: 'Headcount', tms: payLatest.headcount || totalEmps || null, ls: null },
        { label: 'Shipments', tms: null, ls: lsShipments || null },
      ];

      buRows.forEach(r => {
        const tmsVal = r.tms != null ? (typeof r.tms === 'number' ? fmt(r.tms) : r.tms) : '—';
        const lsVal = r.ls != null ? (typeof r.ls === 'number' ? (r.label === 'Shipments' ? r.ls.toLocaleString() : fmt(r.ls)) : r.ls) : '—';
        const combined = (r.tms != null && r.ls != null) ? fmt(r.tms + r.ls) : (r.tms != null ? fmt(r.tms) : (r.ls != null ? (r.label === 'Shipments' ? r.ls.toLocaleString() : fmt(r.ls)) : '—'));
        html += `<tr>
          <td style="padding:8px 12px;font-weight:600">${r.label}</td>
          <td style="text-align:right;padding:8px 12px">${tmsVal}</td>
          <td style="text-align:right;padding:8px 12px">${lsVal}</td>
          <td style="text-align:right;padding:8px 12px;font-weight:700">${combined}</td>
        </tr>`;
      });

      html += `</tbody></table></div></div>`;

      // Revenue by source charts
      html += `<div class="chart-row two-col">
        <div class="chart-card">
          <div class="chart-title">Revenue by Source (TMS vs Landstar)</div>
          <div class="chart-container" id="gdChartRevenueSource" style="height:280px"></div>
        </div>
        <div class="chart-card">
          <div class="chart-title">Revenue Mix — FY${buYear}</div>
          <div class="chart-container" id="gdChartRevenuePie" style="height:280px"></div>
        </div>
      </div>`;
    }

    // ──────────── RENDER ────────────────────────────────────────────────
    container.innerHTML = html;

    // Render Plotly charts
    _renderCharts(revTrend, sales, salesYears, customerByYear, payYearly, landstar, landstarYears);
    _renderGauge(stratCompletion.overall);

    } catch (renderErr) {
      console.error('General Dashboard render error:', renderErr);
      container.innerHTML = `<div style="padding:40px;color:#DC2626;font-size:14px">
        <div style="font-weight:700;margin-bottom:8px">Dashboard rendering error</div>
        <div style="font-size:12px;color:#6B7280">${renderErr.message || renderErr}</div>
        <pre style="margin-top:12px;padding:12px;background:#F3F4F6;border-radius:8px;font-size:10px;overflow-x:auto">${renderErr.stack || ''}</pre>
      </div>`;
    }
  }

  function _renderCharts(revTrend, sales, salesYears, customerByYear, payYearly, landstar, landstarYears) {
    // Revenue trend (uses revenue_trend array — same format Charts expect)
    if (revTrend.length) {
      Charts.revenueTrendLine(revTrend, 'gdChartRevenueTrend');
      Charts.salesGrowthLine(revTrend, 'gdChartSalesGrowth');
      Charts.cogsPctLine(revTrend, 'gdChartCogsPct');
      Charts.opexPctLine(revTrend, 'gdChartOpexPct');
      Charts.netIncomeBar(revTrend, 'gdChartNetIncome');
      Charts.netIncomeMarginBar(revTrend, 'gdChartNetMargin');
    }

    // Customer charts — consolidated: TMS sales + Landstar customers
    {
      // Merge all years across TMS sales + Landstar
      const allCustYears = new Set([...salesYears]);
      landstarYears.forEach(y => allCustYears.add(y));
      const mergedYears = [...allCustYears].sort((a, b) => a - b);

      if (mergedYears.length) {
        const custByYear = {};
        mergedYears.forEach(yr => {
          const grouped = {};
          // TMS customers
          const tmsRows = customerByYear[String(yr)] || [];
          tmsRows.forEach(r => {
            const key = r.customer_group || r.customer || 'Other';
            grouped[key] = (grouped[key] || 0) + (r.amount || 0);
          });
          // Landstar customers
          if (landstar && !landstar.error && landstar[String(yr)]) {
            const lsCusts = landstar[String(yr)].by_customer || [];
            lsCusts.forEach(c => {
              const key = 'Landstar - ' + (c.customer || 'Other');
              grouped[key] = (grouped[key] || 0) + (c.gross_revenue || c.commission_revenue || 0);
            });
          }
          custByYear[yr] = Object.entries(grouped).map(([customer, amount]) => ({ customer, amount }));
        });
        Charts.customerLobBar({ years: mergedYears, byYear: custByYear }, 'gdChartCustomerBar');
        Charts.customerMixPctBar({ years: mergedYears, byYear: custByYear }, 'gdChartCustomerMix');
      }
    }

    // Payroll charts
    if (payYearly.length) {
      Charts.payrollHeadcountBar(payYearly, 'gdChartHeadcount');
      Charts.payrollCostBar(payYearly, 'gdChartPayrollCost');
    }

    // Revenue source (TMS vs Landstar)
    _renderRevenueSource(revTrend, landstar, landstarYears);
  }

  function _renderRevenueSource(revTrend, landstar, landstarYears) {
    const barEl = document.getElementById('gdChartRevenueSource');
    const pieEl = document.getElementById('gdChartRevenuePie');
    if (!barEl && !pieEl) return;

    const yearSet = new Set();
    revTrend.forEach(d => yearSet.add(d.year));
    landstarYears.forEach(y => yearSet.add(y));
    const years = [...yearSet].sort();

    const tmsMap = {};
    revTrend.forEach(d => { tmsMap[d.year] = d.revenue || 0; });
    const lsMap = {};
    landstarYears.forEach(y => { lsMap[y] = landstar[String(y)]?.total_gross || 0; });

    const tmsVals = years.map(y => tmsMap[y] || 0);
    const lsVals = years.map(y => lsMap[y] || 0);
    const yearLabels = years.map(String);

    if (barEl && typeof Plotly !== 'undefined') {
      Plotly.newPlot(barEl, [
        { x: yearLabels, y: tmsVals, name: 'TMS', type: 'bar', marker: { color: '#2563EB' }, text: tmsVals.map(v => Charts.fmt(v)), textposition: 'inside', textfont: { size: 10, color: '#fff' }, insidetextanchor: 'middle' },
        { x: yearLabels, y: lsVals, name: 'Landstar', type: 'bar', marker: { color: '#D97706' }, text: lsVals.map(v => Charts.fmt(v)), textposition: 'inside', textfont: { size: 10, color: '#fff' }, insidetextanchor: 'middle' },
      ], {
        barmode: 'stack',
        margin: { t: 10, b: 40, l: 60, r: 10 },
        legend: { orientation: 'h', y: -0.15 },
        yaxis: { showticklabels: false, showgrid: false, zeroline: false },
      }, { responsive: true, displayModeBar: false });
    }

    if (pieEl && typeof Plotly !== 'undefined') {
      const latestYear = years[years.length - 1];
      Plotly.newPlot(pieEl, [{
        labels: ['TMS', 'Landstar'],
        values: [tmsMap[latestYear] || 0, lsMap[latestYear] || 0],
        type: 'pie',
        marker: { colors: ['#2563EB', '#D97706'] },
        hole: 0.45,
        textinfo: 'label+percent',
        textposition: 'outside',
        cliponaxis: false,
      }], {
        margin: { t: 10, b: 10, l: 10, r: 10 },
        showlegend: false,
      }, { responsive: true, displayModeBar: false });
    }
  }

  function _renderGauge(overallPct) {
    const el = document.getElementById('gdStrategicGauge');
    if (!el || typeof Plotly === 'undefined') return;

    const color = overallPct >= 70 ? '#16A34A' : overallPct >= 40 ? '#D97706' : '#DC2626';

    Plotly.newPlot(el, [{
      type: 'indicator',
      mode: 'gauge+number',
      value: overallPct,
      number: { suffix: '%', font: { size: 28, family: 'JetBrains Mono, DM Sans, sans-serif', color: '#1B3A5C' } },
      gauge: {
        axis: { range: [0, 100], tickwidth: 1, tickcolor: '#E5E7EB', dtick: 25, tickfont: { size: 10 } },
        bar: { color: color, thickness: 0.6 },
        bgcolor: '#F3F4F6',
        borderwidth: 0,
        steps: [
          { range: [0, 40], color: '#FEE2E2' },
          { range: [40, 70], color: '#FEF3C7' },
          { range: [70, 100], color: '#DCFCE7' },
        ],
      },
    }], {
      margin: { t: 25, b: 10, l: 20, r: 20 },
      paper_bgcolor: 'transparent',
      font: { family: 'DM Sans, system-ui, sans-serif' },
    }, { responsive: true, displayModeBar: false });
  }

  async function exportPdf() {
    const el = document.getElementById('generalDashboardContent');
    if (!el) {
      alert('Dashboard content not found.');
      return;
    }
    if (typeof html2canvas !== 'function') {
      alert('html2canvas library not loaded.');
      return;
    }

    window.App.showSpinner();
    try {
      // Resolve the selected period for header metadata
      const sel = MonthFilter.getSelected('mfGeneralDashboard');
      const month = (Array.isArray(sel) && sel.length === 1) ? sel[0] : null;
      const year  = null;

      // Give Plotly charts a beat to settle on the current viewport before
      // we snapshot; html2canvas paints whatever pixels are on screen.
      await new Promise(r => setTimeout(r, 250));

      // Capture the dashboard at 2x resolution. Use the element's full
      // scroll dimensions so off-screen sections are included.
      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
        windowWidth:  el.scrollWidth,
        windowHeight: el.scrollHeight,
        width:  el.scrollWidth,
        height: el.scrollHeight,
      });

      const imageB64 = canvas.toDataURL('image/png');
      const res = await API.exportGeneralDashboardFullPdf(imageB64, month, year);

      if (res && res.success) {
        window.App.showToast(`PDF exported (${res.pages || 1} page${(res.pages || 1) !== 1 ? 's' : ''})`);
      } else if (res && res.error === 'Cancelled') {
        // User dismissed save dialog
      } else {
        alert('Export failed: ' + (res ? res.error : 'Unknown error'));
      }
    } catch (e) {
      alert('Export error: ' + (e.message || e));
    } finally {
      window.App.hideSpinner();
    }
  }

  return { load, exportPdf };
})();

window.GeneralDashboardPage = GeneralDashboardPage;
