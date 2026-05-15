/**
 * fiveSCompliance.js — Standalone 5S Compliance page
 * Tabs: Compliance Items | Audit Management
 * Based on the 5S Lean methodology: Sort, Set in Order, Shine, Standardize, Sustain
 */
const FiveSCompliancePage = (() => {
  let _data = {};
  let _dirty = false;
  let _activeTab = 'items';
  let _selectedCat = null;

  const FIVES_CATEGORIES = [
    { id: '5s_sort', name: '1S — Sort (Seiri)', icon: '🔴', color: '#DC2626', items: [
      { name: 'Red Tag Program — identify unnecessary items in all work areas', required: true },
      { name: 'Red Tag Holding Area designated and maintained', required: true },
      { name: 'Criteria for keeping, discarding, or relocating items documented', required: true },
      { name: 'Inventory of essential tools, equipment, and materials per workstation', required: true },
      { name: 'Removal of broken, obsolete, or duplicate equipment', required: true },
      { name: 'Excess inventory identified and relocated to proper storage', required: true },
      { name: 'Personal items policy for work areas documented', required: false },
      { name: 'Sort audit conducted (quarterly minimum)', required: true },
      { name: 'Before/After photos documented for Sort activities', required: false },
    ]},
    { id: '5s_setinorder', name: '2S — Set in Order (Seiton)', icon: '🟠', color: '#EA580C', items: [
      { name: 'Designated location for every tool, material, and piece of equipment', required: true },
      { name: 'Shadow boards or foam inserts for tool organization', required: true },
      { name: 'Floor markings for walkways, equipment placement, and staging areas', required: true },
      { name: 'Label system for shelves, bins, cabinets, and storage locations', required: true },
      { name: 'Color-coded system for departments, zones, or material types', required: false },
      { name: 'First-In-First-Out (FIFO) system for inventory and materials', required: true },
      { name: 'Signage for safety equipment, exits, and emergency stations', required: true },
      { name: 'Workstation layout optimized for ergonomics and workflow', required: true },
      { name: 'Visual management boards (production status, KPIs, schedules)', required: false },
      { name: 'Dock door assignment and staging area markings', required: true },
    ]},
    { id: '5s_shine', name: '3S — Shine (Seiso)', icon: '🟡', color: '#D97706', items: [
      { name: 'Daily cleaning schedule for all work areas', required: true },
      { name: 'Weekly deep cleaning schedule and assignments', required: true },
      { name: 'Cleaning responsibility map (who cleans what area)', required: true },
      { name: 'Cleaning supplies inventory and storage locations defined', required: true },
      { name: 'Equipment cleaning and maintenance checklist (daily/weekly)', required: true },
      { name: 'Floor condition inspection and maintenance log', required: true },
      { name: 'Restroom and break room cleaning schedule', required: true },
      { name: 'Dock and loading area cleaning procedures', required: true },
      { name: 'Shine inspection checklist (supervisor sign-off)', required: true },
      { name: 'Root cause analysis for recurring cleanliness issues', required: false },
    ]},
    { id: '5s_standardize', name: '4S — Standardize (Seiketsu)', icon: '🟢', color: '#16A34A', items: [
      { name: 'Written 5S Standard Operating Procedures (SOPs)', required: true },
      { name: '5S checklists for each work area / department', required: true },
      { name: 'Visual workplace standards (photos of ideal state per area)', required: true },
      { name: '5S responsibility matrix (roles and accountability)', required: true },
      { name: '5S training program for new employees', required: true },
      { name: '5S refresher training schedule (annual minimum)', required: true },
      { name: 'Standard color-coding guide documented and posted', required: true },
      { name: 'Standard label formats and templates', required: true },
      { name: '5S communication board in each department', required: false },
      { name: 'Best practices documentation and sharing process', required: false },
    ]},
    { id: '5s_sustain', name: '5S — Sustain (Shitsuke)', icon: '🔵', color: '#2563EB', items: [
      { name: '5S audit schedule (monthly minimum per area)', required: true },
      { name: '5S audit scoring system and forms', required: true },
      { name: '5S audit results tracking and trend analysis', required: true },
      { name: '5S improvement action plan from audit findings', required: true },
      { name: '5S recognition and reward program', required: false },
      { name: 'Management walk-through schedule (Gemba walks)', required: true },
      { name: '5S metrics on department KPI boards', required: true },
      { name: '5S committee or champion designated per area', required: true },
      { name: 'Continuous improvement suggestions tracking (Kaizen)', required: false },
      { name: 'Annual 5S program review and goal setting', required: true },
    ]},
    { id: '5s_warehouse', name: 'Warehouse-Specific 5S', icon: '🏭', color: '#7C3AED', items: [
      { name: 'Pallet racking inspection and labeling', required: true },
      { name: 'Aisle width compliance and obstruction-free verification', required: true },
      { name: 'Receiving area organization and staging procedures', required: true },
      { name: 'Shipping area organization and staging procedures', required: true },
      { name: 'Forklift parking and charging station designated areas', required: true },
      { name: 'Trash and recycling station locations marked and maintained', required: true },
      { name: 'Damaged goods / returns area clearly designated', required: true },
      { name: 'PPE storage stations organized and stocked', required: true },
      { name: 'Hazardous material storage area compliant and labeled', required: false },
      { name: 'Cross-dock area markings and flow patterns', required: true },
    ]},
    { id: '5s_office', name: 'Office-Specific 5S', icon: '🏢', color: '#0891B2', items: [
      { name: 'Desk and workstation organization standards', required: true },
      { name: 'Filing system (physical and digital) organized and labeled', required: true },
      { name: 'Shared spaces (conference rooms, kitchen) cleaning schedule', required: true },
      { name: 'Supply room / closet organized with labeled inventory', required: true },
      { name: 'Cable management and IT equipment organization', required: false },
      { name: 'Print / copy area organized with supplies labeled', required: false },
      { name: 'Clean desk policy documented and enforced', required: false },
      { name: 'Digital file naming conventions and folder structure', required: true },
    ]},
    { id: '5s_fleet', name: 'Fleet & Vehicle 5S', icon: '🚛', color: '#1B3A5C', items: [
      { name: 'Vehicle cab cleanliness standards and inspection', required: true },
      { name: 'Trailer interior cleanliness inspection before/after loads', required: true },
      { name: 'Tool and equipment storage in vehicles organized', required: true },
      { name: 'Vehicle document organization (registration, insurance, permits)', required: true },
      { name: 'Fleet yard parking and staging area markings', required: true },
      { name: 'Vehicle wash schedule and records', required: false },
      { name: 'Pre-trip / post-trip inspection forms organized', required: true },
    ]},
    { id: '5s_safety', name: '5S + Safety Integration', icon: '⚠️', color: '#DB2777', items: [
      { name: 'Safety equipment locations marked and unobstructed', required: true },
      { name: 'Emergency exits clear and properly marked', required: true },
      { name: 'Spill kit locations marked and kits fully stocked', required: true },
      { name: 'Fire extinguisher access unobstructed (36" clearance)', required: true },
      { name: 'Electrical panel access unobstructed (36" clearance)', required: true },
      { name: 'Slip/trip/fall hazard identification and elimination', required: true },
      { name: 'Safety signage current, visible, and properly placed', required: true },
      { name: 'Near-miss reporting integrated with 5S observations', required: false },
    ]},
  ];

  async function load() {
    window.App.showSpinner();
    try {
      const saved = await API.getCompliance();
      _data = (saved && typeof saved === 'object') ? saved : {};
      _dirty = false;
      _render();
    } catch (e) { window.App.showError('Failed to load 5S data: ' + e.message); }
    finally { window.App.hideSpinner(); }
  }

  function switchTab(t) { _activeTab = t; _render(); }
  function selectCat(id) { _selectedCat = (_selectedCat === id) ? null : id; _render(); }

  function _render() {
    const container = document.getElementById('fiveSContent');
    if (!container) return;
    let html = _renderTabBar();
    if (_activeTab === 'items') html += _renderItems();
    else if (_activeTab === 'audits') html += _renderAudits();
    container.innerHTML = html;
  }

  function _renderTabBar() {
    const tabs = [
      { id: 'items', label: '5S Compliance Items', icon: '📋' },
      { id: 'audits', label: 'Audit Management', icon: '🔍' },
    ];
    let html = `<div style="display:flex;gap:4px;margin-bottom:20px;border-bottom:2px solid #E5E7EB;padding-bottom:0">`;
    tabs.forEach(t => {
      const a = _activeTab === t.id;
      html += `<button onclick="window.FiveSCompliancePage.switchTab('${t.id}')"
        style="display:flex;align-items:center;gap:6px;padding:10px 20px;border:none;border-bottom:3px solid ${a?'#16A34A':'transparent'};background:${a?'#F0FDF4':'transparent'};cursor:pointer;font-family:inherit;font-size:13px;font-weight:${a?'700':'500'};color:${a?'#16A34A':'#6B7280'};margin-bottom:-2px;border-radius:8px 8px 0 0;transition:all 0.15s">
        <span>${t.icon}</span> ${t.label}</button>`;
    });
    return html + `</div>`;
  }

  function _renderItems() {
    const fsData = _data.fiveS || {};
    let html = '';
    let totalItems = 0, completed = 0, inProgress = 0, notStarted = 0;
    FIVES_CATEGORIES.forEach(cat => cat.items.forEach((_, i) => {
      totalItems++;
      const s = (fsData[cat.id]||{})[i]?.status||'not_started';
      if (s==='compliant') completed++; else if (s==='in_progress') inProgress++; else notStarted++;
    }));
    html += `<div class="kpi-row">
      <div class="kpi-card green"><div class="kpi-label">Compliant</div><div class="kpi-value">${completed}/${totalItems}</div><div class="kpi-sub">${totalItems?Math.round(completed/totalItems*100):0}%</div></div>
      <div class="kpi-card yellow"><div class="kpi-label">In Progress</div><div class="kpi-value">${inProgress}</div></div>
      <div class="kpi-card red"><div class="kpi-label">Not Started</div><div class="kpi-value">${notStarted}</div></div>
      <div class="kpi-card blue"><div class="kpi-label">Categories</div><div class="kpi-value">${FIVES_CATEGORIES.length}</div></div>
    </div>`;
    html += `<div style="display:flex;justify-content:flex-end;margin-bottom:16px"><button onclick="window.FiveSCompliancePage.save()" style="padding:8px 20px;background:${_dirty?'#2563EB':'#9CA3AF'};color:#fff;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer" ${_dirty?'':'disabled'}>${_dirty?'Save Changes':'Saved'}</button></div>`;
    html += _renderByCategorySummary(fsData);
    if (_selectedCat) {
      const cat = FIVES_CATEGORIES.find(c => c.id === _selectedCat);
      if (cat) html += _renderCatSection(cat, fsData);
    } else {
      html += `<div style="text-align:center;padding:30px;color:#9CA3AF;font-size:13px">Select a category above to view its compliance items.</div>`;
    }
    return html;
  }

  function _renderByCategorySummary(fsData) {
    let html = '';
    html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:16px;margin-bottom:16px">
      <div style="font-size:12px;font-weight:700;color:#374151;margin-bottom:12px;text-transform:uppercase;letter-spacing:0.5px">5S Compliance by Category</div>`;
    FIVES_CATEGORIES.forEach(cat => {
      const cd = fsData[cat.id] || {};
      const total = cat.items.length;
      const comp = cat.items.filter((_, i) => (cd[i]?.status || '') === 'compliant').length;
      const prog = cat.items.filter((_, i) => (cd[i]?.status || '') === 'in_progress').length;
      const catPct = total ? Math.round(comp / total * 100) : 0;
      html += `<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">
        <span style="font-size:14px;width:20px;text-align:center">${cat.icon}</span>
        <span style="font-size:11px;font-weight:600;color:#1F2937;width:260px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${cat.name}</span>
        <div style="flex:1;background:#E5E7EB;border-radius:3px;height:8px;overflow:hidden"><div style="display:flex;height:100%"><div style="background:${cat.color};width:${total?comp/total*100:0}%"></div><div style="background:#F59E0B;width:${total?prog/total*100:0}%"></div></div></div>
        <span style="font-size:11px;font-weight:700;color:${catPct===100?'#16A34A':catPct>=50?'#D97706':'#DC2626'};width:40px;text-align:right">${catPct}%</span>
        <span style="font-size:10px;color:#9CA3AF;width:50px;text-align:right">${comp}/${total}</span>
      </div>`;
    });
    html += `</div>`;
    html += `<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px">`;
    FIVES_CATEGORIES.forEach(cat => {
      const cd = fsData[cat.id] || {};
      const comp = cat.items.filter((_, i) => (cd[i]?.status || '') === 'compliant').length;
      const total = cat.items.length;
      const isActive = _selectedCat === cat.id;
      html += `<button onclick="window.FiveSCompliancePage.selectCat('${cat.id}')"
        style="display:flex;align-items:center;gap:6px;padding:6px 12px;border-radius:8px;border:2px solid ${isActive?cat.color:'#E5E7EB'};background:${isActive?cat.color+'15':'#fff'};cursor:pointer;font-family:inherit;font-size:11px;font-weight:${isActive?'700':'500'};color:${isActive?cat.color:'#6B7280'}">
        <span>${cat.icon}</span><span>${cat.name.length>25?cat.name.substring(0,23)+'...':cat.name}</span>
        <span style="background:${comp===total?'#DCFCE7':'#FEE2E2'};color:${comp===total?'#166534':'#991B1B'};font-size:9px;padding:1px 5px;border-radius:8px;font-weight:700">${comp}/${total}</span>
      </button>`;
    });
    html += `</div>`;
    return html;
  }

  function _renderCatSection(cat, fsData) {
    const cd = fsData[cat.id]||{};
    const cc = cat.items.filter((_,i)=>(cd[i]?.status||'')==='compliant').length;
    const p = cat.items.length?Math.round(cc/cat.items.length*100):0;
    let h = `<div id="5s_${cat.id}" style="background:#fff;border-radius:10px;padding:18px 20px;box-shadow:var(--shadow);border:1px solid #E5E7EB;border-left:4px solid ${cat.color};margin-bottom:16px">`;
    h += `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><div style="display:flex;align-items:center;gap:8px"><span style="font-size:20px">${cat.icon}</span><span style="font-size:14px;font-weight:700;color:#1E293B">${cat.name}</span></div><div style="display:flex;align-items:center;gap:12px"><div style="width:120px;background:#F3F4F6;border-radius:6px;height:8px;overflow:hidden"><div style="width:${p}%;height:100%;background:${cat.color};border-radius:6px"></div></div><span style="font-size:12px;font-weight:700;color:${cat.color}">${p}%</span><span style="font-size:10px;color:#6B7280">${cc}/${cat.items.length}</span></div></div>`;
    h += `<table style="width:100%;border-collapse:collapse">`;
    cat.items.forEach((item,idx) => { h += _renderItem(cat.id, idx, item, cd[idx]||{}); });
    return h + `</table></div>`;
  }

  function _renderItem(catId, idx, item, itemData) {
    const status=itemData.status||'not_started', docs=itemData.documents||[], notes=itemData.notes||'';
    const sc={compliant:'#16A34A',in_progress:'#D97706',not_started:'#9CA3AF',non_compliant:'#DC2626',not_applicable:'#6B7280'};
    const sb={compliant:'#DCFCE7',in_progress:'#FEF3C7',not_started:'#F3F4F6',non_compliant:'#FEE2E2',not_applicable:'#F3F4F6'};
    let h=`<tr style="border-top:1px solid #F3F4F6"><td style="padding:10px 8px;width:40%"><div style="font-size:12px;font-weight:600;color:#1E293B">${item.name}</div>${item.required?'<span style="font-size:9px;color:#DC2626;font-weight:600;text-transform:uppercase">Required</span>':'<span style="font-size:9px;color:#6B7280">Recommended</span>'}</td>`;
    h+=`<td style="padding:10px 4px;width:150px"><select onchange="window.FiveSCompliancePage.updateItem('${catId}',${idx},'status',this.value)" style="padding:4px 8px;border:1px solid #E5E7EB;border-radius:6px;font-size:11px;font-weight:600;color:${sc[status]};background:${sb[status]};cursor:pointer"><option value="not_started" ${status==='not_started'?'selected':''}>Not Started</option><option value="in_progress" ${status==='in_progress'?'selected':''}>In Progress</option><option value="compliant" ${status==='compliant'?'selected':''}>Compliant</option><option value="non_compliant" ${status==='non_compliant'?'selected':''}>Non-Compliant</option><option value="not_applicable" ${status==='not_applicable'?'selected':''}>Not Applicable</option></select></td>`;
    h+=`<td style="padding:10px 4px;width:200px"><input type="text" value="${notes.replace(/"/g,'&quot;')}" placeholder="Notes..." onchange="window.FiveSCompliancePage.updateItem('${catId}',${idx},'notes',this.value)" style="width:100%;padding:4px 8px;border:1px solid #E5E7EB;border-radius:6px;font-size:11px"></td>`;
    h+=`<td style="padding:10px 4px;text-align:right"><div style="display:flex;align-items:center;gap:6px;justify-content:flex-end"><button onclick="window.FiveSCompliancePage.uploadDoc('${catId}',${idx})" style="padding:4px 10px;background:#2563EB;color:#fff;border:none;border-radius:4px;font-size:10px;font-weight:600;cursor:pointer">Upload</button><span style="font-size:10px;color:#6B7280">${docs.length} file${docs.length!==1?'s':''}</span></div>`;
    if(docs.length){h+=`<div style="margin-top:6px">`;docs.forEach((d,di)=>{h+=`<div style="display:flex;align-items:center;gap:4px;font-size:10px;padding:2px 0"><span style="color:#2563EB;cursor:pointer;text-decoration:underline;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" onclick="window.FiveSCompliancePage.openDoc('${catId}',${idx},${di})">${d.name}</span><button onclick="window.FiveSCompliancePage.deleteDoc('${catId}',${idx},${di})" style="background:none;border:none;color:#DC2626;cursor:pointer;font-size:10px;font-weight:700;padding:0 4px">✕</button></div>`;});h+=`</div>`;}
    return h+`</td></tr>`;
  }

  let _selectedAudit = null; // index of audit being viewed
  let _auditDetailTab = 'checklist'; // checklist | findings | summary

  function _renderAudits() {
    if (!_data.fiveS_audits) _data.fiveS_audits = [];
    if (_selectedAudit !== null && _data.fiveS_audits[_selectedAudit]) return _renderAuditDetail(_selectedAudit);
    return _renderAuditList();
  }

  function _renderAuditList() {
    const audits = _data.fiveS_audits;
    let html = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px"><div style="font-size:14px;font-weight:700;color:#1E293B">${audits.length} Audit${audits.length!==1?'s':''}</div><button onclick="window.FiveSCompliancePage.addAudit()" style="padding:8px 16px;background:#2563EB;color:#fff;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer">+ New Audit</button></div>`;
    if (!audits.length) return html + `<div style="text-align:center;padding:40px;color:#9CA3AF">No audits yet. Click "+ New Audit" to create one.</div>`;
    html += `<div class="table-card"><div class="table-wrap"><table><thead><tr><th>Date</th><th>Area / Zone</th><th>Auditor</th><th>Type</th><th>Status</th><th>Score</th><th style="text-align:right">Checklist</th><th style="text-align:right">Findings</th><th style="text-align:center">Actions</th></tr></thead><tbody>`;
    audits.forEach((a, i) => {
      const stMap = { scheduled:'#2563EB', in_progress:'#D97706', completed:'#16A34A', cancelled:'#6B7280' };
      const cl = (a.checklist||[]).length, fi = (a.findings||[]).length;
      html += `<tr style="cursor:pointer" onclick="window.FiveSCompliancePage.openAudit(${i})">
        <td style="font-weight:600">${a.date||'—'}</td>
        <td>${a.area||'—'}</td>
        <td>${a.auditor||'—'}</td>
        <td style="font-size:11px">${a.type||'5S Area Audit'}</td>
        <td><span style="padding:2px 8px;border-radius:10px;font-size:10px;font-weight:600;background:${stMap[a.status]||'#F3F4F6'}15;color:${stMap[a.status]||'#6B7280'};border:1px solid ${stMap[a.status]||'#E5E7EB'}30">${a.status||'scheduled'}</span></td>
        <td style="font-weight:600">${a.score||'—'}</td>
        <td style="text-align:right">${cl}</td>
        <td style="text-align:right">${fi}</td>
        <td style="text-align:center" onclick="event.stopPropagation()"><button onclick="window.FiveSCompliancePage.deleteAudit(${i})" style="background:none;border:none;color:#DC2626;cursor:pointer;font-size:12px">✕</button></td>
      </tr>`;
    });
    html += `</tbody></table></div></div>`;
    return html;
  }

  function _renderAuditDetail(idx) {
    const a = _data.fiveS_audits[idx];
    const esc = s => String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    let html = `<button onclick="window.FiveSCompliancePage.backToList()" style="padding:6px 14px;background:#F3F4F6;border:1px solid #E5E7EB;border-radius:6px;font-size:12px;cursor:pointer;margin-bottom:16px">← Back to Audit List</button>`;

    // Audit header fields
    html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:16px;margin-bottom:16px">
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:12px">
        <div><div style="font-size:10px;color:#6B7280;text-transform:uppercase;margin-bottom:4px">Date</div>
          <input type="date" value="${a.date||''}" onchange="window.FiveSCompliancePage.updateAudit(${idx},'date',this.value)" style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:6px;width:100%"></div>
        <div><div style="font-size:10px;color:#6B7280;text-transform:uppercase;margin-bottom:4px">Area / Zone</div>
          <input type="text" value="${esc(a.area)}" onchange="window.FiveSCompliancePage.updateAudit(${idx},'area',this.value)" style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:6px;width:100%"></div>
        <div><div style="font-size:10px;color:#6B7280;text-transform:uppercase;margin-bottom:4px">Auditor</div>
          <input type="text" value="${esc(a.auditor)}" onchange="window.FiveSCompliancePage.updateAudit(${idx},'auditor',this.value)" style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:6px;width:100%"></div>
        <div><div style="font-size:10px;color:#6B7280;text-transform:uppercase;margin-bottom:4px">Status</div>
          <select onchange="window.FiveSCompliancePage.updateAudit(${idx},'status',this.value)" style="padding:4px 8px;font-size:11px;border:1px solid #E5E7EB;border-radius:6px;width:100%">
            <option value="scheduled" ${a.status==='scheduled'?'selected':''}>Scheduled</option>
            <option value="in_progress" ${a.status==='in_progress'?'selected':''}>In Progress</option>
            <option value="completed" ${a.status==='completed'?'selected':''}>Completed</option>
            <option value="cancelled" ${a.status==='cancelled'?'selected':''}>Cancelled</option>
          </select></div>
      </div>
    </div>`;

    // Sub-tabs
    const dtabs = [
      { id:'checklist', label:'Audit Checklist', count:(a.checklist||[]).length },
      { id:'findings', label:'Findings & Actions', count:(a.findings||[]).length },
      { id:'summary', label:'Summary & Score' },
    ];
    html += `<div style="display:flex;gap:4px;margin-bottom:16px">`;
    dtabs.forEach(t => {
      const act = _auditDetailTab === t.id;
      html += `<button onclick="window.FiveSCompliancePage.setAuditTab('${t.id}')" style="padding:8px 16px;border:1px solid ${act?'#16A34A':'#D1D5DB'};border-radius:8px;background:${act?'#F0FDF4':'#fff'};font-size:12px;font-weight:${act?'700':'500'};color:${act?'#16A34A':'#6B7280'};cursor:pointer;font-family:inherit">${t.label}${t.count!=null?' ('+t.count+')':''}</button>`;
    });
    html += `</div>`;

    if (_auditDetailTab === 'checklist') html += _renderChecklist(idx);
    else if (_auditDetailTab === 'findings') html += _renderFindings(idx);
    else html += _renderSummary(idx);
    return html;
  }

  // ─── Checklist ──────────────────────────────────────────────────────
  function _renderChecklist(idx) {
    const a = _data.fiveS_audits[idx];
    if (!a.checklist) a.checklist = [];
    const cl = a.checklist;
    const pass=cl.filter(c=>c.result==='pass').length, fail=cl.filter(c=>c.result==='fail').length, obs=cl.filter(c=>c.result==='observation').length;
    const tested=cl.filter(c=>c.result&&c.result!=='na'&&c.result!=='not_tested').length;
    const score=tested?Math.round(pass/tested*100):0;

    let html = `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:20px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <div style="font-size:13px;font-weight:700">5S Audit Checklist</div>
        <div style="display:flex;gap:8px">
          <button onclick="window.FiveSCompliancePage.populateChecklist(${idx})" style="padding:4px 10px;background:#16A34A;color:#fff;border:none;border-radius:4px;font-size:10px;font-weight:600;cursor:pointer">Populate from 5S Criteria</button>
          <button onclick="window.FiveSCompliancePage.addChecklistItem(${idx})" style="padding:4px 10px;background:#2563EB;color:#fff;border:none;border-radius:4px;font-size:10px;font-weight:600;cursor:pointer">+ Add Item</button>
        </div>
      </div>`;
    if (cl.length) {
      html += `<div style="display:flex;gap:12px;margin-bottom:12px;padding:8px;background:#F9FAFB;border-radius:8px;font-size:11px">
        <span><span style="color:#166534;font-weight:700">${pass}</span> Pass</span>
        <span><span style="color:#991B1B;font-weight:700">${fail}</span> Fail</span>
        <span><span style="color:#854D0E;font-weight:700">${obs}</span> Obs</span>
        <span style="flex:1"></span>
        <span style="font-weight:700;color:${score>=80?'#16A34A':score>=60?'#D97706':'#DC2626'}">Score: ${score}%</span>
      </div>`;
      html += `<table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr style="border-bottom:2px solid #E5E7EB"><th style="text-align:left;padding:6px">Item</th><th style="width:110px;text-align:center;padding:6px">Result</th><th style="text-align:left;padding:6px">Notes</th><th style="width:30px"></th></tr></thead><tbody>`;
      cl.forEach((c,ci) => {
        const rc={pass:'#DCFCE7',fail:'#FEE2E2',observation:'#FEF3C7',na:'#F3F4F6',not_tested:'#F9FAFB'};
        const rt={pass:'#166534',fail:'#991B1B',observation:'#854D0E',na:'#6B7280',not_tested:'#9CA3AF'};
        html += `<tr style="border-bottom:1px solid #F3F4F6">
          <td style="padding:6px;font-weight:500">${c.item||''}</td>
          <td style="padding:6px;text-align:center"><select onchange="window.FiveSCompliancePage.updateChecklistItem(${idx},${ci},'result',this.value)" style="padding:2px 6px;font-size:10px;border:1px solid #E5E7EB;border-radius:4px;font-weight:600;background:${rc[c.result]||'#F9FAFB'};color:${rt[c.result]||'#9CA3AF'}">
            <option value="not_tested" ${(c.result||'')==='not_tested'||!c.result?'selected':''}>Not Tested</option>
            <option value="pass" ${c.result==='pass'?'selected':''}>Pass</option>
            <option value="fail" ${c.result==='fail'?'selected':''}>Fail</option>
            <option value="observation" ${c.result==='observation'?'selected':''}>Observation</option>
            <option value="na" ${c.result==='na'?'selected':''}>N/A</option>
          </select></td>
          <td style="padding:6px"><input type="text" value="${(c.notes||'').replace(/"/g,'&quot;')}" placeholder="Notes..." onchange="window.FiveSCompliancePage.updateChecklistItem(${idx},${ci},'notes',this.value)" style="width:100%;padding:2px 6px;border:1px solid #E5E7EB;border-radius:4px;font-size:11px"></td>
          <td><button onclick="window.FiveSCompliancePage.removeChecklistItem(${idx},${ci})" style="background:none;border:none;color:#DC2626;cursor:pointer;font-size:10px">✕</button></td>
        </tr>`;
      });
      html += `</tbody></table>`;
    } else {
      html += `<div style="text-align:center;padding:24px;color:#9CA3AF;font-size:12px">No checklist items. Click "Populate from 5S Criteria" to generate.</div>`;
    }
    return html + `</div>`;
  }

  // ─── Findings ───────────────────────────────────────────────────────
  function _renderFindings(idx) {
    const a = _data.fiveS_audits[idx];
    if (!a.findings) a.findings = [];
    const fi = a.findings;
    const sevColors = { critical:'#7F1D1D', major:'#991B1B', minor:'#854D0E', info:'#1E40AF' };
    const sevBgs = { critical:'#FCA5A5', major:'#FEE2E2', minor:'#FEF3C7', info:'#DBEAFE' };
    const stColors = { open:'#991B1B', in_progress:'#854D0E', closed:'#166534', verified:'#1E40AF' };

    let html = `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:20px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <div style="font-size:13px;font-weight:700">Findings & Corrective Actions</div>
        <button onclick="window.FiveSCompliancePage.addFinding(${idx})" style="padding:4px 10px;background:#2563EB;color:#fff;border:none;border-radius:4px;font-size:10px;font-weight:600;cursor:pointer">+ Add Finding</button>
      </div>`;
    if (!fi.length) { return html + `<div style="text-align:center;padding:24px;color:#9CA3AF;font-size:12px">No findings recorded.</div></div>`; }
    fi.forEach((f,fi_idx) => {
      html += `<div style="border:1px solid #E5E7EB;border-radius:8px;padding:12px;margin-bottom:10px;border-left:4px solid ${sevColors[f.severity]||'#6B7280'}">
        <div style="display:flex;gap:8px;margin-bottom:8px;align-items:center">
          <span style="padding:2px 8px;border-radius:6px;font-size:9px;font-weight:700;background:${sevBgs[f.severity]||'#F3F4F6'};color:${sevColors[f.severity]||'#6B7280'}">${(f.severity||'minor').toUpperCase()}</span>
          <select onchange="window.FiveSCompliancePage.updateFinding(${idx},${fi_idx},'severity',this.value)" style="padding:2px 6px;font-size:10px;border:1px solid #E5E7EB;border-radius:4px">
            <option value="critical" ${f.severity==='critical'?'selected':''}>Critical</option>
            <option value="major" ${f.severity==='major'?'selected':''}>Major</option>
            <option value="minor" ${f.severity==='minor'||!f.severity?'selected':''}>Minor</option>
            <option value="info" ${f.severity==='info'?'selected':''}>Info</option>
          </select>
          <select onchange="window.FiveSCompliancePage.updateFinding(${idx},${fi_idx},'status',this.value)" style="padding:2px 6px;font-size:10px;border:1px solid #E5E7EB;border-radius:4px;color:${stColors[f.status]||'#991B1B'}">
            <option value="open" ${f.status==='open'||!f.status?'selected':''}>Open</option>
            <option value="in_progress" ${f.status==='in_progress'?'selected':''}>In Progress</option>
            <option value="closed" ${f.status==='closed'?'selected':''}>Closed</option>
            <option value="verified" ${f.status==='verified'?'selected':''}>Verified</option>
          </select>
          <span style="flex:1"></span>
          <button onclick="window.FiveSCompliancePage.removeFinding(${idx},${fi_idx})" style="background:none;border:none;color:#DC2626;cursor:pointer;font-size:10px">✕ Remove</button>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
          <div><div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Finding Description</div>
            <input type="text" value="${(f.description||'').replace(/"/g,'&quot;')}" placeholder="Describe the finding..." onchange="window.FiveSCompliancePage.updateFinding(${idx},${fi_idx},'description',this.value)" style="width:100%;padding:4px 8px;border:1px solid #E5E7EB;border-radius:4px;font-size:11px"></div>
          <div><div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Corrective Action</div>
            <input type="text" value="${(f.corrective_action||'').replace(/"/g,'&quot;')}" placeholder="Action to correct..." onchange="window.FiveSCompliancePage.updateFinding(${idx},${fi_idx},'corrective_action',this.value)" style="width:100%;padding:4px 8px;border:1px solid #E5E7EB;border-radius:4px;font-size:11px"></div>
          <div><div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Responsible</div>
            <input type="text" value="${(f.responsible||'').replace(/"/g,'&quot;')}" placeholder="Name..." onchange="window.FiveSCompliancePage.updateFinding(${idx},${fi_idx},'responsible',this.value)" style="width:100%;padding:4px 8px;border:1px solid #E5E7EB;border-radius:4px;font-size:11px"></div>
          <div><div style="font-size:9px;color:#6B7280;text-transform:uppercase;margin-bottom:2px">Target Date</div>
            <input type="date" value="${f.target_date||''}" onchange="window.FiveSCompliancePage.updateFinding(${idx},${fi_idx},'target_date',this.value)" style="width:100%;padding:4px 8px;border:1px solid #E5E7EB;border-radius:4px;font-size:11px"></div>
        </div>
      </div>`;
    });
    return html + `</div>`;
  }

  // ─── Summary ────────────────────────────────────────────────────────
  function _renderSummary(idx) {
    const a = _data.fiveS_audits[idx];
    const cl = a.checklist || [];
    const fi = a.findings || [];
    const pass=cl.filter(c=>c.result==='pass').length, fail=cl.filter(c=>c.result==='fail').length;
    const tested=cl.filter(c=>c.result&&c.result!=='na'&&c.result!=='not_tested').length;
    const score=tested?Math.round(pass/tested*100):0;
    const open=fi.filter(f=>f.status==='open').length, prog=fi.filter(f=>f.status==='in_progress').length;
    const crit=fi.filter(f=>f.severity==='critical').length, major=fi.filter(f=>f.severity==='major').length;
    const esc = s => String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

    let html = `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:20px">
      <div style="font-size:13px;font-weight:700;margin-bottom:12px">Audit Summary & Score</div>
      <div class="kpi-row" style="margin-bottom:16px">
        <div class="kpi-card" style="border-top:3px solid ${score>=80?'#16A34A':score>=60?'#D97706':'#DC2626'}"><div class="kpi-label">Audit Score</div><div class="kpi-value">${score}%</div><div class="kpi-sub">${pass} pass / ${tested} tested</div></div>
        <div class="kpi-card" style="border-top:3px solid #DC2626"><div class="kpi-label">Failures</div><div class="kpi-value">${fail}</div></div>
        <div class="kpi-card" style="border-top:3px solid #D97706"><div class="kpi-label">Open Findings</div><div class="kpi-value">${open + prog}</div><div class="kpi-sub">${crit} critical · ${major} major</div></div>
        <div class="kpi-card blue"><div class="kpi-label">Checklist Items</div><div class="kpi-value">${cl.length}</div></div>
      </div>
      <div><div style="font-size:10px;color:#6B7280;text-transform:uppercase;margin-bottom:4px">Overall Score / Rating</div>
        <input type="text" value="${esc(a.score)}" placeholder="e.g. 85/100 or Grade A" onchange="window.FiveSCompliancePage.updateAudit(${idx},'score',this.value)" style="width:300px;padding:6px 10px;border:1px solid #E5E7EB;border-radius:6px;font-size:13px;font-weight:700"></div>
      <div style="margin-top:12px"><div style="font-size:10px;color:#6B7280;text-transform:uppercase;margin-bottom:4px">Audit Notes / Conclusion</div>
        <textarea rows="3" onchange="window.FiveSCompliancePage.updateAudit(${idx},'notes',this.value)" style="width:100%;padding:6px 10px;border:1px solid #E5E7EB;border-radius:6px;font-size:12px;font-family:inherit;resize:vertical" placeholder="Overall audit conclusion, recommendations...">${esc(a.notes)}</textarea></div>
    </div>`;
    return html;
  }

  function openAudit(idx) { _selectedAudit = idx; _auditDetailTab = 'checklist'; _render(); }
  function backToList() { _selectedAudit = null; _render(); }
  function setAuditTab(t) { _auditDetailTab = t; _render(); }

  function addAudit() {
    if (!_data.fiveS_audits) _data.fiveS_audits = [];
    _data.fiveS_audits.push({ date: new Date().toISOString().slice(0,10), area: '', auditor: '', type: '5S Area Audit', score: '', status: 'scheduled', notes: '', checklist: [], findings: [] });
    _dirty = true; _selectedAudit = _data.fiveS_audits.length - 1; _auditDetailTab = 'checklist'; _render();
  }
  function updateAudit(idx, field, value) {
    if (_data.fiveS_audits && _data.fiveS_audits[idx]) { _data.fiveS_audits[idx][field] = value; _dirty = true; _render(); }
  }
  function deleteAudit(idx) {
    if (!confirm('Delete this audit?')) return;
    _data.fiveS_audits.splice(idx, 1);
    if (_selectedAudit === idx) _selectedAudit = null;
    _dirty = true; _render();
  }

  function populateChecklist(idx) {
    const a = _data.fiveS_audits[idx];
    if (!a.checklist) a.checklist = [];
    if (a.checklist.length && !confirm('This will add 5S criteria items to existing checklist. Continue?')) return;
    FIVES_CATEGORIES.forEach(cat => {
      cat.items.forEach(item => {
        a.checklist.push({ item: `[${cat.name}] ${item.name}`, result: 'not_tested', notes: '', category_id: cat.id });
      });
    });
    _dirty = true; _render();
  }
  function addChecklistItem(idx) {
    const a = _data.fiveS_audits[idx];
    if (!a.checklist) a.checklist = [];
    a.checklist.push({ item: '', result: 'not_tested', notes: '' });
    _dirty = true; _render();
  }
  function updateChecklistItem(aidx, cidx, field, value) {
    _data.fiveS_audits[aidx].checklist[cidx][field] = value; _dirty = true;
  }
  function removeChecklistItem(aidx, cidx) {
    _data.fiveS_audits[aidx].checklist.splice(cidx, 1); _dirty = true; _render();
  }

  function addFinding(idx) {
    const a = _data.fiveS_audits[idx];
    if (!a.findings) a.findings = [];
    a.findings.push({ description: '', severity: 'minor', status: 'open', corrective_action: '', responsible: '', target_date: '' });
    _dirty = true; _render();
  }
  function updateFinding(aidx, fidx, field, value) {
    _data.fiveS_audits[aidx].findings[fidx][field] = value; _dirty = true;
  }
  function removeFinding(aidx, fidx) {
    if (!confirm('Remove this finding?')) return;
    _data.fiveS_audits[aidx].findings.splice(fidx, 1); _dirty = true; _render();
  }

  function updateItem(catId, idx, field, value) {
    if (!_data.fiveS) _data.fiveS = {};
    if (!_data.fiveS[catId]) _data.fiveS[catId] = {};
    if (!_data.fiveS[catId][idx]) _data.fiveS[catId][idx] = {};
    _data.fiveS[catId][idx][field] = value;
    _dirty = true; _render();
  }

  async function save() {
    window.App.showSpinner();
    try { await API.saveCompliance(_data); _dirty = false; window.App.showToast('5S compliance saved'); _render(); }
    catch (e) { window.App.showError('Save failed: ' + e.message); }
    finally { window.App.hideSpinner(); }
  }

  async function uploadDoc(catId, idx) {
    try {
      const r = await API.uploadComplianceDoc(catId, idx, '5s');
      if (!r.success) { if (r.error!=='No file selected') window.App.showError(r.error); return; }
      if (!_data.fiveS) _data.fiveS={}; if (!_data.fiveS[catId]) _data.fiveS[catId]={}; if (!_data.fiveS[catId][idx]) _data.fiveS[catId][idx]={};
      if (!_data.fiveS[catId][idx].documents) _data.fiveS[catId][idx].documents=[];
      _data.fiveS[catId][idx].documents.push({name:r.original_name,path:r.path});
      _dirty=true; window.App.showToast('Document uploaded'); _render();
    } catch(e){window.App.showError('Upload failed: '+e.message);}
  }

  function openDoc(catId,idx,docIdx){const d=((_data.fiveS||{})[catId]||{})[idx]?.documents?.[docIdx];if(d&&d.path)API.openComplianceDoc(d.path);}

  async function deleteDoc(catId,idx,docIdx){
    const d=((_data.fiveS||{})[catId]||{})[idx]?.documents?.[docIdx];
    if(!d||!confirm(`Delete "${d.name}"?`))return;
    try{if(d.path)await API.deleteComplianceDoc(d.path);_data.fiveS[catId][idx].documents.splice(docIdx,1);_dirty=true;window.App.showToast('Document deleted');_render();}
    catch(e){window.App.showError('Delete failed: '+e.message);}
  }

  return {
    load, save, switchTab, selectCat, updateItem, uploadDoc, openDoc, deleteDoc,
    addAudit, updateAudit, deleteAudit, openAudit, backToList, setAuditTab,
    populateChecklist, addChecklistItem, updateChecklistItem, removeChecklistItem,
    addFinding, updateFinding, removeFinding,
  };
})();

window.FiveSCompliancePage = FiveSCompliancePage;
