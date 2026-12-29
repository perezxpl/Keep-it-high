// =========================================================================
// ARENAS/ARENA4/BELTBACKGROUND.JS - 2.5D SMUGA PASA ASTEROIDOW Z OGONEM W GLEBI
// Czysty, 100% prealokowany renderer Canvas2D (0 shadowBlur > 0, 0 gradientow,
// 0 ctx.filter, 0 alokacji w draw).
// Formacja 3 planetoid leci w lewy dol (-0.96, +0.28), wiec w ukladzie kamery
// cale tlo, wstegi pylu, wielowarstwowa rzeka skal z (0.08..0.85), szybki pyl
// oraz ogony 3 planetoid dryfuja w strone prawego gornego rogu (+0.96, -0.28).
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
const BELT_STREAM_ANGLE = Math.atan2(BELT_STREAM_DY, BELT_STREAM_DX);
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
// WARSTWA 1: GLEBOKI KOSMOS (180 GWIAZD + 6 DALEKICH PASM MGLAWICOWYCH)
// =========================================================================
const STAR_COUNT = 180;
const _starsX = new Float32Array(STAR_COUNT);
const _starsY = new Float32Array(STAR_COUNT);
const _starsSize = new Float32Array(STAR_COUNT);
const _starsParallax = new Float32Array(STAR_COUNT);
const _starsDrift = new Float32Array(STAR_COUNT);
const _starsAlpha = new Float32Array(STAR_COUNT);
const _starsTint = new Uint8Array(STAR_COUNT); // 0=white, 1=cyan, 2=amber

(function initStarfield() {
  let seed = 133742;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < STAR_COUNT; i++) {
    const layer = i % 3;
    _starsX[i] = rand() * 2600;
    _starsY[i] = rand() * 1500;
    _starsSize[i] = layer === 0 ? 1.15 : (layer === 1 ? 1.75 : 2.35);
    _starsParallax[i] = layer === 0 ? 0.08 : (layer === 1 ? 0.18 : 0.30);
    _starsDrift[i] = layer === 0 ? 11 : (layer === 1 ? 26 : 48);
    _starsAlpha[i] = layer === 0 ? 0.30 : (layer === 1 ? 0.56 : 0.84);
    const r = rand();
    _starsTint[i] = r < 0.72 ? 0 : (r < 0.88 ? 1 : 2);
  }
})();

const _nebulaBands = [
  { x: 260,  y: 210, w: 720, h: 155, drift: 7,  par: 0.07, color: 'rgba(30, 58, 138, 0.075)' },
  { x: 980,  y: 520, w: 800, h: 185, drift: 10, par: 0.10, color: 'rgba(88, 28, 135, 0.065)' },
  { x: 1620, y: 240, w: 660, h: 145, drift: 8,  par: 0.08, color: 'rgba(14, 116, 144, 0.075)' },
  { x: 460,  y: 680, w: 740, h: 170, drift: 11, par: 0.11, color: 'rgba(124, 45, 18, 0.055)' },
  { x: 1260, y: 820, w: 620, h: 135, drift: 9,  par: 0.09, color: 'rgba(30, 64, 175, 0.065)' },
  { x: 1960, y: 560, w: 700, h: 155, drift: 12, par: 0.12, color: 'rgba(15, 118, 110, 0.055)' }
];

// =========================================================================
// WARSTWA 2: WSTEGA GLEBI PASA (4 NAKLADANE ZAKRZYWIONE WIELOKATY PYLU 2.5D)
// Szerokie na pierwszym planie w lewym dolnym rogu, zwezajace sie w daleki
// ogon w prawym gornym rogu (0 gradientow, 100% prealokacji).
// =========================================================================
const BELT_SPINE_START_X = -680;
const BELT_SPINE_START_Y = ARENA_4_WORLD_H - 120; // ~3480 (lewy dolny plan)
const BELT_SPINE_END_X = ARENA_4_WORLD_W + 760;   // ~7360 (prawy gorny ogon)
const BELT_SPINE_END_Y = 260;

function sampleBeltSpineX(s, curveAmp) {
  const baseX = BELT_SPINE_START_X + (BELT_SPINE_END_X - BELT_SPINE_START_X) * s;
  const bend = Math.sin(s * Math.PI * 1.15) * curveAmp;
  return baseX + BELT_PERP_X * bend;
}

