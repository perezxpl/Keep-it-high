// =========================================================================
// ARENAS/ARENA2/RENDERER.JS - TYMCZASOWY RENDER 2D V8 (CIEPLE ZELIWO + OLIWKA)
// Warstwy PRZED postaciami (drawArena2Architecture):
//   Plan 2 (48 px, 0 kolizji) -> cienie wlotow -> Plan 1 (FLOOR + rury 56 px) ->
//   zlaczki 2.5D -> przeloty breaches -> zawory V1-V5 -> zrzuty kwasu V2/V5
// Warstwy NAD postaciami (drawArena2Foreground):
//   w 100% nieprzezroczyste kanaly tunelowe 200 px (proste, kolanka, flansze, ruptured) ->
//   zewnetrzne znaczniki przeplywu V1/V3/V4 -> rentgen wylacznie dla lokalnego gracza
// ZERO ctx.clip(), ZERO createPattern(), ZERO gradients, ZERO shadowBlur,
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

// Zgodnosc API testowego (etap v8A uzywa czystego renderu 2D bez tekstur v6)
const _pipeAssetsStatus = {
  solidHReady: true,
  solidVReady: true,
  fittingsAtlasReady: true,
  bgRiserReady: true,
  tunnelClosedReady: true,
  tunnelMouthReady: true,
  valveUnitReady: true
};

export function ensureArena2PipeAssets() {}
export function setArena2PipeAssetsForTest() {}
export function getArena2PipeAssetsStatus() {
  return _pipeAssetsStatus;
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
  { rx: 12,  w: 2, h: 42, speed: 310, offset: 40,  alpha: 0.42, bright: false },
  { rx: 24,  w: 3, h: 56, speed: 370, offset: 210, alpha: 0.54, bright: true  },
  { rx: 36,  w: 2, h: 38, speed: 280, offset: 480, alpha: 0.38, bright: false },
  { rx: 48,  w: 2, h: 62, speed: 410, offset: 720, alpha: 0.50, bright: true  },
  { rx: 60,  w: 3, h: 46, speed: 340, offset: 150, alpha: 0.44, bright: false },
  { rx: 72,  w: 2, h: 58, speed: 390, offset: 610, alpha: 0.56, bright: true  },
  { rx: 84,  w: 3, h: 40, speed: 300, offset: 890, alpha: 0.45, bright: false },
  { rx: 96,  w: 2, h: 64, speed: 430, offset: 330, alpha: 0.52, bright: true  },
  { rx: 108, w: 2, h: 44, speed: 325, offset: 540, alpha: 0.40, bright: false },
  { rx: 120, w: 3, h: 52, speed: 365, offset: 820, alpha: 0.50, bright: true  }
];

const AIR_H_SHELL_LANES = [34, 100];
const AIR_H_EXHAUST_STREAKS = [
  { ry: 22,  w: 22, speed: 240, offset: 6,  bright: true  },
  { ry: 44,  w: 16, speed: 290, offset: 28, bright: false },
  { ry: 68,  w: 24, speed: 265, offset: 44, bright: true  },
  { ry: 90,  w: 18, speed: 310, offset: 16, bright: false },
  { ry: 112, w: 20, speed: 255, offset: 36, bright: true  }
];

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

// =========================================================================
// WARSTWA 1 (POD POSTACIAMI): PLAN 2 (48 px, ZERO KOLIZJI)
// =========================================================================
function drawPlan2HorizSegment(ctx, x, y, w, h) {
  ctx.fillStyle = '#23261f';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#302a22';
  ctx.fillRect(x, y + 6, w, 14);
  ctx.fillStyle = '#181a15';
  ctx.fillRect(x, y + h - 8, w, 8);
  ctx.fillStyle = '#3a3228';
  for (let rx = x + 36; rx < x + w - 16; rx += 110) {
    ctx.fillRect(rx, y + 2, 6, h - 4);
  }
}

function drawPlan2VertSegment(ctx, x, y, w, h) {
  ctx.fillStyle = '#23261f';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#302a22';
  ctx.fillRect(x + 7, y, 13, h);
  ctx.fillStyle = '#181a15';
  ctx.fillRect(x + w - 9, y, 9, h);
  ctx.fillStyle = '#3a3228';
  for (let ry = y + 36; ry < y + h - 16; ry += 110) {
    ctx.fillRect(x + 2, ry, w - 4, 6);
  }
}

