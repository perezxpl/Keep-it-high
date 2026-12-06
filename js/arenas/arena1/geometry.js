// =========================================================================
// ARENAS/ARENA1/GEOMETRY.JS - MALARSKIE SPRITE'Y WEBP 9 BRYL GOR + GLAZY
// Rysowanie bezposrednie przez drawImage + twardy frustum culling
// ZERO offscreen buforow gor, ZERO ctx.clip(), ZERO createPattern(), ZERO shadowBlur
// =========================================================================

import {
  ARENA_1_MOUNTAINS,
  ARENA_1_COVERS
} from './layout.js';

const BOULDER_SPRITE_URL = 'assets/arena1/arena1_boulder.webp';

// Jawna mapa statycznych URL-i assetow dla walidatora verify-assets-and-ios-audio.mjs
const MOUNTAIN_SPRITE_URLS = {
  a1_north_peak_west: 'assets/arena1/arena1_mtn_north_w.webp',
  a1_north_peak_east: 'assets/arena1/arena1_mtn_north_e.webp',
  a1_east_cliff_left: 'assets/arena1/arena1_mtn_east_w.webp',
  a1_east_cliff_right: 'assets/arena1/arena1_mtn_east_e.webp',
  a1_west_bastion: 'assets/arena1/arena1_mtn_west.webp',
  a1_torn_upper: 'assets/arena1/arena1_mtn_torn_upper.webp',
  a1_torn_lower: 'assets/arena1/arena1_mtn_torn_lower.webp',
  a1_lower_roots: 'assets/arena1/arena1_mtn_lower.webp',
  a1_se_massif: 'assets/arena1/arena1_mtn_se.webp'
};

const _mountainImages = new Map();
let _boulderImg = null;
let _assetsInitDone = false;
let _lastDrawnMountains = 0;
let _lastDrawnCovers = 0;

