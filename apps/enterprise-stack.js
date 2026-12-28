/* Enterprise stack: draws the model described in enterprise-stack-data.js and plays the stories on it. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const E = window.ES, $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, small = () => innerWidth <= 820;
const stage = $('#stage'), app = $('#app');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };

/* ---------- state ---------- */
let mine = store.get('es-mine:v1', []).filter((m) => m && m.picks && m.pace && Object.keys(E.LIST).every((s) => E.PROD[s][m.picks[s]]));
const clone = (s) => ({ id: s.id, name: s.name, line: s.line, picks: Object.assign({}, s.picks), pace: Object.assign({}, s.pace) });
let cur = clone(E.STACKS[0]), before = null, edited = false, pins = new Set(), every = Object.assign({}, E.FORUM_EVERY);
let sel = null, tab = 'stack', other = 'hand', show = { data: true, back: true, rule: false }, flat = false;
let story = E.STORIES.find((s) => s.star) || E.STORIES[0], run = null, step = -1, playing = false, follow = true;
const allStacks = () => E.STACKS.concat(mine);

/* ---------- colours: a vendor gets a colour once it fills two or more slots; Pigment and Sigma always have one ---------- */
const HUE = { pigment: '#6E70B8', sigma: '#4C86A8', sap: '#5C82AB', ms: '#4E908C', oracle: '#94708A', google: '#7F9861', sf: '#86AFCB', snow: '#93C2D3', dbx: '#C0A05E', ftdbt: '#6FA092', aws: '#B59A6A', wday: '#A39A5F', ibm: '#7C89A8' };
const PLAIN = '#CFC5B2', PAPER = '#FBF8F3', HAND = '#EDE4D2', OLD = '#A79E8D';
const tint = (st, slot) => { const p = E.get(st, slot); if (p.forum) return '#8A8172'; if (p.hand) return HAND; if (p.v === 'legacy') return OLD; const n = (E.facts(st).byVendor[p.v] || []).length; return HUE[p.v] && (n > 1 || p.v === 'pigment' || p.v === 'sigma') ? HUE[p.v] : PLAIN; };

/* ---------- scene ---------- */
let ren;
try { ren = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch (e) { $('#fail').textContent = 'This browser cannot draw 3D here. The details, swaps and stories still work.'; }
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 1, 500);
scene.background = new THREE.Color('#F0EBE1'); scene.fog = new THREE.Fog('#F0EBE1', 150, 330);
if (ren) { $('#fail').hidden = true; ren.setPixelRatio(Math.min(devicePixelRatio || 1, small() ? 1.75 : 2)); ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap; ren.shadowMap.autoUpdate = false; stage.prepend(ren.domElement); }
const dom = ren ? ren.domElement : document.createElement('div');
const ctl = new OrbitControls(cam, dom); ctl.enableDamping = true; ctl.dampingFactor = 0.09; ctl.maxPolarAngle = 1.42; ctl.minDistance = 9; ctl.maxDistance = 190; ctl.zoomToCursor = true;
scene.add(new THREE.HemisphereLight('#FFFFFF', '#CFC6B8', 1.75));
const sun = new THREE.DirectionalLight('#FFF8EE', 1.75); sun.position.set(-38, 62, 34); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
Object.assign(sun.shadow.camera, { left: -72, right: 62, top: 52, bottom: -52, near: 5, far: 190 }); scene.add(sun);
const mat = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.86, metalness: 0 }, o));
const M = { paper: mat(PAPER), ink: mat('#4A453E'), dim: mat('#DDD3C1'), acc: mat('#B04F2B', { roughness: 0.5 }) };
const LINE = new THREE.LineBasicMaterial({ color: '#3D3A35', transparent: true, opacity: 0.34 }), DASH = new THREE.LineDashedMaterial({ color: '#857E72', dashSize: 0.5, gapSize: 0.4 });
const box = (w, h, d, x, y, z, ry) => { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y + h / 2, z); return g; };
const cyl = (r, h, x, y, z, r2, n) => { const g = new THREE.CylinderGeometry(r2 === undefined ? r : r2, r, h, n || 28).toNonIndexed(); g.translate(x, y + h / 2, z); return g; };
const merge = (a) => mergeGeometries(a.map((g) => (g.index ? g.toNonIndexed() : g)));

/* ground and plates */
const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.ShadowMaterial({ color: '#3D3020', opacity: 0.17 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -3.7; ground.receiveShadow = true; scene.add(ground);
const PLATES = [['src', -41, -1, 19, 37, 0, 'Business systems'], ['move', -24, 2, 9.5, 25, 0, 'Moving data'], ['core', -3, 4, 26, 26, 0, 'Storing and defining'], ['use', 22, -1, 21, 35, 0, 'Finance and analysis'], ['act', -10, -19, 13, 8, 0, 'Closing the loop'], ['ctl', -5, 26, 52, 8, -3, 'Trust and control'], ['dec', 40, 0, 11, 31, 4, 'Decisions']];
function lettering(text, w) { const c = document.createElement('canvas'); c.width = 1024; c.height = 96; const x = c.getContext('2d'); x.font = '500 58px Inter, system-ui, sans-serif'; x.fillStyle = '#857E72'; x.textBaseline = 'middle'; x.fillText(text, 4, 50); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 96 / 1024), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; return m; }
PLATES.forEach(([id, x, z, w, d, y, name]) => {
  const h = y === 4 ? 7.6 : y === 0 ? 0.7 : 0.6, m = new THREE.Mesh(box(w, h, d, x, y - h, z), M.paper); m.receiveShadow = m.castShadow = true; scene.add(m);
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), LINE); scene.add(e);
  const draw = () => { const l = lettering(name, 15); l.position.set(x - w / 2 + 8.1, y + 0.03, z + d / 2 - 0.85); scene.add(l); return l; };
  let l = draw(); if (document.fonts && document.fonts.ready) document.fonts.load('500 58px Inter').then(() => { scene.remove(l); l = draw(); wake(); }).catch(() => {});
});

