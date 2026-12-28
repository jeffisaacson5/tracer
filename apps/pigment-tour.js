/* Pigment tour: the room, the screens hung in it, the engine under the floor, the camera and the player.
   Screens are real page elements placed in 3D, so text stays sharp and everything on them works. */
import * as THREE from 'three';
import { CSS3DRenderer, CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const D = window.PTData, P = window.PTScreens, { CH, STEPS } = window.PTSteps, { esc, n0, k } = P;
const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, small = () => innerWidth <= 820;
const stage = $('#stage'), domEl = $('#dom'), tags = $('#tags'), cap = $('#cap');
const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, part = (t, a, b) => ease(clamp((t - a) / (b - a), 0, 1));

/* ---------- state: one model for every screen ---------- */
const X = { m: {} }; let C = D.calc(); const U = {}; let step = -1, playing = false, map = false, ex = 0, token = 0, timer = 0;
const recalc = () => { C = D.calc(X.m); C.emea = Object.keys(C.net).filter((q) => q.includes('|EMEA|')).length; }; recalc();

/* ---------- room ---------- */
let ren; try { ren = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch (e) { /* the screens still work without it */ }
const scene = new THREE.Scene(), dscene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.5, 700);
const DAY = new THREE.Color('#E9E2D6'), NIGHT = new THREE.Color('#25211D'); scene.background = DAY.clone(); scene.fog = new THREE.Fog(DAY.clone(), 90, 300);
if (ren) { ren.setPixelRatio(Math.min(devicePixelRatio || 1, small() ? 1.5 : 2)); ren.toneMapping = THREE.ACESFilmicToneMapping; ren.toneMappingExposure = 1.02; ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap; ren.shadowMap.autoUpdate = false; stage.prepend(ren.domElement); scene.environment = new THREE.PMREMGenerator(ren).fromScene(new RoomEnvironment(), 0.04).texture; }
const css = new CSS3DRenderer({ element: domEl }); domEl.style.position = 'absolute';
const hemi = new THREE.HemisphereLight('#FFFFFF', '#CBBFAC', 0.9); scene.add(hemi);
const sun = new THREE.DirectionalLight('#FFF3E2', 2.1); sun.position.set(-46, 74, 40); sun.target.position.set(0, 0, -50); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 6; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.06; Object.assign(sun.shadow.camera, { left: -95, right: 95, top: 70, bottom: -60, near: 5, far: 240 }); scene.add(sun, sun.target);
const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.8, metalness: 0, envMapIntensity: 0.55 }, o));
const room = new THREE.Group(); scene.add(room);
const R1 = 52, R2 = 80, UP = 11.5, floorM = std('#EFE8DB', { roughness: 0.42, envMapIntensity: 0.35 }), stepM = std('#E4DBCA', { roughness: 0.6 });
const add = (g, m, o) => { const x = new THREE.Mesh(g, m); x.receiveShadow = true; Object.assign(x, o); (o && o.into || room).add(x); return x; };
{ const f = add(new THREE.RingGeometry(9, 260, 96), floorM); f.rotation.x = -Math.PI / 2;
  const ring = (r0, r1, h, y) => { const s = new THREE.Shape(); s.absarc(0, 0, r1, Math.PI * 0.12, Math.PI * 0.88, false); s.absarc(0, 0, r0, Math.PI * 0.88, Math.PI * 0.12, true); const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.15, bevelThickness: 0.15, bevelSegments: 3, curveSegments: 90 }); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return g; };
  [[70, 110, 3.6, 0], [72, 110, 3.6, 3.7]].forEach((a) => { const m = add(ring(...a), stepM); m.castShadow = true; });
  /* the opening down to the engine */
  add(new THREE.CylinderGeometry(9, 9, 13, 72, 1, true), std('#3A342E', { side: THREE.BackSide, roughness: 0.6 }), { }).position.y = -6.5;
  const lip = add(new THREE.TorusGeometry(9, 0.22, 14, 96), std('#2A2724', { metalness: 0.5, roughness: 0.35 })); lip.rotation.x = Math.PI / 2; lip.position.y = 0.05;
  const glow = add(new THREE.CircleGeometry(8.9, 64), new THREE.MeshBasicMaterial({ color: '#5B4334' })); glow.rotation.x = -Math.PI / 2; glow.position.y = -12.5; }

/* ---------- stations ---------- */
const FRONT = ['app', 'folders', 'metric', 'playground', 'diagram', 'agent'], BACK = ['board', 'frame', 'scenario', 'access', 'history', 'deploy'], ST = {};
const metal = std('#35302B', { metalness: 0.55, roughness: 0.38, envMapIntensity: 0.9 }), slabG = new RoundedBoxGeometry(12.3, 7.9, 0.34, 5, 0.17), footG = new RoundedBoxGeometry(5.6, 0.16, 3, 3, 0.07), legG = new RoundedBoxGeometry(0.5, 2.6, 0.22, 3, 0.08);
const shadowT = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(128, 64, 4, 128, 64, 64); g.addColorStop(0, 'rgba(45,34,20,.5)'); g.addColorStop(1, 'rgba(45,34,20,0)'); x.setTransform(2, 0, 0, 1, -128, 0); x.fillStyle = g; x.fillRect(0, 0, 256, 128); return new THREE.CanvasTexture(c); })();
[[FRONT, R1, 0, 16.4], [BACK, R2, 7.52, 13.6]].forEach(([ids, R, y0, gap]) => ids.forEach((id, i) => {
  const a = (i - 2.5) * gap * Math.PI / 180, g = new THREE.Group(); g.position.set(Math.sin(a) * R, y0 + 6.1, -Math.cos(a) * R); g.rotation.y = -a; room.add(g);
  const s = add(slabG, metal, { into: g }); s.position.z = -0.24; s.castShadow = true; [-3.4, 3.4].forEach((x) => { const l = add(legG, metal, { into: g }); l.position.set(x, -4.95, -0.3); l.castShadow = true; const f = add(footG, metal, { into: g }); f.scale.x = 0.36; f.position.set(x, -6.02, -0.2); f.castShadow = true; });
  const c = new THREE.Mesh(new THREE.PlaneGeometry(19, 9), new THREE.MeshBasicMaterial({ map: shadowT, transparent: true, depthWrite: false })); c.rotation.x = -Math.PI / 2; c.position.set(0, -6.05, 0.3); g.add(c);
  const el = document.createElement('div'); el.className = 'scr far'; el.dataset.st = id; el.setAttribute('aria-label', (CH.find((q) => q[0] === id) || [])[1]);
  const o = new CSS3DObject(el); o.scale.setScalar(0.01); o.position.copy(g.position); o.quaternion.copy(g.quaternion); dscene.add(o); ST[id] = { id, el, o, g, L: {}, up: y0 }; U[id] = {};
}));
const world = (id, x, y, z) => ST[id].g.localToWorld(V((x - 600) / 100, (380 - y) / 100, (z || 0) / 100));

