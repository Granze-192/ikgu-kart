/** Original cast and garage. Stats are 1..10 and are summed driver + kart. */
export const DRIVERS = [
  { id: 'pim', name: 'Pim', kind: 'Otter', line: 'Fixes karts by thumping them', color: 0xff8a1f, accent: 0x1c4fd6, stats: { speed: 0, accel: 1, handling: 1, drift: 0, weight: -1 },
    look: { fur: 0x8a5a3c, belly: 0xf0d9b8, ears: 'round', snout: 'otter', head: [0.98, 0.94, 0.98], gear: 'goggles' } },
  { id: 'volta', name: 'Volta', kind: 'Robot', line: 'Calculates every apex twice', color: 0x23c7d9, accent: 0xffd23f, stats: { speed: 1, accel: -1, handling: 1, drift: 0, weight: 1 },
    look: { fur: 0xe9eef5, belly: 0x243049, ears: 'antenna', snout: 'visor', head: [1.05, 0.86, 0.95], gear: 'none' } },
  { id: 'nori', name: 'Nori', kind: 'Axolotl', line: 'Smiles while overtaking', color: 0xff5fa2, accent: 0x7be0c8, stats: { speed: -1, accel: 2, handling: 1, drift: 1, weight: -2 },
    look: { fur: 0xffb3cf, belly: 0xffe3ec, ears: 'gills', snout: 'wide', head: [1.16, 0.88, 0.98], gear: 'none' } },
  { id: 'cinder', name: 'Cinder', kind: 'Goat', line: 'Has never once used the brake', color: 0xe8283c, accent: 0x2a2140, stats: { speed: 1, accel: 0, handling: -1, drift: 1, weight: 0 },
    look: { fur: 0x4a4358, belly: 0xd8cfe0, ears: 'horns', snout: 'long', head: [0.88, 1.0, 0.94], gear: 'scarf' } },
  { id: 'tuff', name: 'Tuff', kind: 'Badger', line: 'Calls bumping a friendly wave', color: 0x2f9e44, accent: 0xf6c945, stats: { speed: 2, accel: -2, handling: -1, drift: 0, weight: 3 },
    look: { fur: 0x3f444f, belly: 0xf3f3ef, ears: 'round', snout: 'badger', head: [1.12, 1.0, 1.02], gear: 'cap' } },
  { id: 'quill', name: 'Quill', kind: 'Owl', line: 'Reads the track like a map', color: 0x8b4dff, accent: 0xffb347, stats: { speed: 0, accel: 0, handling: 2, drift: 0, weight: -1 },
    look: { fur: 0x9a7452, belly: 0xf1dfc0, ears: 'tufts', snout: 'beak', head: [1.06, 0.98, 1.0], gear: 'goggles' } },
  { id: 'bosco', name: 'Bosco', kind: 'Bear', line: 'Stops for snacks, still wins', color: 0x2b6cff, accent: 0xffffff, stats: { speed: 2, accel: -1, handling: -2, drift: 0, weight: 3 },
    look: { fur: 0x6f4327, belly: 0xd9a873, ears: 'round', snout: 'bear', head: [1.14, 1.04, 1.04], gear: 'helmet' } },
  { id: 'lumi', name: 'Lumi', kind: 'Lynx', line: 'Quiet until the last corner', color: 0xffc31f, accent: 0x2d9cdb, stats: { speed: 0, accel: 1, handling: 0, drift: 2, weight: -1 },
    look: { fur: 0xe3b27a, belly: 0xfff1dc, ears: 'lynx', snout: 'cat', head: [1.04, 0.92, 0.94], gear: 'scarf' } },
];

export const KARTS = [
  { id: 'pebble', name: 'Pebble', line: 'Round, honest and good at everything', stats: { speed: 6, accel: 6, handling: 6, drift: 6, weight: 5 } },
  { id: 'javelin', name: 'Javelin', line: 'Needle nose, highest top speed', stats: { speed: 8, accel: 4, handling: 5, drift: 5, weight: 5 } },
  { id: 'ruckus', name: 'Ruckus', line: 'Heavy buggy that wins every shove', stats: { speed: 7, accel: 5, handling: 4, drift: 5, weight: 8 } },
  { id: 'manta', name: 'Manta', line: 'Charges sparks faster than anything', stats: { speed: 5, accel: 7, handling: 6, drift: 8, weight: 3 } },
];

export const driverById = (id) => DRIVERS.find((d) => d.id === id) ?? DRIVERS[0];
export const kartById = (id) => KARTS.find((k) => k.id === id) ?? KARTS[0];
export const combinedStats = (driver, kart) => {
  const out = {};
  for (const k of ['speed', 'accel', 'handling', 'drift', 'weight']) out[k] = Math.max(1, Math.min(10, driver.stats[k] + kart.stats[k]));
  return out;
};

/**
 * pace: speed class for everyone. aiPace: rivals' share of it. catchUp: how hard rivals
 * push when behind. wait: how much more they ease off when far ahead of the player.
 */
export const DIFFICULTIES = [
  { id: 'easy', name: 'Easy', pace: 0.88, skill: 0.45, aiPace: 0.89, catchUp: 0.05, wait: 3.2 },
  { id: 'normal', name: 'Normal', pace: 1.0, skill: 0.72, aiPace: 0.96, catchUp: 0.05, wait: 1.7 },
  { id: 'hard', name: 'Hard', pace: 1.1, skill: 0.95, aiPace: 1.0, catchUp: 0.055, wait: 1 },
];
export const difficultyById = (id) => DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[1];
export const GP_POINTS = [12, 9, 7, 5, 4, 3, 2, 1];