/* ---------- one shape per job ---------- */
const FORM = {
  erp(a, w, d) { for (let i = 0; i < 6; i++) (i % 2 ? a.paper : a.tint).push(box(w - 0.6 - i * 0.12, 0.48, d - 0.6, (i % 2) * 0.2, i * 0.5, 0)); a.ink.push(box(w - 2.4, 0.06, 0.18, 0, 3, -1.2), box(w - 2.4, 0.06, 0.18, 0, 3, -0.4), box(w - 3.6, 0.06, 0.18, -0.6, 3, 0.4)); },
  spend(a, w, d) { [0, 1, 2].forEach((i) => { a.tint.push(box(1.5, 0.3, d - 1, -1.8 + i * 1.8, 0, 0)); for (let j = 0; j < 3 - (i % 2); j++) a.paper.push(box(1.25, 0.22, 1.1, -1.8 + i * 1.8, 0.3 + j * 0.24, -1 + j * 0.5)); }); },
  billing(a, w, d) { for (let i = 0; i < 4; i++) { a.tint.push(box(0.9, 0.5 + i * 0.65, d - 1.2, -1.9 + i * 1.25, 0, 0)); a.paper.push(box(0.7, 0.05, d - 2, -1.9 + i * 1.25, 0.5 + i * 0.65, 0)); } },
  crm(a, w, d) { a.tint.push(box(w - 0.6, 0.4, d - 0.6, 0, 0, 0)); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { a.paper.push(box(1.3, 1.1 + ((i + j) % 3) * 0.35, 0.16, -1.6 + i * 1.6, 0.4, -1.5 + j * 1.5)); } a.tint.push(box(1.3, 0.3, 0.2, -1.6, 1.8, 0)); },
  hcm(a, w, d) { a.tint.push(box(w - 0.6, 0.4, d - 0.6, 0, 0, 0)); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const x = -1.8 + i * 1.2, z = -1.4 + j * 1.4, g = (i + j) % 4 === 0 ? a.ink : a.paper; g.push(cyl(0.36, 0.8, x, 0.4, z, 0.2, 16)); const s = new THREE.SphereGeometry(0.26, 14, 10).toNonIndexed(); s.translate(x, 1.42, z); g.push(s); } },
  ops(a, w, d) { [-1.6, 1.6].forEach((z) => { [0, 1.1, 2.2].forEach((y) => a.tint.push(box(w - 1, 0.14, 1.3, 0, y, z))); [-2.4, 2.4].forEach((x) => a.ink.push(box(0.12, 2.9, 1.2, x, 0, z))); for (let i = 0; i < 4; i++) { a.paper.push(box(0.85, 0.75, 0.85, -1.7 + i * 1.12, 0.14, z)); if (i !== 1) a.dim.push(box(0.85, 0.7, 0.85, -1.7 + i * 1.12, 1.24, z)); } }); },
  files(a, w, d) { for (let i = 0; i < 9; i++) (i % 3 === 1 ? a.tint : a.paper).push(box(2.1, 0.07, 2.8, Math.sin(i * 2.4) * 1.3, i * 0.09, Math.cos(i * 1.7) * 0.7, Math.sin(i * 3.1) * 0.5)); },
  batch(a, w, d) { a.tint.push(box(w - 1, 0.35, d - 0.8, 0, 0, 0)); [-2.5, 0, 2.5].forEach((z) => { a.paper.push(box(w - 0.4, 0.5, 1.4, 0, 0.35, z)); a.ink.push(box(w - 1, 0.06, 0.5, 0, 0.85, z)); a.tint.push(box(0.9, 1.5, 1.8, -1.4, 0.35, z)); }); },
  stream(a, w, d) { [-1.2, 0, 1.2].forEach((z, i) => { const g = new THREE.CylinderGeometry(0.42, 0.42, w - 0.4, 20).toNonIndexed(); g.rotateZ(Math.PI / 2); g.translate(0, 0.9, z); (i === 1 ? a.tint : a.paper).push(g); }); [-1.9, 1.9].forEach((x) => a.tint.push(box(0.35, 1.5, 3.7, x, 0, 0))); },
  store(a, w, d) { [[w - 0.6, 0], [w - 3.6, 1.3], [w - 6.6, 2.6]].forEach(([s, y], i) => { a.tint.push(box(s, 1.2, s, 0, y, 0)); a.paper.push(box(s - 0.5, 0.1, s - 0.5, 0, y + 1.2, 0)); if (i < 2) for (let k = 0; k < 4; k++) a.ink.push(box(s - 1.4, 0.03, 0.08, 0, y + 1.3, s / 2 - 0.45 - k * 0.25)); }); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) a.tint.push(box(0.95, 0.4, 0.95, -1.2 + i * 1.2, 3.9, -1.2 + j * 1.2)); },
  shape(a, w, d) { a.dim.push(box(w - 0.6, 0.3, 2.2, 0, 0, 0)); [-2.1, 0, 2.1].forEach((x, i) => { a.tint.push(box(1.1, 2.2 - i * 0.35, 0.4, x, 0.3, -1.5), box(1.1, 2.2 - i * 0.35, 0.4, x, 0.3, 1.5), box(1.1, 0.4, 3.4, x, 2.5 - i * 0.35, 0)); a.paper.push(box(1 - i * 0.18, 0.55 - i * 0.12, 1.3 - i * 0.25, x + 1.05, 0.3, 0)); }); },
  meaning(a, w, d) { a.tint.push(box(w - 0.6, 0.6, d - 0.6, 0, 0, 0)); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) a.paper.push(cyl(0.45, 0.35 + ((i * 2 + j) % 3) * 0.3, -1.35 + i * 1.35, 0.6, -2.1 + j * 1.4, 0.45, 20)); },
  close(a, w, d) { a.dim.push(box(w - 0.6, 0.25, d - 0.6, 0, 0, 0)); [[-2.6, -1.5], [-2.6, 0], [-2.6, 1.5]].forEach(([x, z], i) => { a.paper.push(box(1.2, 1 + i * 0.25, 1.1, x, 0.25, z)); a.ink.push(box(2, 0.05, 0.1, -1, 0.25, z * 0.7)); }); a.tint.push(box(1.5, 1.5, 2.6, 0, 0.25, 0), box(2, 3, 2, 2.4, 0.25, 0)); a.paper.push(box(1.7, 0.1, 1.7, 2.4, 3.25, 0)); },
  plan(a, w, d, p) { a.tint.push(box(w - 0.6, 0.5, d - 0.6, 0, 0, 0)); a.paper.push(box(w - 1, 0.08, d - 1, 0, 0.5, 0)); for (let i = 0; i < 4; i++) { a.dim.push(box(2, 0.3, 1.2, -3.7, 0.58, -3 + i * 1.7)); a.ink.push(box(1.4, 0.03, 0.12, -3.8, 0.88, -3 + i * 1.7)); }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const x = -0.9 + i * 1.75, z = -2.7 + j * 2.3; a.tint.push(box(1.3, 0.35, 1.6, x, 0.58, z)); for (let k = 0; k < 6; k++) if ((i + j * 2 + k) % 4) a.paper.push(box(0.36, 0.16 + ((k * 3 + i) % 4) * 0.14, 0.4, x - 0.42 + (k % 3) * 0.42, 0.93, z - 0.3 + (k > 2 ? 0.62 : 0))); }
    a.paper.push(box(0.2, 3, 6.4, 4.5, 0.58, -0.4)); for (let i = 0; i < 5; i++) a.tint.push(box(0.1, 0.6 + ((i * 7) % 5) * 0.36, 0.7, 4.36, 0.9, -2.8 + i * 1.15)); },
  bi(a, w, d, p) { a.tint.push(box(w - 0.6, 0.4, d - 0.6, 0, 0, 0)); a.paper.push(box(w - 1, 0.08, d - 1, 0, 0.4, 0));
    if (p.id === 'sigma') { for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) (i === 0 || j === 0 ? a.dim : i === 4 ? a.tint : a.paper).push(box(1, i === 4 && j ? 0.42 : 0.2, 0.78, -2.6 + i * 1.12, 0.48, -1.9 + j * 0.9)); a.paper.push(box(0.18, 2.6, 5, 3.6, 0.48, 0)); [1.2, 0.8, 1.7, 1.4].forEach((h, i) => a.tint.push(box(0.1, h, 0.7, 3.46, 0.75, -1.7 + i * 1.1))); }
    else { a.paper.push(box(6.6, 3.2, 0.2, 0, 0.48, -1.8)); [1.1, 1.9, 1.4, 2.4, 2].forEach((h, i) => a.tint.push(box(0.7, h, 0.12, -2.4 + i * 1.2, 0.75, -1.64))); [-2, 0, 2].forEach((x) => { a.dim.push(box(1.6, 0.25, 1.6, x, 0.48, 1.2)); a.ink.push(box(1, 0.03, 0.14, x, 0.73, 1)); }); } },
  ml(a, w, d) { a.tint.push(box(w - 0.6, 0.4, d - 0.6, 0, 0, 0)); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) (i > 3 ? a.tint : a.paper).push(box(0.5, 0.25 + Math.abs(Math.sin(i * 0.7 + j * 0.4)) * 1.7 + i * 0.12, 0.6, -1.9 + i * 0.76, 0.4, -1.3 + j * 0.86)); },
  agents(a, w, d) { a.dim.push(cyl(2.6, 0.3, 0, 0, 0)); a.tint.push(cyl(1.5, 0.9, 0, 0.3, 0)); a.paper.push(cyl(1.15, 1.1, 0, 1.2, 0)); a.tint.push(cyl(0.75, 0.5, 0, 2.3, 0)); for (let i = 0; i < 5; i++) { const t = i * Math.PI * 0.4; a.ink.push(cyl(0.28, 0.7, Math.cos(t) * 2.1, 0.3, Math.sin(t) * 2.1, 0.28, 16)); } },
  act(a, w, d) { a.tint.push(box(w - 0.6, 0.3, 1.8, 0, 0, 0)); [-2.6, 0, 2.6].forEach((x) => { a.paper.push(box(0.35, 2, 0.35, x, 0.3, -1.3), box(0.35, 2, 0.35, x, 0.3, 1.3), box(0.35, 0.35, 3, x, 2.3, 0)); a.tint.push(box(1, 0.55, 1, x + 1.2, 0.3, 0)); }); },
  clock(a) { a.tint.push(box(4, 0.4, 3.6, 0, 0, 0)); const g = new THREE.CylinderGeometry(1.5, 1.5, 0.3, 40).toNonIndexed(); g.rotateX(Math.PI / 2 - 0.5); g.translate(0, 1.7, 0); a.paper.push(g); const h = new THREE.BoxGeometry(0.12, 1.1, 0.08).toNonIndexed(); h.translate(0, 0.45, 0.2); h.rotateX(-0.5); h.translate(0, 1.7, 0); a.ink.push(h); },
  quality(a) { a.tint.push(box(4, 0.4, 3.6, 0, 0, 0)); [-1.6, 1.6].forEach((x) => a.paper.push(box(0.4, 2.4, 0.8, x, 0.4, 0))); a.tint.push(box(3.6, 0.4, 0.8, 0, 2.8, 0)); for (let i = 0; i < 6; i++) a.ink.push(box(0.08, 2.3, 0.08, -1.15 + i * 0.46, 0.45, 0)); },
  catalog(a) { a.tint.push(box(4, 0.4, 3.6, 0, 0, 0)); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { a.paper.push(box(1.15, 0.72, 2.2, -1.2 + i * 1.2, 0.4 + j * 0.76, 0)); a.ink.push(box(0.4, 0.08, 0.08, -1.2 + i * 1.2, 0.74 + j * 0.76, 1.14)); } },
  identity(a) { a.tint.push(box(4, 0.4, 3.6, 0, 0, 0)); a.paper.push(box(2.6, 1.7, 1.2, 0, 0.4, 0)); const g = new THREE.TorusGeometry(0.8, 0.17, 12, 28, Math.PI).toNonIndexed(); g.translate(0, 2.1, 0); a.ink.push(g); a.ink.push(cyl(0.22, 0.1, 0, 1.2, 0.62, 0.22, 16)); },
  forum(a, w, d) { a.tint.push(cyl(1.9, 0.2, 0, 1.1, 0, 1.9, 44)); a.dim.push(cyl(0.7, 1.1, 0, 0, 0)); [0, 1, 2, 3, 4].forEach((i) => { const t = i * Math.PI * 0.4 + 0.3, x = Math.cos(t) * 2.7, z = Math.sin(t) * 2.7, g = i < 3 ? a.ink : a.paper; g.push(cyl(0.44, 1.2, x, 0, z, 0.25, 18)); const s = new THREE.SphereGeometry(0.34, 16, 12).toNonIndexed(); s.translate(x, 1.52, z); g.push(s); }); a.paper.push(box(1.1, 0.04, 0.8, 0.2, 1.3, 0.2, 0.3), box(0.9, 0.04, 0.7, -0.6, 1.3, -0.4, -0.4)); },
  old(a, w, d) { a.tint.push(box(w - 2, 3.4, d - 2.4, 0, 0, 0)); for (let i = 0; i < 5; i++) a.ink.push(box(w - 2.8, 0.1, 0.06, 0, 0.6 + i * 0.5, d / 2 - 1.18)); a.dim.push(box(w - 1.4, 0.2, d - 1.8, 0, 3.4, 0)); }
};
const G = {}, pickables = [];
E.SLOTS.forEach((s) => { const g = new THREE.Group(); g.position.set(...s.p); scene.add(g); G[s.id] = { g, body: null, slot: s }; const h = new THREE.Mesh(new THREE.BoxGeometry(s.w, 3.4, s.d), new THREE.MeshBasicMaterial({ visible: false })); h.position.y = 1.7; h.userData.id = s.id; g.add(h); pickables.push(h); });
function build(id) {
  const o = G[id], s = o.slot, p = E.get(cur, id), b = new THREE.Group();
  if (o.body) { o.g.remove(o.body); o.body.traverse((x) => { if (x.geometry) x.geometry.dispose(); if (x.userData.own) x.material.dispose(); }); }
  if (p.none) { const l = new THREE.LineSegments(new THREE.EdgesGeometry(box(s.w - 0.8, 0.06, s.d - 0.8, 0, 0, 0)), DASH); l.computeLineDistances(); b.add(l); }
  else {
    const a = { tint: [], paper: [], ink: [], dim: [] }; (s.forum ? FORM.forum : p.hand ? FORM.files : p.v === 'legacy' ? FORM.old : FORM[id])(a, s.w, s.d, p);
    const tm = mat(tint(cur, id)); Object.entries(a).forEach(([k, l]) => { if (!l.length) return; const m = new THREE.Mesh(merge(l), k === 'tint' ? tm : M[k]); if (k === 'tint') m.userData.own = 1; m.castShadow = m.receiveShadow = true; b.add(m); });
    const eg = [a.tint, a.paper].flat().map((g) => new THREE.EdgesGeometry(g, 40)); b.add(new THREE.LineSegments(mergeGeometries(eg), LINE)); eg.forEach((g) => g.dispose());
  }
  o.body = b; o.key = p.id + tint(cur, id); o.g.add(b);
}

