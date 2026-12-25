import * as THREE from 'three';
import { box, cyl, loft, merge, mirrorX, part, plate, sphere, torus, tube } from '../fx/GeoKit.js';
import { buildDriver } from './DriverModel.js';

/** Wheel layout per chassis: [halfTrack, y(radius), z, radius, width]. */
const LAYOUT = {
  pebble: { f: [0.72, 0.33, 0.8, 0.33, 0.3], r: [0.76, 0.38, -0.72, 0.38, 0.38], seat: [0, 0.4, -0.2], pipes: [[0.3, 0.52, -1.22], [-0.3, 0.52, -1.22]] },
  javelin: { f: [0.78, 0.31, 1.0, 0.31, 0.28], r: [0.8, 0.42, -0.8, 0.42, 0.46], seat: [0, 0.34, -0.12], pipes: [[0.16, 0.62, -1.3], [-0.16, 0.62, -1.3]] },
  ruckus: { f: [0.82, 0.44, 0.82, 0.44, 0.38], r: [0.86, 0.48, -0.76, 0.48, 0.46], seat: [0, 0.56, -0.18], pipes: [[0.5, 1.02, -1.0], [-0.5, 1.02, -1.0]] },
  manta: { f: [0.78, 0.32, 0.86, 0.32, 0.3], r: [0.84, 0.36, -0.78, 0.36, 0.4], seat: [0, 0.34, -0.2], pipes: [[0.42, 0.44, -1.24], [-0.42, 0.44, -1.24]] },
};
const DARK = 0x22252f, MID = 0x4a4f5e, STEEL = 0xc9ced8;

function wheelGeo(r, w, rim, accent, chunky) {
  const s = Math.min(0.09, w * 0.28), pts = [[r * 0.58, -w / 2], [r * 0.9, -w / 2], [r, -w / 2 + s], [r, w / 2 - s], [r * 0.9, w / 2], [r * 0.58, w / 2]].map((p) => new THREE.Vector2(...p));
  const tyre = [part(new THREE.LatheGeometry(pts, 30), 0x24262e)];
  const n = chunky ? 14 : 22;
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; for (const q of chunky ? [-1, 1] : [0]) tyre.push(part(box(chunky ? 0.09 : 0.045, chunky ? w * 0.46 : w * 0.7, chunky ? 0.1 : 0.05, 0.012, 1), 0x1a1c23, { p: [Math.cos(a) * (r + 0.002), q * w * 0.23, Math.sin(a) * (r + 0.002)], r: [0, -a + (q ? q * 0.0 : 0), chunky ? 0 : 0.0] })); }
  const hub = [part(cyl(r * 0.62, r * 0.62, w * 0.8, 26), MID), part(torus(r * 0.6, 0.026, 8, 28).rotateX(Math.PI / 2), accent, { p: [0, w / 2 - 0.005, 0] }), part(cyl(r * 0.54, r * 0.54, 0.03, 24), rim, { p: [0, w * 0.41, 0] }), part(cyl(r * 0.16, r * 0.2, 0.09, 14), accent, { p: [0, w * 0.45, 0] })];
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; hub.push(part(cyl(r * 0.13, r * 0.13, 0.035, 12), 0x30343f, { p: [Math.cos(a) * r * 0.36, w * 0.418, Math.sin(a) * r * 0.36] })); }
  const rot = (g) => g.rotateZ(-Math.PI / 2); // axle along +X, hub cap outward
  return [rot(merge(tyre)), rot(merge(hub))];
}

