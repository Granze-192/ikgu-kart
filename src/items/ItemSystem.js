import { Vector3 } from 'three';
import { clamp, damp, wrapAngle } from '../core/MathUtils.js';
import { ITEMS, rollItem } from './ItemDefs.js';

const V = new Vector3();
const BOX_RESPAWN = 2.6;

/** Item boxes, held items, projectiles and traps. Pure simulation; ItemView draws it. */
export class ItemSystem {
  constructor(race) {
    this.race = race; this.bus = race.bus; this.rng = race.rng;
    this.boxes = race.itemsEnabled ? race.track.itemBoxes.map((b) => ({ ...b, cool: 0 })) : [];
    this.shots = []; // hornets, melons, discs
    this.traps = []; // goo
    this.nextId = 1;
  }
  /** Unique across browsers: each kart's owner numbers its own. */
  id(owner) { return owner.id * 100000 + this.nextId++; }

  update(dt) {
    const karts = this.race.karts;
    for (const b of this.boxes) {
      if (b.cool > 0) { b.cool -= dt; continue; }
      for (const k of karts) {
        if (k.remote || k.state === 'respawn' || k.finished) continue;
        const dx = k.pos.x - b.pos.x, dy = k.pos.y - b.pos.y, dz = k.pos.z - b.pos.z;
        if (dx * dx + dz * dz < 3.2 && Math.abs(dy) < 2.6) {
          this.take(this.boxes.indexOf(b), k);
          if (!k.item && k.roulette <= 0) this.startRoulette(k);
          break;
        }
      }
    }
    for (const k of karts) {
      k.incoming = Math.max(0, (k.incoming ?? 0) - dt);
      k.itemCool = Math.max(0, (k.itemCool ?? 0) - dt);
      if (k.roulette > 0) {
        k.roulette -= dt;
        if (k.roulette <= 0) {
          k.roulette = 0; k.item = k.pendingItem.id; k.itemCount = k.pendingItem.count ?? 1; k.pendingItem = null;
          this.bus.emit('itemReady', { kart: k, item: k.item });
        }
      }
      if (k.input.item) { k.input.item = false; this.use(k, k.input.itemBack); }
      if (k.orbs > 0) this.orbContacts(k);
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const p = this.shots[i];
      p.prev.copy(p.pos);
      p.life -= dt; p.age += dt;
      const alive = p.life > 0 && this['step_' + p.type](p, dt);
      if (!alive) { this.bus.emit('shotEnd', { shot: p }); this.shots.splice(i, 1); }
    }
    for (let i = this.traps.length - 1; i >= 0; i--) {
      const g = this.traps[i];
      g.life -= dt; g.age += dt;
      let gone = g.life <= 0;
      for (const k of karts) {
        if (gone || k.remote || !k.grounded || (k === g.owner && g.age < 0.9)) continue;
        if (k.pos.distanceToSquared(g.pos) < (g.r + 0.5) ** 2) {
          if (k.star > 0 || k.hit('goo', g.owner) || k.invuln > 0) { gone = true; this.bus.emit('claim', { kart: k, id: g.id, pos: g.pos }); }
        }
      }
      if (gone) { this.bus.emit('trapEnd', { trap: g }); this.traps.splice(i, 1); }
    }
  }

  take(index, k) { const b = this.boxes[index]; if (!b) return; b.cool = BOX_RESPAWN; this.bus.emit('boxBreak', { kart: k, pos: b.pos, index }); }

  startRoulette(k) {
    const n = this.race.karts.length;
    k.pendingItem = n > 1 ? rollItem((k.rank - 1) / (n - 1), this.rng) : ITEMS[this.rng.pick(['fizz', 'melon', 'bubble', 'orbs', 'prism', 'goo'])];
    k.roulette = 1.5;
    this.bus.emit('roulette', { kart: k });
  }

