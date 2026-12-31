import { formatTime, ordinal } from '../core/MathUtils.js';
import { store } from '../core/Settings.js';
import { driverById, kartById } from '../data/roster.js';
import { GhostPlayer, GhostRecorder } from '../race/Ghost.js';
import { Race, STEP } from '../race/Race.js';
import { RaceView } from '../race/RaceView.js';
import { h } from '../ui/dom.js';
import { Hud } from '../ui/Hud.js';
import { controlsList, settingsPanel } from '../ui/settingsPanel.js';
import { makeField } from './Championship.js';

const hex = (c) => '#' + c.toString(16).padStart(6, '0');

/** Owns one race from loading screen to results. */
export class RaceState {
  constructor(app, cfg) { this.app = app; this.cfg = cfg; this.acc = 0; this.paused = false; }

  entrants() { const { cfg } = this, L = store.loadout; return cfg.cup ? cfg.cup.grid() : cfg.mode === 'race' ? makeField(L) : [{ driver: driverById(L.driver), kart: kartById(L.kart), isPlayer: true }]; }

  enter() {
    const { app, cfg } = this;
    this.race = new Race({ trackDef: cfg.track, mode: cfg.mode, difficulty: cfg.difficulty, entrants: this.entrants(), seed: cfg.seed, online: !!cfg.online }); this.view = new RaceView(this.race, app.engine, store.settings);
    if (cfg.mode === 'time') { this.rec = new GhostRecorder(); const g = store.ghosts[cfg.track.id]; if (g) this.view.setGhost(new GhostPlayer(g.d), driverById(g.driver), kartById(g.kart)); }
    this.root = h('div.screen'); app.ui.append(this.root); this.hud = new Hud(this.race, app.portraits, { settings: store.settings, portraits: app.portraits, known: app.knownItems }); this.hud.el.hidden = true; this.root.append(this.hud.el);
    this.view.prewarm(); app.audio.startRace(this.race); app.audio.song(cfg.track.musicKey); this.race.bus.on('finish', (d) => { if (d.kart === this.race.player) this.onFinish(d); });
    this.overlay = h('div.screen'); this.root.append(this.overlay); app.input.capture = true; app.input.clear(); this.offKey = app.input.onKey((e) => this.key(e)); this.onBlur = () => { if (document.hidden && this.race.phase !== 'over' && !this.finished) this.pause(); }; document.addEventListener('visibilitychange', this.onBlur);
    this.begin();
  }
  begin() { if (!store.seenHelp) this.help(); else this.intro(); }
  exit() { this.app.engine.renderer.info.reset(); document.removeEventListener('visibilitychange', this.onBlur); this.offKey?.(); this.app.input.capture = false; this.app.nav.set(null); this.app.audio.pause(false); this.app.audio.stopRace(); this.hud.dispose(); this.view.dispose(); this.race.dispose(); this.root.remove(); clearTimeout(this.rt); }

  help() {
    const done = () => { store.seenHelp = true; store.save(); this.app.audio.ui('ok'); this.app.nav.set(null); this.app.input.capture = true; this.intro(); }; this.view.introTime = 1e9; this.app.input.capture = false;
    const p = h('div.screen.dim', h('div.sheet.help', h('h1', 'How to drive'), controlsList(), h('p.hint', 'Drifts charge sparks: blue, orange, then violet. Let go of Shift for a boost, and a bigger one for later colours. Hold W just after the countdown hits 1 for a rocket start.'), h('button.btn.go', { 'data-nav': true, 'data-first': true, onclick: done }, 'Got it'))); this.overlay.replaceChildren(p); this.app.nav.set(p, done);
  }
  intro() {
    this.view.introTime = 6.2; this.view.cine.t = 0; this.view.introDone = false; const c = this.cfg, t = c.cup ? `Grand Prix, race ${c.cup.round + 1} of ${c.cup.tracks.length}` : c.mode === 'race' ? `${this.race.laps} laps, eight karts` : c.mode === 'time' ? 'Three laps against the clock' : 'Free ride';
    this.overlay.replaceChildren(h('div.screen.intro', h('div.plate', h('h1', c.track.name), h('p', t)), h('div.skip', 'Enter to skip'))); this.skippable = true; this.overlay.onclick = () => this.skip();
  }
  skip() { if (!this.skippable) return; this.skippable = false; this.overlay.onclick = null; this.overlay.replaceChildren(); this.hud.el.hidden = false; this.view.beginChase(); this.race.beginCountdown(); if (this.race.mode === 'free') this.race.countdown = 1.2; this.app.input.clear(); }
  key(e) { if (e.code === 'Escape' && !this.paused && !this.finished && !this.app.nav.root) { e.preventDefault?.(); this.pause(); } else if ((e.code === 'Enter' || e.code === 'Space') && this.skippable) this.skip(); }

