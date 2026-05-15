/**
 * roundRockWhPnl.js — Round Rock / Austin TX warehouse standalone P&L.
 *
 * Sales: revenue rows whose sub_lob starts with "Austin".
 * Costs: COGS + OPEX rows booked to QB class "AUS WHSE".
 * Payroll: total_cost from the loaded payroll DataFrame for active
 *          employees whose work_location contains Austin or Round Rock.
 */
const RoundRockWhPnlPage = (() => {
  let _data = {};

  function _fmt(v) {
    if (!v) return '—';
    const a = Math.abs(v);
    const sign = v < 0 ? '-' : '';
    return sign + '$' + a.toLocaleString('en-US', { maximumFractionDigits: 0 });
  }

  function _signedDollars(v) {
    if (!v) return '—';
    const sign = v > 0 ? '+' : '−';
    return `${sign}$${Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  }

  function _signedPct(cur, prior) {
    if (!prior) return '';
    const pct = ((cur - prior) / Math.abs(prior)) * 100;
    if (!isFinite(pct) || pct === 0) return '';
    const sign = pct > 0 ? '+' : '';
    return `${sign}${pct.toFixed(1)}%`;
  }

  function _esc(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }

  async function load() {
    const container = document.getElementById('roundRockWhPnlContent');
    if (!container) return;
    container.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading Round Rock WH P&L...</div>';
    window.App.showSpinner();
    try {
      const res = await API.getRoundRockWhPnl(null, null);
      _data = (res && !res.error) ? res : {};
    } catch (e) {
      _data = {};
    } finally {
      window.App.hideSpinner();
    }
    _render();
  }

  function _render() {
    const c = document.getElementById('roundRockWhPnlContent');
    if (!c) return;
    if (!_data || !_data.month_data) {
      c.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📂</div>'
        + '<div class="empty-state-title">No data available</div>'
        + '<div class="empty-state-desc">Make sure transactions and payroll are loaded.</div></div>';
      return;
    }

    const mn  = _data.month_name || '';
    const yr  = _data.year || '';
    const py  = _data.prior_year || (yr - 1);
    const ytd = _data.ytd_label  || `Jan-${mn}`;
    const md  = _data.month_data || {};
    const yd  = _data.ytd_data   || {};

    let html = '';
    // Fixed-width "page sheet" — matches landscape Letter content area
    // (~1080px) so on-screen layout maps 1:1 to PDF capture and nothing
    // is squeezed or sliced unpredictably.
    html += `<div id="rrwhReportSheet" style="max-width:1080px;margin:0 auto;font-family:'DM Sans',system-ui,sans-serif;color:#1B3A5C">`;

    // ── PDF page 1: Executive section ──────────────────────────────
    html += `<div id="rrwhSectionExec" style="padding:0;margin-bottom:24px">`;
    // Header strip (period meta + employee count)
    html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:14px 18px;margin-bottom:16px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
      <div>
        <div style="font-size:11px;color:#6B7280;text-transform:uppercase;letter-spacing:.5px;font-weight:600">Period</div>
        <div style="font-size:16px;color:#1B3A5C;font-weight:700;margin-top:2px">${mn} ${yr} &nbsp;·&nbsp; ${ytd} ${yr}</div>
      </div>
      <div>
        <div style="font-size:11px;color:#6B7280;text-transform:uppercase;letter-spacing:.5px;font-weight:600">Active employees</div>
        <div style="font-size:16px;color:#1B3A5C;font-weight:700;margin-top:2px">${(_data.employees || {}).count || 0}
          <span style="font-size:11px;font-weight:500;color:#6B7280">(Austin TX / Round Rock TX)</span></div>
      </div>
      <div>
        <div style="font-size:11px;color:#6B7280;text-transform:uppercase;letter-spacing:.5px;font-weight:600">Sales source</div>
        <div style="font-size:13px;color:#374151;margin-top:2px">Sub-LOBs starting with <code style="background:#F3F4F6;padding:1px 5px;border-radius:3px">Austin</code></div>
      </div>
      <div>
        <div style="font-size:11px;color:#6B7280;text-transform:uppercase;letter-spacing:.5px;font-weight:600">Cost source</div>
        <div style="font-size:13px;color:#374151;margin-top:2px">QB class <code style="background:#F3F4F6;padding:1px 5px;border-radius:3px">AUS WHSE</code></div>
      </div>
    </div>`;
    // Two contribution scorecards
    html += `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(360px,1fr));gap:18px;margin-bottom:18px">`;
    html += _scorecardCard(`${mn} ${yr}`,  md, py);
    html += _scorecardCard(`${ytd} ${yr}`, yd, py);
    html += `</div>`;
    // Narrative cards
    html += _renderNarratives(md, yd, mn, yr, py, ytd);
    html += `</div>`;

    // ── PDF page 2: Sales by Sub-LOB ──────────────────────────────
    html += `<div id="rrwhSectionSales" style="margin-bottom:24px">`;
    html += _renderSubTable(
      'Sales by Sub-LOB',
      'sub_lob', 'amount',
      (md.revenue || {}).revenue_by_sub_lob || [],
      (yd.revenue || {}).revenue_by_sub_lob || [],
      (md.prior || {}).revenue_by_sub_lob   || [],
      (yd.prior || {}).revenue_by_sub_lob   || [],
      mn, yr, py, ytd, 'Sub-LOB', false);
    html += `</div>`;

    // ── PDF page 3: Costs & Expenses ──────────────────────────────
    html += `<div id="rrwhSectionCosts" style="margin-bottom:24px">`;
    html += _renderCostTable(
      'Costs &amp; Expenses (class: AUS WHSE)',
      (md.costs || {}).cost_by_account || [],
      (yd.costs || {}).cost_by_account || [],
      (md.prior || {}).cost_by_account  || [],
      (yd.prior || {}).cost_by_account  || [],
      mn, yr, py, ytd);
    html += `</div>`;

    // ── PDF page 4: Payroll ───────────────────────────────────────
    html += `<div id="rrwhSectionPayroll" style="margin-bottom:24px">`;
    html += _renderPayrollTable(
      md.payroll || {}, yd.payroll || {},
      md.prior   || {}, yd.prior   || {},
      md.summary || {}, yd.summary || {},
      mn, yr, py, ytd);
    html += `</div>`;

    // ── PDF page 5: Charts ────────────────────────────────────────
    html += `<div id="rrwhChartsBlock" style="margin-bottom:24px">`;
    html += `<h2 style="margin:0 0 10px;font-size:17px;font-weight:700;color:#1B3A5C">Visual analytics</h2>`;
    html += `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(420px,1fr));gap:18px;margin-bottom:18px">
      <div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:14px">
        <div style="font-size:13px;font-weight:700;color:#1B3A5C;margin-bottom:8px">${mn} ${yr} — Contribution Bridge</div>
        <div id="rrwhWaterfallMonth" style="width:100%;height:300px"></div>
      </div>
      <div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:14px">
        <div style="font-size:13px;font-weight:700;color:#1B3A5C;margin-bottom:8px">${ytd} ${yr} — Contribution Bridge</div>
        <div id="rrwhWaterfallYtd" style="width:100%;height:300px"></div>
      </div>
    </div>`;
    html += `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(420px,1fr));gap:18px;margin-bottom:18px">
      <div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:14px">
        <div style="font-size:13px;font-weight:700;color:#1B3A5C;margin-bottom:8px">YTD Sales by Sub-LOB — ${yr} vs ${py}</div>
        <div id="rrwhSubLobChart" style="width:100%;height:340px"></div>
      </div>
      <div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:14px">
        <div style="font-size:13px;font-weight:700;color:#1B3A5C;margin-bottom:8px">YTD Cost Composition (${yr})</div>
        <div id="rrwhCostDonut" style="width:100%;height:340px"></div>
      </div>
    </div>`;
    html += `</div>`;
    html += `</div>`;  // close #rrwhReportSheet

    c.innerHTML = html;

    // Render Plotly charts after DOM is ready, then force a resize so
    // each chart picks up its final container width (grid layout settles
    // after the first paint).
    setTimeout(() => {
      _renderWaterfall('rrwhWaterfallMonth', md);
      _renderWaterfall('rrwhWaterfallYtd',   yd);
      _renderSubLobChart(md, yd);
      _renderCostDonut(yd);
      setTimeout(() => {
        ['rrwhWaterfallMonth', 'rrwhWaterfallYtd', 'rrwhSubLobChart', 'rrwhCostDonut']
          .forEach(id => { const el = document.getElementById(id); if (el && window.Plotly) Plotly.Plots.resize(el); });
      }, 100);
    }, 50);
  }

  /* ── Auto-generated variance narratives ─────────────────────────── */

  function _renderNarratives(md, yd, mn, yr, py, ytd) {
    const sm = md.summary || {}, sy = yd.summary || {};
    const mPriorRev   = (md.prior || {}).revenue_by_sub_lob || [];
    const mCurRev     = (md.revenue || {}).revenue_by_sub_lob || [];
    const yPriorCost  = (yd.prior || {}).cost_by_account || [];
    const yCurCost    = (yd.costs || {}).cost_by_account || [];

    // Helper: top mover from two parallel lists keyed by `key`
    function _topMover(curList, priorList, keyField, valField) {
      const m = new Map();
      curList.forEach(r => m.set(r[keyField], { key: r[keyField], cur: r[valField] || 0, prior: 0 }));
      priorList.forEach(r => {
        const e = m.get(r[keyField]) || { key: r[keyField], cur: 0, prior: 0 };
        e.prior = r[valField] || 0;
        m.set(r[keyField], e);
      });
      const arr = [...m.values()].map(e => ({ ...e, delta: e.cur - e.prior }));
      arr.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
      return arr.slice(0, 2).filter(e => e.delta);
    }

    const _signedDollars = (v) => `${v >= 0 ? '+' : '−'}$${Math.abs(v).toLocaleString('en-US',{maximumFractionDigits:0})}`;
    const _pct = (cur, prior) => prior ? ((cur - prior) / Math.abs(prior)) * 100 : 0;
    const _color = (favorable) => favorable ? '#059669' : '#DC2626';
    const _txt = (s) => `<span>${s}</span>`;

    // ── Sales narrative ─────────────────────────────────────────────
    const salesM = _topMover(mCurRev, mPriorRev, 'sub_lob', 'amount');
    const salesY = _topMover(
      (yd.revenue || {}).revenue_by_sub_lob || [],
      (yd.prior   || {}).revenue_by_sub_lob || [],
      'sub_lob', 'amount');
    const revVarM = (sm.revenue || 0) - (sm.prior_revenue || 0);
    const revVarY = (sy.revenue || 0) - (sy.prior_revenue || 0);
    const revPctM = _pct(sm.revenue, sm.prior_revenue);
    const revPctY = _pct(sy.revenue, sy.prior_revenue);
    let salesBlurb = `<b>${mn} ${yr}</b> sales of <b>${_fmt(sm.revenue)}</b> were `
      + `<span style="color:${_color(revVarM >= 0)};font-weight:600">${_signedDollars(revVarM)} (${revPctM >= 0 ? '+' : ''}${revPctM.toFixed(1)}%)</span> `
      + `vs ${mn} ${py}.`;
    if (salesM.length) {
      salesBlurb += ` Top movers: `
        + salesM.map(s => `<b>${_esc(s.key)}</b> <span style="color:${_color(s.delta >= 0)};font-weight:600">${_signedDollars(s.delta)}</span>`).join(', ')
        + '.';
    }
    salesBlurb += ` On a <b>${ytd} ${yr}</b> basis, sales of <b>${_fmt(sy.revenue)}</b> are `
      + `<span style="color:${_color(revVarY >= 0)};font-weight:600">${_signedDollars(revVarY)} (${revPctY >= 0 ? '+' : ''}${revPctY.toFixed(1)}%)</span> `
      + `vs prior year`;
    if (salesY.length) {
      salesBlurb += `, with the largest YTD swings on `
        + salesY.map(s => `<b>${_esc(s.key)}</b> <span style="color:${_color(s.delta >= 0)};font-weight:600">${_signedDollars(s.delta)}</span>`).join(' and ');
    }
    salesBlurb += '.';

    // ── Costs narrative ─────────────────────────────────────────────
    const costMover = _topMover(yCurCost, yPriorCost, 'display_label', 'amount');
    const costVarY = (sy.cost || 0) - (sy.prior_cost || 0);
    const costPctY = _pct(sy.cost, sy.prior_cost);
    const costFav  = costVarY < 0;
    let costsBlurb = `<b>${ytd} ${yr}</b> AUS WHSE costs of <b>${_fmt(sy.cost)}</b> are `
      + `<span style="color:${_color(costFav)};font-weight:600">${_signedDollars(costVarY)} (${costPctY >= 0 ? '+' : ''}${costPctY.toFixed(1)}%)</span> `
      + `vs prior year`;
    if (costMover.length) {
      costsBlurb += `, primarily on `
        + costMover.map(c => `<b>${_esc(c.key)}</b> <span style="color:${_color(c.delta < 0)};font-weight:600">${_signedDollars(c.delta)}</span>`).join(' and ');
    }
    costsBlurb += '. Cost-to-sales ratio: <b>';
    const ratio = (sy.revenue ? (sy.cost / sy.revenue) * 100 : 0).toFixed(1);
    const ratioPy = (sy.prior_revenue ? (sy.prior_cost / sy.prior_revenue) * 100 : 0).toFixed(1);
    costsBlurb += `${ratio}%</b> (${py}: <b>${ratioPy}%</b>).`;

    // ── Payroll narrative ──────────────────────────────────────────
    const payVarM = (sm.payroll || 0) - (sm.prior_payroll || 0);
    const payVarY = (sy.payroll || 0) - (sy.prior_payroll || 0);
    const payPctY = _pct(sy.payroll, sy.prior_payroll);
    const contribY = sy.contribution || 0;
    const contribPyY = sy.prior_contribution || 0;
    const contribDelta = contribY - contribPyY;
    let payBlurb = `Austin/Round Rock payroll for <b>${mn} ${yr}</b> totaled <b>${_fmt(sm.payroll)}</b> `
      + `(${_signedDollars(payVarM)} vs ${py}). YTD payroll of <b>${_fmt(sy.payroll)}</b> is `
      + `<span style="color:${_color(payVarY < 0)};font-weight:600">${_signedDollars(payVarY)} (${payPctY >= 0 ? '+' : ''}${payPctY.toFixed(1)}%)</span> vs ${py}. `
      + `Net <b>contribution YTD</b> of <b style="color:${_color(contribDelta >= 0)}">${_fmt(contribY)}</b> is `
      + `<span style="color:${_color(contribDelta >= 0)};font-weight:600">${_signedDollars(contribDelta)}</span> vs ${py}.`;

    const _card = (title, body, accent) =>
      `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:14px 16px">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px">
          <span style="display:inline-block;width:3px;height:14px;background:${accent};border-radius:2px"></span>
          <span style="font-size:12px;font-weight:700;color:#1B3A5C;text-transform:uppercase;letter-spacing:.4px">${title}</span>
        </div>
        <div style="font-size:12.5px;color:#374151;line-height:1.55">${body}</div>
      </div>`;

    return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px;margin-bottom:18px">
      ${_card('Sales',   salesBlurb, '#2E75B6')}
      ${_card('Costs',   costsBlurb, '#F59E0B')}
      ${_card('Payroll &amp; contribution', payBlurb, '#8B5CF6')}
    </div>`;
  }

  /* ── Plotly charts ──────────────────────────────────────────────── */

  function _renderWaterfall(elId, period) {
    const el = document.getElementById(elId);
    if (!el) return;
    const s = (period && period.summary) || {};
    const rev = s.revenue || 0, cost = s.cost || 0, pay = s.payroll || 0, contrib = s.contribution || 0;
    if (!rev && !cost && !pay) return;

    const fmtVal = v => {
      const a = Math.abs(v);
      if (a >= 1_000_000) return `$${(a/1_000_000).toFixed(2)}M`;
      if (a >= 1_000)     return `$${(a/1_000).toFixed(0)}K`;
      return `$${a.toFixed(0)}`;
    };

    const trace = {
      x: ['Sales', '− Costs', '− Payroll', 'Contribution'],
      y: [rev, -cost, -pay, 0],
      measure: ['relative', 'relative', 'relative', 'total'],
      type: 'waterfall',
      orientation: 'v',
      text: [fmtVal(rev), `−${fmtVal(cost)}`, `−${fmtVal(pay)}`, `<b>${fmtVal(contrib)}</b>`],
      textposition: 'outside',
      textfont: { family: 'DM Sans, system-ui, sans-serif', size: 11, color: '#1F2937' },
      hovertemplate: '<b>%{x}</b><br>%{text}<extra></extra>',
      connector: { line: { color: '#9CA3AF', dash: 'dot', width: 1 } },
      increasing: { marker: { color: '#10B981' } },
      decreasing: { marker: { color: '#EF4444' } },
      totals:     { marker: { color: '#1B3A5C' } },
    };
    const layout = {
      font: { family: 'DM Sans, system-ui, sans-serif', color: '#1F2937' },
      paper_bgcolor: 'transparent',
      plot_bgcolor:  'transparent',
      margin: { t: 18, r: 10, b: 36, l: 60 },
      xaxis: { gridcolor: 'transparent', linecolor: '#E5E7EB', tickfont: { size: 11 } },
      yaxis: {
        gridcolor: '#F3F4F6', linecolor: '#E5E7EB',
        tickfont: { size: 9 }, tickformat: '$,.0f',
        zeroline: true, zerolinecolor: '#1B3A5C', zerolinewidth: 1,
      },
      showlegend: false,
    };
    Plotly.react(elId, [trace], layout, {
      displaylogo: false,
      modeBarButtonsToRemove: ['select2d', 'lasso2d', 'autoScale2d'],
      responsive: true,
    });
  }

  function _renderSubLobChart(md, yd) {
    const el = document.getElementById('rrwhSubLobChart');
    if (!el) return;
    const cur   = (yd.revenue || {}).revenue_by_sub_lob || [];
    const prior = (yd.prior   || {}).revenue_by_sub_lob || [];
    const m = new Map();
    cur.forEach(r => m.set(r.sub_lob, { sub_lob: r.sub_lob, cur: r.amount || 0, prior: 0 }));
    prior.forEach(r => {
      const e = m.get(r.sub_lob) || { sub_lob: r.sub_lob, cur: 0, prior: 0 };
      e.prior = r.amount || 0;
      m.set(r.sub_lob, e);
    });
    const items = [...m.values()].sort((a, b) => b.cur - a.cur);
    if (items.length === 0) return;
    const labels = items.map(i => i.sub_lob);
    const cur_y  = items.map(i => i.cur);
    const py_y   = items.map(i => i.prior);
    const yr  = (yd.revenue || {})._yr || (md && md.revenue && md.revenue._yr) || '';
    const traces = [
      {
        x: labels, y: cur_y,
        type: 'bar', name: `${_data.year}`,
        marker: { color: '#2E75B6', line: { width: 0 } },
        text: cur_y.map(v => `$${(v/1000).toFixed(0)}K`),
        textposition: 'outside',
        textfont: { size: 10, color: '#1F2937' },
        hovertemplate: '<b>%{x}</b><br>' + _data.year + ': %{y:$,.0f}<extra></extra>',
      },
      {
        x: labels, y: py_y,
        type: 'bar', name: `${_data.prior_year}`,
        marker: { color: '#9CA3AF', line: { width: 0 } },
        text: py_y.map(v => `$${(v/1000).toFixed(0)}K`),
        textposition: 'outside',
        textfont: { size: 10, color: '#6B7280' },
        hovertemplate: '<b>%{x}</b><br>' + _data.prior_year + ': %{y:$,.0f}<extra></extra>',
      },
    ];
    const yMax = Math.max(...cur_y, ...py_y, 1) * 1.15;
    const layout = {
      barmode: 'group',
      font: { family: 'DM Sans, system-ui, sans-serif', color: '#1F2937' },
      paper_bgcolor: 'transparent', plot_bgcolor: 'transparent',
      margin: { t: 8, r: 10, b: 80, l: 60 },
      legend: { orientation: 'h', x: 0, y: 1.10, font: { size: 11 }, bgcolor: 'transparent' },
      xaxis: { gridcolor: 'transparent', linecolor: '#E5E7EB', tickfont: { size: 10 }, tickangle: -15 },
      yaxis: {
        gridcolor: '#F3F4F6', linecolor: '#E5E7EB',
        tickfont: { size: 10 }, tickformat: '$,.0f', range: [0, yMax],
      },
    };
    Plotly.react('rrwhSubLobChart', traces, layout, {
      displaylogo: false,
      modeBarButtonsToRemove: ['select2d', 'lasso2d', 'autoScale2d'],
      responsive: true,
    });
  }

  function _renderCostDonut(yd) {
    const el = document.getElementById('rrwhCostDonut');
    if (!el) return;
    const rows = (yd.costs || {}).cost_by_account || [];
    if (rows.length === 0) return;
    const byCat = {};
    rows.forEach(r => { byCat[r.pl_category] = (byCat[r.pl_category] || 0) + (r.amount || 0); });
    const labels = Object.keys(byCat);
    if (labels.length === 0) return;
    const values = labels.map(k => byCat[k]);
    const total  = values.reduce((s, v) => s + v, 0);
    const colorMap = {
      'COGS - Transportation': '#EF4444',
      'COGS - Warehouse':       '#F59E0B',
      'OPEX':                   '#8B5CF6',
    };
    const colors = labels.map(l => colorMap[l] || '#6B7280');
    const trace = {
      type: 'pie', hole: 0.55,
      labels: labels, values: values,
      marker: { colors, line: { color: '#fff', width: 2 } },
      textposition: 'outside',
      textinfo: 'label+percent',
      textfont: { size: 11, color: '#1F2937' },
      hovertemplate: '<b>%{label}</b><br>%{value:$,.0f}<br>%{percent}<extra></extra>',
    };
    const layout = {
      font: { family: 'DM Sans, system-ui, sans-serif', color: '#1F2937' },
      paper_bgcolor: 'transparent',
      margin: { t: 8, r: 8, b: 8, l: 8 },
      showlegend: false,
      annotations: [{
        text: `<b>${total >= 1_000_000 ? '$' + (total/1_000_000).toFixed(2) + 'M' : '$' + (total/1000).toFixed(0) + 'K'}</b><br><span style="font-size:10px;color:#6B7280">Total</span>`,
        showarrow: false, font: { size: 14, color: '#1B3A5C' }, x: 0.5, y: 0.5,
      }],
    };
    Plotly.react('rrwhCostDonut', [trace], layout, {
      displaylogo: false,
      modeBarButtonsToRemove: ['select2d', 'lasso2d', 'autoScale2d'],
      responsive: true,
    });
  }

  /* ── PDF export (html2canvas + backend) ─────────────────────────── */

  async function exportPdf() {
    // Backend renders the PDF natively (typeset + matplotlib charts) —
    // no HTML capture, no slicing across page breaks. Just pass period.
    window.App.showSpinner();
    try {
      const month = _data.month || null;
      const year  = _data.year  || null;
      const res = await API.exportRoundRockWhPnlPdf(null, month, year);
      if (res && res.success) {
        window.App.showToast(`PDF exported (${res.pages || 1} page${(res.pages || 1) !== 1 ? 's' : ''})`);
      } else if (res && res.error === 'Cancelled') {
        // user cancelled
      } else {
        alert('Export failed: ' + (res ? res.error : 'Unknown error'));
      }
    } catch (e) {
      alert('Export error: ' + (e.message || e));
    } finally {
      window.App.hideSpinner();
    }
  }

  function _scorecardCard(periodLabel, period, py) {
    const s = period.summary || {};
    const rev = s.revenue || 0;
    const cost = s.cost || 0;
    const pay  = s.payroll || 0;
    const contrib = s.contribution || 0;
    const pyContrib = s.prior_contribution || 0;
    const delta = contrib - pyContrib;
    const dColor = delta >= 0 ? '#059669' : '#DC2626';
    const dStr = delta ? `${delta >= 0 ? '+' : '−'}${_fmt(Math.abs(delta))}` : '—';
    const margin = rev ? (contrib / rev) * 100 : 0;

    const _row = (label, val, color, sub) =>
      `<tr>
        <td style="padding:6px 12px;color:#374151;font-size:13px">${label}</td>
        <td style="padding:6px 12px;text-align:right;color:${color};font-weight:600;font-size:13px">${_fmt(val)}</td>
        <td style="padding:6px 12px;text-align:right;color:#6B7280;font-size:11px">${sub || ''}</td>
      </tr>`;

    return `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:18px">
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:12px">
        <div style="font-size:14px;font-weight:700;color:#1B3A5C">${_esc(periodLabel)} — Contribution</div>
        <div style="font-size:11px;color:${dColor};font-weight:600">${dStr} vs ${py}</div>
      </div>
      <div style="display:flex;align-items:baseline;gap:10px;margin-bottom:14px">
        <div style="font-size:30px;font-weight:800;color:${contrib >= 0 ? '#059669' : '#DC2626'}">${_fmt(contrib)}</div>
        <div style="font-size:12px;color:#6B7280">Margin: <b style="color:#1B3A5C">${margin.toFixed(1)}%</b> of sales</div>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:13px">
        <tbody>
          ${_row('Sales (Austin sub-LOBs)',   rev,  '#1B3A5C',
                 _signedPct(rev, s.prior_revenue) ? `${_signedPct(rev, s.prior_revenue)} vs ${py}` : '')}
          ${_row('− Costs (AUS WHSE class)',  cost, '#DC2626',
                 _signedPct(cost, s.prior_cost) ? `${_signedPct(cost, s.prior_cost)} vs ${py}` : '')}
          ${_row('− Payroll (Austin/Round Rock)', pay, '#DC2626',
                 _signedPct(pay, s.prior_payroll) ? `${_signedPct(pay, s.prior_payroll)} vs ${py}` : '')}
          <tr style="border-top:1px solid #E5E7EB">
            <td style="padding:8px 12px;color:#1B3A5C;font-weight:700;font-size:13px">= Contribution</td>
            <td style="padding:8px 12px;text-align:right;color:${contrib >= 0 ? '#059669' : '#DC2626'};font-weight:700;font-size:14px">${_fmt(contrib)}</td>
            <td style="padding:8px 12px;text-align:right;color:#6B7280;font-size:11px">vs ${py}: ${_fmt(pyContrib)}</td>
          </tr>
        </tbody>
      </table>
    </div>`;
  }

  function _renderSubTable(title, keyField, valField,
                            monthRows, ytdRows,
                            monthPriorRows, ytdPriorRows,
                            mn, yr, py, ytd, headerLabel, isExpense) {
    const total = arr => arr.reduce((s, r) => s + (r[valField] || 0), 0);
    if (monthRows.length === 0 && ytdRows.length === 0
        && monthPriorRows.length === 0 && ytdPriorRows.length === 0) return '';

    const keys = new Set([
      ...monthRows.map(r => r[keyField]),
      ...ytdRows.map(r => r[keyField]),
      ...monthPriorRows.map(r => r[keyField]),
      ...ytdPriorRows.map(r => r[keyField]),
    ]);
    const mIdx  = Object.fromEntries(monthRows.map(r => [r[keyField], r[valField]]));
    const yIdx  = Object.fromEntries(ytdRows.map(r => [r[keyField], r[valField]]));
    const mpIdx = Object.fromEntries(monthPriorRows.map(r => [r[keyField], r[valField]]));
    const ypIdx = Object.fromEntries(ytdPriorRows.map(r => [r[keyField], r[valField]]));
    const allKeys = [...keys].sort((a, b) => (yIdx[b] || ypIdx[b] || 0) - (yIdx[a] || ypIdx[a] || 0));
    const mTot  = total(monthRows);
    const yTot  = total(ytdRows);
    const mpTot = total(monthPriorRows);
    const ypTot = total(ytdPriorRows);

    const _varCell = (cur, prior, padCls) => {
      const v = (cur || 0) - (prior || 0);
      if (!v) return `<td style="padding:${padCls};text-align:right;color:#9CA3AF">—</td>`;
      const favorable = isExpense ? (v < 0) : (v > 0);
      const color = favorable ? '#059669' : '#DC2626';
      const sign = v > 0 ? '+' : '−';
      return `<td style="padding:${padCls};text-align:right;color:${color};font-weight:600">${sign}$${Math.abs(v).toLocaleString('en-US',{maximumFractionDigits:0})}</td>`;
    };
    const PAD = '5px 8px';

    let html = '';
    html += `<div style="display:flex;align-items:center;gap:8px;margin-top:4px;margin-bottom:8px">
      <h2 style="margin:0;font-size:15px;font-weight:700;color:#1B3A5C">${title}</h2>
      <span style="font-size:11px;color:#6B7280">vs same period ${py}</span>
    </div>`;
    html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:6px;margin-bottom:14px;overflow:hidden">
      <table style="width:100%;border-collapse:collapse;font-size:11px;table-layout:fixed">
        <colgroup>
          <col style="width:28%">
          <col style="width:11%"><col style="width:11%"><col style="width:13%">
          <col style="width:12%"><col style="width:12%"><col style="width:13%">
        </colgroup>
        <thead>
          <tr style="background:#1B3A5C;color:#fff">
            <th rowspan="2" style="padding:6px 8px;text-align:left;font-weight:600;border-right:1px solid #2d5a8c">${headerLabel}</th>
            <th colspan="3" style="padding:4px 6px;text-align:center;font-weight:700;border-bottom:1px solid #2d5a8c;border-right:1px solid #2d5a8c">${mn} (Month)</th>
            <th colspan="3" style="padding:4px 6px;text-align:center;font-weight:700;border-bottom:1px solid #2d5a8c">${ytd} (YTD)</th>
          </tr>
          <tr style="background:#24476e;color:#d1dce8">
            <th style="padding:4px 6px;text-align:right;font-weight:600;font-size:10px">${yr}</th>
            <th style="padding:4px 6px;text-align:right;font-weight:600;font-size:10px">${py}</th>
            <th style="padding:4px 6px;text-align:right;font-weight:600;font-size:10px;border-right:1px solid #2d5a8c">Var $</th>
            <th style="padding:4px 6px;text-align:right;font-weight:600;font-size:10px">${yr}</th>
            <th style="padding:4px 6px;text-align:right;font-weight:600;font-size:10px">${py}</th>
            <th style="padding:4px 6px;text-align:right;font-weight:600;font-size:10px">Var $</th>
          </tr>
        </thead>
        <tbody>`;
    for (const k of allKeys) {
      html += `<tr style="border-bottom:1px solid #F3F4F6">
        <td style="padding:${PAD};color:#1F2937;border-right:1px solid #F3F4F6;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${_esc(k)}</td>
        <td style="padding:${PAD};text-align:right;color:#374151">${_fmt(mIdx[k])}</td>
        <td style="padding:${PAD};text-align:right;color:#6B7280">${_fmt(mpIdx[k])}</td>
        ${_varCell(mIdx[k], mpIdx[k], PAD + ';border-right:1px solid #F3F4F6')}
        <td style="padding:${PAD};text-align:right;color:#374151">${_fmt(yIdx[k])}</td>
        <td style="padding:${PAD};text-align:right;color:#6B7280">${_fmt(ypIdx[k])}</td>
        ${_varCell(yIdx[k], ypIdx[k], PAD)}
      </tr>`;
    }
    // Total row
    const _totVar = (v, navy) => {
      if (!v) return navy ? '<td style="padding:7px 8px;text-align:right;color:#d1dce8">—</td>' : '<td style="padding:7px 8px;text-align:right;color:#9CA3AF">—</td>';
      const favorable = isExpense ? (v < 0) : (v > 0);
      const color = navy ? (favorable ? '#86EFAC' : '#FCA5A5') : (favorable ? '#059669' : '#DC2626');
      const sign = v > 0 ? '+' : '−';
      return `<td style="padding:7px 8px;text-align:right;color:${color};font-weight:600">${sign}$${Math.abs(v).toLocaleString('en-US',{maximumFractionDigits:0})}</td>`;
    };
    html += `<tr style="background:#1B3A5C;color:#fff;font-weight:700">
      <td style="padding:7px 8px;border-right:1px solid #2d5a8c">Total</td>
      <td style="padding:7px 8px;text-align:right">${_fmt(mTot)}</td>
      <td style="padding:7px 8px;text-align:right;color:#d1dce8">${_fmt(mpTot)}</td>
      ${_totVar(mTot - mpTot, true).replace('padding:7px 8px', 'padding:7px 8px;border-right:1px solid #2d5a8c')}
      <td style="padding:7px 8px;text-align:right">${_fmt(yTot)}</td>
      <td style="padding:7px 8px;text-align:right;color:#d1dce8">${_fmt(ypTot)}</td>
      ${_totVar(yTot - ypTot, true)}
    </tr>`;
    html += `</tbody></table></div>`;
    return html;
  }

  function _renderCostTable(title, monthRows, ytdRows, monthPriorRows, ytdPriorRows,
                            mn, yr, py, ytd) {
    const allEmpty = monthRows.length === 0 && ytdRows.length === 0
                  && monthPriorRows.length === 0 && ytdPriorRows.length === 0;
    if (allEmpty) {
      return `<div style="margin-bottom:18px">
        <h2 style="margin:0 0 8px;font-size:17px;font-weight:700;color:#1B3A5C">${title}</h2>
        <div class="empty-state"><div class="empty-state-icon">📂</div>
          <div class="empty-state-desc">No costs booked to AUS WHSE for this period.</div></div>
      </div>`;
    }
    // Merge by (pl_category, display_label) with all 4 buckets
    const key = r => `${r.pl_category}|${r.display_label}`;
    const groups = {};
    const _accumulate = (rows, fld) => {
      for (const r of rows) {
        const k = key(r);
        groups[k] = groups[k] || { pl_category: r.pl_category, display_label: r.display_label, m: 0, y: 0, mp: 0, yp: 0 };
        groups[k][fld] += r.amount || 0;
      }
    };
    _accumulate(monthRows,      'm');
    _accumulate(ytdRows,        'y');
    _accumulate(monthPriorRows, 'mp');
    _accumulate(ytdPriorRows,   'yp');

    // Group by pl_category
    const byCat = {};
    Object.values(groups).forEach(r => {
      byCat[r.pl_category] = byCat[r.pl_category] || [];
      byCat[r.pl_category].push(r);
    });
    Object.values(byCat).forEach(arr => arr.sort((a, b) => b.y - a.y));
    const catOrder = ['COGS - Transportation', 'COGS - Warehouse', 'OPEX'];
    const cats = catOrder.filter(c => byCat[c]).concat(Object.keys(byCat).filter(c => !catOrder.includes(c)));

    const tot = (rows, k) => rows.reduce((s, r) => s + (r[k] || 0), 0);
    const allRows = Object.values(groups);
    const mTot  = tot(allRows, 'm');
    const yTot  = tot(allRows, 'y');
    const mpTot = tot(allRows, 'mp');
    const ypTot = tot(allRows, 'yp');

    // Cost variance: cost UP (positive) is unfavorable (red); DOWN is favorable (green)
    const _varCell = (cur, prior, navy) => {
      const v = (cur || 0) - (prior || 0);
      if (!v) return `<td style="padding:7px 12px;text-align:right;color:${navy ? '#d1dce8' : '#9CA3AF'}">—</td>`;
      const favorable = v < 0;
      const color = navy ? (favorable ? '#86EFAC' : '#FCA5A5') : (favorable ? '#059669' : '#DC2626');
      const sign = v > 0 ? '+' : '−';
      return `<td style="padding:7px 12px;text-align:right;color:${color};font-weight:600">${sign}$${Math.abs(v).toLocaleString('en-US',{maximumFractionDigits:0})}</td>`;
    };

    const PAD = '5px 8px';
    // Override the existing _varCell with one that takes a pad string
    const _varCell2 = (cur, prior, pad, navy) => {
      const v = (cur || 0) - (prior || 0);
      if (!v) return `<td style="padding:${pad};text-align:right;color:${navy ? '#d1dce8' : '#9CA3AF'}">—</td>`;
      const favorable = v < 0; // expenses
      const color = navy ? (favorable ? '#86EFAC' : '#FCA5A5') : (favorable ? '#059669' : '#DC2626');
      const sign = v > 0 ? '+' : '−';
      return `<td style="padding:${pad};text-align:right;color:${color};font-weight:600">${sign}$${Math.abs(v).toLocaleString('en-US',{maximumFractionDigits:0})}</td>`;
    };

    let html = '';
    html += `<div style="display:flex;align-items:center;gap:8px;margin-top:4px;margin-bottom:8px">
      <h2 style="margin:0;font-size:15px;font-weight:700;color:#1B3A5C">${title}</h2>
      <span style="font-size:11px;color:#6B7280">vs same period ${py}</span>
    </div>`;
    html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:6px;margin-bottom:14px;overflow:hidden">
      <table style="width:100%;border-collapse:collapse;font-size:11px;table-layout:fixed">
        <colgroup>
          <col style="width:28%">
          <col style="width:11%"><col style="width:11%"><col style="width:13%">
          <col style="width:12%"><col style="width:12%"><col style="width:13%">
        </colgroup>
        <thead>
          <tr style="background:#1B3A5C;color:#fff">
            <th rowspan="2" style="padding:6px 8px;text-align:left;font-weight:600;border-right:1px solid #2d5a8c">Category / Account</th>
            <th colspan="3" style="padding:4px 6px;text-align:center;font-weight:700;border-bottom:1px solid #2d5a8c;border-right:1px solid #2d5a8c">${mn} (Month)</th>
            <th colspan="3" style="padding:4px 6px;text-align:center;font-weight:700;border-bottom:1px solid #2d5a8c">${ytd} (YTD)</th>
          </tr>
          <tr style="background:#24476e;color:#d1dce8">
            <th style="padding:4px 6px;text-align:right;font-weight:600;font-size:10px">${yr}</th>
            <th style="padding:4px 6px;text-align:right;font-weight:600;font-size:10px">${py}</th>
            <th style="padding:4px 6px;text-align:right;font-weight:600;font-size:10px;border-right:1px solid #2d5a8c">Var $</th>
            <th style="padding:4px 6px;text-align:right;font-weight:600;font-size:10px">${yr}</th>
            <th style="padding:4px 6px;text-align:right;font-weight:600;font-size:10px">${py}</th>
            <th style="padding:4px 6px;text-align:right;font-weight:600;font-size:10px">Var $</th>
          </tr>
        </thead>
        <tbody>`;
    for (const cat of cats) {
      const items = byCat[cat];
      html += `<tr style="background:#EFF4FA"><td colspan="7" style="padding:5px 8px;font-weight:700;color:#1B3A5C;font-size:10.5px;text-transform:uppercase;letter-spacing:.3px">${_esc(cat)}</td></tr>`;
      let cm = 0, cy = 0, cmp = 0, cyp = 0;
      for (const r of items) {
        cm += r.m; cy += r.y; cmp += r.mp; cyp += r.yp;
        html += `<tr style="border-bottom:1px solid #F3F4F6">
          <td style="padding:5px 8px 5px 18px;color:#374151;border-right:1px solid #F3F4F6;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${_esc(r.display_label)}</td>
          <td style="padding:${PAD};text-align:right;color:#374151">${_fmt(r.m)}</td>
          <td style="padding:${PAD};text-align:right;color:#6B7280">${_fmt(r.mp)}</td>
          ${_varCell2(r.m, r.mp, PAD + ';border-right:1px solid #F3F4F6')}
          <td style="padding:${PAD};text-align:right;color:#374151">${_fmt(r.y)}</td>
          <td style="padding:${PAD};text-align:right;color:#6B7280">${_fmt(r.yp)}</td>
          ${_varCell2(r.y, r.yp, PAD)}
        </tr>`;
      }
      // Subtotal row
      html += `<tr style="background:#F0F4F8;font-weight:700">
        <td style="padding:6px 8px 6px 12px;color:#1B3A5C;border-right:1px solid #E5E7EB">Subtotal — ${_esc(cat)}</td>
        <td style="padding:6px 8px;text-align:right;color:#1B3A5C">${_fmt(cm)}</td>
        <td style="padding:6px 8px;text-align:right;color:#6B7280">${_fmt(cmp)}</td>
        ${_varCell2(cm, cmp, '6px 8px;border-right:1px solid #E5E7EB')}
        <td style="padding:6px 8px;text-align:right;color:#1B3A5C">${_fmt(cy)}</td>
        <td style="padding:6px 8px;text-align:right;color:#6B7280">${_fmt(cyp)}</td>
        ${_varCell2(cy, cyp, '6px 8px')}
      </tr>`;
    }
    // Grand total
    html += `<tr style="background:#1B3A5C;color:#fff;font-weight:700">
      <td style="padding:7px 8px;border-right:1px solid #2d5a8c">Total Costs &amp; Expenses</td>
      <td style="padding:7px 8px;text-align:right">${_fmt(mTot)}</td>
      <td style="padding:7px 8px;text-align:right;color:#d1dce8">${_fmt(mpTot)}</td>
      ${_varCell2(mTot, mpTot, '7px 8px;border-right:1px solid #2d5a8c', true)}
      <td style="padding:7px 8px;text-align:right">${_fmt(yTot)}</td>
      <td style="padding:7px 8px;text-align:right;color:#d1dce8">${_fmt(ypTot)}</td>
      ${_varCell2(yTot, ypTot, '7px 8px', true)}
    </tr>`;
    html += `</tbody></table></div>`;
    return html;
  }

  function _renderPayrollTable(payM, payY, priorM, priorY, sumM, sumY, mn, yr, py, ytd) {
    const monthEmps     = payM.by_employee || [];
    const ytdEmps       = payY.by_employee || [];
    const monthEmpsPrev = (priorM && priorM.payroll_by_employee) || [];
    const ytdEmpsPrev   = (priorY && priorY.payroll_by_employee) || [];
    const all = new Map();
    const _put = (e, fld) => {
      const ex = all.get(e.name) || { name: e.name, m: 0, y: 0, mp: 0, yp: 0 };
      ex[fld] = e.total_cost || 0;
      all.set(e.name, ex);
    };
    monthEmps.forEach(e => _put(e, 'm'));
    ytdEmps.forEach(e => _put(e, 'y'));
    monthEmpsPrev.forEach(e => _put(e, 'mp'));
    ytdEmpsPrev.forEach(e => _put(e, 'yp'));
    const rows = [...all.values()].sort((a, b) => (b.y || b.yp) - (a.y || a.yp));

    const mTot  = sumM.payroll || 0;
    const yTot  = sumY.payroll || 0;
    const mpTot = sumM.prior_payroll || 0;
    const ypTot = sumY.prior_payroll || 0;

    const PAD = '5px 8px';
    const _varCell = (cur, prior, pad, navy) => {
      const v = (cur || 0) - (prior || 0);
      if (!v) return `<td style="padding:${pad};text-align:right;color:${navy ? '#d1dce8' : '#9CA3AF'}">—</td>`;
      const favorable = v < 0;
      const color = navy ? (favorable ? '#86EFAC' : '#FCA5A5') : (favorable ? '#059669' : '#DC2626');
      const sign = v > 0 ? '+' : '−';
      return `<td style="padding:${pad};text-align:right;color:${color};font-weight:600">${sign}$${Math.abs(v).toLocaleString('en-US',{maximumFractionDigits:0})}</td>`;
    };

    let html = '';
    html += `<div style="display:flex;align-items:center;gap:8px;margin-top:4px;margin-bottom:8px">
      <h2 style="margin:0;font-size:15px;font-weight:700;color:#1B3A5C">Payroll — Austin TX / Round Rock TX</h2>
      <span style="font-size:11px;color:#6B7280">vs same period ${py} — total payroll cost (gross + employer taxes)</span>
    </div>`;
    if (rows.length === 0) {
      html += `<div class="empty-state"><div class="empty-state-icon">📂</div>
        <div class="empty-state-desc">No payroll records found for Austin TX / Round Rock TX employees in this period. Load the latest Payroll CSV to populate.</div></div>`;
      return html;
    }
    html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:6px;margin-bottom:14px;overflow:hidden">
      <table style="width:100%;border-collapse:collapse;font-size:11px;table-layout:fixed">
        <colgroup>
          <col style="width:28%">
          <col style="width:11%"><col style="width:11%"><col style="width:13%">
          <col style="width:12%"><col style="width:12%"><col style="width:13%">
        </colgroup>
        <thead>
          <tr style="background:#1B3A5C;color:#fff">
            <th rowspan="2" style="padding:6px 8px;text-align:left;font-weight:600;border-right:1px solid #2d5a8c">Employee</th>
            <th colspan="3" style="padding:4px 6px;text-align:center;font-weight:700;border-bottom:1px solid #2d5a8c;border-right:1px solid #2d5a8c">${mn} (Month)</th>
            <th colspan="3" style="padding:4px 6px;text-align:center;font-weight:700;border-bottom:1px solid #2d5a8c">${ytd} (YTD)</th>
          </tr>
          <tr style="background:#24476e;color:#d1dce8">
            <th style="padding:4px 6px;text-align:right;font-weight:600;font-size:10px">${yr}</th>
            <th style="padding:4px 6px;text-align:right;font-weight:600;font-size:10px">${py}</th>
            <th style="padding:4px 6px;text-align:right;font-weight:600;font-size:10px;border-right:1px solid #2d5a8c">Var $</th>
            <th style="padding:4px 6px;text-align:right;font-weight:600;font-size:10px">${yr}</th>
            <th style="padding:4px 6px;text-align:right;font-weight:600;font-size:10px">${py}</th>
            <th style="padding:4px 6px;text-align:right;font-weight:600;font-size:10px">Var $</th>
          </tr>
        </thead>
        <tbody>`;
    rows.forEach((r, i) => {
      const bg = i % 2 ? '#FAFBFC' : '#fff';
      html += `<tr style="border-bottom:1px solid #F3F4F6;background:${bg}">
        <td style="padding:${PAD};color:#1F2937;border-right:1px solid #F3F4F6;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${_esc(r.name)}</td>
        <td style="padding:${PAD};text-align:right;color:#374151">${_fmt(r.m)}</td>
        <td style="padding:${PAD};text-align:right;color:#6B7280">${_fmt(r.mp)}</td>
        ${_varCell(r.m, r.mp, PAD + ';border-right:1px solid #F3F4F6')}
        <td style="padding:${PAD};text-align:right;color:#374151">${_fmt(r.y)}</td>
        <td style="padding:${PAD};text-align:right;color:#6B7280">${_fmt(r.yp)}</td>
        ${_varCell(r.y, r.yp, PAD)}
      </tr>`;
    });
    html += `<tr style="background:#1B3A5C;color:#fff;font-weight:700">
      <td style="padding:7px 8px;border-right:1px solid #2d5a8c">Total Payroll</td>
      <td style="padding:7px 8px;text-align:right">${_fmt(mTot)}</td>
      <td style="padding:7px 8px;text-align:right;color:#d1dce8">${_fmt(mpTot)}</td>
      ${_varCell(mTot, mpTot, '7px 8px;border-right:1px solid #2d5a8c', true)}
      <td style="padding:7px 8px;text-align:right">${_fmt(yTot)}</td>
      <td style="padding:7px 8px;text-align:right;color:#d1dce8">${_fmt(ypTot)}</td>
      ${_varCell(yTot, ypTot, '7px 8px', true)}
    </tr>`;
    html += `</tbody></table></div>`;
    return html;
  }

  return { load, exportPdf };
})();

window.RoundRockWhPnlPage = RoundRockWhPnlPage;
