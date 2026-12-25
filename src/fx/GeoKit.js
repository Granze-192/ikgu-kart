import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/** Geometry toolkit used for every model in the game. Nothing is loaded from disk. */
const C = new THREE.Color();

/** Bake a transform and a flat vertex colour into a geometry. */
export function part(geo, color = 0xffffff, { p, r, s } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...(p ?? [0, 0, 0])),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...(r ?? [0, 0, 0]))),
    new THREE.Vector3(...(Array.isArray(s) ? s : [s ?? 1, s ?? 1, s ?? 1])));
  g.applyMatrix4(m);
  if (m.determinant() < 0) flip(g);
  C.set(color);
  const n = g.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = C.r; col[i * 3 + 1] = C.g; col[i * 3 + 2] = C.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}
function flip(g) {
  for (const a of Object.values(g.attributes)) {
    const s = a.itemSize, arr = a.array;
    for (let i = 0; i < a.count; i += 3) for (let k = 0; k < s; k++) { const t = arr[(i + 1) * s + k]; arr[(i + 1) * s + k] = arr[(i + 2) * s + k]; arr[(i + 2) * s + k] = t; }
  }
}
export const merge = (parts) => mergeGeometries(parts, false);
export const mirrorX = (fn) => [fn(1), fn(-1)];

/** Paint a vertical gradient into vertex colours. */
export function gradientY(g, bottom, top) {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox, a = new THREE.Color(bottom), b = new THREE.Color(top);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { C.lerpColors(a, b, (pos.getY(i) - min.y) / Math.max(1e-5, max.y - min.y)); C.toArray(col, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

export const box = (x, y, z, r = 0.05, seg = 2) => new RoundedBoxGeometry(x, y, z, seg, Math.min(r, x / 2.01, y / 2.01, z / 2.01));
export const sphere = (r = 1, w = 24, h = 18) => new THREE.SphereGeometry(r, w, h);
export const cyl = (a, b, h, n = 20, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open);
export const torus = (r, t, a = 12, b = 28, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, a, b, arc);
export const cone = (r, h, n = 20) => new THREE.ConeGeometry(r, h, n);
export const capsule = (r, l, a = 6, b = 14) => new THREE.CapsuleGeometry(r, l, a, b);
export const lathe = (pts, n = 28) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), n);
export const tube = (pts, r, seg = 20, rad = 10, closed = false) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), seg, r, rad, closed);

/**
 * Smooth body shell through super-ellipse cross-sections along Z.
 * section: { z, w, h, y, x, p, b } - half width, half height, centre, squareness, bottom flatten 0..1
 */
export function loft(sections, { ring = 28, sub = 5 } = {}) {
  const keys = ['z', 'w', 'h', 'y', 'x', 'p', 'b'], def = { x: 0, y: 0, p: 2.6, b: 1 };
  const S = sections.map((s) => keys.map((k) => s[k] ?? def[k]));
  const rows = [];
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < sub; j++) {
    const t = j / sub, A = S[Math.max(0, i - 1)], B = S[i], C2 = S[i + 1], D = S[Math.min(S.length - 1, i + 2)];
    rows.push(keys.map((_, k) => cr(A[k], B[k], C2[k], D[k], t)));
  }
  rows.push(S[S.length - 1]);
  const pos = [], uv = [], idx = [];
  rows.forEach(([z, w, h, y, x, p, b], ri) => {
    w = Math.max(0.001, w); h = Math.max(0.001, h);
    for (let i = 0; i < ring; i++) {
      const a = (i / ring) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / p;
      pos.push(x + w * Math.sign(c) * Math.abs(c) ** e, y + (s < 0 ? b : 1) * h * Math.sign(s) * Math.abs(s) ** e, z);
      uv.push(i / ring, ri / (rows.length - 1));
    }
  });
  const n = rows.length;
  for (let r = 0; r < n - 1; r++) for (let i = 0; i < ring; i++) {
    const a = r * ring + i, b = r * ring + ((i + 1) % ring), c = a + ring, d = b + ring;
    idx.push(a, b, c, b, d, c);
  }
  for (const [r, f] of [[0, 1], [n - 1, 0]]) {
    const ci = pos.length / 3; pos.push(rows[r][4], rows[r][3], rows[r][0]); uv.push(0.5, 0.5);
    for (let i = 0; i < ring; i++) { const a = r * ring + i, b = r * ring + ((i + 1) % ring); if (f) idx.push(ci, b, a); else idx.push(ci, a, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Flat extruded shape with a bevel, centred in depth. */
export function plate(points, depth, bevel = 0.02) {
  const s = new THREE.Shape(points.map((p) => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 8 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** Lumpy organic blob from an icosphere. */
export function blob(r, detail, amp, noise, seed = 0, squash = [1, 1, 1]) {
  const g = new THREE.SphereGeometry(r, 10 + detail * 7, 8 + detail * 5), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / r, y = p.getY(i) / r, z = p.getZ(i) / r;
    const n = noise.fbm(x * 1.4 + seed + 7, y * 1.4 + z * 1.7 + seed * 1.3 + 3, 3) + noise.fbm(z * 1.6 + seed + 1, x * 1.5 - y + seed + 9, 3) - 1;
    const k = r * (1 + n * amp);
    p.setXYZ(i, x * k * squash[0], y * k * squash[1], z * k * squash[2]);
  }
  // weld the seam normals
  g.deleteAttribute('normal'); g.computeVertexNormals();
  const nrm = g.attributes.normal, w = 10 + detail * 7 + 1, h = 8 + detail * 5 + 1;
  for (let r2 = 0; r2 < h; r2++) {
    const a = r2 * w, b = a + w - 1;
    const x = nrm.getX(a) + nrm.getX(b), y = nrm.getY(a) + nrm.getY(b), z = nrm.getZ(a) + nrm.getZ(b), l = Math.hypot(x, y, z) || 1;
    nrm.setXYZ(a, x / l, y / l, z / l); nrm.setXYZ(b, x / l, y / l, z / l);
  }
  return g;
}

/** Crossed / scattered alpha cards with outward normals: reads as soft foliage. */
export function leafCards(cards, center = [0, 0, 0]) {
  const pos = [], nor = [], uv = [], idx = [], col = [];
  const m = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const c of cards) {
    const b = pos.length / 3, w = c.w / 2, h = c.h / 2;
    q.setFromEuler(e.set(...c.r)); m.compose(new THREE.Vector3(...c.p), q, new THREE.Vector3(1, 1, 1));
    const bend = c.bend ?? 0;
    const rows = bend ? 4 : 1;
    for (let j = 0; j <= rows; j++) for (let i = 0; i < 2; i++) {
      const t = j / rows;
      v.set(i ? w : -w, (c.base ? t * c.h : (t - 0.5) * 2 * h), bend * t * t).applyMatrix4(m);
      pos.push(v.x, v.y, v.z);
      const nx = v.x - center[0], ny = v.y - center[1] + 0.35, nz = v.z - center[2], l = Math.hypot(nx, ny, nz) || 1;
      nor.push(nx / l, ny / l, nz / l); uv.push(i, t);
      const sh = c.shade ?? 1; col.push(sh, sh, sh);
    }
    for (let j = 0; j < rows; j++) { const a = b + j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}
