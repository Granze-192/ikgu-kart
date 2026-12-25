import * as THREE from 'three';

const NOISE = /* glsl */`
float h21(vec2 p){ p = fract(p*vec2(234.34,435.345)); p += dot(p,p+34.23); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec2(17.1,9.2); a*=.5; } return s; }`;
export { NOISE as GLSL_NOISE };

/** Themed sky presets. Colours are linear-ish hex picked by eye. */
export const SKIES = {
  coast: { top: 0x1f7fe0, mid: 0x6cc3f5, low: 0xd8f3ff, ground: 0x7fb9c9, sun: [0.45, 0.62, 0.35], sunColor: 0xfff1cf, sunSize: 0.9993, cloud: 0.62, cloudColor: 0xffffff, cloudShade: 0xa9c8e6,
    fog: 0xbfe3f5, fogDensity: 0.0016, light: 0xfff0d2, lightI: 3.5, hemiS: 0xbfe6ff, hemiG: 0xd9c08a, hemiI: 1.0, env: 0.55, exposure: 0.98 },
  city: { top: 0x080a26, mid: 0x24185a, low: 0xa1418f, ground: 0x140d2e, sun: [-0.4, 0.55, -0.5], sunColor: 0xbfd0ff, sunSize: 0.9985, cloud: 0.35, cloudColor: 0x6a3f94, cloudShade: 0x1b1240, stars: 1,
    fog: 0x3a2460, fogDensity: 0.0026, light: 0x9fb4ff, lightI: 1.7, hemiS: 0x8a86ff, hemiG: 0xff5fb4, hemiI: 1.6, env: 0.9, exposure: 1.1 },
  forest: { top: 0x123a4d, mid: 0x3f8f86, low: 0xf6d68a, ground: 0x2c4a36, sun: [-0.62, 0.36, 0.42], sunColor: 0xffdf9a, sunSize: 0.9988, cloud: 0.42, cloudColor: 0xffe7b8, cloudShade: 0x5a9a90, aurora: 0.5, stars: 0.25,
    fog: 0x9cc4a0, fogDensity: 0.0042, light: 0xffe6b8, lightI: 3.9, hemiS: 0xb4e6dc, hemiG: 0x7d8f4c, hemiI: 1.35, env: 0.7, exposure: 1.12 },
  volcano: { top: 0x1b1440, mid: 0x6a2f6e, low: 0xffa05a, ground: 0x4a1c2c, sun: [0.55, 0.42, -0.4], sunColor: 0xffc890, sunSize: 0.9975, cloud: 0.56, cloudColor: 0xd0644f, cloudShade: 0x33204c, stars: 0.35,
    fog: 0x7d4460, fogDensity: 0.0023, light: 0xffd6ae, lightI: 3.7, hemiS: 0xa58be0, hemiG: 0xff8248, hemiI: 1.5, env: 0.8, exposure: 1.12 },
  garage: { top: 0x1c62d8, mid: 0x55b0ff, low: 0xcdefff, ground: 0x4c86c4, sun: [0.5, 0.7, 0.6], sunColor: 0xffffff, sunSize: 0.9995, cloud: 0.5, cloudColor: 0xffffff, cloudShade: 0xa6c9f2,
    fog: 0xa8dcff, fogDensity: 0.001, light: 0xfff0d8, lightI: 3.0, hemiS: 0xcfeaff, hemiG: 0x8892c0, hemiI: 0.8, env: 0.5, exposure: 1.0 },
};

