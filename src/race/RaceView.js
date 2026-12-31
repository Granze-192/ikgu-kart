import * as THREE from 'three';
import { ChaseCamera, CinematicCamera } from '../camera/ChaseCamera.js';
import { ParticlePool, SkidMarks } from '../fx/Particles.js';
import { Sky } from '../fx/Sky.js';
import { ItemView } from '../items/ItemView.js';
import { HazardView } from '../track/HazardView.js';
import { TrackVisual } from '../track/TrackVisual.js';
import { createScenery } from '../track/scenery/index.js';
import { KartModel } from '../vehicle/KartModel.js';
import { KartView, TIER_COLORS } from '../vehicle/KartView.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const DUST = { coast: [0.93, 0.82, 0.58], city: [0.55, 0.5, 0.8], forest: [0.62, 0.48, 0.32], volcano: [0.42, 0.36, 0.38] };
const V = new THREE.Vector3(), F = new THREE.Vector3();

/** Everything on screen for one race. Reads the simulation, never writes to it. */
export class RaceView {
  constructor(race, engine, settings) {
    this.race = race; this.engine = engine; this.settings = settings; this.quality = engine.quality;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(64, engine.aspect, 0.15, 1700); this.time = 0;
    const theme = race.trackDef.theme; this.theme = theme; this.dust = DUST[theme]; this.dustRoad = theme === 'forest';
    this.sky = new Sky(theme); this.sky.apply(this.scene, engine.renderer, { shadows: this.quality.shadows });
    this.track = new TrackVisual(race.track, this.quality); this.scenery = createScenery(race.track, this.sky, this.quality); this.scene.add(this.track.group, this.scenery.group);
    this.fx = { glow: new ParticlePool(2600, true), solid: new ParticlePool(1800, false) }; this.skids = new SkidMarks(); this.scene.add(this.skids.mesh, this.fx.solid.mesh, this.fx.glow.mesh);
    this.items = new ItemView(race, this.scene, this.fx); this.hazards = new HazardView(race, this.scene, this.fx);
    this.karts = race.karts.map((k, i) => new KartView(k, this, i + 1)); this.byKart = new Map(race.karts.map((k, i) => [k, this.karts[i]]));
    this.tags = this.karts.filter((v) => v.k.human && !v.k.isPlayer).map((v) => this.nameTag(v));
    this.chase = new ChaseCamera(this.cam, settings); this.cine = new CinematicCamera(this.cam, race.track); this.mode = 'intro'; this.speedFx = 0;
    engine.post?.setTheme(theme); this.bind();
  }