const BODY = {
  pebble(c, a) {
    return {
      paint: [
        part(loft([{ z: -1.06, w: 0.3, h: 0.1, y: 0.42 }, { z: -0.92, w: 0.5, h: 0.2, y: 0.44 }, { z: -0.4, w: 0.56, h: 0.2, y: 0.36 }, { z: 0.3, w: 0.52, h: 0.17, y: 0.34 }, { z: 0.8, w: 0.44, h: 0.2, y: 0.38 }, { z: 1.2, w: 0.34, h: 0.15, y: 0.36 }, { z: 1.36, w: 0.14, h: 0.06, y: 0.34 }]), c),
        part(loft([{ z: 0.32, w: 0.3, h: 0.1, y: 0.56 }, { z: 0.62, w: 0.36, h: 0.18, y: 0.55 }, { z: 1.0, w: 0.29, h: 0.13, y: 0.49 }, { z: 1.26, w: 0.12, h: 0.05, y: 0.42 }]), c),
        ...mirrorX((s) => part(loft([{ z: -0.5, w: 0.08, h: 0.08, y: 0.4 }, { z: -0.3, w: 0.19, h: 0.19, y: 0.41 }, { z: 0.15, w: 0.2, h: 0.19, y: 0.4 }, { z: 0.42, w: 0.1, h: 0.09, y: 0.38 }]), a, { p: [s * 0.62, 0, 0] })),
        ...mirrorX((s) => part(loft([{ z: -0.34, w: 0.02, h: 0.03, y: 0 }, { z: -0.15, w: 0.19, h: 0.07, y: 0.05 }, { z: 0.12, w: 0.2, h: 0.08, y: 0.06 }, { z: 0.36, w: 0.05, h: 0.03, y: -0.04 }]), c, { p: [s * 0.7, 0.7, 0.8] })),
        ...mirrorX((s) => part(loft([{ z: -0.42, w: 0.02, h: 0.03, y: 0 }, { z: -0.2, w: 0.23, h: 0.08, y: 0.05 }, { z: 0.15, w: 0.24, h: 0.09, y: 0.06 }, { z: 0.42, w: 0.05, h: 0.03, y: -0.04 }]), c, { p: [s * 0.74, 0.8, -0.72] })),
        part(plate([[-0.62, 0], [0.62, 0], [0.55, 0.13], [-0.55, 0.13]], 0.26, 0.03), a, { p: [0, 1.06, -1.06], r: [-0.3, 0, 0] }),
      ],
      dark: [part(torus(0.33, 0.075, 10, 26), DARK, { p: [0, 0.57, -0.14], r: [Math.PI / 2, 0, 0], s: [1.12, 1.2, 1] }), part(tube([[-0.5, 0.3, 1.28], [-0.3, 0.32, 1.46], [0.3, 0.32, 1.46], [0.5, 0.3, 1.28]], 0.065, 16, 8), DARK), ...mirrorX((s) => part(cyl(0.03, 0.03, 0.36, 8), DARK, { p: [s * 0.4, 0.9, -1.02], r: [-0.2, 0, 0] }))],
      metal: [part(box(0.62, 0.3, 0.34, 0.06), MID, { p: [0, 0.6, -0.98] }), ...[-0.18, 0, 0.18].map((x) => part(cyl(0.065, 0.065, 0.2, 12), STEEL, { p: [x, 0.8, -0.98] })), ...mirrorX((s) => part(cyl(0.075, 0.09, 0.42, 14), STEEL, { p: [s * 0.3, 0.52, -1.14], r: [1.45, 0, 0] })), part(tube([[-0.62, 0.36, 0.5], [-0.7, 0.36, 0], [-0.62, 0.36, -0.55]], 0.03, 10, 6), STEEL, { p: [-0.18, -0.1, 0] }), part(tube([[0.62, 0.36, 0.5], [0.7, 0.36, 0], [0.62, 0.36, -0.55]], 0.03, 10, 6), STEEL, { p: [0.18, -0.1, 0] })],
      glow: [...mirrorX((s) => part(sphere(0.085, 14, 10), 0xfff4c4, { p: [s * 0.27, 0.52, 1.14], s: [1, 1, 0.6] }))],
      tail: [...mirrorX((s) => part(sphere(0.06, 12, 8), 0xff2a3c, { p: [s * 0.44, 0.52, -1.02], s: [1.2, 1, 0.5] }))],
      number: [0, 0.66, 0.92, 0.42, -0.98],
    };
  },
  javelin(c, a) {
    return {
      paint: [
        part(loft([{ z: -1.2, w: 0.1, h: 0.08, y: 0.62 }, { z: -0.95, w: 0.28, h: 0.24, y: 0.56 }, { z: -0.5, w: 0.44, h: 0.24, y: 0.4 }, { z: 0.1, w: 0.42, h: 0.18, y: 0.34 }, { z: 0.6, w: 0.3, h: 0.19, y: 0.38 }, { z: 1.15, w: 0.17, h: 0.12, y: 0.35 }, { z: 1.62, w: 0.09, h: 0.055, y: 0.29 }, { z: 1.72, w: 0.03, h: 0.02, y: 0.28 }]), c),
        ...mirrorX((s) => part(loft([{ z: -0.75, w: 0.06, h: 0.07, y: 0.4 }, { z: -0.45, w: 0.17, h: 0.16, y: 0.38 }, { z: 0.1, w: 0.19, h: 0.17, y: 0.37 }, { z: 0.34, w: 0.17, h: 0.16, y: 0.38, p: 4 }], { sub: 6 }), c, { p: [s * 0.56, 0, 0] })),
        part(plate([[-0.86, 0], [0.86, 0], [0.8, 0.34], [0.2, 0.42], [-0.2, 0.42], [-0.8, 0.34]], 0.05, 0.015), a, { p: [0, 0.2, 1.28], r: [Math.PI / 2 - 0.08, 0, 0] }),
        part(plate([[-0.72, 0], [0.72, 0], [0.72, 0.3], [-0.72, 0.3]], 0.05, 0.015), a, { p: [0, 1.2, -1.32], r: [Math.PI / 2 - 0.22, 0, 0] }),
        ...mirrorX((s) => part(plate([[-0.18, -0.2], [0.24, -0.2], [0.3, 0.16], [-0.1, 0.16]], 0.04, 0.01), c, { p: [s * 0.74, 1.14, -1.2], r: [0, Math.PI / 2, 0] })),
        ...mirrorX((s) => part(plate([[-0.14, -0.1], [0.26, -0.1], [0.2, 0.18], [-0.14, 0.18]], 0.03, 0.01), c, { p: [s * 0.86, 0.3, 1.42], r: [0, -Math.PI / 2, 0] })),
      ],
      dark: [part(torus(0.3, 0.06, 10, 26), DARK, { p: [0, 0.56, -0.08], r: [Math.PI / 2 + 0.05, 0, 0], s: [1, 1.35, 1] }), ...mirrorX((s) => part(box(0.03, 0.52, 0.16, 0.012), DARK, { p: [s * 0.24, 0.94, -1.14], r: [-0.18, 0, 0] })), ...mirrorX((s) => part(box(0.29, 0.25, 0.04, 0.03), 0x14161d, { p: [s * 0.56, 0.38, 0.345] }))],
      metal: [part(box(0.36, 0.26, 0.42, 0.06), MID, { p: [0, 0.5, -1.06] }), ...mirrorX((s) => part(cyl(0.07, 0.085, 0.5, 14), STEEL, { p: [s * 0.16, 0.62, -1.16], r: [1.5, 0, 0] })), ...mirrorX((s) => part(cyl(0.022, 0.022, 0.62, 8), STEEL, { p: [s * 0.5, 0.36, 0.94], r: [0, 0.35 * s, Math.PI / 2] })), ...mirrorX((s) => part(cyl(0.022, 0.022, 0.62, 8), STEEL, { p: [s * 0.5, 0.3, 1.08], r: [0, -0.3 * s, Math.PI / 2] }))],
      glow: [...mirrorX((s) => part(box(0.14, 0.05, 0.04, 0.02), 0xdff6ff, { p: [s * 0.12, 0.42, 1.2], r: [0.3, 0, 0] }))],
      tail: [part(box(0.5, 0.06, 0.05, 0.02), 0xff2a3c, { p: [0, 1.18, -1.36] })],
      number: [0, 0.545, 0.78, 0.3, -1.36],
    };
  },
  ruckus(c, a) {
    const bar = (pts, r = 0.05) => part(tube(pts, r, 14, 9), a);
    return {
      paint: [
        part(loft([{ z: -1.0, w: 0.4, h: 0.18, y: 0.58, p: 4 }, { z: -0.6, w: 0.52, h: 0.22, y: 0.54, p: 4 }, { z: 0.3, w: 0.5, h: 0.2, y: 0.52, p: 4 }, { z: 0.72, w: 0.44, h: 0.26, y: 0.6, p: 3.4 }, { z: 1.18, w: 0.4, h: 0.2, y: 0.6, p: 3.4 }, { z: 1.26, w: 0.32, h: 0.14, y: 0.6, p: 3.4 }]), c),
        ...mirrorX((s) => part(loft([{ z: -0.5, w: 0.05, h: 0.03, y: -0.12 }, { z: -0.3, w: 0.24, h: 0.05, y: 0.06, p: 4 }, { z: 0.25, w: 0.24, h: 0.05, y: 0.08, p: 4 }, { z: 0.5, w: 0.05, h: 0.03, y: -0.1 }]), c, { p: [s * 0.8, 1.0, 0.82] })),
        ...mirrorX((s) => part(loft([{ z: -0.54, w: 0.05, h: 0.03, y: -0.12 }, { z: -0.3, w: 0.27, h: 0.05, y: 0.06, p: 4 }, { z: 0.28, w: 0.27, h: 0.05, y: 0.08, p: 4 }, { z: 0.54, w: 0.05, h: 0.03, y: -0.1 }]), c, { p: [s * 0.84, 1.06, -0.76] })),
        bar([[-0.52, 0.6, 0.42], [-0.54, 1.3, 0.1], [-0.5, 1.95, -0.32], [0, 2.02, -0.36], [0.5, 1.95, -0.32], [0.54, 1.3, 0.1], [0.52, 0.6, 0.42]]), bar([[-0.52, 0.66, -0.96], [-0.5, 1.4, -0.72], [-0.49, 1.92, -0.36]]), bar([[0.52, 0.66, -0.96], [0.5, 1.4, -0.72], [0.49, 1.92, -0.36]]), bar([[-0.51, 1.3, -0.76], [0.51, 1.3, -0.76]]),
        bar([[-0.36, 0.42, 1.3], [-0.34, 0.8, 1.44], [0.34, 0.8, 1.44], [0.36, 0.42, 1.3]], 0.055),
      ],
      dark: [part(box(1.2, 0.12, 0.6, 0.05), DARK, { p: [0, 0.36, 0] }), part(box(0.6, 0.2, 0.06, 0.04), 0x15171e, { p: [0, 0.62, 1.25] }), ...[-0.18, -0.06, 0.06, 0.18].map((x) => part(box(0.03, 0.2, 0.04, 0.01), a, { p: [x, 0.62, 1.28] })), part(torus(0.4, 0.13, 10, 24), 0x24262e, { p: [0, 0.98, -1.1], r: [0.1, 0, 0] }), part(cyl(0.2, 0.2, 0.12, 16), STEEL, { p: [0, 0.98, -1.12], r: [1.67, 0, 0] })],
      metal: [...mirrorX((s) => part(cyl(0.085, 0.085, 0.9, 14), STEEL, { p: [s * 0.5, 0.86, -0.92], r: [0.45, 0, 0] })), part(box(0.7, 0.3, 0.3, 0.05), MID, { p: [0, 0.62, -0.92] }), ...mirrorX((s) => part(cyl(0.035, 0.035, 0.5, 10), STEEL, { p: [s * 0.52, 0.74, 0.74], r: [0, 0, s * 0.7] })), ...mirrorX((s) => part(cyl(0.05, 0.05, 0.34, 10), 0xffc31f, { p: [s * 0.5, 0.72, 0.74], r: [0, 0, s * 0.7] }))],
      glow: [...mirrorX((s) => part(cyl(0.12, 0.12, 0.08, 18), 0xfff4c4, { p: [s * 0.28, 0.86, 1.16], r: [1.57, 0, 0] })), ...[-0.3, -0.1, 0.1, 0.3].map((x) => part(cyl(0.075, 0.075, 0.07, 14), 0xfff4c4, { p: [x, 2.08, -0.28], r: [1.57, 0, 0] }))],
      tail: [...mirrorX((s) => part(box(0.12, 0.1, 0.05, 0.02), 0xff2a3c, { p: [s * 0.38, 0.62, -1.02] }))],
      number: [0, 0.86, 0.92, 0.42, -9],
    };
  },
  manta(c, a) {
    return {
      paint: [
        part(loft([{ z: -1.12, w: 0.34, h: 0.08, y: 0.44 }, { z: -0.8, w: 0.6, h: 0.18, y: 0.42 }, { z: -0.2, w: 0.58, h: 0.16, y: 0.34 }, { z: 0.5, w: 0.62, h: 0.14, y: 0.34 }, { z: 1.0, w: 0.62, h: 0.13, y: 0.34 }, { z: 1.34, w: 0.34, h: 0.07, y: 0.3 }, { z: 1.44, w: 0.1, h: 0.03, y: 0.29 }], { ring: 32 }), c),
        ...mirrorX((s) => part(loft([{ z: -1.0, w: 0.02, h: 0.02, y: 0.3, x: s * 0.06 }, { z: -0.5, w: 0.2, h: 0.055, y: 0.1, x: s * 0.02 }, { z: 0.3, w: 0.26, h: 0.07, y: 0.02 }, { z: 0.9, w: 0.2, h: 0.055, y: 0, x: s * -0.02 }, { z: 1.25, w: 0.04, h: 0.02, y: -0.04, x: s * -0.14 }]), c, { p: [s * 0.8, 0.72, 0], r: [0, 0, s * -0.12] })),
        part(loft([{ z: 0.34, w: 0.26, h: 0.07, y: 0.52 }, { z: 0.6, w: 0.32, h: 0.13, y: 0.48 }, { z: 1.1, w: 0.22, h: 0.07, y: 0.42 }, { z: 1.3, w: 0.05, h: 0.02, y: 0.36 }]), a),
        ...mirrorX((s) => part(plate([[-0.34, 0], [0.2, 0], [-0.22, 0.52], [-0.42, 0.56]], 0.05, 0.018), a, { p: [s * 0.52, 0.6, -0.94], r: [0, -Math.PI / 2, s * -0.32] })),
        part(loft([{ z: -1.55, w: 0.015, h: 0.015, y: 0.62 }, { z: -1.3, w: 0.03, h: 0.03, y: 0.54 }, { z: -1.0, w: 0.09, h: 0.07, y: 0.46 }]), c),
      ],
      dark: [part(torus(0.31, 0.06, 10, 26), DARK, { p: [0, 0.52, -0.16], r: [Math.PI / 2, 0, 0], s: [1.1, 1.25, 1] }), ...mirrorX((s) => part(box(0.2, 0.05, 0.34, 0.02), 0x14161d, { p: [s * 0.4, 0.5, 0.72], r: [0.12, 0, 0] }))],
      metal: [part(box(0.6, 0.2, 0.3, 0.06), MID, { p: [0, 0.56, -0.86] }), ...mirrorX((s) => part(cyl(0.12, 0.15, 0.34, 20), STEEL, { p: [s * 0.42, 0.44, -1.14], r: [1.57, 0, 0] })), ...mirrorX((s) => part(cyl(0.095, 0.095, 0.36, 18), 0x14161d, { p: [s * 0.42, 0.44, -1.145], r: [1.57, 0, 0] }))],
      glow: [...mirrorX((s) => part(box(0.26, 0.04, 0.05, 0.018), 0x9ff4ff, { p: [s * 0.36, 0.4, 1.2], r: [0.1, s * 0.4, s * -0.12] })), ...mirrorX((s) => part(box(0.03, 0.03, 0.9, 0.012), 0x9ff4ff, { p: [s * 0.98, 0.7, 0.2], r: [0, 0, 0] }))],
      tail: [...mirrorX((s) => part(box(0.3, 0.04, 0.05, 0.018), 0xff2a3c, { p: [s * 0.24, 0.58, -1.05] }))],
      number: [0, 0.585, 0.84, 0.34, -9],
    };
  },
};

