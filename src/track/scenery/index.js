import { Scenery } from './Scenery.js';
import { buildCoast } from './coast.js';
import { buildCity } from './city.js';
import { buildForest } from './forest.js';
import { buildVolcano } from './volcano.js';
const BUILD = { coast: buildCoast, city: buildCity, forest: buildForest, volcano: buildVolcano };
export function createScenery(track, sky, quality) { const sc = new Scenery(track, quality); BUILD[track.def.theme](sc, sky); return sc; }
