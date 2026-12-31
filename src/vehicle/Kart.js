import { Quaternion, Vector3, Matrix4 } from 'three';
import { approach, clamp, damp, lerp, loopDelta, saturate, smoothstep, wrapAngle } from '../core/MathUtils.js';

export const KART_RADIUS = 0.95;
const RIDE = 0.95; // body centre above ground
const GRAVITY = 27;
const BASE_SPEED = 30.5;
/** Drift charge needed for blue / orange / violet sparks, and what each pays out. */
export const DRIFT_TIERS = [
  { charge: 0.85, time: 0.7, power: 1.2 },
  { charge: 1.95, time: 1.25, power: 1.26 },
  { charge: 3.2, time: 1.95, power: 1.32 },
];

const F = new Vector3(), R = new Vector3(), M = new Matrix4(), UP = new Vector3();

/**
 * Arcade kart controller on top of a Rapier rigid body.
 *
 * Rapier owns position and contacts. Every step the controller reads the
 * post-collision velocity back, splits it into forward / sideways parts, applies
 * engine, grip, drift and gravity, then writes the new velocity. Bumps and wall
 * hits therefore flow into the handling without any special cases.
 */
export class Kart {
  constructor({ id, physics, track, stats, pace = 1, slot, bus, driver, kartDef, isPlayer = false, remote = false, human = isPlayer, name = driver.name }) {
    this.id = id; this.physics = physics; this.track = track; this.bus = bus;
    this.driver = driver; this.kartDef = kartDef; this.isPlayer = isPlayer;
    this.remote = remote; this.human = human; this.name = name; // remote: simulated in somebody else's browser
    this.stats = stats;
    const n = (v) => (v - 1) / 9;
    this.top = BASE_SPEED * pace * lerp(0.95, 1.05, n(stats.speed));
    this.accel = lerp(12, 20, n(stats.accel)) * lerp(0.92, 1.08, pace);
    this.turn = lerp(0.92, 1.12, n(stats.handling));
    this.driftRate = lerp(0.88, 1.2, n(stats.drift));
    this.mass = lerp(0.75, 1.5, n(stats.weight));
    this.paceMul = 1; // AI pace control

    this.pos = slot.pos.clone();
    this.prevPos = this.pos.clone();
    this.body = physics.addKart(this.pos, KART_RADIUS, this.mass);
    this.vel = new Vector3(); this.setVel = new Vector3();
    this.yaw = slot.yaw;
    this.up = new Vector3(0, 1, 0);
    this.quat = new Quaternion(); this.prevQuat = new Quaternion();
    this.input = { throttle: 0, brake: 0, steer: 0, drift: false, jump: false, item: false, itemBack: false, lookBack: false };
    this.steer = 0;
    this.speed = 0; this.side = 0;
    this.grounded = true; this.airTime = 0; this.groundDist = 0; this.takeoffVy = 0;
    this.jumpBuffer = 0; this.jumpLock = 0;
    this.drift = { active: false, pending: 0, dir: 0, charge: 0, tier: 0, angle: 0 };
    this.boost = { time: 0, power: 1, kind: null };
    this.trick = { ready: false, time: 0, spin: 0, dir: 1 };
    this.state = 'normal'; // normal | spin | tumble | respawn
    this.stateTime = 0;
    this.invuln = 0; this.star = 0; this.shield = 0; this.goo = 0; this.stall = 0;
    this.orbs = 0;
    this.item = null; this.itemCount = 0; this.roulette = 0; this.pendingItem = null;
    this.draft = 0;
    this.susp = [0, 0, 0, 0]; // wheel compression for visuals
    this.landing = 0;
    this.loc = {}; track.locate(this.pos, this.loc);
    this.surface = track.surfaceAt(this.loc);
    this.dist = -loopDelta(this.loc.s, 0, track.length); // continuous race distance
    this.lastS = this.loc.s;
    this.lap = 0; this.nextCp = 0;
    this.lapTimes = []; this.lapStart = 0; this.finished = false; this.finishTime = null;
    this.rank = id + 1;
    this.offTime = 0; this.wrongWay = 0; this.stuck = 0;
    this.frozen = true;
    this.updateQuat(1);
    this.prevQuat.copy(this.quat);
  }

  get maxSpeed() {
    let m = this.top * this.paceMul;
    let off = this.surface.factor;
    if (this.star > 0) { m *= 1.18; off = 1; }
    if (this.boost.time > 0) { m *= this.boost.power; off = Math.max(off, 0.93); }
    if (this.goo > 0) m *= 0.45;
    return m * off;
  }
  get controllable() { return !this.frozen && this.state === 'normal'; }

