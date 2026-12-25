/** Minimal synchronous event bus. The simulation emits; view, audio and UI listen. */
export class EventBus {
  constructor() { this.map = new Map(); }
  on(type, fn) {
    if (!this.map.has(type)) this.map.set(type, []);
    this.map.get(type).push(fn);
    return () => {
      const l = this.map.get(type);
      const i = l ? l.indexOf(fn) : -1;
      if (i >= 0) l.splice(i, 1);
    };
  }
  emit(type, data) {
    const l = this.map.get(type);
    if (l) for (let i = 0; i < l.length; i++) l[i](data);
  }
  clear() { this.map.clear(); }
}