  pause() {
    if (this.paused || this.finished) return; this.paused = true; this.app.input.capture = false; this.app.audio.ui('back'); setTimeout(() => this.paused && this.app.audio.pause(true), 140); this.pauseMenu();
  }
  pauseMenu() {
    const { app } = this, b = (t, fn, cls = '') => h('button.btn' + cls, { 'data-nav': true, onclick: fn }, t); app.audio.pause(true);
    const p = h('div.screen.dim', h('div.sheet.pause', h('h1', 'Paused'), b('Resume', () => this.resume(), '.dark'), b('Restart', () => this.restart()), b('Settings', () => { app.audio.pause(false); const s = h('div.screen.dim', settingsPanel(app, () => { app.engine.post.setTheme(this.view.theme); this.pauseMenu(); }, true)); this.pauseEl.replaceWith(s); this.pauseEl = s; app.nav.set(s, () => { app.engine.post.setTheme(this.view.theme); this.pauseMenu(); }); }), b(this.cfg.cup ? 'Quit Grand Prix' : 'Quit to menu', () => app.menu())));
    if (this.pauseEl?.isConnected) this.pauseEl.replaceWith(p); else this.root.append(p); this.pauseEl = p; app.nav.set(p, () => this.resume());
  }
  resume() { this.paused = false; this.pauseEl?.remove(); this.pauseEl = null; this.app.nav.set(null); this.app.input.capture = true; this.app.input.clear(); this.app.audio.pause(false); this.hud.fps.hidden = !store.settings.showFps; document.activeElement?.blur?.(); }
  restart() { this.app.audio.ui?.('start'); this.app.race(this.cfg); }

