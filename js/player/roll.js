// =========================================================================
// PLAYER/ROLL.JS - PRZEWROT PO ZIEMI (GROUND ROLL)
// Mechanika uniku bez i-frames: niski hitbox (30 px), zryw predkosci,
// wlasny cooldown niezalezny od paliwa jetpacka i bezpieczne wyjscie pod sufitem.
// Zero emojis, ES Module, zero export let.
// =========================================================================

import { spawnGroundPuff } from '../world.js';
import { triggerSquash } from './feedback.js';
import { cancelReload } from '../weapons/transform.js';

export const ROLL_CONFIG = Object.freeze({
  DURATION_FRAMES: 22,   // ~0.37 s przy 60 FPS
  COOLDOWN_FRAMES: 60,   // ~1.00 s niezaleznie od paliwa jetpacka
  ROLL_HEIGHT: 30,       // Obnizony hitbox (brak i-frames - trafialny ponizej 30 px + zapas)
  INITIAL_SPEED: 9.8,    // ~1.48x bazowego SPRINT_MAX (6.6)
  BURST_RATIO: 0.65,     // Pierwsze 65% czasu to mocny zryw, potem plynne wygaszanie
  EXIT_SPEED_RATIO: 0.34,
  EXIT_SQUASH: 0.11,
  PIVOT_OFFSET_Y: 19,    // Srodek zwinietego tulowia nad stopami dla obrotu 360 deg
  DIR_DEADZONE: 0.15,
  MID_PUFF_FRAME: 11
});

function easeInOutQuad(t) {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? (2 * c * c) : (1 - Math.pow(-2 * c + 2, 2) / 2);
}

/**
 * Inicjalizuje lub zeruje stan przewrotu na encji postaci.
 * @param {Object} p
 */
export function resetPlayerRollState(p) {
  if (!p) return;
  if (p.isRolling && p.rollPrevHeight > 0) {
    const floorY = (typeof p.y === 'number' ? p.y : 0) + (p.h || ROLL_CONFIG.ROLL_HEIGHT);
    p.h = p.rollPrevHeight;
    p.height = p.rollPrevHeight;
    p.hitboxHeight = p.rollPrevHeight;
    p.y = floorY - p.rollPrevHeight;
    if (typeof p.lastColH === 'number') {
      p.lastColH = p.rollPrevHeight;
    }
  }
  p.isRolling = false;
  p.rollTimer = 0;
  p.rollDuration = ROLL_CONFIG.DURATION_FRAMES;
  p.rollCooldown = 0;
  p.rollDir = p.facing >= 0 ? 1 : -1;
  p.rollProgress = 0;
  p.rollPrevHeight = 0;
  p._rollMidPuffDone = false;
}

/**
 * Czy postac moze aktualnie rozpoczac przewrot po ziemi.
 * @param {Object} p
 * @returns {boolean}
 */
export function canStartRoll(p) {
  if (!p || p.isDead || p.isAcidDying || p.isZombie) return false;
  const isGrounded = (p.onGround !== undefined)
    ? (Boolean(p.onGround) && !p.isJumping)
    : !p.isJumping;
  if (!isGrounded) return false;
  if (p.isRolling) return false;
  if ((p.rollCooldown || 0) > 0) return false;
  if ((p.staggerTimer || 0) > 0 || (p.staggerRecoveryTimer || 0) > 0) return false;
  if (p.kickMode === 'SPARTAN' && p.kickState && p.kickState !== 'IDLE') return false;
  if (p.isGroundSlamming) return false;
  if (p.rocketBoots && p.rocketBoots.dashing) return false;
  return true;
}

/**
 * Rozpoczyna przewrot po ziemi z zachowaniem pozycji stop (floorY bez drgniec).
 * @param {Object} p
 * @param {number} [preferredDir=0] - Kierunek ruchu z lewego drazka / A-D
 * @param {Object} [opts]
 * @returns {boolean}
 */
