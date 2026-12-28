/* The small sample behind Blockflow's zoom animations and "Follow one item": six invented people, seven months, a few
   requisitions. Same people, rates and inputs as "Follow one number" and the Layers grids. Only inputs live here; every
   other number on the map is calculated from the formulas on the blocks themselves (shared/trace-core.js).
   build(skip) returns the inputs with one item left out, which is how the map measures what that item contributes. */
(function () {
  'use strict';
  var day = function (s) { return s ? Date.parse(s) / 864e5 : null; };
  var MONTHS = ['Dec 26', 'Jan 27', 'Feb 27', 'Mar 27', 'Apr 27', 'May 27', 'Jun 27'];
  var START = ['2026-12-01', '2027-01-01', '2027-02-01', '2027-03-01', '2027-04-01', '2027-05-01', '2027-06-01'];
  var END = ['2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31', '2027-06-30'];
  var DEP = ['Engineering', 'Sales', 'Finance'], LOC = ['London', 'Austin', 'Berlin'], LEVEL = ['IC2', 'IC3', 'M1'], CUR = ['GBP', 'EUR', 'USD'];
  var VERSION = ['Actual', 'Budget FY27', 'Q3 Forecast'], CC = ['CC-100 Engineering', 'CC-200 Sales', 'CC-300 Finance'];
  var CODE = { Engineering: 'ENG', Sales: 'SLS', Finance: 'FIN', London: 'LON', Austin: 'AUS', Berlin: 'BER' };
  var FX = { GBP: 1.25, EUR: 1.10, USD: 1 }, BEN = { London: 0.15, Austin: 0.20, Berlin: 0.25 };
  /*            id       name            department     location  level  currency  base    start         end */
  var PEOPLE = [
    ['E-1042', 'Priya Nair', 'Engineering', 'London', 'IC3', 'GBP', 72000, '2027-03-01', null],
    ['E-0877', 'Marcus Webb', 'Engineering', 'Austin', 'M1', 'USD', 120000, '2023-05-01', null],
    ['E-1003', 'Kenji Mori', 'Engineering', 'London', 'IC2', 'GBP', 57600, '2024-02-01', null],
    ['E-0915', 'Ana Souza', 'Sales', 'Austin', 'IC3', 'USD', 96000, '2022-09-01', null],
    ['E-0721', 'Lena Fischer', 'Finance', 'Berlin', 'IC3', 'EUR', 84000, '2021-01-01', null],
    ['E-1101', 'Omar Haddad', 'Finance', 'Austin', 'M1', 'USD', 108000, '2023-01-01', '2027-04-30']
  ].map(function (r) { return { id: r[0], name: r[1], dep: r[2], loc: r[3], level: r[4], cur: r[5], base: r[6], start: r[7], end: r[8] }; });
  var REQS = [
    { id: 'REQ-0412', dep: 'Engineering', loc: 'London', level: 'IC2', month: 'Apr 27', open: 41, status: 'Approved' },
    { id: 'REQ-0419', dep: 'Sales', loc: 'Austin', level: 'IC3', month: 'Feb 27', open: 63, status: 'Approved' },
    { id: 'REQ-0425', dep: 'Engineering', loc: 'Austin', level: 'IC2', month: 'May 27', open: 28, status: 'Approved' },
    { id: 'REQ-0388', dep: 'Finance', loc: 'Berlin', level: 'IC3', month: 'Dec 26', open: 97, status: 'Filled' }
  ];
  var BONUS = [['Marcus Webb', 6000], ['Ana Souza', 9600]];
  var PLANNED = [
    { id: 'plan-sales', dep: 'Sales', loc: 'London', level: 'IC2', month: 'Mar 27', version: 'Q3 Forecast', n: 1 },
    { id: 'plan-sales-budget', dep: 'Sales', loc: 'London', level: 'IC2', month: 'Feb 27', version: 'Budget FY27', n: 1 },
    { id: 'plan-finance', dep: 'Finance', loc: 'Berlin', level: 'IC2', month: 'May 27', version: 'Q3 Forecast', n: 1 }
  ];
  var RATES = {
    ASM_Benefits_Rate: { dim: LOC, v: BEN, versions: true },
    ASM_Attrition_Rate: { dim: DEP, v: { Engineering: .06, Sales: .12, Finance: .08 }, versions: true, budget: -.01 },
    ASM_Payroll_Tax_Rate: { dim: LOC, v: { London: .138, Austin: .0765, Berlin: .20 } },
    ASM_FX_Rate: { dim: CUR, v: FX, months: true },
    ASM_Bonus_Target: { dim: LEVEL, v: { IC2: .05, IC3: .08, M1: .12 }, versions: true },
    ASM_401k_Match_Rate: { dim: LOC, v: { London: 0, Austin: .04, Berlin: 0 } },
    ASM_Hiring_Lag_Months: { dim: DEP, v: { Engineering: 2, Sales: 2, Finance: 2 } },
    ASM_Agency_Fee_Rate: { dim: LEVEL, v: { IC2: .15, IC3: .18, M1: .20 } },
    ASM_Equity_Grant_Value: { dim: LEVEL, v: { IC2: 4800, IC3: 9600, M1: 19200 } }
  };
  var BENCH = { IC2: 72000, IC3: 96000, M1: 120000 };
  var usd = function (p) { return Math.round(p.base * FX[p.cur] / 12); };
  var paid = function (p) { return p.start < '2026-12-31'; };
  var pick = function (rows, k) { return rows.map(function (r) { return r ? r[k] : null; }); };
  var dim = function (t, v) { return { type: 'dimension', target: t, values: v }; }, num = function (v) { return { type: 'number', values: v }; };

  /* Left-out items keep their place with every property blank, so the same cell means the same thing in both runs. */
  function build(skip) {
    skip = skip || {};
    var P = PEOPLE.map(function (p) { return skip.kind === 'person' && skip.id === p.name ? null : p; });
    var R = REQS.filter(function (r) { return r.status === 'Approved'; }).map(function (r) { return skip.kind === 'req' && skip.id === r.id ? null : r; });
    var live = PEOPLE.filter(paid), gone = function (n) { return skip.kind === 'person' && skip.id === n; };
    var pay = live.map(function (p) { return gone(p.name) ? null : { emp: p.name, dep: p.dep, loc: p.loc, month: 'Dec 26', v: usd(p) }; });
    var ben = live.map(function (p) { return gone(p.name) ? null : { emp: p.name, month: 'Dec 26', v: Math.round(usd(p) * BEN[p.loc]) }; });
    var bon = BONUS.map(function (b) { var p = PEOPLE.filter(function (x) { return x.name === b[0]; })[0]; return gone(b[0]) ? null : { emp: b[0], dep: p.dep, loc: p.loc, month: 'Dec 26', v: b[1] }; });
    var ros = live.map(function (p) { return gone(p.name) ? null : { emp: p.name, dep: p.dep, month: 'Dec 26', status: 'Active' }; })
      .concat([{ emp: 'Former hire', dep: 'Sales', month: 'Dec 26', status: 'Terminated' }]);
    var list = function (rows, label, props) { return { items: rows.map(label), properties: props }; };
    var label = function (key) { return function (r, i) { return key[i]; }; };
    var payNames = live.map(function (p) { return p.name; }), bonNames = BONUS.map(function (b) { return b[0]; });
    var dimensions = {
      Department: { items: DEP }, Location: { items: LOC }, 'Job Level': { items: LEVEL }, Currency: { items: CUR }, Version: { items: VERSION }, 'Cost Center': { items: CC },
      'Employment Type': { items: ['Full-time', 'Part-time'] }, Status: { items: ['Active', 'Terminated'] },
      Month: { items: MONTHS, properties: { 'Start Date': num(START.map(day)), 'End Date': num(END.map(day)) } },
      Employee: { items: PEOPLE.map(function (p) { return p.name; }), properties: {
        Department: dim('Department', pick(P, 'dep')), Location: dim('Location', pick(P, 'loc')), 'Job Level': dim('Job Level', pick(P, 'level')), Currency: dim('Currency', pick(P, 'cur')),
        'Cost Center': dim('Cost Center', P.map(function (p) { return p ? CC[DEP.indexOf(p.dep)] : null; })), 'Base Salary': num(pick(P, 'base')),
        'Start Date': num(P.map(function (p) { return p ? day(p.start) : null; })), 'Termination Date': num(P.map(function (p) { return p ? day(p.end) : null; })), 'FTE %': num(P.map(function (p) { return p ? 1 : null; })) } },
      'Payroll Actuals': list(pay, label(payNames), { Employee: dim('Employee', pick(pay, 'emp')), Department: dim('Department', pick(pay, 'dep')), Location: dim('Location', pick(pay, 'loc')), Month: dim('Month', pick(pay, 'month')), Amount: num(pick(pay, 'v')) }),
      'Bonus Payouts': list(bon, label(bonNames), { Employee: dim('Employee', pick(bon, 'emp')), Department: dim('Department', pick(bon, 'dep')), Location: dim('Location', pick(bon, 'loc')), Month: dim('Month', pick(bon, 'month')), Amount: num(pick(bon, 'v')) }),
      'Benefits Enrollments': list(ben, label(payNames), { Employee: dim('Employee', pick(ben, 'emp')), Month: dim('Month', pick(ben, 'month')), 'Employer Cost': num(pick(ben, 'v')) }),
      'Open Reqs': list(R, label(['REQ-0412', 'REQ-0419', 'REQ-0425']), { 'Req ID': num(R.map(function (r, i) { return r ? i + 1 : null; })), Department: dim('Department', pick(R, 'dep')), Location: dim('Location', pick(R, 'loc')), 'Job Level': dim('Job Level', pick(R, 'level')), 'Target Start': dim('Month', pick(R, 'month')), 'Days Open': num(pick(R, 'open')) }),
      'Roster Snapshots': list(ros, label(payNames.concat(['Former hire'])), { Employee: num(ros.map(function (r) { return r ? 1 : null; })), Department: dim('Department', pick(ros, 'dep')), 'Snapshot Month': dim('Month', pick(ros, 'month')), Status: dim('Status', pick(ros, 'status')) })
    };
    var inputs = {};
    Object.keys(RATES).forEach(function (n) {
      var r = RATES[n], rows = []; inputs[n] = rows;
      r.dim.forEach(function (d) {
        if (skip.kind === 'rate' && skip.block === n && skip.id === d) return;
        if (r.versions) VERSION.forEach(function (v) { rows.push([d, v, +(r.v[d] + (v === 'Budget FY27' ? r.budget || 0 : 0)).toFixed(6)]); });
        else if (r.months) MONTHS.forEach(function (m) { rows.push([d, m, r.v[d]]); });
        else rows.push([d, r.v[d]]);
      });
    });
    inputs.HIRE_Salary_Benchmark = []; LEVEL.forEach(function (l) { LOC.forEach(function (o) { inputs.HIRE_Salary_Benchmark.push([l, o, BENCH[l]]); }); });
    inputs.HIRE_Planned_Hires = PLANNED.filter(function (p) { return !(skip.kind === 'plan' && skip.id === p.id); }).map(function (p) { return [p.dep, p.loc, p.level, p.month, p.version, p.n]; });
    inputs.SET_Switchover_Month = [['Actual', day(END[6])], ['Budget FY27', day('2026-11-30')], ['Q3 Forecast', day(END[0])]];
    return { dimensions: dimensions, inputs: inputs };
  }

  /* ---- what sits outside the formulas: source records, warehouse tables and lists, as rows ----
     Each row: key, label, cells, who (the item it belongs to), from (rows it came from, as 'block/key'). A row that a filter
     drops simply has no child in the next table. */
  var money = function (v) { return v == null ? '' : Math.round(v).toLocaleString('en-US'); };
  var T = {}, person = function (p) { return 'person:' + p.name; }, req = function (r) { return 'req:' + r.id; };
  var live = PEOPLE.filter(paid);
  T.s_workday = { head: ['Worker', 'Department', 'Site', 'Base pay', 'Hired'], rows: PEOPLE.map(function (p) { return { key: p.id, label: p.id, cells: [p.name, p.dep, p.loc, p.cur + ' ' + money(p.base), p.start], who: person(p) }; }),
    say: 'Workday holds one record per person. This is where a person starts.' };
  T.s_greenhouse = { head: ['Opening', 'Level', 'Site', 'Status'], rows: REQS.map(function (r) { return { key: r.id, label: r.id, cells: [r.dep, r.level, r.loc, r.status], who: req(r) }; }), say: 'Recruiters open and close requisitions here.' };
  var gl = []; live.forEach(function (p) { var v = usd(p), a = Math.floor(v / 2); [['a', a, '15 Dec'], ['b', v - a, '31 Dec']].forEach(function (h) { gl.push({ key: 'JE-' + p.id.slice(2) + h[0], id: p.id, p: p, v: h[1], d: h[2] }); }); });
  T.s_netsuite = { head: ['Account', 'Posted', 'Amount'], rows: gl.map(function (g) { return { key: g.key, label: g.key, cells: ['6000 Salaries', g.d, g.v], who: person(g.p) }; }), sum: 2, say: 'Payroll posts to the ledger twice a month, so each person has two lines for December.' };
  T.w_gl = { head: ['worker_id', 'account', 'posted', 'amount'], rows: gl.map(function (g) { return { key: g.key, label: g.key, cells: [g.id, '6000', g.d, g.v], who: person(g.p), from: ['s_netsuite/' + g.key] }; }), sum: 3, op: 'land', sql: 'copy into raw.netsuite.gl_lines', mark: 'copy into', say: 'The nightly load copies every ledger line as it is. Nothing is joined or summed yet, so the line only knows a worker id.' };
  T.w_workers = { head: ['worker_name', 'dept', 'site', 'cur', 'base'], rows: PEOPLE.map(function (p) { return { key: p.id, label: p.id, cells: [p.name, CODE[p.dep], CODE[p.loc], p.cur, p.base], who: person(p), from: ['s_workday/' + p.id] }; }), op: 'land', sql: 'copy into raw.workday.workers', mark: 'copy into', say: 'The record lands as it is, with department and site as short codes.' };
  T.w_reqs = { head: ['dept', 'level', 'site', 'status'], rows: REQS.map(function (r) { return { key: r.id, label: r.id, cells: [CODE[r.dep], r.level, CODE[r.loc], r.status], who: req(r), from: ['s_greenhouse/' + r.id] }; }), op: 'land', sql: 'copy into raw.greenhouse.requisitions', mark: 'copy into', say: 'Every requisition lands, filled ones included.' };
  T.w_payroll = { head: ['employee', 'department', 'month', 'amount'], rows: live.map(function (p) { return { key: p.id, label: p.id, cells: [p.name, p.dep, 'Dec 26', usd(p)], who: person(p), from: ['w_gl/JE-' + p.id.slice(2) + 'a', 'w_gl/JE-' + p.id.slice(2) + 'b', 'w_workers/' + p.id] }; }), sum: 3, op: 'join',
    sql: 'select w.worker_name, w.dept, date_trunc(\'month\', g.posted), sum(g.amount)\nfrom gl_lines g join workers w using (worker_id)\ngroup by 1, 2, 3', mark: 'join workers w using (worker_id)', say: 'Two things happen at once. The join swaps the worker id for a name and department, and group by adds the two pay runs into one monthly row.' };
  T.w_roster = { head: ['employee', 'department', 'location', 'currency', 'salary'], rows: PEOPLE.map(function (p) { return { key: p.id, label: p.id, cells: [p.name, p.dep, p.loc, p.cur, p.base], who: person(p), from: ['w_workers/' + p.id] }; }), op: 'clean',
    sql: 'select worker_name, d.name, s.name, cur, base\nfrom workers join dept d using (dept) join site s using (site)', mark: 'join dept d using (dept) join site s using (site)', say: 'Codes become the names Pigment uses, so ENG turns into Engineering. One row in, one row out, and no amount changes.' };
  T.w_openreqs = { head: ['department', 'level', 'location', 'start'], rows: REQS.filter(function (r) { return r.status === 'Approved'; }).map(function (r) { return { key: r.id, label: r.id, cells: [r.dep, r.level, r.loc, r.month], who: req(r), from: ['w_reqs/' + r.id] }; }), op: 'filter',
    sql: 'select * from requisitions\nwhere status = \'Approved\'', mark: "where status = 'Approved'", say: 'Only approved requisitions pass. A filled one stops here and never reaches Pigment.' };
  T.t_payroll = { head: ['Employee', 'Department', 'Month', 'Amount'], rows: live.map(function (p) { return { key: p.name, label: p.name, cells: [p.name, p.dep, 'Dec 26', usd(p)], who: person(p), from: ['w_payroll/' + p.id] }; }), sum: 3, op: 'land', say: 'The import matches each text to an item in a Pigment list. From here a row knows its Department as a dimension, not a word.' };
  T.t_reqs = { head: ['Department', 'Job Level', 'Location', 'Target Start'], rows: T.w_openreqs.rows.map(function (r) { return { key: r.key, label: r.label, cells: r.cells.slice(), who: r.who, from: ['w_openreqs/' + r.key] }; }), op: 'land', say: 'Each approved requisition becomes one row in a Pigment transaction list.' };
  T.d_employee = { head: ['Department', 'Location', 'Job Level', 'Currency', 'Base Salary'], rows: PEOPLE.map(function (p) { return { key: p.name, label: p.name, cells: [p.dep, p.loc, p.level, p.cur, p.base], who: person(p), from: ['w_roster/' + p.id] }; }), op: 'land', say: 'The row becomes a list item. Its columns become properties, and formulas use those properties to find it: Employee.Location, Employee.Currency.' };
  T.t_benefits = { head: ['Employee', 'Month', 'Employer Cost'], rows: live.map(function (p) { return { key: p.name, label: p.name, cells: [p.name, 'Dec 26', Math.round(usd(p) * BEN[p.loc])], who: person(p), from: ['s_workday/' + p.id] }; }), sum: 2, op: 'land', say: 'December’s employer benefit cost, one row per person.' };
  T.t_bonus = { head: ['Employee', 'Department', 'Month', 'Amount'], rows: BONUS.map(function (b) { var p = PEOPLE.filter(function (x) { return x.name === b[0]; })[0]; return { key: b[0], label: b[0], cells: [b[0], p.dep, 'Dec 26', b[1]], who: person(p), from: [] }; }), sum: 3, op: 'land', say: 'Bonuses paid in December.' };
  T.t_roster = { head: ['Employee', 'Snapshot Month', 'Status'], rows: live.map(function (p) { return { key: p.name, label: p.name, cells: [p.name, 'Dec 26', 'Active'], who: person(p), from: ['s_workday/' + p.id] }; }).concat([{ key: 'Former hire', label: 'Former hire', cells: ['Former hire', 'Dec 26', 'Terminated'], from: [] }]), op: 'land', say: 'A picture of the roster at month end, used to count people who left.' };
  var items = { d_department: DEP, d_location: LOC, d_joblevel: LEVEL, d_currency: CUR, d_version: VERSION, d_month: MONTHS, d_costcenter: CC, d_emptype: ['Full-time', 'Part-time'] };
  Object.keys(items).forEach(function (id) { T[id] = { head: ['Item'], rows: items[id].map(function (n) { return { key: n, label: n, cells: [n], from: [] }; }), op: 'land', say: 'A list. Its items are the rows and columns that metrics are built on.' }; });

  /* Tables, boards, frames, analyses and other apps show metrics rather than calculate them. A ratio is worked out from its two totals. */
  var S = {
    HC: ['Headcount', 'm_ending'], COST: ['Workforce cost', 'm_wfcost'], CPH: ['Cost per head', 'm_cph', ['m_wfcost', 'm_ending']], VAR: ['Budget variance', 'm_var'],
    ATT: ['Attrition', 'm_attrition'], NEW: ['New hires', 'm_newhires'], HIRE: ['New hire cost', 'm_hirecost'], PLAN: ['Planned hires', 'm_planned'], BACK: ['Backfills', 'm_backfills'], ROST: ['Roster headcount', 'm_existing'],
    EMP: ['Employee cost', 'm_empcost'], BON: ['Bonus', 'm_bonus'], CC: ['Cost by cost center', 'm_wfcc'], AVP: ['Leavers vs plan', 'm_attrvar'], REQ: ['Open req starts', 'm_reqstarts']
  };
  var SHOW = {
    tb_summary: [S.COST, S.HC, S.CPH], tb_bridge: [S.ROST, S.NEW, S.BACK, S.ATT, S.HC], b_overview: [S.COST, S.HC, S.CPH, S.VAR], b_hiring: [S.PLAN, S.REQ, S.HIRE],
    f_pulse: [S.HC, S.COST, S.VAR], f_funnel: [S.PLAN, S.REQ, S.NEW, S.HIRE], c_variance: [S.VAR, S.COST, S.HC, S.CPH], c_attrition: [S.ATT, S.HC], c_hiring: [S.NEW, S.HIRE, S.REQ],
    a_fpa: [S.COST], a_sales: [S.HC], b_comp: [S.EMP, S.BON, S.CC], b_hcreview: [S.HC, S.NEW, S.ATT, S.AVP]
  };

  var groups = [
    { label: 'People', items: PEOPLE.map(function (p) { return { kind: 'person', id: p.name, label: p.name, sub: p.dep + ', ' + p.loc, tag: person(p) }; }) },
    { label: 'Open requisitions', items: REQS.map(function (r) { return { kind: 'req', id: r.id, label: r.id, sub: r.level + ' in ' + r.dep + ', ' + r.loc + (r.status === 'Filled' ? ' (already filled)' : ''), tag: req(r) }; }) },
    { label: 'Planned hires', items: PLANNED.map(function (p) { return { kind: 'plan', id: p.id, label: p.level + ' in ' + p.dep + ', ' + p.month, sub: 'typed on the Hiring Plan board, ' + p.version, tag: 'plan:' + p.id, version: p.version }; }) },
    { label: 'Rates', items: [['ASM_Benefits_Rate', 'London', 'Benefits rate'], ['ASM_Payroll_Tax_Rate', 'Austin', 'Payroll tax rate'], ['ASM_FX_Rate', 'EUR', 'FX rate'], ['ASM_Attrition_Rate', 'Sales', 'Attrition rate']].map(function (r) { return { kind: 'rate', block: r[0], id: r[1], label: r[2] + ', ' + r[1], sub: 'one assumption, everywhere it reaches', tag: 'rate:' + r[0] + ':' + r[1] }; }) }
  ];
  window.BF_MOTION = { listCols: { Employee: ['Department', 'Location', 'Base Salary', 'Start Date'], 'Open Reqs': ['Department', 'Location', 'Job Level', 'Target Start'] }, version: 'Q3 Forecast', time: 'Month', build: build, tables: T, show: SHOW, flat: { b_assump: ['m_attr', 'm_benrate', 'm_taxrate'] }, groups: groups };
})();
