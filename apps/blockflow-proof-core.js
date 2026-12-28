/* Proof Run, the calculating half (no DOM). It builds each option's model from the formulas in the build plan itself,
   runs it through shared/pigment-calc.js on the test set, and compares the result with the answer sheet cell by cell. */
(function (root) {
  'use strict';
  var EPS = 0.005;
  var sum = function (a) { return a.reduce(function (x, y) { return x + y; }, 0); };

  /* the sample model's blocks after an option's steps: new blocks added, edited formulas replaced */
  function blocksFor(BLOCKS, plan, option) {
    var by = {}, edits = [], made = [];
    BLOCKS.forEach(function (b) { by[b.name] = { name: b.name, id: b.id, dims: b.dims || [], f: b.f || null, type: b.type }; });
    var steps = !option ? [] : option.rec ? plan.steps.slice(plan.fork.at) : plan.steps.slice(0, plan.fork.at).concat(option.steps || []);
    steps.forEach(function (s) {
      if (s.create && s.create.type === 'metric') { by[s.create.name] = { name: s.create.name, id: s.create.id, dims: s.create.dims || [], f: s.create.f || null, input: !!s.create.input, type: 'metric' }; made.push(s.create.name); }
      if (s.after) Object.keys(by).forEach(function (n) { if (by[n].id === s.target) { by[n].f = s.after; edits.push(n); } });
    });
    return { by: by, edits: edits, made: made };
  }
  /* names a formula reads: quoted or bare, compared with the model's block names */
  function reads(f, by) {
    var plain = f.replace(/\/\/[^\n]*/g, ''), out = {};
    (plain.match(/'[^']+'|[A-Za-z_][A-Za-z0-9_]*/g) || []).forEach(function (t) { var n = t.replace(/'/g, ''); if (by[n] && by[n].type === 'metric') out[n] = 1; });
    return Object.keys(out);
  }
  function build(set, blocks, input) {
    var data = set.model(input), model = { dimensions: data.dimensions, blocks: {} }, typed = 0, formulas = [];
    var todo = [set.report].concat(blocks.made), want = [];
    set.lines.forEach(function (l) { l.blocks.forEach(function (n) { if (blocks.by[n]) want.push(n); }); });
    todo = todo.concat(want);
    while (todo.length) {
      var n = todo.pop(); if (model.blocks[n]) continue;
      var b = blocks.by[n], rows = data.inputs[n];
      if (!b) throw { message: 'The plan reads ' + n + ', which is not in the model.', block: n };
      if (rows) { model.blocks[n] = { dims: b.dims, rows: rows }; if (blocks.made.indexOf(n) >= 0) typed += rows.length; continue; }
      if (!b.f) {
        var own = set.optionInputs[n]; if (!own) throw { message: n + ' is an input with no test values.', block: n };
        rows = own(); typed += rows.length; model.blocks[n] = { dims: b.dims, rows: rows }; continue;
      }
      model.blocks[n] = { dims: b.dims, formula: b.f }; formulas.push(n);
      reads(b.f, blocks.by).forEach(function (m) { if (m !== n) todo.push(m); });
    }
    return { model: model, typed: typed, formulas: formulas, want: want };
  }
  function calc(set, blocks, input) {
    var b = build(set, blocks, input), names = [set.report].concat(b.want).filter(function (n, i, a) { return a.indexOf(n) === i; });
    var r = root.PigmentCalc.run(b.model, names), T = set.months, mi = {};
    T.forEach(function (m, i) { mi[m] = i; });
    var report = {}, people = {};
    r.values[set.report].rows.forEach(function (x) { var v = x.at.Version, a = report[v] || (report[v] = T.map(function () { return 0; })); a[mi[x.at.Month]] += x.v; });
    set.lines.forEach(function (l) { l.blocks.forEach(function (n) { if (r.values[n]) r.values[n].rows.forEach(function (x) {
      if (x.at.Version !== set.version) return;
      var p = people[x.at.Employee] || (people[x.at.Employee] = T.map(function () { return {}; })), c = p[mi[x.at.Month]]; c[l.key] = (c[l.key] || 0) + x.v; }); }); });
    return { report: report, people: people, typed: b.typed, formulas: b.formulas, cells: r.cells };
  }

  /* compare one calculated option with the answer sheet and with the model before the plan */
  function judge(set, got, before, ans, input) {
    var F = set.firstForecast, V = set.version, rep = got.report[V] || set.months.map(function () { return 0; });
    var months = rep.map(function (v, m) { return { got: v, want: ans.report[m], ok: Math.abs(v - ans.report[m]) < EPS }; });
    var gap = [], first = null, tested = 0, right = 0;
    set.lines.forEach(function (l) {
      var d = 0;
      for (var m = F; m < set.months.length; m++) ans.people.forEach(function (p) {
        var w = p.months[m] ? p.months[m][l.key] : 0, g = got.people[p.id] ? got.people[p.id][m][l.key] || 0 : 0;
        if (w || g) { tested++; if (Math.abs(w - g) < EPS) right++; else { d += g - w; if (!first || m < first.m) first = { m: m, who: p.id, line: l, got: g, want: w, pay: p.months[m] ? p.months[m].pay : 0 }; } }
      });
      if (Math.abs(d) >= EPS) gap.push({ label: l.label, blocks: l.blocks, d: d });
    });
    var tot = function (a) { return sum(a.slice(F)); }, total = tot(rep), want = tot(ans.report), was = tot(before.report[V]);
    var same = function (a, b, from, to) { a = a || []; b = b || []; for (var i = from; i < to; i++) if (Math.abs((a[i] || 0) - (b[i] || 0)) >= EPS) return false; return true; };
    var lineOk = function (keys) { return ans.people.every(function (p) { for (var m = F; m < set.months.length; m++) for (var i = 0; i < keys.length; i++) { var w = p.months[m] ? p.months[m][keys[i]] : 0, g = got.people[p.id] ? got.people[p.id][m][keys[i]] || 0 : 0; if (Math.abs(w - g) >= EPS) return false; } return true; }); };
    var early = ans.people.every(function (p) { for (var m = 0; m < input.month; m++) { var b = before.people[p.id] ? before.people[p.id][m].pay || 0 : 0, g = got.people[p.id] ? got.people[p.id][m].pay || 0 : 0; if (Math.abs(b - g) >= EPS) return false; } return true; });
    var gone = ans.people.every(function (p) { return p.months.every(function (x, m) { var g = got.people[p.id] ? got.people[p.id][m].pay || 0 : 0; return x ? g > 0 : g === 0; }); });
    var checks = [
      { label: 'Forecast total matches the answer sheet', ok: Math.abs(total - want) < EPS },
      { label: 'Actual months did not move', ok: same(rep, before.report[V], 0, F) && same(got.report.Actual, before.report.Actual, 0, set.months.length) },
      { label: 'No raise before the start month', ok: early },
      { label: 'Everyone’s pay is right from the start month', ok: lineOk(['pay']) },
      { label: 'Benefits, tax, bonus and 401k include the raise', ok: lineOk(['benefits', 'tax', 'bonus', 'k401']) },
      { label: 'Nobody is paid before joining or after leaving', ok: gone }
    ];
    return { status: checks.every(function (c) { return c.ok; }) ? 'match' : 'off', total: total, want: want, diff: total - want, uplift: want - was, months: months, gap: gap, first: first, tested: tested, right: right, checks: checks, typed: got.typed, edits: 0, cells: got.cells, report: rep };
  }

  /* run every option of a plan. A formula the calculator cannot handle gives status 'unchecked', never a pass. */
  function run(set, BLOCKS, plan, input, mistakeId) {
    input = input || set.defaults;
    var ans = set.answers(input), before = calc(set, blocksFor(BLOCKS, plan, null), input), out = [];
    var one = function (o, label, twist) {
      var res;
      try {
        var b = blocksFor(BLOCKS, plan, o);
        if (twist) { var t = b.by[twist.block]; if (!t || !t.f || t.f.indexOf(twist.from) < 0) throw { message: 'This mistake no longer fits the plan’s formula.', block: twist.block }; t.f = t.f.replace(twist.from, twist.to); }
        res = judge(set, calc(set, b, input), before, ans, input);
        res.edits = b.edits.length; res.made = b.made.length;
        res.formula = twist ? { block: twist.block, f: b.by[twist.block].f } : null;
      } catch (e) { res = { status: 'unchecked', why: e && e.message || 'The calculator could not run this option.', block: e && e.block || '', months: [], checks: [], gap: [] }; }
      res.id = twist ? 'mistake' : o.id; res.label = label; res.rec = !!o.rec && !twist; res.twist = twist || null; out.push(res);
    };
    plan.fork.options.forEach(function (o) { one(o, o.label, null); });
    var tw = (set.mistakes || []).filter(function (m) { return m.id === mistakeId; })[0], rec = plan.fork.options.filter(function (o) { return o.rec; })[0];
    if (tw && rec) one(rec, tw.label, tw);
    return { options: out, answer: ans, before: before, input: input };
  }
  root.BFProofCore = { run: run, blocksFor: blocksFor };
})(typeof window !== 'undefined' ? window : globalThis);
