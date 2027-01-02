// =========================================================================
// ARENAS/ARENA4/TURRETCOREEVENT.JS - DRYFUJACA SKALA Z MODULEM DZIAL (ETAP 1)
// Czysty modul DAG (bez cykli). ZERO EMOJIS. ZERO shadowBlur, ZERO gradientow,
// ZERO ctx.filter, ZERO alokacji w update() / draw().
//
// Obsluguje:
// - Maszyne stanow cyklu: COOLDOWN -> ROCK_ACTIVE -> MODULE_LOOSE -> MODULE_CARRIED -> TURRET_SESSION
// - Anti-repeat generator 8 niepowtarzalnych korytarzy lotu (naprzemienne L/P)
// - Twarda separacja i lekkie, masywne odbicie od planetoid (P-01 / P-02 / P-03)
// - HP = 400 i 4 fazy uszkodzen (1 sprite -> 3 poszarpane kawalki -> rozpad/zanik)
// - Fizyke luznego modulu, auto-podniesienie (48 px), upuszczanie po smierci (0.4 s cooldown)
// - Lekki wskaznik kierunkowy HUD (mobile-friendly) dla skaly / modulu / nosiciela / terminali
// =========================================================================

import { ARENA_4_WORLD_W, ARENA_4_WORLD_H, ARENA_4_ABYSS_DEATH_Y } from './layout.js';
import { planetoidStates } from './planetoidPhysics.js';
import {
  CORE_ROCK_SPRITE_PATH,
  CORE_ROCK_SPRITE_CROP,
  CORE_ROCK_DEFAULT_SIZE,
  CORE_ROCK_DEFAULT_SEED,
  bakeCoreRockShatter
} from './coreRockShatter.js';
import {
  CORE_ROCK_PLATFORM_RADIUS,
  CORE_ROCK_PLATFORM_DRAW_SIZE,
  CORE_ROCK_MAX_SPEED,
  CORE_ROCK_MIN_SPEED,
  CORE_ROCK_BOUNDS,
  coreRockPlatform,
  syncCoreRockPlatform,
  parkCoreRockPlatform,
  registerCoreRockCombatants,
  releaseCombatantsFromCoreRock,
  resolveCoreRockPlanetoidCollisions,
  resolveCoreRockArenaBounds,
  resolveLooseModuleArenaBounds,
  resolveCombatantsAgainstCoreRock
} from './coreRockPlatform.js';
import { getDebrisRocksSheetImage, isDrawableImage } from './assets.js';
import { getOrbitalEngineHooks } from '../../killstreaks/arenaSpecialBridge.js';

export { CORE_ROCK_SPRITE_PATH, CORE_ROCK_SPRITE_CROP, coreRockPlatform };

export const CORE_ROCK_MAX_HP = 400;
export const CORE_ROCK_RADIUS = CORE_ROCK_PLATFORM_RADIUS;
export const CORE_ROCK_DRAW_SIZE = CORE_ROCK_PLATFORM_DRAW_SIZE;
export const CORE_INITIAL_SPAWN_DELAY = 15.0;
export const CORE_SHORT_COOLDOWN = 20.0;
export const CORE_POST_TURRET_COOLDOWN = 50.0;
export const CORE_MODULE_TTL = 22.0;
export const CORE_MODULE_PICKUP_RADIUS = 64;
export const CORE_MODULE_DROP_COOLDOWN = 0.4;
export const CORE_HIT_FLASH_DURATION = 0.065;
export const CORE_HP_BAR_HIDE_DELAY = 3.5;
export const CORE_SHARD_FADE_DURATION = 2.2;
export const CORE_PHASE2_THRESHOLD = 0.75; // <= 75% HP (300)
export const CORE_PHASE3_THRESHOLD = 0.35; // <= 35% HP (140)
export const CORE_ROCK_CRUISE_SPEED_MIN = 110;
export const CORE_ROCK_CRUISE_SPEED_MAX = 165;
export const CORE_MIN_CROSS_TIME = 26.0;
export const CORE_MAX_CROSS_TIME = 36.0;
export const CORE_ABYSS_SAFE_MARGIN_Y = 580;

const MAX_CORE_PARTICLES = 64;
const TWO_PI = Math.PI * 2;
const _bounceScratch = {
  hit: false, emitFx: false, count: 0, contactX: 0, contactY: 0, nx: 0, ny: 0, impactSpeed: 0
};

// 8 distinct safe interior spawn zones inside CORE_ROCK_BOUNDS (clear of P-01..P-03 and M-01..M-04).
// Alternating LEFT / RIGHT hemisphere prevents consecutive spawns in the same side or base.
export const CORE_FLIGHT_CORRIDORS = Object.freeze([
  Object.freeze({ id: 'nw_high_corridor', entrySide: 'LEFT',  startX: 2720, startY: 660,  endX: 5200, endY: 1120, heading: 0.18,  arcSign: 1,  arcMin: 20, arcMax: 45 }),
  Object.freeze({ id: 'ne_high_gap',      entrySide: 'RIGHT', startX: 5400, startY: 640,  endX: 2680, endY: 1080, heading: 2.98,  arcSign: -1, arcMin: 20, arcMax: 45 }),
  Object.freeze({ id: 'central_north',    entrySide: 'LEFT',  startX: 3180, startY: 1220, endX: 4860, endY: 3120, heading: 0.52,  arcSign: 1,  arcMin: 22, arcMax: 48 }),
  Object.freeze({ id: 'east_outer_mid',   entrySide: 'RIGHT', startX: 6620, startY: 2060, endX: 3420, endY: 1180, heading: -2.72, arcSign: -1, arcMin: 22, arcMax: 48 }),
  Object.freeze({ id: 'west_mid_flank',   entrySide: 'LEFT',  startX: 2480, startY: 1680, endX: 5980, endY: 2980, heading: 0.36,  arcSign: -1, arcMin: 22, arcMax: 48 }),
  Object.freeze({ id: 'south_east_outer', entrySide: 'RIGHT', startX: 6260, startY: 3180, endX: 2980, endY: 1480, heading: -2.62, arcSign: 1,  arcMin: 20, arcMax: 45 }),
  Object.freeze({ id: 'central_south',    entrySide: 'LEFT',  startX: 3660, startY: 3160, endX: 6220, endY: 1920, heading: -0.45, arcSign: 1,  arcMin: 20, arcMax: 45 }),
  Object.freeze({ id: 'south_west_rim',   entrySide: 'RIGHT', startX: 960,  startY: 3420, endX: 3920, endY: 1580, heading: -0.58, arcSign: -1, arcMin: 22, arcMax: 46 })
]);

// Deterministic optional PRNG hook for reproducible tests
let _rngState = 0;
let _useSeededRng = false;

