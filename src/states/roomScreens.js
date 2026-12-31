import { store } from '../core/Settings.js';
import { DIFFICULTIES, driverById, kartById } from '../data/roster.js';
import { MAX_PLAYERS, Room, cleanName } from '../net/Room.js';
import { cleanCode, joinRoom, openRoom, sandboxed } from '../net/PeerTransport.js';
import { TRACKS, trackById } from '../track/definitions/index.js';
import { h } from '../ui/dom.js';

const hex = (c) => '#' + c.toString(16).padStart(6, '0');
export const inviteCode = () => cleanCode(/^#join-([A-Za-z0-9]{5})$/.exec(location.hash)?.[1]);
const inviteLink = (code) => `${location.href.split('#')[0]}#join-${code}`;

/** Create or join. `this` is the MenuState. */
export function onlineScreen(menu, message = '') {
  const { app } = menu; if (app.room) return roomScreen(menu); app.showroom.setView('away'); let busy = false;
  const name = h('input.field', { maxLength: 14, value: store.name, placeholder: 'Your name', autocomplete: 'off', spellcheck: false, 'data-nav': true, 'aria-label': 'Your name' }), code = h('input.field.code', { maxLength: 5, value: inviteCode(), placeholder: 'CODE', autocomplete: 'off', spellcheck: false, 'data-nav': true, 'aria-label': 'Room code' }), note = h('p.note-line', { role: 'status' }, message || (sandboxed ? 'Rooms do not work in this preview, because it blocks connections to other players. Open the game from its own web link.' : ''));
  code.addEventListener('input', () => { code.value = cleanCode(code.value); });
  const say = (t) => { note.textContent = t; }, me = () => { const n = cleanName(name.value); if (!name.value.trim()) { say('Type your name first, so the others know who you are.'); name.focus(); return null; } store.name = n; store.save(); return { name: n, ...store.loadout }; };
  const work = async (text, fn) => { if (busy) return; busy = true; buttons.forEach((b) => { b.disabled = true; }); say(text); try { const room = await fn(); if (menu.gone) { room.leave(); return; } app.enterRoom(room); roomScreen(menu); } catch (e) { if (!menu.gone) say(e.message); } busy = false; buttons.forEach((b) => { b.disabled = false; }); };
  const create = () => { const m = me(); if (!m) return; app.audio.ui('ok'); work('Opening a room', async () => { const room = new Room(m, true); room.server = await openRoom((c) => room.accept(c)); room.code = room.server.code; return room; }); };
  const join = () => { const m = me(); if (!m) return; const c = cleanCode(code.value); if (c.length !== 5) { say('A room code has five letters or numbers.'); code.focus(); return; } app.audio.ui('ok'); work('Joining the room', async () => Room.enter(await joinRoom(c), m)); };
  const buttons = [h('button.btn.go', { 'data-nav': true, onclick: create }, 'Create a room'), h('button.btn.dark', { 'data-nav': true, onclick: join }, 'Join')]; if (sandboxed) buttons.forEach((b) => { b.disabled = true; }); code.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !sandboxed) join(); }); name.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !sandboxed) (code.value ? join : create)(); });
  const back = () => { if (location.hash) history.replaceState(null, '', location.href.split('#')[0]); menu.home(); };
  menu.swap(h('div.screen.dim', h('div.sheet.online', h('h1', 'Race your friends'), h('label.stack', h('span', 'Your name'), name), h('div.two', h('div', h('h2', 'Start a room'), h('p', 'You get a code and a link to send. Up to eight people, and bots fill the empty seats.'), buttons[0]), h('div', h('h2', 'Join a room'), h('p', 'Type the code your friend sent you.'), h('div.joinrow', code, buttons[1]))), note, h('div.foot', h('button.btn', { 'data-nav': true, onclick: menu.click(back, 'back') }, 'Back')))), back, sandboxed ? null : !store.name ? name : code.value ? buttons[1] : buttons[0]);
}

