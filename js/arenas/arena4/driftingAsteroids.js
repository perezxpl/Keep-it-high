// =========================================================================
// ARENAS/ARENA4/DRIFTINGASTEROIDS.JS - WYPRZEDZANE, ODBIJAJACE SIE ODLAMKI
// Sztywna, prealokowana pula MAX_DRIFTING_ASTEROIDS = 6 pelnych brylowych
// wielokatow kolizyjnych (!oneWay, isClosedPolygon, isDynamicDebris).
// - Kinematyka wyprzedzania: 3 wielkie planetoidy leca w lewy dol (-0.96, +0.28)
//   szybciej niz male bryly, wiec w ukladzie kamery odlamki spokojnie suna
//   ku prawemu gornemu rogowi (+0.96, -0.28) z predkoscia ~35..70 px/s.
// - Spawn z lewego i dolnego-lewego brzegu (gdy activeCount < 6), despawn za
//   prawym/gornym-prawym brzegiem lub po TTL = 65 s (0 alokacji w locie).
// - Odbicia od zewnetrznych obwiedni 3 planetoid (nigdy nie wpadaja do jaskin),
//   odbicia rock-vs-rock, przenoszenie graczy/beczek + anty-zgniatanie,
//   lekkie odpychanie strzalami i falami wybuchow (skalowane 1/r^2).
// ZERO shadowBlur > 0, ZERO gradientow, ZERO ctx.filter, ZERO EMOJIS.
// =========================================================================

import {
  ARENA_4_WORLD_W,
  ARENA_4_WORLD_H,
  ARENA_4_TAIL_DIR_X,
  ARENA_4_TAIL_DIR_Y,
  ARENA_4_PLATFORMS
} from './layout.js';
import { planetoidStates } from './planetoidPhysics.js';
import { minorPlanetoidStates, MINOR_PLANETOID_PLATFORMS } from './minorPlanetoids.js';
import {
  WALKABLE_POLYGON_NY_THRESHOLD,
  resolveAABBvsClosedPolygon,
  intersectSegmentWithClosedPolygon,
  getPolygonEdgeOutwardNormal
} from '../../obstacles/polygonCollision.js';
import { getOrbitalEngineHooks } from '../../killstreaks/arenaSpecialBridge.js';
import { getPlayerColliderHeight } from '../../player/postureClearance.js';
import { isDrawableImage } from './assets.js';
import { computeRiverFlowDirection } from './beltBackground.js';

export const DRIFTING_ROCKS_SPRITE_PATH = 'assets/arena4/drifting_planetoid_rocks.webp';
export const DRIFTING_ROCKS_SHEET_COLS = 2;
export const DRIFTING_ROCKS_SHEET_ROWS = 2;

let _driftingRocksImg = null;
let _driftingRocksLoading = false;

export function getDriftingRocksSheetImage() {
  if (isDrawableImage(_driftingRocksImg)) return _driftingRocksImg;
  if (!_driftingRocksLoading && typeof Image !== 'undefined') {
    _driftingRocksLoading = true;
    const img = new Image();
    img.onload = () => {
      _driftingRocksImg = img;
    };
    img.onerror = () => {};
    img.src = DRIFTING_ROCKS_SPRITE_PATH;
    _driftingRocksImg = img;
    if (isDrawableImage(img)) return img;
  }
  return null;
}

const _tailDirScratch = { dx: ARENA_4_TAIL_DIR_X, dy: ARENA_4_TAIL_DIR_Y };

export const MAX_DRIFTING_ASTEROIDS = 6;
export const DRIFTING_ASTEROID_TTL = 65.0;
export const DRIFTING_ASTEROID_MAX_SPEED = 280.0;
export const DRIFTING_ASTEROID_MAX_ANGULAR_SPEED = 2.4;
export const DRIFTING_BASE_SPEED_MIN = 38.0;
export const DRIFTING_BASE_SPEED_MAX = 66.0;

const PARKED_COORD = -99999;
const PLANETOID_BOUNCE_PAD = 14;
const PLANETOID_RESTITUTION = 0.52;
const ROCK_ROCK_RESTITUTION = 0.55;
const REF_MASS_R_SQ = 90 * 90; // 8100 (skala odniesienia dla powiekszonych odlamkow)

const _mtvScratch = { vy: 0, prevBottom: 0, prevX: 0, prevY: 0 };
const _rayHitScratch = {
  hit: false, t: 0, x: 0, y: 0, hitX: 0, hitY: 0, nx: 0, ny: 0, edgeIndex: -1, walkable: false
};

// Deterministyczny generator PRNG z mozliwoscia ustawienia ziarna w testach
let _rngState = 0x243f6a88;
function nextRand() {
  _rngState = (Math.imul(_rngState, 1664525) + 1013904223) >>> 0;
  return _rngState / 4294967296;
}

// =========================================================================
// PREALOKOWANA PULA PYLU Z ODBIC / ROZKRUSZENIA TTL (64 CZASTECZKI)
// =========================================================================
const DEBRIS_FX_COUNT = 64;
const _fxX = new Float32Array(DEBRIS_FX_COUNT);
const _fxY = new Float32Array(DEBRIS_FX_COUNT);
const _fxVx = new Float32Array(DEBRIS_FX_COUNT);
const _fxVy = new Float32Array(DEBRIS_FX_COUNT);
const _fxLife = new Float32Array(DEBRIS_FX_COUNT);
const _fxMaxLife = new Float32Array(DEBRIS_FX_COUNT);
const _fxSize = new Float32Array(DEBRIS_FX_COUNT);
const _fxKind = new Uint8Array(DEBRIS_FX_COUNT); // 0=pyl skalny, 1=iskra zderzenia
let _fxCursor = 0;

function emitDebrisDust(x, y, vx, vy, size, maxLife, kind = 0) {
  const s = _fxCursor;
  _fxCursor = (_fxCursor + 1) % DEBRIS_FX_COUNT;
  _fxX[s] = x;
  _fxY[s] = y;
  _fxVx[s] = vx;
  _fxVy[s] = vy;
  _fxSize[s] = size;
  _fxLife[s] = maxLife;
  _fxMaxLife[s] = maxLife;
  _fxKind[s] = kind;
}

function emitRockImpactBurst(x, y, nx, ny, count, sparkRatio = 0.35) {
  for (let i = 0; i < count; i++) {
    const spread = (nextRand() - 0.5) * 1.4;
    const ca = Math.cos(spread);
    const sa = Math.sin(spread);
    const dx = nx * ca - ny * sa;
    const dy = nx * sa + ny * ca;
    const spd = 45 + nextRand() * 110;
    const isSpark = nextRand() < sparkRatio ? 1 : 0;
    emitDebrisDust(
      x + (nextRand() - 0.5) * 8,
      y + (nextRand() - 0.5) * 8,
      dx * spd + ARENA_4_TAIL_DIR_X * 35,
      dy * spd + ARENA_4_TAIL_DIR_Y * 35,
      isSpark ? (1.8 + nextRand() * 1.6) : (2.4 + nextRand() * 3.0),
      isSpark ? (0.24 + nextRand() * 0.22) : (0.42 + nextRand() * 0.45),
      isSpark
    );
  }
}

