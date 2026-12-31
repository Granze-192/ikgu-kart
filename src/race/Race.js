import { EventBus } from '../core/EventBus.js';
import { Rng, clamp, damp, loopDelta } from '../core/MathUtils.js';
import { PhysicsWorld } from '../physics/PhysicsWorld.js';
import { Track } from '../track/Track.js';
import { HazardSystem } from '../track/Hazards.js';
import { Kart } from '../vehicle/Kart.js';
import { AIDriver } from '../ai/AIDriver.js';
import { RacingLine } from '../ai/RacingLine.js';
import { ItemSystem } from '../items/ItemSystem.js';
import { combinedStats, difficultyById } from '../data/roster.js';

export const STEP = 1 / 60;
const COUNTDOWN = 3.6;

/**
 * One race, simulated at a fixed 60 Hz with no knowledge of rendering.
 * phase: intro -> countdown -> racing -> over
 */
export class Race {
  constructor({ trackDef, mode = 'race', difficulty = 'normal', entrants, seed = Date.now(), track = null, online = false }) {
    this.mode = mode; this.trackDef = trackDef; this.bus = new EventBus(); this.rng = new Rng(seed); this.seed = seed;
    this.online = online; this.net = null; this.clock = 0; // clock: seconds since the countdown began
    this.diff = difficultyById(difficulty); this.pace = this.diff.pace;
    this.track = track ?? new Track(trackDef);
    this.laps = mode === 'free' ? Infinity : trackDef.laps;
    this.itemsEnabled = mode !== 'time';
    this.physics = new PhysicsWorld();
    this.physics.addTrack(this.track);
    this.line = new RacingLine(this.track.main);
    this.karts = entrants.map((e, i) => new Kart({
      id: i, physics: this.physics, track: this.track, stats: combinedStats(e.driver, e.kart), pace: this.pace,
      slot: this.track.gridSlot(i), bus: this.bus, driver: e.driver, kartDef: e.kart, isPlayer: !!e.isPlayer, remote: !!e.remote, human: e.human, name: e.name,
    }));
    this.player = this.karts.find((k) => k.isPlayer) ?? null;
    this.ai = this.karts.filter((k) => !k.isPlayer && !k.remote).map((k) => {
      const skill = clamp(this.diff.skill + this.rng.range(-0.14, 0.1), 0.2, 1);
      return new AIDriver(k, this, { skill, rng: this.rng });
    });
    this.autopilot = null;
    this.items = new ItemSystem(this);
    this.hazards = new HazardSystem(this);
    if (mode === 'time' && this.player) { this.player.item = 'fizz'; this.player.itemCount = 3; }
    this.phase = 'intro'; this.phaseTime = 0; this.time = 0; this.countdown = COUNTDOWN; this.lastCount = 4;
    this.finishers = []; this.throttleHeld = -1; this.overTimer = 0;
    this.updateRanks();
  }

  beginCountdown() { if (this.phase === 'intro') { this.phase = 'countdown'; this.phaseTime = 0; } }

  update() {
    const dt = STEP;
    this.phaseTime += dt;
    if (this.phase === 'intro') { if (!this.online) this.hazards.update(dt); return; }
    this.clock += dt;
    if (this.phase === 'countdown') this.updateCountdown(dt);
    else this.time += dt;

    for (const a of this.ai) a.update(dt);
    if (this.autopilot) this.autopilot.update(dt);
    for (const k of this.karts) if (k.remote) this.net?.drive(k, dt); else k.update(dt);
    this.physics.step();
    for (const k of this.karts) if (k.remote) this.net?.settle(k); else k.postStep(dt);
    this.hazards.update(dt);
    if (this.phase !== 'countdown') {
      this.items.update(dt);
      for (const k of this.karts) if (!k.remote) { this.trackFeatures(k, dt); this.progress(k, dt); }
      this.contacts();
      this.slipstream(dt);
      this.updateRanks();
      this.paceControl(dt);
      if (this.online) this.net?.checkOver(dt); else this.checkEnd(dt);
    }
  }