  bind() {
    const b = this.race.bus, fx = this.fx, me = this.race.player;
    const burst = (n, _pos, fn) => { for (let i = 0; i < n; i++) fn(i); };
    b.on('bump', (d) => { this.byKart.get(d.kart).onBump(d.nx, d.nz, d.impact); if (d.kart === me) this.chase.addShake(Math.min(0.7, d.impact * 0.035)); const p = d.kart.pos; burst(Math.min(14, d.impact | 0), p, () => fx.glow.spawn({ x: p.x - d.nx * 0.9, y: p.y, z: p.z - d.nz * 0.9, vx: d.nx * rnd(0, 6) + rnd(-4, 4), vy: rnd(1, 6), vz: d.nz * rnd(0, 6) + rnd(-4, 4), grav: 16, life: rnd(0.2, 0.5), size: 0.09, stretch: 0.03, cell: 2, r: 3, g: 2, b: 0.8 })); });
    b.on('land', (d) => { this.byKart.get(d.kart).onLand(d.impact); const p = d.kart.pos; if (d.impact > 5) burst(10, p, (i) => { const a = i * 0.628; fx.solid.spawn({ x: p.x + Math.cos(a), y: p.y - 0.8, z: p.z + Math.sin(a), vx: Math.cos(a) * 4 + d.kart.vel.x * 0.4, vy: 1, vz: Math.sin(a) * 4 + d.kart.vel.z * 0.4, life: 0.5, size: 0.5, grow: 2.4, r: this.dust[0], g: this.dust[1], b: this.dust[2], a: 0.4, cell: 1, drag: 3 }); }); if (d.kart === me && d.impact > 11) this.chase.addShake(Math.min(0.45, (d.impact - 9) * 0.035)); });
    b.on('driftTier', (d) => { const c = TIER_COLORS[d.tier], p = d.kart.pos; burst(22, p, (i) => { const a = i * 0.286; fx.glow.spawn({ x: p.x, y: p.y - 0.6, z: p.z, vx: Math.cos(a) * 7 + d.kart.vel.x * 0.9, vy: rnd(1, 4), vz: Math.sin(a) * 7 + d.kart.vel.z * 0.9, life: 0.35, size: 0.12, stretch: 0.03, cell: 2, r: c[0], g: c[1], b: c[2] }); }); });
    b.on('boost', (d) => { if (d.kart === me && this.settings.cameraShake) this.chase.addShake(0.16); });
    b.on('trick', (d) => { const p = d.kart.pos; burst(18, p, () => fx.glow.spawn({ x: p.x, y: p.y + 0.5, z: p.z, vx: rnd(-6, 6) + d.kart.vel.x, vy: rnd(-1, 6), vz: rnd(-6, 6) + d.kart.vel.z, life: 0.6, size: 0.35, spin: 5, cell: 3, r: 2.2, g: 1.7, b: 0.4 })); });
    b.on('boxBreak', (d) => { const p = d.pos; burst(20, p, () => { const c = new THREE.Color().setHSL(Math.random(), 0.9, 0.6); fx.glow.spawn({ x: p.x, y: p.y, z: p.z, vx: rnd(-7, 7) + d.kart.vel.x * 0.4, vy: rnd(-1, 8), vz: rnd(-7, 7) + d.kart.vel.z * 0.4, grav: 13, life: 0.65, size: rnd(0.2, 0.4), spin: 7, cell: 9, r: c.r * 1.8, g: c.g * 1.8, b: c.b * 1.8 }); }); });
    b.on('explosion', (d) => { this.explosion(d.pos, d.radius, d.type); if (me) { const q = me.pos.distanceTo(d.pos); if (q < 40) this.chase.addShake(0.75 * (1 - q / 40)); } });
    b.on('hit', (d) => { const p = d.kart.pos; if (d.kart === me) this.chase.addShake(d.kind === 'tumble' ? 0.8 : 0.5); burst(12, p, () => fx.glow.spawn({ x: p.x, y: p.y + 0.6, z: p.z, vx: rnd(-7, 7), vy: rnd(1, 7), vz: rnd(-7, 7), grav: 9, life: 0.7, size: 0.4, spin: 6, cell: 3, r: 2.3, g: 1.5, b: 0.3 })); if (d.kind === 'goo') burst(16, p, () => fx.solid.spawn({ x: p.x, y: p.y - 0.4, z: p.z, vx: rnd(-6, 6), vy: rnd(2, 7), vz: rnd(-6, 6), grav: 16, life: 0.8, size: rnd(0.15, 0.4), cell: 6, r: 0.5, g: 0.14, b: 0.85 })); });
    b.on('shieldBreak', (d) => { const p = d.kart.pos; burst(30, p, () => { const a = rnd(0, 6.28), e = rnd(-1, 1); fx.solid.spawn({ x: p.x + Math.cos(a) * 1.8, y: p.y + e * 1.6, z: p.z + Math.sin(a) * 1.8, vx: Math.cos(a) * 5 + d.kart.vel.x * 0.7, vy: e * 5, vz: Math.sin(a) * 5 + d.kart.vel.z * 0.7, life: 0.5, size: rnd(0.12, 0.35), cell: 4, r: 0.6, g: 0.95, b: 1, a: 0.9 }); }); });
    b.on('orbBlock', (d) => burst(16, d.pos, () => fx.glow.spawn({ x: d.pos.x, y: d.pos.y + 0.4, z: d.pos.z, vx: rnd(-8, 8), vy: rnd(0, 7), vz: rnd(-8, 8), grav: 12, life: 0.5, size: 0.3, spin: 8, cell: 9, r: 2.4, g: 0.6, b: 0.8 })));
    b.on('ricochet', (d) => burst(8, d.pos, () => fx.glow.spawn({ x: d.pos.x, y: d.pos.y, z: d.pos.z, vx: rnd(-6, 6), vy: rnd(0, 5), vz: rnd(-6, 6), life: 0.3, size: 0.09, stretch: 0.03, cell: 2, r: 3, g: 1.6, b: 1.6 })));
    const pillar = (p) => { for (let i = 0; i < 36; i++) { const a = i * 0.7; fx.glow.spawn({ x: p.x + Math.cos(a) * 1.4, y: p.y - 1 + i * 0.09, z: p.z + Math.sin(a) * 1.4, vy: 3, life: 0.6, size: 0.28, r: 0.5, g: 1.5, b: 2.2 }); } };
    b.on('respawn', (d) => pillar(d.kart.pos)); b.on('respawned', (d) => { pillar(d.kart.pos); if (d.kart === me) this.chase.reset(); });
    b.on('count', (d) => this.track.setLamps(4 - d.n)); b.on('go', () => this.track.setLamps(3, true));
    b.on('finish', (d) => { if (d.kart === me) { this.confetti(d.kart.pos, 260); this.finishT = 0; this.mode = 'finish'; this.cine.t = 0; } else if (d.kart.pos.distanceToSquared(this.cam.position) < 3000) this.confetti(d.kart.pos, 50); });
    b.on('hazardSmash', (d) => this.explosion(d.hazard.pos, 2.5, 'smash'));
  }

