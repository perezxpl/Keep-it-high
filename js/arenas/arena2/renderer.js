// =========================================================================
// ARENAS/ARENA2/RENDERER.JS - RENDER MALARSKICH MODULOW WEBP V8B (9-ARG DRAWIMAGE)
// Warstwy PRZED postaciami (drawArena2Architecture):
//   Plan 2 (48 px, 0 kolizji) -> cienie wlotow -> Plan 1 (FLOOR + rury 56 px) ->
//   zlaczki 2.5D -> przeloty breaches
// Warstwy NAD postaciami (drawArena2Foreground):
//   w 100% nieprzezroczyste kanaly tunelowe 200 px (proste, kolanka, flansze, ruptured, wlazy) ->
//   rentgen wylacznie dla lokalnego gracza
// ZERO ctx.clip(), ZERO createPattern(), ZERO rotate(), ZERO gradients, ZERO shadowBlur,
// ZERO filter, ZERO gCO!='source-over', ZERO alokacji GC, ZERO EMOJIS.
// =========================================================================

import {
  ARENA_2_CONFIG,
  ARENA_2_LABYRINTH_V8
} from './layout.js';
import {
  drawArena2Background,
  drawPandoraBackground,
  drawMonumentalCenterTurbine,
  drawRotatingHazardBeacons
} from './background.js';
import {
  updateArena2AmbientLife,
  drawArena2AmbientLife,
  drawArena2ForegroundMist,
  resetArena2AmbientLife,
  getArena2TurbineAngle,
  ARENA2_TURBINE_UV
} from './ambientLife.js';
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
import {
  isEntityInsideArena2Tunnel,
  shouldRenderTunnelXrayForEntity,
  isPointInsideArena2TunnelCollisionInterior,
  isPointOccludedByForegroundProps,
  drawLocalPlayerThermalVision,
  updateAndDrawArena2ThermalXray
} from './tunnelThermalXray.js';

export {
  drawArena2Background,
  drawPandoraBackground,
  drawMonumentalCenterTurbine,
  drawRotatingHazardBeacons,
  updateArena2AmbientLife,
  drawArena2AmbientLife,
  drawArena2ForegroundMist,
  resetArena2AmbientLife,
  getArena2TurbineAngle,
  ARENA2_TURBINE_UV,
  drawSewerPipes,
  drawSewerImpacts,
  ARENA_2_SEWER_PIPES,
  drawSubmergedAcidSkeletons,
  setArena2VisualPropsForTest,
  isEntityInsideArena2Tunnel,
  shouldRenderTunnelXrayForEntity,
  isPointInsideArena2TunnelCollisionInterior,
  isPointOccludedByForegroundProps,
  drawLocalPlayerThermalVision
};

const WORLD_W = ARENA_2_CONFIG.width || 4000;

// =========================================================================
// PREALOKOWANY REJESTR 9 OBRAZOW WEBP I WSPOLRZEDNYCH ATLASOW (0 ALOKACJI)
// =========================================================================
const PIPE_ASSET_URLS = {
  pipeP1H: 'assets/arena2/pipe_p1_h.webp',
  pipeP1V: 'assets/arena2/pipe_p1_v.webp',
  pipeP2H: 'assets/arena2/pipe_p2_h.webp',
  pipeP2V: 'assets/arena2/pipe_p2_v.webp',
  pipeFittings: 'assets/arena2/pipe_p1_fittings.webp',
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
  tunnelClosedH: null,
  tunnelClosedV: null,
  tunnelElbows: null,
  tunnelCapsHoles: null,
  kitbashBasic: null,
  kitbashDamaged: null,
  kitbashFittings: null,
  initDone: false
};

const _kitbashAtlases = {};
const _kitbashAtlasKeys = Object.keys(KITBASH_ATLAS_URLS);
for (let i = 0; i < _kitbashAtlasKeys.length; i++) {
  _kitbashAtlases[_kitbashAtlasKeys[i]] = null;
}

