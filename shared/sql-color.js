/* Tracer: one way to colour SQL everywhere (core).
   The colours are the familiar editor ones (VS Code's light and dark themes): blue keywords, red strings, green comments
   and numbers, brown functions, teal types. A few are a shade deeper so they stay readable on Tracer's cream.
     TLSql.html(text, mark)   escaped HTML; the first place "mark" appears (a string) is wrapped in <mark>
     TLSql.tokens(text)       [{ t: text, k: kind }], for pages that draw on a canvas
     TLSql.color(kind, dark)  the colour of a kind
     TLSql.is(text)           whether the text looks like SQL
   Understands Snowflake and Databricks SQL, dbt's {{ }} and {% %}, and $$ blocks. No DOM beyond one style tag. */
(function (root) {
  'use strict';
  var LIGHT = { k: '#0000FF', f: '#795E26', s: '#A31515', n: '#07704A', c: '#007A00', t: '#1F6B82', j: '#AF00DB', v: '#001080' };
  var DARK = { k: '#569CD6', f: '#DCDCAA', s: '#CE9178', n: '#B5CEA8', c: '#6A9955', t: '#4EC9B0', j: '#C586C0', v: '#9CDCFE' };
  var set = function (s) { var o = Object.create(null); s.split(' ').forEach(function (w) { o[w] = 1; }); return o; };
  var KEY = set('select from where group by order having qualify limit offset with recursive as join left right inner outer full cross lateral natural on using and or not in is null like ilike rlike between exists case when then else end union all intersect except minus distinct top asc desc nulls first last over partition rows range preceding following unbounded current row insert into values update set delete merge matched create replace table tables view views schemas databases materialized dynamic transient temporary temp schema database warehouse role user users group catalog stage pipe stream task alter drop truncate add column rename to if grant grants revoke usage use on future execute call returns language begin commit rollback copy file_format explain show describe true false interval pivot unpivot flatten sample tablesample window primary key foreign references constraint default cluster comment security integration type enabled mcp server specification at before clone share streaming live refresh target_lag any some');
  var TYPE = set('number decimal numeric int integer bigint smallint tinyint float double real varchar char string text boolean bool date datetime time timestamp timestamp_ntz timestamp_ltz timestamp_tz variant object array binary');
  var RE = /(--[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|(\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}|\{#[\s\S]*?#\})|('(?:[^']|'')*'?|\$\$[\s\S]*?(?:\$\$|$))|("[^"\n]*"|`[^`\n]*`)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_$]*)|(\s+)|([\s\S])/g;
  function tokens(text) {
    var out = [], m, prev = ''; text = String(text == null ? '' : text); RE.lastIndex = 0;
    while ((m = RE.exec(text))) {
      var t = m[0], k = '';
      if (m[1]) k = 'c'; else if (m[2]) k = 'j'; else if (m[3]) k = 's'; else if (m[4]) k = 'v'; else if (m[5]) k = 'n';
      else if (m[6]) {
        var w = t.toLowerCase(), open = /^\s*\(/.test(text.slice(RE.lastIndex, RE.lastIndex + 8));
        /* a word after a dot is a column or table name, whatever it is called. "left(", "date(" and "sum(" are functions */
        if (prev === '.') k = ''; else if (open && !/^(in|and|or|not|as|on|using|over|by|with|when|then|else|values|exists|from|where|select|join|partition|table|if|any|all|some|into|set|interval|between|like|union|except|distinct|sample|pivot|unpivot)$/.test(w) && !(TYPE[w] && w !== 'date' && w !== 'time' && w !== 'timestamp')) k = 'f';
        else if (KEY[w]) k = 'k'; else if (TYPE[w]) k = /^(date|time|text|object|string|number)$/.test(w) && !/^(as|::)$/.test(prev) ? '' : 't';
      }
      if (!m[7]) prev = m[6] ? t.toLowerCase() : t === ':' && prev === ':' ? '::' : t;
      out.push({ t: t, k: k });
    }
    return out;
  }
  var esc = function (s) { return s.replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function style() {
    if (!root.document || document.getElementById('tl-sql')) return;
    var rule = function (C) { return Object.keys(C).map(function (k) { return '--sql-' + k + ':' + C[k]; }).join(';'); };
    var s = document.createElement('style'); s.id = 'tl-sql';
    s.textContent = ':root{' + rule(LIGHT) + '}:root[data-theme=dark]{' + rule(DARK) + '}' + Object.keys(LIGHT).map(function (k) { return '.sq-' + k + '{color:var(--sql-' + k + ')}'; }).join('');
    document.head.appendChild(s);
  }
  function html(text, mark) {
    style(); text = String(text == null ? '' : text);
    var a = mark ? text.toLowerCase().indexOf(String(mark).toLowerCase()) : -1, b = a < 0 ? -1 : a + String(mark).length, at = 0, out = '';
    tokens(text).forEach(function (x) {
      var end = at + x.t.length, cuts = [at]; if (a > at && a < end) cuts.push(a); if (b > at && b < end) cuts.push(b); cuts.push(end);
      for (var i = 0; i < cuts.length - 1; i++) {
        if (cuts[i] === a) out += '<mark>';
        var piece = esc(text.slice(cuts[i], cuts[i + 1])); out += x.k ? '<span class="sq-' + x.k + '">' + piece + '</span>' : piece;
        if (cuts[i + 1] === b) out += '</mark>';
      }
      at = end;
    });
    return out;
  }
  root.TLSql = { tokens: tokens, html: html, color: function (k, dark) { return (dark ? DARK : LIGHT)[k] || ''; },
    is: function (t) { return /^\s*(--|\/\*|\{[{%]|select|with|create|grant|copy|merge|insert|alter|update|delete|use|show|call|describe)/i.test(t || '') && /\b(select|from|into|on|to|table|view|server|integration|as)\b/i.test(t); } };
})(typeof window !== 'undefined' ? window : globalThis);