function drawV8Plan2Pipes(ctx, plan2Pipes, b) {
  for (let i = 0; i < plan2Pipes.length; i++) {
    const p = plan2Pipes[i];
    if (!isRectVisible(p.x, p.y, p.w, p.h, b)) continue;

    if (p.orient === 'ARCH') {
      const legH = Math.max(0, p.h - 48);
      if (legH > 0) {
        drawPlan2VertSegment(ctx, p.x, p.y + 48, 48, legH);
        drawPlan2VertSegment(ctx, p.x + p.w - 48, p.y + 48, 48, legH);
      }
      drawPlan2HorizSegment(ctx, p.x, p.y, p.w, 48);
      ctx.fillStyle = '#302a22';
      ctx.fillRect(p.x + 4, p.y + 4, 40, 40);
      ctx.fillRect(p.x + p.w - 44, p.y + 4, 40, 40);
    } else if (p.orient === 'V') {
      drawPlan2VertSegment(ctx, p.x, p.y, p.w, p.h);
    } else {
      drawPlan2HorizSegment(ctx, p.x, p.y, p.w, p.h);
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
      if (t.hatch) {
        const hy = (t.hatch.side === 'top') ? t.y : (t.y + t.h - shell);
        ctx.fillStyle = 'rgba(15, 13, 10, 0.65)';
        ctx.fillRect(t.hatch.pos, hy, t.hatch.size, shell);
      }
    } else if (t.shape === 'straight' && t.orient === 'V') {
      ctx.fillStyle = 'rgba(15, 13, 10, 0.56)';
      ctx.fillRect(t.x + shell, t.y, t.w - shell * 2, t.h);
      if (t.hatch) {
        const hx = (t.hatch.side === 'left') ? t.x : (t.x + t.w - shell);
        ctx.fillStyle = 'rgba(15, 13, 10, 0.65)';
        ctx.fillRect(hx, t.hatch.pos, shell, t.hatch.size);
      }
    }
  }
}

// =========================================================================
// WARSTWA 3: PLAN 1 (PODLOGA + 10 NITEK RUR ZELIWA 56 PX)
// =========================================================================
function drawV8Plan1PipesAndFloor(ctx, pipes, b) {
  for (let i = 0; i < pipes.length; i++) {
    const p = pipes[i];
    if (!isRectVisible(p.x, p.y, p.w, p.h, b)) continue;

    if (p.kind === 'floor') {
      const startX = Math.max(0, Math.floor(b.viewLeft / 256) * 256);
      const endX = Math.min(WORLD_W, Math.ceil(b.viewRight));
      const spanW = endX - startX;
      if (spanW <= 0) continue;

      ctx.fillStyle = '#3f352c';
      ctx.fillRect(startX, p.y, spanW, 56);
      ctx.fillStyle = '#a68e74';
      ctx.fillRect(startX, p.y, spanW, 4);
      ctx.fillStyle = '#6b5542';
      ctx.fillRect(startX, p.y + 4, spanW, 10);
      ctx.fillStyle = '#241e19';
      ctx.fillRect(startX, p.y + 46, spanW, 10);
      ctx.fillStyle = '#181410';
      ctx.fillRect(startX, p.y + 56, spanW, 24);

      ctx.fillStyle = '#2a221b';
      for (let gx = startX; gx < endX; gx += 256) {
        ctx.fillRect(gx, p.y + 4, 4, 52);
      }
      continue;
    }

    if (p.kind === 'pipe_v') {
      ctx.fillStyle = '#4f4338';
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.fillStyle = '#8b735c';
      ctx.fillRect(p.x + 4, p.y, 7, p.h);
      ctx.fillStyle = '#6b5542';
      ctx.fillRect(p.x + 11, p.y, 13, p.h);
      ctx.fillStyle = '#2d261f';
      ctx.fillRect(p.x + p.w - 14, p.y, 14, p.h);
      ctx.fillStyle = '#1b1713';
      ctx.fillRect(p.x + p.w - 4, p.y, 4, p.h);

      ctx.fillStyle = '#362d25';
      for (let sy = p.y + 72; sy < p.y + p.h - 24; sy += 160) {
        ctx.fillRect(p.x - 1, sy, p.w + 2, 7);
        ctx.fillStyle = '#8b735c';
        ctx.fillRect(p.x, sy, p.w, 2);
        ctx.fillStyle = '#362d25';
      }
    } else {
      ctx.fillStyle = '#4f4338';
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.fillStyle = '#a68e74';
      ctx.fillRect(p.x, p.y, p.w, 4);
      ctx.fillStyle = '#6b5542';
      ctx.fillRect(p.x, p.y + 4, p.w, 11);
      ctx.fillStyle = '#2d261f';
      ctx.fillRect(p.x, p.y + p.h - 14, p.w, 14);
      ctx.fillStyle = '#1b1713';
      ctx.fillRect(p.x, p.y + p.h - 4, p.w, 4);

      ctx.fillStyle = '#362d25';
      for (let sx = p.x + 72; sx < p.x + p.w - 24; sx += 160) {
        ctx.fillRect(sx, p.y + 4, 7, p.h - 8);
        ctx.fillStyle = '#7c6752';
        ctx.fillRect(sx, p.y + 4, 2, p.h - 16);
        ctx.fillStyle = '#362d25';
      }
    }
  }
}

