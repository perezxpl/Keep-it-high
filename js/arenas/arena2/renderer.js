// =========================================================================
// ARENAS/ARENA2/RENDERER.JS - RENDER MALARSKICH MODULOW WEBP V8B (9-ARG DRAWIMAGE)
// Warstwy PRZED postaciami (drawArena2Architecture):
//   Plan 2 (48 px, 0 kolizji) -> cienie wlotow -> Plan 1 (FLOOR + rury 56 px) ->
//   zlaczki 2.5D -> przeloty breaches -> zawory V1-V5 -> zrzuty kwasu V2/V5
// Warstwy NAD postaciami (drawArena2Foreground):
//   w 100% nieprzezroczyste kanaly tunelowe 200 px (proste, kolanka, flansze, ruptured, wlazy) ->
//   zewnetrzne znaczniki przeplywu V1/V3/V4 -> rentgen wylacznie dla lokalnego gracza
// ZERO ctx.clip(), ZERO createPattern(), ZERO rotate(), ZERO gradients, ZERO shadowBlur,
// ZERO filter, ZERO gCO!='source-over', ZERO alokacji GC, ZERO EMOJIS.
// =========================================================================

import {
  ARENA_2_CONFIG,
  ARENA_2_LABYRINTH_V8
} from './layout.js';
import {
  ARENA_2_VALVE_STATES,
  ARENA_2_AIRFLOW_STATE
} from './state.js';
import {
  drawArena2Background,
  drawPandoraBackground,
  drawMonumentalCenterTurbine,
  drawRotatingHazardBeacons
} from './background.js';
import {
  drawSewerPipes,
  drawSewerImpacts,
  ARENA_2_SEWER_PIPES
} from './sewerPipes.js';
import {
  drawSubmergedAcidSkeletons
} from './submergedSkeletons.js';
import {
  KITBASH_ATLAS_URLS,
  getKitbashSpriteDef,
  getKitbashSpriteFrame
} from './kitbashCatalog.js';
import {
  getActiveArena2VisualProps,
  shouldHideLegacyArena2Pipes,
  setArena2VisualPropsForTest
} from './visualProps.js';

export {
  drawArena2Background,
  drawPandoraBackground,
  drawMonumentalCenterTurbine,
  drawRotatingHazardBeacons,
  drawSewerPipes,
  drawSewerImpacts,
  ARENA_2_SEWER_PIPES,
  drawSubmergedAcidSkeletons,
  setArena2VisualPropsForTest
};

const WORLD_W = ARENA_2_CONFIG.width || 4000;

// =========================================================================
// PREALOKOWANY REJESTR 10 OBRAZOW WEBP I WSPOLRZEDNYCH ATLASOW (0 ALOKACJI)
// =========================================================================
const PIPE_ASSET_URLS = {
  pipeP1H: 'assets/arena2/pipe_p1_h.webp',
  pipeP1V: 'assets/arena2/pipe_p1_v.webp',
  pipeP2H: 'assets/arena2/pipe_p2_h.webp',
  pipeP2V: 'assets/arena2/pipe_p2_v.webp',
  pipeFittings: 'assets/arena2/pipe_p1_fittings.webp',
  pipeValve: 'assets/arena2/pipe_valve_unit.webp',
  tunnelClosedH: 'assets/arena2/tunnel_closed_h.webp',
  tunnelClosedV: 'assets/arena2/tunnel_closed_v.webp',
  tunnelElbows: 'assets/arena2/tunnel_elbows.webp',
  tunnelCapsHoles: 'assets/arena2/tunnel_caps_holes.webp'
};

const _pipeAssets = {
  pipeP1H: null,
  pipeP1V: null,
  pipeP2H: null,
  pipeP2V: null,
  pipeFittings: null,
  pipeValve: null,
  tunnelClosedH: null,
  tunnelClosedV: null,
  tunnelElbows: null,
  tunnelCapsHoles: null,
  kitbashBasic: null,
  kitbashDamaged: null,
  kitbashFittings: null,
  initDone: false
};

const _pipeAssetsStatus = {
  pipeP1HReady: false,
  pipeP1VReady: false,
  pipeP2HReady: false,
  pipeP2VReady: false,
  pipeFittingsReady: false,
  pipeValveReady: false,
  tunnelClosedHReady: false,
  tunnelClosedVReady: false,
  tunnelElbowsReady: false,
  tunnelCapsHolesReady: false,
  kitbashBasicReady: false,
  kitbashDamagedReady: false,
  kitbashFittingsReady: false
};

const FITTING_ATLAS_MAP = {
  TL: { sx: 0, sy: 0, sw: 56, sh: 56 },
  TR: { sx: 56, sy: 0, sw: 56, sh: 56 },
  BL: { sx: 112, sy: 0, sw: 56, sh: 56 },
  BR: { sx: 168, sy: 0, sw: 56, sh: 56 },
  BG_L: { sx: 0, sy: 56, sw: 56, sh: 56 },
  BG_R: { sx: 56, sy: 56, sw: 56, sh: 56 },
  BG_V: { sx: 112, sy: 56, sw: 56, sh: 56 },
  RUPTURED_R: { sx: 168, sy: 56, sw: 56, sh: 56 },
  RUPTURED_L: { sx: 0, sy: 112, sw: 56, sh: 56 },
  P2_ELBOW_TL: { sx: 56, sy: 112, sw: 48, sh: 48 },
  P2_ELBOW_TR: { sx: 112, sy: 112, sw: 48, sh: 48 },
  FLANGE_RING_56: { sx: 168, sy: 112, sw: 56, sh: 56 },
  P1_COLLAR_V: { sx: 0, sy: 168, sw: 12, sh: 62 },
  P1_COLLAR_H: { sx: 16, sy: 168, sw: 62, sh: 12 }
};

const TUNNEL_ELBOW_MAP = {
  TL: { sx: 0, sy: 0, sw: 200, sh: 200 },
  TR: { sx: 200, sy: 0, sw: 200, sh: 200 },
  BL: { sx: 0, sy: 200, sw: 200, sh: 200 },
  BR: { sx: 200, sy: 200, sw: 200, sh: 200 }
};

const TUNNEL_CAP_MAP = {
  FLANGE_L: { sx: 0, sy: 0, sw: 64, sh: 200 },
  FLANGE_R: { sx: 64, sy: 0, sw: 64, sh: 200 },
  RUPTURED_L: { sx: 128, sy: 0, sw: 80, sh: 200 },
  RUPTURED_R: { sx: 208, sy: 0, sw: 80, sh: 200 },
  COLLAR_V: { sx: 288, sy: 0, sw: 28, sh: 212 },
  HATCH_LEFT: { sx: 320, sy: 0, sw: 44, sh: 192 },
  HATCH_RIGHT: { sx: 368, sy: 0, sw: 44, sh: 192 },
  HATCH_TOP: { sx: 0, sy: 216, sw: 192, sh: 44 },
  HATCH_BOT: { sx: 0, sy: 264, sw: 192, sh: 44 },
  FLANGE_V_TOP: { sx: 200, sy: 216, sw: 200, sh: 64 },
  COLLAR_H: { sx: 200, sy: 288, sw: 212, sh: 28 }
};

function isImgReady(img) {
  return !!(img && img.complete && img.naturalWidth > 0);
}

function loadPipeImage(url) {
  const img = new Image();
  img.src = url;
  return img;
}

export function ensureArena2PipeAssets() {
  if (_pipeAssets.initDone || typeof Image === 'undefined') return;
  _pipeAssets.initDone = true;
  _pipeAssets.pipeP1H = loadPipeImage(PIPE_ASSET_URLS.pipeP1H);
  _pipeAssets.pipeP1V = loadPipeImage(PIPE_ASSET_URLS.pipeP1V);
  _pipeAssets.pipeP2H = loadPipeImage(PIPE_ASSET_URLS.pipeP2H);
  _pipeAssets.pipeP2V = loadPipeImage(PIPE_ASSET_URLS.pipeP2V);
  _pipeAssets.pipeFittings = loadPipeImage(PIPE_ASSET_URLS.pipeFittings);
  _pipeAssets.pipeValve = loadPipeImage(PIPE_ASSET_URLS.pipeValve);
  _pipeAssets.tunnelClosedH = loadPipeImage(PIPE_ASSET_URLS.tunnelClosedH);
  _pipeAssets.tunnelClosedV = loadPipeImage(PIPE_ASSET_URLS.tunnelClosedV);
  _pipeAssets.tunnelElbows = loadPipeImage(PIPE_ASSET_URLS.tunnelElbows);
  _pipeAssets.tunnelCapsHoles = loadPipeImage(PIPE_ASSET_URLS.tunnelCapsHoles);
  _pipeAssets.kitbashBasic = loadPipeImage(KITBASH_ATLAS_URLS.kitbash_pipes_basic);
  _pipeAssets.kitbashDamaged = loadPipeImage(KITBASH_ATLAS_URLS.kitbash_pipes_damaged);
  _pipeAssets.kitbashFittings = loadPipeImage(KITBASH_ATLAS_URLS.kitbash_pipes_fittings);
}