const _pipeAssetsStatus = {
  pipeP1HReady: false,
  pipeP1VReady: false,
  pipeP2HReady: false,
  pipeP2VReady: false,
  pipeFittingsReady: false,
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
  _pipeAssets.tunnelClosedH = loadPipeImage(PIPE_ASSET_URLS.tunnelClosedH);
  _pipeAssets.tunnelClosedV = loadPipeImage(PIPE_ASSET_URLS.tunnelClosedV);
  _pipeAssets.tunnelElbows = loadPipeImage(PIPE_ASSET_URLS.tunnelElbows);
  _pipeAssets.tunnelCapsHoles = loadPipeImage(PIPE_ASSET_URLS.tunnelCapsHoles);
  _pipeAssets.kitbashBasic = loadPipeImage(KITBASH_ATLAS_URLS.kitbash_pipes_basic);
  _pipeAssets.kitbashDamaged = loadPipeImage(KITBASH_ATLAS_URLS.kitbash_pipes_damaged);
  _pipeAssets.kitbashFittings = loadPipeImage(KITBASH_ATLAS_URLS.kitbash_pipes_fittings);
  _kitbashAtlases.kitbash_pipes_basic = _pipeAssets.kitbashBasic;
  _kitbashAtlases.kitbash_pipes_damaged = _pipeAssets.kitbashDamaged;
  _kitbashAtlases.kitbash_pipes_fittings = _pipeAssets.kitbashFittings;
  for (let i = 0; i < _kitbashAtlasKeys.length; i++) {
    const k = _kitbashAtlasKeys[i];
    if (!_kitbashAtlases[k]) {
      _kitbashAtlases[k] = loadPipeImage(KITBASH_ATLAS_URLS[k]);
    }
  }
}

export function setArena2PipeAssetsForTest(overrides) {
  if (overrides === null) {
    _pipeAssets.initDone = true;
    _pipeAssets.pipeP1H = null;
    _pipeAssets.pipeP1V = null;
    _pipeAssets.pipeP2H = null;
    _pipeAssets.pipeP2V = null;
    _pipeAssets.pipeFittings = null;
    _pipeAssets.tunnelClosedH = null;
    _pipeAssets.tunnelClosedV = null;
    _pipeAssets.tunnelElbows = null;
    _pipeAssets.tunnelCapsHoles = null;
    _pipeAssets.kitbashBasic = null;
    _pipeAssets.kitbashDamaged = null;
    _pipeAssets.kitbashFittings = null;
    for (let i = 0; i < _kitbashAtlasKeys.length; i++) {
      _kitbashAtlases[_kitbashAtlasKeys[i]] = null;
    }
    return;
  }
  if (overrides && typeof overrides === 'object') {
    _pipeAssets.initDone = true;
    const keys = Object.keys(PIPE_ASSET_URLS);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (k in overrides) _pipeAssets[k] = overrides[k];
    }
    if ('kitbashBasic' in overrides) {
      _pipeAssets.kitbashBasic = overrides.kitbashBasic;
      _kitbashAtlases.kitbash_pipes_basic = overrides.kitbashBasic;
    }
    if ('kitbashDamaged' in overrides) {
      _pipeAssets.kitbashDamaged = overrides.kitbashDamaged;
      _kitbashAtlases.kitbash_pipes_damaged = overrides.kitbashDamaged;
    }
    if ('kitbashFittings' in overrides) {
      _pipeAssets.kitbashFittings = overrides.kitbashFittings;
      _kitbashAtlases.kitbash_pipes_fittings = overrides.kitbashFittings;
    }
    for (let i = 0; i < _kitbashAtlasKeys.length; i++) {
      const ak = _kitbashAtlasKeys[i];
      if (ak in overrides) _kitbashAtlases[ak] = overrides[ak];
    }
  }
}

