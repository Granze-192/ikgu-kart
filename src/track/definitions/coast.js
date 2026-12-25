/** Sunny Coast Circuit: wide, flowing, forgiving. */
export default {
  id: 'coast', name: 'Sunny Coast Circuit', blurb: 'Wide beach roads and long, easy drifts',
  difficulty: 1, laps: 3, theme: 'coast', seed: 11, musicKey: 'coast',
  width: 8.5, shoulder: 5,
  points: [
    { x: -40, z: 130, y: 4 }, { x: 60, z: 132, y: 4 }, { x: 140, z: 118, y: 4.5 }, { x: 192, z: 70, y: 6 },
    { x: 178, z: 12, y: 8 }, { x: 122, z: -2, y: 10 }, { x: 84, z: -38, y: 12 }, { x: 98, z: -92, y: 13 },
    { x: 60, z: -138, y: 12.5 }, { x: -4, z: -142, y: 11 }, { x: -38, z: -98, y: 9 }, { x: -18, z: -42, y: 8 },
    { x: -52, z: 2, y: 7 }, { x: -112, z: -12, y: 6 }, { x: -158, z: -52, y: 5 }, { x: -208, z: -22, y: 4.5 },
    { x: -202, z: 45, y: 4 }, { x: -150, z: 68, y: 4 }, { x: -130, z: 112, y: 4 },
  ],
  sections: [],
  branches: [
    // Over the dune: rough sand, but it skips the hilltop loop
    { from: 7.45, fromLat: -6, to: 9.75, toLat: -6, factor: 0.92, w: 4.2, shoulder: 1.2, surface: 'sand',
      mid: [{ x: 58, z: -112, y: 13.4 }, { x: 22, z: -113, y: 13.2 }, { x: -8, z: -104, y: 11 }] },
  ],
  itemRows: [{ at: 1.7 }, { at: 5.2 }, { at: 9.2 }, { at: 13.2 }, { at: 16.6 }],
  pads: [{ at: 0.9, lat: -4 }, { at: 4.75, lat: 3 }, { at: 11.0, lat: 3.5 }, { at: 12.7, lat: -3 }, { at: 17.6, lat: 3 }],
  ramps: [{ at: 2.35, lat: 0, w: 7, len: 9, h: 1.9 }, { at: 14.4, lat: 0, w: 9, len: 9, h: 2.0 }, { at: 12, branch: 0, u: 0.42, lat: 0, w: 6, len: 7, h: 1.4 }],
  hazards: [
    { type: 'crab', at: 3.4, amp: 6, speed: 0.55 }, { type: 'crab', at: 3.55, amp: 6, speed: 0.55, phase: 2.6 },
    { type: 'crab', at: 10.6, amp: 5.5, speed: 0.6 }, { type: 'crab', at: 15.6, amp: 6, speed: 0.5, phase: 1 },
  ],
  solids: [{ type: 'crate', at: 8.6, lat: -11 }, { type: 'crate', at: 6.4, lat: 11.5 }],
  medals: [110, 115, 123],
};
