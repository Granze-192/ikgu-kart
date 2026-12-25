import * as THREE from 'three';
import { clamp, saturate } from '../core/MathUtils.js';
import { KART_RADIUS } from './Kart.js';
import { KartModel } from './KartModel.js';

export const TIER_COLORS = [[1.2, 1.2, 1.25], [0.25, 1.1, 3.0], [3.0, 1.15, 0.12], [2.1, 0.45, 3.2]];
const SCALE = 1.12;
const V = new THREE.Vector3(), W = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color(), UP = new THREE.Vector3();
const rnd = (a, b) => a + Math.random() * (b - a);

/** Presents one simulated kart: interpolation, suspension, body language and exhaust/drift effects. */
export class KartView {
  constructor(kart, view, number) {
    this.k = kart; this.view = view; this.model = new KartModel(kart.driver, kart.kartDef, { number, castShadow: view.quality.shadows > 0 });
    this.root = this.model.root; this.root.scale.setScalar(SCALE); view.scene.add(this.root);
    this.pitch = 0; this.pitchV = 0; this.roll = 0; this.rollV = 0; this.heave = 0; this.heaveV = 0; this.lastSpeed = 0; this.emit = 0; this.win = false; this.pos = new THREE.Vector3(); this.susp = [0, 0, 0, 0];
    if (!view.quality.shadows) { const m = new THREE.Mesh(new THREE.CircleGeometry(1.35, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5 })); m.scale.z = 1.25; view.scene.add(m); this.blobShadow = m; }
  }
  onLand(impact) { this.heaveV -= clamp(impact * 0.12, 0.3, 2.4); }
  onBump(nx, nz, impact) { const f = Math.sin(this.k.yaw), g = Math.cos(this.k.yaw); this.rollV += (nx * -g + nz * f) * clamp(impact * 0.25, 0, 3); this.pitchV += (nx * f + nz * g) * clamp(impact * 0.2, 0, 2.5); }

  update(dt, alpha, time) {
    const k = this.k, r = this.root, fx = this.view.fx;
    this.pos.lerpVectors(k.prevPos, k.pos, alpha); Q.slerpQuaternions(k.prevQuat, k.quat, alpha);
    UP.set(0, 1, 0).applyQuaternion(Q); r.position.copy(this.pos).addScaledVector(UP, -KART_RADIUS + 0.02); r.quaternion.copy(Q);

    // Extra rotation layers: drift angle, spin-outs, tumbles, tricks
    let ry = -k.drift.angle, rx = 0, rz = 0, lift = 0;
    if (k.state === 'spin') { const t = 1 - k.stateTime / k.stateLen; ry += k.spinDir * (1 - (1 - t) ** 2) * Math.PI * 4; }
    if (k.state === 'tumble') { const t = 1 - k.stateTime / k.stateLen, e = saturate(t * 1.15); rx = e * Math.PI * 2; rz = k.spinDir * Math.sin(e * Math.PI) * 0.8; ry += k.spinDir * e * Math.PI * 2; lift = 0.9 * Math.sin(e * Math.PI); }
    if (k.trick.time > 0) { const e = 1 - k.trick.time / 0.62, a = e * e * (3 - 2 * e) * Math.PI * 2 * k.trick.dir; if (k.trick.axis === 0) ry += a; else if (k.trick.axis === 1) rz += a; else rx -= Math.abs(a); lift = Math.sin(e * Math.PI) * 0.35; }
    if (rx || ry || rz) { E.set(rx, ry, rz, 'YXZ'); r.quaternion.multiply(Q.setFromEuler(E)); }
    if (rx || rz) { V.set(0, 0.75, 0); W.copy(V).applyQuaternion(r.quaternion); r.position.addScaledVector(UP, 0.75).sub(W); }
    r.position.y += lift;

    // Sprung chassis
    const acc = clamp((k.speed - this.lastSpeed) / Math.max(dt, 1e-3), -60, 60); this.lastSpeed = k.speed;
    const lat = clamp((k.yawRate ?? 0) * k.speed * 0.02, -1, 1), g = k.grounded ? 1 : 0.25, h = Math.min(dt, 0.033);
    const spring = (x, v, target, s, d) => { v += ((target - x) * s - v * d) * h; return [x + v * h, v]; };
    [this.pitch, this.pitchV] = spring(this.pitch, this.pitchV, clamp(-acc * 0.0035, -0.09, 0.1) * g + (k.grounded ? 0 : clamp(-k.vel.y * 0.006, -0.12, 0.14)), 190, 15);
    [this.roll, this.rollV] = spring(this.roll, this.rollV, lat * 0.13 * g, 170, 14);
    [this.heave, this.heaveV] = spring(this.heave, this.heaveV, 0, 260, 15); this.heave = clamp(this.heave, -0.16, 0.12);
    this.suspension();

    const hidden = k.state === 'respawn'; const flick = k.invuln > 0 && !k.finished && Math.sin(time * 34) > 0.35 && k.state === 'normal'; r.visible = !hidden && !flick;
    this.win = k.finished && k.rank <= 3;
    this.model.pose({ steer: k.steer, speed: k.speed, drift: k.drift.angle, hit: k.state === 'spin' || k.state === 'tumble', win: this.win, susp: this.susp, pitch: this.pitch, roll: this.roll, heave: this.heave, brake: k.input.brake > 0 && k.speed > 1, look: k.input.lookBack ? 0.5 : 0 }, dt);
    const p = this.model.paint;
    if (k.star > 0) { C.setHSL((time * 1.4) % 1, 1, 0.5); p.emissive.copy(C); p.emissiveIntensity = k.star < 1.5 && Math.sin(time * 30) > 0 ? 0.1 : 0.75; } else if (k.goo > 0) { p.emissive.set(0x7a1fd6); p.emissiveIntensity = 0.45; } else if (p.emissiveIntensity) { p.emissive.set(0); p.emissiveIntensity = 0; }
    if (this.blobShadow) { this.blobShadow.visible = r.visible && k.groundDist < 9; this.blobShadow.position.set(this.pos.x, this.pos.y - k.groundDist + 0.04, this.pos.z); this.blobShadow.rotation.y = k.yaw; }
    if (!hidden) this.effects(dt, fx, time);
  }

  /** Each wheel follows the ground under it. */
  suspension() {
    const k = this.k, ph = this.view.race.physics;
    this.model.wheels.forEach((w, i) => {
      if (!k.grounded || (this.view.cam.position.distanceToSquared(this.pos) > 2500)) { this.susp[i] = k.grounded ? 0 : -0.13; return; }
      V.copy(w.steer.position).setY(0).multiplyScalar(SCALE).applyQuaternion(this.root.quaternion).add(this.root.position);
      const d = ph.groundRay(V.x, V.y + 1, V.z, 2.2); this.susp[i] = d < 0 ? -0.12 : clamp(1 - d - 0.02, -0.12, 0.17);
    });
  }

  effects(dt, fx, time) {
    const k = this.k, near = this.view.cam.position.distanceToSquared(this.pos) < 9000; if (!near) return;
    const m = this.model, world = (p) => V.copy(p).applyMatrix4(this.root.matrixWorld); this.root.updateMatrixWorld();
    const fxv = Math.sin(k.yaw), fzv = Math.cos(k.yaw), sp = Math.abs(k.speed); this.emit += dt * 60; const n = Math.floor(this.emit); this.emit -= n;
    for (let q = 0; q < Math.min(n, 3); q++) {
      if (k.drift.active && k.grounded) {
        const c = TIER_COLORS[k.drift.tier];
        for (const rw of m.rearWheels) {
          world(rw); const s = V.x, y = V.y, z = V.z, side = k.drift.dir;
          if (k.drift.tier > 0) {
            for (let j = 0; j < 2 + k.drift.tier; j++) fx.glow.spawn({ x: s, y: y + 0.05, z, vx: -fxv * rnd(3, 9) + rnd(-3.5, 3.5) + k.vel.x * 0.55, vy: rnd(2, 6.5), vz: -fzv * rnd(3, 9) + rnd(-3.5, 3.5) + k.vel.z * 0.55, grav: 17, life: rnd(0.2, 0.5), size: rnd(0.1, 0.19), stretch: 0.034, cell: 2, r: c[0], g: c[1], b: c[2], floor: y });
            fx.glow.spawn({ x: s, y: y + 0.1, z, vx: k.vel.x * 0.85, vz: k.vel.z * 0.85, life: 0.12, size: rnd(0.75, 1.1) + k.drift.tier * 0.2, r: c[0] * 0.6, g: c[1] * 0.6, b: c[2] * 0.6 });
          }
          if (Math.random() < 0.8) fx.solid.spawn({ x: s, y: y + 0.12, z, vx: k.vel.x * 0.15 + rnd(-1, 1) + side * -fzv * 1.5, vy: rnd(0.4, 1.4), vz: k.vel.z * 0.15 + rnd(-1, 1) + side * fxv * 1.5, life: rnd(0.4, 0.85), size: 0.6, grow: 3.4, r: 0.86, g: 0.86, b: 0.9, a: 0.13, cell: 1, drag: 2 });
        }
      }
      if (k.boost.time > 0 && k.state === 'normal') {
        const kind = k.boost.kind, col = kind === 'fizz' ? [3, 1.3, 0.25] : kind?.startsWith('turbo') ? TIER_COLORS[+kind[5]] : kind === 'pad' ? [0.5, 1.7, 3] : [2.6, 1.6, 0.5];
        for (const pp of m.pipes) { world(pp); fx.glow.spawn({ x: V.x, y: V.y, z: V.z, vx: k.vel.x * 0.72 + rnd(-1, 1), vy: rnd(0, 1), vz: k.vel.z * 0.72 + rnd(-1, 1), life: rnd(0.12, 0.24), size: rnd(0.55, 0.85), grow: -2, r: col[0], g: col[1], b: col[2], cell: 7, rot: rnd(-0.4, 0.4) }); if (kind === 'fizz' && Math.random() < 0.6) fx.solid.spawn({ x: V.x, y: V.y, z: V.z, vx: k.vel.x * 0.3 + rnd(-2, 2), vy: rnd(1, 4), vz: k.vel.z * 0.3 + rnd(-2, 2), life: 0.7, size: rnd(0.1, 0.25), r: 1, g: 0.95, b: 0.8, a: 0.9, cell: 4, grav: 3 }); }
      } else if (sp > 1 && Math.random() < 0.12) { world(m.pipes[q % 2]); fx.solid.spawn({ x: V.x, y: V.y, z: V.z, vx: k.vel.x * 0.4, vy: 0.6, vz: k.vel.z * 0.4, life: 0.4, size: 0.2, grow: 1.2, r: 0.6, g: 0.6, b: 0.66, a: 0.12, cell: 1 }); }
      if (k.grounded && sp > 8 && (k.surface.off || (this.view.dustRoad && Math.random() < 0.35))) { const c = this.view.dust; world(m.rearWheels[Math.random() < 0.5 ? 0 : 1]); fx.solid.spawn({ x: V.x, y: V.y + 0.1, z: V.z, vx: k.vel.x * 0.2 + rnd(-1.5, 1.5), vy: rnd(0.8, 2.6), vz: k.vel.z * 0.2 + rnd(-1.5, 1.5), life: rnd(0.4, 0.9), size: 0.4, grow: 2, r: c[0], g: c[1], b: c[2], a: k.surface.off ? 0.5 : 0.22, cell: 1, drag: 1.5, grav: 0.8 }); }
      if (k.star > 0) { C.setHSL((time * 1.4 + Math.random() * 0.2) % 1, 1, 0.55); fx.glow.spawn({ x: this.pos.x + rnd(-0.9, 0.9), y: this.pos.y + rnd(-0.4, 1), z: this.pos.z + rnd(-0.9, 0.9), vx: k.vel.x * 0.2, vy: rnd(0, 2), vz: k.vel.z * 0.2, life: rnd(0.3, 0.7), size: rnd(0.25, 0.5), cell: 3, spin: 4, r: C.r * 2, g: C.g * 2, b: C.b * 2 }); }
      if ((k.state === 'spin' || k.state === 'tumble') && Math.random() < 0.5) { const a = time * 7 + q; fx.glow.spawn({ x: this.pos.x + Math.cos(a) * 0.8, y: this.pos.y + 1.6, z: this.pos.z + Math.sin(a) * 0.8, life: 0.25, size: 0.38, cell: 3, r: 2, g: 1.6, b: 0.4 }); }
      if (k.draft > 0.3 && Math.random() < 0.7) fx.glow.spawn({ x: this.pos.x + fxv * 3 + rnd(-1.6, 1.6), y: this.pos.y + rnd(0, 1.5), z: this.pos.z + fzv * 3 + rnd(-1.6, 1.6), vx: -fxv * 14 + k.vel.x, vz: -fzv * 14 + k.vel.z, life: 0.28, size: 0.05, stretch: 0.045, cell: 2, r: 0.9, g: 1.2, b: 1.5, a: 0.7 });
    }
    // Skid marks
    const sk = this.view.skids, key = k.id * 2, laying = k.grounded && (k.drift.active || k.state === 'spin' || (k.input.brake > 0.5 && k.speed > 9));
    if (laying) m.rearWheels.forEach((rw, i) => { world(rw); sk.lay(key + i, V.x, V.y - 0.02, V.z, -fzv, fxv, 0.34, 0.42); }); else { sk.lift(key); sk.lift(key + 1); }
  }
  dispose() { this.model.dispose(); }
}
