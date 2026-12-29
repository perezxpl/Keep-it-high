// =========================================================================
// ARENAS/ARENA4/RENDERER.JS - PROTOTYPOWY RENDERER CANVAS2D (ETAP 1.5)
// 100% prealokowany, bezalokacyjny renderer przekroju (cutaway) 3 planetoid:
// - 4-warstwowy efekt ciaglego lotu calej formacji przez pas kosmiczny:
//   1) gleboki kosmos (dryf gwiazd + pasma mglawicowe)
//   2) pas asteroidow w tle (16 obracajacych sie skal za planetoidami)
//   3) ped pylu kosmicznego i mikrometeorow (54 smugi, niska alfa)
//   4) slad lotu na 3 planetoidach (54 smugi/okruchy z tylnych krawedzi skal)
// - organiczne jaskinie/szczeliny + oszczedne wregi (szkielet 1:1 pod WebP)
// - wielostopniowe smugi silnikow korekcyjnych, sypiacy sie pyl przy obrocie
//   i subtelna wibracja przy rozruchu momentu obrotowego.
// ZERO shadowBlur > 0, ZERO gradientow, ZERO ctx.filter, ZERO alokacji w draw.
// ZERO EMOJIS.
// =========================================================================

import {
  ARENA_4_WORLD_W,
  ARENA_4_WORLD_H,
  ARENA_4_ABYSS_DEATH_Y
} from './layout.js';
import { planetoidStates } from './planetoidPhysics.js';
import {
  orbitalControlState,
  orbitalProjectiles,
  orbitalBeams
} from './planetoidStrike.js';
import { arena4State } from './state.js';

// Spójny wektor ciaglego lotu: formacja leci lekko w gore-prawo (+0.96, -0.28),
// wiec caly kosmos, tlo, pyl i slady splywaja przeciwnie (-0.96, +0.28).
const FLIGHT_STREAM_DX = -0.96;
const FLIGHT_STREAM_DY = 0.28;
const FLIGHT_ANGLE = Math.atan2(FLIGHT_STREAM_DY, FLIGHT_STREAM_DX);

// Deterministyczny generator PRNG (uzywany w inicjalizacji i zero-alloc respawnach)
let _fxSeed = 0x51a7f319;
function nextFxRand() {
  _fxSeed = (Math.imul(_fxSeed, 1664525) + 1013904223) >>> 0;
  return _fxSeed / 4294967296;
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
    _starsX[i] = rand() * 2400;
    _starsY[i] = rand() * 1400;
    _starsSize[i] = layer === 0 ? 1.15 : (layer === 1 ? 1.75 : 2.35);
    _starsParallax[i] = layer === 0 ? 0.09 : (layer === 1 ? 0.20 : 0.34);
    _starsDrift[i] = layer === 0 ? 10 : (layer === 1 ? 24 : 44);
    _starsAlpha[i] = layer === 0 ? 0.32 : (layer === 1 ? 0.58 : 0.85);
    const r = rand();
    _starsTint[i] = r < 0.72 ? 0 : (r < 0.88 ? 1 : 2);
  }
})();

// 6 dalekich pasm mglawicowych (plaskie obrocone wstegi, 0 gradientow)
const _nebulaBands = [
  { x: 240,  y: 190, w: 680, h: 150, drift: 7,  par: 0.08, color: 'rgba(30, 58, 138, 0.08)' },
  { x: 960,  y: 480, w: 760, h: 180, drift: 10, par: 0.11, color: 'rgba(88, 28, 135, 0.07)' },
  { x: 1580, y: 260, w: 620, h: 140, drift: 8,  par: 0.09, color: 'rgba(14, 116, 144, 0.08)' },
  { x: 420,  y: 640, w: 700, h: 165, drift: 11, par: 0.12, color: 'rgba(124, 45, 18, 0.06)' },
  { x: 1220, y: 780, w: 590, h: 130, drift: 9,  par: 0.10, color: 'rgba(30, 64, 175, 0.07)' },
  { x: 1920, y: 540, w: 660, h: 150, drift: 12, par: 0.13, color: 'rgba(15, 118, 110, 0.06)' }
];

// =========================================================================
// WARSTWA 2: PAS ASTEROIDOW W TLE (16 PREALOKOWANYCH NIEREGULARNYCH SKAL)
// =========================================================================
const BG_ASTEROID_COUNT = 16;
const BG_AST_MAX_VERTS = 9;
const _bgAstX = new Float32Array(BG_ASTEROID_COUNT);
const _bgAstY = new Float32Array(BG_ASTEROID_COUNT);
const _bgAstSpeed = new Float32Array(BG_ASTEROID_COUNT);
const _bgAstAngle = new Float32Array(BG_ASTEROID_COUNT);
const _bgAstSpin = new Float32Array(BG_ASTEROID_COUNT);
const _bgAstRadius = new Float32Array(BG_ASTEROID_COUNT);
const _bgAstVertCount = new Uint8Array(BG_ASTEROID_COUNT);
const _bgAstShade = new Uint8Array(BG_ASTEROID_COUNT);
const _bgAstVertX = new Float32Array(BG_ASTEROID_COUNT * BG_AST_MAX_VERTS);
const _bgAstVertY = new Float32Array(BG_ASTEROID_COUNT * BG_AST_MAX_VERTS);
const _bgAstFills = ['#0f1727', '#141d2e', '#1a2334'];
const _bgAstStrokes = ['#1f2d46', '#283651', '#31405c'];

