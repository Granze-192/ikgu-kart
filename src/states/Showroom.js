import * as THREE from 'three';
import { box, cone, cyl, lathe, merge, part, torus } from '../fx/GeoKit.js';
import { ParticlePool } from '../fx/Particles.js';
import { Sky } from '../fx/Sky.js';
import { checkerTex, groundTex, stripesTex } from '../fx/Textures.js';
import { damp } from '../core/MathUtils.js';
import { driverById, kartById } from '../data/roster.js';
import { KartModel } from '../vehicle/KartModel.js';

const VIEWS = { home: { p: [-0.6, 1.95, 7.2], l: [-1.55, 0.78, 0], fov: 38 }, garage: { p: [0.1, 2.1, 9.6], l: [-0.12, 0.75, 0], fov: 36 }, away: { p: [0, 3.4, 11], l: [0, 1.4, 0], fov: 44 }, podium: { p: [0, 3.0, 11.2], l: [0, 1.7, 0], fov: 40 } };
const rnd = (a, b) => a + Math.random() * (b - a);

/** Paddock scene behind the menus; also hosts the podium ceremony. */
export class Showroom {
  constructor(engine) {
    this.engine = engine; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(38, engine.aspect, 0.1, 900); this.sky = new Sky('garage'); this.sky.apply(this.scene, engine.renderer, { shadows: engine.quality.shadows }); if (this.sky.sun.shadow) { const c = this.sky.sun.shadow.camera; c.left = c.bottom = -14; c.right = c.top = 14; c.updateProjectionMatrix(); this.sky.texel = 28 / 2048; }
    const S = this.scene, std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.75, ...o }), add = (g, m, x = 0, y = 0, z = 0, cast = true) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.castShadow = cast; q.receiveShadow = true; S.add(q); return q; };
    const t = groundTex('paddock', [[0, 0x5a6075], [0.5, 0x6b7288], [1, 0x7e859c]], { bump: 1.6 }); const map = t.map.clone(), nm = t.normalMap.clone(); map.repeat.set(70, 70); nm.repeat.set(70, 70); map.needsUpdate = nm.needsUpdate = true; add(new THREE.CircleGeometry(90, 64).rotateX(-Math.PI / 2), std({ map, normalMap: nm, roughness: 0.8 }), 0, 0, 0, false); const gr = groundTex('padgrass', [[0, 0x4f9a3a], [0.5, 0x6cb84a], [1, 0x8fd05c]]); const gm = gr.map.clone(); gm.repeat.set(60, 60); gm.needsUpdate = true; add(new THREE.RingGeometry(26, 420, 64).rotateX(-Math.PI / 2), std({ map: gm, roughness: 1 }), 0, 0.02, 0, false);
    this.table = new THREE.Group(); S.add(this.table); const disc = new THREE.Mesh(cyl(2.35, 2.35, 0.2, 64), std({ color: 0xdfe5f2, roughness: 0.4 })); disc.position.y = 0.1; const ringT = stripesTex('#e8283c', '#ffffff', 2).clone(); ringT.repeat.set(18, 1); ringT.needsUpdate = true; const ring = new THREE.Mesh(cyl(2.5, 2.62, 0.17, 64, true), std({ map: ringT, roughness: 0.5 })); ring.position.y = 0.085; const lip = new THREE.Mesh(new THREE.RingGeometry(2.34, 2.5, 64).rotateX(-Math.PI / 2), std({ map: ringT, roughness: 0.5 })); lip.position.y = 0.171; for (const m of [disc, ring, lip]) { m.receiveShadow = true; m.castShadow = m === disc; this.table.add(m); }
    const tyre = merge([0, 1, 2, 3].map((k) => part(torus(0.42, 0.2, 10, 20), k % 2 ? 0xffffff : 0x23252f, { p: [0, 0.2 + k * 0.38, 0], r: [Math.PI / 2, 0, 0] }))), vm = std({ vertexColors: true }); const T = new THREE.InstancedMesh(tyre, vm, 46), M = new THREE.Matrix4(); let n = 0; for (let i = 0; i < 46; i++) { const a = -2.7 + (i / 45) * 2.25; M.makeTranslation(Math.cos(a) * 14, 0, Math.sin(a) * 11.5); T.setMatrixAt(n++, M); } T.castShadow = T.receiveShadow = true; S.add(T);
    const conem = merge([part(cone(0.24, 0.75, 20), 0xff7a1f, { p: [0, 0.4, 0] }), part(cyl(0.135, 0.175, 0.15, 20), 0xffffff, { p: [0, 0.42, 0] }), part(box(0.62, 0.06, 0.62, 0.03), 0xff7a1f, { p: [0, 0.03, 0] })]); for (const [x, z] of [[3.6, -1.4], [4.3, 0.4], [-3.5, -2.2], [-4.3, -0.9]]) add(conem, vm, x, 0, z);
    const tent = merge([part(cone(3.6, 2, 4), 0xffffff, { p: [0, 4, 0], r: [0, 0.785, 0] }), ...[-2.4, 2.4].flatMap((x) => [-2.4, 2.4].map((z) => part(cyl(0.07, 0.07, 3.1, 8), 0xd5dbe8, { p: [x, 1.5, z] }))), part(box(5.1, 0.55, 5.1, 0.05), 0xffffff, { p: [0, 2.9, 0] })]); [[-15, -19, 0xe8283c], [-7, -23, 0xffc31f], [2, -24, 0x2b6cff], [11, -22, 0x2f9e44], [19, -17, 0xff5fa2]].forEach(([x, z, c]) => add(tent, std({ vertexColors: true, color: c, roughness: 0.8 }), x, 0, z));
    const hill = new THREE.SphereGeometry(1, 32, 16); [[-90, -190, 80, 19], [50, -230, 120, 26], [170, -160, 90, 20], [-210, -110, 90, 22]].forEach(([x, z, r, hh]) => { const m = add(hill, std({ color: 0x5cae48, roughness: 1 }), x, -4, z, false); m.scale.set(r, hh, r * 0.7); });
    const balloon = lathe([[0.6, 0], [1.7, 1.5], [3.4, 4], [4.1, 6.6], [3.5, 9], [1.9, 10.6], [0, 11.2]], 28); this.balloons = [['#e8283c', '#ffc31f', -24, 17, -60], ['#1c78e6', '#ffffff', 26, 22, -72], ['#8b4dff', '#ff9a1f', 6, 30, -95]].map(([a, b, x, y, z]) => { const g = new THREE.Group(); g.add(new THREE.Mesh(balloon, std({ map: stripesTex(a, b, 12) })), new THREE.Mesh(box(1.5, 1.1, 1.5, 0.2).translate(0, -2.3, 0), std({ color: 0x9a6a3a }))); g.position.set(x, y, z); g.y0 = y; S.add(g); return g; });
    this.fx = new ParticlePool(700, false); S.add(this.fx.mesh); this.time = 0; this.p = new THREE.Vector3(...VIEWS.home.p); this.l = new THREE.Vector3(...VIEWS.home.l); this.view = 'home'; this.models = []; this.spin = 0.55; this.drop = 0;
  }
  setView(v) { this.view = v; }
  show(driver, kart) {
    const key = driver + kart; if (this.key === key) return; this.key = key; this.clear(); const m = new KartModel(driverById(driver), kartById(kart), { number: 1, castShadow: this.engine.quality.shadows > 0 }); m.root.position.y = 0.2; this.table.add(m.root); this.models = [m]; this.drop = 1;
  }
  clear() { for (const m of this.models) { m.root.removeFromParent(); m.dispose(); } this.models = []; }
  podium(top, playerPlace) {
    this.key = null; this.clear(); this.table.visible = false; this.view = 'podium'; const g = (this.pod = new THREE.Group()); this.scene.add(g); const H = [1.5, 1.0, 0.65], X = [0, -3.1, 3.1], C = ['#ffc31f', '#dfe6f5', '#ff9a5c'];
    top.slice(0, 3).forEach((e, i) => { const b = new THREE.Mesh(box(2.95, H[i], 2.9, 0.1), new THREE.MeshStandardMaterial({ color: C[i], roughness: 0.4, metalness: 0.15 })); b.position.set(X[i], H[i] / 2, -0.4); b.castShadow = b.receiveShadow = true; const c = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 0.3), new THREE.MeshStandardMaterial({ map: checkerTex(8), roughness: 0.6 })); c.position.set(X[i], H[i] - 0.22, 1.06); g.add(b, c); const m = new KartModel(e.driver, e.kart, { number: i + 1 }); m.root.position.set(X[i], H[i], -0.4); m.root.rotation.y = [0.35, 0.65, -0.65][i]; m.win = true; g.add(m.root); this.models.push(m); });
    if (playerPlace <= 3) { const col = [0xffc31f, 0xd8dfec, 0xe08a4a][playerPlace - 1], cup = new THREE.Mesh(merge([part(lathe([[0, 0], [0.5, 0], [0.5, 0.12], [0.16, 0.25], [0.12, 0.6], [0.42, 0.85], [0.56, 1.45], [0.5, 1.45], [0.36, 0.95], [0, 0.8]], 36), 0xffffff), ...[1, -1].map((s) => part(torus(0.27, 0.05, 8, 20, 3.4), 0xffffff, { p: [s * 0.52, 1.14, 0], r: [0, 0, s > 0 ? -1.7 : 1.45] }))]), new THREE.MeshStandardMaterial({ color: col, metalness: 1, roughness: 0.16 })); cup.castShadow = true; g.add(cup); this.cup = cup; }
    this.party = true;
  }
  endPodium() { this.clear(); this.pod?.removeFromParent(); this.pod = null; this.cup = null; this.party = false; this.table.visible = true; this.view = 'home'; }
  update(dt) {
    this.time += dt; this.sky.update(dt); const v = VIEWS[this.view], k = 1 - Math.exp(-4.2 * dt), narrow = Math.max(1, 1.55 / this.engine.aspect); T.set(...v.p).multiplyScalar(narrow); this.p.lerp(T, k); this.l.lerp(T.set(...v.l), k); this.cam.position.copy(this.p); this.cam.lookAt(this.l); this.cam.fov = damp(this.cam.fov, v.fov, 4, dt); this.cam.aspect = this.engine.aspect; this.cam.updateProjectionMatrix();
    if (!this.pod) { this.spin += dt * 0.32; this.table.rotation.y = this.spin; } this.drop = Math.max(0, this.drop - dt * 3.2); this.models.forEach((m, i) => { if (!this.pod) m.root.position.y = 0.2 + Math.max(0, this.drop) ** 2 * 1.2; m.pose({ steer: this.pod ? 0 : Math.sin(this.time * 0.9) * 0.6, speed: 0, win: this.pod ? true : false, heave: this.drop ? -this.drop * 0.02 : Math.sin(this.time * 2 + i) * 0.003 }, dt); });
    if (this.cup) { this.cup.position.set(0, 0.35 + Math.sin(this.time * 1.8) * 0.07, 2.7); this.cup.rotation.y = this.time * 1.1; }
    this.balloons.forEach((b, i) => { b.position.y = b.y0 + Math.sin(this.time * 0.4 + i * 2) * 1.4; b.rotation.y = this.time * 0.07 + i; });
    if (this.party) for (let i = 0; i < 2; i++) { C.setHSL(Math.random(), 0.9, 0.55); this.fx.spawn({ x: rnd(-7, 7), y: 7.5, z: rnd(-3, 4), vx: rnd(-1, 1), vy: -1, vz: rnd(-1, 1), grav: 1.4, drag: 0.8, flutter: 7, life: 5, size: rnd(0.1, 0.2), spin: rnd(-8, 8), cell: 5, r: C.r, g: C.g, b: C.b, floor: 0.03 }); }
    this.fx.update(dt); this.sky.follow(T.set(0, 0.6, 0)); this.engine.render(this.scene, this.cam, 0, dt);
  }
}
const T = new THREE.Vector3(), C = new THREE.Color();