/* draw a screen: keep elements between draws, so layers glide to where they go next */
function draw(id) {
  const s = ST[id]; if (!s) return; const here = cur() === id && !map, e = here ? ex : 0; X.ex = e; const u = U[id], list = P.make(id, u, C, X), seen = new Set(), lift = here && !u.touched && STEPS[step] && STEPS[step].lift;
  s.el.classList.toggle('focus', !!lift); s.top = 0;
  list.forEach((l) => {
    seen.add(l.id); let n = s.L[l.id]; const nu = !n; if (nu) { n = s.L[l.id] = document.createElement('div'); n.dataset.id = l.id; s.el.appendChild(n); }
    const z = l.abs ? Math.max(l.z, 12) : l.z * e + (l.z ? 1 : 0) + Math.min(l.z, 600) / 200; s.top = Math.max(s.top, z); l.zz = z;
    const cls = 'ly ' + l.cls + (l.hide ? ' hide' : '') + (z > 14 ? ' up' : '') + (lift && lift.includes(l.id) ? ' lift' : '') + (nu ? ' nt' : ''); if (n.className !== cls) n.className = cls;
    n.style.width = l.w + 'px'; n.style.height = l.h + 'px'; n.style.transform = `translate3d(${l.x}px,${l.y}px,${z.toFixed(1)}px)`; if (l.act) n.dataset.act = l.act; else delete n.dataset.act;
    if (n._h !== l.html) { const a = document.activeElement, keep = a && n.contains(a) && a.dataset.in; if (keep) { patch(n, l.html); } else n.innerHTML = l.html; n._h = l.html; }
    if (nu) requestAnimationFrame(() => n.classList.remove('nt'));
  });
  Object.keys(s.L).forEach((q) => { if (!seen.has(q) && q[0] !== '~') { s.L[q].remove(); delete s.L[q]; } });
  (list.lines || []).forEach((q) => { const key = '~' + q.id; let n = s.L[key]; if (!n) { n = s.L[key] = document.createElement('div'); s.el.appendChild(n); } n.className = 'ln' + (q.off ? ' off' : '') + (q.hot ? ' hot' : ''); const f = (z) => z * e + 1.5, a = [q.a[0], q.a[1], f(q.a[2])], b = [q.b[0], q.b[1], f(q.b[2])], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], h = Math.hypot(dx, dy); n.style.width = Math.hypot(h, dz) - 4 + 'px'; n.style.transform = `translate3d(${a[0]}px,${a[1]}px,${a[2]}px) rotateZ(${Math.atan2(dy, dx)}rad) rotateY(${-Math.atan2(dz, h)}rad)`; });
  s.list = list; wake();
}
/* someone is typing: change everything around the field, never the field itself */
function patch(n, html) { const t = document.createElement('div'); t.innerHTML = html; const a = document.activeElement; $$('pre', n).forEach((p, i) => { const q = $$('pre', t)[i]; if (q) p.innerHTML = q.innerHTML; }); if (a.type === 'range') { $$('b,p,.dr', n).forEach((p, i) => { const q = $$('b,p,.dr', t)[i]; if (q) p.innerHTML = q.innerHTML; }); } }
const cur = () => (STEPS[step] || {}).st;
const drawAll = () => Object.keys(ST).forEach(draw);

