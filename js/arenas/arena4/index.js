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
  ARENA_4_TOP_EXIT_Y,
  ARENA_4_TOP_SOFT_BAND_Y,
  ARENA_4_TOP_SAFETY_Y,
  isArena4Id,
  isAboveArena4TopEdge,
  ARENA_4_FLIGHT_DIR_X,
  ARENA_4_FLIGHT_DIR_Y,
  ARENA_4_TAIL_DIR_X,
  ARENA_4_TAIL_DIR_Y,
  ARENA_4_PLANETOID_DEFS,
  ARENA_4_TACTICAL_PASSAGES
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
  MINOR_PLANETOIDS_SPRITE_PATH,
  MINOR_PLANETOID_COUNT,
  MINOR_PLANETOID_DEFS,
  minorPlanetoidStates,
  MINOR_PLANETOID_PLATFORMS,
  minorPlanetoidPerfStats,
  getMinorPlanetoidById,
  resetMinorPlanetoids,
  updateMinorPlanetoids,
  raycastMinorPlanetoids,
  drawMinorPlanetoids
} from './minorPlanetoids.js';
import {
  MAX_DRIFTING_ASTEROIDS,
  DRIFTING_ASTEROID_TTL,
  DRIFTING_ASTEROID_MAX_SPEED,
  DRIFTING_ASTEROID_MAX_ANGULAR_SPEED,
  DRIFTING_ROCKS_SPRITE_PATH,
  DRIFTING_ROCKS_SHEET_COLS,
  DRIFTING_ROCKS_SHEET_ROWS,
  getDriftingRocksSheetImage,
  driftingAsteroids,
  DRIFTING_ASTEROID_PLATFORMS,
  driftingAsteroidStats,
  resetDriftingAsteroids,
  updateDriftingAsteroids,
  getActiveDriftingAsteroidCount,
  getDriftingAsteroidByPlatform,
  applyBulletImpulseToDriftingAsteroid,
  handleDriftingAsteroidBulletHit,
  applyExplosionImpulseToDriftingAsteroids,
  drawDriftingAsteroids
} from './driftingAsteroids.js';
import {
  BELT_STREAM_DX,
  BELT_STREAM_DY,
  BELT_DEPTH_ROCK_COUNT,
  STAR_COUNT,
  SPACE_DUST_COUNT,
  SPACE_DUST_PARALLAX,
  PLANETOID_WAKE_COUNT,
  computeStarScreenPosition,
  computeVanishingPoint,
  computeBeltRockScreenState,
  computeSpaceDustScreenPos,
  stepBeltBackground,
  getSpaceDustMinSpeed,
  getSpaceDustMaxSpeed,
  getBeltBackgroundStats,
  resetBeltBackground
} from './beltBackground.js';
import {
  ORBITAL_CONTROL_DURATION,
  orbitalControlState,
  orbitalProjectiles,
  orbitalBeams,
  clampAngleToPlanetoidTurretArc,
  hasTerminalLineOfSight,
  findNearestPlanetoidTerminal,
  activateOrbitalTurretAtTerminal,
  deactivateOrbitalTurret,
  feedOrbitalInput,
  updateOrbitalStrike,
  resetOrbitalStrike
} from './planetoidStrike.js';
import {
  CORE_ROCK_SPRITE_PATH,
  CORE_ROCK_SPRITE_CROP,
  CORE_ROCK_MAX_HP,
  CORE_FLIGHT_CORRIDORS,
  coreRockPlatform,
  turretCoreState,
  coreRockShards,
  coreRockParticles,
  resetTurretCoreEvent,
  updateTurretCoreEvent,
  selectNextCoreRockCorridor,
  spawnCoreRock,
  devSpawnCoreRock,
  grantTurretCoreModule,
  devGrantCoreModule,
  hasTurretCoreModule,
  consumeTurretCoreModule,
  dropTurretCoreModule,
  applyCoreRockDamage,
  handleCoreRockBulletHit,
  handleCoreRockExplosion,
  drawTurretCoreWorld,
  drawTurretCoreCarrierIcons,
  drawTurretCoreHud
} from './turretCoreEvent.js';
import {
  generateCoreRockFractureGeometry,
  bakeCoreRockShatter
} from './coreRockShatter.js';
import {
  setTurretSpriteRegistry,
  getTurretSpriteRegistry,
  getTurretMountMetadata,
  drawPlanetoidTerminalAndBulkhead,
  drawPlanetoidMovingBarrels,
  drawPlanetoidCasemateShield,
  drawPlanetoidTurretAimAndMuzzleFx
} from './turretRenderer.js';
import {
  computeTopEdgeArrowLayout,
  drawArena4TopEdgeArrows
} from './topEdgeHud.js';
import {
  preloadArena4Backdrop,
  drawArena4Background,
  drawArena4Foreground,
  getArena4LayerImages,
  getArena4PerfTelemetry,
  arena4PerfTelemetry
} from './renderer.js';
import {
  initArena4Assets,
  getArena4Assets,
  getArena4AssetStatus,
  getPlanetoidBakedLayers,
  getPlanetoidUnifiedSprite,
  getPlanetoidMipmap,
  getPlanetoidMidMipmap,
  getPlanetoidSpriteForZoom,
  stepArena4MipmapBake,
  PANORAMA_MIPMAP_ZOOM_THRESHOLD,
  MID_MIPMAP_ZOOM_THRESHOLD,
  MOBILE_CANVAS_MIPMAP_CAP_DIM,
  PLANETOID_MIPMAP_SIZE,
  PLANETOID_MID_MIPMAP_SIZE,
  bakeAllPlanetoidLayers,
  setArena4AssetsForTest,
  resetArena4Assets
} from './assets.js';

