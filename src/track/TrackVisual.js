import * as THREE from 'three';
import { adTex, arrowTex, checkerTex, chevronTex, groundTex, roadTex, stripesTex, woodTex, canvas, texOf } from '../fx/Textures.js';
import { box, cyl, merge, part, torus } from '../fx/GeoKit.js';
import { mod, smoothstep } from '../core/MathUtils.js';

const V = new THREE.Vector3();

const THEMES = {
  coast: { road: 'coast', shoulder: ['sand', [[0, 0xd9b877], [0.5, 0xeed39a], [1, 0xfbe9bd]]], kerb: ['#e8283c', '#ffffff'], skirt: 0xcaa566, barrier: 'coast' },
  city: { road: 'city', shoulder: ['cityShoulder', [[0, 0x2a2d48], [0.5, 0x3a3e60], [1, 0x4b5078]]], kerb: ['#ff4fc3', '#1a1c33'], skirt: 0x1c2040, barrier: 'city' },
  forest: { road: 'forest', shoulder: ['moss', [[0, 0x3f5a26], [0.5, 0x5e7f35], [1, 0x86a34a]]], kerb: ['#e9dcc0', '#7f5a3a'], skirt: 0x4d3a26, barrier: 'forest' },
  volcano: { road: 'volcano', shoulder: ['ash', [[0, 0x2a2024], [0.5, 0x43343a], [1, 0x5e4a4c]]], kerb: ['#ffb347', '#2a2024'], skirt: 0x2b1e20, barrier: 'volcano' },
};

/**
 * Builds everything that belongs to the road itself: surface, shoulders, kerbs,
 * barriers, ramps, boost pads, the start gantry and corner signage.
 */
export class TrackVisual {
  constructor(track, quality) {
    this.track = track; this.quality = quality; this.group = new THREE.Group(); this.time = { value: 0 };
    this.T = THEMES[track.def.theme];
    const main = track.main;
    this.buildRoad(main, true);
    for (const b of track.branches) this.buildRoad(b.path, false, b);
    this.buildKerbs(main);
    this.buildBarriers();
    this.buildRamps();
    this.buildPads();
    this.buildStart();
    this.buildCornerSigns(main);
    this.group.traverse((o) => { if (o.isMesh) { o.matrixAutoUpdate = false; o.updateMatrix(); } });
  }

