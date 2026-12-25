import { ordinal } from '../core/MathUtils.js';
import { store } from '../core/Settings.js';
import { h } from '../ui/dom.js';

/** Grand Prix ceremony. */
export class PodiumState {
  constructor(app, cup) { this.app = app; this.cup = cup; }
  enter() {
    const { app, cup } = this, top = cup.standings(), place = cup.place(), key = cup.difficulty, prev = store.cups[key]; if (!prev || place < prev) { store.cups[key] = place; store.save(); }
    app.showroom.podium(top, place); app.audio.song('podium'); const names = ['gold', 'silver', 'bronze'];
    this.root = h('div.screen.podium', h('div', h('h1', place === 1 ? 'Grand Prix winner' : place <= 3 ? `You take ${names[place - 1]}` : `You finished ${place}${ordinal(place)}`), h('p', place <= 3 ? `${cup.points[top[place - 1].driver.id]} points over four races` : `${top[0].driver.name} wins with ${cup.points[top[0].driver.id]} points. A podium needs third or better.`)), h('div.bar', h('button.btn', { 'data-nav': true, onclick: () => { app.audio.ui('ok'); app.menu(); } }, 'Main menu'), h('button.btn.go', { 'data-nav': true, 'data-first': true, onclick: () => { app.audio.ui('start'); app.grandPrix(); } }, 'Race again'))); app.ui.append(this.root); app.nav.set(this.root, () => app.menu());
  }
  exit() { this.root.remove(); this.app.nav.set(null); this.app.showroom.endPodium(); }
  update(dt) { this.app.showroom.update(dt); }
}
