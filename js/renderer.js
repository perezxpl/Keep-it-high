// =========================================================================
// RENDERER.JS - Procedury renderowania przeszkód na Canvasie
// =========================================================================

export {
  drawObstacles,
  drawSingleObstacleByType,
  drawPlatformScorchEdges,
  drawCrate,
  drawSandbags,
  drawBunkerBlock,
  drawCyberCatwalk,
  drawNeonBarrier,
  drawJumpPad,
  drawCyberPillar,
  drawExplosiveBarrel,
  drawBarbedWire,
  drawSniperTower,
  drawMetalRamp,
  drawTallConcreteWall,
  drawSpeedBoosterPad,
  drawGravityLift,
  drawLaserGate,
  drawFloatingHex,
  drawCyberBumper,
  drawJungleRockPlatform,
  drawSniperTowerStructure,
  drawWoodenStiltsAndOverhangBrackets,
  drawSubterraneanCorridors,
  drawWoodenLogBunker,
  drawJungleCanyonProps,
  drawMineCavernProps,
  drawMineOreCart,
  drawDynamiteCrate,
  drawWoodenLadder,
  getPlatformSurfaceInfo,
  getPlatformSurfaceY,
  OBSTACLE_RENDERERS,
  normalizeObstacleType
} from './obstacles.js';

export {
  drawMineCaveBackground,
  drawPandoraBackground
} from './background.js';

export {
  drawBulletCasing,
  drawBulletCasings,
  drawDustClouds,
  drawConcreteDebris,
  drawShrapnelStreaks,
  drawRicochetSparks,
  drawPowderSmoke,
  drawAllExplosionParticles,
  drawExplosionSmokeBackground,
  drawExplosionFireAndSparks,
  drawGrenadeJuiceExplosion,
  ExplosionFirePuff,
  StretchedSparks,
  ShockwaveRing,
  HeavySmokePuff,
  spawnExplosionFirePuff,
  spawnStretchedSparks,
  spawnShockwaveRing,
  spawnHeavySmokePuff,
  spawnJuiceExplosion
} from './particles.js';

export {
  camera,
  updateCamera,
  clampCamera,
  getArenaBounds,
  world,
  applyCameraTransform,
  restoreCameraTransform,
  worldToScreen,
  screenToWorld,
  devZoomLevel,
  setDevZoom,
  triggerScreenShake,
  shakeImpulse,
  getArenaVisualBounds,
  drawArenaOverscrollMaskAndFrame
} from './camera.js';

export {
  drawProjectiles,
  drawRubbleParticles,
  drawExplosionEffects,
  drawExplosionCraters,
  AeroSuperGrenade,
  activeProjectiles,
  rubbleParticles,
  explosionEffects
} from './projectiles.js';

export {
  drawGround,
  drawSeveredGroundEdge,
  drawArenaEnergyBoundaries,
  drawSky,
  drawFoundrySky,
  drawJungleSky,
  groundSegments,
  carveGroundHole,
  isGroundAt,
  isGroundSupporting,
  findGroundHoleAt,
  resetGroundSegments,
  GROUND_SLAB_HEIGHT,
  GROUND_SEG_WIDTH,
  PILLAR_SPACING,
  JUNGLE_CANYON_PROFILE,
  getCanyonSurfaceInfo,
  getCanyonSurfaceY,
  MINE_CAVE_CEILING_PROFILE,
  getCaveCeilingInfo,
  getCaveCeilingY,
  drawCaveTerrain,
  drawCaveCeilingAndStalactites,
  drawLowerCavern,
  drawLowerCavernBackground,
  drawBedrockAndSideSlopes,
  drawCentralRockBridge,
  drawLowerCavernPropsAndLighting,
  drawLedgeDebris,
  LEFT_MASSIF_AND_RAMP_PROFILE,
  CENTRAL_HILL_PROFILE,
  RIGHT_MASSIF_PROFILE,
  LOWER_CAVERN_FLOOR,
  LOWER_CAVERN_SHELVES,
  LOWER_CAVERN_CEILING_PROFILE,
  getLowerCavernCeilingY,
  LOWER_CAVERN_BOUNDS,
  LOWER_CAVERN_FLOOR_Y,
  LOWER_CAVERN_CEILING_Y,
  drawHazardStripes,
  ladders,
  initCanvas,
  setupCanvas,
  resize,
  resizeCanvas
} from './world.js';

export function drawLadderRungs() {}

export {
  throwTacticalGrenade
} from './player/actions.js';

import { ARENA_PLATFORMS, customObstacles, activeArenaId } from './obstacles.js';
import { camera } from './camera.js';
import { getActiveArena, setActiveArena, ARENAS } from './arenas/index.js';
import { drawSky, LOWER_CAVERN_CEILING_PROFILE } from './world.js';
import { arena5State, CELL_SIZE, getGridX } from './arenas/arena5/state.js';
import { getActiveBots } from './bot.js';
import { remotePlayer } from './network.js';
import { activeCarePackages } from './killstreaks/carePackage.js';
import { activeSentryGuns } from './killstreaks/sentryGun.js';
import { drawBotNavDebugOverlay } from './dev/botNavDebugOverlay.js';

export { getActiveArena, setActiveArena, ARENAS };

// Funkcje zaślepkowe dla usuniętych snopów światła i lampionów (60 FPS & kompatybilność)
export function drawSunRays() {}
export function drawGodRays() {}
export function drawVolumetricLight() {}
export function drawLightBeams() {}
export function drawHangingLanterns() {}

/**
 * Renderuje tło aktywnej areny (przed postaciami i obiektami świata)
 * @param {CanvasRenderingContext2D} ctx - Kontekst renderowania
 * @param {Object} camera - Obiekt kamery ze stanem przesunięcia i przybliżenia
 */
