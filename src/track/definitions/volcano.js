/** Volcano Run: climb, plunge, unguarded lava edges and falling rock. */
export default {
  id: 'volcano', name: 'Volcano Run', blurb: 'Unguarded lava edges and rocks from above',
  difficulty: 3, laps: 3, theme: 'volcano', seed: 44, musicKey: 'volcano',
  width: 7.8, shoulder: 2.6,
  points: [
    { x: 0, z: 176, y: 12 }, { x: 90, z: 170, y: 12.5 }, { x: 160, z: 134, y: 15 }, { x: 186, z: 66, y: 20 },
    { x: 152, z: 14, y: 25 }, { x: 100, z: 14, y: 28 }, { x: 70, z: -26, y: 31 }, { x: 90, z: -78, y: 34 },
    { x: 62, z: -132, y: 35 }, { x: 0, z: -148, y: 33 }, { x: -56, z: -118, y: 30 }, { x: -56, z: -62, y: 27 },
    { x: -98, z: -24, y: 24 }, { x: -152, z: -50, y: 21 }, { x: -194, z: -10, y: 18 }, { x: -178, z: 50, y: 15 },
    { x: -128, z: 62, y: 13.5 }, { x: -102, z: 96, y: 12.5 }, { x: -122, z: 146, y: 12 }, { x: -72, z: 178, y: 12 },
  ],
  sections: [
    { from: 3.55, to: 4.3, noWallL: true, bridge: true, sl: 1.0 },
    { from: 8.35, to: 9.35, noWallL: true, bridge: true, sl: 1.0 },
    { from: 9.4, to: 10.1, bridge: true },
    { from: 14.4, to: 15.2, noWallL: true, noWallR: true, bridge: true, sl: 0.6, sr: 0.6 },
  ],
  branches: [
    // Lava ledge: no rails, saves the hairpin
    { from: 12.35, fromLat: -4.5, to: 14.3, toLat: -4.5, factor: 0.92, w: 3.4, shoulder: 0.4, surface: 'ash', noWalls: true, nerve: 0.35,
      mid: [{ x: -138, z: -24, y: 23 }, { x: -166, z: -10, y: 21 }] },
  ],
  itemRows: [{ at: 1.3 }, { at: 4.9 }, { at: 7.6 }, { at: 11.5 }, { at: 16.4 }],
  pads: [{ at: 0.6, lat: -3 }, { at: 9.2, lat: 0, w: 5 }, { at: 6.0, lat: 3 }, { at: 12.2, lat: -3 }, { at: 15.6, lat: 0 }, { at: 19.4, lat: 3 }],
  ramps: [{ at: 9.5, lat: 0, w: 0, len: 9, h: 1.8, gap: 12 }, { at: 2.6, lat: 3, w: 6, len: 8, h: 1.8 }],
  hazards: [
    { type: 'meteor', at: 5.6, spread: 5, period: 3.4 }, { type: 'meteor', at: 7.0, spread: 5, period: 3.9, phase: 1.3 },
    { type: 'meteor', at: 10.9, spread: 5, period: 3.6, phase: 2.1 }, { type: 'meteor', at: 17.4, spread: 5, period: 3.2, phase: 0.7 },
    { type: 'geyser', at: 13.3, lat: 4.5, period: 3.8 }, { type: 'geyser', at: 18.4, lat: -4.5, period: 3.4, phase: 1.5 },
  ],
  solids: [{ type: 'rock', at: 2.1, lat: -8.6 }, { type: 'rock', at: 16.8, lat: 8.8 }],
  medals: [108, 113.5, 122],
};