  addBoost(time, power, kind) {
    if (this.state !== 'normal') return;
    const b = this.boost;
    b.time = Math.max(b.time, time); b.power = Math.max(b.time > 0 ? b.power : 1, power); b.kind = kind; b.age = 0;
    this.bus.emit('boost', { kart: this, kind, time });
  }

  /** Knock the kart out of control. Returns false if it was protected. */
  hit(kind, source = null) {
    if (this.remote || this.state === 'respawn' || this.finished && !this.isPlayer) return false;
    if (this.star > 0 || this.invuln > 0 || this.state !== 'normal') return false;
    if (this.shield > 0) {
      this.shield = 0; this.invuln = 0.8;
      this.bus.emit('shieldBreak', { kart: this });
      return false;
    }
    this.cancelDrift();
    this.boost.time = 0; this.boost.power = 1; this.trick.time = 0; this.trick.ready = false;
    if (kind === 'goo') { this.goo = 1.6; this.invuln = 0; this.state = 'spin'; this.stateTime = 0.7; this.stateLen = 0.7; }
    else if (kind === 'tumble') { this.state = 'tumble'; this.stateTime = 1.35; this.stateLen = 1.35; this.vel.multiplyScalar(0.25); this.vel.y = 11; this.jumpLock = 0.3; this.writeVel(); this.grounded = false; }
    else { this.state = 'spin'; this.stateTime = 1.0; this.stateLen = 1.0; }
    this.spinDir = Math.random() < 0.5 ? -1 : 1;
    this.bus.emit('hit', { kart: this, kind, source });
    return true;
  }

  cancelDrift() {
    const d = this.drift;
    if (d.active) this.bus.emit('driftEnd', { kart: this, tier: 0 });
    d.active = false; d.pending = 0; d.charge = 0; d.tier = 0;
  }

  releaseDrift() {
    const d = this.drift, tier = d.tier;
    d.active = false; d.pending = 0; d.charge = 0; d.tier = 0;
    this.bus.emit('driftEnd', { kart: this, tier });
    if (tier > 0) { const t = DRIFT_TIERS[tier - 1]; this.addBoost(t.time, t.power, 'turbo' + tier); }
  }

  readBody() {
    const p = this.body.translation(), v = this.body.linvel();
    this.pos.set(p.x, p.y, p.z); this.vel.set(v.x, v.y, v.z);
  }
  writeVel() { this.body.setLinvel(this.vel, true); this.setVel.copy(this.vel); }

  /** Called before the Rapier step. */
  update(dt) {
    this.prevPos.copy(this.pos); this.prevQuat.copy(this.quat);
    this.tickTimers(dt);
    if (this.state === 'respawn') { this.updateRespawn(dt); this.updateQuat(dt); return; }

    const inp = this.input, ctl = this.controllable;
    const steerIn = ctl ? clamp(inp.steer, -1, 1) : 0;
    this.steer = approach(this.steer, steerIn, dt * (Math.sign(steerIn) !== Math.sign(this.steer) ? 11 : 7.5));

    this.probeGround(dt);

    // Split velocity along the kart's heading
    F.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); R.set(-F.z, 0, F.x);
    let fwd = this.vel.x * F.x + this.vel.z * F.z;
    let side = this.vel.x * R.x + this.vel.z * R.z;

    if (this.grounded) {
      this.updateDrift(dt, fwd);
      fwd = this.updateEngine(dt, fwd);
      side *= Math.exp(-(this.drift.active ? 4.2 : this.state !== 'normal' ? 1.6 : 9.5) * dt);
    } else {
      fwd = this.updateAir(dt, fwd);
      side *= Math.exp(-0.6 * dt);
    }
    this.updateYaw(dt, fwd);
    this.speed = fwd; this.side = side;

    // Recompose with the new heading: grip turns momentum, the rest slides
    const F2x = Math.sin(this.yaw), F2z = Math.cos(this.yaw);
    const wx = F.x * fwd + R.x * side, wz = F.z * fwd + R.z * side;
    const f2 = wx * F2x + wz * F2z, s2 = wx * -F2z + wz * F2x;
    // Keep magnitude when turning on the ground so steering never feels like braking
    const keep = this.grounded && this.state === 'normal' ? Math.sign(fwd) * Math.sqrt(Math.max(0, fwd * fwd + side * side - s2 * s2)) : f2;
    const fv = lerp(f2, keep || 0, 0.9);
    this.vel.x = F2x * fv - F2z * s2; this.vel.z = F2z * fv + F2x * s2;

