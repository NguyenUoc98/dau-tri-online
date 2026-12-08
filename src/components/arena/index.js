import { buildCityWorld } from './cityWorld.js';
import { buildLibraryWorkshopWorld } from './libraryWorkshopWorld.js';
import { buildAncientTempleWorld } from './ancientTempleWorld.js';

export function buildWorld(gameMode, ctx) {
  if (gameMode === 'word_scramble') return buildLibraryWorkshopWorld(ctx);
  if (gameMode === 'hidden_word') return buildAncientTempleWorld(ctx);
  return buildCityWorld(ctx);
}
