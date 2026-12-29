// =========================================================================
// ARENAS/ARENA4/BELTBACKGROUND.JS - 2.5D PERSPEKTYWICZNY PAS ASTEROIDOW
// Czysty, 100% prealokowany renderer Canvas2D:
// - 0 shadowBlur > 0, 0 gradientow w draw(), 0 ctx.filter, 0 alokacji w draw()
// - Gwiazdy na stalej domenie niezaleznej od camera.zoom i screenShake (par <= 0.02)
// - Miekki ogon pylu zbiezny ku (vpX ~ 0.88W, vpY ~ 0.14H) wypiekany raz do offscreen 512x288
// - Prawdziwa rzeka 2.5D (108 skal w 3 pasmach) ze wspolrzedna glebi t in [0, 1]
// - Pyl kosmiczny calkowicie odpiety od kamery (parallax = 0, 152..258 px/s)
// - Stozkowe ogony 3 planetoid (132 sloty, zasieg ~260..420 px)
// Czysty modul-lisc/galaz DAG. ZERO EMOJIS.
// =========================================================================

import {
  ARENA_4_WORLD_W,
  ARENA_4_WORLD_H,
  ARENA_4_TAIL_DIR_X,
  ARENA_4_TAIL_DIR_Y
} from './layout.js';
import { planetoidStates } from './planetoidPhysics.js';

export const BELT_STREAM_DX = ARENA_4_TAIL_DIR_X; // +0.96 (w prawo)
export const BELT_STREAM_DY = ARENA_4_TAIL_DIR_Y; // -0.28 (w gore)
// Wektor prostopadly do osi pasa (skierowany ku prawemu dolowi)
const BELT_PERP_X = -BELT_STREAM_DY; // +0.28
const BELT_PERP_Y = BELT_STREAM_DX;  // +0.96

// Deterministyczny generator PRNG (0 alokacji)
let _bgSeed = 0x73b91a4d;
function nextBgRand() {
  _bgSeed = (Math.imul(_bgSeed, 1664525) + 1013904223) >>> 0;
  return _bgSeed / 4294967296;
}

// =========================================================================
// STALE PERSPEKTYWY 2.5D I PUNKTU ZBIEGU (PRAWY GORNY ROG)
// =========================================================================
export const BELT_VP_NORM_X = 0.88;
export const BELT_VP_NORM_Y = 0.14;
export const BELT_VP_PARALLAX = 0.022;
const BELT_NEAR_NORM_X = -0.08;
const BELT_NEAR_NORM_Y = 0.96;
const BELT_PERSP_K = 3.0;
const BELT_CURVE_AMP_RATIO = 0.072;
const BELT_NEAR_HALF_W_RATIO = 0.36;
export const BELT_ROCK_MIN_PARALLAX = BELT_VP_PARALLAX; // 0.022 w ogonie
export const BELT_ROCK_MAX_PARALLAX = 0.10;             // max 0.10 z przodu tla

// =========================================================================
// WARSTWA 1: STABILNE GWIAZDY GLEBOKIEGO KOSMOSU (180 GWIAZD)
// Stala domena bazowa niezalezna od camera.zoom, viewW/viewH i screenShake.
// Rozmiar 1.5..2.6 px, paralaks <= 0.02, pulsacja max +-6%.
// =========================================================================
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
const _starsTint = new Uint8Array(STAR_COUNT); // 0=white, 1=cyan, 2=amber

