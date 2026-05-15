/**
 * newEmployee.js — New Employee Onboarding Workflow
 * Manages complete onboarding checklists for USA and Mexico hires.
 * Tabs: Dashboard | Active Onboarding | New Hire Form
 */
const NewEmployeePage = (() => {
  let _hires = [];
  let _activeTab = 'dashboard';
  let _selectedHireId = null;
  let _taskFilter = 'all'; // all | pending | overdue | completed

  const _esc = s => String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // ── Task templates ────────────────────────────────────────────────────────

  const TASK_TEMPLATES = {
    USA: [
      // Documents
      { cat: 'Documents', name: 'Offer Letter — signed copy received',            resp: 'HR',        daysOffset: -7,  country: 'USA' },
      { cat: 'Documents', name: 'I-9 Employment Eligibility Verification',         resp: 'HR',        daysOffset:  1,  country: 'USA' },
      { cat: 'Documents', name: 'W-4 Federal Tax Withholding Form',                resp: 'New Hire',  daysOffset:  1,  country: 'USA' },
      { cat: 'Documents', name: 'State Tax Withholding Form',                      resp: 'New Hire',  daysOffset:  1,  country: 'USA' },
      { cat: 'Documents', name: 'Direct Deposit Authorization',                    resp: 'New Hire',  daysOffset:  1,  country: 'USA' },
      { cat: 'Documents', name: 'Employee Handbook Acknowledgment (signed)',        resp: 'New Hire',  daysOffset:  1,  country: 'USA' },
      { cat: 'Documents', name: 'Non-Disclosure Agreement (NDA)',                  resp: 'HR',        daysOffset:  1,  country: 'USA' },
      { cat: 'Documents', name: 'Non-Compete Agreement',                           resp: 'HR',        daysOffset:  1,  country: 'USA' },
      { cat: 'Documents', name: 'Background Check — consent & completion',         resp: 'HR',        daysOffset: -14, country: 'USA' },
      { cat: 'Documents', name: 'Drug Test — consent & result received',           resp: 'HR',        daysOffset: -7,  country: 'USA' },
      { cat: 'Documents', name: 'Emergency Contact Form',                          resp: 'New Hire',  daysOffset:  1,  country: 'USA' },
      { cat: 'Documents', name: 'Benefits Enrollment Form',                        resp: 'New Hire',  daysOffset:  3,  country: 'USA' },
      { cat: 'Documents', name: 'Photo ID / Government Document Copy',             resp: 'HR',        daysOffset:  1,  country: 'USA' },
      // Payroll & Benefits
      { cat: 'Payroll & Benefits', name: 'Added to Gusto Payroll System',          resp: 'Finance',   daysOffset: -3,  country: 'USA' },
      { cat: 'Payroll & Benefits', name: 'Health Insurance Enrollment',            resp: 'HR',        daysOffset:  3,  country: 'USA' },
      { cat: 'Payroll & Benefits', name: '401(k) Enrollment Offer Sent',           resp: 'HR',        daysOffset:  3,  country: 'USA' },
      { cat: 'Payroll & Benefits', name: 'First Paycheck Verified',                resp: 'Finance',   daysOffset: 15,  country: 'USA' },
      // IT & System Access
      { cat: 'IT & System Access', name: 'Company Email Account Created',          resp: 'IT',        daysOffset: -1,  country: 'USA' },
      { cat: 'IT & System Access', name: 'Microsoft 365 / Teams Setup',            resp: 'IT',        daysOffset: -1,  country: 'USA' },
      { cat: 'IT & System Access', name: 'TMST System Access Granted',             resp: 'IT',        daysOffset:  1,  country: 'USA' },
      { cat: 'IT & System Access', name: 'Tableau / Reporting Access',             resp: 'IT',        daysOffset:  3,  country: 'USA' },
      { cat: 'IT & System Access', name: 'Laptop / Hardware Assigned',             resp: 'IT',        daysOffset: -1,  country: 'USA' },
      { cat: 'IT & System Access', name: 'VPN Access Configured',                  resp: 'IT',        daysOffset:  1,  country: 'USA' },
      { cat: 'IT & System Access', name: 'Phone Setup',                            resp: 'IT',        daysOffset:  1,  country: 'USA' },
      // Operations
      { cat: 'Operations & Workspace', name: 'Workspace / Desk Setup',             resp: 'Manager',   daysOffset: -1,  country: 'USA' },
      { cat: 'Operations & Workspace', name: 'Security Badge / Key Card Issued',   resp: 'Operations',daysOffset:  1,  country: 'USA' },
      { cat: 'Operations & Workspace', name: 'Parking Permit',                     resp: 'Operations',daysOffset:  1,  country: 'USA' },
      { cat: 'Operations & Workspace', name: 'Uniform / PPE Assignment',           resp: 'Operations',daysOffset:  1,  country: 'USA' },
      { cat: 'Operations & Workspace', name: 'Safety Training Completed',          resp: 'Operations',daysOffset:  3,  country: 'USA' },
      { cat: 'Operations & Workspace', name: 'Facility Tour & Security Briefing',  resp: 'HR',        daysOffset:  1,  country: 'USA' },
      // Training & Induction
      { cat: 'Training & Induction', name: 'Company Overview — Mission & Values',  resp: 'HR',        daysOffset:  1,  country: 'USA' },
      { cat: 'Training & Induction', name: 'Org Chart & Team Introductions',       resp: 'Manager',   daysOffset:  1,  country: 'USA' },
      { cat: 'Training & Induction', name: 'Department-Specific Onboarding',       resp: 'Manager',   daysOffset:  3,  country: 'USA' },
      { cat: 'Training & Induction', name: 'TMST System Training',                 resp: 'IT',        daysOffset:  5,  country: 'USA' },
      { cat: 'Training & Induction', name: 'Compliance & Ethics Training',         resp: 'HR',        daysOffset:  3,  country: 'USA' },
      { cat: 'Training & Induction', name: 'Customer Service Standards Training',  resp: 'Manager',   daysOffset:  5,  country: 'USA' },
      { cat: 'Training & Induction', name: '30-Day Check-In Meeting',              resp: 'HR',        daysOffset: 30,  country: 'USA' },
      { cat: 'Training & Induction', name: '60-Day Progress Review',               resp: 'Manager',   daysOffset: 60,  country: 'USA' },
      { cat: 'Training & Induction', name: '90-Day Performance Review',            resp: 'HR',        daysOffset: 90,  country: 'USA' },
    ],
    Mexico: [
      // Documents
      { cat: 'Documents', name: 'Contrato Individual de Trabajo (firmado)',        resp: 'HR',        daysOffset: -3,  country: 'Mexico' },
      { cat: 'Documents', name: 'Alta en IMSS',                                    resp: 'Finance',   daysOffset:  1,  country: 'Mexico' },
      { cat: 'Documents', name: 'Afiliación INFONAVIT',                            resp: 'Finance',   daysOffset:  1,  country: 'Mexico' },
      { cat: 'Documents', name: 'CURP — verificación de documento',                resp: 'HR',        daysOffset:  1,  country: 'Mexico' },
      { cat: 'Documents', name: 'RFC con Homoclave',                               resp: 'New Hire',  daysOffset:  1,  country: 'Mexico' },
      { cat: 'Documents', name: 'Acta de Nacimiento (copia)',                      resp: 'New Hire',  daysOffset:  1,  country: 'Mexico' },
      { cat: 'Documents', name: 'Comprobante de Domicilio',                        resp: 'New Hire',  daysOffset:  1,  country: 'Mexico' },
      { cat: 'Documents', name: 'Estado de Cuenta Bancario (SPEI)',                resp: 'New Hire',  daysOffset:  1,  country: 'Mexico' },
      { cat: 'Documents', name: 'Constancia de Situación Fiscal (SAT)',            resp: 'New Hire',  daysOffset:  1,  country: 'Mexico' },
      { cat: 'Documents', name: 'Carta de No Antecedentes Penales',                resp: 'New Hire',  daysOffset: -7,  country: 'Mexico' },
      { cat: 'Documents', name: 'Convenio de Confidencialidad (NDA)',              resp: 'HR',        daysOffset:  1,  country: 'Mexico' },
      { cat: 'Documents', name: 'Reglamento Interior de Trabajo (firmado)',        resp: 'New Hire',  daysOffset:  1,  country: 'Mexico' },
      { cat: 'Documents', name: 'Fotografías (fondo blanco, 2x)',                  resp: 'New Hire',  daysOffset:  1,  country: 'Mexico' },
      // Payroll & Benefits
      { cat: 'Payroll & Benefits', name: 'Dado de alta en nómina',                 resp: 'Finance',   daysOffset: -3,  country: 'Mexico' },
      { cat: 'Payroll & Benefits', name: 'Cuenta bancaria SPEI configurada',       resp: 'Finance',   daysOffset:  1,  country: 'Mexico' },
      { cat: 'Payroll & Benefits', name: 'Deducciones IMSS configuradas',          resp: 'Finance',   daysOffset:  1,  country: 'Mexico' },
      { cat: 'Payroll & Benefits', name: 'Número IMSS confirmado en sistema',      resp: 'HR',        daysOffset:  3,  country: 'Mexico' },
      { cat: 'Payroll & Benefits', name: 'Primer pago verificado',                 resp: 'Finance',   daysOffset: 15,  country: 'Mexico' },
      // IT & System Access
      { cat: 'IT & System Access', name: 'Cuenta de correo corporativo creada',   resp: 'IT',        daysOffset: -1,  country: 'Mexico' },
      { cat: 'IT & System Access', name: 'Microsoft 365 / Teams configurado',     resp: 'IT',        daysOffset: -1,  country: 'Mexico' },
      { cat: 'IT & System Access', name: 'Acceso a TMST otorgado',                resp: 'IT',        daysOffset:  1,  country: 'Mexico' },
      { cat: 'IT & System Access', name: 'Laptop / Equipo asignado',              resp: 'IT',        daysOffset: -1,  country: 'Mexico' },
      { cat: 'IT & System Access', name: 'VPN configurada',                        resp: 'IT',        daysOffset:  1,  country: 'Mexico' },
      // Operations
      { cat: 'Operations & Workspace', name: 'Espacio de trabajo preparado',      resp: 'Manager',   daysOffset: -1,  country: 'Mexico' },
      { cat: 'Operations & Workspace', name: 'Gafete / Acceso a instalaciones',   resp: 'Operations',daysOffset:  1,  country: 'Mexico' },
      { cat: 'Operations & Workspace', name: 'Uniformes / EPP asignados',         resp: 'Operations',daysOffset:  1,  country: 'Mexico' },
      { cat: 'Operations & Workspace', name: 'Capacitación en seguridad',         resp: 'Operations',daysOffset:  3,  country: 'Mexico' },
      { cat: 'Operations & Workspace', name: 'Recorrido por instalaciones',       resp: 'HR',        daysOffset:  1,  country: 'Mexico' },
      // Training & Induction
      { cat: 'Training & Induction', name: 'Inducción — Misión, Visión y Valores','resp': 'HR',      daysOffset:  1,  country: 'Mexico' },
      { cat: 'Training & Induction', name: 'Organigrama e introducción al equipo','resp': 'Manager', daysOffset:  1,  country: 'Mexico' },
      { cat: 'Training & Induction', name: 'Capacitación por área / puesto',      resp: 'Manager',   daysOffset:  3,  country: 'Mexico' },
      { cat: 'Training & Induction', name: 'Capacitación en sistema TMST',        resp: 'IT',        daysOffset:  5,  country: 'Mexico' },
      { cat: 'Training & Induction', name: 'Capacitación en ética y compliance',  resp: 'HR',        daysOffset:  3,  country: 'Mexico' },
      { cat: 'Training & Induction', name: 'Junta de seguimiento — 30 días',      resp: 'HR',        daysOffset: 30,  country: 'Mexico' },
      { cat: 'Training & Induction', name: 'Revisión de avance — 60 días',        resp: 'Manager',   daysOffset: 60,  country: 'Mexico' },
      { cat: 'Training & Induction', name: 'Evaluación de desempeño — 90 días',   resp: 'HR',        daysOffset: 90,  country: 'Mexico' },
    ],
  };

  const CAT_ICONS = {
    'Documents':           '📄',
    'Payroll & Benefits':  '💰',
    'IT & System Access':  '💻',
    'Operations & Workspace': '🏢',
    'Training & Induction':'🎓',
  };

  const RESP_COLORS = {
    'HR':         '#2563EB',
    'Finance':    '#D97706',
    'IT':         '#7C3AED',
    'Manager':    '#059669',
    'Operations': '#0891B2',
    'New Hire':   '#DC2626',
  };

  const STATUS_COLORS = {
    pending:     { bg: '#F3F4F6', text: '#6B7280',  label: 'Pending' },
    in_progress: { bg: '#FEF3C7', text: '#D97706',  label: 'In Progress' },
    completed:   { bg: '#DCFCE7', text: '#16A34A',  label: 'Completed' },
    waived:      { bg: '#F1F5F9', text: '#94A3B8',  label: 'Waived' },
  };

  // ── Utilities ─────────────────────────────────────────────────────────────

  function _addDays(dateStr, days) {
    const d = new Date(dateStr);
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  }

  function _today() { return new Date().toISOString().slice(0, 10); }

  function _isOverdue(task) {
    return task.status !== 'completed' && task.status !== 'waived' &&
           task.due_date && task.due_date < _today();
  }

  function _hireStats(hire) {
    const tasks = hire.tasks || [];
    const total     = tasks.length;
    const completed = tasks.filter(t => t.status === 'completed').length;
    const waived    = tasks.filter(t => t.status === 'waived').length;
    const overdue   = tasks.filter(_isOverdue).length;
    const pending   = tasks.filter(t => t.status === 'pending').length;
    const inProg    = tasks.filter(t => t.status === 'in_progress').length;
    const pct       = total ? Math.round((completed + waived) / total * 100) : 0;
    return { total, completed, waived, overdue, pending, inProg, pct };
  }

  function _buildTasks(country, startDate) {
    const templates = TASK_TEMPLATES[country] || TASK_TEMPLATES.USA;
    return templates.map((t, i) => ({
      id:       `task-${i}-${Date.now()}`,
      cat:      t.cat,
      name:     t.name,
      resp:     t.resp,
      due_date: _addDays(startDate, t.daysOffset),
      status:   'pending',
      notes:    '',
    }));
  }

  // ── Load ──────────────────────────────────────────────────────────────────

  async function load() {
    try { _hires = await API.getNewHires(); } catch { _hires = []; }
    _render();
  }

  // ── Render ────────────────────────────────────────────────────────────────

  function _render() {
    const c = document.getElementById('newEmployeeContent');
    if (!c) return;

    const TABS = [
      { id: 'dashboard',  label: 'Dashboard',         icon: '📊' },
      { id: 'onboarding', label: 'Active Onboarding',  icon: '📋' },
      { id: 'new',        label: '+ New Hire',         icon: '➕' },
    ];

    let html = `<div class="strat-year-tabs" style="margin-bottom:20px">`;
    TABS.forEach(t => {
      html += `<button class="strat-year-tab${t.id === _activeTab ? ' active' : ''}"
        onclick="window.NewEmployeePage.setTab('${t.id}')">
        <span class="strat-year-num">${t.icon}</span>
        <span class="strat-year-label">${t.label}</span>
      </button>`;
    });
    html += `</div>`;

    if (_activeTab === 'dashboard')   html += _renderDashboard();
    else if (_activeTab === 'onboarding') html += _renderOnboarding();
    else html += _renderNewHireForm();

    c.innerHTML = html;
  }

  // ── Dashboard ─────────────────────────────────────────────────────────────

  function _renderDashboard() {
    const active    = _hires.filter(h => h.status === 'active');
    const completed = _hires.filter(h => h.status === 'completed');
    const allPending  = active.flatMap(h => (h.tasks||[]).filter(t => t.status === 'pending'));
    const allOverdue  = active.flatMap(h => (h.tasks||[]).filter(_isOverdue));
    const allInProg   = active.flatMap(h => (h.tasks||[]).filter(t => t.status === 'in_progress'));

    let html = `<div class="kpi-row">
      <div class="kpi-card blue"><div class="kpi-label">Active Onboarding</div><div class="kpi-value">${active.length}</div></div>
      <div class="kpi-card green"><div class="kpi-label">Completed This Year</div><div class="kpi-value">${completed.length}</div></div>
      <div class="kpi-card yellow"><div class="kpi-label">Tasks In Progress</div><div class="kpi-value">${allInProg.length}</div></div>
      <div class="kpi-card" style="background:#FEF2F2;border-color:#FECACA"><div class="kpi-label" style="color:#DC2626">Overdue Tasks</div><div class="kpi-value" style="color:#DC2626">${allOverdue.length}</div></div>
      <div class="kpi-card navy"><div class="kpi-label">Pending Tasks (Total)</div><div class="kpi-value">${allPending.length}</div></div>
    </div>`;

    if (active.length === 0) {
      html += `<div class="empty-state" style="margin-top:32px">
        <div class="empty-state-icon">🚀</div>
        <div class="empty-state-title">No Active Onboarding</div>
        <div class="empty-state-desc">Start a new hire workflow to track all onboarding tasks, documents, and training.</div>
        <button class="empty-state-btn" onclick="window.NewEmployeePage.setTab('new')">+ Start New Hire</button>
      </div>`;
      return html;
    }

    // Per-hire summary cards
    html += `<div style="font-size:11px;font-weight:700;color:#374151;text-transform:uppercase;letter-spacing:0.5px;margin:20px 0 12px">Active New Hires — Onboarding Status</div>`;
    html += `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:16px">`;

    active.forEach(hire => {
      const st = _hireStats(hire);
      const overdueT = (hire.tasks||[]).filter(_isOverdue);
      const nextTasks = (hire.tasks||[])
        .filter(t => t.status !== 'completed' && t.status !== 'waived')
        .sort((a,b) => (a.due_date||'').localeCompare(b.due_date||''))
        .slice(0, 3);
      const barColor = st.pct >= 80 ? '#16A34A' : st.pct >= 50 ? '#F59E0B' : '#2563EB';
      const countryFlag = hire.country === 'Mexico' ? '🇲🇽' : '🇺🇸';

      html += `<div style="background:white;border:1px solid #E5E7EB;border-radius:12px;padding:16px;box-shadow:0 1px 4px #0001">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:10px">
          <div>
            <div style="font-size:14px;font-weight:700;color:#1F2937">${countryFlag} ${_esc(hire.full_name)}</div>
            <div style="font-size:11px;color:#6B7280;margin-top:2px">${_esc(hire.position)} · ${_esc(hire.department)}</div>
            <div style="font-size:11px;color:#6B7280">Start: <strong>${hire.start_date || '—'}</strong> · ${_esc(hire.hiring_company || '')}</div>
          </div>
          <div style="text-align:right">
            <div style="font-size:22px;font-weight:800;color:${barColor}">${st.pct}%</div>
            <div style="font-size:9px;color:#9CA3AF;text-transform:uppercase">Complete</div>
          </div>
        </div>
        <div style="background:#F3F4F6;border-radius:4px;height:6px;overflow:hidden;margin-bottom:10px">
          <div style="width:${st.pct}%;height:100%;background:${barColor};transition:width 0.3s"></div>
        </div>
        <div style="display:flex;gap:10px;font-size:10px;margin-bottom:12px">
          <span style="color:#16A34A">✔ ${st.completed} done</span>
          <span style="color:#D97706">⟳ ${st.inProg} in progress</span>
          <span style="color:#6B7280">○ ${st.pending} pending</span>
          ${overdueT.length ? `<span style="color:#DC2626;font-weight:700">⚠ ${overdueT.length} overdue</span>` : ''}
        </div>
        ${overdueT.length ? `<div style="background:#FEF2F2;border:1px solid #FECACA;border-radius:6px;padding:8px;margin-bottom:10px;font-size:10px">
          <div style="font-weight:700;color:#DC2626;margin-bottom:4px">⚠ Overdue</div>
          ${overdueT.slice(0,2).map(t => `<div style="color:#DC2626">• ${_esc(t.name)} (due ${t.due_date})</div>`).join('')}
          ${overdueT.length > 2 ? `<div style="color:#DC2626">…and ${overdueT.length-2} more</div>` : ''}
        </div>` : ''}
        ${nextTasks.length ? `<div style="font-size:10px;font-weight:700;color:#374151;margin-bottom:4px">NEXT UP</div>
        ${nextTasks.map(t => `<div style="display:flex;align-items:center;gap:6px;font-size:10px;color:#374151;padding:3px 0;border-bottom:1px solid #F9FAFB">
          <span style="width:6px;height:6px;border-radius:50%;background:${RESP_COLORS[t.resp]||'#94A3B8'};flex-shrink:0"></span>
          <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${_esc(t.name)}</span>
          <span style="color:#9CA3AF;white-space:nowrap">${t.due_date||'—'}</span>
          <span style="font-size:9px;padding:1px 5px;border-radius:8px;background:${RESP_COLORS[t.resp]||'#E5E7EB'}22;color:${RESP_COLORS[t.resp]||'#6B7280'}">${t.resp}</span>
        </div>`).join('')}` : ''}
        <div style="display:flex;gap:8px;margin-top:12px">
          <button onclick="window.NewEmployeePage.openHire('${hire.id}')"
            style="flex:1;padding:6px;border-radius:6px;border:none;background:#2563EB;color:#fff;font-size:11px;font-weight:600;cursor:pointer;font-family:inherit">
            View Details
          </button>
          <button onclick="window.NewEmployeePage.sendEmail('${hire.id}','summary')"
            style="padding:6px 10px;border-radius:6px;border:1px solid #D1D5DB;background:#fff;color:#374151;font-size:11px;cursor:pointer;font-family:inherit" title="Send status email">
            ✉ Email
          </button>
        </div>
      </div>`;
    });

    html += `</div>`;

    // Overdue tasks table
    if (allOverdue.length > 0) {
      html += `<div class="table-card" style="margin-top:24px">
        <div class="table-header"><div class="table-header-title" style="color:#DC2626">⚠ Overdue Tasks Across All Hires</div></div>
        <div class="table-wrap"><table><thead><tr>
          <th>New Hire</th><th>Task</th><th>Category</th><th>Responsible</th><th>Due Date</th><th>Days Overdue</th><th style="text-align:center">Action</th>
        </tr></thead><tbody>`;
      active.forEach(hire => {
        (hire.tasks||[]).filter(_isOverdue).forEach(task => {
          const days = Math.ceil((new Date(_today()) - new Date(task.due_date)) / 86400000);
          html += `<tr>
            <td style="font-weight:600">${_esc(hire.full_name)}</td>
            <td>${_esc(task.name)}</td>
            <td>${CAT_ICONS[task.cat]||''} ${_esc(task.cat)}</td>
            <td><span style="padding:2px 8px;border-radius:10px;font-size:10px;font-weight:700;background:${RESP_COLORS[task.resp]||'#94A3B8'}22;color:${RESP_COLORS[task.resp]||'#6B7280'}">${task.resp}</span></td>
            <td style="color:#DC2626">${task.due_date}</td>
            <td style="color:#DC2626;font-weight:700">${days}d</td>
            <td style="text-align:center">
              <button onclick="window.NewEmployeePage.openHire('${hire.id}')"
                style="font-size:10px;padding:3px 8px;border-radius:4px;border:none;background:#2563EB;color:#fff;cursor:pointer;font-family:inherit">Open</button>
            </td>
          </tr>`;
        });
      });
      html += `</tbody></table></div></div>`;
    }

    return html;
  }

  // ── Active Onboarding (list + detail) ─────────────────────────────────────

  function _renderOnboarding() {
    if (_selectedHireId) {
      const hire = _hires.find(h => h.id === _selectedHireId);
      if (hire) return _renderHireDetail(hire);
    }

    if (_hires.length === 0) {
      return `<div class="empty-state">
        <div class="empty-state-icon">📋</div>
        <div class="empty-state-title">No Onboarding Records</div>
        <div class="empty-state-desc">Start a new hire to generate the onboarding checklist.</div>
        <button class="empty-state-btn" onclick="window.NewEmployeePage.setTab('new')">+ Start New Hire</button>
      </div>`;
    }

    // Filter bar
    let html = `<div style="display:flex;gap:8px;margin-bottom:16px;align-items:center">
      ${['all','active','completed'].map(f =>
        `<button onclick="window.NewEmployeePage.setFilter('${f}')"
          style="padding:5px 14px;border-radius:6px;border:1px solid #D1D5DB;font-size:11px;font-weight:600;cursor:pointer;font-family:inherit;background:${_taskFilter===f?'#2563EB':'#fff'};color:${_taskFilter===f?'#fff':'#374151'}">
          ${f.charAt(0).toUpperCase()+f.slice(1)}
        </button>`
      ).join('')}
      <div style="flex:1"></div>
      <button onclick="window.NewEmployeePage.setTab('new')"
        style="padding:5px 14px;border-radius:6px;border:none;background:#2563EB;color:#fff;font-size:11px;font-weight:600;cursor:pointer;font-family:inherit">
        + New Hire
      </button>
    </div>`;

    const shown = _taskFilter === 'active' ? _hires.filter(h => h.status==='active')
                : _taskFilter === 'completed' ? _hires.filter(h => h.status==='completed')
                : _hires;

    html += `<div class="table-card"><div class="table-wrap"><table>
      <thead><tr>
        <th>Name</th><th>Country</th><th>Position</th><th>Department</th><th>Start Date</th>
        <th>Hiring Company</th><th style="text-align:center">Status</th>
        <th style="text-align:right">Progress</th><th style="text-align:center">Actions</th>
      </tr></thead><tbody>`;

    shown.forEach(hire => {
      const st = _hireStats(hire);
      const barColor = st.pct >= 80 ? '#16A34A' : st.pct >= 50 ? '#F59E0B' : '#2563EB';
      const statusBadge = hire.status === 'completed'
        ? 'background:#DCFCE7;color:#16A34A'
        : hire.status === 'cancelled'
        ? 'background:#FEE2E2;color:#DC2626'
        : 'background:#DBEAFE;color:#2563EB';
      const overdueCount = (hire.tasks||[]).filter(_isOverdue).length;
      html += `<tr>
        <td class="label-cell">${hire.country === 'Mexico' ? '🇲🇽' : '🇺🇸'} ${_esc(hire.full_name)}</td>
        <td style="font-size:11px">${_esc(hire.country)}</td>
        <td style="font-size:11px">${_esc(hire.position)}</td>
        <td style="font-size:11px">${_esc(hire.department)}</td>
        <td style="font-size:11px">${hire.start_date||'—'}</td>
        <td style="font-size:10px;color:#6B7280">${_esc(hire.hiring_company||'')}</td>
        <td style="text-align:center">
          <span style="padding:2px 8px;border-radius:10px;font-size:10px;font-weight:600;${statusBadge}">${hire.status}</span>
          ${overdueCount ? `<span style="display:block;font-size:9px;color:#DC2626;font-weight:700">${overdueCount} overdue</span>` : ''}
        </td>
        <td style="text-align:right;min-width:120px">
          <div style="display:flex;align-items:center;gap:6px">
            <div style="flex:1;background:#F3F4F6;border-radius:3px;height:5px;overflow:hidden">
              <div style="width:${st.pct}%;height:100%;background:${barColor}"></div>
            </div>
            <span style="font-size:11px;font-weight:700;color:${barColor};white-space:nowrap">${st.pct}%</span>
          </div>
        </td>
        <td style="text-align:center;white-space:nowrap">
          <button onclick="window.NewEmployeePage.openHire('${hire.id}')"
            style="background:none;border:none;cursor:pointer;font-size:13px" title="View checklist">📋</button>
          <button onclick="window.NewEmployeePage.sendEmail('${hire.id}','summary')"
            style="background:none;border:none;cursor:pointer;font-size:13px" title="Send email">✉️</button>
          <button onclick="window.NewEmployeePage.deleteHire('${hire.id}')"
            style="background:none;border:none;cursor:pointer;font-size:13px" title="Delete">🗑️</button>
        </td>
      </tr>`;
    });

    html += `</tbody></table></div></div>`;
    return html;
  }

  // ── Hire Detail / Checklist ───────────────────────────────────────────────

  function _renderHireDetail(hire) {
    const st = _hireStats(hire);
    const barColor = st.pct >= 80 ? '#16A34A' : st.pct >= 50 ? '#F59E0B' : '#2563EB';
    const flag = hire.country === 'Mexico' ? '🇲🇽' : '🇺🇸';

    const cats = [...new Set((hire.tasks||[]).map(t => t.cat))];

    let html = `
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:20px">
      <button onclick="window.NewEmployeePage.closeHire()"
        style="padding:5px 12px;border-radius:6px;border:1px solid #D1D5DB;background:#fff;font-size:12px;cursor:pointer;font-family:inherit">
        ← Back
      </button>
      <div style="flex:1">
        <div style="font-size:16px;font-weight:700;color:#1F2937">${flag} ${_esc(hire.full_name)}</div>
        <div style="font-size:11px;color:#6B7280">${_esc(hire.position)} · ${_esc(hire.department)} · Start: <strong>${hire.start_date||'—'}</strong></div>
      </div>
      <div style="text-align:right">
        <div style="font-size:24px;font-weight:800;color:${barColor}">${st.pct}%</div>
        <div style="font-size:9px;color:#9CA3AF">Complete</div>
      </div>
    </div>

    <!-- Progress bar -->
    <div style="background:#F3F4F6;border-radius:6px;height:8px;overflow:hidden;margin-bottom:12px">
      <div style="width:${st.pct}%;height:100%;background:${barColor};transition:width 0.3s"></div>
    </div>
    <div style="display:flex;gap:16px;font-size:10px;margin-bottom:20px;flex-wrap:wrap">
      <span style="color:#16A34A">✔ ${st.completed} completed</span>
      <span style="color:#D97706">⟳ ${st.inProg} in progress</span>
      <span style="color:#6B7280">○ ${st.pending} pending</span>
      ${st.overdue ? `<span style="color:#DC2626;font-weight:700">⚠ ${st.overdue} overdue</span>` : ''}
      <span style="color:#94A3B8">⊘ ${st.waived} waived</span>
    </div>

    <!-- Hire info + email actions -->
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px">
      <div style="background:#F8FAFC;border:1px solid #E5E7EB;border-radius:10px;padding:14px">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#6B7280;margin-bottom:10px">Hire Information</div>
        ${[
          ['Country',        flag + ' ' + hire.country],
          ['Hiring Company', hire.hiring_company],
          ['Supervisor',     hire.supervisor],
          ['Work Location',  hire.work_location],
          ['HR Contact',     hire.hr_contact],
          ['IT Contact',     hire.it_contact],
          ['New Hire Email', hire.new_hire_email],
        ].map(([k,v]) => v ? `<div style="display:flex;gap:8px;font-size:11px;padding:3px 0;border-bottom:1px solid #F1F5F9">
          <span style="color:#6B7280;width:110px;flex-shrink:0">${k}</span>
          <span style="color:#1F2937;font-weight:600">${_esc(v)}</span>
        </div>` : '').join('')}
      </div>
      <div style="background:#F8FAFC;border:1px solid #E5E7EB;border-radius:10px;padding:14px">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#6B7280;margin-bottom:10px">Send Email Notifications</div>
        <div style="display:flex;flex-direction:column;gap:6px">
          ${[
            ['welcome',    '👋 Welcome Email',              'New Hire'],
            ['hr',         '📋 HR Checklist Notification',  'HR Contact'],
            ['it',         '💻 IT Setup Request',           'IT Contact'],
            ['manager',    '🤝 Manager Briefing',           'Supervisor'],
            ['reminder',   '⏰ Pending Tasks Reminder',      'All Responsible'],
            ['summary',    '📊 Full Status Report',         'HR + Supervisor'],
          ].map(([type, label, hint]) =>
            `<button onclick="window.NewEmployeePage.sendEmail('${hire.id}','${type}')"
              style="padding:6px 10px;border-radius:6px;border:1px solid #D1D5DB;background:#fff;font-size:11px;text-align:left;cursor:pointer;font-family:inherit;display:flex;justify-content:space-between;align-items:center">
              <span>${label}</span>
              <span style="font-size:9px;color:#9CA3AF">→ ${hint}</span>
            </button>`
          ).join('')}
        </div>
      </div>
    </div>

    <!-- Mark all completed button -->
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-bottom:16px">
      <select onchange="window.NewEmployeePage.updateHireStatus('${hire.id}',this.value)"
        style="padding:5px 10px;border-radius:6px;border:1px solid #D1D5DB;font-size:11px;font-family:inherit;background:#fff">
        <option value="active"${hire.status==='active'?' selected':''}>Active</option>
        <option value="completed"${hire.status==='completed'?' selected':''}>Completed</option>
        <option value="cancelled"${hire.status==='cancelled'?' selected':''}>Cancelled</option>
      </select>
    </div>`;

    // Task categories
    cats.forEach(cat => {
      const catTasks = (hire.tasks||[]).filter(t => t.cat === cat);
      const catDone  = catTasks.filter(t => t.status === 'completed').length;
      const catOver  = catTasks.filter(_isOverdue).length;
      const catPct   = catTasks.length ? Math.round(catDone / catTasks.length * 100) : 0;

      html += `<div style="background:white;border:1px solid #E5E7EB;border-radius:10px;margin-bottom:14px;overflow:hidden">
        <div style="padding:12px 16px;background:#F8FAFC;border-bottom:1px solid #E5E7EB;display:flex;align-items:center;gap:10px">
          <span style="font-size:16px">${CAT_ICONS[cat]||'📌'}</span>
          <span style="font-size:13px;font-weight:700;color:#1F2937;flex:1">${cat}</span>
          <span style="font-size:11px;color:#6B7280">${catDone}/${catTasks.length}</span>
          ${catOver ? `<span style="font-size:10px;color:#DC2626;font-weight:700">⚠ ${catOver} overdue</span>` : ''}
          <span style="font-size:11px;font-weight:700;color:${catPct===100?'#16A34A':'#6B7280'}">${catPct}%</span>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:11px">
          <thead><tr style="border-bottom:1px solid #F3F4F6">
            <th style="padding:8px 12px;text-align:left;color:#6B7280;font-weight:600;width:28px"></th>
            <th style="padding:8px 12px;text-align:left;color:#6B7280;font-weight:600">Task</th>
            <th style="padding:8px 12px;text-align:left;color:#6B7280;font-weight:600;width:90px">Responsible</th>
            <th style="padding:8px 12px;text-align:left;color:#6B7280;font-weight:600;width:90px">Due Date</th>
            <th style="padding:8px 12px;text-align:left;color:#6B7280;font-weight:600;width:110px">Status</th>
            <th style="padding:8px 12px;text-align:left;color:#6B7280;font-weight:600">Notes</th>
            <th style="padding:8px 12px;text-align:left;color:#6B7280;font-weight:600;width:130px">Documents</th>
          </tr></thead><tbody>`;

      catTasks.forEach((task, ti) => {
        const globalIdx = (hire.tasks||[]).indexOf(task);
        const overdue = _isOverdue(task);
        const sc = STATUS_COLORS[task.status] || STATUS_COLORS.pending;
        const docs = task.documents || [];
        const rowBg = overdue && task.status !== 'completed' ? 'background:#FFF7F7' : '';

        html += `<tr style="border-bottom:${docs.length ? 'none' : '1px solid #F9FAFB'};${rowBg}">
          <td style="padding:6px 12px;text-align:center">
            <input type="checkbox" ${task.status==='completed'?'checked':''} style="accent-color:#16A34A;cursor:pointer"
              onchange="window.NewEmployeePage.toggleTask('${hire.id}',${globalIdx},this.checked)">
          </td>
          <td style="padding:6px 12px;${task.status==='completed'?'text-decoration:line-through;color:#9CA3AF':''}">
            ${overdue && task.status !== 'completed' ? '<span style="color:#DC2626;font-weight:700">⚠ </span>' : ''}${_esc(task.name)}
          </td>
          <td style="padding:6px 12px">
            <span style="padding:2px 7px;border-radius:8px;font-size:9px;font-weight:700;background:${RESP_COLORS[task.resp]||'#94A3B8'}22;color:${RESP_COLORS[task.resp]||'#6B7280'}">
              ${task.resp}
            </span>
          </td>
          <td style="padding:6px 12px;${overdue && task.status !== 'completed' ? 'color:#DC2626;font-weight:700' : 'color:#6B7280'}">
            <input type="date" value="${task.due_date||''}" style="border:none;background:transparent;font-size:11px;color:inherit;cursor:pointer;font-family:inherit;width:92px"
              onchange="window.NewEmployeePage.updateTask('${hire.id}',${globalIdx},'due_date',this.value)">
          </td>
          <td style="padding:6px 12px">
            <select style="padding:2px 6px;border-radius:6px;border:1px solid ${sc.bg};background:${sc.bg};color:${sc.text};font-size:10px;font-family:inherit;cursor:pointer"
              onchange="window.NewEmployeePage.updateTask('${hire.id}',${globalIdx},'status',this.value)">
              ${Object.entries(STATUS_COLORS).map(([v,s]) =>
                `<option value="${v}"${task.status===v?' selected':''}>${s.label}</option>`
              ).join('')}
            </select>
          </td>
          <td style="padding:6px 8px">
            <input type="text" value="${_esc(task.notes||'')}" placeholder="Add note…"
              style="width:100%;border:none;background:transparent;font-size:10px;color:#6B7280;font-family:inherit;outline:none"
              onchange="window.NewEmployeePage.updateTask('${hire.id}',${globalIdx},'notes',this.value)">
          </td>
          <td style="padding:6px 8px">
            <button onclick="window.NewEmployeePage.uploadDoc('${hire.id}','${task.id}')"
              style="padding:2px 8px;border-radius:4px;border:1px solid #D1D5DB;background:#F9FAFB;
                     font-size:10px;cursor:pointer;font-family:inherit;color:#374151;white-space:nowrap">
              📎 Upload
            </button>
            ${docs.length ? `<span style="font-size:9px;color:#6B7280;margin-left:4px">${docs.length} file${docs.length>1?'s':''}</span>` : ''}
          </td>
        </tr>`;

        // Inline document list row (shown only when there are docs)
        if (docs.length) {
          html += `<tr style="border-bottom:1px solid #F9FAFB;${rowBg}">
            <td></td>
            <td colspan="6" style="padding:4px 12px 8px">
              <div style="display:flex;flex-wrap:wrap;gap:6px">
                ${docs.map(d => `
                  <div style="display:flex;align-items:center;gap:5px;background:#F0F9FF;
                              border:1px solid #BAE6FD;border-radius:5px;padding:3px 8px;font-size:10px">
                    <span style="color:#0369A1;cursor:pointer;font-weight:600"
                      onclick="window.NewEmployeePage.openDoc('${_esc(d.path)}')">
                      📄 ${_esc(d.name)}
                    </span>
                    <span style="color:#94A3B8;font-size:9px">${d.uploaded_at||''}</span>
                    <button onclick="window.NewEmployeePage.deleteDoc('${hire.id}','${task.id}','${_esc(d.name)}')"
                      style="background:none;border:none;cursor:pointer;color:#DC2626;font-size:11px;
                             padding:0;line-height:1" title="Remove">×</button>
                  </div>`).join('')}
              </div>
            </td>
          </tr>`;
        }
      });

      html += `</tbody></table></div>`;
    });

    // Notes
    html += `<div style="background:white;border:1px solid #E5E7EB;border-radius:10px;padding:16px;margin-bottom:16px">
      <div style="font-size:11px;font-weight:700;color:#374151;margin-bottom:8px;text-transform:uppercase">Notes</div>
      <textarea style="width:100%;min-height:80px;border:1px solid #E5E7EB;border-radius:6px;padding:8px;font-size:12px;font-family:inherit;resize:vertical"
        placeholder="Add general notes about this onboarding…"
        onchange="window.NewEmployeePage.updateHireNotes('${hire.id}',this.value)">${_esc(hire.notes||'')}</textarea>
    </div>`;

    return html;
  }

  // ── New Hire Form ─────────────────────────────────────────────────────────

  function _renderNewHireForm() {
    const COMPANIES = [
      'Trade Management Solutions LP',
      'QHE Logistics Inc.',
      'QHE Logistics Mexico, S de RL de CV',
    ];
    const DEPTS = ['Executive','Finance','IT','Operations','Warehouse','Sales','Marketing','Administration'];

    return `<div style="max-width:680px;margin:0 auto">
      <div style="background:white;border:1px solid #E5E7EB;border-radius:12px;padding:28px">
        <div style="font-size:15px;font-weight:700;color:#1F2937;margin-bottom:20px">New Hire — Onboarding Setup</div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
          <div style="grid-column:1/-1">
            <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#6B7280;border-bottom:1px solid #E5E7EB;padding-bottom:6px;margin-bottom:12px">Employee Information</div>
          </div>

          ${_field('nhFullName',   'Full Name *',         'text',   'e.g. Maria Garcia', '1/-1')}
          ${_field('nhPosition',   'Position / Title *',  'text',   'e.g. Warehouse Manager')}
          ${_field('nhDepartment', 'Department *',        'select', DEPTS)}
          ${_field('nhStartDate',  'Start Date *',        'date',   '')}
          ${_select('nhCountry',   'Country *',           ['USA','Mexico'])}
          ${_select('nhHiringCo',  'Hiring Company *',    COMPANIES)}

          <div style="grid-column:1/-1;font-size:10px;font-weight:700;text-transform:uppercase;color:#6B7280;border-bottom:1px solid #E5E7EB;padding-bottom:6px;margin-top:8px;margin-bottom:4px">Contact Information</div>

          ${_field('nhNewHireEmail', 'New Hire Email',    'email',  'newhire@email.com', '1/-1')}
          ${_field('nhSupervisor',  'Supervisor Name',    'text',   'e.g. Alejandro Quintanar')}
          ${_field('nhSupEmail',    'Supervisor Email',   'email',  'supervisor@tms.com')}
          ${_field('nhHrContact',   'HR Contact Name',    'text',   'e.g. HR Manager')}
          ${_fieldWithDefault('nhHrEmail', 'HR Contact Email', 'email', 'allorente@tms-lp.com')}
          ${_field('nhItContact',   'IT Contact Name',    'text',   'e.g. IT Admin')}
          ${_field('nhItEmail',     'IT Contact Email',   'email',  'it@tms.com')}
          ${_field('nhWorkLoc',    'Work Location',       'text',   'e.g. Austin, TX', '1/-1')}
        </div>

        <div style="background:#EFF6FF;border:1px solid #BFDBFE;border-radius:8px;padding:12px;margin-top:16px;font-size:11px;color:#1D4ED8">
          <strong>Auto-generated checklist:</strong> Selecting the country will pre-populate a complete country-specific
          onboarding task list with due dates calculated from the start date. You can edit any task after creation.
        </div>

        <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:20px">
          <button onclick="window.NewEmployeePage.setTab('dashboard')"
            style="padding:8px 20px;border-radius:6px;border:1px solid #D1D5DB;background:#fff;font-size:12px;cursor:pointer;font-family:inherit">
            Cancel
          </button>
          <button onclick="window.NewEmployeePage.createHire()"
            style="padding:8px 24px;border-radius:6px;border:none;background:#2563EB;color:#fff;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">
            Create Onboarding Workflow →
          </button>
        </div>
      </div>
    </div>`;
  }

  function _field(id, label, type, placeholder, gridCol) {
    const style = gridCol ? `grid-column:${gridCol}` : '';
    if (type === 'select') {
      const opts = Array.isArray(placeholder) ? placeholder : [];
      return `<div style="${style}">
        <label style="display:block;font-size:10px;font-weight:600;color:#555;margin-bottom:4px;text-transform:uppercase;letter-spacing:0.3px">${label}</label>
        <select id="${id}" style="width:100%;padding:8px 10px;border:1px solid #D1D5DB;border-radius:6px;font-size:12px;font-family:inherit;background:#fff">
          <option value="">— Select —</option>
          ${opts.map(o => `<option value="${o}">${o}</option>`).join('')}
        </select>
      </div>`;
    }
    return `<div style="${style}">
      <label style="display:block;font-size:10px;font-weight:600;color:#555;margin-bottom:4px;text-transform:uppercase;letter-spacing:0.3px">${label}</label>
      <input type="${type}" id="${id}" placeholder="${placeholder}"
        style="width:100%;padding:8px 10px;border:1px solid #D1D5DB;border-radius:6px;font-size:12px;font-family:inherit">
    </div>`;
  }

  function _fieldWithDefault(id, label, type, defaultValue) {
    return `<div>
      <label style="display:block;font-size:10px;font-weight:600;color:#555;margin-bottom:4px;text-transform:uppercase;letter-spacing:0.3px">${label}</label>
      <input type="${type}" id="${id}" value="${defaultValue}"
        style="width:100%;padding:8px 10px;border:1px solid #D1D5DB;border-radius:6px;font-size:12px;font-family:inherit">
    </div>`;
  }

  function _select(id, label, opts) {
    return `<div>
      <label style="display:block;font-size:10px;font-weight:600;color:#555;margin-bottom:4px;text-transform:uppercase;letter-spacing:0.3px">${label}</label>
      <select id="${id}" style="width:100%;padding:8px 10px;border:1px solid #D1D5DB;border-radius:6px;font-size:12px;font-family:inherit;background:#fff">
        <option value="">— Select —</option>
        ${opts.map(o => `<option value="${o}">${o}</option>`).join('')}
      </select>
    </div>`;
  }

  // ── Actions ───────────────────────────────────────────────────────────────

  function setTab(t) { _activeTab = t; _selectedHireId = null; _render(); }
  function setFilter(f) { _taskFilter = f; _render(); }

  function openHire(id) {
    _selectedHireId = id;
    _activeTab = 'onboarding';
    _render();
  }

  function closeHire() {
    _selectedHireId = null;
    _render();
  }

  async function createHire() {
    const g = id => (document.getElementById(id)||{}).value||'';
    const fullName  = g('nhFullName').trim();
    const position  = g('nhPosition').trim();
    const dept      = g('nhDepartment');
    const startDate = g('nhStartDate');
    const country   = g('nhCountry');
    const company   = g('nhHiringCo');

    if (!fullName || !position || !dept || !startDate || !country || !company) {
      App.showError('Please fill in all required fields (*).');
      return;
    }

    const hire = {
      full_name:      fullName,
      position,
      department:     dept,
      start_date:     startDate,
      country,
      hiring_company: company,
      new_hire_email: g('nhNewHireEmail'),
      supervisor:     g('nhSupervisor'),
      supervisor_email: g('nhSupEmail'),
      hr_contact:     g('nhHrContact'),
      hr_email:       g('nhHrEmail'),
      it_contact:     g('nhItContact'),
      it_email:       g('nhItEmail'),
      work_location:  g('nhWorkLoc'),
      status:         'active',
      created_at:     _today(),
      notes:          '',
      tasks:          _buildTasks(country, startDate),
    };

    App.showSpinner();
    try {
      const res = await API.saveNewHire(hire);
      if (res.success) {
        _hires = await API.getNewHires();
        App.showToast(`Onboarding workflow created for ${fullName} (${(hire.tasks||[]).length} tasks)`);
        _selectedHireId = res.hire.id;
        _activeTab = 'onboarding';
        _render();
      }
    } catch (e) { App.showError('Failed to create: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  async function toggleTask(hireId, taskIdx, checked) {
    const hire = _hires.find(h => h.id === hireId);
    if (!hire) return;
    hire.tasks[taskIdx].status = checked ? 'completed' : 'pending';
    await _saveHire(hire);
  }

  async function updateTask(hireId, taskIdx, field, value) {
    const hire = _hires.find(h => h.id === hireId);
    if (!hire) return;
    hire.tasks[taskIdx][field] = value;
    await _saveHire(hire);
  }

  async function updateHireNotes(hireId, notes) {
    const hire = _hires.find(h => h.id === hireId);
    if (!hire) return;
    hire.notes = notes;
    await _saveHire(hire);
  }

  async function updateHireStatus(hireId, status) {
    const hire = _hires.find(h => h.id === hireId);
    if (!hire) return;
    hire.status = status;
    await _saveHire(hire);
    _render();
  }

  async function _saveHire(hire) {
    try { await API.saveNewHire(hire); } catch(e) { App.showError('Save failed: ' + e.message); }
  }

  async function deleteHire(id) {
    const hire = _hires.find(h => h.id === id);
    if (!confirm(`Delete onboarding record for "${hire?.full_name||id}"?`)) return;
    App.showSpinner();
    try {
      await API.deleteNewHire(id);
      _hires = _hires.filter(h => h.id !== id);
      App.showToast('Record deleted');
      _selectedHireId = null;
      _render();
    } catch(e) { App.showError('Delete failed: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  // ── Email ─────────────────────────────────────────────────────────────────

  async function sendEmail(hireId, type) {
    const hire = _hires.find(h => h.id === hireId);
    if (!hire) return;
    const st = _hireStats(hire);
    const pendingList = (hire.tasks||[])
      .filter(t => t.status !== 'completed' && t.status !== 'waived')
      .map(t => `• [${t.cat}] ${t.name} — Due: ${t.due_date||'TBD'} — Responsible: ${t.resp}`)
      .join('\n');
    const overdueTasks = (hire.tasks||[]).filter(_isOverdue);
    const overdueList = overdueTasks.map(t => `• ${t.name} (was due ${t.due_date})`).join('\n');

    const HR_EMAIL = hire.hr_email || 'allorente@tms-lp.com';

    const templates = {
      welcome: {
        to: hire.new_hire_email,
        subject: `Welcome to ${hire.hiring_company} — Onboarding Information`,
        body: `Dear ${hire.full_name},\n\nWe are thrilled to welcome you to ${hire.hiring_company}!\n\nYour start date is ${hire.start_date} and you will be joining the ${hire.department} team as ${hire.position}.\n\nYour manager is ${hire.supervisor || 'TBD'} and your HR contact is ${hire.hr_contact || 'HR'}.\n\nIn the coming days, you will receive information about the documents you need to bring on your first day, your system access setup, and your onboarding schedule.\n\nWe look forward to having you on the team!\n\nBest regards,\n${hire.hr_contact || 'Human Resources'}\n${hire.hiring_company}`,
      },
      hr: {
        to: HR_EMAIL,
        subject: `HR Onboarding Checklist — ${hire.full_name} (Start: ${hire.start_date})`,
        body: `Hi ${hire.hr_contact || 'HR Team'},\n\nA new onboarding workflow has been initiated for:\n\nName: ${hire.full_name}\nPosition: ${hire.position}\nDepartment: ${hire.department}\nStart Date: ${hire.start_date}\nCountry: ${hire.country}\nHiring Company: ${hire.hiring_company}\n\nPending HR Tasks:\n${pendingList}\n\nPlease complete all HR-assigned tasks by the specified due dates.\n\nThank you,\nHR Management System`,
      },
      it: {
        to: hire.it_email,
        subject: `IT Setup Request — ${hire.full_name} starting ${hire.start_date}`,
        body: `Hi ${hire.it_contact || 'IT Team'},\n\nWe have a new employee starting on ${hire.start_date} and need the following IT setup:\n\nEmployee: ${hire.full_name}\nPosition: ${hire.position}\nDepartment: ${hire.department}\nWork Location: ${hire.work_location || 'TBD'}\nCountry: ${hire.country}\n\nIT Tasks Required:\n${(hire.tasks||[]).filter(t=>t.cat==='IT & System Access'&&t.status!=='completed').map(t=>`• ${t.name} — Due: ${t.due_date||'TBD'}`).join('\n')}\n\nPlease confirm once all access has been provisioned.\n\nThank you,\n${hire.hr_contact || 'HR'}`,
      },
      manager: {
        to: hire.supervisor_email,
        subject: `New Team Member — ${hire.full_name} joining ${hire.department} on ${hire.start_date}`,
        body: `Hi ${hire.supervisor || 'Manager'},\n\n${hire.full_name} will be joining your team as ${hire.position} starting ${hire.start_date}.\n\nDepartment: ${hire.department}\nHiring Company: ${hire.hiring_company}\nWork Location: ${hire.work_location || 'TBD'}\n\nYour Onboarding Tasks:\n${(hire.tasks||[]).filter(t=>t.resp==='Manager'&&t.status!=='completed').map(t=>`• ${t.name} — Due: ${t.due_date||'TBD'}`).join('\n')}\n\nPlease make sure the workspace is ready before the start date and schedule an introductory meeting for Day 1.\n\nThank you,\n${hire.hr_contact || 'HR'}`,
      },
      reminder: {
        to: [HR_EMAIL, hire.it_email, hire.supervisor_email].filter(Boolean).join(', '),
        subject: `⏰ Onboarding Reminder — ${hire.full_name} (${st.pending} tasks pending)`,
        body: `This is a reminder that the following onboarding tasks are still pending for ${hire.full_name} (${hire.position}, starting ${hire.start_date}):\n\n${pendingList || 'No pending tasks.'}\n${overdueList ? `\n⚠ OVERDUE TASKS:\n${overdueList}\n` : ''}\nOverall progress: ${st.pct}% complete (${st.completed}/${st.total} tasks done).\n\nPlease take action on any tasks assigned to you.\n\nThank you,\nHR System`,
      },
      summary: {
        to: [HR_EMAIL, hire.supervisor_email].filter(Boolean).join(', '),
        subject: `📊 Onboarding Status — ${hire.full_name} — ${st.pct}% Complete`,
        body: `Onboarding Status Report\n${'='.repeat(40)}\n\nEmployee: ${hire.full_name}\nPosition: ${hire.position} | Department: ${hire.department}\nStart Date: ${hire.start_date} | Country: ${hire.country}\n\nProgress: ${st.pct}% complete\n• Completed: ${st.completed}\n• In Progress: ${st.inProg}\n• Pending: ${st.pending}\n• Overdue: ${st.overdue}\n• Waived: ${st.waived}\n\n${overdueList ? `⚠ OVERDUE TASKS:\n${overdueList}\n\n` : ''}PENDING TASKS:\n${pendingList || 'All tasks completed!'}\n\nGenerated: ${_today()}\nHR System — ${hire.hiring_company}`,
      },
    };

    const tmpl = templates[type];
    if (!tmpl) return;
    try {
      await API.open_mailto(tmpl.to || '', tmpl.subject, tmpl.body);
      App.showToast('Email client opened');
    } catch(e) {
      // Fallback: open mailto link directly
      const p = new URLSearchParams({ subject: tmpl.subject, body: tmpl.body });
      window.open(`mailto:${tmpl.to||''}?${p.toString()}`);
    }
  }

  // ── Document Actions ──────────────────────────────────────────────────────

  async function uploadDoc(hireId, taskId) {
    App.showSpinner();
    try {
      const res = await API.uploadNewHireDoc(hireId, taskId);
      if (res && res.success) {
        _hires = await API.getNewHires();
        App.showToast('Document uploaded: ' + res.doc.name);
        _render();
      }
    } catch(e) { App.showError('Upload failed: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  async function openDoc(path) {
    try { await API.openNewHireDoc(path); }
    catch(e) { App.showError('Cannot open file: ' + e.message); }
  }

  async function deleteDoc(hireId, taskId, filename) {
    if (!confirm(`Remove "${filename}"?`)) return;
    App.showSpinner();
    try {
      await API.deleteNewHireDoc(hireId, taskId, filename);
      _hires = await API.getNewHires();
      App.showToast('Document removed');
      _render();
    } catch(e) { App.showError('Delete failed: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  return {
    load, setTab, setFilter, openHire, closeHire,
    createHire, toggleTask, updateTask, updateHireNotes, updateHireStatus,
    deleteHire, sendEmail, uploadDoc, openDoc, deleteDoc,
  };
})();

window.NewEmployeePage = NewEmployeePage;
