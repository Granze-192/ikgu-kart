import { clamp, wrapAngle } from '../core/MathUtils.js';
import { AIDriver } from '../ai/AIDriver.js';

const N = 28, SEND_EVERY = 1 / 30, RIDE = 0.95, STATES = ['normal', 'spin', 'tumble', 'respawn'];
const FINISH_GRACE = 45, BOT_GRACE = 6;
const round = (v) => Math.round(v * 1000) / 1000;

/**
 * Keeps one Race in step across browsers. Everyone simulates their own kart, so
 * steering never waits for the network; the host also drives the bots. Other
 * karts are dead-reckoned from 30 Hz states. Whether a shot, puddle or hazard
 * lands is decided by the owner of the kart it touches.
 */
export class NetRace {
  constructor(race, room, owners) {
    this.race = race; this.room = room; this.owners = owners; this.host = room.isHost; race.net = this; this.last = new Map(); this.sendIn = 0; this.off = [];
    this.off.push(room.on('state', (d) => this.receive(d)), room.on('race', (m) => this.command(m)), room.on('owner', (m) => this.changeOwner(m.k, m.o)), room.on('left', (p) => { if (this.host) this.adopt(p.id); }));
    this.forward();
  }
  dispose() { this.off.forEach((f) => f()); this.race.net = null; }

  // ---- Kart states --------------------------------------------------------
  tick(dt) {
    this.sendIn -= dt; if (this.sendIn > 0) return; this.sendIn = Math.max(-SEND_EVERY, this.sendIn + SEND_EVERY);
    const mine = this.race.karts.filter((k) => !k.remote).map((k) => this.pack(k));
    if (!this.host) { if (mine.length) this.room.link.state(this.join(mine)); return; }
    for (const [id, link] of this.room.links) { const rest = this.race.karts.filter((k) => k.remote && this.owners[k.id] !== id && this.last.has(k.id)).map((k) => this.last.get(k.id)); link.state(this.join([...mine, ...rest])); }
  }
  join(list) { const a = new Float32Array(list.length * N); list.forEach((s, i) => a.set(s, i * N)); return a.buffer; }
  pack(k) {
    const d = k.drift, i = k.input, flags = (k.grounded ? 1 : 0) | (d.active ? 2 : 0) | (i.throttle > 0 ? 4 : 0) | (i.brake > 0 ? 8 : 0) | (i.lookBack ? 16 : 0);
    return Float32Array.of(k.id, this.race.clock, k.pos.x, k.pos.y, k.pos.z, k.vel.x, k.grounded ? k.baseVy ?? 0 : k.vel.y, k.vel.z, k.yaw, k.yawRate ?? 0, k.steer, flags, d.dir, d.tier, d.angle, k.speed, k.boost.time, k.star, k.shield, k.goo, k.orbs, k.dist, k.lap, STATES.indexOf(k.state), k.stateTime, k.stateLen ?? 1, k.invuln, k.boost.power);
  }
  receive({ from, buffer }) {
    if (buffer.byteLength % (N * 4)) return; const a = new Float32Array(buffer);
    for (let o = 0; o < a.length; o += N) {
      const s = a.slice(o, o + N), k = this.race.karts[s[0]]; if (!k?.remote || !s.every(Number.isFinite)) continue;
      if (this.host && this.owners[k.id] !== from) continue; const old = this.last.get(k.id); if (old && s[1] <= old[1]) continue;
      this.last.set(k.id, s); this.apply(k, s);
    }
  }
  apply(k, s) {
    const f = s[11], d = k.drift, state = STATES[s[23]] ?? 'normal';
    d.active = !!(f & 2); d.dir = Math.sign(s[12]); d.tier = clamp(s[13] | 0, 0, 3); k.input.throttle = f & 4 ? 1 : 0; k.input.brake = f & 8 ? 1 : 0; k.input.lookBack = !!(f & 16);
    k.boost.time = s[16]; k.boost.power = s[27]; k.star = s[17]; k.shield = s[18]; k.goo = s[19]; k.orbs = clamp(s[20] | 0, 0, 3); k.invuln = s[26]; k.lap = s[22];
    if (state !== k.state) { k.state = state; k.spinDir ??= 1; } k.stateTime = s[24]; k.stateLen = Math.max(0.1, s[25]);
  }

