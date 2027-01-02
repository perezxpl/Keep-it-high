// =========================================================================
// ARENAS/ARENA4/BELTBACKGROUND.JS - 2.5D RZEKA GWIEZDNEGO PYLU (60 FPS)
// Czysty, prealokowany renderer Canvas2D (ZERO kamieni/asteroid w tle):
// - 0 shadowBlur, 0 gradientow w draw(), 0 ctx.filter, 0 Math.hypot, 0 alokacji
// - Warstwa 1: pre-baked mglawica (512x288) + plynace smugi mgielki (192x192)
// - Warstwa 2: sredni prad drobnego gwiezdnego pylu (220 ziaren 1..3.5 px, 0 stroke)
// - Warstwa 3: mikro-iskierki gwiezdne (84 punkty na pieczatce 96x32)
// - Stozkowe ogony 3 planetoid (132 sloty) i pyl z obrotu (48 slotow). ZERO EMOJIS.
// =========================================================================

import { ARENA_4_WORLD_W, ARENA_4_WORLD_H, ARENA_4_TAIL_DIR_X, ARENA_4_TAIL_DIR_Y } from './layout.js';
import { planetoidStates } from './planetoidPhysics.js';
import { getSpaceBackdropImage } from './assets.js';

export const BELT_STREAM_DX = ARENA_4_TAIL_DIR_X; // +0.96
export const BELT_STREAM_DY = ARENA_4_TAIL_DIR_Y; // -0.28
const BELT_PERP_X = -BELT_STREAM_DY;
const BELT_PERP_Y = BELT_STREAM_DX;

let _bgSeed = 0x73b91a4d;
function nextBgRand() {
  _bgSeed = (Math.imul(_bgSeed, 1664525) + 1013904223) >>> 0;
  return _bgSeed / 4294967296;
}

// Stale perspektywy 2.5D (zbieznosc do prawego gornego rogu)
export const BELT_VP_NORM_X = 0.88;
export const BELT_VP_NORM_Y = 0.14;
export const BELT_VP_PARALLAX = 0.030;
const BELT_NEAR_NORM_X = -0.06;
const BELT_NEAR_NORM_Y = 0.94;
const BELT_PERSP_K = 3.2;
const BELT_CURVE_AMP_RATIO = 0.068;
const BELT_NEAR_HALF_W_RATIO = 0.62;
const BELT_PARALLAX_EXP = 1.35;
export const BELT_ROCK_MIN_PARALLAX = BELT_VP_PARALLAX;
export const BELT_ROCK_MAX_PARALLAX = 0.36;

// Stabilne gwiazdy glebokiego kosmosu (stala domena niezalezna od zoom i shake)
export const STAR_COUNT = 180;
const STAR_DOMAIN_W = 1600;
const STAR_DOMAIN_H = 900;
const STAR_SCREEN_PAD = 10;
const _starsX = new Float32Array(STAR_COUNT);
const _starsY = new Float32Array(STAR_COUNT);
const _starsSize = new Float32Array(STAR_COUNT);
const _starsParallax = new Float32Array(STAR_COUNT);
const _starsDrift = new Float32Array(STAR_COUNT);
const _starsAlpha = new Float32Array(STAR_COUNT);
const _starsTwinklePhase = new Float32Array(STAR_COUNT);
const _starsTwinkleFreq = new Float32Array(STAR_COUNT);
const _starsTint = new Uint8Array(STAR_COUNT);

let _maxStarParallax = 0;
(function initStarfield() {
  let seed = 133742;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < STAR_COUNT; i++) {
    const layer = i % 3;
    _starsX[i] = rand() * STAR_DOMAIN_W;
    _starsY[i] = rand() * STAR_DOMAIN_H;
    _starsSize[i] = layer === 0 ? (1.50 + rand() * 0.30) : (layer === 1 ? (1.80 + rand() * 0.35) : (2.15 + rand() * 0.45));
    const par = layer === 0 ? 0.006 : (layer === 1 ? 0.012 : 0.018);
    _starsParallax[i] = par;
    if (par > _maxStarParallax) _maxStarParallax = par;
    _starsDrift[i] = layer === 0 ? 2.2 : (layer === 1 ? 4.4 : 7.2);
    _starsAlpha[i] = layer === 0 ? 0.34 : (layer === 1 ? 0.56 : 0.80);
    _starsTwinklePhase[i] = rand() * Math.PI * 2;
    _starsTwinkleFreq[i] = 0.42 + rand() * 0.68;
    const r = rand();
    _starsTint[i] = r < 0.72 ? 0 : (r < 0.88 ? 1 : 2);
  }
})();

const _starScratch = { x: 0, y: 0 };
export function computeStarScreenPosition(idx, screenW, screenH, camX, camY, nowTime, outPos = _starScratch, zoom = 1) {
  const safeZoom = (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0) ? zoom : 1;
  const par = _starsParallax[idx];
  const drift = _starsDrift[idx];
  const camRelX = camX - ARENA_4_WORLD_W * 0.5;
  const camRelY = camY - ARENA_4_WORLD_H * 0.5;
  const ux = (((_starsX[idx] - camRelX * par * safeZoom + BELT_STREAM_DX * drift * nowTime) % STAR_DOMAIN_W) + STAR_DOMAIN_W) % STAR_DOMAIN_W;
  const uy = (((_starsY[idx] - camRelY * par * safeZoom + BELT_STREAM_DY * drift * nowTime) % STAR_DOMAIN_H) + STAR_DOMAIN_H) % STAR_DOMAIN_H;
  outPos.x = (ux / STAR_DOMAIN_W) * (screenW + STAR_SCREEN_PAD * 2) - STAR_SCREEN_PAD;
  outPos.y = (uy / STAR_DOMAIN_H) * (screenH + STAR_SCREEN_PAD * 2) - STAR_SCREEN_PAD;
  return outPos;
}

// =========================================================================
// WARSTWA 1: PRE-BAKED SMUGA MGLAWICOWA + PASMA MGIELKI + PIECZATKI ISKIEREK
// =========================================================================
export const TAIL_BUFFER_W = 512;
export const TAIL_BUFFER_H = 288;
const MIST_WISP_W = 192;
const MIST_WISP_H = 64;
const MIST_WISP_SHEET_H = MIST_WISP_H * 3;
const SPARK_STAMP_SIZE = 32;
const SPARK_STAMP_SHEET_W = SPARK_STAMP_SIZE * 3;

let _tailCanvas = null;
let _mistWispCanvas = null;
let _sparkStampCanvas = null;
let _tailCanvasAttempted = false;

function sampleBeltSpineNormalized(t, out) {
  const u = (1 - t) / (1 + BELT_PERSP_K * t);
  const curve = Math.sin(u * Math.PI) * BELT_CURVE_AMP_RATIO;
  out.x = BELT_VP_NORM_X + (BELT_NEAR_NORM_X - BELT_VP_NORM_X) * u + BELT_PERP_X * curve;
  out.y = BELT_VP_NORM_Y + (BELT_NEAR_NORM_Y - BELT_VP_NORM_Y) * u + BELT_PERP_Y * curve;
  out.u = u;
  return out;
}

function drawSoftBlob(bctx, cx, cy, rad, c0, c1, c2) {
  const g = bctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
  g.addColorStop(0.0, c0);
  g.addColorStop(0.45, c1);
  g.addColorStop(1.0, c2);
  bctx.fillStyle = g;
  bctx.beginPath();
  bctx.arc(cx, cy, rad, 0, Math.PI * 2);
  bctx.fill();
}

