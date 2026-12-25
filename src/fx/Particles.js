import * as THREE from 'three';
import { canvas } from './Textures.js';

/** 4x4 sprite atlas. Cells: glow, smoke, spark, star, ring, confetti, drop, flame, leaf, bolt */
export const CELL = { glow: 0, smoke: 1, spark: 2, star: 3, ring: 4, confetti: 5, drop: 6, flame: 7, leaf: 8, shard: 9 };
let atlas = null;
function buildAtlas() {
  const S = 128, [c, x] = canvas(S * 4), cell = (i, fn) => { x.save(); x.translate((i % 4) * S + S / 2, Math.floor(i / 4) * S + S / 2); fn(); x.restore(); };
  const rad = (r, stops) => { const g = x.createRadialGradient(0, 0, 0, 0, 0, r); stops.forEach(([p, a]) => g.addColorStop(p, `rgba(255,255,255,${a})`)); x.fillStyle = g; x.fillRect(-S / 2, -S / 2, S, S); };
  cell(0, () => rad(60, [[0, 1], [0.25, 0.65], [0.6, 0.16], [1, 0]]));
  cell(1, () => { for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 5 + i * 1.7; x.save(); x.translate(Math.cos(a) * r, Math.sin(a) * r); rad(30, [[0, 0.3], [0.6, 0.12], [1, 0]]); x.restore(); } });
  cell(2, () => { const g = x.createLinearGradient(0, -58, 0, 58); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.ellipse(0, 0, 9, 58, 0, 0, 7); x.fill(); });
  cell(3, () => { x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 22 : 54, a = i * 0.6283 - 1.57; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill(); });
  cell(4, () => { x.strokeStyle = '#fff'; x.lineWidth = 9; x.beginPath(); x.arc(0, 0, 48, 0, 7); x.stroke(); x.globalAlpha = 0.25; x.lineWidth = 22; x.stroke(); });
  cell(5, () => { x.fillStyle = '#fff'; x.fillRect(-30, -46, 60, 92); });
  cell(6, () => { x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, 44, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.4)'; });
  cell(7, () => { const g = x.createRadialGradient(0, 18, 0, 0, 10, 56); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(0, -60); x.bezierCurveTo(26, -20, 44, 10, 26, 42); x.bezierCurveTo(12, 60, -12, 60, -26, 42); x.bezierCurveTo(-44, 10, -26, -20, 0, -60); x.fill(); });
  cell(8, () => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, -50); x.quadraticCurveTo(40, 0, 0, 50); x.quadraticCurveTo(-40, 0, 0, -50); x.fill(); });
  cell(9, () => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(-10, -50); x.lineTo(36, -10); x.lineTo(8, 50); x.lineTo(-34, 8); x.fill(); });
  const t = new THREE.CanvasTexture(c); t.flipY = false; return t;
}

const VERT = /* glsl */`
  attribute vec3 iPos; attribute vec3 iVel; attribute vec4 iCol; attribute vec4 iDat; // size, rot, cell, stretch
  varying vec2 vUv; varying vec4 vC; varying float vF;
  void main(){
    vec4 mv = viewMatrix * vec4(iPos,1.); vec2 q = position.xy; float s=iDat.x;
    vec3 vv = (viewMatrix * vec4(iVel,0.)).xyz; float sp=length(vv.xy);
    if (iDat.w>0. && sp>.01){ vec2 d=vv.xy/sp; vec2 n=vec2(-d.y,d.x); mv.xy += (n*q.x*s + d*q.y*(s+min(sp,40.)*iDat.w)); }
    else { float c=cos(iDat.y), k=sin(iDat.y); mv.xy += mat2(c,k,-k,c)*q*s; }
    vF=-mv.z; float cell=iDat.z; vec2 uv=vec2(position.x+.5,.5-position.y); vUv=(vec2(mod(cell,4.),floor(cell/4.))+clamp(uv,.01,.99))/4.;
    vC=iCol; gl_Position=projectionMatrix*mv; }`;
const FRAG = /* glsl */`
  varying vec2 vUv; varying vec4 vC; varying float vF; uniform sampler2D map; uniform float add;
  void main(){ float a=texture2D(map,vUv).a*vC.a*smoothstep(.3,1.4,vF); if(a<.004) discard; gl_FragColor=vec4(vC.rgb*mix(1.,a,add), mix(a,1.,add)); }`;

