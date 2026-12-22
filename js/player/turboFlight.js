// =========================================================================
// PLAYER/TURBOFLIGHT.JS - TURBO FLIGHT AFTERBURNER PHYSICS & STATE
// Independent afterburner thrust triggered by turboFlightHold (mobile action
// hold >= 170ms or PC Shift hold >= 150ms airborne).
// Standard: ES module, zero emojis, zero per-frame allocations.
// =========================================================================

import { CONFIG } from '../config.js';
import { spawnJetpackSparks } from '../world.js';
import { ensureRaptorFlightState, hasJetpackEquipped } from '../classes/aero.js';
import { getJetpackNozzlePos } from './limbs/equipment.js';
import { playSound } from '../audio/index.js';
import { triggerSquash, PLAYER_FEEDBACK_CONFIG } from './feedback.js';

export const TURBO_FLIGHT_CONFIG = Object.freeze({
  BASE_MAX_FUEL: 144,
  MIN_ENGAGE_FUEL_RATIO: 0.08,
  INTENSITY_RAMP_UP: 1 / 7,
  INTENSITY_RAMP_DOWN: 1 / 6,
  PC_SHIFT_HOLD_MS: 150,
  BASE_FUEL_BURN_PER_FRAME: 0.70,
  FUEL_BURN_PER_FRAME: 1.48,
  FUEL_BURN_MULT: Number((1.48 / 0.70).toFixed(4)),
  HORIZ_SPEED_MULT: 1.85,
  HORIZ_LERP_RATE: 0.33,
  COUNTER_LERP_RATE: 0.46,
  AIR_GLIDE_DECAY: 0.975,
  LIFT_MULT: 1.75,
  IGNITION_FRAMES: 5,
  IGNITION_LIFT_MULT: 1.35,
  IGNITION_COOLDOWN_FRAMES: 18,
  MAX_CLIMB_VY_UP: -10.8,
  MAX_CLIMB_VY_NEUTRAL: -9.6,
  CLIMB_CAP_LERP: 0.65,
  FALL_ARREST_MULT: 1.40,
  DOWN_AXIS_THRESHOLD: 0.45,
  MAX_DIVE_VY: 2.4,
  TORSO_LEAN_RAD: 0.262,
  TURBO_PARTICLE_COLORS: Object.freeze(['#ffffff', '#7ef9ff', '#00b7ff', '#38bdf8'])
});

export function getMaxJetFuel(p) {
  const raw = p?.jetMax ?? p?.currentClass?.stats?.jetMax ?? CONFIG.JETPACK_MAX_FUEL ?? TURBO_FLIGHT_CONFIG.BASE_MAX_FUEL;
  return (typeof raw === 'number' && Number.isFinite(raw) && raw > 0)
    ? raw
    : TURBO_FLIGHT_CONFIG.BASE_MAX_FUEL;
}

export function resetTurboFlightState(p) {
  if (!p) return;
  p.isTurboFlying = false;
  p.turboIntensity = 0;
  p.turboFlightHold = false;
  p.turboIgnitionTimer = 0;
  p.turboIgnitionCooldown = 0;
}

export function canUseTurboFlight(p) {
  if (!p || !hasJetpackEquipped(p)) return false;
  if (p.isDead || p.isAcidDying || (p.acidDeath && p.acidDeath.active)) return false;
  if (p.isRolling || p.onGround) return false;
  if ((p.staggerTimer || 0) > 0 || (p.staggerRecoveryTimer || 0) > 0) return false;
  if (p.rocketBoots && p.rocketBoots.dashing) return false;
  if (p.raptorFlight && p.raptorFlight.jukeTimer > 0) return false;
  return true;
}

