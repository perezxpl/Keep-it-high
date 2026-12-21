// =========================================================================
// PLAYER/FEEDBACK.JS - SQUASH & STRETCH, RECOIL, HIT FLASH, FLINCH & GAIT BLEND
// Pure ES module, zero export let, zero ctx.filter, single lazy scratch canvas.
// =========================================================================

import { CONFIG } from '../config.js';
import { isLocalHumanEntity, triggerWeaponCameraKick } from '../camera/impulse.js';

export const PLAYER_FEEDBACK_CONFIG = Object.freeze({
  HIT_FLASH_STYLE: 'white_orange', // 'white_orange' | 'hybrid' | 'crimson'
  HIT_FLASH_FRAMES: 6,
  HIT_FLASH_HEADSHOT_FRAMES: 7,
  SQUASH_STIFFNESS: 0.26,
  SQUASH_DAMPING: 0.66,
  SQUASH_MIN: -0.16,
  SQUASH_MAX: 0.20,
  JUMP_STRETCH: -0.13,
  JETPACK_IGNITE_STRETCH: -0.09,
  AIR_JUKE_STRETCH: -0.11,
  LAND_SQUASH_MIN_VY: 2.2,
  LAND_SQUASH_DIVISOR: 10.5,
  LAND_SQUASH_MIN: 0.05,
  LAND_SQUASH_MAX: 0.19,
  RECOIL_BODY_MULT: 0.011,
  RECOIL_HEAD_MULT: 0.018,
  RECOIL_HEAVY_KICKBACK: 4.5,
  RECOIL_MAX_TORSO_VEL: 0.18,
  RECOIL_MAX_HEAD_VEL: 0.26,
  FLINCH_TORSO_IMPULSE: 0.075,
  FLINCH_HEAD_IMPULSE: 0.11,
  FLINCH_MAX_TORSO_VEL: 0.24,
  FLINCH_MAX_HEAD_VEL: 0.34,
  HEAD_KICK_STIFFNESS: 0.30,
  HEAD_KICK_DAMPING: 0.68,
  HEAD_KICK_CLAMP: 0.28,
  GAIT_BLEND_LERP: 0.22
});

const SCRATCH_STATE = {
  canvas: null,
  ctx: null,
  width: 256,
  height: 224,
  anchorX: 128,
  anchorY: 176
};

const _flashOverlayOut = {
  color: '#FFF7E6',
  alpha: 0
};

function clamp(v, minV, maxV) {
  return v < minV ? minV : (v > maxV ? maxV : v);
}

function getScratchBuffer() {
  if (SCRATCH_STATE.canvas && SCRATCH_STATE.ctx) return SCRATCH_STATE;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const c = document.createElement('canvas');
  c.width = SCRATCH_STATE.width;
  c.height = SCRATCH_STATE.height;
  const cCtx = c.getContext ? c.getContext('2d') : null;
  if (!cCtx) return null;
  SCRATCH_STATE.canvas = c;
  SCRATCH_STATE.ctx = cCtx;
  return SCRATCH_STATE;
}

/**
 * Initializes or resets all player visual/kinetic feedback fields on an entity.
 */
export function resetPlayerFeedbackState(p) {
  if (!p) return;
  p.squashOffset = 0;
  p.squashVel = 0;
  p.scaleX = 1;
  p.scaleY = 1;
  p.hitFlash = 0;
  p.hitFlashKind = 'hp';
  p.hitFlashHeadshot = false;
  p.hitFlashJustTriggered = false;
  p.hitFlashMaxFrames = PLAYER_FEEDBACK_CONFIG.HIT_FLASH_FRAMES;
  p.recoilHeadKick = 0;
  p.recoilHeadVel = 0;
  p.gaitWalkToJog = 0;
  p.gaitJogToSprint = 0;
}

/**
 * Applies a squash (>0: wider/shorter) or stretch (<0: narrower/taller) impulse.
 */
