/* Tracer: the Pigment-style calculator from Formula Lens, without the 3D, so any tab can calculate a small model.
   Built by tools/build_calc.py from apps/formula-lens.html. Do not edit the calculator part here: change Formula Lens and rebuild.
   It covers part of Pigment's formula language on small models. Pigment stays the final word.

   PigmentCalc.run({ dimensions, blocks }, ['Block name', ...]) -> { values: { name: cube }, cells }
   Throws { message, block } when any formula, at any depth, uses something the calculator does not cover: callers must
   show that as "not checked", never as a pass. No storage, no network, no DOM. */
(function (root) {
'use strict';
const BLOCK_HUES = ['#8a72d8','#7d7896','#9b86e0','#6f63a8','#8f84b4','#7a68c8','#8a87a0','#a08fd6','#6c5fb0','#8579b8'];
let M = null; // normalized model
const DIM_BLUE = '#2f6bff';

function normalizeModel(J){
  if (!J || typeof J !== 'object' || !J.dimensions || !J.blocks) throw new Error('The JSON needs "dimensions" and "blocks" objects.');
  const out = { name: J.name || 'Untitled model', dims: {}, blocks: {}, start: J.start };
  let ci = 0;
  for (const [dn, d] of Object.entries(J.dimensions)){
    if (!Array.isArray(d.items) || !d.items.length) throw new Error('Dimension "' + dn + '" has no items.');
    // Dimensions and lists are always Pigment blue, as in Pigment's formula editor.
    out.dims[dn] = { name: dn, items: d.items.map(String), color: DIM_BLUE, props: {}, index: new Map(d.items.map((x,i) => [String(x), i])) };
  }
  for (const [dn, d] of Object.entries(J.dimensions)){
    for (const [pn, p] of Object.entries(d.properties || {})){
      const D = out.dims[dn];
      if (p.type === 'dimension'){
        const T = out.dims[p.target];
        if (!T) throw new Error('Property ' + dn + '.' + pn + ' targets unknown dimension "' + p.target + '".');
        D.props[pn] = { name: pn, type: 'dim', target: p.target, map: Int32Array.from(p.values, v => v == null ? -1 : (T.index.get(String(v)) ?? -1)) };
      } else if (p.type === 'boolean'){
        D.props[pn] = { name: pn, type: 'bool', vals: Float64Array.from(p.values, v => v == null ? NaN : (v ? 1 : 0)) };
      } else {
        D.props[pn] = { name: pn, type: 'num', vals: Float64Array.from(p.values, v => v == null || v === '' ? NaN : +v) };
      }
    }
  }
  let bi = 0;
  for (const [bn, b] of Object.entries(J.blocks)){
    for (const dn of b.dims) if (!out.dims[dn]) throw new Error('Block "' + bn + '" uses unknown dimension "' + dn + '".');
    const view = b.view || {};
    out.blocks[bn] = { name: bn, dims: b.dims.slice(), view: { rows: (view.rows||[]).filter(x => b.dims.includes(x)), cols: (view.cols||[]).filter(x => b.dims.includes(x)), pages: (view.pages||[]).filter(x => b.dims.includes(x)) },
      formula: b.formula || null, format: b.format || 'number', color: b.color || BLOCK_HUES[(bi++) % BLOCK_HUES.length],
      valueType: b.valueType === 'dimension' ? 'dim' : (b.valueType === 'boolean' ? 'bool' : 'num'), valueDim: b.valueDimension || null,
      rows: b.rows || [], cube: null, error: null };
  }
  if (!out.start || !out.blocks[out.start]) out.start = Object.keys(out.blocks).find(k => out.blocks[k].formula) || Object.keys(out.blocks)[0];
  return out;
}

// number formatting
function fmtShort(v, fmt){
  if (v == null || Number.isNaN(v)) return '';
  if (fmt === 'percent'){ const p = v*100; return (Math.abs(p) < 10 ? p.toFixed(1) : p.toFixed(0)) + '%'; }
  const a = Math.abs(v), sign = v < 0 ? '−' : '';
  let s;
  if (a >= 1e9) s = (a/1e9).toFixed(1) + 'B';
  else if (a >= 1e6) s = (a/1e6).toFixed(a >= 1e7 ? 1 : 2) + 'M';
  else if (a >= 1e4) s = (a/1e3).toFixed(0) + 'K';
  else if (a >= 1e3) s = (a/1e3).toFixed(1) + 'K';
  else if (Number.isInteger(a)) s = String(a);
  else s = a < 10 ? a.toFixed(2) : a.toFixed(1);
  return sign + (fmt === 'currency' ? '$' : '') + s;
}
function fmtFull(v, fmt){
  if (v == null || Number.isNaN(v)) return 'blank';
  if (fmt === 'percent') return (v*100).toLocaleString('en-US', {maximumFractionDigits: 2}) + '%';
  const s = Math.abs(v).toLocaleString('en-US', {maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0});
  return (v < 0 ? '−' : '') + (fmt === 'currency' ? '$' : '') + s;
}
function fmtCell(cube, v, full){
  if (v == null || Number.isNaN(v)) return full ? 'blank' : '';
  if (cube.type === 'bool') return v ? 'TRUE' : 'FALSE';
  if (cube.type === 'dim') return M.dims[cube.valueDim]?.items[v] ?? '?';
  return full ? fmtFull(v, cube.fmt) : fmtShort(v, cube.fmt);
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// ───────────────────────────── PARSER ─────────────────────────────
const MOD_KW = new Set(['BY','REMOVE','ADD','SELECT','FILTER','EXCLUDE','KEEP','TOPARENTLIST','TOSUBSET']);
const METHODS = new Set(['SUM','AVG','AVERAGE','MIN','MAX','COUNT','COUNTBLANK','COUNTALL','COUNTUNIQUE','FIRST','LAST','FIRSTNONBLANK','LASTNONBLANK','FIRSTNONZERO','LASTNONZERO','ANY','ALL','MEDIAN','CONSTANT','SPLIT','TEXTLIST','STDEVS','STDEVP']);
function perr(msg, s, e){ const er = new Error(msg); er.span = [s ?? 0, e ?? (s ?? 0) + 1]; return er; }

function tokenize(src){
  const toks = []; let i = 0;
  while (i < src.length){
    const c = src[i];
    if (/\s/.test(c)){ i++; continue; }
    if (c === '/' && src[i+1] === '/'){ let j = src.indexOf('\n', i); if (j < 0) j = src.length; toks.push({t:'com', v:src.slice(i,j), s:i, e:j}); i = j; continue; }
    if (c === '/' && src[i+1] === '*'){ let j = src.indexOf('*/', i+2); j = j < 0 ? src.length : j + 2; toks.push({t:'com', v:src.slice(i,j), s:i, e:j}); i = j; continue; }
    if (c === "'" || c === '"'){
      let j = i + 1; while (j < src.length && src[j] !== c) j++;
      if (j >= src.length) throw perr('Missing closing ' + c + ' quote', i, src.length);
      toks.push({t: c === "'" ? 'id' : 'str', v: src.slice(i+1, j), q: true, s:i, e:j+1}); i = j + 1; continue;
    }
    const num = /^(\d+\.?\d*|\.\d+)(e[-+]?\d+)?/i.exec(src.slice(i));
    if (num){ toks.push({t:'num', v: parseFloat(num[0]), s:i, e:i+num[0].length}); i += num[0].length; continue; }
    const w = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));
    if (w){ toks.push({t:'id', v:w[0], q:false, s:i, e:i+w[0].length}); i += w[0].length; continue; }
    const two = src.slice(i, i+2);
    if (['->','<=','>=','<>','!=','==','&&','||'].includes(two)){ toks.push({t:'op', v:two, s:i, e:i+2}); i += 2; continue; }
    if ('+-*/^&=<>,;:.()[]'.includes(c)){ toks.push({t:'op', v:c, s:i, e:i+1}); i++; continue; }
    throw perr('Unexpected character "' + c + '"', i, i+1);
  }
  return toks;
}

function parseFormula(src){
  const T = tokenize(src).filter(t => t.t !== 'com');
  let p = 0;
  const peek = (k = 0) => T[p+k];
  const next = () => T[p++];
  const end = () => src.length;
  const isOp = v => peek() && peek().t === 'op' && peek().v === v;
  const isWord = v => peek() && peek().t === 'id' && !peek().q && peek().v.toUpperCase() === v;
  const expect = v => { if (!isOp(v)) { const t = peek(); throw perr('Expected "' + v + '"' + (t ? ' before "' + src.slice(t.s, t.e) + '"' : ' at the end'), t ? t.s : end(), t ? t.e : end()); } return next(); };
  const bin = (op, l, r) => ({k:'bin', op, l, r, s:l.s, e:r.e});

  function expr(){ return orE(); }
  function orE(){ let l = andE(); while (isWord('OR') || isOp('||')){ next(); l = bin('OR', l, andE()); } return l; }
  function andE(){ let l = cmpE(); while (isWord('AND') || isOp('&&')){ next(); l = bin('AND', l, cmpE()); } return l; }
  function cmpE(){
    let l = addE();
    const t = peek();
    if (t && t.t === 'op' && ['=','==','<>','!=','<','>','<=','>='].includes(t.v)){ next(); const op = t.v === '==' ? '=' : t.v === '!=' ? '<>' : t.v; l = bin(op, l, addE()); }
    return l;
  }
  function addE(){ let l = mulE(); while (isOp('+') || isOp('-') || isOp('&')){ const op = next().v; l = bin(op, l, mulE()); } return l; }
  function mulE(){ let l = powE(); while (isOp('*') || isOp('/')){ const op = next().v; l = bin(op, l, powE()); } return l; }
  function powE(){ let l = unary(); if (isOp('^')){ next(); l = bin('^', l, unary()); } return l; }
  function unary(){
    if (isOp('-')){ const t = next(); const a = unary(); return {k:'neg', a, s:t.s, e:a.e}; }
    if (isWord('NOT') && !(peek(1) && peek(1).t === 'op' && peek(1).v === '(')){ const t = next(); const a = unary(); return {k:'not', a, s:t.s, e:a.e}; }
    return postfix();
  }
  function postfix(){
    let n = primary();
    while (isOp('[')){
      const open = next();
      const mods = [modifier()];
      while (isOp(';')){ next(); mods.push(modifier()); }
      const close = expect(']');
      mods.forEach((m, i) => {
        const span = mods.length === 1 ? [open.s, close.e] : [m.s, m.e];
        n = {k:'mod', base:n, mod:m, s:n.s, e:close.e, ms:span[0], me:span[1]};
      });
    }
    return n;
  }
  function modifier(){
    const t = peek();
    if (!t) throw perr('Expected a modifier', end(), end());
    if (t.t === 'id' && !t.q && MOD_KW.has(t.v.toUpperCase())){
      next();
      const kw = t.v.toUpperCase(); let method = null;
      if (peek() && peek().t === 'id' && !peek().q && METHODS.has(peek().v.toUpperCase())) method = next().v.toUpperCase();
      if (isWord('ON')){ let depth = 0; while (peek() && !(depth === 0 && isOp(':'))){ if (isOp('(')) depth++; if (isOp(')')) depth--; next(); } }
      expect(':');
      if (kw === 'SELECT' || kw === 'FILTER' || kw === 'EXCLUDE'){ const cond = expr(); return {kw, method, cond, s:t.s, e:cond.e}; }
      const args = []; let arrow = null;
      if (!isOp('->')){ args.push(expr()); while (isOp(',')){ next(); args.push(expr()); } }
      if (isOp('->')){ next(); arrow = [expr()]; while (isOp(',')){ next(); arrow.push(expr()); } }
      const last = (arrow && arrow[arrow.length-1]) || args[args.length-1];
      return {kw, method, args, arrow, s:t.s, e:last ? last.e : t.e};
    }
    const cond = expr();
    return {kw:'FILTER', method:null, cond, shorthand:true, s:cond.s, e:cond.e};
  }
  function primary(){
    const t = peek();
    if (!t) throw perr('The formula ends too early', end(), end());
    if (t.t === 'num'){ next(); return {k:'num', v:t.v, s:t.s, e:t.e}; }
    if (t.t === 'str'){ next(); return {k:'str', v:t.v, s:t.s, e:t.e}; }
    if (t.t === 'op' && t.v === '('){ next(); const inner = expr(); const c = expect(')'); return Object.assign({}, inner, {s:t.s, e:c.e, paren:true}); }
    if (t.t === 'id'){
      if (!t.q && peek(1) && peek(1).t === 'op' && peek(1).v === '('){
        next(); next();
        const args = [];
        if (!isOp(')')){ args.push(expr()); while (isOp(',')){ next(); args.push(expr()); } }
        const c = expect(')');
        return {k:'call', name:t.v.toUpperCase(), args, s:t.s, e:c.e};
      }
      if (!t.q && (t.v.toUpperCase() === 'TRUE' || t.v.toUpperCase() === 'FALSE')){ next(); return {k:'bool', v: t.v.toUpperCase() === 'TRUE', s:t.s, e:t.e}; }
      if (!t.q && (t.v.toUpperCase() === 'BLANK')){ next(); return {k:'blank', s:t.s, e:t.e}; }
      next();
      const parts = [{v:t.v, item:false}]; let e = t.e;
      while (isOp('.') && peek(1) && (peek(1).t === 'id' || peek(1).t === 'str')){ next(); const q = next(); parts.push({v:q.v, item: q.t === 'str'}); e = q.e; }
      return {k:'ref', parts, s:t.s, e};
    }
    throw perr('Unexpected "' + src.slice(t.s, t.e) + '"', t.s, t.e);
  }

  const root = expr();
  if (p < T.length){ const t = T[p]; throw perr('Unexpected "' + src.slice(t.s, t.e) + '" — is an operator or bracket missing?', t.s, t.e); }
  return root;
}

// ───────────────────────────── ENGINE ─────────────────────────────
// Cubes are dense arrays (NaN = blank). Every operation returns {cube, lin, info}; lin records which source cells feed
// each result cell, which is what the animation uses to move cells around.
const SETTINGS = { autoPivot:true, cap:12, members:true, values:true, allValues:false, axisNames:true, blanks:true, tint:true, speed:1, cam:'3d' };
let CUBE_SEQ = 0;
class Cube {
  constructor(dims, o = {}){
    this.id = ++CUBE_SEQ; this.dims = dims.slice();
    this.shape = this.dims.map(d => M.dims[d].items.length);
    this.size = this.shape.reduce((a, b) => a * b, 1);
    if (this.size > 3e6) throw new Error('This block has ' + this.size.toLocaleString() + ' cells, too many to visualize.');
    this.strides = new Array(this.dims.length); let s = 1;
    for (let k = this.dims.length - 1; k >= 0; k--){ this.strides[k] = s; s *= this.shape[k]; }
    this.data = o.data || new Float64Array(this.size).fill(NaN);
    this.type = o.type || 'num'; this.valueDim = o.valueDim || null; this.fmt = o.fmt || 'number';
    this.color = o.color || '#4f63e8'; this.label = o.label || ''; this.block = o.block || null; this.role = o.role || 'result';
    this.trail = o.trail || []; this.inline = !!o.inline; this.axes = o.axes || null; this.str = o.str;
  }
  coords(i){ const c = new Array(this.dims.length); for (let k = 0; k < c.length; k++) c[k] = Math.floor(i / this.strides[k]) % this.shape[k]; return c; }
  index(c){ let i = 0; for (let k = 0; k < c.length; k++) i += c[k] * this.strides[k]; return i; }
  count(){ let n = 0; for (let i = 0; i < this.size; i++) if (!Number.isNaN(this.data[i])) n++; return n; }
}
const meta = (c, o = {}) => Object.assign({ type:c.type, valueDim:c.valueDim, fmt:c.fmt, color:c.color, label:c.label, trail:c.trail }, o);
const isB = Number.isNaN;
const truthy = v => !isB(v) && v !== 0;
function scalar(v, o = {}){ const c = new Cube([], Object.assign({ inline:true }, o)); c.data[0] = v; return c; }

function cubeFromRows(b){
  const c = new Cube(b.dims, { fmt:b.format, color:b.color, label:b.name, block:b.name, role:'source', type:b.valueType, valueDim:b.valueDim });
  for (const r of b.rows){
    const co = b.dims.map((d, k) => M.dims[d].index.get(String(r[k])));
    if (co.some(x => x === undefined)) continue;
    let v = r[b.dims.length];
    if (b.valueType === 'dim') v = M.dims[b.valueDim]?.index.get(String(v)) ?? NaN;
    else if (b.valueType === 'bool') v = v == null ? NaN : (v ? 1 : 0);
    else v = v == null || v === '' ? NaN : +v;
    c.data[c.index(co)] = v;
  }
  return c;
}
const lc = s => String(s).toLowerCase();
function findBlock(n){ return M.blocks[n] || Object.values(M.blocks).find(b => lc(b.name) === lc(n)); }
function findDim(n){ return M.dims[n] || Object.values(M.dims).find(d => lc(d.name) === lc(n)); }
function findProp(D, n){ return D.props[n] || Object.values(D.props).find(p => lc(p.name) === lc(n)); }
function findItem(D, n){ const i = D.index.get(n); if (i !== undefined) return i; const j = D.items.findIndex(x => lc(x) === lc(n)); return j < 0 ? undefined : j; }

function blockCube(B){
  if (B.cube) return B.cube;
  if (!B.formula){ B.cube = cubeFromRows(B); return B.cube; }
  if (B._busy) throw new Error('Circular reference through "' + B.name + '"');
  B._busy = true;
  try { const ctx = makeCtx(false, B.formula); B.cube = fitTo(evSelf(parseFormula(B.formula), ctx, B), B).cube; }
  catch (e){ B.error = e.message; B.cube = new Cube(B.dims, { fmt:B.format, color:B.color, label:B.name, block:B.name }); }
  finally { B._busy = false; }
  B.cube.role = 'source';
  return B.cube;
}

// A property chain or a dimension-typed block used as a mapping: from dim → to dim.
function resolveMapping(node){
  if (!node || node.k !== 'ref') return null;
  const parts = node.parts, D = findDim(parts[0].v);
  if (D && parts.length >= 2 && !parts[parts.length - 1].item){
    let map = Int32Array.from(D.items, (_, i) => i), cur = D.name; const path = [D.name];
    for (let k = 1; k < parts.length; k++){
      const P = findProp(M.dims[cur], parts[k].v);
      if (!P) throw perr('"' + cur + '" has no property "' + parts[k].v + '"', node.s, node.e);
      if (P.type !== 'dim') return null;
      map = map.map(i => i < 0 ? -1 : P.map[i]); cur = P.target; path.push(P.name);
    }
    return { from:D.name, to:cur, map, text: path.map(q => "'" + q + "'").join('.') };
  }
  if (parts.length === 1){
    const B = findBlock(parts[0].v);
    if (B && B.valueType === 'dim' && B.dims.length === 1){
      const bc = blockCube(B);
      return { from:B.dims[0], to:B.valueDim, map: Int32Array.from(bc.data, v => isB(v) ? -1 : v), text:"'" + B.name + "'" };
    }
  }
  return null;
}
function dimOfArg(a){
  const D = a.k === 'ref' && a.parts.length === 1 ? findDim(a.parts[0].v) : null;
  if (!D) throw perr('Expected a dimension name here', a.s, a.e);
  return D.name;
}

function reduceVals(method, vals){
  const nb = vals.filter(v => !isB(v));
  const sum = () => nb.reduce((a, b) => a + b, 0);
  switch (method){
    case 'AVG': case 'AVERAGE': return nb.length ? sum() / nb.length : NaN;
    case 'MIN': return nb.length ? Math.min(...nb) : NaN;
    case 'MAX': return nb.length ? Math.max(...nb) : NaN;
    case 'COUNT': return nb.length || NaN;
    case 'COUNTBLANK': return vals.length - nb.length;
    case 'COUNTALL': return vals.length;
    case 'COUNTUNIQUE': return nb.length ? new Set(nb).size : NaN;
    case 'FIRST': case 'FIRSTNONBLANK': return nb.length ? nb[0] : NaN;
    case 'LAST': case 'LASTNONBLANK': return nb.length ? nb[nb.length - 1] : NaN;
    case 'FIRSTNONZERO': return nb.find(v => v !== 0) ?? NaN;
    case 'LASTNONZERO': { for (let i = nb.length - 1; i >= 0; i--) if (nb[i] !== 0) return nb[i]; return NaN; }
    case 'ANY': return nb.length ? (nb.some(v => v) ? 1 : 0) : NaN;
    case 'ALL': return nb.length ? (nb.every(v => v) ? 1 : 0) : NaN;
    case 'MEDIAN': { if (!nb.length) return NaN; const s = nb.slice().sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h-1] + s[h]) / 2; }
    default: return nb.length ? sum() : NaN;
  }
}
const countish = m => m && m.startsWith('COUNT');