function bakeBeltTailTexture(bctx, W, H) {
  bctx.clearRect(0, 0, W, H);
  const pt = { x: 0, y: 0, u: 0 };

  for (let i = 0; i < 40; i++) {
    const t = 0.03 + (i / 39) * 0.94;
    sampleBeltSpineNormalized(t, pt);
    const u = pt.u, cx = pt.x * W, cy = pt.y * H;
    const rad = H * (0.068 + 0.34 * Math.pow(u, 0.88));
    const edgeFade = Math.max(0.18, Math.min(1, Math.min(cx, W - cx) / (rad * 0.45 + 18), Math.min(cy, H - cy) / (rad * 0.45 + 14)));
    const aPeak = (0.026 + (1 - u) * 0.030) * edgeFade;
    drawSoftBlob(bctx, cx, cy, rad, `rgba(92,118,152,${aPeak.toFixed(4)})`, `rgba(56,74,102,${(aPeak * 0.54).toFixed(4)})`, 'rgba(12,18,30,0)');
  }

  for (let i = 0; i < 48; i++) {
    const t = 0.12 + (i / 47) * 0.86;
    sampleBeltSpineNormalized(t, pt);
    const u = pt.u, cx = pt.x * W, cy = pt.y * H;
    const rad = H * (0.026 + 0.20 * Math.pow(u, 0.94));
    const glow = Math.sin(Math.min(1, t) * Math.PI);
    const aCore = 0.018 + glow * 0.026;
    drawSoftBlob(bctx, cx, cy, rad, `rgba(138,158,186,${aCore.toFixed(4)})`, `rgba(82,102,128,${(aCore * 0.52).toFixed(4)})`, 'rgba(20,28,42,0)');
    if (t > 0.24 && t < 0.95) {
      const aWarm = 0.012 + glow * 0.018;
      drawSoftBlob(bctx, cx, cy, rad * 0.62, `rgba(182,154,118,${aWarm.toFixed(4)})`, `rgba(118,98,78,${(aWarm * 0.40).toFixed(4)})`, 'rgba(42,38,42,0)');
    }
  }

  drawSoftBlob(bctx, BELT_VP_NORM_X * W, BELT_VP_NORM_Y * H, H * 0.16, 'rgba(148,172,204,0.105)', 'rgba(84,104,134,0.048)', 'rgba(15,22,36,0)');

  if (typeof bctx.createLinearGradient === 'function') {
    bctx.save();
    bctx.globalCompositeOperation = 'destination-in';
    const px = Math.round(W * 0.08) / W, py = Math.round(H * 0.10) / H;
    const gx = bctx.createLinearGradient(0, 0, W, 0);
    gx.addColorStop(0, 'rgba(0,0,0,0)'); gx.addColorStop(px, 'rgba(0,0,0,1)');
    gx.addColorStop(1 - px, 'rgba(0,0,0,1)'); gx.addColorStop(1, 'rgba(0,0,0,0)');
    bctx.fillStyle = gx; bctx.fillRect(0, 0, W, H);
    const gy = bctx.createLinearGradient(0, 0, 0, H);
    gy.addColorStop(0, 'rgba(0,0,0,0)'); gy.addColorStop(py, 'rgba(0,0,0,1)');
    gy.addColorStop(1 - py, 'rgba(0,0,0,1)'); gy.addColorStop(1, 'rgba(0,0,0,0)');
    bctx.fillStyle = gy; bctx.fillRect(0, 0, W, H);
    bctx.restore();
  }
}

function bakeMistWispSheet(ctx) {
  ctx.clearRect(0, 0, MIST_WISP_W, MIST_WISP_SHEET_H);
  const pals = [
    ['rgba(122,152,192,0.30)', 'rgba(76,102,138,0.12)', 'rgba(20,30,48,0)'],
    ['rgba(176,192,214,0.24)', 'rgba(110,128,154,0.10)', 'rgba(28,36,52,0)'],
    ['rgba(196,168,128,0.22)', 'rgba(130,108,82,0.08)', 'rgba(38,32,34,0)']
  ];
  for (let row = 0; row < 3; row++) {
    ctx.save();
    ctx.translate(MIST_WISP_W * 0.5, row * MIST_WISP_H + MIST_WISP_H * 0.5);
    ctx.scale(1.0, 0.30);
    drawSoftBlob(ctx, 0, 0, MIST_WISP_W * 0.48, pals[row][0], pals[row][1], pals[row][2]);
    ctx.restore();
  }
}

function bakeSparkStampSheet(ctx) {
  ctx.clearRect(0, 0, SPARK_STAMP_SHEET_W, SPARK_STAMP_SIZE);
  const pals = [
    ['rgba(218,232,248,0.92)', 'rgba(130,164,206,0.42)', 'rgba(60,88,128,0)'],
    ['rgba(232,236,244,0.88)', 'rgba(166,180,200,0.38)', 'rgba(80,92,112,0)'],
    ['rgba(236,214,174,0.86)', 'rgba(182,148,104,0.36)', 'rgba(92,72,48,0)']
  ];
  const half = SPARK_STAMP_SIZE * 0.5;
  for (let col = 0; col < 3; col++) {
    drawSoftBlob(ctx, col * SPARK_STAMP_SIZE + half, half, half, pals[col][0], pals[col][1], pals[col][2]);
  }
}

function tryCreateOffscreen(w, h) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  try {
    const c = document.createElement('canvas');
    if (!c || typeof c.getContext !== 'function') return null;
    c.width = w; c.height = h;
    const cctx = c.getContext('2d');
    if (!cctx || typeof cctx.createRadialGradient !== 'function' || typeof cctx.clearRect !== 'function') return null;
    return { canvas: c, ctx: cctx };
  } catch (_) { return null; }
}

export function initBeltTailBackdrop() {
  if (_tailCanvasAttempted) return _tailCanvas;
  _tailCanvasAttempted = true;
  const tail = tryCreateOffscreen(TAIL_BUFFER_W, TAIL_BUFFER_H);
  if (tail) { bakeBeltTailTexture(tail.ctx, TAIL_BUFFER_W, TAIL_BUFFER_H); _tailCanvas = tail.canvas; }
  const mist = tryCreateOffscreen(MIST_WISP_W, MIST_WISP_SHEET_H);
  if (mist) { bakeMistWispSheet(mist.ctx); _mistWispCanvas = mist.canvas; }
  const spark = tryCreateOffscreen(SPARK_STAMP_SHEET_W, SPARK_STAMP_SIZE);
  if (spark) { bakeSparkStampSheet(spark.ctx); _sparkStampCanvas = spark.canvas; }
  return _tailCanvas;
}
initBeltTailBackdrop();

// =========================================================================
// PROJEKCJA 2.5D KORYTA RZEKI GWIEZDNEGO PYLU
// =========================================================================
const _vpScratch = { x: 0, y: 0 };
const _flowDirScratch = { dx: 0.819152, dy: -0.573576 };
const _riverPointScratch = {
  x: 0, y: 0, spineX: 0, spineY: 0, perpDist: 0,
  t: 0, u: 0, scale: 1, size: 0, dirX: 0, dirY: 0,
  screenSpeed: 0, parallax: BELT_VP_PARALLAX
};

const FLOW_FALLBACK_DX = 0.819152, FLOW_FALLBACK_DY = -0.573576;
const FLOW_MIN_SLOPE = -1.600335, FLOW_MAX_SLOPE = -0.069927;
let _lastFlowScreenW = 1280, _lastFlowScreenH = 720;
let _lastFlowCamCX = ARENA_4_WORLD_W * 0.5, _lastFlowCamCY = ARENA_4_WORLD_H * 0.5, _lastFlowZoom = 0.122;
const _planetoidFlowDx = new Float32Array([FLOW_FALLBACK_DX, FLOW_FALLBACK_DX, FLOW_FALLBACK_DX]);
const _planetoidFlowDy = new Float32Array([FLOW_FALLBACK_DY, FLOW_FALLBACK_DY, FLOW_FALLBACK_DY]);

