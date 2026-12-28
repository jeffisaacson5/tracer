/* Proof Run test sets: a small invented data set per build plan, plus an answer sheet worked out without any formulas.
   Loaded after blockflow-options.js. Nothing here is client data.

   A test set gives:
     model(input)    dimensions and the input blocks, by the block names used in Blockflow's sample model
     answers(input)  the expected numbers, in plain arithmetic, person by person. It never reads a Pigment formula,
                     so a mistake in a formula cannot also be in the answer.
     optionInputs    input blocks only one option needs (what people would have to type) */
(function () {
  'use strict';
  var MON = ['Jan 26', 'Feb 26', 'Mar 26', 'Apr 26', 'May 26', 'Jun 26', 'Jul 26', 'Aug 26', 'Sep 26', 'Oct 26', 'Nov 26', 'Dec 26'];
  var LAST = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  var day = function (m, d) { return 20260000 + (m + 1) * 100 + d; };      /* dates as yyyymmdd numbers, so they compare in order */
  var VERS = ['Actual', 'Q3 Forecast'], LAST_ACTUAL = 2;                   /* Mar 26 is the last actual month of the forecast */
  var PEOPLE = [
    { id: 'E-0915', level: 'L3', loc: 'Austin', dept: 'Engineering', cur: 'USD', annual: 96000, from: 0, to: 11, note: 'All year' },
    { id: 'E-0877', level: 'L5', loc: 'London', dept: 'Engineering', cur: 'GBP', annual: 105600, from: 0, to: 11, note: 'Paid in pounds' },
    { id: 'E-0721', level: 'L7', loc: 'Austin', dept: 'Sales', cur: 'USD', annual: 180000, from: 0, to: 11, note: 'All year' },
    { id: 'E-0640', level: 'L5', loc: 'London', dept: 'Sales', cur: 'GBP', annual: 96000, from: 0, to: 4, note: 'Leaves 31 May' },
    { id: 'E-1190', level: 'L3', loc: 'Austin', dept: 'Sales', cur: 'USD', annual: 84000, from: 6, to: 11, note: 'Joins 1 July' }
  ];
  var FX = { USD: 1, GBP: 1.25 };
  var BEN = { Austin: 0.20, London: 0.15 }, TAX = { Austin: 0.08, London: 0.12 }, K401 = { Austin: 0.04, London: 0 };
  var BONUS = { L3: 0.05, L5: 0.10, L7: 0.15 }, GRANT = { L3: 4800, L5: 24000, L7: 48000 };
  var LEVELS = ['L3', 'L5', 'L7'], LOCS = ['Austin', 'London'], DEPTS = ['Engineering', 'Sales'];
  var DEFAULT = { rate: { L3: 0.04, L5: 0.035, L7: 0.03 }, month: 3 };
  /* payroll actuals differ from plan on purpose: if a plan leaked into actual months, the total would move */
  var ACTUAL = { 'Engineering|Austin': 11250, 'Engineering|London': 15800, 'Sales|Austin': 23400, 'Sales|London': 14100 };
  var each = function (list, fn) { var out = []; list.forEach(function (x, i) { var r = fn(x, i); if (r) out.push.apply(out, r); }); return out; };

  function pay(p, m, input, raised) {          /* one person, one month, in USD */
    if (m < p.from || m > p.to) return null;
    var base = p.annual * FX[p.cur] / 12;
    return raised && m >= input.month ? base * (1 + input.rate[p.level]) : base;
  }
  function parts(p, m, input, raised) {
    var s = pay(p, m, input, raised); if (s === null) return null;
    return { pay: s, benefits: s * BEN[p.loc], tax: s * TAX[p.loc], bonus: s * BONUS[p.level], k401: s * K401[p.loc], equity: GRANT[p.level] / 48 };
  }

  window.BF_PROOFS = {
    merit: {
      title: 'Merit increases by job level',
      months: MON, firstForecast: LAST_ACTUAL + 1, version: 'Q3 Forecast', people: PEOPLE, levels: LEVELS, defaults: DEFAULT,
      report: 'RPT_Workforce_Cost',
      /* each line of the answer sheet, and the block (or blocks, added up) that should produce it */
      lines: [
        { key: 'pay', label: 'Pay', blocks: ['COMP_Salary_Monthly', 'COMP_Merit_Uplift'] },
        { key: 'benefits', label: 'Benefits', blocks: ['COMP_Benefits'] },
        { key: 'tax', label: 'Payroll tax', blocks: ['COMP_Payroll_Tax'] },
        { key: 'bonus', label: 'Bonus', blocks: ['COMP_Bonus'] },
        { key: 'k401', label: '401k match', blocks: ['COMP_401k_Match'] },
        { key: 'equity', label: 'Equity', blocks: ['COMP_Equity_Expense'] }
      ],
      model: function (input) {
        var v2 = function (map) { return each(Object.keys(map), function (k) { return VERS.map(function (v) { return [k, v, map[k]]; }); }); };
        var v1 = function (map) { return Object.keys(map).map(function (k) { return [k, map[k]]; }); };
        return {
          dimensions: {
            Month: { items: MON, properties: { 'Start Date': { type: 'number', values: MON.map(function (_, i) { return day(i, 1); }) }, 'End Date': { type: 'number', values: MON.map(function (_, i) { return day(i, LAST[i]); }) } } },
            Version: { items: VERS }, 'Job Level': { items: LEVELS }, Location: { items: LOCS }, Department: { items: DEPTS }, Currency: { items: ['USD', 'GBP'] },
            Employee: { items: PEOPLE.map(function (p) { return p.id; }), properties: {
              'Job Level': { type: 'dimension', target: 'Job Level', values: PEOPLE.map(function (p) { return p.level; }) },
              Location: { type: 'dimension', target: 'Location', values: PEOPLE.map(function (p) { return p.loc; }) },
              Department: { type: 'dimension', target: 'Department', values: PEOPLE.map(function (p) { return p.dept; }) },
              Currency: { type: 'dimension', target: 'Currency', values: PEOPLE.map(function (p) { return p.cur; }) },
              'Base Salary': { type: 'number', values: PEOPLE.map(function (p) { return p.annual; }) },
              'Start Date': { type: 'number', values: PEOPLE.map(function (p) { return p.from ? day(p.from, 1) : 20240101; }) },
              'Termination Date': { type: 'number', values: PEOPLE.map(function (p) { return p.to < 11 ? day(p.to, LAST[p.to]) : null; }) } } }
          },
          inputs: {
            ASM_FX_Rate: each(['USD', 'GBP'], function (c) { return MON.map(function (m) { return [c, m, FX[c]]; }); }),
            ASM_Benefits_Rate: v2(BEN), ASM_Payroll_Tax_Rate: v1(TAX), ASM_401k_Match_Rate: v1(K401),
            ASM_Bonus_Target: v2(BONUS), ASM_Equity_Grant_Value: v1(GRANT),
            SET_Switchover_Month: [['Actual', day(11, 1)], ['Q3 Forecast', day(LAST_ACTUAL, 1)]],
            COMP_Merit_Rate: LEVELS.map(function (l) { return [l, 'Q3 Forecast', input.rate[l]]; }),
            SET_Merit_Month: [['Q3 Forecast', day(input.month, 1)]],
            COMP_Actual_Total: each(Object.keys(ACTUAL), function (k) { var a = k.split('|'); return [0, 1, 2].map(function (m) { return [a[0], a[1], MON[m], ACTUAL[k]]; }); }),
            /* no hiring in this test set: the plan does not touch it */
            HIRE_New_Hire_Cost: [], HIRE_Recruiting_Cost: []
          }
        };
      },
      /* typed once, for the raises first agreed: when the rates change, somebody has to retype them */
      optionInputs: {
        COMP_Salary_Override: function () { return each(PEOPLE, function (p) { return each(MON, function (m, i) { return i >= DEFAULT.month && pay(p, i, DEFAULT, true) !== null ? [[p.id, m, 'Q3 Forecast', pay(p, i, DEFAULT, true)]] : null; }); }); }
      },
      answers: function (input, raised) {
        var people = PEOPLE.map(function (p) { return { id: p.id, months: MON.map(function (_, m) { return parts(p, m, input, raised !== false); }) }; });
        var actual = Object.keys(ACTUAL).reduce(function (a, k) { return a + ACTUAL[k]; }, 0);
        var report = MON.map(function (_, m) {
          if (m <= LAST_ACTUAL) return actual;
          return people.reduce(function (a, p) { var x = p.months[m]; return x ? a + x.pay + x.benefits + x.tax + x.bonus + x.k401 + x.equity : a; }, 0);
        });
        return { people: people, report: report };
      },
      /* one realistic slip each, applied to Claude's pick, to show that the checks catch it */
      mistakes: [
        { id: 'start', label: 'Forget the start month', block: 'COMP_Salary_Monthly', from: "IF(Month.'Start Date' >= SET_Merit_Month,\n            COMP_Merit_Rate[BY: Employee.'Job Level'], 0)", to: "COMP_Merit_Rate[BY: Employee.'Job Level']" },
        { id: 'after', label: 'Start one month late (> instead of >=)', block: 'COMP_Salary_Monthly', from: "Month.'Start Date' >= SET_Merit_Month", to: "Month.'Start Date' > SET_Merit_Month" },
        { id: 'avg', label: 'Average people instead of adding them', block: 'RPT_Workforce_Cost', from: 'BY SUM:', to: 'BY AVG:' }
      ]
    }
  };
})();
