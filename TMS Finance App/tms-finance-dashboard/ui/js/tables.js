/**
 * tables.js — Color-coded table rendering with drill-down support.
 */
const Tables = (() => {
  const fmt = Charts.fmt;

  function fmtPct(val) {
    if (val == null) return '';
    return `${val.toFixed(1)}%`;
  }

  function fmtChange(val) {
    if (val == null) return '';
    const sign = val >= 0 ? '+' : '';
    if (Math.abs(val) >= 1_000_000)
      return `${sign}$${(val / 1_000_000).toFixed(1)}M`;
    if (Math.abs(val) >= 1_000)
      return `${sign}$${(val / 1_000).toFixed(0)}K`;
    return `${sign}$${val.toFixed(0)}`;
  }

  function varBadge(pct_change, is_pct_metric = false, is_cost = false) {
    if (pct_change == null) return '';
    const favorable = is_cost ? pct_change <= 0 : pct_change >= 0;
    const cls = favorable ? 'pct-green' : 'pct-red';
    const arrow = favorable ? '▲' : '▼';
    const sign = pct_change >= 0 ? '+' : '';
    const suffix = is_pct_metric ? ' pts' : '%';
    return `<span class="pct-badge ${cls}" data-tooltip="(Current − Prior) / |Prior| × 100">
      ${arrow} ${sign}${pct_change.toFixed(1)}${suffix}
    </span>`;
  }

  /**
   * Render a P&L summary table with drill-down rows.
   * rows: [{key, label, is_bold, [year]: value, abs_change, pct_change}, ...]
   * years: [2024, 2025]
   * currentYear: most recent year int
   * onDrilldown: async fn(key, year) → [{display_label, amount}, ...]
   * onTransactions: async fn(display_label, year) → [{...}, ...]
   */
  function renderPnlTable(rows, years, currentYear, onDrilldown, onTransactions, otherExpensesDetail) {
    const head = document.getElementById('pnlTableHead');
    const body = document.getElementById('pnlTableBody');
    if (!head || !body) return;

    const isPctKey = (k) => k.endsWith('_pct') || k.endsWith('_margin_pct');
    const isCostKey = (k) => ['total_cogs','cogs_transportation','cogs_warehouse','warehouse_rental','warehouse_salaries','opex','depreciation','other_expenses'].includes(k);

    // Build header
    let hHtml = '<tr>';
    hHtml += '<th>Line Item</th>';
    years.forEach(yr => {
      hHtml += `<th class="right">${yr}</th>`;
      hHtml += `<th class="right">% of Rev</th>`;
    });
    if (years.length >= 2) {
      hHtml += `<th class="right">Change $</th>`;
      hHtml += `<th class="right">Change %</th>`;
    }
    hHtml += '</tr>';
    head.innerHTML = hHtml;

    // Revenue base per year (for % of rev calc)
    const revenueByYear = {};
    const revRow = rows.find(r => r.key === 'revenue');
    if (revRow) years.forEach(yr => revenueByYear[yr] = revRow[yr] || 1);

    body.innerHTML = '';

    rows.forEach((row) => {
      const tr = document.createElement('tr');
      if (row.is_bold) tr.classList.add('bold-row');
      const canDrill = !isPctKey(row.key) && !['other_income','depreciation','warehouse_rental','warehouse_salaries','prof_fees_lp','opex_ex_prof_lp'].includes(row.key);
      if (canDrill) tr.classList.add('drilldown-row');

      let html = `<td class="label-cell">${row.label}</td>`;
      years.forEach(yr => {
        const val = row[yr] ?? 0;
        const rev = revenueByYear[yr] || 1;
        const pctOfRev = isPctKey(row.key) ? val : (val / rev * 100);
        html += `<td class="right">${isPctKey(row.key) ? fmtPct(val) : fmt(val)}</td>`;
        html += `<td class="right" style="color:var(--text-secondary);font-size:11px">${isPctKey(row.key) ? '' : fmtPct(pctOfRev)}</td>`;
      });
      if (years.length >= 2) {
        html += `<td class="right">${fmtChange(row.abs_change)}</td>`;
        html += `<td class="right">${varBadge(row.pct_change, isPctKey(row.key), isCostKey(row.key))}</td>`;
      }
      html += '</tr>';
      tr.innerHTML = html;

      // Drill-down detail row (initially hidden)
      const detailTr = document.createElement('tr');
      detailTr.classList.add('drilldown-detail');
      const colCount = 1 + years.length * 2 + (years.length >= 2 ? 2 : 0);
      detailTr.innerHTML = `<td colspan="${colCount}"><div class="drilldown-inner" id="drill-${row.key}"></div></td>`;

      if (canDrill) {
        tr.addEventListener('click', async () => {
          const isOpen = detailTr.classList.contains('open');
          // Close all other open detail rows
          body.querySelectorAll('.drilldown-detail.open').forEach(el => {
            el.classList.remove('open');
            el.previousElementSibling?.classList.remove('expanded');
          });
          if (!isOpen) {
            tr.classList.add('expanded');
            detailTr.classList.add('open');
            const inner = document.getElementById(`drill-${row.key}`);
            if (inner && inner.dataset.loaded !== 'true') {
              if (row.key === 'other_expenses' && otherExpensesDetail) {
                // Use pre-loaded detail — no API call needed
                const detail = otherExpensesDetail[String(currentYear)] || [];
                renderDrilldownAccounts(inner, detail, currentYear, row.key, onTransactions);
              } else {
                inner.innerHTML = '<em style="color:var(--text-secondary);font-size:12px">Loading…</em>';
                const accountRows = await onDrilldown(row.key, currentYear);
                renderDrilldownAccounts(inner, accountRows, currentYear, row.key, onTransactions);
              }
              inner.dataset.loaded = 'true';
            }
          } else {
            tr.classList.remove('expanded');
          }
        });
      }

      body.appendChild(tr);
      body.appendChild(detailTr);
    });
  }

  function renderDrilldownAccounts(container, accountRows, year, pnlKey, onTransactions) {
    if (!accountRows || !accountRows.length) {
      container.innerHTML = '<em style="color:var(--text-secondary);font-size:12px">No account detail available.</em>';
      return;
    }
    let html = `<table>
      <thead><tr>
        <th>Account</th>
        <th class="right">Amount</th>
        <th class="right">% of Category</th>
      </tr></thead>
      <tbody>`;
    const total = accountRows.reduce((s, r) => s + Math.abs(r.amount), 0) || 1;
    accountRows.forEach((r, i) => {
      const pct = (Math.abs(r.amount) / total * 100).toFixed(1);
      html += `<tr class="drilldown-row" id="acct-row-${pnlKey}-${i}" style="cursor:pointer">
        <td class="label-cell">${r.display_label}</td>
        <td class="right">${fmt(r.amount)}</td>
        <td class="right">${pct}%</td>
      </tr>
      <tr class="drilldown-detail" id="txn-detail-${pnlKey}-${i}">
        <td colspan="3"><div class="drilldown-inner" id="txn-inner-${pnlKey}-${i}"></div></td>
      </tr>`;
    });
    html += '</tbody></table>';
    container.innerHTML = html;

    // Bind transaction drill-down
    accountRows.forEach((r, i) => {
      const acctRow = document.getElementById(`acct-row-${pnlKey}-${i}`);
      const txnDetail = document.getElementById(`txn-detail-${pnlKey}-${i}`);
      if (!acctRow || !txnDetail) return;
      acctRow.addEventListener('click', async () => {
        const isOpen = txnDetail.classList.contains('open');
        container.querySelectorAll('.drilldown-detail.open').forEach(el => {
          el.classList.remove('open');
          el.previousElementSibling?.classList.remove('expanded');
        });
        if (!isOpen) {
          acctRow.classList.add('expanded');
          txnDetail.classList.add('open');
          const inner = document.getElementById(`txn-inner-${pnlKey}-${i}`);
          if (inner && inner.dataset.loaded !== 'true') {
            inner.innerHTML = '<em style="font-size:12px;color:var(--text-secondary)">Loading transactions…</em>';
            const txns = await onTransactions(r.display_label, year);
            renderTransactions(inner, txns);
            inner.dataset.loaded = 'true';
          }
        } else {
          acctRow.classList.remove('expanded');
        }
      });
    });
  }

  function renderTransactions(container, txns) {
    if (!txns || !txns.length) {
      container.innerHTML = '<em style="font-size:12px;color:var(--text-secondary)">No transactions found.</em>';
      return;
    }
    let html = `<table>
      <thead><tr>
        <th>Date</th><th>Type</th><th>Name</th><th>Memo</th><th class="right">Amount</th>
      </tr></thead><tbody>`;
    txns.forEach(t => {
      html += `<tr>
        <td>${t.date}</td>
        <td>${t.type}</td>
        <td>${t.name || ''}</td>
        <td>${t.memo || ''}</td>
        <td class="right">${fmt(t.amount)}</td>
      </tr>`;
    });
    html += '</tbody></table>';
    container.innerHTML = html;
  }

  /**
   * Generic multi-year table with optional YoY variance columns.
   * rows: [{display_label, amount, pct_of_revenue, [prior_amount, abs_change, pct_change, color]}, ...]
   */
  function renderDetailTable(headEl, bodyEl, rows, years, options = {}) {
    const { isCost = true, showPctOfRev = true } = options;
    let hHtml = '<tr><th>Line Item</th>';
    years.forEach(yr => {
      hHtml += `<th class="right">${yr}</th>`;
      if (showPctOfRev) hHtml += `<th class="right">% of Rev</th>`;
    });
    if (years.length >= 2) {
      hHtml += '<th class="right">Change $</th>';
      hHtml += '<th class="right">Change %</th>';
    }
    hHtml += '</tr>';
    headEl.innerHTML = hHtml;

    bodyEl.innerHTML = '';
    rows.forEach(row => {
      const tr = document.createElement('tr');
      let html = `<td class="label-cell">${row.display_label}</td>`;

      // Current year
      html += `<td class="right">${fmt(row.amount)}</td>`;
      if (showPctOfRev) html += `<td class="right" style="color:var(--text-secondary);font-size:11px">${fmtPct(row.pct_of_revenue)}</td>`;

      // Prior year (if available)
      if (years.length >= 2 && row.prior_amount != null) {
        html += `<td class="right">${fmt(row.prior_amount)}</td>`;
        if (showPctOfRev) html += `<td class="right"></td>`;
      } else if (years.length >= 2) {
        html += `<td class="right">—</td>`;
        if (showPctOfRev) html += `<td class="right"></td>`;
      }

      if (years.length >= 2) {
        const colorCls = row.color === 'green' ? 'var-green'
                       : row.color === 'red'   ? 'var-red'
                       : row.color === 'yellow'? 'var-yellow' : '';
        html += `<td class="right ${colorCls}">${fmtChange(row.abs_change)}</td>`;
        html += `<td class="right">${varBadge(row.pct_change, false, isCost)}</td>`;
      }

      tr.innerHTML = html;
      bodyEl.appendChild(tr);
    });
  }

  return {
    renderPnlTable,
    renderDetailTable,
    renderTransactions,
    varBadge,
    fmt,
    fmtPct,
    fmtChange,
  };
})();
