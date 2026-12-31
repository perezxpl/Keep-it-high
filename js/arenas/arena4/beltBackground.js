// =========================================================================
// ARENAS/ARENA4/BELTBACKGROUND.JS - 2.5D PERSPEKTYWICZNY PAS ASTEROIDOW
// Czysty, 100% prealokowany renderer Canvas2D:
// - 0 shadowBlur > 0, 0 gradientow w draw(), 0 ctx.filter, 0 alokacji w draw()
// - Gwiazdy na stalej domenie niezaleznej od camera.zoom i screenShake (par <= 0.02)
// - Miekki ogon pylu zbiezny ku (vpX ~ 0.88W, vpY ~ 0.14H) wypiekany raz do offscreen 512x288
// - Prawdziwa rzeka 2.5D (120 skal w 4 pasmach) ze wspolrzedna glebi t in [0, 1]
// - Drobny zwir i pyl rzeki zsynchronizowany 1:1 ze skalami (0 stroke, wylacznie w tle)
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
import {
  getSpaceBackdropImage,
  getDebrisRocksSheetImage,
  DEBRIS_SHEET_COLS,
  DEBRIS_SHEET_ROWS
} from './assets.js';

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
export const BELT_VP_PARALLAX = 0.030;
const BELT_NEAR_NORM_X = -0.06;
const BELT_NEAR_NORM_Y = 0.94;
const BELT_PERSP_K = 3.2;
const BELT_CURVE_AMP_RATIO = 0.068;
const BELT_NEAR_HALF_W_RATIO = 0.62;
const BELT_PARALLAX_EXP = 1.35;
export const BELT_ROCK_MIN_PARALLAX = BELT_VP_PARALLAX; // 0.030 w dalekim ogonie
export const BELT_ROCK_MAX_PARALLAX = 0.36;             // 0.28..0.36 na bliskich skalach tla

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
 * Skalowane przez zoom (domyslnie 1) i zakotwiczone wzgledem srodka areny.
 */
