// =========================================================================
// PLAYER/MOVEMENTFEEL.JS - RESPONSIVENESS & GAME FEEL HELPERS
// Jump buffer, variable jump height, snappier ground turn-around,
// skid dust, hitbox height visual smoothing and unified landing feedback.
// Standard: ES module, zero emojis, shared state strictly on entity objects.
// =========================================================================

import { triggerSquash, PLAYER_FEEDBACK_CONFIG } from './feedback.js';
import { isLocalHumanEntity, triggerLandingCameraThump } from '../camera/impulse.js';
import { resetTurboFlightState } from './turboFlight.js';

export const MOVEMENT_FEEL_CONFIG = Object.freeze({
  JUMP_BUFFER_FRAMES: 6,
  TOUCH_JUMP_BUFFER_FRAMES: 8,
  TOUCH_JUMP_HOLD_AXIS_Y: -0.30,
  TOUCH_JUMP_BUFFER_AXIS_Y: -0.55,
  TOUCH_JUMP_BUFFER_MIN_VY: -0.5,
  JUMP_CUT_MULTIPLIER: 0.60,
  JUMP_CUT_MIN_VY: -2.5,
  TURN_ACCEL_MULT: 1.90,
  TURN_ACCEL_MULT_TOUCH: 2.35,
  TURN_OPPOSITE_PRODUCT: -0.5,
  TURN_MIN_SPEED: 0.9,
  TURN_GRACE_FRAMES: 7,
  TURN_GRACE_SPEED: 1.2,
  START_ACCEL_MULT: 1.45,
  START_MAX_SPEED: 1.3,
  START_MIN_INPUT: 0.30,
  GROUND_ACCEL_MAX_RATE: 0.58,
  SKID_DUST_MIN_SPEED: 2.5,
  SKID_DUST_COOLDOWN: 12,
  VISUAL_Y_OFFSET_CLAMP: 32,
  VISUAL_Y_OFFSET_DECAY: 0.62,
  VISUAL_Y_OFFSET_EPS: 0.25,
  LANDING_MIN_IMPACT_VY: 1.8,
  LANDING_IMPACT_REF_VY: 8.5,
  LANDING_SQUAT_MIN_FRAMES: 2,
  LANDING_SQUAT_MAX_FRAMES: 5,
  LANDING_JET_FUEL_REGEN: 3.25,
  MEDIUM_LANDING_PUFF_VY: 2.5,
  HARD_LANDING_PUFF_VY: 5.0
});

/**
 * Initializes or resets all movement feel fields on a combatant entity.
 */
export function resetMovementFeelState(p) {
  if (!p) return;
  p.jumpBufferTimer = 0;
  p.jumpCutApplied = false;
  p.wasJumpHeld = false;
  p.jetpackUsedInAir = false;
  p.jumpAgeFrames = 0;
  p.touchJumpWasUp = false;
  p.lastGroundMoveDir = 0;
  p.turnGraceTimer = 0;
  p.visualYOffset = 0;
  p.skidDustCooldown = 0;
}

/**
 * Buffers a jump intent for JUMP_BUFFER_FRAMES (PC) or TOUCH_JUMP_BUFFER_FRAMES (touch).
 */
export function queueJumpBuffer(p, isTouch = false) {
  if (!p) return;
  p.jumpBufferTimer = isTouch
    ? MOVEMENT_FEEL_CONFIG.TOUCH_JUMP_BUFFER_FRAMES
    : MOVEMENT_FEEL_CONFIG.JUMP_BUFFER_FRAMES;
}

/**
 * Detects a rising-edge upward push on the touch stick while airborne and descending,
 * buffering a jump without triggering pogo-jumps on continuous hold.
 */
export function updateTouchJumpBuffer(p, leftStick) {
  if (!p) return false;
  const isUpNow = !!(leftStick && leftStick.active && leftStick.axisY < MOVEMENT_FEEL_CONFIG.TOUCH_JUMP_BUFFER_AXIS_Y);
  const isRisingEdge = isUpNow && !p.touchJumpWasUp;
  p.touchJumpWasUp = isUpNow;

  const isAirborne = (!p.onGround || p.isJumping);
  if (isRisingEdge && isAirborne && (p.vy || 0) > MOVEMENT_FEEL_CONFIG.TOUCH_JUMP_BUFFER_MIN_VY) {
    queueJumpBuffer(p, true);
    return true;
  }
  return false;
}

/**
 * Decrements jump buffer countdown once per simulation tick.
 */
export function tickJumpBuffer(p) {
  if (!p) return;
  if (p.jumpBufferTimer > 0) {
    p.jumpBufferTimer--;
  } else {
    p.jumpBufferTimer = 0;
  }
}

