/**
 * partnerDistribution.js — Partner Distribution report
 * TMS partner compensation and profit distribution table.
 */
const PartnerDistributionPage = (() => {
  let _pnlData = null;
  let _distData = null;
  const fmt = Charts.fmt;

  async function load() {
    MonthFilter.render('mfPartnerDist', () => { load(); });
    const container = document.getElementById('partnerDistributionContent');
    if (!container) return;
    container.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading Partner Distribution data...</div>';
    window.App.showSpinner();
    try {
      const [pnlRes, distRes] = await Promise.all([
        API.getPnl(null, MonthFilter.getSelected('mfPartnerDist')).catch(() => null),
        API.getPartnerDistributions().catch(() => null),
      ]);
      _pnlData = (pnlRes && !pnlRes.error) ? pnlRes : null;
      _distData = (distRes && !distRes.error) ? distRes : null;
    } catch (_) {}
    finally { window.App.hideSpinner(); }
    _render();
  }

  function _getRow(key) {
    if (!_pnlData || !_pnlData.rows) return null;
    return _pnlData.rows.find(r => r.key === key);
  }

  function _val(row, yr) {
    return row ? (parseFloat(row[String(yr)]) || 0) : 0;
  }

  function _distVal(partner, yr) {
    if (!_distData || !_distData.by_year) return 0;
    const yd = _distData.by_year[String(yr)];
    return yd ? (parseFloat(yd[partner]) || 0) : 0;
  }

  function _render() {
    const container = document.getElementById('partnerDistributionContent');
    if (!container) return;

    if (!_pnlData || !_pnlData.years || !_pnlData.years.length) {
      container.innerHTML = `<div class="empty-state"><div class="empty-state-icon">🤝</div>
        <div class="empty-state-title">No P&L Data Available</div>
        <div class="empty-state-desc">Upload QuickBooks CSV files to generate the Partner Distribution report.</div></div>`;
      return;
    }

    const years = _pnlData.years.filter(y => y >= 2023 && y <= 2026);
    const revRow = _getRow('revenue');
    const niRow = _getRow('net_income');
    const pfRow = _getRow('prof_fees_lp');
    const icRow = _getRow('insurance_claims');

    const lines = [];

    const addLine = (label, getVal, opts = {}) => {
      lines.push({ label, getVal, ...opts });
    };

    const addTitle = (label) => {
      lines.push({ label, isTitle: true });
    };

    // 1. Revenue
    addLine('Revenue', yr => _val(revRow, yr), { bold: true });

    // 2. Net Profit
    addLine('Net Profit', yr => _val(niRow, yr), { bold: true });

    // 3. Professional Fees LP
    addLine('Professional Fees LP', yr => _val(pfRow, yr));

    // 4. Future Insurance Claims
    addLine('Future Insurance Claims', yr => _val(icRow, yr));

    // 5. Net Income w/o Prof Fees LP & Future Insurance Claims
    const netExPartner = yr => _val(niRow, yr) + _val(pfRow, yr) + _val(icRow, yr);
    addLine('Net Income w/o Professional Fees LP & Future Insurance Claims', netExPartner, { bold: true, separator: true });

    // 6. Managing Partners Compensation
    addTitle('Managers Compensation');

    // 7. General Manager 2.5%
    const gp = yr => netExPartner(yr) * 0.025;
    addLine('General Manager 2.5%', gp, { indent: true });

    // 8. Operations Director 1%
    const od = yr => netExPartner(yr) * 0.01;
    addLine('Operations Director 1%', od, { indent: true });

    // 9. Managers Compensation Total
    const mgrsTotal = yr => gp(yr) + od(yr);
    addLine('Managers Compensation Total', mgrsTotal, { bold: true, indent: true });

    // 10. Net Income after Managers
    const netAfterMgrs = yr => netExPartner(yr) - mgrsTotal(yr);
    addLine('Net Income w/o Professional Fees LP, Future Insurance Claims & Managers Compensation', netAfterMgrs, { bold: true, separator: true });

    // 11. Professional Fees
    addTitle('Professional Fees');

    // 12. Partner 1 — Hector Quintanar 90%
    const p1 = yr => netAfterMgrs(yr) * 0.90;
    addLine('Partner 1 — Hector Quintanar 90%', p1, { indent: true });

    // 13. Partner 2 — Grupo Escalante 10%
    const p2 = yr => netAfterMgrs(yr) * 0.10;
    addLine('Partner 2 — Grupo Escalante 10%', p2, { indent: true });

    // 14. Minus Distributions Paid
    addTitle('Minus Distributions Paid');

    // 15. Hector Quintanar — paid distributions (QHE Logistics)
    const hqPaid = yr => _distVal('qhe_logistics', yr);
    addLine('Hector Quintanar — Professional Services paid to QHE Logistics', hqPaid, { indent: true });

    // 16. Grupo Escalante — paid distributions (On Time Forwarding / Gabriel Escalante / Grupo Escalante)
    const gePaid = yr => _distVal('grupo_escalante', yr);
    addLine('Grupo Escalante — Professional Services paid to On Time Forwarding / Gabriel Escalante / Grupo Escalante', gePaid, { indent: true });

    // 17. Net Profit after Distributions
    const netAfterDist = yr => netAfterMgrs(yr) - hqPaid(yr) - gePaid(yr);
    addLine('Net Profit after Distributions', netAfterDist, { bold: true, separator: true });

    // Render
    let html = '';
    html += `<div class="table-card"><div class="table-header"><div class="table-header-title">🤝 TMS — Partner Distribution</div></div>`;
    html += `<div class="table-wrap" style="overflow-x:auto"><table>`;
    html += `<thead><tr><th style="text-align:left;min-width:400px;background:#1B3A5C;color:#fff;font-size:13px;font-weight:700;padding:10px 12px">Description</th>`;
    years.forEach(yr => {
      html += `<th style="text-align:right;min-width:130px;background:#1B3A5C;color:#fff;font-size:13px;font-weight:700;padding:10px 8px">${yr}</th>`;
    });
    html += `</tr></thead><tbody>`;

    lines.forEach(line => {
      if (line.isTitle) {
        html += `<tr><td colspan="${1 + years.length}" style="padding:14px 12px 6px;font-size:14px;font-weight:800;color:#1B3A5C;background:#F0F4F8;border-top:2px solid #CBD5E1">${line.label}</td></tr>`;
        return;
      }
      const bg = line.separator ? 'background:#F8FAFC;' : '';
      const fw = line.bold ? 'font-weight:700;' : '';
      const pl = line.indent ? 'padding-left:28px;' : 'padding-left:12px;';
      html += `<tr style="${bg}${line.separator ? 'border-top:2px solid #374151;' : ''}">`;
      html += `<td style="${fw}${pl}padding:8px 12px;font-size:12px;color:#1E293B">${line.label}</td>`;
      years.forEach(yr => {
        const v = line.getVal(yr);
        const color = v < 0 ? 'color:#DC2626;' : '';
        html += `<td style="text-align:right;padding:8px 12px;font-size:12px;${fw}${color}">${fmt(v)}</td>`;
      });
      html += `</tr>`;
    });

    html += `</tbody></table></div></div>`;
    container.innerHTML = html;
  }

  return { load };
})();

window.PartnerDistributionPage = PartnerDistributionPage;