/* ---------- the engine: every cube is one number in the sample model ---------- */
const eng = new THREE.Group(); eng.position.set(0, -44, 0); eng.visible = false; scene.add(eng);
const EN = { cells: [], stage: 'all', from: 'all', t0: 0 };
const elight = new THREE.PointLight('#FFE3C8', 900, 120, 1.75); elight.position.set(6, 22, 12); eng.add(elight);
{ const f = new THREE.Mesh(new THREE.CircleGeometry(60, 72), std('#4A423A', { roughness: 0.95, envMapIntensity: 0.12 })); f.rotation.x = -Math.PI / 2; f.position.y = -0.62; eng.add(f); const g = new THREE.GridHelper(110, 55, '#6B6052', '#5A5046'); g.material.transparent = true; g.material.opacity = 0.38; g.position.y = -0.6; eng.add(g); }
const SP = 0.62, EP = { orders: [-14, 0, 0], units: [-7.500, 0, 0], price: [-4, 0, 6], gross: [-0.500, 0, 0], discount: [3, 0, 6], net: [6.500, 0, 0], byregion: [13.500, 0, 0] }, PLATE = { orders: [5, 4.500], units: [5, 4.200], price: [3.600, 1.600], gross: [5, 4.200], discount: [3, 1.600], net: [5, 4.200], byregion: [5, 3] };
const EC = { rest: new THREE.Color('#A99C86'), wake: new THREE.Color('#E9DFCB'), hot: new THREE.Color('#E07A4B'), off: new THREE.Color('#544D45'), zero: new THREE.Color('#77614F') };
const epl = {}; Object.keys(EP).forEach((id) => { const m = new THREE.Mesh(new RoundedBoxGeometry(PLATE[id][0], 0.34, PLATE[id][1], 3, 0.12), std('#3B352F', { roughness: 0.45, metalness: 0.35 })); m.position.set(EP[id][0], -0.42, EP[id][2]); eng.add(m); epl[id] = m; });
const at3 = (b, p, r, m) => V(EP[b][0] + (m - 2.5) * SP, (2 - r) * 1.02 + 0.12, EP[b][2] + (p - 1.5) * 0.86);
['units', 'gross', 'net'].forEach((b) => D.PRODUCT.forEach((p, pi) => D.REGION.forEach((r, ri) => D.MONTH.forEach((m, mi) => { const q = p + '|' + r + '|' + m; EN.cells.push({ b, p, r, m, home: at3(b, pi, ri, mi), blank: C.net[q] == null, i: pi * 6 + mi }); }))));
D.LINES.forEach((l, i) => EN.cells.push({ b: 'orders', r: l.region, m: l.month, p: l.product, home: V(EP.orders[0] + (i % 9 - 4) * 0.5, 0.1, (Math.floor(i / 9) - 2.5) * 0.66), i }));
D.PRODUCT.forEach((p, i) => EN.cells.push({ b: 'price', p, home: V(EP.price[0] + (i - 1.5) * 0.8, 0.12, EP.price[2]), i })); D.REGION.forEach((r, i) => EN.cells.push({ b: 'discount', r, home: V(EP.discount[0] + (i - 1) * 0.8, 0.12, EP.discount[2]), i }));
D.REGION.forEach((r, ri) => D.MONTH.forEach((m, mi) => EN.cells.push({ b: 'byregion', r, m, home: V(EP.byregion[0] + (mi - 2.5) * SP, 0.12, (ri - 1) * 0.86), i: mi })));
const cube = new THREE.InstancedMesh(new RoundedBoxGeometry(0.46, 0.46, 0.46, 3, 0.07), new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.3, envMapIntensity: 0.8 }), EN.cells.length); cube.frustumCulled = false; eng.add(cube);
const ghost = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#B8AA94', transparent: true, opacity: 0 })); { const e = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.44, 0.44, 0.44)).attributes.position.array, out = []; EN.cells.filter((c) => c.blank && c.b === 'net').forEach((c) => { for (let i = 0; i < e.length; i += 3) out.push(e[i] + c.home.x, e[i + 1] + c.home.y, e[i + 2] + c.home.z); }); ghost.geometry.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); eng.add(ghost); }
const pipes = {}; [['orders', 'units'], ['units', 'gross'], ['price', 'gross'], ['gross', 'net'], ['discount', 'net'], ['net', 'byregion']].forEach(([a, b]) => { const A = EP[a], B = EP[b], cu = A[2] ? new THREE.CubicBezierCurve3(V(A[0] + 0.5, -0.3, A[2] - 0.8), V(A[0] + 0.5, -0.3, A[2] - 3), V(B[0] - 1, -0.3, 4), V(B[0] - 1, -0.3, 2.1)) : new THREE.LineCurve3(V(A[0] + PLATE[a][0] / 2, -0.3, 0), V(B[0] - PLATE[b][0] / 2, -0.3, 0)); const m = new THREE.Mesh(new THREE.TubeGeometry(cu, 40, 0.09, 8), std('#6B6155', { emissive: '#E07A4B', emissiveIntensity: 0 })); eng.add(m); pipes[a + '-' + b] = { cu, m }; });
const WK = [[1.500, -10], [6.500, -11.500], [11.500, -10]].map(([x, z]) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(0.001); const b = new THREE.Mesh(new RoundedBoxGeometry(3.8, 0.7, 3, 4, 0.16), std('#4B443C', { metalness: 0.5, roughness: 0.35 })), t = new THREE.Mesh(new RoundedBoxGeometry(3, 0.12, 2.200, 2, 0.05), std('#8A7B68', { emissive: '#E07A4B', emissiveIntensity: 0.12 })); b.position.y = -0.2; t.position.y = 0.2; g.add(b, t); eng.add(g); return g; });
const pulse = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 16, 12), new THREE.MeshBasicMaterial({ color: '#FFB48A' }), 12); pulse.frustumCulled = false; eng.add(pulse);
const O = new THREE.Object3D(), col = new THREE.Color(), tmp = V();
const ORDER = ['all', 'sparse', 'edit', 'scope', 'work', 'sum', 'zero'];
const POSE = {
  /* returns how one cube stands at a stage: lift, scale, colour, and where it is */
  all: (c) => ({ s: c.blank ? 0 : 1, c: 'rest' }), sparse: (c) => ({ s: c.blank ? 0 : 1, c: c.b === 'net' ? 'wake' : 'off' }),
  edit: (c) => ({ s: c.blank ? 0 : 1, c: c.b === 'discount' && c.r === 'EMEA' ? 'hot' : c.b === 'net' || c.b === 'byregion' ? 'wake' : 'off' }),
  scope: (c) => ({ s: c.blank ? 0 : 1, y: c.b === 'net' && c.r === 'EMEA' ? 1.7 : 0, c: (c.b === 'net' && c.r === 'EMEA') || (c.b === 'discount' && c.r === 'EMEA') ? 'hot' : 'off' }),
  work: (c) => c.b === 'net' && c.r === 'EMEA' && !c.blank ? { s: 0.9, c: 'hot', to: c.w } : { s: c.blank ? 0 : 1, c: 'off' },
  sum: (c) => ({ s: c.blank ? 0 : 1, y: 0, c: c.r === 'EMEA' && c.m === 'Mar 27' && (c.b === 'net' || c.b === 'byregion') ? 'hot' : 'off' }),
  zero: (c) => ({ s: c.blank ? (c.b === 'net' ? 1 : 0) : 1, c: c.b === 'net' ? (c.blank ? 'zero' : 'wake') : 'off' })
};
{ let q = 0; EN.cells.filter((c) => c.b === 'net' && c.r === 'EMEA' && !c.blank).forEach((c) => { const w = q % 3, i = Math.floor(q / 3); c.w = V(WK[w].position.x + (i % 3 - 1) * 0.8, 0.62, WK[w].position.z + (Math.floor(i / 3) - 0.5) * 0.8); q++; }); }
function engine(now) {
  const t = reduce ? 9 : (now - EN.t0) / 1000, A = POSE[EN.from], B = POSE[EN.stage], wk = part(t, 0, 0.9);
  WK.forEach((g) => { const v = mix(EN.from === 'work' ? 1 : 0, EN.stage === 'work' ? 1 : 0, wk); g.scale.setScalar(Math.max(0.001, v)); });
  EN.cells.forEach((c, i) => {
    const a = A(c), b = B(c), d = 0.25 + (c.i || 0) * 0.022 + (EN.stage === 'zero' ? 0.8 : 0), u = part(t, d, d + 0.9), pa = tmp.copy(a.to || c.home), pb = b.to || c.home; pa.y += a.y || 0;
    O.position.set(mix(pa.x, pb.x, u), mix(pa.y, pb.y + (b.y || 0), u) + (a.to || b.to ? Math.sin(u * Math.PI) * 3 : 0), mix(pa.z, pb.z, u)); if (EN.stage === 'edit' && c.b === 'discount' && c.r === 'EMEA') O.position.y += Math.abs(Math.sin(clamp(t, 0, 3.14 / 3) * 3)) * 0.8;
    let s = mix(a.s, b.s, u); if (EN.stage === 'work' && b.to && t > 1.6) s *= 1 + Math.max(0, Math.sin(t * 5 - (c.i || 0))) * 0.16; if (EN.stage === 'sum' && c.b === 'byregion' && c.r === 'EMEA' && c.m === 'Mar 27') s *= 1 + part(t, 1.6, 2.1) * 0.5; if (c.b === 'orders') s *= 0.72;
    O.scale.setScalar(Math.max(s, 0.0001)); O.updateMatrix(); cube.setMatrixAt(i, O.matrix); col.copy(EC[a.c]).lerp(EC[b.c], u); cube.setColorAt(i, col);
  });
  cube.instanceMatrix.needsUpdate = true; if (cube.instanceColor) cube.instanceColor.needsUpdate = true;
  ghost.material.opacity = mix(EN.from === 'sparse' ? 0.75 : 0, EN.stage === 'sparse' ? 0.75 : 0, wk);
  const paths = EN.stage === 'edit' ? [['discount-net', 0.7], ['net-byregion', 1.9]] : EN.stage === 'all' ? Object.keys(pipes).map((q, i) => [q, 0.6 + i * 0.25]) : EN.stage === 'sum' ? [['net-byregion', 0.6]] : []; let n = 0;
  Object.entries(pipes).forEach(([q, p]) => { const w = paths.find((x) => x[0] === q); p.m.material.emissiveIntensity = w && t > w[1] ? 0.55 : 0; });
  paths.forEach(([q, d]) => [0, 0.16].forEach((g) => { if (n >= 12) return; const u = reduce ? -1 : ((t - d) / 1.6 - g) % 1.7; O.position.copy(pipes[q].cu.getPoint(clamp(u, 0, 1))); O.scale.setScalar(u > 0 && u < 1 ? 1 - g * 2 : 0.0001); O.updateMatrix(); pulse.setMatrixAt(n++, O.matrix); }));
  for (; n < 12; n++) { O.scale.setScalar(0.0001); O.updateMatrix(); pulse.setMatrixAt(n, O.matrix); } pulse.instanceMatrix.needsUpdate = true;
}
const ETAG = () => { const nm = (id, sub, hot) => [V(EP[id][0], id === 'price' || id === 'discount' ? 1.1 : id === 'byregion' || id === 'orders' ? 1.5 : 3.5, EP[id][2]), D.BLOCK[id].n, sub, hot]; const s = EN.stage;
  if (s === 'all') return [nm('orders', D.LINES.length + ' loaded rows'), nm('units', C.stored + ' numbers'), nm('price', 'Typed in'), nm('gross', C.stored + ' numbers'), nm('discount', 'Typed in'), nm('net', C.stored + ' numbers'), nm('byregion', '18 numbers')];
  if (s === 'sparse' || s === 'zero') return [nm('net', s === 'zero' ? C.possible + ' stored' : C.stored + ' stored, ' + (C.possible - C.stored) + ' blank', 1)];
  if (s === 'edit') return [nm('discount', 'EMEA, 8% to 6%', 1), nm('units', 'Asleep'), nm('gross', 'Asleep'), nm('net', 'Wakes first'), nm('byregion', 'Wakes next')];
  if (s === 'scope') return [[V(6.500, 4.700, 0), 'EMEA only', C.emea + ' cells to work out', 1], nm('byregion', '6 cells follow')];
  if (s === 'work') return WK.map((g, i) => [V(g.position.x, 1.900, g.position.z), 'Machine ' + (i + 1), [0, 1, 2].map((w) => Math.floor((C.emea + 2 - w) / 3))[i] + ' cells', 0]);
  return [nm('net', 'Four products, one region, one month'), nm('byregion', n0(C.by['EMEA|Mar 27']), 1)]; };

