/* Tracer: the Settings page (core).
   Pigment connection and refresh choices (kept in this browser by shared/reads.js), this copy's checks, what it holds,
   who can see it, its upkeep record, and SETUP.md. Sharing is controlled in claude.ai, and Pigment rights in Pigment. */
(function () {
  'use strict';
  var CFG = window.TracerConfig, C = CFG.config, ROOT = null, results = null, running = false;
  function h(tag, attrs) {
    var e = document.createElement(tag); attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) { if (k === 'text') e.textContent = attrs[k]; else if (k === 'onclick') e.addEventListener('click', attrs[k]); else e.setAttribute(k, attrs[k]); });
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) e.append(arguments[i]);
    return e;
  }
  function use(name) { return window.claude && typeof window.claude.use === 'function' ? window.claude.use(name).catch(function () { return null; }) : Promise.resolve(null); }
  /* a capability can take a minute to answer null, so a check gives up sooner and says so */
  function within(p, ms) { return Promise.race([p, new Promise(function (ok) { setTimeout(function () { ok(undefined); }, ms); })]); }
  var ownModels = function () { return (C.models || []).filter(function (m) { return m && m.id && m.name; }); };
  var EMPTY_ID = /^0{8}-|^<|^$/;

  /* each check resolves to { s: 'ok' | 'fix' | 'info', t: title, d: detail } */
  async function runChecks(push) {
    var inClaude = !!(window.claude && typeof window.claude.use === 'function'), conn = CFG.connector, e = CFG.engagement || {};
    push(inClaude ? { s: 'ok', t: 'Open in claude.ai', d: 'The page can ask for connections.' } : { s: 'fix', t: 'Not open in claude.ai', d: 'Open Tracer from its claude.ai link while signed in. Nothing below that needs a connection can work here.' });
    push(e.client || ownModels().length ? { s: 'ok', t: 'This copy has its settings', d: (e.client || e.name || 'Unnamed') + ', ' + ownModels().length + (ownModels().length === 1 ? ' model listed.' : ' models listed.') }
      : { s: 'fix', t: 'No client is set up yet', d: 'This copy shows only the built-in samples. Open its folder in Claude Code and send “Set up this Tracer copy”.' });

    var R = window.TLReads, mcp = await within(R.ready(), 15000), apps = null;
    if (!mcp) push({ s: 'fix', t: 'Connections are not available', d: inClaude ? 'You may be viewing from outside the owner’s Claude organization, or an admin has “Enable artifact connectors” turned off in Organization settings, Capabilities.' : 'Connections need claude.ai.' });
    else {
      try {
        var r = await R.call('get_applications', {});
        apps = ((r && r.applications) || []).filter(function (a) { return a && a.id; });
        push(apps.length ? { s: 'ok', t: 'Connector “' + conn + '” answers', d: 'Your Pigment login reaches ' + apps.length + (apps.length === 1 ? ' app.' : ' apps.') }
          : { s: 'fix', t: 'Connector “' + conn + '” answers, but lists no apps', d: 'Ask the Pigment admin for “Use AI agents” on the apps you need.' });
      } catch (x) { push({ s: x && x.code === 'turned_off' ? 'info' : 'fix', t: x && x.code === 'turned_off' ? 'Connector “' + conn + '” was not checked' : 'Connector “' + conn + '” did not answer', d: reason(x) }); }
    }
    var ms = ownModels();
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i];
      if (m.pigment !== undefined) {
        if (EMPTY_ID.test(String(m.pigment))) { push({ s: 'fix', t: m.name, d: 'Its application id is still a placeholder in engagement/tracer.config.js.' }); continue; }
        if (!apps) { push({ s: 'info', t: m.name, d: 'Not checked, because the connector did not answer.' }); continue; }
        if (!apps.some(function (a) { return a.id === m.pigment; })) { push({ s: 'fix', t: m.name, d: 'Your Pigment login does not reach this app. Ask its admin for access and “Use AI agents”, or check the id.' }); continue; }
        try {
          var q = await R.call('search_metrics_and_lists', { applicationId: m.pigment, includeSharedBlocks: false, kind: ['Metric'], pageNumber: 1 });
          var n = q && typeof q.totalCount === 'number' ? q.totalCount : null;
          push(n === null ? { s: 'fix', t: m.name, d: 'Pigment answered in a form Tracer does not know. Tell the maintainer.' } : n ? { s: 'ok', t: m.name, d: 'Read live: ' + n + (n === 1 ? ' metric.' : ' metrics.') } : { s: 'fix', t: m.name, d: 'The app opened but shows no metrics to your login.' });
        } catch (x) { push({ s: 'fix', t: m.name, d: reason(x) }); }
      } else {
        var p = m.file || m.drawing;
        if (!p) { push({ s: 'fix', t: m.name, d: 'It has no Pigment id and no file to read from.' }); continue; }
        try { var f = await fetch(CFG.url(p)); if (!f.ok) throw 0; await f.json(); push({ s: 'ok', t: m.name, d: 'Saved in this copy: ' + p }); }
        catch (x) { push({ s: 'fix', t: m.name, d: 'The file ' + p + ' is missing or is not valid JSON.' }); }
      }
    }
    var extra = await Promise.all([within(use('downloads'), 15000), within(use('db'), 15000), within(use('sample'), 15000)]);
    [['Saving files', 'Save buttons work.', 'Save buttons copy the text instead.'], ['Shared notes', 'Notes and ideas can be kept with this copy.', 'Notes stay in this browser only.'], ['Ask Claude', 'Pages can answer questions, on your own Claude usage.', 'Question boxes stay hidden.']].forEach(function (x, k) {
      push(extra[k] ? { s: 'ok', t: x[0], d: x[1] } : { s: 'info', t: x[0] + ': not available here', d: x[2] });
    });
  }
  function reason(x) {
    var c = x && x.code;
    if (c === 'turned_off') return x.message;
    return { server_not_connected: 'claude.ai has no connector with exactly this name for you. Add it under Customize, Connectors, or correct the name in this copy’s settings.',
      needs_reauth: 'Your Pigment sign-in has lapsed. Reconnect it under Customize, Connectors.', selection_required: 'You have more than one connector with this name. Choose one when Claude asks, then run the checks again.',
      not_in_manifest: 'This copy was published without permission to use this connector. Ask Claude Code to publish it again with tools/capabilities.json.',
      consent_required: 'Reload the page and allow Pigment when asked.', approval_required: 'Reload the page and allow Pigment when asked.', denied: 'Reload the page and allow Pigment when asked.',
      rate_limited: 'Pigment is busy. Try again in a minute.', server_unavailable: 'Pigment did not answer. Try again in a minute.' }[c] || ('Pigment refused: ' + String((x && (x.message || x.code)) || 'no reason given').slice(0, 200));
  }

  function paintChecks(box, line, btn) {
    box.replaceChildren.apply(box, (results || []).map(function (r) {
      return h('li', { 'data-state': r.s }, h('span', { class: 'su-st ' + r.s, text: { ok: 'Works', fix: 'Fix', info: 'Note' }[r.s] }), h('div', {}, h('b', { text: r.t }), h('p', { text: r.d })));
    }));
    box.hidden = !(results && results.length);
    var bad = (results || []).filter(function (r) { return r.s === 'fix'; }).length;
    line.textContent = running ? 'Checking…' : !results ? 'Reads only names and counts. claude.ai may ask you to allow Pigment.' : bad ? bad + (bad === 1 ? ' thing to fix.' : ' things to fix.') : 'Everything this copy needs is working for you.';
    btn.disabled = running; btn.textContent = results && !running ? 'Run again' : 'Run the checks';
  }

  function facts() {
    var e = CFG.engagement || {}, ms = ownModels(), live = ms.filter(function (m) { return m.pigment !== undefined; }), kept = ms.filter(function (m) { return m.pigment === undefined; });
    var names = function (l) { return l.map(function (m) { return m.name; }).join(', '); };
    var files = Object.keys(C.data || {}).map(function (k) { return C.data[k]; }).concat(kept.map(function (m) { return m.file || m.drawing; }), ((C.blueline && C.blueline.models) || []).map(function (m) { return m.file; }))
      .filter(function (p, i, a) { return p && a.indexOf(p) === i; });
    var dl = h('dl', { class: 'su-facts' });
    [['Client', e.client || (e.name ? e.name + ' (no client named)' : 'None')],
      ['Models read live', live.length ? names(live) + '. Names and ids are in this copy; blocks, formulas and values are not.' : 'None'],
      ['Models saved in this copy', kept.length ? names(kept) + '. Their blocks and formulas can be read by everyone who can open the page.' : 'None'],
      ['Data files', files.length ? files.join(', ') : 'None beyond the built-in samples'],
      ['Shared notes', 'Ideas, tracker rows and layouts people choose to share are kept in this copy’s database.'],
      ['Personal choices', 'Your menu and drafts stay in your browser, or under your own account.'],
      ['Connector', '“' + CFG.connector + '”, read only']].forEach(function (r) { dl.append(h('dt', { text: r[0] }), h('dd', { text: r[1] })); });
    return dl;
  }
  function who() {
    var rows = [['You, the owner', 'Everything', 'Through your own Pigment login'], ['A colleague you share it with', 'Everything in the list above', 'Through their own Pigment login, so only what Pigment lets them see'],
      ['Someone outside your Claude organization', 'Everything in the list above', 'No. They see samples and saved models only'], ['Anyone you haven’t shared it with', 'Nothing', 'No']];
    var t = h('tbody'); rows.forEach(function (r) { var tr = h('tr'); r.forEach(function (c, i) { tr.append(h(i ? 'td' : 'th', i ? { text: c } : { text: c, scope: 'row' })); }); t.append(tr); });
    var hd = h('tr'); ['Who', 'Can read in this copy', 'Can read live from Pigment'].forEach(function (c) { hd.append(h('th', { text: c, scope: 'col' })); });
    return h('div', { class: 'su-tab' }, h('table', {}, h('thead', {}, hd), t));
  }
  function guide(box) {
    fetch(CFG.url('SETUP.md')).then(function (r) { if (!r.ok) throw 0; return r.text(); }).then(function (md) {
      if (window.marked && window.DOMPurify) box.innerHTML = window.DOMPurify.sanitize(window.marked.parse(md)); else { var p = h('pre', { text: md }); box.replaceChildren(p); }
    }).catch(function () { box.replaceChildren(h('p', { text: 'The setup steps did not load. They are in SETUP.md in this copy’s folder.' })); });
  }

  /* ---------- Pigment connection and refresh ---------- */
  var DAY = 86400000;
  function when(t) { return new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
  function date(iso) { return new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function age(iso) { var d = Math.floor((Date.now() - new Date(iso + 'T12:00:00')) / DAY); return d < 1 ? 'today' : d === 1 ? '1 day ago' : d + ' days ago'; }
  function toggle(id, label, why, on, set, dis) {
    var i = h('input', { type: 'checkbox', id: id }); i.checked = on; i.disabled = !!dis; i.addEventListener('change', function () { set(i.checked); });
    return h('label', { class: 'su-opt' + (dis ? ' off' : ''), for: id }, i, h('span', {}, h('b', { text: label }), h('small', { text: why })));
  }
  function choice(id, label, why, opts, val, set) {
    var s = h('select', { id: id }); opts.forEach(function (o) { var x = h('option', { value: String(o[0]), text: o[1] }); if (o[0] === val) x.selected = true; s.append(x); });
    s.addEventListener('change', function () { set(+s.value); });
    return h('div', { class: 'su-pick' }, h('label', { for: id }, h('b', { text: label }), h('small', { text: why })), s);
  }
  var linked = null;   /* null until known, then whether claude.ai gave this page its connections */
  function status() {
    var R = window.TLReads, p = R.prefs(), last = R.log().filter(function (x) { return x.ok !== null; })[0];
    if (!p.on) return ['off', 'Off', 'You turned live reads off in this browser. Tracer shows samples and saved models only.'];
    if (linked === false) return ['fix', 'Not available here', 'Open Tracer from its claude.ai link while signed in, inside the owner’s Claude organization.'];
    if (last && last.ok) return ['ok', 'Working', 'Last read ' + when(last.at) + '.'];
    if (last) return ['fix', 'Last read failed', reason({ code: last.code })];
    return ['info', linked ? 'Ready' : 'Looking…', linked ? 'Nothing has been read from Pigment since you opened Tracer.' : 'Asking claude.ai for the connection.'];
  }
  function paintConn(box) {
    var R = window.TLReads, p = R.prefs(), st = status(), M = window.TLModels, cur = M && M.current(), fr = M && M.freshness ? M.freshness() : {};
    var keep = document.activeElement && box.contains(document.activeElement) ? document.activeElement.id : '', opened = [].map.call(box.querySelectorAll('details'), function (d) { return d.open; });
    var off = !p.on, G = R.groups;

    var top = h('div', { class: 'su-conn' }, h('span', { class: 'su-st ' + (st[0] === 'off' ? '' : st[0]), text: st[1] }), h('div', {}, h('b', { text: 'Connector “' + R.server + '”, read only' }), h('p', { text: st[2] })));

    var fresh = h('div', { class: 'su-now' });
    if (cur) {
      var own = (C.models || []).filter(function (m) { return m.id === cur.id; })[0] || {};
      var line = fr.live ? 'Live. Read ' + when(fr.readAt) + (fr.checking ? '. Checking now…' : fr.error ? '. The last check failed: ' + fr.error : '.') : own.readOn ? 'A saved copy, read from Pigment on ' + date(own.readOn) + ', ' + age(own.readOn) + '. It does not refresh by itself.' : cur.group === 'sample' ? 'A built-in sample. It is not connected to Pigment.' : 'Opened from a file. It is not connected to Pigment.';
      var stale = !fr.live && own.readOn && p.old && Date.now() - new Date(own.readOn + 'T12:00:00') > p.old * DAY;
      fresh.append(h('div', {}, h('small', { text: 'On screen now' }), h('b', { text: cur.name }), h('p', { class: stale || fr.error ? 'warn' : '', text: line })));
      var acts = h('div', { class: 'su-acts' });
      if (fr.live) {
        var b = h('button', { type: 'button', id: 'suRefresh', class: 'btn primary', text: fr.changes ? 'Show the new version' : fr.checking ? 'Checking…' : 'Refresh now' }); b.disabled = !!fr.checking || off;
        b.addEventListener('click', function () { if (fr.changes) { M.showFresh(); return; } said = ''; M.recheck().then(function (d) { if (d) said = d.n ? '' : 'Nothing has changed in Pigment.'; paintConn(box); }).catch(function () {}); }); acts.append(b);
      }
      acts.append(h('button', { type: 'button', class: 'btn', text: 'Switch model', onclick: function () { M.open(); } })); fresh.append(acts);
      if (said && fr.live && !fr.checking && !fr.error) fresh.append(h('p', { class: 'su-said', text: said }));
    }

    var set = function (k) { return function (v) { R.set(k, v); }; };
    var allow = h('fieldset', { class: 'su-set' }, h('legend', { text: 'What Tracer may read' }),
      toggle('suOn', 'Live reads from Pigment', 'The main switch. Off means nothing is asked of Pigment.', p.on, set('on')),
      toggle('suG1', G.structure.name, G.structure.why, p.structure, set('structure'), off),
      toggle('suG2', G.numbers.name, G.numbers.why, p.numbers, set('numbers'), off),
      toggle('suG3', G.access.name, G.access.why, p.access, set('access'), off));
    var refresh = h('fieldset', { class: 'su-set' }, h('legend', { text: 'When it refreshes' }),
      choice('suCheck', 'Check the live model for changes', 'Runs only while Tracer is in front. It tells you what changed and waits for you to show it.', [[0, 'Only when I ask'], [15, 'Every 15 minutes'], [60, 'Every hour']], p.check, set('check')),
      toggle('suOpen', 'Open on the live model I used last', 'Reads it fresh each time Tracer opens.', p.reopen, set('reopen'), off),
      choice('suOld', 'Flag a saved copy as old after', 'Shown here and on Home.', [[7, '7 days'], [14, '14 days'], [30, '30 days'], [0, 'Never']], p.old, set('old')));

    var log = R.log(), ul = h('ul', { class: 'su-log' });
    log.slice(0, 25).forEach(function (x) { ul.append(h('li', {}, h('span', { text: when(x.at) }), h('b', { text: x.what }), h('span', { class: x.ok === false ? 'bad' : '', text: x.ok === null ? 'Waiting' : x.ok ? 'Answered in ' + (x.ms / 1000).toFixed(1) + ' s' : 'Refused' }))); });
    var logBox = h('details', {}, h('summary', { text: 'What was read since you opened Tracer (' + log.length + ')' }), log.length ? ul : h('p', { text: 'Nothing yet.' }));
    var tb = h('tbody'); Object.keys(R.tools).forEach(function (t) { var g = R.tools[t][0]; tb.append(h('tr', {}, h('th', { scope: 'row', text: R.tools[t][1] }), h('td', { text: G[g].name }), h('td', { text: R.allowed(t) ? 'On' : 'Off' }))); });
    var toolBox = h('details', {}, h('summary', { text: 'Every request Tracer can make (' + Object.keys(R.tools).length + ')' }), h('p', { text: 'All of them read. None can change, run or delete anything in Pigment.' }),
      h('div', { class: 'su-tab' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: 'Reads' }), h('th', { scope: 'col', text: 'Setting' }), h('th', { scope: 'col', text: 'Now' }))), tb)));
    var changeBox = h('details', {}, h('summary', { text: 'Use a different Pigment workspace' }), h('p', { text: 'The connector’s name is fixed when this copy is published, so it can’t be changed on this page. Ask Claude Code in this copy’s folder: “Change the Pigment connector to <name>, then publish.” To sign in as someone else, reconnect Pigment in claude.ai under Customize, Connectors.' }));

    box.replaceChildren(top, fresh, h('div', { class: 'su-two' }, allow, refresh), h('p', { class: 'su-fine', text: 'These choices are yours and stay in this browser. What Tracer reads is shown and then forgotten when you close the page.' }), h('div', { class: 'su-more' }, logBox, toolBox, changeBox));
    [].forEach.call(box.querySelectorAll('details'), function (d, i) { d.open = !!opened[i]; });
    if (keep) { var k = document.getElementById(keep); if (k) k.focus(); }
  }
  var said = '';

  /* ---------- upkeep: the record tools/check_tracer.cjs leaves in data/health.json ---------- */
  function paintUpkeep(box) {
    fetch(CFG.url('data/health.json'), { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
      if (!d || !d.checked) throw 0;
      var bad = (d.failures || []).length, late = Date.now() - new Date(d.checked + 'T12:00:00') > 21 * DAY;
      box.replaceChildren(h('div', { class: 'su-conn' }, h('span', { class: 'su-st ' + (bad ? 'fix' : late ? 'info' : 'ok'), text: bad ? bad + ' to fix' : late ? 'Due' : 'Passed' }),
        h('div', {}, h('b', { text: 'Last checked ' + date(d.checked) }), h('p', { text: d.pages + ' pages opened at ' + (d.sizes || []).join(' and ') + ' size. ' + (bad ? 'Problems on: ' + d.failures.map(function (f) { return f.view; }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(', ') + '.' : 'Every page opened, with no script errors and nothing wider than the screen.') }))),
        (d.tests || []).length ? h('ul', { class: 'su-log' }) : null);
      var ul = box.querySelector('.su-log'); (d.tests || []).forEach(function (t) { ul.append(h('li', {}, h('b', { text: t.name }), h('span', { text: t.what || '' }), h('span', { class: t.ok ? '' : 'bad', text: t.ok ? 'Passed' : 'Failed' }))); });
    }).catch(function () { box.replaceChildren(h('div', { class: 'su-conn' }, h('span', { class: 'su-st', text: 'No record' }), h('div', {}, h('b', { text: 'This copy has not been checked yet' }), h('p', { text: 'Ask Claude Code in its folder to run the health check before you publish.' })))); });
  }

  function render(page) {
    if (!page || ROOT) return; ROOT = page;
    var box = h('ul', { class: 'su-list', 'aria-live': 'polite' }), line = h('span'), btn = h('button', { type: 'button', class: 'btn primary', id: 'suRun' });
    btn.addEventListener('click', async function () {
      if (running) return; running = true; results = []; paintChecks(box, line, btn);
      try { await runChecks(function (r) { results.push(r); paintChecks(box, line, btn); }); } catch (x) { results.push({ s: 'fix', t: 'The checks stopped early', d: String((x && x.message) || x) }); }
      running = false; paintChecks(box, line, btn);
    });
    var conn = h('div', { class: 'su-box' }), up = h('div', { class: 'su-box' });
    var again = function () { if (!page.closest('[hidden]')) paintConn(conn); };
    window.TLReads.onChange(again); if (window.TLModels) { window.TLModels.onChange(again); window.TLModels.onFresh(again); window.TLModels.ready.then(again); }
    new MutationObserver(again).observe(page.parentElement, { attributes: true, attributeFilter: ['hidden'] });
    within(window.TLReads.ready(), 15000).then(function (m) { linked = !!m; again(); });
    var g = h('div', { class: 'su-guide' }, h('p', { text: 'Loading the steps…' }));
    page.replaceChildren(h('div', { class: 'su' },
      h('header', {}, h('h1', { text: 'Settings' }), h('p', { class: 'lead', text: 'How this copy connects to Pigment, what it holds, who can read it, and when it was last checked. Tracer only reads Pigment.' })),
      h('section', {}, h('h2', { text: 'Pigment connection and refresh' }), conn),
      h('section', {}, h('h2', { text: 'Check this copy' }), h('p', { text: 'Every person runs this once, because each one uses their own Pigment login.' }), h('div', { class: 'su-row' }, btn, line), box),
      h('section', {}, h('h2', { text: 'What this copy holds' }), h('p', { text: 'Read this before you share. Sharing the page shares all of it, even with people who have no Pigment access.' }), facts()),
      h('section', {}, h('h2', { text: 'Who can see it' }), h('p', { text: 'You decide with the Share button in claude.ai. Tracer can’t change or list who has access.' }), who()),
      h('section', {}, h('h2', { text: 'Upkeep' }), h('p', { text: 'A test can open every page at phone and desktop size. This is its latest result for this copy.' }), up),
      h('section', {}, h('h2', { text: 'Set up a copy for a client' }), h('p', { text: 'The same steps ship with every copy as SETUP.md.' }), g)));
    paintConn(conn); paintUpkeep(up); paintChecks(box, line, btn); guide(g);
  }
  window.TracerSetup = { render: render };
  var o = document.getElementById('openSetup'); if (o) o.addEventListener('click', function () { if (window.__atlas) window.__atlas.show('setup'); else location.hash = '#setup'; });
})();
