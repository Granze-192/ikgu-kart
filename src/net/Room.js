import { EventBus } from '../core/EventBus.js';
import { DIFFICULTIES, DRIVERS, GP_POINTS, KARTS, driverById, kartById } from '../data/roster.js';
import { TRACKS } from '../track/definitions/index.js';
import { Link, now } from './Link.js';

export const PROTOCOL = 1, MAX_PLAYERS = 8;
const LOAD_LIMIT = 40000, LEAD_IN = 3800;
export const cleanName = (s) => String(s ?? '').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Racer';
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const shuffled = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);

/**
 * The people in a room and what they are doing together. The host owns the
 * truth and tells everyone else; guests send wishes. Emits: change, load, go,
 * over, lobby, race (in-race command), state (kart data), owner, closed.
 */
export class Room extends EventBus {
  constructor(me, isHost) {
    super(); this.isHost = isHost; this.id = isHost ? 'host' : null; this.links = new Map(); this.code = ''; this.race = null;
    this.data = { players: [], track: 'random', difficulty: 'normal', bots: true, phase: 'lobby', round: 0 }; this.me = { ...me, name: cleanName(me.name) };
    if (isHost) this.data.players.push(this.entry('host', this.me));
  }
  entry(id, m) { return { id, name: cleanName(m.name), driver: driverById(m.driver).id, kart: kartById(m.kart).id, points: 0, racing: false }; }
  player(id) { return this.data.players.find((p) => p.id === id); }
  get host() { return this.data.players[0]; }
  /** Shared clock in milliseconds: the host's own clock. */
  clock() { return now() + (this.isHost ? 0 : this.link?.offset ?? 0); }
  ping(id) { const l = this.isHost ? this.links.get(id) : id === 'host' ? this.link : null; return l?.rtt == null ? null : Math.round(l.rtt); }

  // ---- Guest --------------------------------------------------------------
  static enter(conn, me) {
    return new Promise((resolve, reject) => {
      const r = new Room(me, false), l = (r.link = new Link(conn)), t = setTimeout(() => { l.end(); reject(new Error('The room did not answer. Try again.')); }, 10000);
      l.onClose = () => { clearTimeout(t); reject(new Error('The room closed the connection.')); };
      l.onCommand = (m) => {
        if (m.t === 'no') { clearTimeout(t); l.onClose = null; l.end(); reject(new Error({ full: 'That room is full. Eight players is the limit.', version: 'You and the host have different versions of the game. Both of you reload the page.' }[m.why] ?? 'The host turned the connection down.')); return; }
        if (m.t !== 'hi') return; clearTimeout(t); r.id = String(m.id); r.data = m.room; r.code = String(m.code); l.onCommand = (x) => r.guestCommand(x); l.onState = (b) => r.emit('state', { from: 'host', buffer: b }); l.onClose = () => r.shut('The connection to the host was lost.'); resolve(r);
      };
      l.command({ t: 'hello', v: PROTOCOL, me: r.me });
    });
  }
  guestCommand(m) {
    if (m.t === 'room') { this.data = m.room; this.emit('change'); }
    else if (m.t === 'load') { this.race = m.race; this.goAt = null; this.emit('load', m.race); }
    else if (m.t === 'go') { this.goAt = m.at; this.emit('go', m.at); }
    else if (m.t === 'over') { this.race = null; this.emit('over', m.rows); }
    else if (m.t === 'lobby') { this.race = null; this.emit('lobby'); }
    else if (m.t === 'bye') this.shut('The host closed the room.');
    else if (m.t === 'own') this.emit('owner', m);
    else if (m.t === 'ev') this.emit('race', m);
  }
  updateMe(m) { Object.assign(this.me, m); if (this.isHost) { Object.assign(this.host, m); this.sync(); } else this.link.command({ t: 'me', me: this.me }); }