/* ---------- labels that follow a point in the room ---------- */
let pins = [];
function setPins(a) { tags.innerHTML = ''; pins = a.map(([p, t, s, hot, act]) => { const e = document.createElement(act ? 'button' : 'div'); e.className = 'tag' + (hot ? ' hot' : ''); e.innerHTML = esc(t) + (s ? `<small>${esc(s)}</small>` : ''); if (act) { e.style.pointerEvents = 'auto'; e.onclick = act; e.style.minHeight = '28px'; } tags.appendChild(e); return { p, e }; }); wake(); }
function placePins() { const taken = []; pins.forEach((q) => { const v = tmp.copy(q.p).project(cam), x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H, w = q.e.offsetWidth, h = q.e.offsetHeight; let X0 = clamp(x - w / 2, 6, W - w - 6), Y0 = y - h - 4; taken.forEach((b) => { if (X0 < b[0] + b[2] + 4 && X0 + w + 4 > b[0] && Y0 < b[1] + b[3] + 3 && Y0 + h + 3 > b[1]) Y0 = b[1] - h - 4; }); taken.push([X0, Y0, w, h]); q.e.style.transform = `translate(${X0.toFixed(1)}px,${Y0.toFixed(1)}px)`; q.e.style.opacity = v.z < 1 && !fly.on ? 1 : 0; }); }

