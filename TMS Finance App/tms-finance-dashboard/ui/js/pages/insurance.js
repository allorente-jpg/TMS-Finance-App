/**
 * insurance.js — Insurance, Bonds, Certificates & Licenses Management page
 * Supports insurance policies, surety bonds, certificates, and licenses with full CRUD.
 */
const InsurancePage = (() => {
  let _items = [];
  let _filter = 'all'; // 'all', 'insurance', 'bond', 'certificate', 'license'
  let _editingId = null;

  async function load() {
    window.App.showSpinner();
    try {
      const data = await API.getInsurance();
      _items = Array.isArray(data) ? data : [];
      render();
    } catch (e) {
      window.App.showError('Failed to load data: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  function render() {
    document.getElementById('insuranceEmpty').style.display = _items.length ? 'none' : '';
    document.getElementById('insuranceDashboard').style.display = _items.length ? '' : 'none';
    renderKpis();
    renderTable();
  }

  function renderKpis() {
    const container = document.getElementById('insuranceKpiRow');
    if (!container) return;

    const policies = _items.filter(i => i.category === 'insurance');
    const bonds = _items.filter(i => i.category === 'bond');
    const certs = _items.filter(i => i.category === 'certificate');
    const lics = _items.filter(i => i.category === 'license');
    const active = _items.filter(i => i.status === 'active').length;
    const totalPremium = _items.reduce((s, i) => s + (parseFloat(i.annual_premium) || 0), 0);

    const expiringSoon = _items.filter(i => {
      if (!i.expiration_date || i.status !== 'active') return false;
      const diff = (new Date(i.expiration_date) - new Date()) / (1000 * 60 * 60 * 24);
      return diff >= 0 && diff <= 90;
    }).length;

    container.innerHTML = `
      <div class="kpi-card blue">
        <div class="kpi-label">Total Items</div>
        <div class="kpi-value">${_items.length}</div>
        <div class="kpi-sub">${policies.length} policies · ${bonds.length} bonds · ${certs.length} certs · ${lics.length} licenses</div>
      </div>
      <div class="kpi-card green">
        <div class="kpi-label">Active</div>
        <div class="kpi-value">${active}</div>
        <div class="kpi-sub">${expiringSoon > 0 ? `<span style="color:#D97706;font-weight:600">${expiringSoon} expiring soon</span>` : 'All current'}</div>
      </div>
      <div class="kpi-card yellow">
        <div class="kpi-label">Total Annual Cost</div>
        <div class="kpi-value">$${totalPremium.toLocaleString(undefined, {maximumFractionDigits: 0})}</div>
      </div>
      <div class="kpi-card red">
        <div class="kpi-label">Expired</div>
        <div class="kpi-value">${_items.filter(i => i.status === 'expired').length}</div>
        <div class="kpi-sub">Needs renewal</div>
      </div>
    `;
  }

  function renderTable() {
    const container = document.getElementById('insuranceTableBody');
    if (!container) return;

    let filtered = _items;
    if (_filter !== 'all') filtered = _items.filter(i => i.category === _filter);

    // Sort: active first, then by expiration_date ascending
    filtered.sort((a, b) => {
      if (a.status === 'active' && b.status !== 'active') return -1;
      if (a.status !== 'active' && b.status === 'active') return 1;
      return (a.expiration_date || '').localeCompare(b.expiration_date || '');
    });

    // Update filter tab highlights
    document.querySelectorAll('.insurance-filter-tab').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.filter === _filter);
    });

    const filterLabel = { all: '', insurance: 'insurance policies', bond: 'bonds', certificate: 'certificates', license: 'licenses' };
    if (!filtered.length) {
      container.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:40px;color:#999;font-size:13px">No ${filterLabel[_filter] || 'items'} found. Click "Add Item" to create one.</td></tr>`;
      return;
    }

    container.innerHTML = filtered.map(item => {
      const statusColors = {
        active:   { bg: '#DCFCE7', text: '#16A34A', label: 'Active' },
        expired:  { bg: '#FEE2E2', text: '#DC2626', label: 'Expired' },
        pending:  { bg: '#FEF3C7', text: '#D97706', label: 'Pending Renewal' },
        cancelled:{ bg: '#F3F4F6', text: '#6B7280', label: 'Cancelled' },
      };
      const st = statusColors[item.status] || statusColors.pending;

      const catStyles = {
        insurance:   { label: 'Policy',      bg: '#EFF6FF', color: '#2563EB' },
        bond:        { label: 'Bond',        bg: '#FDF2F8', color: '#DB2777' },
        certificate: { label: 'Certificate', bg: '#F0FDF4', color: '#16A34A' },
        license:     { label: 'License',     bg: '#FFFBEB', color: '#D97706' },
      };
      const cs = catStyles[item.category] || catStyles.insurance;

      // Expiring indicator
      let expiringBadge = '';
      if (item.status === 'active' && item.expiration_date) {
        const diff = (new Date(item.expiration_date) - new Date()) / (1000 * 60 * 60 * 24);
        if (diff >= 0 && diff <= 90) {
          expiringBadge = `<span style="display:inline-block;background:#FEF3C7;color:#D97706;font-size:9px;padding:1px 6px;border-radius:8px;margin-left:4px;font-weight:600">RENEW SOON</span>`;
        }
      }

      // Description / type name
      const typeName = _getTypeName(item);
      // Carrier / company name
      const entityName = _getEntityName(item);
      // Number
      const itemNumber = item.policy_number || item.bond_number || item.certificate_number || item.license_number || '—';

      const premiumLabel = item.annual_premium
        ? '$' + parseFloat(item.annual_premium).toLocaleString(undefined, {maximumFractionDigits: 0})
        : '—';

      // Coverage / bond amount (only for insurance/bonds)
      let valueLabel = '—';
      if (item.category === 'insurance' && item.coverage_limit) {
        valueLabel = '$' + parseFloat(item.coverage_limit).toLocaleString(undefined, {maximumFractionDigits: 0});
      } else if (item.category === 'bond' && item.bond_amount) {
        valueLabel = '$' + parseFloat(item.bond_amount).toLocaleString(undefined, {maximumFractionDigits: 0});
      }

      return `
        <tr style="border-bottom:1px solid #F3F4F6;cursor:pointer" onclick="window.InsurancePage.editItem('${item.id}')">
          <td style="padding:12px 8px">
            <span style="display:inline-block;background:${cs.bg};color:${cs.color};font-size:10px;font-weight:700;padding:3px 10px;border-radius:12px;text-transform:uppercase;letter-spacing:0.5px">${cs.label}</span>
          </td>
          <td style="padding:12px 8px;font-size:12px;color:#374151">${_esc(typeName)}</td>
          <td style="padding:12px 8px;font-weight:600;font-size:13px">${_esc(entityName)}${expiringBadge}</td>
          <td style="padding:12px 8px;font-size:12px;color:#555">${_esc(itemNumber)}</td>
          <td style="padding:12px 8px;text-align:right;font-size:12px;font-weight:600">${valueLabel}</td>
          <td style="padding:12px 8px;text-align:right;font-size:12px">${premiumLabel}</td>
          <td style="padding:12px 8px;font-size:12px">${_fmtDate(item.effective_date)}</td>
          <td style="padding:12px 8px;font-size:12px">${_fmtDate(item.expiration_date)}</td>
          <td style="padding:12px 8px">
            <span style="display:inline-block;background:${st.bg};color:${st.text};font-size:10px;font-weight:700;padding:3px 10px;border-radius:12px">${st.label}</span>
          </td>
          <td style="padding:12px 8px;text-align:center">
            <button onclick="event.stopPropagation();window.InsurancePage.deleteItem('${item.id}')" style="background:none;border:none;color:#DC2626;cursor:pointer;font-size:14px;padding:4px 8px;border-radius:4px;transition:background 0.15s" onmouseover="this.style.background='#FEE2E2'" onmouseout="this.style.background='none'" title="Delete">&#x2715;</button>
          </td>
        </tr>`;
    }).join('');
  }

  function _getTypeName(item) {
    if (item.category === 'insurance') return item.policy_type || '—';
    if (item.category === 'bond') return item.bond_type || '—';
    if (item.category === 'certificate') return item.certificate_type || item.coverage_description || '—';
    if (item.category === 'license') return item.license_type || item.coverage_description || '—';
    return '—';
  }

  function _getEntityName(item) {
    if (item.category === 'insurance') return item.carrier || '';
    if (item.category === 'bond') return item.surety_company || '';
    if (item.category === 'certificate') return item.company || item.named_insured || '';
    if (item.category === 'license') return item.company || item.named_insured || '';
    return '';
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

  // ─── Form ──────────────────────────────────────────────────────────────

  function showAddForm() {
    _editingId = null;
    _setCategory('insurance');
    _populateForm({
      category: 'insurance',
      status: 'active',
      policy_type: '', carrier: '', policy_number: '', named_insured: '', additional_insured: '',
      coverage_limit: '', deductible: '', coverage_description: '',
      bond_type: '', surety_company: '', bond_number: '', obligee: '', principal: '', bond_amount: '',
      certificate_type: '', certificate_number: '', license_type: '', license_number: '',
      company: '', issuing_body: '',
      annual_premium: '', effective_date: '', expiration_date: '',
      agent_name: '', agent_phone: '', agent_email: '', claims_phone: '',
      auto_renew: false, notes: '',
    });
    document.getElementById('insFormTitle').textContent = 'Add New Item';
    document.getElementById('insuranceFormModal').classList.add('active');
  }

  function editItem(id) {
    const item = _items.find(x => x.id === id);
    if (!item) return;
    _editingId = id;
    _setCategory(item.category || 'insurance');
    _populateForm(item);
    const labels = { insurance: 'Edit Insurance Policy', bond: 'Edit Bond', certificate: 'Edit Certificate', license: 'Edit License' };
    document.getElementById('insFormTitle').textContent = labels[item.category] || 'Edit Item';
    document.getElementById('insuranceFormModal').classList.add('active');
  }

  function _setCategory(cat) {
    document.getElementById('insFormPolicyFields').style.display = cat === 'insurance' ? 'grid' : 'none';
    document.getElementById('insFormBondFields').style.display = cat === 'bond' ? 'grid' : 'none';
    document.getElementById('insFormCertFields').style.display = cat === 'certificate' ? 'grid' : 'none';
    document.getElementById('insFormLicFields').style.display = cat === 'license' ? 'grid' : 'none';
  }

  function onCategoryChange() {
    _setCategory(document.getElementById('ifCategory').value);
  }

  function _populateForm(item) {
    document.getElementById('ifCategory').value = item.category || 'insurance';
    document.getElementById('ifStatus').value = item.status || 'active';
    // Policy fields
    document.getElementById('ifPolicyType').value = item.policy_type || '';
    document.getElementById('ifCarrier').value = item.carrier || '';
    document.getElementById('ifPolicyNumber').value = item.policy_number || '';
    document.getElementById('ifNamedInsured').value = item.named_insured || '';
    document.getElementById('ifAdditionalInsured').value = item.additional_insured || '';
    document.getElementById('ifCoverageLimit').value = item.coverage_limit || '';
    document.getElementById('ifDeductible').value = item.deductible || '';
    document.getElementById('ifCoverageDesc').value = item.coverage_description || '';
    // Bond fields
    document.getElementById('ifBondType').value = item.bond_type || '';
    document.getElementById('ifSuretyCompany').value = item.surety_company || '';
    document.getElementById('ifBondNumber').value = item.bond_number || '';
    document.getElementById('ifObligee').value = item.obligee || '';
    document.getElementById('ifPrincipal').value = item.principal || '';
    document.getElementById('ifBondAmount').value = item.bond_amount || '';
    // Certificate fields
    document.getElementById('ifCertType').value = item.certificate_type || '';
    document.getElementById('ifCertCompany').value = item.company || '';
    document.getElementById('ifCertNumber').value = item.certificate_number || '';
    document.getElementById('ifCertIssuer').value = (item.category === 'certificate' ? item.issuing_body : '') || '';
    // License fields
    document.getElementById('ifLicType').value = item.license_type || '';
    document.getElementById('ifLicCompany').value = (item.category === 'license' ? item.company : '') || '';
    document.getElementById('ifLicNumber').value = item.license_number || '';
    document.getElementById('ifLicIssuer').value = (item.category === 'license' ? item.issuing_body : '') || '';
    // Shared fields
    document.getElementById('ifPremium').value = item.annual_premium || '';
    document.getElementById('ifEffectiveDate').value = item.effective_date || '';
    document.getElementById('ifExpirationDate').value = item.expiration_date || '';
    document.getElementById('ifAgentName').value = item.agent_name || '';
    document.getElementById('ifAgentPhone').value = item.agent_phone || '';
    document.getElementById('ifAgentEmail').value = item.agent_email || '';
    document.getElementById('ifClaimsPhone').value = item.claims_phone || '';
    document.getElementById('ifAutoRenew').checked = !!item.auto_renew;
    document.getElementById('ifNotes').value = item.notes || '';

    // Render attached documents
    _renderInsDocsList(item);
  }

  function closeForm() {
    document.getElementById('insuranceFormModal').classList.remove('active');
    _editingId = null;
  }

  async function saveForm() {
    const category = document.getElementById('ifCategory').value;

    // Validate required fields per category
    if (category === 'insurance') {
      if (!document.getElementById('ifCarrier').value.trim()) { window.App.showError('Carrier / Insurer name is required.'); return; }
    } else if (category === 'bond') {
      if (!document.getElementById('ifSuretyCompany').value.trim()) { window.App.showError('Surety company name is required.'); return; }
    } else if (category === 'certificate') {
      if (!document.getElementById('ifCertType').value.trim()) { window.App.showError('Certificate type is required.'); return; }
    } else if (category === 'license') {
      if (!document.getElementById('ifLicType').value.trim()) { window.App.showError('License type is required.'); return; }
    }

    const item = {
      id: _editingId || undefined,
      category: category,
      status: document.getElementById('ifStatus').value,
      // Policy
      policy_type: document.getElementById('ifPolicyType').value,
      carrier: document.getElementById('ifCarrier').value.trim(),
      policy_number: document.getElementById('ifPolicyNumber').value.trim(),
      named_insured: document.getElementById('ifNamedInsured').value.trim(),
      additional_insured: document.getElementById('ifAdditionalInsured').value.trim(),
      coverage_limit: document.getElementById('ifCoverageLimit').value,
      deductible: document.getElementById('ifDeductible').value,
      coverage_description: document.getElementById('ifCoverageDesc').value.trim(),
      // Bond
      bond_type: document.getElementById('ifBondType').value,
      surety_company: document.getElementById('ifSuretyCompany').value.trim(),
      bond_number: document.getElementById('ifBondNumber').value.trim(),
      obligee: document.getElementById('ifObligee').value.trim(),
      principal: document.getElementById('ifPrincipal').value.trim(),
      bond_amount: document.getElementById('ifBondAmount').value,
      // Certificate
      certificate_type: document.getElementById('ifCertType').value.trim(),
      certificate_number: document.getElementById('ifCertNumber').value.trim(),
      // License
      license_type: document.getElementById('ifLicType').value.trim(),
      license_number: document.getElementById('ifLicNumber').value.trim(),
      // Company / Issuer (shared by cert & license)
      company: (category === 'certificate' ? document.getElementById('ifCertCompany').value.trim() : document.getElementById('ifLicCompany').value.trim()) || '',
      issuing_body: (category === 'certificate' ? document.getElementById('ifCertIssuer').value.trim() : document.getElementById('ifLicIssuer').value.trim()) || '',
      // Shared
      annual_premium: document.getElementById('ifPremium').value,
      effective_date: document.getElementById('ifEffectiveDate').value,
      expiration_date: document.getElementById('ifExpirationDate').value,
      agent_name: document.getElementById('ifAgentName').value.trim(),
      agent_phone: document.getElementById('ifAgentPhone').value.trim(),
      agent_email: document.getElementById('ifAgentEmail').value.trim(),
      claims_phone: document.getElementById('ifClaimsPhone').value.trim(),
      auto_renew: document.getElementById('ifAutoRenew').checked,
      notes: document.getElementById('ifNotes').value.trim(),
    };

    window.App.showSpinner();
    try {
      const result = await API.saveInsuranceItem(item);
      if (result.success) {
        closeForm();
        window.App.showToast(_editingId ? 'Updated successfully' : 'Added successfully');
        await load();
      } else {
        window.App.showError(result.error || 'Failed to save');
      }
    } catch (e) {
      window.App.showError('Save failed: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  async function deleteItem(id) {
    const item = _items.find(x => x.id === id);
    if (!item) return;
    const label = item.carrier || item.surety_company || item.certificate_type || item.license_type || 'this item';
    if (!confirm(`Delete "${label}"? This cannot be undone.`)) return;

    window.App.showSpinner();
    try {
      const result = await API.deleteInsuranceItem(id);
      if (result.success) {
        window.App.showToast('Deleted successfully');
        await load();
      }
    } catch (e) {
      window.App.showError('Delete failed: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  // ─── Document management ──────────────────────────────────────────────

  function _escAttr(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function _renderInsDocsList(item) {
    const container = document.getElementById('ifDocumentsList');
    if (!container) return;

    const docs = item.documents || [];
    const itemId = item.id || _editingId;

    // No ID yet = new unsaved record
    if (!itemId) {
      container.innerHTML = '<div style="color:#9CA3AF;font-size:12px;padding:8px 0;font-style:italic">Save the record first to attach documents.</div>';
      return;
    }

    let html = '';

    // Upload button
    const uploadBtn = document.createElement('div');
    html += `<div style="margin-bottom:10px" id="ifUploadBtnWrap"></div>`;

    if (docs.length > 0) {
      docs.forEach((d, idx) => {
        const ext = (d.name.split('.').pop() || '').toLowerCase();
        const icon = ext === 'pdf' ? '&#x1F4C4;' : ext === 'xlsx' || ext === 'xls' ? '&#x1F4CA;' : ext === 'jpg' || ext === 'png' ? '&#x1F5BC;' : '&#x1F4CE;';
        const uploadDate = d.uploaded_at ? new Date(d.uploaded_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
        html += `<div class="if-doc-row" data-idx="${idx}" style="display:flex;align-items:center;gap:8px;padding:8px 12px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:6px;margin-bottom:6px;transition:background 0.15s" onmouseover="this.style.background='#EFF6FF'" onmouseout="this.style.background='#F8FAFC'">
          <span style="font-size:16px">${icon}</span>
          <span class="if-doc-open" data-idx="${idx}" style="font-size:12px;color:#1E40AF;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;text-decoration:underline" title="Click to open: ${_escAttr(d.name)}">${_esc(d.name)}</span>
          <span style="font-size:9px;color:#94A3B8;text-transform:uppercase;font-weight:600;min-width:30px">${ext}</span>
          ${uploadDate ? `<span style="font-size:9px;color:#94A3B8;min-width:70px">${uploadDate}</span>` : ''}
          <button class="if-doc-del" data-idx="${idx}"
            style="background:none;border:1px solid #FCA5A5;color:#DC2626;cursor:pointer;font-size:11px;padding:3px 8px;border-radius:4px;font-weight:600;transition:all 0.15s;white-space:nowrap"
            onmouseover="this.style.background='#FEE2E2'" onmouseout="this.style.background='none'"
            title="Delete this document">Delete</button>
        </div>`;
      });
    } else {
      html += '<div style="color:#9CA3AF;font-size:12px;padding:8px 0;font-style:italic">No documents attached — click Upload to add files</div>';
    }

    container.innerHTML = html;

    // Attach upload button with event listener (avoids inline onclick with IDs)
    const wrap = document.getElementById('ifUploadBtnWrap');
    if (wrap) {
      const btn = document.createElement('button');
      btn.innerHTML = '&#x1F4CE; Upload Document';
      btn.style.cssText = 'display:inline-flex;align-items:center;gap:6px;padding:8px 16px;background:#2563EB;color:#fff;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer';
      btn.addEventListener('click', () => uploadDoc(itemId));
      wrap.appendChild(btn);
      const span = document.createElement('span');
      span.style.cssText = 'font-size:10px;color:#9CA3AF;margin-left:8px';
      span.textContent = `${docs.length} document${docs.length !== 1 ? 's' : ''} attached`;
      wrap.appendChild(span);
    }

    // Attach open handlers
    container.querySelectorAll('.if-doc-open').forEach(el => {
      const idx = parseInt(el.dataset.idx);
      el.addEventListener('click', () => openDoc(docs[idx].path));
    });

    // Attach delete handlers
    container.querySelectorAll('.if-doc-del').forEach(el => {
      const idx = parseInt(el.dataset.idx);
      el.addEventListener('click', (e) => { e.stopPropagation(); deleteDoc(itemId, docs[idx].name); });
    });
  }

  async function uploadDoc(itemId) {
    if (!itemId) {
      window.App.showError('Please save the record first before uploading documents.');
      return;
    }
    try {
      const result = await API.uploadInsuranceDoc(itemId);
      if (result.cancelled) return;
      if (result.success) {
        window.App.showToast('Document uploaded');
        const data = await API.getInsurance();
        _items = Array.isArray(data) ? data : [];
        const updated = _items.find(i => i.id === itemId);
        if (updated) _renderInsDocsList(updated);
        renderTable();
      } else {
        window.App.showError(result.error || 'Upload failed');
      }
    } catch (e) {
      window.App.showError('Upload failed: ' + e.message);
    }
  }

  async function deleteDoc(itemId, filename) {
    if (!confirm(`Delete document "${filename}"? This cannot be undone.`)) return;
    try {
      const result = await API.deleteInsuranceDoc(itemId, filename);
      if (result.success) {
        window.App.showToast('Document deleted');
        const data = await API.getInsurance();
        _items = Array.isArray(data) ? data : [];
        const updated = _items.find(i => i.id === itemId);
        if (updated) _renderInsDocsList(updated);
        renderTable();
      } else {
        window.App.showError(result.error || 'Delete failed');
      }
    } catch (e) {
      window.App.showError('Delete failed: ' + e.message);
    }
  }

  async function openDoc(filePath) {
    try {
      const result = await API.openInsuranceDoc(filePath);
      if (!result.success) window.App.showError(result.error || 'Failed to open document');
    } catch (e) {
      window.App.showError('Failed to open document: ' + e.message);
    }
  }

  // Expose for inline handlers
  window.InsurancePage = { load, setFilter, showAddForm, editItem, closeForm, saveForm, deleteItem, onCategoryChange, uploadDoc, deleteDoc, openDoc };

  return { load };
})();
