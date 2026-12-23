// =========================================================================
// PLAYER/STATE.JS - DEFINICJE STANU, SCHEMATÓW I FABRYKA INSTANCJI GRACZA
// Wydzielony moduł z js/player/index.js
// =========================================================================

import { CONFIG, START_X } from '../config.js';
import { customObstacles } from '../obstacles.js';
import { spawnGroundPuff, triggerScreenShake, activeArenaId } from '../world.js';
import {
  DEFAULT_CLASS,
  CLASSES,
  STRIKER_BASELINE_BODY,
  STRIKER_BASELINE_STATS,
  VALID_GENDERS,
  GENDER_LABELS,
  normalizeGender,
  hasJetpackEquipped,
  hasRocketBootsEquipped
} from '../classes/index.js';
import { WEAPONS } from '../weapons.js';
import { DEFAULT_VISUALS } from './hair.js';
import { getStoredLoadout } from '../loadout/index.js';
import { playSound } from '../audio/index.js';
import { resetMovementFeelState } from './movementFeel.js';
import { resetPlayerFeedbackState, triggerSquash, PLAYER_FEEDBACK_CONFIG } from './feedback.js';

export {
  STRIKER_BASELINE_BODY,
  STRIKER_BASELINE_STATS,
  VALID_GENDERS,
  GENDER_LABELS,
  normalizeGender,
  hasJetpackEquipped,
  hasRocketBootsEquipped
};

export var DEFAULT_BODY = { ...STRIKER_BASELINE_BODY };

export var DEFAULT_STATS = { ...STRIKER_BASELINE_STATS };

export var DEFAULT_CLASS_SCHEMA = {
  body: DEFAULT_BODY,
  stats: DEFAULT_STATS,
  visuals: DEFAULT_VISUALS
};

/**
 * Sprawdza, czy nad głową gracza znajduje się przeszkoda lub sufit uniemożliwiający wyprostowanie się (powrót do STAND)
 * @param {Object} player - Obiekt gracza
 * @param {number} [groundY] - Poziom podłoża
 * @returns {boolean}
 */
