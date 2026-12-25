import { CatmullRomCurve3, Vector3 } from 'three';
import { clamp, lerp, mod, smoothstep } from '../core/MathUtils.js';

/**
 * A drivable corridor sampled at roughly 1 m spacing.
 *
 * Every sample stores position, tangent, a banked right vector, a surface
 * normal, road half-width and the extra shoulder width on either side.
 * Lateral coordinates are metres to the right of the centre line.
 */
export class TrackPath {
  /**
   * @param {Array} points control points {x,y,z,w,sl,sr,bank}
   * @param {object} opts closed, width, shoulder, sections, autoBank
   */
  constructor(points, opts = {}) {
    const { closed = true, width = 8, shoulder = 4, sections = [], autoBank = 5, smooth = 6 } = opts;
    this.closed = closed;
    this.controls = points;
    const n = points.length;
    const segs = closed ? n : n - 1;
    this.segs = segs;
    const curve = new CatmullRomCurve3(points.map((p) => new Vector3(p.x, p.y, p.z)), closed, 'centripetal');

    // Dense sampling -> arc-length table
    const D = segs * 60;
    const dense = [];
    const v = new Vector3();
    for (let i = 0; i <= D; i++) {
      curve.getPoint(Math.min(i / D, 1), v);
      dense.push(v.x, v.y, v.z);
    }
    const cum = new Float64Array(D + 1);
    for (let i = 1; i <= D; i++) {
      cum[i] = cum[i - 1] + Math.hypot(
        dense[i * 3] - dense[i * 3 - 3], dense[i * 3 + 1] - dense[i * 3 - 2], dense[i * 3 + 2] - dense[i * 3 - 1]);
    }
    const total = cum[D];
    const N = Math.round(total);
    this.count = closed ? N : N + 1;
    const M = this.count;
    const px = new Float64Array(M), py = new Float64Array(M), pz = new Float64Array(M);
    this.ctrl = new Float32Array(M); // control-point coordinate of each sample
    let j = 0;
    for (let i = 0; i < M; i++) {
      const d = (i / N) * total;
      while (j < D - 1 && cum[j + 1] < d) j++;
      const f = clamp((d - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]), 0, 1);
      px[i] = lerp(dense[j * 3], dense[j * 3 + 3], f);
      py[i] = lerp(dense[j * 3 + 1], dense[j * 3 + 4], f);
      pz[i] = lerp(dense[j * 3 + 2], dense[j * 3 + 5], f);
      this.ctrl[i] = ((j + f) / D) * segs;
    }
    const blur = (arr, passes, r = 1) => {
      let a = arr;
      for (let p = 0; p < passes; p++) {
        const b = new Float64Array(M);
        for (let i = 0; i < M; i++) {
          if (!closed && (i < r || i >= M - r)) { b[i] = a[i]; continue; }
          b[i] = a[mod(i - r, M)] * 0.25 + a[i] * 0.5 + a[mod(i + r, M)] * 0.25;
        }
        a = b;
      }
      return a;
    };
    this.px = blur(px, smooth, 3); this.py = blur(py, smooth * 3, 3); this.pz = blur(pz, smooth, 3);

    // Recompute true length after smoothing
    this.s = new Float64Array(M + 1);
    for (let i = 1; i <= M; i++) {
      const a = i - 1, b = closed ? i % M : Math.min(i, M - 1);
      this.s[i] = this.s[i - 1] + Math.hypot(this.px[b] - this.px[a], this.py[b] - this.py[a], this.pz[b] - this.pz[a]);
    }
    this.length = closed ? this.s[M] : this.s[M - 1];

