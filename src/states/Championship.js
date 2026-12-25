import { DRIVERS, GP_POINTS, KARTS, driverById, kartById } from '../data/roster.js';
import { TRACKS } from '../track/definitions/index.js';

const shuffled = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

/** Player plus seven rivals. Grid order is front to back. */
export function makeField(loadout) {
  const me = { driver: driverById(loadout.driver), kart: kartById(loadout.kart), isPlayer: true };
  const rivals = shuffled(DRIVERS.filter((d) => d.id !== me.driver.id)).map((driver) => ({ driver, kart: KARTS[Math.floor(Math.random() * KARTS.length)], isPlayer: false }));
  return [...rivals, me];
}

/** Four races, points for every finisher, leader starts the next race from the back. */
export class Championship {
  constructor(loadout, difficulty) { this.field = makeField(loadout); this.difficulty = difficulty; this.round = 0; this.tracks = TRACKS; this.points = Object.fromEntries(this.field.map((e) => [e.driver.id, 0])); this.last = {}; }
  get track() { return this.tracks[this.round]; }
  get done() { return this.round >= this.tracks.length; }
  grid() { return this.round === 0 ? this.field : [...this.standings()].reverse(); }
  score(results) { this.last = {}; results.forEach((r, i) => { this.last[r.driver.id] = GP_POINTS[i]; this.points[r.driver.id] += GP_POINTS[i]; }); this.lastOrder = results.map((r) => r.driver.id); this.round++; }
  standings() { return [...this.field].sort((a, b) => this.points[b.driver.id] - this.points[a.driver.id] || (this.lastOrder?.indexOf(a.driver.id) ?? 0) - (this.lastOrder?.indexOf(b.driver.id) ?? 0)); }
  place() { return this.standings().findIndex((e) => e.isPlayer) + 1; }
}