export function isCeilingBlockingStand(player, groundY = 500) {
  if (!player) return false;
  const currentFloor = player.currentGroundY || groundY || 500;
  const standH = (player.isRolling && player.rollPrevHeight > 0) ? player.rollPrevHeight : (player.h || 70);
  const standTopY = currentFloor - standH;
  const crouchTopY = currentFloor - 45;
  const px = player.x + (player.w || 24) / 2;
  const halfW = (player.w || 24) / 2;

  // Sprawdzenie stropu dolnego tunelu w Arenie 3 (The Foundry)
  if (activeArenaId === 'ARENA_3' || activeArenaId === 'ARENA_FOUNDRY') {
    const isUnderHatch = (px >= 750 && px <= 950) || (px >= 3450 && px <= 3650);
    if (!isUnderHatch && currentFloor > 970) {
      if (standTopY < 970 && crouchTopY >= 970 - 14) {
        return true;
      }
    }
  }

  if (Array.isArray(customObstacles)) {
    for (const obs of customObstacles) {
      if (!obs || obs.exploded) continue;
      if (obs.solid || obs.isPlatform) {
        const obsTop = obs.y !== undefined ? obs.y : (groundY - obs.relY);
        const obsBottom = obsTop + (obs.h || 20);
        const obsLeft = obs.x;
        const obsRight = obs.x + (obs.w || 40);

        if (px + halfW > obsLeft && px - halfW < obsRight) {
          if (obsBottom > standTopY && obsBottom <= crouchTopY + 5) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

export function mergeClassWithSchema(classDef) {
  const c = classDef || {};
  const baseBody = (typeof DEFAULT_BODY !== 'undefined' && DEFAULT_BODY) ? DEFAULT_BODY : { ...STRIKER_BASELINE_BODY };
  const baseStats = (typeof DEFAULT_STATS !== 'undefined' && DEFAULT_STATS) ? DEFAULT_STATS : { ...STRIKER_BASELINE_STATS };
  const baseVisuals = (typeof DEFAULT_VISUALS !== 'undefined' && DEFAULT_VISUALS) ? DEFAULT_VISUALS : {};
  const schema = (typeof DEFAULT_CLASS_SCHEMA !== 'undefined' && DEFAULT_CLASS_SCHEMA) ? DEFAULT_CLASS_SCHEMA : {
    body: baseBody,
    stats: baseStats,
    visuals: baseVisuals
  };
  return {
    ...c,
    body: { ...((schema && schema.body) || baseBody), ...(c.body || {}) },
    stats: { ...((schema && schema.stats) || baseStats), ...(c.stats || {}) },
    visuals: { ...((schema && schema.visuals) || baseVisuals), ...(c.visuals || {}) }
  };
}

export function createPlayerInstance(overrides = {}) {
  const baseClass = overrides.currentClass || DEFAULT_CLASS || {};
  const mergedClass = mergeClassWithSchema(baseClass);
  const startX = overrides.x !== undefined ? overrides.x : (START_X - 60);
  const startY = overrides.y !== undefined ? overrides.y : 0;
  const resolvedGender = normalizeGender(overrides.gender || overrides.customVisuals?.gender);
  const overrideEquip = (overrides.equipment && typeof overrides.equipment === 'object') ? overrides.equipment : null;
  const jetpackEnabled = (overrideEquip && typeof overrideEquip.jetpack === 'boolean')
    ? overrideEquip.jetpack
    : (overrides.hasJetpack !== false);
  const rocketBootsEnabled = (overrideEquip && typeof overrideEquip.rocketBoots === 'boolean')
    ? overrideEquip.rocketBoots
    : (overrides.hasRocketBoots === true);

  const instance = {
    x: startX,
    y: startY,
    prevX: startX,
    prevY: startY,
    oldX: startX,
    oldY: startY,
    vx: 0,
    vy: 0,
    airVx: 0,
    knockbackVx: 0,
    knockbackVy: 0,
    w: mergedClass.body.w,
    h: mergedClass.body.h,
    facing: 1,

    aimX: START_X + 160,
    aimY: 0,
    aimOffsetX: 160,
    aimOffsetY: -20,
    isAiming: false,
    jetFuel: mergedClass.stats.jetMax,
    jetMax: mergedClass.stats.jetMax,

    hp: mergedClass.stats.hp || 100,
    maxHp: mergedClass.stats.maxHp || mergedClass.stats.hp || 100,
    hasVest: false,
    vestHp: 0,
    vestMaxHp: 60,
    hasHelmet: false,
    helmetHits: 0,
    headshotImmunityTimer: 0,
    isJuggernaut: false,
    juggernautDeployAnim: 0,
    carriedSentryCount: 0,
    holdingFlareType: null,
    _flareFromDev: false,
    _flareThrowBlockFrames: 0,
    kills: 0,
    deaths: 0,
    score: 0,
    headshots: 0,
    assists: 0,
    currentWeapon: WEAPONS.AK47,
    isHolstered: false,
    holsterWeight: 0.0,
    shootCooldown: 0,
    grenadeCooldown: 0,
    grenadeMaxCooldown: 3.5, // 3.5 sekundy czasu odnowienia
    isDead: false,
    respawnTimer: 0,
    isAcidDying: false,
    acidDeath: {
      active: false,
      timer: 0,
      maxDuration: 1.2, // 1.2 sekundy trwania efektu rozpuszczania
      splashTriggered: false
    },
    muzzleFlashTimer: 0,
    shootPoseTimer: 0,
    shootPoseWeight: 0,
    isShooting: false,
    weaponKickback: 0,
    muzzleRise: 0,
    pumpTimer: 0,
    pumpOffset: 0,

    // System amunicji i przeładowania broni gracza
    isReloading: false,
    reloadTimer: 0,
    reloadDuration: 0,
    emptyAmmoAlert: 0,
    ammo: {
      AK47: {
        magSize: 30,
        currentAmmo: 30,
        reserveAmmo: 90,
        reloadDuration: 120,
        reloadTime: 2.0,
        isReloading: false,
        reloadTimer: 0
      },
      SHOTGUN: {
        magSize: 8,
        currentAmmo: 8,
        reserveAmmo: 64,
        reloadDuration: 150,
        reloadTime: 2.5,
        isReloading: false,
        reloadTimer: 0
      },
      SNIPER: {
        magSize: 5,
        currentAmmo: 5,
        reserveAmmo: 25,
        reloadDuration: 168,
        reloadTime: 2.8,
        isReloading: false,
        reloadTimer: 0
      },
      GLOCK: {
        magSize: 17,
        currentAmmo: 17,
        reserveAmmo: 68,
        reloadDuration: 84,
        reloadTime: 1.4,
        isReloading: false,
        reloadTimer: 0
      },
      REVOLVER: {
        magSize: 6,
        currentAmmo: 6,
        reserveAmmo: 36,
        reloadDuration: 132,
        reloadTime: 2.2,
        isReloading: false,
        reloadTimer: 0
      },
      SAWED_OFF: {
        magSize: 2,
        currentAmmo: 2,
        reserveAmmo: 18,
        reloadDuration: 108,
        reloadTime: 1.8,
        isReloading: false,
        reloadTimer: 0
      },
      RPG7: {
        magSize: 1,
        currentAmmo: 1,
        reserveAmmo: 3,
        reloadDuration: 156,
        reloadTime: 2.6,
        isReloading: false,
        reloadTimer: 0
      }
    },
    loadout: overrides.loadout || (overrides.isBot ? {
      pocket1: { slots: [overrides.currentWeapon?.id || 'AK47'], activeSlotIndex: 0 },
      pocket2: { throwables: ['GRENADE'], activeThrowableIndex: 0 },
      previousSlotIndex: 0
    } : (typeof getStoredLoadout === 'function' ? getStoredLoadout() : {
      pocket1: { slots: ['AK47', 'GLOCK', 'SNIPER'], activeSlotIndex: 0 },
      pocket2: { throwables: ['GRENADE'], activeThrowableIndex: 0 },
      previousSlotIndex: 1
    })),
    get currentAmmo() {
      const wepId = this.currentWeapon?.id || 'AK47';
      return this.ammo?.[wepId]?.currentAmmo ?? 0;
    },
    get reserveAmmo() {
      const wepId = this.currentWeapon?.id || 'AK47';
      return this.ammo?.[wepId]?.reserveAmmo ?? 0;
    },
    get magSize() {
      const wepId = this.currentWeapon?.id || 'AK47';
      return this.ammo?.[wepId]?.magSize ?? 30;
    },

    // Pola zgonu i rozczłonkowania
    hasHead: true,
    decapitated: false,
    neckFountainTimer: 0,
    isGibbed: false,
    corpseAngle: 0,
    corpseRotVel: 0,
    corpseFloorY: 0,
    deathSpiralTimer: 0,
    deathInitDone: false,
    deathTilt: 0,
    deathRotVel: 0,
    isSettled: false,
    pelvisY: -11.8,
    severedHead: null,

    dismembered: {
      armFront: false,
      armBack: false,
      legFront: false,
      legBack: false
    },

    ragdoll: null,
    deathHitPoint: null,
    deathImpulse: null,

    currentClass: mergedClass,

    yaw: 0,
    turnMode: 'FRONT',

    intendedVx: 0,
    groundY: 0,
    currentGroundY: 0,

    airVx: 0,

    isJumpCharging: false,
    jumpChargePower: 0,
    jumpPower: 0,

    kickCooldown: 0,
    kickMode: 'SPARTAN',
    kickPower: 0,

    kickingFootX: 0,
    kickingFootY: 0,
    kickPlantWorldX: 0,
    kickRecoverSpeed: 0.14,

    thighLen: mergedClass.body.thighLen,
    shinLen: mergedClass.body.shinLen,
    upperArmLen: mergedClass.body.upperArmLen,
    forearmLen: mergedClass.body.forearmLen,

    stridePhase: 0,
    torsoTilt: 0,
    torsoTiltVel: 0,
    gaitMode: 'IDLE',

    headBob: 0,
    headBobVel: 0,

    isCrouching: false,
    crouchToggled: false,
    isProne: false,
    isRolling: false,
    rollTimer: 0,
    rollDuration: 22,
    rollCooldown: 0,
    rollDir: 1,
    rollProgress: 0,
    rollPrevHeight: 0,
    turboFlightHold: false,
    isTurboFlying: false,
    turboIntensity: 0,
    turboFlightAngle: 0,
    turboBodyAngle: 0,
    turboBodyAngVel: 0,
    turboReleaseFrames: 0,
    turboDirX: 0,
    turboDirY: -1,
    _flightAccelX: 0,
    _flightAccelY: 0,
    _prevFlightVx: 0,
    _prevFlightVy: 0,
    _turboLegWhip: 0,
    _turboSteppedThisFrame: false,
    state: 'STAND',
    hitboxHeight: mergedClass.body.h,
    crouchHoldTimer: 0,
    _crouchStartTime: 0,
    ctrlTimer: 0,
    wasCtrlPressed: false,
    crawlPhase: 0,
    staggerTimer: 0,
    staggerLanded: false,
    staggerRecoveryTimer: 0,
    staggerImmunityTimer: 0,
    spawnProtectionTimer: 0,
    isJumping: false,
    isGroundSlamming: false,
    jumpSquatTimer: 0,
    jumpSquatMax: 3,
    jumpTakeoffTimer: 0,
    jumpTakeoffMax: 5,
    jumpLaunchFloorY: 0,
    jumpLaunchSpeed: 0,
    landingSquatTimer: 0,
    landingSquatMax: 5,
    landingSquatIntensity: 0,
    jetpackKeyNeutralized: true,
    sprintDuration: 0,
    coyoteTimer: 0,
    coyoteMax: 8,
    isSprintJump: false,
    sprintJumpTimer: 0,
    wasSprintingBeforeAir: false,
    lastGroundVx: 0,
    lastGroundedFloorY: 0,
    dropThroughTimer: 0,
    dropThroughPlatform: null,
    isMovingBackwards: false,
    spartanTimer: 0,
    spartanDuration: 22,
    spartanTarget: null,
    _targets: null,

    kickLeg: 'front',
    nextLeg: 'front',
    kickState: 'IDLE',
    kickAngle: 0,
    swingSpeed: 0,
    hitThisSwing: false,
    chargePower: 0,
    isCharging: false,
    isStickCharging: false,
    kickBufferTimer: 0,

    headPitch: 0,

    _spawnGrass: null,

    pose: {
      initialized: false,
      footFrontX: 0,
      footFrontY: 0,
      footFrontAnkle: 0,
      footBackX: 0,
      footBackY: 0,
      footBackAnkle: 0,
      effAnkleFront: 0,
      effAnkleBack: 0,
      flexFront: 0,
      flexBack: 0,
      armFrontSwing: 0,
      armFrontElbow: 0.35,
      armBackSwing: 0,
      armBackElbow: 0.28,
      torsoTilt: 0,
      shoulderTilt: 0,
      headPitch: 0
    },
    throwAnim: {
      active: false,
      phase: 'IDLE',
      timer: 0,
      windupDuration: 6,
      throwDuration: 5,
      recoveryDuration: 8,
      targetX: 0,
      targetY: 0,
      power: 1.0,
      aimAngle: 0,
      aiming: false,
      spawned: false
    },
    gender: resolvedGender,
    equipment: {
      ...(overrideEquip || {}),
      jetpack: jetpackEnabled,
      rocketBoots: rocketBootsEnabled
    },
    hasRocketBoots: rocketBootsEnabled,
    classConfig: mergedClass,
    class: mergedClass,
    kickForceMultiplier: mergedClass.stats.kickForce || 1.0,
    knockbackMultiplier: mergedClass.stats.knockback || 1.0,
    kickCooldownTime: mergedClass.stats.kickCooldown || 0.45,
    ...overrides
  };

  instance.gender = normalizeGender(instance.gender || instance.customVisuals?.gender);
  instance.equipment = {
    ...(instance.equipment && typeof instance.equipment === 'object' ? instance.equipment : {}),
    jetpack: jetpackEnabled,
    rocketBoots: rocketBootsEnabled
  };
  instance.hasRocketBoots = rocketBootsEnabled;

  mergedClass.onInit?.(instance);
  if (overrides.jetFuel !== undefined) instance.jetFuel = overrides.jetFuel;
  if (overrides.jetMax !== undefined) instance.jetMax = overrides.jetMax;

  if (instance.prevX === undefined) instance.prevX = instance.x;
  if (instance.prevY === undefined) instance.prevY = instance.y;
  if (instance.oldX === undefined) instance.oldX = instance.x;
  if (instance.oldY === undefined) instance.oldY = instance.y;
  if (instance.knockbackVx === undefined) instance.knockbackVx = 0;
  if (instance.knockbackVy === undefined) instance.knockbackVy = 0;

  resetMovementFeelState(instance);
  resetPlayerFeedbackState(instance);

  return instance;
}

export const player = createPlayerInstance();

export function setPlayerGender(newGender, p = player, options = {}) {
  if (!p) return 'male';
  const normalized = normalizeGender(newGender);
  p.gender = normalized;
  if (p.customVisuals && typeof p.customVisuals === 'object') {
    p.customVisuals.gender = normalized;
  }
  p._visualsDirty = true;

  if (!options.skipUi && !p.isBot && !p.isRemote && p === player && typeof window !== 'undefined' && window.uiManager) {
    if (typeof window.uiManager.applyAppearanceForGender === 'function') {
      window.uiManager.applyAppearanceForGender(normalized, p);
    }
  }
  return normalized;
}

export function setPlayerClass(newClass, p = player) {
  if (!p) return;

  if (typeof newClass === 'string') {
    const trimmed = newClass.trim().toLowerCase();
    if (trimmed === 'male' || trimmed === 'female') {
      p.gender = normalizeGender(trimmed);
    }
  }

  const resolvedClass = (!newClass || typeof newClass === 'string')
    ? ((newClass && (CLASSES[String(newClass).toUpperCase()] || CLASSES[newClass])) || DEFAULT_CLASS)
    : newClass;

  p.currentClass?.onDestroy?.(p);

  const merged = mergeClassWithSchema(resolvedClass);
  p.currentClass = merged;
  p.classConfig = merged;
  p.class = merged;
  p.selectedClass = merged.id;
  p.gender = normalizeGender(p.gender);
  p.kickForceMultiplier = merged.stats.kickForce || 1.0;
  p.knockbackMultiplier = merged.stats.knockback || 1.0;
  p.kickCooldownTime = merged.stats.kickCooldown || 0.45;

  p.w = p.currentClass.body.w;
  p.h = p.currentClass.body.h;
  p.thighLen = p.currentClass.body.thighLen;
  p.shinLen = p.currentClass.body.shinLen;
  p.upperArmLen = p.currentClass.body.upperArmLen;
  p.forearmLen = p.currentClass.body.forearmLen;

  p.jetFuel = p.currentClass.stats.jetMax;
  p.jetMax = p.currentClass.stats.jetMax;

  const oldMax = p.maxHp || 100;
  const newMax = merged.stats.maxHp || merged.stats.hp || 100;
  const hpRatio = (typeof p.hp === 'number' && oldMax > 0) ? Math.min(1.0, p.hp / oldMax) : 1.0;
  p.maxHp = newMax;
  p.hp = Math.round(newMax * hpRatio);

  if (!p.isBot && !p.isRemote && p === player && typeof window !== 'undefined' && window.uiManager) {
    if (typeof window.uiManager.applyAppearanceForGender === 'function') {
      window.uiManager.applyAppearanceForGender(p.gender, p);
    } else if (typeof window.uiManager.applyAppearanceForClass === 'function') {
      window.uiManager.applyAppearanceForClass(resolvedClass.id, p);
    }
  }

  resolvedClass.onInit?.(p);
}

/**
 * Inicjalizuje natychmiastowe wybicie z nóg gracza z pełną responsywnością i procedurą Piston Takeoff
 * @param {Object} p - Obiekt gracza
 * @param {Function} [spawnGrass] - Callback efektów cząsteczkowych podłoża
 * @returns {boolean} Czy skok został pomyślnie zainicjowany
 */
export function initiatePlayerJump(p = player, spawnGrass = null) {
  if (!p || p.isDead || (p.staggerTimer > 0) || p.isAcidDying) return false;
  if (p.isJumping) return false;

  const a5State = (typeof window !== 'undefined' && window.arena5State) ? window.arena5State : null;
  const crane = a5State?.crane;
  const feetY = p.y + (p.h || 70);
  const craneW = (crane?.shape?.w || 1) * 100;
  const craneH = (crane?.shape?.h || 1) * 100;
  const isOnCraneFootprint = !!(
    crane?.phase === 'FALLING' &&
    crane.shape &&
    p._ridingCrane &&
    (p.x + (p.w || 26)) > (crane.dropX - 4) &&
    p.x < (crane.dropX + craneW + 4) &&
    feetY >= (crane.currentY - 14) &&
    feetY <= (crane.currentY + craneH + 14)
  );
  const isCraneGround = !!(
    isOnCraneFootprint &&
    p.currentGroundY &&
    Math.abs(p.currentGroundY - feetY) < 14
  );
  p._ridingCrane = false;
  const craneVy = isCraneGround ? (crane.vy || 0) : 0;
  const relVy = (p.vy || 0) - craneVy;

  const currentFloor = p.currentGroundY || p.groundY || p.lastGroundedFloorY || (p.y + (p.h || 70));
  const hasCoyote = ((p.coyoteTimer || 0) > 0 && !p.isJumping && Math.abs(relVy) < 4.5);
  const isGrounded = (p.onGround !== undefined)
    ? (p.onGround || hasCoyote)
    : (p.y >= currentFloor - (p.h || 70) - 4 || hasCoyote);

  if (!isGrounded && Math.abs(relVy) > 0.8) return false;

  // Przerwanie pozycji kucania i leżenia
  p.isProne = false;
  p.isCrouching = false;
  p.crouchToggled = false;
  p.state = 'STAND';
  p.hitboxHeight = p.h || 70;

  // Sprawdzenie, czy postać wyskakuje w super-biegu (sprint lub dopalacz Rocket Boots)
  const sprintMax = p.currentClass?.stats?.sprintMax || CONFIG.SPRINT_MAX || 6.8;
  const isGroundDashing = !!(p.rocketBoots && p.rocketBoots.dashing && p.rocketBoots.dashType === 'GROUND');
  const isSuperRunning = isGroundDashing ||
    (p.gaitMode === 'SPRINT' && (p.sprintDuration || 0) >= 3) ||
    (p.wasSprintingBeforeAir && (p.coyoteTimer || 0) > 0) ||
    (Math.abs(p.vx) >= sprintMax * 0.72) ||
    (Math.abs(p.lastGroundVx || 0) >= sprintMax * 0.72 && (p.coyoteTimer || 0) > 0);

  let jumpForce = p.currentClass?.stats?.jumpForce || CONFIG.JUMP_FORCE;

  if (isCraneGround) {
    jumpForce = Math.max(jumpForce + craneVy * 0.85, 12.5);
    p._craneBounceCooldown = 16;
  }

  if (isSuperRunning) {
    p.isSprintJump = true;
    p.sprintJumpTimer = 65;
    const baseVx = Math.abs(p.vx) > 0.2
      ? p.vx
      : ((p.lastGroundVx && Math.abs(p.lastGroundVx) > 0.2) ? p.lastGroundVx : (p.facing * sprintMax));
    // Dynamiczne zachowanie pędu biegu i podbicie poziomego zasięgu skoku w dal (Long Jump)
    const forwardBoost = isGroundDashing ? 1.05 : 1.12;
    p.airVx = baseVx * forwardBoost;
    p.vx = p.airVx;
    p.jumpLaunchSpeed = Math.abs(p.airVx);
    // Płaski, aerodynamiczny łuk dalekiego skoku
    jumpForce *= 1.05;
  } else {
    p.isSprintJump = false;
    p.sprintJumpTimer = 0;
    p.airVx = p.vx;
    p.jumpLaunchSpeed = Math.abs(p.vx);
  }

  p.coyoteTimer = 0;
  p.jumpBufferTimer = 0;
  p.jumpCutApplied = false;
  p.jetpackUsedInAir = false;
  p.jumpAgeFrames = 0;
  triggerSquash(p, PLAYER_FEEDBACK_CONFIG.JUMP_STRETCH);
  p.vy = -jumpForce;
  p.isJumping = true;
  p.onGround = false;
  p.jetpackKeyNeutralized = false; // Po wyskoku z ziemi wymagamy puszczenia klawisza W
  p.jumpSquatTimer = 0;

  // Rejestracja parametrów dla procedury pchnięcia tłokowego stóp (Piston Takeoff)
  p.jumpLaunchFloorY = currentFloor;
  p.jumpTakeoffTimer = p.jumpTakeoffMax || 8;

  const grassFn = spawnGrass || p._spawnGrass;
  if (typeof grassFn === 'function' && currentFloor) {
    grassFn(p.x + (p.w || 24) / 2, currentFloor, p.facing);
    if (isSuperRunning) {
      grassFn(p.x + (p.w || 24) / 2 - p.facing * 14, currentFloor, p.facing);
    }
  }
  spawnGroundPuff(p.x + (p.w || 24) / 2, currentFloor, {
    count: isSuperRunning ? 6 : 5,
    spreadDir: 'bilateral',
    speedScale: isSuperRunning ? 1.15 : 0.85
  });
  playSound('player_jump', {
    x: p.x + (p.w || 24) * 0.5,
    y: currentFloor || (p.y + (p.h || 70)),
    isSprintJump: isSuperRunning,
    gainScale: isSuperRunning ? 1.15 : 0.9
  });
  if (isSuperRunning) {
    triggerScreenShake(1.3);
  }
  p.currentClass?.onJump?.(p, grassFn);

  return true;
}

if (typeof window !== 'undefined') {
  window.setPlayerClass = setPlayerClass;
  window.setPlayerGender = setPlayerGender;
  window.CLASSES = CLASSES;
  window.initiatePlayerJump = initiatePlayerJump;
}
