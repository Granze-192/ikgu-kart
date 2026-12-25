import * as THREE from 'three';
import { blob, box, cone, cyl, gradientY, lathe, leafCards, merge, part, sphere, torus, tube } from '../../fx/GeoKit.js';
import { grassTex, groundTex, leafTex, palmTex, stripesTex } from '../../fx/Textures.js';
import { water } from '../../fx/Liquids.js';
import { smoothstep } from '../../core/MathUtils.js';
import { flags, grandstand, movers, rocks, std } from './common.js';

export function buildCoast(sc, sky) {
  const { noise, rng, track } = sc;
  const island = (x, z) => Math.hypot((x + 6) / 262, (z + 2) / 208);
  const natural = (x, z) => {
    const e = island(x, z) + (noise.fbm(x * 0.012 + 3, z * 0.012, 3) - 0.5) * 0.22;
    const hills = 3.4 + 15 * smoothstep(0.72, 0.1, e) * noise.fbm(x * 0.014, z * 0.014 + 9, 4) + 1.4 * noise.fbm(x * 0.06, z * 0.06, 2);
    return THREE.MathUtils.lerp(hills, -9, smoothstep(0.7, 1.08, e));
  };
  const t = groundTex('coastGround', [[0, 0xb9b9b9], [0.5, 0xe4e4e4], [1, 0xffffff]], { bump: 2, freq: 5 });
  const sand = new THREE.Color(0xf3dba4), wet = new THREE.Color(0xc79f62), grass = new THREE.Color(0x63b23c), grass2 = new THREE.Color(0x9bd14f), rock = new THREE.Color(0xa88f72);
  sc.terrain({ natural, color: (c, x, y, z, ny, d) => {
    const n = noise.fbm(x * 0.03, z * 0.03, 3), g = smoothstep(4.0, 6.0, y + (n - 0.5) * 5) * smoothstep(1, 5, d);
    c.copy(sand).lerp(wet, smoothstep(1.0, -0.3, y)); c.lerp(rock, smoothstep(0.86, 0.7, ny) * 0.8);
    c.lerp(n > 0.5 ? grass2 : grass, g * smoothstep(0.7, 0.85, ny));
  }, material: std({ map: t.map, normalMap: t.normalMap, vertexColors: true, roughness: 0.96 }) });
  water(sc, sky, { level: 0.15 });

  // Palms: ringed curved trunk, two layers of fronds, coconuts
  const palm = (h, lean) => {
    const pts = [[0, -0.6, 0], [lean * 0.12, h * 0.33, 0], [lean * 0.45, h * 0.7, 0], [lean, h, 0]];
    const trunk = tube(pts, 0.2, 26, 9), p = trunk.attributes.position, u = trunk.attributes.uv, c = new THREE.Vector3(), curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)));
    for (let i = 0; i < p.count; i++) { const k = u.getX(i); curve.getPointAt(k, c); const f = (1.5 - k * 0.75) * (1 + 0.09 * Math.sign(Math.sin(k * h * 9))); p.setXYZ(i, c.x + (p.getX(i) - c.x) * f, p.getY(i), c.z + (p.getZ(i) - c.z) * f); }
    trunk.computeVertexNormals(); gradientY(trunk, 0x8a6a47, 0xb8966a);
    const trunkP = [trunk.toNonIndexed(), ...[0, 2.1, 4.2].map((a) => part(sphere(0.17, 10, 8), 0x6b4424, { p: [lean + Math.cos(a) * 0.25, h - 0.18, Math.sin(a) * 0.25] }))];
    const cards = [];
    for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.283 + (k % 2) * 0.2, up = k % 2 ? 0.95 : 1.3; cards.push({ base: true, w: 2.7, h: k % 2 ? 4.5 : 3.9, bend: k % 2 ? 2.5 : 2.0, p: [lean, h, 0], r: [0, 0, 0], a, up }); }
    const fr = merge(cards.map((k) => { const g = leafCards([{ ...k, p: [0, 0, 0] }], [0, -2, 0]); g.rotateX(k.up); g.rotateY(k.a); g.translate(lean, h, 0); return g.toNonIndexed(); }));
    return [merge(trunkP), fr];
  };
  const barkM = std({ vertexColors: true, roughness: 0.9 }), frondM = sc.foliage(palmTex(), { sway: 0.035, height: 7 });
  const palmSpots = sc.scatter(230, { min: 2.6, max: 95, spread: 4.4, accept: (x, z, y, d) => y > 1.1 && (d < 34 || rng.next() < 0.35) });
  [[6.4, 1.3], [7.8, 2.1], [5.2, 0.7]].forEach(([h, l], k) => {
    const [a, b] = palm(h, l), items = palmSpots.filter((_, i) => i % 3 === k).map((o) => ({ ...o, s: rng.range(0.9, 1.25) }));
    sc.instances(a, barkM, items); sc.instances(b, frondM, items);
  });

  // Flowering shrubs and beach grass
  const bush = leafCards(Array.from({ length: 26 }, () => { const a = rng.next() * 6.28, r = Math.sqrt(rng.next()) * 0.9, y = rng.range(0.25, 1.1); return { w: 1.2, h: 1.2, p: [Math.cos(a) * r, y, Math.sin(a) * r], r: [rng.range(-0.7, 0.7), rng.next() * 6.28, rng.range(-0.6, 0.6)], shade: 0.6 + y * 0.4 }; }), [0, 0.1, 0]);
  const green = sc.foliage(leafTex('coastbush', ['#2f7d32', '#57ad3b', '#8ccf4c', '#74c043']), { height: 1.4, sway: 0.03 }), pink = sc.foliage(leafTex('coastflower', ['#3d8c3a', '#ff5fa2', '#ff8fc0', '#6bbb45', '#6bbb45']), { height: 1.4, sway: 0.03 });
  const bushes = sc.scatter(420, { min: 1.8, max: 80, accept: (x, z, y) => y > 3.4 }).map((o) => ({ ...o, s: rng.range(0.8, 1.7) }));
  sc.instances(bush, green, bushes.filter((_, i) => i % 4)); sc.instances(bush, pink, bushes.filter((_, i) => i % 4 === 0));
  const tuft = leafCards([0, 1.05, 2.1].map((a) => ({ base: true, w: 1.1, h: 0.95, p: [0, 0, 0], r: [0, a, 0] })), [0, -2, 0]);
  sc.instances(tuft, sc.foliage(grassTex('coast', ['#6c8f35', '#a7cf56', '#d3dd7c']), { height: 0.9, sway: 0.09 }), sc.scatter(2600, { min: 0.7, max: 46, accept: (x, z, y) => y > 2.6 }).map((o) => ({ ...o, s: rng.range(0.7, 1.35) })), { cast: false });
  rocks(sc, sc.scatter(150, { min: 3, max: 120, accept: (x, z, y) => y < 9 }).map((o) => ({ ...o, s: rng.range(0.5, 2.3) })), { base: 0x8c7a66, top: 0xd9c6a4 });

  // Parasols, towels, sandcastles
  const umb = lathe([[0, 0.62], [0.5, 0.52], [1.1, 0.26], [1.45, 0]], 16), um = std({ map: stripesTex('#e8283c', '#ffffff', 8), side: THREE.DoubleSide, roughness: 0.8 }), um2 = std({ map: stripesTex('#1c78e6', '#ffd23f', 8), side: THREE.DoubleSide, roughness: 0.8 });
  umb.translate(0, 2, 0); umb.rotateZ(0.16);
  const kit = merge([part(cyl(0.045, 0.045, 2.7, 8), 0xf4f4f4, { p: [-0.2, 1.3, 0], r: [0, 0, 0.16] }), part(box(0.95, 0.08, 2, 0.03), 0xffffff, { p: [1.1, 0.14, 0.2] }), part(box(0.95, 0.1, 0.4, 0.04), 0xffd23f, { p: [1.1, 0.2, -0.65] }), part(sphere(0.3, 16, 12), 0xff8a1f, { p: [-1.2, 0.3, 0.8] })]);
  const beach = sc.scatter(80, { min: 5, max: 70, spread: 5, accept: (x, z, y, d) => y > 0.9 && y < 4.4 && d > 5 });
  sc.instances(umb, um, beach.filter((_, i) => i % 2)); sc.instances(umb, um2, beach.filter((_, i) => !(i % 2))); sc.instances(kit, std({ vertexColors: true }), beach);
  const castle = merge([part(cyl(0.9, 1.1, 0.8, 14), 0xe0b970, { p: [0, 0.3, 0] }), ...[0, 1, 2, 3].flatMap((k) => { const a = k * 1.57; return [part(cyl(0.3, 0.36, 1.5, 12), 0xe8c480, { p: [Math.cos(a) * 0.8, 0.7, Math.sin(a) * 0.8] }), part(cone(0.36, 0.5, 12), 0xd4a95c, { p: [Math.cos(a) * 0.8, 1.7, Math.sin(a) * 0.8] })]; }), part(cyl(0.4, 0.5, 2.2, 12), 0xe8c480, { p: [0, 1.1, 0] }), part(cone(0.5, 0.7, 12), 0xd4a95c, { p: [0, 2.5, 0] }), part(cyl(0.02, 0.02, 0.9, 6), 0x8a6a47, { p: [0, 3.1, 0] }), part(box(0.4, 0.25, 0.03, 0.01), 0xe8283c, { p: [0.2, 3.4, 0] })]);
  sc.instances(castle, std({ vertexColors: true, roughness: 1 }), sc.scatter(14, { min: 4, max: 26, accept: (x, z, y) => y < 5 && y > 1 }).map((o) => ({ ...o, s: rng.range(0.9, 1.6) })));

  // Stilt huts with thatched roofs
  const hut = merge([part(box(4.4, 2.5, 3.6, 0.12), 0xf7ead0, { p: [0, 3, 0] }), part(box(5.4, 0.25, 5.4, 0.08), 0xa87745, { p: [0, 1.65, 0.5] }), part(cone(4.2, 2.6, 4), 0xc79a55, { p: [0, 5.5, 0], r: [0, 0.785, 0] }), part(cone(4.4, 1.5, 4), 0xb5863f, { p: [0, 4.75, 0], r: [0, 0.785, 0] }), part(box(1.1, 1.9, 0.12, 0.04), 0x19a7b8, { p: [-0.8, 2.75, 1.84] }), part(box(1.2, 0.95, 0.12, 0.04), 0x6ed3ff, { p: [1.1, 3.1, 1.84] }), part(box(1.4, 0.14, 0.2, 0.04), 0xffffff, { p: [1.1, 2.58, 1.9] }),
    ...[-2.3, 2.3].flatMap((x) => [-1.7, 2.8].map((z) => part(cyl(0.16, 0.16, 4, 9), 0x8a5c32, { p: [x, -0.2, z] }))), ...[-2.5, -1.2, 1.2, 2.5].map((x) => part(cyl(0.06, 0.06, 0.9, 6), 0x8a5c32, { p: [x, 2.2, 3.1] })), part(box(5.2, 0.1, 0.12, 0.03), 0x8a5c32, { p: [0, 2.65, 3.1] })]);
  sc.instances(hut, std({ vertexColors: true, roughness: 0.85 }), sc.scatter(13, { min: 9, max: 55, spread: 18, accept: (x, z, y) => y > 1.4 && y < 9 }));

  // Lighthouse on its own rock
  const lh = new THREE.Group(), tower = new THREE.Mesh(cyl(2, 3, 22, 28), std({ map: (() => { const q = stripesTex('#e8283c', '#ffffff', 6).clone(); q.rotation = Math.PI / 2; q.needsUpdate = true; return q; })(), roughness: 0.6 })); tower.position.y = 13;
  lh.add(tower, new THREE.Mesh(merge([part(cyl(2.9, 2.9, 0.5, 24), 0x2a3050, { p: [0, 24.2, 0] }), part(cyl(1.5, 1.5, 2.6, 18), 0xfff3b0, { p: [0, 25.7, 0] }), part(cone(2.2, 1.9, 24), 0xe8283c, { p: [0, 28, 0] }), part(torus(2.8, 0.08, 6, 28), 0xffffff, { p: [0, 25.2, 0], r: [1.57, 0, 0] })]), std({ vertexColors: true, roughness: 0.5 })), new THREE.Mesh(gradientY(blob(9, 3, 0.7, noise, 4, [1.2, 0.5, 1.1]), 0x7d6d5b, 0xcdb994), std({ vertexColors: true })));
  lh.position.set(232, 0.2, 178); sc.add(lh);

  // Offshore islands
  sc.instances(gradientY(blob(1, 4, 0.8, noise, 8, [1.4, 0.55, 1]), 0xe7cf98, 0x4f9e3a), std({ vertexColors: true }), [[-420, 260, 70], [380, 330, 95], [90, 470, 80], [-300, -380, 100], [420, -220, 85], [-520, -60, 60]].map(([x, z, s]) => ({ x, y: -6, z, ry: x, s })), { cast: false, tile: 9999 });

  // Sailboats, balloons, gulls
  const sail = (c) => { const g = new THREE.Group(), m = new THREE.Mesh(merge([part(box(1.8, 0.9, 5.4, 0.42, 4), 0xffffff, { p: [0, 0.3, 0] }), part(box(1.5, 0.2, 4.6, 0.1), 0xb07a45, { p: [0, 0.75, 0] }), part(cyl(0.07, 0.09, 7.4, 8), 0xd9c7a8, { p: [0, 4.2, 0.4] })]), std({ vertexColors: true, roughness: 0.5 })); g.add(m);
    const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(1.5, 2.4, 0, 6.2); s.lineTo(0, 0); const a = new THREE.Mesh(new THREE.ShapeGeometry(s, 12), std({ color: c, side: THREE.DoubleSide, roughness: 0.7 })); a.position.set(0, 1.4, 0.3); a.rotation.y = 1.57; a.scale.x = 2.1; g.add(a); return g; };
  movers(sc, (i) => { const b = sail([0xff5fa2, 0xffd23f, 0xffffff, 0x23c7d9, 0xff8a1f][i % 5]); b.scale.setScalar(1.6); return b; }, 7, (o, tm, i) => { const a = i * 0.9 + tm * 0.012, r = 285 + (i % 3) * 45; o.position.set(Math.cos(a) * r, 0.2 + Math.sin(tm * 1.1 + i) * 0.25, Math.sin(a) * r * 0.82); o.rotation.set(Math.sin(tm * 0.9 + i) * 0.05, -a, Math.sin(tm * 0.7 + i) * 0.08); });
  const balloon = (i) => { const g = new THREE.Group(), cols = [['#e8283c', '#ffd23f'], ['#1c78e6', '#ffffff'], ['#8b4dff', '#ff8a1f'], ['#2f9e44', '#fff4d6']][i % 4];
    const env = lathe([[0.6, 0], [1.7, 1.5], [3.4, 4], [4.1, 6.6], [3.5, 9], [1.9, 10.6], [0, 11.2]], 28); const mt = stripesTex(...cols, 12); g.add(new THREE.Mesh(env, std({ map: mt, roughness: 0.6 })), new THREE.Mesh(merge([part(box(1.4, 1.1, 1.4, 0.15), 0x9a6a3a, { p: [0, -2.4, 0] }), ...[-0.6, 0.6].flatMap((x) => [-0.6, 0.6].map((z) => part(cyl(0.03, 0.03, 2.3, 5), 0x5a4630, { p: [x, -1, z] })))]), std({ vertexColors: true }))); return g; };
  movers(sc, balloon, 5, (o, tm, i) => { const a = i * 1.3 + tm * 0.008; o.position.set(Math.cos(a) * (120 + i * 34), 52 + i * 9 + Math.sin(tm * 0.4 + i * 2) * 3, Math.sin(a) * (110 + i * 26)); o.rotation.y = tm * 0.08 + i; });
  const gull = () => { const g = new THREE.Group(), mt = std({ color: 0xffffff, side: THREE.DoubleSide }); const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.7, 4, 8).rotateX(1.57), mt); g.add(b); g.wings = [-1, 1].map((s) => { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.38).translate(s * 0.65, 0, 0).rotateX(-1.57), mt); g.add(w); return w; }); return g; };
  movers(sc, gull, 12, (o, tm, i) => { const a = i * 0.5 + tm * (0.13 + (i % 4) * 0.02), r = 60 + (i % 5) * 32; o.position.set(Math.cos(a) * r + 20, 24 + (i % 4) * 5 + Math.sin(tm + i), Math.sin(a) * r); o.rotation.y = -a; const f = Math.sin(tm * 6 + i * 2) * 0.5; o.wings[0].rotation.z = -f; o.wings[1].rotation.z = f; });

  grandstand(sc, { s: 16, side: -1, accent: 0x19a7b8, len: 34 }); grandstand(sc, { s: track.length - 24, side: 1, accent: 0xe8283c, len: 26 });
  flags(sc, track.length - 66, track.length - 6, 11, [0xe8283c, 0xffd23f, 0x19a7b8, 0xffffff]);
}
