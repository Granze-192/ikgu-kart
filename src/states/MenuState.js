import { formatTime } from '../core/MathUtils.js';
import { store } from '../core/Settings.js';
import { DIFFICULTIES, DRIVERS, KARTS, combinedStats, driverById, kartById } from '../data/roster.js';
import { TRACKS } from '../track/definitions/index.js';
import { h } from '../ui/dom.js';
import { LOGO_MARK } from '../ui/icons.js';
import { settingsPanel } from '../ui/settingsPanel.js';
import { onlineScreen, roomScreen } from './roomScreens.js';

const hex = (c) => '#' + c.toString(16).padStart(6, '0');
export const MODES = { single: 'Single race', time: 'Time trial', free: 'Free ride' };

/** Home, garage, track select and settings, drawn over the live paddock scene. */
export class MenuState {
  constructor(app, start = 'home', message = '') { this.app = app; this.start = start; this.message = message; }
  enter() { this.root = h('div.screen'); this.app.ui.append(this.root); this.app.audio.song('menu'); this.app.showroom.show(store.loadout.driver, store.loadout.kart); this[this.start]?.(); }
  exit() { this.gone = true; this.onRoom = null; clearInterval(this.roomTimer); this.root.remove(); this.app.nav.set(null); }
  update(dt) { this.app.showroom.update(dt); }
  swap(el, back, first) { this.onRoom = null; this.root.replaceChildren(el); this.app.nav.set(el, back, first); }
  click(fn, snd = 'ok') { return () => { this.app.audio.ui(snd); fn(); }; }

  online() { onlineScreen(this, this.message); this.message = ''; }
  room() { roomScreen(this); }

  home() {
    this.app.showroom.setView('home'); const L = store.loadout, slot = (t, sub, fn, cls = '') => h('li', h('button.slot' + cls, { 'data-nav': true, onclick: this.click(fn) }, h('b', t), h('span', sub)));
    const quick = () => { this.app.audio.ui('start'); const t = TRACKS[Math.floor(Math.random() * TRACKS.length)]; this.app.race({ mode: 'race', track: t, difficulty: store.settings.difficulty }); };
    this.swap(h('div.screen.home', h('h1.logo', { html: LOGO_MARK + '<span>Sparkwheel</span>' }),
      h('ul.grid', slot('Play', 'Straight onto a random track', quick, '.main'), slot('Online', 'Race your friends', () => this.online()), slot('Grand Prix', 'Four tracks, one trophy', () => this.app.grandPrix()), slot('Single Race', 'Pick a track, beat seven rivals', () => this.tracks('single')), slot('Time Trial', 'You, the clock and your ghost', () => this.tracks('time')), slot('Free Ride', 'Explore with nobody around', () => this.tracks('free')), slot('Kart Selection', 'Driver and chassis', () => this.garage()), slot('Settings', 'Sound, graphics, controls', () => this.settings())),
      h('div.home-foot', 'Arrow keys and Enter, mouse, or a gamepad'), h('div.ride', h('b', driverById(L.driver).name), h('span', `in the ${kartById(L.kart).name}`))), null, this.lastHome != null ? this.root.querySelectorAll('.slot')[this.lastHome] : null);
    this.root.querySelectorAll('.slot').forEach((s, i) => { s.addEventListener('click', () => { this.lastHome = i; }); s.addEventListener('pointerenter', () => { s.focus({ preventScroll: true }); }); }); if (this.lastHome) requestAnimationFrame(() => this.root.querySelectorAll('.slot')[this.lastHome]?.focus());
  }

