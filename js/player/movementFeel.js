// =========================================================================
// PLAYER/MOVEMENTFEEL.JS - RESPONSIVENESS & GAME FEEL HELPERS
// Jump buffer, variable jump height, snappier ground turn-around,
// skid dust, hitbox height visual smoothing and unified landing feedback.
// Standard: ES module, zero emojis, shared state strictly on entity objects.
// =========================================================================

export const MOVEMENT_FEEL_CONFIG = Object.freeze({
  JUMP_BUFFER_FRAMES: 6,
  JUMP_CUT_MULTIPLIER: 0.54,
  JUMP_CUT_MIN_VY: -2.0,
  TURN_ACCEL_MULT: 1.85,
  TURN_OPPOSITE_PRODUCT: -0.5,
  TURN_MIN_SPEED: 1.8,
  SKID_DUST_MIN_SPEED: 3.2,
  SKID_DUST_COOLDOWN: 14,
  VISUAL_Y_OFFSET_CLAMP: 32,
  VISUAL_Y_OFFSET_DECAY: 0.62,
  VISUAL_Y_OFFSET_EPS: 0.25,
  LANDING_MIN_IMPACT_VY: 1.8,
  LANDING_IMPACT_REF_VY: 8.5,
  LANDING_SQUAT_MIN_FRAMES: 2,
  LANDING_SQUAT_MAX_FRAMES: 5,
  LANDING_JET_FUEL_REGEN: 2.5,
  HARD_LANDING_PUFF_VY: 6.0
});

/**
 * Initializes or resets all movement feel fields on a combatant entity.
 */
export function resetMovementFeelState(p) {
  if (!p) return;
  p.jumpBufferTimer = 0;
  p.jumpCutApplied = false;
  p.wasJumpHeld = false;
  p.visualYOffset = 0;
  p.skidDustCooldown = 0;
}

/**
 * Buffers a jump intent for JUMP_BUFFER_FRAMES frames.
 */
export function queueJumpBuffer(p) {
  if (!p) return;
  p.jumpBufferTimer = MOVEMENT_FEEL_CONFIG.JUMP_BUFFER_FRAMES;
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
 * Boosts ground acceleration when reversing direction at speed for snappier turn-arounds.
 */
export function getGroundAccelRate(p, inputAxisX, baseAccel) {
  if (!p) return baseAccel;
  const vx = p.vx || 0;
  if (
    vx * inputAxisX < MOVEMENT_FEEL_CONFIG.TURN_OPPOSITE_PRODUCT &&
    Math.abs(vx) > MOVEMENT_FEEL_CONFIG.TURN_MIN_SPEED
  ) {
    return baseAccel * MOVEMENT_FEEL_CONFIG.TURN_ACCEL_MULT;
  }
  return baseAccel;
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

  if (!wasGrounded && vy > MOVEMENT_FEEL_CONFIG.LANDING_MIN_IMPACT_VY && !(p.staggerTimer > 0)) {
    const intensity = Math.min(1.0, vy / MOVEMENT_FEEL_CONFIG.LANDING_IMPACT_REF_VY);
    p.landingSquatIntensity = intensity;
    p.landingSquatTimer = Math.min(
      MOVEMENT_FEEL_CONFIG.LANDING_SQUAT_MAX_FRAMES,
      Math.max(
        MOVEMENT_FEEL_CONFIG.LANDING_SQUAT_MIN_FRAMES,
        Math.round(intensity * MOVEMENT_FEEL_CONFIG.LANDING_SQUAT_MAX_FRAMES)
      )
    );
    if (allowHardLandingPuff && vy > MOVEMENT_FEEL_CONFIG.HARD_LANDING_PUFF_VY && typeof spawnGroundPuffFn === 'function' && Number.isFinite(floorY)) {
      spawnGroundPuffFn(centerX, floorY);
    }
  }

  if (p.staggerTimer > 0 && !p.staggerLanded) {
    p.staggerLanded = true;
    p.vx *= 0.70;
    if (typeof spawnGroundPuffFn === 'function' && Number.isFinite(floorY)) {
      spawnGroundPuffFn(centerX, floorY);
    }
  }

  if (regenFuel && !p.rocketBoots?.dashing && p.jetFuel < p.jetMax) {
    p.jetFuel = Math.min(p.jetMax, p.jetFuel + MOVEMENT_FEEL_CONFIG.LANDING_JET_FUEL_REGEN);
  }
}