    // Tangents
    this.tx = new Float64Array(M); this.ty = new Float64Array(M); this.tz = new Float64Array(M);
    for (let i = 0; i < M; i++) {
      const a = closed ? mod(i - 1, M) : Math.max(0, i - 1);
      const b = closed ? mod(i + 1, M) : Math.min(M - 1, i + 1);
      let x = this.px[b] - this.px[a], y = this.py[b] - this.py[a], z = this.pz[b] - this.pz[a];
      const l = Math.hypot(x, y, z);
      this.tx[i] = x / l; this.ty[i] = y / l; this.tz[i] = z / l;
    }
    // Signed horizontal curvature (+ = right turn)
    let k = new Float64Array(M);
    for (let i = 0; i < M; i++) {
      const a = closed ? mod(i - 1, M) : Math.max(0, i - 1);
      const b = closed ? mod(i + 1, M) : Math.min(M - 1, i + 1);
      const cross = this.tx[a] * this.tz[b] - this.tz[a] * this.tx[b];
      const len = this.segLen(a) + (b !== i ? this.segLen(i) : 0);
      k[i] = cross / Math.max(0.5, len);
    }
    this.k = blur(k, 6, 2);

    // Per-sample properties from control points and sections
    const prop = (key, def) => {
      const out = new Float64Array(M);
      for (let i = 0; i < M; i++) {
        const c = this.ctrl[i], a = Math.floor(c), f = smoothstep(0, 1, c - a);
        const pa = points[closed ? a % n : Math.min(a, n - 1)], pb = points[closed ? (a + 1) % n : Math.min(a + 1, n - 1)];
        out[i] = lerp(pa[key] ?? def, pb[key] ?? def, f);
      }
      return out;
    };
    let w = prop('w', width), sl = prop('sl', shoulder), sr = prop('sr', shoulder), bankX = prop('bank', 0);
    this.flags = {};
    for (const key of ['bridge', 'gap', 'noWallL', 'noWallR', 'tunnel']) this.flags[key] = new Uint8Array(M);
    this.surf = new Array(M).fill(opts.surface ?? 'road');
    for (const sec of sections) {
      for (let i = 0; i < M; i++) {
        const c = this.ctrl[i];
        if (!(c >= sec.from && c <= sec.to)) continue;
        for (const key in this.flags) if (sec[key]) this.flags[key][i] = 1;
        if (sec.surf) this.surf[i] = sec.surf;
        if (sec.w != null) w[i] = sec.w;
        if (sec.sl != null) sl[i] = sec.sl;
        if (sec.sr != null) sr[i] = sec.sr;
      }
    }
    this.w = blur(w, 6, 3); this.sl = blur(sl, 6, 3); this.sr = blur(sr, 6, 3);
    const bank = new Float64Array(M);
    for (let i = 0; i < M; i++) bank[i] = clamp(this.k[i] * autoBank, -0.17, 0.17) + bankX[i];
    this.bank = blur(bank, 14, 4);
    if (opts.flatEnds) for (let i = 0; i < M; i++) this.bank[i] *= smoothstep(0, 25, Math.min(i, M - 1 - i));

