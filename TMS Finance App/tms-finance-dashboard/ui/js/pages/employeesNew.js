/**
 * employeesNew.js — Employee Files Main tabbed page
 * Tabs: Consolidated | TMS | QHE USA | QHE Mex
 *
 * TMS tab: full CRUD, entity='TMS'
 * QHE USA tab: full CRUD, entity='QHEUSA'
 */
const EmployeesNewPage = (() => {
  let _activeTab = 'consolidated';

  // TMS state
  let _tmsFilter    = 'all';
  let _tmsEmployees = [];

  // QHE USA state
  let _qheFilter    = 'all';
  let _qheEmployees = [];

  // QHE MEX state
  let _mexFilter       = 'all';
  let _mexEmployees    = [];
  let _mexSelectedEmpId = null;

  // ─── Mexican Labor Law Document Requirements (LFT) ────────────────────────
  const MEX_DOC_REQS = [
    // Documentos de Contratación
    { id: 'contrato_trabajo',        cat: 'Documentos de Contratación',        name: 'Contrato Individual de Trabajo (firmado)',               required: true  },
    { id: 'aviso_privacidad',        cat: 'Documentos de Contratación',        name: 'Aviso de Privacidad (firmado)',                           required: true  },
    { id: 'nda_mex',                 cat: 'Documentos de Contratación',        name: 'Convenio de Confidencialidad / NDA (firmado)',            required: true  },
    { id: 'reglamento_interno',      cat: 'Documentos de Contratación',        name: 'Reglamento Interior de Trabajo (firmado)',                required: true  },
    { id: 'oferta_trabajo',          cat: 'Documentos de Contratación',        name: 'Carta Oferta / Oferta de Trabajo (firmada)',              required: false },
    // Identificación y Datos Personales
    { id: 'id_oficial',              cat: 'Identificación y Datos Personales', name: 'Identificación Oficial (INE / Pasaporte / Cédula)',       required: true  },
    { id: 'curp',                    cat: 'Identificación y Datos Personales', name: 'CURP',                                                    required: true  },
    { id: 'rfc',                     cat: 'Identificación y Datos Personales', name: 'RFC con Homoclave',                                       required: true  },
    { id: 'acta_nacimiento',         cat: 'Identificación y Datos Personales', name: 'Acta de Nacimiento (copia certificada)',                  required: true  },
    { id: 'comprobante_domicilio',   cat: 'Identificación y Datos Personales', name: 'Comprobante de Domicilio (máx 3 meses)',                  required: true  },
    { id: 'fotografias',             cat: 'Identificación y Datos Personales', name: 'Fotografías (fondo blanco)',                              required: true  },
    // Registros ante Autoridades
    { id: 'alta_imss',               cat: 'Registros ante Autoridades',        name: 'Alta IMSS (Aviso de Alta)',                               required: true  },
    { id: 'nss',                     cat: 'Registros ante Autoridades',        name: 'NSS — Número de Seguridad Social',                       required: true  },
    { id: 'infonavit',               cat: 'Registros ante Autoridades',        name: 'Afiliación INFONAVIT',                                   required: false },
    { id: 'csf_sat',                 cat: 'Registros ante Autoridades',        name: 'Constancia de Situación Fiscal (SAT / C.S.F.)',          required: true  },
    // Datos Bancarios
    { id: 'cuenta_bancaria',         cat: 'Datos Bancarios',                   name: 'Estado de Cuenta SPEI (para nómina)',                    required: true  },
    { id: 'auth_pago_terceros',      cat: 'Datos Bancarios',                   name: 'Carta de Autorización de Pago a Terceros',               required: false },
    // Educación y Experiencia
    { id: 'comprobante_estudios',    cat: 'Educación y Experiencia',           name: 'Comprobante de Estudios (título / cédula / diploma)',     required: true  },
    { id: 'referencias',             cat: 'Educación y Experiencia',           name: 'Carta de Recomendación / Referencias Laborales',         required: false },
    // Salud y Seguridad
    { id: 'examen_medico',           cat: 'Salud y Seguridad',                 name: 'Examen Médico de Ingreso (empresa o IMSS)',               required: true  },
    { id: 'cap_stps',                cat: 'Salud y Seguridad',                 name: 'Constancia de Capacitación STPS',                        required: true  },
    { id: 'cartilla_vacunacion',     cat: 'Salud y Seguridad',                 name: 'Cartilla de Vacunación',                                 required: false },
    // Nómina y Beneficios
    { id: 'recibos_nomina',          cat: 'Nómina y Beneficios',               name: 'Recibos de Nómina (año en curso)',                        required: true  },
    { id: 'prima_vacacional',        cat: 'Nómina y Beneficios',               name: 'Comprobante de Pago de Prima Vacacional',                required: true  },
    { id: 'aguinaldo',               cat: 'Nómina y Beneficios',               name: 'Comprobante de Pago de Aguinaldo',                       required: true  },
    { id: 'carta_credito_infonavit', cat: 'Nómina y Beneficios',               name: 'Carta de Crédito INFONAVIT (si aplica)',                 required: false },
  ];

  const MEX_CAT_ICONS = {
    'Documentos de Contratación':        '📝',
    'Identificación y Datos Personales': '🪪',
    'Registros ante Autoridades':        '🏛️',
    'Datos Bancarios':                   '🏦',
    'Educación y Experiencia':           '🎓',
    'Salud y Seguridad':                 '🏥',
    'Nómina y Beneficios':               '💰',
  };

  // Expediente state — shared across entities (only one open at a time)
  let _expedienteEmpId   = null;
  let _expedienteEntity  = null; // 'tms' | 'qhe'

  // ─── US Employment Document Requirements ──────────────────────────────────
  const US_DOC_REQS = [
    // Hiring & Legal Documentation
    { id: 'offer_letter',       cat: 'Hiring & Legal Documentation', name: 'Offer Letter (signed)',                              required: true  },
    { id: 'employment_contract',cat: 'Hiring & Legal Documentation', name: 'Employment Agreement / Contract',                   required: false },
    { id: 'i9',                 cat: 'Hiring & Legal Documentation', name: 'I-9 Employment Eligibility Verification',           required: true  },
    { id: 'i9_docs',            cat: 'Hiring & Legal Documentation', name: 'I-9 Supporting Documents (copies)',                 required: true  },
    { id: 'w4',                 cat: 'Hiring & Legal Documentation', name: 'W-4 Federal Tax Withholding Form',                  required: true  },
    { id: 'state_tax',          cat: 'Hiring & Legal Documentation', name: 'State Tax Withholding Form',                       required: true  },
    { id: 'direct_deposit',     cat: 'Hiring & Legal Documentation', name: 'Direct Deposit Authorization',                     required: true  },
    { id: 'nda',                cat: 'Hiring & Legal Documentation', name: 'Non-Disclosure Agreement (NDA)',                   required: true  },
    { id: 'non_compete',        cat: 'Hiring & Legal Documentation', name: 'Non-Compete / Non-Solicitation Agreement',         required: false },
    { id: 'background_check',   cat: 'Hiring & Legal Documentation', name: 'Background Check — Consent & Results',             required: true  },
    { id: 'drug_test',          cat: 'Hiring & Legal Documentation', name: 'Drug Test — Consent & Results',                   required: true  },
    // Identity & Eligibility
    { id: 'photo_id',           cat: 'Identity & Eligibility',       name: 'Government-Issued Photo ID (copy)',                 required: true  },
    { id: 'ssn_card',           cat: 'Identity & Eligibility',       name: 'Social Security Card (copy)',                      required: true  },
    { id: 'work_auth',          cat: 'Identity & Eligibility',       name: 'Proof of Work Authorization (if applicable)',      required: false },
    { id: 'emergency_contact',  cat: 'Identity & Eligibility',       name: 'Emergency Contact Form',                           required: true  },
    // Benefits Enrollment
    { id: 'health_insurance',   cat: 'Benefits Enrollment',          name: 'Health Insurance Enrollment Form',                 required: true  },
    { id: 'dental_vision',      cat: 'Benefits Enrollment',          name: 'Dental & Vision Enrollment',                      required: false },
    { id: '401k',               cat: 'Benefits Enrollment',          name: '401(k) / Retirement Plan Enrollment',             required: true  },
    { id: 'life_insurance',     cat: 'Benefits Enrollment',          name: 'Life Insurance / Beneficiary Designation',        required: false },
    { id: 'fsa_hsa',            cat: 'Benefits Enrollment',          name: 'FSA / HSA Enrollment',                            required: false },
    // HR & Compliance
    { id: 'handbook_ack',       cat: 'HR & Compliance',              name: 'Employee Handbook Acknowledgment (signed)',        required: true  },
    { id: 'code_of_conduct',    cat: 'HR & Compliance',              name: 'Code of Conduct / Ethics Policy (signed)',        required: true  },
    { id: 'harassment_policy',  cat: 'HR & Compliance',              name: 'Anti-Harassment Policy Acknowledgment',           required: true  },
    { id: 'it_policy',          cat: 'HR & Compliance',              name: 'IT Acceptable Use Policy (signed)',               required: true  },
    { id: 'safety_training',    cat: 'HR & Compliance',              name: 'Safety Training Certificate',                     required: true  },
    { id: 'parking_facilities', cat: 'HR & Compliance',              name: 'Parking / Facilities Agreement',                  required: false },
    // Annual & Ongoing Records
    { id: 'performance_review', cat: 'Annual & Ongoing Records',     name: 'Performance Review (most recent)',                 required: false },
    { id: 'w2',                 cat: 'Annual & Ongoing Records',     name: 'W-2 (most recent year)',                          required: false },
    { id: 'certifications',     cat: 'Annual & Ongoing Records',     name: 'Professional Certifications / Licenses',          required: false },
    { id: 'osha_training',      cat: 'Annual & Ongoing Records',     name: 'OSHA Training Records',                          required: false },
  ];

  // Full employee list for cross-entity supervisor lookup
  let _allEmployees = [];

  const _esc = s => String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const _fmtCurrency = v => v ? '$' + Number(v).toLocaleString() : '—';

  const TABS = [
    { id: 'consolidated', label: 'Consolidated Employee File', icon: '📊' },
    { id: 'tms',          label: 'TMS Employee File',          icon: '💰' },
    { id: 'qheusa',       label: 'QHE USA Employee File',      icon: '🚛' },
    { id: 'qhemex',       label: 'QHE Mex Employee File',      icon: '🇲🇽' },
  ];

  async function load() {
    _renderTabs();
    await _loadActiveTab();
  }

  function switchTab(tabId) {
    _activeTab = tabId;
    _tmsFilter = 'all';
    _qheFilter = 'all';
    _renderTabs();
    _loadActiveTab();
  }

  function _renderTabs() {
    const container = document.getElementById('employeesNewContent');
    if (!container) return;

    let tabBar = document.getElementById('empNewTabBar');
    if (!tabBar) {
      tabBar = document.createElement('div');
      tabBar.id = 'empNewTabBar';
      tabBar.className = 'strat-year-tabs';
      tabBar.style.marginBottom = '18px';
      container.prepend(tabBar);
    }

    tabBar.innerHTML = TABS.map(t =>
      `<button class="strat-year-tab${t.id === _activeTab ? ' active' : ''}"
        onclick="window.EmployeesNewPage.switchTab('${t.id}')">
        <span class="strat-year-num">${t.icon}</span>
        <span class="strat-year-label">${t.label}</span>
      </button>`
    ).join('');

    let contentArea = document.getElementById('empNewArea');
    if (!contentArea) {
      contentArea = document.createElement('div');
      contentArea.id = 'empNewArea';
      container.appendChild(contentArea);
    }
  }

  async function _loadActiveTab() {
    const area = document.getElementById('empNewArea');
    if (!area) return;

    if (_activeTab === 'consolidated') {
      await _loadConsolidated();
    } else if (_activeTab === 'tms') {
      await _loadTmsEmployees();
    } else if (_activeTab === 'qheusa') {
      await _loadQheEmployees();
    } else if (_activeTab === 'qhemex') {
      await _loadMexEmployees();
    }
  }

  // ─── Consolidated Employee File ────────────────────────────────────────────

  async function _loadConsolidated() {
    const area = document.getElementById('empNewArea');
    if (!area) return;
    area.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading consolidated data...</div>';

    let all = [];
    try { all = await API.getEmployees(); } catch { all = []; }

    const ENTITY_META = [
      { key: 'TMS',    label: 'Trade Management Solutions LP', icon: '💰', filter: e => (e.entity || 'TMS') === 'TMS' },
      { key: 'QHEUSA', label: 'QHE Logistics Inc.',            icon: '🚛', filter: e => e.entity === 'QHEUSA' },
      { key: 'QHEMEX', label: 'QHE Logistics Mexico',          icon: '🇲🇽', filter: e => e.entity === 'QHEMEX' },
    ];

    const groups = ENTITY_META.map(m => ({
      ...m,
      emps: all.filter(m.filter),
    }));

    // Grand totals
    const grandTotal   = groups.reduce((s, g) => s + g.emps.length, 0);
    const grandActive  = groups.reduce((s, g) => s + g.emps.filter(e => (e.status || 'Active') === 'Active').length, 0);
    const grandOnLeave = groups.reduce((s, g) => s + g.emps.filter(e => e.status === 'On Leave').length, 0);
    const grandSal2025 = groups.reduce((s, g) => s + g.emps.reduce((ss, e) => ss + (e.annual_2025 || 0), 0), 0);
    const allWithMkt   = all.filter(e => e.pct_of_market);
    const grandAvgMkt  = allWithMkt.length
      ? (allWithMkt.reduce((s, e) => s + e.pct_of_market, 0) / allWithMkt.length * 100).toFixed(0)
      : null;

    let html = '';

    // ── Grand total KPIs ──
    html += `<div style="font-size:11px;font-weight:700;color:#374151;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:10px">Grand Total — All Entities</div>`;
    html += `<div class="kpi-row" style="margin-bottom:24px">
      <div class="kpi-card green"><div class="kpi-label">Total Active Employees</div><div class="kpi-value">${grandActive}</div></div>
      <div class="kpi-card navy"><div class="kpi-label">Total Inactive / Terminated</div><div class="kpi-value">${grandTotal - grandActive - grandOnLeave}</div></div>
      <div class="kpi-card yellow"><div class="kpi-label">On Leave</div><div class="kpi-value">${grandOnLeave}</div></div>
      ${grandSal2025 ? `<div class="kpi-card green"><div class="kpi-label">Total Payroll 2025</div><div class="kpi-value">${_fmtCurrency(Math.round(grandSal2025))}</div></div>` : ''}
      ${grandAvgMkt  ? `<div class="kpi-card blue"><div class="kpi-label">Avg % of Market</div><div class="kpi-value">${grandAvgMkt}%</div></div>` : ''}
    </div>`;

    // ── Entity breakdown table ──
    html += `<div class="table-card" style="margin-bottom:24px">
      <div class="table-header">
        <div class="table-header-title">Breakdown by Entity</div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr>
            <th>Entity</th>
            <th style="text-align:right">Total</th>
            <th style="text-align:right">Active</th>
            <th style="text-align:right">On Leave</th>
            <th style="text-align:right">Inactive</th>
            <th style="text-align:right">Departments</th>
            <th style="text-align:right">2025 Annual Payroll</th>
            <th style="text-align:right">% of Total Payroll</th>
          </tr></thead>
          <tbody>`;

    groups.forEach(g => {
      const total   = g.emps.length;
      const active  = g.emps.filter(e => (e.status || 'Active') === 'Active').length;
      const onLeave = g.emps.filter(e => e.status === 'On Leave').length;
      const sal2025 = g.emps.reduce((s, e) => s + (e.annual_2025 || 0), 0);
      const depts   = new Set(g.emps.map(e => e.department).filter(Boolean)).size;
      const pctPayroll = grandSal2025 ? ((sal2025 / grandSal2025) * 100).toFixed(1) : '—';

      html += `<tr>
        <td style="font-weight:600">${g.icon} ${_esc(g.label)}</td>
        <td style="text-align:right">${total}</td>
        <td style="text-align:right;color:#16A34A;font-weight:600">${active}</td>
        <td style="text-align:right;color:#D97706">${onLeave}</td>
        <td style="text-align:right;color:#DC2626">${total - active - onLeave}</td>
        <td style="text-align:right">${depts || '—'}</td>
        <td style="text-align:right;font-weight:600">${sal2025 ? _fmtCurrency(Math.round(sal2025)) : '—'}</td>
        <td style="text-align:right">${pctPayroll !== '—' ? pctPayroll + '%' : '—'}</td>
      </tr>`;
    });

    // Totals row
    html += `<tr style="border-top:2px solid #E5E7EB;font-weight:700;background:#F8FAFC">
        <td>TOTAL</td>
        <td style="text-align:right">${grandTotal}</td>
        <td style="text-align:right;color:#16A34A">${grandActive}</td>
        <td style="text-align:right;color:#D97706">${grandOnLeave}</td>
        <td style="text-align:right;color:#DC2626">${grandTotal - grandActive - grandOnLeave}</td>
        <td style="text-align:right">${new Set(all.map(e => e.department).filter(Boolean)).size}</td>
        <td style="text-align:right">${grandSal2025 ? _fmtCurrency(Math.round(grandSal2025)) : '—'}</td>
        <td style="text-align:right">100%</td>
      </tr>`;

    html += `</tbody></table></div></div>`;

    // ── Combined employee table ──
    html += `<div class="table-card">
      <div class="table-header">
        <div class="table-header-title">Active Employees — All Entities</div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr>
            <th>Name</th>
            <th>Entity</th>
            <th>Position</th>
            <th>Department</th>
            <th>Hire Date</th>
            <th style="text-align:center">Status</th>
            <th style="text-align:right">Annual 2025</th>
            <th style="text-align:right">% Mkt</th>
          </tr></thead>
          <tbody>`;

    const entityLabel = { TMS: 'TMS', QHEUSA: 'QHE USA', QHEMEX: 'QHE Mex' };
    const entityColor = { TMS: '#2563EB', QHEUSA: '#0891B2', QHEMEX: '#7C3AED' };

    // Active employees only, sorted by entity then name
    const sorted = [...all]
      .filter(e => (e.status || 'Active') === 'Active')
      .sort((a, b) => {
        const ea = (a.entity || 'TMS'), eb = (b.entity || 'TMS');
        if (ea !== eb) return ea.localeCompare(eb);
        return (a.full_name || '').localeCompare(b.full_name || '');
      });

    sorted.forEach(e => {
      const ent    = e.entity || 'TMS';
      const pctMkt = e.pct_of_market;
      const pctPct = pctMkt ? pctMkt * 100 : null;
      const pctColor = pctPct ? (pctPct >= 95 ? '#16A34A' : pctPct >= 80 ? '#D97706' : '#DC2626') : '';
      const lbl    = entityLabel[ent] || ent;
      const clr    = entityColor[ent] || '#6B7280';

      html += `<tr>
        <td class="label-cell">${_esc(e.full_name)}</td>
        <td><span style="padding:2px 8px;border-radius:10px;font-size:10px;font-weight:700;background:${clr}1a;color:${clr}">${lbl}</span></td>
        <td style="font-size:12px">${_esc(e.position) || '—'}</td>
        <td style="font-size:12px">${_esc(e.department) || '—'}</td>
        <td style="font-size:11px;color:#6B7280">${_esc(e.hire_date) || '—'}</td>
        <td style="text-align:center">${_statusBadge(e.status)}</td>
        <td style="text-align:right">${e.annual_2025 ? _fmtCurrency(e.annual_2025) : '—'}</td>
        <td style="text-align:right;${pctColor ? 'color:'+pctColor+';font-weight:600':''}">${pctPct ? pctPct.toFixed(0)+'%' : '—'}</td>
      </tr>`;
    });

    html += `</tbody></table></div></div>`;
    area.innerHTML = html;
  }

  // ─── Shared helpers ────────────────────────────────────────────────────────

  function _statusBadge(status) {
    const colors = {
      Active:     'background:#DCFCE7;color:#16A34A',
      Terminated: 'background:#FEE2E2;color:#DC2626',
      'On Leave': 'background:#FEF3C7;color:#D97706',
    };
    const s = status || 'Active';
    return `<span style="padding:2px 8px;border-radius:12px;font-size:11px;font-weight:600;${colors[s] || 'background:#F3F4F6;color:#6B7280'}">${s}</span>`;
  }

  function _locShort(loc) {
    if (!loc) return '—';
    const l = loc.toLowerCase();
    if (l.includes('medley') || l.includes('doral') || l.includes('hialeah') || l.includes('homestead')) return 'Miami, FL';
    if (l.includes('round rock') || l.includes('rawhide')) return 'Round Rock, TX';
    if (l.includes('austin') || l.includes('chisholm')) return 'Austin, TX';
    return loc.split(',').slice(-2).join(',').trim();
  }

  /**
   * Generic entity tab renderer.
   * @param {object} cfg - { emps, filter, title, icon, emptyDesc,
   *                         setFilter, openForm, removeEmployee,
   *                         salaryField, salaryLabel, salaryCurrency }
   */
  function _renderEntityTab(cfg) {
    const area = document.getElementById('empNewArea');
    if (!area) return;

    const {
      emps, filter, title, icon, emptyDesc, setFilter, openForm, removeEmployee,
      salaryField = 'annual_2025', salaryLabel = 'Annual 2025', salaryCurrency = 'USD',
    } = cfg;

    const filtered = filter === 'all'    ? emps
                   : filter === 'active' ? emps.filter(e => (e.status || 'Active') === 'Active')
                   : emps.filter(e => (e.status || 'Active') !== 'Active');

    const total   = emps.length;
    const active  = emps.filter(e => (e.status || 'Active') === 'Active').length;
    const onLeave = emps.filter(e => e.status === 'On Leave').length;
    const depts   = [...new Set(emps.map(e => e.department).filter(Boolean))].length;
    const totalSal = emps.reduce((s, e) => s + (e[salaryField] || 0), 0);
    const withMkt  = emps.filter(e => e.pct_of_market);
    const avgMkt   = withMkt.length
      ? (withMkt.reduce((s, e) => s + e.pct_of_market, 0) / withMkt.length * 100).toFixed(0)
      : null;
    const _fmtSal = v => v
      ? (salaryCurrency === 'MXN' ? 'MXN $' : '$') + Number(v).toLocaleString()
      : '—';

    if (total === 0) {
      area.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">${icon}</div>
          <div class="empty-state-title">No ${title} Records</div>
          <div class="empty-state-desc">${emptyDesc}</div>
          <button class="empty-state-btn" onclick="${openForm}()">+ Add Employee</button>
        </div>`;
      return;
    }

    let html = '';

    // KPI row
    html += `<div class="kpi-row">
      <div class="kpi-card green"><div class="kpi-label">Total Active Employees</div><div class="kpi-value">${active}</div></div>
      <div class="kpi-card navy"><div class="kpi-label">Total Inactive / Terminated</div><div class="kpi-value">${total - active - onLeave}</div></div>
      <div class="kpi-card yellow"><div class="kpi-label">On Leave</div><div class="kpi-value">${onLeave}</div></div>
      <div class="kpi-card blue"><div class="kpi-label">Departments</div><div class="kpi-value">${depts}</div></div>
      ${totalSal ? `<div class="kpi-card green"><div class="kpi-label">Total Salary 2025</div><div class="kpi-value">${_fmtSal(totalSal)}</div></div>` : ''}
      ${avgMkt   ? `<div class="kpi-card blue"><div class="kpi-label">Avg % of Market</div><div class="kpi-value">${avgMkt}%</div></div>` : ''}
    </div>`;

    // Toolbar
    html += `<div style="display:flex;align-items:center;gap:8px;margin-bottom:16px">
      <button onclick="${openForm}()"
        style="padding:6px 16px;border-radius:6px;border:none;background:#2563EB;color:#fff;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">
        + Add Employee
      </button>
      <div style="flex:1"></div>
      <button onclick="${setFilter}('all')"
        style="padding:6px 16px;border-radius:6px;border:1px solid #D1D5DB;background:${filter==='all'?'#2563EB':'#fff'};color:${filter==='all'?'#fff':'#374151'};font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">All (${total})</button>
      <button onclick="${setFilter}('active')"
        style="padding:6px 16px;border-radius:6px;border:1px solid #D1D5DB;background:${filter==='active'?'#16A34A':'#fff'};color:${filter==='active'?'#fff':'#374151'};font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">Active (${active})</button>
      <button onclick="${setFilter}('inactive')"
        style="padding:6px 16px;border-radius:6px;border:1px solid #D1D5DB;background:${filter==='inactive'?'#DC2626':'#fff'};color:${filter==='inactive'?'#fff':'#374151'};font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">Inactive (${total - active})</button>
    </div>`;

    // Table
    html += `<div class="table-card">
      <div class="table-header">
        <div class="table-header-title">${title} Records</div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr>
            <th>Name</th>
            <th>Position</th>
            <th>Supervisor</th>
            <th style="text-align:center">Level</th>
            <th style="text-align:center">Perf</th>
            <th>Department</th>
            <th>Work Location</th>
            <th>Hire Date</th>
            <th style="text-align:center">Status</th>
            <th style="text-align:right">${salaryLabel}</th>
            <th style="text-align:right">% Mkt</th>
            <th style="text-align:center">Actions</th>
          </tr></thead>
          <tbody>`;

    const perfColors = { H: '#16A34A', M: '#D97706', L: '#DC2626' };
    const perfLabels = { H: 'High', M: 'Mid', L: 'Low' };

    filtered.forEach(e => {
      const p       = e.performance || '';
      const pctMkt  = e.pct_of_market;
      const pctPct  = pctMkt ? pctMkt * 100 : null;
      const pctColor = pctPct ? (pctPct >= 95 ? '#16A34A' : pctPct >= 80 ? '#D97706' : '#DC2626') : '';
      const supName  = e.supervisor
        ? ((_allEmployees.length ? _allEmployees : emps).find(x => x.id === e.supervisor)?.full_name || e.supervisor)
        : '';

      html += `<tr>
        <td class="label-cell">${_esc(e.full_name)}</td>
        <td>${_esc(e.position) || '—'}</td>
        <td style="font-size:11px;color:#6B7280">${_esc(supName) || '—'}</td>
        <td style="text-align:center">${e.level ? `<span style="background:#F1F5F9;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:600">${_esc(e.level)}</span>` : '—'}</td>
        <td style="text-align:center">${p ? `<span style="color:${perfColors[p]||'#999'};font-weight:600">${perfLabels[p]||p}</span>` : '—'}</td>
        <td>${_esc(e.department) || '—'}</td>
        <td style="font-size:11px;color:#6B7280" title="${_esc(e.work_location || '')}">${_locShort(e.work_location)}</td>
        <td>${_esc(e.hire_date) || '—'}</td>
        <td style="text-align:center">${_statusBadge(e.status)}</td>
        <td style="text-align:right">${_fmtSal(e[salaryField])}</td>
        <td style="text-align:right;${pctColor ? 'color:'+pctColor+';font-weight:600':''}">${pctPct ? pctPct.toFixed(0)+'%' : '—'}</td>
        <td style="text-align:center">
          <button onclick="${openForm}('${_esc(e.id)}')" style="background:none;border:none;cursor:pointer;font-size:14px" title="Edit">✏️</button>
          <button onclick="${removeEmployee}('${_esc(e.id)}')" style="background:none;border:none;cursor:pointer;font-size:14px;margin-left:4px" title="Delete">🗑️</button>
          ${cfg.docsButton ? `<button onclick="${cfg.docsButton}('${_esc(e.id)}')" style="background:none;border:none;cursor:pointer;font-size:14px;margin-left:4px" title="Expediente / Documentos">📁</button>` : ''}
        </td>
      </tr>`;
    });

    html += `</tbody></table></div></div>`;
    area.innerHTML = html;
  }

  // ─── shared form CRUD helper ───────────────────────────────────────────────

  function _openEntityForm(id, entity, onAfterSave) {
    const origSave  = window.EmployeesPage.saveForm;
    const origClose = window.EmployeesPage.closeForm;

    window.EmployeesPage.saveForm = async function () {
      const origApiSave = API.saveEmployee;
      API.saveEmployee = async (emp) => {
        emp.entity = entity;
        return origApiSave(emp);
      };
      try {
        await origSave();
      } finally {
        API.saveEmployee = origApiSave;
        _restore(origSave, origClose);
      }
      await onAfterSave();
    };

    window.EmployeesPage.closeForm = function () {
      origClose();
      _restore(origSave, origClose);
    };

    window.EmployeesPage.openForm(id);
  }

  function _restore(origSave, origClose) {
    window.EmployeesPage.saveForm  = origSave;
    window.EmployeesPage.closeForm = origClose;
  }

  // ─── TMS Employee File ─────────────────────────────────────────────────────

  async function _loadTmsEmployees() {
    const area = document.getElementById('empNewArea');
    if (!area) return;
    area.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading TMS employee data...</div>';
    try {
      const all = await API.getEmployees();
      _allEmployees = all;
      _tmsEmployees = all.filter(e => (e.entity || 'TMS') === 'TMS');
    } catch {
      _allEmployees = [];
      _tmsEmployees = [];
    }
    _renderTmsEmployees();
  }

  function setTmsFilter(f) {
    _tmsFilter = f;
    _renderTmsEmployees();
  }

  function _renderTmsEmployees() {
    if (_expedienteEmpId && _expedienteEntity === 'tms') {
      const emp = _tmsEmployees.find(e => e.id === _expedienteEmpId);
      if (emp) { _renderUsExpediente(emp); return; }
    }
    _renderEntityTab({
      emps:           _tmsEmployees,
      filter:         _tmsFilter,
      title:          'TMS Employee',
      icon:           '💰',
      emptyDesc:      'Run populate_employees_from_details.py to import employees, then click Add Employee to add records manually.',
      setFilter:      'window.EmployeesNewPage.setTmsFilter',
      openForm:       'window.EmployeesNewPage.openTmsForm',
      removeEmployee: 'window.EmployeesNewPage.removeTmsEmployee',
      docsButton:     'window.EmployeesNewPage.openTmsExpediente',
    });
  }

  function openTmsForm(id) {
    _openEntityForm(id, 'TMS', _loadTmsEmployees);
  }

  async function removeTmsEmployee(id) {
    const emp = _tmsEmployees.find(e => e.id === id);
    if (!confirm(`Delete employee "${emp?.full_name || id}"?`)) return;
    App.showSpinner();
    try {
      await API.deleteEmployee(id);
      App.showToast('Employee deleted');
      await _loadTmsEmployees();
    } catch (e) {
      App.showError('Delete failed: ' + e.message);
    } finally {
      App.hideSpinner();
    }
  }

  // ─── QHE USA Employee File ─────────────────────────────────────────────────

  async function _loadQheEmployees() {
    const area = document.getElementById('empNewArea');
    if (!area) return;
    area.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading QHE USA employee data...</div>';
    try {
      const all = await API.getEmployees();
      _allEmployees = all;
      _qheEmployees = all.filter(e => e.entity === 'QHEUSA');
    } catch {
      _allEmployees = [];
      _qheEmployees = [];
    }
    _renderQheEmployees();
  }

  function setQheFilter(f) {
    _qheFilter = f;
    _renderQheEmployees();
  }

  function _renderQheEmployees() {
    if (_expedienteEmpId && _expedienteEntity === 'qhe') {
      const emp = _qheEmployees.find(e => e.id === _expedienteEmpId);
      if (emp) { _renderUsExpediente(emp); return; }
    }
    _renderEntityTab({
      emps:           _qheEmployees,
      filter:         _qheFilter,
      title:          'QHE USA Employee',
      icon:           '🚛',
      emptyDesc:      'Run populate_qheusa_employees.py to import employees, then click Add Employee to add records manually.',
      setFilter:      'window.EmployeesNewPage.setQheFilter',
      openForm:       'window.EmployeesNewPage.openQheForm',
      removeEmployee: 'window.EmployeesNewPage.removeQheEmployee',
      docsButton:     'window.EmployeesNewPage.openQheExpediente',
    });
  }

  function openQheForm(id) {
    _openEntityForm(id, 'QHEUSA', _loadQheEmployees);
  }

  async function removeQheEmployee(id) {
    const emp = _qheEmployees.find(e => e.id === id);
    if (!confirm(`Delete employee "${emp?.full_name || id}"?`)) return;
    App.showSpinner();
    try {
      await API.deleteEmployee(id);
      App.showToast('Employee deleted');
      await _loadQheEmployees();
    } catch (e) {
      App.showError('Delete failed: ' + e.message);
    } finally {
      App.hideSpinner();
    }
  }

  // ─── QHE MEX Employee File ─────────────────────────────────────────────────

  async function _loadMexEmployees() {
    const area = document.getElementById('empNewArea');
    if (!area) return;
    area.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading QHE Mexico employee data...</div>';
    try {
      const all = await API.getEmployees();
      _allEmployees = all;
      _mexEmployees = all.filter(e => e.entity === 'QHEMEX');
    } catch {
      _allEmployees = [];
      _mexEmployees = [];
    }
    _renderMexEmployees();
  }

  function setMexFilter(f) {
    _mexFilter = f;
    _renderMexEmployees();
  }

  function _renderMexEmployees() {
    if (_mexSelectedEmpId) {
      const emp = _mexEmployees.find(e => e.id === _mexSelectedEmpId);
      if (emp) { _renderMexExpediente(emp); return; }
    }
    _renderEntityTab({
      emps:           _mexEmployees,
      filter:         _mexFilter,
      title:          'QHE Mexico Employee',
      icon:           '🇲🇽',
      emptyDesc:      'Run populate_qhemex_employees.py to import employees, then click Add Employee to add records manually.',
      setFilter:      'window.EmployeesNewPage.setMexFilter',
      openForm:       'window.EmployeesNewPage.openMexForm',
      removeEmployee: 'window.EmployeesNewPage.removeMexEmployee',
      docsButton:     'window.EmployeesNewPage.openMexExpediente',
      salaryField:    'annual_2025_mxn',
      salaryLabel:    'Annual 2025 (MXN)',
      salaryCurrency: 'MXN',
    });
  }

  // ─── QHE MEX Expediente (LFT Document File) ───────────────────────────────

  function openMexExpediente(id) {
    _mexSelectedEmpId = id;
    _renderMexEmployees();
  }

  function closeMexExpediente() {
    _mexSelectedEmpId = null;
    _renderMexEmployees();
  }

  function _renderMexExpediente(emp) {
    const area = document.getElementById('empNewArea');
    if (!area) return;

    const docs         = emp.mex_docs || {};
    const cats         = [...new Set(MEX_DOC_REQS.map(r => r.cat))];
    const totalReqs    = MEX_DOC_REQS.length;
    const requiredReqs = MEX_DOC_REQS.filter(r => r.required).length;
    const uploadedCount= MEX_DOC_REQS.filter(r => (docs[r.id] || []).length > 0).length;
    const requiredDone = MEX_DOC_REQS.filter(r => r.required && (docs[r.id] || []).length > 0).length;
    const pct          = requiredReqs ? Math.round(requiredDone / requiredReqs * 100) : 0;
    const barColor     = pct >= 80 ? '#16A34A' : pct >= 50 ? '#F59E0B' : '#2563EB';

    let html = `
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:20px">
      <button onclick="window.EmployeesNewPage.closeMexExpediente()"
        style="padding:5px 12px;border-radius:6px;border:1px solid #D1D5DB;background:#fff;font-size:12px;cursor:pointer;font-family:inherit">
        ← Regresar
      </button>
      <div style="flex:1">
        <div style="font-size:16px;font-weight:700;color:#1F2937">🇲🇽 ${_esc(emp.full_name)}</div>
        <div style="font-size:11px;color:#6B7280">${_esc(emp.position || '—')} · ${_esc(emp.department || '—')} · Expediente de Documentos — Ley Federal del Trabajo</div>
      </div>
      <div style="text-align:right">
        <div style="font-size:24px;font-weight:800;color:${barColor}">${pct}%</div>
        <div style="font-size:9px;color:#9CA3AF">Req. obligatorios</div>
      </div>
    </div>
    <div style="background:#F3F4F6;border-radius:6px;height:8px;overflow:hidden;margin-bottom:12px">
      <div style="width:${pct}%;height:100%;background:${barColor};transition:width 0.3s"></div>
    </div>
    <div style="display:flex;gap:16px;font-size:10px;margin-bottom:20px;flex-wrap:wrap">
      <span style="color:#16A34A">✔ ${uploadedCount} con documentos</span>
      <span style="color:#DC2626">⚠ ${requiredReqs - requiredDone} obligatorios pendientes</span>
      <span style="color:#6B7280">○ ${totalReqs - uploadedCount} sin archivos</span>
    </div>`;

    cats.forEach(cat => {
      const catReqs = MEX_DOC_REQS.filter(r => r.cat === cat);
      const catDone = catReqs.filter(r => (docs[r.id] || []).length > 0).length;

      html += `<div style="background:white;border:1px solid #E5E7EB;border-radius:10px;margin-bottom:14px;overflow:hidden">
        <div style="padding:12px 16px;background:#F8FAFC;border-bottom:1px solid #E5E7EB;display:flex;align-items:center;gap:10px">
          <span style="font-size:16px">${MEX_CAT_ICONS[cat] || '📌'}</span>
          <span style="font-size:13px;font-weight:700;color:#1F2937;flex:1">${cat}</span>
          <span style="font-size:11px;color:#6B7280">${catDone}/${catReqs.length}</span>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:11px">
          <thead><tr style="border-bottom:1px solid #F3F4F6">
            <th style="padding:8px 12px;text-align:left;color:#6B7280;font-weight:600;width:36px"></th>
            <th style="padding:8px 12px;text-align:left;color:#6B7280;font-weight:600">Documento</th>
            <th style="padding:8px 12px;text-align:center;color:#6B7280;font-weight:600;width:90px">Tipo</th>
            <th style="padding:8px 12px;text-align:left;color:#6B7280;font-weight:600">Archivos</th>
            <th style="padding:8px 12px;text-align:center;color:#6B7280;font-weight:600;width:90px">Acción</th>
          </tr></thead><tbody>`;

      catReqs.forEach(req => {
        const reqDocs = docs[req.id] || [];
        const hasDoc  = reqDocs.length > 0;
        const dot = hasDoc
          ? `<span style="width:8px;height:8px;border-radius:50%;background:#16A34A;display:inline-block"></span>`
          : req.required
          ? `<span style="width:8px;height:8px;border-radius:50%;background:#EF4444;display:inline-block"></span>`
          : `<span style="width:8px;height:8px;border-radius:50%;border:2px solid #D1D5DB;display:inline-block"></span>`;

        html += `<tr style="border-bottom:1px solid #F9FAFB">
          <td style="padding:8px 12px;text-align:center">${dot}</td>
          <td style="padding:8px 12px;${hasDoc ? 'color:#111827;font-weight:500' : 'color:#374151'}">${_esc(req.name)}</td>
          <td style="padding:8px 12px;text-align:center">
            ${req.required
              ? `<span style="padding:2px 7px;border-radius:8px;font-size:9px;font-weight:700;background:#FEE2E2;color:#DC2626">Obligatorio</span>`
              : `<span style="padding:2px 7px;border-radius:8px;font-size:9px;font-weight:700;background:#F1F5F9;color:#94A3B8">Opcional</span>`}
          </td>
          <td style="padding:8px 12px">
            ${hasDoc
              ? reqDocs.map(d => `
                <div style="display:inline-flex;align-items:center;gap:5px;background:#F0F9FF;
                            border:1px solid #BAE6FD;border-radius:5px;padding:3px 8px;font-size:10px;margin:1px">
                  <span style="color:#0369A1;cursor:pointer;font-weight:600"
                    onclick="window.EmployeesNewPage.openMexDoc('${_esc(d.path)}')">
                    📄 ${_esc(d.name)}
                  </span>
                  <span style="color:#94A3B8;font-size:9px">${d.uploaded_at || ''}</span>
                  <button onclick="window.EmployeesNewPage.deleteMexDoc('${_esc(emp.id)}','${req.id}','${_esc(d.name)}')"
                    style="background:none;border:none;cursor:pointer;color:#DC2626;font-size:11px;padding:0;line-height:1" title="Eliminar">×</button>
                </div>`).join('')
              : `<span style="color:#9CA3AF;font-size:10px">— Sin archivos —</span>`}
          </td>
          <td style="padding:8px 12px;text-align:center">
            <button onclick="window.EmployeesNewPage.uploadMexDoc('${_esc(emp.id)}','${req.id}')"
              style="padding:3px 10px;border-radius:4px;border:1px solid #D1D5DB;background:#F9FAFB;
                     font-size:10px;cursor:pointer;font-family:inherit;color:#374151;white-space:nowrap">
              📎 Subir
            </button>
          </td>
        </tr>`;
      });

      html += `</tbody></table></div>`;
    });

    area.innerHTML = html;
  }

  // ─── QHE MEX Document Actions ─────────────────────────────────────────────

  async function uploadMexDoc(empId, reqId) {
    App.showSpinner();
    try {
      const res = await API.uploadMexEmpDoc(empId, reqId);
      if (res && res.success) {
        const all = await API.getEmployees();
        _allEmployees = all;
        _mexEmployees = all.filter(e => e.entity === 'QHEMEX');
        App.showToast('Documento subido: ' + res.doc.name);
        _renderMexEmployees();
      }
    } catch(e) { App.showError('Error al subir: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  async function openMexDoc(path) {
    try { await API.openEmployeeDoc(path); }
    catch(e) { App.showError('No se puede abrir el archivo: ' + e.message); }
  }

  async function deleteMexDoc(empId, reqId, filename) {
    if (!confirm(`¿Eliminar "${filename}"?`)) return;
    App.showSpinner();
    try {
      await API.deleteMexEmpDoc(empId, reqId, filename);
      const all = await API.getEmployees();
      _allEmployees = all;
      _mexEmployees = all.filter(e => e.entity === 'QHEMEX');
      App.showToast('Documento eliminado');
      _renderMexEmployees();
    } catch(e) { App.showError('Error al eliminar: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  // ─── US Employee Document File (shared by TMS & QHE USA) ──────────────────

  const US_CAT_ICONS = {
    'Hiring & Legal Documentation': '📝',
    'Identity & Eligibility':       '🪪',
    'Benefits Enrollment':          '💊',
    'HR & Compliance':              '⚖️',
    'Annual & Ongoing Records':     '📅',
  };

  function openTmsExpediente(id) {
    _expedienteEmpId  = id;
    _expedienteEntity = 'tms';
    _renderTmsEmployees();
  }

  function openQheExpediente(id) {
    _expedienteEmpId  = id;
    _expedienteEntity = 'qhe';
    _renderQheEmployees();
  }

  function closeExpediente() {
    const entity = _expedienteEntity;
    _expedienteEmpId  = null;
    _expedienteEntity = null;
    if (entity === 'tms') _renderTmsEmployees();
    else _renderQheEmployees();
  }

  function _renderUsExpediente(emp) {
    const area = document.getElementById('empNewArea');
    if (!area) return;

    const docs         = emp.employee_docs || {};
    const cats         = [...new Set(US_DOC_REQS.map(r => r.cat))];
    const totalReqs    = US_DOC_REQS.length;
    const requiredReqs = US_DOC_REQS.filter(r => r.required).length;
    const uploadedCount= US_DOC_REQS.filter(r => (docs[r.id] || []).length > 0).length;
    const requiredDone = US_DOC_REQS.filter(r => r.required && (docs[r.id] || []).length > 0).length;
    const pct          = requiredReqs ? Math.round(requiredDone / requiredReqs * 100) : 0;
    const barColor     = pct >= 80 ? '#16A34A' : pct >= 50 ? '#F59E0B' : '#2563EB';
    const entityLabel  = _expedienteEntity === 'tms' ? 'TMS' : 'QHE USA';

    let html = `
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:20px">
      <button onclick="window.EmployeesNewPage.closeExpediente()"
        style="padding:5px 12px;border-radius:6px;border:1px solid #D1D5DB;background:#fff;font-size:12px;cursor:pointer;font-family:inherit">
        ← Back
      </button>
      <div style="flex:1">
        <div style="font-size:16px;font-weight:700;color:#1F2937">📁 ${_esc(emp.full_name)}</div>
        <div style="font-size:11px;color:#6B7280">${_esc(emp.position || '—')} · ${_esc(emp.department || '—')} · ${entityLabel} Employee Document File</div>
      </div>
      <div style="text-align:right">
        <div style="font-size:24px;font-weight:800;color:${barColor}">${pct}%</div>
        <div style="font-size:9px;color:#9CA3AF">Required docs</div>
      </div>
    </div>

    <div style="background:#F3F4F6;border-radius:6px;height:8px;overflow:hidden;margin-bottom:12px">
      <div style="width:${pct}%;height:100%;background:${barColor};transition:width 0.3s"></div>
    </div>
    <div style="display:flex;gap:16px;font-size:10px;margin-bottom:20px;flex-wrap:wrap">
      <span style="color:#16A34A">✔ ${uploadedCount} with documents</span>
      <span style="color:#DC2626">⚠ ${requiredReqs - requiredDone} required pending</span>
      <span style="color:#6B7280">○ ${totalReqs - uploadedCount} without files</span>
    </div>`;

    cats.forEach(cat => {
      const catReqs = US_DOC_REQS.filter(r => r.cat === cat);
      const catDone = catReqs.filter(r => (docs[r.id] || []).length > 0).length;

      html += `<div style="background:white;border:1px solid #E5E7EB;border-radius:10px;margin-bottom:14px;overflow:hidden">
        <div style="padding:12px 16px;background:#F8FAFC;border-bottom:1px solid #E5E7EB;display:flex;align-items:center;gap:10px">
          <span style="font-size:16px">${US_CAT_ICONS[cat] || '📌'}</span>
          <span style="font-size:13px;font-weight:700;color:#1F2937;flex:1">${cat}</span>
          <span style="font-size:11px;color:#6B7280">${catDone}/${catReqs.length}</span>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:11px">
          <thead><tr style="border-bottom:1px solid #F3F4F6">
            <th style="padding:8px 12px;text-align:left;color:#6B7280;font-weight:600;width:36px"></th>
            <th style="padding:8px 12px;text-align:left;color:#6B7280;font-weight:600">Document</th>
            <th style="padding:8px 12px;text-align:center;color:#6B7280;font-weight:600;width:80px">Type</th>
            <th style="padding:8px 12px;text-align:left;color:#6B7280;font-weight:600">Files</th>
            <th style="padding:8px 12px;text-align:center;color:#6B7280;font-weight:600;width:90px">Action</th>
          </tr></thead><tbody>`;

      catReqs.forEach(req => {
        const reqDocs = docs[req.id] || [];
        const hasDoc  = reqDocs.length > 0;
        const statusDot = hasDoc
          ? `<span style="width:8px;height:8px;border-radius:50%;background:#16A34A;display:inline-block"></span>`
          : req.required
          ? `<span style="width:8px;height:8px;border-radius:50%;background:#EF4444;display:inline-block"></span>`
          : `<span style="width:8px;height:8px;border-radius:50%;border:2px solid #D1D5DB;display:inline-block"></span>`;

        html += `<tr style="border-bottom:1px solid #F9FAFB">
          <td style="padding:8px 12px;text-align:center">${statusDot}</td>
          <td style="padding:8px 12px;${hasDoc ? 'color:#111827;font-weight:500' : 'color:#374151'}">${_esc(req.name)}</td>
          <td style="padding:8px 12px;text-align:center">
            ${req.required
              ? `<span style="padding:2px 7px;border-radius:8px;font-size:9px;font-weight:700;background:#FEE2E2;color:#DC2626">Required</span>`
              : `<span style="padding:2px 7px;border-radius:8px;font-size:9px;font-weight:700;background:#F1F5F9;color:#94A3B8">Optional</span>`}
          </td>
          <td style="padding:8px 12px">
            ${hasDoc
              ? reqDocs.map(d => `
                <div style="display:inline-flex;align-items:center;gap:5px;background:#F0F9FF;
                            border:1px solid #BAE6FD;border-radius:5px;padding:3px 8px;font-size:10px;margin:1px">
                  <span style="color:#0369A1;cursor:pointer;font-weight:600"
                    onclick="window.EmployeesNewPage.openEmpDoc('${_esc(d.path)}')">
                    📄 ${_esc(d.name)}
                  </span>
                  <span style="color:#94A3B8;font-size:9px">${d.uploaded_at || ''}</span>
                  <button onclick="window.EmployeesNewPage.deleteEmpDoc('${_esc(emp.id)}','${req.id}','${_esc(d.name)}')"
                    style="background:none;border:none;cursor:pointer;color:#DC2626;font-size:11px;padding:0;line-height:1" title="Remove">×</button>
                </div>`).join('')
              : `<span style="color:#9CA3AF;font-size:10px">— No files uploaded —</span>`}
          </td>
          <td style="padding:8px 12px;text-align:center">
            <button onclick="window.EmployeesNewPage.uploadEmpDoc('${_esc(emp.id)}','${req.id}')"
              style="padding:3px 10px;border-radius:4px;border:1px solid #D1D5DB;background:#F9FAFB;
                     font-size:10px;cursor:pointer;font-family:inherit;color:#374151;white-space:nowrap">
              📎 Upload
            </button>
          </td>
        </tr>`;
      });

      html += `</tbody></table></div>`;
    });

    area.innerHTML = html;
  }

  // ─── US Employee Document Actions ─────────────────────────────────────────

  async function uploadEmpDoc(empId, reqId) {
    App.showSpinner();
    try {
      const res = await API.uploadEmployeeDoc(empId, reqId);
      if (res && res.success) {
        const all = await API.getEmployees();
        _allEmployees  = all;
        _tmsEmployees  = all.filter(e => (e.entity || 'TMS') === 'TMS');
        _qheEmployees  = all.filter(e => e.entity === 'QHEUSA');
        App.showToast('Uploaded: ' + res.doc.name);
        if (_expedienteEntity === 'tms') _renderTmsEmployees();
        else _renderQheEmployees();
      }
    } catch(e) { App.showError('Upload failed: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  async function openEmpDoc(path) {
    try { await API.openEmployeeDoc(path); }
    catch(e) { App.showError('Cannot open file: ' + e.message); }
  }

  async function deleteEmpDoc(empId, reqId, filename) {
    if (!confirm(`Remove "${filename}"?`)) return;
    App.showSpinner();
    try {
      await API.deleteEmployeeDoc(empId, reqId, filename);
      const all = await API.getEmployees();
      _allEmployees = all;
      _tmsEmployees = all.filter(e => (e.entity || 'TMS') === 'TMS');
      _qheEmployees = all.filter(e => e.entity === 'QHEUSA');
      App.showToast('Document removed');
      if (_expedienteEntity === 'tms') _renderTmsEmployees();
      else _renderQheEmployees();
    } catch(e) { App.showError('Delete failed: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  function openMexForm(id) {
    _openEntityForm(id, 'QHEMEX', _loadMexEmployees);
  }

  async function removeMexEmployee(id) {
    const emp = _mexEmployees.find(e => e.id === id);
    if (!confirm(`Delete employee "${emp?.full_name || id}"?`)) return;
    App.showSpinner();
    try {
      await API.deleteEmployee(id);
      App.showToast('Employee deleted');
      await _loadMexEmployees();
    } catch (e) {
      App.showError('Delete failed: ' + e.message);
    } finally {
      App.hideSpinner();
    }
  }

  // ─── Public API ────────────────────────────────────────────────────────────

  return {
    load,
    switchTab,
    // TMS
    setTmsFilter,
    openTmsForm,
    removeTmsEmployee,
    openTmsExpediente,
    // QHE USA
    setQheFilter,
    openQheForm,
    removeQheEmployee,
    openQheExpediente,
    // Shared US doc file
    closeExpediente,
    uploadEmpDoc,
    openEmpDoc,
    deleteEmpDoc,
    // QHE MEX
    setMexFilter,
    openMexForm,
    removeMexEmployee,
    openMexExpediente,
    closeMexExpediente,
    uploadMexDoc,
    openMexDoc,
    deleteMexDoc,
  };
})();

window.EmployeesNewPage = EmployeesNewPage;