export function computeStarScreenPosition(idx, screenW, screenH, camX, camY, nowTime, outPos = _starScratch, zoom = 1) {
  const safeZoom = (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0) ? zoom : 1;
  const par = _starsParallax[idx];
  const drift = _starsDrift[idx];
  const camRelX = camX - ARENA_4_WORLD_W * 0.5;
  const camRelY = camY - ARENA_4_WORLD_H * 0.5;
  let ux = _starsX[idx] - camRelX * par * safeZoom + BELT_STREAM_DX * drift * nowTime;
  let uy = _starsY[idx] - camRelY * par * safeZoom + BELT_STREAM_DY * drift * nowTime;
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
  out.x = BELT_VP_NORM_X + (BELT_NEAR_NORM_X - BELT_VP_NORM_X) * u + BELT_PERP_X * curve;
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
    grad.addColorStop(0.0, `rgba(42, 50, 66, ${aPeak.toFixed(4)})`);
    grad.addColorStop(0.45, `rgba(30, 36, 48, ${(aPeak * 0.54).toFixed(4)})`);
    grad.addColorStop(1.0, 'rgba(12, 16, 26, 0)');
    bctx.fillStyle = grad;
    bctx.beginPath();
    bctx.arc(cx, cy, rad, 0, Math.PI * 2);
    bctx.fill();
  }

  // B. Wewnetrzna, gestsza smuga pylu bazaltowo-ziemistego zwezajaca sie w prawy gorny rog
  const coreSteps = 46;
  for (let i = 0; i < coreSteps; i++) {
    const t = 0.14 + (i / (coreSteps - 1)) * 0.84;
    sampleBeltSpineNormalized(t, pt);
    const u = pt.u;
    const cx = pt.x * W;
    const cy = pt.y * H;
    const rad = H * (0.028 + 0.21 * Math.pow(u, 0.94));
    const tailGlow = Math.sin(Math.min(1, t) * Math.PI);
    const aCore = 0.016 + tailGlow * 0.024;

    const grad = bctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    grad.addColorStop(0.0, `rgba(74, 88, 110, ${aCore.toFixed(4)})`);
    grad.addColorStop(0.42, `rgba(52, 62, 78, ${(aCore * 0.55).toFixed(4)})`);
    grad.addColorStop(1.0, 'rgba(18, 24, 36, 0)');
    bctx.fillStyle = grad;
    bctx.beginPath();
    bctx.arc(cx, cy, rad, 0, Math.PI * 2);
    bctx.fill();

    // Cieply, skalny pyl pasa w glebi ogona (spojny z paleta Kopalni i Bastionu)
    if (t > 0.28 && t < 0.96) {
      const warmRad = rad * 0.64;
      const aWarm = 0.014 + tailGlow * 0.020;
      const wGrad = bctx.createRadialGradient(cx, cy, 0, cx, cy, warmRad);
      wGrad.addColorStop(0.0, `rgba(146, 122, 98, ${aWarm.toFixed(4)})`);
      wGrad.addColorStop(0.55, `rgba(102, 86, 74, ${(aWarm * 0.42).toFixed(4)})`);
      wGrad.addColorStop(1.0, 'rgba(46, 42, 46, 0)');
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
  vpGrad.addColorStop(0.0, 'rgba(118, 140, 168, 0.095)');
  vpGrad.addColorStop(0.38, 'rgba(72, 88, 112, 0.048)');
  vpGrad.addColorStop(1.0, 'rgba(15, 22, 36, 0)');
  bctx.fillStyle = vpGrad;
  bctx.beginPath();
  bctx.arc(vpCx, vpCy, H * 0.16, 0, Math.PI * 2);
  bctx.fill();

  // D. Usunieto 240 statycznych kropek pylu wypieczonych w _tailCanvas:
  //    plaski bufor nie moze odzwierciedlic stopniowanego paralaksu 0.030 -> 0.360,
  //    wiec przy malym camY (szczyt P-01) kropki wylewaly sie poza koryto rzeki.
  //    Caly drobny pyl i zwir rysuje teraz dynamicznie warstwa SPACE_DUST 1:1 ze skalami.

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
// WARSTWA 3: PERSPEKTYWICZNY STRUMIEN PELNYCH SKAL 2.5D (120 BRYL W 4 PASMACH)
// Kazda skala ma wspolrzedna glebi t in [0, 1] (0 = przod lewy-dol, 1 = ogon
// przy punkcie zbiegu prawy-gora), pelne fasetowane cieniowanie w palecie
// ziemisto-bazaltowo-grafitowej (spojnej z 3 planetoidami i 6 odlamkami) oraz
// stopniowany paralaks zakotwiczony w srodku mapy 7600x4400 (0.030 -> 0.36).
// =========================================================================
export const BELT_DEPTH_ROCK_COUNT = 120;
export const BELT_INTERMEDIATE_BOULDER_COUNT = 16;
const BELT_ROCK_MAX_VERTS = 8;
const _rockT = new Float32Array(BELT_DEPTH_ROCK_COUNT);          // [0, 1) glebia 2.5D
const _rockLane = new Float32Array(BELT_DEPTH_ROCK_COUNT);       // [-1.25, 1.25] szeroki pas
const _rockTSpeed = new Float32Array(BELT_DEPTH_ROCK_COUNT);     // predkosc dt po osi t
const _rockNearR = new Float32Array(BELT_DEPTH_ROCK_COUNT);      // skala na bliskim planie (t=0)
const _rockAngle = new Float32Array(BELT_DEPTH_ROCK_COUNT);
const _rockSpin = new Float32Array(BELT_DEPTH_ROCK_COUNT);
const _rockBand = new Uint8Array(BELT_DEPTH_ROCK_COUNT);         // 0=drobne, 1=srednie, 2=duze, 3=posrednie glazy
const _rockMaterial = new Uint8Array(BELT_DEPTH_ROCK_COUNT);     // 0=bazalt-grafit, 1=ziemisto-gorniczy, 2=antracyt
const _rockVertCount = new Uint8Array(BELT_DEPTH_ROCK_COUNT);
const _rockUnitX = new Float32Array(BELT_DEPTH_ROCK_COUNT * BELT_ROCK_MAX_VERTS);
const _rockUnitY = new Float32Array(BELT_DEPTH_ROCK_COUNT * BELT_ROCK_MAX_VERTS);

// Prealokowane bufory rzutowanych wierzcholkow (0 alokacji w draw())
const _polyScreenX = new Float32Array(BELT_ROCK_MAX_VERTS);
const _polyScreenY = new Float32Array(BELT_ROCK_MAX_VERTS);

// Kierunek swiatla z gory-lewa (spojny ze swiatlem na planetoidach)
const LIGHT_DIR_X = -0.64;
const LIGHT_DIR_Y = -0.77;

// Jednolita chlodna paleta bazaltowo-grafitowa (3 odcienie bazaltu x 3 strefy glebi)
// Spojna dla calego pasa asteroidow (P-01, P-02, P-03, 6 odlamkow i rzeka 2.5D).
const _matBody   = [
  ['#28303d', '#222935', '#1d232e'],
  ['#2e3643', '#272e3a', '#212732'],
  ['#242b36', '#1e242e', '#191e27']
];
const _matShadow = [
  ['#131822', '#11161f', '#0e131b'],
  ['#171c25', '#141921', '#11151d'],
  ['#11151e', '#0f131b', '#0d1017']
];
const _matLitRim = [
  ['#516078', '#455268', '#3c475a'],
  ['#596880', '#4c596f', '#424e62'],
  ['#4a586e', '#3f4b5e', '#364152']
];
const _matRidge  = [
  ['#364154', '#2e3848', '#27303e'],
  ['#3c475a', '#343e4f', '#2c3544'],
  ['#313b4b', '#2a3341', '#242b38']
];
// Daleki ogon (t >= 0.65): lagodne przejscie w chlodna mgle przestrzeni
const _tailBody   = ['#2f3b4d', '#273242'];
const _tailShadow = ['#1d2533', '#18202c'];
const _tailLitRim = ['#566882', '#47576e'];

function seedDepthBeltRocks() {
  let seed = 918273;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < BELT_DEPTH_ROCK_COUNT; i++) {
    // 4 pasma glebi: 0 (36 drobne), 1 (38 srednie), 2 (30 duze), 3 (16 posrednie glazy bliskiego/sredniego tla)
    const band = i < 36 ? 0 : (i < 74 ? 1 : (i < 104 ? 2 : 3));
    const bandStart = band === 0 ? 0 : (band === 1 ? 36 : (band === 2 ? 74 : 104));
    const bandLen = band === 0 ? 36 : (band === 1 ? 38 : (band === 2 ? 30 : BELT_INTERMEDIATE_BOULDER_COUNT));
    const localIdx = i - bandStart;

    // Rownomierne stratyfikowanie t (pasmo 3 skupione nieco blizej, laczy skale z planetoidami)
    if (band === 3) {
      _rockT[i] = ((localIdx + rand() * 0.80) / bandLen) * 0.72;
    } else {
      _rockT[i] = ((localIdx + rand() * 0.85) / bandLen) % 1;
    }
    const laneSpread = band === 0 ? 0.90 : (band === 1 ? 1.04 : (band === 2 ? 1.14 : 1.24));
    _rockLane[i] = (rand() - rand()) * laneSpread;
    _rockTSpeed[i] = band === 0
      ? (0.021 + rand() * 0.009)
      : (band === 1 ? (0.024 + rand() * 0.010) : (band === 2 ? (0.026 + rand() * 0.010) : (0.019 + rand() * 0.008)));
    _rockNearR[i] = band === 0
      ? (15 + rand() * 9)
      : (band === 1 ? (24 + rand() * 13) : (band === 2 ? (36 + rand() * 16) : (56 + rand() * 28)));
    _rockAngle[i] = rand() * Math.PI * 2;
    _rockSpin[i] = (rand() - 0.5) * (band === 3 ? 0.16 : (band === 2 ? 0.30 : 0.48));
    _rockBand[i] = band;
    const matRoll = rand();
    _rockMaterial[i] = matRoll < 0.44 ? 0 : (matRoll < 0.76 ? 1 : 2);

    const vc = 6 + (i % 3); // 6..8 wierzcholkow
    _rockVertCount[i] = vc;
    const base = i * BELT_ROCK_MAX_VERTS;
    for (let v = 0; v < vc; v++) {
      const a = (v / vc) * Math.PI * 2 + (rand() - 0.5) * 0.28;
      const rad = 0.66 + rand() * 0.36;
      _rockUnitX[base + v] = Math.cos(a) * rad;
      _rockUnitY[base + v] = Math.sin(a) * rad;
    }
  }
}

seedDepthBeltRocks();

const _vpScratch = { x: 0, y: 0 };
const _flowDirScratch = { dx: 0.819152, dy: -0.573576 };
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

// Staly kierunek zapasowy (~-35 deg) gdy punkt lezy tuz przy punkcie zbiegu lub poza nim
const FLOW_FALLBACK_DX = 0.819152;
const FLOW_FALLBACK_DY = -0.573576;
const FLOW_MIN_SLOPE = -1.600335; // tan(-58 deg)
const FLOW_MAX_SLOPE = -0.069927; // tan(-4 deg)
let _lastFlowScreenW = 1280;
let _lastFlowScreenH = 720;
let _lastFlowCamCX = ARENA_4_WORLD_W * 0.5;
let _lastFlowCamCY = ARENA_4_WORLD_H * 0.5;
let _lastFlowZoom = 0.122;
const _planetoidFlowDx = new Float32Array([FLOW_FALLBACK_DX, FLOW_FALLBACK_DX, FLOW_FALLBACK_DX]);
const _planetoidFlowDy = new Float32Array([FLOW_FALLBACK_DY, FLOW_FALLBACK_DY, FLOW_FALLBACK_DY]);

export function computeVanishingPoint(screenW, screenH, camX, camY, outPt = _vpScratch, zoom = 1) {
  const safeZoom = (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0) ? zoom : 1;
  const camRelX = camX - ARENA_4_WORLD_W * 0.5;
  const camRelY = camY - ARENA_4_WORLD_H * 0.5;
  const maxShiftX = screenW * 0.045;
  const maxShiftY = screenH * 0.045;
  const shiftX = Math.max(-maxShiftX, Math.min(maxShiftX, -camRelX * BELT_VP_PARALLAX * safeZoom));
  const shiftY = Math.max(-maxShiftY, Math.min(maxShiftY, -camRelY * BELT_VP_PARALLAX * safeZoom));
  outPt.x = screenW * BELT_VP_NORM_X + shiftX;
  outPt.y = screenH * BELT_VP_NORM_Y + shiftY;
  return outPt;
}

/**
 * Zero-alokacyjny kierunek ucieczki nurtu rzeki asteroid ku punktowi zbiegu (vpX, vpY)
 * dla dowolnej pozycji w swiecie. Bezpiecznie ogranicza kat do [-58 deg, -4 deg].
 */
export function computeRiverFlowDirection(worldX, worldY, screenW, screenH, camCenterX, camCenterY, zoom, out = _flowDirScratch) {
  const sw = (typeof screenW === 'number' && Number.isFinite(screenW) && screenW > 0) ? screenW : _lastFlowScreenW;
  const sh = (typeof screenH === 'number' && Number.isFinite(screenH) && screenH > 0) ? screenH : _lastFlowScreenH;
  const cx = (typeof camCenterX === 'number' && Number.isFinite(camCenterX)) ? camCenterX : _lastFlowCamCX;
  const cy = (typeof camCenterY === 'number' && Number.isFinite(camCenterY)) ? camCenterY : _lastFlowCamCY;
  const z = (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0) ? zoom : _lastFlowZoom;

  computeVanishingPoint(sw, sh, cx, cy, _vpScratch, z);
  const dx = _vpScratch.x - ((worldX - cx) * z + sw * 0.5);
  let dy = _vpScratch.y - ((worldY - cy) * z + sh * 0.5);
  if (dx <= 16) {
    out.dx = FLOW_FALLBACK_DX;
    out.dy = FLOW_FALLBACK_DY;
    return out;
  }
  const slope = dy / dx;
  if (slope < FLOW_MIN_SLOPE) dy = dx * FLOW_MIN_SLOPE;
  else if (slope > FLOW_MAX_SLOPE) dy = dx * FLOW_MAX_SLOPE;
  const invLen = 1 / (Math.sqrt(dx * dx + dy * dy) || 1);
  out.dx = dx * invLen;
  out.dy = dy * invLen;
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
  const maxShiftX = screenW * 0.045;
  const maxShiftY = screenH * 0.045;
  const vpShiftX = Math.max(-maxShiftX, Math.min(maxShiftX, -camRelX * BELT_VP_PARALLAX * safeZoom));
  const vpShiftY = Math.max(-maxShiftY, Math.min(maxShiftY, -camRelY * BELT_VP_PARALLAX * safeZoom));
  const vpX = screenW * BELT_VP_NORM_X + vpShiftX;
  const vpY = screenH * BELT_VP_NORM_Y + vpShiftY;

  const nearX = screenW * BELT_NEAR_NORM_X;
  const nearY = screenH * BELT_NEAR_NORM_Y;
  const nearHalfW = Math.max(screenW, screenH) * BELT_NEAR_HALF_W_RATIO;

  const origX = nearX + BELT_PERP_X * (lane * nearHalfW);
  const origY = nearY + BELT_PERP_Y * (lane * nearHalfW);

  const curveAmp = screenH * BELT_CURVE_AMP_RATIO;
  const uPi = u * Math.PI;
  const curve = Math.sin(uPi) * curveAmp;
  const parSpan = BELT_ROCK_MAX_PARALLAX - BELT_VP_PARALLAX;
  const extraPar = parSpan * Math.pow(u, BELT_PARALLAX_EXP);
  const extraShiftX = -camRelX * extraPar * safeZoom;
  const extraShiftY = -camRelY * extraPar * safeZoom;

  const spineX = vpX + (nearX - vpX) * u + BELT_PERP_X * curve + extraShiftX;
  const spineY = vpY + (nearY - vpY) * u + BELT_PERP_Y * curve + extraShiftY;
  const sx = vpX + (origX - vpX) * u + BELT_PERP_X * curve + extraShiftX;
  const sy = vpY + (origY - vpY) * u + BELT_PERP_Y * curve + extraShiftY;

  const denom = 1 + BELT_PERSP_K * t;
  const dudt = (1 + BELT_PERSP_K) / (denom * denom);

  out.x = sx;
  out.y = sy;
  out.spineX = spineX;
  out.spineY = spineY;
  out.perpDist = Math.abs(lane) * nearHalfW * u;
  out.t = t;
  out.u = u;
  out.parallax = BELT_VP_PARALLAX + extraPar;

  if (withTangent) {
    // Lokalny wektor styczny wzdluz ruchu w glab rzeki (rosnace t -> malejace u)
    const dCurveDu = Math.cos(uPi) * Math.PI * curveAmp;
    const dExtraParDu = u > 1e-4 ? (parSpan * BELT_PARALLAX_EXP * Math.pow(u, BELT_PARALLAX_EXP - 1)) : 0;
    const tx = -((origX - vpX) + BELT_PERP_X * dCurveDu - camRelX * dExtraParDu * safeZoom);
    const ty = -((origY - vpY) + BELT_PERP_Y * dCurveDu - camRelY * dExtraParDu * safeZoom);
    const tLen = Math.sqrt(tx * tx + ty * ty) || 1;
    out.dirX = tx / tLen;
    out.dirY = ty / tLen;
    out.screenSpeed = tSpeed * dudt * tLen;
  } else {
    const rayDx = origX - vpX;
    const rayDy = origY - vpY;
    out.screenSpeed = tSpeed * dudt * Math.sqrt(rayDx * rayDx + rayDy * rayDy);
  }
  return out;
}

/**
 * Rzutuje skale 2.5D o indeksie `idx` (glebia t in [0, 1]) na ekran.
 * Paralaks zakotwiczony w srodku mapy 7600x4400 i skalowany przez camera.zoom
 * (camX/camY powinny byc srodkiem kamery w swiecie).
 */
export function computeBeltRockScreenState(idx, screenW, screenH, camX, camY, out = _rockStateScratch, zoom = 1) {
  const safeZoom = (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0) ? zoom : 1;
  projectBeltPoint3D(_rockT[idx], _rockLane[idx], _rockTSpeed[idx], screenW, screenH, camX, camY, safeZoom, out, false);
  const scaleFactor = 0.055 + 0.945 * Math.pow(out.u, 0.92);
  out.radius = Math.max(1.4, _rockNearR[idx] * scaleFactor);
  return out;
}

// =========================================================================
// WARSTWA 4: DROBNY ZWIR I OKRUSZKI RZEKI SKAL (0 STROKE, TYLKO W TLE)
// Ta sama projekcja 3D, krzywa koryta, punkt zbiegu, paralaks i tempo t co
// rzeka skal (0.90x..1.15x predkosci skal). Wylacznie wypelnione okruszki
// i drobny pyl (fill), scisle wewnatrz koryta rzeki za planetoidami.
// =========================================================================
export const SPACE_DUST_COUNT = 140;
export const SPACE_DUST_PARALLAX = BELT_VP_PARALLAX; // 0.030 w ogonie -> 0.36 z bliska
export const SPACE_DUST_MAX_LANE = 0.50;
export const MAX_DUST_STREAK_PX = 0; // ZERO kresek / smug ruchu (wylacznie okruszki i kropki fill)
const _dustT = new Float32Array(SPACE_DUST_COUNT);
const _dustLane = new Float32Array(SPACE_DUST_COUNT);
const _dustTSpeed = new Float32Array(SPACE_DUST_COUNT);
const _dustSize = new Float32Array(SPACE_DUST_COUNT);
const _dustRot = new Float32Array(SPACE_DUST_COUNT);
const _dustSpin = new Float32Array(SPACE_DUST_COUNT);
const _dustAspect = new Float32Array(SPACE_DUST_COUNT);
const _dustBand = new Uint8Array(SPACE_DUST_COUNT); // 0..3 pasmo zgodne z _rockBand skal rzeki
const _dustTint = new Uint8Array(SPACE_DUST_COUNT); // 0=bazalt-szaroblekit, 1=glebia rzeki, 2=piaskowo-szary
// Stonowana kamienno-bazaltowa paleta dopasowana do skal rzeki (zero bieli i neonu)
const _dustColors = ['#5a687d', '#4a586b', '#6d6861'];

// Prealokowane bufory projekcji na jedna klatke (0 alokacji, 1 projekcja na okruszek)
const _dustSX = new Float32Array(SPACE_DUST_COUNT);
const _dustSY = new Float32Array(SPACE_DUST_COUNT);
const _dustSizeOut = new Float32Array(SPACE_DUST_COUNT);
const _dustBucket = new Int8Array(SPACE_DUST_COUNT); // -1=poza kadrem, 0=wejscie/wyjscie, 1=daleki, 2=sredni, 3=bliski

const _dustScratch = {
  x: 0,
  y: 0,
  spineX: 0,
  spineY: 0,
  perpDist: 0,
  t: 0,
  u: 0,
  scale: 1,
  dirX: 0,
  dirY: 0,
  screenSpeed: 0,
  parallax: BELT_VP_PARALLAX
};

let _minRockTSpeed = Infinity;
let _maxRockTSpeed = 0;
let _minDustTSpeed = Infinity;
let _maxDustTSpeed = 0;
let _minDustSpeed = Infinity;
let _maxDustSpeed = 0;
const _bandMaxAbsLane = new Float32Array(4);
function seedSpaceDust() {
  _minRockTSpeed = Infinity;
  _maxRockTSpeed = 0;
  _bandMaxAbsLane[0] = 0;
  _bandMaxAbsLane[1] = 0;
  _bandMaxAbsLane[2] = 0;
  _bandMaxAbsLane[3] = 0;
  for (let i = 0; i < BELT_DEPTH_ROCK_COUNT; i++) {
    const rt = _rockTSpeed[i];
    if (rt < _minRockTSpeed) _minRockTSpeed = rt;
    if (rt > _maxRockTSpeed) _maxRockTSpeed = rt;
    const b = _rockBand[i];
    const al = Math.abs(_rockLane[i]);
    if (al > _bandMaxAbsLane[b]) _bandMaxAbsLane[b] = al;
  }

  let seed = 420911;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  _minDustTSpeed = Infinity;
  _maxDustTSpeed = 0;
  for (let i = 0; i < SPACE_DUST_COUNT; i++) {
    // Przypisanie do jednego z 4 pasm skal rzeki (zgodne z _rockBand)
    const band = i < 44 ? 0 : (i < 88 ? 1 : (i < 122 ? 2 : 3));
    _dustBand[i] = band;
    // Rownomierna stratyfikacja wzdluz koryta (band 3 jak glazy: t in [0.02..0.70], reszta [0.02..0.96])
    const tSpan = band === 3 ? 0.68 : 0.94;
    _dustT[i] = 0.02 + (((i + rand() * 0.85) / SPACE_DUST_COUNT) % 1) * tSpan;
    // Boczny rozrzut scisle wezszy niz obrys skal w tym samym pasmie (<= 55% i <= SPACE_DUST_MAX_LANE)
    const bandLaneLimit = Math.min(SPACE_DUST_MAX_LANE, _bandMaxAbsLane[band] * 0.55);
    const bell = (rand() + rand() + rand()) / 3 - 0.5; // [-0.5, +0.5]
    _dustLane[i] = bell * 2 * bandLaneLimit;
    // Tempo 1:1 zsynchronizowane ze skalami rzeki (~0.020..0.035 t/s)
    const tSpd = 0.020 + rand() * 0.015;
    _dustTSpeed[i] = tSpd;
    if (tSpd < _minDustTSpeed) _minDustTSpeed = tSpd;
    if (tSpd > _maxDustTSpeed) _maxDustTSpeed = tSpd;
    _dustSize[i] = 1.45 + rand() * 1.35; // na bliskim planie ~1.6..2.8 px, w glebi maleje do ~0.8..1.3 px
    _dustRot[i] = rand() * Math.PI * 2;
    _dustSpin[i] = (rand() - 0.5) * 0.42;
    _dustAspect[i] = 0.68 + rand() * 0.64;
    const r = rand();
    _dustTint[i] = r < 0.46 ? 0 : (r < 0.80 ? 1 : 2);
  }

  // Referencyjny zakres predkosci ekranowej (1280x720, srodek mapy, t in [0.05..0.90])
  _minDustSpeed = Infinity;
  _maxDustSpeed = 0;
  const cx = ARENA_4_WORLD_W * 0.5;
  const cy = ARENA_4_WORLD_H * 0.5;
  for (let i = 0; i < SPACE_DUST_COUNT; i++) {
    projectBeltPoint3D(0.05, _dustLane[i], _dustTSpeed[i], 1280, 720, cx, cy, 1, _dustScratch, false);
    if (_dustScratch.screenSpeed > _maxDustSpeed) _maxDustSpeed = _dustScratch.screenSpeed;
    projectBeltPoint3D(0.90, _dustLane[i], _dustTSpeed[i], 1280, 720, cx, cy, 1, _dustScratch, false);
    if (_dustScratch.screenSpeed < _minDustSpeed) _minDustSpeed = _dustScratch.screenSpeed;
  }
}

seedSpaceDust();

/**
 * Rzutuje drobny zwir / okruszek rzeki na te sama perspektywe 3D, krzywa i paralaks
 * co rzeka skal pasa asteroidow.
 */
export function computeSpaceDustScreenPos(
  idx,
  screenW,
  screenH,
  outPos = _dustScratch,
  camX = ARENA_4_WORLD_W * 0.5,
  camY = ARENA_4_WORLD_H * 0.5,
  zoom = 1
) {
  const safeZoom = (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0) ? zoom : 1;
  projectBeltPoint3D(_dustT[idx], _dustLane[idx], _dustTSpeed[idx], screenW, screenH, camX, camY, safeZoom, outPos, true);
  outPos.scale = 0.055 + 0.945 * Math.pow(outPos.u, 0.92);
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
const _wakeKind = new Uint8Array(PLANETOID_WAKE_COUNT); // 0=smuga pylu, 1=kamyk, 2=drobne ziarno
const _wakePlanetoidIdx = new Uint8Array(PLANETOID_WAKE_COUNT);
// Stonowana kamienno-chlodna paleta zgodna z rzeka asteroid (zero bieli / cyjanu)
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
  if (!ps || !Array.isArray(ps.platforms) || ps.platforms.length === 0) {
    _wakeLife[slot] = 0;
    return;
  }

  // Tylna krawedz planetoidy zgodna z rzeczywistym kierunkiem nurtu rzeki ku (vpX, vpY)
  const flowDx = _planetoidFlowDx[pIdx];
  const flowDy = _planetoidFlowDy[pIdx];
  const perpDx = -flowDy;
  const perpDy = flowDx;
  const plats = ps.platforms;
  let pickX = ps.cx + flowDx * ps.radius * 0.78;
  let pickY = ps.cy + flowDy * ps.radius * 0.78;
  let found = false;

  const startPlat = (slot + ((nextBgRand() * plats.length) | 0)) % plats.length;
  for (let pass = 0; pass < 2 && !found; pass++) {
    const dotThresh = pass === 0 ? (ps.radius * 0.56) : (ps.radius * 0.14);
    for (let attempt = 0; attempt < plats.length && !found; attempt++) {
      const plat = plats[(startPlat + attempt) % plats.length];
      if (!plat || !plat.isClosedPolygon || !Array.isArray(plat.polygon)) continue;
      const poly = plat.polygon;
      const n = poly.length;
      const startV = (nextBgRand() * n) | 0;
      for (let k = 0; k < n; k++) {
        const v = poly[(startV + k) % n];
        const dot = (v.x - ps.cx) * flowDx + (v.y - ps.cy) * flowDy;
        if (dot > dotThresh) {
          const nextV = poly[(startV + k + 1) % n];
          const frac = nextBgRand();
          pickX = v.x + (nextV.x - v.x) * frac;
          pickY = v.y + (nextV.y - v.y) * frac;
          found = true;
          break;
        }
      }
    }
  }

  // Spokojne tempo zgodne z nurtem rzeki: speed 88..140 px/s * maxLife 1.50..2.20 s
  const speed = 88 + nextBgRand() * 52;
  const maxLife = 1.50 + nextBgRand() * 0.70;
  const initAge = staggerLife ? (nextBgRand() * maxLife) : 0;
  const rx = pickX - ps.cx;
  const ry = pickY - ps.cy;
  const latOffset = rx * perpDx + ry * perpDy;
  const conePullSpeed = (-latOffset * 0.34) / maxLife;
  const jitterPerp = (nextBgRand() - 0.5) * 10;

  _wakeVx[slot] = flowDx * speed + perpDx * (conePullSpeed + jitterPerp) - ps.angularVelocity * ry * 0.08;
  _wakeVy[slot] = flowDy * speed + perpDy * (conePullSpeed + jitterPerp) + ps.angularVelocity * rx * 0.08;
  _wakeX[slot] = pickX + _wakeVx[slot] * initAge;
  _wakeY[slot] = pickY + _wakeVy[slot] * initAge;
  _wakeMaxLife[slot] = maxLife;
  _wakeLife[slot] = maxLife - initAge;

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
  const poly = pPick.polygon;
  const v = poly[(nextBgRand() * poly.length) | 0];

  const slot = _spinDebCursor;
  _spinDebCursor = (_spinDebCursor + 1) % SPIN_DEBRIS_COUNT;

  const rx = v.x - ps.cx;
  const ry = v.y - ps.cy;
  const rLen = Math.sqrt(rx * rx + ry * ry) || 1;
  const flowDx = _planetoidFlowDx[pIdx];
  const flowDy = _planetoidFlowDy[pIdx];
  const outSpd = 12 + nextBgRand() * 24;

  _spinDebX[slot] = v.x;
  _spinDebY[slot] = v.y;
  _spinDebVx[slot] = -ps.angularVelocity * ry * 0.30 + (rx / rLen) * outSpd + flowDx * 72;
  _spinDebVy[slot] = ps.angularVelocity * rx * 0.30 + (ry / rLen) * outSpd + flowDy * 72;
  _spinDebMaxLife[slot] = 0.70 + nextBgRand() * 0.65;
  _spinDebLife[slot] = _spinDebMaxLife[slot];
  _spinDebSize[slot] = 1.7 + nextBgRand() * 2.1;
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

  // 2. Drobny zwir i okruszki plynace w glab kadru 1:1 ze skalami rzeki 2.5D
  for (let i = 0; i < SPACE_DUST_COUNT; i++) {
    const maxT = _dustBand[i] === 3 ? 0.72 : 0.97;
    let t = _dustT[i] + _dustTSpeed[i] * dt;
    if (t >= maxT) t -= (maxT - 0.01);
    _dustT[i] = t;
    _dustRot[i] += _dustSpin[i] * dt;
  }

  // 3. Subtelny slad pylu i okruszkow 3 planetoid zgodny z nurtem rzeki 3D
  const wakeSteer = Math.min(1, dt * 3.0);
  for (let i = 0; i < PLANETOID_WAKE_COUNT; i++) {
    _wakeLife[i] -= dt;
    if (_wakeLife[i] <= 0) {
      respawnWakeSlot(i, (i / WAKES_PER_PLANETOID) | 0, false);
    } else {
      const pIdx = _wakePlanetoidIdx[i];
      const vx = _wakeVx[i];
      const vy = _wakeVy[i];
      const spd = Math.sqrt(vx * vx + vy * vy) || 1;
      const nvx = vx + (_planetoidFlowDx[pIdx] * spd - vx) * wakeSteer;
      const nvy = vy + (_planetoidFlowDy[pIdx] * spd - vy) * wakeSteer;
      _wakeVx[i] = nvx;
      _wakeVy[i] = nvy;
      _wakeX[i] += nvx * dt;
      _wakeY[i] += nvy * dt;
      _wakeRot[i] += _wakeSpin[i] * dt;
    }
  }

  // 4. Okruchy z przyspieszania/hamowania katowego 3 planetoid (w nurcie rzeki)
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
    const pIdx = _spinDebPIdx[i];
    _spinDebLife[i] -= dt;
    _spinDebX[i] += _spinDebVx[i] * dt;
    _spinDebY[i] += _spinDebVy[i] * dt;
    _spinDebVx[i] += _planetoidFlowDx[pIdx] * 14 * dt;
    _spinDebVy[i] += _planetoidFlowDy[pIdx] * 14 * dt;
  }
}

