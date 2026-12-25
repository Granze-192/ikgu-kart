import * as THREE from 'three';
import { Noise2D, Rng, clamp, lerp, mod } from '../core/MathUtils.js';

/** All textures are painted at runtime and cached for the session. */
const cache = new Map();
const memo = (key, fn) => { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); };
let anisotropy = 8;
export const setAnisotropy = (v) => { anisotropy = v; };

export const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
export function texOf(c, { srgb = true, repeat = true, mip = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisotropy;
  if (!mip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  return t;
}

/** Tileable fbm in 0..1. */
export function tileNoise(size, freq, oct = 5, seed = 1, gain = 0.5) {
  return memo(`n${size},${freq},${oct},${seed},${gain}`, () => {
    const n = new Noise2D(seed), out = new Float32Array(size * size);
    let lo = 9, hi = -9;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let a = 0.5, s = 0, f = freq;
      for (let o = 0; o < oct; o++) {
        const u = (x / size) * f, v = (y / size) * f, xi = Math.floor(u), yi = Math.floor(v), fx = u - xi, fy = v - yi;
        const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
        const h = (i, j) => n.hash(mod(i, f) + o * 37, mod(j, f) + o * 91);
        s += a * lerp(lerp(h(xi, yi), h(xi + 1, yi), sx), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), sx), sy);
        a *= gain; f *= 2;
      }
      out[y * size + x] = s; lo = Math.min(lo, s); hi = Math.max(hi, s);
    }
    for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
    return out;
  });
}

export function normalMap(height, size, strength = 2) {
  const [c, x] = canvas(size), img = x.createImageData(size, size), d = img.data;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const l = height[j * size + mod(i - 1, size)], r = height[j * size + mod(i + 1, size)];
    const u = height[mod(j - 1, size) * size + i], b = height[mod(j + 1, size) * size + i];
    let nx = (l - r) * strength, ny = (b - u) * strength; const l2 = 1 / Math.hypot(nx, ny, 1);
    const k = (j * size + i) * 4;
    d[k] = (nx * l2 * 0.5 + 0.5) * 255; d[k + 1] = (ny * l2 * 0.5 + 0.5) * 255; d[k + 2] = (l2 * 0.5 + 0.5) * 255; d[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return texOf(c, { srgb: false });
}

const rgb = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b].map((v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255); };

