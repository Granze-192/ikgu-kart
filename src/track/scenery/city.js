import * as THREE from 'three';
import { box, cyl, merge, part, sphere, torus } from '../../fx/GeoKit.js';
import { adTex, canvas, texOf, windowsTex } from '../../fx/Textures.js';
import { Rng } from '../../core/MathUtils.js';
import { grandstand, std } from './common.js';

const FLOOR = -26;
const glow = (c, k = 2) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });

export function buildCity(sc) {
  const { rng, track } = sc, p = track.main;
  sc.heightAt = () => FLOOR;

  // Street level far below: lit blocks and traffic arteries
  const [c, x] = canvas(1024), r = new Rng(5); x.fillStyle = '#05060f'; x.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 900; i++) { x.fillStyle = r.pick(['#ff9a4d', '#ffd98a', '#58d8ff', '#ff4fc3', '#8f7bff']); x.globalAlpha = r.range(0.15, 0.7); x.fillRect(r.range(0, 1024), r.range(0, 1024), r.range(2, 9), r.range(2, 9)); }
  x.globalAlpha = 1; for (let i = 0; i < 4; i++) { const g = i * 256; x.fillStyle = '#ff7a3d'; x.fillRect(g + 8, 0, 5, 1024); x.fillStyle = '#ffe9c0'; x.fillRect(g + 20, 0, 5, 1024); x.fillStyle = '#39e6ff'; x.fillRect(0, g + 8, 1024, 4); x.fillStyle = '#ff4fc3'; x.fillRect(0, g + 18, 1024, 4); }
  const ft = texOf(c); ft.repeat.set(9, 9);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0b0e20, emissive: 0xffffff, emissiveMap: ft, emissiveIntensity: 0.9, roughness: 0.6 })); floor.position.y = FLOOR; sc.group.add(floor);

  // Towers: eight body shapes, window grid mapped in metres
  const tower = (w, h, d, tiers) => {
    const parts = []; let y = 0, ww = w, dd = d;
    for (let k = 0; k < tiers; k++) {
      const hh = h * (k === 0 ? (tiers === 1 ? 1 : 0.62) : 0.38 / (tiers - 1)), g = new THREE.BoxGeometry(ww, hh, dd), uv = g.attributes.uv, n = g.attributes.normal;
      for (let i = 0; i < uv.count; i++) { const side = Math.abs(n.getX(i)) > 0.5 ? dd : ww; if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, 0.01, 0.01); else uv.setXY(i, (uv.getX(i) * Math.round(side / 5)) * 0.25, (uv.getY(i) * hh + y) / 52); }
      parts.push(part(g, 0xffffff, { p: [0, y + hh / 2, 0] })); y += hh; ww *= 0.72; dd *= 0.72;
    }
    return merge(parts);
  };
  const shapes = [[20, 78, 20, 2], [26, 58, 18, 1], [16, 104, 16, 3], [30, 46, 24, 2], [18, 88, 22, 1], [22, 70, 22, 3], [14, 120, 14, 2], [34, 38, 20, 1]];
  const mats = [0, 1, 2].map((k) => { const t = windowsTex(k); return new THREE.MeshStandardMaterial({ map: t.map, emissiveMap: t.emissiveMap, emissive: 0xffffff, emissiveIntensity: 1.35, roughness: 0.28, metalness: 0.55 }); });
  const spots = sc.scatter(210 / sc.density, { min: 15, max: 190, spread: 27 }).map((o) => ({ ...o, ry: Math.floor(rng.range(0, 4)) * (Math.PI / 2) }));
  const edges = [], beacons = [], cols = [0x39e6ff, 0xff4fc3, 0xffb347, 0x8b5cff];
  shapes.forEach((s, k) => {
    const items = spots.filter((_, i) => i % shapes.length === k).map((o) => ({ ...o, y: FLOOR, sy: o.d < 26 ? Math.min(1, 66 / s[1]) : rng.range(0.8, 1.35), sx: 1, sz: 1 }));
    sc.instances(tower(...s), mats[k % 3], items, { cast: false, tile: 200 });
    for (const o of items) {
      const top = FLOOR + s[1] * o.sy;
      if (rng.next() < 0.6) for (const q of [-1, 1]) { const a = o.ry, lx = (q * s[0]) / 2, lz = s[2] / 2; edges.push({ x: o.x + Math.cos(a) * lx + Math.sin(a) * lz, z: o.z - Math.sin(a) * lx + Math.cos(a) * lz, y: FLOOR + (s[3] === 1 ? s[1] : s[1] * 0.62) * o.sy * 0.5, sx: 0.35, sz: 0.35, sy: (s[3] === 1 ? s[1] : s[1] * 0.62) * o.sy, color: rng.pick(cols) }); }
      beacons.push({ x: o.x, y: top, z: o.z });
    }
  });
  sc.instances(new THREE.BoxGeometry(1, 1, 1), glow(0xffffff, 1.9), edges, { cast: false, receive: false, tile: 200 });
  sc.instances(merge([part(cyl(0.12, 0.3, 9, 6), 0x40466a, { p: [0, 4.5, 0] }), part(cyl(0.06, 0.12, 5, 6), 0x40466a, { p: [2, 2.5, 1] })]), std({ vertexColors: true, roughness: 0.5 }), beacons, { cast: false, tile: 250 });
  sc.instances(sphere(0.45, 8, 6), glow(0xff2a44, 3), beacons.map((b) => ({ ...b, y: b.y + 9 })), { cast: false, receive: false, tile: 250 });

  // Neon adverts bolted to towers near the road
  const near = spots.filter((o) => o.d < 60);
  for (let i = 0; i < Math.min(26, near.length); i++) {
    const o = near[i], q = p.project(o.x, 32, o.z), s = shapes[spots.indexOf(o) % shapes.length], w = 14, h = 5.3;
    const dx = p.px[q.i] - o.x, dz = p.pz[q.i] - o.z, l = Math.hypot(dx, dz), R = Math.max(s[0], s[2]) * 0.5 + 1.2;
    const t = adTex(i, true), m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.5, 1.5, 1.5), side: THREE.DoubleSide }));
    m.position.set(o.x + (dx / l) * R, p.py[q.i] + rng.range(4, 13), o.z + (dz / l) * R); m.rotation.y = Math.atan2(dx, dz); sc.group.add(m);
    if (i % 3 === 0) sc.onUpdate((dt, tm) => { m.visible = Math.sin(tm * 9 + i) > -0.97 || Math.sin(tm * 1.3 + i * 5) < 0.6; });
  }

  // Road pylons with light collars
  const py = [], collar = [];
  for (let s = 8; s < p.length; s += 34) { const i = p.index(s), under = track.main; let ok = true; for (let j = 0; j < under.count; j += 3) if (Math.abs(j - i) > 30 && under.py[j] < p.py[i] - 5 && (under.px[j] - p.px[i]) ** 2 + (under.pz[j] - p.pz[i]) ** 2 < 210) ok = false; if (ok) { py.push({ x: p.px[i], y: p.py[i] - 1.3, z: p.pz[i], ry: p.yaw(s) }); collar.push({ x: p.px[i], y: p.py[i] - 6, z: p.pz[i] }); } }
  sc.instances(merge([part(cyl(1.5, 2.2, 66, 14), 0x2a2f5a, { p: [0, -35, 0] }), part(box(13, 1.6, 2.6, 0.5), 0x343a6c, { p: [0, -1.0, 0] })]), std({ vertexColors: true, roughness: 0.45, metalness: 0.4 }), py, { cast: false });
  sc.instances(torus(1.72, 0.12, 8, 24).rotateX(Math.PI / 2), glow(0x39e6ff, 2.4), collar, { cast: false, receive: false });

  // Light tunnel rings
  const rings = [], ringSolid = [];
  for (let i = 0; i < p.count; i += 9) if (p.flags.tunnel[i]) { const v = p.at(p.s[i], 0, 0); const o = { x: v.x, y: v.y, z: v.z, ry: p.yaw(p.s[i]) }; ringSolid.push(o); rings.push({ ...o, color: (i / 9) % 2 ? 0xff4fc3 : 0x39e6ff }); }
  const arc = (r1, t) => torus(r1, t, 8, 40, Math.PI * 1.12).rotateZ(-Math.PI * 0.06);
  sc.instances(arc(10.9, 0.34), std({ color: 0x2b3160, roughness: 0.4, metalness: 0.6 }), ringSolid); sc.instances(arc(10.45, 0.1), glow(0xffffff, 2.3), rings, { cast: false, receive: false });

  // Holographic gates over the main straight
  const holo = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.5, 1.9), transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const hs = []; for (const at of [2.6, 10.6, 15.3, 18.0]) { const s = p.ctrlToS(at), m = new THREE.Mesh(torus(5, 0.16, 6, 6), holo); p.at(s, 0, 12.5, m.position); m.rotation.y = p.yaw(s); sc.group.add(m); hs.push(m); }
  sc.onUpdate((dt, t) => hs.forEach((m, i) => { m.rotation.z = t * 0.6 * (i % 2 ? 1 : -1); }));

  // Sky traffic on fixed lanes
  const N = Math.round(170 * sc.density), geo = merge([part(box(1.5, 0.6, 3.6, 0.28), 0x1c2146), part(box(1.1, 0.4, 1.6, 0.18), 0x7fd8ff, { p: [0, 0.4, -0.1] })]);
  const cars = new THREE.InstancedMesh(geo, std({ vertexColors: true, roughness: 0.25, metalness: 0.6 }), N), tail = new THREE.InstancedMesh(new THREE.BoxGeometry(1.3, 0.16, 0.9), glow(0xffffff, 2.6), N * 2);
  const lanes = Array.from({ length: 9 }, (_, i) => ({ axis: i % 2, off: rng.range(-230, 230), y: rng.pick([6, 12, 52, 60, 68]), dir: rng.sign(), v: rng.range(16, 30) }));
  const data = Array.from({ length: N }, () => ({ l: rng.pick(lanes), t: rng.range(0, 900), j: rng.range(-3, 3) })), M = new THREE.Matrix4(), Cc = new THREE.Color();
  data.forEach((d, i) => { tail.setColorAt(i * 2, Cc.set(0xff2a55)); tail.setColorAt(i * 2 + 1, Cc.set(0xdff6ff)); });
  cars.frustumCulled = tail.frustumCulled = false; sc.group.add(cars, tail);
  sc.onUpdate((dt) => { data.forEach((d, i) => { d.t = (d.t + d.l.v * dt) % 900; const q = (d.t - 450) * d.l.dir, a = d.l.axis ? (d.l.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : d.l.dir > 0 ? 0 : Math.PI; const X = d.l.axis ? q : d.l.off + d.j, Z = d.l.axis ? d.l.off + d.j : q; M.makeRotationY(a); M.setPosition(X, d.l.y + d.j * 0.4, Z); cars.setMatrixAt(i, M); const f = d.l.dir * 1.7; M.setPosition(X - (d.l.axis ? f : 0), d.l.y + d.j * 0.4, Z - (d.l.axis ? 0 : f)); tail.setMatrixAt(i * 2, M); M.setPosition(X + (d.l.axis ? f : 0), d.l.y + d.j * 0.4, Z + (d.l.axis ? 0 : f)); tail.setMatrixAt(i * 2 + 1, M); }); cars.instanceMatrix.needsUpdate = tail.instanceMatrix.needsUpdate = true; });

  // Street lamps on the rail
  const lamps = []; for (let s = 20; s < p.length; s += 26) { const i = p.index(s), k = Math.round(s / 26) % 2 ? 1 : -1; if ((k < 0 ? p.openL : p.openR)[i] || p.flags.tunnel[i]) continue; const v = p.at(s, k * ((k < 0 ? p.halfL(i) : p.halfR(i)) + 0.7), 0); lamps.push({ x: v.x, y: v.y, z: v.z, ry: p.yaw(s) + (k > 0 ? 0 : Math.PI) }); }
  sc.instances(merge([part(cyl(0.09, 0.14, 7.4, 8), 0x4a5188, { p: [0, 3.2, 0] }), part(box(2.8, 0.16, 0.34, 0.07), 0x4a5188, { p: [1.2, 6.9, 0] })]), std({ vertexColors: true, roughness: 0.4, metalness: 0.5 }), lamps); sc.instances(box(1.7, 0.08, 0.26, 0.03).translate(1.7, 6.78, 0), glow(0xcfe6ff, 3.2), lamps, { cast: false, receive: false });
  grandstand(sc, { s: 14, side: -1, accent: 0x8b4dff, back: 4.2, len: 30 });
}