/* ---------- camera: it looks at a part of a screen, or a point in the engine, and frames it beside the text ---------- */
let W = 1, H = 1, dirty = true; const wake = () => { dirty = true; };
const view = { c: V(0, 6, 0), yaw: 0, pitch: 0.1, d: 60, base: 0, ox: 0, oy: 0 }, usr = { yaw: 0, pitch: 0, z: 1, x: 0, y: 0 }, sm = { yaw: 0, pitch: 0, z: 1, x: 0, y: 0 }, fly = { on: false }, ptr = { x: 0, y: 0 };
function free() { if (small()) { const ch = cap.offsetHeight + 84; return { x: 6, y: 8, w: W - 12, h: Math.max(150, H - ch - 14) }; } const l = cap.offsetWidth + 34; return { x: l, y: 20, w: W - l - 22, h: H - 20 - 92 }; }
/* on a phone, look at the part of the screen the step is about */
const PHONE_ST = { app: [226, 60, 670, 690], folders: [226, 60, 740, 690], metric: [226, 60, 740, 420], playground: [226, 60, 640, 460], diagram: [236, 60, 860, 640], board: [226, 60, 700, 600], frame: [310, 124, 800, 570], agent: [724, 62, 466, 690], scenario: [226, 60, 760, 560], access: [226, 60, 480, 530], history: [226, 60, 780, 600], deploy: [226, 60, 960, 560] };
const PHONE = { 1: [0, 0, 1200, 760], 3: [0, 60, 660, 560], 9: [226, 60, 960, 690] };
function frame(s) {
  const f = free(), K = H / 2 / Math.tan(cam.fov * Math.PI / 360), out = { yaw: (s.yaw || 0) * Math.PI / 180, pitch: (s.pitch || 0) * Math.PI / 180, ox: W / 2 - (f.x + f.w / 2), oy: H / 2 - (f.y + f.h / 2) }; let w, h;
  if (s.st === 'map') { out.c = V(0, 6, -46); w = 98; h = 58; out.base = 0; out.pitch = 0.3; out.yaw = 0; }
  else if (s.st === 'engine') { const e = s.e, big = e === 'all' || e === 'edit'; out.c = V(...(big ? [0.6, 0.6, 1.5] : e === 'sum' ? [10, 0.8, 0] : e === 'work' ? [6.5, 0, -5.5] : e === 'scope' ? [6.8, 2.6, 0] : [7, 1.5, 0])).add(eng.position); w = big ? 34 : e === 'sum' ? 19 : e === 'work' ? 17 : e === 'scope' ? 12 : 10; h = big ? 15 : e === 'work' ? 13 : e === 'scope' ? 11.5 : 9; if (small() && big) { w = 21; out.yaw = 1.02; } out.base = 0;  }
  else { if (small()) out.yaw *= 0.45; const st = ST[s.st], r = small() && (PHONE[STEPS.indexOf(s)] || PHONE_ST[s.st]) || s.at || [0, 0, 1200, 760], z = (st.top || 0) * 0.4; out.c = world(s.st, r[0] + r[2] / 2, r[1] + r[3] / 2, z); const cy = Math.cos(out.yaw), e = ex * (st.top || 0) / 100; w = r[2] / 100 * cy + e * Math.abs(Math.sin(out.yaw)) + 0.6; h = r[3] / 100 + e * Math.sin(out.pitch) + 0.6; out.base = st.g.rotation.y; w *= 1 + 0.05 * e; h *= 1 + 0.07 * e;  }
  out.d = Math.max(w * K / f.w, h * K / f.h); return out;
}
const eye = (v, u) => { const y = v.base + v.yaw + (u ? u.yaw : 0), p = clamp(v.pitch + (u ? u.pitch : 0), -0.12, 1.3), d = v.d * (u ? u.z : 1); return V(Math.sin(y) * Math.cos(p) * d, Math.sin(p) * d, Math.cos(y) * Math.cos(p) * d).add(v.c); };
function goTo(s, quick) {
  const b = frame(s), under = (v) => v.c.y < -20, a = Object.assign({}, view, { c: view.c.clone() }); Object.assign(usr, { yaw: 0, pitch: 0, z: 1, x: 0, y: 0 });
  const ea = eye(a, sm), eb = eye(b), dist = ea.distanceTo(eb), dive = under(a) !== under(b); if (b.base - a.base > Math.PI) a.base += 2 * Math.PI;
  Object.assign(fly, { on: true, t: 0, T: quick || reduce ? 0.01 : dive ? 3 : clamp(0.9 + dist / 38, 1.1, 2.6), a, b, ea, eb, la: a.c.clone(), dive }); if (dive) fly.path = new THREE.CatmullRomCurve3(under(b) ? [ea, V(0, 20, 1), V(0, 2, 0.5), V(0, -14, 3), eb] : [ea, V(0, -14, 3), V(0, 2, 0.5), V(0, 20, 1), eb], false, 'catmullrom', 0.4); wake();
}
function camera(dt) {
  if (fly.on) {
    fly.t += dt / fly.T; const t = clamp(fly.t, 0, 1), u = ease(t), { a, b } = fly; let p;
    if (fly.dive) p = fly.path.getPoint(u); else { p = fly.ea.clone().lerp(fly.eb, u); const far = fly.ea.distanceTo(fly.eb); if (far > 9 && a.c.distanceTo(b.c) > 6) { const mid = V(0, Math.max(a.c.y, b.c.y) + 1, 0), q = Math.sin(u * Math.PI); p.lerp(mid, q * 0.24); } }
    const look = fly.la.clone().lerp(b.c, part(t, fly.dive ? 0.12 : 0, fly.dive ? 0.8 : 0.92)); cam.position.copy(p); cam.up.set(0, 1, 0); cam.lookAt(look); offset(mix(a.ox, b.ox, u), mix(a.oy, b.oy, u));
    if (t >= 1) { fly.on = false; Object.assign(view, b); Object.assign(sm, usr); far(); } wake(); return;
  }
  const f = 1 - Math.exp(-dt * 9); let mv = 0; for (const q in sm) { const to = usr[q] + (q === 'yaw' && !map ? ptr.x * 0.03 : q === 'pitch' && !map ? ptr.y * 0.02 : 0), d = to - sm[q]; sm[q] += d * f; mv += Math.abs(d); } if (mv > 0.0004) wake();
  cam.position.copy(eye(view, sm)); cam.lookAt(view.c); offset(view.ox - sm.x, view.oy - sm.y);
}
function offset(x, y) { cam.setViewOffset(W, H, x, y, W, H); }
function far() { const id = cur(); Object.values(ST).forEach((s) => { s.el.classList.toggle('far', map || s.id !== id); }); }
function visible() { const id = cur(), phone = small(), dv = fly.on && fly.dive, down = dv ? (id === 'engine') === (fly.t > 0.5) : id === 'engine'; room.visible = dv ? cam.position.y > -13 : !down; eng.visible = dv ? cam.position.y < 9 : down; const dark = dv ? clamp(-cam.position.y / 16, 0, 1) : down ? 1 : 0; scene.fog.near = Math.max(90, cam.position.distanceTo(view.c) + 45); scene.fog.far = scene.fog.near + 210; scene.background.copy(DAY).lerp(NIGHT, dark); scene.fog.color.copy(scene.background); hemi.intensity = mix(0.9, 0.42, dark); sun.intensity = mix(2.1, 0.75, dark); document.body.classList.toggle('dark', dark > 0.5); if (ren) floorM.envMapIntensity = 0.35;
  const dir = cam.getWorldDirection(V(0, 0, 0)); Object.values(ST).forEach((s) => { const v = tmp.copy(s.g.position).sub(cam.position), ahead = v.dot(dir) > 2; s.o.visible = !down && ahead && (map || s.id === id || fly.on && !phone || (!phone && v.length() < 70)); }); }
