/** Mystic Forest: rolling dirt lanes, a ravine with plank bridges, bouncy fungi. */
export default {
  id: 'forest', name: 'Mystic Forest', blurb: 'Rolling lanes, plank bridges and springy mushrooms',
  difficulty: 2, laps: 3, theme: 'forest', seed: 33, musicKey: 'forest',
  width: 7.6, shoulder: 4,
  points: [
    { x: -164, z: -60, y: 6 }, { x: -164, z: 20, y: 7 }, { x: -142, z: 86, y: 10 }, { x: -86, z: 116, y: 13 },
    { x: -32, z: 92, y: 14 }, { x: -12, z: 36, y: 12 }, { x: 30, z: 4, y: 11 }, { x: 78, z: 28, y: 13 },
    { x: 92, z: 86, y: 15 }, { x: 132, z: 126, y: 17 }, { x: 188, z: 100, y: 17 }, { x: 196, z: 40, y: 16 },
    { x: 182, z: -20, y: 15.5 }, { x: 172, z: -80, y: 14 }, { x: 126, z: -118, y: 12 }, { x: 76, z: -92, y: 10 },
    { x: 34, z: -62, y: 9 }, { x: -18, z: -78, y: 8 }, { x: -48, z: -128, y: 7 }, { x: -102, z: -152, y: 6 },
    { x: -152, z: -122, y: 6 },
  ],
  sections: [
    { from: 11.15, to: 12.75, bridge: true, surf: 'wood', w: 6, sl: 0.4, sr: 0.4 },
    { from: 4.45, to: 5.35, bridge: true, surf: 'wood', w: 6.4, sl: 0.4, sr: 0.4 },
  ],
  branches: [
    // Hollow-log cut through the inside of the western sweep
    { from: 2.0, fromLat: -5, to: 3.95, toLat: -5, factor: 0.92, w: 3.8, shoulder: 0.6, surface: 'moss',
      mid: [{ x: -116, z: 87, y: 11.6 }, { x: -78, z: 93, y: 13 }] },
  ],
  itemRows: [{ at: 1.3 }, { at: 5.9 }, { at: 9.0 }, { at: 13.4 }, { at: 17.4 }],
  pads: [{ at: 0.8, lat: 3 }, { at: 8.6, lat: 2 }, { at: 11.0, lat: 0 }, { at: 16.2, lat: -3 }, { at: 19.6, lat: 2.5 }],
  ramps: [{ at: 7.75, lat: 0, w: 8, len: 9, h: 2 }, { at: 16.5, lat: -2, w: 7, len: 8, h: 1.8 }],
  hazards: [
    { type: 'log', at: 14.5, amp: 5.5, speed: 0.5 }, { type: 'log', at: 1.85, amp: 5, speed: 0.55, phase: 1.5 },
    { type: 'mushroom', at: 9.75, lat: -4.4 }, { type: 'mushroom', at: 9.85, lat: 4 }, { type: 'mushroom', at: 18.5, lat: 1 },
    { type: 'mushroom', at: 6.5, lat: -5 },
  ],
  solids: [
    { type: 'stump', at: 6.9, lat: 9.6 }, { type: 'rock', at: 15.5, lat: -9.2 }, { type: 'rock', at: 19.2, lat: 9.4 },
    { type: 'stump', at: 3.4, lat: -9.4 },
  ],
  medals: [116.5, 121.5, 130],
};