export function updatePcShiftTurboHold(session, keys, isAirborne, isBlocked, nowMs = Date.now()) {
  const shiftDown = !!(keys && keys.shift);
  if (!session) return false;

  if (!shiftDown) {
    session.shiftAirHoldStart = -1;
    session.shiftTurboHold = false;
    session.shiftTurboLockedUntilRelease = false;
    return false;
  }

  if (isBlocked || !isAirborne) {
    session.shiftAirHoldStart = -1;
    session.shiftTurboHold = false;
    return false;
  }

  if (session.shiftTurboLockedUntilRelease) {
    session.shiftTurboHold = false;
    return false;
  }

  const ts = Number.isFinite(nowMs) ? nowMs : 0;
  if (typeof session.shiftAirHoldStart !== 'number' || session.shiftAirHoldStart < 0) {
    session.shiftAirHoldStart = ts;
    session.shiftTurboHold = false;
    return false;
  }

  if ((ts - session.shiftAirHoldStart) >= TURBO_FLIGHT_CONFIG.PC_SHIFT_HOLD_MS) {
    session.shiftTurboHold = true;
    return true;
  }

  session.shiftTurboHold = false;
  return false;
}

export function syncTurboFlightLifecycle(p, dtScale = 1) {
  if (!p) return;
  const scale = (typeof dtScale === 'number' && Number.isFinite(dtScale) && dtScale > 0) ? dtScale : 1;

  if (p.isDead || p.isAcidDying || (p.acidDeath && p.acidDeath.active) || p.isRolling || p.onGround) {
    resetTurboFlightState(p);
    return;
  }

  if ((p.turboIgnitionCooldown || 0) > 0) {
    p.turboIgnitionCooldown = Math.max(0, p.turboIgnitionCooldown - scale);
  }

  if (!p.isTurboFlying && (p.turboIntensity || 0) > 0) {
    const next = Math.max(0, (p.turboIntensity || 0) - TURBO_FLIGHT_CONFIG.INTENSITY_RAMP_DOWN * scale);
    p.turboIntensity = next < 0.005 ? 0 : next;
  }
}

