/**
 * users.js — User Management page module (CRUD with section-level permissions).
 */
const UsersPage = (() => {
  let _users = [];
  let _filter = 'all'; // all | active | inactive
  let _currentUser = null; // who is logged in (null = desktop/unlocked mode)

  // Returns true if Edit/Delete buttons should be shown.
  // In desktop mode (no session), always true.
  // In web mode, only when the current user is an Admin.
  function _isAdmin() {
    if (!_currentUser) return true; // desktop mode
    return _currentUser.role === 'Admin';
  }

  // All sections and their subsections/components available in the system.
  // Section ids match the page IDs in index.html (e.g., 'pnlMain', 'balanceSheet')
  // so the same key controls both the nav item visibility and backend access.
  const SECTIONS = [
    // ── DASHBOARD ──────────────────────────────────────────────────
    {
      id: 'dashboard', label: 'Dashboard', icon: '🏠',
      subs: [
        { id: 'generalDashboard', label: 'General Dashboard' },
      ]
    },

    // ── PROFILE ────────────────────────────────────────────────────
    {
      id: 'profile', label: 'Profile', icon: '🏢',
      subs: [
        { id: 'company',       label: 'Company Profile' },
      ]
    },

    // ── STRATEGIC PLANNING ─────────────────────────────────────────
    {
      id: 'strategic_planning', label: 'Strategic Planning', icon: '🎯',
      subs: [
        { id: 'strategic',   label: 'Strategic Plan' },
        { id: 'performance', label: 'Goals Setting' },
      ]
    },

    // ── FINANCIALS — Finance ───────────────────────────────────────
    {
      id: 'fin_finance', label: 'Finance', icon: '📊',
      subs: [
        { id: 'overviewMain',    label: 'Overview' },
        { id: 'pnlMain',         label: 'P&L Summary' },
        { id: 'salesBreakdown',  label: 'Sales Breakdown' },
        { id: 'cogs',            label: 'COGS Analysis' },
        { id: 'opex',            label: 'OPEX Tracking' },
        { id: 'arAnalysis',      label: 'AR Analysis' },
        { id: 'daysToInvoice',   label: 'Days to Invoice' },
        { id: 'taxReturns',      label: 'Tax Returns' },
        { id: 'balanceSheet',    label: 'Balance Sheet' },
      ]
    },

    // ── FINANCIALS — Volumes ───────────────────────────────────────
    {
      id: 'fin_volumes', label: 'Volumes', icon: '📈',
      subs: [
        { id: 'businessVolumes', label: 'Volume Summary' },
        { id: 'lobVolumes',      label: 'LOB Volumes' },
        { id: 'otrLoads',        label: 'OTR Loads' },
        { id: 'customerVolumes', label: 'By Customer' },
      ]
    },

    // ── FINANCIALS — LOB Financials ────────────────────────────────
    {
      id: 'fin_lob', label: 'LOB Financials', icon: '🏭',
      subs: [
        { id: 'lobFinancials', label: 'Overview LOB' },
        { id: 'lobPnl',        label: 'P&L by LOB' },
        { id: 'lobWarehouse',  label: 'Warehouse LOB' },
        { id: 'lobTraffic',    label: 'Traffic LOB' },
        { id: 'lobFfwd',       label: 'FFWD LOB' },
      ]
    },

    // ── FINANCIALS — Financial Planning ────────────────────────────
    {
      id: 'fin_planning', label: 'Financial Planning', icon: '🗓️',
      subs: [
        { id: 'fpOverview',     label: 'FP Overview' },
        { id: 'fpPnl',          label: 'FP P&L' },
        { id: 'fpSales',        label: 'FP Sales' },
        { id: 'fpCogs',         label: 'FP COGS' },
        { id: 'fpOpex',         label: 'FP OPEX' },
        { id: 'fpAr',           label: 'FP AR' },
        { id: 'fpDaysToInvoice', label: 'FP Days to Invoice' },
      ]
    },

    // ── FINANCIALS — Month End Closing ─────────────────────────────
    {
      id: 'fin_close', label: 'Month End Closing', icon: '📅',
      subs: [
        { id: 'monthEndClosing', label: 'Month End Closing' },
      ]
    },

    // ── RISK MANAGEMENT ────────────────────────────────────────────
    {
      id: 'risk', label: 'Risk Management', icon: '🛡️',
      subs: [
        { id: 'assetManagement', label: 'Asset Management' },
        { id: 'contracts',       label: 'Contracts' },
        { id: 'insurance',       label: 'Insurance & Bonds' },
      ]
    },

    // ── COMPLIANCE ─────────────────────────────────────────────────
    {
      id: 'compliance_section', label: 'Compliance', icon: '✅',
      subs: [
        { id: 'compliance',       label: 'CTPAT' },
        { id: 'oshaCompliance',   label: 'OSHA' },
        { id: 'fdaCompliance',    label: 'FDA' },
        { id: 'fiveSCompliance',  label: '5S' },
      ]
    },

    // ── HUMAN RESOURCES ────────────────────────────────────────────
    {
      id: 'hr', label: 'Human Resources', icon: '👥',
      subs: [
        { id: 'employeesNew',         label: 'Employee Files' },
        { id: 'orgChart',             label: 'Org Chart' },
        { id: 'nomina',               label: 'Payroll' },
        { id: 'pto',                  label: 'PTO' },
        { id: 'newEmployee',          label: 'New Hire' },
        { id: 'employeeTermination',  label: 'Termination' },
        { id: 'contractors',          label: 'Contractors' },
      ]
    },

    // ── REPORTS ────────────────────────────────────────────────────
    {
      id: 'reports', label: 'Reports', icon: '📑',
      subs: [
        { id: 'partnerDistribution', label: 'Partner Distribution' },
        { id: 'minorityReport',      label: 'Minority Reports' },
        { id: 'bodPresentations',    label: 'BOD Presentations' },
      ]
    },

    // ── SYSTEM ─────────────────────────────────────────────────────
    {
      id: 'system', label: 'System', icon: '⚙️',
      subs: [
        { id: 'settings',       label: 'Settings & Config' },
        { id: 'users',          label: 'User Management' },
        { id: 'auditLog',       label: 'Audit Log' },
        { id: 'allocation',     label: 'Cost Allocation' },
        { id: 'costAllocation', label: 'Allocation Tables' },
      ]
    },
  ];

  const ROLES = ['Admin', 'Manager', 'Analyst', 'Viewer'];

  // Sections that only Admins should access by default
  const ADMIN_ONLY_SECTIONS = ['system'];

  // Helper: build a permission dict with all section/sub keys set to a value
  function _allPermissions(value) {
    const p = {};
    SECTIONS.forEach(s => {
      p[s.id] = value;
      s.subs.forEach(sub => { p[sub.id] = value; });
    });
    return p;
  }

  // Default permissions by role
  const ROLE_DEFAULTS = {
    // Admin: full access to everything
    Admin: () => _allPermissions(true),

    // Manager: full access except System (settings, users, allocations).
    // Managers DO get the Audit Log so they can review activity without
    // being able to grant permissions.
    Manager: () => {
      const p = _allPermissions(true);
      ADMIN_ONLY_SECTIONS.forEach(secId => {
        const sec = SECTIONS.find(s => s.id === secId);
        if (sec) {
          p[sec.id] = false;
          sec.subs.forEach(sub => { p[sub.id] = false; });
        }
      });
      // Re-grant the parent System section + the auditLog sub so the
      // nav item stays visible for Managers.
      p['system']   = true;
      p['auditLog'] = true;
      return p;
    },

    // Analyst: full read access to financials/reports, no System
    Analyst: () => {
      const p = _allPermissions(true);
      ADMIN_ONLY_SECTIONS.forEach(secId => {
        const sec = SECTIONS.find(s => s.id === secId);
        if (sec) {
          p[sec.id] = false;
          sec.subs.forEach(sub => { p[sub.id] = false; });
        }
      });
      return p;
    },

    // Viewer: read-only access to financial reports, dashboards, profile
    // No HR, no risk management, no system, no compliance management
    Viewer: () => {
      const p = _allPermissions(false);
      // Allow viewing dashboards, profile, financials, reports
      const VIEWER_ALLOWED_SECTIONS = [
        'dashboard', 'profile', 'strategic_planning',
        'fin_finance', 'fin_volumes', 'fin_lob', 'fin_planning',
        'reports',
      ];
      VIEWER_ALLOWED_SECTIONS.forEach(secId => {
        const sec = SECTIONS.find(s => s.id === secId);
        if (sec) {
          p[sec.id] = true;
          sec.subs.forEach(sub => { p[sub.id] = true; });
        }
      });
      return p;
    },
  };

  async function load() {
    try {
      _users = await API.getUsers();
    } catch { _users = []; }
    // Try to fetch the currently logged-in user (web mode only).
    // In desktop mode this call doesn't exist or returns null — that's fine.
    try {
      if (typeof API.getCurrentUser === 'function') {
        _currentUser = await API.getCurrentUser();
      }
    } catch { _currentUser = null; }
    _render();
  }

  function _render() {
    const container = document.getElementById('usersContent');
    if (!container) return;

    const filtered = _filter === 'all' ? _users
      : _filter === 'active' ? _users.filter(u => u.status === 'Active')
      : _users.filter(u => u.status !== 'Active');

    const total = _users.length;
    const active = _users.filter(u => u.status === 'Active').length;
    const inactive = total - active;
    const admins = _users.filter(u => u.role === 'Admin').length;

    if (total === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">🔐</div>
          <div class="empty-state-title">No Users Configured</div>
          <div class="empty-state-desc">Add users and configure their access permissions to each section of the system.</div>
          <button class="empty-state-btn" onclick="window.UsersPage.openForm()">+ Add User</button>
        </div>`;
      return;
    }

    container.innerHTML = `
      <!-- KPI row -->
      <div class="kpi-row">
        <div class="kpi-card blue"><div class="kpi-label">Total Users</div><div class="kpi-value">${total}</div></div>
        <div class="kpi-card green"><div class="kpi-label">Active</div><div class="kpi-value">${active}</div></div>
        <div class="kpi-card yellow"><div class="kpi-label">Inactive</div><div class="kpi-value">${inactive}</div></div>
        <div class="kpi-card navy"><div class="kpi-label">Admins</div><div class="kpi-value">${admins}</div></div>
      </div>

      <!-- Filter tabs -->
      <div style="display:flex;gap:8px;margin-bottom:16px">
        <button class="employees-filter-tab${_filter==='all'?' active':''}" onclick="window.UsersPage.setFilter('all')"
          style="padding:6px 16px;border-radius:6px;border:1px solid #D1D5DB;background:#fff;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">All (${total})</button>
        <button class="employees-filter-tab${_filter==='active'?' active':''}" onclick="window.UsersPage.setFilter('active')"
          style="padding:6px 16px;border-radius:6px;border:1px solid #D1D5DB;background:#fff;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">Active (${active})</button>
        <button class="employees-filter-tab${_filter==='inactive'?' active':''}" onclick="window.UsersPage.setFilter('inactive')"
          style="padding:6px 16px;border-radius:6px;border:1px solid #D1D5DB;background:#fff;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">Inactive (${inactive})</button>
        <div style="margin-left:auto">
          ${_isAdmin() ? `<button onclick="window.UsersPage.openForm()" style="padding:8px 18px;border-radius:8px;border:none;background:#2E75B6;color:#fff;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit">+ Add User</button>` : `<span style="font-size:11px;color:#9CA3AF;font-style:italic">Read-only — Admin access required to add or modify users</span>`}
        </div>
      </div>

      <!-- Users grid -->
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:16px">
        ${filtered.map(u => _renderUserCard(u)).join('')}
      </div>`;
  }

  function _renderUserCard(u) {
    const permissions = u.permissions || {};
    const totalSections = SECTIONS.length;
    const accessibleSections = SECTIONS.filter(s => permissions[s.id]).length;
    const totalSubs = SECTIONS.reduce((sum, s) => sum + s.subs.length, 0);
    const accessibleSubs = SECTIONS.reduce((sum, s) => sum + s.subs.filter(sub => permissions[sub.id]).length, 0);
    const accessPct = totalSubs > 0 ? Math.round(accessibleSubs / totalSubs * 100) : 0;

    const roleBg = { Admin: '#2E75B6', Manager: '#16A34A', Analyst: '#D97706', Viewer: '#6B7280' };
    const statusColor = u.status === 'Active' ? '#16A34A' : '#DC2626';
    const statusBg = u.status === 'Active' ? '#DCFCE7' : '#FEE2E2';

    // Mini permission bar
    const barSegments = SECTIONS.map(s => {
      const hasAccess = permissions[s.id];
      return `<div style="flex:1;height:6px;background:${hasAccess ? '#2E75B6' : '#E5E7EB'};border-radius:3px" title="${s.label}: ${hasAccess ? 'Granted' : 'Denied'}"></div>`;
    }).join('');

    return `
      <div style="border-radius:12px;border:1px solid #E5E7EB;background:#fff;overflow:hidden;transition:box-shadow 0.2s"
           onmouseover="this.style.boxShadow='0 4px 12px rgba(0,0,0,0.08)'" onmouseout="this.style.boxShadow='none'">
        <div style="display:flex;align-items:center;gap:12px;padding:16px 20px;background:#F8FAFC;border-bottom:1px solid #E5E7EB">
          <div style="width:42px;height:42px;border-radius:50%;background:${roleBg[u.role] || '#6B7280'};display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:16px">${(u.full_name || '?')[0].toUpperCase()}</div>
          <div style="flex:1;min-width:0">
            <div style="font-size:14px;font-weight:700;color:#1E293B;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${u.full_name || '—'}</div>
            <div style="font-size:11px;color:#6B7280;margin-top:1px">${u.email || '—'}</div>
          </div>
          <span style="padding:3px 10px;border-radius:12px;font-size:10px;font-weight:700;background:${statusBg};color:${statusColor}">${u.status || 'Active'}</span>
        </div>
        <div style="padding:14px 20px">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
            <span style="padding:3px 10px;border-radius:6px;font-size:11px;font-weight:700;background:${roleBg[u.role] || '#6B7280'};color:#fff">${u.role || 'Viewer'}</span>
            <span style="font-size:11px;color:#6B7280">${u.department || ''}</span>
            <span style="margin-left:auto;font-size:12px;font-weight:700;color:#2E75B6">${accessPct}% access</span>
          </div>
          <div style="font-size:10px;color:#9CA3AF;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:4px">Section Access (${accessibleSections}/${totalSections})</div>
          <div style="display:flex;gap:2px;margin-bottom:12px">${barSegments}</div>
          <div style="display:flex;gap:6px;justify-content:flex-end">
            ${_isAdmin() ? `
              <button onclick="window.UsersPage.openForm('${u.id}')" style="padding:6px 14px;border-radius:6px;border:1px solid #D1D5DB;background:#fff;font-size:11px;font-weight:600;cursor:pointer;font-family:inherit;color:#374151">Edit</button>
              <button onclick="window.UsersPage.openPermissions('${u.id}')" style="padding:6px 14px;border-radius:6px;border:none;background:#2E75B6;color:#fff;font-size:11px;font-weight:600;cursor:pointer;font-family:inherit">Permissions</button>
              <button onclick="window.UsersPage.remove('${u.id}')" style="padding:6px 14px;border-radius:6px;border:1px solid #FCA5A5;background:#FEF2F2;font-size:11px;font-weight:600;cursor:pointer;font-family:inherit;color:#DC2626">Delete</button>
            ` : `<span style="font-size:10px;color:#9CA3AF;font-style:italic">View-only</span>`}
          </div>
        </div>
      </div>`;
  }

  function setFilter(f) { _filter = f; _render(); }

  // ─── User Form (Add/Edit) ────────────────────────────────────────────

  function openForm(id) {
    // Hard guard: non-admins can't open the form
    if (!_isAdmin()) {
      App.showError('Only an Administrator can add or modify users.');
      return;
    }
    const modal = document.getElementById('userFormModal');
    if (!modal) return;
    document.getElementById('ufTitle').textContent = id ? 'Edit User' : 'Add User';

    // Clear form
    modal.querySelectorAll('input, select, textarea').forEach(el => {
      if (el.type === 'checkbox') el.checked = false;
      else el.value = '';
    });
    document.getElementById('ufId').value = '';
    document.getElementById('ufStatus').value = 'Active';
    document.getElementById('ufRole').value = 'Viewer';

    // Password label + hint switches between Add (required) and Edit (optional)
    const hint = document.getElementById('ufPasswordHint');
    const lbl  = document.getElementById('ufPasswordLabel');
    const emailInput = document.getElementById('ufEmail');
    if (id) {
      if (lbl)  lbl.textContent  = 'New Password (optional)';
      if (hint) {
        hint.textContent = 'Leave blank to keep the existing password.';
        hint.style.display = '';
      }
      // Email is the login identifier — lock it once the user exists
      if (emailInput) emailInput.readOnly = true;
    } else {
      if (lbl)  lbl.textContent  = 'Password *';
      if (hint) {
        hint.textContent = 'Required. Minimum 8 characters.';
        hint.style.display = '';
      }
      if (emailInput) emailInput.readOnly = false;
    }

    if (id) {
      const u = _users.find(x => x.id === id);
      if (u) {
        document.getElementById('ufId').value        = u.id || '';
        document.getElementById('ufFullName').value  = u.full_name || '';
        document.getElementById('ufEmail').value     = u.email || '';
        document.getElementById('ufPhone').value     = u.phone || '';
        document.getElementById('ufDepartment').value = u.department || '';
        document.getElementById('ufRole').value      = u.role || 'Viewer';
        document.getElementById('ufStatus').value    = u.status || 'Active';
        document.getElementById('ufNotes').value     = u.notes || '';
        // Never pre-fill password — leave blank
      }
    }
    modal.classList.add('active');
  }

  function closeForm() {
    const modal = document.getElementById('userFormModal');
    if (modal) modal.classList.remove('active');
  }

  function togglePasswordVisibility() {
    const input  = document.getElementById('ufPassword');
    const toggle = document.getElementById('ufPasswordToggle');
    if (!input) return;
    if (input.type === 'password') {
      input.type = 'text';
      if (toggle) toggle.innerHTML = '&#128064;'; // open eye
    } else {
      input.type = 'password';
      if (toggle) toggle.innerHTML = '&#128065;'; // eye
    }
  }

  async function saveForm() {
    if (!_isAdmin()) {
      App.showError('Only an Administrator can save user changes.');
      return;
    }

    const role = document.getElementById('ufRole').value;
    const existingId = document.getElementById('ufId').value;
    const existingUser = existingId ? _users.find(u => u.id === existingId) : null;

    const password = document.getElementById('ufPassword').value;
    const fullName = document.getElementById('ufFullName').value.trim();
    const email    = document.getElementById('ufEmail').value.trim().toLowerCase();

    // Client-side validation (matches backend rules)
    if (!fullName) { alert('Full name is required.'); return; }
    if (!email) { alert('Email is required.'); return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      alert('Invalid email format.'); return;
    }
    if (!existingId && !password) {
      alert('Password is required when creating a new user.'); return;
    }
    if (password && password.length < 8) {
      alert('Password must be at least 8 characters long.'); return;
    }

    const user = {
      id:         existingId || undefined,
      full_name:  fullName,
      email:      email,
      phone:      document.getElementById('ufPhone').value.trim(),
      department: document.getElementById('ufDepartment').value.trim(),
      role:       role,
      status:     document.getElementById('ufStatus').value,
      notes:      document.getElementById('ufNotes').value.trim(),
      permissions: existingUser ? existingUser.permissions : ROLE_DEFAULTS[role](),
    };
    if (password) user.password = password;

    App.showSpinner();
    try {
      const res = await API.saveUser(user);
      if (res && res.success) {
        closeForm();
        App.showToast(existingId ? 'User updated' : 'User added');
        await load();
      } else {
        App.showError(res && res.error ? res.error : 'Save failed');
      }
    } catch (e) { App.showError('Save failed: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  async function remove(id) {
    if (!_isAdmin()) {
      App.showError('Only an Administrator can delete users.');
      return;
    }
    const u = _users.find(x => x.id === id);
    if (!confirm(`Delete user "${u?.full_name || id}"? This cannot be undone.`)) return;
    App.showSpinner();
    try {
      const res = await API.deleteUser(id);
      if (res && res.success) {
        App.showToast('User deleted');
        await load();
      } else {
        App.showError(res && res.error ? res.error : 'Delete failed');
      }
    } catch (e) { App.showError('Delete failed: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  // ─── Permissions Modal ─────────────────────────────────────────────────

  function openPermissions(id) {
    const modal = document.getElementById('userPermissionsModal');
    if (!modal) return;
    const u = _users.find(x => x.id === id);
    if (!u) return;

    document.getElementById('upUserId').value = id;
    document.getElementById('upUserName').textContent = u.full_name || '—';
    document.getElementById('upUserRole').textContent = u.role || 'Viewer';

    const permissions = u.permissions || ROLE_DEFAULTS[u.role || 'Viewer']();
    _renderPermissionsGrid(permissions);

    modal.classList.add('active');
  }

  function closePermissions() {
    const modal = document.getElementById('userPermissionsModal');
    if (modal) modal.classList.remove('active');
  }

  function _renderPermissionsGrid(permissions) {
    const grid = document.getElementById('upPermissionsGrid');
    if (!grid) return;

    let html = '';
    SECTIONS.forEach(section => {
      const sectionChecked = permissions[section.id] !== false;
      const allSubsChecked = section.subs.every(sub => permissions[sub.id] !== false);
      const someSubsChecked = section.subs.some(sub => permissions[sub.id] !== false);

      html += `
        <div style="margin-bottom:12px;border-radius:10px;border:1px solid #E5E7EB;overflow:hidden">
          <div style="display:flex;align-items:center;gap:10px;padding:10px 16px;background:#F8FAFC;border-bottom:1px solid #E5E7EB;cursor:pointer"
               onclick="this.parentElement.querySelector('.perm-subs').style.display = this.parentElement.querySelector('.perm-subs').style.display === 'none' ? '' : 'none'; this.querySelector('.perm-chev').textContent = this.parentElement.querySelector('.perm-subs').style.display === 'none' ? '▶' : '▼'">
            <span class="perm-chev" style="font-size:10px;color:#6B7280;width:12px">▼</span>
            <span style="font-size:14px">${section.icon}</span>
            <label style="flex:1;font-size:13px;font-weight:700;color:#1E293B;cursor:pointer" onclick="event.stopPropagation()">
              <input type="checkbox" data-section="${section.id}" ${sectionChecked ? 'checked' : ''}
                onchange="window.UsersPage.toggleSection('${section.id}', this.checked)"
                style="margin-right:8px;cursor:pointer">
              ${section.label}
            </label>
            <span style="font-size:10px;color:#9CA3AF">${section.subs.filter(sub => permissions[sub.id] !== false).length}/${section.subs.length}</span>
          </div>
          <div class="perm-subs" style="padding:8px 16px 8px 52px">
            ${section.subs.map(sub => `
              <label style="display:flex;align-items:center;gap:8px;padding:5px 0;font-size:12px;color:#374151;cursor:pointer">
                <input type="checkbox" data-sub="${sub.id}" data-parent="${section.id}" ${permissions[sub.id] !== false ? 'checked' : ''}
                  onchange="window.UsersPage.toggleSub('${section.id}', '${sub.id}', this.checked)"
                  style="cursor:pointer">
                ${sub.label}
              </label>
            `).join('')}
          </div>
        </div>`;
    });

    grid.innerHTML = html;
  }

  function toggleSection(sectionId, checked) {
    const section = SECTIONS.find(s => s.id === sectionId);
    if (!section) return;
    // Toggle all sub-permissions
    section.subs.forEach(sub => {
      const cb = document.querySelector(`input[data-sub="${sub.id}"]`);
      if (cb) cb.checked = checked;
    });
    // Update count
    _updateSectionCount(sectionId);
  }

  function toggleSub(sectionId, subId, checked) {
    const section = SECTIONS.find(s => s.id === sectionId);
    if (!section) return;
    // If unchecking last sub, uncheck section
    const subs = section.subs;
    const anyChecked = subs.some(sub => {
      const cb = document.querySelector(`input[data-sub="${sub.id}"]`);
      return cb && cb.checked;
    });
    const sectionCb = document.querySelector(`input[data-section="${sectionId}"]`);
    if (sectionCb) sectionCb.checked = anyChecked;
    _updateSectionCount(sectionId);
  }

  function _updateSectionCount(sectionId) {
    const section = SECTIONS.find(s => s.id === sectionId);
    if (!section) return;
    const checked = section.subs.filter(sub => {
      const cb = document.querySelector(`input[data-sub="${sub.id}"]`);
      return cb && cb.checked;
    }).length;
    // The count span is inside the section header — find it by the section checkbox
    const sectionCb = document.querySelector(`input[data-section="${sectionId}"]`);
    if (sectionCb) {
      const header = sectionCb.closest('div[style*="background:#F8FAFC"]');
      if (header) {
        const countSpan = header.querySelector('span[style*="color:#9CA3AF"]');
        if (countSpan) countSpan.textContent = `${checked}/${section.subs.length}`;
      }
    }
  }

  function applyRoleDefaults() {
    const userId = document.getElementById('upUserId').value;
    const u = _users.find(x => x.id === userId);
    if (!u) return;
    const defaults = ROLE_DEFAULTS[u.role || 'Viewer']();
    _renderPermissionsGrid(defaults);
  }

  async function savePermissions() {
    const userId = document.getElementById('upUserId').value;
    const u = _users.find(x => x.id === userId);
    if (!u) return;

    // Collect all permissions from checkboxes
    const permissions = {};
    SECTIONS.forEach(section => {
      const sectionCb = document.querySelector(`input[data-section="${section.id}"]`);
      permissions[section.id] = sectionCb ? sectionCb.checked : false;
      section.subs.forEach(sub => {
        const subCb = document.querySelector(`input[data-sub="${sub.id}"]`);
        permissions[sub.id] = subCb ? subCb.checked : false;
      });
    });

    u.permissions = permissions;
    App.showSpinner();
    try {
      const res = await API.saveUser(u);
      if (res.success) {
        closePermissions();
        App.showToast('Permissions updated');
        await load();
      }
    } catch (e) { App.showError('Save failed: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  function selectAll() {
    document.querySelectorAll('#upPermissionsGrid input[type="checkbox"]').forEach(cb => { cb.checked = true; });
  }

  function deselectAll() {
    document.querySelectorAll('#upPermissionsGrid input[type="checkbox"]').forEach(cb => { cb.checked = false; });
  }

  return { load, openForm, closeForm, saveForm, remove, setFilter, openPermissions, closePermissions, savePermissions, toggleSection, toggleSub, applyRoleDefaults, selectAll, deselectAll, togglePasswordVisibility };
})();
window.UsersPage = UsersPage;