/** Noise-ramped ground: stops = [[0,hex],[1,hex]...]. */
export function groundTex(key, stops, { size = 512, freq = 6, oct = 6, seed = 3, speck = 0.08, bump = 2.2, gain = 0.55 } = {}) {
  return memo('g' + key, () => {
    const n = tileNoise(size, freq, oct, seed, gain), fine = tileNoise(size, 64, 3, seed + 5);
    const [c, x] = canvas(size), img = x.createImageData(size, size), d = img.data;
    const S = stops.map(([p, h]) => [p, rgb(h)]);
    const hgt = new Float32Array(size * size);
    for (let i = 0; i < size * size; i++) {
      const v = clamp(n[i] * 0.8 + fine[i] * 0.2, 0, 1); hgt[i] = v * 0.6 + fine[i] * 0.4;
      let k = 0; while (k < S.length - 2 && v > S[k + 1][0]) k++;
      const t = clamp((v - S[k][0]) / (S[k + 1][0] - S[k][0]), 0, 1), sp = 1 + (fine[i] - 0.5) * speck * 2;
      for (let q = 0; q < 3; q++) d[i * 4 + q] = lerp(S[k][1][q], S[k + 1][1][q], t) * sp;
      d[i * 4 + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    return { map: texOf(c), normalMap: normalMap(hgt, size, bump) };
  });
}

/** Road surface with painted lines. Covers full road width in U and 16 m in V. */
export function roadTex(style) {
  return memo('r' + style, () => {
    const S = 1024, P = {
      coast: { a: '#565a66', b: '#6c7080', line: '#fff7e6', mid: '#ffd23f', seed: 5 },
      city: { a: '#23263a', b: '#30344c', line: '#39e6ff', mid: '#ff4fc3', seed: 6 },
      forest: { a: '#7a5c42', b: '#9a7856', line: null, mid: null, seed: 7 },
      volcano: { a: '#3a3338', b: '#4d444a', line: '#ffb347', mid: '#ffb347', seed: 8 },
    }[style];
    const [c, x] = canvas(S);
    const n = tileNoise(512, 5, 6, P.seed), f = tileNoise(512, 96, 2, P.seed + 20);
    const A = rgb(P.a), B = rgb(P.b), img = x.createImageData(S, S), d = img.data, hgt = new Float32Array(S * S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const k = j * S + i, q = ((j >> 1) & 511) * 512 + ((i >> 1) & 511), q2 = (j & 511) * 512 + (i & 511);
      const u = i / S;
      // tyre-polished racing line and dusty edges
      const worn = Math.exp(-(((u - 0.32) / 0.1) ** 2)) + Math.exp(-(((u - 0.68) / 0.1) ** 2));
      let v = n[q] * 0.7 + 0.15; const sp = 0.9 + f[q2] * 0.2;
      if (style === 'forest') v = v * 0.7 + worn * 0.3; else v -= worn * 0.18;
      for (let z = 0; z < 3; z++) d[k * 4 + z] = lerp(A[z], B[z], clamp(v, 0, 1)) * sp;
      d[k * 4 + 3] = 255; hgt[k] = f[q2] * 0.55 + n[q] * 0.45;
    }
    x.putImageData(img, 0, 0);
    const rough = canvas(256); rough[1].fillStyle = style === 'city' ? 'rgb(0,95,0)' : 'rgb(0,215,0)'; rough[1].fillRect(0, 0, 256, 256);
    if (P.line) {
      x.fillStyle = P.line; x.globalAlpha = 0.92;
      x.fillRect(S * 0.022, 0, S * 0.017, S); x.fillRect(S * 0.961, 0, S * 0.017, S);
      x.fillStyle = P.mid; x.fillRect(S * 0.4935, S * 0.06, S * 0.013, S * 0.38); x.fillRect(S * 0.4935, S * 0.56, S * 0.013, S * 0.38);
      x.globalAlpha = 1;
      // chip the paint a little
      const im = x.getImageData(0, 0, S, S), e = im.data;
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
        const u = i / S; if (!((u > 0.02 && u < 0.04) || (u > 0.96 && u < 0.98) || (u > 0.49 && u < 0.51))) continue;
        const w = f[(j & 511) * 512 + (i & 511)]; if (w > 0.72) { const k = (j * S + i) * 4; for (let z = 0; z < 3; z++) e[k + z] = lerp(e[k + z], d[k + z], 0.7); }
      }
      x.putImageData(im, 0, 0);
    }
    const out = { map: texOf(c), normalMap: normalMap(hgt, S, style === 'forest' ? 3 : 1.5) };
    if (style === 'city') {
      const [g, gx] = canvas(S, 256); gx.fillStyle = '#000'; gx.fillRect(0, 0, S, 256);
      gx.fillStyle = P.line; gx.fillRect(S * 0.022, 0, S * 0.017, 256); gx.fillRect(S * 0.961, 0, S * 0.017, 256);
      gx.fillStyle = P.mid; gx.fillRect(S * 0.4935, 15, S * 0.013, 97); gx.fillRect(S * 0.4935, 143, S * 0.013, 97);
      out.emissiveMap = texOf(g);
    }
    return out;
  });
}

export const woodTex = () => memo('wood', () => {
  const S = 512, [c, x] = canvas(S), r = new Rng(4), h = new Float32Array(S * S);
  const n = tileNoise(S, 8, 5, 77);
  const im = x.createImageData(S, S), d = im.data, planks = 8, A = rgb('#6d4526'), B = rgb('#b98552');
  const tone = Array.from({ length: planks }, () => r.range(-0.2, 0.2));
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const p = Math.floor((j / S) * planks), f = ((j / S) * planks) % 1, edge = f < 0.05 || f > 0.96;
    const grain = n[(((j * 1) & 511) * S) + ((i >> 3) + p * 77 & 511)];
    const v = clamp(0.35 + tone[p] + (grain - 0.5) * 0.9 + Math.sin(grain * 40) * 0.07, 0, 1), k = j * S + i;
    const nail = (Math.abs(i - 40) < 5 || Math.abs(i - S + 40) < 5) && Math.abs(f - 0.5) < 0.06;
    for (let z = 0; z < 3; z++) d[k * 4 + z] = edge ? 28 : nail ? 60 : lerp(A[z], B[z], v);
    d[k * 4 + 3] = 255; h[k] = edge ? 0 : 0.7 + grain * 0.3;
  }
  x.putImageData(im, 0, 0);
  return { map: texOf(c), normalMap: normalMap(h, S, 2.5) };
});