function emitRockCrumbleBurst(x, y, radius) {
  const count = 12;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (nextRand() - 0.5) * 0.35;
    const dist = radius * (0.25 + nextRand() * 0.65);
    const spd = 30 + nextRand() * 80;
    emitDebrisDust(
      x + Math.cos(a) * dist,
      y + Math.sin(a) * dist,
      Math.cos(a) * spd + ARENA_4_TAIL_DIR_X * 55,
      Math.sin(a) * spd + ARENA_4_TAIL_DIR_Y * 55,
      3.0 + nextRand() * 4.0,
      0.55 + nextRand() * 0.50,
      0
    );
  }
}

// =========================================================================
// 6 ZROZNICOWANYCH SZABLONOW ODLAMKOW SKALNYCH (4 warianty 2x2 bez kraterow)
// Kolejnosc wierzcholkow CW w ukladzie +Y w dol, scisle wypukle i dopasowane 1:1 do alfy.
// =========================================================================
const ROCK_SHAPES = Object.freeze([
  Object.freeze({
    id: 'a4_drift_rock_0',
    spriteVariant: 0,
    spriteDrawScale: 1.084,
    radius: 70,
    baseSpeed: 64,
    baseSpin: 0.30,
    fill: '#2c3442',
    ridge: '#3f4b5e',
    stroke: '#58667a',
    rim: '#8ea5c0',
    angles: [-2.86, -2.55, -1.95, -1.20, -0.58, -0.25, 0.25, 0.85, 1.57, 2.30],
    radii:  [0.980, 0.737, 0.534, 0.525, 0.771, 0.955, 0.683, 0.480, 0.491, 0.455]
  }),
  Object.freeze({
    id: 'a4_drift_rock_1',
    spriteVariant: 1,
    spriteDrawScale: 1.133,
    radius: 80,
    baseSpeed: 58,
    baseSpin: -0.25,
    fill: '#2e3645',
    ridge: '#424e62',
    stroke: '#5c6b80',
    rim: '#94aac4',
    angles: [-2.65, -2.05, -1.32, -0.82, -0.25, 0.35, 0.98, 1.75, 2.38, 2.95],
    radii:  [0.641, 0.664, 0.980, 0.847, 0.714, 0.617, 0.682, 0.942, 0.821, 0.703]
  }),
  Object.freeze({
    id: 'a4_drift_rock_2',
    spriteVariant: 2,
    spriteDrawScale: 1.127,
    radius: 90,
    baseSpeed: 52,
    baseSpin: 0.21,
    fill: '#29313e',
    ridge: '#3c485a',
    stroke: '#556376',
    rim: '#8ba2bd',
    angles: [-2.82, -2.25, -1.57, -0.88, -0.25, 0.32, 0.95, 1.57, 2.25, 2.85],
    radii:  [0.666, 0.678, 0.980, 0.707, 0.678, 0.684, 0.692, 0.980, 0.701, 0.678]
  }),
  Object.freeze({
    id: 'a4_drift_rock_3',
    spriteVariant: 3,
    spriteDrawScale: 1.214,
    radius: 100,
    baseSpeed: 46,
    baseSpin: -0.18,
    fill: '#303846',
    ridge: '#455164',
    stroke: '#5d6c80',
    rim: '#92a8c2',
    angles: [-2.85, -2.42, -1.78, -1.15, -0.52, 0.05, 0.58, 1.32, 2.05, 2.65],
    radii:  [0.910, 0.648, 0.503, 0.601, 0.901, 0.980, 0.784, 0.541, 0.575, 0.822]
  }),
  Object.freeze({
    id: 'a4_drift_rock_4',
    spriteVariant: 2,
    spriteDrawScale: 1.127,
    radius: 108,
    baseSpeed: 42,
    baseSpin: 0.15,
    fill: '#272f3c',
    ridge: '#394557',
    stroke: '#536174',
    rim: '#889fb9',
    angles: [-2.82, -2.25, -1.57, -0.88, -0.25, 0.32, 0.95, 1.57, 2.25, 2.85],
    radii:  [0.666, 0.678, 0.980, 0.707, 0.678, 0.684, 0.692, 0.980, 0.701, 0.678]
  }),
  Object.freeze({
    id: 'a4_drift_rock_5',
    spriteVariant: 1,
    spriteDrawScale: 1.133,
    radius: 116,
    baseSpeed: 39,
    baseSpin: -0.14,
    fill: '#2b3340',
    ridge: '#3e4a5c',
    stroke: '#58677b',
    rim: '#90a6c0',
    angles: [-2.65, -2.05, -1.32, -0.82, -0.25, 0.35, 0.98, 1.75, 2.38, 2.95],
    radii:  [0.641, 0.664, 0.980, 0.847, 0.714, 0.617, 0.682, 0.942, 0.821, 0.703]
  })
]);

// 4 bezpieczne pozycje startowe w wolnych korytarzach miedzy 3 powiekszonymi planetoidami (7600x4400)
const INITIAL_CORRIDOR_SPAWNS = Object.freeze([
  Object.freeze({ x: 3560, y: 1320 }), // Korytarz P-01 <-> P-03
  Object.freeze({ x: 3580, y: 3120 }), // Korytarz P-02 <-> P-03 (dol)
  Object.freeze({ x: 1120, y: 1580 }), // Otwarty kosmos na lewo od P-01/P-02
  Object.freeze({ x: 5260, y: 660 })   // Otwarty kosmos nad P-03
]);