/**
 * Returns true and clears the buffer if a buffered jump is pending.
 */
export function consumeJumpBuffer(p) {
  if (!p || !(p.jumpBufferTimer > 0)) return false;
  p.jumpBufferTimer = 0;
  p.jumpCutApplied = false;
  return true;
}

/**
 * Applies a one-shot upward velocity cut when the jump button is released early.
 * Only executes when canCut is strictly true (no jetpack, knockback, A5 crane bounce, dash, or air juke).
 */
export function applyVariableJumpCut(p, isJumpHeld, canCut) {
  if (!p) return false;
  const held = !!isJumpHeld;
  const released = !held && !!p.wasJumpHeld;
  const shouldCut = (
    released &&
    !p.onGround &&
    !p.jumpCutApplied &&
    p.vy < MOVEMENT_FEEL_CONFIG.JUMP_CUT_MIN_VY &&
    canCut === true
  );

  if (shouldCut) {
    p.vy *= MOVEMENT_FEEL_CONFIG.JUMP_CUT_MULTIPLIER;
    p.jumpCutApplied = true;
  }

  p.wasJumpHeld = held;
  return shouldCut;
}

/**
 * Tracks recent ground movement direction so thumb reversals through the deadzone stay snappy.
 */
export function tickGroundMoveMemory(p) {
  if (!p) return;
  const vx = p.vx || 0;
  if (Math.abs(vx) > MOVEMENT_FEEL_CONFIG.TURN_GRACE_SPEED) {
    p.lastGroundMoveDir = Math.sign(vx);
    p.turnGraceTimer = MOVEMENT_FEEL_CONFIG.TURN_GRACE_FRAMES;
  } else if (p.turnGraceTimer > 0) {
    p.turnGraceTimer--;
    if (p.turnGraceTimer <= 0) {
      p.turnGraceTimer = 0;
      p.lastGroundMoveDir = 0;
    }
  }
}

/**
 * Boosts ground acceleration on direction reversals (including deadzone grace) and quick starts.
 */
export function getGroundAccelRate(p, inputAxisX, baseAccel, isTouch = false) {
  if (!p) return baseAccel;
  const vx = p.vx || 0;
  const isDirectTurn = (
    vx * inputAxisX < MOVEMENT_FEEL_CONFIG.TURN_OPPOSITE_PRODUCT &&
    Math.abs(vx) > MOVEMENT_FEEL_CONFIG.TURN_MIN_SPEED
  );
  const isGraceTurn = (
    (p.turnGraceTimer || 0) > 0 &&
    (p.lastGroundMoveDir || 0) !== 0 &&
    inputAxisX * p.lastGroundMoveDir < 0
  );

  let rate = baseAccel;
  if (isDirectTurn || isGraceTurn) {
    rate = baseAccel * (isTouch ? MOVEMENT_FEEL_CONFIG.TURN_ACCEL_MULT_TOUCH : MOVEMENT_FEEL_CONFIG.TURN_ACCEL_MULT);
  } else if (
    Math.abs(vx) < MOVEMENT_FEEL_CONFIG.START_MAX_SPEED &&
    Math.abs(inputAxisX) > MOVEMENT_FEEL_CONFIG.START_MIN_INPUT
  ) {
    rate = baseAccel * MOVEMENT_FEEL_CONFIG.START_ACCEL_MULT;
  }

  return Math.min(rate, MOVEMENT_FEEL_CONFIG.GROUND_ACCEL_MAX_RATE);
}

/**
 * Ticks skid dust cooldown and spawns ground dust when braking hard against current velocity.
 */
export function maybeSpawnSkidDust(p, inputAxisX, spawnDustFn) {
  if (!p) return false;
  if (p.skidDustCooldown > 0) {
    p.skidDustCooldown--;
    return false;
  }

  const vx = p.vx || 0;
  const isBrakingHard = (
    p.onGround &&
    !p.isJumping &&
    !p.isProne &&
    Math.abs(vx) > MOVEMENT_FEEL_CONFIG.SKID_DUST_MIN_SPEED &&
    vx * inputAxisX < MOVEMENT_FEEL_CONFIG.TURN_OPPOSITE_PRODUCT
  );

  if (!isBrakingHard) return false;

  if (typeof spawnDustFn === 'function') {
    spawnDustFn();
  }
  p.skidDustCooldown = MOVEMENT_FEEL_CONFIG.SKID_DUST_COOLDOWN;
  return true;
}

/**
 * Records a vertical hitbox height growth delta into visualYOffset (clamped) so visuals ease smoothly.
 */
export function recordHitboxHeightVisualOffset(p, deltaH) {
  if (!p || !Number.isFinite(deltaH) || deltaH === 0) return;
  const clamp = MOVEMENT_FEEL_CONFIG.VISUAL_Y_OFFSET_CLAMP;
  const next = (p.visualYOffset || 0) + deltaH;
  p.visualYOffset = Math.max(-clamp, Math.min(clamp, next));
}

