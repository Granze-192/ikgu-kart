import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/** Speed blur, vignette and a small saturation lift, applied after tone mapping. */
const Grade = {
  uniforms: { tDiffuse: { value: null }, speed: { value: 0 }, flash: { value: new THREE.Vector4(1, 1, 1, 0) }, aspect: { value: 1.6 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: /* glsl */`
    varying vec2 vUv; uniform sampler2D tDiffuse; uniform float speed,aspect; uniform vec4 flash;
    void main(){ vec2 d=vUv-vec2(.5,.47); float r=length(d*vec2(aspect,1.)); float a=speed*smoothstep(.28,1.05,r)*.055;
      vec3 c=texture2D(tDiffuse,vUv).rgb;
      if(a>.0008){ for(int i=1;i<7;i++) c+=texture2D(tDiffuse,vUv-d*a*float(i)/6.).rgb; c/=7.; }
      float l=dot(c,vec3(.299,.587,.114)); c=mix(vec3(l),c,1.12);
      c*=1.-smoothstep(.62,1.35,r)*.26; c=mix(c,flash.rgb,flash.a); gl_FragColor=vec4(c,1.); }`,
};

export class PostFX {
  constructor(renderer, quality) {
    this.renderer = renderer; this.q = quality;
    const s = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, samples: quality.msaa });
    this.composer = new EffectComposer(renderer, rt);
    this.renderPass = new RenderPass(null, null); this.composer.addPass(this.renderPass);
    if (quality.bloom) { this.bloom = new UnrealBloomPass(new THREE.Vector2(s.x / 2, s.y / 2), 0.42, 0.55, 0.95); this.composer.addPass(this.bloom); }
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(Grade); this.composer.addPass(this.grade);
    this.flashA = 0;
  }
  setTheme(theme) { if (this.bloom) { const k = { city: [0.5, 0.6, 0.9], volcano: [0.5, 0.6, 0.95], forest: [0.4, 0.6, 0.95] }[theme] ?? [0.24, 0.5, 1.0]; this.bloom.strength = k[0]; this.bloom.radius = k[1]; this.bloom.threshold = k[2]; } }
  setSize(w, h, pr) { this.composer.setPixelRatio(pr); this.composer.setSize(w, h); this.grade.uniforms.aspect.value = w / h; }
  flash(color, a) { const c = new THREE.Color(color); this.grade.uniforms.flash.value.set(c.r, c.g, c.b, a); this.flashA = a; }
  render(scene, camera, speed, dt) {
    this.renderPass.scene = scene; this.renderPass.camera = camera;
    this.grade.uniforms.speed.value = speed;
    this.flashA = Math.max(0, this.flashA - dt * 2.4); this.grade.uniforms.flash.value.w = this.flashA;
    this.composer.render(dt);
  }
  dispose() { this.composer.dispose(); this.bloom?.dispose(); }
}
