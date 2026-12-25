// =========================================================================
// ARENAS/ARENA3/RENDERER.JS - KOORDYNATOR WARSTW RENDEROWANIA ARENY 3
// Zachowuje dokladna kolejnosc warstw (z-order) i pelne publiczne API
// =========================================================================

import {
  drawArena3Background,
  resetArena3ShipMortars,
  resetArena3BackgroundCaches
} from './background.js';
import {
  getLeftOvalPoints,
  getRightOvalPoints,
  drawBasaltRiverCliff,
  drawShorelineEmbankmentCaps,
  resetTerrainRenderCache
} from './terrainRenderer.js';
import { drawRiverWaterZone } from './water.js';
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
  drawArena3DebrisParticles,
  resetRubbleRenderCache
} from './rubbleRenderer.js';
import { resetWeatheredAssetsCache } from './weatheredAssets.js';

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

/**
 * Warstwa 5B: Delikatne sylwetki lisci palmowych i pnacza na skrajnych gornych
 * naroznikach ekranu (~1.12x paralaksa, max ~46px). Nigdy nie zaslania strefy walki.
 */
function drawArena3EdgeForeground(ctx, camera) {
  if (!camera || !ctx.canvas || typeof ctx.setTransform !== 'function' || typeof ctx.scale !== 'function') return;
  const logicalW = (ctx.canvas.clientWidth || ctx.canvas.width || 1280);
  const logicalH = (ctx.canvas.clientHeight || ctx.canvas.height || 720);
  if (logicalW < 320 || logicalH < 200) return;

  const camX = camera.x || 0;
  const camY = camera.y || 0;
  const shiftX = Math.max(-24, Math.min(24, -(camX - 1800) * 0.015));
  const shiftY = Math.max(-14, Math.min(14, -(camY - 500) * 0.015));

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const dprX = ctx.canvas.width / Math.max(1, logicalW);
  const dprY = ctx.canvas.height / Math.max(1, logicalH);
  ctx.scale(dprX, dprY);

  ctx.fillStyle = 'rgba(3, 10, 9, 0.84)';
  // Lewy gorny naroznik - sylwetki lisci dzungli
  ctx.beginPath();
  ctx.moveTo(-20, -20);
  ctx.lineTo(74 + shiftX * 0.6, -20);
  ctx.quadraticCurveTo(38 + shiftX * 0.7, 26 + shiftY * 0.5, 16 + shiftX * 0.5, 84 + shiftY * 0.6);
  ctx.quadraticCurveTo(34 + shiftX * 0.6, 118 + shiftY * 0.7, -20, 164 + shiftY * 0.5);
  ctx.closePath();
  ctx.fill();

  // Prawy gorny naroznik - sylwetki lisci dzungli
  ctx.beginPath();
  ctx.moveTo(logicalW + 20, -20);
  ctx.lineTo(logicalW - 78 + shiftX * 0.6, -20);
  ctx.quadraticCurveTo(logicalW - 42 + shiftX * 0.7, 28 + shiftY * 0.5, logicalW - 18 + shiftX * 0.5, 90 + shiftY * 0.6);
  ctx.quadraticCurveTo(logicalW - 36 + shiftX * 0.6, 126 + shiftY * 0.7, logicalW + 20, 172 + shiftY * 0.5);
  ctx.closePath();
  ctx.fill();

  // Dyskretne zwisajace pnacza w samych rogach + ksiezycowy kontur
  ctx.strokeStyle = 'rgba(4, 15, 12, 0.88)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(26 + shiftX * 0.9, 0);
  ctx.quadraticCurveTo(36 + shiftX * 1.12, 54 + shiftY * 0.8, 22 + shiftX * 1.05, 108 + shiftY * 0.9);
  ctx.moveTo(logicalW - 28 + shiftX * 0.9, 0);
  ctx.quadraticCurveTo(logicalW - 38 + shiftX * 1.12, 62 + shiftY * 0.8, logicalW - 24 + shiftX * 1.05, 116 + shiftY * 0.9);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(132, 206, 214, 0.14)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(74 + shiftX * 0.6, -12);
  ctx.quadraticCurveTo(38 + shiftX * 0.7, 26 + shiftY * 0.5, 16 + shiftX * 0.5, 84 + shiftY * 0.6);
  ctx.moveTo(logicalW - 78 + shiftX * 0.6, -12);
  ctx.quadraticCurveTo(logicalW - 42 + shiftX * 0.7, 28 + shiftY * 0.5, logicalW - 18 + shiftX * 0.5, 90 + shiftY * 0.6);
  ctx.stroke();

  ctx.restore();
}

export function drawArena3Foreground(ctx, camera) {
  if (!ctx) return;

  ctx.save();

  const camL = camera ? camera.x - 200 : 0;
  const camR = camera ? camera.x + (camera.viewWidth || 2000) + 200 : 4400;
  const camT = camera ? (camera.y - 140) : -200;
  const camB = camera ? (camera.y + (camera.viewHeight || 1200) + 140) : 1600;

  const leftOvalPoints = getLeftOvalPoints();
  const rightOvalPoints = getRightOvalPoints();

  // WARSTWA 1: FUNDAMENTY, GLEBOKIE SLUPY I KESONY ZANURZONE W ZIEMI I WODZIE
  drawAnchorBlock(ctx, ANCHOR_LEFT_X, camL, camR);
  drawAnchorBlock(ctx, ANCHOR_RIGHT_X, camL, camR);

  drawTowerStructure(ctx, true, camL, camR, camT, camB);
  drawTowerStructure(ctx, false, camL, camR, camT, camB);

  drawBridgePylon(ctx, 'left', camL, camR, PYLON_TOP_Y);
  drawBridgePylon(ctx, 'right', camL, camR, PYLON_TOP_Y);

  drawGentleApproachStilts(ctx, true, camL, camR, camT, camB);
  drawGentleApproachStilts(ctx, false, camL, camR, camT, camB);

  // WARSTWA 2: BAZALTOWE PODLOZE DZUNGLI I ZAROSNIETE SKARPY
  if (camL < 1850 && camR > -50) {
    drawBasaltRiverCliff(ctx, true, leftOvalPoints, leftOvalPoints, rightOvalPoints);
  }
  if (camL < 4450 && camR > 2600) {
    drawBasaltRiverCliff(ctx, false, rightOvalPoints, leftOvalPoints, rightOvalPoints);
  }

  // WARSTWA 3: ZYWA RZEKA I NATURALNE POLACZENIE SKARP BRZEGOWYCH Z TAFLA WODY
  drawRiverWaterZone(ctx, camL, camR);
  drawShorelineEmbankmentCaps(ctx, camL, camR);

  // WARSTWA 4: POMOSTY 2.5D, KLADKI RAMP, GNIAZDA OBSERWACYJNE I LINY/LANCUCHY NOSNE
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

  // WARSTWA 5: DELIKATNY FOREGROUND NA SKRAJNYCH GORNYCH NAROZNIKACH
  drawArena3EdgeForeground(ctx, camera);

  ctx.restore();
}

export function resetArena3RenderCache() {
  waterFoamEllipses.length = 0;
  resetTerrainRenderCache();
  resetTowersRenderCache();
  resetPylonsRenderCache();
  resetRampsRenderCache();
  resetRubbleRenderCache();
  resetWeatheredAssetsCache();
  resetArena3ShipMortars();
  resetArena3BackgroundCaches();
}