export function drawScreenSpaceCosmos(ctx, screenW, screenH, fillW, fillH, camX, camY, nowTime, zoom = 1) {
  const safeZoom = (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0) ? zoom : 1;
  // 1. Gleboka czern kosmosu pokrywajaca pelny viewport
  ctx.fillStyle = '#050912';
  ctx.fillRect(0, 0, fillW, fillH);

  // 1b. Malowana mglawica tla space_backdrop.webp (1x drawImage, minimalny paralaks ~0.02, kotwica srodek areny)
  const backdropImg = getSpaceBackdropImage();
  if (backdropImg && typeof ctx.drawImage === 'function') {
    const camRelX = camX - ARENA_4_WORLD_W * 0.5;
    const camRelY = camY - ARENA_4_WORLD_H * 0.5;
    const padX = Math.max(screenW, fillW) * 0.04;
    const padY = Math.max(screenH, fillH) * 0.04;
    const shiftX = Math.max(-padX, Math.min(padX, -camRelX * 0.02 * safeZoom));
    const shiftY = Math.max(-padY, Math.min(padY, -camRelY * 0.02 * safeZoom));
    ctx.drawImage(
      backdropImg,
      -padX + shiftX,
      -padY + shiftY,
      Math.max(screenW, fillW) + padX * 2,
      Math.max(screenH, fillH) + padY * 2
    );
  }

  // 2. Stabilne gwiazdy na stalej domenie (zgrupowane wg tint x warstwa = max 9 fill zamiast 180)
  const canBatchRect = typeof ctx.beginPath === 'function' && typeof ctx.rect === 'function' && typeof ctx.fill === 'function';
  if (canBatchRect) {
    for (let tint = 0; tint < 3; tint++) {
      ctx.fillStyle = tint === 0 ? '#e2e8f0' : (tint === 1 ? '#7dd3fc' : '#fcd34d');
      for (let layer = 0; layer < 3; layer++) {
        const baseAlpha = layer === 0 ? 0.34 : (layer === 1 ? 0.56 : 0.80);
        const pulse = 1 + Math.sin(nowTime * (0.55 + layer * 0.19) + tint * 1.7) * 0.05;
        ctx.globalAlpha = baseAlpha * pulse;
        ctx.beginPath();
        let anyInBucket = false;
        for (let i = layer; i < STAR_COUNT; i += 3) {
          if (_starsTint[i] !== tint) continue;
          computeStarScreenPosition(i, screenW, screenH, camX, camY, nowTime, _starScratch, safeZoom);
          const sx = _starScratch.x;
          const sy = _starScratch.y;
          if (sx < -4 || sx > screenW + 4 || sy < -4 || sy > screenH + 4) continue;
          const sz = _starsSize[i];
          ctx.rect(sx, sy, sz, sz);
          anyInBucket = true;
        }
        if (anyInBucket) ctx.fill();
      }
    }
  } else {
    for (let tint = 0; tint < 3; tint++) {
      ctx.fillStyle = tint === 0 ? '#e2e8f0' : (tint === 1 ? '#7dd3fc' : '#fcd34d');
      for (let i = 0; i < STAR_COUNT; i++) {
        if (_starsTint[i] !== tint) continue;
        computeStarScreenPosition(i, screenW, screenH, camX, camY, nowTime, _starScratch, safeZoom);
        const sx = _starScratch.x;
        const sy = _starScratch.y;
        if (sx < -4 || sx > screenW + 4 || sy < -4 || sy > screenH + 4) continue;
        const sz = _starsSize[i];
        const pulse = 1 + Math.sin(nowTime * _starsTwinkleFreq[i] + _starsTwinklePhase[i]) * 0.06;
        ctx.globalAlpha = _starsAlpha[i] * pulse;
        ctx.fillRect(sx, sy, sz, sz);
      }
    }
  }
  ctx.globalAlpha = 1;
}