  std(o) { return new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, ...o }); }
  mesh(geo, mat, { cast = false, receive = true } = {}) { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = receive; this.group.add(m); return m; }

  /**
   * Generic swept surface. `profile(i)` returns an array of [lateral, lift, u]
   * points; consecutive points are joined, sample by sample, along the path.
   */
  sweep(path, profile, { vTile = 16, skip = null, from = 0, to = path.count, flat = false } = {}) {
    const pos = [], uv = [], idx = [];
    const rows = to - from + (path.closed && to - from >= path.count ? 1 : 0);
    const tiles = path.closed ? Math.max(1, Math.round(path.length / vTile)) / path.length : 1 / vTile;
    let C = 0;
    for (let r = 0; r < rows; r++) {
      const raw = from + r, i = mod(raw, path.count), pr = profile(i); C = pr.length;
      const s = raw >= path.count ? path.length + path.s[i] : path.s[i];
      for (const [lat, lift, u] of pr) {
        pos.push(path.px[i] + path.rx[i] * lat + path.nx[i] * lift, path.py[i] + path.ry[i] * lat + path.ny[i] * lift, path.pz[i] + path.rz[i] * lat + path.nz[i] * lift);
        uv.push(u, s * tiles);
      }
    }
    for (let r = 0; r < rows - 1; r++) {
      const i = mod(from + r, path.count), j = mod(from + r + 1, path.count);
      if (skip && (skip(i) || skip(j))) continue;
      for (let c = 0; c < C - 1; c++) { const a = r * C + c, b = a + 1, d = a + C, e = d + 1; idx.push(a, b, d, b, e, d); }
    }
    if (!idx.length) return null;
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    if (flat) g = g.toNonIndexed();
    g.computeVertexNormals();
    return g;
  }

  buildRoad(path, isMain, branch) {
    const T = this.T, gap = (i) => path.flags.gap[i];
    const wood = path.surf.some((s) => s === 'wood');
    const isWood = (i) => path.surf[i] === 'wood';
    const lift = isMain ? 0 : -0.04;
    const cross = (i) => [[-path.w[i], lift, 0], [0, lift, 0.5], [path.w[i], lift, 1]];
    let mat;
    const nrm = new THREE.Vector2(0.55, 0.55);
    if (isMain) {
      const t = roadTex(T.road);
      mat = this.std({ map: t.map, normalMap: t.normalMap, normalScale: nrm, roughness: T.road === 'city' ? 0.34 : 0.88, metalness: T.road === 'city' ? 0.25 : 0 });
      if (t.emissiveMap) { mat.emissive.set(0xffffff); mat.emissiveMap = t.emissiveMap; mat.emissiveIntensity = 0.95; }
    } else {
      const k = branch.def.surface;
      const defs = { sand: ['sand2', [[0, 0xc99f5c], [0.5, 0xddb878], [1, 0xefd29b]]], moss: ['moss2', [[0, 0x5b4228], [0.5, 0x7a5a38], [1, 0x7f9a45]]], ash: ['ash2', [[0, 0x35282c], [0.5, 0x5a4648], [1, 0x7c6460]]] }[k];
      if (defs) { const t = groundTex(defs[0], defs[1], { bump: 3 }); mat = this.std({ map: t.map, normalMap: t.normalMap, roughness: 0.95 }); }
      else { mat = this.std({ map: checkerTex(8, '#2b3a78', '#1f2a5c'), roughness: 0.25, metalness: 0.3, emissive: 0x2b6cff, emissiveIntensity: 0.25 }); }
    }
    const g = this.sweep(path, cross, { vTile: isMain ? 16 : 7, skip: (i) => gap(i) || (wood && isWood(i)) });
    if (g) this.mesh(g, mat);
    if (wood) {
      const t = woodTex(), wm = this.std({ map: t.map, normalMap: t.normalMap, roughness: 0.8 });
      const gw = this.sweep(path, (i) => [[-path.halfL(i), 0, 0], [0, 0, 1], [path.halfR(i), 0, 2]], { vTile: 4, skip: (i) => !isWood(i) || gap(i) });
      if (gw) this.mesh(gw, wm);
      this.buildBridge(path, isWood, wm);
    }
    // Shoulders and skirts
    const t = groundTex(T.shoulder[0], T.shoulder[1], { bump: 2.6 });
    const sm = this.std({ map: t.map, normalMap: t.normalMap, roughness: 0.95 });
    const skirtM = this.std({ color: T.skirt, roughness: 0.95, side: THREE.DoubleSide, ...(T.barrier === 'volcano' ? { map: t.map, normalMap: t.normalMap, color: 0xa08a90 } : {}) });
    for (const s of [-1, 1]) {
      const half = (i) => (s < 0 ? -path.halfL(i) : path.halfR(i));
      const sh = this.sweep(path, (i) => { const a = [s * path.w[i], lift, 0], b = [half(i), lift, (Math.abs(half(i)) - path.w[i]) / 6]; return s < 0 ? [b, a] : [a, b]; }, { vTile: 6, skip: (i) => gap(i) || (wood && isWood(i)) });
      if (sh) this.mesh(sh, sm);
      const deep = (i) => (T.barrier === 'city' ? 1.4 : T.barrier === 'volcano' && path.flags.bridge[i] ? 24 : 4);
      const sk = this.sweep(path, (i) => [[half(i), lift, 0], [half(i), -deep(i), deep(i) / 4]], { skip: (i) => gap(i) || (s < 0 ? path.openL : path.openR)[i] === 1 });
      if (sk) this.mesh(sk, skirtM);
    }
    if (T.barrier === 'city' || path.flags.bridge.some(Boolean)) {
      const under = this.sweep(path, (i) => [[path.halfR(i), -1.4, 1], [-path.halfL(i), -1.4, 0]], { skip: (i) => gap(i) || (T.barrier !== 'city' && (T.barrier === 'volcano' || !path.flags.bridge[i])) });
      if (under) this.mesh(under, this.std({ color: T.barrier === 'city' ? 0x22264a : T.skirt, side: THREE.DoubleSide }));
    }
    // Jagged lips where the road is broken by a jump
    if (path.flags.gap.some(Boolean)) {
      for (let i = 0; i < path.count; i++) {
        const j = mod(i + 1, path.count); if (path.flags.gap[i] === path.flags.gap[j]) continue;
        const k = path.flags.gap[i] ? j : i, w = path.halfR(k) + path.halfL(k);
        const m = this.mesh(box(w, 4, 0.5, 0.1), skirtM); path.at(path.s[k], (path.halfR(k) - path.halfL(k)) / 2, -2.05, m.position); m.rotation.y = path.yaw(path.s[k]);
        const st = this.mesh(new THREE.PlaneGeometry(path.w[k] * 2, 0.9), new THREE.MeshStandardMaterial({ map: stripesTex('#ffb347', '#1b1418', 12), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }));
        path.at(path.s[k] + (path.flags.gap[i] ? 0.6 : -0.6), 0, 0.03, st.position); st.rotation.set(-Math.PI / 2, 0, -path.yaw(path.s[k]), 'YXZ'); st.rotation.set(-Math.PI / 2, path.yaw(path.s[k]), 0, 'YXZ');
      }
    }
  }

  buildBridge(path, isWood, mat) {
    const posts = [], beams = [];
    for (let i = 0; i < path.count; i += 5) {
      if (!isWood(i)) continue;
      const yaw = path.yaw(path.s[i]);
      for (const s of [-1, 1]) {
        path.at(path.s[i], s * (path.w[i] + 0.35), 0, V);
        posts.push(part(cyl(0.16, 0.2, 2.1, 10), 0x7a5030, { p: [V.x, V.y + 0.5, V.z], r: [0, yaw, 0] }));
        if (i % 15 === 0) posts.push(part(cyl(0.3, 0.42, 26, 10), 0x5a3a22, { p: [V.x, V.y - 13.4, V.z] }));
      }
      path.at(path.s[i], 0, -0.35, V);
      beams.push(part(box(path.w[i] * 2 + 1.2, 0.35, 0.4, 0.05), 0x6a4528, { p: [V.x, V.y, V.z], r: [0, yaw, 0] }));
    }
    if (!posts.length) return;
    const m = this.std({ vertexColors: true, roughness: 0.85 });
    this.mesh(merge([...posts, ...beams]), m, { cast: true });
    // Rope rails
    const rope = this.std({ color: 0xd9bf8c, roughness: 0.9 });
    for (const s of [-1, 1]) for (const h of [0.75, 1.35]) {
      const g = this.sweep(path, (i) => ringProfile(s * (path.w[i] + 0.35), h - 0.12 * Math.abs(Math.sin((i / 5) * Math.PI)), 0.06, 6), { skip: (i) => !isWood(i) });
      if (g) this.mesh(g, rope, { cast: true });
    }
  }

  buildKerbs(path) {
    const mat = this.std({ map: stripesTex(...this.T.kerb, 2), roughness: 0.6 });
    mat.map = mat.map.clone(); mat.map.rotation = Math.PI / 2; mat.map.needsUpdate = true;
    if (this.T.barrier === 'city') { mat.emissive.set(0xffffff); mat.emissiveMap = mat.map; mat.emissiveIntensity = 0.35; }
    for (const s of [-1, 1]) {
      const amt = new Float32Array(path.count);
      for (let i = 0; i < path.count; i++) amt[i] = path.surf[i] === 'wood' || path.flags.gap[i] ? 0 : smoothstep(0.013, 0.021, Math.abs(path.k[i]));
      const g = this.sweep(path, (i) => {
        const a = amt[i], w = path.w[i], L = (l, h) => [s * (w + l), 0.015 + h * a, 0];
        const p = [L(-0.12, 0), L(0.1, 0.1), L(0.62, 0.13), L(0.85, 0)]; return s < 0 ? p.reverse() : p;
      }, { vTile: 3, skip: (i) => amt[i] < 0.02 });
      if (g) this.mesh(g, mat);
    }
  }

  buildBarriers() {
    const kind = this.T.barrier;
    for (const path of [this.track.main, ...this.track.branches.map((b) => b.path)]) {
      for (const s of [-1, 1]) {
        const open = s < 0 ? path.openL : path.openR;
        const skip = (i) => open[i] || path.surf[i] === 'wood' || path.flags.gap[i];
        const edge = (i) => s * ((s < 0 ? path.halfL(i) : path.halfR(i)) + 0.1);
        const o = (pts) => (i) => { const e = edge(i), p = pts.map(([l, h, u]) => [e + s * l, h, u]); return s < 0 ? p.reverse() : p; };
        if (kind === 'coast') this.barrierCoast(path, o, skip, s, edge);
        else if (kind === 'city') this.barrierCity(path, o, skip, s);
        else if (kind === 'forest') this.barrierForest(path, skip, s, edge);
        else this.barrierVolcano(path, o, skip, s, edge);
      }
    }
  }

  barrierCoast(path, o, skip, s, edge) {
    const wall = (this.mWall ??= this.std({ color: 0xffffff, roughness: 0.7 }));
    const cap = (this.mCap ??= this.std({ map: (() => { const t = stripesTex('#19a7b8', '#ffffff', 2).clone(); t.rotation = Math.PI / 2; t.needsUpdate = true; return t; })(), roughness: 0.55 }));
    const g = this.sweep(path, o([[0, -0.3, 0], [0.04, 0.55, 0.4], [0.34, 0.55, 0.6], [0.4, -0.6, 1]]), { skip, vTile: 6, flat: true });
    if (g) this.mesh(g, wall, { cast: true });
    const c = this.sweep(path, o([[-0.05, 0.5, 0], [-0.05, 0.72, 0], [0.04, 0.8, 0], [0.36, 0.8, 0], [0.45, 0.72, 0], [0.45, 0.5, 0]]), { skip, vTile: 5 });
    if (c) this.mesh(c, cap, { cast: true });
    // Tyre stacks on the outside of the harder corners
    const tyres = []; const geo = merge([0, 1, 2].map((k) => part(torus(0.42, 0.2, 10, 18), k === 1 ? 0xffffff : 0x23252f, { p: [0, 0.2 + k * 0.38, 0], r: [Math.PI / 2, 0, 0] })));
    for (let i = 0; i < path.count; i += 2) if (!skip(i) && path.k[i] * s < -0.023) { path.at(path.s[i], edge(i) - s * 0.75, 0, V); tyres.push(V.clone()); }
    this.instance(geo, this.std({ vertexColors: true, roughness: 0.9 }), tyres);
  }

  barrierCity(path, o, skip, s) {
    const base = (this.mBase ??= this.std({ color: 0x343a66, roughness: 0.4, metalness: 0.5 }));
    const neon = (this.mNeon ??= [0x39e6ff, 0xff4fc3].map((c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.1) })));
    const glass = (this.mGlass ??= new THREE.MeshStandardMaterial({ color: 0x7fb8ff, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false, emissive: 0x2b6cff, emissiveIntensity: 0.25 }));
    const b = this.sweep(path, o([[0, -0.2, 0], [0, 0.45, 0], [0.08, 0.52, 0], [0.4, 0.52, 0], [0.46, 0.45, 0], [0.46, -1.4, 0]]), { skip, flat: true }); if (b) this.mesh(b, base, { cast: true });
    const gl = this.sweep(path, o([[0.2, 0.5, 0], [0.2, 1.45, 1]]), { skip }); if (gl) this.mesh(gl, glass, { receive: false });
    for (const [h, r] of [[1.47, 0.055], [0.3, 0.05]]) {
      const n = this.sweep(path, (i) => ringProfile(s * ((s < 0 ? path.halfL(i) : path.halfR(i)) + (h > 1 ? 0.3 : 0.07)), h, r, 6), { skip }); if (n) this.mesh(n, neon[(s > 0) ^ (h > 1) ? 0 : 1], { receive: false });
    }
  }

  barrierForest(path, skip, s, edge) {
    const bark = (this.mBark ??= this.std({ map: woodTex().map, normalMap: woodTex().normalMap, color: 0xc9a47c, roughness: 0.9 }));
    for (const [h, r] of [[0.42, 0.15], [0.86, 0.13]]) {
      const g = this.sweep(path, (i) => ringProfile(edge(i) + s * 0.15, h + Math.sin(i * 0.9 + h * 9) * 0.02, r, 8), { skip, vTile: 3 }); if (g) this.mesh(g, bark, { cast: true });
    }
    const posts = []; for (let i = 0; i < path.count; i += 4) if (!skip(i)) { path.at(path.s[i], edge(i) + s * 0.15, 0, V); posts.push(V.clone()); }
    this.instance(merge([part(cyl(0.17, 0.2, 1.7, 9), 0x8a6240, { p: [0, 0.35, 0] }), part(cyl(0.13, 0.17, 0.08, 9), 0xe2c491, { p: [0, 1.22, 0] })]), (this.mPost ??= this.std({ vertexColors: true, roughness: 0.9 })), posts);
  }

  barrierVolcano(path, o, skip, s, edge) {
    const steel = (this.mSteel ??= this.std({ color: 0xaab0bd, roughness: 0.38, metalness: 0.85, side: THREE.DoubleSide }));
    const g = this.sweep(path, o([[0, 0.42, 0], [-0.09, 0.52, 0], [0, 0.64, 0], [-0.09, 0.78, 0], [0, 0.9, 0], [0.05, 0.92, 0]]), { skip }); if (g) this.mesh(g, steel, { cast: true });
    const posts = []; for (let i = 0; i < path.count; i += 4) if (!skip(i)) { path.at(path.s[i], edge(i) + s * 0.14, 0, V); posts.push(V.clone()); }
    this.instance(merge([part(new THREE.BoxGeometry(0.18, 1.6, 0.18), 0x5a5f6e, { p: [0, 0.2, 0] }), part(new THREE.BoxGeometry(0.2, 0.14, 0.2), 0xffb347, { p: [0, 1.0, 0] })]), (this.mPost ??= this.std({ vertexColors: true, roughness: 0.6, metalness: 0.4 })), posts);
    // Glowing warning studs where the rail is missing
    const studs = []; const open = s < 0 ? path.openL : path.openR;
    for (let i = 0; i < path.count; i += 5) if (open[i] === 2) { path.at(path.s[i], edge(i) - s * 0.35, 0.08, V); studs.push(V.clone()); }
    this.instance(box(0.35, 0.16, 0.35, 0.06), (this.mStud ??= new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6a1a).multiplyScalar(2.2) })), studs, false);
  }

  instance(geo, mat, points, cast = true, yaws = null) {
    if (!points.length) return null;
    const m = new THREE.InstancedMesh(geo, mat, points.length), M = new THREE.Matrix4();
    points.forEach((p, i) => { M.makeRotationY(yaws ? yaws[i] : i * 1.7); M.setPosition(p); m.setMatrixAt(i, M); });
    m.castShadow = cast; m.receiveShadow = true; m.computeBoundingSphere(); this.group.add(m); return m;
  }

  scrollMat(bg, fg, glow = 1.4) {
    const t = arrowTex(bg, fg).clone(); t.needsUpdate = true;
    const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: glow * 0.5, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    (this.scrolls ??= []).push(t); return m;
  }

  buildRamps() {
    const top = this.scrollMat('#f08a12', '#ffe9b0', 0.5), side = this.std({ map: stripesTex('#e8283c', '#ffffff', 6), roughness: 0.6, side: THREE.DoubleSide });
    for (const r of this.track.ramps) {
      const n = 10, pos = [], uv = [], idx = [], sp = [], suv = [], sid = [];
      for (let k = 0; k <= n; k++) {
        const t = k / n, s = r.s + t * r.len, h = this.track.rampLift(r, t) + 0.02;
        for (const e of [-1, 1]) {
          r.path.at(s, r.lat + (e * r.w) / 2, h, V); pos.push(V.x, V.y, V.z); uv.push(e < 0 ? 0 : Math.max(1, Math.round(r.w / 3.4)), t * 3);
          sp.push(V.x, V.y, V.z); suv.push(t, 1); r.path.at(s, r.lat + (e * r.w) / 2, -0.1, V); sp.push(V.x, V.y, V.z); suv.push(t, 0);
        }
        if (k < n) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); const b = k * 4; for (const o of [0, 2]) sid.push(b + o, b + o + 1, b + o + 4, b + o + 1, b + o + 5, b + o + 4); }
      }
      const e = n * 4; sid.push(e, e + 1, e + 2, e + 1, e + 3, e + 2);
      const mk = (p, u, i) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(i); g.computeVertexNormals(); return g; };
      const tm = mk(pos, uv, idx);
      this.mesh(tm, top, { cast: true }); this.mesh(mk(sp, suv, sid), side, { cast: true });
    }
  }

  buildPads() {
    const mat = this.scrollMat('#1450d8', '#8ff0ff', 2.0), rim = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x5fe4ff).multiplyScalar(1.8) });
    for (const p of this.track.pads) {
      const pos = [], uv = [], idx = [], n = 4;
      for (let k = 0; k <= n; k++) for (const e of [-1, 1]) { p.path.at(p.s + (k / n) * p.len, p.lat + (e * p.w) / 2, 0.035, V); pos.push(V.x, V.y, V.z); uv.push(e < 0 ? 0 : 1, (k / n) * 2.4); }
      for (let k = 0; k < n; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      this.mesh(g, mat);
      for (const e of [-1, 1]) {
        const pts = [0, 0.5, 1].map((t) => p.path.at(p.s + t * p.len, p.lat + (e * (p.w + 0.2)) / 2, 0.08));
        this.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 6, 0.07, 6), rim, { receive: false });
      }
    }
  }

  buildStart() {
    const p = this.track.main, i = 0, w = p.w[i], yaw = p.yaw(0), g = new THREE.Group(), theme = this.track.def.theme;
    p.at(0, 0, 0, g.position); g.rotation.y = yaw;
    const line = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, 2.4), this.std({ map: (() => { const t = checkerTex(8).clone(); t.repeat.set(Math.round(w / 1.2), 1.0 * 0.5); t.needsUpdate = true; return t; })(), roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    line.rotation.x = -Math.PI / 2; line.position.y = 0.03; line.receiveShadow = true; g.add(line);
    const W = Math.max(p.halfL(i), p.halfR(i)) + 1.2, col = { coast: 0x19a7b8, city: 0x3a2fa8, forest: 0x7a4f2c, volcano: 0x54464c }[theme];
    const parts = [];
    for (const s of [-1, 1]) {
      parts.push(part(box(1.1, 8.6, 1.1, 0.22), col, { p: [s * W, 3.6, 0] }), part(box(1.5, 0.7, 1.5, 0.15), 0xffffff, { p: [s * W, 0.35, 0] }), part(box(1.35, 0.4, 1.35, 0.12), 0xffd23f, { p: [s * W, 7.4, 0] }));
      for (let k = 0; k < 4; k++) parts.push(part(box(1.16, 0.5, 1.16, 0.05), k % 2 ? 0xffffff : 0xe8283c, { p: [s * W, 1.6 + k * 0.5, 0] }));
    }
    parts.push(part(box(W * 2 + 1.4, 2.3, 0.9, 0.3), col, { p: [0, 7.6, 0] }), part(box(W * 2 + 1.7, 0.28, 1.1, 0.1), 0xffd23f, { p: [0, 8.85, 0] }), part(box(W * 2 + 1.7, 0.28, 1.1, 0.1), 0xffd23f, { p: [0, 6.4, 0] }));
    const arch = new THREE.Mesh(merge(parts), this.std({ vertexColors: true, roughness: 0.45, metalness: 0.1 })); arch.castShadow = true; g.add(arch);
    // Banner reads from both sides
    const [c, x] = canvas(2048, 200); x.fillStyle = '#1f2747'; x.fillRect(0, 0, 2048, 200);
    for (let k = 0; k < 6; k++) for (let j = 0; j < 4; j++) { x.fillStyle = (k + j) % 2 ? '#fff' : '#1f2747'; x.fillRect(k * 50, j * 50, 50, 50); x.fillRect(1748 + k * 50, j * 50, 50, 50); }
    x.font = '118px "Dela Gothic One", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText(this.track.def.name, 1024, 106, 1380);
    const bm = new THREE.MeshStandardMaterial({ map: texOf(c, { repeat: false }), roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.25 }); bm.emissiveMap = bm.map;
    for (const s of [0, Math.PI]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(W * 2 - 2, 1.75), bm); b.position.set(0, 7.62, s ? -0.47 : 0.47); b.rotation.y = s; g.add(b); }
    // Countdown lamps facing the grid
    this.lamps = [];
    for (let k = 0; k < 3; k++) {
      const m = new THREE.MeshStandardMaterial({ color: 0x331016, emissive: 0x000000, roughness: 0.3 }), l = new THREE.Mesh(new THREE.SphereGeometry(0.52, 20, 14), m);
      l.position.set((k - 1) * 1.6, 5.62, -0.25); l.scale.z = 0.6; g.add(l); this.lamps.push(m);
    }
    const hold = new THREE.Mesh(box(5.4, 1.45, 0.7, 0.3), this.std({ color: 0x1f2233, roughness: 0.4 })); hold.position.set(0, 5.62, 0.1); hold.castShadow = true; g.add(hold);
    g.updateMatrixWorld(true); this.group.add(g);

    // Painted grid boxes
    const [gc, gx] = canvas(256); gx.clearRect(0, 0, 256, 256); gx.strokeStyle = '#fff'; gx.lineWidth = 18; gx.beginPath(); gx.moveTo(20, 170); gx.lineTo(20, 20); gx.lineTo(236, 20); gx.lineTo(236, 170); gx.stroke();
    const gm = new THREE.MeshStandardMaterial({ map: texOf(gc, { repeat: false }), transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    for (let k = 0; k < 8; k++) {
      const s = this.track.gridSlot(k), m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.2), gm);
      p.at(s.s + 0.4, s.lat, 0.03, m.position); m.rotation.set(-Math.PI / 2, 0, 0); m.rotation.order = 'YXZ'; m.rotation.y = s.yaw + Math.PI; m.receiveShadow = true; this.group.add(m);
    }
  }

  setLamps(n, go = false) {
    this.lamps.forEach((m, k) => { const on = go || k < n; m.emissive.set(on ? (go ? 0x2dff6a : 0xff2436) : 0); m.emissiveIntensity = 2.6; m.color.set(go ? 0x0c3b1c : 0x331016); });
  }

  /** Chevron boards on the outside of tight corners plus sponsor boards on straights. */
  buildCornerSigns(path) {
    const theme = this.track.def.theme, rail = { coast: 0.8, city: 1.5, forest: 1.0, volcano: 0.95 }[theme];
    const sign = { coast: ['#e8283c', '#ffffff'], city: ['#1a1040', '#ff4fc3'], forest: ['#6b4526', '#ffe2a0'], volcano: ['#241a1e', '#ff8a2c'] }[theme];
    const make = (flip) => { const t = chevronTex(...sign).clone(); t.needsUpdate = true; t.repeat.set(flip ? -0.5 : 0.5, 1); return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: theme === 'city' ? 1.0 : theme === 'volcano' ? 0.5 : 0.12, roughness: 0.6 }); };
    const mats = [make(false), make(true)], back = this.std({ color: 0x3a4060, roughness: 0.7 }), frames = [];
    let last = -99;
    for (let i = 0; i < path.count; i += 3) {
      const k = path.k[i], s = k > 0 ? -1 : 1; // outside of the corner
      if (Math.abs(k) < 0.026 || i - last < 9) continue;
      const open = s < 0 ? path.openL : path.openR; if (open[i] || path.surf[i] === 'wood') continue;
      last = i;
      const e = s * ((s < 0 ? path.halfL(i) : path.halfR(i)) + 0.75);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.1), mats[s < 0 ? 0 : 1]);
      path.at(path.s[i], e, rail + 0.85, m.position);
      // face oncoming traffic, half turned toward the road
      m.rotation.y = path.yaw(path.s[i]) + Math.PI + s * -0.75; m.castShadow = true; this.group.add(m);
      const n = new THREE.Vector3(Math.sin(m.rotation.y), 0, Math.cos(m.rotation.y));
      frames.push(part(box(3.6, 1.3, 0.12, 0.05), 0x3a4060, { p: [m.position.x - n.x * 0.08, m.position.y, m.position.z - n.z * 0.08], r: [0, m.rotation.y, 0] }),
        part(cyl(0.09, 0.09, rail + 1.6, 8), 0x8b91a8, { p: [m.position.x - n.x * 0.12, m.position.y - (rail + 1.6) / 2, m.position.z - n.z * 0.12] }));
    }
    if (frames.length) this.mesh(merge(frames), this.std({ vertexColors: true, roughness: 0.6 }), { cast: true });
    back.dispose();
    // Sponsor boards
    let ad = 0; const W = 7.5, H = 2.8, legs = [];
    const adMats = [];
    for (let i = 20; i < path.count; i += 1) {
      if (i % 46 !== 0 || Math.abs(path.k[i]) > 0.02 || path.flags.bridge[i]) continue;
      const s = ad % 2 ? 1 : -1, open = s < 0 ? path.openL : path.openR; ad++;
      if (open[i] || this.track.branches.some((b) => { const q = b.path.project(path.px[i], path.py[i], path.pz[i]); return q.dist2 < 900; })) continue;
      const neon = theme === 'city', id = (ad * 3 + this.track.def.seed) % 8;
      const mat = (adMats[id] ??= new THREE.MeshStandardMaterial({ map: adTex(id, neon), emissiveMap: adTex(id, neon), emissive: 0xffffff, emissiveIntensity: neon ? 1.1 : theme === 'volcano' ? 0.35 : 0.1, roughness: 0.55 }));
      const e = s * ((s < 0 ? path.halfL(i) : path.halfR(i)) + 2.6), m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat);
      path.at(path.s[i], e, rail + 2.5, m.position); m.rotation.y = path.yaw(path.s[i]) + Math.PI - s * 0.55; m.castShadow = true; this.group.add(m);
      const n = new THREE.Vector3(Math.sin(m.rotation.y), 0, Math.cos(m.rotation.y)), q = m.position;
      legs.push(part(box(W + 0.3, H + 0.3, 0.2, 0.08), neon ? 0x2a2f5c : 0xf4f4f0, { p: [q.x - n.x * 0.13, q.y, q.z - n.z * 0.13], r: [0, m.rotation.y, 0] }));
      for (const x of [-2.4, 2.4]) legs.push(part(cyl(0.14, 0.14, 7, 8), 0x6b7088, { p: [q.x - n.x * 0.2 + n.z * x, q.y - 4, q.z - n.z * 0.2 - n.x * x] }));
    }
    if (legs.length) this.mesh(merge(legs), this.std({ vertexColors: true, roughness: 0.6 }), { cast: true });
  }

  update(dt) { this.time.value += dt; for (const t of this.scrolls) t.offset.y = -(this.time.value * 1.6) % 1; }
  dispose() { const s = new Set(); this.group.traverse((o) => { o.geometry?.dispose(); if (o.material) s.add(o.material); if (o.isInstancedMesh) o.dispose(); }); s.forEach((m) => m.dispose()); }
}

/** Closed ring in the (lateral, lift) plane, for tubes swept along the road. */
function ringProfile(lat, lift, r, n) {
  const out = [];
  for (let k = 0; k <= n; k++) { const a = -(k / n) * Math.PI * 2; out.push([lat + Math.cos(a) * r, lift + Math.sin(a) * r, k / n]); }
  return out;
}
