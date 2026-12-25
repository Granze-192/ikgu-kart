import * as THREE from 'three';
import { clamp, damp, lerp, wrapAngle } from '../core/MathUtils.js';

const DIST = { near: [5.0, 2.35], normal: [6.3, 2.9], far: [8.4, 3.9] };
const T = new THREE.Vector3(), P = new THREE.Vector3(), L = new THREE.Vector3();

/**
 * Third-person chase camera. It trails the direction of travel rather than the
 * nose, so drifts show off the kart without whipping the horizon about.
 */
export class ChaseCamera {
  constructor(camera, settings) { this.cam = camera; this.settings = settings; this.yaw = 0; this.y = 0; this.fov = 66; this.roll = 0; this.shake = 0; this.dist = 6.3; this.h = 2.9; this.pitchLift = 0; this.ready = false; this.t = 0; this.look = new THREE.Vector3(); this.blend = 1; this.lag = 0; }
  addShake(a) { if (this.settings.cameraShake) this.shake = Math.min(1, this.shake + a); }
  /** Glide in from wherever the previous shot left the camera. */
  startBlend(time = 1) { this.from = { p: this.cam.position.clone(), q: this.cam.quaternion.clone() }; this.blend = 0; this.blendTime = time; }
  reset() { this.ready = false; }

  update(dt, { pos, yaw, driftDir, driftAngle, speed, top, boosting, vel, back, tumble }) {
    this.t += dt; const [D, H] = DIST[this.settings.cameraDistance] ?? DIST.normal, sp = clamp(speed / top, 0, 1.4);
    let want = yaw; // follow mostly the nose, eased toward the velocity vector
    if (Math.abs(speed) > 6 && !tumble) want = yaw + wrapAngle(Math.atan2(vel.x, vel.z) - yaw) * 0.45;
    if (tumble) want = this.yaw;
    if (!this.ready) { this.yaw = want; this.y = pos.y; this.dist = D; this.h = H; this.ready = true; }
    const diff = wrapAngle(want - this.yaw), rate = driftDir ? 5.2 : 6.6;
    this.yaw = wrapAngle(this.yaw + diff * (1 - Math.exp(-rate * dt)));
    this.y = damp(this.y, pos.y, pos.y < this.y ? 11 : 9, dt);
    this.lag = damp(this.lag, boosting ? 1.15 : 0, boosting ? 5 : 2.4, dt); // the kart pulls away under boost
    this.dist = damp(this.dist, D + sp * 0.5, 5, dt) ; this.h = damp(this.h, H, 5, dt);
    const dir = back ? this.yaw + Math.PI : this.yaw, d = this.dist + this.lag, fx = Math.sin(dir), fz = Math.cos(dir);
    P.set(pos.x - fx * d, this.y + this.h - 0.95, pos.z - fz * d); L.set(pos.x + fx * 4.5, this.y + 0.75, pos.z + fz * 4.5);
    this.cam.position.copy(P); this.cam.up.set(0, 1, 0); this.cam.lookAt(L);
    this.roll = damp(this.roll, this.settings.cameraTilt ? clamp((driftDir || 0) * 0.055 + (driftAngle || 0) * 0.02, -0.075, 0.075) : 0, 4.5, dt); this.cam.rotateZ(this.roll);
    this.shake = Math.max(0, this.shake - dt * 2.3); const s = this.shake * this.shake;
    if (s > 0) { this.cam.position.x += Math.sin(this.t * 61) * s * 0.3; this.cam.position.y += Math.sin(this.t * 73 + 2) * s * 0.3; this.cam.rotateZ(Math.sin(this.t * 53) * s * 0.018); }
    const fovWant = 64 + (this.settings.speedEffects ? sp * 9 + (boosting ? 11 : 0) : 4); this.fov = damp(this.fov, fovWant, boosting ? 7 : 3, dt);
    if (Math.abs(this.cam.fov - this.fov) > 0.02) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }
    if (this.blend < 1 && this.from) { this.blend = Math.min(1, this.blend + dt / this.blendTime); const e = this.blend * this.blend * (3 - 2 * this.blend); T.copy(this.cam.position); this.cam.position.lerpVectors(this.from.p, T, e); this.cam.quaternion.slerpQuaternions(this.from.q, this.cam.quaternion.clone(), e); }
  }
}

/** Slow establishing shots along the track before the countdown, and an orbit after the flag. */
export class CinematicCamera {
  constructor(camera, track) { this.cam = camera; this.track = track; this.t = 0; }
  intro(dt, dur) {
    this.t += dt; const k = clamp(this.t / dur, 0, 0.999), n = 3, i = Math.floor(k * n), f = k * n - i, m = this.track.main, S = m.length;
    const shot = [[0.18, 26, 13, 9], [0.55, -24, 10, -7], [0.972, 15, 6.5, -5]][i], s = S * shot[0] + f * 26, c = m.index(s);
    m.at(s, shot[1] * (Math.abs(shot[1]) > m.halfR(c) ? 0.62 : 1) + f * shot[3] * 0.3, shot[2] - f * 2.2, this.cam.position); m.at(s + 32 + f * 8, 0, 1.6, L); this.cam.up.set(0, 1, 0); this.cam.lookAt(L);
    if (this.cam.fov !== 58) { this.cam.fov = 58; this.cam.updateProjectionMatrix(); }
    return this.t >= dur;
  }
  orbit(dt, pos, yaw) {
    this.t += dt; const a = yaw + 0.55 + Math.sin(this.t * 0.35) * 0.5, r = 6.4;
    P.set(pos.x + Math.sin(a) * r, pos.y + 1.5 + Math.sin(this.t * 0.4) * 0.4, pos.z + Math.cos(a) * r);
    if (!this.has) { this.has = true; this.p = this.cam.position.clone(); } const q = Math.min(26, 4 + this.t * 5); this.p.x = damp(this.p.x, P.x, q, dt); this.p.y = damp(this.p.y, P.y, q, dt); this.p.z = damp(this.p.z, P.z, q, dt);
    this.cam.position.copy(this.p); this.cam.up.set(0, 1, 0); T.set(pos.x - this.p.x, 0, pos.z - this.p.z).normalize(); this.cam.lookAt(L.set(pos.x + T.z * 1.25, pos.y + 0.35, pos.z - T.x * 1.25)); this.cam.fov = lerp(this.cam.fov, 50, 1 - Math.exp(-2 * dt)); this.cam.updateProjectionMatrix();
  }
}