// many → one
function aggregate(src, dstDims, mapCoord, method, o = {}){
  const dst = new Cube(dstDims, meta(src, Object.assign(countish(method) ? { type:'num', fmt:'integer' } : {}, o)));
  const buckets = new Array(dst.size), withBlank = method === 'COUNTBLANK' || method === 'COUNTALL';
  for (let i = 0; i < src.size; i++){
    if (!withBlank && isB(src.data[i])) continue;
    const dc = mapCoord(src.coords(i)); if (!dc) continue;
    const j = dst.index(dc); (buckets[j] || (buckets[j] = [])).push(i);
  }
  for (let j = 0; j < dst.size; j++) if (buckets[j]) dst.data[j] = reduceVals(method, buckets[j].map(i => src.data[i]));
  const maps = buckets.map(b => b && b.filter(i => !isB(src.data[i])));
  return { cube:dst, lin:{ inputs:[src], maps:[maps] } };
}
// one → many (also shifts and broadcasts)
function gather(src, dstDims, mapBack, scale, o = {}){
  const dst = new Cube(dstDims, meta(src, o)), maps = new Array(dst.size);
  for (let j = 0; j < dst.size; j++){
    const dc = dst.coords(j), sc = mapBack(dc); if (!sc) continue;
    const i = src.index(sc), v = src.data[i]; if (isB(v)) continue;
    dst.data[j] = scale ? v * scale(dc, sc) : v; maps[j] = [i];
  }
  return { cube:dst, lin:{ inputs:[src], maps:[maps] } };
}
// cell by cell across aligned inputs
function pointwise(inputs, fn, o){
  const dims = []; for (const c of inputs) for (const d of c.dims) if (!dims.includes(d)) dims.push(d);
  const out = new Cube(dims, o);
  const proj = inputs.map(c => c.dims.map(d => dims.indexOf(d)));
  const maps = inputs.map(() => new Array(out.size)), vals = new Array(inputs.length), ix = new Array(inputs.length);
  for (let j = 0; j < out.size; j++){
    const dc = out.coords(j);
    for (let q = 0; q < inputs.length; q++){ const c = inputs[q]; let i = 0; for (let k = 0; k < proj[q].length; k++) i += dc[proj[q][k]] * c.strides[k]; ix[q] = i; vals[q] = c.data[i]; }
    let res = fn(vals), v = res, from = null;
    if (res && typeof res === 'object'){ v = res.v; from = res.from; }
    if (isB(v)) continue;
    out.data[j] = v;
    for (let q = 0; q < inputs.length; q++) if (!inputs[q].inline && (!from || from.includes(q)) && !isB(vals[q])) maps[q][j] = [ix[q]];
  }
  const keep = inputs.map(c => !c.inline);
  return { cube:out, lin:{ inputs: inputs.filter((_, q) => keep[q]), maps: maps.filter((_, q) => keep[q]) } };
}
function composeLin(l1, l2){ // l2 consumes l1's output; both unary
  const m1 = l1.maps[0], m2 = l2.maps[0];
  return { inputs:l1.inputs, maps:[ m2.map(list => { if (!list) return list; const s = new Set(); for (const i of list) for (const k of (m1[i] || [])) s.add(k); return [...s]; }) ] };
}