function buildPreallocatedAsteroidSlot(idx) {
  const shape = ROCK_SHAPES[idx];
  const vertCount = shape.angles.length;
  const polygon = new Array(vertCount);
  let maxVertR = 0;

  // Budujemy wierzcholki w kolejnosci rosnacego kata: w ukladzie canvas (+Y w dol)
  // rosnacy kat daje CW (signedArea2 < 0), zgodne z polygonCollision.js!
  for (let v = 0; v < vertCount; v++) {
    const a = shape.angles[v];
    const r = shape.radius * shape.radii[v];
    if (r > maxVertR) maxVertR = r;
    const lx = Math.cos(a) * r;
    const ly = Math.sin(a) * r;
    polygon[v] = { x: PARKED_COORD, y: PARKED_COORD, localX: lx, localY: ly };
  }

  const platform = {
    id: shape.id,
    name: `Odlamek Orbitalny #${idx + 1}`,
    zone: 'drifting_debris',
    type: 'orbital_rock',
    isClosedPolygon: true,
    isOrbitalRock: true,
    isDriftingAsteroid: true,
    isDynamicDebris: true,
    excludeFromNavGraph: true,
    polygon,
    surfacePoints: null,
    _polyBounds: { minX: PARKED_COORD, maxX: PARKED_COORD, minY: PARKED_COORD, maxY: PARKED_COORD },
    _minX: PARKED_COORD,
    _maxX: PARKED_COORD,
    _minY: PARKED_COORD,
    _maxY: PARKED_COORD,
    x: PARKED_COORD,
    y: PARKED_COORD,
    w: 0,
    h: 0,
    width: 0,
    height: 0,
    thickness: Math.round(shape.radius * 2),
    angle: 0, // Zawsze 0 - wierzcholki obracane w miejscu (spojnosc z getPlatformBounds)
    solid: false,
    isPlatform: true,
    isGround: true,
    oneWay: false,
    isDropThrough: false,
    allowDropThrough: false,
    blocksMovement: false,
    blocksBullets: false,
    blocksCeiling: true,
    ignoreProjectiles: true,
    indestructible: true,
    _asteroidIndex: idx
  };

  return {
    index: idx,
    id: shape.id,
    shape,
    active: false,
    x: PARKED_COORD,
    y: PARKED_COORD,
    prevX: PARKED_COORD,
    prevY: PARKED_COORD,
    vx: 0,
    vy: 0,
    baseSpeed: shape.baseSpeed,
    baseVx: ARENA_4_TAIL_DIR_X * shape.baseSpeed,
    baseVy: ARENA_4_TAIL_DIR_Y * shape.baseSpeed,
    angle: 0,
    prevAngle: 0,
    angularVel: 0,
    baseSpin: shape.baseSpin,
    radius: shape.radius,
    collisionRadius: maxVertR,
    mass: shape.radius * shape.radius,
    age: 0,
    ttl: DRIFTING_ASTEROID_TTL,
    hitFlash: 0,
    platform
  };
}

export const driftingAsteroids = new Array(MAX_DRIFTING_ASTEROIDS);
export const DRIFTING_ASTEROID_PLATFORMS = new Array(MAX_DRIFTING_ASTEROIDS);
for (let i = 0; i < MAX_DRIFTING_ASTEROIDS; i++) {
  driftingAsteroids[i] = buildPreallocatedAsteroidSlot(i);
  DRIFTING_ASTEROID_PLATFORMS[i] = driftingAsteroids[i].platform;
}

export const driftingAsteroidStats = {
  activeCount: 0,
  totalSpawned: 0,
  totalDespawnedBounds: 0,
  totalDespawnedTTL: 0,
  totalPlanetoidBounces: 0,
  totalRockBounces: 0,
  totalBulletHits: 0,
  totalExplosionHits: 0,
  spawnCooldown: 3.8
};

function syncAsteroidPolygonInPlace(rock) {
  const plat = rock.platform;
  const poly = plat.polygon;
  const b = plat._polyBounds;

  if (!rock.active) {
    for (let v = 0; v < poly.length; v++) {
      poly[v].x = PARKED_COORD;
      poly[v].y = PARKED_COORD;
    }
    b.minX = PARKED_COORD;
    b.maxX = PARKED_COORD;
    b.minY = PARKED_COORD;
    b.maxY = PARKED_COORD;
    plat._minX = PARKED_COORD;
    plat._maxX = PARKED_COORD;
    plat._minY = PARKED_COORD;
    plat._maxY = PARKED_COORD;
    plat.x = PARKED_COORD;
    plat.y = PARKED_COORD;
    plat.w = 0;
    plat.h = 0;
    plat.width = 0;
    plat.height = 0;
    plat.solid = false;
    plat.blocksMovement = false;
    plat.blocksBullets = false;
    plat.ignoreProjectiles = true;
    return;
  }

  const cx = rock.x;
  const cy = rock.y;
  const c = Math.cos(rock.angle);
  const s = Math.sin(rock.angle);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let v = 0; v < poly.length; v++) {
    const pt = poly[v];
    const wx = cx + pt.localX * c - pt.localY * s;
    const wy = cy + pt.localX * s + pt.localY * c;
    pt.x = wx;
    pt.y = wy;
    if (wx < minX) minX = wx;
    if (wx > maxX) maxX = wx;
    if (wy < minY) minY = wy;
    if (wy > maxY) maxY = wy;
  }

  b.minX = minX;
  b.maxX = maxX;
  b.minY = minY;
  b.maxY = maxY;
  plat._minX = minX;
  plat._maxX = maxX;
  plat._minY = minY;
  plat._maxY = maxY;
  const w = maxX - minX;
  const h = maxY - minY;
  plat.x = minX;
  plat.y = minY;
  plat.w = w;
  plat.h = h;
  plat.width = w;
  plat.height = h;
  plat.solid = true;
  plat.blocksMovement = true;
  plat.blocksBullets = true;
  plat.ignoreProjectiles = false;
}

function parkAsteroid(rock, reason = 'reset') {
  if (rock.active) {
    if (reason === 'ttl') {
      emitRockCrumbleBurst(rock.x, rock.y, rock.radius);
      driftingAsteroidStats.totalDespawnedTTL++;
    } else if (reason === 'bounds') {
      driftingAsteroidStats.totalDespawnedBounds++;
    }
  }
  rock.active = false;
  rock.x = PARKED_COORD;
  rock.y = PARKED_COORD;
  rock.prevX = PARKED_COORD;
  rock.prevY = PARKED_COORD;
  rock.vx = 0;
  rock.vy = 0;
  rock.angularVel = 0;
  rock.age = 0;
  rock.hitFlash = 0;
  syncAsteroidPolygonInPlace(rock);
}

function clampAsteroidVelocities(rock) {
  if (!Number.isFinite(rock.vx)) rock.vx = rock.baseVx;
  if (!Number.isFinite(rock.vy)) rock.vy = rock.baseVy;
  if (!Number.isFinite(rock.angularVel)) rock.angularVel = rock.baseSpin;

  const spdSq = rock.vx * rock.vx + rock.vy * rock.vy;
  const maxSpd = DRIFTING_ASTEROID_MAX_SPEED;
  if (spdSq > maxSpd * maxSpd) {
    const scale = maxSpd / Math.sqrt(spdSq);
    rock.vx *= scale;
    rock.vy *= scale;
  }

  const maxAng = DRIFTING_ASTEROID_MAX_ANGULAR_SPEED;
  if (rock.angularVel > maxAng) rock.angularVel = maxAng;
  else if (rock.angularVel < -maxAng) rock.angularVel = -maxAng;
}