(function initBackgroundAsteroids() {
  let seed = 884217;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < BG_ASTEROID_COUNT; i++) {
    const tier = i % 3; // 0=daleki, 1=sredni, 2=blizszy (wciaz za grywalnymi planetoidami)
    const r = tier === 0 ? (28 + rand() * 30) : (tier === 1 ? (52 + rand() * 36) : (78 + rand() * 44));
    _bgAstX[i] = rand() * (ARENA_4_WORLD_W + 800) - 400;
    _bgAstY[i] = rand() * (ARENA_4_WORLD_H + 600) - 300;
    _bgAstSpeed[i] = tier === 0 ? (62 + rand() * 28) : (tier === 1 ? (105 + rand() * 38) : (148 + rand() * 45));
    _bgAstAngle[i] = rand() * Math.PI * 2;
    _bgAstSpin[i] = (rand() - 0.5) * (tier === 2 ? 0.42 : 0.24);
    _bgAstRadius[i] = r;
    _bgAstShade[i] = tier;
    const vc = 7 + (i % 3); // 7..9 wierzcholkow
    _bgAstVertCount[i] = vc;
    const base = i * BG_AST_MAX_VERTS;
    for (let v = 0; v < vc; v++) {
      const a = (v / vc) * Math.PI * 2 + (rand() - 0.5) * 0.28;
      const rad = r * (0.68 + rand() * 0.34);
      _bgAstVertX[base + v] = Math.cos(a) * rad;
      _bgAstVertY[base + v] = Math.sin(a) * rad;
    }
  }
})();

// =========================================================================
// WARSTWA 3: PED PYLU KOSMICZNEGO I MIKROMETEOROW (54 PREALOKOWANE SMUGI)
// =========================================================================
const SPACE_DUST_COUNT = 54;
const SPACE_DUST_BG_SPLIT = 38; // 0..37 w tle, 38..53 ultra-subtelne przed planetoidami
const _dustX = new Float32Array(SPACE_DUST_COUNT);
const _dustY = new Float32Array(SPACE_DUST_COUNT);
const _dustSpeed = new Float32Array(SPACE_DUST_COUNT);
const _dustLen = new Float32Array(SPACE_DUST_COUNT);
const _dustAlpha = new Float32Array(SPACE_DUST_COUNT);
const _dustWidth = new Float32Array(SPACE_DUST_COUNT);
const _dustTint = new Uint8Array(SPACE_DUST_COUNT); // 0=slate-white, 1=pale-cyan, 2=warm-dust

(function initSpaceDust() {
  let seed = 420911;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < SPACE_DUST_COUNT; i++) {
    const isFg = i >= SPACE_DUST_BG_SPLIT;
    _dustX[i] = rand() * (ARENA_4_WORLD_W + 600) - 300;
    _dustY[i] = rand() * (ARENA_4_WORLD_H + 500) - 250;
    _dustSpeed[i] = isFg ? (660 + rand() * 240) : (410 + rand() * 290);
    _dustLen[i] = isFg ? (26 + rand() * 28) : (16 + rand() * 28);
    _dustAlpha[i] = isFg ? (0.08 + rand() * 0.08) : (0.10 + rand() * 0.13);
    _dustWidth[i] = isFg ? 1.15 : (0.95 + rand() * 0.55);
    const t = rand();
    _dustTint[i] = t < 0.65 ? 0 : (t < 0.85 ? 1 : 2);
  }
})();

// =========================================================================
// WARSTWA 4: SLAD LOTU Z TYLNYCH KRAWEDZI 3 PLANETOID (54 PREALOKOWANE SMUGI/OKRUCHY)
// =========================================================================
const WAKES_PER_PLANETOID = 18;
const PLANETOID_WAKE_COUNT = WAKES_PER_PLANETOID * 3;
const _wakeX = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeY = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeVx = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeVy = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeLife = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeMaxLife = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeSize = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeLen = new Float32Array(PLANETOID_WAKE_COUNT);
const _wakeKind = new Uint8Array(PLANETOID_WAKE_COUNT); // 0=smuga pylu, 1=drobny okruch
const _wakePlanetoidIdx = new Uint8Array(PLANETOID_WAKE_COUNT);
let _wakesInitialized = false;

// =========================================================================
// PULA OKRUCHOW / PYLU SYPIACEGO SIE PRZY PRZYSPIESZANIU KATOWYM (48 SLOTOW)
// =========================================================================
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

const _dashArc = [8, 6];
const _dashRail = [6, 5];
const _dashEmpty = [];
const _dustColors = ['#cbd5e1', '#7dd3fc', '#d6b892'];
const _wakeColors = ['#64748b', '#a8896c', '#6b7fa0'];

let _lastStepTime = -1;
let _fallbackTime = 0;

export function preloadArena4Backdrop() {
  // Etap 1.5: czysty prototyp Canvas2D bez ladowania nowych grafik WebP/PNG
}

export function getArena4LayerImages() {
  return null;
}