  onFinish(d) {
    this.finished = true; const m = this.cfg.mode, k = d.kart, best = Math.min(...k.lapTimes); this.newRec = store.submitTime(this.cfg.track.id, m === 'time' ? d.time : null, best);
    if (m === 'time' && this.newRec.total && this.rec) { store.ghosts[this.cfg.track.id] = { d: this.rec.data, driver: k.driver.id, kart: k.kartDef.id }; store.save(); } this.rt = setTimeout(() => this.results(), 4300);
  }
  results() {
    const { app, cfg, race } = this, res = race.results(), mine = res.find((r) => r.isPlayer), place = res.indexOf(mine) + 1, B = (t, fn, cls = '') => h('button.btn' + cls, { 'data-nav': true, onclick: () => { app.audio.ui('ok'); fn(); } }, t);
    if (cfg.cup && !this.scored) { this.scored = true; cfg.cup.score(res); } app.input.capture = false; this.hud.el.hidden = true;
    const row = (r, i, right) => h('div.row' + (r.isPlayer ? '.me' : ''), { style: { 'animation-delay': `${i * 55}ms`, '--c': hex(r.driver.color) } }, h('b', String(i + 1)), h('img', { src: app.portraits[r.driver.id], alt: '' }), h('span', r.driver.name), right[0], h('em', right[1]));
    const sum = h('div.sheet', h('div.kv', h('span', 'Race time'), h('b', formatTime(mine.time))), h('div.kv', h('span', 'Best lap'), h('b', formatTime(mine.best))), this.newRec.lap && h('span.badge', 'New best lap')); let left, main;
    if (cfg.mode === 'time') { const m = cfg.track.medals; left = h('div.sheet.res', h('h1', this.newRec.total ? 'New record' : 'Run complete'), race.player.lapTimes.map((t, i) => h('div.row' + (t === mine.best ? '.me' : ''), { style: { 'animation-delay': `${i * 80}ms` } }, h('b', String(i + 1)), h('span'), h('span', `Lap ${i + 1}`), h('time', formatTime(t)), h('em', t === mine.best ? 'Best' : ''))), h('div.medals', [['Gold', '#ffc31f'], ['Silver', '#ccd6ea'], ['Bronze', '#f0a06a']].map(([n, c], i) => h('div.medal' + (mine.time <= m[i] ? '.won' : ''), { style: { '--m': c } }, n, h('br'), formatTime(m[i]))))); }
    else left = h('div.sheet.res', h('h1', place === 1 ? 'You won' : `You finished ${place}${ordinal(place)}`), res.map((r, i) => row(r, i, [h('time', formatTime(r.time)), cfg.cup ? `+${cfg.cup.last[r.driver.id]}` : ''])));
    if (cfg.cup) main = B('Championship standings', () => this.standings(), '.go'); else main = B(cfg.mode === 'time' ? 'Try again' : 'Next race', () => (cfg.mode === 'time' ? this.restart() : app.race({ ...cfg, track: app.nextTrack(cfg.track) })), '.go');
    const s = h('div.screen.results', left, h('div.sum', sum, main, !cfg.cup && (cfg.mode === 'time' ? B('Next track', () => app.race({ ...cfg, track: app.nextTrack(cfg.track) })) : B('Restart', () => this.restart())), B(cfg.cup ? 'Quit Grand Prix' : 'Main menu', () => app.menu()))); this.overlay.replaceChildren(s); app.nav.set(s, null, s.querySelector('.go'));
  }
  standings() {
    const { app, cfg } = this, cup = cfg.cup, list = cup.standings(), row = (r, i) => h('div.row' + (r.isPlayer ? '.me' : ''), { style: { 'animation-delay': `${i * 55}ms`, '--c': hex(r.driver.color) } }, h('b', String(i + 1)), h('img', { src: app.portraits[r.driver.id], alt: '' }), h('span', r.driver.name), h('small', `+${cup.last[r.driver.id]}`), h('em', `${cup.points[r.driver.id]} pts`));
    const s = h('div.screen.results', h('div.sheet.res', h('h1', cup.done ? 'Final standings' : 'Championship'), list.map(row)), h('div.sum', h('div.sheet', cup.done ? h('p', 'Four races done. Time for the podium.') : h('p', `Next: ${cup.track.name}. The leader starts from the back of the grid.`)), h('button.btn.go', { 'data-nav': true, onclick: () => { app.audio.ui('start'); cup.done ? app.podium(cup) : app.race({ ...cfg, track: cup.track }); } }, cup.done ? 'To the podium' : 'Next race'), h('button.btn', { 'data-nav': true, onclick: () => app.menu() }, 'Quit Grand Prix'))); this.overlay.replaceChildren(s); app.nav.set(s);
  }

  update(dt) {
    if (this.paused) { this.view.update(dt, 1, true); return; }
    const r = this.race, p = r.player; this.app.input.poll();
    if (this.view.introDone && this.skippable) this.skip();
    if (!p.finished && r.phase !== 'intro') { const c = this.app.input.drive(p); if (c.reset && r.phase === 'racing' && p.controllable) p.respawn('manual'); } else this.app.input.pressed.clear();
    this.acc = Math.min(this.acc + dt, STEP * 6); while (this.acc >= STEP) { this.acc -= STEP; r.update(); if (this.rec && r.phase === 'racing' && !p.finished) this.rec.sample(p, r.time); }
    this.view.update(dt, this.acc / STEP); this.app.audio.update(dt); if (!this.hud.el.hidden) this.hud.update(dt);
  }
  resize(a) { this.view.resize(a); }
}
