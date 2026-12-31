/** Persistent settings, loadout and records. Falls back to memory if storage is blocked. */
const KEY = 'sparkwheel.v1';
const DEFAULTS = {
  settings: { master: 0.8, music: 0.6, sfx: 0.9, quality: 'high', adaptive: true, cameraDistance: 'normal', cameraShake: true, cameraTilt: true, speedEffects: true, difficulty: 'normal', showFps: false },
  loadout: { driver: 'pim', kart: 'pebble' }, records: {}, cups: {}, ghosts: {}, seenHelp: false, name: '',
};
const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] ? merge(a[k], b[k]) : b[k]; return o; };
class Store {
  constructor() { let d = {}; try { d = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { /* first run or blocked */ } Object.assign(this, merge(DEFAULTS, d)); }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ settings: this.settings, loadout: this.loadout, records: this.records, cups: this.cups, ghosts: this.ghosts, seenHelp: this.seenHelp, name: this.name })); } catch { /* keep playing without persistence */ } }
  reset() { this.records = {}; this.cups = {}; this.ghosts = {}; this.save(); }
  /** Returns which records were beaten. */
  submitTime(track, total, lap) { const r = (this.records[track] ??= {}), out = { total: false, lap: false }; if (total != null && !(r.total <= total)) { r.total = total; out.total = true; } if (lap != null && !(r.lap <= lap)) { r.lap = lap; out.lap = true; } this.save(); return out; }
}
export const store = new Store();