export function computeTailBackdropRect(screenW, screenH, camX, camY, zoom = 1, out = _tailRectScratch) {
  const safeZoom = (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0) ? zoom : 1;
  const camRelX = camX - ARENA_4_WORLD_W * 0.5;
  const camRelY = camY - ARENA_4_WORLD_H * 0.5;
  const maxShiftX = screenW * 0.045;
  const maxShiftY = screenH * 0.045;
  const vpShiftX = Math.max(-maxShiftX, Math.min(maxShiftX, -camRelX * BELT_VP_PARALLAX * safeZoom));
  const vpShiftY = Math.max(-maxShiftY, Math.min(maxShiftY, -camRelY * BELT_VP_PARALLAX * safeZoom));
  const vpX = screenW * BELT_VP_NORM_X + vpShiftX;
  const vpY = screenH * BELT_VP_NORM_Y + vpShiftY;

  // 0.78: optymalne dopasowanie liniowe do krzywej u^1.35 (blad <= ~20 px zamiast 43-219 px)
  const parSpan = (BELT_ROCK_MAX_PARALLAX - BELT_VP_PARALLAX) * 0.78;
  const nearX = screenW * BELT_NEAR_NORM_X - camRelX * parSpan * safeZoom;
  const nearY = screenH * BELT_NEAR_NORM_Y - camRelY * parSpan * safeZoom;

  const baseSpanX = (BELT_NEAR_NORM_X - BELT_VP_NORM_X) * screenW;
  const baseSpanY = (BELT_NEAR_NORM_Y - BELT_VP_NORM_Y) * screenH;
  let scaleX = baseSpanX !== 0 ? (nearX - vpX) / baseSpanX : 1;
  let scaleY = baseSpanY !== 0 ? (nearY - vpY) / baseSpanY : 1;
  scaleX = scaleX < 0.65 ? 0.65 : (scaleX > 1.65 ? 1.65 : scaleX);
  scaleY = scaleY < 0.65 ? 0.65 : (scaleY > 1.65 ? 1.65 : scaleY);

  out.w = screenW * scaleX;
  out.h = screenH * scaleY;
  out.x = vpX - BELT_VP_NORM_X * out.w;
  out.y = vpY - BELT_VP_NORM_Y * out.h;
  out.vpX = vpX;
  out.vpY = vpY;
  out.scaleX = scaleX;
  out.scaleY = scaleY;
  return out;
}

