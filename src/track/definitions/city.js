/** Neon City Rush: elevated expressway with tight right-angles and an overpass. */
export default {
  id: 'city', name: 'Neon City Rush', blurb: 'Square corners, high above the traffic',
  difficulty: 2, laps: 3, theme: 'city', seed: 22, musicKey: 'city',
  width: 8, shoulder: 1.6,
  points: [
    { x: 0, z: 150, y: 30 }, { x: 76, z: 150, y: 30 }, { x: 144, z: 150, y: 30 }, { x: 161, z: 133, y: 30 },
    { x: 162, z: 68, y: 29 }, { x: 161, z: 0, y: 27 }, { x: 144, z: -18, y: 26 }, { x: 84, z: -18, y: 25 },
    { x: 0, z: -18, y: 24 }, { x: -64, z: -18, y: 24 }, { x: -80, z: -34, y: 25 }, { x: -80, z: -99, y: 27 },
    { x: -64, z: -116, y: 28 }, { x: -8, z: -118, y: 30 }, { x: 32, z: -118, y: 32 }, { x: 49, z: -101, y: 34 },
    { x: 49, z: -38, y: 38 }, { x: 49, z: 31, y: 38 }, { x: 32, z: 48, y: 37 }, { x: -24, z: 48, y: 36 },
    { x: -80, z: 48, y: 35 }, { x: -145, z: 49, y: 33.5 }, { x: -162, z: 66, y: 32.5 }, { x: -163, z: 132, y: 31 },
    { x: -145, z: 150, y: 30 }, { x: -74, z: 151, y: 30 },
  ],
  sections: [{ from: 7.7, to: 9, tunnel: true }],
  branches: [
    // Sky lane: a narrow connector that cuts the big west corner
    { from: 19.75, fromLat: -4.5, to: 22.8, toLat: -4.5, factor: 1, w: 3.3, shoulder: 0.5, surface: 'neon',
      mid: [{ x: -106, z: 66, y: 34.6 }, { x: -140, z: 92, y: 32.6 }] },
  ],
  itemRows: [{ at: 1.5 }, { at: 6.95 }, { at: 12.9 }, { at: 18.8 }, { at: 24.5 }],
  pads: [{ at: 0.7, lat: 3 }, { at: 4.0, lat: -3.5 }, { at: 8.1, lat: 3 }, { at: 11.0, lat: 0 }, { at: 16.0, lat: 3 }, { at: 25.3, lat: -3 }],
  ramps: [{ at: 16.45, lat: 0, w: 8, len: 9, h: 2.1 }, { at: 4.35, lat: -3.5, w: 6, len: 8, h: 1.8 }],
  hazards: [
    { type: 'gate', at: 8.6, period: 3.2 }, { type: 'gate', at: 25.7, period: 3.6, phase: 1.2 },
    { type: 'bot', at: 13.4, amp: 5.5, speed: 0.7 }, { type: 'bot', at: 20.6, amp: 5.5, speed: 0.8, phase: 2 },
  ],
  solids: [], medals: [122, 128, 137],
};