const shared = {};
const sharedMats = () => (shared.m ??= {
  dark: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }), metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.85 }),
  tyre: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), hub: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.45 }),
  glow: new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xfff2cc, emissiveIntensity: 1.1, roughness: 0.3 }),
});

const numberTex = new Map();
function plateMat(n, color) {
  const k = n + '/' + color; if (numberTex.has(k)) return numberTex.get(k);
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill(); x.lineWidth = 7; x.strokeStyle = '#1f2747'; x.stroke();
  x.fillStyle = '#1f2747'; x.font = '78px "Dela Gothic One", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n, 64, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }); numberTex.set(k, m); return m;
}

/**
 * Complete kart + driver. Hierarchy:
 * root (ground contact) > body (suspension) > chassis meshes, steering wheel, driver
 *                       > wheels[4] (steer + spin + travel)
 */
export class KartModel {
  constructor(driver, kart, { number = 7, castShadow = true } = {}) {
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    const M = sharedMats(), L = LAYOUT[kart.id], design = BODY[kart.id](driver.color, driver.accent);
    this.paint = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.08, clearcoat: 1, clearcoatRoughness: 0.08 });
    this.tail = new THREE.MeshStandardMaterial({ color: 0xff2a3c, emissive: 0xff1428, emissiveIntensity: 0.6, roughness: 0.3 });
    this.owned = [this.paint, this.tail];
    const add = (parts, mat, parent = this.body) => { const m = new THREE.Mesh(merge(parts), mat); m.castShadow = castShadow; m.receiveShadow = true; parent.add(m); return m; };
    add(design.paint, this.paint); add(design.dark, M.dark); add(design.metal, M.metal); add(design.glow, M.glow); add(design.tail, this.tail);

    // Seat
    const [sx, sy, sz] = L.seat;
    add([part(box(0.62, 0.14, 0.5, 0.06), DARK, { p: [sx, sy + 0.06, sz] }), part(loft([{ z: -0.07, w: 0.3, h: 0.36, p: 3 }, { z: 0, w: 0.33, h: 0.4, p: 3 }, { z: 0.08, w: 0.26, h: 0.34, p: 3 }]), DARK, { p: [sx, sy + 0.42, sz - 0.34], r: [-0.18, 0, 0] })], M.dark);
    // Steering wheel
    this.steering = new THREE.Group(); this.steering.position.set(0, sy + 0.5, sz + 0.55); this.steering.rotation.x = 0.75;
    add([part(torus(0.16, 0.026, 8, 24), 0x1a1c23), part(box(0.28, 0.04, 0.02, 0.01), STEEL), part(cyl(0.04, 0.04, 0.05, 12), driver.accent, { r: [1.57, 0, 0] }), part(cyl(0.022, 0.022, 0.42, 8), MID, { p: [0, 0, 0.2], r: [1.57, 0, 0] })], M.dark, this.steering);
    this.body.add(this.steering);
    // Number roundel
    const [nx, ny, nz, ns] = design.number;
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(ns, ns), plateMat(number, driver.id)); pl.position.set(nx, ny + 0.07, nz); pl.rotation.x = -1.33; this.body.add(pl);

    // Wheels: 0 FL, 1 FR, 2 RL, 3 RR  (left = +X)
    this.wheels = [];
    for (const [key, front] of [['f', true], ['r', false]]) {
      const [hx, hy, hz, r, w] = L[key], [tg, hg] = wheelGeo(r, w, driver.color, driver.accent, kart.id === 'ruckus');
      for (const s of [1, -1]) {
        const steer = new THREE.Group(), spin = new THREE.Group(); steer.position.set(s * hx, hy, hz); steer.add(spin);
        for (const [g, m] of [[tg, M.tyre], [hg, M.hub]]) { const q = new THREE.Mesh(g, m); q.castShadow = castShadow; q.receiveShadow = true; if (s < 0) q.rotation.y = Math.PI; spin.add(q); }
        this.root.add(steer); this.wheels.push({ steer, spin, r, y: hy, front, travel: 0 });
      }
    }
    this.pipes = L.pipes.map((p) => new THREE.Vector3(...p));
    this.rearWheels = [new THREE.Vector3(L.r[0], 0.06, L.r[2] - 0.12), new THREE.Vector3(-L.r[0], 0.06, L.r[2] - 0.12)];
    this.driver = buildDriver(driver, { castShadow }); this.driver.root.position.set(sx, sy + 0.14, sz - 0.04); this.body.add(this.driver.root);
    this.owned.push(...this.driver.materials);
    this.t = Math.random() * 10; this.steerA = 0; this.lean = 0; this.blink = 2;
  }

  /** @param st {steer, speed, drift, hit, win, susp[4], pitch, roll, brake, look} */
  pose(st, dt) {
    this.t += dt;
    const k = 1 - Math.exp(-14 * dt);
    this.steerA += (st.steer - this.steerA) * k;
    this.wheels.forEach((w, i) => {
      w.spin.rotation.x += (st.speed * dt) / w.r;
      const steer = w.front ? -this.steerA * 0.48 + (st.drift ?? 0) * 0.9 : 0;
      w.steer.rotation.y = steer;
      w.travel += ((st.susp?.[i] ?? 0) - w.travel) * (1 - Math.exp(-28 * dt)); w.steer.position.y = w.y + w.travel;
    });
    this.steering.rotation.z = this.steerA * 1.5;
    const idle = Math.sin(this.t * 38) * 0.004 * (Math.abs(st.speed) < 2 ? 1 : 0.35);
    this.body.position.y = (st.heave ?? 0) + idle; this.body.rotation.set(st.pitch ?? 0, 0, st.roll ?? 0);
    this.tail.emissiveIntensity = st.brake ? 3 : 0.7;
    this.driver.pose({ ...st, steer: this.steerA, t: this.t }, dt);
  }
  setGhost(color = 0x8fe9ff, opacity = 0.3) {
    const m = new THREE.MeshStandardMaterial({ color, transparent: true, opacity, depthWrite: false, emissive: color, emissiveIntensity: 0.35, roughness: 0.4 });
    this.owned.push(m); this.root.traverse((o) => { if (o.isMesh) { o.material = m; o.castShadow = false; o.receiveShadow = false; } });
  }
  dispose() { this.root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); this.owned.forEach((m) => m.dispose()); }
}