const _tailRectScratch = { x: 0, y: 0, w: 1280, h: 720, vpX: 0, vpY: 0, scaleX: 1, scaleY: 1 };

export function drawBeltTailBackdrop(ctx, screenW, screenH, camX, camY, zoom = 1) {
  if (!_tailCanvas || typeof ctx.drawImage !== 'function') return;
  const hasBackdrop = !!getSpaceBackdropImage();
  const rect = computeTailBackdropRect(screenW, screenH, camX, camY, zoom, _tailRectScratch);
  if (hasBackdrop) {
    ctx.globalAlpha = 0.36;
  }
  ctx.drawImage(_tailCanvas, rect.x, rect.y, rect.w, rect.h);
  if (hasBackdrop) {
    ctx.globalAlpha = 1;
  }
}

// Zachowany alias dla wstepnej kompatybilnosci wywolan (deleguje do miekkiego bufora 2.5D)
export function drawBeltDustRibbons(ctx, screenW = 1280, screenH = 720, camX = 0, camY = 0, zoom = 1) {
  drawBeltTailBackdrop(ctx, screenW, screenH, camX, camY, zoom);
}

function drawRockBucketPass(ctx, screenW, screenH, camX, camY, tMin, tMax, zoom = 1) {
  const debrisSheet = getDebrisRocksSheetImage();
  const useSpriteSheet = !!(debrisSheet && typeof ctx.drawImage === 'function');
  const cellW = useSpriteSheet ? (debrisSheet.naturalWidth / DEBRIS_SHEET_COLS) : 0;
  const cellH = useSpriteSheet ? (debrisSheet.naturalHeight / DEBRIS_SHEET_ROWS) : 0;

  for (let i = 0; i < BELT_DEPTH_ROCK_COUNT; i++) {
    const t = _rockT[i];
    if (t < tMin || t >= tMax) continue;

    computeBeltRockScreenState(i, screenW, screenH, camX, camY, _rockStateScratch, zoom);
    const sx = _rockStateScratch.x;
    const sy = _rockStateScratch.y;
    const rad = _rockStateScratch.radius;
    if (sx < -rad - 28 || sx > screenW + rad + 28 || sy < -rad - 28 || sy > screenH + rad + 28) {
      continue;
    }

    const fadeIn = t < 0.03 ? (t / 0.03) : 1;
    const fadeOut = t > 0.86 ? ((1 - t) / 0.14) : 1;
    const fade = fadeIn * fadeOut;
    if (fade <= 0.02) continue;

    const isFarTail = t >= 0.66;
    const band = _rockBand[i];
    const mat = _rockMaterial[i];
    // Bliski i sredni plan: pelne kryjace bryly (alpha = 1.0 * fade), daleki ogon lagodnie gasnie w mgle
    const baseAlpha = isFarTail ? (0.48 + (1 - (t - 0.66) / 0.34) * 0.44) : 1.0;
    ctx.globalAlpha = baseAlpha * fade;

    // Najdrobniejsze okruchy w dalekim ogonie (~1.5..2.4 px)
    if (rad <= 2.4) {
      ctx.fillStyle = isFarTail ? '#647690' : _matLitRim[mat][1];
      ctx.fillRect(sx - rad * 0.5, sy - rad * 0.5, rad, rad);
      continue;
    }

    const ang = _rockAngle[i];

    // Malowane bryly WebP (debris_rocks_sheet.webp 4x2 = 8 wariantow) - 1x szybki drawImage!
    // Dla najdrobniejszych skal (rad <= 4.5 px) pomijamy kosztowny save/translate/rotate/restore.
    if (useSpriteSheet) {
      const variant = i & 7;
      const col = variant & 3;
      const row = variant >> 2;
      const drawR = rad * 1.12;
      if (rad <= 4.5) {
        ctx.drawImage(
          debrisSheet,
          col * cellW,
          row * cellH,
          cellW,
          cellH,
          sx - drawR,
          sy - drawR,
          drawR * 2,
          drawR * 2
        );
      } else {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(ang);
        ctx.drawImage(
          debrisSheet,
          col * cellW,
          row * cellH,
          cellW,
          cellH,
          -drawR,
          -drawR,
          drawR * 2,
          drawR * 2
        );
        ctx.restore();
      }
      continue;
    }

    const c = Math.cos(ang) * rad;
    const sn = Math.sin(ang) * rad;
    const vc = _rockVertCount[i];
    const base = i * BELT_ROCK_MAX_VERTS;

    // 1. Projekcja wierzcholkow wielokata do bufora bez alokacji
    for (let v = 0; v < vc; v++) {
      const ux = _rockUnitX[base + v];
      const uy = _rockUnitY[base + v];
      _polyScreenX[v] = sx + ux * c - uy * sn;
      _polyScreenY[v] = sy + ux * sn + uy * c;
    }

    const matVariant = band === 3 ? 2 : (t >= 0.32 ? 1 : 0);
    const bodyCol = isFarTail ? _tailBody[t >= 0.80 ? 0 : 1] : _matBody[mat][matVariant];
    const shadowCol = isFarTail ? _tailShadow[t >= 0.80 ? 0 : 1] : _matShadow[mat][matVariant];
    const litRimCol = isFarTail ? _tailLitRim[t >= 0.80 ? 0 : 1] : _matLitRim[mat][matVariant];

    // 2. Pelna, kryjaca bryla skalna (zero pustych baniek)
    ctx.beginPath();
    ctx.moveTo(_polyScreenX[0], _polyScreenY[0]);
    for (let v = 1; v < vc; v++) {
      ctx.lineTo(_polyScreenX[v], _polyScreenY[v]);
    }
    ctx.closePath();
    ctx.fillStyle = bodyCol;
    ctx.fill();

    // 3. Ciemna strona cienia (faseta od strony przeciwnej do swiatla)
    if (rad >= 4.5) {
      let darkStart = -1;
      let darkLen = 0;
      let bestDot = -Infinity;
      let darkestIdx = 0;
      for (let v = 0; v < vc; v++) {
        const vx = _polyScreenX[v] - sx;
        const vy = _polyScreenY[v] - sy;
        // Najbardziej zacieniony wierzcholek (maksymalny rzut przeciwnie do swiatla)
        const shadowDot = -(vx * LIGHT_DIR_X + vy * LIGHT_DIR_Y);
        if (shadowDot > bestDot) {
          bestDot = shadowDot;
          darkestIdx = v;
        }
      }
      darkStart = (darkestIdx - 1 + vc) % vc;
      darkLen = (vc >> 1) + 1;

      const coreOffX = sx - LIGHT_DIR_X * (rad * 0.14);
      const coreOffY = sy - LIGHT_DIR_Y * (rad * 0.14);
      ctx.beginPath();
      ctx.moveTo(coreOffX, coreOffY);
      for (let k = 0; k < darkLen; k++) {
        const idx = (darkStart + k) % vc;
        ctx.lineTo(_polyScreenX[idx], _polyScreenY[idx]);
      }
      ctx.closePath();
      ctx.fillStyle = shadowCol;
      ctx.fill();
    }

    // 4. Wewnetrzna gran / zalamanie dla wiekszych bryl (laczy wizualnie z odlamkami i planetoidami)
    if (rad >= 11 && !isFarTail) {
      ctx.strokeStyle = _matRidge[mat][matVariant];
      ctx.lineWidth = rad >= 24 ? 1.6 : 1.1;
      ctx.beginPath();
      const m0 = 1;
      const m1 = vc >> 1;
      const m2 = vc - 2;
      ctx.moveTo(_polyScreenX[m0] * 0.62 + sx * 0.38, _polyScreenY[m0] * 0.62 + sy * 0.38);
      ctx.lineTo(_polyScreenX[m1] * 0.48 + sx * 0.52, _polyScreenY[m1] * 0.48 + sy * 0.52);
      ctx.lineTo(_polyScreenX[m2] * 0.60 + sx * 0.40, _polyScreenY[m2] * 0.60 + sy * 0.40);
      ctx.stroke();
    }

    // 5. Subtelna rozjasniona krawedz TYLKO od strony swiatla (zero pelnego niebieskiego konturu!)
    if (rad >= 3.8) {
      ctx.strokeStyle = litRimCol;
      ctx.lineWidth = rad >= 22 ? 1.5 : 1.05;
      ctx.beginPath();
      let litEdges = 0;
      for (let v = 0; v < vc; v++) {
        const nextV = (v + 1) % vc;
        const ex = _polyScreenX[nextV] - _polyScreenX[v];
        const ey = _polyScreenY[nextV] - _polyScreenY[v];
        const len = Math.sqrt(ex * ex + ey * ey) || 1;
        // Normalna zewnetrzna krawedzi (dla wielokata CW/CCW sprawdzamy znak wzgledem srodka)
        let nx = ey / len;
        let ny = -ex / len;
        const midX = (_polyScreenX[v] + _polyScreenX[nextV]) * 0.5 - sx;
        const midY = (_polyScreenY[v] + _polyScreenY[nextV]) * 0.5 - sy;
        if (nx * midX + ny * midY < 0) {
          nx = -nx;
          ny = -ny;
        }
        if (nx * LIGHT_DIR_X + ny * LIGHT_DIR_Y > 0.22) {
          ctx.moveTo(_polyScreenX[v], _polyScreenY[v]);
          ctx.lineTo(_polyScreenX[nextV], _polyScreenY[nextV]);
          litEdges++;
        }
      }
      if (litEdges > 0) {
        ctx.stroke();
      }
    }
  }
}