function isSpawnPosClear(x, y, radius, ignoreIdx = -1) {
  // 1. Zewnetrzne obwiednie 3 planetoid + 4 mniejszych planetoid M-01..M-04
  for (let i = 0; i < planetoidStates.length; i++) {
    const ps = planetoidStates[i];
    const minD = ps.radius + radius + 75;
    const dx = x - ps.cx;
    const dy = y - ps.cy;
    if (dx * dx + dy * dy < minD * minD) return false;
  }
  for (let i = 0; i < minorPlanetoidStates.length; i++) {
    const mp = minorPlanetoidStates[i];
    const minD = mp.radius + radius + 55;
    const dx = x - mp.cx;
    const dy = y - mp.cy;
    if (dx * dx + dy * dy < minD * minD) return false;
  }
  // 2. Minimalny odstep od innych aktywnych brył (zero nakladania przy spawnie)
  for (let i = 0; i < MAX_DRIFTING_ASTEROIDS; i++) {
    if (i === ignoreIdx) continue;
    const other = driftingAsteroids[i];
    if (!other.active) continue;
    const minD = other.radius + radius + 140;
    const dx = x - other.x;
    const dy = y - other.y;
    if (dx * dx + dy * dy < minD * minD) return false;
  }
  return true;
}

function activateAsteroidAt(rock, x, y, initialAge = 0) {
  const jitter = (nextRand() - 0.5) * 6;
  const baseSpd = Math.max(
    DRIFTING_BASE_SPEED_MIN,
    Math.min(DRIFTING_BASE_SPEED_MAX, rock.shape.baseSpeed + jitter)
  );
  rock.active = true;
  rock.x = x;
  rock.y = y;
  rock.prevX = x;
  rock.prevY = y;
  rock.baseSpeed = baseSpd;
  rock.baseVx = ARENA_4_TAIL_DIR_X * baseSpd;
  rock.baseVy = ARENA_4_TAIL_DIR_Y * baseSpd;
  rock.vx = rock.baseVx;
  rock.vy = rock.baseVy;
  rock.angle = nextRand() * Math.PI * 2;
  rock.prevAngle = rock.angle;
  rock.baseSpin = rock.shape.baseSpin * (0.85 + nextRand() * 0.30);
  rock.angularVel = rock.baseSpin;
  rock.age = initialAge;
  rock.ttl = DRIFTING_ASTEROID_TTL;
  rock.hitFlash = 0;
  syncAsteroidPolygonInPlace(rock);
  driftingAsteroidStats.totalSpawned++;
}

function trySpawnOneAsteroidFromEdge() {
  let freeSlot = null;
  for (let i = 0; i < MAX_DRIFTING_ASTEROIDS; i++) {
    if (!driftingAsteroids[i].active) {
      freeSlot = driftingAsteroids[i];
      break;
    }
  }
  if (!freeSlot) return false;

  // Strefa pojawiania sie z przodu lotu: lewy brzeg (-260..-140) lub dolny-lewy (x: 0..4860, y: worldH+140..260)
  for (let attempt = 0; attempt < 10; attempt++) {
    const useLeftEdge = nextRand() < 0.58;
    let sx;
    let sy;
    if (useLeftEdge) {
      sx = -260 + nextRand() * 120; // -260 .. -140
      sy = 720 + nextRand() * (ARENA_4_WORLD_H - 960);
    } else {
      sx = nextRand() * Math.round(ARENA_4_WORLD_W * 0.64);
      sy = ARENA_4_WORLD_H + 140 + nextRand() * 120; // worldH+140 .. worldH+260
    }
    if (isSpawnPosClear(sx, sy, freeSlot.radius, freeSlot.index)) {
      activateAsteroidAt(freeSlot, sx, sy, 0);
      return true;
    }
  }
  return false;
}

export function resetDriftingAsteroids(seed = 0x243f6a88) {
  _rngState = (seed >>> 0) || 0x243f6a88;
  _fxCursor = 0;
  for (let i = 0; i < DEBRIS_FX_COUNT; i++) {
    _fxLife[i] = 0;
  }

  driftingAsteroidStats.activeCount = 0;
  driftingAsteroidStats.totalSpawned = 0;
  driftingAsteroidStats.totalDespawnedBounds = 0;
  driftingAsteroidStats.totalDespawnedTTL = 0;
  driftingAsteroidStats.totalPlanetoidBounces = 0;
  driftingAsteroidStats.totalRockBounces = 0;
  driftingAsteroidStats.totalBulletHits = 0;
  driftingAsteroidStats.totalExplosionHits = 0;
  driftingAsteroidStats.spawnCooldown = 3.8;

  for (let i = 0; i < MAX_DRIFTING_ASTEROIDS; i++) {
    parkAsteroid(driftingAsteroids[i], 'reset');
  }

  // Na starcie rundy 4 bryly sa juz rozlozone w wolnych przestrzeniach miedzy planetoidami
  for (let i = 0; i < INITIAL_CORRIDOR_SPAWNS.length && i < MAX_DRIFTING_ASTEROIDS; i++) {
    const pos = INITIAL_CORRIDOR_SPAWNS[i];
    activateAsteroidAt(driftingAsteroids[i], pos.x, pos.y, i * 2.5);
  }
  driftingAsteroidStats.activeCount = INITIAL_CORRIDOR_SPAWNS.length;
}

export function getActiveDriftingAsteroidCount() {
  let count = 0;
  for (let i = 0; i < MAX_DRIFTING_ASTEROIDS; i++) {
    if (driftingAsteroids[i].active) count++;
  }
  return count;
}

export function getDriftingAsteroidByPlatform(plat) {
  if (!plat || !plat.isDriftingAsteroid) return null;
  const idx = plat._asteroidIndex;
  if (typeof idx === 'number' && idx >= 0 && idx < MAX_DRIFTING_ASTEROIDS) {
    return driftingAsteroids[idx];
  }
  return null;
}

/**
 * Zwraca sile impulsu bazowego (dla skaly odniesienia r=70) wg klasy broni.
 */
function resolveBulletImpulseStrength(weaponId, damage) {
  const id = String(weaponId || '').toUpperCase();
  if (id === 'RAILGUN' || id === 'ORBITAL_RAILGUN') return 118;
  if (id === 'RPG7' || id === 'RPG') return 72;
  if (id === 'SNIPER' || id === 'BARRETT') return 54;
  if (id === 'TWIN_AUTOCANNON' || id === 'ORBITAL_AUTOCANNON') return 30;
  if (id === 'REVOLVER' || id === 'MAGNUM') return 28;
  if (id === 'SHOTGUN' || id === 'SAWED_OFF') return 18;
  if (id === 'MINIGUN') return 11;
  const dmgScale = (typeof damage === 'number' && Number.isFinite(damage) && damage > 0)
    ? Math.max(10, Math.min(48, damage * 0.62))
    : 15;
  return dmgScale;
}

/**
 * Przekazuje impuls liniowy i moment obrotowy (skalowany 1/r^2) trafionej bryle.
 */