/* ---------- connections ---------- */
const net = new THREE.Group(); scene.add(net); let links = [];
const KM = { data: ['#8C8373', 0.085], live: ['#6F8FA3', 0.075], hand: ['#A8322B', 0.06], choice: ['#6B6458', 0.05], back: ['#3D3A35', 0.09], rule: ['#A79E8D', 0.05] };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function curve(a, b, kind) {
  const A = E.SLOT[a], B = E.SLOT[b], y = (s) => s.p[1] + 0.3, ax = A.p[0], az = A.p[2], bx = B.p[0], bz = B.p[2];
  if (kind === 'back' && A.forum) { const s = V(ax, A.p[1] + 1.4, az), rear = -31 - (az + 10) * 0.12, e = b === 'act' ? V(bx + B.w / 2 - 0.4, 0.5, bz) : V(bx, 0.6, bz - B.d / 2); return b === 'act' ? new THREE.CatmullRomCurve3([s, V(ax - 1, 7, az - 6), V(33, 6, -23), V(16, 3, -24), V(4, 1, -20.5), e]) : new THREE.CatmullRomCurve3([s, V(ax - 1, 7, az - 6), V(30, 7, rear + 4), V(-10, 6, rear), V(bx + 6, 3, rear + 7), e]); }
  if (kind === 'back') { const s = V(ax - A.w / 2 + 0.4, 0.5, az), e = V(bx + (b === 'erp' ? 1.5 : 0), 0.5, bz - B.d / 2 + 0.3); return new THREE.CatmullRomCurve3(b === 'erp' ? [s, V(-20, 0.4, -20.5), V(-29.5, 0.4, -18), V(-30.5, 0.35, -9), V(-32, 0.4, -5)] : [s, V(-22, 0.5, -21.5), V(-36, 0.5, -21.5), V(bx + 4.4, 0.4, -17.5), V(bx + 4.2, 0.4, bz - 3.6), V(bx + 2.8, 0.4, bz)]); }
  if (kind === 'rule') { const s = V(ax, A.p[1] + 0.3, az - A.d / 2 + 0.4), e = V(bx, y(B), bz + B.d / 2 - 0.2); return new THREE.CubicBezierCurve3(s, V(ax, 0.4, az - 7), V(bx, 0.3, bz + B.d / 2 + 5), e); }
  const dx = bx - ax, dz = bz - az;
  if (Math.abs(dx) < 6) { const q = Math.sign(dz) || 1; const s = V(ax, y(A), az + q * (A.d / 2 - 0.3)), e = V(bx, y(B), bz - q * (B.d / 2 - 0.3)); return new THREE.CubicBezierCurve3(s, V(ax, s.y, (s.z + e.z) / 2), V(bx, e.y, (s.z + e.z) / 2), e); }
  const q = Math.sign(dx), s = V(ax + q * (A.w / 2 - 0.3), y(A), az), e = V(bx - q * (B.w / 2 - 0.3), B.forum ? B.p[1] + 0.5 : y(B), bz), far = Math.abs(e.x - s.x) > 22, lift = kind === 'hand' && far ? 5 : B.forum ? e.y : 0.3, mx = Math.max(2, Math.abs(e.x - s.x) * 0.45);
  return new THREE.CubicBezierCurve3(s, V(s.x + q * mx, kind === 'hand' && far ? lift : s.y, s.z), V(e.x - q * mx, lift, e.z), e);
}
function tube(c, r, dashed) { const L = c.getLength(); if (!dashed) return new THREE.TubeGeometry(c, Math.max(12, Math.round(L * 1.6)), r, 6); const n = Math.max(3, Math.round(L / 1.5)), a = []; for (let i = 0; i < n; i++) { const p = c.getPointAt(i / n), q = c.getPointAt((i + 0.55) / n); a.push(new THREE.TubeGeometry(new THREE.LineCurve3(p, q), 1, r, 5)); } return mergeGeometries(a); }
function wireUp() {
  net.children.slice().forEach((m) => { net.remove(m); m.geometry.dispose(); m.material.dispose(); });
  links = E.wires(cur).map((w) => {
    const c = curve(w.a, w.b, w.kind), A = E.get(cur, w.a), B = E.get(cur, w.b), same = A.v && A.v === B.v && w.kind !== 'rule' && w.kind !== 'back' && !A.hand, [col, r] = KM[w.kind];
    const own = same && HUE[A.v]; const m = new THREE.Mesh(tube(c, own ? 0.19 : r, w.kind === 'hand' || w.kind === 'rule' || w.hand), new THREE.MeshStandardMaterial({ color: own ? HUE[A.v] : w.hand ? '#A8322B' : col, roughness: 0.8, transparent: true })); m.castShadow = false; net.add(m);
    return Object.assign({ c, m, len: c.getLength(), off: Math.random() }, w);
  });
  vis(); wake();
}
const vis = () => links.forEach((l) => { l.m.visible = l.kind === 'rule' ? show.rule : l.kind === 'back' ? show.back : l.kind === 'choice' ? show.back || show.data : show.data; });
/* moving pieces: cubes are rows, sheets are files, small diamonds are decisions, short bars are live questions */
const MAXP = 420, mkI = (g, m, n) => { const i = new THREE.InstancedMesh(g, m, n); i.frustumCulled = false; i.count = 0; scene.add(i); return i; };
const bits = { data: mkI(new THREE.BoxGeometry(0.34, 0.34, 0.34), mat('#6B6458'), MAXP), hand: mkI(new THREE.BoxGeometry(0.85, 0.05, 1.1), mat('#FFFDF9'), 80), back: mkI(new THREE.OctahedronGeometry(0.34), mat('#1F1E1D'), 80), live: mkI(new THREE.SphereGeometry(0.17, 8, 6), mat('#3F6E8A'), 160) };
const O = new THREE.Object3D();
function flow(t) {
  const n = { data: 0, hand: 0, back: 0, live: 0 };
  links.forEach((l) => {
    if (!l.m.visible || l.kind === 'rule' && !show.rule) return;
    const k = l.kind === 'hand' || l.hand ? 'hand' : l.kind === 'live' ? 'live' : l.kind === 'back' || l.kind === 'choice' ? 'back' : 'data', stream = l.a === 'stream' || l.b === 'stream', I = bits[k];
    const put = (u, y) => { if (n[k] >= I.instanceMatrix.count || u < 0.01 || u > 0.99) return; const p = l.c.getPointAt(u), v = l.c.getTangentAt(u); O.position.copy(p); O.position.y += y; O.rotation.set(k === 'hand' ? Math.sin(t * 2 + l.off * 9) * 0.18 : 0, Math.atan2(-v.z, v.x), 0); O.updateMatrix(); I.setMatrixAt(n[k]++, O.matrix); };
    if (k === 'hand') { put((t * 1.7 / l.len * 0.8 + l.off) % 1, 0.45 + Math.abs(Math.sin(t * 2.4 + l.off * 7)) * 0.3); }
    else if (k === 'live') { for (let i = 0; i < 2; i++) { const u = (t * 5 / l.len + l.off + i / 2) % 1; put(i ? u : 1 - u, 0.25); } }
    else if (k === 'back') put((t * 2.6 / l.len + l.off) % 1, 0.35);
    else if (stream || l.kind === 'rule') { const c = Math.max(2, Math.round(l.len / 3)); for (let i = 0; i < c; i++) put((t * 4 / l.len + i / c) % 1, 0.24); }
    else { const u = (t * 3 / l.len + l.off) % 1.9; for (let i = 0; i < 5; i++) put(u - i * 0.62 / l.len, 0.24); }
  });
  Object.keys(n).forEach((k) => { bits[k].count = n[k]; bits[k].instanceMatrix.needsUpdate = true; });
}