export function setArena2PipeAssetsForTest(overrides) {
  if (overrides === null) {
    _pipeAssets.initDone = true;
    _pipeAssets.pipeP1H = null;
    _pipeAssets.pipeP1V = null;
    _pipeAssets.pipeP2H = null;
    _pipeAssets.pipeP2V = null;
    _pipeAssets.pipeFittings = null;
    _pipeAssets.pipeValve = null;
    _pipeAssets.tunnelClosedH = null;
    _pipeAssets.tunnelClosedV = null;
    _pipeAssets.tunnelElbows = null;
    _pipeAssets.tunnelCapsHoles = null;
    _pipeAssets.kitbashBasic = null;
    _pipeAssets.kitbashDamaged = null;
    _pipeAssets.kitbashFittings = null;
    return;
  }
  if (overrides && typeof overrides === 'object') {
    _pipeAssets.initDone = true;
    const keys = Object.keys(PIPE_ASSET_URLS);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (k in overrides) _pipeAssets[k] = overrides[k];
    }
    if ('kitbashBasic' in overrides) _pipeAssets.kitbashBasic = overrides.kitbashBasic;
    if ('kitbashDamaged' in overrides) _pipeAssets.kitbashDamaged = overrides.kitbashDamaged;
    if ('kitbashFittings' in overrides) _pipeAssets.kitbashFittings = overrides.kitbashFittings;
  }
}

export function getArena2PipeAssetsStatus() {
  _pipeAssetsStatus.pipeP1HReady = isImgReady(_pipeAssets.pipeP1H);
  _pipeAssetsStatus.pipeP1VReady = isImgReady(_pipeAssets.pipeP1V);
  _pipeAssetsStatus.pipeP2HReady = isImgReady(_pipeAssets.pipeP2H);
  _pipeAssetsStatus.pipeP2VReady = isImgReady(_pipeAssets.pipeP2V);
  _pipeAssetsStatus.pipeFittingsReady = isImgReady(_pipeAssets.pipeFittings);
  _pipeAssetsStatus.pipeValveReady = isImgReady(_pipeAssets.pipeValve);
  _pipeAssetsStatus.tunnelClosedHReady = isImgReady(_pipeAssets.tunnelClosedH);
  _pipeAssetsStatus.tunnelClosedVReady = isImgReady(_pipeAssets.tunnelClosedV);
  _pipeAssetsStatus.tunnelElbowsReady = isImgReady(_pipeAssets.tunnelElbows);
  _pipeAssetsStatus.tunnelCapsHolesReady = isImgReady(_pipeAssets.tunnelCapsHoles);
  _pipeAssetsStatus.kitbashBasicReady = isImgReady(_pipeAssets.kitbashBasic);
  _pipeAssetsStatus.kitbashDamagedReady = isImgReady(_pipeAssets.kitbashDamaged);
  _pipeAssetsStatus.kitbashFittingsReady = isImgReady(_pipeAssets.kitbashFittings);
  return _pipeAssetsStatus;
}

if (typeof window !== 'undefined') {
  ensureArena2PipeAssets();
}

const _boundsScratch = {
  viewLeft: -100,
  viewRight: 2020,
  viewTop: -100,
  viewBottom: 2500
};

function getArena2RenderBounds(ctx, camera) {
  const canvasW = (ctx.canvas && ctx.canvas.width) || (typeof window !== 'undefined' ? window.innerWidth : 1920);
  const canvasH = (ctx.canvas && ctx.canvas.height) || (typeof window !== 'undefined' ? window.innerHeight : 1080);
  const camZoom = (camera && camera.zoom) ? camera.zoom : 1;
  const camX = (camera && typeof camera.x === 'number') ? camera.x : 0;
  const camY = (camera && typeof camera.y === 'number') ? camera.y : 0;
  const viewW = (camera && typeof camera.viewWidth === 'number' && camera.viewWidth > 0) ? camera.viewWidth : (canvasW / camZoom);
  const viewH = (camera && typeof camera.viewHeight === 'number' && camera.viewHeight > 0) ? camera.viewHeight : (canvasH / camZoom);
  _boundsScratch.viewLeft = camX - 140;
  _boundsScratch.viewRight = camX + viewW + 140;
  _boundsScratch.viewTop = camY - 140;
  _boundsScratch.viewBottom = camY + viewH + 140;
  return _boundsScratch;
}

function isRectVisible(x, y, w, h, b) {
  return (x + w >= b.viewLeft && x <= b.viewRight && y + h >= b.viewTop && y <= b.viewBottom);
}

// =========================================================================
// PREALOKOWANE PARAMETRY STRUG POWIETRZA (V1, V3, V4) I KWASU (V2, V5)
// =========================================================================
const V3_AIR_STREAKS = [
  { rx: 12, w: 2, h: 42, speed: 310, offset: 40, alpha: 0.42, bright: false },
  { rx: 24, w: 3, h: 56, speed: 370, offset: 210, alpha: 0.54, bright: true },
  { rx: 36, w: 2, h: 38, speed: 280, offset: 480, alpha: 0.38, bright: false },
  { rx: 48, w: 2, h: 62, speed: 410, offset: 720, alpha: 0.50, bright: true },
  { rx: 60, w: 3, h: 46, speed: 340, offset: 150, alpha: 0.44, bright: false },
  { rx: 72, w: 2, h: 58, speed: 390, offset: 610, alpha: 0.56, bright: true },
  { rx: 84, w: 3, h: 40, speed: 300, offset: 890, alpha: 0.45, bright: false },
  { rx: 96, w: 2, h: 64, speed: 430, offset: 330, alpha: 0.52, bright: true },
  { rx: 108, w: 2, h: 44, speed: 325, offset: 540, alpha: 0.40, bright: false },
  { rx: 120, w: 3, h: 52, speed: 365, offset: 820, alpha: 0.50, bright: true }
];

const AIR_H_SHELL_LANES = [34, 100];
const AIR_H_EXHAUST_STREAKS = [
  { ry: 22, w: 22, speed: 240, offset: 6, bright: true },
  { ry: 44, w: 16, speed: 290, offset: 28, bright: false },
  { ry: 68, w: 24, speed: 265, offset: 44, bright: true },
  { ry: 90, w: 18, speed: 310, offset: 16, bright: false },
  { ry: 112, w: 20, speed: 255, offset: 36, bright: true }
];

const ACID_WARMUP_DROPS = [
  { rx: 31, w: 4, h: 9, speed: 250, offset: 0 },
  { rx: 38, w: 5, h: 11, speed: 315, offset: 62 },
  { rx: 45, w: 4, h: 8, speed: 280, offset: 128 },
  { rx: 35, w: 3, h: 10, speed: 345, offset: 185 }
];

const ACID_STREAM_DROPS = [
  { dx: -19, w: 3, h: 12, speed: 340, offset: 18, bright: false },
  { dx: -11, w: 4, h: 16, speed: 410, offset: 84, bright: true },
  { dx: -4, w: 3, h: 14, speed: 380, offset: 152, bright: false },
  { dx: 3, w: 4, h: 18, speed: 430, offset: 46, bright: true },
  { dx: 10, w: 3, h: 13, speed: 355, offset: 120, bright: false },
  { dx: 16, w: 4, h: 15, speed: 395, offset: 204, bright: true },
  { dx: -7, w: 3, h: 11, speed: 365, offset: 228, bright: false }
];

const ACID_SPLASH_PIXELS = [
  { dirX: -1, maxDist: 34, maxJump: 14, w: 4, h: 3, speed: 2.4, phase: 0.05, bright: true },
  { dirX: -1, maxDist: 26, maxJump: 19, w: 3, h: 3, speed: 2.9, phase: 0.42, bright: false },
  { dirX: -1, maxDist: 40, maxJump: 11, w: 5, h: 3, speed: 2.1, phase: 0.74, bright: true },
  { dirX: 1, maxDist: 32, maxJump: 16, w: 4, h: 3, speed: 2.6, phase: 0.18, bright: false },
  { dirX: 1, maxDist: 38, maxJump: 12, w: 5, h: 3, speed: 2.2, phase: 0.56, bright: true },
  { dirX: 1, maxDist: 24, maxJump: 20, w: 3, h: 3, speed: 3.1, phase: 0.85, bright: false }
];

