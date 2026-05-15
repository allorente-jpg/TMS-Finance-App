/**
 * taxReturns.js — Tax Returns management page
 * Upload and manage tax return documents by year for TMS, QHE US, and QHE Mexico.
 */
const TaxReturnsPage = (() => {
  let _data = {};
  let _activeTab = 'TMS';
  const COMPANIES = ['TMS', 'QHE US', 'QHE Mexico'];

  async function load() {
    const container = document.getElementById('taxReturnsContent');
    if (!container) return;
    container.innerHTML = '<div style="text-align:center;padding:40px;color:#6B7280">Loading Tax Returns...</div>';
    window.App.showSpinner();
    try {
      _data = await API.getTaxReturns();
      if (!_data || _data.error) _data = {};
    } catch (_) { _data = {}; }
    finally { window.App.hideSpinner(); }
    _render();
  }

  /* ── Render ───────────────────────────────────────────────────────── */

  function _render() {
    const container = document.getElementById('taxReturnsContent');
    if (!container) return;

    let html = '';

    // ── Tabs ──
    html += `<div style="display:flex;gap:0;margin-bottom:24px;border-bottom:2px solid #E5E7EB">`;
    COMPANIES.forEach(c => {
      const active = c === _activeTab;
      const bg = active ? '#1B3A5C' : 'transparent';
      const color = active ? '#fff' : '#6B7280';
      const fw = active ? '700' : '500';
      const bb = active ? '2px solid #1B3A5C' : '2px solid transparent';
      html += `<button onclick="TaxReturnsPage.switchTab('${c}')"
        style="padding:10px 24px;font-size:13px;font-weight:${fw};color:${color};background:${bg};
        border:none;border-bottom:${bb};cursor:pointer;border-radius:6px 6px 0 0;transition:all .15s">${c}</button>`;
    });
    html += `</div>`;

    // ── Add button ──
    html += `<div style="margin-bottom:16px">
      <button class="btn btn-primary" onclick="TaxReturnsPage.showAddForm()">+ Add Tax Return</button>
    </div>`;

    // ── Records for active tab ──
    const records = (_data[_activeTab] || []).sort((a, b) => (b.year || 0) - (a.year || 0));

    if (records.length === 0) {
      html += `<div class="empty-state"><div class="empty-state-icon">📄</div>
        <div class="empty-state-title">No Tax Returns for ${_activeTab}</div>
        <div class="empty-state-desc">Click "+ Add Tax Return" to add a tax return record and upload documents.</div></div>`;
    } else {
      records.forEach(r => {
        html += _renderCard(r);
      });
    }

    // ── Add/Edit form ──
    html += '<div id="taxReturnFormArea"></div>';

    container.innerHTML = html;
  }

  function _renderCard(r) {
    const docs = r.documents || [];
    const statusColors = {
      'Filed': { bg: '#DCFCE7', color: '#166534' },
      'In Progress': { bg: '#FEF3C7', color: '#92400E' },
      'Extension Filed': { bg: '#DBEAFE', color: '#1D4ED8' },
      'Pending': { bg: '#F3F4F6', color: '#6B7280' },
    };
    const sc = statusColors[r.status] || statusColors['Pending'];

    let html = `<div class="table-card" style="margin-bottom:16px">
      <div style="padding:16px 20px;display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px">
        <div style="flex:1;min-width:200px">
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:6px">
            <span style="font-size:18px;font-weight:700;color:#1B3A5C">${r.year || 'N/A'}</span>
            <span style="background:${sc.bg};color:${sc.color};padding:3px 12px;border-radius:12px;font-size:11px;font-weight:700">${r.status || 'Pending'}</span>
          </div>
          ${r.notes ? `<div style="font-size:12px;color:#6B7280;margin-top:4px">${r.notes}</div>` : ''}
        </div>
        <div style="display:flex;gap:6px;flex-shrink:0">
          <button class="btn btn-secondary" onclick="TaxReturnsPage.uploadDoc('${_activeTab}','${r.id}')" style="font-size:11px;padding:5px 12px">Upload Document</button>
          <button class="btn btn-secondary" onclick="TaxReturnsPage.editRecord('${r.id}')" style="font-size:11px;padding:5px 12px">Edit</button>
          <button onclick="TaxReturnsPage.deleteRecord('${_activeTab}','${r.id}')" style="background:none;border:1px solid #FCA5A5;color:#DC2626;padding:5px 10px;border-radius:6px;font-size:11px;cursor:pointer">Delete</button>
        </div>
      </div>`;

    // ── Documents list ──
    if (docs.length > 0) {
      html += `<div style="border-top:1px solid #E5E7EB;padding:12px 20px">
        <div style="font-size:11px;font-weight:600;color:#6B7280;margin-bottom:8px">Documents (${docs.length})</div>`;
      docs.forEach(d => {
        const ext = (d.name || '').split('.').pop().toUpperCase();
        const extBg = ext === 'PDF' ? '#FEE2E2' : ext === 'XLSX' || ext === 'XLS' ? '#DCFCE7' : '#F3F4F6';
        const extColor = ext === 'PDF' ? '#991B1B' : ext === 'XLSX' || ext === 'XLS' ? '#166534' : '#374151';
        html += `<div style="display:flex;align-items:center;gap:8px;padding:4px 0">
          <span style="background:${extBg};color:${extColor};padding:1px 6px;border-radius:4px;font-size:9px;font-weight:700;min-width:32px;text-align:center">${ext}</span>
          <a href="#" onclick="TaxReturnsPage.openDoc('${d.path.replace(/'/g, "\\'")}');return false"
            style="font-size:12px;color:#2563EB;text-decoration:none;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"
            title="${d.name}">${d.name}</a>
          <span style="font-size:10px;color:#9CA3AF">${d.uploaded_at ? d.uploaded_at.split('T')[0] : ''}</span>
          <button onclick="TaxReturnsPage.deleteDoc('${_activeTab}','${r.id}','${d.name.replace(/'/g, "\\'")}')"
            style="background:none;border:none;color:#EF4444;cursor:pointer;font-size:14px;padding:0 4px" title="Remove">&times;</button>
        </div>`;
      });
      html += `</div>`;
    }

    html += `</div>`;
    return html;
  }

  /* ── Tab switching ────────────────────────────────────────────────── */

  function switchTab(company) {
    _activeTab = company;
    _render();
  }

  /* ── Add / Edit form ──────────────────────────────────────────────── */

  function showAddForm(editId) {
    const area = document.getElementById('taxReturnFormArea');
    if (!area) return;

    let existing = null;
    if (editId) {
      const records = _data[_activeTab] || [];
      existing = records.find(r => r.id === editId);
    }

    const currentYear = new Date().getFullYear();
    const year = existing ? existing.year : currentYear;
    const status = existing ? existing.status : 'Pending';
    const notes = existing ? (existing.notes || '') : '';
    const idField = existing ? existing.id : '';
    const title = existing ? `Edit Tax Return — ${year}` : 'Add Tax Return';

    area.innerHTML = `<div class="table-card" style="margin-top:16px;border:2px solid #3B82F6">
      <div class="table-header" style="background:#EFF6FF">
        <div class="table-header-title" style="color:#1D4ED8">${title}</div>
      </div>
      <div style="padding:20px">
        <input type="hidden" id="trId" value="${idField}">
        <div style="display:flex;gap:16px;margin-bottom:16px;flex-wrap:wrap;align-items:end">
          <div>
            <label style="display:block;font-size:12px;font-weight:600;color:#374151;margin-bottom:4px">Year</label>
            <input type="number" id="trYear" value="${year}" min="2000" max="2030"
              style="width:90px;padding:6px 8px;border:1px solid #D1D5DB;border-radius:6px;font-size:13px">
          </div>
          <div>
            <label style="display:block;font-size:12px;font-weight:600;color:#374151;margin-bottom:4px">Status</label>
            <select id="trStatus" style="padding:6px 8px;border:1px solid #D1D5DB;border-radius:6px;font-size:13px">
              <option value="Pending" ${status==='Pending'?'selected':''}>Pending</option>
              <option value="In Progress" ${status==='In Progress'?'selected':''}>In Progress</option>
              <option value="Extension Filed" ${status==='Extension Filed'?'selected':''}>Extension Filed</option>
              <option value="Filed" ${status==='Filed'?'selected':''}>Filed</option>
            </select>
          </div>
        </div>
        <div style="margin-bottom:16px">
          <label style="display:block;font-size:12px;font-weight:600;color:#374151;margin-bottom:4px">Notes</label>
          <textarea id="trNotes" rows="2" placeholder="Optional notes..."
            style="width:100%;padding:6px 8px;border:1px solid #D1D5DB;border-radius:6px;font-size:12px;resize:vertical;box-sizing:border-box">${notes}</textarea>
        </div>
        <div style="display:flex;gap:10px;justify-content:flex-end">
          <button class="btn btn-secondary" onclick="TaxReturnsPage.cancelForm()">Cancel</button>
          <button class="btn btn-primary" onclick="TaxReturnsPage.saveForm()">Save</button>
        </div>
      </div>
    </div>`;

    area.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function editRecord(id) {
    showAddForm(id);
  }

  function cancelForm() {
    const area = document.getElementById('taxReturnFormArea');
    if (area) area.innerHTML = '';
  }

  async function saveForm() {
    const id = document.getElementById('trId').value || undefined;
    const year = parseInt(document.getElementById('trYear').value);
    const status = document.getElementById('trStatus').value;
    const notes = document.getElementById('trNotes').value.trim();

    if (!year) {
      window.App.showError('Please enter a year.');
      return;
    }

    const entry = { company: _activeTab, year, status, notes };
    if (id) entry.id = id;

    window.App.showSpinner();
    try {
      const result = await API.saveTaxReturn(entry);
      if (result.success) {
        window.App.showToast(`Tax return ${id ? 'updated' : 'added'} for ${_activeTab} ${year}`);
        await load();
      } else {
        window.App.showError(result.error || 'Save failed');
      }
    } catch (e) {
      window.App.showError('Save failed: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  /* ── Document actions ─────────────────────────────────────────────── */

  async function uploadDoc(company, recordId) {
    window.App.showSpinner();
    try {
      const result = await API.uploadTaxReturnDoc(company, recordId);
      if (result.cancelled) { /* user cancelled dialog */ }
      else if (result.success) {
        window.App.showToast(`Uploaded ${result.document.name}`);
        await load();
      } else {
        window.App.showError(result.error || 'Upload failed');
      }
    } catch (e) {
      window.App.showError('Upload failed: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  async function openDoc(path) {
    try {
      const result = await API.openTaxReturnDoc(path);
      if (!result.success) window.App.showError(result.error || 'Could not open file');
    } catch (e) {
      window.App.showError('Open failed: ' + e.message);
    }
  }

  async function deleteDoc(company, recordId, filename) {
    if (!confirm(`Delete document "${filename}"?`)) return;
    window.App.showSpinner();
    try {
      const result = await API.deleteTaxReturnDoc(company, recordId, filename);
      if (result.success) {
        window.App.showToast('Document removed');
        await load();
      } else {
        window.App.showError(result.error || 'Delete failed');
      }
    } catch (e) {
      window.App.showError('Delete failed: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  /* ── Delete record ────────────────────────────────────────────────── */

  async function deleteRecord(company, recordId) {
    if (!confirm('Delete this tax return record and all its documents?')) return;
    window.App.showSpinner();
    try {
      const result = await API.deleteTaxReturn(company, recordId);
      if (result.success) {
        window.App.showToast('Tax return deleted');
        await load();
      } else {
        window.App.showError(result.error || 'Delete failed');
      }
    } catch (e) {
      window.App.showError('Delete failed: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  return { load, switchTab, showAddForm, editRecord, cancelForm, saveForm, uploadDoc, openDoc, deleteDoc, deleteRecord };
})();

window.TaxReturnsPage = TaxReturnsPage;
