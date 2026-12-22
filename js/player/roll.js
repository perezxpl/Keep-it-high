// =========================================================================
// PLAYER/ROLL.JS - 2-ETAPOWY PRZEWROT (DIVE -> ROLL / SALTO W POWIETRZU) + IK
// Etap 1 ('DIVE'): krotki, sprezysty szczupak w locie (oplywowy bez skorpiona);
//   kontakt z ziemia lub limit AUTO_AIR_ROLL_FRAMES = 18 -> plynne wejscie C0/C1 w 'ROLL'.
// Etap 2 ('ROLL'): pelny obrot -> 360 deg i zwinięcie w kulkę (na ziemi lub jako salto).
// Zero emojis, ES Module, zero export let, zero alokacji per-frame.
// =========================================================================

import { spawnGroundPuff } from '../world.js';
import { triggerSquash } from './feedback.js';
import { cancelReload } from '../weapons/transform.js';
import { isCeilingBlockingStand } from './state.js';

export const ROLL_CONFIG = Object.freeze({
  DURATION_FRAMES: 34,        // Orientacyjna dlugosc calego przewrotu (~12 kl. DIVE + 22 kl. ROLL)
  GROUND_ROLL_FRAMES: 22,     // Staly czas obrotu 360 deg w etapie 'ROLL' (~0.37 s)
  DIVE_POSE_FRAMES: 10,       // Liczba klatek na osiagniecie pelnej pozy szczupaka
  AUTO_AIR_ROLL_FRAMES: 18,   // Po 18 kl. bez ziemi plynne przejscie DIVE -> ROLL (salto)
  MAX_DIVE_AIR_FRAMES: 18,    // Alias wstecznej kompatybilnosci dla AUTO_AIR_ROLL_FRAMES
  COOLDOWN_FRAMES: 60,        // ~1.00 s niezaleznie od paliwa jetpacka
  ROLL_HEIGHT: 30,            // Obnizony hitbox (brak i-frames - trafialny ponizej 30 px + zapas)
  INITIAL_SPEED: 8.6,         // Predkosc pozioma w etapie 'DIVE'
  ROLL_START_SPEED: 7.4,      // Predkosc pozioma na wejsciu w etap 'ROLL'
  ROLL_END_SPEED: 1.4,        // Lagodne wygaszenie na ziemi (ratio ~0.16, dystans ~207 px)
  AIR_ROLL_END_SPEED: 4.8,    // Podtrzymanie naturalnej paraboli podczas salta w powietrzu
  EXIT_SPEED_RATIO: 0.16,     // Docelowy stosunek predkosci wyjsciowej na ziemi do INITIAL_SPEED
  DIVE_HOP_VY: -4.1,          // Sprezyste wybicie w przod (z EXTRA_GRAVITY = 0.28 -> szczyt ~12.7 px, ~12 kl.)
  DIVE_EXTRA_GRAVITY: 0.28,   // Efektywna grawitacja ~0.66 zamiast 0.38 wylacznie w etapie 'DIVE'
  EXIT_SQUASH: 0.11,
  PIVOT_OFFSET_Y: 16,         // Srodek zwartej kulki nad linia podloza (floorY)
  DIR_DEADZONE: 0.15,
  TUCK_WEAPON_ANGLE: -0.92    // Skosny kat broni wzdluz zwinietego torsu
});

const DEG_TO_RAD = Math.PI / 180;

function clamp01(v) {
  return v <= 0 ? 0 : (v >= 1 ? 1 : v);
}

