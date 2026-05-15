/**
 * contracts.js — Contracts Management page
 * Supports Vendor and Client contracts with full CRUD.
 */
const ContractsPage = (() => {
  let _contracts = [];
  let _filter = 'all'; // 'all', 'vendor', 'client'
  let _editingId = null;

  async function load() {
    window.App.showSpinner();
    try {
      const data = await API.getContracts();
      _contracts = Array.isArray(data) ? data : [];
      render();
    } catch (e) {
      window.App.showError('Failed to load contracts: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  function render() {
    document.getElementById('contractsEmpty').style.display = _contracts.length ? 'none' : '';
    document.getElementById('contractsDashboard').style.display = _contracts.length ? '' : 'none';

    renderKpis();
    renderTable();
  }

  function renderKpis() {
    const container = document.getElementById('contractsKpiRow');
    if (!container) return;

    const total = _contracts.length;
    const vendors = _contracts.filter(c => c.type === 'vendor').length;
    const clients = _contracts.filter(c => c.type === 'client').length;
    const active = _contracts.filter(c => c.status === 'active').length;
    const expiring = _contracts.filter(c => {
      if (!c.end_date || c.status !== 'active') return false;
      const end = new Date(c.end_date);
      const now = new Date();
      const diff = (end - now) / (1000 * 60 * 60 * 24);
      return diff >= 0 && diff <= 90;
    }).length;
    const totalValue = _contracts.reduce((s, c) => s + (parseFloat(c.annual_value) || 0), 0);

    container.innerHTML = `
      <div class="kpi-card blue">
        <div class="kpi-label">Total Contracts</div>
        <div class="kpi-value">${total}</div>
        <div class="kpi-sub">${vendors} vendor · ${clients} client</div>
      </div>
      <div class="kpi-card green">
        <div class="kpi-label">Active Contracts</div>
        <div class="kpi-value">${active}</div>
        <div class="kpi-sub">${total - active} inactive/expired</div>
      </div>
      <div class="kpi-card yellow">
        <div class="kpi-label">Expiring Soon</div>
        <div class="kpi-value">${expiring}</div>
        <div class="kpi-sub">Within 90 days</div>
      </div>
      <div class="kpi-card blue">
        <div class="kpi-label">Total Annual Value</div>
        <div class="kpi-value">$${totalValue.toLocaleString(undefined, {maximumFractionDigits: 0})}</div>
      </div>
    `;
  }

  function renderTable() {
    const container = document.getElementById('contractsTableBody');
    if (!container) return;

    let filtered = _contracts;
    if (_filter === 'vendor') filtered = _contracts.filter(c => c.type === 'vendor');
    if (_filter === 'client') filtered = _contracts.filter(c => c.type === 'client');

    // Sort: active first, then by end_date ascending
    filtered.sort((a, b) => {
      if (a.status === 'active' && b.status !== 'active') return -1;
      if (a.status !== 'active' && b.status === 'active') return 1;
      return (a.end_date || '').localeCompare(b.end_date || '');
    });

    // Update filter tab highlight
    document.querySelectorAll('.contracts-filter-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.filter === _filter);
    });

    if (!filtered.length) {
      container.innerHTML = `<tr><td colspan="10" style="text-align:center;padding:40px;color:#999;font-size:13px">No ${_filter === 'all' ? '' : _filter + ' '}contracts found. Click "Add Contract" to create one.</td></tr>`;
      return;
    }

    container.innerHTML = filtered.map(c => {
      const statusColors = {
        active: { bg: '#DCFCE7', text: '#16A34A', label: 'Active' },
        expired: { bg: '#FEE2E2', text: '#DC2626', label: 'Expired' },
        pending: { bg: '#FEF3C7', text: '#D97706', label: 'Pending' },
        terminated: { bg: '#F3F4F6', text: '#6B7280', label: 'Terminated' },
      };
      const st = statusColors[c.status] || statusColors.pending;
      const typeLabel = c.type === 'vendor' ? 'Vendor' : 'Client';
      const typeBg = c.type === 'vendor' ? '#EFF6FF' : '#F0FDF4';
      const typeColor = c.type === 'vendor' ? '#2563EB' : '#16A34A';

      // Expiring soon indicator
      let expiringBadge = '';
      if (c.status === 'active' && c.end_date) {
        const diff = (new Date(c.end_date) - new Date()) / (1000 * 60 * 60 * 24);
        if (diff >= 0 && diff <= 90) {
          expiringBadge = `<span style="display:inline-block;background:#FEF3C7;color:#D97706;font-size:9px;padding:1px 6px;border-radius:8px;margin-left:4px;font-weight:600">EXPIRING</span>`;
        }
      }

      return `
        <tr style="border-bottom:1px solid #F3F4F6;cursor:pointer" onclick="window.ContractsPage.editContract('${c.id}')">
          <td style="padding:12px 8px">
            <span style="display:inline-block;background:${typeBg};color:${typeColor};font-size:10px;font-weight:700;padding:3px 10px;border-radius:12px;text-transform:uppercase;letter-spacing:0.5px">${typeLabel}</span>
          </td>
          <td style="padding:12px 8px;font-weight:600;font-size:13px">${_esc(c.company || '')}${expiringBadge}</td>
          <td style="padding:12px 8px;font-size:12px;color:#555">${_esc(c.contract_number || '—')}</td>
          <td style="padding:12px 8px;font-size:12px">${_fmtDate(c.start_date)}</td>
          <td style="padding:12px 8px;font-size:12px">${_fmtDate(c.end_date)}</td>
          <td style="padding:12px 8px;text-align:right;font-size:12px;font-weight:600">${c.annual_value ? '$' + parseFloat(c.annual_value).toLocaleString(undefined, {maximumFractionDigits: 0}) : '—'}</td>
          <td style="padding:12px 8px">
            <span style="display:inline-block;background:${st.bg};color:${st.text};font-size:10px;font-weight:700;padding:3px 10px;border-radius:12px">${st.label}</span>
          </td>
          <td style="padding:12px 8px;font-size:12px;color:#555;max-width:200px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${_esc(c.contact_name || '—')}</td>
          <td style="padding:12px 8px;text-align:center;font-size:12px;color:#555">
            ${(c.documents && c.documents.length) ? `<span style="display:inline-flex;align-items:center;gap:3px;color:#2563EB;font-weight:600;font-size:11px" title="${c.documents.length} document(s) attached">&#x1F4CE; ${c.documents.length}</span>` : '—'}
          </td>
          <td style="padding:12px 8px;text-align:center">
            <button onclick="event.stopPropagation();window.ContractsPage.deleteContract('${c.id}')" style="background:none;border:none;color:#DC2626;cursor:pointer;font-size:14px;padding:4px 8px;border-radius:4px;transition:background 0.15s" onmouseover="this.style.background='#FEE2E2'" onmouseout="this.style.background='none'" title="Delete contract">&#x2715;</button>
          </td>
        </tr>`;
    }).join('');
  }

  function _esc(str) {
    const d = document.createElement('div');
    d.textContent = str;
    return d.innerHTML;
  }

  function _fmtDate(d) {
    if (!d) return '—';
    const dt = new Date(d + 'T00:00:00');
    return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function setFilter(f) {
    _filter = f;
    renderTable();
  }

  function showAddForm() {
    _editingId = null;
    _populateForm({
      type: 'vendor',
      company: '',
      contract_number: '',
      start_date: '',
      end_date: '',
      annual_value: '',
      status: 'active',
      description: '',
      scope: '',
      contact_name: '',
      contact_email: '',
      contact_phone: '',
      payment_terms: '',
      auto_renew: false,
      notes: '',
      documents: [],
    });
    document.getElementById('contractFormTitle').textContent = 'Add New Contract';
    document.getElementById('contractFormModal').classList.add('active');
  }

  function editContract(id) {
    const c = _contracts.find(x => x.id === id);
    if (!c) return;
    _editingId = id;
    _populateForm(c);
    document.getElementById('contractFormTitle').textContent = 'Edit Contract';
    document.getElementById('contractFormModal').classList.add('active');
  }

  function _populateForm(c) {
    document.getElementById('cfType').value = c.type || 'vendor';
    document.getElementById('cfCompany').value = c.company || '';
    document.getElementById('cfNumber').value = c.contract_number || '';
    document.getElementById('cfStartDate').value = c.start_date || '';
    document.getElementById('cfEndDate').value = c.end_date || '';
    document.getElementById('cfValue').value = c.annual_value || '';
    document.getElementById('cfStatus').value = c.status || 'active';
    document.getElementById('cfDescription').value = c.description || '';
    document.getElementById('cfScope').value = c.scope || '';
    document.getElementById('cfContactName').value = c.contact_name || '';
    document.getElementById('cfContactEmail').value = c.contact_email || '';
    document.getElementById('cfContactPhone').value = c.contact_phone || '';
    document.getElementById('cfPaymentTerms').value = c.payment_terms || '';
    document.getElementById('cfAutoRenew').checked = !!c.auto_renew;
    document.getElementById('cfNotes').value = c.notes || '';

    // Render attached documents with upload + delete
    _renderDocsList(c);
  }

  function closeForm() {
    document.getElementById('contractFormModal').classList.remove('active');
    _editingId = null;
  }

  async function saveForm() {
    const company = document.getElementById('cfCompany').value.trim();
    if (!company) {
      window.App.showError('Company name is required.');
      return;
    }

    const contract = {
      id: _editingId || undefined,
      type: document.getElementById('cfType').value,
      company: company,
      contract_number: document.getElementById('cfNumber').value.trim(),
      start_date: document.getElementById('cfStartDate').value,
      end_date: document.getElementById('cfEndDate').value,
      annual_value: document.getElementById('cfValue').value,
      status: document.getElementById('cfStatus').value,
      description: document.getElementById('cfDescription').value.trim(),
      scope: document.getElementById('cfScope').value.trim(),
      contact_name: document.getElementById('cfContactName').value.trim(),
      contact_email: document.getElementById('cfContactEmail').value.trim(),
      contact_phone: document.getElementById('cfContactPhone').value.trim(),
      payment_terms: document.getElementById('cfPaymentTerms').value.trim(),
      auto_renew: document.getElementById('cfAutoRenew').checked,
      notes: document.getElementById('cfNotes').value.trim(),
    };

    window.App.showSpinner();
    try {
      const result = await API.saveContract(contract);
      if (result.success) {
        closeForm();
        window.App.showToast(_editingId ? 'Contract updated' : 'Contract added');
        await load();
      } else {
        window.App.showError(result.error || 'Failed to save contract');
      }
    } catch (e) {
      window.App.showError('Save failed: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  async function deleteContract(id) {
    const c = _contracts.find(x => x.id === id);
    if (!c) return;
    if (!confirm(`Delete contract for "${c.company}"? This cannot be undone.`)) return;

    window.App.showSpinner();
    try {
      const result = await API.deleteContract(id);
      if (result.success) {
        window.App.showToast('Contract deleted');
        await load();
      }
    } catch (e) {
      window.App.showError('Delete failed: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  function _renderDocsList(c) {
    const docsContainer = document.getElementById('cfDocumentsList');
    const docsSection = document.getElementById('cfDocumentsSection');
    if (!docsContainer || !docsSection) return;

    const docs = c.documents || [];
    const contractId = c.id || _editingId;
    docsSection.style.display = '';

    if (!contractId) {
      docsContainer.innerHTML = '<div style="color:#9CA3AF;font-size:12px;padding:8px 0;font-style:italic">Save the contract first to attach documents.</div>';
      return;
    }

    let html = '';
    html += `<div style="margin-bottom:10px" id="cfUploadBtnWrap"></div>`;

    if (docs.length > 0) {
      docs.forEach((d, idx) => {
        const ext = (d.name.split('.').pop() || '').toLowerCase();
        const icon = ext === 'pdf' ? '&#x1F4C4;' : ext === 'xlsx' || ext === 'xls' ? '&#x1F4CA;' : ext === 'jpg' || ext === 'png' ? '&#x1F5BC;' : '&#x1F4CE;';
        const uploadDate = d.uploaded_at ? new Date(d.uploaded_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
        html += `<div class="cf-doc-row" data-idx="${idx}" style="display:flex;align-items:center;gap:8px;padding:8px 12px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:6px;margin-bottom:6px;transition:background 0.15s" onmouseover="this.style.background='#EFF6FF'" onmouseout="this.style.background='#F8FAFC'">
          <span style="font-size:16px">${icon}</span>
          <span class="cf-doc-open" data-idx="${idx}" style="font-size:12px;color:#1E40AF;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;text-decoration:underline" title="Click to open: ${_esc(d.name)}">${_esc(d.name)}</span>
          <span style="font-size:9px;color:#94A3B8;text-transform:uppercase;font-weight:600;min-width:30px">${ext}</span>
          ${uploadDate ? `<span style="font-size:9px;color:#94A3B8;min-width:70px">${uploadDate}</span>` : ''}
          <button class="cf-doc-del" data-idx="${idx}"
            style="background:none;border:1px solid #FCA5A5;color:#DC2626;cursor:pointer;font-size:11px;padding:3px 8px;border-radius:4px;font-weight:600;transition:all 0.15s;white-space:nowrap"
            onmouseover="this.style.background='#FEE2E2'" onmouseout="this.style.background='none'"
            title="Delete this document">Delete</button>
        </div>`;
      });
    } else {
      html += '<div style="color:#9CA3AF;font-size:12px;padding:8px 0;font-style:italic">No documents attached — click Upload to add files</div>';
    }

    docsContainer.innerHTML = html;

    // Attach upload button via event listener (avoids inline onclick with IDs)
    const wrap = document.getElementById('cfUploadBtnWrap');
    if (wrap) {
      const btn = document.createElement('button');
      btn.innerHTML = '&#x1F4CE; Upload Document';
      btn.style.cssText = 'display:inline-flex;align-items:center;gap:6px;padding:8px 16px;background:#2563EB;color:#fff;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer';
      btn.addEventListener('click', () => uploadDoc(contractId));
      wrap.appendChild(btn);
      const span = document.createElement('span');
      span.style.cssText = 'font-size:10px;color:#9CA3AF;margin-left:8px';
      span.textContent = `${docs.length} document${docs.length !== 1 ? 's' : ''} attached`;
      wrap.appendChild(span);
    }

    // Attach open handlers via event delegation (avoids path in inline onclick)
    docsContainer.querySelectorAll('.cf-doc-open').forEach(el => {
      const idx = parseInt(el.dataset.idx);
      el.addEventListener('click', () => openDocument(docs[idx].path));
    });

    // Attach delete handlers
    docsContainer.querySelectorAll('.cf-doc-del').forEach(el => {
      const idx = parseInt(el.dataset.idx);
      el.addEventListener('click', (e) => { e.stopPropagation(); deleteDoc(contractId, docs[idx].name); });
    });
  }

  async function uploadDoc(contractId) {
    if (!contractId) {
      window.App.showError('Please save the contract first before uploading documents.');
      return;
    }
    try {
      const result = await API.uploadContractDoc(contractId);
      if (result.cancelled) return;
      if (result.success) {
        window.App.showToast('Document uploaded');
        // Reload contract data and re-render docs
        const data = await API.getContracts();
        _contracts = Array.isArray(data) ? data : [];
        const updated = _contracts.find(c => c.id === contractId);
        if (updated) _renderDocsList(updated);
        renderTable(); // refresh table doc count
      } else {
        window.App.showError(result.error || 'Upload failed');
      }
    } catch (e) {
      window.App.showError('Upload failed: ' + e.message);
    }
  }

  async function deleteDoc(contractId, filename) {
    if (!confirm(`Delete document "${filename}"? This cannot be undone.`)) return;
    try {
      const result = await API.deleteContractDoc(contractId, filename);
      if (result.success) {
        window.App.showToast('Document deleted');
        const data = await API.getContracts();
        _contracts = Array.isArray(data) ? data : [];
        const updated = _contracts.find(c => c.id === contractId);
        if (updated) _renderDocsList(updated);
        renderTable();
      } else {
        window.App.showError(result.error || 'Delete failed');
      }
    } catch (e) {
      window.App.showError('Delete failed: ' + e.message);
    }
  }

  async function openDocument(filePath) {
    try {
      const result = await API.openContractDocument(filePath);
      if (!result.success) {
        window.App.showError(result.error || 'Failed to open document');
      }
    } catch (e) {
      window.App.showError('Failed to open document: ' + e.message);
    }
  }

  // Expose for inline handlers
  window.ContractsPage = { load, setFilter, showAddForm, editContract, closeForm, saveForm, deleteContract, openDocument, uploadDoc, deleteDoc };

  return { load };
})();
