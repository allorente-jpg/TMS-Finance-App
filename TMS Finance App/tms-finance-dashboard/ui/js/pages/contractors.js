/**
 * contractors.js — Contractor Files page module (CRUD).
 */
const ContractorsPage = (() => {
  let _contractors = [];
  let _filter = 'all'; // all | active | inactive

  async function load() {
    try {
      _contractors = await API.getContractors();
    } catch { _contractors = []; }
    _render();
  }

  const _fmt  = v => v || '—';
  const _fmtCurrency = v => v ? '$' + Number(v).toLocaleString(undefined, {maximumFractionDigits: 0}) : '—';

  function _statusBadge(status) {
    const colors = {
      Active:   'background:#DCFCE7;color:#16A34A',
      Inactive: 'background:#FEE2E2;color:#DC2626',
    };
    const s = status || 'Active';
    return `<span style="padding:2px 8px;border-radius:12px;font-size:11px;font-weight:600;${colors[s] || 'background:#F3F4F6;color:#6B7280'}">${s}</span>`;
  }

  function _render() {
    const container = document.getElementById('contractorsContent');
    if (!container) return;

    const filtered = _filter === 'all' ? _contractors
      : _filter === 'active' ? _contractors.filter(c => c.status === 'Active')
      : _contractors.filter(c => c.status !== 'Active');

    const total   = _contractors.length;
    const active  = _contractors.filter(c => c.status === 'Active').length;
    const inactive = total - active;
    const totalPaid = _contractors.reduce((s, c) => s + (c.total_paid || 0), 0);
    const totalPaid2025 = _contractors.reduce((s, c) => s + (c.yearly_payments?.['2025'] || 0), 0);

    if (total === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">📋</div>
          <div class="empty-state-title">No Contractor Records</div>
          <div class="empty-state-desc">Add contractor information to track payments and compliance.</div>
          <button class="empty-state-btn" onclick="window.ContractorsPage.openForm()">+ Add Contractor</button>
        </div>`;
      return;
    }

    container.innerHTML = `
      <!-- KPI row -->
      <div class="kpi-row">
        <div class="kpi-card blue"><div class="kpi-label">Total Contractors</div><div class="kpi-value">${total}</div></div>
        <div class="kpi-card green"><div class="kpi-label">Active</div><div class="kpi-value">${active}</div></div>
        <div class="kpi-card yellow"><div class="kpi-label">Total Paid (All Time)</div><div class="kpi-value">${_fmtCurrency(totalPaid)}</div></div>
        <div class="kpi-card navy"><div class="kpi-label">Total Paid 2025</div><div class="kpi-value">${_fmtCurrency(totalPaid2025)}</div></div>
      </div>

      <!-- Filter tabs -->
      <div style="display:flex;gap:8px;margin-bottom:16px">
        <button class="employees-filter-tab${_filter==='all'?' active':''}" onclick="window.ContractorsPage.setFilter('all')"
          style="padding:6px 16px;border-radius:6px;border:1px solid #D1D5DB;background:#fff;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">All (${total})</button>
        <button class="employees-filter-tab${_filter==='active'?' active':''}" onclick="window.ContractorsPage.setFilter('active')"
          style="padding:6px 16px;border-radius:6px;border:1px solid #D1D5DB;background:#fff;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">Active (${active})</button>
        <button class="employees-filter-tab${_filter==='inactive'?' active':''}" onclick="window.ContractorsPage.setFilter('inactive')"
          style="padding:6px 16px;border-radius:6px;border:1px solid #D1D5DB;background:#fff;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit">Inactive (${inactive})</button>
      </div>

      <!-- Table -->
      <div class="table-card">
        <div class="table-header">
          <div class="table-header-title">Contractor Records</div>
        </div>
        <div class="table-wrap">
          <table id="contractorsTable">
            <thead><tr>
              <th>Name</th><th>Status</th><th>Pay Method</th><th>First Payment</th><th>Last Payment</th><th style="text-align:right">Payments</th><th style="text-align:right">Total Paid</th><th style="text-align:right">2024</th><th style="text-align:right">2025</th><th style="text-align:right">Avg Payment</th><th style="text-align:center">Actions</th>
            </tr></thead>
            <tbody>
              ${filtered.map(c => `<tr>
                <td class="label-cell">${_fmt(c.full_name)}</td>
                <td>${_statusBadge(c.status)}</td>
                <td>${_fmt(c.pay_method)}</td>
                <td>${_fmt(c.first_payment)}</td>
                <td>${_fmt(c.last_payment)}</td>
                <td style="text-align:right">${c.payment_count || 0}</td>
                <td style="text-align:right;font-weight:600">${_fmtCurrency(c.total_paid)}</td>
                <td style="text-align:right">${_fmtCurrency(c.yearly_payments?.['2024'])}</td>
                <td style="text-align:right">${_fmtCurrency(c.yearly_payments?.['2025'])}</td>
                <td style="text-align:right">${_fmtCurrency(c.avg_payment)}</td>
                <td style="text-align:center">
                  <button onclick="window.ContractorsPage.openForm('${c.id}')" style="background:none;border:none;cursor:pointer;font-size:14px" title="Edit">✏️</button>
                  <button onclick="window.ContractorsPage.remove('${c.id}')" style="background:none;border:none;cursor:pointer;font-size:14px;margin-left:4px" title="Delete">🗑️</button>
                </td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function setFilter(f) { _filter = f; _render(); }

  function openForm(id) {
    const modal = document.getElementById('contractorFormModal');
    if (!modal) return;
    document.getElementById('cfcTitle').textContent = id ? 'Edit Contractor' : 'Add Contractor';

    modal.querySelectorAll('input, select, textarea').forEach(el => {
      if (el.type === 'checkbox') el.checked = false;
      else el.value = '';
    });
    document.getElementById('cfcId').value = '';
    document.getElementById('cfcStatus').value = 'Active';

    const paySection = document.getElementById('cfcPaymentSection');
    if (paySection) paySection.style.display = 'none';

    if (id) {
      const c = _contractors.find(x => x.id === id);
      if (c) _populateForm(c);
    }
    modal.classList.add('active');
  }

  function _populateForm(c) {
    document.getElementById('cfcId').value         = c.id || '';
    document.getElementById('cfcFullName').value    = c.full_name || '';
    document.getElementById('cfcStatus').value      = c.status || 'Active';
    document.getElementById('cfcPayMethod').value   = c.pay_method || '';
    document.getElementById('cfcPhone').value       = c.phone || '';
    document.getElementById('cfcEmail').value       = c.email || '';
    document.getElementById('cfcAddress').value     = c.address || '';
    document.getElementById('cfcEinSsn').value      = c.ein_ssn_last4 || '';
    const w9El = document.getElementById('cfcW9');
    if (w9El) w9El.checked = !!c.w9_on_file;
    document.getElementById('cfcNotes').value       = c.notes || '';

    // Payment history (read-only)
    const paySection = document.getElementById('cfcPaymentSection');
    if (paySection && (c.total_paid || c.payment_count)) {
      paySection.style.display = '';
      const fc = v => v ? '$' + Number(v).toLocaleString(undefined, {maximumFractionDigits: 0}) : '—';
      const yp = c.yearly_payments || {};
      const yc = c.yearly_count || {};
      const years = Object.keys(yp).sort();

      let yearRows = years.map(yr =>
        `<tr style="border-bottom:1px solid #F3F4F6">
          <td style="padding:6px 8px;font-weight:600">${yr}</td>
          <td style="padding:6px 8px;text-align:right">${yc[yr] || 0}</td>
          <td style="padding:6px 8px;text-align:right;font-weight:700">${fc(yp[yr])}</td>
        </tr>`
      ).join('');

      document.getElementById('cfcPaymentDetails').innerHTML = `
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-bottom:12px">
          <div style="background:#F8FAFC;padding:10px;border-radius:8px;text-align:center">
            <div style="font-size:10px;color:#666;text-transform:uppercase;margin-bottom:4px">Total Paid</div>
            <div style="font-size:16px;font-weight:700;color:#16A34A">${fc(c.total_paid)}</div>
          </div>
          <div style="background:#F8FAFC;padding:10px;border-radius:8px;text-align:center">
            <div style="font-size:10px;color:#666;text-transform:uppercase;margin-bottom:4px">Payments</div>
            <div style="font-size:16px;font-weight:700">${c.payment_count || 0}</div>
          </div>
          <div style="background:#F8FAFC;padding:10px;border-radius:8px;text-align:center">
            <div style="font-size:10px;color:#666;text-transform:uppercase;margin-bottom:4px">Avg Payment</div>
            <div style="font-size:16px;font-weight:700;color:#2E75B6">${fc(c.avg_payment)}</div>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12px">
          <thead><tr style="border-bottom:2px solid #E5E7EB">
            <th style="text-align:left;padding:6px 8px;color:#666;font-size:10px;text-transform:uppercase">Year</th>
            <th style="text-align:right;padding:6px 8px;color:#666;font-size:10px;text-transform:uppercase"># Payments</th>
            <th style="text-align:right;padding:6px 8px;color:#666;font-size:10px;text-transform:uppercase">Amount</th>
          </tr></thead>
          <tbody>${yearRows}</tbody>
        </table>
        <div style="margin-top:8px;font-size:11px;color:#888">
          First payment: ${c.first_payment || '—'} &nbsp;|&nbsp; Last payment: ${c.last_payment || '—'}
        </div>`;
    }
  }

  function closeForm() {
    const modal = document.getElementById('contractorFormModal');
    if (modal) modal.classList.remove('active');
  }

  async function saveForm() {
    const contractor = {
      id:            document.getElementById('cfcId').value || undefined,
      full_name:     document.getElementById('cfcFullName').value.trim(),
      employment_type: 'Contractor',
      status:        document.getElementById('cfcStatus').value,
      pay_method:    document.getElementById('cfcPayMethod').value.trim(),
      phone:         document.getElementById('cfcPhone').value.trim(),
      email:         document.getElementById('cfcEmail').value.trim(),
      address:       document.getElementById('cfcAddress').value.trim(),
      ein_ssn_last4: document.getElementById('cfcEinSsn').value.trim(),
      w9_on_file:    document.getElementById('cfcW9')?.checked || false,
      notes:         document.getElementById('cfcNotes').value.trim(),
    };
    if (!contractor.full_name) { alert('Contractor name is required.'); return; }

    App.showSpinner();
    try {
      const res = await API.saveContractor(contractor);
      if (res.success) {
        closeForm();
        App.showToast(contractor.id ? 'Contractor updated' : 'Contractor added');
        await load();
      }
    } catch (e) { App.showError('Save failed: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  async function remove(id) {
    const c = _contractors.find(x => x.id === id);
    if (!confirm(`Delete contractor "${c?.full_name || id}"?`)) return;
    App.showSpinner();
    try {
      await API.deleteContractor(id);
      App.showToast('Contractor deleted');
      await load();
    } catch (e) { App.showError('Delete failed: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  return { load, openForm, closeForm, saveForm, remove, setFilter };
})();
window.ContractorsPage = ContractorsPage;