export function getArena2PipeAssetsStatus() {
  _pipeAssetsStatus.pipeP1HReady = isImgReady(_pipeAssets.pipeP1H);
  _pipeAssetsStatus.pipeP1VReady = isImgReady(_pipeAssets.pipeP1V);
  _pipeAssetsStatus.pipeP2HReady = isImgReady(_pipeAssets.pipeP2H);
  _pipeAssetsStatus.pipeP2VReady = isImgReady(_pipeAssets.pipeP2V);
  _pipeAssetsStatus.pipeFittingsReady = isImgReady(_pipeAssets.pipeFittings);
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
// POMOCNIKI KAFELKOWANIA 9-ARG DRAWIMAGE + LEKKI FALLBACK FILLRECT
// =========================================================================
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

function resolveKitbashAtlasImg(atlasName) {
  if (atlasName === 'kitbash_pipes_damaged') {
    return isImgReady(_pipeAssets.kitbashDamaged) ? _pipeAssets.kitbashDamaged : null;
  }
  if (atlasName === 'kitbash_pipes_fittings') {
    return isImgReady(_pipeAssets.kitbashFittings) ? _pipeAssets.kitbashFittings : null;
  }
  if (atlasName === 'kitbash_pipes_basic') {
    return isImgReady(_pipeAssets.kitbashBasic) ? _pipeAssets.kitbashBasic : null;
  }
  const img = _kitbashAtlases[atlasName];
  return isImgReady(img) ? img : null;
}

function drawArena2KitbashProp(ctx, p, def, targetLayer) {
  const frame = getKitbashSpriteFrame(p.sprite, p.rot, p.flipX);
  if (!frame) return;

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
  } else if (!def.isDecal) {
    const baseC = targetLayer === 'plan2' ? '#2c3833' : (targetLayer === 'foreground' ? '#473b31' : '#5a4a3c');
    drawFallbackCastIronRect(ctx, p.x, p.y, p.w, p.h, baseC, '#8c755e', '#171310', p.h > p.w);
  }
}

function drawArena2KitbashLayer(ctx, props, targetLayer, b) {
  if (!props || props.length === 0) return;

  // Przebieg 1: rury, wyrwy, okna i koncowki (pod nakladkami mchu/detali)
  let hasDecals = false;
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (!p || p.layer !== targetLayer) continue;
    if (!isRectVisible(p.x, p.y, p.w, p.h, b)) continue;

    const def = getKitbashSpriteDef(p.sprite);
    if (!def) continue;
    if (def.isDecal) {
      hasDecals = true;
      continue;
    }
    drawArena2KitbashProp(ctx, p, def, targetLayer);
  }

  // Przebieg 2: dekoracje opuszczenia (mech, pnacza, grynszpan, manometr, kable) zawsze NAD rurami tej warstwy
  if (!hasDecals) return;
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (!p || p.layer !== targetLayer) continue;
    if (!isRectVisible(p.x, p.y, p.w, p.h, b)) continue;

    const def = getKitbashSpriteDef(p.sprite);
    if (!def || !def.isDecal) continue;
    drawArena2KitbashProp(ctx, p, def, targetLayer);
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
// WARSTWA FOREGROUND 3: TERMOWIZJA LOKALNEGO GRACZA (tunnelThermalXray.js)
// =========================================================================
function resolveLocalPlayerForTunnelXray(localPlayerOverride) {
  if (localPlayerOverride) return localPlayerOverride;
  if (typeof window !== 'undefined' && window.player) return window.player;
  return null;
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
    }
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

    const lp = resolveLocalPlayerForTunnelXray(localPlayerOverride);
    updateAndDrawArena2ThermalXray(ctx, lp, kitbashProps, hideLegacy);
    drawArena2ForegroundMist(
      ctx,
      b.viewLeft + 140,
      b.viewTop + 140,
      (b.viewRight - b.viewLeft) - 280,
      (b.viewBottom - b.viewTop) - 280
    );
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
