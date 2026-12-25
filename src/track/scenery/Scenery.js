import * as THREE from 'three';
import { Noise2D, Rng, smoothstep } from '../../core/MathUtils.js';
import { TrackField } from '../TrackField.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();

/** Shared services for the four theme builders: terrain, instancing, wind, update hooks. */
export class Scenery {
  constructor(track, quality) {
    this.track = track; this.group = new THREE.Group(); this.quality = quality;
    this.rng = new Rng(track.def.seed * 101); this.noise = new Noise2D(track.def.seed);
    this.field = new TrackField(track);
    this.updaters = []; this.wind = { value: 0 }; this.time = 0;
    this.density = quality.foliage;
  }
  onUpdate(fn) { this.updaters.push(fn); }
  update(dt, camPos) { this.time += dt; this.wind.value = this.time; for (const f of this.updaters) f(dt, this.time, camPos); }

  /**
   * Height-mapped terrain welded to the road. natural(x,z) is the untouched
   * landscape; near the track it is blended to just below the road edge.
   */
  terrain({ natural, seg = 3.4, margin = 145, blend = 22, material, color, drop = 0.35 }) {
    const f = this.field, b = this.track.bounds;
    const x0 = b.minX - margin, z0 = b.minZ - margin, w = b.maxX - b.minX + margin * 2, d = b.maxZ - b.minZ + margin * 2;
    const nx = Math.round(w / seg), nz = Math.round(d / seg);
    this.heightAt = (x, z) => {
      const n = natural(x, z), g = f.groundDistance(x, z);
      if (g > blend) return n;
      return THREE.MathUtils.lerp(f.roadHeight(x, z) - drop - smoothstep(0.5, -3, g) * 0.35, n, smoothstep(1.5, blend, g));
    };
    const geo = new THREE.PlaneGeometry(w, d, nx, nz); geo.rotateX(-Math.PI / 2); geo.translate(x0 + w / 2, 0, z0 + d / 2);
    const p = geo.attributes.position, uv = geo.attributes.uv, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, this.heightAt(x, z)); uv.setXY(i, x / 9, z / 9); }
    geo.computeVertexNormals();
    const nr = geo.attributes.normal;
    for (let i = 0; i < p.count; i++) { color(C, p.getX(i), p.getY(i), p.getZ(i), nr.getY(i), f.distance(p.getX(i), p.getZ(i))); C.toArray(col, i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mesh = new THREE.Mesh(geo, material); mesh.receiveShadow = true;
    this.group.add(mesh); this.terrainRect = { x0, z0, w, d };
    return mesh;
  }

  /** Rejection-sample placements off the track. accept(x,z,y,dist) may veto. */
  scatter(count, { min = 3, max = 90, accept = null, spread = 0, seed = null } = {}) {
    const out = [], r = this.rng, b = this.track.bounds, n = Math.round(count * this.density);
    for (let tries = 0; out.length < n && tries < n * 30; tries++) {
      const x = r.range(b.minX - max, b.maxX + max), z = r.range(b.minZ - max, b.maxZ + max);
      const d = this.field.distance(x, z);
      if (d < min || d > max) continue;
      const y = this.heightAt ? this.heightAt(x, z) : 0;
      if (accept && !accept(x, z, y, d)) continue;
      if (spread && out.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < spread * spread)) continue;
      out.push({ x, y, z, d, ry: r.next() * 6.283, s: 1 });
    }
    return out;
  }

  /**
   * Instanced prop, split into spatial tiles so off-screen chunks are culled.
   * items: {x,y,z,ry,rx,rz,s|sx,sy,sz,color}
   */
  instances(geometry, material, items, { cast = true, receive = true, tile = 110, sink = 0 } = {}) {
    const tiles = new Map();
    for (const it of items) { const k = `${Math.floor(it.x / tile)},${Math.floor(it.z / tile)}`; if (!tiles.has(k)) tiles.set(k, []); tiles.get(k).push(it); }
    for (const list of tiles.values()) {
      const m = new THREE.InstancedMesh(geometry, material, list.length);
      list.forEach((it, i) => {
        const s = it.s ?? 1;
        M.compose(P.set(it.x, it.y - sink * s, it.z), Q.setFromEuler(E.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0)), S.set(it.sx ?? s, it.sy ?? s, it.sz ?? s));
        m.setMatrixAt(i, M); if (it.color != null) m.setColorAt(i, C.set(it.color));
      });
      m.castShadow = cast && this.quality.shadows > 0; m.receiveShadow = receive; m.computeBoundingSphere();
      m.matrixAutoUpdate = false; this.group.add(m);
    }
  }

  add(mesh, { cast = true, receive = true } = {}) {
    mesh.traverse?.((o) => { if (o.isMesh) { o.castShadow = cast && this.quality.shadows > 0; o.receiveShadow = receive; } });
    this.group.add(mesh); return mesh;
  }

  /** Alpha-tested foliage material that sways and keeps soft outward normals. */
  foliage(map, { sway = 0.06, roughness = 0.75, color = 0xffffff, emissive = 0, emissiveIntensity = 0, height = 3, alphaTest = 0.42 } = {}) {
    const m = new THREE.MeshStandardMaterial({ map, alphaTest, side: THREE.DoubleSide, roughness, metalness: 0, vertexColors: true, color });
    if (emissive) { m.emissive.set(emissive); m.emissiveMap = map; m.emissiveIntensity = emissiveIntensity; }
    const wind = this.wind;
    m.onBeforeCompile = (s) => {
      s.uniforms.uWind = wind;
      s.vertexShader = 'uniform float uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 iw = instanceMatrix[3].xyz; float k = clamp(position.y/${height.toFixed(1)},0.,1.6);
          float ph = dot(iw.xz, vec2(.13,.17));
          transformed.x += (sin(uWind*1.7+ph+position.z*.6)*.7+sin(uWind*3.9+ph*2.+position.x)*.3)*k*k*${sway.toFixed(3)}*${height.toFixed(1)};
          transformed.z += cos(uWind*1.3+ph+position.x*.5)*k*k*${(sway * 0.7).toFixed(3)}*${height.toFixed(1)};
        #endif`);
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
    };
    m.customProgramCacheKey = () => `fol${sway}${height}`;
    return m;
  }

  dispose() {
    const mats = new Set();
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mats.add(m)); if (o.isInstancedMesh) o.dispose(); });
    for (const m of mats) m.dispose(); // textures are cached and shared
  }
}