/* ---------- the number being followed ---------- */
const hero = new THREE.Group(); hero.visible = false; scene.add(hero);
{ const c = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), M.acc); c.castShadow = false; hero.add(c); const e = new THREE.LineSegments(new THREE.EdgesGeometry(c.geometry), new THREE.LineBasicMaterial({ color: '#FFFDF9' })); hero.add(e); hero.userData.c = c; }
const halo = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 64), new THREE.MeshBasicMaterial({ color: '#B04F2B', side: THREE.DoubleSide, transparent: true })); halo.rotation.x = -Math.PI / 2; halo.visible = false; scene.add(halo);
const frame = new THREE.Mesh(new THREE.BufferGeometry(), M.acc); frame.visible = false; scene.add(frame);
function frameOn(id, dark) { const s = E.SLOT[id], w = s.w + 0.5, d = s.d + 0.5, t = 0.16; frame.geometry.dispose(); frame.geometry = merge([box(w, 0.14, t, 0, 0, d / 2), box(w, 0.14, t, 0, 0, -d / 2), box(t, 0.14, d, w / 2, 0, 0), box(t, 0.14, d, -w / 2, 0, 0)]); frame.material = dark ? M.ink : M.acc; frame.position.set(...s.p); frame.position.y += 0.02; frame.visible = true; }
let trail = null; const trailM = new THREE.MeshBasicMaterial({ color: '#B04F2B' });
const setTrail = (c) => { if (trail) { scene.remove(trail); trail.geometry.dispose(); trail = null; } if (c) { trail = new THREE.Mesh(new THREE.TubeGeometry(c, 140, 0.17, 6), trailM); trail.geometry.setDrawRange(0, 0); scene.add(trail); } };
const topOf = (id) => { const s = E.SLOT[id]; return V(s.p[0], s.p[1] + (E.has(cur, id) ? { store: 5.4, erp: 4, plan: 4.6, close: 4.6, bi: 4.4, agents: 4, act: 3.8 }[id] || 3.6 : 1), s.p[2]); };
function pathCurve(ids) {
  const pts = [topOf(ids[0])];
  for (let i = 1; i < ids.length; i++) { const a = ids[i - 1], b = ids[i], l = links.find((x) => x.kind !== 'rule' && ((x.a === a && x.b === b) || (x.a === b && x.b === a))) || links.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a)); const c = l ? l.c : curve(a, b, 'data'), rev = l && l.a !== a; for (let k = 0; k <= 8; k++) { const p = c.getPointAt(rev ? 1 - k / 8 : k / 8).clone(); p.y += 0.55; pts.push(p); } if (i < ids.length - 1) { const q = topOf(b); q.y += 0.2; pts.push(q); } }
  pts.push(topOf(ids[ids.length - 1])); return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}

/* ---------- camera ---------- */
let shot = null;
const dirOf = (az, el) => V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
function fly(target, dist, az, el, ms) { if (flat) { az = 0; el = 1.5698; } const to = target.clone().add(dirOf(az, el).multiplyScalar(dist)); if (reduce || !ms) { ctl.target.copy(target); cam.position.copy(to); shot = null; wake(); return; } shot = { a: cam.position.clone(), b: to, ta: ctl.target.clone(), tb: target.clone(), t: 0, d: ms / 1000 }; wake(); }
/* shift the picture so panels never cover the subject */
function lens() { if (!ren) return; const w = stage.clientWidth, h = stage.clientHeight, s = small(); const L = !s && !$('#cap').hidden ? $('#cap').offsetWidth + 14 : 0, R = !s ? $('#panel').offsetWidth + 14 : 0; const up = s ? (!$('#cap').hidden ? $('#cap').offsetHeight * 0.5 + 40 : 40) : 34; cam.setViewOffset(w, h, (R - L) / 2, up, w, h); }
const freeW = () => { const s = small(); return Math.max(260, stage.clientWidth - (s ? 0 : ($('#cap').hidden ? 0 : $('#cap').offsetWidth + 14) + $('#panel').offsetWidth + 14)); };
/* the whole model, fitted to the part of the screen no panel covers */
const CORNERS = PLATES.flatMap(([, x, z, w, d, y]) => [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [y - 0.6, y + 5].map((q) => V(x + a * w / 2, q, z + b * d / 2)))));
function whole(ms) {
  const W = stage.clientWidth, H = stage.clientHeight; if (!W || !H) return; lens(); const s = small(), cp = $('#cap'), px = [s || cp.hidden ? 12 : cp.offsetWidth + 26, s ? 62 : 26, W - (s ? 12 : $('#panel').offsetWidth + 26), $('#dock').offsetTop - (s ? (cp.hidden ? 12 : cp.offsetHeight + 24) : 50)];
  const el = flat ? 1.5698 : s && H > W ? 0.86 : 0.74, az = flat ? 0 : s && H > W ? -1.02 : -0.42, dir = dirOf(az, el), c = cam.clone(), t = V(-3, 0, 2); let d = 150;
  for (let k = 0; k < 9; k++) { c.position.copy(t).addScaledVector(dir, d); c.lookAt(t); c.updateMatrixWorld(); const b = [1e9, 1e9, -1e9, -1e9]; CORNERS.forEach((q) => { const v = q.clone().project(c), x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); });
    const u = 2 * d * Math.tan(Math.PI / 12) / H, ex = (b[0] + b[2] - px[0] - px[2]) / 2 * u, ey = (b[1] + b[3] - px[1] - px[3]) / 2 * u; t.x += Math.cos(az) * ex; t.z -= Math.sin(az) * ex; const f = ey / Math.sin(el); t.x += Math.sin(az) * f; t.z += Math.cos(az) * f; d = Math.min(400, d * Math.max((b[2] - b[0]) / Math.max(120, px[2] - px[0]), (b[3] - b[1]) / Math.max(120, px[3] - px[1]))); }
  ctl.maxDistance = Math.max(190, d * 1.3); scene.fog.near = d * 1.3; scene.fog.far = d * 3; fly(t, d, az, el, ms);
}
function closeUp(id, ms, d) { const s = E.SLOT[id], az = s.zone === 'dec' ? -0.75 : s.zone === 'ctl' ? -0.3 : -0.42; fly(V(s.p[0], s.p[1] + 1, s.p[2]), (d || Math.max(s.w, s.d) * 3.3 + 16) * (small() ? 1.45 : freeW() < 620 ? 1.2 : 1), az, 0.62, ms); }
ctl.addEventListener('start', () => { shot = null; if (run) { follow = false; $('#back').hidden = false; } wake(); });
ctl.addEventListener('change', () => wake());

