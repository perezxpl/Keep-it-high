// =========================================================================
// PLAYER/TURBOFLIGHT.JS - 360-DEGREE IRON MAN TURBO FLIGHT PHYSICS & STATE
// Independent 360-degree afterburner triggered by turboFlightHold (mobile
// action hold >= 170ms or PC Shift hold >= 150ms airborne).
// Standard: ES module, zero emojis, zero per-frame allocations.
// =========================================================================

import { CONFIG } from '../config.js';
import { spawnJetpackSparks } from '../world.js';
import { resolveEntityCosmetics, emitWingFlightBurst } from './renderer/legendaryCosmetics.js';
import { ensureRaptorFlightState, hasJetpackEquipped } from '../classes/aero.js';
import { getJetpackNozzlePos } from './limbs/equipment.js';
import { playSound } from '../audio/index.js';
import { triggerSquash, PLAYER_FEEDBACK_CONFIG } from './feedback.js';

const DEG_TO_RAD = Math.PI / 180;

export const TURBO_FLIGHT_CONFIG = Object.freeze({
  BASE_MAX_FUEL: 144,
  MIN_ENGAGE_FUEL_RATIO: 0.08,
  INTENSITY_RAMP_UP: 1 / 7,
  INTENSITY_RAMP_DOWN: 1 / 6,
  PC_SHIFT_HOLD_MS: 150,
  BASE_FUEL_BURN_PER_FRAME: 0.70,
  FUEL_BURN_PER_FRAME: 1.48,
  FUEL_BURN_MULT: Number((1.48 / 0.70).toFixed(4)),
  TURBO_MAX_SPEED: 13.6,
  TURBO_MAX_DIVE_VY: 23.5,
  DIVE_SPEED_BONUS: 9.9,
  DIVE_HORIZ_BONUS: 3.2,
  DIVE_ACCEL_LERP_RATE: 0.34,
  DIVE_NO_BRAKE_DIR_Y: 0.15,
  TURBO_MIN_STICK_SCALE: 0.65,
  TURBO_NEUTRAL_CLIMB_SPEED: 10.6,
  INPUT_DEADZONE: 0.14,
  ACCEL_LERP_RATE: 0.28,
  COUNTER_LERP_RATE: 0.42,
  NEUTRAL_VX_DECAY: 0.90,
  IGNITION_FRAMES: 5,
  IGNITION_SPEED_BOOST: 1.18,
  IGNITION_LERP_BOOST: 1.55,
  IGNITION_COOLDOWN_FRAMES: 18,
  ANGLE_SMOOTH_RATE: 0.26,
  ANGLE_EXIT_DECAY: 0.22,
  MAX_DIVE_DOWN_ANGLE_RAD: 168 * DEG_TO_RAD,
  // Critically damped second-order angular spring-damper (zeta ~ 0.90-0.92)
  SPRING_ACTIVE_K: 0.145,
  SPRING_ACTIVE_DAMP: 0.685,
  SPRING_ACTIVE_MAX_VEL: 0.25,
  SPRING_EXIT_K: 0.055,
  SPRING_EXIT_DAMP: 0.432,
  SPRING_EXIT_MAX_VEL: 0.22,
  EXIT_VX_LEAN_FACTOR: 0.025,
  EXIT_VX_LEAN_MAX: 0.22,
  EXIT_VX_LEAN_FADE_FRAMES: 18,
  // Soft aerodynamic momentum arc in sharp high-speed turns
  TURN_ARC_MIN_SPEED: 6.0,
  TURN_ARC_DOT_THRESHOLD: 0.50,
  TURN_ARC_PAR_RATE: 0.24,
  TURN_ARC_LAT_RATE: 0.17,
  ACCEL_SMOOTH_RATE: 0.34,
  ACCEL_MAX_CLAMP: 6.0,
  TURBO_PARTICLE_COLORS: Object.freeze(['#ffffff', '#7ef9ff', '#00b7ff', '#38bdf8'])
});

