// =========================================================================
// ARENAS/ARENA4/INDEX.JS - WTYCZKA ARENY 4 (SEKTOR 04: ZAPORA KANIONU)
// Kontrakt wtyczki zgodny z js/arenas/index.js. ZERO EMOJIS.
// =========================================================================

import {
  ARENA_4_CONFIG,
  ARENA_4_PLATFORMS,
  ARENA_4_CTF_BASES,
  ARENA_4_WORLD_W,
  ARENA_4_WORLD_H
} from './layout.js';
import {
  arena4State,
  resetArena4,
  updateArena4
} from './state.js';
import {
  preloadArena4Backdrop,
  drawArena4Background,
  drawArena4Foreground
} from './renderer.js';

export {
  ARENA_4_CONFIG,
  ARENA_4_PLATFORMS,
  ARENA_4_CTF_BASES,
  ARENA_4_WORLD_W,
  ARENA_4_WORLD_H,
  arena4State,
  resetArena4,
  updateArena4,
  preloadArena4Backdrop,
  drawArena4Background,
  drawArena4Foreground
};

const arena4 = {
  id: 'arena-4',
  alias: 'ARENA_4_CANYON_DAM',
  name: ARENA_4_CONFIG.name,
  width: ARENA_4_CONFIG.width,
  height: ARENA_4_CONFIG.height,
  bounds: ARENA_4_CONFIG.bounds,
  mainDeckY: ARENA_4_CONFIG.mainDeckY,
  hazardZoneY: ARENA_4_CONFIG.hazardZoneY,
  abyssDeathY: ARENA_4_CONFIG.abyssDeathY,
  spawns: ARENA_4_CONFIG.spawns,
  spawnPoints: ARENA_4_CONFIG.spawns,
  platforms: ARENA_4_PLATFORMS,
  bridges: [],
  covers: [],
  barrels: [],
  customObjects: [],
  reset() {
    resetArena4();
    preloadArena4Backdrop();
  },
  drawBackground(ctx, camera) {
    drawArena4Background(ctx, camera);
  },
  draw(ctx, camera) {
    drawArena4Foreground(ctx, camera);
  },
  update(dt, players) {
    updateArena4(dt, players);
  },
  onKickHit() {
    return false;
  }
};

if (typeof window !== 'undefined') {
  window.ARENA_4_CONFIG = ARENA_4_CONFIG;
  window.arena4 = arena4;
}

export default arena4;