export function triggerSquash(p, targetImpulse) {
  if (!p || !Number.isFinite(targetImpulse) || targetImpulse === 0) return;
  const nextOffset = (p.squashOffset || 0) + targetImpulse * 0.65;
  const nextVel = (p.squashVel || 0) + targetImpulse * 0.35;
  p.squashOffset = clamp(nextOffset, PLAYER_FEEDBACK_CONFIG.SQUASH_MIN, PLAYER_FEEDBACK_CONFIG.SQUASH_MAX);
  p.squashVel = clamp(nextVel, PLAYER_FEEDBACK_CONFIG.SQUASH_MIN, PLAYER_FEEDBACK_CONFIG.SQUASH_MAX);
}

/**
 * Transfers weapon kickback and muzzle rise into upper-body tilt, head kick and subtle heavy-weapon squash.
 */
export function applyWeaponBodyRecoil(p, weapon, aimAngle = 0) {
  if (!p || !weapon || p.isDead || (p.staggerTimer || 0) > 0) return;
  const kick = Number(weapon.kickbackDistance) || 0;
  const rise = Number(weapon.muzzleRise) || 0;
  if (kick <= 0 && rise <= 0) return;

  const isCrouch = !!(p.isCrouching || p.isProne);
  const crouchMult = isCrouch ? (Number(weapon.crouchRecoilMult) || 0.45) : 1.0;
  const facing = (p.facing < 0) ? -1 : 1;
  const cosAim = Number.isFinite(aimAngle) ? Math.cos(aimAngle) : facing;
  const recoilDir = Math.abs(cosAim) > 0.15 ? -Math.sign(cosAim) : -facing;

  const force = (kick * 0.72 + rise * 14.0) * crouchMult;
  const torsoImpulse = clamp(
    force * PLAYER_FEEDBACK_CONFIG.RECOIL_BODY_MULT,
    0,
    PLAYER_FEEDBACK_CONFIG.RECOIL_MAX_TORSO_VEL
  );
  const headImpulse = clamp(
    force * PLAYER_FEEDBACK_CONFIG.RECOIL_HEAD_MULT,
    0,
    PLAYER_FEEDBACK_CONFIG.RECOIL_MAX_HEAD_VEL
  );

  p.torsoTiltVel = clamp(
    (p.torsoTiltVel || 0) + recoilDir * torsoImpulse,
    -PLAYER_FEEDBACK_CONFIG.RECOIL_MAX_TORSO_VEL,
    PLAYER_FEEDBACK_CONFIG.RECOIL_MAX_TORSO_VEL
  );
  p.recoilHeadVel = clamp(
    (p.recoilHeadVel || 0) - headImpulse,
    -PLAYER_FEEDBACK_CONFIG.RECOIL_MAX_HEAD_VEL,
    PLAYER_FEEDBACK_CONFIG.RECOIL_MAX_HEAD_VEL
  );

  if (kick >= PLAYER_FEEDBACK_CONFIG.RECOIL_HEAVY_KICKBACK) {
    const heavyRatio = clamp((kick - PLAYER_FEEDBACK_CONFIG.RECOIL_HEAVY_KICKBACK) / 4.0, 0, 1);
    const squashAmt = (0.05 + heavyRatio * 0.04) * (isCrouch ? 0.65 : 1.0);
    triggerSquash(p, squashAmt);
  }

  if (isLocalHumanEntity(p)) {
    triggerWeaponCameraKick(weapon, aimAngle, isCrouch);
  }
}

/**
 * Triggers hit flash, torso flinch, head snap and light compression on a living target.
 */