function size() { W = stage.clientWidth; H = stage.clientHeight; cam.aspect = W / H; cam.updateProjectionMatrix(); if (ren) ren.setSize(W, H); css.setSize(W, H); wake(); }
let last = 0, shadows = 3;
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; if (cur() === 'engine' && !document.hidden) wake(); if (!dirty) return; dirty = false;
  camera(dt); visible(); if (eng.visible) engine(now); if (ren) { if (shadows) { ren.shadowMap.needsUpdate = true; shadows--; } ren.render(scene, cam); } css.render(dscene, cam); placePins();
}

/* ---------- pointer that shows what is being pressed ---------- */
const cursor = document.createElement('div'); cursor.id = 'cur'; cursor.innerHTML = '<svg width="26" height="30" viewBox="0 0 26 30"><path d="M4 3l17 13-8 1.200 4.500 8.600-4 2-4.300-8.700L4 24z" fill="#1F1E1D" stroke="#FDFBF7" stroke-width="1.800" stroke-linejoin="round"/></svg>';
const sleep = (ms, t) => new Promise((r, j) => setTimeout(() => t === token ? r() : j('stop'), reduce ? Math.min(ms, 900) : ms));
function api(t, id) {
  const s = ST[id], locate = (e) => { let x = e.offsetWidth / 2, y = e.offsetHeight / 2, n = e; while (n && !n.classList.contains('ly')) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; } const l = s.list.find((q) => n && q.id === n.dataset.id); return l && [l.x + Math.min(x, l.w - 10), l.y + y, l.zz + 6]; };
  const put = (p) => { cursor.style.opacity = 1; cursor.style.transform = `translate3d(${p[0]}px,${p[1]}px,${p[2]}px)`; };
  const a = { wait: (ms) => sleep(ms, t), set: async (o) => { Object.assign(U[id], o); draw(id); await sleep(20, t); },
    click: async (sel, o) => { const e = $(sel, s.el), p = e && locate(e); if (p) { if (cursor.parentNode !== s.el) { cursor.style.transform = `translate3d(${p[0] + 160}px,${p[1] + 120}px,${p[2] + 20}px)`; s.el.appendChild(cursor); await sleep(60, t); } put(p); await sleep(760, t); cursor.classList.add('press'); await sleep(170, t); cursor.classList.remove('press'); } if (typeof o === 'string') act(o, 1); else if (o) await a.set(o); await sleep(240, t); },
    type: async (key, to) => { let v = U[id][key] || '', i = 0; while (i < v.length && v[i] === to[i]) i++; while (v.length > i) { v = v.slice(0, -1); await a.set({ [key]: v }); await sleep(30, t); } while (v.length < to.length) { v = to.slice(0, v.length + 1); await a.set({ [key]: v }); await sleep(46, t); } },
    drag: async (wid, c, r) => { const w = wids().find((q) => q.id === wid), h = $('[data-drag="' + wid + '"]', s.el); if (!w || !h) return; await a.click('[data-drag="' + wid + '"]', { sel: wid }); const p = locate(h); put([p[0] + (c - w.c) * P.CW, p[1] + (r - w.r) * P.RH, p[2]]); place(wid, { c, r }); await sleep(900, t); } };
  return a;
}

