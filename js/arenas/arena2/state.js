// =========================================================================
// ARENAS/ARENA2/STATE.JS - TOKSYCZNE SCIEKI // SEKTOR X
// Etap 1C: Strzelane zawory-przelaczniki V1-V5 (stan, cooldown, flashTimer,
// detekcja trafien pociskami/eksplozjami) + wygaszone stare mechaniki 1A.
// Wymiary: 4000 x 2400 px
// =========================================================================

import { playSound } from '../../audio/index.js';
import {
  ARENA_2_CONFIG,
  ARENA_2_LABYRINTH_V6,
  ARENA_2_VALVE,
  ARENA_2_STEAM_VENTS,
  ARENA_2_TURBINE_ZONE
} from './layout.js';

export * from './layout.js';

const ARENA_2_SAFE_FLOOR_ACID_Y = 2600;

// Wygaszenie starego zaworu juz na etapie inicjalizacji modulu
ARENA_2_VALVE.disabled = true;
ARENA_2_VALVE.state = 'DISABLED';
ARENA_2_VALVE.hp = 0;
ARENA_2_VALVE.cooldownTimer = 0;
ARENA_2_VALVE.hitFlashTimer = 0;
ARENA_2_VALVE.wheelAngle = 0;
ARENA_2_VALVE.wheelSpinVel = 0;

ARENA_2_CONFIG.hazardZoneY = ARENA_2_SAFE_FLOOR_ACID_Y;
ARENA_2_CONFIG.abyssDeathY = ARENA_2_SAFE_FLOOR_ACID_Y + 100;

// =========================================================================
// 1. PREALOKOWANY STAN 5 ZAWOROW LABIRYNTU V6 (V1-V5)
// =========================================================================

export const ARENA_2_VALVE_STATES = ARENA_2_LABYRINTH_V6.valves.map((v) => ({
  id: v.id,
  x: v.x,
  y: v.y,
  w: v.w,
  h: v.h,
  toggleCooldown: v.toggleCooldown || 1.5,
  targetEffect: v.targetEffect,
  isOn: false,
  cooldown: 0,
  flashTimer: 0
}));

const _valveStateById = new Map();
for (let i = 0; i < ARENA_2_VALVE_STATES.length; i++) {
  _valveStateById.set(ARENA_2_VALVE_STATES[i].id, ARENA_2_VALVE_STATES[i]);
}

export function getArena2ValveState(id) {
  return _valveStateById.get(id) || null;
}

export function updateArena2Valves(dt) {
  const step = Math.max(0, Number(dt) || 0);
  if (step <= 0) return;
  for (let i = 0; i < ARENA_2_VALVE_STATES.length; i++) {
    const v = ARENA_2_VALVE_STATES[i];
    if (v.cooldown > 0) {
      v.cooldown = Math.max(0, v.cooldown - step);
    }
    if (v.flashTimer > 0) {
      v.flashTimer = Math.max(0, v.flashTimer - step);
    }
  }
}

export function resetArena2Valves() {
  for (let i = 0; i < ARENA_2_VALVE_STATES.length; i++) {
    const v = ARENA_2_VALVE_STATES[i];
    v.isOn = false;
    v.cooldown = 0;
    v.flashTimer = 0;
  }
}

function getSegmentAABBHitT(x1, y1, x2, y2, minX, minY, maxX, maxY) {
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;

  if (Math.abs(dx) < 1e-6) {
    if (x1 < minX || x1 > maxX) return -1;
  } else {
    let tx1 = (minX - x1) / dx;
    let tx2 = (maxX - x1) / dx;
    if (tx1 > tx2) {
      const tmp = tx1;
      tx1 = tx2;
      tx2 = tmp;
    }
    if (tx1 > t0) t0 = tx1;
    if (tx2 < t1) t1 = tx2;
    if (t0 > t1) return -1;
  }

  if (Math.abs(dy) < 1e-6) {
    if (y1 < minY || y1 > maxY) return -1;
  } else {
    let ty1 = (minY - y1) / dy;
    let ty2 = (maxY - y1) / dy;
    if (ty1 > ty2) {
      const tmp = ty1;
      ty1 = ty2;
      ty2 = tmp;
    }
    if (ty1 > t0) t0 = ty1;
    if (ty2 < t1) t1 = ty2;
    if (t0 > t1) return -1;
  }

  return (t0 >= 0 && t0 <= 1) ? t0 : -1;
}