let _maxStarParallax = 0;
(function initStarfield() {
  let seed = 133742;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < STAR_COUNT; i++) {
    const layer = i % 3;
    _starsX[i] = rand() * STAR_DOMAIN_W;
    _starsY[i] = rand() * STAR_DOMAIN_H;
    _starsSize[i] = layer === 0
      ? (1.50 + rand() * 0.30)
      : (layer === 1 ? (1.80 + rand() * 0.35) : (2.15 + rand() * 0.45));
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

/**
 * Stabilne mapowanie pozycji gwiazdy ze stalej domeny (1600x900) na viewport.
 * Calkowicie niezalezne od camera.zoom oraz screenShake.
 */
export function computeStarScreenPosition(idx, screenW, screenH, camX, camY, nowTime, outPos = _starScratch) {
  const par = _starsParallax[idx];
  const drift = _starsDrift[idx];
  let ux = _starsX[idx] - camX * par + BELT_STREAM_DX * drift * nowTime;
  let uy = _starsY[idx] - camY * par + BELT_STREAM_DY * drift * nowTime;
  ux = ((ux % STAR_DOMAIN_W) + STAR_DOMAIN_W) % STAR_DOMAIN_W;
  uy = ((uy % STAR_DOMAIN_H) + STAR_DOMAIN_H) % STAR_DOMAIN_H;
  outPos.x = (ux / STAR_DOMAIN_W) * (screenW + STAR_SCREEN_PAD * 2) - STAR_SCREEN_PAD;
  outPos.y = (uy / STAR_DOMAIN_H) * (screenH + STAR_SCREEN_PAD * 2) - STAR_SCREEN_PAD;
  return outPos;
}

// =========================================================================
// WARSTWA 2: MIEKKA SMUGA / OGON PYLU KOSMICZNEGO (BUFOR OFFSCREEN 512x288)
// Wypiekany RAZ przy inicjalizacji poza petla draw(). ZERO kanciastych prostokatow,
// ZERO gradientow w draw(), bezpieczny fallback dla headless Node/testow.
// =========================================================================
export const TAIL_BUFFER_W = 512;
export const TAIL_BUFFER_H = 288;
let _tailCanvas = null;
let _tailCanvasAttempted = false;

function sampleBeltSpineNormalized(t, out) {
  const u = (1 - t) / (1 + BELT_PERSP_K * t);
  const curve = Math.sin(u * Math.PI) * BELT_CURVE_AMP_RATIO;
  out.x = BELT_VP_NORM_X + (BELT_NEAR_NORM_X - BELT_VP_NORM_X) * u + BELT_PERP_X * curve * 0.56;
  out.y = BELT_VP_NORM_Y + (BELT_NEAR_NORM_Y - BELT_VP_NORM_Y) * u + BELT_PERP_Y * curve;
  out.u = u;
  return out;
}

function bakeBeltTailTexture(bctx, W, H) {
  bctx.clearRect(0, 0, W, H);
  const pt = { x: 0, y: 0, u: 0 };

  // A. Szeroka, miekko zanikajaca poswiata glebokiego pylu od lewego dolu ku punktowi zbiegu
  const outerSteps = 38;
  for (let i = 0; i < outerSteps; i++) {
    const t = 0.03 + (i / (outerSteps - 1)) * 0.94;
    sampleBeltSpineNormalized(t, pt);
    const u = pt.u;
    const cx = pt.x * W;
    const cy = pt.y * H;
    const rad = H * (0.065 + 0.34 * Math.pow(u, 0.88));
    // Miekka tlumiaczka przy granicach tekstury (alpha -> 0 na krawedziach, zero szwow)
    const edgeX = Math.min(1, Math.min(cx, W - cx) / (rad * 0.45 + 18));
    const edgeY = Math.min(1, Math.min(cy, H - cy) / (rad * 0.45 + 14));
    const edgeFade = Math.max(0.18, Math.min(1, Math.min(edgeX, edgeY)));
    const aPeak = (0.022 + (1 - u) * 0.026) * edgeFade;

    const grad = bctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    grad.addColorStop(0.0, `rgba(32, 58, 102, ${aPeak.toFixed(4)})`);
    grad.addColorStop(0.45, `rgba(22, 42, 78, ${(aPeak * 0.52).toFixed(4)})`);
    grad.addColorStop(1.0, 'rgba(10, 20, 42, 0)');
    bctx.fillStyle = grad;
    bctx.beginPath();
    bctx.arc(cx, cy, rad, 0, Math.PI * 2);
    bctx.fill();
  }

  // B. Wewnetrzna, gestsza i subtelnie rozswietlona smuga ogona zwezajaca sie w prawy gorny rog
  const coreSteps = 46;
  for (let i = 0; i < coreSteps; i++) {
    const t = 0.14 + (i / (coreSteps - 1)) * 0.84;
    sampleBeltSpineNormalized(t, pt);
    const u = pt.u;
    const cx = pt.x * W;
    const cy = pt.y * H;
    const rad = H * (0.026 + 0.165 * Math.pow(u, 0.96));
    const tailGlow = Math.sin(Math.min(1, t) * Math.PI);
    const aCore = 0.018 + tailGlow * 0.030;

    const grad = bctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    grad.addColorStop(0.0, `rgba(88, 138, 188, ${aCore.toFixed(4)})`);
    grad.addColorStop(0.40, `rgba(56, 94, 142, ${(aCore * 0.55).toFixed(4)})`);
    grad.addColorStop(1.0, 'rgba(20, 38, 72, 0)');
    bctx.fillStyle = grad;
    bctx.beginPath();
    bctx.arc(cx, cy, rad, 0, Math.PI * 2);
    bctx.fill();

    // Delikatny cieply rdzen kosmicznego pylu w glebi ogona
    if (t > 0.35 && t < 0.96) {
      const warmRad = rad * 0.58;
      const aWarm = 0.012 + tailGlow * 0.018;
      const wGrad = bctx.createRadialGradient(cx, cy, 0, cx, cy, warmRad);
      wGrad.addColorStop(0.0, `rgba(164, 132, 102, ${aWarm.toFixed(4)})`);
      wGrad.addColorStop(0.55, `rgba(116, 96, 84, ${(aWarm * 0.38).toFixed(4)})`);
      wGrad.addColorStop(1.0, 'rgba(60, 50, 56, 0)');
      bctx.fillStyle = wGrad;
      bctx.beginPath();
      bctx.arc(cx, cy, warmRad, 0, Math.PI * 2);
      bctx.fill();
    }
  }

  // C. Subtelna dal punktu zbiegu w prawym gornym rogu
  const vpCx = BELT_VP_NORM_X * W;
  const vpCy = BELT_VP_NORM_Y * H;
  const vpGrad = bctx.createRadialGradient(vpCx, vpCy, 0, vpCx, vpCy, H * 0.16);
  vpGrad.addColorStop(0.0, 'rgba(130, 178, 224, 0.11)');
  vpGrad.addColorStop(0.38, 'rgba(72, 118, 172, 0.055)');
  vpGrad.addColorStop(1.0, 'rgba(15, 30, 60, 0)');
  bctx.fillStyle = vpGrad;
  bctx.beginPath();
  bctx.arc(vpCx, vpCy, H * 0.16, 0, Math.PI * 2);
  bctx.fill();

  // D. Drobny pyl dalekiego ogona wypieczony w teksture (0 kosztu w draw)
  let s = 515253;
  const rand = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 240; i++) {
    const t = 0.16 + Math.pow(rand(), 0.72) * 0.82;
    sampleBeltSpineNormalized(t, pt);
    const u = pt.u;
    const spread = (rand() - rand()) * H * (0.04 + 0.34 * u);
    const px = pt.x * W + BELT_PERP_X * spread;
    const py = pt.y * H + BELT_PERP_Y * spread;
    if (px < 10 || px > W - 10 || py < 10 || py > H - 10) continue;
    const sz = 0.85 + rand() * 1.15;
    const alpha = (0.08 + rand() * 0.16) * (0.45 + 0.55 * (1 - Math.abs(spread) / (H * 0.40 + 1)));
    bctx.fillStyle = (i % 4 === 0)
      ? `rgba(186, 214, 244, ${alpha.toFixed(3)})`
      : (i % 7 === 0 ? `rgba(214, 184, 146, ${(alpha * 0.85).toFixed(3)})` : `rgba(136, 174, 216, ${alpha.toFixed(3)})`);
    bctx.fillRect(px, py, sz, sz);
  }

  // E. Miekki zanik wszystkich 4 krawedzi bufora do alpha = 0 (gwarancja braku ostrych linii ciecia)
  if (typeof bctx.createLinearGradient === 'function') {
    bctx.save();
    bctx.globalCompositeOperation = 'destination-in';
    const edgePadX = Math.round(W * 0.08);
    const edgePadY = Math.round(H * 0.10);

    const gx = bctx.createLinearGradient(0, 0, W, 0);
    gx.addColorStop(0.0, 'rgba(0,0,0,0)');
    gx.addColorStop(edgePadX / W, 'rgba(0,0,0,1)');
    gx.addColorStop(1 - edgePadX / W, 'rgba(0,0,0,1)');
    gx.addColorStop(1.0, 'rgba(0,0,0,0)');
    bctx.fillStyle = gx;
    bctx.fillRect(0, 0, W, H);

    const gy = bctx.createLinearGradient(0, 0, 0, H);
    gy.addColorStop(0.0, 'rgba(0,0,0,0)');
    gy.addColorStop(edgePadY / H, 'rgba(0,0,0,1)');
    gy.addColorStop(1 - edgePadY / H, 'rgba(0,0,0,1)');
    gy.addColorStop(1.0, 'rgba(0,0,0,0)');
    bctx.fillStyle = gy;
    bctx.fillRect(0, 0, W, H);
    bctx.restore();
  }
}

export function initBeltTailBackdrop() {
  if (_tailCanvasAttempted) return _tailCanvas;
  _tailCanvasAttempted = true;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    _tailCanvas = null;
    return null;
  }
  try {
    const offscreen = document.createElement('canvas');
    if (!offscreen || typeof offscreen.getContext !== 'function') {
      _tailCanvas = null;
      return null;
    }
    offscreen.width = TAIL_BUFFER_W;
    offscreen.height = TAIL_BUFFER_H;
    const bctx = offscreen.getContext('2d');
    if (!bctx || typeof bctx.createRadialGradient !== 'function') {
      _tailCanvas = null;
      return null;
    }
    bakeBeltTailTexture(bctx, TAIL_BUFFER_W, TAIL_BUFFER_H);
    _tailCanvas = offscreen;
  } catch (_) {
    _tailCanvas = null;
  }
  return _tailCanvas;
}

