/* Framecraft — shell, learn tabs, costs and portfolio.
   Data comes from data/*.json, rebuilt on the Mac by build_data.py. */
(function () {
  'use strict';

  /* ------------------------------------------------------------------ utils */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const CENTS = '\u2063';
  function appendText(el, str) {
    if (str.indexOf(CENTS) < 0) { el.append(document.createTextNode(str)); return; }
    const re = /\u2063(\S+)/g; let last = 0, m;
    while ((m = re.exec(str))) {
      if (m.index > last) el.append(document.createTextNode(str.slice(last, m.index)));
      const sp = document.createElement('span'); sp.className = 'cents'; sp.textContent = m[1]; el.append(sp);
      last = m.index + m[0].length;
    }
    if (last < str.length) el.append(document.createTextNode(str.slice(last)));
  }
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') { if (typeof v === 'string' && v.indexOf(CENTS) >= 0) appendText(el, v); else el.textContent = v; }
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) { if (k.nodeType) el.append(k); else appendText(el, String(k)); }
    return el;
  }
  const SVGNS = 'http://www.w3.org/2000/svg';
  function s(tag, attrs, ...kids) {
    const el = document.createElementNS(SVGNS, tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
    for (const k of kids.flat()) if (k != null) el.append(k.nodeType ? k : document.createTextNode(String(k)));
    return el;
  }
  /* Dollars: whole dollars from $1 up; under $1 keeps cents and is drawn fainter (CENTS marks it). */
  const money = (v) => { if (v == null || isNaN(v)) return '—'; const a = Math.abs(v), sign = v < 0 ? '−$' : '$'; if (a >= 1 || a === 0) return sign + Math.round(a).toLocaleString('en-US'); return CENTS + sign + a.toFixed(2); };
  const num = (v) => Math.round(v).toLocaleString('en-US');
  const big = (v) => v >= 1e9 ? (v / 1e9).toFixed(1) + 'B' : v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : String(Math.round(v));
  const pct = (v) => (v * 100).toFixed(v < 0.1 ? 1 : 0) + '%';
  const date = (ts) => ts ? new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
  const shortDate = (ts) => ts ? new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—';
  const store = {
    get(k, d) { try { const v = localStorage.getItem('atlas:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('atlas:' + k, JSON.stringify(v)); } catch (e) {} },
  };
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DATA = { ready: false };

  /* ------------------------------------------------------------------ theme */
  /* Light and Dark only; Light is the default. */
  /* Light only: the host may set data-theme="dark" on the root; put it back to light. */
  function applyTheme() {
    const mode = 'light';
    if (document.documentElement.getAttribute('data-theme') !== mode) document.documentElement.setAttribute('data-theme', mode);
    $$('[data-theme-set]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeSet === mode)));
    $$('iframe.app-frame').forEach(syncFrameTheme);
  }
  function syncFrameTheme(f) {
    try {
      const r = f.contentDocument && f.contentDocument.documentElement;
      if (r) { r.setAttribute('data-theme', 'light'); r.classList.add('in-canvas'); }
    } catch (e) {}
  }
  $$('[data-theme-set]').forEach((b) => b.addEventListener('click', () => { applyTheme(b.dataset.themeSet); store.set('theme-choice', b.dataset.themeSet); }));
  applyTheme();
  try { new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); } catch (e) {}

  /* ----------------------------------------------------------------- router */
  const VIEWS = ['home', 'library', 'setup', 'surface', 'atlas-explainer', 'vision', 'see-to-decide', 'starter-kit', 'coach', 'harness', 'plugin', 'costs', 'portfolio', 'lumina', 'formula-lens', 'formula-stats', 'model-performance', 'build-patterns', 'clips', 'warehouse', 'compare-tabs', 'frame-strata', 'blockflow', 'blueline', 'graphite', 'pigment-frames', 'frame-matrix', 'surfaces', 'frame-world', 'whiteboard', 'frame-size', 'decision', 'stakeholders', 'beliefs', 'attention', 'data-stack', 'flow-3d', 'enterprise-stack', 'pigment-tour', 'build-studio', 'spec-to-build', 'workshop'];
  const ALIAS = { thesis: 'see-to-decide', 'think-by-moving': 'see-to-decide', tour: 'pigment-tour', 'pigment-3d': 'pigment-tour', playground: 'pigment-tour', platform: 'pigment-tour', clip: 'clips', questions: 'clips', video: 'clips', videos: 'clips', snowflake: 'warehouse', databricks: 'warehouse', dbt: 'warehouse', 'tie-out': 'warehouse', admin: 'setup', security: 'setup', access: 'setup', 'setup-and-access': 'setup', compare: 'compare-tabs', patterns: 'build-patterns', 'how-to-build': 'build-patterns', tools: 'library', 'all-tools': 'library', atlas: 'atlas-explainer', 'super-explainer': 'atlas-explainer', explainer: 'atlas-explainer', 'home-base': 'atlas-explainer', modeler: 'atlas-explainer', 'access-rights': 'atlas-explainer', 'data-flow': 'flow-3d', '3d': 'flow-3d', 'flow': 'flow-3d', 'data-underlayer': 'data-stack', stack: 'enterprise-stack', stacks: 'enterprise-stack', architecture: 'enterprise-stack', enterprise: 'enterprise-stack', sigma: 'enterprise-stack', coaching: 'coach', 'my-style': 'coach', starter: 'starter-kit', kit: 'starter-kit', start: 'home', overview: 'home', 'formula-studio': 'formula-lens', stats: 'formula-stats', blueprint: 'blueline', drawings: 'blueline', 'block-stats': 'formula-stats', scorecard: 'model-performance', 'model-health': 'model-performance', 'health-check': 'model-performance', performance: 'model-performance', framecraft: 'frame-strata', 'live-frame': 'frame-strata', 'x-ray': 'frame-strata', xray: 'frame-strata', 'walk-the-frame': 'frame-world', walk: 'frame-world', pigment: 'pigment-frames', frames: 'pigment-frames', matrix: 'frame-matrix', 'build-surfaces': 'surfaces', desk: 'surface', 'command-center': 'surface', today: 'surface', world: 'frame-world', size: 'frame-size', admin: 'frame-size', decide: 'decision', esg: 'stakeholders', stakeholder: 'stakeholders', belief: 'beliefs', build: 'build-studio', 'build-plan': 'build-studio', workshops: 'workshop', 'workshop-to-spec': 'workshop', discovery: 'workshop', transcript: 'workshop', 'how-a-build-runs': 'build-studio' };
  const HASH = { 'frame-strata': 'live-frame', 'frame-world': 'walk-the-frame' };
  const rendered = {};
  let current = null;
  function show(name) {
    let sub = '';
    if (name && name.indexOf('/') > 0) { sub = name.slice(name.indexOf('/') + 1); name = name.slice(0, name.indexOf('/')); }
    name = ALIAS[name] || name;
    if (!VIEWS.includes(name) || !TracerConfig.tabOn(name)) name = 'home';
    current = name;
    if (name !== 'home' && name !== 'library' && name !== 'setup') markVisited(name);
    VIEWS.forEach((v) => { const el = $('#view-' + v); if (el) el.hidden = v !== name; });
    paintNav(); paintHubTabs();
    const view = $('#view-' + name);
    if (view.classList.contains('app-view')) { mountApp(view); if (sub) openSub(view, sub); }
    else if (name === 'home') renderHome();
    else if (name === 'library') renderLibrary();
    else if (name === 'setup') { if (window.TracerSetup) window.TracerSetup.render($('#setupPage')); }
    else if (!rendered[name] && DATA.ready) { rendered[name] = true; RENDER[name](); initSections(view); }
    if (window.StencilLearn) { if (name === 'harness') window.StencilLearn.select(sub || null); else window.StencilLearn.leave(); }
    const hash = (HASH[name] || name) + (name === 'harness' && window.StencilLearn && window.StencilLearn.current() ? '/' + window.StencilLearn.current() : '');
    if (location.hash.slice(1) !== hash) { try { history.replaceState(null, '', '#' + hash); } catch (e) { location.hash = hash; } }
    paintPath();
  }
  window.addEventListener('hashchange', () => show(location.hash.slice(1)));
  /* #blockflow/walk and #formula-lens/walk open the app's walk-through: tell the app once its frame has loaded */
  function openSub(view, sub) {
    const f = $('iframe.app-frame', view); if (!f) return;
    const send = () => { try { f.contentWindow.postMessage({ tl: 'open', sub }, '*'); } catch (e) {} };
    if (f.dataset.loaded) send(); else f.addEventListener('load', () => setTimeout(send, 700), { once: true });
  }

  /* ------------------------------------------------ the path through Canvas */
  /* The tour: one suggested order through the apps. Visited stops are remembered in localStorage. */
  const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const PATH = ['graphite', 'formula-lens', 'blockflow', 'frame-strata', 'lumina'];
  const PSTOPS = {
    graphite: { role: 'Engine', name: 'Graphite', desc: 'How Pigment’s calculation engine works, in 3D: sparse cells, scoped recalculation, access rights and scenarios', why: 'Start with how the engine stores and recalculates cells. Everything else rests on it.' },
    'formula-lens': { role: 'Formulas', name: 'Formula Lens', desc: 'Walk a formula step by step on sample data: BY, ADD, REMOVE and FILTER line up dimensions and move the numbers', why: 'Then watch one formula reshape those cells, modifier by modifier.' },
    blockflow: { role: 'Model', name: 'Blockflow', desc: 'Map a model’s data flow, then follow one deal through every block while the running total ties out', why: 'Zoom out: formulas chain into blocks, and blocks into a model you can map and plan.' },
    'frame-strata': { role: 'Frame', name: 'Live Frame', desc: 'Trace every number on a Pigment Frame back to its blocks, in 3D or 2D', why: 'Follow the model’s numbers up into a Frame, and trace each one back down.' },
    lumina: { role: 'Finished frame', name: 'Lumina frame', desc: 'A finished Pigment Frame, built from the repo and running on sample data. Nothing is sent to Pigment.', why: 'Finish with a complete frame running on sample data.' },
  };
  /* After the last stop: the real frames in Pigment. Not a numbered stop, but the path control leads on to it. */
  const CODA = {
    coach: { role: 'Improve', name: 'Claude coach', desc: 'Live feedback on how you use Claude, with ranked next moves shown as before-and-after prompts from your own sessions' },
    'starter-kit': { role: 'Teach', name: 'Starter kit', desc: 'Help a finance team build its own Claude tools: a five-step walkthrough, a shared Tracker and Ask Claude to reshape it' },
    blueline: { role: 'Draw', name: 'Blueline', desc: 'A Pigment model drawn as an architect\'s set: plan, axonometric, section and schedule, with lineage on hover and processes in redline. Swap the model from the picker. Sample model.' },
    'formula-stats': { role: 'Census', name: 'Formula stats', desc: 'How every modifier, function and dimension is used across a model, where each block is used, and simulated calculation cost. Sample models.' },
    'atlas-explainer': { role: 'Home base', name: 'Atlas', desc: 'A modeler\'s home base for a Pigment app in 3D or 2D: sources on the left, the model in the middle, boards and frames on the right. Zoom from system to formula, follow a number to its source rows, replay how Pigment AI and Claude built each formula, see the model as any person, and learn access rights with your app\'s real roles.' },
    workshop: { role: 'Discover', name: 'Workshop to spec', desc: 'Turn a workshop transcript into decisions, open questions with owners, a draft spec and a sandbox you can run, then plan the build in Build Studio. Sample workshop, or your own transcript.' },
    'build-patterns': { role: 'Design', name: 'Build patterns', desc: 'Nine common planning needs and how to build each one in Pigment, animated on worked numbers, with the questions to ask first. Sample data.' },
    'compare-tabs': { role: 'Choose', name: 'Compare tabs', desc: 'What each data flow and plan tab does, where they overlap, and how they connect.' },
    'model-performance': { role: 'Check', name: 'Model performance', desc: 'Score a Pigment model on structure, formulas, performance and access rights, then work the fixes in priority order. Sample model, or your own read only.' },
    vision: { role: 'Vision', name: 'The vision', desc: 'Planning at the frontier: a calculation engine you can defend, and an experience you want to explore.' },
    whiteboard: { role: 'Sketch', name: 'Whiteboard', desc: 'Draw on paper you can see through, over any app in Tracer. Kept in this browser; download it as a PNG.' },
    'frame-world': { role: 'Play', name: 'Walk the Frame', desc: 'Walk a revenue frame in first person, then follow the finding to the office and out into the world. Sample data.' },
    decision: { role: 'Decide', name: 'Decision Frame', desc: 'A frame shaped around one decision: its context from messages, calls, projects and the model, reshaped to how you think, what you ask and how you feel. Sample data.' },
    'see-to-decide': { role: 'Think', name: 'See to decide', desc: 'Why a landscape you can see and push on leads to decisions a document doesn’t. Make three decisions from text, then from a live map, and time yourself on both. Sample data.' },
    beliefs: { role: 'Believe', name: 'Beliefs', desc: 'Each opinion behind a plan number kept with an owner, a range and a reason, then scored against actuals. Sample data.' },
    attention: { role: 'Focus', name: 'Attention', desc: 'A model formula decides what you see first, and every change to that rule or override of it is approved and logged. Sample data.' },
    'flow-3d': { role: 'Learn', name: 'Data flow in 3D', desc: 'Follow one deal from the CRM through the warehouse to a bar on a Pigment board, on a scale model of the whole data platform. Every row and total is worked out, and you can break a test to see what goes stale.' },
    clips: { role: 'Explain', name: 'Clips', desc: 'Ask a question about a Pigment model and watch a short film that answers it with the model’s own numbers. Every total is checked, and you can save the video.' },
    warehouse: { role: 'Check', name: 'Warehouse', desc: 'Follow one order through dbt into Pigment, see the same change made both ways, and tie a Pigment metric out to Snowflake or Databricks with every difference explained.' },
    'pigment-tour': { role: 'Learn', name: 'Pigment in 3D', desc: 'Walk through how Pigment works, screen by screen: folders, formulas, the playground, dependencies, the Graphite engine, boards in edit mode, frames and the Modeler agent. Every screen works, on one small sample model.' },
    'enterprise-stack': { role: 'Learn', name: 'Enterprise stack', desc: 'A 3D model of a whole company data architecture, with finance and Pigment at the centre. Swap one product or the entire stack, follow a number from the ledger to a decision and back, and see where the time goes. Sample figures.' },
    'data-stack': { role: 'Learn', name: 'Data underlayer', desc: 'How Snowflake, dbt and DuckDB shape the numbers before they reach Pigment: an animated pipeline, a replay of the real Lumina build, a cost calculator, glossary and roadmap.' },
    stakeholders: { role: 'Care', name: 'Stakeholders', desc: 'Wellness for every group a decision touches, not just shareholders: weigh them your way and see who gains and who bears the cost. Sample data.' },
    'frame-size': { role: 'Admin', name: 'Frame size', desc: 'How much of the 1 MiB Pigment limit each part of the frame uses, and what to trim first' },
    'frame-matrix': { role: 'Plan', name: 'Frame vs Tracer', desc: 'What is in the Pigment frame, what is in this artifact, where to build next, and what to share on GitHub' },
    surfaces: { role: 'Choose', name: 'Build surfaces', desc: 'When to build with Pigment AI, VS Code + Claude, or Claude Desktop, and how to relay a build between them' },
    'pigment-frames': { role: 'In Pigment', name: 'Pigment Frames', desc: 'Your real Lumina frames in Pigment, with previews on sample data and links to open each one' },
  };
  CODA['build-studio'] = { role: 'Build', name: 'Build Studio', desc: 'How a Pigment app gets built: an animated timeline of who builds which block, when, and who waits on whom, with a critical path and a first day and week for each role. Sample build of the Blockflow model.' };
  CODA['spec-to-build'] = { role: 'Build', name: 'Spec to build', desc: 'Every requirement in one register, traced to the blocks that meet it, grouped into build phases with owners, and the Claude Code prompts that kick each phase off. Works on the sample or an open project.' };
  CODA.surface = { role: 'Home', name: 'Surface', desc: 'Your home desk: Claude lays out what you are thinking about in chat, animated, beside your workflows and open decisions.' };
  const MORE = [
    ['plugin', 'Pigment plugin', 'The skills that teach Claude Pigment, and how often each is used.'],
    ['costs', 'Costs & ROI', 'What these apps cost to build and run, with an estimator.'],
    ['portfolio', 'App portfolio', 'Every app side by side, measured.'],
  ];
  const MAIN_FRAME = (TracerConfig.pigment && TracerConfig.pigment.mainFrame) || null; /* engagement/tracer.config.js */
  const EXT = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3h4v4M13 3 7.5 8.5M12 9.5V13H3V4h3.5"/></svg>';
  const visited = store.get('visited', {}) || {};
  function markVisited(v) {
    if (visited[v]) return;
    visited[v] = Date.now(); store.set('visited', visited);
  }
  function goStop(v) { show(v); }
  const ARROW = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>';
  const TICK = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg>';
  function navIcon(v) { return '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">' + NAV[v].icon + '</svg>'; }
  const models = () => window.TLModels || null;
  const follows = (v) => !!(models() && models().follows(v));
  /* The core tools: what someone wants to do with the current model, and the page that does it. */
  const JOBS = [
    ['Plan', 'Decide what to build', [
      ['workshop', 'Turn a workshop into a spec'],
      ['spec-to-build', 'Trace each requirement to its blocks'],
      ['build-studio', 'Schedule who builds what, and when'],
    ]],
    ['Understand', 'See how it works', [
      ['atlas-explainer', 'See the whole app in one picture'],
      ['blockflow', 'Follow the data from block to block'],
      ['formula-lens', 'Step through a formula'],
      ['clips', 'Ask a question, watch the answer'],
    ]],
    ['Check', 'Find what to fix', [
      ['model-performance', 'Score the model and rank the fixes'],
      ['formula-stats', 'See which functions it leans on'],
      ['warehouse', 'Tie it out to Snowflake or Databricks'],
      ['blueline', 'Draw it as a set of plans'],
    ]],
  ];
  /* Everything else, by what it is for. All tools lists the core tools first, then these. */
  const SHELVES = [
    ['Learn Pigment and Claude', ['pigment-tour', 'enterprise-stack', 'build-patterns', 'graphite', 'flow-3d', 'data-stack', 'surfaces', 'harness', 'plugin', 'coach', 'starter-kit']],
    ['Frames', ['frame-strata', 'lumina', 'pigment-frames', 'frame-matrix', 'frame-size']],
    ['Ideas in progress', ['surface', 'vision', 'see-to-decide', 'decision', 'stakeholders', 'beliefs', 'attention', 'whiteboard']],
    ['Behind the build', ['compare-tabs', 'costs', 'portfolio']],
  ];
  const toolInfo = (v) => { const x = PSTOPS[v] || CODA[v], m = MORE.find((r) => r[0] === v); return { name: (NAV[v] && NAV[v].label) || (x && x.name) || v, desc: (x && x.desc) || (m && m[2]) || '' }; };
  const plural = (k, one, many) => k + ' ' + (k === 1 ? one : many || one + 's');
  function modelCounts(pj) {
    const c = {}; pj.blocks.forEach((b) => { c[b.type] = (c[b.type] || 0) + 1; });
    return [[(c.dimension || 0) + (c.transaction || 0), 'list'], [c.metric || 0, 'metric'], [c.table || 0, 'table'], [(c.board || 0) + (c.frame || 0), 'board'], [c.source || 0, 'source']].filter((x) => x[0]);
  }
  function renderHome() {
    const page = $('#homePage'); if (!page) return;
    const cur = models() && models().current();
    const E = TracerConfig.engagement || {};
    const head = h('header', { class: 'hm-model' });
    if (cur) {
      const where = cur.group === 'client' ? (E.client || E.name) : cur.group === 'open' ? 'Open in this tab' : 'Sample model';
      const sw = h('button', { type: 'button', class: 'btn primary', text: 'Switch model', onclick: () => models().open() });
      head.append(h('div', { class: 'hm-id' }, h('p', { class: 'hm-where', text: where }), h('h1', { text: cur.name }), cur.note ? h('p', { class: 'hm-note', text: cur.note }) : null),
        h('dl', { class: 'hm-counts' }, ...modelCounts(cur.project).map(([k, w]) => h('div', {}, h('dt', { text: k === 1 ? w : w + 's' }), h('dd', { text: k.toLocaleString('en-US') })))),
        sw);
      const own = (TracerConfig.config.models || []).find((m) => m.id === cur.id), old = window.TLReads.prefs().old;
      if (own && own.readOn && old) { const d = Math.floor((Date.now() - new Date(own.readOn + 'T12:00:00')) / 864e5); if (d > old) $('.hm-id', head).append(h('p', { class: 'hm-old', text: 'This is a saved copy, read ' + d + ' days ago. Pigment may have changed since.' })); }
    } else head.append(h('div', { class: 'hm-id' }, h('h1', { text: 'No model is open' }), h('p', { class: 'hm-note', text: 'The model did not load. Reload the page, or open another one.' })), h('button', { type: 'button', class: 'btn primary', text: 'Choose a model', onclick: () => models() && models().open() }));
    const cols = h('div', { class: 'hm-jobs' });
    JOBS.forEach(([title, sub, rows]) => {
      const on = rows.filter(([v]) => TracerConfig.tabOn(v)); if (!on.length) return;
      const ul = h('ul', {});
      on.forEach(([v, t]) => { const b = h('button', { type: 'button', onclick: () => show(v) }); b.innerHTML = navIcon(v) + '<span><b>' + esc(t) + '</b><small>' + esc(NAV[v].label) + '</small></span>'; ul.append(h('li', {}, b)); });
      cols.append(h('section', {}, h('h2', { text: title }), h('p', { text: sub }), ul));
    });
    const links = h('div', { class: 'hm-links' });
    const link = (title, text, go) => { const b = h('button', { type: 'button', onclick: go }); b.innerHTML = '<b>' + esc(title) + '</b><span>' + esc(text) + '</span>'; links.append(b); };
    link('All tools', plural(allTools().length, 'page') + ', by what they are for', () => show('library'));
    link(tour ? 'Continue the tour' : 'Take the tour', PATH.length + ' stops, from one cell to a finished frame', startTour);
    link('Settings', 'Pigment connection, refresh, who sees what', () => show('setup'));
    if (TracerConfig.tabOn('pigment-frames')) link('Frames in Pigment', MAIN_FRAME ? 'Open ' + MAIN_FRAME.name + ' and the others' : 'Preview and open them', () => show('pigment-frames'));
    page.replaceChildren(head, cols, links);
  }
  const allTools = () => JOBS.flatMap((j) => j[2].map((r) => r[0])).concat(SHELVES.flatMap((x) => x[1])).filter((v) => NAV[v] && TracerConfig.tabOn(v));
  let libQ = '';
  function renderLibrary() {
    const page = $('#libraryPage'); if (!page) return;
    const q = h('input', { type: 'search', class: 'lib-q', placeholder: 'Search tools', 'aria-label': 'Search tools', value: libQ });
    const body = h('div', { class: 'lib-body' });
    const card = (v) => {
      const i = toolInfo(v), k = hubOf(v), on = inMenu(v), under = !on && k && inMenu(k);
      const open = h('button', { type: 'button', class: 'lib-open', onclick: () => show(v) });
      open.innerHTML = navIcon(v) + '<span><b>' + esc(i.name) + '</b><small>' + esc(i.desc) + '</small></span>';
      const pin = h('button', { type: 'button', class: 'lib-pin', 'aria-pressed': String(on), disabled: v === 'library', text: on ? 'In menu' : 'Add to menu', 'aria-label': (on ? 'Remove ' : 'Add ') + i.name + (on ? ' from the menu' : under ? ' to the menu as its own item' : ' to the menu') });
      pin.addEventListener('click', () => { setPinned(v, !inMenu(v)); paint(); const again = $('[data-tool="' + v + '"] .lib-pin', body); if (again) again.focus(); });
      return h('li', { 'data-tool': v }, open, h('div', { class: 'lib-meta' }, h('span', { class: follows(v) || v === 'formula-lens' ? 'lib-follow' : '', text: [under ? 'In ' + itemLabel(k) : '', v === 'compare-tabs' ? '' : follows(v) ? 'Shows your model' : v === 'formula-lens' ? 'Opens your formulas' : 'Has its own example'].filter(Boolean).join(' · ') }), pin));
    };
    const paint = () => {
      const w = libQ.trim().toLowerCase(), hit = (v) => { const i = toolInfo(v); return !w || (i.name + ' ' + i.desc).toLowerCase().includes(w); };
      const shelves = JOBS.map((j) => [j[0], j[2].map((r) => r[0])]).concat(SHELVES).map(([t, l]) => [t, l.filter((v) => NAV[v] && TracerConfig.tabOn(v) && hit(v))]).filter((x) => x[1].length);
      body.replaceChildren(...(shelves.length ? shelves.map(([t, l]) => h('section', {}, h('h2', { text: t }), h('ul', { class: 'lib-grid' }, ...l.map(card)))) : [h('p', { class: 'muted', text: 'No tool matches “' + libQ.trim() + '”. Try a shorter word.' })]));
    };
    q.addEventListener('input', () => { libQ = q.value; paint(); });
    page.replaceChildren(h('header', { class: 'lib-head' }, h('div', {}, h('h1', { text: 'All tools' }), h('p', {}, 'Every page, including the ones that share a menu item. ', h('button', { type: 'button', class: 'lib-cmp', text: 'Compare the data flow and plan tabs', onclick: () => show('compare-tabs') }))), q), body);
    paint();
  }
  /* The tour is five stops in a fixed order. Its previous and next control shows only while the tour is on. */
  let tour = !!store.get('tour', false);
  function setTour(on) { tour = on; store.set('tour', on); paintPath(); }
  function startTour() { setTour(true); goStop(PATH.find((v) => !visited[v]) || PATH[0]); }
  /* Every app bar reads the same way: name, what it does, which model it shows, then the actions. */
  const ICON_RELOAD = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.6-3.7M13 2.5v3h-3"/></svg>';
  const ICON_FULL = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2.8H2.8V6M10 2.8h3.2V6M6 13.2H2.8V10M10 13.2h3.2V10"/></svg>';
  const modelFormulas = () => { const c = models() && models().current(); return c ? c.project.blocks.filter((b) => b.type === 'metric' && b.f).sort((a, b) => a.name.localeCompare(b.name)) : []; };
  function openFormula(id) {
    const c = models().current(), byId = {}; c.project.blocks.forEach((b) => { byId[b.id] = b; });
    const b = byId[id]; if (!b || !window.__canvas) return;
    window.__canvas.open('formula-studio', { from: c.name, block: { name: b.name, kind: b.type, formula: b.f, dims: b.dims || [], app: c.name,
      inputs: (b.deps || []).map((i) => byId[i]).filter((x) => x && x.type !== 'dimension').map((x) => ({ name: x.name, dims: x.dims || [], formula: x.f || '' })) } });
  }
  function paintFormulaPick() {
    const pick = $('#view-formula-lens .ab-pick'); if (!pick) return;
    const l = modelFormulas(), c = models() && models().current(); pick.hidden = !l.length;
    pick.replaceChildren(h('option', { value: '', text: c ? 'Open a formula from ' + c.name : '' }), ...l.map((b) => h('option', { value: b.id, text: b.name })));
  }
  function paintPath() {
    const back = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 8H3M7 4 3 8l4 4"/></svg>';
    $$('.app-view').forEach((view) => {
      const v = view.id.replace(/^view-/, ''), s = PSTOPS[v] || CODA[v], bar = $('.app-bar', view);
      if (!s || !bar) return;
      const nameEl = $(':scope > b', bar), descEl = $(':scope > span:not(.ab-model)', bar), reload = $('[data-reload]', bar);
      if (nameEl) nameEl.textContent = s.name;
      if (descEl) { descEl.textContent = s.desc; descEl.title = s.desc; }
      if (reload && !reload.classList.contains('ab-ic')) { reload.classList.add('ab-ic'); reload.innerHTML = ICON_RELOAD; reload.title = 'Reload this page'; reload.setAttribute('aria-label', 'Reload this page'); }
      if (v !== 'compare-tabs' && !$('.ab-model', bar)) {
        const chip = follows(v) ? h('button', { type: 'button', class: 'ab-model', 'data-model-chip': true, onclick: () => models().open() })
          : h('span', { class: 'ab-model own', text: 'Own example', title: 'This page brings its own example and does not change with the model' });
        nameEl.after(chip);
        /* Formula Lens computes on its own small sample, so it takes one formula at a time from the model instead of the whole model */
        if (v === 'formula-lens') { const pick = h('select', { class: 'ab-pick', 'aria-label': 'Open a formula from the current model', onchange: () => { openFormula(pick.value); pick.selectedIndex = 0; } }); chip.after(pick); }
      }
      let nav = $('.cv-path', bar);
      const i = PATH.indexOf(v);
      if (!tour || i < 0) { if (nav) nav.remove(); return; }
      if (!nav) {
        nav = h('nav', { class: 'cv-path', 'aria-label': 'Tour' }); bar.insertBefore(nav, reload);
        nav.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.end) { setTour(false); if (b.dataset.end === 'done') show('home'); } else goStop(b.dataset.go); });
      }
      const prev = PATH[i - 1], next = PATH[i + 1];
      nav.innerHTML = '<span class="cv-pl">Tour ' + (i + 1) + ' of ' + PATH.length + '</span>' +
        (prev ? '<button type="button" class="cv-pprev" data-go="' + prev + '" title="Back to ' + esc(PSTOPS[prev].name) + '" aria-label="Back to ' + esc(PSTOPS[prev].name) + '">' + back + '</button>' : '') +
        (next ? '<button type="button" class="cv-pnext" data-go="' + next + '">Next: <b>' + esc(PSTOPS[next].name) + '</b>' + ARROW + '</button>' : '<button type="button" class="cv-pnext" data-end="done"><b>Finish</b>' + TICK + '</button>') +
        '<button type="button" class="cv-pend" data-end="1" title="End the tour" aria-label="End the tour">×</button>';
    });
    if (models()) models().paint();
    paintFormulaPick();
  }

  paintPath();

  /* -------------------------------------------- nav: reorder, star, extras */
  const NAV = {
    home: { label: 'Home', icon: '<path d="M3 9.2 10 3.5l7 5.7V16a1 1 0 0 1-1 1h-3.8v-4.6H7.8V17H4a1 1 0 0 1-1-1z" stroke-linejoin="round"/>' },
    library: { label: 'All tools', icon: '<rect x="3" y="3" width="5.5" height="5.5" rx="1.2"/><rect x="11.5" y="3" width="5.5" height="5.5" rx="1.2"/><rect x="3" y="11.5" width="5.5" height="5.5" rx="1.2"/><rect x="11.5" y="11.5" width="5.5" height="5.5" rx="1.2"/>' },
    harness: { label: 'Agent kit', tag: '', icon: '<path d="M2.5 15.4V4.8a1.3 1.3 0 0 1 1.3-1.3h3.4l1.6 1.8h7.4a1.3 1.3 0 0 1 1.3 1.3v8.8a1.3 1.3 0 0 1-1.3 1.3H3.8a1.3 1.3 0 0 1-1.3-1.3z" stroke-linejoin="round"/><circle cx="7" cy="9.6" r="1.7"/><rect x="11" y="8" width="3.5" height="3.4" rx=".5"/><path d="M5.3 14.6 7 11.9l1.7 2.7z" stroke-linejoin="round"/><path d="M11 14.2h3.5" stroke-linecap="round"/>' },
    plugin: { label: 'Pigment plugin', tag: '', icon: '<path d="M7.5 2.5v4M12.5 2.5v4"/><path d="M5 6.5h10v3a5 5 0 0 1-10 0z"/><path d="M10 14.5v3"/>' },
    costs: { label: 'Costs & ROI', tag: '', icon: '<path d="M10 2.5v15"/><path d="M13.6 6.2c-.3-1.4-1.8-2.2-3.6-2.2-2 0-3.6 1-3.6 2.6 0 3.7 7.3 2 7.3 5.7 0 1.7-1.7 2.8-3.7 2.8-1.9 0-3.5-.9-3.8-2.4"/>' },
    portfolio: { label: 'App portfolio', tag: '', icon: '<path d="M4.5 2.5h7.5l3.5 3.5v11.5h-11z" stroke-linejoin="round"/><path d="M12 2.5V6h3.5" stroke-linejoin="round"/><path d="m8.3 10.2-2 1.9 2 1.9M11.7 10.2l2 1.9-2 1.9" stroke-linecap="round" stroke-linejoin="round"/>' },
    'formula-lens': { label: 'Formula Lens', tag: '', icon: '<path d="M11.5 3.2c-1.5-.6-3 .1-3.4 1.8L6.2 14.6c-.4 1.7-1.8 2.4-3.2 1.9"/><path d="M4.8 8.3h5.6"/><path d="m12 10.5 4.5 5M16.5 10.5l-4.5 5"/>' },
    blueline: { label: 'Blueline', tag: 'New', icon: '<rect x="3" y="3.5" width="14" height="13" rx="1"/><path d="M3 13h14M11.5 13v3.5M6 6.5h5M6 9h7" stroke-linecap="round"/>' },
    blockflow: { label: 'Blockflow', tag: '', icon: '<rect x="2.5" y="3.5" width="4.5" height="4" rx="1"/><rect x="2.5" y="12.5" width="4.5" height="4" rx="1"/><rect x="13" y="8" width="4.5" height="4" rx="1"/><path d="M7 5.5h1.8c.9 0 1.5.6 1.5 1.5v1.5c0 .9.6 1.5 1.5 1.5H13M7 14.5h1.8c.9 0 1.5-.6 1.5-1.5v-1.5c0-.9.6-1.5 1.5-1.5" stroke-linecap="round" stroke-linejoin="round"/>' },
    lumina: { label: 'Lumina frame', tag: '', icon: '<rect x="2.5" y="3" width="15" height="14" rx="2"/><path d="M2.5 7h15"/><path d="m5.5 14 2.6-3 2 1.8 3.4-4.3"/>' },
    graphite: { label: 'Graphite', tag: '', icon: '<path d="m10 2.5 6.5 3.75v7.5L10 17.5l-6.5-3.75v-7.5z" stroke-linejoin="round"/><path d="M3.5 6.25 10 10l6.5-3.75M10 10v7.5" stroke-linejoin="round"/><circle cx="10" cy="10" r="1.3" fill="currentColor" stroke="none"/>' },
    'frame-matrix': { label: 'Frame vs Tracer', tag: '', icon: '<rect x="2.5" y="3.5" width="15" height="13" rx="1.5"/><path d="M2.5 8h15M2.5 12.5h15M8 3.5v13M12.5 3.5v13"/>' },
    'pigment-frames': { label: 'Pigment Frames', tag: '', icon: '<rect x="2.5" y="4" width="11" height="9" rx="1.5"/><path d="M2.5 7h11"/><path d="M11 16.5h6.5V10" stroke-linecap="round" stroke-linejoin="round"/><path d="m11 16.5 6.5-6.5" stroke-linecap="round"/>' },
    'frame-strata': { label: 'Live Frame', tag: '', icon: '<path d="m10 2.5 7 3.8-7 3.8-7-3.8z"/><path d="m3 12.2 7 3.8 7-3.8"/><path d="M6.5 8.3v5.5M13.5 8.3v5.5" stroke-dasharray="1.4 1.6"/>' },
  };
  NAV['formula-stats'] = { label: 'Formula stats', tag: 'New', icon: '<path d="m1 7.8 3.4 4.4M4.4 7.8 1 12.2" stroke-linecap="round"/><path d="M10 4.2H8.2v11.6H10M16.2 4.2H18v11.6h-1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="13.1" cy="8" r="1" fill="currentColor" stroke="none"/><circle cx="13.1" cy="12" r="1" fill="currentColor" stroke="none"/>' };
  NAV['build-patterns'] = { label: 'Build patterns', tag: 'New', icon: '<rect x="2.5" y="3" width="6" height="5" rx="1"/><rect x="2.5" y="12" width="6" height="5" rx="1"/><rect x="12" y="7.5" width="5.5" height="5" rx="1"/><path d="M8.5 5.5h1.8v9H8.5M10.3 10H12"/>' };
  NAV['compare-tabs'] = { label: 'Compare tabs', tag: '', icon: '<rect x="2.5" y="3.5" width="15" height="13" rx="1.5"/><path d="M2.5 8h15M7.5 3.5v13"/><circle cx="12.5" cy="12.2" r="1.6" fill="currentColor" stroke="none"/>' };
  NAV['model-performance'] = { label: 'Model performance', tag: 'New', icon: '<path d="M3.5 16.5V11M8 16.5V7.5M12.5 16.5v-6M17 16.5V4" stroke-width="2" stroke-linecap="round"/>' };
  NAV['build-studio'] = { label: 'Build Studio', tag: 'New', icon: '<path d="M3 5h6M6 10h8M10 15h7" stroke-width="2.4" stroke-linecap="round"/><path d="M2.5 2.5v15" stroke-linecap="round" opacity=".45"/>' };
  NAV.workshop = { label: 'Workshop to spec', tag: 'New', icon: '<path d="M3 4.5h9M3 8h7M3 11.5h5" stroke-linecap="round"/><path d="M12.5 10.5l2 2 3.5-4.5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 15.5h14" stroke-linecap="round" opacity=".45"/>' };
  NAV['spec-to-build'] = { label: 'Spec to build', tag: 'New', icon: '<rect x="3" y="2.5" width="11" height="15" rx="2"/><path d="M6 7h5M6 10.5h5M6 14h3"/><path d="M14.5 11.5l2.2 2.2 3.3-4.2" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' };
  NAV.surfaces = { label: 'Build surfaces', tag: 'New', icon: '<rect x="2.5" y="3" width="6" height="6" rx="1.2"/><rect x="11.5" y="3" width="6" height="6" rx="1.2"/><rect x="7" y="11.5" width="6" height="6" rx="1.2"/><path d="M8.5 6h3M6 9l2 2.5M14 9l-2 2.5" stroke-linecap="round"/>' };
  NAV['frame-size'] = { label: 'Frame size', tag: 'Admin', icon: '<rect x="3" y="8" width="14" height="5" rx="1.2"/><path d="M3 10.5h9.5"/><path d="M6 4.5h8M6 15.5h5"/>' };
  NAV.coach = { label: 'Claude coach', tag: 'New', icon: '<circle cx="10" cy="10" r="7.2"/><path d="M10 5.6v4.6l3 1.8" stroke-linecap="round"/><path d="M4.2 15.8l1.6-1.6M15.8 15.8l-1.6-1.6" stroke-linecap="round"/>' };
  NAV['starter-kit'] = { label: 'Starter kit', tag: 'New', icon: '<rect x="3" y="3.5" width="14" height="13" rx="1.5"/><path d="M6.5 8l1.3 1.3L10.3 7M6.5 12.5l1.3 1.3 2.5-2.3M12 8h2.5M12 12.5h2.5" stroke-linecap="round" stroke-linejoin="round"/>' };
  NAV.vision = { label: 'The vision', tag: '', icon: '<circle cx="10" cy="10" r="3"/><circle cx="10" cy="10" r="7.2"/><path d="M10 2.8v2.4M10 14.8v2.4M2.8 10h2.4M14.8 10h2.4"/>' };
  NAV.whiteboard = { label: 'Whiteboard', tag: '', icon: '<path d="M4 16l2.9-.8 8.9-8.9a1.8 1.8 0 0 0-2.6-2.6l-8.9 8.9z"/><path d="M12.2 5l2.6 2.6"/>' };
  /* Walk the Frame has no tab: it opens only from the Walk the Frame buttons. */
  NAV.surface = { label: 'Surface', tag: 'Home', icon: '<rect x="2.5" y="4" width="15" height="10" rx="2"/><path d="M6 17h8M10 14v3"/><path d="M5.5 11 8 8.5l2 1.8 4-4" stroke-linecap="round" stroke-linejoin="round"/>' };
  NAV.decision = { label: 'Decision Frame', tag: 'New', icon: '<path d="M10 2.5v4M10 13.5v4"/><path d="M4 6.5h9.5l2.5 2.3-2.5 2.2H4z" stroke-linejoin="round"/>' };
  NAV.stakeholders = { label: 'Stakeholders', tag: 'New', icon: '<circle cx="10" cy="5.5" r="2.2"/><circle cx="4.5" cy="13" r="2.2"/><circle cx="15.5" cy="13" r="2.2"/><path d="M8.4 7.2 5.8 11M11.6 7.2l2.6 3.8M6.8 13h6.4"/>' };
  NAV['atlas-explainer'] = { label: 'Atlas', tag: 'New', icon: '<circle cx="10" cy="10" r="7.5"/><path d="M2.5 10h15M10 2.5c2.2 2.1 3.2 4.6 3.2 7.5s-1 5.4-3.2 7.5c-2.2-2.1-3.2-4.6-3.2-7.5s1-5.4 3.2-7.5z" stroke-linejoin="round"/>' };
  NAV['flow-3d'] = { label: 'Data flow in 3D', tag: 'New', icon: '<path d="m10 2.5 6.5 3.75v7.5L10 17.5l-6.5-3.75v-7.5z" stroke-linejoin="round"/><circle cx="6.5" cy="9" r="1.2" fill="currentColor" stroke="none"/><circle cx="10" cy="11" r="1.2" fill="currentColor" stroke="none"/><circle cx="13.5" cy="9" r="1.2" fill="currentColor" stroke="none"/>' };
  NAV.clips = { label: 'Clips', tag: 'New', icon: '<rect x="2.5" y="4" width="15" height="12" rx="2"/><path d="M8.3 7.3v5.4l4.4-2.7z" stroke-linejoin="round"/>' };
  NAV.warehouse = { label: 'Warehouse', tag: 'New', icon: '<path d="M2.5 8 10 3.5 17.5 8v8.5h-15z" stroke-linejoin="round"/><path d="M6 16.5V11h8v5.5M6 13.7h8"/>' };
  NAV['pigment-tour'] = { label: 'Pigment in 3D', tag: 'New', icon: '<path d="M3 5.500 13 3v10.500L3 15.500z" stroke-linejoin="round"/><path d="m13 6 4 1.200v8L13 13.500M6 8.200l4-.9M6 11.200l4-.8" stroke-linecap="round" stroke-linejoin="round"/>' };
  NAV['enterprise-stack'] = { label: 'Enterprise stack', tag: 'New', icon: '<path d="m10 2.5 7 3.4-7 3.4-7-3.4z" stroke-linejoin="round"/><path d="m3 10 7 3.4 7-3.4M3 13.9l7 3.4 7-3.4" stroke-linejoin="round"/>' };
  NAV['data-stack'] = { label: 'Data underlayer', tag: 'New', icon: '<ellipse cx="10" cy="5" rx="6" ry="2.3"/><path d="M4 5v10c0 1.3 2.7 2.3 6 2.3s6-1 6-2.3V5"/><path d="M4 10c0 1.3 2.7 2.3 6 2.3s6-1 6-2.3"/>' };
  NAV.beliefs = { label: 'Beliefs', tag: 'New', icon: '<path d="M3 6h14M3 10h14M3 14h14" stroke-dasharray="0" opacity=".35"/><path d="M5 6h6M8 10h8M4 14h5" stroke-linecap="round" stroke-width="2"/>' };
  NAV['see-to-decide'] = { label: 'See to decide', tag: 'New', icon: '<path d="M2.5 9S5.300 4.500 10 4.500 17.500 9 17.500 9 14.700 13.500 10 13.500 2.500 9 2.500 9z" stroke-linejoin="round"/><circle cx="10" cy="9" r="2"/><path d="m7.500 16.500 1.700 1.500 3.300-3" stroke-linecap="round" stroke-linejoin="round"/>' };
  NAV.attention = { label: 'Attention', tag: 'New', icon: '<rect x="2.5" y="3" width="9" height="9" rx="1.5"/><rect x="13" y="3" width="4.5" height="4" rx="1"/><rect x="13" y="8.5" width="4.5" height="3.5" rx="1"/><rect x="2.5" y="13.5" width="15" height="3.5" rx="1"/>' };
  /* The menu is one list to arrange: star, drag, rename and hide. Pages that belong together share one item. The item opens its
     first page, the arrow lists the rest, and the same pages are tabs above the page itself. Every page keeps all it does. */
  const HUBS = {
    'build-studio': ['build-studio', 'workshop', 'spec-to-build', 'build-patterns'],
    blockflow: ['blockflow', 'atlas-explainer', 'clips', 'see-to-decide'],
    'formula-lens': ['formula-lens', 'formula-stats'],
    'flow-3d': ['flow-3d', 'pigment-tour', 'enterprise-stack', 'data-stack', 'graphite'],
    'frame-strata': ['frame-strata', 'lumina', 'pigment-frames', 'frame-matrix', 'frame-size'],
    surface: ['surface', 'whiteboard', 'vision'],
    'starter-kit': ['starter-kit'],
    'model-performance': ['model-performance', 'warehouse'],
    decision: ['decision', 'stakeholders', 'beliefs', 'attention'],
    'compare-tabs': ['compare-tabs'],
  };
  const HUB_LABEL = { decision: 'Ideas' };
  const hubOf = (v) => Object.keys(HUBS).find((k) => HUBS[k].includes(v)) || null;
  const hubPages = (k) => HUBS[k].filter((v) => NAV[v] && TracerConfig.tabOn(v));
  const itemLabel = (v) => HUB_LABEL[v] || NAV[v].label;
  const itemOn = (v) => (HUBS[v] ? hubPages(v).length > 0 : TracerConfig.tabOn(v));
  /* an item of its own: a page that leads a hub, or one that is in none */
  const ownItem = (v) => !!HUBS[v] || !hubOf(v);
  const NAV_CORE = { top: ['home'], learn: ['build-studio', 'blockflow', 'formula-lens', 'blueline', 'flow-3d', 'frame-strata', 'surface', 'model-performance'], extras: ['decision', 'library'], hidden: [] };
  const NAV_DEFAULT = { order: NAV_CORE, starred: ['build-studio', 'blockflow', 'formula-lens', 'blueline', 'flow-3d', 'frame-strata'] };
  /* Groups: Core plus user-made ones (ids "g-…"). `groups` is their order in the main rail; Extras sits in its own block below
     and stays last. "hidden" is not drawn: All tools brings a hidden page back. */
  const BUILTIN_GROUPS = ['top', 'learn'];
  const isCustomGroup = (g) => /^g-[a-z0-9]+$/.test(g);
  let navPrefs = store.get('nav4', null) ? normalizePrefs(store.get('nav4', null)) : fromOldMenu(store.get('nav', null));
  function normalizePrefs(p) {
    const out = { order: {}, groups: [], deleted: [], labels: {}, starred: [] };
    const src = p && p.order ? p : NAV_DEFAULT;
    out.deleted = (Array.isArray(src.deleted) ? src.deleted : []).filter((g) => g === 'learn');
    const gs = new Set(['top']);
    out.groups = ['top'].concat((Array.isArray(src.groups) ? src.groups : []).filter((g) => (BUILTIN_GROUPS.includes(g) ? !out.deleted.includes(g) : isCustomGroup(g)) && !gs.has(g) && gs.add(g)));
    if (!out.deleted.length && !gs.has('learn')) out.groups.splice(1, 0, 'learn');
    if (out.groups.length < 2) { out.deleted = []; out.groups.push('learn'); }
    const seen = new Set(NAV_CORE.top);
    out.order.top = NAV_CORE.top.slice();
    out.groups.slice(1).concat('extras', 'hidden').forEach((g) => { out.order[g] = ((src.order && src.order[g]) || []).filter((v) => NAV[v] && !seen.has(v) && seen.add(v)); });
    out.order.hidden = out.order.hidden.filter((v) => ownItem(v) && v !== 'library');
    /* an item that is new since the menu was saved joins the place it ships in */
    Object.keys(NAV).forEach((v) => { if (ownItem(v) && !seen.has(v)) (NAV_CORE.learn.includes(v) ? out.order[out.groups[1]] : out.order.extras).push(v); });
    if (!out.groups.concat('extras').some((g) => out.order[g].includes('library'))) out.order.extras.push('library');
    Object.entries(src.labels || {}).forEach(([g, l]) => { if (out.order[g] && typeof l === 'string' && l) out.labels[g] = l; });
    out.starred = [...new Set(src.starred || [])].filter((v) => NAV[v]);
    return out;
  }
  /* A menu saved before pages were combined keeps its order, names, own groups and stars. An item lands where its first page
     was, or where any of its pages was in the main list, and is starred if any of them was. */
  function fromOldMenu(old) {
    if (!old || !old.order) return normalizePrefs(null);
    const custom = (old.groups || []).filter(isCustomGroup), at = {}, out = { order: { learn: [], extras: [] }, groups: [], labels: old.labels || {}, starred: [] };
    let i = 0;
    (old.groups || []).concat(Object.keys(old.order).filter((g) => g !== 'extras' && !(old.groups || []).includes(g)), 'extras').forEach((g) => (old.order[g] || []).forEach((v) => { if (!at[v]) at[v] = { g: g === 'extras' ? 'extras' : custom.includes(g) ? g : 'learn', i: i++ }; }));
    (old.groups || []).forEach((g) => { const t = custom.includes(g) ? g : 'learn'; if (!out.groups.includes(t)) out.groups.push(t); });
    custom.forEach((g) => { out.order[g] = []; });
    Object.keys(NAV).filter((v) => ownItem(v) && !NAV_CORE.top.includes(v)).map((v) => { const pages = (HUBS[v] || [v]).filter((x) => at[x]); return { v, at: at[pages.find((x) => at[x].g !== 'extras') || pages[0]] }; })
      .filter((x) => x.at).sort((a, b) => a.at.i - b.at.i).forEach((x) => out.order[x.at.g].push(x.v));
    (old.starred || []).forEach((v) => { const k = hubOf(v) || v; if (!out.starred.includes(k)) out.starred.push(k); });
    return normalizePrefs(out);
  }
  const inMenu = (v) => allGroups().some((g) => navPrefs.order[g].includes(v));
  function setPinned(v, on) {
    allGroups().concat('hidden').forEach((g) => { navPrefs.order[g] = navPrefs.order[g].filter((x) => x !== v); });
    if (on) navPrefs.order[NAV_CORE.extras.includes(v) ? 'extras' : navPrefs.groups[1]].push(v); else if (ownItem(v)) navPrefs.order.hidden.push(v);
    savePrefs(); renderNav();
  }
  /* Hide takes tools off the menu in one click. They stay in All tools, which puts them back in the section they came from. */
  const ICON_HIDE = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 8s2.2-4 6-4 6 4 6 4-2.2 4-6 4-6-4-6-4z"/><path d="m3 13.5 10-11"/></svg>';
  function hideItem(v) {
    const before = JSON.parse(JSON.stringify(navPrefs)), what = itemLabel(v);
    setPinned(v, false); if (current === 'library') renderLibrary();
    navToast(what + ' hidden. Find it in All tools', () => { restorePrefs(before); if (current === 'library') renderLibrary(); });
    const b = $('.navbtn[data-view="home"]'); if (b) b.focus({ preventScroll: true });
  }
  const GROUP_DEFAULT_LABEL = { top: '', learn: 'Core', extras: 'Extras' };
  const groupLabel = (g) => (navPrefs.labels[g] || GROUP_DEFAULT_LABEL[g] || 'New group');
  /* Section header: double-click (or the pencil) to rename; Enter saves, Escape cancels, empty restores the default. */
  function groupHeader(g, isFirst) {
    const movable = !phoneNav() && g !== 'extras' && g !== 'top';
    const deletable = movable && navPrefs.groups.length > 2;
    const wrap = h('div', { class: 'nav-group' + (isFirst ? ' first' : '') + (g === 'extras' ? ' extras-title' : ''), 'data-group-head': g,
      draggable: movable ? 'true' : null, tabindex: movable ? '0' : null, 'aria-label': movable ? groupLabel(g) + ' section' : null,
      'aria-keyshortcuts': movable ? 'Alt+ArrowUp Alt+ArrowDown F2 Delete' : null, title: movable ? 'Drag to move this section and its tabs (or Alt+↑/↓). F2 renames, Delete removes the heading.' : null });
    const label = h('span', { class: 'gl', text: groupLabel(g), title: phoneNav() ? null : 'Double-click to rename' });
    if (phoneNav()) { wrap.append(label); wrap._rename = () => {}; return wrap; }
    const pen = h('button', { type: 'button', class: 'gren', 'aria-label': 'Rename ' + groupLabel(g) });
    pen.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M10.5 2.5 13.5 5.5 6 13H3v-3z"/></svg>';
    const del = deletable ? h('button', { type: 'button', class: 'gdel', 'aria-label': 'Delete the ' + groupLabel(g) + ' heading (its tabs are kept)', title: 'Delete heading (tabs are kept)' }) : null;
    if (del) del.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="m4.5 4.5 7 7M11.5 4.5l-7 7"/></svg>';
    /* Delete is confirmed inline in the heading; the tabs move to the group above (or the next one when this is the top group). */
    const askDelete = () => {
      if (navPrefs.groups.length < 3) return;
      const i = navPrefs.groups.indexOf(g), to = navPrefs.groups[i > 1 ? i - 1 : 2], n = (navPrefs.order[g] || []).length;
      const yes = h('button', { type: 'button', class: 'gc-yes', text: 'Delete', onclick: () => deleteGroup(g) });
      const no = h('button', { type: 'button', class: 'gc-no', text: 'Cancel' });
      const cancel = () => { renderNav(); const again = $(`#nav [data-group-head="${g}"]`); if (again) again.focus(); };
      no.addEventListener('click', cancel);
      const box = h('div', { class: 'gconfirm', role: 'group', 'aria-label': 'Confirm delete' },
        h('span', { class: 'gc-msg', text: 'Delete “' + groupLabel(g) + '”?' + (n ? ' ' + n + (n === 1 ? ' tab moves to ' : ' tabs move to ') + groupLabel(to) + '.' : '') }), yes, no);
      box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); cancel(); } });
      wrap.removeAttribute('draggable'); wrap.classList.add('confirming');
      wrap.replaceChildren(box); no.focus();
    };
    if (del) del.addEventListener('click', (e) => { e.stopPropagation(); askDelete(); });
    const edit = () => {
      const inp = h('input', { type: 'text', class: 'gin', value: groupLabel(g), 'aria-label': 'Section name', maxlength: '40' });
      wrap.removeAttribute('draggable');
      wrap.replaceChildren(inp); inp.focus(); inp.select();
      let done = false;
      const finish = (save, refocus) => {
        if (done) return; done = true;
        if (save) { const v = inp.value.trim(); if (v && v !== GROUP_DEFAULT_LABEL[g]) navPrefs.labels[g] = v; else delete navPrefs.labels[g]; savePrefs(); }
        renderNav();
        const again = refocus && movable && $(`#nav [data-group-head="${g}"]`); if (again) again.focus();
      };
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') finish(true, true); if (e.key === 'Escape') finish(false, true); });
      inp.addEventListener('blur', () => finish(true));
    };
    label.addEventListener('dblclick', edit);
    pen.addEventListener('click', edit);
    wrap.append(label, pen);
    if (del) wrap.append(del);
    wrap._rename = edit;
    if (movable) {
      wrap.addEventListener('keydown', (e) => {
        if (e.target.closest('.gin, .gconfirm')) return;
        /* Rename and delete need the full rail: a collapsed rail shows headings as grips only. */
        const full = !$('#shell').classList.contains('left-collapsed');
        if (e.target === wrap && full && (e.key === 'Enter' || e.key === 'F2')) { e.preventDefault(); edit(); return; }
        if (e.target === wrap && full && (e.key === 'Delete' || e.key === 'Backspace') && deletable) { e.preventDefault(); askDelete(); return; }
        if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || phoneNav()) return;
        e.preventDefault();
        const i = navPrefs.groups.indexOf(g);
        moveGroup(g, i + (e.key === 'ArrowUp' ? -1 : 2));
        const again = $(`#nav [data-group-head="${g}"]`); if (again) again.focus();
      });
      wrap.addEventListener('dragstart', (e) => {
        if (phoneNav() || e.target !== wrap) { e.preventDefault(); return; }
        dragGroup = g;
        const list = groupList(g);
        try {
          e.dataTransfer.setData('text/plain', 'group:' + g); e.dataTransfer.effectAllowed = 'move';
          /* Drag image: the heading with all its tabs, at full rail width even when the rail is collapsed. */
          const ghost = h('div', { class: 'nav-ghost', style: { width: Math.max(200, $('#nav').clientWidth) + 'px' } }, wrap.cloneNode(true), list ? list.cloneNode(true) : null);
          document.body.append(ghost);
          const r = wrap.getBoundingClientRect();
          e.dataTransfer.setDragImage(ghost, Math.min(e.clientX - r.left, 180), e.clientY - r.top);
          setTimeout(() => ghost.remove(), 0);
        } catch (err) {}
        requestAnimationFrame(() => { wrap.classList.add('gdragging'); if (list) list.classList.add('gdragging'); });
      });
      wrap.addEventListener('dragend', () => { dragGroup = null; clearDropMarks(); $$('.gdragging').forEach((el) => el.classList.remove('gdragging')); });
    }
    return wrap;
  }
  /* Groups move as a block: heading plus its tabs. `to` is an insertion index into the current group order. */
  let dragGroup = null;
  const phoneNav = () => !!(window.matchMedia && window.matchMedia('(max-width: 860px)').matches);
  function moveGroup(g, to) {
    const from = navPrefs.groups.indexOf(g);
    to = Math.max(1, to); /* Home stays on top */
    if (from < 0 || to > navPrefs.groups.length || to === from || to === from + 1) return;
    const rest = navPrefs.groups.filter((x) => x !== g);
    rest.splice(to > from ? to - 1 : to, 0, g);
    navPrefs.groups = rest;
    savePrefs(); renderNav();
  }
  /* on a phone and across the top there is no block below for Extras, so the menu is one list */
  const oneList = () => phoneNav() || $('#shell').classList.contains('nav-top');
  const groupList = (g) => $(`#nav .nav-list[data-group="${g}"]`);
  /* Delete a heading, never its tabs: they join the group above (prepended to the next group when this was the top one). */
  function deleteGroup(g) {
    const i = navPrefs.groups.indexOf(g);
    if (i < 1 || navPrefs.groups.length < 3) return;
    const before = JSON.parse(JSON.stringify(navPrefs)), name = groupLabel(g);
    const to = navPrefs.groups[i > 1 ? i - 1 : 2], moved = navPrefs.order[g] || [];
    navPrefs.order[to] = i > 1 ? navPrefs.order[to].concat(moved) : moved.concat(navPrefs.order[to]);
    delete navPrefs.order[g]; delete navPrefs.labels[g];
    navPrefs.groups.splice(i, 1);
    if (BUILTIN_GROUPS.includes(g)) navPrefs.deleted.push(g);
    savePrefs(); renderNav();
    const n = moved.length;
    navToast(n ? 'Moved ' + n + ' tab' + (n === 1 ? '' : 's') + ' to ' + groupLabel(to) : 'Deleted ' + name, () => restorePrefs(before, g));
    const head = $(`#nav [data-group-head="${to}"]`); if (head) head.focus();
  }
  let pendingRename = null;
  function newGroup() {
    const id = 'g-' + Date.now().toString(36);
    navPrefs.groups.push(id); navPrefs.order[id] = [];
    savePrefs();
    pendingRename = id; renderNav();
  }
  /* Reset layout: default groups, names and tab order. Undo brings the old layout back. */
  function resetLayout() {
    const before = JSON.parse(JSON.stringify(navPrefs));
    navPrefs = normalizePrefs(null);
    savePrefs(); renderNav();
    navToast('Menu layout reset to the default', () => restorePrefs(before));
  }
  function restorePrefs(snap, focusGroup) {
    navPrefs = normalizePrefs(snap); savePrefs(); renderNav();
    const head = focusGroup && $(`#nav [data-group-head="${focusGroup}"]`); if (head) head.focus();
  }
  let toastTimer = null;
  function navToast(msg, undo) {
    const old = $('.nav-toast'); if (old) old.remove();
    clearTimeout(toastTimer);
    const t = h('div', { class: 'cv-toast nav-toast', role: 'status' }, h('span', { text: msg }));
    if (undo) t.append(h('button', { type: 'button', text: 'Undo', onclick: () => { t.remove(); clearTimeout(toastTimer); undo(); } }));
    document.body.append(t);
    toastTimer = setTimeout(() => t.remove(), 7000);
  }
  /* Where a dragged group would land: the insertion index nearest the pointer, or -1 when it would not move. */
  function groupDropIndex(y) {
    const gs = navPrefs.groups;
    let idx = gs.length;
    for (let i = 1; i < gs.length; i++) {
      const head = $(`#nav [data-group-head="${gs[i]}"]`), list = groupList(gs[i]);
      if (!head) continue;
      const top = head.getBoundingClientRect().top, bottom = (list || head).getBoundingClientRect().bottom;
      if (y < (top + bottom) / 2) { idx = i; break; }
    }
    const from = gs.indexOf(dragGroup);
    return idx === from || idx === from + 1 ? -1 : idx;
  }
  function bindGroupDrop(nav) {
    nav.addEventListener('dragover', (e) => {
      if (!dragGroup) return;
      e.preventDefault();
      try { e.dataTransfer.dropEffect = 'move'; } catch (err) {}
      clearDropMarks();
      const idx = groupDropIndex(e.clientY), gs = navPrefs.groups;
      if (idx < 0) return;
      if (idx < gs.length) { const head = $(`#nav [data-group-head="${gs[idx]}"]`); if (head) head.classList.add('gdrop-before'); }
      else { const list = groupList(gs[gs.length - 1]); if (list) list.classList.add('gdrop-after'); }
    });
    nav.addEventListener('dragleave', (e) => { if (dragGroup && !nav.contains(e.relatedTarget)) clearDropMarks(); });
    nav.addEventListener('drop', (e) => {
      if (!dragGroup) return;
      e.preventDefault();
      const g = dragGroup, idx = groupDropIndex(e.clientY);
      dragGroup = null; clearDropMarks();
      if (idx >= 0) moveGroup(g, idx); else renderNav();
    });
  }
  let prefsDb = null, prefsUser = null, prefsVersion = null;
  function savePrefs() {
    store.set('nav4', navPrefs);
    if (prefsDb && prefsUser) {
      try { prefsDb.doc('data/users/' + prefsUser + '/prefs/nav4').set({ order: navPrefs.order, groups: navPrefs.groups, deleted: navPrefs.deleted, labels: navPrefs.labels, starred: navPrefs.starred, at: Date.now() }).catch(() => {}); } catch (e) {}
    }
  }
  async function loadPrefsFromDb() {
    if (!window.claude || !window.claude.use) return;
    try {
      const [db, user] = await Promise.all([window.claude.use('db').catch(() => null), window.claude.use('user').catch(() => null)]);
      if (!db || !user) return;
      const id = await user.id();
      if (!id) return;
      prefsDb = db; prefsUser = id;
      const read = async (key) => { const snap = await db.doc('data/users/' + id + '/prefs/' + key).get(); return snap && (snap.data ? (typeof snap.data === 'function' ? snap.data() : snap.data) : snap); };
      const mine = await read('nav4');
      if (mine && mine.order) navPrefs = normalizePrefs(mine);
      else { if (store.get('nav4', null)) return; const old = await read('nav'); if (!old || !old.order) return; navPrefs = fromOldMenu(old); }
      store.set('nav4', navPrefs); renderNav();
    } catch (e) {}
  }
  const CHEV = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m4 6 4 4 4-4"/></svg>';
  const ICON_STAR = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><path d="m8 1.8 1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z"/></svg>';
  const navOpen = new Set(store.get('nav-open', []));
  function navItem(v, group) {
    const name = itemLabel(v), pages = HUBS[v] ? hubPages(v) : [v], many = pages.length > 1, fixed = group === 'top', open = many && navOpen.has(v);
    const btn = h('button', { type: 'button', class: 'navbtn', 'data-view': v, title: many ? name + ': ' + pages.map((x) => NAV[x].label).join(', ') : name, onclick: () => show(pages.includes(v) ? v : pages[0]) });
    btn.innerHTML = navIcon(v);
    btn.append(h('span', { class: 'nl', text: name }));
    const starred = !fixed && navPrefs.starred.includes(v);
    const item = h('div', { class: 'nav-item' + (starred ? ' starred' : '') + (many ? ' many' : ''), draggable: fixed || phoneNav() ? null : 'true', 'data-view': v, 'data-group': group }, btn);
    const again = (sel) => { const el = $('.nav-item[data-view="' + v + '"] ' + sel); if (el) el.focus({ preventScroll: true }); };
    if (!fixed) {
      if (v !== 'library') item.append(h('button', { type: 'button', class: 'nav-hide', html: ICON_HIDE, title: 'Hide ' + name, 'aria-label': 'Hide ' + name + ' from the menu', onclick: () => hideItem(v) }));
      item.append(h('button', { type: 'button', class: 'star', html: ICON_STAR, 'aria-pressed': String(starred), title: starred ? 'Unstar' : 'Star', 'aria-label': (starred ? 'Unstar ' : 'Star ') + name, onclick: () => { navPrefs.starred = starred ? navPrefs.starred.filter((x) => x !== v) : navPrefs.starred.concat(v); savePrefs(); renderNav(); again('.star'); } }));
      if (many) item.append(h('button', { type: 'button', class: 'nav-exp', html: CHEV, 'aria-expanded': String(open), title: (open ? 'Close' : 'Show') + ' the ' + pages.length + ' pages in ' + name, 'aria-label': 'Pages in ' + name, onclick: (e) => { e.stopPropagation(); if (open) navOpen.delete(v); else navOpen.add(v); store.set('nav-open', [...navOpen]); renderNav(); again('.nav-exp'); } }));
    }
    if (open) item.append(h('div', { class: 'nav-subs' }, ...pages.filter((x) => x !== v || HUB_LABEL[v]).map((x) => h('button', { type: 'button', class: 'navbtn sub', 'data-view': x, text: NAV[x].label, onclick: () => show(x) }))));
    if (fixed || phoneNav()) return item;
    item.addEventListener('dragstart', (e) => { dragView = v; item.classList.add('dragging'); try { e.dataTransfer.setData('text/plain', v); e.dataTransfer.effectAllowed = 'move'; } catch (err) {} });
    item.addEventListener('dragend', () => { dragView = null; item.classList.remove('dragging'); clearDropMarks(); });
    btn.addEventListener('keydown', (e) => {
      if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      /* One step within the group; at its edge, into the end (Up) or start (Down) of the neighbouring group, empty ones included. */
      const gs = allGroups(), g = gs.find((x) => navPrefs.order[x].includes(v)), i = navPrefs.order[g].indexOf(v), up = e.key === 'ArrowUp';
      if (up && i > 0) moveView(v, g, i - 1);
      else if (!up && i < navPrefs.order[g].length - 1) moveView(v, g, i + 1);
      else { const ng = gs[gs.indexOf(g) + (up ? -1 : 1)]; if (!ng) return; moveView(v, ng, up ? navPrefs.order[ng].length : 0); }
      const again = $(`.navbtn[data-view="${v}"]`); if (again) again.focus();
    });
    return item;
  }
  let dragView = null;
  function allGroups() { return navPrefs.groups.concat('extras'); }
  /* the current page is marked on its own row; when that row is folded away, on the item that holds it */
  function paintNav() {
    $$('.nav-item').forEach((it) => {
      const v = it.dataset.view, subs = $$('.navbtn.sub', it), hit = subs.some((b) => b.dataset.view === current);
      subs.forEach((b) => b.setAttribute('aria-current', b.dataset.view === current ? 'page' : 'false'));
      const own = $('.navbtn', it), elsewhere = v !== current && $('#nav .nav-item[data-view="' + current + '"], #navExtras .nav-item[data-view="' + current + '"]');
      own.setAttribute('aria-current', !hit && !elsewhere && (v === current || (HUBS[v] || []).includes(current)) ? 'page' : 'false');
    });
  }
  /* The pages of a combined item, as tabs above the page. */
  function paintHubTabs() {
    const bar = $('#hubTabs'), k = hubOf(current), pages = k ? hubPages(k) : [], on = pages.length > 1;
    bar.hidden = !on; $('#main').classList.toggle('has-tabs', on);
    if (!on) { bar.dataset.hub = ''; return; }
    if (bar.dataset.hub !== k) {
      bar.dataset.hub = k; bar.setAttribute('aria-label', 'Pages in ' + itemLabel(k));
      bar.replaceChildren(...pages.map((v) => h('button', { type: 'button', 'data-tab': v, text: NAV[v].label, onclick: () => show(v) })));
    }
    $$('button', bar).forEach((b) => { const c = b.dataset.tab === current; b.setAttribute('aria-current', c ? 'page' : 'false'); if (c && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = b.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2; });
  }
  function clearDropMarks() { $$('.drop-before, .drop-after, .drop-into, .gdrop-before, .gdrop-after').forEach((el) => el.classList.remove('drop-before', 'drop-after', 'drop-into', 'gdrop-before', 'gdrop-after')); }
  function moveView(v, group, index) {
    allGroups().forEach((g) => { navPrefs.order[g] = navPrefs.order[g].filter((x) => x !== v); });
    const list = navPrefs.order[group];
    list.splice(Math.max(0, Math.min(index, list.length)), 0, v);
    savePrefs(); renderNav();
  }
  function bindDropList(list, group) {
    list.addEventListener('dragover', (e) => {
      if (!dragView) return;
      e.preventDefault();
      clearDropMarks();
      const item = e.target.closest('.nav-item');
      if (item && item.dataset.view !== dragView) {
        const r = item.getBoundingClientRect();
        item.classList.add(e.clientY < r.top + r.height / 2 ? 'drop-before' : 'drop-after');
      } else if (!item) list.classList.add('drop-into');
    });
    list.addEventListener('dragleave', (e) => { if (!list.contains(e.relatedTarget)) clearDropMarks(); });
    list.addEventListener('drop', (e) => {
      if (!dragView) return;
      e.preventDefault();
      const item = e.target.closest('.nav-item');
      let idx = navPrefs.order[group].length;
      if (item && item.dataset.view !== dragView) {
        const r = item.getBoundingClientRect();
        const others = navPrefs.order[group].filter((x) => x !== dragView);
        idx = others.indexOf(item.dataset.view) + (e.clientY < r.top + r.height / 2 ? 0 : 1);
        navPrefs.order[group] = others;
      }
      const v = dragView; dragView = null; clearDropMarks();
      moveView(v, group, idx);
    });
  }
  /* the menu tabs lift off the page one after another, quick and light, like a finger run down piano keys */
  let navPlayed = false;
  function playKeys(root) {
    try { if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (e) { return; }
    Array.prototype.forEach.call((root || document).querySelectorAll('.navbtn'), (b, i) => {
      if (!b.animate || !b.offsetParent) return;
      try { b.animate([{ opacity: 0.45, transform: 'translateY(6px) scale(.98)', boxShadow: '0 0 0 rgba(0,0,0,0)' }, { opacity: 1, transform: 'translateY(-4px) scale(1.04)', boxShadow: '0 8px 18px rgba(0,0,0,.18)', offset: 0.5 }, { opacity: 1, transform: 'none', boxShadow: '0 0 0 rgba(0,0,0,0)' }], { duration: 340, delay: i * 18, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'backwards' }); } catch (e) {}
    });
  }
  function renderNav() {
    if (!navPlayed) { navPlayed = true; requestAnimationFrame(() => playKeys(document)); }
    const nav = $('#nav');
    nav.replaceChildren();
    if (!nav.dataset.gbound) { bindGroupDrop(nav); nav.dataset.gbound = '1'; }
    const listOf = (g) => { const list = h('div', { class: 'nav-list', 'data-group': g, 'data-empty-hint': 'Drag tabs here' }, ...navPrefs.order[g].filter(itemOn).map((v) => navItem(v, g))); bindDropList(list, g); return list; };
    navPrefs.groups.forEach((g, i) => { if (g !== 'top') nav.append(groupHeader(g, i === 1)); nav.append(listOf(g)); });
    if (oneList()) nav.append(groupHeader('extras', false), listOf('extras'));
    if (pendingRename) {
      const hd = $(`#nav [data-group-head="${pendingRename}"]`); pendingRename = null;
      if (hd) { hd.scrollIntoView({ block: 'nearest' }); if ($('#shell').classList.contains('left-collapsed')) hd.focus(); else hd._rename(); }
    }
    const exHead = $('#extrasWrap .extras-title');
    if (exHead) exHead.replaceWith(groupHeader('extras', false));
    const ex = $('#navExtras');
    ex.replaceChildren(...navPrefs.order.extras.filter(itemOn).map((v) => navItem(v, 'extras')));
    if (!navPrefs.order.extras.length) ex.append(h('div', { class: 'extras-hint', text: 'Drag tabs here to keep them out of the way.' }));
    if (!ex.dataset.bound) { bindDropList(ex, 'extras'); ex.dataset.bound = '1'; }
    paintNav();
  }
  renderNav();
  loadPrefsFromDb();
  $('#navNew').addEventListener('click', newGroup);
  $('#navReset').addEventListener('click', resetLayout);
  { let was = oneList(); window.addEventListener('resize', () => { if (oneList() !== was) { was = !was; renderNav(); } }); }

  /* --------------------------------------- resizable, collapsible split panes */
  function initSplits() {
    $$('[data-split]').forEach((el) => {
      const key = 'split:' + el.dataset.split;
      const min = +el.dataset.min || 180, max = +el.dataset.max || 600, def = +el.dataset.def || 300;
      const st = Object.assign({ w: def, collapsed: false }, store.get(key, {}));
      const apply = () => { el.style.setProperty('--left', Math.max(min, Math.min(max, st.w)) + 'px'); el.classList.toggle('left-collapsed', !!st.collapsed); };
      apply();
      const gutter = $(':scope > .gutter', el);
      if (!gutter) return;
      const toggle = () => { st.collapsed = !st.collapsed; apply(); store.set(key, st); if (!st.collapsed) playKeys(el); };
      $('.gutter-btn', gutter).addEventListener('click', (e) => { e.stopPropagation(); toggle(); });
      gutter.addEventListener('dblclick', toggle);
      gutter.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); st.collapsed = false; st.w += e.key === 'ArrowLeft' ? -24 : 24; st.w = Math.max(min, Math.min(max, st.w)); apply(); store.set(key, st); }
        if (e.key === 'Enter') toggle();
      });
      gutter.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.gutter-btn')) return;
        e.preventDefault();
        const left = el.getBoundingClientRect().left;
        gutter.classList.add('dragging');
        try { gutter.setPointerCapture(e.pointerId); } catch (err) {}
        const move = (ev) => { st.collapsed = false; st.w = Math.max(min, Math.min(max, ev.clientX - left)); apply(); };
        const up = () => { gutter.classList.remove('dragging'); gutter.removeEventListener('pointermove', move); gutter.removeEventListener('pointerup', up); store.set(key, st); };
        gutter.addEventListener('pointermove', move);
        gutter.addEventListener('pointerup', up);
      });
    });
  }
  initSplits();

  /* ------------------------------------------------- collapsible sections */
  function initSections(view) {
    $$('.section > header', view).forEach((hd) => {
      if (hd.dataset.coll) return;
      hd.dataset.coll = '1';
      const sec = hd.parentElement, h2 = $('h2', hd);
      if (!h2) return;
      const key = 'sec:' + view.id + ':' + h2.textContent.trim();
      const btn = h('button', { type: 'button', class: 'sec-toggle', 'aria-label': 'Collapse or expand ' + h2.textContent.trim(), 'aria-expanded': 'true' });
      btn.innerHTML = CHEV;
      h2.prepend(btn);
      const set = (c) => { sec.classList.toggle('collapsed', c); btn.setAttribute('aria-expanded', String(!c)); };
      set(!!store.get(key, false));
      btn.addEventListener('click', () => { const c = !sec.classList.contains('collapsed'); set(c); store.set(key, c); });
    });
  }

  function mountApp(view) {
    if (typeof view === 'string') view = $('#view-' + view);
    if (!view || $('iframe', view)) return;
    const f = h('iframe', { class: 'app-frame', src: view.dataset.src, title: $('.app-bar b', view).textContent, allow: 'clipboard-write; fullscreen', allowfullscreen: true });
    f.addEventListener('load', () => { const l = $('.loading', view); if (l) l.remove(); syncFrameTheme(f); f.dataset.loaded = '1'; });
    view.append(f);
    $('[data-reload]', view).onclick = () => { try { f.contentWindow.location.reload(); } catch (e) { f.src = f.src; } };
    fullBtn(view);
  }

  /* Full screen for an app view: the browser's full screen when the page may use it, otherwise the view fills the window. */
  function fullBtn(view) {
    const bar = $('.app-bar', view);
    if (!bar || $('[data-full]', bar)) return;
    const b = h('button', { class: 'btn ab-ic', type: 'button', 'data-full': true, 'aria-pressed': 'false', html: ICON_FULL });
    bar.append(b);
    const set = (on) => { b.title = on ? 'Leave full screen (Esc)' : 'Full screen'; b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', String(on)); };
    set(false);
    const max = (on) => { view.classList.toggle('app-max', on); set(on); };
    b.onclick = () => {
      if (document.fullscreenElement === view) { document.exitFullscreen(); return; }
      if (view.classList.contains('app-max')) { max(false); return; }
      let p = null;
      try { p = view.requestFullscreen ? view.requestFullscreen() : null; } catch (e) { p = null; }
      if (p && p.then) p.then(() => set(true)).catch(() => max(true)); else max(true);
    };
    document.addEventListener('fullscreenchange', () => { if (document.fullscreenElement !== view) set(view.classList.contains('app-max')); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && view.classList.contains('app-max')) max(false); });
  }

  /* ------------------------------------------------------------------- data */
  const RENDER = {};
  const DATA_V = 13; /* bump when data/*.json changes, so browsers drop their cached copy */
  const DATA_URL = { harness: 'data/harness.json', plugin: 'data/plugin.json', usage: TracerConfig.data('usage') || TracerConfig.url('samples/usage-empty.json') };
  /* pages read the current model as they load, so the first page waits for it */
  const modelReady = models() ? models().ready : Promise.resolve();
  if (models()) models().onChange(() => { if (current === 'home') renderHome(); paintFormulaPick(); });
  modelReady.then(paintFormulaPick);
  modelReady.then(() => Promise.all(['harness', 'plugin', 'usage'].map((n) => fetch(DATA_URL[n] + '?v=' + DATA_V).then((r) => { if (!r.ok) throw new Error(n + ': ' + r.status); return r.json(); }))))
    .then(([harness, plugin, usage]) => {
      Object.assign(DATA, { harness, plugin, usage, ready: true });
      $('#asOf').textContent = 'Data as of ' + date(usage.generated);
      renderNav();
      prepUsage();
      show(location.hash.slice(1) || 'home');
    })
    .catch((e) => {
      $('#asOf').textContent = 'Data failed to load';
      $$('.view:not(.app-view) .page').forEach((p) => p.append(h('p', { class: 'note', text: 'The data files did not load (' + e.message + '). Reload the page; if it persists, rebuild them with build_data.py and republish.' })));
      show(location.hash.slice(1) || 'home');
    });

  /* ------------------------------------------------------- Ask Claude (sample) */
  let samplePromise = null;
  function getSample() {
    if (!samplePromise) samplePromise = (window.claude && window.claude.use ? window.claude.use('sample').catch(() => null) : Promise.resolve(null));
    return samplePromise;
  }
  function askBox(label, getContext) {
    const box = h('div', { class: 'ask', hidden: true });
    const inp = h('input', { type: 'text', id: 'ask-' + Math.random().toString(36).slice(2, 8), placeholder: 'Ask Claude about ' + label, 'aria-label': 'Question for Claude' });
    const btn = h('button', { class: 'btn primary', type: 'button', text: 'Ask' });
    const ans = h('div', { class: 'ans', 'aria-live': 'polite' });
    box.append(h('h4', { text: 'Ask Claude' }), h('div', { class: 'row' }, inp, btn), ans);
    let ctrl = null;
    async function go() {
      const q = inp.value.trim();
      if (!q) { inp.focus(); return; }
      const sample = await getSample();
      if (!sample) { box.hidden = true; return; }
      if (ctrl) ctrl.abort();
      ctrl = new AbortController();
      btn.disabled = true; ans.textContent = 'Thinking…';
      const ctx = getContext();
      const prompt = 'You are helping a Pigment implementation consultant learn how their tooling works. ' +
        'Answer the question using the material below. Be concrete, cite file or section names where useful, ' +
        'and keep it under 180 words of plain prose (no headings).\n\n<material name="' + label + '">\n' + ctx.slice(0, 60000) + '\n</material>\n\nQuestion: ' + q;
      try {
        const r = await sample(prompt, { signal: ctrl.signal, onText: ({ text }) => { ans.textContent = text; } });
        ans.textContent = r.text || ans.textContent;
      } catch (e) {
        if (e && e.code === 'not_granted') { box.hidden = true; return; }
        ans.textContent = e && e.code === 'rate_limited' ? 'Claude is busy right now. Try again in a minute.' : 'No answer came back' + (e && e.message ? ': ' + e.message : '.') ;
      } finally { btn.disabled = false; }
    }
    btn.addEventListener('click', go);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    getSample().then((sm) => { box.hidden = !sm; });
    return box;
  }

  /* ------------------------------------------------------------ markdown */
  function renderMd(text) {
    const body = text.replace(/^---\n[\s\S]*?\n---\n/, '');
    let html;
    try { html = window.marked ? window.marked.parse(body, { gfm: true }) : null; } catch (e) { html = null; }
    const div = h('div', { class: 'md' });
    if (html && window.DOMPurify) div.innerHTML = window.DOMPurify.sanitize(html);
    else div.append(h('pre', { class: 'rawcode', text: body }));
    $$('a', div).forEach((a) => { const href = a.getAttribute('href') || ''; if (!/^https?:/.test(href)) a.removeAttribute('href'); else a.target = '_blank'; });
    return div;
  }

  /* outline with a step-through animation; returns {el, attach(mdEl)} */
  function outlineBlock(headings, onPick) {
    const hs = (headings || []).filter((x) => x[0] <= 3);
    const wrap = h('div', { class: 'section', style: { gap: '8px' } });
    if (!hs.length) return { el: wrap, attach() {} };
    const btn = h('button', { class: 'btn', type: 'button' }, h('span', { text: 'Walk through' }));
    const list = h('ol', { class: 'outline' });
    hs.forEach((x, i) => list.append(h('li', { class: 'h' + x[0], text: x[1].replace(/[`*_]/g, ''), onclick: () => onPick(i), style: { cursor: 'pointer' } })));
    wrap.append(h('div', { class: 'outline-head' }, h('h4', { text: 'Outline · ' + hs.length + ' sections' }), btn), list);
    let timer = null, i = -1;
    const items = $$('li', list);
    function stop() { clearInterval(timer); timer = null; $('span', btn).textContent = 'Walk through'; }
    function step() {
      i++;
      if (i >= items.length) { stop(); items.forEach((li) => li.classList.remove('lit')); i = -1; return; }
      items.forEach((li, k) => { li.classList.toggle('lit', k === i); li.classList.toggle('past', k < i); });
      items[i].scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
    }
    btn.addEventListener('click', () => {
      if (timer) { stop(); return; }
      items.forEach((li) => li.classList.remove('lit', 'past')); i = -1;
      $('span', btn).textContent = 'Stop'; step(); timer = setInterval(step, reduceMotion ? 1400 : 650);
    });
    return { el: wrap, stop };
  }

  RENDER.harness = function () {};
  function openFile() {}

  /* ================================================================= PLUGIN */
  const TYPE_ORDER = ['Foundational', 'Planning', 'Use case', 'Execution', 'Specialist'];
  const TYPE_NOTE = { Foundational: 'Read first, before any modeling', Planning: 'Decide the approach before building', 'Use case': 'Domain patterns for FP&A, workforce, sales, supply chain', Execution: 'Load right before the matching MCP call', Specialist: 'Frames, data analysis, metric copies' };
  const TYPE_COLOR = { Foundational: 'var(--accent)', Planning: 'var(--c-agent)', 'Use case': 'var(--c-command)', Execution: 'var(--c-skill)', Specialist: 'var(--c-code)' };
  const V1_TO_V2 = {};
  const HOW = { 'Loaded as a skill': 'var(--c-skill)', 'Read a skill file': 'var(--accent)', 'Named in a subagent brief': 'var(--c-agent)' };
  const U = {};
  function prepUsage() {
    const u = DATA.usage;
    U.sess = Object.fromEntries(u.sessions.map((x) => [x.id, x]));
    U.events = u.events.slice();
    u.agents.forEach((a) => a.skills.forEach((sk) => U.events.push({ ts: a.ts, sid: a.sid, skill: sk, how: 'Named in a subagent brief', agent: a.type, desc: a.desc })));
    U.events.sort((a, b) => (a.ts || '').localeCompare(b.ts || ''));
    // count per plugin skill: direct name, plus harness v1 names mapped to their first v2 match for totals
    U.bySkill = {};
    U.events.forEach((e) => { (U.bySkill[e.skill] = U.bySkill[e.skill] || []).push(e); });
  }
  let pState = { sel: null, filter: 'all', q: '' };
  RENDER.plugin = function () {
    const P = DATA.plugin;
    const lines = P.skills.reduce((a, x) => a + x.lines, 0), files = P.skills.reduce((a, x) => a + x.files.length, 0);
    const used = P.skills.filter((x) => (U.bySkill[x.name] || []).length).length;
    $('#pStats').replaceChildren(stat('v' + P.version, 'installed ' + date(P.installedAt)), stat(P.skills.length, 'skills'), stat(files, 'skill files'), stat(big(lines), 'lines of guidance'), stat(used, 'skills Claude has used'), stat(num(DATA.usage.mcp.reduce((a, x) => a + x[1], 0)), 'Pigment MCP calls'));
    renderDisclose();
    $('#pSearch').oninput = (e) => { pState.q = e.target.value.trim().toLowerCase(); drawSwatches(); };
    $$('[data-pf]').forEach((b) => b.addEventListener('click', () => { pState.filter = b.dataset.pf; $$('[data-pf]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); drawSwatches(); }));
    drawSwatches();
    selectSkill(pState.sel || 'understanding-pigment-modeling', true);
    renderUsage();
  };
  const pOpenGroups = new Set(store.get('pGroups', TYPE_ORDER));
  function drawSwatches() {
    const P = DATA.plugin;
    const groups = TYPE_ORDER.map((t) => [t, P.skills.filter((x) => x.type === t)]).filter(([, a]) => a.length);
    const ul = h('ul');
    groups.forEach(([t, list]) => {
      const vis = list.filter((sk) => {
        const n = (U.bySkill[sk.name] || []).length;
        return !((pState.filter === 'used' && !n) || (pState.q && !(sk.name + ' ' + sk.description).toLowerCase().includes(pState.q)));
      });
      if (!vis.length) return;
      const open = pOpenGroups.has(t) || !!pState.q;
      const head = h('button', { class: 'trow dir ghead', type: 'button', 'aria-expanded': String(open), onclick: () => { if (pOpenGroups.has(t)) pOpenGroups.delete(t); else pOpenGroups.add(t); store.set('pGroups', [...pOpenGroups]); drawSwatches(); } },
        h('svg', { class: 'tw', viewBox: '0 0 12 12', html: '<path d="m4 2.5 4 3.5-4 3.5" fill="none" stroke="currentColor" stroke-width="1.6"/>' }),
        h('span', { class: 'pdot', style: { background: TYPE_COLOR[t] } }), h('span', { class: 'nm' }, t, h('span', { class: 'gsub', text: TYPE_NOTE[t] })), h('span', { class: 'ct', text: vis.length }));
      const li = h('li', null, head);
      if (open) {
        li.append(h('ul', null, ...vis.map((sk) => {
          const n = (U.bySkill[sk.name] || []).length;
          return h('li', null, h('button', { class: 'trow prow', type: 'button', 'data-skill': sk.name, 'aria-current': String(pState.sel === sk.name), title: sk.description, onclick: () => selectSkill(sk.name) },
            h('span', { class: 'pdot', style: { background: TYPE_COLOR[t] } }), h('span', { class: 'nm', text: sk.name }),
            h('span', { class: 'cnt' + (n ? '' : ' zero'), text: n ? n + '×' : '0' }), h('span', { class: 'ln', text: num(sk.lines) })));
        })));
      }
      ul.append(li);
    });
    if (!ul.children.length) ul.append(h('li', { class: 'small muted', style: { padding: '8px 10px' }, text: 'No skills match.' }));
    $('#pList').replaceChildren(ul);
  }
  function selectSkill(name, quiet) {
    const sk = DATA.plugin.skills.find((x) => x.name === name); if (!sk) return;
    pState.sel = name;
    $$('#pList [data-skill]').forEach((b) => b.setAttribute('aria-current', String(b.dataset.skill === name)));
    const ev = U.bySkill[name] || [];
    const fileWrap = h('div');
    let openPath = null;
    function showFile(fp) {
      const f = sk.files.find((x) => x.path === fp);
      if (!f) return;
      if (openPath === fp) { openPath = null; fileWrap.replaceChildren(); $$('[data-fp]', scroll).forEach((b) => b.setAttribute('aria-pressed', 'false')); return; }
      openPath = fp;
      $$('[data-fp]', scroll).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.fp === fp)));
      fileWrap.replaceChildren(f.content ? renderMd(f.content) : h('p', { class: 'note' }, 'The plugin’s files are not copied into Tracer. Read this one in the ', h('a', { href: 'https://github.com/gopigment/ai-plugins', target: '_blank', rel: 'noopener', text: 'Pigment plugin on GitHub' }), ', or install the plugin in Claude Code.'));
    }
    const ol = outlineBlock(sk.headings, () => { if (openPath !== 'SKILL.md') showFile('SKILL.md'); });
    const planUse = h('div', { class: 'section', style: { gap: '6px' }, hidden: true });
    if (window.__canvasPlans) window.__canvasPlans.data().then((d) => {
      if (!d || !d.PLANS) return;
      const hits = [];
      d.PLANS.forEach((p) => (p.steps || []).forEach((st, i) => { if ((st.skills || []).includes(sk.name)) hits.push([p, st, i]); }));
      if (!hits.length) return;
      planUse.append(h('h4', { text: 'In Claude\u2019s build plans \u00b7 ' + hits.length }), h('div', { class: 'links' }, ...hits.slice(0, 8).map(([p, st, i]) => h('button', { class: 'chip', type: 'button', style: { border: 0 }, text: p.title + ' \u00b7 step ' + (i + 1), title: st.title, onclick: () => window.__canvasPlans.open({ planId: p.id, step: i }) }))));
      planUse.hidden = false;
    });
    const usage = ev.length ? h('div', { class: 'section', style: { gap: '6px' } }, h('h4', { text: 'When Claude used it · ' + ev.length }),
      h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' }, h('tbody', null, ...ev.slice(-12).reverse().map((e) => {
        const se = U.sess[e.sid] || {};
        return h('tr', null, h('td', { class: 'small tnum', style: { whiteSpace: 'nowrap' }, text: shortDate(e.ts) }), h('td', { class: 'small' }, h('span', { class: 'chip', style: { color: HOW[e.how], background: 'var(--sunk)' }, text: e.how.replace('Named in a subagent brief', 'Brief to ' + (e.agent || 'agent')) }), ' ', h('span', { class: 'muted', text: (se.proj || '') + (e.file && e.file !== 'SKILL.md' ? ' · ' + e.file : '') })));
      }))))) : h('p', { class: 'note', text: 'No recorded use in your sessions yet.' });
    const scroll = h('div', { class: 'detail-scroll' },
      h('div', { class: 'meta-row' }, h('span', { class: 'chip', style: { color: TYPE_COLOR[sk.type], background: 'var(--sunk)' } }, h('i'), sk.type), h('span', { class: 'chip', text: num(sk.lines) + ' lines' })),
      h('h3', { text: sk.name }),
      h('p', { class: 'desc', text: sk.description }),
      usage,
      ol.el,
      h('div', { class: 'section', style: { gap: '6px' } }, h('h4', { text: 'Files' }), h('div', { class: 'links' }, ...sk.files.map((f) => h('button', { class: 'chip k-' + (f.path === 'SKILL.md' ? 'skill' : 'reference'), type: 'button', 'data-fp': f.path, 'aria-pressed': 'false', style: { border: 0 }, text: f.path.replace('references/', '') + ' · ' + num(f.lines), onclick: () => showFile(f.path) })))),
      planUse,
      askBox(sk.name, () => sk.files.filter((f) => f.content).map((f) => '## ' + f.path + '\n' + f.content).join('\n\n')),
      fileWrap);
    $('#pDetail').replaceChildren(scroll);
    if (!quiet && window.innerWidth < 860) $('#pDetail').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }

  function renderDisclose() {
    const P = DATA.plugin;
    const tok = (chars) => Math.round(chars / 4);
    const allDesc = P.skills.reduce((a, x) => a + x.name.length + x.description.length + 4, 0);
    const sk = P.skills.find((x) => x.name === 'using-formula-functions') || P.skills[0];
    const main = sk.files.find((f) => f.path === 'SKILL.md') || sk.files[0];
    const ref = sk.files.find((f) => /forecast/.test(f.path)) || sk.files[1] || main;
    const allBytes = P.skills.reduce((a, x) => a + x.files.reduce((b, f) => b + f.bytes, 0), 0);
    const tiers = [
      { lvl: 'Layer 1 · always', t: 'Names and descriptions', p: 'All ' + P.skills.length + ' descriptions sit in Claude\'s context. It scans them to decide which skill fits the request.', n: tok(allDesc), cap: 'Claude reads all 35 descriptions and matches “moving average forecast” to using-formula-functions.' },
      { lvl: 'Layer 2 · on match', t: sk.name + '/SKILL.md', p: 'Only the matching skill\'s body loads: the rules, the workflow and a map of its reference files.', n: tok(main.bytes), cap: 'It loads SKILL.md for that one skill, which points to the function reference files.' },
      { lvl: 'Layer 3 · when needed', t: ref.path, p: 'A single reference file loads for the exact detail, here the forecasting function signatures.', n: tok(ref.bytes), cap: 'It opens ' + ref.path + ' for exact signatures, then writes the formula and validates it through the MCP.' },
    ];
    const el = $('#disclose');
    el.replaceChildren(...tiers.map((t) => h('div', { class: 'tier' }, h('span', { class: 'lvl', text: t.lvl }), h('h4', { text: t.t }), h('p', { text: t.p }), h('div', { class: 'meter' }, h('i', { style: { width: '0%' } })), h('span', { class: 'tok', text: '≈ ' + num(t.n) + ' tokens' }))));
    const total = tok(allBytes);
    $('#dCap').textContent = 'Example request: “Forecast next quarter with a moving average.” Loading every skill in full would be ≈ ' + num(total) + ' tokens.';
    let timer = null;
    $('#dPlay').onclick = () => {
      clearTimeout(timer);
      const ts = $$('.tier', el);
      ts.forEach((x) => { x.classList.remove('on'); $('.meter i', x).style.width = '0%'; });
      let i = 0;
      const step = () => {
        if (i >= ts.length) { $('#dCap').textContent = 'Loaded ≈ ' + num(tiers.reduce((a, t) => a + t.n, 0)) + ' tokens instead of ≈ ' + num(total) + ' for every skill in full. That is the point of progressive disclosure.'; return; }
        ts.forEach((x, k) => x.classList.toggle('on', k === i));
        $('.meter i', ts[i]).style.width = Math.max(4, Math.min(100, tiers[i].n / tiers[0].n * 100)) + '%';
        $('#dCap').textContent = tiers[i].cap;
        i++; timer = setTimeout(step, reduceMotion ? 2200 : 1900);
      };
      step();
    };
  }

  function barRows(el, rows, opts) {
    const max = Math.max(...rows.map((r) => r.total || r.v), 1e-9);
    el.replaceChildren(...rows.map((r) => {
      const segs = r.parts || [{ v: r.v, c: r.c || 'var(--accent)' }];
      const row = r.drill
        ? h('button', { class: 'bar click drill-bar', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'uDrill', 'data-drill': r.drill, title: r.title || 'Show the log for ' + r.label, onclick: (ev) => toggleDrill(r.drill, ev.currentTarget) })
        : h('div', { class: 'bar' + (r.onclick ? ' click' : ''), onclick: r.onclick, title: r.title || '' });
      row.append(h('span', { class: 'lbl', text: r.label }),
        h('span', { class: 'trk' }, ...segs.map((sg) => h('i', { style: { width: (sg.v / max * 100) + '%', background: sg.c } }))),
        h('span', { class: 'val', text: opts && opts.fmt ? opts.fmt(r.total != null ? r.total : r.v) : num(r.total != null ? r.total : r.v) }));
      return row;
    }));
  }
  /* --------------------------------------------- usage drill-down (progressive disclosure)
     Click a bar in Most-used skills, Agents or MCP tools: a log of each use opens as a
     full-width panel under that row of cards. One open at a time; click again or Close to fold. */
  const DRILL = { key: null, btn: null, open: {}, shown: 0, rows: [] };
  const DRILL_PAGE = 25;
  (function drillCss() {
    if (document.getElementById('drill-css')) return;
    const css = `
.bars button.drill-bar { border: 0; background: transparent; font: inherit; color: inherit; text-align: left; width: 100%; padding: 3px 6px; margin: -3px -6px; width: calc(100% + 12px); border-radius: 7px; cursor: pointer; }
.bars button.drill-bar:hover { background: var(--sunk); }
.bars button.drill-bar:hover .lbl { color: var(--accent-deep); }
.bars button.drill-bar[aria-expanded="true"] { background: var(--accent-soft); }
.bars button.drill-bar[aria-expanded="true"] .lbl { color: var(--accent-deep); font-weight: 600; }
.bars button.drill-bar .lbl::after { content: "›"; display: inline-block; margin-left: 6px; color: var(--faint); transition: transform .15s; }
.bars button.drill-bar[aria-expanded="true"] .lbl::after { transform: rotate(90deg); color: var(--accent); }
.card.drill { grid-column: 1 / -1; padding: 16px 18px; display: flex; flex-direction: column; gap: 14px; min-width: 0; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
.drill-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.drill-head h3 { font-size: 15px; font-weight: 650; font-family: var(--f-mono); overflow-wrap: anywhere; }
.drill-head .sp { flex: 1; }
.drill-sum { display: grid; grid-template-columns: repeat(4, minmax(0, auto)) minmax(160px, 1fr); gap: 10px 22px; align-items: end; }
.drill-kpi { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.drill-kpi b { font-family: var(--f-display); font-size: 18px; font-weight: 650; font-variant-numeric: tabular-nums; line-height: 1.2; white-space: nowrap; }
.drill-kpi span { font-size: 11.5px; color: var(--muted); }
.drill-spark { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.drill-spark svg { width: 100%; height: 34px; display: block; }
.drill-spark .axis { display: flex; justify-content: space-between; font-size: 10.5px; color: var(--faint); }
.drill-why { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.drill-why h4 { font-size: 11px; font-weight: 600; letter-spacing: .07em; text-transform: uppercase; color: var(--muted); margin-right: 4px; }
.drill-why .chip { max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
.drill-why .chip b { font-variant-numeric: tabular-nums; color: var(--muted); font-weight: 600; }
.drill .tbl { font-size: 12.5px; table-layout: fixed; min-width: 760px; }
.drill .tbl td { padding: 6px 10px; }
.drill .tbl td .clip { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.drill .tbl .t-when { width: 150px; } .drill .tbl .t-sess { width: 23%; } .drill .tbl .t-via { width: 178px; }
.drill .tbl td .chip { max-width: 100%; overflow: hidden; text-overflow: ellipsis; display: inline-block; vertical-align: top; }
.drill .tbl td.when b { font-weight: 500; color: var(--ink-2); } .drill .tbl td.when span { color: var(--faint); margin-left: 6px; }
.drill.inline { border-top: 1px solid var(--line); padding-top: 14px; margin-top: 4px; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.drill.inline .drill-sum { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.drill.inline .drill-spark { grid-column: 1 / -1; }
.drill.inline .tbl { min-width: 460px; }
.drill.inline .tbl .t-when { width: 140px; }
.drill .tbl td.when { white-space: nowrap; }
.drill.inline .tbl td.when span { margin-left: 4px; }
.drill.inline .tbl td .via { margin-top: 3px; }
.drill.inline .tbl td .clip + .clip { margin-top: 1px; }
.drill-foot { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
@media (max-width: 860px) { .drill-sum { grid-template-columns: repeat(2, minmax(0, 1fr)); } .drill-spark { grid-column: 1 / -1; } }
`;
    document.head.append(h('style', { id: 'drill-css', text: css }));
  })();
  function relDay(ts) {
    const d = new Date(ts), now = new Date();
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const n = Math.round((day(now) - day(d)) / 864e5);
    if (n <= 0) return 'Today';
    if (n === 1) return 'Yesterday';
    if (n < 7) return n + ' days ago';
    if (n < 60) return Math.round(n / 7) + ' wk ago';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: n > 300 ? 'numeric' : undefined });
  }
  const clock = (ts) => new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  function sessLabel(sid) { const se = U.sess[sid] || {}; return [se.proj || 'Session ' + sid, se.title].filter(Boolean).join(' · '); }
  // the subagent dispatch a subagent-side skill read most likely belongs to: latest dispatch in that session before it
  function agentFor(e) {
    let best = null;
    DATA.usage.agents.forEach((a) => { if (a.sid === e.sid && a.ts && e.ts && a.ts <= e.ts && (!best || a.ts > best.ts)) best = a; });
    return best;
  }
  function drillRows(key) {
    const u = DATA.usage, i = key.indexOf(':'), kind = key.slice(0, i), name = key.slice(i + 1);
    if (kind === 'mcp') return (u.mcp_events || []).filter((e) => e.tool === name).map((e) => ({ ts: e.ts, sid: e.sid, why: e.why || (U.sess[e.sid] || {}).title || null, on: e.on, via: e.sub ? 'Subagent' : 'Main session', sub: e.sub }));
    if (kind === 'agent') return u.agents.filter((a) => a.type === name).map((a) => ({ ts: a.ts, sid: a.sid, why: a.desc || null, on: a.skills.length ? 'Brief names ' + a.skills.map((x) => x.replace('.md', '')).join(', ') : null, via: 'Dispatched', sub: true }));
    return (U.bySkill[name] || []).map((e) => {
      let why = null, via = e.sub ? 'Subagent' : 'Main session';
      if (e.how === 'Named in a subagent brief') { why = e.desc || null; via = 'Brief → ' + (e.agent || 'agent'); }
      else if (e.sub) { const a = agentFor(e); why = a && a.desc ? a.desc : null; }
      return { ts: e.ts, sid: e.sid, why: why || (U.sess[e.sid] || {}).title || null, on: e.how + (e.file && e.file !== 'SKILL.md' ? ' · ' + e.file : ''), via, sub: !!e.sub || e.how === 'Named in a subagent brief' };
    });
  }
  function weekStrip(rows, color) {
    const wk = (ts) => { const d = new Date(ts); const day = (d.getUTCDay() + 6) % 7; d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - day); return d.getTime(); };
    const all = U.events.concat(DATA.usage.mcp_events || []).map((e) => e.ts).filter(Boolean).sort();
    const t0 = wk(all[0]), t1 = wk(all[all.length - 1]), W = 7 * 864e5, n = Math.round((t1 - t0) / W) + 1;
    const bins = new Array(n).fill(0);
    rows.forEach((r) => { if (r.ts) bins[Math.max(0, Math.min(n - 1, Math.round((wk(r.ts) - t0) / W)))]++; });
    const mx = Math.max(...bins, 1), bw = 10, H = 34;
    const svg = s('svg', { viewBox: `0 0 ${n * bw} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': 'Uses per week, ' + shortDate(t0) + ' to ' + shortDate(t1) });
    bins.forEach((v, i) => {
      svg.append(s('rect', { x: i * bw + 1, y: H - 2, width: bw - 2, height: 2, fill: 'var(--line)' }));
      if (v) svg.append(s('rect', { x: i * bw + 1, y: H - Math.max(3, v / mx * (H - 2)), width: bw - 2, height: Math.max(3, v / mx * (H - 2)), rx: 1.5, fill: color }, s('title', null, 'Week of ' + shortDate(t0 + i * W) + ': ' + v)));
    });
    return h('div', { class: 'drill-spark' }, svg, h('div', { class: 'axis' }, h('span', { text: shortDate(t0) }), h('span', { text: 'uses per week' }), h('span', { text: shortDate(t1) })));
  }
  function closeDrill(focus) {
    const p = document.getElementById('uDrill');
    if (p) p.remove();
    $$('#view-plugin [data-drill]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
    if (focus && DRILL.btn && DRILL.btn.isConnected) DRILL.btn.focus();
    DRILL.key = null; DRILL.btn = null;
  }
  function toggleDrill(key, btn) {
    if (DRILL.key === key) { closeDrill(true); return; }
    closeDrill(false);
    DRILL.key = key; DRILL.btn = btn;
    $$('#view-plugin [data-drill]').forEach((b) => b.setAttribute('aria-expanded', String(b === btn)));
    const i = key.indexOf(':'), kind = key.slice(0, i), name = key.slice(i + 1);
    const rows = drillRows(key).sort((a, b) => (b.ts || '').localeCompare(a.ts || ''));
    const KIND = { skill: ['Skill', 'var(--c-skill)', 'uses'], agent: ['Agent', 'var(--c-agent)', 'dispatches'], mcp: ['MCP tool', 'var(--c-mcp)', 'calls'] }[kind];
    const label = name.replace(/\.md$/, '');
    // where it goes: a full-width panel under the row of cards holding the chart, unless the card beside
    // this one is much taller (the skill-name table), in which case it opens inside the card itself
    const card = btn.closest('.card'), grid = card.parentElement;
    let after = card;
    Array.from(grid.children).forEach((c) => { if (Math.abs(c.offsetTop - card.offsetTop) < 4 && (c.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_PRECEDING)) after = c; });
    // grid rows stretch cards, so empty space at the bottom of this card means its neighbour is taller
    const spare = card.getBoundingClientRect().bottom - card.lastElementChild.getBoundingClientRect().bottom;
    const inline = Math.abs(card.offsetTop - after.offsetTop) < 4 && Array.from(grid.children).some((c) => c !== card && Math.abs(c.offsetTop - card.offsetTop) < 4) && spare > 320;
    const panel = h('div', { class: inline ? 'drill inline' : 'card drill', id: 'uDrill', role: 'region', 'aria-label': 'Log for ' + label, tabindex: '-1' });
    panel.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); closeDrill(true); } });
    const op = DRILL.open[key];
    panel.append(h('div', { class: 'drill-head' },
      h('span', { class: 'chip', style: { color: KIND[1], background: 'var(--sunk)' } }, h('i'), KIND[0]),
      h('h3', { text: label }),
      h('span', { class: 'chip', text: num(rows.length) + ' ' + KIND[2] }),
      h('span', { class: 'sp' }),
      op ? h('button', { class: 'btn ghost', type: 'button', text: op.label, onclick: op.fn }) : null,
      h('button', { class: 'btn', type: 'button', 'aria-label': 'Close the log for ' + label, onclick: () => closeDrill(true) }, h('svg', { viewBox: '0 0 16 16', html: '<path d="m4 4 8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>' }), 'Close')));
    if (!rows.length) {
      panel.append(h('p', { class: 'note', text: 'No per-call log is recorded for this one yet. Rebuild the usage data to add it.' }));
    } else {
      const asc = rows.map((r) => r.ts).filter(Boolean).sort();
      const sess = new Set(rows.map((r) => r.sid));
      const subN = rows.filter((r) => r.sub).length;
      const kpi = (v, l, t) => h('div', { class: 'drill-kpi', title: t || '' }, h('b', { text: v }), h('span', { text: l }));
      panel.append(h('div', { class: 'drill-sum' },
        kpi(shortDate(asc[0]), 'first use', date(asc[0]) + ' ' + clock(asc[0])),
        kpi(relDay(asc[asc.length - 1]), 'last use', date(asc[asc.length - 1]) + ' ' + clock(asc[asc.length - 1])),
        kpi(num(sess.size), sess.size === 1 ? 'session' : 'sessions'),
        kpi(kind === 'agent' ? num(rows.length) : pct(subN / rows.length), kind === 'agent' ? 'dispatches' : 'inside subagents'),
        weekStrip(rows, KIND[1])));
      const whys = {};
      rows.forEach((r) => { if (r.why) whys[r.why] = (whys[r.why] || 0) + 1; });
      const top3 = Object.entries(whys).sort((a, b) => b[1] - a[1]).slice(0, 3);
      if (top3.length) panel.append(h('div', { class: 'drill-why' }, h('h4', { text: 'Mostly for' }), ...top3.map(([w, c]) => h('span', { class: 'chip', title: w }, w, h('b', { text: '× ' + c })))));
      if (kind === 'mcp') {
        const ref = (DATA.usage.mcp.find((x) => x[0] === name) || [])[1];
        if (ref && ref !== rows.length) panel.append(h('p', { class: 'note', text: 'The chart counts ' + num(ref) + ' calls; the log has ' + num(rows.length) + '. The rest came from a session whose transcript Claude Code has since cleared, so their details are gone.' }));
      }
      const tbody = h('tbody');
      const foot = h('div', { class: 'drill-foot' });
      const draw = () => {
        const more = rows.slice(DRILL.shown, DRILL.shown + DRILL_PAGE);
        more.forEach((r) => {
          const sl = sessLabel(r.sid);
          const via = h('span', { class: 'chip' + (r.sub ? ' k-agent' : ''), text: r.via });
          if (inline) {
            tbody.append(h('tr', null,
              h('td', { class: 'when tnum', title: r.ts ? date(r.ts) + ' ' + clock(r.ts) : '' }, h('b', { text: r.ts ? relDay(r.ts) : '—' }), h('span', { text: r.ts ? clock(r.ts) : '' }), h('div', { class: 'via' }, via)),
              h('td', null, h('span', { class: 'clip' + (r.why ? '' : ' muted'), title: r.why || '', text: r.why || '—' }), h('span', { class: 'clip small muted', title: sl, text: sl })),
              h('td', null, h('span', { class: 'clip' + (kind === 'mcp' ? ' mono' : ''), title: r.on || '', text: r.on || '—' }))));
            return;
          }
          tbody.append(h('tr', null,
            h('td', { class: 'when tnum', title: r.ts ? date(r.ts) + ' ' + clock(r.ts) : '' }, h('b', { text: r.ts ? relDay(r.ts) : '—' }), h('span', { text: r.ts ? clock(r.ts) : '' })),
            h('td', null, h('span', { class: 'clip', title: sl, text: sl })),
            h('td', null, h('span', { class: 'clip' + (r.why ? '' : ' muted'), title: r.why || '', text: r.why || '—' })),
            h('td', null, h('span', { class: 'clip' + (kind === 'mcp' ? ' mono' : ''), title: r.on || '', text: r.on || '—' })),
            h('td', null, via)));
        });
        DRILL.shown += more.length;
        foot.replaceChildren(h('span', { class: 'small muted', text: 'Showing ' + num(DRILL.shown) + ' of ' + num(rows.length) + ', newest first' }),
          DRILL.shown < rows.length ? h('button', { class: 'btn', type: 'button', text: 'Show ' + Math.min(DRILL_PAGE, rows.length - DRILL.shown) + ' more', onclick: () => { draw(); ($('.drill-foot .btn', panel) || panel).focus(); } }) : null);
      };
      DRILL.shown = 0;
      const onHead = kind === 'agent' ? 'Skills briefed' : 'What on';
      panel.append(h('div', { class: 'tbl-wrap' }, inline ? h('table', { class: 'tbl' },
        h('colgroup', null, h('col', { class: 't-when' }), h('col'), h('col')),
        h('thead', null, h('tr', null, h('th', { text: 'When · via' }), h('th', { text: 'Why · session' }), h('th', { text: onHead }))),
        tbody) : h('table', { class: 'tbl' },
        h('colgroup', null, h('col', { class: 't-when' }), h('col', { class: 't-sess' }), h('col'), h('col'), h('col', { class: 't-via' })),
        h('thead', null, h('tr', null, h('th', { text: 'When' }), h('th', { text: 'Session' }), h('th', { text: 'Why' }), h('th', { text: onHead }), h('th', { text: 'Via' }))),
        tbody)), foot);
      draw();
    }
    if (inline) card.append(panel); else after.after(panel);
    const r = panel.getBoundingClientRect();
    if (r.bottom > window.innerHeight || r.top < 0) panel.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
  }
  function renderUsage() {
    const u = DATA.usage;
    const evs = U.events;
    const first = evs.length ? evs[0].ts : null, last = evs.length ? evs[evs.length - 1].ts : null;
    $('#uSub').textContent = evs.length + ' recorded uses of Pigment skills across ' + new Set(evs.map((e) => e.sid)).size + ' sessions, ' + shortDate(first) + ' to ' + shortDate(last) + '. Counted from tool calls in your session logs.';
    // timeline: weekly dot strip
    const wk = (ts) => { const d = new Date(ts); const day = (d.getUTCDay() + 6) % 7; d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - day); return d.getTime(); };
    const W = 7 * 864e5;
    const t0 = wk(first), t1 = wk(last);
    const nW = Math.round((t1 - t0) / W) + 1;
    const bins = Array.from({ length: nW }, () => []);
    evs.forEach((e) => bins[Math.round((wk(e.ts) - t0) / W)].push(e));
    const maxN = Math.max(...bins.map((b) => b.length));
    const width = 900, padL = 28, padB = 26, dot = 7, gap = 2;
    const colW = (width - padL - 10) / nW;
    const rows = Math.min(maxN, 40);
    const height = Math.max(90, rows * (dot + gap) + padB + 14);
    const svg = s('svg', { class: 'tl', viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': 'Skill use by week' });
    svg.append(s('line', { class: 'grid', x1: padL, x2: width - 10, y1: height - padB, y2: height - padB }));
    bins.forEach((b, i) => {
      const x = padL + i * colW + colW / 2;
      const order = ['Loaded as a skill', 'Read a skill file', 'Named in a subagent brief'];
      b.sort((a, c) => order.indexOf(a.how) - order.indexOf(c.how));
      b.slice(0, rows).forEach((e, k) => svg.append(s('rect', { x: x - dot / 2, y: height - padB - (k + 1) * (dot + gap), width: dot, height: dot, rx: 1.5, fill: HOW[e.how] }, s('title', null, shortDate(e.ts) + ' · ' + e.skill + ' · ' + e.how))));
      if (b.length > rows) svg.append(s('text', { x, y: height - padB - rows * (dot + gap) - 4, 'text-anchor': 'middle' }, '+' + (b.length - rows)));
      const d = new Date(t0 + i * W);
      if (i % Math.max(1, Math.ceil(nW / 9)) === 0) svg.append(s('text', { x, y: height - 8, 'text-anchor': 'middle' }, d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })));
    });
    $('#uTimeline').replaceChildren(svg);
    const legend = Object.entries(HOW).map(([k, c]) => h('span', null, h('i', { style: { background: c } }), k));
    $('#uTlLegend').replaceChildren(...legend);
    // top skills stacked by how
    const by = {};
    evs.forEach((e) => { const r = by[e.skill] = by[e.skill] || { label: e.skill, parts: {} }; r.parts[e.how] = (r.parts[e.how] || 0) + 1; });
    const top = Object.values(by).map((r) => ({ label: r.label.replace('.md', ''), drill: 'skill:' + r.label, total: Object.values(r.parts).reduce((a, b) => a + b, 0), parts: Object.keys(HOW).filter((k) => r.parts[k]).map((k) => ({ v: r.parts[k], c: HOW[k] })), onclick: DATA.plugin.skills.some((x) => x.name === r.label) ? () => selectSkill(r.label) : (Object.keys(DATA.harness.files).some((p) => p.includes('/' + r.label + '/SKILL.md') || p.endsWith('/' + r.label)) ? () => openFile(Object.keys(DATA.harness.files).find((p) => p.includes('/' + r.label + '/SKILL.md') || p.endsWith('/' + r.label))) : null) }))
      .sort((a, b) => b.total - a.total).slice(0, 12);
    DRILL.open = {};
    top.forEach((r) => { if (r.onclick) DRILL.open[r.drill] = { fn: r.onclick, label: DATA.plugin.skills.some((x) => 'skill:' + x.name === r.drill) ? 'Open skill' : 'Open file' }; });
    barRows($('#uTop'), top);
    $('#uTopLegend').replaceChildren(...legend.map((x) => x.cloneNode(true)));
    const ag = {}; u.agents.forEach((a) => { ag[a.type] = (ag[a.type] || 0) + 1; });
    const agRows = Object.entries(ag).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: k, v, c: 'var(--c-agent)', drill: 'agent:' + k, onclick: Object.keys(DATA.harness.files).some((p) => p.endsWith('/' + k + '.md')) ? () => openFile(Object.keys(DATA.harness.files).find((p) => p.endsWith('/' + k + '.md') && p.includes('agents'))) : null }));
    agRows.forEach((r) => { if (r.onclick) DRILL.open[r.drill] = { fn: r.onclick, label: 'Open agent file' }; });
    barRows($('#uAgents'), agRows);
    barRows($('#uMcp'), u.mcp.slice(0, 14).map(([k, v]) => ({ label: k, v, c: 'var(--c-mcp)', drill: 'mcp:' + k })));
    closeDrill(false);
    const tbl = $('#mapTbl');
    tbl.replaceChildren(h('thead', null, h('tr', null, h('th', { text: 'Older name' }), h('th', { text: 'Plugin v2' }))),
      h('tbody', null, ...Object.entries(V1_TO_V2).map(([v1, v2]) => h('tr', null, h('td', { class: 'small mono', text: v1 }), h('td', null, h('div', { class: 'links' }, ...v2.map((n) => h('button', { class: 'chip k-skill', type: 'button', style: { border: 0 }, text: n, onclick: () => selectSkill(n) })))))),
        h('tr', null, h('td', { class: 'small muted', text: 'New in v2' }), h('td', null, h('div', { class: 'links' }, ...DATA.plugin.skills.map((x) => x.name).filter((n) => !Object.values(V1_TO_V2).flat().includes(n)).map((n) => h('button', { class: 'chip', type: 'button', style: { border: 0 }, text: n, onclick: () => selectSkill(n) })))))));
  }

  /* ================================================================== COSTS */
  const APPS = [
    { id: 'formula-lens', name: 'Formula Lens', what: 'Animated 3D explainer for how each part of a Pigment formula, including BY, REMOVE, ADD, SELECT and FILTER, reshapes a source block into its target.', kind: 'Artifact', where: 'This page', files: ['apps/formula-lens.html'], build: [], publishes: 10, caps: [], refresh: 'Static. Changes only when republished.', run: 'None. Runs entirely in the browser.', runCost: 0, view: 'formula-lens' },
    { id: 'frame-strata', name: 'Live Frame', what: 'Lineage explorer for Pigment Frames: trace every number on a frame to the blocks behind it, in 3D or 2D, tune it, and try in-frame editing that saves back to Pigment.', kind: 'Artifact', where: 'This page', files: ['apps/frame-strata/index.html', 'apps/frame-strata/strata.css', 'apps/frame-strata/js/engine.js', 'apps/frame-strata/js/runtime.js', 'apps/frame-strata/js/demo.js', 'apps/frame-strata/js/view.js', 'apps/frame-strata/js/flowmap.js', 'apps/frame-strata/js/selfedit.js', 'apps/frame-strata/js/samples.js', 'apps/frame-strata/js/alt.js', 'apps/frame-strata/js/play.js', 'apps/frame-strata/js/explain.js', 'apps/frame-strata/js/app.js', 'apps/frame-strata/frames/revenue-pulse.frame.js', 'apps/frame-strata/frames/pigment.css'], build: [], publishes: 5, caps: ['db', 'user', 'sample', 'downloads'], refresh: 'Live. Saved frames and pushes sync through the shared store; the sample frame is built in.', run: '“Ask Claude” runs on the viewer\'s Claude plan. Storage is included.', runCost: 0, view: 'frame-strata' },
    { id: 'blockflow', name: 'Blockflow', what: 'Data-flow map of a Pigment model with a four-stop detail slider (concept, modules, key blocks, all blocks), a folder tree, and build plans played step by step with cost estimates. Runs on a sample Workforce Planning model.', kind: 'Artifact', where: 'This page', files: ['apps/blockflow.html'], build: [], publishes: 4, caps: [], refresh: 'Static sample model. Changes only when republished.', run: 'None. Runs entirely in the browser.', runCost: 0, view: 'blockflow' },
    { id: 'atlas', name: 'Tracer', what: 'This page: learn the model, see costs and ROI, and open every app from one place.', kind: 'Artifact', where: 'This page', files: ['index.html', 'atlas.js', 'bridge.js'], dataFiles: ['data/harness.json', 'data/plugin.json'].concat(TracerConfig.data('usage') ? [TracerConfig.data('usage')] : []), build: [], publishes: null, caps: ['db', 'user', 'sample', 'downloads'], refresh: 'Snapshot. Run build_data.py and republish to refresh the harness, plugin and usage data.', run: '“Ask Claude” runs on the viewer\'s Claude plan.', runCost: 0 },
  ];
  function sessCost(ids) { return ids.reduce((a, id) => a + ((U.sess[id] || {}).cost || 0), 0); }
  function median(a) { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y); const m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; }
  RENDER.costs = function () {
    const ss = DATA.usage.sessions;
    const total = ss.reduce((a, x) => a + x.cost, 0), sub = ss.reduce((a, x) => a + x.sub_cost, 0);
    const harn = ss.filter((x) => x.proj.startsWith('Harness'));
    const hcost = harn.reduce((a, x) => a + x.cost, 0);
    const out = ss.reduce((a, x) => a + x.out, 0), cr = ss.reduce((a, x) => a + x.cr, 0);
    $('#cStats').replaceChildren(stat(money(total, 0), 'API-equivalent, all ' + ss.length + ' sessions'), stat(money(hcost, 0), 'engagement work'), stat(pct(sub / total), 'spent inside subagents'), stat(big(out), 'tokens Claude wrote'), stat(big(cr), 'cached tokens re-read'), stat(shortDate(ss[0].first) + ' →', 'first logged session'));
    // build
    const rows = APPS.map((a) => ({ a, v: sessCost(a.build) })).sort((x, y) => y.v - x.v);
    barRows($('#cBuild'), rows.map(({ a, v }) => ({ label: a.name, v, c: a.build.length ? 'var(--accent)' : 'var(--line)', title: a.build.length ? a.build.length + ' session(s)' : a.buildNote })), { fmt: (v) => (v ? money(v) : 'not logged') });
    $('#cBuildNote').textContent = 'Tracer counts this session up to the data snapshot.';
    // run table
    const localSess = [].map((id) => U.sess[id]).filter(Boolean);
    const localAvg = localSess.length ? sessCost(localSess.map((x) => x.id)) / localSess.length : 0;
    const bigBuilds = harn.filter((x) => x.mcp >= 40);
    const smallQ = harn.filter((x) => x.mcp > 0 && x.mcp < 40);
    const runRows = [
      ...APPS.map((a) => [a.name, a.kind, a.run, a.refresh, a.runCostFromSessions ? money(localAvg) + ' per session' : '$0']),
      ['Agent kit', 'Claude Code kit', 'Claude Code sessions, mostly Opus subagents writing to Pigment', 'Every engagement session', money(median(bigBuilds.map((x) => x.cost))) + ' median build session · ' + money(median(smallQ.map((x) => x.cost))) + ' median quick question'],
    ];
    $('#cRun').replaceChildren(h('thead', null, h('tr', null, ...['App', 'Type', 'What keeps costing', 'How it refreshes', 'Run cost'].map((t, i) => h('th', { class: i === 4 ? 'num' : null, text: t })))),
      h('tbody', null, ...runRows.map((r) => h('tr', null, h('td', null, h('b', { text: r[0] })), h('td', { class: 'small muted', text: r[1] }), h('td', { class: 'small', text: r[2] }), h('td', { class: 'small', text: r[3] }), h('td', { class: 'num small', text: r[4] })))));
    // by workstream
    const ws = {};
    ss.forEach((x) => { const w = ws[x.proj] = ws[x.proj] || { main: 0, sub: 0 }; w.main += x.cost - x.sub_cost; w.sub += x.sub_cost; });
    barRows($('#cWork'), Object.entries(ws).sort((a, b) => (b[1].main + b[1].sub) - (a[1].main + a[1].sub)).map(([k, w]) => ({ label: k, total: w.main + w.sub, parts: [{ v: w.main, c: 'var(--accent)' }, { v: w.sub, c: 'var(--c-agent)' }] })), { fmt: (v) => money(v) });
    const bm = {}; ss.forEach((x) => Object.entries(x.cost_by_model || {}).forEach(([k, v]) => { bm[k] = (bm[k] || 0) + v; }));
    const MODEL_LABEL = { 'opus-5-5': 'Opus 5.5', 'sonnet-5-5': 'Sonnet 5.5', 'opus-5': 'Opus 5', 'fable-5-1': 'Fable 5.1', 'sonnet-5': 'Sonnet 5', 'haiku-4-5': 'Haiku 4.5', 'opus-4-8': 'Opus 4.8' };
    barRows($('#cModel'), Object.entries(bm).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: MODEL_LABEL[k] || k, v, c: k.startsWith('opus') ? 'var(--accent)' : k.startsWith('sonnet') ? 'var(--c-skill)' : k.startsWith('fable') ? 'var(--c-agent)' : 'var(--c-template)' })), { fmt: (v) => money(v) });
    const bt = { input: 0, output: 0, cache_write: 0, cache_read: 0 }, vt = { input: 0, output: 0, cache_write: 0, cache_read: 0 };
    ss.forEach((x) => { Object.entries(x.cost_by_type || {}).forEach(([k, v]) => { bt[k] += v; }); vt.input += x.inp; vt.output += x.out; vt.cache_write += x.cw; vt.cache_read += x.cr; });
    const TL = { input: 'Fresh input', output: 'Output', cache_write: 'Cache writes', cache_read: 'Cache reads' };
    barRows($('#cTok'), Object.keys(bt).map((k) => ({ label: TL[k] + ' · ' + big(vt[k]) + ' tok', v: bt[k], c: k === 'output' ? 'var(--c-command)' : k === 'cache_read' ? 'var(--c-ref)' : k === 'cache_write' ? 'var(--c-agent)' : 'var(--accent)' })), { fmt: (v) => money(v) });
    barRows($('#cTop'), ss.slice().sort((a, b) => b.cost - a.cost).slice(0, 10).map((x) => ({ label: shortDate(x.first) + ' · ' + (x.title || x.proj), v: x.cost, title: x.proj + ' · ' + x.mcp + ' MCP calls · ' + x.turns + ' turns', parts: [{ v: x.cost - x.sub_cost, c: 'var(--accent)' }, { v: x.sub_cost, c: 'var(--c-agent)' }], total: x.cost })), { fmt: (v) => money(v) });
    renderEstimator(bigBuilds, smallQ);
  };

  function renderEstimator(bigBuilds, smallQ) {
    const perCall = bigBuilds.reduce((a, x) => a + x.cost, 0) / Math.max(1, bigBuilds.reduce((a, x) => a + x.mcp, 0));
    const qCost = median(smallQ.map((x) => x.cost)) || 1;
    const st = Object.assign({ apps: 3, uc: 4, cx: 'standard', mix: 'harness', phases: { design: true, architect: true, build: true, test: true, chronicle: true }, calls: 150, perCall: +perCall.toFixed(3), users: 8, qpw: 3, qCost: +qCost.toFixed(2), rate: 200, hManual: 24, hAi: 8, plan: 200, months: 12, basis: 'api' }, store.get('est', {}));
    st.perCall = +perCall.toFixed(3) && st.perCallTouched ? st.perCall : +perCall.toFixed(3);
    const CX = { light: 0.6, standard: 1, complex: 1.7 };
    const MIX = { harness: 1, opus: 1.12, lean: 0.72 };
    const PH = { design: 0.18, architect: 0.08, build: 1, test: 0.22, chronicle: 0.05 };
    const PH_LABEL = { design: 'Design', architect: 'Architecture', build: 'Build', test: 'Test', chronicle: 'Chronicle' };
    const root = $('#est');
    const inp = h('div', { class: 'est-in' }), outp = h('div', { class: 'est-out' });
    root.replaceChildren(inp, outp);
    function range(id, label, min, max, step, key, fmt, hint) {
      const o = h('output', { for: id });
      const r = h('input', { type: 'range', id, min, max, step, value: st[key] });
      const upd = () => { o.textContent = fmt(st[key]); };
      r.addEventListener('input', () => { st[key] = +r.value; upd(); calc(); });
      upd();
      return h('div', { class: 'field' }, h('label', { for: id }, label, o), r, hint ? h('span', { class: 'hint', text: hint }) : null);
    }
    function seg(label, key, opts) {
      const g = h('div', { class: 'seg', role: 'group', 'aria-label': label }, ...opts.map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(st[key] === v), text: l, onclick: (e) => { st[key] = v; $$('button', g).forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); calc(); } })));
      return h('div', { class: 'field' }, h('label', { text: label }), g);
    }
    function numIn(id, label, key, step, hint) {
      const i = h('input', { class: 'num-in', type: 'number', id, value: st[key], step: step || 1, min: 0 });
      i.addEventListener('input', () => { st[key] = +i.value || 0; if (key === 'perCall') st.perCallTouched = true; calc(); });
      return h('div', { class: 'field' }, h('label', { for: id, text: label }), i, hint ? h('span', { class: 'hint', text: hint }) : null);
    }
    const phaseG = h('div', { class: 'filters' }, ...Object.keys(PH).map((k) => h('button', { type: 'button', class: 'chip k-command', 'aria-pressed': String(!!st.phases[k]), text: PH_LABEL[k], onclick: (e) => { st.phases[k] = !st.phases[k]; e.currentTarget.setAttribute('aria-pressed', String(st.phases[k])); calc(); } })));
    inp.append(
      h('h3', { style: { fontSize: '15px' }, text: 'Scope' }),
      range('e-apps', 'Pigment apps in scope', 1, 10, 1, 'apps', (v) => v),
      range('e-uc', 'Use cases per app', 1, 12, 1, 'uc', (v) => v, 'A use case is one vertical slice the SA builds and gates, e.g. “commission calc for AEs”.'),
      seg('Complexity', 'cx', [['light', 'Light'], ['standard', 'Standard'], ['complex', 'Complex']]),
      h('div', { class: 'field' }, h('label', { text: 'Harness phases' }), phaseG),
      seg('Model mix', 'mix', [['harness', 'Harness default'], ['opus', 'All Opus'], ['lean', 'Sonnet where safe']]),
      h('h3', { style: { fontSize: '15px', marginTop: '6px' }, text: 'After go-live' }),
      range('e-users', 'People asking Claude about the model', 0, 60, 1, 'users', (v) => v),
      range('e-qpw', 'Questions per person per week', 0, 15, 1, 'qpw', (v) => v),
      h('h3', { style: { fontSize: '15px', marginTop: '6px' }, text: 'Value' }),
      h('div', { class: 'two' }, numIn('e-rate', 'Consultant rate ($/h)', 'rate', 5), numIn('e-months', 'Months to measure', 'months', 1)),
      h('div', { class: 'two' }, numIn('e-hm', 'Hours per use case by hand', 'hManual', 1), numIn('e-ha', 'Hours per use case with Claude', 'hAi', 1)),
      h('details', { class: 'assume' }, h('summary', { text: 'Assumptions from your logs' }),
        h('div', { class: 'two' }, numIn('e-calls', 'MCP calls per use case', 'calls', 10, 'Pigment calls to build, review and test one use case.'), numIn('e-pc', 'Cost per MCP call ($)', 'perCall', 0.01, 'Observed in your large harness build sessions, including all model tokens around each call.')),
        h('div', { class: 'two' }, numIn('e-qc', 'Cost per question ($)', 'qCost', 0.05, 'Median of your short harness sessions that touched Pigment.'), numIn('e-plan', 'Subscription per month ($)', 'plan', 10, 'Used when pricing by plan.'))));
    function calc() {
      store.set('est', st);
      const ucs = st.apps * st.uc;
      const perUc = st.calls * st.perCall * CX[st.cx] * MIX[st.mix];
      const phaseCost = {};
      Object.keys(PH).forEach((k) => { phaseCost[k] = st.phases[k] ? perUc * ucs * PH[k] : 0; });
      const build = Object.values(phaseCost).reduce((a, b) => a + b, 0);
      const runMo = st.users * st.qpw * 4.33 * st.qCost;
      const hoursSaved = Math.max(0, (st.hManual - st.hAi) * ucs * CX[st.cx]);
      const value = hoursSaved * st.rate;
      const costApi = build + runMo * st.months;
      const costPlan = st.plan * st.months;
      const cost = st.basis === 'api' ? costApi : costPlan;
      const net = value - cost;
      const roi = cost > 0 ? value / cost : Infinity;
      const pill = roi >= 5 ? 'good' : roi >= 1.5 ? 'meh' : 'bad';
      const basisSeg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Price as' }, ...[['api', 'API-equivalent'], ['plan', 'Subscription']].map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(st.basis === v), text: l, onclick: () => { st.basis = v; calc(); } })));
      outp.replaceChildren(
        h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } }, h('h3', { style: { fontSize: '15px' }, text: ucs + ' use cases · ' + st.cx }), basisSeg),
        h('div', { class: 'out-big' },
          h('div', null, h('b', { text: money(build, 0) }), h('span', { text: 'to build (API-equivalent)' })),
          h('div', null, h('b', { text: money(runMo, 0) }), h('span', { text: 'per month to use' })),
          h('div', null, h('b', { text: num(hoursSaved) + ' h' }), h('span', { text: 'consultant hours saved' }))),
        h('div', { class: 'bars' }, ...Object.keys(PH).filter((k) => st.phases[k]).map((k) => {
          const max = Math.max(...Object.values(phaseCost), 1e-9);
          return h('div', { class: 'bar' }, h('span', { class: 'lbl', text: PH_LABEL[k] }), h('span', { class: 'trk' }, h('i', { style: { width: (phaseCost[k] / max * 100) + '%', background: 'var(--c-command)' } })), h('span', { class: 'val', text: money(phaseCost[k], 0) }));
        })),
        h('div', { class: 'card pad', style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
          h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } }, h('h4', { style: { fontSize: '15px' }, text: 'Return over ' + st.months + ' months' }), h('span', { class: 'roi-pill ' + pill, text: isFinite(roi) ? roi.toFixed(roi >= 10 ? 0 : 1) + '× return' : 'no cost' })),
          h('div', { class: 'out-big' },
            h('div', null, h('b', { text: money(value, 0) }), h('span', { text: 'value of hours saved' })),
            h('div', null, h('b', { text: money(cost, 0) }), h('span', { text: st.basis === 'api' ? 'build + usage, API prices' : 'plan fees' })),
            h('div', null, h('b', { style: { color: net >= 0 ? 'var(--ok)' : 'var(--bad)' }, text: money(net, 0) }), h('span', { text: 'net' })))),
        h('div', { class: 'formula', text:
          'build  = apps × use cases × MCP calls × $/call × complexity × model mix × phases\n' +
          '       = ' + st.apps + ' × ' + st.uc + ' × ' + st.calls + ' × $' + st.perCall + ' × ' + CX[st.cx] + ' × ' + MIX[st.mix] + ' × ' + Object.keys(PH).filter((k) => st.phases[k]).map((k) => PH[k]).reduce((a, b) => a + b, 0).toFixed(2) + '\n' +
          'usage  = people × questions/week × 4.33 × $' + st.qCost + ' per question\n' +
          'value  = (hours by hand − hours with Claude) × use cases × complexity × $' + st.rate + '/h' }),
        h('p', { class: 'note', text: 'API-equivalent prices what the same tokens would cost on the Anthropic API. On a subscription the cash cost is the plan fee, as long as usage fits its limits. Hours saved are your estimate; nothing in the logs measures them.' }));
    }
    calc();
  }

  /* ============================================================== PORTFOLIO */
  const LANGS = { JavaScript: 'var(--l-js)', CSS: 'var(--l-css)', HTML: 'var(--l-html)', Python: 'var(--l-py)', Markdown: 'var(--l-md)', JSON: 'var(--l-json)' };
  function splitHtml(t) {
    const c = {}; let pos = 0;
    const add = (k, n) => { c[k] = (c[k] || 0) + n; };
    const re = /<(style|script)([^>]*)>([\s\S]*?)<\/\1>/g; let m;
    while ((m = re.exec(t))) { add('HTML', (t.slice(pos, m.index).match(/\n/g) || []).length); add(m[1] === 'style' ? 'CSS' : (/json/.test(m[2]) ? 'JSON' : 'JavaScript'), (m[3].match(/\n/g) || []).length + 1); pos = m.index + m[0].length; }
    add('HTML', (t.slice(pos).match(/\n/g) || []).length);
    return c;
  }
  async function measure(app) {
    if (app.staticStats) return { lines: app.staticStats.lines, files: app.staticStats.files, bytes: null };
    const lines = {}; let bytes = 0, files = 0;
    const all = app.files.concat(app.dataFiles || []);
    await Promise.all(all.map(async (p) => {
      try {
        const r = await fetch(p); if (!r.ok) return; const t = await r.text(); bytes += t.length; files++;
        const ext = p.split('.').pop();
        const c = ext === 'html' ? splitHtml(t) : { [ext === 'js' ? 'JavaScript' : ext === 'css' ? 'CSS' : ext === 'json' ? 'JSON' : 'Other']: ext === 'json' ? 0 : (t.match(/\n/g) || []).length + 1 };
        Object.entries(c).forEach(([k, v]) => { if (v) lines[k] = (lines[k] || 0) + v; });
        if (ext === 'json') lines.__dataBytes = (lines.__dataBytes || 0) + t.length;
      } catch (e) {}
    }));
    return { lines, files, bytes };
  }
  const LANG_SHORT = { JavaScript: 'JS', CSS: 'CSS', HTML: 'HTML', Python: 'Python', Markdown: 'MD', JSON: 'JSON' };
  /* Small marks for each language (16×16, drawn in currentColor). */
  const LANG_ICON = {
    JavaScript: '<rect x="1.5" y="1.5" width="13" height="13" rx="2.2" fill="none" stroke="currentColor" stroke-width="1.4"/><text x="13" y="12.4" text-anchor="end" font-size="7.2" font-weight="800" font-family="Inter,system-ui,sans-serif" fill="currentColor">JS</text>',
    CSS: '<path d="M2.6 1.5h10.8l-1 11.2L8 14.5l-4.4-1.8z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><text x="8" y="11" text-anchor="middle" font-size="7.6" font-weight="800" font-family="Inter,system-ui,sans-serif" fill="currentColor">3</text>',
    HTML: '<path d="M2.6 1.5h10.8l-1 11.2L8 14.5l-4.4-1.8z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><text x="8" y="11" text-anchor="middle" font-size="7.6" font-weight="800" font-family="Inter,system-ui,sans-serif" fill="currentColor">5</text>',
    Python: '<path d="M7.8 1.5c-2.6 0-3 1.1-3 2.3v1.5h3.3v.7H3.5C2.3 6 1.5 6.9 1.5 8.6s.8 2.7 2 2.7h1.3V9.6c0-1.2 1-2.1 2.1-2.1h3c1 0 1.9-.8 1.9-1.9V3.8c0-1.2-1.1-2.3-4-2.3z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M8.2 14.5c2.6 0 3-1.1 3-2.3v-1.5H7.9V10h4.6c1.2 0 2-.9 2-2.6s-.8-2.7-2-2.7h-1.3v1.7c0 1.2-1 2.1-2.1 2.1h-3c-1 0-1.9.8-1.9 1.9v1.8c0 1.2 1.1 2.3 4 2.3z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>',
    Markdown: '<rect x="1" y="3.5" width="14" height="9" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M3.5 10.3V5.9l1.9 2.2 1.9-2.2v4.4M11 5.9v4.2M9.4 8.6l1.6 1.6 1.6-1.6" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>',
    JSON: '<path d="M6 2.5c-1.5 0-2 .6-2 1.8v1.6c0 .9-.6 1.6-1.5 1.6.9 0 1.5.7 1.5 1.6v1.6c0 1.2.5 1.8 2 1.8M10 2.5c1.5 0 2 .6 2 1.8v1.6c0 .9.6 1.6 1.5 1.6-.9 0-1.5.7-1.5 1.6v1.6c0 1.2-.5 1.8-2 1.8" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>',
  };
  function langIcon(k) {
    const sp = h('span', { class: 'li', 'aria-hidden': 'true' });
    sp.innerHTML = '<svg viewBox="0 0 16 16" width="100%" height="100%">' + (LANG_ICON[k] || '<circle cx="8" cy="8" r="3" fill="currentColor"/>') + '</svg>';
    return sp;
  }
  RENDER.portfolio = async function () {
    renderAppsMap();
    const tbl = $('#appsTbl');
    const cols = ['', 'App', 'Code mix', 'Lines', 'Files', 'Build cost', 'Run cost', 'Refresh'];
    const NUMC = new Set([3, 4, 5]);
    tbl.replaceChildren(h('thead', null, h('tr', null, ...cols.map((t, i) => h('th', { class: NUMC.has(i) ? 'num' : null, text: t })))), h('tbody', null, h('tr', null, h('td', { colspan: cols.length, class: 'small muted', text: 'Measuring each app…' }))));
    const results = await Promise.all(APPS.map(measure));
    const localSess = [];
    const open = new Set(store.get('pfOpen', []));
    const body = h('tbody');
    APPS.forEach((a, i) => {
      const m = results[i];
      const dataBytes = m.lines.__dataBytes; delete m.lines.__dataBytes;
      const total = Object.values(m.lines).reduce((x, y) => x + y, 0) || 1;
      const order = Object.entries(m.lines).sort((x, y) => y[1] - x[1]);
      const build = sessCost(a.build);
      const runTxt = a.runCostFromSessions ? money(sessCost(localSess) / localSess.length) + ' / session' : '$0';
      const bar = h('div', { class: 'lbar', role: 'img', 'aria-label': order.map(([k, v]) => k + ' ' + pct(v / total)).join(', ') },
        ...order.map(([k, v]) => {
          const w = v / total * 100;
          const label = w >= 22 ? k + ' ' + pct(v / total) : w >= 13 ? pct(v / total) : '';
          return h('i', { title: k + ' · ' + num(v) + ' lines · ' + pct(v / total), style: { width: w + '%', background: LANGS[k] || 'var(--l-other)' } }, w >= 5 ? langIcon(k) : null, label ? h('span', { text: label }) : null);
        }));
      const chev = h('td', { class: 'chev' }); chev.innerHTML = '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m4 2.5 4 3.5-4 3.5"/></svg>';
      const row = h('tr', { class: 'arow' + (open.has(a.id) ? ' open' : ''), tabindex: '0', 'aria-expanded': String(open.has(a.id)), 'data-app': a.id },
        chev,
        h('td', null, h('b', { text: a.name }), h('div', { class: 'small muted', text: appPlace(a) })),
        h('td', null, bar),
        h('td', { class: 'num', text: num(total) }),
        h('td', { class: 'num', text: m.files + (dataBytes ? ' + data' : '') }),
        h('td', { class: 'num', text: a.build.length ? money(build) : 'not logged' }),
        h('td', { class: 'small', text: runTxt }),
        h('td', { class: 'small', text: a.refresh.split('.')[0] }));
      const detail = h('tr', { class: 'drow', hidden: !open.has(a.id) }, h('td', { colspan: cols.length },
        h('div', { class: 'adetail' },
          h('div', null, h('p', { text: a.what }), h('p', { class: 'small muted', text: a.refresh }), h('p', { class: 'small muted', text: 'What keeps costing: ' + a.run }),
            a.view ? h('button', { class: 'btn', type: 'button', text: 'Open ' + a.name, onclick: (e) => { e.stopPropagation(); show(a.view); } }) : null),
          h('dl', { class: 'facts' },
            fact('Where', a.where), fact('Size', m.bytes ? (m.bytes / 1024).toFixed(0) + ' KB' + (dataBytes ? ' (' + (dataBytes / 1048576).toFixed(1) + ' MB data)' : '') : '—'),
            fact(a.publishes ? 'Published versions' : (a.commits ? 'Commits' : 'Versions'), a.publishes || a.commits || '—'), fact('Build sessions', a.build.length || '—'),
            fact('Uses', a.caps.length ? a.caps.map((c) => CAP_LABEL[c] || c).join(', ') : 'No runtime services'),
            h('div', { class: 'langs-fact' }, h('dt', { text: 'Lines by language' }), h('dd', null, ...order.map(([k, v]) => h('span', { class: 'lchip' }, h('span', { class: 'lsw', style: { background: LANGS[k] || 'var(--l-other)' } }, langIcon(k)), k + ' ' + num(v)))))))));
      const toggle = () => {
        const isOpen = !row.classList.contains('open');
        row.classList.toggle('open', isOpen); row.setAttribute('aria-expanded', String(isOpen)); detail.hidden = !isOpen;
        if (isOpen) open.add(a.id); else open.delete(a.id);
        store.set('pfOpen', [...open]);
      };
      row.addEventListener('click', toggle);
      row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
      body.append(row, detail);
    });
    tbl.replaceChild(body, tbl.tBodies[0]);
    const setAll = (on) => {
      $$('tr.arow', tbl).forEach((r) => { r.classList.toggle('open', on); r.setAttribute('aria-expanded', String(on)); r.nextElementSibling.hidden = !on; });
      store.set('pfOpen', on ? APPS.map((x) => x.id) : []);
      open.clear(); if (on) APPS.forEach((x) => open.add(x.id));
    };
    $('#expandAll').onclick = () => setAll(true);
    $('#collapseAll').onclick = () => setAll(false);
  };
  /* which app is which: sessions come from the usage snapshot, later updates from the project's notes and saved copies */
  const WHERE = [
    { h: 'Inside this Tracer page', sub: 'open them from the menu', rows: [
      { id: 'atlas', note: 'The page itself: menu, costs, learning', later: ['2026-12-12', '2026-12-13', '2026-12-15', '2026-12-19', '2026-12-21'] },
      { id: 'formula-lens', note: 'A tab', later: ['2026-12-21'] },
      { id: 'frame-strata', note: 'A tab', later: ['2026-12-15'] },
      { id: 'blockflow', note: 'A tab', later: ['2026-12-19', '2026-12-21'] },
      { name: 'Newer tabs', note: 'Not in the table below', later: ['2026-12-13', '2026-12-15', '2026-12-21'], say: 'Model performance, Workshop to spec, Atlas, Data flow in 3D and Build patterns. No cost recorded.' } ] },
  ];
  const appPlace = (a) => (a.id === 'atlas' ? 'This page' : 'Tab in Tracer');
  function renderAppsMap() {
    const box = $('#appsMap'); if (!box) return;
    const T0 = Date.parse('2026-11-08'), T1 = Date.parse('2026-12-23'), at = (d) => ((Date.parse(d) - T0) / (T1 - T0)) * 100 + '%';
    const day = (ts) => new Date(ts).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
    const nice = (d) => +d.slice(8) + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+d.slice(5, 7) - 1];
    const kids = [];
    WHERE.forEach((g) => {
      kids.push(h('h3', null, g.h, h('span', { text: g.sub })));
      g.rows.forEach((r) => {
        const a = APPS.find((x) => x.id === r.id), ses = (a ? a.build : []).map((id) => U.sess[id]).filter(Boolean), cost = ses.reduce((t, x) => t + x.cost, 0), days = [...new Set(ses.map((x) => day(x.first)))], later = r.later || [], last = later[later.length - 1];
        const say = r.say || (ses.length ? ses.length + (ses.length > 1 ? ' sessions' : ' session') + ' on ' + days.map(nice).join(' and ') + ', ' + money(cost) + '. ' : 'No session recorded. ') + (last ? 'Last updated ' + nice(last) + '.' : 'No later work recorded.');
        const line = h('div', { class: 'amap-t', 'aria-hidden': 'true' });
        days.forEach((d) => { const c = ses.filter((x) => day(x.first) === d).reduce((t, x) => t + x.cost, 0), z = Math.max(9, Math.sqrt(c) * 4.6) + 'px'; line.append(h('i', { class: 'ses' + (g.mine ? ' mine' : ''), title: nice(d) + ', ' + money(c), style: { left: at(d), width: z, height: z } })); });
        later.forEach((d) => line.append(h('i', { class: 'upd', title: 'Updated ' + nice(d), style: { left: at(d) } })));
        kids.push(h('div', { class: 'amap-r' }, h('div', null, h('b', { text: a ? a.name : r.name }), h('span', { class: 'small muted', text: r.note })), line, h('p', { text: say })));
      });
    });
    const ticks = ['2026-11-09', '2026-11-20', '2026-12-01', '2026-12-12', '2026-12-21'];
    kids.push(h('div', { class: 'amap-r axis' }, h('span'), h('div', { class: 'amap-x' }, ...ticks.map((d) => h('span', { text: nice(d), style: { left: at(d) } }))), h('span')));
    kids.push(h('div', { class: 'amap-k' }, h('span', null, h('i'), 'Build session, bigger means it cost more'), h('span', null, h('i', { class: 'mine' }), 'The same, on your computer'), h('span', null, h('i', { class: 'upd' }), 'Later update, date only')));
    box.replaceChildren(...kids);
  }
  const CAP_LABEL = { db: 'Shared store', user: 'Viewer identity', sample: 'Ask Claude', downloads: 'Downloads', 'local server': 'Local server' };
  function fact(k, v) { return h('div', null, h('dt', { text: k }), h('dd', { text: v })); }

  // expose a couple of helpers for cross-tab links
  window.__atlas = { openFile, selectSkill, show, mountApp, VIEWS, PATH, STOPS: PSTOPS, get skills() { return DATA.plugin ? DATA.plugin.skills.map((x) => x.name) : []; }, get harnessFiles() { return DATA.harness ? DATA.harness.files : {}; } };
})();