function sampleBeltSpineY(s, curveAmp) {
  const baseY = BELT_SPINE_START_Y + (BELT_SPINE_END_Y - BELT_SPINE_START_Y) * s;
  const bend = Math.sin(s * Math.PI * 1.15) * curveAmp;
  return baseY + BELT_PERP_Y * bend;
}

const RIBBON_STATIONS = 10;
const RIBBON_DEFS = [
  { halfStart: 1980, halfEnd: 340, curveAmp: -220, latShift: 120,  color: 'rgba(24, 42, 74, 0.080)' },
  { halfStart: 1480, halfEnd: 235, curveAmp: -140, latShift: -65,  color: 'rgba(30, 58, 96, 0.070)' },
  { halfStart: 1020, halfEnd: 150, curveAmp: -180, latShift: 35,   color: 'rgba(56, 86, 118, 0.060)' },
  { halfStart: 640,  halfEnd: 88,  curveAmp: -110, latShift: -25,  color: 'rgba(130, 96, 72, 0.048)' }
];

// Prealokowane wielokaty dla 4 wsteg (kazda: 2 * RIBBON_STATIONS punktow zamknietych)
const _ribbonPolysX = [];
const _ribbonPolysY = [];
(function initBeltRibbons() {
  for (let r = 0; r < RIBBON_DEFS.length; r++) {
    const def = RIBBON_DEFS[r];
    const ptsCount = RIBBON_STATIONS * 2;
    const xs = new Float32Array(ptsCount);
    const ys = new Float32Array(ptsCount);
    for (let i = 0; i < RIBBON_STATIONS; i++) {
      const s = i / (RIBBON_STATIONS - 1);
      // Perspektywiczne zwezanie w strone prawego gornego ogona (nieliniowe)
      const taper = Math.pow(1 - s, 1.28);
      const halfW = def.halfEnd + (def.halfStart - def.halfEnd) * taper;
      const shift = def.latShift * (0.28 + 0.72 * taper);
      const cx = sampleBeltSpineX(s, def.curveAmp) + BELT_PERP_X * shift;
      const cy = sampleBeltSpineY(s, def.curveAmp) + BELT_PERP_Y * shift;
      // Gorna krawedz (idzie od s=0 do s=1)
      xs[i] = cx - BELT_PERP_X * halfW;
      ys[i] = cy - BELT_PERP_Y * halfW;
      // Dolna krawedz (wraca od s=1 do s=0)
      const revIdx = ptsCount - 1 - i;
      xs[revIdx] = cx + BELT_PERP_X * halfW;
      ys[revIdx] = cy + BELT_PERP_Y * halfW;
    }
    _ribbonPolysX.push(xs);
    _ribbonPolysY.push(ys);
  }
})();

// =========================================================================
// WARSTWA 3: WIELOWARSTWOWY STRUMIEN GLEBI z (78 SKAL I OKRUCHOW z=0.08..0.85)
// Posortowane od najmniejszego z (gleboko w ogonie) do najblizszego z=0.85.
// =========================================================================
export const BELT_DEPTH_ROCK_COUNT = 78;
const BELT_ROCK_MAX_VERTS = 8;
const _rockZ = new Float32Array(BELT_DEPTH_ROCK_COUNT);
const _rockS = new Float32Array(BELT_DEPTH_ROCK_COUNT);
const _rockU = new Float32Array(BELT_DEPTH_ROCK_COUNT);       // [-1..1] wzgledem szerokosci korytarza
const _rockSSpeed = new Float32Array(BELT_DEPTH_ROCK_COUNT);  // tempo dryfu po osi s (0..1)
const _rockBaseR = new Float32Array(BELT_DEPTH_ROCK_COUNT);
const _rockAngle = new Float32Array(BELT_DEPTH_ROCK_COUNT);
const _rockSpin = new Float32Array(BELT_DEPTH_ROCK_COUNT);
const _rockVertCount = new Uint8Array(BELT_DEPTH_ROCK_COUNT);
const _rockTier = new Uint8Array(BELT_DEPTH_ROCK_COUNT);      // 0..4 (najdalsze -> najblizsze)
const _rockUnitX = new Float32Array(BELT_DEPTH_ROCK_COUNT * BELT_ROCK_MAX_VERTS);
const _rockUnitY = new Float32Array(BELT_DEPTH_ROCK_COUNT * BELT_ROCK_MAX_VERTS);