  /** Floating name over another person's kart. */
  nameTag(v) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 112; const x = c.getContext('2d'); x.font = '700 62px Kanit, sans-serif'; const w = Math.min(500, x.measureText(v.k.name).width + 56);
    x.fillStyle = 'rgba(29,36,72,.86)'; x.beginPath(); x.roundRect(256 - w / 2, 10, w, 84, 24); x.fill(); x.fillStyle = '#' + v.k.driver.color.toString(16).padStart(6, '0'); x.beginPath(); x.roundRect(256 - w / 2, 10, w, 84, 24); x.save(); x.clip(); x.fillRect(256 - w / 2, 84, w, 12); x.restore(); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(v.k.name, 256, 50, 452);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, fog: false, toneMapped: false })); s.renderOrder = 7; this.scene.add(s); return { s, v };
  }
  placeTags() { for (const { s, v } of this.tags) { const d = v.root.position.distanceTo(this.cam.position), k = Math.max(3.1, Math.min(9, d * 0.13)); s.visible = v.root.visible && v.k.human && d < 110 && d > 3.2; s.position.copy(v.root.position); s.position.y += 2.35 + k * 0.1; s.scale.set(k, k * 0.21875, 1); } }

  explosion(pos, radius, type) {
    const g = this.fx.glow, s = this.fx.solid, k = radius / 6, melon = type === 'melon';
    g.spawn({ x: pos.x, y: pos.y + 0.8, z: pos.z, life: 0.28, size: radius * 2.4, grow: 10, r: 2.4, g: 1.5, b: 0.6 }); g.spawn({ x: pos.x, y: pos.y + 0.8, z: pos.z, life: 0.4, size: radius * 0.6, grow: radius * 5.5, r: 1.8, g: 1, b: 0.4, cell: 4 });
    for (let i = 0; i < 34 * k + 8; i++) { const a = rnd(0, 6.28), e = rnd(0.1, 1), v = rnd(4, 15) * Math.sqrt(k); g.spawn({ x: pos.x, y: pos.y + 0.5, z: pos.z, vx: Math.cos(a) * v, vy: e * v, vz: Math.sin(a) * v, drag: 2.5, life: rnd(0.35, 0.8), size: rnd(0.8, 2.2) * k, grow: -1, r: 2.6, g: rnd(0.5, 1.3), b: 0.15, cell: 7 }); }
    for (let i = 0; i < 16 * k + 4; i++) { const a = rnd(0, 6.28); s.spawn({ x: pos.x + rnd(-1, 1), y: pos.y + 0.6, z: pos.z + rnd(-1, 1), vx: Math.cos(a) * rnd(2, 6), vy: rnd(2, 6), vz: Math.sin(a) * rnd(2, 6), drag: 1.6, life: rnd(0.8, 1.7), size: 1.6 * k, grow: 2.4, r: 0.25, g: 0.22, b: 0.24, a: 0.5, cell: 1 }); }
    if (melon) for (let i = 0; i < 26; i++) { const a = rnd(0, 6.28), red = Math.random() < 0.65; s.spawn({ x: pos.x, y: pos.y + 0.5, z: pos.z, vx: Math.cos(a) * rnd(4, 14), vy: rnd(4, 13), vz: Math.sin(a) * rnd(4, 14), grav: 22, life: 1.3, size: rnd(0.2, 0.5), spin: 9, cell: 9, r: red ? 0.95 : 0.15, g: red ? 0.18 : 0.6, b: red ? 0.22 : 0.2, floor: pos.y - 0.3 }); }
  }
  confetti(p, n) { for (let i = 0; i < n; i++) { const c = new THREE.Color().setHSL(Math.random(), 0.9, 0.55); this.fx.solid.spawn({ x: p.x + rnd(-9, 9), y: p.y + rnd(3, 11), z: p.z + rnd(-9, 9), vx: rnd(-3, 3), vy: rnd(-1, 4), vz: rnd(-3, 3), grav: 3.2, drag: 0.9, flutter: 8, life: rnd(2, 4.5), size: rnd(0.12, 0.26), spin: rnd(-9, 9), cell: 5, r: c.r, g: c.g, b: c.b }); } }

  ambient(dt) {
    const c = this.cam.position, n = this.settings.quality === 'low' ? 0.4 : 1, go = (rate) => Math.random() < rate * dt * n; this.cam.getWorldDirection(F);
    const spot = (r = 26) => V.set(c.x + F.x * 16 + rnd(-r, r), c.y + rnd(-4, 9), c.z + F.z * 16 + rnd(-r, r));
    if (this.theme === 'forest') { if (go(45)) { spot(); this.fx.glow.spawn({ x: V.x, y: V.y, z: V.z, vx: rnd(-0.6, 0.6), vy: rnd(-0.2, 0.5), vz: rnd(-0.6, 0.6), flutter: 1.5, life: rnd(2, 4), fadeIn: 0.3, size: rnd(0.09, 0.2), r: 1.4, g: 2, b: 0.5 }); } if (go(12)) { spot(); this.fx.solid.spawn({ x: V.x, y: V.y + 5, z: V.z, vx: rnd(-1, 1), vy: -0.9, vz: rnd(-1, 1), flutter: 5, spin: 2, life: 5, fadeIn: 0.1, size: 0.2, cell: 8, r: 0.65, g: 0.75, b: 0.25 }); } }
    else if (this.theme === 'volcano') {
      if (go(70)) { spot(30); this.fx.glow.spawn({ x: V.x, y: V.y, z: V.z, vx: rnd(-1.5, 1.5), vy: rnd(1, 3.5), vz: rnd(-1.5, 1.5), flutter: 4, life: rnd(1.2, 3), fadeIn: 0.2, size: rnd(0.05, 0.13), r: 3, g: 1, b: 0.2 }); }
      const s = this.scenery.smokeSource; if (go(9)) this.fx.solid.spawn({ x: s.x + rnd(-8, 8), y: s.y + 6, z: s.z + rnd(-8, 8), vx: 3, vy: rnd(7, 11), vz: 1.5, life: 8, fadeIn: 0.1, size: 14, grow: 4.5, r: 0.17, g: 0.11, b: 0.16, a: 0.42, cell: 1, spin: 0.15 }); if (go(14)) this.fx.glow.spawn({ x: s.x + rnd(-6, 6), y: s.y - 4, z: s.z + rnd(-6, 6), vx: rnd(-9, 9), vy: rnd(14, 32), vz: rnd(-9, 9), grav: 14, life: 3.5, size: rnd(0.8, 1.9), r: 3, g: 0.9, b: 0.15 });
      for (const f of this.scenery.flames) if (f.distanceToSquared(c) < 4000 && go(16)) this.fx.glow.spawn({ x: f.x + rnd(-0.3, 0.3), y: f.y, z: f.z + rnd(-0.3, 0.3), vy: rnd(1.5, 3.2), life: 0.5, size: 0.9, grow: -1.4, r: 2.6, g: 0.9, b: 0.15, cell: 7, rot: rnd(-0.3, 0.3) });
    } else if (this.theme === 'city') { if (go(26)) { spot(30); this.fx.glow.spawn({ x: V.x, y: V.y, z: V.z, vy: 0.5, life: 3, fadeIn: 0.3, size: 0.08, r: 0.6, g: 1.3, b: 2 }); } }
    else if (go(9)) { spot(); this.fx.solid.spawn({ x: V.x, y: V.y + 4, z: V.z, vx: 2, vy: -0.7, vz: 0.6, flutter: 5, spin: 3, life: 5, fadeIn: 0.1, size: 0.15, cell: 8, r: 1, g: 0.55, b: 0.72 }); }
  }

  setGhost(ghost, driver, kart) { this.ghost = ghost; this.ghostModel = new KartModel(driver, kart, { number: 'G', castShadow: false }); this.ghostModel.setGhost(); this.ghostModel.root.scale.setScalar(1.12); this.scene.add(this.ghostModel.root); }
  /** Compile every shader up front, including items nobody has used yet, so nothing hitches mid-race. */
  prewarm() {
    const g = new THREE.Group(), I = this.items; for (const t of ['hornet', 'melon', 'disc']) g.add(I.make(t)); g.add(new THREE.Mesh(I.geo.goo, I.mat.goo), new THREE.Mesh(I.geo.bubble, I.mat.bubble)); this.scene.add(g);
    this.fx.glow.spawn({ x: 0, y: 0, z: 0, life: 0.01 }); this.fx.solid.spawn({ x: 0, y: 0, z: 0, life: 0.01 }); this.update(0.001, 0); g.position.copy(this.cam.position).add(this.cam.getWorldDirection(F).multiplyScalar(9)); const vis = []; this.scene.traverse((o) => { if (o.isMesh && o.frustumCulled) { vis.push(o); o.frustumCulled = false; } }); this.engine.render(this.scene, this.cam, 0, 0.001); vis.forEach((o) => { o.frustumCulled = true; }); this.scene.remove(g);
  }
  beginChase() { this.mode = 'chase'; this.chase.reset(); this.chase.startBlend(1.1); }

  update(dt, alpha, paused = false) {
    if (!paused) {
      this.time += dt; this.sky.update(dt); this.track.update(dt); this.scenery.update(dt, this.cam.position); this.items.update(dt, alpha); this.hazards.update(dt);
      for (const v of this.karts) { v.update(dt, alpha, this.time); this.items.wear(v.k, v.root, dt); if (!v.root.visible && v.k.state === 'respawn') { const w = this.items.worn.get(v.k); if (w?.bubble) w.bubble.visible = false; } }
      if (this.ghostModel) { const p = this.ghost.sample(this.race.time); this.ghostModel.root.visible = !!p && this.race.phase === 'racing'; if (p) { this.ghostModel.root.position.set(p.x, p.y - 0.93, p.z); this.ghostModel.root.quaternion.set(p.qx, p.qy, p.qz, p.qw); this.ghostModel.pose({ steer: 0, speed: 20 }, dt); } }
      this.ambient(dt); this.fx.glow.update(dt); this.fx.solid.update(dt); this.skids.update(dt);
      const me = this.race.player ?? this.race.karts[0], mv = this.byKart.get(me);
      if (this.mode === 'intro') { if (this.cine.intro(dt, this.introTime ?? 6.2)) this.introDone = true; }
      else if (this.mode === 'finish' && (this.finishT += dt) > 0.9) this.cine.orbit(dt, mv.pos, me.yaw);
      else this.chase.update(dt, { pos: mv.pos, yaw: me.yaw, driftDir: me.drift.active ? me.drift.dir : 0, driftAngle: me.drift.angle, speed: me.speed, top: me.top, boosting: me.boost.time > 0 || me.star > 0, vel: me.vel, back: me.input.lookBack && !me.finished, tumble: me.state !== 'normal' });
      const fast = this.mode === 'chase' && this.settings.speedEffects ? Math.max(0, (me.speed / me.top - 0.92) * 1.6) + (me.boost.time > 0 ? 0.55 : 0) : 0; this.speedFx += (Math.min(1.1, fast) - this.speedFx) * (1 - Math.exp(-6 * dt));
      if (this.mode === 'chase') F.set(Math.sin(this.chase.yaw), 0, Math.cos(this.chase.yaw)); else this.cam.getWorldDirection(F).setY(0).normalize();
      this.placeTags();
      this.sky.follow(this.mode === 'intro' ? V.copy(this.cam.position).addScaledVector(F, 14).setY(this.cam.position.y - 6) : mv.pos, F);
    }
    this.engine.render(this.scene, this.cam, this.speedFx, dt);
  }
  resize(aspect) { this.cam.aspect = aspect; this.cam.updateProjectionMatrix(); }
  dispose() { this.karts.forEach((k) => k.dispose()); this.tags.forEach(({ s }) => { s.material.map.dispose(); s.material.dispose(); }); this.ghostModel?.dispose(); this.items.dispose(); this.hazards.dispose(); this.track.dispose(); this.scenery.dispose(); this.sky.dispose(); this.fx.glow.dispose(); this.fx.solid.dispose(); this.skids.dispose(); this.scene.clear(); }
}