function respawnWakeSlot(slot, pIdx, staggerLife) {
  const ps = planetoidStates[pIdx];
  _wakePlanetoidIdx[slot] = pIdx;
  if (!ps || !Array.isArray(ps.platforms) || ps.platforms.length === 0) {
    _wakeLife[slot] = 0;
    return;
  }

  // Wybierz losowy obrocony wierzcholek na tylnej (zgodnej z wektorem splywu) krawedzi planetoidy
  const plats = ps.platforms;
  let pickX = ps.cx + FLIGHT_STREAM_DX * ps.radius * 0.72;
  let pickY = ps.cy + FLIGHT_STREAM_DY * ps.radius * 0.72;
  let found = false;

  const startPlat = (slot + ((nextFxRand() * plats.length) | 0)) % plats.length;
  for (let attempt = 0; attempt < plats.length && !found; attempt++) {
    const plat = plats[(startPlat + attempt) % plats.length];
    if (!plat || !plat.isClosedPolygon || !Array.isArray(plat.polygon)) continue;
    const poly = plat.polygon;
    const n = poly.length;
    const startV = (nextFxRand() * n) | 0;
    for (let k = 0; k < n; k++) {
      const v = poly[(startV + k) % n];
      const rx = v.x - ps.cx;
      const ry = v.y - ps.cy;
      const dot = rx * FLIGHT_STREAM_DX + ry * FLIGHT_STREAM_DY;
      if (dot > ps.radius * 0.12) {
        const nextV = poly[(startV + k + 1) % n];
        const frac = nextFxRand();
        pickX = v.x + (nextV.x - v.x) * frac;
        pickY = v.y + (nextV.y - v.y) * frac;
        found = true;
        break;
      }
    }
  }

  const speed = 185 + nextFxRand() * 175;
  const rx = pickX - ps.cx;
  const ry = pickY - ps.cy;
  const tangVx = -ps.angularVelocity * ry * 0.25;
  const tangVy = ps.angularVelocity * rx * 0.25;
  const spread = (nextFxRand() - 0.5) * 28;
  const perpX = -FLIGHT_STREAM_DY;
  const perpY = FLIGHT_STREAM_DX;

  const maxLife = 0.75 + nextFxRand() * 0.95;
  const initAge = staggerLife ? (nextFxRand() * maxLife) : 0;

  _wakeVx[slot] = FLIGHT_STREAM_DX * speed + perpX * spread + tangVx;
  _wakeVy[slot] = FLIGHT_STREAM_DY * speed + perpY * spread + tangVy;
  _wakeX[slot] = pickX + _wakeVx[slot] * initAge;
  _wakeY[slot] = pickY + _wakeVy[slot] * initAge;
  _wakeMaxLife[slot] = maxLife;
  _wakeLife[slot] = maxLife - initAge;
  _wakeKind[slot] = nextFxRand() < 0.36 ? 1 : 0;
  _wakeSize[slot] = _wakeKind[slot] === 1 ? (1.8 + nextFxRand() * 2.2) : (1.0 + nextFxRand() * 0.7);
  _wakeLen[slot] = 14 + nextFxRand() * 26;
}

function emitSpinDebrisFromPlanetoid(ps, pIdx) {
  const plats = ps.platforms;
  if (!Array.isArray(plats) || plats.length === 0) return;
  const pPick = plats[(nextFxRand() * plats.length) | 0];
  if (!pPick || !pPick.isClosedPolygon || !Array.isArray(pPick.polygon) || pPick.polygon.length < 3) return;
  const poly = pPick.polygon;
  const v = poly[(nextFxRand() * poly.length) | 0];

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
  _spinDebVx[slot] = tangVx * 0.45 + outX * (18 + nextFxRand() * 34) + FLIGHT_STREAM_DX * 85;
  _spinDebVy[slot] = tangVy * 0.45 + outY * (18 + nextFxRand() * 34) + FLIGHT_STREAM_DY * 85 + 24;
  _spinDebMaxLife[slot] = 0.55 + nextFxRand() * 0.55;
  _spinDebLife[slot] = _spinDebMaxLife[slot];
  _spinDebSize[slot] = 1.8 + nextFxRand() * 2.6;
  _spinDebPIdx[slot] = pIdx;
}

