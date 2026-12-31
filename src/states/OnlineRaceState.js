import { formatTime, ordinal } from '../core/MathUtils.js';
import { store } from '../core/Settings.js';
import { driverById, kartById } from '../data/roster.js';
import { NetRace } from '../net/NetRace.js';
import { STEP } from '../race/Race.js';
import { AIDriver } from '../ai/AIDriver.js';
import { trackById } from '../track/definitions/index.js';
import { h } from '../ui/dom.js';
import { controlsList, settingsPanel } from '../ui/settingsPanel.js';
import { RaceState } from './RaceState.js';

const hex = (c) => '#' + c.toString(16).padStart(6, '0');

/** A race shared with other people. Time comes from the room's clock, so nobody can pause it. */
export class OnlineRaceState extends RaceState {
  constructor(app, room, race) { super(app, { mode: 'race', track: trackById(race.track), difficulty: race.difficulty, seed: race.seed, online: true }); this.room = room; this.info = race; this.off = []; this.online = true; }

  entrants() { const r = this.room; return this.info.entrants.map((e) => ({ driver: driverById(e.driver), kart: kartById(e.kart), name: e.name, human: !!e.owner, isPlayer: e.owner === r.id, remote: e.owner ? e.owner !== r.id : !r.isHost })); }

  begin() {
    const { room, race } = this; this.net = new NetRace(race, room, this.info.entrants.map((e) => e.owner)); this.off.push(room.on('over', (rows) => this.over(rows)), room.on('change', () => this.shown && this.results()));
    race.bus.on('bot', (d) => { if (!this.final) this.hud.toast(`${d.kart.name} left, a bot took over`, 'info', 2600); });
    this.view.introTime = 10; const wait = (this.waitText = h('p', 'Waiting for everyone to load')); this.overlay.replaceChildren(h('div.screen.intro', h('div.plate', h('h1', this.cfg.track.name), wait), !store.seenHelp && h('div.sheet.help.side', h('h1', 'How to drive'), controlsList()))); store.seenHelp = true; store.save(); room.loaded();
  }
  exit() { this.off.forEach((f) => f()); this.net?.dispose(); super.exit(); }

  update(dt, hidden = false) {
    const { race: r, room } = this, p = r.player, t = room.goAt == null ? null : (room.clock() - room.goAt) / 1000; this.app.input.poll();
    if (t == null || t < 0) {
      if (this.view.introDone) { this.view.cine.t = 0; this.view.introDone = false; }
      if (t != null) { this.waitText.textContent = `Starting in ${Math.ceil(-t)}`; if (t > -1.4 && this.view.mode === 'intro') { this.overlay.replaceChildren(); this.hud.el.hidden = false; this.view.beginChase(); this.app.input.clear(); } }
    } else {
      if (r.phase === 'intro') { this.overlay.replaceChildren(); this.hud.el.hidden = false; if (this.view.mode === 'intro') this.view.beginChase(); r.beginCountdown(); }
      if (!p.finished) { if (this.menuEl) { Object.assign(p.input, { throttle: 0, brake: 0, steer: 0, drift: false }); this.app.input.pressed.clear(); } else { const c = this.app.input.drive(p); if (c.reset && r.phase === 'racing' && p.controllable) p.respawn('manual'); } }
      // Catch up with the shared clock, however long this tab was asleep
      for (let n = 0; r.clock + STEP <= t && n < 900 && r.phase !== 'over'; n++) r.update();
      if (r.phase !== 'over') this.net.tick(dt);
    }
    if (hidden) return; if (this.shown && !this.final && (this.tableIn = (this.tableIn ?? 0) - dt) < 0) { this.tableIn = 0.5; this.results(); }
    this.view.update(dt, r.phase === 'intro' || t == null ? 1 : Math.min(1, Math.max(0, (t - r.clock) / STEP))); this.app.audio.update(dt); if (!this.hud.el.hidden) this.hud.update(dt);
  }

