/**
 * assetManagement.js — Asset Tracking page
 * Manage owned and leased assets with full lifecycle tracking.
 */
const AssetManagementPage = (() => {
  let _assets = [];
  let _view = 'list'; // list | detail
  let _selectedId = null;
  let _filter = 'all'; // all | owned | leased | disposed
  let _catFilter = 'all';

  const CATEGORIES = [
    { id: 'vehicle', label: 'Vehicle', icon: '🚛', color: '#2563EB' },
    { id: 'it_hardware', label: 'IT Hardware', icon: '💻', color: '#7C3AED' },
    { id: 'warehouse_equip', label: 'Warehouse Equipment', icon: '🏗️', color: '#D97706' },
    { id: 'office_equip', label: 'Office Equipment', icon: '🖨️', color: '#059669' },
    { id: 'furniture', label: 'Furniture', icon: '🪑', color: '#0891B2' },
    { id: 'leasehold', label: 'Leasehold Improvement', icon: '🏢', color: '#EA580C' },
    { id: 'software', label: 'Software License', icon: '📀', color: '#6366F1' },
    { id: 'other', label: 'Other', icon: '📦', color: '#6B7280' },
  ];

  const STATUSES = [
    { id: 'active', label: 'Active', color: '#16A34A', bg: '#DCFCE7' },
    { id: 'maintenance', label: 'In Maintenance', color: '#D97706', bg: '#FEF3C7' },
    { id: 'disposed', label: 'Disposed', color: '#DC2626', bg: '#FEE2E2' },
    { id: 'pending', label: 'Pending', color: '#6B7280', bg: '#F3F4F6' },
  ];

  const OWNERSHIP = [
    { id: 'owned', label: 'Owned (Purchased)' },
    { id: 'leased', label: 'Leased' },
    { id: 'rented', label: 'Rented' },
    { id: 'financed', label: 'Financed' },
  ];

  const _esc = s => String(s || '').replace(/"/g, '&quot;').replace(/</g, '&lt;');

  async function load() {
    const container = document.getElementById('assetManagementContent');
    if (!container) return;
    container.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading assets...</div>';
    window.App.showSpinner();
    try {
      _assets = await API.getAssets() || [];
    } catch (_) { _assets = []; }
    finally { window.App.hideSpinner(); }
    _render();
  }

  function _render() {
    const container = document.getElementById('assetManagementContent');
    if (!container) return;
    if (_view === 'detail' && _selectedId) {
      container.innerHTML = _renderDetail();
    } else {
      container.innerHTML = _renderList();
    }
  }

  // ═══════════════════════════════════════════════════════════════════
  // LIST VIEW
  // ═══════════════════════════════════════════════════════════════════
  function _renderList() {
    let html = '';

    // KPIs
    const total = _assets.length;
    const owned = _assets.filter(a => a.ownership === 'owned').length;
    const leased = _assets.filter(a => a.ownership === 'leased' || a.ownership === 'rented' || a.ownership === 'financed').length;
    const active = _assets.filter(a => a.status === 'active').length;
    const totalValue = _assets.reduce((s, a) => s + (parseFloat(a.purchase_price) || 0), 0);
    const fmt = v => '$' + v.toLocaleString(undefined, { maximumFractionDigits: 0 });

    html += `<div class="kpi-row" style="grid-template-columns:repeat(5,1fr)">
      <div class="kpi-card blue"><div class="kpi-label">Total Assets</div><div class="kpi-value">${total}</div></div>
      <div class="kpi-card" style="border-top:3px solid #16A34A"><div class="kpi-label">Owned</div><div class="kpi-value">${owned}</div></div>
      <div class="kpi-card" style="border-top:3px solid #D97706"><div class="kpi-label">Leased / Rented</div><div class="kpi-value">${leased}</div></div>
      <div class="kpi-card" style="border-top:3px solid #7C3AED"><div class="kpi-label">Active</div><div class="kpi-value">${active}</div></div>
      <div class="kpi-card" style="border-top:3px solid #059669"><div class="kpi-label">Total Value</div><div class="kpi-value">${fmt(totalValue)}</div></div>
    </div>`;

    // Filters + Add button
    html += `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
      <div style="display:flex;gap:4px">`;
    [{ id: 'all', label: 'All' }, { id: 'owned', label: 'Owned' }, { id: 'leased', label: 'Leased/Rented' }, { id: 'disposed', label: 'Disposed' }].forEach(f => {
      const a = _filter === f.id;
      html += `<button onclick="window.AssetManagementPage.setFilter('${f.id}')" style="padding:4px 12px;font-size:11px;font-weight:${a?'700':'500'};border-radius:4px;border:1px solid ${a?'#2563EB':'#D1D5DB'};background:${a?'#EFF6FF':'#fff'};color:${a?'#2563EB':'#6B7280'};cursor:pointer">${f.label}</button>`;
    });
    html += `</div>
      <button onclick="window.AssetManagementPage.addAsset()" style="padding:8px 16px;background:#2563EB;color:#fff;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer">+ Add Asset</button>
    </div>`;

    // Category filter
    html += `<div style="display:flex;gap:4px;margin-bottom:16px;flex-wrap:wrap">`;
    html += `<button onclick="window.AssetManagementPage.setCatFilter('all')" style="padding:3px 10px;font-size:10px;font-weight:${_catFilter==='all'?'700':'500'};border-radius:4px;border:1px solid ${_catFilter==='all'?'#2563EB':'#D1D5DB'};background:${_catFilter==='all'?'#EFF6FF':'#fff'};color:${_catFilter==='all'?'#2563EB':'#6B7280'};cursor:pointer">All Categories</button>`;
    CATEGORIES.forEach(c => {
      const a = _catFilter === c.id;
      const cnt = _assets.filter(x => x.category === c.id).length;
      if (cnt > 0 || a) {
        html += `<button onclick="window.AssetManagementPage.setCatFilter('${c.id}')" style="padding:3px 10px;font-size:10px;font-weight:${a?'700':'500'};border-radius:4px;border:1px solid ${a?c.color:'#D1D5DB'};background:${a?c.color+'15':'#fff'};color:${a?c.color:'#6B7280'};cursor:pointer">${c.icon} ${c.label} (${cnt})</button>`;
      }
    });
    html += `</div>`;

    // Filter assets
    let filtered = [..._assets];
    if (_filter === 'owned') filtered = filtered.filter(a => a.ownership === 'owned');
    else if (_filter === 'leased') filtered = filtered.filter(a => ['leased','rented','financed'].includes(a.ownership));
    else if (_filter === 'disposed') filtered = filtered.filter(a => a.status === 'disposed');
    if (_catFilter !== 'all') filtered = filtered.filter(a => a.category === _catFilter);

    if (!filtered.length) {
      html += `<div style="text-align:center;padding:40px;color:#9CA3AF"><div style="font-size:40px;margin-bottom:8px">🏗️</div><div style="font-size:14px;font-weight:600">No assets found</div><div style="font-size:12px">Click "+ Add Asset" to register your first asset</div></div>`;
      return html;
    }

    // Table
    html += `<div class="table-card"><div class="table-wrap"><table><thead><tr>
      <th style="text-align:left;padding:8px">Asset Name</th>
      <th style="text-align:center">Category</th>
      <th style="text-align:center">Ownership</th>
      <th style="text-align:center">Status</th>
      <th style="text-align:left">Location</th>
      <th style="text-align:right">Value</th>
      <th style="text-align:center">Acquired</th>
      <th style="text-align:center">Docs</th>
      <th style="width:60px"></th>
    </tr></thead><tbody>`;

    filtered.forEach(a => {
      const cat = CATEGORIES.find(c => c.id === a.category) || CATEGORIES[7];
      const st = STATUSES.find(s => s.id === a.status) || STATUSES[3];
      const own = OWNERSHIP.find(o => o.id === a.ownership) || OWNERSHIP[0];
      const docs = (a.documents || []).length;

      html += `<tr style="cursor:pointer;border-bottom:1px solid #F3F4F6" onclick="window.AssetManagementPage.openAsset('${a.id}')">
        <td style="padding:10px 8px"><div style="font-weight:600;font-size:12px">${_esc(a.name)}</div><div style="font-size:10px;color:#6B7280">${_esc(a.asset_tag || '')}</div></td>
        <td style="text-align:center"><span style="font-size:10px;background:${cat.color}15;color:${cat.color};padding:2px 8px;border-radius:6px;font-weight:600">${cat.icon} ${cat.label}</span></td>
        <td style="text-align:center;font-size:11px">${own.label}</td>
        <td style="text-align:center"><span style="font-size:10px;background:${st.bg};color:${st.color};padding:2px 8px;border-radius:6px;font-weight:600">${st.label}</span></td>
        <td style="font-size:11px;color:#6B7280">${_esc(a.location || '')}</td>
        <td style="text-align:right;font-size:12px;font-weight:600">${a.purchase_price ? '$' + parseFloat(a.purchase_price).toLocaleString() : '—'}</td>
        <td style="text-align:center;font-size:11px">${a.acquisition_date || '—'}</td>
        <td style="text-align:center"><span style="font-size:10px;color:#6B7280">${docs} file${docs!==1?'s':''}</span></td>
        <td style="text-align:center" onclick="event.stopPropagation()">
          <button onclick="window.AssetManagementPage.removeAsset('${a.id}')" style="background:none;border:none;cursor:pointer;color:#DC2626;font-size:13px" title="Delete">✕</button>
        </td>
      </tr>`;
    });
    html += `</tbody></table></div></div>`;
    return html;
  }

  // ═══════════════════════════════════════════════════════════════════
  // DETAIL VIEW
  // ═══════════════════════════════════════════════════════════════════
  function _renderDetail() {
    const asset = _assets.find(a => a.id === _selectedId);
    if (!asset) { _view = 'list'; return _renderList(); }
    const cat = CATEGORIES.find(c => c.id === asset.category) || CATEGORIES[7];

    const _inp = (label, key, type, opts) => {
      const val = _esc(asset[key] || '');
      const extra = opts || '';
      return `<div><label style="font-size:9px;color:#6B7280;text-transform:uppercase;display:block;margin-bottom:2px">${label}</label>
        <input type="${type||'text'}" value="${val}" ${extra}
          onchange="window.AssetManagementPage.updateField('${key}',this.value)"
          style="width:100%;padding:6px 8px;border:1px solid #E5E7EB;border-radius:4px;font-size:12px;font-family:inherit"></div>`;
    };

    const _sel = (label, key, options) => {
      return `<div><label style="font-size:9px;color:#6B7280;text-transform:uppercase;display:block;margin-bottom:2px">${label}</label>
        <select onchange="window.AssetManagementPage.updateField('${key}',this.value)"
          style="width:100%;padding:6px 8px;border:1px solid #E5E7EB;border-radius:4px;font-size:12px;font-family:inherit;background:#fff">
          ${options.map(o => `<option value="${o.id}"${asset[key]===o.id?' selected':''}>${o.label || o.icon + ' ' + o.label}</option>`).join('')}
        </select></div>`;
    };

    const _area = (label, key, rows) => {
      return `<div><label style="font-size:9px;color:#6B7280;text-transform:uppercase;display:block;margin-bottom:2px">${label}</label>
        <textarea rows="${rows||3}" onchange="window.AssetManagementPage.updateField('${key}',this.value)"
          style="width:100%;padding:6px 8px;border:1px solid #E5E7EB;border-radius:4px;font-size:11px;font-family:inherit;resize:vertical">${_esc(asset[key] || '')}</textarea></div>`;
    };

    let html = `<button onclick="window.AssetManagementPage.backToList()" style="padding:6px 14px;background:#F3F4F6;border:1px solid #E5E7EB;border-radius:6px;font-size:12px;cursor:pointer;margin-bottom:16px">← Back to Assets</button>`;

    // Header
    html += `<div style="background:linear-gradient(135deg,#1B3A5C 0%,${cat.color} 100%);border-radius:12px;padding:16px 20px;margin-bottom:16px;color:#fff">
      <div style="display:flex;justify-content:space-between;align-items:flex-start">
        <div>
          <div style="font-size:20px;font-weight:800">${cat.icon} ${_esc(asset.name || 'New Asset')}</div>
          <div style="font-size:11px;opacity:0.8;margin-top:2px">${_esc(asset.asset_tag || 'No tag')} · ${cat.label}</div>
        </div>
        <button onclick="window.AssetManagementPage.saveAsset()" style="padding:6px 16px;background:rgba(255,255,255,0.2);color:#fff;border:1px solid rgba(255,255,255,0.3);border-radius:6px;font-size:12px;font-weight:600;cursor:pointer">Save Asset</button>
      </div>
    </div>`;

    // General Info
    html += `<div class="chart-card" style="margin-bottom:16px"><div style="font-size:12px;font-weight:700;color:#374151;margin-bottom:12px;text-transform:uppercase">General Information</div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px">
        ${_inp('Asset Name', 'name')}
        ${_inp('Asset Tag / ID', 'asset_tag')}
        ${_sel('Category', 'category', CATEGORIES)}
        ${_sel('Status', 'status', STATUSES)}
      </div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:10px">
        ${_sel('Ownership Type', 'ownership', OWNERSHIP)}
        ${_inp('Serial Number', 'serial_number')}
        ${_inp('Make / Brand', 'make')}
        ${_inp('Model', 'model')}
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:10px">
        ${_inp('Location', 'location')}
        ${_inp('Assigned To', 'assigned_to')}
        ${_inp('Department', 'department')}
      </div>
      <div style="margin-top:10px">${_area('Description / Notes', 'description', 2)}</div>
    </div>`;

    // Financial Info
    html += `<div class="chart-card" style="margin-bottom:16px"><div style="font-size:12px;font-weight:700;color:#374151;margin-bottom:12px;text-transform:uppercase">Financial Information</div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px">
        ${_inp('Purchase Price / Value', 'purchase_price', 'number', 'step="0.01" min="0"')}
        ${_inp('Acquisition Date', 'acquisition_date', 'date')}
        ${_inp('Vendor / Supplier', 'vendor')}
        ${_inp('PO / Invoice Number', 'po_number')}
      </div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:10px">
        ${_inp('Useful Life (years)', 'useful_life', 'number', 'min="0"')}
        ${_inp('Salvage Value', 'salvage_value', 'number', 'step="0.01" min="0"')}
        ${_inp('Depreciation Method', 'depreciation_method')}
        ${_inp('Current Book Value', 'book_value', 'number', 'step="0.01" min="0"')}
      </div>
    </div>`;

    // Lease Info (show if leased/rented/financed)
    html += `<div class="chart-card" style="margin-bottom:16px"><div style="font-size:12px;font-weight:700;color:#374151;margin-bottom:12px;text-transform:uppercase">Lease / Financing Details</div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px">
        ${_inp('Lessor / Lender', 'lessor')}
        ${_inp('Lease Start Date', 'lease_start', 'date')}
        ${_inp('Lease End Date', 'lease_end', 'date')}
        ${_inp('Monthly Payment', 'monthly_payment', 'number', 'step="0.01" min="0"')}
      </div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:10px">
        ${_inp('Lease Term (months)', 'lease_term', 'number', 'min="0"')}
        ${_inp('Total Lease Cost', 'total_lease_cost', 'number', 'step="0.01" min="0"')}
        ${_inp('Buyout Option', 'buyout_option')}
        ${_inp('Account / Reference #', 'lease_account')}
      </div>
    </div>`;

    // Warranty & Maintenance
    html += `<div class="chart-card" style="margin-bottom:16px"><div style="font-size:12px;font-weight:700;color:#374151;margin-bottom:12px;text-transform:uppercase">Warranty & Maintenance</div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px">
        ${_inp('Warranty Provider', 'warranty_provider')}
        ${_inp('Warranty Start', 'warranty_start', 'date')}
        ${_inp('Warranty End', 'warranty_end', 'date')}
        ${_inp('Warranty Type', 'warranty_type')}
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:10px">
        ${_inp('Last Maintenance Date', 'last_maintenance', 'date')}
        ${_inp('Next Maintenance Due', 'next_maintenance', 'date')}
        ${_area('Maintenance Notes', 'maintenance_notes', 2)}
      </div>
    </div>`;

    // Disposal Info
    html += `<div class="chart-card" style="margin-bottom:16px"><div style="font-size:12px;font-weight:700;color:#374151;margin-bottom:12px;text-transform:uppercase">Disposal / Retirement</div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px">
        ${_inp('Disposal Date', 'disposal_date', 'date')}
        ${_inp('Disposal Method', 'disposal_method')}
        ${_inp('Sale Price', 'sale_price', 'number', 'step="0.01" min="0"')}
        ${_inp('Disposal Reason', 'disposal_reason')}
      </div>
    </div>`;

    // Documents
    const docs = asset.documents || [];
    html += `<div class="chart-card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
      <div style="font-size:12px;font-weight:700;color:#374151;text-transform:uppercase">Documents & Attachments (${docs.length})</div>
      <button onclick="window.AssetManagementPage.uploadDoc()" style="padding:4px 12px;background:#2563EB;color:#fff;border:none;border-radius:4px;font-size:11px;font-weight:600;cursor:pointer">+ Upload Document</button>
    </div>`;
    if (docs.length) {
      html += `<div style="display:flex;flex-direction:column;gap:4px">`;
      docs.forEach((d, di) => {
        const ext = (d.name.split('.').pop() || '').toLowerCase();
        const icon = ext === 'pdf' ? '📄' : ext.match(/^(png|jpg|jpeg)$/) ? '🖼️' : '📎';
        html += `<div style="display:flex;align-items:center;gap:8px;padding:6px 10px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:6px">
          <span>${icon}</span>
          <span style="flex:1;font-size:12px;color:#1E40AF;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" onclick="window.AssetManagementPage.openDoc('${_esc(d.path).replace(/'/g, "\\'")}')">${_esc(d.name)}</span>
          <span style="font-size:9px;color:#94A3B8;text-transform:uppercase;font-weight:600">${ext}</span>
          <button onclick="window.AssetManagementPage.deleteDoc(${di})" style="background:none;border:none;cursor:pointer;color:#DC2626;font-size:12px">✕</button>
        </div>`;
      });
      html += `</div>`;
    } else {
      html += `<div style="text-align:center;padding:20px;color:#9CA3AF;font-size:12px">No documents attached. Upload invoices, bills of sale, lease agreements, or photos.</div>`;
    }
    html += `</div>`;

    return html;
  }

  // ═══════════════════════════════════════════════════════════════════
  // ACTIONS
  // ═══════════════════════════════════════════════════════════════════
  function setFilter(f) { _filter = f; _render(); }
  function setCatFilter(f) { _catFilter = f; _render(); }
  function openAsset(id) { _selectedId = id; _view = 'detail'; _render(); }
  function backToList() { _view = 'list'; _selectedId = null; _render(); }

  async function addAsset() {
    try {
      const r = await API.saveAsset({ name: 'New Asset', category: 'other', status: 'active', ownership: 'owned' });
      if (r.success && r.asset) {
        _assets.push(r.asset);
        _selectedId = r.asset.id;
        _view = 'detail';
        _render();
      }
    } catch (e) { window.App.showError('Failed to add: ' + e.message); }
  }

  async function removeAsset(id) {
    if (!confirm('Delete this asset? This cannot be undone.')) return;
    try {
      await API.deleteAsset(id);
      _assets = _assets.filter(a => a.id !== id);
      if (_selectedId === id) { _view = 'list'; _selectedId = null; }
      _render();
      window.App.showToast('Asset deleted');
    } catch (e) { window.App.showError('Failed to delete: ' + e.message); }
  }

  function updateField(key, value) {
    const asset = _assets.find(a => a.id === _selectedId);
    if (asset) asset[key] = value;
  }

  async function saveAsset() {
    const asset = _assets.find(a => a.id === _selectedId);
    if (!asset) return;
    try {
      const r = await API.saveAsset(asset);
      if (r.success) window.App.showToast('Asset saved');
      else window.App.showError(r.error || 'Save failed');
    } catch (e) { window.App.showError('Save failed: ' + e.message); }
  }

  async function uploadDoc() {
    if (!_selectedId) return;
    try {
      const r = await API.uploadAssetDoc(_selectedId);
      if (r.success) {
        const asset = _assets.find(a => a.id === _selectedId);
        if (asset) {
          if (!asset.documents) asset.documents = [];
          asset.documents.push({ name: r.name, path: r.path });
        }
        _render();
        window.App.showToast('Document uploaded');
      }
    } catch (e) { window.App.showError('Upload failed: ' + e.message); }
  }

  async function deleteDoc(idx) {
    if (!_selectedId) return;
    const asset = _assets.find(a => a.id === _selectedId);
    if (!asset || !confirm('Delete this document?')) return;
    try {
      await API.deleteAssetDoc(_selectedId, idx);
      asset.documents.splice(idx, 1);
      _render();
    } catch (e) { window.App.showError('Delete failed: ' + e.message); }
  }

  function openDoc(path) {
    API.openAssetDoc(path).catch(e => window.App.showError('Failed to open: ' + e.message));
  }

  return { load, setFilter, setCatFilter, openAsset, backToList, addAsset, removeAsset, updateField, saveAsset, uploadDoc, deleteDoc, openDoc };
})();

window.AssetManagementPage = AssetManagementPage;