    this.updateFrames();
  }

  updateFrames() {
    const M = this.count;
    this.rx = new Float64Array(M); this.ry = new Float64Array(M); this.rz = new Float64Array(M);
    this.nx = new Float64Array(M); this.ny = new Float64Array(M); this.nz = new Float64Array(M);
    for (let i = 0; i < M; i++) {
      const tx = this.tx[i], ty = this.ty[i], tz = this.tz[i];
      const h = Math.hypot(tx, tz);
      const hx = -tz / h, hz = tx / h; // horizontal right
      // up = right x tangent
      const ux = -hz * ty, uy = hz * tx - hx * tz, uz = hx * ty;
      const c = Math.cos(this.bank[i]), s = Math.sin(this.bank[i]);
      const rx = hx * c - ux * s, ry = -uy * s, rz = hz * c - uz * s;
      this.rx[i] = rx; this.ry[i] = ry; this.rz[i] = rz;
      this.nx[i] = ry * tz - rz * ty; this.ny[i] = rz * tx - rx * tz; this.nz[i] = rx * ty - ry * tx;
    }
  }

  segLen(i) { return this.s[i + 1] - this.s[i]; }
  halfL(i) { return this.w[i] + this.sl[i]; }
  halfR(i) { return this.w[i] + this.sr[i]; }

  /** Control-point coordinate (e.g. 3.5) -> arc length. */
  ctrlToS(c) {
    let lo = 0, hi = this.count - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (this.ctrl[m] < c) lo = m + 1; else hi = m; }
    return this.s[lo];
  }

  index(s) {
    if (this.closed) s = mod(s, this.length); else s = clamp(s, 0, this.length);
    let i = clamp(Math.floor((s / this.length) * (this.closed ? this.count : this.count - 1)), 0, this.count - 1);
    while (i > 0 && this.s[i] > s) i--;
    while (i < this.count - 1 && this.s[i + 1] <= s) i++;
    return i;
  }

  /** World position of (s, lateral, lift). */
  at(s, lateral = 0, lift = 0, out = new Vector3()) {
    if (this.closed) s = mod(s, this.length); else s = clamp(s, 0, this.length);
    const i = this.index(s);
    const j = this.closed ? (i + 1) % this.count : Math.min(i + 1, this.count - 1);
    const f = j === i ? 0 : clamp((s - this.s[i]) / Math.max(1e-6, this.segLen(i)), 0, 1);
    const L = (a) => lerp(a[i], a[j], f);
    return out.set(
      L(this.px) + L(this.rx) * lateral + L(this.nx) * lift,
      L(this.py) + L(this.ry) * lateral + L(this.ny) * lift,
      L(this.pz) + L(this.rz) * lateral + L(this.nz) * lift);
  }
  tangent(s, out = new Vector3()) { const i = this.index(s); return out.set(this.tx[i], this.ty[i], this.tz[i]); }
  normal(s, out = new Vector3()) { const i = this.index(s); return out.set(this.nx[i], this.ny[i], this.nz[i]); }
  right(s, out = new Vector3()) { const i = this.index(s); return out.set(this.rx[i], this.ry[i], this.rz[i]); }
  yaw(s) { const i = this.index(s); return Math.atan2(this.tx[i], this.tz[i]); }
  halfWidth(s) { return this.w[this.index(s)]; }

  /**
   * Project a world position on the path. With a hint index only a local window
   * is searched, which is what makes progress tracking immune to shortcuts
   * between neighbouring pieces of track.
   */
  project(x, y, z, hint = -1, window = 24, out = {}) {
    const M = this.count;
    let best = Infinity, bi = 0;
    const test = (i) => {
      const dx = x - this.px[i], dy = y - this.py[i], dz = z - this.pz[i];
      const d = dx * dx + dz * dz + dy * dy * 1.5;
      if (d < best) { best = d; bi = i; }
    };
    if (hint < 0) for (let i = 0; i < M; i++) test(i);
    else for (let o = -window; o <= window; o++) {
      const i = hint + o;
      if (this.closed) test(mod(i, M)); else if (i >= 0 && i < M) test(i);
    }
    const dx = x - this.px[bi], dy = y - this.py[bi], dz = z - this.pz[bi];
    const along = dx * this.tx[bi] + dy * this.ty[bi] + dz * this.tz[bi];
    out.i = bi;
    out.s = this.closed ? mod(this.s[bi] + along, this.length) : clamp(this.s[bi] + along, 0, this.length);
    out.along = along;
    out.lateral = dx * this.rx[bi] + dy * this.ry[bi] + dz * this.rz[bi];
    out.height = dx * this.nx[bi] + dy * this.ny[bi] + dz * this.nz[bi];
    out.dist2 = best;
    return out;
  }

  /** Signed heading change between s and s+d (+ = right). */
  headingChange(s, d) {
    const a = this.index(s);
    let sum = 0, i = a;
    for (let acc = 0; acc < d;) {
      const l = this.segLen(i) || 1;
      sum += this.k[i] * l; acc += l;
      i++;
      if (i >= this.count) { if (!this.closed) break; i = 0; }
    }
    return sum;
  }
}