/* ---------- what the buttons on the screens do ---------- */
const wids = () => (U.board.ws || P.WID).map((w) => Object.assign({}, w));
const hits = (a, b) => a.c < b.c + b.w && b.c < a.c + a.w && a.r < b.r + b.h && b.r < a.r + a.h;
/* move or resize a widget, and push anything it lands on down the board */
function place(id, o) { const ws = wids(), w = ws.find((q) => q.id === id); Object.assign(w, o); w.w = clamp(w.w, 2, 12); w.h = clamp(w.h, 1, 8); w.c = clamp(w.c, 0, 12 - w.w); w.r = clamp(w.r, 0, 11); const done = [w]; ws.filter((q) => q !== w).sort((a, b) => a.r - b.r).forEach((q) => { let g = 0, h; while ((h = done.find((d) => hits(d, q))) && g++ < 30) q.r = h.r + h.h; done.push(q); }); ws.slice().sort((a, b) => a.r - b.r).forEach((q) => { while (q.r > 0 && q !== w && !ws.some((x) => x !== q && hits(x, Object.assign({}, q, { r: q.r - 1 })))) q.r--; }); U.board.ws = ws; draw('board'); }
const changed = () => { recalc(); drawAll(); };
function act(s, script) {
  const id = cur(), u = U[id] || {}, i = s.indexOf(':'), v = i < 0 ? s : s.slice(0, i), q = i < 0 ? '' : s.slice(i + 1), T = (o) => { Object.assign(u, o); if (!script) u.touched = 1; draw(id); };
  switch (v) {
    case 'go': return jump(q);
    case 'fold': return u.view === 'drawers' ? T({ hot: u.hot === q ? '' : q }) : T({ open: Object.assign({}, u.open, { [q]: !(u.open || {})[q] }) });
    case 'fview': return T({ view: q }); case 'ftype': return T({ type: q }); case 'fpick': return T({ pick: q === 'check' && !u.pick }); case 'fmove': return T({ pick: 0, moved: 1, open: { f11: 1 }, hot: 'f11' });
    case 'mview': return T({ fan: !u.fan, cell: '' }); case 'page': return T({ page: q, cell: '' }); case 'pivot': return T({ pivot: u.pivot === 'rows' ? 'pages' : 'rows', fan: 0, cell: '' }); case 'cell': return T({ cell: u.cell === q ? '' : q, fan: 0 });
    case 'pmode': return T({ mode: q }); case 'pdim': { const d = u.dims || ['Region', 'Month'], n = ['Product', 'Region', 'Month'].filter((x) => x === q ? !d.includes(x) : d.includes(x)); return n.length ? T({ dims: n }) : 0; } case 'pf': return T({ f: q }); case 'pg': return T({ g: q }); case 'pcmp': return T(u.cmp ? { cmp: 0 } : { cmp: 1, f: D.BLOCK.net.formula, g: "'Units sold' * 'List price' * (1 - Discount)", mode: 'auto' });
    case 'pmake': return T({ made: 1 }); case 'prep': return T({ f: u.g });
    case 'dnode': return T({ at: q, path: 0 }); case 'ddir': return T({ dir: q, path: 0 }); case 'dpath': return T(u.path ? { path: 0 } : { path: q.split('|'), dir: '' }); case 'dacc': return T({ acc: !u.acc });
    case 'amode': return T({ amode: q, stage: 2 }); case 'aok': return T({ done: (u.done || 0) + 1 }); case 'ano': return T({ amode: 'Plan' });
    case 'bedit': return T({ edit: 1 }); case 'bdone': return T({ edit: 0, sel: '' }); case 'bsel': return u.edit ? T({ sel: q }) : 0;
    case 'badd': { const ws = wids(), n = 'n' + Date.now().toString(36), sz = { kpi: [3, 2], chart: [6, 4], grid: [12, 5], text: [4, 2], button: [4, 1], space: [12, 1] }[q]; const nw = { id: n, t: q, c: 0, r: 0, w: sz[0], h: sz[1] }; for (let r = 0, ok = 0; r < 14 && !ok; r++) for (let c = 0; c <= 12 - nw.w; c++) if (!ws.some((w) => hits(Object.assign({}, nw, { c, r }), w))) { nw.c = c; nw.r = r; ok = 1; break; } if (nw.r + nw.h > 12) return; u.ws = ws.concat(nw); return T({ sel: n }); }
    case 'bw': { const w = wids().find((x) => x.id === u.sel); return w && place(w.id, { w: w.w + +q }); } case 'bdel': u.ws = wids().filter((x) => x.id !== u.sel); return T({ sel: '' });
    case 'bdup': { const w = wids().find((x) => x.id === u.sel); if (!w) return; const n = 'n' + Date.now().toString(36); u.ws = wids().concat(Object.assign({}, w, { id: n, r: w.r + w.h })); u.sel = n; return place(n, {}); }
    case 'fpub': return T({ pub: !u.pub }); case 'fsave': return T({ ask: 1 }); case 'fno': return T({ ask: 0, d: null }); case 'fok': X.m = { price: (X.m || {}).price, discount: Object.assign({}, (X.m || {}).discount, { EMEA: u.d == null ? C.disc.EMEA : u.d }) }; T({ ask: 0 }); return changed();
    case 'scn': { const on = (u.on || ['Default']).slice(), j = on.indexOf(q); if (j >= 0) { if (on.length > 1) on.splice(j, 1); } else on.push(q); return T({ on, fan: 0 }); }
    case 'who': return T({ who: q }); case 'hprof': return T({ prof: !u.prof });
    case 'dskip': return u.sent ? 0 : T({ off: Object.assign({}, u.off, { [q]: !(u.off || {})[q] }) }); case 'dpush': return T(u.sent ? { sent: 0, off: {} } : { sent: 1 });
  }
}
domEl.addEventListener('click', (e) => { if (moved) return; if (map) { const q = e.target.closest('.scr'); return q && jump(q.dataset.st); } const b = e.target.closest('[data-act]'); if (b) { stop(); act(b.dataset.act); } });
domEl.addEventListener('input', (e) => { const i = e.target.dataset.in, u = U[cur()]; if (!i || !u) return; stop(); if (i === 'disc') u.d = e.target.value / 100; else u[i] = e.target.value; draw(cur()); });
domEl.addEventListener('focusin', (e) => { if (e.target.dataset.in) stop(); });

/* ---------- turning, moving and zooming by hand ---------- */
const pts = new Map(); let moved = false, grab = null, pinch = 0;
const scale = () => H / 2 / Math.tan(cam.fov * Math.PI / 360) / (view.d * sm.z) / 100;
stage.addEventListener('pointerdown', (e) => { moved = false; if (e.target.closest('textarea,input')) return; const g = e.target.closest('[data-drag],[data-size]'); pts.set(e.pointerId, [e.clientX, e.clientY]); grab = null; if (g) { stop(); const id = g.dataset.drag || g.dataset.size, w = wids().find((q) => q.id === id); U.board.sel = id; grab = { id, w, size: !!g.dataset.size, x: e.clientX, y: e.clientY }; } });
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse' && !pts.size) { ptr.x = e.clientX / W - 0.5; ptr.y = e.clientY / H - 0.5; if (!reduce) wake(); } const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; if (!moved && Math.hypot(dx, dy) < 5) return; if (!moved) { moved = true; stop(); stage.classList.add('drag'); }
  if (grab) { const s = scale() * Math.cos(view.yaw + sm.yaw), a = Math.round((e.clientX - grab.x) / s / P.CW), b = Math.round((e.clientY - grab.y) / scale() / P.RH), o = grab.size ? { w: grab.w.w + a, h: grab.w.h + b } : { c: grab.w.c + a, r: grab.w.r + b }, key = JSON.stringify(o); if (key !== grab.k) { grab.k = key; place(grab.id, o); } return; }
  pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (pts.size > 1) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) usr.z = clamp(usr.z * pinch / d, 0.25, 1.8); pinch = d; usr.x += dx / 2; usr.y += dy / 2; }
  else if (e.shiftKey || e.buttons === 4 || (small() && usr.z < 0.8)) { usr.x += dx; usr.y += dy; } else { const m = cur() === 'engine' ? 9 : 1.15; usr.yaw = clamp(usr.yaw - dx * 0.005, -m - (m < 2 ? view.yaw : 0), m - (m < 2 ? view.yaw : 0)); usr.pitch = clamp(usr.pitch + dy * 0.004, -0.4 - view.pitch * 0.5, 1); } wake();
});
const up = (e) => { pts.delete(e.pointerId); pinch = 0; grab = null; stage.classList.remove('drag'); setTimeout(() => { moved = false; }, 0); }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
stage.addEventListener('wheel', (e) => { e.preventDefault(); if (Math.abs(e.deltaY) > 3) stop(); usr.z = clamp(usr.z * Math.exp(clamp(e.deltaY, -60, 60) * 0.004), 0.25, 1.8); wake(); }, { passive: false });
stage.addEventListener('dblclick', (e) => { if (!e.target.closest('button,textarea,input,td')) { Object.assign(usr, { yaw: 0, pitch: 0, z: 1, x: 0, y: 0 }); wake(); } });