// Wypiekamy teksture ogona raz przy starcie modulu (poza petla draw)
initBeltTailBackdrop();

// =========================================================================
// WARSTWA 3: PERSPEKTYWICZNY STRUMIEN SKAL 2.5D (108 OBIEKTOW W 3 PASMACH)
// Kazda skala ma wspolrzedna glebi t in [0, 1] (0 = przod lewy-dol, 1 = ogon
// przy punkcie zbiegu prawy-gora) oraz staly rozrzut katowy laneOffset.
// =========================================================================
export const BELT_DEPTH_ROCK_COUNT = 108;
const BELT_ROCK_MAX_VERTS = 8;
const _rockT = new Float32Array(BELT_DEPTH_ROCK_COUNT);          // [0, 1) glebia 2.5D
const _rockLane = new Float32Array(BELT_DEPTH_ROCK_COUNT);       // [-1, 1] rozrzut katowy
const _rockTSpeed = new Float32Array(BELT_DEPTH_ROCK_COUNT);     // predkosc dt po osi t
const _rockNearR = new Float32Array(BELT_DEPTH_ROCK_COUNT);      // skala na bliskim planie (t=0)
const _rockAngle = new Float32Array(BELT_DEPTH_ROCK_COUNT);
const _rockSpin = new Float32Array(BELT_DEPTH_ROCK_COUNT);
const _rockBand = new Uint8Array(BELT_DEPTH_ROCK_COUNT);         // 0=drobny ogon, 1=sredni, 2=duze sylwetki
const _rockVertCount = new Uint8Array(BELT_DEPTH_ROCK_COUNT);
const _rockUnitX = new Float32Array(BELT_DEPTH_ROCK_COUNT * BELT_ROCK_MAX_VERTS);
const _rockUnitY = new Float32Array(BELT_DEPTH_ROCK_COUNT * BELT_ROCK_MAX_VERTS);

// Paleta perspektywy powietrznej/kosmicznej:
// tier 0 (daleko w ogonie, t -> 1): chlodny przymglony blekit/pyl
// tier 4 (blisko przodu tla, t -> 0): ciemna wyrazista sylwetka skaly
const _rockFills   = ['#334e73', '#253957', '#1a2942', '#121e33', '#0b1322'];
const _rockStrokes = ['#6c96c2', '#4c6f96', '#365173', '#273d59', '#20324a'];
const _rockAlphas  = [0.46, 0.58, 0.72, 0.84, 0.94];

function seedDepthBeltRocks() {
  let seed = 918273;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < BELT_DEPTH_ROCK_COUNT; i++) {
    // 3 pasma glebi: 0 (36 szt. drobne/iskierki), 1 (42 szt. srednie), 2 (30 szt. duze bliskie)
    const band = i < 36 ? 0 : (i < 78 ? 1 : 2);
    const bandStart = band === 0 ? 0 : (band === 1 ? 36 : 78);
    const bandLen = band === 0 ? 36 : (band === 1 ? 42 : 30);
    const localIdx = i - bandStart;

    // Rownomierne stratyfikowanie t w [0, 1) z drobnym jitterem, aby nigdy nie bylo luk
    _rockT[i] = ((localIdx + rand() * 0.85) / bandLen) % 1;
    const laneSpread = band === 0 ? 0.82 : (band === 1 ? 0.96 : 1.06);
    _rockLane[i] = (rand() - rand()) * laneSpread;
    _rockTSpeed[i] = band === 0
      ? (0.022 + rand() * 0.010)
      : (band === 1 ? (0.025 + rand() * 0.010) : (0.027 + rand() * 0.011));
    _rockNearR[i] = band === 0
      ? (15 + rand() * 9)
      : (band === 1 ? (24 + rand() * 12) : (34 + rand() * 14));
    _rockAngle[i] = rand() * Math.PI * 2;
    _rockSpin[i] = (rand() - 0.5) * (band === 2 ? 0.36 : 0.55);
    _rockBand[i] = band;

    const vc = 6 + (i % 3); // 6..8 wierzcholkow
    _rockVertCount[i] = vc;
    const base = i * BELT_ROCK_MAX_VERTS;
    for (let v = 0; v < vc; v++) {
      const a = (v / vc) * Math.PI * 2 + (rand() - 0.5) * 0.28;
      const rad = 0.64 + rand() * 0.38;
      _rockUnitX[base + v] = Math.cos(a) * rad;
      _rockUnitY[base + v] = Math.sin(a) * rad;
    }
  }
}