/* ---------- labels ---------- */
const LB = {}, lbox = $('#labels');
E.SLOTS.forEach((s) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'lb'; b.dataset.id = s.id; b.onclick = () => choose(s.id); lbox.append(b); LB[s.id] = { el: b, s, w: 0, h: 0 }; });
const partL = [0, 1, 2].map(() => { const d = document.createElement('div'); d.className = 'lb part hid'; lbox.append(d); return d; });
function relabel() {
  E.SLOTS.forEach((s) => { const p = E.get(cur, s.id), o = LB[s.id], c = tint(cur, s.id); o.el.className = 'lb' + (p.none ? ' none' : p.hand ? ' hand' : '') + (s.forum ? ' forum' : '');
    o.el.innerHTML = s.forum ? esc(s.name) + '<small>' + esc(everyName(every[s.id])) + '</small>' : p.none ? esc(s.name) + '<small>Nothing here</small>' : (Object.values(HUE).includes(c) ? '<i style="background:' + c + '"></i>' : '') + esc(p.name) + '<small>' + esc(s.name) + '</small>'; o.w = 0; });
}
const tmp = V(0, 0, 0);
function place() {
  const W = stage.clientWidth, H = stage.clientHeight, used = [], now = run && step >= 0 ? run.steps[step] : null, on = now ? new Set(now.path) : null;
  const blocks = ['#cap', '#panel', '#dock', '#layers'].map((q) => $(q)).filter((e) => !e.hidden && e.offsetWidth).map((e) => { const l = e.offsetLeft - (e.id === 'layers' ? e.offsetWidth / 2 : 0); return [l, e.offsetTop, l + e.offsetWidth, e.offsetTop + e.offsetHeight]; });
  const hits = (r, l) => l.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
  const pr = (id) => (now && now.at === id ? 100 : 0) + (sel === id ? 90 : 0) + (on && on.has(id) ? 40 : 0) + E.SLOT[id].near * 5 + (id === 'plan' || id === 'bi' || id === 'store' || id === 'erp' ? 8 : 0) + (E.SLOT[id].forum ? 4 : 0);
  Object.keys(LB).sort((a, b) => pr(b) - pr(a)).forEach((id) => {
    const o = LB[id]; if (!o.w) { o.w = o.el.offsetWidth; o.h = o.el.offsetHeight; }
    const p = topOf(id); if (now && now.at === id) p.y += 1; tmp.copy(p).project(cam); const x = Math.round((tmp.x * 0.5 + 0.5) * W - o.w / 2), y = Math.round((-tmp.y * 0.5 + 0.5) * H - o.h - 3), r = [x - 2, y - 2, x + o.w + 2, y + o.h + 2];
    const off = tmp.z > 1 || x + o.w < 0 || x > W || y < 0 || y > H, must = now && now.at === id || sel === id, hide = off || (!must && small() && !on && E.SLOT[id].near < 3 && cam.position.distanceTo(ctl.target) > 110) || (!must && (hits(r, used) || hits(r, blocks)));
    o.el.style.transform = 'translate(' + x + 'px,' + y + 'px)'; o.el.classList.toggle('hid', hide); o.el.tabIndex = hide ? -1 : 0; o.el.classList.toggle('dim', !!on && !on.has(id) && !hide); o.el.classList.toggle('sel', sel === id); o.el.classList.toggle('now', !!now && now.at === id); if (!hide) used.push(r);
  });
  const c = sel || (now && now.at), near = c && cam.position.distanceTo(ctl.target) < (small() ? 75 : 58);
  const PARTS = { store: [[0, 1.3, 5], [0, 2.6, 3.4], [0, 4.4, 1.4]], plan: [[-3.7, 1, 4.4], [0.8, 1.4, 4.2], [4.4, 3.6, 2]], bi: [[-1.8, 1, 2.9], [0.6, 1.2, 2.4], [2.6, 1.2, 1]] };
  partL.forEach((el, i) => { const p = c && E.get(cur, c); if (!near || !PARTS[c] || p.none || p.hand) { el.classList.add('hid'); return; } const s = E.SLOT[c], n = (p.inside || s.inside)[i], q = PARTS[c][i]; if (el.textContent !== n) el.textContent = n; tmp.set(s.p[0] + q[0], s.p[1] + q[1], s.p[2] + q[2]).project(cam); const w = el.offsetWidth, x = Math.round((tmp.x * 0.5 + 0.5) * W - w / 2), y = Math.round((-tmp.y * 0.5 + 0.5) * H - 10), r = [x, y, x + w, y + 20]; const hide = hits(r, used) || hits(r, blocks); el.style.transform = 'translate(' + x + 'px,' + y + 'px)'; el.classList.toggle('hid', hide); if (!hide) used.push(r); });
}

/* ---------- swapping: old pieces lift away, new ones settle in, left to right ---------- */
let swaps = [];
function applyPicks(next, note) {
  before = E.facts(cur); const old = {}; E.SLOTS.forEach((s) => { old[s.id] = G[s.id].key; });
  cur = next; const ch = E.SLOTS.filter((s) => E.get(cur, s.id).id + tint(cur, s.id) !== old[s.id]);
  if (reduce || !ren) { ch.forEach((s) => build(s.id)); shadow(); }
  else { swaps.forEach((s) => { if (!s.done) build(s.id); G[s.id].body.position.y = 0; G[s.id].body.scale.setScalar(1); }); swaps = ch.map((s) => ({ id: s.id, t: -(s.p[0] + 48) * 0.012, done: false })); }
  wireUp(); relabel(); if (run) { const keep = step; run = E.play(story, cur, every); if (run.steps[keep]) { goTo(Math.min(keep, run.steps.length - 1), true); } else stop(); }
  renderAll(); wake();
}
const withPins = (st) => { const n = clone(st); pins.forEach((s) => { n.picks[s] = cur.picks[s]; }); return n; };
function useStack(st) { edited = false; applyPicks(withPins(st)); if (sel && !small()) { tab = 'slot'; } else tab = 'stack'; renderAll(); }
function swapOne(slot, id) { const n = clone(cur); n.picks[slot] = id; edited = true; applyPicks(n); }
function shadow() { if (ren) ren.shadowMap.needsUpdate = true; }

/* ---------- playing a story ---------- */
let trip = null, dwell = 0;
const words = (s) => String(s).split(/\s+/).length;
const readTime = (s) => { const v = s.view, extra = v.k === 'opts' ? 34 : v.k === 'rows' || v.k === 'bars' ? 14 : v.k === 'code' ? 10 : 8; return 1.6 + (words(s.title) + words(s.body) + extra) * 0.27; };
function begin(y, from) { story = y; run = E.play(story, cur, every); $('#story').value = y.id; sel = null; frame.visible = false; goTo(from || 0); playing = true; renderAll(); }
function goTo(i, still) {
  if (!run) run = E.play(story, cur, every); step = Math.max(0, Math.min(run.steps.length - 1, i)); const s = run.steps[step]; sel = null;
  $('#cap').hidden = false; app.classList.add('sheet'); if (small()) $('#panel').hidden = true; caption(); lens(); hero.visible = true; dwell = 0;
  if (s.path.length > 1) { const c = pathCurve(s.path); setTrail(c); const L = c.getLength(); trip = { c, L, t: 0, d: reduce || still ? 0.01 : Math.min(4.6, 1.5 + L / 24) }; } else { setTrail(null); trip = null; hero.position.copy(topOf(s.at)); }
  frame.visible = false; if (!trip) arrive(); else if (follow) { const a = trip.c.getPointAt(0.5); fly(V(a.x, 1, a.z), Math.min(95, trip.L * 0.95 + 30) * (small() ? 1.35 : 1), -0.42, 0.66, trip.d * 700); }
  dots(); clockUI(); wake();
}
function arrive() { const s = run.steps[step]; frameOn(s.at); halo.position.set(E.SLOT[s.at].p[0], E.SLOT[s.at].p[1] + 0.1, E.SLOT[s.at].p[2]); halo.visible = !reduce; halo.userData.t = 0; if (follow) closeUp(s.at, 1300); if (!$('#cap').dataset.anim) $('#cap').dataset.anim = 1; }
function stop() { playing = false; run = null; step = -1; follow = true; trip = null; hero.visible = halo.visible = frame.visible = false; setTrail(null); $('#cap').hidden = true; app.classList.remove('sheet'); $('#back').hidden = true; if (small()) $('#panel').hidden = true; lens(); dots(); clockUI(); renderAll(); whole(1200); }

/* ---------- pictures beside a step ---------- */
function picture(v) {
  if (v.k === 'rows') return '<div class="v"><table><tr>' + v.head.map((h) => '<th>' + esc(h) + '</th>').join('') + '</tr>' + v.rows.map((r) => { const hot = r[v.head.length] === 'hot'; return '<tr' + (hot ? ' class="hot"' : '') + '>' + r.slice(0, v.head.length).map((c) => '<td>' + esc(c) + '</td>').join('') + '</tr>'; }).join('') + (v.total ? '<tr class="tot">' + v.total.slice(0, v.head.length).map((c) => '<td>' + esc(c) + '</td>').join('') + '</tr>' : '') + '</table></div>';
  if (v.k === 'code') return '<div class="v"><span class="kk">' + esc(v.lang) + '</span><pre>' + esc(v.code) + '</pre></div>';
  if (v.k === 'file') return '<div class="v"><b>' + esc(v.name) + '</b><br><span class="kk">' + esc(v.note) + '</span></div>';
  if (v.k === 'big') return '<div class="v"><div class="big">' + esc(v.n) + '</div>' + esc(v.l) + '<br><span class="kk">' + esc(v.s) + '</span></div>';
  if (v.k === 'rec' || v.k === 'task') return '<div class="v">' + (v.to ? '<span class="kk">Sent to ' + esc(v.to) + '</span>' : '') + '<table>' + v.rows.map((r) => '<tr><td>' + esc(r[0]) + '</td><td>' + (r[2] !== undefined ? '<s>' + esc(r[1]) + '</s><span class="new">' + esc(r[2]) + '</span>' : esc(r[1])) + '</td></tr>').join('') + '</table></div>';
  if (v.k === 'bars') { const mx = Math.max(...v.rows.map((r) => Math.max(r[1], r[2]))); return '<div class="v">' + v.rows.map((r) => '<div class="br' + (r[3] ? ' hot' : '') + '"><span>' + esc(r[0]) + '</span><div><i style="width:' + (r[1] / mx * 100).toFixed(1) + '%"></i><u style="left:' + (r[2] / mx * 100).toFixed(1) + '%"></u></div><span>' + E.money(r[1]) + '</span></div>').join('') + '<span class="kk">The line marks the ' + (v.b || 'plan') + '. ' + esc(v.note) + '.</span></div>'; }
  if (v.k === 'check') return '<div class="v">' + v.rows.map((r) => '<div class="ck ' + (r[1] ? 'y' : 'n') + '"><b>' + (r[1] ? 'Yes' : 'No') + '</b><span>' + esc(r[0]) + '</span></div>').join('') + '</div>';
  if (v.k === 'chat') return '<div class="v"><div class="q">' + esc(v.q) + '</div><div class="a">' + esc(v.a) + '</div></div>';
  if (v.k === 'opts') return '<div class="v"><b>' + esc(v.q) + '</b><div class="who">' + v.who.map((w, i) => '<span style="animation-delay:' + (0.2 + i * 0.35) + 's">' + esc(w) + '</span>').join('') + '</div>' + v.opts.map((o, i) => '<div class="op' + (o[3] ? ' win' + (v.bad ? ' bad' : '') : '') + '" style="animation-delay:' + (0.9 + i * 0.35) + 's' + (o[3] ? ',2.6s' : '') + '"><b>' + esc(o[0]) + '<span>' + esc(o[1]) + '</span></b><small>' + esc(o[2]) + (o[3] ? (v.bad ? '. Chosen, on a wrong number' : '. Chosen') : '') + '</small></div>').join('') + '</div>';
  return '';
}
const WAIT = { none: '', secs: 'about a minute', copy: 'the next copy', shape: 'the next rebuild', load: 'the next planning load', bi: 'the next report refresh', hand: 'a person', forum: 'the next meeting' };
function caption() { const s = run.steps[step], p = E.SLOT[s.at]; $('#cap').innerHTML = '<div class="k">' + esc(story.name) + ', step ' + (step + 1) + ' of ' + run.steps.length + '. ' + esc(p.name) + '</div><h2>' + esc(s.title) + '</h2><p>' + esc(s.body) + '</p>' + picture(s.view) + '<div class="wait"><span>' + (s.wait ? (s.kind === 'secs' ? 'Takes about a minute' : 'Waits up to <b>' + E.dur(s.wait) + '</b> for ' + WAIT[s.kind]) : 'No wait at this step') + '</span><span>Sample figures</span></div>'; $('#cap').scrollTop = 0; }