// Palety od najdalszego, chlodnego ogona (tier 0) do najblizszych brylek tła (tier 4)
const _rockFills   = ['#0a101d', '#0e1626', '#131d30', '#192438', '#202d44'];
const _rockStrokes = ['#121d31', '#1a2740', '#233352', '#2d4061', '#3b5075'];
const _rockAlphas  = [0.46, 0.58, 0.72, 0.84, 0.94];

(function initDepthBeltRocks() {
  let seed = 918273;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Tworzymy z posortowane rosnaco (painter's order: dalekie -> bliskie)
  for (let i = 0; i < BELT_DEPTH_ROCK_COUNT; i++) {
    const frac = i / (BELT_DEPTH_ROCK_COUNT - 1);
    // Gestosc lekko wyzsza w glebi ogona (0.08..0.85)
    const z = 0.08 + Math.pow(frac, 1.15) * 0.77;
    _rockZ[i] = z;
    _rockS[i] = rand();
    // Rozklad bardziej skupiony przy osi pasa (trojkatny)
    _rockU[i] = (rand() - rand());
    // Predkosc dryfu rosnie z z (~28..215 px/s po osi 8040 px -> sSpeed ~0.0035..0.027 /s)
    const worldSpeed = 28 + z * 185 + rand() * 24;
    _rockSSpeed[i] = worldSpeed / 8200;
    _rockBaseR[i] = (14 + z * 68) * (0.68 + rand() * 0.52);
    _rockAngle[i] = rand() * Math.PI * 2;
    _rockSpin[i] = (rand() - 0.5) * (0.14 + z * 0.42);
    const tier = Math.min(4, Math.floor(((z - 0.08) / 0.77) * 5));
    _rockTier[i] = tier;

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
})();

// =========================================================================
// WARSTWA 4: SZYBKI PYL KOSMICZNY (64 SMUGI) - WYRAZNIE SZYBSZY NIZ ODLAMKI
// =========================================================================
const SPACE_DUST_COUNT = 64;
const SPACE_DUST_BG_SPLIT = 44; // 0..43 za planetoidami, 44..63 ultra-subtelne z przodu
const _dustX = new Float32Array(SPACE_DUST_COUNT);
const _dustY = new Float32Array(SPACE_DUST_COUNT);
const _dustSpeed = new Float32Array(SPACE_DUST_COUNT);
const _dustLen = new Float32Array(SPACE_DUST_COUNT);
const _dustAlpha = new Float32Array(SPACE_DUST_COUNT);
const _dustWidth = new Float32Array(SPACE_DUST_COUNT);
const _dustTint = new Uint8Array(SPACE_DUST_COUNT);
const _dustColors = ['#cbd5e1', '#7dd3fc', '#d6b892'];

let _minDustSpeed = Infinity;
(function initSpaceDust() {
  let seed = 420911;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < SPACE_DUST_COUNT; i++) {
    const isFg = i >= SPACE_DUST_BG_SPLIT;
    _dustX[i] = rand() * (ARENA_4_WORLD_W + 700) - 350;
    _dustY[i] = rand() * (ARENA_4_WORLD_H + 600) - 300;
    const spd = isFg ? (680 + rand() * 260) : (480 + rand() * 310);
    _dustSpeed[i] = spd;
    if (spd < _minDustSpeed) _minDustSpeed = spd;
    _dustLen[i] = isFg ? (28 + rand() * 30) : (18 + rand() * 30);
    _dustAlpha[i] = isFg ? (0.07 + rand() * 0.08) : (0.10 + rand() * 0.13);
    _dustWidth[i] = isFg ? 1.15 : (0.95 + rand() * 0.55);
    const t = rand();
    _dustTint[i] = t < 0.65 ? 0 : (t < 0.85 ? 1 : 2);
  }
})();

// =========================================================================
// WARSTWA 5: OGONY 3 PLANETOID (60 SMUG/OKRUCHOW) + PYL Z OBROTU (48 SLOTOW)
// Smugi odrywaja sie z tylnej (PRAWEJ-GORNEJ) krawedzi planetoid ku (+0.96, -0.28).
// =========================================================================
const WAKES_PER_PLANETOID = 20;
const PLANETOID_WAKE_COUNT = WAKES_PER_PLANETOID * 3;
const _wakeX = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeY = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeVx = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeVy = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeLife = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeMaxLife = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeSize = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeLen = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeKind = new Uint8Array(PLANETOID_WAKE_COUNT);
const _wakePlanetoidIdx = new Uint8Array(PLANETOID_WAKE_COUNT);
const _wakeColors = ['#64748b', '#a8896c', '#6b7fa0'];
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
  let pickX = ps.cx + BELT_STREAM_DX * ps.radius * 0.74;
  let pickY = ps.cy + BELT_STREAM_DY * ps.radius * 0.74;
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
      if (dot > ps.radius * 0.12) {
        const nextV = poly[(startV + k + 1) % n];
        const frac = nextBgRand();
        pickX = v.x + (nextV.x - v.x) * frac;
        pickY = v.y + (nextV.y - v.y) * frac;
        found = true;
        break;
      }
    }
  }

  const speed = 215 + nextBgRand() * 195;
  const rx = pickX - ps.cx;
  const ry = pickY - ps.cy;
  const tangVx = -ps.angularVelocity * ry * 0.25;
  const tangVy = ps.angularVelocity * rx * 0.25;
  const spread = (nextBgRand() - 0.5) * 32;

  const maxLife = 0.85 + nextBgRand() * 1.05;
  const initAge = staggerLife ? (nextBgRand() * maxLife) : 0;

  _wakeVx[slot] = BELT_STREAM_DX * speed + BELT_PERP_X * spread + tangVx;
  _wakeVy[slot] = BELT_STREAM_DY * speed + BELT_PERP_Y * spread + tangVy;
  _wakeX[slot] = pickX + _wakeVx[slot] * initAge;
  _wakeY[slot] = pickY + _wakeVy[slot] * initAge;
  _wakeMaxLife[slot] = maxLife;
  _wakeLife[slot] = maxLife - initAge;
  _wakeKind[slot] = nextBgRand() < 0.36 ? 1 : 0;
  _wakeSize[slot] = _wakeKind[slot] === 1 ? (2.0 + nextBgRand() * 2.4) : (1.1 + nextBgRand() * 0.85);
  _wakeLen[slot] = 18 + nextBgRand() * 32;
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
  _spinDebVx[slot] = tangVx * 0.45 + outX * (18 + nextBgRand() * 34) + BELT_STREAM_DX * 95;
  _spinDebVy[slot] = tangVy * 0.45 + outY * (18 + nextBgRand() * 34) + BELT_STREAM_DY * 95 + 18;
  _spinDebMaxLife[slot] = 0.55 + nextBgRand() * 0.55;
  _spinDebLife[slot] = _spinDebMaxLife[slot];
  _spinDebSize[slot] = 1.8 + nextBgRand() * 2.6;
  _spinDebPIdx[slot] = pIdx;
}