export function applyBulletImpulseToDriftingAsteroid(rock, hitX, hitY, dirX, dirY, weaponId = 'AK47', damage = 24) {
  if (!rock || !rock.active) return false;
  const len = Math.hypot(dirX, dirY);
  const nx = len > 1e-5 ? (dirX / len) : 1;
  const ny = len > 1e-5 ? (dirY / len) : 0;

  const baseImpulse = resolveBulletImpulseStrength(weaponId, damage);
  const massScale = REF_MASS_R_SQ / Math.max(1000, rock.mass);
  const deltaV = baseImpulse * massScale;

  rock.vx += nx * deltaV;
  rock.vy += ny * deltaV;

  // Moment obrotowy od ramienia trafienia wzgledem srodka bryly
  const rx = hitX - rock.x;
  const ry = hitY - rock.y;
  const cross = rx * ny - ry * nx;
  const torqueImpulse = (cross / Math.max(1000, rock.mass)) * deltaV * 0.52;
  rock.angularVel += torqueImpulse;
  rock.hitFlash = Math.min(1.0, rock.hitFlash + 0.55);

  clampAsteroidVelocities(rock);
  driftingAsteroidStats.totalBulletHits++;
  emitRockImpactBurst(hitX, hitY, -nx, -ny, 4, 0.55);
  return true;
}

/**
 * Obsluga trafienia pociskiem gracza/bota/rakiety RPG przez plugin hook arena4.onBulletHit(bullet).
 * Zwraca true, jesli pocisk trafil aktywna bryle (przed trafieniem w glowna planetoide).
 */
export function handleDriftingAsteroidBulletHit(bullet) {
  if (!bullet) return false;
  const x1 = Number.isFinite(bullet.prevX) ? bullet.prevX : bullet.x;
  const y1 = Number.isFinite(bullet.prevY) ? bullet.prevY : bullet.y;
  const x2 = bullet.x;
  const y2 = bullet.y;
  if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) {
    return false;
  }

  let bestT = 1.0001;
  let bestRock = null;
  let bestX = x2;
  let bestY = y2;

  for (let i = 0; i < MAX_DRIFTING_ASTEROIDS; i++) {
    const rock = driftingAsteroids[i];
    if (!rock.active) continue;
    const plat = rock.platform;
    const h = intersectSegmentWithClosedPolygon(x1, y1, x2, y2, plat.polygon, plat._polyBounds, _rayHitScratch);
    if (h && h.hit && h.t < bestT) {
      bestT = h.t;
      bestRock = rock;
      bestX = h.x;
      bestY = h.y;
    }
  }

  if (!bestRock) return false;

  // Sprawdz, czy glowna lub mniejsza planetoida nie byla blizej na tym samym odcinku lotu
  for (let i = 0; i < ARENA_4_PLATFORMS.length; i++) {
    const plat = ARENA_4_PLATFORMS[i];
    if (!plat || !plat.isClosedPolygon || !plat.blocksBullets || plat.solid === false) continue;
    const h = intersectSegmentWithClosedPolygon(x1, y1, x2, y2, plat.polygon, plat._polyBounds, _rayHitScratch);
    if (h && h.hit && h.t < bestT - 1e-4) {
      return false;
    }
  }
  for (let i = 0; i < MINOR_PLANETOID_PLATFORMS.length; i++) {
    const plat = MINOR_PLANETOID_PLATFORMS[i];
    if (!plat || !plat.isClosedPolygon || !plat.blocksBullets || plat.solid === false) continue;
    const h = intersectSegmentWithClosedPolygon(x1, y1, x2, y2, plat.polygon, plat._polyBounds, _rayHitScratch);
    if (h && h.hit && h.t < bestT - 1e-4) {
      return false;
    }
  }

  const dirX = Number.isFinite(bullet.vx) ? bullet.vx : (x2 - x1);
  const dirY = Number.isFinite(bullet.vy) ? bullet.vy : (y2 - y1);
  applyBulletImpulseToDriftingAsteroid(bestRock, bestX, bestY, dirX, dirY, bullet.weaponId, bullet.damage);

  bullet.x = bestX;
  bullet.y = bestY;

  const hooks = getOrbitalEngineHooks();
  if (hooks && typeof hooks.spawnSparks === 'function') {
    hooks.spawnSparks(bestX, bestY, '#cbd5e1', 5);
  }
  return true;
}

/**
 * Fala uderzeniowa wybuchu (beczki, granaty, rakiety RPG, mozdzierz napalmowy):
 * radialny impuls odpychajacy + obrot skalowane 1/r^2 i dystansem od powierzchni.
 */
export function applyExplosionImpulseToDriftingAsteroids(expX, expY, radius = 145, context = null) {
  if (!Number.isFinite(expX) || !Number.isFinite(expY)) return false;
  const baseRadius = (typeof radius === 'number' && radius > 0) ? radius : 145;
  const effectRadius = Math.max(baseRadius * 2.15, baseRadius + 170);
  const srcWeapon = context && context.sourceWeapon ? String(context.sourceWeapon).toUpperCase() : '';
  const powerBase = (srcWeapon === 'RPG7' || srcWeapon === 'ORBITAL_MORTAR') ? 175 : 145;

  let affectedAny = false;
  for (let i = 0; i < MAX_DRIFTING_ASTEROIDS; i++) {
    const rock = driftingAsteroids[i];
    if (!rock.active) continue;

    const dx = rock.x - expX;
    const dy = rock.y - expY;
    const dist = Math.hypot(dx, dy);
    const surfaceDist = Math.max(0, dist - rock.radius);
    if (surfaceDist > effectRadius) continue;

    const factor = Math.max(0.18, 1.0 - (surfaceDist / effectRadius));
    const nx = dist > 1e-4 ? (dx / dist) : ARENA_4_TAIL_DIR_X;
    const ny = dist > 1e-4 ? (dy / dist) : ARENA_4_TAIL_DIR_Y;
    const massScale = REF_MASS_R_SQ / Math.max(1000, rock.mass);
    const impulse = powerBase * factor * massScale;

    rock.vx += nx * impulse;
    rock.vy += ny * impulse;

    // Delikatny spin wywolany asymetria fali uderzeniowej
    const spinSign = ((dx * ARENA_4_TAIL_DIR_Y - dy * ARENA_4_TAIL_DIR_X) >= 0) ? 1 : -1;
    rock.angularVel += spinSign * (0.45 + 0.65 * factor) * massScale;
    rock.hitFlash = Math.min(1.0, rock.hitFlash + 0.75 * factor);

    clampAsteroidVelocities(rock);
    driftingAsteroidStats.totalExplosionHits++;
    emitRockImpactBurst(rock.x - nx * rock.radius, rock.y - ny * rock.radius, nx, ny, 5, 0.45);
    affectedAny = true;
  }
  return affectedAny;
}

