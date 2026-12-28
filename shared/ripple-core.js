/* Tracer: change an input and see what moves (no DOM).

   RippleCore.create({ blocks, data }) calculates the same model twice, before and after a change, and compares them.
   data is the shape TraceCore reads: build() returns { dimensions, inputs }, plus tables, show, time and version.

   A change is plain data, so it fits any model:
     { at: 'prop', list: 'Employee', item: 'Priya Nair', prop: 'Start Date', value }   a property on a list item
     { at: 'cell', block: 'ASM_Benefits_Rate', where: ['London', 'Q3 Forecast'], value } cells of an input; null = every item

   run(changes) returns { source, waves:[[id]], order:[id], nodes:{ id: node } }.
   node = { id, wave, state, fed:[id], grid, before(cell), delta, changedCells, why }
     state 'source'   where the change is made
           'changed'  it reads something that moved, and its own numbers move
           'same'     it reads something that moved, and comes out the same. The ripple stops here.
   A block that reads nothing that moved is not in the result: nothing there needs recalculating. */
(function (root) {
  'use strict';
  var EPS = 1e-7, isB = function (v) { return v == null || v !== v; }, num = function (v) { return isB(v) ? 0 : v; };

  function apply(built, changes) {
    changes.forEach(function (c) {
      if (c.at === 'prop') {
        var d = built.dimensions[c.list]; if (!d) throw new Error('No list called ' + c.list);
        var i = d.items.indexOf(c.item), p = d.properties[c.prop]; if (i < 0 || !p) throw new Error('No ' + c.prop + ' for ' + c.item);
        p.values[i] = c.value;
      } else {
        var rows = built.inputs[c.block]; if (!rows) throw new Error('No input called ' + c.block);
        var hit = 0; rows.forEach(function (r) { if (c.where.every(function (w, k) { return w == null || r[k] === w; })) { r[r.length - 1] = c.value; hit++; } });
        if (!hit) { if (c.where.indexOf(null) >= 0) throw new Error('No cell to change in ' + c.block); rows.push(c.where.concat([c.value])); }
      }
    });
    return built;
  }

  function create(o) {
    var B = o.blocks, D = o.data, byId = {}, byName = {}, order = []; B.forEach(function (b) { byId[b.id] = b; byName[b.name] = b; });
    (function () { var st = {}; function go(id) { if (st[id] || !byId[id]) return; st[id] = 1; (byId[id].deps || []).forEach(go); order.push(id); } B.forEach(function (b) { go(b.id); }); })();
    var before = root.TraceCore.create({ blocks: B, data: D });
    var ratio = {}; Object.keys(D.show || {}).forEach(function (k) { D.show[k].forEach(function (sp) { if (sp[2]) ratio[sp[1]] = sp[2]; }); }); /* a ratio's months come from its two totals, never from adding ratios up */

    function run(changes) {
      changes = [].concat(changes); var c0 = changes[0], src = byName[c0.at === 'prop' ? c0.list : c0.block].id;
      /* "with" is the model after the change and "without" is the model before it, so TraceCore's "mine" is the difference */
      var after = root.TraceCore.create({ blocks: B, data: Object.assign({}, D, { build: function (was) { return was ? D.build() : apply(D.build(), changes); } }) });
      after.setItem({ kind: 'change', id: 'change', tag: 'change', label: 'the change' });
      var nodes = last = {}, oldCards = {};
      function beforeOf(id, g) {
        var b = byId[id]; if (g.list) return function (x) { return x.was; };
        if (b.type === 'metric') { var cube = before.base.cube(b.name); return function (x) { return cube.data[x.i]; }; }
        var m = oldCards[id]; if (!m) { m = oldCards[id] = new Map(); before.card(id).out.cells.forEach(function (x) { m.set(x.key, x.v); }); }
        return function (x) { return m.get(x.key); };
      }
      function moved(id) { /* any version, not only the one on screen */
        var b = byId[id]; if (b.type !== 'metric') { var c = after.card(id); return !!c && !!c.out && c.out.cells.some(function (x) { return x.mine; }); }
        var p = before.base.cube(b.name), q = after.base.cube(b.name); for (var i = 0; i < q.size; i++) if (Math.abs(num(p.data[i]) - num(q.data[i])) > EPS) return true; return false;
      }
      /* a list property is its own piece of data: a formula that reads Employee.Department has nothing to redo when a start date changes */
      function uses(b, c) { return c.at !== 'prop' || !!b.f && b.f.indexOf(c.list) >= 0 && new RegExp("['\"]?" + c.prop.replace(/[^\w ]/g, '\\$&') + "['\"]?").test(b.f); }
      order.forEach(function (id) {
        var b = byId[id], fed = (b.deps || []).filter(function (d) { return nodes[d] && nodes[d].state !== 'same' && (d !== src || uses(b, c0)); });
        if (id !== src && !fed.length) return;
        var n = { id: id, fed: fed, wave: id === src ? 0 : Math.max.apply(null, fed.map(function (d) { return nodes[d].wave; })) + 1 };
        if (id === src) { n.state = 'source'; n.grid = c0.at === 'prop' ? listGrid(c0.list, changes) : after.card(id).out; }
        else if (D.tables[id]) return; /* lists are filled by imports, which this change does not touch */
        else { n.state = moved(id) ? 'changed' : 'same'; var card = after.card(id); n.grid = card && card.out; n.card = card; if (n.state === 'same') n.why = why(b, fed, c0); }
        if (!n.grid) return; n.before = beforeOf(id, n.grid);
        n.changedCells = n.grid.cells.filter(function (x) { return x.mine; }).length; n.additive = !!(n.card || after.card(id)).additive && !n.grid.list; n.delta = n.additive ? n.grid.mine : null; n.total = n.additive ? n.grid.total : null;
        nodes[id] = n;
      });
      var waves = []; order.forEach(function (id) { var n = nodes[id]; if (n) (waves[n.wave] = waves[n.wave] || []).push(id); });
      return { source: src, changes: changes, nodes: nodes, waves: waves, order: waves.reduce(function (a, w) { return a.concat(w); }, []), moved: order.filter(function (id) { return nodes[id] && nodes[id].state === 'changed'; }),
        line: function (id) { return { before: byMonth(before.base, id), after: byMonth(after.base, id) }; }, cube: function (name, was) { return (was ? before : after).base.cube(name); } };
    }

    /* totals for each period in the version on screen, blank where the block is blank */
    function byMonth(S, id) {
      if (ratio[id]) { var top = byMonth(S, ratio[id][0]), low = byMonth(S, ratio[id][1]); return top.map(function (x, k) { return isB(x) || !low[k] ? null : x / low[k]; }); }
      var c = S.cube(byId[id].name), it = S.model.dims[D.time].items, t = c.dims.indexOf(D.time), v = c.dims.indexOf('Version'), pv = v < 0 ? 0 : S.model.dims.Version.items.indexOf(D.version), out = it.map(function () { return null; });
      if (t < 0) return out; for (var i = 0; i < c.size; i++) { if (isB(c.data[i])) continue; var co = c.coords(i); if (v >= 0 && co[v] !== pv) continue; out[co[t]] = (out[co[t]] || 0) + c.data[i]; } return out;
    }

    /* the list the change is made in: the item's row, the changed property, and a few neighbours for context */
    function listGrid(list, changes) {
      var a = D.build().dimensions[list], z = apply(D.build(), changes).dimensions[list], props = [changes[0].prop].concat((D.listCols && D.listCols[list]) || Object.keys(a.properties)).filter(function (p, i, s) { return s.indexOf(p) === i; }).slice(0, 4);
      var g = { list: true, rows: [], cols: props, cells: [], at: new Map(), max: 1, f: 'text', more: 0, label: list, dims: ['one row each'], page: '', total: 0, mine: 0, n: a.items.length, wide: true };
      a.items.forEach(function (nm, r) {
        var any = false; props.forEach(function (p, c) {
          var P = a.properties[p], f = /Date/.test(p) && P.type !== 'dimension' ? 'date' : /Salary|Amount|Cost/.test(p) ? 'usdless' : 'num', t = function (v) { return isB(v) ? '' : typeof v === 'string' ? v : f === 'date' ? root.TraceCore.short(v, 'date') : v.toLocaleString('en-US'); };
          var o0 = P.values[r], o1 = z.properties[p].values[r], ch = o0 !== o1 && !(isB(o0) && isB(o1)); if (ch) any = true; if (isB(o0) && isB(o1)) return;
          g.cells.push({ r: r, c: c, v: t(o1), was: t(o0), t: t(o1), mine: ch ? 1 : 0, key: r + ':' + c, text: typeof o1 === 'string' || typeof o0 === 'string' });
        });
        g.rows.push({ key: nm, label: nm, mine: any });
      });
      return g;
    }

    /* why a block that was reached did not move: read from its formula, never guessed */
    function why(b, fed, c) {
      var f = b.f || '';
      if (/ROUND\s*\(/.test(f)) return 'It rounds to whole numbers, and the change is too small to tip one over.';
      var vs = f.match(/Version\."[^"]+"/g) || [];
      if (vs.length === 2 && vs[0] !== vs[1] && /-/.test(f)) return vs.map(function (x) { return x.slice(9, -1); }).join(' and ') + ' moved by the same amount, so the gap between them holds.';
      if (/\*/.test(f) && zeroAt(b, fed)) return 'It multiplies the change by a rate of zero.';
      return 'It recalculates and comes out the same.';
    }
    /* every cell that would have moved is zero or blank in this block */
    function zeroAt(b, fed) { var c = before.base.cube(b.name); return fed.some(function (f) { var g = last[f] && last[f].grid; return g && g.dims.join() === c.dims.join() && g.cells.filter(function (x) { return x.mine; }).every(function (x) { return !num(c.data[x.i]); }); }); }
    var last = {};
    return { run: run, before: before, block: function (id) { return byId[id]; } };
  }
  root.RippleCore = { create: create, apply: apply };
})(typeof window !== 'undefined' ? window : globalThis);
