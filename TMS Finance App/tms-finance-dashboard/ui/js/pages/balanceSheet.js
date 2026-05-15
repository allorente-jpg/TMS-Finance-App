/**
 * balanceSheet.js — Balance Sheet page
 * Statement of Assets, Liabilities, and Partners' Capital.
 * Dynamically built from BS-classified accounts in Settings.
 * Includes balance validation (Assets = Liabilities + Capital).
 */
const BalanceSheetPage = (() => {
  let _data = {};
  let _expandedRows = new Set();

  async function load() {
    const container = document.getElementById('balanceSheetContent');
    if (!container) return;
    container.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading Balance Sheet...</div>';
    window.App.showSpinner();
    try {
      _data = await API.getBalanceSheet();
      if (!_data || _data.error) _data = {};
    } catch (_) { _data = {}; }
    finally { window.App.hideSpinner(); }
    _render();
  }

  function _render() {
    const container = document.getElementById('balanceSheetContent');
    if (!container) return;

    const years = _data.years || [];
    const rows = _data.rows || [];
    const yoy = _data.yoy || {};
    const balanceCheck = _data.balance_check || {};

    if (rows.length === 0) {
      container.innerHTML = `<div class="empty-state">
        <div class="empty-state-icon">\u2696\uFE0F</div>
        <div class="empty-state-title">No Balance Sheet Data</div>
        <div class="empty-state-desc">Upload transaction data to generate the balance sheet. Classify accounts using BS categories in Settings.</div>
      </div>`;
      return;
    }

    let html = '';
    const showYoY = years.length >= 2;
    const yearCols = years.slice().reverse();

    // Company header
    html += `<div style="text-align:center;margin-bottom:20px">
      <div style="font-size:16px;font-weight:700;color:#1B3A5C">Trade Management Solutions LP</div>
      <div style="font-size:13px;color:#6B7280;margin-top:2px">Statement of Assets, Liabilities, and Partners' Capital</div>
      <div style="font-size:12px;color:#9CA3AF;margin-top:2px">Year Ended December 31, ${years.join(', ')}</div>
    </div>`;

    // Balance check banner
    if (years.length > 0) {
      const latestYr = years[years.length - 1];
      const check = balanceCheck[String(latestYr)];
      if (check) {
        const balanced = check.is_balanced;
        const diff = check.difference;
        const bg = balanced ? '#F0FDF4' : '#FEF2F2';
        const border = balanced ? '#16A34A' : '#DC2626';
        const icon = balanced ? '\u2705' : '\u26A0\uFE0F';
        const color = balanced ? '#166534' : '#991B1B';
        const msg = balanced
          ? `Balance Sheet is balanced for ${latestYr}. Total Assets = Total Liabilities + Capital.`
          : `Balance Sheet is out of balance for ${latestYr} by $${Math.abs(diff).toLocaleString()}. Review account classifications in Settings.`;
        html += `<div style="background:${bg};border:1px solid ${border};border-radius:8px;padding:10px 16px;margin-bottom:20px;max-width:900px;margin-left:auto;margin-right:auto;display:flex;align-items:center;gap:8px">
          <span style="font-size:16px">${icon}</span>
          <span style="font-size:12px;font-weight:600;color:${color}">${msg}</span>
        </div>`;
      }
    }

    // Main card
    html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;overflow-x:auto;max-width:900px;margin:0 auto">`;

    // Header row
    html += `<div style="display:flex;padding:10px 20px;border-bottom:2px solid #1B3A5C;background:#F9FAFB;position:sticky;top:0">
      <div style="flex:1;min-width:280px"></div>`;
    yearCols.forEach(yr => {
      html += `<div style="width:120px;text-align:right;font-size:12px;font-weight:700;color:#1B3A5C">${yr}</div>`;
    });
    if (showYoY) {
      html += `<div style="width:110px;text-align:right;font-size:11px;font-weight:600;color:#6B7280">Change</div>`;
    }
    html += `</div>`;

    // Data rows
    rows.forEach(r => {
      if (r.is_spacer) {
        html += `<div style="height:16px"></div>`;
        return;
      }

      const isHeader = r.is_header;
      const isBold = r.is_bold;
      const isGrandTotal = r.key === 'total_assets' || r.key === 'total_liab_equity';
      const isSectionTotal = isBold && !isHeader && !isGrandTotal;
      const label = r.label;
      const hasAccounts = r.accounts && Object.keys(r.accounts).length > 0;
      const isExpanded = _expandedRows.has(r.key);

      const indent = label.startsWith('  ') ? 20 : 0;
      const cleanLabel = label.replace(/^ +/, '');

      let bg = '#fff';
      let borderTop = '';
      let fontSize = '12px';
      let fontWeight = '400';
      let labelColor = '#374151';
      let padY = '5px';

      if (isGrandTotal) {
        bg = '#1B3A5C'; labelColor = '#fff';
        fontWeight = '800'; fontSize = '13px';
        borderTop = '2px solid #1B3A5C'; padY = '10px';
      } else if (isHeader) {
        labelColor = '#1B3A5C'; fontWeight = '700';
        fontSize = isBold ? '14px' : '12px';
        padY = isBold ? '12px 0 4px' : '10px 0 2px';
        borderTop = isBold ? '1px solid #E5E7EB' : '';
      } else if (isSectionTotal) {
        bg = '#F0F4F8'; fontWeight = '700';
        labelColor = '#1B3A5C'; borderTop = '1px solid #1B3A5C';
      }

      const cursor = hasAccounts ? 'cursor:pointer' : '';
      const arrow = hasAccounts
        ? `<span style="font-size:9px;margin-right:4px;color:#9CA3AF">${isExpanded ? '\u25BE' : '\u25B8'}</span>`
        : '';

      html += `<div style="display:flex;padding:${padY} 20px;background:${bg};${borderTop ? 'border-top:' + borderTop + ';' : ''}align-items:center;${cursor}"
        ${hasAccounts ? `onclick="BalanceSheetPage.toggleRow('${r.key}')"` : ''}>`;

      html += `<div style="flex:1;min-width:280px;padding-left:${indent}px;font-size:${fontSize};font-weight:${fontWeight};color:${labelColor};white-space:nowrap">${arrow}${_esc(cleanLabel)}</div>`;

      if (!isHeader) {
        yearCols.forEach(yr => {
          const val = r[String(yr)] || 0;
          const numColor = isGrandTotal ? '#fff' : '#1F2937';
          html += `<div style="width:120px;text-align:right;font-size:${fontSize};font-weight:${fontWeight};color:${numColor};font-family:'DM Sans',monospace">${_fmtBS(val)}</div>`;
        });
        if (showYoY && !r.key.startsWith('_')) {
          const change = yoy[r.key];
          if (change) {
            const v = change.abs_change;
            const pct = change.pct_change;
            const color = v > 0 ? '#059669' : v < 0 ? '#DC2626' : '#9CA3AF';
            const sign = v > 0 ? '+' : '';
            const pctStr = pct ? ` (${sign}${pct.toFixed(1)}%)` : '';
            const valColor = isGrandTotal ? (v > 0 ? '#86EFAC' : v < 0 ? '#FCA5A5' : '#d1dce8') : color;
            html += `<div style="width:110px;text-align:right;font-size:10px;color:${valColor};white-space:nowrap">${sign}${_fmtBS(Math.abs(v))}${pctStr}</div>`;
          } else {
            html += `<div style="width:110px"></div>`;
          }
        }
      } else {
        yearCols.forEach(() => html += `<div style="width:120px"></div>`);
        if (showYoY) html += `<div style="width:110px"></div>`;
      }
      html += `</div>`;

      // Expanded account detail
      if (hasAccounts && isExpanded) {
        const latestAccts = r.accounts[String(yearCols[0])] || [];
        latestAccts.forEach(acct => {
          html += `<div style="display:flex;padding:2px 20px;background:#FAFBFC;align-items:center">
            <div style="flex:1;min-width:280px;padding-left:${indent + 16}px;font-size:10px;color:#6B7280;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${_esc(acct.display_label)}</div>`;
          yearCols.forEach(yr => {
            const yrAccts = r.accounts[String(yr)] || [];
            const found = yrAccts.find(a => a.display_label === acct.display_label);
            const val = found ? found.balance : 0;
            html += `<div style="width:120px;text-align:right;font-size:10px;color:#9CA3AF;font-family:'DM Sans',monospace">${_fmtBS(val)}</div>`;
          });
          if (showYoY) html += `<div style="width:110px"></div>`;
          html += `</div>`;
        });
      }

      if (!isHeader && !isBold && !isGrandTotal) {
        html += `<div style="margin:0 20px;border-bottom:1px dashed #E5E7EB"></div>`;
      }
    });

    html += `</div>`;

    // Balance check table for all years
    if (Object.keys(balanceCheck).length > 0) {
      html += `<div style="max-width:900px;margin:16px auto 0;background:#fff;border:1px solid #E5E7EB;border-radius:8px;padding:14px 20px">
        <div style="font-size:12px;font-weight:700;color:#1B3A5C;margin-bottom:8px">Balance Validation (Assets = Liabilities + Capital)</div>
        <div style="display:flex;gap:12px;flex-wrap:wrap">`;
      yearCols.forEach(yr => {
        const c = balanceCheck[String(yr)];
        if (!c) return;
        const ok = c.is_balanced;
        const bg = ok ? '#F0FDF4' : '#FEF2F2';
        const color = ok ? '#166534' : '#991B1B';
        const border = ok ? '#BBF7D0' : '#FECACA';
        html += `<div style="background:${bg};border:1px solid ${border};border-radius:6px;padding:8px 14px;min-width:150px">
          <div style="font-size:11px;font-weight:700;color:${color}">${yr} ${ok ? '\u2713' : '\u2717'}</div>
          <div style="font-size:10px;color:#6B7280;margin-top:2px">Assets: ${_fmtBS(c.total_assets)}</div>
          <div style="font-size:10px;color:#6B7280">L+E: ${_fmtBS(c.total_liab_equity)}</div>
          ${!ok ? `<div style="font-size:10px;font-weight:600;color:${color};margin-top:2px">Diff: ${_fmtBS(c.difference)}</div>` : ''}
        </div>`;
      });
      html += `</div></div>`;
    }

    html += `<div style="text-align:center;margin-top:12px;font-size:11px;color:#9CA3AF;font-style:italic">
      All amounts in USD  |  Accounts classified via Settings > Account Mapping (BS categories)
    </div>`;

    container.innerHTML = html;
  }

  function toggleRow(key) {
    if (_expandedRows.has(key)) _expandedRows.delete(key);
    else _expandedRows.add(key);
    _render();
  }

  function _fmtBS(v) {
    if (v === 0 || v === null || v === undefined) return '-';
    const neg = v < 0;
    const formatted = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
    return neg ? `(${formatted})` : formatted;
  }

  function _esc(str) {
    const d = document.createElement('div');
    d.textContent = str;
    return d.innerHTML;
  }

  return { load, toggleRow };
})();