export function computeVanishingPoint(screenW, screenH, camX, camY, outPt = _vpScratch, zoom = 1) {
  const safeZoom = (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0) ? zoom : 1;
  const maxShiftX = screenW * 0.045, maxShiftY = screenH * 0.045;
  outPt.x = screenW * BELT_VP_NORM_X + Math.max(-maxShiftX, Math.min(maxShiftX, -(camX - ARENA_4_WORLD_W * 0.5) * BELT_VP_PARALLAX * safeZoom));
  outPt.y = screenH * BELT_VP_NORM_Y + Math.max(-maxShiftY, Math.min(maxShiftY, -(camY - ARENA_4_WORLD_H * 0.5) * BELT_VP_PARALLAX * safeZoom));
  return outPt;
}

export function computeRiverFlowDirection(worldX, worldY, screenW, screenH, camCenterX, camCenterY, zoom, out = _flowDirScratch) {
  const sw = (typeof screenW === 'number' && Number.isFinite(screenW) && screenW > 0) ? screenW : _lastFlowScreenW;
  const sh = (typeof screenH === 'number' && Number.isFinite(screenH) && screenH > 0) ? screenH : _lastFlowScreenH;
  const cx = (typeof camCenterX === 'number' && Number.isFinite(camCenterX)) ? camCenterX : _lastFlowCamCX;
  const cy = (typeof camCenterY === 'number' && Number.isFinite(camCenterY)) ? camCenterY : _lastFlowCamCY;
  const z = (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0) ? zoom : _lastFlowZoom;
  computeVanishingPoint(sw, sh, cx, cy, _vpScratch, z);
  const dx = _vpScratch.x - ((worldX - cx) * z + sw * 0.5);
  let dy = _vpScratch.y - ((worldY - cy) * z + sh * 0.5);
  if (dx <= 16) { out.dx = FLOW_FALLBACK_DX; out.dy = FLOW_FALLBACK_DY; return out; }
  const slope = dy / dx;
  if (slope < FLOW_MIN_SLOPE) dy = dx * FLOW_MIN_SLOPE;
  else if (slope > FLOW_MAX_SLOPE) dy = dx * FLOW_MAX_SLOPE;
  const invLen = 1 / (Math.sqrt(dx * dx + dy * dy) || 1);
  out.dx = dx * invLen; out.dy = dy * invLen;
  return out;
}

export function syncPlanetoidRiverFlow(screenW, screenH, camCenterX, camCenterY, zoom) {
  _lastFlowScreenW = (typeof screenW === 'number' && Number.isFinite(screenW) && screenW > 0) ? screenW : 1280;
  _lastFlowScreenH = (typeof screenH === 'number' && Number.isFinite(screenH) && screenH > 0) ? screenH : 720;
  _lastFlowCamCX = (typeof camCenterX === 'number' && Number.isFinite(camCenterX)) ? camCenterX : ARENA_4_WORLD_W * 0.5;
  _lastFlowCamCY = (typeof camCenterY === 'number' && Number.isFinite(camCenterY)) ? camCenterY : ARENA_4_WORLD_H * 0.5;
  _lastFlowZoom = (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0) ? zoom : 0.122;
  for (let pIdx = 0; pIdx < 3; pIdx++) {
    const ps = planetoidStates[pIdx];
    if (!ps) continue;
    computeRiverFlowDirection(ps.cx, ps.cy, _lastFlowScreenW, _lastFlowScreenH, _lastFlowCamCX, _lastFlowCamCY, _lastFlowZoom, _flowDirScratch);
    _planetoidFlowDx[pIdx] = _flowDirScratch.dx;
    _planetoidFlowDy[pIdx] = _flowDirScratch.dy;
  }
}

function projectBeltPoint3D(t, lane, tSpeed, screenW, screenH, camX, camY, safeZoom, out, withTangent) {
  const u = (1 - t) / (1 + BELT_PERSP_K * t);
  const camRelX = camX - ARENA_4_WORLD_W * 0.5;
  const camRelY = camY - ARENA_4_WORLD_H * 0.5;
  const maxShiftX = screenW * 0.045, maxShiftY = screenH * 0.045;
  const vpX = screenW * BELT_VP_NORM_X + Math.max(-maxShiftX, Math.min(maxShiftX, -camRelX * BELT_VP_PARALLAX * safeZoom));
  const vpY = screenH * BELT_VP_NORM_Y + Math.max(-maxShiftY, Math.min(maxShiftY, -camRelY * BELT_VP_PARALLAX * safeZoom));
  const nearX = screenW * BELT_NEAR_NORM_X, nearY = screenH * BELT_NEAR_NORM_Y;
  const nearHalfW = Math.max(screenW, screenH) * BELT_NEAR_HALF_W_RATIO;
  const origX = nearX + BELT_PERP_X * (lane * nearHalfW);
  const origY = nearY + BELT_PERP_Y * (lane * nearHalfW);
  const curveAmp = screenH * BELT_CURVE_AMP_RATIO;
  const uPi = u * Math.PI, curve = Math.sin(uPi) * curveAmp;
  const parSpan = BELT_ROCK_MAX_PARALLAX - BELT_VP_PARALLAX;
  const extraPar = parSpan * Math.pow(u, BELT_PARALLAX_EXP);
  const extraShiftX = -camRelX * extraPar * safeZoom, extraShiftY = -camRelY * extraPar * safeZoom;
  const denom = 1 + BELT_PERSP_K * t, dudt = (1 + BELT_PERSP_K) / (denom * denom);

  out.x = vpX + (origX - vpX) * u + BELT_PERP_X * curve + extraShiftX;
  out.y = vpY + (origY - vpY) * u + BELT_PERP_Y * curve + extraShiftY;
  out.spineX = vpX + (nearX - vpX) * u + BELT_PERP_X * curve + extraShiftX;
  out.spineY = vpY + (nearY - vpY) * u + BELT_PERP_Y * curve + extraShiftY;
  out.perpDist = Math.abs(lane) * nearHalfW * u;
  out.t = t; out.u = u; out.parallax = BELT_VP_PARALLAX + extraPar;

  if (withTangent) {
    const dCurveDu = Math.cos(uPi) * Math.PI * curveAmp;
    const dExtraParDu = u > 1e-4 ? (parSpan * BELT_PARALLAX_EXP * Math.pow(u, BELT_PARALLAX_EXP - 1)) : 0;
    const tx = -((origX - vpX) + BELT_PERP_X * dCurveDu - camRelX * dExtraParDu * safeZoom);
    const ty = -((origY - vpY) + BELT_PERP_Y * dCurveDu - camRelY * dExtraParDu * safeZoom);
    const tLen = Math.sqrt(tx * tx + ty * ty) || 1;
    out.dirX = tx / tLen; out.dirY = ty / tLen;
    out.screenSpeed = tSpeed * dudt * tLen;
  } else {
    const rx = origX - vpX, ry = origY - vpY;
    out.screenSpeed = tSpeed * dudt * Math.sqrt(rx * rx + ry * ry);
  }
  return out;
}

export function computeBeltRiverScreenPoint(t, lane, tSpeed, screenW, screenH, camX, camY, out = _riverPointScratch, zoom = 1) {
  const safeZoom = (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0) ? zoom : 1;
  projectBeltPoint3D(t, lane, tSpeed, screenW, screenH, camX, camY, safeZoom, out, true);
  out.scale = 0.055 + 0.945 * Math.pow(out.u, 0.92);
  return out;
}

// =========================================================================
// WARSTWY GWIEZDNEGO PYLU: MGLAWICA (18), ZIARNA PYLU (220), ISKIERKI (84)
// =========================================================================
export const STARDUST_MIST_COUNT = 18;
const _mistT = new Float32Array(STARDUST_MIST_COUNT);
const _mistLane = new Float32Array(STARDUST_MIST_COUNT);
const _mistTSpeed = new Float32Array(STARDUST_MIST_COUNT);
const _mistNearW = new Float32Array(STARDUST_MIST_COUNT);
const _mistAlpha = new Float32Array(STARDUST_MIST_COUNT);
const _mistTint = new Uint8Array(STARDUST_MIST_COUNT);

