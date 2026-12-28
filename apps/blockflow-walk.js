/* Blockflow: "Follow one number". One employee's pay travels from the Workday export to the Workforce Overview
   board, through the real blocks of the Workforce Planning sample model. Sample data: six people, six months.
   Every number is computed here from the rows below, and the tie-out checks its own sums. */
(function () {
  'use strict';
  if (!window.TLWalk) return;
  var F = TLWalk.fmt;
  var M = ['Jan 27', 'Feb 27', 'Mar 27', 'Apr 27', 'May 27', 'Jun 27'];
  var FX = { GBP: 1.25, EUR: 1.10, USD: 1 };            /* ASM_FX_Rate, Dec 26 */
  var BEN = { London: 0.15, Austin: 0.20, Berlin: 0.25 }; /* ASM_Benefits_Rate by Location, Q3 Forecast */
  var CODE = { Engineering: 'ENG', Sales: 'SLS', Finance: 'FIN', London: 'LON', Austin: 'AUS', Berlin: 'BER' };
  var EMP = [
    { id: 'E-1042', name: 'Priya Nair', dept: 'Engineering', loc: 'London', cur: 'GBP', base: 72000, from: 2, to: 5 },
    { id: 'E-0877', name: 'Marcus Webb', dept: 'Engineering', loc: 'Austin', cur: 'USD', base: 120000, from: 0, to: 5 },
    { id: 'E-1003', name: 'Kenji Mori', dept: 'Engineering', loc: 'London', cur: 'GBP', base: 57600, from: 0, to: 5 },
    { id: 'E-0915', name: 'Ana Souza', dept: 'Sales', loc: 'Austin', cur: 'USD', base: 96000, from: 0, to: 5 },
    { id: 'E-0721', name: 'Lena Fischer', dept: 'Finance', loc: 'Berlin', cur: 'EUR', base: 84000, from: 0, to: 5 },
    { id: 'E-1101', name: 'Omar Haddad', dept: 'Finance', loc: 'Austin', cur: 'USD', base: 108000, from: 0, to: 3 }
  ];
  EMP.forEach(function (e) {
    e.usd = e.base * FX[e.cur]; e.mo = e.usd / 12;
    e.active = M.map(function (_, i) { return i >= e.from && i <= e.to; });
    e.sal = e.active.map(function (a) { return a ? e.mo : null; });
    e.ben = e.sal.map(function (v) { return v == null ? null : v * BEN[e.loc]; });
    e.cost = e.sal.map(function (v, i) { return v == null ? null : v + e.ben[i]; });
  });
  var USD = { fmt: { pre: '$' } }, $f = function (v) { return F(v, { pre: '$' }); };
  var sum = function (a) { return a.reduce(function (s, v) { return s + (v || 0); }, 0); };
  var byId = function (id) { return EMP.filter(function (e) { return e.id === id; })[0] || EMP[0]; };
  var DL = []; EMP.forEach(function (e) { var k = e.dept + ' · ' + e.loc; if (DL.indexOf(k) < 0) DL.push(k); });
  var DEPTS = ['Engineering', 'Sales', 'Finance'];
  var Q = [['Q1 FY27', [0, 1, 2]], ['Q2 FY27', [3, 4, 5]]];
  var annual = sum(EMP.map(function (e) { return e.usd; }));
  var dateOf = function (i) { return '2027-0' + (i + 1) + '-01'; };
  var endOf = function (e) { return e.to < 5 ? ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31'][e.to] : ''; };

  function heroOf(st) { var e = byId(st.hero); return { e: e, m: e.from }; }
  function rowsEmp(st, withSub) { var h = heroOf(st).e; return EMP.map(function (e) { return { key: e.id, label: withSub ? e.name : e.id, sub: withSub ? e.id : e.name, hero: e === h, pick: e.id }; }); }

  /* ---- step views ---- */
  function vSource(st, clean) {
    var H = heroOf(st).e, cols = [{ key: 'dept', label: 'department' }, { key: 'loc', label: 'location' }, { key: 'cur', label: 'currency' }, { key: 'base', label: 'base_salary' }, { key: 'start', label: 'hire_date' }, { key: 'end', label: 'term_date' }];
    var cells = [];
    EMP.forEach(function (e, r) {
      var hr = e === H, vals = [clean ? e.dept : CODE[e.dept], clean ? e.loc : CODE[e.loc], e.cur, F(e.base), clean ? dateOf(e.from) : dateOf(e.from).replace(/-/g, '/'), endOf(e)];
      vals.forEach(function (v, c) { cells.push({ key: e.id + ':' + cols[c].key, r: r, c: c, text: v, txt: c !== 3, herorow: hr, hero: hr && c === 3, blank: c === 5 && !v }); });
    });
    return { rowHead: 'worker', colHead: 'columns', rows: rowsEmp(st, false), cols: cols, cells: cells, colMax: 108, shape: [6, 6],
      total: annual, totalLabel: 'Control total at Dec 26 rates (GBP ' + F(sum(EMP.filter(function (e) { return e.cur === 'GBP'; }).map(function (e) { return e.base; }))) + ', EUR ' + F(sum(EMP.filter(function (e) { return e.cur === 'EUR'; }).map(function (e) { return e.base; }))) + ', USD ' + F(sum(EMP.filter(function (e) { return e.cur === 'USD'; }).map(function (e) { return e.base; }))) + ')',
      fmt: USD.fmt, heroWho: H.name + ', ' + (clean ? H.dept + ' · ' + H.loc : CODE[H.dept] + ' / ' + CODE[H.loc]) + ', starts ' + M[H.from], heroVal: H.cur + ' ' + F(H.base) + ' a year', tie: clean ? { from: annual, lines: [] } : null };
  }
  function vList(st) {
    var H = heroOf(st).e, cols = [{ key: 'dept', label: 'Department' }, { key: 'loc', label: 'Location' }, { key: 'cur', label: 'Currency' }, { key: 'base', label: 'Base Salary' }, { key: 'start', label: 'Start Date' }, { key: 'end', label: 'Termination' }];
    var cells = [];
    EMP.forEach(function (e, r) {
      var hr = e === H, vals = [e.dept, e.loc, e.cur, F(e.base), M[e.from], e.to < 5 ? M[e.to] + ' end' : ''];
      vals.forEach(function (v, c) { cells.push({ key: e.id + ':' + cols[c].key, r: r, c: c, text: v, txt: c !== 3, dim: c < 3, herorow: hr, hero: hr && c === 3, blank: c === 5 && !v }); });
    });
    return { rowHead: 'Employee (list items)', colHead: 'properties', rows: rowsEmp(st, true), cols: cols, cells: cells, colMax: 108, shape: [6, 1], shapeHero: [EMP.indexOf(H), 0],
      total: annual, fmt: USD.fmt, totalLabel: 'Control total at Dec 26 rates', heroWho: H.name + ' is now a list item', heroVal: H.cur + ' ' + F(H.base), heroNote: 'Department, Location and Currency are now dimension items, not text.', tie: { from: annual, lines: [] } };
  }
  function vBase(st) {
    var H = heroOf(st).e, cells = EMP.map(function (e, r) { return { key: e.id + ':usd', r: r, c: 0, v: e.usd, fmt: USD.fmt, from: [e.id + ':base'], hero: e === H, tip: e.cur + ' ' + F(e.base) + ' × ' + FX[e.cur] + ' = ' + $f(e.usd) }; });
    return { rowHead: 'Employee', colHead: '', rows: rowsEmp(st, true), cols: [{ key: 'usd', label: 'USD', from: ['base'] }], cells: cells, colMax: 140, shape: [6, 1],
      total: annual, fmt: USD.fmt, totalLabel: 'Sum of COMP_Base_Salary', heroWho: H.name + ', annual, in USD', heroVal: $f(H.usd), heroNote: H.cur + ' ' + F(H.base) + ' × ' + FX[H.cur] + ' (Dec 26 rate for ' + H.cur + ')',
      tie: { from: annual, lines: [] } };
  }
  function vActive(st) {
    var H = heroOf(st).e, cells = [];
    EMP.forEach(function (e, r) { e.active.forEach(function (a, c) { cells.push({ key: e.id + ':m' + c, r: r, c: c, text: a ? '✓' : '', bool: true, blank: !a, from: [e.id + ':usd'], hero: e === H && c === H.from, herorow: e === H }); }); });
    return { rowHead: 'Employee', colHead: 'Month', rows: rowsEmp(st, true), cols: M.map(function (m, i) { return { key: 'm' + i, label: m, from: ['usd'] }; }), cells: cells, colMax: 116, shape: [6, 6], shapeHero: [EMP.indexOf(H), H.from],
      total: annual, fmt: USD.fmt, totalLabel: 'Annual salary, unchanged: flags hold no money', heroWho: H.name + ' is active from ' + M[H.from] + (H.to < 5 ? ' to ' + M[H.to] : ''), heroVal: 'TRUE in ' + M[H.from],
      heroNote: 'Start Date ≤ Month end, and no Termination Date before it.', tie: { from: annual, lines: [] } };
  }
  function vSalary(st) {
    var H = heroOf(st).e, cells = [], lines = [['Six months of a year: ÷ 2', -annual / 2]];
    EMP.forEach(function (e, r) { e.sal.forEach(function (v, c) { cells.push({ key: e.id + ':m' + c, r: r, c: c, v: v, fmt: USD.fmt, blank: v == null, hero: e === H && c === H.from, herorow: e === H }); }); });
    EMP.forEach(function (e) { var off = e.active.filter(function (a) { return !a; }).length; if (off) lines.push([e.name + (e.from > 0 ? ' not started ' + M.slice(0, e.from).join(', ') : ' left after ' + M[e.to]), -off * e.mo]); });
    return { rowHead: 'Employee', colHead: 'Month', rows: rowsEmp(st, true), cols: M.map(function (m, i) { return { key: 'm' + i, label: m }; }), cells: cells, colMax: 116, shape: [6, 6], shapeHero: [EMP.indexOf(H), H.from],
      total: sum(EMP.map(function (e) { return sum(e.sal); })), fmt: USD.fmt, totalLabel: 'COMP_Salary_Monthly, Jan to Jun', heroWho: H.name + ', ' + M[H.from], heroVal: $f(H.mo), heroNote: $f(H.usd) + ' ÷ 12, only where the flag is TRUE',
      tie: { from: annual, fromLabel: 'Annual base salary', lines: lines } };
  }
  function vBenefits(st) {
    var H = heroOf(st).e, cells = [];
    EMP.forEach(function (e, r) { e.ben.forEach(function (v, c) { cells.push({ key: e.id + ':m' + c, r: r, c: c, v: v, fmt: USD.fmt, blank: v == null, hero: e === H && c === H.from, herorow: e === H, tip: v == null ? '' : $f(e.sal[c]) + ' × ' + BEN[e.loc] * 100 + '% (' + e.loc + ')' }); }); });
    var lines = Object.keys(BEN).map(function (l) { var s = sum(EMP.filter(function (e) { return e.loc === l; }).map(function (e) { return sum(e.sal); })); return [l + ': ' + $f(s) + ' × ' + BEN[l] * 100 + '%', s * BEN[l]]; });
    return { rowHead: 'Employee', colHead: 'Month', rows: rowsEmp(st, true).map(function (r, i) { r.sub = EMP[i].loc + ' · ' + BEN[EMP[i].loc] * 100 + '%'; return r; }), cols: M.map(function (m, i) { return { key: 'm' + i, label: m }; }), cells: cells, colMax: 116, shape: [6, 6], shapeHero: [EMP.indexOf(H), H.from],
      total: sum(EMP.map(function (e) { return sum(e.ben); })), fmt: USD.fmt, totalLabel: 'COMP_Benefits, Jan to Jun', heroWho: H.name + ', ' + M[H.from], heroVal: $f(H.ben[H.from]), heroNote: $f(H.mo) + ' × ' + BEN[H.loc] * 100 + '%, the ' + H.loc + ' rate',
      tie: { from: 0, fromLabel: 'A new block starts at zero', lines: lines } };
  }
  function vCost(st) {
    var H = heroOf(st).e, cells = [];
    EMP.forEach(function (e, r) { e.cost.forEach(function (v, c) { cells.push({ key: e.id + ':m' + c, r: r, c: c, v: v, fmt: USD.fmt, blank: v == null, hero: e === H && c === H.from, herorow: e === H }); }); });
    var sal = sum(EMP.map(function (e) { return sum(e.sal); })), ben = sum(EMP.map(function (e) { return sum(e.ben); }));
    return { rowHead: 'Employee', colHead: 'Month', rows: rowsEmp(st, true), cols: M.map(function (m, i) { return { key: 'm' + i, label: m }; }), cells: cells, colMax: 116, shape: [6, 6], shapeHero: [EMP.indexOf(H), H.from],
      total: sal + ben, fmt: USD.fmt, totalLabel: 'COMP_Employee_Cost, Jan to Jun', heroWho: H.name + ', ' + M[H.from], heroVal: $f(H.cost[H.from]), heroNote: $f(H.mo) + ' salary + ' + $f(H.ben[H.from]) + ' benefits',
      tie: { from: sal, fromLabel: 'COMP_Salary_Monthly', lines: [['+ COMP_Benefits', ben], ['+ tax, bonus, 401k, equity (zero in this sample)', 0]] } };
  }
  function vRollup(st) {
    var H = heroOf(st).e, hk = H.dept + ' · ' + H.loc, cells = [], hr = DL.indexOf(hk);
    var rows = DL.map(function (k) { var who = EMP.filter(function (e) { return e.dept + ' · ' + e.loc === k; }); return { key: 'dl:' + k, label: k, sub: who.map(function (e) { return e.name.split(' ')[0]; }).join(' + '), hero: k === hk, from: who.map(function (e) { return e.id; }) }; });
    DL.forEach(function (k, r) {
      var who = EMP.filter(function (e) { return e.dept + ' · ' + e.loc === k; });
      M.forEach(function (_, c) { var v = sum(who.map(function (e) { return e.cost[c]; })); cells.push({ key: 'dl:' + k + ':m' + c, r: r, c: c, v: v || null, blank: !v, fmt: USD.fmt, from: who.map(function (e) { return e.id + ':m' + c; }), hero: k === hk && c === H.from, herorow: k === hk, tip: who.map(function (e) { return e.name.split(' ')[0] + ' ' + (e.cost[c] ? $f(e.cost[c]) : '—'); }).join(' + ') }); });
    });
    var tot = sum(EMP.map(function (e) { return sum(e.cost); })), mates = EMP.filter(function (e) { return e !== H && e.dept + ' · ' + e.loc === hk; });
    return { rowHead: 'Department · Location', colHead: 'Month', rows: rows, cols: M.map(function (m, i) { return { key: 'm' + i, label: m }; }), cells: cells, colMax: 116, rowW: 170, shape: [DL.length, 6], shapeHero: [hr, H.from],
      total: tot, fmt: USD.fmt, totalLabel: 'RPT_Workforce_Cost, Jan to Jun', heroWho: hk + ', ' + M[H.from], heroVal: $f(cells.filter(function (c) { return c.hero; })[0].v),
      heroNote: mates.length ? H.name.split(' ')[0] + ' ' + $f(H.cost[H.from]) + ' + ' + mates.map(function (e) { return e.name.split(' ')[0] + ' ' + (e.cost[H.from] ? $f(e.cost[H.from]) : '$0'); }).join(' + ') : 'Only ' + H.name.split(' ')[0] + ' sits here, so the cell keeps the value.',
      tie: { from: tot, lines: [['Six people become ' + DL.length + ' rows; nothing is lost', 0]] } };
  }
  function vBoard(st) {
    var H = heroOf(st).e, hq = H.from < 3 ? 0 : 1, cells = [];
    var rows = DEPTS.map(function (d) { return { key: 'd:' + d, label: d, hero: d === H.dept, from: DL.filter(function (k) { return k.indexOf(d) === 0; }).map(function (k) { return 'dl:' + k; }) }; });
    DEPTS.forEach(function (d, r) {
      var who = EMP.filter(function (e) { return e.dept === d; });
      Q.forEach(function (q, c) { var v = sum(who.map(function (e) { return sum(q[1].map(function (i) { return e.cost[i]; })); })); cells.push({ key: 'd:' + d + ':q' + c, r: r, c: c, v: v, fmt: USD.fmt, hero: d === H.dept && c === hq, herorow: d === H.dept, from: [].concat.apply([], DL.filter(function (k) { return k.indexOf(d) === 0; }).map(function (k) { return q[1].map(function (i) { return 'dl:' + k + ':m' + i; }); })) }); });
      cells.push({ key: 'd:' + d + ':h', r: r, c: 2, v: sum(who.map(function (e) { return sum(e.cost); })), fmt: USD.fmt, herorow: d === H.dept });
    });
    var tot = sum(EMP.map(function (e) { return sum(e.cost); })), heroCell = cells.filter(function (c) { return c.hero; })[0];
    return { rowHead: 'Department', colHead: 'Quarter', rows: rows, cols: [{ key: 'q0', label: 'Q1 FY27' }, { key: 'q1', label: 'Q2 FY27' }, { key: 'h', label: 'H1 total' }], cells: cells, colMax: 140, shape: [3, 2], shapeHero: [DEPTS.indexOf(H.dept), hq],
      total: tot, fmt: USD.fmt, totalLabel: 'Workforce Overview: H1 workforce cost', heroWho: H.dept + ', ' + Q[hq][0], heroVal: $f(heroCell.v),
      heroNote: H.name.split(' ')[0] + '’s ' + M[H.from] + ' cost of ' + $f(H.cost[H.from]) + ' is ' + Math.round(H.cost[H.from] / heroCell.v * 1000) / 10 + '% of this cell.',
      tie: { from: tot, lines: [['Months roll into quarters; locations fold into departments', 0]] } };
  }

  var steps = [
    { id: 'w_workers', short: 'WORKDAY.WORKERS', block: { name: 'WORKDAY.WORKERS', type: 'wtable' }, dims: 'One row per worker, codes as text', view: function (st) { return vSource(st, false); },
      say: '<b>Start at the source.</b> Workday lands one row per worker in the warehouse. Everything is text: department and location are codes, pay is in the local currency. Click any name to follow that person instead.',
      align: [{ from: 'worker row', to: 'worker row', how: 'nightly Workday connector' }] },
    { id: 'w_roster', short: 'MART.EMPLOYEE_ROSTER', block: { name: 'MART.EMPLOYEE_ROSTER', type: 'wtable' }, dims: 'One row per worker, cleaned by dbt', view: function (st) { return vSource(st, true); },
      say: '<b>dbt cleans the rows.</b> Codes become names Pigment can match to list items (ENG → Engineering), and dates get one format. No number changes, so the control total ties.',
      align: [{ from: 'ENG, LON', to: 'Engineering, London', how: 'dbt model: stg → mart' }] },
    { id: 'd_employee', short: 'Employee list', block: { name: 'Employee', type: 'dimension' }, dims: 'Dimension list · 6 items · properties', view: vList,
      say: '<b>Each row becomes a list item.</b> The text in Department, Location and Currency now points at items of those lists. That is what lets later formulas line dimensions up with <code>Employee.Location</code>.',
      align: [{ from: 'row', to: 'Employee item' }, { from: 'text', to: 'Department, Location, Currency', how: 'dimension-typed properties' }] },
    { id: 'm_base', short: 'COMP_Base_Salary', block: { name: 'COMP_Base_Salary', type: 'metric' }, dims: 'Metric · Employee', view: vBase,
      formula: "Employee.'Base Salary'\n  * ASM_FX_Rate[SELECT: Month.\"Dec 26\"][BY: Employee.Currency]", mod: '[BY: Employee.Currency]',
      say: '<b>Six columns become one.</b> The FX rate lives on Currency × Month. <code>SELECT</code> picks the Dec 26 rate, then <code>BY: Employee.Currency</code> hands each employee the rate for their currency, so it lines up on Employee.',
      align: [{ from: 'Currency × Month', to: 'Currency', how: '[SELECT: Month."Dec 26"]' }, { from: 'Currency', to: 'Employee', how: '[BY: Employee.Currency]' }] },
    { id: 'm_active', short: 'HC_Active_Flag', block: { name: 'HC_Active_Flag', type: 'metric' }, dims: 'Metric · Employee × Month · Boolean', view: vActive,
      formula: "// Active from the start month through the month they leave\nIF('Employee'.'Start Date' <= 'Month'.'End Date'\n  AND IFBLANK('Employee'.'Termination Date' >= 'Month'.'Start Date', TRUE), TRUE)", mod: "IFBLANK",
      say: '<b>One column spreads across the months.</b> Comparing an Employee property with a Month property gives Employee × Month. The shape is now a grid; the money has not moved yet.',
      align: [{ from: 'Employee', to: 'Employee' }, { from: '', to: 'Month', how: "from Month.'End Date' in the formula" }] },
    { id: 'm_salary', short: 'COMP_Salary_Monthly', block: { name: 'COMP_Salary_Monthly', type: 'metric' }, dims: 'Metric · Employee × Month (Q3 Forecast shown)', view: vSalary,
      formula: "// Where the person is active, a twelfth of the annual salary\nIF('HC_Active_Flag', 'COMP_Base_Salary' / 12)", mod: "IF('HC_Active_Flag',",
      say: '<b>Money fills the grid.</b> Each active month gets a twelfth of the annual salary; inactive months stay blank. The tie-out shows exactly where the half-year total goes.',
      align: [{ from: 'Employee', to: 'Employee × Month', how: 'implicit ADD CONSTANT: Month, masked by the flag' }] },
    { id: 'm_benefits', short: 'COMP_Benefits', block: { name: 'COMP_Benefits', type: 'metric' }, dims: 'Metric · Employee × Month', view: vBenefits,
      formula: 'COMP_Salary_Monthly * ASM_Benefits_Rate[BY: Employee.Location]', mod: '[BY: Employee.Location]',
      say: '<b>A rate on another dimension lines up.</b> Benefit rates are set per Location. <code>BY: Employee.Location</code> gives every employee the rate of their office, then it multiplies cell by cell.',
      align: [{ from: 'Location', to: 'Employee', how: '[BY: Employee.Location]' }, { from: 'Employee × Month', to: 'Employee × Month' }] },
    { id: 'm_empcost', short: 'COMP_Employee_Cost', block: { name: 'COMP_Employee_Cost', type: 'metric' }, dims: 'Metric · Employee × Month', view: vCost,
      formula: 'COMP_Salary_Monthly + COMP_Benefits + COMP_Payroll_Tax\n  + COMP_Bonus + COMP_401k_Match + COMP_Equity_Expense', mod: 'COMP_Salary_Monthly + COMP_Benefits',
      say: '<b>Same shape, values add.</b> Every input already has Employee × Month, so the cells add one to one. Tax, bonus, 401k and equity follow the same pattern; they are zero here to keep the sums readable.',
      align: [{ from: 'Employee × Month', to: 'Employee × Month', how: 'dimensions already match' }] },
    { id: 'm_wfcost', short: 'RPT_Workforce_Cost', block: { name: 'RPT_Workforce_Cost', type: 'metric' }, dims: 'Metric · Department × Location × Month', view: vRollup,
      formula: 'COMP_Employee_Cost[BY SUM: Employee.Department, Employee.Location]\n  + HIRE_New_Hire_Cost + HIRE_Recruiting_Cost[ADD: Location]', mod: '[BY SUM: Employee.Department, Employee.Location]',
      say: '<b>Rows collapse.</b> <code>BY SUM</code> swaps Employee for Department and Location and adds up everyone who shares a pair. Watch the followed cells fly into their new row. Hiring cost is zero in this sample.',
      align: [{ from: 'Employee', to: 'Department, Location', how: '[BY SUM: Employee.Department, Employee.Location]' }, { from: 'Month', to: 'Month' }] },
    { id: 'b_overview', short: 'Workforce Overview', block: { name: 'Workforce Overview', type: 'board' }, dims: 'Board · Department × Quarter', view: vBoard,
      say: '<b>The board number.</b> The board pivots by Department and rolls months into quarters. The total still equals the half-year cost of the six people we started with: it ties all the way back to Workday.',
      align: [{ from: 'Department × Location', to: 'Department', how: 'view pivot: Location hidden, summed' }, { from: 'Month', to: 'Quarter', how: "Month.'Quarter'" }] }
  ];
  /* the hero cell in Department cells uses dim chips */
  var st = document.createElement('style');
  st.textContent = '.tlw-cell.txt.dim{background:#E6EDF1;border-color:#BFD3EA;color:#1F56A3;font-weight:600}.tlw-cell.txt.dim.herorow{background:#E6EDF1}';
  document.head.appendChild(st);

  var walk = TLWalk.create({
    title: 'Follow one number', sub: 'One person’s pay, from the Workday export to the Workforce Overview board. Sample data: six people, Jan to Jun 2027.',
    storeKey: 'blockflow', steps: steps, hero: 'E-1042', pickRow: true, pickCell: false,
    heroes: EMP.map(function (e) { return { id: e.id, label: e.name + ' (' + e.dept + ', ' + e.loc + ')' }; }),
    fmt: { pre: '$' }, note: 'Sample data for teaching, built on the Workforce Planning sample model’s real block names and formulas. Version shown: Q3 Forecast.',
    onMap: function (s) { try { if (window.__bfSelect) window.__bfSelect(s.id, { focus: true }); } catch (e) {} }, mapLabel: 'Show this block on the map'
  });
  window.TLBlockflowWalk = walk;
  /* a clear way in: a button in the toolbar */
  function addButton() {
    var tb = document.getElementById('toolbar'); if (!tb || document.getElementById('walkBtn')) return;
    var b = document.createElement('button'); b.id = 'walkBtn'; b.type = 'button'; b.className = 'proc-btn walk-btn';
    b.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="3" cy="8" r="2" fill="currentColor"/><path d="M5 8h8M10 5l3 3-3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="lbl">Follow one number</span>';
    b.title = 'Follow one person’s pay through every block, with a running total that ties';
    b.addEventListener('click', function () { walk.open(0); });
    if (!window.__TLPJ) tb.appendChild(b); /* with a client project open, leave out this walk: it teaches on the sample model */
    if (window.TLLive) { /* point Blockflow at the viewer's own model, read live through their Pigment connector */
      var lb = document.createElement('button'); lb.id = 'liveBtn'; lb.type = 'button'; lb.className = 'proc-btn live-btn';
      lb.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><ellipse cx="8" cy="4" rx="5" ry="2"/><path d="M3 4v8c0 1.1 2.2 2 5 2s5-.9 5-2V4M3 8c0 1.1 2.2 2 5 2s5-.9 5-2"/></svg><span class="lbl">Live numbers</span>';
      lb.title = 'Follow one block with its real numbers from Pigment. Reads your own Pigment connection; nothing is saved.';
      tb.appendChild(lb); TLLive.mount({ app: 'blockflow', button: lb });
    }
    var css = document.createElement('style');
    css.textContent = '.live-btn{border-color:#B04F2B!important;color:#8F3F22!important;font-weight:600}.walk-btn{background:#B04F2B!important;color:#FFFDF9!important;border-color:#B04F2B!important;font-weight:600}.walk-btn:hover{background:#8F3F22!important}@container canvas (max-width: 720px){.walk-btn .lbl{display:inline!important}}';
    document.head.appendChild(css);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addButton); else addButton();
  /* first visit: open it once so the new view is found */
  setTimeout(function () { if (!window.__TLPJ && !walk.seen() && !/[?&]nowalk/.test(location.search)) walk.open(0); }, 600);
})();
