/** h('div.cls', {onclick}, child, ...) - tiny DOM builder. */
export function h(sel, props, ...kids) {
  const [tag, ...cls] = sel.split('.'), el = document.createElement(tag || 'div'); if (cls.length) el.className = cls.join(' ');
  if (props && (props.nodeType || typeof props !== 'object' || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const k in props ?? {}) { const v = props[k]; if (v == null || v === false) continue; if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'html') el.innerHTML = v; else if (k === 'style' && typeof v === 'object') for (const s in v) el.style.setProperty(s, v[s]); else if (k in el && k !== 'list' && k !== 'type') el[k] = v; else el.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat(3)) if (c != null && c !== false) el.append(c); return el;
}
/** Only touches the DOM when a value actually changes. */
export const setText = (el, t) => { if (el._t !== t) { el._t = t; el.textContent = t; } };
export const setClass = (el, c, on) => { const k = '_c' + c; if (el[k] !== on) { el[k] = on; el.classList.toggle(c, on); } };
export const setStyle = (el, p, v) => { const k = '_s' + p; if (el[k] !== v) { el[k] = v; el.style.setProperty(p, v); } };

/** Arrow-key / gamepad focus movement between [data-nav] elements inside a root. */
export class Navigator {
  constructor(input, audio) { this.root = null; this.back = null; this.audio = audio; input.onKey((e) => this.key(e)); }
  set(root, back = null, first = null) { this.root = root; this.back = back; if (root) requestAnimationFrame(() => (first ?? root.querySelector('[data-first]') ?? this.items()[0])?.focus({ preventScroll: true })); }
  items() { return this.root ? [...this.root.querySelectorAll('[data-nav]')].filter((e) => !e.disabled && e.offsetParent !== null) : []; }
  key(e) {
    if (!this.root) return; if (e.code === 'Escape') { if (this.back) { e.preventDefault(); this.audio.ui('back'); this.back(); } return; }
    const cur = document.activeElement, inRoot = this.root.contains(cur) && cur.matches('[data-nav]');
    if ((e.code === 'Enter' || e.code === 'Space') && e.pad && inRoot) { cur.click(); return; }
    const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] }[e.code]; if (!d) return; e.preventDefault();
    if (inRoot && d[0] && cur.dataset.adjust != null) { cur.dispatchEvent(new CustomEvent('adjust', { detail: d[0] })); return; }
    const list = this.items(); if (!inRoot) { list[0]?.focus(); return; } const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best = null, bs = 1e9;
    for (const el of list) { if (el === cur) continue; const b = el.getBoundingClientRect(), dx = b.left + b.width / 2 - ax, dy = b.top + b.height / 2 - ay, f = dx * d[0] + dy * d[1], s = Math.abs(dx * d[1]) + Math.abs(dy * d[0]); if (f < 6) continue; const q = f + s * 2.2; if (q < bs) { bs = q; best = el; } }
    if (best) { best.focus({ preventScroll: false }); this.audio.ui('move'); }
  }
}