/** One pooled, instanced draw call for every sprite with the same blend mode. */
export class ParticlePool {
  constructor(max, additive) {
    this.max = max; this.n = 0; this.p = []; for (let i = 0; i < max; i++) this.p.push({});
    const g = this.geo = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position);
    this.a = {}; for (const [k, s] of [['iPos', 3], ['iVel', 3], ['iCol', 4], ['iDat', 4]]) { const b = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); this.a[k] = b; }
    const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { map: { value: (atlas ??= buildAtlas()) }, add: { value: additive ? 1 : 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: additive ? THREE.CustomBlending : THREE.NormalBlending });
    if (additive) { m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; }
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 6 : 5;
  }
  /** o: x,y,z, vx,vy,vz, life, size, grow, r,g,b (0..n), a, cell, rot, spin, grav, drag, stretch, fade, floor */
  spawn(o) {
    const p = this.n < this.max ? this.p[this.n++] : this.p[(Math.random() * this.max) | 0];
    p.x = o.x; p.y = o.y; p.z = o.z; p.vx = o.vx ?? 0; p.vy = o.vy ?? 0; p.vz = o.vz ?? 0; p.life = p.max = o.life ?? 1; p.size = o.size ?? 0.3; p.grow = o.grow ?? 0;
    p.r = o.r ?? 1; p.g = o.g ?? 1; p.b = o.b ?? 1; p.al = o.a ?? 1; p.cell = o.cell ?? 0; p.rot = o.rot ?? Math.random() * 6.28; p.spin = o.spin ?? 0; p.grav = o.grav ?? 0; p.drag = o.drag ?? 0; p.stretch = o.stretch ?? 0; p.fadeIn = o.fadeIn ?? 0; p.floor = o.floor ?? -1e9; p.flutter = o.flutter ?? 0;
  }
  update(dt) {
    const { iPos, iVel, iCol, iDat } = this.a;
    for (let i = 0; i < this.n; i++) {
      const p = this.p[i]; p.life -= dt;
      if (p.life <= 0) { const l = this.p[--this.n]; this.p[this.n] = p; this.p[i] = l; i--; continue; }
      const d = Math.exp(-p.drag * dt); p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.grav * dt;
      if (p.flutter) { p.vx += Math.sin(p.life * 7 + p.rot) * p.flutter * dt; p.vz += Math.cos(p.life * 6 + p.rot) * p.flutter * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt; p.size += p.grow * dt;
      if (p.y < p.floor) { p.y = p.floor; p.vy *= -0.4; p.vx *= 0.7; p.vz *= 0.7; }
      const t = p.life / p.max, al = p.al * Math.min(1, t * 2.2) * (p.fadeIn ? Math.min(1, (1 - t) / p.fadeIn) : 1);
      iPos.setXYZ(i, p.x, p.y, p.z); iVel.setXYZ(i, p.vx, p.vy, p.vz); iCol.setXYZW(i, p.r, p.g, p.b, al); iDat.setXYZW(i, Math.max(0, p.size), p.rot, p.cell, p.stretch);
    }
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0;
    for (const k in this.a) { const b = this.a[k]; b.clearUpdateRanges(); b.addUpdateRange(0, this.n * b.itemSize); b.needsUpdate = true; }
  }
  dispose() { this.geo.dispose(); this.mesh.material.dispose(); }
}

/** Fading tyre marks in a ring buffer. */
export class SkidMarks {
  constructor(max = 1400) {
    this.max = max; this.i = 0; this.pos = new Float32Array(max * 12); this.al = new Float32Array(max * 4);
    const g = this.geo = new THREE.BufferGeometry(), idx = []; for (let i = 0; i < max; i++) { const b = i * 4; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('al', new THREE.BufferAttribute(this.al, 1).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5, vertexShader: 'attribute float al; varying float a; void main(){ a=al; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float a; void main(){ gl_FragColor=vec4(.02,.02,.03,a); }' });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.last = new Map(); this.fadeT = 0;
  }
  lay(key, x, y, z, rx, rz, w, alpha) {
    const l = this.last.get(key);
    if (!l) { this.last.set(key, { x, y, z, rx, rz }); return; }
    if ((x - l.x) ** 2 + (z - l.z) ** 2 < 0.16) return;
    const o = this.i * 12, P = this.pos; const put = (k, q, s) => { P[o + k] = q.x + q.rx * w * s; P[o + k + 1] = q.y; P[o + k + 2] = q.z + q.rz * w * s; };
    const n = { x, y, z, rx, rz }; put(0, l, -0.5); put(3, l, 0.5); put(6, n, -0.5); put(9, n, 0.5);
    this.al.fill(alpha, this.i * 4, this.i * 4 + 4); this.i = (this.i + 1) % this.max; this.last.set(key, n); this.dirty = true;
  }
  lift(key) { this.last.delete(key); }
  update(dt) {
    this.fadeT += dt; if (this.fadeT > 0.25) { const k = Math.exp(-this.fadeT * 0.16); for (let i = 0; i < this.al.length; i++) this.al[i] *= k; this.fadeT = 0; this.geo.attributes.al.needsUpdate = true; }
    if (this.dirty) { this.geo.attributes.position.needsUpdate = this.geo.attributes.al.needsUpdate = true; this.dirty = false; }
  }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}
