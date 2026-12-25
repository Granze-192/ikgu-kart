import { clamp, formatTime, ordinal } from '../core/MathUtils.js';
import { DRIFT_TIERS } from '../vehicle/Kart.js';
import { ITEMS, ITEM_IDS } from '../items/ItemDefs.js';
import { itemIcon } from './icons.js';
import { h, setClass, setStyle, setText } from './dom.js';

const ARC = 2 * Math.PI * 52 * 0.75, TIER = ['#ffffff', '#2fb5ff', '#ff9a1f', '#c266ff'];
const kmh = (v) => Math.round(Math.abs(v) * 3.55);

/** In-race overlay. Text nodes are only written when their value changes. */
export class Hud {
  constructor(race, portraits, opts) {
    this.race = race; this.me = race.player; this.opts = opts; const solo = race.karts.length === 1, free = race.mode === 'free';
    this.el = h('div.hud');
    this.pos = h('span.pos-n', '1'); this.ord = h('span.pos-o', 'st'); this.posBox = h('div.pos', { hidden: solo }, this.pos, this.ord);
    this.lap = h('b', '1'); this.time = h('div.clock-t', '0:00.000'); this.split = h('div.clock-s');
    this.clock = h('div.clock', this.time, h('div.clock-l', free ? h('span', 'Free ride') : ['Lap ', this.lap, ` of ${race.laps}`]), this.split);
    this.icon = h('div.item-i'); this.count = h('div.item-n'); this.item = h('div.item', this.icon, this.count, h('div.item-k', 'E'));
    this.speed = h('b', '0'); this.gauge = h('div.gauge', { html: `<svg viewBox="0 0 120 120"><g transform="rotate(135 60 60)" fill="none" stroke-linecap="round"><circle cx="60" cy="60" r="52" stroke="rgba(29,36,72,.72)" stroke-width="13" stroke-dasharray="${ARC} 999"/><circle class="g-s" cx="60" cy="60" r="52" stroke="#ffc31f" stroke-width="7" stroke-dasharray="0 999"/><circle cx="60" cy="60" r="40" stroke="rgba(29,36,72,.6)" stroke-width="7" stroke-dasharray="${ARC * 0.769} 999"/><circle class="g-d" cx="60" cy="60" r="40" stroke="#fff" stroke-width="4.500" stroke-dasharray="0 999"/></g></svg>` }, h('div.gauge-t', this.speed, h('span', 'km/h')));
    this.gs = this.gauge.querySelector('.g-s'); this.gd = this.gauge.querySelector('.g-d');
    this.map = h('canvas.map', { width: 360, height: 360 }); this.board = h('div.board', { hidden: solo }); this.rows = solo ? [] : race.karts.map((k) => { const n = h('i', '1'), r = h('div.board-r' + (k.isPlayer ? '.me' : ''), n, h('img', { src: portraits[k.driver.id], alt: '' }), h('span', k.driver.name)); r.k = k; r.n = n; this.board.append(r); return r; });
    this.big = h('div.big'); this.note = h('div.note'); this.warn = h('div.warn', 'Wrong way'); this.alert = h('div.alert', h('span', { html: itemIcon('hornet') }), h('b', '!')); this.lines = h('div.toasts'); this.fps = h('div.fps', { hidden: !opts.settings.showFps });
    this.el.append(this.posBox, this.clock, this.item, this.gauge, this.map, this.board, this.big, this.note, this.warn, this.alert, this.lines, this.fps); this.drawTrack(); this.bind(); this.frames = 0; this.ft = 0;
  }