  use(k, back) {
    if (!k.item || k.itemCool > 0 || !k.controllable) return;
    const id = k.item;
    k.itemCool = 0.4;
    const consume = () => { if (--k.itemCount <= 0) { k.item = null; k.itemCount = 0; } };
    switch (id) {
      case 'fizz': k.addBoost(1.45, 1.38, 'fizz'); consume(); break;
      case 'prism': k.star = 7; k.goo = 0; consume(); this.bus.emit('star', { kart: k }); break;
      case 'bubble': k.shield = 10; consume(); this.bus.emit('shield', { kart: k }); break;
      case 'goo': this.dropGoo(k); consume(); break;
      case 'melon': this.throwMelon(k, back); consume(); break;
      case 'hornet': this.launchHornet(k); consume(); break;
      case 'orbs':
        if (!k.orbs) { k.orbs = 3; k.itemCount = 3; this.bus.emit('orbs', { kart: k }); }
        else { this.fireDisc(k, back); this.loseOrb(k); }
        break;
    }
    this.bus.emit('itemUse', { kart: k, item: id });
  }

  loseOrb(k) {
    k.orbs--; k.itemCount = k.orbs;
    if (k.orbs <= 0) { k.orbs = 0; k.item = null; k.itemCount = 0; }
  }

  /** A shot or puddle made in another browser. `late` seconds are replayed so it appears where it is by now. */
  remoteShot(owner, m, late) {
    if (!this['step_' + m.type]) return; const p = this.spawn(m.type, owner, { id: m.id, life: { hornet: 9, melon: 3, disc: 5 }[m.type], bounces: 0, target: m.target, yaw: m.yaw, speed: m.sp, lat: m.lat, loc: { i: owner.loc.i, s: owner.loc.s, branch: owner.loc.branch, bi: owner.loc.bi } });
    p.pos.fromArray(m.p); p.vel.fromArray(m.v); p.prev.copy(p.pos);
    for (let t = 0; t < late; t += 1 / 60) { p.life -= 1 / 60; p.age += 1 / 60; if (!this['step_' + p.type](p, 1 / 60)) { p.life = 0; break; } }
  }
  remoteTrap(owner, m) {
    const pos = new Vector3().fromArray(m.p), loc = {}; this.race.track.locate(pos, loc);
    this.addTrap({ id: m.id, owner, pos, normal: new Vector3().fromArray(m.nr).normalize(), path: loc.path, s: loc.ps, lat: loc.lateral, r: 1.75, life: 28, age: 0 });
  }
  /** Another browser reports that one of its karts was touched by this shot or puddle. */
  release(id, at) {
    const i = this.shots.findIndex((p) => p.id === id); if (i >= 0) { const p = this.shots[i]; this.shots.splice(i, 1); if (p.type === 'melon') this.explode(p.pos.fromArray(at), 6.8, p.owner, 'melon'); this.bus.emit('shotEnd', { shot: p }); return; }
    const j = this.traps.findIndex((g) => g.id === id); if (j >= 0) { this.bus.emit('trapEnd', { trap: this.traps[j] }); this.traps.splice(j, 1); }
  }
  addTrap(g) { this.traps.push(g); if (this.traps.length > 14) this.bus.emit('trapEnd', { trap: this.traps.shift() }); }

  /** `from` is the kart that ran into the disc; a remote disc owner is told instead. */
  takeOrb(k, from) { if (k.remote) this.bus.emit('orbTaken', { kart: k, from }); else this.loseOrb(k); }

  spawn(type, owner, extra) {
    const p = { id: extra.id ?? this.id(owner), type, owner, age: 0, pos: new Vector3(), prev: new Vector3(), vel: new Vector3(), ...extra };
    this.shots.push(p);
    return p;
  }

  fwd(k, out = V) { return out.set(Math.sin(k.yaw), 0, Math.cos(k.yaw)); }