export function updatePlayerTurboFlight(p, input = {}, dtScale = 1) {
  if (!p) return false;
  const scale = (typeof dtScale === 'number' && Number.isFinite(dtScale) && dtScale > 0) ? dtScale : 1;

  const {
    turboHoldActive = Boolean(p.turboFlightHold),
    keys = null,
    leftStick = null,
    activeArenaId = 'ARENA_2',
    camera = null,
    isTouchDevice = false,
    rightStick = null
  } = input;

  if (p.isDead || p.isAcidDying || (p.acidDeath && p.acidDeath.active) || p.isRolling || p.onGround) {
    resetTurboFlightState(p);
    return false;
  }

  const maxFuel = getMaxJetFuel(p);
  const curFuel = (typeof p.jetFuel === 'number' && Number.isFinite(p.jetFuel)) ? p.jetFuel : 0;
  const wasTurbo = !!p.isTurboFlying;
  const minFuelToEngage = maxFuel * TURBO_FLIGHT_CONFIG.MIN_ENGAGE_FUEL_RATIO;
  const hasFuel = wasTurbo ? (curFuel > 0) : (curFuel >= minFuelToEngage);

  if (!turboHoldActive || !canUseTurboFlight(p) || !hasFuel) {
    p.isTurboFlying = false;
    const prevInt = (typeof p.turboIntensity === 'number' && Number.isFinite(p.turboIntensity)) ? p.turboIntensity : 0;
    if (prevInt > 0) {
      const next = Math.max(0, prevInt - TURBO_FLIGHT_CONFIG.INTENSITY_RAMP_DOWN * scale);
      p.turboIntensity = next < 0.005 ? 0 : next;
    }
    return false;
  }

  const rf = ensureRaptorFlightState(p);
  if (!rf) return false;

  p.isTurboFlying = true;
  p.isJetpacking = true;
  p.jetpackPower = 1.3;
  p.jetpackUsedInAir = true;
  const prevInt = (typeof p.turboIntensity === 'number' && Number.isFinite(p.turboIntensity)) ? p.turboIntensity : 0;
  p.turboIntensity = Math.min(1, prevInt + TURBO_FLIGHT_CONFIG.INTENSITY_RAMP_UP * scale);

  const nozzlePre = getJetpackNozzlePos(p);
  if (!wasTurbo) {
    if (!((p.turboIgnitionCooldown || 0) > 0)) {
      p.turboIgnitionTimer = TURBO_FLIGHT_CONFIG.IGNITION_FRAMES;
      p.turboIgnitionCooldown = TURBO_FLIGHT_CONFIG.IGNITION_COOLDOWN_FRAMES;
    }
    triggerSquash(p, PLAYER_FEEDBACK_CONFIG.JETPACK_IGNITE_STRETCH);
    spawnJetpackSparks(
      nozzlePre.x,
      nozzlePre.y,
      p.facing || 1,
      10,
      TURBO_FLIGHT_CONFIG.TURBO_PARTICLE_COLORS,
      p.vx || 0,
      p.vy || 0,
      nozzlePre.angle,
      null,
      true
    );
    const cx = p.x + (p.w || 24) * 0.5;
    const cy = p.y + (p.h || 70) * 0.5;
    playSound('rocket_boots_dash', { x: cx, y: cy, pitch: 1.56, gainScale: 0.36, cooldownMs: 260 });
  }

  if ((p.turboIgnitionCooldown || 0) > 0 && wasTurbo) {
    p.turboIgnitionCooldown = Math.max(0, p.turboIgnitionCooldown - scale);
  }

  rf.wasJetpacking = true;
  rf.horizControlledThisFrame = true;

  let inputAxisX = 0;
  if (keys?.left || keys?.KeyA) inputAxisX -= 1;
  if (keys?.right || keys?.KeyD) inputAxisX += 1;
  let inputAxisY = 0;
  if (keys?.up || keys?.KeyW) inputAxisY -= 1;
  if (keys?.down || keys?.KeyS) inputAxisY += 1;

  if (leftStick && leftStick.active) {
    if (Math.abs(leftStick.axisX || 0) > 0.08) {
      inputAxisX = Math.max(-1, Math.min(1, leftStick.axisX));
    }
    if (Math.abs(leftStick.axisY || 0) > 0.08) {
      inputAxisY = Math.max(-1, Math.min(1, leftStick.axisY));
    }
  }

  const curArenaId = activeArenaId || (typeof window !== 'undefined' ? window.activeArenaId : 'ARENA_2');
  const isA5Flight = (curArenaId === 'ARENA_5' || curArenaId === 'arena-5' || curArenaId === 'PREFAB_TOWER');
  const isA4Flight = (curArenaId === 'ARENA_4' || curArenaId === 'arena-4' || curArenaId === 'ARMORED_TRAIN' || curArenaId === 'SPACE_STATION' || curArenaId === 'ARES');
  const camTopY = (camera && typeof camera.y === 'number') ? camera.y : 0;
  const dynamicCeilingY = (isA5Flight || isA4Flight) ? (camTopY + 12) : 30;
  const minClampedY = (isA5Flight || isA4Flight) ? (camTopY + 12) : 20;

  const grav = CONFIG.GRAVITY || 0.38;
  const baseLift = grav + 0.32;
  const turboLift = baseLift * TURBO_FLIGHT_CONFIG.LIFT_MULT;

  if (!Number.isFinite(p.vy)) p.vy = 0;
  if (!Number.isFinite(p.vx)) p.vx = 0;

  if (inputAxisY > TURBO_FLIGHT_CONFIG.DOWN_AXIS_THRESHOLD) {
    const diveT = Math.min(1, (inputAxisY - TURBO_FLIGHT_CONFIG.DOWN_AXIS_THRESHOLD) / (1 - TURBO_FLIGHT_CONFIG.DOWN_AXIS_THRESHOLD));
    const targetVy = diveT * TURBO_FLIGHT_CONFIG.MAX_DIVE_VY;
    // Compensate gravity applied later in player/index.js for flat cruise or controlled slight dive
    p.vy -= grav * scale;
    p.vy += (targetVy - p.vy) * Math.min(1, 0.28 * scale);
  } else {
    const isUp = inputAxisY < -0.15;
    const maxClimbVy = isUp ? TURBO_FLIGHT_CONFIG.MAX_CLIMB_VY_UP : TURBO_FLIGHT_CONFIG.MAX_CLIMB_VY_NEUTRAL;
    const fallArrestMult = (p.vy > 0) ? TURBO_FLIGHT_CONFIG.FALL_ARREST_MULT : 1.0;
    const ignitionMult = ((p.turboIgnitionTimer || 0) > 0) ? TURBO_FLIGHT_CONFIG.IGNITION_LIFT_MULT : 1.0;

    p.vy -= turboLift * fallArrestMult * ignitionMult * scale;
    if ((p.turboIgnitionTimer || 0) > 0) {
      p.turboIgnitionTimer = Math.max(0, p.turboIgnitionTimer - scale);
    }
    const preGravCap = maxClimbVy - grav;
    if (p.vy < preGravCap) {
      p.vy += (preGravCap - p.vy) * Math.min(1, TURBO_FLIGHT_CONFIG.CLIMB_CAP_LERP * scale);
    }
    if (p.y <= dynamicCeilingY && p.vy < 0) {
      p.vy = 0;
    }
  }

  const normalMaxAirVx = (p.currentClass?.stats?.sprintMax || CONFIG.SPRINT_MAX || 6.6) * 1.1;
  const turboMaxVx = normalMaxAirVx * TURBO_FLIGHT_CONFIG.HORIZ_SPEED_MULT;
  let targetNozzleOffset = 0;

  if (Math.abs(inputAxisX) > 0.04) {
    const isCounter = Math.sign(inputAxisX) !== 0
      && Math.sign(inputAxisX) !== Math.sign(p.vx)
      && Math.abs(p.vx) > 0.8;
    rf.isBraking = isCounter;

    const targetVx = inputAxisX * turboMaxVx;
    if (!(Math.abs(p.vx) > turboMaxVx && Math.sign(inputAxisX) === Math.sign(p.vx) && !isCounter)) {
      const lerpRate = isCounter ? TURBO_FLIGHT_CONFIG.COUNTER_LERP_RATE : TURBO_FLIGHT_CONFIG.HORIZ_LERP_RATE;
      p.vx += (targetVx - p.vx) * Math.min(1, lerpRate * scale);
    }

    const effectiveMaxVx = Math.max(turboMaxVx, Math.abs(p.vx));
    p.vx = Math.max(-effectiveMaxVx, Math.min(effectiveMaxVx, p.vx));
    p.airVx = p.vx;

    const isAimingNow = (p.isAiming || p.isShooting || (p.shootPoseTimer > 0))
      && !(p.meleeState && !(isTouchDevice && rightStick && rightStick.active));
    if (!isAimingNow) {
      if (inputAxisX > 0.1) p.facing = 1;
      else if (inputAxisX < -0.1) p.facing = -1;
    }

    targetNozzleOffset = Math.max(-0.56, Math.min(0.56, -inputAxisX * (isCounter ? 0.50 : 0.40)));
  } else {
    rf.isBraking = false;
    p.vx *= Math.pow(TURBO_FLIGHT_CONFIG.AIR_GLIDE_DECAY, scale);
    if (Math.abs(p.vx) < 0.04) p.vx = 0;
    p.airVx = p.vx;
  }

  rf.nozzleAngleOffset += (targetNozzleOffset - rf.nozzleAngleOffset) * Math.min(1, 0.28 * scale);

  if (!Number.isFinite(p.vx)) p.vx = 0;
  if (!Number.isFinite(p.vy)) p.vy = 0;

  p.isJumping = true;
  p.isCrouching = false;
  p.isProne = false;

  if (p.y < minClampedY) {
    p.y = minClampedY;
    if (p.vy < 0) p.vy = 0;
  }

  const burn = TURBO_FLIGHT_CONFIG.FUEL_BURN_PER_FRAME * scale;
  p.jetFuel = Math.max(0, curFuel - burn);
  if (p.jetFuel <= 0) {
    p.jetFuel = 0;
    p.isTurboFlying = false;
  }

  const nozzle = getJetpackNozzlePos(p);
  spawnJetpackSparks(
    nozzle.x,
    nozzle.y,
    p.facing || 1,
    5,
    TURBO_FLIGHT_CONFIG.TURBO_PARTICLE_COLORS,
    p.vx,
    p.vy,
    nozzle.angle,
    null,
    true
  );

  return true;
}