function nextRand() {
  if (!_useSeededRng) return Math.random();
  _rngState |= 0;
  _rngState = (_rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(_rngState ^ (_rngState >>> 15), 1 | _rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// Preallocated particle pool (sparks, stone chips, core dissipate motes)
export const coreRockParticles = new Array(MAX_CORE_PARTICLES);
for (let i = 0; i < MAX_CORE_PARTICLES; i++) {
  coreRockParticles[i] = {
    active: false,
    kind: 0, // 0 = stone chip, 1 = energy spark, 2 = ember/dust
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 3,
    life: 0,
    maxLife: 0.4,
    color: '#cbd5e1'
  };
}
let _particleCursor = 0;

// Preallocated 3 flying shatter shards (Phase 4)
export const coreRockShards = new Array(3);
for (let i = 0; i < 3; i++) {
  coreRockShards[i] = {
    active: false,
    index: i,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    angularVel: 0,
    alpha: 0,
    age: 0,
    maxAge: CORE_SHARD_FADE_DURATION,
    dirX: 0,
    dirY: -1
  };
}

// Reusable cached shatter bake (built ONCE outside draw())
let _shatterAssets = null;
let _shatterBakedSourceRef = undefined; // tracks exact source image reference (null or Image) to prevent rebaking
let _standaloneSpriteImg = null;
let _standaloneSpriteLoading = false;

function ensureCoreRockShatterAssets() {
  if (_shatterAssets && _shatterAssets.usesSourceImage) return _shatterAssets;

  // Prefer preloaded debris sheet when crop is active (zero extra network load)
  let sourceImg = null;
  if (CORE_ROCK_SPRITE_CROP) {
    const sheet = getDebrisRocksSheetImage();
    if (isDrawableImage(sheet)) sourceImg = sheet;
  } else if (isDrawableImage(_standaloneSpriteImg)) {
    sourceImg = _standaloneSpriteImg;
  } else if (!_standaloneSpriteLoading && typeof Image !== 'undefined') {
    _standaloneSpriteLoading = true;
    const img = new Image();
    img.onload = () => {
      _standaloneSpriteImg = img;
      _shatterBakedSourceRef = img;
      _shatterAssets = bakeCoreRockShatter(img, CORE_ROCK_DEFAULT_SIZE, {
        seed: CORE_ROCK_DEFAULT_SEED,
        crop: null
      });
    };
    img.src = CORE_ROCK_SPRITE_PATH;
  }

  // Only bake ONCE per distinct source reference (never retry on mock/headless canvas!)
  if (_shatterAssets && _shatterBakedSourceRef === sourceImg) {
    return _shatterAssets;
  }

  _shatterBakedSourceRef = sourceImg;
  _shatterAssets = bakeCoreRockShatter(sourceImg, CORE_ROCK_DEFAULT_SIZE, {
    seed: CORE_ROCK_DEFAULT_SEED,
    crop: CORE_ROCK_SPRITE_CROP
  });
  return _shatterAssets;
}

export function prepareCoreRockShatterAssets() {
  return ensureCoreRockShatterAssets();
}

export function getCoreRockShatterAssets() {
  return _shatterAssets;
}

export const turretCoreState = {
  // 'COOLDOWN' | 'ROCK_ACTIVE' | 'MODULE_LOOSE' | 'MODULE_CARRIED' | 'TURRET_SESSION'
  phase: 'COOLDOWN',
  spawnTimer: CORE_INITIAL_SPAWN_DELAY,
  lastCorridorId: null,
  lastEntrySide: null,
  spawnCount: 0,
  animTime: 0,

  // Active drifting rock
  rock: {
    active: false,
    x: 0,
    y: 0,
    startX: 0,
    startY: 0,
    endX: 0,
    endY: 0,
    vx: 0,
    vy: 0,
    baseVx: 0,
    baseVy: 0,
    bounceCount: 0,
    bounceFxCooldown: 0,
    radius: CORE_ROCK_RADIUS,
    drawSize: CORE_ROCK_DRAW_SIZE,
    angle: 0,
    angularVel: 0,
    hp: CORE_ROCK_MAX_HP,
    maxHp: CORE_ROCK_MAX_HP,
    damagePhase: 1, // 1: 100-75%, 2: 75-35%, 3: 35-1%, 4: 0% shattered
    corridorId: null,
    entrySide: 'LEFT',
    travelElapsed: 0,
    travelDuration: 30.0,
    arcAmp: 0,
    steerOffsetX: 0,
    steerOffsetY: 0,
    recoilX: 0,
    recoilY: 0,
    recoilVx: 0,
    recoilVy: 0,
    hitFlashTimer: 0,
    hpBarTimer: 0,
    sparkTimer: 0,
    shatterFlashTimer: 0,
    shatterFlashX: 0,
    shatterFlashY: 0
  },

  // Loose core module waiting to be picked up
  module: {
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    ttl: CORE_MODULE_TTL,
    maxTtl: CORE_MODULE_TTL,
    pickupCooldown: 0,
    bobPhase: 0
  },

  // Current living carrier entity
  carrier: null
};

const _turretCoreSnapshot = {
  phase: 'COOLDOWN', rockActive: false, rockX: 0, rockY: 0, rockVx: 0, rockVy: 0,
  rockRadius: CORE_ROCK_RADIUS, rockHp: 0, rockMaxHp: CORE_ROCK_MAX_HP,
  moduleActive: false, moduleX: 0, moduleY: 0, moduleVx: 0, moduleVy: 0,
  moduleTtl: 0, modulePickupCooldown: 0, carrier: null, planetoids: planetoidStates
};

export function getTurretCoreSnapshot() {
  const r = turretCoreState.rock;
  const m = turretCoreState.module;
  _turretCoreSnapshot.phase = turretCoreState.phase;
  _turretCoreSnapshot.rockActive = !!r.active;
  _turretCoreSnapshot.rockX = r.x + r.recoilX;
  _turretCoreSnapshot.rockY = r.y + r.recoilY;
  _turretCoreSnapshot.rockVx = r.vx;
  _turretCoreSnapshot.rockVy = r.vy;
  _turretCoreSnapshot.rockRadius = r.radius;
  _turretCoreSnapshot.rockHp = r.hp;
  _turretCoreSnapshot.rockMaxHp = r.maxHp;
  _turretCoreSnapshot.moduleActive = !!m.active;
  _turretCoreSnapshot.moduleX = m.x;
  _turretCoreSnapshot.moduleY = m.y;
  _turretCoreSnapshot.moduleVx = m.vx;
  _turretCoreSnapshot.moduleVy = m.vy;
  _turretCoreSnapshot.moduleTtl = m.ttl;
  _turretCoreSnapshot.modulePickupCooldown = m.pickupCooldown;
  _turretCoreSnapshot.carrier = turretCoreState.carrier;
  return _turretCoreSnapshot;
}

function spawnCoreParticle(kind, x, y, vx, vy, size, maxLife, color) {
  const p = coreRockParticles[_particleCursor];
  _particleCursor = (_particleCursor + 1) % MAX_CORE_PARTICLES;
  p.active = true;
  p.kind = kind;
  p.x = x;
  p.y = y;
  p.vx = vx;
  p.vy = vy;
  p.size = size;
  p.life = maxLife;
  p.maxLife = maxLife;
  p.color = color;
}

function emitHitBurst(x, y, nx, ny, count = 4) {
  for (let i = 0; i < count; i++) {
    const spread = (nextRand() - 0.5) * 1.4;
    const baseAng = Math.atan2(ny, nx) + spread;
    const spd = 75 + nextRand() * 145;
    const isSpark = (i & 1) === 1;
    spawnCoreParticle(
      isSpark ? 1 : 0,
      x,
      y,
      Math.cos(baseAng) * spd,
      Math.sin(baseAng) * spd,
      isSpark ? 2.2 : (3.0 + nextRand() * 2.5),
      isSpark ? (0.18 + nextRand() * 0.14) : (0.34 + nextRand() * 0.22),
      isSpark ? (nextRand() < 0.5 ? '#38bdf8' : '#fbbf24') : '#64748b'
    );
  }
}

function emitFissureSpark(x, y, count = 1) {
  for (let i = 0; i < count; i++) {
    const a = nextRand() * TWO_PI;
    const spd = 45 + nextRand() * 95;
    const isAmber = nextRand() < 0.45;
    spawnCoreParticle(
      1,
      x + Math.cos(a) * 10,
      y + Math.sin(a) * 10,
      Math.cos(a) * spd,
      Math.sin(a) * spd,
      2.0 + nextRand() * 1.6,
      0.22 + nextRand() * 0.20,
      isAmber ? '#fbbf24' : '#38bdf8'
    );
  }
}

function emitShatterBurst(x, y) {
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TWO_PI + (nextRand() - 0.5) * 0.25;
    const spd = 95 + nextRand() * 185;
    const isChip = (i % 3 === 0);
    spawnCoreParticle(
      isChip ? 0 : 1,
      x + Math.cos(a) * 12,
      y + Math.sin(a) * 12,
      Math.cos(a) * spd,
      Math.sin(a) * spd,
      isChip ? (4.0 + nextRand() * 3.0) : (2.6 + nextRand() * 2.2),
      isChip ? (0.65 + nextRand() * 0.45) : (0.35 + nextRand() * 0.30),
      isChip ? '#475569' : (i % 2 === 0 ? '#38bdf8' : '#fbbf24')
    );
  }
}

function emitDissipateBurst(x, y) {
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TWO_PI;
    const spd = 45 + nextRand() * 90;
    spawnCoreParticle(
      1,
      x,
      y,
      Math.cos(a) * spd,
      Math.sin(a) * spd,
      2.4,
      0.35 + nextRand() * 0.2,
      i % 2 === 0 ? '#22d3ee' : '#f59e0b'
    );
  }
}

function clearCarrierFlag() {
  if (turretCoreState.carrier) {
    turretCoreState.carrier.hasTurretCore = false;
    turretCoreState.carrier = null;
  }
}

export function resetTurretCoreEvent(seed = undefined) {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    _useSeededRng = true;
    _rngState = (seed >>> 0) || 1;
  } else {
    _useSeededRng = false;
    _rngState = 0;
  }

  clearCarrierFlag();
  turretCoreState.phase = 'COOLDOWN';
  turretCoreState.spawnTimer = CORE_INITIAL_SPAWN_DELAY;
  turretCoreState.lastCorridorId = null;
  turretCoreState.lastEntrySide = null;
  turretCoreState.spawnCount = 0;
  turretCoreState.animTime = 0;

  const r = turretCoreState.rock;
  r.active = false;
  parkCoreRockPlatform();
  r.hp = CORE_ROCK_MAX_HP;
  r.maxHp = CORE_ROCK_MAX_HP;
  r.damagePhase = 1;
  r.recoilX = 0;
  r.recoilY = 0;
  r.recoilVx = 0;
  r.recoilVy = 0;
  r.steerOffsetX = 0;
  r.steerOffsetY = 0;
  r.baseVx = 0;
  r.baseVy = 0;
  r.bounceCount = 0;
  r.bounceFxCooldown = 0;
  r.hitFlashTimer = 0;
  r.hpBarTimer = 0;
  r.sparkTimer = 0;
  r.shatterFlashTimer = 0;
  r.travelElapsed = 0;

  const m = turretCoreState.module;
  m.active = false;
  m.x = 0;
  m.y = 0;
  m.vx = 0;
  m.vy = 0;
  m.ttl = CORE_MODULE_TTL;
  m.pickupCooldown = 0;
  m.bobPhase = 0;

  for (let i = 0; i < 3; i++) {
    coreRockShards[i].active = false;
    coreRockShards[i].alpha = 0;
    coreRockShards[i].age = 0;
  }
  for (let i = 0; i < MAX_CORE_PARTICLES; i++) {
    coreRockParticles[i].active = false;
  }
  _particleCursor = 0;

  // Pre-bake once outside draw() (safe fallback if headless Node)
  ensureCoreRockShatterAssets();
}