export const stripesTex = (a, b, n = 2) => memo(`s${a}${b}${n}`, () => {
  const [c, x] = canvas(256, 64);
  for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? b : a; x.fillRect((i * 256) / n, 0, 256 / n + 1, 64); }
  return texOf(c);
});
export const checkerTex = (n = 8, a = '#fff', b = '#1b1e2e') => memo(`c${n}${a}${b}`, () => {
  const [c, x] = canvas(256);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = (i + j) % 2 ? a : b; x.fillRect((i * 256) / n, (j * 256) / n, 256 / n, 256 / n); }
  return texOf(c);
});
export const chevronTex = (bg, fg) => memo(`v${bg}${fg}`, () => {
  const [c, x] = canvas(512, 128); x.fillStyle = bg; x.fillRect(0, 0, 512, 128); x.fillStyle = fg;
  for (let i = 0; i < 4; i++) { const o = i * 128 + 18; x.beginPath(); x.moveTo(o, 14); x.lineTo(o + 44, 14); x.lineTo(o + 92, 64); x.lineTo(o + 44, 114); x.lineTo(o, 114); x.lineTo(o + 48, 64); x.fill(); }
  return texOf(c);
});

/** Single forward-pointing arrow that tiles along the driving direction. */
export const arrowTex = (bg, fg) => memo(`a${bg}${fg}`, () => {
  const [c, x] = canvas(256); x.fillStyle = bg; x.fillRect(0, 0, 256, 256); x.fillStyle = fg;
  x.beginPath(); x.moveTo(24, 196); x.lineTo(128, 92); x.lineTo(232, 196); x.lineTo(232, 128); x.lineTo(128, 24); x.lineTo(24, 128); x.fill();
  x.globalAlpha = 0.35; x.fillRect(0, 0, 10, 256); x.fillRect(246, 0, 10, 256);
  return texOf(c);
});