function resolveSinglePlanetoidBounce(rock, ps) {
  const minDist = ps.radius + rock.radius + PLANETOID_BOUNCE_PAD;
  const dx = rock.x - ps.cx;
  const dy = rock.y - ps.cy;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist) return;

  const dist = Math.sqrt(distSq);
  const nx = dist > 1e-4 ? (dx / dist) : ARENA_4_TAIL_DIR_X;
  const ny = dist > 1e-4 ? (dy / dist) : ARENA_4_TAIL_DIR_Y;

  // Twarda separacja na zewnetrznej obwiedni bezpieczenstwa (0 wnikania w skale/jaskinie)
  rock.x = ps.cx + nx * minDist;
  rock.y = ps.cy + ny * minDist;

  // Predkosc styczna powierzchni obracajacej sie planetoidy w punkcie kontaktu
  const pOmega = ps.angularVelocity || 0;
  const surfTangVx = -pOmega * (ny * ps.radius);
  const surfTangVy = pOmega * (nx * ps.radius);

  const vn = rock.vx * nx + rock.vy * ny;
  if (vn < 0) {
    rock.vx -= (1 + PLANETOID_RESTITUTION) * vn * nx;
    rock.vy -= (1 + PLANETOID_RESTITUTION) * vn * ny;
  } else if (vn < 12) {
    rock.vx += nx * 16;
    rock.vy += ny * 16;
  }

  // Przekazanie malego impulsu stycznego od obrotu planetoidy + podkrecenie skaly
  rock.vx += surfTangVx * 0.22;
  rock.vy += surfTangVy * 0.22;
  rock.angularVel += (-pOmega * 0.35) + ((rock.vx * ny - rock.vy * nx) / Math.max(80, rock.radius * 4)) * 0.12;
  rock.hitFlash = Math.min(1.0, rock.hitFlash + 0.45);

  clampAsteroidVelocities(rock);
  driftingAsteroidStats.totalPlanetoidBounces++;
  emitRockImpactBurst(ps.cx + nx * ps.radius, ps.cy + ny * ps.radius, nx, ny, 6, 0.45);
}

function resolvePlanetoidBounces(rock) {
  for (let pi = 0; pi < planetoidStates.length; pi++) {
    resolveSinglePlanetoidBounce(rock, planetoidStates[pi]);
  }
  for (let mi = 0; mi < minorPlanetoidStates.length; mi++) {
    resolveSinglePlanetoidBounce(rock, minorPlanetoidStates[mi]);
  }
}

function resolveRockToRockBounces() {
  for (let i = 0; i < MAX_DRIFTING_ASTEROIDS; i++) {
    const a = driftingAsteroids[i];
    if (!a.active) continue;
    for (let j = i + 1; j < MAX_DRIFTING_ASTEROIDS; j++) {
      const b = driftingAsteroids[j];
      if (!b.active) continue;

      const minDist = a.radius + b.radius + 4;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy;
      if (distSq >= minDist * minDist) continue;

      const dist = Math.sqrt(distSq);
      const nx = dist > 1e-4 ? (dx / dist) : 1;
      const ny = dist > 1e-4 ? (dy / dist) : 0;
      const overlap = minDist - dist;

      const invMa = 1 / a.mass;
      const invMb = 1 / b.mass;
      const invSum = invMa + invMb;

      a.x -= nx * overlap * (invMa / invSum);
      a.y -= ny * overlap * (invMa / invSum);
      b.x += nx * overlap * (invMb / invSum);
      b.y += ny * overlap * (invMb / invSum);

      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const vn = rvx * nx + rvy * ny;
      if (vn < 0) {
        const jImp = -(1 + ROCK_ROCK_RESTITUTION) * vn / invSum;
        a.vx -= jImp * invMa * nx;
        a.vy -= jImp * invMa * ny;
        b.vx += jImp * invMb * nx;
        b.vy += jImp * invMb * ny;

        const tang = (-rvx * ny + rvy * nx) * 0.0022;
        a.angularVel -= tang;
        b.angularVel += tang;

        clampAsteroidVelocities(a);
        clampAsteroidVelocities(b);
        driftingAsteroidStats.totalRockBounces++;
        emitRockImpactBurst(a.x + nx * a.radius, a.y + ny * a.radius, nx, ny, 4, 0.30);
      }
    }
  }
}

function isPlayerPressedAgainstPlanetoid(c, pW, pH) {
  const cx = c.x + pW * 0.5;
  const cy = c.y + pH * 0.5;
  for (let pi = 0; pi < planetoidStates.length; pi++) {
    const ps = planetoidStates[pi];
    const checkR = ps.radius + 70;
    const dx = cx - ps.cx;
    const dy = cy - ps.cy;
    if (dx * dx + dy * dy > checkR * checkR) continue;
    const plats = ps.platforms;
    for (let k = 0; k < plats.length; k++) {
      const plat = plats[k];
      if (!plat || !plat.isClosedPolygon || !Array.isArray(plat.polygon)) continue;
      const b = plat._polyBounds;
      if (b && (c.x + pW <= b.minX || c.x >= b.maxX || c.y + pH <= b.minY || c.y >= b.maxY)) continue;
      const hit = resolveAABBvsClosedPolygon(c.x, c.y, pW, pH, plat.polygon, b);
      if (hit && hit.hit) return ps;
    }
  }
  for (let mi = 0; mi < minorPlanetoidStates.length; mi++) {
    const mp = minorPlanetoidStates[mi];
    const checkR = mp.radius + 70;
    const dx = cx - mp.cx;
    const dy = cy - mp.cy;
    if (dx * dx + dy * dy > checkR * checkR) continue;
    const plat = mp.platform;
    if (!plat || !plat.isClosedPolygon || !Array.isArray(plat.polygon)) continue;
    const b = plat._polyBounds;
    if (b && (c.x + pW <= b.minX || c.x >= b.maxX || c.y + pH <= b.minY || c.y >= b.maxY)) continue;
    const hit = resolveAABBvsClosedPolygon(c.x, c.y, pW, pH, plat.polygon, b);
    if (hit && hit.hit) return mp;
  }
  return null;
}

