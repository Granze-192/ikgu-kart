import { store } from '../core/Settings.js';
import { h } from './dom.js';

export const CONTROLS = [['W', '↑', 'Accelerate'], ['S', '↓', 'Brake, then reverse'], ['A', '←', 'Steer left'], ['D', '→', 'Steer right'], ['Shift', null, 'Hold while steering to drift'], ['Space', null, 'Jump, or trick off a ramp'], ['E', null, 'Use item (hold S to throw back)'], ['Q', null, 'Look behind'], ['R', null, 'Put the kart back on track'], ['Esc', null, 'Pause']];
export const controlsList = () => h('div.keys', CONTROLS.flatMap(([a, b, t]) => [h('div', h('kbd', a), b && h('kbd', b)), h('span', t)]));

/** Shared by the main menu and the pause menu. */
export function settingsPanel(app, close, inRace = false) {
  const s = store.settings, save = () => { store.save(); app.audio.applyVolumes(); };
  const range = (k) => { const e = h('input', { type: 'range', min: 0, max: 100, step: 5, 'data-nav': true, 'data-adjust': true, 'aria-label': k }); e.value = Math.round(s[k] * 100); const paint = () => e.style.setProperty('--v', e.value + '%'); paint(); const set = () => { s[k] = e.value / 100; paint(); save(); }; e.addEventListener('input', set); e.addEventListener('change', () => app.audio.ui('tick')); e.addEventListener('adjust', (d) => { e.value = +e.value + d.detail * 5; set(); app.audio.ui('tick'); }); return e; };
  const seg = (k, opts, fn) => { const box = h('span.seg'); box.append(...opts.map(([v, t]) => h('button' + (s[k] === v ? '.on' : ''), { 'data-nav': true, onclick: (e) => { s[k] = v; box.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === e.currentTarget)); app.audio.ui('tick'); save(); fn?.(v); } }, t))); return box; };
  const sw = (k, fn) => { const e = h('button.sw', { 'data-nav': true, role: 'switch', 'aria-checked': String(s[k]), 'aria-label': k, onclick: () => { s[k] = !s[k]; e.setAttribute('aria-checked', String(s[k])); app.audio.ui('tick'); save(); fn?.(s[k]); } }); return e; };
  const row = (t, c) => h('div.opt', h('span', t), c); let armed = false; const wipe = h('button.btn', { 'data-nav': true, onclick: () => { if (!armed) { armed = true; wipe.textContent = 'Press again to erase'; return; } store.reset(); wipe.textContent = 'Records erased'; wipe.disabled = true; } }, 'Erase records');
  return h('div.sheet.settings', h('h1', 'Settings'), h('div.cols',
    h('div', h('h2', 'Sound'), row('Master', range('master')), row('Music', range('music')), row('Effects', range('sfx')), h('h2', 'Graphics'), row('Quality', seg('quality', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], () => app.engine.applyQuality())), row('Hold 60 fps', sw('adaptive', () => { app.engine.scale = 1; app.engine.resize(); })), row('Show frame rate', sw('showFps')), inRace && h('p.hint', 'Shadow and foliage detail change from the next race.'), h('h2', 'Camera'), row('Distance', seg('cameraDistance', [['near', 'Near'], ['normal', 'Normal'], ['far', 'Far']])), row('Shake', sw('cameraShake')), row('Drift tilt', sw('cameraTilt')), row('Speed effects', sw('speedEffects'))),
    h('div', h('h2', 'Controls'), controlsList())),
    h('div.foot', inRace ? h('span') : wipe, h('button.btn.go', { 'data-nav': true, 'data-first': true, onclick: () => { app.audio.ui('ok'); close(); } }, 'Done')));
}
