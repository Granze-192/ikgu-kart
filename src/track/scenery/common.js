import * as THREE from 'three';
import { blob, box, cyl, gradientY, merge, part, sphere } from '../../fx/GeoKit.js';
import { groundTex, stripesTex } from '../../fx/Textures.js';

export const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o });

/** Weathered rocks with vertex tint. */
export function rocks(sc, items, { base = 0x8b8578, top = 0xb8b09c, tex = null } = {}) {
  const geos = [0, 1, 2].map((k) => gradientY(blob(1, 1, 0.9, sc.noise, k * 13 + 2, [1.15, 0.8, 1]), base, top));
  const t = tex ?? groundTex('rock', [[0, 0x9a9a9a], [0.5, 0xd0d0d0], [1, 0xffffff]], { bump: 4 });
  const m = std({ vertexColors: true, map: t.map, normalMap: t.normalMap, roughness: 0.95 });
  geos.forEach((g, k) => sc.instances(g, m, items.filter((_, i) => i % 3 === k), { sink: 0.35 }));
}

/** Bouncing crowd on a covered grandstand by the start line. */
export function grandstand(sc, { s, side, accent = 0xe8283c, back = 5, len = 26 }) {
  const p = sc.track.main, i = p.index(s), g = new THREE.Group();
  p.at(s, side * ((side < 0 ? p.halfL(i) : p.halfR(i)) + back), 0, g.position); g.rotation.y = p.yaw(s) - (side * Math.PI) / 2 + Math.PI;
  // local +Z faces the track
  g.rotation.y = Math.atan2(-side * p.rx[i], -side * p.rz[i]);
  const parts = [], rows = 5;
  for (let r = 0; r < rows; r++) parts.push(part(box(len, 0.7, 1.5, 0.05), r % 2 ? 0xe9edf5 : 0xffffff, { p: [0, 0.2 + r * 0.85, -r * 1.5] }), part(box(len, 0.25, 0.5, 0.05), accent, { p: [0, 0.7 + r * 0.85, -r * 1.5 - 0.35] }));
  parts.push(part(box(len + 0.6, 9, 0.4, 0.1), accent, { p: [0, 1.6, -rows * 1.5 - 0.1] }), part(box(len, 6, rows * 1.5, 0.1), 0x8992a8, { p: [0, -3.1, -rows * 0.75 + 0.6] }));
  for (const x of [-len / 2 + 0.4, 0, len / 2 - 0.4]) parts.push(part(cyl(0.16, 0.16, 8.6, 10), 0xc8cede, { p: [x, 4, 0.4] }));
  g.add(new THREE.Mesh(merge(parts), std({ vertexColors: true, roughness: 0.6 })));
  const rf = new THREE.Mesh(box(len + 1.4, 0.28, rows * 1.5 + 2.6, 0.1), std({ map: (() => { const t = stripesTex('#ffffff', '#' + new THREE.Color(accent).getHexString(), 2).clone(); t.repeat.set(0.5, 0.5); t.needsUpdate = true; return t; })(), roughness: 0.6, side: THREE.DoubleSide }));
  rf.position.set(0, 8.1, -rows * 0.75 + 0.6); rf.rotation.x = 0.12; g.add(rf);
  sc.add(g);
  g.updateMatrixWorld(true);
  const body = merge([part(new THREE.CapsuleGeometry(0.24, 0.42, 4, 10), 0xffffff, { p: [0, 0.4, 0] }), ...[1, -1].map((q) => part(new THREE.CapsuleGeometry(0.07, 0.42, 3, 8), 0xffffff, { p: [q * 0.31, 0.86, 0], r: [0, 0, q * -0.5] }))]);
  const head = merge([part(sphere(0.23, 12, 10), 0xe9bd92, { p: [0, 1.0, 0] }), part(sphere(0.245, 12, 8), 0x3b2c26, { p: [0, 1.07, -0.05], s: [1, 0.85, 1] }), ...[1, -1].map((q) => part(sphere(0.085, 8, 6), 0xe9bd92, { p: [q * 0.44, 1.14, 0] }))]);
  const m = std({ vertexColors: true }), wind = sc.wind;
  m.onBeforeCompile = (sh) => { sh.uniforms.uWind = wind; sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    float cp = instanceMatrix[3].x*3.1+instanceMatrix[3].z*2.3; transformed.y += max(0., sin(uWind*(5.+fract(cp)*3.)+cp))*.34; transformed.x += sin(uWind*3.+cp)*.05*position.y;`); };
  const list = [], v = new THREE.Vector3(), cols = [0xe8283c, 0x2b6cff, 0xffd23f, 0x2f9e44, 0xff5fa2, 0xffffff, 0x23c7d9, 0xff8a1f, 0x8b4dff];
  for (let r = 0; r < rows; r++) for (let x = -len / 2 + 0.7; x < len / 2 - 0.4; x += 0.78) if (sc.rng.next() < 0.84) {
    v.set(x + sc.rng.range(-0.1, 0.1), 0.55 + r * 0.85, -r * 1.5 + 0.1).applyMatrix4(g.matrixWorld);
    list.push({ x: v.x, y: v.y, z: v.z, ry: g.rotation.y, s: sc.rng.range(0.92, 1.12), color: sc.rng.pick(cols) });
  }
  sc.instances(body, m, list, { cast: false });
  sc.instances(head, m, list.map((o) => ({ ...o, color: null })), { cast: false });
}

/** Feather / pennant flags along a stretch of track. */
export function flags(sc, from, to, step, colors) {
  const p = sc.track.main, pole = [], cloth = [], n = Math.floor((to - from) / step);
  for (let k = 0; k <= n; k++) for (const side of [-1, 1]) {
    const s = from + k * step, i = p.index(s), open = side < 0 ? p.openL : p.openR; if (open[i]) continue;
    const v = p.at(s, side * ((side < 0 ? p.halfL(i) : p.halfR(i)) + 1.1), 0);
    pole.push({ x: v.x, y: v.y, z: v.z, ry: 0 }); cloth.push({ x: v.x, y: v.y, z: v.z, ry: p.yaw(s) + Math.PI / 2, color: colors[(k + (side > 0 ? 1 : 0)) % colors.length] });
  }
  sc.instances(merge([part(cyl(0.06, 0.08, 6, 8), 0xf2f4f8, { p: [0, 2.6, 0] }), part(sphere(0.13, 10, 8), 0xffd23f, { p: [0, 5.65, 0] })]), std({ vertexColors: true, roughness: 0.4 }), pole);
  const g = new THREE.PlaneGeometry(1.5, 2.6, 8, 6); g.translate(0.78, 4.2, 0);
  const pos = g.attributes.position; for (let i = 0; i < pos.count; i++) { const t = pos.getX(i) / 1.53; pos.setY(i, 4.2 + (pos.getY(i) - 4.2) * (1 - t * 0.55) + t * 0.5); }
  const m = std({ side: THREE.DoubleSide, roughness: 0.7 }), wind = sc.wind;
  m.onBeforeCompile = (sh) => { sh.uniforms.uWind = wind; sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.z += sin(position.x*3.2-uWind*6.+instanceMatrix[3].x)*.2*position.x;'); };
  sc.instances(g, m, cloth);
}

/** Slow lateral drifters such as boats, balloons, birds. fn(obj, t, i) sets the pose. */
export function movers(sc, make, count, fn) {
  const list = Array.from({ length: count }, (_, i) => { const o = make(i); sc.add(o, { cast: false }); return o; });
  sc.onUpdate((dt, t) => list.forEach((o, i) => fn(o, t, i)));
  return list;
}