  /** Replaces Kart.update for karts simulated elsewhere: head for where they should be by now. */
  drive(k, dt) {
    k.prevPos.copy(k.pos); k.prevQuat.copy(k.quat); const s = this.last.get(k.id), race = this.race;
    if (!s) { k.vel.set(0, 0, 0); k.writeVel(); k.updateQuat(dt); return; }
    const age = clamp(race.clock - s[1], 0, 0.45), ground = !!(s[11] & 1), turn = s[9] * age, c = Math.cos(turn), n = Math.sin(turn);
    const fade = age > 0.3 ? 1 - (age - 0.3) / 0.15 * 0.5 : 1, half = turn / 2, ch = Math.cos(half), sh = Math.sin(half); // average direction over the arc
    const x = s[2] + (s[5] * ch - s[7] * sh) * age * fade, z = s[4] + (s[7] * ch + s[5] * sh) * age * fade; let y = s[3] + s[6] * age - (ground ? 0 : 13.5 * age * age);
    k.vel.set((s[5] * c - s[7] * n) * fade, ground ? s[6] : s[6] - 27 * age, (s[7] * c + s[5] * n) * fade);
    const g = race.physics.groundRay(k.pos.x, k.pos.y + 0.8, k.pos.z, 30), h = race.physics.hit; k.groundDist = g < 0 ? 99 : g - 0.8; k.grounded = ground;
    if (g >= 0) { k.gnx = h.nx; k.gny = h.ny; k.gnz = h.nz; if (ground && Math.abs(k.groundDist - RIDE) < 1.5) y = k.pos.y - (k.groundDist - RIDE); else if (y < k.pos.y - k.groundDist + RIDE - 0.2 && k.groundDist < 4) y = k.pos.y - k.groundDist + RIDE; }
    const ex = x - k.pos.x, ey = y - k.pos.y, ez = z - k.pos.z;
    if (ex * ex + ey * ey + ez * ez > 64) { k.pos.set(x, y, z); k.prevPos.copy(k.pos); k.body.setTranslation(k.pos, true); k.loc.i = null; k.loc.branch = null; }
    else { const p = 7; k.vel.x += clamp(ex * p, -14, 14); k.vel.y += clamp(ey * 11, -16, 16); k.vel.z += clamp(ez * p, -14, 14); }
    const yaw = s[8] - turn; k.yaw = wrapAngle(k.yaw + wrapAngle(yaw - k.yaw) * (1 - Math.exp(-15 * dt))); k.yawRate = s[9]; k.steer += (s[10] - k.steer) * Math.min(1, dt * 14); k.speed = s[15]; k.drift.angle += (s[14] - k.drift.angle) * Math.min(1, dt * 12);
    k.tickTimers(dt); if (k.trick.time > 0) k.trick.time -= dt; k.writeVel(); k.updateQuat(dt);
    if (!k.finished) k.dist = s[21] + (race.phase === 'racing' ? s[15] * age : 0);
  }
  settle(k) { const p = k.body.translation(); k.pos.set(p.x, p.y, p.z); this.race.track.locate(k.pos, k.loc); k.surface = this.race.track.surfaceAt(k.loc); k.lastS = k.loc.s; }