  dropGoo(k) {
    const m = k.loc.path;
    const pos = k.pos.clone().addScaledVector(this.fwd(k), -3);
    const d = this.race.physics.groundRay(pos.x, pos.y + 1, pos.z, 20);
    if (d >= 0) pos.y += 1 - d + 0.04;
    const loc = {}; Object.assign(loc, { i: k.loc.i, branch: k.loc.branch, bi: k.loc.bi, s: k.loc.s });
    this.race.track.locate(pos, loc);
    const h = this.race.physics.hit;
    const trap = { id: this.id(k), owner: k, pos, normal: new Vector3(h.nx, h.ny, h.nz), path: m, s: loc.ps, lat: loc.lateral, r: 1.75, life: 28, age: 0 };
    this.addTrap(trap); this.bus.emit('trap', { trap });
  }

  throwMelon(k, back) {
    const p = this.spawn('melon', k, { life: 3 });
    this.fwd(k); if (back) V.negate();
    p.pos.copy(k.pos).addScaledVector(V, 1.6); p.pos.y += 1;
    const sp = back ? 6 : Math.max(12, k.speed) + 15;
    p.vel.set(V.x * sp, back ? 7 : 10.5, V.z * sp);
    this.bus.emit('shot', { shot: p });
  }

  launchHornet(k) {
    const target = this.race.karts.find((o) => o.rank === k.rank - 1 && !o.finished) ?? null;
    const p = this.spawn('hornet', k, { life: 9, target, loc: { i: k.loc.i, s: k.loc.s } });
    p.pos.copy(k.pos).addScaledVector(this.fwd(k), 2.4); p.pos.y += 0.9;
    p.yaw = k.yaw; p.speed = 46 * (this.race.pace ?? 1); p.lat = k.loc.lateral;
    this.bus.emit('shot', { shot: p });
  }

  fireDisc(k, back) {
    const p = this.spawn('disc', k, { life: 5, bounces: 0 });
    this.fwd(k); if (back) V.negate();
    p.pos.copy(k.pos).addScaledVector(V, 2.3);
    const sp = back ? 30 : 47 * (this.race.pace ?? 1);
    p.vel.set(V.x * sp, 0, V.z * sp);
    p.loc = { i: k.loc.i, s: k.loc.s, branch: k.loc.branch, bi: k.loc.bi };
    this.bus.emit('shot', { shot: p });
  }

  /** True if the shot was absorbed or landed on somebody. */
  strike(p, kind, radius = 1.9) {
    for (const k of this.race.karts) {
      if (k.remote || k.state === 'respawn' || (k === p.owner && p.age < 0.6)) continue;
      if (k.pos.distanceToSquared(p.pos) > radius * radius) continue;
      this.bus.emit('claim', { kart: k, id: p.id, pos: p.pos });
      if (k.orbs > 0) { this.loseOrb(k); this.bus.emit('orbBlock', { kart: k, pos: p.pos.clone() }); return true; }
      const landed = k.hit(kind, p.owner);
      if (landed) this.bus.emit('strike', { by: p.owner, on: k, type: p.type });
      return true;
    }
    return false;
  }

  step_hornet(p, dt) {
    const m = this.race.track.main, t = p.target;
    this.race.track.locate(p.pos, p.loc);
    const targetDist = t ? p.pos.distanceTo(t.pos) : 1e9;
    if (t && targetDist < 45) { t.incoming = 0.3; t.incomingDist = targetDist; }
    let goal;
    if (t && t.state !== 'respawn' && targetDist < 16) goal = V.copy(t.pos).setY(t.pos.y + 0.3);
    else {
      const s = p.loc.s + 11;
      if (t) p.lat = damp(p.lat, clamp(t.loc.branch ? 0 : t.loc.lateral, -6, 6), 1.6, dt);
      goal = m.at(s, p.lat, 1.5, V);
    }
    const dx = goal.x - p.pos.x, dy = goal.y - p.pos.y, dz = goal.z - p.pos.z;
    const want = Math.atan2(dx, dz), turn = targetDist < 16 ? 9 : 5.5;
    p.yaw = wrapAngle(p.yaw + clamp(wrapAngle(want - p.yaw), -turn * dt, turn * dt));
    const flat = Math.max(1, Math.hypot(dx, dz));
    p.vel.set(Math.sin(p.yaw) * p.speed, clamp((dy / flat) * p.speed, -20, 20), Math.cos(p.yaw) * p.speed);
    p.pos.addScaledVector(p.vel, dt);
    return !this.strike(p, 'spin');
  }

