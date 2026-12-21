// =========================================================================
// PLAYER/ROLL.JS - PRZEWROT PO ZIEMI (GROUND ROLL) + 5-FAZOWA KINEMATYKA IK
// Mechanika uniku bez i-frames: niski hitbox (30 px), mikro-wybicie na szczupaka,
// zryw predkosci, wlasny cooldown niezalezny od paliwa jetpacka, blokada facing
// na rollDir i pelna 5-fazowa animacja przewrotu w przod (zero alokacji per-frame).
// Zero emojis, ES Module, zero export let.
// =========================================================================

import { spawnGroundPuff } from '../world.js';
import { triggerSquash } from './feedback.js';
import { cancelReload } from '../weapons/transform.js';
import { isCeilingBlockingStand } from './state.js';

export const ROLL_CONFIG = Object.freeze({
  DURATION_FRAMES: 29,        // ~0.48 s przy 60 FPS (czytelne fazy przewrotu)
  COOLDOWN_FRAMES: 60,        // ~1.00 s niezaleznie od paliwa jetpacka
  ROLL_HEIGHT: 30,            // Obnizony hitbox (brak i-frames - trafialny ponizej 30 px + zapas)
  INITIAL_SPEED: 8.4,         // Zbalansowane z 29 klatkami -> laczny dystans ~196 px
  BURST_RATIO: 0.46,          // Burst na starcie fazy szczupaka, potem plynne wygaszanie
  EXIT_SPEED_RATIO: 0.28,
  DIVE_HOP_VY: -2.35,         // Niskie mikro-wybicie w przod (~5-7 px uniesienia)
  DIVE_GRAVITY_ASSIST: 0.22,  // Szybsze sprowadzenie barku na ziemie ok. t ~= 0.22-0.28
  SHOULDER_CONTACT_T: 0.22,
  EXIT_SQUASH: 0.11,
  PIVOT_OFFSET_Y: 16,         // Srodek zwartej kulki nad linia podloza (floorY)
  DIR_DEADZONE: 0.15,
  MID_PUFF_FRAME: 15,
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
  p._rollShoulderPuffDone = false;
  p._rollDiveAirborne = false;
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
 * Rozpoczyna przewrot po ziemi z zachowaniem pozycji stop (floorY bez drgniec)
 * i niskim mikro-wybiciem na szczupaka na otwartym terenie (vy = 0 pod sufitem).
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

  // Sprawdzenie wolnej przestrzeni nad glowa przed mikro-wybiciem na szczupaka
  const ceilingBlocked = (typeof opts.isCeilingBlocked === 'boolean')
    ? opts.isCeilingBlocked
    : (typeof opts.canDiveHopFn === 'function'
      ? !opts.canDiveHopFn(p)
      : (typeof isCeilingBlockingStand === 'function' ? isCeilingBlockingStand(p, floorY) : false));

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
  p._rollShoulderPuffDone = false;

  p.h = rollH;
  p.height = rollH;
  p.hitboxHeight = rollH;
  p.y = floorY - rollH;
  // Synchronizacja lastColH zapobiega podwojnemu przesunieciu w playerPhysics.js
  p.lastColH = rollH;

  p.facing = rollDir;
  p.facingDir = rollDir;
  p.yaw = rollDir < 0 ? Math.PI : 0;
  p.vx = rollDir * ROLL_CONFIG.INITIAL_SPEED;
  p.airVx = p.vx;
  if (!ceilingBlocked) {
    p.vy = ROLL_CONFIG.DIVE_HOP_VY;
    p.onGround = false;
    p._rollDiveAirborne = true;
  } else {
    p.vy = 0;
    p._rollDiveAirborne = false;
  }
  p.state = 'ROLL';
  p.gaitMode = 'ROLL';

  triggerSquash(p, ROLL_CONFIG.EXIT_SQUASH * 0.75);

  const puffFn = opts.spawnGroundPuffFn || spawnGroundPuff;
  if (typeof puffFn === 'function') {
    puffFn(p.x + (p.w || 24) * 0.5, floorY, {
      count: 4,
      dirX: -rollDir,
      spreadDir: 'roll',
      speedScale: 1.05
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
  p._rollShoulderPuffDone = false;
  p._rollDiveAirborne = false;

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
 * Aktualizuje timer, profil predkosci, kontakt barku, blokade facing i cooldown przewrotu.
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
  const progress = clamp01(1 - (p.rollTimer / dur));
  p.rollProgress = progress;

  // Profil predkosci: burst w fazie szczupaka, potem plynne wygaszanie (laczny dystans ~196 px)
  const elapsedFrames = dur - p.rollTimer;
  const hitWallStop = (elapsedFrames > 3) && Math.abs(p.vx || 0) < 0.25;
  const rollDir = (p.rollDir && p.rollDir < 0) ? -1 : 1;
  if (!hitWallStop) {
    let speedFactor = 1.0;
    if (progress > ROLL_CONFIG.BURST_RATIO) {
      const decelT = (progress - ROLL_CONFIG.BURST_RATIO) / (1 - ROLL_CONFIG.BURST_RATIO);
      speedFactor = 1.0 - decelT * (1.0 - ROLL_CONFIG.EXIT_SPEED_RATIO);
    }
    const targetSpeed = rollDir * ROLL_CONFIG.INITIAL_SPEED * speedFactor;
    p.vx = targetSpeed;
    p.airVx = targetSpeed;
  }

  // Delikatne dociagniecie barku w dol po minięciu szczytu mikro-wybicia (~5-7 px uniesienia)
  if (p._rollDiveAirborne) {
    if (p.onGround) {
      p._rollDiveAirborne = false;
    } else if (elapsedFrames >= 4 && (p.vy || 0) > -0.2) {
      p.vy = (p.vy || 0) + ROLL_CONFIG.DIVE_GRAVITY_ASSIST;
    }
  }

  // Twarda blokada kierunku patrzenia przez caly przewrot (brak odwracania pod kursorem)
  p.facing = rollDir;
  p.facingDir = rollDir;
  p.yaw = rollDir < 0 ? Math.PI : 0;
  p.state = 'ROLL';
  p.gaitMode = 'ROLL';
  p.hitboxHeight = p.h || ROLL_CONFIG.ROLL_HEIGHT;

  // Jednorazowy, kierunkowy rozbryzg kurzu przy kontakcie barku z ziemia (t ~= 0.22)
  const puffFn = opts.spawnGroundPuffFn || spawnGroundPuff;
  if (!p._rollShoulderPuffDone && p.onGround && progress >= ROLL_CONFIG.SHOULDER_CONTACT_T) {
    p._rollShoulderPuffDone = true;
    if (typeof puffFn === 'function') {
      const floorY = (typeof p.currentGroundY === 'number') ? p.currentGroundY : (p.y + (p.h || ROLL_CONFIG.ROLL_HEIGHT));
      puffFn(p.x + (p.w || 24) * 0.5, floorY, {
        count: 6,
        dirX: -rollDir,
        spreadDir: 'roll',
        speedScale: 1.25
      });
    }
  }

  // Drobny oblok kurzu w polowie przetoczenia po podlozu
  if (!p._rollMidPuffDone && p.onGround && elapsedFrames >= ROLL_CONFIG.MID_PUFF_FRAME) {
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

  if (p.rollTimer <= 0) {
    finishPlayerRoll(p, canStandUpFn, opts);
  }
}

// Reuzywalny bufor wynikowy - zero alokacji w petli renderowania 60 FPS
const _rollPoseOut = {
  phase: 0,
  dir: 1,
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
 * Oblicza 5-fazowa krzywa przewrotu w przod z mikro-wybiciem na szczupaka (29 klatek):
 * - F1 (0.00->0.22): wybicie na szczupaka (0->68 deg), tylna noga wyciagnieta do tylu
 * - F2 (0.22->0.44): kontakt barkiem i ciasne zwinięcie w kulkę (68->185 deg)
 * - F3 (0.44->0.72): kompaktowa kulka ~30-34 px toczaca sie po floorY (185->305 deg)
 * - F4 (0.72->0.88): rozwijanie stop na ziemie w niski wykrok bez podskoku (305->355 deg)
 * - F5 (0.88->1.00): plynne wyjscie do gotowosci i oddanie broni (355->360 deg)
 * @param {Object} p
 * @returns {Object} wspoldzielony bufor _rollPoseOut (nie przechowywac referencji miedzy klatkami)
 */
export function getRollPoseTransform(p) {
  const out = _rollPoseOut;
  if (!p || !p.isRolling) {
    out.phase = 0;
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

  const t = clamp01(p.rollProgress || 0);
  const dir = (p.rollDir && p.rollDir < 0) ? -1 : 1;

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
  // Lokalny offset stop wzgledem biodra (x w przod wzgledem rollDir, y w dol)
  let frontFootX = 10;
  let frontFootY = 24;
  let backFootX = -10;
  let backFootY = 28;
  let rollBlend = 1.0;

  if (t <= 0.22) {
    // Faza 1: Wybicie na szczupaka (dive-lunge) - tylna noga wyciagnieta do tylu, potem szybkie podwiniecie
    phase = 1;
    const uAll = segProgress(t, 0.0, 0.22);
    const uEase = smoothstep01(uAll);
    angleDeg = lerpNum(0, 68, uAll * 0.45 + uEase * 0.55);

    if (t <= 0.14) {
      const uHop = smoothstep01(segProgress(t, 0.0, 0.14));
      hipDropY = lerpNum(0, 14, uHop);
      hipBack = lerpNum(0, -4.5, uHop);
    } else {
      const uDrop = smoothstep01(segProgress(t, 0.14, 0.22));
      hipDropY = lerpNum(14, 30, uDrop);
      hipBack = lerpNum(-4.5, -8.5, uDrop);
    }

    // Nogi: 0.00->0.16 wyprostowana tylna noga (slad wybicia), 0.16->0.22 szybkie zwijanie
    if (t <= 0.16) {
      const uDive = smoothstep01(segProgress(t, 0.0, 0.16));
      legTuck = lerpNum(0.0, 0.18, uDive);
      frontFootX = lerpNum(10, 9.5, uDive);
      frontFootY = lerpNum(34, 18, uDive);
      backFootX = lerpNum(-10, -25, uDive);
      backFootY = lerpNum(36, 22, uDive);
    } else {
      const uSnap = smoothstep01(segProgress(t, 0.16, 0.22));
      legTuck = lerpNum(0.18, 0.58, uSnap);
      frontFootX = lerpNum(9.5, 7.5, uSnap);
      frontFootY = lerpNum(18, 12.5, uSnap);
      backFootX = lerpNum(-25, -8.5, uSnap);
      backFootY = lerpNum(22, 16.5, uSnap);
    }

    torsoCurl = lerpNum(0, 0.85, uEase);
    headTuckPitch = lerpNum(0, 0.75, uEase);
    headOffsetY = lerpNum(0, 3.0, uEase);
    weaponTuck = lerpNum(0, 1.0, smoothstep01(segProgress(t, 0.0, 0.17)));
    pivotOffsetY = lerpNum(20.0, 16.5, uEase);
    rollBlend = lerpNum(0.35, 1.0, uEase);
  } else if (t <= 0.44) {
    // Faza 2: Kontakt barkiem i ciasne zwinięcie w kulkę
    phase = 2;
    const uLinear = segProgress(t, 0.22, 0.44);
    const u = smoothstep01(uLinear);
    angleDeg = lerpNum(68, 185, uLinear * 0.72 + u * 0.28);
    hipDropY = lerpNum(30, 36, u);
    hipBack = lerpNum(-8.5, -10.5, u);
    legTuck = lerpNum(0.58, 1.0, smoothstep01(segProgress(t, 0.22, 0.30)));
    torsoCurl = lerpNum(0.85, 1.20, u);
    headTuckPitch = lerpNum(0.75, 0.92, u);
    headOffsetY = lerpNum(3.0, 4.6, u);
    weaponTuck = 1.0;
    pivotOffsetY = lerpNum(16.5, 15.5, u);
    frontFootX = lerpNum(7.5, 5.5, u);
    frontFootY = lerpNum(12.5, 8.0, u);
    backFootX = lerpNum(-8.5, 1.5, u);
    backFootY = lerpNum(16.5, 10.5, u);
  } else if (t <= 0.72) {
    // Faza 3: Kompaktowa kulka po ziemi (wysokosc ~30-34 px)
    phase = 3;
    const u = segProgress(t, 0.44, 0.72);
    const uEase = smoothstep01(u);
    const crest = Math.sin(u * Math.PI);
    angleDeg = lerpNum(185, 305, u * 0.80 + uEase * 0.20);
    hipDropY = 36 + crest * 1.5;
    hipBack = -10.5 - crest * 0.8;
    legTuck = 1.0;
    torsoCurl = lerpNum(1.20, 1.12, u) + crest * 0.04;
    headTuckPitch = lerpNum(0.92, 0.86, u);
    headOffsetY = 4.6 + crest * 0.6;
    weaponTuck = 1.0;
    pivotOffsetY = 15.5 + u * 0.5;
    // Asymetria lewa/prawa noga, aby sylwetka nog nie zlewała sie w jedna kreske
    frontFootX = lerpNum(5.5, 6.5, u);
    frontFootY = lerpNum(8.0, 9.0, u);
    backFootX = lerpNum(1.5, 2.0, u);
    backFootY = lerpNum(10.5, 11.5, u);
  } else if (t <= 0.88) {
    // Faza 4: Rozwijanie stop na ziemie (niski wykrok bez podskoku w powietrze)
    phase = 4;
    const uLinear = segProgress(t, 0.72, 0.88);
    const u = smoothstep01(uLinear);
    angleDeg = lerpNum(305, 355, uLinear * 0.45 + u * 0.55);
    hipDropY = lerpNum(36, 16, u);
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
    // Faza 5: Plynny powrot do gotowosci i oddanie broni do aimAngle
    phase = 5;
    const uLinear = segProgress(t, 0.88, 1.0);
    const u = smoothstep01(uLinear);
    angleDeg = lerpNum(355, 360, uLinear * 0.5 + u * 0.5);
    hipDropY = lerpNum(16, 0, u);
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

  out.phase = phase;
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