function resolveCombatantsAndBarrelsAgainstAsteroids(combatants, pinnedOperator) {
  const hooks = getOrbitalEngineHooks();
  const barrels = (hooks && typeof hooks.getActiveBarrels === 'function')
    ? hooks.getActiveBarrels()
    : ((typeof window !== 'undefined' && Array.isArray(window.hazardsBarrels)) ? window.hazardsBarrels : null);

  for (let i = 0; i < MAX_DRIFTING_ASTEROIDS; i++) {
    const rock = driftingAsteroids[i];
    if (!rock.active) continue;
    const plat = rock.platform;
    const stepDx = rock.x - rock.prevX;
    const stepDy = rock.y - rock.prevY;
    const stepDAng = rock.angle - rock.prevAngle;
    const bounds = plat._polyBounds;

    // 1. Gracze i boty: przenoszenie stojacej postaci + anty-zgniatanie
    if (Array.isArray(combatants)) {
      for (let ci = 0; ci < combatants.length; ci++) {
        const c = combatants[ci];
        if (!c || c.isDead || c.isRemote || (pinnedOperator && c === pinnedOperator)) continue;

        const pW = c.w || 24;
        const pH = getPlayerColliderHeight(c);
        const standingOnRock = !!(c.onGround && c.currentPlatform === plat);

        if (standingOnRock) {
          const feetRelX = (c.x + pW * 0.5) - rock.prevX;
          const feetRelY = (c.y + pH) - rock.prevY;
          const rotDx = -stepDAng * feetRelY * 0.45;
          const rotDy = stepDAng * feetRelX * 0.45;
          c.x += stepDx + rotDx;
          c.y += stepDy + rotDy;
        }

        if (c.x + pW <= bounds.minX - 2 || c.x >= bounds.maxX + 2 || c.y + pH <= bounds.minY - 2 || c.y >= bounds.maxY + 2) {
          continue;
        }

        _mtvScratch.vy = c.vy || 0;
        _mtvScratch.prevBottom = c.y + pH;
        _mtvScratch.prevX = c.x;
        _mtvScratch.prevY = c.y;
        const res = resolveAABBvsClosedPolygon(c.x, c.y, pW, pH, plat.polygon, bounds, _mtvScratch);
        if (res && res.hit) {
          const beforeX = c.x;
          const beforeY = c.y;
          c.x += res.dx;
          c.y += res.dy;

          // Anty-zgniatanie: jesli bryla dociska postac do sciany glownej planetoidy,
          // cofnij postac i lagodnie odbij sama bryle od planetoidy!
          const crushPs = isPlayerPressedAgainstPlanetoid(c, pW, pH);
          if (crushPs) {
            c.x = beforeX;
            c.y = beforeY;
            const awayX = rock.x - crushPs.cx;
            const awayY = rock.y - crushPs.cy;
            const awayLen = Math.hypot(awayX, awayY) || 1;
            const anx = awayX / awayLen;
            const any = awayY / awayLen;
            rock.x += anx * (Math.hypot(res.dx, res.dy) + 12);
            rock.y += any * (Math.hypot(res.dx, res.dy) + 12);
            rock.vx = Math.abs(rock.vx) * anx + anx * 45;
            rock.vy = Math.abs(rock.vy) * any + any * 45;
            clampAsteroidVelocities(rock);
            syncAsteroidPolygonInPlace(rock);
          } else {
            if (res.ny < WALKABLE_POLYGON_NY_THRESHOLD && (c.vy || 0) >= -0.5) {
              c.vy = 0;
              c.onGround = true;
              c.currentPlatform = plat;
            }
          }
        }
      }
    }

    // 2. Beczki: przenoszenie na wierzchu bryly + inwalidacja cache spoczynku
    if (Array.isArray(barrels)) {
      for (let bi = 0; bi < barrels.length; bi++) {
        const bar = barrels[bi];
        if (!bar || bar.isDead) continue;
        const bw = bar.w || 26;
        const bh = bar.h || 38;
        if (bar.x + bw <= bounds.minX - 6 || bar.x >= bounds.maxX + 6 || bar.y + bh <= bounds.minY - 12 || bar.y >= bounds.maxY + 6) {
          continue;
        }
        bar._restValid = false;
        bar._restPlat = null;
        if (bar.onGround && (bar.y + bh) <= bounds.minY + bh + 18) {
          bar.x += stepDx;
          bar.y += stepDy;
        }
        const bRes = resolveAABBvsClosedPolygon(bar.x, bar.y, bw, bh, plat.polygon, bounds);
        if (bRes && bRes.hit) {
          bar.x += bRes.dx;
          bar.y += bRes.dy;
          if (bRes.ny > -0.62) {
            bar.onGround = false;
          }
        }
      }
    }
  }
}

export function updateDriftingAsteroids(dt, combatants = null, pinnedOperator = null) {
  const safeDt = (typeof dt === 'number' && dt > 0 && dt < 0.1) ? dt : (1 / 60);

  // 1. Krok fizyki wszystkich aktywnych brył + powolne sciaganie do bazowego dryfu (+0.96, -0.28)
  const velRelax = Math.min(1, safeDt * 0.55);
  const spinRelax = Math.min(1, safeDt * 0.72);

  for (let i = 0; i < MAX_DRIFTING_ASTEROIDS; i++) {
    const rock = driftingAsteroids[i];
    if (!rock.active) continue;

    rock.prevX = rock.x;
    rock.prevY = rock.y;
    rock.prevAngle = rock.angle;

    rock.vx += (rock.baseVx - rock.vx) * velRelax;
    rock.vy += (rock.baseVy - rock.vy) * velRelax;
    rock.angularVel += (rock.baseSpin - rock.angularVel) * spinRelax;
    clampAsteroidVelocities(rock);

    rock.x += rock.vx * safeDt;
    rock.y += rock.vy * safeDt;
    rock.angle += rock.angularVel * safeDt;
    rock.age += safeDt;
    if (rock.hitFlash > 0) {
      rock.hitFlash = Math.max(0, rock.hitFlash - safeDt * 2.8);
    }

    // Strefa znikania (despawn za prawym/gornym-prawym brzegiem lub bezpiecznik TTL = 65s)
    const outOfBounds = (
      rock.x > ARENA_4_WORLD_W + 280 ||
      rock.y < -280 ||
      rock.x < -520 ||
      rock.y > ARENA_4_WORLD_H + 520
    );
    if (outOfBounds) {
      parkAsteroid(rock, 'bounds');
      continue;
    }
    if (rock.age >= rock.ttl) {
      parkAsteroid(rock, 'ttl');
      continue;
    }

    // Odbicia od zewnetrznych obwiedni 3 glownych planetoid
    resolvePlanetoidBounces(rock);
  }

  // 2. Odbicia rock-vs-rock + ponowna ochrona obwiedni planetoid
  resolveRockToRockBounces();
  for (let i = 0; i < MAX_DRIFTING_ASTEROIDS; i++) {
    const rock = driftingAsteroids[i];
    if (!rock.active) continue;
    resolvePlanetoidBounces(rock);
    syncAsteroidPolygonInPlace(rock);
  }

  // 3. Przenoszenie graczy i beczek + anty-zgniatanie
  resolveCombatantsAndBarrelsAgainstAsteroids(combatants, pinnedOperator);

  // 4. Spawn nowej bryly wylacznie gdy activeCount < MAX_DRIFTING_ASTEROIDS (6)
  let activeNow = getActiveDriftingAsteroidCount();
  if (activeNow < MAX_DRIFTING_ASTEROIDS) {
    driftingAsteroidStats.spawnCooldown -= safeDt;
    if (driftingAsteroidStats.spawnCooldown <= 0) {
      const spawned = trySpawnOneAsteroidFromEdge();
      if (spawned) {
        activeNow++;
        driftingAsteroidStats.spawnCooldown = 3.5 + nextRand() * 2.0; // 3.5..5.5 s
      } else {
        driftingAsteroidStats.spawnCooldown = 0.45;
      }
    }
  }
  driftingAsteroidStats.activeCount = activeNow;

  // 5. Krok prealokowanych czasteczek pylu z odbic / rozkruszenia TTL
  for (let i = 0; i < DEBRIS_FX_COUNT; i++) {
    if (_fxLife[i] <= 0) continue;
    _fxLife[i] -= safeDt;
    _fxX[i] += _fxVx[i] * safeDt;
    _fxY[i] += _fxVy[i] * safeDt;
  }
}

