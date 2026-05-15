/**
 * costAllocation.js — Cost Allocation Tables page
 * Tabs: Direct Allocation | Activity-Based Costing | Revenue-Based Allocation
 *       | Lane/Route-Based Allocation | Headhaul/Backhaul Allocation | Time-Based Allocation
 *
 * Each tab renders a table with all Sub LOBs (from the Sales Breakdown / class mapping)
 * as rows, with columns specific to the allocation methodology.
 */
const CostAllocationPage = (() => {
  let _activeTab = 'direct';
  let _subLobs = [];
  let _revenueShares = {};
  let _loaded = false;

  const TABS = [
    { id: 'direct',    label: 'Direct Allocation',             icon: '📌' },
    { id: 'activity',  label: 'Activity-Based Costing',        icon: '⚙️' },
    { id: 'revenue',   label: 'Revenue-Based Allocation',      icon: '💰' },
    { id: 'lane',      label: 'Lane / Route-Based Allocation', icon: '🛣️' },
    { id: 'headhaul',  label: 'Headhaul/Backhaul Allocation',  icon: '🔄' },
    { id: 'time',      label: 'Time-Based Allocation',         icon: '⏱️' },
  ];

  // Column definitions per tab
  const TAB_COLUMNS = {
    direct: [
      { key: 'direct_cost',     label: 'Direct Cost ($)',      type: 'currency' },
      { key: 'direct_pct',      label: 'Allocation %',         type: 'pct' },
      { key: 'allocated_amount', label: 'Allocated Amount ($)', type: 'currency' },
    ],
    activity: [
      { key: 'cost_driver',      label: 'Cost Driver',          type: 'text' },
      { key: 'driver_volume',    label: 'Driver Volume',        type: 'number' },
      { key: 'rate_per_unit',    label: 'Rate per Unit ($)',     type: 'currency' },
      { key: 'allocated_amount', label: 'Allocated Amount ($)',  type: 'currency' },
    ],
    revenue: [
      { key: 'revenue',          label: 'Revenue ($)',           type: 'currency' },
      { key: 'revenue_pct',      label: 'Revenue Share %',       type: 'pct' },
      { key: 'cost_pool',        label: 'Cost Pool ($)',         type: 'currency' },
      { key: 'allocated_amount', label: 'Allocated Amount ($)',  type: 'currency' },
    ],
    lane: [
      { key: 'lane_route',       label: 'Primary Lane / Route', type: 'text' },
      { key: 'shipments',        label: 'Shipments',            type: 'number' },
      { key: 'miles',            label: 'Total Miles',          type: 'number' },
      { key: 'cost_per_mile',    label: 'Cost per Mile ($)',     type: 'currency' },
      { key: 'allocated_amount', label: 'Allocated Amount ($)',  type: 'currency' },
    ],
    headhaul: [
      { key: 'headhaul_rev',     label: 'Headhaul Revenue ($)',  type: 'currency' },
      { key: 'backhaul_rev',     label: 'Backhaul Revenue ($)',  type: 'currency' },
      { key: 'headhaul_pct',     label: 'Headhaul %',            type: 'pct' },
      { key: 'backhaul_pct',     label: 'Backhaul %',            type: 'pct' },
      { key: 'allocated_amount', label: 'Allocated Amount ($)',   type: 'currency' },
    ],
    time: [
      { key: 'hours',            label: 'Hours',                type: 'number' },
      { key: 'time_pct',         label: 'Time Share %',          type: 'pct' },
      { key: 'hourly_rate',      label: 'Hourly Rate ($)',       type: 'currency' },
      { key: 'allocated_amount', label: 'Allocated Amount ($)',  type: 'currency' },
    ],
  };

  async function load() {
    _renderTabs();
    await _fetchData();
    _renderActiveTab();
  }

  function switchTab(tabId) {
    _activeTab = tabId;
    _renderTabs();
    _renderActiveTab();
  }

  async function _fetchData() {
    if (_loaded) return;
    window.App.showSpinner();
    try {
      const [structure, shares] = await Promise.all([
        API.getAllocationStructure(),
        API.getSubLobRevenueShares().catch(() => ({})),
      ]);
      _subLobs = (structure && structure.sub_lobs) ? structure.sub_lobs : [];
      _revenueShares = shares || {};
      _loaded = true;
    } catch (e) {
      window.App.showError('Failed to load Sub LOB data: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  function _renderTabs() {
    const container = document.getElementById('costAllocationContent');
    if (!container) return;

    let tabBar = document.getElementById('costAllocTabBar');
    if (!tabBar) {
      tabBar = document.createElement('div');
      tabBar.id = 'costAllocTabBar';
      tabBar.className = 'strat-year-tabs';
      tabBar.style.marginBottom = '18px';
      container.prepend(tabBar);
    }

    tabBar.innerHTML = TABS.map(t =>
      `<button class="strat-year-tab${t.id === _activeTab ? ' active' : ''}"
        onclick="window.CostAllocationPage.switchTab('${t.id}')">
        <span class="strat-year-num">${t.icon}</span>
        <span class="strat-year-label">${t.label}</span>
      </button>`
    ).join('');

    let contentArea = document.getElementById('costAllocArea');
    if (!contentArea) {
      contentArea = document.createElement('div');
      contentArea.id = 'costAllocArea';
      container.appendChild(contentArea);
    }
  }

  function _renderActiveTab() {
    const area = document.getElementById('costAllocArea');
    if (!area) return;

    const tab = TABS.find(t => t.id === _activeTab);
    const title = tab ? tab.label : 'Allocation';
    const columns = TAB_COLUMNS[_activeTab] || [];

    if (_subLobs.length === 0) {
      area.innerHTML = `
        <div class="settings-section">
          <div class="settings-section-header">
            <div class="settings-section-title">${title}</div>
          </div>
          <div class="settings-section-body">
            <div class="empty-state">
              <div class="empty-state-icon">${tab ? tab.icon : '📐'}</div>
              <div class="empty-state-title">No Sub LOBs Found</div>
              <div class="empty-state-desc">Upload QuickBooks CSV files and configure class mappings in Settings to populate Sub LOBs.</div>
            </div>
          </div>
        </div>`;
      return;
    }

    // Get latest year revenue shares for the revenue tab
    const latestYear = Object.keys(_revenueShares).sort().pop();
    const latestShares = latestYear ? _revenueShares[latestYear] : {};

    // Build table
    const thStyle = 'padding:10px 12px;font-size:11px;text-transform:uppercase;letter-spacing:0.3px;color:#6B7280;font-weight:700;white-space:nowrap;text-align:right';

    let tableHtml = `<table style="width:100%;border-collapse:collapse">
      <thead>
        <tr style="border-bottom:2px solid #E5E7EB">
          <th style="${thStyle};text-align:left;min-width:180px">#</th>
          <th style="${thStyle};text-align:left;min-width:200px">Sub LOB</th>
          ${columns.map(c => `<th style="${thStyle};min-width:140px">${c.label}</th>`).join('')}
        </tr>
      </thead>
      <tbody>`;

    _subLobs.forEach((lob, i) => {
      const revShare = latestShares[lob] ?? 0;
      const bgColor = i % 2 === 0 ? '#fff' : '#FAFBFC';

      tableHtml += `<tr style="border-bottom:1px solid #F3F4F6;background:${bgColor}">
        <td style="padding:10px 12px;font-size:12px;color:#9CA3AF;font-weight:600">${i + 1}</td>
        <td style="padding:10px 12px;font-size:12px;font-weight:600;color:#1F2937">${lob}</td>`;

      columns.forEach(col => {
        // Pre-fill revenue share % for the revenue tab
        let prefill = '';
        if (_activeTab === 'revenue' && col.key === 'revenue_pct') {
          prefill = revShare > 0 ? revShare.toFixed(2) : '';
        }

        const inputType = col.type === 'text' ? 'text' : 'number';
        const step = col.type === 'pct' ? '0.01' : col.type === 'currency' ? '0.01' : '1';
        const min = col.type === 'pct' ? '0' : '';
        const max = col.type === 'pct' ? '100' : '';
        const placeholder = col.type === 'currency' ? '0.00' : col.type === 'pct' ? '0.00' : col.type === 'number' ? '0' : '—';

        const disabled = (_activeTab === 'revenue' && col.key === 'revenue_pct') ? 'disabled' : '';
        const disabledStyle = disabled ? 'background:#F0F9FF;color:#2563EB;font-weight:600;' : '';

        tableHtml += `<td style="padding:6px 8px;text-align:right">
          <input type="${inputType}" class="alloc-input"
            data-tab="${_activeTab}" data-sub-lob="${lob}" data-field="${col.key}"
            value="${prefill}" placeholder="${placeholder}"
            ${inputType === 'number' ? `step="${step}"` : ''}
            ${min ? `min="${min}"` : ''} ${max ? `max="${max}"` : ''}
            ${disabled}
            style="width:100%;padding:6px 8px;border:1px solid #E5E7EB;border-radius:6px;font-size:12px;text-align:right;${disabledStyle}">
        </td>`;
      });

      tableHtml += '</tr>';
    });

    // Total row
    tableHtml += `<tr style="border-top:2px solid #374151;background:#F8FAFC;font-weight:700">
      <td style="padding:10px 12px;font-size:12px;color:#374151"></td>
      <td style="padding:10px 12px;font-size:12px;color:#374151">Total</td>`;
    columns.forEach(() => {
      tableHtml += `<td style="padding:10px 12px;text-align:right;font-size:12px;color:#374151">—</td>`;
    });
    tableHtml += '</tr>';

    tableHtml += '</tbody></table>';

    // Description per tab
    const descriptions = {
      direct:   'Allocate costs directly to each Sub LOB based on identifiable, traceable expenses.',
      activity: 'Assign costs using activity-based cost drivers (e.g., shipments, pallets handled, orders processed).',
      revenue:  'Distribute shared costs proportionally based on each Sub LOB\'s share of total revenue.',
      lane:     'Allocate transportation costs by lane or route, factoring in distance and shipment volume.',
      headhaul: 'Split costs between headhaul (primary) and backhaul (return) legs for each Sub LOB.',
      time:     'Allocate costs based on time spent (labor hours, equipment hours) for each Sub LOB.',
    };

    area.innerHTML = `
      <div class="settings-section">
        <div class="settings-section-header">
          <div class="settings-section-title">${title}</div>
        </div>
        <div class="settings-section-body">
          <p style="font-size:13px;color:var(--text-secondary);margin-bottom:16px">
            ${descriptions[_activeTab] || ''}
            <span style="font-size:11px;color:#9CA3AF;margin-left:8px">(${_subLobs.length} Sub LOBs${latestYear ? ` · Revenue shares from ${latestYear}` : ''})</span>
          </p>
          <div style="overflow-x:auto;border:1px solid #E5E7EB;border-radius:10px">
            ${tableHtml}
          </div>
        </div>
      </div>`;
  }

  return { load, switchTab };
})();

window.CostAllocationPage = CostAllocationPage;
