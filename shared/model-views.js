/* Model views for Tracer (shared/model-views.js): blast radius plus six review views over a Blockflow-shaped model.
   Views: Blast radius, Dead ends, Dimension matrix, Where numbers enter, Weight and speed, Access map, Change timeline.
   Read only: it reads window.__blockflow (BLOCKS, FOLDERS, PLANS), colours the map through data-tlv attributes on the
   map's .ent elements (Blockflow resets their classes on every render, so classes would not stick), and stores only
   the open tab (never anything from an opened project). The blast radius ripple reuses Blueline's Scheme B ripple:
   a gold flash that runs downstream one step at a time.
   Mount: Blockflow loads this file; it mounts itself once window.__blockflow and #toolbar exist.
   API: window.TLViews = { open(view, blockId?), close(), blast(blockId), analyse(model) } */
(function () {
  'use strict';
  if (window.TLViews) return;

  var STEP = 320;                     /* ms between rings; Blueline's ripple uses 170, slowed here so rings can be counted */
  var END = { board: 1, frame: 1, app: 1, analysis: 1 };
  var EXT = { source: 1, wtable: 1 };
  var SENS = /salary|payroll|pay\b|compensation|bonus|wage|equity|401k|benefit/i;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var num = function (s) { var m = String(s || '').replace(/,/g, '').match(/\d+(\.\d+)?/); return m ? +m[0] : null; };
  var fmt = function (n) { if (n == null) return '?'; if (n >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, '') + 'B'; if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M'; if (n >= 1e4) return Math.round(n / 1e3) + 'k'; if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'k'; return String(Math.round(n)); };
  var plural = function (n, w, p) { return n + ' ' + (n === 1 ? w : (p || w + 's')); };
  var TYPE_LABEL = { dimension: 'Dimension list', transaction: 'Transaction list', metric: 'Metric', table: 'Table', board: 'Board', frame: 'Frame', source: 'Source system', wtable: 'Warehouse table', analysis: 'Claude analysis', app: 'Connected app' };

  /* ======================================= analysis (pure) ======================================= */
  function index(m) {
    var blocks = (m.BLOCKS || []).filter(function (b) { return b && b.id; });
    var ix = { m: m, blocks: blocks, byId: {}, byName: {}, readers: {}, how: {}, folderById: {}, dimByName: {} };
    (m.FOLDERS || []).forEach(function (f) { ix.folderById[f.id] = f; });
    blocks.forEach(function (b) { ix.byId[b.id] = b; ix.byName[b.name] = b; ix.readers[b.id] = []; if (b.type === 'dimension') ix.dimByName[b.name] = b; });
    function link(a, b, how) { if (!ix.readers[a] || a === b) return; if (ix.readers[a].indexOf(b) < 0) { ix.readers[a].push(b); ix.how[a + '>' + b] = how; } }
    blocks.forEach(function (b) {
      (b.deps || []).forEach(function (d) { link(d, b.id, 'reads'); });
      (b.dims || []).forEach(function (n) { var d = ix.dimByName[n]; if (d) link(d.id, b.id, 'dimension'); });
    });
    return ix;
  }
  function folderName(ix, b) { var f = ix.folderById[b.folder]; return f ? f.name : (b.folder || ''); }

  /* rings: every block downstream of the root, at its shortest distance */
  function blast(ix, root) {
    var lv = {}, q = [root], ends = [], max = 0; lv[root] = 0;
    while (q.length) { var a = q.shift(); (ix.readers[a] || []).forEach(function (b) { if (lv[b] == null) { lv[b] = lv[a] + 1; max = Math.max(max, lv[b]); q.push(b); } }); }
    Object.keys(lv).forEach(function (id) { var b = ix.byId[id]; if (id !== root && b && END[b.type]) ends.push({ b: b, d: lv[id] }); });
    ends.sort(function (x, y) { return x.d - y.d || x.b.name.localeCompare(y.b.name); });
    var rings = []; for (var d = 1; d <= max; d++) rings.push(Object.keys(lv).filter(function (id) { return lv[id] === d; }).map(function (id) { return ix.byId[id]; }));
    return { root: ix.byId[root], lv: lv, max: max, rings: rings, ends: ends, n: Object.keys(lv).length - 1 };
  }

  /* blocks nothing reads (boards, frames, apps and Claude analyses are meant to be ends) */
  function deadEnds(ix) {
    var out = ix.blocks.filter(function (b) { return !END[b.type] && !(ix.readers[b.id] || []).length; }).map(function (b) {
      var why, fix;
      if (b.type === 'dimension') { why = 'No block is dimensioned by it and nothing reads it.'; fix = 'Remove it, or keep it only if a board filters on it.'; }
      else if (b.input) { why = 'People can type into it, but no formula, board or frame uses what they type.'; fix = 'Connect it to the metric it was meant to drive, or remove it from the input board.'; }
      else if (b.type === 'transaction') { why = 'Rows are loaded every night, but no metric reads them.'; fix = 'Stop the import, or add the metric that should read it.'; }
      else if (EXT[b.type]) { why = 'It is landed upstream, but nothing in the model loads it.'; fix = 'Drop it from the load, or add the import it was landed for.'; }
      else { why = 'It is calculated on every change, but nothing reads the result.'; fix = 'Remove it, or put it on the board it was built for.'; }
      return { b: b, why: why, fix: fix };
    });
    var order = { metric: 1, table: 2, transaction: 3, dimension: 4, wtable: 5, source: 6 };
    out.sort(function (x, y) { return (order[x.b.type] || 9) - (order[y.b.type] || 9) || x.b.name.localeCompare(y.b.name); });
    return out;
  }

  /* blocks by dimension */
  function dimMatrix(ix) {
    var rows = ix.blocks.filter(function (b) { return (b.dims || []).length; });
    var cols = [], seen = {};
    rows.forEach(function (b) { b.dims.forEach(function (d) { if (!seen[d]) { seen[d] = 0; cols.push(d); } seen[d]++; }); });
    cols.sort(function (a, b) { return seen[b] - seen[a] || a.localeCompare(b); });
    var unused = ix.blocks.filter(function (b) { return b.type === 'dimension' && !seen[b.name]; });
    rows.sort(function (a, b) { return folderName(ix, a).localeCompare(folderName(ix, b)) || a.name.localeCompare(b.name); });
    return { rows: rows, cols: cols, count: seen, unused: unused };
  }

  /* where numbers enter: loads, typed inputs, numbers written into formulas */
  function entries(ix) {
    var loads = [], inputs = [], hard = [];
    ix.blocks.forEach(function (b) {
      if (EXT[b.type] || END[b.type]) return;
      var up = (b.deps || []).map(function (d) { return ix.byId[d]; }).filter(Boolean);
      var ext = up.filter(function (u) { return EXT[u.type] || u.type === 'app'; });
      if (b.imported || ((b.type === 'transaction' || b.type === 'dimension') && ext.length) || (b.type === 'metric' && ext.length)) loads.push({ b: b, from: ext.map(function (u) { return u.name; }), size: b.rows || b.items || '' });
      if (b.input) {
        var where = (ix.readers[b.id] || []).map(function (r) { return ix.byId[r]; }).filter(function (r) { return r && END[r.type]; }).map(function (r) { return r.name; });
        ix.blocks.forEach(function (o) { if (o.writes && o.writes.indexOf(b.name) >= 0 && where.indexOf(o.name) < 0) where.push(o.name); });
        inputs.push({ b: b, where: where });
      }
      if (b.f) {
        var src = String(b.f).replace(/\/\/[^\n]*/g, '').replace(/"[^"]*"/g, '""').replace(/'[^']*'/g, "''");
        var nums = (src.match(/(^|[^A-Za-z0-9_.])(\d+(\.\d+)?)(?![A-Za-z0-9_])/g) || []).map(function (s) { return s.replace(/^[^0-9]/, ''); }).filter(function (n) { return n !== '0' && n !== '1'; });
        if (nums.length) hard.push({ b: b, nums: nums, odd: nums.filter(function (n) { return COMMON.indexOf(n) < 0; }) });
      }
    });
    return { loads: loads, inputs: inputs, hard: hard };
  }

  /* weight (cells or rows) and speed (estimated recalc work) */
  var COMMON = ['2', '4', '7', '12', '24', '52', '100', '365'];
  var OPS = /\[(BY|REMOVE|ADD|FILTER|SELECT|EXCLUDE|KEEP)\b|\b(IF|IFBLANK|CUMULATE|PREVIOUS|SHIFT|ROUND|ITEM|LOOKUP|SUM|AVG|COUNT)\s*\(/gi;
  function weight(ix) {
    var depth = {};
    function dep(id, seen) { if (depth[id] != null) return depth[id]; seen = seen || {}; if (seen[id]) return 0; seen[id] = 1; var b = ix.byId[id]; var d = 0; (b && b.deps || []).forEach(function (u) { if (ix.byId[u]) d = Math.max(d, dep(u, seen) + 1); }); depth[id] = d; return d; }
    var list = ix.blocks.filter(function (b) { return !END[b.type] && !EXT[b.type]; }).map(function (b) {
      var cells = null, unknown = [];
      if (b.type === 'transaction') cells = num(b.rows);
      else if (b.type === 'dimension') cells = num(b.items);
      else if ((b.dims || []).length) { cells = 1; b.dims.forEach(function (d) { var x = ix.dimByName[d] ? num(ix.dimByName[d].items) : null; if (x == null) unknown.push(d); else cells *= x; }); if (unknown.length === b.dims.length) cells = null; }
      var steps = b.f ? (String(b.f).match(OPS) || []).length + 1 : 0;
      var reach = blast(ix, b.id).n;
      var work = cells == null ? null : cells * Math.max(1, steps);
      return { b: b, cells: cells, unknown: unknown, steps: steps, depth: dep(b.id), reach: reach, work: work };
    });
    list.sort(function (x, y) { return (y.work || 0) - (x.work || 0) || (y.cells || 0) - (x.cells || 0); });
    return list;
  }

  /* access: what each board or frame shows and lets people type into, and where pay data reaches */
  function access(ix) {
    var surfaces = ix.blocks.filter(function (b) { return b.type === 'board' || b.type === 'frame' || b.type === 'app'; });
    var upOf = function (id) { var seen = {}, st = [id]; while (st.length) { var a = st.pop(); var b = ix.byId[a]; if (!b) continue; var ups = (b.deps || []).slice(); (b.dims || []).forEach(function (n) { if (ix.dimByName[n]) ups.push(ix.dimByName[n].id); }); ups.forEach(function (d) { if (!seen[d] && ix.byId[d]) { seen[d] = 1; st.push(d); } }); } return seen; };
    var sensAll = ix.blocks.filter(function (b) { return !END[b.type] && (SENS.test(b.name) || (b.props || []).some(function (p) { return SENS.test(p); })); });
    var sensRoots = sensAll.filter(function (b) { var up = upOf(b.id); return !sensAll.some(function (o) { return o.id !== b.id && up[o.id]; }); });
    var sensSet = {}; sensRoots.forEach(function (r) { Object.keys(blast(ix, r.id).lv).forEach(function (id) { sensSet[id] = 1; }); });
    var rows = surfaces.map(function (s) {
      var direct = (s.deps || []).map(function (d) { return ix.byId[d]; }).filter(Boolean);
      var writes = direct.filter(function (d) { return d.input; }).map(function (d) { return d.name; });
      (s.writes || []).forEach(function (w) { if (writes.indexOf(w) < 0) writes.push(w); });
      var up = upOf(s.id), n = Object.keys(up).length;
      var pay = sensRoots.filter(function (r) { return up[r.id]; }).map(function (r) { return r.name; });
      return { s: s, shows: direct, writes: writes, reach: n, pay: pay };
    });
    var seenBy = {}; rows.forEach(function (r) { var up = upOf(r.s.id); Object.keys(up).forEach(function (id) { seenBy[id] = 1; }); r.shows.forEach(function (b) { seenBy[b.id] = 1; }); });
    var hidden = ix.blocks.filter(function (b) { return !END[b.type] && !EXT[b.type] && !seenBy[b.id]; });
    return { rows: rows, sensRoots: sensRoots, sensSet: sensSet, hidden: hidden };
  }

  /* change timeline: the plans in date order and the blocks each one creates or changes */
  function timeline(ix) {
    var plans = (ix.m.PLANS || []).slice();
    var rank = function (p) { var s = String(p.created || p.date || ''); if (/^today/i.test(s)) return 3e6 + (num(s.replace(/^\D+/, '')) || 0); if (/^yesterday/i.test(s)) return 2e6; var wd = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(s.slice(0, 3).toLowerCase()); if (wd >= 0) return 1e6 + wd; var t = Date.parse(s); return isNaN(t) ? 0 : t / 1e6; };
    plans.sort(function (a, b) { return rank(a) - rank(b); });
    var touch = {};
    var rowsOut = plans.map(function (p) {
      var made = [], changed = [], read = [];
      (p.steps || []).forEach(function (s) {
        if (s.create) made.push(s.create.name || s.create.id);
        if (s.createFolder) made.push((s.createFolder.name || s.createFolder.id || 'a folder') + ' (folder)');
        if (s.target && (s.kind === 'edit' || s.kind === 'board' || s.kind === 'share')) { var t = ix.byId[s.target]; changed.push(t ? t.name : s.target); }
        (s.focus || []).forEach(function (f) { var b = ix.byId[f]; if (b && read.indexOf(b.name) < 0) read.push(b.name); });
      });
      changed = changed.filter(function (n, i) { return changed.indexOf(n) === i; });
      changed.concat(made).forEach(function (n) { (touch[n] = touch[n] || []).push(p); });
      return { p: p, made: made, changed: changed, read: read.filter(function (n) { return changed.indexOf(n) < 0; }) };
    });
    var clash = Object.keys(touch).filter(function (n) { return touch[n].length > 1; }).map(function (n) { return { name: n, plans: touch[n] }; });
    return { rows: rowsOut, clash: clash, touch: touch };
  }

  function analyse(m) { var ix = index(m); return { ix: ix, dead: deadEnds(ix), dims: dimMatrix(ix), entries: entries(ix), weight: weight(ix), access: access(ix), timeline: timeline(ix) }; }

  /* ======================================= UI ======================================= */
  var CSS = '\
.tlv-btn{display:inline-flex;align-items:center;gap:6px;margin-right:4px}\
@media (max-width:640px){.tlv-btn .tlv-bl{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}}\
.tlv-panel{position:fixed;top:0;right:0;bottom:0;width:min(440px,38vw);z-index:2147482000;background:#fff;color:#16181d;border-left:1px solid #e4e1da;box-shadow:-14px 0 34px rgba(20,20,30,.12);display:flex;flex-direction:column;font:14.5px/1.5 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color-scheme:light}\
.tlv-panel[hidden]{display:none}\
.tlv-hd{display:flex;align-items:center;gap:10px;padding:14px 16px 8px}\
.tlv-hd h2{margin:0;font-size:19px;font-weight:750;letter-spacing:-.01em;flex:1}\
.tlv-x{border:0;background:none;font-size:22px;line-height:1;width:34px;height:34px;border-radius:8px;cursor:pointer;color:#5a6070}.tlv-x:hover{background:#f3f1ec}\
.tlv-min{display:none;border:1px solid #e4e1da;background:#fff;border-radius:8px;padding:4px 10px;font:600 12.5px/1.4 inherit;cursor:pointer}\
.tlv-tabs{display:flex;flex-wrap:wrap;gap:6px;padding:0 16px 10px;border-bottom:1px solid #eeebe4}\
.tlv-tab{border:1px solid #e4e1da;background:#fff;border-radius:999px;padding:5px 11px;font:600 12.5px/1.3 inherit;color:#3c4150;cursor:pointer;display:inline-flex;gap:6px;align-items:center}\
.tlv-tab:hover{background:#f7f5f0}.tlv-tab[aria-selected=true]{background:#16181d;border-color:#16181d;color:#fff}\
.tlv-tab i{font-style:normal;font-weight:700;font-size:11px;background:rgba(0,0,0,.07);border-radius:999px;padding:0 6px}.tlv-tab[aria-selected=true] i{background:rgba(255,255,255,.2)}\
.tlv-bd{flex:1;overflow:auto;padding:14px 16px 24px;overscroll-behavior:contain}\
.tlv-head{font-size:17px;font-weight:750;line-height:1.35;margin:0 0 4px}\
.tlv-sub{margin:0 0 12px;color:#5a6070;font-size:13.5px}\
.tlv-note{margin:10px 0 0;padding:9px 11px;border-radius:9px;background:#f7f5f0;color:#4b5060;font-size:12.5px}\
.tlv-k{display:flex;flex-wrap:wrap;gap:6px 14px;margin:0 0 12px;font-size:12.5px;color:#5a6070}.tlv-k span{display:inline-flex;align-items:center;gap:6px}.tlv-k i{width:11px;height:11px;border-radius:3px;display:inline-block;background:var(--c)}\
.tlv-row{display:flex;gap:10px;align-items:flex-start;padding:9px 10px;border:1px solid #eeebe4;border-left:4px solid var(--c,#d8d4cb);border-radius:9px;margin:0 0 7px;background:#fff}\
.tlv-row b{font-weight:700}.tlv-row p{margin:2px 0 0;font-size:13px;color:#4b5060}.tlv-row small{color:#7a7f8c;font-size:12px}\
.tlv-row .tlv-go{margin-left:auto;flex:none}\
.tlv-chip{display:inline-flex;align-items:center;gap:5px;border:1px solid #e4e1da;border-radius:7px;background:#fff;padding:3px 8px;margin:0 5px 5px 0;font:600 12.5px/1.35 inherit;color:#16181d;cursor:pointer;max-width:100%;overflow-wrap:anywhere;text-align:left}\
.tlv-chip:hover{border-color:#b9b3a6}.tlv-chip small{font-weight:500;color:#7a7f8c}\
.tlv-chip.on{background:var(--c,#fff8e5);border-color:transparent}\
.tlv-go,.tlv-b{border:1px solid #d9d4c9;background:#fff;border-radius:8px;padding:5px 10px;font:600 12.5px/1.3 inherit;cursor:pointer;color:#16181d;white-space:nowrap}\
.tlv-go:hover,.tlv-b:hover{background:#f7f5f0}.tlv-b.pri{background:#16181d;color:#fff;border-color:#16181d}\
.tlv-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 12px}\
.tlv-bar select{font:inherit;font-size:13.5px;padding:6px 8px;border:1px solid #d9d4c9;border-radius:8px;background:#fff;max-width:100%;flex:1;min-width:0}\
.tlv-ring{margin:0 0 10px}.tlv-ring h4{margin:0 0 6px;font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#7a5a00;display:flex;gap:8px;align-items:center}\
.tlv-ring h4 i{font-style:normal;display:inline-grid;place-items:center;min-width:20px;height:20px;border-radius:999px;background:var(--c);color:#16181d;font-size:11.5px;letter-spacing:0}\
.tlv-sec{margin:16px 0 8px;font-size:13px;font-weight:750;letter-spacing:.03em;text-transform:uppercase;color:#3c4150}\
.tlv-empty{padding:18px;border:1px dashed #d9d4c9;border-radius:10px;color:#5a6070;text-align:center}\
.tlv-mx{overflow:auto;border:1px solid #eeebe4;border-radius:10px;max-height:62vh}\
.tlv-mx table{border-collapse:separate;border-spacing:0;font-size:12.5px;min-width:100%}\
.tlv-mx th,.tlv-mx td{padding:0;border-bottom:1px solid #f1eee8}\
.tlv-mx thead th{position:sticky;top:0;background:#fff;z-index:2;height:112px;vertical-align:bottom;border-bottom:1px solid #e4e1da}\
.tlv-mx thead th button{writing-mode:vertical-rl;transform:rotate(180deg);border:0;background:none;font:600 12px/1.2 inherit;color:#3c4150;padding:6px 4px;cursor:pointer;white-space:nowrap}\
.tlv-mx thead th button.on{color:#0b5bd3}\
.tlv-mx thead th.rh{left:0;z-index:3}\
.tlv-mx th.rh{position:sticky;left:0;background:#fff;z-index:1;text-align:left;font-weight:600;padding:5px 8px;min-width:150px;max-width:190px;border-right:1px solid #eeebe4}\
.tlv-mx th.rh button{border:0;background:none;font:inherit;text-align:left;cursor:pointer;padding:0;color:#16181d;overflow-wrap:anywhere}\
.tlv-mx th.rh small{display:block;font-weight:500;color:#8a8f9a;font-size:11px}\
.tlv-mx td{text-align:center;min-width:28px}\
.tlv-mx td i{display:inline-block;width:14px;height:14px;border-radius:4px;background:var(--c,#0b5bd3)}\
.tlv-mx tr.grp th{background:#faf8f4;font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:#7a7f8c;text-align:left;padding:5px 8px;position:sticky;left:0}\
.tlv-mx tfoot td{font-weight:700;font-size:11.5px;color:#5a6070;padding:4px 0;background:#faf8f4}\
.tlv-w{display:grid;grid-template-columns:minmax(0,1fr) 92px;gap:2px 10px;align-items:center;padding:7px 0;border-bottom:1px solid #f1eee8}\
.tlv-w .n{font-weight:650;overflow-wrap:anywhere;cursor:pointer;border:0;background:none;padding:0;text-align:left;font:inherit;font-weight:650;color:#16181d}\
.tlv-w .v{text-align:right;font-variant-numeric:tabular-nums;font-weight:700}\
.tlv-w .track{grid-column:1/-1;height:8px;border-radius:999px;background:#f1eee8;overflow:hidden}.tlv-w .track i{display:block;height:100%;border-radius:999px;background:var(--c)}\
.tlv-w small{grid-column:1/-1;color:#7a7f8c;font-size:12px}\
.tlv-tl{position:relative;padding-left:18px}.tlv-tl:before{content:"";position:absolute;left:6px;top:6px;bottom:6px;width:2px;background:#e4e1da}\
.tlv-tl .tlv-row{position:relative}.tlv-tl .tlv-row:before{content:"";position:absolute;left:-17px;top:14px;width:10px;height:10px;border-radius:50%;background:var(--c);box-shadow:0 0 0 3px #fff}\
.tlv-st{display:inline-block;border-radius:999px;padding:1px 8px;font-size:11.5px;font-weight:700;background:var(--c);color:#16181d;margin-left:6px}\
.tlv-copy{margin-top:12px}\
html.tlv-on .ent.node:not([data-tlv]){filter:grayscale(1) opacity(.3);transition:filter .3s}\
html.tlv-on .ent.folder:not([data-tlv]){filter:opacity(.7)}\
.ent[data-tlv]{outline:2.5px solid var(--tlv-c,#f3b921);outline-offset:2px;border-radius:7px}\
.ent.node[data-tlv]{animation:tlvrip 1.1s ease-out both;animation-delay:var(--tlv-d,0ms)}\
.ent[data-tlv][data-tlv-b]:after{content:attr(data-tlv-b);position:absolute;top:-9px;right:-9px;min-width:18px;height:18px;padding:0 5px;border-radius:999px;background:var(--tlv-c,#f3b921);color:var(--tlv-t,#16181d);font:700 11px/18px Inter,-apple-system,sans-serif;text-align:center;box-shadow:0 0 0 2px #fff;z-index:5;pointer-events:none}\
.ent.node[data-tlv="root"]{outline-width:3px}\
@keyframes tlvrip{0%{outline-color:transparent;box-shadow:none}30%{outline-color:#f3b921;box-shadow:0 0 0 8px rgba(243,185,33,.35);background:#fff8e5}100%{box-shadow:0 0 0 0 rgba(243,185,33,0)}}\
@media (prefers-reduced-motion:reduce){.ent.node[data-tlv]{animation:none}}\
@media (min-width:641px){html.tlv-open .app{margin-right:min(440px,38vw);--tree-cur:var(--rail)}html.tlv-open .tree > :not(.rail):not(.rz){display:none}html.tlv-open .tree .rail{display:flex}}\
@media (max-width:640px){html.tlv-open:not(.tlv-small) .app{height:38vh}html.tlv-open.tlv-small .app{height:calc(100% - 64px)}.tlv-panel{top:auto;left:0;width:100%;height:62vh;border-left:0;border-top:1px solid #e4e1da;border-radius:16px 16px 0 0;box-shadow:0 -12px 30px rgba(20,20,30,.16)}.tlv-panel.small{height:auto}.tlv-panel.small .tlv-tabs,.tlv-panel.small .tlv-bd{display:none}.tlv-min{display:inline-block}.tlv-hd h2{font-size:17px}.tlv-tabs{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.tlv-tab{flex:none}}\
';

  var VIEWS = [
    ['blast', 'Blast radius'], ['dead', 'Dead ends'], ['dims', 'Dimension matrix'], ['enter', 'Where numbers enter'],
    ['weight', 'Weight and speed'], ['access', 'Access map'], ['time', 'Change timeline']
  ];
  var RING = ['#f3b921', '#f6c955', '#f8d986', '#fae6b0', '#fcf0d2'];
  var C = { dead: '#e0573c', load: '#2f6fe0', input: '#8a4fd8', hard: '#e0573c', pay: '#d4357a', made: '#2e9e5b', changed: '#e8892b', clash: '#e0573c', read: '#9aa3b2' };

  var S = { mounted: false, open: false, view: 'blast', root: null, A: null, dimCol: null, marks: null, host: null, small: false };
  var P = null;
  function store() { try { return window.localStorage; } catch (e) { return null; } }
  function projectOpen() { try { if (window.parent !== window && window.parent.__tlProject) return true; } catch (e) {} var m = model(); return !!(m && m.PROJECT); }
  function model() { return window.__blockflow || null; }
  function A() { if (!S.A) { var m = model(); if (!m) return null; S.A = analyse(m); } return S.A; }

  function css() { if (document.getElementById('tlv-css')) return; var s = document.createElement('style'); s.id = 'tlv-css'; s.textContent = CSS; document.head.appendChild(s); }

  /* ---------- marks on the map ---------- */
  function clearMarks() {
    document.querySelectorAll('.ent[data-tlv]').forEach(function (el) { el.removeAttribute('data-tlv'); el.removeAttribute('data-tlv-b'); el.style.removeProperty('--tlv-c'); el.style.removeProperty('--tlv-d'); el.style.removeProperty('--tlv-t'); });
    document.documentElement.classList.remove('tlv-on');
  }
  /* marks: { blockId: { c, d, b, t } }; folders get a count badge when their blocks are hidden at this detail level */
  function paint() {
    var mk = S.marks; clearMarks(); if (!mk || !S.open) return;
    document.documentElement.classList.add('tlv-on');
    var ix = A().ix, perFolder = {};
    Object.keys(mk).forEach(function (id) {
      var x = mk[id], el = document.querySelector('.ent[data-key="B:' + cssEsc(id) + '"]');
      if (el) { el.setAttribute('data-tlv', x.k || 'on'); el.style.setProperty('--tlv-c', x.c); if (x.d != null) el.style.setProperty('--tlv-d', x.d + 'ms'); if (x.t) el.style.setProperty('--tlv-t', x.t); if (x.b != null) el.setAttribute('data-tlv-b', x.b); }
      else { var b = ix.byId[id]; if (b) { (perFolder[b.folder] = perFolder[b.folder] || { n: 0, c: x.c }).n++; } }
    });
    Object.keys(perFolder).forEach(function (f) { var el = document.querySelector('.ent[data-key="F:' + cssEsc(f) + '"]'); if (el) { el.setAttribute('data-tlv', 'f'); el.style.setProperty('--tlv-c', perFolder[f].c); el.setAttribute('data-tlv-b', perFolder[f].n); } });
  }
  function cssEsc(s) { return String(s).replace(/["\\]/g, '\\$&'); }
  var mo = null, moT = 0;
  function watch() {
    if (mo) return; var root = document.getElementById('layerFront'); if (!root || !window.MutationObserver) return;
    var front = root.parentNode;
    mo = new MutationObserver(function (list) {
      if (!S.open || !S.marks) return;
      var lost = list.some(function (r) { return r.type === 'childList' || (r.type === 'attributes' && r.attributeName === 'class'); }); if (!lost) return;
      clearTimeout(moT); moT = setTimeout(function () { var keep = S.marks; S.marks = keep; repaintQuiet(); }, 60);
    });
    mo.observe(front, { childList: true, subtree: true });
  }
  /* repaint without restarting the ripple on blocks that are already marked */
  function repaintQuiet() {
    var mk = S.marks; if (!mk) return; var ix = A().ix;
    Object.keys(mk).forEach(function (id) { var el = document.querySelector('.ent[data-key="B:' + cssEsc(id) + '"]'); if (el && !el.hasAttribute('data-tlv')) { var x = mk[id]; el.setAttribute('data-tlv', x.k || 'on'); el.style.setProperty('--tlv-c', x.c); el.style.setProperty('--tlv-d', '0ms'); if (x.b != null) el.setAttribute('data-tlv-b', x.b); } });
    void ix;
  }
  /* the map lost width to the panel: fit it again with Blockflow's own Fit button */
  function refit() { var m = model(), ids = S.open && S.marks ? Object.keys(S.marks) : null; if (ids && ids.length && m && typeof m.fitIds === 'function') { try { m.fitIds(ids); } catch (e) {} } else { var f = document.getElementById('zFit'); if (f) f.click(); } setTimeout(paint, 60); }
  function needBlocks() {
    var lvl = document.getElementById('lvl'); if (!lvl || +lvl.value >= 4) return;
    lvl.value = '4'; lvl.dispatchEvent(new Event('input', { bubbles: true }));
  }
  /* "Show": pulse the block on the map (Blockflow's own inspector stays shut, so the map keeps its room) */
  function focusBlock(id) { pulse(id); }

  /* ---------- panel ---------- */
  function panel() {
    if (P) return P; css();
    P = document.createElement('div'); P.className = 'tlv-panel'; P.hidden = true; P.setAttribute('role', 'dialog'); P.setAttribute('aria-modal', 'false'); P.setAttribute('aria-labelledby', 'tlvH');
    P.innerHTML = '<div class="tlv-hd"><h2 id="tlvH">Model views</h2><button type="button" class="tlv-min" data-tlv-x="min" aria-expanded="true">Map</button><button type="button" class="tlv-x" data-tlv-x="close" aria-label="Close model views">×</button></div>' +
      '<div class="tlv-tabs" role="tablist" aria-label="Model views">' + VIEWS.map(function (v) { return '<button type="button" class="tlv-tab" role="tab" data-tlv-v="' + v[0] + '" aria-selected="false">' + esc(v[1]) + '<i data-tlv-n="' + v[0] + '"></i></button>'; }).join('') + '</div>' +
      '<div class="tlv-bd" id="tlvBody" role="tabpanel"></div>';
    document.body.appendChild(P);
    P.addEventListener('click', onClick);
    P.addEventListener('change', function (e) { if (e.target.id === 'tlvPick') { if (e.target.value) runBlast(e.target.value); } });
    P.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); close(); } });
    return P;
  }
  function counts() {
    var a = A(); if (!a) return {};
    return { blast: S.root ? blast(a.ix, S.root).n : '', dead: a.dead.length, dims: a.dims.cols.length, enter: a.entries.loads.length + a.entries.inputs.length + a.entries.hard.length, weight: '', access: a.access.rows.length, time: a.timeline.rows.length };
  }
  function open(view, id) {
    if (!model()) return false;
    panel(); S.A = null; S.open = true; P.hidden = false; document.documentElement.classList.add('tlv-open'); S.small = false; P.classList.remove('small'); document.documentElement.classList.remove('tlv-small');
    if (view) S.view = view; else { var st = store(); var v = st && !projectOpen() && st.getItem('tlv:view'); if (v && VIEWS.some(function (x) { return x[0] === v; })) S.view = v; }
    if (id) S.root = id;
    var wasOpen = document.documentElement.classList.contains('tlv-fit'); document.documentElement.classList.add('tlv-fit');
    needBlocks(); watch(); render();
    if (!wasOpen) setTimeout(refit, 420);
    if (S.btn) S.btn.setAttribute('aria-expanded', 'true');
    setTimeout(function () { var t = P.querySelector('.tlv-tab[aria-selected=true]'); if (t) t.focus({ preventScroll: true }); }, 30);
    return true;
  }
  function close() { if (!P) return; S.open = false; P.hidden = true; S.marks = null; clearMarks(); document.documentElement.classList.remove('tlv-open', 'tlv-fit', 'tlv-small'); setTimeout(refit, 420); if (S.btn) { S.btn.setAttribute('aria-expanded', 'false'); S.btn.focus({ preventScroll: true }); } }
  function setView(v) { S.view = v; var st = store(); if (st && !projectOpen()) try { st.setItem('tlv:view', v); } catch (e) {} render(); }
  function render() {
    var a = A(); if (!a || !P) return;
    var n = counts();
    P.querySelectorAll('.tlv-tab').forEach(function (t) { var on = t.dataset.tlvV === S.view; t.setAttribute('aria-selected', on ? 'true' : 'false'); t.tabIndex = on ? 0 : -1; var i = t.querySelector('i'); i.textContent = n[t.dataset.tlvV] === '' || n[t.dataset.tlvV] == null ? '' : n[t.dataset.tlvV]; i.hidden = i.textContent === ''; });
    var body = P.querySelector('#tlvBody'), html = '';
    S.marks = {};
    html = ({ blast: vBlast, dead: vDead, dims: vDims, enter: vEnter, weight: vWeight, access: vAccess, time: vTime })[S.view](a);
    body.innerHTML = html; body.scrollTop = 0;
    paint();
    if (S.open && document.documentElement.classList.contains('tlv-fit') && model() && typeof model().fitIds === 'function') setTimeout(refit, 30);
  }
  function chip(b, extra, c) { return '<button type="button" class="tlv-chip' + (c ? ' on' : '') + '"' + (c ? ' style="--c:' + c + '"' : '') + ' data-tlv-b="' + esc(b.id) + '" title="' + esc((TYPE_LABEL[b.type] || b.type) + ' · show it on the map') + '">' + esc(b.name) + (extra ? ' <small>' + esc(extra) + '</small>' : '') + '</button>'; }
  function key(items) { return '<div class="tlv-k">' + items.map(function (x) { return '<span><i style="--c:' + x[0] + '"></i>' + esc(x[1]) + '</span>'; }).join('') + '</div>'; }

  /* ---------- 1. Blast radius ---------- */
  function vBlast(a) {
    var ix = a.ix, opts = {};
    ix.blocks.filter(function (b) { return !END[b.type]; }).forEach(function (b) { var f = folderName(ix, b) || 'Other'; (opts[f] = opts[f] || []).push(b); });
    var pick = '<div class="tlv-bar"><label class="tlv-sub" for="tlvPick" style="margin:0">Block</label><select id="tlvPick"><option value="">Click a block on the map, or pick one</option>' +
      Object.keys(opts).map(function (f) { return '<optgroup label="' + esc(f) + '">' + opts[f].map(function (b) { return '<option value="' + esc(b.id) + '"' + (b.id === S.root ? ' selected' : '') + '>' + esc(b.name) + '</option>'; }).join('') + '</optgroup>'; }).join('') + '</select>' +
      (S.root ? '<button type="button" class="tlv-b" data-tlv-x="replay">Replay</button>' : '') + '</div>';
    if (!S.root || !ix.byId[S.root]) return pick + '<div class="tlv-empty"><b>What would a change touch?</b><br>Click any block on the map. Its readers light up ring by ring, the way Blueline’s Simulate ripples a change, and the boards they feed are listed here.</div>';
    var r = blast(ix, S.root), boards = r.ends;
    S.marks[S.root] = { k: 'root', c: '#16181d', t: '#fff', b: '0', d: 0 };
    r.rings.forEach(function (ring, i) { ring.forEach(function (b) { S.marks[b.id] = { c: RING[Math.min(i, RING.length - 1)], b: String(i + 1), d: (i + 1) * STEP }; }); });
    var head = r.n ? 'Changing ' + r.root.name + ' touches ' + plural(r.n, 'block') + ' in ' + plural(r.max, 'step') + (boards.length ? ', and reaches ' + plural(boards.length, 'board, frame or app', 'boards, frames or apps') + '.' : '. No board reads anything it feeds.') : r.root.name + ' has no readers. Changing it touches nothing else.';
    var h = pick + '<p class="tlv-head">' + esc(head) + '</p><p class="tlv-sub">Step 1 reads it directly; step 2 reads those, and so on. A dimension list also reaches every block dimensioned by it.</p>';
    h += key([['#16181d', 'the block you change'], [RING[0], 'step 1'], [RING[1], 'step 2'], [RING[3], 'step 3 and on']]);
    if (boards.length) {
      h += '<div class="tlv-sec">Boards and apps it feeds</div>' + boards.map(function (e) { var b = e.b; return '<div class="tlv-row" style="--c:' + RING[Math.min(e.d - 1, RING.length - 1)] + '"><div><b>' + esc(b.name) + '</b> <small>' + esc(TYPE_LABEL[b.type] || b.type) + ' · step ' + e.d + '</small>' + (b.desc ? '<p>' + esc(b.desc) + '</p>' : '') + '</div><button type="button" class="tlv-go" data-tlv-b="' + esc(b.id) + '">Show</button></div>'; }).join('');
    }
    if (r.rings.length) h += '<div class="tlv-sec">Ring by ring</div>' + r.rings.map(function (ring, i) { return '<div class="tlv-ring"><h4><i style="--c:' + RING[Math.min(i, RING.length - 1)] + '">' + (i + 1) + '</i>' + (i === 0 ? 'Reads it directly' : 'Step ' + (i + 1)) + ' · ' + ring.length + '</h4>' + ring.map(function (b) { return chip(b, ix.how[S.root + '>' + b.id] === 'dimension' ? 'by dimension' : ''); }).join('') + '</div>'; }).join('');
    h += '<p class="tlv-note">Read from the model’s links only. Nothing is changed. To try the change itself, use Blueline’s Simulate or a build plan.</p>';
    return h;
  }
  function runBlast(id) {
    S.root = id; S.view = 'blast'; if (!S.open) open('blast', id); else render();
  }

  /* ---------- 2. Dead ends ---------- */
  function vDead(a) {
    var d = a.dead;
    d.forEach(function (x) { S.marks[x.b.id] = { c: C.dead, b: '!' , t: '#fff' }; });
    if (!d.length) return '<p class="tlv-head">No dead ends.</p><p class="tlv-sub">Every block is read by another block, a board, a frame or an app.</p>';
    var h = '<p class="tlv-head">' + plural(d.length, 'block') + ' that nothing reads.</p><p class="tlv-sub">Boards, frames, apps and Claude analyses are meant to be ends and are left out. Each one here is calculated or loaded for no one: the quickest clean-up in a review.</p>';
    h += d.map(function (x) { return '<div class="tlv-row" style="--c:' + C.dead + '"><div><b>' + esc(x.b.name) + '</b> <small>' + esc(TYPE_LABEL[x.b.type] || x.b.type) + ' · ' + esc(folderName(a.ix, x.b)) + '</small><p>' + esc(x.why) + '</p><p><b>Fix:</b> ' + esc(x.fix) + '</p></div><button type="button" class="tlv-go" data-tlv-b="' + esc(x.b.id) + '">Show</button></div>'; }).join('');
    h += '<div class="tlv-copy"><button type="button" class="tlv-b" data-tlv-x="copy-dead">Copy as a review checklist</button></div>';
    return h;
  }

  /* ---------- 3. Dimension matrix ---------- */
  function vDims(a) {
    var m = a.dims, ix = a.ix; if (!m.rows.length) return '<div class="tlv-empty">No block in this model lists its dimensions.</div>';
    var col = S.dimCol && m.cols.indexOf(S.dimCol) >= 0 ? S.dimCol : null;
    m.rows.forEach(function (b) { if (!col || b.dims.indexOf(col) >= 0) S.marks[b.id] = { c: '#2f6fe0', t: '#fff', b: String(b.dims.length) }; });
    var wide = m.rows.filter(function (b) { return b.dims.length >= 4; });
    var once = m.cols.filter(function (c) { return m.count[c] === 1; });
    var h = '<p class="tlv-head">' + plural(m.rows.length, 'block') + ' across ' + plural(m.cols.length, 'dimension') + '.</p><p class="tlv-sub">' + (col ? 'Showing blocks by ' + esc(col) + '. Click the column again to show all.' : 'Click a column to light up the blocks that use it; the number on each block is how many dimensions it has.') + '</p>';
    var groups = {}; m.rows.forEach(function (b) { var f = folderName(ix, b) || 'Other'; (groups[f] = groups[f] || []).push(b); });
    h += '<div class="tlv-mx"><table><thead><tr><th class="rh" scope="col">Block</th>' + m.cols.map(function (c) { return '<th scope="col"><button type="button" class="' + (c === col ? 'on' : '') + '" data-tlv-col="' + esc(c) + '" title="' + esc(c + ': used by ' + m.count[c] + ' blocks') + '">' + esc(c) + '</button></th>'; }).join('') + '</tr></thead><tbody>';
    Object.keys(groups).forEach(function (g) {
      h += '<tr class="grp"><th colspan="' + (m.cols.length + 1) + '">' + esc(g) + '</th></tr>';
      groups[g].forEach(function (b) { h += '<tr><th class="rh" scope="row"><button type="button" data-tlv-b="' + esc(b.id) + '">' + esc(b.name) + '</button><small>' + esc(TYPE_LABEL[b.type] || b.type) + ' · ' + b.dims.length + '</small></th>' + m.cols.map(function (c) { var on = b.dims.indexOf(c) >= 0; return '<td>' + (on ? '<i style="--c:' + (c === col ? '#0b5bd3' : '#7aa6ee') + '" aria-label="' + esc(c) + '"></i>' : '') + '</td>'; }).join('') + '</tr>'; });
    });
    h += '</tbody><tfoot><tr><td style="text-align:left;padding-left:8px">Used by</td>' + m.cols.map(function (c) { return '<td>' + m.count[c] + '</td>'; }).join('') + '</tr></tfoot></table></div>';
    var notes = [];
    if (wide.length) notes.push('<b>' + plural(wide.length, 'block') + ' with 4 or more dimensions</b> (the heaviest to calculate): ' + wide.map(function (b) { return esc(b.name); }).join(', ') + '.');
    if (once.length) notes.push('<b>Used by one block only:</b> ' + once.map(esc).join(', ') + '. Check it is not a stray copy of another list.');
    if (m.unused.length) notes.push('<b>Lists no block is dimensioned by:</b> ' + m.unused.map(function (b) { return esc(b.name); }).join(', ') + '.');
    if (notes.length) h += '<div class="tlv-note">' + notes.join('<br>') + '</div>';
    return h;
  }

  /* ---------- 4. Where numbers enter ---------- */
  function vEnter(a) {
    var e = a.entries;
    e.loads.forEach(function (x) { S.marks[x.b.id] = { c: C.load, t: '#fff', b: '↓' }; });
    e.inputs.forEach(function (x) { S.marks[x.b.id] = { c: C.input, t: '#fff', b: '✎' }; });
    e.hard.forEach(function (x) { if (!S.marks[x.b.id]) S.marks[x.b.id] = { c: C.hard, t: '#fff', b: '#' }; });
    var h = '<p class="tlv-head">Numbers enter this model in ' + plural(e.loads.length + e.inputs.length + e.hard.length, 'place') + '.</p><p class="tlv-sub">Everything else is calculated from these. When a number looks wrong, start here.</p>';
    h += key([[C.load, 'loaded from a system'], [C.input, 'typed in by people'], [C.hard, 'written into a formula']]);
    h += '<div class="tlv-sec">Loaded from a system · ' + e.loads.length + '</div>' + (e.loads.length ? e.loads.map(function (x) { return '<div class="tlv-row" style="--c:' + C.load + '"><div><b>' + esc(x.b.name) + '</b> <small>' + esc(TYPE_LABEL[x.b.type] || x.b.type) + (x.size ? ' · ' + esc(x.size) : '') + '</small><p>From ' + esc(x.from.join(', ') || 'a connector') + '</p></div><button type="button" class="tlv-go" data-tlv-b="' + esc(x.b.id) + '">Show</button></div>'; }).join('') : '<div class="tlv-empty">None.</div>');
    h += '<div class="tlv-sec">Typed in by people · ' + e.inputs.length + '</div>' + (e.inputs.length ? e.inputs.map(function (x) { return '<div class="tlv-row" style="--c:' + C.input + '"><div><b>' + esc(x.b.name) + '</b> <small>' + esc((x.b.dims || []).join(' × ') || 'no dimensions') + '</small><p>' + (x.where.length ? 'Entered on ' + esc(x.where.join(', ')) : '<b>No board or frame shows it</b>, so only modellers can type into it.') + '</p></div><button type="button" class="tlv-go" data-tlv-b="' + esc(x.b.id) + '">Show</button></div>'; }).join('') : '<div class="tlv-empty">None.</div>');
    h += '<div class="tlv-sec">Numbers written into formulas · ' + e.hard.length + '</div>' + (e.hard.length ? e.hard.slice().sort(function (p, q) { return q.odd.length - p.odd.length; }).map(function (x) { return '<div class="tlv-row" style="--c:' + (x.odd.length ? C.hard : '#e8a48f') + '"><div><b>' + esc(x.b.name) + '</b><p>Uses ' + x.nums.map(function (n) { return '<code>' + esc(n) + '</code>'; }).join(', ') + '. ' + (x.odd.length ? 'If ' + x.odd.join(', ') + ' is a rate, a term or a date, move it to an input so it can change without a formula edit.' : 'A common constant (months, weeks, days, percent): usually fine.') + '</p></div><button type="button" class="tlv-go" data-tlv-b="' + esc(x.b.id) + '">Show</button></div>'; }).join('') : '<div class="tlv-empty">None: every number comes from an input or a load.</div>');
    return h;
  }

  /* ---------- 5. Weight and speed ---------- */
  function vWeight(a) {
    var L = a.weight.filter(function (x) { return x.cells != null; }), top = L.slice(0, 14), max = Math.max.apply(null, top.map(function (x) { return x.work || x.cells || 1; }).concat([1]));
    top.forEach(function (x, i) { S.marks[x.b.id] = { c: i < 3 ? '#e0573c' : i < 7 ? '#e8892b' : '#f3b921', t: i < 7 ? '#fff' : '#16181d', b: fmt(x.cells) }; });
    var unknown = a.weight.filter(function (x) { return x.cells == null && (x.b.dims || []).length; });
    var h = '<p class="tlv-head">The heaviest ' + top.length + ' blocks.</p><p class="tlv-sub">Weight is cells (the product of each dimension’s items) or rows. Speed is an estimate: cells × formula steps. Real calculation times come from Pigment’s performance tools on a live model.</p>';
    h += key([['#e0573c', 'top 3'], ['#e8892b', 'next 4'], ['#f3b921', 'the rest of the top ' + top.length]]);
    h += top.map(function (x, i) {
      var w = Math.max(3, Math.round(100 * (x.work || x.cells || 1) / max));
      return '<div class="tlv-w"><button type="button" class="n" data-tlv-b="' + esc(x.b.id) + '">' + esc(x.b.name) + '</button><span class="v">' + fmt(x.cells) + (x.b.type === 'transaction' ? ' rows' : x.b.type === 'dimension' ? ' items' : ' cells') + '</span><span class="track"><i style="width:' + w + '%;--c:' + (i < 3 ? '#e0573c' : i < 7 ? '#e8892b' : '#f3b921') + '"></i></span><small>' + (x.steps ? plural(x.steps, 'formula step') + ' · ' : '') + (x.depth ? plural(x.depth, 'step') + ' from the source' : 'nothing upstream') + ' · a change here recalculates ' + plural(x.reach, 'block') + (x.unknown.length ? ' · size of ' + esc(x.unknown.join(', ')) + ' unknown' : '') + '</small></div>';
    }).join('');
    if (unknown.length) h += '<p class="tlv-note">Size unknown for ' + unknown.map(function (x) { return esc(x.b.name); }).join(', ') + ': their dimension lists have no item counts in the model file.</p>';
    return h;
  }

  /* ---------- 6. Access map ---------- */
  function vAccess(a) {
    var x = a.access, ix = a.ix;
    Object.keys(x.sensSet).forEach(function (id) { var b = ix.byId[id]; if (b && !END[b.type]) S.marks[id] = { c: C.pay, t: '#fff', b: '$' }; });
    x.rows.forEach(function (r) { S.marks[r.s.id] = { c: r.pay.length ? C.pay : '#2f6fe0', t: '#fff', b: r.writes.length ? '✎' : '👁' }; });
    var h = '<p class="tlv-head">What each board, frame and app opens up.</p><p class="tlv-sub">Access rules are not in the model file. This map shows what each one shows, what people can type into there, and where pay data reaches: what the rules have to cover.</p>';
    h += key([[C.pay, 'carries pay data'], ['#2f6fe0', 'no pay data']]);
    h += x.rows.map(function (r) {
      return '<div class="tlv-row" style="--c:' + (r.pay.length ? C.pay : '#2f6fe0') + '"><div><b>' + esc(r.s.name) + '</b> <small>' + esc(TYPE_LABEL[r.s.type] || r.s.type) + ' · draws on ' + plural(r.reach, 'block') + '</small>' +
        '<p><b>Shows:</b> ' + (r.shows.length ? r.shows.map(function (b) { return esc(b.name); }).join(', ') : 'nothing directly') + '</p>' +
        '<p><b>People can type into:</b> ' + (r.writes.length ? esc(r.writes.join(', ')) : 'nothing (read only)') + '</p>' +
        (r.pay.length ? '<p style="color:#a3175a"><b>Pay data:</b> reaches it from ' + esc(r.pay.slice(0, 3).join(', ')) + (r.pay.length > 3 ? ' and ' + (r.pay.length - 3) + ' more' : '') + '. Limit who opens it, or restrict rows by department.</p>' : '') +
        '</div><button type="button" class="tlv-go" data-tlv-b="' + esc(r.s.id) + '">Show</button></div>';
    }).join('');
    if (x.hidden.length) h += '<div class="tlv-sec">Seen by modellers only · ' + x.hidden.length + '</div><p class="tlv-sub" style="margin-bottom:6px">No board, frame or app draws on these.</p>' + x.hidden.map(function (b) { return chip(b); }).join('');
    if (x.sensRoots.length) h += '<p class="tlv-note"><b>Where pay data starts:</b> ' + x.sensRoots.map(function (b) { return esc(b.name); }).join(', ') + '. Found by name and by list properties (salary, payroll, bonus, benefits, equity).</p>';
    return h;
  }

  /* ---------- 7. Change timeline ---------- */
  var ST = { applied: ['#cfe9d8', 'Applied'], review: ['#fde2b8', 'In review'], draft: ['#e7e9ee', 'Draft'], live: ['#cfe9d8', 'Live'] };
  function vTime(a) {
    var t = a.timeline, ix = a.ix;
    Object.keys(t.touch).forEach(function (n) { var b = ix.byName[n]; if (b) { var k = t.touch[n].length; S.marks[b.id] = { c: k > 1 ? C.clash : C.changed, t: '#fff', b: String(k) }; } });
    if (!t.rows.length) return '<div class="tlv-empty">No build plans in this model yet. Each plan’s changes show here once there are some.</div>';
    var h = '<p class="tlv-head">' + plural(t.rows.length, 'change plan') + ', oldest first.</p><p class="tlv-sub">What each plan creates and changes. The number on a block is how many plans touch it.</p>';
    h += key([[C.made, 'created'], [C.changed, 'changed'], [C.clash, 'changed by more than one plan']]);
    if (t.clash.length) h += '<div class="tlv-note" style="background:#fdebe7;color:#8a2a16"><b>Overlap:</b> ' + t.clash.map(function (c) { return esc(c.name) + ' (' + c.plans.map(function (p) { return esc(p.title); }).join('; ') + ')'; }).join(' · ') + '. Run these plans in order, and re-check the later one after the first is applied.</div>';
    h += '<div class="tlv-tl" style="margin-top:12px">' + t.rows.map(function (r) {
      var s = ST[r.p.status] || ['#e7e9ee', r.p.status || ''];
      var nm = function (n) { var b = ix.byName[n]; return b ? chip(b, '', t.touch[n] && t.touch[n].length > 1 ? '#fbd3ca' : null) : '<span class="tlv-chip" style="cursor:default">' + esc(n) + '</span>'; };
      return '<div class="tlv-row" style="--c:' + (r.p.status === 'applied' ? C.made : r.p.status === 'review' ? C.changed : '#b8bfcc') + '"><div><small>' + esc(r.p.created || r.p.date || '') + '</small><br><b>' + esc(r.p.title) + '</b><span class="tlv-st" style="--c:' + s[0] + '">' + esc(s[1]) + '</span>' +
        (r.made.length ? '<p><b style="color:#1f7a44">Creates</b></p><div>' + r.made.map(function (n) { return '<span class="tlv-chip" style="cursor:default;border-color:#bfe3cc">' + esc(n) + '</span>'; }).join('') + '</div>' : '') +
        (r.changed.length ? '<p><b style="color:#b3611a">Changes</b></p><div>' + r.changed.map(nm).join('') + '</div>' : '') +
        (!r.made.length && !r.changed.length ? '<p>Reads only: ' + esc(r.read.join(', ') || 'nothing yet') + '</p>' : '') +
        '</div>' + (model() && typeof model().openPlan === 'function' ? '<button type="button" class="tlv-go" data-tlv-plan="' + esc(r.p.id) + '">Open</button>' : '') + '</div>';
    }).join('') + '</div>';
    return h;
  }

  /* ---------- events ---------- */
  function onClick(e) {
    var x = e.target.closest('[data-tlv-x],[data-tlv-v],[data-tlv-b],[data-tlv-col],[data-tlv-plan]'); if (!x) return;
    if (x.dataset.tlvV) { setView(x.dataset.tlvV); return; }
    if (x.dataset.tlvCol) { S.dimCol = S.dimCol === x.dataset.tlvCol ? null : x.dataset.tlvCol; render(); return; }
    if (x.dataset.tlvB) { if (S.view === 'blast' && x.classList.contains('tlv-chip')) { runBlast(x.dataset.tlvB); return; } focusBlock(x.dataset.tlvB); return; }
    if (x.dataset.tlvPlan) { try { model().openPlan(x.dataset.tlvPlan); } catch (er) {} close(); return; }
    var a = x.dataset.tlvX;
    if (a === 'close') close();
    else if (a === 'min') { S.small = !S.small; P.classList.toggle('small', S.small); document.documentElement.classList.toggle('tlv-small', S.small); setTimeout(refit, 320); x.setAttribute('aria-expanded', S.small ? 'false' : 'true'); x.textContent = S.small ? 'Views' : 'Map'; }
    else if (a === 'replay') { clearMarks(); setTimeout(paint, 30); }
    else if (a === 'copy-dead') copy(deadText(A()), x);
  }
  function deadText(a) { return '## Dead ends: blocks nothing reads\n\n' + a.dead.map(function (x) { return '- [ ] **' + x.b.name + '** (' + (TYPE_LABEL[x.b.type] || x.b.type) + ', ' + folderName(a.ix, x.b) + '): ' + x.why + ' Fix: ' + x.fix; }).join('\n') + '\n'; }
  function copy(text, btn) {
    var done = function (ok) { var t = btn.textContent; btn.textContent = ok ? 'Copied' : 'Copy failed: select the list instead'; setTimeout(function () { btn.textContent = t; }, 1800); };
    try { navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fallback(text)); }); } catch (e) { done(fallback(text)); }
  }
  function fallback(text) { try { var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); var ok = document.execCommand('copy'); ta.remove(); return ok; } catch (e) { return false; } }

  /* clicks on the map: run the blast radius from the clicked block while that view is open */
  function onMap(e) {
    if (!S.open || !e.target.closest) return;
    var el = e.target.closest('.ent[data-key^="B:"]'); if (!el) return;
    var id = el.getAttribute('data-key').slice(2); if (!A().ix.byId[id]) return;
    if (S.view === 'blast') { e.stopPropagation(); e.preventDefault(); runBlast(id); return; }
    var row = P && P.querySelector('.tlv-row [data-tlv-b="' + cssEsc(id) + '"], .tlv-w [data-tlv-b="' + cssEsc(id) + '"], th.rh [data-tlv-b="' + cssEsc(id) + '"]');
    if (row) { e.stopPropagation(); e.preventDefault(); var r = row.closest('.tlv-row,.tlv-w,tr') || row; r.scrollIntoView({ block: 'center', behavior: 'smooth' }); r.animate && r.animate([{ background: '#fff3c4' }, { background: '' }], { duration: 1400 }); pulse(id); }
  }
  function pulse(id) {
    var el = document.querySelector('.ent[data-key="B:' + cssEsc(id) + '"]'); if (!el) return;
    el.style.setProperty('--tlv-d', '0ms'); var k = el.getAttribute('data-tlv'); el.removeAttribute('data-tlv'); void el.offsetWidth; el.setAttribute('data-tlv', k || 'on');
    if (!k) { el.style.setProperty('--tlv-c', '#f3b921'); setTimeout(function () { if (!S.marks || !S.marks[id]) el.removeAttribute('data-tlv'); }, 1400); }
  }

  /* ---------- mount ---------- */
  function mount() {
    if (S.mounted) return true;
    var m = model(), plans = document.getElementById('plansBtn'), bar = plans ? plans.parentNode : document.getElementById('toolbar'); if (!m || !bar) return false;
    S.mounted = true; css();
    var b = document.createElement('button'); b.type = 'button'; b.className = (plans ? plans.className.replace(/\bplans-btn\b/, '') : 'proc-btn') + ' tlv-btn'; b.id = 'tlvBtn'; b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-expanded', 'false');
    b.title = 'Blast radius, dead ends, dimensions, where numbers enter, weight, access and change timeline';
    b.innerHTML = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="1.8" fill="currentColor"/><circle cx="8" cy="8" r="4.2" fill="none" stroke="currentColor" stroke-width="1.2"/><circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".55"/></svg><span class="tlv-bl">Model views</span>';
    b.addEventListener('click', function () { if (S.open) close(); else open(); });
    if (plans) bar.insertBefore(b, plans); else bar.appendChild(b);
    S.btn = b;
    var vp = document.getElementById('viewport') || document.querySelector('.viewport') || document;
    document.addEventListener('click', onMap, true); void vp;
    return true;
  }
  function tryMount(n) { if (mount() || n > 60) return; setTimeout(function () { tryMount(n + 1); }, 250); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { tryMount(0); }); else tryMount(0);

  window.TLViews = { open: open, close: close, blast: runBlast, analyse: analyse, _state: function () { return S; } };
})();
