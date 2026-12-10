// =========================================================================
// ARENAS/ARENA2/STATE.JS - TOKSYCZNE SCIEKI // SEKTOR X
// Etap 1A: Wygaszenie starych mechanik (przyplyw kwasu, wir, gejzery, wywiew,
// stary zawor) do lekkich bezalokacyjnych stubow no-op przed resetem 1B/1C.
// Wymiary: 4000 x 2400 px
// =========================================================================

import {
  ARENA_2_CONFIG,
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
// 1. SYSTEM KWASU (WYGASZONY NO-OP STUB, POZIOM PONIZEJ DNA MAPY Y=2400)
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
// 2. PREALOKOWANE PULE (PORYWY PYLU TLA + PUSTE/NIEAKTYWNE PULE EFEKTOW)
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
// 3. KONTRAKTOWE STUBY NO-OP (ZERO ALOKACJI, ZERO OBRAZEN, ZERO SIL)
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
  // Bezpieczny fallback smierci poza mapa (np. ponizej Y=2600), bez efektow starego kwasu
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

export function updateArena2() {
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

export function handleArena2BulletHit() {
  return false;
}

export function isDockSteamGeyserActive() {
  return false;
}

export function triggerArena2EmergencyValve() {}

export function damageArena2Valve() {
  return false;
}

export function handleArena2Explosion() {
  return false;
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