// ── axes: which dimension sits on columns (x), rows (y), depth (z) and pages
function defaultAxes(view, dims){
  const has = d => dims.includes(d);
  const cols = (view?.cols || []).filter(has), rows = (view?.rows || []).filter(has), pages = (view?.pages || []).filter(has);
  const rest = dims.filter(d => !cols.includes(d) && !rows.includes(d) && !pages.includes(d));
  let x = cols[0] || null, y = rows[0] || null;
  const extra = [...rows.slice(1), ...cols.slice(1), ...pages, ...rest];
  if (!x && !y && extra.length) x = extra.shift();
  if (!y && extra.length && extra.length > 1) y = extra.shift();
  const z = extra.shift() || null;
  return { x, y, z, pages: extra };
}
function deriveAxes(prev, outDims, renames = {}){
  const a = { x:null, y:null, z:null, pages:[] }, used = new Set();
  for (const k of ['x','y','z']){ let d = prev?.[k]; if (d && renames[d]) d = renames[d]; if (d && outDims.includes(d) && !used.has(d)){ a[k] = d; used.add(d); } }
  for (let d of prev?.pages || []){ if (renames[d]) d = renames[d]; if (outDims.includes(d) && !used.has(d)){ a.pages.push(d); used.add(d); } }
  for (const d of outDims) if (!used.has(d)){ const slot = ['z','x','y'].find(k => !a[k]); if (slot) a[slot] = d; else a.pages.push(d); used.add(d); }
  if (!a.z && a.pages.length && (a.x || a.y)) a.z = a.pages.shift(); // a freed depth slot brings a page dimension back into view
  return a;
}
function autoPivotAxes(ax, focus){
  if (!ax || !focus || !focus.length) return null;
  if ([ax.x, ax.y, ax.z].some(d => d && focus.includes(d))) return null;
  const f = focus.find(d => ax.pages.includes(d)); if (!f) return null;
  const a = { x:ax.x, y:ax.y, z:ax.z, pages: ax.pages.filter(d => d !== f) };
  const slot = !a.z ? 'z' : !a.y ? 'y' : !a.x ? 'x' : 'z';
  if (a[slot]) a.pages.unshift(a[slot]);
  a[slot] = f;
  return a;
}
function combineAxes(inputs, outDims){
  const vis = inputs.filter(c => !c.inline && c.axes).sort((p, q) => q.dims.length - p.dims.length);
  return deriveAxes(vis[0]?.axes || null, outDims);
}

