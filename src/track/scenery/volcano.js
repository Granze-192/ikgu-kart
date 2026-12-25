import * as THREE from 'three';
import { cone, cyl, gradientY, merge, part, tube, blob } from '../../fx/GeoKit.js';
import { groundTex } from '../../fx/Textures.js';
import { lavaLake, lavaMaterial } from '../../fx/Liquids.js';
import { smoothstep } from '../../core/MathUtils.js';
import { flags, grandstand, rocks, std } from './common.js';

export const CRATER = { x: 6, z: 52, r: 82, h: 92 };
const LAVA = 7.5;

export function buildVolcano(sc, sky) {
  const { noise, rng, track } = sc, p = track.main;
  const ridge = (x, z) => 1 - Math.abs(noise.fbm(x, z, 4) * 2 - 1);
  const natural = (x, z) => {
    let h = -1 + 21 * Math.pow(ridge(x * 0.012 + 3, z * 0.012 + 1), 1.7) + 4 * noise.fbm(x * 0.05, z * 0.05, 3);
    const e = Math.hypot(x / 290, z / 270); h += 62 * smoothstep(0.86, 1.35, e) * (0.45 + ridge(x * 0.02, z * 0.02));
    const d = Math.hypot(x - CRATER.x, z - CRATER.z), n = (noise.fbm(x * 0.03, z * 0.03, 4) - 0.5) * 16, k = 1 - d / CRATER.r;
    if (k > 0) { let c = 8 + CRATER.h * Math.pow(k, 1.45) + n * smoothstep(0, 0.4, k) * 1.2; const rim = 15 + n * 0.3; if (d < rim) c = Math.min(c, 60 + (d / rim) * 9); h = Math.max(h, c); }
    return h;
  };
  const t = groundTex('volcGround', [[0, 0x8c8c8c], [0.5, 0xcfcfcf], [1, 0xffffff]], { bump: 5, freq: 6 });
  const basalt = new THREE.Color(0x4a3f4e), ash = new THREE.Color(0x857680), rust = new THREE.Color(0x9a5238), hot = new THREE.Color(0xff5a14);
  sc.terrain({ natural, blend: 17, color: (c, x, y, z, ny) => { const n = noise.fbm(x * 0.045, z * 0.045, 3); c.copy(basalt).lerp(ash, smoothstep(0.4, 0.75, n) * smoothstep(0.6, 0.95, ny)); c.lerp(rust, smoothstep(0.55, 0.8, noise.fbm(x * 0.03 + 40, z * 0.03, 2)) * 0.6); c.lerp(hot, smoothstep(LAVA + 2.4, LAVA - 0.2, y) * 0.85); }, material: std({ map: t.map, normalMap: t.normalMap, vertexColors: true, roughness: 0.95 }) });
  lavaLake(sc, sky, LAVA);

  // Crater pool and rivers running down the cone
  const lm = lavaMaterial(sky, { bright: 1.5, flow: [0, -0.22] }); sc.onUpdate((dt) => { lm.uniforms.time.value += dt; });
  const pool = new THREE.CircleGeometry(15, 40).rotateX(-Math.PI / 2); const pp = pool.attributes.position; pool.setAttribute('lavaUv', new THREE.Float32BufferAttribute(Array.from({ length: pp.count }, (_, i) => [pp.getX(i), pp.getZ(i)]).flat(), 2));
  const pm = new THREE.Mesh(pool, lm); pm.position.set(CRATER.x, 66, CRATER.z); sc.group.add(pm);
  for (const [a0, w0] of [[0.4, 4], [1.9, 3], [3.3, 4.6], [4.4, 3], [5.5, 3.6]]) {
    const pos = [], uv = [], idx = []; let n = 0, ln = 0, px = null;
    for (let r = 10; r < CRATER.r + 16; r += 1.6) {
      const a = a0 + (noise.fbm(r * 0.045 + a0 * 9, 3, 3) - 0.5) * 1.5, x = CRATER.x + Math.cos(a) * r, z = CRATER.z + Math.sin(a) * r;
      if (sc.field.distance(x, z) < 8) break;
      const w = w0 * (0.75 + 0.5 * noise.noise(r * 0.2, a0)) * (r < 16 ? 1.4 : 1), nx = -Math.sin(a), nz = Math.cos(a); if (px) ln += Math.hypot(x - px[0], z - px[1]) * 1.6; px = [x, z];
      for (const e of [-1, 0, 1]) { const X = x + nx * w * e * 0.5, Z = z + nz * w * e * 0.5; pos.push(X, sc.heightAt(X, Z) + (e ? 0.12 : 0.75), Z); uv.push(e * w * 0.5, ln); }
      if (n) { const b = (n - 1) * 3; for (const o of [0, 1]) idx.push(b + o, b + o + 1, b + o + 3, b + o + 1, b + o + 4, b + o + 3); } n++;
    }
    if (n < 3) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('lavaUv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); const m = new THREE.Mesh(g, lm); m.material.side = THREE.DoubleSide; sc.group.add(m);
  }
  sc.smokeSource = new THREE.Vector3(CRATER.x, 74, CRATER.z);
  const pl = new THREE.PointLight(0xff5a1e, 9000, 190, 1.8); pl.position.set(CRATER.x, 84, CRATER.z); sc.group.add(pl); sc.onUpdate((dt, tm) => { pl.intensity = 8200 + Math.sin(tm * 5) * 900 + Math.sin(tm * 13.7) * 600; });

  // Basalt columns, shards, boulders
  const col = merge(Array.from({ length: 9 }, (_, i) => { const a = i * 2.4, r = 0.5 * Math.sqrt(i) * 1.15, h = 5.5 - i * 0.42 + (i % 3) * 0.7; return part(cyl(0.56, 0.62, h, 6), i % 2 ? 0x51444a : 0x43383e, { p: [Math.cos(a) * r, h / 2 - 1, Math.sin(a) * r], r: [0, a, 0] }); }));
  const rm = std({ vertexColors: true, map: t.map, normalMap: t.normalMap, roughness: 0.9 });
  sc.instances(col, rm, sc.scatter(130, { min: 2.6, max: 70, spread: 5, accept: (x, z, y) => y > LAVA }).map((o) => ({ ...o, s: rng.range(0.7, 2) })));
  const shard = merge([[0, 0, 5, 0.9, 0], [0.8, 0.3, 3.4, 0.6, -0.3], [-0.7, 0.4, 3, 0.55, 0.35], [0.1, -0.8, 2.6, 0.5, 0.1]].map(([x, z, h, r, tilt]) => part(cone(r, h, 5), 0x2c2229, { p: [x, h / 2 - 0.6, z], r: [tilt * 0.5, 0, tilt] })));
  sc.instances(shard, std({ vertexColors: true, roughness: 0.25, metalness: 0.35 }), sc.scatter(150, { min: 2, max: 60, spread: 4 }).map((o) => ({ ...o, s: rng.range(0.7, 1.9) })));
  rocks(sc, sc.scatter(300, { min: 1.8, max: 100 }).map((o) => ({ ...o, s: rng.range(0.5, 3) })), { base: 0x352a2e, top: 0x75605c });
  // Ember-cracked boulders
  sc.instances(gradientY(blob(1, 2, 0.8, noise, 21), 0xff6a1a, 0x3a2a2c), std({ vertexColors: true, emissive: 0xff4a10, emissiveIntensity: 0.28 }), sc.scatter(70, { min: 2, max: 40, accept: (x, z, y) => y < 14 }).map((o) => ({ ...o, s: rng.range(0.6, 1.9) })), { sink: 0.3 });
  // Charred trees
  const dead = merge([part(tube([[0, -0.6, 0], [0.15, 2, 0.1], [-0.2, 4.4, 0.1], [0.3, 6.4, -0.1]], 0.2, 14, 7), 0x211a1c), ...[[2.2, 1.3, 0.2], [3, -1.4, 0.5], [3.8, 0.9, -1.1], [4.6, -0.8, -0.8], [5.3, 0.7, 0.9]].map(([y, x, z]) => part(tube([[0, y, 0], [x * 0.55, y + 0.5, z * 0.6], [x, y + 1.5, z]], 0.085, 8, 5), 0x211a1c))]);
  sc.instances(dead, std({ vertexColors: true, roughness: 1 }), sc.scatter(110, { min: 2.4, max: 60, spread: 5, accept: (x, z, y) => y > LAVA + 1.5 }).map((o) => ({ ...o, s: rng.range(0.7, 1.5) })));

  // Braziers by the road
  const br = []; for (let s = 10; s < p.length; s += 30) { const i = p.index(s), k = Math.round(s / 30) % 2 ? 1 : -1; if ((k < 0 ? p.openL : p.openR)[i]) continue; const v = p.at(s, k * ((k < 0 ? p.halfL(i) : p.halfR(i)) + 1.1), 0); br.push({ x: v.x, y: v.y, z: v.z }); }
  sc.instances(merge([part(cyl(0.12, 0.3, 2.6, 6), 0x3a3036, { p: [0, 1, 0] }), part(cyl(0.62, 0.3, 0.55, 8), 0x54484e, { p: [0, 2.5, 0] })]), std({ vertexColors: true, roughness: 0.6, metalness: 0.4 }), br); sc.flames = br.map((b) => new THREE.Vector3(b.x, b.y + 2.9, b.z));
  sc.instances(blob(0.42, 1, 0.8, noise, 3).translate(0, 2.8, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff8a2a).multiplyScalar(2.6) }), br, { cast: false, receive: false });
  grandstand(sc, { s: 15, side: -1, accent: 0xc23a1c, len: 28 }); flags(sc, track.length - 54, track.length - 6, 12, [0xc23a1c, 0xffb347, 0x2a2024, 0xffffff]);
}