seedDepthBeltRocks();

const _vpScratch = { x: 0, y: 0 };
const _rockStateScratch = {
  x: 0,
  y: 0,
  spineX: 0,
  spineY: 0,
  perpDist: 0,
  t: 0,
  u: 0,
  radius: 0,
  screenSpeed: 0,
  parallax: 0
};

export function computeVanishingPoint(screenW, screenH, camX, camY, outPt = _vpScratch) {
  const camRelX = camX - ARENA_4_WORLD_W * 0.5;
  const camRelY = camY - ARENA_4_WORLD_H * 0.5;
  const maxShiftX = screenW * 0.045;
  const maxShiftY = screenH * 0.045;
  const shiftX = Math.max(-maxShiftX, Math.min(maxShiftX, -camRelX * BELT_VP_PARALLAX));
  const shiftY = Math.max(-maxShiftY, Math.min(maxShiftY, -camRelY * BELT_VP_PARALLAX));
  outPt.x = screenW * BELT_VP_NORM_X + shiftX;
  outPt.y = screenH * BELT_VP_NORM_Y + shiftY;
  return outPt;
}

/**
 * Rzutuje skale 2.5D o indeksie `idx` (glebia t in [0, 1]) na ekran.
 * Calkowicie niezalezne od camera.zoom i screenShake; minimalny paralaks [0.022..0.10].
 */
export function computeBeltRockScreenState(idx, screenW, screenH, camX, camY, out = _rockStateScratch) {
  const t = _rockT[idx];
  const u = (1 - t) / (1 + BELT_PERSP_K * t);

  const camRelX = camX - ARENA_4_WORLD_W * 0.5;
  const camRelY = camY - ARENA_4_WORLD_H * 0.5;
  const maxShiftX = screenW * 0.045;
  const maxShiftY = screenH * 0.045;
  const vpShiftX = Math.max(-maxShiftX, Math.min(maxShiftX, -camRelX * BELT_VP_PARALLAX));
  const vpShiftY = Math.max(-maxShiftY, Math.min(maxShiftY, -camRelY * BELT_VP_PARALLAX));
  const vpX = screenW * BELT_VP_NORM_X + vpShiftX;
  const vpY = screenH * BELT_VP_NORM_Y + vpShiftY;

  const nearX = screenW * BELT_NEAR_NORM_X;
  const nearY = screenH * BELT_NEAR_NORM_Y;
  const nearHalfW = Math.max(screenW, screenH) * BELT_NEAR_HALF_W_RATIO;
  const lane = _rockLane[idx];

  const origX = nearX + BELT_PERP_X * (lane * nearHalfW);
  const origY = nearY + BELT_PERP_Y * (lane * nearHalfW);

  const curve = Math.sin(u * Math.PI) * (screenH * BELT_CURVE_AMP_RATIO);
  const extraPar = (BELT_ROCK_MAX_PARALLAX - BELT_VP_PARALLAX) * u;
  const extraShiftX = -camRelX * extraPar;
  const extraShiftY = -camRelY * extraPar;

  const spineX = vpX + (nearX - vpX) * u + BELT_PERP_X * curve + extraShiftX;
  const spineY = vpY + (nearY - vpY) * u + BELT_PERP_Y * curve + extraShiftY;
  const sx = vpX + (origX - vpX) * u + BELT_PERP_X * curve + extraShiftX;
  const sy = vpY + (origY - vpY) * u + BELT_PERP_Y * curve + extraShiftY;

  const scaleFactor = 0.055 + 0.945 * Math.pow(u, 0.92);
  const radius = Math.max(1.4, _rockNearR[idx] * scaleFactor);

  const denom = 1 + BELT_PERSP_K * t;
  const dudt = (1 + BELT_PERSP_K) / (denom * denom);
  const rayLen = Math.hypot(origX - vpX, origY - vpY);
  const screenSpeed = _rockTSpeed[idx] * dudt * rayLen;

  out.x = sx;
  out.y = sy;
  out.spineX = spineX;
  out.spineY = spineY;
  out.perpDist = Math.abs(lane) * nearHalfW * u;
  out.t = t;
  out.u = u;
  out.radius = radius;
  out.screenSpeed = screenSpeed;
  out.parallax = BELT_VP_PARALLAX + extraPar;
  return out;
}

// =========================================================================
// WARSTWA 4: PYL KOSMICZNY NIEZALEZNY OD KAMERY (parallax = 0, 152..258 px/s)
// Stala domena zawijania niezalezna od camera.zoom, camera.x/y i screenShake.
// Zawsze plynie jednostajnie w kierunku (+0.96, -0.28).
// =========================================================================
export const SPACE_DUST_COUNT = 56;
export const SPACE_DUST_PARALLAX = 0;
const SPACE_DUST_BG_SPLIT = 42; // 0..41 za planetoidami, 42..55 ultra-subtelne z przodu
const DUST_DOMAIN_W = 1600;
const DUST_DOMAIN_H = 900;
const DUST_SCREEN_PAD = 32;
const _dustX = new Float32Array(SPACE_DUST_COUNT);
const _dustY = new Float32Array(SPACE_DUST_COUNT);
const _dustSpeed = new Float32Array(SPACE_DUST_COUNT);
const _dustLen = new Float32Array(SPACE_DUST_COUNT);
const _dustAlpha = new Float32Array(SPACE_DUST_COUNT);
const _dustWidth = new Float32Array(SPACE_DUST_COUNT);
const _dustTint = new Uint8Array(SPACE_DUST_COUNT);
const _dustColors = ['#cbd5e1', '#7dd3fc', '#d6b892'];