  /** Escape opens a menu, but the race goes on behind it. */
  key(e) { if (e.code === 'Escape' && !this.menuEl && !this.shown && !this.app.nav.root) { e.preventDefault?.(); this.menu(); } }
  pause() {}
  menu() {
    const { app } = this, b = (t, fn, cls = '') => h('button.btn' + cls, { 'data-nav': true, onclick: fn }, t); app.input.capture = false; app.audio.ui('back'); const show = (el, back) => { this.menuEl?.remove(); this.menuEl = el; this.root.append(el); app.nav.set(el, back); }, close = () => { this.menuEl?.remove(); this.menuEl = null; app.nav.set(null); app.input.capture = true; app.input.clear(); this.hud.fps.hidden = !store.settings.showFps; document.activeElement?.blur?.(); };
    const main = () => { app.engine.post.setTheme(this.view.theme); show(h('div.screen.dim', h('div.sheet.pause', h('h1', 'Race menu'), h('p.hint', 'The race keeps going while this is open.'), b('Back to the race', close, '.dark'), b('Settings', () => show(h('div.screen.dim', settingsPanel(app, main, true)), main)), b(this.room.isHost ? 'Close the room for everyone' : 'Leave the room', () => app.leaveRoom()))), close); }; main();
  }
  closeMenu() { this.menuEl?.remove(); this.menuEl = null; }

  onFinish(d) { this.finished = true; this.newRec = store.submitTime(this.cfg.track.id, null, Math.min(...d.kart.lapTimes)); this.rt = setTimeout(() => this.open(), 3600); }
  open() { if (this.shown) return; this.shown = true; this.closeMenu(); this.app.input.capture = false; this.hud.el.hidden = true; this.results(); }
  over(rows) {
    const { race: r } = this, p = r.player; this.final = rows; r.phase = 'over'; clearTimeout(this.rt);
    if (!p.finished) { p.finished = true; r.autopilot = new AIDriver(p, r, { skill: 0.5, rng: r.rng }); this.view.finishT = 0; this.view.mode = 'finish'; this.view.cine.t = 0; this.open(); } else if (this.shown) this.results(); else this.rt = setTimeout(() => this.open(), 1800);
  }
  results() {
    const { app, race, room, info } = this, live = !this.final, rows = this.final ? this.final.map((x) => ({ kart: race.karts[x.k], time: x.time, est: x.est, gain: x.gain })) : race.results().map((x) => ({ kart: x.kart, time: x.time, est: x.estimated })), me = race.player, place = rows.findIndex((x) => x.kart === me) + 1, best = me.lapTimes.length ? Math.min(...me.lapTimes) : null;
    const pts = (k) => room.player(info.entrants[k.id].owner)?.points, B = (t, fn, cls = '') => h('button.btn' + cls, { 'data-nav': true, onclick: () => { app.audio.ui('ok'); fn(); } }, t), first = !this.drawn; this.drawn = true;
    const table = h('div.sheet.res', h('h1', live && place && !me.finished ? 'Race over' : place === 1 ? 'You won' : `You finished ${place}${ordinal(place)}`), rows.map((x, i) => h('div.row' + (x.kart === me ? '.me' : ''), { style: { 'animation-delay': `${i * 55}ms`, ...(first ? {} : { animation: 'none' }), '--c': hex(x.kart.driver.color) } }, h('b', String(i + 1)), h('img', { src: app.portraits[x.kart.driver.id], alt: '' }), h('span', x.kart.name, x.kart.human ? '' : h('small.bot', 'bot')), h('time', live && x.est ? 'Still racing' : x.est ? 'Not finished' : formatTime(x.time)), h('em', live ? '' : pts(x.kart) == null ? `+${x.gain}` : `${pts(x.kart)} ${pts(x.kart) === 1 ? 'pt' : 'pts'}`))));
    const side = h('div.sum', h('div.sheet', h('div.kv', h('span', 'Race time'), h('b', me.finishTime == null ? 'Not finished' : formatTime(me.finishTime))), h('div.kv', h('span', 'Best lap'), h('b', formatTime(best))), this.newRec?.lap && h('span.badge', 'New best lap')),
      live ? h('p.wait', 'Waiting for the others to finish') : room.isHost ? [B('Next race', () => room.startRace(), '.go'), B('Back to the room', () => room.toLobby())] : h('p.wait', `Waiting for ${room.host?.name ?? 'the host'} to pick what is next`), B(room.isHost ? 'Close the room' : 'Leave the room', () => app.leaveRoom()));
    const s = h('div.screen.results', table, side), had = app.nav.root != null; this.overlay.replaceChildren(s); const key = live ? 'live' : 'final'; if (this.navKey !== key || !had || !document.activeElement || document.activeElement === document.body) { this.navKey = key; app.nav.set(s, null, s.querySelector('.go') ?? s.querySelector('.btn')); } else app.nav.root = s;
  }
}