// ── evaluation
function makeCtx(record, src){ return { record, src, steps:[], stack:[], cubes:new Map(), current:null }; }
function pushStep(ctx, st){
  for (const c of st.inputs) ctx.cubes.set(c.id, c);
  ctx.cubes.set(st.output.id, st.output);
  st.stackBefore = ctx.stack.slice();
  const used = st.inputs.filter(c => !c.inline).map(c => c.id);
  ctx.stack = ctx.stack.filter(id => !used.includes(id));
  ctx.stack.push(st.output.id);
  st.stackAfter = ctx.stack.slice();
  st.code = ctx.src.slice(st.span[0], st.span[1]).replace(/\s+/g, ' ').trim();
  st.index = ctx.steps.length;
  if (typeof describe === 'function') describe(st);
  ctx.steps.push(st);
}
function ev(n, ctx){
  switch (n.k){
    case 'num': return scalar(n.v);
    case 'bool': return scalar(n.v ? 1 : 0, { type:'bool' });
    case 'blank': return scalar(NaN);
    case 'str': return scalar(NaN, { type:'str', str:n.v });
    case 'ref': return evRef(n, ctx);
    case 'neg': return funcStep(ctx, n, 'NEG', [ev(n.a, ctx)]);
    case 'not': return funcStep(ctx, n, 'NOT', [ev(n.a, ctx)]);
    case 'bin': { const a = ev(n.l, ctx), b = ev(n.r, ctx); return binStep(ctx, n, a, b); }
    case 'call': return funcStep(ctx, n, n.name, n.args.map(a => ev(a, ctx)));
    case 'mod': return modStep(ctx, n, ev(n.base, ctx));
  }
  throw perr('Unsupported expression', n.s, n.e);
}
function evRef(n, ctx){
  const parts = n.parts, p0 = parts[0].v;
  if (parts.length === 1 && lc(p0) === 'currentvalue'){
    if (!ctx.current) throw perr('CurrentValue only works inside FILTER, SELECT or EXCLUDE', n.s, n.e);
    return new Cube(ctx.current.dims, meta(ctx.current, { data:ctx.current.data, inline:true }));
  }
  if (parts.length === 1){
    const B = findBlock(p0);
    if (B){
      const bc = blockCube(B);
      if (B.error) throw perr('"' + B.name + '" has an error of its own: ' + B.error, n.s, n.e);
      const c = new Cube(bc.dims, meta(bc, { data:bc.data, label:B.name, block:B.name, role:'source', trail:[], axes: defaultAxes(B.view, bc.dims) }));
      if (ctx.record) pushStep(ctx, { kind:'load', span:[n.s, n.e], inputs:[], output:c, info:{ op:'LOAD', block:B } });
      return c;
    }
    const D = findDim(p0);
    if (D){ const c = new Cube([D.name], { type:'dim', valueDim:D.name, inline:true }); for (let i = 0; i < c.size; i++) c.data[i] = i; return c; }
    throw perr('No block or dimension is named "' + p0 + '"', n.s, n.e);
  }
  const D = findDim(p0);
  if (D){
    if (parts.length === 2 && parts[1].item){
      const idx = findItem(D, parts[1].v);
      if (idx === undefined) throw perr('"' + parts[1].v + '" is not an item of ' + D.name, n.s, n.e);
      return scalar(idx, { type:'dim', valueDim:D.name });
    }
    let cur = D.name, vals = Float64Array.from(D.items, (_, i) => i), type = 'dim', vdim = D.name;
    for (let k = 1; k < parts.length; k++){
      const P = findProp(M.dims[cur], parts[k].v);
      if (!P) throw perr('"' + cur + '" has no property "' + parts[k].v + '"', n.s, n.e);
      if (P.type === 'dim'){ vals = vals.map(i => isB(i) || P.map[i] < 0 ? NaN : P.map[i]); cur = P.target; type = 'dim'; vdim = P.target; }
      else { if (k !== parts.length - 1) throw perr('"' + P.name + '" is not a dimension property, so nothing can follow it', n.s, n.e); vals = vals.map(i => isB(i) ? NaN : P.vals[i]); type = P.type; vdim = null; }
    }
    const c = new Cube([D.name], { type, valueDim:vdim, inline:!ctx.open }); c.data.set(vals);
    if (ctx.open){ c.label = parts.map(p => p.v).join('.'); if (ctx.record) pushStep(ctx, { kind:'load', span:[n.s, n.e], inputs:[], output:c, info:{ op:'PROP', dim:D.name, prop:parts[parts.length - 1].v } }); }
    return c;
  }
  if (findBlock(p0)) throw perr('Reading properties of "' + p0 + '" is not supported yet', n.s, n.e);
  throw perr('No dimension is named "' + p0 + '"', n.s, n.e);
}
function coerceStr(a, b){ // "Japan" compared with a dimension value → item index
  if (a.type === 'str' && b.type === 'dim'){ const i = findItem(M.dims[b.valueDim], a.str); return scalar(i === undefined ? NaN : i, { type:'dim', valueDim:b.valueDim }); }
  return a;
}
const OPS = {
  '+': (a, b) => isB(a) && isB(b) ? NaN : (isB(a) ? 0 : a) + (isB(b) ? 0 : b),
  '-': (a, b) => isB(a) && isB(b) ? NaN : (isB(a) ? 0 : a) - (isB(b) ? 0 : b),
  '*': (a, b) => isB(a) || isB(b) ? NaN : a * b,
  '/': (a, b) => isB(a) || isB(b) || b === 0 ? NaN : a / b,
  '^': (a, b) => isB(a) || isB(b) ? NaN : Math.pow(a, b),
  '=': (a, b) => isB(a) || isB(b) ? NaN : +(a === b), '<>': (a, b) => isB(a) || isB(b) ? NaN : +(a !== b),
  '<': (a, b) => isB(a) || isB(b) ? NaN : +(a < b), '>': (a, b) => isB(a) || isB(b) ? NaN : +(a > b),
  '<=': (a, b) => isB(a) || isB(b) ? NaN : +(a <= b), '>=': (a, b) => isB(a) || isB(b) ? NaN : +(a >= b),
  'AND': (a, b) => (!isB(a) && !a) || (!isB(b) && !b) ? 0 : (isB(a) || isB(b) ? NaN : 1),
  'OR': (a, b) => truthy(a) || truthy(b) ? 1 : (isB(a) && isB(b) ? NaN : 0)
};
const BOOL_OPS = ['=','<>','<','>','<=','>=','AND','OR'];
function binStep(ctx, n, a, b){
  const op = n.op;
  if (op === '&') throw perr('Text concatenation is not visualized yet', n.s, n.e);
  a = coerceStr(a, b); b = coerceStr(b, a);
  if ((op === '=' || op === '<>') && a.type === 'dim' && b.type === 'dim' && a.valueDim !== b.valueDim)
    throw perr('Comparing ' + a.valueDim + ' with ' + b.valueDim + ' items never matches', n.s, n.e);
  const lead = !a.inline ? a : b, isBool = BOOL_OPS.includes(op);
  let fmt = lead.fmt;
  if (op === '/' && !a.inline && !b.inline && a.fmt === b.fmt) fmt = 'number';
  if (op === '*' && a.fmt === 'integer' && !b.inline && b.fmt === 'currency') fmt = 'currency';
  const r = pointwise([a, b], v => OPS[op](v[0], v[1]), { type: isBool ? 'bool' : 'num', fmt: isBool ? 'bool' : fmt, color: lead.color,
    label: a.inline || b.inline ? lead.label : shortLabel(a) + ' ' + symOf(op) + ' ' + shortLabel(b), trail: a.inline || b.inline ? [...lead.trail, symOf(op) + ' ' + literalText(a.inline ? a : b)] : [] });
  if (a.inline && b.inline){ r.cube.inline = true; return r.cube; }
  if (ctx.record){ r.cube.axes = combineAxes([a, b], r.cube.dims); pushStep(ctx, { kind:'bin', span:[n.s, n.e], inputs:[a, b], output:r.cube, lin:r.lin, info:{ op:'BIN', sym:op, a, b } }); }
  return r.cube;
}
const symOf = op => ({ '*':'×', '/':'÷', '-':'−', '+':'+', '^':'^', '=':'=', '<>':'≠', '<':'<', '>':'>', '<=':'≤', '>=':'≥', 'AND':'and', 'OR':'or' }[op] || op);
const shortLabel = c => c.inline ? literalText(c) : (c.label.length > 22 ? c.label.slice(0, 20) + '…' : c.label) + (c.trail.length ? '′' : '');
function literalText(c){
  if (c.dims.length) return c.valueDim ? c.dims[0] + (c.valueDim !== c.dims[0] ? '.' + c.valueDim : '') : c.dims.join('×');
  if (c.type === 'str') return '"' + c.str + '"';
  return fmtCell(c, c.data[0], false) || 'BLANK';
}