  tracks(mode) {
    this.app.showroom.setView('away'); let sel = this.lastTrack ?? 0; const cards = TRACKS.map((t, i) => { const r = store.records[t.id] ?? {}, m = t.medals, won = r.total ? (r.total <= m[0] ? 'Gold' : r.total <= m[1] ? 'Silver' : r.total <= m[2] ? 'Bronze' : null) : null;
      return h('button.card', { 'data-nav': true, onclick: () => { if (sel === i) go(); else { pick(i); this.app.audio.ui('move'); } }, onfocus: () => pick(i) }, h('img', { src: `${import.meta.env.BASE_URL}previews/${t.id}.jpg`, alt: '' }), h('div.card-b', h('h3', t.name), h('p', t.blurb), h('div.level', { title: `Difficulty ${t.difficulty} of 3` }, [1, 2, 3].map((n) => h('i' + (n <= t.difficulty ? '.on' : '')))), h('div.rec', mode === 'time' ? (r.total ? `Best ${formatTime(r.total)}${won ? ', ' + won.toLowerCase() : ''}` : `Gold ${formatTime(m[0])}`) : r.lap ? `Best lap ${formatTime(r.lap)}` : 'No lap time yet'))); });
    const pick = (i) => { sel = this.lastTrack = i; cards.forEach((c, k) => c.classList.toggle('sel', k === i)); }, go = () => { this.app.audio.ui('start'); this.app.race({ mode: mode === 'single' ? 'race' : mode, track: TRACKS[sel], difficulty: mode === 'time' ? 'normal' : store.settings.difficulty }); };
    this.swap(h('div.screen.tracks', h('div.head', h('button.btn', { 'data-nav': true, onclick: this.click(() => this.home(), 'back') }, 'Back'), h('h1', MODES[mode])), h('div.cards', cards), h('div.bar', mode === 'single' ? h('div', h('span.lbl', 'Rivals'), this.seg(DIFFICULTIES.map((d) => [d.id, d.name]), store.settings.difficulty, (v) => { store.settings.difficulty = v; store.save(); })) : h('span.lbl', mode === 'time' ? 'Three laps, three Fizz Cans, no item boxes' : 'No laps, no rivals, items on'), h('button.btn.go', { 'data-nav': true, onclick: go }, mode === 'free' ? 'Go for a ride' : 'Start race'))), () => this.home(), cards[sel]); pick(sel);
  }

  seg(opts, value, fn) { const box = h('span.seg'); box.append(...opts.map(([v, t]) => h('button' + (v === value ? '.on' : ''), { 'data-nav': true, onclick: (e) => { box.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === e.currentTarget)); this.app.audio.ui('tick'); fn(v); } }, t))); return box; }

  garage(done = () => this.home()) {
    this.app.showroom.setView('garage'); const L = store.loadout, name = h('h2'), kind = h('p'), stats = ['speed', 'accel', 'handling', 'drift', 'weight'].map((k) => { const i = h('i'); return [k, i, h('div.stat', h('span', { speed: 'Top speed', accel: 'Acceleration', handling: 'Handling', drift: 'Drift', weight: 'Weight' }[k]), h('div', i))]; });
    const draw = () => { const d = driverById(L.driver), k = kartById(L.kart), s = combinedStats(d, k); name.textContent = d.name; kind.textContent = `${d.kind}. ${d.line}.`; stats.forEach(([q, i]) => { i.style.width = s[q] * 10 + '%'; }); faces.forEach((f) => f.classList.toggle('on', f.dataset.id === L.driver)); bodies.forEach((b) => b.classList.toggle('on', b.dataset.id === L.kart)); this.app.showroom.show(L.driver, L.kart); store.save(); };
    const faces = DRIVERS.map((d) => h('button.face', { 'data-nav': true, 'data-id': d.id, title: d.name, 'aria-label': d.name, style: { '--c': hex(d.color) }, onclick: () => { L.driver = d.id; this.app.audio.ui('ok'); draw(); } }, h('img', { src: this.app.portraits[d.id], alt: '' }))), bodies = KARTS.map((k) => h('button.bodyb', { 'data-nav': true, 'data-id': k.id, onclick: () => { L.kart = k.id; this.app.audio.ui('ok'); draw(); } }, h('b', k.name), h('span', k.line)));
    this.swap(h('div.screen.garage', h('div.head', h('button.btn', { 'data-nav': true, onclick: this.click(done, 'back') }, 'Back'), h('h1', 'Kart selection')), h('div.sheet.roster', h('h2', 'Driver'), h('div.faces', faces), h('h2', 'Kart'), h('div.bodies', bodies)), h('div.sheet.who', name, kind, stats.map((s) => s[2]), h('button.btn.go', { 'data-nav': true, onclick: this.click(done) }, 'Use this kart'))), done, faces.find((f) => f.dataset.id === L.driver)); draw();
  }

  settings() { this.app.showroom.setView('away'); const p = settingsPanel(this.app, () => this.home()); this.swap(h('div.screen.dim', p), () => this.home()); }
}