// ---- Foliage cards --------------------------------------------------------
const alphaTex = (c) => { const t = texOf(c, { repeat: false }); return t; };
/** Bleed colour into transparent pixels so mipmaps do not show dark halos. */
function bleed(c, x, hex) {
  const [b, y] = canvas(c.width, c.height); y.fillStyle = hex; y.fillRect(0, 0, b.width, b.height); y.drawImage(c, 0, 0);
  const src = x.getImageData(0, 0, c.width, c.height), base = y.getImageData(0, 0, c.width, c.height);
  for (let i = 3; i < src.data.length; i += 4) base.data[i] = Math.max(src.data[i], 2);
  x.putImageData(base, 0, 0);
}
export const leafTex = (key, colors, { count = 70, len = 60, wid = 22, size = 512 } = {}) => memo('l' + key, () => {
  const [c, x] = canvas(size), r = new Rng(9);
  for (let i = 0; i < count; i++) {
    const a = r.next() * 6.28, d = Math.sqrt(r.next()) * size * 0.36, px = size / 2 + Math.cos(a) * d, py = size / 2 + Math.sin(a) * d;
    x.save(); x.translate(px, py); x.rotate(a + r.range(-0.8, 0.8) + 1.57); const l = len * r.range(0.7, 1.25), w = wid * r.range(0.7, 1.2);
    const g = x.createLinearGradient(0, 0, 0, -l); g.addColorStop(0, colors[0]); g.addColorStop(1, r.pick(colors.slice(1))); x.fillStyle = g;
    x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(w, -l * 0.45, 0, -l); x.quadraticCurveTo(-w, -l * 0.45, 0, 0); x.fill();
    x.strokeStyle = 'rgba(255,255,200,.18)'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -l * 0.9); x.stroke(); x.restore();
  }
  bleed(c, x, colors[1]); return alphaTex(c);
});
export const palmTex = () => memo('palm', () => {
  const [c, x] = canvas(256, 512), r = new Rng(3);
  for (let i = 0; i < 46; i++) {
    const t = i / 46, y = 506 - t * 490, l = 118 * Math.sin(Math.PI * (0.12 + t * 0.86)) ** 0.7;
    for (const s of [-1, 1]) {
      const g = x.createLinearGradient(128, y, 128 + s * l, y); g.addColorStop(0, '#2e7d32'); g.addColorStop(1, r.pick(['#7cc243', '#5fae35', '#93cf4f']));
      x.fillStyle = g; x.beginPath(); x.moveTo(128, y + 6); x.quadraticCurveTo(128 + s * l * 0.6, y - 14, 128 + s * l, y - 34 + r.range(-6, 6)); x.quadraticCurveTo(128 + s * l * 0.5, y - 2, 128, y - 5); x.fill();
    }
  }
  x.fillStyle = '#a3a84b'; x.beginPath(); x.moveTo(121, 512); x.lineTo(135, 512); x.lineTo(129, 10); x.lineTo(127, 10); x.fill();
  bleed(c, x, '#4e9a34'); return alphaTex(c);
});
export const needleTex = (cols = ['#1d4f3a', '#2f7a55', '#3f9068']) => memo('needle' + cols[0], () => {
  const [c, x] = canvas(256, 512), r = new Rng(5);
  x.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const t = i / 26, y = 500 - t * 470, l = 112 * (1 - t * 0.85);
    for (const s of [-1, 1]) {
      x.strokeStyle = '#4b3524'; x.lineWidth = 4; x.beginPath(); x.moveTo(128, y); x.lineTo(128 + s * l, y - l * 0.35); x.stroke();
      for (let k = 0; k < 16; k++) { const q = k / 16, bx = 128 + s * l * q, by = y - l * 0.35 * q; x.strokeStyle = r.pick(cols); x.lineWidth = 3.4; for (const v of [-1, 1]) { x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + s * 14, by + v * 15 - 5); x.stroke(); } }
    }
  }
  bleed(c, x, cols[1]); return alphaTex(c);
});
export const grassTex = (key, cols, blades = 34) => memo('gr' + key, () => {
  const [c, x] = canvas(256), r = new Rng(8);
  for (let i = 0; i < blades; i++) {
    const bx = r.range(40, 216), h = r.range(110, 245), lean = r.range(-60, 60), w = r.range(5, 11);
    const g = x.createLinearGradient(0, 256, 0, 256 - h); g.addColorStop(0, cols[0]); g.addColorStop(1, r.pick(cols.slice(1))); x.fillStyle = g;
    x.beginPath(); x.moveTo(bx - w, 256); x.quadraticCurveTo(bx + lean * 0.2, 256 - h * 0.6, bx + lean, 256 - h); x.quadraticCurveTo(bx + lean * 0.3 + w, 256 - h * 0.5, bx + w, 256); x.fill();
  }
  bleed(c, x, cols[1]); return alphaTex(c);
});

