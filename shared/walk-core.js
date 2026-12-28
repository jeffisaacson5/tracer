/* Tracer walk: follow one number through a sequence of steps.
   Shared by Blockflow ("Follow one number") and Formula Lens ("Walk it").

   The inside of each sheet is drawn the way Pigment draws it: the formula bar uses Pigment's formula-editor
   colours (references dark blue with their block icon right against the name, modifiers blue, functions purple,
   separators dark red, operators red, literals bright red), with an fx column and line numbers; the grid is a
   Pigment grid (white cells on hairlines, grey header row, blue selection). Around it, three things explain:
   - the block shape morphs from the last step to this one (rows merge, dimensions peel off as layers,
     filtered cells turn to ghosts), with the modifier that did it;
   - cells that absorb others say so (Σ 3 cells), cells that drop out say so;
   - before a step, the cells about to feed the followed number light up; after it, "How this cell was made" adds them up
     on paper, from the cells themselves (hover or tap any cell to see its own sum);
   - "Guess first" asks what the next step will do before it plays, and marks the answer from the computed grid;
   - the tie-out counts up, stamps "before = after" and keeps a bar per step so a flat line means nothing was lost.
   Motion only where something changes; prefers-reduced-motion turns it off. No network, no libraries, and no
   storage beyond a "seen" flag (none at all for ephemeral walks).

   TLWalk.create({
     title, sub, storeKey, ephemeral,
     steps: [{ id, block: {name, type, id?}, dims: 'Employee × Month', formula, mod (substring of formula to mark),
               say (one or two sentences), align: [{from, to, how}] (dimension line-up),
               view(state) -> { rowHead, colHead, rows:[{key,label,sub,hero,from}], cols:[{key,label}],
                                cells:[{key,r,c,v,text,hero,from:[oldKeys],blank,note}], total, tie:{from, fromLabel, lines:[[label, delta]]},
                                shape:[rows, cols, layers?], heroWho, heroVal } }],
     heroes, hero, controls, onMap, mapLabel, note, onClose,
     actions: [{ label, title, onClick }]   extra buttons in the top bar,
     refKind(name) -> 'metric' | 'dimension' | 'list' | 'table' | null   (which Pigment icon a reference gets)
   }) -> { open(i), close(), go(i), seen(), destroy(), el, state }
*/
(function () {
  'use strict';
  var RM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function h(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function fmt(v, o) {
    if (v == null || v === '') return '';
    if (typeof v !== 'number') return String(v);
    o = o || {};
    if (o.scale) v = v / o.scale;
    var a = Math.abs(v), s = a.toLocaleString('en-US', { maximumFractionDigits: o.dp == null ? 0 : o.dp, minimumFractionDigits: o.dp || 0 });
    return (v < 0 ? '−' : '') + (o.pre || '') + s + (o.suf || '');
  }
  var TYPE = { metric: ['Metric', 'metric'], dimension: ['Dimension list', 'dimension'], transaction: ['Transaction list', 'list'], table: ['Table', 'table'],
    board: ['Board', null], source: ['Source system', null], wtable: ['Warehouse table', null], formula: ['Formula step', 'metric'] };

  /* Pigment's block icons, as in its block list */
  var ICON = {
    metric: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M13 1a2 2 0 0 1 2 2v2H5v10H3a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2h10Z" fill="#E8CAFF"/><path d="M7 7v8h6a2 2 0 0 0 2-2V7H7Z" fill="#9207FF"/></svg>',
    dimension: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M1 9h14v4a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V9Z" fill="#C3E4FF"/><path d="M1 3a2 2 0 0 1 2-2h4v6H1V3ZM9 1h4a2 2 0 0 1 2 2v4H9V1Z" fill="#0094FF"/></svg>',
    list: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M1 3a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4H1V3Z" fill="#15B891"/><path d="M1 9h14v4a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V9Z" fill="#B8E8DC"/></svg>',
    table: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M15 13a2 2 0 0 1-2 2H7V9h8v4Z" fill="#F01C80"/><path d="M3 15a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2h2v14H3ZM15 7H7V1h6a2 2 0 0 1 2 2v4H7V1Z" fill="#FBC4DE"/></svg>'
  };
  var MODS = /^(BY|ADD|REMOVE|FILTER|SELECT|EXCLUDE|KEEP|TOPARENTLIST|TOSUBSET|SUM|AVG|MIN|MAX|COUNT|COUNTALL|COUNTUNIQUE|COUNTBLANK|FIRST|LAST|FIRSTNONBLANK|LASTNONBLANK|CONSTANT|SPLIT|ANY|ALL|MEDIAN|ON|RANK|TEXTLIST)$/;

  /* Pigment formula colouring. Returns one HTML string per line; `mod` (a substring) is marked. */
  function pfx(src, mod, refKind) {
    var a = src.indexOf(mod), parts = mod && a >= 0 ? [[src.slice(0, a), 0], [mod, 1], [src.slice(a + mod.length), 0]] : [[src, 0]];
    var out = '';
    parts.forEach(function (p) {
      var f = p[0], re = /\/\/[^\n]*|'[^'\n]*'|"[^"\n]*"|->|[A-Za-z_]\w*|\d+(?:\.\d+)?|\n|[ \t]+|[\s\S]/g, m, html = '';
      while ((m = re.exec(f))) {
        var w = m[0], cls = '', pre = '';
        if (w === '\n') { html += '\n'; continue; }
        if (w.indexOf('//') === 0) cls = 'c';
        else if (w[0] === "'") {
          cls = 'r';
          var before = f.slice(0, m.index).replace(/[ \t]+$/, ''), after = f.slice(re.lastIndex).replace(/^[ \t]+/, '');
          if (before.slice(-1) !== '.') { /* a block, not a property: give it its Pigment icon, right against the name */
            var nm = w.slice(1, -1), k = refKind ? refKind(nm) : null;
            if (!k) k = after[0] === '.' ? 'dimension' : 'metric';
            if (ICON[k]) pre = '<span class="pi">' + ICON[k] + '</span>';
          }
        }
        else if (w[0] === '"') cls = 's';
        else if (w === '->') cls = '';
        else if (/^\d/.test(w)) cls = 's';
        else if (/^[A-Za-z_]/.test(w)) {
          var nx = f.slice(re.lastIndex).replace(/^[ \t]+/, '')[0];
          cls = MODS.test(w) ? 'k' : (w === 'TRUE' || w === 'FALSE' || w === 'BLANK') ? 's' : (w === 'AND' || w === 'OR' || w === 'NOT') ? 'o' : nx === '(' ? 'tlw-fnc' : 'r';
          if (cls === 'r' && f.slice(0, m.index).replace(/[ \t]+$/, '').slice(-1) !== '.' && nx === '.' && ICON.dimension) pre = '<span class="pi">' + ICON.dimension + '</span>';
        }
        else if (w === ':' || w === ',' || w === ';') cls = 'p';
        else if (w === '.') cls = 'r';
        else if (/^[+\-*/<>=&^]$/.test(w)) cls = 'o';
        html += pre + (cls ? '<span class="' + cls + '">' + esc(w) + '</span>' : esc(w));
      }
      out += p[1] ? html.split('\n').map(function (l) { return l ? '<mark>' + l + '</mark>' : l; }).join('\n') : html;
    });
    return out.split('\n');
  }

  var MONO = '"Roboto Mono",ui-monospace,"SF Mono",Menlo,monospace';
  var CSS = '\
.tlw{position:fixed;inset:0;z-index:200;background:#F0EBE1;color:#1F1E1D;font:14.5px/1.5 Inter,-apple-system,"Segoe UI",system-ui,sans-serif;display:flex;flex-direction:column;-webkit-font-smoothing:antialiased}\
.tlw *{box-sizing:border-box;min-width:0}\
.tlw button{font:inherit;color:inherit;cursor:pointer}\
.tlw-top{display:flex;align-items:center;gap:10px;padding:12px 20px;background:#FBF8F3;border-bottom:1px solid #DCD4C5}\
.tlw-top h2{margin:0;font-size:19px;font-weight:750;letter-spacing:-.02em;line-height:1.15}\
.tlw-top p{margin:0;color:#655F55;font-size:13px}\
.tlw-top .sp{flex:1}\
.tlw-btn{border:1px solid #DCD4C5;background:#FDFBF7;border-radius:9px;padding:0 12px;height:36px;font-weight:550;font-size:13.5px;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}\
.tlw-btn:hover{border-color:#B04F2B;color:#8F3F22}\
.tlw-btn.pri{background:#B04F2B;border-color:#B04F2B;color:#FFFDF9}\
.tlw-btn.pri:hover{background:#8F3F22;color:#FFFDF9}\
.tlw-btn svg{width:15px;height:15px}\
.tlw-btn:focus-visible,.tlw-rail button:focus-visible,.tlw-cell:focus-visible,.tlw-shape:focus-visible{outline:2px solid #0355F3;outline-offset:2px}\
.tlw-rail{display:flex;gap:6px;padding:10px 20px;overflow-x:auto;background:#FBF8F3;border-bottom:1px solid #E9E2D6;scrollbar-width:thin}\
.tlw-rail button{flex:none;display:flex;align-items:center;gap:7px;border:1px solid #E9E2D6;background:#FDFBF7;border-radius:99px;padding:4px 11px 4px 5px;font-size:12.5px;color:#3D3A35}\
.tlw-rail button i{width:20px;height:20px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-size:11px;font-weight:700;background:#E8E1D4;color:#655F55}\
.tlw-rail button.past i{background:#F2DDD0;color:#8F3F22}\
.tlw-rail button[aria-current=step]{border-color:#B04F2B;background:#F2DDD0;color:#8F3F22;font-weight:650}\
.tlw-rail button[aria-current=step] i{background:#B04F2B;color:#fff}\
.tlw-body{flex:1;overflow:auto;padding:18px 20px 28px;display:grid;grid-template-columns:minmax(0,1fr) minmax(300px,380px);gap:18px;align-items:start;grid-auto-rows:max-content;align-content:start}\
.tlw-sheet{background:#FDFBF7;border:1px solid #DCD4C5;border-radius:16px;box-shadow:0 1px 2px rgba(31,30,29,.06),0 10px 30px -16px rgba(61,48,32,.28);overflow:hidden;position:relative}\
.tlw-head{position:relative;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 16px;padding:16px 18px 12px;align-items:start}\
.tlw-kind{display:flex;align-items:center;gap:6px;font-size:11.5px;font-weight:650;color:#5A657A;letter-spacing:.02em}\
.tlw-name{display:flex;align-items:center;gap:8px;font-size:21px;font-weight:700;letter-spacing:-.015em;line-height:1.2;color:#020D23;overflow-wrap:anywhere}\
.tlw-name .pi{width:20px;height:20px;flex:none;display:inline-flex}.tlw-name .pi svg{width:20px;height:20px}\
.tlw-dims{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}\
.tlw-chip{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 8px 0 5px;border-radius:4px;background:#F7F7F8;border:1px solid #E8EAED;color:#020D23;font-size:12px;font-weight:500;white-space:nowrap;transition:background .4s,border-color .4s,opacity .4s}\
.tlw-chip svg{width:12px;height:12px;flex:none}\
.tlw-chip.new{background:#F0F5FF;border-color:#95B9FF;color:#0038A4}\
.tlw-chip.gone{opacity:.55;text-decoration:line-through;background:#fff}\
.tlw-chip.txt{padding:0 8px;color:#5A657A}\
.tlw-shape{grid-row:1/span 3;grid-column:2;align-self:start;display:flex;flex-direction:column;align-items:center;gap:2px;background:none;border:0;padding:0;cursor:pointer;border-radius:10px}\
.tlw-shape svg{display:block;width:210px;height:132px;overflow:visible}\
.tlw-shape .tlw-cap{font-size:11.5px;color:#5A657A;font-variant-numeric:tabular-nums;white-space:nowrap}\
.tlw-shape .tlw-cap b{color:#020D23;font-weight:650}\
.tlw-shape .op{font:500 11.5px/1 ' + MONO + ';color:#0355F3;background:rgba(3,85,243,.08);border-radius:99px;padding:4px 9px;white-space:nowrap;max-width:210px;overflow:hidden;text-overflow:ellipsis}\
.tlw-shape .op:empty{display:none}\
.tlw-shape .re{font-size:11px;color:#949FB2}\
.tlw-cb{transition:transform .9s cubic-bezier(.2,.7,.2,1),opacity .6s ease}\
.tlw-cb path{transition:fill .5s,stroke .5s,fill-opacity .5s}\
.tlw-fx{position:relative;margin:2px 18px 0;display:grid;grid-template-columns:26px minmax(0,1fr);background:#F7F7F8;border:1px solid rgba(2,13,35,.08);border-radius:6px;overflow:hidden}\
.tlw-fx .fi{font:italic 500 14px/20px Georgia,serif;color:#5A657A;text-align:center;padding-top:7px}\
.tlw-fx .fb{background:#fff;padding:7px 0;overflow-x:auto}\
.tlw-fx .tlw-ln{display:grid;grid-template-columns:28px minmax(0,1fr);gap:10px;font:400 12px/16px ' + MONO + ';color:#020D23;padding:1px 0}\
.tlw-fx .no{font:400 12px/16px ' + MONO + ';color:#949FB2;text-align:right;user-select:none;font-variant-numeric:tabular-nums}\
.tlw-fx .code{white-space:pre-wrap;overflow-wrap:anywhere;padding-right:12px}\
.tlw-fx .r{color:#0038A4}.tlw-fx .k{color:#0B8A0B}.tlw-fx .tlw-fnc{color:#0B8A0B}.tlw-fx .p{color:#740C19}.tlw-fx .o{color:#D02B41}.tlw-fx .s{color:#FF344F}.tlw-fx .c{color:#020D23}\
.tlw-fx .pi{display:inline-flex;width:12px;height:12px;vertical-align:-2px;margin-right:1px}.tlw-fx .pi svg{width:12px;height:12px}\
.tlw-fx mark{background:#FFF4D6;color:inherit;border-radius:2px;box-shadow:inset 0 -2px 0 #F5B700;animation:tlwMark 1.1s ease}\
@keyframes tlwMark{0%{background:#FFE08A}100%{background:#FFF4D6}}\
.tlw-say{position:relative;margin:12px 18px 0;font-size:14.5px;color:#3D3A35;max-width:78ch}\
.tlw-say b{color:#1F1E1D}\
.tlw-say code{font:12.5px ' + MONO + ';color:#0038A4;background:#F7F7F8;border-radius:4px;padding:0 4px}\
.tlw-ctl{position:relative;margin:10px 18px 0;display:flex;flex-wrap:wrap;gap:8px;align-items:center}\
.tlw-ctl .tlw-lbl{font-size:12.5px;color:#655F55;font-weight:600}\
.tlw-seg{display:inline-flex;background:#E8E1D4;border-radius:9px;padding:2px;gap:2px}\
.tlw-seg button{border:0;background:transparent;border-radius:7px;padding:5px 10px;font-size:12.5px;color:#655F55;min-height:30px}\
.tlw-seg button[aria-pressed=true]{background:#FDFBF7;color:#1F1E1D;font-weight:650;box-shadow:0 1px 2px rgba(0,0,0,.08)}\
.tlw-view{position:relative;margin:14px 18px 0;background:#fff;border:1px solid rgba(2,13,35,.08);border-radius:8px;overflow:hidden;box-shadow:0 1px 2px rgba(2,13,35,.04)}\
.tlw-vbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 12px;border-bottom:1px solid rgba(2,13,35,.08);font-size:12px;color:#5A657A}\
.tlw-vbar .vn{display:inline-flex;align-items:center;gap:5px;font-weight:600;color:#020D23;font-size:13px;margin-right:6px}\
.tlw-vbar .vn svg{width:14px;height:14px}\
.tlw-vbar .tlw-pv{display:inline-flex;align-items:center;gap:5px}\
.tlw-scroll{position:relative;overflow-x:auto}\
.tlw-table{position:relative;transition:height .55s cubic-bezier(.2,.7,.2,1)}\
.tlw-cell,.tlw-rh,.tlw-ch,.tlw-corner{position:absolute;left:0;top:0;transition:transform .7s cubic-bezier(.2,.7,.2,1),opacity .45s ease,width .7s cubic-bezier(.2,.7,.2,1),height .7s cubic-bezier(.2,.7,.2,1),background-color .35s,color .35s,box-shadow .35s;will-change:transform}\
.tlw-cell{display:flex;align-items:center;justify-content:flex-end;padding:0 10px;font:400 13px/1 Inter,system-ui,sans-serif;font-variant-numeric:tabular-nums;background:#fff;box-shadow:inset -1px -1px 0 #E8EAED;color:#020D23;white-space:nowrap;overflow:hidden}\
.tlw-cell.txt{justify-content:flex-start}\
.tlw-cell.blank{color:#949FB2}\
.tlw-cell.bool{justify-content:center}\
.tlw-cell.herorow{background:#F7FAFF}\
.tlw-cell.hero{background:#F0F5FF;box-shadow:inset 0 0 0 2px #0355F3;color:#0038A4;font-weight:650;z-index:2}\
.tlw-cell.flash{animation:tlwFlash 1s ease}\
.tlw-cell.moving{z-index:3;box-shadow:inset 0 0 0 1px #95B9FF,0 6px 14px -6px rgba(3,85,243,.45)}\
@keyframes tlwFlash{0%{background:#DCE8FF}100%{}}\
.tlw-rh{display:flex;flex-direction:column;justify-content:center;padding:0 10px;font-size:13px;font-weight:500;color:#020D23;line-height:1.15;white-space:nowrap;overflow:hidden;background:#fff;box-shadow:inset -1px -1px 0 #E8EAED}\
.tlw-rh small{font-weight:400;font-size:11px;color:#5A657A;overflow:hidden;text-overflow:ellipsis}\
.tlw-rh.hero{color:#0038A4;font-weight:650;background:#F7FAFF;box-shadow:inset 3px 0 0 #0355F3,inset -1px -1px 0 #E8EAED}\
.tlw-rh button{all:unset;cursor:pointer;display:block;overflow:hidden;text-overflow:ellipsis}\
.tlw-rh button:hover{text-decoration:underline;text-underline-offset:3px}\
.tlw-ch,.tlw-corner{display:flex;align-items:center;justify-content:flex-end;padding:0 10px;font-size:12px;font-weight:500;color:#5A657A;white-space:nowrap;background:#F7F7F8;box-shadow:inset -1px -1px 0 #E8EAED;overflow:hidden}\
.tlw-corner{justify-content:flex-start;gap:5px;color:#020D23;font-weight:600}\
.tlw-corner svg{width:12px;height:12px;flex:none}\
.tlw-badge{position:absolute;left:0;top:0;z-index:5;pointer-events:none;font:600 10.5px/1 Inter,system-ui,sans-serif;color:#fff;background:#0355F3;border-radius:99px;padding:3px 7px;white-space:nowrap;box-shadow:0 2px 6px rgba(3,85,243,.35);opacity:0;transition:opacity .35s,transform .35s}\
.tlw-badge.out{background:#5A657A;box-shadow:none}\
.tlw-badge.tlw-on{opacity:1}\
.tlw-total{position:relative;margin:14px 18px 16px;padding:12px 14px;border-radius:12px;background:#1F1E1D;color:#FBF8F3;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 14px;align-items:center}\
.tlw-total .tlw-lbl{font-size:12.5px;color:#C9C1B3}\
.tlw-total .num{font:700 21px/1 ' + MONO + ';font-variant-numeric:tabular-nums;text-align:right}\
.tlw-eq{grid-column:1/-1;display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:12.5px;color:#C9C1B3;border-top:1px solid rgba(255,255,255,.12);padding-top:8px}\
.tlw-eq b{font:600 13px ' + MONO + ';color:#FBF8F3;font-variant-numeric:tabular-nums}\
.tlw-eq .sym{font:700 15px ' + MONO + ';color:#9DD3A8}\
.tlw-eq .sym.bad{color:#F2A49B}\
.tlw-stamp{margin-left:auto;display:inline-flex;align-items:center;gap:5px;font-weight:700;font-size:12px;border-radius:99px;padding:3px 10px;background:#2F6B3F;color:#fff;transform-origin:center}\
.tlw-stamp.bad{background:#A8322B}\
.tlw-stamp.go{animation:tlwStamp .55s cubic-bezier(.2,1.6,.4,1) 1.25s both}\
@keyframes tlwStamp{0%{transform:scale(2.1) rotate(-8deg);opacity:0}100%{transform:none;opacity:1}}\
.tlw-why{grid-column:1/-1;font-size:12px;color:#C9C1B3}\
.tlw-why span{display:inline-block;margin-right:12px}\
.tlw-side{display:flex;flex-direction:column;gap:14px}\
.tlw-card{background:#FDFBF7;border:1px solid #DCD4C5;border-radius:14px;padding:14px 16px}\
.tlw-card h3{margin:0 0 8px;font-size:15px;font-weight:750;letter-spacing:-.01em;display:flex;align-items:baseline;gap:8px}\
.tlw-card h3 small{margin-left:auto;font-size:12px;font-weight:600;color:#2F6B3F}\
.tlw-hero{display:flex;flex-direction:column;gap:2px}\
.tlw-hero .who{font-size:13px;color:#655F55}\
.tlw-hero .v{font:700 26px/1.1 ' + MONO + ';color:#0355F3;font-variant-numeric:tabular-nums}\
.tlw-hero .trail{display:flex;flex-wrap:wrap;gap:4px 6px;margin-top:6px;font:12px/1.4 ' + MONO + ';color:#655F55}\
.tlw-hero .trail span{background:#F3EEE5;border-radius:6px;padding:1px 6px}\
.tlw-hero .trail span.cur{background:#F0F5FF;color:#0038A4;font-weight:700}\
.tlw-hero select{margin-top:8px;font:inherit;font-size:14px;border:1px solid #DCD4C5;background:#fff;border-radius:8px;padding:6px 8px;min-height:36px}\
.tlw-align{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:6px 8px;align-items:center;font-size:12.5px}\
.tlw-align .d{display:flex;align-items:center;justify-content:center;gap:4px;border-radius:4px;padding:3px 8px;background:#F7F7F8;border:1px solid #E8EAED;color:#020D23;font-weight:500;text-align:center;overflow-wrap:anywhere}\
.tlw-align .d svg{width:12px;height:12px;flex:none}\
.tlw-align .d.gone{background:#fff;color:#949FB2;text-decoration:line-through}\
.tlw-align .d.new{background:#F0F5FF;border-color:#95B9FF;color:#0038A4}\
.tlw-align .how{grid-column:1/-1;margin:-2px 0 4px;font-size:11.5px;color:#655F55;text-align:center;font-family:' + MONO + '}\
.tlw-align > svg{width:22px;height:12px;color:#949FB2}\
.tlw-ledger{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}\
.tlw-ledger li{display:grid;grid-template-columns:22px minmax(0,1fr) auto;gap:2px 8px;padding:7px 0;border-top:1px solid #E9E2D6;font-size:13px;align-items:baseline}\
.tlw-ledger li:first-child{border-top:0}\
.tlw-ledger li.fut{opacity:.38}\
.tlw-ledger li.cur{background:#F7FAFF;margin:0 -16px;padding:7px 16px}\
.tlw-ledger .tlw-n{font-size:11px;font-weight:700;color:#857E72}\
.tlw-ledger .tlw-nm{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\
.tlw-ledger .tlw-tv{font:600 12.5px/1.3 ' + MONO + ';font-variant-numeric:tabular-nums;text-align:right}\
.tlw-ledger .ok{color:#2F6B3F;font-weight:700}\
.tlw-ledger .bad{color:#A8322B;font-weight:700}\
.tlw-lbar{grid-column:2/-1;height:5px;border-radius:3px;background:#EEE8DD;overflow:hidden;margin-top:3px}\
.tlw-lbar i{display:block;height:100%;border-radius:3px;background:#C9C1B3;transition:width .8s cubic-bezier(.2,.7,.2,1)}\
.tlw-lbar i.ok{background:#5FA777}.tlw-lbar i.bad{background:#D97757}.tlw-lbar i.cur{background:#0355F3}\
.tlw-bridge{grid-column:2/-1;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:1px 10px;font-size:12px;color:#655F55;margin-top:4px}\
.tlw-bridge span:nth-child(even){font-family:' + MONO + ';text-align:right;font-variant-numeric:tabular-nums}\
.tlw-bridge .eq{border-top:1px solid #DCD4C5;color:#1F1E1D;font-weight:650;padding-top:2px}\
.tlw-foot{display:flex;align-items:center;gap:8px;padding:10px 20px;background:#FBF8F3;border-top:1px solid #DCD4C5}\
.tlw-foot .count{font-size:13px;color:#655F55;font-variant-numeric:tabular-nums}\
.tlw-prog{flex:1;display:flex;gap:3px;max-width:420px}\
.tlw-prog i{flex:1;height:4px;border-radius:2px;background:#DCD4C5;transition:background .3s}\
.tlw-prog i.tlw-on{background:#B04F2B}\
.tlw-note{font-size:11.5px;color:#857E72;margin:0}\
\
.tlw-watch{position:relative;margin:8px 18px 0;font-size:13px;color:#655F55;max-width:78ch;display:flex;gap:7px;align-items:baseline}\
.tlw-watch b{flex:none;color:#8A5600;font-weight:650}\
.tlw-facts{margin-left:auto;font-variant-numeric:tabular-nums}\
.tlw-facts b{color:#020D23;font-weight:600}\
.tlw-cell.pre{background:#DCE8FF;box-shadow:inset 0 0 0 2px #0355F3;color:#0038A4;z-index:3;transition:background-color .2s,box-shadow .2s}\
.tlw-cell.peek{box-shadow:inset 0 0 0 2px #5A657A;z-index:2}\
.tlw-math .mt{display:grid;grid-template-columns:22px minmax(0,1fr) auto;font-size:13px;align-items:baseline}\
.tlw-math .mr{display:contents}\
.tlw-math .mr>*{padding:3px 0}\
.tlw-math .op{padding-right:6px;font:600 13px ' + MONO + ';color:#857E72;text-align:center}\
.tlw-math .wh{color:#3D3A35;overflow-wrap:anywhere}\
.tlw-math .wh small{color:#857E72;font-size:11.5px}\
.tlw-math .nu{font:500 13px ' + MONO + ';text-align:right;font-variant-numeric:tabular-nums}\
.tlw-math .res>*{border-top:1.5px solid #1F1E1D;margin-top:3px;padding-top:6px;font-weight:700}\
.tlw-math .res .nu{color:#0355F3}\
.tlw-math .mn{margin:8px 0 0;font-size:12.5px;color:#655F55}\
.tlw-math.go .mr>*{animation:tlwRow .45s cubic-bezier(.2,.7,.2,1) both;animation-delay:calc(.75s + var(--k)*.13s)}\
@keyframes tlwRow{0%{opacity:0;transform:translateX(-14px)}100%{opacity:1;transform:none}}\
.tlw-ask1{position:absolute;left:50%;bottom:74px;transform:translateX(-50%);z-index:20;width:min(560px,calc(100% - 24px));background:#FDFBF7;border:1px solid #B04F2B;border-radius:14px;padding:14px 16px;box-shadow:0 18px 50px -18px rgba(61,48,32,.55);animation:tlwUp .3s cubic-bezier(.2,.7,.2,1)}\
@keyframes tlwUp{0%{opacity:0;transform:translate(-50%,14px)}100%{opacity:1;transform:translate(-50%,0)}}\
.tlw-ask1 p{margin:0 0 10px;font-size:15px;font-weight:650}\
.tlw-ask1 div{display:flex;flex-wrap:wrap;gap:8px}\
.tlw-ask1 .skip{border-color:transparent;background:none;color:#655F55;margin-left:auto}\
.tlw-verdict{display:block;margin-bottom:6px;font-weight:650;color:#2F6B3F}\
.tlw-verdict.no{color:#8A5600}\
.tlw-btn[aria-pressed=true]{background:#1F1E1D;border-color:#1F1E1D;color:#FFFDF9}\
.tlw-prog i.run{background:linear-gradient(#B04F2B,#B04F2B) no-repeat 0/0 100% #DCD4C5;animation:tlwRun var(--dur,5s) linear forwards}\
@keyframes tlwRun{to{background-size:100% 100%}}\
@media (max-width:900px){.tlw-body{grid-template-columns:minmax(0,1fr)}}\
@media (max-width:600px){.tlw-top{padding:10px 12px;flex-wrap:wrap}.tlw-top p{display:none}.tlw-rail,.tlw-foot{padding-left:12px;padding-right:12px}.tlw-body{padding:12px 10px 20px}.tlw-head{padding:12px 12px 8px;grid-template-columns:minmax(0,1fr)}.tlw-shape{grid-row:auto;grid-column:1;flex-direction:row;flex-wrap:wrap;justify-content:flex-start;gap:4px 10px}.tlw-shape svg{width:150px;height:94px}.tlw-fx,.tlw-say,.tlw-ctl,.tlw-view{margin-left:12px;margin-right:12px}.tlw-total{margin:12px}.tlw-name{font-size:18px}.tlw-foot .count{display:none}.tlw-btn .wide{display:none}.tlw-top .tlw-btn.act{order:3}}\
@media (max-width:600px){.tlw-foot{gap:6px;padding-right:58px}.tlw-foot .tlw-btn{flex:none;padding-left:10px;padding-right:10px}.tlw-foot [data-a=speed],.tlw-foot .count{display:none}}\
@media (prefers-reduced-motion:reduce){.tlw *{transition:none!important;animation:none!important}}';

  /* ---------- the block shape: isometric cubes, one per cell (rows × cols), one layer per extra dimension ---------- */
  var SVGNS = 'http://www.w3.org/2000/svg';
  function shapeModel(v, s) {
    var nr = Math.max(1, Math.min(v.shape ? v.shape[0] : v.rows.length, 6)), nc = Math.max(1, Math.min(v.shape ? v.shape[1] : Math.max(1, v.cols.length), 6));
    var dimsTxt = String(v.dims || s.dims || '').split('·')[0], nd = dimsTxt.split('×').filter(function (x) { return x.trim(); }).length;
    var nl = v.shape && v.shape[2] ? v.shape[2] : Math.max(1, Math.min(3, nd - 1));
    var hr = -1, hc = -1, ghost = {};
    if (v.shapeHero) { hr = v.shapeHero[0]; hc = v.shapeHero[1]; }
    else v.cells.forEach(function (c) { if (c.hero) { hr = c.r; hc = c.c; } });
    v.cells.forEach(function (c) { if (c.blank && c.r < nr && c.c < nc) ghost[c.r + '|' + c.c] = 1; });
    var cubes = {};
    for (var l = 0; l < nl; l++) for (var r = 0; r < nr; r++) for (var c = 0; c < nc; c++) cubes[l + '|' + r + '|' + c] = { l: l, r: r, c: c, hero: l === 0 && r === Math.min(hr, nr - 1) && c === Math.min(hc, nc - 1) && hr >= 0, ghost: l === 0 && !!ghost[r + '|' + c] };
    return { nr: nr, nc: nc, nl: nl, nd: nd, cubes: cubes };
  }
  function shapeGeo(m) {
    var W = 210, H = 132, s = Math.min(15, 150 / ((m.nr + m.nc) * 0.866 + 1), 96 / ((m.nr + m.nc) * 0.5 + m.nl * 0.82 + 0.6));
    var ox = W / 2 - (m.nc - m.nr) * s * 0.866 / 2, oy = (H - ((m.nr + m.nc) * 0.5 * s + m.nl * 0.82 * s)) / 2 + (m.nl - 1) * 0.82 * s;
    return { s: s, xy: function (l, r, c) { return [ox + (c - r) * s * 0.866, oy + (c + r) * s * 0.5 - l * s * 0.82]; } };
  }
  function cubePaths(s) {
    var a = s * 0.866, b = s * 0.5, d = s * 0.82;
    return ['M0 0l' + a + ' ' + b + 'l' + -a + ' ' + b + 'l' + -a + ' ' + -b + 'z', 'M' + -a + ' ' + b + 'l' + a + ' ' + b + 'v' + d + 'l' + -a + ' ' + -b + 'z', 'M0 ' + s + 'l' + a + ' ' + -b + 'v' + d + 'l' + -a + ' ' + b + 'z'];
  }
  function paint(g, cb, layerTop) {
    var p = g.childNodes, hero = cb.hero, ghost = cb.ghost;
    var top = hero ? '#5C8CFF' : ghost ? '#FFFFFF' : layerTop ? '#E9EFFB' : '#DCE4F3', left = hero ? '#0355F3' : ghost ? '#FFFFFF' : '#BCCBE6', right = hero ? '#0038A4' : ghost ? '#FFFFFF' : '#A5B8DB';
    var st = ghost ? '#B4BFD3' : hero ? '#0038A4' : '#7F95BF', fo = ghost ? '.55' : '1';
    [top, left, right].forEach(function (f, i) { p[i].setAttribute('fill', f); p[i].setAttribute('fill-opacity', fo); p[i].setAttribute('stroke', st); p[i].setAttribute('stroke-dasharray', ghost ? '2 1.6' : ''); });
  }
  function morphShape(svg, from, to, animate) {
    var gto = shapeGeo(to), gfrom = from ? shapeGeo(from) : gto, paths = cubePaths(gto.s), live = {};
    Array.prototype.forEach.call(svg.querySelectorAll('.tlw-cb'), function (g) { live[g.getAttribute('data-k')] = g; });
    var order = Object.keys(to.cubes).map(function (k) { return to.cubes[k]; }).sort(function (a, b) { return a.l - b.l || (a.r + a.c) - (b.r + b.c) || a.c - b.c; });
    /* leaving cubes slide into the cube that absorbs them, then fade */
    Object.keys(live).forEach(function (k) {
      if (to.cubes[k]) return;
      var g = live[k], p = k.split('|').map(Number), t = gto.xy(Math.min(p[0], to.nl - 1), Math.min(p[1], to.nr - 1), Math.min(p[2], to.nc - 1));
      g.style.transform = 'translate(' + t[0] + 'px,' + t[1] + 'px)'; g.style.opacity = '0';
      setTimeout(function () { g.remove(); }, animate ? 950 : 0);
    });
    order.forEach(function (cb, i) {
      var k = cb.l + '|' + cb.r + '|' + cb.c, g = live[k], xy = gto.xy(cb.l, cb.r, cb.c), fresh = !g;
      if (fresh) {
        g = document.createElementNS(SVGNS, 'g'); g.setAttribute('class', 'tlw-cb'); g.setAttribute('data-k', k);
        for (var j = 0; j < 3; j++) { var pa = document.createElementNS(SVGNS, 'path'); pa.setAttribute('stroke-width', '.7'); pa.setAttribute('stroke-linejoin', 'round'); g.appendChild(pa); }
        /* new cubes grow out of the nearest cube of the last shape */
        var src = from ? gfrom.xy(Math.min(cb.l, from.nl - 1), Math.min(cb.r, from.nr - 1), Math.min(cb.c, from.nc - 1)) : xy;
        g.style.transform = 'translate(' + src[0] + 'px,' + (src[1] - (from && cb.l >= from.nl ? gto.s * 0.8 : 0)) + 'px)'; g.style.opacity = '0';
      }
      for (var q = 0; q < 3; q++) g.childNodes[q].setAttribute('d', paths[q]);
      paint(g, cb, cb.l === to.nl - 1);
      svg.appendChild(g); /* keep painter's order */
      var go = function (g, xy) { return function () { g.style.transform = 'translate(' + xy[0] + 'px,' + xy[1] + 'px)'; g.style.opacity = '1'; }; }(g, xy);
      if (fresh && animate) { g.style.transitionDelay = Math.min(i * 12, 360) + 'ms'; requestAnimationFrame(function () { requestAnimationFrame(go); }); }
      else { g.style.transitionDelay = '0ms'; go(); }
    });
  }

  /* the usual slip with each modifier (general Pigment behaviour, not read from a model) */
  var WATCH = {
    BY: 'a blank mapping. An item with no parent has nowhere to go, so its value silently drops out. The tie-out is how you catch it.',
    REMOVE: 'rates and percentages. Adding them across a dimension gives a number that means nothing; remove the dimension from the two parts, then divide.',
    ADD: 'the method. Copying suits a rate or a price. An amount needs SPLIT, or the total multiplies.',
    FILTER: 'the difference from SELECT. FILTER keeps the dimension and leaves blanks; SELECT on one item drops the dimension.',
    SELECT: 'a fixed item in the formula. When the month or version moves on, someone has to remember to edit it.',
    EXCLUDE: 'blanks where you expected zeros. Excluded cells hold nothing, so averages skip them.'
  };

  function create(cfg) {
    if (!document.getElementById('tlw-css')) { var st = document.createElement('style'); st.id = 'tlw-css'; st.textContent = CSS; document.head.appendChild(st); }
    var state = { i: 0, hero: cfg.hero, playing: false, opts: cfg.opts || {} };
    var root = h('div', 'tlw'); root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', cfg.title);
    var ARR = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h10M9 4l4 4-4 4"/></svg>';
    var BACK = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 8H3M7 4 3 8l4 4"/></svg>';
    var PLAY = '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M4.5 3.2v9.6L12.8 8z"/></svg>', PAUSE = '<svg viewBox="0 0 16 16" fill="currentColor"><rect x="4" y="3" width="3" height="10" rx=".8"/><rect x="9" y="3" width="3" height="10" rx=".8"/></svg>';
    var CUBE = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M8 1.8 13.5 5v6L8 14.2 2.5 11V5z"/><path d="M2.5 5 8 8.2 13.5 5M8 8.2v6"/></svg>';
    root.innerHTML =
      '<div class="tlw-top"><div><h2>' + esc(cfg.title) + '</h2><p>' + esc(cfg.sub || '') + '</p></div><span class="sp"></span>' +
      (cfg.actions || []).map(function (a, i) { return '<button type="button" class="tlw-btn tlw-actbtn" data-act="' + i + '"' + (a.title ? ' title="' + esc(a.title) + '"' : '') + '>' + (a.icon === 'cube' ? CUBE : '') + esc(a.label) + '</button>'; }).join('') +
      (cfg.onMap ? '<button type="button" class="tlw-btn" data-a="map">' + esc(cfg.mapLabel || 'Show on map') + '</button>' : '') +
      '<button type="button" class="tlw-btn" data-a="close" aria-label="Close the walk">Close <span class="wide">(Esc)</span></button></div>' +
      '<nav class="tlw-rail" aria-label="Steps"></nav>' +
      '<div class="tlw-body"><section class="tlw-sheet" aria-live="polite"><div class="tlw-head"><div class="tlw-kind"></div>' +
      '<button type="button" class="tlw-shape" title="Replay the change of shape" aria-label="Block shape. Replay the change"><svg viewBox="0 0 210 132" aria-hidden="true"></svg><span class="op"></span><span class="tlw-cap"></span></button>' +
      '<div class="tlw-name"></div><div class="tlw-dims"></div></div>' +
      '<div class="tlw-fx"></div><p class="tlw-say"></p><p class="tlw-watch" hidden></p><div class="tlw-ctl"></div>' +
      '<div class="tlw-view"><div class="tlw-vbar"></div><div class="tlw-scroll"><div class="tlw-table"></div></div></div><div class="tlw-total"></div></section>' +
      '<aside class="tlw-side"><div class="tlw-card tlw-hero"></div><div class="tlw-card tlw-math" hidden></div><div class="tlw-card"><h3>How the dimensions line up</h3><div class="tlw-align"></div></div>' +
      '<div class="tlw-card"><h3>Tie-out <small></small></h3><ol class="tlw-ledger"></ol></div>' + (cfg.note ? '<p class="tlw-note">' + esc(cfg.note) + '</p>' : '') + '</aside></div>' +
      '<div class="tlw-foot"><button type="button" class="tlw-btn" data-a="prev" aria-label="Previous step">' + BACK + '</button><button type="button" class="tlw-btn pri" data-a="play">' + PLAY + ' Play</button>' +
      '<button type="button" class="tlw-btn" data-a="next">Next ' + ARR + '</button><span class="count"></span><div class="tlw-prog"></div>' +
      '<button type="button" class="tlw-btn" data-a="speed" title="Playback speed" aria-label="Playback speed, 1×">1×</button>' +
      '<button type="button" class="tlw-btn" data-a="guess" aria-pressed="false" title="Before each step, guess what it will do. Good for learning; off by default.">Guess first</button></div>';
    document.body.appendChild(root);
    var $ = function (s) { return root.querySelector(s); };
    var table = $('.tlw-table'), live = {}, lastView = null, lastPos = null, timer = 0, lastI = -1, shownTotal = null, countRaf = 0, shapeNow = null, shapePrev = null, preT = 0, speed = 1, guess = false, verdict = null, tally = [0, 0], allNow = null;

    function views() { return cfg.steps.map(function (s) { return s.view(state); }); }
    function sizeFor(v) {
      var W = $('.tlw-scroll').clientWidth; if (W < 200) W = 320;
      var phone = W < 520, rh = v.rowW || (phone ? 112 : 164), nc = Math.max(1, v.cols.length);
      var cw = Math.max(phone ? 66 : 76, Math.min(v.colMax || 124, Math.floor((W - rh) / nc)));
      return { rh: rh, cw: cw, ch: phone ? 30 : 32, head: 32 };
    }
    function place(el, x, y, w, hh) { el.style.transform = 'translate(' + x + 'px,' + y + 'px)'; if (w != null) el.style.width = w + 'px'; if (hh != null) el.style.height = hh + 'px'; }
    function badge(text, x, y, out) {
      if (RM) return;
      var b = h('div', 'tlw-badge' + (out ? ' out' : '')); b.textContent = text; table.appendChild(b);
      b.style.transform = 'translate(' + x + 'px,' + (y - 6) + 'px)';
      setTimeout(function () { b.classList.add('tlw-on'); b.style.transform = 'translate(' + x + 'px,' + (y - 10) + 'px)'; }, 560);
      setTimeout(function () { b.classList.remove('tlw-on'); }, 2900);
      setTimeout(function () { b.remove(); }, 3400);
    }

    function drawTable(v, animate) {
      var S = sizeFor(v), pos = {}, items = [], top = S.head;
      var anim = animate && !RM;
      items.push({ key: 'cn', kind: 'corner', x: 0, y: 0, w: S.rh, h: S.head });
      v.rows.forEach(function (r, ri) { items.push({ key: 'rh:' + r.key, kind: 'rh', x: 0, y: top + ri * S.ch, w: S.rh, h: S.ch, r: r }); });
      v.cols.forEach(function (c, ci) { items.push({ key: 'ch:' + c.key, kind: 'ch', x: S.rh + ci * S.cw, y: 0, w: S.cw, h: S.head, c: c }); });
      v.cells.forEach(function (c) { items.push({ key: 'c:' + c.key, kind: 'cell', x: S.rh + c.c * S.cw, y: top + c.r * S.ch, w: c.span ? c.span * S.cw : S.cw, h: S.ch, cell: c }); });
      items.forEach(function (it) { pos[it.key] = it; });
      var height = top + Math.max(1, v.rows.length) * S.ch, width = S.rh + Math.max(1, v.cols.length) * S.cw;
      table.style.height = height + 'px'; table.style.width = width + 'px';
      var stepChanged = lastI !== state.i, lag = function (it) { return anim && stepChanged ? Math.min(220, Math.round((it.x || 0) / 90) * 28) + 'ms' : '0ms'; };
      /* leaving elements: fly into the cell that absorbs them, or fade where they are */
      Object.keys(live).forEach(function (k) {
        if (pos[k]) return;
        var el = live[k], into = null, pre = k.slice(0, k.indexOf(':') + 1), bare = k.slice(pre.length);
        items.forEach(function (it) { var fr = it.cell ? it.cell.from : it.r ? it.r.from : it.c ? it.c.from : null; if (!into && it.key.indexOf(pre) === 0 && fr && fr.indexOf(bare) >= 0) into = it; });
        el.classList.remove('pre', 'peek');
        if (into && anim) { el.style.transitionDelay = lag(into); el.classList.add('moving'); place(el, into.x, into.y, into.w, into.h); }
        el.style.opacity = '0';
        delete live[k];
        setTimeout(function () { el.remove(); }, anim ? 1000 : 0);
      });
      items.forEach(function (it) {
        var el = live[it.key], fresh = !el;
        if (fresh) {
          el = h('div', 'tlw-' + it.kind);
          var src = null, fr = it.cell ? it.cell.from : it.r ? it.r.from : it.c ? it.c.from : null, pre = it.key.slice(0, it.key.indexOf(':') + 1);
          if (fr && anim) for (var j = 0; j < fr.length && !src; j++) src = lastPos && lastPos[pre + fr[j]];
          if (src) { place(el, src.x, src.y, src.w, src.h); el.style.opacity = '.4'; }
          else { place(el, it.x, it.y, it.w, it.h); el.style.opacity = '0'; }
          table.appendChild(el); live[it.key] = el;
        }
        el.style.transitionDelay = lag(it);
        if (it.kind === 'corner') {
          el.innerHTML = v.rowHead ? ICON.dimension + '<span>' + esc(v.rowHead) + '</span>' : '';
        } else if (it.kind === 'rh') {
          el.className = 'tlw-rh' + (it.r.hero ? ' hero' : '');
          el.innerHTML = (cfg.pickRow && it.r.pick ? '<button type="button" data-pick="' + esc(it.r.pick) + '" title="Follow this one">' + esc(it.r.label) + '</button>' : esc(it.r.label)) + (it.r.sub ? '<small>' + esc(it.r.sub) + '</small>' : '');
        } else if (it.kind === 'ch') { el.textContent = it.c.label; }
        else {
          var c = it.cell, text = c.text != null ? c.text : fmt(c.v, c.fmt), prev = el.dataset.t;
          el.className = 'tlw-cell' + (c.txt ? ' txt' : '') + (c.bool ? ' bool' : '') + (c.dim ? ' dim' : '') + (c.blank ? ' blank' : '') + (c.hero ? ' hero' : c.herorow ? ' herorow' : '');
          el.textContent = c.blank && !c.text ? '' : text;
          el.title = c.tip || text;
          if (!fresh && prev !== text && anim) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
          /* explain what happened to this cell */
          if (anim && stepChanged && lastPos) {
            var n = c.from ? c.from.filter(function (k) { return lastPos['c:' + k]; }).length : 0;
            if (c.note) badge(c.note, it.x + 4, it.y, false);
            else if (n > 1) badge('Σ ' + n + ' cells', it.x + 4, it.y, false);
            else if (!fresh && c.blank && prev && prev !== '' && (lastView && !isBlankAt(lastView, c.key))) badge('blank now', it.x + 4, it.y, true);
          }
          el.dataset.t = c.blank && !c.text ? '' : text; el.dataset.key = c.key;
          if (cfg.pickCell && c.pick) { el.tabIndex = 0; el.style.cursor = 'pointer'; el.dataset.pick = c.pick; el.setAttribute('role', 'button'); el.setAttribute('aria-label', 'Follow ' + (c.tip || text)); }
          else { el.removeAttribute('tabindex'); el.style.cursor = ''; delete el.dataset.pick; el.removeAttribute('role'); }
        }
        var go = function () { el.classList.remove('moving'); place(el, it.x, it.y, it.w, it.h); el.style.opacity = '1'; };
        if (fresh && anim) requestAnimationFrame(function () { requestAnimationFrame(go); }); else go();
      });
      lastPos = pos;
    }
    function isBlankAt(v, key) { for (var i = 0; i < v.cells.length; i++) if (v.cells[i].key === key) return !!v.cells[i].blank; return false; }

    function chipsFor(txt, prevTxt) {
      var dims = String(txt || '').split('·'), main = dims[0].split('×').map(function (x) { return x.trim(); }).filter(Boolean), rest = dims.slice(1).join('·').trim();
      var KIND = /^(metric|dimension list|transaction list|table|board|source|warehouse table)$/i;
      if (main.length === 1 && KIND.test(main[0]) && dims.length > 1) return chipsFor(dims.slice(1).join('·'), prevTxt); /* "Metric · Employee": the kind is not a dimension */
      if (prevTxt && KIND.test(String(prevTxt).split('·')[0].trim())) prevTxt = String(prevTxt).split('·').slice(1).join('·');
      var prose = function (d) { return /\d|,/.test(d) || d.split(/\s+/).length > 3; };
      var paren = ''; main = main.map(function (d) { var m = /^(.*?)\s*\((.*)\)$/.exec(d); if (m) { paren = m[2]; return m[1]; } return d; }); if (paren) rest = [rest, paren].filter(Boolean).join(' · ');
      if (main.length === 1 && prose(main[0])) return '<span class="tlw-chip txt">' + esc(dims.join('·').trim()) + '</span>';
      var before = String(prevTxt || '').split('·')[0].split('×').map(function (x) { return x.replace(/\(.*\)/, '').trim(); }).filter(function (d) { return d && !prose(d); });
      var out = main.map(function (d) { return '<span class="tlw-chip' + (prevTxt != null && before.length && before.indexOf(d) < 0 ? ' new' : '') + '">' + ICON.dimension + esc(d) + '</span>'; });
      if (prevTxt != null) before.forEach(function (d) { if (main.indexOf(d) < 0 && /^[A-Z]/.test(d) && d.length < 30) out.push('<span class="tlw-chip gone" title="Removed at this step">' + ICON.dimension + esc(d) + '</span>'); });
      if (rest) out.push('<span class="tlw-chip txt">' + esc(rest) + '</span>');
      return out.join('');
    }
    function opOf(mod) {
      var m = /\[\s*([A-Z]+(?:\s+[A-Z]+)?)\s*:/.exec(mod || ''); if (m) return m[1];
      return '';
    }
    function countTo(el, from, to, f, wait) {
      cancelAnimationFrame(countRaf);
      if (RM || from == null || from === to || typeof to !== 'number' || typeof from !== 'number') { el.textContent = fmt(to, f); return; }
      var t0 = performance.now() + (wait || 0), D = 750; el.textContent = fmt(from, f);
      (function tick(now) { var p = Math.max(0, Math.min(1, (now - t0) / D)), e = 1 - Math.pow(1 - p, 3); el.textContent = fmt(from + (to - from) * e, f); if (p < 1) countRaf = requestAnimationFrame(tick); })(t0);
    }

    function render(animate) {
      var all = views(), v = all[state.i], s = cfg.steps[state.i], T = TYPE[s.block.type] || TYPE.metric;
      var anim = animate && !RM, prevV = lastI >= 0 && lastI !== state.i ? all[lastI] : null, prevS = lastI >= 0 && lastI !== state.i ? cfg.steps[lastI] : null;
      /* rail */
      $('.tlw-rail').innerHTML = cfg.steps.map(function (st, k) {
        return '<button type="button" data-step="' + k + '" class="' + (k < state.i ? 'past' : '') + '"' + (k === state.i ? ' aria-current="step"' : '') + '><i>' + (k + 1) + '</i>' + esc(st.short || st.block.name) + '</button>';
      }).join('');
      var cur = $('.tlw-rail [aria-current]'); if (cur && cur.scrollIntoView) try { cur.scrollIntoView({ block: 'nearest', inline: 'center', behavior: RM ? 'auto' : 'smooth' }); } catch (e) {}
      /* sheet head: Pigment block header, icon right against the name */
      $('.tlw-kind').textContent = T[0] + ' · sheet ' + (state.i + 1) + ' of ' + cfg.steps.length;
      $('.tlw-name').innerHTML = (T[1] && ICON[T[1]] ? '<span class="pi">' + ICON[T[1]] + '</span>' : '') + '<span></span>';
      $('.tlw-name span:last-child').textContent = s.block.name;
      $('.tlw-dims').innerHTML = chipsFor(v.dims || s.dims || '', prevV ? (prevV.dims || prevS.dims || '') : null);
      /* block shape */
      var fx = typeof s.formula === 'function' ? s.formula(state) : (s.formula || '');
      var mod = typeof s.mod === 'function' ? s.mod(state) : s.mod;
      var m = shapeModel(v, s);
      shapePrev = prevV ? shapeModel(prevV, prevS) : shapeNow; shapeNow = m;
      morphShape($('.tlw-shape svg'), anim ? shapePrev : null, m, anim);
      $('.tlw-shape .op').textContent = opOf(mod);
      $('.tlw-shape .tlw-cap').innerHTML = (shapePrev && anim && (shapePrev.nr !== m.nr || shapePrev.nc !== m.nc || shapePrev.nl !== m.nl) ? esc(shapePrev.nr + '×' + shapePrev.nc + (shapePrev.nl > 1 ? '×' + shapePrev.nl : '')) + ' → ' : '') + '<b>' + esc(m.nr + ' × ' + m.nc + (m.nl > 1 ? ' × ' + m.nl + ' layers' : '')) + '</b>';
      /* formula bar */
      var fxEl = $('.tlw-fx'); fxEl.hidden = !fx;
      if (fx) fxEl.innerHTML = '<span class="fi" aria-hidden="true">fx</span><div class="fb">' + pfx(fx, mod, cfg.refKind).map(function (l, i) { return '<div class="tlw-ln"><span class="no">' + (i + 1) + '</span><span class="code">' + (l || ' ') + '</span></div>'; }).join('') + '</div>';
      $('.tlw-say').innerHTML = typeof s.say === 'function' ? s.say(state, v) : s.say;
      var ctl = $('.tlw-ctl'); ctl.innerHTML = ''; var c = s.controls ? s.controls(state, function () { render(true); }) : null; if (c) ctl.appendChild(c); ctl.hidden = !c;
      /* Pigment view bar: the block and its pivot */
      $('.tlw-vbar').innerHTML = '<span class="vn">' + (T[1] && ICON[T[1]] ? ICON[T[1]] : '') + '<span></span></span>' +
        (v.rowHead ? '<span class="tlw-pv">Rows <span class="tlw-chip">' + ICON.dimension + esc(v.rowHead) + '</span></span>' : '') +
        (v.colHead ? '<span class="tlw-pv">Columns <span class="tlw-chip">' + ICON.dimension + esc(v.colHead) + '</span></span>' : '');
      $('.tlw-vbar .vn span').textContent = s.short || s.block.name;
      var fc = factsOf(v), pf = prevV ? factsOf(prevV) : null;
      $('.tlw-vbar').insertAdjacentHTML('beforeend', '<span class="tlw-facts">' + (pf && pf.full !== fc.full ? pf.full + ' → ' : '') + '<b>' + fc.full + '</b> of ' + fc.all + ' cells filled</span>');
      var w1 = $('.tlw-watch'), op0 = opOf(mod).split(' ')[0], tip = s.watch || WATCH[op0]; w1.hidden = !tip; w1.innerHTML = tip ? '<b>Watch for</b><span>' + tip + '</span>' : '';
      if (verdict) { var vd = h('span', 'tlw-verdict' + (verdict.ok ? '' : ' no')); vd.textContent = verdict.text; $('.tlw-say').prepend(vd); verdict = null; }
      allNow = all; drawMath(all, null, anim);
      drawTable(v, animate);
      /* total + tie-out */
      var tie = check(all, state.i), f = v.fmt || cfg.fmt;
      var tot = $('.tlw-total');
      tot.innerHTML = '<span class="tlw-lbl"></span><b class="num"></b>' +
        (v.tie ? '<div class="tlw-eq"><span>' + esc(v.tie.fromLabel || 'Before') + '</span><b>' + fmt(v.tie.from, f) + '</b>' +
          (v.tie.lines || []).filter(function (l) { return l[1]; }).map(function (l) { return '<span class="sym">' + (l[1] >= 0 ? '+' : '−') + '</span><b>' + fmt(Math.abs(l[1]), f) + '</b>'; }).join('') +
          '<span class="sym' + (tie && !tie.ok ? ' bad' : '') + '">' + (tie && !tie.ok ? '≠' : '=') + '</span><span>this step</span><b>' + fmt(v.total, f) + '</b>' +
          '<span class="tlw-stamp' + (tie && !tie.ok ? ' bad' : '') + (anim ? ' go' : '') + '">' + (tie ? (tie.ok ? '✓ ties' : '✗ off by ' + fmt(Math.abs(tie.diff), f)) : '') + '</span></div>' +
          ((v.tie.lines || []).length ? '<div class="tlw-why">' + v.tie.lines.map(function (l) { return '<span>' + esc(l[0]) + (l[1] ? ': ' + (l[1] >= 0 ? '+' : '−') + esc(fmt(Math.abs(l[1]), f)) : '') + '</span>'; }).join('') + '</div>' : '') : '');
      tot.querySelector('.tlw-lbl').textContent = v.totalLabel || 'Total of every cell';
      countTo(tot.querySelector('.num'), anim ? shownTotal : null, v.total, f, 600); shownTotal = typeof v.total === 'number' ? v.total : null;
      var mx = 0; all.forEach(function (w) { if (typeof w.total === 'number') mx = Math.max(mx, Math.abs(w.total)); });
      var nT = 0, nOk = 0;
      $('.tlw-ledger').innerHTML = all.map(function (w, k) {
        var t = check(all, k), st = cfg.steps[k], open = k === state.i, wf = w.fmt || cfg.fmt;
        if (t && k <= state.i) { nT++; if (t.ok) nOk++; }
        var bridge = open && w.tie && w.tie.lines && w.tie.lines.length ? '<div class="tlw-bridge"><span>' + esc(w.tie.fromLabel || 'Previous total') + '</span><span>' + fmt(w.tie.from, wf) + '</span>' + w.tie.lines.map(function (l) { return '<span>' + esc(l[0]) + '</span><span>' + (l[1] >= 0 ? '+' : '') + fmt(l[1], wf) + '</span>'; }).join('') + '<span class="eq">This step</span><span class="eq">' + fmt(w.total, wf) + '</span></div>' : '';
        var pct = typeof w.total === 'number' && mx ? Math.max(2, Math.round(Math.abs(w.total) / mx * 100)) : 0;
        return '<li class="' + (k < state.i ? '' : open ? 'cur' : 'fut') + '"><span class="tlw-n">' + (k + 1) + '</span><span class="tlw-nm" title="' + esc(st.block.name) + '">' + esc(st.short || st.block.name) + '</span><span class="tlw-tv">' + (k <= state.i ? fmt(w.total, wf) + ' ' + (t ? (t.ok ? '<span class="ok">✓</span>' : '<span class="bad">✗</span>') : '<span class="ok">·</span>') : '') + '</span>' +
          (pct ? '<span class="tlw-lbar"><i class="' + (open ? 'cur' : t ? (t.ok ? 'ok' : 'bad') : '') + '" style="width:' + (k <= state.i ? pct : 0) + '%"></i></span>' : '') + bridge + '</li>';
      }).join('');
      $('.tlw-card h3 small').textContent = nT ? nOk + ' of ' + nT + ' checks tie' : '';
      /* hero */
      var heroTrail = [], lastHv = null; all.slice(0, state.i + 1).forEach(function (w, k) { if (w.heroVal == null || w.heroVal === lastHv) { if (k === state.i && heroTrail.length) heroTrail[heroTrail.length - 1] = heroTrail[heroTrail.length - 1].replace('class=""', 'class="cur"'); return; } lastHv = w.heroVal; heroTrail.push('<span class="' + (k === state.i ? 'cur' : '') + '">' + esc(w.heroVal) + '</span>'); });
      var hp = $('.tlw-hero');
      hp.innerHTML = '<h3>The number we follow</h3><span class="who">' + esc(v.heroWho || '') + '</span><span class="v">' + esc(v.heroVal || '—') + '</span>' + (v.heroNote ? '<span class="who">' + esc(v.heroNote) + '</span>' : '') +
        '<div class="trail">' + heroTrail.join('<span aria-hidden="true" style="background:none;padding:0">→</span>') + '</div>';
      if (cfg.heroes && cfg.heroes.length > 1) {
        var sel = h('select'); sel.id = 'tlw-hero-' + (cfg.storeKey || 'x'); sel.setAttribute('aria-label', 'Choose the record to follow');
        sel.innerHTML = cfg.heroes.map(function (o) { return '<option value="' + esc(o.id) + '"' + (o.id === state.hero ? ' selected' : '') + '>Follow ' + esc(o.label) + '</option>'; }).join('');
        sel.addEventListener('change', function () { state.hero = sel.value; render(true); });
        hp.appendChild(sel);
      }
      /* dimension line-up */
      var al = s.align ? (typeof s.align === 'function' ? s.align(state) : s.align) : [];
      var AR = '<svg viewBox="0 0 22 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M1 6h19M15 1.5 20 6l-5 4.5"/></svg>';
      $('.tlw-align').innerHTML = al.length ? al.map(function (a) {
        return '<span class="d' + (a.from ? '' : ' new') + (a.gone ? ' gone' : '') + '">' + (a.from ? ICON.dimension : '') + esc(a.from || 'none') + '</span>' + AR + '<span class="d' + (a.to ? (a.from && a.from !== a.to ? ' new' : '') : ' gone') + '">' + (a.to ? ICON.dimension : '') + esc(a.to || 'removed') + '</span>' + (a.how ? '<span class="how">' + esc(a.how) + '</span>' : '');
      }).join('') : '<span style="grid-column:1/-1;color:#857E72">Nothing changes shape here.</span>';
      /* footer */
      $('.tlw-foot .count').textContent = 'Step ' + (state.i + 1) + ' of ' + cfg.steps.length;
      $('.tlw-prog').innerHTML = cfg.steps.map(function (x, k) { return '<i class="' + (state.playing && k === state.i && !RM ? 'run' : k <= state.i ? 'tlw-on' : '') + '" style="--dur:' + stepMs(k) + 'ms"></i>'; }).join('');
      $('[data-a=prev]').disabled = state.i === 0;
      $('[data-a=next]').innerHTML = state.i === cfg.steps.length - 1 ? 'Start again ' + ARR : 'Next ' + ARR;
      lastView = v; lastI = state.i;
    }
    /* the tie-out checks itself: previous total + bridge lines must equal this step's total */
    function check(all, k) {
      var w = all[k]; if (!w.tie) return null;
      var sum = w.tie.from; (w.tie.lines || []).forEach(function (l) { sum += l[1]; });
      var diff = Math.round((w.total - sum) * 100) / 100;
      return { ok: Math.abs(diff) < 0.5, diff: diff };
    }
    /* what fed a cell: its `from` cells, looked up in the nearest earlier sheet that has them */
    function partsOf(all, i, c) {
      var keys = c.from || [c.key], out = [];
      keys.forEach(function (k) {
        for (var j = i - 1; j >= 0; j--) for (var q = 0; q < all[j].cells.length; q++) {
          var x = all[j].cells[q]; if (x.key !== k) continue;
          out.push({ c: x, step: j, who: whoOf(all[j], x) }); return;
        }
      });
      return out;
    }
    function whoOf(v, c) { var r = v.rows[c.r], k = v.cols[c.c]; return [r && r.label, k && k.label].filter(Boolean).join(', '); }
    /* names the arithmetic only when the numbers prove it; otherwise it lists what was read */
    function relation(parts, v) {
      var n = parts.map(function (p) { return p.c.v; }), near = function (a) { return Math.abs(a - v) <= Math.max(1e-6, Math.abs(v) * 0.002, Math.abs(v) > 100 ? 0.51 : 0); };
      if (typeof v !== 'number' || !n.length || n.some(function (x) { return typeof x !== 'number'; })) return null;
      var sum = n.reduce(function (a, b) { return a + b; }, 0);
      if (n.length === 1) return near(n[0]) ? { t: 'Carried over unchanged.' } : near(n[0] / 2) ? { t: 'Split evenly over 2.', op: '÷ 2' } : near(n[0] / 3) ? { t: 'Split evenly over 3.', op: '÷ 3' } : near(n[0] / 12) ? { t: 'One twelfth of it.', op: '÷ 12' } : null;
      if (near(sum)) return { t: '', ops: n.map(function (_, k) { return k ? '+' : ''; }), sum: true };
      if (n.length === 2 && near(n[0] - n[1])) return { t: '', ops: ['', '−'], sum: true };
      if (n.length === 2 && near(n[0] * n[1])) return { t: '', ops: ['', '×'], sum: true };
      if (near(sum / n.length)) return { t: 'The average of these ' + n.length + ', not their total.' };
      if (near(Math.max.apply(null, n))) return { t: 'The largest of these ' + n.length + '.' };
      return null;
    }
    function sameText(a, b) { var t = function (x) { return x.text != null ? x.text : fmt(x.v, x.fmt); }; return t(a) === t(b); }
    function drawMath(all, key, anim) {
      var box = $('.tlw-math'), v = all[state.i], c = null;
      v.cells.forEach(function (x) { if (key ? x.key === key : (!c && x.hero)) c = x; });
      var parts = c && !c.txt && !c.bool ? partsOf(all, state.i, c) : [], hero = c && c.hero;
      if (parts.length === 1 && !c.from && !c.blank && !relation(parts, c.v) && !sameText(parts[0].c, c)) parts = []; /* same place, other block: not what fed it */
      if (!parts.length) { box.hidden = !hero || !v.heroNote || !state.i; if (!box.hidden) box.innerHTML = '<h3>How this cell was made</h3><p class="mn" style="margin:0">' + esc(v.heroNote) + '</p>'; return; }
      var f = function (x) { return x.blank && !x.text ? 'blank' : x.text != null ? x.text : fmt(x.v, x.fmt); };
      var live1 = parts.filter(function (p) { return !p.c.blank; }), rel = c.blank ? null : relation(live1, c.v) || (live1.length === 1 && sameText(live1[0].c, c) ? { t: 'Carried over unchanged.' } : null), show = parts.slice(0, 8), rest = parts.length - show.length;
      box.hidden = false; box.className = 'tlw-card tlw-math' + (anim ? ' go' : '');
      var li = -1;
      box.innerHTML = '<h3>How this cell was made</h3><div class="mt">' + show.map(function (p, k) {
        if (!p.c.blank) li++;
        return '<div class="mr" style="--k:' + k + '"><span class="op">' + (!p.c.blank && rel && rel.ops ? rel.ops[li] : '') + '</span><span class="wh">' + esc(p.who) + (p.step !== state.i - 1 ? ' <small>from sheet ' + (p.step + 1) + '</small>' : '') + '</span><span class="nu">' + esc(f(p.c)) + '</span></div>';
      }).join('') + (rest > 0 ? '<div class="mr" style="--k:8"><span class="op"></span><span class="wh">and ' + rest + ' more</span><span class="nu"></span></div>' : '') +
        '<div class="mr res" style="--k:' + (show.length + 1) + '"><span class="op">' + (rel ? '=' : '→') + '</span><span class="wh">' + esc(whoOf(v, c) || 'Result') + '</span><span class="nu">' + esc(f(c)) + '</span></div></div>' +
        '<p class="mn">' + esc(c.blank ? 'Blank: nothing is stored here, so it adds nothing to a total.' : (hero && v.heroNote && !(rel && rel.sum)) ? v.heroNote : rel ? (rel.t || 'Worked out from the cells above.') : 'The formula combines this with other blocks; see the formula line.') + (key ? '' : ' Point at any cell to see its own.') + '</p>';
    }
    function factsOf(v) { var full = 0; v.cells.forEach(function (c) { if (!c.blank && (c.v != null || c.text)) full++; }); return { full: full, all: Math.max(v.cells.length, v.rows.length * Math.max(1, v.cols.length)) }; }
    /* reading time, not a fixed beat: longer explanations stay up longer */
    function stepMs(k) {
      var s = cfg.steps[k], t = ''; try { t = typeof s.say === 'function' ? s.say(state, views()[k]) : s.say || ''; } catch (e) {}
      var words = String(t).replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
      return Math.round(Math.max(4600, Math.min(13000, 2800 + words * 230)) / speed);
    }
    function questionFor(j) {
      var all = views(), a = all[state.i], b = all[j]; if (!b) return null;
      var f = b.fmt || cfg.fmt, nm = cfg.steps[j].short || cfg.steps[j].block.name;
      var same = b.tie && typeof a.total === 'number' && Math.abs(b.tie.from - a.total) < 0.5, d = same ? b.total - a.total : 0;
      var ra = a.rows.length + ' × ' + Math.max(1, a.cols.length), rb = b.rows.length + ' × ' + Math.max(1, b.cols.length);
      if (same && (Math.abs(d) >= 0.5 || ra === rb || j % 2 === 0)) {
        var ans = Math.abs(d) < 0.5 ? 'same' : d < 0 ? 'down' : 'up';
        return { q: 'Next: ' + nm + '. What happens to the total of ' + fmt(a.total, f) + '?', opts: [['same', 'Stays the same'], ['down', 'Goes down'], ['up', 'Goes up']], ans: ans,
          right: ans === 'same' ? 'the total holds at ' + fmt(b.total, f) : 'it goes ' + ans + ' to ' + fmt(b.total, f) };
      }
      if (ra === rb) return null;
      var o = [rb, ra], third = b.cols.length + ' × ' + b.rows.length; if (o.indexOf(third) < 0) o.push(third); else o.push(a.rows.length + ' × ' + Math.max(1, b.cols.length + 1));
      o = o.filter(function (x, k) { return o.indexOf(x) === k; }).sort();
      return { q: 'Next: ' + nm + '. The grid is ' + ra + ' now, rows × columns. What will it be?', opts: o.map(function (x) { return [x, x]; }), ans: rb, right: 'the grid becomes ' + rb };
    }
    function hideQ() { var q = root.querySelector('.tlw-ask1'); if (q) q.remove(); }
    function step(j) { /* forward by one, asking first when "Guess first" is on */
      var q = guess ? questionFor(j) : null; hideQ();
      if (!q) { go(j); return; }
      clearTimeout(timer);
      var d = h('div', 'tlw-ask1'); d.setAttribute('role', 'group'); d.setAttribute('aria-label', 'Guess what the next step does');
      d.innerHTML = '<p>' + esc(q.q) + '</p><div>' + q.opts.map(function (o) { return '<button type="button" class="tlw-btn" data-g="' + esc(o[0]) + '">' + esc(o[1]) + '</button>'; }).join('') + '<button type="button" class="tlw-btn skip" data-g="">Just show me</button></div>';
      d.addEventListener('click', function (e) {
        var b = e.target.closest('[data-g]'); if (!b) return; e.stopPropagation();
        if (b.dataset.g) { var ok = b.dataset.g === String(q.ans); tally[1]++; if (ok) tally[0]++; verdict = { ok: ok, text: (ok ? 'Right: ' : 'Not quite: ') + q.right + '. ' + tally[0] + ' of ' + tally[1] + ' so far.' }; }
        hideQ(); go(j); var n = $('[data-a=next]'); if (n) n.focus({ preventScroll: true });
      });
      root.appendChild(d); d.querySelector('button').focus({ preventScroll: true });
    }
    function go(i, animate) {
      var from = state.i; state.i = Math.max(0, Math.min(cfg.steps.length - 1, i)); clearTimeout(preT); hideQ();
      var done = function () { render(animate !== false); arm(); };
      /* light the cells that are about to feed the followed number, then move them */
      if (animate !== false && !RM && state.i === from + 1 && lastI === from && lastView) {
        var nx = views()[state.i], lit = 0;
        nx.cells.forEach(function (c) { if (c.hero) (c.from || [c.key]).forEach(function (k) { var el = live['c:' + k]; if (el) { el.classList.add('pre'); lit++; } }); });
        if (lit) { clearTimeout(timer); preT = setTimeout(done, 520 / speed); return; }
      }
      done();
    }
    function arm() { clearTimeout(timer); if (state.playing) timer = setTimeout(function () { if (state.i >= cfg.steps.length - 1) return play(false); step(state.i + 1); }, stepMs(state.i)); }
    function play(on) {
      state.playing = on; clearTimeout(timer); if (!on) hideQ();
      $('[data-a=play]').innerHTML = on ? PAUSE + ' Pause' : PLAY + ' Play';
      if (on && state.i === cfg.steps.length - 1) { go(0); return; }
      $('.tlw-prog').querySelectorAll('i').forEach(function (x, k) { x.className = on && k === state.i && !RM ? 'run' : k <= state.i ? 'tlw-on' : ''; });
      if (on) arm();
    }
    /* point at (or tab to) any cell: its own sum */
    function peek(e) {
      var c = e.target.closest && e.target.closest('.tlw-cell'); if (!c || !allNow || !c.dataset.key || c.classList.contains('peek')) return;
      table.querySelectorAll('.peek').forEach(function (x) { x.classList.remove('peek'); }); c.classList.add('peek'); drawMath(allNow, c.dataset.key, false);
    }
    table.addEventListener('pointerover', peek); table.addEventListener('focusin', peek);
    table.addEventListener('pointerleave', function () { table.querySelectorAll('.peek').forEach(function (x) { x.classList.remove('peek'); }); if (allNow) drawMath(allNow, null, false); });
    function replayShape() { if (!shapePrev || !shapeNow || RM) return; var svg = $('.tlw-shape svg'); svg.innerHTML = ''; morphShape(svg, null, shapePrev, false); setTimeout(function () { morphShape(svg, shapePrev, shapeNow, true); }, 60); }
    root.addEventListener('click', function (e) {
      if (e.target.closest('.tlw-shape')) { replayShape(); return; }
      var b = e.target.closest('[data-a],[data-step],[data-pick],[data-act]'); if (!b) return;
      if (b.dataset.act != null) { var A = cfg.actions[+b.dataset.act]; api.close(); if (A && A.onClick) A.onClick(state); return; }
      if (b.dataset.pick) { state.hero = b.dataset.pick; render(true); return; }
      if (b.dataset.step) { play(false); go(+b.dataset.step); return; }
      var a = b.dataset.a;
      if (a === 'close') api.close();
      else if (a === 'map') { var st = cfg.steps[state.i]; api.close(); cfg.onMap(st); }
      else if (a === 'prev') { play(false); go(state.i - 1); }
      else if (a === 'next') { play(false); if (state.i === cfg.steps.length - 1) go(0); else step(state.i + 1); }
      else if (a === 'speed') { speed = speed === 1 ? 1.5 : speed === 1.5 ? 2 : speed === 2 ? 0.6 : 1; b.textContent = speed + '×'; b.setAttribute('aria-label', 'Playback speed, ' + speed + '×'); if (state.playing) play(true); }
      else if (a === 'guess') { guess = !guess; b.setAttribute('aria-pressed', String(guess)); hideQ(); if (state.playing) arm(); }
      else if (a === 'play') play(!state.playing);
    });
    root.addEventListener('keydown', function (e) {
      if (e.target.dataset && e.target.dataset.pick && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); state.hero = e.target.dataset.pick; render(true); return; }
      if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      if (e.key === 'Escape') { e.preventDefault(); api.close(); }
      else if (e.key === 'ArrowRight') { play(false); if (state.i < cfg.steps.length - 1) step(state.i + 1); }
      else if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); play(!state.playing); }
      else if (e.key === 'ArrowLeft') { play(false); go(state.i - 1); }
    });
    var ro = null;
    var api = {
      el: root, state: state,
      open: function (i) {
        root.hidden = false; clearTimeout(preT); if (i != null) state.i = i; lastI = -1; shownTotal = null; render(false);
        if (!cfg.ephemeral) try { localStorage.setItem('tl:walk-seen:' + (cfg.storeKey || 'x'), '1'); } catch (e) {}
        if (!ro && window.ResizeObserver) { ro = new ResizeObserver(function () { if (!root.hidden && lastView) drawTable(lastView, false); }); ro.observe($('.tlw-scroll')); }
        setTimeout(function () { var n = $('[data-a=next]'); if (n) n.focus({ preventScroll: true }); }, 30);
      },
      close: function () { play(false); root.hidden = true; if (cfg.onClose) cfg.onClose(); },
      seen: function () { try { return !!localStorage.getItem('tl:walk-seen:' + (cfg.storeKey || 'x')); } catch (e) { return true; } },
      go: go,
      destroy: function () { play(false); if (ro) ro.disconnect(); window.removeEventListener('message', onMsg); root.remove(); }
    };
    /* the shell can open the walk: Tracer posts {tl:'open', sub:'walk'} */
    function onMsg(e) { if (e.source === window.parent && e.data && e.data.tl === 'open' && e.data.sub === 'walk') api.open(0); }
    if (!cfg.ephemeral) window.addEventListener('message', onMsg);
    /* "Ask a question here" (shared/ask.js, when the page loads it): pins questions to this walk's steps */
    if (window.TLAsk) try { window.TLAsk.forWalk(api, cfg); } catch (e) {}
    return api;
  }
  window.TLWalk = { create: create, fmt: fmt, esc: esc, pfx: pfx, ICON: ICON };
})();