function funcStep(ctx, n, F, args){
  const vis = args.filter(c => !c.inline), lead = vis[0] || args[0];
  let fn, o = { type:'num', fmt: lead.fmt, color: lead.color, label: F === 'NEG' ? lead.label : F + '(…)', trail: F === 'NEG' ? [...lead.trail, 'negate'] : [] };
  const need = k => { if (args.length < k) throw perr(F + ' needs at least ' + k + ' argument' + (k > 1 ? 's' : ''), n.s, n.e); };
  switch (F){
    case 'NEG': fn = v => isB(v[0]) ? NaN : -v[0]; break;
    case 'NOT': fn = v => isB(v[0]) ? NaN : +!v[0]; o.type = 'bool'; o.fmt = 'bool'; break;
    case 'IF': {
      need(2);
      const br = [args[1], args[2]].find(c => c && !c.inline) || args[1];
      Object.assign(o, { type: br.type, valueDim: br.valueDim, fmt: br.fmt, color: br.inline ? args[0].color : br.color });
      fn = v => truthy(v[0]) ? { v:v[1], from:[0, 1] } : (args.length > 2 ? { v:v[2], from:[0, 2] } : NaN);
      break;
    }
    case 'IFBLANK': case 'IFNOTDEFINED': need(2); fn = v => !isB(v[0]) ? { v:v[0], from:[0] } : { v:v[1], from:[1] }; break;
    case 'IFDEFINED': need(2); fn = v => !isB(v[0]) ? { v:v[1], from:[0, 1] } : (args.length > 2 ? { v:v[2], from:[0, 2] } : NaN); if (args[1]) Object.assign(o, { type: args[1].type, valueDim: args[1].valueDim }); break;
    case 'ISBLANK': case 'ISNOTDEFINED': need(1); fn = v => +isB(v[0]); o.type = 'bool'; o.fmt = 'bool'; break;
    case 'ISNOTBLANK': case 'ISDEFINED': need(1); fn = v => +!isB(v[0]); o.type = 'bool'; o.fmt = 'bool'; break;
    case 'ABS': need(1); fn = v => isB(v[0]) ? NaN : Math.abs(v[0]); break;
    case 'ROUND': need(1); fn = v => { if (isB(v[0])) return NaN; const p = Math.pow(10, isB(v[1] ?? 0) ? 0 : (v[1] ?? 0)); return Math.round(v[0] * p) / p; }; break;
    case 'MIN': case 'MAX': need(2); fn = v => { const nb = v.filter(x => !isB(x)); return nb.length ? Math[F.toLowerCase()](...nb) : NaN; }; break;
    case 'CUMULATE': return cumulateStep(ctx, n, args);
    case 'SHIFT': case 'PREVIOUS': return stepsStep(ctx, n, F, args);
    default: throw perr(F + '() is not covered by the calculator yet. It covers IF, IFBLANK, IFDEFINED, ISBLANK, ISDEFINED, ABS, ROUND, MIN, MAX, NOT, CUMULATE, SHIFT, PREVIOUS', n.s, n.e);
  }
  const r = pointwise(args, fn, o);
  if (!vis.length){ r.cube.inline = true; return r.cube; }
  if (ctx.record){ r.cube.axes = combineAxes(args, r.cube.dims); pushStep(ctx, { kind:'func', span:[n.s, n.e], inputs:args, output:r.cube, lin:r.lin, info:{ op:'FUNC', name:F, args } }); }
  return r.cube;
}
function cumulateStep(ctx, n, args){
  const [x, d] = args;
  if (!x || !d || !d.inline || d.dims.length !== 1) throw perr('CUMULATE needs a block and a dimension, e.g. CUMULATE(\'Revenue\', Month)', n.s, n.e);
  const D = d.dims[0], k = x.dims.indexOf(D);
  if (k < 0) throw perr('The expression has no ' + D + ' to cumulate over', n.s, n.e);
  const out = new Cube(x.dims, meta(x, { trail:[...x.trail, 'CUMULATE ' + D] })), maps = new Array(out.size);
  for (let j = 0; j < out.size; j++){
    const co = out.coords(j); let s = NaN; const src = [];
    for (let t = 0; t <= co[k]; t++){ const c2 = co.slice(); c2[k] = t; const i = x.index(c2), v = x.data[i]; if (!isB(v)){ s = (isB(s) ? 0 : s) + v; src.push(i); } }
    out.data[j] = s; maps[j] = src;
  }
  if (ctx.record){ out.axes = deriveAxes(x.axes, out.dims); pushStep(ctx, { kind:'func', span:[n.s, n.e], inputs:[x], output:out, lin:{ inputs:[x], maps:[maps] }, info:{ op:'CUMULATE', dim:D } }); }
  return out;
}