    this.updateVertical(dt);
    this.handleJump(dt);
    this.writeVel();
    this.updateQuat(dt);
  }

  tickTimers(dt) {
    const dec = (k) => { if (this[k] > 0) this[k] = Math.max(0, this[k] - dt); };
    dec('invuln'); dec('goo'); dec('jumpLock'); dec('landing'); dec('stall');
    if (this.star > 0) { this.star -= dt; if (this.star <= 0) { this.star = 0; this.bus.emit('starEnd', { kart: this }); } }
    if (this.shield > 0) { this.shield -= dt; if (this.shield <= 0) { this.shield = 0; this.bus.emit('shieldEnd', { kart: this }); } }
    const b = this.boost;
    b.age = (b.age ?? 9) + dt;
    if (b.time > 0) { b.time -= dt; if (b.time <= 0) { b.time = 0; b.power = 1; } }
    if ((this.state === 'spin' || this.state === 'tumble')) {
      this.stateTime -= dt;
      if (this.stateTime <= 0) { this.state = 'normal'; this.invuln = 1.6; }
    }
  }

  probeGround(dt) {
    const d = this.physics.groundRay(this.pos.x, this.pos.y + 0.8, this.pos.z, 30);
    const h = this.physics.hit;
    this.groundDist = d < 0 ? 99 : d - 0.8;
    const was = this.grounded;
    if (d >= 0 && this.jumpLock <= 0) {
      const gap = this.groundDist - RIDE;
      const slopeVy = -(h.nx * this.vel.x + h.nz * this.vel.z) / h.ny;
      if (was) this.grounded = gap < 0.45 && this.baseVy - slopeVy < 5.2;
      else this.grounded = gap < 0.08 && this.vel.y - slopeVy < 1.5;
      if (this.grounded) { this.slopeVy = slopeVy; this.gnx = h.nx; this.gny = h.ny; this.gnz = h.nz; }
    } else if (d < 0) this.grounded = false;
    if (this.grounded && !was) this.onLand();
    if (!this.grounded && was) { this.vel.y = this.baseVy ?? 0; this.airTime = 0; this.takeoffVy = this.vel.y; this.takeoffRamp = this.ramp; }
    if (!this.grounded) this.airTime += dt; else this.ramp = this.track.rampAt(this.loc);
  }

  onLand() {
    const v = Math.max(0, (this.slopeVy ?? 0) - this.vel.y);
    if (this.airTime > 0.18) { this.landing = 0.28; this.landV = v; this.bus.emit('land', { kart: this, impact: v, air: this.airTime }); }
    if (v > 17 && this.state === 'normal' && !this.trick.ready) { this.vel.x *= 0.9; this.vel.z *= 0.9; }
    if (this.trick.ready && this.state === 'normal') { this.addBoost(0.85, 1.24, 'trick'); }
    this.trick.ready = false;
    this.airTime = 0;
  }

  updateEngine(dt, v) {
    const inp = this.input, max = this.maxSpeed;
    if (this.frozen) return approach(v, 0, 30 * dt);
    if (this.state !== 'normal') return approach(v, 0, (this.state === 'spin' ? 17 : 10) * dt);
    if (this.stall > 0) return approach(v, 0, 25 * dt);
    const slope = this.gny != null ? -(this.gnx * Math.sin(this.yaw) + this.gnz * Math.cos(this.yaw)) : 0;
    v -= slope * 5 * dt;
    if (this.boost.time > 0 && inp.brake < 0.5) {
      if (v < max) return Math.min(max, v + 62 * dt);
    }
    if (inp.throttle > 0 && inp.brake <= 0) {
      if (v < 0) return v + 34 * dt;
      if (v < max) {
        const t = saturate(v / max);
        return Math.min(max, v + this.accel * inp.throttle * (1.12 - t * t * t) * dt);
      }
      return Math.max(max, v - (this.surface.off || this.goo > 0 ? 26 : 9) * dt);
    }
    if (inp.brake > 0) {
      if (v > 0.5) return Math.max(0, v - 34 * inp.brake * dt);
      return Math.max(-9, v - 12 * inp.brake * dt);
    }
    return approach(v, 0, (this.surface.off ? 14 : 7) * dt);
  }

  updateDrift(dt, v) {
    const d = this.drift, inp = this.input;
    if (!this.controllable || this.goo > 0) { if (d.active || d.pending) this.cancelDrift(); return; }
    if (!inp.drift) { this.driftHeld = false; d.pending = 0; if (d.active) this.releaseDrift(); return; }
    if (!d.active) {
      if (!this.driftHeld && v > 10) { // fresh press: hop, then the drift locks in on landing
        this.driftHeld = true; d.pending = 0.55;
        this.vel.y = Math.max(this.vel.y, 0) + 3.4; this.hop = 0.24; this.jumpLock = 0.1; this.grounded = false; this.airTime = 0;
        this.bus.emit('hop', { kart: this });
        return;
      }
      if (d.pending > 0) {
        d.pending -= dt;
        if (Math.abs(inp.steer) > 0.2 && v > 11) {
          d.active = true; d.dir = Math.sign(inp.steer); d.charge = 0; d.tier = 0; d.pending = 0;
          this.bus.emit('driftStart', { kart: this });
        }
      }
      return;
    }
    if (v < 9.5 || inp.brake > 0.5) { this.cancelDrift(); return; }
    const into = this.steer * d.dir; // +1 = holding into the corner
    d.charge += dt * (0.78 + 0.55 * Math.max(0, into)) * this.driftRate * (this.surface.off ? 0.6 : 1);
    let tier = 0;
    for (let i = 0; i < DRIFT_TIERS.length; i++) if (d.charge >= DRIFT_TIERS[i].charge) tier = i + 1;
    if (tier > d.tier) { d.tier = tier; this.bus.emit('driftTier', { kart: this, tier }); }
  }

  updateYaw(dt, v) {
    const sgn = v < -0.5 ? -1 : 1, av = Math.abs(v);
    let rate = 0;
    if (this.state !== 'normal') rate = 0;
    else if (this.drift.active) {
      const d = this.drift;
      rate = d.dir * (0.93 + 0.66 * this.steer * d.dir) * this.turn * smoothstep(5, 18, av);
    } else if (this.grounded) {
      const low = smoothstep(0.3, 7, av);
      const hi = lerp(1.95, 1.18, smoothstep(9, 33, av));
      rate = this.steer * low * hi * this.turn * (this.surface.off ? 0.9 : 1) * sgn;
    } else rate = this.steer * 0.85; // air control
    this.yawRate = damp(this.yawRate ?? 0, rate, 16, dt);
    this.yaw = wrapAngle(this.yaw - this.yawRate * dt);
    const want = this.drift.active ? this.drift.dir * (0.34 + 0.12 * this.steer * this.drift.dir) : 0;
    this.drift.angle = damp(this.drift.angle, want, this.drift.active ? 9 : 7, dt);
  }

  updateAir(dt, v) {
    const inp = this.input;
    if (!this.controllable) return v * Math.exp(-0.4 * dt);
    // Sideways nudge + dive / float
    const push = this.steer * 7 * dt;
    this.vel.x += -Math.cos(this.yaw) * push; this.vel.z += Math.sin(this.yaw) * push;
    if (inp.throttle > 0 && v < this.maxSpeed) v += 5 * dt;
    if (inp.brake > 0) v -= 8 * dt;
    return v;
  }

  updateVertical(dt) {
    if (this.grounded) {
      const gap = this.groundDist - RIDE;
      this.baseVy = this.slopeVy ?? 0; // slope following only; the ride-height correction is kept out of take-off speed
      this.vel.y = this.baseVy - clamp(gap * 16, -14, 14);
    } else {
      const dive = this.controllable && this.input.brake > 0 ? 1.35 : 1;
      this.vel.y = Math.max(-46, this.vel.y - GRAVITY * dive * dt);
    }
  }

  handleJump(dt) {
    const inp = this.input;
    if (inp.jump) this.jumpBuffer = 0.14;
    inp.jump = false;
    if (this.jumpBuffer <= 0) return;
    this.jumpBuffer -= dt;
    if (!this.controllable) return;
    const ramp = this.grounded ? this.ramp : (this.airTime < 0.32 ? this.takeoffRamp : null);
    if (ramp && !this.trick.ready && Math.abs(this.speed) > 12) {
      this.jumpBuffer = 0;
      this.trick.ready = true; this.trick.time = 0.62; this.trick.dir = this.steer < -0.1 ? -1 : 1; this.trick.axis = Math.floor(Math.random() * 3);
      if (this.grounded) { this.vel.y = Math.max(this.vel.y, 0) + 4.5; this.grounded = false; this.jumpLock = 0.16; this.airTime = 0; this.takeoffRamp = ramp; }
      this.bus.emit('trick', { kart: this });
      return;
    }
    if (this.grounded && this.jumpLock <= 0) {
      this.jumpBuffer = 0; this.jumpLock = 0.14; this.grounded = false; this.airTime = 0; this.takeoffRamp = null;
      this.vel.y = Math.max(0, this.slopeVy ?? 0) + 8.2;
      this.bus.emit('jump', { kart: this });
    }
  }

  bounce(vy) {
    if (this.remote || this.state === 'respawn') return;
    this.vel.y = vy; this.grounded = false; this.jumpLock = 0.2; this.airTime = 0;
    this.takeoffRamp = { bounce: true };
    this.writeVel();
    this.bus.emit('bounce', { kart: this });
  }

  /** Called after the Rapier step: read contacts back and update track progress. */
  postStep(dt) {
    if (this.state === 'respawn') return;
    this.readBody();
    const dx = this.vel.x - this.setVel.x, dz = this.vel.z - this.setVel.z;
    const impact = Math.hypot(dx, dz);
    this.bumpCool = Math.max(0, (this.bumpCool ?? 0) - dt);
    if (impact > 2.2 && this.bumpCool <= 0) {
      this.bumpCool = 0.22;
      this.bus.emit('bump', { kart: this, impact, nx: dx / impact, nz: dz / impact });
      if (impact > 13 && this.drift.active) this.cancelDrift();
    }
    // Ease the nose along a wall instead of grinding into it
    if (impact > 0.6 && this.state === 'normal' && Math.abs(this.speed) > 4) {
      const want = Math.atan2(this.vel.x, this.vel.z), diff = wrapAngle(want - this.yaw);
      if (Math.abs(diff) < 1.3) this.yaw = wrapAngle(this.yaw + diff * Math.min(1, dt * 7));
    }
    this.track.locate(this.pos, this.loc);
    this.surface = this.track.surfaceAt(this.loc);
    if (this.trick.time > 0) this.trick.time -= dt;
  }

  respawn(reason = 'fall') {
    if (this.state === 'respawn') return;
    this.cancelDrift();
    this.state = 'respawn'; this.stateTime = 1.15; this.stateLen = 1.15;
    this.boost.time = 0; this.goo = 0; this.trick.ready = false; this.star = 0;
    this.offTime = 0; this.stuck = 0;
    const m = this.track.main;
    // Come back slightly before where we left, but never in front of an open gap
    let s = this.loc.s - 4;
    for (const r of this.track.ramps) {
      if (r.path !== m || !r.gap) continue;
      const d = loopDelta(r.s, s, m.length);
      if (d > -25 && d < r.len + r.gap + 12) s = r.s + r.len + r.gap + 9;
    }
    this.respawnS = s;
    this.bus.emit('respawn', { kart: this, reason });
    this.respawnLat = clamp(this.loc.lateral * 0.3, -3, 3);
    this.placed = false;
  }

  updateRespawn(dt) {
    this.stateTime -= dt;
    if (!this.placed && this.stateTime < 0.72) {
      const m = this.track.main;
      this.placed = true;
      m.at(this.respawnS, this.respawnLat, 3.2, this.pos);
      this.yaw = m.yaw(this.respawnS); this.up.set(0, 1, 0);
      this.vel.set(0, 0, 0); this.steer = 0; this.yawRate = 0; this.drift.angle = 0;
      this.body.setTranslation(this.pos, true); this.writeVel();
      this.prevPos.copy(this.pos);
      this.loc.i = m.index(this.respawnS); this.loc.branch = null;
      this.track.locate(this.pos, this.loc);
      this.updateQuat(1); this.prevQuat.copy(this.quat);
      this.bus.emit('respawned', { kart: this });
    }
    if (this.stateTime <= 0) {
      this.state = 'normal'; this.invuln = 1.8; this.grounded = false; this.jumpLock = 0; this.airTime = 0;
      const f = 8; this.vel.set(Math.sin(this.yaw) * f, 0, Math.cos(this.yaw) * f); this.writeVel();
    } else { this.vel.set(0, 0, 0); this.writeVel(); }
  }

  /** Orientation basis = smoothed ground normal + heading. */
  updateQuat(dt) {
    if (this.grounded && this.gny != null) UP.set(this.gnx, this.gny, this.gnz); else UP.set(0, 1, 0);
    this.up.lerp(UP, 1 - Math.exp(-(this.grounded ? 14 : 2.2) * dt)).normalize();
    F.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    R.crossVectors(this.up, F).normalize();
    F.crossVectors(R, this.up);
    M.makeBasis(R, this.up, F);
    this.quat.setFromRotationMatrix(M);
  }
}