/* ---------- panels ---------- */
const everyName = (m) => ({ 1440: 'Every day', 10080: 'Every week', 20160: 'Every two weeks', 43200: 'Every month', 129600: 'Every quarter' }[m] || E.dur(m));
const fam = () => { const f = E.facts(cur).byVendor; return Object.entries(f).filter(([v, l]) => HUE[v] && (l.length > 1 || v === 'pigment' || v === 'sigma')).sort((a, b) => b[1].length - a[1].length); };
const vname = (v) => { const slot = Object.keys(E.LIST).find((s) => E.get(cur, s).v === v); return E.vendorName(v, slot && E.get(cur, slot)); };
const list = (a) => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
function bars(rows) { const mx = Math.max(...rows.map((r) => r[1].total), 1); return rows.map(([n, r]) => '<div class="blab"><span>' + esc(n) + '</span><b>' + E.dur(r.total) + '</b></div><div class="bar"><i class="d" style="width:' + r.data / mx * 100 + '%"></i><i class="m" style="width:' + r.forum / mx * 100 + '%"></i></div>').join('') + '<div class="key"><span><i style="background:var(--ink-2)"></i>Waiting for data</span><span><i style="background:#BDB3A1"></i>Waiting for the meeting</span></div>'; }
const PACE = [['copy', 'Copying from systems'], ['shape', 'Cleaning rules run'], ['load', 'Planning tool loads'], ['bi', 'Report copy refreshes'], ['hand', 'Waiting for a person']], PV = [[5, '5 minutes'], [15, '15 minutes'], [60, '1 hour'], [240, '4 hours'], [1440, '1 day'], [4320, '3 days'], [10080, '1 week']], FV = [[1440, 'Daily'], [10080, 'Weekly'], [20160, 'Two weeks'], [43200, 'Monthly'], [129600, 'Quarterly']];
const opts = (l, v) => l.map((o) => '<option value="' + o[0] + '"' + (o[0] === v ? ' selected' : '') + '>' + o[1] + '</option>').join('');
function stackPanel() {
  const f = E.facts(cur), r = E.play(story, cur, every), was = (k) => before && before[k] !== f[k] ? ' <span style="color:var(--mut)">(was ' + before[k] + ')</span>' : '';
  const miss = f.missing.map((s) => E.SLOT[s].name.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())), big = f.vendors ? Object.entries(f.byVendor).sort((a, b) => b[1].length - a[1].length)[0] : null;
  return '<h2>' + esc(cur.name) + (edited ? ', changed' : '') + '</h2><p>' + esc(cur.line) + '</p><ul class="facts">' +
    '<li><b>' + f.vendors + '</b><span>vendor' + (f.vendors === 1 ? '' : 's') + was('vendors') + '<small>' + (big && big[1].length > 3 ? esc(vname(big[0])) + ' fills ' + big[1].length + ' of ' + (E.SLOTS.length - 3) + ' slots' : f.vendors ? 'No vendor fills more than ' + (big ? big[1].length : 0) + ' slots' : 'Older systems, files and email') + '</small></span></li>' +
    '<li><b>' + f.joins + '</b><span>joins between different vendors' + was('joins') + '<small>Each one is a connection someone sets up and keeps working</small></span></li>' +
    '<li><b>' + f.byHand + '</b><span>links carried by hand' + was('byHand') + '<small>' + (f.byHand ? 'Drawn as red dashes, with sheets of paper on them' : 'Nobody has to export or retype') + '</small></span></li>' +
    '<li><b>' + f.copies + '</b><span>main copies of the finance numbers' + was('copies') + '<small>' + esc(list(f.copyList.map((c) => ({ store: 'warehouse', close: 'consolidation', plan: 'planning', bi: 'reporting' }[c]))).replace(/^./, (c) => c.toUpperCase())) + (E.get(cur, 'bi').live ? '. ' + esc(E.get(cur, 'bi').name) + ' can read the warehouse in place' : '') + '</small></span></li></ul>' +
    (miss.length ? '<div class="near"><b>Not covered</b>' + esc(list(miss)).replace(/^./, (c) => c.toUpperCase()) + '</div>' : '') +
    '<h3>From event to decision: ' + esc(story.name.toLowerCase()) + '</h3>' + bars([['Longest wait', r]]) +
    '<details><summary style="cursor:pointer;margin-top:10px;font-size:13px;font-weight:600">Change the timings</summary><div class="time" style="margin-top:8px">' + PACE.map((p) => '<label for="t-' + p[0] + '">' + p[1] + '</label><select id="t-' + p[0] + '" data-pace="' + p[0] + '">' + opts(PV, cur.pace[p[0]]) + '</select>').join('') + E.SLOTS.filter((s) => s.forum).map((s) => '<label for="t-' + s.id + '">' + s.name + '</label><select id="t-' + s.id + '" data-forum="' + s.id + '">' + opts(FV, every[s.id]) + '</select>').join('') + '</div><p class="note">These are starting guesses, not vendor figures. Set them to match the client.</p></details>' +
    (fam().length ? '<h3>Vendors by colour</h3><div class="fam">' + fam().map(([v, l]) => '<span><i style="background:' + HUE[v] + '"></i>' + esc(vname(v)) + (l.length > 1 ? ', ' + l.length : '') + '</span>').join('') + '</div>' : '') +
    '<h3>Keep this stack</h3><div style="display:flex;gap:6px"><input id="myname" type="text" maxlength="40" placeholder="Name it" aria-label="Name for this stack" style="flex:1"><button id="save" type="button">Save</button></div><div style="display:flex;gap:6px;margin-top:6px"><button id="copy" type="button" style="flex:1">Copy as text</button>' + (mine.some((m) => m.id === cur.id) ? '<button id="del" type="button">Remove</button>' : '') + '</div><p class="note">Saved in this browser only. Products and owners checked 21 Dec 2026.</p>';
}
function slotPanel() {
  if (!sel) return '<h2>Swap one product</h2><p>Click anything on the model, or pick a slot here.</p><div class="pick">' + E.SLOTS.filter((s) => !s.forum).map((s) => '<button type="button" data-slot="' + s.id + '">' + esc(E.get(cur, s.id).name) + '<small>' + esc(s.name) + (pins.has(s.id) ? '. Kept' : '') + '</small></button>').join('') + '</div>';
  const s = E.SLOT[sel], p = E.get(cur, sel), w = E.wires(cur).filter((x) => x.kind !== 'rule' && x.kind !== 'back'), nm = (id) => E.get(cur, id).name, inn = w.filter((x) => x.b === sel).map((x) => nm(x.a)), out = w.filter((x) => x.a === sel).map((x) => nm(x.b));
  if (s.forum) return '<h2>' + esc(s.name) + '</h2><p>' + esc(s.job) + '</p><h3>In the room</h3><p>' + esc(list(s.people)) + '. The decision belongs to ' + (s.decides === 'CFO' ? 'the CFO' : 'Finance') + '.</p><div class="near"><b>Next to Pigment</b>' + esc(s.pig) + '</div><h3>What informs it</h3><p>' + esc(list(inn)) + '</p><h3>How often it meets</h3><select data-forum="' + sel + '" id="f-' + sel + '" aria-label="How often it meets">' + opts(FV, every[sel]) + '</select>';
  return '<h2>' + esc(p.name) + '</h2><p>' + esc(p.note) + '</p><h3>' + esc(s.name) + '</h3><p>' + esc(s.job) + '</p><div class="near"><b>Next to Pigment</b>' + esc(s.pig) + '</div>' +
    (sel === 'bi' && p.id === 'sigma' ? '<div class="near"><b>Sigma and Pigment together</b>Pigment calculates the plan. Sigma puts it beside live detail, down to the invoice. Sigma also sells planning on its input tables, so agree early which tool owns the plan.</div>' : '') +
    (inn.length ? '<h3>Gets data from</h3><p>' + esc(list(inn)) + '</p>' : '') + (out.length ? '<h3>Sends data to</h3><p>' + esc(list(out)) + '</p>' : '') +
    '<label class="keep"><input id="pin" type="checkbox"' + (pins.has(sel) ? ' checked' : '') + '>Keep this when I switch stacks</label><h3>Swap it for</h3><div class="pick">' + E.LIST[sel].map((q) => '<button type="button" data-swap="' + q.id + '"' + (q.id === p.id ? ' class="on" aria-pressed="true"' : '') + '>' + esc(q.name) + '<small>' + esc(q.note) + '</small></button>').join('') + '</div>';
}
function comparePanel() {
  const B = allStacks().find((s) => s.id === other) || E.STACKS[1], fa = E.facts(cur), fb = E.facts(B), ra = E.play(story, cur, every), rb = E.play(story, B, every), d = E.SLOTS.filter((s) => !s.forum && cur.picks[s.id] !== B.picks[s.id]);
  const row = (n, a, b) => '<tr><td>' + n + '</td><td>' + a + '</td><td>' + b + '</td></tr>';
  return '<h2>Compare two stacks</h2><p>' + esc(cur.name) + (edited ? ', changed,' : '') + ' against</p><select id="other" aria-label="Second stack" style="width:100%;margin-top:6px">' + allStacks().map((s) => '<option value="' + s.id + '"' + (s.id === B.id ? ' selected' : '') + '>' + esc(s.name) + '</option>').join('') + '</select>' +
    '<h3>' + esc(story.name) + ', longest wait</h3>' + bars([[cur.name, ra], [B.name, rb]]) + '<div style="display:flex;gap:6px;margin-top:10px"><button id="race" class="go" type="button" style="flex:1">Race them</button><button id="useB" type="button" style="flex:1">Switch to it</button></div>' +
    '<table class="cmp"><tr><th></th><th>This</th><th>Other</th></tr>' + row('Vendors', fa.vendors, fb.vendors) + row('Joins between vendors', fa.joins, fb.joins) + row('Links by hand', fa.byHand, fb.byHand) + row('Main finance copies', fa.copies, fb.copies) + row('Jobs not covered', fa.missing.length, fb.missing.length) + '</table>' +
    '<h3>' + (d.length ? d.length + ' of ' + (E.SLOTS.length - 3) + ' slots change' : 'Nothing changes') + '</h3><ul class="diff">' + d.map((s) => '<li>' + esc(E.get(cur, s.id).name) + ' to ' + esc(E.get(B, s.id).name) + '<small>' + esc(s.name) + '</small></li>').join('') + '</ul>';
}
function renderPanel() {
  const P = $('#panel'), top = P.scrollTop, open = P.querySelector('details') && P.querySelector('details').open, same = P.dataset.k === tab + sel;
  P.innerHTML = '<div class="tabs" role="group">' + [['stack', 'This stack'], ['slot', 'Swap'], ['compare', 'Compare']].map((t) => '<button type="button" data-tab="' + t[0] + '"' + (tab === t[0] ? ' class="on" aria-pressed="true"' : '') + '>' + t[1] + '</button>').join('') + '</div>' + (tab === 'stack' ? stackPanel() : tab === 'slot' ? slotPanel() : comparePanel());
  if (open && P.querySelector('details')) P.querySelector('details').open = true; P.scrollTop = same ? top : 0; P.dataset.k = tab + sel;
}
function renderStacks() { $('#stacks').innerHTML = allStacks().map((s) => '<button type="button" data-stack="' + esc(s.id) + '"' + (s.id === cur.id ? ' class="on" aria-pressed="true"' : '') + '>' + esc(s.name) + '</button>').join(''); }
function dots() { const s = run ? run.steps : E.play(story, cur, every).steps; $('#dots').innerHTML = s.map((x, i) => '<button type="button" data-i="' + i + '" class="' + (run && i === step ? 'on' : run && i < step ? 'done' : '') + '" title="' + esc(x.title) + '" aria-label="Step ' + (i + 1) + ': ' + esc(x.title) + '">' + esc(x.title) + '</button>').join(''); $('#play').textContent = playing ? 'Pause' : run && step === run.steps.length - 1 ? 'Replay' : 'Play'; $('#prev').disabled = !run || step < 1; $('#next').textContent = run && step === run.steps.length - 1 ? 'Finish' : 'Next'; }
function clockUI() { const r = run || E.play(story, cur, every); $('#clock').innerHTML = run ? 'Since it happened, up to<b>' + E.dur(run.steps[step].t) + '</b>' : 'Event to decision, up to<b>' + E.dur(r.total) + '</b>'; }
function renderAll() { renderStacks(); renderPanel(); dots(); clockUI(); if (sel && !run) frameOn(sel, true); else if (!run) frame.visible = false; lens(); wake(); }
function choose(id) { sel = id; tab = 'slot'; playing = false; if (run) { stopQuiet(); } $('#panel').hidden = false; renderAll(); closeUp(id, 1000); }
function stopQuiet() { run = null; step = -1; follow = true; trip = null; hero.visible = halo.visible = false; setTrail(null); $('#cap').hidden = true; app.classList.remove('sheet'); $('#back').hidden = true; }

