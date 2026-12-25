// Forces a lone kart down every shortcut (and then never) and compares lap times.
import { TRACKS } from '../src/track/definitions/index.js';
import { DRIVERS, KARTS } from '../src/data/roster.js';
import { initPhysics } from '../src/physics/PhysicsWorld.js';
import { Race } from '../src/race/Race.js';
await initPhysics();
for (const def of TRACKS) for (const force of [0, 1]) {
  const race = new Race({ trackDef: def, mode: 'time', entrants: [{ driver: DRIVERS[0], kart: KARTS[0] }], seed: 5 });
  race.ai[0].forceBranch = force; race.ai[0].skill = 0.95; const log = [];
  race.bus.on('respawn', (d) => log.push(d.reason + '@' + race.track.main.ctrl[d.kart.loc.i].toFixed(1)));
  race.bus.on('hit', (d) => log.push(d.kind));
  race.beginCountdown(); let n = 0, br = 0;
  while (race.finishers.length < 1 && n < 60 * 240) { race.update(); n++; br += !!race.karts[0].loc.branch; }
  console.log(def.id, force ? 'shortcut' : 'main    ', race.karts[0].lapTimes.map((t) => t.toFixed(2)).join(' '), 'branch s', (br / 60).toFixed(1), log.join(' '));
  race.dispose();
}
process.exit(0);
