import * as THREE from 'three';
import { blob, box, cone, cyl, loft, merge, mirrorX, part, sphere, torus, tube } from '../fx/GeoKit.js';
import { Noise2D } from '../core/MathUtils.js';
import { canvas, texOf } from '../fx/Textures.js';

const FRES = (color, opt = {}) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: opt.side ?? THREE.FrontSide, blending: opt.add ? THREE.AdditiveBlending : THREE.NormalBlending,
  uniforms: { c: { value: new THREE.Color(color) }, t: { value: 0 }, rainbow: { value: opt.rainbow ? 1 : 0 }, base: { value: opt.base ?? 0.12 }, k: { value: opt.k ?? 1 } },
  vertexShader: 'varying vec3 vN,vV,vP; void main(){ vec4 p=vec4(position,1.); mat3 n=normalMatrix;\n#ifdef USE_INSTANCING\n p=instanceMatrix*p; n=normalMatrix*mat3(instanceMatrix);\n#endif\n vec4 mv=modelViewMatrix*p; vN=normalize(n*normal); vV=normalize(-mv.xyz); vP=position; gl_Position=projectionMatrix*mv; }',
  fragmentShader: 'varying vec3 vN,vV,vP; uniform vec3 c; uniform float t,rainbow,base,k; vec3 hue(float h){ return clamp(abs(fract(h+vec3(0.,.666,.333))*6.-3.)-1.,0.,1.); } void main(){ float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.2); vec3 q=mix(c,.35+hue(f*.9+vP.y*.35+t*.35),rainbow); float s=.7*smoothstep(.985,1.,dot(reflect(-vV,vN),normalize(vec3(.4,.8,.5)))); gl_FragColor=vec4(q*(1.+f*.8)+s*1.2,clamp(base+f*.95+s,0.,1.)*k); }' });