function lerpNum(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep01(t) {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

function segProgress(t, t0, t1) {
  return clamp01((t - t0) / Math.max(0.0001, t1 - t0));
}

function getRollGroundSlope(p) {
  if (!p) return 0;
  let slope = 0;
  if (Number.isFinite(p.groundSlope)) {
    slope = p.groundSlope;
  } else if (Number.isFinite(p.groundSlopeAngle)) {
    slope = Math.tan(p.groundSlopeAngle);
  }
  return Math.max(-0.72, Math.min(0.72, slope));
}

function clearRollEntryPose(p) {
  p._rollHasEntryPose = false;
  p._rollEntryAngle = 0;
  p._rollEntryHipDrop = 0;
  p._rollEntryHipBack = 0;
  p._rollEntryLegTuck = 0;
  p._rollEntryTorsoCurl = 0;
  p._rollEntryHeadPitch = 0;
  p._rollEntryHeadOffsetY = 0;
  p._rollEntryWeaponTuck = 0;
  p._rollEntryPivotOffsetY = 18.0;
  p._rollEntryFrontFootX = 0;
  p._rollEntryFrontFootY = 44;
  p._rollEntryBackFootX = 0;
  p._rollEntryBackFootY = 46;
}

function suppressJetpackDuringRoll(p) {
  p.isJetpacking = false;
  p.jetpackPower = 0;
  p.turboFlightHold = false;
  if (p.raptorFlight) {
    p.raptorFlight.wasJetpacking = false;
    p.raptorFlight.ignitionTimer = 0;
    p.raptorFlight.jukeTimer = 0;
    p.raptorFlight.jukeSpeed = 0;
    p.raptorFlight.isBraking = false;
    p.raptorFlight.horizControlledThisFrame = false;
  }
}

function captureRollEntryPose(p, rollDir) {
  const entryPose = getRollPoseTransform(p);
  p._rollHasEntryPose = true;
  p._rollEntryAngle = Math.abs(entryPose.angleDeg);
  p._rollEntryHipDrop = entryPose.hipDropY;
  p._rollEntryHipBack = entryPose.hipBackOffsetX * rollDir;
  p._rollEntryLegTuck = entryPose.legTuck;
  p._rollEntryTorsoCurl = entryPose.torsoCurl;
  p._rollEntryHeadPitch = entryPose.headTuckPitch;
  p._rollEntryHeadOffsetY = entryPose.headOffsetY;
  p._rollEntryWeaponTuck = entryPose.weaponTuck;
  p._rollEntryPivotOffsetY = entryPose.pivotOffsetY;
  p._rollEntryFrontFootX = entryPose.frontFootOffsetX * rollDir;
  p._rollEntryFrontFootY = entryPose.frontFootOffsetY;
  p._rollEntryBackFootX = entryPose.backFootOffsetX * rollDir;
  p._rollEntryBackFootY = entryPose.backFootOffsetY;
}

function emitShoulderContactPuff(p, rollDir, puffFn) {
  if (p._rollContactPuffDone) return;
  p._rollContactPuffDone = true;
  p._rollShoulderPuffDone = true;
  if (typeof puffFn === 'function') {
    const floorY = (typeof p.currentGroundY === 'number') ? p.currentGroundY : (p.y + (p.h || ROLL_CONFIG.ROLL_HEIGHT));
    puffFn(p.x + (p.w || 24) * 0.5, floorY, {
      count: 8,
      dirX: -rollDir,
      spreadDir: 'roll',
      speedScale: 1.35
    });
  }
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
  p.rollStage = 'NONE';
  p.rollStageFrames = 0;
  p.rollGroundDuration = ROLL_CONFIG.GROUND_ROLL_FRAMES;
  p.rollTimer = 0;
  p.rollDuration = ROLL_CONFIG.DURATION_FRAMES;
  p.rollCooldown = 0;
  p.rollDir = p.facing >= 0 ? 1 : -1;
  p.rollProgress = 0;
  p.rollPrevHeight = 0;
  p._rollMidPuffDone = false;
  p._rollShoulderPuffDone = false;
  p._rollContactPuffDone = false;
  p._rollDiveAirborne = false;
  p._rollStartedOnGround = false;
  p._rollStartedAirRoll = false;
  p._rollDiveExtraGravity = ROLL_CONFIG.DIVE_EXTRA_GRAVITY;
  p._rollDiveInitVy = ROLL_CONFIG.DIVE_HOP_VY;
  p._rollDiveApexReached = false;
  p._rollDiveDescendFrames = 0;
  clearRollEntryPose(p);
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
 * Rozpoczyna 2-etapowy przewrot: na otwartym terenie 'DIVE' -> 'ROLL',
 * pod niskim sufitem od razu 'ROLL' bez wybicia w gore.
 * @param {Object} p
 * @param {number} [preferredDir=0]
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

  const ceilingBlocked = (typeof opts.isCeilingBlocked === 'boolean')
    ? opts.isCeilingBlocked
    : (typeof opts.canDiveHopFn === 'function'
      ? !opts.canDiveHopFn(p)
      : (typeof isCeilingBlockingStand === 'function' ? isCeilingBlockingStand(p, floorY) : false));

  if (typeof opts.cancelReloadFn === 'function') {
    opts.cancelReloadFn(p, p.currentWeapon);
  } else if (typeof cancelReload === 'function') {
    cancelReload(p, p.currentWeapon);
  }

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
  suppressJetpackDuringRoll(p);

  p.rollPrevHeight = oldHeight;
  p.isRolling = true;
  p.rollStageFrames = 0;
  p.rollGroundDuration = ROLL_CONFIG.GROUND_ROLL_FRAMES;
  p.rollDuration = ROLL_CONFIG.DURATION_FRAMES;
  p.rollTimer = ROLL_CONFIG.DURATION_FRAMES;
  p.rollCooldown = ROLL_CONFIG.COOLDOWN_FRAMES;
  p.rollDir = rollDir;
  p.rollProgress = 0;
  p._rollMidPuffDone = false;
  p._rollShoulderPuffDone = false;
  p._rollContactPuffDone = false;
  p._rollStartedAirRoll = false;
  p._rollDiveApexReached = false;
  p._rollDiveDescendFrames = 0;
  clearRollEntryPose(p);

  p.h = rollH;
  p.height = rollH;
  p.hitboxHeight = rollH;
  p.y = floorY - rollH;
  p.lastColH = rollH;

  p.facing = rollDir;
  p.facingDir = rollDir;
  p.yaw = rollDir < 0 ? Math.PI : 0;

  if (!ceilingBlocked) {
    // Etap 1: sprezysty szczupak w locie z adaptacja do nachylenia zbocza
    const localSlope = getRollGroundSlope(p) * rollDir; // > 0 z gorki, < 0 pod gore
    let diveHopVy = ROLL_CONFIG.DIVE_HOP_VY;
    let diveExtraGravity = ROLL_CONFIG.DIVE_EXTRA_GRAVITY;
    if (localSlope > 0.04) {
      const downhill = Math.min(0.65, localSlope - 0.04);
      const hopScale = Math.max(0.32, 1.0 - downhill * 1.32);
      diveHopVy = ROLL_CONFIG.DIVE_HOP_VY * hopScale;
      diveExtraGravity = ROLL_CONFIG.DIVE_EXTRA_GRAVITY + downhill * 0.36;
    } else if (localSlope < -0.04) {
      const uphill = Math.min(0.65, -localSlope - 0.04);
      diveHopVy = ROLL_CONFIG.DIVE_HOP_VY - uphill * 0.90;
      diveExtraGravity = Math.max(0.18, ROLL_CONFIG.DIVE_EXTRA_GRAVITY - uphill * 0.14);
    }

    p.rollStage = 'DIVE';
    p._rollStartedOnGround = false;
    p._rollDiveInitVy = diveHopVy;
    p._rollDiveExtraGravity = diveExtraGravity;
    p.vx = rollDir * ROLL_CONFIG.INITIAL_SPEED;
    p.airVx = p.vx;
    p.y -= 2; // Mikro-oderwanie chroni przed natychmiastowym przyklejeniem do zbocza
    p.vy = diveHopVy;
    p.onGround = false;
    p._rollDiveAirborne = true;
  } else {
    // Pod niskim sufitem: od razu etap 'ROLL' bez wybicia w gore
    p.rollStage = 'ROLL';
    p._rollStartedOnGround = true;
    p._rollContactPuffDone = true;
    p._rollShoulderPuffDone = true;
    p._rollDiveInitVy = 0;
    p._rollDiveExtraGravity = ROLL_CONFIG.DIVE_EXTRA_GRAVITY;
    p.rollProgress = 0.28;
    p.vx = rollDir * ROLL_CONFIG.ROLL_START_SPEED;
    p.airVx = p.vx;
    p.vy = 0;
    p._rollDiveAirborne = false;
  }
  p.state = 'ROLL';
  p.gaitMode = 'ROLL';

  triggerSquash(p, ROLL_CONFIG.EXIT_SQUASH * 0.75);

  const puffFn = opts.spawnGroundPuffFn || spawnGroundPuff;
  if (typeof puffFn === 'function') {
    puffFn(p.x + (p.w || 24) * 0.5, floorY, {
      count: 5,
      dirX: -rollDir,
      spreadDir: 'roll',
      speedScale: 1.15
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

  const blockedByCeiling = (p.onGround && typeof canStandUpFn === 'function') ? !canStandUpFn(p, standH) : false;

  p.h = standH;
  p.height = standH;
  p.y = floorY - standH;
  p.lastColH = standH;

  p.isRolling = false;
  p.rollStage = 'NONE';
  p.rollStageFrames = 0;
  p.rollTimer = 0;
  p.rollProgress = 0;
  p.rollPrevHeight = 0;
  p._rollMidPuffDone = false;
  p._rollShoulderPuffDone = false;
  p._rollContactPuffDone = false;
  p._rollDiveAirborne = false;
  p._rollStartedOnGround = false;
  p._rollStartedAirRoll = false;
  p._rollDiveExtraGravity = ROLL_CONFIG.DIVE_EXTRA_GRAVITY;
  p._rollDiveInitVy = ROLL_CONFIG.DIVE_HOP_VY;
  p._rollDiveApexReached = false;
  p._rollDiveDescendFrames = 0;
  clearRollEntryPose(p);

  if (blockedByCeiling) {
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
    if (p.onGround) {
      triggerSquash(p, ROLL_CONFIG.EXIT_SQUASH);
    }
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
 * Aktualizuje 2-etapowy przewrot:
 * - 'DIVE': sprezysty lot szczupakiem; kontakt z ziemia lub AUTO_AIR_ROLL_FRAMES (18 kl.)
 *           plynnie przechodzi z ciagloscia C0/C1 w etap 'ROLL' (nigdy nie przerywa do stania).
 * - 'ROLL': 22 klatki obrotu -> 360 deg na ziemi albo jako zwarte salto w powietrzu.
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

  const rollDir = (p.rollDir && p.rollDir < 0) ? -1 : 1;
  const puffFn = opts.spawnGroundPuffFn || spawnGroundPuff;
  p.rollStageFrames = (p.rollStageFrames || 0) + 1;

  // Twarda blokada kierunku patrzenia i jetpacka przez caly przewrot
  suppressJetpackDuringRoll(p);
  p.facing = rollDir;
  p.facingDir = rollDir;
  p.yaw = rollDir < 0 ? Math.PI : 0;
  p.state = 'ROLL';
  p.gaitMode = 'ROLL';
  p.hitboxHeight = p.h || ROLL_CONFIG.ROLL_HEIGHT;

  if (p.rollStage === 'DIVE') {
    // Scenariusz A: kontakt z podlozem (po min. 2 klatkach) -> plynne C0/C1 wejscie w 'ROLL' z kurzem barku
    if (p.onGround && p.rollStageFrames >= 2) {
      captureRollEntryPose(p, rollDir);
      p.rollStage = 'ROLL';
      p.rollStageFrames = 0;
      p._rollDiveAirborne = false;
      p._rollStartedOnGround = false;
      p._rollStartedAirRoll = false;
      p.rollProgress = 0.28;
      p.vx = rollDir * ROLL_CONFIG.ROLL_START_SPEED;
      p.airVx = p.vx;
      emitShoulderContactPuff(p, rollDir, puffFn);
      return;
    }

    // Scenariusz B: brak podloza po AUTO_AIR_ROLL_FRAMES (18 kl.) -> plynne wejscie C0/C1 w salto 'ROLL' (bez abortu i bez kurzu)
    if (p.rollStageFrames >= ROLL_CONFIG.AUTO_AIR_ROLL_FRAMES && !p.onGround) {
      captureRollEntryPose(p, rollDir);
      p.rollStage = 'ROLL';
      p.rollStageFrames = 0;
      p._rollDiveAirborne = false;
      p._rollStartedOnGround = false;
      p._rollStartedAirRoll = true;
      p._rollContactPuffDone = false;
      p._rollShoulderPuffDone = false;
      p.rollProgress = 0.28;
      const hitWallAtAirEntry = Math.abs(p.vx || 0) < 0.25;
      if (!hitWallAtAirEntry) {
        p.vx = rollDir * ROLL_CONFIG.ROLL_START_SPEED;
        p.airVx = p.vx;
      }
      return;
    }

    // Dodatkowa grawitacja wylacznie w etapie 'DIVE' (adaptowana do zbocza)
    const extraGrav = Number.isFinite(p._rollDiveExtraGravity)
      ? p._rollDiveExtraGravity
      : ROLL_CONFIG.DIVE_EXTRA_GRAVITY;
    p.vy = (p.vy || 0) + extraGrav;
    const hitWallStop = (p.rollStageFrames > 3) && Math.abs(p.vx || 0) < 0.25;
    if (!hitWallStop) {
      p.vx = rollDir * ROLL_CONFIG.INITIAL_SPEED;
      p.airVx = p.vx;
    }

    const initVyAbs = Math.max(1.2, Math.abs(p._rollDiveInitVy || ROLL_CONFIG.DIVE_HOP_VY));
    const estEffGrav = 0.38 + extraGrav;
    const estAscentFrames = Math.max(2, initVyAbs / estEffGrav);
    const prevDiveT = clamp01((p.rollProgress || 0) / 0.28);
    let diveT = prevDiveT;

    if ((p.vy || 0) <= 0 && !p._rollDiveApexReached) {
      diveT = Math.max(prevDiveT, clamp01(p.rollStageFrames / estAscentFrames) * 0.58);
    } else {
      p._rollDiveApexReached = true;
      p._rollDiveDescendFrames = (p._rollDiveDescendFrames || 0) + 1;
      const estDescendFrames = Math.max(5, Math.min(11, estAscentFrames * 1.15 + 1.5));
      const descendByFrames = clamp01(p._rollDiveDescendFrames / estDescendFrames);
      const descendByVy = clamp01((p.vy || 0) / Math.max(3.2, initVyAbs + 0.8));
      const descendT = clamp01(descendByFrames * 0.65 + descendByVy * 0.35);
      diveT = Math.max(prevDiveT, 0.58 + descendT * 0.42);
    }

    p.rollProgress = diveT * 0.28;
    p.rollTimer = Math.max(1, ROLL_CONFIG.GROUND_ROLL_FRAMES + Math.max(0, ROLL_CONFIG.DIVE_POSE_FRAMES - p.rollStageFrames));
    return;
  }

  // Etap 2: 'ROLL' (22 klatki obrotu -> 360 deg: na ziemi lub jako zwarte salto w powietrzu)
  const gDur = Math.max(1, p.rollGroundDuration || ROLL_CONFIG.GROUND_ROLL_FRAMES);
  const groundT = clamp01(p.rollStageFrames / gDur);
  p.rollProgress = 0.28 + groundT * 0.72;
  p.rollTimer = Math.max(0, gDur - p.rollStageFrames);

  // Pozne ladowanie w trakcie salta z gzymsu: jednorazowy rozbryzg barku bez resetowania obrotu
  if (!p._rollContactPuffDone && p.onGround) {
    emitShoulderContactPuff(p, rollDir, puffFn);
  }

  const hitWallStop = (p.rollStageFrames > 3) && Math.abs(p.vx || 0) < 0.25;
  if (!hitWallStop) {
    const endSpeed = p.onGround ? ROLL_CONFIG.ROLL_END_SPEED : ROLL_CONFIG.AIR_ROLL_END_SPEED;
    const targetSpeed = rollDir * lerpNum(ROLL_CONFIG.ROLL_START_SPEED, endSpeed, groundT);
    p.vx = targetSpeed;
    p.airVx = targetSpeed;
  }

  // Drobny oblok kurzu w polowie przetoczenia wylacznie przy kontakcie z ziemia
  if (!p._rollMidPuffDone && p.onGround && groundT >= 0.5) {
    p._rollMidPuffDone = true;
    if (typeof puffFn === 'function') {
      const floorY = (typeof p.currentGroundY === 'number') ? p.currentGroundY : (p.y + (p.h || ROLL_CONFIG.ROLL_HEIGHT));
      puffFn(p.x + (p.w || 24) * 0.5, floorY, {
        count: 3,
        dirX: -rollDir,
        spreadDir: 'roll',
        speedScale: 0.75
      });
    }
  }

  if (p.rollStageFrames >= gDur) {
    finishPlayerRoll(p, canStandUpFn, opts);
  }
}

// Reuzywalny bufor wynikowy - zero alokacji w petli renderowania 60 FPS
const _rollPoseOut = {
  phase: 0,
  dir: 1,
  stage: 'NONE',
  angle: 0,
  angleDeg: 0,
  tuckFactor: 0,
  legTuck: 0,
  hipDropY: 0,
  hipBackOffsetX: 0,
  torsoCurl: 0,
  headTuckPitch: 0,
  headOffsetY: 0,
  weaponTuck: 0,
  weaponAngle: ROLL_CONFIG.TUCK_WEAPON_ANGLE,
  pivotOffsetY: ROLL_CONFIG.PIVOT_OFFSET_Y,
  frontFootOffsetX: 0,
  frontFootOffsetY: 0,
  backFootOffsetX: 0,
  backFootOffsetY: 0,
  rollBlend: 0
};

/**
 * Oblicza poze dla 2-etapowego przewrotu:
 * - 'DIVE': wyciagniety szczupak w locie (0->75 deg, zero zwinięcia w kulke w powietrzu!)
 * - 'ROLL': 4 podfazy toczenia po ziemi (75/0 -> 190 -> 310 -> 355 -> 360 deg)
 * @param {Object} p
 * @returns {Object} wspoldzielony bufor _rollPoseOut
 */
export function getRollPoseTransform(p) {
  const out = _rollPoseOut;
  if (!p || !p.isRolling) {
    out.phase = 0;
    out.stage = 'NONE';
    out.dir = (p && p.facing < 0) ? -1 : 1;
    out.angle = 0;
    out.angleDeg = 0;
    out.tuckFactor = 0;
    out.legTuck = 0;
    out.hipDropY = 0;
    out.hipBackOffsetX = 0;
    out.torsoCurl = 0;
    out.headTuckPitch = 0;
    out.headOffsetY = 0;
    out.weaponTuck = 0;
    out.weaponAngle = ROLL_CONFIG.TUCK_WEAPON_ANGLE;
    out.pivotOffsetY = ROLL_CONFIG.PIVOT_OFFSET_Y;
    out.frontFootOffsetX = 0;
    out.frontFootOffsetY = 0;
    out.backFootOffsetX = 0;
    out.backFootOffsetY = 0;
    out.rollBlend = 0;
    return out;
  }

  const dir = (p.rollDir && p.rollDir < 0) ? -1 : 1;
  const stage = (p.rollStage === 'DIVE' || p.rollStage === 'ROLL')
    ? p.rollStage
    : ((p.rollProgress || 0) < 0.28 ? 'DIVE' : 'ROLL');

  let phase = 1;
  let angleDeg = 0;
  let hipDropY = 0;
  let hipBack = 0;
  let legTuck = 0;
  let torsoCurl = 0;
  let headTuckPitch = 0;
  let headOffsetY = 0;
  let weaponTuck = 0;
  let pivotOffsetY = 20.0;
  let frontFootX = 6;
  let frontFootY = 32;
  let backFootX = -8;
  let backFootY = 34;
  let rollBlend = 1.0;

  if (stage === 'DIVE') {
    // Etap 1: oplywowy szczupak (0..0.58: wyprostowany lot bez "skorpiona",
    // 0.58..1.00: faza przygotowania barku do wejscia w obrot na ziemi)
    phase = 1;
    const diveT = clamp01(p.rollProgress !== undefined ? (p.rollProgress / 0.28) : ((p.rollStageFrames || 0) / ROLL_CONFIG.DIVE_POSE_FRAMES));

    if (diveT <= 0.58) {
      const uLin = segProgress(diveT, 0.0, 0.58);
      const u = smoothstep01(uLin);
      angleDeg = lerpNum(0, 62, uLin * 0.40 + u * 0.60);
      hipDropY = lerpNum(0, -2.0, u);
      hipBack = lerpNum(0, -3.0, u);
      legTuck = 0.0;
      torsoCurl = lerpNum(0.0, 0.22, u);
      headTuckPitch = lerpNum(0.0, 0.45, u);
      headOffsetY = lerpNum(0.0, 1.2, u);
      weaponTuck = lerpNum(0.0, 0.85, u);
      pivotOffsetY = lerpNum(20.0, 18.8, u);
      // Stopy nisko pod biodrami (~85-95% wyprostu nog): po obrocie 62 deg tworza oplywowa linie za tlowiem
      frontFootX = lerpNum(4.0, -8.5, u);
      frontFootY = lerpNum(44.0, 46.4, u);
      backFootX = lerpNum(-6.0, -16.0, u);
      backFootY = lerpNum(46.0, 48.0, u);
      rollBlend = lerpNum(0.40, 0.88, u);
    } else {
      const uLin = segProgress(diveT, 0.58, 1.0);
      const u = smoothstep01(uLin);
      angleDeg = lerpNum(62, 88, uLin * 0.45 + u * 0.55);
      hipDropY = lerpNum(-2.0, 12.0, u);
      hipBack = lerpNum(-3.0, -6.0, u);
      legTuck = lerpNum(0.0, 0.28, u);
      torsoCurl = lerpNum(0.22, 0.58, u);
      headTuckPitch = lerpNum(0.45, 0.80, u);
      headOffsetY = lerpNum(1.2, 2.6, u);
      weaponTuck = lerpNum(0.85, 1.0, u);
      pivotOffsetY = lerpNum(18.8, 17.4, u);
      frontFootX = lerpNum(-8.5, -1.5, u);
      frontFootY = lerpNum(46.4, 34.0, u);
      backFootX = lerpNum(-16.0, -9.0, u);
      backFootY = lerpNum(48.0, 37.5, u);
      rollBlend = lerpNum(0.88, 1.0, u);
    }
  } else {
    // Etap 2: 'ROLL' - przetoczenie wylacznie na ziemi (groundT: 0 -> 1)
    const groundT = clamp01(((p.rollProgress !== undefined ? p.rollProgress : 0.28) - 0.28) / 0.72);
    const useEntry = Boolean(p._rollHasEntryPose && !p._rollStartedOnGround);
    const startAngle = useEntry ? p._rollEntryAngle : (p._rollStartedOnGround ? 0 : 88);
    const startHipDrop = useEntry ? p._rollEntryHipDrop : (p._rollStartedOnGround ? 0 : 12.0);
    const startHipBack = useEntry ? p._rollEntryHipBack : (p._rollStartedOnGround ? 0 : -6.0);
    const startLegTuck = useEntry ? p._rollEntryLegTuck : (p._rollStartedOnGround ? 0 : 0.28);
    const startTorsoCurl = useEntry ? p._rollEntryTorsoCurl : (p._rollStartedOnGround ? 0 : 0.58);
    const startHeadPitch = useEntry ? p._rollEntryHeadPitch : (p._rollStartedOnGround ? 0 : 0.80);
    const startHeadOff = useEntry ? p._rollEntryHeadOffsetY : (p._rollStartedOnGround ? 0 : 2.6);
    const startWeaponTuck = useEntry ? p._rollEntryWeaponTuck : (p._rollStartedOnGround ? 0 : 1.0);
    const startPivotY = useEntry ? p._rollEntryPivotOffsetY : (p._rollStartedOnGround ? 20.0 : 17.4);
    const startFrontX = useEntry ? p._rollEntryFrontFootX : (p._rollStartedOnGround ? 4.0 : -1.5);
    const startFrontY = useEntry ? p._rollEntryFrontFootY : (p._rollStartedOnGround ? 44.0 : 34.0);
    const startBackX = useEntry ? p._rollEntryBackFootX : (p._rollStartedOnGround ? -6.0 : -9.0);
    const startBackY = useEntry ? p._rollEntryBackFootY : (p._rollStartedOnGround ? 46.0 : 37.5);

    if (groundT <= 0.34) {
      // Podfaza 2: plynne C0/C1 wejscie barkiem i zwinięcie w kulke (~7-8 klatek)
      phase = 2;
      const uLin = segProgress(groundT, 0.0, 0.34);
      const u = smoothstep01(uLin);
      angleDeg = lerpNum(startAngle, 195, uLin * 0.45 + u * 0.55);
      hipDropY = lerpNum(startHipDrop, 36.0, u);
      hipBack = lerpNum(startHipBack, -10.5, u);
      legTuck = lerpNum(startLegTuck, 1.0, u);
      torsoCurl = lerpNum(startTorsoCurl, 1.22, u);
      headTuckPitch = lerpNum(startHeadPitch, 0.92, u);
      headOffsetY = lerpNum(startHeadOff, 4.6, u);
      weaponTuck = lerpNum(startWeaponTuck, 1.0, smoothstep01(segProgress(groundT, 0.0, 0.16)));
      pivotOffsetY = lerpNum(startPivotY, 15.5, u);
      frontFootX = lerpNum(startFrontX, 5.5, u);
      frontFootY = lerpNum(startFrontY, 8.0, u);
      backFootX = lerpNum(startBackX, 1.5, u);
      backFootY = lerpNum(startBackY, 10.5, u);
    } else if (groundT <= 0.66) {
      // Podfaza 3: kompaktowa kulka po ziemi (195 -> 310 deg)
      phase = 3;
      const u = segProgress(groundT, 0.34, 0.66);
      const uEase = smoothstep01(u);
      const crest = Math.sin(u * Math.PI);
      angleDeg = lerpNum(195, 310, u * 0.80 + uEase * 0.20);
      hipDropY = 36 + crest * 1.5;
      hipBack = -10.5 - crest * 0.8;
      legTuck = 1.0;
      torsoCurl = lerpNum(1.22, 1.12, u) + crest * 0.04;
      headTuckPitch = lerpNum(0.92, 0.86, u);
      headOffsetY = 4.6 + crest * 0.6;
      weaponTuck = 1.0;
      pivotOffsetY = 15.5 + u * 0.5;
      frontFootX = lerpNum(5.5, 6.5, u);
      frontFootY = lerpNum(8.0, 9.0, u);
      backFootX = lerpNum(1.5, 2.0, u);
      backFootY = lerpNum(10.5, 11.5, u);
    } else if (groundT <= 0.86) {
      // Podfaza 4: rozwijanie stop na ziemie w niski wykrok (310 -> 355 deg)
      phase = 4;
      const uLin = segProgress(groundT, 0.66, 0.86);
      const u = smoothstep01(uLin);
      angleDeg = lerpNum(310, 355, uLin * 0.45 + u * 0.55);
      hipDropY = lerpNum(36, 14, u);
      hipBack = lerpNum(-10.5, -2.5, u);
      legTuck = lerpNum(1.0, 0.25, u);
      torsoCurl = lerpNum(1.12, 0.32, u);
      headTuckPitch = lerpNum(0.86, 0.28, u);
      headOffsetY = lerpNum(4.6, 1.2, u);
      weaponTuck = lerpNum(1.0, 0.35, u);
      pivotOffsetY = lerpNum(16.0, 18.5, u);
      frontFootX = lerpNum(6.5, 13.5, u);
      frontFootY = lerpNum(9.0, 30.0, u);
      backFootX = lerpNum(2.0, -9.5, u);
      backFootY = lerpNum(11.5, 24.0, u);
    } else {
      // Podfaza 5: plynny powrot do gotowosci i oddanie broni (355 -> 360 deg)
      phase = 5;
      const uLin = segProgress(groundT, 0.86, 1.0);
      const u = smoothstep01(uLin);
      angleDeg = lerpNum(355, 360, uLin * 0.5 + u * 0.5);
      hipDropY = lerpNum(14, 0, u);
      hipBack = lerpNum(-2.5, 0, u);
      legTuck = lerpNum(0.25, 0.0, u);
      torsoCurl = lerpNum(0.32, 0.0, u);
      headTuckPitch = lerpNum(0.28, 0.0, u);
      headOffsetY = lerpNum(1.2, 0.0, u);
      weaponTuck = lerpNum(0.35, 0.0, u);
      pivotOffsetY = lerpNum(18.5, 20.0, u);
      frontFootX = lerpNum(13.5, 8.0, u);
      frontFootY = lerpNum(30.0, 44.0, u);
      backFootX = lerpNum(-9.5, -7.0, u);
      backFootY = lerpNum(24.0, 44.0, u);
      rollBlend = lerpNum(1.0, 0.0, u);
    }
  }

  out.phase = phase;
  out.stage = stage;
  out.dir = dir;
  out.angleDeg = angleDeg === 0 ? 0 : (dir * angleDeg);
  out.angle = angleDeg === 0 ? 0 : (dir * angleDeg * DEG_TO_RAD);
  out.legTuck = legTuck;
  out.tuckFactor = legTuck;
  out.hipDropY = hipDropY;
  out.hipBackOffsetX = hipBack === 0 ? 0 : (dir * hipBack);
  out.torsoCurl = torsoCurl;
  out.headTuckPitch = headTuckPitch;
  out.headOffsetY = headOffsetY;
  out.weaponTuck = weaponTuck;
  out.weaponAngle = ROLL_CONFIG.TUCK_WEAPON_ANGLE;
  out.pivotOffsetY = pivotOffsetY;
  out.frontFootOffsetX = frontFootX === 0 ? 0 : (dir * frontFootX);
  out.frontFootOffsetY = frontFootY;
  out.backFootOffsetX = backFootX === 0 ? 0 : (dir * backFootX);
  out.backFootOffsetY = backFootY;
  out.rollBlend = rollBlend;
  return out;
}
