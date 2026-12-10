// =========================================================================
// ARENAS/ARENA2/RENDERER.JS - RENDEROWANIE 2.5D LABIRYNTU V6 (MODULY WEBP)
// Kolejnosc warstw PRZED postaciami (drawArena2Architecture):
//   cienie wlotow/wlazow T1-T6 -> bgRisers (48px) -> podloga i rury 56px ->
//   zlaczki z atlasu -> zawory V1-V5 -> strefy non-air_h (acid_drip/air_v)
// Kolejnosc warstw NAD postaciami (drawArena2Foreground):
//   zamkniete korpusy tuneli T1-T6 -> kolnierze wlotowe i obrecze wlazow ->
//   spawy rur na dachach tuneli -> strefy air_h (V1/V4) -> rentgen lokalnego gracza
// ZERO ctx.clip(), ZERO createPattern(), ZERO gradients, ZERO shadowBlur,
// ZERO filter, ZERO gCO!='source-over', ZERO alokacji GC, ZERO EMOJIS.
// =========================================================================

import {
  ARENA_2_CONFIG,
  ARENA_2_LABYRINTH_V6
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

export {
  drawArena2Background,
  drawPandoraBackground,
  drawMonumentalCenterTurbine,
  drawRotatingHazardBeacons,
  drawSewerPipes,
  drawSewerImpacts,
  ARENA_2_SEWER_PIPES,
  drawSubmergedAcidSkeletons
};

const WORLD_W = ARENA_2_CONFIG.width || 4000;

// =========================================================================
// 1. REJESTRACJA I PREALOKACJA 7 MODULOW WEBP (ZERO ALOKACJI W PETLI KLATKI)
// =========================================================================
const PIPE_SOLID_H_URL = 'assets/arena2/pipe_solid_h.webp';
const PIPE_SOLID_V_URL = 'assets/arena2/pipe_solid_v.webp';
const PIPE_FITTINGS_ATLAS_URL = 'assets/arena2/pipe_fittings_atlas.webp';
const PIPE_BG_RISER_URL = 'assets/arena2/pipe_bg_riser.webp';
const PIPE_TUNNEL_CLOSED_URL = 'assets/arena2/pipe_tunnel_closed.webp';
const PIPE_TUNNEL_MOUTH_URL = 'assets/arena2/pipe_tunnel_mouth.webp';
const PIPE_VALVE_UNIT_URL = 'assets/arena2/pipe_valve_unit.webp';

const _pipeSprites = {
  solidH: null,
  solidV: null,
  fittingsAtlas: null,
  bgRiser: null,
  tunnelClosed: null,
  tunnelMouth: null,
  valveUnit: null
};

const _pipeSpriteTestOverrides = {
  active: false,
  solidH: null,
  solidV: null,
  fittingsAtlas: null,
  bgRiser: null,
  tunnelClosed: null,
  tunnelMouth: null,
  valveUnit: null
};

let _pipeAssetsInit = false;

function loadPipeSprite(url) {
  const img = new Image();
  img.onerror = () => {};
  img.src = url;
  return img;
}

export function ensureArena2PipeAssets() {
  if (_pipeAssetsInit || typeof Image === 'undefined') return;
  _pipeAssetsInit = true;
  _pipeSprites.solidH = loadPipeSprite(PIPE_SOLID_H_URL);
  _pipeSprites.solidV = loadPipeSprite(PIPE_SOLID_V_URL);
  _pipeSprites.fittingsAtlas = loadPipeSprite(PIPE_FITTINGS_ATLAS_URL);
  _pipeSprites.bgRiser = loadPipeSprite(PIPE_BG_RISER_URL);
  _pipeSprites.tunnelClosed = loadPipeSprite(PIPE_TUNNEL_CLOSED_URL);
  _pipeSprites.tunnelMouth = loadPipeSprite(PIPE_TUNNEL_MOUTH_URL);
  _pipeSprites.valveUnit = loadPipeSprite(PIPE_VALVE_UNIT_URL);
}

if (typeof window !== 'undefined') {
  ensureArena2PipeAssets();
}

function getActiveSprite(key) {
  return _pipeSpriteTestOverrides.active ? _pipeSpriteTestOverrides[key] : _pipeSprites[key];
}

function isSpriteReady(img) {
  return !!(img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
}

export function setArena2PipeAssetsForTest(overrides) {
  if (!overrides) {
    _pipeSpriteTestOverrides.active = false;
    _pipeSpriteTestOverrides.solidH = null;
    _pipeSpriteTestOverrides.solidV = null;
    _pipeSpriteTestOverrides.fittingsAtlas = null;
    _pipeSpriteTestOverrides.bgRiser = null;
    _pipeSpriteTestOverrides.tunnelClosed = null;
    _pipeSpriteTestOverrides.tunnelMouth = null;
    _pipeSpriteTestOverrides.valveUnit = null;
    return;
  }
  _pipeSpriteTestOverrides.active = true;
  _pipeSpriteTestOverrides.solidH = overrides.solidH ?? null;
  _pipeSpriteTestOverrides.solidV = overrides.solidV ?? null;
  _pipeSpriteTestOverrides.fittingsAtlas = overrides.fittingsAtlas ?? null;
  _pipeSpriteTestOverrides.bgRiser = overrides.bgRiser ?? null;
  _pipeSpriteTestOverrides.tunnelClosed = overrides.tunnelClosed ?? null;
  _pipeSpriteTestOverrides.tunnelMouth = overrides.tunnelMouth ?? null;
  _pipeSpriteTestOverrides.valveUnit = overrides.valveUnit ?? null;
}

export function getArena2PipeAssetsStatus() {
  return {
    solidHReady: isSpriteReady(getActiveSprite('solidH')),
    solidVReady: isSpriteReady(getActiveSprite('solidV')),
    fittingsAtlasReady: isSpriteReady(getActiveSprite('fittingsAtlas')),
    bgRiserReady: isSpriteReady(getActiveSprite('bgRiser')),
    tunnelClosedReady: isSpriteReady(getActiveSprite('tunnelClosed')),
    tunnelMouthReady: isSpriteReady(getActiveSprite('tunnelMouth')),
    valveUnitReady: isSpriteReady(getActiveSprite('valveUnit'))
  };
}

// Prealokowana mapa wspolrzednych kafli 56x56 w pipe_fittings_atlas.webp (224x168)
const FITTING_ATLAS_MAP = {
  ELBOW_TL:        { sx: 0,   sy: 0   },
  ELBOW_TR:        { sx: 56,  sy: 0   },
  ELBOW_BL:        { sx: 112, sy: 0   },
  ELBOW_BR:        { sx: 168, sy: 0   },
  T_DOWN:          { sx: 0,   sy: 56  },
  T_UP:            { sx: 56,  sy: 56  },
  T_RIGHT:         { sx: 112, sy: 56  },
  T_LEFT:          { sx: 168, sy: 56  },
  FLANGE_BG_L:     { sx: 0,   sy: 112 },
  FLANGE_BG_R:     { sx: 56,  sy: 112 },
  WELD_TUNNEL_TOP: { sx: 112, sy: 112 },
  WALL_MOUNT_CAP:  { sx: 168, sy: 112 }
};

const FLANGE_BG_LEFT_IDS = new Set(['F-A1', 'F-B1', 'F-C1', 'F-D1', 'F-E1', 'F-F1', 'F-H1']);

// Prealokowana tablica mapowan dla wszystkich zlaczek ARENA_2_LABYRINTH_V6.fittings
const _fittingAtlasCoords = ARENA_2_LABYRINTH_V6.fittings.map((f) => {
  if (f.kind === 'flange_bg') {
    return FLANGE_BG_LEFT_IDS.has(f.id) ? FITTING_ATLAS_MAP.FLANGE_BG_L : FITTING_ATLAS_MAP.FLANGE_BG_R;
  }
  if (f.kind === 'elbow') {
    if (f.dir === 'TL') return FITTING_ATLAS_MAP.ELBOW_TL;
    if (f.dir === 'TR') return FITTING_ATLAS_MAP.ELBOW_TR;
    if (f.dir === 'BL') return FITTING_ATLAS_MAP.ELBOW_BL;
    return FITTING_ATLAS_MAP.ELBOW_BR;
  }
  if (f.dir === 'T_UP') return FITTING_ATLAS_MAP.T_UP;
  if (f.dir === 'T_RIGHT') return FITTING_ATLAS_MAP.T_RIGHT;
  if (f.dir === 'T_LEFT') return FITTING_ATLAS_MAP.T_LEFT;
  return FITTING_ATLAS_MAP.T_DOWN;
});

// Prealokowane wspolrzedne spawow pionowych rur B-V1 oraz D-V2 na dachach tuneli T1 i T2
const TUNNEL_ROOF_WELDS = [
  { x: 340, y: 784 },
  { x: 820, y: 2064 }
];

// Prealokowany obiekt granic widoku (0 alokacji GC w petli klatki)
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
  _boundsScratch.viewLeft = camX - 120;
  _boundsScratch.viewRight = camX + viewW + 120;
  _boundsScratch.viewTop = camY - 120;
  _boundsScratch.viewBottom = camY + viewH + 120;
  return _boundsScratch;
}

function isRectVisible(x, y, w, h, b) {
  return (x + w >= b.viewLeft && x <= b.viewRight && y + h >= b.viewTop && y <= b.viewBottom);
}

// =========================================================================
// POMOCNIKI KAFELKOWANIA 9-ARG DRAWIMAGE (ZERO ALOKACJI)
// =========================================================================
function tileHorizontal9Arg(ctx, img, sy, sh, startX, dy, totalW) {
  let rem = totalW;
  let curX = startX;
  while (rem > 0) {
    const chunkW = rem > 512 ? 512 : rem;
    ctx.drawImage(img, 0, sy, chunkW, sh, curX, dy, chunkW, sh);
    curX += chunkW;
    rem -= chunkW;
  }
}

function tileVertical9Arg(ctx, img, sw, dx, startY, totalH) {
  let rem = totalH;
  let curY = startY;
  while (rem > 0) {
    const chunkH = rem > 512 ? 512 : rem;
    ctx.drawImage(img, 0, 0, sw, chunkH, dx, curY, sw, chunkH);
    curY += chunkH;
    rem -= chunkH;
  }
}

// =========================================================================
// WARSTWA 1 (POD POSTACIAMI): CIENIE WLOTOW I WLAZOW 160 PX
// =========================================================================
function drawLabyrinthTunnelEntranceShadows(ctx, tunnels, b) {
  for (let i = 0; i < tunnels.length; i++) {
    const t = tunnels[i];
    if (!isRectVisible(t.x - 8, t.y, t.w + 16, t.h, b)) continue;

    const shell = t.shellThickness || 32;
    const innerY = t.y + shell;
    const innerH = t.interiorHeight || (t.h - shell * 2);

    ctx.fillStyle = 'rgba(8, 13, 11, 0.72)';
    ctx.fillRect(t.x - 4, innerY, 20, innerH);
    ctx.fillRect(t.x + t.w - 16, innerY, 20, innerH);

    const hatch = t.hatch;
    if (hatch) {
      const hy = (hatch.side === 'top') ? t.y : (t.y + t.h - shell);
      ctx.fillStyle = 'rgba(8, 13, 11, 0.68)';
      ctx.fillRect(hatch.x, hy, hatch.w, shell);
      const recessY = (hatch.side === 'top') ? innerY : (innerY + innerH - 14);
      ctx.fillStyle = 'rgba(8, 13, 11, 0.42)';
      ctx.fillRect(hatch.x + 2, recessY, hatch.w - 4, 14);
    }
  }
}

// =========================================================================
// WARSTWA 2: PIONOWE RURY WSPORCZE TLA (bgRisers, 48x512 WEBP, ZERO kolizji)
// =========================================================================
function drawLabyrinthBgRisers(ctx, risers, b) {
  const imgBgRiser = getActiveSprite('bgRiser');
  const ready = isSpriteReady(imgBgRiser);

  for (let i = 0; i < risers.length; i++) {
    const r = risers[i];
    if (!isRectVisible(r.x, r.y, r.w, r.h, b)) continue;

    if (ready) {
      tileVertical9Arg(ctx, imgBgRiser, 48, r.x, r.y, r.h);
    } else {
      ctx.fillStyle = '#151e1b';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = '#1f2b27';
      ctx.fillRect(r.x + 8, r.y, 12, r.h);
    }
  }
}

// =========================================================================
// WARSTWA 3: PODLOGA (FLOOR) ORAZ PELNE RURY CIAGOW A-H (56 px WEBP)
// =========================================================================
function drawLabyrinthPipesAndFloor(ctx, pipes, b) {
  const imgSolidH = getActiveSprite('solidH');
  const imgSolidV = getActiveSprite('solidV');
  const readyH = isSpriteReady(imgSolidH);
  const readyV = isSpriteReady(imgSolidV);

  for (let i = 0; i < pipes.length; i++) {
    const p = pipes[i];
    if (!isRectVisible(p.x, p.y, p.w, p.h, b)) continue;

    if (p.kind === 'floor') {
      const startX = Math.max(0, Math.floor(b.viewLeft / 512) * 512);
      const endX = Math.min(WORLD_W, Math.ceil(b.viewRight));
      const spanW = endX - startX;
      if (spanW <= 0) continue;

      if (readyH) {
        tileHorizontal9Arg(ctx, imgSolidH, 0, 56, startX, p.y, spanW);
      } else {
        ctx.fillStyle = '#25312d';
        ctx.fillRect(startX, p.y, spanW, 56);
        ctx.fillStyle = '#485b54';
        ctx.fillRect(startX, p.y, spanW, 3);
      }
      ctx.fillStyle = '#182026';
      ctx.fillRect(startX, p.y + 56, spanW, 24);
      continue;
    }

    if (p.kind === 'pipe_v') {
      if (readyV) {
        tileVertical9Arg(ctx, imgSolidV, 56, p.x, p.y, p.h);
      } else {
        ctx.fillStyle = '#25312d';
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.fillStyle = '#3c4e48';
        ctx.fillRect(p.x + 6, p.y, 12, p.h);
      }
    } else {
      if (readyH) {
        tileHorizontal9Arg(ctx, imgSolidH, 0, 56, p.x, p.y, p.w);
      } else {
        ctx.fillStyle = '#25312d';
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.fillStyle = '#3c4e48';
        ctx.fillRect(p.x, p.y + 5, p.w, 10);
      }
    }
  }
}

// =========================================================================
// WARSTWA 4: ZLACZKI Z ATLASU (pipe_fittings_atlas.webp, 224x168, 56x56 px)
// =========================================================================
function drawLabyrinthFittings(ctx, fittings, b) {
  const imgAtlas = getActiveSprite('fittingsAtlas');
  const ready = isSpriteReady(imgAtlas);

  for (let i = 0; i < fittings.length; i++) {
    const f = fittings[i];
    if (!isRectVisible(f.x - 6, f.y - 6, f.w + 12, f.h + 12, b)) continue;

    if (ready) {
      const tile = _fittingAtlasCoords[i];
      ctx.drawImage(imgAtlas, tile.sx, tile.sy, 56, 56, f.x, f.y, 56, 56);
    } else {
      ctx.fillStyle = f.kind === 'flange_bg' ? '#1e2824' : '#2d3b36';
      ctx.fillRect(f.x, f.y, f.w, f.h);
      ctx.fillStyle = '#42554e';
      ctx.fillRect(f.x + 6, f.y + 6, f.w - 12, 10);
    }
  }
}

// =========================================================================
// WARSTWA 5: STRZELANE ZAWORY V1-V5 (pipe_valve_unit.webp, 176x48, OFF/ON)
// =========================================================================
function drawLabyrinthValves(ctx, valveStates, b) {
  const imgValve = getActiveSprite('valveUnit');
  const ready = isSpriteReady(imgValve);

  for (let i = 0; i < valveStates.length; i++) {
    const v = valveStates[i];
    if (!isRectVisible(v.x - 8, v.y - 24, v.w + 16, v.h + 32, b)) continue;

    const isOn = !!v.isOn;
    const isFlashing = v.flashTimer > 0;
    const sx = isOn ? 88 : 0;

    if (ready) {
      ctx.drawImage(imgValve, sx, 0, 88, 48, v.x, v.y, 88, 48);
    } else {
      ctx.fillStyle = '#26322e';
      ctx.fillRect(v.x, v.y, v.w, v.h);
      ctx.fillStyle = isOn ? '#22c55e' : '#ef4444';
      ctx.fillRect(v.x + 14, v.y + 5, 14, 5);
    }

    if (isFlashing) {
      ctx.strokeStyle = '#a7f3d0';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(v.x + 0.5, v.y + 0.5, v.w - 1, v.h - 1);
    }

    if (v.cooldown > 0) {
      const cdDur = v.toggleCooldown || 1.5;
      const ratio = Math.max(0, Math.min(1, v.cooldown / cdDur));
      ctx.fillStyle = '#0a100e';
      ctx.fillRect(v.x + 4, v.y + v.h - 3, v.w - 8, 3);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(v.x + 4, v.y + v.h - 3, (v.w - 8) * ratio, 3);
    }

    ctx.font = '900 10px monospace';
    ctx.fillStyle = isOn ? '#2dd4bf' : '#f87171';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(isOn ? `${v.id} ON` : `${v.id} OFF`, v.x + v.w * 0.5, v.y - 3);
  }
}

// Prealokowane parametry smug powietrza (0 alokacji GC w petli klatki)
const V3_AIR_STREAKS = [
  { rx: 10,  w: 2, h: 42, speed: 310, offset: 40,  alpha: 0.40, bright: false },
  { rx: 22,  w: 3, h: 56, speed: 370, offset: 210, alpha: 0.52, bright: true  },
  { rx: 34,  w: 2, h: 38, speed: 280, offset: 480, alpha: 0.36, bright: false },
  { rx: 46,  w: 2, h: 62, speed: 410, offset: 720, alpha: 0.48, bright: true  },
  { rx: 58,  w: 3, h: 46, speed: 340, offset: 150, alpha: 0.42, bright: false },
  { rx: 68,  w: 2, h: 58, speed: 390, offset: 610, alpha: 0.54, bright: true  },
  { rx: 78,  w: 3, h: 40, speed: 300, offset: 890, alpha: 0.44, bright: false },
  { rx: 90,  w: 2, h: 64, speed: 430, offset: 330, alpha: 0.50, bright: true  },
  { rx: 100, w: 2, h: 44, speed: 325, offset: 540, alpha: 0.38, bright: false },
  { rx: 112, w: 3, h: 52, speed: 365, offset: 960, alpha: 0.48, bright: true  },
  { rx: 122, w: 2, h: 36, speed: 290, offset: 780, alpha: 0.35, bright: false },
  { rx: 132, w: 2, h: 50, speed: 355, offset: 110, alpha: 0.46, bright: true  }
];

const AIR_H_SHELL_LANES = [28, 88];
const AIR_H_EXHAUST_STREAKS = [
  { ry: 22,  w: 22, speed: 240, offset: 6,  bright: true  },
  { ry: 42,  w: 16, speed: 290, offset: 28, bright: false },
  { ry: 60,  w: 24, speed: 265, offset: 44, bright: true  },
  { ry: 80,  w: 18, speed: 310, offset: 16, bright: false },
  { ry: 98,  w: 20, speed: 255, offset: 36, bright: true  }
];

function drawClippedHorizRect(ctx, rawX, y, rawW, h, minX, maxX) {
  const x0 = rawX < minX ? minX : rawX;
  const x1 = (rawX + rawW) > maxX ? maxX : (rawX + rawW);
  const w = x1 - x0;
  if (w > 0) {
    ctx.fillRect(x0, y, w, h);
  }
}

function drawClippedVertRect(ctx, x, rawY, w, rawH, minY, maxY) {
  const y0 = rawY < minY ? minY : rawY;
  const y1 = (rawY + rawH) > maxY ? maxY : (rawY + rawH);
  const h = y1 - y0;
  if (h > 0) {
    ctx.fillRect(x, y0, w, h);
  }
}

// Prealokowane parametry kropel i rozpryskow kwasu dla V2/V5 (0 alokacji GC)
const ACID_WARMUP_DROPS = [
  { rx: 31, w: 4, h: 9,  speed: 250, offset: 0 },
  { rx: 38, w: 5, h: 11, speed: 315, offset: 62 },
  { rx: 45, w: 4, h: 8,  speed: 280, offset: 128 },
  { rx: 35, w: 3, h: 10, speed: 345, offset: 185 }
];

const ACID_STREAM_DROPS = [
  { dx: -19, w: 3, h: 12, speed: 340, offset: 18,  bright: false },
  { dx: -11, w: 4, h: 16, speed: 410, offset: 84,  bright: true  },
  { dx: -4,  w: 3, h: 14, speed: 380, offset: 152, bright: false },
  { dx: 3,   w: 4, h: 18, speed: 430, offset: 46,  bright: true  },
  { dx: 10,  w: 3, h: 13, speed: 355, offset: 120, bright: false },
  { dx: 16,  w: 4, h: 15, speed: 395, offset: 204, bright: true  },
  { dx: -7,  w: 3, h: 11, speed: 365, offset: 228, bright: false }
];

const ACID_SPLASH_PIXELS = [
  { dirX: -1, maxDist: 34, maxJump: 14, w: 4, h: 3, speed: 2.4, phase: 0.05, bright: true  },
  { dirX: -1, maxDist: 26, maxJump: 19, w: 3, h: 3, speed: 2.9, phase: 0.42, bright: false },
  { dirX: -1, maxDist: 40, maxJump: 11, w: 5, h: 3, speed: 2.1, phase: 0.74, bright: true  },
  { dirX: 1,  maxDist: 32, maxJump: 16, w: 4, h: 3, speed: 2.6, phase: 0.18, bright: false },
  { dirX: 1,  maxDist: 38, maxJump: 12, w: 5, h: 3, speed: 2.2, phase: 0.56, bright: true  },
  { dirX: 1,  maxDist: 24, maxJump: 20, w: 3, h: 3, speed: 3.1, phase: 0.85, bright: false }
];

function drawAcidDripZone(ctx, v, eff, animTime, zoneIdx) {
  const nozzleW = 28;
  const nozzleH = 10;
  const nozzleX = eff.x + (eff.w - nozzleW) * 0.5;
  const nozzleY = eff.y;
  const impactY = eff.y + eff.h;
  const streamTop = nozzleY + nozzleH;
  const streamH = Math.max(1, impactY - streamTop);
  const centerX = eff.x + eff.w * 0.5;

  // 1. Stalowa dysza spustowa pod rura (zawsze widoczna)
  ctx.globalAlpha = 1.0;
  ctx.fillStyle = '#33413c';
  ctx.fillRect(nozzleX, nozzleY, nozzleW, nozzleH);
  ctx.fillStyle = '#475952';
  ctx.fillRect(nozzleX + 2, nozzleY, nozzleW - 4, 3);
  ctx.fillStyle = '#141c19';
  ctx.fillRect(nozzleX + 6, nozzleY + 7, 16, 3);
  if (v.isOn) {
    ctx.fillStyle = '#84cc16';
    ctx.fillRect(nozzleX + 9, nozzleY + 8, 10, 2);
  }

  // 2. Stan OFF: subtelna kropla pod dysza i dyskretny kontur strefy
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

  // 3. Faza rozruchu (warmup < 0.4s): szybkie jasnolimonkowe krople ostrzegawcze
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

  // 4. Pelna struga: 3 koncentryczne pasy, krople w locie, kaluza i rozpryski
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

// =========================================================================
// WARSTWA 6: PODGLAD STREF DZIALANIA ZAWOROW (non-air_h: acid_drip / air_v)
// =========================================================================
function drawLabyrinthTargetEffectZones(ctx, valveStates, b) {
  const animTime = ARENA_2_AIRFLOW_STATE.airflowAnimTime || 0;
  ctx.save();
  try {
    for (let i = 0; i < valveStates.length; i++) {
      const v = valveStates[i];
      const eff = v.targetEffect;
      if (!eff || eff.type === 'air_h' || !isRectVisible(eff.x, eff.y, eff.w, eff.h, b)) continue;

      if (eff.type === 'air_v') {
        if (!v.isOn) {
          ctx.globalAlpha = 0.18;
          ctx.strokeStyle = '#2dd4bf';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(eff.x + 0.5, eff.y + 0.5, eff.w - 1, eff.h - 1);
          continue;
        }

        ctx.globalAlpha = 0.24;
        ctx.strokeStyle = '#2dd4bf';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(eff.x + 0.5, eff.y + 0.5, eff.w - 1, eff.h - 1);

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

      if (eff.type === 'acid_drip') {
        drawAcidDripZone(ctx, v, eff, animTime, i);
      }
    }
    ctx.globalAlpha = 1.0;
  } finally {
    ctx.restore();
  }
}

// =========================================================================
// WARSTWA FOREGROUND 1: ZAMKNIETE KORPUSY TUNELI T1-T6 + KOLNIERZE + SPAWY
// =========================================================================
function drawFallbackTunnelStrip(ctx, x, y, w, h) {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = '#24302c';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#364741';
  ctx.fillRect(x, y, w, 6);
  ctx.fillStyle = '#141c19';
  ctx.fillRect(x, y + h - 8, w, 8);
}

function drawLabyrinthClosedTunnelsForeground(ctx, tunnels, b) {
  const imgTunnel = getActiveSprite('tunnelClosed');
  const imgMouth = getActiveSprite('tunnelMouth');
  const imgAtlas = getActiveSprite('fittingsAtlas');
  const readyTunnel = isSpriteReady(imgTunnel);
  const readyMouth = isSpriteReady(imgMouth);
  const readyAtlas = isSpriteReady(imgAtlas);

  ctx.globalAlpha = 1.0;

  for (let i = 0; i < tunnels.length; i++) {
    const t = tunnels[i];
    if (!isRectVisible(t.x - 16, t.y - 8, t.w + 32, t.h + 16, b)) continue;

    const shell = t.shellThickness || 32;
    const hatch = t.hatch;
    const hLeftW = hatch.x - t.x;
    const hRightX = hatch.x + hatch.w;
    const hRightW = (t.x + t.w) - hRightX;
    const isTopHatch = (hatch.side === 'top');

    // 1. Zamkniete korpusy tuneli w 3 pasach poziomych (pipe_tunnel_closed.webp, 512x200)
    if (readyTunnel) {
      if (hLeftW > 0) {
        tileHorizontal9Arg(ctx, imgTunnel, 0, 200, t.x, t.y, hLeftW);
      }
      if (isTopHatch) {
        tileHorizontal9Arg(ctx, imgTunnel, shell, t.h - shell, hatch.x, t.y + shell, hatch.w);
      } else {
        tileHorizontal9Arg(ctx, imgTunnel, 0, t.h - shell, hatch.x, t.y, hatch.w);
      }
      if (hRightW > 0) {
        tileHorizontal9Arg(ctx, imgTunnel, 0, 200, hRightX, t.y, hRightW);
      }
    } else {
      if (hLeftW > 0) drawFallbackTunnelStrip(ctx, t.x, t.y, hLeftW, t.h);
      if (isTopHatch) {
        drawFallbackTunnelStrip(ctx, hatch.x, t.y + shell, hatch.w, t.h - shell);
      } else {
        drawFallbackTunnelStrip(ctx, hatch.x, t.y, hatch.w, t.h - shell);
      }
      if (hRightW > 0) drawFallbackTunnelStrip(ctx, hRightX, t.y, hRightW, t.h);
    }

    // 2. Kolnierze wlotowe i obrecze wlazow (pipe_tunnel_mouth.webp, 320x200)
    if (readyMouth) {
      ctx.drawImage(imgMouth, 0, 0, 64, 200, t.x, t.y, 64, 200);
      ctx.drawImage(imgMouth, 64, 0, 64, 200, t.x + t.w - 64, t.y, 64, 200);
      if (isTopHatch) {
        ctx.drawImage(imgMouth, 128, 0, 192, 48, hatch.x - 16, t.y - 6, 192, 48);
      } else {
        ctx.drawImage(imgMouth, 128, 48, 192, 48, hatch.x - 16, t.y + 158, 192, 48);
      }
    } else {
      ctx.fillStyle = '#1e2824';
      ctx.fillRect(t.x, t.y, 14, t.h);
      ctx.fillRect(t.x + t.w - 14, t.y, 14, t.h);
      ctx.fillStyle = '#b45309';
      const hy = isTopHatch ? t.y : (t.y + t.h - shell);
      ctx.fillRect(hatch.x - 6, hy, 6, shell);
      ctx.fillRect(hRightX, hy, 6, shell);
    }
  }

  // 3. Kolnierze spawu rur pionowych B-V1 (T1) i D-V2 (T2) na dachach tuneli
  for (let i = 0; i < TUNNEL_ROOF_WELDS.length; i++) {
    const w = TUNNEL_ROOF_WELDS[i];
    if (!isRectVisible(w.x, w.y, 56, 56, b)) continue;
    if (readyAtlas) {
      const tile = FITTING_ATLAS_MAP.WELD_TUNNEL_TOP;
      ctx.drawImage(imgAtlas, tile.sx, tile.sy, 56, 56, w.x, w.y, 56, 56);
    } else {
      ctx.fillStyle = '#2d3b36';
      ctx.fillRect(w.x, w.y + 42, 56, 14);
    }
  }
}

// =========================================================================
// WARSTWA FOREGROUND 2: STREFY CIAGU POZIOMEGO (air_h dla V1/V4 nad T1/T5)
// =========================================================================
function drawLabyrinthForegroundAirZones(ctx, valveStates, b) {
  const animTime = ARENA_2_AIRFLOW_STATE.airflowAnimTime || 0;
  for (let i = 0; i < valveStates.length; i++) {
    const v = valveStates[i];
    const eff = v.targetEffect;
    if (!eff || eff.type !== 'air_h' || !isRectVisible(eff.x - 80, eff.y, eff.w + 160, eff.h, b)) continue;

    if (!v.isOn) {
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(eff.x + 0.5, eff.y + 0.5, eff.w - 1, eff.h - 1);
      continue;
    }

    const dir = (v.id === 'V4') ? -1 : 1;
    const minX = eff.x + 4;
    const maxX = eff.x + eff.w - 4;
    const span = eff.w;
    const step = span / 5;

    ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#67e8f9';

    // 5 przesuwajacych sie kresek i grotow kierunku na zewnetrznym pancerzu rury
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

    // 5 krotkich smug wylotowych tuz przy kolnierzu wyjsciowym (T1: 900..960, T5: 2560..2620)
    const exhaustMinX = dir > 0 ? 900 : 2560;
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
// WARSTWA FOREGROUND 3: RENTGEN WYLACZNIE DLA LOKALNEGO GRACZA W T1-T6
// =========================================================================
export function isEntityInsideArena2Tunnel(entity, tunnels = ARENA_2_LABYRINTH_V6.tunnels) {
  if (!entity || !tunnels) return false;
  if (typeof entity.x !== 'number' || typeof entity.y !== 'number') return false;
  const pw = entity.w || 24;
  const ph = (entity.staggerTimer > 0)
    ? 15
    : (entity.isProne ? (entity.hitboxHeight || 26) : (entity.h || 70));
  const px = entity.x;
  const py = entity.y;

  for (let i = 0; i < tunnels.length; i++) {
    const t = tunnels[i];
    if (px + pw > t.x && px < t.x + t.w && py + ph > t.y && py < t.y + t.h) {
      return true;
    }
  }
  return false;
}

export function shouldRenderTunnelXrayForEntity(entity, localPlayerRef, tunnels = ARENA_2_LABYRINTH_V6.tunnels) {
  if (!entity) return false;
  if (entity.isBot || entity.isRemote || entity.isZombie) return false;
  if (entity.isDead || entity.dead) return false;
  if (typeof entity.hp === 'number' && entity.hp <= 0) return false;

  const ref = localPlayerRef !== undefined
    ? localPlayerRef
    : ((typeof window !== 'undefined' && window.player) ? window.player : null);
  if (ref && entity !== ref) return false;

  return isEntityInsideArena2Tunnel(entity, tunnels);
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
// GLOWNI KOORDYNATORZY RENDERU V6 (POD POSTACIAMI / NAD POSTACIAMI)
// =========================================================================
export function drawArena2Architecture(ctx, camera) {
  if (!ctx) return;
  if (!_pipeAssetsInit) ensureArena2PipeAssets();

  ctx.save();
  try {
    ctx.globalAlpha = 1.0;
    const b = getArena2RenderBounds(ctx, camera);

    drawLabyrinthTunnelEntranceShadows(ctx, ARENA_2_LABYRINTH_V6.tunnels, b);
    drawLabyrinthBgRisers(ctx, ARENA_2_LABYRINTH_V6.bgRisers, b);
    drawLabyrinthPipesAndFloor(ctx, ARENA_2_LABYRINTH_V6.pipes, b);
    drawLabyrinthFittings(ctx, ARENA_2_LABYRINTH_V6.fittings, b);
    drawLabyrinthValves(ctx, ARENA_2_VALVE_STATES, b);
    drawLabyrinthTargetEffectZones(ctx, ARENA_2_VALVE_STATES, b);
  } finally {
    ctx.restore();
  }
}

export function drawArena2Foreground(ctx, camera, localPlayerOverride = null) {
  if (!ctx) return;
  if (!_pipeAssetsInit) ensureArena2PipeAssets();

  ctx.save();
  try {
    ctx.globalAlpha = 1.0;
    const b = getArena2RenderBounds(ctx, camera);

    drawLabyrinthClosedTunnelsForeground(ctx, ARENA_2_LABYRINTH_V6.tunnels, b);
    drawLabyrinthForegroundAirZones(ctx, ARENA_2_VALVE_STATES, b);

    const lp = resolveLocalPlayerForTunnelXray(localPlayerOverride);
    if (shouldRenderTunnelXrayForEntity(lp, lp, ARENA_2_LABYRINTH_V6.tunnels)) {
      drawLocalPlayerTunnelXray(ctx, lp);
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
