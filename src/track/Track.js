import { Vector3 } from 'three';
import { TrackPath } from './TrackPath.js';
import { clamp, loopDelta, mod } from '../core/MathUtils.js';

const WALL_HEIGHT = 7;
const V = new Vector3();

/**
 * Rendering-free description of a track: paths, checkpoints, pads, ramps,
 * item boxes, hazards and the triangle soups handed to Rapier.
 */
export class Track {
  constructor(def) {
    this.def = def;
    this.main = new TrackPath(def.points, {
      closed: true, width: def.width, shoulder: def.shoulder, sections: def.sections, surface: 'road',
    });
    this.length = this.main.length;
    this.laps = def.laps;

    this.branches = (def.branches ?? []).map((b, id) => this.buildBranch(b, id));

    this.checkpointCount = Math.max(10, Math.round(this.length / 70));
    this.checkpoints = Array.from({ length: this.checkpointCount }, (_, i) => (i / this.checkpointCount) * this.length);

    this.ramps = (def.ramps ?? []).map((r) => this.buildRamp(r));
    this.pads = (def.pads ?? []).map((p) => {
      const s = this.main.ctrlToS(p.at);
      return { path: this.main, s, lat: p.lat ?? 0, w: p.w ?? 3.2, len: p.len ?? 7 };
    });
    for (const b of this.branches) this.pads.push({ path: b.path, s: b.path.length * 0.22, lat: 0, w: 2.8, len: 6, branch: b });

    this.itemBoxes = [];
    for (const row of def.itemRows ?? []) {
      const s = this.main.ctrlToS(row.at), w = this.main.halfWidth(s);
      const lats = row.lats ?? [-0.72, -0.24, 0.24, 0.72].map((f) => f * w);
      for (const lat of lats) this.itemBoxes.push({ path: this.main, s, lat, pos: this.main.at(s, lat, 1.25) });
    }
    for (const b of this.branches) {
      const s = b.path.length * 0.62;
      this.itemBoxes.push({ path: b.path, s, lat: 0, pos: b.path.at(s, 0, 1.25) });
    }

    this.hazardDefs = (def.hazards ?? []).map((h) => ({ ...h, s: this.main.ctrlToS(h.at) }));
    this.solids = (def.solids ?? []).map((o) => {
      const s = this.main.ctrlToS(o.at);
      const i = this.main.index(s);
      const lim = o.lat < 0 ? -this.main.halfL(i) + 1.4 : this.main.halfR(i) - 1.4;
      const lat = o.lat < 0 ? Math.max(o.lat, lim) : Math.min(o.lat, lim);
      return { ...o, s, lat, pos: this.main.at(s, lat, 0), r: o.type === 'crate' ? 1.0 : 1.15 };
    });

    this.computeOpenings();
    this.computeBounds();
  }

  buildBranch(b, id) {
    const m = this.main;
    const s0 = m.ctrlToS(b.from), s1 = m.ctrlToS(b.to);
    const lead = 16;
    const pts = [
      xyz(m.at(s0 - lead * 0.5, b.fromLat * 0.75)), xyz(m.at(s0 + lead * 0.5, b.fromLat)),
      ...b.mid,
      xyz(m.at(s1 - lead * 0.5, b.toLat)), xyz(m.at(s1 + lead * 0.5, b.toLat * 0.75)),
    ];
    const path = new TrackPath(pts, {
      closed: false, width: b.w, shoulder: b.shoulder, surface: b.surface, autoBank: 2, flatEnds: true, smooth: 14,
    });
    this.weld(path);
    return { id, def: b, path, factor: b.factor ?? 1, s0: mod(s0 - lead * 0.5, m.length), s1: mod(s1 + lead * 0.5, m.length),
      span: mod(s1 - s0 + lead, m.length) };
  }

  /** Lay the ends of a branch flush on the main road: same height, same camber. */
  weld(path) {
    const m = this.main, q = {}, M = path.count, dy = new Float64Array(M), bank = new Float64Array(M), w = new Float64Array(M);
    for (let i = 0; i < M; i++) {
      m.project(path.px[i], path.py[i], path.pz[i], -1, 0, q);
      const edge = q.lateral < 0 ? m.halfL(q.i) : m.halfR(q.i), over = Math.abs(q.lateral) - edge;
      const near = i < 45 || i > M - 46;
      if (!near || over > 9) continue;
      m.at(q.s, clamp(q.lateral, -edge, edge), 0, V);
      const h = Math.hypot(path.tx[i], path.tz[i]), hx = -path.tz[i] / h, hz = path.tx[i] / h;
      dy[i] = V.y - path.py[i]; bank[i] = Math.atan((m.nx[q.i] * hx + m.nz[q.i] * hz) / m.ny[q.i]);
      w[i] = over <= 0 ? 1 : 1 - over / 9; w[i] *= w[i] * (3 - 2 * w[i]);
    }
    for (let i = 0; i < M; i++) { path.py[i] += dy[i] * w[i]; path.bank[i] += (bank[i] - path.bank[i]) * w[i]; }
    for (let i = 0; i < M; i++) {
      const a = Math.max(0, i - 1), b = Math.min(M - 1, i + 1), x = path.px[b] - path.px[a], y = path.py[b] - path.py[a], z = path.pz[b] - path.pz[a], l = Math.hypot(x, y, z);
      path.tx[i] = x / l; path.ty[i] = y / l; path.tz[i] = z / l;
    }
    path.updateFrames();
  }