function computeShortestFlightDelta(cur, target, vy = 0) {
  // For horizontal / upward reversals across opposite sides (e.g. +90 deg -> -90 deg),
  // always route smoothly through upright vertical (0 deg) rather than flipping upside-down
  if (cur * target < 0 && (Math.abs(cur) + Math.abs(target)) <= 3.46 && vy < 4.0) {
    return target - cur;
  }
  let diff = (target - cur) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  else if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function wrapAnglePi(ang) {
  let a = ang % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  else if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function stepFlightKinematicsTelemetry(p, effectiveVy, dtScale = 1) {
  if (!p) return;
  const vx = Number.isFinite(p.vx) ? p.vx : 0;
  const vy = Number.isFinite(effectiveVy) ? effectiveVy : (Number.isFinite(p.vy) ? p.vy : 0);

  if (p.onGround || p.isDead || p.isRolling) {
    p._flightAccelX = 0;
    p._flightAccelY = 0;
    p._prevFlightVx = vx;
    p._prevFlightVy = vy;
    return;
  }

  const scale = (typeof dtScale === 'number' && Number.isFinite(dtScale) && dtScale > 0) ? dtScale : 1;
  const hasPrev = (typeof p._prevFlightVx === 'number' && Number.isFinite(p._prevFlightVx) &&
                   typeof p._prevFlightVy === 'number' && Number.isFinite(p._prevFlightVy));
  const rawAx = hasPrev ? Math.max(-TURBO_FLIGHT_CONFIG.ACCEL_MAX_CLAMP, Math.min(TURBO_FLIGHT_CONFIG.ACCEL_MAX_CLAMP, (vx - p._prevFlightVx) / scale)) : 0;
  const rawAy = hasPrev ? Math.max(-TURBO_FLIGHT_CONFIG.ACCEL_MAX_CLAMP, Math.min(TURBO_FLIGHT_CONFIG.ACCEL_MAX_CLAMP, (vy - p._prevFlightVy) / scale)) : 0;

  const smooth = Math.min(1, TURBO_FLIGHT_CONFIG.ACCEL_SMOOTH_RATE * scale);
  const prevAx = (typeof p._flightAccelX === 'number' && Number.isFinite(p._flightAccelX)) ? p._flightAccelX : 0;
  const prevAy = (typeof p._flightAccelY === 'number' && Number.isFinite(p._flightAccelY)) ? p._flightAccelY : 0;
  p._flightAccelX = prevAx + (rawAx - prevAx) * smooth;
  p._flightAccelY = prevAy + (rawAy - prevAy) * smooth;
  p._prevFlightVx = vx;
  p._prevFlightVy = vy;
}

export function stepTurboBodySpring(p, targetAngle, isActive, dtScale = 1, vyHint = 0) {
  if (!p) return 0;
  const scale = (typeof dtScale === 'number' && Number.isFinite(dtScale) && dtScale > 0) ? Math.min(2.0, dtScale) : 1;
  const curAng = (typeof p.turboBodyAngle === 'number' && Number.isFinite(p.turboBodyAngle))
    ? p.turboBodyAngle
    : ((typeof p.turboFlightAngle === 'number' && Number.isFinite(p.turboFlightAngle)) ? p.turboFlightAngle : 0);
  const curVel = (typeof p.turboBodyAngVel === 'number' && Number.isFinite(p.turboBodyAngVel))
    ? p.turboBodyAngVel
    : 0;
  const target = Number.isFinite(targetAngle) ? targetAngle : 0;

  if (!isActive && Math.abs(curAng) <= 0.005 && Math.abs(curVel) <= 0.005 && Math.abs(target) <= 0.005) {
    p.turboBodyAngle = 0;
    p.turboBodyAngVel = 0;
    p.turboFlightAngle = 0;
    return 0;
  }

  const k = isActive ? TURBO_FLIGHT_CONFIG.SPRING_ACTIVE_K : TURBO_FLIGHT_CONFIG.SPRING_EXIT_K;
  const damp = isActive ? TURBO_FLIGHT_CONFIG.SPRING_ACTIVE_DAMP : TURBO_FLIGHT_CONFIG.SPRING_EXIT_DAMP;
  const maxVel = isActive ? TURBO_FLIGHT_CONFIG.SPRING_ACTIVE_MAX_VEL : TURBO_FLIGHT_CONFIG.SPRING_EXIT_MAX_VEL;

  const delta = computeShortestFlightDelta(curAng, target, vyHint);
  const acc = delta * k - curVel * damp;
  let nextVel = curVel + acc * scale;
  if (nextVel > maxVel) nextVel = maxVel;
  else if (nextVel < -maxVel) nextVel = -maxVel;

  let nextAng = wrapAnglePi(curAng + nextVel * scale);
  if (!isActive && Math.abs(nextAng) <= 0.005 && Math.abs(nextVel) <= 0.005 && Math.abs(target) <= 0.005) {
    nextAng = 0;
    nextVel = 0;
  }

  p.turboBodyAngle = nextAng;
  p.turboBodyAngVel = nextVel;
  p.turboFlightAngle = nextAng;
  return nextAng;
}

function computeExitTargetBodyAngle(p) {
  const vx = Number.isFinite(p.vx) ? p.vx : 0;
  const rawLean = Math.max(
    -TURBO_FLIGHT_CONFIG.EXIT_VX_LEAN_MAX,
    Math.min(TURBO_FLIGHT_CONFIG.EXIT_VX_LEAN_MAX, vx * TURBO_FLIGHT_CONFIG.EXIT_VX_LEAN_FACTOR)
  );
  const relFrames = (typeof p.turboReleaseFrames === 'number' && Number.isFinite(p.turboReleaseFrames))
    ? p.turboReleaseFrames
    : 0;
  const carry = Math.max(0, 1 - relFrames / TURBO_FLIGHT_CONFIG.EXIT_VX_LEAN_FADE_FRAMES);
  return rawLean * carry;
}

export function getMaxJetFuel(p) {
  const raw = p?.jetMax ?? p?.currentClass?.stats?.jetMax ?? CONFIG.JETPACK_MAX_FUEL ?? TURBO_FLIGHT_CONFIG.BASE_MAX_FUEL;
  return (typeof raw === 'number' && Number.isFinite(raw) && raw > 0)
    ? raw
    : TURBO_FLIGHT_CONFIG.BASE_MAX_FUEL;
}

export function computeTargetTurboFlightAngle(flightX, flightY, facing = 1) {
  const fx = Number.isFinite(flightX) ? flightX : 0;
  const fy = Number.isFinite(flightY) ? flightY : -1;
  const mag = Math.hypot(fx, fy);
  if (mag < 0.001) return 0;

  const nx = fx / mag;
  const ny = fy / mag;
  const maxAng = TURBO_FLIGHT_CONFIG.MAX_DIVE_DOWN_ANGLE_RAD;
  const faceSign = (facing < 0) ? -1 : 1;

  // Straight-down dive: preserve current facing side to prevent +-180 deg sign snap
  if (Math.abs(nx) < 0.08 && ny > 0.5) {
    return faceSign * maxAng;
  }

  const raw = Math.atan2(nx, -ny);
  return Math.max(-maxAng, Math.min(maxAng, raw));
}

export function resolveTurboFlightAngle(p) {
  if (!p || p.isRolling || p.isDead) return 0;
  if (typeof p.turboBodyAngle === 'number' && Number.isFinite(p.turboBodyAngle)) {
    return p.turboBodyAngle;
  }
  if (typeof p.turboFlightAngle === 'number' && Number.isFinite(p.turboFlightAngle)) {
    return p.turboFlightAngle;
  }
  const vx = Number.isFinite(p.vx) ? p.vx : 0;
  const vy = Number.isFinite(p.vy) ? p.vy : -1;
  if (Math.hypot(vx, vy) > 0.5) {
    return computeTargetTurboFlightAngle(vx, vy, p.facing || 1);
  }
  return 0;
}

export function getTurboBodyRotation(p) {
  if (!p || p.isRolling || p.isDead || p.isProne || p.onGround) return 0;
  if (typeof p.turboBodyAngle === 'number' && Number.isFinite(p.turboBodyAngle)) {
    return Math.abs(p.turboBodyAngle) > 0.002 ? p.turboBodyAngle : 0;
  }
  const tInt = (typeof p.turboIntensity === 'number' && p.turboIntensity > 0)
    ? Math.min(1, p.turboIntensity)
    : 0;
  if (tInt <= 0.005) return 0;
  const easeOut = tInt * (2 - tInt);
  return resolveTurboFlightAngle(p) * easeOut;
}

export function resetTurboFlightState(p) {
  if (!p) return;
  p.isTurboFlying = false;
  p.turboIntensity = 0;
  p.turboFlightHold = false;
  p.turboIgnitionTimer = 0;
  p.turboIgnitionCooldown = 0;
  p.turboFlightAngle = 0;
  p.turboBodyAngle = 0;
  p.turboBodyAngVel = 0;
  p.turboReleaseFrames = 0;
  p.turboDirX = 0;
  p.turboDirY = -1;
  p._botTurboDirX = 0;
  p._botTurboDirY = 0;
  p._flightAccelX = 0;
  p._flightAccelY = 0;
  p._turboLegWhip = 0;
  p._turboSteppedThisFrame = false;
}

const _turboInputScratch = { x: 0, y: 0 };

export function resolveTurboInputVector(p, keys, leftStick, out = _turboInputScratch) {
  if (p && (p.isBot || p.isAiTestControlled) && Number.isFinite(p._botTurboDirX) && Number.isFinite(p._botTurboDirY)) {
    const bMag = Math.hypot(p._botTurboDirX, p._botTurboDirY);
    if (bMag >= TURBO_FLIGHT_CONFIG.INPUT_DEADZONE) {
      out.x = p._botTurboDirX / bMag;
      out.y = p._botTurboDirY / bMag;
      return out;
    }
  }

  let inX = 0;
  let inY = 0;
  if (keys?.left || keys?.KeyA) inX -= 1;
  if (keys?.right || keys?.KeyD) inX += 1;
  if (keys?.up || keys?.KeyW) inY -= 1;
  if (keys?.down || keys?.KeyS) inY += 1;
  const keyMag = Math.hypot(inX, inY);
  if (keyMag > 1) {
    inX /= keyMag;
    inY /= keyMag;
  }

  if (leftStick && leftStick.active) {
    const sx = Number.isFinite(leftStick.axisX) ? leftStick.axisX : 0;
    const sy = Number.isFinite(leftStick.axisY) ? leftStick.axisY : 0;
    const sMag = Math.hypot(sx, sy);
    if (sMag >= TURBO_FLIGHT_CONFIG.INPUT_DEADZONE) {
      if (sMag > 1) {
        inX = sx / sMag;
        inY = sy / sMag;
      } else {
        inX = sx;
        inY = sy;
      }
    }
  }

  out.x = inX;
  out.y = inY;
  return out;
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
    stepFlightKinematicsTelemetry(p, p.vy || 0, scale);
    return;
  }

  // Prevent double-stepping spring/decay within the same frame when updatePlayerTurboFlight already ran
  if (p._turboSteppedThisFrame) {
    p._turboSteppedThisFrame = false;
    return;
  }

  if ((p.turboIgnitionCooldown || 0) > 0) {
    p.turboIgnitionCooldown = Math.max(0, p.turboIgnitionCooldown - scale);
  }

  if (!p.isTurboFlying) {
    if ((p.turboIntensity || 0) > 0) {
      const next = Math.max(0, (p.turboIntensity || 0) - TURBO_FLIGHT_CONFIG.INTENSITY_RAMP_DOWN * scale);
      p.turboIntensity = next < 0.005 ? 0 : next;
    }
    const curAng = (typeof p.turboBodyAngle === 'number' && Number.isFinite(p.turboBodyAngle)) ? p.turboBodyAngle : 0;
    const curVel = (typeof p.turboBodyAngVel === 'number' && Number.isFinite(p.turboBodyAngVel)) ? p.turboBodyAngVel : 0;
    if (Math.abs(curAng) > 0.005 || Math.abs(curVel) > 0.005) {
      p.turboReleaseFrames = (p.turboReleaseFrames || 0) + scale;
      stepTurboBodySpring(p, computeExitTargetBodyAngle(p), false, scale, p.vy || 0);
    } else {
      p.turboBodyAngle = 0;
      p.turboBodyAngVel = 0;
      p.turboFlightAngle = 0;
    }
  }

  stepFlightKinematicsTelemetry(p, p.vy || 0, scale);
}

export function updatePlayerTurboFlight(p, input = {}, dtScale = 1) {
  if (!p) return false;
  const scale = (typeof dtScale === 'number' && Number.isFinite(dtScale) && dtScale > 0) ? dtScale : 1;

  const {
    turboHoldActive = Boolean(p.turboFlightHold),
    keys = null,
    leftStick = null,
    activeArenaId = 'ARENA_2',
    camera = null
  } = input;

  if (p.isDead || p.isAcidDying || (p.acidDeath && p.acidDeath.active) || p.isRolling || p.onGround) {
    resetTurboFlightState(p);
    stepFlightKinematicsTelemetry(p, p.vy || 0, scale);
    p._turboSteppedThisFrame = true;
    return false;
  }

  const maxFuel = getMaxJetFuel(p);
  const curFuel = (typeof p.jetFuel === 'number' && Number.isFinite(p.jetFuel)) ? p.jetFuel : 0;
  const wasTurbo = !!p.isTurboFlying;
  const minFuelToEngage = maxFuel * TURBO_FLIGHT_CONFIG.MIN_ENGAGE_FUEL_RATIO;
  const hasFuel = wasTurbo ? (curFuel > 0) : (curFuel >= minFuelToEngage);

  if (!turboHoldActive || !canUseTurboFlight(p) || !hasFuel) {
    p.isTurboFlying = false;
    if ((p.turboIgnitionCooldown || 0) > 0) {
      p.turboIgnitionCooldown = Math.max(0, p.turboIgnitionCooldown - scale);
    }
    const prevInt = (typeof p.turboIntensity === 'number' && Number.isFinite(p.turboIntensity)) ? p.turboIntensity : 0;
    if (prevInt > 0) {
      const next = Math.max(0, prevInt - TURBO_FLIGHT_CONFIG.INTENSITY_RAMP_DOWN * scale);
      p.turboIntensity = next < 0.005 ? 0 : next;
    }
    const curAng = (typeof p.turboBodyAngle === 'number' && Number.isFinite(p.turboBodyAngle)) ? p.turboBodyAngle : 0;
    const curVel = (typeof p.turboBodyAngVel === 'number' && Number.isFinite(p.turboBodyAngVel)) ? p.turboBodyAngVel : 0;
    if (Math.abs(curAng) > 0.005 || Math.abs(curVel) > 0.005) {
      p.turboReleaseFrames = (p.turboReleaseFrames || 0) + scale;
      stepTurboBodySpring(p, computeExitTargetBodyAngle(p), false, scale, p.vy || 0);
    } else {
      p.turboBodyAngle = 0;
      p.turboBodyAngVel = 0;
      p.turboFlightAngle = 0;
    }
    stepFlightKinematicsTelemetry(p, p.vy || 0, scale);
    p._turboSteppedThisFrame = true;
    return false;
  }

  const rf = ensureRaptorFlightState(p);
  if (!rf) return false;

  p.isTurboFlying = true;
  p.isJetpacking = true;
  p.isAiming = false;
  p.isShooting = false;
  p.jetpackPower = 1.3;
  p.jetpackUsedInAir = true;
  p.turboReleaseFrames = 0;
  const prevInt = (typeof p.turboIntensity === 'number' && Number.isFinite(p.turboIntensity)) ? p.turboIntensity : 0;
  p.turboIntensity = Math.min(1, prevInt + TURBO_FLIGHT_CONFIG.INTENSITY_RAMP_UP * scale);

  const nozzlePre = getJetpackNozzlePos(p);
  const wingSkin = resolveEntityCosmetics(p).jetpackSkin;
  if (!wasTurbo) {
    if (!((p.turboIgnitionCooldown || 0) > 0)) {
      p.turboIgnitionTimer = TURBO_FLIGHT_CONFIG.IGNITION_FRAMES;
      p.turboIgnitionCooldown = TURBO_FLIGHT_CONFIG.IGNITION_COOLDOWN_FRAMES;
    }
    triggerSquash(p, PLAYER_FEEDBACK_CONFIG.JETPACK_IGNITE_STRETCH);
    if (wingSkin) {
      emitWingFlightBurst(p, wingSkin, 'turbo_ignite', nozzlePre.angle);
    } else {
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
    }
    const cx = p.x + (p.w || 24) * 0.5;
    const cy = p.y + (p.h || 70) * 0.5;
    playSound('rocket_boots_dash', { x: cx, y: cy, pitch: 1.56, gainScale: 0.36, cooldownMs: 260 });
  }

  if ((p.turboIgnitionCooldown || 0) > 0 && wasTurbo) {
    p.turboIgnitionCooldown = Math.max(0, p.turboIgnitionCooldown - scale);
  }

  rf.wasJetpacking = true;
  rf.horizControlledThisFrame = true;

  // 1. Resolve 360-degree input vector (bot target vector, PC WASD normalized on diagonals, or analog leftStick)
  const resolvedInput = resolveTurboInputVector(p, keys, leftStick, _turboInputScratch);
  const inX = resolvedInput.x;
  const inY = resolvedInput.y;

  const curArenaId = activeArenaId || (typeof window !== 'undefined' ? window.activeArenaId : 'ARENA_2');
  const isA5Flight = (curArenaId === 'ARENA_5' || curArenaId === 'arena-5' || curArenaId === 'PREFAB_TOWER');
  const isA4Flight = (curArenaId === 'ARENA_4' || curArenaId === 'arena-4' || curArenaId === 'ARMORED_TRAIN' || curArenaId === 'SPACE_STATION' || curArenaId === 'ARES');
  const camTopY = (camera && typeof camera.y === 'number') ? camera.y : 0;
  const dynamicCeilingY = (isA5Flight || isA4Flight) ? (camTopY + 12) : 30;
  const minClampedY = (isA5Flight || isA4Flight) ? (camTopY + 12) : 20;

  const grav = CONFIG.GRAVITY || 0.38;
  if (!Number.isFinite(p.vy)) p.vy = 0;
  if (!Number.isFinite(p.vx)) p.vx = 0;

  const isIgniting = (p.turboIgnitionTimer || 0) > 0;
  const ignSpeedBoost = isIgniting ? TURBO_FLIGHT_CONFIG.IGNITION_SPEED_BOOST : 1.0;
  const ignLerpBoost = isIgniting ? TURBO_FLIGHT_CONFIG.IGNITION_LERP_BOOST : 1.0;
  if (isIgniting) {
    p.turboIgnitionTimer = Math.max(0, p.turboIgnitionTimer - scale);
  }

  const inputMag = Math.hypot(inX, inY);
  let dirX = 0;
  let dirY = -1;
  let nextVy = p.vy;
  let gravCancel = 1.0;

  if (inputMag >= TURBO_FLIGHT_CONFIG.INPUT_DEADZONE) {
    dirX = inX / inputMag;
    dirY = inY / inputMag;
    const clampedMag = Math.min(1, inputMag);
    const stickFrac = (clampedMag - TURBO_FLIGHT_CONFIG.INPUT_DEADZONE) / (1 - TURBO_FLIGHT_CONFIG.INPUT_DEADZONE);
    const speedScale = TURBO_FLIGHT_CONFIG.TURBO_MIN_STICK_SCALE + (1 - TURBO_FLIGHT_CONFIG.TURBO_MIN_STICK_SCALE) * stickFrac;
    const targetSpeed = TURBO_FLIGHT_CONFIG.TURBO_MAX_SPEED * speedScale * ignSpeedBoost;

    const isDiving = dirY > 0;
    const targetVx = isDiving
      ? dirX * (TURBO_FLIGHT_CONFIG.TURBO_MAX_SPEED + TURBO_FLIGHT_CONFIG.DIVE_HORIZ_BONUS * dirY) * speedScale * ignSpeedBoost
      : dirX * targetSpeed;
    let targetVy;
    if (isDiving) {
      // Smoothly disable gravity cancellation as dirY -> 1 so gravity assists the dive thrust
      gravCancel = Math.max(0, 1 - dirY);
      const diveBonus = TURBO_FLIGHT_CONFIG.DIVE_SPEED_BONUS * dirY;
      const rawDiveVy = dirY * (TURBO_FLIGHT_CONFIG.TURBO_MAX_SPEED + diveBonus) * speedScale;
      targetVy = Math.min(TURBO_FLIGHT_CONFIG.TURBO_MAX_DIVE_VY, rawDiveVy);
    } else {
      targetVy = dirY * targetSpeed;
    }

    const curSpeed = Math.hypot(p.vx, p.vy);
    const velDot = p.vx * dirX + p.vy * dirY;
    const velDirDot = curSpeed > 0.001 ? (velDot / curSpeed) : 1;
    const isCounter = curSpeed > 1.2 && velDot < 0;
    rf.isBraking = isCounter;

    const baseRate = isCounter ? TURBO_FLIGHT_CONFIG.COUNTER_LERP_RATE : TURBO_FLIGHT_CONFIG.ACCEL_LERP_RATE;
    const lerpRate = Math.min(1, baseRate * ignLerpBoost * scale);
    const diveBaseRate = isCounter
      ? TURBO_FLIGHT_CONFIG.COUNTER_LERP_RATE
      : (TURBO_FLIGHT_CONFIG.ACCEL_LERP_RATE + (TURBO_FLIGHT_CONFIG.DIVE_ACCEL_LERP_RATE - TURBO_FLIGHT_CONFIG.ACCEL_LERP_RATE) * Math.max(0, dirY));
    const lerpRateY = isDiving ? Math.min(1, diveBaseRate * ignLerpBoost * scale) : lerpRate;

    const isSharpTurnArc = curSpeed > TURBO_FLIGHT_CONFIG.TURN_ARC_MIN_SPEED &&
      velDirDot < TURBO_FLIGHT_CONFIG.TURN_ARC_DOT_THRESHOLD &&
      !(dirY > TURBO_FLIGHT_CONFIG.DIVE_NO_BRAKE_DIR_Y && p.vy > targetVy);

    if (isSharpTurnArc) {
      // Soft aerodynamic momentum arc: decompose into longitudinal thrust + gentle lateral damping
      const turnSharpness = Math.min(1, (TURBO_FLIGHT_CONFIG.TURN_ARC_DOT_THRESHOLD - velDirDot) / 1.5);
      const vPar = velDot;
      const vtPar = targetVx * dirX + targetVy * dirY;
      const vLatX = p.vx - vPar * dirX;
      const vLatY = p.vy - vPar * dirY;
      const vtLatX = targetVx - vtPar * dirX;
      const vtLatY = targetVy - vtPar * dirY;

      const parRate = Math.min(1, (lerpRate + (TURBO_FLIGHT_CONFIG.TURN_ARC_PAR_RATE - lerpRate) * turnSharpness) * scale);
      const latRate = Math.min(1, (lerpRate + (TURBO_FLIGHT_CONFIG.TURN_ARC_LAT_RATE - lerpRate) * turnSharpness) * scale);
      const newPar = vPar + (vtPar - vPar) * parRate;
      const newLatX = vLatX + (vtLatX - vLatX) * latRate;
      const newLatY = vLatY + (vtLatY - vLatY) * latRate;

      p.vx = newPar * dirX + newLatX;
      nextVy = newPar * dirY + newLatY;
    } else {
      p.vx += (targetVx - p.vx) * lerpRate;
      if (dirY > TURBO_FLIGHT_CONFIG.DIVE_NO_BRAKE_DIR_Y && p.vy > targetVy) {
        // Never brake an existing fast fall upward when diving; keep momentum and accelerate toward TURBO_MAX_DIVE_VY
        nextVy = p.vy;
      } else {
        nextVy = p.vy + (targetVy - p.vy) * lerpRateY;
      }
    }

    // Smooth auto-facing: flip cleanly as the body passes upright vertical during wide turnarounds
    const curBodyAng = (typeof p.turboBodyAngle === 'number' && Number.isFinite(p.turboBodyAngle)) ? p.turboBodyAngle : 0;
    if (Math.abs(curBodyAng) > 0.22 && Math.abs(curBodyAng) < 2.65) {
      p.facing = curBodyAng > 0 ? 1 : -1;
    } else if (dirX > 0.15) {
      p.facing = 1;
    } else if (dirX < -0.15) {
      p.facing = -1;
    }
  } else {
    // Neutral stick/keys: clean upward climb while gently damping horizontal drift
    rf.isBraking = false;
    dirX = 0;
    dirY = -1;
    const targetVy = -TURBO_FLIGHT_CONFIG.TURBO_NEUTRAL_CLIMB_SPEED * ignSpeedBoost;
    const baseRate = (p.vy > 0) ? TURBO_FLIGHT_CONFIG.COUNTER_LERP_RATE : TURBO_FLIGHT_CONFIG.ACCEL_LERP_RATE;
    const lerpRate = Math.min(1, baseRate * ignLerpBoost * scale);

    nextVy = p.vy + (targetVy - p.vy) * lerpRate;
    p.vx *= Math.pow(TURBO_FLIGHT_CONFIG.NEUTRAL_VX_DECAY, scale);
    if (Math.abs(p.vx) < 0.04) p.vx = 0;
  }

  if (p.y <= dynamicCeilingY && nextVy < 0) {
    nextVy = 0;
  }

  // Directional gravity compensation:
  // dirY <= 0: full cancel (gravCancel = 1) so horizontal/upward flight stays exact.
  // dirY > 0: gravCancel = 1 - dirY so gravity assists dive thrust up to safe dive cap (never braking existing fall).
  const gravStep = grav * scale;
  let postGravVy = nextVy + (1 - gravCancel) * gravStep;
  if (dirY > 0) {
    const dirDiveCap = Math.min(
      TURBO_FLIGHT_CONFIG.TURBO_MAX_DIVE_VY,
      dirY * (TURBO_FLIGHT_CONFIG.TURBO_MAX_SPEED + TURBO_FLIGHT_CONFIG.DIVE_SPEED_BONUS * dirY)
    );
    const safeDiveCap = Math.max(dirDiveCap, p.vy > 0 ? Math.min(27.5, p.vy) : 0);
    if (postGravVy > safeDiveCap) {
      postGravVy = safeDiveCap;
    }
  }
  p.vy = (p.y <= dynamicCeilingY && nextVy === 0) ? 0 : (postGravVy - gravStep);
  p.airVx = p.vx;
  p.turboDirX = dirX;
  p.turboDirY = dirY;

  // Critically damped spring-damper Iron Man orientation driven by real flight momentum (vx, postGravVy)
  const postSpeed = Math.hypot(p.vx, postGravVy);
  let aimAngleX = dirX;
  let aimAngleY = dirY;
  if (postSpeed > 0.5) {
    const velWeight = Math.min(1, postSpeed / 4.8);
    const vnx = p.vx / postSpeed;
    const vny = postGravVy / postSpeed;
    aimAngleX = dirX * (1 - velWeight) + vnx * velWeight;
    aimAngleY = dirY * (1 - velWeight) + vny * velWeight;
  }
  const targetFlightAngle = computeTargetTurboFlightAngle(aimAngleX, aimAngleY, p.facing || 1);
  stepTurboBodySpring(p, targetFlightAngle, true, scale, postGravVy);

  // Sync facing right after body spring crosses vertical
  if (Math.abs(p.turboBodyAngle) > 0.22 && Math.abs(p.turboBodyAngle) < 2.65) {
    p.facing = p.turboBodyAngle > 0 ? 1 : -1;
  }

  // Record smoothed flight acceleration for secondary leg/torso motion (zero allocations)
  stepFlightKinematicsTelemetry(p, postGravVy, scale);
  p._turboSteppedThisFrame = true;

  // Subtle rear nozzle gimbal staying well clear of legs (clamped in equipment.js)
  rf.nozzleAngleOffset += (0 - rf.nozzleAngleOffset) * Math.min(1, 0.25 * scale);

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
  if (wingSkin) {
    emitWingFlightBurst(p, wingSkin, 'turbo_stream', nozzle.angle);
  } else {
    spawnJetpackSparks(
      nozzle.x,
      nozzle.y,
      p.facing || 1,
      5,
      TURBO_FLIGHT_CONFIG.TURBO_PARTICLE_COLORS,
      p.vx,
      postGravVy,
      nozzle.angle,
      null,
      true
    );
  }

  return true;
}
