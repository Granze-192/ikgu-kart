// Online simulation: several browsers in one process, joined by a laggy, lossy, reordering network in virtual time.
import { initPhysics } from '../src/physics/PhysicsWorld.js';
await initPhysics();
let vt = 1000, seq = 0, who = 0; const SKEW = [0, 5321.7, -4210.3, 991.1, 77], queue = [];
const at = (t, fn, owner = who) => { const e = { t, fn, owner, id: ++seq }; queue.push(e); return e.id; };
performance.now = () => vt + SKEW[who];
globalThis.setTimeout = (fn, ms = 0) => at(vt + ms, fn); globalThis.setInterval = (fn, ms) => { const h = { on: true }, o = who; const go = () => { if (h.on) { fn(); at(vt + ms, go, o); } }; at(vt + ms, go, o); return h; };
globalThis.clearTimeout = (id) => { const i = queue.findIndex((e) => e.id === id); if (i >= 0) queue.splice(i, 1); }; globalThis.clearInterval = (h) => { if (h) h.on = false; };
const run = (until) => { for (;;) { let b = -1; for (let i = 0; i < queue.length; i++) if (queue[i].t <= until && (b < 0 || queue[i].t < queue[b].t || (queue[i].t === queue[b].t && queue[i].id < queue[b].id))) b = i; if (b < 0) break; const [e] = queue.splice(b, 1); vt = e.t; who = e.owner; e.fn(); } vt = until; };
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

const { Room } = await import('../src/net/Room.js'); const { NetRace } = await import('../src/net/NetRace.js'); const { Race, STEP } = await import('../src/race/Race.js'); const { AIDriver } = await import('../src/ai/AIDriver.js');
const { driverById, kartById } = await import('../src/data/roster.js'); const { trackById } = await import('../src/track/definitions/index.js');
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d, LAG = +arg('lag', 40), LOSS = +arg('loss', 0.02), QUIT = process.argv.includes('--quit');
let fails = 0; const check = (ok, m) => { if (!ok) { fails++; console.log('   FAIL', m); } };
function pipe(a, b) { // two ends of a data channel, unordered but complete, like the real one
  const mk = (o, p) => ({ id: 'x', open: true, onData: null, onClose: null, send(d) { if (!this.open) throw 0; const x = typeof d === 'string' ? d : d.slice(0); const l = LAG + Math.random() * LAG * 0.6 + (Math.random() < LOSS ? 180 : 0); at(vt + l, () => p().open && p().onData?.(x), o); }, close() { if (!this.open) return; this.open = false; at(vt + LAG, () => { const q = p(); if (q.open) { q.open = false; q.onClose?.(); } }, o); } });
  const A = mk(b, () => B), B = mk(a, () => A); return [A, B];
}