function seedStardustMist() {
  let seed = 314159;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < STARDUST_MIST_COUNT; i++) {
    _mistT[i] = 0.04 + ((i + rand() * 0.7) / STARDUST_MIST_COUNT) * 0.88;
    _mistLane[i] = (rand() - rand()) * 0.34;
    _mistTSpeed[i] = 0.011 + rand() * 0.009;
    _mistNearW[i] = 280 + rand() * 210;
    _mistAlpha[i] = 0.16 + rand() * 0.12;
    const r = rand();
    _mistTint[i] = r < 0.50 ? 0 : (r < 0.82 ? 1 : 2);
  }
}
seedStardustMist();

export const SPACE_DUST_COUNT = 220;
export const SPACE_DUST_PARALLAX = BELT_VP_PARALLAX;
export const SPACE_DUST_MAX_LANE = 0.48;
export const MAX_DUST_STREAK_PX = 0;
const _dustT = new Float32Array(SPACE_DUST_COUNT);
const _dustLane = new Float32Array(SPACE_DUST_COUNT);
const _dustTSpeed = new Float32Array(SPACE_DUST_COUNT);
const _dustSize = new Float32Array(SPACE_DUST_COUNT);
const _dustElong = new Float32Array(SPACE_DUST_COUNT);
const _dustBand = new Uint8Array(SPACE_DUST_COUNT);
const _dustTint = new Uint8Array(SPACE_DUST_COUNT);
const _dustColors = ['#6e85a3', '#8a9bb2', '#8f806b'];
const _dustSX = new Float32Array(SPACE_DUST_COUNT);
const _dustSY = new Float32Array(SPACE_DUST_COUNT);
const _dustDX = new Float32Array(SPACE_DUST_COUNT);
const _dustDY = new Float32Array(SPACE_DUST_COUNT);
const _dustSizeOut = new Float32Array(SPACE_DUST_COUNT);
const _dustBucket = new Int8Array(SPACE_DUST_COUNT);
const _dustScratch = {
  x: 0, y: 0, spineX: 0, spineY: 0, perpDist: 0,
  t: 0, u: 0, scale: 1, dirX: 0, dirY: 0, screenSpeed: 0, parallax: BELT_VP_PARALLAX
};

let _minDustTSpeed = Infinity, _maxDustTSpeed = 0, _minDustSpeed = Infinity, _maxDustSpeed = 0;
function seedSpaceDust() {
  let seed = 420911;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  _minDustTSpeed = Infinity; _maxDustTSpeed = 0;
  for (let i = 0; i < SPACE_DUST_COUNT; i++) {
    const band = i < 72 ? 0 : (i < 144 ? 1 : (i < 194 ? 2 : 3));
    _dustBand[i] = band;
    _dustT[i] = 0.02 + (((i + rand() * 0.85) / SPACE_DUST_COUNT) % 1) * (band === 3 ? 0.72 : 0.94);
    const bell = (rand() + rand() + rand()) / 3 - 0.5;
    _dustLane[i] = bell * 2 * (band === 3 ? 0.44 : SPACE_DUST_MAX_LANE);
    const tSpd = 0.020 + rand() * 0.015;
    _dustTSpeed[i] = tSpd;
    if (tSpd < _minDustTSpeed) _minDustTSpeed = tSpd;
    if (tSpd > _maxDustTSpeed) _maxDustTSpeed = tSpd;
    _dustSize[i] = 1.05 + rand() * 2.15;
    _dustElong[i] = 1.4 + rand() * 1.8;
    const r = rand();
    _dustTint[i] = r < 0.48 ? 0 : (r < 0.80 ? 1 : 2);
  }
  _minDustSpeed = Infinity; _maxDustSpeed = 0;
  const cx = ARENA_4_WORLD_W * 0.5, cy = ARENA_4_WORLD_H * 0.5;
  for (let i = 0; i < SPACE_DUST_COUNT; i++) {
    projectBeltPoint3D(0.05, _dustLane[i], _dustTSpeed[i], 1280, 720, cx, cy, 1, _dustScratch, false);
    if (_dustScratch.screenSpeed > _maxDustSpeed) _maxDustSpeed = _dustScratch.screenSpeed;
    projectBeltPoint3D(0.90, _dustLane[i], _dustTSpeed[i], 1280, 720, cx, cy, 1, _dustScratch, false);
    if (_dustScratch.screenSpeed < _minDustSpeed) _minDustSpeed = _dustScratch.screenSpeed;
  }
}
seedSpaceDust();

export function computeSpaceDustScreenPos(idx, screenW, screenH, outPos = _dustScratch, camX = ARENA_4_WORLD_W * 0.5, camY = ARENA_4_WORLD_H * 0.5, zoom = 1) {
  const safeZoom = (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0) ? zoom : 1;
  projectBeltPoint3D(_dustT[idx], _dustLane[idx], _dustTSpeed[idx], screenW, screenH, camX, camY, safeZoom, outPos, true);
  outPos.scale = 0.055 + 0.945 * Math.pow(outPos.u, 0.92);
  return outPos;
}

export const STARDUST_SPARK_COUNT = 84;
const _sparkT = new Float32Array(STARDUST_SPARK_COUNT);
const _sparkLane = new Float32Array(STARDUST_SPARK_COUNT);
const _sparkTSpeed = new Float32Array(STARDUST_SPARK_COUNT);
const _sparkNearSize = new Float32Array(STARDUST_SPARK_COUNT);
const _sparkTwinkleFreq = new Float32Array(STARDUST_SPARK_COUNT);
const _sparkTwinklePhase = new Float32Array(STARDUST_SPARK_COUNT);
const _sparkTint = new Uint8Array(STARDUST_SPARK_COUNT);

function seedStardustSparks() {
  let seed = 918273;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < STARDUST_SPARK_COUNT; i++) {
    _sparkT[i] = ((i + rand() * 0.85) / STARDUST_SPARK_COUNT) * 0.94 + 0.02;
    _sparkLane[i] = ((rand() + rand()) * 0.5 - 0.5) * 0.72;
    _sparkTSpeed[i] = 0.036 + rand() * 0.028;
    _sparkNearSize[i] = 5.5 + rand() * 5.0;
    _sparkTwinkleFreq[i] = 1.6 + rand() * 2.4;
    _sparkTwinklePhase[i] = rand() * Math.PI * 2;
    const r = rand();
    _sparkTint[i] = r < 0.50 ? 0 : (r < 0.80 ? 1 : 2);
  }
}
seedStardustSparks();

export function computeStardustSparkScreenState(idx, screenW, screenH, camX, camY, out = _riverPointScratch, zoom = 1) {
  const safeZoom = (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0) ? zoom : 1;
  projectBeltPoint3D(_sparkT[idx], _sparkLane[idx], _sparkTSpeed[idx], screenW, screenH, camX, camY, safeZoom, out, true);
  out.scale = 0.06 + 0.94 * Math.pow(out.u, 0.92);
  out.size = Math.max(2.0, _sparkNearSize[idx] * out.scale);
  return out;
}

// =========================================================================
// OGONY 3 PLANETOID (132 SLOTY) + PYL Z OBROTU KATOWEGO (48 SLOTOW)
// =========================================================================
const WAKES_PER_PLANETOID = 44;
export const PLANETOID_WAKE_COUNT = WAKES_PER_PLANETOID * 3;
const _wakeX = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeY = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeVx = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeVy = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeLife = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeMaxLife = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeSize = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeLen = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeRot = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeSpin = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeKind = new Uint8Array(PLANETOID_WAKE_COUNT);
const _wakePlanetoidIdx = new Uint8Array(PLANETOID_WAKE_COUNT);
const _wakeColors = ['#6b7c93', '#5a687d', '#78716c'];
const _wakePebbleColors = ['#4a5668', '#3f4a5c', '#57534e'];
let _wakesInitialized = false;

