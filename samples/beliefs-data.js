/* Sample beliefs and track record shared by beliefs.html and attention.html. Lumina is a made-up company; every person and figure is illustrative. */
window.BELIEFS = (function () {
  var PEOPLE = {
    priya: { name: 'Priya Nair', role: 'EMEA sales lead', team: 'Sales' },
    dana: { name: 'Dana Cole', role: 'NAM sales director', team: 'Sales' },
    marco: { name: 'Marco Ruiz', role: 'FP&A manager', team: 'Finance' },
    leo: { name: 'Leo Martins', role: 'LATAM finance', team: 'Finance' },
    hannah: { name: 'Hannah Becker', role: 'Marketing', team: 'Marketing' },
    kenji: { name: 'Kenji Sato', role: 'APAC operations', team: 'Operations' },
    engine: { name: 'Engine trend', role: 'Computed from 24 months of actuals', team: 'Computed', computed: true }
  };
  /* per = USD millions of revenue (or margin) moved by one unit of the assumption */
  var ASSUMPTIONS = [
    { id: 'emea', name: 'EMEA net revenue growth', region: 'EMEA', type: 'Volume', unit: '%', dp: 1, plan: 6.0, per: 0.48, owner: 'marco',
      beliefs: [
        { who: 'priya', lo: 2.0, mid: 3.5, hi: 5.0, conf: 70, why: 'Two large renewals slipped to Q2 and pipeline coverage is 2.1x, below our usual 3x.', at: '2026-11-21' },
        { who: 'marco', lo: 5.0, mid: 6.0, hi: 7.0, conf: 80, why: 'Run-rate plus the January price list. This is the number in the plan.', at: '2026-11-12' },
        { who: 'hannah', lo: 6.0, mid: 8.0, hi: 10.0, conf: 60, why: 'The new product line launches in Germany, Austria and Switzerland in March.', at: '2026-11-18' },
        { who: 'engine', lo: 4.4, mid: 5.4, hi: 6.4, conf: 80, why: 'Trend of the last 24 months, seasonally adjusted. Knows nothing about the slipped renewals or the launch.', at: '2026-11-28' }
      ] },
    { id: 'fx', name: 'LATAM exchange rate (BRL per USD)', region: 'LATAM', type: 'FX', unit: '', dp: 2, plan: 5.40, per: 4.1, owner: 'leo',
      beliefs: [
        { who: 'leo', lo: 5.30, mid: 5.55, hi: 5.80, conf: 70, why: 'Forward curve plus the election calendar in October.', at: '2026-11-20' },
        { who: 'marco', lo: 5.20, mid: 5.40, hi: 5.60, conf: 75, why: 'Treasury rate used for budgeting. Kept flat on purpose.', at: '2026-11-12' },
        { who: 'dana', lo: 5.70, mid: 6.00, hi: 6.40, conf: 55, why: 'Two distributors are asking to be invoiced in dollars. They expect the real to weaken.', at: '2026-11-24' },
        { who: 'engine', lo: 5.25, mid: 5.48, hi: 5.71, conf: 80, why: 'Twelve-month volatility around the current spot rate.', at: '2026-11-28' }
      ] },
    { id: 'apac', name: 'APAC volume growth', region: 'APAC', type: 'Volume', unit: '%', dp: 1, plan: 9.0, per: 0.31, owner: 'kenji',
      beliefs: [
        { who: 'kenji', lo: 8.0, mid: 9.0, hi: 10.0, conf: 75, why: 'New warehouse in Singapore is live; capacity is not the constraint.', at: '2026-11-19' },
        { who: 'marco', lo: 8.5, mid: 9.0, hi: 9.5, conf: 80, why: 'Matches the bottom-up from country managers.', at: '2026-11-12' },
        { who: 'engine', lo: 7.8, mid: 8.9, hi: 10.0, conf: 80, why: 'Trend of the last 24 months.', at: '2026-11-28' }
      ] },
    { id: 'price', name: 'NAM price increase realised', region: 'NAM', type: 'Price', unit: '%', dp: 1, plan: 4.0, per: 0.9, owner: 'dana',
      beliefs: [
        { who: 'dana', lo: 2.0, mid: 2.6, hi: 3.2, conf: 75, why: 'Our three biggest accounts have already pushed back. Expect discounts to eat a third of it.', at: '2026-11-25' },
        { who: 'marco', lo: 3.5, mid: 4.0, hi: 4.5, conf: 80, why: 'List price change of 5%, with the usual leakage.', at: '2026-11-12' },
        { who: 'hannah', lo: 3.2, mid: 3.8, hi: 4.4, conf: 60, why: 'Competitors moved prices up 4 to 6% this autumn.', at: '2026-11-17' },
        { who: 'engine', lo: 3.0, mid: 3.6, hi: 4.2, conf: 70, why: 'Realised price change in the last two price rounds.', at: '2026-11-28' }
      ] },
    { id: 'online', name: 'Online share of sales', region: 'All', type: 'Mix', unit: '%', dp: 0, plan: 38, per: 0.15, owner: 'hannah',
      beliefs: [
        { who: 'hannah', lo: 40, mid: 43, hi: 46, conf: 65, why: 'The redesigned store doubled conversion in the pilot markets.', at: '2026-11-18' },
        { who: 'marco', lo: 36, mid: 38, hi: 40, conf: 80, why: 'Last year plus two points.', at: '2026-11-12' },
        { who: 'engine', lo: 36, mid: 38.5, hi: 41, conf: 80, why: 'Trend of the last 24 months.', at: '2026-11-28' }
      ] },
    { id: 'churn', name: 'Customer churn', region: 'All', type: 'Retention', unit: '%', dp: 1, plan: 7.0, per: 1.1, owner: 'marco',
      beliefs: [
        { who: 'marco', lo: 6.5, mid: 7.0, hi: 7.5, conf: 80, why: 'Three-year average.', at: '2026-11-12' },
        { who: 'priya', lo: 7.5, mid: 8.5, hi: 10.0, conf: 60, why: 'A competitor is offering free migration to mid-size customers in Europe.', at: '2026-11-22' },
        { who: 'dana', lo: 6.0, mid: 7.0, hi: 8.0, conf: 70, why: 'NAM renewals look normal so far.', at: '2026-11-24' },
        { who: 'engine', lo: 6.2, mid: 7.1, hi: 8.0, conf: 80, why: 'Trend of the last 24 months.', at: '2026-11-28' }
      ] }
  ];
  /* Resolved beliefs from earlier quarters: did the actual land inside the stated range? */
  var HISTORY = [];
  [['Sales', 'Price', 78, 4, 1, -1], ['Sales', 'Volume', 70, 6, 4, 1], ['Sales', 'Retention', 65, 4, 3, 0],
   ['Finance', 'FX', 75, 6, 4, 0], ['Finance', 'Volume', 78, 8, 6, 0], ['Finance', 'Price', 80, 5, 3, -1], ['Finance', 'Retention', 80, 4, 3, 0],
   ['Marketing', 'Mix', 68, 5, 2, 1], ['Marketing', 'Volume', 62, 4, 2, 1], ['Marketing', 'Price', 60, 2, 1, 0],
   ['Operations', 'Volume', 62, 7, 6, 0],
   ['Computed', 'Volume', 80, 8, 6, 0], ['Computed', 'FX', 80, 6, 4, 0], ['Computed', 'Price', 70, 4, 2, 0], ['Computed', 'Mix', 80, 4, 3, 0], ['Computed', 'Retention', 80, 4, 3, 0]
  ].forEach(function (r) { HISTORY.push({ team: r[0], type: r[1], conf: r[2], n: r[3], hit: r[4], lean: r[5] }); });

  function store(k, v) { try { if (v === undefined) { var s = localStorage.getItem('frame-studio:' + k); return s ? JSON.parse(s) : null; } localStorage.setItem('frame-studio:' + k, JSON.stringify(v)); } catch (e) { return null; } }
  function mine() { return store('beliefs-mine') || {}; }
  function all(a) { var m = mine()[a.id]; return m ? a.beliefs.concat([m]) : a.beliefs.slice(); }
  function person(id) { return PEOPLE[id] || { name: id === 'you' ? 'You' : id, role: 'Added in this browser', team: 'You' }; }

  /* The three numbers the frame would compute in Pigment for each assumption. */
  function measures(a) {
    var bs = all(a).filter(function (b) { return !person(b.who).computed; });
    var lo = Math.min.apply(null, bs.map(function (b) { return b.lo; })), hi = Math.max.apply(null, bs.map(function (b) { return b.hi; }));
    var ilo = Math.max.apply(null, bs.map(function (b) { return b.lo; })), ihi = Math.min.apply(null, bs.map(function (b) { return b.hi; }));
    var union = hi - lo || 1e-9, shared = Math.max(0, ihi - ilo);
    var avgW = bs.reduce(function (s, b) { return s + (b.hi - b.lo); }, 0) / bs.length;
    var mids = bs.map(function (b) { return b.mid; }).sort(function (x, y) { return x - y; });
    return {
      people: bs.length,
      atStake: union * a.per,                 /* USD M between the lowest and highest view */
      uncertainty: avgW / Math.abs(a.plan),   /* average range width, relative to the plan */
      /* half from how little the ranges overlap, half from how far apart the best guesses are (in average range widths, capped at 2) */
      disagreement: 0.5 * (1 - shared / union) + 0.5 * Math.min(1, (mids[mids.length - 1] - mids[0]) / (avgW || 1e-9) / 2),
      overlap: shared / union, lo: lo, hi: hi, sharedLo: ilo, sharedHi: ihi, midLo: mids[0], midHi: mids[mids.length - 1]
    };
  }
  function fmt(a, v) { return v.toFixed(a.dp) + a.unit; }
  return { PEOPLE: PEOPLE, ASSUMPTIONS: ASSUMPTIONS, HISTORY: HISTORY, store: store, mine: mine, all: all, person: person, measures: measures, fmt: fmt };
})();
