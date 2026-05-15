/**
 * strategic.js — Strategic Planning module
 * Three-year plan (2026-2028) based on TMS Strategic Plan 2026.pptx
 * 8 pillars × 3 waves, each with initiatives and key metrics
 */
const StrategicPage = (() => {
  let _data = {};
  let _dirty = false;
  let _selectedYear = '2026';
  let _departments = [];

  const YEARS = ['2026', '2027', '2028'];
  const YEAR_LABELS = { '2026': '1st Wave — Year 1', '2027': '2nd Wave — Year 2', '2028': '3rd Wave — Year 3' };

  const PILLARS = [
    { id: 'process',      name: 'Process Standardization',       icon: '📐', color: '#2E75B6' },
    { id: 'technology',   name: 'Technology & Innovation',        icon: '💻', color: '#7C3AED' },
    { id: 'customer',     name: 'Customer Experience',            icon: '🤝', color: '#0891B2' },
    { id: 'partners',     name: 'Supplier & Partner Engagement',  icon: '🌐', color: '#059669' },
    { id: 'security',     name: 'Security & Compliance',          icon: '🔒', color: '#DC2626' },
    { id: 'financial',    name: 'Financial Performance',          icon: '📈', color: '#D97706' },
    { id: 'employees',    name: 'Employee Engagement',            icon: '👥', color: '#7C3AED' },
    { id: 'sustainability', name: 'Sustainability',               icon: '🌱', color: '#16A34A' },
  ];

  const DEFAULT_DATA = {
    '2026': {
      process:      { initiatives: ['TMST and YMS user manuals', 'AI route optimization', 'Carriers KPIs dashboard'], metrics: [{ name: 'User manuals completed', target: 'EOM June', status: 'pending' }, { name: 'AI route optimization live', target: 'EOM Sep', status: 'pending' }, { name: 'Carriers KPIs tracked', target: 'EOM March', status: 'pending' }] },
      technology:   { initiatives: ['Digital POD in TMST', 'Tableau KPIs for all areas', 'Dash cams on trailers'], metrics: [{ name: 'Digital POD in TMST', target: 'EOM March', status: 'pending' }, { name: 'Tableau KPIs all areas', target: 'EOM June', status: 'pending' }, { name: 'Dash cams deployed', target: 'EOM August', status: 'pending' }] },
      customer:     { initiatives: ['Non-DELL/Mex visibility increase', 'Real-time alerts system', 'Customer digital dashboard'], metrics: [{ name: 'Non-DELL visibility', target: 'EOM July', status: 'pending' }, { name: 'Real-time alerts', target: 'EOM March', status: 'pending' }, { name: 'Customer digital DB', target: 'EOM Oct', status: 'pending' }] },
      partners:     { initiatives: ['Establish LATAM presence (Costa Rica, Honduras, Argentina)', 'Increase Mexico/US shipment loads by 20%'], metrics: [{ name: 'LATAM presence established', target: 'EOM Dec', status: 'pending' }, { name: 'Mex/US loads +20%', target: 'EOM Dec', status: 'pending' }] },
      security:     { initiatives: ['Zero hacking incidents', 'C-TPAT compliance', 'Warehouse security robotics'], metrics: [{ name: 'Hacking incidents = 0', target: 'EOM Dec', status: 'pending' }, { name: 'C-TPAT compliance', target: 'EOM Sep', status: 'pending' }, { name: 'WH security robotics', target: 'EOM March', status: 'pending' }] },
      financial:    { initiatives: ['Increase non-DELL volumes by 25%', 'Reduce transportation costs by 5%', 'Reduce manual work with AI by 20%'], metrics: [{ name: 'Non-DELL volumes +25%', target: 'EOM Dec', status: 'pending' }, { name: 'Transportation costs -5%', target: 'EOM Dec', status: 'pending' }, { name: 'AI manual work reduction -20%', target: 'EOM Dec', status: 'pending' }] },
      employees:    { initiatives: ['Build global logistics workforce', 'International recruitment strategy', 'Training program launch'], metrics: [{ name: 'Global workforce plan', target: 'EOM June', status: 'pending' }, { name: 'Int\'l recruitment', target: 'EOM Sep', status: 'pending' }, { name: 'Training program', target: 'EOM March', status: 'pending' }] },
      sustainability: { initiatives: ['Solar panels for warehouses', 'Last-mile carbon footprint tracking'], metrics: [{ name: 'Solar panels installed', target: 'EOM March', status: 'pending' }, { name: 'Carbon tracking live', target: 'EOM June', status: 'pending' }] },
    },
    '2027': {
      process:      { initiatives: ['Audit total SOP compliance', 'Standard reporting for all locations'], metrics: [{ name: '100% SOP compliance audit', target: 'EOM Dec', status: 'pending' }, { name: 'Standard reporting all sites', target: 'EOM June', status: 'pending' }] },
      technology:   { initiatives: ['AI predictive analytics', 'Integrate WITS/YMS/WMS into single platform', 'Data lake reports'], metrics: [{ name: 'AI predictive analytics', target: 'EOM June', status: 'pending' }, { name: 'Single platform integration', target: 'EOM Dec', status: 'pending' }, { name: 'Data lake reports', target: 'EOM Sep', status: 'pending' }] },
      customer:     { initiatives: ['98% on-time delivery', 'Automated notifications DELL & Non-DELL', 'Reduce damaged goods claims by 50%'], metrics: [{ name: '98% on-time delivery', target: 'EOM Dec', status: 'pending' }, { name: 'Auto notifications', target: 'EOM Oct', status: 'pending' }, { name: 'Damage claims -50%', target: 'EOM Dec', status: 'pending' }] },
      partners:     { initiatives: ['Increase international revenue by 25%', 'Improve international delivery times by 30%', 'International alliances with e-commerce partners'], metrics: [{ name: 'Int\'l revenue +25%', target: 'EOM Dec', status: 'pending' }, { name: 'Int\'l delivery -30% time', target: 'EOM Dec', status: 'pending' }, { name: 'Int\'l alliances', target: 'EOM Nov', status: 'pending' }] },
      security:     { initiatives: ['ISO 27001 certification', 'Compliance management platform', 'Proactive risk analytics'], metrics: [{ name: 'ISO 27001 certified', target: 'EOM Dec', status: 'pending' }, { name: 'Compliance platform', target: 'EOM Sep', status: 'pending' }, { name: 'Risk analytics', target: 'EOM Dec', status: 'pending' }] },
      financial:    { initiatives: ['15% annual revenue growth', '+2% profit margin improvement', '+10% positive cash flow', '+25% international revenue'], metrics: [{ name: 'Revenue growth 15%', target: 'EOM Dec', status: 'pending' }, { name: 'Profit margin +2%', target: 'EOM Dec', status: 'pending' }, { name: 'Cash flow +10%', target: 'EOM Dec', status: 'pending' }] },
      employees:    { initiatives: ['Employee recognition program', 'Annual satisfaction surveys', 'AI workflow automation'], metrics: [{ name: 'Recognition program', target: 'EOM March', status: 'pending' }, { name: 'Satisfaction surveys', target: 'EOM July', status: 'pending' }, { name: 'AI automation', target: 'EOM Nov', status: 'pending' }] },
      sustainability: { initiatives: ['Hybrid vehicles for last-mile (MIA/Mex)', 'Recycling program', 'Energy-efficient technology'], metrics: [{ name: 'Hybrid vehicles deployed', target: 'EOM March', status: 'pending' }, { name: 'Recycling program', target: 'EOM June', status: 'pending' }, { name: 'Energy-efficient tech', target: 'EOM Aug', status: 'pending' }] },
    },
    '2028': {
      process:      { initiatives: ['Continuous SOP improvement cycle', 'Global process harmonization'], metrics: [{ name: 'Global process standard', target: 'EOM Dec', status: 'pending' }] },
      technology:   { initiatives: ['Full AI-driven logistics optimization', 'Unified platform maturity'], metrics: [{ name: 'AI optimization deployed', target: 'EOM Dec', status: 'pending' }] },
      customer:     { initiatives: ['99% on-time delivery', 'Customer self-service portal v2'], metrics: [{ name: '99% OTD', target: 'EOM Dec', status: 'pending' }] },
      partners:     { initiatives: ['Asia/Europe market entry', 'Strategic e-commerce alliances'], metrics: [{ name: 'Asia/Europe presence', target: 'EOM Dec', status: 'pending' }] },
      security:     { initiatives: ['Maintain ISO 27001', 'Zero-trust architecture'], metrics: [{ name: 'ISO 27001 maintained', target: 'EOM Dec', status: 'pending' }] },
      financial:    { initiatives: ['Sustained 15%+ revenue growth', '30% carbon reduction target'], metrics: [{ name: 'Revenue growth sustained', target: 'EOM Dec', status: 'pending' }] },
      employees:    { initiatives: ['AI-augmented workforce', 'Global talent pipeline'], metrics: [{ name: 'AI workforce readiness', target: 'EOM Dec', status: 'pending' }] },
      sustainability: { initiatives: ['30% carbon reduction achieved', 'Full green logistics certification'], metrics: [{ name: '30% carbon reduction', target: 'EOM Dec', status: 'pending' }] },
    },
  };

  // ─── Load ──────────────────────────────────────────────────────────────
  async function load() {
    window.App.showSpinner();
    try {
      const [saved, emps] = await Promise.all([
        API.getStrategicPlan(),
        API.getEmployees().catch(() => []),
      ]);
      _data = saved && Object.keys(saved).length ? saved : JSON.parse(JSON.stringify(DEFAULT_DATA));
      // Extract unique departments from employee files
      const deptSet = new Set();
      (emps || []).forEach(e => { if (e.department) deptSet.add(e.department); });
      _departments = [...deptSet].sort();
      _dirty = false;
      _updateSaveBtn();
      render();
    } catch (e) {
      window.App.showError('Failed to load strategic plan: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  // ─── Render ────────────────────────────────────────────────────────────
  function render() {
    const container = document.getElementById('strategicContent');
    if (!container) return;

    const yearData = _data[_selectedYear] || {};

    let html = '';

    // Year tabs
    html += `<div class="strat-year-tabs">`;
    YEARS.forEach(yr => {
      html += `<button class="strat-year-tab${yr === _selectedYear ? ' active' : ''}"
        onclick="window.StrategicPage.selectYear('${yr}')">
        <span class="strat-year-num">${yr}</span>
        <span class="strat-year-label">${YEAR_LABELS[yr]}</span>
      </button>`;
    });
    html += `</div>`;

    // Overall weighted rating
    const allMetrics = PILLARS.flatMap(p => (yearData[p.id]?.metrics || []));
    const completed = allMetrics.filter(m => m.status === 'completed').length;
    const inProgress = allMetrics.filter(m => m.status === 'in_progress').length;
    const total = allMetrics.length;
    const pct = total ? Math.round(completed / total * 100) : 0;

    // Weighted score: each pillar's completion × its weight
    const totalWeight = PILLARS.reduce((s, p) => s + (parseFloat(yearData[p.id]?.weight) || 0), 0);
    let weightedScore = 0;
    if (totalWeight > 0) {
      PILLARS.forEach(p => {
        const pd = yearData[p.id] || {};
        const w = parseFloat(pd.weight) || 0;
        const metrics = pd.metrics || [];
        const done = metrics.filter(m => m.status === 'completed').length;
        const half = metrics.filter(m => m.status === 'in_progress').length;
        const pillarTotal = metrics.length;
        const pillarPct = pillarTotal ? (done + half * 0.5) / pillarTotal : 0;
        weightedScore += pillarPct * w;
      });
      weightedScore = Math.round(weightedScore / totalWeight * 100);
    }
    const ratingColor = weightedScore >= 80 ? '#16A34A' : weightedScore >= 50 ? '#F59E0B' : weightedScore >= 25 ? '#D97706' : '#DC2626';
    const ratingLabel = weightedScore >= 80 ? 'Excellent' : weightedScore >= 60 ? 'Good' : weightedScore >= 40 ? 'Fair' : weightedScore >= 20 ? 'Low' : 'Not Started';

    html += `<div style="display:flex;gap:16px;align-items:stretch;margin-bottom:16px">
      <div style="min-width:110px;background:${ratingColor};border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:14px 18px;color:white;box-shadow:0 2px 8px ${ratingColor}44">
        <span style="font-size:32px;font-weight:800;line-height:1">${weightedScore}%</span>
        <span style="font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;margin-top:4px;opacity:0.9">${ratingLabel}</span>
        <span style="font-size:8px;margin-top:2px;opacity:0.7">Overall Rating</span>
      </div>
      <div style="flex:1">`;

    // Progress summary
    html += `<div class="strat-progress-bar" style="margin-bottom:0">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
        <span style="font-size:12px;font-weight:700;color:#374151">${_selectedYear} Progress</span>
        <span style="font-size:12px;color:#6B7280">${completed}/${total} metrics completed (${pct}%)</span>
      </div>
      <div style="background:#E5E7EB;border-radius:6px;height:8px;overflow:hidden">
        <div style="display:flex;height:100%">
          <div style="background:#16A34A;width:${total ? completed/total*100 : 0}%;transition:width 0.3s"></div>
          <div style="background:#F59E0B;width:${total ? inProgress/total*100 : 0}%;transition:width 0.3s"></div>
        </div>
      </div>
      <div style="display:flex;gap:16px;margin-top:6px;font-size:10px;color:#6B7280">
        <span><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#16A34A;margin-right:4px"></span>Completed (${completed})</span>
        <span><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#F59E0B;margin-right:4px"></span>In Progress (${inProgress})</span>
        <span><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#E5E7EB;margin-right:4px"></span>Pending (${total - completed - inProgress})</span>
      </div>
    </div>
      </div>
    </div>`;

    // Weight allocation summary
    const weightBalanced = Math.abs(totalWeight - 100) < 0.5;

    html += `<div class="strat-weight-summary" style="background:#FAFAFA;border:1px solid #E5E7EB;border-radius:10px;padding:14px 20px;margin-bottom:20px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <span style="font-size:12px;font-weight:700;color:#374151">Strategic Weight Allocation</span>
        <span style="font-size:12px;font-weight:700;color:${weightBalanced ? '#16A34A' : '#DC2626'}">Total: ${totalWeight.toFixed(1)}%${weightBalanced ? '' : ' (should be 100%)'}</span>
      </div>
      <div style="display:flex;height:10px;border-radius:6px;overflow:hidden;background:#E5E7EB">`;
    PILLARS.forEach(p => {
      const w = parseFloat(yearData[p.id]?.weight) || 0;
      if (w > 0) {
        html += `<div style="width:${w}%;background:${p.color};transition:width 0.3s" title="${p.name}: ${w}%"></div>`;
      }
    });
    html += `</div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">`;
    PILLARS.forEach(p => {
      const w = parseFloat(yearData[p.id]?.weight) || 0;
      html += `<span style="font-size:10px;color:#6B7280"><span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${p.color};margin-right:3px"></span>${p.name.split(' ')[0]} ${w}%</span>`;
    });
    html += `</div></div>`;

    // Pillar cards
    html += `<div class="strat-pillars">`;
    PILLARS.forEach(pillar => {
      const pd = yearData[pillar.id] || { initiatives: [], metrics: [] };
      const pidEsc = pillar.id;
      const pillarWeight = parseFloat(pd.weight) || 0;

      html += `<div class="strat-pillar-card" style="border-top:3px solid ${pillar.color}">
        <div class="strat-pillar-header">
          <div>
            <span style="font-size:16px;margin-right:6px">${pillar.icon}</span>
            <span style="font-size:13px;font-weight:700;color:#1F2937">${pillar.name}</span>
          </div>
          <span class="strat-pillar-pct" style="color:${pillar.color}">${pillarWeight}%</span>
        </div>
        <div class="strat-weight-row">
          <label style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.3px;color:#6B7280">Weight %</label>
          <div style="display:flex;align-items:center;gap:8px;flex:1">
            <input type="range" min="0" max="50" step="0.5" value="${pillarWeight}" class="strat-weight-slider" style="flex:1;accent-color:${pillar.color}"
              oninput="this.nextElementSibling.value=this.value;window.StrategicPage.updateWeight('${pidEsc}', parseFloat(this.value))">
            <input type="number" class="strat-weight-input" value="${pillarWeight}" min="0" max="100" step="0.5" style="width:52px;text-align:center;border-color:${pillar.color}"
              onchange="this.previousElementSibling.value=this.value;window.StrategicPage.updateWeight('${pidEsc}', parseFloat(this.value))">
            <span style="font-size:11px;color:#6B7280">%</span>
          </div>
        </div>`;

      // Initiatives
      html += `<div class="strat-section-label">Initiatives</div>`;
      pd.initiatives.forEach((init, ii) => {
        // Support both old (string) and new ({text, department}) format
        const initText = typeof init === 'string' ? init : (init.text || '');
        const initDept = typeof init === 'string' ? '' : (init.department || '');
        html += `<div class="strat-initiative-row" style="display:flex;align-items:center;gap:6px;margin-bottom:4px">
          <span class="strat-initiative-bullet" style="background:${pillar.color}"></span>
          <input type="text" class="strat-input" value="${_esc(initText)}" style="flex:1"
            onchange="window.StrategicPage.updateInitiative('${pidEsc}', ${ii}, 'text', this.value)">
          <select onchange="window.StrategicPage.updateInitiative('${pidEsc}', ${ii}, 'department', this.value)"
            style="padding:4px 8px;border:1px solid #E5E7EB;border-radius:6px;font-size:11px;min-width:130px;color:${initDept ? '#1E293B' : '#9CA3AF'}">
            <option value="">Department...</option>
            ${_departments.map(d => `<option value="${d}" ${initDept === d ? 'selected' : ''}>${d}</option>`).join('')}
          </select>
          <button class="perf-remove-btn" onclick="window.StrategicPage.removeInitiative('${pidEsc}', ${ii})">x</button>
        </div>`;
      });
      html += `<button class="strat-add-btn" onclick="window.StrategicPage.addInitiative('${pidEsc}')">+ Add Initiative</button>`;

      // Metrics
      html += `<div class="strat-section-label" style="margin-top:12px">Key Metrics</div>`;
      html += `<table class="strat-metrics-table"><thead><tr>
        <th>Metric</th><th style="width:100px">Target</th><th style="width:90px">Status</th><th style="width:62px;text-align:center">% of Plan</th><th style="width:24px"></th>
      </tr></thead><tbody>`;
      const metricCount = pd.metrics.length;
      const metricShare = metricCount > 0 && pillarWeight > 0
        ? (pillarWeight / metricCount)
        : 0;
      pd.metrics.forEach((metric, mi) => {
        const statusColors = { completed: '#16A34A', in_progress: '#F59E0B', pending: '#D1D5DB' };
        html += `<tr>
          <td><input type="text" class="strat-input" value="${_esc(metric.name || '')}"
            onchange="window.StrategicPage.updateMetric('${pidEsc}', ${mi}, 'name', this.value)"></td>
          <td><input type="text" class="strat-input" value="${_esc(metric.target || '')}" style="text-align:center"
            onchange="window.StrategicPage.updateMetric('${pidEsc}', ${mi}, 'target', this.value)"></td>
          <td><select class="strat-status-select" style="border-color:${statusColors[metric.status] || '#D1D5DB'}"
            onchange="window.StrategicPage.updateMetric('${pidEsc}', ${mi}, 'status', this.value)">
            <option value="pending"${metric.status === 'pending' ? ' selected' : ''}>Pending</option>
            <option value="in_progress"${metric.status === 'in_progress' ? ' selected' : ''}>In Progress</option>
            <option value="completed"${metric.status === 'completed' ? ' selected' : ''}>Completed</option>
          </select></td>
          <td style="text-align:center">
            ${metricShare > 0
              ? `<span style="display:inline-block;padding:2px 7px;border-radius:10px;font-size:10px;font-weight:700;background:${pillar.color}18;color:${pillar.color}">${metricShare.toFixed(1)}%</span>`
              : `<span style="font-size:10px;color:#D1D5DB">—</span>`}
          </td>
          <td><button class="perf-remove-btn" onclick="window.StrategicPage.removeMetric('${pidEsc}', ${mi})">x</button></td>
        </tr>`;
      });
      html += `</tbody></table>`;
      html += `<button class="strat-add-btn" onclick="window.StrategicPage.addMetric('${pidEsc}')">+ Add Metric</button>`;

      html += `</div>`;
    });
    html += `</div>`;

    // ─── Documents section (page-level) ──────────────────────────────────
    const stratDocs = _data._documents || [];
    html += `<div style="margin-top:28px;background:white;border:1px solid #E5E7EB;border-radius:12px;padding:20px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
        <div>
          <span style="font-size:15px;font-weight:700;color:#1F2937">Documents</span>
          <span style="font-size:11px;color:#6B7280;margin-left:8px">${stratDocs.length} file${stratDocs.length !== 1 ? 's' : ''}</span>
        </div>
        <button class="strat-add-btn" style="margin:0" onclick="window.StrategicPage.uploadDocument()">+ Upload Document</button>
      </div>`;

    if (stratDocs.length > 0) {
      html += `<table style="width:100%;border-collapse:collapse;font-size:11px">
        <thead><tr style="border-bottom:2px solid #E5E7EB;text-align:left">
          <th style="padding:6px 8px;color:#6B7280;font-weight:600;width:36px">Type</th>
          <th style="padding:6px 8px;color:#6B7280;font-weight:600">Title</th>
          <th style="padding:6px 8px;color:#6B7280;font-weight:600">Description</th>
          <th style="padding:6px 8px;color:#6B7280;font-weight:600;width:70px">Size</th>
          <th style="padding:6px 8px;color:#6B7280;font-weight:600;width:85px">Uploaded</th>
          <th style="padding:6px 8px;width:90px"></th>
        </tr></thead><tbody>`;

      stratDocs.forEach((doc, di) => {
        const sizeKB = doc.size ? (doc.size / 1024).toFixed(1) : '?';
        const ext = (doc.original_name || '').split('.').pop().toUpperCase() || 'FILE';
        const extColors = { PDF: '#DC2626', DOCX: '#2563EB', DOC: '#2563EB', XLSX: '#16A34A', XLS: '#16A34A', PPTX: '#D97706', PPT: '#D97706', TXT: '#6B7280', CSV: '#0891B2', PNG: '#7C3AED', JPG: '#7C3AED', JPEG: '#7C3AED' };
        const extColor = extColors[ext] || '#6B7280';
        html += `<tr style="border-bottom:1px solid #F3F4F6">
          <td style="padding:8px"><span style="font-size:9px;font-weight:700;color:white;background:${extColor};padding:2px 6px;border-radius:3px">${ext}</span></td>
          <td style="padding:8px"><input type="text" class="strat-input" style="font-weight:600" value="${_esc(doc.title || doc.original_name || '')}"
            placeholder="Document title" onchange="window.StrategicPage.updateDocument(${di}, 'title', this.value)"></td>
          <td style="padding:8px"><input type="text" class="strat-input" value="${_esc(doc.description || '')}"
            placeholder="Description" onchange="window.StrategicPage.updateDocument(${di}, 'description', this.value)"></td>
          <td style="padding:8px;color:#9CA3AF;white-space:nowrap">${sizeKB} KB</td>
          <td style="padding:8px;color:#9CA3AF;white-space:nowrap">${doc.upload_date || ''}</td>
          <td style="padding:8px;text-align:right">
            <button style="background:#EFF6FF;color:#2563EB;border:none;border-radius:4px;padding:3px 8px;font-size:10px;cursor:pointer;font-weight:600;margin-right:4px"
              onclick="window.StrategicPage.openDocument(${di})">Open</button>
            <button class="perf-remove-btn" onclick="window.StrategicPage.removeDocument(${di})">x</button>
          </td>
        </tr>`;
      });

      html += `</tbody></table>`;
    } else {
      html += `<div style="text-align:center;padding:24px 0;color:#9CA3AF;font-size:12px">No documents uploaded yet. Click "Upload Document" to add files.</div>`;
    }
    html += `</div>`;

    container.innerHTML = html;
  }

  // ─── Year selection ─────────────────────────────────────────────────────
  function selectYear(yr) {
    _selectedYear = yr;
    render();
  }

  // ─── Initiative CRUD ────────────────────────────────────────────────────
  function addInitiative(pillarId) {
    _ensurePillar(pillarId);
    _data[_selectedYear][pillarId].initiatives.push({ text: '', department: '' });
    _markDirty();
    render();
  }

  function removeInitiative(pillarId, idx) {
    _data[_selectedYear][pillarId].initiatives.splice(idx, 1);
    _markDirty();
    render();
  }

  function updateInitiative(pillarId, idx, field, value) {
    const init = _data[_selectedYear][pillarId].initiatives[idx];
    // Migrate string to object if needed
    if (typeof init === 'string') {
      _data[_selectedYear][pillarId].initiatives[idx] = { text: init, department: '' };
    }
    if (field === 'text') {
      _data[_selectedYear][pillarId].initiatives[idx].text = value;
    } else if (field === 'department') {
      _data[_selectedYear][pillarId].initiatives[idx].department = value;
    }
    _markDirty();
  }

  // ─── Metric CRUD ────────────────────────────────────────────────────────
  function addMetric(pillarId) {
    _ensurePillar(pillarId);
    _data[_selectedYear][pillarId].metrics.push({ name: '', target: '', status: 'pending' });
    _markDirty();
    render();
  }

  function removeMetric(pillarId, idx) {
    _data[_selectedYear][pillarId].metrics.splice(idx, 1);
    _markDirty();
    render();
  }

  function updateMetric(pillarId, idx, field, value) {
    _data[_selectedYear][pillarId].metrics[idx][field] = value;
    _markDirty();
    if (field === 'status') render();
  }

  // ─── Weight ────────────────────────────────────────────────────────────
  function updateWeight(pillarId, value) {
    _ensurePillar(pillarId);
    _data[_selectedYear][pillarId].weight = Math.max(0, Math.min(100, value));
    _markDirty();
    render();
  }

  // ─── Document management ──────────────────────────────────────────────
  async function uploadDocument() {
    try {
      const result = await API.uploadStrategicDoc();
      if (!result || !result.success) {
        if (result && result.error && result.error !== 'No file selected') {
          window.App.showError(result.error);
        }
        return;
      }
      if (!_data._documents) _data._documents = [];
      _data._documents.push({
        path: result.path,
        original_name: result.original_name,
        size: result.size,
        upload_date: new Date().toISOString().slice(0, 10),
        title: result.original_name,
        description: '',
      });
      _markDirty();
      render();
      window.App.showToast('Document uploaded');
    } catch (e) {
      window.App.showError('Upload failed: ' + e.message);
    }
  }

  async function openDocument(docIdx) {
    const doc = _data._documents?.[docIdx];
    if (!doc?.path) return;
    try {
      await API.openStrategicDoc(doc.path);
    } catch (e) {
      window.App.showError('Could not open document: ' + e.message);
    }
  }

  async function removeDocument(docIdx) {
    if (!_data._documents?.[docIdx]) return;
    const doc = _data._documents[docIdx];
    if (doc.path) {
      try { await API.deleteStrategicDoc(doc.path); } catch (_) { /* ignore */ }
    }
    _data._documents.splice(docIdx, 1);
    _markDirty();
    render();
  }

  function updateDocument(docIdx, field, value) {
    if (!_data._documents?.[docIdx]) return;
    _data._documents[docIdx][field] = value;
    _markDirty();
  }

  // ─── Helpers ────────────────────────────────────────────────────────────
  function _ensurePillar(pillarId) {
    if (!_data[_selectedYear]) _data[_selectedYear] = {};
    if (!_data[_selectedYear][pillarId]) _data[_selectedYear][pillarId] = { initiatives: [], metrics: [] };
  }

  function _esc(str) {
    return String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function _markDirty() {
    _dirty = true;
    _updateSaveBtn();
  }

  function _updateSaveBtn() {
    const btn = document.getElementById('stratSaveBtn');
    if (btn) {
      btn.disabled = !_dirty;
      btn.textContent = _dirty ? 'Save Changes' : 'Saved';
    }
  }

  async function save() {
    window.App.showSpinner();
    try {
      const result = await API.saveStrategicPlan(_data);
      if (result.success) {
        _dirty = false;
        _updateSaveBtn();
        window.App.showToast('Strategic plan saved');
      } else {
        window.App.showError(result.error || 'Save failed');
      }
    } catch (e) {
      window.App.showError('Save failed: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  // ─── Export full page to image ─────────────────────────────────────────
  // Captures each year tab's content with html2canvas, stacks them
  // vertically into a single PNG, and writes the result to disk via the
  // backend save dialog. Restores the originally selected year afterward.
  async function exportImage() {
    if (typeof html2canvas !== 'function') {
      window.App.showError('html2canvas library not loaded');
      return;
    }
    const container = document.getElementById('strategicContent');
    if (!container) {
      window.App.showError('Nothing to export');
      return;
    }
    const originalYear = _selectedYear;
    window.App.showSpinner();
    try {
      const captures = [];
      for (const yr of YEARS) {
        _selectedYear = yr;
        render();
        // Let layout/paint settle before capturing
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const yrCanvas = await html2canvas(container, {
          backgroundColor: '#ffffff',
          scale: 2,
          useCORS: true,
          logging: false,
          windowWidth: container.scrollWidth,
          windowHeight: container.scrollHeight,
        });
        captures.push({ year: yr, canvas: yrCanvas });
      }

      // Stitch vertically with a header band per year
      const headerH = 80;
      const padding = 24;
      const maxW = Math.max(...captures.map(c => c.canvas.width));
      const totalH = captures.reduce((s, c) => s + headerH + c.canvas.height + padding, padding);
      const out = document.createElement('canvas');
      out.width = maxW + padding * 2;
      out.height = totalH;
      const ctx = out.getContext('2d');
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(0, 0, out.width, out.height);

      // Title band
      ctx.fillStyle = '#1F2937';
      ctx.font = 'bold 32px -apple-system, Segoe UI, Roboto, sans-serif';
      ctx.fillText('TMS Strategic Plan 2026 — 2028', padding, 44);
      ctx.fillStyle = '#6B7280';
      ctx.font = '14px -apple-system, Segoe UI, Roboto, sans-serif';
      const exportedOn = new Date().toLocaleString();
      ctx.fillText('Exported ' + exportedOn, padding, 64);

      let y = padding + 56;
      captures.forEach(({ year, canvas }) => {
        // Year header
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(padding, y, maxW, 4);
        ctx.fillStyle = '#1F2937';
        ctx.font = 'bold 22px -apple-system, Segoe UI, Roboto, sans-serif';
        ctx.fillText(`${year} — ${YEAR_LABELS[year]}`, padding, y + 36);
        y += 56;
        ctx.drawImage(canvas, padding, y);
        y += canvas.height + padding;
      });

      const dataUrl = out.toDataURL('image/png');
      const result = await API.exportStrategicPlanImage(dataUrl);
      if (result && result.success) {
        window.App.showToast('Strategic plan exported: ' + (result.path || ''));
      } else if (result && result.error && result.error !== 'Cancelled') {
        window.App.showError(result.error);
      }
    } catch (e) {
      window.App.showError('Export failed: ' + e.message);
    } finally {
      _selectedYear = originalYear;
      render();
      window.App.hideSpinner();
    }
  }

  return {
    load, save, selectYear,
    addInitiative, removeInitiative, updateInitiative,
    addMetric, removeMetric, updateMetric,
    updateWeight,
    uploadDocument, openDocument, removeDocument, updateDocument,
    exportImage,
  };
})();

window.StrategicPage = StrategicPage;