// =========================================================================
// POMOCNIKI KAFELKOWANIA 9-ARG DRAWIMAGE + LEKKI FALLBACK FILLRECT
// =========================================================================
function drawClippedHorizRect(ctx, rawX, y, rawW, h, minX, maxX) {
  const x0 = rawX < minX ? minX : rawX;
  const x1 = (rawX + rawW) > maxX ? maxX : (rawX + rawW);
  const w = x1 - x0;
  if (w > 0) ctx.fillRect(x0, y, w, h);
}

function drawClippedVertRect(ctx, x, rawY, w, rawH, minY, maxY) {
  const y0 = rawY < minY ? minY : rawY;
  const y1 = (rawY + rawH) > maxY ? maxY : (rawY + rawH);
  const h = y1 - y0;
  if (h > 0) ctx.fillRect(x, y0, w, h);
}

function drawTiledHoriz(ctx, img, tileW, sy, sh, dx, dy, dw, dh) {
  let pos = 0;
  while (pos < dw) {
    const segW = Math.min(tileW, dw - pos);
    ctx.drawImage(img, 0, sy, segW, sh, dx + pos, dy, segW, dh);
    pos += segW;
  }
}

function drawTiledVert(ctx, img, tileH, sx, sw, dx, dy, dw, dh) {
  let pos = 0;
  while (pos < dh) {
    const segH = Math.min(tileH, dh - pos);
    ctx.drawImage(img, sx, 0, sw, segH, dx, dy + pos, dw, segH);
    pos += segH;
  }
}

function drawFallbackCastIronRect(ctx, x, y, w, h, mainColor, hiColor, loColor, isVertical) {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = mainColor;
  ctx.fillRect(x, y, w, h);
  if (isVertical) {
    ctx.fillStyle = hiColor;
    ctx.fillRect(x + 2, y, Math.min(6, w), h);
    ctx.fillStyle = loColor;
    ctx.fillRect(x + w - Math.min(6, w), y, Math.min(6, w), h);
  } else {
    ctx.fillStyle = hiColor;
    ctx.fillRect(x, y, w, Math.min(5, h));
    ctx.fillStyle = loColor;
    ctx.fillRect(x, y + h - Math.min(6, h), w, Math.min(6, h));
  }
}

// =========================================================================
// WARSTWA 1 (POD POSTACIAMI): PLAN 2 (48 px, ZERO KOLIZJI)
// =========================================================================
function drawPlan2HorizSegment(ctx, x, y, w, h) {
  if (w <= 0 || h <= 0) return;
  const img = _pipeAssets.pipeP2H;
  if (isImgReady(img)) {
    drawTiledHoriz(ctx, img, 512, 0, 48, x, y, w, h);
  } else {
    drawFallbackCastIronRect(ctx, x, y, w, h, '#2c2f26', '#464134', '#181a15', false);
  }
}

function drawPlan2VertSegment(ctx, x, y, w, h) {
  if (w <= 0 || h <= 0) return;
  const img = _pipeAssets.pipeP2V;
  if (isImgReady(img)) {
    drawTiledVert(ctx, img, 512, 0, 48, x, y, w, h);
  } else {
    drawFallbackCastIronRect(ctx, x, y, w, h, '#2c2f26', '#464134', '#181a15', true);
  }
}

function drawV8Plan2Pipes(ctx, plan2Pipes, b) {
  const fitImg = _pipeAssets.pipeFittings;
  const hasFit = isImgReady(fitImg);

  for (let i = 0; i < plan2Pipes.length; i++) {
    const p = plan2Pipes[i];
    if (!isRectVisible(p.x - 24, p.y - 24, p.w + 48, p.h + 48, b)) continue;

    if (p.orient === 'ARCH') {
      // Dociagniecie nog luku ARCH pod gniazda DEPTH_BG Planu 1 (+20 px zakladki)
      const legH = Math.max(0, p.h - 48 + 20);
      if (legH > 0) {
        drawPlan2VertSegment(ctx, p.x, p.y + 48, 48, legH);
        drawPlan2VertSegment(ctx, p.x + p.w - 48, p.y + 48, 48, legH);
      }
      const spanW = Math.max(0, p.w - 96);
      if (spanW > 0) {
        drawPlan2HorizSegment(ctx, p.x + 48, p.y, spanW, 48);
      }
      if (hasFit) {
        const tl = FITTING_ATLAS_MAP.P2_ELBOW_TL;
        const tr = FITTING_ATLAS_MAP.P2_ELBOW_TR;
        ctx.drawImage(fitImg, tl.sx, tl.sy, tl.sw, tl.sh, p.x, p.y, 48, 48);
        ctx.drawImage(fitImg, tr.sx, tr.sy, tr.sw, tr.sh, p.x + p.w - 48, p.y, 48, 48);
      } else {
        drawFallbackCastIronRect(ctx, p.x, p.y, 48, 48, '#232b28', '#33403c', '#181e1c', false);
        drawFallbackCastIronRect(ctx, p.x + p.w - 48, p.y, 48, 48, '#232b28', '#33403c', '#181e1c', false);
      }
    } else if (p.orient === 'V') {
      const topExt = p.y > 0 ? 20 : 0;
      const botExt = (p.y + p.h) < 2320 ? 20 : 0;
      drawPlan2VertSegment(ctx, p.x, p.y - topExt, p.w, p.h + topExt + botExt);
    } else {
      const leftExt = p.x > 0 ? 20 : 0;
      const rightExt = (p.x + p.w) < WORLD_W ? 20 : 0;
      drawPlan2HorizSegment(ctx, p.x - leftExt, p.y, p.w + leftExt + rightExt, p.h);
    }
  }
}

// =========================================================================
// WARSTWA 2: CIENIE WLOTOW/OTWOROW KANALOW TUNELOWYCH
// =========================================================================
function drawV8TunnelEntranceShadows(ctx, segments, b) {
  for (let i = 0; i < segments.length; i++) {
    const t = segments[i];
    if (!isRectVisible(t.x - 10, t.y - 10, t.w + 20, t.h + 20, b)) continue;
    const shell = t.shellThickness || 32;

    if (t.shape === 'straight' && t.orient === 'H') {
      ctx.fillStyle = 'rgba(15, 13, 10, 0.56)';
      ctx.fillRect(t.x, t.y + shell, t.w, t.h - shell * 2);
    } else if (t.shape === 'straight' && t.orient === 'V') {
      ctx.fillStyle = 'rgba(15, 13, 10, 0.56)';
      ctx.fillRect(t.x + shell, t.y, t.w - shell * 2, t.h);
    }
  }
}

// =========================================================================
// WARSTWA 3: PLAN 1 (PODLOGA + 10 NITEK RUR ZELIWA 56 PX)
// =========================================================================
function drawV8Plan1PipesAndFloor(ctx, pipes, b) {
  const imgH = _pipeAssets.pipeP1H;
  const imgV = _pipeAssets.pipeP1V;
  const hasH = isImgReady(imgH);
  const hasV = isImgReady(imgV);

  for (let i = 0; i < pipes.length; i++) {
    const p = pipes[i];
    if (!isRectVisible(p.x, p.y, p.w, p.h, b)) continue;

    if (p.kind === 'floor') {
      const startX = Math.max(0, Math.floor(b.viewLeft / 512) * 512);
      const endX = Math.min(WORLD_W, Math.ceil(b.viewRight));
      const spanW = endX - startX;
      if (spanW <= 0) continue;

      if (hasH) {
        drawTiledHoriz(ctx, imgH, 512, 0, 56, startX, p.y, spanW, 56);
      } else {
        drawFallbackCastIronRect(ctx, startX, p.y, spanW, 56, '#4f4338', '#a68e74', '#241e19', false);
      }
      ctx.fillStyle = '#1e1a16';
      ctx.fillRect(startX, p.y + 56, spanW, 24);
      continue;
    }

    if (p.kind === 'pipe_v') {
      if (hasV) {
        drawTiledVert(ctx, imgV, 512, 0, 56, p.x, p.y, p.w, p.h);
      } else {
        drawFallbackCastIronRect(ctx, p.x, p.y, p.w, p.h, '#4f4338', '#8b735c', '#1b1713', true);
      }
    } else if (hasH) {
      drawTiledHoriz(ctx, imgH, 512, 0, 56, p.x, p.y, p.w, p.h);
    } else {
      drawFallbackCastIronRect(ctx, p.x, p.y, p.w, p.h, '#4f4338', '#a68e74', '#1b1713', false);
    }
  }
}