const SPIN_DEBRIS_COUNT = 48;
const _spinDebX = new Float32Array(SPIN_DEBRIS_COUNT);
const _spinDebY = new Float32Array(SPIN_DEBRIS_COUNT);
const _spinDebVx = new Float32Array(SPIN_DEBRIS_COUNT);
const _spinDebVy = new Float32Array(SPIN_DEBRIS_COUNT);
const _spinDebLife = new Float32Array(SPIN_DEBRIS_COUNT);
const _spinDebMaxLife = new Float32Array(SPIN_DEBRIS_COUNT);
const _spinDebSize = new Float32Array(SPIN_DEBRIS_COUNT);
const _spinDebPIdx = new Uint8Array(SPIN_DEBRIS_COUNT);
let _spinDebCursor = 0;
let _lastStepTime = -1;

function respawnWakeSlot(slot, pIdx, staggerLife) {
  const ps = planetoidStates[pIdx];
  _wakePlanetoidIdx[slot] = pIdx;
  if (!ps || !Array.isArray(ps.platforms) || ps.platforms.length === 0) { _wakeLife[slot] = 0; return; }
  const flowDx = _planetoidFlowDx[pIdx], flowDy = _planetoidFlowDy[pIdx];
  const perpDx = -flowDy, perpDy = flowDx;
  const plats = ps.platforms;
  let pickX = ps.cx + flowDx * ps.radius * 0.78, pickY = ps.cy + flowDy * ps.radius * 0.78, found = false;
  const startPlat = (slot + ((nextBgRand() * plats.length) | 0)) % plats.length;
  for (let pass = 0; pass < 2 && !found; pass++) {
    const dotThresh = pass === 0 ? (ps.radius * 0.56) : (ps.radius * 0.14);
    for (let attempt = 0; attempt < plats.length && !found; attempt++) {
      const plat = plats[(startPlat + attempt) % plats.length];
      if (!plat || !plat.isClosedPolygon || !Array.isArray(plat.polygon)) continue;
      const poly = plat.polygon, n = poly.length, startV = (nextBgRand() * n) | 0;
      for (let k = 0; k < n; k++) {
        const v = poly[(startV + k) % n];
        if ((v.x - ps.cx) * flowDx + (v.y - ps.cy) * flowDy > dotThresh) {
          const nv = poly[(startV + k + 1) % n], f = nextBgRand();
          pickX = v.x + (nv.x - v.x) * f; pickY = v.y + (nv.y - v.y) * f;
          found = true; break;
        }
      }
    }
  }
  const speed = 88 + nextBgRand() * 52, maxLife = 1.50 + nextBgRand() * 0.70;
  const initAge = staggerLife ? (nextBgRand() * maxLife) : 0;
  const rx = pickX - ps.cx, ry = pickY - ps.cy;
  const conePullSpeed = (-(rx * perpDx + ry * perpDy) * 0.34) / maxLife;
  const jitterPerp = (nextBgRand() - 0.5) * 10;
  _wakeVx[slot] = flowDx * speed + perpDx * (conePullSpeed + jitterPerp) - ps.angularVelocity * ry * 0.08;
  _wakeVy[slot] = flowDy * speed + perpDy * (conePullSpeed + jitterPerp) + ps.angularVelocity * rx * 0.08;
  _wakeX[slot] = pickX + _wakeVx[slot] * initAge; _wakeY[slot] = pickY + _wakeVy[slot] * initAge;
  _wakeMaxLife[slot] = maxLife; _wakeLife[slot] = maxLife - initAge;
  const rKind = nextBgRand();
  const kind = rKind < 0.36 ? 0 : (rKind < 0.70 ? 1 : 2);
  _wakeKind[slot] = kind;
  _wakeSize[slot] = kind === 1 ? (2.2 + nextBgRand() * 2.4) : (kind === 2 ? (1.6 + nextBgRand() * 1.4) : (0.95 + nextBgRand() * 0.85));
  _wakeLen[slot] = 10 + nextBgRand() * 14;
  _wakeRot[slot] = nextBgRand() * Math.PI * 2;
  _wakeSpin[slot] = (nextBgRand() - 0.5) * 1.8;
}

function emitSpinDebrisFromPlanetoid(ps, pIdx) {
  const plats = ps.platforms;
  if (!Array.isArray(plats) || plats.length === 0) return;
  const pPick = plats[(nextBgRand() * plats.length) | 0];
  if (!pPick || !pPick.isClosedPolygon || !Array.isArray(pPick.polygon) || pPick.polygon.length < 3) return;
  const v = pPick.polygon[(nextBgRand() * pPick.polygon.length) | 0];
  const slot = _spinDebCursor; _spinDebCursor = (_spinDebCursor + 1) % SPIN_DEBRIS_COUNT;
  const rx = v.x - ps.cx, ry = v.y - ps.cy, rLen = Math.sqrt(rx * rx + ry * ry) || 1;
  const outSpd = 12 + nextBgRand() * 24;
  _spinDebX[slot] = v.x; _spinDebY[slot] = v.y;
  _spinDebVx[slot] = -ps.angularVelocity * ry * 0.30 + (rx / rLen) * outSpd + _planetoidFlowDx[pIdx] * 72;
  _spinDebVy[slot] = ps.angularVelocity * rx * 0.30 + (ry / rLen) * outSpd + _planetoidFlowDy[pIdx] * 72;
  _spinDebMaxLife[slot] = 0.70 + nextBgRand() * 0.65;
  _spinDebLife[slot] = _spinDebMaxLife[slot];
  _spinDebSize[slot] = 1.7 + nextBgRand() * 2.1;
  _spinDebPIdx[slot] = pIdx;
}

export function resetBeltBackground() {
  _bgSeed = 0x73b91a4d; _wakesInitialized = false; _lastStepTime = -1; _spinDebCursor = 0;
  for (let i = 0; i < SPIN_DEBRIS_COUNT; i++) _spinDebLife[i] = 0;
  seedStardustMist(); seedSpaceDust(); seedStardustSparks(); initBeltTailBackdrop();
}

