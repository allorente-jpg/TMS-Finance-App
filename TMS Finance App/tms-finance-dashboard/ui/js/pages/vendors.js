/**
 * vendors.js — Vendor master file (list, create, edit, docs, AP bulk import).
 */
(() => {
  let _vendors = [];
  let _search = '';
  let _statusFilter = 'all';

  async function load() {
    const c = document.getElementById('vendorsContent');
    if (!c) return;
    App.showSpinner();
    try {
      _vendors = await API.getVendors();
      render(c);
    } catch (e) { App.showError('Error loading vendors: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  function render(c) {
    const term = (_search || '').trim().toLowerCase();
    const filtered = _vendors.filter(v => {
      if (_statusFilter !== 'all' && (v.status || 'active') !== _statusFilter) return false;
      if (!term) return true;
      const hay = `${v.name || ''} ${v.tax_id || ''} ${v.email || ''} ${v.contact_name || ''}`.toLowerCase();
      return hay.includes(term);
    });

    const activeCount = _vendors.filter(v => v.status !== 'inactive').length;
    const inactiveCount = _vendors.length - activeCount;
    const importedCount = _vendors.filter(v => v.source === 'ap_import').length;

    let html = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;flex-wrap:wrap;gap:10px">
        <div>
          <div style="font-size:18px;font-weight:700;color:#1E293B">Vendors (${_vendors.length})</div>
          <div style="font-size:11px;color:#64748B">${activeCount} active · ${inactiveCount} inactive · ${importedCount} imported from AP</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button onclick="VendorsPage.importFromAp()" style="padding:8px 14px;background:#7C3AED;color:#fff;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer" title="Import distinct vendor names from rows hitting Accounts Payable in the 2025 QB CSV">⬇ Import from AP (2025 CSV)</button>
          <button onclick="VendorsPage.openForm()" style="padding:8px 16px;background:#2563EB;color:#fff;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer">+ New Vendor</button>
        </div>
      </div>
      <div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap;align-items:center">
        <input id="vendorSearch" value="${_e(_search)}" placeholder="Search name, tax ID, email, contact…" oninput="VendorsPage.setSearch(this.value)" style="flex:1;min-width:240px;padding:8px 10px;border:1px solid #D1D5DB;border-radius:6px;font-size:12px">
        <select onchange="VendorsPage.setStatusFilter(this.value)" style="padding:8px 10px;border:1px solid #D1D5DB;border-radius:6px;font-size:12px;background:#fff">
          <option value="all"${_statusFilter==='all'?' selected':''}>All statuses</option>
          <option value="active"${_statusFilter==='active'?' selected':''}>Active only</option>
          <option value="inactive"${_statusFilter==='inactive'?' selected':''}>Inactive only</option>
        </select>
      </div>
    `;

    if (!filtered.length) {
      html += `<div style="text-align:center;padding:40px;color:#94A3B8">${_vendors.length ? 'No vendors match the filters.' : 'No vendors yet. Add one or bulk-import from the 2025 AP CSV.'}</div>`;
    } else {
      html += `<div class="table-wrap"><table style="width:100%;border-collapse:collapse;font-size:12px">
        <thead><tr style="background:#F8FAFC;color:#64748B;font-weight:600;text-align:left">
          <th style="padding:8px 10px">Name</th>
          <th style="padding:8px 10px">Tax ID / RFC</th>
          <th style="padding:8px 10px">Contact</th>
          <th style="padding:8px 10px">Email</th>
          <th style="padding:8px 10px">Phone</th>
          <th style="padding:8px 10px">Terms</th>
          <th style="padding:8px 10px">Docs</th>
          <th style="padding:8px 10px">Status</th>
          <th style="padding:8px 10px"></th>
        </tr></thead><tbody>`;
      filtered.forEach(v => {
        const docs = (v.docs || []).length;
        const statusBadge = v.status === 'inactive'
          ? '<span style="background:#F1F5F9;color:#94A3B8;padding:2px 8px;border-radius:4px;font-size:10px;font-weight:600">INACTIVE</span>'
          : '<span style="background:#DCFCE7;color:#166534;padding:2px 8px;border-radius:4px;font-size:10px;font-weight:600">ACTIVE</span>';
        const srcBadge = v.source === 'ap_import'
          ? '<span style="background:#EDE9FE;color:#6B21A8;padding:1px 6px;border-radius:3px;font-size:9px;font-weight:600;margin-left:6px">AP</span>'
          : '';
        html += `<tr style="border-bottom:1px solid #F1F5F9">
          <td style="padding:8px 10px;font-weight:600;color:#1E293B">${_e(v.name)}${srcBadge}</td>
          <td style="padding:8px 10px">${_e(v.tax_id || '—')}</td>
          <td style="padding:8px 10px">${_e(v.contact_name || '—')}</td>
          <td style="padding:8px 10px">${_e(v.email || '—')}</td>
          <td style="padding:8px 10px">${_e(v.phone || '—')}</td>
          <td style="padding:8px 10px">${_e(v.payment_terms || '—')}</td>
          <td style="padding:8px 10px">${docs}</td>
          <td style="padding:8px 10px">${statusBadge}</td>
          <td style="padding:8px 10px;text-align:right;white-space:nowrap">
            <button onclick="VendorsPage.openForm('${v.id}')" style="padding:4px 10px;background:#F1F5F9;border:1px solid #E2E8F0;border-radius:4px;font-size:10px;cursor:pointer">Edit</button>
            <button onclick="VendorsPage.confirmDelete('${v.id}')" style="padding:4px 10px;background:#FEF2F2;border:1px solid #FECACA;border-radius:4px;font-size:10px;cursor:pointer;color:#DC2626">Delete</button>
          </td>
        </tr>`;
      });
      html += '</tbody></table></div>';
    }

    c.innerHTML = html;
  }

  function setSearch(v)       { _search = v; const c = document.getElementById('vendorsContent'); if (c) render(c); }
  function setStatusFilter(v) { _statusFilter = v; const c = document.getElementById('vendorsContent'); if (c) render(c); }

  // ── Form ───────────────────────────────────────────────────
  function openForm(id) {
    const v = id ? _vendors.find(x => x.id === id) : null;
    const modal = document.getElementById('vendorModal');
    if (!modal) return;

    document.getElementById('v_id').value = v ? v.id : '';
    const fields = [
      'name','legal_name','tax_id','tax_classification',
      'contact_name','email','phone','website',
      'address_line1','address_line2','city','state','postal_code','country',
      'bank_name','bank_account','bank_routing',
      'payment_terms','currency','notes',
    ];
    fields.forEach(f => {
      const el = document.getElementById('v_' + f);
      if (el) el.value = v ? (v[f] || '') : (f === 'currency' ? 'USD' : '');
    });
    document.getElementById('v_status').value = v ? (v.status || 'active') : 'active';
    _renderDocs(v);

    document.getElementById('vendorModalTitle').textContent = v ? `Edit Vendor — ${v.name}` : 'New Vendor';
    modal.classList.add('active');
  }

  function closeForm() {
    const modal = document.getElementById('vendorModal');
    if (modal) modal.classList.remove('active');
  }

  function _renderDocs(v) {
    const holder = document.getElementById('v_docs_list');
    if (!holder) return;
    const docs = (v && v.docs) || [];
    if (!v || !v.id) {
      holder.innerHTML = '<div style="color:#94A3B8;font-size:11px">Save the vendor first, then upload documents (W-9, Constancia de Situación Fiscal, contracts, etc.).</div>';
      return;
    }
    if (!docs.length) {
      holder.innerHTML = '<div style="color:#94A3B8;font-size:11px">No documents uploaded yet.</div>';
      return;
    }
    let html = '<div style="display:flex;flex-direction:column;gap:6px">';
    docs.forEach(d => {
      const kb = d.size ? Math.round(d.size / 1024) : 0;
      html += `<div style="display:flex;align-items:center;gap:8px;padding:6px 8px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:4px;font-size:11px">
        <span style="flex:1">📄 ${_e(d.name)} <span style="color:#94A3B8">· ${kb} KB · ${_e(d.uploaded_at || '')}</span></span>
        <button onclick="VendorsPage.openDoc('${_e(d.path).replace(/'/g,"\\'")}')" style="padding:2px 8px;background:#fff;border:1px solid #E2E8F0;border-radius:3px;font-size:10px;cursor:pointer">Open</button>
        <button onclick="VendorsPage.deleteDoc('${_e(d.name).replace(/'/g,"\\'")}')" style="padding:2px 8px;background:#FEF2F2;border:1px solid #FECACA;color:#DC2626;border-radius:3px;font-size:10px;cursor:pointer">Remove</button>
      </div>`;
    });
    html += '</div>';
    holder.innerHTML = html;
  }

  async function save() {
    const data = {
      id: document.getElementById('v_id').value || undefined,
      name:              document.getElementById('v_name').value.trim(),
      legal_name:        document.getElementById('v_legal_name').value.trim(),
      tax_id:            document.getElementById('v_tax_id').value.trim(),
      tax_classification:document.getElementById('v_tax_classification').value,
      contact_name:      document.getElementById('v_contact_name').value.trim(),
      email:             document.getElementById('v_email').value.trim(),
      phone:             document.getElementById('v_phone').value.trim(),
      website:           document.getElementById('v_website').value.trim(),
      address_line1:     document.getElementById('v_address_line1').value.trim(),
      address_line2:     document.getElementById('v_address_line2').value.trim(),
      city:              document.getElementById('v_city').value.trim(),
      state:             document.getElementById('v_state').value.trim(),
      postal_code:       document.getElementById('v_postal_code').value.trim(),
      country:           document.getElementById('v_country').value.trim(),
      bank_name:         document.getElementById('v_bank_name').value.trim(),
      bank_account:      document.getElementById('v_bank_account').value.trim(),
      bank_routing:      document.getElementById('v_bank_routing').value.trim(),
      payment_terms:     document.getElementById('v_payment_terms').value.trim(),
      currency:          document.getElementById('v_currency').value.trim() || 'USD',
      status:            document.getElementById('v_status').value || 'active',
      notes:             document.getElementById('v_notes').value.trim(),
    };
    if (!data.name) { App.showError('Vendor name is required'); return; }
    App.showSpinner();
    try {
      const res = await API.saveVendor(data);
      if (!res.success) { App.showError(res.error || 'Save failed'); return; }
      App.showToast(data.id ? 'Vendor updated' : 'Vendor created');
      // Reload and reopen in edit mode so the user can upload docs immediately
      _vendors = await API.getVendors();
      const c = document.getElementById('vendorsContent'); if (c) render(c);
      if (!data.id) openForm(res.id);
      else {
        const fresh = _vendors.find(x => x.id === data.id);
        if (fresh) _renderDocs(fresh);
      }
    } catch (e) { App.showError('Error: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  async function confirmDelete(id) {
    const v = _vendors.find(x => x.id === id);
    if (!v) return;
    if (!confirm(`Delete vendor "${v.name}"? This also removes any uploaded documents.`)) return;
    try {
      const res = await API.deleteVendor(id);
      if (!res.success) { App.showError(res.error || 'Delete failed'); return; }
      App.showToast('Vendor deleted');
      await load();
    } catch (e) { App.showError('Error: ' + e.message); }
  }

  async function uploadDoc() {
    const id = document.getElementById('v_id').value;
    if (!id) { App.showError('Save the vendor first'); return; }
    App.showSpinner();
    try {
      const res = await API.uploadVendorDoc(id);
      if (!res.success) {
        if (!res.cancelled) App.showError(res.error || 'Upload failed');
        return;
      }
      App.showToast('Document uploaded');
      _vendors = await API.getVendors();
      const fresh = _vendors.find(x => x.id === id);
      if (fresh) _renderDocs(fresh);
      const c = document.getElementById('vendorsContent'); if (c) render(c);
    } catch (e) { App.showError('Error: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  async function deleteDoc(filename) {
    const id = document.getElementById('v_id').value;
    if (!id) return;
    if (!confirm(`Remove document "${filename}"?`)) return;
    try {
      const res = await API.deleteVendorDoc(id, filename);
      if (!res.success) { App.showError(res.error || 'Remove failed'); return; }
      App.showToast('Document removed');
      _vendors = await API.getVendors();
      const fresh = _vendors.find(x => x.id === id);
      if (fresh) _renderDocs(fresh);
      const c = document.getElementById('vendorsContent'); if (c) render(c);
    } catch (e) { App.showError('Error: ' + e.message); }
  }

  async function openDoc(path) {
    try { await API.openVendorDoc(path); } catch (e) { App.showError('Error: ' + e.message); }
  }

  async function importFromAp() {
    if (!confirm('Import distinct vendor names from rows hitting Accounts Payable in the 2025 QB CSV?\n\nExisting vendors (matched by name) will be skipped.')) return;
    App.showSpinner();
    try {
      const res = await API.importVendorsFromApCsv();
      if (!res.success) { App.showError(res.error || 'Import failed'); return; }
      App.showToast(`Imported ${res.inserted} new vendors (${res.skipped_existing} already existed).`);
      await load();
    } catch (e) { App.showError('Error: ' + e.message); }
    finally { App.hideSpinner(); }
  }

  function _e(s) { const d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }

  window.VendorsPage = {
    load, setSearch, setStatusFilter,
    openForm, closeForm, save, confirmDelete,
    uploadDoc, deleteDoc, openDoc, importFromAp,
  };
})();
