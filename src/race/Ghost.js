/** Records a time-trial run at 12 Hz and plays it back with interpolation. */
const HZ = 12, r3 = (v) => Math.round(v * 1000) / 1000;
export class GhostRecorder {
  constructor() { this.data = []; this.next = 0; }
  sample(k, t) { if (t < this.next) return; this.next += 1 / HZ; const p = k.pos, q = k.quat; this.data.push(r3(p.x), r3(p.y), r3(p.z), r3(q.x), r3(q.y), r3(q.z), r3(q.w)); }
}
export class GhostPlayer {
  constructor(data) { this.d = data; this.n = data.length / 7; this.o = {}; }
  sample(t) {
    const f = t * HZ, i = Math.floor(f), d = this.d; if (i < 0 || i >= this.n - 1) return null; const a = i * 7, b = a + 7, u = f - i, L = (k) => d[a + k] + (d[b + k] - d[a + k]) * u, s = d[a + 3] * d[b + 3] + d[a + 4] * d[b + 4] + d[a + 5] * d[b + 5] + d[a + 6] * d[b + 6] < 0 ? -1 : 1, Q = (k) => d[a + k] + (d[b + k] * s - d[a + k]) * u;
    const o = this.o; o.x = L(0); o.y = L(1); o.z = L(2); const x = Q(3), y = Q(4), z = Q(5), w = Q(6), l = Math.hypot(x, y, z, w) || 1; o.qx = x / l; o.qy = y / l; o.qz = z / l; o.qw = w / l; return o;
  }
}