// ---- City -----------------------------------------------------------------
export const windowsTex = (variant) => memo('w' + variant, () => {
  const S = 512, [c, x] = canvas(S), [e, y] = canvas(S), r = new Rng(40 + variant);
  x.fillStyle = ['#1b2140', '#25203f', '#162a3d'][variant % 3]; x.fillRect(0, 0, S, S); y.fillStyle = '#000'; y.fillRect(0, 0, S, S);
  const cols = [8, 6, 16][variant % 3], rows = 16, w = S / cols, h = S / rows;
  const lit = [['#ffd98a', '#ffeec2', '#8fe9ff'], ['#ff8ad8', '#8fb8ff', '#ffe2a8'], ['#7df6ff', '#c7fbff', '#ffd27a']][variant % 3];
  for (let j = 0; j < rows; j++) { const floorOn = r.next();
    for (let i = 0; i < cols; i++) {
      const on = r.next() < (floorOn > 0.8 ? 0.85 : 0.33), gx = i * w + w * 0.14, gy = j * h + h * 0.2, gw = w * 0.72, gh = h * 0.58;
      x.fillStyle = on ? '#8a90a8' : '#0d1226'; x.fillRect(gx, gy, gw, gh);
      if (on) { y.fillStyle = r.pick(lit); y.globalAlpha = r.range(0.35, 1); y.fillRect(gx, gy, gw, gh); y.globalAlpha = 1; }
    } }
  return { map: texOf(c), emissiveMap: texOf(e) };
});

/** Advert panel in the game's own fictional brands. */
export const ADS = [
  ['FIZZ', 'can of speed', '#ff9a1f', '#fff4d6', '#e8283c'], ['Gripley Tyres', 'round since 1962', '#2a3050', '#ffd23f', '#ffffff'],
  ['HORNET', 'delivers. always.', '#ffd23f', '#2a3050', '#2a3050'], ['Sparkwheel', 'grand prix', '#e8283c', '#ffffff', '#ffd23f'],
  ['Nori Noodles', 'slurp then sprint', '#ff5fa2', '#ffffff', '#7be0c8'], ['Bosco Bakes', 'heavy bread, fast legs', '#2b6cff', '#ffffff', '#ffc31f'],
  ['Bubble Guard', 'pop responsibly', '#23c7d9', '#ffffff', '#1c4fd6'], ['Melon & Sons', 'handle with care', '#2f9e44', '#eaffd8', '#ff4f6d'],
];
export const adTex = (i, neon = false) => memo(`ad${i}${neon}`, () => {
  const [big, sub, bg, fg, ac] = ADS[i % ADS.length], [c, x] = canvas(1024, 384);
  x.fillStyle = neon ? '#0c1030' : bg; x.fillRect(0, 0, 1024, 384);
  x.fillStyle = neon ? bg : ac;
  if (neon) { x.strokeStyle = bg; x.lineWidth = 14; x.strokeRect(20, 20, 984, 344); }
  else { x.beginPath(); x.moveTo(0, 384); x.lineTo(0, 300); x.lineTo(1024, 240); x.lineTo(1024, 384); x.fill(); }
  x.textAlign = 'center'; x.textBaseline = 'middle';
  let s = 170; do { x.font = `${s}px "Dela Gothic One", sans-serif`; s -= 6; } while (x.measureText(big).width > 900 && s > 40);
  x.fillStyle = neon ? '#ffffff' : fg; if (neon) { x.shadowColor = bg; x.shadowBlur = 44; } x.fillText(big, 512, 165);
  x.font = 'italic 600 62px Kanit, sans-serif'; x.fillStyle = neon ? ac : bg === '#ffd23f' ? '#ffd23f' : '#ffffff'; if (!neon && ac === '#ffffff') x.fillStyle = bg; if (!neon && (ac === '#ffd23f' || ac === '#ffc31f' || ac === '#7be0c8')) x.fillStyle = '#2a3050';
  x.fillText(sub, 512, 318);
  return texOf(c, { repeat: false });
});