export function applyHitReaction(target, opts = {}) {
  if (!target || target.isDead || (target.hp !== undefined && target.hp <= 0)) return;
  const {
    damage = 10,
    dirX = 0,
    isArmorHit = false,
    isHeadshot = false
  } = opts;

  target.hitFlash = 1.0;
  target.hitFlashJustTriggered = true;
  target.hitFlashHeadshot = !!isHeadshot;
  target.hitFlashMaxFrames = isHeadshot
    ? PLAYER_FEEDBACK_CONFIG.HIT_FLASH_HEADSHOT_FRAMES
    : PLAYER_FEEDBACK_CONFIG.HIT_FLASH_FRAMES;
  target.hitFlashKind = isArmorHit ? 'armor' : 'hp';

  const dmgScale = clamp(0.65 + (Number(damage) || 0) / 55, 0.65, 1.85);
  const pushDir = (Math.abs(dirX) > 0.01) ? Math.sign(dirX) : -(target.facing || 1);
  const headMult = isHeadshot ? 1.65 : 1.0;

  target.torsoTiltVel = clamp(
    (target.torsoTiltVel || 0) + pushDir * PLAYER_FEEDBACK_CONFIG.FLINCH_TORSO_IMPULSE * dmgScale * (isHeadshot ? 1.25 : 1.0),
    -PLAYER_FEEDBACK_CONFIG.FLINCH_MAX_TORSO_VEL,
    PLAYER_FEEDBACK_CONFIG.FLINCH_MAX_TORSO_VEL
  );
  target.recoilHeadVel = clamp(
    (target.recoilHeadVel || 0) - PLAYER_FEEDBACK_CONFIG.FLINCH_HEAD_IMPULSE * dmgScale * headMult,
    -PLAYER_FEEDBACK_CONFIG.FLINCH_MAX_HEAD_VEL,
    PLAYER_FEEDBACK_CONFIG.FLINCH_MAX_HEAD_VEL
  );

  triggerSquash(target, clamp(0.045 * dmgScale * (isHeadshot ? 1.2 : 1.0), 0.03, 0.11));
}

/**
 * Updates squash-stretch spring, head recoil spring, hit flash decay and gait blend weights.
 */
export function updatePlayerFeedback(p) {
  if (!p) return;

  // 1. Squash & stretch spring
  const sqOff = p.squashOffset || 0;
  const sqVel = p.squashVel || 0;
  if (Math.abs(sqOff) < 0.002 && Math.abs(sqVel) < 0.002) {
    p.squashOffset = 0;
    p.squashVel = 0;
    p.scaleX = 1;
    p.scaleY = 1;
  } else {
    const force = -sqOff * PLAYER_FEEDBACK_CONFIG.SQUASH_STIFFNESS;
    const nextVel = (sqVel + force) * PLAYER_FEEDBACK_CONFIG.SQUASH_DAMPING;
    const nextOff = clamp(sqOff + nextVel, PLAYER_FEEDBACK_CONFIG.SQUASH_MIN, PLAYER_FEEDBACK_CONFIG.SQUASH_MAX);
    p.squashVel = nextVel;
    p.squashOffset = nextOff;
    p.scaleX = 1 + nextOff;
    p.scaleY = 1 - nextOff;
  }

  // 2. Head kick spring
  const hk = p.recoilHeadKick || 0;
  const hv = p.recoilHeadVel || 0;
  if (Math.abs(hk) < 0.002 && Math.abs(hv) < 0.002) {
    p.recoilHeadKick = 0;
    p.recoilHeadVel = 0;
  } else {
    const hForce = -hk * PLAYER_FEEDBACK_CONFIG.HEAD_KICK_STIFFNESS;
    const nextHv = (hv + hForce) * PLAYER_FEEDBACK_CONFIG.HEAD_KICK_DAMPING;
    p.recoilHeadVel = nextHv;
    p.recoilHeadKick = clamp(hk + nextHv, -PLAYER_FEEDBACK_CONFIG.HEAD_KICK_CLAMP, PLAYER_FEEDBACK_CONFIG.HEAD_KICK_CLAMP);
  }

  // 3. Hit flash fade (preserve full 1.0 intensity on the trigger frame before first draw)
  if ((p.hitFlash || 0) > 0) {
    if (p.hitFlashJustTriggered) {
      p.hitFlashJustTriggered = false;
    } else {
      const frames = Math.max(1, p.hitFlashMaxFrames || PLAYER_FEEDBACK_CONFIG.HIT_FLASH_FRAMES);
      p.hitFlash = Math.max(0, p.hitFlash - (1 / frames));
    }
  } else {
    p.hitFlash = 0;
    p.hitFlashJustTriggered = false;
  }

  // 4. Continuous gait blend weights (does not alter gaitMode)
  const walkMax = p.currentClass?.stats?.walkMax || CONFIG.WALK_MAX || 2.1;
  const jogMax = p.currentClass?.stats?.jogMax || CONFIG.JOG_MAX || 4.0;
  const speed = Math.abs(p.vx || 0);
  const activeRun = !p.isCrouching && !p.isProne && !p.isJumping && speed >= 0.1;
  const targetW2J = activeRun ? clamp((speed - (walkMax - 0.35)) / 0.85, 0, 1) : 0;
  const targetJ2S = activeRun ? clamp((speed - (jogMax - 0.45)) / 1.15, 0, 1) : 0;
  const blendRate = PLAYER_FEEDBACK_CONFIG.GAIT_BLEND_LERP;
  p.gaitWalkToJog = (p.gaitWalkToJog || 0) + (targetW2J - (p.gaitWalkToJog || 0)) * blendRate;
  p.gaitJogToSprint = (p.gaitJogToSprint || 0) + (targetJ2S - (p.gaitJogToSprint || 0)) * blendRate;
  if (p.gaitWalkToJog < 0.005) p.gaitWalkToJog = 0;
  if (p.gaitJogToSprint < 0.005) p.gaitJogToSprint = 0;
}