export function renderArenaBackground(ctx, camera) {
  if (ctx) {
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1.0;
    ctx.globalCompositeOperation = 'source-over';
  }
  const activeArena = getActiveArena();
  if (activeArena && typeof activeArena.drawBackground === 'function') {
    activeArena.drawBackground(ctx, camera);
  } else {
    drawSky(ctx);
  }
  if (ctx) {
    ctx.restore();
  }
}

/**
 * Renderuje elementy areny na pierwszym planie (po postaciach i obiektach świata w przestrzeni świata)
 * @param {CanvasRenderingContext2D} ctx - Kontekst renderowania
 * @param {Object} camera - Obiekt kamery ze stanem przesunięcia i przybliżenia
 */
export function renderArenaForeground(ctx, camera) {
  if (ctx) {
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1.0;
    ctx.globalCompositeOperation = 'source-over';
  }
  const activeArena = getActiveArena();
  if (activeArena && typeof activeArena.draw === 'function') {
    activeArena.draw(ctx, camera);
  }
  if (ctx) {
    ctx.restore();
  }
  drawBotNavDebugOverlay(ctx, getActiveBots(), camera);
}

// =========================================================================
// TRYB DEBUGOWANIA KOLIZJI (COLLIDER DEBUG VISUALIZER)
// Podgląd linii kolizji w formie przerywanej białej linii
// Przełączany przyciskiem w panelu DEV lub klawiszem F1 / Tylda (~)
// =========================================================================
export const collisionDebugState = {
  enabled: false
};
export let DEBUG_COLLIDERS = false;

if (typeof window !== 'undefined' && window.DEBUG_MODE === undefined) {
  window.DEBUG_MODE = false;
}

export function isDebugCollidersEnabled() {
  const isDebugMode = typeof window !== 'undefined' ? !!window.DEBUG_MODE : false;
  return collisionDebugState.enabled || DEBUG_COLLIDERS || (typeof window !== 'undefined' && !!window.DEBUG_COLLIDERS) || isDebugMode;
}

export function setDebugColliders(enabled) {
  const val = !!enabled;
  collisionDebugState.enabled = val;
  DEBUG_COLLIDERS = val;
  if (typeof window !== 'undefined') {
    window.DEBUG_COLLIDERS = val;
    if (typeof window._syncUniversalCollisionPreview === 'function') {
      window._syncUniversalCollisionPreview(val);
    }
    if (typeof window.syncDevCollisionButtonUI === 'function') {
      window.syncDevCollisionButtonUI();
    }
  }
}

export function toggleDebugColliders() {
  setDebugColliders(!isDebugCollidersEnabled());
  return isDebugCollidersEnabled();
}

if (typeof window !== 'undefined') {
  window.toggleDebugColliders = toggleDebugColliders;
  window.setDebugColliders = setDebugColliders;
  window.isDebugCollidersEnabled = isDebugCollidersEnabled;

  window.addEventListener('keydown', (e) => {
    if (e.code === 'F1' || e.key === '`' || e.key === '~') {
      toggleDebugColliders();
    }
  });
}

/**
 * Uniwersalny kolorowy podglad kolizji i uchwytow edytora dla kazdej areny (zastepuje stary bialy podglad).
 * ZERO narzutu gdy podglad i edytor sa wylaczone; ZERO clip/pattern/gradient/shadowBlur/filter/gCO.
 */
export function drawDebugColliders(ctx, groundY, player, extra = {}) {
  const overlayFn = (typeof window !== 'undefined' && typeof window._drawUniversalCollisionOverlay === 'function')
    ? window._drawUniversalCollisionOverlay
    : null;
  if (!ctx || (!isDebugCollidersEnabled() && !overlayFn) || !overlayFn) return;

  const activeCam = (typeof camera !== 'undefined' && camera) ? camera : (typeof window !== 'undefined' ? window.camera : null);
  const camZoom = (activeCam && typeof activeCam.zoom === 'number' && activeCam.zoom > 0) ? activeCam.zoom : 1;
  const viewW = (activeCam && typeof activeCam.viewWidth === 'number') ? activeCam.viewWidth : ((ctx.canvas?.width || 1920) / camZoom);
  const viewH = (activeCam && typeof activeCam.viewHeight === 'number') ? activeCam.viewHeight : ((ctx.canvas?.height || 1080) / camZoom);
  const view = {
    left: (activeCam && typeof activeCam.x === 'number') ? activeCam.x - 100 : -3000,
    right: (activeCam && typeof activeCam.x === 'number') ? activeCam.x + viewW + 100 : 5000,
    top: (activeCam && typeof activeCam.y === 'number') ? activeCam.y - 100 : -3000,
    bottom: (activeCam && typeof activeCam.y === 'number') ? activeCam.y + viewH + 100 : 5000
  };
  overlayFn(ctx, view);
}

// =========================================================================
// ARENA 2: SEKTOR X // INDUSTRIAL FOUNDRY & WASTE FACILITY
// Re-eksport dedykowanej procedury renderowania geometrii z modułu areny
// =========================================================================
export {
  drawArena2Geometry,
  drawArena2Geometry as renderSectorXTerrain,
  renderPandoraTerrain,
  drawArena2Background,
  drawRotatingHazardBeacons,
  drawAcidUpwardUnderglow,
  drawPlatformRimLighting,
  drawToxicVaporMotes,
  drawAcidSurfaceBubbles,
  drawAcidLevel,
  drawAcidLake,
  createAcidSplash,
  spawnAcidSmoke,
  spawnAcidDebris,
  spawnAcidBoilEmitter,
  ARENA_2_EMERGENCY_BEACONS,
  _toxicVaporParticles,
  _surfaceBubbles
} from './arenas/arena2.js';




