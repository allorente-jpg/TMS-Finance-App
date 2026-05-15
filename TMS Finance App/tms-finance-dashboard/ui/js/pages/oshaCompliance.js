/**
 * oshaCompliance.js — Standalone OSHA Compliance page
 * Tabs: Compliance Items | Compliance by Category | Audit Management
 */
const OshaCompliancePage = (() => {
  let _data = {};
  let _dirty = false;
  let _activeTab = 'items'; // items | audits
  let _selectedCat = null;  // selected category id for detail view

  const OSHA_CATEGORIES = [
    { id: 'osha_general', name: 'General Duty & Recordkeeping', icon: '📋', color: '#2E75B6', items: [
      { name: 'OSHA 300 Log — Log of Work-Related Injuries and Illnesses', required: true },
      { name: 'OSHA 300A — Summary of Work-Related Injuries (annual posting)', required: true },
      { name: 'OSHA 301 — Injury and Illness Incident Report', required: true },
      { name: 'Written Safety and Health Policy', required: true },
      { name: 'OSHA Poster (Job Safety and Health — It\'s the Law)', required: true },
      { name: 'Workplace Injury/Illness Reporting Procedures', required: true },
      { name: 'Annual OSHA 300A Summary Posting (Feb 1 – Apr 30)', required: true },
      { name: 'Electronic Submission of Injury Data (OSHA ITA Portal)', required: true },
    ]},
    { id: 'osha_hazcom', name: 'Hazard Communication (HazCom / GHS)', icon: '☠️', color: '#DC2626', items: [
      { name: 'Written Hazard Communication Program', required: true },
      { name: 'Safety Data Sheets (SDS) for all hazardous chemicals', required: true },
      { name: 'SDS Accessibility Plan (physical + electronic)', required: true },
      { name: 'Chemical Inventory List', required: true },
      { name: 'GHS-Compliant Container Labels', required: true },
      { name: 'HazCom Employee Training Records', required: true },
      { name: 'Contractor Notification of Chemical Hazards', required: false },
    ]},
    { id: 'osha_ppe', name: 'Personal Protective Equipment (PPE)', icon: '🦺', color: '#D97706', items: [
      { name: 'PPE Hazard Assessment (written certification)', required: true },
      { name: 'PPE Selection Documentation', required: true },
      { name: 'PPE Training Records (initial + refresher)', required: true },
      { name: 'PPE Inspection & Maintenance Log', required: true },
      { name: 'Respiratory Protection Program (if respirators used)', required: false },
      { name: 'Hearing Conservation Program (if noise > 85 dBA)', required: false },
    ]},
    { id: 'osha_emergency', name: 'Emergency Action & Fire Prevention', icon: '🔥', color: '#EF4444', items: [
      { name: 'Written Emergency Action Plan (EAP)', required: true },
      { name: 'Fire Prevention Plan', required: true },
      { name: 'Evacuation Routes & Maps (posted)', required: true },
      { name: 'Emergency Drill Records (fire, severe weather, spill)', required: true },
      { name: 'Fire Extinguisher Inspection Records (monthly + annual)', required: true },
      { name: 'Emergency Contact List & Chain of Command', required: true },
      { name: 'First Aid Kit Inspection Records', required: true },
      { name: 'AED Maintenance Records (if applicable)', required: false },
    ]},
    { id: 'osha_forklift', name: 'Powered Industrial Trucks (Forklifts)', icon: '🏗️', color: '#7C3AED', items: [
      { name: 'Forklift Operator Certification Records', required: true },
      { name: 'Operator Training Program (classroom + practical + evaluation)', required: true },
      { name: 'Refresher Training Records (every 3 years)', required: true },
      { name: 'Daily Pre-Shift Forklift Inspection Checklists', required: true },
      { name: 'Forklift Maintenance & Repair Log', required: true },
      { name: 'Pedestrian Safety Plan for Forklift Areas', required: true },
      { name: 'Load Capacity Charts (posted on each unit)', required: true },
    ]},
    { id: 'osha_lockout', name: 'Lockout/Tagout (LOTO)', icon: '🔒', color: '#059669', items: [
      { name: 'Written Lockout/Tagout Program', required: true },
      { name: 'Machine-Specific LOTO Procedures', required: true },
      { name: 'LOTO Training Records (authorized + affected employees)', required: true },
      { name: 'Annual LOTO Procedure Audit/Inspection Records', required: true },
      { name: 'LOTO Device Inventory', required: false },
    ]},
    { id: 'osha_electrical', name: 'Electrical Safety', icon: '⚡', color: '#0891B2', items: [
      { name: 'Electrical Safety Program', required: true },
      { name: 'Arc Flash Hazard Analysis', required: true },
      { name: 'Electrical Panel Labeling (circuit directory)', required: true },
      { name: 'GFI Protection Records (for wet/damp locations)', required: true },
      { name: 'Qualified Electrical Worker Training Records', required: true },
      { name: 'Electrical Equipment Inspection Log', required: false },
    ]},
    { id: 'osha_walking', name: 'Walking/Working Surfaces & Fall Protection', icon: '🪜', color: '#EA580C', items: [
      { name: 'Fall Protection Plan (for work at 4+ feet)', required: true },
      { name: 'Ladder Safety Program & Inspection Records', required: true },
      { name: 'Guardrail / Railing Inspection Records', required: true },
      { name: 'Loading Dock Safety Procedures', required: true },
      { name: 'Housekeeping & Aisle Maintenance Program', required: true },
      { name: 'Floor Opening & Hole Protection Plan', required: false },
      { name: 'Fall Protection Training Records', required: true },
    ]},
    { id: 'osha_ergonomics', name: 'Ergonomics & Material Handling', icon: '📦', color: '#16A34A', items: [
      { name: 'Ergonomic Assessment Program', required: false },
      { name: 'Manual Lifting Guidelines & Training Records', required: true },
      { name: 'Repetitive Motion Injury Prevention Plan', required: false },
      { name: 'Material Handling Equipment Training Records', required: true },
      { name: 'Workstation Assessment Records', required: false },
    ]},
    { id: 'osha_fleet', name: 'Fleet & Vehicle Safety', icon: '🚛', color: '#1B3A5C', items: [
      { name: 'Fleet Safety Program', required: true },
      { name: 'Driver Qualification Files (DOT requirements)', required: true },
      { name: 'Vehicle Pre-Trip / Post-Trip Inspection Records', required: true },
      { name: 'Driver Training & Certification Records', required: true },
      { name: 'Accident/Incident Investigation Reports', required: true },
      { name: 'Hours of Service (HOS) Compliance Records', required: true },
      { name: 'Drug & Alcohol Testing Program (DOT)', required: true },
      { name: 'Vehicle Maintenance & Repair Records', required: true },
    ]},
    { id: 'osha_training', name: 'Training & Documentation', icon: '🎓', color: '#4F46E5', items: [
      { name: 'New Employee Safety Orientation Records', required: true },
      { name: 'Job-Specific Safety Training Records', required: true },
      { name: 'Annual Safety Training Calendar', required: true },
      { name: 'Toolbox Talk / Safety Meeting Records', required: true },
      { name: 'Supervisor Safety Training Records', required: true },
      { name: 'Multi-Language Training Materials (if applicable)', required: false },
      { name: 'Training Effectiveness Evaluation Records', required: false },
    ]},
    { id: 'osha_medical', name: 'Medical & Health Programs', icon: '🏥', color: '#DB2777', items: [
      { name: 'Bloodborne Pathogen Exposure Control Plan', required: true },
      { name: 'First Aid/CPR Trained Personnel List', required: true },
      { name: 'Medical Surveillance Records (if required)', required: false },
      { name: 'Workplace Violence Prevention Program', required: false },
      { name: 'Heat Illness Prevention Plan', required: true },
      { name: 'COVID-19 / Infectious Disease Response Plan', required: false },
    ]},
  ];

  async function load() {
    window.App.showSpinner();
    try {
      const saved = await API.getCompliance();
      _data = (saved && typeof saved === 'object') ? saved : {};
      _dirty = false;
      _render();
    } catch (e) { window.App.showError('Failed to load OSHA data: ' + e.message); }
    finally { window.App.hideSpinner(); }
  }

  function switchTab(t) { _activeTab = t; _render(); }
  function selectCat(id) { _selectedCat = (_selectedCat === id) ? null : id; _render(); }

  function _render() {
    const container = document.getElementById('oshaContent');
    if (!container) return;
    let html = _renderTabBar();
    if (_activeTab === 'items') html += _renderItems();
    else if (_activeTab === 'audits') html += _renderAudits();
    container.innerHTML = html;
  }

  function _renderTabBar() {
    const tabs = [
      { id: 'items', label: 'Compliance Items', icon: '📋' },
      { id: 'audits', label: 'Audit Management', icon: '🔍' },
    ];
    let html = `<div style="display:flex;gap:4px;margin-bottom:20px;border-bottom:2px solid #E5E7EB;padding-bottom:0">`;
    tabs.forEach(t => {
      const a = _activeTab === t.id;
      html += `<button onclick="window.OshaCompliancePage.switchTab('${t.id}')"
        style="display:flex;align-items:center;gap:6px;padding:10px 20px;border:none;border-bottom:3px solid ${a?'#D97706':'transparent'};background:${a?'#FFFBEB':'transparent'};cursor:pointer;font-family:inherit;font-size:13px;font-weight:${a?'700':'500'};color:${a?'#D97706':'#6B7280'};margin-bottom:-2px;border-radius:8px 8px 0 0;transition:all 0.15s">
        <span>${t.icon}</span> ${t.label}</button>`;
    });
    return html + `</div>`;
  }

  // ─── Items Tab ──────────────────────────────────────────────────────────
  function _renderItems() {
    const oshaData = _data.osha || {};
    let html = '';
    let totalItems = 0, completed = 0, inProgress = 0, notStarted = 0;
    OSHA_CATEGORIES.forEach(cat => cat.items.forEach((_, i) => {
      totalItems++;
      const s = (oshaData[cat.id]||{})[i]?.status||'not_started';
      if (s==='compliant') completed++; else if (s==='in_progress') inProgress++; else notStarted++;
    }));
    html += `<div class="kpi-row">
      <div class="kpi-card green"><div class="kpi-label">Compliant</div><div class="kpi-value">${completed}/${totalItems}</div><div class="kpi-sub">${totalItems?Math.round(completed/totalItems*100):0}%</div></div>
      <div class="kpi-card yellow"><div class="kpi-label">In Progress</div><div class="kpi-value">${inProgress}</div></div>
      <div class="kpi-card red"><div class="kpi-label">Not Started</div><div class="kpi-value">${notStarted}</div></div>
      <div class="kpi-card blue"><div class="kpi-label">Categories</div><div class="kpi-value">${OSHA_CATEGORIES.length}</div></div>
    </div>`;
    html += `<div style="display:flex;justify-content:flex-end;margin-bottom:16px"><button onclick="window.OshaCompliancePage.save()" style="padding:8px 20px;background:${_dirty?'#2563EB':'#9CA3AF'};color:#fff;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer" ${_dirty?'':'disabled'}>${_dirty?'Save Changes':'Saved'}</button></div>`;
    // Compliance by Category summary + nav
    html += _renderByCategorySummary(oshaData);
    // Only show selected category detail
    if (_selectedCat) {
      const cat = OSHA_CATEGORIES.find(c => c.id === _selectedCat);
      if (cat) html += _renderCatSection(cat, oshaData);
    } else {
      html += `<div style="text-align:center;padding:30px;color:#9CA3AF;font-size:13px">Select a category above to view its compliance items.</div>`;
    }
    return html;
  }

  function _renderCatSection(cat, oshaData) {
    const cd = oshaData[cat.id]||{};
    const cc = cat.items.filter((_,i)=>(cd[i]?.status||'')==='compliant').length;
    const p = cat.items.length?Math.round(cc/cat.items.length*100):0;
    let h = `<div id="osha_${cat.id}" style="background:#fff;border-radius:10px;padding:18px 20px;box-shadow:var(--shadow);border:1px solid #E5E7EB;border-left:4px solid ${cat.color};margin-bottom:16px">`;
    h += `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><div style="display:flex;align-items:center;gap:8px"><span style="font-size:20px">${cat.icon}</span><span style="font-size:14px;font-weight:700;color:#1E293B">${cat.name}</span></div><div style="display:flex;align-items:center;gap:12px"><div style="width:120px;background:#F3F4F6;border-radius:6px;height:8px;overflow:hidden"><div style="width:${p}%;height:100%;background:${cat.color};border-radius:6px"></div></div><span style="font-size:12px;font-weight:700;color:${cat.color}">${p}%</span><span style="font-size:10px;color:#6B7280">${cc}/${cat.items.length}</span></div></div>`;
    h += `<table style="width:100%;border-collapse:collapse">`;
    cat.items.forEach((item,idx) => { h += _renderItem('osha', cat.id, idx, item, cd[idx]||{}); });
    return h + `</table></div>`;
  }

  function _renderItem(ns, catId, idx, item, itemData) {
    const status=itemData.status||'not_started', docs=itemData.documents||[], notes=itemData.notes||'';
    const reqDesc = itemData.requirements || '';
    const implSteps = itemData.implementation_steps || '';
    const evidence = itemData.evidence || '';
    const docEn = itemData.doc_en || null;
    const docEs = itemData.doc_es || null;
    const hasEN = docEn && docEn.path;
    const hasES = docEs && docEs.path;
    const sc={compliant:'#16A34A',in_progress:'#D97706',not_started:'#9CA3AF',non_compliant:'#DC2626',not_applicable:'#6B7280'};
    const sb={compliant:'#DCFCE7',in_progress:'#FEF3C7',not_started:'#F3F4F6',non_compliant:'#FEE2E2',not_applicable:'#F3F4F6'};

    let h=`<tr style="border-top:1px solid #E5E7EB"><td colspan="4" style="padding:14px 12px">`;

    // Header row: name + status
    h+=`<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px">
      <div style="flex:1">
        <div style="font-size:12px;font-weight:700;color:#1E293B">${item.name}</div>
        ${item.required?'<span style="font-size:9px;color:#DC2626;font-weight:600;text-transform:uppercase">Required</span>':'<span style="font-size:9px;color:#6B7280">Recommended</span>'}
      </div>
      <select onchange="window.OshaCompliancePage.updateItem('${catId}',${idx},'status',this.value)" style="padding:4px 8px;border:2px solid ${sb[status]};border-radius:6px;font-size:11px;font-weight:600;color:${sc[status]};background:${sb[status]};cursor:pointer">
        <option value="not_started" ${status==='not_started'?'selected':''}>Not Started</option>
        <option value="in_progress" ${status==='in_progress'?'selected':''}>In Progress</option>
        <option value="compliant" ${status==='compliant'?'selected':''}>Compliant</option>
        <option value="non_compliant" ${status==='non_compliant'?'selected':''}>Non-Compliant</option>
        <option value="not_applicable" ${status==='not_applicable'?'selected':''}>Not Applicable</option>
      </select>
    </div>`;

    // Requirements & implementation
    h+=`<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
      <div>
        <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Compliance Requirements</div>
        <textarea rows="2" style="width:100%;font-size:11px;padding:4px 6px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;resize:vertical"
          placeholder="What must be complied with..."
          onchange="window.OshaCompliancePage.updateItem('${catId}',${idx},'requirements',this.value)">${reqDesc.replace(/</g,'&lt;')}</textarea>
      </div>
      <div>
        <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Implementation Steps</div>
        <textarea rows="2" style="width:100%;font-size:11px;padding:4px 6px;border:1px solid #E5E7EB;border-radius:4px;font-family:inherit;resize:vertical"
          placeholder="Steps to achieve compliance..."
          onchange="window.OshaCompliancePage.updateItem('${catId}',${idx},'implementation_steps',this.value)">${implSteps.replace(/</g,'&lt;')}</textarea>
      </div>
    </div>`;

    // Notes & Evidence
    h+=`<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
      <div>
        <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Notes</div>
        <input type="text" value="${notes.replace(/"/g,'&quot;')}" placeholder="Notes..."
          onchange="window.OshaCompliancePage.updateItem('${catId}',${idx},'notes',this.value)"
          style="width:100%;padding:4px 6px;border:1px solid #E5E7EB;border-radius:4px;font-size:11px">
      </div>
      <div>
        <div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Evidence / References</div>
        <input type="text" value="${evidence.replace(/"/g,'&quot;')}" placeholder="Documents, records..."
          onchange="window.OshaCompliancePage.updateItem('${catId}',${idx},'evidence',this.value)"
          style="width:100%;padding:4px 6px;border:1px solid #E5E7EB;border-radius:4px;font-size:11px">
      </div>
    </div>`;

    // Document uploads: English & Spanish + general uploads
    h+=`<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">`;

    // English document
    h+=`<div style="border:1px solid ${hasEN?'#16A34A':'#E5E7EB'};border-radius:6px;padding:6px 8px;background:${hasEN?'#F0FDF4':'#FAFAFA'}">
      <div style="display:flex;align-items:center;gap:4px;margin-bottom:4px">
        <span style="font-size:12px">\uD83C\uDDFA\uD83C\uDDF8</span><span style="font-size:9px;font-weight:600;color:#374151">English Manual</span>
      </div>`;
    if(hasEN){
      h+=`<div style="display:flex;align-items:center;gap:4px"><span style="font-size:10px;color:#1E40AF;cursor:pointer;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" onclick="window.OshaCompliancePage.openDoc('${catId}',${idx},'en')">${docEn.name}</span><button onclick="window.OshaCompliancePage.deleteDoc('${catId}',${idx},'en')" style="background:none;border:none;color:#DC2626;cursor:pointer;font-size:10px">✕</button></div>`;
    } else {
      h+=`<button onclick="window.OshaCompliancePage.uploadDoc('${catId}',${idx},'en')" style="font-size:9px;color:#2563EB;background:none;border:1px dashed #93C5FD;border-radius:4px;padding:3px 6px;cursor:pointer;width:100%">+ Upload English</button>`;
    }
    h+=`</div>`;

    // Spanish document
    h+=`<div style="border:1px solid ${hasES?'#16A34A':'#E5E7EB'};border-radius:6px;padding:6px 8px;background:${hasES?'#F0FDF4':'#FAFAFA'}">
      <div style="display:flex;align-items:center;gap:4px;margin-bottom:4px">
        <span style="font-size:12px">\uD83C\uDDF2\uD83C\uDDFD</span><span style="font-size:9px;font-weight:600;color:#374151">Manual en Espa\u00F1ol</span>
      </div>`;
    if(hasES){
      h+=`<div style="display:flex;align-items:center;gap:4px"><span style="font-size:10px;color:#1E40AF;cursor:pointer;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" onclick="window.OshaCompliancePage.openDoc('${catId}',${idx},'es')">${docEs.name}</span><button onclick="window.OshaCompliancePage.deleteDoc('${catId}',${idx},'es')" style="background:none;border:none;color:#DC2626;cursor:pointer;font-size:10px">✕</button></div>`;
    } else {
      h+=`<button onclick="window.OshaCompliancePage.uploadDoc('${catId}',${idx},'es')" style="font-size:9px;color:#2563EB;background:none;border:1px dashed #93C5FD;border-radius:4px;padding:3px 6px;cursor:pointer;width:100%">+ Upload Espa\u00F1ol</button>`;
    }
    h+=`</div>`;

    // General documents
    h+=`<div style="border:1px solid #E5E7EB;border-radius:6px;padding:6px 8px;background:#FAFAFA">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px">
        <span style="font-size:9px;font-weight:600;color:#374151">\uD83D\uDCC1 Other Documents</span>
        <button onclick="window.OshaCompliancePage.uploadDoc('${catId}',${idx},'general')" style="font-size:9px;color:#2563EB;background:none;border:none;cursor:pointer;font-weight:600">+ Add</button>
      </div>`;
    if(docs.length){
      docs.forEach((d,di)=>{h+=`<div style="display:flex;align-items:center;gap:3px;font-size:10px;padding:1px 0"><span style="color:#2563EB;cursor:pointer;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" onclick="window.OshaCompliancePage.openDoc('${catId}',${idx},${di})">${d.name}</span><button onclick="window.OshaCompliancePage.deleteDoc('${catId}',${idx},${di})" style="background:none;border:none;color:#DC2626;cursor:pointer;font-size:9px">✕</button></div>`;});
    } else {
      h+=`<div style="font-size:9px;color:#9CA3AF">No files</div>`;
    }
    h+=`</div>`;

    h+=`</div>`; // grid
    h+=`</td></tr>`;
    return h;
  }

  // ─── Compliance by Category Tab ─────────────────────────────────────────
  function _renderByCategorySummary(oshaData) {
    let html = '';

    // Progress bar per category (CTPAT style)
    html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:16px;margin-bottom:16px">
      <div style="font-size:12px;font-weight:700;color:#374151;margin-bottom:12px;text-transform:uppercase;letter-spacing:0.5px">OSHA Compliance by Category</div>`;
    OSHA_CATEGORIES.forEach(cat => {
      const cd = oshaData[cat.id] || {};
      const total = cat.items.length;
      const comp = cat.items.filter((_, i) => (cd[i]?.status || '') === 'compliant').length;
      const prog = cat.items.filter((_, i) => (cd[i]?.status || '') === 'in_progress').length;
      const catPct = total ? Math.round(comp / total * 100) : 0;

      html += `<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">
        <span style="font-size:14px;width:20px;text-align:center">${cat.icon}</span>
        <span style="font-size:11px;font-weight:600;color:#1F2937;width:260px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${cat.name}</span>
        <div style="flex:1;background:#E5E7EB;border-radius:3px;height:8px;overflow:hidden">
          <div style="display:flex;height:100%">
            <div style="background:${cat.color};width:${total ? comp/total*100 : 0}%"></div>
            <div style="background:#F59E0B;width:${total ? prog/total*100 : 0}%"></div>
          </div>
        </div>
        <span style="font-size:11px;font-weight:700;color:${catPct === 100 ? '#16A34A' : catPct >= 50 ? '#D97706' : '#DC2626'};width:40px;text-align:right">${catPct}%</span>
        <span style="font-size:10px;color:#9CA3AF;width:50px;text-align:right">${comp}/${total}</span>
      </div>`;
    });
    html += `</div>`;

    // Category nav buttons
    html += `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px">`;
    OSHA_CATEGORIES.forEach(cat => {
      const cd = oshaData[cat.id] || {};
      const comp = cat.items.filter((_, i) => (cd[i]?.status || '') === 'compliant').length;
      const total = cat.items.length;
      const isActive = _selectedCat === cat.id;
      html += `<button onclick="window.OshaCompliancePage.selectCat('${cat.id}')"
        style="display:flex;align-items:center;gap:6px;padding:6px 12px;border-radius:8px;border:2px solid ${isActive ? cat.color : '#E5E7EB'};background:${isActive ? cat.color + '15' : '#fff'};cursor:pointer;font-family:inherit;font-size:11px;font-weight:${isActive ? '700' : '500'};color:${isActive ? cat.color : '#6B7280'}">
        <span>${cat.icon}</span>
        <span>${cat.name.length > 20 ? cat.name.substring(0, 18) + '...' : cat.name}</span>
        <span style="background:${comp === total ? '#DCFCE7' : '#FEE2E2'};color:${comp === total ? '#166534' : '#991B1B'};font-size:9px;padding:1px 5px;border-radius:8px;font-weight:700">${comp}/${total}</span>
      </button>`;
    });
    html += `</div>`;

    return html;
  }

  function _renderByCategory() {
    const oshaData = _data.osha || {};
    let html = '';
    const rows = OSHA_CATEGORIES.map(cat => {
      const cd = oshaData[cat.id]||{};
      let comp=0, prog=0, notSt=0, nonComp=0;
      cat.items.forEach((_,i)=>{const s=(cd[i]?.status)||'not_started';if(s==='compliant')comp++;else if(s==='in_progress')prog++;else if(s==='non_compliant')nonComp++;else notSt++;});
      return { ...cat, comp, prog, notSt, nonComp, total: cat.items.length, pct: cat.items.length?Math.round(comp/cat.items.length*100):0 };
    });
    const totalAll=rows.reduce((s,r)=>s+r.total,0), compAll=rows.reduce((s,r)=>s+r.comp,0);

    html += `<div class="kpi-row"><div class="kpi-card green"><div class="kpi-label">Overall Compliance</div><div class="kpi-value">${totalAll?Math.round(compAll/totalAll*100):0}%</div><div class="kpi-sub">${compAll} of ${totalAll} items</div></div>`;
    html += `<div class="kpi-card blue"><div class="kpi-label">Best Category</div><div class="kpi-value" style="font-size:16px">${(rows.sort((a,b)=>b.pct-a.pct)[0]||{}).name||'—'}</div><div class="kpi-sub">${(rows[0]||{}).pct||0}%</div></div>`;
    html += `<div class="kpi-card red"><div class="kpi-label">Weakest Category</div><div class="kpi-value" style="font-size:16px">${(rows.sort((a,b)=>a.pct-b.pct)[0]||{}).name||'—'}</div><div class="kpi-sub">${(rows[0]||{}).pct||0}%</div></div>`;
    html += `<div class="kpi-card yellow"><div class="kpi-label">Non-Compliant Items</div><div class="kpi-value">${rows.reduce((s,r)=>s+r.nonComp,0)}</div></div></div>`;

    // Re-sort by name for table
    rows.sort((a,b)=>a.name.localeCompare(b.name));

    html += `<div class="table-card" style="margin-top:16px"><div class="table-header"><div class="table-header-title">OSHA Compliance by Category</div></div><div class="table-wrap"><table><thead><tr><th style="text-align:left;min-width:250px">Category</th><th style="text-align:right">Total</th><th style="text-align:right">Compliant</th><th style="text-align:right">In Progress</th><th style="text-align:right">Not Started</th><th style="text-align:right">Non-Compliant</th><th style="text-align:right;min-width:120px">Completion</th></tr></thead><tbody>`;
    rows.forEach(r => {
      html += `<tr><td style="font-weight:600"><span style="margin-right:6px">${r.icon}</span>${r.name}</td><td style="text-align:right">${r.total}</td><td style="text-align:right;color:#16A34A;font-weight:600">${r.comp}</td><td style="text-align:right;color:#D97706">${r.prog}</td><td style="text-align:right;color:#9CA3AF">${r.notSt}</td><td style="text-align:right;color:#DC2626;font-weight:600">${r.nonComp}</td><td style="text-align:right"><div style="display:flex;align-items:center;gap:8px;justify-content:flex-end"><div style="width:80px;background:#F3F4F6;border-radius:4px;height:6px;overflow:hidden"><div style="width:${r.pct}%;height:100%;background:${r.color};border-radius:4px"></div></div><span style="font-size:11px;font-weight:700;color:${r.color}">${r.pct}%</span></div></td></tr>`;
    });
    html += `<tr style="font-weight:700;border-top:2px solid #374151;background:#F8FAFC"><td>TOTAL</td><td style="text-align:right">${totalAll}</td><td style="text-align:right;color:#16A34A">${compAll}</td><td style="text-align:right;color:#D97706">${rows.reduce((s,r)=>s+r.prog,0)}</td><td style="text-align:right">${rows.reduce((s,r)=>s+r.notSt,0)}</td><td style="text-align:right;color:#DC2626">${rows.reduce((s,r)=>s+r.nonComp,0)}</td><td style="text-align:right;font-weight:700">${totalAll?Math.round(compAll/totalAll*100):0}%</td></tr>`;
    html += `</tbody></table></div></div>`;
    return html;
  }

  // ─── Audit Management Tab ───────────────────────────────────────────────
  function _renderAudits() {
    if (!_data.osha_audits) _data.osha_audits = [];
    const audits = _data.osha_audits;
    let html = '';
    html += `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px"><div style="font-size:14px;font-weight:700;color:#1E293B">${audits.length} Audit${audits.length!==1?'s':''}</div><button onclick="window.OshaCompliancePage.addAudit()" style="padding:8px 16px;background:#2563EB;color:#fff;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer">+ New Audit</button></div>`;
    if (!audits.length) { return html + `<div style="text-align:center;padding:40px;color:#9CA3AF">No audits yet. Click "+ New Audit" to create one.</div>`; }
    html += `<div class="table-card"><div class="table-wrap"><table><thead><tr><th style="text-align:left">Date</th><th style="text-align:left">Type</th><th style="text-align:left">Auditor</th><th style="text-align:left">Status</th><th style="text-align:left;min-width:200px">Findings</th><th style="text-align:center">Actions</th></tr></thead><tbody>`;
    audits.forEach((a, i) => {
      const stMap = { scheduled:'#2563EB', in_progress:'#D97706', completed:'#16A34A', cancelled:'#6B7280' };
      html += `<tr><td>${a.date||'—'}</td><td>${a.type||'—'}</td><td>${a.auditor||'—'}</td><td><span style="padding:2px 8px;border-radius:10px;font-size:10px;font-weight:600;background:${stMap[a.status]||'#F3F4F6'}20;color:${stMap[a.status]||'#6B7280'}">${a.status||'scheduled'}</span></td><td style="font-size:12px">${a.findings||'—'}</td><td style="text-align:center"><button onclick="window.OshaCompliancePage.deleteAudit(${i})" style="background:none;border:none;color:#DC2626;cursor:pointer;font-size:12px" title="Delete">✕</button></td></tr>`;
    });
    html += `</tbody></table></div></div>`;
    return html;
  }

  function addAudit() {
    if (!_data.osha_audits) _data.osha_audits = [];
    _data.osha_audits.push({ date: new Date().toISOString().slice(0,10), type: 'Internal Safety Inspection', auditor: '', status: 'scheduled', findings: '' });
    _dirty = true; _render();
  }

  function deleteAudit(idx) {
    if (!confirm('Delete this audit?')) return;
    _data.osha_audits.splice(idx, 1);
    _dirty = true; _render();
  }

  // ─── Shared handlers ────────────────────────────────────────────────────
  function updateItem(catId, idx, field, value) {
    if (!_data.osha) _data.osha = {};
    if (!_data.osha[catId]) _data.osha[catId] = {};
    if (!_data.osha[catId][idx]) _data.osha[catId][idx] = {};
    _data.osha[catId][idx][field] = value;
    _dirty = true; _render();
  }

  async function save() {
    window.App.showSpinner();
    try { await API.saveCompliance(_data); _dirty = false; window.App.showToast('OSHA compliance saved'); _render(); }
    catch (e) { window.App.showError('Save failed: ' + e.message); }
    finally { window.App.hideSpinner(); }
  }

  async function uploadDoc(catId, idx, lang) {
    try {
      const r = await API.uploadComplianceDoc(catId, idx, lang || 'osha');
      if (!r.success) { if (r.error!=='No file selected') window.App.showError(r.error); return; }
      if (!_data.osha) _data.osha={}; if (!_data.osha[catId]) _data.osha[catId]={}; if (!_data.osha[catId][idx]) _data.osha[catId][idx]={};
      if (lang === 'en' || lang === 'es') {
        const key = lang === 'en' ? 'doc_en' : 'doc_es';
        _data.osha[catId][idx][key] = { name: r.original_name || r.path.split('/').pop(), path: r.path };
      } else {
        if (!_data.osha[catId][idx].documents) _data.osha[catId][idx].documents=[];
        _data.osha[catId][idx].documents.push({name:r.original_name,path:r.path});
      }
      _dirty=true; window.App.showToast('Document uploaded'); _render();
    } catch(e){window.App.showError('Upload failed: '+e.message);}
  }

  function openDoc(catId, idx, docIdxOrLang) {
    const itemData = ((_data.osha||{})[catId]||{})[idx] || {};
    if (docIdxOrLang === 'en' && itemData.doc_en) { API.openComplianceDoc(itemData.doc_en.path); return; }
    if (docIdxOrLang === 'es' && itemData.doc_es) { API.openComplianceDoc(itemData.doc_es.path); return; }
    const d = itemData.documents?.[docIdxOrLang];
    if (d && d.path) API.openComplianceDoc(d.path);
  }

  async function deleteDoc(catId, idx, docIdxOrLang) {
    const itemData = ((_data.osha||{})[catId]||{})[idx] || {};
    if (docIdxOrLang === 'en' || docIdxOrLang === 'es') {
      const key = docIdxOrLang === 'en' ? 'doc_en' : 'doc_es';
      const doc = itemData[key];
      if (!doc || !confirm(`Delete "${doc.name}"?`)) return;
      try { if (doc.path) await API.deleteComplianceDoc(doc.path); delete _data.osha[catId][idx][key]; _dirty=true; window.App.showToast('Document deleted'); _render(); }
      catch(e) { window.App.showError('Delete failed: '+e.message); }
    } else {
      const d = itemData.documents?.[docIdxOrLang];
      if(!d||!confirm(`Delete "${d.name}"?`))return;
      try{if(d.path)await API.deleteComplianceDoc(d.path);_data.osha[catId][idx].documents.splice(docIdxOrLang,1);_dirty=true;window.App.showToast('Document deleted');_render();}
      catch(e){window.App.showError('Delete failed: '+e.message);}
    }
  }

  return { load, save, switchTab, selectCat, updateItem, uploadDoc, openDoc, deleteDoc, addAudit, deleteAudit };
})();

window.OshaCompliancePage = OshaCompliancePage;
