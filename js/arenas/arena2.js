// =========================================================================
// ARENAS/ARENA2.JS - TOKSYCZNE SCIEKI (SEKTOR X // 4000x2400 PX)
// Fasada wtyczki Areny 2: stan/logika -> ./arena2/state.js | render -> ./arena2/renderer.js
// =========================================================================

import {
  ARENA_2_CONFIG,
  ARENA_2_PLATFORMS,
  ARENA_2_COVERS,
  ARENA_2_BARRELS,
  ARENA_2_SUPPLY,
  ARENA_2_STEAM_VENTS,
  ARENA_2_VALVE,
  ARENA_2_SLUICE_BAYS,
  ARENA_2_TURBINE_ZONE,
  ACID_SURGE_SYSTEM,
  getAcidSurfaceY,
  _acidSplashParticles,
  _acidDebrisList,
  _acidSmokeParticles,
  _acidBoilEmitters,
  _ceilingPipeSparks,
  createAcidSplash,
  spawnAcidSmoke,
  spawnAcidDebris,
  spawnAcidBoilEmitter,
  isPlayerSubmergedInAcid,
  triggerPlayerAcidDeath,
  updateArena2,
  handleArena2BulletHit,
  handleArena2Explosion,
  applyArena2AirflowForces,
  getArena2HazardEscapeState,
  resetArena2State,
  getActiveHangingPipes
} from './arena2/state.js';
import {
  prepareArena2BackgroundCache
} from './arena2/background.js';
import {
  initArena2GeometryCache
} from './arena2/geometry.js';
import {
  drawArena2Background,
  drawArena2Geometry,
  drawArena2Foreground,
  drawAcidLevel,
  drawAcidLake,
  drawSewerPipes,
  drawSewerImpacts,
  ARENA_2_SEWER_PIPES
} from './arena2/renderer.js';

export * from './arena2/state.js';
export * from './arena2/background.js';
export * from './arena2/geometry.js';
export * from './arena2/renderer.js';

// =========================================================================
// KONTRAKT WTYCZKI ARENY 2 (PLUGIN DEFINITION)
// =========================================================================
const arena2 = {
  id: 'arena-2',
  alias: 'ARENA_2_SECTOR_X',
  name: ARENA_2_CONFIG.name,
  width: ARENA_2_CONFIG.width,
  height: ARENA_2_CONFIG.height,
  bounds: ARENA_2_CONFIG.bounds,
  mainDeckY: ARENA_2_CONFIG.mainDeckY,
  hazardZoneY: ARENA_2_CONFIG.hazardZoneY,
  abyssDeathY: ARENA_2_CONFIG.abyssDeathY,
  spawns: ARENA_2_CONFIG.spawns,
  spawnPoints: ARENA_2_CONFIG.spawns,
  platforms: ARENA_2_PLATFORMS,
  bridges: [],
  covers: ARENA_2_COVERS,
  barrels: ARENA_2_BARRELS,
  supply: ARENA_2_SUPPLY,
  steamVents: ARENA_2_STEAM_VENTS,
  valve: ARENA_2_VALVE,
  sluiceBays: ARENA_2_SLUICE_BAYS,
  turbineZone: ARENA_2_TURBINE_ZONE,
  acidSurge: ACID_SURGE_SYSTEM,
  sewerPipes: ARENA_2_SEWER_PIPES,
  customObjects: [],
  reset() {
    resetArena2State();
    this.hazardZoneY = ACID_SURGE_SYSTEM.baseY;
    this.abyssDeathY = ACID_SURGE_SYSTEM.baseY + 100;
    _acidSplashParticles.length = 0;
    _acidDebrisList.length = 0;
    _acidSmokeParticles.length = 0;
    _acidBoilEmitters.length = 0;
    _ceilingPipeSparks.length = 0;
    const allPipes = [...ARENA_2_PLATFORMS, ...getActiveHangingPipes()];
    for (let i = 0; i < allPipes.length; i++) {
      const p = allPipes[i];
      if (p && p.hangingPhysics) {
        p.y = p.baseY;
        p.vy = 0;
        p.angle = 0;
        p.vAngle = 0;
      }
    }
    initArena2GeometryCache();
    prepareArena2BackgroundCache();
  },
  drawBackground(ctx, camera) {
    drawArena2Background(ctx, camera);
  },
  draw(ctx, camera) {
    drawArena2Foreground(ctx, camera);
  },
  update(dt, players) {
    updateArena2(dt, players);
  },
  onBulletHit(bullet) {
    return handleArena2BulletHit(bullet);
  },
  onKickHit() {
    return false;
  },
  onExplosion(expX, expY, radius) {
    return handleArena2Explosion(expX, expY, radius);
  },
  applyAirflowForces(entity, dt) {
    return applyArena2AirflowForces(entity, dt);
  },
  getHazardEscapeState(outState) {
    return getArena2HazardEscapeState(outState);
  }
};

if (typeof window !== 'undefined') {
  window.ARENA_2_CONFIG = ARENA_2_CONFIG;
  window.ARENA_2_COVERS = ARENA_2_COVERS;
  window.ARENA_2_BARRELS = ARENA_2_BARRELS;
  window.ARENA_2_SUPPLY = ARENA_2_SUPPLY;
  window.ACID_SURGE_SYSTEM = ACID_SURGE_SYSTEM;
  window.drawAcidLevel = drawAcidLevel;
  window.drawAcidLake = drawAcidLake;
  window.createAcidSplash = createAcidSplash;
  window.spawnAcidSmoke = spawnAcidSmoke;
  window.spawnAcidDebris = spawnAcidDebris;
  window.spawnAcidBoilEmitter = spawnAcidBoilEmitter;
  window.triggerPlayerAcidDeath = triggerPlayerAcidDeath;
  window.isPlayerSubmergedInAcid = isPlayerSubmergedInAcid;
  window.getAcidSurfaceY = getAcidSurfaceY;
  window.arena2 = arena2;
}

export default arena2;