// PREVIOUS(Month) reads this metric's own result one Month back. SHIFT(Month, n) moves items of a list, and works on values inside BY:
// Metric[BY CONSTANT: SHIFT(Month, -1)] gives each Month the value of the Month before.
const wholeOf = (c, what, n) => { const v = Array.from(c.data).filter(x => !isB(x)); if (c.dims.length || !v.length || c.type === 'dim') throw perr(what + ' needs a whole number as its offset', n.s, n.e); return Math.round(v[0]); };
const spanText = (ctx, n) => ctx.src ? ctx.src.slice(n.s, n.e) : '';
function stepsStep(ctx, n, F, args){
  const x = args[0]; if (!x) throw perr(F + (F === 'PREVIOUS' ? " needs a dimension, e.g. PREVIOUS('Month')" : " needs a block and an offset, e.g. SHIFT('Month', -1)"), n.s, n.e);
  if (F === 'SHIFT'){
    if (args.length > 2 || x.type !== 'dim') throw perr('SHIFT moves list items, not the values of a metric', n.s, n.e);
    if (args.length < 2) throw perr("SHIFT needs an offset, e.g. SHIFT('Month', -1)", n.s, n.e);
    const len = M.dims[x.valueDim].items.length;
    return pointwise(args, v => { const t = v[0] + Math.round(v[1]); return isB(t) || t < 0 || t >= len ? NaN : t; }, { type:'dim', valueDim:x.valueDim, label:x.label, color:x.color, trail:[...x.trail, 'SHIFT'] }).cube;
  }
  if (!(x.inline && x.type === 'dim' && x.dims.length === 1 && x.valueDim === x.dims[0])) throw perr('PREVIOUS reads the metric it is written in, so it takes a dimension, not a block', n.s, n.e);
  const D = x.dims[0], self = ctx.self; if (!self) throw perr('PREVIOUS only works in the formula of a metric', n.s, n.e);
  const k = self.dims.indexOf(D); if (k < 0) throw perr('This metric has no ' + D + ' to look back along', n.s, n.e);
  const by = args[1] ? Math.abs(wholeOf(args[1], 'PREVIOUS', n)) : 1, src = new Cube(self.dims, meta(self, { data:self.data }));
  if (ctx.record){ src.axes = defaultAxes(ctx.block.view, src.dims); pushStep(ctx, { kind:'load', span:[n.s, n.e], inputs:[], output:src, info:{ op:'LOAD', block:ctx.block, self:D } }); }
  const r = gather(src, src.dims, dc => { const c = dc.slice(); c[k] -= by; return c[k] < 0 ? null : c; });
  r.cube.trail = [...src.trail, by + ' ' + D + ' back'];
  if (ctx.record){ r.cube.axes = deriveAxes(src.axes, r.cube.dims); pushStep(ctx, { kind:'func', span:[n.s, n.e], inputs:[src], output:r.cube, lin:r.lin, info:{ op:'SHIFT', name:'PREVIOUS', dim:D, by, focus:[D] } }); }
  return r.cube;
}
/* [BY CONSTANT: SHIFT(Month, n)]: each Month looks n items along. Any other method pushes each value n items along. The offset can be a metric. */
function byShift(cur, a, m, ctx){
  const D = a.args[0] && a.args[0].k === 'ref' && a.args[0].parts.length === 1 ? findDim(a.args[0].parts[0].v) : null;
  if (!D) throw perr("SHIFT inside BY starts with a dimension, e.g. SHIFT('Month', -1)", a.s, a.e);
  if (!a.args[1]) throw perr("SHIFT needs an offset, e.g. SHIFT('Month', -1)", a.s, a.e);
  const k = cur.dims.indexOf(D.name); if (k < 0) throw perr('The expression has no ' + D.name + ' to shift along', a.s, a.e);
  const o = evCond(a.args[1], cur, ctx), pos = o.dims.map(d => cur.dims.indexOf(d)), miss = o.dims.find((d, i) => pos[i] < 0);
  if (miss) throw perr('The offset has ' + miss + ', which the expression does not have', a.args[1].s, a.args[1].e);
  const method = m.method || 'SUM', dir = method === 'CONSTANT' ? 1 : -1, len = D.items.length, seen = new Set();
  const r = gather(cur, cur.dims, dc => { const v = o.dims.length ? o.data[o.index(pos.map(p => dc[p]))] : o.data[0]; if (isB(v)) return null; const n = dir * Math.round(v); seen.add(-n); const c = dc.slice(); c[k] += n; return c[k] < 0 || c[k] >= len ? null : c; });
  r.info = { op:'SHIFT', name:'SHIFT', dim:D.name, by: seen.size === 1 ? [...seen][0] : null, off: spanText(ctx, a.args[1]).replace(/^-\s*/, ''), focus:[D.name] };
  return r;
}
/* a metric that reads itself with PREVIOUS is worked out one item at a time: each pass settles one more */
const usesPrevious = n => !!n && typeof n === 'object' && ((n.k === 'call' && n.name === 'PREVIOUS') || Object.values(n).some(v => Array.isArray(v) ? v.some(usesPrevious) : v && typeof v === 'object' && usesPrevious(v)));
function evSelf(ast, ctx, B){
  ctx.block = B; if (!usesPrevious(ast)) return ev(ast, ctx);
  let self = new Cube(B.dims, { fmt:B.format, color:B.color, label:B.name, block:B.name }); const most = Math.max(1, ...B.dims.map(d => M.dims[d].items.length)) + 1;
  for (let i = 0; i < most; i++){
    const c2 = makeCtx(false, ctx.src); c2.self = self; c2.block = B; const nx = fitTo(ev(ast, c2), B).cube, same = nx.data.every((v, j) => Object.is(v, self.data[j]) || (isB(v) && isB(self.data[j])));
    self = new Cube(B.dims, meta(self, { data:nx.data })); if (same) break;
  }
  ctx.self = self; return ev(ast, ctx);
}
function evCond(cond, c, ctx){
  const rec = ctx.record, cur = ctx.current;
  ctx.record = false; ctx.current = c;
  try { return ev(cond, ctx); } finally { ctx.record = rec; ctx.current = cur; }
}
function noop(c, why){ return { cube: new Cube(c.dims, meta(c, { data:c.data })), lin:{ inputs:[c], maps:[ Array.from({ length:c.size }, (_, i) => isB(c.data[i]) ? null : [i]) ] }, info:{ op:'NOOP', why, focus:[] } }; }

