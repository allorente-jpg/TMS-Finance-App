/**
 * performance.js — Performance Management module
 * Two separate sections: Company Goals + Individual Goals
 * Goal structure: description, responsible, weight, target/below/under thresholds, YTD, status
 */
const PerformancePage = (() => {
  let _data = {};         // { company_goals: [...], individual_goals: { name: [...] } }
  let _employees = [];
  let _contractors = [];
  let _strategicPlan = {};
  let _dirty = false;
  let _selectedPerson = null;  // currently selected employee/contractor for individual goals

  const STATUS_COLORS = {
    on_target:    { bg: '#DCFCE7', color: '#166534', label: 'On Target' },
    below_target: { bg: '#FEF9C3', color: '#854D0E', label: 'Below Target' },
    no_target:    { bg: '#FEE2E2', color: '#991B1B', label: 'No Target Met' },
  };

  // ─── Load ──────────────────────────────────────────────────────────────
  async function load() {
    window.App.showSpinner();
    try {
      const [perfData, employees, contractors, stratPlan] = await Promise.all([
        API.getPerformance(),
        API.getEmployees(),
        API.getContractors(),
        API.getStrategicPlan(),
      ]);
      _data = perfData || {};
      if (!_data.company_goals) _data.company_goals = [];
      if (!_data.individual_goals) _data.individual_goals = {};
      _strategicPlan = stratPlan && Object.keys(stratPlan).length ? stratPlan : {};
      _employees = (employees || []).filter(e => (e.status || 'Active') === 'Active')
        .sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''));
      _contractors = (contractors || []).filter(c => (c.status || 'Active') === 'Active')
        .sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''));
      _dirty = false;
      _updateSaveBtn();
      render();
    } catch (e) {
      window.App.showError('Failed to load performance data: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  // ─── Main Render ────────────────────────────────────────────────────────
  function render() {
    const container = document.getElementById('perfContent');
    if (!container) return;

    let html = '';
    html += _renderCompanyGoalsSection();
    html += _renderIndividualGoalsSection();
    html += _renderEvaluationsSection();
    container.innerHTML = html;
  }

  // ═══════════════════════════════════════════════════════════════════════
  // SECTION 1: Company Goals
  // ═══════════════════════════════════════════════════════════════════════
  function _renderCompanyGoalsSection() {
    const categories = _data.company_goals;
    const allPeople = [..._employees.map(e => e.full_name || ''), ..._contractors.map(c => c.full_name || '')].filter(Boolean);

    let html = `<div class="perf-section">
      <div class="perf-section-header">
        <div>
          <div class="perf-section-title">Company Goals</div>
          <div class="perf-section-desc">Define company-wide objectives with weighted targets</div>
        </div>
        <button class="save-btn" style="font-size:12px;padding:6px 14px" onclick="window.PerformancePage.addCategory()">+ Add Category</button>
      </div>`;

    // Strategic Pillars Summary
    html += _renderStrategicSummary();

    if (!categories.length) {
      html += `<div class="perf-empty">No goal categories defined yet. Click "+ Add Category" to create one.</div>`;
      html += `</div>`;
      return html;
    }

    categories.forEach((cat, ci) => {
      const totalWeight = cat.goals.reduce((s, g) => s + (parseFloat(g.weight) || 0), 0);
      const totalYTD = cat.goals.reduce((s, g) => s + (parseFloat(g.ytd) || 0), 0);
      const totalValue = cat.goals.reduce((s, g) => s + _calcValue(g), 0);

      html += `<div class="perf-category">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
          <input type="text" class="perf-cat-name" value="${_esc(cat.name || '')}" placeholder="Category name..."
            onchange="window.PerformancePage.updateCategory(${ci}, 'name', this.value)" style="font-size:14px;font-weight:700;border:none;border-bottom:1px solid #E5E7EB;padding:4px 0;flex:1;color:#1F2937;background:transparent">
          <div style="font-size:11px;color:#6B7280;white-space:nowrap">Weight Budget:
            <input type="number" value="${cat.weight_budget ?? ''}" step="0.05" min="0" max="1" style="width:50px;font-size:11px;padding:2px 4px;border:1px solid #E5E7EB;border-radius:4px;text-align:center"
              onchange="window.PerformancePage.updateCategory(${ci}, 'weight_budget', parseFloat(this.value))">
          </div>
          <button class="perf-remove-btn" onclick="window.PerformancePage.removeCategory(${ci})" title="Remove category">x</button>
        </div>
        <div style="overflow-x:auto">
        <table class="perf-table">
          <thead>
            <tr>
              <th style="width:30px">#</th>
              <th style="min-width:200px">Description</th>
              <th style="min-width:140px">Responsible</th>
              <th style="width:65px">Weight</th>
              <th style="width:70px">Target</th>
              <th style="width:70px">Below</th>
              <th style="width:70px">Under</th>
              <th style="width:50px">Status</th>
              <th style="width:60px">YTD</th>
              <th style="width:60px">Value</th>
              <th style="width:30px"></th>
            </tr>
          </thead>
          <tbody>`;

      cat.goals.forEach((goal, gi) => {
        const value = _calcValue(goal);
        const status = _getStatus(goal);
        const sc = STATUS_COLORS[status];

        html += `<tr>
          <td style="text-align:center;color:#9CA3AF;font-size:11px">${gi + 1}</td>
          <td><input type="text" class="perf-input" value="${_esc(goal.description || '')}" placeholder="Goal description..."
            onchange="window.PerformancePage.updateGoal(${ci}, ${gi}, 'description', this.value)"></td>
          <td><select class="perf-input" onchange="window.PerformancePage.updateGoal(${ci}, ${gi}, 'responsible', this.value)">
            <option value="">— Unassigned —</option>
            ${allPeople.map(p => `<option value="${_esc(p)}"${goal.responsible === p ? ' selected' : ''}>${p}</option>`).join('')}
          </select></td>
          <td><input type="number" class="perf-input" value="${goal.weight ?? ''}" step="0.01" min="0" max="1" style="text-align:center"
            onchange="window.PerformancePage.updateGoal(${ci}, ${gi}, 'weight', parseFloat(this.value))"></td>
          <td><input type="text" class="perf-input" value="${_esc(goal.target || '')}" style="text-align:center"
            onchange="window.PerformancePage.updateGoal(${ci}, ${gi}, 'target', this.value)"></td>
          <td><input type="text" class="perf-input" value="${_esc(goal.below || '')}" style="text-align:center"
            onchange="window.PerformancePage.updateGoal(${ci}, ${gi}, 'below', this.value)"></td>
          <td><input type="text" class="perf-input" value="${_esc(goal.under || '')}" style="text-align:center"
            onchange="window.PerformancePage.updateGoal(${ci}, ${gi}, 'under', this.value)"></td>
          <td style="text-align:center"><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${sc.bg};border:2px solid ${sc.color}" title="${sc.label}"></span></td>
          <td><input type="number" class="perf-input" value="${goal.ytd ?? ''}" step="0.01" min="0" max="1" style="text-align:center"
            onchange="window.PerformancePage.updateGoal(${ci}, ${gi}, 'ytd', parseFloat(this.value))"></td>
          <td style="text-align:center;font-weight:600;font-size:11px;color:#374151">${value.toFixed(3)}</td>
          <td><button class="perf-remove-btn" onclick="window.PerformancePage.removeGoal(${ci}, ${gi})" title="Remove goal">x</button></td>
        </tr>`;
      });

      // Totals row
      html += `<tr style="background:#F8FAFC;font-weight:700;font-size:11px">
        <td></td>
        <td style="padding:6px 8px;color:#374151">Subtotal</td>
        <td></td>
        <td style="text-align:center;color:${Math.abs(totalWeight - 1) < 0.01 ? '#16A34A' : '#DC2626'}">${totalWeight.toFixed(2)}</td>
        <td colspan="3"></td>
        <td></td>
        <td style="text-align:center;color:#374151">${totalYTD.toFixed(2)}</td>
        <td style="text-align:center;color:#374151">${totalValue.toFixed(3)}</td>
        <td></td>
      </tr>`;

      html += `</tbody></table></div>
        <button class="perf-add-goal-btn" onclick="window.PerformancePage.addGoal(${ci})">+ Add Goal</button>
      </div>`;
    });

    // Grand total + legend
    const grandWeight = categories.reduce((s, c) => s + c.goals.reduce((s2, g) => s2 + (parseFloat(g.weight) || 0), 0), 0);
    const grandValue = categories.reduce((s, c) => s + c.goals.reduce((s2, g) => s2 + _calcValue(g), 0), 0);

    html += `<div style="display:flex;gap:20px;padding:12px 16px;background:#F0F9FF;border-radius:8px;border:1px solid #BAE6FD;margin-top:8px">
      <div style="font-size:12px;font-weight:700;color:#0369A1">Total Weight: <span style="font-size:14px">${grandWeight.toFixed(3)}</span></div>
      <div style="font-size:12px;font-weight:700;color:#0369A1">Total Score: <span style="font-size:14px">${grandValue.toFixed(3)}</span></div>
      <div style="flex:1"></div>
      <div style="display:flex;gap:12px;align-items:center;font-size:10px">
        <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#DCFCE7;border:1.5px solid #166534;margin-right:3px"></span>On Target (90-100%)</span>
        <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#FEF9C3;border:1.5px solid #854D0E;margin-right:3px"></span>Below (50-90%)</span>
        <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#FEE2E2;border:1.5px solid #991B1B;margin-right:3px"></span>No Target (&lt;50%)</span>
      </div>
    </div>`;

    html += `</div>`;
    return html;
  }

  // ─── Strategic Pillars Summary ─────────────────────────────────────────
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

  function _renderStrategicSummary() {
    if (!_strategicPlan || !Object.keys(_strategicPlan).length) {
      return `<div style="background:#FAFAFA;border:1px solid #E5E7EB;border-radius:10px;padding:16px;margin-bottom:20px">
        <div style="font-size:12px;font-weight:700;color:#6B7280;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:6px">Strategic Pillars</div>
        <div style="font-size:12px;color:#9CA3AF">No strategic plan data available. Configure pillars in the Strategic Planning section.</div>
      </div>`;
    }

    // Use current year or first available
    const year = _strategicPlan['2026'] ? '2026' : Object.keys(_strategicPlan).sort()[0];
    const yearData = _strategicPlan[year] || {};

    let html = `<div style="background:#FAFAFA;border:1px solid #E5E7EB;border-radius:10px;padding:16px;margin-bottom:20px">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
        <div style="display:flex;align-items:center;gap:8px">
          <div style="font-size:12px;font-weight:700;color:#374151;text-transform:uppercase;letter-spacing:0.5px">Strategic Pillars — ${year}</div>
          <span style="background:#1D4ED8;color:#fff;font-size:9px;font-weight:700;padding:2px 8px;border-radius:10px">30% of Overall Score</span>
        </div>
        <button onclick="window.App.navigate('strategic')" style="font-size:10px;color:#2E75B6;background:none;border:none;cursor:pointer;font-weight:600;text-decoration:underline">View Full Plan →</button>
      </div>
      <div style="display:grid;grid-template-columns:repeat(4, 1fr);gap:8px">`;

    PILLARS.forEach(pillar => {
      const pd = yearData[pillar.id] || {};
      const weight = parseFloat(pd.weight) || 0;
      const metrics = pd.metrics || [];
      const completed = metrics.filter(m => m.status === 'completed').length;
      const inProgress = metrics.filter(m => m.status === 'in_progress').length;
      const total = metrics.length;
      const pct = total ? Math.round(completed / total * 100) : 0;
      const initiatives = (pd.initiatives || []).length;

      html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:8px;padding:10px 12px;border-left:3px solid ${pillar.color}">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:6px">
          <span style="font-size:14px">${pillar.icon}</span>
          <span style="font-size:11px;font-weight:700;color:#1F2937;line-height:1.2">${pillar.name}</span>
        </div>
        <div style="display:flex;gap:8px;align-items:center;margin-bottom:4px">
          <span style="font-size:18px;font-weight:800;color:${pillar.color}">${weight}%</span>
          <div style="flex:1">
            <div style="background:#E5E7EB;border-radius:3px;height:4px;overflow:hidden">
              <div style="display:flex;height:100%">
                <div style="background:#16A34A;width:${total ? completed/total*100 : 0}%"></div>
                <div style="background:#F59E0B;width:${total ? inProgress/total*100 : 0}%"></div>
              </div>
            </div>
          </div>
        </div>
        <div style="font-size:9px;color:#6B7280">${initiatives} initiatives · ${completed}/${total} metrics complete</div>
      </div>`;
    });

    html += `</div></div>`;
    return html;
  }

  // ═══════════════════════════════════════════════════════════════════════
  // SECTION 2: Individual Goals — Workflow with Supervisor Approval
  // ═══════════════════════════════════════════════════════════════════════

  function _supName(supId) {
    if (!supId) return '(None)';
    const s = _employees.find(e => e.id === supId);
    return s ? (s.full_name || s.name || supId) : supId.substring(0, 8) + '...';
  }

  let _indTab = 'list'; // list | detail | approvals

  function _renderIndividualGoalsSection() {
    const allPeople = _employees.map(e => ({
      name: e.full_name || '', dept: Array.isArray(e.department) ? e.department.join(', ') : (e.department || ''), departments: Array.isArray(e.department) ? e.department : (e.department ? [e.department] : []),
      supervisor: _supName(e.supervisor), supervisor_id: e.supervisor || '',
      position: e.position || e.title || '', entity: e.entity || '',
    })).filter(p => p.name);

    // Count pending
    let pendingApprovals = 0, pendingRatings = 0;
    allPeople.forEach(p => {
      (((_data.individual_goals || {})[p.name]) || []).forEach(g => {
        if (g.workflow === 'submitted') pendingApprovals++;
        if (g.workflow === 'rated') pendingRatings++;
      });
    });

    let html = `<div class="perf-section" style="margin-top:32px">`;

    // Tabs: Employee List | Approval Queue
    const tabs = [
      { id: 'list', label: 'Employee Goals', icon: '👥' },
      { id: 'approvals', label: `Approval Queue${pendingApprovals ? ' ('+pendingApprovals+')' : ''}`, icon: '✅' },
    ];
    html += `<div style="display:flex;gap:4px;margin-bottom:20px;border-bottom:2px solid #E5E7EB;padding-bottom:0">`;
    tabs.forEach(t => {
      const a = _indTab === t.id || (_indTab === 'detail' && t.id === 'list');
      html += `<button onclick="window.PerformancePage.setIndTab('${t.id}')"
        style="display:flex;align-items:center;gap:6px;padding:10px 20px;border:none;border-bottom:3px solid ${a?'#2563EB':'transparent'};background:${a?'#EFF6FF':'transparent'};cursor:pointer;font-family:inherit;font-size:13px;font-weight:${a?'700':'500'};color:${a?'#2563EB':'#6B7280'};margin-bottom:-2px;border-radius:8px 8px 0 0">
        <span>${t.icon}</span> ${t.label}</button>`;
    });
    html += `</div>`;

    if (_indTab === 'detail' && _selectedPerson) {
      html += _renderPersonGoals(_selectedPerson);
    } else if (_indTab === 'approvals') {
      html += _renderGoalApprovals(allPeople);
    } else {
      html += _renderEmployeeList(allPeople);
    }

    html += `</div>`;
    return html;
  }

  function setIndTab(t) { _indTab = t; if (t !== 'detail') _selectedPerson = null; render(); }

  function _renderEmployeeList(allPeople) {
    const policies = _data.individual_goals || {};
    let html = `<div style="font-size:14px;font-weight:700;margin-bottom:16px">${allPeople.length} Employees — Click to manage goals</div>`;
    allPeople.forEach(p => {
      const goals = policies[p.name] || [];
      const total = goals.length;
      const approved = goals.filter(g => g.workflow === 'approved' || g.workflow === 'rated' || g.workflow === 'signed').length;
      const pending = goals.filter(g => g.workflow === 'submitted').length;
      const draft = goals.filter(g => !g.workflow || g.workflow === 'draft').length;
      const hasRatings = goals.some(g => g.rating);
      const nameEsc = p.name.replace(/'/g, "\\'");

      html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:8px;padding:14px 18px;margin-bottom:8px;cursor:pointer;transition:border-color 0.15s" onclick="window.PerformancePage.selectPerson('${nameEsc}')" onmouseover="this.style.borderColor='#2563EB'" onmouseout="this.style.borderColor='#E5E7EB'">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <div>
            <span style="font-size:13px;font-weight:700;color:#1E293B">${p.name}</span>
            <span style="font-size:10px;color:#6B7280;margin-left:8px">${p.position}${p.dept ? ' · ' + p.dept : ''}</span>
            <div style="font-size:10px;color:#6B7280;margin-top:2px">Supervisor: <span style="font-weight:600;color:#2563EB">${p.supervisor}</span></div>
          </div>
          <div style="display:flex;gap:10px;align-items:center">
            ${total ? `<span style="font-size:11px;color:#374151;font-weight:600">${total} goals</span>` : '<span style="font-size:11px;color:#9CA3AF">No goals</span>'}
            ${approved ? `<span style="background:#DCFCE7;color:#166534;font-size:10px;font-weight:600;padding:2px 8px;border-radius:8px">${approved} approved</span>` : ''}
            ${pending ? `<span style="background:#FEF3C7;color:#D97706;font-size:10px;font-weight:600;padding:2px 8px;border-radius:8px">${pending} pending</span>` : ''}
            ${draft ? `<span style="background:#F3F4F6;color:#6B7280;font-size:10px;font-weight:600;padding:2px 8px;border-radius:8px">${draft} draft</span>` : ''}
            ${hasRatings ? `<span style="font-size:10px;font-weight:600;color:#16A34A">${goals.filter(g=>g.rating==='on_target').length} On Target</span>` : ''}
          </div>
        </div>
      </div>`;
    });
    return html;
  }

  function _renderGoalApprovals(allPeople) {
    // Group pending goals by supervisor
    const bySup = {};
    allPeople.forEach(p => {
      const goals = ((_data.individual_goals || {})[p.name]) || [];
      goals.forEach((g, gi) => {
        if (g.workflow === 'submitted' || g.workflow === 'rated') {
          const key = p.supervisor_id || '__none__';
          if (!bySup[key]) bySup[key] = { name: p.supervisor, items: [] };
          bySup[key].items.push({ emp: p, goal: g, goalIdx: gi });
        }
      });
    });

    const keys = Object.keys(bySup).sort((a, b) => bySup[b].items.length - bySup[a].items.length);
    const total = keys.reduce((s, k) => s + bySup[k].items.length, 0);

    let html = `<div style="font-size:14px;font-weight:700;margin-bottom:16px">${total} Pending Item${total !== 1 ? 's' : ''}</div>`;
    if (!total) return html + `<div style="text-align:center;padding:40px;color:#16A34A;font-size:14px;font-weight:600">All goals have been processed</div>`;

    keys.forEach(key => {
      const sup = bySup[key];
      html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:10px;padding:18px 20px;margin-bottom:16px;border-left:4px solid #2563EB">
        <div style="font-size:13px;font-weight:700;color:#1E293B;margin-bottom:12px">Supervisor: ${sup.name} <span style="font-size:11px;color:#6B7280;font-weight:400">(${sup.items.length} pending)</span></div>`;
      html += `<table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr style="border-bottom:2px solid #E5E7EB">
        <th style="text-align:left;padding:6px">Employee</th><th style="text-align:left;padding:6px">Goal</th><th style="text-align:center;padding:6px">Weight</th><th style="text-align:center;padding:6px">Status</th><th style="text-align:center;padding:6px;min-width:150px">Action</th>
      </tr></thead><tbody>`;

      sup.items.forEach(item => {
        const wf = item.goal.workflow;
        const nameEsc = item.emp.name.replace(/'/g, "\\'");
        html += `<tr style="border-bottom:1px solid #F3F4F6">
          <td style="padding:8px 6px;font-weight:600">${item.emp.name}<div style="font-size:10px;color:#6B7280">${item.emp.dept}</div></td>
          <td style="padding:8px 6px">${item.goal.description || '—'}</td>
          <td style="text-align:center;padding:8px 6px">${item.goal.weight || 0}</td>
          <td style="text-align:center;padding:8px 6px"><span style="padding:2px 8px;border-radius:8px;font-size:9px;font-weight:600;background:${wf==='submitted'?'#FEF3C7':'#DBEAFE'};color:${wf==='submitted'?'#D97706':'#2563EB'}">${wf === 'submitted' ? 'Pending Approval' : 'Rated — Pending Sign'}</span></td>
          <td style="text-align:center;padding:8px 6px">
            ${wf === 'submitted' ? `<button onclick="window.PerformancePage.approveGoal('${nameEsc}',${item.goalIdx})" style="padding:4px 12px;background:#16A34A;color:#fff;border:none;border-radius:4px;font-size:11px;font-weight:600;cursor:pointer;margin-right:4px">Approve</button><button onclick="window.PerformancePage.rejectGoal('${nameEsc}',${item.goalIdx})" style="padding:4px 12px;background:#DC2626;color:#fff;border:none;border-radius:4px;font-size:11px;font-weight:600;cursor:pointer">Reject</button>` : `<span style="font-size:10px;color:#6B7280">Awaiting employee sign-off</span>`}
          </td>
        </tr>`;
      });
      html += `</tbody></table></div>`;
    });
    return html;
  }

  // Goal categories used in logistics industry (Balanced Scorecard)
  const GOAL_CATEGORIES = [
    { id: 'operational',  label: 'Operational Excellence',   icon: '⚙️', color: '#2563EB', examples: 'On-time delivery, throughput, accuracy, cycle time' },
    { id: 'financial',    label: 'Financial Performance',    icon: '💰', color: '#16A34A', examples: 'Revenue growth, cost reduction, margin improvement' },
    { id: 'customer',     label: 'Customer Satisfaction',    icon: '🤝', color: '#D97706', examples: 'NPS score, retention, complaints, SLA compliance' },
    { id: 'people',       label: 'People & Development',    icon: '👥', color: '#7C3AED', examples: 'Training, certifications, team engagement, mentoring' },
    { id: 'safety',       label: 'Safety & Compliance',     icon: '🛡️', color: '#DC2626', examples: 'Incident rate, audit scores, compliance adherence' },
    { id: 'innovation',   label: 'Innovation & Process',    icon: '💡', color: '#0891B2', examples: 'Process improvements, automation, technology adoption' },
  ];

  function _renderPersonGoals(personName) {
    if (!_data.individual_goals) _data.individual_goals = {};
    const goals = _data.individual_goals[personName] || [];
    const person = _employees.find(e => e.full_name === personName);
    const personDepts = person ? (Array.isArray(person.department) ? person.department : (person.department ? [person.department] : [])) : [];
    const dept = personDepts.join(', ');
    const sup = person ? _supName(person.supervisor) : '(None)';
    const position = person ? (person.position || person.title || '') : '';
    const nameEsc = personName.replace(/'/g, "\\'");

    // Department goals from company goals
    const deptGoals = [];
    (_data.company_goals || []).forEach(cat => {
      (cat.goals || []).forEach(g => {
        if (personDepts.includes(g.department) || g.responsible === personName) deptGoals.push({ category: cat.name, ...g });
      });
    });

    // Strategic initiatives + paired metrics assigned to this department(s)
    const deptPillars = [];
    const year = _strategicPlan['2026'] ? '2026' : Object.keys(_strategicPlan).sort()[0];
    if (year && personDepts.length) {
      const yearData = _strategicPlan[year] || {};
      PILLARS.forEach(pillar => {
        const pd = yearData[pillar.id] || {};
        const allInits = pd.initiatives || [];
        const allMetrics = pd.metrics || [];
        // Find which initiative indices match any of this employee's departments
        const matchedInits = [];
        const matchedMetrics = [];
        allInits.forEach((init, idx) => {
          const initDept = typeof init === 'string' ? '' : (init.department || '');
          if (personDepts.includes(initDept)) {
            const initText = typeof init === 'string' ? init : (init.text || '');
            matchedInits.push(initText);
            // Pair with metric at same index if exists
            if (allMetrics[idx]) matchedMetrics.push(allMetrics[idx]);
          }
        });
        if (matchedInits.length) {
          deptPillars.push({ pillar: pillar.name, id: pillar.id, icon: pillar.icon, color: pillar.color, initiatives: matchedInits, metrics: matchedMetrics });
        }
      });
    }

    // Aggregate stats
    const approved = goals.filter(g => g.workflow === 'approved' || g.workflow === 'signed').length;
    const pending = goals.filter(g => g.workflow === 'submitted').length;
    const rated = goals.filter(g => g.workflow === 'rated').length;
    const draft = goals.filter(g => !g.workflow || g.workflow === 'draft').length;
    const onTargetCount = goals.filter(g => g.rating === 'on_target').length;
    const belowCount = goals.filter(g => g.rating === 'below_target').length;
    const noTargetCount = goals.filter(g => g.rating === 'no_target').length;
    const totalWeight = goals.reduce((s, g) => s + (parseFloat(g.weight) || 0), 0);
    const totalValue = goals.reduce((s, g) => s + _calcValue(g), 0);
    const indProgress = goals.length ? Math.round(goals.reduce((s, g) => s + (parseFloat(g.ytd) || 0), 0) / goals.length * 100) : 0;

    // Strategic plan overall rating (weighted avg of pillar metric completion %)
    const spYear = _strategicPlan['2026'] ? '2026' : (_strategicPlan ? Object.keys(_strategicPlan).sort()[0] : null);
    const spData = spYear ? (_strategicPlan[spYear] || {}) : {};
    let spTotalWeight = 0, spWeightedSum = 0;
    PILLARS.forEach(p => {
      const pd = spData[p.id] || {};
      const w = parseFloat(pd.weight) || 0;
      const metrics = pd.metrics || [];
      const total = metrics.length;
      const completed = metrics.filter(m => m.status === 'completed').length;
      const pct = total ? (completed / total * 100) : 0;
      spTotalWeight += w;
      spWeightedSum += w * pct;
    });
    const strategicRating = spTotalWeight ? Math.round(spWeightedSum / spTotalWeight) : 0;
    const overallProgress = Math.round(strategicRating * 0.30 + indProgress * 0.70);

    let html = `<div style="margin-top:16px">`;
    html += `<button onclick="window.PerformancePage.selectPerson(null)" style="padding:6px 14px;background:#F3F4F6;border:1px solid #E5E7EB;border-radius:6px;font-size:12px;cursor:pointer;margin-bottom:16px">← Back to Employee List</button>`;

    // Employee profile header
    html += `<div style="background:linear-gradient(135deg,#1B3A5C 0%,#2E75B6 100%);border-radius:12px;padding:20px 24px;margin-bottom:16px;color:#fff">
      <div style="display:flex;justify-content:space-between;align-items:flex-start">
        <div>
          <div style="font-size:20px;font-weight:800">${personName}</div>
          <div style="font-size:12px;opacity:0.8;margin-top:4px">${position}${dept ? ' · ' + dept : ''}</div>
          <div style="font-size:11px;opacity:0.7;margin-top:2px">Supervisor: ${sup}</div>
        </div>
        <div style="text-align:right">
          <div style="font-size:32px;font-weight:800">${overallProgress}%</div>
          <div style="font-size:10px;opacity:0.7">Overall Progress</div>
          <div style="font-size:9px;opacity:0.6;margin-top:2px">Strategic ${strategicRating}% x 30% + Individual ${indProgress}% x 70%</div>
          ${goals.some(g => g.rating) ? `<div style="font-size:12px;margin-top:4px">${goals.filter(g=>g.rating==='on_target').length} On Target · ${goals.filter(g=>g.rating==='below_target').length} Below · ${goals.filter(g=>g.rating==='no_target').length} No Target</div>` : ''}
        </div>
      </div>
      <div style="display:flex;gap:12px;margin-top:14px">
        <div style="background:rgba(255,255,255,0.15);border-radius:8px;padding:6px 12px;font-size:11px"><span style="font-weight:700">${goals.length}</span> Goals</div>
        <div style="background:rgba(255,255,255,0.15);border-radius:8px;padding:6px 12px;font-size:11px"><span style="font-weight:700">${approved}</span> Approved</div>
        <div style="background:rgba(255,255,255,0.15);border-radius:8px;padding:6px 12px;font-size:11px"><span style="font-weight:700">${pending}</span> Pending</div>
        <div style="background:rgba(255,255,255,0.15);border-radius:8px;padding:6px 12px;font-size:11px"><span style="font-weight:700">${draft}</span> Draft</div>
        <div style="background:rgba(255,255,255,0.15);border-radius:8px;padding:6px 12px;font-size:11px">Weight: <span style="font-weight:700">${Math.round(totalWeight)}</span>%</div>
      </div>
    </div>`;

    // Department Initiatives + Key Metrics + Company Goals
    if (dept && (deptPillars.length || deptGoals.length)) {
      html += `<div style="background:#EFF6FF;border:1px solid #BFDBFE;border-radius:10px;padding:16px 20px;margin-bottom:16px">
        <div style="font-size:13px;font-weight:700;color:#1D4ED8;margin-bottom:4px">📋 ${dept} Department — Initiatives, Key Metrics & Goals</div>
        <div style="font-size:10px;color:#6B7280;margin-bottom:12px">Align your individual goals below with these department objectives</div>`;

      // Strategic Pillars with initiatives + paired metrics
      if (deptPillars.length) {
        deptPillars.forEach(p => {
          if (!p.initiatives.length) return;
          html += `<div style="background:#fff;border:1px solid #BFDBFE;border-left:4px solid ${p.color};border-radius:8px;padding:12px 16px;margin-bottom:10px">
            <div style="display:flex;align-items:center;gap:6px;margin-bottom:8px">
              <span style="font-size:16px">${p.icon}</span>
              <span style="font-size:12px;font-weight:700;color:${p.color}">${p.pillar}</span>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
              <div>
                <div style="font-size:9px;font-weight:700;color:#1D4ED8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">Initiatives</div>`;
          p.initiatives.forEach(init => {
            html += `<div style="display:flex;align-items:flex-start;gap:6px;padding:3px 0;font-size:11px">
              <span style="color:${p.color};margin-top:2px">•</span>
              <span style="color:#374151">${init}</span>
            </div>`;
          });
          html += `</div><div>
                <div style="font-size:9px;font-weight:700;color:#1D4ED8;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">Key Metrics</div>`;
          if (p.metrics.length) {
            p.metrics.forEach(m => {
              const stColor = m.status === 'completed' ? '#16A34A' : m.status === 'in_progress' ? '#D97706' : '#9CA3AF';
              const stLabel = m.status === 'completed' ? '✓' : m.status === 'in_progress' ? '◐' : '○';
              html += `<div style="display:flex;align-items:center;gap:6px;padding:3px 0;font-size:11px">
                <span style="color:${stColor};font-weight:700;min-width:12px">${stLabel}</span>
                <span style="color:#374151;flex:1">${m.name}</span>
                <span style="color:#6B7280;font-size:10px">${m.target || ''}</span>
              </div>`;
            });
          } else {
            html += `<div style="font-size:10px;color:#9CA3AF;font-style:italic">No metrics defined</div>`;
          }
          html += `</div></div></div>`;
        });
      }

      // Company goals assigned to this department
      if (deptGoals.length) {
        html += `<div style="margin-top:10px">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
            <div style="font-size:10px;font-weight:700;color:#1D4ED8;text-transform:uppercase;letter-spacing:0.5px">Company Goals for ${dept}</div>
            <span style="background:#1D4ED8;color:#fff;font-size:9px;font-weight:700;padding:2px 8px;border-radius:10px">30% of Overall Score</span>
          </div>`;
        deptGoals.forEach(g => {
          html += `<div style="display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid #BFDBFE20;font-size:11px">
            <span style="color:#2563EB;font-weight:600;min-width:140px">${g.category || ''}</span>
            <span style="color:#374151;flex:1">${g.description || ''}</span>
            <span style="color:#6B7280;min-width:80px">Target: ${g.target || '—'}</span>
            <span style="color:#6B7280;min-width:50px">Wt: ${g.weight || 0}%</span>
          </div>`;
        });
        html += `</div>`;
      }

      html += `</div>`;
    } else if (dept) {
      html += `<div style="background:#F9FAFB;border:1px solid #E5E7EB;border-radius:10px;padding:14px 18px;margin-bottom:16px">
        <div style="font-size:12px;color:#6B7280"><span style="font-weight:700">${dept}</span> department — No strategic initiatives assigned yet. Assign department to initiatives in <span style="color:#2563EB;cursor:pointer;text-decoration:underline" onclick="window.App.navigate('strategic')">Strategic Planning</span>.</div>
      </div>`;
    }

    // Action bar
    html += `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
      <div style="display:flex;align-items:center;gap:10px">
        <div style="font-size:16px;font-weight:800;color:#1E293B">Goals & Objectives</div>
        <span style="background:#2563EB;color:#fff;font-size:9px;font-weight:700;padding:2px 8px;border-radius:10px">70% of Overall Score</span>
      </div>
      <div style="display:flex;gap:8px">
        <button onclick="window.PerformancePage.addIndividualGoal('${nameEsc}')" style="padding:8px 16px;background:#2563EB;color:#fff;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer">+ Add Goal</button>
        ${draft > 0 ? `<button onclick="window.PerformancePage.submitGoals('${nameEsc}')" style="padding:8px 16px;background:#16A34A;color:#fff;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer">Submit ${draft} Goal${draft>1?'s':''} for Approval</button>` : ''}
      </div>
    </div>`;

    if (!goals.length) {
      html += `<div style="text-align:center;padding:40px;color:#9CA3AF">
        <div style="font-size:40px;margin-bottom:8px">🎯</div>
        <div style="font-size:14px;font-weight:600;margin-bottom:4px">No goals defined yet</div>
        <div style="font-size:12px">Click "+ Add Goal" to create SMART goals aligned with department objectives</div>
      </div></div>`;
      return html;
    }

    // Render each goal as a card
    const wfColors = { draft:'#9CA3AF', submitted:'#D97706', approved:'#16A34A', rated:'#2563EB', signed:'#7C3AED' };
    const wfLabels = { draft:'Draft', submitted:'Pending Approval', approved:'Approved', rated:'Rated', signed:'Completed' };
    const wfIcons = { draft:'📝', submitted:'⏳', approved:'✅', rated:'⭐', signed:'🏆' };

    goals.forEach((goal, gi) => {
      const wf = goal.workflow || 'draft';
      const isDraft = wf === 'draft';
      const value = _calcValue(goal);
      const cat = GOAL_CATEGORIES.find(c => c.id === goal.category) || GOAL_CATEGORIES[0];
      const progress = parseFloat(goal.ytd) || 0;
      const progressPct = Math.round(progress * 100);

      html += `<div style="background:#fff;border:1px solid #E5E7EB;border-left:4px solid ${wfColors[wf]};border-radius:10px;padding:16px 20px;margin-bottom:12px">`;

      // Goal header
      html += `<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:12px">
        <div style="flex:1">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
            <span style="font-size:16px">${wfIcons[wf]}</span>
            <span style="padding:2px 10px;border-radius:8px;font-size:10px;font-weight:600;background:${wfColors[wf]}15;color:${wfColors[wf]};border:1px solid ${wfColors[wf]}30">${wfLabels[wf]}</span>
            <select onchange="window.PerformancePage.updateIndGoal('${nameEsc}',${gi},'category',this.value)" style="padding:2px 8px;border:1px solid #E5E7EB;border-radius:6px;font-size:10px;font-weight:600;color:${cat.color}">
              ${GOAL_CATEGORIES.map(c => `<option value="${c.id}" ${(goal.category||'operational')===c.id?'selected':''}>${c.icon} ${c.label}</option>`).join('')}
            </select>
            ${goal.rating === 'on_target' ? `<span style="font-size:10px;color:#16A34A;font-weight:700;background:#DCFCE7;padding:2px 8px;border-radius:6px">On Target</span>` : goal.rating === 'below_target' ? `<span style="font-size:10px;color:#D97706;font-weight:700;background:#FEF3C7;padding:2px 8px;border-radius:6px">Below Target</span>` : goal.rating === 'no_target' ? `<span style="font-size:10px;color:#DC2626;font-weight:700;background:#FEE2E2;padding:2px 8px;border-radius:6px">No Target Met</span>` : ''}
          </div>
          <input type="text" value="${_esc(goal.description||'')}" placeholder="Describe this SMART goal — be Specific, Measurable, Achievable, Relevant, Time-bound..."
            onchange="window.PerformancePage.updateIndGoal('${nameEsc}',${gi},'description',this.value)"
            style="width:100%;padding:8px 12px;border:1px solid #E5E7EB;border-radius:6px;font-size:13px;font-weight:600;color:#1E293B;background:#fff">
        </div>
        <button onclick="window.PerformancePage.removeIndGoal('${nameEsc}',${gi})" style="background:none;border:none;color:#DC2626;cursor:pointer;font-size:14px;margin-left:8px" title="Delete goal">✕</button>
      </div>`;

      // SMART fields grid
      html += `<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-bottom:12px">`;
      [
        { key: 'kpi', label: 'KPI / Metric', placeholder: 'e.g., On-Time Delivery %' },
        { key: 'target', label: 'Target (On Target)', placeholder: 'e.g., ≥98%' },
        { key: 'below', label: 'Below Target', placeholder: 'e.g., 95-97%' },
        { key: 'under', label: 'Under Target', placeholder: 'e.g., <95%' },
        { key: 'due_date', label: 'Due Date', placeholder: '', type: 'date' },
      ].forEach(f => {
        html += `<div><label style="font-size:9px;color:#6B7280;text-transform:uppercase;display:block;margin-bottom:2px">${f.label}</label>
          <input type="${f.type||'text'}" value="${_esc(goal[f.key]||'')}" placeholder="${f.placeholder}"
            onchange="window.PerformancePage.updateIndGoal('${nameEsc}',${gi},'${f.key}',this.value)"
            style="width:100%;padding:4px 8px;border:1px solid #E5E7EB;border-radius:4px;font-size:11px"></div>`;
      });
      html += `</div>`;

      // Progress + Weight row
      html += `<div style="display:flex;gap:16px;align-items:center;margin-bottom:10px">
        <div style="flex:1">
          <div style="display:flex;justify-content:space-between;font-size:10px;color:#6B7280;margin-bottom:3px"><span>Progress</span><span>${progressPct}%</span></div>
          <div style="background:#F3F4F6;border-radius:4px;height:8px;overflow:hidden">
            <div style="width:${progressPct}%;height:100%;background:${progressPct>=90?'#16A34A':progressPct>=60?'#D97706':'#DC2626'};border-radius:4px;transition:width 0.3s"></div>
          </div>
        </div>
        <div style="min-width:100px">
          <label style="font-size:9px;color:#6B7280;text-transform:uppercase;display:block;margin-bottom:2px">Weight (%)</label>
          <input type="number" value="${goal.weight??''}" step="5" min="0" max="100"             onchange="window.PerformancePage.updateIndGoal('${nameEsc}',${gi},'weight',parseFloat(this.value))"
            style="width:100%;padding:4px 8px;border:1px solid #E5E7EB;border-radius:4px;font-size:12px;font-weight:600;text-align:center">
        </div>
        <div style="min-width:80px">
          <label style="font-size:9px;color:#6B7280;text-transform:uppercase;display:block;margin-bottom:2px">Progress (%)</label>
          <div style="display:flex;align-items:center;gap:2px">
            <input type="number" value="${goal.ytd != null ? Math.round(goal.ytd * 100) : ''}" step="5" min="0" max="100"
              onchange="window.PerformancePage.updateIndGoal('${nameEsc}',${gi},'ytd',parseFloat(this.value)/100)"
              style="width:100%;padding:4px 8px;border:1px solid #E5E7EB;border-radius:4px;font-size:12px;font-weight:600;text-align:center">
            <span style="font-size:9px;color:#6B7280">%</span>
          </div>
        </div>
        <div style="min-width:60px;text-align:center">
          <label style="font-size:9px;color:#6B7280;text-transform:uppercase;display:block;margin-bottom:2px">Value</label>
          <div style="font-size:14px;font-weight:800;color:#1E293B">${(value * 100).toFixed(1)}%</div>
        </div>
      </div>`;

      // Self-assessment + Milestones
      html += `<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:10px">
        <div>
          <label style="font-size:9px;color:#6B7280;text-transform:uppercase;display:block;margin-bottom:2px">Self-Assessment / Comments</label>
          <textarea rows="2" onchange="window.PerformancePage.updateIndGoal('${nameEsc}',${gi},'self_assessment',this.value)"
            placeholder="Employee self-evaluation of progress and achievements..."
            style="width:100%;padding:6px 8px;border:1px solid #E5E7EB;border-radius:4px;font-size:11px;font-family:inherit;resize:vertical">${_esc(goal.self_assessment||'')}</textarea>
        </div>
        <div>
          <label style="font-size:9px;color:#6B7280;text-transform:uppercase;display:block;margin-bottom:2px">Supervisor Comments</label>
          <textarea rows="2" onchange="window.PerformancePage.updateIndGoal('${nameEsc}',${gi},'supervisor_comments',this.value)"
            placeholder="Supervisor feedback and observations..."
            style="width:100%;padding:6px 8px;border:1px solid #E5E7EB;border-radius:4px;font-size:11px;font-family:inherit;resize:vertical">${_esc(goal.supervisor_comments||'')}</textarea>
        </div>
      </div>`;

      // Workflow actions + signatures
      html += `<div style="display:flex;justify-content:space-between;align-items:center;padding-top:10px;border-top:1px solid #F3F4F6">
        <div style="display:flex;gap:8px;align-items:center">`;

      // Supervisor actions for submitted goals
      if (wf === 'submitted') {
        html += `<button onclick="window.PerformancePage.approveGoal('${nameEsc}',${gi})" style="padding:4px 12px;background:#16A34A;color:#fff;border:none;border-radius:4px;font-size:11px;font-weight:600;cursor:pointer">Approve</button>
          <button onclick="window.PerformancePage.rejectGoal('${nameEsc}',${gi})" style="padding:4px 12px;background:#DC2626;color:#fff;border:none;border-radius:4px;font-size:11px;font-weight:600;cursor:pointer">Send Back</button>`;
      }

      // Rating for approved goals
      if (wf === 'approved' || wf === 'rated' || wf === 'signed') {
        html += `<span style="font-size:10px;color:#6B7280;margin-right:4px">Rating:</span>
          <select onchange="window.PerformancePage.rateGoal('${nameEsc}',${gi},this.value)" style="padding:3px 8px;border:1px solid #E5E7EB;border-radius:4px;font-size:10px;font-weight:600;color:${goal.rating==='on_target'?'#16A34A':goal.rating==='below_target'?'#D97706':goal.rating==='no_target'?'#DC2626':'#6B7280'}">
            <option value="">Select rating...</option>
            <option value="on_target" ${goal.rating==='on_target'?'selected':''}>On Target (90-100%)</option>
            <option value="below_target" ${goal.rating==='below_target'?'selected':''}>Below Target (50-90%)</option>
            <option value="no_target" ${goal.rating==='no_target'?'selected':''}>No Target Met (&lt;50%)</option>
          </select>`;
      }

      // Employee sign-off for rated goals
      if (wf === 'rated' && !goal.employee_signed) {
        html += `<button onclick="window.PerformancePage.signGoal('${nameEsc}',${gi},'employee')" style="padding:4px 12px;background:#7C3AED;color:#fff;border:none;border-radius:4px;font-size:11px;font-weight:600;cursor:pointer;margin-left:8px">Employee Sign-Off</button>`;
      }

      html += `</div><div style="display:flex;gap:8px;align-items:center;font-size:10px">`;

      // Signature status
      if (goal.employee_signed) html += `<span style="color:#16A34A;font-weight:600" title="${goal.employee_signed_at||''}">✓ Employee Signed</span>`;
      if (goal.supervisor_signed) html += `<span style="color:#2563EB;font-weight:600" title="${goal.supervisor_signed_at||''}">✓ Supervisor Signed</span>`;
      if (wf === 'signed') html += `<span style="background:#7C3AED;color:#fff;padding:2px 8px;border-radius:4px;font-weight:600">🏆 Complete</span>`;

      html += `</div></div></div>`;
    });

    // Score summary card
    const scorePercent = totalValue * 100;
    const overallStatus = scorePercent >= 90 ? 'on_target' : scorePercent >= 50 ? 'below_target' : 'no_target';
    const osc = STATUS_COLORS[overallStatus];
    html += `<div style="background:${osc.bg};border:1px solid ${osc.color}30;border-radius:10px;padding:16px 20px;margin-top:16px;display:flex;justify-content:space-between;align-items:center">
      <div>
        <div style="font-size:14px;font-weight:800;color:${osc.color}">Overall Score: ${totalValue.toFixed(3)} (${scorePercent.toFixed(1)}%)</div>
        <div style="font-size:11px;color:${osc.color};margin-top:2px">${osc.label} · Weight Total: ${Math.round(totalWeight)}% / 100% · ${goals.length} goals</div>
      </div>
      <div style="display:flex;gap:8px">`;

    // Category breakdown
    GOAL_CATEGORIES.forEach(cat => {
      const catGoals = goals.filter(g => (g.category || 'operational') === cat.id);
      if (!catGoals.length) return;
      const catAvg = catGoals.reduce((s, g) => s + (parseFloat(g.ytd) || 0), 0) / catGoals.length;
      html += `<div style="text-align:center;min-width:60px"><div style="font-size:14px">${cat.icon}</div><div style="font-size:9px;color:#6B7280">${catGoals.length} goals</div><div style="font-size:10px;font-weight:700;color:${cat.color}">${Math.round(catAvg * 100)}%</div></div>`;
    });

    html += `</div></div>`;

    html += `</div>`;
    return html;
  }

  // ─── Person selection ───────────────────────────────────────────────────
  function selectPerson(name) {
    _selectedPerson = name;
    _indTab = name ? 'detail' : 'list';
    render();
  }

  // ─── Company Goal CRUD ──────────────────────────────────────────────────
  function addCategory() {
    _data.company_goals.push({ name: '', weight_budget: 0, goals: [] });
    _markDirty();
    render();
  }

  function removeCategory(ci) {
    _data.company_goals.splice(ci, 1);
    _markDirty();
    render();
  }

  function updateCategory(ci, field, value) {
    _data.company_goals[ci][field] = value;
    _markDirty();
  }

  function addGoal(ci) {
    _data.company_goals[ci].goals.push({
      description: '', responsible: '', weight: 0,
      target: '', below: '', under: '', ytd: 0,
    });
    _markDirty();
    render();
  }

  function removeGoal(ci, gi) {
    _data.company_goals[ci].goals.splice(gi, 1);
    _markDirty();
    render();
  }

  function updateGoal(ci, gi, field, value) {
    _data.company_goals[ci].goals[gi][field] = value;
    _markDirty();
    if (field === 'weight' || field === 'ytd' || field === 'responsible') {
      render();
    }
  }

  // ─── Individual Goal CRUD ──────────────────────────────────────────────
  function addIndividualGoal(personName) {
    if (!_data.individual_goals[personName]) _data.individual_goals[personName] = [];
    // Auto-assign department from employee file
    const person = _employees.find(e => e.full_name === personName);
    const personDepts2 = person ? (Array.isArray(person.department) ? person.department : (person.department ? [person.department] : [])) : [];
    _data.individual_goals[personName].push({
      description: '', category: 'operational', kpi: '',
      department: personDepts2[0] || '',
      weight: 0, target: '', below: '', under: '',
      due_date: '', ytd: 0,
      self_assessment: '', supervisor_comments: '',
      workflow: 'draft', rating: 0,
      employee_signed: false, supervisor_signed: false,
    });
    _markDirty();
    render();
  }

  function removeIndGoal(personName, gi) {
    if (!confirm('Delete this goal? This cannot be undone.')) return;
    _data.individual_goals[personName].splice(gi, 1);
    if (!_data.individual_goals[personName].length) delete _data.individual_goals[personName];
    _markDirty();
    render();
  }

  function updateIndGoal(personName, gi, field, value) {
    _data.individual_goals[personName][gi][field] = value;
    _markDirty();
    if (field === 'weight' || field === 'ytd') render();
  }

  // ─── Workflow Actions ──────────────────────────────────────────────────

  function submitGoals(personName) {
    const goals = _data.individual_goals[personName] || [];
    const drafts = goals.filter(g => !g.workflow || g.workflow === 'draft');
    if (!drafts.length) { window.App.showToast('No draft goals to submit'); return; }
    drafts.forEach(g => {
      g.workflow = 'submitted';
      g.submitted_at = new Date().toISOString();
    });
    _markDirty();
    const person = _employees.find(e => e.full_name === personName);
    window.App.showToast(`${drafts.length} goal(s) submitted for approval to ${_supName(person?.supervisor)}`);
    render();
  }

  function approveGoal(personName, gi) {
    const goal = _data.individual_goals[personName][gi];
    goal.workflow = 'approved';
    goal.supervisor_signed = true;
    goal.supervisor_signed_at = new Date().toISOString();
    goal.approved_at = new Date().toISOString();
    _markDirty();
    window.App.showToast(`Goal approved for ${personName}`);
    render();
  }

  function rejectGoal(personName, gi) {
    const reason = prompt('Reason for sending back to draft:') || '';
    const goal = _data.individual_goals[personName][gi];
    goal.workflow = 'draft';
    goal.rejection_reason = reason;
    goal.rejected_at = new Date().toISOString();
    _markDirty();
    window.App.showToast(`Goal sent back to draft for ${personName}`);
    render();
  }

  function rateGoal(personName, gi, rating) {
    const goal = _data.individual_goals[personName][gi];
    goal.rating = rating || '';
    if (rating) {
      goal.workflow = 'rated';
      goal.rated_at = new Date().toISOString();
    }
    _markDirty();
    const labels = { on_target: 'On Target (90-100%)', below_target: 'Below Target (50-90%)', no_target: 'No Target Met (<50%)' };
    if (rating) window.App.showToast('Goal rated: ' + (labels[rating] || rating) + ' - pending employee sign-off');
    render();
  }

  function signGoal(personName, gi, who) {
    const goal = _data.individual_goals[personName][gi];
    if (who === 'employee') {
      goal.employee_signed = true;
      goal.employee_signed_at = new Date().toISOString();
      if (goal.supervisor_signed) goal.workflow = 'signed';
      window.App.showToast('Employee signed — goal cycle complete');
    } else if (who === 'supervisor') {
      goal.supervisor_signed = true;
      goal.supervisor_signed_at = new Date().toISOString();
      if (goal.employee_signed) goal.workflow = 'signed';
    }
    _markDirty();
    render();
  }

  // ─── Calculations ───────────────────────────────────────────────────────
  function _calcValue(goal) {
    const weight = parseFloat(goal.weight) || 0;
    const ytd = parseFloat(goal.ytd) || 0;
    // Weight is now in percentage (0-100), ytd is still decimal (0-1)
    return (weight / 100) * ytd;
  }

  function _getStatus(goal) {
    const ytd = parseFloat(goal.ytd);
    if (isNaN(ytd) || ytd === 0) return 'no_target';
    if (ytd >= 0.9) return 'on_target';
    if (ytd >= 0.5) return 'below_target';
    return 'no_target';
  }

  function _esc(str) {
    return String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // ─── Save ───────────────────────────────────────────────────────────────
  function _markDirty() {
    _dirty = true;
    _updateSaveBtn();
  }

  function _updateSaveBtn() {
    const btn = document.getElementById('perfSaveBtn');
    if (btn) {
      btn.disabled = !_dirty;
      btn.textContent = _dirty ? 'Save Changes' : 'Saved';
    }
  }

  async function save() {
    window.App.showSpinner();
    try {
      const result = await API.savePerformance(_data);
      if (result.success) {
        _dirty = false;
        _updateSaveBtn();
        window.App.showToast('Performance data saved');
      } else {
        window.App.showError(result.error || 'Save failed');
      }
    } catch (e) {
      window.App.showError('Save failed: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  // ═══════════════════════════════════════════════════════════════════════
  // SECTION 3: Performance Evaluations (Mid-Year + Annual)
  // ═══════════════════════════════════════════════════════════════════════
  let _evalPeriod = "annual";   // "mid_year" | "annual"
  let _evalYear   = new Date().getFullYear();

  const RATING_LABELS = {
    1: "Below Expectations",
    2: "Approaches Expectations",
    3: "Meets Expectations",
    4: "Exceeds Expectations",
    5: "Outstanding",
  };
  const STATUS_BADGES = {
    draft:           { bg: "#E5E7EB", color: "#374151", label: "Draft" },
    self_submitted:  { bg: "#FEF3C7", color: "#92400E", label: "Pending Supervisor" },
    completed:       { bg: "#DCFCE7", color: "#166534", label: "Completed" },
  };

  function _evalFor(personName) {
    const all = (_data.evaluations || {})[personName] || {};
    const yr  = all[String(_evalYear)] || {};
    return yr[_evalPeriod] || { status: "draft", ratings: [] };
  }

  function _approvedGoalsFor(personName) {
    const goals = (_data.individual_goals || {})[personName] || [];
    return goals.filter(g => (g.workflow === "approved" || g.workflow === "rated" || g.workflow === "signed"));
  }

  function _renderEvaluationsSection() {
    const peopleWithGoals = Object.keys(_data.individual_goals || {})
      .filter(p => _approvedGoalsFor(p).length > 0)
      .sort();

    let html = `<div class="perf-section" style="margin-top:24px">
      <div class="perf-section-header">
        <div>
          <div class="perf-section-title">Performance Evaluations</div>
          <div class="perf-section-desc">Mid-year and annual self-rating with supervisor approval — same workflow as goal approval.</div>
        </div>
        <div style="display:flex;gap:6px;align-items:center">
          <input type="number" min="2000" max="2099" step="1" value="${_evalYear}"
            onchange="window.PerformancePage.setEvalYear(this.value)"
            style="width:80px;padding:5px 8px;border:1px solid #E5E7EB;border-radius:5px;font-size:12px;font-weight:600">
          <button onclick="window.PerformancePage.setEvalPeriod('mid_year')"
            style="padding:5px 12px;border:1px solid ${_evalPeriod==='mid_year'?'#1F2937':'#E5E7EB'};background:${_evalPeriod==='mid_year'?'#1F2937':'#fff'};color:${_evalPeriod==='mid_year'?'#fff':'#374151'};border-radius:5px;font-size:12px;font-weight:600;cursor:pointer">Mid-Year</button>
          <button onclick="window.PerformancePage.setEvalPeriod('annual')"
            style="padding:5px 12px;border:1px solid ${_evalPeriod==='annual'?'#1F2937':'#E5E7EB'};background:${_evalPeriod==='annual'?'#1F2937':'#fff'};color:${_evalPeriod==='annual'?'#fff':'#374151'};border-radius:5px;font-size:12px;font-weight:600;cursor:pointer">Annual</button>
        </div>
      </div>`;

    if (!peopleWithGoals.length) {
      html += `<div class="perf-empty">No employees with approved goals yet. Approve goals in Section 2 above before opening evaluations.</div></div>`;
      return html;
    }

    html += `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:12px">`;
    peopleWithGoals.forEach(person => {
      const ev = _evalFor(person);
      const badge = STATUS_BADGES[ev.status || "draft"];
      const sup = _employees.find(e => e.full_name === person)?.supervisor;
      const supName = _supName(sup);
      const goalCount = _approvedGoalsFor(person).length;
      // Compute weighted self / supervisor averages where rated
      const ratings = ev.ratings || [];
      const selfAvg = _weightedAvg(ratings, "self_rating");
      const supAvg  = _weightedAvg(ratings, "supervisor_rating");
      html += `<div style="background:#fff;border:1px solid #E5E7EB;border-radius:8px;padding:14px">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:10px">
          <div>
            <div style="font-weight:700;font-size:14px">${_esc(person)}</div>
            <div style="font-size:11px;color:#6B7280">Supervisor: ${_esc(supName || '—')}</div>
          </div>
          <span style="background:${badge.bg};color:${badge.color};padding:3px 10px;border-radius:10px;font-size:10px;font-weight:700;letter-spacing:0.5px;text-transform:uppercase">${badge.label}</span>
        </div>
        <div style="font-size:11px;color:#6B7280;margin-bottom:8px">
          ${goalCount} goal${goalCount!==1?'s':''} · ${_evalPeriod==='mid_year'?'Mid-Year':'Annual'} ${_evalYear}
          ${selfAvg !== null ? `<br>Self avg: <b style="color:#1F2937">${selfAvg.toFixed(2)}</b>` : ''}
          ${supAvg !== null  ? ` · Supervisor avg: <b style="color:#1F2937">${supAvg.toFixed(2)}</b>` : ''}
        </div>
        <button onclick="window.PerformancePage.openEvaluation('${_esc(person).replace(/'/g,"\\'")}')"
          style="width:100%;padding:7px;background:#1F2937;color:#fff;border:none;border-radius:5px;font-size:12px;font-weight:600;cursor:pointer">Open Evaluation</button>
      </div>`;
    });
    html += `</div></div>`;
    return html;
  }

  function _weightedAvg(ratings, key) {
    let totWeight = 0, sum = 0;
    for (const r of ratings) {
      const v = r[key];
      const w = parseFloat(r.weight) || 0;
      if (v !== null && v !== undefined && v !== "" && w > 0) {
        sum += parseFloat(v) * w;
        totWeight += w;
      }
    }
    return totWeight > 0 ? sum / totWeight : null;
  }

  function setEvalPeriod(p) { if (p === "mid_year" || p === "annual") { _evalPeriod = p; render(); } }
  function setEvalYear(y) { const yi = parseInt(y, 10); if (yi >= 2000 && yi <= 2099) { _evalYear = yi; render(); } }

  // ─── Evaluation Modal ──────────────────────────────────────────────────
  function openEvaluation(personName) {
    const goals = _approvedGoalsFor(personName);
    if (!goals.length) { window.App.showToast("No approved goals to evaluate"); return; }
    const ev = JSON.parse(JSON.stringify(_evalFor(personName)));
    if (!ev.ratings || ev.ratings.length === 0) {
      ev.ratings = goals.map((g, idx) => ({
        goal_idx: idx,
        goal_description: g.description || "",
        weight: parseFloat(g.weight) || 0,
        self_rating: null, self_comments: "",
        supervisor_rating: null, supervisor_comments: "",
      }));
    } else {
      // Sync goal descriptions/weights in case they changed
      goals.forEach((g, idx) => {
        if (idx >= ev.ratings.length) {
          ev.ratings.push({
            goal_idx: idx, goal_description: g.description || "",
            weight: parseFloat(g.weight) || 0,
            self_rating: null, self_comments: "",
            supervisor_rating: null, supervisor_comments: "",
          });
        } else {
          ev.ratings[idx].goal_description = g.description || ev.ratings[idx].goal_description;
          ev.ratings[idx].weight = parseFloat(g.weight) || ev.ratings[idx].weight;
        }
      });
    }
    _renderEvalModal(personName, ev);
  }

  function _renderEvalModal(personName, ev) {
    const status = ev.status || "draft";
    const isCompleted = status === "completed";
    const isSelfSubmitted = status === "self_submitted";
    const supLockEmployee = isSelfSubmitted || isCompleted;
    const supEditable     = isSelfSubmitted;
    const personEsc = _esc(personName).replace(/'/g, "\\'");

    let html = `<div style="position:fixed;inset:0;background:rgba(0,0,0,0.55);z-index:10000;display:flex;align-items:flex-start;justify-content:center;overflow-y:auto;padding:30px 20px"
      onclick="if (event.target === this) window.PerformancePage.closeEval()">
      <div style="background:#fff;border-radius:10px;width:100%;max-width:1000px;padding:24px 28px;box-shadow:0 12px 40px rgba(0,0,0,0.3)">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
          <div>
            <div style="font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#6B7280">${_evalPeriod==='mid_year'?'Mid-Year':'Annual'} Performance Evaluation · ${_evalYear}</div>
            <h2 style="font-size:20px;margin:2px 0 0 0">${_esc(personName)}</h2>
          </div>
          <button onclick="window.PerformancePage.closeEval()" style="background:transparent;border:none;font-size:22px;color:#9CA3AF;cursor:pointer">×</button>
        </div>
        <div style="display:flex;gap:8px;align-items:center;font-size:11px;color:#6B7280;margin-bottom:16px">
          ${isCompleted ? '<span style="background:#DCFCE7;color:#166534;padding:3px 10px;border-radius:10px;font-weight:700;letter-spacing:0.5px;text-transform:uppercase">Completed</span>' :
            isSelfSubmitted ? '<span style="background:#FEF3C7;color:#92400E;padding:3px 10px;border-radius:10px;font-weight:700;letter-spacing:0.5px;text-transform:uppercase">Pending Supervisor</span>' :
            '<span style="background:#E5E7EB;color:#374151;padding:3px 10px;border-radius:10px;font-weight:700;letter-spacing:0.5px;text-transform:uppercase">Draft</span>'}
          ${ev.self_submitted_at ? `<span>Self submitted: ${new Date(ev.self_submitted_at).toLocaleDateString()}</span>` : ''}
          ${ev.supervisor_completed_at ? `<span>Supervisor completed: ${new Date(ev.supervisor_completed_at).toLocaleDateString()} by ${_esc(ev.supervisor_name||'—')}</span>` : ''}
        </div>
        <div style="font-size:11px;color:#6B7280;margin-bottom:14px;padding:8px 12px;background:#F3F4F6;border-radius:5px;border-left:3px solid #1F2937">
          Rating scale: 1 = Below Expectations · 2 = Approaches · 3 = Meets · 4 = Exceeds · 5 = Outstanding
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12px;margin-bottom:14px">
          <thead>
            <tr style="background:#F9FAFB">
              <th style="text-align:left;padding:8px;border-bottom:1px solid #E5E7EB">Goal</th>
              <th style="text-align:right;padding:8px;border-bottom:1px solid #E5E7EB;width:60px">Wt %</th>
              <th style="text-align:left;padding:8px;border-bottom:1px solid #E5E7EB;width:170px">Self Rating</th>
              <th style="text-align:left;padding:8px;border-bottom:1px solid #E5E7EB">Self Comments</th>
              <th style="text-align:left;padding:8px;border-bottom:1px solid #E5E7EB;width:170px">Supervisor Rating</th>
              <th style="text-align:left;padding:8px;border-bottom:1px solid #E5E7EB">Supervisor Comments</th>
            </tr>
          </thead>
          <tbody>`;
    ev.ratings.forEach((r, idx) => {
      html += `<tr>
        <td style="padding:10px 8px;border-bottom:1px solid #F3F4F6;vertical-align:top">${_esc(r.goal_description)}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #F3F4F6;text-align:right;vertical-align:top;font-weight:600">${(parseFloat(r.weight)||0).toFixed(0)}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #F3F4F6;vertical-align:top">
          <select id="evalSelf_${idx}" ${supLockEmployee ? 'disabled' : ''}
            style="width:100%;padding:5px;border:1px solid #E5E7EB;border-radius:4px;font-size:11px">
            <option value="">— rate —</option>
            ${[1,2,3,4,5].map(n => `<option value="${n}" ${r.self_rating==n?'selected':''}>${n} · ${RATING_LABELS[n]}</option>`).join('')}
          </select>
        </td>
        <td style="padding:10px 8px;border-bottom:1px solid #F3F4F6;vertical-align:top">
          <textarea id="evalSelfC_${idx}" rows="2" ${supLockEmployee ? 'readonly' : ''}
            style="width:100%;padding:5px;border:1px solid #E5E7EB;border-radius:4px;font-size:11px;resize:vertical;font-family:inherit"
            placeholder="Achievements, evidence, links…">${_esc(r.self_comments||'')}</textarea>
        </td>
        <td style="padding:10px 8px;border-bottom:1px solid #F3F4F6;vertical-align:top">
          <select id="evalSup_${idx}" ${supEditable ? '' : 'disabled'}
            style="width:100%;padding:5px;border:1px solid ${supEditable?'#1F2937':'#E5E7EB'};border-radius:4px;font-size:11px;background:${supEditable?'#FEFCE8':'#F9FAFB'}">
            <option value="">— rate —</option>
            ${[1,2,3,4,5].map(n => `<option value="${n}" ${r.supervisor_rating==n?'selected':''}>${n} · ${RATING_LABELS[n]}</option>`).join('')}
          </select>
        </td>
        <td style="padding:10px 8px;border-bottom:1px solid #F3F4F6;vertical-align:top">
          <textarea id="evalSupC_${idx}" rows="2" ${supEditable ? '' : 'readonly'}
            style="width:100%;padding:5px;border:1px solid ${supEditable?'#1F2937':'#E5E7EB'};border-radius:4px;font-size:11px;resize:vertical;font-family:inherit;background:${supEditable?'#FEFCE8':'#F9FAFB'}"
            placeholder="Calibrate, override, or affirm…">${_esc(r.supervisor_comments||'')}</textarea>
        </td>
      </tr>`;
    });
    html += `</tbody></table>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:16px">
          <div>
            <label style="font-size:11px;font-weight:700;text-transform:uppercase;color:#374151;letter-spacing:0.5px">Self Overall Comments</label>
            <textarea id="evalSelfOverall" rows="3" ${supLockEmployee ? 'readonly' : ''}
              style="width:100%;margin-top:4px;padding:6px;border:1px solid #E5E7EB;border-radius:4px;font-size:12px;resize:vertical;font-family:inherit">${_esc(ev.self_overall_comments||'')}</textarea>
          </div>
          <div>
            <label style="font-size:11px;font-weight:700;text-transform:uppercase;color:#374151;letter-spacing:0.5px">Supervisor Overall Comments</label>
            <textarea id="evalSupOverall" rows="3" ${supEditable ? '' : 'readonly'}
              style="width:100%;margin-top:4px;padding:6px;border:1px solid ${supEditable?'#1F2937':'#E5E7EB'};border-radius:4px;font-size:12px;resize:vertical;font-family:inherit;background:${supEditable?'#FEFCE8':'#F9FAFB'}">${_esc(ev.supervisor_overall_comments||'')}</textarea>
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;border-top:1px solid #E5E7EB;padding-top:14px">
          <button onclick="window.PerformancePage.closeEval()" style="padding:8px 16px;background:#fff;color:#374151;border:1px solid #E5E7EB;border-radius:5px;font-size:12px;font-weight:600;cursor:pointer">Close</button>
          ${!supLockEmployee ? `<button onclick="window.PerformancePage.submitSelfEval('${personEsc}')" style="padding:8px 16px;background:#16A34A;color:#fff;border:none;border-radius:5px;font-size:12px;font-weight:600;cursor:pointer">Submit Self-Evaluation for Supervisor</button>` : ''}
          ${supEditable ? `
            <button onclick="window.PerformancePage.sendBackEval('${personEsc}')" style="padding:8px 16px;background:#fff;color:#DC2626;border:1px solid #DC2626;border-radius:5px;font-size:12px;font-weight:600;cursor:pointer">Send Back to Employee</button>
            <button onclick="window.PerformancePage.approveEval('${personEsc}')" style="padding:8px 16px;background:#1F2937;color:#fff;border:none;border-radius:5px;font-size:12px;font-weight:600;cursor:pointer">Finalize as Supervisor</button>` : ''}
          ${isCompleted ? `<button onclick="window.PerformancePage.reopenEval('${personEsc}')" style="padding:8px 16px;background:#fff;color:#7C3AED;border:1px solid #7C3AED;border-radius:5px;font-size:12px;font-weight:600;cursor:pointer">Reopen (admin)</button>` : ''}
        </div>
      </div></div>`;

    let modal = document.getElementById('evalModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'evalModal';
      document.body.appendChild(modal);
    }
    modal.innerHTML = html;
    modal.dataset.person = personName;
    modal.dataset.ratingsCount = ev.ratings.length;
  }

  function closeEval() {
    const m = document.getElementById('evalModal');
    if (m) m.remove();
  }

  function _collectModalRatings() {
    const m = document.getElementById('evalModal');
    if (!m) return null;
    const n = parseInt(m.dataset.ratingsCount, 10);
    const out = [];
    for (let i = 0; i < n; i++) {
      const sr = document.getElementById(`evalSelf_${i}`)?.value || "";
      const sc = document.getElementById(`evalSelfC_${i}`)?.value || "";
      const ur = document.getElementById(`evalSup_${i}`)?.value || "";
      const uc = document.getElementById(`evalSupC_${i}`)?.value || "";
      out.push({
        goal_idx: i,
        self_rating: sr ? parseInt(sr, 10) : null,
        self_comments: sc,
        supervisor_rating: ur ? parseInt(ur, 10) : null,
        supervisor_comments: uc,
      });
    }
    return out;
  }

  async function submitSelfEval(personName) {
    const ratings = _collectModalRatings();
    if (!ratings) return;
    const goals = _approvedGoalsFor(personName);
    // enrich with goal_description + weight (server validates ranges)
    ratings.forEach((r, i) => {
      const g = goals[i];
      if (g) {
        r.goal_description = g.description || "";
        r.weight = parseFloat(g.weight) || 0;
      }
    });
    const overall = document.getElementById('evalSelfOverall')?.value || "";
    if (ratings.some(r => r.self_rating === null)) {
      if (!confirm("Some goals are not yet rated. Submit anyway?")) return;
    }
    window.App.showSpinner();
    try {
      const res = await API.submitSelfEvaluation(personName, _evalYear, _evalPeriod, ratings, overall);
      if (res.success) {
        window.App.showToast(`Self-evaluation submitted to supervisor for ${personName}`);
        await load();
        openEvaluation(personName);
      } else { window.App.showError(res.error || "Submit failed"); }
    } finally { window.App.hideSpinner(); }
  }

  async function approveEval(personName) {
    const ratings = _collectModalRatings();
    if (!ratings) return;
    if (ratings.some(r => r.supervisor_rating === null)) {
      window.App.showToast("Please rate every goal as supervisor before finalizing");
      return;
    }
    const overall = document.getElementById('evalSupOverall')?.value || "";
    const sup = _employees.find(e => e.full_name === personName)?.supervisor;
    const supName = _supName(sup) || "Supervisor";
    window.App.showSpinner();
    try {
      const res = await API.approveEvaluation(personName, _evalYear, _evalPeriod,
        ratings.map(r => ({
          supervisor_rating: r.supervisor_rating,
          supervisor_comments: r.supervisor_comments,
        })),
        overall, supName);
      if (res.success) {
        window.App.showToast(`Evaluation finalized for ${personName} by ${supName}`);
        closeEval();
        await load();
      } else { window.App.showError(res.error || "Approve failed"); }
    } finally { window.App.hideSpinner(); }
  }

  async function sendBackEval(personName) {
    if (!confirm(`Send the self-evaluation for ${personName} back to draft so they can revise?`)) return;
    window.App.showSpinner();
    try {
      const res = await API.resetEvaluation(personName, _evalYear, _evalPeriod);
      if (res.success) {
        window.App.showToast("Evaluation reset to draft");
        closeEval();
        await load();
      } else { window.App.showError(res.error || "Reset failed"); }
    } finally { window.App.hideSpinner(); }
  }

  async function reopenEval(personName) {
    if (!confirm(`Reopen the completed evaluation for ${personName}? Admin only.`)) return;
    window.App.showSpinner();
    try {
      const res = await API.resetEvaluation(personName, _evalYear, _evalPeriod);
      if (res.success) {
        await load();
        openEvaluation(personName);
      } else { window.App.showError(res.error || "Reset failed"); }
    } finally { window.App.hideSpinner(); }
  }

  return {
    load, save, selectPerson,
    addCategory, removeCategory, updateCategory,
    addGoal, removeGoal, updateGoal,
    addIndividualGoal, removeIndGoal, updateIndGoal,
    submitGoals, approveGoal, rejectGoal, rateGoal, signGoal,
    setIndTab,
    // Evaluations
    setEvalPeriod, setEvalYear,
    openEvaluation, closeEval,
    submitSelfEval, approveEval, sendBackEval, reopenEval,
  };
})();

window.PerformancePage = PerformancePage;