let _minDustSpeed = Infinity;
let _maxDustSpeed = 0;
function seedSpaceDust() {
  _minDustSpeed = Infinity;
  _maxDustSpeed = 0;
  let seed = 420911;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < SPACE_DUST_COUNT; i++) {
    const isFg = i >= SPACE_DUST_BG_SPLIT;
    _dustX[i] = rand() * DUST_DOMAIN_W;
    _dustY[i] = rand() * DUST_DOMAIN_H;
    const spd = isFg ? (202 + rand() * 56) : (152 + rand() * 74); // 152..258 px/s
    _dustSpeed[i] = spd;
    if (spd < _minDustSpeed) _minDustSpeed = spd;
    if (spd > _maxDustSpeed) _maxDustSpeed = spd;
    // Proporcjonalna dlugosc smugi do predkosci (~13..22 px)
    _dustLen[i] = spd * (isFg ? 0.088 : 0.082);
    _dustAlpha[i] = isFg ? (0.09 + rand() * 0.05) : (0.10 + rand() * 0.08); // 0.09..0.18
    _dustWidth[i] = isFg ? 1.20 : (1.05 + rand() * 0.45);
    const t = rand();
    _dustTint[i] = t < 0.65 ? 0 : (t < 0.85 ? 1 : 2);
  }
}

seedSpaceDust();

const _dustScratch = { x: 0, y: 0 };

/**
 * Zwraca pozycje ekranowa czastki pylu kosmicznego.
 * Calkowicie niezalezna od camera.x, camera.y, camera.zoom oraz screenShake (parallax = 0).
 */
export function computeSpaceDustScreenPos(idx, screenW, screenH, outPos = _dustScratch) {
  outPos.x = (_dustX[idx] / DUST_DOMAIN_W) * (screenW + DUST_SCREEN_PAD * 2) - DUST_SCREEN_PAD;
  outPos.y = (_dustY[idx] / DUST_DOMAIN_H) * (screenH + DUST_SCREEN_PAD * 2) - DUST_SCREEN_PAD;
  return outPos;
}

// =========================================================================
// WARSTWA 5: WYRAZNE STOZKOWE OGONY 3 PLANETOID (132 SLOTY, ~260..420 px)
// + PYL Z OBROTU KATOWEGO (48 SLOTOW) W PRZESTRZENI SWIATA.
// Smugi odrywaja sie z tylnej (PRAWEJ-GORNEJ) krawedzi planetoid ku (+0.96, -0.28).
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
const _wakeKind = new Uint8Array(PLANETOID_WAKE_COUNT); // 0=smuga pylu, 1=kamyk, 2=iskra rdzenia
const _wakePlanetoidIdx = new Uint8Array(PLANETOID_WAKE_COUNT);
const _wakeColors = ['#7c93b0', '#b89778', '#7d94b8'];
const _wakePebbleColors = ['#475569', '#785a43', '#495a78'];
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
  if (!ps || !Array.isArray(ps.platforms) || ps.platforms.length === 0) {
    _wakeLife[slot] = 0;
    return;
  }

  // Tylna (prawa-gorna) krawedz planetoidy zgodna z (+0.96, -0.28)
  const plats = ps.platforms;
  let pickX = ps.cx + BELT_STREAM_DX * ps.radius * 0.78;
  let pickY = ps.cy + BELT_STREAM_DY * ps.radius * 0.78;
  let found = false;

  const startPlat = (slot + ((nextBgRand() * plats.length) | 0)) % plats.length;
  for (let attempt = 0; attempt < plats.length && !found; attempt++) {
    const plat = plats[(startPlat + attempt) % plats.length];
    if (!plat || !plat.isClosedPolygon || !Array.isArray(plat.polygon)) continue;
    const poly = plat.polygon;
    const n = poly.length;
    const startV = (nextBgRand() * n) | 0;
    for (let k = 0; k < n; k++) {
      const v = poly[(startV + k) % n];
      const rx = v.x - ps.cx;
      const ry = v.y - ps.cy;
      const dot = rx * BELT_STREAM_DX + ry * BELT_STREAM_DY;
      if (dot > ps.radius * 0.14) {
        const nextV = poly[(startV + k + 1) % n];
        const frac = nextBgRand();
        pickX = v.x + (nextV.x - v.x) * frac;
        pickY = v.y + (nextV.y - v.y) * frac;
        found = true;
        break;
      }
    }
  }

  // Zasieg ogona ~260..420 px: speed 220..295 px/s * maxLife 1.15..1.48 s
  const speed = 220 + nextBgRand() * 75;
  const maxLife = 1.15 + nextBgRand() * 0.33;
  const initAge = staggerLife ? (nextBgRand() * maxLife) : 0;

  // Stozkowe zwezanie ogona ku osi lotu planetoidy
  const rx = pickX - ps.cx;
  const ry = pickY - ps.cy;
  const latOffset = rx * BELT_PERP_X + ry * BELT_PERP_Y;
  const conePullSpeed = (-latOffset * 0.52) / maxLife;
  const tangVx = -ps.angularVelocity * ry * 0.18;
  const tangVy = ps.angularVelocity * rx * 0.18;
  const jitterPerp = (nextBgRand() - 0.5) * 20;

  _wakeVx[slot] = BELT_STREAM_DX * speed + BELT_PERP_X * (conePullSpeed + jitterPerp) + tangVx;
  _wakeVy[slot] = BELT_STREAM_DY * speed + BELT_PERP_Y * (conePullSpeed + jitterPerp) + tangVy;
  _wakeX[slot] = pickX + _wakeVx[slot] * initAge;
  _wakeY[slot] = pickY + _wakeVy[slot] * initAge;
  _wakeMaxLife[slot] = maxLife;
  _wakeLife[slot] = maxLife - initAge;

  const rKind = nextBgRand();
  const kind = rKind < 0.52 ? 0 : (rKind < 0.84 ? 1 : 2);
  _wakeKind[slot] = kind;
  _wakeSize[slot] = kind === 1
    ? (2.8 + nextBgRand() * 3.0)
    : (kind === 2 ? (2.0 + nextBgRand() * 1.4) : (1.35 + nextBgRand() * 1.15));
  _wakeLen[slot] = 34 + nextBgRand() * 42;
  _wakeRot[slot] = nextBgRand() * Math.PI * 2;
  _wakeSpin[slot] = (nextBgRand() - 0.5) * 3.2;
}

