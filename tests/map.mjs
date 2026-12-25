// Dev tool: draws each track layout to an SVG and prints geometry checks.
import { writeFileSync } from 'node:fs';
import { TRACKS } from '../src/track/definitions/index.js';
import { Track } from '../src/track/Track.js';
let out = '', ox = 0;
for (const def of TRACKS) {
  const t = new Track(def), m = t.main;
  let kmax = 0, at = 0, slope = 0;
  for (let i = 0; i < m.count; i++) { if (Math.abs(m.k[i]) > kmax) { kmax = Math.abs(m.k[i]); at = m.ctrl[i]; } slope = Math.max(slope, Math.abs(m.ty[i])); }
  let close = [];
  for (let i = 0; i < m.count; i += 4) for (let j = i + 50; j < m.count; j += 4) {
    if (m.count - j + i < 50) continue;
    const d = Math.hypot(m.px[i] - m.px[j], m.pz[i] - m.pz[j]);
    if (d < m.halfR(i) + m.halfR(j) + 3 && Math.abs(m.py[i] - m.py[j]) < 7) close.push(`${m.ctrl[i].toFixed(1)}~${m.ctrl[j].toFixed(1)}(${d.toFixed(0)}m,dy${(m.py[i] - m.py[j]).toFixed(1)})`);
  }
  console.log(def.id, 'len', t.length.toFixed(0), 'minR', (1 / kmax).toFixed(1), '@', at.toFixed(1), 'maxSlope', slope.toFixed(2), 'cps', t.checkpointCount, 'conflicts', close.slice(0, 4).join(' '));
  for (const b of t.branches) { let bk = 0; for (const k of b.path.k) bk = Math.max(bk, Math.abs(k)); console.log('  branch len', b.path.length.toFixed(0), 'main span', b.span.toFixed(0), 'minR', (1 / bk).toFixed(1)); }
  const pl = (p, w, c) => { let d = ''; for (let i = 0; i < p.count; i += 2) d += `${i ? 'L' : 'M'}${(p.px[i] + 230 + ox).toFixed(1)},${(p.pz[i] + 200).toFixed(1)}`; return `<path d="${d}${p.closed ? 'Z' : ''}" fill="none" stroke="${c}" stroke-width="${w}"/>`; };
  out += pl(m, 2 * (def.width + def.shoulder), '#9a8') + pl(m, 2 * def.width, '#445');
  for (const b of t.branches) out += pl(b.path, 2 * b.def.w, '#c84');
  def.points.forEach((p, i) => { out += `<circle cx="${p.x + 230 + ox}" cy="${p.z + 200}" r="3" fill="red"/><text x="${p.x + 236 + ox}" y="${p.z + 200}" font-size="13">${i}</text>`; });
  for (const i of t.itemBoxes) out += `<circle cx="${i.pos.x + 230 + ox}" cy="${i.pos.z + 200}" r="2" fill="cyan"/>`;
  for (const p of t.pads) { const q = p.path.at(p.s, p.lat); out += `<circle cx="${q.x + 230 + ox}" cy="${q.z + 200}" r="3" fill="lime"/>`; }
  for (const p of t.ramps) { const q = p.path.at(p.s, p.lat); out += `<circle cx="${q.x + 230 + ox}" cy="${q.z + 200}" r="4" fill="yellow"/>`; }
  for (const h of t.hazardDefs) { const q = t.main.at(h.s, h.lat ?? 0); out += `<circle cx="${q.x + 230 + ox}" cy="${q.z + 200}" r="4" fill="magenta"/>`; }
  ox += 460;
}
writeFileSync(process.argv[2] ?? '/tmp/maps.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ox} 420"><rect width="100%" height="100%" fill="#fff"/>${out}</svg>`);
