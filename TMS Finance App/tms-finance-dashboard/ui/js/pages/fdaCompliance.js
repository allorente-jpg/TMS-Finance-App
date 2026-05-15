/**
 * fdaCompliance.js — Standalone FDA Compliance page
 * Tabs: Compliance Items | Compliance by Category | Audit Management
 */
const FdaCompliancePage = (() => {
  let _data = {};
  let _dirty = false;
  let _activeTab = 'items'; // items | audits
  let _selectedCat = null;  // selected category id for detail view

  const FDA_CATEGORIES = [
    { id: 'fda_facility', name: 'Facility Registration & Renewal', icon: '🏭', color: '#2E75B6', items: [
      { name: 'FDA Facility Registration (Form FDA 2541)', required: true },
      { name: 'Biennial Registration Renewal (Oct 1 – Dec 31, even years)', required: true },
      { name: 'Unique Facility Identifier (UFI) / DUNS Number', required: true },
      { name: 'Registration Confirmation Receipt', required: true },
      { name: 'Registered Agent Designation (for foreign facilities)', required: false },
      { name: 'U.S. Agent Agreement Letter (if applicable)', required: false },
    ]},
    { id: 'fda_prior_notice', name: 'Prior Notice of Imported Food', icon: '📋', color: '#DC2626', items: [
      { name: 'Prior Notice Filing Procedures (FDA PNSI)', required: true },
      { name: 'Prior Notice Confirmation Records', required: true },
      { name: 'Automated Broker Interface (ABI) Filing Records', required: true },
      { name: 'FDA Prior Notice System Interface (PNSI) Access', required: true },
      { name: 'Prior Notice Timing Compliance (mode-specific deadlines)', required: true },
      { name: 'Refusal/Hold/Detention Records & Responses', required: true },
      { name: 'Article Description Accuracy Verification', required: true },
    ]},
    { id: 'fda_fsvp', name: 'Foreign Supplier Verification Program (FSVP)', icon: '🌐', color: '#059669', items: [
      { name: 'Written FSVP Plan for Each Imported Food', required: true },
      { name: 'Hazard Analysis per Food/Supplier', required: true },
      { name: 'Supplier Evaluation Records', required: true },
      { name: 'Supplier Verification Activity Records', required: true },
      { name: 'Corrective Action Records (non-compliant suppliers)', required: true },
      { name: 'Qualified Individual Designation', required: true },
      { name: 'FSVP Importer Identification at Entry', required: true },
      { name: 'Annual Supplier Re-evaluation Records', required: true },
    ]},
    { id: 'fda_fsma', name: 'FSMA Preventive Controls', icon: '🛡️', color: '#7C3AED', items: [
      { name: 'Written Food Safety Plan', required: true },
      { name: 'Hazard Analysis (biological, chemical, physical)', required: true },
      { name: 'Preventive Controls Documentation', required: true },
      { name: 'Monitoring Procedures & Records', required: true },
      { name: 'Corrective Actions & Corrections Records', required: true },
      { name: 'Verification Activities Records', required: true },
      { name: 'Recall Plan', required: true },
      { name: 'Supply-Chain Program (if applicable)', required: false },
      { name: 'Preventive Controls Qualified Individual (PCQI) Certificate', required: true },
      { name: 'Food Safety Plan Reanalysis Records (every 3 years)', required: true },
    ]},
    { id: 'fda_sanitary_transport', name: 'Sanitary Transportation (FSMA 204)', icon: '🚛', color: '#D97706', items: [
      { name: 'Written Sanitary Transportation Procedures', required: true },
      { name: 'Vehicle & Equipment Cleanliness Inspection Records', required: true },
      { name: 'Temperature Control During Transport Records', required: true },
      { name: 'Bulk Vehicle Previous Cargo Documentation', required: true },
      { name: 'Shipper/Carrier/Receiver Responsibility Agreements', required: true },
      { name: 'Employee Training Records (sanitary transport)', required: true },
      { name: 'Cross-Contamination Prevention Procedures', required: true },
      { name: 'Corrective Action Records (transport violations)', required: true },
    ]},
    { id: 'fda_traceability', name: 'Food Traceability (FSMA Rule 204)', icon: '🔍', color: '#0891B2', items: [
      { name: 'Traceability Plan (for foods on FDA Food Traceability List)', required: true },
      { name: 'Key Data Elements (KDEs) at Critical Tracking Events (CTEs)', required: true },
      { name: 'Traceability Lot Code Assignment Records', required: true },
      { name: 'Receiving Records (lot codes, source, date)', required: true },
      { name: 'Shipping Records (lot codes, destination, date)', required: true },
      { name: 'Transformation Records (if applicable)', required: false },
      { name: 'Electronic Sortable Spreadsheet Capability', required: true },
      { name: 'Records Retention (minimum 2 years)', required: true },
    ]},
    { id: 'fda_labeling', name: 'Labeling & Packaging Compliance', icon: '🏷️', color: '#EA580C', items: [
      { name: 'Nutrition Facts Panel Compliance (21 CFR 101)', required: true },
      { name: 'Ingredient List Compliance', required: true },
      { name: 'Allergen Labeling (FALCPA / FASTER Act)', required: true },
      { name: 'Country of Origin Labeling', required: true },
      { name: 'Net Weight / Quantity Statement', required: true },
      { name: 'Manufacturer/Distributor Name & Address', required: true },
      { name: 'Dietary Supplement Labeling (if applicable)', required: false },
      { name: 'Label Review & Approval Records', required: true },
      { name: 'Foreign Language Labeling Requirements (if bilingual)', required: false },
    ]},
    { id: 'fda_import_export', name: 'Import/Export & Customs', icon: '🚢', color: '#4F46E5', items: [
      { name: 'FDA Import Alert Monitoring', required: true },
      { name: 'Detention Without Physical Examination (DWPE) Response Plan', required: true },
      { name: 'Import Refusal Records & Corrective Actions', required: true },
      { name: 'Entry Bond Documentation', required: true },
      { name: 'Customs Broker Authorization Records', required: true },
      { name: 'FDA Voluntary Qualified Importer Program (VQIP) Status', required: false },
      { name: 'Third-Party Audit Certification (for VQIP)', required: false },
      { name: 'Country-Specific Import Requirements Tracking', required: true },
    ]},
    { id: 'fda_recalls', name: 'Recall & Market Withdrawal', icon: '⚠️', color: '#DC2626', items: [
      { name: 'Written Recall Plan & Procedures', required: true },
      { name: 'Recall Team Designation & Contact List', required: true },
      { name: 'Mock Recall Exercise Records (annual)', required: true },
      { name: 'Distribution Records for Traceability', required: true },
      { name: 'FDA Reportable Food Registry (RFR) Procedures', required: true },
      { name: 'Consumer Complaint Handling Procedures', required: true },
      { name: 'Recall Effectiveness Check Records', required: false },
      { name: 'Post-Recall Corrective Action Records', required: true },
    ]},
    { id: 'fda_cgmp', name: 'Current Good Manufacturing Practice (cGMP)', icon: '🔬', color: '#16A34A', items: [
      { name: 'Personnel Hygiene Program (21 CFR 110)', required: true },
      { name: 'Employee Health & Illness Reporting Policy', required: true },
      { name: 'Pest Control Program & Records', required: true },
      { name: 'Sanitation Standard Operating Procedures (SSOPs)', required: true },
      { name: 'Equipment Maintenance & Calibration Records', required: true },
      { name: 'Water Quality Testing Records', required: true },
      { name: 'Allergen Control Program', required: true },
      { name: 'Chemical Control Program (cleaning agents, lubricants)', required: true },
      { name: 'Warehouse Temperature & Humidity Monitoring Records', required: true },
      { name: 'Glass & Brittle Plastic Control Policy', required: false },
    ]},
    { id: 'fda_training', name: 'Training & Qualified Individuals', icon: '🎓', color: '#DB2777', items: [
      { name: 'PCQI (Preventive Controls Qualified Individual) Certificate', required: true },
      { name: 'FSVP Qualified Individual Training Records', required: true },
      { name: 'Food Defense Qualified Individual Designation', required: true },
      { name: 'Employee Food Safety Training Records', required: true },
      { name: 'GMP / Hygiene Training Records', required: true },
      { name: 'Allergen Awareness Training Records', required: true },
      { name: 'HACCP Training Records (if applicable)', required: false },
      { name: 'Training Effectiveness Assessment Records', required: false },
    ]},
    { id: 'fda_food_defense', name: 'Intentional Adulteration / Food Defense', icon: '🔒', color: '#1B3A5C', items: [
      { name: 'Written Food Defense Plan (IA Rule)', required: true },
      { name: 'Vulnerability Assessment', required: true },
      { name: 'Mitigation Strategies for Actionable Process Steps', required: true },
      { name: 'Monitoring Procedures for Mitigation Strategies', required: true },
      { name: 'Corrective Action Procedures', required: true },
      { name: 'Verification Activities Records', required: true },
      { name: 'Food Defense Plan Reanalysis (every 3 years)', required: true },
      { name: 'Food Defense Qualified Individual Designation', required: true },
    ]},
  ];

  async function load() {
    window.App.showSpinner();
    try {
      const saved = await API.getCompliance();
      _data = (saved && typeof saved === 'object') ? saved : {};
      _dirty = false;
      _render();
    } catch (e) { window.App.showError('Failed to load FDA data: ' + e.message); }
    finally { window.App.hideSpinner(); }
  }

  function switchTab(t) { _activeTab = t; _render(); }
  function selectCat(id) { _selectedCat = (_selectedCat === id) ? null : id; _render(); }

  function _render() {
    const container = document.getElementById('fdaContent');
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
      html += `<button onclick="window.FdaCompliancePage.switchTab('${t.id}')"
        style="display:flex;align-items:center;gap:6px;padding:10px 20px;border:none;border-bottom:3px solid ${a?'#4F46E5':'transparent'};background:${a?'#EEF2FF':'transparent'};cursor:pointer;font-family:inherit;font-size:13px;font-weight:${a?'700':'500'};color:${a?'#D97706':'#6B7280'};margin-bottom:-2px;border-radius:8px 8px 0 0;transition:all 0.15s">
        <span>${t.icon}</span> ${t.label}</button>`;
    });
    return html + `</div>`;
  }

  // ─── Items Tab ──────────────────────────────────────────────────────────
  function _renderItems() {
    const fdaData = _data.fda || {};
    let html = '';
    let totalItems = 0, completed = 0, inProgress = 0, notStarted = 0;
    FDA_CATEGORIES.forEach(cat => cat.items.forEach((_, i) => {
      totalItems++;
      const s = (fdaData[cat.id]||{})[i]?.status||'not_started';
      if (s==='compliant') completed++; else if (s==='in_progress') inProgress++; else notStarted++;
    }));
    html += `<div class="kpi-row">
      <div class="kpi-card green"><div class="kpi-label">Compliant</div><div class="kpi-value">${completed}/${totalItems}</div><div class="kpi-sub">${totalItems?Math.round(completed/totalItems*100):0}%</div></div>
      <div class="kpi-card yellow"><div class="kpi-label">In Progress</div><div class="kpi-value">${inProgress}</div></div>
      <div class="kpi-card red"><div class="kpi-label">Not Started</div><div class="kpi-value">${notStarted}</div></div>
      <div class="kpi-card blue"><div class="kpi-label">Categories</div><div class="kpi-value">${FDA_CATEGORIES.length}</div></div>
    </div>`;
    html += `<div style="display:flex;justify-content:flex-end;margin-bottom:16px"><button onclick="window.FdaCompliancePage.save()" style="padding:8px 20px;background:${_dirty?'#2563EB':'#9CA3AF'};color:#fff;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer" ${_dirty?'':'disabled'}>${_dirty?'Save Changes':'Saved'}</button></div>`;
    // Compliance by Category summary + nav
    html += _renderByCategorySummary(fdaData);
    // Only show selected category detail
    if (_selectedCat) {
      const cat = FDA_CATEGORIES.find(c => c.id === _selectedCat);
      if (cat) html += _renderCatSection(cat, fdaData);
    } else {
      html += `<div style="text-align:center;padding:30px;color:#9CA3AF;font-size:13px">Select a category above to view its compliance items.</div>`;
    }
    return html;
  }

  function _renderCatSection(cat, fdaData) {
    const cd = fdaData[cat.id]||{};
    const cc = cat.items.filter((_,i)=>(cd[i]?.status||'')==='compliant').length;
    const p = cat.items.length?Math.round(cc/cat.items.length*100):0;
    let h = `<div id="fda_${cat.id}" style="background:#fff;border-radius:10px;padding:18px 20px;box-shadow:var(--shadow);border:1px solid #E5E7EB;border-left:4px solid ${cat.color};margin-bottom:16px">`;
    h += `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><div style="display:flex;align-items:center;gap:8px"><span style="font-size:20px">${cat.icon}</span><span style="font-size:14px;font-weight:700;color:#1E293B">${cat.name}</span></div><div style="display:flex;align-items:center;gap:12px"><div style="width:120px;background:#F3F4F6;border-radius:6px;height:8px;overflow:hidden"><div style="width:${p}%;height:100%;background:${cat.color};border-radius:6px"></div></div><span style="font-size:12px;font-weight:700;color:${cat.color}">${p}%</span><span style="font-size:10px;color:#6B7280">${cc}/${cat.items.length}</span></div></div>`;
    h += `<table style="width:100%;border-collapse:collapse">`;
    cat.items.forEach((item,idx) => { h += _renderItem('fda', cat.id, idx, item, cd[idx]||{}); });
    return h + `</table></div>`;
  }

  function _renderItem(ns, catId, idx, item, itemData) {
    const status=itemData.status||'not_started', docs=itemData.documents||[], notes=itemData.notes||'';
    const sc={compliant:'#16A34A',in_progress:'#D97706',not_started:'#9CA3AF',non_compliant:'#DC2626',not_applicable:'#6B7280'};
    const sb={compliant:'#DCFCE7',in_progress:'#FEF3C7',not_started:'#F3F4F6',non_compliant:'#FEE2E2',not_applicable:'#F3F4F6'};
    let h=`<tr style="border-top:1px solid #F3F4F6"><td style="padding:10px 8px;width:40%"><div style="font-size:12px;font-weight:600;color:#1E293B">${item.name}</div>${item.required?'<span style="font-size:9px;color:#DC2626;font-weight:600;text-transform:uppercase">Required</span>':'<span style="font-size:9px;color:#6B7280">Recommended</span>'}</td>`;
    h+=`<td style="padding:10px 4px;width:150px"><select onchange="window.FdaCompliancePage.updateItem('${catId}',${idx},'status',this.value)" style="padding:4px 8px;border:1px solid #E5E7EB;border-radius:6px;font-size:11px;font-weight:600;color:${sc[status]};background:${sb[status]};cursor:pointer"><option value="not_started" ${status==='not_started'?'selected':''}>Not Started</option><option value="in_progress" ${status==='in_progress'?'selected':''}>In Progress</option><option value="compliant" ${status==='compliant'?'selected':''}>Compliant</option><option value="non_compliant" ${status==='non_compliant'?'selected':''}>Non-Compliant</option><option value="not_applicable" ${status==='not_applicable'?'selected':''}>Not Applicable</option></select></td>`;
    h+=`<td style="padding:10px 4px;width:200px"><input type="text" value="${notes.replace(/"/g,'&quot;')}" placeholder="Notes..." onchange="window.FdaCompliancePage.updateItem('${catId}',${idx},'notes',this.value)" style="width:100%;padding:4px 8px;border:1px solid #E5E7EB;border-radius:6px;font-size:11px"></td>`;
    h+=`<td style="padding:10px 4px;text-align:right"><div style="display:flex;align-items:center;gap:6px;justify-content:flex-end"><button onclick="window.FdaCompliancePage.uploadDoc('${catId}',${idx})" style="padding:4px 10px;background:#2563EB;color:#fff;border:none;border-radius:4px;font-size:10px;font-weight:600;cursor:pointer">Upload</button><span style="font-size:10px;color:#6B7280">${docs.length} file${docs.length!==1?'s':''}</span></div>`;
    if(docs.length){h+=`<div style="margin-top:6px">`;docs.forEach((d,di)=>{h+=`<div style="display:flex;align-items:center;gap:4px;font-size:10px;padding:2px 0"><span style="color:#2563EB;cursor:pointer;text-decoration:underline;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" onclick="window.FdaCompliancePage.openDoc('${catId}',${idx},${di})">${d.name}</span><button onclick="window.FdaCompliancePage.deleteDoc('${catId}',${idx},${di})" style="background:none;border:none;color:#DC2626;cursor:pointer;font-size:10px;font-weight:700;padding:0 4px">✕</button></div>`;});h+=`</div>`;}
    return h+`</td></tr>`;
  }

  // ─── Compliance by Category Tab ─────────────────────────────────────────
  function _renderByCategorySummary(fdaData) {
    let html = '';

    // Progress bar per category (CTPAT style)
    html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:16px;margin-bottom:16px">
      <div style="font-size:12px;font-weight:700;color:#374151;margin-bottom:12px;text-transform:uppercase;letter-spacing:0.5px">FDA Compliance by Category</div>`;
    FDA_CATEGORIES.forEach(cat => {
      const cd = fdaData[cat.id] || {};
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
    FDA_CATEGORIES.forEach(cat => {
      const cd = fdaData[cat.id] || {};
      const comp = cat.items.filter((_, i) => (cd[i]?.status || '') === 'compliant').length;
      const total = cat.items.length;
      const isActive = _selectedCat === cat.id;
      html += `<button onclick="window.FdaCompliancePage.selectCat('${cat.id}')"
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
    const fdaData = _data.fda || {};
    let html = '';
    const rows = FDA_CATEGORIES.map(cat => {
      const cd = fdaData[cat.id]||{};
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

    html += `<div class="table-card" style="margin-top:16px"><div class="table-header"><div class="table-header-title">FDA Compliance by Category</div></div><div class="table-wrap"><table><thead><tr><th style="text-align:left;min-width:250px">Category</th><th style="text-align:right">Total</th><th style="text-align:right">Compliant</th><th style="text-align:right">In Progress</th><th style="text-align:right">Not Started</th><th style="text-align:right">Non-Compliant</th><th style="text-align:right;min-width:120px">Completion</th></tr></thead><tbody>`;
    rows.forEach(r => {
      html += `<tr><td style="font-weight:600"><span style="margin-right:6px">${r.icon}</span>${r.name}</td><td style="text-align:right">${r.total}</td><td style="text-align:right;color:#16A34A;font-weight:600">${r.comp}</td><td style="text-align:right;color:#D97706">${r.prog}</td><td style="text-align:right;color:#9CA3AF">${r.notSt}</td><td style="text-align:right;color:#DC2626;font-weight:600">${r.nonComp}</td><td style="text-align:right"><div style="display:flex;align-items:center;gap:8px;justify-content:flex-end"><div style="width:80px;background:#F3F4F6;border-radius:4px;height:6px;overflow:hidden"><div style="width:${r.pct}%;height:100%;background:${r.color};border-radius:4px"></div></div><span style="font-size:11px;font-weight:700;color:${r.color}">${r.pct}%</span></div></td></tr>`;
    });
    html += `<tr style="font-weight:700;border-top:2px solid #374151;background:#F8FAFC"><td>TOTAL</td><td style="text-align:right">${totalAll}</td><td style="text-align:right;color:#16A34A">${compAll}</td><td style="text-align:right;color:#D97706">${rows.reduce((s,r)=>s+r.prog,0)}</td><td style="text-align:right">${rows.reduce((s,r)=>s+r.notSt,0)}</td><td style="text-align:right;color:#DC2626">${rows.reduce((s,r)=>s+r.nonComp,0)}</td><td style="text-align:right;font-weight:700">${totalAll?Math.round(compAll/totalAll*100):0}%</td></tr>`;
    html += `</tbody></table></div></div>`;
    return html;
  }

  // ─── Audit Management Tab ───────────────────────────────────────────────
  function _renderAudits() {
    if (!_data.fda_audits) _data.fda_audits = [];
    const audits = _data.fda_audits;
    let html = '';
    html += `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px"><div style="font-size:14px;font-weight:700;color:#1E293B">${audits.length} Audit${audits.length!==1?'s':''}</div><button onclick="window.FdaCompliancePage.addAudit()" style="padding:8px 16px;background:#2563EB;color:#fff;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer">+ New Audit</button></div>`;
    if (!audits.length) { return html + `<div style="text-align:center;padding:40px;color:#9CA3AF">No audits yet. Click "+ New Audit" to create one.</div>`; }
    html += `<div class="table-card"><div class="table-wrap"><table><thead><tr><th style="text-align:left">Date</th><th style="text-align:left">Type</th><th style="text-align:left">Auditor</th><th style="text-align:left">Status</th><th style="text-align:left;min-width:200px">Findings</th><th style="text-align:center">Actions</th></tr></thead><tbody>`;
    audits.forEach((a, i) => {
      const stMap = { scheduled:'#2563EB', in_progress:'#D97706', completed:'#16A34A', cancelled:'#6B7280' };
      html += `<tr><td>${a.date||'—'}</td><td>${a.type||'—'}</td><td>${a.auditor||'—'}</td><td><span style="padding:2px 8px;border-radius:10px;font-size:10px;font-weight:600;background:${stMap[a.status]||'#F3F4F6'}20;color:${stMap[a.status]||'#6B7280'}">${a.status||'scheduled'}</span></td><td style="font-size:12px">${a.findings||'—'}</td><td style="text-align:center"><button onclick="window.FdaCompliancePage.deleteAudit(${i})" style="background:none;border:none;color:#DC2626;cursor:pointer;font-size:12px" title="Delete">✕</button></td></tr>`;
    });
    html += `</tbody></table></div></div>`;
    return html;
  }

  function addAudit() {
    if (!_data.fda_audits) _data.fda_audits = [];
    _data.fda_audits.push({ date: new Date().toISOString().slice(0,10), type: 'FDA Regulatory Inspection', auditor: '', status: 'scheduled', findings: '' });
    _dirty = true; _render();
  }

  function deleteAudit(idx) {
    if (!confirm('Delete this audit?')) return;
    _data.fda_audits.splice(idx, 1);
    _dirty = true; _render();
  }

  // ─── Shared handlers ────────────────────────────────────────────────────
  function updateItem(catId, idx, field, value) {
    if (!_data.fda) _data.fda = {};
    if (!_data.fda[catId]) _data.fda[catId] = {};
    if (!_data.fda[catId][idx]) _data.fda[catId][idx] = {};
    _data.fda[catId][idx][field] = value;
    _dirty = true; _render();
  }

  async function save() {
    window.App.showSpinner();
    try { await API.saveCompliance(_data); _dirty = false; window.App.showToast('FDA compliance saved'); _render(); }
    catch (e) { window.App.showError('Save failed: ' + e.message); }
    finally { window.App.hideSpinner(); }
  }

  async function uploadDoc(catId, idx) {
    try {
      const r = await API.uploadComplianceDoc(catId, idx, 'fda');
      if (!r.success) { if (r.error!=='No file selected') window.App.showError(r.error); return; }
      if (!_data.fda) _data.fda={}; if (!_data.fda[catId]) _data.fda[catId]={}; if (!_data.fda[catId][idx]) _data.fda[catId][idx]={};
      if (!_data.fda[catId][idx].documents) _data.fda[catId][idx].documents=[];
      _data.fda[catId][idx].documents.push({name:r.original_name,path:r.path});
      _dirty=true; window.App.showToast('Document uploaded'); _render();
    } catch(e){window.App.showError('Upload failed: '+e.message);}
  }

  function openDoc(catId,idx,docIdx){const d=((_data.fda||{})[catId]||{})[idx]?.documents?.[docIdx];if(d&&d.path)API.openComplianceDoc(d.path);}

  async function deleteDoc(catId,idx,docIdx){
    const d=((_data.fda||{})[catId]||{})[idx]?.documents?.[docIdx];
    if(!d||!confirm(`Delete "${d.name}"?`))return;
    try{if(d.path)await API.deleteComplianceDoc(d.path);_data.fda[catId][idx].documents.splice(docIdx,1);_dirty=true;window.App.showToast('Document deleted');_render();}
    catch(e){window.App.showError('Delete failed: '+e.message);}
  }

  return { load, save, switchTab, selectCat, updateItem, uploadDoc, openDoc, deleteDoc, addAudit, deleteAudit };
})();

window.FdaCompliancePage = FdaCompliancePage;
