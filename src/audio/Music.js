import { SONGS } from './songs.js';

const N = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const midi = (t) => { const m = /^([A-G][#b]?)(\d)$/.exec(t); return 12 + N[m[1]] + 12 * +m[2]; };
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

/** Step sequencer with a small synth band. Schedules ahead on the audio clock, so frame drops never affect tempo. */
export class Music {
  constructor(ctx, out, reverb) {
    this.ctx = ctx; this.out = ctx.createGain(); this.out.gain.value = 1; this.out.connect(out); this.rev = ctx.createGain(); this.rev.gain.value = 0.22; this.rev.connect(reverb);
    const n = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = n;
    this.timer = setInterval(() => this.schedule(), 60); this.rate = 1; this.duck = 1;
  }
  play(id) {
    if (this.id === id && this.song) return; this.stop(0.25); const s = SONGS[id]; this.id = id; if (!s) return;
    const bars = s.melody.split('|').map((b) => b.trim().split(/\s+/)), mel = [];
    bars.forEach((b, bi) => b.forEach((t, i) => { if (t !== '.' && t !== '-') { let len = 1, k = bi * 16 + i + 1; while ((bars[k >> 4]?.[k & 15]) === '-') { len++; k++; } mel[bi * 16 + i] = [midi(t), len]; } }));
    this.song = { ...s, mel, steps: s.chords.length * 16, ch: s.chords.map((c) => { const m = /^([A-G][#b]?)(m)?$/.exec(c); return { root: N[m[1]], minor: !!m[2] }; }), bp: s.bassPat.split(' ') };
    this.step = 0; this.next = this.ctx.currentTime + 0.12; this.rate = 1; this.bus = this.ctx.createGain(); this.bus.gain.value = 1; this.bus.connect(this.out);
  }
  stop(fade = 0.5) { if (!this.song) return; const b = this.bus, t = this.ctx.currentTime; b.gain.cancelScheduledValues(t); b.gain.setTargetAtTime(0, t, fade / 3); setTimeout(() => b.disconnect(), fade * 1000 + 900); this.song = null; this.id = null; }
  setRate(r) { this.rate = r; }
  schedule() {
    const s = this.song; if (!s || this.ctx.state !== 'running') return; const t = this.ctx.currentTime; if (this.next < t - 0.5) this.next = t + 0.05;
    while (this.next < t + 0.26) { this.playStep(this.step, this.next, s); const d = 15 / (s.bpm * this.rate); this.next += d * (this.step % 2 ? 1 - s.swing : 1 + s.swing); this.step = (this.step + 1) % (s.steps * 2); }
  }
  playStep(st, t, s) {
    const loop = st >= s.steps, i = st % s.steps, bar = i >> 4, b = i & 15, c = s.ch[bar], third = c.minor ? 3 : 4, step = 15 / (s.bpm * this.rate), full = loop || bar >= 0;
    this.drums(s.kit, b, bar, t);
    const q = s.bp[b]; if (q !== '.') { const iv = { R: 0, 3: third, 5: 7, 6: 9, 7: 10, 8: 12 }[q]; this.bass(s.bass, 36 + c.root - (c.root > 7 ? 12 : 0) + iv, t, step * (s.bass === 'walk' ? 3 : 1.6)); }
    this.comp(s.comp, c, third, b, i, t, step); const m = s.mel[i]; if (m && full) this.lead(s.lead, m[0], t, m[1] * step);
    if (loop && m && bar % 4 > 1 && b % 4 === 0) this.voice({ type: 'triangle', f: hz(m[0] - 12 + (c.minor ? 3 : 4)), t, a: 0.01, d: m[1] * step, g: 0.035 });
  }
  env(g, t, a, d, v, r = 0.05) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setTargetAtTime(v * 0.6, t + a, d * 0.6 + 0.01); g.gain.setTargetAtTime(0, t + d, r); }
  voice({ type = 'sine', f, t, a = 0.005, d = 0.2, g = 0.1, det = 0, lp = 0, q = 1, lpEnd = 0, r = 0.05, rev = 0, vib = 0 }) {
    const c = this.ctx, o = c.createOscillator(), e = c.createGain(); o.type = type; o.frequency.value = f; o.detune.value = det; let n = o;
    if (lp) { const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.setValueAtTime(lp, t); if (lpEnd) l.frequency.exponentialRampToValueAtTime(lpEnd, t + d); l.Q.value = q; o.connect(l); n = l; }
    if (vib) { const v = c.createOscillator(), vg = c.createGain(); v.frequency.value = 5.6; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(vib, t + 0.25); v.connect(vg); vg.connect(o.detune); v.start(t); v.stop(t + d + r * 6); }
    this.env(e, t, a, d, g, r); n.connect(e); e.connect(this.bus); if (rev) e.connect(this.rev); o.start(t); o.stop(t + d + r * 7); return o;
  }
  hit(t, { hp = 0, bp = 0, d = 0.08, g = 0.2, q = 0.8, rev = false }) { const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), e = c.createGain(); s.buffer = this.noise; f.type = bp ? 'bandpass' : 'highpass'; f.frequency.value = bp || hp; f.Q.value = q; e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.0008, t + d); s.connect(f); f.connect(e); e.connect(this.bus); if (rev) e.connect(this.rev); s.start(t, Math.random() * 0.8); s.stop(t + d + 0.02); }
  kick(t, g = 0.5, f0 = 150) { const c = this.ctx, o = c.createOscillator(), e = c.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.1); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.001, t + 0.24); o.connect(e); e.connect(this.bus); o.start(t); o.stop(t + 0.26); }
  tom(t, f, g = 0.2) { const c = this.ctx, o = c.createOscillator(), e = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f * 1.5, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.001, t + 0.22); o.connect(e); e.connect(this.bus); e.connect(this.rev); o.start(t); o.stop(t + 0.25); }
  snare(t, g = 0.24) { this.hit(t, { bp: 1900, d: 0.17, g, q: 0.5, rev: true }); this.tom(t, 185, g * 0.5); }
  drums(kit, b, bar, t) {
    const fill = bar % 8 === 7 && b >= 12, H = (g, d = 0.045) => this.hit(t, { hp: 7800, d, g });
    if (kit === 'four') { if (b % 4 === 0) this.kick(t, 0.52); if (b === 4 || b === 12) this.snare(t, 0.25); if (b % 4 === 2) H(0.12, 0.11); else H(0.045); if (fill) this.snare(t, 0.14 + (b - 12) * 0.03); }
    else if (kit === 'ska') { if (b === 0 || b === 8 || b === 10) this.kick(t, 0.44); if (b === 4 || b === 12) this.snare(t, 0.22); if (b % 2 === 0) H(b % 4 === 2 ? 0.1 : 0.05); if ([3, 6, 11, 14].includes(b)) this.tom(t, b % 2 ? 420 : 560, 0.07); if (fill) this.tom(t, 330 - (b - 12) * 45, 0.2); }
    else if (kit === 'hand') { if (b === 0 || b === 7 || b === 10) this.kick(t, 0.36, 110); if ([3, 6, 11, 14].includes(b)) this.tom(t, b % 2 ? 215 : 290, 0.15); if (b === 4 || b === 12) this.hit(t, { bp: 1300, d: 0.09, g: 0.16, q: 1.4, rev: true }); this.hit(t, { hp: 6200, d: 0.03, g: b % 4 === 0 ? 0.07 : 0.03 }); if (fill) this.tom(t, 200 + (b - 12) * 60, 0.2); }
    else if (kit === 'rock') { if ([0, 3, 6, 8, 11].includes(b)) this.kick(t, 0.5, 170); if (b === 4 || b === 12) this.snare(t, 0.33); if (b % 2 === 0) H(0.1, 0.06); if (b === 0 && bar % 4 === 0) this.hit(t, { hp: 4200, d: 1.1, g: 0.16, rev: true }); if (fill) { this.tom(t, 250 - (b - 12) * 40, 0.3); this.snare(t, 0.16); } }
    else { if (b === 0 || b === 6 || b === 10) this.kick(t, 0.42); if (b === 4 || b === 12) this.snare(t, 0.19); if (b % 2 === 0) H(b % 4 === 2 ? 0.08 : 0.045); if (b === 15) H(0.05); if (fill && b % 2) this.snare(t, 0.12); }
  }
  bass(k, m, t, d) {
    const f = hz(m);
    if (k === 'pump') { this.voice({ type: 'sawtooth', f, t, d: d * 0.8, g: 0.19, lp: 620, lpEnd: 190, q: 5 }); this.voice({ type: 'square', f: f / 2, t, d: d * 0.8, g: 0.1, lp: 300 }); }
    else if (k === 'gallop') { this.voice({ type: 'sawtooth', f, t, d: d * 0.6, g: 0.17, lp: 1100, lpEnd: 340, q: 3 }); this.voice({ type: 'sawtooth', f, t, det: 11, d: d * 0.6, g: 0.12, lp: 900, lpEnd: 300 }); }
    else { this.voice({ type: 'triangle', f, t, d, g: 0.27 }); this.voice({ type: 'square', f, t, d: d * 0.5, g: 0.045, lp: 700 }); }
  }
  comp(k, c, th, b, i, t, step) {
    const root = 60 + c.root - (c.root > 6 ? 12 : 0), ch = [root, root + th, root + 7];
    if (k === 'skank') { if (b % 4 === 2) ch.forEach((n) => this.voice({ type: 'square', f: hz(n + 12), t, d: step * 0.9, g: 0.032, lp: 2600, r: 0.02 })); }
    else if (k === 'arp') { const seq = [0, 1, 2, 3, 2, 1], q = seq[i % 6], n = q === 3 ? root + 12 : ch[q]; this.voice({ type: 'sawtooth', f: hz(n + 12), t, d: step * 0.8, g: 0.035, lp: 3200, lpEnd: 900, q: 4, rev: 1 }); if (b === 0) ch.forEach((n2, j) => this.voice({ type: 'sawtooth', f: hz(n2), t, a: 0.12, d: step * 15, g: 0.022, det: j * 7 - 7, lp: 1100, r: 0.2, rev: 1 })); }
    else if (k === 'marimba') { const pat = [0, , 2, 1, , 2, , 1, 0, , 2, 1, , 2, 1, ,][b]; if (pat != null) { const f = hz(ch[pat] + 12); this.voice({ f, t, d: 0.09, g: 0.09, r: 0.07, rev: 1 }); this.voice({ f: f * 3.98, t, d: 0.02, g: 0.03, r: 0.02 }); } if (b === 0) ch.forEach((n) => this.voice({ type: 'triangle', f: hz(n), t, a: 0.25, d: step * 15, g: 0.022, r: 0.3, rev: 1 })); }
    else if (k === 'stab') { if (b === 0 || b === 6 || b === 11) ch.concat(root + 12).forEach((n, j) => this.voice({ type: 'sawtooth', f: hz(n), t, det: j * 5 - 7, d: step * 1.6, g: 0.042, lp: 2400, lpEnd: 700, rev: 1 })); }
    else if (b === 2 || b === 5 || b === 10 || b === 13) ch.concat(root + (th === 3 ? 10 : 11)).forEach((n) => { this.voice({ type: 'triangle', f: hz(n), t, d: step * 1.8, g: 0.045, rev: 1 }); });
  }
  lead(k, m, t, d) {
    const f = hz(m);
    if (k === 'steel') { this.voice({ f, t, d: Math.min(d, 0.3), g: 0.15, r: 0.12, rev: 1 }); this.voice({ f: f * 2, t, d: 0.12, g: 0.07, r: 0.08, rev: 1 }); this.voice({ type: 'triangle', f: f * 3.01, t, d: 0.05, g: 0.03 }); }
    else if (k === 'saw') { for (const q of [-9, 9]) this.voice({ type: 'sawtooth', f, t, det: q, a: 0.012, d: d * 0.92, g: 0.05, lp: 4200, q: 1, r: 0.07, rev: 1, vib: 9 }); this.voice({ type: 'square', f: f / 2, t, d: d * 0.9, g: 0.024, lp: 1800 }); }
    else if (k === 'flute') { this.voice({ f, t, a: 0.045, d: d * 0.95, g: 0.13, r: 0.09, rev: 1, vib: 14 }); this.voice({ type: 'triangle', f: f * 2, t, a: 0.05, d: d * 0.9, g: 0.02, rev: 1 }); this.hit(t, { bp: f * 2, d: 0.07, g: 0.03, q: 3 }); }
    else if (k === 'brass') { for (const q of [-6, 6]) this.voice({ type: 'sawtooth', f, t, det: q, a: 0.03, d: d * 0.9, g: 0.058, lp: 1500, lpEnd: 2900, r: 0.06, rev: 1, vib: 7 }); this.voice({ type: 'square', f, t, a: 0.02, d: d * 0.9, g: 0.022, lp: 2400 }); }
    else { this.voice({ f, t, d: Math.min(d, 0.35), g: 0.12, r: 0.2, rev: 1 }); this.voice({ f: f * 4, t, d: 0.05, g: 0.035, r: 0.09, rev: 1 }); this.voice({ type: 'triangle', f, t, d: d * 0.8, g: 0.05 }); }
  }
}