export function startPlayerRoll(p, preferredDir = 0, opts = {}) {
  if (!canStartRoll(p)) return false;

  const dirInput = Number.isFinite(preferredDir) ? preferredDir : 0;
  const rollDir = Math.abs(dirInput) > ROLL_CONFIG.DIR_DEADZONE
    ? Math.sign(dirInput)
    : ((p.facing && p.facing < 0) ? -1 : 1);

  const oldHeight = (typeof p.h === 'number' && p.h > 0) ? p.h : 70;
  const floorY = (p.onGround && typeof p.currentGroundY === 'number')
    ? p.currentGroundY
    : (p.y + oldHeight);
  const rollH = Math.min(oldHeight, ROLL_CONFIG.ROLL_HEIGHT);

  // Bezpieczne przerwanie aktywnego przeladowania broni przed przewrotem
  if (typeof opts.cancelReloadFn === 'function') {
    opts.cancelReloadFn(p, p.currentWeapon);
  } else if (typeof cancelReload === 'function') {
    cancelReload(p, p.currentWeapon);
  }

  // Wyjscie z pozycji kucania / lezenia do czystego stanu przewrotu
  p.isProne = false;
  p.isCrouching = false;
  p.crouchToggled = false;
  p.enteredProneViaStickDown = false;
  p.crouchHoldTimer = 0;
  p._crouchStartTime = 0;
  p.isCharging = false;
  p.isShooting = false;
  p.isJumpCharging = false;
  p.jumpChargePower = 0;
  p.sprintDuration = 0;

  p.rollPrevHeight = oldHeight;
  p.isRolling = true;
  p.rollDuration = ROLL_CONFIG.DURATION_FRAMES;
  p.rollTimer = ROLL_CONFIG.DURATION_FRAMES;
  p.rollCooldown = ROLL_CONFIG.COOLDOWN_FRAMES;
  p.rollDir = rollDir;
  p.rollProgress = 0;
  p._rollMidPuffDone = false;

  p.h = rollH;
  p.height = rollH;
  p.hitboxHeight = rollH;
  p.y = floorY - rollH;
  // Synchronizacja lastColH zapobiega podwojnemu przesunieciu w playerPhysics.js
  p.lastColH = rollH;

  p.facing = rollDir;
  p.vx = rollDir * ROLL_CONFIG.INITIAL_SPEED;
  p.airVx = p.vx;
  p.state = 'ROLL';
  p.gaitMode = 'ROLL';

  triggerSquash(p, ROLL_CONFIG.EXIT_SQUASH);

  const puffFn = opts.spawnGroundPuffFn || spawnGroundPuff;
  if (typeof puffFn === 'function') {
    puffFn(p.x + (p.w || 24) * 0.5, floorY, {
      count: 6,
      dirX: -rollDir,
      spreadDir: 'roll',
      speedScale: 1.2
    });
  }
  return true;
}

function finishPlayerRoll(p, canStandUpFn, opts = {}) {
  const standH = (typeof p.rollPrevHeight === 'number' && p.rollPrevHeight > 0) ? p.rollPrevHeight : (p.h || 70);
  const currentH = (typeof p.h === 'number' && p.h > 0) ? p.h : ROLL_CONFIG.ROLL_HEIGHT;
  const floorY = (p.onGround && typeof p.currentGroundY === 'number')
    ? p.currentGroundY
    : (p.y + currentH);

  const blockedByCeiling = typeof canStandUpFn === 'function' ? !canStandUpFn(p, standH) : false;

  // Przywrocenie bazowego p.h z zachowaniem pozycji stop (dla isCrouching hitboxHeight = 45)
  p.h = standH;
  p.height = standH;
  p.y = floorY - standH;
  p.lastColH = standH;

  p.isRolling = false;
  p.rollTimer = 0;
  p.rollProgress = 0;
  p.rollPrevHeight = 0;
  p._rollMidPuffDone = false;

  if (blockedByCeiling) {
    // Bezpieczne przejscie w kucanie pod niska platforma / sufitem
    p.isCrouching = true;
    p.isProne = false;
    p.crouchToggled = true;
    p.state = 'CROUCH';
    p.gaitMode = Math.abs(p.vx || 0) > 0.1 ? 'CROUCH_WALK' : 'CROUCH';
    p.hitboxHeight = 45;
  } else {
    p.isCrouching = false;
    p.isProne = false;
    p.crouchToggled = false;
    p.state = p.onGround ? 'STAND' : 'JUMP';
    p.hitboxHeight = standH;
    triggerSquash(p, ROLL_CONFIG.EXIT_SQUASH);
  }

  const puffFn = opts.spawnGroundPuffFn || spawnGroundPuff;
  if (p.onGround && typeof puffFn === 'function') {
    puffFn(p.x + (p.w || 24) * 0.5, floorY, {
      count: 4,
      dirX: p.rollDir || 1,
      spreadDir: 'roll',
      speedScale: 0.9
    });
  }
}