export function selectNextCoreRockCorridor() {
  const candidates = [];
  for (let i = 0; i < CORE_FLIGHT_CORRIDORS.length; i++) {
    const c = CORE_FLIGHT_CORRIDORS[i];
    if (turretCoreState.lastCorridorId && c.id === turretCoreState.lastCorridorId) continue;
    if (turretCoreState.lastEntrySide && c.entrySide === turretCoreState.lastEntrySide) continue;
    candidates.push(c);
  }
  const pool = candidates.length > 0 ? candidates : CORE_FLIGHT_CORRIDORS;
  const chosen = pool[Math.floor(nextRand() * pool.length)];

  const duration = CORE_MIN_CROSS_TIME + nextRand() * (CORE_MAX_CROSS_TIME - CORE_MIN_CROSS_TIME);
  const cruiseSpeed = CORE_ROCK_CRUISE_SPEED_MIN + nextRand() * (CORE_ROCK_CRUISE_SPEED_MAX - CORE_ROCK_CRUISE_SPEED_MIN);
  const heading = (chosen.heading || 0) + (nextRand() - 0.5) * 0.55;
  const arcMag = chosen.arcMin + nextRand() * (chosen.arcMax - chosen.arcMin);
  const arcSign = (nextRand() < 0.7 ? chosen.arcSign : -chosen.arcSign);
  const rotSign = nextRand() < 0.5 ? 1 : -1;
  const angularVel = rotSign * (0.12 + nextRand() * 0.18);
  const startAngle = nextRand() * TWO_PI;

  const startX = chosen.startX;
  const startY = chosen.startY;
  const endX = Math.max(CORE_ROCK_BOUNDS.minX, Math.min(CORE_ROCK_BOUNDS.maxX, startX + Math.cos(heading) * cruiseSpeed * duration));
  const endY = Math.max(CORE_ROCK_BOUNDS.minY, Math.min(CORE_ROCK_BOUNDS.maxY, startY + Math.sin(heading) * cruiseSpeed * duration));

  turretCoreState.lastCorridorId = chosen.id;
  turretCoreState.lastEntrySide = chosen.entrySide;

  return {
    corridorId: chosen.id,
    entrySide: chosen.entrySide,
    startX,
    startY,
    endX,
    endY,
    cruiseSpeed,
    heading,
    duration,
    arcAmp: arcSign * arcMag,
    angularVel,
    startAngle
  };
}

