// =========================================================================
// ARENAS/ARENA4/RENDERER.JS - KOORDYNATOR 5 WARSTW OBSIDIAN CALDERA
// Warstwa 1 (backdrop.js): chlodne niebo + 2 warstwy paralaksy (0.15x, 0.35x)
// Warstwa 2 (geometry.js -> calderaCanvas): bazalt 2.5D, rampy, kratownice, detale 04
// Warstwa 3 (magma.js): zywe jezioro magmy, kry bazaltowe, bable, luna termalna
// Warstwa 4 (magma.js): dysze gejzerow (Spokoj / Ostrzezenie / Erupcja)
// Warstwa 5 (magma.js): popiol/iskry + lekki foreground (~1.12x) na skrajach ekranu
// ZERO ctx.shadowBlur, ZERO ctx.clip(), ZERO alokacji gradientow per frame
// =========================================================================

import { ARENA_4_WIDTH, ARENA_4_HEIGHT } from './state.js';
import { initCalderaBackdrop, drawCalderaBackdrop } from './backdrop.js';
import {
  initCalderaMagmaBuffers,
  drawLivingMagmaLake,
  drawGeothermalGeysers,
  drawCalderaAshAndEmbers,
  drawCalderaEdgeForeground
} from './magma.js';

/**
 * Inicjalizuje bufory warstwy tla (backdrop.js) i magmy (magma.js)
 */
export function renderCalderaBackgroundBuffer(_ctx, scale = 1) {
  initCalderaBackdrop(scale);
  initCalderaMagmaBuffers();
}

/**
 * Rysuje warstwe 1 (niebo + paralaksa 0.15x/0.35x) oraz warstwe 2 (architektura 2.5D)
 */
export function drawCalderaBackground(ctx, camera, _bgCanvas, calderaCanvas, animTime = 0) {
  const canvasW = (ctx.canvas && ctx.canvas.width) ? (ctx.canvas.clientWidth || ctx.canvas.width) : 1920;
  const canvasH = (ctx.canvas && ctx.canvas.height) ? (ctx.canvas.clientHeight || ctx.canvas.height) : 1080;
  const camX = camera ? (camera.x || 0) : 0;
  const camY = camera ? (camera.y || 0) : 0;
  const zoom = camera ? (camera.zoom || 1) : 1;

  // 1. Dalekie tlo z paralaksa (chlodny granat/popiol -> ciepla luna przy magmie)
  ctx.save();
  drawCalderaBackdrop(ctx, canvasW, canvasH, camX, camY, animTime);
  ctx.restore();

  // 2. Zbuforowana architektura bazaltowo-industrialna 2.5D w przestrzeni swiata
  if (calderaCanvas) {
    ctx.save();
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);

    ctx.drawImage(calderaCanvas, 0, 0, ARENA_4_WIDTH, ARENA_4_HEIGHT);
    drawDynamicCracksPulse(ctx, animTime);

    ctx.restore();
  }
}

/**
 * Subtelna pulsacja zaru w szczelinach obu kolumn bazaltowych (bez globalCompositeOperation='lighter')
 */
export function drawDynamicCracksGlow(ctx, animTime) {
  drawDynamicCracksPulse(ctx, animTime);
}

function drawDynamicCracksPulse(ctx, animTime) {
  const pulse = 0.55 + 0.45 * Math.sin(animTime * 2.4);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'bevel';

  // Lewa kolumna (1120..1260, bx = 1120 + 140*0.42 = 1178.8)
  ctx.strokeStyle = `rgba(255, 198, 92, ${(0.52 * pulse).toFixed(3)})`;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(1179, 510); ctx.lineTo(1186, 615); ctx.lineTo(1173, 745);
  ctx.lineTo(1190, 885); ctx.lineTo(1182, 1020); ctx.lineTo(1172, 1160);
  ctx.lineTo(1188, 1295); ctx.lineTo(1177, 1425);
  ctx.stroke();

  // Prawa kolumna (1940..2080, bx = 1940 + 140*0.58 = 2021.2)
  ctx.strokeStyle = `rgba(255, 198, 92, ${(0.52 * pulse).toFixed(3)})`;
  ctx.beginPath();
  ctx.moveTo(2021, 505); ctx.lineTo(2013, 625); ctx.lineTo(2027, 760);
  ctx.lineTo(2011, 895); ctx.lineTo(2028, 1035); ctx.lineTo(2017, 1175);
  ctx.lineTo(2030, 1305); ctx.lineTo(2021, 1435);
  ctx.stroke();

  ctx.restore();
}

/**
 * Rysuje warstwy 3, 4 i 5 (po postaciach, w przestrzeni swiata)
 */
export function drawCalderaForeground(ctx, camera, animTime, geysers, crusts, embers, magmaSplashes) {
  const zoom = (camera && camera.zoom) ? camera.zoom : 1;
  const camX = (camera && typeof camera.x === 'number') ? camera.x : 0;
  const camY = (camera && typeof camera.y === 'number') ? camera.y : 0;
  const logicalW = (ctx.canvas && (ctx.canvas.clientWidth || ctx.canvas.width)) ? (ctx.canvas.clientWidth || ctx.canvas.width) : 1280;
  const logicalH = (ctx.canvas && (ctx.canvas.clientHeight || ctx.canvas.height)) ? (ctx.canvas.clientHeight || ctx.canvas.height) : 720;

  const viewLeft = camX;
  const viewRight = camX + logicalW / zoom;
  const viewTop = camY;
  const viewBottom = camY + logicalH / zoom;

  // Warstwa 3: Zywe jezioro magmy (kry bazaltu, bable, luna termalna)
  drawLivingMagmaLake(ctx, animTime, crusts, viewLeft, viewRight);

  // Warstwa 4: Dysze geotermalne i gejzery (3 stany)
  drawGeothermalGeysers(ctx, animTime, geysers, viewLeft, viewRight);

  // Warstwa 5A: Popiol, iskry i rozbryzgi magmy
  drawCalderaAshAndEmbers(ctx, viewLeft, viewRight, viewTop, viewBottom, embers, magmaSplashes);

  // Warstwa 5B: Subtelny foreground na skrajnych krawedziach ekranu (~1.12x paralaksa)
  drawCalderaEdgeForeground(ctx, camera);
}