// =========================================================================
// WARSTWA 4: ZLACZKI PLANU 1 (KOLANKA 90 STOPNI ORAZ KOLANKA 2.5D W GLAB)
// =========================================================================
function drawV8Fittings(ctx, fittings, b) {
  const fitImg = _pipeAssets.pipeFittings;
  const hasFit = isImgReady(fitImg);
  const cv = FITTING_ATLAS_MAP.P1_COLLAR_V;
  const ch = FITTING_ATLAS_MAP.P1_COLLAR_H;

  for (let i = 0; i < fittings.length; i++) {
    const f = fittings[i];
    if (!isRectVisible(f.x - 10, f.y - 10, f.w + 20, f.h + 20, b)) continue;

    if (hasFit) {
      const r = FITTING_ATLAS_MAP[f.dir];
      if (r) {
        ctx.drawImage(fitImg, r.sx, r.sy, r.sw, r.sh, f.x, f.y, f.w, f.h);

        // Opaski spawu P1_COLLAR_V / P1_COLLAR_H na stykach z rurami 56 px
        if (f.dir === 'TL') {
          ctx.drawImage(fitImg, cv.sx, cv.sy, cv.sw, cv.sh, f.x + f.w - 6, f.y - 3, cv.sw, cv.sh);
          ctx.drawImage(fitImg, ch.sx, ch.sy, ch.sw, ch.sh, f.x - 3, f.y + f.h - 6, ch.sw, ch.sh);
        } else if (f.dir === 'TR') {
          ctx.drawImage(fitImg, cv.sx, cv.sy, cv.sw, cv.sh, f.x - 6, f.y - 3, cv.sw, cv.sh);
          ctx.drawImage(fitImg, ch.sx, ch.sy, ch.sw, ch.sh, f.x - 3, f.y + f.h - 6, ch.sw, ch.sh);
        } else if (f.dir === 'BL') {
          ctx.drawImage(fitImg, ch.sx, ch.sy, ch.sw, ch.sh, f.x - 3, f.y - 6, ch.sw, ch.sh);
          ctx.drawImage(fitImg, cv.sx, cv.sy, cv.sw, cv.sh, f.x + f.w - 6, f.y - 3, cv.sw, cv.sh);
        } else if (f.dir === 'BR') {
          ctx.drawImage(fitImg, ch.sx, ch.sy, ch.sw, ch.sh, f.x - 3, f.y - 6, ch.sw, ch.sh);
          ctx.drawImage(fitImg, cv.sx, cv.sy, cv.sw, cv.sh, f.x - 6, f.y - 3, cv.sw, cv.sh);
        } else if (f.dir === 'BG_L') {
          ctx.drawImage(fitImg, cv.sx, cv.sy, cv.sw, cv.sh, f.x + f.w - 6, f.y - 3, cv.sw, cv.sh);
        } else if (f.dir === 'BG_R') {
          ctx.drawImage(fitImg, cv.sx, cv.sy, cv.sw, cv.sh, f.x - 6, f.y - 3, cv.sw, cv.sh);
        } else if (f.dir === 'BG_V') {
          ctx.drawImage(fitImg, ch.sx, ch.sy, ch.sw, ch.sh, f.x - 3, f.y - 6, ch.sw, ch.sh);
        }
        continue;
      }
    }

    if (f.kind === 'depth_bend') {
      drawFallbackCastIronRect(ctx, f.x, f.y, f.w, f.h, '#5c4b3d', '#a68e74', '#241e19', false);
      ctx.fillStyle = '#151713';
      ctx.fillRect(f.x + 16, f.y + 16, 24, 24);
    } else {
      drawFallbackCastIronRect(ctx, f.x, f.y, f.w, f.h, '#5a4a3c', '#a68e74', '#1b1713', false);
    }
  }
}

// =========================================================================
// WARSTWA 5: 6 PRZELOTOW W RURACH 56 PX + 5 ZAWOROW V1-V5
// =========================================================================
function drawV8Breaches(ctx, breaches, b) {
  const fitImg = _pipeAssets.pipeFittings;
  const hasFit = isImgReady(fitImg);
  const rr = FITTING_ATLAS_MAP.RUPTURED_R;
  const rl = FITTING_ATLAS_MAP.RUPTURED_L;

  for (let i = 0; i < breaches.length; i++) {
    const br = breaches[i];
    if (!isRectVisible(br.x - 16, br.y - 6, br.w + 32, br.h + 12, b)) continue;

    if (hasFit) {
      // Krawedz przed lewym/prawym wylotem przelotu (0 px zaslaniania otworu 160 px)
      ctx.drawImage(fitImg, rr.sx + 42, rr.sy, 14, 56, br.x - 14, br.y, 14, br.h);
      ctx.drawImage(fitImg, rl.sx, rl.sy, 14, 56, br.x + br.w, br.y, 14, br.h);
    } else {
      ctx.fillStyle = '#2a221b';
      ctx.fillRect(br.x - 6, br.y, 6, br.h);
      ctx.fillRect(br.x + br.w, br.y, 6, br.h);
    }
  }
}

function drawV8Valves(ctx, valveStates, b) {
  const valveImg = _pipeAssets.pipeValve;
  const hasValve = isImgReady(valveImg);

  for (let i = 0; i < valveStates.length; i++) {
    const v = valveStates[i];
    const drawY = v.y + v.h - 76;
    if (!isRectVisible(v.x - 8, drawY - 24, v.w + 16, 76 + 32, b)) continue;

    const isOn = !!v.isOn;
    const isFlashing = v.flashTimer > 0;

    if (hasValve) {
      const sx = isOn ? 88 : 0;
      ctx.drawImage(valveImg, sx, 0, 88, 76, v.x, drawY, 88, 76);
    } else {
      drawFallbackCastIronRect(ctx, v.x, v.y, v.w, v.h, '#4f4338', '#7c6752', '#221c17', false);
      ctx.fillStyle = isOn ? '#2dd4bf' : '#ef4444';
      ctx.fillRect(v.x + 12, v.y + 8, 14, 6);
    }

    if (isFlashing) {
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(v.x + 0.5, drawY + 0.5, 87, 75);
    }

    if (v.cooldown > 0) {
      const cdDur = v.toggleCooldown || 1.5;
      const ratio = Math.max(0, Math.min(1, v.cooldown / cdDur));
      ctx.fillStyle = '#120e0b';
      ctx.fillRect(v.x + 8, drawY - 6, 72, 3);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(v.x + 8, drawY - 6, 72 * ratio, 3);
    }

    ctx.font = '900 10px monospace';
    ctx.fillStyle = isOn ? '#2dd4bf' : '#f87171';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(isOn ? `${v.id} ON` : `${v.id} OFF`, v.x + v.w * 0.5, drawY - 8);
  }
}

function drawV8ValveIndicators(ctx, valveStates, b) {
  for (let i = 0; i < valveStates.length; i++) {
    const v = valveStates[i];
    const drawY = v.y + v.h - 76;
    if (!isRectVisible(v.x - 8, drawY - 24, v.w + 16, 76 + 32, b)) continue;

    const isOn = !!v.isOn;
    if (v.flashTimer > 0) {
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(v.x + 0.5, drawY + 0.5, 87, 75);
    }

    ctx.fillStyle = isOn ? '#2dd4bf' : '#ef4444';
    ctx.fillRect(v.x + 38, drawY + 34, 12, 8);

    if (v.cooldown > 0) {
      const cdDur = v.toggleCooldown || 1.5;
      const ratio = Math.max(0, Math.min(1, v.cooldown / cdDur));
      ctx.fillStyle = '#120e0b';
      ctx.fillRect(v.x + 8, drawY - 6, 72, 3);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(v.x + 8, drawY - 6, 72 * ratio, 3);
    }

    ctx.font = '900 10px monospace';
    ctx.fillStyle = isOn ? '#2dd4bf' : '#f87171';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(isOn ? `${v.id} ON` : `${v.id} OFF`, v.x + v.w * 0.5, drawY - 8);
  }
}

