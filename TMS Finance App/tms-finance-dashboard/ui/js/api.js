/**
 * api.js — Thin async wrapper around the pywebview JS bridge.
 *
 * Desktop only. Calls go through window.pywebview.api.* after the
 * `pywebviewready` event fires — OR immediately if the bridge is
 * already attached (which happens on a window.location.reload(),
 * because pywebview keeps the bridge attached but doesn't re-fire
 * the event).
 */
const API = (() => {
  let _ready = !!(window.pywebview && window.pywebview.api);
  let _queue = [];

  window.addEventListener('pywebviewready', () => {
    _ready = true;
    _queue.forEach(fn => fn());
    _queue = [];
  });

  // Belt-and-suspenders: poll briefly in case the bridge attaches
  // after this script runs but before the event fires (which can
  // happen on a reload where the event is never fired at all).
  if (!_ready) {
    const _readyTimer = setInterval(() => {
      if (window.pywebview && window.pywebview.api) {
        _ready = true;
        _queue.forEach(fn => fn());
        _queue = [];
        clearInterval(_readyTimer);
      }
    }, 100);
  }

  function _bridgeCall(method, args) {
    return new Promise((resolve, reject) => {
      if (!window.pywebview || !window.pywebview.api) {
        reject(new Error('pywebview API not available'));
        return;
      }
      window.pywebview.api[method](...args)
        .then(resolve)
        .catch(reject);
    });
  }

  function _call(method, ...args) {
    return new Promise((resolve, reject) => {
      const invoke = () =>
        _bridgeCall(method, args).then(resolve).catch(reject);
      if (_ready) invoke();
      else _queue.push(invoke);
    });
  }

  return {
    // Desktop has no session concept — kept for API compatibility with
    // page modules that still call these.
    getCurrentUser:          () => Promise.resolve(null),
    logout:                  () => Promise.resolve(),
    isWebMode:               () => false,

    openFileDialog:          ()              => _call('open_file_dialog'),
    closeApp:                ()              => _call('close_app'),
    uploadFiles:             (paths)         => _call('upload_files', paths),
    getLoadedYears:          ()              => _call('get_loaded_years'),
    getOverview:             (yr, mo, qtr)   => _call('get_overview', yr || null, mo || null, qtr || null),
    getPnl:                  (years, months) => _call('get_pnl', years || null, months || null),
    getPnlAccountDetail:     (cat, year)     => _call('get_pnl_account_detail', cat, year),
    getTransactionsForLabel: (label, year)   => _call('get_transactions_for_label', label, year),
    getSales:                (months)        => _call('get_sales', months || null),
    getSalesTransactions:    (group, year)   => _call('get_sales_transactions', group, year),
    loadLobFile:             (path)          => _call('load_lob_file', path),
    getSalesLob:             (months)        => _call('get_sales_lob', months || null),
    getCustomersBySubLob:    (year)          => _call('get_customers_by_sub_lob', year || null),
    getCogs:                 (months)        => _call('get_cogs', months || null),
    getOpex:                 (months)        => _call('get_opex', months || null),
    getPayroll:              ()              => _call('get_payroll'),
    getPayrollByLocation:    ()              => _call('get_payroll_by_location'),
    getPayrollRevenueRatio:  ()              => _call('get_payroll_revenue_ratio'),
    getLandstarPayroll:      ()              => _call('get_landstar_payroll'),
    getTmsEmployeeList:      ()              => _call('get_tms_employee_list'),
    saveTmsEmployeeOverride: (name, field, val) => _call('save_tms_employee_override', name, field, val),
    uploadPayroll:           ()              => _call('upload_payroll'),
    uploadContractorPayments:()              => _call('upload_contractor_payments'),
    getContractorPayments:   ()              => _call('get_contractor_payments'),
    getSalaries:             ()              => _call('get_salaries'),
    getOpexTransactions:     (label, year)   => _call('get_opex_transactions', label, year),
    getAccountMapping:       ()              => _call('get_account_mapping'),
    saveAccountMapping:      (mapping)       => _call('save_account_mapping', mapping),
    getClassMapping:         ()              => _call('get_class_mapping'),
    saveClassMapping:        (mapping)       => _call('save_class_mapping', mapping),
    getThresholds:           ()              => _call('get_thresholds'),
    saveThresholds:          (t)             => _call('save_thresholds', t),
    resetToDefaults:         ()              => _call('reset_to_defaults'),
    getUnmappedItems:        ()              => _call('get_unmapped_items'),
    suggestCategory:         (name)          => _call('suggest_category', name),
    exportTableCSV:          (tableId)       => _call('export_table_csv', tableId),
    exportExcel:             (sheets, name)  => _call('export_excel', sheets, name),
    getContracts:            ()              => _call('get_contracts'),
    saveContract:            (contract)      => _call('save_contract', contract),
    deleteContract:          (id)            => _call('delete_contract', id),
    uploadContractDoc:       (id)            => _call('upload_contract_doc', id),
    deleteContractDoc:       (id, filename)  => _call('delete_contract_doc', id, filename),
    openContractDocument:    (path)          => _call('open_contract_document', path),
    getCompany:              ()              => _call('get_company'),
    saveCompany:             (data)          => _call('save_company', data),
    uploadCompanyDoc:        (entityId)      => _call('upload_company_doc', entityId),
    deleteCompanyDoc:        (entityId, filename) => _call('delete_company_doc', entityId, filename),
    getInsurance:            ()              => _call('get_insurance'),
    saveInsuranceItem:       (item)          => _call('save_insurance_item', item),
    deleteInsuranceItem:     (id)            => _call('delete_insurance_item', id),
    uploadInsuranceDoc:      (id)            => _call('upload_insurance_doc', id),
    deleteInsuranceDoc:      (id, filename)  => _call('delete_insurance_doc', id, filename),
    openInsuranceDoc:        (path)          => _call('open_insurance_doc', path),
    getEmployees:            ()              => _call('get_employees'),
    saveEmployee:            (emp)           => _call('save_employee', emp),
    deleteEmployee:          (id)            => _call('delete_employee', id),
    uploadEmployeeDoc:       (empId, reqId)  => _call('upload_employee_doc', empId, reqId),
    openEmployeeDoc:         (path)          => _call('open_employee_doc', path),
    deleteEmployeeDoc:       (empId, reqId, filename) => _call('delete_employee_doc', empId, reqId, filename),
    uploadMexEmpDoc:         (empId, reqId)  => _call('upload_mex_emp_doc', empId, reqId),
    deleteMexEmpDoc:         (empId, reqId, filename) => _call('delete_mex_emp_doc', empId, reqId, filename),
    getContractors:          ()              => _call('get_contractors'),
    saveContractor:          (c)             => _call('save_contractor', c),
    deleteContractor:        (id)            => _call('delete_contractor', id),
    getUsers:                ()              => _call('get_users'),
    saveUser:                (user)          => _call('save_user', user),
    deleteUser:              (id)            => _call('delete_user', id),
    getAuditLog:             (filters)       => _call('get_audit_log',
                                                       filters && filters.start_date || null,
                                                       filters && filters.end_date   || null,
                                                       filters && filters.user_email || null,
                                                       filters && filters.operation  || null,
                                                       filters && filters.table_name || null,
                                                       filters && filters.limit      || 500,
                                                       filters && filters.offset     || 0),
    getAuditLogFacets:       ()              => _call('get_audit_log_facets'),
    exportAuditLogCsv:       (filters)       => _call('export_audit_log_csv',
                                                       filters && filters.start_date || null,
                                                       filters && filters.end_date   || null,
                                                       filters && filters.user_email || null,
                                                       filters && filters.operation  || null,
                                                       filters && filters.table_name || null),
    getAllocationStructure:   ()              => _call('get_allocation_structure'),
    getAllocations:           ()              => _call('get_allocations'),
    saveAllocations:         (data)          => _call('save_allocations', data),
    getPayrollAllocations:   ()              => _call('get_payroll_allocations'),
    savePayrollAllocations:  (data)          => _call('save_payroll_allocations', data),
    getSubLobRevenueShares:  ()              => _call('get_sub_lob_revenue_shares'),
    getPto:                  ()              => _call('get_pto'),
    savePto:                 (data)          => _call('save_pto', data),
    getPerformance:          ()              => _call('get_performance'),
    savePerformance:         (data)          => _call('save_performance', data),
    submitSelfEvaluation:    (person, year, period, ratings, overall) => _call('submit_self_evaluation', person, year, period, ratings, overall),
    approveEvaluation:       (person, year, period, ratings, overall, supName) => _call('approve_evaluation', person, year, period, ratings, overall, supName),
    resetEvaluation:         (person, year, period) => _call('reset_evaluation', person, year, period),
    getEvaluation:           (person, year, period) => _call('get_evaluation', person, year, period),
    getStrategicPlan:        ()              => _call('get_strategic_plan'),
    saveStrategicPlan:       (data)          => _call('save_strategic_plan', data),
    exportStrategicPlanImage:(dataUrl)       => _call('export_strategic_plan_image', dataUrl),
    uploadLandstarCsv:       ()              => _call('upload_landstar_csv'),
    getLandstarData:         ()              => _call('get_landstar_data'),
    getLandstarPnl:          ()              => _call('get_landstar_pnl'),
    getQheMexPnl:            ()              => _call('get_qhemex_pnl'),
    getQheMexPayroll:        ()              => _call('get_qhemex_payroll'),
    getMxnExchangeRates:     ()              => _call('get_mxn_exchange_rates'),
    saveMxnExchangeRates:    (rates)         => _call('save_mxn_exchange_rates', rates),
    // Strategic docs: category='strategic', record_id='_' (freeform —
    // the caller builds the full strategic plan JSON and saves it via
    // saveStrategicPlan). The backend only stores the bytes and returns
    // the metadata; no server-side record is updated.
    uploadStrategicDoc:      ()              => _call('upload_strategic_document'),
    openStrategicDoc:        (path)          => _call('open_strategic_document', path),
    deleteStrategicDoc:      (path)          => _call('delete_strategic_document', path),
    getCompliance:           ()              => _call('get_compliance'),
    saveCompliance:          (data)          => _call('save_compliance', data),
    // Compliance docs: category='compliance', record_id=<catId>,
    // sub_id=<proc_idx>_<lang>. Caller persists the path via saveCompliance.
    uploadComplianceDoc:     (catId, idx, lang) => _call('upload_compliance_document', catId, idx, lang),
    deleteComplianceDoc:     (path)          => _call('delete_compliance_document', path),
    openComplianceDoc:       (path)          => _call('open_compliance_document', path),
    // CTPAT test docs: category='ctpat_test', record_id=<msc_ref>, sub_id=<test_idx>
    uploadCtpatTestDoc:      (ref, idx)      => _call('upload_ctpat_test_doc', ref, idx),
    bulkImportCtpatProcedures: ()            => _call('bulk_import_ctpat_procedures', null),
    bulkImportOeaProcedures:   ()            => _call('bulk_import_oea_procedures', null),
    getNewHires:             ()              => _call('get_new_hires'),
    saveNewHire:             (hire)          => _call('save_new_hire', hire),
    deleteNewHire:           (id)            => _call('delete_new_hire', id),
    getTerminations:         ()              => _call('get_terminations'),
    saveTermination:         (rec)           => _call('save_termination', rec),
    deleteTermination:       (id)            => _call('delete_termination', id),
    uploadTerminationDoc:    (recId, taskId) => _call('upload_termination_doc', recId, taskId),
    openTerminationDoc:      (path)          => _call('open_termination_doc', path),
    deleteTerminationDoc:    (recId, taskId, filename) => _call('delete_termination_doc', recId, taskId, filename),
    uploadNewHireDoc:        (hireId, taskId) => _call('upload_new_hire_doc', hireId, taskId),
    openNewHireDoc:          (path)           => _call('open_new_hire_doc', path),
    deleteNewHireDoc:        (hireId, taskId, filename) => _call('delete_new_hire_doc', hireId, taskId, filename),
    open_mailto:             (to, subj, body) => _call('open_mailto', to, subj, body),
    getArInvoices:           ()              => _call('get_ar_invoices'),
    saveArInvoices:          (invoices)      => _call('save_ar_invoices', invoices),
    // Purchase Orders / Vendors
    getApplicants:           ()              => _call('get_applicants'),
    getVendors:              ()              => _call('get_vendors'),
    getVendor:               (id)            => _call('get_vendor', id),
    saveVendor:              (data)          => _call('save_vendor', data),
    deleteVendor:            (id)            => _call('delete_vendor', id),
    uploadVendorDoc:         (id)            => _call('upload_vendor_doc', id),
    deleteVendorDoc:         (id, filename)  => _call('delete_vendor_doc', id, filename),
    openVendorDoc:           (path)          => _call('open_vendor_doc', path),
    importVendorsFromApCsv:  ()              => _call('import_vendors_from_ap_csv'),
    // Ordenes de Compra
    getOrdenesCompra:        (est)           => _call('get_ordenes_compra', est || null),
    getOrdenCompra:          (id)            => _call('get_orden_compra', id),
    saveOrdenCompra:         (data)          => _call('save_orden_compra', data),
    enviarOrdenCompra:       (id)            => _call('enviar_orden_compra', id),
    aprobarOrdenGerente:     (id, n, notas)  => _call('aprobar_orden_gerente', id, n, notas || ''),
    aprobarOrdenDirector:    (id, n, notas)  => _call('aprobar_orden_director', id, n, notas || ''),
    rechazarOrden:           (id, n, motivo) => _call('rechazar_orden', id, n, motivo),
    marcarOrdenEjecutada:    (id)            => _call('marcar_orden_ejecutada', id),
    cancelarOrden:           (id)            => _call('cancelar_orden', id),
    deleteOrdenCompra:       (id)            => _call('delete_orden_compra', id),
    generarPdfOc:            (id)            => _call('generar_pdf_oc', id),
    abrirPdfOc:              (path)          => _call('abrir_pdf_oc', path),
    logError:                (err)           => _call('log_error', err),
    getErrorLog:             ()              => _call('get_error_log'),
    clearErrorLog:           ()              => _call('clear_error_log'),
    getArFromTransactions:   ()              => _call('get_ar_from_transactions'),
    getArCsv:                ()              => _call('get_ar_csv'),
    getDaysToPay:            ()              => _call('get_days_to_pay'),
    getAgingReport:          ()              => _call('get_aging_report'),
    getQheMexAr:             ()              => _call('get_qhemex_ar'),
    getLandstarLosses:       ()              => _call('get_landstar_losses'),
    getDaysToInvoice:        ()              => _call('get_days_to_invoice'),
    getBusinessVolumes:      (months)        => _call('get_business_volumes', months || null),
    getLobVolumes:           (classes, months) => _call('get_lob_volumes', classes || null, months || null),
    getOtrLoads:             (classes, months) => _call('get_otr_loads', classes || null, months || null),
    getBudgetProjections:    ()              => _call('get_budget_projections'),
    getAssets:               ()              => _call('get_assets'),
    saveAsset:               (asset)         => _call('save_asset', asset),
    deleteAsset:             (id)            => _call('delete_asset', id),
    uploadAssetDoc:          (id)            => _call('upload_asset_doc', id),
    deleteAssetDoc:          (id, idx)       => _call('delete_asset_doc', id, idx),
    openAssetDoc:            (path)          => _call('open_asset_doc', path),
    getPartnerDistributions: ()              => _call('get_partner_distributions'),
    getLobRules:             ()              => _call('get_lob_rules'),
    saveLobRules:            (data)          => _call('save_lob_rules', data),
    getTaxReturns:           ()              => _call('get_tax_returns'),
    saveTaxReturn:           (entry)         => _call('save_tax_return', entry),
    deleteTaxReturn:         (company, id)   => _call('delete_tax_return', company, id),
    // Tax return docs: sub_id=<company>, record_id=<entry id>
    uploadTaxReturnDoc:      (company, id)   => _call('upload_tax_return_doc', company, id),
    deleteTaxReturnDoc:      (company, id, f) => _call('delete_tax_return_doc', company, id, f),
    openTaxReturnDoc:        (path)          => _call('open_tax_return_doc', path),
    getMinorityReport:       ()              => _call('get_minority_report'),
    saveMinorityEntry:       (entry)         => _call('save_minority_entry', entry),
    saveMinorityQuarter:     (data)          => _call('save_minority_quarter', data),
    deleteMinorityEntry:     (tier, vendor, year, qtr) => _call('delete_minority_entry', tier, vendor, year, qtr),
    getMinorityVendors:      ()              => _call('get_minority_vendors'),
    getMonthEndClosing:      ()              => _call('get_month_end_closing'),
    addMonthEndTask:         (task)          => _call('add_month_end_task', task),
    updateMonthEndTask:      (idx, task)     => _call('update_month_end_task', idx, task),
    deleteMonthEndTask:      (idx)           => _call('delete_month_end_task', idx),
    getMonthEndPnlComparison:(month, year)   => _call('get_month_end_pnl_comparison', month, year),
    exportMonthEndPdf:       (month, year)   => _call('export_month_end_pdf', month, year),
    getMonthEndBalanceSheet: (month, year)   => _call('get_month_end_balance_sheet', month, year),
    getMonthEndArSummary:    (month, year)   => _call('get_month_end_ar_summary', month, year),
    getMonthEndCashFlow:     (month, year)   => _call('get_month_end_cash_flow', month, year),
    getRoundRockWhPnl:       (month, year)   => _call('get_round_rock_wh_pnl', month, year),
    exportRoundRockWhPnlPdf: (imageB64, month, year) => _call('export_round_rock_wh_pnl_pdf', imageB64, month, year),
    getTrafficOtrPnl:        (month, year)   => _call('get_traffic_otr_pnl', month, year),
    getMonthEndWorkforce:    (month, year)   => _call('get_month_end_workforce', month, year),
    exportGeneralDashboardPdf: (month, year) => _call('export_general_dashboard_pdf', month, year),
    exportGeneralDashboardFullPdf: (imageB64, month, year) => _call('export_general_dashboard_full_pdf', imageB64, month, year),
    getBalanceSheet:         (years)         => _call('get_balance_sheet', years || null),
    getBodPreview:           (year)          => _call('get_bod_preview', year),
    exportBodPresentation:   (year)          => _call('export_bod_presentation', year),
    getBsOpeningBalances:    ()              => _call('get_bs_opening_balances'),
    saveBsOpeningBalances:   (data)          => _call('save_bs_opening_balances', data),
    calibrateBsOpeningBal:   (yr, vals)      => _call('calibrate_bs_opening_balances', yr, vals),
  };
})();