// =========================================================================
// 2. SYSTEM KWASU (WYGASZONY NO-OP STUB, POZIOM PONIZEJ DNA MAPY Y=2400)
// =========================================================================

export function playAcidSurgeSiren() {
  // No-op: stary cykl przyplywu kwasu zostal wygaszony
}

export const ACID_SURGE_SYSTEM = {
  baseY: ARENA_2_SAFE_FLOOR_ACID_Y,
  peakY: ARENA_2_SAFE_FLOOR_ACID_Y,
  currentY: ARENA_2_SAFE_FLOOR_ACID_Y,

  state: 'CALM',
  timer: 30.0,
  disabled: true,

  sluiceOpen: 0,
  sluiceStreamIntensity: 0,
  vortexIntensity: 0,
  turbinePower: 0,
  turbineSpeed: 0,
  turbineAngle: 0,

  durations: {
    calm: 30.0,
    warning: 0,
    rising: 0,
    flooded: 0,
    draining: 0
  },

  easeInOutQuad(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  },

  update() {
    this.state = 'CALM';
    this.sluiceOpen = 0;
    this.sluiceStreamIntensity = 0;
    this.vortexIntensity = 0;
    this.turbinePower = 0;
    this.turbineSpeed = 0;
  }
};

// =========================================================================
// 3. PREALOKOWANE PULE (PORYWY PYLU TLA + PUSTE/NIEAKTYWNE PULE EFEKTOW)
// =========================================================================

export const _acidBubbles = [];

const INDUSTRIAL_DUST_COUNT = 32;
export const _industrialDust = [];
for (let i = 0; i < INDUSTRIAL_DUST_COUNT; i++) {
  _industrialDust.push({
    baseX: 80 + (i * 120.5) % 3840,
    baseY: 160 + (i * 62.7) % 1920,
    size: 1.4 + (i % 3) * 0.8,
    speedX: ((i % 5) - 2) * 3.5,
    speedY: -4.0 - (i % 4) * 2.5,
    phase: i * 0.4,
    colorType: (i % 3)
  });
}

export const TOXIC_VAPOR_COUNT = 0;
export const _toxicVaporParticles = [];

export const SURFACE_BUBBLES_COUNT = 0;
export const _surfaceBubbles = [];

export const _acidSplashParticles = [];
export const _acidDebrisList = [];
export const _acidSmokeParticles = [];
export const _acidBoilEmitters = [];
export const _ceilingPipeSparks = [];
export const _nearSurfaceSteamPool = [];
export const _valveFxPool = [];
export const _geyserSteamPool = [];

const _airflowScratch = {
  active: false,
  type: 'NONE',
  ax: 0,
  ay: 0,
  impulseVx: 0,
  impulseVy: 0,
  gravityScale: 1.0,
  maxUpSpeed: 0,
  geyserTriggered: false
};

const _hazardEscapeScratch = {
  active: false,
  surgeState: 'CALM',
  currentY: ARENA_2_SAFE_FLOOR_ACID_Y,
  peakY: ARENA_2_SAFE_FLOOR_ACID_Y,
  turbineActive: false,
  turbineMinX: ARENA_2_TURBINE_ZONE.minX,
  turbineMaxX: ARENA_2_TURBINE_ZONE.maxX,
  turbineCenterX: ARENA_2_TURBINE_ZONE.centerX,
  leftGeyserActive: false,
  leftGeyserX: ARENA_2_STEAM_VENTS[0] ? ARENA_2_STEAM_VENTS[0].x : 820,
  leftGeyserY: ARENA_2_STEAM_VENTS[0] ? ARENA_2_STEAM_VENTS[0].y : 1720,
  rightGeyserActive: false,
  rightGeyserX: ARENA_2_STEAM_VENTS[1] ? ARENA_2_STEAM_VENTS[1].x : 3250,
  rightGeyserY: ARENA_2_STEAM_VENTS[1] ? ARENA_2_STEAM_VENTS[1].y : 1720,
  safeLedgeLeftX: 760,
  safeLedgeLeftY: 980,
  safeLedgeCenterX: 2040,
  safeLedgeCenterY: 1360,
  safeLedgeRightX: 3280,
  safeLedgeRightY: 1000
};