  buildRamp(r) {
    const branch = r.branch != null ? this.branches[r.branch] : null;
    const path = branch ? branch.path : this.main;
    const s = branch ? path.length * r.u : path.ctrlToS(r.at);
    const i = path.index(s);
    const w = r.w || path.w[i] * 2;
    const ramp = { path, branch, s, lat: r.lat ?? 0, w, len: r.len, h: r.h, gap: r.gap ?? 0 };
    if (ramp.gap) {
      for (let j = 0; j < path.count; j++) {
        const d = path.closed ? loopDelta(s + r.len, path.s[j], path.length) : path.s[j] - s - r.len;
        if (d > 0 && d < ramp.gap) path.flags.gap[j] = 1;
      }
    }
    return ramp;
  }

  rampLift(r, t) { return r.h * Math.pow(clamp(t, 0, 1), 1.35); }

  /** Marks which edge samples are swallowed by another corridor, so no wall is built there. */
  computeOpenings() {
    const all = [this.main, ...this.branches.map((b) => b.path)];
    const q = {};
    for (const a of all) {
      a.openL = new Uint8Array(a.count); a.openR = new Uint8Array(a.count);
      const isBranch = a !== this.main;
      const branch = isBranch ? this.branches.find((b) => b.path === a) : null;
      for (let i = 0; i < a.count; i++) {
        if (a.flags.noWallL[i] || branch?.def.noWalls) a.openL[i] = 2;
        if (a.flags.noWallR[i] || branch?.def.noWalls) a.openR[i] = 2;
        for (const side of [-1, 1]) {
          const lat = side < 0 ? -a.halfL(i) : a.halfR(i);
          a.at(a.s[i], lat, 0, V);
          for (const b of all) {
            if (a === b) continue;
            b.project(V.x, V.y, V.z, -1, 0, q);
            if (!b.closed && (q.i === 0 || q.i === b.count - 1) && Math.abs(q.along) > 1) continue;
            if (Math.abs(q.height) > 3.5) continue;
            if (q.lateral > -b.halfL(q.i) + 0.15 && q.lateral < b.halfR(q.i) - 0.15) (side < 0 ? a.openL : a.openR)[i] = 1;
          }
        }
      }
    }
  }

  computeBounds() {
    const b = { minX: 1e9, maxX: -1e9, minZ: 1e9, maxZ: -1e9, minY: 1e9, maxY: -1e9 };
    const p = this.main;
    for (let i = 0; i < p.count; i++) {
      b.minX = Math.min(b.minX, p.px[i]); b.maxX = Math.max(b.maxX, p.px[i]);
      b.minZ = Math.min(b.minZ, p.pz[i]); b.maxZ = Math.max(b.maxZ, p.pz[i]);
      b.minY = Math.min(b.minY, p.py[i]); b.maxY = Math.max(b.maxY, p.py[i]);
    }
    this.bounds = b;
  }

  /** Starting-grid slot. Slot 0 is pole position. */
  gridSlot(i) {
    const s = mod(-8 - i * 4.6, this.length);
    const lat = i % 2 === 0 ? -3.2 : 3.2;
    return { s, lat, pos: this.main.at(s, lat, 0.9), yaw: this.main.yaw(s) };
  }