function resolveKitbashAtlasImg(atlasName) {
  if (atlasName === 'kitbash_pipes_damaged') {
    return isImgReady(_pipeAssets.kitbashDamaged) ? _pipeAssets.kitbashDamaged : null;
  }
  if (atlasName === 'kitbash_pipes_fittings') {
    return isImgReady(_pipeAssets.kitbashFittings) ? _pipeAssets.kitbashFittings : null;
  }
  return isImgReady(_pipeAssets.kitbashBasic) ? _pipeAssets.kitbashBasic : null;
}

function drawArena2KitbashLayer(ctx, props, targetLayer, b) {
  if (!props || props.length === 0) return;

  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (!p || p.layer !== targetLayer) continue;
    if (!isRectVisible(p.x, p.y, p.w, p.h, b)) continue;

    const def = getKitbashSpriteDef(p.sprite);
    if (!def) continue;
    const frame = getKitbashSpriteFrame(p.sprite, p.rot, p.flipX);
    if (!frame) continue;

    if (targetLayer !== 'foreground' && def.backSprite) {
      const backDef = getKitbashSpriteDef(def.backSprite);
      const backFrame = backDef ? getKitbashSpriteFrame(def.backSprite, p.rot, p.flipX) : null;
      const backImg = backDef ? resolveKitbashAtlasImg(backDef.atlas) : null;
      if (backImg && backFrame) {
        ctx.drawImage(backImg, backFrame.sx, backFrame.sy, backFrame.sw, backFrame.sh, p.x, p.y, p.w, p.h);
      }
    }

    const atlasImg = resolveKitbashAtlasImg(def.atlas);
    if (atlasImg) {
      ctx.drawImage(atlasImg, frame.sx, frame.sy, frame.sw, frame.sh, p.x, p.y, p.w, p.h);
    } else {
      const baseC = targetLayer === 'plan2' ? '#2c3833' : (targetLayer === 'foreground' ? '#473b31' : '#5a4a3c');
      drawFallbackCastIronRect(ctx, p.x, p.y, p.w, p.h, baseC, '#8c755e', '#171310', p.h > p.w);
    }
  }
}

function drawArena2KitbashForegroundBacks(ctx, props, b) {
  if (!props || props.length === 0) return;

  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (!p || p.layer !== 'foreground') continue;
    if (!isRectVisible(p.x, p.y, p.w, p.h, b)) continue;

    const def = getKitbashSpriteDef(p.sprite);
    if (!def || !def.backSprite) continue;

    const backDef = getKitbashSpriteDef(def.backSprite);
    if (!backDef) continue;
    const backFrame = getKitbashSpriteFrame(def.backSprite, p.rot, p.flipX);
    if (!backFrame) continue;

    const backImg = resolveKitbashAtlasImg(backDef.atlas);
    if (backImg) {
      ctx.drawImage(backImg, backFrame.sx, backFrame.sy, backFrame.sw, backFrame.sh, p.x, p.y, p.w, p.h);
    }
  }
}

// =========================================================================
// WARSTWA 6: PUNKTOWE ZRZUTY KWASU (V2, V5)
// =========================================================================
function drawAcidDripZone(ctx, v, eff, animTime, zoneIdx) {
  const nozzleW = 28;
  const nozzleH = 10;
  const nozzleX = eff.x + (eff.w - nozzleW) * 0.5;
  const nozzleY = eff.y;
  const impactY = eff.y + eff.h;
  const streamTop = nozzleY + nozzleH;
  const streamH = Math.max(1, impactY - streamTop);
  const centerX = eff.x + eff.w * 0.5;

  ctx.globalAlpha = 1.0;
  ctx.fillStyle = '#3b332b';
  ctx.fillRect(nozzleX, nozzleY, nozzleW, nozzleH);
  ctx.fillStyle = '#7c6752';
  ctx.fillRect(nozzleX + 2, nozzleY, nozzleW - 4, 3);
  ctx.fillStyle = '#181410';
  ctx.fillRect(nozzleX + 6, nozzleY + 7, 16, 3);
  if (v.isOn) {
    ctx.fillStyle = '#84cc16';
    ctx.fillRect(nozzleX + 9, nozzleY + 8, 10, 2);
  }

  if (!v.isOn) {
    ctx.globalAlpha = 0.14;
    ctx.strokeStyle = '#a3e635';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(eff.x + 0.5, eff.y + 0.5, eff.w - 1, eff.h - 1);

    ctx.globalAlpha = 0.55;
    ctx.fillStyle = '#a3e635';
    ctx.fillRect(nozzleX + 12, streamTop, 4, 5);
    return;
  }

  const warmup = v.warmup || 0;
  if (warmup < 0.4 - 1e-6) {
    ctx.globalAlpha = 0.24;
    ctx.strokeStyle = '#bef264';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(eff.x + 0.5, eff.y + 0.5, eff.w - 1, eff.h - 1);

    ctx.globalAlpha = 0.88;
    ctx.fillStyle = '#bef264';
    for (let d = 0; d < ACID_WARMUP_DROPS.length; d++) {
      const drop = ACID_WARMUP_DROPS[d];
      const phase = (animTime * drop.speed + drop.offset) % streamH;
      drawClippedVertRect(ctx, eff.x + drop.rx, streamTop + phase, drop.w, drop.h, streamTop, impactY);
    }
    return;
  }

  const wobble = Math.sin(animTime * 14 + zoneIdx * 1.7) * 3;
  const outerW = 46 + wobble;
  const midW = 28 + wobble * 0.7;
  const coreW = 12 + wobble * 0.4;

  ctx.globalAlpha = 0.24;
  ctx.fillStyle = '#4d7c0f';
  ctx.fillRect(centerX - outerW * 0.5, streamTop, outerW, streamH);

  ctx.globalAlpha = 0.52;
  ctx.fillStyle = '#84cc16';
  ctx.fillRect(centerX - midW * 0.5, streamTop, midW, streamH);

  ctx.globalAlpha = 0.72;
  ctx.fillStyle = '#d9f99d';
  ctx.fillRect(centerX - coreW * 0.5, streamTop, coreW, streamH);

  for (let d = 0; d < ACID_STREAM_DROPS.length; d++) {
    const drop = ACID_STREAM_DROPS[d];
    const phase = (animTime * drop.speed + drop.offset) % streamH;
    ctx.globalAlpha = drop.bright ? 0.85 : 0.65;
    ctx.fillStyle = drop.bright ? '#d9f99d' : '#a3e635';
    drawClippedVertRect(ctx, centerX + drop.dx, streamTop + phase, drop.w, drop.h, streamTop, impactY);
  }

  ctx.globalAlpha = 0.78;
  ctx.fillStyle = '#84cc16';
  ctx.fillRect(centerX - 44, impactY - 4, 88, 4);

  ctx.globalAlpha = 0.85;
  ctx.fillStyle = '#d9f99d';
  ctx.fillRect(centerX - 28, impactY - 3, 56, 2);

  for (let s = 0; s < ACID_SPLASH_PIXELS.length; s++) {
    const sp = ACID_SPLASH_PIXELS[s];
    const u = (animTime * sp.speed + sp.phase) % 1;
    const sx = centerX + sp.dirX * (8 + u * sp.maxDist) - sp.w * 0.5;
    const sy = impactY - sp.h - (4 * u * (1 - u) * sp.maxJump);
    ctx.globalAlpha = 0.88 * (1 - u * 0.55);
    ctx.fillStyle = sp.bright ? '#d9f99d' : '#a3e635';
    ctx.fillRect(sx, sy, sp.w, sp.h);
  }
}

function drawV8AcidDrips(ctx, valveStates, b) {
  const animTime = ARENA_2_AIRFLOW_STATE.airflowAnimTime || 0;
  ctx.save();
  try {
    for (let i = 0; i < valveStates.length; i++) {
      const v = valveStates[i];
      const eff = v.targetEffect;
      if (!eff || eff.type !== 'acid_drip' || !isRectVisible(eff.x - 16, eff.y, eff.w + 32, eff.h + 12, b)) continue;
      drawAcidDripZone(ctx, v, eff, animTime, i);
    }
    ctx.globalAlpha = 1.0;
  } finally {
    ctx.restore();
  }
}