  bind() {
    const b = this.race.bus, me = this.me, mine = (d) => d.kart === me;
    b.on('count', (d) => this.showBig(String(d.n), 'c' + d.n)); b.on('go', () => this.showBig('Go!', 'go', 900));
    b.on('rocketStart', (d) => this.toast(d.perfect ? 'Perfect launch' : 'Good launch', 'good'));
    b.on('lap', (d) => { if (mine(d)) { this.split.textContent = `Lap ${d.lap - 1}: ${formatTime(d.lapTime)}`; this.split.className = 'clock-s show' + (d.best && d.lap > 2 ? ' best' : ''); clearTimeout(this.st); this.st = setTimeout(() => this.split.classList.remove('show'), 4200); if (d.best && d.lap > 2 && !d.kart.finished) this.toast('Fastest lap so far', 'good'); } });
    b.on('finalLap', (d) => { if (mine(d)) this.showNote('Final lap'); });
    b.on('finish', (d) => { if (mine(d)) { this.showBig(this.race.karts.length > 1 ? `${d.rank}${ordinal(d.rank)}` : 'Finish', 'fin', 2600); this.el.classList.add('done'); } });
    b.on('strike', (d) => { if (d.by === me) this.toast(`Hit ${d.on.driver.name}`, 'good'); else if (d.on === me && d.by) this.toast(`${d.by.driver.name} got you`, 'bad'); }); b.on('boost', (d) => { if (mine(d)) { if (d.kind === 'slip') this.toast('Slipstream', 'info'); if (d.kind === 'trick') this.toast('Trick boost', 'info'); } });
    b.on('itemReady', (d) => { if (mine(d)) { this.item.classList.remove('pop'); void this.item.offsetWidth; this.item.classList.add('pop'); if (!this.opts.known.has(d.item)) { this.opts.known.add(d.item); this.toast(ITEMS[d.item].use, 'info', 3200); } } }); b.on('shieldBreak', (d) => { if (mine(d)) this.toast('Bubble saved you', 'info'); });
  }
  showBig(t, cls, ms = 850) { this.big.textContent = t; this.big.className = 'big'; void this.big.offsetWidth; this.big.className = `big on ${cls}`; clearTimeout(this.bt); this.bt = setTimeout(() => { this.big.className = 'big'; }, ms); }
  showNote(t) { this.note.textContent = t; this.note.className = 'note'; void this.note.offsetWidth; this.note.className = 'note on'; setTimeout(() => { this.note.className = 'note'; }, 2400); }
  toast(t, kind = 'info', ms = 1700) { const e = h('div.toast.' + kind, t); this.lines.append(e); while (this.lines.children.length > 3) this.lines.firstChild.remove(); setTimeout(() => e.classList.add('out'), ms); setTimeout(() => e.remove(), ms + 260); }