export function stepBeltBackground(nowTime) {
  if (!_wakesInitialized) {
    _wakesInitialized = true;
    for (let pIdx = 0; pIdx < 3; pIdx++) {
      for (let k = 0; k < WAKES_PER_PLANETOID; k++) respawnWakeSlot(pIdx * WAKES_PER_PLANETOID + k, pIdx, true);
    }
  }
  let dt = 1 / 60;
  if (_lastStepTime >= 0) {
    const raw = nowTime - _lastStepTime;
    if (raw > 0 && raw < 0.20) dt = raw; else if (raw === 0) dt = 0;
  }
  _lastStepTime = nowTime;
  if (dt <= 0) return;

  for (let i = 0; i < STARDUST_MIST_COUNT; i++) {
    let t = _mistT[i] + _mistTSpeed[i] * dt;
    if (t >= 0.96) t -= 0.92;
    _mistT[i] = t;
  }
  for (let i = 0; i < SPACE_DUST_COUNT; i++) {
    const maxT = _dustBand[i] === 3 ? 0.74 : 0.97;
    let t = _dustT[i] + _dustTSpeed[i] * dt;
    if (t >= maxT) t -= (maxT - 0.01);
    _dustT[i] = t;
  }
  for (let i = 0; i < STARDUST_SPARK_COUNT; i++) {
    let t = _sparkT[i] + _sparkTSpeed[i] * dt;
    if (t >= 0.97) t -= 0.95;
    _sparkT[i] = t;
  }

  const wakeSteer = Math.min(1, dt * 3.0);
  for (let i = 0; i < PLANETOID_WAKE_COUNT; i++) {
    _wakeLife[i] -= dt;
    if (_wakeLife[i] <= 0) { respawnWakeSlot(i, (i / WAKES_PER_PLANETOID) | 0, false); continue; }
    const pIdx = _wakePlanetoidIdx[i], vx = _wakeVx[i], vy = _wakeVy[i];
    const spd = Math.sqrt(vx * vx + vy * vy) || 1;
    const nvx = vx + (_planetoidFlowDx[pIdx] * spd - vx) * wakeSteer;
    const nvy = vy + (_planetoidFlowDy[pIdx] * spd - vy) * wakeSteer;
    _wakeVx[i] = nvx; _wakeVy[i] = nvy;
    _wakeX[i] += nvx * dt; _wakeY[i] += nvy * dt; _wakeRot[i] += _wakeSpin[i] * dt;
  }

  for (let pIdx = 0; pIdx < planetoidStates.length; pIdx++) {
    const ps = planetoidStates[pIdx];
    const accelMag = Math.abs(ps.angularAccelCurrent || 0), omegaMag = Math.abs(ps.angularVelocity || 0);
    if ((accelMag > 0.08 || omegaMag > 0.12) && nextBgRand() < Math.min(0.85, accelMag * 1.15 + omegaMag * 0.55)) {
      emitSpinDebrisFromPlanetoid(ps, pIdx);
    }
  }
  for (let i = 0; i < SPIN_DEBRIS_COUNT; i++) {
    if (_spinDebLife[i] <= 0) continue;
    const pIdx = _spinDebPIdx[i];
    _spinDebLife[i] -= dt;
    _spinDebX[i] += _spinDebVx[i] * dt; _spinDebY[i] += _spinDebVy[i] * dt;
    _spinDebVx[i] += _planetoidFlowDx[pIdx] * 14 * dt; _spinDebVy[i] += _planetoidFlowDy[pIdx] * 14 * dt;
  }
}

export function drawScreenSpaceCosmos(ctx, screenW, screenH, fillW, fillH, camX, camY, nowTime, zoom = 1) {
  const safeZoom = (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0) ? zoom : 1;
  ctx.fillStyle = '#050912';
  ctx.fillRect(0, 0, fillW, fillH);

  const backdropImg = getSpaceBackdropImage();
  if (backdropImg && typeof ctx.drawImage === 'function') {
    const padX = Math.max(screenW, fillW) * 0.04, padY = Math.max(screenH, fillH) * 0.04;
    const shiftX = Math.max(-padX, Math.min(padX, -(camX - ARENA_4_WORLD_W * 0.5) * 0.02 * safeZoom));
    const shiftY = Math.max(-padY, Math.min(padY, -(camY - ARENA_4_WORLD_H * 0.5) * 0.02 * safeZoom));
    ctx.drawImage(backdropImg, -padX + shiftX, -padY + shiftY, Math.max(screenW, fillW) + padX * 2, Math.max(screenH, fillH) + padY * 2);
  }

  const canBatchRect = typeof ctx.beginPath === 'function' && typeof ctx.rect === 'function' && typeof ctx.fill === 'function';
  for (let tint = 0; tint < 3; tint++) {
    ctx.fillStyle = tint === 0 ? '#e2e8f0' : (tint === 1 ? '#7dd3fc' : '#fcd34d');
    if (canBatchRect) {
      for (let layer = 0; layer < 3; layer++) {
        const baseAlpha = layer === 0 ? 0.34 : (layer === 1 ? 0.56 : 0.80);
        ctx.globalAlpha = baseAlpha * (1 + Math.sin(nowTime * (0.55 + layer * 0.19) + tint * 1.7) * 0.05);
        ctx.beginPath();
        let any = false;
        for (let i = layer; i < STAR_COUNT; i += 3) {
          if (_starsTint[i] !== tint) continue;
          computeStarScreenPosition(i, screenW, screenH, camX, camY, nowTime, _starScratch, safeZoom);
          if (_starScratch.x < -4 || _starScratch.x > screenW + 4 || _starScratch.y < -4 || _starScratch.y > screenH + 4) continue;
          ctx.rect(_starScratch.x, _starScratch.y, _starsSize[i], _starsSize[i]);
          any = true;
        }
        if (any) ctx.fill();
      }
    } else {
      for (let i = 0; i < STAR_COUNT; i++) {
        if (_starsTint[i] !== tint) continue;
        computeStarScreenPosition(i, screenW, screenH, camX, camY, nowTime, _starScratch, safeZoom);
        if (_starScratch.x < -4 || _starScratch.x > screenW + 4 || _starScratch.y < -4 || _starScratch.y > screenH + 4) continue;
        ctx.globalAlpha = _starsAlpha[i] * (1 + Math.sin(nowTime * _starsTwinkleFreq[i] + _starsTwinklePhase[i]) * 0.06);
        ctx.fillRect(_starScratch.x, _starScratch.y, _starsSize[i], _starsSize[i]);
      }
    }
  }
  ctx.globalAlpha = 1;
}

const _tailRectScratch = { x: 0, y: 0, w: 1280, h: 720, vpX: 0, vpY: 0, scaleX: 1, scaleY: 1 };
export function computeTailBackdropRect(screenW, screenH, camX, camY, zoom = 1, out = _tailRectScratch) {
  const safeZoom = (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0) ? zoom : 1;
  const camRelX = camX - ARENA_4_WORLD_W * 0.5, camRelY = camY - ARENA_4_WORLD_H * 0.5;
  const maxShiftX = screenW * 0.045, maxShiftY = screenH * 0.045;
  const vpX = screenW * BELT_VP_NORM_X + Math.max(-maxShiftX, Math.min(maxShiftX, -camRelX * BELT_VP_PARALLAX * safeZoom));
  const vpY = screenH * BELT_VP_NORM_Y + Math.max(-maxShiftY, Math.min(maxShiftY, -camRelY * BELT_VP_PARALLAX * safeZoom));
  const parSpan = (BELT_ROCK_MAX_PARALLAX - BELT_VP_PARALLAX) * 0.78;
  const baseSpanX = (BELT_NEAR_NORM_X - BELT_VP_NORM_X) * screenW, baseSpanY = (BELT_NEAR_NORM_Y - BELT_VP_NORM_Y) * screenH;
  let scaleX = baseSpanX !== 0 ? (screenW * BELT_NEAR_NORM_X - camRelX * parSpan * safeZoom - vpX) / baseSpanX : 1;
  let scaleY = baseSpanY !== 0 ? (screenH * BELT_NEAR_NORM_Y - camRelY * parSpan * safeZoom - vpY) / baseSpanY : 1;
  scaleX = scaleX < 0.65 ? 0.65 : (scaleX > 1.65 ? 1.65 : scaleX);
  scaleY = scaleY < 0.65 ? 0.65 : (scaleY > 1.65 ? 1.65 : scaleY);
  out.w = screenW * scaleX; out.h = screenH * scaleY;
  out.x = vpX - BELT_VP_NORM_X * out.w; out.y = vpY - BELT_VP_NORM_Y * out.h;
  out.vpX = vpX; out.vpY = vpY; out.scaleX = scaleX; out.scaleY = scaleY;
  return out;
}

export function drawBeltTailBackdrop(ctx, screenW, screenH, camX, camY, zoom = 1) {
  if (!_tailCanvas || typeof ctx.drawImage !== 'function') return;
  const hasBackdrop = !!getSpaceBackdropImage();
  const rect = computeTailBackdropRect(screenW, screenH, camX, camY, zoom, _tailRectScratch);
  if (hasBackdrop) ctx.globalAlpha = 0.42;
  ctx.drawImage(_tailCanvas, rect.x, rect.y, rect.w, rect.h);
  if (hasBackdrop) ctx.globalAlpha = 1;
}

export function drawBeltDustRibbons(ctx, screenW = 1280, screenH = 720, camX = 0, camY = 0, zoom = 1) {
  drawBeltTailBackdrop(ctx, screenW, screenH, camX, camY, zoom);
}

