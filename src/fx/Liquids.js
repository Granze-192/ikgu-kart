import * as THREE from 'three';
import { GLSL_NOISE } from './Sky.js';
import { normalMap, tileNoise } from './Textures.js';

let waterN = null;
const waterNormals = () => (waterN ??= normalMap(tileNoise(256, 6, 5, 31), 256, 5));
const FOG = 'uniform vec3 fogColor; uniform float fogDensity; varying float vF; vec3 fogMix(vec3 c){ float f=1.-exp(-fogDensity*fogDensity*vF*vF); return mix(c,fogColor,f); }';

function depthTexture(sc, N = 200) {
  const r = sc.terrainRect, d = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) d[j * N + i] = sc.heightAt(r.x0 + ((i + 0.5) / N) * r.w, r.z0 + ((j + 0.5) / N) * r.d);
  const h = new Uint16Array(N * N); for (let i = 0; i < d.length; i++) h[i] = THREE.DataUtils.toHalfFloat(d[i]);
  const t = new THREE.DataTexture(h, N, N, THREE.RedFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return { t, r };
}

/** Animated sea / river with shoreline foam, fresnel sky tint and sun glitter. */
export function water(sc, sky, { level = 0, size = 1500, shallow = 0x3fe0d0, deep = 0x0a62b8, foam = 1, glow = 0, alpha = 0.93, wave = 1 }) {
  const { t, r } = depthTexture(sc), p = sky.preset;
  const u = {
    time: { value: 0 }, nm: { value: waterNormals() }, dm: { value: t }, rect: { value: new THREE.Vector4(r.x0, r.z0, r.w, r.d) }, level: { value: level },
    shallow: { value: new THREE.Color(shallow) }, deep: { value: new THREE.Color(deep) }, skyC: { value: new THREE.Color(p.mid) }, horizon: { value: new THREE.Color(p.low) },
    sunDir: { value: sky.sunDir }, sunC: { value: new THREE.Color(p.sunColor) }, fogColor: { value: new THREE.Color(p.fog) }, fogDensity: { value: p.fogDensity }, foam: { value: foam }, glow: { value: glow }, alpha: { value: alpha }, wave: { value: wave },
  };
  const m = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: true,
    vertexShader: 'varying vec3 vW; varying float vF; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 v=viewMatrix*w; vF=-v.z; gl_Position=projectionMatrix*v; }',
    fragmentShader: /* glsl */`
      varying vec3 vW; ${FOG} ${GLSL_NOISE}
      uniform float time,level,foam,glow,alpha,wave; uniform sampler2D nm,dm; uniform vec4 rect; uniform vec3 shallow,deep,skyC,horizon,sunDir,sunC;
      void main(){
        vec2 p=vW.xz;
        vec3 n1=texture2D(nm,p*.021+vec2(time*.012,time*.007)).xyz*2.-1., n2=texture2D(nm,p*.053-vec2(time*.016,-time*.011)).xyz*2.-1., n3=texture2D(nm,p*.17+vec2(time*.03,0.)).xyz*2.-1.;
        vec2 uv=(p-rect.xy)/rect.zw; float inr=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
        float d=mix(14.,level-texture2D(dm,uv).r,inr);
        vec3 N=normalize(vec3((n1.x+n2.x+n3.x*.6)*.42*wave,1.,(n1.y+n2.y+n3.y*.6)*.42*wave));
        vec3 V=normalize(cameraPosition-vW); float fr=.03+.97*pow(1.-max(dot(N,V),0.),5.);
        vec3 c=mix(shallow,deep,1.-exp(-max(d,0.)*.26)); c*=.82+.3*N.x+.2*n3.y;
        vec3 R=reflect(-V,N); vec3 sk=mix(horizon,skyC,clamp(R.y*2.2,0.,1.)); c=mix(c,sk,clamp(fr,0.,.75));
        c+=sunC*pow(max(dot(R,sunDir),0.),260.)*3.2 + sunC*pow(max(dot(R,sunDir),0.),24.)*.12;
        float w=vn(p*.35+time*.2)*.8+vn(p*1.3-time*.3)*.5;
        float band=sin(d*3.2+time*1.5+w*2.2);
        float f=smoothstep(1.15,.0,d+w*.5)+smoothstep(2.6,.4,d)*smoothstep(.62,.95,band)*.75; c=mix(c,vec3(1.),clamp(f*foam,0.,.92));
        c+=shallow*glow*(.35+.65*smoothstep(.45,.8,vn(p*.2+vec2(time*.4,0.))));
        gl_FragColor=vec4(fogMix(c), mix(clamp(d*1.4+.25,0.,1.),1.,.35)*alpha);
      }` });
  const g = new THREE.PlaneGeometry(size, size); g.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(g, m); mesh.position.y = level; mesh.renderOrder = 1; sc.group.add(mesh); sc.onUpdate((dt) => { u.time.value += dt; });
  return mesh;
}

export function lavaMaterial(sky, { scale = 1, flow = [0, 0.05], bright = 1 } = {}) {
  const p = sky.preset;
  return new THREE.ShaderMaterial({ uniforms: { time: { value: 0 }, scale: { value: scale }, flow: { value: new THREE.Vector2(...flow) }, bright: { value: bright }, fogColor: { value: new THREE.Color(p.fog) }, fogDensity: { value: p.fogDensity } },
    vertexShader: 'varying vec2 vP; varying float vF; uniform float scale; attribute vec2 lavaUv; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=lavaUv*scale; vec4 v=viewMatrix*w; vF=-v.z; gl_Position=projectionMatrix*v; }',
    fragmentShader: /* glsl */`
      varying vec2 vP; ${FOG} ${GLSL_NOISE} uniform float time,bright; uniform vec2 flow;
      void main(){ vec2 p=vP*.075+flow*time; vec2 q=vec2(fbm(p+time*.02),fbm(p+vec2(5.2,1.3)-time*.017)); float n=fbm(p*1.6+q*2.1);
        float cr=smoothstep(.40,.60,n); float vein=pow(1.-abs(n-.47)*2.,10.);
        vec3 hot=mix(vec3(1.,.16,.01),vec3(1.,.62,.12),smoothstep(.5,.2,n)); vec3 c=mix(hot*1.9,vec3(.10,.035,.03),cr)+vec3(1.,.42,.08)*vein*1.1;
        gl_FragColor=vec4(fogMix(c*bright),1.); }` });
}
export function planarLavaUv(g) { const p = g.attributes.position, a = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { a[i * 2] = p.getX(i); a[i * 2 + 1] = p.getZ(i); } g.setAttribute('lavaUv', new THREE.BufferAttribute(a, 2)); return g; }
export function lavaLake(sc, sky, level, size = 1400) {
  const g = planarLavaUv(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2)), m = lavaMaterial(sky);
  const mesh = new THREE.Mesh(g, m); mesh.position.y = level; sc.group.add(mesh); sc.onUpdate((dt) => { m.uniforms.time.value += dt; }); return mesh;
}
