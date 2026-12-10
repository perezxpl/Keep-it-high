// =========================================================================
// ARENAS/ARENA2/STATE.JS - TOKSYCZNE SCIEKI // SEKTOR X (V8)
// Strzelane zawory V1-V5 (cooldown 1.5s, flashTimer, warmup/acidIntensity),
// ciagi powietrza V1/V3/V4 (winda V3 w kominie DC-V1) oraz zrzuty kwasu V2/V5.
// Wymiary: 4000 x 2400 px
// =========================================================================

import { playSound } from '../../audio/index.js';
import {
  ARENA_2_CONFIG,
  ARENA_2_LABYRINTH_V8,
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
// 1. PREALOKOWANY STAN 5 ZAWOROW LABIRYNTU V8 (V1-V5)
// =========================================================================

export const ARENA_2_VALVE_STATES = ARENA_2_LABYRINTH_V8.valves.map((v) => ({
  id: v.id,
  x: v.x,
  y: v.y,
  w: v.w,
  h: v.h,
  toggleCooldown: v.toggleCooldown || 1.5,
  targetEffect: v.targetEffect,
  isOn: false,
  cooldown: 0,
  flashTimer: 0,
  warmup: 0,
  acidIntensity: 0
}));

const ACID_DRIP_WARMUP_SEC = 0.4;
const ACID_DRIP_FADEOUT_RATE = 2.5;
const ACID_DRIP_DAMAGE = 14;
const ACID_DRIP_TICK_INTERVAL = 0.35;
const ACID_DRIP_MARGIN_X = 6;
const ACID_DRIP_KILLER = Object.freeze({
  name: 'TOKSYCZNY KWAS',
  isSelf: true,
  isHazard: true,
  cause: 'ACID'
});

const _acidDripHazardScratch = {
  active: false,
  valveId: null,
  centerX: 0,
  x: 0,
  y: 0,
  w: 0,
  h: 0,
  isWarmup: false
};

const _valveStateById = new Map();
for (let i = 0; i < ARENA_2_VALVE_STATES.length; i++) {
  _valveStateById.set(ARENA_2_VALVE_STATES[i].id, ARENA_2_VALVE_STATES[i]);
}

export function getArena2ValveState(id) {
  return _valveStateById.get(id) || null;
}

export const ARENA_2_AIRFLOW_STATE = {
  airflowAnimTime: 0
};

export function getArena2AirflowAnimTime() {
  return ARENA_2_AIRFLOW_STATE.airflowAnimTime;
}

export function updateArena2Valves(dt) {
  const step = Math.max(0, Number(dt) || 0);
  if (step <= 0) return;
  ARENA_2_AIRFLOW_STATE.airflowAnimTime += step;
  for (let i = 0; i < ARENA_2_VALVE_STATES.length; i++) {
    const v = ARENA_2_VALVE_STATES[i];
    if (v.cooldown > 0) {
      v.cooldown = Math.max(0, v.cooldown - step);
    }
    if (v.flashTimer > 0) {
      v.flashTimer = Math.max(0, v.flashTimer - step);
    }
    if (v.targetEffect && v.targetEffect.type === 'acid_drip') {
      if (v.isOn) {
        v.warmup = Math.min(ACID_DRIP_WARMUP_SEC, (v.warmup || 0) + step);
      } else {
        v.warmup = Math.max(0, (v.warmup || 0) - step * ACID_DRIP_FADEOUT_RATE);
      }
      v.acidIntensity = v.warmup / ACID_DRIP_WARMUP_SEC;
    }
  }
}

export function resetArena2Valves() {
  ARENA_2_AIRFLOW_STATE.airflowAnimTime = 0;
  for (let i = 0; i < ARENA_2_VALVE_STATES.length; i++) {
    const v = ARENA_2_VALVE_STATES[i];
    v.isOn = false;
    v.cooldown = 0;
    v.flashTimer = 0;
    v.warmup = 0;
    v.acidIntensity = 0;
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

const AIR_H_ACCEL = 2.2;
const AIR_H_MAX_SPEED = 11.8;
const AIR_V_UP_ACCEL = 0.85;
const AIR_V_MIN_TOP_ACCEL = 0.25;
const AIR_V_MAX_UP_SPEED = 11.5;
const AIR_V_DAMP_Y = 1360;
const AIR_V_HATCH_CENTER_X = 2780;
const AIR_V_TUNNEL_CLEAR_Y = 1440;
const AIR_V_CENTER_K = 0.0022;
const AIR_V_CENTER_DAMP = 0.04;
const AIR_V_CENTER_MAX_ACCEL = 0.08;

const _airflowScratch = {
  active: false,
  type: 'NONE',
  valveId: null,
  dirX: 0,
  dirY: 0,
  ax: 0,
  ay: 0,
  impulseVx: 0,
  impulseVy: 0,
  gravityScale: 1.0,
  maxUpSpeed: 0,
  maxHorizSpeed: 0,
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

function resetAirflowOutput(out) {
  out.active = false;
  out.type = 'NONE';
  out.valveId = null;
  out.dirX = 0;
  out.dirY = 0;
  out.ax = 0;
  out.ay = 0;
  out.impulseVx = 0;
  out.impulseVy = 0;
  out.gravityScale = 1.0;
  out.maxUpSpeed = 0;
  out.maxHorizSpeed = 0;
  out.geyserTriggered = false;
  return out;
}

export function getArena2AirflowImpulse(entity, outImpulse) {
  const out = resetAirflowOutput(outImpulse || _airflowScratch);
  if (!entity || entity.isDead || entity.isAcidDying || (entity.acidDeath && entity.acidDeath.active)) {
    return out;
  }
  const ex = Number(entity.x);
  const ey = Number(entity.y);
  if (!Number.isFinite(ex) || !Number.isFinite(ey)) {
    return out;
  }
  const ew = Number(entity.w) || 24;
  const eh = (entity.staggerTimer > 0)
    ? 15
    : (entity.isProne ? (Number(entity.hitboxHeight) || 26) : (Number(entity.h) || 70));
  const ecx = ex + ew * 0.5;
  const exMax = ex + ew;
  const eyMax = ey + eh;

  for (let i = 0; i < ARENA_2_VALVE_STATES.length; i++) {
    const v = ARENA_2_VALVE_STATES[i];
    if (!v || !v.isOn || !v.targetEffect) continue;
    const eff = v.targetEffect;
    if (eff.type !== 'air_h' && eff.type !== 'air_v') continue;

    if (eyMax <= eff.y || ey >= eff.y + eff.h) continue;

    if (eff.type === 'air_h') {
      if (exMax <= eff.x || ex >= eff.x + eff.w) continue;
      const dirX = (typeof eff.dir === 'number' && eff.dir !== 0)
        ? (eff.dir < 0 ? -1 : 1)
        : ((v.id === 'V4') ? -1 : 1);
      const ax = dirX * AIR_H_ACCEL;
      out.active = true;
      out.type = 'air_h';
      out.valveId = v.id;
      out.dirX = dirX;
      out.dirY = 0;
      out.ax = ax;
      out.ay = 0;
      out.impulseVx = ax;
      out.impulseVy = 0;
      out.gravityScale = 1.0;
      out.maxUpSpeed = 0;
      out.maxHorizSpeed = AIR_H_MAX_SPEED;
      out.geyserTriggered = false;
      return out;
    }

    // air_v (V3): winda wewnatrz komina DC-V1; w gornym zakrecie DC-E2 wymaga srodka sylwetki w szybie
    if (ey < AIR_V_TUNNEL_CLEAR_Y) {
      if (ecx < eff.x || ecx > eff.x + eff.w) continue;
    } else if (exMax <= eff.x || ex >= eff.x + eff.w) {
      continue;
    }

    const targetCenterX = (typeof eff.centerX === 'number') ? eff.centerX : AIR_V_HATCH_CENTER_X;
    const dx = targetCenterX - ecx;
    const evx = Number.isFinite(entity.vx) ? entity.vx : 0;
    let centerAx = 0;
    if (dx > 2 || dx < -2) {
      const dampTerm = (evx > -2.0 && evx < 2.0) ? (evx * AIR_V_CENTER_DAMP) : 0;
      const rawAx = dx * AIR_V_CENTER_K - dampTerm;
      centerAx = rawAx > AIR_V_CENTER_MAX_ACCEL
        ? AIR_V_CENTER_MAX_ACCEL
        : (rawAx < -AIR_V_CENTER_MAX_ACCEL ? -AIR_V_CENTER_MAX_ACCEL : rawAx);
    }

    let upAccel = AIR_V_UP_ACCEL;
    let localMaxUp = AIR_V_MAX_UP_SPEED;
    if (ey < AIR_V_DAMP_Y) {
      const span = AIR_V_DAMP_Y - eff.y;
      const rawTop = span > 0 ? ((ey - eff.y) / span) : 0;
      const topFactor = rawTop < 0 ? 0 : (rawTop > 1 ? 1 : rawTop);
      upAccel = AIR_V_MIN_TOP_ACCEL + (AIR_V_UP_ACCEL - AIR_V_MIN_TOP_ACCEL) * topFactor;
      localMaxUp = AIR_V_MAX_UP_SPEED * topFactor;
    }

    out.active = true;
    out.type = 'air_v';
    out.valveId = v.id;
    out.dirX = dx > 2 ? 1 : (dx < -2 ? -1 : 0);
    out.dirY = -1;
    out.ax = centerAx;
    out.ay = -upAccel;
    out.impulseVx = centerAx;
    out.impulseVy = -upAccel;
    out.gravityScale = 1.0;
    out.maxUpSpeed = localMaxUp;
    out.maxHorizSpeed = 0;
    out.geyserTriggered = false;
    return out;
  }

  return out;
}

export function getArena2AcidDripHazard(x, y, w, h, padX = 0) {
  _acidDripHazardScratch.active = false;
  _acidDripHazardScratch.valveId = null;
  _acidDripHazardScratch.centerX = 0;
  _acidDripHazardScratch.x = 0;
  _acidDripHazardScratch.y = 0;
  _acidDripHazardScratch.w = 0;
  _acidDripHazardScratch.h = 0;
  _acidDripHazardScratch.isWarmup = false;

  const ex = Number(x);
  const ey = Number(y);
  if (!Number.isFinite(ex) || !Number.isFinite(ey)) {
    return _acidDripHazardScratch;
  }
  const ew = Number(w) || 24;
  const eh = Number(h) || 70;
  const px = Math.max(0, Number(padX) || 0);
  const minX = ex - px;
  const maxX = ex + ew + px;
  const minY = ey;
  const maxY = ey + eh;

  for (let i = 0; i < ARENA_2_VALVE_STATES.length; i++) {
    const v = ARENA_2_VALVE_STATES[i];
    if (!v || !v.isOn || !v.targetEffect || v.targetEffect.type !== 'acid_drip') continue;
    const eff = v.targetEffect;
    if (maxX <= eff.x || minX >= eff.x + eff.w || maxY <= eff.y || minY >= eff.y + eff.h) {
      continue;
    }
    _acidDripHazardScratch.active = true;
    _acidDripHazardScratch.valveId = v.id;
    _acidDripHazardScratch.centerX = eff.x + eff.w * 0.5;
    _acidDripHazardScratch.x = eff.x;
    _acidDripHazardScratch.y = eff.y;
    _acidDripHazardScratch.w = eff.w;
    _acidDripHazardScratch.h = eff.h;
    _acidDripHazardScratch.isWarmup = (v.warmup || 0) < (ACID_DRIP_WARMUP_SEC - 1e-6);
    return _acidDripHazardScratch;
  }

  return _acidDripHazardScratch;
}

export function applyArena2AcidDripDamage(entity, dt = 1 / 60) {
  if (!entity || entity.isDead || entity.isRemote || entity.isAcidDying || (entity.acidDeath && entity.acidDeath.active)) {
    return false;
  }
  if (typeof entity.hp === 'number' && entity.hp <= 0) {
    return false;
  }

  const safeDt = (typeof dt === 'number' && Number.isFinite(dt) && dt > 0)
    ? (dt > 1.0 ? 1.0 : dt)
    : (1 / 60);

  let cd = Number(entity._arena2AcidTickCooldown);
  if (!Number.isFinite(cd) || cd < 0) cd = 0;
  if (cd > 0) {
    cd = Math.max(0, cd - safeDt);
    entity._arena2AcidTickCooldown = cd;
  }

  if (entity.spawnProtectionTimer && entity.spawnProtectionTimer > 0) {
    return false;
  }

  const ex = Number(entity.x);
  const ey = Number(entity.y);
  if (!Number.isFinite(ex) || !Number.isFinite(ey)) {
    return false;
  }
  const ew = Number(entity.w) || 24;
  const eh = (entity.staggerTimer > 0)
    ? 15
    : (entity.isProne ? (Number(entity.hitboxHeight) || 26) : (Number(entity.h) || 70));
  const exMax = ex + ew;
  const eyMax = ey + eh;

  let insideActiveStream = false;
  for (let i = 0; i < ARENA_2_VALVE_STATES.length; i++) {
    const v = ARENA_2_VALVE_STATES[i];
    if (!v || !v.isOn || !v.targetEffect || v.targetEffect.type !== 'acid_drip') continue;
    if ((v.warmup || 0) < (ACID_DRIP_WARMUP_SEC - 1e-6)) continue;
    const eff = v.targetEffect;
    const zoneMinX = eff.x + ACID_DRIP_MARGIN_X;
    const zoneMaxX = eff.x + eff.w - ACID_DRIP_MARGIN_X;
    if (exMax <= zoneMinX || ex >= zoneMaxX || eyMax <= eff.y || ey >= eff.y + eff.h) {
      continue;
    }
    insideActiveStream = true;
    break;
  }

  if (!insideActiveStream || cd > 1e-6) {
    return false;
  }

  entity._arena2AcidTickCooldown = ACID_DRIP_TICK_INTERVAL;
  const curHp = (typeof entity.hp === 'number' && Number.isFinite(entity.hp)) ? entity.hp : 100;
  entity.hp = Math.max(0, curHp - ACID_DRIP_DAMAGE);
  entity.hitFlash = 0.85;
  try {
    playSound('hit_flesh', { x: ex + ew * 0.5, y: ey + eh * 0.5 });
  } catch (_) {}

  if (entity.hp <= 0 && !entity.isDead) {
    entity.hp = 0;
    entity.isDead = true;
    entity.respawnTimer = 180;
    entity.killer = ACID_DRIP_KILLER;
    entity.killerBulletId = null;
    entity.killedByHeadshot = false;
    entity.hasHead = true;
    entity.isGibbed = false;
    entity.corpseAngle = 0;
    entity._arena2AcidTickCooldown = 0;
    if (typeof entity.die === 'function') {
      entity.die();
    }
  }
  return true;
}

export function applyArena2AirflowForces(entity, dt = 1 / 60) {
  applyArena2AcidDripDamage(entity, dt);
  const imp = getArena2AirflowImpulse(entity, _airflowScratch);
  if (!imp.active) return false;

  const safeDt = (typeof dt === 'number' && Number.isFinite(dt) && dt > 0)
    ? (dt > 0.05 ? 0.05 : dt)
    : (1 / 60);
  const frameScale = safeDt * 60;

  if (!Number.isFinite(entity.vx)) entity.vx = 0;
  if (!Number.isFinite(entity.vy)) entity.vy = 0;

  if (imp.type === 'air_h') {
    const maxSpd = imp.maxHorizSpeed;
    const dvx = imp.ax * frameScale;
    if (imp.dirX > 0) {
      if (entity.vx < maxSpd) {
        const nextVx = entity.vx + dvx;
        entity.vx = nextVx > maxSpd ? maxSpd : nextVx;
      }
    } else if (entity.vx > -maxSpd) {
      const nextVx = entity.vx + dvx;
      entity.vx = nextVx < -maxSpd ? -maxSpd : nextVx;
    }
    if (typeof entity.airVx === 'number' && (entity.isJumping || !entity.onGround)) {
      entity.airVx = entity.vx;
    }
    return true;
  }

  if (imp.type === 'air_v') {
    if (imp.ax !== 0) {
      entity.vx += imp.ax * frameScale;
    }

    if (entity.onGround) {
      entity.onGround = false;
      entity.isJumping = true;
      entity.currentPlatform = null;
      entity.currentGroundY = null;
      if (typeof entity.y === 'number' && Number.isFinite(entity.y)) {
        entity.y -= 2;
      }
      const nextVy = entity.vy + imp.ay * frameScale;
      entity.vy = nextVy < -1.2 ? nextVy : -1.2;
    } else {
      entity.vy += imp.ay * frameScale;
    }

    const maxUp = imp.maxUpSpeed;
    if (entity.vy < -maxUp) {
      if (entity.y < AIR_V_DAMP_Y) {
        const blend = 0.35 * frameScale;
        entity.vy += (-maxUp - entity.vy) * (blend > 1 ? 1 : blend);
      } else {
        entity.vy = -maxUp;
      }
    }

    if (typeof entity.airVx === 'number' && (entity.isJumping || !entity.onGround)) {
      entity.airVx = entity.vx;
    }
    return true;
  }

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
