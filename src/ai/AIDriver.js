import { Vector3 } from 'three';
import { clamp, damp, loopDelta, wrapAngle } from '../core/MathUtils.js';

const T = new Vector3();
const gap0 = (t, loc) => loc.lateral - t.lat;

/**
 * Drives a Kart through the same `input` object the keyboard writes to, so the
 * AI has exactly the player's physics, drift charge and items.
 */
export class AIDriver {
  constructor(kart, race, { skill = 0.7, rng }) {
    this.kart = kart; this.race = race; this.skill = skill; this.rng = rng;
    this.bias = rng.range(-1, 1) * (1.15 - skill * 0.6); // preferred lane
    this.lane = 0; this.wobble = rng.range(0, 10);
    this.itemDelay = 0; this.hadItem = null;
    this.reverse = 0; this.stuckTime = 0; this.strikes = 0;
    this.driftCool = 0; this.branchPlan = null; this.trickRoll = 1;
    this.avoid = 0;
  }

  update(dt) {
    const k = this.kart, r = this.race, inp = k.input, track = r.track, m = track.main;
    inp.throttle = 1; inp.brake = 0; inp.drift = false; inp.item = false; inp.itemBack = false;
    if (k.state !== 'normal') { this.drifting = false; this.stuckTime = 0; return; }
    const v = Math.max(6, Math.abs(k.speed)), loc = k.loc;
    this.wobble += dt;
    this.driftCool -= dt;

    const look = 7 + v * 0.5;
    this.planBranch(loc, m);
    const target = this.pickTarget(loc, look, v, dt, m, track);
    const dx = target.x - k.pos.x, dz = target.z - k.pos.z;
    const base = k.drift.active ? k.yaw + wrapAngle(Math.atan2(k.vel.x, k.vel.z) - k.yaw) * 0.5 : k.yaw;
    const err = wrapAngle(base - Math.atan2(dx, dz)); // + = need to go right

    if (this.recover(dt, err)) return;

    // Corner anticipation
    const onBranch = !!loc.branch;
    const s = loc.path === m ? loc.s : loc.ps;
    const ahead = loc.path.headingChange(s + 3, 14 + v * 0.8);
    const near = loc.path.headingChange(s + 1, 11);

    if (k.drift.active) {
      const d = k.drift.dir;
      const wantRate = err * 3.1;
      inp.steer = clamp(((wantRate * d) / k.turn - 0.93) / 0.66, -1, 1) * d;
      const keep = near * d > 0.1 || (k.drift.charge > 0.5 && k.drift.tier < 1 && err * d > -0.12);
      const milk = this.skill > 0.6 && k.drift.tier >= 1 && k.drift.charge > 1.6 && k.drift.tier < 2 && err * d > -0.05;
      inp.drift = (keep || milk) && err * d > -0.4;
      if (!inp.drift) this.driftCool = 0.35;
    } else {
      inp.steer = clamp(err * 3.3, -1, 1);
      const threshold = 0.8 - this.skill * 0.25;
      if (this.driftCool <= 0 && k.grounded && v > 17 && Math.abs(ahead) > threshold && Math.abs(near) > 0.12 && !k.surface.off && !onBranch) {
        inp.drift = true; inp.steer = Math.sign(ahead);
      } else if (k.drift.pending > 0 && Math.abs(ahead) > threshold * 0.7) {
        inp.drift = true; inp.steer = Math.sign(ahead);
      }
    }
    // Lift or brake only when the nose is badly off line
    if (Math.abs(err) > 0.75 && v > 15) inp.throttle = 0;
    if (Math.abs(err) > 1.15 && v > 12) inp.brake = 0.6;

    this.tricks();
    this.useItems(dt, ahead);
  }

  planBranch(loc, m) {
    const k = this.kart;
    if (loc.branch) { this.branchPlan = loc.branch; return; }
    let nearAny = false;
    for (const b of this.race.track.branches) {
      const d = loopDelta(loc.s, b.s0, m.length);
      if (d > -40 && d < 60) {
        nearAny = true;
        if (this.rolled !== b && d > 20) {
          this.rolled = b;
          this.branchPlan = this.rng.next() < (this.forceBranch ?? (this.skill * 0.35 + (k.item === 'fizz' ? 0.3 : 0)) * (b.def.nerve ?? 1)) ? b : null;
        }
      }
    }
    if (!nearAny) { this.rolled = null; this.branchPlan = null; }
  }

  pickTarget(loc, look, v, dt, m, track) {
    const b = this.branchPlan;
    if (b) {
      const bp = b.path;
      const on = loc.branch === b;
      const d = on ? loc.ps + look : look - loopDelta(loc.s, b.s0, m.length);
      if (on && d > bp.length) return m.at(b.s1 + (d - bp.length), 0, 0, T);
      if (d > 0) return bp.at(Math.min(d, bp.length), 0, 0, T);
      return m.at(loc.s + look, b.def.fromLat * 0.8, 0, T);
    }
    const s = loc.s + look;
    const w = m.halfWidth(s);
    const line = this.race.line.at(s);
    let lat = line * (0.55 + this.skill * 0.42) + this.bias * w * 0.32 + Math.sin(this.wobble * 0.7) * (1 - this.skill) * 1.4;
    if (this.race.phaseTime < 3.5) lat = loc.lateral * 0.7 + lat * 0.3; // hold lanes off the grid
    this.avoid = damp(this.avoid, this.avoidance(loc, v, lat, w, m, track), 5, dt);
    lat = clamp(lat + this.avoid, -(w - 1.3), w - 1.3);
    return m.at(s, lat, 0, T);
  }

