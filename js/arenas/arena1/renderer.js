// =========================================================================
// ARENAS/ARENA1/RENDERER.JS - KOORDYNATOR RENDEROWANIA HYBRYDOWEGO (GORY ALLELUJA)
// Warstwa 1 (background.js): arena1_bg.webp w paralaksie + hook drawArena1BackAirspace
// Warstwa 2 (geometry.js + background.js): prog wodospadu, miekkie tylne chmury,
//            cache 6 gor z tekstura skaly/korzeniami, splecione liany, tylne pnacza
// Warstwa 3 (foreground): nieregularny gaszcz lian + pierzaste chmury (>=3860 -> 100%)
// ZERO ctx.shadowBlur, ZERO ctx.filter, ZERO EMOJIS
// =========================================================================

import {
  ARENA_1_CONFIG,
  ARENA_1_VINE_CHAINS,
  ARENA_1_GAP_VINES,
  arena1State
} from './state.js';
import {
  drawArena1Mountains,
  drawArena1MossyCovers,
  getArena1MountainCacheStatus
} from './geometry.js';
import {
  drawArena1BackAirspace,
  drawArena1BackgroundLayers,
  drawArena1BackClouds,
  drawArena1WaterfallAndLedge,
  drawFeatheredCloudPuff,
  getArena1BackgroundStatus
} from './background.js';

export { drawArena1BackAirspace };

let _lastFrameSaveDelta = 0;

export function getArena1PerfTelemetry() {
  const geom = getArena1MountainCacheStatus();
  const bg = getArena1BackgroundStatus();
  const totalBuilds = (geom.cacheBuilds || 0) + (bg.cacheBuilds || 0);
  const bgLabel = (bg.srcW > 0 && bg.srcH > 0) ? `${bg.srcW}x${bg.srcH}` : 'fallback';
  const summary = `mtns=${geom.lastDrawnMountains}/${geom.totalMountains}, covers=${geom.lastDrawnCovers}, bgSrc=${bgLabel}, cacheBuilds=${totalBuilds}, saveDelta=${_lastFrameSaveDelta}`;
  return {
    mtns: geom.lastDrawnMountains,
    totalMtns: geom.totalMountains,
    covers: geom.lastDrawnCovers,
    bgSrc: bgLabel,
    cacheBuilds: totalBuilds,
    saveDelta: _lastFrameSaveDelta,
    maxBufferDim: geom.maxBufferDim,
    summary
  };
}

function getRendererWorldView(ctx, camera, padX = 80, padY = 100) {
  if (!camera || typeof camera !== 'object') {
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

function ensureVineChainCache(chain) {
  if (chain._renderCache) return chain._renderCache;
  const pts = chain.points;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].x < minX) minX = pts[i].x;
    if (pts[i].x > maxX) maxX = pts[i].x;
    if (pts[i].y < minY) minY = pts[i].y;
    if (pts[i].y > maxY) maxY = pts[i].y;
  }

  const buildWavePoints = (phaseOffset, amp) => {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const subSteps = 3;
      for (let s = 0; s < subSteps; s++) {
        const t = s / subSteps;
        const globalT = (i + t) / (pts.length - 1);
        out.push({
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t + Math.sin(globalT * Math.PI * 6 + phaseOffset) * amp
        });
      }
    }
    const last = pts[pts.length - 1];
    out.push({ x: last.x, y: last.y });
    return out;
  };

  chain._renderCache = {
    minX: minX - 24,
    maxX: maxX + 24,
    minY: minY - 24,
    maxY: maxY + 60,
    strandA: buildWavePoints(0.4, 4.0),
    strandB: buildWavePoints(Math.PI + 0.4, 3.4)
  };
  return chain._renderCache;
}

