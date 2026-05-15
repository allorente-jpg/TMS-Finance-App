/**
 * charts.js — Plotly.js chart factory functions.
 * All charts use the consistent TMS brand palette.
 */
const Charts = (() => {
  const NAVY    = '#1B3A5C';
  const ACCENT  = '#2E75B6';
  const GREEN   = '#16A34A';
  const RED     = '#DC2626';
  const YELLOW  = '#D97706';
  const FONT    = 'DM Sans, system-ui, sans-serif';

  // Color palette for multi-series charts
  const PALETTE = [
    '#2E75B6', '#16A34A', '#D97706', '#7C3AED',
    '#DB2777', '#0891B2', '#EA580C', '#65A30D',
  ];

  const LAYOUT_BASE = {
    font:   { family: FONT, color: '#1A1A2E' },
    paper_bgcolor: 'transparent',
    plot_bgcolor:  'transparent',
    margin: { t: 10, r: 10, b: 40, l: 60 },
    hoverlabel: { font: { family: FONT } },
  };

  const CONFIG = {
    displaylogo: false,
    modeBarButtonsToRemove: ['select2d', 'lasso2d', 'autoScale2d'],
    toImageButtonOptions: { format: 'png', filename: 'tms-chart' },
    responsive: true,
  };

  function _axis(extra = {}) {
    return {
      gridcolor: '#E5E7EB',
      linecolor: '#E5E7EB',
      tickfont:  { family: FONT, size: 11 },
      ...extra,
    };
  }

  function fmt(val) {
    if (val == null) return '';
    const abs = Math.abs(val);
    if (abs >= 1_000_000) return `$${(val / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000)     return `$${(val / 1_000).toFixed(0)}K`;
    return `$${val.toFixed(0)}`;
  }

  /**
   * Multi-year line chart: Revenue, Gross Profit, EBITDA, Net Income
   * data: [{year, revenue, gross_profit, ebitda, net_income}, ...]
   */
  function revenueTrendLine(data, elementId) {
    if (!data || !data.length) return;
    const years = data.map(d => String(d.year));
    const series = [
      { key: 'revenue',      name: 'Revenue',      color: ACCENT, fill: 'rgba(46,117,182,0.12)' },
      { key: 'gross_profit', name: 'Gross Profit', color: GREEN,  fill: 'rgba(22,163,74,0.10)' },
      { key: 'ebitda',       name: 'EBITDA',       color: YELLOW, fill: 'rgba(217,119,6,0.10)' },
      { key: 'net_income',   name: 'Net Income',   color: NAVY,   fill: 'rgba(27,58,92,0.10)' },
    ];
    const _fmtVal = v => {
      if (Math.abs(v) >= 1e6) return '$' + (v / 1e6).toFixed(1) + 'M';
      if (Math.abs(v) >= 1e3) return '$' + (v / 1e3).toFixed(0) + 'K';
      return '$' + v.toFixed(0);
    };
    const traces = series.map((s, i) => ({
      x: years,
      y: data.map(d => d[s.key]),
      name: s.name,
      type: 'scatter',
      mode: 'lines+markers+text',
      fill: i === 0 ? 'tozeroy' : 'tonexty',
      fillcolor: s.fill,
      line:   { color: s.color, width: 3, shape: 'spline', smoothing: 0.8 },
      marker: { color: '#fff', size: 8, line: { color: s.color, width: 2.5 } },
      text: data.map(d => _fmtVal(d[s.key])),
      textposition: 'top center',
      textfont: { size: 10, color: s.color, family: FONT },
      cliponaxis: false,
      hovertemplate: `<b>${s.name}</b><br>%{x}: $%{y:,.0f}<extra></extra>`,
    }));
    Plotly.react(elementId, traces, {
      ...LAYOUT_BASE,
      margin: { t: 40, b: 40, l: 70, r: 20 },
      legend: { orientation: 'h', y: -0.18, x: 0.5, xanchor: 'center', font: { family: FONT, size: 11, color: '#374151' }, bgcolor: 'transparent' },
      xaxis: { showgrid: false, tickfont: { size: 12, color: '#6B7280', family: FONT }, linecolor: '#E5E7EB', linewidth: 1 },
      yaxis: { tickprefix: '$', separatethousands: true, tickfont: { size: 11, color: '#6B7280', family: FONT }, gridcolor: '#F3F4F6', gridwidth: 1, zeroline: true, zerolinecolor: '#E5E7EB' },
    }, CONFIG);
  }

  /**
   * Stacked horizontal bar: customer mix
   * data: [{customer_group, amount, pct_of_revenue}, ...]
   */
  function customerMixBar(data, elementId) {
    if (!data || !data.length) return;
    const top = data.slice(0, 8);
    const trace = {
      x: top.map(d => d.amount),
      y: top.map(d => d.customer_group),
      type: 'bar',
      orientation: 'h',
      marker: { color: top.map((_, i) => PALETTE[i % PALETTE.length]) },
      text:  top.map(d => `${d.pct_of_revenue.toFixed(1)}%`),
      textposition: 'outside',
      cliponaxis: false,
      hovertemplate: '<b>%{y}</b><br>%{x:$,.0f}<extra></extra>',
    };
    Plotly.react(elementId, [trace], {
      ...LAYOUT_BASE,
      margin:  { t: 10, r: 80, b: 30, l: 120 },
      xaxis:   _axis({ showticklabels: false, showgrid: false, zeroline: false }),
      yaxis:   _axis({ autorange: 'reversed' }),
      bargap:  0.3,
    }, CONFIG);
  }

  /**
   * Grouped bar: COGS categories by year
   * data: { years: [...], byYear: { year: [{display_label, amount}, ...] } }
   */
  function cogsGroupedBar(data, elementId) {
    if (!data) return;
    const { years, byYear } = data;
    if (!years || !years.length) return;

    // Collect unique labels
    const labels = [...new Set(
      Object.values(byYear).flatMap(rows => rows.map(r => r.display_label))
    )];

    const traces = years.map((yr, i) => {
      const rows = byYear[yr] || [];
      const map = Object.fromEntries(rows.map(r => [r.display_label, r.amount]));
      return {
        name: String(yr),
        x: labels,
        y: labels.map(l => map[l] || 0),
        type: 'bar',
        marker: { color: PALETTE[i % PALETTE.length] },
        text: labels.map(l => fmt(map[l] || 0)),
        textposition: 'outside',
        cliponaxis: false,
        textfont: { family: FONT, size: 9, color: PALETTE[i % PALETTE.length] },
        hovertemplate: '<b>%{x}</b><br>' + yr + ': %{y:$,.0f}<extra></extra>',
      };
    });

    Plotly.react(elementId, traces, {
      ...LAYOUT_BASE,
      margin: { ...LAYOUT_BASE.margin, t: 40 },
      barmode: 'group',
      legend:  { orientation: 'h', y: -0.3, font: { family: FONT, size: 11 } },
      xaxis:   _axis({ tickangle: -30, tickfont: { family: FONT, size: 10 } }),
      yaxis:   _axis({ showticklabels: false, showgrid: false, zeroline: false }),
    }, CONFIG);
  }

  /**
   * Horizontal bar: top N OPEX categories
   * data: [{display_label, amount}, ...]
   */
  function opexHorizontalBar(data, elementId) {
    if (!data || !data.length) return;
    const top = data.slice(0, 10);
    const trace = {
      x: top.map(d => d.amount),
      y: top.map(d => d.display_label),
      type: 'bar',
      orientation: 'h',
      marker: { color: ACCENT },
      text: top.map(d => fmt(d.amount)),
      textposition: 'outside',
      cliponaxis: false,
      textfont: { family: FONT, size: 10, color: NAVY },
      hovertemplate: '<b>%{y}</b><br>%{x:$,.0f}<extra></extra>',
    };
    Plotly.react(elementId, [trace], {
      ...LAYOUT_BASE,
      margin: { t: 10, r: 80, b: 30, l: 160 },
      xaxis:  _axis({ showticklabels: false, showgrid: false, zeroline: false }),
      yaxis:  _axis({ autorange: 'reversed' }),
      bargap: 0.3,
    }, CONFIG);
  }

  /**
   * Stacked bar: revenue by customer across years
   * data: { years: [...], byYear: { year: [{customer, amount}, ...] } }
   */
  function customerLobBar(data, elementId) {
    if (!data) return;
    const { years, byYear } = data;
    if (!years || !years.length) return;

    const NAMED = ['DELL USA', 'DELL MEX'];
    const yearLabels = years.map(String);

    // Aggregate into DELL USA, DELL MEX, Other LOBs per year
    const groups = [...NAMED, 'Other LOBs'];
    const groupAmounts = {};
    groups.forEach(g => {
      groupAmounts[g] = years.map(yr => {
        const rows = byYear[yr] || [];
        if (g === 'Other LOBs') {
          return rows.filter(r => !NAMED.includes(r.customer))
                     .reduce((s, r) => s + r.amount, 0);
        }
        const match = rows.find(r => r.customer === g);
        return match ? match.amount : 0;
      });
    });

    const barTraces = groups.map((g, i) => ({
      name: g,
      x: yearLabels,
      y: groupAmounts[g],
      text: groupAmounts[g].map(v => v > 0 ? fmt(v) : ''),
      textposition: 'auto',
      textfont: { family: FONT, size: 11, color: '#fff' },
      insidetextanchor: 'middle',
      outsidetextfont: { family: FONT, size: 11, color: PALETTE[i % PALETTE.length] },
      type: 'bar',
      marker: {
        color: PALETTE[i % PALETTE.length],
        line: { color: '#fff', width: 0.5 },
      },
      hovertemplate: '<b>' + g + '</b><br>%{x}: %{y:$,.0f}<extra></extra>',
    }));

    // Total revenue annotations above each bar
    const totals = years.map(yr => {
      const rows = byYear[yr] || [];
      return rows.reduce((s, r) => s + r.amount, 0);
    });

    const annotations = years.map((yr, i) => ({
      x: String(yr),
      y: totals[i],
      text: `<b>${fmt(totals[i])}</b>`,
      showarrow: false,
      yanchor: 'bottom',
      yshift: 18,
      font: { family: FONT, size: 12, color: NAVY },
    }));

    // Connecting line across total revenue labels
    const lineTrace = {
      x: yearLabels,
      y: totals,
      mode: 'lines+markers',
      type: 'scatter',
      line: { color: NAVY, width: 1.5, dash: 'dot' },
      marker: { color: NAVY, size: 5, symbol: 'diamond' },
      showlegend: false,
      hoverinfo: 'skip',
      yaxis: 'y2',
    };

    Plotly.react(elementId, [...barTraces, lineTrace], {
      ...LAYOUT_BASE,
      margin: { ...LAYOUT_BASE.margin, t: 40 },
      barmode: 'stack',
      annotations,
      legend: {
        orientation: 'h', y: -0.2,
        font: { family: FONT, size: 10 },
        traceorder: 'normal',
      },
      xaxis: _axis({ tickfont: { family: FONT, size: 12 }, showgrid: false, zeroline: false }),
      yaxis: _axis({ showticklabels: false, showgrid: false, zeroline: false, range: [0, 20_000_000] }),
      yaxis2: {
        overlaying: 'y',
        side: 'right',
        showgrid: false,
        showticklabels: false,
        range: [0, 20_000_000],
      },
    }, CONFIG);
  }

  /**
   * 100% stacked bar: customer mix % per year
   * data: { years: [...], byYear: { year: [{customer, amount}, ...] } }
   */
  function customerMixPctBar(data, elementId) {
    if (!data) return;
    const { years, byYear } = data;
    if (!years || !years.length) return;

    const NAMED = ['DELL USA', 'DELL MEX'];
    const groups = [...NAMED, 'Other LOBs'];
    const yearLabels = years.map(String);

    // Calculate percentages per year
    const groupPcts = {};
    groups.forEach(g => {
      groupPcts[g] = years.map(yr => {
        const rows = byYear[yr] || [];
        const total = rows.reduce((s, r) => s + r.amount, 0) || 1;
        let amt;
        if (g === 'Other LOBs') {
          amt = rows.filter(r => !NAMED.includes(r.customer))
                    .reduce((s, r) => s + r.amount, 0);
        } else {
          const match = rows.find(r => r.customer === g);
          amt = match ? match.amount : 0;
        }
        return +(amt / total * 100).toFixed(1);
      });
    });

    const traces = groups.map((g, i) => ({
      name: g,
      x: yearLabels,
      y: groupPcts[g],
      text: groupPcts[g].map(v => v > 0 ? `${v.toFixed(1)}%` : ''),
      textposition: 'auto',
      textfont: { family: FONT, size: 12, color: '#fff' },
      insidetextanchor: 'middle',
      type: 'bar',
      marker: {
        color: PALETTE[i % PALETTE.length],
        line: { color: '#fff', width: 0.5 },
      },
      hovertemplate: '<b>' + g + '</b><br>%{x}: %{y:.1f}%<extra></extra>',
    }));

    Plotly.react(elementId, traces, {
      ...LAYOUT_BASE,
      margin: { ...LAYOUT_BASE.margin, t: 10 },
      barmode: 'stack',
      legend: {
        orientation: 'h', y: -0.2,
        font: { family: FONT, size: 10 },
        traceorder: 'normal',
      },
      xaxis: _axis({ tickfont: { family: FONT, size: 12 }, showgrid: false, zeroline: false }),
      yaxis: _axis({ showticklabels: false, showgrid: false, zeroline: false, range: [0, 100] }),
    }, CONFIG);
  }

  /**
   * Horizontal bar: LOB revenue breakdown
   * data: [{label, amount, pct_of_revenue}, ...]
   */
  function lobHorizontalBar(data, elementId) {
    if (!data || !data.length) return;
    const top = data.slice(0, 10);
    const trace = {
      x: top.map(d => d.amount),
      y: top.map(d => d.label),
      type: 'bar',
      orientation: 'h',
      marker: { color: top.map((_, i) => PALETTE[i % PALETTE.length]) },
      text:  top.map(d => `${d.pct_of_revenue.toFixed(1)}%`),
      textposition: 'outside',
      cliponaxis: false,
      hovertemplate: '<b>%{y}</b><br>%{x:$,.0f}<extra></extra>',
    };
    Plotly.react(elementId, [trace], {
      ...LAYOUT_BASE,
      margin:  { t: 10, r: 80, b: 30, l: 200 },
      xaxis:   _axis({ showticklabels: false, showgrid: false, zeroline: false }),
      yaxis:   _axis({ autorange: 'reversed' }),
      bargap:  0.3,
    }, CONFIG);
  }

  /**
   * Grouped bar: Main LOB revenue by year
   * data: { years: [...], byYear: { year: [{main_lob, amount}, ...] } }
   */
  function lobGroupedBar(data, elementId) {
    if (!data) return;
    const { years, byYear } = data;
    if (!years || !years.length) return;

    // Collect all LOBs, sorted by total amount descending (largest first in stack)
    const lobTotals = {};
    Object.values(byYear).forEach(rows =>
      rows.forEach(r => { lobTotals[r.main_lob] = (lobTotals[r.main_lob] || 0) + r.amount; })
    );
    const lobs = Object.keys(lobTotals).sort((a, b) => lobTotals[b] - lobTotals[a]);

    const yearLabels = years.map(String);

    // Stacked bar traces — one per LOB
    const barTraces = lobs.map((lob, i) => {
      const amounts = years.map(yr => {
        const rows = byYear[yr] || [];
        const match = rows.find(r => r.main_lob === lob);
        return match ? match.amount : 0;
      });
      return {
        name: lob,
        x: yearLabels,
        y: amounts,
        text: amounts.map(v => v > 0 && lob !== 'Other' ? fmt(v) : ''),
        textposition: 'auto',
        textfont: { family: FONT, size: 12, color: '#fff' },
        insidetextanchor: 'middle',
        outsidetextfont: { family: FONT, size: 12, color: PALETTE[i % PALETTE.length] },
        type: 'bar',
        marker: {
          color: PALETTE[i % PALETTE.length],
          line: { color: '#fff', width: 0.5 },
        },
        hovertemplate: '<b>' + lob + '</b><br>%{x}: %{y:$,.0f}<extra></extra>',
      };
    });

    // Total revenue per year for the line overlay
    const totals = years.map(yr => {
      const rows = byYear[yr] || [];
      return rows.reduce((s, r) => s + r.amount, 0);
    });

    const lineTrace = {
      name: 'Total Revenue',
      x: yearLabels,
      y: totals,
      text: totals.map(v => fmt(v)),
      textposition: 'bottom center',
      textfont: { family: FONT, size: 11, color: NAVY },
      mode: 'lines+markers+text',
      type: 'scatter',
      yaxis: 'y2',
      line: { color: NAVY, width: 2.5, dash: 'dot' },
      marker: { color: NAVY, size: 7, symbol: 'diamond' },
      hovertemplate: '<b>Total Revenue</b><br>%{x}: %{y:$,.0f}<extra></extra>',
    };

    Plotly.react(elementId, [...barTraces, lineTrace], {
      ...LAYOUT_BASE,
      margin: { ...LAYOUT_BASE.margin, t: 50 },
      barmode: 'stack',
      legend: {
        orientation: 'h', y: -0.2,
        font: { family: FONT, size: 11 },
        traceorder: 'normal',
      },
      xaxis: _axis({ tickfont: { family: FONT, size: 12 }, showgrid: false, zeroline: false }),
      yaxis: _axis({ showticklabels: false, showgrid: false, zeroline: false, range: [0, 25_000_000] }),
      yaxis2: {
        overlaying: 'y',
        side: 'right',
        showgrid: false,
        showticklabels: false,
        range: [0, Math.max(...totals) * 1.05],
      },
    }, CONFIG);
  }

  /**
   * Bar + line chart: Net Income Margin % by year
   * data: [{year, revenue, net_income}, ...]
   */
  function netIncomeMarginBar(data, elementId) {
    if (!data || !data.length) return;
    const years = data.map(d => String(d.year));
    const margins = data.map(d => {
      const rev = d.revenue || 1;
      return +(d.net_income / rev * 100).toFixed(2);
    });

    const lineTrace = {
      x: years,
      y: margins,
      type: 'scatter',
      mode: 'lines+markers+text',
      line: { color: ACCENT, width: 2.5 },
      marker: { color: ACCENT, size: 7 },
      text: margins.map(v => `${v.toFixed(1)}%`),
      textposition: 'top center',
      cliponaxis: false,
      textfont: { family: FONT, size: 12, color: NAVY },
      hovertemplate: '<b>%{x}</b><br>Net Income Margin: %{y:.1f}%<extra></extra>',
    };

    Plotly.react(elementId, [lineTrace], {
      ...LAYOUT_BASE,
      margin: { ...LAYOUT_BASE.margin, t: 40 },
      showlegend: false,
      xaxis: _axis({ tickfont: { family: FONT, size: 12 }, showgrid: false, zeroline: false }),
      yaxis: _axis({
        showticklabels: false,
        showgrid: false,
        zeroline: false,
        range: [0, 50],
      }),
    }, CONFIG);
  }

  /**
   * Bar chart: Total Revenue per year
   * data: [{year, revenue}, ...]
   */
  function totalRevenueBar(data, elementId) {
    if (!data || !data.length) return;
    const years = data.map(d => String(d.year));
    const revenues = data.map(d => d.revenue || 0);

    const barTrace = {
      x: years,
      y: revenues,
      type: 'bar',
      marker: {
        color: ACCENT,
        line: { color: '#fff', width: 0.5 },
      },
      text: revenues.map(v => fmt(v)),
      textposition: 'outside',
      cliponaxis: false,
      textfont: { family: FONT, size: 12, color: NAVY },
      hovertemplate: '<b>%{x}</b><br>Revenue: %{y:$,.0f}<extra></extra>',
    };

    Plotly.react(elementId, [barTrace], {
      ...LAYOUT_BASE,
      margin: { ...LAYOUT_BASE.margin, t: 40 },
      showlegend: false,
      xaxis: _axis({ tickfont: { family: FONT, size: 12 }, showgrid: false, zeroline: false }),
      yaxis: _axis({ showticklabels: false, showgrid: false, zeroline: false, range: [0, 25_000_000] }),
    }, CONFIG);
  }

  /**
   * Line chart: COGS as % of Sales by year
   * data: [{year, revenue, total_cogs}, ...]
   */
  function cogsPctLine(data, elementId) {
    if (!data || !data.length) return;
    const years = data.map(d => String(d.year));
    const pcts = data.map(d => {
      const rev = d.revenue || 1;
      return +((d.total_cogs || 0) / rev * 100).toFixed(2);
    });

    const lineTrace = {
      x: years,
      y: pcts,
      type: 'scatter',
      mode: 'lines+markers+text',
      line: { color: RED, width: 2.5 },
      marker: { color: RED, size: 7 },
      text: pcts.map(v => `${v.toFixed(1)}%`),
      textposition: 'top center',
      cliponaxis: false,
      textfont: { family: FONT, size: 12, color: NAVY },
      hovertemplate: '<b>%{x}</b><br>COGS % of Sales: %{y:.1f}%<extra></extra>',
    };

    Plotly.react(elementId, [lineTrace], {
      ...LAYOUT_BASE,
      margin: { ...LAYOUT_BASE.margin, t: 40 },
      showlegend: false,
      xaxis: _axis({ tickfont: { family: FONT, size: 12 }, showgrid: false, zeroline: false }),
      yaxis: _axis({
        showticklabels: false,
        showgrid: false,
        zeroline: false,
        range: [0, 100],
      }),
    }, CONFIG);
  }

  /**
   * Line chart: OPEX (excl. Professional Fees) as % of Sales by year
   * data: [{year, revenue, opex_ex_prof}, ...]
   */
  function opexPctLine(data, elementId) {
    if (!data || !data.length) return;
    const years = data.map(d => String(d.year));
    const pcts = data.map(d => {
      const rev = d.revenue || 1;
      return +((d.opex_ex_prof || 0) / rev * 100).toFixed(2);
    });

    const lineTrace = {
      x: years,
      y: pcts,
      type: 'scatter',
      mode: 'lines+markers+text',
      line: { color: YELLOW, width: 2.5 },
      marker: { color: YELLOW, size: 7 },
      text: pcts.map(v => `${v.toFixed(1)}%`),
      textposition: 'top center',
      cliponaxis: false,
      textfont: { family: FONT, size: 12, color: NAVY },
      hovertemplate: '<b>%{x}</b><br>OPEX % of Sales (excl. Prof. Fees): %{y:.1f}%<extra></extra>',
    };

    Plotly.react(elementId, [lineTrace], {
      ...LAYOUT_BASE,
      margin: { ...LAYOUT_BASE.margin, t: 40 },
      showlegend: false,
      xaxis: _axis({ tickfont: { family: FONT, size: 12 }, showgrid: false, zeroline: false }),
      yaxis: _axis({
        showticklabels: false,
        showgrid: false,
        zeroline: false,
        range: [0, 100],
      }),
    }, CONFIG);
  }

  /**
   * Bar chart: Net Income without Partner Distribution per year
   * data: [{year, net_income_ex_partner}, ...]
   */
  function netIncomeExPartnerBar(data, elementId) {
    if (!data || !data.length) return;
    const years = data.map(d => String(d.year));
    const values = data.map(d => d.net_income_ex_partner || 0);

    const barTrace = {
      x: years,
      y: values,
      type: 'bar',
      marker: {
        color: values.map(v => v >= 0 ? GREEN : RED),
        line: { color: '#fff', width: 0.5 },
      },
      text: values.map(v => fmt(v)),
      textposition: 'outside',
      cliponaxis: false,
      textfont: { family: FONT, size: 12, color: NAVY },
      hovertemplate: '<b>%{x}</b><br>NI w/o Partner Dist.: %{y:$,.0f}<extra></extra>',
    };

    const maxVal = Math.max(...values.map(Math.abs), 1);

    Plotly.react(elementId, [barTrace], {
      ...LAYOUT_BASE,
      margin: { ...LAYOUT_BASE.margin, t: 40 },
      showlegend: false,
      xaxis: _axis({ tickfont: { family: FONT, size: 12 }, showgrid: false, zeroline: false }),
      yaxis: _axis({ showticklabels: false, showgrid: false, zeroline: false, range: [0, maxVal * 1.3] }),
    }, CONFIG);
  }

  /**
   * Line chart: Net Margin % (excl. Partner) per year
   * data: [{year, revenue, net_income_ex_partner}, ...]
   */
  function netMarginExPartnerLine(data, elementId) {
    if (!data || !data.length) return;
    const years = data.map(d => String(d.year));
    const margins = data.map(d => {
      const rev = d.revenue || 1;
      return +((d.net_income_ex_partner || 0) / rev * 100).toFixed(2);
    });

    const lineTrace = {
      x: years,
      y: margins,
      type: 'scatter',
      mode: 'lines+markers+text',
      line: { color: GREEN, width: 2.5 },
      marker: { color: GREEN, size: 7 },
      text: margins.map(v => `${v.toFixed(1)}%`),
      textposition: 'top center',
      cliponaxis: false,
      textfont: { family: FONT, size: 12, color: NAVY },
      hovertemplate: '<b>%{x}</b><br>Net Margin (excl. Partner): %{y:.1f}%<extra></extra>',
    };

    Plotly.react(elementId, [lineTrace], {
      ...LAYOUT_BASE,
      margin: { ...LAYOUT_BASE.margin, t: 40 },
      showlegend: false,
      xaxis: _axis({ tickfont: { family: FONT, size: 12 }, showgrid: false, zeroline: false }),
      yaxis: _axis({ showticklabels: false, showgrid: false, zeroline: false, range: [0, 50] }),
    }, CONFIG);
  }

  /**
   * Line chart: Sales Growth % year-over-year
   * data: [{year, revenue}, ...]
   */
  function salesGrowthLine(data, elementId) {
    if (!data || data.length < 2) {
      const el = document.getElementById(elementId);
      if (el) el.innerHTML = '<div style="text-align:center;padding:80px 0;color:#999">Need 2+ years for growth</div>';
      return;
    }
    const years = [];
    const growths = [];
    for (let i = 1; i < data.length; i++) {
      const prev = data[i - 1].revenue || 1;
      const curr = data[i].revenue || 0;
      const pct = +((curr - prev) / Math.abs(prev) * 100).toFixed(1);
      years.push(String(data[i].year));
      growths.push(pct);
    }

    const lineTrace = {
      x: years,
      y: growths,
      type: 'scatter',
      mode: 'lines+markers+text',
      line: { color: ACCENT, width: 2.5 },
      marker: { color: growths.map(v => v >= 0 ? GREEN : RED), size: 8 },
      text: growths.map(v => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`),
      textposition: 'top center',
      cliponaxis: false,
      textfont: { family: FONT, size: 12, color: NAVY },
      hovertemplate: '<b>%{x}</b><br>Sales Growth: %{text}<extra></extra>',
    };

    const maxAbs = Math.max(...growths.map(Math.abs), 10);

    Plotly.react(elementId, [lineTrace], {
      ...LAYOUT_BASE,
      margin: { ...LAYOUT_BASE.margin, t: 40 },
      showlegend: false,
      xaxis: _axis({ tickfont: { family: FONT, size: 12 }, showgrid: false, zeroline: false }),
      yaxis: _axis({
        showticklabels: false,
        showgrid: false,
        zeroline: true,
        zerolinecolor: '#CBD5E1',
        range: [-maxAbs * 0.3, maxAbs * 1.5],
      }),
    }, CONFIG);
  }

  /**
   * Bar chart: Net Income (dollar) per year
   * data: [{year, net_income}, ...]
   */
  function netIncomeBar(data, elementId) {
    if (!data || !data.length) return;
    const years = data.map(d => String(d.year));
    const values = data.map(d => d.net_income || 0);

    const barTrace = {
      x: years,
      y: values,
      type: 'bar',
      marker: {
        color: values.map(v => v >= 0 ? ACCENT : RED),
        line: { color: '#fff', width: 0.5 },
      },
      text: values.map(v => fmt(v)),
      textposition: 'outside',
      cliponaxis: false,
      textfont: { family: FONT, size: 12, color: NAVY },
      hovertemplate: '<b>%{x}</b><br>Net Income: %{y:$,.0f}<extra></extra>',
    };

    const maxVal = Math.max(...values.map(Math.abs), 1);

    Plotly.react(elementId, [barTrace], {
      ...LAYOUT_BASE,
      margin: { ...LAYOUT_BASE.margin, t: 40 },
      showlegend: false,
      xaxis: _axis({ tickfont: { family: FONT, size: 12 }, showgrid: false, zeroline: false }),
      yaxis: _axis({ showticklabels: false, showgrid: false, zeroline: false, range: [0, maxVal * 1.3] }),
    }, CONFIG);
  }

  /**
   * Horizontal bar chart: Sales growth drivers by sub-LOB (delta)
   * drivers: [{sub_lob, delta, current, prior, pct_change}, ...]
   */
  function salesGrowthDriversChart(drivers, elementId) {
    if (!drivers || !drivers.length) return;

    // Take top 8 by absolute delta
    const top = drivers.slice(0, 8).reverse(); // reverse for bottom-up display

    const labels = top.map(d => d.sub_lob);
    const deltas = top.map(d => d.delta);
    const colors = deltas.map(v => v >= 0 ? GREEN : RED);
    const textLabels = top.map(d => {
      const sign = d.delta >= 0 ? '+' : '';
      const pct = d.prior ? ` (${sign}${d.pct_change.toFixed(0)}%)` : ' (new)';
      return `${sign}${fmt(Math.abs(d.delta))}${pct}`;
    });

    const trace = {
      x: deltas,
      y: labels,
      type: 'bar',
      orientation: 'h',
      marker: {
        color: colors,
        line: { color: '#fff', width: 0.5 },
      },
      text: textLabels,
      textposition: 'outside',
      cliponaxis: false,
      textfont: { family: FONT, size: 11, color: NAVY },
      hovertemplate: '<b>%{y}</b><br>Change: %{x:$,.0f}<extra></extra>',
    };

    const maxAbs = Math.max(...deltas.map(Math.abs), 1);

    Plotly.react(elementId, [trace], {
      ...LAYOUT_BASE,
      margin: { t: 5, r: 100, b: 30, l: 250 },
      showlegend: false,
      xaxis: _axis({
        zeroline: true,
        zerolinecolor: '#CBD5E1',
        zerolinewidth: 1.5,
        showgrid: false,
        showticklabels: false,
        range: [-maxAbs * 1.4, maxAbs * 1.4],
      }),
      yaxis: _axis({
        showgrid: false,
        tickfont: { family: FONT, size: 11 },
      }),
      bargap: 0.25,
    }, CONFIG);
  }

  // ─── Payroll charts ──────────────────────────────────────────────────────

  function payrollHeadcountBar(yearly, elementId) {
    if (!yearly || !yearly.length) return;
    const years = yearly.map(d => String(d.year));
    const counts = yearly.map(d => d.headcount);
    Plotly.react(elementId, [{
      x: years, y: counts, type: 'bar',
      marker: { color: ACCENT, line: { color: '#fff', width: 0.5 } },
      text: counts.map(String), textposition: 'outside',
      cliponaxis: false,
      textfont: { family: FONT, size: 12, color: NAVY },
      hovertemplate: '<b>FY%{x}</b><br>Headcount: %{y}<extra></extra>',
    }], {
      ...LAYOUT_BASE,
      margin: { ...LAYOUT_BASE.margin, t: 40 },
      yaxis: _axis({ showticklabels: false, showgrid: false, zeroline: false }),
      xaxis: _axis({}),
    }, CONFIG);
  }

  function payrollCostBar(yearly, elementId) {
    if (!yearly || !yearly.length) return;
    const years = yearly.map(d => String(d.year));
    const grossVals = yearly.map(d => d.total_gross);
    const taxVals = yearly.map(d => d.employer_taxes);
    const totals = yearly.map(d => (d.total_gross || 0) + (d.employer_taxes || 0));
    const annotations = years.map((yr, i) => ({
      x: yr, y: totals[i], text: `<b>${fmt(totals[i])}</b>`, showarrow: false, yshift: 14, font: { family: FONT, size: 11, color: NAVY },
    }));
    Plotly.react(elementId, [
      {
        x: years, y: grossVals, type: 'bar', name: 'Gross Pay',
        marker: { color: ACCENT },
        text: grossVals.map(v => fmt(v)),
        textposition: 'inside',
        textfont: { family: FONT, size: 10, color: '#fff' },
        insidetextanchor: 'middle',
        hovertemplate: '<b>FY%{x}</b><br>Gross: $%{y:,.0f}<extra></extra>',
      },
      {
        x: years, y: taxVals, type: 'bar', name: 'Employer Taxes',
        marker: { color: YELLOW },
        text: taxVals.map(v => fmt(v)),
        textposition: 'inside',
        textfont: { family: FONT, size: 10, color: '#fff' },
        insidetextanchor: 'middle',
        hovertemplate: '<b>FY%{x}</b><br>Taxes: $%{y:,.0f}<extra></extra>',
      },
    ], {
      ...LAYOUT_BASE,
      margin: { ...LAYOUT_BASE.margin, t: 40 },
      barmode: 'stack',
      annotations,
      yaxis: _axis({ showticklabels: false, showgrid: false, zeroline: false }),
      xaxis: _axis({}),
      legend: { font: { family: FONT, size: 11 }, orientation: 'h', y: 1.12, x: 0.5, xanchor: 'center' },
    }, CONFIG);
  }

  function payrollAvgCostLine(yearly, elementId) {
    if (!yearly || !yearly.length) return;
    const years = yearly.map(d => String(d.year));
    const vals = yearly.map(d => d.avg_cost_per_emp);
    Plotly.react(elementId, [{
      x: years, y: vals, type: 'scatter', mode: 'lines+markers+text',
      line: { color: GREEN, width: 2.5 },
      marker: { color: GREEN, size: 8 },
      text: vals.map(v => fmt(v)), textposition: 'top center',
      cliponaxis: false,
      textfont: { family: FONT, size: 11, color: NAVY },
      hovertemplate: '<b>FY%{x}</b><br>Avg Cost/Emp: $%{y:,.0f}<extra></extra>',
    }], {
      ...LAYOUT_BASE,
      margin: { ...LAYOUT_BASE.margin, t: 40 },
      yaxis: _axis({ showticklabels: false, showgrid: false, zeroline: false }),
      xaxis: _axis({}),
    }, CONFIG);
  }

  function payrollCostPerHourLine(yearly, elementId) {
    if (!yearly || !yearly.length) return;
    const years = yearly.map(d => String(d.year));
    const vals = yearly.map(d => d.cost_per_hour);
    Plotly.react(elementId, [{
      x: years, y: vals, type: 'scatter', mode: 'lines+markers+text',
      line: { color: RED, width: 2.5 },
      marker: { color: vals.map(v => v <= (vals[0] || 999) ? GREEN : RED), size: 8 },
      text: vals.map(v => '$' + v.toFixed(2)), textposition: 'top center',
      cliponaxis: false,
      textfont: { family: FONT, size: 11, color: NAVY },
      hovertemplate: '<b>FY%{x}</b><br>Cost/Hour: $%{y:.2f}<extra></extra>',
    }], {
      ...LAYOUT_BASE,
      margin: { ...LAYOUT_BASE.margin, t: 40 },
      yaxis: _axis({ showticklabels: false, showgrid: false, zeroline: false }),
      xaxis: _axis({}),
    }, CONFIG);
  }

  return {
    revenueTrendLine,
    customerMixBar,
    cogsGroupedBar,
    opexHorizontalBar,
    customerLobBar,
    customerMixPctBar,
    lobHorizontalBar,
    lobGroupedBar,
    netIncomeMarginBar,
    totalRevenueBar,
    cogsPctLine,
    opexPctLine,
    netIncomeExPartnerBar,
    netMarginExPartnerLine,
    salesGrowthLine,
    netIncomeBar,
    salesGrowthDriversChart,
    payrollHeadcountBar,
    payrollCostBar,
    payrollAvgCostLine,
    payrollCostPerHourLine,
    fmt,
  };
})();
