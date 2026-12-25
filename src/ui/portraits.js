import * as THREE from 'three';
import { DRIVERS } from '../data/roster.js';
import { buildDriver } from '../vehicle/DriverModel.js';

/** Photographs each driver's head from the live 3D model for menus, HUD and results. */
export function makePortraits(renderer, size = 160) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.1, 20), out = {}; scene.add(new THREE.HemisphereLight(0xffffff, 0xb8c0e0, 2.6)); const key = new THREE.DirectionalLight(0xfff4e0, 3.2); key.position.set(1.5, 2.4, 3); scene.add(key);
  const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.FloatType, samples: 4 }), buf = new Float32Array(size * size * 4), old = renderer.getRenderTarget(), col = new THREE.Color(), a0 = renderer.getClearAlpha(); renderer.getClearColor(col); renderer.setClearColor(0, 0);
  const enc = (v) => { v = Math.min(1, Math.max(0, v)); return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); };
  for (const d of DRIVERS) {
    const m = buildDriver(d, { castShadow: false }); m.pose({ steer: 0, speed: 0, t: 1, pitch: 0 }, 0.001); scene.add(m.root); cam.position.set(1.05, 1.12, 2.75); cam.lookAt(0, 0.9, 0.06); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, size, size, buf);
    const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), img = x.createImageData(size, size);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const s = ((size - 1 - j) * size + i) * 4, k = (j * size + i) * 4, a = buf[s + 3] || 1; for (let q = 0; q < 3; q++) img.data[k + q] = enc(buf[s + q] / a); img.data[k + 3] = buf[s + 3] * 255; }
    x.putImageData(img, 0, 0); out[d.id] = c.toDataURL('image/png'); scene.remove(m.root); m.root.traverse((o) => o.geometry?.dispose()); m.materials.forEach((q) => q.dispose());
  }
  renderer.setRenderTarget(old); renderer.setClearColor(col, a0); rt.dispose(); return out;
}
