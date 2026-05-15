/**
 * sales.js — Sales Breakdown page
 */
const SalesPage = (() => {
  const fmt = Charts.fmt;
  const fmtPct = Tables.fmtPct;
  let _lastData = null;
  let _lastLobData = null;
  let _selectedYears = null; // null = all years
  let _selectedMonths = null; // null = all months
  let _selectedQuarters = null; // null = all quarters
  let _selectedCustomers = null; // null = all customers

  async function load() {
    window.App.showSpinner();
    try {
      const data = await API.getSales(MonthFilter.getSelected('mfSalesBreakdown'));
      if (data.error) { window.App.showError(data.error); return; }
      _lastData = data;
      _selectedYears = [...data.years]; // default: all selected
      _selectedMonths = [1,2,3,4,5,6,7,8,9,10,11,12]; // default: all months
      _selectedQuarters = [1,2,3,4]; // default: all quarters
      _selectedCustomers = null; // reset; filled once customer list is known
      buildYearFilter(data.years);
      buildQuarterFilter();
      buildMonthFilter();
      render(data);
    } catch (e) {
      window.App.showError('Failed to load sales: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  function buildYearFilter(allYears) {
    const container = document.getElementById('salesYearFilter');
    if (!container) return;
    container.style.display = '';
    container.className = 'year-filter';

    // Button
    const btn = document.createElement('button');
    btn.className = 'year-dropdown-btn';
    btn.type = 'button';
    function updateBtnLabel() {
      const sel = _selectedYears || allYears;
      btn.innerHTML = sel.length === allYears.length
        ? 'All Years <span class="arrow">&#9660;</span>'
        : sel.join(', ') + ' <span class="arrow">&#9660;</span>';
    }
    updateBtnLabel();

    // Menu
    const menu = document.createElement('div');
    menu.className = 'year-dropdown-menu';

    // "All" option
    const allItem = document.createElement('label');
    allItem.className = 'year-dropdown-item';
    const allCb = document.createElement('input');
    allCb.type = 'checkbox';
    allCb.checked = true;
    allItem.appendChild(allCb);
    allItem.appendChild(document.createTextNode('All Years'));
    menu.appendChild(allItem);

    const divider = document.createElement('div');
    divider.className = 'year-dropdown-divider';
    menu.appendChild(divider);

    // Individual year options
    const yearCbs = [];
    allYears.forEach(yr => {
      const item = document.createElement('label');
      item.className = 'year-dropdown-item';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = true;
      cb.value = yr;
      yearCbs.push(cb);
      item.appendChild(cb);
      item.appendChild(document.createTextNode(String(yr)));
      menu.appendChild(item);
    });

    // "All" checkbox logic
    allCb.addEventListener('change', () => {
      yearCbs.forEach(cb => { cb.checked = allCb.checked; });
      if (allCb.checked) {
        _selectedYears = [...allYears];
      } else {
        // Keep at least the latest year
        allCb.checked = true;
        yearCbs.forEach(cb => { cb.checked = true; });
        _selectedYears = [...allYears];
        return;
      }
      updateBtnLabel();
      reRender();
    });

    // Individual year checkbox logic
    yearCbs.forEach(cb => {
      cb.addEventListener('change', () => {
        const checked = yearCbs.filter(c => c.checked).map(c => Number(c.value));
        // Prevent unchecking all
        if (checked.length === 0) {
          cb.checked = true;
          return;
        }
        _selectedYears = checked.sort((a, b) => a - b);
        allCb.checked = checked.length === allYears.length;
        updateBtnLabel();
        reRender();
      });
    });

    container.innerHTML = '';
    const label = document.createElement('span');
    label.className = 'year-filter-label';
    label.textContent = 'Select Year';
    container.appendChild(label);
    container.appendChild(btn);
    container.appendChild(menu);

    // Toggle dropdown
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      container.classList.toggle('open');
    });

    // Close on outside click
    document.addEventListener('click', (e) => {
      if (!container.contains(e.target)) {
        container.classList.remove('open');
      }
    });
  }

  function buildQuarterFilter() {
    const container = document.getElementById('salesQuarterFilter');
    if (!container) return;
    container.style.display = '';
    container.className = 'year-filter';

    const QUARTERS = [
      {num: 1, name: 'Q1', months: [1,2,3]},
      {num: 2, name: 'Q2', months: [4,5,6]},
      {num: 3, name: 'Q3', months: [7,8,9]},
      {num: 4, name: 'Q4', months: [10,11,12]},
    ];

    const btn = document.createElement('button');
    btn.className = 'year-dropdown-btn';
    btn.type = 'button';
    function updateBtnLabel() {
      const sel = _selectedQuarters || [1,2,3,4];
      btn.innerHTML = sel.length === 4
        ? 'All Quarters <span class="arrow">&#9660;</span>'
        : sel.map(n => QUARTERS[n - 1].name).join(', ') + ' <span class="arrow">&#9660;</span>';
    }
    updateBtnLabel();

    const menu = document.createElement('div');
    menu.className = 'year-dropdown-menu';

    const allItem = document.createElement('label');
    allItem.className = 'year-dropdown-item';
    const allCb = document.createElement('input');
    allCb.type = 'checkbox';
    allCb.checked = true;
    allItem.appendChild(allCb);
    allItem.appendChild(document.createTextNode('All Quarters'));
    menu.appendChild(allItem);

    const divider = document.createElement('div');
    divider.className = 'year-dropdown-divider';
    menu.appendChild(divider);

    const qtrCbs = [];
    QUARTERS.forEach(q => {
      const item = document.createElement('label');
      item.className = 'year-dropdown-item';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = true;
      cb.value = q.num;
      qtrCbs.push(cb);
      item.appendChild(cb);
      item.appendChild(document.createTextNode(q.name));
      menu.appendChild(item);
    });

    function applyQuarterMonths() {
      const sel = _selectedQuarters || [1,2,3,4];
      const months = [];
      sel.forEach(q => months.push(...QUARTERS[q - 1].months));
      _selectedMonths = months.sort((a, b) => a - b);
      reloadLobData();
    }

    allCb.addEventListener('change', () => {
      qtrCbs.forEach(cb => { cb.checked = allCb.checked; });
      if (allCb.checked) {
        _selectedQuarters = [1,2,3,4];
      } else {
        allCb.checked = true;
        qtrCbs.forEach(cb => { cb.checked = true; });
        _selectedQuarters = [1,2,3,4];
        return;
      }
      updateBtnLabel();
      applyQuarterMonths();
    });

    qtrCbs.forEach(cb => {
      cb.addEventListener('change', () => {
        const checked = qtrCbs.filter(c => c.checked).map(c => Number(c.value));
        if (checked.length === 0) {
          cb.checked = true;
          return;
        }
        _selectedQuarters = checked.sort((a, b) => a - b);
        allCb.checked = checked.length === 4;
        updateBtnLabel();
        applyQuarterMonths();
      });
    });

    container.innerHTML = '';
    const label = document.createElement('span');
    label.className = 'year-filter-label';
    label.textContent = 'Select Quarter';
    container.appendChild(label);
    container.appendChild(btn);
    container.appendChild(menu);

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      container.classList.toggle('open');
    });

    document.addEventListener('click', (e) => {
      if (!container.contains(e.target)) {
        container.classList.remove('open');
      }
    });
  }

  function buildMonthFilter() {
    const container = document.getElementById('salesMonthFilter');
    if (!container) return;
    container.style.display = '';
    container.className = 'year-filter';

    const MONTHS = [
      {num: 1, name: 'Jan'}, {num: 2, name: 'Feb'}, {num: 3, name: 'Mar'},
      {num: 4, name: 'Apr'}, {num: 5, name: 'May'}, {num: 6, name: 'Jun'},
      {num: 7, name: 'Jul'}, {num: 8, name: 'Aug'}, {num: 9, name: 'Sep'},
      {num: 10, name: 'Oct'}, {num: 11, name: 'Nov'}, {num: 12, name: 'Dec'},
    ];

    const btn = document.createElement('button');
    btn.className = 'year-dropdown-btn';
    btn.type = 'button';
    function updateBtnLabel() {
      const sel = _selectedMonths || MONTHS.map(m => m.num);
      btn.innerHTML = sel.length === 12
        ? 'All Months <span class="arrow">&#9660;</span>'
        : sel.map(n => MONTHS[n - 1].name).join(', ') + ' <span class="arrow">&#9660;</span>';
    }
    updateBtnLabel();

    const menu = document.createElement('div');
    menu.className = 'year-dropdown-menu';

    // "All" option
    const allItem = document.createElement('label');
    allItem.className = 'year-dropdown-item';
    const allCb = document.createElement('input');
    allCb.type = 'checkbox';
    allCb.checked = true;
    allItem.appendChild(allCb);
    allItem.appendChild(document.createTextNode('All Months'));
    menu.appendChild(allItem);

    const divider = document.createElement('div');
    divider.className = 'year-dropdown-divider';
    menu.appendChild(divider);

    const monthCbs = [];
    MONTHS.forEach(m => {
      const item = document.createElement('label');
      item.className = 'year-dropdown-item';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = true;
      cb.value = m.num;
      monthCbs.push(cb);
      item.appendChild(cb);
      item.appendChild(document.createTextNode(m.name));
      menu.appendChild(item);
    });

    allCb.addEventListener('change', () => {
      monthCbs.forEach(cb => { cb.checked = allCb.checked; });
      if (allCb.checked) {
        _selectedMonths = MONTHS.map(m => m.num);
      } else {
        allCb.checked = true;
        monthCbs.forEach(cb => { cb.checked = true; });
        _selectedMonths = MONTHS.map(m => m.num);
        return;
      }
      updateBtnLabel();
      reloadLobData();
    });

    monthCbs.forEach(cb => {
      cb.addEventListener('change', () => {
        const checked = monthCbs.filter(c => c.checked).map(c => Number(c.value));
        if (checked.length === 0) {
          cb.checked = true;
          return;
        }
        _selectedMonths = checked.sort((a, b) => a - b);
        allCb.checked = checked.length === 12;
        updateBtnLabel();
        reloadLobData();
      });
    });

    container.innerHTML = '';
    const label = document.createElement('span');
    label.className = 'year-filter-label';
    label.textContent = 'Select Month';
    container.appendChild(label);
    container.appendChild(btn);
    container.appendChild(menu);

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      container.classList.toggle('open');
    });

    document.addEventListener('click', (e) => {
      if (!container.contains(e.target)) {
        container.classList.remove('open');
      }
    });
  }

  function buildCustomerFilter(allCustomers) {
    const container = document.getElementById('sbTmsCustomerFilter');
    if (!container) return;

    if (!_selectedCustomers) _selectedCustomers = [...allCustomers];
    else {
      _selectedCustomers = _selectedCustomers.filter(c => allCustomers.includes(c));
      if (!_selectedCustomers.length) _selectedCustomers = [...allCustomers];
    }

    container.style.display = '';
    container.className = 'year-filter';

    const btn = document.createElement('button');
    btn.className = 'year-dropdown-btn';
    btn.type = 'button';
    function updateBtnLabel() {
      const sel = _selectedCustomers || allCustomers;
      btn.innerHTML = sel.length === allCustomers.length
        ? 'All Customers <span class="arrow">&#9660;</span>'
        : `${sel.length} Customer${sel.length !== 1 ? 's' : ''} <span class="arrow">&#9660;</span>`;
    }
    updateBtnLabel();

    const menu = document.createElement('div');
    menu.className = 'year-dropdown-menu';
    menu.style.maxHeight = '340px';
    menu.style.overflowY = 'auto';

    const allItem = document.createElement('label');
    allItem.className = 'year-dropdown-item';
    const allCb = document.createElement('input');
    allCb.type = 'checkbox';
    allCb.checked = _selectedCustomers.length === allCustomers.length;
    allItem.appendChild(allCb);
    allItem.appendChild(document.createTextNode('All Customers'));
    menu.appendChild(allItem);

    const divider = document.createElement('div');
    divider.className = 'year-dropdown-divider';
    menu.appendChild(divider);

    const custCbs = [];
    allCustomers.forEach(cust => {
      const item = document.createElement('label');
      item.className = 'year-dropdown-item';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = _selectedCustomers.includes(cust);
      cb.value = cust;
      custCbs.push(cb);
      item.appendChild(cb);
      item.appendChild(document.createTextNode(cust));
      menu.appendChild(item);
    });

    allCb.addEventListener('change', () => {
      custCbs.forEach(cb => { cb.checked = allCb.checked; });
      if (allCb.checked) {
        _selectedCustomers = [...allCustomers];
      } else {
        allCb.checked = true;
        custCbs.forEach(cb => { cb.checked = true; });
        _selectedCustomers = [...allCustomers];
        return;
      }
      updateBtnLabel();
      reRender();
    });

    custCbs.forEach(cb => {
      cb.addEventListener('change', () => {
        const checked = custCbs.filter(c => c.checked).map(c => c.value);
        if (checked.length === 0) {
          cb.checked = true;
          return;
        }
        _selectedCustomers = checked;
        allCb.checked = checked.length === allCustomers.length;
        updateBtnLabel();
        reRender();
      });
    });

    container.innerHTML = '';
    const label = document.createElement('span');
    label.className = 'year-filter-label';
    label.textContent = 'Select Customer';
    container.appendChild(label);
    container.appendChild(btn);
    container.appendChild(menu);

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      container.classList.toggle('open');
    });

    document.addEventListener('click', (e) => {
      if (!container.contains(e.target)) {
        container.classList.remove('open');
      }
    });
  }

  async function reloadLobData() {
    try {
      const mfMonths = MonthFilter.getSelected('mfSalesBreakdown');
      const months = mfMonths || (_selectedMonths && _selectedMonths.length < 12 ? _selectedMonths : null);
      const lobData = await API.getSalesLob(months);
      if (lobData.error) return;
      _lastLobData = lobData;
      renderLob(lobData);
    } catch (e) {
      // silently skip
    }
  }

  function reRender() {
    if (_lastData) render(_lastData);
    if (_lastLobData) renderLob(_lastLobData);
  }

  function render(data) {
    document.getElementById('salesEmpty').style.display    = 'none';
    document.getElementById('salesDashboard').style.display = '';

    // Always reload LOB data (month filter may have changed)
    _lastLobData = null;
    loadLobData();
  }

  async function loadLobData() {
    try {
      const mfMonths = MonthFilter.getSelected('mfSalesBreakdown');
      const months = mfMonths || (_selectedMonths && _selectedMonths.length < 12 ? _selectedMonths : null);
      const lobData = await API.getSalesLob(months);
      if (lobData.error) return; // LOB file not loaded — hide section
      _lastLobData = lobData;
      renderLob(lobData);
    } catch (e) {
      // LOB file not available — silently skip
    }
  }

  function renderLob(data) {
    const allYears = data.years;
    const years = _selectedYears ? _selectedYears.filter(y => allYears.includes(y)) : allYears;
    if (!years.length) return;

    const lobSection = document.getElementById('lobSection');
    if (!lobSection) return;
    lobSection.style.display = '';

    const currentYear = years[years.length - 1];
    const yearData = data[String(currentYear)];
    if (!yearData) return;

    // Collect all unique rows across selected years so nothing is dropped
    const mainLobMap = {};
    const subLobMap = {};
    years.forEach(yr => {
      const yd = data[String(yr)];
      if (!yd) return;
      (yd.by_main_lob || []).forEach(r => { mainLobMap[r.main_lob] = r; });
      (yd.by_sub_lob || []).forEach(r => {
        const key = r.main_lob + '||' + r.sub_lob;
        subLobMap[key] = r;
      });
    });
    const allMainLob = Object.values(mainLobMap);
    const allSubLob = Object.values(subLobMap);

    // Customer chart (from LOB data, all selected years)
    const custByYear = {};
    years.forEach(yr => {
      const yd = data[String(yr)];
      custByYear[yr] = yd ? yd.by_customer : [];
    });

    // Build customer filter from the complete customer set across selected years
    const allCustomers = [...new Set(
      Object.values(custByYear).flatMap(rows => (rows || []).map(r => r.customer))
    )].sort();
    buildCustomerFilter(allCustomers);

    // Apply customer filter to per-year rows before rendering
    const selCustSet = new Set(_selectedCustomers || allCustomers);
    const filteredCustByYear = {};
    years.forEach(yr => {
      filteredCustByYear[yr] = (custByYear[yr] || []).filter(r => selCustSet.has(r.customer));
    });

    Charts.customerLobBar({ years, byYear: filteredCustByYear }, 'chartCustomerBar');

    // Customer mix % chart
    Charts.customerMixPctBar({ years, byYear: filteredCustByYear }, 'chartDellLob');

    // Customer revenue table
    renderCustomerTable(filteredCustByYear, years, data);

    // Charts
    // Main LOB: grouped bar across selected years
    const lobByYear = {};
    years.forEach(yr => {
      const yd = data[String(yr)];
      lobByYear[yr] = yd ? yd.by_main_lob : [];
    });
    Charts.lobGroupedBar({ years, byYear: lobByYear }, 'chartMainLob');

    // Sub LOB: horizontal bar for current year
    const { by_sub_lob } = yearData;
    Charts.lobHorizontalBar(
      by_sub_lob.slice(0, 10).map(r => ({ label: r.sub_lob, amount: r.amount, pct_of_revenue: r.pct_of_revenue })),
      'chartSubLob'
    );

    // Main LOB table
    renderLobTable('mainLobTableHead', 'mainLobTableBody', allMainLob, years, data, 'main_lob');

    // Sub LOB YoY changes (graphic panel)
    renderSubLobChanges(years, data);

    // Sub LOB table
    renderLobTable('subLobTableHead', 'subLobTableBody', allSubLob, years, data, 'sub_lob');
  }

  function renderSubLobChanges(years, allData) {
    const panel = document.getElementById('subLobChangesPanel');
    if (!panel) return;

    if (years.length < 2) {
      panel.innerHTML = '';
      return;
    }

    const currentYear = years[years.length - 1];
    const priorYear = years[years.length - 2];
    const curData = allData[String(currentYear)];
    const priData = allData[String(priorYear)];
    if (!curData || !priData) { panel.innerHTML = ''; return; }

    // Build sub-LOB lookup for both years
    const curMap = {};
    (curData.by_sub_lob || []).forEach(r => { curMap[r.sub_lob] = (curMap[r.sub_lob] || 0) + r.amount; });
    const priMap = {};
    (priData.by_sub_lob || []).forEach(r => { priMap[r.sub_lob] = (priMap[r.sub_lob] || 0) + r.amount; });

    // Compute deltas
    const allSubs = new Set([...Object.keys(curMap), ...Object.keys(priMap)]);
    const changes = [];
    allSubs.forEach(sub => {
      const cur = curMap[sub] || 0;
      const pri = priMap[sub] || 0;
      const delta = cur - pri;
      if (Math.abs(delta) < 500) return;
      const pct = pri ? (delta / Math.abs(pri) * 100) : (cur ? 100 : 0);
      changes.push({ sub_lob: sub, current: cur, prior: pri, delta, pct });
    });

    if (!changes.length) { panel.innerHTML = ''; return; }

    // Sort by delta descending (biggest growth first)
    changes.sort((a, b) => b.delta - a.delta);

    const growth = changes.filter(c => c.delta > 0);
    const decline = changes.filter(c => c.delta < 0);
    const totalGrowth = growth.reduce((s, c) => s + c.delta, 0);
    const totalDecline = decline.reduce((s, c) => s + c.delta, 0);
    const netChange = totalGrowth + totalDecline;
    const maxAbs = Math.max(...changes.map(c => Math.abs(c.delta)), 1);

    const GREEN = '#16A34A';
    const RED = '#DC2626';
    const sign = v => v >= 0 ? '+' : '';

    let html = `
      <div style="margin-bottom:20px;border-radius:12px;overflow:hidden;border:1px solid #E5E7EB;background:#fff">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:16px 20px;background:#1E293B;border-bottom:1px solid #374151">
          <div>
            <div style="font-size:14px;font-weight:700;color:#fff">Sub LOB Revenue Changes</div>
            <div style="font-size:11px;color:#94A3B8;margin-top:2px">FY${priorYear} → FY${currentYear} · Year-over-Year comparison</div>
          </div>
          <div style="display:flex;gap:12px">
            <div style="text-align:center;padding:6px 14px;border-radius:8px;background:${netChange >= 0 ? '#16A34A22' : '#DC262622'}">
              <div style="font-size:10px;color:#94A3B8;text-transform:uppercase;letter-spacing:0.5px">Net Change</div>
              <div style="font-size:16px;font-weight:800;color:${netChange >= 0 ? '#4ADE80' : '#F87171'}">${sign(netChange)}${fmt(netChange)}</div>
            </div>
            <div style="text-align:center;padding:6px 14px;border-radius:8px;background:#16A34A22">
              <div style="font-size:10px;color:#94A3B8;text-transform:uppercase;letter-spacing:0.5px">Growth</div>
              <div style="font-size:16px;font-weight:800;color:#4ADE80">+${fmt(totalGrowth)}</div>
            </div>
            <div style="text-align:center;padding:6px 14px;border-radius:8px;background:#DC262622">
              <div style="font-size:10px;color:#94A3B8;text-transform:uppercase;letter-spacing:0.5px">Decline</div>
              <div style="font-size:16px;font-weight:800;color:#F87171">${fmt(totalDecline)}</div>
            </div>
          </div>
        </div>

        <div style="padding:16px 20px">
          <!-- Dual-axis waterfall: growth left, decline right -->
          <div style="display:flex;gap:24px;flex-wrap:wrap">

            <!-- Growth column -->
            <div style="flex:1;min-width:280px">
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #DCFCE7">
                <div style="width:10px;height:10px;border-radius:2px;background:${GREEN}"></div>
                <span style="font-size:12px;font-weight:700;color:#374151;text-transform:uppercase;letter-spacing:0.5px">Growing (${growth.length})</span>
                <span style="margin-left:auto;font-size:12px;font-weight:700;color:${GREEN}">+${fmt(totalGrowth)}</span>
              </div>`;

    if (growth.length) {
      growth.forEach(c => {
        const barW = Math.min(Math.abs(c.delta) / maxAbs * 100, 100).toFixed(1);
        html += `
              <div style="display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid #F3F4F6">
                <div style="width:140px;font-size:11px;color:#374151;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${c.sub_lob}">${c.sub_lob}</div>
                <div style="flex:1;height:18px;background:#F0FDF4;border-radius:4px;overflow:hidden;position:relative">
                  <div style="height:100%;width:${barW}%;background:linear-gradient(90deg,#BBF7D0,${GREEN});border-radius:4px;transition:width 0.4s ease"></div>
                </div>
                <div style="width:90px;text-align:right;font-size:11px;font-weight:700;color:${GREEN};font-family:'JetBrains Mono',monospace">+${fmt(c.delta)}</div>
                <div style="width:50px;text-align:right;font-size:10px;color:#6B7280;font-family:'JetBrains Mono',monospace">+${c.pct.toFixed(1)}%</div>
              </div>`;
      });
    } else {
      html += `<div style="padding:12px 0;font-size:11px;color:#9CA3AF;text-align:center">No growth segments</div>`;
    }

    html += `
            </div>

            <!-- Decline column -->
            <div style="flex:1;min-width:280px">
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;padding-bottom:8px;border-bottom:2px solid #FEE2E2">
                <div style="width:10px;height:10px;border-radius:2px;background:${RED}"></div>
                <span style="font-size:12px;font-weight:700;color:#374151;text-transform:uppercase;letter-spacing:0.5px">Declining (${decline.length})</span>
                <span style="margin-left:auto;font-size:12px;font-weight:700;color:${RED}">${fmt(totalDecline)}</span>
              </div>`;

    if (decline.length) {
      decline.forEach(c => {
        const barW = Math.min(Math.abs(c.delta) / maxAbs * 100, 100).toFixed(1);
        html += `
              <div style="display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid #F3F4F6">
                <div style="width:140px;font-size:11px;color:#374151;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${c.sub_lob}">${c.sub_lob}</div>
                <div style="flex:1;height:18px;background:#FEF2F2;border-radius:4px;overflow:hidden;position:relative">
                  <div style="height:100%;width:${barW}%;background:linear-gradient(90deg,#FECACA,${RED});border-radius:4px;transition:width 0.4s ease"></div>
                </div>
                <div style="width:90px;text-align:right;font-size:11px;font-weight:700;color:${RED};font-family:'JetBrains Mono',monospace">${fmt(c.delta)}</div>
                <div style="width:50px;text-align:right;font-size:10px;color:#6B7280;font-family:'JetBrains Mono',monospace">${c.pct.toFixed(1)}%</div>
              </div>`;
      });
    } else {
      html += `<div style="padding:12px 0;font-size:11px;color:#9CA3AF;text-align:center">No declining segments</div>`;
    }

    html += `
            </div>
          </div>
        </div>
      </div>`;

    panel.innerHTML = html;
  }

  function renderLobTable(headId, bodyId, rows, years, allData, groupKey) {
    const head = document.getElementById(headId);
    const body = document.getElementById(bodyId);
    if (!head || !body) return;

    const fmt = Charts.fmt;
    const fmtPct = Tables.fmtPct;
    const hasYoy = years.length >= 2;
    const currentYear = years[years.length - 1];
    const priorYear = hasYoy ? years[years.length - 2] : null;

    // Build header
    let hHtml = '<tr>';
    if (groupKey === 'sub_lob') hHtml += '<th>Main LOB</th>';
    hHtml += `<th>${groupKey === 'main_lob' ? 'Main LOB' : 'Sub LOB'}</th>`;
    years.forEach(yr => {
      hHtml += `<th class="right">${yr} $</th>`;
      hHtml += `<th class="right">${yr} %</th>`;
    });
    if (hasYoy) {
      hHtml += '<th class="right">YoY $</th>';
      hHtml += '<th class="right">YoY %</th>';
    }
    hHtml += '</tr>';
    head.innerHTML = hHtml;

    // Sort rows by amount descending; for sub_lob also group by Main LOB
    let sortedRows = [...rows];
    if (groupKey === 'main_lob') {
      sortedRows.sort((a, b) => b.amount - a.amount);
    } else if (groupKey === 'sub_lob') {
      // Determine Main LOB order by total amount descending
      const mainLobTotals = {};
      sortedRows.forEach(r => {
        mainLobTotals[r.main_lob] = (mainLobTotals[r.main_lob] || 0) + r.amount;
      });
      sortedRows.sort((a, b) => {
        // First by Main LOB total (descending)
        const lobDiff = (mainLobTotals[b.main_lob] || 0) - (mainLobTotals[a.main_lob] || 0);
        if (lobDiff !== 0) return lobDiff;
        // Then by amount within the same Main LOB (descending)
        return b.amount - a.amount;
      });
    }

    // Helper to find amount for a given year/group
    function findAmt(yr, row) {
      const yrData = allData[String(yr)];
      const key = groupKey === 'main_lob' ? 'by_main_lob' : 'by_sub_lob';
      const items = yrData ? yrData[key] : [];
      const match = items.find(r => r[groupKey] === row[groupKey]);
      return match ? match.amount : 0;
    }
    function findPct(yr, row) {
      const yrData = allData[String(yr)];
      const key = groupKey === 'main_lob' ? 'by_main_lob' : 'by_sub_lob';
      const items = yrData ? yrData[key] : [];
      const match = items.find(r => r[groupKey] === row[groupKey]);
      return match ? match.pct_of_revenue : 0;
    }

    // Build body
    body.innerHTML = '';
    let lastMainLob = '';

    sortedRows.forEach(row => {
      const tr = document.createElement('tr');

      // Add visual separator between Main LOB groups for sub_lob table
      if (groupKey === 'sub_lob' && row.main_lob !== lastMainLob && lastMainLob !== '') {
        tr.style.borderTop = '2px solid var(--border)';
      }
      lastMainLob = row.main_lob;

      let html = '';
      if (groupKey === 'sub_lob') html += `<td class="label-cell" style="font-weight:500">${row.main_lob}</td>`;
      html += `<td class="label-cell">${row[groupKey]}</td>`;

      years.forEach(yr => {
        html += `<td class="right">${fmt(findAmt(yr, row))}</td>`;
        html += `<td class="right">${fmtPct(findPct(yr, row))}</td>`;
      });

      // YoY columns
      if (hasYoy) {
        const currAmt = findAmt(currentYear, row);
        const priorAmt = findAmt(priorYear, row);
        const yoyAbs = currAmt - priorAmt;
        const yoyPct = priorAmt !== 0 ? (yoyAbs / Math.abs(priorAmt) * 100) : (currAmt !== 0 ? 100 : 0);
        const cls = yoyAbs >= 0 ? 'var-green' : 'var-red';
        const sign = yoyAbs >= 0 ? '+' : '';
        html += `<td class="right ${cls}">${sign}${fmt(yoyAbs)}</td>`;
        html += `<td class="right ${cls}">${sign}${yoyPct.toFixed(1)}%</td>`;
      }

      tr.innerHTML = html;
      body.appendChild(tr);
    });

    // Total row
    const totalTr = document.createElement('tr');
    totalTr.style.fontWeight = 'bold';
    totalTr.style.borderTop = '2px solid var(--border)';
    let totalHtml = '';
    if (groupKey === 'sub_lob') totalHtml += '<td></td>';
    totalHtml += '<td class="label-cell">Total</td>';
    years.forEach(yr => {
      const yrData = allData[String(yr)];
      const total = yrData ? yrData.total_revenue : 0;
      totalHtml += `<td class="right">${fmt(total)}</td>`;
      totalHtml += `<td class="right">100.0%</td>`;
    });
    if (hasYoy) {
      const currTotal = allData[String(currentYear)]?.total_revenue || 0;
      const priorTotal = allData[String(priorYear)]?.total_revenue || 0;
      const totalYoyAbs = currTotal - priorTotal;
      const totalYoyPct = priorTotal !== 0 ? (totalYoyAbs / Math.abs(priorTotal) * 100) : 0;
      const cls = totalYoyAbs >= 0 ? 'var-green' : 'var-red';
      const sign = totalYoyAbs >= 0 ? '+' : '';
      totalHtml += `<td class="right ${cls}">${sign}${fmt(totalYoyAbs)}</td>`;
      totalHtml += `<td class="right ${cls}">${sign}${totalYoyPct.toFixed(1)}%</td>`;
    }
    totalTr.innerHTML = totalHtml;
    body.appendChild(totalTr);

    // Duties & Taxes row (only for sub_lob table)
    if (groupKey === 'sub_lob') {
      const dtTr = document.createElement('tr');
      dtTr.style.fontStyle = 'italic';
      dtTr.style.color = 'var(--text-secondary)';
      let dtHtml = '<td></td><td class="label-cell">Duties & Taxes (Account Revenue)</td>';
      years.forEach(yr => {
        const yrData = allData[String(yr)];
        const dtAmt = yrData ? (yrData.duties_and_taxes_revenue || 0) : 0;
        const totalRev = yrData ? (yrData.total_revenue || 0) : 0;
        const dtPct = totalRev ? (dtAmt / totalRev * 100) : 0;
        dtHtml += `<td class="right">${fmt(dtAmt)}</td>`;
        dtHtml += `<td class="right">${fmtPct(dtPct)}</td>`;
      });
      if (hasYoy) {
        const currDt = allData[String(currentYear)]?.duties_and_taxes_revenue || 0;
        const priorDt = allData[String(priorYear)]?.duties_and_taxes_revenue || 0;
        const dtYoyAbs = currDt - priorDt;
        const dtYoyPct = priorDt !== 0 ? (dtYoyAbs / Math.abs(priorDt) * 100) : (currDt !== 0 ? 100 : 0);
        const cls = dtYoyAbs >= 0 ? 'var-green' : 'var-red';
        const sign = dtYoyAbs >= 0 ? '+' : '';
        dtHtml += `<td class="right ${cls}">${sign}${fmt(dtYoyAbs)}</td>`;
        dtHtml += `<td class="right ${cls}">${sign}${dtYoyPct.toFixed(1)}%</td>`;
      }
      dtTr.innerHTML = dtHtml;
      body.appendChild(dtTr);
    }
  }

  function renderCustomerTable(custByYear, years, lobData) {
    const head = document.getElementById('salesTableHead');
    const body = document.getElementById('salesTableBody');
    if (!head || !body) return;

    const hasYoy = years.length >= 2;
    const currentYear = years[years.length - 1];
    const priorYear = hasYoy ? years[years.length - 2] : null;

    // Collect all unique customers across years
    const custSet = new Set();
    Object.values(custByYear).forEach(rows =>
      rows.forEach(r => custSet.add(r.customer))
    );

    // Build rows with per-year amounts
    const customers = [...custSet].map(cust => {
      const row = { customer: cust };
      years.forEach(yr => {
        const match = (custByYear[yr] || []).find(r => r.customer === cust);
        row[yr] = match ? match.amount : 0;
        const yrData = lobData[String(yr)];
        const totalRev = yrData ? yrData.total_revenue : 0;
        row[`${yr}_pct`] = totalRev ? (row[yr] / totalRev * 100) : 0;
      });
      return row;
    });
    customers.sort((a, b) => (b[currentYear] || 0) - (a[currentYear] || 0));

    // Header
    let hHtml = '<tr><th>Customer</th>';
    years.forEach(yr => {
      hHtml += `<th class="right">${yr} $</th>`;
      hHtml += `<th class="right">${yr} %</th>`;
    });
    if (hasYoy) {
      hHtml += '<th class="right">YoY $</th>';
      hHtml += '<th class="right">YoY %</th>';
    }
    hHtml += '</tr>';
    head.innerHTML = hHtml;

    // Body
    body.innerHTML = '';
    customers.forEach(row => {
      const tr = document.createElement('tr');
      let html = `<td class="label-cell">${row.customer}</td>`;
      years.forEach(yr => {
        html += `<td class="right">${fmt(row[yr])}</td>`;
        html += `<td class="right">${fmtPct(row[`${yr}_pct`])}</td>`;
      });
      if (hasYoy) {
        const currAmt = row[currentYear] || 0;
        const priorAmt = row[priorYear] || 0;
        const yoyAbs = currAmt - priorAmt;
        const yoyPct = priorAmt !== 0 ? (yoyAbs / Math.abs(priorAmt) * 100) : (currAmt !== 0 ? 100 : 0);
        const cls = yoyAbs >= 0 ? 'var-green' : 'var-red';
        const sign = yoyAbs >= 0 ? '+' : '';
        html += `<td class="right ${cls}">${sign}${fmt(yoyAbs)}</td>`;
        html += `<td class="right ${cls}">${sign}${yoyPct.toFixed(1)}%</td>`;
      }
      tr.innerHTML = html;
      body.appendChild(tr);
    });

    // Total row
    const totalTr = document.createElement('tr');
    totalTr.style.fontWeight = 'bold';
    totalTr.style.borderTop = '2px solid var(--border)';
    let totalHtml = '<td class="label-cell">Total</td>';
    years.forEach(yr => {
      const yrData = lobData[String(yr)];
      const total = yrData ? yrData.total_revenue : 0;
      totalHtml += `<td class="right">${fmt(total)}</td>`;
      totalHtml += `<td class="right">100.0%</td>`;
    });
    if (hasYoy) {
      const currTotal = lobData[String(currentYear)]?.total_revenue || 0;
      const priorTotal = lobData[String(priorYear)]?.total_revenue || 0;
      const totalYoyAbs = currTotal - priorTotal;
      const totalYoyPct = priorTotal !== 0 ? (totalYoyAbs / Math.abs(priorTotal) * 100) : 0;
      const cls = totalYoyAbs >= 0 ? 'var-green' : 'var-red';
      const sign = totalYoyAbs >= 0 ? '+' : '';
      totalHtml += `<td class="right ${cls}">${sign}${fmt(totalYoyAbs)}</td>`;
      totalHtml += `<td class="right ${cls}">${sign}${totalYoyPct.toFixed(1)}%</td>`;
    }
    totalTr.innerHTML = totalHtml;
    body.appendChild(totalTr);
  }

  return { load };
})();
