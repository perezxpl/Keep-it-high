// =========================================================================
// ARENAS/ARENA4/INDEX.JS - WTYCZKA ARENY 4 (SEKTOR 04: PAS ORBITALNY)
// Kontrakt wtyczki zgodny z js/arenas/index.js. ZERO EMOJIS.
// =========================================================================

import {
  ARENA_4_CONFIG,
  ARENA_4_PLATFORMS,
  ARENA_4_CTF_BASES,
  ARENA_4_BARREL_SPAWNS,
  ARENA_4_PICKUP_SPAWNS,
  ARENA_4_ASSET_URLS,
  ARENA_4_WORLD_W,
  ARENA_4_WORLD_H,
  ARENA_4_ABYSS_DEATH_Y,
  ARENA_4_PLANETOID_DEFS,
  ARENA_4_JUMP_STREAMS
} from './layout.js';
import {
  arena4State,
  resetArena4,
  updateArena4,
  syncArena4BarrelSpawns
} from './state.js';
import {
  planetoidStates,
  getPlanetoidStateById,
  applyPlanetoidRotationInPlace,
  resetAllPlanetoidPhysics,
  updateAllPlanetoidPhysics
} from './planetoidPhysics.js';
import {
  ORBITAL_CONTROL_DURATION,
  orbitalControlState,
  orbitalProjectiles,
  orbitalBeams,
  clampAngleToPlanetoidTurretArc,
  findNearestPlanetoidTerminal,
  activateOrbitalTurretAtTerminal,
  deactivateOrbitalTurret,
  feedOrbitalInput,
  updateOrbitalStrike,
  resetOrbitalStrike
} from './planetoidStrike.js';
import {
  preloadArena4Backdrop,
  drawArena4Background,
  drawArena4Foreground,
  getArena4LayerImages
} from './renderer.js';

export {
  ARENA_4_CONFIG,
  ARENA_4_PLATFORMS,
  ARENA_4_CTF_BASES,
  ARENA_4_BARREL_SPAWNS,
  ARENA_4_PICKUP_SPAWNS,
  ARENA_4_ASSET_URLS,
  ARENA_4_WORLD_W,
  ARENA_4_WORLD_H,
  ARENA_4_ABYSS_DEATH_Y,
  ARENA_4_PLANETOID_DEFS,
  ARENA_4_JUMP_STREAMS,
  arena4State,
  resetArena4,
  updateArena4,
  syncArena4BarrelSpawns,
  planetoidStates,
  getPlanetoidStateById,
  applyPlanetoidRotationInPlace,
  resetAllPlanetoidPhysics,
  updateAllPlanetoidPhysics,
  ORBITAL_CONTROL_DURATION,
  orbitalControlState,
  orbitalProjectiles,
  orbitalBeams,
  clampAngleToPlanetoidTurretArc,
  findNearestPlanetoidTerminal,
  activateOrbitalTurretAtTerminal,
  deactivateOrbitalTurret,
  feedOrbitalInput,
  updateOrbitalStrike,
  resetOrbitalStrike,
  preloadArena4Backdrop,
  drawArena4Background,
  drawArena4Foreground,
  getArena4LayerImages
};

const arena4 = {
  id: 'arena-4',
  alias: 'ARENA_4_ORBITAL_BELT',
  name: ARENA_4_CONFIG.name,
  subtitle: ARENA_4_CONFIG.subtitle,
  width: ARENA_4_CONFIG.width,
  height: ARENA_4_CONFIG.height,
  bounds: ARENA_4_CONFIG.bounds,
  mainDeckY: ARENA_4_CONFIG.mainDeckY,
  waterLineY: ARENA_4_CONFIG.waterLineY,
  hazardZoneY: ARENA_4_CONFIG.hazardZoneY,
  abyssDeathY: ARENA_4_CONFIG.abyssDeathY,
  spawns: ARENA_4_CONFIG.spawns,
  spawnPoints: ARENA_4_CONFIG.spawns,
  ctfBases: ARENA_4_CTF_BASES,
  pickupSpawns: ARENA_4_PICKUP_SPAWNS,
  planetoids: ARENA_4_PLANETOID_DEFS,
  jumpStreams: ARENA_4_JUMP_STREAMS,
  platforms: ARENA_4_PLATFORMS,
  bridges: [],
  covers: [],
  barrels: ARENA_4_BARREL_SPAWNS,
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
