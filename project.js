/* Tracer: the current model (core).

   One Tracer copy serves one client. This file holds that client's models, the switcher at the top of the menu, and
   the model every page shows. The list comes from three places:
     - engagement/tracer.config.js   the client's own models: a file in engagement/, or a Pigment app read live
     - shared/tracer-config.js       the built-in samples
     - this tab                      a file someone opens, or an app they read, while the page is open

   A model is held as one cleaned "project" object. Pages ask for it in the shape they were built for:
       window.parent.TLModels.forPage('formula-stats')      see shared/model-adapters.js
   and Blockflow, Build Studio and Spec to build read window.parent.__tlProject (null means their built-in sample).

   Opened files and live reads stay in this tab's memory: never in the artifact's files, database or localStorage.
   Only the id of a listed model is remembered. Every string is cleaned before use: ids keep only safe characters,
   text loses < > " and `, and only formula fields keep their own characters. */
(function () {
  'use strict';
  var FORMULA = { f: 1, after: 1, before: 1, formula: 1 };
  var IDS = { id: 1, folder: 1, stage: 1, sys: 1, deps: 1, ids: 1, focus: 1, target: 1, addDeps: 1, outputs: 1, removeDeps: 1, links: 1, block: 1 };
  var safeId = function (s) { return typeof s === 'string' && /^[A-Za-z0-9_.\-]{1,80}$/.test(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  function clean(v, key, depth) {
    if (depth > 12) return undefined;
    if (typeof v === 'string') {
      if (IDS[key]) return safeId(v) ? v : undefined;
      if (FORMULA[key]) return v.slice(0, 20000);
      return v.replace(/</g, '‹').replace(/>/g, '›').replace(/"/g, '”').replace(/`/g, '\'').slice(0, 4000);
    }
    if (typeof v === 'number') return isFinite(v) ? v : undefined;
    if (typeof v === 'boolean' || v === null) return v;
    if (Array.isArray(v)) return v.slice(0, 5000).map(function (x) { return clean(x, key, depth + 1); }).filter(function (x) { return x !== undefined; });
    if (typeof v === 'object') {
      var o = {};
      Object.keys(v).slice(0, 200).forEach(function (k) {
        if (!/^[A-Za-z_][A-Za-z0-9_]{0,40}$/.test(k) && !/^[a-z]+>[a-z]+$/.test(k)) return;
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
        var c = clean(v[k], k, depth + 1); if (c !== undefined) o[k] = c;
      });
      return o;
    }
    return undefined;
  }

  /* generic layout for projects that do not bring their own systems and stages */
  var DEF_SYSTEMS = [
    { id: 'erp', name: 'Source systems', sub: 'Where records are created', mark: 'SRC', tone: 't-ext' },
    { id: 'dw', name: 'Data warehouse', sub: 'Landed and modeled tables', mark: 'DW', tone: 't-wh' },
    { id: 'epm', name: 'Pigment', sub: 'EPM application', mark: 'P', tone: 't-met' },
    { id: 'ai', name: 'Claude', sub: 'Analysis layer · reads Pigment through MCP', mark: 'AI', tone: 't-ai' }
  ];
  var DEF_STAGES = [
    ['erp', 'erp', 't-ext-soft', 'Record', 'Records are created in the source systems.'],
    ['warehouse', 'dw', 't-wh-soft', 'Land & model', 'Source data is landed and shaped for Pigment.'],
    ['ingest', 'epm', 'g1', 'Ingest', 'Imports and connectors load data into Pigment.'],
    ['structure', 'epm', 'g2', 'Structure', 'Lists and the assumptions every calculation reads.'],
    ['plan', 'epm', 'g3', 'Plan', 'The planning calculations.'],
    ['report', 'epm', 'g4', 'Report', 'Results brought together for reporting.'],
    ['consume', 'epm', 'g5', 'Consume', 'Boards, frames and connected applications.'],
    ['analyze', 'ai', 't-ai-soft', 'Analyze', 'Claude reads Pigment through the MCP connector.']
  ].map(function (a, i) { return { id: a[0], sys: a[1], glow: a[2], n: i + 1, name: a[3], summary: a[4], outputs: [] }; });
  var DEF_FLOW = {
    'erp>warehouse': 'ELT', 'warehouse>ingest': 'Import', 'warehouse>structure': 'Import', 'erp>ingest': 'Connector', 'erp>structure': 'Connector',
    'ingest>structure': 'Lists', 'ingest>plan': 'Data', 'structure>plan': 'Lists & assumptions', 'structure>report': 'Assumptions', 'plan>report': 'Results',
    'report>consume': 'Results', 'plan>consume': 'Inputs', 'structure>consume': 'Assumptions', 'ingest>consume': 'Data',
    'report>analyze': 'Pigment MCP', 'plan>analyze': 'Pigment MCP', 'ingest>analyze': 'Pigment MCP', 'consume>analyze': 'Pigment MCP'
  };
  var TYPES = { dimension: 1, transaction: 1, metric: 1, table: 1, board: 1, frame: 1, source: 1, wtable: 1, analysis: 1, app: 1 };

  /* returns { project } or { error } */
  function normalise(raw) {
    var p = clean(raw, '', 0);
    if (!p || typeof p !== 'object' || Array.isArray(p)) return { error: 'This file is not a Tracer project.' };
    if (!Array.isArray(p.blocks) || !p.blocks.length) return { error: 'The file has no blocks. A Tracer project needs a "blocks" list.' };
    var meta = p.project || {};
    var stages = Array.isArray(p.stages) && p.stages.length ? p.stages : DEF_STAGES;
    var stageIds = stages.map(function (s) { return s.id; });
    var folders = (Array.isArray(p.folders) ? p.folders : []).filter(function (f) { return f && f.id && f.name; })
      .map(function (f) { return stageIds.indexOf(f.stage) >= 0 ? f : Object.assign({}, f, { stage: 'plan' }); });
    var fids = folders.map(function (f) { return f.id; });
    var blocks = p.blocks.filter(function (b) { return b && b.id && b.name && TYPES[b.type]; }).map(function (b) {
      var out = Object.assign({ tier: 1 }, b);
      if (fids.indexOf(b.folder) < 0) {
        var fid = 'auto_' + b.type;
        if (fids.indexOf(fid) < 0) { folders.push({ id: fid, name: 'Other ' + b.type + 's', stage: { source: 'erp', wtable: 'warehouse', dimension: 'structure', transaction: 'ingest', board: 'consume', frame: 'consume', app: 'consume', analysis: 'analyze' }[b.type] || 'plan' }); fids.push(fid); }
        out.folder = fid;
      }
      return out;
    });
    if (!blocks.length) return { error: 'None of the blocks has an id, a name and a known type.' };
    var ids = {}; blocks.forEach(function (b) { ids[b.id] = 1; });
    blocks.forEach(function (b) { if (b.deps) b.deps = b.deps.filter(function (d) { return ids[d] && d !== b.id; }); });
    return {
      project: {
        codename: (meta.codename || 'Untitled project').slice(0, 60),
        app: (meta.app || 'Pigment application').slice(0, 80),
        phase: meta.phase || '', team: Array.isArray(meta.team) ? meta.team.slice(0, 30) : [],
        systems: Array.isArray(p.systems) && p.systems.length ? p.systems : DEF_SYSTEMS,
        stages: stages, stageFlow: p.stageFlow && typeof p.stageFlow === 'object' ? p.stageFlow : DEF_FLOW,
        folders: folders, blocks: blocks,
        processes: (Array.isArray(p.processes) ? p.processes : []).filter(function (x) { return x && x.id && Array.isArray(x.ids); })
          .map(function (x) { return Object.assign({}, x, { ids: x.ids.filter(function (i) { return ids[i]; }) }); }),
        plans: (Array.isArray(p.plans) ? p.plans : []).filter(function (x) { return x && x.id && x.title && Array.isArray(x.steps); }),
        layers: p.layers && typeof p.layers === 'object' && !Array.isArray(p.layers) ? p.layers : null,
        facts: p.facts && typeof p.facts === 'object' && !Array.isArray(p.facts) ? p.facts : null,
        requirements: (Array.isArray(p.requirements) ? p.requirements : []).filter(function (x) { return x && x.id && x.text; }),
        spec: (Array.isArray(p.spec) ? p.spec : []).filter(function (x) { return x && x.id && x.name; })
      }
    };
  }

  /* ---------- models ---------- */
  var CFG = window.TracerConfig, AD = window.TLAdapt;
  /* the pages that show the current model; every other page keeps its own example */
  var FOLLOW = { blockflow: 1, 'build-studio': 1, 'spec-to-build': 1, 'atlas-explainer': 1, 'model-performance': 1, 'formula-stats': 1, blueline: 1 };
  var LAST = 'atlas:model';
  var MODELS = CFG.models(), cur = null, busy = '', seq = 0;
  var listeners = [];
  window.__tlProject = null;
  var byId = function (id) { return MODELS.filter(function (m) { return m.id === id; })[0] || null; };
  var getJson = function (u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error('The model file did not load (' + r.status + ').'); return r.json(); }); };
  var script = function (u) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = function () { no(new Error('A sample file did not load.')); }; document.head.appendChild(s); }); };
  var corpusP = null;
  function corpus() { return corpusP || (corpusP = script(CFG.data('formulaStats')).then(function () { return window.FS_MODELS || []; })); }

  /* fills m.pj (the cleaned project) once */
  async function load(m, say) {
    if (m.pj) return m;
    var raw;
    var meta = { codename: m.tag || 'Model', app: m.name, phase: m.note || '' };
    if (m.drawing) raw = AD.fromBlueline(await getJson(CFG.url(m.drawing)), meta);
    else if (m.stats) raw = AD.fromStats((await corpus()).filter(function (x) { return x.id === m.stats; })[0], meta);
    else if (m.file) raw = await getJson(CFG.url(m.file));
    else if (m.pigment) raw = await readPigment(m.pigment, m.name, say || function () {});
    var r = normalise(raw); if (r.error) throw new Error(r.error);
    m.pj = r.project; if (m.pigment) m.readAt = Date.now(); return m;
  }

  /* ---------- keeping a live model fresh ----------
     A check reads the model again and compares it with what is on screen. A timed check only offers the new version,
     so nothing changes under someone's hands. It runs only while this tab is in front. */
  var fresh = null, checking = false, lastCheck = 0, checkErr = '', LASTLIVE = 'tl:last-live';
  var LOST = { not_in_manifest: 1, denied: 1, blocked_by_policy: 1, server_not_connected: 1, server_not_found: 1 };
  function differs(a, b) {
    var was = {}, d = { added: [], changed: [], removed: [] };
    a.blocks.forEach(function (x) { was[x.id] = x; });
    b.blocks.forEach(function (x) { var o = was[x.id]; if (!o) d.added.push(x.name); else { if (o.name !== x.name || (o.f || '') !== (x.f || '') || String(o.dims || '') !== String(x.dims || '')) d.changed.push(x.name); delete was[x.id]; } });
    Object.keys(was).forEach(function (k) { d.removed.push(was[k].name); });
    d.n = d.added.length + d.changed.length + d.removed.length; return d;
  }
  async function recheck() {
    if (!cur || !cur.pigment || checking) return null;
    var m = cur; checking = true; checkErr = ''; tellAll();
    try {
      var t = { id: m.id, name: m.name, tag: m.tag, note: m.note, pigment: m.pigment }; await load(t, function () {});
      if (m !== cur) return null;
      lastCheck = Date.now(); var d = differs(m.pj, t.pj);
      if (d.n) fresh = { m: m, pj: t.pj, diff: d }; else { fresh = null; m.readAt = lastCheck; }
      return d;
    } catch (e) {
      checkErr = say(e);
      /* access has gone, so what was read with it goes too */
      if (LOST[e && e.code]) { m.pj = null; fresh = null; var s = MODELS.filter(function (x) { return x.builtin; })[0]; await load(s); activate(s); toast('Pigment access ended, so ' + m.name + ' was closed.'); }
      throw e;
    } finally { checking = false; tellAll(); }
  }
  function showFresh() { if (!fresh || fresh.m !== cur) return; cur.pj = fresh.pj; cur.readAt = lastCheck; fresh = null; activate(cur); tellAll(); }
  function tellAll() { paintFresh(); watchers.forEach(function (f) { try { f(); } catch (e) {} }); }
  var watchers = [], bar = null;
  function paintFresh() {
    if (!fresh || fresh.m !== cur) { if (bar) { bar.remove(); bar = null; } return; }
    if (!bar) { bar = document.createElement('div'); bar.className = 'fresh-bar'; bar.setAttribute('role', 'status'); document.body.appendChild(bar); }
    var d = fresh.diff, bits = [['added', 'new'], ['changed', 'changed'], ['removed', 'removed']].filter(function (x) { return d[x[0]].length; }).map(function (x) { return d[x[0]].length + ' ' + x[1]; });
    bar.innerHTML = '<span><b>' + esc(cur.name) + ' changed in Pigment.</b> Blocks: ' + bits.join(', ') + '.</span><button type="button" class="btn primary">Show the new version</button><button type="button" class="btn" aria-label="Not now">Not now</button>';
    var b = bar.querySelectorAll('button'); b[0].onclick = showFresh; b[1].onclick = function () { bar.remove(); bar = null; };
  }
  setInterval(function () {
    var mins = window.TLReads.prefs().check; if (!mins || document.hidden || !cur || !cur.pigment || checking || busy || !window.TLReads.allowed('search_metrics_and_lists')) return;
    if (Date.now() - Math.max(lastCheck, lastTry, cur.readAt || 0) < mins * 60000) return;
    lastTry = Date.now(); recheck().catch(function () {});
  }, 20000);
  var lastTry = 0;
  function activate(m) {
    if (m !== cur) { fresh = null; checkErr = ''; }
    cur = m;
    /* a model with its own hand-built Blockflow sample keeps it: null tells those pages to use it */
    window.__tlProject = m.builtin ? null : m.pj;
    if (!m.session && m.pigment) try { localStorage.setItem(LASTLIVE, JSON.stringify(m.id)); } catch (e) {}
    if (!m.session && !m.pigment) try { localStorage.setItem(LAST, JSON.stringify(m.id)); } catch (e) {}
    try { if (window.__canvas) window.__canvas.focus(null); } catch (e) {}
    Object.keys(FOLLOW).forEach(function (v) {
      var f = document.querySelector('#view-' + v + ' iframe');
      if (f) { delete f.dataset.loaded; try { f.contentWindow.location.reload(); } catch (e) { f.src = f.src; } }
    });
    paint();
    listeners.forEach(function (fn) { try { fn(window.__tlProject); } catch (e) {} });
  }
  async function use(id) {
    var m = byId(id); if (!m) return false;
    if (m === cur) { closeDlg(); return true; }
    var my = ++seq; busy = id; note(''); paint();
    try {
      await load(m, function (t) { if (my === seq) note(t); });
      if (my !== seq) return false;
      busy = ''; activate(m); closeDlg(); toast('Now showing ' + m.name); return true;
    } catch (e) {
      if (my !== seq) return false;
      busy = ''; note(say(e), true); paint(); return false;
    }
  }
  function add(pj, from) {
    var id = 'open-' + (MODELS.length + 1);
    var m = { id: id, name: pj.app, tag: pj.codename, note: pj.phase || from || 'Opened from a file', group: 'open', session: true, pj: pj };
    MODELS.push(m); return m;
  }

  /* ---------- reading a Pigment app: names, folders, formulas and settings, through the viewer's own connector ---------- */
  var call = window.TLReads.call;
  var WHY = {
    not_granted: 'Reading Pigment works when Tracer is open on claude.ai with the Pigment connector added.',
    server_not_connected: 'No connector named “' + CFG.connector + '” yet. Add it in claude.ai under Customize, Connectors, with exactly that name, then reload.',
    needs_reauth: 'Your Pigment sign-in has lapsed. Reconnect it in claude.ai under Customize, Connectors, then try again.',
    not_in_manifest: 'Pigment is turned off for this page.',
    consent_required: 'Allow Tracer to read Pigment when asked, then try again.', approval_required: 'Allow Tracer to read Pigment when asked, then try again.',
    rate_limited: 'Pigment is busy. Try again in a moment.', server_unavailable: 'Pigment did not answer. Try again in a moment.'
  };
  function say(e) { if (e && e.code === 'turned_off') return e.message; return WHY[e && e.code] || ((e && e.code ? 'Pigment refused the request: ' : '') + String((e && e.message) || (e && e.code) || 'Something went wrong.').slice(0, 220)); }
  async function readPigment(appId, name, tell) {
    var metrics = [], lists = [], page, r;
    for (page = 1; page <= 40; page++) {
      tell('Reading metrics of ' + name + (r && r.totalPages ? ', page ' + page + ' of ' + r.totalPages : '') + '…');
      r = await call('search_metrics_and_lists', { applicationId: appId, includeSharedBlocks: false, kind: ['Metric'], showDetails: true, pageNumber: page });
      ((r && r.metrics) || []).forEach(function (m) { metrics.push(m); });
      if (!r || !r.totalPages || page >= r.totalPages) break;
    }
    tell('Reading lists…');
    for (page = 1; page <= 20; page++) {
      r = await call('search_metrics_and_lists', { applicationId: appId, includeSharedBlocks: false, kind: ['Dimension', 'TransactionList'], pageNumber: page });
      ((r && r.summarizedLists) || []).forEach(function (g) { (g.lists || []).forEach(function (l) { lists.push({ id: l.id, name: String(l.friendlyName || l.name || ''), kind: String(l.kind || g.kind || '') }); }); });
      if (!r || !r.totalPages || page >= r.totalPages) break;
    }
    if (!metrics.length && !lists.length) throw new Error(name + ' has no metrics or lists that your connector can read.');
    tell('Reading roles…');
    var roles = null;
    try { r = await call('list_roles', { applicationId: appId }); roles = ((r && r.roles) || []).map(function (x) { return { name: String(x.friendlyName || ''), admin: !!x.admin, perms: x.grantedPermissions || [] }; }); if (!roles.length) roles = null; } catch (e) {}
    return AD.fromPigment(name, metrics, lists, roles);
  }

  /* ---------- what the pages and the shell call ---------- */
  function forPage(view) {
    if (!cur || !cur.pj) return null;
    try {
      if (view === 'formula-stats') return cur.stats ? null : AD.toStats(cur.pj, cur.id);
      if (view === 'model-performance') return cur.performance ? null : AD.toPerformance(cur.pj);
      if (view === 'blueline') return cur.blueline ? null : { id: cur.id, n: cur.name, data: AD.toBlueline(cur.pj) };
      if (view === 'atlas-explainer') return cur.atlas ? null : AD.toAtlas(cur.pj);
    } catch (e) { console.warn('model for ' + view, e); }
    return null;
  }
  var readyP = (async function () {
    var want = null; try { want = JSON.parse(localStorage.getItem(LAST) || 'null'); } catch (e) {}
    var first = byId(want) || byId(CFG.config.defaultModel) || MODELS[0];
    if (first.pigment) first = MODELS.filter(function (m) { return !m.pigment; })[0];
    try { await load(first); } catch (e) { console.warn(e); first = MODELS.filter(function (m) { return m.builtin; })[0]; await load(first); }
    cur = first; window.__tlProject = first.builtin ? null : first.pj; paint();
    /* "Open on the live model I used last": the saved model shows first, then the live one takes over once it is read */
    if (window.TLReads.prefs().reopen) { var id = null; try { id = JSON.parse(localStorage.getItem(LASTLIVE) || 'null'); } catch (e) {} var m = byId(id); if (m && m.pigment) setTimeout(function () { if (cur === first) use(id); }, 600); }
  })();
  window.TLModels = {
    ready: readyP, follows: function (v) { return !!FOLLOW[v]; }, forPage: forPage, use: use, paint: function () { paint(); }, open: function (tab) { open(tab); },
    recheck: recheck, showFresh: showFresh, onFresh: function (fn) { watchers.push(fn); },
    freshness: function () { return { live: !!(cur && cur.pigment), readAt: cur && cur.readAt || 0, checking: checking, error: checkErr, changes: fresh && fresh.m === cur ? fresh.diff.n : 0 }; },
    list: function () { return MODELS.slice(); }, onChange: function (fn) { listeners.push(fn); },
    current: function () { return cur && { id: cur.id, name: cur.name, tag: cur.tag, note: cur.note, group: cur.group, stats: cur.stats, blueline: cur.blueline, project: cur.pj }; }
  };
  /* the older contract, kept for the pages that open a project themselves (Workshop to spec, Build Studio) */
  window.TLProject = {
    get: function () { return window.__tlProject; }, normalise: normalise, onChange: function (fn) { listeners.push(fn); },
    set: function (raw) { var r = normalise(raw); if (r.project) activate(add(r.project)); return r; },
    clear: function () { var m = MODELS.filter(function (x) { return x.builtin; })[0]; load(m).then(function () { activate(m); }); }
  };

  /* ---------- sample export: the built-in model as a project file to start from ---------- */
  function sampleData() {
    return new Promise(function (resolve) {
      try { if (window.__atlas && window.__atlas.mountApp) window.__atlas.mountApp('blockflow'); } catch (e) {}
      var n = 0;
      (function look() {
        var f = document.querySelector('#view-blockflow iframe'), d = null;
        try { d = f && f.contentWindow.__blockflow; } catch (e) {}
        if (d && d.BLOCKS) resolve(d); else if (n++ < 60) setTimeout(look, 150); else resolve(null);
      })();
    });
  }
  function asFile(d, codename) {
    return {
      tracer: 'project/1',
      project: { codename: codename, app: 'Workforce Planning', phase: 'Build', team: [{ role: 'Lead modeller', who: '' }, { role: 'Reviewer', who: '' }, { role: 'Pigment admin', who: '' }] },
      systems: d.SYSTEMS, stages: d.STAGES, stageFlow: d.STAGE_FLOW, folders: d.FOLDERS, blocks: d.BLOCKS, processes: d.PROCESSES, plans: d.PLANS, layers: d.LAYERS || undefined
    };
  }
  var BLANK = {
    tracer: 'project/1',
    project: { codename: 'Falcon', app: 'Revenue Planning', phase: 'Discover', team: [{ role: 'Lead modeller', who: '' }, { role: 'Reviewer', who: '' }] },
    folders: [
      { id: 'imp', name: '01 · Data Imports', stage: 'ingest', desc: 'Raw transactions as they land.' },
      { id: 'dim', name: '02 · Dimensions', stage: 'structure', desc: 'Lists that structure every metric.' },
      { id: 'calc', name: '03 · Calculations', stage: 'plan', desc: 'The planning logic.' },
      { id: 'rpt', name: '04 · Reporting', stage: 'report', desc: 'Results for boards.' },
      { id: 'brd', name: 'Boards', stage: 'consume', kind: 'boards', desc: 'Where people read and enter numbers.' }
    ],
    blocks: [
      { id: 's_crm', name: 'CRM', type: 'source', folder: 'auto_source', desc: 'Where deals are recorded.' },
      { id: 't_bookings', name: 'Bookings', type: 'transaction', folder: 'imp', deps: ['s_crm'], props: ['Customer', 'Product', 'Month', 'Amount'] },
      { id: 'd_product', name: 'Product', type: 'dimension', folder: 'dim' },
      { id: 'd_month', name: 'Month', type: 'dimension', folder: 'dim', tier: 2 },
      { id: 'm_bookings', name: 'REV_Bookings', type: 'metric', folder: 'calc', deps: ['t_bookings', 'd_product', 'd_month'], dims: ['Product', 'Month'], f: "'Bookings'.'Amount'[BY SUM: 'Bookings'.'Product', 'Bookings'.'Month']" },
      { id: 'm_growth', name: 'ASM_Growth_Rate', type: 'metric', folder: 'calc', dims: ['Product'], input: true, dt: 'Number · %' },
      { id: 'm_forecast', name: 'REV_Forecast', type: 'metric', folder: 'rpt', deps: ['m_bookings', 'm_growth'], dims: ['Product', 'Month'], f: "IFDEFINED(PREVIOUS(Month), PREVIOUS(Month) * (1 + 'ASM_Growth_Rate'), 'REV_Bookings')" },
      { id: 'b_rev', name: 'Revenue Overview', type: 'board', folder: 'brd', deps: ['m_forecast'] }
    ],
    processes: [{ id: 'bookings', name: 'Bookings to forecast', says: 'Deals recorded in the CRM load as bookings, roll up by product and month, and grow into the forecast the board shows.', ids: ['s_crm', 't_bookings', 'm_bookings', 'm_forecast', 'b_rev'] }],
    plans: []
  };
  var PROMPT = [
    'Build a Tracer project file for one Pigment application. Read only: never call a create, update, delete or run tool.',
    '',
    '1. Ask me which Pigment connection and application to read, and a codename for the project (not the client\'s name).',
    '2. Read the application: get_applications, then search_metrics_and_lists for every metric, list and table, then get_data_dependency_tree for the blocks that feed boards.',
    '3. Write tracer/<codename>.tracer.json in this shape (JSON only, no data values):',
    '   { "tracer": "project/1",',
    '     "project": { "codename", "app", "phase", "team": [{ "role", "who" }] },',
    '     "folders": [{ "id", "name", "stage", "desc" }],',
    '     "blocks": [{ "id", "name", "type", "folder", "deps": [ids], "dims": [names], "f": "formula", "input": true|false, "dt", "desc", "props": [names] }],',
    '     "processes": [{ "id", "name", "says", "ids": [block ids in order] }],',
    '     "plans": [],',
    '     "requirements": [{ "id": "R1", "text", "area", "pri": "must|should|could", "src", "links": [block or spec ids] }],',
    '     "spec": [{ "id", "name", "sec": "access|tests|out", "detail" }],',
    '     "layers": { "people": [{ "id", "n": "name", "t": "team" }], "owners": { "folders": { folderId: [owner id, backup id] }, "blocks": { blockId: [owner id, backup id] } },',
    '       "stories": [{ "id", "as": "finance lead", "want": "see cost by month", "so": "I can ...", "ok": [done when], "ids": [block ids], "status": "met|partly|gap" }],',
    '       "flows": [{ "id", "n": "name", "kind", "when", "who", "says", "steps": [{ "t": "what happens", "a": [from ids], "b": [to ids] }] }],',
    '       "roles": [{ "id", "n": "who", "role": "Pigment role", "says", "boards": [ids], "write": [ids], "pay": true|false }], "rules": [{ "id", "n", "metric", "dims", "on", "ids" }],',
    '       "settings": [{ "id", "n", "v": "value", "ids", "does", "where" }] } }',
    '   Read list_roles, list_data_flows and list_scenarios for the layers. Ask me for owners and stories; never guess a person or a rule.',
    '   type is one of: dimension, transaction, metric, table, board, frame, source, wtable, app.',
    '   stage is one of: erp, warehouse, ingest, structure, plan, report, consume, analyze. Map Pigment folders to stages:',
    '   imports and transaction lists → ingest, dimensions and settings → structure, calculations → plan, reporting → report, boards → consume.',
    '   ids: short and safe (letters, digits, _ . -). deps point at the blocks a block reads.',
    '4. Add source systems (type source) and warehouse tables (type wtable) only if I name them; ask me.',
    '5. Add two or three processes: the paths a key number takes from source to board.',
    '6. Show me the file, then commit it on a branch and open a pull request for review.'
  ].join('\n');

  /* ---------- UI: the switcher button and its panel ---------- */
  var css = document.createElement('style');
  css.textContent = [
    '.ms-btn{display:flex;align-items:center;gap:10px;margin:0 10px 6px;padding:8px 10px;border:1px solid var(--line);background:var(--raise);border-radius:10px;color:var(--ink);text-align:left;min-width:0;cursor:pointer}',
    '.ms-btn:hover{border-color:var(--accent)}.ms-btn .tx{min-width:0;flex:1}.ms-btn small{display:block;font-size:12px;color:var(--muted);line-height:1.3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.ms-btn b{display:block;font-size:14px;font-weight:600;line-height:1.3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.ms-btn svg{width:14px;height:14px;flex:none;color:var(--muted)}',
    '.ms-dot{width:10px;height:10px;border-radius:50%;flex:none;background:var(--faint)}.ms-dot.client{background:var(--accent)}.ms-dot.open{background:var(--c-mcp)}',
    '.shell.left-collapsed:not(.nav-top) .ms-btn{justify-content:center;padding:10px 0}.shell.left-collapsed:not(.nav-top) .ms-btn .tx,.shell.left-collapsed:not(.nav-top) .ms-btn svg{display:none}',
    '#shell.nav-top .ms-btn{margin:0 8px 0 0;flex:none;max-width:220px;padding:5px 10px}#shell.nav-top .ms-btn small{display:none}',
    '@media (max-width:860px){#shell .ms-btn{margin:0 8px 6px;max-width:none}}',
    '.ms-dlg{border:0;padding:0;border-radius:14px;width:min(600px,calc(100vw - 24px));max-height:min(780px,calc(100vh - 32px));background:var(--raise);color:var(--ink);box-shadow:0 24px 60px rgba(31,30,29,.22)}',
    '.ms-dlg::backdrop{background:rgba(31,30,29,.32)}.ms-in{padding:20px 22px 22px;font-size:14px;line-height:1.5}',
    '.ms-in h2{font-size:20px;margin:0 40px 2px 0;font-weight:700}.ms-in .sub{color:var(--muted);margin:0 40px 14px 0}',
    '.ms-x{position:absolute;top:14px;right:14px;border:1px solid var(--line);background:var(--surface);border-radius:8px;width:32px;height:32px;color:var(--ink-2);font-size:17px;line-height:1}',
    '.ms-in h3{font-size:13px;font-weight:600;color:var(--muted);margin:16px 0 6px;letter-spacing:0}',
    '.ms-row{display:flex;align-items:center;gap:12px;width:100%;text-align:left;border:1px solid var(--line);background:var(--surface);border-radius:10px;padding:10px 12px;margin-top:6px;color:var(--ink)}',
    '.ms-row:hover{border-color:var(--accent)}.ms-row .tx{flex:1;min-width:0}.ms-row b{display:block;font-size:14.5px;font-weight:600}.ms-row small{display:block;font-size:12.5px;color:var(--muted)}',
    '.ms-row[aria-current="true"]{background:var(--accent-soft);border-color:color-mix(in srgb,var(--accent) 45%,var(--line))}.ms-row .st{font-size:12.5px;color:var(--accent-deep);font-weight:600;flex:none}',
    '.ms-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;align-items:center}.ms-acts select{border:1px solid var(--line);background:var(--surface);border-radius:8px;padding:7px 9px;min-width:0;max-width:100%}',
    '.ms-acts button,.ms-in .plain{border:1px solid var(--line);background:var(--surface);border-radius:8px;padding:8px 12px;font-weight:500;font-size:13px;color:var(--ink-2)}.ms-acts button:hover,.ms-in .plain:hover{border-color:var(--accent);color:var(--ink)}',
    '.ms-acts button.pri{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}.ms-acts button:disabled{opacity:.55}',
    '.ms-note{font-size:13px;color:var(--ink-2);margin:10px 0 0;padding:8px 11px;border-radius:8px;background:var(--sunk)}.ms-note:empty{display:none}.ms-note.err{color:var(--bad)}',
    '.ms-drop.over .ms-acts{outline:2px dashed var(--accent);outline-offset:4px;border-radius:8px}',
    '.ms-in ol{margin:6px 0 0;padding-left:20px;color:var(--ink-2)}.ms-in li{margin:6px 0}.ms-fine{font-size:12.5px;color:var(--muted);margin:14px 0 0}',
    '.ms-in code{background:var(--sunk);border-radius:4px;padding:1px 4px}',
    '.ms-foot{display:flex;gap:10px;align-items:center;justify-content:space-between;border-top:1px solid var(--line);margin-top:18px;padding-top:14px}.ms-foot p{margin:0;font-size:13px;color:var(--muted)}.ms-foot button{flex:none}'
  ].join('');
  document.head.appendChild(css);

  var CARET = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 6.5 3-3 3 3M5 9.5l3 3 3-3"/></svg>';
  var client = function () { var e = CFG.engagement || {}; return e.client || e.name || 'Your client'; };
  var where = function (m) { return m.group === 'client' ? client() : m.group === 'open' ? 'Open in this tab' : 'Sample'; };
  var btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'ms-btn'; btn.id = 'modelBtn'; btn.setAttribute('aria-haspopup', 'dialog');
  btn.addEventListener('click', function () { open(); });
  function paint() {
    if (cur) {
      btn.innerHTML = '<i class="ms-dot ' + cur.group + '"></i><span class="tx"><small>' + esc(where(cur)) + '</small><b>' + esc(cur.name) + '</b></span>' + CARET;
      btn.title = 'Model: ' + cur.name + '. Click to switch.'; btn.setAttribute('aria-label', btn.title);
    }
    document.querySelectorAll('[data-model-chip]').forEach(function (c) { if (cur) { c.innerHTML = '<i class="ms-dot ' + cur.group + '"></i>' + esc(cur.name); c.title = 'This page shows ' + cur.name + '. Click to switch.'; } });
    if (dlg.open) render();
  }

  var dlg = document.createElement('dialog');
  dlg.className = 'ms-dlg'; dlg.setAttribute('aria-labelledby', 'msTitle');
  var tab = '', APPS = null, listing = false, msg = '', bad = false;
  var file = document.createElement('input'); file.type = 'file'; file.accept = '.json,application/json'; file.hidden = true;
  file.addEventListener('change', function () { if (file.files && file.files[0]) read(file.files[0]); file.value = ''; });
  function note(t, isErr) { msg = t || ''; bad = !!isErr; var e = dlg.querySelector('#msNote'); if (e) { e.textContent = msg; e.classList.toggle('err', bad); } }
  function n(k, one) { return k + ' ' + one + (k === 1 ? '' : 's'); }

  function row(m) {
    var on = m === cur, sub = m.note || '';
    if (m.pj) sub = n(m.pj.blocks.length, 'block') + (sub ? ' · ' + sub : '');
    return '<button type="button" class="ms-row" data-a="use" data-id="' + esc(m.id) + '" aria-current="' + on + '"' + (busy ? ' disabled' : '') + '><i class="ms-dot ' + m.group + '"></i><span class="tx"><b>' + esc(m.name) + '</b><small>' + esc(sub) + '</small></span>' +
      '<span class="st">' + (on ? 'Showing' : busy === m.id ? 'Loading…' : m.pigment && !m.pj ? 'Read now' : '') + '</span></button>';
  }
  function group(title, g) { var l = MODELS.filter(function (m) { return m.group === g; }); return l.length ? '<h3>' + esc(title) + '</h3>' + l.map(row).join('') : ''; }
  function render() {
    var keep = dlg.scrollTop, had = dlg.contains(document.activeElement) && document.activeElement.dataset ? document.activeElement.dataset : null, key = had && had.a ? '[data-a="' + had.a + '"]' + (had.id ? '[data-id="' + had.id + '"]' : '') : '';
    dlg.innerHTML = '<div class="ms-in"><button class="ms-x" type="button" data-a="close" aria-label="Close">×</button>' + (tab === 'client' ? clientHtml() : listHtml()) + '</div>';
    note(msg, bad); dlg.scrollTop = keep;
    if (key) { var again = dlg.querySelector(key); if (again) again.focus(); }
    if (APPS) dlg.querySelectorAll('#msApp option').forEach(function (o, i) { o.textContent = APPS[i].name; });
  }
  function listHtml() {
    return '<h2 id="msTitle">Switch model</h2><p class="sub">Every page marked with the model’s name follows this choice.</p>' +
      group(client(), 'client') + group('Open in this tab', 'open') + group('Samples', 'sample') +
      '<div class="ms-drop"><h3>Add another</h3><div class="ms-acts">' +
      (APPS ? '<select id="msApp" aria-label="Pigment application">' + APPS.map(function (a, i) { return '<option value="' + i + '"></option>'; }).join('') + '</select><button type="button" class="pri" data-a="read"' + (busy ? ' disabled' : '') + '>Read this app</button>'
        : '<button type="button" class="pri" data-a="apps"' + (listing ? ' disabled' : '') + '>Read a Pigment app</button>') +
      '<button type="button" data-a="pick">Open a model file</button></div></div>' +
      '<p class="ms-note" id="msNote" role="status"></p>' +
      '<p class="ms-fine">Tracer only reads. It uses your own Pigment connection and takes names, formulas, settings and roles, not cell values. Models you add stay in this tab and are gone when you reload.</p>' +
      '<div class="ms-foot"><p>Starting on another client? Each client gets its own copy of Tracer.</p><button type="button" class="plain" data-a="client">Set up a client copy</button></div>';
  }
  function clientHtml() {
    return '<h2 id="msTitle">One Tracer for each client</h2><p class="sub">Inside a client’s copy you switch between that client’s models. A separate copy keeps one client’s blocks and formulas away from another’s, and you share it only with that team.</p>' +
      '<ol><li><b>Make the copy.</b> Paste the setup prompt into Claude Code or a Claude chat. Claude copies the shared pages and samples, and leaves this copy’s client folder behind.</li>' +
      '<li><b>List the client’s models.</b> Claude asks for the client name and the Pigment apps, such as Dev and Prod, and writes them to <code>engagement/tracer.config.js</code>. They then appear in this switcher.</li>' +
      '<li><b>Share it with the team.</b> Each person reads Pigment through their own connection, so they see only what Pigment lets them see.</li></ol>' +
      '<div class="ms-acts"><button type="button" class="pri" data-a="setup">Copy the setup prompt</button><button type="button" data-a="back">Back to models</button></div>' +
      '<h3>Keep a model with the copy</h3><p class="sub" style="margin-right:0">A model file saves a model’s blocks, processes and plans so the whole team opens the same thing.</p>' +
      '<div class="ms-acts"><button type="button" data-a="save">Save this model as a file</button><button type="button" data-a="prompt">Copy the prompt that writes one</button><button type="button" data-a="blank">Blank model file</button></div>' +
      '<p class="ms-note" id="msNote" role="status"></p>';
  }
  function setupPrompt() {
    return [
      'Set up a copy of my Tracer artifact for one client. The original is at ' + location.origin + location.pathname + ' (if that is not its claude.ai link, ask me for the link).',
      '',
      '1. Ask me for the client\'s display name or codename, the Pigment apps to list (name, id, and whether each is Dev or Prod), and who the copy is for.',
      '2. Copy every file except the engagement/ and personal/ folders. Those two hold another client\'s data: do not copy, read out or summarise them.',
      '3. Write a new engagement/tracer.config.js, starting from engagement/tracer.config.example.js. Put each Pigment app under "models" with its app id, and the client\'s name under privateTerms.',
      '4. Search the copied files for every term in the original config\'s privateTerms. If anything matches, stop and show me.',
      '5. Publish it as a new private artifact named "Tracer · <client>", with the same capabilities as the original. Do not share it; I will.',
      '6. Open it, check that the model switcher lists the client\'s apps, and give me the link.'
    ].join('\n');
  }
  async function listApps() {
    listing = true; note('Listing the Pigment apps you can open…'); render();
    try {
      var r = await call('get_applications', {});
      APPS = ((r && r.applications) || []).filter(function (a) { return a && a.id; }).map(function (a) { return { id: String(a.id), name: String(a.name || 'Untitled app') }; });
      listing = false;
      if (!APPS.length) { APPS = null; note('Your Pigment connection reaches no apps.', true); } else note('');
    } catch (e) { listing = false; note(say(e), true); }
    render();
  }
  function addPigment() {
    var a = APPS[+dlg.querySelector('#msApp').value || 0]; if (!a) return;
    var m = MODELS.filter(function (x) { return x.pigment === a.id; })[0];
    if (!m) { m = { id: 'open-' + (MODELS.length + 1), name: a.name, tag: 'Live from Pigment', note: '', group: 'open', session: true, pigment: a.id }; MODELS.push(m); }
    use(m.id).then(function (ok) { if (!ok && m.session && !m.pj) { MODELS = MODELS.filter(function (x) { return x !== m; }); render(); } });
  }
  function saveFile(b) {
    if (cur.builtin) { b.textContent = 'Preparing…'; sampleData().then(function (d) { if (!d) { b.textContent = 'Could not read the sample'; return; } give(JSON.stringify(asFile(d, 'Sample'), null, 2), 'sample.tracer.json', b, 'Save this model as a file'); }); return; }
    var p = cur.pj;
    give(JSON.stringify({ tracer: 'project/1', project: { codename: p.codename, app: p.app, phase: p.phase, team: p.team }, systems: p.systems, stages: p.stages, stageFlow: p.stageFlow, folders: p.folders, blocks: p.blocks, processes: p.processes, plans: p.plans, requirements: p.requirements, spec: p.spec, layers: p.layers || undefined, facts: p.facts || undefined }, null, 2),
      p.app.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.tracer.json', b);
  }
  dlg.addEventListener('click', function (e) {
    if (e.target === dlg) { closeDlg(); return; }
    var a = e.target.closest('[data-a]'); if (!a) return;
    var k = a.dataset.a;
    if (k === 'close') closeDlg();
    else if (k === 'use') use(a.dataset.id);
    else if (k === 'apps') listApps();
    else if (k === 'read') addPigment();
    else if (k === 'pick') file.click();
    else if (k === 'client') { tab = 'client'; msg = ''; render(); }
    else if (k === 'back') { tab = ''; msg = ''; render(); }
    else if (k === 'setup') copy(setupPrompt(), a, 'Prompt copied');
    else if (k === 'prompt') copy(PROMPT, a, 'Prompt copied');
    else if (k === 'blank') give(JSON.stringify(BLANK, null, 2), 'falcon.tracer.json', a);
    else if (k === 'save') saveFile(a);
  });
  dlg.addEventListener('dragover', function (e) { var d = e.target.closest('.ms-in'); if (d) { e.preventDefault(); dlg.querySelector('.ms-drop') && dlg.querySelector('.ms-drop').classList.add('over'); } });
  dlg.addEventListener('drop', function (e) { e.preventDefault(); var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) read(f); });
  function err(t) { note(t, true); }
  function read(f) {
    if (f.size > 8 * 1024 * 1024) { err('That file is larger than 8 MB. A project file is usually well under 1 MB.'); return; }
    var r = new FileReader();
    r.onload = function () {
      var raw; try { raw = JSON.parse(String(r.result)); } catch (e) { err('That file is not valid JSON.'); return; }
      var out = normalise(raw);
      if (out.error) { err(out.error); return; }
      err(''); activate(add(out.project, 'Opened from ' + f.name)); closeDlg(); toast('Now showing ' + out.project.app);
    };
    r.onerror = function () { err('The file could not be read.'); };
    r.readAsText(f);
  }
  function copy(text, b, done) {
    var label = b.textContent;
    var ok = function () { b.textContent = done || 'Copied'; setTimeout(function () { b.textContent = label; }, 1800); };
    try { navigator.clipboard.writeText(text).then(ok, function () { fallback(text); ok(); }); } catch (e) { fallback(text); ok(); }
  }
  function fallback(text) { var t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (e) {} t.remove(); }
  /* save where the page may; otherwise copy the JSON, and say which of the two happened */
  function give(json, name, b, label) {
    if (label) b.textContent = label;
    var was = b.textContent, say = function (t) { b.textContent = t; setTimeout(function () { b.textContent = was; }, 2400); };
    window.TLSave.file(name, json).then(function (r) {
      if (r === 'saved') say('Saved ' + name); else if (r === 'declined') say('Not saved'); else copy(json, b, 'Copied. Paste it into ' + name);
    });
  }
  function toast(t) {
    var el = document.createElement('div'); el.textContent = t; el.setAttribute('role', 'status');
    el.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#1F1E1D;color:#FFFDF9;padding:9px 14px;border-radius:9px;font:500 13px/1.3 inherit;z-index:9999;box-shadow:0 8px 24px rgba(0,0,0,.2)';
    document.body.appendChild(el); setTimeout(function () { el.remove(); }, 2400);
  }
  function closeDlg() { if (dlg.open) try { dlg.close(); } catch (e) { dlg.removeAttribute('open'); } }
  function open(t) { tab = t || ''; msg = ''; bad = false; render(); if (!dlg.open) { try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); } } dlg.scrollTop = 0; }

  document.body.appendChild(dlg); document.body.appendChild(file);
  var slot = document.getElementById('modelSlot'); if (slot) slot.replaceWith(btn);
  paint();
})();
