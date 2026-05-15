/**
 * pto.js — PTO (Paid Time Off) Management page
 * Workflow: Employee submits request → Supervisor approves/denies
 * Uses supervisor field from Employee Files for approval chain.
 */
const PtoPage = (() => {
  let _data = { employees: [], policies: {} };
  let _allEmps = [];  // raw employee records with supervisor IDs
  let _dirty = false;
  let _activeTab = 'dashboard';
  let _selectedEmp = null;
  let _approvalView = null; // supervisor id to filter pending approvals

  const PTO_TYPES = [
    { id: 'vacation',    label: 'Vacation',       color: '#2563EB', icon: '🏖️' },
    { id: 'sick',        label: 'Sick Leave',      color: '#DC2626', icon: '🤒' },
    { id: 'personal',    label: 'Personal Days',   color: '#7C3AED', icon: '👤' },
    { id: 'holiday',     label: 'Company Holiday',  color: '#16A34A', icon: '🎉' },
    { id: 'bereavement', label: 'Bereavement',     color: '#6B7280', icon: '🕊️' },
    { id: 'jury_duty',   label: 'Jury Duty',       color: '#0891B2', icon: '⚖️' },
    { id: 'unpaid',      label: 'Unpaid Leave',     color: '#D97706', icon: '⏸️' },
  ];

  const DEFAULT_POLICIES = {
    vacation: { accrual_rate: 10, max_carryover: 5, accrual_period: 'annual' },
    sick: { accrual_rate: 5, max_carryover: 3, accrual_period: 'annual' },
    personal: { accrual_rate: 3, max_carryover: 0, accrual_period: 'annual' },
    holiday: { accrual_rate: 10, max_carryover: 0, accrual_period: 'annual' },
  };

  // Tenure-based vacation days: total PTO days by year of service
  const TENURE_SCHEDULE = [
    { year: 1, days: 12 },  // 1st year (0-1 years)
    { year: 2, days: 16 },  // 2nd year
    { year: 3, days: 17 },  // 3rd year
    { year: 4, days: 18 },  // 4th year
    { year: 5, days: 19 },  // 5th year
    { year: 6, days: 20 },  // 6th year and beyond
  ];

  function _calcTenure(hireDate) {
    if (!hireDate) return { years: 0, months: 0, annualDays: 12, accruedDays: 0, monthlyRate: 1.0 };
    const hd = new Date(hireDate + 'T00:00:00');
    if (isNaN(hd.getTime())) return { years: 0, months: 0, annualDays: 12, accruedDays: 0, monthlyRate: 1.0 };
    const now = new Date();
    let yrs = now.getFullYear() - hd.getFullYear();
    let mos = now.getMonth() - hd.getMonth();
    if (mos < 0 || (mos === 0 && now.getDate() < hd.getDate())) { yrs--; mos += 12; }
    if (now.getDate() < hd.getDate()) mos--;
    if (mos < 0) mos = 0;
    if (yrs < 0) { yrs = 0; mos = 0; }

    // Determine annual vacation entitlement based on service year
    const serviceYear = yrs + 1;
    let annualDays = 20;
    for (let i = TENURE_SCHEDULE.length - 1; i >= 0; i--) {
      if (serviceYear <= TENURE_SCHEDULE[i].year) annualDays = TENURE_SCHEDULE[i].days;
    }
    if (serviceYear > 6) annualDays = 20;

    // Calculate proportional accrued days based on months elapsed in current calendar year
    // From Jan 1 (or hire date if hired this year) to today
    const yearStart = new Date(now.getFullYear(), 0, 1);
    const accrualStart = hd > yearStart ? hd : yearStart;
    // Months elapsed since accrual start (proportional including partial month)
    const msPerDay = 86400000;
    const daysElapsed = Math.max(0, (now - accrualStart) / msPerDay);
    const daysInYear = ((new Date(now.getFullYear(), 11, 31)) - yearStart) / msPerDay + 1;
    const fractionOfYear = Math.min(daysElapsed / daysInYear, 1.0);
    const accruedDays = Math.round(annualDays * fractionOfYear * 10) / 10; // 1 decimal
    const monthlyRate = Math.round(annualDays / 12 * 10) / 10;

    return { years: yrs, months: mos, annualDays, accruedDays, monthlyRate };
  }

  // Resolve supervisor UUID to name
  function _supName(supId) {
    if (!supId) return '(None)';
    const sup = _allEmps.find(e => e.id === supId);
    return sup ? (sup.full_name || sup.name || supId) : supId.substring(0, 8) + '...';
  }

  function _empById(id) { return _allEmps.find(e => e.id === id); }

  async function load() {
    window.App.showSpinner();
    try {
      const [ptoRes, empRes] = await Promise.all([
        API.getPto(),
        API.getEmployees().catch(() => []),
      ]);
      _data = ptoRes || { employees: [], policies: {} };
      _allEmps = empRes || [];
      if (!_data.policies || !Object.keys(_data.policies).length) _data.policies = { ...DEFAULT_POLICIES };

      // Sync active employees
      const active = _allEmps.filter(e => (e.status || 'Active') === 'Active');
      active.forEach(emp => {
        const name = emp.full_name || emp.name || '';
        const hireDate = emp.hire_date || '';
        if (name && !_data.employees.find(e => e.name === name)) {
          _data.employees.push({
            name, emp_id: emp.id, entity: emp.entity || 'TMS',
            department: Array.isArray(emp.department) ? emp.department.join(', ') : (emp.department || ''), supervisor_id: emp.supervisor || '',
            supervisor_name: _supName(emp.supervisor),
            hire_date: hireDate,
            balances: {}, requests: [],
          });
        }
        // Update supervisor info and hire date for existing entries
        const existing = _data.employees.find(e => e.name === name);
        if (existing) {
          existing.emp_id = emp.id;
          existing.supervisor_id = emp.supervisor || '';
          existing.supervisor_name = _supName(emp.supervisor);
          existing.department = Array.isArray(emp.department) ? emp.department.join(', ') : (emp.department || existing.department);
          existing.entity = emp.entity || existing.entity;
          existing.hire_date = hireDate || existing.hire_date || '';
          // Auto-apply proportional accrued vacation days (preserve carryover)
          const tenure = _calcTenure(existing.hire_date);
          if (existing.hire_date) {
            if (!existing.balances) existing.balances = {};
            if (!existing.balances.vacation) existing.balances.vacation = {};
            existing.balances.vacation.available = tenure.accruedDays;
            existing.balances.vacation.annual_entitlement = tenure.annualDays;
            // Preserve existing carryover (don't overwrite)
            if (existing.balances.vacation.carryover == null) existing.balances.vacation.carryover = 0;
          }
        }
      });
      _dirty = false;
      _render();
    } catch (e) { window.App.showError('Failed to load PTO: ' + e.message); }
    finally { window.App.hideSpinner(); }
  }

  function switchTab(t) { _activeTab = t; _selectedEmp = null; _approvalView = null; _render(); }

  function _render() {
    const container = document.getElementById('ptoContent');
    if (!container) return;
    let html = _renderTabBar();
    if (_activeTab === 'dashboard') html += _renderDashboard();
    else if (_activeTab === 'employees') html += _renderEmployees();
    else if (_activeTab === 'approvals') html += _renderApprovals();
    else if (_activeTab === 'policies') html += _renderPolicies();
    container.innerHTML = html;
  }

  function _renderTabBar() {
    const pendingCount = _data.employees.reduce((s, e) => s + (e.requests || []).filter(r => r.status === 'pending').length, 0);
    const tabs = [
      { id: 'dashboard', label: 'PTO Dashboard', icon: '📊' },
      { id: 'employees', label: 'Employee PTO', icon: '👥' },
      { id: 'approvals', label: `Approval Queue${pendingCount ? ' (' + pendingCount + ')' : ''}`, icon: '✅' },
      { id: 'policies', label: 'PTO Policies', icon: '⚙️' },
    ];
    let html = `<div style="display:flex;gap:4px;margin-bottom:20px;border-bottom:2px solid #E5E7EB;padding-bottom:0">`;
    tabs.forEach(t => {
      const a = _activeTab === t.id;
      const badge = t.id === 'approvals' && pendingCount > 0 && !a;
      html += `<button onclick="window.PtoPage.switchTab('${t.id}')"
        style="display:flex;align-items:center;gap:6px;padding:10px 20px;border:none;border-bottom:3px solid ${a?'#2563EB':'transparent'};background:${a?'#EFF6FF':'transparent'};cursor:pointer;font-family:inherit;font-size:13px;font-weight:${a?'700':'500'};color:${a?'#2563EB':'#6B7280'};margin-bottom:-2px;border-radius:8px 8px 0 0">
        <span>${t.icon}</span> ${t.label}</button>`;
    });
    html += `</div>`;
    html += `<div style="display:flex;justify-content:flex-end;margin-bottom:16px"><button onclick="window.PtoPage.save()" style="padding:8px 20px;background:${_dirty?'#2563EB':'#9CA3AF'};color:#fff;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer" ${_dirty?'':'disabled'}>${_dirty?'Save Changes':'Saved'}</button></div>`;
    return html;
  }

  // ─── Dashboard ──────────────────────────────────────────────────────
  function _renderDashboard() {
    const emps = _data.employees || [];
    const policies = _data.policies || {};
    let totalUsed = 0, totalAvail = 0, totalPending = 0;
    emps.forEach(emp => {
      PTO_TYPES.forEach(t => {
        const bal = (emp.balances || {})[t.id] || {};
        totalUsed += bal.used || 0;
        totalAvail += bal.available || (policies[t.id]?.accrual_rate || 0);
        totalPending += (emp.requests || []).filter(r => r.type === t.id && r.status === 'pending').reduce((s, r) => s + (r.days || 0), 0);
      });
    });

    let html = `<div class="kpi-row">
      <div class="kpi-card blue"><div class="kpi-label">Employees</div><div class="kpi-value">${emps.length}</div></div>
      <div class="kpi-card green"><div class="kpi-label">Total Days Available</div><div class="kpi-value">${totalAvail}</div></div>
      <div class="kpi-card yellow"><div class="kpi-label">Total Days Used</div><div class="kpi-value">${totalUsed}</div></div>
      <div class="kpi-card" style="border-top:3px solid #D97706"><div class="kpi-label">Pending Approval (days)</div><div class="kpi-value">${totalPending}</div></div>
    </div>`;

    // Employee summary table with supervisor
    html += `<div class="table-card"><div class="table-header"><div class="table-header-title">Employee PTO Summary</div></div>
      <div class="table-wrap"><table><thead><tr>
        <th style="text-align:left">Employee</th><th style="text-align:left">Supervisor</th><th style="text-align:left">Dept</th><th style="text-align:center">Hire Date</th><th style="text-align:center">Tenure</th><th style="text-align:center;font-size:10px">Vacation Days</th>`;
    PTO_TYPES.slice(0, 4).forEach(t => { html += `<th style="text-align:center;font-size:10px">${t.icon} ${t.label}</th>`; });
    html += `<th style="text-align:center">Pending</th><th style="text-align:center">Remaining</th></tr></thead><tbody>`;
    emps.forEach((emp, i) => {
      let used = 0, avail = 0;
      PTO_TYPES.forEach(t => {
        const b = (emp.balances||{})[t.id]||{};
        used += parseFloat(b.used)||0;
        let a = parseFloat(b.available)||(policies[t.id]?.accrual_rate||0);
        if (t.id === 'vacation') a += parseFloat(b.carryover)||0;
        avail += a;
      });
      const pending = (emp.requests || []).filter(r => r.status === 'pending').length;
      const tenure = _calcTenure(emp.hire_date);
      const vacCarryover = parseFloat((emp.balances||{}).vacation?.carryover)||0;
      const hireFmt = emp.hire_date ? new Date(emp.hire_date + 'T00:00:00').toLocaleDateString('en-US', {month:'short', day:'numeric', year:'numeric'}) : '—';
      const tenureStr = emp.hire_date ? `${tenure.years}y ${tenure.months}m` : '—';
      html += `<tr style="cursor:pointer" onclick="window.PtoPage.switchTab('employees');window.PtoPage.selectEmployee(${i})">
        <td style="font-weight:600">${emp.name}</td>
        <td style="font-size:11px;color:#6B7280">${emp.supervisor_name || '—'}</td>
        <td style="font-size:11px;color:#6B7280">${emp.department || ''}</td>
        <td style="text-align:center;font-size:11px">${hireFmt}</td>
        <td style="text-align:center;font-size:11px;font-weight:600">${tenureStr}</td>
        <td style="text-align:center;font-size:11px"><span style="font-weight:700;color:#2563EB">${tenure.accruedDays.toFixed(1)}</span><span style="color:#9CA3AF"> / ${tenure.annualDays}</span>${vacCarryover > 0 ? `<span style="color:#16A34A;font-size:9px"> +${vacCarryover}</span>` : ''}</td>`;
      PTO_TYPES.slice(0, 4).forEach(t => {
        const b = (emp.balances||{})[t.id]||{};
        const a = parseFloat(b.available)||(policies[t.id]?.accrual_rate||0);
        const co = t.id === 'vacation' ? (parseFloat(b.carryover)||0) : 0;
        html += `<td style="text-align:center;font-size:11px">${b.used||0}/${(a + co).toFixed(1)}</td>`;
      });
      html += `<td style="text-align:center">${pending > 0 ? `<span style="background:#FEF3C7;color:#D97706;font-size:10px;font-weight:600;padding:2px 8px;border-radius:10px">${pending}</span>` : '—'}</td>`;
      html += `<td style="text-align:center;font-weight:600;color:${avail-used > 0 ? '#16A34A' : '#DC2626'}">${(avail - used).toFixed(1)}</td></tr>`;
    });
    html += `</tbody></table></div></div>`;
    return html;
  }

  // ─── Employee PTO (request submission) ──────────────────────────────
  function _renderEmployees() {
    if (_selectedEmp !== null && _data.employees[_selectedEmp]) return _renderEmpDetail(_selectedEmp);
    const emps = _data.employees || [];
    const policies = _data.policies || {};
    let html = `<div style="font-size:14px;font-weight:700;margin-bottom:16px">${emps.length} Employees — Click to manage PTO</div>`;
    emps.forEach((emp, i) => {
      const avail = PTO_TYPES.reduce((s, t) => s + ((emp.balances||{})[t.id]?.available||(policies[t.id]?.accrual_rate||0)), 0);
      const used = PTO_TYPES.reduce((s, t) => s + ((emp.balances||{})[t.id]?.used||0), 0);
      const pending = (emp.requests || []).filter(r => r.status === 'pending').length;
      const empTenure = _calcTenure(emp.hire_date);
      const empHireFmt = emp.hire_date ? new Date(emp.hire_date + 'T00:00:00').toLocaleDateString('en-US', {month:'short', year:'numeric'}) : '';
      html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:8px;padding:14px 18px;margin-bottom:8px;cursor:pointer" onclick="window.PtoPage.selectEmployee(${i})" onmouseover="this.style.borderColor='#2563EB'" onmouseout="this.style.borderColor='#E5E7EB'">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div><span style="font-weight:700">${emp.name}</span> <span style="font-size:10px;color:#6B7280;margin-left:6px">${emp.department||''} · Supervisor: ${emp.supervisor_name||'—'}</span>
            ${empHireFmt ? `<span style="font-size:10px;color:#9CA3AF;margin-left:6px">Hired: ${empHireFmt} (${empTenure.years}y) · ${empTenure.accruedDays.toFixed(1)}/${empTenure.annualDays}d</span>` : ''}
          </div>
          <div style="display:flex;gap:12px;align-items:center">
            <span style="font-size:11px;color:${avail-used>0?'#16A34A':'#DC2626'};font-weight:600">${avail-used} days left</span>
            ${pending?`<span style="background:#FEF3C7;color:#D97706;font-size:10px;font-weight:600;padding:2px 8px;border-radius:10px">${pending} pending</span>`:''}
          </div>
        </div>
      </div>`;
    });
    return html;
  }

  function _renderEmpDetail(idx) {
    const emp = _data.employees[idx];
    const policies = _data.policies || {};
    const esc = s => String(s||'').replace(/"/g,'&quot;');
    let html = `<button onclick="window.PtoPage.selectEmployee(null)" style="padding:6px 14px;background:#F3F4F6;border:1px solid #E5E7EB;border-radius:6px;font-size:12px;cursor:pointer;margin-bottom:16px">← Back</button>`;
    const tenure = _calcTenure(emp.hire_date);
    const hireFmt = emp.hire_date ? new Date(emp.hire_date + 'T00:00:00').toLocaleDateString('en-US', {month:'long', day:'numeric', year:'numeric'}) : '—';
    const serviceYear = tenure.years + 1;

    html += `<div style="background:linear-gradient(135deg,#1B3A5C 0%,#2E75B6 100%);border-radius:12px;padding:16px 20px;margin-bottom:16px;color:#fff">
      <div style="display:flex;justify-content:space-between;align-items:flex-start">
        <div>
          <div style="font-size:18px;font-weight:800">${emp.name}</div>
          <div style="font-size:11px;opacity:0.8;margin-top:2px">${emp.department||''} · ${emp.entity||''}</div>
          <div style="font-size:11px;opacity:0.7;margin-top:2px">Supervisor: ${emp.supervisor_name||'(None)'}</div>
        </div>
        <div style="text-align:right">
          <div style="font-size:11px;opacity:0.7">Hire Date</div>
          <div style="font-size:14px;font-weight:700">${hireFmt}</div>
        </div>
      </div>
      <div style="display:flex;gap:12px;margin-top:12px">
        <div style="background:rgba(255,255,255,0.15);border-radius:8px;padding:6px 12px;font-size:11px">Tenure: <span style="font-weight:700">${tenure.years}y ${tenure.months}m</span></div>
        <div style="background:rgba(255,255,255,0.15);border-radius:8px;padding:6px 12px;font-size:11px">Service Year: <span style="font-weight:700">${serviceYear}${serviceYear===1?'st':serviceYear===2?'nd':serviceYear===3?'rd':'th'}</span></div>
        <div style="background:rgba(255,255,255,0.15);border-radius:8px;padding:6px 12px;font-size:11px">Annual Entitlement: <span style="font-weight:700">${tenure.annualDays} days</span></div>
        <div style="background:rgba(255,255,255,0.15);border-radius:8px;padding:6px 12px;font-size:11px">Monthly Rate: <span style="font-weight:700">${tenure.monthlyRate} days/mo</span></div>
        <div style="background:rgba(134,239,172,0.3);border-radius:8px;padding:6px 12px;font-size:11px">Accrued to Date: <span style="font-weight:700">${tenure.accruedDays.toFixed(1)} days</span></div>
        <div style="background:rgba(255,255,255,0.15);border-radius:8px;padding:6px 12px;font-size:11px">Carryover: <span style="font-weight:700">${(emp.balances||{}).vacation?.carryover||0} days</span></div>
        <div style="background:rgba(255,255,255,0.25);border-radius:8px;padding:6px 12px;font-size:11px">Total Available: <span style="font-weight:700">${(tenure.accruedDays + ((emp.balances||{}).vacation?.carryover||0)).toFixed(1)} days</span></div>
      </div>
      <div style="margin-top:8px;font-size:9px;opacity:0.6">Schedule: 1st yr=12d (1.0/mo) · 2nd yr=16d (1.3/mo) · 3rd yr=17d (1.4/mo) · 4th yr=18d (1.5/mo) · 5th yr=19d (1.6/mo) · 6th yr+=20d (1.7/mo)</div>
    </div>`;

    // Balance cards
    html += `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px;margin-bottom:20px">`;
    PTO_TYPES.forEach(t => {
      const bal = (emp.balances||{})[t.id]||{};
      const carryover = parseFloat(bal.carryover) || 0;
      const baseAvail = bal.available != null ? parseFloat(bal.available) : (policies[t.id]?.accrual_rate||0);
      const totalAvail = baseAvail + (t.id === 'vacation' ? carryover : 0);
      const used = parseFloat(bal.used) || 0;
      const rem = Math.round((totalAvail - used) * 10) / 10;
      const pct = totalAvail ? Math.round(used/totalAvail*100) : 0;
      html += `<div style="background:#fff;border:1px solid #E5E7EB;border-left:4px solid ${t.color};border-radius:8px;padding:12px 14px">
        <div style="display:flex;justify-content:space-between;margin-bottom:6px"><span style="font-size:12px;font-weight:700">${t.icon} ${t.label}</span><span style="font-size:11px;font-weight:700;color:${rem>0?'#16A34A':'#DC2626'}">${rem.toFixed(1)} left</span></div>
        <div style="background:#F3F4F6;border-radius:4px;height:6px;overflow:hidden;margin-bottom:6px"><div style="width:${Math.min(pct,100)}%;height:100%;background:${t.color};border-radius:4px"></div></div>
        <div style="display:flex;justify-content:space-between;font-size:10px;color:#6B7280">
          <span>Used: <input type="number" min="0" step="0.5" value="${used}" onchange="window.PtoPage.updateBalance(${idx},'${t.id}','used',this.value)" style="width:45px;padding:1px 4px;border:1px solid #E5E7EB;border-radius:3px;font-size:10px;text-align:center"></span>
          <span>Accrued: <span style="font-weight:600">${baseAvail.toFixed?baseAvail.toFixed(1):baseAvail}</span></span>
        </div>`;
      // Carryover input for vacation
      if (t.id === 'vacation') {
        html += `<div style="margin-top:6px;padding-top:6px;border-top:1px dashed #E5E7EB;display:flex;justify-content:space-between;align-items:center;font-size:10px;color:#6B7280">
          <span>Carryover from prior year:</span>
          <input type="number" min="0" step="0.5" value="${carryover}" onchange="window.PtoPage.updateBalance(${idx},'vacation','carryover',this.value)" style="width:45px;padding:1px 4px;border:1px solid #E5E7EB;border-radius:3px;font-size:10px;text-align:center">
        </div>
        <div style="margin-top:4px;font-size:9px;color:#2563EB;font-weight:600;text-align:right">Total: ${totalAvail.toFixed(1)} days</div>`;
      }
      html += `</div>`;
    });
    html += `</div>`;

    // Request section
    const reqs = emp.requests || [];
    html += `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
      <span style="font-size:14px;font-weight:700">PTO Requests (${reqs.length})</span>
      <button onclick="window.PtoPage.submitRequest(${idx})" style="padding:6px 14px;background:#2563EB;color:#fff;border:none;border-radius:6px;font-size:11px;font-weight:600;cursor:pointer">+ Submit PTO Request</button>
    </div>`;
    if (reqs.length) {
      html += `<div class="table-card"><div class="table-wrap"><table><thead><tr>
        <th>Type</th><th>Start</th><th>End</th><th style="text-align:center">Days</th><th>Status</th><th>Approved By</th><th>Notes</th><th style="text-align:center">Actions</th>
      </tr></thead><tbody>`;
      reqs.forEach((r, ri) => {
        const stColors = { pending:'#D97706', approved:'#16A34A', denied:'#DC2626', cancelled:'#6B7280' };
        const stBgs = { pending:'#FEF3C7', approved:'#DCFCE7', denied:'#FEE2E2', cancelled:'#F3F4F6' };
        const st = r.status || 'pending';
        html += `<tr>
          <td><select onchange="window.PtoPage.updateRequest(${idx},${ri},'type',this.value)" style="padding:3px 6px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px">
            ${PTO_TYPES.map(t=>`<option value="${t.id}" ${r.type===t.id?'selected':''}>${t.icon} ${t.label}</option>`).join('')}</select></td>
          <td><input type="date" value="${r.start_date||''}" onchange="window.PtoPage.updateRequest(${idx},${ri},'start_date',this.value)" style="padding:3px 6px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px"></td>
          <td><input type="date" value="${r.end_date||''}" onchange="window.PtoPage.updateRequest(${idx},${ri},'end_date',this.value)" style="padding:3px 6px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px"></td>
          <td style="text-align:center"><input type="number" min="0.5" step="0.5" value="${r.days||1}" onchange="window.PtoPage.updateRequest(${idx},${ri},'days',this.value)" style="width:50px;padding:3px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px;text-align:center"></td>
          <td><span style="padding:2px 8px;border-radius:10px;font-size:10px;font-weight:600;background:${stBgs[st]};color:${stColors[st]}">${st}</span></td>
          <td style="font-size:11px;color:#6B7280">${r.approved_by || (st==='pending' ? 'Awaiting: '+emp.supervisor_name : '—')}</td>
          <td><input type="text" value="${esc(r.notes)}" onchange="window.PtoPage.updateRequest(${idx},${ri},'notes',this.value)" style="width:100%;padding:3px 6px;font-size:11px;border:1px solid #E5E7EB;border-radius:4px" placeholder="Reason..."></td>
          <td style="text-align:center"><button onclick="window.PtoPage.removeRequest(${idx},${ri})" style="background:none;border:none;color:#DC2626;cursor:pointer;font-size:12px">✕</button></td>
        </tr>`;
      });
      html += `</tbody></table></div></div>`;
    } else {
      html += `<div style="text-align:center;padding:20px;color:#9CA3AF;font-size:12px">No requests. Click "+ Submit PTO Request" to create one.</div>`;
    }
    return html;
  }

  // ─── Approval Queue ─────────────────────────────────────────────────
  function _renderApprovals() {
    // Build list of supervisors who have pending approvals
    const pendingBySup = {};
    _data.employees.forEach((emp, ei) => {
      const supId = emp.supervisor_id;
      const supName = emp.supervisor_name || '(No Supervisor)';
      (emp.requests || []).forEach((r, ri) => {
        if (r.status === 'pending') {
          const key = supId || '__none__';
          if (!pendingBySup[key]) pendingBySup[key] = { name: supName, id: supId, items: [] };
          pendingBySup[key].items.push({ emp, empIdx: ei, req: r, reqIdx: ri });
        }
      });
    });

    const supKeys = Object.keys(pendingBySup).sort((a, b) => pendingBySup[b].items.length - pendingBySup[a].items.length);
    const totalPending = supKeys.reduce((s, k) => s + pendingBySup[k].items.length, 0);

    let html = '';
    html += `<div style="font-size:14px;font-weight:700;margin-bottom:16px">${totalPending} Pending PTO Request${totalPending !== 1 ? 's' : ''}</div>`;

    if (!totalPending) {
      return html + `<div style="text-align:center;padding:40px;color:#16A34A;font-size:14px;font-weight:600">All PTO requests have been processed</div>`;
    }

    supKeys.forEach(key => {
      const sup = pendingBySup[key];
      html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:18px 20px;margin-bottom:16px;border-left:4px solid #2563EB">
        <div style="font-size:13px;font-weight:700;color:#1E293B;margin-bottom:12px">Supervisor: ${sup.name} <span style="font-size:11px;color:#6B7280;font-weight:400">(${sup.items.length} pending)</span></div>`;

      html += `<table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr style="border-bottom:2px solid #E5E7EB">
        <th style="text-align:left;padding:6px">Employee</th><th style="text-align:left;padding:6px">Type</th><th style="padding:6px">Start</th><th style="padding:6px">End</th><th style="text-align:center;padding:6px">Days</th><th style="text-align:left;padding:6px">Reason</th><th style="text-align:center;padding:6px;min-width:180px">Action</th>
      </tr></thead><tbody>`;

      sup.items.forEach(item => {
        const tp = PTO_TYPES.find(t => t.id === item.req.type) || PTO_TYPES[0];
        html += `<tr style="border-bottom:1px solid #F3F4F6">
          <td style="padding:8px 6px;font-weight:600">${item.emp.name}<div style="font-size:10px;color:#6B7280">${item.emp.department||''}</div></td>
          <td style="padding:8px 6px"><span style="color:${tp.color};font-weight:600">${tp.icon} ${tp.label}</span></td>
          <td style="padding:8px 6px">${item.req.start_date || '—'}</td>
          <td style="padding:8px 6px">${item.req.end_date || '—'}</td>
          <td style="text-align:center;padding:8px 6px;font-weight:700">${item.req.days || 1}</td>
          <td style="padding:8px 6px;color:#6B7280;max-width:200px">${item.req.notes || '—'}</td>
          <td style="text-align:center;padding:8px 6px">
            <button onclick="window.PtoPage.approveRequest(${item.empIdx},${item.reqIdx})" style="padding:4px 12px;background:#16A34A;color:#fff;border:none;border-radius:4px;font-size:11px;font-weight:600;cursor:pointer;margin-right:4px">Approve</button>
            <button onclick="window.PtoPage.denyRequest(${item.empIdx},${item.reqIdx})" style="padding:4px 12px;background:#DC2626;color:#fff;border:none;border-radius:4px;font-size:11px;font-weight:600;cursor:pointer">Deny</button>
          </td>
        </tr>`;
      });
      html += `</tbody></table></div>`;
    });

    return html;
  }

  // ─── Policies ───────────────────────────────────────────────────────
  function _renderPolicies() {
    const policies = _data.policies || {};
    let html = `<div style="font-size:14px;font-weight:700;margin-bottom:16px">PTO Policies & Accrual Rules</div>`;
    html += `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px">`;
    PTO_TYPES.forEach(t => {
      const p = policies[t.id] || {};
      html += `<div style="background:#fff;border:1px solid #E5E7EB;border-left:4px solid ${t.color};border-radius:10px;padding:16px 18px">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:12px"><span style="font-size:18px">${t.icon}</span><span style="font-size:13px;font-weight:700">${t.label}</span></div>
        <div style="display:grid;gap:8px">
          <div><label style="font-size:10px;color:#6B7280;text-transform:uppercase;display:block;margin-bottom:2px">Annual Accrual (days)</label>
            <input type="number" min="0" value="${p.accrual_rate||0}" onchange="window.PtoPage.updatePolicy('${t.id}','accrual_rate',this.value)" style="width:100%;padding:6px 8px;border:1px solid #E5E7EB;border-radius:6px;font-size:12px"></div>
          <div><label style="font-size:10px;color:#6B7280;text-transform:uppercase;display:block;margin-bottom:2px">Max Carryover (days)</label>
            <input type="number" min="0" value="${p.max_carryover||0}" onchange="window.PtoPage.updatePolicy('${t.id}','max_carryover',this.value)" style="width:100%;padding:6px 8px;border:1px solid #E5E7EB;border-radius:6px;font-size:12px"></div>
          <div><label style="font-size:10px;color:#6B7280;text-transform:uppercase;display:block;margin-bottom:2px">Accrual Period</label>
            <select onchange="window.PtoPage.updatePolicy('${t.id}','accrual_period',this.value)" style="width:100%;padding:6px 8px;border:1px solid #E5E7EB;border-radius:6px;font-size:12px">
              <option value="annual" ${(p.accrual_period||'annual')==='annual'?'selected':''}>Annual</option>
              <option value="monthly" ${p.accrual_period==='monthly'?'selected':''}>Monthly</option>
              <option value="per_pay_period" ${p.accrual_period==='per_pay_period'?'selected':''}>Per Pay Period</option>
            </select></div>
        </div>
      </div>`;
    });
    html += `</div>`;

    // Tenure-based vacation accrual schedule table
    html += `<div style="margin-top:24px"><div style="font-size:14px;font-weight:700;margin-bottom:12px">Vacation Accrual Schedule — By Year of Service</div>`;
    html += `<div class="table-card"><div class="table-header"><div class="table-header-title">🏖️ How Vacation Days Are Earned</div></div>
      <div class="table-wrap"><table><thead><tr>
        <th style="text-align:center;background:#1B3A5C;color:#fff;padding:10px 12px;font-size:12px;font-weight:700">Year of Service</th>
        <th style="text-align:center;background:#1B3A5C;color:#fff;padding:10px 12px;font-size:12px;font-weight:700">Annual Days</th>
        <th style="text-align:center;background:#1B3A5C;color:#fff;padding:10px 12px;font-size:12px;font-weight:700">Monthly Rate</th>`;
    const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    monthNames.forEach(m => {
      html += `<th style="text-align:center;background:#1B3A5C;color:#fff;padding:10px 6px;font-size:10px;font-weight:600">${m}</th>`;
    });
    html += `<th style="text-align:center;background:#1B3A5C;color:#fff;padding:10px 8px;font-size:12px;font-weight:700">Year End</th>
      </tr></thead><tbody>`;

    TENURE_SCHEDULE.forEach(s => {
      const rate = Math.round(s.days / 12 * 100) / 100;
      const isMax = s.year === 6;
      html += `<tr style="${isMax ? 'background:#EFF6FF;' : ''}">
        <td style="text-align:center;padding:8px 12px;font-weight:700;font-size:13px">${s.year}${s.year===1?'st':s.year===2?'nd':s.year===3?'rd':'th'} Year${isMax ? '+' : ''}</td>
        <td style="text-align:center;padding:8px 12px;font-weight:700;font-size:14px;color:#2563EB">${s.days}</td>
        <td style="text-align:center;padding:8px 12px;font-size:12px;color:#6B7280">${rate.toFixed(2)} days/mo</td>`;
      for (let m = 1; m <= 12; m++) {
        const accrued = Math.round(rate * m * 10) / 10;
        const color = m <= 3 ? '#DC2626' : m <= 6 ? '#D97706' : m <= 9 ? '#2563EB' : '#16A34A';
        html += `<td style="text-align:center;padding:6px 4px;font-size:11px;font-weight:600;color:${color}">${accrued.toFixed(1)}</td>`;
      }
      html += `<td style="text-align:center;padding:8px;font-weight:800;font-size:13px;color:#16A34A">${s.days}.0</td>`;
      html += `</tr>`;
    });

    html += `</tbody></table></div></div>`;

    // Summary note
    html += `<div style="margin-top:12px;background:#F8FAFC;border:1px solid #E5E7EB;border-radius:8px;padding:12px 16px;font-size:11px;color:#6B7280">
      <div style="font-weight:700;color:#374151;margin-bottom:4px">How Vacation Accrual Works</div>
      <ul style="margin:0;padding-left:18px;line-height:1.8">
        <li>Vacation days are earned proportionally each month based on the annual entitlement</li>
        <li>New hires accrue from their start date (pro-rated for the first partial year)</li>
        <li>Annual entitlement increases with each year of service up to the 6th year</li>
        <li>After 6 years, all employees receive <strong>20 vacation days per year</strong></li>
        <li>Accrued balance is calculated daily: <em>Annual Days × (Days Elapsed / Days in Year)</em></li>
      </ul>
    </div>`;

    html += `</div>`;

    // ── Employee Carryover Table ──────────────────────────────────────
    const emps = _data.employees || [];
    html += `<div style="margin-top:24px"><div style="font-size:14px;font-weight:700;margin-bottom:12px">Employee Vacation Carryover — Beginning of Year</div>`;
    html += `<div class="table-card"><div class="table-header">
      <div class="table-header-title">🔄 Carryover Days from Prior Year</div>
      <button onclick="window.PtoPage.save()" class="save-btn" style="font-size:11px;padding:4px 12px">${_dirty ? 'Save Changes' : 'Saved'}</button>
    </div>
      <div class="table-wrap"><table><thead><tr>
        <th style="text-align:left;background:#1B3A5C;color:#fff;padding:10px 12px;font-size:12px;font-weight:700">Employee</th>
        <th style="text-align:center;background:#1B3A5C;color:#fff;padding:10px 8px;font-size:12px;font-weight:700">Hire Date</th>
        <th style="text-align:center;background:#1B3A5C;color:#fff;padding:10px 8px;font-size:12px;font-weight:700">Tenure</th>
        <th style="text-align:center;background:#1B3A5C;color:#fff;padding:10px 8px;font-size:12px;font-weight:700">Annual Entitlement</th>
        <th style="text-align:center;background:#1B3A5C;color:#fff;padding:10px 8px;font-size:12px;font-weight:700">Accrued YTD</th>
        <th style="text-align:center;background:#1B3A5C;color:#fff;padding:10px 8px;font-size:12px;font-weight:700;min-width:100px">Carryover Days</th>
        <th style="text-align:center;background:#1B3A5C;color:#fff;padding:10px 8px;font-size:12px;font-weight:700">Total Available</th>
        <th style="text-align:center;background:#1B3A5C;color:#fff;padding:10px 8px;font-size:12px;font-weight:700">Used</th>
        <th style="text-align:center;background:#1B3A5C;color:#fff;padding:10px 8px;font-size:12px;font-weight:700">Remaining</th>
      </tr></thead><tbody>`;

    emps.forEach((emp, i) => {
      const tenure = _calcTenure(emp.hire_date);
      const hireFmt = emp.hire_date ? new Date(emp.hire_date + 'T00:00:00').toLocaleDateString('en-US', {month:'short', year:'numeric'}) : '—';
      const bal = (emp.balances || {}).vacation || {};
      const carryover = parseFloat(bal.carryover) || 0;
      const accrued = tenure.accruedDays;
      const used = parseFloat(bal.used) || 0;
      const total = accrued + carryover;
      const remaining = total - used;

      html += `<tr style="border-bottom:1px solid #F3F4F6">
        <td style="padding:8px 12px;font-weight:600;font-size:12px">${emp.name}<div style="font-size:10px;color:#6B7280;font-weight:400">${emp.department || ''}</div></td>
        <td style="text-align:center;padding:8px;font-size:11px">${hireFmt}</td>
        <td style="text-align:center;padding:8px;font-size:11px;font-weight:600">${emp.hire_date ? tenure.years + 'y ' + tenure.months + 'm' : '—'}</td>
        <td style="text-align:center;padding:8px;font-size:12px;font-weight:700;color:#2563EB">${tenure.annualDays}</td>
        <td style="text-align:center;padding:8px;font-size:12px">${accrued.toFixed(1)}</td>
        <td style="text-align:center;padding:8px">
          <input type="number" min="0" step="0.5" value="${carryover}"
            onchange="window.PtoPage.updateBalance(${i},'vacation','carryover',this.value)"
            style="width:60px;padding:4px 6px;border:1px solid #E5E7EB;border-radius:4px;font-size:12px;font-weight:600;text-align:center;font-family:inherit">
        </td>
        <td style="text-align:center;padding:8px;font-size:12px;font-weight:700">${total.toFixed(1)}</td>
        <td style="text-align:center;padding:8px;font-size:12px">${used.toFixed(1)}</td>
        <td style="text-align:center;padding:8px;font-size:12px;font-weight:700;color:${remaining > 0 ? '#16A34A' : '#DC2626'}">${remaining.toFixed(1)}</td>
      </tr>`;
    });

    html += `</tbody></table></div></div></div>`;

    return html;
  }

  // ─── Actions ────────────────────────────────────────────────────────
  function selectEmployee(idx) { _selectedEmp = idx; _render(); }

  function updateBalance(empIdx, typeId, field, value) {
    const emp = _data.employees[empIdx];
    if (!emp.balances) emp.balances = {};
    if (!emp.balances[typeId]) emp.balances[typeId] = {};
    emp.balances[typeId][field] = parseFloat(value) || 0;
    _dirty = true; _render();
  }

  function submitRequest(empIdx) {
    const emp = _data.employees[empIdx];
    if (!emp.requests) emp.requests = [];
    emp.requests.push({
      type: 'vacation', start_date: '', end_date: '', days: 1,
      status: 'pending', notes: '', submitted_at: new Date().toISOString(),
      approved_by: '', approved_at: '',
    });
    _dirty = true; _render();
  }

  function updateRequest(empIdx, reqIdx, field, value) {
    _data.employees[empIdx].requests[reqIdx][field] = field === 'days' ? parseFloat(value) || 0 : value;
    _dirty = true;
  }

  function removeRequest(empIdx, reqIdx) {
    if (!confirm('Remove this request?')) return;
    _data.employees[empIdx].requests.splice(reqIdx, 1);
    _dirty = true; _render();
  }

  function approveRequest(empIdx, reqIdx) {
    const emp = _data.employees[empIdx];
    const req = emp.requests[reqIdx];
    req.status = 'approved';
    req.approved_by = emp.supervisor_name || 'Supervisor';
    req.approved_at = new Date().toISOString();
    // Auto-deduct from balance
    const typeId = req.type;
    if (!emp.balances) emp.balances = {};
    if (!emp.balances[typeId]) emp.balances[typeId] = {};
    emp.balances[typeId].used = (emp.balances[typeId].used || 0) + (req.days || 0);
    _dirty = true;
    window.App.showToast(`Approved ${req.days} day(s) ${PTO_TYPES.find(t=>t.id===typeId)?.label||''} for ${emp.name}`);
    _render();
  }

  function denyRequest(empIdx, reqIdx) {
    const reason = prompt('Reason for denial (optional):') || '';
    const emp = _data.employees[empIdx];
    const req = emp.requests[reqIdx];
    req.status = 'denied';
    req.approved_by = emp.supervisor_name || 'Supervisor';
    req.approved_at = new Date().toISOString();
    if (reason) req.denial_reason = reason;
    _dirty = true;
    window.App.showToast(`Denied PTO request for ${emp.name}`);
    _render();
  }

  function updatePolicy(typeId, field, value) {
    if (!_data.policies[typeId]) _data.policies[typeId] = {};
    _data.policies[typeId][field] = field === 'accrual_period' ? value : (parseFloat(value) || 0);
    _dirty = true; _render();
  }

  async function save() {
    window.App.showSpinner();
    try { await API.savePto(_data); _dirty = false; window.App.showToast('PTO data saved'); _render(); }
    catch (e) { window.App.showError('Save failed: ' + e.message); }
    finally { window.App.hideSpinner(); }
  }

  return { load, save, switchTab, selectEmployee, updateBalance, submitRequest, updateRequest, removeRequest, approveRequest, denyRequest, updatePolicy };
})();

window.PtoPage = PtoPage;
