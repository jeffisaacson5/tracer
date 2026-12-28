/* Tracer: the one door to Pigment (core). Every read any page makes goes through TLReads.call, so Settings can say
   what was read, and a person's choices about reading apply everywhere.

   One copy runs in the shell; pages inside it use that same copy. Choices are kept in this browser.
   Nothing read from Pigment is ever stored: the log holds the kind of request, the page, the time and the result code only.

   TLReads.call(tool, input)  -> the parsed answer, or throws { code, message }
   TLReads.prefs() / set(k,v) -> { on, structure, numbers, access, check, reopen, old }
   TLReads.log()              -> newest first, this visit only
   TLReads.onChange(fn)       -> after a choice changes or a read finishes */
(function () {
  'use strict';
  try { if (window.parent !== window && window.parent.TLReads) { window.TLReads = window.parent.TLReads; return; } } catch (e) {}
  var SERVER = (window.TracerConfig && window.TracerConfig.connector) || 'Pigment', KEY = 'tl:reads', OFF = 'turned_off';
  var GROUPS = {
    base: { name: 'Which apps you can open', why: 'Needed for any live read.' },
    structure: { name: 'Blocks and formulas', why: 'Names, folders, formulas, views, data flows, scenarios and open issues. The model map and formula pages need this.' },
    numbers: { name: 'Numbers', why: 'Values from metrics and views. Grids, live formula walk-throughs and tie-outs need this.' },
    access: { name: 'Roles', why: 'Role names and their permissions. The access layer needs this.' }
  };
  /* every request Tracer can make. tools/strip_check.py fails if this differs from tools/capabilities.json */
  var TOOLS = {
    get_organization_info: ['base', 'Workspace name'],
    get_applications: ['base', 'List of apps'],
    search_metrics_and_lists: ['structure', 'Metrics, lists and formulas'],
    get_data_dependency_tree: ['structure', 'What feeds a block'],
    list_issues: ['structure', 'Open formula issues'],
    get_top_blocks_by_performance: ['structure', 'Slowest blocks'],
    list_data_flows: ['structure', 'Data flows'],
    list_scenarios: ['structure', 'Scenarios'],
    search_views: ['structure', 'Saved views'],
    fetch_metric_data: ['numbers', 'Values of a metric'],
    fetch_view_data: ['numbers', 'Values in a view'],
    list_roles: ['access', 'Roles']
  };
  var DEF = { on: true, structure: true, numbers: true, access: true, check: 0, reopen: false, old: 14 };
  var P = Object.assign({}, DEF), LOG = [], subs = [], mcpP = null;
  try { var saved = JSON.parse(localStorage.getItem(KEY) || '{}'); Object.keys(DEF).forEach(function (k) { if (typeof saved[k] === typeof DEF[k]) P[k] = saved[k]; }); } catch (e) {}

  function tell() { subs.forEach(function (f) { try { f(); } catch (e) {} }); }
  function ready() {
    return mcpP || (mcpP = (async function () {
      try { var m = window.claude && typeof window.claude.use === 'function' ? await window.claude.use('mcp') : null; if (!m) mcpP = null; return m || null; } catch (e) { mcpP = null; return null; }
    })());
  }
  function parse(p) {
    if (typeof p === 'string') { try { return JSON.parse(p); } catch (e) { return p; } }
    if (p && Array.isArray(p.content) && p.content[0] && typeof p.content[0].text === 'string') return parse(p.content[0].text);
    return p;
  }
  function allowed(tool) { var t = TOOLS[tool]; return !!(P.on && t && (t[0] === 'base' || P[t[0]])); }
  function offText(tool) {
    if (!P.on) return 'Live reads from Pigment are off. Turn them on in Settings.';
    var t = TOOLS[tool]; return t ? 'Reading “' + GROUPS[t[0]].name.toLowerCase() + '” is off. Turn it on in Settings.' : 'Tracer is not set up to make this request.';
  }
  function page() { return location.hash.slice(1).split('/')[0]; }
  /* retried once, only when claude.ai marks the error as worth retrying */
  async function call(tool, input, retried) {
    if (!allowed(tool)) throw { code: OFF, message: offText(tool) };
    var m = await ready(); if (!m) throw { code: 'not_granted', message: '' };
    if (!allowed(tool)) throw { code: OFF, message: offText(tool) };
    var row = { tool: tool, what: TOOLS[tool][1], group: TOOLS[tool][0], page: page(), at: Date.now(), ok: null, code: '' };
    LOG.unshift(row); if (LOG.length > 60) LOG.pop();
    try {
      var r = await m.callTool(SERVER, tool, input || {}, { cache: false });
      row.ok = true; row.ms = Date.now() - row.at; tell();
      return parse(r && r.payload !== undefined ? r.payload : r);
    } catch (e) {
      row.ok = false; row.code = (e && e.code) || 'upstream_error'; row.ms = Date.now() - row.at; tell();
      if (e && e.retryable && !retried) { await new Promise(function (k) { setTimeout(k, Math.min(e.retryAfterMs || 900, 8000) + Math.random() * 700); }); return call(tool, input, true); }
      throw e && e.code ? e : { code: 'upstream_error', message: e && e.message };
    }
  }
  function set(k, v) {
    if (!(k in DEF) || typeof v !== typeof DEF[k]) return;
    P[k] = v; try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) {} tell();
  }
  window.TLReads = {
    server: SERVER, groups: GROUPS, tools: TOOLS, call: call, ready: ready, allowed: allowed, set: set,
    prefs: function () { return Object.assign({}, P); }, reset: function () { P = Object.assign({}, DEF); try { localStorage.removeItem(KEY); } catch (e) {} tell(); },
    log: function () { return LOG.slice(); }, onChange: function (fn) { subs.push(fn); }
  };
})();
