// =========================================================================
// ARENAS/ARENA1/RENDERER.JS - KOORDYNATOR RENDEROWANIA MALARSKIEGO (GORY ALLELUJA)
// Warstwa 1 (background.js): arena1_bg.webp z paralaksa + hook drawArena1BackAirspace
// Warstwa 2 (geometry.js + background.js): prog wodospadu, tylne chmury,
//            9 malarskich sprite'ow gor, sploty lian, glazy, tylne pnacza
// Warstwa 3 (foreground): reaktywna kurtyna pnączy + przednia warstwa chmur (>=3860 -> 100%)
// ZERO ctx.clip(), ZERO createPattern(), ZERO createRadialGradient(), ZERO shadowBlur, ZERO EMOJIS
// =========================================================================

import {
  ARENA_1_CONFIG,
  ARENA_1_MOUNTAINS,
  ARENA_1_COVERS,
  ARENA_1_VINE_CHAINS,
  ARENA_1_GAP_VINES,
  arena1State,
  isArena1DebugCollisionsEnabled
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
import {
  getArena1AirshipTelemetry
} from './airship.js';
import { isPolygonEdgeWalkable } from '../../obstacles/polygonCollision.js';
import {
  drawArena1AirshipCombatWorld,
  getArena1AirshipCombatTelemetry,
  hasArena1AirshipCombatWorldEffects
} from './airshipCombat.js';
import {
  hasVtolDeliveryWorldEffects,
  drawVtolDeliveryWorld
} from './vtolDelivery.js';

export { drawArena1BackAirspace };

const VINE_ROPE_URL = 'assets/arena1/arena1_vine_rope.webp';
const VINE_CURTAIN_URL = 'assets/arena1/arena1_vine_curtain.webp';

let _vineRopeImg = null;
let _vineCurtainImg = null;
let _vineAssetsInit = false;
let _lastFrameSaveDelta = 0;

function isImgReady(img) {
  return !!(img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
}

function ensureVineAssets() {
  if (_vineAssetsInit || typeof Image === 'undefined') return;
  _vineAssetsInit = true;

  const rope = new Image();
  rope.onerror = () => {};
  rope.src = VINE_ROPE_URL;
  _vineRopeImg = rope;

  const curtain = new Image();
  curtain.onerror = () => {};
  curtain.src = VINE_CURTAIN_URL;
  _vineCurtainImg = curtain;
}

if (typeof window !== 'undefined') {
  ensureVineAssets();
}

export function getArena1PerfTelemetry() {
  const geom = getArena1MountainCacheStatus();
  const bg = getArena1BackgroundStatus();
  const vtol = getArena1AirshipTelemetry();
  const vtolCombat = getArena1AirshipCombatTelemetry();
  const spritePxM = ((geom.totalPixels || 0) / 1e6).toFixed(2);
  const bgLabel = (bg.srcW > 0 && bg.srcH > 0) ? `${bg.srcW}x${bg.srcH}` : 'fallback';
  const vtolLabel = `${vtol.phase}(d=${vtol.depth.toFixed(2)},vis=${vtol.visible ? 1 : 0})`;
  const summary = `mtns=${geom.lastDrawnMountains}/${geom.totalMountains}, covers=${geom.lastDrawnCovers}, bgSrc=${bgLabel}, spritePx=${spritePxM}M, vtol=${vtolLabel}, combat=${vtolCombat.mode}, saveDelta=${_lastFrameSaveDelta}`;
  return {
    mtns: geom.lastDrawnMountains,
    totalMtns: geom.totalMountains,
    covers: geom.lastDrawnCovers,
    bgSrc: bgLabel,
    spritePx: Number(spritePxM),
    cacheBuilds: bg.cacheBuilds || 0,
    saveDelta: _lastFrameSaveDelta,
    maxBufferDim: geom.maxBufferDim,
    vtol,
    vtolCombat,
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

function getVineChainBounds(chain) {
  if (chain._bboxCache) return chain._bboxCache;
  const pts = chain.points;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].x < minX) minX = pts[i].x;
    if (pts[i].x > maxX) maxX = pts[i].x;
    if (pts[i].y < minY) minY = pts[i].y;
    if (pts[i].y > maxY) maxY = pts[i].y;
  }
  chain._bboxCache = {
    minX: minX - 32,
    maxX: maxX + 32,
    minY: minY - 32,
    maxY: maxY + 48
  };
  return chain._bboxCache;
}

function drawBraidedVineChain(ctx, chain, time, view) {
  const pts = chain?.points;
  if (!Array.isArray(pts) || pts.length < 2) return;

  const bb = getVineChainBounds(chain);
  if (view && (bb.maxX < view.left || bb.minX > view.right || bb.maxY < view.top || bb.minY > view.bottom)) {
    return;
  }

  ensureVineAssets();
  if (isImgReady(_vineRopeImg)) {
    const srcW = _vineRopeImg.naturalWidth;
    const srcH = _vineRopeImg.naturalHeight;
    const drawH = 34;

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;
      const angle = Math.atan2(dy, dx);
      const overlap = 12;
      const segLen = len + overlap * 2;
      const sw = Math.max(1, Math.min(srcW, Math.round((segLen / 170) * srcW)));
      const sx = Math.max(0, Math.min(srcW - sw, (i * 88) % Math.max(1, srcW - sw + 1)));

      ctx.save();
      ctx.translate(a.x, a.y + 4);
      ctx.rotate(angle);
      ctx.drawImage(_vineRopeImg, sx, 0, sw, srcH, -overlap, -drawH * 0.44, segLen, drawH);
      ctx.restore();
    }
    return;
  }

  // Fallback wektorowy wylacznie przed zaladowaniem assetu / w trybie headless Node
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#3c4d24';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y + 4);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y + 4);
  ctx.stroke();
  ctx.restore();
}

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

  ensureVineAssets();
  const hasSprite = isImgReady(_vineCurtainImg);
  const srcW = hasSprite ? _vineCurtainImg.naturalWidth : 256;
  const srcH = hasSprite ? _vineCurtainImg.naturalHeight : 256;
  const slotW = Math.floor(srcW / 4);

  if (!hasSprite) {
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < strands.length; i++) {
      const v = strands[i];
      if (view && (v.x + 48 < view.left || v.x - 48 > view.right)) continue;
      const st = Array.isArray(vineStates) ? vineStates[i] : null;
      const shift = (st ? st.offsetX : 0) + Math.sin(time * v.swayFreq + v.phase) * v.swayAmp;
      ctx.strokeStyle = v.isEdgeRoot ? '#3c2f20' : (isFront ? '#355c2b' : '#1b3822');
      ctx.lineWidth = v.thickness;
      ctx.beginPath();
      ctx.moveTo(v.x, v.topY);
      ctx.quadraticCurveTo(v.x + shift * 0.7, (v.topY + v.bottomY) * 0.5, v.x + shift * 0.4, v.bottomY);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  for (let i = 0; i < strands.length; i++) {
    const v = strands[i];
    if (view && (v.x + 48 < view.left || v.x - 48 > view.right)) continue;

    const st = Array.isArray(vineStates) ? vineStates[i] : null;
    const reactiveShift = st ? st.offsetX : 0;
    const ambientSway = Math.sin(time * v.swayFreq + v.phase) * v.swayAmp;
    const spanH = Math.max(40, v.bottomY - v.topY);
    const tiltRad = Math.max(-0.28, Math.min(0.28, (reactiveShift + ambientSway) / spanH));

    const variant = ((v.variant !== undefined ? v.variant : (i % 4)) % 4 + 4) % 4;
    const sx = Math.max(0, Math.min(srcW - slotW, variant * slotW));
    const sw = Math.max(1, Math.min(srcW - sx, slotW));
    const drawW = isFront ? (v.isEdgeRoot ? 34 : 28) : (v.isEdgeRoot ? 30 : 22);

    ctx.save();
    if (!isFront) {
      ctx.globalAlpha = 0.72;
    }
    ctx.translate(v.x, v.topY);
    ctx.rotate(-tiltRad);
    ctx.drawImage(_vineCurtainImg, sx, 0, sw, srcH, -drawW * 0.5, 0, drawW, spanH);
    ctx.restore();
  }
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

  const frontGrad = ctx.createLinearGradient(0, fogY, 0, opaqueY + 40);
  frontGrad.addColorStop(0.00, 'rgba(204, 251, 241, 0)');
  frontGrad.addColorStop(0.42, 'rgba(153, 246, 228, 0.58)');
  frontGrad.addColorStop(0.84, 'rgba(204, 251, 241, 0.98)');
  frontGrad.addColorStop(1.00, 'rgba(220, 252, 246, 1.0)');
  ctx.fillStyle = frontGrad;
  ctx.fillRect(spanL, fogY, spanR - spanL, opaqueY + 40 - fogY);

  ctx.fillStyle = '#dcfcf6';
  ctx.fillRect(spanL, opaqueY + 38, spanR - spanL, bottomLimitY - (opaqueY + 38));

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
    drawGapVineSet(ctx, ARENA_1_GAP_VINES.rear, arena1State.gapVineStates.rear, time, false, view);

    drawArena1Mountains(ctx, camera);
    drawArena1WaterfallAndLedge(ctx, camera, time);

    for (let i = 0; i < ARENA_1_VINE_CHAINS.length; i++) {
      drawBraidedVineChain(ctx, ARENA_1_VINE_CHAINS[i], time, view);
    }
    drawArena1MossyCovers(ctx, camera);
  } finally {
    ctx.restore();
    _lastFrameSaveDelta = 0;
  }
}