for (const track of arg('track', 'coast,city,forest,volcano').split(',')) {
  queue.length = 0; const names = ['Ayşe', 'Mert', 'Can', 'Zoë'], loads = ['pim', 'volta', 'nori', 'tuff'], rooms = [];
  who = 0; const host = new Room({ name: names[0], driver: loads[0], kart: 'pebble' }, true); host.code = 'TEST1'; rooms.push(host);
  for (let i = 1; i < 4; i++) { const [h, g] = pipe(0, i); who = 0; host.accept(h); who = i; const p = Room.enter(g, { name: names[i], driver: loads[i], kart: 'manta' }); run(vt + 900); await flush(); rooms.push(await p); }
  who = 0; host.configure({ track, bots: true }); const peers = [], stats = { err: [], hits: 0, strikes: 0 }; let over = [];
  rooms.forEach((room, i) => {
    const P = (peers[i] = { room, i }); room.on('go', (t) => { P.go = t; }); room.on('over', (rows) => { over[i] = rows.map((r) => `${r.k}:${r.time}`).join(' '); if (P.race) P.race.phase = 'over'; });
    room.on('load', (cfg) => { P.race = new Race({ trackDef: trackById(cfg.track), difficulty: cfg.difficulty, seed: cfg.seed, online: true, entrants: cfg.entrants.map((e) => ({ driver: driverById(e.driver), kart: kartById(e.kart), name: e.name, human: !!e.owner, isPlayer: e.owner === room.id, remote: e.owner ? e.owner !== room.id : !room.isHost })) }); P.net = new NetRace(P.race, room, cfg.entrants.map((e) => e.owner)); P.bot = new AIDriver(P.race.player, P.race, { skill: 0.7 + i * 0.08, rng: P.race.rng }); P.ev = {}; for (const t of ['hit', 'strike', 'shot', 'trap', 'claim', 'boxBreak', 'finish', 'explosion', 'orbTaken']) P.race.bus.on(t, () => { P.ev[t] = (P.ev[t] ?? 0) + 1; }); room.loaded(); });
  });
  const frame = (P) => { who = P.i; const r = P.race; if (P.gone) return; if (r && P.go) { const t = (P.room.clock() - P.go) / 1000; if (t > 0 && r.phase === 'intro') r.beginCountdown(); let n = 0; while (r.clock + STEP <= t && n++ < 600 && r.phase !== 'intro') { if (!r.player.finished) P.bot.update(STEP); r.update(); if (r.phase === 'over') break; } P.net.tick(1 / 60); } at(vt + 14 + Math.random() * 6 + (Math.random() < 0.002 ? 400 : 0), () => frame(P), P.i); };
  peers.forEach(frame); who = 0; host.startRace(); let quit = false;
  const t0 = vt; while (vt < t0 + 260000 && over.filter(Boolean).length < (quit ? 3 : 4)) {
    run(vt + 100); await flush(); const L = peers.filter((p) => !p.gone && p.race?.phase === 'racing');
    if (QUIT && !quit && L.length === 4 && peers[0].race.time > 40) { quit = true; who = 2; peers[2].gone = true; peers[2].room.leave(); continue; }
    if (L.length > 1) for (const A of L) for (const k of A.race.karts) if (!k.remote && k.state === 'normal') for (const B of L) if (B !== A) { const o = B.race.karts[k.id], late = A.race.clock - B.race.clock; if (o.state === 'normal') stats.err.push(Math.hypot(o.pos.x - k.pos.x + k.vel.x * late, o.pos.z - k.pos.z + k.vel.z * late)); }
  }
  const e = stats.err.sort((a, b) => a - b), q = (f) => e[Math.floor(e.length * f)]?.toFixed(2), R = peers[0].race;
  console.log(`${track}: position error median ${q(0.5)} m, 95% ${q(0.95)} m, 99% ${q(0.99)} m | clocks ${peers.filter((p) => !p.gone).map((p) => p.race.clock.toFixed(2)).join(' ')} | rtt ${rooms.slice(1).map((r) => Math.round(r.link.rtt)).join('/')}`);
  peers.forEach((p) => !p.gone && console.log('   ', names[p.i], JSON.stringify(p.ev)));
  const live = peers.filter((p) => !p.gone); check(live.every((p) => over[p.i]), 'everybody got the results'); check(new Set(live.map((p) => over[p.i])).size === 1, 'same results everywhere'); check(+q(0.5) < 1, 'karts line up'); check(+q(0.95) < 3.5, 'karts line up (95%)');
  check(live.every((p) => p.race.karts.filter((k) => k.human).every((k) => k.finished)), 'all people finished'); check(new Set(live.map((p) => `${p.ev.boxBreak},${p.ev.strike},${p.ev.explosion}`)).size === 1 && live[0].ev.boxBreak > 20, 'same boxes, strikes and blasts seen by all'); check(new Set(live.map((p) => p.ev.hit)).size === 1, 'same hits seen by all');
  console.log('    order', R.results().map((r) => r.name + (r.kart.human ? '*' : '')).join(', '), '| points', host.data.players.map((p) => `${p.name} ${p.points}`).join(', '));
  if (QUIT) check(R.ai.length === 5, 'the kart of the player who left became a bot'); live.forEach((p) => { who = p.i; p.net.dispose(); p.race.dispose(); p.room.quiet = true; p.room.shut(); });
}
console.log(fails ? `${fails} check(s) failed` : 'All online checks passed'); process.exit(fails ? 1 : 0);
