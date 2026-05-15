/**
 * bodPresentations.js — BOD Presentations report page.
 * Generates executive board-style PowerPoint reports from finance data.
 */
const BodPresentationsPage = (() => {
  let _preview = {};
  let _selectedYear = null;

  async function load() {
    const c = document.getElementById('bodPresentationsContent');
    if (!c) return;
    c.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading preview...</div>';
    window.App.showSpinner();
    try {
      _preview = await API.getBodPreview(_selectedYear);
      if (!_preview || _preview.error) _preview = {};
    } catch (_) { _preview = {}; }
    finally { window.App.hideSpinner(); }
    _render();
  }

  function _render() {
    const c = document.getElementById('bodPresentationsContent');
    if (!c) return;

    if (!_preview.year) {
      c.innerHTML = `<div class="empty-state">
        <div class="empty-state-icon">📑</div>
        <div class="empty-state-title">No Data Available</div>
        <div class="empty-state-desc">Upload transaction data to generate BOD presentations.</div>
      </div>`;
      return;
    }

    const p = _preview;
    const availableYears = p.available_years || [];

    let html = '';

    // ── Top action bar ──
    html += `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;flex-wrap:wrap;gap:12px">
      <div style="display:flex;align-items:center;gap:12px">
        <label style="font-size:13px;font-weight:600;color:#374151">Report Year:</label>
        <select id="bodYearSel" onchange="BodPresentationsPage.changeYear()"
          style="padding:8px 14px;border:1px solid #D1D5DB;border-radius:6px;font-size:14px;font-weight:600;color:#1B3A5C;background:#fff;min-width:120px">
          ${availableYears.map(y => `<option value="${y}" ${y === p.year ? 'selected' : ''}>${y}</option>`).join('')}
        </select>
      </div>
      <button class="btn btn-primary" onclick="BodPresentationsPage.exportPpt()"
        style="padding:10px 20px;font-size:14px;font-weight:700;background:#2E75B6;border:1px solid #2E75B6;color:#fff;border-radius:6px;cursor:pointer;display:flex;align-items:center;gap:8px">
        <span style="font-size:16px">📊</span> Export to PowerPoint
      </button>
    </div>`;

    // ── Info banner ──
    html += `<div style="background:#EFF6FF;border:1px solid #BFDBFE;border-left:4px solid #2E75B6;border-radius:8px;padding:14px 18px;margin-bottom:20px">
      <div style="font-size:13px;font-weight:700;color:#1B3A5C;margin-bottom:4px">About BOD Presentations</div>
      <div style="font-size:12px;color:#374151;line-height:1.5">
        This report mirrors the format of the executive TMS BOD presentation. It automatically pulls multi-year
        P&amp;L data, revenue by line of business, top customers, and key financial metrics from the Finance Dashboard.
        Click "Export to PowerPoint" to generate a .pptx file ready for the board meeting.
      </div>
    </div>`;

    // ── Preview cards ──
    html += `<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:20px">`;

    html += _kpiCard('Report Year', `FY${p.year}`, '#1B3A5C', `vs FY${p.prior_year}`);

    const revChg = p.revenue_change_pct || 0;
    const revColor = revChg >= 0 ? '#059669' : '#DC2626';
    const revSign = revChg >= 0 ? '+' : '';
    html += _kpiCard('Total Revenue', _fmt(p.revenue), '#2E75B6',
      `${revSign}${revChg.toFixed(1)}% YoY`, revColor);

    html += _kpiCard('Gross Profit', _fmt(p.gross_profit), '#059669', 'Current year');
    html += _kpiCard('Net Income', _fmt(p.net_income),
      (p.net_income >= 0 ? '#059669' : '#DC2626'),
      `Prior: ${_fmt(p.prior_net_income)}`);

    html += `</div>`;

    // ── Report contents preview ──
    html += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-bottom:20px">`;

    // Left: What's included
    html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:20px">
      <div style="font-size:14px;font-weight:700;color:#1B3A5C;margin-bottom:12px;display:flex;align-items:center;gap:8px">
        <span>📋</span> What's Included in the Report
      </div>`;
    const sections = [
      { n: 1, t: 'Cover Slide', d: `FY${p.year} BOD Meeting title page` },
      { n: 2, t: 'Executive Summary', d: '4 KPI cards + key takeaways bullets' },
      { n: 3, t: 'Revenue Trend', d: `Multi-year bar chart (${availableYears.length} years)` },
      { n: 4, t: 'P&L Comparison', d: `Full P&L side-by-side FY${p.year} vs FY${p.prior_year}` },
      { n: 5, t: 'Revenue by LOB', d: 'Horizontal bar chart with summary panel' },
      { n: 6, t: 'Sub-LOB Comparison', d: 'Grouped bars FY vs PY + winners/losers analysis' },
      { n: 7, t: 'Top Customers', d: 'Top 10 customers ranked by revenue' },
      { n: 8, t: 'Thank You', d: 'Closing slide with contact info' },
    ];
    sections.forEach(s => {
      html += `<div style="display:flex;gap:10px;padding:8px 0;border-bottom:1px solid #F3F4F6">
        <div style="background:#2E75B6;color:#fff;font-weight:700;width:24px;height:24px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:11px;flex-shrink:0">${s.n}</div>
        <div style="flex:1">
          <div style="font-size:12px;font-weight:700;color:#1F2937">${s.t}</div>
          <div style="font-size:11px;color:#6B7280;margin-top:1px">${s.d}</div>
        </div>
      </div>`;
    });
    html += `</div>`;

    // Right: Data preview
    html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:20px">
      <div style="font-size:14px;font-weight:700;color:#1B3A5C;margin-bottom:12px;display:flex;align-items:center;gap:8px">
        <span>🏢</span> Revenue by Line of Business
      </div>`;
    const lobs = (p.lob_breakdown || []).slice(0, 6);
    if (lobs.length === 0) {
      html += `<div style="color:#9CA3AF;font-size:12px;text-align:center;padding:30px 0">No LOB data available</div>`;
    } else {
      const maxAmt = Math.max(...lobs.map(l => l.amount || 0)) || 1;
      lobs.forEach(l => {
        const width = ((l.amount || 0) / maxAmt * 100).toFixed(0);
        html += `<div style="margin-bottom:10px">
          <div style="display:flex;justify-content:space-between;margin-bottom:3px">
            <span style="font-size:11px;font-weight:600;color:#1F2937">${_esc(l.main_lob || '')}</span>
            <span style="font-size:11px;color:#6B7280">${_fmt(l.amount || 0)} (${(l.pct_of_revenue || 0).toFixed(1)}%)</span>
          </div>
          <div style="background:#F3F4F6;border-radius:4px;height:8px;overflow:hidden">
            <div style="background:#2E75B6;height:100%;width:${width}%"></div>
          </div>
        </div>`;
      });
    }
    html += `</div>`;

    html += `</div>`;

    // ── Sub-LOB comparison preview ──
    const subLobs = p.sub_lob_comparison || [];
    if (subLobs.length > 0) {
      html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:20px;margin-bottom:20px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
          <div style="font-size:14px;font-weight:700;color:#1B3A5C;display:flex;align-items:center;gap:8px">
            <span>📊</span> Sub-LOB Revenue Comparison — FY${p.year} vs FY${p.prior_year}
          </div>
          <div style="display:flex;gap:12px;font-size:11px">
            <div style="display:flex;align-items:center;gap:4px">
              <div style="width:14px;height:10px;background:#E5E7EB"></div>
              <span style="color:#6B7280">FY${p.prior_year}</span>
            </div>
            <div style="display:flex;align-items:center;gap:4px">
              <div style="width:14px;height:10px;background:#2E75B6"></div>
              <span style="color:#1B3A5C;font-weight:600">FY${p.year}</span>
            </div>
          </div>
        </div>`;

      const maxVal = Math.max(
        ...subLobs.map(s => Math.max(s.current || 0, s.prior || 0))
      ) || 1;

      html += `<div style="display:grid;grid-template-columns:1fr 280px;gap:20px">
        <div>`;

      subLobs.slice(0, 12).forEach(s => {
        const cw = Math.max(0, (s.current / maxVal) * 100);
        const pw = Math.max(0, (s.prior / maxVal) * 100);
        const varColor = s.variance >= 0 ? '#059669' : '#DC2626';
        const sign = s.variance >= 0 ? '+' : '';
        const pctStr = s.prior ? `${sign}${s.variance_pct.toFixed(1)}%` : 'NEW';
        const name = s.sub_lob || s.main_lob || 'Unknown';

        html += `<div style="margin-bottom:12px">
          <div style="display:flex;justify-content:space-between;margin-bottom:3px">
            <span style="font-size:11px;font-weight:700;color:#1F2937;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:60%">${_esc(name)}</span>
            <span style="font-size:11px;color:#1B3A5C;font-weight:700">${_fmt(s.current)} <span style="color:${varColor};font-weight:600;margin-left:6px">${pctStr}</span></span>
          </div>
          <div style="position:relative;background:#F3F4F6;border-radius:3px;height:18px;overflow:hidden">
            <div style="background:#E5E7EB;height:8px;width:${pw}%;margin-top:2px;border-radius:2px"></div>
            <div style="background:#2E75B6;height:7px;width:${cw}%;margin-top:1px;border-radius:2px"></div>
          </div>
        </div>`;
      });

      html += `</div>`;

      // Right side: winners / losers / total
      const winners = subLobs.filter(s => s.variance > 0)
        .sort((a, b) => b.variance - a.variance).slice(0, 3);
      const losers = subLobs.filter(s => s.variance < 0)
        .sort((a, b) => a.variance - b.variance).slice(0, 3);
      const totalCur = subLobs.reduce((s, x) => s + (x.current || 0), 0);
      const totalPY = subLobs.reduce((s, x) => s + (x.prior || 0), 0);
      const totalVar = totalCur - totalPY;
      const totalVarPct = totalPY ? (totalVar / totalPY * 100) : 0;

      html += `<div style="background:#F9FAFB;border:1px solid #E5E7EB;border-radius:8px;padding:14px">
        <div style="font-size:11px;font-weight:700;color:#059669;margin-bottom:6px">▲ TOP GROWING</div>`;
      winners.forEach(w => {
        html += `<div style="margin-bottom:6px">
          <div style="font-size:11px;font-weight:600;color:#1F2937;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${_esc(w.sub_lob || w.main_lob)}</div>
          <div style="font-size:10px;color:#059669;font-weight:600">+${_fmt(w.variance)} (+${w.variance_pct.toFixed(1)}%)</div>
        </div>`;
      });

      html += `<div style="border-top:1px solid #E5E7EB;margin:10px 0"></div>
        <div style="font-size:11px;font-weight:700;color:#DC2626;margin-bottom:6px">▼ TOP DECLINING</div>`;
      losers.forEach(l => {
        html += `<div style="margin-bottom:6px">
          <div style="font-size:11px;font-weight:600;color:#1F2937;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${_esc(l.sub_lob || l.main_lob)}</div>
          <div style="font-size:10px;color:#DC2626;font-weight:600">${_fmt(l.variance)} (${l.variance_pct.toFixed(1)}%)</div>
        </div>`;
      });

      const totalColor = totalVar >= 0 ? '#059669' : '#DC2626';
      const totalSign = totalVar >= 0 ? '+' : '';
      html += `<div style="border-top:1px solid #E5E7EB;margin:10px 0"></div>
        <div style="font-size:11px;font-weight:700;color:#1B3A5C;margin-bottom:6px">TOTAL</div>
        <div style="font-size:12px;color:#1F2937;margin-bottom:2px"><strong>FY${p.year}:</strong> ${_fmt(totalCur)}</div>
        <div style="font-size:12px;color:#6B7280;margin-bottom:2px"><strong>FY${p.prior_year}:</strong> ${_fmt(totalPY)}</div>
        <div style="font-size:12px;font-weight:700;color:${totalColor}">Δ: ${totalSign}${_fmt(totalVar)} (${totalSign}${totalVarPct.toFixed(1)}%)</div>
      </div>`;

      html += `</div></div>`;
    }

    // ── Top customers preview ──
    const customers = p.top_customers || [];
    if (customers.length > 0) {
      html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:20px">
        <div style="font-size:14px;font-weight:700;color:#1B3A5C;margin-bottom:12px;display:flex;align-items:center;gap:8px">
          <span>👥</span> Top 10 Customers (FY${p.year})
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12px">
          <thead>
            <tr style="border-bottom:2px solid #E5E7EB;background:#F9FAFB">
              <th style="padding:8px 12px;text-align:center;color:#6B7280;font-weight:600;width:40px">#</th>
              <th style="padding:8px 12px;text-align:left;color:#6B7280;font-weight:600">Customer</th>
              <th style="padding:8px 12px;text-align:right;color:#6B7280;font-weight:600">Revenue</th>
              <th style="padding:8px 12px;text-align:right;color:#6B7280;font-weight:600">% of Total</th>
            </tr>
          </thead>
          <tbody>`;
      customers.slice(0, 10).forEach((c, i) => {
        const bg = i % 2 ? '#FAFBFC' : '#fff';
        html += `<tr style="background:${bg};border-bottom:1px solid #F3F4F6">
          <td style="padding:8px 12px;text-align:center;font-weight:700;color:#1B3A5C">${i + 1}</td>
          <td style="padding:8px 12px;color:#1F2937">${_esc(c.customer || '')}</td>
          <td style="padding:8px 12px;text-align:right;font-weight:600;color:#1F2937">${_fmt(c.amount || 0)}</td>
          <td style="padding:8px 12px;text-align:right;color:#2E75B6;font-weight:600">${(c.pct_of_revenue || 0).toFixed(1)}%</td>
        </tr>`;
      });
      html += `</tbody></table></div>`;
    }

    c.innerHTML = html;
  }

  function _kpiCard(label, value, color, sublabel, valueColor) {
    return `<div style="background:#fff;border:1px solid #E5E7EB;border-left:4px solid ${color};border-radius:10px;padding:16px 18px">
      <div style="font-size:11px;font-weight:600;color:#6B7280;text-transform:uppercase;letter-spacing:.5px">${label}</div>
      <div style="font-size:22px;font-weight:800;color:${valueColor || color};margin:6px 0 2px">${value}</div>
      <div style="font-size:11px;color:#9CA3AF">${sublabel}</div>
    </div>`;
  }

  function _fmt(v) {
    if (!v || v === 0) return '$0';
    const abs = Math.abs(v);
    const neg = v < 0;
    let s;
    if (abs >= 1_000_000) s = `$${(abs / 1_000_000).toFixed(2)}M`;
    else if (abs >= 1_000) s = `$${(abs / 1_000).toFixed(0)}K`;
    else s = `$${abs.toFixed(0)}`;
    return neg ? `(${s})` : s;
  }

  function _esc(s) { const d = document.createElement('div'); d.textContent = s || ''; return d.innerHTML; }

  function changeYear() {
    const sel = document.getElementById('bodYearSel');
    if (sel) _selectedYear = parseInt(sel.value, 10);
    load();
  }

  async function exportPpt() {
    window.App.showSpinner();
    try {
      const res = await API.exportBodPresentation(_selectedYear || _preview.year);
      if (res && res.success) {
        window.App.showToast('BOD presentation exported successfully');
      } else if (res && res.error === 'Cancelled') {
        // user cancelled
      } else {
        alert('Export failed: ' + (res ? res.error : 'Unknown error'));
      }
    } catch (e) { alert('Error: ' + e.message); }
    finally { window.App.hideSpinner(); }
  }

  return { load, changeYear, exportPpt };
})();