function emitSpinDebrisFromPlanetoid(ps, pIdx) {
  const plats = ps.platforms;
  if (!Array.isArray(plats) || plats.length === 0) return;
  const pPick = plats[(nextBgRand() * plats.length) | 0];
  if (!pPick || !pPick.isClosedPolygon || !Array.isArray(pPick.polygon) || pPick.polygon.length < 3) return;
  const poly = pPick.polygon;
  const v = poly[(nextBgRand() * poly.length) | 0];

  const slot = _spinDebCursor;
  _spinDebCursor = (_spinDebCursor + 1) % SPIN_DEBRIS_COUNT;

  const rx = v.x - ps.cx;
  const ry = v.y - ps.cy;
  const rLen = Math.hypot(rx, ry) || 1;
  const outX = rx / rLen;
  const outY = ry / rLen;
  const tangVx = -ps.angularVelocity * ry;
  const tangVy = ps.angularVelocity * rx;

  _spinDebX[slot] = v.x;
  _spinDebY[slot] = v.y;
  _spinDebVx[slot] = tangVx * 0.45 + outX * (18 + nextBgRand() * 34) + BELT_STREAM_DX * 110;
  _spinDebVy[slot] = tangVy * 0.45 + outY * (18 + nextBgRand() * 34) + BELT_STREAM_DY * 110 + 18;
  _spinDebMaxLife[slot] = 0.60 + nextBgRand() * 0.55;
  _spinDebLife[slot] = _spinDebMaxLife[slot];
  _spinDebSize[slot] = 2.0 + nextBgRand() * 2.6;
  _spinDebPIdx[slot] = pIdx;
}

export function resetBeltBackground() {
  _bgSeed = 0x73b91a4d;
  _wakesInitialized = false;
  _lastStepTime = -1;
  _spinDebCursor = 0;
  for (let i = 0; i < SPIN_DEBRIS_COUNT; i++) {
    _spinDebLife[i] = 0;
  }
  seedDepthBeltRocks();
  seedSpaceDust();
  initBeltTailBackdrop();
}

export function stepBeltBackground(nowTime) {
  if (!_wakesInitialized) {
    _wakesInitialized = true;
    for (let pIdx = 0; pIdx < 3; pIdx++) {
      for (let k = 0; k < WAKES_PER_PLANETOID; k++) {
        respawnWakeSlot(pIdx * WAKES_PER_PLANETOID + k, pIdx, true);
      }
    }
  }

  let dt = 1 / 60;
  if (_lastStepTime >= 0) {
    const raw = nowTime - _lastStepTime;
    if (raw > 0 && raw < 0.20) {
      dt = raw;
    } else if (raw === 0) {
      dt = 0;
    }
  }
  _lastStepTime = nowTime;
  if (dt <= 0) return;

  // 1. Perspektywiczny strumien skal 2.5D (od przodu t=0 w lewym dole ku t=1 w punkcie zbiegu)
  for (let i = 0; i < BELT_DEPTH_ROCK_COUNT; i++) {
    let t = _rockT[i] + _rockTSpeed[i] * dt;
    if (t >= 1) t -= 1;
    _rockT[i] = t;
    _rockAngle[i] += _rockSpin[i] * dt;
  }

  // 2. Pyl kosmiczny w stalej domenie niezaleznej od zoomu i kamery (+0.96, -0.28)
  for (let i = 0; i < SPACE_DUST_COUNT; i++) {
    const spd = _dustSpeed[i];
    let x = _dustX[i] + BELT_STREAM_DX * spd * dt;
    let y = _dustY[i] + BELT_STREAM_DY * spd * dt;
    if (x >= DUST_DOMAIN_W) x -= DUST_DOMAIN_W;
    else if (x < 0) x += DUST_DOMAIN_W;
    if (y >= DUST_DOMAIN_H) y -= DUST_DOMAIN_H;
    else if (y < 0) y += DUST_DOMAIN_H;
    _dustX[i] = x;
    _dustY[i] = y;
  }

  // 3. Stozkowe ogony 3 planetoid
  for (let i = 0; i < PLANETOID_WAKE_COUNT; i++) {
    _wakeLife[i] -= dt;
    if (_wakeLife[i] <= 0) {
      respawnWakeSlot(i, (i / WAKES_PER_PLANETOID) | 0, false);
    } else {
      _wakeX[i] += _wakeVx[i] * dt;
      _wakeY[i] += _wakeVy[i] * dt;
      _wakeRot[i] += _wakeSpin[i] * dt;
    }
  }

  // 4. Okruchy z przyspieszania/hamowania katowego 3 planetoid
  for (let pIdx = 0; pIdx < planetoidStates.length; pIdx++) {
    const ps = planetoidStates[pIdx];
    const accelMag = Math.abs(ps.angularAccelCurrent || 0);
    const omegaMag = Math.abs(ps.angularVelocity || 0);
    if (accelMag > 0.08 || omegaMag > 0.12) {
      const chance = Math.min(0.85, accelMag * 1.15 + omegaMag * 0.55);
      if (nextBgRand() < chance) {
        emitSpinDebrisFromPlanetoid(ps, pIdx);
      }
    }
  }
  for (let i = 0; i < SPIN_DEBRIS_COUNT; i++) {
    if (_spinDebLife[i] <= 0) continue;
    _spinDebLife[i] -= dt;
    _spinDebX[i] += _spinDebVx[i] * dt;
    _spinDebY[i] += _spinDebVy[i] * dt;
    _spinDebVy[i] += 55 * dt;
  }
}

