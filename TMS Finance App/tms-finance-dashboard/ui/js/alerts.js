/**
 * alerts.js — Multi-year YoY variance alert panel rendering.
 */
const AlertsUI = (() => {
  const fmt = Charts.fmt;

  const SEVERITY_CONFIG = {
    red:    { label: 'Critical',  icon: '🔴', bg: '#FEF2F2', border: '#DC2626', text: '#DC2626', headerBg: '#FEE2E2', dot: '#EF4444' },
    yellow: { label: 'Warning',   icon: '🟡', bg: '#FFFBEB', border: '#D97706', text: '#D97706', headerBg: '#FEF3C7', dot: '#F59E0B' },
    green:  { label: 'Favorable', icon: '🟢', bg: '#F0FDF4', border: '#16A34A', text: '#16A34A', headerBg: '#DCFCE7', dot: '#22C55E' },
  };

  // Key metrics to show in the timeline matrix
  const TIMELINE_METRICS = [
    { key: 'revenue',              label: 'Revenue',         isCost: false },
    { key: 'gross_profit',         label: 'Gross Profit',    isCost: false },
    { key: 'gross_margin_pct',     label: 'Gross Margin %',  isCost: false, isPct: true },
    { key: 'total_cogs',           label: 'Total COGS',      isCost: true },
    { key: 'ebitda',               label: 'EBITDA',          isCost: false },
    { key: 'ebitda_margin_pct',    label: 'EBITDA Margin %', isCost: false, isPct: true },
    { key: 'opex',                 label: 'Total OPEX',      isCost: true },
    { key: 'net_income',           label: 'Net Income',      isCost: false },
    { key: 'net_income_margin_pct',label: 'Net Income Margin %', isCost: false, isPct: true },
    { key: 'cogs_transportation',  label: 'COGS – Transport',isCost: true },
    { key: 'cogs_warehouse',       label: 'COGS – Warehouse',isCost: true },
    { key: 'depreciation',         label: 'Depreciation',    isCost: true },
    { key: 'other_income',         label: 'Other Income',    isCost: false },
  ];

  function render(containerId, alerts) {
    const el = document.getElementById(containerId);
    if (!el) return;

    if (!alerts || alerts.length === 0) {
      el.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:center;gap:12px;padding:32px 20px;background:#F0FDF4;border-radius:10px;border:1px solid #BBF7D0">
          <div style="width:48px;height:48px;border-radius:50%;background:#DCFCE7;display:flex;align-items:center;justify-content:center;font-size:24px">✓</div>
          <div>
            <div style="font-size:14px;font-weight:700;color:#16A34A">All Clear</div>
            <div style="font-size:12px;color:#6B7280;margin-top:2px">No significant variances detected</div>
          </div>
        </div>`;
      return;
    }

    // Group alerts by year_label
    const yearPairs = [];
    const byYear = {};
    alerts.forEach(a => {
      const yl = a.year_label || 'Current';
      if (!byYear[yl]) {
        byYear[yl] = [];
        yearPairs.push(yl);
      }
      byYear[yl].push(a);
    });

    // Count severities across all
    const totalRed = alerts.filter(a => a.severity === 'red').length;
    const totalYellow = alerts.filter(a => a.severity === 'yellow').length;
    const totalGreen = alerts.filter(a => a.severity === 'green').length;

    let html = '';

    // Summary strip
    html += `<div style="display:flex;gap:10px;margin-bottom:20px;flex-wrap:wrap">`;
    if (totalRed) html += _summaryBadge('red', totalRed);
    if (totalYellow) html += _summaryBadge('yellow', totalYellow);
    if (totalGreen) html += _summaryBadge('green', totalGreen);
    html += `<div style="margin-left:auto;display:flex;align-items:center;gap:6px">
      <span style="font-size:11px;color:#9CA3AF">${yearPairs.length} year pairs</span>
      <span style="font-size:11px;color:#9CA3AF">·</span>
      <span style="font-size:11px;color:#9CA3AF">${alerts.length} total alerts</span>
    </div>`;
    html += `</div>`;

    // Build timeline heatmap matrix
    html += _renderHeatmapMatrix(alerts, yearPairs);

    // Detailed year-pair accordion sections
    yearPairs.forEach(yl => {
      html += _renderYearSection(yl, byYear[yl]);
    });

    el.innerHTML = html;
  }

  function _summaryBadge(severity, count) {
    const cfg = SEVERITY_CONFIG[severity];
    return `
      <div style="display:flex;align-items:center;gap:8px;padding:8px 16px;border-radius:8px;background:${cfg.headerBg};border:1px solid ${cfg.border}20">
        <span style="font-size:14px">${cfg.icon}</span>
        <span style="font-size:13px;font-weight:700;color:${cfg.text}">${count}</span>
        <span style="font-size:12px;color:${cfg.text};opacity:0.8">${cfg.label}</span>
      </div>`;
  }

  function _renderHeatmapMatrix(alerts, yearPairs) {
    // Build a metric→yearPair lookup
    const matrix = {};
    alerts.forEach(a => {
      const yl = a.year_label || 'Current';
      if (!matrix[a.metric]) matrix[a.metric] = {};
      matrix[a.metric][yl] = a;
    });

    // Only show metrics that have at least one alert
    const metricsWithAlerts = TIMELINE_METRICS.filter(m => matrix[m.key]);
    // Also include any metrics not in our predefined list
    const extraMetrics = Object.keys(matrix).filter(k => !TIMELINE_METRICS.find(m => m.key === k));

    if (metricsWithAlerts.length === 0 && extraMetrics.length === 0) return '';

    const colWidth = Math.max(80, Math.min(110, 600 / yearPairs.length));

    let html = `
      <div style="margin-bottom:24px;border-radius:12px;overflow:hidden;border:1px solid #E5E7EB;background:#fff">
        <div style="padding:14px 16px;background:#F8FAFC;border-bottom:1px solid #E5E7EB">
          <div style="font-size:13px;font-weight:700;color:#1E293B;text-transform:uppercase;letter-spacing:0.5px">YoY Variance Heatmap</div>
          <div style="font-size:11px;color:#9CA3AF;margin-top:2px">% change for each metric across year pairs</div>
        </div>
        <div style="overflow-x:auto">
          <table style="width:100%;border-collapse:collapse;font-size:12px">
            <thead>
              <tr style="background:#1E293B">
                <th style="text-align:left;padding:10px 14px;font-weight:700;color:#fff;font-size:11px;text-transform:uppercase;letter-spacing:0.5px;position:sticky;left:0;background:#1E293B;min-width:160px;border-bottom:2px solid #374151">Metric</th>
                ${yearPairs.map(yl => `<th style="text-align:center;padding:10px 8px;font-weight:700;color:#fff;font-size:11px;min-width:${colWidth}px;border-bottom:2px solid #374151">${yl}</th>`).join('')}
              </tr>
            </thead>
            <tbody>`;

    // Render known metrics first
    metricsWithAlerts.forEach(m => {
      html += _heatmapRow(m.label, m.key, yearPairs, matrix);
    });

    // Extra metrics (account-level)
    extraMetrics.forEach(key => {
      const firstAlert = Object.values(matrix[key])[0];
      const label = firstAlert ? firstAlert.display_label : key;
      html += _heatmapRow(label, key, yearPairs, matrix);
    });

    html += `</tbody></table></div></div>`;
    return html;
  }

  function _heatmapRow(label, metricKey, yearPairs, matrix) {
    const row = matrix[metricKey] || {};
    let html = `<tr style="border-bottom:1px solid #F3F4F6">
      <td style="padding:8px 14px;font-weight:600;color:#fff;white-space:nowrap;position:sticky;left:0;background:#1E293B;border-right:1px solid #374151">${label}</td>`;

    yearPairs.forEach(yl => {
      const a = row[yl];
      if (!a) {
        html += `<td style="text-align:center;padding:8px;color:#D1D5DB">—</td>`;
      } else {
        const cfg = SEVERITY_CONFIG[a.severity];
        const sign = a.pct_change >= 0 ? '+' : '';
        const intensity = Math.min(Math.abs(a.pct_change) / 20, 1);
        const bgOpacity = (0.15 + intensity * 0.35).toFixed(2);
        html += `
          <td style="text-align:center;padding:6px 8px;background:${cfg.border}${Math.round(bgOpacity * 255).toString(16).padStart(2, '0')};cursor:default"
              title="${a.display_label}: ${fmt(a.prior)} → ${fmt(a.current)} (${sign}${a.pct_change.toFixed(1)}%)">
            <div style="font-size:12px;font-weight:700;color:${cfg.text};font-family:'JetBrains Mono',monospace">${sign}${a.pct_change.toFixed(1)}%</div>
            <div style="font-size:9px;color:${cfg.text};opacity:0.7;margin-top:1px">${fmt(a.abs_change)}</div>
          </td>`;
      }
    });

    html += `</tr>`;
    return html;
  }

  function _renderYearSection(yearLabel, items) {
    // Sort: red, yellow, green
    const order = { red: 0, yellow: 1, green: 2 };
    items.sort((a, b) => (order[a.severity] || 0) - (order[b.severity] || 0) || Math.abs(b.pct_change) - Math.abs(a.pct_change));

    const redCount = items.filter(a => a.severity === 'red').length;
    const yellowCount = items.filter(a => a.severity === 'yellow').length;
    const greenCount = items.filter(a => a.severity === 'green').length;

    const maxPct = Math.max(...items.map(a => Math.abs(a.pct_change)), 1);

    // Determine section header color based on worst severity
    const worstSev = redCount ? 'red' : yellowCount ? 'yellow' : 'green';
    const cfg = SEVERITY_CONFIG[worstSev];

    let html = `
      <div style="margin-bottom:16px;border-radius:10px;overflow:hidden;border:1px solid #E5E7EB;background:#fff">
        <div style="display:flex;align-items:center;gap:10px;padding:12px 16px;background:${cfg.headerBg};border-bottom:1px solid ${cfg.border}20;cursor:pointer"
             onclick="this.parentElement.querySelector('.alert-year-body').style.display = this.parentElement.querySelector('.alert-year-body').style.display === 'none' ? '' : 'none'; this.querySelector('.alert-chevron').textContent = this.parentElement.querySelector('.alert-year-body').style.display === 'none' ? '▶' : '▼'">
          <span class="alert-chevron" style="font-size:10px;color:#6B7280;width:12px">▼</span>
          <span style="font-size:13px;font-weight:700;color:#1E293B">${yearLabel}</span>
          <div style="display:flex;gap:6px;margin-left:auto">
            ${redCount ? `<span style="background:#DC2626;color:#fff;font-size:10px;font-weight:700;padding:2px 8px;border-radius:10px">${redCount} critical</span>` : ''}
            ${yellowCount ? `<span style="background:#D97706;color:#fff;font-size:10px;font-weight:700;padding:2px 8px;border-radius:10px">${yellowCount} warning</span>` : ''}
            ${greenCount ? `<span style="background:#16A34A;color:#fff;font-size:10px;font-weight:700;padding:2px 8px;border-radius:10px">${greenCount} favorable</span>` : ''}
          </div>
        </div>
        <div class="alert-year-body">`;

    items.forEach(a => {
      html += _renderAlertCard(a, maxPct);
    });

    html += `</div></div>`;
    return html;
  }

  function _renderAlertCard(a, maxPct) {
    const cfg = SEVERITY_CONFIG[a.severity];
    const sign = a.abs_change >= 0 ? '+' : '';
    const pctSign = a.pct_change >= 0 ? '+' : '';
    const barWidth = Math.min(Math.abs(a.pct_change) / maxPct * 100, 100).toFixed(1);
    const direction = a.is_favorable ? '▲ Favorable' : '▼ Unfavorable';
    const dirColor = a.is_favorable ? '#16A34A' : '#DC2626';

    return `
      <div style="display:flex;align-items:center;gap:12px;padding:10px 16px;border-bottom:1px solid #F3F4F612;transition:background 0.15s"
           onmouseover="this.style.background='#F8FAFC'" onmouseout="this.style.background='transparent'">
        <!-- Severity dot -->
        <div style="width:8px;height:8px;border-radius:50%;background:${cfg.dot};flex-shrink:0"></div>

        <!-- Label + bar -->
        <div style="flex:1;min-width:0">
          <div style="display:flex;align-items:baseline;gap:8px;margin-bottom:3px">
            <span style="font-size:12px;font-weight:700;color:#1E293B">${a.display_label}</span>
            <span style="font-size:10px;font-weight:600;color:${dirColor}">${a.severity !== 'green' ? direction : '▲ Favorable'}</span>
          </div>
          <div style="display:flex;align-items:center;gap:10px">
            <div style="flex:1;height:5px;background:#E5E7EB;border-radius:3px;overflow:hidden;max-width:180px">
              <div style="height:100%;width:${barWidth}%;background:${cfg.border};border-radius:3px;transition:width 0.4s ease"></div>
            </div>
            <span style="font-size:10px;color:#6B7280;white-space:nowrap">${fmt(a.prior)} → ${fmt(a.current)}</span>
          </div>
        </div>

        <!-- Change values -->
        <div style="text-align:right;flex-shrink:0">
          <div style="font-size:13px;font-weight:700;color:${cfg.text};font-family:'JetBrains Mono',monospace">${pctSign}${a.pct_change.toFixed(1)}%</div>
          <div style="font-size:10px;color:#6B7280;font-family:'JetBrains Mono',monospace">${sign}${fmt(a.abs_change)}</div>
        </div>
      </div>`;
  }

  return { render };
})();
