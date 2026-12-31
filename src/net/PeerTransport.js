import { Peer } from 'peerjs';

/**
 * Browser-to-browser transport. PeerJS's public server only introduces the
 * players to each other; race traffic then flows directly between them.
 */
const PREFIX = 'sparkwheel-1-', LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const cleanCode = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (v) => LETTERS[v % LETTERS.length]).join('');

const MESSAGES = {
  'peer-unavailable': 'No room with that code. Check the letters, and that the room is still open.',
  'browser-incompatible': 'This browser cannot make online connections. Try Chrome, Edge or Firefox.',
  network: 'Could not reach the meeting server. Check your internet connection and try again.',
};
const text = (e) => MESSAGES[e?.type] ?? (['server-error', 'socket-error', 'socket-closed', 'ssl-unavailable'].includes(e?.type) ? MESSAGES.network : 'The connection failed. Try again.');
/** Claude's artifact viewer blocks WebSocket and WebRTC, so rooms can never work there. */
export const sandboxed = /(^|\.)claudeusercontent\.com$/.test(globalThis.location?.hostname ?? '');
export const canConnect = () => typeof RTCPeerConnection === 'function';

/** A different PeerJS server can be set for testing or self-hosting: window.SPARKWHEEL_PEER = { host, port, path } */
const options = () => ({ debug: 0, ...(globalThis.SPARKWHEEL_PEER ?? {}) });

function wrap(c) {
  const conn = { id: c.peer, onData: null, onClose: null, send: (d) => c.send(d), close: () => c.close() }; let done = false;
  const close = () => { if (!done) { done = true; conn.onClose?.(); } };
  c.on('data', (d) => conn.onData?.(d)); c.on('close', close); c.on('error', close); c.on('iceStateChanged', (s) => { if (s === 'failed' || s === 'closed') close(); });
  return conn;
}
const keepAlive = (peer) => peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => { try { if (!peer.destroyed && peer.disconnected) peer.reconnect(); } catch { /* retried on the next event */ } }, 2000); });

export function openRoom(onJoin, attempt = 0) {
  if (!canConnect()) return Promise.reject(new Error(MESSAGES['browser-incompatible']));
  return new Promise((resolve, reject) => {
    const code = newCode(), peer = new Peer(PREFIX + code, options()); let ok = false;
    const fail = (e) => { if (ok) return; clearTimeout(t); peer.destroy(); if (e?.type === 'unavailable-id' && attempt < 4) resolve(openRoom(onJoin, attempt + 1)); else reject(new Error(text(e))); };
    const t = setTimeout(() => fail({ type: 'network' }), 15000);
    peer.on('error', fail); peer.on('open', () => { if (ok) return; ok = true; clearTimeout(t); keepAlive(peer); resolve({ code, close: () => peer.destroy() }); });
    peer.on('connection', (c) => c.on('open', () => onJoin(wrap(c))));
  });
}

export function joinRoom(code) {
  if (!canConnect()) return Promise.reject(new Error(MESSAGES['browser-incompatible']));
  return new Promise((resolve, reject) => {
    const peer = new Peer(options()); let ok = false;
    const fail = (e) => { if (ok) return; ok = true; clearTimeout(t); peer.destroy(); reject(new Error(typeof e === 'string' ? e : text(e))); };
    const t = setTimeout(() => fail('The room did not answer. One of your networks may be blocking direct connections; a phone hotspot often works.'), 20000);
    peer.on('error', fail);
    peer.on('open', () => { const c = peer.connect(PREFIX + code, { reliable: false, serialization: 'raw' }); c.on('open', () => { if (ok) return; ok = true; clearTimeout(t); keepAlive(peer); const conn = wrap(c), close = conn.close; conn.close = () => { close(); peer.destroy(); }; resolve(conn); }); c.on('error', fail); });
  });
}
