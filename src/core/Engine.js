import * as THREE from 'three';
import { PostFX } from '../fx/PostFX.js';
import { setAnisotropy } from '../fx/Textures.js';

export const QUALITY = {
  low: { shadows: 0, bloom: false, msaa: 0, foliage: 0.4, pixelRatio: 1 },
  medium: { shadows: 1024, bloom: true, msaa: 2, foliage: 0.7, pixelRatio: 1.25 },
  high: { shadows: 2048, bloom: true, msaa: 4, foliage: 1, pixelRatio: 1.5 },
};

/** Renderer, resize handling, frame clock and adaptive resolution. */
export class Engine {
  constructor(container, settings) {
    this.settings = settings;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
    r.toneMapping = THREE.NeutralToneMapping; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false;
    setAnisotropy(Math.min(8, r.capabilities.getMaxAnisotropy())); r.domElement.id = 'game'; r.domElement.tabIndex = -1; container.prepend(r.domElement);
    this.scale = 1; this.frameAvg = 16; this.tick = null; this.onResize = null; this.applyQuality();
    addEventListener('resize', () => this.resize()); this.last = performance.now();
    const loop = (now) => { requestAnimationFrame(loop); if (this.manual) return; const raw = now - this.last; this.last = now; this.frame(Math.min(0.1, raw / 1000), raw); }; requestAnimationFrame(loop);
  }
  get aspect() { return innerWidth / innerHeight; }
  frame(dt, raw = dt * 1000) { this.renderer.info.reset(); this.tick?.(dt); this.adapt(raw); }

  applyQuality() {
    this.quality = QUALITY[this.settings.quality] ?? QUALITY.high; this.renderer.shadowMap.enabled = this.quality.shadows > 0; this.scale = 1;
    this.post?.dispose(); this.post = new PostFX(this.renderer, this.quality); this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, this.quality.pixelRatio) * this.scale; this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h); this.post.setSize(w, h, pr); this.onResize?.(w / h);
  }
  /** Drop resolution in small steps if the GPU cannot hold 60, and climb back when it can. */
  adapt(raw) {
    if (!this.settings.adaptive || document.hidden || raw > 250) return;
    this.frameAvg += (raw - this.frameAvg) * 0.04; this.hold = (this.hold ?? 0) + raw; if (this.hold < 1600) return;
    if (this.frameAvg > 19.5 && this.scale > 0.56) { this.scale = Math.max(0.55, this.scale - 0.12); this.hold = 0; this.resize(); }
    else if (this.frameAvg < 14 && this.scale < 1) { this.scale = Math.min(1, this.scale + 0.06); this.hold = 0; this.resize(); }
  }
  render(scene, camera, speed = 0, dt = 0.016) { this.post.render(scene, camera, speed, dt); }
}