/**
 * Rzeka samego gwiezdnego pylu (ZERO kamieni, ZERO gradientow, ZERO shadowBlur):
 * - Warstwa 1B: plynace pasma mgielki z pre-baked 192x192
 * - Warstwa 3: szybkie mikro-iskierki z pre-baked 96x32
 */
export function drawDepthBeltRiver(ctx, screenW, screenH, camX, camY, zoom = 1, nowTime = 0) {
  const safeZoom = (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0) ? zoom : 1;
  const canDrawImage = typeof ctx.drawImage === 'function';
  const canRotate = typeof ctx.save === 'function' && typeof ctx.restore === 'function' &&
    typeof ctx.translate === 'function' && typeof ctx.rotate === 'function';

  if (_mistWispCanvas && canDrawImage && canRotate) {
    for (let i = 0; i < STARDUST_MIST_COUNT; i++) {
      const t = _mistT[i];
      projectBeltPoint3D(t, _mistLane[i], _mistTSpeed[i], screenW, screenH, camX, camY, safeZoom, _riverPointScratch, true);
      const sx = _riverPointScratch.x, sy = _riverPointScratch.y;
      const w = _mistNearW[i] * (0.14 + 0.86 * Math.pow(_riverPointScratch.u, 0.90)), h = w * 0.34;
      if (sx < -w || sx > screenW + w || sy < -w || sy > screenH + w) continue;
      const alpha = _mistAlpha[i] * (t < 0.10 ? (t / 0.10) : 1) * (t > 0.80 ? ((1 - t) / 0.20) : 1);
      if (alpha <= 0.01) continue;
      ctx.globalAlpha = alpha;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(Math.atan2(_riverPointScratch.dirY, _riverPointScratch.dirX));
      ctx.drawImage(_mistWispCanvas, 0, _mistTint[i] * MIST_WISP_H, MIST_WISP_W, MIST_WISP_H, -w * 0.5, -h * 0.5, w, h);
      ctx.restore();
    }
  }

  const useStamp = !!(_sparkStampCanvas && canDrawImage);
  const tNow = Number.isFinite(nowTime) ? nowTime : 0;
  for (let i = 0; i < STARDUST_SPARK_COUNT; i++) {
    const t = _sparkT[i];
    computeStardustSparkScreenState(i, screenW, screenH, camX, camY, _riverPointScratch, safeZoom);
    const sx = _riverPointScratch.x, sy = _riverPointScratch.y, sz = _riverPointScratch.size;
    if (sx < -sz || sx > screenW + sz || sy < -sz || sy > screenH + sz) continue;
    const twinkle = 0.62 + 0.38 * Math.sin(tNow * _sparkTwinkleFreq[i] + _sparkTwinklePhase[i]);
    const alpha = (0.14 + 0.24 * _riverPointScratch.scale) * (t < 0.08 ? (t / 0.08) : 1) * (t > 0.82 ? ((1 - t) / 0.18) : 1) * twinkle;
    if (alpha <= 0.02) continue;
    ctx.globalAlpha = alpha;
    if (useStamp) {
      ctx.drawImage(_sparkStampCanvas, _sparkTint[i] * SPARK_STAMP_SIZE, 0, SPARK_STAMP_SIZE, SPARK_STAMP_SIZE, sx - sz * 0.5, sy - sz * 0.5, sz, sz);
    } else {
      const tiny = Math.max(1.2, sz * 0.28);
      ctx.fillStyle = _dustColors[_sparkTint[i]];
      ctx.fillRect(sx - tiny * 0.5, sy - tiny * 0.5, tiny, tiny);
    }
  }
  ctx.globalAlpha = 1;
}

const _dustBucketAlphas = [0.09, 0.16, 0.25];
export function drawSpaceDustRange(ctx, startIdx, endIdx, screenW, screenH, camX = ARENA_4_WORLD_W * 0.5, camY = ARENA_4_WORLD_H * 0.5, zoom = 1, nowTime = 0) {
  if (endIdx <= startIdx) return;
  const safeZoom = (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0) ? zoom : 1;
  const tNow = Number.isFinite(nowTime) ? nowTime : 0;
  const canBatchPoly = typeof ctx.beginPath === 'function' && typeof ctx.moveTo === 'function' &&
    typeof ctx.lineTo === 'function' && typeof ctx.closePath === 'function' && typeof ctx.fill === 'function';

  for (let i = startIdx; i < endIdx; i++) {
    const t = _dustT[i];
    if (t <= 0.008 || t >= 0.985) { _dustBucket[i] = -1; continue; }
    projectBeltPoint3D(t, _dustLane[i], _dustTSpeed[i], screenW, screenH, camX, camY, safeZoom, _dustScratch, true);
    const sx = _dustScratch.x, sy = _dustScratch.y;
    if (sx < -8 || sx > screenW + 8 || sy < -8 || sy > screenH + 8) { _dustBucket[i] = -1; continue; }
    const scale = 0.055 + 0.945 * Math.pow(_dustScratch.u, 0.92);
    const fade = (t < 0.09 ? (t / 0.09) : 1) * (t > 0.80 ? ((1 - t) / 0.20) : 1);
    _dustBucket[i] = (t < 0.09 || t >= 0.62) ? 0 : (t >= 0.28 ? 1 : 2);
    _dustSX[i] = sx; _dustSY[i] = sy; _dustDX[i] = _dustScratch.dirX; _dustDY[i] = _dustScratch.dirY;
    const rawSz = _dustSize[i] * (0.34 + 0.66 * scale) * (0.65 + 0.35 * fade);
    _dustSizeOut[i] = rawSz < 0.9 ? 0.9 : (rawSz > 3.5 ? 3.5 : rawSz);
  }

  const canBatchRect = typeof ctx.beginPath === 'function' && typeof ctx.rect === 'function' && typeof ctx.fill === 'function';
  for (let bucket = 0; bucket < 3; bucket++) {
    ctx.globalAlpha = _dustBucketAlphas[bucket] * (0.88 + 0.12 * Math.sin(tNow * (0.9 + bucket * 0.35) + bucket * 1.4));
    for (let tint = 0; tint < 3; tint++) {
      ctx.fillStyle = _dustColors[tint];
      if (canBatchPoly && bucket >= 1) {
        ctx.beginPath();
        let any = false;
        for (let i = startIdx; i < endIdx; i++) {
          if (_dustBucket[i] !== bucket || _dustTint[i] !== tint) continue;
          const sx = _dustSX[i], sy = _dustSY[i], dx = _dustDX[i], dy = _dustDY[i];
          const hw = _dustSizeOut[i] * 0.42, hl = hw * _dustElong[i];
          const px = -dy * hw, py = dx * hw, lx = dx * hl, ly = dy * hl;
          ctx.moveTo(sx + lx, sy + ly); ctx.lineTo(sx + px, sy + py);
          ctx.lineTo(sx - lx, sy - ly); ctx.lineTo(sx - px, sy - py);
          ctx.closePath();
          any = true;
        }
        if (any) ctx.fill();
      } else if (canBatchRect) {
        ctx.beginPath();
        let any = false;
        for (let i = startIdx; i < endIdx; i++) {
          if (_dustBucket[i] !== bucket || _dustTint[i] !== tint) continue;
          const sz = _dustSizeOut[i] > 1.8 ? 1.8 : _dustSizeOut[i];
          ctx.rect(_dustSX[i] - sz * 0.5, _dustSY[i] - sz * 0.5, sz, sz);
          any = true;
        }
        if (any) ctx.fill();
      } else {
        for (let i = startIdx; i < endIdx; i++) {
          if (_dustBucket[i] !== bucket || _dustTint[i] !== tint) continue;
          const sz = _dustSizeOut[i] > 1.8 ? 1.8 : _dustSizeOut[i];
          ctx.fillRect(_dustSX[i] - sz * 0.5, _dustSY[i] - sz * 0.5, sz, sz);
        }
      }
    }
  }
  ctx.globalAlpha = 1;
}

