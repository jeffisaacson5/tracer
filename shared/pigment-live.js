/* Tracer: "Your model". Point Blockflow or the Formula Explainer at the VIEWER's own Pigment model.

   How it reaches Pigment: the artifact's `mcp` capability calls the viewer's own claude.ai connector named
   in the engagement config ("Pigment" unless set), with the viewer's credentials. Each teammate sees whatever workspace their own connector reaches.
   Read only: the page declares and calls only get_organization_info, get_applications,
   search_metrics_and_lists, get_data_dependency_tree and fetch_metric_data; Blockflow's layers and grids
   (apps/blockflow-layers.js) also read list_roles, list_data_flows, list_scenarios, search_views and fetch_view_data.

   Nothing is saved: every call passes cache:false, nothing goes to the artifact's db, files or localStorage,
   and model content lives in this view's memory only. Every value from Pigment is set as text or escaped.
   With no connector (outside Claude, an outside guest, no Pigment connector, consent declined), the
   built-in sample model stays as it is.

   TLLive.mount({ app: 'blockflow' | 'formula', button: HTMLElement }) wires a "Your model" button. */
(function () {
  'use strict';
  var SERVER = (window.TracerConfig && window.TracerConfig.connector) || 'Pigment'; /* engagement/tracer.config.js, pigment.connector */
  var NOTE = 'Reads your own Pigment connection; nothing is saved.';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  /* ---------- connector ---------- */
  var getMcp = window.TLReads.ready;
  function err(code, msg) { return { code: code, message: msg || '' }; }
  function call(tool, input) { return window.TLReads.call(tool, input); }
  /* what to tell the viewer for each error code; `fix` is the one action that helps */
  function explain(e) {
    var c = e && e.code;
    switch (c) {
      case 'turned_off': return { title: 'This read is turned off', fix: e.message, sample: true };
      case 'not_granted': case 'capability_disabled': case 'capability_removed':
        return { title: 'Your model works when this page is open in Claude', fix: 'Open Tracer on claude.ai while signed in, with the Pigment connector added. The sample model below works anywhere.', sample: true };
      case 'server_not_connected': return { title: 'No connector named “' + SERVER + '” yet', fix: 'Add it in claude.ai under Customize, Connectors, with exactly that name, then reload this page.', sample: true };
      case 'needs_reauth': return { title: 'Your Pigment sign-in has lapsed', fix: 'Reconnect Pigment in claude.ai Settings → Connectors, then try again.', retry: true };
      case 'selection_required': return { title: 'You have more than one Pigment connector', fix: 'Choose which one to use when Claude asks, then try again.', retry: true };
      case 'not_in_manifest': return { title: 'Pigment is turned off for this page', fix: 'You declined or turned off Pigment for Tracer. The sample model still works.', sample: true };
      case 'blocked_by_policy': return { title: 'Your organization blocks this here', fix: 'An admin policy blocks this Pigment tool for you. The sample model still works.', sample: true };
      case 'approval_required': return { title: 'Pigment needs your approval', fix: 'Allow Tracer to read Pigment when Claude asks.', retry: true, approve: true };
      case 'consent_required': return { title: 'Pigment is not allowed for this page yet', fix: 'Try again and allow it when asked.', retry: true };
      case 'server_unavailable': case 'rate_limited': return { title: 'Pigment did not answer', fix: 'It may be busy. Try again in a moment.', retry: true };
      case 'server_not_found': return { title: 'That Pigment connector no longer exists', fix: 'Re-add Pigment in claude.ai Settings → Connectors.', sample: true };
      case 'tool_error': return { title: 'Pigment refused that request', fix: (e.message || '').slice(0, 220) || 'Pick another block, or check that AI data access is on for it.', retry: true };
      default: return { title: 'Something went wrong reaching Pigment', fix: 'Try again. If it keeps happening, the sample model still works.', retry: true };
    }
  }

  /* ---------- reads ---------- */
  var mem = {}; /* this view only */
  async function org() { var p = await call('get_organization_info', {}); return p && (p.organizationName || p.name) || 'your Pigment organization'; }
  async function apps() { var p = await call('get_applications', {}); return ((p && p.applications) || []).filter(function (a) { return a && a.id; }); }
  async function metrics(appId) {
    if (mem['m:' + appId]) return mem['m:' + appId];
    var out = [], page = 1, pages = 1;
    do {
      var p = await call('search_metrics_and_lists', { applicationId: appId, kind: ['Metric'], includeSharedBlocks: false, pageNumber: page });
      pages = Math.min(p && p.totalPages || 1, 8);
      ((p && p.summarizedMetrics) || []).forEach(function (g) { (g.metrics || []).forEach(function (m) { out.push({ id: m.id, name: m.friendlyName || m.name, ai: m.aiVisible !== false }); }); });
      page++;
    } while (page <= pages);
    out.sort(function (a, b) { return a.name.localeCompare(b.name); });
    return (mem['m:' + appId] = out);
  }
  async function details(appId, ids) {
    var got = {}, need = ids.filter(function (id) { return !mem['d:' + id]; });
    for (var i = 0; i < need.length; i += 25) {
      var p = await call('search_metrics_and_lists', { applicationId: appId, blockIdExactMatch: need.slice(i, i + 25), showDetails: true });
      ((p && p.metrics) || []).forEach(function (m) { mem['d:' + m.id] = { id: m.id, kind: 'metric', name: m.friendlyName, type: m.type, dims: (m.dimensions || []).map(function (d) { return d.name; }), formula: m.formula || '', desc: m.description || '', folder: m.folderPath || '', ai: m.aiVisible !== false, input: m.inputSettings, agg: m.defaultAggregatorForNonTemporalDimensions || 'Sum', fmt: m.defaultFormat && m.defaultFormat.numberFormatOptions || {} }; });
      ((p && p.lists) || []).forEach(function (l) { mem['d:' + l.id] = { id: l.id, kind: l.isDimension ? 'dimension' : 'transaction', name: l.friendlyName, dims: [], props: (l.properties || []).map(function (x) { return { name: x.friendlyName, type: x.type, dim: x.referencedDimension && x.referencedDimension.name, formula: x.formula }; }), desc: l.description || '', rows: l.rowCount, folder: l.folderPath || '' }; });
    }
    ids.forEach(function (id) { got[id] = mem['d:' + id]; });
    return got;
  }
  async function tree(appId, id) {
    return call('get_data_dependency_tree', { applicationId: appId, startBlockId: id, direction: 'Sources', maxTraversalDepth: 4 });
  }
  /* fetch_metric_data answers CSV inside a JSON envelope inside text */
  async function data(appId, name, breakdown) {
    var p = await call('fetch_metric_data', { application_id: appId, request: { metric_name: name, breakdown_dimensions: breakdown } });
    var t = p, body = null;
    if (p && typeof p === 'object' && typeof p.content === 'string') t = p.content;
    if (p && typeof p === 'object' && p.header) body = p;
    if (!body && typeof t === 'string') { var k = t.indexOf('{'); if (k >= 0) try { body = JSON.parse(t.slice(k)); } catch (e) {} }
    if (!body || !body.header) throw err('tool_error', 'Pigment sent data in a shape Tracer does not read yet.');
    var head = csv(body.header), rows = (body.rows || []).map(csv), vi = head.indexOf(name);
    if (vi < 0) vi = breakdown.length;
    return { head: head, rows: rows.map(function (r) { return { keys: r.slice(0, breakdown.length), v: num(r[vi]) }; }) };
  }
  function num(s) { var n = parseFloat(s); return isFinite(n) ? n : null; }
  function csv(line) {
    var out = [], cur = '', q = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
      else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur); return out;
  }

  /* ---------- reading a formula ---------- */
  var TIME = /^(day|week|month|quarter|year|half|period|fiscal|date)/i, ALT = /(version|scenario|snapshot)/i;
  function stripComments(f) { return String(f || '').split('\n').filter(function (l) { return !/^\s*\/\//.test(l); }).join('\n'); }
  function modifiers(f) {
    var s = stripComments(f), out = [], depth = 0, start = -1, inQ = false, qch = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (inQ) { if (ch === qch) inQ = false; continue; }
      if (ch === "'" || ch === '"') { inQ = true; qch = ch; continue; }
      if (ch === '[') { if (depth === 0) start = i; depth++; }
      else if (ch === ']' && depth > 0) { depth--; if (depth === 0 && start >= 0) { out.push(s.slice(start, i + 1)); start = -1; } }
    }
    return out.map(function (raw) {
      var inner = raw.slice(1, -1).replace(/\s+/g, ' ').trim();
      var m = /^(BY|ADD|REMOVE|FILTER|SELECT|EXCLUDE|KEEP|TOPARENTLIST|TOSUBSET)\b\s*([A-Z]+(?:\s+ON\s+RANK\([^)]*\))?)?\s*:\s*([\s\S]*)$/.exec(inner);
      if (!m) return { raw: raw, kind: 'FILTER', method: '', args: inner, shorthand: true };
      return { raw: raw, kind: m[1], method: (m[2] || '').trim(), args: m[3].trim() };
    });
  }
  function argNames(args) { /* "'Country'.'Region', 'Month'.'Quarter'" -> ["Region", "Quarter"]; arrow keeps the right side */
    var a = args.indexOf('->') >= 0 ? args.split('->')[1] : args;
    return a.split(',').map(function (x) { var parts = x.trim().split('.').map(function (p) { return p.trim().replace(/^['"]|['"]$/g, ''); }); return parts[parts.length - 1]; }).filter(Boolean);
  }
  function argFrom(args) { return args.split(',').map(function (x) { var p = x.trim().split('.').map(function (q) { return q.trim().replace(/^['"]|['"]$/g, ''); }); return p.length > 1 ? p[p.length - 2] : p[0]; }).filter(Boolean); }
  function say(m) {
    var meth = m.method ? m.method.split(' ')[0] : '', alloc = meth === 'CONSTANT' || meth === 'SPLIT';
    switch (m.kind) {
      case 'BY': return alloc
        ? '<b>Values spread down.</b> Each value moves to the children of ' + esc(argNames(m.args).join(', ')) + (meth === 'SPLIT' ? '; SPLIT divides it evenly, so the total holds.' : '; CONSTANT copies the same value to each child, so the total grows.')
        : '<b>Rows merge.</b> Items that share the same ' + esc(argNames(m.args).join(' and ')) + ' are combined with ' + esc(meth || 'SUM') + '. The old dimension is replaced; the others stay.';
      case 'REMOVE': return '<b>A dimension disappears.</b> ' + esc(m.args) + ' is dropped and its items are combined with ' + esc(meth || 'SUM') + '.';
      case 'ADD': return '<b>A new dimension appears.</b> Every cell gains ' + esc(m.args) + (meth === 'SPLIT' ? '; SPLIT divides each value across its items, so the total holds.' : '; CONSTANT copies the value into every item, so the total multiplies.');
      case 'FILTER': return '<b>Cells drop out.</b> Only cells where ' + esc(m.args) + ' holds keep a value; the rest go blank. The dimensions stay the same.';
      case 'EXCLUDE': return '<b>Cells drop out.</b> Cells where ' + esc(m.args) + ' holds go blank. The dimensions stay the same.';
      case 'SELECT': return /[+-]\s*\d+\s*$/.test(m.args) ? '<b>Values shift in time.</b> Each item reads the value ' + esc(m.args) + ' away; the dimension stays.' : '<b>One slice is picked.</b> Cells where ' + esc(m.args) + ' are kept and that dimension is removed.';
      case 'KEEP': return '<b>Only some dimensions stay.</b> Everything but ' + esc(m.args) + ' is combined with ' + esc(meth || 'SUM') + '.';
      default: return '<b>' + esc(m.kind) + '</b> maps the source onto another list with the same items.';
    }
  }
  /* does this formula only reshape one source, keeping its sum? (then the totals must tie) */
  function sumPreserving(f, mods) {
    var core = stripComments(f).replace(/\[[^\]]*\]/g, '').trim();
    if (!/^'[^']+'(\.'[^']+')?$/.test(core) && !/^'[^']+'\.[A-Za-z ]+$/.test(core)) return false;
    return mods.length > 0 && mods.every(function (m) { var meth = (m.method || 'SUM').split(' ')[0]; return (m.kind === 'BY' || m.kind === 'REMOVE' || m.kind === 'KEEP') && meth === 'SUM' || m.kind === 'ADD' && meth === 'SPLIT' || m.kind === 'BY' && meth === 'SPLIT'; });
  }
  function refs(f) { var out = [], re = /'([^']+)'/g, m, s = stripComments(f); while ((m = re.exec(s))) if (out.indexOf(m[1]) < 0) out.push(m[1]); return out; }

  /* ---------- building a table for the walk ---------- */
  function pickDims(dims, prefer) {
    var nonTime = dims.filter(function (d) { return !TIME.test(d); }), time = dims.filter(function (d) { return TIME.test(d); });
    var row = prefer && dims.indexOf(prefer) >= 0 ? prefer : nonTime.filter(function (d) { return !ALT.test(d); })[0] || nonTime[0] || null;
    var col = time[0] || dims.filter(function (d) { return d !== row && ALT.test(d); })[0] || dims.filter(function (d) { return d !== row; })[0] || null;
    return { row: row, col: col };
  }
  async function table(appId, b, prefer) {
    if (b.kind !== 'metric' || !b.ai || !/Decimal|Integer/.test(b.type || '')) return null;
    var pd = pickDims(b.dims, prefer), bd = [pd.row, pd.col].filter(Boolean), d;
    try { d = await data(appId, b.name, bd); }
    catch (e) { if (bd.length > 1) { bd = [pd.row]; pd.col = null; d = await data(appId, b.name, bd); } else throw e; }
    var total = 0, byRow = {}, colSet = [], cells = {};
    d.rows.forEach(function (r) {
      if (r.v == null) return; total += r.v;
      var rk = pd.row ? r.keys[0] : 'All', ck = pd.col ? r.keys[pd.row ? 1 : 0] : 'Value';
      byRow[rk] = (byRow[rk] || 0) + Math.abs(r.v);
      if (colSet.indexOf(ck) < 0) colSet.push(ck);
      cells[rk + '\u0001' + ck] = (cells[rk + '\u0001' + ck] || 0) + r.v;
    });
    var rows = Object.keys(byRow).sort(function (a, c) { return byRow[c] - byRow[a]; });
    return { dims: pd, total: total, rows: rows, cols: colSet, cells: cells, nRows: rows.length, nCols: colSet.length, agg: b.agg };
  }
  function scaleFor(maxAbs, f) {
    var pre = (f && f.prefix) || '', suf = (f && f.suffix) || '';
    if (maxAbs >= 1e9) return { pre: pre, suf: 'B' + suf, dp: 1, scale: 1e9 };
    if (maxAbs >= 1e6) return { pre: pre, suf: 'M' + suf, dp: 1, scale: 1e6 };
    if (maxAbs >= 1e4) return { pre: pre, suf: 'k' + suf, dp: 0, scale: 1e3 };
    return { pre: pre, suf: suf, dp: (f && f.numFractionDigits) || 0 };
  }
  /* turn a fetched table into a walk view: top rows, latest columns, the hero row in the accent */
  function view(t, heroRow, opts) {
    opts = opts || {};
    var R = t.rows.slice(0, 6); if (heroRow && t.rows.indexOf(heroRow) >= 0 && R.indexOf(heroRow) < 0) R[R.length - 1] = heroRow;
    var C = t.cols.length > 6 ? t.cols.slice(t.cols.length - 6) : t.cols, hr = R.indexOf(heroRow), hc = C.length - 1;
    var mx = 0; R.forEach(function (r) { C.forEach(function (c) { var v = t.cells[r + '\u0001' + c]; if (v != null) mx = Math.max(mx, Math.abs(v)); }); });
    var f = scaleFor(Math.max(mx, Math.abs(t.total) / 50), opts.fmt), cells = [];
    R.forEach(function (r, ri) { C.forEach(function (c, ci) { var v = t.cells[r + '\u0001' + c]; cells.push({ key: r + '|' + c, r: ri, c: ci, v: v == null ? null : v, fmt: f, blank: v == null, hero: ri === hr && ci === hc, herorow: ri === hr }); }); });
    var hv = hr >= 0 ? t.cells[R[hr] + '\u0001' + C[hc]] : null, tf = scaleFor(Math.abs(t.total), opts.fmt);
    return {
      rowHead: t.dims.row || '', colHead: t.dims.col || '', rows: R.map(function (r) { return { key: r, label: r, hero: r === heroRow }; }), cols: C.map(function (c) { return { key: c, label: c }; }),
      cells: cells, colMax: 110, shape: [Math.min(t.nRows, 7), Math.min(Math.max(t.nCols, 1), 7)], shapeHero: [hr, Math.min(hc, 6)],
      total: t.total, fmt: tf, totalLabel: opts.totalLabel || ('Sum of every cell' + (t.nRows > R.length || t.nCols > C.length ? ' (the grid shows ' + R.length + ' of ' + t.nRows + ' ' + (t.dims.row || 'rows') + (t.nCols > C.length ? ', last ' + C.length + ' of ' + t.nCols + ' ' + t.dims.col : '') + ')' : '')),
      heroWho: hr >= 0 ? R[hr] + (C[hc] && C[hc] !== 'Value' ? ', ' + C[hc] : '') : '', heroVal: hv == null ? null : TLWalk.fmt(hv, f)
    };
  }
  function textView(lines, head) { /* a block with no numbers to show (a transaction list, a text metric) */
    return { rowHead: head || '', colHead: '', rows: lines.map(function (l, i) { return { key: 'p' + i, label: l[0] }; }), cols: [{ key: 'v', label: '' }], cells: lines.map(function (l, i) { return { key: 'p' + i, r: i, c: 0, text: l[1], txt: true }; }), colMax: 220, rowW: 170, shape: [Math.min(lines.length, 7), 1], total: null, totalLabel: 'No numbers to add up here' };
  }
  function dimsLabel(b) { return b.kind === 'metric' ? (b.dims.length ? b.dims.join(' × ') : 'No dimensions') + (b.type ? ' · ' + b.type : '') : b.kind === 'transaction' ? 'Transaction list' + (b.rows ? ' · ' + b.rows.toLocaleString('en-US') + ' rows' : '') : 'List'; }
  function alignFor(from, to) {
    var out = [];
    from.forEach(function (d) { out.push(to.indexOf(d) >= 0 ? { from: d, to: d, how: 'lines up' } : { from: d, to: null, how: 'combined away' }); });
    to.forEach(function (d) { if (from.indexOf(d) < 0) out.push({ from: null, to: d, how: 'new here' }); });
    return out;
  }

  /* ---------- the panel ---------- */
  var CSS = '.tll{position:fixed;inset:0;z-index:2147483000;background:rgba(31,30,29,.36);display:flex;align-items:flex-start;justify-content:center;padding:4vh 14px;overflow:auto;font:14.5px/1.5 Inter,system-ui,-apple-system,"Segoe UI",sans-serif;color:#1F1E1D}\
.tll[hidden]{display:none}\
.tll-box{width:min(980px,100%);background:#FBF8F3;border:1px solid #DCD4C5;border-radius:16px;box-shadow:0 20px 60px -20px rgba(61,48,32,.45);overflow:hidden}\
.tll-top{display:flex;align-items:center;gap:12px;padding:14px 18px;border-bottom:1px solid #E9E2D6;background:#FDFBF7}\
.tll-top h2{margin:0;font-size:19px;font-weight:750;letter-spacing:-.01em}.tll-top .sp{flex:1}\
.tll-btn{font:inherit;font-size:13.5px;font-weight:600;border:1px solid #DCD4C5;background:#fff;color:#1F1E1D;border-radius:9px;padding:7px 12px;cursor:pointer;min-height:36px}\
.tll-btn:hover{border-color:#B04F2B}.tll-btn.pri{background:#B04F2B;border-color:#B04F2B;color:#fff}.tll-btn:disabled{opacity:.45;cursor:default}\
.tll-btn:focus-visible,.tll select:focus-visible,.tll input:focus-visible,.tll-list button:focus-visible{outline:2px solid #B04F2B;outline-offset:2px}\
.tll-body{padding:16px 18px 18px;display:flex;flex-direction:column;gap:14px}\
.tll-conn{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13.5px;color:#655F55}\
.tll-conn b{color:#1F1E1D}.tll-dot{width:9px;height:9px;border-radius:50%;background:#C9C1B3}.tll-dot.on{background:#3F8F6B}.tll-dot.bad{background:#C0533A}\
.tll-note{font-size:12.5px;color:#857E72;display:flex;align-items:center;gap:6px}\
.tll-note svg{width:14px;height:14px;flex:none}\
.tll-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr);gap:12px}\
.tll label{display:flex;flex-direction:column;gap:4px;font-size:12.5px;font-weight:650;color:#655F55}\
.tll select,.tll input{font:inherit;font-size:14.5px;height:40px;border:1px solid #DCD4C5;border-radius:9px;background:#fff;padding:0 10px;color:#1F1E1D;width:100%}\
.tll-list{max-height:200px;overflow:auto;border:1px solid #E9E2D6;border-radius:10px;background:#fff}\
.tll-list button{all:unset;box-sizing:border-box;display:flex;justify-content:space-between;gap:10px;width:100%;padding:7px 12px;border-top:1px solid #F1ECE3;cursor:pointer;font-size:13.5px}\
.tll-list button:first-child{border-top:0}.tll-list button:hover,.tll-list button[aria-pressed=true]{background:#FBF1EA}\
.tll-list button[aria-pressed=true]{box-shadow:inset 3px 0 0 #B04F2B;font-weight:650}.tll-list small{color:#857E72}\
.tll-msg{border:1px solid #EAD3C5;background:#FBF1EA;border-radius:12px;padding:12px 14px}\
.tll-msg b{display:block;font-size:15px;margin-bottom:2px}.tll-msg p{margin:0 0 8px;color:#3D3A35}\
.tll-flow{border:1px solid #E9E2D6;border-radius:12px;background:#FDFBF7 linear-gradient(#EFE8DC 1px,transparent 1px) 0 0/100% 22px;overflow:auto}\
.tll-flow svg{display:block}.tll-flow .n{cursor:pointer}.tll-flow .n:hover rect{stroke:#B04F2B}\
.tll-fx{margin:0;padding:10px 12px;background:#F3EEE5;border-radius:10px;font:13px/1.55 "JetBrains Mono","Roboto Mono",ui-monospace,Menlo,monospace;white-space:pre-wrap;overflow-wrap:anywhere;max-height:180px;overflow:auto}\
.tll-go{display:flex;gap:10px;align-items:center;flex-wrap:wrap}\
.tll-busy{color:#655F55;font-size:13.5px;display:flex;align-items:center;gap:8px}\
.tll-busy i{width:14px;height:14px;border:2px solid #E3DBCD;border-top-color:#B04F2B;border-radius:50%;animation:tllspin .8s linear infinite}\
@keyframes tllspin{to{transform:rotate(360deg)}}\
@media (max-width:640px){.tll{padding:0}.tll-box{border-radius:0;min-height:100%}.tll-row{grid-template-columns:minmax(0,1fr)}.tll-top{padding:12px}.tll-body{padding:12px}}\
@media (prefers-reduced-motion:reduce){.tll-busy i{animation:none}}';
  var LOCK = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>';

  function mount(opt) {
    if (!document.getElementById('tll-css')) { var st = document.createElement('style'); st.id = 'tll-css'; st.textContent = CSS; document.head.appendChild(st); }
    var isBF = opt.app === 'blockflow';
    var S = { org: null, apps: [], appId: null, list: [], q: '', pick: null, walk: null, busy: false, tree: null };
    var root = document.createElement('div'); root.className = 'tll'; root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Use your own Pigment model');
    root.innerHTML = '<div class="tll-box"><div class="tll-top"><h2>' + (isBF ? 'Follow a block in your own model' : 'Walk a formula from your own model') + '</h2><span class="sp"></span><button type="button" class="tll-btn" data-a="close">Back to the sample</button></div><div class="tll-body"></div></div>';
    document.body.appendChild(root);
    var body = root.querySelector('.tll-body');
    root.addEventListener('click', function (e) { if (e.target === root) close(); });
    root.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); close(); } });

    function close() { root.hidden = true; if (opt.button) opt.button.focus(); }
    function busy(t) { return '<div class="tll-busy"><i aria-hidden="true"></i>' + esc(t) + '</div>'; }
    function note() { return '<div class="tll-note">' + LOCK + esc(NOTE) + '</div>'; }
    function conn() { return '<div class="tll-conn"><span class="tll-dot on"></span>Connected to: <b></b></div>'; }
    function fail(e, where) {
      var x = explain(e);
      if (e && /needs_reauth|server_not_connected|blocked_by_policy|not_in_manifest|selection_required|approval_required/.test(e.code || '')) { S.apps = []; S.list = []; S.pick = null; S.tree = null; mem = {}; } /* authz denial: drop what we showed */
      var box = document.createElement('div'); box.className = 'tll-msg';
      box.innerHTML = '<b></b><p></p><div class="tll-go"></div>';
      box.querySelector('b').textContent = x.title; box.querySelector('p').textContent = x.fix;
      var go = box.querySelector('.tll-go');
      if (x.retry) { var r = document.createElement('button'); r.type = 'button'; r.className = 'tll-btn pri'; r.textContent = x.approve ? 'Ask again' : 'Try again'; r.addEventListener('click', where || start); go.appendChild(r); }
      var s = document.createElement('button'); s.type = 'button'; s.className = 'tll-btn'; s.textContent = 'Use the sample model'; s.addEventListener('click', close); go.appendChild(s);
      return box;
    }

    async function start() {
      root.hidden = false;
      body.innerHTML = busy('Checking for your Pigment connection…') + note();
      var m = await getMcp();
      if (!m) { body.innerHTML = ''; body.appendChild(fail({ code: 'not_granted' })); body.insertAdjacentHTML('beforeend', note()); return; }
      try {
        var r = await Promise.all([org(), apps()]);
        S.org = r[0]; S.apps = r[1];
        if (!S.appId || !S.apps.some(function (a) { return a.id === S.appId; })) S.appId = S.apps[0] && S.apps[0].id;
        drawPicker();
        if (S.appId) loadList();
      } catch (e) { body.innerHTML = ''; body.appendChild(fail(e)); body.insertAdjacentHTML('beforeend', note()); }
    }
    function drawPicker() {
      body.innerHTML = conn() +
        '<div class="tll-row"><label>Application<select data-f="app"></select></label><label>' + (isBF ? 'Block to follow' : 'Metric whose formula to walk') + '<input type="search" data-f="q" placeholder="Search by name" autocomplete="off"></label></div>' +
        '<div class="tll-list" role="listbox" aria-label="Metrics"></div><div class="tll-detail"></div>' + note();
      body.querySelector('.tll-conn b').textContent = S.org;
      var sel = body.querySelector('[data-f=app]');
      S.apps.forEach(function (a) { var o = document.createElement('option'); o.value = a.id; o.textContent = a.name + (a.type && a.type !== 'UserApplication' ? ' (' + a.type + ')' : ''); if (a.id === S.appId) o.selected = true; sel.appendChild(o); });
      if (!S.apps.length) { var o = document.createElement('option'); o.textContent = 'No applications you can open'; sel.appendChild(o); sel.disabled = true; }
      sel.addEventListener('change', function () { S.appId = sel.value; S.pick = null; S.q = ''; body.querySelector('[data-f=q]').value = ''; loadList(); });
      var q = body.querySelector('[data-f=q]'); q.value = S.q;
      q.addEventListener('input', function () { S.q = q.value; drawList(); });
    }
    async function loadList() {
      var L = body.querySelector('.tll-list'); L.innerHTML = busy('Reading the metrics in this application…');
      body.querySelector('.tll-detail').innerHTML = '';
      try { S.list = await metrics(S.appId); drawList(); if (S.pick) choose(S.pick); }
      catch (e) { L.innerHTML = ''; L.appendChild(fail(e, loadList)); }
    }
    function drawList() {
      var L = body.querySelector('.tll-list'); if (!L) return; L.innerHTML = '';
      var q = S.q.trim().toLowerCase(), shown = S.list.filter(function (m) { return !q || m.name.toLowerCase().indexOf(q) >= 0; }).slice(0, 200);
      if (!shown.length) { L.innerHTML = '<div style="padding:10px 12px;color:#857E72">No metrics match.</div>'; return; }
      shown.forEach(function (m) {
        var b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'option'); b.setAttribute('aria-pressed', String(S.pick === m.id));
        var n = document.createElement('span'); n.textContent = m.name; b.appendChild(n);
        if (!m.ai) { var sm = document.createElement('small'); sm.textContent = 'AI data access off'; b.appendChild(sm); }
        b.addEventListener('click', function () { choose(m.id); });
        L.appendChild(b);
      });
    }
    async function choose(id) {
      S.pick = id; drawList();
      var D = body.querySelector('.tll-detail'); D.innerHTML = busy(isBF ? 'Tracing where this block gets its data…' : 'Reading the formula…');
      try {
        var t = isBF ? await tree(S.appId, id) : null;
        var ids = [id]; if (t) walkTree(t, function (n) { if (ids.indexOf(n.id) < 0) ids.push(n.id); });
        var det = await details(S.appId, ids);
        if (S.pick !== id) return;
        S.tree = t;
        D.innerHTML = '';
        var b = det[id];
        if (!b) { D.appendChild(fail({ code: 'tool_error', message: 'Pigment did not return this block. It may be hidden from AI data access.' }, function () { choose(id); })); return; }
        if (isBF) D.appendChild(flow(t, det));
        else {
          var pre = document.createElement('pre'); pre.className = 'tll-fx'; pre.textContent = b.formula || '(This metric has no formula: its values are typed in or imported.)'; D.appendChild(pre);
        }
        var go = document.createElement('div'); go.className = 'tll-go';
        var w = document.createElement('button'); w.type = 'button'; w.className = 'tll-btn pri'; w.textContent = isBF ? 'Follow the number through these blocks' : 'Walk this formula step by step';
        var can = isBF || (b.formula && modifiers(b.formula).length) || (b.formula && refs(b.formula).length);
        if (!can) { w.disabled = true; w.textContent = 'Nothing to walk: no formula'; }
        if (b.kind === 'metric' && !b.ai) { var s = document.createElement('span'); s.className = 'tll-note'; s.textContent = 'AI data access is off for this metric, so the walk shows structure only, no numbers.'; go.appendChild(s); }
        w.addEventListener('click', function () { buildWalk(id, det); });
        go.insertBefore(w, go.firstChild); D.appendChild(go);
      } catch (e) { D.innerHTML = ''; D.appendChild(fail(e, function () { choose(id); })); }
    }
    function walkTree(n, fn, depth, seen) { depth = depth || 0; seen = seen || {}; fn(n, depth); (n.dependencies || []).forEach(function (c) { var k = n.id + '>' + c.id; if (seen[k]) return; seen[k] = 1; walkTree(c, fn, depth + 1, seen); }); }
    /* the real dependency flow: sources on the left, the chosen block on the right */
    function flow(t, det) {
      var depth = {}, edges = [], maxD = 0;
      walkTree(t, function (n, d) { depth[n.id] = Math.max(depth[n.id] || 0, d); maxD = Math.max(maxD, depth[n.id]); (n.dependencies || []).forEach(function (c) { edges.push([c.id, n.id]); }); });
      var cols = {}; Object.keys(depth).forEach(function (id) { var c = maxD - depth[id]; (cols[c] = cols[c] || []).push(id); });
      var NW = 190, NH = 44, GX = 56, GY = 14, pos = {}, H = 0;
      Object.keys(cols).forEach(function (c) { cols[c].forEach(function (id, i) { pos[id] = { x: 14 + c * (NW + GX), y: 14 + i * (NH + GY) }; H = Math.max(H, pos[id].y + NH + 14); }); });
      var W = 14 + (maxD + 1) * (NW + GX) - GX + 14;
      var COL = { metric: '#7A45D1', transaction: '#3F8F6B', dimension: '#3B78C4' };
      var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;min-width:' + Math.round(W * 0.74) + 'px;max-width:' + W + 'px;height:auto" role="img" aria-label="Where this block gets its data">';
      var seenE = {};
      edges.forEach(function (e) { var k = e.join('>'); if (seenE[k]) return; seenE[k] = 1; var a = pos[e[0]], b = pos[e[1]]; if (!a || !b) return; var x1 = a.x + NW, y1 = a.y + NH / 2, x2 = b.x, y2 = b.y + NH / 2, mx = (x1 + x2) / 2; svg += '<path d="M' + x1 + ' ' + y1 + 'C' + mx + ' ' + y1 + ' ' + mx + ' ' + y2 + ' ' + x2 + ' ' + y2 + '" fill="none" stroke="rgba(31,30,29,.32)" stroke-width="1.3"/>'; });
      Object.keys(pos).forEach(function (id) {
        var p = pos[id], b = det[id] || {}, k = b.kind || 'metric', root = id === t.id, name = b.name || '?';
        var short = name.length > 26 ? name.slice(0, 25) + '…' : name;
        svg += '<g class="n" data-id="' + esc(id) + '" tabindex="0" role="button" aria-label="' + esc(name) + '"><title>' + esc(name) + '</title><rect x="' + p.x + '" y="' + p.y + '" width="' + NW + '" height="' + NH + '" rx="9" fill="' + (root ? '#FBF1EA' : '#fff') + '" stroke="' + (root ? '#B04F2B' : '#DCD4C5') + '" stroke-width="' + (root ? 1.8 : 1) + '"/>' +
          '<rect x="' + (p.x + 9) + '" y="' + (p.y + 10) + '" width="8" height="8" rx="2" fill="' + (COL[k] || '#857E72') + '"/>' +
          '<text x="' + (p.x + 23) + '" y="' + (p.y + 19) + '" font-size="12.5" font-weight="650" fill="#1F1E1D" font-family="Inter,system-ui,sans-serif">' + esc(short) + '</text>' +
          '<text x="' + (p.x + 23) + '" y="' + (p.y + 34) + '" font-size="11" fill="#857E72" font-family="Inter,system-ui,sans-serif">' + esc(k === 'transaction' ? 'Transaction list' : (b.dims || []).slice(0, 3).join(' × ') || 'Metric') + '</text></g>';
      });
      svg += '</svg>';
      var box = document.createElement('div'); box.className = 'tll-flow'; box.innerHTML = svg;
      var open = function (e) { var g = e.target.closest('.n'); if (!g) return; buildWalk(t.id, det, g.getAttribute('data-id')); };
      requestAnimationFrame(function () { box.scrollLeft = box.scrollWidth; });
      box.addEventListener('click', open);
      box.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(e); } });
      return box;
    }
    /* order the lineage from sources to the chosen block, at most 8 sheets */
    function lineage(t) {
      var order = [], seen = {};
      (function post(n) { (n.dependencies || []).forEach(post); if (!seen[n.id]) { seen[n.id] = 1; order.push(n.id); } })(t);
      if (order.length > 8) { var keep = {}, q = [t], k = 0; while (q.length && k < 8) { var n = q.shift(); if (!keep[n.id]) { keep[n.id] = 1; k++; } (n.dependencies || []).forEach(function (c) { q.push(c); }); } order = order.filter(function (id) { return keep[id]; }); }
      return order;
    }

    async function buildWalk(rootId, det, startAt) {
      var D = body.querySelector('.tll-detail'), keepHTML = D.innerHTML;
      var msg = document.createElement('div'); msg.innerHTML = busy('Fetching the numbers for each sheet…'); D.appendChild(msg);
      try {
        var steps = isBF ? await lineageSteps(rootId, det) : await formulaSteps(det[rootId]);
        if (S.walk) S.walk.destroy();
        S.walk = TLWalk.create({
          title: isBF ? 'Follow the number: ' + det[rootId].name : 'Walk the formula: ' + det[rootId].name,
          sub: S.org + ' · read live from your Pigment connection, nothing saved', storeKey: 'live', ephemeral: true,
          steps: steps, note: NOTE + ' Numbers are summed over every dimension not shown.',
          onClose: function () { root.hidden = false; }
        });
        root.hidden = true; msg.remove();
        var at = 0; if (startAt) steps.forEach(function (s, i) { if (s.block.id === startAt) at = i; });
        S.walk.open(at);
      } catch (e) { msg.remove(); D.appendChild(fail(e, function () { buildWalk(rootId, det, startAt); })); }
    }
    function heroDim(blocks) {
      var count = {}; blocks.forEach(function (b) { (b.dims || []).forEach(function (d) { if (!TIME.test(d) && !ALT.test(d)) count[d] = (count[d] || 0) + 1; }); });
      return Object.keys(count).sort(function (a, b) { return count[b] - count[a]; })[0] || null;
    }
    async function lineageSteps(rootId, det) {
      var ids = lineage(S.tree), blocks = ids.map(function (id) { return det[id]; }).filter(Boolean), hd = heroDim(blocks);
      var tabs = {};
      for (var i = 0; i < blocks.length; i++) { try { tabs[blocks[i].id] = await table(S.appId, blocks[i], hd); } catch (e) { if (/needs_reauth|server_not_connected|blocked_by_policy|not_in_manifest|selection_required|approval_required|not_granted/.test(e.code || '')) throw e; tabs[blocks[i].id] = null; } }
      var last = tabs[rootId], heroRow = last && last.dims.row === hd ? last.rows[0] : null;
      if (!heroRow) blocks.forEach(function (b) { var t = tabs[b.id]; if (!heroRow && t && t.dims.row === hd) heroRow = t.rows[0]; });
      var prev = null;
      return blocks.map(function (b) {
        var t = tabs[b.id], mods = modifiers(b.formula), from = prev, srcNames = refs(b.formula);
        var feeds = from && srcNames.indexOf(from.b.name) >= 0;
        var st = {
          block: { id: b.id, name: b.name, type: b.kind === 'transaction' ? 'transaction' : 'metric' }, short: b.name,
          dims: dimsLabel(b), formula: b.formula || '', mod: mods[0] ? mods[0].raw : '',
          say: (b.kind === 'transaction' ? '<b>Start at the source.</b> ' + esc(b.desc || 'Rows land here from an import.') :
            (mods[0] ? say(mods[0]) + ' ' : b.formula ? '<b>A calculation.</b> ' : '<b>An input.</b> Values are typed in or imported, not calculated. ') + esc((b.desc || '').split('. ')[0] || '')),
          align: from && from.b.kind === 'metric' && b.kind === 'metric' ? alignFor(from.b.dims, b.dims) : [],
          view: (function (b, t, from, feeds, mods) {
            return function () {
              if (b.kind === 'transaction') return textView(b.props.slice(0, 7).map(function (p) { return [p.name, p.dim ? 'points to ' + p.dim : p.type]; }), 'Column');
              if (!t) return textView([['Numbers', b.ai ? 'Not a number metric, or Pigment would not return its data' : 'AI data access is off for this metric'], ['Dimensions', b.dims.join(' × ') || 'none']], 'About');
              var v = view(t, heroRow, { fmt: b.fmt });
              if (feeds && from.t && sumPreserving(b.formula, mods) && t.agg === 'Sum') v.tie = { from: from.t.total, fromLabel: 'Total of ' + from.b.name, lines: [] };
              return v;
            };
          })(b, t, from, feeds, mods)
        };
        prev = { b: b, t: t };
        return st;
      });
    }
    async function formulaSteps(b) {
      var mods = modifiers(b.formula), names = refs(b.formula), srcMeta = null;
      var byName = {}; S.list.forEach(function (m) { byName[m.name] = m.id; });
      var srcIds = names.map(function (n) { return byName[n]; }).filter(Boolean);
      var det = srcIds.length ? await details(S.appId, srcIds.slice(0, 3)) : {};
      srcMeta = srcIds.length ? det[srcIds[0]] : null;
      var hd = heroDim([b].concat(srcMeta ? [srcMeta] : []));
      var tRes = null, tSrc = null;
      try { tRes = await table(S.appId, b, hd); } catch (e) { if (/needs_reauth|server_not_connected|blocked_by_policy|not_in_manifest|selection_required|approval_required|not_granted/.test(e.code || '')) throw e; }
      if (srcMeta) try { tSrc = await table(S.appId, srcMeta, tRes ? tRes.dims.row : hd); } catch (e) { if (/needs_reauth|server_not_connected|blocked_by_policy|not_in_manifest|selection_required|approval_required|not_granted/.test(e.code || '')) throw e; }
      var heroRow = tRes && tRes.rows[0] || tSrc && tSrc.rows[0] || null;
      var srcDims = srcMeta ? srcMeta.dims.slice() : [];
      var steps = [];
      steps.push({
        block: { name: srcMeta ? srcMeta.name : names[0] || 'The source', type: 'metric' }, short: 'The source',
        dims: srcMeta ? dimsLabel(srcMeta) : 'A list or a property', formula: b.formula, mod: names[0] ? "'" + names[0] + "'" : '',
        say: '<b>Meet the source.</b> ' + (srcMeta ? 'The formula starts from ' + esc(srcMeta.name) + ', shaped ' + esc(srcMeta.dims.join(' × ') || 'with no dimensions') + '. The target is shaped ' + esc(b.dims.join(' × ') || 'with no dimensions') + ', so the modifiers have to line the two up.' : 'The formula starts from ' + esc(names[0] || 'a list') + '. Tracer can show numbers only for metrics.'),
        align: srcMeta ? alignFor(srcMeta.dims, b.dims) : [],
        view: function () { return tSrc ? view(tSrc, heroRow, { fmt: srcMeta.fmt }) : textView([['Starts from', names[0] || '—'], ['Then', mods.length + ' modifier' + (mods.length === 1 ? '' : 's')]], 'About'); }
      });
      var dimsNow = srcDims.slice();
      mods.forEach(function (m, i) {
        var before = dimsNow.slice(), meth = (m.method || '').split(' ')[0];
        if (m.kind === 'REMOVE') dimsNow = dimsNow.filter(function (d) { return argNames(m.args).indexOf(d) < 0; });
        else if (m.kind === 'BY' && meth !== 'CONSTANT' && meth !== 'SPLIT') { var fr = argFrom(m.args), to = argNames(m.args); dimsNow = dimsNow.filter(function (d) { return fr.indexOf(d) < 0 && to.indexOf(d) < 0; }).concat(to.filter(function (d) { return dimsNow.indexOf(d) < 0 || true; })); dimsNow = dimsNow.filter(function (d, k) { return dimsNow.indexOf(d) === k; }); }
        else if (m.kind === 'ADD' || (m.kind === 'BY' && (meth === 'CONSTANT' || meth === 'SPLIT'))) argNames(m.args).forEach(function (d) { if (dimsNow.indexOf(d) < 0) dimsNow.push(d); });
        else if (m.kind === 'KEEP') dimsNow = argNames(m.args);
        var after = dimsNow.slice(), lastOne = i === mods.length - 1;
        steps.push({
          block: { name: m.kind + (m.method ? ' ' + m.method : ''), type: 'metric' }, short: m.kind + (meth ? ' ' + meth : ''),
          dims: (after.join(' × ') || 'No dimensions') + (srcMeta ? '' : ' (estimated from the formula)'), formula: b.formula, mod: m.raw,
          say: say(m) + (lastOne ? '' : ' <span style="color:#857E72">Pigment works this step out in memory; the grid shows the source until the result.</span>'),
          align: alignFor(before, after),
          view: function () { return lastOne && tRes ? view(tRes, heroRow, { fmt: b.fmt }) : tSrc ? view(tSrc, heroRow, { fmt: srcMeta.fmt }) : textView([['Modifier', m.raw]], 'About'); }
        });
      });
      steps.push({
        block: { id: b.id, name: b.name, type: 'metric' }, short: 'The result', dims: dimsLabel(b), formula: b.formula, mod: '',
        say: '<b>The result.</b> ' + esc(b.name) + ' holds ' + esc(b.dims.join(' × ') || 'one number') + '. ' + (tSrc && tRes && sumPreserving(b.formula, mods) ? 'Only SUM reshaping happened, so its total must equal the source total. The tie-out checks it on your real data.' : 'This formula changes the numbers as well as the shape, so the totals are not expected to match.'),
        align: srcMeta ? alignFor(srcMeta.dims, b.dims) : [],
        view: function () {
          if (!tRes) return textView([['Numbers', b.ai ? 'Pigment would not return this metric’s data' : 'AI data access is off for this metric']], 'About');
          var v = view(tRes, heroRow, { fmt: b.fmt });
          if (tSrc && sumPreserving(b.formula, mods) && tRes.agg === 'Sum') v.tie = { from: tSrc.total, fromLabel: 'Total of the source', lines: [] };
          return v;
        }
      });
      return steps;
    }

    if (opt.button) opt.button.addEventListener('click', start);
    return { open: start, close: close };
  }

  window.TLLive = { mount: mount, read: call, apps: apps, explain: explain, csv: csv, _test: { modifiers: modifiers, sumPreserving: sumPreserving, csv: csv, argNames: argNames, refs: refs } };
})();
