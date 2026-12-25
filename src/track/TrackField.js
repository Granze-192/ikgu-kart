import { Vector3 } from 'three';

/** Coarse 2D field of distance-to-road and nearest road height, for terrain and prop placement. */
export class TrackField {
  constructor(track, margin = 150, cell = 3) {
    const b = track.bounds; this.cell = cell; this.track = track;
    this.x0 = b.minX - margin; this.z0 = b.minZ - margin;
    this.nx = Math.ceil((b.maxX - b.minX + margin * 2) / cell) + 1; this.nz = Math.ceil((b.maxZ - b.minZ + margin * 2) / cell) + 1;
    this.w = (this.nx - 1) * cell; this.h = (this.nz - 1) * cell;
    const N = this.nx * this.nz;
    this.dist = new Float32Array(N).fill(1e6);  // to corridor edge, all paths
    this.gdist = new Float32Array(N).fill(1e6); // to corridor edge, ground-level paths only
    this.road = new Float32Array(N);
    const V = new Vector3();
    const reach = 60;
    for (const p of [track.main, ...track.branches.map((q) => q.path)]) {
      for (let i = 0; i < p.count; i += 2) {
        const R = Math.max(p.halfL(i), p.halfR(i)), rr = R + reach;
        const i0 = Math.max(0, Math.floor((p.px[i] - rr - this.x0) / cell)), i1 = Math.min(this.nx - 1, Math.ceil((p.px[i] + rr - this.x0) / cell));
        const j0 = Math.max(0, Math.floor((p.pz[i] - rr - this.z0) / cell)), j1 = Math.min(this.nz - 1, Math.ceil((p.pz[i] + rr - this.z0) / cell));
        const bridge = p.flags.bridge[i];
        for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) {
          const dx = this.x0 + k * cell - p.px[i], dz = this.z0 + j * cell - p.pz[i];
          const c = Math.hypot(dx, dz), d = c - R, id = j * this.nx + k;
          if (d < this.dist[id]) this.dist[id] = d;
          if (!bridge && d < this.gdist[id]) {
            this.gdist[id] = d;
            let lat = dx * p.rx[i] + dz * p.rz[i]; lat = Math.max(-R, Math.min(R, lat));
            this.road[id] = p.py[i] + p.ry[i] * lat;
          }
        }
      }
    }
    this.V = V;
  }
  sample(arr, x, z) {
    const u = Math.max(0, Math.min(this.nx - 1.001, (x - this.x0) / this.cell)), v = Math.max(0, Math.min(this.nz - 1.001, (z - this.z0) / this.cell));
    const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, k = j * this.nx + i;
    return (arr[k] * (1 - f) + arr[k + 1] * f) * (1 - g) + (arr[k + this.nx] * (1 - f) + arr[k + this.nx + 1] * f) * g;
  }
  distance(x, z) { return this.sample(this.dist, x, z); }
  groundDistance(x, z) { return this.sample(this.gdist, x, z); }
  roadHeight(x, z) { return this.sample(this.road, x, z); }
}
