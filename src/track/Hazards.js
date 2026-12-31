import { Vector3 } from 'three';
import { Rng, loopDelta, mod } from '../core/MathUtils.js';

const near = (k, pos, r, h = 1.7) => {
  const dx = k.pos.x - pos.x, dz = k.pos.z - pos.z;
  return dx * dx + dz * dz < r * r && k.pos.y - pos.y < h && k.pos.y - pos.y > -2;
};

/** Scuttling crab, sweeper bot or rolling log: crosses the road on a sine. Jumpable. */
class Crosser {
  constructor(d, race) {
    this.type = d.type; this.s = d.s; this.d = d; this.path = race.track.main;
    this.r = d.type === 'log' ? 1.7 : 1.45; this.t = d.phase ?? 0;
    this.pos = new Vector3(); this.lat = 0; this.step(0);
  }
  latAt(t) { return Math.sin(t * this.d.speed * 2) * this.d.amp; }
  step(dt) {
    this.t += dt; const p = this.lat;
    this.lat = this.latAt(this.t); this.vLat = dt ? (this.lat - p) / dt : 0;
    this.path.at(this.s, this.lat, 0, this.pos);
  }
  update(dt, race) {
    this.step(dt);
    for (const k of race.karts) if (near(k, this.pos, this.r + 0.65)) {
      if (k.star > 0) { if (!this.kicked) { this.kicked = 2; race.bus.emit('hazardSmash', { hazard: this }); } } else if (!this.kicked) k.hit('spin');
    }
    if (this.kicked) { this.kicked -= dt; if (this.kicked <= 0) this.kicked = 0; }
  }
  threat(eta) { return this.kicked ? null : { lat: this.latAt(this.t + Math.max(0, eta)), r: this.r + 0.55, v: this.vLat }; }
}

/** Laser gate that blocks one half of the road, then the other. */
class Gate {
  constructor(d, race) {
    this.type = 'gate'; this.s = d.s; this.d = d; this.path = race.track.main;
    this.t = d.phase ?? 0; this.w = this.path.halfWidth(this.s) + 1; this.pos = this.path.at(this.s, 0); this.side = 1; this.on = false;
  }
  stateAt(t) {
    const p = mod(t, this.d.period * 2), half = this.d.period;
    const side = p < half ? 1 : -1, local = p % half;
    return { side, on: local > 0.75, warn: local <= 0.75 };
  }
  update(dt, race) {
    this.t += dt; Object.assign(this, this.stateAt(this.t));
    if (!this.on) return;
    for (const k of race.karts) {
      if (k.loc.branch || Math.abs(loopDelta(this.s, k.loc.s, race.track.length)) > 0.9) continue;
      if (k.loc.lateral * this.side > -0.2 && k.loc.height < 2.6 && k.loc.height > -1) k.hit('spin');
    }
  }
  threat(eta) { const s = this.stateAt(this.t + Math.max(0, eta)); return { lat: s.side * this.w * 0.5, r: this.w * 0.5 }; }
}

/** Rock from the crater: shadow warning, impact blast, then a smouldering boulder. */
class Meteor {
  constructor(d, race) {
    this.type = 'meteor'; this.d = d; this.s0 = d.s; this.s = d.s; this.path = race.track.main;
    this.seed = race.seed + Math.round(d.s * 97); this.cycle = 0; // same rocks in every browser
    this.t = d.phase ?? 0; this.pos = new Vector3(); this.lat = 0; this.hitDone = true; this.pick();
  }
  static FALL = 1.35; static REST = 1.3;
  pick() { const r = new Rng(this.seed + this.cycle++ * 7919); r.next(); this.lat = r.range(-this.d.spread, this.d.spread); this.s = this.s0 + r.range(-9, 9); this.path.at(this.s, this.lat, 0, this.pos); this.hitDone = false; }
  update(dt, race) {
    this.t += dt;
    if (this.t > this.d.period) { this.t -= this.d.period; this.pick(); }
    this.phase = this.t < Meteor.FALL ? 'fall' : this.t < Meteor.FALL + Meteor.REST ? 'rest' : 'gone';
    if (this.phase === 'rest') {
      if (!this.hitDone) {
        this.hitDone = true;
        race.bus.emit('explosion', { pos: this.pos.clone(), radius: 4, type: 'meteor' });
        for (const k of race.karts) if (near(k, this.pos, 3.4, 4)) k.hit('tumble');
      } else for (const k of race.karts) if (near(k, this.pos, 2.0, 2)) k.hit('spin');
    }
  }
  threat() { return this.phase === 'gone' ? null : { lat: this.lat, r: 2.4 }; }
}

/** Lava vent: rumble, then a column of fire. */
class Geyser {
  constructor(d, race) {
    this.type = 'geyser'; this.d = d; this.s = d.s; this.lat = d.lat; this.path = race.track.main;
    this.t = d.phase ?? 0; this.pos = this.path.at(this.s, this.lat, 0); this.phase = 'idle';
  }
  phaseAt(t) { const p = mod(t, this.d.period); return p > this.d.period - 1.3 ? 'erupt' : p > this.d.period - 2.2 ? 'warn' : 'idle'; }
  update(dt, race) {
    const was = this.phase; this.t += dt; this.phase = this.phaseAt(this.t);
    if (this.phase === 'erupt') {
      if (was !== 'erupt') race.bus.emit('geyser', { pos: this.pos });
      for (const k of race.karts) if (near(k, this.pos, 2.5, 7)) k.hit('tumble');
    }
  }
  threat(eta) { return this.phaseAt(this.t + Math.max(0, eta)) === 'idle' ? null : { lat: this.lat, r: 2.6 }; }
}

/** Springy fungus: launches karts, and a jump press in the air scores a trick boost. */
class Mushroom {
  constructor(d, race) { this.type = 'mushroom'; this.s = d.s; this.lat = d.lat; this.path = race.track.main; this.pos = this.path.at(d.s, d.lat, 0); this.squash = 0; }
  update(dt, race) {
    this.squash = Math.max(0, this.squash - dt * 2);
    for (const k of race.karts) if (k.grounded && k.jumpLock <= 0 && near(k, this.pos, 2.1)) { k.bounce(12.5); this.squash = 1; }
  }
  threat() { return null; }
}

const TYPES = { crab: Crosser, bot: Crosser, log: Crosser, gate: Gate, meteor: Meteor, geyser: Geyser, mushroom: Mushroom };

export class HazardSystem {
  constructor(race) { this.list = race.track.hazardDefs.map((d) => new TYPES[d.type](d, race)); this.race = race; }
  update(dt) { for (const h of this.list) h.update(dt, this.race); }
}
