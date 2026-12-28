/* Clips sample: an invented bakery chain. Used when an engagement brings no saved read of its own. */
(function () {
  var USD = { numFractionDigits: 0, prefix: '$' };
  function rows(o) { return Object.keys(o).map(function (k) { return { k: k === '_' ? [] : [k], v: o[k] }; }); }
  function r(metric, by, where, o) { return { metric: metric, by: by ? [by] : [], where: where || {}, rows: rows(o) }; }
  function m(dims, formula, desc) { return { agg: 'Sum', type: 'Decimal', fmt: USD, dims: dims, formula: formula, desc: desc }; }
  var D = ['Month', 'Shop'], S = { Shop: ['Harbour'] };
  window.TRACER_CLIPS = {
    app: { id: null, name: 'Sample bakery' }, sample: true, readOn: null, about: 'An invented bakery chain with four shops',
    metrics: { 'Cost variance': m(D, "'Cost plan' - 'Cost actual'", 'Plan minus actual cost: below zero is overspent.'), 'Cost plan': m(D, '', 'Planned cost.'), 'Cost actual': m(D, '', 'Actual cost.') },
    trees: { 'Cost variance': { name: 'Cost variance', kind: 'metric', deps: [{ name: 'Cost plan', kind: 'metric', deps: [] }, { name: 'Cost actual', kind: 'metric', deps: [] }] } },
    reads: [
      r('Cost plan', null, null, { _: 940000 }), r('Cost actual', null, null, { _: 992000 }), r('Cost variance', null, null, { _: -52000 }),
      r('Cost variance', 'Shop', null, { Harbour: -61000, Station: -9000, Market: 12000, Hillside: 6000 }), r('Cost variance', null, S, { _: -61000 }),
      r('Cost variance', 'Month', S, { 'Jan 26': -4000, 'Feb 26': -3000, 'Mar 26': -6000, 'Apr 26': -31000, 'May 26': -9000, 'Jun 26': -8000 }), r('Cost plan', null, S, { _: 210000 }), r('Cost actual', null, S, { _: 271000 })
    ],
    plans: [
      { question: 'Why did we overspend?', words: ['under plan', 'over plan'], next: ['Where does the Harbour number come from?'], shots: [
        { kind: 'compare', a: { metric: 'Cost plan', name: 'Plan' }, b: { metric: 'Cost actual', name: 'Actual' }, check: { metric: 'Cost variance' }, sub: 'Cost, Jan to Jun 26', title: 'We overspent by {gapAbs}', say: ['The plan was {a}. We spent {b}.', 'That is {gapAbs} more than planned.'] },
        { kind: 'split', metric: 'Cost variance', by: 'Shop', focus: 'largest', sub: 'Plan minus actual cost by shop', title: 'It is mostly one shop' },
        { kind: 'trend', metric: 'Cost variance', by: 'Month', where: { Shop: ['$focus'] }, sub: 'Harbour, plan minus actual cost', title: 'And mostly one month', say: ['{peakName} alone was {peakAbs} over plan.'] },
        { kind: 'answer', title: 'One shop in one month. Ask what Harbour bought in April.', say: ['The other shops are close to plan.'], stats: [{ shot: 0, token: 'gap', label: 'against plan' }, { shot: 1, token: 'focus', label: 'from Harbour' }, { shot: 2, token: 'peak', label: 'in the worst month' }] } ] },
      { question: 'Where does the Harbour number come from?', words: ['under plan', 'over plan'], next: ['Why did we overspend?'], shots: [
        { kind: 'trace', metric: 'Cost variance', where: S, sub: 'Harbour, traced through the model' }, { kind: 'answer', title: 'Plan minus actual, shop by shop.', say: ['Both sides are typed in each month.'], stats: [{ shot: 0, token: 'left', label: 'Harbour plan' }, { shot: 0, token: 'right', label: 'Harbour actual' }, { shot: 0, token: 'value', label: 'the difference' }] } ] }
    ]
  };
})();