export function drawDepthBeltRiver(ctx, screenW, screenH, camX, camY, zoom = 1) {
  // Kolejnosc malarza (daleki ogon -> srodek -> bliskie sylwetki) bez alokacji sortowania
  drawRockBucketPass(ctx, screenW, screenH, camX, camY, 0.58, 1.01, zoom);
  drawRockBucketPass(ctx, screenW, screenH, camX, camY, 0.24, 0.58, zoom);
  drawRockBucketPass(ctx, screenW, screenH, camX, camY, 0.0, 0.24, zoom);
  ctx.globalAlpha = 1;
}

const _dustBucketAlphas = [0.08, 0.14, 0.22, 0.30];

export function drawSpaceDustRange(
  ctx,
  startIdx,
  endIdx,
  screenW,
  screenH,
  camX = ARENA_4_WORLD_W * 0.5,
  camY = ARENA_4_WORLD_H * 0.5,
  zoom = 1
) {
  if (endIdx <= startIdx) return;
  const safeZoom = (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0) ? zoom : 1;
  const canBatchRect = typeof ctx.beginPath === 'function' && typeof ctx.rect === 'function' && typeof ctx.fill === 'function';
  const canBatchPoly = typeof ctx.beginPath === 'function' && typeof ctx.moveTo === 'function' &&
    typeof ctx.lineTo === 'function' && typeof ctx.closePath === 'function' && typeof ctx.fill === 'function';

  // 1. Pojedyncza projekcja 3D na okruszek do prealokowanych tablic (0 alokacji, 0 Math.hypot)
  for (let i = startIdx; i < endIdx; i++) {
    const t = _dustT[i];
    if (t <= 0.008 || t >= 0.985) {
      _dustBucket[i] = -1;
      continue;
    }
    projectBeltPoint3D(t, _dustLane[i], _dustTSpeed[i], screenW, screenH, camX, camY, safeZoom, _dustScratch, false);
    const sx = _dustScratch.x;
    const sy = _dustScratch.y;
    if (sx < -6 || sx > screenW + 6 || sy < -6 || sy > screenH + 6) {
      _dustBucket[i] = -1;
      continue;
    }

    const scale = 0.055 + 0.945 * Math.pow(_dustScratch.u, 0.92);
    const fadeIn = t < 0.09 ? (t / 0.09) : 1;
    const fadeOut = t > 0.80 ? ((1 - t) / 0.20) : 1;
    const fade = fadeIn * fadeOut;

    let bucket;
    if (t < 0.09 || t > 0.86) bucket = 0;       // plynne wejscie / znikniecie w oddali (pyl)
    else if (t >= 0.58) bucket = 1;             // daleki ogon (pyl 0.8..1.3 px)
    else if (t >= 0.26) bucket = 2;             // sredni nurt (drobny zwir 1.1..1.9 px)
    else bucket = 3;                            // bliski plan (kanciaste okruszki 1.6..2.8 px)

    _dustBucket[i] = bucket;
    _dustSX[i] = sx;
    _dustSY[i] = sy;
    const rawSz = _dustSize[i] * (0.28 + 0.72 * scale) * (0.65 + 0.35 * fade);
    _dustSizeOut[i] = rawSz < 0.85 ? 0.85 : (rawSz > 2.8 ? 2.8 : rawSz);
  }

  // 2. Daleki pyl i sredni zwir: zbatchowane wypelnione drobiny (ZERO stroke!)
  for (let bucket = 0; bucket < 3; bucket++) {
    ctx.globalAlpha = _dustBucketAlphas[bucket];
    const maxSz = bucket === 0 ? 1.15 : (bucket === 1 ? 1.30 : 1.95);
    for (let tint = 0; tint < 3; tint++) {
      ctx.fillStyle = _dustColors[tint];
      if (canBatchRect) {
        ctx.beginPath();
        let anyInBatch = false;
        for (let i = startIdx; i < endIdx; i++) {
          if (_dustBucket[i] !== bucket || _dustTint[i] !== tint) continue;
          const sz = _dustSizeOut[i] > maxSz ? maxSz : _dustSizeOut[i];
          const w = sz;
          const h = bucket === 2 ? Math.max(0.85, sz * _dustAspect[i]) : sz;
          ctx.rect(_dustSX[i] - w * 0.5, _dustSY[i] - h * 0.5, w, h);
          anyInBatch = true;
        }
        if (anyInBatch) ctx.fill();
      } else {
        for (let i = startIdx; i < endIdx; i++) {
          if (_dustBucket[i] !== bucket || _dustTint[i] !== tint) continue;
          const sz = _dustSizeOut[i] > maxSz ? maxSz : _dustSizeOut[i];
          const w = sz;
          const h = bucket === 2 ? Math.max(0.85, sz * _dustAspect[i]) : sz;
          ctx.fillRect(_dustSX[i] - w * 0.5, _dustSY[i] - h * 0.5, w, h);
        }
      }
    }
  }

  // 3. Bliski plan: malutkie kanciaste okruszki kamienia (3-4 wierzcholki, 1 fill na odcien, ZERO stroke!)
  ctx.globalAlpha = _dustBucketAlphas[3];
  for (let tint = 0; tint < 3; tint++) {
    ctx.fillStyle = _dustColors[tint];
    if (canBatchPoly) {
      ctx.beginPath();
      let anyInBatch = false;
      for (let i = startIdx; i < endIdx; i++) {
        if (_dustBucket[i] !== 3 || _dustTint[i] !== tint) continue;
        const sx = _dustSX[i];
        const sy = _dustSY[i];
        const r = Math.max(0.8, _dustSizeOut[i] * 0.55);
        const asp = _dustAspect[i];
        const c = Math.cos(_dustRot[i]) * r;
        const sn = Math.sin(_dustRot[i]) * r;
        ctx.moveTo(sx + c, sy + sn);
        ctx.lineTo(sx - sn * asp, sy + c * asp);
        ctx.lineTo(sx - c * 0.88, sy - sn * 0.78);
        if ((i & 1) === 0) {
          ctx.lineTo(sx + sn * 0.76 * asp, sy - c * 0.86 * asp);
        }
        ctx.closePath();
        anyInBatch = true;
      }
      if (anyInBatch) ctx.fill();
    } else {
      for (let i = startIdx; i < endIdx; i++) {
        if (_dustBucket[i] !== 3 || _dustTint[i] !== tint) continue;
        const sz = Math.max(1.5, _dustSizeOut[i]);
        ctx.fillRect(_dustSX[i] - sz * 0.5, _dustSY[i] - sz * 0.5, sz, sz);
      }
    }
  }
  ctx.globalAlpha = 1;
}