  // ---- Things that happen -------------------------------------------------
  forward() {
    const b = this.race.bus, on = (t, fn) => this.off.push(b.on(t, (d) => { const m = fn(d); if (m) this.room.command({ e: t, ...m }); })), vec = (p) => [round(p.x), round(p.y), round(p.z)], own = (k) => k && !k.remote;
    for (const t of ['trick', 'jump', 'bounce', 'shieldBreak', 'respawned']) on(t, (d) => own(d.kart) && { k: d.kart.id });
    on('boost', (d) => own(d.kart) && { k: d.kart.id, kind: d.kind, time: d.time }); on('driftTier', (d) => own(d.kart) && { k: d.kart.id, tier: d.tier }); on('respawn', (d) => own(d.kart) && { k: d.kart.id, reason: d.reason });
    on('land', (d) => own(d.kart) && d.impact > 5 && { k: d.kart.id, impact: round(d.impact), air: round(d.air) }); on('itemUse', (d) => own(d.kart) && { k: d.kart.id, item: d.item }); on('boxBreak', (d) => own(d.kart) && { k: d.kart.id, box: d.index });
    on('hit', (d) => own(d.kart) && { k: d.kart.id, kind: d.kind, by: d.source?.id ?? null, dir: d.kart.spinDir }); on('strike', (d) => own(d.on) && { k: d.on.id, by: d.by?.id ?? null, type: d.type }); on('orbBlock', (d) => own(d.kart) && { k: d.kart.id, p: vec(d.pos) });
    on('finish', (d) => own(d.kart) && { k: d.kart.id, time: d.time, laps: d.kart.lapTimes });
    on('shot', ({ shot: s }) => own(s.owner) && { k: s.owner.id, id: s.id, type: s.type, at: this.race.clock, p: vec(s.pos), v: vec(s.vel), yaw: round(s.yaw ?? 0), sp: s.speed, lat: round(s.lat ?? 0), target: s.target?.id ?? null }); on('trap', ({ trap: g }) => own(g.owner) && { k: g.owner.id, id: g.id, p: vec(g.pos), nr: vec(g.normal) });
    on('claim', (d) => own(d.kart) && { k: d.kart.id, id: d.id, p: vec(d.pos) }); on('orbTaken', (d) => own(d.from) && { k: d.from.id, on: d.kart.id });
  }
  command(m) {
    const r = this.race, b = r.bus, k = r.karts[m.k], V = (a) => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite); if (!k) return;
    if (this.host) { if (this.owners[k.id] !== m.from) return; const { t, n, from, ...rest } = m; this.room.command(rest, from); }
    if (!k.remote) return; const by = r.karts[m.by] ?? null;
    switch (m.e) {
      case 'trick': k.trick.time = 0.62; k.trick.dir = k.steer < -0.1 ? -1 : 1; k.trick.axis = Math.floor(Math.random() * 3); b.emit('trick', { kart: k }); break;
      case 'jump': case 'bounce': case 'shieldBreak': case 'respawned': b.emit(m.e, { kart: k }); break;
      case 'boost': k.boost.kind = String(m.kind); b.emit('boost', { kart: k, kind: String(m.kind), time: +m.time || 0 }); break;
      case 'driftTier': b.emit('driftTier', { kart: k, tier: clamp(m.tier | 0, 1, 3) }); break;
      case 'respawn': k.state = 'respawn'; b.emit('respawn', { kart: k, reason: m.reason }); break;
      case 'land': b.emit('land', { kart: k, impact: +m.impact || 0, air: +m.air || 0 }); break;
      case 'itemUse': b.emit('itemUse', { kart: k, item: String(m.item) }); break;
      case 'boxBreak': r.items.take(m.box | 0, k); break;
      case 'hit': k.spinDir = m.dir < 0 ? -1 : 1; b.emit('hit', { kart: k, kind: m.kind, source: by }); break;
      case 'strike': b.emit('strike', { by, on: k, type: m.type }); break;
      case 'orbBlock': if (V(m.p)) b.emit('orbBlock', { kart: k, pos: k.pos.clone().fromArray(m.p) }); break;
      case 'finish': r.remoteFinish(k, +m.time || r.time, Array.isArray(m.laps) ? m.laps.filter(Number.isFinite).slice(0, 9) : []); break;
      case 'shot': if (V(m.p) && V(m.v)) r.items.remoteShot(k, { ...m, target: r.karts[m.target] ?? null }, clamp(r.clock - m.at, 0, 0.4)); break;
      case 'trap': if (V(m.p) && V(m.nr)) r.items.remoteTrap(k, m); break;
      case 'claim': if (V(m.p)) r.items.release(m.id, m.p); break;
      case 'orbTaken': { const o = r.karts[m.on]; if (o && !o.remote && o.orbs > 0) r.items.loseOrb(o); break; }
    }
  }

  // ---- Host duties --------------------------------------------------------
  /** Somebody left: their kart carries on as a bot. */
  adopt(owner) { this.owners.forEach((o, id) => { if (o === owner) { this.changeOwner(id, null); this.room.tell({ t: 'own', k: id, o: null }); } }); }
  changeOwner(id, owner) {
    const k = this.race.karts[id]; if (!k) return; this.owners[id] = owner; k.human = false; this.race.bus.emit('bot', { kart: k });
    if (!this.host || !k.remote) return; k.remote = false; k.vel.set(0, 0, 0); if (k.state === 'respawn') { k.placed = false; k.respawnS ??= k.loc.s; k.respawnLat ??= 0; }
    k.lastS = k.loc.s; k.nextCp = this.race.nextCheckpoint(k); if (!k.finished) this.race.ai.push(new AIDriver(k, this.race, { skill: this.race.diff.skill, rng: this.race.rng })); else k.input.throttle = 0;
  }
  /** Host: the race ends when every person is home and the bots have had a moment, or on a time limit. */
  checkOver(dt) {
    const r = this.race; if (!this.host || r.phase !== 'racing') return; const people = r.karts.filter((k) => k.human), first = people.some((k) => k.finished); if (!first && people.length) return;
    this.limit = (this.limit ?? 0) + dt; const allHome = people.every((k) => k.finished); this.home = allHome ? (this.home ?? 0) + dt : 0;
    if (r.finishers.length === r.karts.length || this.home > BOT_GRACE || this.limit > FINISH_GRACE) { r.phase = 'over'; r.bus.emit('over', {}); this.room.finishRace(r.results().map((x) => ({ k: x.kart.id, time: round(x.time), est: x.estimated, best: x.best == null ? null : round(x.best) }))); }
  }
}