function drawBraidedVineChain(ctx, chain, time, view) {
  const pts = chain?.points;
  if (!Array.isArray(pts) || pts.length < 2) return;

  const cache = ensureVineChainCache(chain);
  if (
    view &&
    (cache.maxX < view.left || cache.minX > view.right || cache.maxY < view.top || cache.minY > view.bottom)
  ) {
    return;
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Zgaszona naturalna zielen i kora (1:1 z segmentami isSlope)
  ctx.strokeStyle = '#1b2410';
  ctx.lineWidth = 13.5;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y + 4.5);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y + 4.5);
  ctx.stroke();

  const strandA = cache.strandA;
  ctx.strokeStyle = '#33461a';
  ctx.lineWidth = 6.2;
  ctx.beginPath();
  ctx.moveTo(strandA[0].x, strandA[0].y + 3);
  for (let i = 1; i < strandA.length; i++) ctx.lineTo(strandA[i].x, strandA[i].y + 3);
  ctx.stroke();

  const strandB = cache.strandB;
  ctx.strokeStyle = '#4a6226';
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(strandB[0].x, strandB[0].y + 2);
  for (let i = 1; i < strandB.length; i++) ctx.lineTo(strandB[i].x, strandB[i].y + 2);
  ctx.stroke();

  ctx.strokeStyle = '#73934a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();

  // Nieregularne zwisajace wasy i liscie wzdluz luku
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5 + 5;
    if (view && (mx + 24 < view.left || mx - 24 > view.right)) continue;
    const sway = Math.sin(time * 1.9 + i * 1.4 + chain.x1 * 0.01) * 3.0;
    const sizeScale = 0.8 + ((i * 37) % 5) * 0.14;

    if (i % 2 === 0) {
      ctx.strokeStyle = '#2b3b16';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(mx, my + 2);
      ctx.quadraticCurveTo(mx + sway * 1.3, my + 19 * sizeScale, mx + sway * 1.8, my + 32 * sizeScale);
      ctx.stroke();
    }

    ctx.fillStyle = i % 2 === 0 ? '#244b23' : '#36642b';
    ctx.beginPath();
    ctx.ellipse(mx + sway - 4, my + 7, 4.8 * sizeScale, 9.5 * sizeScale, -0.38, 0, Math.PI * 2);
    ctx.ellipse(mx + sway + 5, my + 9, 4.2 * sizeScale, 8.2 * sizeScale, 0.34, 0, Math.PI * 2);
    ctx.fill();
  }

  const endPt = pts[pts.length - 1];
  ctx.fillStyle = '#2c3c16';
  ctx.beginPath();
  ctx.arc(pts[0].x, pts[0].y + 3, 8.5, 0, Math.PI * 2);
  ctx.arc(endPt.x, endPt.y + 3, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

const GAP_VINE_PALETTE = {
  frontMain: ['#1c3820', '#294b24', '#385d28'],
  frontRim: ['#507838', '#628a45', '#476b33'],
  frontLeaf: ['#214922', '#2d5c28', '#3c6f32'],
  rearMain: ['#10291c', '#153421', '#1a3c25'],
  rearLeaf: ['#143721', '#1a4326', '#1f4d2c']
};

function getGapVineBounds(strands) {
  if (strands._gapBbox) return strands._gapBbox;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < strands.length; i++) {
    const v = strands[i];
    if (v.x < minX) minX = v.x;
    if (v.x > maxX) maxX = v.x;
    if (v.topY < minY) minY = v.topY;
    if (v.bottomY > maxY) maxY = v.bottomY;
  }
  strands._gapBbox = {
    minX: minX - 48,
    maxX: maxX + 48,
    minY: minY - 24,
    maxY: maxY + 24
  };
  return strands._gapBbox;
}

