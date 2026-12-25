import { clamp, lerp } from '../core/MathUtils.js';
import { Music } from './Music.js';

/** All sound is synthesised live with Web Audio: engines, effects and music. */
export class AudioEngine {
  constructor(settings) { this.settings = settings; this.ready = false; this.wantSong = null; const go = () => this.unlock(); for (const e of ['pointerdown', 'keydown', 'touchstart']) addEventListener(e, go, { capture: true }); }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !this.held) this.ctx.resume(); return; }
    const AC = window.AudioContext ?? window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC({ latencyHint: 'interactive' }); this.master = c.createGain(); const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.16; this.master.connect(comp); comp.connect(c.destination);
    this.musicBus = c.createGain(); this.sfx = c.createGain(); this.musicBus.connect(this.master); this.sfx.connect(this.master);
    const ir = c.createBuffer(2, c.sampleRate * 1.6, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.2; }
    const mk = (out, g) => { const v = c.createConvolver(), q = c.createGain(); v.buffer = ir; q.gain.value = g; v.connect(q); q.connect(out); return v; }; this.reverb = mk(this.sfx, 0.5);
    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n;
    this.music = new Music(c, this.musicBus, mk(this.musicBus, 0.6)); this.ready = true; this.applyVolumes(); if (this.wantSong) this.music.play(this.wantSong); if (this.race) this.startRace(this.race);
  }
  applyVolumes() { if (!this.ready) return; const s = this.settings, t = this.ctx.currentTime; this.master.gain.setTargetAtTime(s.master ** 1.4, t, 0.03); this.musicBus.gain.setTargetAtTime(s.music ** 1.4 * 0.85, t, 0.03); this.sfx.gain.setTargetAtTime(s.sfx ** 1.4, t, 0.03); }
  song(id) { this.wantSong = id; if (this.ready) id ? this.music.play(id) : this.music.stop(); }
  pause(on) { this.held = on; if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume(); }

  // ---- Primitives ---------------------------------------------------------
  tone({ f = 440, f1 = null, type = 'sine', d = 0.2, g = 0.2, t = 0, a = 0.004, pan = 0, rev = 0, lp = 0 }) {
    if (!this.ready) return; const c = this.ctx, s = c.currentTime + t, o = c.createOscillator(), e = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, s); if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), s + d);
    e.gain.setValueAtTime(0.0001, s); e.gain.linearRampToValueAtTime(g, s + a); e.gain.exponentialRampToValueAtTime(0.0006, s + d); let n = o; if (lp) { const l = c.createBiquadFilter(); l.frequency.value = lp; o.connect(l); n = l; } n.connect(e); this.out(e, pan, rev); o.start(s); o.stop(s + d + 0.03);
  }
  hiss({ type = 'bandpass', f = 1000, f1 = null, q = 1, d = 0.3, g = 0.2, t = 0, a = 0.005, pan = 0, rev = 0 }) {
    if (!this.ready) return; const c = this.ctx, s = c.currentTime + t, b = c.createBufferSource(), l = c.createBiquadFilter(), e = c.createGain(); b.buffer = this.noise; b.loop = true; l.type = type; l.Q.value = q; l.frequency.setValueAtTime(f, s); if (f1) l.frequency.exponentialRampToValueAtTime(f1, s + d);
    e.gain.setValueAtTime(0.0001, s); e.gain.linearRampToValueAtTime(g, s + a); e.gain.exponentialRampToValueAtTime(0.0006, s + d); b.connect(l); l.connect(e); this.out(e, pan, rev); b.start(s, Math.random()); b.stop(s + d + 0.03);
  }
  out(e, pan, rev) { let n = e; if (pan) { const p = this.ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); e.connect(p); n = p; } n.connect(this.sfx); if (rev) { const r = this.ctx.createGain(); r.gain.value = rev; n.connect(r); r.connect(this.reverb); } }
  chord(fs, o) { fs.forEach((f, i) => this.tone({ ...o, f, t: (o.t ?? 0) + i * (o.gap ?? 0) })); }

  // ---- UI -----------------------------------------------------------------
  ui(k) { const a = { move: () => this.tone({ f: 620, f1: 760, type: 'triangle', d: 0.06, g: 0.13 }), ok: () => this.chord([523, 784, 1047], { type: 'triangle', d: 0.16, g: 0.13, gap: 0.045 }), back: () => this.chord([587, 392], { type: 'triangle', d: 0.12, g: 0.12, gap: 0.05 }), start: () => { this.chord([392, 523, 659, 784, 1047], { type: 'square', d: 0.24, g: 0.05, gap: 0.055, rev: 0.4 }); this.hiss({ f: 500, f1: 5000, d: 0.5, g: 0.1 }); }, tick: () => this.tone({ f: 900, d: 0.03, g: 0.08, type: 'square', lp: 2400 }) }; a[k]?.(); }

  // ---- Race ---------------------------------------------------------------
  startRace(race) {
    this.race = race; if (!race.audioBound) { race.audioBound = true; this.bind(race); } if (!this.ready || this.voices) return; const c = this.ctx;
    const curve = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 2.4); }
    const engine = (main) => { const o = [['sawtooth', 1], ['square', 0.5], ['sawtooth', 1.503]].slice(0, main ? 3 : 2).map(([type, r]) => { const q = c.createOscillator(); q.type = type; q.r = r; return q; }), sh = c.createWaveShaper(), lp = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(), am = c.createGain(), lfo = c.createOscillator(), lg = c.createGain(); sh.curve = curve; lp.type = 'lowpass'; lp.Q.value = 1.6; g.gain.value = 0; am.gain.value = 0.8; lg.gain.value = 0.2; lfo.connect(lg); lg.connect(am.gain); const mix = c.createGain(); mix.gain.value = 0.42; o.forEach((q) => { q.connect(mix); q.start(); }); lfo.start(); mix.connect(sh); sh.connect(am); am.connect(lp); lp.connect(g); g.connect(p); p.connect(this.sfx); return { o, lp, g, p, lfo, rpm: 0.2 }; };
    const loop = (type, f, q) => { const b = c.createBufferSource(), l = c.createBiquadFilter(), g = c.createGain(); b.buffer = this.noise; b.loop = true; l.type = type; l.frequency.value = f; l.Q.value = q; g.gain.value = 0; b.connect(l); l.connect(g); g.connect(this.sfx); b.start(); return { b, l, g }; };
    this.voices = { me: engine(true), others: [engine(false), engine(false), engine(false)], drift: loop('bandpass', 1500, 5), screech: loop('bandpass', 2900, 11), wind: loop('lowpass', 500, 0.4), dirt: loop('bandpass', 380, 0.7), boost: loop('bandpass', 900, 0.8), spark: (() => { const o = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = 90; l.type = 'highpass'; l.frequency.value = 900; g.gain.value = 0; o.connect(l); l.connect(g); g.connect(this.sfx); o.start(); return { o, g }; })() };
  }
  stopRace() {
    this.race = null; const v = this.voices; if (!v) return; this.voices = null; const t = this.ctx.currentTime;
    for (const e of [v.me, ...v.others]) { e.g.gain.setTargetAtTime(0, t, 0.08); e.o.forEach((o) => o.stop(t + 0.5)); e.lfo.stop(t + 0.5); } for (const k of ['drift', 'screech', 'wind', 'dirt', 'boost']) { v[k].g.gain.setTargetAtTime(0, t, 0.08); v[k].b.stop(t + 0.5); } v.spark.g.gain.setTargetAtTime(0, t, 0.05); v.spark.o.stop(t + 0.4);
  }
  update(dt) {
    const v = this.voices, r = this.race; if (!v || !r || this.ctx.state !== 'running') return; const me = r.player ?? r.karts[0], t = this.ctx.currentTime, S = (p, x, k = 0.04) => p.setTargetAtTime(x, t, k);
    const drive = (e, k, vol, pan) => {
      const sp = Math.abs(k.speed) / k.top, rev = k.frozen ? k.input.throttle * 0.55 : 0, gear = Math.min(3, Math.floor(sp * 3.4)), within = sp * 3.4 - gear, want = k.frozen ? 0.18 + rev : clamp(0.22 + gear * 0.13 + within * 0.42 + (k.grounded ? 0 : 0.2) + (k.boost.time > 0 ? 0.2 : 0), 0.15, 1.35);
      e.rpm += (want - e.rpm) * (1 - Math.exp(-(want > e.rpm ? 9 : 13) * dt)); const f = 46 + e.rpm * 128 * lerp(1.12, 0.86, (k.stats.weight - 1) / 9); e.o.forEach((o) => S(o.frequency, f * o.r, 0.025)); S(e.lfo.frequency, 11 + e.rpm * 24); S(e.lp.frequency, 420 + e.rpm * 1700 + k.input.throttle * 700); S(e.g.gain, vol * (0.5 + k.input.throttle * 0.35 + e.rpm * 0.25)); S(e.p.pan, pan);
    };
    drive(v.me, me, me.finished ? 0.07 : 0.15, 0);
    const near = r.karts.filter((k) => k !== me).map((k) => [k, k.pos.distanceTo(me.pos)]).sort((a, b) => a[1] - b[1]); const rx = -Math.cos(me.yaw), rz = Math.sin(me.yaw);
    v.others.forEach((e, i) => { const q = near[i]; if (!q) { S(e.g.gain, 0); return; } const [k, d] = q; drive(e, k, 0.11 * clamp(1 - d / 38, 0, 1) ** 2, clamp(((k.pos.x - me.pos.x) * rx + (k.pos.z - me.pos.z) * rz) / 14, -0.8, 0.8)); });
    const dr = me.drift.active && me.grounded ? 1 : 0, spin = me.state === 'spin' ? 1 : 0, brake = me.input.brake > 0.5 && me.speed > 10 && me.grounded ? 0.7 : 0, sp = clamp(Math.abs(me.speed) / me.top, 0, 1.4), off = me.surface.off && me.grounded ? 1 : 0;
    S(v.drift.g.gain, (dr * 0.085 + spin * 0.12 + brake * 0.09) * (off ? 0.4 : 1)); S(v.drift.l.frequency, 1100 + sp * 700 + Math.abs(me.steer) * 260); S(v.screech.g.gain, (dr * 0.05 + spin * 0.07) * (off ? 0.2 : 1)); S(v.screech.l.frequency, 2300 + Math.sin(t * 19) * 130 + sp * 600);
    S(v.wind.g.gain, clamp(sp - 0.35, 0, 1) * 0.12); S(v.wind.l.frequency, 260 + sp * 620); S(v.dirt.g.gain, (off || r.trackDef.theme === 'forest' ? 0.2 : 0.02) * Math.min(1, sp * 1.3) * (me.grounded ? 1 : 0)); const bo = me.boost.time > 0 ? 1 : 0; S(v.boost.g.gain, bo * 0.13, bo ? 0.03 : 0.15); S(v.boost.l.frequency, 700 + bo * 900 + sp * 400, 0.1);
    S(v.spark.g.gain, dr && me.drift.tier ? 0.014 + me.drift.tier * 0.007 : 0); S(v.spark.o.frequency, 55 + me.drift.tier * 38 + Math.random() * 14);
  }

  bind(race) {
    const b = race.bus, me = () => race.player ?? race.karts[0];
    const at = (pos) => { const m = me(), d = pos.distanceTo(m.pos), v = clamp(1 - d / 60, 0, 1) ** 1.6, x = ((pos.x - m.pos.x) * -Math.cos(m.yaw) + (pos.z - m.pos.z) * Math.sin(m.yaw)) / 20; return [v, d < 2 ? 0 : clamp(x, -0.8, 0.8)]; };
    const mine = (d) => d.kart === me();
    b.on('count', () => this.chord([392, 784], { type: 'square', d: 0.24, g: 0.075, lp: 2600, rev: 0.4 })); b.on('go', () => { this.chord([784, 988, 1175, 1568], { type: 'square', d: 0.7, g: 0.06, lp: 4200, rev: 0.5 }); this.hiss({ type: 'highpass', f: 5000, d: 0.7, g: 0.08 }); });
    b.on('hop', (d) => { if (mine(d)) this.tone({ f: 210, f1: 340, type: 'triangle', d: 0.08, g: 0.16 }); }); b.on('jump', (d) => { if (mine(d)) this.tone({ f: 240, f1: 620, type: 'triangle', d: 0.17, g: 0.2 }); });
    b.on('bounce', (d) => { const [v, p] = at(d.kart.pos); if (v > 0.05) { this.tone({ f: 130, f1: 720, d: 0.36, g: 0.3 * v, pan: p, type: 'triangle' }); this.tone({ f: 260, f1: 980, d: 0.3, g: 0.1 * v, pan: p, t: 0.03 }); } });
    b.on('trick', (d) => { if (mine(d)) { this.hiss({ f: 700, f1: 3600, d: 0.32, g: 0.16, q: 2 }); this.chord([880, 1175, 1568], { type: 'triangle', d: 0.16, g: 0.09, gap: 0.05, rev: 0.4 }); } });
    b.on('land', (d) => { if (mine(d) && d.air > 0.25) { const k = clamp(d.impact / 16, 0.2, 1); this.tone({ f: 110, f1: 46, d: 0.18, g: 0.34 * k }); this.hiss({ f: 420, d: 0.12, g: 0.16 * k }); } });
    b.on('driftTier', (d) => { if (mine(d)) { const f = [0, 660, 880, 1175][d.tier]; this.chord([f, f * 1.5], { type: 'square', d: 0.13, g: 0.05, gap: 0.045, lp: 4500, rev: 0.25 }); this.hiss({ type: 'highpass', f: 6000, d: 0.12, g: 0.07 }); } });
    b.on('boost', (d) => { const [v, p] = at(d.kart.pos), g = mine(d) ? 1 : v * 0.35; if (g < 0.05) return; const big = d.kind === 'fizz' || d.kind === 'pad' || d.kind === 'start' ? 1.25 : 1; this.hiss({ f: 420, f1: 3400, d: 0.55, g: 0.24 * g * big, q: 1.3, pan: p }); this.tone({ f: 120, f1: 460, type: 'sawtooth', d: 0.42, g: 0.13 * g * big, lp: 1700, pan: p }); if (d.kind === 'fizz') this.hiss({ type: 'highpass', f: 5200, d: 0.8, g: 0.12 * g, pan: p }); });
    b.on('bump', (d) => { const [v, p] = at(d.kart.pos), k = clamp(d.impact / 14, 0.15, 1) * v; if (k < 0.05) return; this.tone({ f: 170, f1: 58, d: 0.16, g: 0.36 * k, pan: p }); this.hiss({ f: 1300, d: 0.1, g: 0.24 * k, q: 0.8, pan: p }); this.tone({ f: 640, f1: 410, type: 'square', d: 0.06, g: 0.05 * k, pan: p }); });
    b.on('boxBreak', (d) => { const [v, p] = at(d.pos); if (v > 0.1) { this.chord([1319, 1760, 2217], { type: 'triangle', d: 0.13, g: 0.1 * v, gap: 0.025, pan: p, rev: 0.3 }); this.hiss({ type: 'highpass', f: 6500, d: 0.18, g: 0.12 * v, pan: p }); } });
    b.on('roulette', (d) => { if (mine(d)) for (let i = 0; i < 13; i++) this.tone({ f: 620 + (i % 4) * 130, type: 'square', d: 0.045, g: 0.035, t: i * 0.11, lp: 3000 }); }); b.on('itemReady', (d) => { if (mine(d)) this.chord([784, 1047, 1319], { type: 'triangle', d: 0.18, g: 0.13, gap: 0.05 }); });
    b.on('itemUse', (d) => { const [v, p] = at(d.kart.pos), g = mine(d) ? 1 : v * 0.6; if (g < 0.05) return; const f = { hornet: () => { this.tone({ f: 180, f1: 520, type: 'sawtooth', d: 0.5, g: 0.13 * g, lp: 2200, pan: p }); this.hiss({ f: 900, f1: 2600, d: 0.4, g: 0.13 * g, pan: p }); }, melon: () => this.tone({ f: 520, f1: 190, type: 'triangle', d: 0.24, g: 0.22 * g, pan: p }), goo: () => { this.tone({ f: 340, f1: 80, d: 0.26, g: 0.28 * g, pan: p }); this.hiss({ f: 500, f1: 160, d: 0.3, g: 0.17 * g, q: 3, pan: p }); }, bubble: () => this.tone({ f: 300, f1: 900, d: 0.36, g: 0.2 * g, pan: p, rev: 0.4 }), orbs: () => { this.chord([523, 659, 880], { type: 'square', d: 0.12, g: 0.05 * g, gap: 0.05, pan: p }); this.hiss({ f: 2600, f1: 900, d: 0.2, g: 0.11 * g, pan: p }); }, prism: () => this.chord([523, 659, 784, 1047, 1319, 1568], { type: 'triangle', d: 0.35, g: 0.1 * g, gap: 0.05, pan: p, rev: 0.6 }) }; f[d.item]?.(); });
    b.on('explosion', (d) => { const [v, p] = at(d.pos); if (v < 0.04) return; const k = v * clamp(d.radius / 6, 0.5, 1.2); this.hiss({ type: 'lowpass', f: 2600, f1: 120, d: 0.95, g: 0.62 * k, pan: p, rev: 0.5 }); this.tone({ f: 120, f1: 32, d: 0.6, g: 0.6 * k, pan: p }); }); b.on('geyser', (d) => { const [v, p] = at(d.pos); if (v > 0.1) this.hiss({ type: 'lowpass', f: 300, f1: 1700, d: 1.1, g: 0.3 * v, pan: p, a: 0.12 }); });
    b.on('hit', (d) => { const [v, p] = at(d.kart.pos), g = mine(d) ? 1 : v * 0.5; if (g < 0.06) return; this.tone({ f: 720, f1: 150, type: 'sawtooth', d: 0.5, g: 0.13 * g, lp: 2100, pan: p }); this.tone({ f: 200, f1: 70, d: 0.25, g: 0.3 * g, pan: p }); }); b.on('strike', (d) => { if (d.by === me()) this.chord([988, 1319, 1760], { type: 'triangle', d: 0.15, g: 0.11, gap: 0.06, t: 0.08 }); });
    b.on('shieldBreak', (d) => { const [v, p] = at(d.kart.pos); this.tone({ f: 1300, f1: 340, d: 0.16, g: 0.28 * v, pan: p }); this.hiss({ type: 'highpass', f: 3500, d: 0.22, g: 0.2 * v, pan: p }); }); b.on('orbBlock', (d) => { const [v, p] = at(d.pos); this.chord([1568, 1175], { type: 'square', d: 0.09, g: 0.09 * v, gap: 0.03, pan: p, lp: 5000 }); }); b.on('ricochet', (d) => { const [v, p] = at(d.pos); this.tone({ f: 1900, f1: 1200, type: 'square', d: 0.07, g: 0.07 * v, pan: p }); });
    b.on('respawn', (d) => { if (mine(d)) this.tone({ f: 640, f1: 90, d: 0.55, g: 0.2, type: 'triangle' }); }); b.on('respawned', (d) => { if (mine(d)) this.chord([392, 587, 784], { type: 'triangle', d: 0.25, g: 0.12, gap: 0.07, rev: 0.4 }); });
    b.on('lap', (d) => { if (mine(d) && !d.kart.finished && d.kart.lap < race.laps - 0) this.chord([784, 988, 1319], { type: 'triangle', d: 0.24, g: 0.13, gap: 0.08, rev: 0.4 }); }); b.on('finalLap', (d) => { if (mine(d)) { [784, 784, 1047, 1319, 1568].forEach((f, i) => this.tone({ f, type: 'square', d: 0.16, g: 0.07, t: i * 0.1, lp: 4000, rev: 0.4 })); this.music?.setRate(1.12); } });
    b.on('finish', (d) => { if (!mine(d)) return; const win = d.rank <= 3, seq = win ? [523, 659, 784, 1047, 784, 1047, 1319] : [523, 494, 440, 392]; seq.forEach((f, i) => { this.tone({ f, type: 'square', d: i === seq.length - 1 ? 0.9 : 0.18, g: 0.08, t: i * 0.13, lp: 3600, rev: 0.5 }); this.tone({ f: f / 2, type: 'triangle', d: 0.25, g: 0.1, t: i * 0.13 }); }); if (win) this.hiss({ f: 1500, d: 2.6, g: 0.14, q: 0.4, a: 0.3, rev: 0.5 }); });
    b.on('rank', (d) => { if (d.rank < d.old) this.tone({ f: 880, f1: 1175, d: 0.08, g: 0.05, type: 'triangle' }); });
  }
}