/** Meshes for boxes, shots, traps and the effects worn by karts. */
export class ItemView {
  constructor(race, scene, fx) {
    this.race = race; this.scene = scene; this.fx = fx; this.group = new THREE.Group(); scene.add(this.group); this.t = 0; this.shots = new Map(); this.traps = new Map(); this.worn = new Map();
    const v = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, ...o });
    const N = race.items.boxes.length;
    this.shellM = FRES(0x8fe9ff, { rainbow: true, base: 0.16 }); this.coreM = new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0xffa51f, emissiveIntensity: 0.9, roughness: 0.25, metalness: 0.3 });
    if (N) {
      this.shell = new THREE.InstancedMesh(box(1.55, 1.55, 1.55, 0.34, 5), this.shellM, N);
      // A lightning spark inside every capsule
      const s = new THREE.Shape(); [[0.12, 0.52], [-0.28, -0.04], [-0.02, -0.04], [-0.12, -0.52], [0.3, 0.1], [0.04, 0.1]].forEach((p, i) => (i ? s.lineTo(...p) : s.moveTo(...p)));
      const bolt = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }); bolt.translate(0, 0, -0.06);
      this.core = new THREE.InstancedMesh(bolt, this.coreM, N); this.shell.frustumCulled = this.core.frustumCulled = false; this.shell.renderOrder = 3; this.core.castShadow = true; this.group.add(this.core, this.shell); this.scale = new Float32Array(N).fill(1);
    }
    const noise = new Noise2D(5), G = this.geo = {}, M = this.mat = { v: v(), glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff2a8).multiplyScalar(1.8) }) };
    G.hornet = merge([part(loft([{ z: -0.62, w: 0.04, h: 0.04 }, { z: -0.4, w: 0.2, h: 0.2 }, { z: 0, w: 0.28, h: 0.26 }, { z: 0.35, w: 0.22, h: 0.21 }, { z: 0.6, w: 0.08, h: 0.08 }]), 0xffc31f), part(torus(0.255, 0.05, 8, 22), 0x23252f, { p: [0, 0, -0.2] }), part(torus(0.283, 0.05, 8, 22), 0x23252f, { p: [0, 0, 0.06] }), part(cone(0.06, 0.3, 10), 0x23252f, { p: [0, 0, -0.75], r: [-1.57, 0, 0] }), ...mirrorX((s) => part(sphere(0.12, 14, 10), 0xff2a3c, { p: [s * 0.14, 0.09, 0.42] })), ...mirrorX((s) => part(tube([[s * 0.06, 0.16, 0.5], [s * 0.14, 0.36, 0.62], [s * 0.2, 0.4, 0.74]], 0.018, 8, 5), 0x23252f))]);
    G.wing = new THREE.CircleGeometry(0.4, 16).scale(1, 0.42, 1).translate(0.38, 0, 0).rotateX(-1.4); M.wing = new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    const melon = new THREE.SphereGeometry(0.55, 28, 20), [mc, mx] = canvas(256, 128); mx.fillStyle = '#4fbf4a'; mx.fillRect(0, 0, 256, 128); for (let i = 0; i < 9; i++) { mx.fillStyle = '#1d6b34'; mx.beginPath(); for (let y = 0; y <= 128; y += 8) mx.lineTo(i * 28.4 + Math.sin(y * 0.3 + i) * 3, y); for (let y = 128; y >= 0; y -= 8) mx.lineTo(i * 28.4 + 11 + Math.sin(y * 0.33 + i * 2) * 3, y); mx.fill(); }
    G.melon = melon; M.melon = new THREE.MeshPhysicalMaterial({ map: texOf(mc), roughness: 0.3, clearcoat: 0.8, emissive: 0xff2a1a, emissiveIntensity: 0 }); G.fuse = merge([part(cyl(0.07, 0.09, 0.16, 10), 0x5a4630, { p: [0, 0.58, 0] }), part(tube([[0, 0.62, 0], [0.06, 0.78, 0], [0.18, 0.84, 0.04]], 0.022, 8, 6), 0xe9dcc0)]);
    G.disc = merge([part(cyl(0.44, 0.44, 0.13, 30), 0xff4f6d), part(torus(0.44, 0.085, 10, 32), 0xffffff, { r: [1.57, 0, 0] }), part(cyl(0.2, 0.2, 0.17, 20), 0xffd23f), ...[0, 1, 2].map((i) => part(box(0.08, 0.15, 0.24, 0.03), 0xffffff, { p: [Math.cos(i * 2.094) * 0.31, 0, Math.sin(i * 2.094) * 0.31], r: [0, -i * 2.094 + 1.57, 0] }))]);
    G.goo = blob(1, 3, 0.55, noise, 3, [1.75, 0.13, 1.75]); M.goo = new THREE.MeshPhysicalMaterial({ color: 0x8a2be2, roughness: 0.08, clearcoat: 1, emissive: 0x5a10b0, emissiveIntensity: 0.55 });
    M.bubble = FRES(0x7fe4ff, { base: 0.1, side: THREE.FrontSide }); G.bubble = sphere(1.95, 36, 26);
  }

  update(dt, alpha) {
    const t = (this.t += dt), race = this.race; this.shellM.uniforms.t.value = t;
    race.items.boxes.forEach((b, i) => {
      const want = b.cool > 0 ? 0 : 1; this.scale[i] += (want - this.scale[i]) * (1 - Math.exp(-(want ? 9 : 30) * dt)); const s = Math.max(0.0001, this.scale[i]);
      Q.setFromEuler(E.set(t * 0.7 + i, t * 0.9 + i * 0.6, 0.3)); V.copy(b.pos); V.y += Math.sin(t * 2.2 + i) * 0.12; M4.compose(V, Q, S.setScalar(s)); this.shell.setMatrixAt(i, M4);
      Q.setFromEuler(E.set(0, t * 2 + i, 0.18)); M4.compose(V, Q, S.setScalar(s * 0.95)); this.core.setMatrixAt(i, M4);
    });
    if (this.shell) { this.shell.instanceMatrix.needsUpdate = this.core.instanceMatrix.needsUpdate = true; }

    const live = new Set();
    for (const p of race.items.shots) {
      live.add(p.id); let o = this.shots.get(p.id); if (!o) { o = this.make(p.type); this.group.add(o); this.shots.set(p.id, o); }
      o.position.lerpVectors(p.prev, p.pos, alpha);
      if (p.type === 'hornet') { o.rotation.y = p.yaw; o.rotation.z = Math.sin(t * 9) * 0.12; const f = Math.sin(t * 70) * 0.7; o.w[0].rotation.z = f; o.w[1].rotation.z = Math.PI - f; if (Math.random() < 0.6) this.fx.glow.spawn({ x: o.position.x, y: o.position.y, z: o.position.z, vx: -p.vel.x * 0.1, vz: -p.vel.z * 0.1, life: 0.35, size: 0.5, grow: -1, r: 1.6, g: 1.0, b: 0.2 }); }
      else if (p.type === 'melon') { o.rotation.x += dt * 9; o.rotation.y += dt * 3; this.fx.glow.spawn({ x: o.position.x, y: o.position.y + 0.6, z: o.position.z, vx: (Math.random() - 0.5) * 3, vy: 2, vz: (Math.random() - 0.5) * 3, life: 0.3, size: 0.12, r: 3, g: 1.6, b: 0.4, cell: 2, stretch: 0.06 }); }
      else { o.rotation.y += dt * 22; this.fx.glow.spawn({ x: o.position.x, y: o.position.y, z: o.position.z, life: 0.25, size: 0.8, grow: -2, r: 1.4, g: 0.25, b: 0.4, a: 0.6 }); }
    }
    for (const [id, o] of this.shots) if (!live.has(id)) { this.group.remove(o); this.shots.delete(id); }
    live.clear();
    for (const g of race.items.traps) {
      live.add(g.id); let o = this.traps.get(g.id);
      if (!o) { o = new THREE.Mesh(this.geo.goo, this.mat.goo); o.position.copy(g.pos); o.quaternion.setFromUnitVectors(UP, g.normal); o.receiveShadow = true; this.group.add(o); this.traps.set(g.id, o); }
      const k = Math.min(1, g.age * 5, g.life * 2); o.scale.set(k * (1 + Math.sin(t * 3 + g.id) * 0.03), k * (1 + Math.sin(t * 5) * 0.25), k * (1 + Math.cos(t * 3 + g.id) * 0.03));
      if (Math.random() < dt * 2.5) this.fx.solid.spawn({ x: g.pos.x + (Math.random() - 0.5) * 2, y: g.pos.y + 0.2, z: g.pos.z + (Math.random() - 0.5) * 2, vy: 0.9, life: 0.6, size: 0.2, grow: 0.15, r: 0.55, g: 0.2, b: 0.95, a: 0.8, cell: 4 });
    }
    for (const [id, o] of this.traps) if (!live.has(id)) { this.group.remove(o); this.traps.delete(id); }
  }

  /** Bubble and circling discs that follow a kart's rendered pose. */
  wear(kart, root, dt) {
    let w = this.worn.get(kart); if (!w) { w = { discs: [], a: 0 }; this.worn.set(kart, w); }
    if (kart.shield > 0 && !w.bubble) { w.bubble = new THREE.Mesh(this.geo.bubble, this.mat.bubble); w.bubble.renderOrder = 4; this.group.add(w.bubble); w.s = 0; }
    if (w.bubble) { w.s = kart.shield > 0 ? Math.min(1, w.s + dt * 6) : 0; w.bubble.visible = w.s > 0 && (kart.shield > 2 || Math.sin(this.t * 22) > -0.3); w.bubble.position.copy(root.position); w.bubble.position.y += 0.9; const q = 1 + Math.sin(this.t * 5) * 0.025; w.bubble.scale.set(w.s * q, w.s / q, w.s * q); }
    while (w.discs.length < kart.orbs) { const d = new THREE.Mesh(this.geo.disc, this.mat.v); d.castShadow = true; this.group.add(d); w.discs.push(d); }
    while (w.discs.length > kart.orbs) this.group.remove(w.discs.pop());
    w.a += dt * 4.2; w.discs.forEach((d, i) => { const a = w.a + (i / 3) * 6.283; d.position.set(root.position.x + Math.cos(a) * 2.15, root.position.y + 0.62, root.position.z + Math.sin(a) * 2.15); d.rotation.y = this.t * 14; });
  }

  make(type) {
    const G = this.geo, M = this.mat, g = new THREE.Group(), add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; g.add(m); return m; };
    if (type === 'hornet') { add(G.hornet, M.v); g.w = [1, -1].map(() => { const w = new THREE.Mesh(G.wing, M.wing); w.position.y = 0.22; g.add(w); return w; }); g.scale.setScalar(1.35); }
    else if (type === 'melon') { add(G.melon, M.melon); add(G.fuse, M.v); g.scale.setScalar(1.25); }
    else add(G.disc, M.v);
    return g;
  }
  dispose() { Object.values(this.geo).forEach((g) => g.dispose()); Object.values(this.mat).forEach((m) => m.dispose()); this.shellM.dispose(); this.coreM.dispose(); this.shell?.geometry.dispose(); this.core?.geometry.dispose(); this.scene.remove(this.group); }
}
const V = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), M4 = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