// =========================================================================
// WARSTWA FOREGROUND 1: W 100% NIEPRZEZROCZYSTE KANALY TUNELOWE 200 PX
// =========================================================================
function drawTunnelEndCap(ctx, t, isEnd, isVertical) {
  const cap = isEnd ? t.endCap : t.startCap;
  if (!cap || cap === 'joint') return;

  const capsImg = _pipeAssets.tunnelCapsHoles;
  const hasCaps = isImgReady(capsImg);

  if (cap === 'flange') {
    if (!isVertical) {
      const r = isEnd ? TUNNEL_CAP_MAP.FLANGE_R : TUNNEL_CAP_MAP.FLANGE_L;
      const dx = isEnd ? (t.x + t.w - 10) : (t.x - 54);
      if (hasCaps) {
        ctx.drawImage(capsImg, r.sx, r.sy, r.sw, r.sh, dx, t.y - 6, 64, 212);
      } else {
        drawFallbackCastIronRect(ctx, isEnd ? (t.x + t.w - 16) : t.x, t.y - 6, 16, t.h + 12, '#6b5542', '#a68e74', '#26201a', true);
      }
    } else {
      const r = TUNNEL_CAP_MAP.FLANGE_V_TOP;
      const dy = isEnd ? (t.y + t.h - 10) : (t.y - 54);
      if (hasCaps) {
        ctx.drawImage(capsImg, r.sx, r.sy, r.sw, r.sh, t.x - 6, dy, 212, 64);
      } else {
        drawFallbackCastIronRect(ctx, t.x - 6, isEnd ? (t.y + t.h - 16) : t.y, t.w + 12, 16, '#6b5542', '#a68e74', '#26201a', false);
      }
    }
    return;
  }

  // 'ruptured' (8 px zakladki na korpus rury + opaska COLLAR_V na linii styku w drugim przebiegu)
  if (!isVertical) {
    const r = isEnd ? TUNNEL_CAP_MAP.RUPTURED_R : TUNNEL_CAP_MAP.RUPTURED_L;
    const dx = isEnd ? (t.x + t.w - 8) : (t.x - 72);
    if (hasCaps) {
      ctx.drawImage(capsImg, r.sx, r.sy, r.sw, r.sh, dx, t.y, 80, 200);
    } else {
      drawFallbackCastIronRect(ctx, isEnd ? (t.x + t.w - 12) : t.x, t.y, 12, t.h, '#1c1713', '#7c6752', '#1c1713', true);
    }
  } else {
    drawFallbackCastIronRect(ctx, t.x, isEnd ? (t.y + t.h - 12) : t.y, t.w, 12, '#1c1713', '#7c6752', '#1c1713', false);
  }
}

function drawTunnelSeamCollars(ctx, segments, capsImg, b) {
  const cv = TUNNEL_CAP_MAP.COLLAR_V;
  const ch = TUNNEL_CAP_MAP.COLLAR_H;

  for (let i = 0; i < segments.length; i++) {
    const t = segments[i];
    if (!isRectVisible(t.x - 60, t.y - 60, t.w + 120, t.h + 120, b)) continue;

    if (t.shape === 'elbow') {
      const hasTop = (t.orient === 'BL' || t.orient === 'BR');
      const hasBot = (t.orient === 'TL' || t.orient === 'TR');
      const hasLeft = (t.orient === 'TR' || t.orient === 'BR');
      const hasRight = (t.orient === 'TL' || t.orient === 'BL');

      if (hasTop) ctx.drawImage(capsImg, ch.sx, ch.sy, ch.sw, ch.sh, t.x - 6, t.y - 14, 212, 28);
      if (hasBot) ctx.drawImage(capsImg, ch.sx, ch.sy, ch.sw, ch.sh, t.x - 6, t.y + t.h - 14, 212, 28);
      if (hasLeft) ctx.drawImage(capsImg, cv.sx, cv.sy, cv.sw, cv.sh, t.x - 14, t.y - 6, 28, 212);
      if (hasRight) ctx.drawImage(capsImg, cv.sx, cv.sy, cv.sw, cv.sh, t.x + t.w - 14, t.y - 6, 28, 212);
      continue;
    }

    if (t.orient === 'H') {
      if (t.startCap === 'flange') {
        ctx.drawImage(capsImg, cv.sx, cv.sy, cv.sw, cv.sh, t.x - 4, t.y - 6, 28, 212);
      } else if (t.startCap === 'ruptured') {
        ctx.drawImage(capsImg, cv.sx, cv.sy, cv.sw, cv.sh, t.x - 14, t.y - 6, 28, 212);
      }
      if (t.endCap === 'flange') {
        ctx.drawImage(capsImg, cv.sx, cv.sy, cv.sw, cv.sh, t.x + t.w - 24, t.y - 6, 28, 212);
      } else if (t.endCap === 'ruptured') {
        ctx.drawImage(capsImg, cv.sx, cv.sy, cv.sw, cv.sh, t.x + t.w - 14, t.y - 6, 28, 212);
      }
    } else {
      if (t.startCap === 'flange') {
        ctx.drawImage(capsImg, ch.sx, ch.sy, ch.sw, ch.sh, t.x - 6, t.y - 4, 212, 28);
      }
      if (t.endCap === 'flange') {
        ctx.drawImage(capsImg, ch.sx, ch.sy, ch.sw, ch.sh, t.x - 6, t.y + t.h - 24, 212, 28);
      }
    }
  }
}

function drawV8ClosedTunnelsForeground(ctx, segments, b) {
  ctx.globalAlpha = 1.0;

  const tHImg = _pipeAssets.tunnelClosedH;
  const tVImg = _pipeAssets.tunnelClosedV;
  const elbImg = _pipeAssets.tunnelElbows;
  const capsImg = _pipeAssets.tunnelCapsHoles;
  const hasH = isImgReady(tHImg);
  const hasV = isImgReady(tVImg);
  const hasElb = isImgReady(elbImg);
  const hasCaps = isImgReady(capsImg);

  for (let i = 0; i < segments.length; i++) {
    const t = segments[i];
    if (!isRectVisible(t.x - 80, t.y - 60, t.w + 160, t.h + 120, b)) continue;

    if (t.shape === 'elbow') {
      const er = TUNNEL_ELBOW_MAP[t.orient] || TUNNEL_ELBOW_MAP.TL;
      if (hasElb) {
        ctx.drawImage(elbImg, er.sx, er.sy, er.sw, er.sh, t.x, t.y, t.w, t.h);
      } else {
        drawFallbackCastIronRect(ctx, t.x, t.y, t.w, t.h, '#473b31', '#8c755e', '#171310', false);
      }
      continue;
    }

    const shell = t.shellThickness || 32;
    const h = t.hatch;

    if (t.orient === 'H') {
      if (!h) {
        if (hasH) {
          drawTiledHoriz(ctx, tHImg, 512, 0, 200, t.x, t.y, t.w, t.h);
        } else {
          drawFallbackCastIronRect(ctx, t.x, t.y, t.w, t.h, '#473b31', '#8c755e', '#171310', false);
        }
      } else {
        const leftW = h.pos - t.x;
        const rightX = h.pos + h.size;
        const rightW = (t.x + t.w) - rightX;
        const isTop = (h.side === 'top');
        const sy = isTop ? shell : 0;
        const sh = t.h - shell;
        const bodyY = isTop ? (t.y + shell) : t.y;

        if (hasH) {
          if (leftW > 0) drawTiledHoriz(ctx, tHImg, 512, 0, 200, t.x, t.y, leftW, t.h);
          drawTiledHoriz(ctx, tHImg, 512, sy, sh, h.pos, bodyY, h.size, sh);
          if (rightW > 0) drawTiledHoriz(ctx, tHImg, 512, 0, 200, rightX, t.y, rightW, t.h);
        } else {
          if (leftW > 0) drawFallbackCastIronRect(ctx, t.x, t.y, leftW, t.h, '#473b31', '#8c755e', '#171310', false);
          drawFallbackCastIronRect(ctx, h.pos, bodyY, h.size, sh, '#473b31', '#8c755e', '#171310', false);
          if (rightW > 0) drawFallbackCastIronRect(ctx, rightX, t.y, rightW, t.h, '#473b31', '#8c755e', '#171310', false);
        }

        if (hasCaps) {
          const hr = isTop ? TUNNEL_CAP_MAP.HATCH_TOP : TUNNEL_CAP_MAP.HATCH_BOT;
          const hy = isTop ? t.y : (t.y + t.h - 44);
          ctx.drawImage(capsImg, hr.sx, hr.sy, hr.sw, hr.sh, h.pos - 16, hy, 192, 44);
        } else {
          const shellY = isTop ? t.y : (t.y + t.h - shell);
          ctx.fillStyle = '#b45309';
          ctx.fillRect(h.pos - 7, shellY, 7, shell);
          ctx.fillRect(rightX, shellY, 7, shell);
        }
      }
      drawTunnelEndCap(ctx, t, false, false);
      drawTunnelEndCap(ctx, t, true, false);
    } else {
      if (!h) {
        if (hasV) {
          drawTiledVert(ctx, tVImg, 512, 0, 200, t.x, t.y, t.w, t.h);
        } else {
          drawFallbackCastIronRect(ctx, t.x, t.y, t.w, t.h, '#473b31', '#8c755e', '#171310', true);
        }
      } else {
        const topH = h.pos - t.y;
        const botY = h.pos + h.size;
        const botH = (t.y + t.h) - botY;
        const isLeft = (h.side === 'left');
        const sx = isLeft ? shell : 0;
        const sw = t.w - shell;
        const bodyX = isLeft ? (t.x + shell) : t.x;

        if (hasV) {
          if (topH > 0) drawTiledVert(ctx, tVImg, 512, 0, 200, t.x, t.y, t.w, topH);
          drawTiledVert(ctx, tVImg, 512, sx, sw, bodyX, h.pos, sw, h.size);
          if (botH > 0) drawTiledVert(ctx, tVImg, 512, 0, 200, t.x, botY, t.w, botH);
        } else {
          if (topH > 0) drawFallbackCastIronRect(ctx, t.x, t.y, t.w, topH, '#473b31', '#8c755e', '#171310', true);
          drawFallbackCastIronRect(ctx, bodyX, h.pos, sw, h.size, '#473b31', '#8c755e', '#171310', true);
          if (botH > 0) drawFallbackCastIronRect(ctx, t.x, botY, t.w, botH, '#473b31', '#8c755e', '#171310', true);
        }

        if (hasCaps) {
          const hr = isLeft ? TUNNEL_CAP_MAP.HATCH_LEFT : TUNNEL_CAP_MAP.HATCH_RIGHT;
          const hx = isLeft ? t.x : (t.x + t.w - 44);
          ctx.drawImage(capsImg, hr.sx, hr.sy, hr.sw, hr.sh, hx, h.pos - 16, 44, 192);
        } else {
          const shellX = isLeft ? t.x : (t.x + t.w - shell);
          ctx.fillStyle = '#b45309';
          ctx.fillRect(shellX, h.pos - 7, shell, 7);
          ctx.fillRect(shellX, botY, shell, 7);
        }
      }
      drawTunnelEndCap(ctx, t, false, true);
      drawTunnelEndCap(ctx, t, true, true);
    }
  }

  // Drugi przebieg: nitowane opaski COLLAR_V / COLLAR_H na wszystkich stykach (maskowanie szwow)
  if (hasCaps) {
    drawTunnelSeamCollars(ctx, segments, capsImg, b);
  }
}