/* ---------- race: the same event in two stacks, on one clock ---------- */
let race = null; const rival = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), M.ink); rival.visible = false; scene.add(rival);
function startRace() {
  const B = allStacks().find((s) => s.id === other) || E.STACKS[1]; stopQuiet(); sel = null; const lane = (st) => { const p = E.play(story, st, every); const f = p.steps.findIndex((s) => s.kind === 'forum'); if (f > 0) p.steps = p.steps.slice(0, f); p.total = p.steps[p.steps.length - 1].t; p.meet = p.forum; return { name: st.name, p, legs: p.steps.map((s) => ({ s, c: s.path.length > 1 ? pathCurve(s.path) : null })) }; };
  race = { a: lane(cur), b: lane(B), t: 0, d: reduce ? 0.1 : 16 }; race.max = Math.max(race.a.p.total, race.b.p.total, 1); hero.visible = rival.visible = true; $('#cap').hidden = false; app.classList.add('sheet'); if (small()) $('#panel').hidden = true; lens(); whole(900); renderAll(); raceCard(); wake();
}
const laneAt = (L, m) => { const st = L.p.steps; let i = st.findIndex((s) => s.t > m); if (i < 0) i = st.length - 1; const s = st[i], a = s.t - s.wait, f = s.wait ? Math.min(1, (m - a) / s.wait) : 1; return { i, s, f, end: m >= L.p.total }; };
function raceCard() {
  const m = race.t / race.d * race.max, row = (L, c) => { const x = laneAt(L, m); return '<div class="blab"><span><i style="display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px;background:' + c + '"></i>' + esc(L.name) + '</span><b>' + (x.end ? 'Ready in ' + E.dur(L.p.total) : E.dur(m)) + '</b></div><div class="bar"><i style="background:' + c + ';width:' + Math.min(100, m / race.max * 100 * (x.end ? L.p.total / m : 1)) + '%"></i></div><div style="font-size:13px;margin-top:3px;min-height:40px">' + (x.end ? (L.p.meet ? 'Ready for the meeting' : 'The answer is ready') : 'Waiting for ' + esc(WAIT[x.s.kind] || 'the next step') + ': ' + esc(x.s.title.toLowerCase())) + '</div>'; };
  $('#cap').innerHTML = '<div class="k">Race: ' + esc(story.name.toLowerCase()) + '</div><h2>Which one is ready first?</h2>' + row(race.a, 'var(--accent)') + row(race.b, 'var(--ink-2)') + (race.over ? '<p style="margin-top:8px">' + verdict() + '</p>' : '') + '<div class="btns" style="margin-top:8px"><button type="button" id="again">Run again</button><button type="button" id="endrace">Close</button></div>';
}
function verdict() {
  const a = race.a.p, b = race.b.p, d = Math.abs(a.total - b.total), meet = Math.max(a.meet, b.meet), tail = meet ? ' Then both wait up to ' + E.dur(meet) + ' for the meeting.' + (meet > 3 * Math.max(a.total, b.total) ? ' Meeting sooner would save more time than any swap here.' : '') : '';
  if (!d) return 'A tie. Both run on the same timers, so what differs is who owns the joins between products.' + tail;
  return esc(a.total < b.total ? race.a.name : race.b.name) + ' is ready ' + E.dur(d) + ' sooner.' + tail;
}
function endRace() { race = null; rival.visible = hero.visible = false; $('#cap').hidden = true; app.classList.remove('sheet'); lens(); whole(800); renderAll(); }
const posOn = (L, m, o, dz) => { const x = laneAt(L, m), g = L.legs[x.i], u = Math.min(1, x.f * 3); if (g.c && u < 1) g.c.getPointAt(u, o.position); else o.position.copy(topOf(x.s.at)); o.position.z += dz; };