/**
 * Renderuje aktywne wyprzedzane bryly odlamkow w przestrzeni swiata.
 * Kazda bryla ma krotki, subtelny ogonek pylu za prawa-gorna krawedzia (slabszy niz planetoidy).
 * ZERO shadowBlur > 0, ZERO gradientow, ZERO ctx.filter, ZERO alokacji.
 */
export function drawDriftingAsteroids(ctx, nowTime = 0) {
  if (!ctx) return;

  // 1. Subtelne krotkie pasma pylu zgodne z katem nurtu rzeki 3D ku (vpX, vpY)
  ctx.strokeStyle = '#5a687d';
  for (let tier = 0; tier < 2; tier++) {
    const isCenter = tier === 0;
    ctx.globalAlpha = isCenter ? 0.13 : 0.08;
    ctx.lineWidth = isCenter ? 1.3 : 0.9;
    ctx.beginPath();
    let any = false;
    for (let i = 0; i < MAX_DRIFTING_ASTEROIDS; i++) {
      const rock = driftingAsteroids[i];
      if (!rock.active) continue;
      computeRiverFlowDirection(rock.x, rock.y, undefined, undefined, undefined, undefined, undefined, _tailDirScratch);
      const fdx = _tailDirScratch.dx;
      const fdy = _tailDirScratch.dy;
      const perpX = -fdy;
      const perpY = fdx;
      const r = rock.radius;
      const tailBaseX = rock.x + fdx * (r * 0.72);
      const tailBaseY = rock.y + fdy * (r * 0.72);
      const pulse = 0.88 + 0.12 * Math.sin(nowTime * 4.5 + i * 1.9);
      if (isCenter) {
        const len = 22 * pulse;
        ctx.moveTo(tailBaseX, tailBaseY);
        ctx.lineTo(tailBaseX + fdx * len, tailBaseY + fdy * len);
      } else {
        const off = r * 0.30;
        const len = 14 * pulse;
        ctx.moveTo(tailBaseX + perpX * off, tailBaseY + perpY * off);
        ctx.lineTo(tailBaseX + perpX * off + fdx * len, tailBaseY + perpY * off + fdy * len);
        ctx.moveTo(tailBaseX - perpX * off, tailBaseY - perpY * off);
        ctx.lineTo(tailBaseX - perpX * off + fdx * len, tailBaseY - perpY * off + fdy * len);
      }
      any = true;
    }
    if (any) ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // 2. Pelne bryly skalne odlamkow (malowane WebP z drifting_planetoid_rocks.webp 2x2 lub fallback Canvas2D 1:1)
  const rocksSheet = getDriftingRocksSheetImage();
  const useSpriteSheet = !!(rocksSheet && typeof ctx.drawImage === 'function');
  const cellW = useSpriteSheet ? (rocksSheet.naturalWidth / DRIFTING_ROCKS_SHEET_COLS) : 0;
  const cellH = useSpriteSheet ? (rocksSheet.naturalHeight / DRIFTING_ROCKS_SHEET_ROWS) : 0;

  for (let i = 0; i < MAX_DRIFTING_ASTEROIDS; i++) {
    const rock = driftingAsteroids[i];
    if (!rock.active) continue;
    const poly = rock.platform.polygon;
    const n = poly.length;
    if (n < 3) continue;

    if (useSpriteSheet) {
      const variant = (rock.shape.spriteVariant !== undefined ? rock.shape.spriteVariant : i) & 3;
      const col = variant & 1;
      const row = variant >> 1;
      const drawR = rock.collisionRadius * (rock.shape.spriteDrawScale || 1.18);
      ctx.save();
      ctx.translate(rock.x, rock.y);
      ctx.rotate(rock.angle);
      ctx.drawImage(
        rocksSheet,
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

      if (rock.hitFlash > 0.15) {
        ctx.beginPath();
        ctx.moveTo(poly[0].x, poly[0].y);
        for (let v = 1; v < n; v++) {
          ctx.lineTo(poly[v].x, poly[v].y);
        }
        ctx.closePath();
        ctx.strokeStyle = '#e2e8f0';
        ctx.globalAlpha = Math.min(0.85, rock.hitFlash);
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      continue;
    }

    ctx.beginPath();
    ctx.moveTo(poly[0].x, poly[0].y);
    for (let v = 1; v < n; v++) {
      ctx.lineTo(poly[v].x, poly[v].y);
    }
    ctx.closePath();
    ctx.fillStyle = rock.shape.fill;
    ctx.fill();

    // Wewnetrzna krawedz/zalamanie skaly
    ctx.strokeStyle = rock.shape.ridge;
    ctx.globalAlpha = 0.48;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    const a = poly[1];
    const b = poly[n >> 1];
    const c = poly[n - 2];
    ctx.moveTo(a.x * 0.65 + rock.x * 0.35, a.y * 0.65 + rock.y * 0.35);
    ctx.lineTo(b.x * 0.55 + rock.x * 0.45, b.y * 0.55 + rock.y * 0.45);
    ctx.lineTo(c.x * 0.62 + rock.x * 0.38, c.y * 0.62 + rock.y * 0.38);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Zewnetrzny kontur 1:1 (lekko rozjasniony przy trafieniu / odbiciu)
    ctx.strokeStyle = rock.hitFlash > 0.15 ? '#e2e8f0' : rock.shape.stroke;
    ctx.lineWidth = rock.hitFlash > 0.15 ? 2.6 : 2.1;
    ctx.stroke();

    // Subtelny akcent chodzonych gornych krawedzi (ny < -0.62)
    ctx.strokeStyle = rock.shape.rim;
    ctx.globalAlpha = 0.62;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let e = 0; e < n; e++) {
      const norm = getPolygonEdgeOutwardNormal(poly, e, 1);
      if (norm && norm.ny < WALKABLE_POLYGON_NY_THRESHOLD) {
        const p0 = poly[e];
        const p1 = poly[(e + 1) % n];
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
      }
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // 3. Czasteczki pylu i iskier z odbic / rozkruszenia TTL
  for (let i = 0; i < DEBRIS_FX_COUNT; i++) {
    const life = _fxLife[i];
    if (life <= 0) continue;
    const frac = life / (_fxMaxLife[i] || 1);
    const sz = _fxSize[i];
    ctx.globalAlpha = frac * (_fxKind[i] === 1 ? 0.85 : 0.36);
    ctx.fillStyle = _fxKind[i] === 1 ? '#fef08a' : '#6b7c93';
    ctx.fillRect(_fxX[i] - sz * 0.5, _fxY[i] - sz * 0.5, sz, sz);
  }
  ctx.globalAlpha = 1;
}

// Inicjalizacja domyslnego stanu startowego (4 aktywne bryly w wolnych korytarzach)
resetDriftingAsteroids();