  /**
   * Update a tracker {onBranch, i, bi, s, lateral, height, path} for a world position.
   * The search window is local, so neighbouring straights never capture a kart.
   */
  locate(pos, tr) {
    const m = this.main;
    m.project(pos.x, pos.y, pos.z, tr.i ?? -1, tr.i == null ? 0 : 26, tr.mainQ ??= {});
    const mq = tr.mainQ;
    const insideMain = mq.lateral > -m.halfL(mq.i) - 0.4 && mq.lateral < m.halfR(mq.i) + 0.4 && Math.abs(mq.height) < 6;
    const prevS = tr.s;
    let on = null, bq = null;
    if (!insideMain || tr.branch) {
      for (const b of this.branches) {
        const q = (tr.branchQ ??= {});
        // Only reachable when our progress is near this branch
        const rel = loopDelta(b.s0, prevS ?? mq.s, this.length);
        if (!tr.branch && (rel < -25 || rel > b.span + 25)) continue;
        b.path.project(pos.x, pos.y, pos.z, tr.branch === b ? tr.bi : -1, 26, q);
        if (Math.abs(q.lateral) < b.path.halfR(q.i) + 1.6 && Math.abs(q.along) < 3 && Math.abs(q.height) < 8) { on = b; bq = q; break; }
      }
    }
    if (on && !(insideMain && (bq.i < 14 || bq.i > on.path.count - 14))) {
      tr.branch = on; tr.bi = bq.i;
      tr.s = mod(on.s0 + (bq.s / on.path.length) * on.span, this.length);
      tr.i = m.index(tr.s);
      tr.lateral = bq.lateral; tr.height = bq.height; tr.path = on.path; tr.ps = bq.s; tr.pi = bq.i;
    } else {
      tr.branch = null;
      tr.i = mq.i; tr.s = mq.s; tr.lateral = mq.lateral; tr.height = mq.height; tr.path = m; tr.ps = mq.s; tr.pi = mq.i;
    }
    return tr;
  }

  surfaceAt(tr) {
    const p = tr.path, i = tr.pi;
    const onRoad = Math.abs(tr.lateral) <= p.w[i] + 0.35;
    if (tr.branch) return { type: p.surf[i], factor: tr.branch.factor, off: false };
    return onRoad ? { type: p.surf[i], factor: 1, off: false } : { type: 'offroad', factor: 0.56, off: true };
  }

  rampAt(tr) {
    for (const r of this.ramps) {
      if (r.path !== tr.path) continue;
      const d = r.path.closed ? loopDelta(r.s, tr.ps, r.path.length) : tr.ps - r.s;
      if (d >= -0.5 && d <= r.len + 0.8 && Math.abs(tr.lateral - r.lat) < r.w / 2 + 0.4) return r;
    }
    return null;
  }

  padAt(tr) {
    for (const p of this.pads) {
      if (p.path !== tr.path) continue;
      const d = p.path.closed ? loopDelta(p.s, tr.ps, p.path.length) : tr.ps - p.s;
      if (d >= -0.3 && d <= p.len && Math.abs(tr.lateral - p.lat) < p.w / 2 + 0.5) return p;
    }
    return null;
  }

  // ---- Collision geometry -------------------------------------------------

  collisionMeshes() {
    const ground = { v: [], i: [] }, walls = { v: [], i: [] };
    const all = [this.main, ...this.branches.map((b) => b.path)];
    for (const p of all) {
      const lift = p === this.main ? 0 : -0.04;
      const base = ground.v.length / 3, C = 5;
      for (let i = 0; i < p.count; i++) {
        for (const lat of [-p.halfL(i), -p.w[i], 0, p.w[i], p.halfR(i)]) {
          p.at(p.s[i], lat, lift, V); ground.v.push(V.x, V.y, V.z);
        }
      }
      const N = p.closed ? p.count : p.count - 1;
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % p.count;
        if (p.flags.gap[i] || p.flags.gap[j]) continue;
        for (let c = 0; c < C - 1; c++) {
          const a = base + i * C + c, b = a + 1, d = base + j * C + c, e = d + 1;
          ground.i.push(a, b, d, b, e, d);
        }
      }
      // Invisible vertical walls
      for (const side of [-1, 1]) {
        const open = side < 0 ? p.openL : p.openR;
        for (let i = 0; i < N; i++) {
          const j = (i + 1) % p.count;
          if (open[i] || open[j]) continue;
          const o = walls.v.length / 3;
          for (const [k, dy] of [[i, -2.5], [j, -2.5], [i, WALL_HEIGHT], [j, WALL_HEIGHT]]) {
            p.at(p.s[k], side < 0 ? -p.halfL(k) : p.halfR(k), 0, V); walls.v.push(V.x, V.y + dy, V.z);
          }
          // Contacts are one-sided, so each wall must face the road
          if (side < 0) walls.i.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
          else walls.i.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
        }
      }
    }
    for (const r of this.ramps) {
      const n = 8, base = ground.v.length / 3;
      for (let k = 0; k <= n; k++) {
        const t = k / n;
        for (const side of [-1, 1]) {
          r.path.at(r.s + t * r.len, r.lat + side * r.w / 2, this.rampLift(r, t), V); ground.v.push(V.x, V.y, V.z);
        }
      }
      for (let k = 0; k < n; k++) { const a = base + k * 2; ground.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    return { ground, walls };
  }
}

const xyz = (v) => ({ x: v.x, y: v.y, z: v.z });