export class Sky {
  constructor(theme) {
    const p = SKIES[theme]; this.preset = p;
    this.sunDir = new THREE.Vector3(...p.sun).normalize();
    this.uniforms = {
      top: { value: new THREE.Color(p.top) }, mid: { value: new THREE.Color(p.mid) }, low: { value: new THREE.Color(p.low) }, ground: { value: new THREE.Color(p.ground) },
      sunDir: { value: this.sunDir }, sunColor: { value: new THREE.Color(p.sunColor) }, sunSize: { value: p.sunSize }, disc: { value: 1 },
      cloud: { value: p.cloud }, cloudColor: { value: new THREE.Color(p.cloudColor) }, cloudShade: { value: new THREE.Color(p.cloudShade) },
      stars: { value: p.stars ?? 0 }, aurora: { value: p.aurora ?? 0 }, time: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, uniforms: this.uniforms,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position,1.); gl_Position = p.xyww; }',
      fragmentShader: /* glsl */`
        varying vec3 vD; uniform vec3 top,mid,low,ground,sunDir,sunColor,cloudColor,cloudShade; uniform float sunSize,disc,cloud,stars,aurora,time;
        ${NOISE}
        void main(){
          vec3 d = normalize(vD); float y = d.y;
          vec3 c = mix(low, mid, smoothstep(0.0,.22,y)); c = mix(c, top, smoothstep(.16,.75,y));
          c = mix(c, ground, smoothstep(0.0,-.12,y));
          float s = max(dot(d,sunDir),0.);
          c += sunColor * (pow(s,8.)*.16 + pow(s,64.)*.35);
          c += sunColor * smoothstep(sunSize, sunSize+(1.-sunSize)*.35, s) * 6. * disc;
          if (stars>0. && y>0.){ vec2 q = d.xz/(y+.35)*70.; vec2 i=floor(q); float r=h21(i); vec2 f=fract(q)-.5;
            c += stars*step(.965,r)*smoothstep(.22,.0,length(f))*(.6+.4*sin(time*2.+r*90.))*smoothstep(.02,.3,y); }
          if (aurora>0. && y>0.){ vec2 q=d.xz/(y+.3); float n=fbm(q*1.2+vec2(time*.02,0.)); float b=pow(1.-abs(n-.5)*2.,8.);
            c += aurora*b*mix(vec3(.1,.9,.6),vec3(.5,.3,1.),fbm(q*2.))*smoothstep(.12,.45,y); }
          if (y>.0){ vec2 q = d.xz/(y+.16)*1.15; q += vec2(time*.006,time*.002);
            float n = fbm(q), n2 = fbm(q+sunDir.xz*.18);
            float cov = smoothstep(1.02-cloud, 1.02-cloud+.28, n);
            vec3 cc = mix(cloudColor, cloudShade, clamp((n2-n)*3.+ (n-.5)*1.4,0.,1.));
            cc += sunColor*pow(s,12.)*.35;
            c = mix(c, cc, cov*smoothstep(.0,.18,y)*.92); }
          gl_FragColor = vec4(c,1.);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
  }

  /** Attach dome, fog, image-based light, sun and hemisphere to a scene. */
  apply(scene, renderer, { shadows = 2048 } = {}) {
    const p = this.preset;
    scene.add(this.mesh);
    scene.fog = new THREE.FogExp2(p.fog, p.fogDensity);
    const pm = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene(), m = this.mesh.clone();
    m.scale.setScalar(50); envScene.add(m);
    this.uniforms.disc.value = 0; // no hard sun disc in the IBL
    this.envRT = pm.fromScene(envScene, 0.02); this.uniforms.disc.value = 1; pm.dispose();
    scene.environment = this.envRT.texture; scene.environmentIntensity = p.env;
    this.hemi = new THREE.HemisphereLight(p.hemiS, p.hemiG, p.hemiI); scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(p.light, p.lightI);
    sun.castShadow = shadows > 0;
    if (shadows) {
      sun.shadow.mapSize.set(shadows, shadows);
      const c = sun.shadow.camera, r = 58; c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = 1; c.far = 260;
      sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = 1.6;
      this.texel = (r * 2) / shadows;
    }
    scene.add(sun, sun.target);
    renderer.toneMappingExposure = p.exposure;
  }

  /** Keep the shadow box centred ahead of the action, snapped to whole texels. */
  follow(target, forward) {
    const t = this.sun.target.position, k = this.texel ?? 1;
    t.copy(target); if (forward) t.addScaledVector(forward, 26);
    // snap in light space
    const L = this.sunDir, r = RX.crossVectors(UP, L).normalize(), u = RU.crossVectors(L, r);
    const a = t.dot(r), b = t.dot(u);
    t.addScaledVector(r, Math.round(a / k) * k - a).addScaledVector(u, Math.round(b / k) * k - b);
    this.sun.position.copy(t).addScaledVector(L, 130);
    this.sun.target.updateMatrixWorld();
  }
  update(dt) { this.uniforms.time.value += dt; }
  dispose() { this.envRT?.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.sun?.shadow.map?.dispose(); }
}
const UP = new THREE.Vector3(0, 1, 0), RX = new THREE.Vector3(), RU = new THREE.Vector3();