  updateCountdown(dt) {
    this.countdown -= dt;
    const n = Math.ceil(this.countdown);
    if (n < this.lastCount && n > 0 && n <= 3) { this.lastCount = n; this.bus.emit('count', { n }); }
    if (this.player) {
      if (this.player.input.throttle > 0) { if (this.throttleHeld < 0) this.throttleHeld = this.countdown; } else this.throttleHeld = -1;
    }
    if (this.countdown <= 0) {
      this.phase = 'racing'; this.phaseTime = 0; this.time = 0;
      for (const k of this.karts) k.frozen = false;
      this.bus.emit('go', {});
      // Rocket start: begin holding the throttle just after the "1"
      if (this.player && this.throttleHeld > 0) {
        const h = this.throttleHeld;
        if (h > 0.12 && h < 1.05) { this.player.addBoost(h > 0.35 && h < 0.85 ? 1.3 : 0.75, 1.28, 'start'); this.bus.emit('rocketStart', { perfect: h > 0.35 && h < 0.85 }); }
      }
      for (const a of this.ai) if (this.rng.next() < a.skill * 0.6) a.kart.addBoost(this.rng.range(0.3, 1), 1.24, 'start');
    }
  }

  trackFeatures(k, dt) {
    const pad = k.grounded && k.state === 'normal' ? this.track.padAt(k.loc) : null;
    if (pad && k.lastPad !== pad) { k.addBoost(1.05, 1.34, 'pad'); }
    k.lastPad = pad;

    // Fell off, left the corridor or got wedged
    const over = Math.abs(k.loc.lateral) - (k.loc.lateral < 0 ? k.loc.path.halfL(k.loc.pi) : k.loc.path.halfR(k.loc.pi));
    if (k.state !== 'respawn') {
      if (k.loc.height < -4.5) k.respawn('fall');
      else if (over > 1.2) { k.offTime += dt; if (k.offTime > 0.8 || over > 14) k.respawn('off'); } else k.offTime = 0;
      if (k.airTime > 4.5) k.respawn('fall');
    }
    // Anti-stuck: trying to drive but making no headway
    if (k.state === 'normal' && !k.frozen && !k.finished && (k.input.throttle > 0 || !k.isPlayer)) {
      if (k.stuckBest == null || k.dist > k.stuckBest + 4 || (k.isPlayer && k.dist < k.stuckBest - 9)) { k.stuckBest = k.dist; k.stuck = 0; } else k.stuck += dt;
      if (k.stuck > (k.isPlayer ? 3.2 : 5)) { k.stuckBest = null; k.stuck = 0; k.respawn('stuck'); }
    } else if (k.isPlayer) k.stuck = 0;
    // Wrong way
    const m = this.track.main, i = k.loc.i;
    const along = k.vel.x * m.tx[i] + k.vel.z * m.tz[i];
    k.wrongWay = !k.loc.branch && along < -4 && k.state === 'normal' ? k.wrongWay + dt : 0;
  }

  progress(k, dt) {
    const L = this.track.length, ds = loopDelta(k.lastS, k.loc.s, L);
    k.dist += ds;
    if (ds > 0 && ds < 80) {
      const cps = this.track.checkpoints, K = cps.length;
      // A checkpoint counts when the progress interval sweeps over it, in order
      for (let guard = 0; guard < 4; guard++) {
        const c = cps[k.nextCp];
        const d = loopDelta(k.lastS, c, L);
        if (!(d > 0 && d <= ds) && !(d <= 0 && d > -30)) break;
        if (k.nextCp === 0) this.crossLine(k, d, ds, dt);
        k.nextCp = (k.nextCp + 1) % K;
      }
    }
    k.lastS = k.loc.s;
  }

  crossLine(k, d, ds, dt) {
    if (k.finished) { k.lap++; return; }
    const t = Math.max(0, this.time - dt * (1 - clamp(d / Math.max(ds, 1e-6), 0, 1)));
    if (k.lap > 0) {
      const lapTime = t - k.lapStart;
      k.lapTimes.push(lapTime);
      this.bus.emit('lap', { kart: k, lap: k.lap + 1, lapTime, best: Math.min(...k.lapTimes) === lapTime });
    }
    k.lapStart = k.lap === 0 ? 0 : t;
    k.lap++;
    if (k.lap > this.laps) {
      k.lap = this.laps; k.finished = true; k.finishTime = t; this.finishers.push(k); this.sortFinishers();
      if (k.isPlayer) {
        this.autopilot = new AIDriver(k, this, { skill: 0.7, rng: this.rng });
        k.input.item = false; k.item = null; k.orbs = 0;
      }
      this.bus.emit('finish', { kart: k, rank: k.rank, time: t });
    } else if (k.lap === this.laps && this.laps > 1) this.bus.emit('finalLap', { kart: k });
  }

