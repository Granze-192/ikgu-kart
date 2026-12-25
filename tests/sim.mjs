// Headless race simulation: every track, every kart driven by the AI through real Rapier physics.
import { TRACKS } from '../src/track/definitions/index.js';
import { DRIVERS, KARTS } from '../src/data/roster.js';
import { initPhysics } from '../src/physics/PhysicsWorld.js';
import { Race } from '../src/race/Race.js';
import { AIDriver } from '../src/ai/AIDriver.js';

const verbose = process.argv.includes('-v');
const only = process.argv.find((a) => a.startsWith('--track='))?.slice(8);
const diffs = process.argv.find((a) => a.startsWith('--diff='))?.slice(7).split(',') ?? ['normal'];
await initPhysics();
let failures = 0;
const check = (ok, msg) => { if (!ok) { failures++; console.log('   FAIL', msg); } };

for (const def of TRACKS) {
  if (only && def.id !== only) continue;
  for (const difficulty of diffs) {
    const entrants = DRIVERS.map((driver, i) => ({ driver, kart: KARTS[i % KARTS.length], isPlayer: i === 7 }));
    const race = new Race({ trackDef: def, mode: 'race', difficulty, entrants, seed: 1234 });
    // Stand-in for the human: same controls, expert skill
    const bot = new AIDriver(race.player, race, { skill: 0.9, rng: race.rng });
    const ev = {};
    for (const t of ['hit', 'respawn', 'bump', 'boost', 'driftTier', 'itemUse', 'strike', 'trick', 'shieldBreak', 'explosion', 'orbBlock', 'land']) race.bus.on(t, (d) => {
      ev[t] = (ev[t] ?? 0) + 1;
      if (t === 'respawn') { const k = d.kart; (ev.where ??= []).length < 14 && ev.where.push(`${d.reason}@${race.track.main.ctrl[k.loc.i].toFixed(1)}${k.loc.branch ? 'B' : ''} lat${k.loc.lateral.toFixed(1)}`); }
      if (t === 'itemUse') (ev.items ??= {})[d.item] = (ev.items[d.item] ?? 0) + 1;
      if (t === 'hit') { const near = d.source ? 'item' : race.hazards.list.reduce((b, h) => { const q = h.pos.distanceTo(d.kart.pos); return q < b[0] ? [q, h.type] : b; }, [9, '?'])[1]; const key = d.kind + ':' + near; (ev.kinds ??= {})[key] = (ev.kinds[key] ?? 0) + 1; }
    });
    race.beginCountdown();
    const t0 = performance.now();
    let steps = 0, maxV = 0, offroad = 0, branch = 0, air = 0;
    while (race.phase !== 'over' && steps < 60 * 400) {
      if (!race.player.finished) bot.update(1 / 60);
      race.update(); steps++;
      for (const k of race.karts) {
        maxV = Math.max(maxV, k.speed); if (k.surface.off) offroad++; if (k.loc.branch) branch++; if (!k.grounded) air++;
        if (!Number.isFinite(k.pos.x + k.pos.y + k.pos.z)) { check(false, 'NaN position'); steps = 1e9; break; }
      }
    }
    const ms = (performance.now() - t0) / steps;
    const res = race.results();
    console.log(`${def.id}/${difficulty}: ${steps} steps, ${ms.toFixed(2)} ms/step, player P${res.findIndex((r) => r.isPlayer) + 1}, vmax ${maxV.toFixed(1)}, off ${(offroad / steps / 8 * 100).toFixed(1)}%, branch ${(branch / steps / 8 * 100).toFixed(1)}%, air ${(air / steps / 8 * 100).toFixed(1)}%`);
    console.log('   ' + res.map((r) => `${r.driver.name} ${r.time.toFixed(1)}${r.estimated ? '~' : ''}`).join(' | '));
    if (verbose) console.log('  ', JSON.stringify(ev));
    check(res.length === 8, 'eight results');
    check(race.player.finished, 'player bot finished');
    check(race.player.lapTimes.length === def.laps, 'three timed laps');
    check(race.finishers.length >= 5 || (difficulty === "easy" && race.karts.every((k) => k.dist > race.track.length * def.laps * 0.85)), `field stays together (${race.finishers.length} finished)`);
    check((ev.respawn ?? 0) < 14, `few respawns (${ev.respawn})`);
    check((ev.driftTier ?? 0) > 20, 'AI uses drift charge');
    check(Object.keys(ev.items ?? {}).length >= 5, 'at least five item types used');
    race.dispose();
  }
}
console.log(failures ? `${failures} check(s) failed` : 'All simulation checks passed');
process.exit(failures ? 1 : 0);