export function spawnCoreRock(overrideRoute = null) {
  ensureCoreRockShatterAssets();
  const route = overrideRoute || selectNextCoreRockCorridor();
  const r = turretCoreState.rock;

  clearCarrierFlag();
  turretCoreState.module.active = false;
  turretCoreState.phase = 'ROCK_ACTIVE';
  turretCoreState.spawnCount += 1;

  r.active = true;
  r.corridorId = route.corridorId || 'custom';
  r.entrySide = route.entrySide || 'LEFT';
  r.startX = route.startX;
  r.startY = route.startY;
  r.endX = route.endX;
  r.endY = route.endY;
  r.x = route.startX;
  r.y = route.startY;
  if (Number.isFinite(route.cruiseSpeed) && Number.isFinite(route.heading)) {
    r.baseVx = Math.cos(route.heading) * route.cruiseSpeed;
    r.baseVy = Math.sin(route.heading) * route.cruiseSpeed;
  } else {
    r.baseVx = (route.endX - route.startX) / Math.max(1, route.duration);
    r.baseVy = (route.endY - route.startY) / Math.max(1, route.duration);
  }
  r.vx = r.baseVx;
  r.vy = r.baseVy;
  r.radius = CORE_ROCK_RADIUS;
  r.drawSize = CORE_ROCK_DRAW_SIZE;
  r.bounceCount = 0;
  r.bounceFxCooldown = 0;
  r.travelElapsed = 0;
  r.travelDuration = route.duration;
  r.arcAmp = route.arcAmp || 0;
  r.angle = route.startAngle || 0;
  r.angularVel = route.angularVel || 0.2;
  r.steerOffsetX = 0;
  r.steerOffsetY = 0;
  r.recoilX = 0;
  r.recoilY = 0;
  r.recoilVx = 0;
  r.recoilVy = 0;
  r.hp = CORE_ROCK_MAX_HP;
  r.maxHp = CORE_ROCK_MAX_HP;
  r.damagePhase = 1;
  r.hitFlashTimer = 0;
  r.hpBarTimer = 0;
  r.sparkTimer = 0.25;
  r.shatterFlashTimer = 0;
  syncCoreRockPlatform(r, true);

  for (let i = 0; i < 3; i++) {
    coreRockShards[i].active = false;
    coreRockShards[i].alpha = 0;
  }

  const hooks = getOrbitalEngineHooks();
  if (hooks && typeof hooks.combatFeed === 'function') {
    hooks.combatFeed('INFO', '[ORBITA] SKALA Z MODULEM DZIAL W SEKTORZE');
  }
  return r;
}

export function devSpawnCoreRock(options = null) {
  const route = selectNextCoreRockCorridor();
  if (options && options.center) {
    route.startX = ARENA_4_WORLD_W * 0.42;
    route.startY = 1850;
    route.endX = ARENA_4_WORLD_W * 0.68;
    route.endY = 1850;
    route.arcAmp = 80;
    route.duration = 28;
  }
  return spawnCoreRock(route);
}

export function grantTurretCoreModule(entity) {
  if (!entity || entity.isDead) return false;
  clearCarrierFlag();
  turretCoreState.rock.active = false;
  parkCoreRockPlatform();
  turretCoreState.module.active = false;
  for (let i = 0; i < 3; i++) {
    coreRockShards[i].active = false;
  }
  turretCoreState.carrier = entity;
  entity.hasTurretCore = true;
  turretCoreState.phase = 'MODULE_CARRIED';
  return true;
}

export function devGrantCoreModule(entity) {
  const ok = grantTurretCoreModule(entity);
  if (ok) {
    const hooks = getOrbitalEngineHooks();
    if (hooks && typeof hooks.combatFeed === 'function') {
      hooks.combatFeed('INFO', '[DEV] PRZYZNANO MODUL DZIAL');
    }
  }
  return ok;
}

export function hasTurretCoreModule(entity) {
  if (!entity || entity.isDead) return false;
  return (
    turretCoreState.phase === 'MODULE_CARRIED' &&
    turretCoreState.carrier === entity &&
    !!entity.hasTurretCore
  );
}

export function consumeTurretCoreModule(entity) {
  if (!hasTurretCoreModule(entity)) return false;
  clearCarrierFlag();
  turretCoreState.phase = 'TURRET_SESSION';
  return true;
}

export function notifyTurretSessionStarted() {
  clearCarrierFlag();
  turretCoreState.phase = 'TURRET_SESSION';
}

export function notifyTurretSessionEnded() {
  if (turretCoreState.phase === 'TURRET_SESSION') {
    turretCoreState.phase = 'COOLDOWN';
    turretCoreState.spawnTimer = CORE_POST_TURRET_COOLDOWN;
  }
}

function updateRockDamagePhase(r) {
  if (r.hp <= 0) {
    r.damagePhase = 4;
    return;
  }
  const ratio = r.hp / r.maxHp;
  if (ratio > CORE_PHASE2_THRESHOLD) r.damagePhase = 1;
  else if (ratio > CORE_PHASE3_THRESHOLD) r.damagePhase = 2;
  else r.damagePhase = 3;
}

function shatterCoreRock() {
  const r = turretCoreState.rock;
  if (!r.active) return;

  const cx = r.x + r.recoilX;
  const cy = r.y + r.recoilY;
  r.active = false;
  parkCoreRockPlatform();
  r.hp = 0;
  r.damagePhase = 4;
  r.shatterFlashTimer = 0.24;
  r.shatterFlashX = cx;
  r.shatterFlashY = cy;

  emitShatterBurst(cx, cy);

  // Launch 3 pre-cut jagged shards outward along their exact bisector vectors
  const assets = ensureCoreRockShatterAssets();
  const geoShards = assets.geometry.shards;
  const cosA = Math.cos(r.angle);
  const sinA = Math.sin(r.angle);
  for (let i = 0; i < 3; i++) {
    const gs = geoShards[i];
    const sh = coreRockShards[i];
    const wx = gs.dirX * cosA - gs.dirY * sinA;
    const wy = gs.dirX * sinA + gs.dirY * cosA;
    const spd = 88 + i * 11;
    sh.active = true;
    sh.index = i;
    sh.x = cx;
    sh.y = cy;
    sh.vx = wx * spd + r.vx * 0.22;
    sh.vy = wy * spd + r.vy * 0.22;
    sh.angle = r.angle;
    sh.angularVel = gs.rotSign * gs.rotSpeed;
    sh.alpha = 1.0;
    sh.age = 0;
    sh.maxAge = CORE_SHARD_FADE_DURATION;
    sh.dirX = wx;
    sh.dirY = wy;
  }

  // Spawn loose Turret Core Module at exact shatter center
  const m = turretCoreState.module;
  m.active = true;
  m.x = cx;
  m.y = cy;
  m.vx = r.vx * 0.28;
  m.vy = r.vy * 0.28 - 18;
  m.ttl = CORE_MODULE_TTL;
  m.maxTtl = CORE_MODULE_TTL;
  m.pickupCooldown = 0.12;
  m.bobPhase = 0;

  turretCoreState.phase = 'MODULE_LOOSE';

  const hooks = getOrbitalEngineHooks();
  if (hooks && typeof hooks.playSound === 'function') {
    hooks.playSound('explosion_grenade', { x: cx, y: cy });
  }
  if (hooks && typeof hooks.combatFeed === 'function') {
    hooks.combatFeed('INFO', '[ORBITA] MODUL DZIAL UWOLNIONY');
  }
}

