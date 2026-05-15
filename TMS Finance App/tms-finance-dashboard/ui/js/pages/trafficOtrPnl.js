/**
 * trafficOtrPnl.js — Traffic OTR P&L standalone report.
 *
 * Sales:  revenue rows whose LOB rules tag main_lob = "Traffic".
 * Costs:  COGS + OPEX rows whose LOB rules tag main_lob = "Traffic".
 *
 * Mirrors the visual structure of Round Rock WH P&L (cards + sub-LOB
 * revenue table + costs-by-account table), minus payroll / PDF export.
 */
const TrafficOtrPnlPage = (() => {
  let _data = {};

  function _fmt(v) {
    if (!v) return '—';
    const a = Math.abs(v);
    const sign = v < 0 ? '-' : '';
    return sign + '$' + a.toLocaleString('en-US', { maximumFractionDigits: 0 });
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
    const container = document.getElementById('trafficOtrPnlContent');
    if (!container) return;
    container.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading Traffic OTR P&L…</div>';
    window.App.showSpinner();
    try {
      const res = await API.getTrafficOtrPnl(null, null);
      _data = (res && !res.error) ? res : {};
    } catch (e) {
      _data = {};
    } finally {
      window.App.hideSpinner();
    }
    _render();
  }

  function _render() {
    const c = document.getElementById('trafficOtrPnlContent');
    if (!c) return;
    if (!_data || !_data.month_data) {
      c.innerHTML = '<div class="empty-state"><div class="empty-state-icon">📂</div>'
        + '<div class="empty-state-title">No data available</div>'
        + '<div class="empty-state-desc">Load QuickBooks transactions and a Traffic LOB rule set first.</div></div>';
      return;
    }
    if (_data.no_rules) {
      c.innerHTML = '<div class="empty-state"><div class="empty-state-icon">⚙️</div>'
        + '<div class="empty-state-title">No Traffic LOB rules configured</div>'
        + '<div class="empty-state-desc">Open <b>LOB Financials → Rules</b> and tag at least one sub-LOB under <b>Main LOB = Traffic</b>. This report only includes revenue, COGS and OPEX rows that match a Traffic-tagged rule.</div></div>';
      return;
    }

    const mn  = _data.month_name || '';
    const yr  = _data.year || '';
    const py  = _data.prior_year || (yr - 1);
    const ytd = _data.ytd_label  || `Jan-${mn}`;
    const md  = _data.month_data || {};
    const yd  = _data.ytd_data   || {};

    let html = '';
    html += `<div id="trafficOtrReportSheet" style="max-width:1080px;margin:0 auto;font-family:'DM Sans',system-ui,sans-serif;color:#1B3A5C">`;

    // Header strip
    html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:14px 18px;margin-bottom:16px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px">
      <div>
        <div style="font-size:11px;color:#6B7280;text-transform:uppercase;letter-spacing:.5px;font-weight:600">Period</div>
        <div style="font-size:16px;color:#1B3A5C;font-weight:700;margin-top:2px">${mn} ${yr} &nbsp;·&nbsp; ${ytd} ${yr}</div>
      </div>
      <div>
        <div style="font-size:11px;color:#6B7280;text-transform:uppercase;letter-spacing:.5px;font-weight:600">Sales source</div>
        <div style="font-size:13px;color:#374151;margin-top:2px">Sub-LOBs under <code style="background:#F3F4F6;padding:1px 5px;border-radius:3px">Main LOB = Traffic</code></div>
      </div>
      <div>
        <div style="font-size:11px;color:#6B7280;text-transform:uppercase;letter-spacing:.5px;font-weight:600">Cost source</div>
        <div style="font-size:13px;color:#374151;margin-top:2px">COGS &amp; OPEX rows that match a Traffic rule</div>
      </div>
      <div>
        <div style="font-size:11px;color:#6B7280;text-transform:uppercase;letter-spacing:.5px;font-weight:600">Traffic rules</div>
        <div style="font-size:16px;color:#1B3A5C;font-weight:700;margin-top:2px">${_data.rules_count || 0}</div>
      </div>
    </div>`;

    // Two contribution scorecards
    html += `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(360px,1fr));gap:18px;margin-bottom:18px">`;
    html += _scorecardCard(`${mn} ${yr}`,  md, py);
    html += _scorecardCard(`${ytd} ${yr}`, yd, py);
    html += `</div>`;

    // Sales by Sub-LOB
    html += _renderSubTable(
      'Sales by Traffic Sub-LOB',
      'sub_lob', 'amount',
      (md.revenue || {}).revenue_by_sub_lob || [],
      (yd.revenue || {}).revenue_by_sub_lob || [],
      (md.prior   || {}).revenue_by_sub_lob || [],
      (yd.prior   || {}).revenue_by_sub_lob || [],
      mn, yr, py, ytd, 'Sub-LOB', false);

    // Costs & Expenses
    html += _renderCostTable(
      'Costs &amp; Expenses (Traffic-matched rows)',
      (md.costs || {}).cost_by_account || [],
      (yd.costs || {}).cost_by_account || [],
      (md.prior || {}).cost_by_account  || [],
      (yd.prior || {}).cost_by_account  || [],
      mn, yr, py, ytd);

    // Charts
    html += `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(420px,1fr));gap:18px;margin-bottom:18px;margin-top:20px">
      <div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:14px">
        <div style="font-size:13px;font-weight:700;color:#1B3A5C;margin-bottom:8px">${ytd} ${yr} — Contribution Bridge</div>
        <div id="trafficOtrWaterfall" style="width:100%;height:300px"></div>
      </div>
      <div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:14px">
        <div style="font-size:13px;font-weight:700;color:#1B3A5C;margin-bottom:8px">YTD Cost Composition (${yr})</div>
        <div id="trafficOtrCostDonut" style="width:100%;height:300px"></div>
      </div>
    </div>`;

    html += `</div>`;

    c.innerHTML = html;

    setTimeout(() => {
      _renderWaterfall('trafficOtrWaterfall', yd);
      _renderCostDonut(yd);
      setTimeout(() => {
        ['trafficOtrWaterfall', 'trafficOtrCostDonut']
          .forEach(id => { const el = document.getElementById(id); if (el && window.Plotly) Plotly.Plots.resize(el); });
      }, 100);
    }, 50);
  }

  function _scorecardCard(periodLabel, period, py) {
    const s = (period && period.summary) || {};
    const rev = s.revenue || 0;
    const cost = s.cost || 0;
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
          ${_row('Sales (Traffic sub-LOBs)',     rev,  '#1B3A5C',
                 _signedPct(rev, s.prior_revenue) ? `${_signedPct(rev, s.prior_revenue)} vs ${py}` : '')}
          ${_row('− Costs (Traffic-matched)',    cost, '#DC2626',
                 _signedPct(cost, s.prior_cost) ? `${_signedPct(cost, s.prior_cost)} vs ${py}` : '')}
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
    if (monthRows.length === 0 && ytdRows.length === 0
        && monthPriorRows.length === 0 && ytdPriorRows.length === 0) return '';

    const total = arr => arr.reduce((s, r) => s + (r[valField] || 0), 0);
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

    const PAD = '5px 8px';
    const _varCell = (cur, prior, padCls) => {
      const v = (cur || 0) - (prior || 0);
      if (!v) return `<td style="padding:${padCls};text-align:right;color:#9CA3AF">—</td>`;
      const favorable = isExpense ? (v < 0) : (v > 0);
      const color = favorable ? '#059669' : '#DC2626';
      const sign = v > 0 ? '+' : '−';
      return `<td style="padding:${padCls};text-align:right;color:${color};font-weight:600">${sign}$${Math.abs(v).toLocaleString('en-US',{maximumFractionDigits:0})}</td>`;
    };
    const _totVar = (v, navy) => {
      if (!v) return navy ? '<td style="padding:7px 8px;text-align:right;color:#d1dce8">—</td>' : '<td style="padding:7px 8px;text-align:right;color:#9CA3AF">—</td>';
      const favorable = isExpense ? (v < 0) : (v > 0);
      const color = navy ? (favorable ? '#86EFAC' : '#FCA5A5') : (favorable ? '#059669' : '#DC2626');
      const sign = v > 0 ? '+' : '−';
      return `<td style="padding:7px 8px;text-align:right;color:${color};font-weight:600">${sign}$${Math.abs(v).toLocaleString('en-US',{maximumFractionDigits:0})}</td>`;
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
          <div class="empty-state-desc">No COGS or OPEX rows matched a Traffic rule for this period.</div></div>
      </div>`;
    }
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

    const PAD = '5px 8px';
    const _varCell2 = (cur, prior, pad, navy) => {
      const v = (cur || 0) - (prior || 0);
      if (!v) return `<td style="padding:${pad};text-align:right;color:${navy ? '#d1dce8' : '#9CA3AF'}">—</td>`;
      const favorable = v < 0;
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

  function _renderWaterfall(elId, period) {
    const el = document.getElementById(elId);
    if (!el || !window.Plotly) return;
    const s = (period && period.summary) || {};
    const rev = s.revenue || 0, cost = s.cost || 0, contrib = s.contribution || 0;
    if (!rev && !cost) return;

    const fmtVal = v => {
      const a = Math.abs(v);
      if (a >= 1_000_000) return `$${(a/1_000_000).toFixed(2)}M`;
      if (a >= 1_000)     return `$${(a/1_000).toFixed(0)}K`;
      return `$${a.toFixed(0)}`;
    };

    const trace = {
      x: ['Sales', '− Costs', 'Contribution'],
      y: [rev, -cost, 0],
      measure: ['relative', 'relative', 'total'],
      type: 'waterfall',
      orientation: 'v',
      text: [fmtVal(rev), `−${fmtVal(cost)}`, `<b>${fmtVal(contrib)}</b>`],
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

  function _renderCostDonut(yd) {
    const el = document.getElementById('trafficOtrCostDonut');
    if (!el || !window.Plotly) return;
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
      labels, values,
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
    Plotly.react('trafficOtrCostDonut', [trace], layout, {
      displaylogo: false,
      modeBarButtonsToRemove: ['select2d', 'lasso2d', 'autoScale2d'],
      responsive: true,
    });
  }

  return { load };
})();

window.TrafficOtrPnlPage = TrafficOtrPnlPage;