export function drawBackgroundSpaceDust(
  ctx,
  screenW,
  screenH,
  camX = ARENA_4_WORLD_W * 0.5,
  camY = ARENA_4_WORLD_H * 0.5,
  zoom = 1
) {
  drawSpaceDustRange(ctx, 0, SPACE_DUST_COUNT, screenW, screenH, camX, camY, zoom);
}

// Zachowany bezpieczny no-op: cala pula zwiru/pylu plynie wylacznie w tle za planetoidami.
export function drawForegroundSpaceDust() {}

export function drawPlanetoidFlightWakes(ctx) {
  // Zbatchowane rysowanie (max 18 draw calls zamiast 132), paleta rzeki, max alpha <= 0.24
  for (let tier = 0; tier < 2; tier++) {
    const isHigh = tier === 1;
    // A. Krotkie, miekkie pasma pylu w osi nurtu rzeki ku (vpX, vpY)
    ctx.globalAlpha = isHigh ? 0.15 : 0.07;
    ctx.lineWidth = isHigh ? 1.45 : 1.0;
    for (let pIdx = 0; pIdx < 3; pIdx++) {
      const fdx = _planetoidFlowDx[pIdx];
      const fdy = _planetoidFlowDy[pIdx];
      ctx.strokeStyle = _wakeColors[pIdx];
      ctx.beginPath();
      let any = false;
      const base = pIdx * WAKES_PER_PLANETOID;
      for (let k = 0; k < WAKES_PER_PLANETOID; k++) {
        const i = base + k;
        const life = _wakeLife[i];
        if (life <= 0 || _wakeKind[i] !== 0) continue;
        const frac = life / (_wakeMaxLife[i] || 1);
        const env = (frac > 0.78 ? ((1 - frac) / 0.22) : 1) * (frac < 0.78 ? (frac / 0.78) * (frac / 0.78) : 1);
        if ((env >= 0.42) !== isHigh || env <= 0.04) continue;
        const len = _wakeLen[i] * (0.42 + frac * 0.58);
        const x = _wakeX[i];
        const y = _wakeY[i];
        ctx.moveTo(x, y);
        ctx.lineTo(x - fdx * len, y - fdy * len);
        any = true;
      }
      if (any) ctx.stroke();
    }
    // B. Drobne kamyki i ziarna pylu (wypelnione wielokaty / kwadraty)
    ctx.globalAlpha = isHigh ? 0.24 : 0.11;
    for (let pIdx = 0; pIdx < 3; pIdx++) {
      ctx.fillStyle = _wakePebbleColors[pIdx];
      ctx.beginPath();
      let any = false;
      const base = pIdx * WAKES_PER_PLANETOID;
      for (let k = 0; k < WAKES_PER_PLANETOID; k++) {
        const i = base + k;
        const life = _wakeLife[i];
        if (life <= 0 || _wakeKind[i] !== 1) continue;
        const frac = life / (_wakeMaxLife[i] || 1);
        const env = (frac > 0.78 ? ((1 - frac) / 0.22) : 1) * (frac < 0.78 ? (frac / 0.78) * (frac / 0.78) : 1);
        if ((env >= 0.42) !== isHigh || env <= 0.04) continue;
        const r = _wakeSize[i] * (0.55 + frac * 0.45);
        const c = Math.cos(_wakeRot[i]) * r;
        const sn = Math.sin(_wakeRot[i]) * r;
        const x = _wakeX[i];
        const y = _wakeY[i];
        ctx.moveTo(x + c, y + sn);
        ctx.lineTo(x - sn * 0.85, y + c * 0.85);
        ctx.lineTo(x - c * 0.92, y - sn * 0.72);
        ctx.lineTo(x + sn * 0.70, y - c * 0.90);
        ctx.closePath();
        any = true;
      }
      if (any) ctx.fill();
    }
    ctx.globalAlpha = isHigh ? 0.20 : 0.09;
    for (let pIdx = 0; pIdx < 3; pIdx++) {
      ctx.fillStyle = _wakeColors[pIdx];
      const base = pIdx * WAKES_PER_PLANETOID;
      for (let k = 0; k < WAKES_PER_PLANETOID; k++) {
        const i = base + k;
        const life = _wakeLife[i];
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
        const frac = life / (_spinDebMaxLife[i] || 1);
        if ((frac >= 0.45) !== isHigh) continue;
        const sz = _spinDebSize[i];
        ctx.fillRect(_spinDebX[i] - sz * 0.5, _spinDebY[i] - sz * 0.5, sz, sz);
      }
    }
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
    hasSpaceBackdrop: !!getSpaceBackdropImage(),
    hasDebrisRocksSheet: !!getDebrisRocksSheetImage(),
    hardRibbonPolyCount: 0,
    starCount: STAR_COUNT,
    maxStarParallax: _maxStarParallax,
    depthRockCount: BELT_DEPTH_ROCK_COUNT,
    intermediateBoulderCount: BELT_INTERMEDIATE_BOULDER_COUNT,
    nearHalfWRatio: BELT_NEAR_HALF_W_RATIO,
    opaqueFacetedRocks: true,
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
    dustMaxLane: SPACE_DUST_MAX_LANE,
    maxDustStreakPx: MAX_DUST_STREAK_PX,
    minRockTSpeed: _minRockTSpeed,
    maxRockTSpeed: _maxRockTSpeed,
    minDustTSpeed: _minDustTSpeed,
    maxDustTSpeed: _maxDustTSpeed,
    minDustSpeed: _minDustSpeed,
    maxDustSpeed: _maxDustSpeed,
    planetoidWakeCount: PLANETOID_WAKE_COUNT,
    wakesPerPlanetoid: WAKES_PER_PLANETOID
  };
}