export function drawBackgroundSpaceDust(ctx, screenW, screenH, camX = ARENA_4_WORLD_W * 0.5, camY = ARENA_4_WORLD_H * 0.5, zoom = 1, nowTime = 0) {
  drawSpaceDustRange(ctx, 0, SPACE_DUST_COUNT, screenW, screenH, camX, camY, zoom, nowTime);
}
export function drawForegroundSpaceDust() {}

export function drawPlanetoidFlightWakes(ctx) {
  for (let tier = 0; tier < 2; tier++) {
    const isHigh = tier === 1;
    ctx.globalAlpha = isHigh ? 0.15 : 0.07;
    ctx.lineWidth = isHigh ? 1.45 : 1.0;
    for (let pIdx = 0; pIdx < 3; pIdx++) {
      const fdx = _planetoidFlowDx[pIdx], fdy = _planetoidFlowDy[pIdx], base = pIdx * WAKES_PER_PLANETOID;
      ctx.strokeStyle = _wakeColors[pIdx]; ctx.beginPath();
      let any = false;
      for (let k = 0; k < WAKES_PER_PLANETOID; k++) {
        const i = base + k, life = _wakeLife[i];
        if (life <= 0 || _wakeKind[i] !== 0) continue;
        const frac = life / (_wakeMaxLife[i] || 1);
        const env = (frac > 0.78 ? ((1 - frac) / 0.22) : 1) * (frac < 0.78 ? (frac / 0.78) * (frac / 0.78) : 1);
        if ((env >= 0.42) !== isHigh || env <= 0.04) continue;
        const len = _wakeLen[i] * (0.42 + frac * 0.58), x = _wakeX[i], y = _wakeY[i];
        ctx.moveTo(x, y); ctx.lineTo(x - fdx * len, y - fdy * len); any = true;
      }
      if (any) ctx.stroke();
    }
    ctx.globalAlpha = isHigh ? 0.24 : 0.11;
    for (let pIdx = 0; pIdx < 3; pIdx++) {
      const base = pIdx * WAKES_PER_PLANETOID;
      ctx.fillStyle = _wakePebbleColors[pIdx]; ctx.beginPath();
      let any = false;
      for (let k = 0; k < WAKES_PER_PLANETOID; k++) {
        const i = base + k, life = _wakeLife[i];
        if (life <= 0 || _wakeKind[i] !== 1) continue;
        const frac = life / (_wakeMaxLife[i] || 1);
        const env = (frac > 0.78 ? ((1 - frac) / 0.22) : 1) * (frac < 0.78 ? (frac / 0.78) * (frac / 0.78) : 1);
        if ((env >= 0.42) !== isHigh || env <= 0.04) continue;
        const r = _wakeSize[i] * (0.55 + frac * 0.45), c = Math.cos(_wakeRot[i]) * r, sn = Math.sin(_wakeRot[i]) * r;
        const x = _wakeX[i], y = _wakeY[i];
        ctx.moveTo(x + c, y + sn); ctx.lineTo(x - sn * 0.85, y + c * 0.85);
        ctx.lineTo(x - c * 0.92, y - sn * 0.72); ctx.lineTo(x + sn * 0.70, y - c * 0.90);
        ctx.closePath(); any = true;
      }
      if (any) ctx.fill();
    }
    ctx.globalAlpha = isHigh ? 0.20 : 0.09;
    for (let pIdx = 0; pIdx < 3; pIdx++) {
      const base = pIdx * WAKES_PER_PLANETOID;
      ctx.fillStyle = _wakeColors[pIdx];
      for (let k = 0; k < WAKES_PER_PLANETOID; k++) {
        const i = base + k, life = _wakeLife[i];
        if (life <= 0 || _wakeKind[i] !== 2) continue;
        const frac = life / (_wakeMaxLife[i] || 1);
        const env = (frac > 0.78 ? ((1 - frac) / 0.22) : 1) * (frac < 0.78 ? (frac / 0.78) * (frac / 0.78) : 1);
        if ((env >= 0.42) !== isHigh || env <= 0.04) continue;
        const sz = _wakeSize[i] * (0.6 + frac * 0.4);
        ctx.fillRect(_wakeX[i] - sz * 0.5, _wakeY[i] - sz * 0.5, sz, sz);
      }
    }
  }
  ctx.globalAlpha = 1;
}

export function drawSpinDebris(ctx) {
  for (let tier = 0; tier < 2; tier++) {
    const isHigh = tier === 1;
    ctx.globalAlpha = isHigh ? 0.24 : 0.10;
    for (let pIdx = 0; pIdx < 3; pIdx++) {
      ctx.fillStyle = _wakeColors[pIdx];
      for (let i = 0; i < SPIN_DEBRIS_COUNT; i++) {
        const life = _spinDebLife[i];
        if (life <= 0 || _spinDebPIdx[i] !== pIdx) continue;
        if ((life / (_spinDebMaxLife[i] || 1) >= 0.45) !== isHigh) continue;
        const sz = _spinDebSize[i];
        ctx.fillRect(_spinDebX[i] - sz * 0.5, _spinDebY[i] - sz * 0.5, sz, sz);
      }
    }
  }
  ctx.globalAlpha = 1;
}

export function getSpaceDustMinSpeed() { return _minDustSpeed; }
export function getSpaceDustMaxSpeed() { return _maxDustSpeed; }

export function getBeltBackgroundStats() {
  return {
    riverMode: 'stardust',
    riverRockCount: 0,
    streamDx: BELT_STREAM_DX,
    streamDy: BELT_STREAM_DY,
    vpNormX: BELT_VP_NORM_X,
    vpNormY: BELT_VP_NORM_Y,
    vpParallax: BELT_VP_PARALLAX,
    tailBufferW: TAIL_BUFFER_W,
    tailBufferH: TAIL_BUFFER_H,
    hasTailCanvas: _tailCanvas !== null,
    hasMistWispCanvas: _mistWispCanvas !== null,
    hasSparkStampCanvas: _sparkStampCanvas !== null,
    hasSpaceBackdrop: !!getSpaceBackdropImage(),
    hasDebrisRocksSheet: false,
    hardRibbonPolyCount: 0,
    starCount: STAR_COUNT,
    maxStarParallax: _maxStarParallax,
    depthRockCount: 0,
    intermediateBoulderCount: 0,
    stardustMistCount: STARDUST_MIST_COUNT,
    stardustSparkCount: STARDUST_SPARK_COUNT,
    nearHalfWRatio: BELT_NEAR_HALF_W_RATIO,
    opaqueFacetedRocks: false,
    blueBubbleOutlines: false,
    rockMinParallax: BELT_ROCK_MIN_PARALLAX,
    rockMaxParallax: BELT_ROCK_MAX_PARALLAX,
    spaceDustCount: SPACE_DUST_COUNT,
    dustParallax: SPACE_DUST_PARALLAX,
    dustMinParallax: BELT_VP_PARALLAX,
    dustMaxParallax: BELT_ROCK_MAX_PARALLAX,
    dustPerspective3D: true,
    flatHorizontalDust: false,
    dustStrokeCalls: 0,
    dustForegroundCount: 0,
    tailBakedStaticDots: 0,
    tailSpineAlignedToRocks: true,
    tailSpineAlignedToRiver: true,
    dustMaxLane: SPACE_DUST_MAX_LANE,
    maxDustStreakPx: MAX_DUST_STREAK_PX,
    minDustTSpeed: _minDustTSpeed,
    maxDustTSpeed: _maxDustTSpeed,
    minDustSpeed: _minDustSpeed,
    maxDustSpeed: _maxDustSpeed,
    planetoidWakeCount: PLANETOID_WAKE_COUNT,
    wakesPerPlanetoid: WAKES_PER_PLANETOID
  };
}