// =========================================================================
// 4. CYKL ZYCIA ARENY 2 ORAZ TRAFIENIA W ZAWORY V1-V5
// =========================================================================

export function getAcidSurfaceY() {
  return ACID_SURGE_SYSTEM.currentY;
}

export function createAcidSplash() {}
export function createAcidMiniSplash() {}
export function spawnAcidSmoke() {}
export function spawnAcidDebris() {}
export function spawnAcidBoilEmitter() {}
export function updateAcidDeathEffects() {}

export function isPlayerSubmergedInAcid() {
  return false;
}

export function triggerPlayerAcidDeath(p) {
  if (!p || p.isDead) return;
  if (p.spawnProtectionTimer && p.spawnProtectionTimer > 0) return;
  p.isAcidDying = false;
  p.acidDeath = null;
  p.hp = 0;
  p.isDead = true;
  p.killer = null;
  p.lastAttacker = null;
  p.lastAttackerTimer = 0;
  p.vx = 0;
  p.vy = 0;
  p.respawnTimer = 90;
}

export function updateArena2(dt) {
  const safeDt = Math.min(Math.max(Number(dt) || 0, 0), 0.1);
  updateArena2Valves(safeDt);

  ACID_SURGE_SYSTEM.state = 'CALM';
  ACID_SURGE_SYSTEM.currentY = ACID_SURGE_SYSTEM.baseY;
  ACID_SURGE_SYSTEM.sluiceOpen = 0;
  ACID_SURGE_SYSTEM.sluiceStreamIntensity = 0;
  ACID_SURGE_SYSTEM.vortexIntensity = 0;
  ACID_SURGE_SYSTEM.turbinePower = 0;
  ACID_SURGE_SYSTEM.turbineSpeed = 0;
  ARENA_2_CONFIG.hazardZoneY = ACID_SURGE_SYSTEM.baseY;
  ARENA_2_CONFIG.abyssDeathY = ACID_SURGE_SYSTEM.baseY + 100;
}

export function spawnCeilingPipeSparks() {}
export function updateCeilingPipeSparks() {}
export function updateHangingPlatformsPhysics() {}

export function handleArena2BulletHit(bullet) {
  if (!bullet || bullet.isFire) return false;

  const x2 = Number(bullet.x);
  const y2 = Number(bullet.y);
  if (!Number.isFinite(x2) || !Number.isFinite(y2)) return false;

  const x1 = (typeof bullet.prevX === 'number' && Number.isFinite(bullet.prevX)) ? bullet.prevX : x2;
  const y1 = (typeof bullet.prevY === 'number' && Number.isFinite(bullet.prevY)) ? bullet.prevY : y2;
  const pad = Math.max(0, Number(bullet.r ?? bullet.radius ?? 0) || 0);

  const rayMinX = (x1 < x2 ? x1 : x2) - pad;
  const rayMaxX = (x1 > x2 ? x1 : x2) + pad;
  const rayMinY = (y1 < y2 ? y1 : y2) - pad;
  const rayMaxY = (y1 > y2 ? y1 : y2) + pad;

  let bestIdx = -1;
  let bestT = 2.0;

  for (let i = 0; i < ARENA_2_VALVE_STATES.length; i++) {
    const v = ARENA_2_VALVE_STATES[i];
    const minX = v.x - pad;
    const minY = v.y - pad;
    const maxX = v.x + v.w + pad;
    const maxY = v.y + v.h + pad;

    if (rayMaxX < minX || rayMinX > maxX || rayMaxY < minY || rayMinY > maxY) {
      continue;
    }

    const hitT = getSegmentAABBHitT(x1, y1, x2, y2, minX, minY, maxX, maxY);
    if (hitT >= 0 && hitT < bestT) {
      bestT = hitT;
      bestIdx = i;
    }
  }

  if (bestIdx >= 0) {
    const hitValve = ARENA_2_VALVE_STATES[bestIdx];
    if (hitValve.cooldown <= 0) {
      hitValve.isOn = !hitValve.isOn;
      hitValve.cooldown = hitValve.toggleCooldown;
      hitValve.flashTimer = 0.25;
      playSound('hit_armor', { x: hitValve.x + hitValve.w * 0.5, y: hitValve.y + hitValve.h * 0.5 });
    }
    return true;
  }

  return false;
}