  step_melon(p, dt) {
    p.vel.y -= 24 * dt;
    p.pos.addScaledVector(p.vel, dt);
    const d = this.race.physics.groundRay(p.pos.x, p.pos.y + 1.2, p.pos.z, 1.75);
    const direct = this.race.karts.find((k) => !k.remote && (k !== p.owner || p.age > 0.6) && k.pos.distanceToSquared(p.pos) < 3.6);
    if (d < 0 && !direct && p.life > 0.05) return true;
    if (direct) this.bus.emit('claim', { kart: direct, id: p.id, pos: p.pos });
    this.explode(p.pos, 6.8, p.owner, 'melon');
    return false;
  }

  explode(pos, radius, owner, type) {
    this.bus.emit('explosion', { pos: pos.clone(), radius, type });
    for (const k of this.race.karts) {
      if (k.remote || k.state === 'respawn' || k.pos.distanceToSquared(pos) > radius * radius) continue;
      if (k.orbs > 0) { this.loseOrb(k); this.bus.emit('orbBlock', { kart: k, pos: k.pos.clone() }); continue; }
      if (k.hit('tumble', owner) && owner) this.bus.emit('strike', { by: owner, on: k, type });
    }
  }

  step_disc(p, dt) {
    const sp = Math.hypot(p.vel.x, p.vel.z), ux = p.vel.x / sp, uz = p.vel.z / sp;
    const ph = this.race.physics;
    const w = ph.wallRay(p.pos.x, p.pos.y + 0.2, p.pos.z, ux, uz, sp * dt + 0.6);
    if (w >= 0) {
      const h = ph.hit, dot = p.vel.x * h.nx + p.vel.z * h.nz;
      p.vel.x -= 2 * dot * h.nx; p.vel.z -= 2 * dot * h.nz;
      this.bus.emit('ricochet', { pos: p.pos.clone() });
      if (++p.bounces > 5) return false;
    }
    p.pos.x += p.vel.x * dt; p.pos.z += p.vel.z * dt;
    const g = ph.groundRay(p.pos.x, p.pos.y + 1.5, p.pos.z, 9);
    if (g < 0) { p.pos.y -= 18 * dt; if ((p.void = (p.void ?? 0) + dt) > 0.7) return false; } else p.pos.y = damp(p.pos.y, p.pos.y + 1.5 - g + 0.75, 25, dt);
    // Discs cancel each other out
    for (const o of this.shots) if (o !== p && o.type !== 'melon' && o.owner !== p.owner && o.pos.distanceToSquared(p.pos) < 2.2) { o.life = 0; return false; }
    return !this.strike(p, 'spin');
  }

  orbContacts(k) {
    for (const o of this.race.karts) {
      if (o === k || o.remote || o.state !== 'normal' || o.invuln > 0 || o.clash > this.race.clock) continue;
      if (o.pos.distanceToSquared(k.pos) < 7.5) {
        if (o.orbs > 0) { this.loseOrb(o); this.takeOrb(k, o); o.clash = this.race.clock + 0.35; this.bus.emit('orbBlock', { kart: o, pos: o.pos.clone() }); return; }
        const landed = o.hit('spin', k);
        if (landed) this.bus.emit('strike', { by: k, on: o, type: 'disc' });
        this.takeOrb(k, o); o.clash = this.race.clock + 0.35;
        this.bus.emit('orbBlock', { kart: o, pos: o.pos.clone() });
        return;
      }
    }
  }
}