function drawGapVineSet(ctx, strands, vineStates, time, isFront, view) {
  if (!Array.isArray(strands) || strands.length === 0) return;

  if (view) {
    const bb = getGapVineBounds(strands);
    if (bb.maxX < view.left || bb.minX > view.right || bb.maxY < view.top || bb.minY > view.bottom) {
      return;
    }
  }

  ctx.save();
  ctx.lineCap = 'round';

  for (let i = 0; i < strands.length; i++) {
    const v = strands[i];
    if (view && (v.x + 48 < view.left || v.x - 48 > view.right)) continue;

    const st = Array.isArray(vineStates) ? vineStates[i] : null;
    const reactiveShift = st ? st.offsetX : 0;
    const ambientSway = Math.sin(time * v.swayFreq + v.phase) * v.swayAmp;
    const toneIdx = v.tone || (i % 3);

    const xTop = v.x;
    const xBot = v.x + ambientSway * 0.45 + reactiveShift * 0.55;
    const c1x = v.x + v.curveBias + ambientSway * 0.85 + reactiveShift * 0.9;
    const c1y = v.topY + (v.bottomY - v.topY) * 0.36;
    const c2x = v.x + (v.curveBias2 || -v.curveBias * 0.6) + ambientSway + reactiveShift;
    const c2y = v.topY + (v.bottomY - v.topY) * 0.68;

    // Organiczna lodyga z krzywa Beziera (grubsze korzenie spinajace przy krawedziach pekniecia)
    if (v.isEdgeRoot) {
      ctx.strokeStyle = isFront ? '#2d1f13' : '#1b140d';
    } else {
      ctx.strokeStyle = isFront ? GAP_VINE_PALETTE.frontMain[toneIdx] : GAP_VINE_PALETTE.rearMain[toneIdx];
    }
    ctx.lineWidth = v.thickness;
    ctx.beginPath();
    ctx.moveTo(xTop, v.topY);
    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, xBot, v.bottomY);
    ctx.stroke();

    // Skosny krzyzujacy sie was na wybranych kepach
    if (isFront && v.hasCrossTendril) {
      ctx.strokeStyle = v.isEdgeRoot ? '#3a291a' : '#2b3d17';
      ctx.lineWidth = Math.max(1.2, v.thickness * 0.55);
      ctx.beginPath();
      ctx.moveTo(xTop + (v.crossDx > 0 ? -6 : 6), v.topY);
      ctx.quadraticCurveTo(c1x + v.crossDx * 0.55, c1y + 10, xBot + v.crossDx, v.bottomY);
      ctx.stroke();
    }

    if (isFront) {
      ctx.strokeStyle = v.isEdgeRoot ? '#5b422b' : GAP_VINE_PALETTE.frontRim[toneIdx];
      ctx.lineWidth = v.isEdgeRoot ? 1.5 : 0.95;
      ctx.beginPath();
      ctx.moveTo(xTop - 0.8, v.topY);
      ctx.bezierCurveTo(c1x - 0.8, c1y, c2x - 0.8, c2y, xBot - 0.8, v.bottomY);
      ctx.stroke();
    }

    // Liscie zgrupowane w 1 wspolnej sciezce na lodyge (1 draw call zamiast leafCount)
    ctx.fillStyle = isFront ? GAP_VINE_PALETTE.frontLeaf[toneIdx] : GAP_VINE_PALETTE.rearLeaf[toneIdx];
    const seed = v.leafSeed || i * 1.7;
    ctx.beginPath();
    for (let l = 1; l <= v.leafCount; l++) {
      const t = Math.max(0.14, Math.min(0.86, (l / (v.leafCount + 1)) + Math.sin(seed + l * 2.3) * 0.08));
      const u = 1 - t;
      const lx = u * u * u * xTop + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * xBot;
      const ly = u * u * u * v.topY + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * v.bottomY;
      const sz = 0.78 + Math.abs(Math.sin(seed * 3.1 + l)) * 0.55;
      const side = (l + i) % 2 === 0 ? 1 : -1;
      const ex = lx + side * (4 * sz);
      const rx = (isFront ? 4.2 : 3.0) * sz;
      const ry = (isFront ? 7.6 : 5.2) * sz;
      ctx.moveTo(ex + rx, ly);
      ctx.ellipse(ex, ly, rx, ry, side * 0.42, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  ctx.restore();
}

function drawForegroundCloudSea(ctx, time, view) {
  const fogY = ARENA_1_CONFIG.cloudFogY || 3680;
  const opaqueY = ARENA_1_CONFIG.cloudOpaqueY || 3860;
  const worldW = ARENA_1_CONFIG.width || 4000;
  const bottomLimitY = (ARENA_1_CONFIG.height || 4000) + 180;

  if (view && view.bottom < fogY - 40) return;

  const spanL = view ? Math.max(0, view.left) : 0;
  const spanR = view ? Math.min(worldW, view.right) : worldW;
  if (spanR <= spanL) return;

  // 1. Narastajaca przednia kurtyna chmur ("kanapka"):
  //    Y = 3680 (0%) -> Y = 3760 (58%) -> Y = 3860..4180 (100% krycia, calkowicie ukrywa postac)
  const frontGrad = ctx.createLinearGradient(0, fogY, 0, opaqueY + 40);
  frontGrad.addColorStop(0.00, 'rgba(204, 251, 241, 0)');
  frontGrad.addColorStop(0.42, 'rgba(153, 246, 228, 0.58)');
  frontGrad.addColorStop(0.84, 'rgba(204, 251, 241, 0.98)');
  frontGrad.addColorStop(1.00, 'rgba(220, 252, 246, 1.0)');
  ctx.fillStyle = frontGrad;
  ctx.fillRect(spanL, fogY, spanR - spanL, opaqueY + 40 - fogY);

  // Pelne 100% zakrycie ponizej progu opaqueY (Y >= 3860)
  ctx.fillStyle = '#dcfcf6';
  ctx.fillRect(spanL, opaqueY + 38, spanR - spanL, bottomLimitY - (opaqueY + 38));

  // 2. Pierzaste kleby z frustum cullingiem per-puff (zredukowany overdraw z 32 do 14 klebow)
  for (let i = 0; i < 14; i++) {
    const cx = i * 310 - 40;
    const drift = Math.sin(time * 0.45 + i * 0.85) * 42;
    const drawX = cx + drift;
    const rx = 240 + (i % 3) * 55;
    if (view && (drawX + rx < view.left || drawX - rx > view.right)) continue;
    const puffY = fogY + 106 + Math.cos(time * 0.58 + i * 1.1) * 16;
    const ry = 86 + (i % 2) * 26;
    drawFeatheredCloudPuff(ctx, drawX, puffY, rx, ry, i % 2 === 0 ? 0.62 : 0.78);
  }

  // 3. Obloczki wzbite podczas wpadniecia postaci w punkt zanurzenia (~3720)
  const plunges = arena1State.cloudPlunges;
  if (Array.isArray(plunges) && plunges.length > 0) {
    for (let i = 0; i < plunges.length; i++) {
      const puff = plunges[i];
      const rad = Math.max(8, puff.radius * 1.35);
      if (view && (puff.x + rad < view.left || puff.x - rad > view.right)) continue;
      drawFeatheredCloudPuff(ctx, puff.x, puff.y, rad, rad * 0.72, puff.alpha);
    }
  }
}

export function drawArena1Background(ctx, camera) {
  if (!ctx) return;
  const zoom = (camera && camera.zoom) ? camera.zoom : 1;
  const camX = camera ? (camera.x || 0) : 0;
  const camY = camera ? (camera.y || 0) : 0;
  const time = arena1State.animTime || 0;
  const view = getRendererWorldView(ctx, camera, 100, 120);

  // WARSTWA 1: MALARSKIE TLO WEBP + HOOK VTOL (drawArena1BackAirspace)
  drawArena1BackgroundLayers(ctx, camera, time);

  // WARSTWA 2: PLAN GRY (world-space, ZA postaciami)
  _lastFrameSaveDelta = 1;
  ctx.save();
  try {
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);

    drawArena1BackClouds(ctx, camera, time);
    drawArena1WaterfallAndLedge(ctx, camera, time);
    drawGapVineSet(ctx, ARENA_1_GAP_VINES.rear, arena1State.gapVineStates.rear, time, false, view);

    drawArena1Mountains(ctx, camera);

    for (let i = 0; i < ARENA_1_VINE_CHAINS.length; i++) {
      drawBraidedVineChain(ctx, ARENA_1_VINE_CHAINS[i], time, view);
    }
    drawArena1MossyCovers(ctx, camera);
  } finally {
    ctx.restore();
    _lastFrameSaveDelta = 0;
  }
}

export function drawArena1Foreground(ctx, camera) {
  if (!ctx) return;
  const time = arena1State.animTime || 0;
  const view = getRendererWorldView(ctx, camera, 100, 100);
  const fogY = ARENA_1_CONFIG.cloudFogY || 3680;
  const gapBb = getGapVineBounds(ARENA_1_GAP_VINES.front);
  const hasGap = !(gapBb.maxX < view.left || gapBb.minX > view.right || gapBb.maxY < view.top || gapBb.minY > view.bottom);
  const hasClouds = view.bottom >= fogY - 40;
  if (!hasGap && !hasClouds) return;

  _lastFrameSaveDelta = 1;
  ctx.save();
  try {
    // WARSTWA 3: REAKTYWNA KURTYNA LIAN + PRZEDNIA WARSTWA CHMUR (PO postaciach)
    if (hasGap) {
      drawGapVineSet(ctx, ARENA_1_GAP_VINES.front, arena1State.gapVineStates.front, time, true, view);
    }
    if (hasClouds) {
      drawForegroundCloudSea(ctx, time, view);
    }
  } finally {
    ctx.restore();
    _lastFrameSaveDelta = 0;
  }
}