function applyModifier(c, m, ctx){
  const kw = m.kw, err = (msg, node) => perr(msg, (node || m).s, (node || m).e), out = [];
  if (kw === 'BY'){
    let cur = c;
    const list = m.arrow || m.args;
    for (let ai = 0; ai < list.length; ai++){
      const a = list[ai];
      if (a.k === 'call' && a.name === 'SHIFT'){ const r = byShift(cur, a, m, ctx); out.push(r); cur = r.cube; continue; }
      const mp = resolveMapping(a);
      // several mappings from the same source dimension land together, as in Pigment:
      // [BY SUM: 'Employee'.'Department', 'Employee'.'Location'] turns Employee into Department x Location at once
      if (mp && !m.arrow && cur.dims.includes(mp.from)){
        const group = [mp];
        for (let bj = ai + 1; bj < list.length; bj++){ const nx = resolveMapping(list[bj]); if (nx && nx.from === mp.from) { group.push(nx); } else break; }
        if (group.length > 1){
          const clash = group.find(g => cur.dims.includes(g.to)); if (clash) throw err('"' + clash.to + '" is already a dimension here, so ' + clash.text + ' cannot aggregate into it', a);
          const r = byAggregateJoint(cur, group, m.method || 'SUM'); out.push(r); cur = r.cube; ai += group.length - 1; continue;
        }
      }
      if (mp){
        let r;
        if (cur.dims.includes(mp.from)){
          if (cur.dims.includes(mp.to)) throw err('"' + mp.to + '" is already a dimension here, so ' + mp.text + ' cannot aggregate into it', a);
          r = byAggregate(cur, mp, m.method || 'SUM');
        } else if (cur.dims.includes(mp.to)) r = byAllocate(cur, mp, m.method || 'CONSTANT');
        else throw err('Neither ' + mp.from + ' nor ' + mp.to + ' is a dimension of this expression', a);
        out.push(r); cur = r.cube; continue;
      }
      const D = a.k === 'ref' && a.parts.length === 1 ? findDim(a.parts[0].v) : null;
      if (D && cur.dims.includes(D.name)) continue;
      if (D) throw err('BY ' + D.name + ' needs a mapping: the expression has no ' + D.name + ' and no property leads to it', a);
      throw err("BY expects a dimension property, such as 'Month'.'Quarter'", a);
    }
    if (m.arrow && m.args.length){
      const left = m.args.map(dimOfArg).filter(d => cur.dims.includes(d));
      if (left.length){ const keep = cur.dims.filter(d => !left.includes(d)), ix = keep.map(d => cur.dims.indexOf(d)); const r = aggregate(cur, keep, co => ix.map(k => co[k]), m.method || 'SUM'); r.info = { op:'REMOVE', method: m.method || 'SUM', removed:left, focus:left }; out.push(r); }
    }
    if (!out.length) out.push(noop(c, 'Every listed dimension is already on the expression, so nothing changes.'));
    return out;
  }
  if (kw === 'REMOVE' || kw === 'KEEP'){
    const listed = m.args.map(dimOfArg);
    const rm = kw === 'REMOVE' ? listed.filter(d => c.dims.includes(d)) : c.dims.filter(d => !listed.includes(d));
    if (!rm.length) return [noop(c, kw === 'REMOVE' ? 'The expression does not have that dimension.' : 'The expression already has only those dimensions.')];
    const keep = c.dims.filter(d => !rm.includes(d)), ix = keep.map(d => c.dims.indexOf(d)), method = m.method || 'SUM';
    const r = aggregate(c, keep, co => ix.map(k => co[k]), method);
    r.info = { op:kw, method, removed:rm, kept: kw === 'KEEP' ? listed : null, focus:rm };
    return [r];
  }
  if (kw === 'ADD'){
    const add = m.args.map(dimOfArg).filter(d => !c.dims.includes(d));
    if (!add.length) return [noop(c, 'The expression already has that dimension.')];
    const method = m.method === 'SPLIT' ? 'SPLIT' : 'CONSTANT', n0 = c.dims.length;
    const tot = add.reduce((p, d) => p * M.dims[d].items.length, 1);
    const r = gather(c, [...c.dims, ...add], dc => dc.slice(0, n0), method === 'SPLIT' ? () => 1 / tot : null);
    r.info = { op:'ADD', method, added:add, total:tot, focus:[] };
    return [r];
  }
  if (kw === 'SELECT'){
    const cond = m.cond, method = m.method || 'SUM';
    if (cond.k === 'bin' && (cond.op === '-' || cond.op === '+') && cond.l.k === 'ref' && cond.l.parts.length === 1 && findDim(cond.l.parts[0].v) && cond.r.k === 'num'){
      const D = findDim(cond.l.parts[0].v).name, k = c.dims.indexOf(D);
      if (k < 0) throw err('The expression has no ' + D + ' to shift along', cond);
      const off = cond.op === '-' ? -cond.r.v : cond.r.v, nI = M.dims[D].items.length;
      const r = gather(c, c.dims, dc => { const s = dc.slice(); s[k] = dc[k] + off; return s[k] < 0 || s[k] >= nI ? null : s; });
      r.info = { op:'SELECT-offset', dim:D, offset:off, focus:[D] };
      return [r];
    }
    if (cond.k === 'ref' && cond.parts.length === 2 && cond.parts[1].item && findDim(cond.parts[0].v)){
      const D = findDim(cond.parts[0].v), idx = findItem(D, cond.parts[1].v), k = c.dims.indexOf(D.name);
      if (idx === undefined) throw err('"' + cond.parts[1].v + '" is not an item of ' + D.name, cond);
      if (k < 0) throw err('The expression has no ' + D.name + ' to select from', cond);
      const r = gather(c, c.dims.filter(d => d !== D.name), dc => { const s = dc.slice(); s.splice(k, 0, idx); return s; });
      r.info = { op:'SELECT-item', dim:D.name, item:idx, focus:[D.name], renames:{} };
      return [r];
    }
    const mp = resolveMapping(cond);
    if (mp && c.dims.includes(mp.from)){
      const k = c.dims.indexOf(mp.from), groups = new Map(), key = co => { const g = co.slice(); g[k] = mp.map[co[k]]; return g.join(','); };
      for (let i = 0; i < c.size; i++){ if (isB(c.data[i])) continue; const co = c.coords(i); if (mp.map[co[k]] < 0) continue; const kk = key(co); (groups.get(kk) || groups.set(kk, []).get(kk)).push(i); }
      const out2 = new Cube(c.dims, meta(c)), maps = new Array(out2.size);
      for (let j = 0; j < out2.size; j++){ const co = out2.coords(j); if (mp.map[co[k]] < 0) continue; const g = groups.get(key(co)); if (!g) continue; out2.data[j] = reduceVals(method, g.map(i => c.data[i])); maps[j] = g; }
      return [{ cube:out2, lin:{ inputs:[c], maps:[maps] }, info:{ op:'SELECT-group', method, src:mp.from, to:mp.to, map:mp.map, text:mp.text, focus:[mp.from] } }];
    }
    const b = evCond(cond, c, ctx);
    const bad = b.dims.filter(d => !c.dims.includes(d));
    if (bad.length) throw err('The condition uses ' + bad.join(', ') + ', which this expression does not have', cond);
    const rm = b.dims.slice();
    const keep = c.dims.filter(d => !rm.includes(d)), ix = keep.map(d => c.dims.indexOf(d)), bix = b.dims.map(d => c.dims.indexOf(d));
    const r = aggregate(c, keep, co => truthy(b.data[b.index(bix.map(k => co[k]))]) ? ix.map(k => co[k]) : null, method);
    r.info = { op:'SELECT-cond', method, removed:rm, cond:b, focus:rm };
    return [r];
  }
  if (kw === 'FILTER' || kw === 'EXCLUDE'){
    const b = evCond(m.cond, c, ctx);
    const bad = b.dims.filter(d => !c.dims.includes(d));
    if (bad.length) throw err('The condition uses ' + bad.join(', ') + ', which this expression does not have', m.cond);
    const bix = b.dims.map(d => c.dims.indexOf(d));
    const pass = dc => { const v = b.data[b.index(bix.map(k => dc[k]))]; return kw === 'FILTER' ? truthy(v) : !truthy(v); };
    const r = gather(c, c.dims, dc => pass(dc) ? dc : null);
    r.info = { op:kw, cond:b, pass, focus:b.dims.slice(), shorthand:m.shorthand };
    return [r];
  }
  throw err(kw + ' is not visualized yet');
}
function byAggregate(c, mp, method){
  const k = c.dims.indexOf(mp.from), dims = c.dims.slice(); dims[k] = mp.to;
  const r = aggregate(c, dims, co => { const t = mp.map[co[k]]; if (t < 0) return null; const d = co.slice(); d[k] = t; return d; }, method);
  r.info = { op:'BY-agg', method, src:mp.from, dst:mp.to, map:mp.map, text:mp.text, focus:[mp.from], renames:{ [mp.from]:mp.to } };
  return r;
}
function byAggregateJoint(c, mps, method){
  const k = c.dims.indexOf(mps[0].from), dims = c.dims.slice(); dims.splice(k, 1, ...mps.map(g => g.to));
  const r = aggregate(c, dims, co => { const t = mps.map(g => g.map[co[k]]); if (t.some(x => x < 0)) return null; const d = co.slice(); d.splice(k, 1, ...t); return d; }, method);
  r.info = { op:'BY-agg', method, src:mps[0].from, dst:mps[0].to, dsts:mps.map(g => g.to), map:mps[0].map, text:mps.map(g => g.text).join(', '), focus:[mps[0].from], renames:{ [mps[0].from]:mps[0].to }, joint:true };
  return r;
}
function byAllocate(c, mp, method){
  const note = ['CONSTANT','SPLIT'].includes(method) ? null : method + ' is an aggregation method; allocation uses CONSTANT here.';
  if (note) method = 'CONSTANT';
  const k = c.dims.indexOf(mp.to), dims = c.dims.slice(); dims[k] = mp.from;
  const counts = new Map(); for (const t of mp.map) if (t >= 0) counts.set(t, (counts.get(t) || 0) + 1);
  const r = gather(c, dims, dc => { const t = mp.map[dc[k]]; if (t < 0) return null; const s = dc.slice(); s[k] = t; return s; }, method === 'SPLIT' ? (dc, sc) => 1 / counts.get(sc[k]) : null);
  r.info = { op:'BY-alloc', method, src:mp.to, dst:mp.from, map:mp.map, text:mp.text, counts, note, focus:[mp.to], renames:{ [mp.to]:mp.from } };
  return r;
}
function modTrail(m, info){
  switch (info.op){
    case 'BY-agg': return 'BY ' + info.method + ' → ' + info.dst;
    case 'BY-alloc': return 'BY ' + info.method + ' → ' + info.dst;
    case 'REMOVE': return 'REMOVE ' + info.removed.join(', ');
    case 'KEEP': return 'KEEP ' + info.kept.join(', ');
    case 'ADD': return 'ADD ' + info.added.join(', ');
    case 'SELECT-item': return M.dims[info.dim].items[info.item];
    case 'SELECT-offset': return info.dim + (info.offset < 0 ? ' − ' : ' + ') + Math.abs(info.offset);
    case 'SELECT-group': return 'SELECT ' + info.to;
    default: return m.kw;
  }
}
function modStep(ctx, n, base){
  const results = applyModifier(base, n.mod, ctx);
  let cur = base;
  results.forEach((r, i) => {
    r.cube.label = cur.label; r.cube.trail = [...cur.trail, modTrail(n.mod, r.info)];
    if (ctx.record && !cur.inline){
      const pre = SETTINGS.autoPivot ? autoPivotAxes(cur.axes, r.info.focus) : null;
      r.cube.axes = deriveAxes(pre || cur.axes, r.cube.dims, r.info.renames || {});
      pushStep(ctx, { kind:'mod', mod:n.mod.kw, span:[n.ms, n.me], inputs:[cur], output:r.cube, lin:r.lin, info:r.info, prePivot:pre, part: results.length > 1 ? [i + 1, results.length] : null });
    }
    if (cur.inline) r.cube.inline = true;
    cur = r.cube;
  });
  return cur;
}
function fitTo(r, B){
  const tgt = B.dims, extra = r.dims.filter(d => !tgt.includes(d)), missing = tgt.filter(d => !r.dims.includes(d));
  const common = tgt.filter(d => r.dims.includes(d)), ix = common.map(d => r.dims.indexOf(d));
  const s1 = aggregate(r, common, co => ix.map(k => co[k]), 'SUM');
  const pos = common.map(d => tgt.indexOf(d));
  const s2 = gather(s1.cube, tgt, dc => pos.map(k => dc[k]));
  const cube = s2.cube;
  Object.assign(cube, { fmt: r.type === 'num' ? B.format : r.fmt, color:B.color, label:B.name, block:B.name, role:'target', trail:[], inline:false });
  return { cube, lin: composeLin(s1.lin, s2.lin), info:{ op:'FIT', extra, missing, focus:extra, block:B } };
}