// =========================================================================
// WARSTWA 4: ZLACZKI PLANU 1 (KOLANKA 90 STOPNI ORAZ KOLANKA 2.5D W GLAB)
// =========================================================================
function drawV8Fittings(ctx, fittings, b) {
  for (let i = 0; i < fittings.length; i++) {
    const f = fittings[i];
    if (!isRectVisible(f.x - 6, f.y - 6, f.w + 12, f.h + 12, b)) continue;

    if (f.kind === 'depth_bend') {
      // Kolanko 2.5D schodzace w glab do Planu 2
      ctx.fillStyle = '#5c4b3d';
      ctx.fillRect(f.x, f.y, f.w, f.h);
      ctx.fillStyle = '#a68e74';
      ctx.fillRect(f.x, f.y, f.w, 4);
      ctx.fillStyle = '#241e19';
      ctx.fillRect(f.x, f.y + f.h - 4, f.w, 4);

      const offX = f.dir === 'BG_L' ? 4 : (f.dir === 'BG_R' ? 10 : 7);
      const offY = f.dir === 'BG_V' ? 10 : 7;
      ctx.fillStyle = '#3b3228';
      ctx.fillRect(f.x + offX, f.y + offY, 42, 42);
      ctx.fillStyle = '#7c6752';
      ctx.fillRect(f.x + offX, f.y + offY, 42, 3);
      ctx.fillStyle = '#23261f';
      ctx.fillRect(f.x + offX + 6, f.y + offY + 6, 30, 30);
      ctx.fillStyle = '#151713';
      ctx.fillRect(f.x + offX + 12, f.y + offY + 12, 18, 18);
      continue;
    }

    // Kolanko 90 stopni (elbow TR / TL / BR / BL)
    ctx.fillStyle = '#5a4a3c';
    ctx.fillRect(f.x, f.y, f.w, f.h);

    const hasTop = (f.dir === 'TR' || f.dir === 'TL');
    const hasBot = (f.dir === 'BR' || f.dir === 'BL');
    const hasLeft = (f.dir === 'TL' || f.dir === 'BL');
    const hasRight = (f.dir === 'TR' || f.dir === 'BR');

    if (hasTop) {
      ctx.fillStyle = '#a68e74';
      ctx.fillRect(f.x, f.y, f.w, 4);
    }
    if (hasBot) {
      ctx.fillStyle = '#1b1713';
      ctx.fillRect(f.x, f.y + f.h - 4, f.w, 4);
    }
    if (hasLeft) {
      ctx.fillStyle = '#8b735c';
      ctx.fillRect(f.x, f.y, 5, f.h);
    }
    if (hasRight) {
      ctx.fillStyle = '#241e19';
      ctx.fillRect(f.x + f.w - 5, f.y, 5, f.h);
    }

    ctx.fillStyle = '#6b5542';
    ctx.fillRect(f.x + 8, f.y + 8, 16, 16);
    ctx.fillStyle = '#362d25';
    ctx.fillRect(f.x + 4, f.y + 4, 6, 6);
    ctx.fillRect(f.x + f.w - 10, f.y + 4, 6, 6);
    ctx.fillRect(f.x + 4, f.y + f.h - 10, 6, 6);
    ctx.fillRect(f.x + f.w - 10, f.y + f.h - 10, 6, 6);
  }
}

