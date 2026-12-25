import * as THREE from 'three';
import { box, cone, cyl, gradientY, lathe, leafCards, merge, part, sphere, tube } from '../../fx/GeoKit.js';
import { grassTex, groundTex, leafTex, needleTex } from '../../fx/Textures.js';
import { water } from '../../fx/Liquids.js';
import { smoothstep } from '../../core/MathUtils.js';
import { flags, grandstand, rocks, std } from './common.js';

const seg = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return [Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), t]; };

export function buildForest(sc, sky) {
  const { noise, rng, track } = sc, p = track.main;
  const ravines = [[[290, 22], [128, -14]], [[52, 82], [-84, 26]]];
  const natural = (x, z) => {
    let h = 7 + 17 * noise.fbm(x * 0.011 + 5, z * 0.011, 4) + 2 * noise.fbm(x * 0.05, z * 0.05, 2) - 3;
    const e = Math.hypot(x / 300, z / 260); h += 34 * smoothstep(0.72, 1.25, e);
    for (const [a, b] of ravines) { const [d, t] = seg(x, z, a, b), end = smoothstep(1, 0.86, t) * smoothstep(0, 0.1, t); h = THREE.MathUtils.lerp(h, -3 + noise.fbm(x * 0.09, z * 0.09, 3) * 4, smoothstep(22, 7, d + (noise.fbm(x * 0.06, z * 0.06, 2) - 0.5) * 10) * end); }
    return h;
  };
  const t = groundTex('forestGround', [[0, 0xa8a8a8], [0.45, 0xd8d8d8], [1, 0xffffff]], { bump: 3.2, freq: 7 });
  const moss = new THREE.Color(0x4f7d2e), lush = new THREE.Color(0x7fa83c), dirt = new THREE.Color(0x6a4d31), rock = new THREE.Color(0x77756a);
  sc.terrain({ natural, blend: 18, color: (c, x, y, z, ny) => { const n = noise.fbm(x * 0.04, z * 0.04, 3); c.copy(moss).lerp(lush, smoothstep(0.35, 0.7, n)); c.lerp(dirt, smoothstep(0.62, 0.8, noise.fbm(x * 0.09 + 9, z * 0.09, 2)) * 0.8); c.lerp(rock, smoothstep(0.82, 0.62, ny)); }, material: std({ map: t.map, normalMap: t.normalMap, vertexColors: true, roughness: 0.97 }) });
  water(sc, sky, { level: 2.1, size: 760, shallow: 0x2fd6b0, deep: 0x0a4d57, foam: 0.6, glow: 0.35, wave: 0.7 });

  // Conifers: whorls of needle cards
  const conifer = (h, r) => {
    const trunk = gradientY(cyl(0.1, 0.42, h, 9), 0x4a3422, 0x6d5136); trunk.translate(0, h / 2 - 0.5, 0);
    const cards = []; const rows = 9;
    for (let k = 0; k < rows; k++) { const f = k / rows, y = h * (0.18 + f * 0.74), len = r * (1 - f) + 0.7, n = 7; for (let i = 0; i < n; i++) { const g = leafCards([{ base: true, w: len * 0.86, h: len, bend: len * 0.18, p: [0, 0, 0], r: [0, 0, 0], shade: 0.62 + f * 0.45 }], [0, -1.5, 0]); g.rotateX(1.75 - f * 0.5); g.rotateY((i / n) * 6.283 + k * 0.7); g.translate(0, y, 0); cards.push(g.toNonIndexed()); } }
    for (const a of [0, 1.57]) { const g = leafCards([{ base: true, w: 1.1, h: 1.9, p: [0, h * 0.86, 0], r: [0, a, 0] }], [0, h * 0.5, 0]); cards.push(g.toNonIndexed()); }
    return [trunk, merge(cards)];
  };
  const bark = std({ vertexColors: true, roughness: 0.95 }), nm = sc.foliage(needleTex(), { sway: 0.012, height: 12, alphaTest: 0.35 }), nm2 = sc.foliage(needleTex(['#24503f', '#4a8a5c', '#7fb26a']), { sway: 0.012, height: 12, alphaTest: 0.35 });
  const trees = sc.scatter(620, { min: 4.2, max: 125, spread: 4.6, accept: (x, z, y, d) => y > 3.4 && (d < 60 || rng.next() < 0.5) });
  [[13, 3.5, nm], [17, 4.2, nm2], [9.5, 2.9, nm2]].forEach(([h, r, m], k) => { const [a, b] = conifer(h, r), it = trees.filter((_, i) => i % 5 === k).map((o) => ({ ...o, s: rng.range(0.85, 1.35) })); sc.instances(a, bark, it); sc.instances(b, m, it); });

  // Old broadleaf giants
  const oak = () => {
    const tr = [tube([[0, -1, 0], [0.15, 2.4, 0.1], [-0.2, 5, 0]], 0.62, 12, 10)];
    for (let i = 0; i < 5; i++) { const a = i * 1.256; tr.push(tube([[-0.1, 3.7, 0], [Math.cos(a) * 1.3, 5.4, Math.sin(a) * 1.3], [Math.cos(a) * 2.9, 6.9, Math.sin(a) * 2.9]], 0.24, 8, 7)); const b = a + 0.6; tr.push(tube([[0, 0.7, 0], [Math.cos(b) * 0.9, 0.05, Math.sin(b) * 0.9], [Math.cos(b) * 1.9, -0.7, Math.sin(b) * 1.9]], 0.26, 6, 7)); }
    const cards = []; for (const [cx, cy, cz, cr] of [[0, 8.2, 0, 2.7], [2.6, 7, 0.8, 2], [-2.3, 7.2, 1.4, 2.1], [0.6, 7, -2.6, 2], [-1.6, 6.8, -1.9, 1.8], [1, 9.6, 0.6, 1.6]]) for (let i = 0; i < 21; i++) { const u = rng.next() * 2 - 1, a = rng.next() * 6.283, q = Math.sqrt(1 - u * u), rr = cr * rng.range(0.72, 1); cards.push({ w: 2.2, h: 2.2, p: [cx + q * Math.cos(a) * rr, cy + u * rr * 0.8, cz + q * Math.sin(a) * rr], r: [rng.range(-1, 1), rng.next() * 6.28, rng.range(-1, 1)], shade: 0.62 + 0.42 * (u * 0.5 + 0.5) }); }
    return [merge(tr.map((g) => part(g, 0x6b4d33))), leafCards(cards, [0, 6.6, 0])];
  };
  const lm = sc.foliage(leafTex('oak', ['#2c6b2f', '#4f9a35', '#8cc152', '#6fae3f']), { height: 9, sway: 0.015 }), lm2 = sc.foliage(leafTex('teal', ['#1c6b62', '#2f9a84', '#7fd6a8', '#4fb890']), { height: 9, sway: 0.015 });
  const [oa, ob] = oak(), oaks = trees.filter((_, i) => i % 5 > 2).map((o) => ({ ...o, s: rng.range(0.85, 1.4) }));
  sc.instances(oa, bark, oaks); sc.instances(ob, lm, oaks.filter((_, i) => i % 3)); sc.instances(ob, lm2, oaks.filter((_, i) => i % 3 === 0));

  // Undergrowth
  const tuft = leafCards([0, 1.05, 2.1].map((a) => ({ base: true, w: 1.2, h: 1.0, p: [0, 0, 0], r: [0, a, 0] })), [0, -2, 0]);
  sc.instances(tuft, sc.foliage(grassTex('forest', ['#2f5a22', '#6fa03a', '#a9c95a']), { height: 0.9, sway: 0.08 }), sc.scatter(5200, { min: 0.5, max: 40, accept: (x, z, y) => y > 2.7 }).map((o) => ({ ...o, s: rng.range(0.6, 1.4) })), { cast: false });
  const fern = merge(Array.from({ length: 8 }, (_, i) => { const g = leafCards([{ base: true, w: 0.7, h: 1.7, bend: 0.9, p: [0, 0, 0], r: [0, 0, 0], shade: 0.9 }], [0, -1, 0]); g.rotateX(0.75); g.rotateY((i / 8) * 6.283); return g.toNonIndexed(); }));
  sc.instances(fern, sc.foliage(needleTex(['#2f6b2f', '#4f9a3f', '#86c25a']), { height: 1.4, sway: 0.03, alphaTest: 0.35 }), sc.scatter(520, { min: 1.4, max: 60, accept: (x, z, y) => y > 3 }).map((o) => ({ ...o, s: rng.range(0.8, 1.5) })), { cast: false });
  rocks(sc, sc.scatter(210, { min: 2.6, max: 110 }).map((o) => ({ ...o, s: rng.range(0.4, 2.1) })), { base: 0x5e6257, top: 0x86a05a });

  // Glow caps
  const cap = (r) => lathe([[0, r * 0.75], [r * 0.45, r * 0.68], [r * 0.85, r * 0.36], [r, 0], [r * 0.8, -r * 0.06], [r * 0.2, r * 0.06], [0, r * 0.06]], 26), stem = (h, r) => lathe([[r * 1.25, -0.3], [r * 0.85, h * 0.25], [r * 0.72, h * 0.7], [r, h]], 16);
  const cols = [[0x35f0c8, 0x0fa892], [0xb57bff, 0x6a35d6], [0xff8ad0, 0xc93a92]];
  const spots = sc.scatter(170, { min: 1.8, max: 48, spread: 2.5, accept: (x, z, y) => y > 2.6 });
  cols.forEach(([em, base], k) => {
    const cm = new THREE.MeshStandardMaterial({ color: base, emissive: em, emissiveIntensity: 0.85, roughness: 0.35 }); sc.onUpdate((dt, tm) => { cm.emissiveIntensity = 0.75 + Math.sin(tm * 1.1 + k * 2) * 0.25; });
    const it = spots.filter((_, i) => i % 3 === k).map((o, i) => ({ ...o, s: i % 7 === 0 ? rng.range(2.6, 4.2) : rng.range(0.6, 1.5), rz: rng.range(-0.12, 0.12) }));
    const g1 = merge([part(cap(1), 0xffffff, { p: [0, 1.7, 0] }), part(cap(0.5), 0xffffff, { p: [0.75, 0.9, 0.3], r: [0, 0, -0.2] })]), g2 = merge([part(stem(1.75, 0.2), 0xf1ead8), part(stem(0.95, 0.12), 0xf1ead8, { p: [0.75, 0, 0.3] })]);
    sc.instances(g1, cm, it); sc.instances(g2, std({ color: 0xf1ead8, emissive: em, emissiveIntensity: 0.14 }), it);
    const dots = merge(Array.from({ length: 9 }, (_, i) => { const a = i * 2.4, q = 0.25 + (i / 9) * 0.55; return part(sphere(0.075, 8, 6), 0xffffff, { p: [Math.cos(a) * q, 1.7 + 0.74 - q * q * 0.68, Math.sin(a) * q], s: [1, 0.4, 1] }); }));
    sc.instances(dots, new THREE.MeshBasicMaterial({ color: new THREE.Color(em).multiplyScalar(1.9) }), it, { cast: false, receive: false });
  });

  // Lantern posts beside the road
  const lan = []; for (let s = 14; s < p.length; s += 24) { const i = p.index(s), k = Math.round(s / 24) % 2 ? 1 : -1; if ((k < 0 ? p.openL : p.openR)[i] || p.surf[i] === 'wood') continue; const v = p.at(s, k * ((k < 0 ? p.halfL(i) : p.halfR(i)) + 1), 0); lan.push({ x: v.x, y: v.y, z: v.z, ry: p.yaw(s) + (k > 0 ? 0 : Math.PI) }); }
  sc.instances(merge([part(cyl(0.12, 0.17, 4.4, 8), 0x6b4a2e, { p: [0, 1.8, 0] }), part(box(1.3, 0.14, 0.14, 0.04), 0x6b4a2e, { p: [0.55, 3.75, 0] }), part(cone(0.42, 0.36, 6), 0x3b2c20, { p: [1.05, 3.5, 0] }), part(cyl(0.3, 0.3, 0.07, 6), 0x3b2c20, { p: [1.05, 2.75, 0] })]), std({ vertexColors: true }), lan);
  sc.instances(cyl(0.23, 0.2, 0.55, 6).translate(1.05, 3.06, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc45e).multiplyScalar(2.3) }), lan, { cast: false, receive: false });

  // Tree houses
  const house = merge([part(cyl(1.3, 1.9, 9, 12), 0x6b4d33, { p: [0, 3.5, 0] }), part(cyl(3.3, 3.1, 0.4, 14), 0x8a6240, { p: [0, 6.5, 0] }), part(cyl(2.2, 2.3, 2.9, 12), 0xc89a62, { p: [0, 8.1, 0] }), part(cone(3.5, 3.4, 12), 0x9a3f35, { p: [0, 11.2, 0] }), part(box(0.9, 1.7, 0.3, 0.1), 0x4a321f, { p: [0, 7.6, 2.2] }), ...Array.from({ length: 12 }, (_, i) => part(cyl(0.06, 0.06, 0.9, 6), 0x8a6240, { p: [Math.cos(i * 0.5236) * 3.1, 7.1, Math.sin(i * 0.5236) * 3.1] }))]);
  const homes = sc.scatter(12, { min: 6, max: 34, spread: 40, accept: (x, z, y) => y > 5 }); sc.instances(house, std({ vertexColors: true, roughness: 0.85 }), homes);
  sc.instances(merge([part(sphere(0.42, 12, 10), 0xffffff, { p: [1.5, 8.3, 1.75], s: [1, 1, 0.4], r: [0, 0.7, 0] }), part(sphere(0.42, 12, 10), 0xffffff, { p: [-1.5, 8.3, 1.75], s: [1, 1, 0.4], r: [0, -0.7, 0] })]), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd080).multiplyScalar(2) }), homes, { cast: false, receive: false });

  // Sun shafts
  const shaftM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(0xffe3a0) } }, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 vU; uniform vec3 c; void main(){ float a=smoothstep(0.,.45,vU.x)*smoothstep(1.,.55,vU.x)*smoothstep(0.,.35,vU.y)*smoothstep(1.,.6,vU.y); gl_FragColor=vec4(c,a*.13); }' });
  const L = sky.sunDir, shafts = sc.scatter(46, { min: -14, max: 24, accept: (x, z, y) => y > 4 }).map((o) => ({ ...o, y: o.y + 9, rz: Math.atan2(-L.x, L.y) * 0.8, rx: Math.atan2(L.z, L.y) * 0.8, ry: 0, sx: rng.range(1.4, 3.5), sy: 1, sz: 1 }));
  sc.instances(merge([part(new THREE.PlaneGeometry(1.3, 26)), part(new THREE.PlaneGeometry(1.3, 26), 0xffffff, { r: [0, 1.57, 0] })]), shaftM, shafts, { cast: false, receive: false });

  grandstand(sc, { s: 15, side: -1, accent: 0x9a3f35, len: 28 }); flags(sc, track.length - 54, track.length - 6, 12, [0x9a3f35, 0xe9dcc0, 0x2f9a84, 0xffc45e]);
}