  /** Lateral shift that steers round karts, traps, props and moving hazards ahead. */
  avoidance(loc, v, lat, w, m, track) {
    const L = track.length, k = this.kart;
    let shift = 0, best = 1e9;
    const consider = (s, olat, r, range, drift = 0) => {
      const d = loopDelta(loc.s, s, L);
      if (d < 0.5 || d > range || d > best) return;
      const at = loc.lateral + (lat - loc.lateral) * clamp(d / 18, 0, 1);
      const gap = at - olat, need = r + 1.35;
      if (Math.abs(gap) < need) {
        let dir = drift ? -Math.sign(drift) : Math.sign(gap) || 1; // pass behind anything that is crossing
        if (Math.abs(olat + dir * need) > w - 0.8) dir = -dir;
        shift = olat + dir * need - lat; best = d;
      }
    };
    if (!(k.star > 0)) {
      const reach = 14 + v * 0.75;
      for (const h of this.race.hazards.list) {
        const t = h.threat(loopDelta(loc.s, h.s, L) / v);
        if (t && this.skill > 0.3) consider(h.s, t.lat, t.r, reach, Math.abs(gap0(t, loc)) < 2 ? t.v : 0);
      }
      for (const g of this.race.items.traps) if (g.path === m) consider(g.s, g.lat, g.r, reach * (0.6 + this.skill * 0.4));
      for (const o of track.solids) consider(o.s, o.lat, o.r, reach);
      for (const o of this.race.karts) {
        if (o === k || o.loc.branch || o.speed > k.speed + 1.5) continue;
        consider(o.loc.s, o.loc.lateral, 1.1, 11);
      }
    }
    return shift;
  }

  tricks() {
    const k = this.kart;
    if (k.grounded && k.ramp) {
      const p = loopDelta(k.ramp.s, k.loc.ps, k.loc.path.length) / k.ramp.len;
      if (this.trickRoll === 1) this.trickRoll = this.rng.next() * 0.99;
      if (p > 0.72 && this.trickRoll < this.skill) { k.input.jump = true; this.trickRoll = 0.999; }
    } else if (k.grounded) this.trickRoll = 1;
  }

  recover(dt, err) {
    const k = this.kart, inp = k.input;
    if (this.race.phase !== 'racing' && this.race.phase !== 'over') return false;
    if (this.reverse > 0) {
      this.reverse -= dt;
      inp.throttle = 0; inp.brake = 1; inp.steer = -Math.sign(err) || 1; inp.drift = false;
      return true;
    }
    if (Math.abs(k.speed) < 3.5 && k.grounded) this.stuckTime += dt; else { this.stuckTime = 0; if (k.speed > 14) this.strikes = 0; }
    if (this.stuckTime > 1.1) {
      this.stuckTime = 0; this.strikes++; this.branchPlan = null;
      if (this.strikes > 2) { this.strikes = 0; k.respawn('stuck'); } else this.reverse = 0.9;
    }
    return false;
  }

  useItems(dt, ahead) {
    const k = this.kart, r = this.race;
    if (!k.item) { this.hadItem = null; return; }
    if (this.hadItem !== k.item) { this.hadItem = k.item; this.itemDelay = this.rng.range(0.8, 4.2 - this.skill * 1.6); this.held = 0; }
    this.itemDelay -= dt; this.held += dt;
    if (this.itemDelay > 0 || r.phase !== 'racing') return;
    const L = r.track.length;
    let front = 1e9, back = 1e9, frontLat = 9;
    for (const o of r.karts) {
      if (o === k) continue;
      const d = o.dist - k.dist;
      if (d > 0 && d < front) { front = d; frontLat = Math.abs(o.loc.lateral - k.loc.lateral); }
      if (d <= 0 && -d < back) back = -d;
    }
    const straight = Math.abs(ahead) < 0.35;
    const use = (backwards = false) => { k.input.item = true; k.input.itemBack = backwards; this.itemDelay = this.rng.range(0.7, 2.2); };
    switch (k.item) {
      case 'fizz': if ((straight && k.boost.time <= 0 && k.grounded) || k.surface.off) use(); break;
      case 'prism': use(); break;
      case 'bubble': if (k.incoming > 0 || this.held > 3) use(); break;
      case 'hornet': if (k.rank > 1 && front < L * 0.5) use(); else if (this.held > 9) use(); break;
      case 'melon': if (front > 9 && front < 34 && frontLat < 4.5 && straight) use(); else if (back < 14 && this.held > 5) use(true); break;
      case 'goo': if (back < 22 || this.held > 7) use(); break;
      case 'orbs':
        if (!k.orbs) use();
        else if (front > 6 && front < 26 && frontLat < 2.2 && straight && this.rng.next() < 0.05 + this.skill * 0.1) use();
        break;
      default: use();
    }
  }
}
