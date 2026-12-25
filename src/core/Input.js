/** Keyboard plus standard gamepad, merged into one control state. */
const MAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'drift', ShiftRight: 'drift', Space: 'jump', KeyE: 'item', KeyQ: 'back', KeyR: 'reset' };
export class Input {
  constructor() {
    this.held = {}; this.pressed = new Set(); this.pad = null; this.prevPad = {}; this.listeners = []; this.capture = false;
    addEventListener('keydown', (e) => {
      if (e.target?.closest?.('input,select,textarea') && e.code !== 'Escape') return;
      const a = MAP[e.code]; if (this.capture && (a || e.code === 'Tab')) e.preventDefault();
      if (e.repeat) return; if (a) { this.held[a] = true; this.pressed.add(a); } for (const l of [...this.listeners]) l(e);
    });
    addEventListener('keyup', (e) => { const a = MAP[e.code]; if (a) this.held[a] = false; });
    addEventListener('blur', () => { this.held = {}; }); document.addEventListener('visibilitychange', () => { this.held = {}; });
  }
  onKey(fn) { this.listeners.push(fn); return () => { this.listeners = this.listeners.filter((l) => l !== fn); }; }
  clear() { this.pressed.clear(); }
  poll() {
    const p = [...(navigator.getGamepads?.() ?? [])].find((g) => g && g.connected && g.mapping === 'standard'); this.pad = p ?? null; this.padPressed = {}; if (!p) return;
    const b = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, back: 8, start: 9, up: 12, down: 13, left: 14, right: 15 }; const now = {};
    for (const k in b) now[k] = p.buttons[b[k]]?.pressed; now.left ||= p.axes[0] < -0.6; now.right ||= p.axes[0] > 0.6; now.up ||= p.axes[1] < -0.6; now.down ||= p.axes[1] > 0.6;
    for (const k in now) if (now[k] && !this.prevPad[k]) this.padPressed[k] = true; this.prevPad = now;
    const code = { a: 'Enter', b: 'Escape', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', start: 'Escape' }; if (!this.capture || this.padPressed.start) for (const k in this.padPressed) if (code[k] && (!this.capture || k === 'start')) for (const l of [...this.listeners]) l({ code: code[k], preventDefault() {}, pad: true });
  }
  /** Writes the current controls into a kart. */
  drive(k) {
    const h = this.held, i = k.input, p = this.pad; let steer = (h.right ? 1 : 0) - (h.left ? 1 : 0), th = h.up ? 1 : 0, br = h.down ? 1 : 0, dr = !!h.drift, back = !!h.back;
    if (p) { const x = Math.abs(p.axes[0]) > 0.14 ? p.axes[0] : 0; if (!steer) steer = x; th = Math.max(th, p.buttons[7]?.value ?? 0, p.buttons[0]?.pressed ? 1 : 0); br = Math.max(br, p.buttons[6]?.value ?? 0); dr ||= p.buttons[5]?.pressed; back ||= p.buttons[3]?.pressed; if (this.padPressed.b) this.pressed.add('jump'); if (this.padPressed.x || this.padPressed.lb) this.pressed.add('item'); }
    i.steer = steer; i.throttle = th; i.brake = br; i.drift = dr; i.lookBack = back;
    if (this.pressed.has('jump')) i.jump = true; if (this.pressed.has('item')) { i.item = true; i.itemBack = br > 0.3 || back; }
    const reset = this.pressed.has('reset'); this.pressed.clear(); return { reset };
  }
}