// =========================================================================
// WARSTWA FOREGROUND 2: ZEWNETRZNE ZNACZNIKI PRZEPLYWU (V1, V3, V4)
// =========================================================================
function drawV8ForegroundAirZones(ctx, valveStates, b) {
  const animTime = ARENA_2_AIRFLOW_STATE.airflowAnimTime || 0;

  for (let i = 0; i < valveStates.length; i++) {
    const v = valveStates[i];
    const eff = v.targetEffect;
    if (!eff || (eff.type !== 'air_h' && eff.type !== 'air_v')) continue;
    if (!isRectVisible(eff.x - 80, eff.y - 20, eff.w + 160, eff.h + 40, b)) continue;

    if (eff.type === 'air_v') {
      if (!v.isOn) {
        ctx.globalAlpha = 0.16;
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(eff.x + 0.5, eff.y + 0.5, eff.w - 1, eff.h - 1);
        continue;
      }

      const minY = eff.y;
      const span = eff.h;
      const maxY = minY + span;
      for (let sIdx = 0; sIdx < V3_AIR_STREAKS.length; sIdx++) {
        const s = V3_AIR_STREAKS[sIdx];
        const phase = (animTime * s.speed + s.offset) % span;
        const rawTop = maxY - phase;
        const rawBot = rawTop + s.h;
        const drawTop = rawTop < minY ? minY : rawTop;
        const drawBot = rawBot > maxY ? maxY : rawBot;
        const drawH = drawBot - drawTop;
        if (drawH > 0) {
          ctx.globalAlpha = s.alpha;
          ctx.fillStyle = s.bright ? '#a5f3fc' : '#2dd4bf';
          ctx.fillRect(eff.x + s.rx, drawTop, s.w, drawH);
        }
      }
      continue;
    }

    if (!v.isOn) {
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(eff.x + 0.5, eff.y + 0.5, eff.w - 1, eff.h - 1);
      continue;
    }

    const dir = (typeof eff.dir === 'number' && eff.dir !== 0) ? (eff.dir < 0 ? -1 : 1) : ((v.id === 'V4') ? -1 : 1);
    const minX = eff.x + 4;
    const maxX = eff.x + eff.w - 4;
    const span = eff.w;
    const step = span / 5;

    ctx.globalAlpha = 0.48;
    ctx.fillStyle = '#67e8f9';

    for (let k = 0; k < 5; k++) {
      const phase = (animTime * 190 + k * step) % span;
      const anchorX = dir > 0 ? (eff.x + phase) : (eff.x + span - phase);
      for (let l = 0; l < AIR_H_SHELL_LANES.length; l++) {
        const laneY = eff.y + AIR_H_SHELL_LANES[l] + (l === 1 ? (k % 2) * 2 : 0);
        if (dir > 0) {
          drawClippedHorizRect(ctx, anchorX - 24, laneY, 22, 2, minX, maxX);
          drawClippedHorizRect(ctx, anchorX - 6, laneY - 2, 4, 2, minX, maxX);
          drawClippedHorizRect(ctx, anchorX - 6, laneY + 2, 4, 2, minX, maxX);
          drawClippedHorizRect(ctx, anchorX - 2, laneY - 1, 3, 4, minX, maxX);
        } else {
          drawClippedHorizRect(ctx, anchorX + 2, laneY, 22, 2, minX, maxX);
          drawClippedHorizRect(ctx, anchorX + 2, laneY - 2, 4, 2, minX, maxX);
          drawClippedHorizRect(ctx, anchorX + 2, laneY + 2, 4, 2, minX, maxX);
          drawClippedHorizRect(ctx, anchorX - 1, laneY - 1, 3, 4, minX, maxX);
        }
      }
    }

    const exhaustMinX = dir > 0 ? (eff.x + eff.w) : (eff.x - 64);
    const exhaustSpan = 60;
    const exhaustMaxX = exhaustMinX + exhaustSpan;
    for (let eIdx = 0; eIdx < AIR_H_EXHAUST_STREAKS.length; eIdx++) {
      const es = AIR_H_EXHAUST_STREAKS[eIdx];
      const ePhase = (animTime * es.speed + es.offset) % exhaustSpan;
      const rawX = dir > 0 ? (exhaustMinX + ePhase) : (exhaustMaxX - ePhase - es.w);
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = es.bright ? '#a5f3fc' : '#67e8f9';
      drawClippedHorizRect(ctx, rawX, eff.y + es.ry, es.w, 2.5, exhaustMinX, exhaustMaxX);
    }
  }
  ctx.globalAlpha = 1.0;
}

// =========================================================================
// WARSTWA FOREGROUND 3: RENTGEN WYLACZNIE DLA LOKALNEGO GRACZA W KANALACH
// =========================================================================
export function isEntityInsideArena2Tunnel(entity, segments = ARENA_2_LABYRINTH_V8.tunnelSegments) {
  if (!entity || !segments) return false;
  if (typeof entity.x !== 'number' || typeof entity.y !== 'number') return false;
  const pw = entity.w || 24;
  const ph = (entity.staggerTimer > 0)
    ? 15
    : (entity.isProne ? (entity.hitboxHeight || 26) : (entity.h || 70));
  const px = entity.x;
  const py = entity.y;

  for (let i = 0; i < segments.length; i++) {
    const t = segments[i];
    if (px + pw > t.x && px < t.x + t.w && py + ph > t.y && py < t.y + t.h) {
      return true;
    }
  }
  return false;
}

export function shouldRenderTunnelXrayForEntity(entity, localPlayerRef, segments = ARENA_2_LABYRINTH_V8.tunnelSegments) {
  if (!entity) return false;
  if (entity.isBot || entity.isRemote || entity.isZombie) return false;
  if (entity.isDead || entity.dead) return false;
  if (typeof entity.hp === 'number' && entity.hp <= 0) return false;

  const ref = localPlayerRef !== undefined
    ? localPlayerRef
    : ((typeof window !== 'undefined' && window.player) ? window.player : null);
  if (ref && entity !== ref) return false;

  return isEntityInsideArena2Tunnel(entity, segments);
}

