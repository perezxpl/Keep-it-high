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
  acidSurge: ACID_SURGE_SYSTEM,
  sewerPipes: ARENA_2_SEWER_PIPES,
  customObjects: [],
  reset() {
    ACID_SURGE_SYSTEM.state = 'CALM';
    ACID_SURGE_SYSTEM.timer = ACID_SURGE_SYSTEM.durations.calm;
    ACID_SURGE_SYSTEM.currentY = ACID_SURGE_SYSTEM.baseY;
    ARENA_2_CONFIG.hazardZoneY = ACID_SURGE_SYSTEM.baseY;
    ARENA_2_CONFIG.abyssDeathY = ACID_SURGE_SYSTEM.baseY + 100;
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
    drawArena2Geometry(ctx, camera);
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
    const rad = radius || 140;
    const pipes = getActiveHangingPipes();
    for (let i = 0; i < pipes.length; i++) {
      const p = pipes[i];
      if (p && p.hangingPhysics) {
        const cx = p.x + p.w * 0.5;
        const cy = p.y;
        const dist = Math.hypot(expX - cx, expY - cy);
        if (dist < rad + 120) {
          const power = Math.max(0, 1 - dist / (rad + 120));
          p.vy += (expY > cy ? -1 : 1) * power * 4.5;
          p.vAngle += (expX < cx ? 1 : -1) * power * 0.04;
        }
      }
    }
    return false;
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