function drawArena1DebugCollisions(ctx, view) {
  if (!ctx) return;

  for (let i = 0; i < ARENA_1_MOUNTAINS.length; i++) {
    const m = ARENA_1_MOUNTAINS[i];
    if (!m || !Array.isArray(m.polygon) || m.polygon.length < 3) continue;
    const b = m._polyBounds;
    if (view && b && (b.maxX < view.left || b.minX > view.right || b.maxY < view.top || b.minY > view.bottom)) {
      continue;
    }

    const poly = m.polygon;
    const n = poly.length;
    ctx.beginPath();
    ctx.moveTo(poly[0].x, poly[0].y);
    for (let k = 1; k < n; k++) {
      ctx.lineTo(poly[k].x, poly[k].y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 72, 72, 0.08)';
    ctx.fill();

    // Krawedzie niechodzone (sciany, sufity, spod skaly): czerwone
    ctx.beginPath();
    for (let k = 0; k < n; k++) {
      if (isPolygonEdgeWalkable(poly, k)) continue;
      const a = poly[k];
      const b = poly[(k + 1) % n];
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.strokeStyle = 'rgba(255, 72, 72, 0.82)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Wszystkie krawedzie chodzone (gorny grzbiet + wewnetrzne polki pod nawisami z ny < -0.62): zolto-zielone
    ctx.beginPath();
    for (let k = 0; k < n; k++) {
      if (!isPolygonEdgeWalkable(poly, k)) continue;
      const a = poly[k];
      const b = poly[(k + 1) % n];
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.strokeStyle = 'rgba(205, 255, 64, 0.96)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = 'rgba(205, 255, 64, 0.96)';
    for (let k = 0; k < n; k++) {
      if (isPolygonEdgeWalkable(poly, k) || isPolygonEdgeWalkable(poly, k - 1)) {
        ctx.fillRect(poly[k].x - 2, poly[k].y - 2, 4, 4);
      }
    }
  }

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < ARENA_1_VINE_CHAINS.length; i++) {
    const ch = ARENA_1_VINE_CHAINS[i];
    const pts = ch?.points;
    if (!Array.isArray(pts) || pts.length < 2) continue;
    const bb = getVineChainBounds(ch);
    if (view && (bb.maxX < view.left || bb.minX > view.right || bb.maxY < view.top || bb.minY > view.bottom)) {
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let k = 1; k < pts.length; k++) {
      ctx.lineTo(pts[k].x, pts[k].y);
    }
    ctx.stroke();
  }

  const covers = (typeof window !== 'undefined' && Array.isArray(window.ARENA_PLATFORMS))
    ? window.ARENA_PLATFORMS.filter(p => p && p.isCover && p.type === 'mossy_boulder')
    : ARENA_1_COVERS;
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.9)';
  ctx.lineWidth = 2;
  for (let i = 0; i < covers.length; i++) {
    const c = covers[i];
    if (!c || c.intact === false || c.solid === false) continue;
    if (view && (c.x + c.w < view.left || c.x > view.right || c.y + c.h < view.top || c.y > view.bottom)) {
      continue;
    }
    ctx.strokeRect(c.x, c.y, c.w, c.h);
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
  const hasCombatFx = hasArena1AirshipCombatWorldEffects();
  const hasDeliveryFx = hasVtolDeliveryWorldEffects();
  const showDebug = isArena1DebugCollisionsEnabled();
  const editorDraw = (typeof window !== 'undefined' && typeof window._drawArena1CollisionEditorOverlay === 'function')
    ? window._drawArena1CollisionEditorOverlay
    : null;
  if (!hasGap && !hasClouds && !hasCombatFx && !hasDeliveryFx && !showDebug && !editorDraw) return;

  _lastFrameSaveDelta = 1;
  ctx.save();
  try {
    // WARSTWA 3: REAKTYWNA KURTYNA PNACZY + SMUGACZE VTOL + CHMURY (PO postaciach)
    if (hasGap) {
      drawGapVineSet(ctx, ARENA_1_GAP_VINES.front, arena1State.gapVineStates.front, time, true, view);
    }
    if (hasDeliveryFx) {
      drawVtolDeliveryWorld(ctx, time);
    }
    if (hasCombatFx) {
      drawArena1AirshipCombatWorld(ctx);
    }
    if (hasClouds) {
      drawForegroundCloudSea(ctx, time, view);
    }
    if (showDebug) {
      drawArena1DebugCollisions(ctx, view);
    }
    if (editorDraw) {
      editorDraw(ctx, view);
    }
  } finally {
    ctx.restore();
    _lastFrameSaveDelta = 0;
  }
}