export function roomScreen(menu) {
  const { app } = menu, { room } = app; if (!room) return onlineScreen(menu); app.showroom.setView('away'); menu.onRoom = null; const host = room.isHost, leave = () => app.leaveRoom();
  const list = h('div.crew'), set = h('div.setup'), status = h('p.note-line', { role: 'status' }), go = host ? h('button.btn.go', { 'data-nav': true, 'data-first': true, onclick: () => { app.audio.ui('start'); room.startRace(); } }, 'Start race') : null;
  const copy = h('button.btn.dark', { 'data-nav': true, onclick: async () => { const link = inviteLink(room.code); app.audio.ui('ok'); try { await navigator.clipboard.writeText(link); copy.textContent = 'Link copied'; } catch { url.hidden = false; url.focus(); url.select(); copy.textContent = 'Copy it from here'; } setTimeout(() => { copy.textContent = 'Copy invite link'; }, 2200); } }, 'Copy invite link'), url = h('input.field.url', { readOnly: true, hidden: true, value: inviteLink(room.code), 'aria-label': 'Invite link' });
  const draw = () => {
    const d = room.data; list.replaceChildren(...Array.from({ length: MAX_PLAYERS }, (_, i) => { const p = d.players[i]; if (!p) return h('div.seat.empty', h('span', d.bots ? 'Bot' : 'Empty seat')); const v = driverById(p.driver), ping = room.ping(p.id); return h('div.seat' + (p.id === room.id ? '.me' : ''), { style: { '--c': hex(v.color) } }, h('img', { src: app.portraits[v.id], alt: '' }), h('div', h('b', p.name), h('span', `${v.name}, ${kartById(p.kart).name}`)), h('em', p.points ? `${p.points} ${p.points === 1 ? 'pt' : 'pts'}` : i === 0 ? 'Host' : ping != null ? `${ping} ms` : '')); }));
    if (host && !set.childElementCount) set.append(h('div.opt', h('span', 'Track'), menu.seg([['random', 'Random'], ...TRACKS.map((t) => [t.id, t.name.split(' ').slice(0, 2).join(' ').replace('Sunny Coast', 'Coast').replace('Neon City', 'City').replace('Mystic Forest', 'Forest').replace('Volcano Run', 'Volcano')])], d.track, (v) => room.configure({ track: v }))), h('div.opt', h('span', 'Speed and bots'), menu.seg(DIFFICULTIES.map((x) => [x.id, x.name]), d.difficulty, (v) => room.configure({ difficulty: v }))), h('div.opt', h('span', 'Empty seats'), menu.seg([[true, 'Bots'], [false, 'Leave empty']], d.bots, (v) => room.configure({ bots: v }))));
    else if (!host) set.replaceChildren(h('p', `Track: ${d.track === 'random' ? 'random' : trackById(d.track).name}. Level: ${DIFFICULTIES.find((x) => x.id === d.difficulty)?.name ?? 'Normal'}. ${d.bots ? 'Bots fill the empty seats.' : 'No bots.'}`));
    status.textContent = d.phase === 'race' && !room.race ? 'A race is on. You join the next one.' : d.phase === 'results' ? 'Looking at the results.' : host ? (d.players.length > 1 ? `${d.players.length} players here. Start when everyone is ready.` : 'Send the link or the code to your friends.') : `Waiting for ${room.host?.name ?? 'the host'} to start.`;
  };
  const garage = h('button.btn', { 'data-nav': true, onclick: menu.click(() => menu.garage(() => { room.updateMe({ ...store.loadout }); roomScreen(menu); })) }, 'Change kart');
  menu.swap(h('div.screen.dim', h('div.sheet.roomcard', h('div.roomhead', h('div', h('h1', 'Room'), h('div.bigcode', { 'aria-label': `Room code ${room.code.split('').join(' ')}` }, room.code)), h('div.invite', copy, url)), list, set, status, h('div.foot', h('button.btn', { 'data-nav': true, onclick: menu.click(leave, 'back') }, host ? 'Close room' : 'Leave room'), h('div.pair', garage, go)))), null, go ?? garage); draw(); menu.onRoom = draw; clearInterval(menu.roomTimer); menu.roomTimer = setInterval(() => menu.onRoom?.(), 2000);
}