function run(model, want){
  const prev = M;
  M = normalizeModel(model);
  try {
    const values = {};
    want.forEach(n => { const B = findBlock(n); if (!B) throw Object.assign(new Error('No block is named "' + n + '"'), { block:n }); blockCube(B); });
    for (const B of Object.values(M.blocks)) if (B.error) throw Object.assign(new Error(B.error), { block:B.name });
    let cells = 0;
    for (const B of Object.values(M.blocks)) if (B.cube && B.formula) cells += B.cube.count();
    want.forEach(n => {
      const B = findBlock(n), c = B.cube, items = c.dims.map(d => M.dims[d].items);
      const rows = [];
      for (let i = 0; i < c.size; i++) if (!isB(c.data[i])) { const co = c.coords(i), k = {}; c.dims.forEach((d, q) => { k[d] = items[q][co[q]]; }); rows.push({ at:k, v:c.data[i] }); }
      values[n] = { dims:c.dims.slice(), rows };
    });
    return { values, cells };
  } finally { M = prev; }
}
/* session(model): calculate a model once, then read any block's cube, or explain(name): every step of its formula, each
   with the input and output cubes and, per input, which cells feed each output cell (lin.maps). Used by trace-core.js. */
function session(model){
  const mine = normalizeModel(model), within = fn => (...a) => { const prev = M; M = mine; try { return fn(...a); } finally { M = prev; } };
  return {
    model: mine,
    cube: within(n => { const B = findBlock(n); if (!B) return null; const c = blockCube(B); if (B.error) throw Object.assign(new Error(B.error), { block:B.name }); return c; }),
    explain: within(n => {
      const B = findBlock(n); if (!B || !B.formula) return [];
      const ctx = makeCtx(true, B.formula); ctx.open = true; const ast = parseFormula(B.formula); const r = evSelf(ast, ctx, B);
      const f = fitTo(r, B); pushStep(ctx, { kind:'fit', span:[ast.s, ast.e], inputs:[r], output:f.cube, lin:f.lin, info:f.info });
      return ctx.steps;
    })
  };
}
root.PigmentCalc = { run, parse: parseFormula, session };
})(typeof window !== 'undefined' ? window : globalThis);