// Prealokowana, stala lista wszystkich platform Areny 4 (statyczne planetoidy + 4 mniejsze M-01..M-04 + 6 slotow odlamkow + skala z modulem)
// Zapewnia 0 mutacji dlugosci ARENA_PLATFORMS w locie!
export const ARENA_4_ALL_PLATFORMS = [
  ...ARENA_4_PLATFORMS,
  ...MINOR_PLANETOID_PLATFORMS,
  ...DRIFTING_ASTEROID_PLATFORMS,
  coreRockPlatform
];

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
  ARENA_4_TOP_EXIT_Y,
  ARENA_4_TOP_SOFT_BAND_Y,
  ARENA_4_TOP_SAFETY_Y,
  isArena4Id,
  isAboveArena4TopEdge,
  ARENA_4_FLIGHT_DIR_X,
  ARENA_4_FLIGHT_DIR_Y,
  ARENA_4_TAIL_DIR_X,
  ARENA_4_TAIL_DIR_Y,
  ARENA_4_PLANETOID_DEFS,
  ARENA_4_TACTICAL_PASSAGES,
  arena4State,
  resetArena4,
  updateArena4,
  syncArena4BarrelSpawns,
  planetoidStates,
  getPlanetoidStateById,
  applyPlanetoidRotationInPlace,
  resetAllPlanetoidPhysics,
  updateAllPlanetoidPhysics,
  MINOR_PLANETOIDS_SPRITE_PATH,
  MINOR_PLANETOID_COUNT,
  MINOR_PLANETOID_DEFS,
  minorPlanetoidStates,
  MINOR_PLANETOID_PLATFORMS,
  minorPlanetoidPerfStats,
  getMinorPlanetoidById,
  resetMinorPlanetoids,
  updateMinorPlanetoids,
  raycastMinorPlanetoids,
  drawMinorPlanetoids,
  MAX_DRIFTING_ASTEROIDS,
  DRIFTING_ASTEROID_TTL,
  DRIFTING_ASTEROID_MAX_SPEED,
  DRIFTING_ASTEROID_MAX_ANGULAR_SPEED,
  DRIFTING_ROCKS_SPRITE_PATH,
  DRIFTING_ROCKS_SHEET_COLS,
  DRIFTING_ROCKS_SHEET_ROWS,
  getDriftingRocksSheetImage,
  driftingAsteroids,
  DRIFTING_ASTEROID_PLATFORMS,
  driftingAsteroidStats,
  resetDriftingAsteroids,
  updateDriftingAsteroids,
  getActiveDriftingAsteroidCount,
  getDriftingAsteroidByPlatform,
  applyBulletImpulseToDriftingAsteroid,
  handleDriftingAsteroidBulletHit,
  applyExplosionImpulseToDriftingAsteroids,
  drawDriftingAsteroids,
  BELT_STREAM_DX,
  BELT_STREAM_DY,
  BELT_DEPTH_ROCK_COUNT,
  STAR_COUNT,
  SPACE_DUST_COUNT,
  SPACE_DUST_PARALLAX,
  PLANETOID_WAKE_COUNT,
  computeStarScreenPosition,
  computeVanishingPoint,
  computeBeltRockScreenState,
  computeSpaceDustScreenPos,
  stepBeltBackground,
  getSpaceDustMinSpeed,
  getSpaceDustMaxSpeed,
  getBeltBackgroundStats,
  resetBeltBackground,
  ORBITAL_CONTROL_DURATION,
  orbitalControlState,
  orbitalProjectiles,
  orbitalBeams,
  clampAngleToPlanetoidTurretArc,
  hasTerminalLineOfSight,
  findNearestPlanetoidTerminal,
  activateOrbitalTurretAtTerminal,
  deactivateOrbitalTurret,
  feedOrbitalInput,
  updateOrbitalStrike,
  resetOrbitalStrike,
  setTurretSpriteRegistry,
  getTurretSpriteRegistry,
  getTurretMountMetadata,
  drawPlanetoidTerminalAndBulkhead,
  drawPlanetoidMovingBarrels,
  drawPlanetoidCasemateShield,
  drawPlanetoidTurretAimAndMuzzleFx,
  preloadArena4Backdrop,
  drawArena4Background,
  drawArena4Foreground,
  computeTopEdgeArrowLayout,
  drawArena4TopEdgeArrows,
  getArena4LayerImages,
  getArena4PerfTelemetry,
  arena4PerfTelemetry,
  initArena4Assets,
  getArena4Assets,
  getArena4AssetStatus,
  getPlanetoidBakedLayers,
  getPlanetoidUnifiedSprite,
  getPlanetoidMipmap,
  getPlanetoidMidMipmap,
  getPlanetoidSpriteForZoom,
  stepArena4MipmapBake,
  PANORAMA_MIPMAP_ZOOM_THRESHOLD,
  MID_MIPMAP_ZOOM_THRESHOLD,
  MOBILE_CANVAS_MIPMAP_CAP_DIM,
  PLANETOID_MIPMAP_SIZE,
  PLANETOID_MID_MIPMAP_SIZE,
  bakeAllPlanetoidLayers,
  setArena4AssetsForTest,
  resetArena4Assets,
  CORE_ROCK_SPRITE_PATH,
  CORE_ROCK_SPRITE_CROP,
  CORE_ROCK_MAX_HP,
  CORE_FLIGHT_CORRIDORS,
  coreRockPlatform,
  turretCoreState,
  coreRockShards,
  coreRockParticles,
  resetTurretCoreEvent,
  updateTurretCoreEvent,
  selectNextCoreRockCorridor,
  spawnCoreRock,
  devSpawnCoreRock,
  grantTurretCoreModule,
  devGrantCoreModule,
  hasTurretCoreModule,
  consumeTurretCoreModule,
  dropTurretCoreModule,
  applyCoreRockDamage,
  handleCoreRockBulletHit,
  handleCoreRockExplosion,
  drawTurretCoreWorld,
  drawTurretCoreCarrierIcons,
  drawTurretCoreHud,
  generateCoreRockFractureGeometry,
  bakeCoreRockShatter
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
  platforms: ARENA_4_ALL_PLATFORMS,
  bridges: [],
  covers: [],
  barrels: ARENA_4_BARREL_SPAWNS,
  customObjects: [],
  reset(seed) {
    resetArena4(seed);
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
  onBulletHit(bullet) {
    if (handleCoreRockBulletHit(bullet)) return true;
    return handleDriftingAsteroidBulletHit(bullet);
  },
  onExplosion(expX, expY, radius, context = null) {
    const hitRock = handleCoreRockExplosion(expX, expY, radius, context);
    const hitDrift = applyExplosionImpulseToDriftingAsteroids(expX, expY, radius, context);
    return hitRock || hitDrift;
  },
  onKickHit() {
    return false;
  }
};

if (typeof window !== 'undefined') {
  window.ARENA_4_CONFIG = ARENA_4_CONFIG;
  window.arena4 = arena4;
  window.getArena4PerfTelemetry = getArena4PerfTelemetry;
}

export default arena4;
