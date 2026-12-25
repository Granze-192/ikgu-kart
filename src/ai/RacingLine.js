import { clamp, mod } from '../core/MathUtils.js';

/**
 * Minimum-curvature racing line: lateral offsets that are relaxed until the
 * path is as straight as the road allows.
 */
export class RacingLine {
  constructor(path, margin = 2.1) {
    this.path = path;
    const step = 4, M = Math.floor(path.count / step);
    const off = new Float64Array(M);
    const P = (i, o) => { const a = mod(i, M) * step; return [path.px[a] + path.rx[a] * o, path.pz[a] + path.rz[a] * o]; };
    for (let it = 0; it < 500; it++) {
      const span = it < 200 ? 4 : it < 380 ? 2 : 1;
      for (let i = 0; i < M; i++) {
        const a = P(i - span, off[mod(i - span, M)]), b = P(i + span, off[mod(i + span, M)]);
        const k = i * step;
        const mx = (a[0] + b[0]) / 2 - path.px[k], mz = (a[1] + b[1]) / 2 - path.pz[k];
        const want = mx * path.rx[k] + mz * path.rz[k];
        const lim = Math.max(0.5, path.w[k] - margin);
        off[i] = clamp(off[i] + (want - off[i]) * 0.5, -lim, lim);
      }
    }
    this.step = step; this.off = off; this.M = M;
  }
  at(s) {
    const f = (mod(s, this.path.length) / this.path.length) * this.M;
    const i = Math.floor(f) % this.M, t = f - Math.floor(f);
    return this.off[i] * (1 - t) + this.off[(i + 1) % this.M] * t;
  }
}
