/* Blueline layer: Trends 2024 to 2028. A story in chapters: each chapter changes the drawing from "before" to "after"
   (copies fade to outlines, new tables and agents appear, nightly links turn live, data flows back out) and the changes
   add up, so the last step shows the whole stack as it may look in 2028. Data: blueline-models/lumina-trends.json
   (chapters, captions, what is seen today and what is projected, sources). Works in 3D and 2D; reduced motion cuts. */
(function () {
  if (!window.BL) return;
  const ACC = '#0355f3', INK = '#020d23', MUTE = '#5a657a';
  const T_BEFORE = 1100, T_ANIM = 2400, T_HOLD = 5600, T_END = 7000;
  const css = document.createElement('style'); css.id = 'bl-trends-css';
  css.textContent =
    '.tr-now{--p:var(--trp,1)}.tr-done{--p:1}' +
    /* blocks that turn into shared outlines, and the focus on what the chapter is about */
    '.g .box.tr-gh{opacity:calc(1 - .62*var(--p))}.g .box.tr-gh polygon{stroke-dasharray:3 2;fill-opacity:calc(1 - .8*var(--p))}' +
    '.g .lab.tr-gh,.g .labm.tr-gh{opacity:calc(1 - .45*var(--p))}' +
    '.g.tr-f .box:not(.tr-in),.g.tr-f .gbx:not(.tr-in){opacity:.38;transition:opacity .4s}.g.tr-f .drop:not(.tr-in){opacity:.18;transition:opacity .4s}' +
    '.g.tr-f .lab:not(.tr-in),.g.tr-f .labm:not(.tr-in){opacity:.4}.g .drop.tr-rs{opacity:calc(1 - var(--p))}' +
    /* new pieces */
    '.tr-nb{opacity:var(--p)}.tr-nb .tr-body{fill:#eef3fe;stroke:' + ACC + ';stroke-width:.9;stroke-linejoin:round}.tr-nb .tr-top{fill:#fff;stroke:' + ACC + ';stroke-width:.9;stroke-linejoin:round}' +
    '.tr-nb.tr-proj .tr-body,.tr-nb.tr-proj .tr-top,.tr-ag.tr-proj .tr-hex{stroke-dasharray:3 2}' +
    '.tr-lab{font:500 8.5px/1 sans-serif;fill:' + INK + ';paint-order:stroke;stroke:#fff;stroke-width:3px;stroke-linejoin:round;pointer-events:none}' +
    '.tr-lab .tr-sub{font-weight:400;font-size:7.5px;fill:' + MUTE + '}' +
    '.tr-slab{opacity:var(--p)}.tr-slab .tr-plate{fill:rgba(3,85,243,.06);stroke:' + ACC + ';stroke-width:.8;stroke-dasharray:4 3}.tr-slab .tr-band{fill:rgba(3,85,243,.16);stroke:' + ACC + ';stroke-width:.7}' +
    '.tr-slab-t{font:500 7.5px/1 sans-serif;letter-spacing:.08em;fill:' + ACC + ';paint-order:stroke;stroke:#fff;stroke-width:3px;pointer-events:none}' +
    '.tr-ln{fill:none;stroke:' + ACC + ';stroke-width:1.3;stroke-linecap:round;opacity:var(--p)}.tr-ln.tr-s-shared{stroke-dasharray:4 3;stroke-width:1.1}' +
    '.tr-ln.tr-s-out{stroke:#0a3fb0}.tr-ln.tr-proj{stroke-dasharray:2 3}' +
    '.tr-ln.tr-gone{stroke:' + MUTE + ';stroke-width:1;stroke-dasharray:2 3;opacity:calc(1 - var(--p))}.tr-gone-t{opacity:calc(1 - var(--p))}' +
    '.tr-end{fill:#fff;stroke:' + ACC + ';stroke-width:1;opacity:var(--p)}.tr-ln.tr-done{opacity:.55;stroke-width:1}.tr-riser.tr-done .tr-shaft{opacity:.18}' +
    '.tr-key circle{fill:#fff;stroke:' + ACC + ';stroke-width:1}.tr-key text{font:500 8px/1 sans-serif;fill:' + ACC + ';pointer-events:none}.tr-key path{fill:none;stroke:' + ACC + ';stroke-width:.7}' +
    '.tr-keys{display:grid;grid-template-columns:20px 1fr;gap:4px 8px;margin:0;font-size:12px;line-height:16px}.tr-keys b{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;border-radius:50%;box-shadow:inset 0 0 0 1px ' + ACC + ';color:' + ACC + ';font-weight:500;font-size:10px}' +
    '.tr-pk{fill:' + ACC + ';opacity:var(--p);pointer-events:none}.tr-pk.tr-s-out{fill:#fff;stroke:#0a3fb0;stroke-width:1.2}' +
    '.tr-tag{pointer-events:none}.tr-tag text{font:500 8px/1 sans-serif;paint-order:stroke;stroke:#fff;stroke-width:3px;stroke-linejoin:round}' +
    '.tr-tb{fill:' + MUTE + ';opacity:calc(1 - var(--p))}.tr-ta{fill:' + ACC + ';opacity:var(--p)}.tr-tag.tr-done{opacity:.5}' +
    '.tr-ag{opacity:var(--p)}.tr-ag .tr-hex{fill:#fff;stroke:' + ACC + ';stroke-width:1.3}.tr-ag .tr-spark{fill:none;stroke:' + ACC + ';stroke-width:1.2;stroke-linecap:round;stroke-linejoin:round}' +
    '.tr-riser{opacity:var(--p)}.tr-riser .tr-shaft{fill:none;stroke:' + ACC + ';stroke-width:3.2;stroke-linecap:round;opacity:.28}.tr-riser .tr-core{fill:none;stroke:' + ACC + ';stroke-width:1.1;stroke-linecap:round}' +
    '.tr-riser .tr-tap{fill:none;stroke:' + ACC + ';stroke-width:.9;stroke-dasharray:1.5 2.5}' +
    /* controls, caption and pane */
    '.tr-ctl{display:inline-flex;flex-wrap:wrap;align-items:center;gap:8px}.tr-yr{display:inline-flex;align-items:center;gap:8px}' +
    '.tr-yr input{width:150px;accent-color:' + ACC + '}.tr-yv{font:500 12px/16px sans-serif;min-width:118px;font-variant-numeric:tabular-nums}' +
    '.tr-chip{display:inline-flex;align-items:center;height:20px;padding:0 6px;border-radius:4px;font-size:12px;line-height:16px;font-weight:500;background:#eef3fe;color:#013496}' +
    '.tr-chip.proj{background:#fff;color:#013496;box-shadow:inset 0 0 0 1px #95b9ff;background-image:repeating-linear-gradient(135deg,rgba(3,85,243,.07) 0 3px,transparent 3px 6px)}' +
    '#tr-cap .tr-seg{display:inline-flex;border-radius:4px;box-shadow:inset 0 0 0 1px rgba(2,13,35,.12);overflow:hidden}' +
    '#tr-cap .tr-seg button{border:0;background:none;padding:2px 10px;font:500 12px/20px sans-serif;color:' + MUTE + ';cursor:pointer}#tr-cap .tr-seg button[aria-pressed="true"]{background:' + ACC + ';color:#fff}' +
    '#tr-cap .tr-nav{display:flex;flex-wrap:wrap;gap:8px;align-items:center}#tr-cap p{margin:0}#tr-cap .tr-x{margin-left:auto}' +
    '.tr-tbl{width:100%;border-collapse:collapse;font-size:12px;line-height:16px}.tr-tbl td,.tr-tbl th{padding:6px 8px;border-top:1px solid rgba(2,13,35,.08);text-align:left;vertical-align:top}' +
    '.tr-tbl th{font-weight:500;color:' + MUTE + '}.tr-tbl tr[data-trgo]{cursor:pointer}.tr-tbl tr[data-trgo]:hover{background:rgba(2,13,35,.03)}.tr-tbl tr.on{background:#eef3fe}' +
    '.tr-src{margin:4px 0 0;padding-left:18px}.tr-src li{margin:2px 0}.tr-src a{color:' + ACC + '}' +
    '@media(prefers-reduced-motion:reduce){.g.tr-f .box,.g.tr-f .drop{transition:none}}';
  document.head.appendChild(css);

  const L = { id: 'trends', name: 'Trends 2024 to 2028', icon: '<path d="M2 12.5l3.8-4 2.9 2.6L14 5"/><path d="M10.5 5H14v3.5"/>',
    data: null, cur: -1, p: 1, an: null, play: null, raf: 0, pk: [], pkBase: 0, pkEls: [], fx: null, capOff: false, np: {}, firstCam: true };
  const esc = (s) => BL.esc(s == null ? '' : String(s));
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const N = () => (L.data ? L.data.chapters.length : 0);
  const chap = (i) => L.data && L.data.chapters[i];
  const proj = (c) => c && c.year >= 2027;
  const active = () => !!(L.data && BL.on('trends') && BL.sheet === 'axo' && BL.svg);
  const yearText = (i) => i < 0 ? L.data.start.year + ' · today' : i >= N() ? L.data.end.year + ' · projected' : chap(i).year + (proj(chap(i)) ? ' · projected' : ' · seen today');
  const statusOf = (i) => (i < L.cur || L.cur >= N() ? 'tr-done' : i === L.cur ? 'tr-now' : '');

  /* ---------- data ---------- */
  L.load = async () => {
    L.data = null; L.cur = -1; L.p = 1; L.an = null; L.play = null; L.fx = null;
    const tryF = async (f) => { try { const r = await fetch(f); return r.ok ? await r.json() : null; } catch (e) { return null; } };
    /* every Lumina model shares one story (unknown blocks are skipped); other models only if they ship their own file */
    const j = await tryF(/^lumina/.test(BL.modelId || '') ? TracerConfig.samples.trends : BL.modelFile('trends'));
    if (j && Array.isArray(j.chapters)) L.data = j;
  };

  /* what each chapter does to the existing drawing: outlines, re-styled links and the blocks it is about */
  function effects() {
    const key = L.cur + '|' + BL.modelId; if (L.fx && L.fx.key === key && L.fx.M === BL.M) return L.fx;
    const fx = { key, M: BL.M, ghost: {}, edges: {}, focus: new Set() }, last = Math.min(L.cur, N() - 1);
    for (let i = 0; i <= last; i++) { const c = chap(i), cls = statusOf(i);
      (c.ops || []).forEach((o) => {
        if (o.op === 'ghost') o.ids.forEach((id) => { if (BL.by[id]) fx.ghost[id] = cls; });
        if (o.op === 'restyle') { const pairs = (o.pairs || []).slice(); (o.into || []).forEach((b) => { const n = BL.by[b]; if (n) n.deps.forEach((a) => pairs.push([a, b])); });
          pairs.forEach((q) => { if (BL.by[q[0]] && BL.by[q[1]]) fx.edges[q[0] + '>' + q[1]] = { style: o.style, cls, proj: !!o.proj }; }); }
      });
      if (i === L.cur) { (c.cam || []).forEach((id) => fx.focus.add(id)); (c.ops || []).forEach((o) => { ['a', 'b', 'at', 'near'].forEach((k) => { if (o[k]) fx.focus.add(o[k]); }); (o.ids || o.into || o.taps || []).forEach((id) => fx.focus.add(id)); (o.pairs || []).forEach((q) => { fx.focus.add(q[0]); fx.focus.add(q[1]); }); }); }
    }
    L.fx = fx; return fx;
  }

  /* ---------- geometry: everything goes through BL.iso so it follows the camera, the 3D/2D morph and split systems ---------- */
  const mix = (a, b) => a + (b - a) * (BL.morph || 0);
  const hull = (ps) => { const p = ps.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
    p.forEach((q) => { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); });
    for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
    return lo.slice(0, -1).concat(up.slice(0, -1)); };
  const poly = (cls, ps) => '<polygon class="' + cls + '" points="' + ps.map(BL.pt).join(' ') + '"/>';
  function prism(x, y, z, w, d, h) { const iso = BL.iso, B = [iso(x, y, z), iso(x + w, y, z), iso(x + w, y + d, z), iso(x, y + d, z)], T = [iso(x, y, z + h), iso(x + w, y, z + h), iso(x + w, y + d, z + h), iso(x, y + d, z + h)];
    return { body: hull(B.concat(T)), top: T, tc: iso(x + w / 2, y + d / 2, z + h) }; }
  function resolve() { /* positions of the new pieces for every chapter drawn so far, in model space */
    const np = {}, last = Math.min(L.cur, N() - 1), A = BL.AXO;
    for (let i = 0; i <= last; i++) (chap(i).ops || []).forEach((o) => {
      if (o.op === 'node') { const p = A.pos[o.near]; if (!p || !BL.by[o.near]) return; const h = o.shape === 'flat' ? 3 : o.shape === 'engine' ? 16 : 12;
        np[o.id] = { x: p.x + mix(o.dx || 0, o.dx2 != null ? o.dx2 : (o.dz ? 34 : o.dx || 0)), y: o.y2 != null ? mix(p.y + (o.dy || 0), o.y2) : p.y + mix(o.dy || 0, o.dy2 != null ? o.dy2 : o.dy || 0), z: p.z + (o.dz || 0), f: p.f, h, o, i }; }
      if (o.op === 'agent') { const pid = String(o.near).slice(2), q = A.ppl && A.ppl[pid]; if (!q || A.pf < 0) return; np[o.id] = { x: q.x + (o.dx || 0), y: q.y + (o.dy || 0), z: q.z, f: A.pf, agent: true, o, i }; }
      if (o.op === 'riser') { const fs = (o.taps || []).filter((id) => A.pos[id] && BL.by[id]).map((id) => A.pos[id].f); if (!fs.length) return;
        np[o.id] = { riser: true, x: -26, y: 36, f0: Math.min(...fs), f1: Math.max(...fs), o, i }; }
    });
    L.np = np; return np; }
  function ep(ref) { /* screen point of a link end */
    if (!ref) return null; const np = L.np[ref];
    if (np && np.riser) { const f = BL.AXO.floors[np.f1]; return f ? BL.iso(np.x, np.y, f.z + 40) : null; }
    if (np && np.agent) { const a = BL.iso(np.x, np.y, np.z); return [a[0], a[1]]; }
    if (np) return BL.iso(np.x + 7, np.y + 7, np.z + np.h);
    if (ref.slice(0, 2) === 'p:') return BL.personPt ? BL.personPt(ref.slice(2)) : null;
    return BL.by[ref] ? BL.blockTop(ref) : null; }
  function curve(a, b) { const dy = b[1] - a[1];
    if (Math.abs(dy) > 40) { const h = dy * 0.5; return [a, [a[0], a[1] + h], [b[0], b[1] - h], b]; }
    const lift = 14 + Math.hypot(b[0] - a[0], dy) * 0.2; return [a, [a[0], a[1] - lift], [b[0], b[1] - lift], b]; }
  const bz = (c, t) => { const u = 1 - t; return [u * u * u * c[0][0] + 3 * u * u * t * c[1][0] + 3 * u * t * t * c[2][0] + t * t * t * c[3][0], u * u * u * c[0][1] + 3 * u * u * t * c[1][1] + 3 * u * t * t * c[2][1] + t * t * t * c[3][1]]; };
  const dOf = (c) => 'M' + BL.pt(c[0]) + 'C' + BL.pt(c[1]) + ' ' + BL.pt(c[2]) + ' ' + BL.pt(c[3]);
  /* an arc-length table so packets move at an even speed along the curve */
  function track(c) { const S = 24, ts = [0], ls = [0]; let prev = c[0], len = 0; for (let k = 1; k <= S; k++) { const q = bz(c, k / S); len += Math.hypot(q[0] - prev[0], q[1] - prev[1]); ts.push(k / S); ls.push(len); prev = q; } return { c, ts, ls, len }; }
  function at(tk, s) { const want = s * tk.len, ls = tk.ls; let k = 1; while (k < ls.length - 1 && ls[k] < want) k++; const f = (want - ls[k - 1]) / Math.max(1e-6, ls[k] - ls[k - 1]); return bz(tk.c, tk.ts[k - 1] + (tk.ts[k] - tk.ts[k - 1]) * clamp(f)); }
  function packets(c, style, cls, out) { if (style !== 'live' && style !== 'out') return ''; const tk = track(c); if (tk.len < 8) return '';
    const n = /tr-done/.test(cls) ? 1 : Math.max(1, Math.min(4, Math.round(tk.len / 90))), i = L.pk.length; L.pk.push({ tk, dur: Math.max(1600, tk.len * 16), n });
    let s = ''; for (let j = 0; j < n; j++) { const q = at(tk, reduced() ? (j + 0.5) / n : ((performance.now() / L.pk[i].dur) + j / n) % 1); s += '<circle class="tr-pk tr-s-' + style + ' ' + cls + '" data-k="' + i + '" data-j="' + j + '" r="' + (style === 'out' ? 2.2 : 2.4) + '" cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '"/>'; }
    out.push(s); return s; }

  /* ---------- drawing ---------- */
  L.drawAxo = () => {
    L.pk = []; L.pkBase = 0; if (!L.data || L.cur < 0) return {};
    const A = BL.AXO, floors = {}, add = (f, s) => { if (A.floors[f]) floors[f] = (floors[f] || '') + s; }, np = resolve(), last = Math.min(L.cur, N() - 1), D = A.floors.length ? A.floors[0].d : 264, m = BL.morph || 0;
    let lines = '', tags = ''; const pks = [];
    let keys = '';
    for (let i = 0; i <= last; i++) { const c = chap(i), cls = statusOf(i), now = cls === 'tr-now';
      if (!now) { const a = ep(c.key || (c.cam || [])[0]); if (a) { const k = [a[0] - 12, a[1] - 16]; keys += '<g class="tr-key"><title>' + esc((i + 1) + '. ' + c.n + ' (' + c.year + ')') + '</title><path d="M' + BL.pt([k[0] + 4, k[1] + 4]) + 'L' + BL.pt(a) + '"/><circle cx="' + k[0].toFixed(1) + '" cy="' + k[1].toFixed(1) + '" r="6.5"/><text x="' + k[0].toFixed(1) + '" y="' + (k[1] + 2.8).toFixed(1) + '" text-anchor="middle">' + (i + 1) + '</text></g>'; } }
      (c.ops || []).forEach((o) => {
        const pc = o.proj ? ' tr-proj' : '';
        if (o.op === 'slab') { const z = (A.zones || []).find((zn) => zn.st === o.over); if (!z) return; const ox = z.ox || 0, oy = z.oy || 0, x0 = z.x0 + ox - 6, x1 = z.x1 + ox + 6;
          if (o.below) { const y0 = mix(8, D - 14) + oy, y1 = mix(D - 8, D - 4) + oy, C = [BL.iso(x0, y0, z.z), BL.iso(x1, y0, z.z), BL.iso(x1, y1, z.z), BL.iso(x0, y1, z.z)]; let lo = 0; C.forEach((q, k) => { if (q[1] > C[lo][1]) lo = k; });
            const dn = (q, d) => [q[0], q[1] + d * (1 - m)], a = C[(lo + 3) % 4], b = C[lo], e = C[(lo + 1) % 4];
            let s = '<g class="tr-slab ' + cls + '">' + poly('tr-plate', C) + (m < 0.98 ? poly('tr-band', [dn(a, 6), dn(b, 6), dn(e, 6), dn(e, 12), dn(b, 12), dn(a, 12)]) : poly('tr-band', C)) + '</g>';
            const lx = mix(b[0], C[0][0] + 4), ly = mix(b[1] + 26, C[3][1] + 10);
            if (now) s += '<text class="tr-slab-t ' + cls + '" style="opacity:var(--p)" x="' + lx.toFixed(1) + '" y="' + ly.toFixed(1) + '" text-anchor="' + (m > 0.5 ? 'start' : 'middle') + '">' + esc(o.n.toUpperCase()) + (o.sub && m < 0.5 ? '<tspan x="' + lx.toFixed(1) + '" dy="1.3em" style="letter-spacing:0;text-transform:none;fill:' + MUTE + '">' + esc(o.sub) + '</tspan>' : '') + '</text>';
            add(z.f, s); return; }
          const dz = o.dz || 30, y0 = mix(8, 2) + oy, y1 = mix(D - 8, 14) + oy, C = [BL.iso(x0, y0, z.z + dz), BL.iso(x1, y0, z.z + dz), BL.iso(x1, y1, z.z + dz), BL.iso(x0, y1, z.z + dz)]; let ti = 0; C.forEach((q, k) => { if (q[1] < C[ti][1]) ti = k; });
          add(z.f, '<g class="tr-slab ' + cls + pc + '">' + poly('tr-plate', C) + '</g>' + (!now ? '' : '<text class="tr-slab-t ' + cls + '" style="opacity:var(--p)" x="' + mix(C[ti][0], C[0][0] + 4).toFixed(1) + '" y="' + (mix(C[ti][1], C[0][1] + 2) - 5).toFixed(1) + '" text-anchor="' + (m > 0.5 ? 'start' : 'middle') + '">' + esc(o.n.toUpperCase()) + '</text>'));
          return; }
        if (o.op === 'node') { const q = np[o.id]; if (!q) return; const g = prism(q.x, q.y, q.z, 14, 14, q.h);
          add(q.f, '<g class="tr-nb ' + cls + pc + '" style="transform:translateY(calc((1 - var(--p)) * -8px))"><title>' + esc(o.n + (o.sub ? ', ' + o.sub : '') + (proj(c) ? ' (projected)' : '')) + '</title>' + poly('tr-body', g.body) + poly('tr-top', g.top) +
            (o.shape === 'engine' ? '<circle cx="' + g.tc[0].toFixed(1) + '" cy="' + g.tc[1].toFixed(1) + '" r="2.6" fill="none" stroke="' + ACC + '" stroke-width=".9"/>' : '') +
            (now ? '<text class="tr-lab" x="' + g.tc[0].toFixed(1) + '" y="' + (g.tc[1] - 9).toFixed(1) + '" text-anchor="middle">' + esc(o.n) + (o.sub ? '<tspan class="tr-sub" x="' + g.tc[0].toFixed(1) + '" dy="-1.15em">' + esc(o.sub) + '</tspan>' : '') + '</text>' : '') + '</g>');
          return; }
        if (o.op === 'agent') { const q = np[o.id]; if (!q) return; const a = BL.iso(q.x, q.y, q.z), hx = [0, 1, 2, 3, 4, 5].map((k) => { const t = Math.PI / 3 * k + Math.PI / 6; return [a[0] + 9.5 * Math.cos(t), a[1] + 9.5 * Math.sin(t)]; });
          add(q.f, '<g class="tr-ag ' + cls + pc + '"><title>' + esc(o.n + ': ' + (o.sub || '') + (o.proj ? ' (projected)' : '')) + '</title>' + poly('tr-hex', hx) + '<path class="tr-spark" d="M' + BL.pt([a[0], a[1] - 4.5]) + 'l1.4 3.1 3.1 1.4-3.1 1.4-1.4 3.1-1.4-3.1-3.1-1.4 3.1-1.4z"/>' +
            (now ? '<text class="tr-lab" x="' + a[0].toFixed(1) + '" y="' + (a[1] + 20).toFixed(1) + '" text-anchor="middle">' + esc(o.n) + '<tspan class="tr-sub" x="' + a[0].toFixed(1) + '" dy="1.2em">' + esc(o.sub || '') + '</tspan></text>' : '') + '</g>');
          return; }
        if (o.op === 'riser') { const q = np[o.id]; if (!q) return; const fl = A.floors, pts = []; for (let f = q.f0; f <= q.f1; f++) { if (fl[f]) pts.push(BL.iso(q.x, q.y, fl[f].z + 10)); } if (fl[q.f1]) pts.push(BL.iso(q.x, q.y, fl[q.f1].z + 40));
          if (pts.length < 2) return; const d = 'M' + pts.map(BL.pt).join('L'); let taps = '';
          (o.taps || []).forEach((id) => { const p = A.pos[id]; if (!p || !BL.by[id]) return; const a = BL.iso(q.x, q.y, fl[p.f].z + 10), b = BL.blockTop(id); if (!b) return; taps += '<path class="tr-tap" d="' + dOf(curve(a, b)) + '"/><circle class="tr-end" cx="' + a[0].toFixed(1) + '" cy="' + a[1].toFixed(1) + '" r="2.2"/>'; });
          const top = pts[pts.length - 1];
          lines += '<g class="tr-riser ' + cls + '"><title>' + esc(o.n + ': ' + (o.sub || '')) + '</title><path class="tr-shaft" d="' + d + '"/><path class="tr-core" d="' + d + '"/>' + taps + '<circle class="tr-end" cx="' + top[0].toFixed(1) + '" cy="' + top[1].toFixed(1) + '" r="3"/>' +
            (now ? '<text class="tr-lab" x="' + (top[0] - 8).toFixed(1) + '" y="' + (top[1] - 2).toFixed(1) + '" text-anchor="end">' + esc(o.n) + '<tspan class="tr-sub" x="' + (top[0] - 8).toFixed(1) + '" dy="1.2em">' + esc(o.sub || '') + '</tspan></text>' : '') + '</g>';
          return; }
        if (o.op === 'link' || o.op === 'gone') { if (o.op === 'gone' && cls !== 'tr-now') return; const a = ep(o.a), b = ep(o.b); if (!a || !b) return; const cv = curve(a, b);
          if (o.op === 'gone') { const mid = bz(cv, 0.5); lines += '<path class="tr-ln tr-gone ' + cls + '" d="' + dOf(cv) + '"/>' + (o.lab ? '<text class="tr-lab tr-gone-t ' + cls + '" style="font-weight:400;fill:' + MUTE + '" x="' + mid[0].toFixed(1) + '" y="' + (mid[1] - 4).toFixed(1) + '" text-anchor="middle">' + esc(o.lab) + '</text>' : ''); return; }
          lines += '<path class="tr-ln tr-s-' + o.style + ' ' + cls + pc + '" d="' + dOf(cv) + '"/>' + (o.style === 'shared' ? '<circle class="tr-end ' + cls + '" cx="' + b[0].toFixed(1) + '" cy="' + b[1].toFixed(1) + '" r="1.8"/>' : '');
          packets(cv, o.style, cls + pc, pks); return; }
        if (o.op === 'tag') { if (!now) return; const a = ep(o.at); if (!a) return; const person = o.at.slice(0, 2) === 'p:', y = a[1] - (person ? 19 : 12);
          tags += '<g class="tr-tag ' + cls + '" transform="translate(' + a[0].toFixed(1) + ' ' + y.toFixed(1) + ')">' + (cls === 'tr-now' ? '<text class="tr-tb" text-anchor="middle">' + esc(o.before) + '</text>' : '') + '<text class="tr-ta" text-anchor="middle">' + esc(o.after) + '</text></g>'; }
      });
    }
    L.pkBase = L.pk.length;
    return { floors, overlay: '<g class="tr-ov">' + lines + '<g class="tr-dyn"></g>' + pks.join('') + tags + keys + '</g>' };
  };

  /* after each render: outline the shared blocks, swap re-styled links for live ones, focus the chapter */
  L.paint = (svg) => {
    if (!svg || !L.data) return; const g = svg.querySelector('.g'); if (!g) return;
    const on = BL.on('trends') && L.cur >= 0, fx = on ? effects() : null, focus = on && L.cur < N() && !BL.tour ? fx.focus : null;
    g.style.setProperty('--trp', L.p.toFixed(3)); g.classList.toggle('tr-f', !!(focus && focus.size));
    svg.querySelectorAll('.box,.gbx').forEach((el) => { const id = el.dataset.id, gh = on && fx.ghost[id], ms = BL.mem ? BL.mem(id) : [];
      el.classList.toggle('tr-gh', !!gh); el.classList.toggle('tr-done', gh === 'tr-done'); el.classList.toggle('tr-now', gh === 'tr-now');
      el.classList.toggle('tr-in', !!(focus && (focus.has(id) || ms.some((n) => focus.has(n.id))))); });
    svg.querySelectorAll('.lab,.labm').forEach((el) => { const id = el.dataset.id, gh = on && fx.ghost[id]; el.classList.toggle('tr-gh', !!gh); el.classList.toggle('tr-done', gh === 'tr-done'); el.classList.toggle('tr-now', gh === 'tr-now'); el.classList.toggle('tr-in', !!(focus && focus.has(id))); });
    const dyn = svg.querySelector('.tr-dyn'); if (dyn) dyn.innerHTML = ''; L.pk.length = L.pkBase; let add = '';
    const em = (BL.DG && BL.DG.em) || {};
    svg.querySelectorAll('.drop').forEach((el) => { const e = em[el.dataset.e], pairs = e ? e.pairs || [] : []; let hit = null, inF = false;
      if (on) pairs.forEach((q) => { if (fx.edges[q]) hit = fx.edges[q]; if (focus) { const ab = q.split('>'); if (focus.has(ab[0]) && focus.has(ab[1])) inF = true; } });
      el.classList.toggle('tr-rs', !!hit); el.classList.toggle('tr-now', !!hit && hit.cls === 'tr-now'); el.classList.toggle('tr-done', !!hit && hit.cls === 'tr-done'); el.classList.toggle('tr-in', !!(hit || inF));
      if (hit && dyn && hit.style !== 'none') { const v = (el.getAttribute('d') || '').match(/-?\d+(\.\d+)?/g); if (!v || v.length < 8) return; const c = [[+v[0], +v[1]], [+v[2], +v[3]], [+v[4], +v[5]], [+v[6], +v[7]]], k = hit.cls + (hit.proj ? ' tr-proj' : '');
        add += '<path class="tr-ln tr-s-' + hit.style + ' ' + k + '" d="' + dOf(c) + '"/>'; const o = []; packets(c, hit.style, k, o); add += o.join(''); } });
    if (dyn && add) dyn.innerHTML = add;
    L.pkEls = on ? Array.from(svg.querySelectorAll('.tr-pk')) : []; kick();
    /* a host tour has its own caption: step aside while it runs, come back after */
    const cap = document.getElementById('tr-cap'); if (BL.tour) { if (cap) cap.remove(); } else if (!cap && on && !L.capOff && BL.on('trends')) caption();
  };

  /* ---------- the clock: chapter transitions, play, packets ---------- */
  function kick() { if (!L.raf && active() && (L.an || L.play || (L.pkEls.length && !reduced()))) L.raf = requestAnimationFrame(tick); }
  function tick(now) {
    L.raf = 0; if (!active()) { if (L.play) pause(); return; }
    if (L.an) { const k = L.an.dur ? clamp((now - L.an.t0) / L.an.dur) : 1; L.p = L.an.from + (L.an.to - L.an.from) * ease(k); if (k >= 1) L.an = null; }
    if (L.play && !BL.tour) { const P = L.play, el = now - P.t0;
      if (P.ph === 'before' && el > T_BEFORE) { P.ph = 'anim'; P.t0 = now; animate(1); }
      else if (P.ph === 'anim' && !L.an) { P.ph = 'hold'; P.t0 = now; }
      else if (P.ph === 'hold' && el > (L.cur >= N() ? T_END : T_HOLD)) { if (L.cur >= N()) { pause(true); } else { go(L.cur + 1, { play: true }); } } }
    const g = BL.svg.querySelector('.g'); if (g) g.style.setProperty('--trp', L.p.toFixed(3));
    if (!reduced()) L.pkEls.forEach((el) => { const P = L.pk[+el.dataset.k]; if (!P) return; const q = at(P.tk, ((now / P.dur) + (+el.dataset.j) / P.n) % 1); el.setAttribute('cx', q[0].toFixed(1)); el.setAttribute('cy', q[1].toFixed(1)); });
    kick(); }
  function animate(to) { L.an = { from: L.p, to, t0: performance.now(), dur: reduced() ? 0 : Math.abs(to - L.p) * T_ANIM }; kick(); }
  const frame = () => { if (BL.frame) BL.frame(); else BL.redraw(); };

  /* go to chapter i (-1 = today, N = 2028): o.play keeps playing, o.instant shows the "after" straight away */
  function go(i, o) {
    o = o || {}; if (!L.data) return; i = Math.max(-1, Math.min(N(), i)); const prev = L.cur; L.cur = i; L.fx = null; L.an = null; L.capOff = false;
    const isCh = i >= 0 && i < N(); L.p = isCh && !o.instant ? 0 : 1;
    if (L.play && !o.play) L.play = null; if (o.play) L.play = { ph: isCh ? 'before' : 'hold', t0: performance.now() };
    if (isCh && !o.instant && !o.play) setTimeout(() => { if (L.cur === i && !L.play && L.p === 0) animate(1); }, reduced() ? 0 : 500);
    frame(); camera(prev); caption(); sync(); kick();
  }
  function camera(prev) {
    if (!BL.camera || !active()) return; const fresh = L.firstCam; L.firstCam = false;
    if (L.cur < 0 || L.cur >= N()) { BL.camera.release(); L.firstCam = true; return; }
    const ids = [], points = [], people = [], np = resolve();
    (chap(L.cur).cam || []).forEach((r) => { if (r.slice(0, 2) === 'p:') { if (BL.AXO.ppl && BL.AXO.ppl[r.slice(2)]) people.push(r.slice(2)); } else if (np[r]) { const q = np[r]; if (q.riser) { const f = BL.AXO.floors[q.f1]; if (f) points.push([q.x, q.y, f.z + 40], [q.x, q.y, BL.AXO.floors[q.f0].z]); } else points.push([q.x + 7, q.y + 7, q.z]); } else if (BL.by[r]) ids.push(r); });
    BL.camera.follow({ ids, points, people }, { fresh: fresh || prev < 0, pad: 70, minW: 560, dur: 1300 });
  }
  function play() { if (!L.data) return; if (L.play) { pause(); return; } L.firstCam = true; go(L.cur >= N() || L.cur < 0 ? 0 : L.cur + 1, { play: true }); }
  function pause(ended) { L.play = null; if (ended && BL.camera) { BL.camera.release(); L.firstCam = true; } sync(); caption(); }

  /* ---------- controls, caption, pane, sources ---------- */
  function optHtml() { return '<option value="-1">' + esc(L.data.start.year + ' · ' + L.data.start.n) + '</option>' + L.data.chapters.map((c, i) => '<option value="' + i + '">' + (i + 1) + '. ' + esc(c.n) + ' (' + c.year + ')</option>').join('') + '<option value="' + N() + '">' + esc(L.data.end.year + ' · ' + L.data.end.n) + '</option>'; }
  L.ctl = () => {
    if (!L.data) return '<span class="small">No trends file for this model</span>';
    const first = L.data.chapters.findIndex(proj), sp = first < 0 ? 100 : ((first + 0.5) / (N() + 1)) * 100;
    return '<span class="tr-ctl"><button class="button button-secondary" id="tr-play">' + (L.play ? 'Pause' : L.cur >= 0 && L.cur < N() ? 'Play on' : 'Play the trends') + '</button>' +
      '<span class="text-input"><select id="tr-pick" aria-label="Chapter">' + optHtml() + '</select></span>' +
      '<span class="tr-yr"><input type="range" id="tr-yr" min="-1" max="' + N() + '" step="1" value="' + L.cur + '" aria-label="Year, 2024 to 2028 (projected)" style="background:linear-gradient(90deg,transparent ' + sp.toFixed(0) + '%,rgba(3,85,243,.12) ' + sp.toFixed(0) + '%)"><span class="tr-yv" id="tr-yv">' + esc(yearText(L.cur)) + '</span></span>' +
      '<button class="button button-ghost" id="tr-srcb">Sources</button>' +
      (L.data.model && BL.modelId !== L.data.model && document.querySelector('#model option[value="' + L.data.model + '"]') ? '<button class="button button-ghost" id="tr-model">Use the live Lumina model</button>' : '') + '</span>';
  };
  function sync() { const s = document.getElementById('tr-pick'); if (s) s.value = String(L.cur); const r = document.getElementById('tr-yr'); if (r) r.value = String(L.cur); const v = document.getElementById('tr-yv'); if (v && L.data) v.textContent = yearText(L.cur);
    const b = document.getElementById('tr-play'); if (b) b.textContent = L.play ? 'Pause' : L.cur >= 0 && L.cur < N() ? 'Play on' : 'Play the trends';
    document.querySelectorAll('.tr-tbl tr[data-trgo]').forEach((tr) => tr.classList.toggle('on', +tr.dataset.trgo === L.cur)); }
  function caption() {
    const fig = BL.fig; if (!fig) return; let c = document.getElementById('tr-cap');
    if (!L.data || !BL.on('trends') || BL.sheet !== 'axo' || BL.tour || L.capOff) { if (c) c.remove(); return; }
    if (!c) { c = document.createElement('div'); c.className = 'tcap'; c.id = 'tr-cap'; c.setAttribute('aria-live', 'polite'); fig.appendChild(c); }
    const i = L.cur, isCh = i >= 0 && i < N(), ch = isCh ? chap(i) : null, n = N();
    const bar = '<div class="tbar">' + L.data.chapters.map((x, k) => '<i class="' + (k <= i ? 'on' : '') + '"></i>').join('') + '</div>';
    const chip = isCh ? '<span class="tr-chip' + (proj(ch) ? ' proj' : '') + '">' + (proj(ch) ? 'Projected' : 'Seen today') + '</span>' : i >= n ? '<span class="tr-chip proj">Projected</span>' : '<span class="tr-chip">Today</span>';
    const head = '<div class="row" style="gap:8px;align-items:center"><span class="col-title">' + (isCh ? ch.year + ' &middot; ' + (i + 1) + ' of ' + n : i < 0 ? L.data.start.year : L.data.end.year) + '</span>' + chip + '<button class="button button-ghost icon-btn tr-x" id="tr-capx" aria-label="Hide the caption" title="Hide the caption">&times;</button></div>';
    const title = '<div class="section-title">' + esc(isCh ? ch.n : i < 0 ? L.data.start.n : L.data.end.n) + '</div>';
    const body = '<p>' + esc(isCh ? ch.says : i < 0 ? L.data.start.says : L.data.end.says) + '</p>' + (i >= n ? '<div class="tr-keys">' + L.data.chapters.map((x, k) => '<b>' + (k + 1) + '</b><span>' + esc(x.n) + ' <span class="small">' + x.year + '</span></span>').join('') + '</div>' : '');
    const tgt = L.an ? L.an.to : L.p, ba = isCh ? '<div class="tr-seg" role="group" aria-label="Before or after"><button data-trba="0" aria-pressed="' + (tgt < 0.5) + '">Before</button><button data-trba="1" aria-pressed="' + (tgt >= 0.5) + '">After</button></div>' : '';
    const nav = '<div class="tr-nav"><button class="button button-ghost" data-trnav="-1"' + (i < 0 ? ' disabled' : '') + '>Back</button><button class="button button-secondary" data-trnav="play">' + (L.play ? 'Pause' : i >= n ? 'Play again' : i < 0 ? 'Play' : 'Play on') + '</button><button class="button button-ghost" data-trnav="1"' + (i >= n ? ' disabled' : '') + '>Next</button>' + ba + '<button class="button button-ghost" data-trnav="src">Sources</button></div>';
    c.innerHTML = (isCh ? bar : '') + head + title + body + nav;
    c.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
      if (b.id === 'tr-capx') { L.capOff = true; caption(); return; }
      if (b.dataset.trba != null) { L.play = null; animate(+b.dataset.trba); caption(); sync(); return; }
      const v = b.dataset.trnav; if (v === 'play') play(); else if (v === 'src') sources(); else if (v) go(L.cur + (+v), { instant: +v < 0 }); };
  }
  function sources() {
    const li = (a) => (a || []).map((x) => '<li>' + esc(x) + '</li>').join('');
    BL.side('<div class="kind"><span class="chip">Trends</span><span class="small">as of ' + esc(L.data.asOf) + '</span></div><div style="font-size:22px;line-height:32px;font-weight:500">' + esc(L.data.name) + '</div><p style="margin:0">' + esc(L.data.note) + '</p>' +
      L.data.chapters.map((c, i) => '<div><div class="col-title">' + (i + 1) + '. ' + esc(c.n) + ' &middot; ' + c.year + (proj(c) ? ' (projected)' : '') + '</div>' +
        '<p class="small" style="margin:4px 0 0">Seen today</p><ul class="tr-src">' + li(c.seen) + '</ul><p class="small" style="margin:4px 0 0">Projected</p><ul class="tr-src">' + li(c.projected) + '</ul>' +
        '<p class="small" style="margin:4px 0 0">Sources</p><ul class="tr-src">' + (c.sources || []).map((s) => '<li><a href="' + esc(s.u) + '" target="_blank" rel="noopener noreferrer">' + esc(s.t) + '</a></li>').join('') + '</ul></div>').join(''));
  }
  L.pane = () => {
    if (!L.data) return '';
    const rows = L.data.chapters.map((c, i) => '<tr data-trgo="' + i + '"' + (i === L.cur ? ' class="on"' : '') + '><td>' + (i + 1) + '</td><td style="font-weight:500">' + esc(c.n) + '</td><td>' + c.year + '</td><td><span class="tr-chip' + (proj(c) ? ' proj' : '') + '">' + (proj(c) ? 'Projected' : 'Seen today') + '</span></td><td>' + esc(c.says) + '</td><td>' + (c.sources || []).map((s, k) => '<a href="' + esc(s.u) + '" target="_blank" rel="noopener noreferrer" title="' + esc(s.t) + '">[' + (k + 1) + ']</a>').join(' ') + '</td></tr>').join('');
    return BL.pane('trends', 'Trends 2024 to 2028', N() + ' chapters, seen today and projected', '<table class="tr-tbl"><thead><tr><th>#</th><th>Chapter</th><th>Year</th><th></th><th>What changes</th><th>Sources</th></tr></thead><tbody>' + rows + '</tbody></table><p class="small" style="margin:8px 0 0">' + esc(L.data.note) + '</p>');
  };
  L.bind = ({ fig }) => {
    if (!L.data || !BL.on('trends')) { if (L.play) L.play = null; L.pkEls = []; const c = document.getElementById('tr-cap'); if (c) c.remove(); return; }
    const $ = (id) => document.getElementById(id);
    if ($('tr-play')) $('tr-play').onclick = play;
    if ($('tr-pick')) { $('tr-pick').value = String(L.cur); $('tr-pick').onchange = (e) => go(+e.target.value, { instant: false }); }
    if ($('tr-yr')) $('tr-yr').oninput = (e) => go(+e.target.value, { instant: true });
    if ($('tr-srcb')) $('tr-srcb').onclick = sources;
    if ($('tr-model')) $('tr-model').onclick = () => { const s = document.getElementById('model'); s.value = L.data.model; s.dispatchEvent(new Event('change')); };
    document.querySelectorAll('.tr-tbl tr[data-trgo]').forEach((tr) => { tr.onclick = (e) => { if (e.target.closest('a')) return; go(+tr.dataset.trgo, {}); }; });
    if (fig && BL.sheet === 'axo') caption(); else { const c = document.getElementById('tr-cap'); if (c) c.remove(); }
    sync(); kick();
  };
  BL.add(L);
})();