export function resetBeltBackground() {
  _wakesInitialized = false;
  _lastStepTime = -1;
  _spinDebCursor = 0;
  for (let i = 0; i < SPIN_DEBRIS_COUNT; i++) {
    _spinDebLife[i] = 0;
  }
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
    if (raw > 0 && raw < 0.12) {
      dt = raw;
    } else if (raw === 0) {
      dt = 1 / 60;
    }
  }
  _lastStepTime = nowTime;

  // 1. Wielowarstwowa rzeka asteroidow z (od lewego dolu s=0 ku prawemu gornemu ogonowi s=1)
  for (let i = 0; i < BELT_DEPTH_ROCK_COUNT; i++) {
    let s = _rockS[i] + _rockSSpeed[i] * dt;
    if (s > 1) s -= 1;
    _rockS[i] = s;
    _rockAngle[i] += _rockSpin[i] * dt;
  }

  // 2. Szybki pyl kosmiczny i mikrometeory w kierunku (+0.96, -0.28)
  const dMinX = -320;
  const dMaxX = ARENA_4_WORLD_W + 320;
  const dSpanX = dMaxX - dMinX;
  const dMinY = -280;
  const dMaxY = ARENA_4_WORLD_H + 280;
  const dSpanY = dMaxY - dMinY;
  for (let i = 0; i < SPACE_DUST_COUNT; i++) {
    const spd = _dustSpeed[i];
    let x = _dustX[i] + BELT_STREAM_DX * spd * dt;
    let y = _dustY[i] + BELT_STREAM_DY * spd * dt;
    if (x < dMinX) x += dSpanX;
    else if (x > dMaxX) x -= dSpanX;
    if (y < dMinY) y += dSpanY;
    else if (y > dMaxY) y -= dSpanY;
    _dustX[i] = x;
    _dustY[i] = y;
  }

  // 3. Ogony 3 planetoid
  for (let i = 0; i < PLANETOID_WAKE_COUNT; i++) {
    _wakeLife[i] -= dt;
    if (_wakeLife[i] <= 0) {
      respawnWakeSlot(i, (i / WAKES_PER_PLANETOID) | 0, false);
    } else {
      _wakeX[i] += _wakeVx[i] * dt;
      _wakeY[i] += _wakeVy[i] * dt;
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

export function drawScreenSpaceCosmos(ctx, viewW, viewH, camX, camY, zoom, nowTime) {
  // 1. Gleboka czern kosmosu
  ctx.fillStyle = '#050912';
  ctx.fillRect(0, 0, viewW, viewH);

  // 2. Dalekie pasma mglawicowe dryfujace ku (+0.96, -0.28)
  const nbSpanW = viewW + 960;
  const nbSpanH = viewH + 560;
  for (let i = 0; i < _nebulaBands.length; i++) {
    const nb = _nebulaBands[i];
    let sx = nb.x - camX * nb.par + BELT_STREAM_DX * nb.drift * nowTime;
    let sy = nb.y - camY * nb.par + BELT_STREAM_DY * nb.drift * nowTime;
    sx = ((sx % nbSpanW) + nbSpanW) % nbSpanW - 480;
    sy = ((sy % nbSpanH) + nbSpanH) % nbSpanH - 280;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(BELT_STREAM_ANGLE);
    ctx.fillStyle = nb.color;
    ctx.fillRect(-nb.w * 0.5, -nb.h * 0.5, nb.w, nb.h);
    ctx.restore();
  }

  // 3. Gwiazdy na 3 warstwach paralaksy dryfujace ku (+0.96, -0.28)
  const stSpanW = viewW + 60;
  const stSpanH = viewH + 60;
  const zoomScale = 0.65 + zoom * 0.35;
  for (let tint = 0; tint < 3; tint++) {
    ctx.fillStyle = tint === 0 ? '#e2e8f0' : (tint === 1 ? '#7dd3fc' : '#fcd34d');
    for (let i = 0; i < STAR_COUNT; i++) {
      if (_starsTint[i] !== tint) continue;
      const par = _starsParallax[i];
      const drift = _starsDrift[i];
      let sx = (_starsX[i] - camX * par + BELT_STREAM_DX * drift * nowTime) * zoomScale;
      let sy = (_starsY[i] - camY * par + BELT_STREAM_DY * drift * nowTime) * zoomScale;
      sx = ((sx % stSpanW) + stSpanW) % stSpanW - 30;
      sy = ((sy % stSpanH) + stSpanH) % stSpanH - 30;
      const sz = _starsSize[i];
      ctx.globalAlpha = _starsAlpha[i];
      ctx.fillRect(sx, sy, sz, sz);
    }
  }
  ctx.globalAlpha = 1;
}

export function drawBeltDustRibbons(ctx) {
  for (let r = 0; r < RIBBON_DEFS.length; r++) {
    const xs = _ribbonPolysX[r];
    const ys = _ribbonPolysY[r];
    const len = xs.length;
    ctx.fillStyle = RIBBON_DEFS[r].color;
    ctx.beginPath();
    ctx.moveTo(xs[0], ys[0]);
    for (let i = 1; i < len; i++) {
      ctx.lineTo(xs[i], ys[i]);
    }
    ctx.closePath();
    ctx.fill();
  }
}

export function drawDepthBeltRiver(ctx) {
  for (let i = 0; i < BELT_DEPTH_ROCK_COUNT; i++) {
    const z = _rockZ[i];
    const s = _rockS[i];
    const u = _rockU[i];

    // Perspektywiczny lejek 2.5D: szeroki w lewym dolnym rogu (s=0, duze z),
    // wyraznie zwezajacy sie w daleki ogon w prawym gornym rogu (s=1, male z)
    const taper = Math.pow(1 - s, 1.18);
    const depthWidth = 340 + z * 1680;
    const corridorHalfW = depthWidth * (0.16 + 0.84 * taper);
    const spineX = sampleBeltSpineX(s, -160 * (0.35 + 0.65 * z));
    const spineY = sampleBeltSpineY(s, -160 * (0.35 + 0.65 * z));
    const wx = spineX + BELT_PERP_X * (u * corridorHalfW);
    const wy = spineY + BELT_PERP_Y * (u * corridorHalfW);

    // Skala skaly maleje w glab ogona (im dalej w s i im mniejsze z, tym drobniejsza)
    const perspScale = 0.42 + 0.58 * (0.28 + 0.72 * taper);
    const rad = _rockBaseR[i] * perspScale;

    const ang = _rockAngle[i];
    const c = Math.cos(ang) * rad;
    const sn = Math.sin(ang) * rad;
    const vc = _rockVertCount[i];
    const base = i * BELT_ROCK_MAX_VERTS;
    const tier = _rockTier[i];

    ctx.globalAlpha = _rockAlphas[tier] * (0.58 + 0.42 * taper);
    ctx.beginPath();
    ctx.moveTo(
      wx + _rockUnitX[base] * c - _rockUnitY[base] * sn,
      wy + _rockUnitX[base] * sn + _rockUnitY[base] * c
    );
    for (let v = 1; v < vc; v++) {
      const ux = _rockUnitX[base + v];
      const uy = _rockUnitY[base + v];
      ctx.lineTo(wx + ux * c - uy * sn, wy + ux * sn + uy * c);
    }
    ctx.closePath();
    ctx.fillStyle = _rockFills[tier];
    ctx.fill();
    ctx.strokeStyle = _rockStrokes[tier];
    ctx.lineWidth = tier >= 3 ? 1.5 : 1.0;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function drawSpaceDustRange(ctx, startIdx, endIdx) {
  for (let tint = 0; tint < 3; tint++) {
    ctx.strokeStyle = _dustColors[tint];
    for (let i = startIdx; i < endIdx; i++) {
      if (_dustTint[i] !== tint) continue;
      const x = _dustX[i];
      const y = _dustY[i];
      const len = _dustLen[i];
      ctx.globalAlpha = _dustAlpha[i];
      ctx.lineWidth = _dustWidth[i];
      ctx.beginPath();
      ctx.moveTo(x, y);
      // Smuga ciagnie sie za ruchem (+0.96, -0.28)
      ctx.lineTo(x - BELT_STREAM_DX * len, y - BELT_STREAM_DY * len);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

export function drawBackgroundSpaceDust(ctx) {
  drawSpaceDustRange(ctx, 0, SPACE_DUST_BG_SPLIT);
}

export function drawForegroundSpaceDust(ctx) {
  drawSpaceDustRange(ctx, SPACE_DUST_BG_SPLIT, SPACE_DUST_COUNT);
}

export function drawPlanetoidFlightWakes(ctx) {
  for (let i = 0; i < PLANETOID_WAKE_COUNT; i++) {
    const life = _wakeLife[i];
    if (life <= 0) continue;
    const maxL = _wakeMaxLife[i] || 1;
    const frac = life / maxL;
    const alpha = (frac > 0.85 ? ((1 - frac) / 0.15) : frac) * 0.36;
    if (alpha <= 0.01) continue;

    const x = _wakeX[i];
    const y = _wakeY[i];
    const pIdx = _wakePlanetoidIdx[i];
    if (_wakeKind[i] === 1) {
      const sz = _wakeSize[i];
      ctx.globalAlpha = alpha * 1.15;
      ctx.fillStyle = _wakeColors[pIdx];
      ctx.fillRect(x - sz * 0.5, y - sz * 0.5, sz, sz);
    } else {
      const len = _wakeLen[i] * (0.55 + frac * 0.45);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = _wakeColors[pIdx];
      ctx.lineWidth = _wakeSize[i];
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

export function getBeltBackgroundStats() {
  return {
    streamDx: BELT_STREAM_DX,
    streamDy: BELT_STREAM_DY,
    ribbonCount: RIBBON_DEFS.length,
    depthRockCount: BELT_DEPTH_ROCK_COUNT,
    spaceDustCount: SPACE_DUST_COUNT,
    minDustSpeed: _minDustSpeed,
    planetoidWakeCount: PLANETOID_WAKE_COUNT
  };
}
