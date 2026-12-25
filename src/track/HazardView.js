import * as THREE from 'three';
import { blob, box, cone, cyl, lathe, merge, mirrorX, part, sphere, torus, tube } from '../fx/GeoKit.js';
import { Noise2D } from '../core/MathUtils.js';
import { stripesTex, woodTex } from '../fx/Textures.js';

const vmat = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, ...o });
const glow = (c, k = 2.4) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
const FALL = 1.35;

/** Animated models for crabs, sweeper bots, logs, gates, meteors, vents and mushrooms. */
export class HazardView {
  constructor(race, scene, fx) {
    this.race = race; this.fx = fx; this.group = new THREE.Group(); scene.add(this.group); this.t = 0; this.noise = new Noise2D(9);
    this.items = race.hazards.list.map((h) => { const v = this[h.type](h); v.h = h; this.group.add(v.o); v.o.traverse((m) => { if (m.isMesh && !m.material.transparent && m.material.isMeshStandardMaterial) { m.castShadow = true; m.receiveShadow = true; } }); return v; });
    for (const s of race.track.solids) this.solid(s);
  }
  yaw(h) { return h.path.yaw(h.s); }

  crab(h) {
    const o = new THREE.Group(), body = new THREE.Group(), R = 0xf0452e, D = 0xb82a1c; o.add(body);
    body.add(new THREE.Mesh(merge([part(sphere(1, 28, 18), R, { p: [0, 0.75, 0], s: [1.05, 0.55, 0.78] }), part(sphere(1, 24, 14), 0xffc9a0, { p: [0, 0.6, 0.06], s: [0.95, 0.42, 0.76] }), ...mirrorX((s) => part(cyl(0.05, 0.06, 0.45, 8), R, { p: [s * 0.32, 1.35, 0.42] })), ...mirrorX((s) => part(sphere(0.17, 16, 12), 0xffffff, { p: [s * 0.32, 1.62, 0.44] })), ...mirrorX((s) => part(sphere(0.085, 12, 10), 0x15121c, { p: [s * 0.32, 1.63, 0.58] })), part(tube([[-0.25, 0.66, 0.79], [0, 0.56, 0.85], [0.25, 0.66, 0.79]], 0.03, 10, 6), D)]), vmat({ roughness: 0.35 })));
    const claw = merge([part(tube([[0, 0, 0], [0.3, 0.12, 0.25], [0.42, 0.42, 0.42]], 0.11, 10, 8), R), part(sphere(0.3, 18, 14), R, { p: [0.46, 0.66, 0.48], s: [0.9, 1.1, 0.7] }), part(cone(0.14, 0.46, 10), D, { p: [0.34, 1.02, 0.5], r: [0, 0, 0.3] }), part(cone(0.13, 0.4, 10), D, { p: [0.62, 0.98, 0.5], r: [0, 0, -0.4] })]);
    const claws = mirrorX((s) => { const c = new THREE.Mesh(claw, vmat({ roughness: 0.35 })); c.position.set(s * 0.85, 0.72, 0.3); c.scale.x = s; body.add(c); return c; });
    const leg = part(tube([[0, 0, 0], [0.45, 0.22, 0], [0.8, -0.55, 0]], 0.07, 10, 6), D), legs = []; for (const s of [1, -1]) for (const z of [-0.4, 0, 0.35]) { const l = new THREE.Mesh(leg, vmat()); l.position.set(s * 0.8, 0.58, z); l.scale.x = s; body.add(l); legs.push(l); }
    o.scale.setScalar(1.25);
    return { o, up: (t) => { o.position.copy(h.pos); o.rotation.y = this.yaw(h) + Math.PI; const m = Math.min(1, Math.abs(h.vLat) / 3); body.position.y = Math.abs(Math.sin(t * 14)) * 0.12 * m; body.rotation.z = Math.sin(t * 14) * 0.08 * m; legs.forEach((l, i) => { l.rotation.z = Math.sin(t * 20 + i * 2.1) * 0.35 * m; }); claws.forEach((c, i) => { c.rotation.z = Math.sin(t * 3 + i * 3) * 0.2 * (i ? -1 : 1); }); o.visible = !h.kicked; } };
  }
  bot(h) {
    const o = new THREE.Group(), body = new THREE.Mesh(merge([part(lathe([[0, 0.1], [1.0, 0.12], [1.15, 0.35], [1.05, 0.75], [0.6, 1.15], [0, 1.2]], 32), 0xffc31f), part(torus(1.12, 0.09, 10, 36), 0x23252f, { p: [0, 0.38, 0], r: [1.57, 0, 0] }), part(cyl(0.34, 0.42, 0.22, 20), 0x2a2f5c, { p: [0, 1.24, 0] })]), vmat({ metalness: 0.35, roughness: 0.3 }));
    const eye = new THREE.Mesh(box(0.95, 0.16, 0.12, 0.05), glow(0xff2a55, 3)); eye.position.set(0, 0.72, 1.0); const lamp = new THREE.Mesh(sphere(0.24, 16, 12), glow(0xff8a1f, 3)); lamp.position.y = 1.45; const under = new THREE.Mesh(new THREE.RingGeometry(0.5, 1.25, 30).rotateX(-1.57), glow(0x39e6ff, 1.6)); under.position.y = 0.08;
    o.add(body, eye, lamp, under); return { o, up: (t) => { o.position.copy(h.pos); o.position.y += 0.2 + Math.sin(t * 4) * 0.06; o.rotation.y = this.yaw(h) + Math.PI + Math.sin(t * 1.5) * 0.4; body.rotation.y = t * 3; lamp.scale.setScalar(0.8 + 0.35 * Math.abs(Math.sin(t * 7))); o.visible = !h.kicked; } };
  }
  log(h) {
    const w = woodTex(), o = new THREE.Group(), g = new THREE.Group(), m = new THREE.Mesh(cyl(0.72, 0.78, 3.4, 26).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ map: w.map, normalMap: w.normalMap, color: 0xb98a62, roughness: 0.9 })), ends = new THREE.Mesh(merge([1, -1].flatMap((s) => [part(cyl(0.7, 0.7, 0.05, 26), 0xe3bf8a, { p: [0, 0, s * 1.72], r: [1.57, 0, 0] }), part(torus(0.45, 0.03, 6, 24), 0xa87745, { p: [0, 0, s * 1.75] }), part(torus(0.22, 0.03, 6, 20), 0xa87745, { p: [0, 0, s * 1.75] })]).concat([part(cyl(0.12, 0.16, 0.5, 8), 0x7a5030, { p: [0.75, 0.2, 0.6], r: [0, 0, -1.2] }), part(cyl(0.1, 0.14, 0.4, 8), 0x7a5030, { p: [-0.6, 0.55, -0.7], r: [0, 0, 0.8] })])), vmat({ roughness: 0.9 }));
    g.add(m, ends); o.add(g); return { o, up: () => { o.position.copy(h.pos); o.position.y += 0.75; o.rotation.y = this.yaw(h); g.rotation.z = h.lat / 0.75; o.visible = !h.kicked; } };
  }
  gate(h) {
    const o = new THREE.Group(), W = h.w; h.path.at(h.s, 0, 0, o.position); o.rotation.y = this.yaw(h);
    o.add(new THREE.Mesh(merge([-W, 0, W].map((x) => part(box(0.5, 3.3, 0.5, 0.12), 0x343a6c, { p: [x, 1.5, 0] })).concat([-W, 0, W].map((x) => part(box(0.62, 0.3, 0.62, 0.08), 0xffc31f, { p: [x, 3.1, 0] })))), vmat({ metalness: 0.4 })));
    const beams = [1, -1].map((s) => { const g = new THREE.Group(), m = glow(0xff2a55, 3); for (const y of [0.55, 1.2, 1.85, 2.5]) { const b = new THREE.Mesh(cyl(0.055, 0.055, W - 0.5, 8).rotateZ(1.57), m); b.position.y = y; g.add(b); } const f = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.5, 2.5), new THREE.MeshBasicMaterial({ color: 0xff2a55, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })); f.position.y = 1.5; g.add(f); g.position.x = (-s * W) / 2; o.add(g); return g; });
    const lights = [1, -1].map((s) => { const m = new THREE.MeshBasicMaterial(), l = new THREE.Mesh(box(W - 1.4, 0.55, 0.16, 0.1), m); l.position.set((-s * W) / 2, 3.75, 0); o.add(l); return m; });
    // model +X is the driver's left when facing +Z, and lateral + is right
    return { o, up: (t) => { [1, -1].forEach((s, i) => { const act = h.side === s; beams[i].visible = act && (h.on || Math.sin(t * 50) > 0.6); lights[i].color.set(act ? 0xff2a3c : 0x2dff8a).multiplyScalar(act && h.warn ? (Math.sin(t * 24) > 0 ? 3 : 0.4) : 2); }); } };
  }
  meteor(h) {
    const o = new THREE.Group(), rock = new THREE.Mesh(blob(1.35, 2, 0.7, this.noise, 7), new THREE.MeshStandardMaterial({ color: 0x3a2a2c, emissive: 0xff4a10, emissiveIntensity: 0.6, roughness: 0.9 })), sh = new THREE.Mesh(new THREE.CircleGeometry(1, 32).rotateX(-1.57), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })), ring = new THREE.Mesh(new THREE.RingGeometry(2.7, 3.2, 40).rotateX(-1.57), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff5a1e).multiplyScalar(2), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7 }));
    o.add(rock, sh, ring);
    return { o, up: (t) => {
      o.position.copy(h.pos); o.quaternion.setFromUnitVectors(Y, h.path.normal(h.s, N)); const f = Math.min(1, h.t / FALL); o.visible = h.phase !== 'gone'; sh.position.y = 0.05; ring.position.y = 0.06;
      if (h.phase === 'fall') { rock.position.set((1 - f) * 16, (1 - f * f) * 62 + 0.9, 0); rock.rotation.set(t * 5, t * 3, 0); sh.visible = ring.visible = true; sh.scale.setScalar(0.4 + f * 2); sh.material.opacity = 0.15 + f * 0.5; ring.material.opacity = 0.35 + 0.6 * Math.abs(Math.sin(h.t * (6 + f * 12))); ring.scale.setScalar(1.25 - f * 0.25);
        V.copy(rock.position).applyQuaternion(o.quaternion).add(o.position); this.fx.glow.spawn({ x: V.x, y: V.y, z: V.z, vy: 6, life: 0.5, size: 2.2, grow: -2, r: 2.2, g: 0.7, b: 0.15, cell: 7 }); if (Math.random() < 0.5) this.fx.solid.spawn({ x: V.x, y: V.y + 1, z: V.z, vy: 4, life: 1, size: 1.4, grow: 2, r: 0.14, g: 0.1, b: 0.11, a: 0.6, cell: 1 }); }
      else { sh.visible = ring.visible = false; const q = (h.t - FALL) / 1.3; rock.position.set(0, 0.7 - Math.max(0, q - 0.75) * 7, 0); rock.material.emissiveIntensity = 1.4 * (1 - q); }
    } };
  }
  geyser(h) {
    const o = new THREE.Group(); h.path.at(h.s, h.lat, 0, o.position); o.quaternion.setFromUnitVectors(Y, h.path.normal(h.s, N));
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(1.3, 24).rotateX(-1.57), glow(0xff5a14, 1.4)); mouth.position.y = 0.06; const rim = new THREE.Mesh(torus(1.35, 0.26, 8, 20).rotateX(1.57), new THREE.MeshStandardMaterial({ color: 0x3a2a2c, roughness: 0.95 })); o.add(mouth, rim);
    const warn = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.5, 36).rotateX(-1.57), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff7a1e).multiplyScalar(2), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6 })); warn.position.y = 0.06; o.add(warn);
    return { o, up: (t) => { const e = h.phase === 'erupt', w = h.phase === 'warn'; warn.visible = e || w; warn.material.opacity = 0.4 + 0.6 * Math.abs(Math.sin(t * 14)); mouth.material.color.set(0xff5a14).multiplyScalar(e ? 3.5 : w ? 2 + Math.sin(t * 30) : 1.1); const P = o.position;
      if (e) for (let i = 0; i < 4; i++) this.fx.glow.spawn({ x: P.x + (Math.random() - 0.5) * 1.4, y: P.y + 0.3, z: P.z + (Math.random() - 0.5) * 1.4, vx: (Math.random() - 0.5) * 4, vy: 13 + Math.random() * 9, vz: (Math.random() - 0.5) * 4, grav: 20, life: 0.95, size: 1.3, grow: -0.7, r: 2.4, g: 0.6 + Math.random() * 0.5, b: 0.1, cell: 7 });
      else if (w && Math.random() < 0.5) this.fx.solid.spawn({ x: P.x, y: P.y + 0.3, z: P.z, vy: 3, vx: (Math.random() - 0.5) * 2, vz: (Math.random() - 0.5) * 2, life: 0.9, size: 0.7, grow: 1.4, r: 0.4, g: 0.33, b: 0.36, a: 0.5, cell: 1 }); } };
  }
  mushroom(h) {
    const o = new THREE.Group(), cap = new THREE.Group(); o.position.copy(h.pos); const cm = new THREE.MeshStandardMaterial({ color: 0xff4f8b, emissive: 0xff2f7a, emissiveIntensity: 0.35, roughness: 0.3 });
    cap.add(new THREE.Mesh(lathe([[0, 0.95], [0.9, 0.85], [1.65, 0.45], [1.95, 0], [1.6, -0.12], [0.4, 0.05], [0, 0.05]], 36), cm), new THREE.Mesh(merge(Array.from({ length: 11 }, (_, i) => { const a = i * 2.4, q = 0.15 + (i / 11) * 1.45; return part(sphere(0.2 + (i % 3) * 0.05, 14, 10), 0xffffff, { p: [Math.cos(a) * q, 0.93 - q * q * 0.23, Math.sin(a) * q], s: [1, 0.35, 1] }); })), vmat({ emissive: 0xffffff, emissiveIntensity: 0.25 })));
    o.add(new THREE.Mesh(lathe([[0.95, -0.3], [0.72, 0.15], [0.68, 0.6]], 24), vmat({ vertexColors: false, color: 0xf6ecd8 })), cap); cap.position.y = 0.55;
    return { o, up: (t) => { const q = h.squash, b = Math.sin(q * 18) * q * 0.35; cap.scale.set(1 + b, 1 - b * 1.2 + Math.sin(t * 2.5 + h.s) * 0.03, 1 + b); } };
  }
  solid(s) {
    const y = this.race.track.main.yaw(s.s); let m;
    if (s.type === 'crate') { m = new THREE.Mesh(box(1.8, 1.8, 1.8, 0.08), new THREE.MeshStandardMaterial({ map: woodTex().map, normalMap: woodTex().normalMap, roughness: 0.8 })); m.position.y = 0.9; const b = new THREE.Mesh(box(1.86, 0.3, 1.86, 0.05), new THREE.MeshStandardMaterial({ map: stripesTex('#19a7b8', '#ffffff', 4), roughness: 0.7 })); m.add(b); }
    else if (s.type === 'stump') { m = new THREE.Mesh(merge([part(lathe([[1.55, -0.3], [1.1, 0.1], [0.98, 1.2], [0.94, 1.3], [0, 1.32]], 20), 0x7a5030), part(cyl(0.86, 0.86, 0.04, 22), 0xe3bf8a, { p: [0, 1.33, 0] }), part(torus(0.5, 0.03, 6, 24), 0xa87745, { p: [0, 1.36, 0], r: [1.57, 0, 0] })]), vmat({ roughness: 0.9 })); }
    else { m = new THREE.Mesh(blob(1.45, 2, 0.7, this.noise, s.s), new THREE.MeshStandardMaterial({ color: this.race.trackDef.theme === 'volcano' ? 0x5a4a50 : 0x87907a, roughness: 0.95 })); m.position.y = 0.4; }
    m.castShadow = m.receiveShadow = true; const g = new THREE.Group(); g.position.copy(s.pos); g.rotation.y = y; g.add(m); this.group.add(g);
  }
  update(dt) { this.t += dt; for (const v of this.items) v.up(this.t, dt); }
  dispose() { const s = new Set(); this.group.traverse((o) => { o.geometry?.dispose(); if (o.material) s.add(o.material); }); s.forEach((m) => m.dispose()); this.group.removeFromParent(); }
}
const V = new THREE.Vector3(), N = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