  drawTrack() {
    const t = this.race.track, m = t.main, b = t.bounds, S = 360, pad = 34, k = Math.min((S - pad * 2) / (b.maxX - b.minX), (S - pad * 2) / (b.maxZ - b.minZ)), ox = S / 2 - ((b.minX + b.maxX) / 2) * k, oz = S / 2 - ((b.minZ + b.maxZ) / 2) * k; this.mp = (x, z) => [ox + x * k, oz + z * k];
    const c = this.base = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.lineJoin = x.lineCap = 'round';
    const line = (p, w, col) => { x.beginPath(); for (let i = 0; i < p.count; i += 3) { const [u, v] = this.mp(p.px[i], p.pz[i]); i ? x.lineTo(u, v) : x.moveTo(u, v); } if (p.closed) x.closePath(); x.lineWidth = w; x.strokeStyle = col; x.stroke(); };
    for (const q of t.branches) { line(q.path, 12, 'rgba(29,36,72,.75)'); line(q.path, 5, 'rgba(255,255,255,.55)'); } line(m, 21, 'rgba(29,36,72,.85)'); line(m, 11, '#ffffff');
    const [u, v] = this.mp(m.px[0], m.pz[0]), a = Math.atan2(m.tz[0], m.tx[0]); x.save(); x.translate(u, v); x.rotate(a); for (let i = 0; i < 4; i++) { x.fillStyle = i % 2 ? '#fff' : '#e8283c'; x.fillRect(-4, -14 + i * 7, 8, 7); } x.restore();
    this.dots = this.race.karts.map((q) => { const d = document.createElement('img'); d.src = this.opts.portraits[q.driver.id]; return d; });
  }
  drawMap() {
    const x = this.map.getContext('2d'); x.clearRect(0, 0, 360, 360); x.drawImage(this.base, 0, 0); const order = [...this.race.karts].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0) || b.rank - a.rank);
    for (const k of order) { const [u, v] = this.mp(k.pos.x, k.pos.z), r = k.isPlayer ? 17 : 11.5; x.beginPath(); x.arc(u, v, r + 3, 0, 7); x.fillStyle = k.isPlayer ? '#ffc31f' : '#1d2448'; x.fill(); if (k.isPlayer) { x.save(); x.translate(u, v); x.rotate(Math.atan2(Math.cos(k.yaw), Math.sin(k.yaw))); x.beginPath(); x.moveTo(r + 14, 0); x.lineTo(r, -9); x.lineTo(r, 9); x.fill(); x.restore(); } x.beginPath(); x.arc(u, v, r, 0, 7); x.fillStyle = '#' + k.driver.color.toString(16).padStart(6, '0'); x.fill(); const im = this.dots[k.id]; if (im.complete && im.naturalWidth) { x.save(); x.clip(); x.drawImage(im, u - r * 1.12, v - r * 1.12, r * 2.24, r * 2.24); x.restore(); } }
    for (const p of this.race.items.shots) if (p.type === 'hornet') { const [u, v] = this.mp(p.pos.x, p.pos.z); x.beginPath(); x.arc(u, v, 5, 0, 7); x.fillStyle = '#e8283c'; x.fill(); }
  }

  update(dt) {
    const r = this.race, k = this.me; if (!k) return; this.ft += dt; this.frames++;
    if (this.pos._t !== String(k.rank)) { setText(this.pos, String(k.rank)); setText(this.ord, ordinal(k.rank)); setStyle(this.posBox, '--pc', ['#ffc31f', '#e6ecf7', '#ffa45c'][k.rank - 1] ?? '#ffffff'); this.posBox.classList.remove('bump'); void this.posBox.offsetWidth; this.posBox.classList.add('bump'); }
    setText(this.lap, String(clamp(k.lap, 1, r.laps === Infinity ? 999 : r.laps))); setText(this.time, formatTime(k.finished ? k.finishTime : r.phase === 'racing' ? r.time : 0)); setText(this.speed, String(kmh(k.speed)));
    this.gs.setAttribute('stroke-dasharray', `${(clamp(Math.abs(k.speed) / (k.top * 1.4), 0, 1) * ARC).toFixed(1)} 999`); setStyle(this.gs, 'stroke', k.boost.time > 0 || k.star > 0 ? '#ff6a2c' : '#ffc31f');
    const d = k.drift, last = DRIFT_TIERS[2].charge; this.gd.setAttribute('stroke-dasharray', `${(clamp(d.active ? d.charge / last : 0, 0, 1) * ARC * 0.769).toFixed(1)} 999`); setStyle(this.gd, 'stroke', TIER[d.tier]);
    if (k.roulette > 0) { const i = Math.floor(this.ft * 13) % ITEM_IDS.length; if (this.ic !== 'r' + i) { this.ic = 'r' + i; this.icon.innerHTML = itemIcon(ITEM_IDS[i]); } setText(this.count, ''); } else { const n = k.itemCount, key = k.item ? k.item + (k.item === 'fizz' ? Math.min(n, 2) : '') : ''; if (this.ic !== key) { this.ic = key; this.icon.innerHTML = k.item ? itemIcon(k.item, n) : ''; } setText(this.count, k.item && n > 1 ? '×' + n : ''); }
    setClass(this.item, 'full', !!k.item && k.roulette <= 0); setClass(this.item, 'spin', k.roulette > 0); setClass(this.warn, 'on', k.wrongWay > 1.1 && !k.finished); setClass(this.alert, 'on', k.incoming > 0); if (k.incoming > 0) setStyle(this.alert, '--s', (1.35 - clamp(k.incomingDist / 45, 0, 1) * 0.55).toFixed(2));
    if (this.rows.length && this.frames % 6 === 0) for (const w of this.rows) { setStyle(w, 'transform', `translateY(${(w.k.rank - 1) * 100}%)`); setText(w.n, String(w.k.rank)); setClass(w, 'out', w.k.state !== 'normal'); }
    if (this.frames % 2 === 0) this.drawMap(); if (this.opts.settings.showFps) { this.fa = (this.fa ?? 0.016) * 0.95 + dt * 0.05; if (this.frames % 20 === 0) setText(this.fps, `${Math.round(1 / this.fa)} fps`); }
  }
  dispose() { clearTimeout(this.bt); clearTimeout(this.st); this.el.remove(); }
}
