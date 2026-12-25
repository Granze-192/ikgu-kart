/** Item catalogue. `weights` are [front of pack, middle, back] roulette odds. */
export const ITEMS = {
  fizz: { id: 'fizz', name: 'Fizz Can', use: 'A hard shove of speed, even off-road', color: '#ff9a1f', weights: [8, 28, 22] },
  fizz3: { id: 'fizz', count: 3, name: 'Fizz Six-Pack', use: 'Three cans, use them one by one', color: '#ff9a1f', weights: [0, 7, 22] },
  hornet: { id: 'hornet', name: 'Hornet Drone', use: 'Hunts down the racer ahead', color: '#ffd23f', weights: [0, 22, 15] },
  melon: { id: 'melon', name: 'Boom Melon', use: 'Lobbed fruit with a wide blast. Hold S to throw it back', color: '#39c26d', weights: [12, 15, 10] },
  bubble: { id: 'bubble', name: 'Bubble Guard', use: 'Soaks up one hit for ten seconds', color: '#5fd4ff', weights: [30, 12, 6] },
  goo: { id: 'goo', name: 'Goo Jar', use: 'Drops a puddle that robs speed', color: '#b14cff', weights: [32, 9, 2] },
  orbs: { id: 'orbs', name: 'Guard Discs', use: 'Three circling discs that block hits, or fire them', color: '#ff4f6d', weights: [16, 14, 8] },
  prism: { id: 'prism', name: 'Prism Core', use: 'Untouchable and faster for seven seconds', color: '#ffffff', weights: [0, 2, 17] },
};
export const ITEM_IDS = ['fizz', 'hornet', 'melon', 'bubble', 'goo', 'orbs', 'prism'];

export function rollItem(fraction, rng) {
  const f = fraction * 2, a = Math.min(1, Math.floor(f)), t = f - a;
  let total = 0;
  const w = Object.values(ITEMS).map((it) => { const x = it.weights[a] * (1 - t) + it.weights[a + 1] * t; total += x; return [it, x]; });
  let r = rng.next() * total;
  for (const [it, x] of w) if ((r -= x) <= 0) return it;
  return ITEMS.fizz;
}