  // ---- Host ---------------------------------------------------------------
  accept(conn) {
    const l = new Link(conn); let id = null;
    l.onCommand = (m) => {
      if (!id) {
        if (m.t !== 'hello') return; const no = (why) => { l.command({ t: 'no', why }); setTimeout(() => l.end(), 600); };
        if (m.v !== PROTOCOL) return no('version'); if (this.data.players.length >= MAX_PLAYERS) return no('full');
        id = 'p' + Math.random().toString(36).slice(2, 9); this.links.set(id, l); this.data.players.push(this.entry(id, m.me ?? {})); l.command({ t: 'hi', id, code: this.code, room: this.data }); this.sync(); return;
      }
      if (m.t === 'me') { const p = this.player(id), e = this.entry(id, m.me ?? {}); Object.assign(p, { name: e.name, driver: e.driver, kart: e.kart }); this.sync(); }
      else if (m.t === 'loaded') this.markLoaded(id);
      else if (m.t === 'ev') { m.from = id; this.emit('race', m); }
      else if (m.t === 'bye') l.end();
    };
    l.onState = (b) => { if (id) this.emit('state', { from: id, buffer: b }); };
    l.onClose = () => { if (id) this.drop(id); };
  }
  drop(id) { if (!this.links.delete(id)) return; const p = this.player(id); this.data.players = this.data.players.filter((q) => q !== p); this.emit('left', p); this.waitingFor?.delete(id); this.checkLoaded(); this.sync(); }
  tell(o, except = null) { for (const [id, l] of this.links) if (id !== except) l.command(o); }
  sync() { this.tell({ t: 'room', room: this.data }); this.emit('change'); }
  configure(o) { Object.assign(this.data, o); this.sync(); }

  startRace() {
    if (!this.isHost || this.race) return; const d = this.data, track = d.track === 'random' ? pick(TRACKS.filter((t) => t.id !== this.lastTrack)).id : d.track; this.lastTrack = track;
    // Whoever has most points starts furthest back; bots fill the front rows
    const people = shuffled(d.players).sort((a, b) => a.points - b.points).map((p) => ({ owner: p.id, name: p.name, driver: p.driver, kart: p.kart })), taken = new Set(people.map((p) => p.driver));
    const spare = [...shuffled(DRIVERS.filter((x) => !taken.has(x.id))), ...shuffled(DRIVERS)], bots = d.bots ? spare.slice(0, MAX_PLAYERS - people.length).map((x) => ({ owner: null, name: x.name, driver: x.id, kart: pick(KARTS).id })) : [];
    this.race = { track, seed: Math.floor(Math.random() * 1e9), difficulty: DIFFICULTIES.some((x) => x.id === d.difficulty) ? d.difficulty : 'normal', entrants: [...bots, ...people] };
    d.phase = 'race'; d.round++; d.players.forEach((p) => { p.racing = true; }); this.goAt = null; this.waitingFor = new Set(d.players.map((p) => p.id)); this.sync(); this.tell({ t: 'load', race: this.race });
    clearTimeout(this.loadTimer); this.loadTimer = setTimeout(() => { this.waitingFor?.clear(); this.checkLoaded(); }, LOAD_LIMIT); this.emit('load', this.race);
  }
  loaded() { if (this.isHost) this.markLoaded('host'); else this.link.command({ t: 'loaded' }); }
  markLoaded(id) { this.waitingFor?.delete(id); this.checkLoaded(); }
  checkLoaded() { if (!this.race || this.goAt || !this.waitingFor || this.waitingFor.size) return; clearTimeout(this.loadTimer); this.goAt = now() + LEAD_IN; this.tell({ t: 'go', at: this.goAt }); this.emit('go', this.goAt); }
  /** rows: [{k, time, est, best}] in finishing order. */
  finishRace(rows) {
    if (!this.race) return; const e = this.race.entrants; rows.forEach((r, i) => { r.gain = GP_POINTS[i] ?? 0; const p = this.player(e[r.k].owner); if (p) p.points += r.gain; }); this.race = null; this.data.phase = 'results'; this.data.players.forEach((p) => { p.racing = false; });
    this.sync(); this.tell({ t: 'over', rows }); this.emit('over', rows);
  }
  toLobby() { if (!this.isHost) return; this.race = null; this.data.phase = 'lobby'; this.data.players.forEach((p) => { p.racing = false; }); this.sync(); this.tell({ t: 'lobby' }); this.emit('lobby'); }

  // ---- Both ---------------------------------------------------------------
  /** Send an in-race command to everybody else. */
  command(o, except = null) { if (this.isHost) this.tell({ t: 'ev', ...o }, except); else this.link.command({ t: 'ev', ...o }); }
  leave() { this.quiet = true; if (this.isHost) this.tell({ t: 'bye' }); else this.link?.command({ t: 'bye' }); setTimeout(() => this.shut(), 150); }
  shut(why = null) {
    if (this.dead) return; this.dead = true; clearTimeout(this.loadTimer); for (const l of this.links.values()) { l.onClose = null; l.end(); } if (this.link) { this.link.onClose = null; this.link.end(); } this.server?.close();
    if (!this.quiet) this.emit('closed', { why }); this.clear();
  }
}
