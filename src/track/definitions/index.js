import coast from './coast.js';
import city from './city.js';
import forest from './forest.js';
import volcano from './volcano.js';
export const TRACKS = [coast, city, forest, volcano];
export const trackById = (id) => TRACKS.find((t) => t.id === id) ?? TRACKS[0];
