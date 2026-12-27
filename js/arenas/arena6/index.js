// =========================================================================
// ARENAS/ARENA6/INDEX.JS - WTYCZKA ARENY 6 (SEKTOR 06: ZAPORA KANIONU)
// Kontrakt wtyczki zgodny z js/arenas/index.js. ZERO EMOJIS.
// =========================================================================

import {
  ARENA_6_CONFIG,
  ARENA_6_PLATFORMS,
  ARENA_6_CTF_BASES,
  ARENA_6_WORLD_W,
  ARENA_6_WORLD_H
} from './layout.js';
import {
  arena6State,
  resetArena6,
  updateArena6
} from './state.js';
import {
  preloadArena6Backdrop,
  drawArena6Background,
  drawArena6Foreground
} from './renderer.js';

export {
  ARENA_6_CONFIG,
  ARENA_6_PLATFORMS,
  ARENA_6_CTF_BASES,
  ARENA_6_WORLD_W,
  ARENA_6_WORLD_H,
  arena6State,
  resetArena6,
  updateArena6,
  preloadArena6Backdrop,
  drawArena6Background,
  drawArena6Foreground
};

const arena6 = {
  id: 'arena-6',
  alias: 'ARENA_6_CANYON_DAM',
  name: ARENA_6_CONFIG.name,
  width: ARENA_6_CONFIG.width,
  height: ARENA_6_CONFIG.height,
  bounds: ARENA_6_CONFIG.bounds,
  mainDeckY: ARENA_6_CONFIG.mainDeckY,
  hazardZoneY: ARENA_6_CONFIG.hazardZoneY,
  abyssDeathY: ARENA_6_CONFIG.abyssDeathY,
  spawns: ARENA_6_CONFIG.spawns,
  spawnPoints: ARENA_6_CONFIG.spawns,
  platforms: ARENA_6_PLATFORMS,
  bridges: [],
  covers: [],
  barrels: [],
  customObjects: [],
  reset() {
    resetArena6();
    preloadArena6Backdrop();
  },
  drawBackground(ctx, camera) {
    drawArena6Background(ctx, camera);
  },
  draw(ctx, camera) {
    drawArena6Foreground(ctx, camera);
  },
  update(dt, players) {
    updateArena6(dt, players);
  },
  onKickHit() {
    return false;
  }
};

if (typeof window !== 'undefined') {
  window.ARENA_6_CONFIG = ARENA_6_CONFIG;
  window.arena6 = arena6;
}

export default arena6;
