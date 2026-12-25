import '@fontsource/dela-gothic-one/latin-400.css';
import '@fontsource/kanit/latin-500.css'; import '@fontsource/kanit/latin-600.css'; import '@fontsource/kanit/latin-700.css'; import '@fontsource/kanit/latin-600-italic.css';
import './ui/style.css';
import { AudioEngine } from './audio/AudioEngine.js';
import { Engine } from './core/Engine.js';
import { Input } from './core/Input.js';
import { store } from './core/Settings.js';
import { initPhysics } from './physics/PhysicsWorld.js';
import { Championship } from './states/Championship.js';
import { MenuState } from './states/MenuState.js';
import { PodiumState } from './states/PodiumState.js';
import { RaceState } from './states/RaceState.js';
import { Showroom } from './states/Showroom.js';
import { TRACKS } from './track/definitions/index.js';
import { Navigator, h } from './ui/dom.js';
import { LOGO_MARK } from './ui/icons.js';
import { makePortraits } from './ui/portraits.js';

const paint = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));

/** Application shell: owns the services and switches between game states. */
class App {
  constructor() { this.root = document.getElementById('app'); this.ui = h('div', { id: 'ui' }); this.loadText = h('b', 'Warming up'); this.loadSub = h('p'); this.loader = h('div.loading', h('div', { html: LOGO_MARK }), this.loadText, this.loadSub); this.root.append(this.ui, this.loader); this.knownItems = new Set(); this.state = null; }

  async boot() {
    try {
      await Promise.all([document.fonts.load('60px "Dela Gothic One"'), document.fonts.load('italic 600 40px Kanit'), document.fonts.load('600 20px Kanit')]).catch(() => {}); await initPhysics();
      this.audio = new AudioEngine(store.settings); this.input = new Input(); this.nav = new Navigator(this.input, this.audio); this.engine = new Engine(this.root, store.settings); this.portraits = makePortraits(this.engine.renderer); this.showroom = new Showroom(this.engine);
      this.engine.onResize = (a) => this.state?.resize?.(a); this.engine.tick = (dt) => { if (!this.busy) { if (!(this.state instanceof RaceState)) this.input.poll(); this.state?.update(dt); } };
      await this.set(new MenuState(this));
    } catch (e) { console.error(e); this.loadText.textContent = 'Sparkwheel could not start'; this.loadSub.textContent = /webgl/i.test(e.message) ? 'This browser has no WebGL. Turn on hardware acceleration or try another desktop browser.' : e.message; }
  }
  async set(next, text) {
    if (this.busy) return; this.busy = true; if (text) { this.loadText.textContent = text; this.loadSub.textContent = TIPS[Math.floor(Math.random() * TIPS.length)]; this.loader.classList.remove('off'); await paint(); }
    this.state?.exit(); this.state = next; next.enter(); this.engine.post.setTheme(next.view?.theme ?? 'garage'); if (!next.view) this.engine.renderer.toneMappingExposure = this.showroom.sky.preset.exposure; this.busy = false; await paint(); this.loader.classList.add('off'); this.engine.last = performance.now();
  }
  menu() { return this.set(new MenuState(this), this.state instanceof RaceState ? 'Back to the paddock' : null); }
  race(cfg) { return this.set(new RaceState(this, cfg), cfg.track.name); }
  grandPrix() { const cup = new Championship(store.loadout, store.settings.difficulty); return this.race({ mode: 'race', track: cup.track, difficulty: cup.difficulty, cup }); }
  podium(cup) { return this.set(new PodiumState(this, cup), 'Polishing the trophy'); }
  nextTrack(t) { return TRACKS[(TRACKS.indexOf(t) + 1) % TRACKS.length]; }
}
const TIPS = ['Steer into the corner while drifting to charge sparks faster.', 'Jump at the lip of a ramp for a trick boost when you land.', 'Tuck in behind another kart for a moment to catch a slipstream.', 'Guard Discs block a Hornet Drone. So does a Bubble Guard.', 'A Fizz Can hardly slows down off-road. Use it to cut a corner.', 'Every track has a shortcut. It is quickest with a boost in hand.', 'A small jump clears a Goo puddle.', 'Hold S while pressing E to throw an item behind you.'];

const app = new App(); app.boot(); if (import.meta.env.DEV) window.app = app;