/**
 * Exponentially decays visualYOffset toward zero each simulation tick.
 */
export function decayVisualYOffset(p) {
  if (!p) return;
  const cur = p.visualYOffset || 0;
  if (Math.abs(cur) <= MOVEMENT_FEEL_CONFIG.VISUAL_Y_OFFSET_EPS) {
    p.visualYOffset = 0;
    return;
  }
  const next = cur * MOVEMENT_FEEL_CONFIG.VISUAL_Y_OFFSET_DECAY;
  p.visualYOffset = Math.abs(next) <= MOVEMENT_FEEL_CONFIG.VISUAL_Y_OFFSET_EPS ? 0 : next;
}

/**
 * Shared landing feedback helper for ground and platform touchdowns.
 */
export function applyLandingFeedback(p, impactVy, options = {}) {
  if (!p) return;
  const {
    wasGrounded = false,
    centerX = p.x + (p.w || 24) * 0.5,
    floorY = p.currentGroundY,
    spawnGroundPuffFn = null,
    regenFuel = true,
    allowHardLandingPuff = false
  } = options;

  const vy = Number.isFinite(impactVy) ? impactVy : 0;

  if (!wasGrounded && vy > MOVEMENT_FEEL_CONFIG.LANDING_MIN_IMPACT_VY && !(p.staggerTimer > 0) && !p.isRolling) {
    const intensity = Math.min(1.0, vy / MOVEMENT_FEEL_CONFIG.LANDING_IMPACT_REF_VY);
    p.landingSquatIntensity = intensity;
    p.landingSquatTimer = Math.min(
      MOVEMENT_FEEL_CONFIG.LANDING_SQUAT_MAX_FRAMES,
      Math.max(
        MOVEMENT_FEEL_CONFIG.LANDING_SQUAT_MIN_FRAMES,
        Math.round(intensity * MOVEMENT_FEEL_CONFIG.LANDING_SQUAT_MAX_FRAMES)
      )
    );
    if (allowHardLandingPuff && typeof spawnGroundPuffFn === 'function' && Number.isFinite(floorY)) {
      const isTouch = (typeof window !== 'undefined') && (!!window.isTouchDevice || (window.innerWidth <= 1024 && ('ontouchstart' in window)));
      if (vy > MOVEMENT_FEEL_CONFIG.HARD_LANDING_PUFF_VY) {
        const count = isTouch ? (6 + Math.floor(Math.random() * 4)) : (8 + Math.floor(Math.random() * 5));
        spawnGroundPuffFn(centerX, floorY, { count, spreadDir: 'bilateral', speedScale: 1.25 });
      } else if (vy > MOVEMENT_FEEL_CONFIG.MEDIUM_LANDING_PUFF_VY) {
        const count = 4 + Math.floor(Math.random() * 3);
        spawnGroundPuffFn(centerX, floorY, { count, spreadDir: 'bilateral', speedScale: 0.90 });
      }
    }
  }

  if (p.staggerTimer > 0 && !p.staggerLanded) {
    p.staggerLanded = true;
    p.vx *= 0.70;
    if (typeof spawnGroundPuffFn === 'function' && Number.isFinite(floorY)) {
      spawnGroundPuffFn(centerX, floorY);
    }
  }

  if (!wasGrounded && vy > PLAYER_FEEDBACK_CONFIG.LAND_SQUASH_MIN_VY && !(p.staggerTimer > 0) && !p.isRolling) {
    const squashAmt = Math.min(
      PLAYER_FEEDBACK_CONFIG.LAND_SQUASH_MAX,
      Math.max(PLAYER_FEEDBACK_CONFIG.LAND_SQUASH_MIN, vy / PLAYER_FEEDBACK_CONFIG.LAND_SQUASH_DIVISOR)
    );
    triggerSquash(p, squashAmt);
    if (isLocalHumanEntity(p)) {
      triggerLandingCameraThump(vy, p.vx);
    }
  }

  if (regenFuel && !p.rocketBoots?.dashing && p.jetFuel < p.jetMax) {
    const fuelRegenRate = p.carryingFlagTeam
      ? MOVEMENT_FEEL_CONFIG.LANDING_JET_FUEL_REGEN * 0.75
      : MOVEMENT_FEEL_CONFIG.LANDING_JET_FUEL_REGEN;
    p.jetFuel = Math.min(p.jetMax, p.jetFuel + fuelRegenRate);
  }

  p.jetpackUsedInAir = false;
  p.jumpAgeFrames = 0;
  resetTurboFlightState(p);
}