export function applyCoreRockDamage(amount, hitX, hitY, dirX = 1, dirY = 0) {
  const r = turretCoreState.rock;
  if (!r.active || !(amount > 0)) return false;

  r.hp = Math.max(0, r.hp - amount);
  r.hitFlashTimer = CORE_HIT_FLASH_DURATION;
  r.hpBarTimer = CORE_HP_BAR_HIDE_DELAY;

  const len = Math.sqrt(dirX * dirX + dirY * dirY) || 1;
  const nx = dirX / len;
  const ny = dirY / len;
  // Micro-recoil kick (2-4 px damped displacement along bullet momentum)
  const kick = Math.min(4.0, Math.max(2.0, amount * 0.11));
  r.recoilVx += nx * kick * 18;
  r.recoilVy += ny * kick * 18;

  const px = Number.isFinite(hitX) ? hitX : r.x;
  const py = Number.isFinite(hitY) ? hitY : r.y;
  const chipCount = 3 + Math.floor(nextRand() * 3); // 3-5 chips/sparks
  emitHitBurst(px, py, -nx, -ny, chipCount);

  updateRockDamagePhase(r);
  if (r.hp <= 0) {
    shatterCoreRock();
  }
  return true;
}

function segmentCircleHit(x1, y1, x2, y2, cx, cy, rad) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const fx = x1 - cx;
  const fy = y1 - cy;
  const rSq = rad * rad;
  // Point-blank / muzzle inside rock radius (e.g. shooting straight down while standing on top)
  if (fx * fx + fy * fy <= rSq) {
    return { hit: true, t: 0, x: x1, y: y1 };
  }
  const a = dx * dx + dy * dy;
  if (a < 1e-6) return null;
  const b = 2 * (fx * dx + fy * dy);
  const c = (fx * fx + fy * fy) - rSq;
  let disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  disc = Math.sqrt(disc);
  let t = (-b - disc) / (2 * a);
  if (t < 0 || t > 1) {
    t = (-b + disc) / (2 * a);
    if (t < 0 || t > 1) return null;
  }
  return { hit: true, t, x: x1 + dx * t, y: y1 + dy * t };
}

export function handleCoreRockBulletHit(bullet) {
  const r = turretCoreState.rock;
  if (!r.active || !bullet) return false;
  const x1 = Number.isFinite(bullet.prevX) ? bullet.prevX : bullet.x;
  const y1 = Number.isFinite(bullet.prevY) ? bullet.prevY : bullet.y;
  const x2 = bullet.x;
  const y2 = bullet.y;
  if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) {
    return false;
  }
  const hit = segmentCircleHit(x1, y1, x2, y2, r.x + r.recoilX, r.y + r.recoilY, r.radius);
  if (!hit) return false;

  const dmg = (typeof bullet.damage === 'number' && bullet.damage > 0) ? bullet.damage : 20;
  const vx = Number.isFinite(bullet.vx) ? bullet.vx : (x2 - x1);
  const vy = Number.isFinite(bullet.vy) ? bullet.vy : (y2 - y1);
  bullet.x = hit.x;
  bullet.y = hit.y;
  applyCoreRockDamage(dmg, hit.x, hit.y, vx, vy);
  return true;
}

export function handleCoreRockExplosion(expX, expY, radius = 140, context = null) {
  const r = turretCoreState.rock;
  if (!r.active || !Number.isFinite(expX) || !Number.isFinite(expY)) return false;
  const blastR = Math.max(40, radius || 140) + r.radius;
  const dx = (r.x + r.recoilX) - expX;
  const dy = (r.y + r.recoilY) - expY;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist > blastR) return false;

  const falloff = Math.max(0.25, 1 - dist / blastR);
  const baseDmg = (context && typeof context.damage === 'number' && context.damage > 0) ? context.damage : 95;
  const nx = dist > 1e-4 ? dx / dist : 1;
  const ny = dist > 1e-4 ? dy / dist : 0;
  applyCoreRockDamage(baseDmg * falloff, r.x - nx * r.radius * 0.7, r.y - ny * r.radius * 0.7, nx, ny);
  return true;
}

export function dropTurretCoreModule(dropX, dropY, vx = 0, vy = -65) {
  clearCarrierFlag();
  const m = turretCoreState.module;
  m.active = true;
  m.x = dropX;
  m.y = dropY;
  m.vx = vx;
  m.vy = vy;
  m.ttl = CORE_MODULE_TTL;
  m.maxTtl = CORE_MODULE_TTL;
  m.pickupCooldown = CORE_MODULE_DROP_COOLDOWN;
  m.bobPhase = 0;
  turretCoreState.phase = 'MODULE_LOOSE';
  emitFissureSpark(dropX, dropY, 4);
}

