/**
 * employees.js — Employee Files page module (CRUD).
 */
const EmployeesPage = (() => {
  let _employees = [];
  let _filter = 'all'; // all | active | inactive

  async function load() {
    try {
      _employees = await API.getEmployees();
    } catch { _employees = []; }
    _render();
  }

  /* ── helpers ─────────────────────────────────────────────── */
  const _fmt  = v => v || '—';
  const _fmtCurrency = v => v ? '$' + Number(v).toLocaleString() : '—';

  function _statusBadge(status) {
    const colors = {
      Active:     'background:#DCFCE7;color:#16A34A',
      Terminated: 'background:#FEE2E2;color:#DC2626',
      'On Leave': 'background:#FEF3C7;color:#D97706',
    };
    const s = status || 'Active';
    return `<span style="padding:2px 8px;border-radius:12px;font-size:11px;font-weight:600;${colors[s] || 'background:#F3F4F6;color:#6B7280'}">${s}</span>`;
  }

  function _daysUntil(dateStr) {
    if (!dateStr) return null;
    return Math.ceil((new Date(dateStr) - new Date()) / 86400000);
  }

  /* ── render ──────────────────────────────────────────────── */
  function _render() {
    const container = document.getElementById('employeesContent');
    if (!container) return;

    const filtered = _filter === 'all' ? _employees
      : _filter === 'active' ? _employees.filter(e => (e.status || 'Active') === 'Active')
      : _employees.filter(e => (e.status || 'Active') !== 'Active');

    const total   = _employees.length;
    const active  = _employees.filter(e => (e.status || 'Active') === 'Active').length;
    const onLeave = _employees.filter(e => e.status === 'On Leave').length;
    const depts   = [...new Set(_employees.flatMap(e => Array.isArray(e.department) ? e.department : (e.department ? [e.department] : [])))].length;
    const withComp = _employees.filter(e => e.annual_2025).length;
    const totalSalary = _employees.reduce((s, e) => s + (e.annual_2025 || 0), 0);
    const avgMarket = (() => {
      const w = _employees.filter(e => e.pct_of_market);
      return w.length ? (w.reduce((s, e) => s + e.pct_of_market, 0) / w.length * 100).toFixed(0) : null;
    })();

    if (total === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">👥</div>
          <div class="empty-state-title">No Employee Records</div>
          <div class="empty-state-desc">Add employee information to keep track of personnel, documents, and compliance.</div>
          <button class="empty-state-btn" onclick="window.EmployeesPage.openForm()">+ Add Employee</button>
        </div>`;
      return;
    }

    container.innerHTML = `
      <!-- KPI row -->
      <div class="kpi-row">
        <div class="kpi-card blue"><div class="kpi-label">Total Employees</div><div class="kpi-value">${total}</div></div>
        <div class="kpi-card green"><div class="kpi-label">Active</div><div class="kpi-value">${active}</div></div>
        <div class="kpi-card yellow"><div class="kpi-label">On Leave</div><div class="kpi-value">${onLeave}</div></div>
        <div class="kpi-card navy"><div class="kpi-label">Departments</div><div class="kpi-value">${depts}</div></div>
        ${totalSalary ? `<div class="kpi-card green"><div class="kpi-label">Total Salary 2025</div><div class="kpi-value">${_fmtCurrency(totalSalary)}</div></div>` : ''}
        ${avgMarket ? `<div class="kpi-card blue"><div class="kpi-label">Avg % of Market</div><div class="kpi-value">${avgMarket}%</div></div>` : ''}
      </div>

      <!-- Filter tabs -->
      <div style="display:flex;gap:8px;margin-bottom:16px">
        <button class="employees-filter-tab${_filter==='all'?' active':''}" onclick="window.EmployeesPage.setFilter('all')"
          style="padding:6px 16px;border-radius:6px;border:1px solid #D1D5DB;background:#fff;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">All (${total})</button>
        <button class="employees-filter-tab${_filter==='active'?' active':''}" onclick="window.EmployeesPage.setFilter('active')"
          style="padding:6px 16px;border-radius:6px;border:1px solid #D1D5DB;background:#fff;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">Active (${active})</button>
        <button class="employees-filter-tab${_filter==='inactive'?' active':''}" onclick="window.EmployeesPage.setFilter('inactive')"
          style="padding:6px 16px;border-radius:6px;border:1px solid #D1D5DB;background:#fff;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">Inactive (${total - active})</button>
      </div>

      <!-- Table -->
      <div class="table-card">
        <div class="table-header">
          <div class="table-header-title">Employee Records</div>
        </div>
        <div class="table-wrap">
          <table id="employeesTable">
            <thead><tr>
              <th>Name</th><th>Position</th><th>Supervisor</th><th>Level</th><th>Perf</th><th>Department</th><th>Hire Date</th><th>Status</th><th style="text-align:right">% Mkt</th><th style="text-align:center">Actions</th>
            </tr></thead>
            <tbody>
              ${filtered.map(e => {
                const perfColor = {H:'#16A34A',M:'#D97706',L:'#DC2626'};
                const perfLabel = {H:'High',M:'Mid',L:'Low'};
                const p = e.performance || '';
                const pctMkt = e.pct_of_market;
                const pctPct = pctMkt ? pctMkt * 100 : null;
                const pctColor = pctPct ? (pctPct >= 95 ? '#16A34A' : pctPct >= 80 ? '#D97706' : '#DC2626') : '';
                const supName = e.supervisor ? (_employees.find(x => x.id === e.supervisor)?.full_name || e.supervisor) : '';
                return `<tr>
                <td class="label-cell">${_fmt(e.full_name)}</td>
                <td>${_fmt(e.position)}</td>
                <td style="font-size:11px;color:#6B7280">${_fmt(supName)}</td>
                <td style="text-align:center">${e.level ? `<span style="background:#F1F5F9;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:600">${e.level}</span>` : '—'}</td>
                <td style="text-align:center">${p ? `<span style="color:${perfColor[p]||'#999'};font-weight:600">${perfLabel[p]||p}</span>` : '—'}</td>
                <td>${_fmt(Array.isArray(e.department) ? e.department.join(', ') : (e.department || ''))}</td>
                <td>${_fmt(e.hire_date)}</td>
                <td>${_statusBadge(e.status)}</td>
                <td style="text-align:right;${pctColor ? 'color:'+pctColor+';font-weight:600' : ''}">${pctPct ? pctPct.toFixed(0)+'%' : '—'}</td>
                <td style="text-align:center">
                  <button onclick="window.EmployeesPage.openForm('${e.id}')" style="background:none;border:none;cursor:pointer;font-size:14px" title="Edit">✏️</button>
                  <button onclick="window.EmployeesPage.remove('${e.id}')" style="background:none;border:none;cursor:pointer;font-size:14px;margin-left:4px" title="Delete">🗑️</button>
                </td>
              </tr>`;}).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function setFilter(f) { _filter = f; _render(); }

  /* ── form open / close ───────────────────────────────────── */
  function openForm(id) {
    const modal = document.getElementById('employeeFormModal');
    if (!modal) return;
    document.getElementById('efTitle').textContent = id ? 'Edit Employee' : 'Add Employee';

    // Clear all fields
    modal.querySelectorAll('input, select, textarea').forEach(el => {
      if (el.type === 'checkbox') el.checked = false;
      else el.value = '';
    });
    document.getElementById('efId').value = '';
    document.getElementById('efStatus').value = 'Active';
    document.getElementById('efEmploymentType').value = '';
    document.getElementById('efDepartment1').value = '';
    document.getElementById('efDepartment2').value = '';
    document.getElementById('efDepartment3').value = '';
    document.getElementById('efGender').value = '';
    document.getElementById('efPayType').value = '';
    document.getElementById('efLevel').value = '';
    document.getElementById('efPerformance').value = '';

    // Populate supervisor dropdown with active employees
    const supSelect = document.getElementById('efSupervisor');
    if (supSelect) {
      const active = _employees.filter(e => (e.status || 'Active') === 'Active').sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''));
      supSelect.innerHTML = '<option value="">— None —</option>' +
        active.filter(e => e.id !== id).map(e => `<option value="${e.id}">${e.full_name}</option>`).join('');
    }

    if (id) {
      const e = _employees.find(x => x.id === id);
      if (e) _populateForm(e);
    }
    modal.classList.add('active');
  }

  function _populateForm(e) {
    document.getElementById('efId').value               = e.id || '';
    document.getElementById('efFullName').value          = e.full_name || '';
    document.getElementById('efPosition').value          = e.position || '';
    document.getElementById('efSupervisor').value        = e.supervisor || '';
    // Department — supports array (up to 3) or legacy string
    const depts = Array.isArray(e.department) ? e.department : (e.department ? [e.department] : []);
    document.getElementById('efDepartment1').value       = depts[0] || '';
    document.getElementById('efDepartment2').value       = depts[1] || '';
    document.getElementById('efDepartment3').value       = depts[2] || '';
    document.getElementById('efEmploymentType').value    = e.employment_type || '';
    document.getElementById('efHiringCompany').value     = e.hiring_company || '';
    document.getElementById('efGender').value            = e.gender || '';
    document.getElementById('efPayType').value           = e.pay_type || '';
    document.getElementById('efWorkLocation').value      = e.work_location || '';
    document.getElementById('efStatus').value            = e.status || 'Active';
    document.getElementById('efHireDate').value          = e.hire_date || '';
    document.getElementById('efTerminationDate').value   = e.termination_date || '';
    document.getElementById('efPhone').value             = e.phone || '';
    document.getElementById('efEmail').value             = e.email || '';
    document.getElementById('efAddress').value           = e.address || '';
    document.getElementById('efDob').value               = e.dob || '';
    document.getElementById('efSsnLast4').value          = e.ssn_last4 || '';
    document.getElementById('efSalary').value            = e.salary || '';
    document.getElementById('efPayFrequency').value      = e.pay_frequency || '';
    document.getElementById('efEmergName').value         = e.emergency_name || '';
    document.getElementById('efEmergPhone').value        = e.emergency_phone || '';
    document.getElementById('efEmergRelation').value     = e.emergency_relation || '';
    // Documents
    const docs = e.documents || {};
    ['i9','w4','offerLetter','nda','handbook','directDeposit','driversLicense','backgroundCheck','drugTest','nonCompete'].forEach(d => {
      const el = document.getElementById('efDoc_' + d);
      if (el) el.checked = !!docs[d];
    });
    document.getElementById('efNotes').value = e.notes || '';

    // Compensation & Performance (editable)
    document.getElementById('efLevel').value          = e.level || '';
    document.getElementById('efPerformance').value    = e.performance || '';
    document.getElementById('efTenure').value         = e.tenure_years != null ? e.tenure_years : '';
    document.getElementById('efPctOfMarket').value    = e.pct_of_market != null ? e.pct_of_market : '';
    document.getElementById('efAnnual2023').value     = e.annual_2023 || '';
    document.getElementById('efAnnual2024').value     = e.annual_2024 || '';
    document.getElementById('efAnnual2025').value     = e.annual_2025 || '';
    document.getElementById('efMarketSalary').value   = e.market_salary || '';
    document.getElementById('efBonus2022').value      = e.bonus_2022 || '';
    document.getElementById('efBonus2023').value      = e.bonus_2023 || '';
    document.getElementById('efBonus2024').value      = e.bonus_2024 || '';
    const incPct = e.increase_pct_2025 ?? e.increase_2025_pct;
    document.getElementById('efIncreasePct2025').value = incPct != null ? incPct : '';

    // Payroll & Tax Details (editable)
    document.getElementById('efGustoFiling').value           = e.filing_status || '';
    document.getElementById('efGustoAllowances').value       = e.withholding_allowances != null ? e.withholding_allowances : '';
    document.getElementById('efGustoExtraWithholding').value = e.extra_withholding != null ? e.extra_withholding : '';
    document.getElementById('efGustoDd').value               = e.dd_account || '';
    document.getElementById('efGustoHealth').value           = e.health_insurance || '';
    const deds = (e.deductions || []).map(d => `${d.name}: $${Number(d.amount).toFixed(2)}`).join('\n');
    document.getElementById('efGustoDeductions').value       = deds;
  }

  function closeForm() {
    const modal = document.getElementById('employeeFormModal');
    if (modal) modal.classList.remove('active');
  }

  async function saveForm() {
    const _num = id => { const v = document.getElementById(id).value; return v !== '' ? Number(v) : null; };
    const _str = id => document.getElementById(id).value.trim();

    // Parse deductions textarea: "Name: $amount" or "Name: amount" per line
    const _parseDeductions = raw => {
      return raw.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
        const m = l.match(/^(.+?):\s*\$?([\d,]+\.?\d*)$/);
        return m ? { name: m[1].trim(), amount: parseFloat(m[2].replace(',', '')) } : null;
      }).filter(Boolean);
    };

    const emp = {
      id:               document.getElementById('efId').value || undefined,
      full_name:        _str('efFullName'),
      position:         _str('efPosition'),
      supervisor:       document.getElementById('efSupervisor').value || '',
      department:       [_str('efDepartment1'), _str('efDepartment2'), _str('efDepartment3')].filter(Boolean),
      employment_type:  document.getElementById('efEmploymentType').value,
      hiring_company:   document.getElementById('efHiringCompany').value || null,
      gender:           document.getElementById('efGender').value,
      pay_type:         document.getElementById('efPayType').value,
      work_location:    _str('efWorkLocation'),
      status:           document.getElementById('efStatus').value,
      hire_date:        document.getElementById('efHireDate').value,
      termination_date: document.getElementById('efTerminationDate').value,
      phone:            _str('efPhone'),
      email:            _str('efEmail'),
      address:          _str('efAddress'),
      dob:              document.getElementById('efDob').value,
      ssn_last4:        _str('efSsnLast4'),
      salary:           document.getElementById('efSalary').value,
      pay_frequency:    document.getElementById('efPayFrequency').value,
      emergency_name:   _str('efEmergName'),
      emergency_phone:  _str('efEmergPhone'),
      emergency_relation: _str('efEmergRelation'),
      // Compensation & Performance
      level:            document.getElementById('efLevel').value || null,
      performance:      document.getElementById('efPerformance').value || null,
      tenure_years:     _num('efTenure'),
      pct_of_market:    _num('efPctOfMarket'),
      annual_2023:      _num('efAnnual2023'),
      annual_2024:      _num('efAnnual2024'),
      annual_2025:      _num('efAnnual2025'),
      market_salary:    _num('efMarketSalary'),
      bonus_2022:       _num('efBonus2022'),
      bonus_2023:       _num('efBonus2023'),
      bonus_2024:       _num('efBonus2024'),
      increase_pct_2025: _num('efIncreasePct2025'),
      // Payroll & Tax
      filing_status:           _str('efGustoFiling') || null,
      withholding_allowances:  _num('efGustoAllowances'),
      extra_withholding:       _num('efGustoExtraWithholding'),
      dd_account:              _str('efGustoDd') || null,
      health_insurance:        _str('efGustoHealth') || null,
      deductions:              _parseDeductions(document.getElementById('efGustoDeductions').value),
      documents: {},
      notes:            document.getElementById('efNotes').value.trim(),
    };
    if (!emp.full_name) { alert('Employee name is required.'); return; }

    ['i9','w4','offerLetter','nda','handbook','directDeposit','driversLicense','backgroundCheck','drugTest','nonCompete'].forEach(d => {
      const el = document.getElementById('efDoc_' + d);
      if (el) emp.documents[d] = el.checked;
    });

    App.showSpinner();
    try {
      const res = await API.saveEmployee(emp);
      if (res.success) {
        closeForm();
        App.showToast(emp.id ? 'Employee updated' : 'Employee added');
        await load();
      }
    } catch (e) { App.showError('Save failed: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  async function remove(id) {
    const emp = _employees.find(e => e.id === id);
    if (!confirm(`Delete employee "${emp?.full_name || id}"?`)) return;
    App.showSpinner();
    try {
      await API.deleteEmployee(id);
      App.showToast('Employee deleted');
      await load();
    } catch (e) { App.showError('Delete failed: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  return { load, openForm, closeForm, saveForm, remove, setFilter };
})();
window.EmployeesPage = EmployeesPage;
