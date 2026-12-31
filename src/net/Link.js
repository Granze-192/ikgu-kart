/**
 * One connection to one peer. The channel underneath may deliver out of order,
 * so commands carry a sequence number and are replayed in order, while kart
 * states (binary) and clock pings go through immediately.
 */
export const now = () => performance.now();
const DEAD_AFTER = 15000;

export class Link {
  constructor(conn) {
    this.conn = conn; this.out = 0; this.next = 0; this.waiting = new Map(); this.seen = now(); this.rtt = null; this.offset = 0; this.open = true;
    this.onCommand = null; this.onState = null; this.onClose = null;
    conn.onData = (d) => this.receive(d); conn.onClose = () => this.end();
    this.timer = setInterval(() => this.beat(), 1000); this.beat();
  }
  command(o) { if (this.open) this.raw(JSON.stringify({ ...o, n: this.out++ })); }
  state(buffer) { if (this.open) this.raw(buffer); }
  raw(d) { try { this.conn.send(d); } catch { /* the close handler deals with it */ } }
  beat() {
    if (!this.open) return;
    if (now() - this.seen > DEAD_AFTER) { this.end(); return; }
    this.raw(JSON.stringify({ ping: now() }));
  }
  receive(d) {
    if (!this.open) return; this.seen = now();
    if (typeof d !== 'string') { const b = d instanceof ArrayBuffer ? d : d?.buffer instanceof ArrayBuffer ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : null; if (b) this.onState?.(b); return; }
    let m; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m !== 'object') return;
    if (m.ping != null) { this.raw(JSON.stringify({ pong: m.ping, at: now() })); return; }
    if (m.pong != null) { this.clock(m.pong, m.at); return; }
    if (typeof m.n !== 'number' || m.n < this.next) return;
    this.waiting.set(m.n, m);
    while (this.waiting.has(this.next)) { const x = this.waiting.get(this.next); this.waiting.delete(this.next); this.next++; this.onCommand?.(x); if (!this.open) return; }
  }
  /** offset = peer clock minus ours. The quickest recent round trip is the most trustworthy. */
  clock(sent, theirs) {
    const t = now(), rtt = t - sent; if (!(rtt >= 0) || typeof theirs !== 'number') return;
    this.samples = [...(this.samples ?? []), { rtt, offset: theirs + rtt / 2 - t }].slice(-12);
    const best = this.samples.reduce((a, b) => (b.rtt < a.rtt ? b : a)); this.offset = best.offset; this.rtt = best.rtt;
  }
  end() { if (!this.open) return; this.open = false; clearInterval(this.timer); try { this.conn.close(); } catch { /* already gone */ } this.onClose?.(); }
}
