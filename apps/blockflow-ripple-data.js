/* The inputs you can change in Blockflow's "Change an input", for the sample model. Today's value is read from the
   sample itself (blockflow-motion-data.js), so it is never typed twice.
   steps: the values on the slider. make(v): the change, in the shape shared/ripple-core.js reads. */
(function () {
  'use strict';
  var D = window.BF_MOTION; if (!D) return;
  var built = D.build(), day = function (s) { return Date.parse(s) / 864e5; }, V = D.version;
  var MONTHS = built.dimensions.Month.items, FIRST = built.dimensions.Month.properties['Start Date'].values, LAST = built.dimensions.Month.properties['End Date'].values;
  var prop = function (l, i, p) { var d = built.dimensions[l]; return d.properties[p].values[d.items.indexOf(i)]; };
  var cell = function (b, w) { var r = built.inputs[b].filter(function (r) { return w.every(function (x, k) { return x == null || r[k] === x; }); })[0]; return r ? r[r.length - 1] : null; };
  var range = function (a, b, s) { var o = [], n = Math.round((b - a) / s); for (var i = 0; i <= n; i++) o.push(+(a + i * s).toFixed(6)); return o; };
  var pl = function (n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }, money = function (v) { return Math.round(v).toLocaleString('en-US'); }, pct = function (v) { return +(v * 100).toFixed(2) + '%'; };
  var first = function (n) { return n.split(' ')[0]; };
  var ON = V + ' only';

  function start(who, id, demo) {
    var idx = FIRST.map(function (_, k) { return k; }).slice(1);
    return { id: id, group: 'People', label: who + ', start date', note: 'Every version', steps: idx.map(function (k) { return FIRST[k]; }), now: prop('Employee', who, 'Start Date'), demo: day(demo), text: function (v) { return MONTHS[FIRST.indexOf(v)]; }, tick: function (v) { return MONTHS[FIRST.indexOf(v)].slice(0, 3); },
      make: function (v) { return { at: 'prop', list: 'Employee', item: who, prop: 'Start Date', value: v }; }, say: function (v, n) { var d = FIRST.indexOf(v) - FIRST.indexOf(n); return first(who) + ' starts ' + pl(Math.abs(d), 'month') + (d > 0 ? ' later' : ' earlier'); } };
  }
  function leave(who, id, demo) {
    var name = function (v) { return v == null ? 'Stays' : MONTHS[LAST.indexOf(v)]; };
    return { id: id, group: 'People', label: who + ', leave date', note: 'Every version', steps: LAST.slice(1).concat([null]), now: prop('Employee', who, 'Termination Date'), demo: demo ? day(demo) : null, text: function (v) { return v == null ? 'Stays' : 'End of ' + name(v); }, tick: function (v) { return v == null ? 'Stays' : name(v).slice(0, 3); },
      make: function (v) { return { at: 'prop', list: 'Employee', item: who, prop: 'Termination Date', value: v }; }, say: function (v) { return v == null ? first(who) + ' stays' : first(who) + ' leaves at the end of ' + name(v); } };
  }
  function salary(who, id, a, b, s, demo) {
    var c = prop('Employee', who, 'Currency');
    return { id: id, group: 'People', label: who + ', base salary', note: 'Every version, yearly', steps: range(a, b, s), now: prop('Employee', who, 'Base Salary'), demo: demo, text: function (v) { return c + ' ' + money(v); }, make: function (v) { return { at: 'prop', list: 'Employee', item: who, prop: 'Base Salary', value: v }; },
      say: function (v, n) { return first(who) + '’s salary goes ' + (v > n ? 'up' : 'down') + ' by ' + c + ' ' + money(Math.abs(v - n)); } };
  }
  function rate(block, where, id, label, a, b, s, demo, note) {
    return { id: id, group: 'Rates', label: label, note: note, steps: range(a, b, s), now: cell(block, where), demo: demo, text: pct, make: function (v) { return { at: 'cell', block: block, where: where, value: v }; }, say: function (v, n) { return label.replace(',', ' for') + ' goes from ' + pct(n) + ' to ' + pct(v); } };
  }
  function opening(req, id, demo) {
    return { id: id, group: 'Hiring', label: req + ', target start', note: 'Every version', steps: MONTHS.slice(1), now: prop('Open Reqs', req, 'Target Start'), demo: demo, text: function (v) { return v; }, tick: function (v) { return v.slice(0, 3); }, make: function (v) { return { at: 'prop', list: 'Open Reqs', item: req, prop: 'Target Start', value: v }; },
      say: function (v, n) { var d = MONTHS.indexOf(v) - MONTHS.indexOf(n); return req + ' starts ' + pl(Math.abs(d), 'month') + (d > 0 ? ' later' : ' earlier'); } };
  }
  var PLAN = ['Sales', 'London', 'IC2', 'Mar 27', V];
  window.BF_RIPPLE = {
    inputs: [
      start('Priya Nair', 'start-priya', '2027-05-01'), leave('Omar Haddad', 'leave-omar', '2027-02-28'), leave('Ana Souza', 'leave-ana', '2027-03-31'), salary('Lena Fischer', 'pay-lena', 72000, 108000, 1200, 92400), salary('Priya Nair', 'pay-priya', 60000, 96000, 1200, 81600),
      rate('ASM_Benefits_Rate', ['London', V], 'ben-london', 'Benefits rate, London', 0, .4, .01, .2, ON), rate('ASM_Payroll_Tax_Rate', ['Austin'], 'tax-austin', 'Payroll tax rate, Austin', 0, .2, .0005, .0965, 'Every version'), rate('ASM_Attrition_Rate', ['Sales', V], 'attr-sales', 'Attrition rate, Sales', 0, .6, .01, .3, ON),
      { id: 'fx-eur', group: 'Rates', label: 'FX rate, EUR to USD', note: 'Every month', steps: range(.9, 1.4, .01), now: cell('ASM_FX_Rate', ['EUR', null]), demo: 1.2, text: function (v) { return v.toFixed(2); }, make: function (v) { return { at: 'cell', block: 'ASM_FX_Rate', where: ['EUR', null], value: v }; }, say: function (v, n) { return 'A euro buys ' + v.toFixed(2) + ' dollars instead of ' + n.toFixed(2); } },
      opening('REQ-0412', 'req-0412', 'Jun 27'), opening('REQ-0419', 'req-0419', 'May 27'),
      { id: 'plan-sales', group: 'Hiring', label: 'Planned hires, Sales in London, Mar 27', note: ON, steps: [0, 1, 2, 3, 4], now: cell('HIRE_Planned_Hires', PLAN), demo: 3, text: function (v) { return pl(v, 'hire'); }, tick: String, make: function (v) { return { at: 'cell', block: 'HIRE_Planned_Hires', where: PLAN, value: v }; }, say: function (v, n) { return 'Sales in London plans ' + pl(v, 'hire') + ' in March instead of ' + n; } }
    ],
    tiles: [['m_wfcost', 'Workforce cost'], ['m_ending', 'Headcount'], ['m_cph', 'Cost per head'], ['m_var', 'Gap to budget']],
    end: { id: 'm_wfcost', name: 'Workforce cost', none: 'no cost formula reads what changed' },
    /* sums that must hold: the change in a block equals the change in its parts. times: the formula repeats the part. */
    ties: { m_empcost: { parts: [['m_salary', 'Salary'], ['m_benefits', 'Benefits'], ['m_tax', 'Payroll tax'], ['m_bonus', 'Bonus'], ['m_401kcost', '401k match'], ['m_equitycost', 'Equity']] },
      m_wfcost: { parts: [['m_empcost', 'Employee cost'], ['m_hirecost', 'New hire salaries'], ['m_recruit', 'Recruiting, repeated on 3 locations', 3]], from: 1, note: 'December is actuals, so nothing planned can move it.' } }
  };
})();