/**
 * Returns tint color and alpha for the current hitFlash frame using a shared static buffer.
 */
export function getHitFlashOverlayStyle(p) {
  const f = p ? (p.hitFlash || 0) : 0;
  if (f <= 0.01) return null;

  const style = PLAYER_FEEDBACK_CONFIG.HIT_FLASH_STYLE;
  const isArmor = (p.hitFlashKind === 'armor');
  const isHeadshot = !!p.hitFlashHeadshot || (p.hitFlashMaxFrames >= PLAYER_FEEDBACK_CONFIG.HIT_FLASH_HEADSHOT_FRAMES);
  const maxFrames = Math.max(1, p.hitFlashMaxFrames || PLAYER_FEEDBACK_CONFIG.HIT_FLASH_FRAMES);
  const elapsedFrames = (1 - f) * maxFrames;

  if (style === 'white_orange') {
    const whiteThreshold = isHeadshot ? 0.57 : 0.65;
    if (f > whiteThreshold) {
      _flashOverlayOut.color = '#FFFFFF';
      _flashOverlayOut.alpha = isHeadshot ? 0.96 : 0.92;
    } else {
      _flashOverlayOut.color = '#FF8A00';
      _flashOverlayOut.alpha = Math.max(0, (f / whiteThreshold) * 0.82);
    }
    return _flashOverlayOut;
  }

  if (isArmor) {
    if (elapsedFrames < 2.0) {
      _flashOverlayOut.color = '#FFF7E6';
      _flashOverlayOut.alpha = 0.78 * Math.min(1, f * 1.15);
    } else {
      _flashOverlayOut.color = '#FF8A00';
      _flashOverlayOut.alpha = 0.55 * f;
    }
    return _flashOverlayOut;
  }

  // 'hp' in 'hybrid' or 'crimson'
  if (elapsedFrames < 1.0) {
    _flashOverlayOut.color = '#FF5A4E';
    _flashOverlayOut.alpha = 0.58;
  } else {
    _flashOverlayOut.color = '#B81D24';
    _flashOverlayOut.alpha = 0.48 * f;
  }
  return _flashOverlayOut;
}

/**
 * Renders a crisp silhouette hit-flash overlay onto ctx using a single lazily-allocated scratch canvas.
 * Zero ctx.filter, zero per-frame canvas allocations, exact subpixel alignment with active ctx transform.
 */
export function drawHitFlashSilhouette(ctx, p, centerX, floorY, drawBodyLayersFn) {
  const flash = getHitFlashOverlayStyle(p);
  if (!flash || typeof drawBodyLayersFn !== 'function') return;

  const scratch = getScratchBuffer();
  if (!scratch) return;

  const { canvas, ctx: sCtx, width, height, anchorX, anchorY } = scratch;
  sCtx.save();
  try {
    sCtx.globalCompositeOperation = 'source-over';
    sCtx.globalAlpha = 1;
    sCtx.clearRect(0, 0, width, height);

    sCtx.save();
    sCtx.translate(anchorX - centerX, anchorY - floorY);
    drawBodyLayersFn(sCtx);
    sCtx.restore();

    sCtx.globalCompositeOperation = 'source-atop';
    sCtx.globalAlpha = 1;
    sCtx.fillStyle = flash.color;
    sCtx.fillRect(0, 0, width, height);
  } finally {
    sCtx.restore();
  }

  ctx.save();
  ctx.globalAlpha *= flash.alpha;
  ctx.drawImage(canvas, centerX - anchorX, floorY - anchorY);
  ctx.restore();
}
