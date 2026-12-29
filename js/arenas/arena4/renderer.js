// =========================================================================
// ARENAS/ARENA4/RENDERER.JS - CZYSTY RENDERER RASTROWY WEBP (PRZECHYLONY WRAK)
// 100% malowane warstwy rastrowe WebP (ctx.drawImage) - ZERO wektorowych platform!
// ZERO createLinearGradient, ZERO createRadialGradient, ZERO shadowBlur,
// ZERO ctx.filter, ZERO alokacji w petli draw(). ZERO EMOJIS.
// =========================================================================

import {
  ARENA_4_WORLD_W,
  ARENA_4_WORLD_H,
  ARENA_4_ASSET_URLS,
  ARENA_4_DECK_TILES
} from './layout.js';
import { getCanvasLogicalWidth, getCanvasLogicalHeight } from '../../camera.js';

const PARALLAX_SKY = 0.10;
const PARALLAX_SEA_FAR = 0.30;
const PARALLAX_FOREGROUND = 1.08;
const FG_EDGE_WORLD_W = 240;
const FG_EDGE_SRC_FRAC = 0.12;

const _layerImages = {
  sky: null,
  seaFar: null,
  hullInterior: null,
  deck0: null,
  deck1: null,
  foregroundFrame: null
};

const _deckImageList = [null, null];
let _assetsInit = false;