// =========================================================================
// WARSTWA 5: 6 PRZELOTOW W RURACH 56 PX + 5 ZAWOROW V1-V5
// =========================================================================
function drawV8Breaches(ctx, breaches, b) {
  for (let i = 0; i < breaches.length; i++) {
    const br = breaches[i];
    if (!isRectVisible(br.x - 10, br.y - 6, br.w + 20, br.h + 12, b)) continue;
    ctx.fillStyle = '#2a221b';
    ctx.fillRect(br.x - 4, br.y - 2, 7, br.h + 4);
    ctx.fillRect(br.x + br.w - 3, br.y - 2, 7, br.h + 4);
    ctx.fillStyle = '#a68e74';
    ctx.fillRect(br.x - 3, br.y - 2, 5, 4);
    ctx.fillRect(br.x + br.w - 2, br.y - 2, 5, 4);
  }
}

function drawV8Valves(ctx, valveStates, b) {
  for (let i = 0; i < valveStates.length; i++) {
    const v = valveStates[i];
    if (!isRectVisible(v.x - 8, v.y - 24, v.w + 16, v.h + 32, b)) continue;

    const isOn = !!v.isOn;
    const isFlashing = v.flashTimer > 0;

    // Korpus obudowy zaworu (88 x 48 px, osłona balistyczna)
    ctx.fillStyle = '#3d332a';
    ctx.fillRect(v.x, v.y, v.w, v.h);
    ctx.fillStyle = '#7c6752';
    ctx.fillRect(v.x, v.y, v.w, 4);
    ctx.fillStyle = '#221c17';
    ctx.fillRect(v.x, v.y + v.h - 5, v.w, 5);
    ctx.fillStyle = '#4f4338';
    ctx.fillRect(v.x + 6, v.y + 8, v.w - 12, v.h - 16);

    // Zardzewiale kolo zaworu + lampka kontrolna
    const wheelCx = v.x + v.w * 0.5;
    const wheelCy = v.y + v.h * 0.5 + 1;
    ctx.fillStyle = '#8c4a27';
    ctx.fillRect(wheelCx - 13, wheelCy - 13, 26, 26);
    ctx.fillStyle = '#2d241e';
    ctx.fillRect(wheelCx - 8, wheelCy - 8, 16, 16);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(wheelCx - 11, wheelCy - 2, 22, 4);
    ctx.fillRect(wheelCx - 2, wheelCy - 11, 4, 22);

    ctx.fillStyle = isOn ? '#2dd4bf' : '#ef4444';
    ctx.fillRect(v.x + 10, v.y + 7, 14, 5);

    if (isFlashing) {
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(v.x + 0.5, v.y + 0.5, v.w - 1, v.h - 1);
    }

    if (v.cooldown > 0) {
      const cdDur = v.toggleCooldown || 1.5;
      const ratio = Math.max(0, Math.min(1, v.cooldown / cdDur));
      ctx.fillStyle = '#120e0b';
      ctx.fillRect(v.x + 4, v.y + v.h - 4, v.w - 8, 3);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(v.x + 4, v.y + v.h - 4, (v.w - 8) * ratio, 3);
    }

    ctx.font = '900 10px monospace';
    ctx.fillStyle = isOn ? '#2dd4bf' : '#f87171';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(isOn ? `${v.id} ON` : `${v.id} OFF`, v.x + v.w * 0.5, v.y - 3);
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

  // Stalowa dysza spustowa pod rura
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
function drawTunnelHorizBand(ctx, x, y, w, h, fullTop, fullBot) {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = '#473b31';
  ctx.fillRect(x, y, w, h);

  const midY = y + Math.max(4, Math.floor(h * 0.24));
  const midH = Math.max(10, Math.floor(h * 0.34));
  ctx.fillStyle = '#5c493a';
  ctx.fillRect(x, midY, w, midH);

  if (fullTop) {
    ctx.fillStyle = '#8c755e';
    ctx.fillRect(x, y, w, 5);
    ctx.fillStyle = '#2d241c';
    ctx.fillRect(x, y + 30, w, 3);
  }
  if (fullBot) {
    ctx.fillStyle = '#26201a';
    ctx.fillRect(x, y + h - 18, w, 18);
    ctx.fillStyle = '#171310';
    ctx.fillRect(x, y + h - 5, w, 5);
    ctx.fillStyle = '#332920';
    ctx.fillRect(x, y + h - 32, w, 3);
  }

  // Nitowane zebra konstrukcyjne
  ctx.fillStyle = '#362c24';
  for (let rx = x + 90; rx < x + w - 40; rx += 180) {
    ctx.fillRect(rx, y + 4, 10, h - 8);
    ctx.fillStyle = '#7c6752';
    ctx.fillRect(rx + 2, y + 10, 4, 4);
    ctx.fillRect(rx + 2, y + h - 14, 4, 4);
    ctx.fillStyle = '#362c24';
  }
}

function drawTunnelVertBand(ctx, x, y, w, h, fullLeft, fullRight) {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = '#473b31';
  ctx.fillRect(x, y, w, h);

  const midX = x + Math.max(4, Math.floor(w * 0.24));
  const midW = Math.max(10, Math.floor(w * 0.34));
  ctx.fillStyle = '#5c493a';
  ctx.fillRect(midX, y, midW, h);

  if (fullLeft) {
    ctx.fillStyle = '#8c755e';
    ctx.fillRect(x, y, 5, h);
    ctx.fillStyle = '#2d241c';
    ctx.fillRect(x + 30, y, 3, h);
  }
  if (fullRight) {
    ctx.fillStyle = '#26201a';
    ctx.fillRect(x + w - 18, y, 18, h);
    ctx.fillStyle = '#171310';
    ctx.fillRect(x + w - 5, y, 5, h);
    ctx.fillStyle = '#332920';
    ctx.fillRect(x + w - 32, y, 3, h);
  }

  ctx.fillStyle = '#362c24';
  for (let ry = y + 90; ry < y + h - 40; ry += 180) {
    ctx.fillRect(x + 4, ry, w - 8, 10);
    ctx.fillStyle = '#7c6752';
    ctx.fillRect(x + 10, ry + 2, 4, 4);
    ctx.fillRect(x + w - 14, ry + 2, 4, 4);
    ctx.fillStyle = '#362c24';
  }
}

function drawTunnelElbowForeground(ctx, t) {
  const shell = t.shellThickness || 32;
  ctx.fillStyle = '#473b31';
  ctx.fillRect(t.x, t.y, t.w, t.h);

  // Pas 2.5D zakretu dopasowany do kierunkow wejscia/wyjscia
  ctx.fillStyle = '#5c493a';
  if (t.orient === 'TR') {
    ctx.fillRect(t.x, t.y + 48, 136, 68);
    ctx.fillRect(t.x + 68, t.y + 48, 68, 152);
    ctx.fillStyle = '#8c755e';
    ctx.fillRect(t.x, t.y, t.w, 5);
    ctx.fillStyle = '#26201a';
    ctx.fillRect(t.x + t.w - 16, t.y + 5, 16, t.h - 5);
    ctx.fillStyle = '#241d17';
    ctx.fillRect(t.x, t.y + t.h - shell, shell, shell);
  } else if (t.orient === 'BL') {
    ctx.fillRect(t.x + 48, t.y, 68, 136);
    ctx.fillRect(t.x + 48, t.y + 68, 152, 68);
    ctx.fillStyle = '#8c755e';
    ctx.fillRect(t.x, t.y, 5, t.h);
    ctx.fillStyle = '#26201a';
    ctx.fillRect(t.x + 5, t.y + t.h - 16, t.w - 5, 16);
    ctx.fillStyle = '#241d17';
    ctx.fillRect(t.x + t.w - shell, t.y, shell, shell);
  } else if (t.orient === 'BR') {
    ctx.fillRect(t.x + 48, t.y, 68, 136);
    ctx.fillRect(t.x, t.y + 68, 116, 68);
    ctx.fillStyle = '#26201a';
    ctx.fillRect(t.x + t.w - 16, t.y, 16, t.h);
    ctx.fillRect(t.x, t.y + t.h - 16, t.w, 16);
    ctx.fillStyle = '#241d17';
    ctx.fillRect(t.x, t.y, shell, shell);
  } else {
    // TL
    ctx.fillRect(t.x + 48, t.y + 48, 152, 68);
    ctx.fillRect(t.x + 48, t.y + 48, 68, 152);
    ctx.fillStyle = '#8c755e';
    ctx.fillRect(t.x, t.y, t.w, 5);
    ctx.fillRect(t.x, t.y, 5, t.h);
    ctx.fillStyle = '#241d17';
    ctx.fillRect(t.x + t.w - shell, t.y + t.h - shell, shell, shell);
  }

  // Narożne nity spawalnicze na kolanku
  ctx.fillStyle = '#7c6752';
  ctx.fillRect(t.x + 12, t.y + 12, 5, 5);
  ctx.fillRect(t.x + t.w - 17, t.y + 12, 5, 5);
  ctx.fillRect(t.x + 12, t.y + t.h - 17, 5, 5);
  ctx.fillRect(t.x + t.w - 17, t.y + t.h - 17, 5, 5);
}

function drawTunnelEndCap(ctx, t, isEnd, isVertical) {
  const cap = isEnd ? t.endCap : t.startCap;
  if (!cap || cap === 'joint') return;

  if (cap === 'flange') {
    if (!isVertical) {
      const fx = isEnd ? (t.x + t.w - 16) : t.x;
      ctx.fillStyle = '#6b5542';
      ctx.fillRect(fx, t.y - 8, 16, t.h + 16);
      ctx.fillStyle = '#a68e74';
      ctx.fillRect(fx, t.y - 8, 4, t.h + 16);
      ctx.fillStyle = '#26201a';
      ctx.fillRect(fx + 12, t.y - 8, 4, t.h + 16);
      ctx.fillStyle = '#cbb394';
      for (let by = t.y + 10; by < t.y + t.h; by += 36) {
        ctx.fillRect(fx + 5, by, 5, 5);
      }
    } else {
      const fy = isEnd ? (t.y + t.h - 16) : t.y;
      ctx.fillStyle = '#6b5542';
      ctx.fillRect(t.x - 8, fy, t.w + 16, 16);
      ctx.fillStyle = '#a68e74';
      ctx.fillRect(t.x - 8, fy, t.w + 16, 4);
      ctx.fillStyle = '#26201a';
      ctx.fillRect(t.x - 8, fy + 12, t.w + 16, 4);
      ctx.fillStyle = '#cbb394';
      for (let bx = t.x + 10; bx < t.x + t.w; bx += 36) {
        ctx.fillRect(bx, fy + 5, 5, 5);
      }
    }
    return;
  }

  // 'ruptured' — ciemne poszarpane zeby peknietej rury
  if (!isVertical) {
    const rx = isEnd ? (t.x + t.w - 12) : t.x;
    ctx.fillStyle = '#1c1713';
    for (let k = 0; k < 5; k++) {
      const toothY = t.y + k * 40;
      const toothW = (k % 2 === 0) ? 14 : 9;
      ctx.fillRect(isEnd ? (rx + 12 - toothW) : rx, toothY, toothW, 24);
      ctx.fillStyle = '#7c6752';
      ctx.fillRect(isEnd ? (rx + 10 - toothW) : (rx + toothW - 2), toothY + 2, 2, 18);
      ctx.fillStyle = '#1c1713';
    }
  } else {
    const ry = isEnd ? (t.y + t.h - 12) : t.y;
    ctx.fillStyle = '#1c1713';
    for (let k = 0; k < 5; k++) {
      const toothX = t.x + k * 40;
      const toothH = (k % 2 === 0) ? 14 : 9;
      ctx.fillRect(toothX, isEnd ? (ry + 12 - toothH) : ry, 24, toothH);
      ctx.fillStyle = '#7c6752';
      ctx.fillRect(toothX + 2, isEnd ? (ry + 10 - toothH) : (ry + toothH - 2), 18, 2);
      ctx.fillStyle = '#1c1713';
    }
  }
}

function drawV8ClosedTunnelsForeground(ctx, segments, b) {
  ctx.globalAlpha = 1.0;

  for (let i = 0; i < segments.length; i++) {
    const t = segments[i];
    if (!isRectVisible(t.x - 16, t.y - 16, t.w + 32, t.h + 32, b)) continue;

    if (t.shape === 'elbow') {
      drawTunnelElbowForeground(ctx, t);
      continue;
    }

    const shell = t.shellThickness || 32;
    const h = t.hatch;

    if (t.orient === 'H') {
      if (!h) {
        drawTunnelHorizBand(ctx, t.x, t.y, t.w, t.h, true, true);
      } else {
        const leftW = h.pos - t.x;
        const rightX = h.pos + h.size;
        const rightW = (t.x + t.w) - rightX;
        const isTop = (h.side === 'top');
        const shellY = isTop ? t.y : (t.y + t.h - shell);
        const bodyY = isTop ? (t.y + shell) : t.y;
        const bodyH = t.h - shell;

        drawTunnelHorizBand(ctx, t.x, bodyY, t.w, bodyH, !isTop, isTop);
        if (leftW > 0) drawTunnelHorizBand(ctx, t.x, shellY, leftW, shell, isTop, !isTop);
        if (rightW > 0) drawTunnelHorizBand(ctx, rightX, shellY, rightW, shell, isTop, !isTop);

        // Obrecz wycietego wlazu 160 px
        ctx.fillStyle = '#b45309';
        ctx.fillRect(h.pos - 7, shellY, 7, shell);
        ctx.fillRect(rightX, shellY, 7, shell);
        ctx.fillStyle = '#a68e74';
        ctx.fillRect(h.pos - 5, shellY, 5, 4);
        ctx.fillRect(rightX, shellY, 5, 4);
      }
      drawTunnelEndCap(ctx, t, false, false);
      drawTunnelEndCap(ctx, t, true, false);
    } else {
      if (!h) {
        drawTunnelVertBand(ctx, t.x, t.y, t.w, t.h, true, true);
      } else {
        const topH = h.pos - t.y;
        const botY = h.pos + h.size;
        const botH = (t.y + t.h) - botY;
        const isLeft = (h.side === 'left');
        const shellX = isLeft ? t.x : (t.x + t.w - shell);
        const bodyX = isLeft ? (t.x + shell) : t.x;
        const bodyW = t.w - shell;

        drawTunnelVertBand(ctx, bodyX, t.y, bodyW, t.h, !isLeft, isLeft);
        if (topH > 0) drawTunnelVertBand(ctx, shellX, t.y, shell, topH, isLeft, !isLeft);
        if (botH > 0) drawTunnelVertBand(ctx, shellX, botY, shell, botH, isLeft, !isLeft);

        ctx.fillStyle = '#b45309';
        ctx.fillRect(shellX, h.pos - 7, shell, 7);
        ctx.fillRect(shellX, botY, shell, 7);
        ctx.fillStyle = '#a68e74';
        ctx.fillRect(shellX, h.pos - 5, 4, 5);
        ctx.fillRect(shellX, botY, 4, 5);
      }
      drawTunnelEndCap(ctx, t, false, true);
      drawTunnelEndCap(ctx, t, true, true);
    }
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

    // air_h (V1, V4)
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

    // Krotkie smugi wylotowe przy ujsciu kanalu (V1: x=1704..1764, V4: x=1784..1844)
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
// GLOWNI KOORDYNATORZY RENDERU V8 (POD POSTACIAMI / NAD POSTACIAMI)
// =========================================================================
export function drawArena2Architecture(ctx, camera) {
  if (!ctx) return;

  ctx.save();
  try {
    ctx.globalAlpha = 1.0;
    const b = getArena2RenderBounds(ctx, camera);

    drawV8Plan2Pipes(ctx, ARENA_2_LABYRINTH_V8.plan2Pipes, b);
    drawV8TunnelEntranceShadows(ctx, ARENA_2_LABYRINTH_V8.tunnelSegments, b);
    drawV8Plan1PipesAndFloor(ctx, ARENA_2_LABYRINTH_V8.plan1Pipes, b);
    drawV8Fittings(ctx, ARENA_2_LABYRINTH_V8.fittings, b);
    drawV8Breaches(ctx, ARENA_2_LABYRINTH_V8.breaches, b);
    drawV8Valves(ctx, ARENA_2_VALVE_STATES, b);
    drawV8AcidDrips(ctx, ARENA_2_VALVE_STATES, b);
  } finally {
    ctx.restore();
  }
}

export function drawArena2Foreground(ctx, camera, localPlayerOverride = null) {
  if (!ctx) return;

  ctx.save();
  try {
    ctx.globalAlpha = 1.0;
    const b = getArena2RenderBounds(ctx, camera);

    drawV8ClosedTunnelsForeground(ctx, ARENA_2_LABYRINTH_V8.tunnelSegments, b);
    drawV8ForegroundAirZones(ctx, ARENA_2_VALVE_STATES, b);

    const lp = resolveLocalPlayerForTunnelXray(localPlayerOverride);
    if (shouldRenderTunnelXrayForEntity(lp, lp, ARENA_2_LABYRINTH_V8.tunnelSegments)) {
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
