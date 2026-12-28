/* Tracer: one model, every page (core).

   A model opened in the switcher is one plain object, the "project" that project.js cleans and holds. Each page
   was built around its own data shape, so this file translates between them:
     fromBlueline(drawing)     a Blueline model file      -> a project
     fromStats(corpus)         a Formula stats model      -> a project
     fromPigment(app, ...)     a live metadata read       -> a project
     toStats / toPerformance / toBlueline / toAtlas       a project -> what that page loads
   Nothing is invented: a check or a panel whose facts are not in the project is marked unknown or left empty. */
(function () {
  'use strict';
  var num = function (v) { if (typeof v === 'number') return v; var m = /([\d,]+(?:\.\d+)?)/.exec(String(v == null ? '' : v)); return m ? +m[1].replace(/,/g, '') : null; };
  var today = function () { var d = new Date(); return d.getDate() + ' ' + d.toLocaleString('en', { month: 'short' }) + ' ' + d.getFullYear(); };
  var EXTERNAL = { erp: 1, warehouse: 1, analyze: 1 };

  function folderBook() {
    var list = [], by = {};
    return {
      list: list,
      id: function (name, stage, kind) {
        var k = stage + '|' + name; if (by[k]) return by[k];
        var f = { id: 'f' + (list.length + 1), name: String(name || 'Other').slice(0, 80), stage: stage };
        if (kind) f.kind = kind; else if (EXTERNAL[stage]) f.kind = 'external';
        list.push(f); return (by[k] = f.id);
      }
    };
  }

  /* ---------- into a project ---------- */
  var BL_TYPE = { erp: 'source', file: 'source', raw: 'wtable', model: 'wtable', list: 'transaction', dim: 'dimension', set: 'metric', metric: 'metric', table: 'table', board: 'board', frame: 'frame', ai: 'analysis' };
  var BL_STAGE = { crm: 'erp', erp: 'erp', hris: 'erp', dw: 'warehouse', ingest: 'ingest', structure: 'structure', calc: 'plan', report: 'report', consume: 'consume', analyze: 'analyze' };
  function fromBlueline(d, meta) {
    var F = folderBook();
    var blocks = d.nodes.map(function (n) {
      var type = BL_TYPE[n.k] || 'metric', stage = BL_STAGE[n.st] || 'plan';
      var b = { id: n.id, name: n.n, type: type, folder: F.id(n.f, stage, type === 'board' ? 'boards' : type === 'frame' ? 'frames' : ''), deps: (n.deps || []).slice(), dims: (n.dims || []).slice() };
      if (n.fx) b.f = n.fx;
      if (type === 'metric' && !n.fx) b.input = true;
      if (n.says) b.desc = n.says;
      if (n.sub) b.sub = n.sub;
      if (n.cols && n.cols.length) b.props = n.cols.slice();
      if (n.sample) b.sample = true;
      return b;
    });
    return { tracer: 'project/1', project: meta, folders: F.list, blocks: blocks, plans: [],
      processes: (d.procs || []).map(function (p) { return { id: p.id, name: p.n, says: p.says, ids: p.ids.slice() }; }) };
  }

  var ST_TYPE = { source: 'source', warehouse: 'wtable', list: 'transaction', dimension: 'dimension', metric: 'metric', table: 'table', board: 'board', frame: 'frame', analysis: 'analysis', app: 'app' };
  var TYPE_STAGE = { source: 'erp', wtable: 'warehouse', transaction: 'ingest', dimension: 'structure', board: 'consume', frame: 'consume', app: 'consume', analysis: 'analyze' };
  function fromStats(m, meta) {
    var F = folderBook();
    var blocks = m.blocks.filter(function (b) { return ST_TYPE[b.type]; }).map(function (b) {
      var type = ST_TYPE[b.type], stage = TYPE_STAGE[type] || (/setting|assumption/i.test(b.folder) ? 'structure' : /report/i.test(b.folder) ? 'report' : 'plan');
      var o = Object.assign({}, b, { type: type, folder: F.id(b.folder, stage, type === 'board' ? 'boards' : type === 'frame' ? 'frames' : '') });
      if (Array.isArray(b.props)) o.props = b.props.map(function (p) { return typeof p === 'string' ? p : p.name; });
      return o;
    });
    return { tracer: 'project/1', project: meta, folders: F.list, blocks: blocks, processes: [], plans: [] };
  }

  /* folder path -> a stage, by its words; a folder that is mostly inputs is structure; everything else calculates */
  function stageOf(path, ms) {
    var p = String(path || '').toLowerCase();
    if (/report|output|summary|kpi|dashboard|variance|analysis|board/.test(p)) return 'report';
    if (/import|load|actual|source|integration|staging|raw|feed/.test(p)) return 'ingest';
    if (/setting|assum|driver|param|admin|config|master|mapping|dimension|list|security/.test(p)) return 'structure';
    if (ms && ms.length && ms.filter(function (m) { return m.input; }).length / ms.length > 0.6) return 'structure';
    return 'plan';
  }
  /* metrics: search_metrics_and_lists with showDetails; lists: [{ id, name, kind }]; roles: list_roles, or null when not read */
  function fromPigment(app, metrics, lists, roles) {
    var F = folderBook(), blocks = [], idOf = {}, boards = {};
    lists.filter(function (l) { return l.name; }).forEach(function (l, i) {
      var tx = /transaction/i.test(l.kind), id = (tx ? 't' : 'd') + (i + 1); idOf[l.name] = id;
      blocks.push({ id: id, name: l.name, type: tx ? 'transaction' : 'dimension', folder: F.id(tx ? 'Data loads' : 'Lists', tx ? 'ingest' : 'structure'), deps: [], pg: l.id });
    });
    var ms = metrics.map(function (m) {
      var nf = (m.defaultFormat && m.defaultFormat.numberFormatOptions) || {};
      return { name: String(m.friendlyName || m.name || ''), path: m.folderPath || '/', f: String(m.formula || ''), input: m.inputSettings === 'ManualInput' || !m.formula, boards: m.usedInBoards || [],
        dims: (m.dimensions || []).map(function (d) { return String(d.name || ''); }),
        keep: { pg: m.id, dt: m.type || '', desc: m.description || '', aggT: m.defaultAggregatorForTemporalDimensions || '', aggO: m.defaultAggregatorForNonTemporalDimensions || '',
          pct: nf.multiplier === 100 || nf.multiplierSuffix === '%', inError: !!m.isFormulaInError, override: !!m.overrideEnabled || m.inputSettings === 'FormulaWithManualInput', everyone: !!m.readableByEveryone, onBoard: (m.usedInBoards || []).length > 0 } };
    }).filter(function (m) { return m.name; });
    var byPath = {}; ms.forEach(function (m) { (byPath[m.path] = byPath[m.path] || []).push(m); });
    ms.forEach(function (m, i) { if (!idOf[m.name]) idOf[m.name] = 'm' + (i + 1); m.id = 'm' + (i + 1); });
    ms.forEach(function (m) {
      var deps = {}; m.dims.forEach(function (d) { if (idOf[d]) deps[idOf[d]] = 1; });
      var src = m.f.split('\n').filter(function (l) { return !/^\s*\/\//.test(l); }).join('\n'), q = /'([^']+)'/g, x;
      while ((x = q.exec(src))) if (idOf[x[1]]) deps[idOf[x[1]]] = 1;
      (src.replace(/'[^']*'/g, ' ').match(/[A-Za-z_][A-Za-z0-9_]*/g) || []).forEach(function (w) { if (Object.prototype.hasOwnProperty.call(idOf, w)) deps[idOf[w]] = 1; });
      delete deps[m.id];
      var nm = m.path.replace(/^\/+|\/+$/g, '').split('/').slice(-2).join(' / ') || 'Top level';
      var b = Object.assign({ id: m.id, name: m.name, type: 'metric', folder: F.id(nm, stageOf(m.path, byPath[m.path])), deps: Object.keys(deps), dims: m.dims, input: m.input }, m.keep);
      if (m.f) b.f = m.f;
      blocks.push(b);
      m.boards.forEach(function (bd) { if (bd && bd.name) { var k = bd.id || bd.name; (boards[k] = boards[k] || { name: String(bd.name), deps: [] }).deps.push(m.id); } });
    });
    Object.keys(boards).forEach(function (k, i) { blocks.push({ id: 'b' + (i + 1), name: boards[k].name, type: 'board', folder: F.id('Boards', 'consume', 'boards'), deps: boards[k].deps, pg: k }); });
    return { tracer: 'project/1', project: { codename: 'Live from Pigment', app: app.slice(0, 80), phase: 'Read from Pigment ' + today() }, folders: F.list, blocks: blocks, processes: [], plans: [],
      facts: { settings: true, roles: roles || null } };
  }

  /* ---------- out of a project ---------- */
  var ST_BACK = { source: 'source', wtable: 'warehouse', transaction: 'list', dimension: 'dimension', metric: 'metric', table: 'table', board: 'board', frame: 'frame', analysis: 'analysis', app: 'app' };
  function folderNames(pj) { var o = {}; (pj.folders || []).forEach(function (f) { o[f.id] = f; }); return o; }
  function toStats(pj, id) {
    var fo = folderNames(pj), items = {};
    var blocks = pj.blocks.map(function (b) {
      var o = { id: b.id, name: b.name, type: ST_BACK[b.type] || 'metric', folder: (fo[b.folder] || {}).name || 'Other', dims: (b.dims || []).slice(), deps: (b.deps || []).slice() };
      if (b.desc) o.desc = b.desc; if (b.f) o.f = b.f; if (b.input) o.input = true;
      if (b.type === 'dimension') { o.items = num(b.items) || 10; items[b.name] = o.items; }
      if (b.type === 'transaction') o.rows = num(b.rows || b.sub) || 1000;
      o.props = (b.props || []).map(function (p) { return typeof p === 'string' ? { name: p } : p; });
      return o;
    });
    return { id: id, name: pj.app, from: pj.codename, items: items, blocks: blocks, derived: true };
  }

  function toPerformance(pj) {
    var fo = folderNames(pj), facts = pj.facts || {}, onBoard = {};
    pj.blocks.forEach(function (b) { if (b.type === 'board' || b.type === 'frame' || b.type === 'table') (b.deps || []).forEach(function (d) { onBoard[d] = 1; }); });
    var roles = Array.isArray(facts.roles) ? facts.roles : null;
    var unknown = ['cardinality', 'slow', 'storedratios'];
    if (!facts.settings) unknown.push('ratios', 'currency', 'errors', 'overrides');
    if (!roles) unknown.push('rls', 'write', 'imports', 'admins');
    return {
      source: 'model', app: pj.app, asOf: pj.phase || pj.codename, unknown: unknown,
      metrics: pj.blocks.filter(function (b) { return b.type === 'metric'; }).map(function (b) {
        return { name: b.name, folder: '/' + ((fo[b.folder] || {}).name || ''), type: b.dt || '', dims: b.dims || [], formula: b.f || '', aggT: b.aggT || '', aggO: b.aggO || '', onBoard: !!(b.onBoard || onBoard[b.id]),
          input: b.input ? 'ManualInput' : 'Formula', pct: !!b.pct, card: null, desc: !!b.desc, descText: b.desc || '', inError: !!b.inError, override: !!b.override, everyone: !!b.everyone };
      }),
      lists: pj.blocks.filter(function (b) { return b.type === 'dimension' || b.type === 'transaction'; }).map(function (b) { return { name: b.name, kind: b.type === 'transaction' ? 'TransactionList' : 'Dimension' }; }),
      issues: [], timed: [], timedChecked: false, roles: roles || []
    };
  }

  var BL_BACK = { source: 'erp', wtable: 'raw', transaction: 'list', dimension: 'dim', metric: 'metric', table: 'table', board: 'board', frame: 'frame', analysis: 'ai', app: 'ai' };
  var STAGES = [
    { id: 'erp', n: 'Record', sum: 'Records are created in the source systems.', sys: 'erp', floor: 0 },
    { id: 'dw', n: 'Land & model', sum: 'Source data is landed and shaped for Pigment.', sys: 'dw', floor: 1 },
    { id: 'ingest', n: 'Data & inputs', sum: 'Imports and typed-in values arrive in Pigment.', sys: 'epm', floor: 2 },
    { id: 'structure', n: 'Structure', sum: 'Lists and the assumptions every calculation reads.', sys: 'epm', floor: 2 },
    { id: 'calc', n: 'Calculate', sum: 'The planning calculations.', sys: 'epm', floor: 2 },
    { id: 'report', n: 'Report', sum: 'Results brought together for reporting.', sys: 'epm', floor: 2 },
    { id: 'consume', n: 'Consume', sum: 'The boards and frames people open.', sys: 'epm', floor: 3 },
    { id: 'analyze', n: 'Analyze', sum: 'Analyses and connected apps that read the model.', sys: 'ai', floor: 3 }
  ];
  function stageFor(b, fo) {
    if (b.type === 'source') return 'erp'; if (b.type === 'wtable') return 'dw'; if (b.type === 'board' || b.type === 'frame') return 'consume'; if (b.type === 'analysis' || b.type === 'app') return 'analyze';
    var s = (fo[b.folder] || {}).stage; return { ingest: 'ingest', structure: 'structure', plan: 'calc', report: 'report', consume: 'report', erp: 'ingest', warehouse: 'ingest', analyze: 'report' }[s] || 'calc';
  }
  function nodes(pj) {
    var fo = folderNames(pj);
    return pj.blocks.map(function (b) {
      return { id: b.id, n: b.name, k: BL_BACK[b.type] || 'metric', st: stageFor(b, fo), f: (fo[b.folder] || {}).name || 'Other', dims: (b.dims || []).slice(), deps: (b.deps || []).slice(), fx: b.f || '', says: b.desc || '', sub: b.sub || '',
        cols: (b.props || []).map(function (p) { return typeof p === 'string' ? p : p.name; }) };
    });
  }
  function procs(pj) { return (pj.processes || []).map(function (p) { return { id: p.id, n: p.name, says: p.says || '', ids: p.ids.slice() }; }); }
  function toBlueline(pj) {
    var ns = nodes(pj), used = {}; ns.forEach(function (n) { used[n.st] = 1; });
    return { name: pj.app, source: pj.codename + (pj.phase ? ' · ' + pj.phase : ''), floors: ['Source systems', 'Warehouse', 'Pigment model', 'Decisions'], stages: STAGES.filter(function (s) { return used[s.id]; }), nodes: ns, procs: procs(pj), roles: [], people: [], pii: [] };
  }

  /* Atlas draws one board and one frame as panels, under the ids "board" and "frame"; any others stay ordinary blocks. */
  function toAtlas(pj) {
    var ns = nodes(pj).filter(function (n) { return n.k !== 'ai'; }), ren = {}, panel = {};
    ['board', 'frame'].forEach(function (k) {
      var best = ns.filter(function (n) { return n.k === k; }).sort(function (a, b) { return b.deps.length - a.deps.length; })[0];
      ns.forEach(function (n) { if (n.k === k && n !== best) n.k = 'table'; });
      if (best) { ren[best.id] = k; panel[k] = best; }
    });
    var id = function (x) { return ren[x] || x; }, have = {}, names = {};
    ns.forEach(function (n) { n.id = id(n.id); have[n.id] = 1; names[n.id] = n; });
    ns.forEach(function (n) { n.deps = n.deps.map(id).filter(function (d) { return have[d]; }); });
    var face = function (k) { var p = panel[k]; if (!p) return null; var ids = p.deps.filter(function (d) { return names[d].k !== 'dim'; }).slice(0, 9); return { id: k, derived: true, widgets: ids.map(function (d) { return { n: names[d].n, kind: 'table', ids: [d] }; }) }; };
    var spec = (pj.requirements || []).map(function (r) { return { id: r.id, t: r.text, pri: r.pri || 'should', ids: (r.links || []).map(id).filter(function (x) { return have[x]; }) }; });
    spec.forEach(function (s) { if (!s.ids.length) s.gap = true; });
    return { derived: true, name: pj.app, asOf: pj.phase || pj.codename, historyAsOf: '', stages: STAGES, systems: [], nodes: ns, procs: procs(pj).map(function (p) { p.ids = p.ids.map(id).filter(function (x) { return have[x]; }); return p; }).filter(function (p) { return p.ids.length; }),
      traces: [], built: [], spec: spec, people: [], teams: [], needs: [], plans: [], board: face('board'), frame: face('frame'), pgRoles: [], pgRolesFrom: '', teamRoles: [], peopleNote: '' };
  }

  window.TLAdapt = { fromBlueline: fromBlueline, fromStats: fromStats, fromPigment: fromPigment, toStats: toStats, toPerformance: toPerformance, toBlueline: toBlueline, toAtlas: toAtlas };
})();
