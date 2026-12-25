import * as THREE from 'three';
import { box, capsule, cone, cyl, lathe, loft, merge, mirrorX, part, sphere, torus, tube } from '../fx/GeoKit.js';

const shade = (hex, k) => new THREE.Color(hex).multiplyScalar(k).getHex();
const glossy = () => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });

/** Chibi racers: big expressive heads on small suited bodies. +Z is forward, +X is the driver's left. */
export function buildDriver(d, { castShadow = true } = {}) {
  const L = d.look, root = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group();
  const matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: L.ears === 'antenna' ? 0.35 : 0.78, metalness: L.ears === 'antenna' ? 0.25 : 0 }), gloss = glossy();
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
  const mesh = (parts, mat, parent) => { const m = new THREE.Mesh(merge(parts), mat); m.castShadow = castShadow; m.receiveShadow = true; parent.add(m); return m; };
  const heavy = d.stats.weight > 1 ? 1.16 : d.stats.weight < -1 ? 0.92 : 1;
  const suit = d.color, trim = d.accent;

  // Torso, legs
  mesh([
    part(loft([{ z: -0.22, w: 0.02, h: 0.02 }, { z: -0.17, w: 0.17, h: 0.24, p: 2.4 }, { z: 0, w: 0.22, h: 0.29, p: 2.4 }, { z: 0.15, w: 0.17, h: 0.24, p: 2.4 }, { z: 0.21, w: 0.02, h: 0.02 }]), suit, { p: [0, 0.25, 0], s: [heavy, 1, heavy] }),
    part(torus(0.135, 0.045, 10, 22), trim, { p: [0, 0.5, 0], r: [1.57, 0, 0] }), part(box(0.08, 0.36, 0.02, 0.008), trim, { p: [0, 0.27, 0.215 * heavy], r: [-0.05, 0, 0] }),
    part(cyl(0.232 * heavy, 0.232 * heavy, 0.06, 22), shade(suit, 0.5), { p: [0, 0.1, 0] }),
    ...mirrorX((s) => part(tube([[s * 0.12, 0.05, 0.05], [s * 0.2, 0.12, 0.3], [s * 0.17, -0.02, 0.56]], 0.095, 10, 10), shade(suit, 0.72))), ...mirrorX((s) => part(loft([{ z: -0.1, w: 0.07, h: 0.07 }, { z: 0.02, w: 0.09, h: 0.09 }, { z: 0.14, w: 0.07, h: 0.06, y: -0.02 }]), trim, { p: [s * 0.17, -0.04, 0.6], r: [-0.4, 0, 0] })),
  ], cloth, torso);
  // Arms: pivots at the shoulders so they follow the wheel
  const arms = mirrorX((s) => { const a = new THREE.Group(); a.position.set(s * 0.2 * heavy, 0.42, 0.02); mesh([part(sphere(0.095, 14, 10), suit), part(tube([[0, 0, 0], [s * 0.11, -0.1, 0.2], [s * -0.03, -0.06, 0.45]], 0.07, 12, 10), suit), part(cyl(0.085, 0.085, 0.05, 14), trim, { p: [s * -0.0, -0.066, 0.4], r: [1.4, 0, 0] }), part(sphere(0.095, 14, 12), 0xffffff, { p: [s * -0.045, -0.055, 0.49], s: [1, 0.95, 1.05] }), part(sphere(0.04, 10, 8), 0xffffff, { p: [s * -0.115, -0.02, 0.5] })], cloth, a); torso.add(a); return a; });

  // ---- Head ---------------------------------------------------------------
  const [hx, hy, hz] = L.head, f = L.fur, b = L.belly, dk = shade(f, 0.62), H = [], G = [], R = 0.4;
  const robot = L.ears === 'antenna';
  if (robot) {
    H.push(part(loft([{ z: -0.36, w: 0.2, h: 0.18, p: 4 }, { z: -0.28, w: 0.36, h: 0.31, p: 4 }, { z: 0.1, w: 0.4, h: 0.33, p: 4 }, { z: 0.3, w: 0.34, h: 0.28, p: 4 }, { z: 0.35, w: 0.28, h: 0.22, p: 4 }]), f));
    G.push(part(loft([{ z: 0.24, w: 0.33, h: 0.21, p: 4 }, { z: 0.36, w: 0.3, h: 0.19, p: 4 }, { z: 0.4, w: 0.24, h: 0.14, p: 4 }]), 0x101630, { p: [0, 0.01, 0] }));
    H.push(...mirrorX((s) => part(cyl(0.11, 0.13, 0.09, 18), d.color, { p: [s * 0.42, 0, 0], r: [0, 0, 1.57] })), ...mirrorX((s) => part(cyl(0.018, 0.018, 0.3, 8), 0x8b93a8, { p: [s * 0.44, 0.22, 0], r: [0, 0, s * -0.12] })), ...mirrorX((s) => part(sphere(0.055, 12, 10), trim, { p: [s * 0.46, 0.39, 0] })), part(box(0.18, 0.05, 0.5, 0.02), d.color, { p: [0, 0.34, -0.02] }));
  } else {
    H.push(part(sphere(R, 32, 24), f, { s: [hx, hy, hz] }));
    // Muzzle colour patch
    if (['otter', 'badger', 'bear', 'cat', 'long'].includes(L.snout)) {
      const w = { otter: 0.23, badger: 0.17, bear: 0.2, cat: 0.18, long: 0.17 }[L.snout], len = { otter: 0.12, badger: 0.22, bear: 0.17, cat: 0.12, long: 0.28 }[L.snout];
      H.push(part(sphere(1, 24, 18), b, { p: [0, -0.1, 0.3 + len * 0.35], s: [w, w * 0.74, len + 0.04] }));
      G.push(part(sphere(1, 16, 12), L.snout === 'cat' ? 0xff8aa0 : 0x1a1418, { p: [0, -0.03, 0.31 + len * 1.32], s: [L.snout === 'cat' ? 0.04 : 0.065, L.snout === 'cat' ? 0.03 : 0.048, 0.04] }));
      if (['otter', 'cat'].includes(L.snout)) H.push(...mirrorX((s) => [0, 1].map((k) => part(cyl(0.004, 0.008, 0.26, 5), 0xf6efe4, { p: [s * 0.27, -0.1 - k * 0.05, 0.36], r: [0, s * 0.35, 1.57 + s * (k * 0.22 - 0.1)] }))).flat());
    }
    if (L.snout === 'badger') { H.push(part(sphere(R * 1.012, 32, 24), b, { s: [hx * 0.26, hy, hz] }), ...mirrorX((s) => part(sphere(R * 1.004, 28, 20), b, { p: [s * 0.055, -0.05, -0.012], s: [hx * 0.9, hy * 0.72, hz * 0.9] }))); }
    if (L.snout === 'wide') { H.push(part(sphere(1, 24, 18), b, { p: [0, -0.13, 0.17], s: [0.3, 0.17, 0.25] })); G.push(...mirrorX((s) => part(sphere(0.05, 12, 8), 0xff7fa6, { p: [s * 0.27, -0.07, 0.31], s: [1.2, 0.8, 0.4] }))); H.push(part(tube([[-0.12, -0.12, 0.405], [-0.05, -0.165, 0.42], [0.05, -0.165, 0.42], [0.12, -0.12, 0.405]], 0.012, 12, 6), 0xa84a6e)); }
    if (L.snout === 'beak') { H.push(...mirrorX((s) => part(sphere(1, 24, 18), b, { p: [s * 0.15, 0.02, 0.2], s: [0.21, 0.22, 0.2] }))); G.push(part(cone(0.075, 0.2, 14), 0xffa726, { p: [0, -0.08, 0.43], r: [2.3, 0, 0], s: [1, 1, 0.8] })); }
    // Ears and headgear shapes
    if (L.ears === 'round') { const r = d.id === 'pim' ? 0.095 : 0.14; H.push(...mirrorX((s) => part(sphere(r, 18, 14), f, { p: [s * 0.29 * hx, 0.29 * hy, -0.02], s: [1, 1, 0.55] })), ...mirrorX((s) => part(sphere(r * 0.62, 14, 10), b, { p: [s * 0.29 * hx, 0.29 * hy, 0.045], s: [1, 1, 0.45] }))); }
    if (L.ears === 'tufts') H.push(...mirrorX((s) => part(cone(0.09, 0.32, 12), dk, { p: [s * 0.25, 0.4, 0.02], r: [-0.15, 0, s * -0.5], s: [1, 1, 0.6] })));
    if (L.ears === 'lynx') H.push(...mirrorX((s) => part(cone(0.135, 0.32, 14), f, { p: [s * 0.25, 0.41, -0.02], r: [0, 0, s * -0.3], s: [1, 1, 0.5] })), ...mirrorX((s) => part(cone(0.085, 0.22, 12), b, { p: [s * 0.245, 0.4, 0.045], r: [0, 0, s * -0.3], s: [1, 1, 0.4] })), ...mirrorX((s) => part(cone(0.03, 0.17, 8), 0x33251c, { p: [s * 0.315, 0.6, -0.02], r: [0, 0, s * -0.3] })), ...mirrorX((s) => part(cone(0.11, 0.24, 10), b, { p: [s * 0.36, -0.2, 0.06], r: [Math.PI, 0, s * -0.7], s: [1, 1, 0.6] })));
    if (L.ears === 'horns') H.push(...mirrorX((s) => part(tube([[s * 0.15, 0.32, 0.02], [s * 0.24, 0.5, -0.1], [s * 0.36, 0.48, -0.3], [s * 0.42, 0.3, -0.34]], 0.062, 18, 10), 0xe9d9b8)), ...mirrorX((s) => part(sphere(1, 14, 10), f, { p: [s * 0.42, 0.06, -0.04], s: [0.17, 0.07, 0.09], r: [0, 0, s * -0.5] })), part(cone(0.07, 0.24, 10), b, { p: [0, -0.36, 0.4], r: [Math.PI, 0, 0] }), part(sphere(0.13, 14, 10), dk, { p: [0, 0.36, 0.12], s: [1.1, 0.7, 1] }));
    if (L.ears === 'gills') H.push(...mirrorX((s) => [0.55, 0.05, -0.45].map((a, k) => part(loft([{ z: 0, w: 0.045, h: 0.03 }, { z: 0.14, w: 0.075, h: 0.03 }, { z: 0.3, w: 0.05, h: 0.025, y: 0.02 }, { z: 0.38, w: 0.012, h: 0.012, y: 0.04 }]), k === 1 ? 0xff5fa2 : 0xff7fb4, { p: [s * 0.4, 0.05 + a * 0.2, -0.08], r: [-a * 0.9, s * (1.75), 0] }))).flat());
  }
  // Eyes: white, iris, pupil, highlight
  const eyes = new THREE.Group(), E = [];
  if (robot) { const em = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x4ff4ff).multiplyScalar(1.6) }); for (const s of [1, -1]) { const e = new THREE.Mesh(capsule(0.04, 0.07, 5, 12), em); e.position.set(s * 0.125, 0.02, 0.4); eyes.add(e); } eyes.userData.mat = em; }
  else {
    const iris = { pim: 0x3f7dd6, nori: 0x2f3c78, cinder: 0xe0a01f, tuff: 0x4a7f3a, quill: 0xffa726, bosco: 0x5a3a22, lumi: 0x2fb58a }[d.id] ?? 0x3f7dd6, ex = L.snout === 'wide' ? 0.22 : 0.15, big = L.snout === 'beak' ? 1.18 : L.snout === 'wide' ? 0.9 : 1, ez = { badger: 0.325, long: 0.315, wide: 0.325, beak: 0.36 }[L.snout] ?? 0.325;
    for (const s of [1, -1]) E.push(part(sphere(1, 20, 16), 0xffffff, { p: [s * ex, 0.07, ez], s: [0.088 * big, 0.115 * big, 0.06], r: [0, s * 0.3, 0] }), part(sphere(1, 18, 14), iris, { p: [s * (ex - 0.008), 0.064, ez + 0.036], s: [0.06 * big, 0.082 * big, 0.036], r: [0, s * 0.3, 0] }), part(sphere(1, 16, 12), 0x0c0a12, { p: [s * (ex - 0.01), 0.062, ez + 0.053], s: [0.038 * big, 0.056 * big, 0.026], r: [0, s * 0.3, 0] }), part(sphere(0.019 * big, 10, 8), 0xffffff, { p: [s * (ex - 0.01) + 0.018, 0.098, ez + 0.076] }));
    mesh(E, gloss, eyes); H.push(...mirrorX((s) => part(capsule(0.017, 0.1, 4, 8), dk, { p: [s * ex, 0.225 * (big > 1 ? 1.08 : 1), ez + 0.02], r: [0, 0, 1.57 + s * (d.id === 'cinder' || d.id === 'tuff' ? 0.32 : -0.14)] })));
  }
  head.add(eyes);
  // Gear
  if (L.gear === 'goggles') { G.push(...mirrorX((s) => part(torus(0.1, 0.028, 10, 22), 0x3a2f2a, { p: [s * 0.13, 0.31, 0.27], r: [-0.75, s * 0.2, 0] })), ...mirrorX((s) => part(sphere(0.095, 16, 10), 0x7fe0ff, { p: [s * 0.13, 0.305, 0.262], s: [1, 1, 0.35], r: [-0.75, s * 0.2, 0] }))); H.push(part(torus(0.402, 0.03, 8, 40), trim, { p: [0, 0.17, -0.02], r: [1.25, 0, 0], s: [hx, hz, 1] })); }
  if (L.gear === 'cap') { H.push(part(lathe([[0, 0.23], [0.16, 0.21], [0.31, 0.12], [0.395, -0.04], [0.38, -0.05]], 28), d.color, { p: [0, 0.21, -0.03], r: [-0.12, 0, 0], s: [hx, 1, hz] }), part(loft([{ z: 0, w: 0.28, h: 0.018 }, { z: 0.15, w: 0.27, h: 0.018 }, { z: 0.27, w: 0.16, h: 0.014, y: -0.02 }, { z: 0.31, w: 0.03, h: 0.01, y: -0.03 }]), trim, { p: [0, 0.23, 0.27], r: [0.08, 0, 0] }), part(sphere(0.035, 10, 8), trim, { p: [0, 0.45, -0.05] })); }
  if (L.gear === 'helmet') { G.push(part(new THREE.SphereGeometry(0.455, 30, 18, 0, 6.2832, 0, 1.42), d.color, { p: [0, 0.03, -0.045], s: [hx, 1.02, hz], r: [-0.2, 0, 0] }), part(box(0.12, 0.04, 0.6, 0.02), trim, { p: [0, 0.485, -0.12], r: [-0.12, 0, 0] })); H.push(part(torus(0.452, 0.026, 8, 40), trim, { p: [0, 0.1, -0.06], r: [1.37, 0, 0], s: [hx, hz, 1] })); }
  mesh(H, matte, head); if (G.length) mesh(G, gloss, head);
  head.position.y = 0.86; torso.add(head);

  // Scarf tails / robot cape tab: simple segmented cloth
  let scarf = null;
  if (L.gear === 'scarf') {
    mesh([part(torus(0.17, 0.06, 10, 24), trim, { p: [0, 0.52, 0], r: [1.57, 0, 0] })], cloth, torso);
    scarf = Array.from({ length: 6 }, (_, i) => { const m = new THREE.Mesh(box(0.15 - i * 0.008, 0.03, 0.17, 0.012), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xffffff : trim, roughness: 0.8 })); m.castShadow = castShadow; torso.add(m); return m; });
  }
  root.add(torso); torso.scale.setScalar(1.02);

  let blink = 1.5, wave = 0;
  const pose = (s, dt) => {
    const sp = Math.min(1, Math.abs(s.speed) / 34);
    torso.rotation.z = s.steer * -0.12 + (s.drift ?? 0) * -0.28; torso.rotation.x = 0.04 + sp * 0.07 - (s.pitch ?? 0) * 0.6;
    head.rotation.y = -s.steer * 0.42 - (s.drift ?? 0) * 0.35 + (s.look ?? 0); head.rotation.z = s.steer * -0.08; head.rotation.x = -sp * 0.06 + Math.sin(s.t * 2.1) * 0.015;
    head.position.y = 0.86 + Math.sin(s.t * 21) * 0.004 * sp;
    wave += ((s.win ? 1 : 0) - wave) * (1 - Math.exp(-7 * dt));
    arms.forEach((a, i) => { const q = i ? -1 : 1; a.rotation.set(-wave * (2.0 + Math.sin(s.t * 9 + i) * 0.3) + (s.hit ? -1.4 + Math.sin(s.t * 24 + i * 2) * 0.6 : 0) + s.steer * q * 0.16, 0, wave * q * 0.35); });
    blink -= dt; if (blink < -0.12) blink = 1.6 + Math.random() * 3.4; eyes.scale.y = blink < 0 ? 0.12 : s.hit ? 1.12 : 1; eyes.position.y = blink < 0 ? 0.06 : 0;
    if (scarf) { let x = 0.1, y = 0.52, z = -0.15; scarf.forEach((m, i) => { const w = Math.sin(s.t * (5 + sp * 9) - i * 0.9) * (0.05 + sp * 0.05) * (i + 1) * 0.4, drop = (1 - sp) * 0.75 + 0.1; m.position.set(x + w, y, z); m.rotation.set(-drop + w * 0.8, w * 1.6, 0); y -= Math.sin(drop) * 0.15; z -= Math.cos(drop) * 0.15; }); }
  };
  return { root, head, pose, materials: [matte, gloss, cloth, ...(scarf ? scarf.map((m) => m.material) : []), ...(eyes.userData.mat ? [eyes.userData.mat] : [])] };
}
