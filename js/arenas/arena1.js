// =========================================================================
// ARENAS/ARENA1.JS - GORY ALLELUJA (SEKTOR 01 // 4000x4000 PX)
// Fasada wtyczki Areny 1: stan/logika -> ./arena1/state.js | renderowanie -> ./arena1/renderer.js
// =========================================================================

import {
  ARENA_1_CONFIG,
  ARENA_1_MOUNTAINS,
  ARENA_1_PLATFORMS,
  ARENA_1_COVERS,
  ARENA_1_VINE_CHAINS,
  ARENA_1_VINES,
  ARENA_1_WATERFALL,
  ARENA_1_GAP_VINES,
  arena1State,
  resetArena1,
  updateArena1,
  killByArena1Abyss,
  handleArena1BulletHit,
  handleArena1Explosion
} from './arena1/state.js';

import {
  drawArena1Background,
  drawArena1Foreground,
  drawArena1BackAirspace,
  getArena1PerfTelemetry
} from './arena1/renderer.js';
import {
  initArena1GeometryCache,
  getArena1MountainCacheStatus
} from './arena1/geometry.js';
import {
  prepareArena1BackgroundCache
} from './arena1/background.js';
import {
  arena1AirshipState
} from './arena1/airship.js';
import {
  arena1AirshipCombatState
} from './arena1/airshipCombat.js';

export * from './arena1/state.js';
export * from './arena1/geometry.js';
export * from './arena1/background.js';
export * from './arena1/renderer.js';
export * from './arena1/airship.js';
export * from './arena1/vtolAirstrike.js';
export * from './arena1/vtolDelivery.js';
export * from './arena1/airshipCombat.js';

const arena1 = {
  id: 'arena-1',
  alias: 'HALLELUJAH_MOUNTAINS',
  mapId: 'hallelujah_mountains_01',
  name: 'Podniebne Szczyty',
  width: ARENA_1_CONFIG.width,
  height: ARENA_1_CONFIG.height,
  bounds: ARENA_1_CONFIG.bounds,
  cloudBackY: ARENA_1_CONFIG.cloudBackY,
  cloudFogY: ARENA_1_CONFIG.cloudFogY,
  cloudPlungeY: ARENA_1_CONFIG.cloudPlungeY,
  cloudOpaqueY: ARENA_1_CONFIG.cloudOpaqueY,
  abyssDeathY: ARENA_1_CONFIG.abyssDeathY,
  deathY: ARENA_1_CONFIG.abyssDeathY,
  mainDeckY: ARENA_1_CONFIG.mainDeckY,
  spawns: ARENA_1_CONFIG.spawns,
  spawnPoints: ARENA_1_CONFIG.spawns,
  platforms: ARENA_1_PLATFORMS,
  mountains: ARENA_1_MOUNTAINS,
  covers: ARENA_1_COVERS,
  vineChains: ARENA_1_VINE_CHAINS,
  vines: ARENA_1_VINES,
  waterfall: ARENA_1_WATERFALL,
  gapVines: ARENA_1_GAP_VINES,
  airshipState: arena1AirshipState,
  airshipCombatState: arena1AirshipCombatState,
  customObjects: [],
  reset() {
    resetArena1();
    initArena1GeometryCache();
    prepareArena1BackgroundCache();
  },
  getMountainCacheStatus() {
    return getArena1MountainCacheStatus();
  },
  getPerfTelemetry() {
    return getArena1PerfTelemetry();
  },
  update(dt, players) {
    updateArena1(dt, players);
  },
  drawBackground(ctx, camera) {
    drawArena1Background(ctx, camera);
  },
  draw(ctx, camera) {
    drawArena1Foreground(ctx, camera);
  },
  onBulletHit(bullet) {
    return handleArena1BulletHit(bullet);
  },
  onKickHit() {
    return false;
  },
  onExplosion(expX, expY, radius) {
    return handleArena1Explosion(expX, expY, radius);
  }
};

if (typeof window !== 'undefined') {
  window.ARENA_1_CONFIG = ARENA_1_CONFIG;
  window.ARENA_1_PLATFORMS = ARENA_1_PLATFORMS;
  window.ARENA_1_COVERS = ARENA_1_COVERS;
  window.ARENA_1_VINE_CHAINS = ARENA_1_VINE_CHAINS;
  window.ARENA_1_VINES = ARENA_1_VINES;
  window.arena1 = arena1;
  window.arena1State = arena1State;
  window.drawArena1BackAirspace = drawArena1BackAirspace;
  window.getArena1PerfTelemetry = getArena1PerfTelemetry;
  window.killByArena1Abyss = killByArena1Abyss;
}

export default arena1;
