/** Small math helpers shared by simulation and rendering code. */
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const saturate = (v) => clamp(v, 0, 1);
export const smoothstep = (a, b, v) => {
  const t = saturate((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent exponential approach. */
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const approach = (v, target, delta) =>
  v < target ? Math.min(v + delta, target) : Math.max(v - delta, target);
export const wrapAngle = (a) => {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
};
export const mod = (v, n) => ((v % n) + n) % n;
/** Shortest signed distance from a to b on a loop of length n. */
export const loopDelta = (a, b, n) => {
  let d = mod(b - a, n);
  if (d > n / 2) d -= n;
  return d;
};

/** Deterministic RNG (mulberry32). */
export class Rng {
  constructor(seed = 1) { this.s = seed >>> 0; }
  next() {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = this.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) { return a + (b - a) * this.next(); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  sign() { return this.next() < 0.5 ? -1 : 1; }
}

/** 2D value noise + fbm, deterministic for a given seed. */
export class Noise2D {
  constructor(seed = 1) {
    const r = new Rng(seed);
    this.p = new Uint8Array(512);
    const base = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(r.next() * (i + 1));
      [base[i], base[j]] = [base[j], base[i]];
    }
    for (let i = 0; i < 512; i++) this.p[i] = base[i & 255];
  }
  hash(x, y) { return this.p[(this.p[x & 255] + y) & 255] / 255; }
  noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
    const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    return lerp(
      lerp(this.hash(xi, yi), this.hash(xi + 1, yi), u),
      lerp(this.hash(xi, yi + 1), this.hash(xi + 1, yi + 1), u), v);
  }
  fbm(x, y, oct = 4, gain = 0.5) {
    let a = 0.5, s = 0, n = 0;
    for (let i = 0; i < oct; i++) {
      s += a * this.noise(x, y); n += a;
      x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= gain;
    }
    return s / n;
  }
}

export const formatTime = (t) => {
  if (t == null || !isFinite(t)) return '-:--.---';
  const ms = Math.round(t * 1000);
  const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60;
  return `${m}:${String(s).padStart(2, '0')}.${String(ms % 1000).padStart(3, '0')}`;
};
export const ordinal = (n) => ['st', 'nd', 'rd'][n - 1] ?? 'th';
