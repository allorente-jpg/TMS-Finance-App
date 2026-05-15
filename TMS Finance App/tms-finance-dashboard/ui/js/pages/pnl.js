/**
 * pnl.js — P&L Summary page with 3-level drill-down and filters
 */
const PnlPage = (() => {
  let _allYears = [];
  let _selectedYears = null;
  let _selectedMonths = null;
  let _selectedQuarters = null;

  async function load() {
    window.App.showSpinner();
    try {
      const data = await API.getPnl();
      if (data.error) { window.App.showError(data.error); return; }
      _allYears = data.all_years || data.years;
      _selectedYears = [..._allYears];
      _selectedMonths = [1,2,3,4,5,6,7,8,9,10,11,12];
      _selectedQuarters = [1,2,3,4];
      buildYearFilter(_allYears);
      buildQuarterFilter();
      buildMonthFilter();
      render(data);
    } catch (e) {
      window.App.showError('Failed to load P&L: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  async function reloadData() {
    window.App.showSpinner();
    try {
      const data = await API.getPnl(_selectedYears, _selectedMonths);
      if (data.error) { window.App.showError(data.error); return; }
      render(data);
    } catch (e) {
      window.App.showError('Failed to load P&L: ' + e.message);
    } finally {
      window.App.hideSpinner();
    }
  }

  function render(data) {
    const { years, rows, trend, other_expenses_detail } = data;

    document.getElementById('pnlEmpty').style.display    = 'none';
    document.getElementById('pnlDashboard').style.display = '';

    // Trend chart
    Charts.revenueTrendLine(trend, 'chartPnlTrend');

    // P&L table with drill-down
    const currentYear = years[years.length - 1];
    Tables.renderPnlTable(
      rows,
      years,
      currentYear,
      (key, year) => API.getPnlAccountDetail(key, year),
      (label, year) => API.getTransactionsForLabel(label, year),
      other_expenses_detail || {},
    );
  }

  // ── Year Filter ──────────────────────────────────────────────────────────
  function buildYearFilter(allYears) {
    const container = document.getElementById('pnlYearFilter');
    if (!container) return;
    container.style.display = '';
    container.className = 'year-filter';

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

    const menu = document.createElement('div');
    menu.className = 'year-dropdown-menu';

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

    allCb.addEventListener('change', () => {
      yearCbs.forEach(cb => { cb.checked = allCb.checked; });
      if (allCb.checked) {
        _selectedYears = [...allYears];
      } else {
        allCb.checked = true;
        yearCbs.forEach(cb => { cb.checked = true; });
        _selectedYears = [...allYears];
        return;
      }
      updateBtnLabel();
      reloadData();
    });

    yearCbs.forEach(cb => {
      cb.addEventListener('change', () => {
        const checked = yearCbs.filter(c => c.checked).map(c => Number(c.value));
        if (checked.length === 0) {
          cb.checked = true;
          return;
        }
        _selectedYears = checked.sort((a, b) => a - b);
        allCb.checked = checked.length === allYears.length;
        updateBtnLabel();
        reloadData();
      });
    });

    container.innerHTML = '';
    const label = document.createElement('span');
    label.className = 'year-filter-label';
    label.textContent = 'Select Year';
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

  // ── Quarter Filter ───────────────────────────────────────────────────────
  function buildQuarterFilter() {
    const container = document.getElementById('pnlQuarterFilter');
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
      // Sync month filter checkboxes
      syncMonthCheckboxes();
      reloadData();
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

  // ── Month Filter ─────────────────────────────────────────────────────────
  let _monthCbs = [];
  let _monthAllCb = null;
  let _monthBtnUpdate = null;

  function syncMonthCheckboxes() {
    if (!_monthCbs.length) return;
    _monthCbs.forEach(cb => {
      cb.checked = _selectedMonths.includes(Number(cb.value));
    });
    if (_monthAllCb) {
      _monthAllCb.checked = _selectedMonths.length === 12;
    }
    if (_monthBtnUpdate) _monthBtnUpdate();
  }

  function buildMonthFilter() {
    const container = document.getElementById('pnlMonthFilter');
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
      const sel = _selectedMonths || [1,2,3,4,5,6,7,8,9,10,11,12];
      btn.innerHTML = sel.length === 12
        ? 'All Months <span class="arrow">&#9660;</span>'
        : sel.map(n => MONTHS[n - 1].name).join(', ') + ' <span class="arrow">&#9660;</span>';
    }
    _monthBtnUpdate = updateBtnLabel;
    updateBtnLabel();

    const menu = document.createElement('div');
    menu.className = 'year-dropdown-menu';

    const allItem = document.createElement('label');
    allItem.className = 'year-dropdown-item';
    const allCb = document.createElement('input');
    allCb.type = 'checkbox';
    allCb.checked = true;
    _monthAllCb = allCb;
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
    _monthCbs = monthCbs;

    allCb.addEventListener('change', () => {
      monthCbs.forEach(cb => { cb.checked = allCb.checked; });
      if (allCb.checked) {
        _selectedMonths = [1,2,3,4,5,6,7,8,9,10,11,12];
        _selectedQuarters = [1,2,3,4];
      } else {
        allCb.checked = true;
        monthCbs.forEach(cb => { cb.checked = true; });
        _selectedMonths = [1,2,3,4,5,6,7,8,9,10,11,12];
        _selectedQuarters = [1,2,3,4];
        return;
      }
      updateBtnLabel();
      reloadData();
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
        reloadData();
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

  return { load };
})();