function isImgReady(img) {
  return !!(img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
}

function createLayerImage(url) {
  if (typeof Image === 'undefined') return null;
  const img = new Image();
  img.onerror = () => {};
  img.src = url;
  return img;
}

export function preloadArena4Backdrop() {
  if (_assetsInit || typeof Image === 'undefined') return;
  _assetsInit = true;
  _layerImages.sky = createLayerImage(ARENA_4_ASSET_URLS.sky);
  _layerImages.seaFar = createLayerImage(ARENA_4_ASSET_URLS.seaFar);
  _layerImages.hullInterior = createLayerImage(ARENA_4_ASSET_URLS.hullInterior);
  _layerImages.deck0 = createLayerImage(ARENA_4_ASSET_URLS.deck0);
  _layerImages.deck1 = createLayerImage(ARENA_4_ASSET_URLS.deck1);
  _layerImages.foregroundFrame = createLayerImage(ARENA_4_ASSET_URLS.foregroundFrame);
  _deckImageList[0] = _layerImages.deck0;
  _deckImageList[1] = _layerImages.deck1;
}

export function getArena4LayerImages() {
  preloadArena4Backdrop();
  return _layerImages;
}

function clampVal(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

/**
 * Rysuje warstwy tla i grywalnych pokladow WebP (sky 0.10, sea_far 0.30,
 * hull_interior 1.00, kafelki deck_0/deck_1 1.00) w przestrzeni ekranu
 * przed transformacja kamery. ZERO wektorowych platform, ZERO alokacji.
 */
export function drawArena4Background(ctx, camera) {
  if (!ctx) return;
  preloadArena4Backdrop();

  const W = getCanvasLogicalWidth();
  const H = getCanvasLogicalHeight();
  const camX = (camera && typeof camera.x === 'number' && Number.isFinite(camera.x)) ? camera.x : 0;
  const camY = (camera && typeof camera.y === 'number' && Number.isFinite(camera.y)) ? camera.y : 0;
  const zoom = (camera && typeof camera.zoom === 'number' && Number.isFinite(camera.zoom) && camera.zoom > 0) ? camera.zoom : 1;

  ctx.save();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#09111a';
  ctx.fillRect(0, 0, W, H);

  // 1. Warstwa 0: sztormowe niebo (nieprzezroczyste, paralaksa 0.10)
  const skyImg = _layerImages.sky;
  if (isImgReady(skyImg)) {
    const sw = skyImg.naturalWidth;
    const sh = skyImg.naturalHeight;
    const aspect = sw / sh;
    const minH = H * 1.14;
    const minW = Math.max(W * 1.14, W + ARENA_4_WORLD_W * PARALLAX_SKY * zoom * 0.25);
    const drawH = Math.max(minH, minW / aspect);
    const drawW = drawH * aspect;
    const maxPanX = Math.max(0, drawW - W);
    const maxPanY = Math.max(0, drawH - H);
    const dx = -clampVal(camX * zoom * PARALLAX_SKY, 0, maxPanX);
    const dy = -clampVal(camY * zoom * (PARALLAX_SKY * 0.7), 0, maxPanY);
    ctx.drawImage(skyImg, 0, 0, sw, sh, dx, dy, drawW, drawH);
  }

  // 2. Warstwa 1: wzburzone dalekie morze, skaly i sylwetka wraku (alfa, paralaksa 0.30)
  const seaImg = _layerImages.seaFar;
  if (isImgReady(seaImg)) {
    const sw = seaImg.naturalWidth;
    const sh = seaImg.naturalHeight;
    const worldScreenH = ARENA_4_WORLD_H * zoom;
    const drawH = Math.max(H, worldScreenH);
    const drawW = Math.max(drawH * (sw / sh), W + ARENA_4_WORLD_W * PARALLAX_SEA_FAR * zoom * 0.35);
    const maxPanX = Math.max(0, drawW - W);
    const dx = -clampVal(camX * zoom * PARALLAX_SEA_FAR, 0, maxPanX);
    const dy = (ARENA_4_WORLD_H - camY) * zoom - drawH;
    ctx.drawImage(seaImg, 0, 0, sw, sh, dx, dy, drawW, drawH);
  }

  // 3. Warstwa 2: przyciemnione wnetrze kadluba (alfa, paralaksa 1.00, bez kolizji)
  const hullImg = _layerImages.hullInterior;
  const worldDx = -camX * zoom;
  const worldDy = -camY * zoom;
  const worldDw = ARENA_4_WORLD_W * zoom;
  const worldDh = ARENA_4_WORLD_H * zoom;
  if (isImgReady(hullImg)) {
    ctx.drawImage(
      hullImg,
      0, 0, hullImg.naturalWidth, hullImg.naturalHeight,
      worldDx, worldDy, worldDw, worldDh
    );
  }

  // 4. Warstwa 3: grywalne poklady kafelkowane <= 2048 px (deck_0.webp, deck_1.webp, paralaksa 1.00)
  for (let i = 0; i < ARENA_4_DECK_TILES.length; i++) {
    const tileImg = _deckImageList[i];
    if (!isImgReady(tileImg)) continue;
    const tile = ARENA_4_DECK_TILES[i];
    const tdx = (tile.x - camX) * zoom;
    const tdw = tile.w * zoom;
    if (tdx + tdw < -4 || tdx > W + 4) continue;
    const tdy = (tile.y - camY) * zoom;
    const tdh = tile.h * zoom;
    ctx.drawImage(
      tileImg,
      0, 0, tileImg.naturalWidth, tileImg.naturalHeight,
      tdx, tdy, tdw, tdh
    );
  }

  ctx.restore();
}

/**
 * Rysuje warstwe pierwszego planu foreground_frame.webp na skrajnych krawedziach
 * lewo/prawo z paralaksa 1.08 (nie zaslania obszaru walki).
 * Wywolywane w przestrzeni swiata po transformacji kamery. ZERO alokacji.
 */
export function drawArena4Foreground(ctx, camera) {
  if (!ctx) return;
  preloadArena4Backdrop();

  const fgImg = _layerImages.foregroundFrame;
  if (!isImgReady(fgImg)) return;

  const camX = (camera && typeof camera.x === 'number' && Number.isFinite(camera.x)) ? camera.x : 0;
  const zoom = (camera && typeof camera.zoom === 'number' && Number.isFinite(camera.zoom) && camera.zoom > 0) ? camera.zoom : 1;
  const viewW = (camera && typeof camera.viewWidth === 'number' && camera.viewWidth > 0)
    ? camera.viewWidth
    : (getCanvasLogicalWidth() / zoom);

  const worldCenterX = ARENA_4_WORLD_W * 0.5;
  const camCenterX = camX + viewW * 0.5;
  const parallaxShiftX = -(camCenterX - worldCenterX) * (PARALLAX_FOREGROUND - 1.0);

  const sw = fgImg.naturalWidth;
  const sh = fgImg.naturalHeight;
  const edgeSrcW = Math.max(1, Math.round(sw * FG_EDGE_SRC_FRAC));
  const minVisX = camX - 64;
  const maxVisX = camX + viewW + 64;

  ctx.save();
  ctx.globalAlpha = 1;

  // Lewa poszarpana krawedz burty (tylko skrajny brzeg X <= ~140)
  const leftX = -100 + parallaxShiftX;
  if (leftX + FG_EDGE_WORLD_W >= minVisX && leftX <= maxVisX) {
    ctx.drawImage(
      fgImg,
      0, 0, edgeSrcW, sh,
      leftX, 0, FG_EDGE_WORLD_W, ARENA_4_WORLD_H
    );
  }

  // Prawa poszarpana krawedz burty (tylko skrajny brzeg X >= ~3860)
  const rightX = ARENA_4_WORLD_W - FG_EDGE_WORLD_W + 100 + parallaxShiftX;
  if (rightX + FG_EDGE_WORLD_W >= minVisX && rightX <= maxVisX) {
    ctx.drawImage(
      fgImg,
      sw - edgeSrcW, 0, edgeSrcW, sh,
      rightX, 0, FG_EDGE_WORLD_W, ARENA_4_WORLD_H
    );
  }

  ctx.restore();
}