export function updateTurretCoreEvent(dt, combatants, isTurretSessionActive = false, pinnedOperator = null) {
  const safeDt = Math.min(0.05, Math.max(0.001, dt || (1 / 60)));
  turretCoreState.animTime += safeDt;
  registerCoreRockCombatants(combatants);

  // Upgrade cached shatter canvases once real rock sprite finishes loading (strictly outside draw())
  if (!_shatterAssets || !_shatterAssets.usesSourceImage) {
    ensureCoreRockShatterAssets();
  }

  // Keep state machine locked during active turret sessions
  if (isTurretSessionActive) {
    if (turretCoreState.phase !== 'TURRET_SESSION') {
      clearCarrierFlag();
      turretCoreState.phase = 'TURRET_SESSION';
    }
  } else if (turretCoreState.phase === 'TURRET_SESSION') {
    turretCoreState.phase = 'COOLDOWN';
    turretCoreState.spawnTimer = CORE_POST_TURRET_COOLDOWN;
  }

  // Update flying shatter shards (Phase 4)
  for (let i = 0; i < 3; i++) {
    const sh = coreRockShards[i];
    if (!sh.active) continue;
    sh.age += safeDt;
    if (sh.age >= sh.maxAge) {
      sh.active = false;
      sh.alpha = 0;
      continue;
    }
    const drag = Math.max(0, 1 - 1.45 * safeDt);
    sh.vx *= drag;
    sh.vy *= drag;
    sh.x += sh.vx * safeDt;
    sh.y += sh.vy * safeDt;
    sh.angle += sh.angularVel * safeDt;
    sh.alpha = Math.max(0, 1 - (sh.age / sh.maxAge));
  }

  // Update preallocated particle pool
  for (let i = 0; i < MAX_CORE_PARTICLES; i++) {
    const p = coreRockParticles[i];
    if (!p.active) continue;
    p.life -= safeDt;
    if (p.life <= 0) {
      p.active = false;
      continue;
    }
    const drag = p.kind === 0 ? (1 - 2.0 * safeDt) : (1 - 3.2 * safeDt);
    p.vx *= Math.max(0, drag);
    p.vy *= Math.max(0, drag);
    p.x += p.vx * safeDt;
    p.y += p.vy * safeDt;
  }

  const r = turretCoreState.rock;
  if (r.shatterFlashTimer > 0) {
    r.shatterFlashTimer = Math.max(0, r.shatterFlashTimer - safeDt);
  }

  // Phase machine
  if (turretCoreState.phase === 'COOLDOWN') {
    if (!isTurretSessionActive) {
      turretCoreState.spawnTimer -= safeDt;
      if (turretCoreState.spawnTimer <= 0) {
        spawnCoreRock();
      }
    }
    return;
  }

  if (turretCoreState.phase === 'ROCK_ACTIVE' && r.active) {
    r.travelElapsed += safeDt;
    const prevX = r.x;
    const prevY = r.y;
    const prevAngle = r.angle;

    if (r.bounceCount === 0) {
      const u = Math.min(1, r.travelElapsed / Math.max(1, r.travelDuration));
      const arcVy = (Math.PI / Math.max(1, r.travelDuration)) * Math.cos(u * Math.PI) * r.arcAmp;
      r.vx = r.baseVx;
      r.vy = r.baseVy + arcVy;
    }
    // Anti-stall: stale utrzymuj predkosc >= CORE_ROCK_MIN_SPEED (55 px/s) i <= CORE_ROCK_MAX_SPEED (240 px/s)
    const spdSq = r.vx * r.vx + r.vy * r.vy;
    if (spdSq > CORE_ROCK_MAX_SPEED * CORE_ROCK_MAX_SPEED) {
      const inv = CORE_ROCK_MAX_SPEED / Math.sqrt(spdSq);
      r.vx *= inv;
      r.vy *= inv;
    } else if (spdSq > 1e-6 && spdSq < CORE_ROCK_MIN_SPEED * CORE_ROCK_MIN_SPEED) {
      const spd = Math.sqrt(spdSq);
      const add = (CORE_ROCK_MIN_SPEED - spd) * Math.min(1, safeDt * 1.4);
      r.vx += (r.vx / spd) * add;
      r.vy += (r.vy / spd) * add;
    } else if (spdSq <= 1e-6) {
      r.vx = r.entrySide === 'LEFT' ? CORE_ROCK_MIN_SPEED : -CORE_ROCK_MIN_SPEED;
      r.vy = 0;
    }

    r.x += r.vx * safeDt;
    r.y += r.vy * safeDt;
    r.angle += r.angularVel * safeDt;

    resolveCoreRockPlanetoidCollisions(r, safeDt, _bounceScratch);
    resolveCoreRockArenaBounds(r, safeDt, _bounceScratch);
    if (_bounceScratch.emitFx) {
      emitHitBurst(_bounceScratch.contactX, _bounceScratch.contactY, _bounceScratch.nx, _bounceScratch.ny, 5);
    }
    syncCoreRockPlatform(r, true);
    resolveCombatantsAgainstCoreRock(r, prevX, prevY, prevAngle, combatants, pinnedOperator);

    // Damped spring recoil (clamped to ~4 px)
    const springK = 140;
    const damp = 18;
    r.recoilVx += (-r.recoilX * springK - r.recoilVx * damp) * safeDt;
    r.recoilVy += (-r.recoilY * springK - r.recoilVy * damp) * safeDt;
    r.recoilX += r.recoilVx * safeDt;
    r.recoilY += r.recoilVy * safeDt;
    const recLen = Math.sqrt(r.recoilX * r.recoilX + r.recoilY * r.recoilY);
    if (recLen > 4.5) {
      r.recoilX = (r.recoilX / recLen) * 4.5;
      r.recoilY = (r.recoilY / recLen) * 4.5;
    }

    if (r.hitFlashTimer > 0) r.hitFlashTimer = Math.max(0, r.hitFlashTimer - safeDt);
    if (r.hpBarTimer > 0) r.hpBarTimer = Math.max(0, r.hpBarTimer - safeDt);

    // Ambient fissure sparks in damaged phases
    if (r.damagePhase >= 2) {
      r.sparkTimer -= safeDt;
      if (r.sparkTimer <= 0) {
        emitFissureSpark(r.x + r.recoilX, r.y + r.recoilY, r.damagePhase === 3 ? 2 : 1);
        r.sparkTimer = r.damagePhase === 3 ? (0.12 + nextRand() * 0.14) : (0.45 + nextRand() * 0.45);
      }
    }
    return;
  }
  if (coreRockPlatform.solid) parkCoreRockPlatform(combatants);

  if (turretCoreState.phase === 'MODULE_LOOSE') {
    const m = turretCoreState.module;
    if (!m.active) {
      turretCoreState.phase = 'COOLDOWN';
      turretCoreState.spawnTimer = CORE_SHORT_COOLDOWN;
      return;
    }

    m.bobPhase += safeDt * 3.8;
    if (m.pickupCooldown > 0) m.pickupCooldown = Math.max(0, m.pickupCooldown - safeDt);
    m.ttl -= safeDt;

    // Rapid spatial damping so loose module stays in play area
    const drag = Math.max(0, 1 - 3.6 * safeDt);
    m.vx *= drag;
    m.vy *= drag;
    m.x += m.vx * safeDt;
    m.y += m.vy * safeDt;

    // Miekke odbicie luznego modulu od lewej, prawej i gornej granicy strefy roboczej
    resolveLooseModuleArenaBounds(m);

    // Keep gently outside solid planetoid cores
    for (let i = 0; i < planetoidStates.length; i++) {
      const ps = planetoidStates[i];
      if (!ps) continue;
      const dx = m.x - ps.cx;
      const dy = m.y - ps.cy;
      const distSq = dx * dx + dy * dy;
      const minR = ps.radius * 0.42;
      if (distSq < minR * minR && distSq > 1e-6 && (m.vx * m.vx + m.vy * m.vy) > 16) {
        m.vx *= 0.85;
        m.vy *= 0.85;
      }
    }

    // Expired or fell into bottom abyss -> dissipate + 20s cooldown
    if (m.ttl <= 0 || m.y >= ARENA_4_ABYSS_DEATH_Y) {
      emitDissipateBurst(m.x, m.y);
      m.active = false;
      turretCoreState.phase = 'COOLDOWN';
      turretCoreState.spawnTimer = CORE_SHORT_COOLDOWN;
      return;
    }

    // Automatic pickup by any living combatant within CORE_MODULE_PICKUP_RADIUS (64 px)
    if (m.pickupCooldown <= 0 && Array.isArray(combatants)) {
      const pRadSq = CORE_MODULE_PICKUP_RADIUS * CORE_MODULE_PICKUP_RADIUS;
      for (let i = 0; i < combatants.length; i++) {
        const c = combatants[i];
        if (!c || c.isDead) continue;
        const cx = c.x + (c.w || 24) * 0.5;
        const cy = c.y + (c.h || 70) * 0.5;
        const dx = cx - m.x;
        const dy = cy - m.y;
        if (dx * dx + dy * dy <= pRadSq) {
          m.active = false;
          turretCoreState.carrier = c;
          c.hasTurretCore = true;
          turretCoreState.phase = 'MODULE_CARRIED';
          emitFissureSpark(m.x, m.y, 6);
          const hooks = getOrbitalEngineHooks();
          if (hooks && typeof hooks.playSound === 'function') hooks.playSound('ui_click');
          if (hooks && typeof hooks.combatFeed === 'function') {
            hooks.combatFeed('INFO', `[ORBITA] ${c.name || 'OPERATOR'} PODNIOSL MODUL DZIAL`);
          }
          break;
        }
      }
    }
    return;
  }

  if (turretCoreState.phase === 'MODULE_CARRIED') {
    const carrier = turretCoreState.carrier;
    if (!carrier) {
      turretCoreState.phase = 'COOLDOWN';
      turretCoreState.spawnTimer = CORE_SHORT_COOLDOWN;
      return;
    }
    if (carrier.isDead) {
      const dropX = carrier.x + (carrier.w || 24) * 0.5;
      const dropY = carrier.y + (carrier.h || 70) * 0.4;
      const side = (carrier.facing || 1) >= 0 ? 1 : -1;
      dropTurretCoreModule(dropX, dropY, side * 72, -88);
    } else {
      carrier.hasTurretCore = true;
    }
  }
}