export function drawScreenSpaceCosmos(ctx, screenW, screenH, fillW, fillH, camX, camY, nowTime) {
  // 1. Gleboka czern kosmosu pokrywajaca pelny viewport
  ctx.fillStyle = '#050912';
  ctx.fillRect(0, 0, fillW, fillH);

  // 2. Stabilne gwiazdy na stalej domenie (par <= 0.02, rozmiar 1.5..2.6 px, pulsacja +-6%)
  for (let tint = 0; tint < 3; tint++) {
    ctx.fillStyle = tint === 0 ? '#e2e8f0' : (tint === 1 ? '#7dd3fc' : '#fcd34d');
    for (let i = 0; i < STAR_COUNT; i++) {
      if (_starsTint[i] !== tint) continue;
      computeStarScreenPosition(i, screenW, screenH, camX, camY, nowTime, _starScratch);
      const sx = _starScratch.x;
      const sy = _starScratch.y;
      if (sx < -4 || sx > screenW + 4 || sy < -4 || sy > screenH + 4) continue;
      const sz = _starsSize[i];
      const pulse = 1 + Math.sin(nowTime * _starsTwinkleFreq[i] + _starsTwinklePhase[i]) * 0.06;
      ctx.globalAlpha = _starsAlpha[i] * pulse;
      ctx.fillRect(sx, sy, sz, sz);
    }
  }
  ctx.globalAlpha = 1;
}

export function drawBeltTailBackdrop(ctx, screenW, screenH, camX, camY) {
  if (!_tailCanvas || typeof ctx.drawImage !== 'function') return;
  const camRelX = camX - ARENA_4_WORLD_W * 0.5;
  const camRelY = camY - ARENA_4_WORLD_H * 0.5;
  const maxShiftX = screenW * 0.045;
  const maxShiftY = screenH * 0.045;
  const shiftX = Math.max(-maxShiftX, Math.min(maxShiftX, -camRelX * BELT_VP_PARALLAX));
  const shiftY = Math.max(-maxShiftY, Math.min(maxShiftY, -camRelY * BELT_VP_PARALLAX));
  const padX = screenW * 0.05;
  const padY = screenH * 0.05;
  ctx.drawImage(
    _tailCanvas,
    -padX + shiftX,
    -padY + shiftY,
    screenW + padX * 2,
    screenH + padY * 2
  );
}

// Zachowany alias dla wstepnej kompatybilnosci wywolan (deleguje do miekkiego bufora 2.5D)
export function drawBeltDustRibbons(ctx, screenW = 1280, screenH = 720, camX = 0, camY = 0) {
  drawBeltTailBackdrop(ctx, screenW, screenH, camX, camY);
}

function drawRockBucketPass(ctx, screenW, screenH, camX, camY, tMin, tMax) {
  for (let i = 0; i < BELT_DEPTH_ROCK_COUNT; i++) {
    const t = _rockT[i];
    if (t < tMin || t >= tMax) continue;

    computeBeltRockScreenState(i, screenW, screenH, camX, camY, _rockStateScratch);
    const sx = _rockStateScratch.x;
    const sy = _rockStateScratch.y;
    const rad = _rockStateScratch.radius;
    if (sx < -rad - 24 || sx > screenW + rad + 24 || sy < -rad - 24 || sy > screenH + rad + 24) {
      continue;
    }

    const fadeIn = t < 0.04 ? (t / 0.04) : 1;
    const fadeOut = t > 0.88 ? ((1 - t) / 0.12) : 1;
    const fade = fadeIn * fadeOut;
    if (fade <= 0.02) continue;

    // 5 poziomow kontrastu i koloru: od przymglonego blekitu w ogonie (0) do ciemnej sylwetki z przodu (4)
    const tier = t >= 0.72 ? 0 : (t >= 0.52 ? 1 : (t >= 0.30 ? 2 : (t >= 0.12 ? 3 : 4)));
    ctx.globalAlpha = _rockAlphas[tier] * fade;

    // Najdrobniejsze iskierki pylu w dalekim ogonie (~1.5..2.3 px)
    if (rad <= 2.35) {
      ctx.fillStyle = tier === 0 ? '#7fa8d4' : _rockStrokes[tier];
      ctx.fillRect(sx - rad * 0.5, sy - rad * 0.5, rad, rad);
      continue;
    }

    const ang = _rockAngle[i];
    const c = Math.cos(ang) * rad;
    const sn = Math.sin(ang) * rad;
    const vc = _rockVertCount[i];
    const base = i * BELT_ROCK_MAX_VERTS;

    ctx.beginPath();
    ctx.moveTo(
      sx + _rockUnitX[base] * c - _rockUnitY[base] * sn,
      sy + _rockUnitX[base] * sn + _rockUnitY[base] * c
    );
    for (let v = 1; v < vc; v++) {
      const ux = _rockUnitX[base + v];
      const uy = _rockUnitY[base + v];
      ctx.lineTo(sx + ux * c - uy * sn, sy + ux * sn + uy * c);
    }
    ctx.closePath();
    ctx.fillStyle = _rockFills[tier];
    ctx.fill();

    if (rad >= 3.2) {
      ctx.strokeStyle = _rockStrokes[tier];
      ctx.lineWidth = tier >= 3 ? 1.4 : 0.95;
      ctx.stroke();
    }
  }
}

