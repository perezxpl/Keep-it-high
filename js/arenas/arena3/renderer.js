// =========================================================================
// ARENAS/ARENA3/RENDERER.JS - KOORDYNATOR WARSTW RENDEROWANIA ARENY 3
// Zachowuje dokładną kolejność warstw (z-order) i pełne publiczne API
// =========================================================================

import { drawArena3Background, resetArena3ShipMortars } from './background.js';
import {
  getLeftOvalPoints,
  getRightOvalPoints,
  drawBasaltRiverCliff,
  drawRiverWaterZone,
  drawArena3EdgeOverscroll,
  resetTerrainRenderCache
} from './terrainRenderer.js';
import {
  invalidateTowerCanvas,
  resetTowersRenderCache,
  drawAnchorBlock,
  drawTowerStructure,
  drawWatchtowerSniperNest,
  drawSniperSlabs
} from './towersRenderer.js';
import {
  invalidateRampCanvas,
  resetRampsRenderCache,
  drawGentleApproachStilts,
  drawGentleBridgeApproach,
  drawAllHighCanopyPlatforms
} from './rampsRenderer.js';
import {
  resetPylonsRenderCache,
  drawBridgePylon,
  drawAnchorCables,
  drawBridgeMainCables,
  drawBridgeBlocks
} from './bridgeRenderer.js';
import {
  waterFoamEllipses,
  flushWaterFoamEllipses,
  drawArena3DebrisParticles
} from './rubbleRenderer.js';

export {
  drawArena3Background,
  invalidateTowerCanvas,
  invalidateRampCanvas
};

const ANCHOR_LEFT_X = 1140;
const ANCHOR_RIGHT_X = 3260;
const PYLON_LEFT_X = 1755;
const PYLON_RIGHT_X = 2645;
const PYLON_TOP_Y = 850;

export function drawArena3Foreground(ctx, camera) {
  if (!ctx) return;

  ctx.save();

  const camL = camera ? camera.x - 200 : 0;
  const camR = camera ? camera.x + (camera.viewWidth || 2000) + 200 : 4400;
  const camT = camera ? (camera.y - 140) : -200;
  const camB = camera ? (camera.y + (camera.viewHeight || 1200) + 140) : 1600;

  const leftOvalPoints = getLeftOvalPoints();
  const rightOvalPoints = getRightOvalPoints();

  // WARSTWA 1: FUNDAMENTY, GŁĘBOKIE SŁUPY I KESONY ZANURZONE W ZIEMI I WODZIE
  drawAnchorBlock(ctx, ANCHOR_LEFT_X, camL, camR);
  drawAnchorBlock(ctx, ANCHOR_RIGHT_X, camL, camR);

  drawTowerStructure(ctx, true, camL, camR, camT, camB);
  drawTowerStructure(ctx, false, camL, camR, camT, camB);

  drawBridgePylon(ctx, 'left', camL, camR, PYLON_TOP_Y);
  drawBridgePylon(ctx, 'right', camL, camR, PYLON_TOP_Y);

  drawGentleApproachStilts(ctx, true, camL, camR, camT, camB);
  drawGentleApproachStilts(ctx, false, camL, camR, camT, camB);

  // WARSTWA 2: LITOBRAZALTOWE PODŁOŻE DŻUNGLI I ZAROŚNIĘTE SKARPY
  if (camL < 1850 && camR > -50) {
    drawBasaltRiverCliff(ctx, true, leftOvalPoints, leftOvalPoints, rightOvalPoints);
  }
  if (camL < 4450 && camR > 2600) {
    drawBasaltRiverCliff(ctx, false, rightOvalPoints, leftOvalPoints, rightOvalPoints);
  }

  // WARSTWA 3: STREFA WODY - RZEKA I GŁĘBIA ŚMIERTELNA
  drawRiverWaterZone(ctx, camL, camR);
  drawArena3EdgeOverscroll(ctx, camL, camR, camB);

  // WARSTWA 4: POMOSTY, KŁADKI RAMP, GNIAZDA OBSERWACYJNE I LINY NOŚNE
  drawGentleBridgeApproach(ctx, true, camL, camR, camT, camB);
  drawGentleBridgeApproach(ctx, false, camL, camR, camT, camB);

  drawWatchtowerSniperNest(ctx, true, camL, camR, camT, camB);
  drawWatchtowerSniperNest(ctx, false, camL, camR, camT, camB);

  drawSniperSlabs(ctx, camL, camR, camT, camB);

  drawAllHighCanopyPlatforms(ctx, camL, camR, camT, camB);

  drawAnchorCables(ctx, ANCHOR_LEFT_X, ANCHOR_RIGHT_X, PYLON_LEFT_X, PYLON_RIGHT_X, PYLON_TOP_Y);
  drawBridgeMainCables(ctx, camL, camR, PYLON_LEFT_X, PYLON_RIGHT_X, PYLON_TOP_Y);
  drawBridgeBlocks(ctx, camL, camR, camT, camB);

  flushWaterFoamEllipses(ctx);
  drawArena3DebrisParticles(ctx, camL, camR);

  ctx.restore();
}

export function resetArena3RenderCache() {
  waterFoamEllipses.length = 0;
  resetTerrainRenderCache();
  resetTowersRenderCache();
  resetPylonsRenderCache();
  resetRampsRenderCache();
  resetArena3ShipMortars();
}