// =========================================================================
// RENDERING (ZERO shadowBlur, ZERO gradients, ZERO ctx.filter, ZERO allocs)
// =========================================================================

function drawCoreModuleGlyph(ctx, x, y, scale, nowTime, teamColor = '#22d3ee') {
  const pulse = 0.84 + 0.16 * Math.sin(nowTime * 7.5);
  const s = scale * pulse;
  ctx.save();
  ctx.translate(x, y);
  // Crisp octagonal capsule silhouette
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = teamColor;
  ctx.lineWidth = Math.max(1.4, 2.0 * scale);
  ctx.beginPath();
  ctx.moveTo(0, -14 * s);
  ctx.lineTo(10 * s, -7 * s);
  ctx.lineTo(10 * s, 7 * s);
  ctx.lineTo(0, 14 * s);
  ctx.lineTo(-10 * s, 7 * s);
  ctx.lineTo(-10 * s, -7 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(0, 0, 5.2 * s, 0, TWO_PI);
  ctx.fill();
  ctx.fillStyle = '#e0f2fe';
  ctx.beginPath();
  ctx.arc(0, 0, 2.5 * s, 0, TWO_PI);
  ctx.fill();
  ctx.restore();
}

export function drawTurretCoreWorld(ctx, nowTime = 0) {
  if (!ctx) return;
  // Strictly read pre-baked offscreen assets; NEVER bake/allocate inside draw()
  const assets = _shatterAssets;
  if (!assets) return;
  const r = turretCoreState.rock;
  const drawSize = r.drawSize;
  const half = drawSize * 0.5;
  const canDrawImg = typeof ctx.drawImage === 'function';

  // 1. Preallocated particles
  for (let i = 0; i < MAX_CORE_PARTICLES; i++) {
    const p = coreRockParticles[i];
    if (!p.active) continue;
    const frac = Math.max(0, Math.min(1, p.life / Math.max(0.05, p.maxLife)));
    ctx.globalAlpha = frac;
    ctx.fillStyle = p.color;
    if (p.kind === 1) {
      ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.6 + 0.4 * frac), 0, TWO_PI);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // 2. Shatter energy release flash
  if (r.shatterFlashTimer > 0) {
    const frac = Math.max(0, Math.min(1, r.shatterFlashTimer / 0.24));
    ctx.save();
    if (assets.coreGlowCanvas && canDrawImg) {
      const sz = drawSize * (1.25 + (1 - frac) * 1.15);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = frac * 0.95;
      ctx.drawImage(assets.coreGlowCanvas, r.shatterFlashX - sz * 0.5, r.shatterFlashY - sz * 0.5, sz, sz);
    } else {
      ctx.strokeStyle = '#38bdf8';
      ctx.globalAlpha = frac;
      ctx.lineWidth = 4 * frac + 1;
      ctx.beginPath();
      ctx.arc(r.shatterFlashX, r.shatterFlashY, 30 + (1 - frac) * 110, 0, TWO_PI);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3. Flying fading shatter shards (Phase 4)
  for (let i = 0; i < 3; i++) {
    const sh = coreRockShards[i];
    if (!sh.active || sh.alpha <= 0.01) continue;
    const gs = assets.geometry.shards[i];
    ctx.save();
    ctx.translate(sh.x, sh.y);
    ctx.rotate(sh.angle);
    ctx.globalAlpha = sh.alpha;
    if (gs && gs.canvas && canDrawImg) {
      ctx.drawImage(gs.canvas, -half, -half, drawSize, drawSize);
    } else if (gs) {
      const sc = drawSize / assets.size;
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(gs.clipPolygon[0].x * sc - half, gs.clipPolygon[0].y * sc - half);
      for (let v = 1; v < gs.clipPolygon.length; v++) {
        ctx.lineTo(gs.clipPolygon[v].x * sc - half, gs.clipPolygon[v].y * sc - half);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Active drifting Core Rock (Phases 1, 2, 3)
  if (r.active) {
    const rx = r.x + r.recoilX;
    const ry = r.y + r.recoilY;
    const epi = assets.geometry.epicenterLocal;
    const epiScale = drawSize / assets.size;
    const epiX = epi.x * epiScale;
    const epiY = epi.y * epiScale;

    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(r.angle);

    if (r.damagePhase === 1) {
      // Phase 1 (100-75% HP): single intact sprite (0 seams!) + subtle pulsing core eye
      if (assets.intactCanvas && canDrawImg) {
        ctx.drawImage(assets.intactCanvas, -half, -half, drawSize, drawSize);
      } else {
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(0, 0, r.radius, 0, TWO_PI);
        ctx.fill();
      }
      const slowPulse = 0.42 + 0.32 * Math.sin(nowTime * 2.6);
      if (assets.coreGlowCanvas && canDrawImg) {
        const gSz = drawSize * (0.34 + slowPulse * 0.08);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = slowPulse * 0.72;
        ctx.drawImage(assets.coreGlowCanvas, epiX - gSz * 0.5, epiY - gSz * 0.5, gSz, gSz);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = '#38bdf8';
        ctx.globalAlpha = slowPulse;
        ctx.beginPath();
        ctx.arc(epiX, epiY, 12, 0, TWO_PI);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    } else {
      // Phase 2 (75-35% HP): 2.5-4 px fissure gap
      // Phase 3 (35-1% HP): 5.5-8 px fissure gap + jitter +/-1.5 px + fast restless pulse
      const isP3 = r.damagePhase === 3;
      const gap = isP3
        ? (5.5 + 2.5 * (0.5 + 0.5 * Math.sin(nowTime * 11.0)))
        : (2.5 + 1.5 * (0.5 + 0.5 * Math.sin(nowTime * 4.2)));

      // Glow behind separated shards
      if (assets.coreGlowCanvas && canDrawImg) {
        const pulseRate = isP3 ? 13.5 : 4.5;
        const gPulse = 0.58 + 0.42 * Math.sin(nowTime * pulseRate);
        const gSz = drawSize * (isP3 ? (0.68 + gPulse * 0.14) : (0.50 + gPulse * 0.08));
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = isP3 ? 0.92 : 0.62;
        ctx.drawImage(assets.coreGlowCanvas, epiX - gSz * 0.5, epiY - gSz * 0.5, gSz, gSz);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }

      for (let k = 0; k < 3; k++) {
        const gs = assets.geometry.shards[k];
        const jitX = isP3 ? (Math.sin(nowTime * 61 + k * 2.1) * 1.5) : 0;
        const jitY = isP3 ? (Math.cos(nowTime * 53 + k * 3.7) * 1.5) : 0;
        const ox = gs.dirX * gap + jitX;
        const oy = gs.dirY * gap + jitY;
        if (gs && gs.canvas && canDrawImg) {
          ctx.drawImage(gs.canvas, -half + ox, -half + oy, drawSize, drawSize);
        } else {
          ctx.fillStyle = '#334155';
          ctx.beginPath();
          ctx.arc(ox, oy, r.radius * 0.65, 0, TWO_PI);
          ctx.fill();
        }
      }

      // Pre-baked glowing cyan-amber cracks along the exact jagged fracture lines
      if (assets.crackGlowCanvas && canDrawImg) {
        const crackPulse = isP3
          ? (0.72 + 0.28 * Math.sin(nowTime * 15.0))
          : (0.48 + 0.28 * Math.sin(nowTime * 5.0));
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = crackPulse;
        ctx.drawImage(assets.crackGlowCanvas, -half, -half, drawSize, drawSize);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }
    }

    // Hit flash overlay (~65 ms)
    if (r.hitFlashTimer > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.62, (r.hitFlashTimer / CORE_HIT_FLASH_DURATION) * 0.62);
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(0, 0, r.radius * 0.96, 0, TWO_PI);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }

    ctx.restore();

    // Discreet HP bar above rock (only visible for 3.5 s after taking damage)
    if (r.hpBarTimer > 0 && r.hp < r.maxHp) {
      const ratio = Math.max(0, Math.min(1, r.hp / r.maxHp));
      const fade = Math.min(1, r.hpBarTimer / 0.5);
      const bw = 92;
      const bh = 6;
      const bx = rx - bw * 0.5;
      const by = ry - r.radius - 22;
      ctx.globalAlpha = 0.86 * fade;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = ratio > 0.35 ? '#22d3ee' : '#f59e0b';
      ctx.fillRect(bx, by, bw * ratio, bh);
      ctx.globalAlpha = 1;
    }
  }

  // 5. Loose Turret Core Module
  if (turretCoreState.phase === 'MODULE_LOOSE' && turretCoreState.module.active) {
    const m = turretCoreState.module;
    const bobY = Math.sin(m.bobPhase) * 6;
    const my = m.y + bobY;
    if (assets.coreGlowCanvas && canDrawImg) {
      const gSz = 78 + Math.sin(nowTime * 6.5) * 10;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.72;
      ctx.drawImage(assets.coreGlowCanvas, m.x - gSz * 0.5, my - gSz * 0.5, gSz, gSz);
      ctx.restore();
    }
    drawCoreModuleGlyph(ctx, m.x, my, 1.15, nowTime, '#22d3ee');

    // Subtle TTL arc indicator when < 6 s left
    if (m.ttl < 6.0) {
      const frac = Math.max(0, m.ttl / Math.max(1, m.maxTtl));
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.0;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(m.x, my, 24, -Math.PI * 0.5, -Math.PI * 0.5 + TWO_PI * frac);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}

export function drawTurretCoreCarrierIcons(ctx, nowTime = 0) {
  if (!ctx || turretCoreState.phase !== 'MODULE_CARRIED') return;
  const c = turretCoreState.carrier;
  if (!c || c.isDead) return;
  const cx = c.x + (c.w || 24) * 0.5;
  const cy = c.y - 26 + Math.sin(nowTime * 6.0) * 3;
  const teamCol = c.team === 'red' ? '#ef4444' : (c.team === 'blue' ? '#38bdf8' : '#22d3ee');
  drawCoreModuleGlyph(ctx, cx, cy, 0.72, nowTime, teamCol);
}

function drawEdgeArrow(ctx, screenW, screenH, camCenterX, camCenterY, targetX, targetY, color, label, nowTime) {
  const dx = targetX - camCenterX;
  const dy = targetY - camCenterY;
  const ang = Math.atan2(dy, dx);
  const padX = Math.max(44, Math.min(72, screenW * 0.065));
  const padTop = 58;
  const padBot = Math.max(84, screenH * 0.14); // keep clear of mobile controls
  const halfW = Math.max(40, screenW * 0.5 - padX);
  const halfH = Math.max(40, (screenH - padTop - padBot) * 0.5);
  const midY = padTop + halfH;
  const cos = Math.cos(ang);
  const sin = Math.sin(ang);
  const tx = Math.abs(cos) > 1e-4 ? halfW / Math.abs(cos) : Infinity;
  const ty = Math.abs(sin) > 1e-4 ? halfH / Math.abs(sin) : Infinity;
  const t = Math.min(tx, ty);
  const ax = screenW * 0.5 + cos * t;
  const ay = midY + sin * t;
  const pulse = 0.78 + 0.22 * Math.sin(nowTime * 6.5);

  ctx.save();
  ctx.translate(ax, ay);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = color;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.6;
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(-8, -7);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-8, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  if (label) {
    ctx.save();
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(label, ax - cos * 22, ay - sin * 20);
    ctx.restore();
  }
}

export function drawTurretCoreHud(ctx, screenW, screenH, camCenterX, camCenterY, zoom = 1, localPlayer = null) {
  if (!ctx || screenW <= 0 || screenH <= 0) return;
  const safeZoom = zoom > 0 ? zoom : 1;
  const halfViewW = screenW / (2 * safeZoom);
  const halfViewH = screenH / (2 * safeZoom);
  const nowTime = turretCoreState.animTime || 0;

  const isOffscreen = (wx, wy, pad = 20) => (
    wx < camCenterX - halfViewW + pad ||
    wx > camCenterX + halfViewW - pad ||
    wy < camCenterY - halfViewH + pad ||
    wy > camCenterY + halfViewH - pad
  );

  if (turretCoreState.phase === 'ROCK_ACTIVE' && turretCoreState.rock.active) {
    const r = turretCoreState.rock;
    if (isOffscreen(r.x, r.y)) {
      drawEdgeArrow(ctx, screenW, screenH, camCenterX, camCenterY, r.x, r.y, '#38bdf8', 'RDZEN', nowTime);
    }
    return;
  }

  if (turretCoreState.phase === 'MODULE_LOOSE' && turretCoreState.module.active) {
    const m = turretCoreState.module;
    if (isOffscreen(m.x, m.y)) {
      drawEdgeArrow(ctx, screenW, screenH, camCenterX, camCenterY, m.x, m.y, '#f59e0b', 'MODUL', nowTime);
    }
    return;
  }

  if (turretCoreState.phase === 'MODULE_CARRIED' && turretCoreState.carrier && !turretCoreState.carrier.isDead) {
    const carrier = turretCoreState.carrier;
    const isLocal = !!(localPlayer ? (carrier === localPlayer) : (!carrier.isBot && !carrier.isRemote));
    if (isLocal) {
      // Guide local carrier toward free terminals P-01 / P-02 / P-03
      for (let i = 0; i < planetoidStates.length; i++) {
        const ps = planetoidStates[i];
        if (!ps || ps.isControlled) continue;
        if (isOffscreen(ps.terminalX, ps.terminalY, 10)) {
          const shortCode = ps.def?.code || `P-0${i + 1}`;
          drawEdgeArrow(ctx, screenW, screenH, camCenterX, camCenterY, ps.terminalX, ps.terminalY, '#22d3ee', shortCode, nowTime);
        }
      }
    } else {
      const cx = carrier.x + (carrier.w || 24) * 0.5;
      const cy = carrier.y + (carrier.h || 70) * 0.5;
      if (isOffscreen(cx, cy)) {
        const teamCol = carrier.team === 'red' ? '#ef4444' : (carrier.team === 'blue' ? '#38bdf8' : '#facc15');
        drawEdgeArrow(ctx, screenW, screenH, camCenterX, camCenterY, cx, cy, teamCol, 'MODUL', nowTime);
      }
    }
  }
}