function resolveLocalPlayerForTunnelXray(localPlayerOverride) {
  if (localPlayerOverride) return localPlayerOverride;
  if (typeof window !== 'undefined' && window.player) return window.player;
  return null;
}

function drawLocalPlayerTunnelXray(ctx, lp) {
  const pw = lp.w || 24;
  const rawH = (lp.staggerTimer > 0)
    ? 15
    : (lp.isProne ? (lp.hitboxHeight || 26) : (lp.h || 70));
  const py = lp.y;
  const feetY = py + rawH;
  const visH = (lp.isCrouching && !lp.isProne) ? (lp.hitboxHeight || 45) : rawH;
  const topY = feetY - visH;
  const cx = lp.x + pw * 0.5;
  const fDir = (lp.facing < 0) ? -1 : 1;

  const isPronePose = !!(lp.isProne || lp.staggerTimer > 0);
  const torsoCy = isPronePose ? (topY + visH * 0.45) : (topY + visH * 0.38);

  let aimAngle;
  if (typeof lp.aimAngle === 'number' && Number.isFinite(lp.aimAngle)) {
    aimAngle = lp.aimAngle;
  } else if (
    typeof lp.aimX === 'number' && Number.isFinite(lp.aimX) &&
    typeof lp.aimY === 'number' && Number.isFinite(lp.aimY)
  ) {
    aimAngle = Math.atan2(lp.aimY - torsoCy, lp.aimX - cx);
  } else {
    aimAngle = (fDir < 0) ? Math.PI : 0;
  }

  ctx.save();
  try {
    if (isPronePose) {
      const headX = cx + fDir * 12;
      const headY = topY + 9;
      const headR = 5.5;
      const torsoX = cx - 12;
      const torsoY = topY + 8;
      const torsoW = 24;
      const torsoH = 10;

      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(torsoX, torsoY, torsoW, torsoH);
      ctx.fillRect(cx - fDir * 22, topY + 11, 10, 5);

      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeRect(torsoX, torsoY, torsoW, torsoH);
      ctx.beginPath();
      ctx.moveTo(cx - fDir * 12, topY + 13);
      ctx.lineTo(cx - fDir * 22, topY + 14);
      ctx.stroke();
    } else {
      const headR = 6.5;
      const headX = cx;
      const headY = topY + headR + 1.5;
      const torsoTop = headY + headR + 1.5;
      const torsoH = Math.max(14, visH * 0.36);
      const torsoW = Math.max(14, pw * 0.66);
      const torsoX = cx - torsoW * 0.5;
      const hipY = torsoTop + torsoH;
      const legSpan = Math.max(4, feetY - hipY);
      const stride = Math.max(-5, Math.min(5, (lp.vx || 0) * 0.7));

      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(torsoX, torsoTop, torsoW, torsoH);
      ctx.fillRect(cx - 5 + stride * 0.5, hipY, 4.5, legSpan);
      ctx.fillRect(cx + 0.5 - stride * 0.5, hipY, 4.5, legSpan);

      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeRect(torsoX, torsoTop, torsoW, torsoH);
      ctx.beginPath();
      ctx.moveTo(cx - 3, hipY);
      ctx.lineTo(cx - 4 + stride, feetY);
      ctx.moveTo(cx + 3, hipY);
      ctx.lineTo(cx + 4 - stride, feetY);
      ctx.stroke();
    }

    const aimLen = 38;
    const aimEndX = cx + Math.cos(aimAngle) * aimLen;
    const aimEndY = torsoCy + Math.sin(aimAngle) * aimLen;
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, torsoCy);
    ctx.lineTo(aimEndX, aimEndY);
    ctx.stroke();

    ctx.fillStyle = '#a5f3fc';
    ctx.fillRect(aimEndX - 2, aimEndY - 2, 4, 4);

    const isJetpackActive = Boolean(
      lp.isJetpacking ||
      lp.jetpackActive ||
      lp.isThrusting ||
      (lp.rocketBoots && lp.rocketBoots.dashing)
    );
    if (isJetpackActive) {
      const packX = cx - fDir * (Math.max(14, pw * 0.66) * 0.5 + 3);
      const flameTopY = torsoCy + 4;
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(packX - 3.5, flameTopY);
      ctx.lineTo(packX + 3.5, flameTopY);
      ctx.lineTo(packX, flameTopY + 13);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(cx - 5, feetY + 1, 10, 3);
    }

    ctx.globalAlpha = 1.0;
  } finally {
    ctx.restore();
  }
}

// =========================================================================
// GLOWNI KOORDYNATORZY RENDERU V8B (POD POSTACIAMI / NAD POSTACIAMI)
// =========================================================================
export function drawArena2Architecture(ctx, camera) {
  if (!ctx) return;
  ensureArena2PipeAssets();

  ctx.save();
  try {
    ctx.globalAlpha = 1.0;
    const b = getArena2RenderBounds(ctx, camera);
    const kitbashProps = getActiveArena2VisualProps();
    const hideLegacy = shouldHideLegacyArena2Pipes();

    drawArena2KitbashLayer(ctx, kitbashProps, 'plan2', b);
    if (!hideLegacy) {
      drawV8Plan2Pipes(ctx, ARENA_2_LABYRINTH_V8.plan2Pipes, b);
      drawV8TunnelEntranceShadows(ctx, ARENA_2_LABYRINTH_V8.tunnelSegments, b);
    }

    drawArena2KitbashLayer(ctx, kitbashProps, 'plan1', b);
    drawArena2KitbashForegroundBacks(ctx, kitbashProps, b);
    if (!hideLegacy) {
      drawV8Plan1PipesAndFloor(ctx, ARENA_2_LABYRINTH_V8.plan1Pipes, b);
      drawV8Fittings(ctx, ARENA_2_LABYRINTH_V8.fittings, b);
      drawV8Breaches(ctx, ARENA_2_LABYRINTH_V8.breaches, b);
      drawV8Valves(ctx, ARENA_2_VALVE_STATES, b);
    } else {
      drawV8ValveIndicators(ctx, ARENA_2_VALVE_STATES, b);
    }
    drawV8AcidDrips(ctx, ARENA_2_VALVE_STATES, b);
  } finally {
    ctx.restore();
  }
}

export function drawArena2Foreground(ctx, camera, localPlayerOverride = null) {
  if (!ctx) return;
  ensureArena2PipeAssets();

  ctx.save();
  try {
    ctx.globalAlpha = 1.0;
    const b = getArena2RenderBounds(ctx, camera);
    const kitbashProps = getActiveArena2VisualProps();
    const hideLegacy = shouldHideLegacyArena2Pipes();

    if (!hideLegacy) {
      drawV8ClosedTunnelsForeground(ctx, ARENA_2_LABYRINTH_V8.tunnelSegments, b);
    }
    drawArena2KitbashLayer(ctx, kitbashProps, 'foreground', b);
    drawV8ForegroundAirZones(ctx, ARENA_2_VALVE_STATES, b);

    const lp = resolveLocalPlayerForTunnelXray(localPlayerOverride);
    if (shouldRenderTunnelXrayForEntity(lp, lp, ARENA_2_LABYRINTH_V8.tunnelSegments)) {
      drawLocalPlayerTunnelXray(ctx, lp);
    }
    if (typeof window !== 'undefined' && typeof window._drawArena2PropEditorOverlay === 'function') {
      window._drawArena2PropEditorOverlay(ctx, b);
    }
  } finally {
    ctx.restore();
  }
}

export function drawArena2Geometry(ctx, camera) {
  drawArena2Architecture(ctx, camera);
  drawArena2Foreground(ctx, camera);
}

export function renderPandoraTerrain(ctx, camera) {
  drawArena2Geometry(ctx, camera);
}

// =========================================================================
// STUBY KOMPATYBILNOSCI WSTECZNEJ (0 ALOKACJI, 0 OPERACJI GPU)
// =========================================================================
export function drawAcidLevel() {}
export function drawAcidLake() {}
export function drawAcidFlotsam() {}
export function drawAcidUpwardUnderglow() {}
export function drawPlatformRimLighting() {}
export function drawToxicVaporMotes() {}
export function drawAcidSurfaceBubbles() {}
export function drawAcidSurgeWarningBanner() {}
export function drawTurbineWindChimney() {}
export function drawDockSteamGeysers() {}
export function drawAcidDrainVortex() {}
export function drawNearSurfaceAcidSteam() {}
export function drawAcidDeathEffects() {}