/**
 * Aktualizuje timer, profil predkosci i cooldown przewrotu w kazdej klatce.
 * @param {Object} p
 * @param {Function} [canStandUpFn] - Zwraca true, gdy nad glowa jest miejsce na wstanie
 * @param {Object} [opts]
 */
export function updatePlayerRoll(p, canStandUpFn, opts = {}) {
  if (!p) return;

  if ((p.rollCooldown || 0) > 0) {
    p.rollCooldown = Math.max(0, (p.rollCooldown || 0) - 1);
  }

  if (!p.isRolling) return;

  if (p.isDead || p.isAcidDying || (p.staggerTimer || 0) > 0) {
    resetPlayerRollState(p);
    return;
  }

  const dur = Math.max(1, p.rollDuration || ROLL_CONFIG.DURATION_FRAMES);
  p.rollTimer = Math.max(0, (p.rollTimer || 0) - 1);
  const progress = Math.max(0, Math.min(1, 1 - (p.rollTimer / dur)));
  p.rollProgress = progress;

  // Profil predkosci: mocny zryw przez pierwsze 65%, plynne wyhamowanie w koncowce
  const elapsedFrames = dur - p.rollTimer;
  const hitWallStop = (elapsedFrames > 3) && Math.abs(p.vx || 0) < 0.25;
  if (!hitWallStop) {
    let speedFactor = 1.0;
    if (progress > ROLL_CONFIG.BURST_RATIO) {
      const decelT = (progress - ROLL_CONFIG.BURST_RATIO) / (1 - ROLL_CONFIG.BURST_RATIO);
      speedFactor = 1.0 - decelT * (1.0 - ROLL_CONFIG.EXIT_SPEED_RATIO);
    }
    const targetSpeed = (p.rollDir || 1) * ROLL_CONFIG.INITIAL_SPEED * speedFactor;
    p.vx = targetSpeed;
    p.airVx = targetSpeed;
  }

  p.facing = p.rollDir || p.facing || 1;
  p.state = 'ROLL';
  p.gaitMode = 'ROLL';
  p.hitboxHeight = p.h || ROLL_CONFIG.ROLL_HEIGHT;

  // Drobny oblok kurzu w polowie przewrotu, jesli postac nadal dotyka ziemi
  if (!p._rollMidPuffDone && p.onGround && elapsedFrames >= ROLL_CONFIG.MID_PUFF_FRAME) {
    p._rollMidPuffDone = true;
    const puffFn = opts.spawnGroundPuffFn || spawnGroundPuff;
    if (typeof puffFn === 'function') {
      const floorY = (typeof p.currentGroundY === 'number') ? p.currentGroundY : (p.y + (p.h || ROLL_CONFIG.ROLL_HEIGHT));
      puffFn(p.x + (p.w || 24) * 0.5, floorY, {
        count: 3,
        dirX: -(p.rollDir || 1),
        spreadDir: 'roll',
        speedScale: 0.75
      });
    }
  }

  if (p.rollTimer <= 0) {
    finishPlayerRoll(p, canStandUpFn, opts);
  }
}

const _rollPoseOut = {
  angle: 0,
  tuckFactor: 0,
  pivotOffsetY: ROLL_CONFIG.PIVOT_OFFSET_Y
};

/**
 * Zwraca parametry obrotu 360 deg i zwinięcia kończyn dla renderera (zero alokacji per-frame).
 * @param {Object} p
 */
export function getRollPoseTransform(p) {
  if (!p || !p.isRolling) {
    _rollPoseOut.angle = 0;
    _rollPoseOut.tuckFactor = 0;
    _rollPoseOut.pivotOffsetY = ROLL_CONFIG.PIVOT_OFFSET_Y;
    return _rollPoseOut;
  }
  const prog = Math.max(0, Math.min(1, p.rollProgress || 0));
  const dir = (p.rollDir && p.rollDir < 0) ? -1 : 1;
  _rollPoseOut.angle = dir * easeInOutQuad(prog) * Math.PI * 2;
  _rollPoseOut.tuckFactor = Math.sin(prog * Math.PI);
  _rollPoseOut.pivotOffsetY = ROLL_CONFIG.PIVOT_OFFSET_Y;
  return _rollPoseOut;
}