export function drawDepthBeltRiver(ctx, screenW, screenH, camX, camY) {
  // Kolejnosc malarza (daleki ogon -> srodek -> bliskie sylwetki) bez alokacji sortowania
  drawRockBucketPass(ctx, screenW, screenH, camX, camY, 0.58, 1.01);
  drawRockBucketPass(ctx, screenW, screenH, camX, camY, 0.24, 0.58);
  drawRockBucketPass(ctx, screenW, screenH, camX, camY, 0.0, 0.24);
  ctx.globalAlpha = 1;
}

export function drawSpaceDustRange(ctx, startIdx, endIdx, screenW, screenH) {
  for (let tint = 0; tint < 3; tint++) {
    ctx.strokeStyle = _dustColors[tint];
    for (let i = startIdx; i < endIdx; i++) {
      if (_dustTint[i] !== tint) continue;
      computeSpaceDustScreenPos(i, screenW, screenH, _dustScratch);
      const sx = _dustScratch.x;
      const sy = _dustScratch.y;
      const len = _dustLen[i];
      if (sx < -len - 8 || sx > screenW + len + 8 || sy < -len - 8 || sy > screenH + len + 8) {
        continue;
      }
      ctx.globalAlpha = _dustAlpha[i];
      ctx.lineWidth = _dustWidth[i];
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      // Smuga ciagnie sie za jednolitym ruchem (+0.96, -0.28)
      ctx.lineTo(sx - BELT_STREAM_DX * len, sy - BELT_STREAM_DY * len);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

export function drawBackgroundSpaceDust(ctx, screenW, screenH) {
  drawSpaceDustRange(ctx, 0, SPACE_DUST_BG_SPLIT, screenW, screenH);
}

export function drawForegroundSpaceDust(ctx, screenW, screenH) {
  drawSpaceDustRange(ctx, SPACE_DUST_BG_SPLIT, SPACE_DUST_COUNT, screenW, screenH);
}

export function drawPlanetoidFlightWakes(ctx) {
  for (let i = 0; i < PLANETOID_WAKE_COUNT; i++) {
    const life = _wakeLife[i];
    if (life <= 0) continue;
    const maxL = _wakeMaxLife[i] || 1;
    const frac = life / maxL;
    const env = frac > 0.86 ? ((1 - frac) / 0.14) : frac;
    const kind = _wakeKind[i];
    const alpha = env * (kind === 1 ? 0.56 : (kind === 2 ? 0.42 : 0.34));
    if (alpha <= 0.015) continue;

    const x = _wakeX[i];
    const y = _wakeY[i];
    const pIdx = _wakePlanetoidIdx[i];
    if (kind === 1) {
      // Drobny kanciasty kamyk obracajacy sie w stozkowym ogonie
      const r = _wakeSize[i] * (0.55 + frac * 0.45);
      const c = Math.cos(_wakeRot[i]) * r;
      const sn = Math.sin(_wakeRot[i]) * r;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = _wakePebbleColors[pIdx];
      ctx.beginPath();
      ctx.moveTo(x + c, y + sn);
      ctx.lineTo(x - sn * 0.85, y + c * 0.85);
      ctx.lineTo(x - c * 0.92, y - sn * 0.72);
      ctx.lineTo(x + sn * 0.70, y - c * 0.90);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 2) {
      const sz = _wakeSize[i] * (0.6 + frac * 0.4);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = _wakeColors[pIdx];
      ctx.fillRect(x - sz * 0.5, y - sz * 0.5, sz, sz);
    } else {
      const len = _wakeLen[i] * (0.48 + frac * 0.52);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = _wakeColors[pIdx];
      ctx.lineWidth = _wakeSize[i] * (0.65 + frac * 0.35);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - BELT_STREAM_DX * len, y - BELT_STREAM_DY * len);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

export function drawSpinDebris(ctx) {
  for (let i = 0; i < SPIN_DEBRIS_COUNT; i++) {
    const life = _spinDebLife[i];
    if (life <= 0) continue;
    const frac = life / (_spinDebMaxLife[i] || 1);
    const sz = _spinDebSize[i];
    ctx.globalAlpha = frac * 0.65;
    ctx.fillStyle = _wakeColors[_spinDebPIdx[i]];
    ctx.fillRect(_spinDebX[i] - sz * 0.5, _spinDebY[i] - sz * 0.5, sz, sz);
  }
  ctx.globalAlpha = 1;
}

export function getSpaceDustMinSpeed() {
  return _minDustSpeed;
}

export function getSpaceDustMaxSpeed() {
  return _maxDustSpeed;
}

export function getBeltBackgroundStats() {
  return {
    streamDx: BELT_STREAM_DX,
    streamDy: BELT_STREAM_DY,
    vpNormX: BELT_VP_NORM_X,
    vpNormY: BELT_VP_NORM_Y,
    vpParallax: BELT_VP_PARALLAX,
    tailBufferW: TAIL_BUFFER_W,
    tailBufferH: TAIL_BUFFER_H,
    hasTailCanvas: _tailCanvas !== null,
    hardRibbonPolyCount: 0,
    starCount: STAR_COUNT,
    maxStarParallax: _maxStarParallax,
    depthRockCount: BELT_DEPTH_ROCK_COUNT,
    rockMinParallax: BELT_ROCK_MIN_PARALLAX,
    rockMaxParallax: BELT_ROCK_MAX_PARALLAX,
    spaceDustCount: SPACE_DUST_COUNT,
    dustParallax: SPACE_DUST_PARALLAX,
    minDustSpeed: _minDustSpeed,
    maxDustSpeed: _maxDustSpeed,
    planetoidWakeCount: PLANETOID_WAKE_COUNT,
    wakesPerPlanetoid: WAKES_PER_PLANETOID
  };
}