function isImageReady(img) {
  return !!(img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
}

function loadSprite(url) {
  const img = new Image();
  img.onerror = () => {};
  img.src = url;
  return img;
}

function ensureGeometryAssets() {
  if (_assetsInitDone || typeof Image === 'undefined') return;
  _assetsInitDone = true;

  for (let i = 0; i < ARENA_1_MOUNTAINS.length; i++) {
    const m = ARENA_1_MOUNTAINS[i];
    if (!m) continue;
    const url = m.spriteUrl || MOUNTAIN_SPRITE_URLS[m.id];
    if (url && !_mountainImages.has(m.id)) {
      _mountainImages.set(m.id, loadSprite(url));
    }
  }
  _boulderImg = loadSprite(BOULDER_SPRITE_URL);
}

if (typeof window !== 'undefined') {
  ensureGeometryAssets();
}

function getCameraWorldView(ctx, camera, padX = 80, padY = 120) {
  if (!camera) {
    return { left: -200, right: 4200, top: -200, bottom: 4200 };
  }
  const zoom = camera.zoom || 1;
  const cw = (ctx?.canvas?.clientWidth) || (ctx?.canvas?.width) || 1920;
  const ch = (ctx?.canvas?.clientHeight) || (ctx?.canvas?.height) || 1080;
  const viewW = (typeof camera.viewWidth === 'number' && camera.viewWidth > 0) ? camera.viewWidth : (cw / zoom);
  const viewH = (typeof camera.viewHeight === 'number' && camera.viewHeight > 0) ? camera.viewHeight : (ch / zoom);
  const camX = camera.x || 0;
  const camY = camera.y || 0;
  return {
    left: camX - padX,
    right: camX + viewW + padX,
    top: camY - padY,
    bottom: camY + viewH + padY
  };
}

function drawPolygonFallback(ctx, m) {
  const poly = m.polygon;
  if (!Array.isArray(poly) || poly.length < 3) return;

  ctx.beginPath();
  ctx.moveTo(poly[0].x, poly[0].y);
  for (let i = 1; i < poly.length; i++) {
    ctx.lineTo(poly[i].x, poly[i].y);
  }
  ctx.closePath();
  ctx.fillStyle = '#334144';
  ctx.fill();

  const topPts = m.surfacePoints;
  if (Array.isArray(topPts) && topPts.length >= 2) {
    ctx.strokeStyle = '#5a823c';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(topPts[0].x, topPts[0].y + 2);
    for (let i = 1; i < topPts.length; i++) {
      ctx.lineTo(topPts[i].x, topPts[i].y + 2);
    }
    ctx.stroke();
  }
}

export function initArena1GeometryCache() {
  ensureGeometryAssets();
  return _mountainImages;
}

export function resetArena1GeometryCache() {
  _assetsInitDone = false;
  _mountainImages.clear();
  _boulderImg = null;
  return initArena1GeometryCache();
}

export function getArena1MountainCacheStatus() {
  let totalPixels = 0;
  let maxBufferDim = 0;
  let loadedCount = 0;
  const sprites = [];

  for (let i = 0; i < ARENA_1_MOUNTAINS.length; i++) {
    const m = ARENA_1_MOUNTAINS[i];
    if (!m) continue;
    const img = _mountainImages.get(m.id);
    const ready = isImageReady(img);
    const w = ready ? img.naturalWidth : 0;
    const h = ready ? img.naturalHeight : 0;
    const pixels = w * h;
    if (ready) loadedCount++;
    totalPixels += pixels;
    if (w > maxBufferDim) maxBufferDim = w;
    if (h > maxBufferDim) maxBufferDim = h;
    sprites.push({ id: m.id, loaded: ready, width: w, height: h, pixels, bytes: pixels * 4 });
  }

  return {
    totalMountains: ARENA_1_MOUNTAINS.length,
    loadedCount,
    cachedCount: loadedCount,
    keys: ARENA_1_MOUNTAINS.map(m => m.id),
    totalPixels,
    estimatedGpuBytes: totalPixels * 4,
    maxBufferDim,
    cacheBuilds: 0,
    lastDrawnMountains: _lastDrawnMountains,
    lastDrawnCovers: _lastDrawnCovers,
    boulderLoaded: isImageReady(_boulderImg),
    sprites
  };
}

export function drawArena1Mountains(ctx, camera) {
  if (!ctx) return;
  ensureGeometryAssets();
  const view = getCameraWorldView(ctx, camera, 100, 140);
  let drawn = 0;

  for (let i = 0; i < ARENA_1_MOUNTAINS.length; i++) {
    const m = ARENA_1_MOUNTAINS[i];
    if (!m) continue;

    const box = m.spriteBox || m._polyBounds || { x: m.x, y: m.y, w: m.w, h: m.h };
    const bx = box.x;
    const by = box.y;
    const bw = box.w;
    const bh = box.h;

    if (bx + bw < view.left || bx > view.right || by + bh < view.top || by > view.bottom) {
      continue;
    }

    const img = _mountainImages.get(m.id);
    if (isImageReady(img)) {
      ctx.drawImage(img, bx, by, bw, bh);
    } else {
      drawPolygonFallback(ctx, m);
    }
    drawn++;
  }
  _lastDrawnMountains = drawn;
}

export function drawArena1MossyCovers(ctx, camera) {
  if (!ctx) return;
  ensureGeometryAssets();
  const activeList = (typeof window !== 'undefined' && Array.isArray(window.ARENA_PLATFORMS))
    ? window.ARENA_PLATFORMS.filter(p => p && p.isCover && p.type === 'mossy_boulder')
    : ARENA_1_COVERS;

  const view = getCameraWorldView(ctx, camera, 40, 40);
  const hasSprite = isImageReady(_boulderImg);
  let drawn = 0;

  for (let i = 0; i < activeList.length; i++) {
    const c = activeList[i];
    if (!c || c.intact === false || c.solid === false || c.hp <= 0) continue;
    if (c.x + c.w < view.left || c.x > view.right || c.y + c.h < view.top || c.y > view.bottom) {
      continue;
    }

    if (hasSprite) {
      const hpRatio = c.maxHp > 0 ? (c.hp / c.maxHp) : 1;
      const tier = hpRatio < 0.40 ? 2 : (hpRatio < 0.75 ? 1 : 0);
      const srcW = _boulderImg.naturalWidth;
      const srcH = _boulderImg.naturalHeight;
      const slotW = Math.floor(srcW / 3);
      const sx = Math.max(0, Math.min(srcW - slotW, tier * slotW));
      const sw = Math.max(1, Math.min(srcW - sx, slotW));
      const sy = 0;
      const sh = Math.max(1, srcH);

      ctx.drawImage(_boulderImg, sx, sy, sw, sh, c.x - 6, c.y - 42, c.w + 12, c.h + 46);
    } else {
      ctx.fillStyle = '#4f5648';
      ctx.fillRect(c.x, c.y, c.w, c.h);
    }
    drawn++;
  }
  _lastDrawnCovers = drawn;
}