/* ---------- the player ---------- */
const words = (h) => h.replace(/<[^>]+>/g, ' ').split(/\s+/).length;
function stop() { if (!playing && !token) return; token++; clearTimeout(timer); playing = false; $('#play').textContent = 'Play'; cursor.style.opacity = 0; }
function caption(s) {
  const f = (x) => typeof x === 'function' ? x(C) : x, c = CH.find((q) => q[0] === s.st), n = STEPS.filter((q) => q.st === s.st), i = n.indexOf(s);
  const tie = s.tie ? `<table>${D.PRODUCT.map((p) => { const v = C.net[p + '|EMEA|Mar 27']; return `<tr><td>${p}</td><td>${v == null ? 'blank' : n0(v)}</td></tr>`; }).join('')}<tr class="t"><td>EMEA, Mar 27</td><td class="hotn">${n0(C.by['EMEA|Mar 27'])}</td></tr></table>` : '';
  cap.innerHTML = `<div class="k"><span>${c ? c[1] : 'Overview'}</span><span>${n.length > 1 ? i + 1 + ' of ' + n.length : ''}</span></div><h2>${s.t}</h2><p>${f(s.p)}</p>${s.p2 ? `<p>${f(s.p2)}</p>` : ''}${tie}${s.tryit ? `<div class="tryit"><b>Try it.</b> ${s.tryit}</div>` : ''}${s.st === 'map' ? '<div class="ctl"><button type="button" id="again" class="go">Start again</button>' + (small() ? CH.map((q) => `<button type="button" data-c="${q[0]}">${q[1]}</button>`).join('') : '') + '</div>' : ''}<div class="src">${s.src ? `Checked against <a href="${s.src.u}" target="_blank" rel="noopener">${s.src.t}</a>. ` : ''}Drawing and numbers are samples.</div>`; cap.scrollTop = 0;
  const g = $('#again'); if (g) g.onclick = () => { show(0); play(); };
  $$('#chs button').forEach((b, j) => { const at = c ? CH.indexOf(c) : CH.length; b.className = j === at ? 'on' : j < at ? 'done' : ''; if (j === at) { b.setAttribute('aria-current', 'step'); const q = $('#chs'); q.scrollLeft = b.offsetLeft - q.clientWidth / 2; } else b.removeAttribute('aria-current'); });
  $('#prev').disabled = step === 0; $('#next').disabled = step === STEPS.length - 1; $('#mapb').classList.toggle('on', map);
}
async function show(i, quick) {
  const s = STEPS[clamp(i, 0, STEPS.length - 1)], was = cur(), t = ++token; clearTimeout(timer); step = STEPS.indexOf(s); map = s.st === 'map'; document.body.classList.toggle('map', map); ex = s.ex || 0; cursor.style.opacity = 0; cursor.remove(); setPins([]);
  X.m = s.m ? JSON.parse(JSON.stringify(s.m)) : {}; recalc(); if (ST[s.st]) U[s.st] = Object.assign({}, s.ui); caption(s);
  if (s.st === 'engine') { EN.from = was === 'engine' ? EN.stage : 'all'; EN.stage = s.e; EN.t0 = performance.now() + (was === 'engine' ? 300 : 2300); }
  if (ST[was] && was !== s.st) draw(was); if (map) drawAll(); draw(s.st); goTo(s, quick); if (ST[s.st]) ST[s.st].el.classList.remove('far');
  try {
    await sleep(quick ? 60 : fly.T * 1000 + 80, t); if (s.st === 'engine') setPins(ETAG().map((q) => [q[0].clone().add(eng.position), q[1], q[2], q[3]])); if (map && !small()) mapPins();
    if (s.tags) setPins(s.tags.map(([l, txt]) => { const q = ST[s.st].list.find((z) => z.id === l); return [world(s.st, q.x + q.w / 2, q.y + (l === 'data' || l === 'sdk' ? 0 : 6), q.zz), txt, '']; }));
    if (s.run) { await sleep(500, t); await s.run(api(t, s.st)); cursor.style.opacity = 0; }
    if (!playing) return; await sleep(Math.max(3200, words(cap.textContent) * 215 - (s.run ? 5200 : 0)), t); if (step < STEPS.length - 1) show(step + 1); else stop();
  } catch (e) { if (e !== 'stop') throw e; }
}
function mapPins() { setPins(CH.map(([id, n]) => [id === 'engine' ? V(0, 1.5, 0) : world(id, 600, -30, 0), n, '', 0, () => jump(id)])); }
cap.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) jump(b.dataset.c); });
function openMap() { stop(); const last = STEPS.length - 1; show(map ? 0 : last); }
function play() { playing = true; $('#play').textContent = 'Pause'; }
function jump(id) { const i = STEPS.findIndex((s) => s.st === id); if (i >= 0) { const p = playing; show(i); if (p) play(); } }
$('#play').onclick = () => { if (playing) return stop(); play(); show(step === STEPS.length - 1 ? 0 : step); }; $('#next').onclick = () => show(step + 1); $('#prev').onclick = () => show(step - 1); $('#mapb').onclick = openMap;
$('#chs').innerHTML = CH.map((c) => `<button type="button" data-c="${c[0]}" aria-label="${c[1]}">${c[1]}</button>`).join(''); $('#chs').onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) jump(b.dataset.c); };
addEventListener('keydown', (e) => { if (e.target.closest('input,textarea')) return; if (e.key === 'ArrowRight' && step < STEPS.length - 1) show(step + 1); else if (e.key === 'ArrowLeft' && step) show(step - 1); else if (e.key === ' ' && !e.target.closest('button,a')) { e.preventDefault(); $('#play').click(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
new ResizeObserver(() => { size(); if (step >= 0) goTo(STEPS[step], 1); }).observe(stage);
size(); drawAll(); $('#fail').hidden = true;
const from = STEPS.findIndex((s) => s.st === location.hash.slice(1)); Object.assign(view, frame({ st: 'map' })); show(from > 0 ? from : 0); if (ren) requestAnimationFrame(loop); else { const l = (n) => { requestAnimationFrame(l); const dt = Math.min(0.05, (n - last) / 1000 || 0.016); last = n; if (dirty) { dirty = false; camera(dt); visible(); css.render(dscene, cam); placePins(); } }; requestAnimationFrame(l); }
window.PTour = { show: (i) => show(i, 1), full: show, get step() { return step; }, U, STEPS, get C() { return C; }, get token() { return token; } };