function stepFlightParticles(nowTime) {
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
      // Gdy renderer jest wywolany bez updateArena4 (np. statyczny audyt), przesuwamy o 1/60
      dt = 1 / 60;
    }
  }
  _lastStepTime = nowTime;

  const wrapMinX = -420;
  const wrapMaxX = ARENA_4_WORLD_W + 420;
  const wrapSpanX = wrapMaxX - wrapMinX;
  const wrapMinY = -320;
  const wrapMaxY = ARENA_4_WORLD_H + 320;
  const wrapSpanY = wrapMaxY - wrapMinY;

  // Warstwa 2: pas asteroidow w tle
  for (let i = 0; i < BG_ASTEROID_COUNT; i++) {
    const spd = _bgAstSpeed[i];
    let x = _bgAstX[i] + FLIGHT_STREAM_DX * spd * dt;
    let y = _bgAstY[i] + FLIGHT_STREAM_DY * spd * dt;
    if (x < wrapMinX) x += wrapSpanX;
    else if (x > wrapMaxX) x -= wrapSpanX;
    if (y < wrapMinY) y += wrapSpanY;
    else if (y > wrapMaxY) y -= wrapSpanY;
    _bgAstX[i] = x;
    _bgAstY[i] = y;
    _bgAstAngle[i] += _bgAstSpin[i] * dt;
  }

  // Warstwa 3: ped pylu kosmicznego
  const dMinX = -260;
  const dMaxX = ARENA_4_WORLD_W + 260;
  const dSpanX = dMaxX - dMinX;
  const dMinY = -220;
  const dMaxY = ARENA_4_WORLD_H + 220;
  const dSpanY = dMaxY - dMinY;
  for (let i = 0; i < SPACE_DUST_COUNT; i++) {
    const spd = _dustSpeed[i];
    let x = _dustX[i] + FLIGHT_STREAM_DX * spd * dt;
    let y = _dustY[i] + FLIGHT_STREAM_DY * spd * dt;
    if (x < dMinX) x += dSpanX;
    else if (x > dMaxX) x -= dSpanX;
    if (y < dMinY) y += dSpanY;
    else if (y > dMaxY) y -= dSpanY;
    _dustX[i] = x;
    _dustY[i] = y;
  }

  // Warstwa 4: slady lotu z tylnych krawedzi 3 planetoid
  for (let i = 0; i < PLANETOID_WAKE_COUNT; i++) {
    _wakeLife[i] -= dt;
    if (_wakeLife[i] <= 0) {
      respawnWakeSlot(i, (i / WAKES_PER_PLANETOID) | 0, false);
    } else {
      _wakeX[i] += _wakeVx[i] * dt;
      _wakeY[i] += _wakeVy[i] * dt;
    }
  }

  // Okruchy i pyl sypiacy sie przy przyspieszaniu / obrocie masywnych skal
  for (let pIdx = 0; pIdx < planetoidStates.length; pIdx++) {
    const ps = planetoidStates[pIdx];
    const accelMag = Math.abs(ps.angularAccelCurrent || 0);
    const omegaMag = Math.abs(ps.angularVelocity || 0);
    if (accelMag > 0.08 || omegaMag > 0.12) {
      const chance = Math.min(0.85, accelMag * 1.15 + omegaMag * 0.55);
      if (nextFxRand() < chance) {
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

function getCurrentAnimTime() {
  const t = arena4State.animTime;
  if (Number.isFinite(t) && t > 0) return t;
  _fallbackTime += 1 / 60;
  return _fallbackTime;
}

function drawBackgroundAsteroids(ctx) {
  for (let i = 0; i < BG_ASTEROID_COUNT; i++) {
    const x = _bgAstX[i];
    const y = _bgAstY[i];
    const ang = _bgAstAngle[i];
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const vc = _bgAstVertCount[i];
    const base = i * BG_AST_MAX_VERTS;
    const shade = _bgAstShade[i];

    ctx.beginPath();
    const x0 = x + _bgAstVertX[base] * c - _bgAstVertY[base] * s;
    const y0 = y + _bgAstVertX[base] * s + _bgAstVertY[base] * c;
    ctx.moveTo(x0, y0);
    for (let v = 1; v < vc; v++) {
      const lx = _bgAstVertX[base + v];
      const ly = _bgAstVertY[base + v];
      ctx.lineTo(x + lx * c - ly * s, y + lx * s + ly * c);
    }
    ctx.closePath();
    ctx.fillStyle = _bgAstFills[shade];
    ctx.fill();
    ctx.strokeStyle = _bgAstStrokes[shade];
    ctx.lineWidth = shade === 2 ? 1.8 : 1.2;
    ctx.stroke();
  }
}

function drawSpaceDustRange(ctx, startIdx, endIdx) {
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
      ctx.lineTo(x - FLIGHT_STREAM_DX * len, y - FLIGHT_STREAM_DY * len);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function drawPlanetoidFlightWakes(ctx) {
  for (let i = 0; i < PLANETOID_WAKE_COUNT; i++) {
    const life = _wakeLife[i];
    if (life <= 0) continue;
    const maxL = _wakeMaxLife[i] || 1;
    const frac = life / maxL;
    // Miekki fade-in przy krawedzi i dlugi fade-out na ogonie
    const alpha = (frac > 0.85 ? ((1 - frac) / 0.15) : frac) * 0.34;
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
      ctx.lineTo(x - FLIGHT_STREAM_DX * len, y - FLIGHT_STREAM_DY * len);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function drawSpinDebris(ctx) {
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

/**
 * Warstwa tla: 4-warstwowy lot w kosmosie, strefa prozni i przekroje 3 planetoid.
 * Wywolywana w przestrzeni ekranu PRZED applyCameraTransform().
 */
export function drawArena4Background(ctx, camera) {
  if (!ctx) return;
  const viewW = ctx.canvas ? (ctx.canvas.clientWidth || ctx.canvas.width || 1280) : 1280;
  const viewH = ctx.canvas ? (ctx.canvas.clientHeight || ctx.canvas.height || 720) : 720;
  const camX = (camera && Number.isFinite(camera.x)) ? camera.x : 0;
  const camY = (camera && Number.isFinite(camera.y)) ? camera.y : 0;
  const zoom = (camera && Number.isFinite(camera.zoom) && camera.zoom > 0) ? camera.zoom : 1;

  const nowTime = getCurrentAnimTime();
  stepFlightParticles(nowTime);

  ctx.save();
  ctx.shadowBlur = 0;

  // 1. Gleboka czern kosmosu
  ctx.fillStyle = '#050912';
  ctx.fillRect(0, 0, viewW, viewH);

  // 2. Warstwa 1A: Dalekie pasma mglawicowe dryfujace wzdluz wektora lotu (0 gradientow)
  const nbSpanW = viewW + 900;
  const nbSpanH = viewH + 500;
  for (let i = 0; i < _nebulaBands.length; i++) {
    const nb = _nebulaBands[i];
    let sx = nb.x - camX * nb.par + FLIGHT_STREAM_DX * nb.drift * nowTime;
    let sy = nb.y - camY * nb.par + FLIGHT_STREAM_DY * nb.drift * nowTime;
    sx = ((sx % nbSpanW) + nbSpanW) % nbSpanW - 450;
    sy = ((sy % nbSpanH) + nbSpanH) % nbSpanH - 250;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(FLIGHT_ANGLE);
    ctx.fillStyle = nb.color;
    ctx.fillRect(-nb.w * 0.5, -nb.h * 0.5, nb.w, nb.h);
    ctx.restore();
  }

  // 3. Warstwa 1B: Gwiazdy na 3 warstwach paralaksy dryfujace wzdluz wektora lotu
  const stSpanW = viewW + 60;
  const stSpanH = viewH + 60;
  const zoomScale = 0.65 + zoom * 0.35;
  for (let tint = 0; tint < 3; tint++) {
    ctx.fillStyle = tint === 0 ? '#e2e8f0' : (tint === 1 ? '#7dd3fc' : '#fcd34d');
    for (let i = 0; i < STAR_COUNT; i++) {
      if (_starsTint[i] !== tint) continue;
      const par = _starsParallax[i];
      const drift = _starsDrift[i];
      let sx = (_starsX[i] - camX * par + FLIGHT_STREAM_DX * drift * nowTime) * zoomScale;
      let sy = (_starsY[i] - camY * par + FLIGHT_STREAM_DY * drift * nowTime) * zoomScale;
      sx = ((sx % stSpanW) + stSpanW) % stSpanW - 30;
      sy = ((sy % stSpanH) + stSpanH) % stSpanH - 30;
      const sz = _starsSize[i];
      ctx.globalAlpha = _starsAlpha[i];
      ctx.fillRect(sx, sy, sz, sz);
    }
  }
  ctx.globalAlpha = 1;

  // 4. Przestrzen swiata (transformacja kamery wewnatrz tla)
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);

  // Warstwa 2: Pas asteroidow w tle (16 mijanych obracajacych sie skal za planetoidami)
  drawBackgroundAsteroids(ctx);

  // Warstwa 3A: Ped pylu kosmicznego i mikrometeorow za planetoidami
  drawSpaceDustRange(ctx, 0, SPACE_DUST_BG_SPLIT);

  // Pas ostrzegawczy prozni na dole mapy
  ctx.fillStyle = 'rgba(239, 68, 68, 0.08)';
  ctx.fillRect(0, ARENA_4_ABYSS_DEATH_Y - 24, ARENA_4_WORLD_W, ARENA_4_WORLD_H - (ARENA_4_ABYSS_DEATH_Y - 24));
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(60, ARENA_4_ABYSS_DEATH_Y);
  ctx.lineTo(ARENA_4_WORLD_W - 60, ARENA_4_ABYSS_DEATH_Y);
  ctx.stroke();

  // Graniczne bariery pola silowego (lewa / prawa)
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(0, 0, 60, ARENA_4_WORLD_H);
  ctx.fillRect(ARENA_4_WORLD_W - 60, 0, 60, ARENA_4_WORLD_H);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(60, 0);
  ctx.lineTo(60, ARENA_4_WORLD_H);
  ctx.moveTo(ARENA_4_WORLD_W - 60, 0);
  ctx.lineTo(ARENA_4_WORLD_W - 60, ARENA_4_WORLD_H);
  ctx.stroke();

  // Warstwa 4: Slady lotu z tylnych krawedzi 3 planetoid + okruchy z obrotu
  drawPlanetoidFlightWakes(ctx);
  drawSpinDebris(ctx);

  // 5. Organiczne przekroje 3 planetoid (jaskinie, wregi, silniki korekcyjne, skala 1:1)
  drawPlanetoidCutawayBodies(ctx, nowTime);

  ctx.restore();
}

function drawMultiStageThrusterPlume(ctx, th, intensity, isBraking, nowTime, seedIdx) {
  const flicker = Math.sin(nowTime * 34 + seedIdx * 2.1) * 7 + Math.cos(nowTime * 57 + seedIdx) * 3.5;
  const baseLen = (isBraking ? 24 : 38) + intensity * (isBraking ? 44 : 78) + flicker;
  const fx = th.localX;
  const fy = th.localY + th.dirY * 7;
  const dy = th.dirY;
  const dx = th.dirX;

  // Etap 1: Szeroka, polprzezroczysta otoczka plazmy (ciezar ciagu)
  ctx.globalAlpha = 0.24 + intensity * 0.26;
  ctx.fillStyle = isBraking ? '#fb923c' : '#0284c7';
  ctx.beginPath();
  ctx.moveTo(fx - 13, fy);
  ctx.lineTo(fx + 13, fy);
  ctx.lineTo(fx + dx * (baseLen * 1.15), fy + dy * (baseLen * 1.15));
  ctx.closePath();
  ctx.fill();

  // Etap 2: Glowny stozek odrzutowy
  ctx.globalAlpha = 0.78;
  ctx.fillStyle = isBraking ? '#f97316' : '#38bdf8';
  ctx.beginPath();
  ctx.moveTo(fx - 8.5, fy);
  ctx.lineTo(fx + 8.5, fy);
  ctx.lineTo(fx + dx * baseLen, fy + dy * baseLen);
  ctx.closePath();
  ctx.fill();

  // Etap 3: Goracy bialo-blekitny rdzen dyszy
  ctx.globalAlpha = 0.95;
  ctx.fillStyle = isBraking ? '#fef08a' : '#e0f2fe';
  ctx.beginPath();
  ctx.moveTo(fx - 4.2, fy);
  ctx.lineTo(fx + 4.2, fy);
  ctx.lineTo(fx + dx * (baseLen * 0.56), fy + dy * (baseLen * 0.56));
  ctx.closePath();
  ctx.fill();

  // Pierścienie fal uderzeniowych (shock diamonds) przy silnym ciagu
  if (intensity > 0.35) {
    ctx.globalAlpha = 0.55 * intensity;
    ctx.fillStyle = '#ffffff';
    const d1 = baseLen * 0.32;
    const d2 = baseLen * 0.60;
    ctx.fillRect(fx + dx * d1 - 4.5, fy + dy * d1 - 1.5, 9, 3);
    ctx.fillRect(fx + dx * d2 - 3, fy + dy * d2 - 1.2, 6, 2.4);
  }
  ctx.globalAlpha = 1;
}

function drawPlanetoidCutawayBodies(ctx, nowTime) {
  const pulse = 0.65 + 0.35 * Math.sin(nowTime * 5.2);

  for (let i = 0; i < planetoidStates.length; i++) {
    const ps = planetoidStates[i];
    const def = ps.def;

    // Subtelna wibracja wizualna przy rozruchu momentu obrotowego (0 wplywu na kolizje!)
    const rumble = ps.torqueRumble || 0;
    const vibX = rumble > 0.04 ? Math.sin(nowTime * 71 + i * 3.7) * (rumble * 1.25) : 0;
    const vibY = rumble > 0.04 ? Math.cos(nowTime * 89 + i * 2.3) * (rumble * 1.25) : 0;

    // A. Organiczne wnetrza jaskin/szczelin i silniki korekcyjne w ukladzie lokalnym planetoidy
    ctx.save();
    ctx.translate(ps.cx + vibX, ps.cy + vibY);
    ctx.rotate(ps.angle);

    // 1. Organiczne tlo jaskin (bez prostokatnych rur)
    const caves = def.cavePolygons;
    if (Array.isArray(caves)) {
      ctx.fillStyle = def.channelFill;
      for (let ci = 0; ci < caves.length; ci++) {
        const cPoly = caves[ci];
        if (!cPoly || cPoly.length < 3) continue;
        ctx.beginPath();
        ctx.moveTo(cPoly[0][0], cPoly[0][1]);
        for (let v = 1; v < cPoly.length; v++) {
          ctx.lineTo(cPoly[v][0], cPoly[v][1]);
        }
        ctx.closePath();
        ctx.fill();
      }
    }

    // 2. Oszczedne, nierowne wregi wzmacniajace w jaskiniach (akcenty konstrukcyjne, nie rura)
    const braces = def.caveBraces;
    if (Array.isArray(braces)) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let bi = 0; bi < braces.length; bi++) {
        const br = braces[bi];
        ctx.moveTo(br.x1, br.y1);
        ctx.lineTo(br.x2, br.y2);
      }
      ctx.stroke();

      ctx.strokeStyle = def.linerColor;
      ctx.globalAlpha = 0.26;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let bi = 0; bi < braces.length; bi++) {
        const br = braces[bi];
        ctx.moveTo(br.x1 - 4, br.y1);
        ctx.lineTo(br.x1 + 4, br.y1);
        ctx.moveTo(br.x2 - 4, br.y2);
        ctx.lineTo(br.x2 + 4, br.y2);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 3. Silniki korekcyjne na przeciwnych krawedziach (wielostopniowe smugi + hamowanie wsteczne)
    const thrustLvl = ps.spinThrustLevel || 0;
    const thrustAbs = Math.abs(thrustLvl);
    const activeSpinSign = thrustAbs > 0.05 ? (thrustLvl > 0 ? 1 : -1) : 0;
    const omegaRatio = Math.min(1, Math.abs(ps.angularVelocity || 0) / Math.max(0.15, def.maxAngularSpeed));
    const plumePower = Math.max(thrustAbs, omegaRatio * 0.65);

    for (let ti = 0; ti < def.thrusters.length; ti++) {
      const th = def.thrusters[ti];
      // Obudowa dyszy silnika korekcyjnego
      ctx.fillStyle = '#334155';
      ctx.fillRect(th.localX - 13, th.localY - 7, 26, 14);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(th.localX - 13, th.localY - 7, 26, 14);

      if (activeSpinSign !== 0 && th.spinSign === activeSpinSign && plumePower > 0.05) {
        drawMultiStageThrusterPlume(ctx, th, plumePower, !!ps.isBrakingSpin, nowTime, ti + i * 5);
      }
    }

    // 4. Terminal w rdzeniu planetoidy (panel + obrys zasiegu aktywacji)
    const tx = def.terminal.localX;
    const ty = def.terminal.localY;
    const isThisControlled = ps.isControlled;
    const termColor = isThisControlled ? '#facc15' : def.accentColor;

    ctx.strokeStyle = termColor;
    ctx.globalAlpha = isThisControlled ? 0.55 : (0.20 + pulse * 0.16);
    ctx.lineWidth = isThisControlled ? 2.2 : 1.4;
    ctx.beginPath();
    ctx.arc(tx, ty - 28, def.terminal.interactRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(tx - 16, ty - 48, 32, 48);
    ctx.strokeStyle = termColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(tx - 16, ty - 48, 32, 48);

    ctx.fillStyle = termColor;
    ctx.globalAlpha = 0.72 + pulse * 0.28;
    ctx.fillRect(tx - 11, ty - 42, 22, 16);
    ctx.globalAlpha = 1;

    ctx.font = 'bold 11px monospace';
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${def.code} ${def.name}`, tx, ty - 54);
    ctx.font = 'bold 9px monospace';
    ctx.fillStyle = termColor;
    ctx.fillText(isThisControlled ? '[AKTYWNY]' : '[3] TERMINAL', tx, ty - 66);

    ctx.restore();

    // B. Surowe wielokaty skalne (wspolrzedne swiatowe 1:1 z kolizjami, szkielet pod WebP!)
    ctx.save();
    if (vibX !== 0 || vibY !== 0) {
      ctx.translate(vibX, vibY);
    }

    const plats = ps.platforms;
    for (let pi = 0; pi < plats.length; pi++) {
      const plat = plats[pi];
      if (plat.isClosedPolygon && Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
        const poly = plat.polygon;
        ctx.beginPath();
        ctx.moveTo(poly[0].x, poly[0].y);
        for (let v = 1; v < poly.length; v++) {
          ctx.lineTo(poly[v].x, poly[v].y);
        }
        ctx.closePath();
        ctx.fillStyle = def.rockFill;
        ctx.fill();

        // Subtelny wewnetrzny zarys warstw skalnych (bez alokacji)
        if (poly.length >= 6) {
          ctx.strokeStyle = def.rockRidgeColor || '#475569';
          ctx.globalAlpha = 0.35;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          const midA = poly[1];
          const midB = poly[poly.length - 2];
          const midC = poly[(poly.length >> 1)];
          ctx.moveTo(midA.x * 0.72 + midC.x * 0.28, midA.y * 0.72 + midC.y * 0.28);
          ctx.lineTo(midC.x * 0.65 + midB.x * 0.35, midC.y * 0.65 + midB.y * 0.35);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        // Surowy kontur skaly 1:1
        ctx.strokeStyle = ps.isControlled ? def.accentColor : def.rockStroke;
        ctx.lineWidth = ps.isControlled ? 3.2 : 2.5;
        ctx.stroke();

        // Wyrazna krawedz chodzonej powierzchni skalnej
        if (Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2) {
          ctx.strokeStyle = def.linerColor;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(plat.surfacePoints[0].x, plat.surfacePoints[0].y);
          for (let sp = 1; sp < plat.surfacePoints.length; sp++) {
            ctx.lineTo(plat.surfacePoints[sp].x, plat.surfacePoints[sp].y);
          }
          ctx.stroke();
        }
      } else if (plat.isOrbitalGrate && Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2) {
        const p0 = plat.surfacePoints[0];
        const p1 = plat.surfacePoints[1];
        ctx.strokeStyle = plat.solid ? '#22d3ee' : 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
    }

    ctx.restore();
  }
}

function drawPlanetoidTurretsAndCones(ctx) {
  for (let i = 0; i < planetoidStates.length; i++) {
    const ps = planetoidStates[i];
    const def = ps.def;
    const tDef = def.turret;
    const tx = ps.turretX;
    const ty = ps.turretY;
    const centerAxis = tDef.baseAngle + ps.angle;
    const arcMin = centerAxis - tDef.maxArcRad;
    const arcMax = centerAxis + tDef.maxArcRad;
    const isCtrl = ps.isControlled;

    // 1. Stozek ograniczonego kata celowania (+/-32..38 deg)
    const coneRadius = isCtrl ? 840 : 210;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.arc(tx, ty, coneRadius, arcMin, arcMax);
    ctx.closePath();
    ctx.fillStyle = tDef.color;
    ctx.globalAlpha = isCtrl ? 0.11 : 0.04;
    ctx.fill();

    ctx.globalAlpha = isCtrl ? 0.65 : 0.22;
    ctx.strokeStyle = tDef.color;
    ctx.lineWidth = isCtrl ? 1.8 : 1.1;
    ctx.setLineDash(_dashArc);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + Math.cos(arcMin) * coneRadius, ty + Math.sin(arcMin) * coneRadius);
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + Math.cos(arcMax) * coneRadius, ty + Math.sin(arcMax) * coneRadius);
    ctx.stroke();
    ctx.setLineDash(_dashEmpty);

    if (isCtrl) {
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.arc(tx, ty, coneRadius, arcMin, arcMax);
      ctx.stroke();
    }

    // 2. Linia celownicza (podczas sterowania) i wiazka ladowania Railguna
    if (isCtrl) {
      const aimA = ps.turretWorldAngle;
      const aimLen = tDef.type === 'RAILGUN' ? 1850 : 1120;
      ctx.globalAlpha = 0.72;
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.4;
      ctx.setLineDash(_dashRail);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx + Math.cos(aimA) * aimLen, ty + Math.sin(aimA) * aimLen);
      ctx.stroke();
      ctx.setLineDash(_dashEmpty);

      if (tDef.type === 'RAILGUN' && orbitalControlState.railCharging) {
        const cr = ps.chargeRatio || 0;
        ctx.globalAlpha = 0.45 + cr * 0.55;
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 2 + cr * 5;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(orbitalControlState.railAimEndX, orbitalControlState.railAimEndY);
        ctx.stroke();
      }
    }
    ctx.restore();

    // 3. Korpus i lufa zamontowanego dziala
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(ps.turretWorldAngle);
    const recoil = ps.turretRecoil || 0;

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = tDef.color;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    if (tDef.type === 'TWIN_AUTOCANNON') {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(6 - recoil, -11, 42, 6);
      ctx.fillRect(6 - recoil, 5, 42, 6);
      ctx.fillStyle = tDef.color;
      ctx.fillRect(40 - recoil, -11, 8, 6);
      ctx.fillRect(40 - recoil, 5, 8, 6);
    } else if (tDef.type === 'NAPALM_MORTAR') {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(4 - recoil, -12, 40, 24);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(38 - recoil, -14, 10, 28);
    } else {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(4 - recoil, -12, 56, 6);
      ctx.fillRect(4 - recoil, 6, 56, 6);
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(10 - recoil, -3, 44, 6);
    }

    if (ps.muzzleFlashTimer > 0) {
      const mLen = tDef.barrelLen || 48;
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(mLen + 6 - recoil, 0, 13, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawOrbitalProjectilesAndBeams(ctx) {
  for (let i = 0; i < orbitalBeams.length; i++) {
    const bm = orbitalBeams[i];
    if (!bm.active) continue;
    const alpha = Math.max(0, Math.min(1, bm.life / Math.max(0.05, bm.maxLife)));
    ctx.save();
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = bm.color;
    ctx.lineWidth = 10 * alpha + 2;
    ctx.beginPath();
    ctx.moveTo(bm.x1, bm.y1);
    ctx.lineTo(bm.x2, bm.y2);
    ctx.stroke();

    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.5 * alpha + 1;
    ctx.beginPath();
    ctx.moveTo(bm.x1, bm.y1);
    ctx.lineTo(bm.x2, bm.y2);
    ctx.stroke();
    ctx.restore();
  }

  for (let i = 0; i < orbitalProjectiles.length; i++) {
    const p = orbitalProjectiles[i];
    if (!p.active) continue;
    if (p.kind === 'NAPALM_MORTAR') {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(p.prevX, p.prevY);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
  }
}

/**
 * Warstwa pierwszoplanowa w przestrzeni swiata (po postaciach):
 * dziala, stozki katow celowania, pociski, smugi Railguna, delikatny pyl pierwszoplanowy
 * oraz kompaktowy pasek statusu nad aktywnym terminalem.
 */
export function drawArena4Foreground(ctx, camera) {
  if (!ctx) return;
  void camera;
  ctx.save();
  ctx.shadowBlur = 0;

  // Warstwa 3B: Ultra-subtelne drobinki pylu kosmicznego sunace przed polem gry (niska alfa)
  drawSpaceDustRange(ctx, SPACE_DUST_BG_SPLIT, SPACE_DUST_COUNT);

  drawPlanetoidTurretsAndCones(ctx);
  drawOrbitalProjectilesAndBeams(ctx);

  if (orbitalControlState.active && orbitalControlState.planetoid) {
    const ps = orbitalControlState.planetoid;
    const ratio = Math.max(0, Math.min(1, orbitalControlState.timer / Math.max(1, orbitalControlState.duration)));
    const bx = ps.terminalX - 46;
    const by = ps.terminalY - 96;
    ctx.fillStyle = 'rgba(10, 18, 32, 0.88)';
    ctx.fillRect(bx, by, 92, 18);
    ctx.strokeStyle = ps.def.accentColor;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, 92, 18);
    ctx.fillStyle = ps.def.accentColor;
    ctx.fillRect(bx + 2, by + 13, 88 * ratio, 3);
    ctx.font = 'bold 9px monospace';
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(`${ps.def.turret.short} ${Math.ceil(orbitalControlState.timer)}s`, ps.terminalX, by + 2);
  }

  ctx.restore();
}
