/**
 * main.js — App initialization, navigation, upload orchestration.
 */
const App = (() => {
  let _currentPage = 'overviewMain';
  let _dataLoaded  = false;
  const PAGE_MODULES = {
    overviewMain: OverviewMainPage,
    strategic: StrategicPage,
    pnlMain:  PnlMainPage,
    salesBreakdown: SalesBreakdownPage,
    cogs:     CogsPage,
    opex:     OpexPage,
    arAnalysis: ArAnalysisPage,
    daysToInvoice: DaysToInvoicePage,
    businessVolumes: BusinessVolumesPage,
    lobVolumes: LobVolumesPage,
    otrLoads: OtrLoadsPage,
    customerVolumes: CustomerVolumesPage,
    partnerDistribution: PartnerDistributionPage,
    fpOverview: FpOverviewPage,
    fpPnl: FpPnlPage,
    fpSales: FpSalesPage,
    fpCogs: FpCogsPage,
    fpOpex: FpOpexPage,
    fpAr: FpArPage,
    fpDaysToInvoice: FpDaysToInvoicePage,
    assetManagement: AssetManagementPage,
    nomina:    NominaPage,
    payroll:   PayrollPage,
    lobFinancials: LobFinancialsPage,
    contracts: ContractsPage,
    insurance: InsurancePage,
    employees: EmployeesPage,
    contractors: ContractorsPage,
    performance: PerformancePage,
    company:   CompanyPage,
    generalDashboard: GeneralDashboardPage,
    allocation: AllocationPage,
    costAllocation: CostAllocationPage,
    settings:  SettingsPage,
    users:     UsersPage,
    auditLog:  AuditLogPage,
    compliance: CompliancePage,
    oshaCompliance: OshaCompliancePage,
    fdaCompliance: FdaCompliancePage,
    fiveSCompliance: FiveSCompliancePage,
    employeesNew: EmployeesNewPage,
    pto: PtoPage,
    newEmployee: NewEmployeePage,
    orgChart: OrgChartPage,
    employeeTermination: EmployeeTerminationPage,
    minorityReport: MinorityReportPage,
    roundRockWhPnl: typeof RoundRockWhPnlPage !== 'undefined' ? RoundRockWhPnlPage : null,
    trafficOtrPnl:  typeof TrafficOtrPnlPage  !== 'undefined' ? TrafficOtrPnlPage  : null,
    taxReturns: TaxReturnsPage,
    monthEndClosing: MonthEndClosingPage,
    balanceSheet: BalanceSheetPage,
    bodPresentations: BodPresentationsPage,
    ordenesCompra: typeof OrdenesCompraPage !== 'undefined' ? OrdenesCompraPage : null,
    vendors: typeof VendorsPage !== 'undefined' ? VendorsPage : null,
  };

  // ─── Navigation ───────────────────────────────────────────────────────────

  function navigate(pageId) {
    if (!PAGE_MODULES[pageId]) return;
    _currentPage = pageId;

    // Update nav highlight
    document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
    const navEl = document.getElementById(`nav-${pageId}`);
    if (navEl) {
      navEl.classList.add('active');
      // Auto-expand parent subgroup if collapsed
      var sub = navEl.closest('.nav-subgroup');
      if (sub && !sub.classList.contains('open')) {
        sub.classList.add('open');
        var sh = sub.previousElementSibling;
        if (sh) { var sa = sh.querySelector('.sub-arrow'); if (sa) sa.textContent = '\u25BE'; }
      }
      // Auto-expand parent nav-group if collapsed
      var grp = navEl.closest('.nav-group');
      if (grp && !grp.classList.contains('open')) {
        grp.classList.add('open');
        var hdr = grp.previousElementSibling;
        if (hdr) { var a = hdr.querySelector('.sec-arrow'); if (a) a.textContent = '\u25BE'; }
      }
    }

    // Show/hide pages
    document.querySelectorAll('.page').forEach(el => el.classList.remove('active'));
    const page = document.getElementById(`page-${pageId}`);
    if (page) page.classList.add('active');

    hideError();

    // Load page data if we have data
    if (_dataLoaded || pageId === 'settings' || pageId === 'contracts' || pageId === 'insurance' || pageId === 'employees' || pageId === 'contractors' || pageId === 'company' || pageId === 'users' || pageId === 'auditLog' || pageId === 'allocation' || pageId === 'costAllocation' || pageId === 'generalDashboard' || pageId === 'performance' || pageId === 'strategic' || pageId === 'nomina' || pageId === 'payroll' || pageId === 'pto' || pageId === 'lobFinancials' || pageId === 'compliance' || pageId === 'oshaCompliance' || pageId === 'fdaCompliance' || pageId === 'fiveSCompliance' || pageId === 'employeesNew' || pageId === 'salesBreakdown' || pageId === 'pnlMain' || pageId === 'overviewMain' || pageId === 'newEmployee' || pageId === 'orgChart' || pageId === 'employeeTermination' || pageId === 'businessVolumes' || pageId === 'lobVolumes' || pageId === 'customerVolumes' || pageId === 'assetManagement' || pageId === 'otrLoads' || pageId === 'minorityReport' || pageId === 'taxReturns' || pageId === 'fpOverview' || pageId === 'fpPnl' || pageId === 'fpSales' || pageId === 'fpCogs' || pageId === 'fpOpex' || pageId === 'fpAr' || pageId === 'fpDaysToInvoice' || pageId === 'monthEndClosing' || pageId === 'balanceSheet' || pageId === 'bodPresentations' || pageId === 'ordenesCompra') {
      PAGE_MODULES[pageId].load();
    }
  }

  // ─── File upload ──────────────────────────────────────────────────────────

  async function openFileDialog() {
    const paths = await API.openFileDialog();
    if (!paths || paths.length === 0) return;
    await uploadFiles(paths);
  }

  async function uploadFiles(paths) {
    showSpinner();
    hideError();
    try {
      const result = await API.uploadFiles(paths);
      if (result.errors && result.errors.length > 0) {
        showError(result.errors.join('\n'));
        return;
      }
      if (!result.years_loaded || result.years_loaded.length === 0) {
        showError('No data could be loaded from the selected files.');
        return;
      }
      _dataLoaded = true;
      updateDataStatus(result);
      updateUnmappedBadge(result.unmapped_accounts || []);

      if (result.overwritten && result.overwritten_years && result.overwritten_years.length > 0) {
        showWarning(`⚠ Overwrote existing data for ${result.overwritten_years.join(', ')}`);
      }

      // Reload current page
      if (PAGE_MODULES[_currentPage]) {
        PAGE_MODULES[_currentPage].load();
      }
    } catch (e) {
      showError('Upload failed: ' + e.message);
    } finally {
      hideSpinner();
    }
  }

  function updateDataStatus(result) {
    const statusEl = document.getElementById('dataStatus');
    const rowsEl   = document.getElementById('dataStatusRows');
    if (!statusEl || !rowsEl) return;
    statusEl.style.display = '';
    rowsEl.innerHTML = result.years_loaded.map(yr => `
      <div class="data-year">
        <span class="data-year-label"><span class="year-dot"></span>${yr}</span>
        <span class="data-year-count">${Number(result.row_counts[yr] || 0).toLocaleString()} rows</span>
      </div>`
    ).join('');
  }

  function updateUnmappedBadge(unmappedAccounts) {
    const badge = document.getElementById('unmappedBadge');
    const count = document.getElementById('unmappedCount');
    if (!badge) return;
    if (unmappedAccounts.length > 0) {
      badge.classList.add('visible');
      if (count) count.textContent = unmappedAccounts.length;
    } else {
      badge.classList.remove('visible');
    }
  }

  // ─── Spinner ──────────────────────────────────────────────────────────────

  function showSpinner() {
    const el = document.getElementById('spinnerOverlay');
    if (el) el.classList.add('active');
  }

  function hideSpinner() {
    const el = document.getElementById('spinnerOverlay');
    if (el) el.classList.remove('active');
  }

  // ─── Error banner ─────────────────────────────────────────────────────────

  function showError(msg) {
    const banner = document.getElementById('errorBanner');
    const text   = document.getElementById('errorText');
    if (!banner) return;
    if (text) text.textContent = msg;
    banner.classList.add('visible');
    banner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function hideError() {
    const el = document.getElementById('errorBanner');
    if (el) el.classList.remove('visible');
  }

  // ─── Toast ────────────────────────────────────────────────────────────────

  let _toastTimer;
  function showToast(msg) {
    _toast(msg, '#22C55E');
  }

  function showWarning(msg) {
    _toast(msg, '#F59E0B', 4000);
  }

  function _toast(msg, color, duration = 2500) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.style.background = color;
    el.classList.add('visible');
    clearTimeout(_toastTimer);
    _toastTimer = setTimeout(() => el.classList.remove('visible'), duration);
  }

  // ─── Confirm modal (reset) ────────────────────────────────────────────────

  function confirmReset() {
    const modal = document.getElementById('confirmModal');
    const title = document.getElementById('modalTitle');
    const body  = document.getElementById('modalBody');
    const btn   = document.getElementById('modalConfirmBtn');
    if (!modal) return;
    if (title) title.textContent = 'Reset to Defaults';
    if (body)  body.textContent  = 'This will overwrite all your custom mappings and thresholds with the original defaults. This cannot be undone.';
    if (btn)   btn.onclick = async () => {
      closeModal();
      showSpinner();
      try {
        const result = await API.resetToDefaults();
        if (result.success) {
          showToast('Settings reset to defaults');
          SettingsPage.load();
        } else {
          showError(result.error || 'Reset failed');
        }
      } finally {
        hideSpinner();
      }
    };
    modal.classList.add('active');
  }

  function closeModal() {
    const el = document.getElementById('confirmModal');
    if (el) el.classList.remove('active');
  }

  // ─── CSV export ───────────────────────────────────────────────────────────

  async function exportCSV(tableId) {
    showSpinner();
    try {
      const result = await API.exportTableCSV(tableId);
      if (result.success) {
        showToast(`Exported to ${result.path.split('/').pop()}`);
      } else if (result.error !== 'Cancelled') {
        showError(result.error || 'Export failed');
      }
    } finally {
      hideSpinner();
    }
  }

  // ─── Keyboard nav ─────────────────────────────────────────────────────────

  function _initKeyboard() {
    document.querySelectorAll('.nav-item').forEach(el => {
      el.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') e.target.click();
      });
    });
  }

  // ─── Init ─────────────────────────────────────────────────────────────────

  function init() {
    _initKeyboard();
    // Start on company profile with all sections collapsed
    navigate('company');
  }

  async function logout() {
    // Desktop pywebview app — "log out" closes the app window.
    // Close via the Python side for a clean exit (pywebview on
    // macOS 25 has been unreliable with window.location.reload
    // and window.close). No confirm dialog because confirm()
    // behaviour is also version-dependent.
    try {
      await API.closeApp();
    } catch (e) {
      // If the bridge call failed, fall back to the best we can
      // do from the browser side.
      try { window.close(); } catch (_) {}
    }
  }

  // Expose on window for inline onclick handlers
  return {
    init, navigate, openFileDialog, showSpinner, hideSpinner, logout,
    showError, hideError, showToast, showWarning, confirmReset, closeModal, exportCSV,
  };
})();

window.App = App;

// ─── Global Error Logger ──────────────────────────────────────────────
window.onerror = function(message, source, lineno, colno, error) {
  console.error('Runtime error:', message, source, lineno, colno, error);
  try {
    API.logError({
      message: String(message),
      source: String(source || '').split('/').pop(),
      lineno: lineno || '',
      colno: colno || '',
      stack: error && error.stack ? error.stack : '',
      page: window.App && window.App._currentPage || '',
    });
  } catch(_) {}
};
window.addEventListener('unhandledrejection', function(event) {
  console.error('Unhandled promise rejection:', event.reason);
  try {
    API.logError({
      message: 'Unhandled Promise: ' + String(event.reason && event.reason.message || event.reason),
      source: 'promise',
      stack: event.reason && event.reason.stack ? event.reason.stack : '',
      page: window.App && window.App._currentPage || '',
    });
  } catch(_) {}
});

// Bootstrap after DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', App.init);
} else {
  App.init();
}