/* ---------- loop ---------- */
let last = 0, asleep = true, T = 0, raceUI = 0;
function wake() { if (!ren || !asleep) return; asleep = false; last = performance.now(); requestAnimationFrame(tick); }
const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
function frameStep(dt, quiet) {
  T += dt;
  if (swaps.length) { swaps.forEach((s) => { s.t += dt; if (s.t < 0) return; const o = G[s.id]; if (!s.done) { const u = Math.min(1, s.t / 0.35); o.body.position.y = u * u * 7; o.body.scale.setScalar(1 - u * 0.75); if (u >= 1) { build(s.id); s.done = true; } } else { const u = Math.min(1, (s.t - 0.35) / 0.6), k = 1 - Math.pow(1 - u, 3); o.body.position.y = (1 - k) * 8; o.body.scale.setScalar(0.4 + 0.6 * k); if (u >= 1) s.end = true; } }); shadow(); swaps = swaps.filter((s) => !s.end); }
  if (shot) { shot.t += dt; const u = Math.min(1, shot.t / shot.d), k = ease(u); cam.position.lerpVectors(shot.a, shot.b, k); ctl.target.lerpVectors(shot.ta, shot.tb, k); if (u >= 1) shot = null; }
  if (run && step >= 0) {
    if (trip) { trip.t += dt; const u = Math.min(1, trip.t / trip.d), k = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; trip.c.getPointAt(k, hero.position); if (trail) trail.geometry.setDrawRange(0, Math.floor(k * 140) * 36); if (u >= 1) { trip = null; arrive(); } }
    else { hero.position.y = topOf(run.steps[step].at).y + (reduce ? 0 : Math.sin(T * 2.2) * 0.14); if (playing) { dwell += dt; if (dwell > readTime(run.steps[step])) { if (step < run.steps.length - 1) goTo(step + 1); else { playing = false; dots(); } } } }
    hero.userData.c.parent.rotation.y = reduce ? 0 : T * 0.7;
    if (halo.visible) { halo.userData.t += dt; const u = halo.userData.t / 1.1, s = E.SLOT[run.steps[step].at]; halo.scale.setScalar(s.w * (0.5 + u * 0.7)); halo.material.opacity = Math.max(0, 1 - u); if (u >= 1) halo.visible = false; }
  }
  if (race && !race.over) { race.t = Math.min(race.d, race.t + dt); const m = race.t / race.d * race.max; posOn(race.a, m, hero, -0.7); posOn(race.b, m, rival, 0.7); raceUI += dt; if (race.t >= race.d) race.over = true; if (raceUI > 0.12 || race.over) { raceUI = 0; const f = document.activeElement && document.activeElement.id; raceCard(); if (f === 'again' || f === 'endrace') $('#' + f).focus(); } }
  const on = run && step >= 0; links.forEach((l) => { const p = on && run.steps[step].path, hit = p && p.some((x, i) => i && ((l.a === x && l.b === p[i - 1]) || (l.b === x && l.a === p[i - 1]))), a = on ? (hit ? 1 : 0.22) : sel ? (l.a === sel || l.b === sel ? 1 : 0.25) : 1; l.m.material.opacity += (a - l.m.material.opacity) * Math.min(1, dt * 5); });
  if (!reduce) flow(T); ctl.update(); cam.updateMatrixWorld(); if (quiet) return; ren.render(scene, cam); place();
}
function tick(n) { if (document.hidden || !stage.clientWidth) { asleep = true; return; } const dt = Math.min(0.05, (n - last) / 1000); last = n; frameStep(dt); if (reduce && !shot && !swaps.length && !trip && !playing && !race) { asleep = true; return; } requestAnimationFrame(tick); }
document.addEventListener('visibilitychange', wake);
new ResizeObserver(() => { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; if (ren) ren.setSize(w, h); cam.aspect = w / h; lens(); cam.updateProjectionMatrix(); Object.values(LB).forEach((o) => { o.w = 0; }); if (!run && !sel && !race) whole(0); wake(); }).observe(stage);

/* ---------- events ---------- */
let down = null; const ray = new THREE.Raycaster();
dom.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
dom.addEventListener('pointerup', (e) => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return; const r = dom.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), cam); const h = ray.intersectObjects(pickables)[0]; if (h && !race) choose(h.object.userData.id); });
$('#stacks').onclick = (e) => { const b = e.target.closest('[data-stack]'); if (b) { if (race) endRace(); useStack(allStacks().find((s) => s.id === b.dataset.stack)); } };
$('#panel').onclick = (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.tab) { tab = d.tab; if (tab === 'slot') sel = run ? null : sel; renderAll(); } else if (d.slot) choose(d.slot); else if (d.swap) swapOne(sel, d.swap);
  else if (b.id === 'race') startRace(); else if (b.id === 'useB') { useStack(allStacks().find((s) => s.id === other)); }
  else if (b.id === 'save') { const n = $('#myname').value.trim() || 'My stack'; const m = clone(cur); m.id = 'mine' + Date.now().toString(36); m.name = n; m.line = 'Saved from ' + cur.name + '.'; mine.push(m); store.set('es-mine:v1', mine); cur = clone(m); edited = false; renderAll(); }
  else if (b.id === 'del') { mine = mine.filter((m) => m.id !== cur.id); store.set('es-mine:v1', mine); useStack(E.STACKS[0]); }
  else if (b.id === 'copy') { const f = E.facts(cur), r = E.play(story, cur, every), t = '# ' + cur.name + (edited ? ' (changed)' : '') + '\n\n' + E.SLOTS.filter((s) => !s.forum).map((s) => '- ' + s.name + ': ' + E.get(cur, s.id).name).join('\n') + '\n\nVendors: ' + f.vendors + '\nJoins between vendors: ' + f.joins + '\nLinks carried by hand: ' + f.byHand + '\n' + story.name + ', event to decision: up to ' + E.dur(r.total) + ' (' + E.dur(r.data) + ' waiting for data, ' + E.dur(r.forum) + ' waiting for the meeting). Timings are assumptions.'; navigator.clipboard.writeText(t).then(() => { b.textContent = 'Copied'; }, () => { b.textContent = 'Copy was blocked'; }); }
};
$('#panel').onchange = (e) => { const t = e.target; if (t.dataset.pace) { cur.pace[t.dataset.pace] = +t.value; edited = true; } else if (t.dataset.forum) { every[t.dataset.forum] = +t.value; relabel(); } else if (t.id === 'pin') { if (t.checked) pins.add(sel); else pins.delete(sel); return; } else if (t.id === 'other') { other = t.value; } else return; if (run) { run = E.play(story, cur, every); step = Math.min(step, run.steps.length - 1); caption(); } const id = t.id; renderAll(); if (id && $('#' + id)) $('#' + id).focus(); };
$('#cap').onclick = (e) => { if (e.target.id === 'again') { race.t = 0; race.over = false; } else if (e.target.id === 'endrace') endRace(); };
$('#story').innerHTML = E.STORIES.map((s) => '<option value="' + s.id + '">' + esc(s.name) + ': ' + esc(s.line) + '</option>').join(''); $('#story').value = story.id; $('#story').style.width = '100%';
$('#story').onchange = (e) => { if (race) endRace(); story = E.STORIES.find((s) => s.id === e.target.value); if (run) { follow = true; begin(story); } else renderAll(); };
$('#play').onclick = () => { if (race) endRace(); if (!run) { follow = true; begin(story); } else if (playing) { playing = false; dots(); } else if (step === run.steps.length - 1) begin(story); else { playing = true; dwell = 99; dots(); } wake(); };
$('#next').onclick = () => { if (race) endRace(); if (!run) { begin(story); playing = false; dots(); } else if (step === run.steps.length - 1) stop(); else { playing = false; goTo(step + 1); } };
$('#prev').onclick = () => { playing = false; if (run) goTo(step - 1); };
$('#dots').onclick = (e) => { const b = e.target.closest('[data-i]'); if (!b) return; if (race) endRace(); playing = false; if (!run) run = E.play(story, cur, every); goTo(+b.dataset.i); renderPanel(); };
$('#back').onclick = () => { follow = true; $('#back').hidden = true; if (run) closeUp(run.steps[step].at, 900); };
$('#layers').onclick = (e) => { const l = e.target.dataset.l; if (!l) return; if (l === 'zoom') { shot = null; if (run) { follow = false; $('#back').hidden = false; } if (sel) { sel = null; renderAll(); } whole(900); return; } show[l] = !show[l]; e.target.classList.toggle('on', show[l]); e.target.setAttribute('aria-pressed', show[l]); vis(); wake(); };
$('#flat').onclick = (e) => { flat = !flat; e.target.classList.toggle('on', flat); e.target.setAttribute('aria-pressed', flat); if (run && follow) closeUp(run.steps[step].at, 900); else if (sel) closeUp(sel, 900); else whole(900); };
$('#more').onclick = () => { const P = $('#panel'); P.hidden = !P.hidden; if (!P.hidden && !$('#cap').hidden) { if (race) endRace(); else stopQuiet(); playing = false; renderAll(); P.hidden = false; } lens(); };
addEventListener('keydown', (e) => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.metaKey || e.ctrlKey) return; if (e.key === 'ArrowRight') $('#next').click(); else if (e.key === 'ArrowLeft') $('#prev').click(); else if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('#play').click(); } else if (e.key === 'Escape') { if (race) endRace(); else if (run) stop(); else if (sel) { sel = null; tab = 'stack'; renderAll(); whole(700); } } });
addEventListener('message', (e) => { const m = e.data; if (!m || m.tl !== 'open' || !m.sub) return; const s = E.STACKS.find((x) => x.id === m.sub), y = E.STORIES.find((x) => x.id === m.sub); if (s) useStack(s); else if (y) begin(y); });

/* ---------- start ---------- */
if (small()) $('#panel').hidden = true;
E.SLOTS.forEach((s) => build(s.id)); wireUp(); relabel(); renderAll(); whole(0); shadow(); wake();
window.__es = { E, begin, goTo, stop, choose, useStack, swapOne, startRace, scene, cam, ctl, frameStep, sim: (dt) => frameStep(dt, true), get cur() { return cur; }, get step() { return step; }, get race() { return race; }, hold(v) { asleep = v; } };
