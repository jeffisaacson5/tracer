/* Formula Lens: "Walk it step by step". One formula, built up modifier by modifier on 30 sample cells:
   FILTER keeps a dimension, BY SUM swaps Country for Region and Month for Quarter, ADD SPLIT gives a Region-only
   target a Quarter, cell-by-cell subtraction needs matching dimensions, and REMOVE SUM drops Region.
   Click any source cell to follow it. Toggles show what changes with another method (AVG, CONSTANT) and why the
   tie-out then breaks. Sample data in $k. */
(function () {
  'use strict';
  if (!window.TLWalk) return;
  var F = TLWalk.fmt, K = { pre: '$', suf: 'k' }, k = function (v) { return F(v, K); };
  var M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
  var QS = [['Q1', [0, 1, 2]], ['Q2', [3, 4, 5]]];
  var C = [
    { id: 'UK', name: 'United Kingdom', region: 'EMEA', v: [40, 42, 45, 44, 47, 50] },
    { id: 'FR', name: 'France', region: 'EMEA', v: [30, 28, 33, 35, 34, 36] },
    { id: 'DE', name: 'Germany', region: 'EMEA', v: [38, 41, 39, 43, 46, 45] },
    { id: 'US', name: 'United States', region: 'North America', v: [90, 95, 98, 102, 105, 110] },
    { id: 'CA', name: 'Canada', region: 'North America', v: [20, 18, 22, 21, 19, 24] }
  ];
  var R = ['EMEA', 'North America'];
  var TARGET = { 'EMEA': 700, 'North America': 620 }; /* REV_Region_Target: Region only, for H1 */
  var sum = function (a) { return a.reduce(function (s, x) { return s + (x || 0); }, 0); };
  var FX1 = "// Keep active countries, add countries up to their region,\n// then add months up to their quarter\n'Revenue'\n  [FILTER: 'Country'.'Is Active']\n  [BY SUM: 'Country'.'Region']\n  [BY SUM: 'Month'.'Quarter']";
  var FX2 = function (st) { return "// Actual revenue minus the half-year target,\n// with the target spread evenly across the quarters\n'REV_Region_Quarter'\n  - 'REV_Region_Target'[ADD " + st.opts.alloc + ": 'Quarter']"; };
  var FX3 = "// Variance by quarter for all regions together\n'REV_Variance'[REMOVE SUM: 'Region']";

  function hero(st) { var p = String(st.hero).split(':'); var c = C.filter(function (x) { return x.id === p[0]; })[0] || C[0]; return { c: c, m: +p[1] || 0, q: (+p[1] || 0) < 3 ? 0 : 1, r: R.indexOf(c.region) }; }
  function active(st, c) { return st.opts.active[c.id] !== false; }
  function agg(vals, method) {
    var v = vals.filter(function (x) { return x != null; }); if (!v.length) return null;
    if (method === 'AVG') return Math.round(sum(v) / v.length * 10) / 10;
    if (method === 'MAX') return Math.max.apply(null, v);
    return sum(v);
  }
  var srcTotal = sum(C.map(function (c) { return sum(c.v); }));
  function filtered(st) { return C.map(function (c) { return active(st, c) ? c.v : c.v.map(function () { return null; }); }); }
  function byRegion(st) { var f = filtered(st); return R.map(function (r) { return M.map(function (_, i) { return agg(C.map(function (c, ci) { return c.region === r ? f[ci][i] : null; }), st.opts.method); }); }); }
  function byQuarter(st) { var g = byRegion(st); return g.map(function (row) { return QS.map(function (q) { return agg(q[1].map(function (i) { return row[i]; }), 'SUM'); }); }); }
  function target(st) { return R.map(function (r) { return QS.map(function () { return st.opts.alloc === 'SPLIT' ? TARGET[r] / QS.length : TARGET[r]; }); }); }
  function variance(st) { var a = byQuarter(st), t = target(st); return a.map(function (row, ri) { return row.map(function (v, qi) { return (v || 0) - t[ri][qi]; }); }); }
  var flat = function (g) { return sum(g.map(function (r) { return sum(r); })); };
  var colsM = M.map(function (m, i) { return { key: 'm' + i, label: m + ' 27' }; });
  var colsQ = QS.map(function (q, i) { return { key: 'q' + i, label: q[0] + ' FY27', from: q[1].map(function (j) { return 'm' + j; }) }; });

  function vSource(st) {
    var H = hero(st), cells = [];
    C.forEach(function (c, r) { c.v.forEach(function (v, i) { cells.push({ key: c.id + ':' + i, r: r, c: i, v: v, fmt: K, hero: c === H.c && i === H.m, herorow: c === H.c, pick: c.id + ':' + i, tip: c.name + ', ' + M[i] + ': ' + k(v) }); }); });
    return { rowHead: 'Country', colHead: 'Month', rows: C.map(function (c) { return { key: c.id, label: c.name, sub: c.region, hero: c === H.c }; }), cols: colsM, cells: cells, colMax: 100, shape: [5, 6], shapeHero: [C.indexOf(H.c), H.m],
      total: srcTotal, fmt: K, totalLabel: "'Revenue', all 30 cells", heroWho: H.c.name + ', ' + M[H.m] + ' 27', heroVal: k(H.c.v[H.m]), heroNote: 'Click any cell in the grid to follow it instead.' };
  }
  function vFilter(st) {
    var H = hero(st), f = filtered(st), cells = [], lines = [];
    C.forEach(function (c, r) { f[r].forEach(function (v, i) { cells.push({ key: c.id + ':' + i, r: r, c: i, v: v, fmt: K, blank: v == null, hero: c === H.c && i === H.m, herorow: c === H.c, pick: c.id + ':' + i }); }); if (!active(st, c)) lines.push([c.name + ' is not active: its row goes blank', -sum(c.v)]); });
    var hv = f[C.indexOf(H.c)][H.m];
    return { rowHead: 'Country', colHead: 'Month', rows: C.map(function (c) { return { key: c.id, label: c.name, sub: active(st, c) ? 'Is Active: TRUE' : 'Is Active: FALSE', hero: c === H.c }; }), cols: colsM, cells: cells, colMax: 100, shape: [5, 6], shapeHero: [C.indexOf(H.c), H.m],
      total: flat(f), fmt: K, totalLabel: 'After FILTER', heroWho: H.c.name + ', ' + M[H.m] + ' 27', heroVal: hv == null ? 'blank (filtered out)' : k(hv), heroNote: hv == null ? 'FILTER blanked it. Switch the country back on to follow it further.' : 'Still Country × Month: FILTER keeps every dimension.',
      tie: { from: srcTotal, fromLabel: "'Revenue'", lines: lines } };
  }
  function vRegion(st) {
    var H = hero(st), g = byRegion(st), cells = [], prev = flat(filtered(st));
    R.forEach(function (r, ri) { g[ri].forEach(function (v, i) { cells.push({ key: 'R' + ri + ':' + i, r: ri, c: i, v: v, fmt: K, blank: v == null, hero: ri === H.r && i === H.m, herorow: ri === H.r, from: C.filter(function (c) { return c.region === r; }).map(function (c) { return c.id + ':' + i; }), tip: C.filter(function (c) { return c.region === r && active(st, c); }).map(function (c) { return c.id + ' ' + c.v[i]; }).join(' + ') }); }); });
    var tot = flat(g), hv = g[H.r][H.m];
    return { rowHead: 'Region', colHead: 'Month', rows: R.map(function (r, ri) { return { key: 'R' + ri, label: r, sub: C.filter(function (c) { return c.region === r; }).map(function (c) { return c.id; }).join(' + '), hero: ri === H.r, from: C.filter(function (c) { return c.region === r; }).map(function (c) { return c.id; }) }; }), cols: colsM, cells: cells, colMax: 100, shape: [2, 6], shapeHero: [H.r, H.m],
      total: tot, fmt: K, totalLabel: '[BY ' + st.opts.method + ": 'Country'.'Region']", heroWho: H.c.region + ', ' + M[H.m] + ' 27', heroVal: hv == null ? 'blank' : k(hv),
      heroNote: st.opts.method === 'SUM' ? H.c.id + ' ' + H.c.v[H.m] + ' joins ' + C.filter(function (c) { return c !== H.c && c.region === H.c.region && active(st, c); }).map(function (c) { return c.id + ' ' + c.v[H.m]; }).join(' + ') : st.opts.method + ' of the countries in the region',
      tie: { from: prev, fromLabel: 'After FILTER', lines: st.opts.method === 'SUM' ? [['Five rows become two; SUM loses nothing', 0]] : [] } };
  }
  function vQuarter(st) {
    var H = hero(st), g = byQuarter(st), cells = [], prev = flat(byRegion(st));
    R.forEach(function (r, ri) { g[ri].forEach(function (v, qi) { cells.push({ key: 'R' + ri + ':q' + qi, r: ri, c: qi, v: v, fmt: K, hero: ri === H.r && qi === H.q, herorow: ri === H.r, from: QS[qi][1].map(function (i) { return 'R' + ri + ':' + i; }) }); }); });
    return { rowHead: 'Region', colHead: 'Quarter', rows: R.map(function (r, ri) { return { key: 'R' + ri, label: r, hero: ri === H.r }; }), cols: colsQ, cells: cells, colMax: 150, shape: [2, 2], shapeHero: [H.r, H.q],
      total: flat(g), fmt: K, totalLabel: "'REV_Region_Quarter'", heroWho: H.c.region + ', ' + QS[H.q][0] + ' FY27', heroVal: k(g[H.r][H.q]), heroNote: 'Region × Quarter: the shape now matches the target metric.',
      tie: { from: prev, fromLabel: 'After BY Region', lines: [['Six months become two quarters; nothing is lost', 0]] } };
  }
  function vTarget(st) {
    var H = hero(st), cells = R.map(function (r, ri) { return { key: 'T' + ri, r: ri, c: 0, v: TARGET[r], fmt: K, herorow: ri === H.r, hero: ri === H.r }; });
    var tot = sum(R.map(function (r) { return TARGET[r]; }));
    return { rowHead: 'Region', colHead: '', rows: R.map(function (r, ri) { return { key: 'R' + ri, label: r, hero: ri === H.r }; }), cols: [{ key: 'h', label: 'H1 target' }], cells: cells, colMax: 150, shape: [2, 1], shapeHero: [H.r, 0],
      total: tot, fmt: K, totalLabel: "'REV_Region_Target' (an input)", heroWho: H.c.region + ' target, whole half-year', heroVal: k(TARGET[H.c.region]), heroNote: 'The target has Region only. To compare it with Region × Quarter it needs a Quarter.',
      tie: { from: tot, fromLabel: 'Target as entered', lines: [] } };
  }
  function vAdd(st) {
    var H = hero(st), t = target(st), cells = [];
    R.forEach(function (r, ri) { t[ri].forEach(function (v, qi) { cells.push({ key: 'T' + ri + ':q' + qi, r: ri, c: qi, v: v, fmt: K, hero: ri === H.r && qi === H.q, herorow: ri === H.r, from: ['T' + ri] }); }); });
    var base = sum(R.map(function (r) { return TARGET[r]; }));
    return { rowHead: 'Region', colHead: 'Quarter', rows: R.map(function (r, ri) { return { key: 'R' + ri, label: r, hero: ri === H.r }; }), cols: colsQ.map(function (c) { return { key: c.key, label: c.label }; }), cells: cells, colMax: 150, shape: [2, 2], shapeHero: [H.r, H.q],
      total: flat(t), fmt: K, totalLabel: "Target[ADD " + st.opts.alloc + ": 'Quarter']", heroWho: H.c.region + ' target, ' + QS[H.q][0], heroVal: k(t[H.r][H.q]),
      heroNote: st.opts.alloc === 'SPLIT' ? 'SPLIT divides ' + k(TARGET[H.c.region]) + ' evenly over 2 quarters.' : 'CONSTANT copies the whole ' + k(TARGET[H.c.region]) + ' into each quarter.',
      tie: { from: base, fromLabel: 'Target as entered', lines: st.opts.alloc === 'SPLIT' ? [['Spread over two quarters; the total holds', 0]] : [] } };
  }
  function vVar(st) {
    var H = hero(st), v = variance(st), cells = [], a = flat(byQuarter(st)), t = flat(target(st));
    R.forEach(function (r, ri) { v[ri].forEach(function (x, qi) { cells.push({ key: 'V' + ri + ':q' + qi, r: ri, c: qi, v: x, fmt: K, hero: ri === H.r && qi === H.q, herorow: ri === H.r, from: ['R' + ri + ':q' + qi, 'T' + ri + ':q' + qi], tip: k(byQuarter(st)[ri][qi]) + ' actual − ' + k(target(st)[ri][qi]) + ' target' }); }); });
    return { rowHead: 'Region', colHead: 'Quarter', rows: R.map(function (r, ri) { return { key: 'R' + ri, label: r, hero: ri === H.r }; }), cols: colsQ.map(function (c) { return { key: c.key, label: c.label }; }), cells: cells, colMax: 150, shape: [2, 2], shapeHero: [H.r, H.q],
      total: a - t, fmt: K, totalLabel: "'REV_Variance'", heroWho: H.c.region + ', ' + QS[H.q][0] + ' variance', heroVal: k(v[H.r][H.q]), heroNote: k(byQuarter(st)[H.r][H.q]) + ' actual − ' + k(target(st)[H.r][H.q]) + ' target, cell by cell.',
      tie: { from: a, fromLabel: "'REV_Region_Quarter'", lines: [["− target with ADD " + st.opts.alloc, -t]] } };
  }
  function vRemove(st) {
    var H = hero(st), v = variance(st), q = QS.map(function (_, qi) { return v[0][qi] + v[1][qi]; }), cells = q.map(function (x, qi) { return { key: 'Q:q' + qi, r: 0, c: qi, v: x, fmt: K, hero: qi === H.q, from: ['V0:q' + qi, 'V1:q' + qi] }; });
    return { rowHead: '', colHead: 'Quarter', rows: [{ key: 'all', label: 'All regions', from: ['R0', 'R1'], hero: true }], cols: colsQ.map(function (c) { return { key: c.key, label: c.label }; }), cells: cells, colMax: 150, shape: [1, 2], shapeHero: [0, H.q],
      total: sum(q), fmt: K, totalLabel: "'REV_Variance'[REMOVE SUM: 'Region']", heroWho: QS[H.q][0] + ' variance, all regions', heroVal: k(q[H.q]), heroNote: 'REMOVE drops Region entirely and adds the two rows together.',
      tie: { from: flat(v), fromLabel: "'REV_Variance'", lines: [['Region removed; SUM loses nothing', 0]] } };
  }

  function seg(label, opts, cur, onPick) {
    var w = document.createElement('div'); w.style.display = 'contents';
    var l = document.createElement('span'); l.className = 'lbl'; l.textContent = label; w.appendChild(l);
    var s = document.createElement('div'); s.className = 'tlw-seg'; s.setAttribute('role', 'group'); s.setAttribute('aria-label', label);
    opts.forEach(function (o) { var b = document.createElement('button'); b.type = 'button'; b.textContent = o[1]; b.setAttribute('aria-pressed', String(o[0] === cur)); b.addEventListener('click', function () { onPick(o[0]); }); s.appendChild(b); });
    w.appendChild(s); return w;
  }
  var steps = [
    { short: 'Meet the source', block: { name: "'Revenue'", type: 'metric' }, dims: 'Country × Month · 30 cells', formula: FX1, mod: "'Revenue'", view: vSource,
      say: '<b>Target first, then source.</b> We want <code>REV_Region_Quarter</code>, dimensioned Region × Quarter. The source has Country × Month. Neither dimension matches, so the formula needs a modifier for each, and Canada (inactive) must not count.',
      align: [{ from: 'Country', to: 'Region', how: "needs 'Country'.'Region'" }, { from: 'Month', to: 'Quarter', how: "needs 'Month'.'Quarter'" }] },
    { short: 'FILTER', block: { name: "[FILTER: 'Country'.'Is Active']", type: 'formula' }, dims: 'Country × Month · same shape', formula: FX1, mod: "[FILTER: 'Country'.'Is Active']", view: vFilter,
      say: function (st) { return '<b>FILTER blanks, it does not reshape.</b> Rows where <code>\'Is Active\'</code> is FALSE become blank, but Country stays a dimension. <code>SELECT</code> would drop Country instead; use FILTER when the result still needs it. Switch countries on and off below.'; },
      controls: function (st, rerender) {
        var w = document.createElement('div'); w.style.display = 'contents';
        var l = document.createElement('span'); l.className = 'lbl'; l.textContent = "'Is Active'"; w.appendChild(l);
        var s = document.createElement('div'); s.className = 'tlw-seg';
        C.forEach(function (c) { var b = document.createElement('button'); b.type = 'button'; b.textContent = c.id; b.title = c.name; b.setAttribute('aria-pressed', String(active(st, c))); b.addEventListener('click', function () { st.opts.active[c.id] = !active(st, c); rerender(); }); s.appendChild(b); });
        w.appendChild(s); return w;
      },
      align: [{ from: 'Country', to: 'Country', how: 'kept: non-matching rows go blank' }, { from: 'Month', to: 'Month' }] },
    { short: 'BY Region', block: { name: "[BY SUM: 'Country'.'Region']", type: 'formula' }, dims: 'Region × Month', formula: FX1, mod: "[BY SUM: 'Country'.'Region']", view: vRegion,
      say: function (st) { return st.opts.method === 'SUM' ? '<b>Rows merge.</b> <code>BY SUM</code> reads each country’s Region property and adds countries that share one. Country is replaced by Region; Month is untouched. Try AVG to see why the tie-out cares which method you pick.' : '<b>The tie-out breaks, on purpose.</b> ' + st.opts.method + ' answers a different question: it is not a total, so the cells no longer add back to the source. Use SUM for amounts; AVG or MAX for rates and prices.'; },
      controls: function (st, rerender) { return seg('Method', [['SUM', 'SUM'], ['AVG', 'AVG'], ['MAX', 'MAX']], st.opts.method, function (m) { st.opts.method = m; rerender(); }); },
      align: [{ from: 'Country', to: 'Region', how: "[BY SUM: 'Country'.'Region']" }, { from: 'Month', to: 'Month' }] },
    { short: 'BY Quarter', block: { name: "[BY SUM: 'Month'.'Quarter']", type: 'formula' }, dims: 'Region × Quarter · matches the target', formula: FX1, mod: "[BY SUM: 'Month'.'Quarter']", view: vQuarter,
      say: '<b>Columns merge.</b> The same idea on time: each month adds into its quarter. Both dimensions now match <code>REV_Region_Quarter</code>, so Pigment has nothing left to guess.',
      align: [{ from: 'Region', to: 'Region' }, { from: 'Month', to: 'Quarter', how: "[BY SUM: 'Month'.'Quarter']" }] },
    { short: 'A target to compare', block: { name: "'REV_Region_Target'", type: 'metric' }, dims: 'Region · input', formula: FX2, mod: "'REV_Region_Target'", view: vTarget,
      say: '<b>Next formula: actual minus target.</b> The target was entered per Region for the half-year. It has no Quarter, so it cannot sit cell by cell against Region × Quarter yet.',
      align: [{ from: 'Region', to: 'Region' }, { from: '', to: 'Quarter', how: 'missing: needs ADD' }] },
    { short: 'ADD SPLIT', block: { name: "[ADD SPLIT: 'Quarter']", type: 'formula' }, dims: 'Region × Quarter', formula: FX2, mod: function (st) { return "[ADD " + st.opts.alloc + ": 'Quarter']"; }, view: vAdd,
      say: function (st) { return st.opts.alloc === 'SPLIT' ? '<b>One cell becomes two.</b> <code>ADD</code> gives the target a Quarter. <code>SPLIT</code> divides it evenly, so the total holds. Switch to CONSTANT, which is the default, to see the trap.' : '<b>The total doubles.</b> CONSTANT, the default, copies the whole half-year target into each quarter. Right for a rate or a price, wrong for an amount: write SPLIT when you mean spread.'; },
      controls: function (st, rerender) { return seg('Allocation', [['SPLIT', 'SPLIT'], ['CONSTANT', 'CONSTANT (default)']], st.opts.alloc, function (m) { st.opts.alloc = m; rerender(); }); },
      align: [{ from: 'Region', to: 'Region' }, { from: '', to: 'Quarter', how: "[ADD SPLIT: 'Quarter']" }] },
    { short: 'Subtract', block: { name: "'REV_Variance'", type: 'metric' }, dims: 'Region × Quarter', formula: FX2, mod: "'REV_Region_Quarter'", view: vVar,
      say: '<b>Dimensions line up, cells pair off.</b> Both sides are Region × Quarter, so each actual meets exactly one target. Negative means below target.',
      align: [{ from: 'Region × Quarter', to: 'Region × Quarter', how: 'actual' }, { from: 'Region × Quarter', to: 'Region × Quarter', how: 'target, after ADD' }] },
    { short: 'REMOVE Region', block: { name: "[REMOVE SUM: 'Region']", type: 'formula' }, dims: 'Quarter', formula: FX3, mod: "[REMOVE SUM: 'Region']", view: vRemove,
      say: '<b>Drop a dimension.</b> <code>REMOVE SUM</code> takes Region away and adds both rows. Use REMOVE to drop an axis; <code>BY</code> would swap it for another.',
      align: [{ from: 'Region', to: '', how: "[REMOVE SUM: 'Region']", gone: true }, { from: 'Quarter', to: 'Quarter' }] }
  ];
  var walk = TLWalk.create({
    title: 'Walk a formula step by step', sub: 'FILTER, BY, ADD and REMOVE on 30 sample cells. Follow one number; the total ties at every step.',
    storeKey: 'formula-lens', steps: steps, hero: 'UK:1', pickCell: true, fmt: K,
    opts: { active: { CA: false }, method: 'SUM', alloc: 'SPLIT' },
    note: 'Sample data in $k. Formulas follow Pigment syntax; block names are examples, not from a live model.',
    refKind: function (n) { return /^(Country|Month|Region|Quarter)$/.test(n) ? 'dimension' : null; },
    actions: [{ label: 'See it as cubes', icon: 'cube', title: 'Close the walk and watch the formula build and reshape the block as 3D cubes', onClick: function () { cubes(true); } }],
    onClose: function () { if (!introDone) cubes(false); }
  });
  /* the 3D cube view on the page behind the walk: build the block from its grid, then (full) play every step */
  var introDone = false, fullT = 0;
  function cubes(full) {
    introDone = true; clearTimeout(fullT);
    var k0 = document.querySelector('#track button[data-k="0"]'); if (k0) k0.click();
    if (full) fullT = setTimeout(function () { var p = document.getElementById('playBtn'), l = document.getElementById('playLabel'); if (p && (!l || /play/i.test(l.textContent))) p.click(); }, 5200);
  }
  window.TLFormulaCubes = cubes;
  /* arriving from Blockflow's dive: no walk on top, straight into the grid-to-cube flight */
  window.TLFormulaDive = function () { if (!walk.el.hidden) { introDone = true; walk.close(); } cubes(false); };
  window.TLFormulaWalk = walk;
  function addButton() {
    var top = document.querySelector('header.top'); if (!top || document.getElementById('walkBtn')) return;
    var b = document.createElement('button'); b.id = 'walkBtn'; b.type = 'button'; b.className = 'walk-btn';
    b.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="3" cy="8" r="2" fill="currentColor"/><path d="M5 8h8M10 5l3 3-3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>Walk it step by step';
    b.addEventListener('click', function () { walk.open(0); });
    var pick = top.querySelector('.block-pick'); if (pick) pick.after(b); else top.appendChild(b);
    if (window.TLLive) { /* walk a formula from the viewer's own model, read live through their Pigment connector */
      var lb = document.createElement('button'); lb.id = 'liveBtn'; lb.type = 'button'; lb.className = 'walk-btn live';
      lb.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><ellipse cx="8" cy="4" rx="5" ry="2"/><path d="M3 4v8c0 1.1 2.2 2 5 2s5-.9 5-2V4M3 8c0 1.1 2.2 2 5 2s5-.9 5-2"/></svg>Live numbers';
      lb.title = 'Walk a formula with its real numbers from Pigment. Reads your own Pigment connection; nothing is saved.';
      b.after(lb); TLLive.mount({ app: 'formula', button: lb });
    }
    var css = document.createElement('style');
    css.textContent = '.walk-btn{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;border-radius:9px;border:1px solid #B04F2B;background:#B04F2B;color:#FFFDF9;font:600 13px Inter,system-ui,sans-serif;cursor:pointer;white-space:nowrap;flex:none}.walk-btn:hover{background:#8F3F22}.walk-btn.live{background:#fff;color:#8F3F22}.walk-btn.live:hover{background:#FBF1EA}.walk-btn:focus-visible{outline:2px solid #B04F2B;outline-offset:2px}#themeSeg{display:none!important}';
    document.head.appendChild(css);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addButton); else addButton();
  setTimeout(function () { if (window.__tlDive || window.__tlLinked) return; if (!walk.seen() && !/[?&]nowalk/.test(location.search)) walk.open(0); else if (!introDone) cubes(false); }, 900);
})();
