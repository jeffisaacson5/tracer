/* Blockflow layers: what surrounds the formulas, drawn on the same block map.
   Five layers: User stories, Actions and flows, Access rights, Settings, Owners. Plus a grid view for any metric, list,
   table, board or frame, and a change list: edits drafted here are text to hand to Claude Code or to a modeler.
   Nothing here writes to Pigment.
   Data: window.BF_LAYERS_SAMPLE (blockflow-layers-data.js) for the sample model. With a project open, the layers come from
   the project file's "layers" key, and what is missing is read from the blocks (inputs, imports, requirements) or left empty.
   Marks sit in data-bfl attributes on the map's .ent elements, because Blockflow resets their classes on every render.
   API: window.BFLayers = { open(layer, itemId?), close(), grid(blockId), inspector(block), changes() } */
(function () {
  'use strict';
  if (window.BFLayers) return;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var LAYERS = [['stories', 'User stories'], ['flows', 'Actions and flows'], ['access', 'Access rights'], ['settings', 'Settings'], ['owners', 'Owners']];
  var EXT = { source: 1, wtable: 1, analysis: 1, app: 1 };
  var RM = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var S = { open: false, layer: 'stories', pick: {}, pins: {}, block: null, step: -1, playing: false, marks: {}, role: null, drafts: [], G: null };
  var P = null, X = null, D = null, bf = null, byId = {}, users = {}, playT = 0, lastFocus = null;
  var plural = function (n, w, p) { return n + ' ' + (n === 1 ? w : (p || w + 's')); };
  var q = function (s, r) { return (r || document).querySelector(s); };
  var cssId = function (s) { return String(s).replace(/["\\]/g, '\\$&'); };
  var name = function (id) { return byId[id] ? byId[id].name : id; };
  var initials = function (n) { return String(n).split(/\s+/).map(function (w) { return w[0] || ''; }).join('').slice(0, 2).toUpperCase(); };

  /* ================= data ================= */
  function load() {
    bf = window.__blockflow; if (!bf) return false;
    byId = {}; users = {};
    bf.BLOCKS.forEach(function (b) { byId[b.id] = b; });
    bf.BLOCKS.forEach(function (b) { (b.deps || []).forEach(function (d) { (users[d] = users[d] || []).push(b.id); }); });
    var pj = window.__TLPJ;
    D = pj ? fromProject(pj) : window.BF_LAYERS_SAMPLE;
    if (!D) return false;
    if (!pj) { bf.LAYERS = {}; ['people', 'owners', 'stories', 'flows', 'roles', 'rules', 'settings'].forEach(function (k) { bf.LAYERS[k] = D[k]; }); } /* so "Export the sample" shows the shape */
    S.role = D.roles[0] ? D.roles[0].id : null;
    if (!pj) try { S.drafts = JSON.parse(localStorage.getItem('bf-drafts:v1') || '[]').filter(function (d) { return d && d.id && d.text; }); } catch (e) { S.drafts = []; }
    return true;
  }
  function list(v) { return Array.isArray(v) ? v.filter(function (x) { return x && typeof x === 'object'; }) : []; }
  function known(v) { return (Array.isArray(v) ? v : []).filter(function (i) { return byId[i]; }); }
  function fromProject(pj) {
    var L = pj.layers || {}, own = L.owners || {};
    var stories = list(L.stories).length ? list(L.stories) : (pj.requirements || []).map(function (r) { return { id: r.id, text: r.text, ids: r.links || [], pri: r.pri, from: 'requirement' }; });
    stories = stories.map(function (s) { var ids = known(s.ids); return Object.assign({}, s, { ids: ids, status: s.status || (ids.length ? 'mapped' : 'gap'), ok: Array.isArray(s.ok) ? s.ok : [] }); });
    var flows = list(L.flows).map(function (f) { return Object.assign({}, f, { steps: list(f.steps).map(function (s) { return Object.assign({}, s, { a: known(s.a), b: known(s.b) }); }) }); }).filter(function (f) { return f.steps.length; });
    if (!flows.length) {
      var loads = bf.BLOCKS.filter(function (b) { return !EXT[b.type] && (b.deps || []).some(function (d) { return byId[d] && EXT[byId[d].type] && byId[d].type !== 'app'; }); });
      if (loads.length) flows.push({ id: 'auto_load', n: 'Loads into Pigment', kind: 'Read from the links', says: 'Worked out from which blocks read a source system. The project file does not say how or when each one runs.', steps: loads.map(function (b) { return { t: 'Load ' + b.name, a: b.deps.filter(function (d) { return byId[d] && EXT[byId[d].type]; }), b: [b.id] }; }) });
    }
    var settings = list(L.settings).map(function (s) { return Object.assign({}, s, { ids: known(s.ids) }); });
    if (!settings.some(function (s) { return s.auto === 'input'; })) settings.push({ id: 'inp', n: 'Input is on', v: '', auto: 'input', ids: [], does: 'People can type into these metrics. Every other metric is a formula or an import.', where: 'Each metric’s settings', edit: 'draft' });
    return { people: list(L.people), owners: { folders: own.folders || {}, blocks: own.blocks || {} }, stories: stories, flows: flows,
      roles: list(L.roles).map(function (r) { return Object.assign({ boards: '*', write: [], pay: true, role: '', says: '' }, r); }), rules: list(L.rules).map(function (r) { return Object.assign({}, r, { ids: known(r.ids), dims: Array.isArray(r.dims) ? r.dims : [] }); }), settings: settings, items: {}, grids: {}, lists: {}, deptOf: {}, project: true };
  }
  function person(id) { return D.people.filter(function (p) { return p.id === id; })[0]; }
  function settingIds(s) { return s.auto === 'input' ? bf.BLOCKS.filter(function (b) { return b.input; }).map(function (b) { return b.id; }) : s.ids; }
  function draftOwner(id) { var d = S.drafts.filter(function (x) { return x.kind === 'owner' && x.block === id; })[0]; return d && d.to; }
  function ownerOf(id) {
    var b = byId[id], o = D.owners.blocks[id] || D.owners.folders[b && b.folder] || [], dr = draftOwner(id);
    return { dri: dr || o[0] || null, backup: o[1] === dr ? null : o[1] || null, from: D.owners.blocks[id] ? 'block' : 'folder', draft: !!dr };
  }

  /* ---------- access: three checks, worked out from the role, the boards and the data rules ---------- */
  function role(id) { return D.roles.filter(function (r) { return r.id === (id || S.role); })[0]; }
  function isBoard(b) { return b.type === 'board' || b.type === 'frame'; }
  function payIds() { var r = D.rules.filter(function (x) { return x.id === 'pay'; })[0]; return r ? r.ids : []; }
  /* read rights pass through formulas: a block that reads a hidden block is blank too, unless its formula resets them */
  function inherited(ids) {
    var out = {}, st = ids.slice(), from = {};
    while (st.length) { var a = st.shift(); (users[a] || []).forEach(function (u) { var b = byId[u]; if (!b || out[u] || ids.indexOf(u) >= 0 || b.type !== 'metric' || /RESETACCESSRIGHTS/i.test(b.f || '')) return; out[u] = 1; from[u] = a; st.push(u); }); }
    return from;
  }
  function access(R) {
    var pay = R.pay === false ? payIds() : [], inh = inherited(pay), out = {};
    bf.BLOCKS.forEach(function (b) {
      var a = { s: 'read', why: [] }; out[b.id] = a;
      if (EXT[b.type]) { a.s = 'out'; return; }
      if (isBoard(b)) { var open = R.boards === '*' || (R.boards || []).indexOf(b.id) >= 0; a.s = open ? 'read' : 'none'; a.board = open; return; }
      if (pay.indexOf(b.id) >= 0) { a.s = 'none'; a.rule = 'pay'; }
      else if (inh[b.id]) { a.s = 'blank'; a.from = inh[b.id]; }
      else if (R.dept && ((b.dims || []).indexOf('Department') >= 0 || (b.dims || []).indexOf('Employee') >= 0 || (b.props || []).indexOf('Department') >= 0)) a.s = 'some';
      if (R.write === '*' || (R.write || []).indexOf(b.id) >= 0) a.w = a.s !== 'none' && a.s !== 'blank' && (R.write !== '*' || true);
      if (a.w && a.s === 'read') a.s = 'edit'; else if (a.w && a.s === 'some') a.s = 'editsome';
    });
    return out;
  }
  var AC = { edit: ['Edits', 'ok', '✎'], editsome: ['Edits own rows', 'ok', '✎'], read: ['Reads', 'read', '✓'], some: ['Reads own rows', 'warn', '½'], blank: ['Opens, but shows blank', 'bad', '!'], none: ['No access', 'bad', '✕'], out: ['Outside Pigment', 'off', ''] };
  function accessWhy(id, R, A) {
    var b = byId[id], a = A[id], boards = bf.BLOCKS.filter(function (x) { return isBoard(x) && (x.deps || []).indexOf(id) >= 0; }).filter(function (x) { return A[x.id].board; });
    if (a.s === 'out') return [['off', 'This lives outside Pigment', 'Pigment roles and rules do not reach it. ' + (b.type === 'source' || b.type === 'wtable' ? 'Its own system decides who can read it.' : '')]];
    var g = [['ok', 'Role: ' + (R.role || 'set'), R.role === 'Reader' ? 'Reads by default. A Reader can never write.' : R.role === 'Modeler' ? 'Reads and writes by default, and can change formulas.' : 'Reads and writes by default, so the rules below have to narrow it.']];
    if (isBoard(b)) { g.push([a.board ? 'ok' : 'bad', a.board ? 'Board: may open it' : 'Board: may not open it', a.board ? 'What shows inside still follows the data rules.' : 'The page is not found for them, whatever data it holds.']); if (a.board) { var bad = (b.deps || []).filter(function (d) { return A[d] && (A[d].s === 'blank' || A[d].s === 'none'); }); if (bad.length) g.push(['bad', 'Shows blank widgets', bad.map(name).join(', ') + ' will be empty for this person.']); } return g; }
    if (a.rule === 'pay') g.push(['bad', 'Data rule: pay per person is private', 'This block holds pay for named people. The rule gives this role no read access.']);
    else if (a.s === 'blank') g.push(['bad', 'Inherited: blank', 'Its formula reads ' + name(a.from) + ', which this role cannot read. Pigment carries read rights through formulas, so this shows blank. To show the total and keep pay hidden, a modeler wraps that part in RESETACCESSRIGHTS.']);
    else if (a.s === 'some' || a.s === 'editsome') g.push(['warn', 'Data rule: ' + R.dept + ' only', 'Rows for other departments are hidden.']);
    else g.push(['ok', 'Data rule: nothing narrows it', 'Every row shows.']);
    if (a.s !== 'none' && a.s !== 'blank') g.push([a.w ? 'ok' : 'off', a.w ? 'Write: yes' : 'Write: no', a.w ? (b.input ? 'They can type into it' + (R.dept ? ' for ' + R.dept : '') + '.' : 'They can change how it is built.') : b.input ? 'This input belongs to another role.' : 'No one types here: it is ' + (b.f ? 'a formula.' : 'loaded.')]);
    g.push([boards.length ? 'ok' : 'off', boards.length ? 'Where they meet it' : 'Not on a page they open', boards.length ? boards.map(function (x) { return x.name; }).join(', ') : 'They could only reach it by opening the block itself.']);
    return g;
  }

  /* ================= grids ================= */
  var STOCK = { m_existing: 1, m_ending: 1, m_fte: 1, m_avghc: 1, m_active: 1 }, NOADD = { m_fx: 1, m_cph: 1, m_hirelag: 1, m_bench: 1, m_equity: 1, m_ttf: 1, m_switch: 1 };
  function measure(id) { var g = D.grids[id]; return !g ? null : NOADD[id] || g.f === 'pct' || g.f === 'date' ? 'rate' : STOCK[id] ? 'stock' : 'flow'; }
  function adds(id, dim) { var m = measure(id); return dim !== 'Version' && (m === 'flow' || (m === 'stock' && dim !== 'Month')); }
  function fmt(v, f) {
    if (v == null) return ''; if (f === 'pct') return (Math.round(v * 10000) / 100).toLocaleString('en-US') + '%'; if (f === 'bool') return v ? '✓' : '';
    if (f === 'date') return new Date(v * 864e5).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });
    if (f === 'usd') return (v < 0 ? '−$' : '$') + Math.abs(Math.round(v)).toLocaleString('en-US');
    var r = Math.abs(v) < 10 && v % 1 ? v.toFixed(2) : Math.round(v * 100) / 100; return (+r).toLocaleString('en-US', { minimumFractionDigits: v % 1 && Math.abs(v) < 10 ? 2 : 0 }).replace('-', '−');
  }
  function pivotOf(id) {
    var d = D.grids[id].d, time = d.indexOf('Month') >= 0 ? 'Month' : null, rest = d.filter(function (x) { return x !== 'Version' && x !== time; });
    var row = rest[0] || (time && d.indexOf('Version') >= 0 ? 'Version' : null) || (d.length && !time ? d[0] : null), col = time || d.filter(function (x) { return x !== row; }).filter(function (x) { return x !== 'Version'; })[0] || d.filter(function (x) { return x !== row; })[0] || null;
    var g = { row: row, col: col, pages: {} }; fillPages(id, g); return g;
  }
  function fillPages(id, g) {
    D.grids[id].d.forEach(function (d) {
      if (d === g.row || d === g.col) { delete g.pages[d]; return; }
      if (g.pages[d] != null) return;
      var it = D.items[d]; g.pages[d] = d === 'Version' ? 'Q3 Forecast' : adds(id, d) ? '*' : d === 'Month' ? it[it.length - 1] : it[0];
    });
  }
  function gridCalc(id, g, R) {
    var G = D.grids[id], d = G.d, ri = d.indexOf(g.row), ci = d.indexOf(g.col), rows = g.row ? D.items[g.row] : ['Value'], cols = g.col ? D.items[g.col] : ['Value'];
    var a = R ? access(R)[id] : null, blank = a && (a.s === 'none' || a.s === 'blank'), dept = a && (a.s === 'some' || a.s === 'editsome') ? R.dept : null, m = {}, n = {}, raw = 0, hid = 0, hidN = 0;
    var dimI = d.map(function (x) { return D.items[x]; });
    G.c.forEach(function (c) {
      for (var k = 0; k < d.length; k++) { var pg = g.pages[d[k]]; if (pg != null && pg !== '*' && dimI[k][c[k]] !== pg) return; }
      var v = c[d.length], hide = blank;
      if (dept) d.forEach(function (x, k) { var item = dimI[k][c[k]]; if ((x === 'Department' && item !== dept) || (D.deptOf[x] && D.deptOf[x][item] !== dept)) hide = true; });
      if (hide) { hid += v; hidN++; return; }
      raw += v; var key = (ri < 0 ? 0 : c[ri]) + '|' + (ci < 0 ? 0 : c[ci]); m[key] = (m[key] || 0) + v; n[key] = (n[key] || 0) + 1;
    });
    var hiddenRow = function (r) { return !!(dept && ((g.row === 'Department' && r !== dept) || (D.deptOf[g.row] && D.deptOf[g.row][r] !== dept))); };
    return { rows: rows, cols: cols, m: m, n: n, raw: raw, hid: hid, hidN: hidN, blank: blank, dept: dept, a: a, hiddenRow: hiddenRow, f: G.f };
  }
  function draftFor(id, coord) { return S.drafts.filter(function (x) { return x.kind === 'input' && x.block === id && x.coord === coord; })[0]; }
  function coordOf(id, g, r, c) { return D.grids[id].d.map(function (d) { return d === g.row ? r : d === g.col ? c : g.pages[d]; }).join(' · '); }
  function gridTable(id, g, R, mini) {
    var K = gridCalc(id, g, R), b = byId[id], kind = measure(id), rowAdd = g.row && adds(id, g.row), colAdd = g.col && adds(id, g.col), stock = kind === 'stock' && g.col === 'Month', bool = K.f === 'bool';
    if (bool) { rowAdd = true; colAdd = false; }
    var rows = K.rows.map(function (r, i) { return [r, i]; }).filter(function (x) { return !K.hiddenRow(x[0]); }), cols = K.cols.map(function (c, i) { return [c, i]; });
    var full = rows.length; if (mini) { rows = rows.slice(0, 5); if (cols.length > 4) cols = cols.slice(cols.length - 4); }
    var single = Object.keys(g.pages).every(function (p) { return g.pages[p] !== '*'; }), canEdit = !mini && b.input && single && !bool && K.f !== 'date' && (!R || (K.a && K.a.w));
    var rt = {}, ct = {}, gr = 0, gc = 0;
    K.rows.forEach(function (r, i) { K.cols.forEach(function (c, j) { var v = K.m[i + '|' + j]; if (v == null) return; rt[i] = (rt[i] || 0) + v; ct[j] = (ct[j] || 0) + v; }); });
    Object.keys(rt).forEach(function (k) { gr += rt[k]; }); Object.keys(ct).forEach(function (k) { gc += ct[k]; });
    var h = '<div class="bfl-gw' + (mini ? ' mini' : '') + '"><table class="bfl-g"><thead><tr><th scope="col" class="cn">' + esc(g.row || '') + (g.col ? '<span>' + esc(g.col) + ' →</span>' : '') + '</th>' + cols.map(function (c) { return '<th scope="col">' + esc(c[0]) + '</th>'; }).join('') + (colAdd && !mini ? '<th scope="col" class="t">Total</th>' : '') + '</tr></thead><tbody>';
    if (K.blank) return h.replace(/<tbody>$/, '') + '</table></div><p class="bfl-blank"><b>Blank for ' + esc(R.n) + '.</b> ' + esc(accessWhy(id, R, access(R)).filter(function (x) { return x[0] === 'bad'; }).map(function (x) { return x[2]; }).join(' ')) + '</p>';
    rows.forEach(function (r) {
      h += '<tr><th scope="row">' + esc(r[0]) + '</th>' + cols.map(function (c) {
        var v = K.m[r[1] + '|' + c[1]], co = canEdit ? coordOf(id, g, r[0], c[0]) : '', dr = canEdit && draftFor(id, co);
        if (canEdit) return '<td class="in' + (dr ? ' dr' : '') + '"><input data-bfl-cell="' + esc(co) + '" data-old="' + (v == null ? '' : v) + '" value="' + esc(dr ? dr.shown : fmt(v, K.f)) + '" aria-label="' + esc(co) + '"' + (dr ? ' title="Was ' + esc(fmt(v, K.f) || 'blank') + '"' : '') + '></td>';
        return '<td' + (v == null ? ' class="nil"' : '') + '>' + esc(fmt(bool && v ? 1 : v, K.f)) + '</td>';
      }).join('') + (colAdd && !mini ? '<td class="t">' + esc(fmt(rt[r[1]], K.f)) + '</td>' : '') + '</tr>';
    });
    h += '</tbody>';
    if (rowAdd && !mini && K.rows.length > 1) h += '<tfoot><tr><th scope="row">' + (bool ? 'Count' : 'Total') + '</th>' + cols.map(function (c) { return '<td>' + esc(fmt(ct[c[1]], bool ? 'num' : K.f)) + '</td>'; }).join('') + (colAdd ? '<td class="t">' + esc(fmt(gr, K.f)) + '</td>' : '') + '</tr></tfoot>';
    h += '</table></div>';
    if (mini) return h + (full > 5 || K.cols.length > 4 ? '<p class="bfl-cap">' + rows.length + ' of ' + full + ' rows, latest ' + cols.length + ' of ' + K.cols.length + ' columns</p>' : '');
    var tie = Math.abs(gr - gc) < 0.01 && Math.abs(gr - K.raw) < 0.01;
    if (rowAdd && colAdd && K.rows.length > 1) h += '<p class="bfl-tie ' + (tie ? 'ok' : 'bad') + '">' + (tie ? '✓ Ties out. ' : 'Does not tie. ') + 'Rows add to ' + esc(fmt(gr, K.f)) + ', columns add to ' + esc(fmt(gc, K.f)) + ', the underlying cells add to ' + esc(fmt(K.raw, K.f)) + '.</p>';
    else if (kind === 'rate') h += '<p class="bfl-tie">No totals: a rate, a price or a date does not add up.</p>';
    else if (stock || bool) h += '<p class="bfl-tie">No total across months: the same person would be counted once per month.</p>';
    if (K.dept) h += '<p class="bfl-tie warn">Seen as ' + esc(R.n) + ': ' + (kind === 'rate' || bool || stock ? plural(K.hidN, 'cell') + ' from other departments ' + (K.hidN === 1 ? 'is' : 'are') + ' hidden.' : esc(fmt(K.hid, K.f)) + ' from other departments is hidden.') + '</p>';
    if (canEdit) h += '<p class="bfl-cap">Click a cell to draft a change. It goes on your change list; the numbers here do not recalculate and nothing is sent to Pigment.</p>';
    else if (b.input && !single) h += '<p class="bfl-cap">Pick one item in every filter above to draft a change to an input.</p>';
    return h;
  }
  function listTable(id, R, mini) {
    var L = D.lists[id], b = byId[id], a = R ? access(R)[id] : null, blank = a && a.s === 'none', dept = a && (a.s === 'some' || a.s === 'editsome') ? R.dept : null, h = L.h, hp = R && R.pay === false && L.pay ? L.pay : [];
    if (blank) return '<p class="bfl-blank"><b>Blank for ' + esc(R.n) + '.</b> ' + esc(accessWhy(id, R, access(R)).filter(function (x) { return x[0] === 'bad'; }).map(function (x) { return x[2]; }).join(' ')) + '</p>';
    var rows = L.r.filter(function (r) { return !dept || L.dept == null || r[L.dept + 1] === dept; }), n = rows.length, hide = L.r.length - n; if (mini) rows = rows.slice(0, 5);
    var show = h.map(function (_, i) { return i; }).slice(0, mini ? 3 : 99);
    var t = '<div class="bfl-gw' + (mini ? ' mini' : '') + '"><table class="bfl-g ls"><thead><tr><th scope="col" class="cn">' + esc(b.type === 'dimension' ? 'Item' : /Req/.test(b.name) ? 'Row' : 'Employee') + '</th>' + show.map(function (i) { return '<th scope="col">' + esc(h[i]) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) { return '<tr><th scope="row">' + esc(r[0]) + '</th>' + show.map(function (i) { var v = r[i + 1]; return hp.indexOf(i) >= 0 ? '<td class="nil" title="Hidden from this role">hidden</td>' : '<td class="' + (v == null ? 'nil' : typeof v === 'number' ? '' : 'tx') + '">' + esc(typeof v === 'number' ? v.toLocaleString('en-US') : v == null ? '' : v) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
    var size = b.items || b.rows;
    return t + '<p class="bfl-cap">' + (mini && n > 5 ? '5 of ' : '') + plural(n, 'sample row') + (size ? '. The sample model says it holds ' + esc(String(size).split(' · ')[0]) : '') + '.' + (hide ? ' ' + plural(hide, 'row') + ' hidden from ' + esc(R.n) + '.' : '') + '</p>';
  }
  function hasGrid(id) { return !!(D.grids[id] || D.lists[id]); }
  function shows(b) { return (b.deps || []).filter(hasGrid); }

  /* ================= grid window ================= */
  function openGrid(id, inner) {
    if (!byId[id] || !D) return false;
    var b = byId[id], sh = hasGrid(id) ? null : shows(b);
    if (sh && !sh.length && !(window.TLLive && TLLive.read)) return false;
    lastFocus = document.activeElement;
    S.G = { id: id, tabs: sh, cur: sh ? (inner && sh.indexOf(inner) >= 0 ? inner : sh[0]) : id, as: '', piv: {}, live: !hasGrid(id) && !(sh && sh.length) };
    if (!X) {
      X = document.createElement('div'); X.className = 'bfl-ov'; X.hidden = true; X.innerHTML = '<div class="bfl-win" role="dialog" aria-modal="true" aria-labelledby="bflGH"></div>'; document.body.appendChild(X);
      X.addEventListener('click', function (e) { if (e.target === X) closeGrid(); });
      X.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); closeGrid(); } else if (e.key === 'Tab') trap(e); else if (e.key === 'Enter' && e.target.matches('[data-bfl-cell]')) e.target.blur(); });
      X.addEventListener('change', onGridChange);
      X.addEventListener('focusin', function (e) { if (e.target.matches('[data-bfl-cell]')) e.target.select(); });
    }
    X.hidden = false; drawGrid(); var c = q('.bfl-x', X); if (c) c.focus({ preventScroll: true });
    return true;
  }
  function trap(e) { var f = [].slice.call(X.querySelectorAll('button,select,input,a[href]')).filter(function (n) { return !n.disabled && n.offsetParent; }); if (!f.length) return; if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); } }
  function closeGrid() { if (!X) return; X.hidden = true; S.G = null; if (lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true }); refreshInspector(); }
  function sel(attr, val, opts, lab) { return '<label class="bfl-f"><span>' + esc(lab) + '</span><select ' + attr + '>' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === val ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>'; }
  function drawGrid() {
    var G = S.G, b = byId[G.id], id = G.cur, c = id && byId[id], R = G.as ? role(G.as) : null, w = q('.bfl-win', X), h = '';
    h += '<div class="bfl-hd"><div><h2 id="bflGH">' + esc(b.name) + '</h2><p>' + esc(bf.TYPES[b.type].label) + (b.dims && b.dims.length ? ' by ' + esc(b.dims.join(', ')) : '') + '</p></div><button type="button" class="bfl-x" data-bfl="gx" aria-label="Close grid">×</button></div>';
    h += '<div class="bfl-gb">';
    var canLive = !!(window.TLLive && TLLive.read), sample = !!id;
    if (canLive && sample) h += '<div class="bfl-seg" role="group" aria-label="Where the numbers come from"><button type="button" data-bfl="src" data-v="" aria-pressed="' + !G.live + '">Sample numbers</button><button type="button" data-bfl="src" data-v="1" aria-pressed="' + !!G.live + '">From my Pigment app</button></div>';
    if (G.live) { h += '<div id="bflLive"></div>'; w.innerHTML = h + '</div>'; liveGrid(q('#bflLive', X)); return; }
    if (G.tabs) h += '<div class="bfl-chips" role="group" aria-label="Blocks shown">' + G.tabs.map(function (t) { return '<button type="button" class="bfl-chip' + (t === id ? ' on' : '') + '" data-bfl="gtab" data-id="' + esc(t) + '">' + esc(name(t)) + '</button>'; }).join('') + '</div>';
    h += '<div class="bfl-ctl">';
    if (D.grids[id]) {
      var piv = G.piv[id] = G.piv[id] || pivotOf(id), dims = D.grids[id].d;
      if (dims.length > 1) h += sel('data-bfl-p="row"', piv.row, dims.map(function (d) { return [d, d]; }), 'Rows') + sel('data-bfl-p="col"', piv.col, dims.map(function (d) { return [d, d]; }), 'Columns');
      dims.forEach(function (d) { if (d === piv.row || d === piv.col) return; h += sel('data-bfl-pg="' + esc(d) + '"', piv.pages[d], (adds(id, d) ? [['*', 'All, added up']] : []).concat(D.items[d].map(function (i) { return [i, i]; })), d); });
    }
    if (D.roles.length) h += sel('data-bfl-as', G.as, [['', 'Everyone (no rules)']].concat(D.roles.map(function (r) { return [r.id, r.n]; })), 'See it as');
    h += '</div>';
    h += D.grids[id] ? gridTable(id, G.piv[id], R) : listTable(id, R);
    if (c.f) h += '<details class="bfl-fx"><summary>Formula behind these cells</summary><pre>' + esc(c.f) + '</pre></details>';
    h += '<p class="bfl-src">Invented sample: six people, Dec 26 to Jun 27. ' + (D.grids[id] ? (c.f ? 'Tracer’s own formula engine calculated these cells from the formula shown. ' : 'These are the inputs the other grids are calculated from. ') : '') + '“Follow one number” leaves tax, bonus and hiring at zero to keep its sums short, so cost is higher here.</p>';
    w.innerHTML = h + '</div>';
  }
  function onGridChange(e) {
    var t = e.target, G = S.G; if (!G) return; var piv = G.piv[G.cur], foc = null;
    if (t.dataset.bflP) { var o = t.dataset.bflP === 'row' ? 'col' : 'row', was = piv[t.dataset.bflP]; if (piv[o] === t.value) piv[o] = was; piv[t.dataset.bflP] = t.value; fillPages(G.cur, piv); foc = '[data-bfl-p="' + t.dataset.bflP + '"]'; }
    else if (t.dataset.bflPg) { piv.pages[t.dataset.bflPg] = t.value; foc = '[data-bfl-pg="' + cssId(t.dataset.bflPg) + '"]'; }
    else if (t.hasAttribute('data-bfl-as')) { G.as = t.value; foc = '[data-bfl-as]'; }
    else if (t.dataset.bflCell) { draftCell(t); }
    else return;
    drawGrid(); if (foc) { var f = q(foc, X); if (f) f.focus(); }
  }
  function draftCell(t) {
    var id = S.G.cur, f = D.grids[id].f, old = t.dataset.old === '' ? null : +t.dataset.old, s = t.value.replace(/[$,\s]/g, '').replace('−', '-'), pct = /%$/.test(s) || f === 'pct', v = s === '' ? null : parseFloat(s);
    if (v != null && (!isFinite(v) || !/^-?\d*\.?\d+%?$/.test(s))) { say('That is not a number, so nothing was drafted.'); return; }
    if (v != null && pct) v = v / 100;
    dropDraft('input:' + id + ':' + t.dataset.bflCell);
    if (v === old || (v != null && old != null && Math.abs(v - old) < 1e-9)) { say('Back to the original value.'); return; }
    var n = downstream(id), co = t.dataset.bflCell;
    addDraft({ id: 'input:' + id + ':' + co, kind: 'input', block: id, coord: co, shown: v == null ? '' : fmt(v, f), text: 'Set ' + name(id) + ' [' + co + '] from ' + (fmt(old, f) || 'blank') + ' to ' + (fmt(v, f) || 'blank') + '. ' + plural(n, 'block') + ' downstream would recalculate.' });
    say('Drafted. It is on your change list.');
  }
  function downstream(id) { var seen = {}, st = [id], n = 0; while (st.length) (users[st.pop()] || []).forEach(function (u) { if (!seen[u]) { seen[u] = 1; n++; st.push(u); } }); return n; }

  /* ---------- your own Pigment app, read through your own connector ---------- */
  var LV = { app: null, apps: null, views: null, view: null };
  function liveError(e) { var x = TLLive.explain(e); return '<div class="bfl-note"><b>' + esc(x.title) + '</b><p>' + esc(x.fix) + '</p></div>'; }
  async function liveApps() { if (!LV.apps) LV.apps = await TLLive.apps(); if (!LV.app && LV.apps[0]) LV.app = LV.apps[0].id; return LV.apps; }
  function appSelect() { return sel('data-bfl-app', LV.app, LV.apps.map(function (a) { return [a.id, a.name]; }), 'Application'); }
  async function liveGrid(box, viewId) {
    var alive = function () { return box.isConnected && S.G && S.G.live; };
    box.innerHTML = '<p class="bfl-busy">Reading your Pigment app…</p>';
    try {
      await liveApps(); if (!alive()) return;
      if (!LV.apps.length) { box.innerHTML = '<div class="bfl-note"><b>No application to read</b><p>Your Pigment connection does not reach an application with AI agents turned on for you.</p></div>'; return; }
      if (!LV.views || LV.views.app !== LV.app) { var out = [], page = 1, pages = 1; do { var p = await TLLive.read('search_views', { applicationId: LV.app, pageNumber: page }); (p && p.views || []).forEach(function (v) { if (v.underlyingType !== 'List') out.push(v); }); pages = Math.min(p && p.totalPages || 1, 4); page++; } while (page <= pages); out.app = LV.app; LV.views = out; }
      if (!alive()) return;
      if (!LV.views.length) { box.innerHTML = '<div class="bfl-ctl">' + appSelect() + '</div><p class="bfl-cap">This application has no metric or table views to show.</p>'; wireLive(box); return; }
      var hit = LV.views.filter(function (v) { return v.underlyingName === byId[S.G.id].name; })[0];
      var v = LV.views.filter(function (x) { return x.id === viewId; })[0] || hit || LV.views[0]; LV.view = v.id;
      var ctl = '<div class="bfl-ctl">' + appSelect() + sel('data-bfl-view', v.id, LV.views.map(function (x) { return [x.id, x.underlyingName + (x.friendlyName && x.friendlyName !== 'View 1' && x.friendlyName !== x.underlyingName ? ' · ' + x.friendlyName : '')]; }), 'View') + '</div>';
      box.innerHTML = ctl + '<p class="bfl-busy">Reading the view…</p>'; wireLive(box);
      var r = await TLLive.read('fetch_view_data', { application_id: LV.app, request: { view_id: v.id } }); if (!alive() || LV.view !== v.id) return;
      box.innerHTML = ctl + liveTable(v, r); wireLive(box);
    } catch (e) { if (alive()) { box.innerHTML = (LV.apps && LV.apps.length ? '<div class="bfl-ctl">' + appSelect() + (LV.views && LV.views.app === LV.app && LV.views.length ? sel('data-bfl-view', LV.view, LV.views.map(function (x) { return [x.id, x.underlyingName]; }), 'View') : '') + '</div>' : '') + liveError(e); wireLive(box); } }
  }
  function wireLive(box) {
    var a = q('[data-bfl-app]', box), v = q('[data-bfl-view]', box);
    if (a) a.addEventListener('change', function (e) { e.stopPropagation(); LV.app = a.value; LV.views = null; liveGrid(box); });
    if (v) v.addEventListener('change', function (e) { e.stopPropagation(); liveGrid(box, v.value); });
  }
  function liveTable(v, r) {
    var t = r && typeof r.content === 'string' ? r.content : typeof r === 'string' ? r : '', body = r && r.header ? r : null, m;
    if (!body && (m = /\{"header"[\s\S]*?\], ?"contentType"[^}]*\}/.exec(t))) try { body = JSON.parse(m[0]); } catch (e) {}
    if (!body) return '<p class="bfl-cap">Pigment sent this view in a shape Tracer does not read yet.</p>';
    var head = TLLive.csv(body.header), rows = (body.rows || []).map(TLLive.csv), nd = (v.pages || []).concat(v.rows || [], v.columns || []).filter(function (x) { return head.indexOf(x) >= 0; }), cI = head.indexOf((v.columns || [])[0]), vals = head.map(function (h, i) { return i; }).filter(function (i) { return nd.indexOf(head[i]) < 0; });
    rows = rows.filter(function (x) { return !nd.some(function (d) { return x[head.indexOf(d)] === 'Total'; }); });
    var show = function (s) { return s == null || s === '' ? '' : /^-?\d+(\.\d+)?(e-?\d+)?$/i.test(s) ? (function (n) { return Math.abs(n) >= 1000 ? Math.round(n).toLocaleString('en-US') : (Math.round(n * 1000) / 1000).toLocaleString('en-US'); })(+s) : s; };
    var rk = (v.rows || []).filter(function (x) { return head.indexOf(x) >= 0 && head.indexOf(x) !== cI; }).map(function (x) { return head.indexOf(x); }), h = '', n = 0, cols = [], R = {}, order = [];
    if (cI >= 0 && vals.length === 1) {
      rows.forEach(function (x) { var k = rk.map(function (i) { return x[i]; }).join(' · ') || 'Value', c = x[cI]; if (cols.indexOf(c) < 0) cols.push(c); if (!R[k]) { R[k] = {}; order.push(k); } if (R[k][c] != null) n++; R[k][c] = x[vals[0]]; });
    }
    if (cols.length && !n) {
      var cs = cols.slice(-12), os = order.slice(0, 40);
      h = '<table class="bfl-g"><thead><tr><th class="cn" scope="col">' + esc(rk.map(function (i) { return head[i]; }).join(' · ')) + '</th>' + cs.map(function (c) { return '<th scope="col">' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' + os.map(function (k) { return '<tr><th scope="row">' + esc(k) + '</th>' + cs.map(function (c) { var s = show(R[k][c]); return '<td' + (s === '' ? ' class="nil"' : '') + '>' + esc(s) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
      n = 'Showing ' + os.length + ' of ' + plural(order.length, 'row') + (cols.length > 12 ? ' and the last 12 of ' + cols.length + ' columns' : '') + '.';
    } else {
      h = '<table class="bfl-g ls"><thead><tr>' + head.map(function (x) { return '<th scope="col">' + esc(x) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.slice(0, 40).map(function (x) { return '<tr>' + x.map(function (s, i) { return '<td class="' + (vals.indexOf(i) >= 0 ? '' : 'tx') + '">' + esc(vals.indexOf(i) >= 0 ? show(s) : s) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
      n = 'Showing ' + Math.min(rows.length, 40) + ' of ' + plural(rows.length, 'row') + '.';
    }
    var pg = (v.pages || []).length ? ' Filters kept as the view opens: ' + v.pages.join(', ') + '.' : '';
    return '<div class="bfl-gw">' + h + '</div><p class="bfl-cap">' + esc(n + pg) + '</p><p class="bfl-src">Read from your own Pigment connection just now, with your own access rights. Nothing is saved, and it cannot be edited from here.</p>';
  }
  async function liveLayer(box, layer) {
    var alive = function () { return box.isConnected && S.open && S.layer === layer; };
    box.innerHTML = '<p class="bfl-busy">Reading your Pigment app…</p>';
    try {
      await liveApps(); if (!alive()) return; if (!LV.apps.length) throw { code: 'tool_error', message: 'Your connection does not reach an application with AI agents turned on for you.' };
      var h = '<div class="bfl-ctl">' + appSelect() + '</div>', p, L;
      if (layer === 'flows') { p = await TLLive.read('list_data_flows', { applicationId: LV.app }); L = p && p.dataFlows || []; h += L.length ? L.map(function (f) { return '<div class="bfl-row"><b>' + esc(f.name) + '</b><p>' + esc([f.description, f.numberOfSteps != null ? plural(+f.numberOfSteps, 'step') : ''].filter(Boolean).join(' · ')) + '</p></div>'; }).join('') : '<p class="bfl-cap">No Data Flows in this application. Board buttons and single imports are not listed by the connector.</p>'; }
      else if (layer === 'access') { p = await TLLive.read('list_roles', { applicationId: LV.app }); L = p && p.roles || []; h += L.map(function (r) { return '<div class="bfl-row"><b>' + esc(r.friendlyName) + '</b><p>' + (r.admin ? 'Administrator: everything' : (r.readAccess ? 'Reads by default' : 'No read by default') + ', ' + (r.writeAccess ? 'writes by default' : 'never writes') + ' · ' + plural((r.grantedPermissions || []).length, 'permission')) + '</p></div>'; }).join('') + '<p class="bfl-cap">These are role defaults. The connector does not list data access rules, so who sees which rows still has to be checked in Pigment.</p>'; }
      else { p = await TLLive.read('list_scenarios', { applicationId: LV.app }); L = p && p.scenarios || []; h += L.map(function (s) { return '<div class="bfl-row"><b>' + esc(s.name) + '</b><p>Scenario' + (s.isDefault ? ', the default' : '') + (s.preventUserInput ? ' · typing is locked' : ' · typing is open') + '</p></div>'; }).join('') || '<p class="bfl-cap">No scenarios.</p>'; }
      if (!alive()) return; box.innerHTML = h + '<p class="bfl-src">Read just now with your own connection. Nothing is saved.</p>';
    } catch (e) { if (!alive()) return; box.innerHTML = (LV.apps && LV.apps.length ? '<div class="bfl-ctl">' + appSelect() + '</div>' : '') + liveError(e); }
    var a = q('[data-bfl-app]', box); if (a) a.addEventListener('change', function () { LV.app = a.value; LV.views = null; liveLayer(box, layer); });
  }

  /* ================= drafts ================= */
  function saveDrafts() { if (!D.project) try { localStorage.setItem('bf-drafts:v1', JSON.stringify(S.drafts)); } catch (e) {} drawCount(); }
  function addDraft(d) { S.drafts = S.drafts.filter(function (x) { return x.id !== d.id; }).concat([d]); saveDrafts(); }
  function dropDraft(id) { S.drafts = S.drafts.filter(function (x) { return x.id !== id; }); saveDrafts(); }
  function draftText() { return 'Changes drafted in Tracer for ' + bf.APP_NAME + (D.project ? '' : ' (sample model)') + '.\nApply them in the Dev app only. Read each block first, show me what will change, and wait for my go-ahead.\n\n' + S.drafts.map(function (d, i) { return (i + 1) + '. ' + d.text; }).join('\n'); }
  function say(t) { var el = q('#toast'); if (!el) return; el.textContent = t; el.hidden = false; clearTimeout(say.t); say.t = setTimeout(function () { el.hidden = true; }, 2800); }
  function copy(btn) {
    var text = draftText(), done = function (ok) { btn.textContent = ok ? 'Copied' : 'Copy failed'; setTimeout(function () { if (btn.isConnected) btn.textContent = 'Copy for Claude Code'; }, 1800); };
    var fb = function () { try { var ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); var ok = document.execCommand('copy'); ta.remove(); return ok; } catch (e) { return false; } };
    try { navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fb()); }); } catch (e) { done(fb()); }
  }

  /* ================= the layers ================= */
  var ST = { met: ['Built', 'ok'], partly: ['Partly', 'warn'], gap: ['Not built', 'bad'], mapped: ['Mapped', 'read'] };
  function storyText(s) { return s.text ? esc(s.text) : 'As a <b>' + esc(s.as) + '</b>, I want to ' + esc(s.want) + ', so ' + esc(s.so) + '.'; }
  function chip(id, on) { return '<button type="button" class="bfl-chip' + (on ? ' on' : '') + '" data-bfl="block" data-id="' + esc(id) + '">' + esc(name(id)) + '</button>'; }
  function tag(s, c) { return '<span class="bfl-tag ' + c + '">' + esc(s) + '</span>'; }
  function markAll(ids, o) { ids.forEach(function (i) { S.marks[i] = Object.assign({}, S.marks[i], o); }); }
  function badge(layer, id) {
    if (layer === 'stories') { var n = D.stories.filter(function (s) { return s.ids.indexOf(id) >= 0; }); return n.length ? (n.length === 1 ? n[0].id : n.length + ' stories') : ''; }
    if (layer === 'flows') { var f = D.flows.filter(function (x) { return x.steps.some(function (s) { return !s.calc && (s.b.indexOf(id) >= 0); }); }); return f.length ? '⟳' + (f.length > 1 ? ' ' + f.length : '') : ''; }
    if (layer === 'access') { var R = role(); if (!R) return ''; var a = access(R)[id]; return a ? AC[a.s][2] : ''; }
    if (layer === 'settings') { var s = D.settings.filter(function (x) { return settingIds(x).indexOf(id) >= 0; }).length; return s ? '⚙ ' + s : ''; }
    var p = person(ownerOf(id).dri); return p ? initials(p.n) : '';
  }
  function empty(what, key) { return '<div class="bfl-note"><b>This project file has no ' + what + ' yet</b><p>Add a <code>layers.' + key + '</code> list to the project file, or ask Claude Code to fill it from the spec and the application. The prompt for that is under Project, Build a file with Claude Code.</p></div>'; }

  function vStories() {
    var pick = S.pick.stories, L = D.stories; if (!L.length) return empty('user stories', 'stories');
    var c = {}; L.forEach(function (s) { c[s.status] = (c[s.status] || 0) + 1; });
    var all = {}; L.forEach(function (s) { s.ids.forEach(function (i) { all[i] = 1; }); });
    var cur = L.filter(function (s) { return s.id === pick; })[0];
    if (cur) markAll(cur.ids, { c: 'pick' }); else markAll(Object.keys(all), { c: 'on' });
    var orphans = bf.BLOCKS.filter(function (b) { return b.type === 'metric' && !all[b.id]; });
    var h = '<p class="bfl-lead">' + plural(L.length, 'story', 'stories') + ': ' + ['met', 'partly', 'gap', 'mapped'].filter(function (k) { return c[k]; }).map(function (k) { return c[k] + ' ' + ST[k][0].toLowerCase(); }).join(', ') + '. Pick one to see the blocks that deliver it.</p>';
    h += L.map(function (s) {
      var on = s.id === pick, st = ST[s.status] || ST.mapped, by = person(s.by);
      return '<div class="bfl-row' + (on ? ' on' : '') + '"><button type="button" class="bfl-rh" data-bfl="pick" data-id="' + esc(s.id) + '" aria-expanded="' + on + '"><span class="k">' + esc(s.id) + '</span><span class="tx">' + storyText(s) + '</span>' + tag(st[0], st[1]) + '</button>' +
        (on ? '<div class="bfl-in">' + (s.ok.length ? '<h4>Done when</h4><ul>' + s.ok.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + (s.note ? '<p>' + esc(s.note) + '</p>' : '') +
          (s.ids.length ? '<h4>' + (s.status === 'gap' ? 'Blocks it would touch' : 'Blocks that deliver it') + '</h4><div class="bfl-chips">' + s.ids.map(function (i) { return chip(i, i === S.block); }).join('') + '</div>' : '<p>No block delivers this yet.</p>') +
          '<div class="bfl-bar">' + (s.ids.length > 1 ? '<button type="button" class="bfl-b pri" data-bfl="play">' + (S.playing ? 'Stop' : 'Trace it on the map') + '</button>' : '') + (s.plan && bf.PLANS.some(function (p) { return p.id === s.plan; }) ? '<button type="button" class="bfl-b" data-bfl="plan" data-id="' + esc(s.plan) + '">Open the build plan</button>' : '') + (by ? '<span class="bfl-cap">Asked by ' + esc(by.n) + '</span>' : '') + '</div></div>' : '') + '</div>';
    }).join('');
    if (orphans.length) h += '<details class="bfl-more"><summary>' + plural(orphans.length, 'metric') + ' no story asks for by name</summary><p>Most are steps on the way to a block that a story does name. Worth a look before a handover.</p><div class="bfl-chips">' + orphans.map(function (b) { return chip(b.id, b.id === S.block); }).join('') + '</div></details>';
    return h;
  }
  function vFlows() {
    var L = D.flows, pick = S.pick.flows; if (!L.length) return empty('actions or flows', 'flows');
    var cur = L.filter(function (f) { return f.id === pick; })[0];
    if (cur) cur.steps.forEach(function (s, i) { markAll(s.a.concat(s.b), { c: S.step === i ? 'pick' : 'on' }); }); else L.forEach(function (f) { f.steps.forEach(function (s) { if (!s.calc) markAll(s.b, { c: 'on' }); }); });
    if (cur && S.step >= 0) markAll(cur.steps[S.step].a.concat(cur.steps[S.step].b), { c: 'pick' });
    return '<p class="bfl-lead">What makes numbers move: buttons, imports, typing and sharing. Pick one and play it.</p>' + L.map(function (f) {
      var on = f.id === pick;
      return '<div class="bfl-row' + (on ? ' on' : '') + '"><button type="button" class="bfl-rh" data-bfl="pick" data-id="' + esc(f.id) + '" aria-expanded="' + on + '"><span class="tx"><b>' + esc(f.n) + '</b><small>' + esc([f.when, f.who].filter(Boolean).join(' · ')) + '</small></span>' + tag(f.kind || 'Flow', 'read') + '</button>' +
        (on ? '<div class="bfl-in"><p>' + esc(f.says || '') + '</p><ol class="bfl-steps">' + f.steps.map(function (s, i) { return '<li class="' + (i === S.step ? 'on' : '') + (s.calc ? ' calc' : '') + '"><button type="button" data-bfl="step" data-i="' + i + '"><b>' + esc(s.t) + '</b><small>' + esc((s.a.length ? s.a.map(name).join(', ') + ' → ' : '') + s.b.map(name).join(', ')) + (s.calc ? ' · recalculates by itself' : '') + '</small></button></li>'; }).join('') + '</ol><div class="bfl-bar"><button type="button" class="bfl-b pri" data-bfl="play">' + (S.playing ? 'Stop' : 'Play it on the map') + '</button></div>' + (f.mode ? '<p class="bfl-cap">' + esc(f.mode) + '.</p>' : '') + (f.can ? '<p class="bfl-cap">' + esc(f.can) + '</p>' : '') + '</div>' : '') + '</div>';
    }).join('') + liveBox('flows', 'Data Flows');
  }
  function vAccess() {
    if (!D.roles.length) return empty('roles', 'roles') + liveBox('access', 'roles');
    var R = role(), A = access(R), n = {}; bf.BLOCKS.forEach(function (b) { var s = A[b.id].s; (n[s] = n[s] || []).push(b.id); S.marks[b.id] = { c: { edit: 'ok', editsome: 'ok', read: 'on', some: 'warn', blank: 'bad', none: 'bad', out: null }[s] }; if (s === 'out') delete S.marks[b.id]; });
    var bl = n.blank || [], openBlank = bf.BLOCKS.filter(function (b) { return isBoard(b) && A[b.id].board && (b.deps || []).some(function (d) { return A[d] && (A[d].s === 'blank' || A[d].s === 'none'); }); });
    var h = '<p class="bfl-lead">Look at the model as someone else. Click any block to see why they can or cannot read it.</p><div class="bfl-chips" role="group" aria-label="Look as">' + D.roles.map(function (r) { return '<button type="button" class="bfl-chip' + (r.id === R.id ? ' on' : '') + '" data-bfl="role" data-id="' + esc(r.id) + '" aria-pressed="' + (r.id === R.id) + '">' + esc(r.n) + '</button>'; }).join('') + '</div><p>' + esc(R.says) + (R.role ? ' Pigment role: ' + esc(R.role) + '.' : '') + '</p>';
    h += '<div class="bfl-key">' + ['edit', 'editsome', 'read', 'some', 'blank', 'none'].filter(function (k) { return n[k]; }).map(function (k) { return '<span class="' + AC[k][1] + '"><i>' + AC[k][2] + '</i>' + AC[k][0] + ' <b>' + n[k].length + '</b></span>'; }).join('') + '</div>';
    if (openBlank.length) h += '<div class="bfl-note bad"><b>' + esc(openBlank.map(function (b) { return b.name; }).join(' and ')) + ' would show gaps</b><p>This person can open ' + (openBlank.length > 1 ? 'them' : 'it') + ', but ' + esc(bl.slice(0, 3).map(name).join(', ')) + (bl.length > 3 ? ' and ' + (bl.length - 3) + ' more' : '') + ' read' + (bl.length === 1 ? 's' : '') + ' pay per person, and read rights carry through formulas. The usual fix is RESETACCESSRIGHTS around the part that is already added up.</p><div class="bfl-bar"><button type="button" class="bfl-b" data-bfl="fixreset">Add the fix to my change list</button></div></div>';
    h += '<h4>Data rules in this sample</h4>' + D.rules.map(function (r) { return '<div class="bfl-row"><b>' + esc(r.n) + '</b><p>' + esc(r.metric || '') + (r.dims.length ? ' by ' + esc(r.dims.join(', ')) : '') + '. Applies to: ' + esc(r.on || r.ids.map(name).join(', ')) + '.</p></div>'; }).join('');
    h += '<p class="bfl-cap">When two rules meet, the stricter one wins. Test real access in Pigment with a test user before anyone relies on it.</p>';
    return h + liveBox('access', 'roles');
  }
  function vSettings() {
    var pick = S.pick.settings, cur = D.settings.filter(function (s) { return s.id === pick; })[0];
    if (cur) markAll(settingIds(cur), { c: 'pick' }); else D.settings.forEach(function (s) { markAll(settingIds(s), { c: 'on' }); });
    return '<p class="bfl-lead">Settings that change what the numbers do, and which blocks each one reaches.</p>' + D.settings.map(function (s) {
      var on = s.id === pick, ids = settingIds(s), v = s.auto === 'input' ? plural(ids.length, 'metric') : s.v;
      return '<div class="bfl-row' + (on ? ' on' : '') + '"><button type="button" class="bfl-rh" data-bfl="pick" data-id="' + esc(s.id) + '" aria-expanded="' + on + '"><span class="tx"><b>' + esc(s.n) + '</b><small>' + esc(v || '') + '</small></span>' + (s.edit ? tag(s.edit === 'draft' ? 'Draft here' : 'Change in Pigment', s.edit === 'draft' ? 'ok' : 'read') : '') + '</button>' +
        (on ? '<div class="bfl-in"><p>' + esc(s.does || '') + '</p>' + (s.where ? '<p class="bfl-cap">Lives in: ' + esc(s.where) + '</p>' : '') + (ids.length ? '<div class="bfl-chips">' + ids.map(function (i) { return chip(i, i === S.block); }).join('') + '</div>' : '') + (s.grid && hasGrid(s.grid) ? '<div class="bfl-bar"><button type="button" class="bfl-b" data-bfl="grid" data-id="' + esc(s.grid) + '">Open its grid</button></div>' : '') + '</div>' : '') + '</div>';
    }).join('') + liveBox('settings', 'scenarios');
  }
  function vOwners() {
    if (!D.people.length) return empty('owners', 'people</code> and <code>layers.owners');
    var pick = S.pick.owners, cnt = {}, solo = [], none = [];
    bf.BLOCKS.forEach(function (b) { var o = ownerOf(b.id); if (!o.dri) none.push(b.id); else { (cnt[o.dri] = cnt[o.dri] || []).push(b.id); if (!o.backup) solo.push(b.id); } S.marks[b.id] = { c: pick === '_solo' ? (o.dri && !o.backup ? 'warn' : null) : pick ? (o.dri === pick ? 'pick' : null) : 'on' }; if (!S.marks[b.id].c || !o.dri) delete S.marks[b.id]; });
    var h = '<p class="bfl-lead">One directly responsible individual (DRI) per block: the person who decides when it changes. Pick someone to see what they own.</p>' + D.people.map(function (p) {
      var on = p.id === pick, m = cnt[p.id] || [], bk = bf.BLOCKS.filter(function (b) { return ownerOf(b.id).backup === p.id; });
      return '<div class="bfl-row' + (on ? ' on' : '') + '"><button type="button" class="bfl-rh" data-bfl="pick" data-id="' + esc(p.id) + '" aria-expanded="' + on + '"><span class="av">' + esc(initials(p.n)) + '</span><span class="tx"><b>' + esc(p.n) + '</b><small>' + esc(p.t || '') + '</small></span><span class="nn">' + m.length + '</span></button>' + (on ? '<div class="bfl-in">' + (m.length ? '<div class="bfl-chips">' + m.map(function (i) { return chip(i, i === S.block); }).join('') + '</div>' : '<p>Owns nothing yet.</p>') + '<p class="bfl-cap">Backup for ' + plural(bk.length, 'block') + '.</p></div>' : '') + '</div>';
    }).join('');
    if (none.length) h += '<div class="bfl-note bad"><b>' + plural(none.length, 'block') + ' with no owner</b><div class="bfl-chips">' + none.map(function (i) { return chip(i); }).join('') + '</div></div>';
    if (solo.length) h += '<div class="bfl-row' + (pick === '_solo' ? ' on' : '') + '"><button type="button" class="bfl-rh" data-bfl="pick" data-id="_solo" aria-expanded="' + (pick === '_solo') + '"><span class="tx"><b>' + plural(solo.length, 'block') + ' with no backup</b><small>If the owner is away, nobody can say yes to a change</small></span></button></div>';
    return h;
  }
  function liveBox(layer, what) { return window.TLLive && TLLive.read ? '<details class="bfl-more" data-bfl-live="' + layer + '"><summary>Read the ' + what + ' in my own Pigment app</summary><div class="bfl-lv"></div></details>' : ''; }

  /* what this layer says about the block that was clicked */
  function blockCard(id) {
    var b = byId[id], L = S.layer, h = '<div class="bfl-card"><div class="bfl-ch"><div><b>' + esc(b.name) + '</b><small>' + esc(bf.TYPES[b.type].label) + '</small></div><button type="button" class="bfl-x sm" data-bfl="unblock" aria-label="Clear block">×</button></div>';
    if (L === 'stories') { var s = D.stories.filter(function (x) { return x.ids.indexOf(id) >= 0; }); h += s.length ? s.map(function (x) { return '<button type="button" class="bfl-ln" data-bfl="pick1" data-id="' + esc(x.id) + '"><b>' + esc(x.id) + '</b> ' + storyText(x) + '</button>'; }).join('') : '<p>No story names this block.</p>'; h += linkSelect(id); }
    if (L === 'flows') { var f = D.flows.filter(function (x) { return x.steps.some(function (y) { return y.a.concat(y.b).indexOf(id) >= 0; }); }); h += f.length ? f.map(function (x) { return '<button type="button" class="bfl-ln" data-bfl="pick1" data-id="' + esc(x.id) + '"><b>' + esc(x.n) + '</b> ' + esc(x.when || '') + '</button>'; }).join('') : '<p>No action touches it directly. It ' + (b.f ? 'recalculates when a block it reads changes.' : 'is not moved by any action listed here.') + '</p>'; }
    if (L === 'access' && role()) { var R = role(), A = access(R); h += '<ol class="bfl-gate">' + accessWhy(id, R, A).map(function (g, i) { return '<li class="' + g[0] + '" style="--i:' + i + '"><b>' + esc(g[1]) + '</b><p>' + esc(g[2]) + '</p></li>'; }).join('') + '</ol>'; }
    if (L === 'settings') { var t = D.settings.filter(function (x) { return settingIds(x).indexOf(id) >= 0; }); h += t.length ? t.map(function (x) { return '<button type="button" class="bfl-ln" data-bfl="pick1" data-id="' + esc(x.id) + '"><b>' + esc(x.n) + '</b> ' + esc(x.does || '') + '</button>'; }).join('') : '<p>No setting listed here reaches this block directly.</p>'; }
    if (L === 'owners' && D.people.length) { var o = ownerOf(id), p = person(o.dri), k = person(o.backup); h += '<p>' + (p ? '<b>' + esc(p.n) + '</b>, ' + esc(p.t || '') + '. ' : 'No owner. ') + (k ? 'Backup: ' + esc(k.n) + '.' : 'No backup.') + (o.draft ? ' ' + tag('Your draft', 'warn') : o.from === 'folder' && p ? ' Set on the whole folder.' : '') + '</p>' + ownerSelect(id, o); }
    return h + '<div class="bfl-bar">' + (canGrid(b) ? '<button type="button" class="bfl-b" data-bfl="grid" data-id="' + esc(id) + '">Open grid</button>' : '') + '<button type="button" class="bfl-b" data-bfl="inspect" data-id="' + esc(id) + '">Open in Inspector</button></div></div>';
  }
  function canGrid(b) { return !EXT[b.type] && (hasGrid(b.id) || shows(b).length > 0 || (D.project && b.type === 'metric' && !!(window.TLLive && TLLive.read))); }
  function ownerSelect(id, o) { return sel('data-bfl-own="' + esc(id) + '"', o.dri || '', (o.dri ? [] : [['', 'Pick a person']]).concat(D.people.map(function (p) { return [p.id, p.n]; })), 'Draft a new owner'); }
  function linkSelect(id) { var o = D.stories.filter(function (s) { return s.ids.indexOf(id) < 0; }); return o.length ? sel('data-bfl-link="' + esc(id) + '"', '', [['', 'Pick a story']].concat(o.map(function (s) { return [s.id, s.id + ' · ' + (s.want || s.text || '').slice(0, 60)]; })), 'Draft a link to a story') : ''; }
  function draftsHTML() {
    return S.drafts.length ? '<div class="bfl-draft"><details' + (S.dOpen ? ' open' : '') + '><summary>Change list · ' + plural(S.drafts.length, 'draft') + '</summary><ul>' + S.drafts.map(function (d) { return '<li><span>' + esc(d.text) + '</span><button type="button" class="bfl-x sm" data-bfl="undraft" data-id="' + esc(d.id) + '" aria-label="Remove this draft">×</button></li>'; }).join('') + '</ul><div class="bfl-bar"><button type="button" class="bfl-b pri" data-bfl="copy">Copy for Claude Code</button><button type="button" class="bfl-b" data-bfl="clear">Clear</button></div><p class="bfl-cap">' + (D.project ? 'Kept until you close this page.' : 'Kept in this browser only.') + ' Nothing changes in Pigment until someone applies it.</p></details></div>' : '';
  }

  /* ================= panel ================= */
  function build() {
    if (P) return; P = document.createElement('div'); P.className = 'bfl-panel'; P.hidden = true; P.setAttribute('role', 'dialog'); P.setAttribute('aria-modal', 'false'); P.setAttribute('aria-labelledby', 'bflH');
    P.innerHTML = '<div class="bfl-hd"><h2 id="bflH">Layers</h2><button type="button" class="bfl-x" data-bfl="close" aria-label="Close layers">×</button></div><div class="bfl-tabs" role="tablist" aria-label="Layers">' + LAYERS.map(function (l) { return '<button type="button" role="tab" class="bfl-tab" id="bflT-' + l[0] + '" aria-controls="bflBody" data-bfl="layer" data-id="' + l[0] + '">' + l[1] + '</button>'; }).join('') + '</div><div class="bfl-pin"></div><div class="bfl-bd" id="bflBody" role="tabpanel"></div><div class="bfl-ft"></div>';
    document.body.appendChild(P);
    P.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      var t = e.target.closest('.bfl-tab'); if (t && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); e.stopPropagation(); var i = LAYERS.findIndex(function (l) { return l[0] === S.layer; }), n = LAYERS[(i + (e.key === 'ArrowRight' ? 1 : LAYERS.length - 1)) % LAYERS.length][0]; setLayer(n); q('#bflT-' + n).focus(); }
    });
    P.addEventListener('change', function (e) {
      var t = e.target;
      if (t.dataset.bflPin) { if (t.checked) S.pins[t.dataset.bflPin] = 1; else delete S.pins[t.dataset.bflPin]; paint(); }
      else if (t.dataset.bflOwn && t.value) { draftOwnerSet(t.dataset.bflOwn, t.value); draw(true); }
      else if (t.dataset.bflLink && t.value) { var id = t.dataset.bflLink; addDraft({ id: 'link:' + id + ':' + t.value, kind: 'link', block: id, text: 'Map ' + name(id) + ' to story ' + t.value + ' in the spec.' }); say('Drafted. It is on your change list.'); draw(true); }
    });
    P.addEventListener('toggle', function (e) { var d = e.target; if (d.dataset && d.dataset.bflLive && d.open) liveLayer(q('.bfl-lv', d), d.dataset.bflLive); if (d.parentNode && d.parentNode.className === 'bfl-draft') S.dOpen = d.open; }, true);
  }
  function draftOwnerSet(id, to) {
    var o = D.owners.blocks[id] || D.owners.folders[byId[id].folder] || []; dropDraft('owner:' + id);
    if (o[0] === to) { say('Back to the original owner.'); return; }
    addDraft({ id: 'owner:' + id, kind: 'owner', block: id, to: to, text: 'Change the owner of ' + name(id) + (o[0] && person(o[0]) ? ' from ' + person(o[0]).n : '') + ' to ' + person(to).n + '.' }); say('Drafted. It is on your change list.');
  }
  function open(layer, item) {
    if (!D && !load()) return false;
    build(); if (window.TLViews && TLViews._state && TLViews._state().open) TLViews.close();
    if (layer && LAYERS.some(function (l) { return l[0] === layer; })) S.layer = layer;
    if (item) S.pick[S.layer] = item;
    var was = S.open; S.open = true; P.hidden = false; document.documentElement.classList.add('bfl-open');
    var b = q('#bflBtn'); if (b) b.setAttribute('aria-expanded', 'true');
    if (!was) { var l = q('#lvl'); if (l && +l.value < 4) { l.value = '4'; l.dispatchEvent(new Event('input', { bubbles: true })); } watch(); setTimeout(fit, 420); setTimeout(function () { var t = q('#bflT-' + S.layer); if (t && S.open) t.focus({ preventScroll: true }); }, 30); }
    draw(); return true;
  }
  function close() { if (!S.open) return; stop(); S.open = false; P.hidden = true; S.marks = {}; S.block = null; clear(); document.documentElement.classList.remove('bfl-open'); var b = q('#bflBtn'); if (b) { b.setAttribute('aria-expanded', 'false'); b.focus({ preventScroll: true }); } setTimeout(function () { var f = q('#zFit'); if (f && !S.open) f.click(); }, 420); }
  function setLayer(l) { stop(); S.layer = l; draw(); }
  function fit() { if (!S.open) return; var ids = S.pick[S.layer] ? Object.keys(S.marks).filter(function (i) { return S.marks[i].c === 'pick' || S.pick[S.layer]; }) : []; if (ids.length && bf.fitIds) bf.fitIds(ids); else { var f = q('#zFit'); if (f) f.click(); } }
  function draw(keep) {
    if (!S.open) return; var bd = q('#bflBody'), y = bd.scrollTop, act = document.activeElement, fk = act && P.contains(act) ? (act.dataset.bfl ? '[data-bfl="' + act.dataset.bfl + '"]' + (act.dataset.id ? '[data-id="' + cssId(act.dataset.id) + '"]' : '') + (act.dataset.i ? '[data-i="' + act.dataset.i + '"]' : '') : null) : null;
    S.marks = {};
    P.querySelectorAll('.bfl-tab').forEach(function (t) { var on = t.dataset.id === S.layer; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; });
    bd.setAttribute('aria-labelledby', 'bflT-' + S.layer);
    var others = LAYERS.filter(function (l) { return l[0] !== S.layer; });
    q('.bfl-pin', P).innerHTML = '<span>Also show on blocks:</span>' + others.map(function (l) { return '<label><input type="checkbox" data-bfl-pin="' + l[0] + '"' + (S.pins[l[0]] ? ' checked' : '') + '>' + l[1].replace('Actions and flows', 'Actions').replace('User stories', 'Stories').replace('Access rights', 'Access') + '</label>'; }).join('');
    var body = ({ stories: vStories, flows: vFlows, access: vAccess, settings: vSettings, owners: vOwners })[S.layer]();
    bd.innerHTML = (S.block && byId[S.block] ? blockCard(S.block) : '') + body + (D.project ? '' : '<p class="bfl-src">Sample people, rules and stories for the sample model. None of them are real.</p>');
    q('.bfl-ft', P).innerHTML = draftsHTML(); bd.scrollTop = keep ? y : 0;
    if (fk) { var f = q(fk, P); if (f) f.focus({ preventScroll: true }); }
    paint();
  }
  function drawCount() { if (S.open && P) q('.bfl-ft', P).innerHTML = draftsHTML(); }

  /* ---------- marks on the map ---------- */
  function clear() { document.querySelectorAll('.ent[data-bfl]').forEach(function (e) { e.removeAttribute('data-bfl'); e.removeAttribute('data-bfl-b'); }); document.documentElement.classList.remove('bfl-on'); }
  function paint() {
    if (!S.open) return; if (moB) moB.disconnect(); clear(); document.documentElement.classList.add('bfl-on');
    var pins = LAYERS.map(function (l) { return l[0]; }).filter(function (l) { return l === S.layer || S.pins[l]; });
    document.querySelectorAll('.ent.node[data-key^="B:"]').forEach(function (el) {
      var id = el.getAttribute('data-key').slice(2), m = S.marks[id]; if (!byId[id]) return;
      if (S.block === id) el.setAttribute('data-bfl', 'pick'); else if (m && m.c) el.setAttribute('data-bfl', m.c);
      if (!m && S.block !== id) return;
      var t = pins.map(function (l) { return badge(l, id); }).filter(Boolean).join(' · '); if (t) el.setAttribute('data-bfl-b', t);
    });
    if (moB) moB.observe(q('#layerFront').parentNode, { childList: true, subtree: true });
  }
  var moB = null, moT = 0;
  function watch() { if (moB || !window.MutationObserver || !q('#layerFront')) return; moB = new MutationObserver(function () { if (!S.open) return; clearTimeout(moT); moT = setTimeout(paint, 80); }); moB.observe(q('#layerFront').parentNode, { childList: true, subtree: true }); }

  /* ---------- play: move symbols along the flow, or up through a story's blocks ---------- */
  function route() {
    if (S.layer === 'flows') { var f = D.flows.filter(function (x) { return x.id === S.pick.flows; })[0]; return f ? f.steps.map(function (s, i) { return { i: i, a: s.a, b: s.b }; }) : []; }
    var s = D.stories.filter(function (x) { return x.id === S.pick.stories; })[0]; if (!s) return [];
    /* a story: every real link between its blocks, upstream first */
    var depth = {}, dep = function (id, seen) { if (depth[id] != null) return depth[id]; if (seen[id]) return 0; seen[id] = 1; var d = 0; (byId[id].deps || []).forEach(function (x) { if (byId[x]) d = Math.max(d, dep(x, seen) + 1); }); return (depth[id] = d); }; s.ids.forEach(function (i) { dep(i, {}); });
    return s.ids.slice().sort(function (a, b) { return depth[a] - depth[b]; }).map(function (id) { return { i: -1, a: (byId[id].deps || []).filter(function (d) { return s.ids.indexOf(d) >= 0; }), b: [id] }; }).filter(function (x) { return x.a.length; });
  }
  function stop() { S.playing = false; S.step = -1; clearTimeout(playT); if (bf.stopMotion) bf.stopMotion(); }
  function play() {
    if (S.playing) { stop(); draw(true); return; }
    var L = route(); if (!L.length) { say('These blocks are not linked to each other directly.'); return; }
    S.playing = true; S.block = null; fit(); var i = 0;
    var next = function () {
      if (!S.playing || !S.open) return; if (i >= L.length) { stop(); draw(true); return; }
      var s = L[i++]; S.step = s.i; draw(true); var on = P.querySelector('.bfl-steps li.on'); if (on) on.scrollIntoView({ block: 'nearest' });
      if (s.i < 0) { S.marks[s.b[0]] = { c: 'hot' }; s.a.forEach(function (x) { S.marks[x] = { c: 'hot' }; }); paint(); }
      flyAll(s, 0, function () { playT = setTimeout(next, RM.matches ? 1400 : 650); });
    };
    playT = setTimeout(next, 650);
  }
  /* everything a step moves sets off together; the step then waits long enough to read what the block does with it */
  function flyAll(s, k, done) {
    var from = s.a.filter(function (x) { return byId[x]; }), to = s.b.filter(function (x) { return byId[x]; }), wait = 60; if (!S.playing) return; if (!from.length || !to.length || !bf.hop) { done(); return; }
    bf.stopMotion(); if (bf.fitIds) bf.fitIds(from.concat(to)); var best = null, pairs = to.map(function (b, i) { var src = to.length === 1 ? from : [from[Math.min(i, from.length - 1)]], w = FlowMarks.op(byId[b], src.map(function (x) { return byId[x]; }), byId).weight; if (!best || w > best.w) best = { b: b, w: w }; return [src, b]; });
    pairs.forEach(function (p, i) { var o = bf.hop(p[0], p[1], { ms: 1000, delay: i * 160, equal: true, card: p[1] === best.b }); if (o) wait = Math.max(wait, 1100 + i * 160 + (p[1] === best.b ? [0, 1300, 2600, 3600][o.weight] : 0)); });
    playT = setTimeout(done, wait);
  }

  /* ================= clicks ================= */
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-bfl]:not(.ent)');
    if (!t) { onMap(e); return; }
    if (t.tagName === 'SELECT') return; var a = t.dataset.bfl, id = t.dataset.id;
    if (a === 'close') close(); else if (a === 'layer') setLayer(id);
    else if (a === 'pick' || a === 'pick1') { stop(); S.pick[S.layer] = a === 'pick' && S.pick[S.layer] === id ? null : id; if (a === 'pick1') S.block = null; draw(a === 'pick'); setTimeout(fit, 30); }
    else if (a === 'role') { S.role = id; draw(true); }
    else if (a === 'block') { stop(); S.block = id; draw(); if (bf.fitIds) bf.fitIds([id].concat(byId[id].deps || [], users[id] || [])); }
    else if (a === 'unblock') { S.block = null; draw(true); }
    else if (a === 'play') play();
    else if (a === 'step') { var f = D.flows.filter(function (x) { return x.id === S.pick.flows; })[0], i = +t.dataset.i; stop(); S.step = i; draw(true); S.playing = true; flyAll({ a: f.steps[i].a, b: f.steps[i].b }, 0, function () { S.playing = false; draw(true); }); }
    else if (a === 'plan') { close(); bf.openPlan(id); }
    else if (a === 'grid') openGrid(id); else if (a === 'gx') closeGrid();
    else if (a === 'gtab') { S.G.cur = id; drawGrid(); } else if (a === 'src') { S.G.live = !!t.dataset.v; drawGrid(); }
    else if (a === 'inspect') { close(); bf.selectBlock(id); }
    else if (a === 'openlayer') open(t.dataset.layer, id || null) && t.dataset.block && (S.block = t.dataset.block, draw());
    else if (a === 'undraft') { S.dOpen = true; dropDraft(id); draw(true); } else if (a === 'clear') { S.drafts = []; saveDrafts(); draw(true); } else if (a === 'copy') copy(t);
    else if (a === 'fixreset') { var R = role(), A = access(R), first = bf.BLOCKS.filter(function (b) { return A[b.id].s === 'blank' && payIds().indexOf(A[b.id].from) >= 0; }); first.forEach(function (b) { addDraft({ id: 'reset:' + b.id, kind: 'formula', block: b.id, text: 'In ' + b.name + ', wrap the part that reads ' + name(A[b.id].from) + ' in RESETACCESSRIGHTS, after it is added up, so the total shows without pay per person. Check with ' + ((person(ownerOf(b.id).dri) || {}).n || 'the owner') + ' first.' }); }); S.dOpen = true; draw(true); say('Added to your change list.'); }
  }, true);
  function onMap(e) {
    if (!S.open || !e.target.closest || X && !X.hidden) return;
    if (e.target.closest('[data-act="fs"],[data-act="pg"]')) return;
    var el = e.target.closest('.ent[data-key^="B:"]'); if (!el) return; var id = el.getAttribute('data-key').slice(2); if (!byId[id]) return;
    e.stopPropagation(); e.preventDefault(); stop(); S.block = id; draw();
  }
  document.addEventListener('dblclick', function (e) { var el = e.target.closest && e.target.closest('.ent.node[data-key^="B:"]'); if (!el || !D || document.querySelector('#player:not([hidden])')) return; var id = el.getAttribute('data-key').slice(2); if (byId[id] && canGrid(byId[id])) { e.preventDefault(); e.stopPropagation(); openGrid(id); } }, true);

  /* ================= Inspector sections ================= */
  function inspector(b) {
    if (!D && !load()) return ''; if (!byId[b.id]) return '';
    var id = b.id, h = '';
    if (canGrid(b)) {
      var sh = hasGrid(id) ? null : shows(b);
      h += '<section class="sec bfl-sec"><h3 class="sec-h">' + (sh ? 'What it shows' : 'Grid view') + '<span>' + (D.project ? '' : 'Sample') + '</span></h3>' +
        (sh && sh.length ? '<div class="bfl-chips">' + sh.map(function (i) { return '<button type="button" class="bfl-chip" data-bfl="grid" data-id="' + esc(i) + '">' + esc(name(i)) + '</button>'; }).join('') + '</div>' : D.grids[id] ? gridTable(id, pivotOf(id), null, true) : D.lists[id] ? listTable(id, null, true) : '<p class="bfl-cap">Open the grid to read this block’s view from your own Pigment app.</p>') +
        '<button type="button" class="bfl-b" data-bfl="grid" data-id="' + esc(id) + '">Open full grid</button></section>';
    }
    var row = function (layer, k, v) { return v ? '<button type="button" class="bfl-ln" data-bfl="openlayer" data-layer="' + layer + '" data-block="' + esc(id) + '"><small>' + k + '</small>' + v + '</button>' : ''; };
    var st = D.stories.filter(function (s) { return s.ids.indexOf(id) >= 0; }), fl = D.flows.filter(function (f) { return f.steps.some(function (s) { return s.a.concat(s.b).indexOf(id) >= 0; }); }), se = D.settings.filter(function (s) { return settingIds(s).indexOf(id) >= 0; }), p = D.people.length ? person(ownerOf(id).dri) : null, no = D.roles.filter(function (r) { var s = access(r)[id].s; return s === 'none' || s === 'blank'; });
    var body = row('owners', 'Owner', p ? esc(p.n) : '') + row('stories', 'Stories', st.length ? st.map(function (s) { return esc(s.id); }).join(', ') : '') + row('flows', 'Moved by', fl.length ? fl.map(function (f) { return esc(f.n); }).join(', ') : '') + row('access', 'Access', D.roles.length && !EXT[b.type] ? (no.length ? 'Hidden or blank for ' + esc(no.map(function (r) { return r.n; }).join(', ')) : 'Every sample role can read it') : '') + row('settings', 'Settings', se.length ? se.map(function (s) { return esc(s.n); }).join(', ') : '');
    return h + (body ? '<section class="sec bfl-sec"><h3 class="sec-h">Around this block<span>Layers</span></h3>' + body + '</section>' : '');
  }
  function refreshInspector() { var t = q('.ptab[data-tab="inspect"].on'); if (t && q('.app.panel-open')) t.click(); }

  /* ================= style ================= */
  var CSS = '.bfl-panel,.bfl-ov{font:14px/1.5 var(--font);color:var(--fg)}.bfl-panel button,.bfl-ov button,.bfl-sec button{font:inherit;color:inherit;cursor:pointer}\
.bfl-panel{position:fixed;top:0;right:0;bottom:0;width:min(420px,40vw);z-index:60;background:var(--surface);border-left:1px solid var(--border);box-shadow:var(--shadow-md);display:flex;flex-direction:column}.bfl-panel[hidden],.bfl-ov[hidden]{display:none}\
.bfl-hd{display:flex;align-items:center;gap:12px;padding:14px 16px 8px}.bfl-hd h2{margin:0;font-size:18px;line-height:24px;font-weight:600;overflow-wrap:anywhere}.bfl-hd p{margin:0;color:var(--fg-2);font-size:13px}.bfl-hd>:first-child{flex:1;min-width:0}\
.bfl-x{border:0;background:none;padding:0;text-align:center;width:36px;height:36px;border-radius:8px;font-size:20px!important;line-height:1;color:var(--fg-2)!important;flex:none}.bfl-x.sm{width:26px;height:26px;font-size:16px!important}.bfl-x:hover{background:var(--wash-2)}\
.bfl-tabs{display:flex;flex-wrap:wrap;gap:4px;padding:0 14px 10px}.bfl-tab{border:1px solid transparent;background:none;border-radius:8px;padding:6px 10px;font-weight:500!important;color:var(--fg-2)!important}.bfl-tab:hover{background:var(--wash)}.bfl-tab[aria-selected=true]{background:var(--brand-10);color:var(--brand-ink)!important}\
.bfl-pin{display:flex;flex-wrap:wrap;gap:3px 12px;padding:8px 16px;border-block:1px solid var(--border);background:var(--bg);font-size:12px;color:var(--fg-2)}.bfl-pin label{display:inline-flex;align-items:center;gap:5px;cursor:pointer;min-height:22px}.bfl-pin input{accent-color:var(--brand);margin:0}\
.bfl-bd{flex:1;overflow:auto;padding:14px 16px 24px;overscroll-behavior:contain}.bfl-bd h4,.bfl-in h4{margin:14px 0 6px;font-size:13px;font-weight:600}.bfl-bd p{margin:0 0 8px}.bfl-lead{color:var(--fg-2);margin-bottom:12px!important}\
.bfl-row{border:1px solid var(--border);border-radius:8px;background:var(--bg);margin:0 0 8px;padding:9px 12px}.bfl-row:has(>.bfl-rh){padding:0}.bfl-row p{margin:2px 0 0;font-size:13px;color:var(--fg-2)}.bfl-row.on{border-color:var(--brand)}\
.bfl-rh{display:flex;gap:10px;align-items:flex-start;width:100%;border:0;background:none;padding:10px 12px;text-align:left;border-radius:8px}.bfl-rh:hover{background:var(--wash)}.bfl-rh .tx{flex:1;min-width:0}.bfl-rh small,.bfl-steps small,.bfl-ch small{display:block;color:var(--fg-2);font-size:12px}.bfl-rh .k{font:500 12px/21px var(--mono);color:var(--fg-2);flex:none}.bfl-rh .nn{font-weight:600;font-variant-numeric:tabular-nums}.bfl-rh b,.bfl-row>b{font-weight:600}\
.bfl-rh .av{width:30px;height:30px;border-radius:50%;background:var(--wash-2);display:grid;place-items:center;font-size:12px;font-weight:600;flex:none;align-self:center}\
.bfl-in{padding:0 12px 12px}.bfl-in ul{margin:0 0 8px;padding-left:18px;font-size:13px}.bfl-in>p:first-child{margin-top:0}\
.bfl-tag{flex:none;font-size:11.5px;line-height:20px;padding:0 8px;border-radius:999px;background:var(--wash-2);color:var(--fg-2);white-space:nowrap}.bfl-tag.ok{background:var(--pos-10);color:var(--pos-ink)}.bfl-tag.warn{background:var(--cau-10);color:var(--cau-ink)}.bfl-tag.bad{background:var(--neg-10);color:var(--neg-ink)}\
.bfl-chips{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}.bfl-chip{border:1px solid var(--border-2);background:var(--surface);border-radius:6px;padding:3px 9px;font-size:12.5px!important;text-align:left;overflow-wrap:anywhere;max-width:100%}.bfl-chip:hover{border-color:var(--fg-3)}.bfl-chip.on{border-color:var(--brand);background:var(--brand-10);color:var(--brand-ink)!important;font-weight:500!important}\
.bfl-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}.bfl-bar .bfl-cap{margin:0}.bfl-b{border:1px solid var(--border-2);background:var(--surface);border-radius:8px;padding:6px 12px;font-weight:500!important;font-size:13px!important}.bfl-b:hover{background:var(--wash-2)}.bfl-b.pri{background:var(--btn);border-color:var(--btn);color:var(--btn-fg)!important}.bfl-b.pri:hover{filter:brightness(.94)}\
.bfl-cap,.bfl-src{font-size:12px!important;line-height:17px!important;color:var(--fg-2)!important;margin:6px 0!important}.bfl-src{margin-top:12px!important}\
.bfl-steps{list-style:none;counter-reset:s;margin:0;padding:0}.bfl-steps li{counter-increment:s}.bfl-steps button{display:grid;grid-template-columns:22px minmax(0,1fr);width:100%;text-align:left;border:0;background:none;padding:6px;border-radius:6px}.bfl-steps button::before{content:counter(s);font-variant-numeric:tabular-nums;color:var(--fg-2);grid-row:1/3}.bfl-steps b{font-weight:500;font-size:13.5px}.bfl-steps small{overflow-wrap:anywhere}.bfl-steps button:hover{background:var(--wash)}.bfl-steps li.on button{background:var(--brand-10)}.bfl-steps li.on button::before{color:var(--brand-ink);font-weight:600}.bfl-steps li.calc b{font-weight:400;color:var(--fg-2)}\
.bfl-key{display:grid;grid-template-columns:1fr 1fr;gap:5px 14px;margin:10px 0 12px;font-size:12.5px}.bfl-key span{display:flex;align-items:center;gap:7px}.bfl-key b{margin-left:auto;font-variant-numeric:tabular-nums}.bfl-key i{font-style:normal;width:20px;height:18px;border-radius:5px;display:grid;place-items:center;font-size:11px;font-weight:600;background:var(--wash-2)}.bfl-key .ok i{background:var(--pos-20);color:var(--pos-ink)}.bfl-key .warn i{background:var(--cau-20);color:var(--cau-ink)}.bfl-key .bad i{background:var(--neg-20);color:var(--neg-ink)}\
.bfl-note{border:1px solid var(--border);border-radius:8px;padding:10px 12px;margin:10px 0;background:var(--bg)}.bfl-note b{font-weight:600}.bfl-note p{margin:3px 0 0;font-size:13px}.bfl-note.bad{background:var(--neg-10);border-color:var(--neg-20)}\
.bfl-more{margin:12px 0;border-top:1px solid var(--border);padding-top:10px;font-size:13px}.bfl-more summary,.bfl-fx summary,.bfl-draft summary{cursor:pointer;font-weight:500}.bfl-more>p,.bfl-more>div{margin-top:8px}\
.bfl-card{border:1px solid var(--brand);border-radius:8px;padding:10px 12px;margin:0 0 14px;background:var(--bg)}.bfl-ch{display:flex;gap:8px;align-items:flex-start;margin-bottom:6px}.bfl-ch>div{flex:1;min-width:0;overflow-wrap:anywhere}.bfl-ch b{font-weight:600}\
.bfl-ln{display:block;width:100%;text-align:left;border:0;background:none;border-radius:6px;padding:6px 8px;margin:0 -8px 2px;font-size:13px!important}.bfl-ln:hover{background:var(--wash-2)}.bfl-ln small{display:inline-block;min-width:68px;color:var(--fg-2);font-size:12px}.bfl-ln b{font-weight:600}\
.bfl-gate{list-style:none;margin:4px 0 0;padding:0}.bfl-gate li{position:relative;padding:0 0 10px 26px;animation:bflgate .35s ease-out both;animation-delay:calc(var(--i)*.32s)}.bfl-gate li::before{content:"✓";position:absolute;left:0;top:1px;width:18px;height:18px;border-radius:50%;display:grid;place-items:center;font-size:11px;font-weight:700;background:var(--pos-20);color:var(--pos-ink)}.bfl-gate li:not(:last-child)::after{content:"";position:absolute;left:8.5px;top:21px;bottom:1px;width:1px;background:var(--border-2)}.bfl-gate li.warn::before{content:"½";background:var(--cau-20);color:var(--cau-ink)}.bfl-gate li.bad::before{content:"✕";background:var(--neg-20);color:var(--neg-ink)}.bfl-gate li.off::before{content:"–";background:var(--wash-2);color:var(--fg-2)}.bfl-gate b{font-weight:600;font-size:13.5px}.bfl-gate p{margin:0!important;font-size:13px;color:var(--fg-2)}@keyframes bflgate{from{opacity:0;transform:translateY(-5px)}}\
.bfl-f{display:inline-flex;flex-direction:column;gap:3px;font-size:12px;color:var(--fg-2);min-width:0}.bfl-f select{font:inherit;font-size:13px;color:var(--fg);background:var(--surface);border:1px solid var(--border-2);border-radius:7px;padding:6px 8px;max-width:100%}.bfl-ctl{display:flex;flex-wrap:wrap;gap:10px 12px;margin:0 0 12px}\
.bfl-ft:not(:empty){border-top:1px solid var(--border);padding:10px 16px;max-height:45%;overflow:auto;background:var(--bg)}.bfl-draft ul{list-style:none;margin:8px 0;padding:0;font-size:13px}.bfl-draft li{display:flex;gap:6px;align-items:flex-start;padding:5px 0;border-bottom:1px solid var(--border)}.bfl-draft li span{flex:1;overflow-wrap:anywhere}\
.bfl-ov{position:fixed;inset:0;z-index:2147483000;background:rgba(31,30,29,.36);display:grid;place-items:center;padding:20px}.bfl-win{width:min(980px,100%);max-height:100%;display:flex;flex-direction:column;background:var(--surface);border:1px solid var(--border);border-radius:12px;box-shadow:var(--shadow-lg);overflow:hidden}.bfl-gb{overflow:auto;padding:4px 16px 16px}\
.bfl-seg{display:inline-flex;border:1px solid var(--border-2);border-radius:8px;padding:2px;margin:0 0 12px}.bfl-seg button{border:0;background:none;border-radius:6px;padding:5px 12px;font-size:13px}.bfl-seg button[aria-pressed=true]{background:var(--wash-2);font-weight:600}\
.bfl-gw{overflow:auto;border:1px solid var(--border);border-radius:8px;max-height:52vh}.bfl-g{border-collapse:separate;border-spacing:0;width:100%;font-size:13px;font-variant-numeric:tabular-nums;background:var(--surface)}.bfl-g th,.bfl-g td{padding:7px 12px;text-align:right;white-space:nowrap;border-bottom:1px solid var(--border);border-right:1px solid var(--border)}.bfl-g tr>:last-child{border-right:0}.bfl-g tbody:last-child tr:last-child>*,.bfl-g tfoot tr:last-child>*{border-bottom:0}.bfl-g thead th{position:sticky;top:0;background:var(--surface-2);font-weight:500;color:var(--fg-2);z-index:1}.bfl-g .cn,.bfl-g tbody th,.bfl-g tfoot th{text-align:left;position:sticky;left:0;background:var(--surface-2);font-weight:500}.bfl-g .cn{z-index:2}.bfl-g .cn span{float:right;margin-left:16px;font-weight:400}.bfl-g .tx{text-align:left}.bfl-g.ls thead th{text-align:left}.bfl-g .nil{color:var(--fg-3);font-size:12px}.bfl-g .t,.bfl-g tfoot td,.bfl-g tfoot th{font-weight:600;background:var(--surface-2)}\
.bfl-g td.in{padding:0}.bfl-g td.in input{font:inherit;color:var(--t-dim-ink);width:100%;min-width:84px;box-sizing:border-box;border:0;background:none;text-align:right;padding:7px 12px}.bfl-g td.in input:hover{background:var(--wash)}.bfl-g td.dr input{background:var(--cau-10);color:var(--cau-ink);font-weight:600}\
.bfl-gw.mini{max-height:none;margin-bottom:6px}.mini .bfl-g{font-size:12px}.mini .bfl-g th,.mini .bfl-g td{padding:4px 8px}.mini .bfl-g .cn span{display:none}.bfl-sec .bfl-b{margin-top:4px}\
.bfl-tie{font-size:13px;margin:8px 0 0;color:var(--fg-2)}.bfl-tie.ok{color:var(--pos-ink)}.bfl-tie.bad{color:var(--neg-ink)}.bfl-tie.warn{color:var(--cau-ink)}.bfl-blank{border-radius:8px;background:var(--neg-10);padding:12px;margin:10px 0!important}.bfl-fx{margin:12px 0 0;font-size:13px}.bfl-fx pre{font:12.5px/1.55 var(--mono);background:var(--surface-2);border-radius:8px;padding:10px 12px;margin:8px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}\
.bfl-panel :focus-visible,.bfl-ov :focus-visible,.bfl-sec :focus-visible{outline:2px solid var(--brand);outline-offset:1px}\
html.bfl-on .ent.node:not([data-bfl]){filter:grayscale(1) opacity(.32)}.ent.node[data-bfl]{outline:2px solid var(--border-2);outline-offset:2px}.ent.node[data-bfl=ok]{outline-color:var(--pos)}.ent.node[data-bfl=warn]{outline-color:var(--cau)}.ent.node[data-bfl=bad]{outline-color:var(--neg)}.ent.node[data-bfl=bad]>*{opacity:.55}.ent.node[data-bfl=pick]{outline:2.5px solid var(--brand)}.ent.node[data-bfl=hot]{outline:3px solid var(--brand);box-shadow:0 0 0 7px var(--brand-20)}\
.ent.node[data-bfl-b]::before{content:attr(data-bfl-b);position:absolute;top:-11px;right:6px;height:17px;padding:0 6px;border-radius:999px;background:var(--fg-2);color:var(--surface);font:600 10.5px/17px var(--font);white-space:nowrap;z-index:5;pointer-events:none;box-shadow:0 0 0 1.5px var(--canvas)}.ent.node[data-bfl=pick]::before,.ent.node[data-bfl=hot]::before{background:var(--brand);color:var(--btn-fg)}.ent.node[data-bfl=ok]::before{background:var(--pos)}.ent.node[data-bfl=warn]::before{background:var(--cau-ink)}.ent.node[data-bfl=bad]::before{background:var(--neg)}\
@media (min-width:721px){html.bfl-open .app{margin-right:min(420px,40vw);--tree-cur:var(--rail)}html.bfl-open .tree>:not(.rail):not(.rz){display:none}html.bfl-open .tree .rail{display:flex}html.bfl-open .app .panel{display:none}}\
@media (max-width:720px){.bfl-panel{top:auto;left:0;width:auto;height:58vh;border-left:0;border-top:1px solid var(--border);border-radius:14px 14px 0 0}html.bfl-open .app{height:42vh}.bfl-tabs{flex-wrap:nowrap;overflow-x:auto}.bfl-tab{flex:none}.bfl-ov{padding:0}.bfl-win{height:100%;border-radius:0;border:0}#bflBtn .lbl{display:none}}\
@media (prefers-reduced-motion:reduce){.bfl-gate li{animation:none}}';

  /* ================= mount ================= */
  function mount() {
    var pb = q('#plansBtn'); if (!window.__blockflow || !pb || !load()) return false;
    var s = document.createElement('style'); s.id = 'bfl-css'; s.textContent = CSS; document.head.appendChild(s);
    var b = document.createElement('button'); b.type = 'button'; b.id = 'bflBtn'; b.className = pb.className.replace(/\b(plans-btn|on)\b/g, ''); b.style.marginRight = '4px'; b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', 'Layers'); b.title = 'User stories, actions and flows, access rights, settings and owners, on the same map';
    b.innerHTML = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 2l6 3-6 3-6-3zM2 8l6 3 6-3M2 11l6 3 6-3" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg><span class="lbl">Layers</span>';
    b.addEventListener('click', function () { if (S.open) close(); else open(); });
    var v = q('#tlvBtn'); pb.parentNode.insertBefore(b, v || pb);
    /* only one side panel at a time, and layers step aside when a build plan plays */
    document.addEventListener('click', function (e) { if (S.open && e.target.closest && e.target.closest('#tlvBtn,#plansBtn,#walkBtn,[data-act="walk"]')) { stop(); S.open = false; P.hidden = true; S.marks = {}; clear(); document.documentElement.classList.remove('bfl-open'); b.setAttribute('aria-expanded', 'false'); } }, true);
    refreshInspector(); return true;
  }
  function tryMount(n) { if (mount() || n > 60) return; setTimeout(function () { tryMount(n + 1); }, 200); }
  window.BFLayers = { open: open, close: close, grid: openGrid, inspector: inspector, changes: draftText, layers: function () { return D; }, _s: S };
  tryMount(0);
})();