  /** Online results arrive in any order, so places follow finish times. */
  sortFinishers() { this.finishers.sort((a, b) => a.finishTime - b.finishTime).forEach((k, i) => { k.rank = i + 1; }); }
  remoteFinish(k, time, laps) {
    if (k.finished) return; k.finished = true; k.finishTime = time; k.lapTimes = laps; k.lap = this.laps; k.item = null;
    this.finishers.push(k); this.sortFinishers(); this.updateRanks(); this.bus.emit('finish', { kart: k, rank: k.rank, time });
  }
  /** First checkpoint ahead of a kart, for karts taken over mid-race. */
  nextCheckpoint(k) { const c = this.track.checkpoints; for (let i = 0; i < c.length; i++) if (c[i] > k.loc.s) return i; return 0; }

  contacts() {
    const ks = this.karts;
    for (const a of ks) {
      if (!(a.star > 0)) continue;
      for (const b of ks) if (a !== b && a.pos.distanceToSquared(b.pos) < 6.2) { if (b.hit('tumble', a)) this.bus.emit('strike', { by: a, on: b, type: 'prism' }); }
    }
  }

  slipstream(dt) {
    for (const k of this.karts) {
      if (k.remote) continue;
      let on = false;
      if (k.speed > 20 && k.state === 'normal' && k.boost.time <= 0) {
        const fx = Math.sin(k.yaw), fz = Math.cos(k.yaw);
        for (const o of this.karts) {
          if (o === k || o.speed < 15) continue;
          const dx = o.pos.x - k.pos.x, dz = o.pos.z - k.pos.z, d = Math.hypot(dx, dz);
          if (d > 3 && d < 13 && (dx * fx + dz * fz) / d > 0.975) { on = true; break; }
        }
      }
      k.draft = on ? k.draft + dt : Math.max(0, k.draft - dt * 2.5);
      if (k.draft > 1.25) { k.draft = 0; k.addBoost(0.9, 1.2, 'slip'); }
    }
  }

  updateRanks() {
    const order = this.karts.filter((k) => !k.finished).sort((a, b) => b.dist - a.dist);
    const base = this.finishers.length;
    order.forEach((k, i) => {
      const r = base + i + 1;
      if (k.rank !== r) { const old = k.rank; k.rank = r; if (k.isPlayer && this.phase === 'racing' && this.phaseTime > 3) this.bus.emit('rank', { kart: k, rank: r, old }); }
    });
  }

  /**
   * Gentle elastic pacing. AI ease off when far ahead of the player and push a
   * little when far behind; the swing depends on difficulty and nobody ever teleports.
   */
  paceControl(dt) {
    // Online, bots pace themselves against the average of the people still racing
    const people = this.online ? this.karts.filter((k) => k.human && !k.finished) : [];
    const ref = people.length ? { dist: people.reduce((s, k) => s + k.dist, 0) / people.length } : this.player ?? this.karts[0];
    for (const a of this.ai) {
      const k = a.kart, gap = k.dist - ref.dist;
      const c = this.diff.catchUp;
      const elastic = people.length || (this.player && !this.player.finished) ? clamp(-gap / 90, -1, 1) * (gap > 0 ? c * this.diff.wait : c) : 0;
      const spread = 1 - (1 - a.skill) * 0.05;
      k.paceMul = damp(k.paceMul, this.diff.aiPace * spread * (1 + elastic), 0.8, dt);
    }
  }

  checkEnd(dt) {
    if (this.phase === 'over') return;
    const p = this.player;
    if (p ? p.finished : this.finishers.length === this.karts.length) {
      this.overTimer += dt;
      if (this.finishers.length === this.karts.length || this.overTimer > 9) { this.phase = 'over'; this.bus.emit('over', {}); }
    }
  }

  /** Final classification; racers still on track get an honest projected time. */
  results() {
    const total = this.track.length * this.laps;
    const rest = this.karts.filter((k) => !k.finished).sort((a, b) => b.dist - a.dist);
    let last = this.finishers.length ? this.finishers[this.finishers.length - 1].finishTime : 0;
    const row = (k, time, est) => ({ kart: k, driver: k.driver, name: k.name, isPlayer: k.isPlayer, time, estimated: est, best: k.lapTimes.length ? Math.min(...k.lapTimes) : null });
    const out = this.finishers.map((k) => row(k, k.finishTime, false));
    for (const k of rest) {
      const avg = Math.max(12, k.dist / Math.max(5, this.time));
      last = Math.max(last + 0.05, this.time + Math.max(0, total - k.dist) / avg);
      out.push(row(k, last, true));
    }
    return out;
  }

  dispose() { this.bus.clear(); this.physics.dispose(); }
}