export function isDockSteamGeyserActive() {
  return false;
}

export function triggerArena2EmergencyValve() {}

export function damageArena2Valve() {
  return false;
}

export function handleArena2Explosion(expX, expY, radius) {
  if (!Number.isFinite(expX) || !Number.isFinite(expY)) return false;
  const rad = Math.max(0, Number(radius) || 140);
  const radSq = rad * rad;
  let hitAny = false;
  let toggledAny = false;

  for (let i = 0; i < ARENA_2_VALVE_STATES.length; i++) {
    const v = ARENA_2_VALVE_STATES[i];
    const cx = expX < v.x ? v.x : (expX > v.x + v.w ? v.x + v.w : expX);
    const cy = expY < v.y ? v.y : (expY > v.y + v.h ? v.y + v.h : expY);
    const dx = expX - cx;
    const dy = expY - cy;

    if (dx * dx + dy * dy <= radSq) {
      hitAny = true;
      if (v.cooldown <= 0) {
        v.isOn = !v.isOn;
        v.cooldown = v.toggleCooldown;
        v.flashTimer = 0.25;
        toggledAny = true;
      }
    }
  }

  if (toggledAny) {
    playSound('hit_armor', { x: expX, y: expY });
  }
  return hitAny;
}

export function getArena2AirflowImpulse(entity, outImpulse) {
  const out = outImpulse || _airflowScratch;
  out.active = false;
  out.type = 'NONE';
  out.ax = 0;
  out.ay = 0;
  out.impulseVx = 0;
  out.impulseVy = 0;
  out.gravityScale = 1.0;
  out.maxUpSpeed = 0;
  out.geyserTriggered = false;
  return out;
}

export function applyArena2AirflowForces() {
  return false;
}

export function getArena2HazardEscapeState(outState) {
  const out = outState || _hazardEscapeScratch;
  out.active = false;
  out.surgeState = 'CALM';
  out.currentY = ACID_SURGE_SYSTEM.currentY;
  out.peakY = ACID_SURGE_SYSTEM.peakY;
  out.turbineActive = false;
  out.leftGeyserActive = false;
  out.rightGeyserActive = false;
  return out;
}

export function resetArena2State() {
  resetArena2Valves();

  ACID_SURGE_SYSTEM.baseY = ARENA_2_SAFE_FLOOR_ACID_Y;
  ACID_SURGE_SYSTEM.peakY = ARENA_2_SAFE_FLOOR_ACID_Y;
  ACID_SURGE_SYSTEM.currentY = ARENA_2_SAFE_FLOOR_ACID_Y;
  ACID_SURGE_SYSTEM.state = 'CALM';
  ACID_SURGE_SYSTEM.timer = ACID_SURGE_SYSTEM.durations.calm;
  ACID_SURGE_SYSTEM.disabled = true;
  ACID_SURGE_SYSTEM.sluiceOpen = 0;
  ACID_SURGE_SYSTEM.sluiceStreamIntensity = 0;
  ACID_SURGE_SYSTEM.vortexIntensity = 0;
  ACID_SURGE_SYSTEM.turbinePower = 0;
  ACID_SURGE_SYSTEM.turbineSpeed = 0;

  ARENA_2_CONFIG.hazardZoneY = ARENA_2_SAFE_FLOOR_ACID_Y;
  ARENA_2_CONFIG.abyssDeathY = ARENA_2_SAFE_FLOOR_ACID_Y + 100;

  ARENA_2_VALVE.disabled = true;
  ARENA_2_VALVE.hp = 0;
  ARENA_2_VALVE.state = 'DISABLED';
  ARENA_2_VALVE.cooldownTimer = 0;
  ARENA_2_VALVE.hitFlashTimer = 0;
  ARENA_2_VALVE.wheelAngle = 0;
  ARENA_2_VALVE.wheelSpinVel = 0;

  _acidSplashParticles.length = 0;
  _acidDebrisList.length = 0;
  _acidSmokeParticles.length = 0;
  _acidBoilEmitters.length = 0;
  _ceilingPipeSparks.length = 0;
}
