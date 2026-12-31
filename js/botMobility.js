// =========================================================================
// BOTMOBILITY.JS - TAKTYCZNY PRZEWROT, AIR JUKE I 360-DEG TURBO LOT DLA BOTOW
// Zero emojis, ES module, zero per-frame allocations, zero circular imports.
// =========================================================================

import { startPlayerRoll, canStartRoll } from './player/roll.js';
import {
  triggerRaptorAirJuke,
  hasJetpackEquipped,
  ensureRaptorFlightState,
  RAPTOR_JUKE_FUEL_COST
} from './classes/aero.js';
import {
  updatePlayerTurboFlight,
  TURBO_FLIGHT_CONFIG,
  canUseTurboFlight,
  getMaxJetFuel
} from './player/turboFlight.js';
import {
  evaluateLookAheadEdge,
  getWalkableSurfaceBelow,
  getArenaHorizontalWidth
} from './botSensors.js';
import { normalizeBotDifficulty } from './botTargeting.js';
import { adjustTurboVectorForObstacles } from './botVerticalNav.js';
import { camera } from './camera.js';

const _botTurboInputScratch = {
  turboHoldActive: false,
  keys: null,
  leftStick: null,
  activeArenaId: 'ARENA_2',
  camera: null
};

export const BOT_MOBILITY_PROFILES = Object.freeze({
  easy: Object.freeze({
    rollCooldownMin: 180,
    rollCooldownMax: 240,
    rollHazardChance: 0.45,
    rollDamageChance: 0.06,
    rollDropLedgeChance: 0.0,
    jukeCooldownMin: 200,
    jukeCooldownMax: 260,
    jukeHazardChance: 0.05,
    jukeDamageChance: 0.0,
    jukeMinFuelRatio: 0.40,
    turboMinEngageFuelRatio: 0.65,
    turboExitFuelRatio: 0.35,
    turboRecoverMinFuelRatio: 0.085,
    turboGapCrossMinFuelRatio: 0.45,
    turboRotateEnabled: false,
    turboRotateMinDist: 700,
    turboRotateStopDist: 260,
    turboEvadeHazardAir: false
  }),
  medium: Object.freeze({
    rollCooldownMin: 95,
    rollCooldownMax: 135,
    rollHazardChance: 0.85,
    rollDamageChance: 0.40,
    rollDropLedgeChance: 0.12,
    jukeCooldownMin: 110,
    jukeCooldownMax: 150,
    jukeHazardChance: 0.45,
    jukeDamageChance: 0.25,
    jukeMinFuelRatio: 0.28,
    turboMinEngageFuelRatio: 0.55,
    turboExitFuelRatio: 0.28,
    turboRecoverMinFuelRatio: 0.085,
    turboGapCrossMinFuelRatio: 0.32,
    turboRotateEnabled: true,
    turboRotateMinDist: 560,
    turboRotateStopDist: 240,
    turboEvadeHazardAir: true
  }),
  hard: Object.freeze({
    rollCooldownMin: 55,
    rollCooldownMax: 85,
    rollHazardChance: 1.0,
    rollDamageChance: 0.72,
    rollDropLedgeChance: 0.28,
    jukeCooldownMin: 65,
    jukeCooldownMax: 95,
    jukeHazardChance: 0.82,
    jukeDamageChance: 0.55,
    jukeMinFuelRatio: 0.25,
    turboMinEngageFuelRatio: 0.48,
    turboExitFuelRatio: 0.24,
    turboRecoverMinFuelRatio: 0.085,
    turboGapCrossMinFuelRatio: 0.32,
    turboRotateEnabled: true,
    turboRotateMinDist: 520,
    turboRotateStopDist: 230,
    turboEvadeHazardAir: true
  })
});

export function getBotMobilityProfile(botTarget) {
  const key = normalizeBotDifficulty(botTarget?.difficulty);
  return BOT_MOBILITY_PROFILES[key] || BOT_MOBILITY_PROFILES.medium;
}

export function ensureBotMobilityState(botTarget, brain) {
  if (!brain) return null;
  if (!brain.mobilityInitialized) {
    brain.mobilityInitialized = true;
    brain.mobilityRollCd = 0;
    brain.mobilityJukeCd = 0;
    brain.mobilityTurboCd = ((botTarget?.botIndex || 0) * 9) % 22;
    brain.mobilityTurboHoldFrames = 0;
    brain.mobilityLastHp = (typeof botTarget?.hp === 'number') ? botTarget.hp : 100;
    brain.recentDamageTimer = 0;
    brain.recentDamageAmount = 0;
    brain.mobilityBackstabSuppressFrames = 0;
  }
  return brain;
}

export function resetBotMobilityState(botTarget, brain = null) {
  if (botTarget) {
    botTarget.turboFlightHold = false;
    botTarget._botTurboDirX = 0;
    botTarget._botTurboDirY = 0;
  }
  if (brain) {
    brain.mobilityInitialized = true;
    brain.mobilityRollCd = 0;
    brain.mobilityJukeCd = 0;
    brain.mobilityTurboCd = 0;
    brain.mobilityTurboHoldFrames = 0;
    brain.mobilityLastHp = (typeof botTarget?.hp === 'number') ? botTarget.hp : 100;
    brain.recentDamageTimer = 0;
    brain.recentDamageAmount = 0;
    brain.mobilityBackstabSuppressFrames = 0;
  }
}

export function updateBotDamageTracker(botTarget, brain) {
  if (!botTarget || !brain) return;
  ensureBotMobilityState(botTarget, brain);
  if (brain.mobilityRollCd > 0) brain.mobilityRollCd--;
  if (brain.mobilityJukeCd > 0) brain.mobilityJukeCd--;
  if (brain.mobilityTurboCd > 0) brain.mobilityTurboCd--;
  if ((brain.backstabReactTimer || 0) > 0) {
    brain.mobilityBackstabSuppressFrames = 14;
  } else if ((brain.mobilityBackstabSuppressFrames || 0) > 0) {
    brain.mobilityBackstabSuppressFrames--;
  }
  if (brain.recentDamageTimer > 0) {
    brain.recentDamageTimer--;
    if (brain.recentDamageTimer <= 0) {
      brain.recentDamageAmount = 0;
    }
  }

  const curHp = (typeof botTarget.hp === 'number') ? botTarget.hp : 100;
  const lastHp = (typeof brain.mobilityLastHp === 'number') ? brain.mobilityLastHp : curHp;
  if (curHp < lastHp - 0.5) {
    brain.recentDamageTimer = 18;
    brain.recentDamageAmount += (lastHp - curHp);
  } else if (curHp > lastHp) {
    brain.recentDamageTimer = 0;
    brain.recentDamageAmount = 0;
  }
  brain.mobilityLastHp = curHp;
}

function randomCooldown(min, max, rng) {
  if (max <= min) return min;
  return min + Math.floor(rng() * (max - min + 1));
}

export function isRollDirectionSafe(botTarget, rollDir, currentArenaId = '', allowDropToLedge = false) {
  if (!botTarget || !rollDir) return false;
  const dir = rollDir > 0 ? 1 : -1;
  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const feetY = botTarget.y + (botTarget.h || 70);
  const arenaW = getArenaHorizontalWidth(currentArenaId);
  const landingX = botCenterX + dir * 160;
  if (landingX < 40 || landingX > arenaW - 40) return false;

  const edge = evaluateLookAheadEdge(botTarget, dir, currentArenaId, null);
  if (edge === 'ABYSS_CLIFF') return false;
  if (edge === 'DROP_TO_LEDGE' && !allowDropToLedge) return false;

  const surf120 = getWalkableSurfaceBelow(botCenterX + dir * 120, feetY - 12, currentArenaId, false);
  const surf185 = getWalkableSurfaceBelow(botCenterX + dir * 185, feetY - 12, currentArenaId, false);
  const maxDrop = allowDropToLedge ? 520 : 175;
  const ok120 = surf120 !== null && (surf120 - feetY) <= maxDrop;
  const ok185 = surf185 !== null && (surf185 - feetY) <= maxDrop;

  return allowDropToLedge ? (ok120 || ok185) : (ok120 && ok185);
}

export function tryBotTacticalRoll(botTarget, targetEnemy, bKeys, ctx = {}) {
  const {
    brain,
    currentArenaId = 'ARENA_2',
    distToEnemy = Infinity,
    targetY = 0,
    rng = Math.random
  } = ctx;

  if (!botTarget || !brain) return false;
  ensureBotMobilityState(botTarget, brain);
  if (!canStartRoll(botTarget) || botTarget.isTurboFlying || botTarget.turboFlightHold) return false;
  if ((brain.mobilityRollCd || 0) > 0 || (brain.mobilityBackstabSuppressFrames || 0) > 0) return false;

  const profile = getBotMobilityProfile(botTarget);
  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  let chosenDir = 0;

  const inHazard = (brain.state === 'EVADE_HAZARD');
  if (inHazard) {
    if (brain.navActive && brain.navMode === 3 && (brain.navWantsFly || brain.navWantsTurbo)) return false;
    if (brain.hazardType === 'FIRE' && brain.fireForceJetpack) return false;
    const prefDir = (brain.navActive && brain.navMode === 3)
      ? (brain.navWaypointX >= botCenterX ? 1 : -1)
      : (brain.hazardSafeDir ? (brain.hazardSafeDir > 0 ? 1 : -1) : (brain.hazardX > botCenterX ? -1 : 1));
    const allowDrop = brain.hazardType !== 'ACID' && brain.hazardType !== 'FIRE';
    if (isRollDirectionSafe(botTarget, prefDir, currentArenaId, allowDrop)) {
      chosenDir = prefDir;
    } else if (brain.hazardType !== 'FIRE') {
      const altDir = -prefDir;
      const altLandingX = botCenterX + altDir * 140;
      if (Math.abs(altLandingX - (brain.hazardX || 0)) > 75 && isRollDirectionSafe(botTarget, altDir, currentArenaId, false)) {
        chosenDir = altDir;
      }
    }
    if (chosenDir !== 0 && rng() >= profile.rollHazardChance) {
      chosenDir = 0;
    }
  } else if (brain.state === 'RETREAT' && profile.turboRotateEnabled && !(brain.backstabReactTimer > 0)) {
    const awayDir = (typeof brain.retreatTargetX === 'number' && Math.abs(brain.retreatTargetX - botCenterX) > 20)
      ? (brain.retreatTargetX >= botCenterX ? 1 : -1)
      : (targetEnemy ? (targetEnemy.x >= botCenterX ? -1 : 1) : (botTarget.facing ? -botTarget.facing : -1));
    if (isRollDirectionSafe(botTarget, awayDir, currentArenaId, false) && rng() < profile.rollDamageChance) {
      chosenDir = awayDir;
    }
  } else if (
    brain.recentDamageTimer > 0 &&
    targetEnemy &&
    !targetEnemy.isDead &&
    brain.hasLos &&
    !(brain.backstabReactTimer > 0) &&
    !(brain.mobilityBackstabSuppressFrames > 0) &&
    !(brain.reactionTimer > 0)
  ) {
    const enemyCenterX = targetEnemy.x + (targetEnemy.w || 24) * 0.5;
    const awayDir = enemyCenterX >= botCenterX ? -1 : 1;
    const prefDir = (distToEnemy < 200)
      ? awayDir
      : (botTarget.strafeDir || brain.flankDir || awayDir);
    const dir = prefDir >= 0 ? 1 : -1;
    if (isRollDirectionSafe(botTarget, dir, currentArenaId, false)) {
      chosenDir = dir;
    } else if (isRollDirectionSafe(botTarget, -dir, currentArenaId, false)) {
      chosenDir = -dir;
    }
    if (chosenDir !== 0 && rng() >= profile.rollDamageChance) {
      chosenDir = 0;
    }
  } else if (
    (brain.state === 'FLANK' || brain.state === 'ENGAGE') &&
    brain.edgeStatus === 'DROP_TO_LEDGE' &&
    profile.rollDropLedgeChance > 0 &&
    (brain.verticalFlankMode === 'DROP_DOWN' || targetY > botTarget.y + 60)
  ) {
    const moveDir = bKeys?.right ? 1 : (bKeys?.left ? -1 : 0);
    if (moveDir !== 0 && isRollDirectionSafe(botTarget, moveDir, currentArenaId, true) && rng() < profile.rollDropLedgeChance * 0.15) {
      chosenDir = moveDir;
    }
  }

  if (chosenDir === 0) return false;
  if (!startPlayerRoll(botTarget, chosenDir)) return false;

  brain.mobilityRollCd = randomCooldown(profile.rollCooldownMin, profile.rollCooldownMax, rng);
  if (bKeys) {
    bKeys.up = false;
    bKeys.down = false;
    bKeys.left = chosenDir < 0;
    bKeys.right = chosenDir > 0;
  }
  return true;
}

export function tryBotAirJuke(botTarget, targetEnemy, ctx = {}) {
  const {
    brain,
    currentArenaId = 'ARENA_2',
    targetX = 0,
    targetY = 0,
    safeUnderFeet = null,
    rng = Math.random
  } = ctx;

  if (!botTarget || !brain || !hasJetpackEquipped(botTarget)) return false;
  ensureBotMobilityState(botTarget, brain);
  if (botTarget.onGround && !botTarget.isJumping) return false;
  if (botTarget.isDead || botTarget.isAcidDying || botTarget.isRolling || botTarget.isTurboFlying || botTarget.turboFlightHold) {
    return false;
  }
  if ((brain.mobilityJukeCd || 0) > 0) return false;

  const rf = ensureRaptorFlightState(botTarget);
  if (!rf || rf.jukeCooldown > 0 || rf.jukeTimer > 0) return false;

  const profile = getBotMobilityProfile(botTarget);
  const jetMax = getMaxJetFuel(botTarget);
  const curFuel = botTarget.jetFuel || 0;
  const inHazard = (brain.state === 'EVADE_HAZARD');
  const minFuel = inHazard
    ? RAPTOR_JUKE_FUEL_COST
    : Math.max(RAPTOR_JUKE_FUEL_COST, jetMax * profile.jukeMinFuelRatio);
  if (curFuel < minFuel) return false;

  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const botCenterY = botTarget.y + (botTarget.h || 70) * 0.5;
  let dirX = 0;
  let dirY = 0;
  let shouldJuke = false;

  if (inHazard) {
    if (rng() < profile.jukeHazardChance) {
      if (brain.hazardType === 'ACID') {
        dirX = (targetX - botCenterX) || (brain.hazardSafeDir || 1) * 120;
        dirY = -0.7;
        shouldJuke = true;
      } else if (brain.hazardType === 'ROCKET' || brain.hazardType === 'FIRE' || brain.hazardType === 'MOLOTOV') {
        dirX = (brain.hazardSafeDir || 1) * 0.72;
        dirY = -0.75;
        shouldJuke = true;
      } else {
        const hx = (typeof brain.hazardX === 'number') ? brain.hazardX : botCenterX;
        const hy = (typeof brain.hazardY === 'number') ? brain.hazardY : botCenterY;
        const hDist = Math.sqrt((botCenterX - hx) ** 2 + (botCenterY - hy) ** 2);
        const closeRadius = Math.max(150, (brain.hazardRadius || 160) * 0.85);
        if (hDist <= closeRadius) {
          dirX = (botCenterX - hx) || (brain.hazardSafeDir || 1) * 120;
          const dxMag = Math.max(40, Math.abs(dirX));
          dirX = Math.sign(dirX) * dxMag;
          dirY = -0.35 * dxMag;
          shouldJuke = true;
        }
      }
    }
  } else if (
    brain.recentDamageTimer > 0 &&
    targetEnemy &&
    !targetEnemy.isDead &&
    !(brain.backstabReactTimer > 0) &&
    !(brain.mobilityBackstabSuppressFrames > 0) &&
    !(brain.reactionTimer > 0)
  ) {
    if (rng() < profile.jukeDamageChance) {
      const enemyX = targetEnemy.x + (targetEnemy.w || 24) * 0.5;
      const awaySign = enemyX >= botCenterX ? -1 : 1;
      dirX = awaySign;
      dirY = -0.30;
      shouldJuke = true;
    }
  }

  if (!shouldJuke) return false;

  const len = Math.sqrt(dirX * dirX + dirY * dirY) || 1;
  dirX /= len;
  dirY /= len;

  const arenaW = getArenaHorizontalWidth(currentArenaId);
  if (inHazard && brain.hazardType === 'FIRE') {
    dirX = (brain.hazardSafeDir || (botTarget.x < arenaW * 0.5 ? 1 : -1)) * (brain.fireForceJetpack ? 0.35 : 0.72);
    dirY = brain.fireForceJetpack ? -0.92 : -0.68;
  } else if (inHazard && ((botTarget.x > arenaW - 850 && dirX > 0) || (botTarget.x < 850 && dirX < 0))) {
    dirX = (botTarget.x > arenaW * 0.5 ? -1 : 1) * 0.30;
    dirY = -0.95;
  }
  if (botTarget.x < 160) dirX = Math.abs(dirX) || 1;
  else if (botTarget.x > arenaW - 160) dirX = -(Math.abs(dirX) || 1);

  if (brain.overheadBlocked && dirY < 0) {
    dirY = 0.05;
    dirX = brain.underhangEscapeDir || (brain.overheadExitX >= botCenterX ? 1 : -1);
  }

  if (safeUnderFeet === null && (curFuel - RAPTOR_JUKE_FUEL_COST) < jetMax * 0.25) {
    dirY = Math.min(dirY, -0.45);
    const rescueX = (typeof brain.rescueTargetX === 'number') ? brain.rescueTargetX : arenaW * 0.5;
    dirX = (rescueX >= botCenterX ? 1 : -1) * Math.max(0.25, Math.abs(dirX));
  }

  if (!triggerRaptorAirJuke(botTarget, dirX, dirY, true)) return false;

  brain.mobilityJukeCd = randomCooldown(profile.jukeCooldownMin, profile.jukeCooldownMax, rng);
  return true;
}

function runTurboStep(botTarget, currentArenaId, ctxCamera) {
  _botTurboInputScratch.turboHoldActive = Boolean(botTarget.turboFlightHold);
  _botTurboInputScratch.keys = null;
  _botTurboInputScratch.leftStick = null;
  _botTurboInputScratch.activeArenaId = currentArenaId || 'ARENA_2';
  _botTurboInputScratch.camera = ctxCamera || camera;
  return updatePlayerTurboFlight(botTarget, _botTurboInputScratch);
}

export function updateBotTurboFlightDecision(botTarget, targetEnemy, bKeys, ctx = {}) {
  const {
    brain,
    currentArenaId = 'ARENA_2',
    botCenterX = botTarget ? (botTarget.x + (botTarget.w || 24) * 0.5) : 0,
    botCenterY = botTarget ? (botTarget.y + (botTarget.h || 70) * 0.5) : 0,
    feetY = botTarget ? (botTarget.y + (botTarget.h || 70)) : 0,
    targetX = botCenterX,
    targetY = botCenterY,
    safeUnderFeet = null,
    camera: ctxCamera = null
  } = ctx;

  if (!botTarget || !brain) return false;
  ensureBotMobilityState(botTarget, brain);

  const isHardBlocked = (
    !hasJetpackEquipped(botTarget) ||
    botTarget.isDead ||
    botTarget.isAcidDying ||
    (botTarget.acidDeath && botTarget.acidDeath.active) ||
    botTarget.isRolling ||
    (botTarget.staggerTimer || 0) > 0 ||
    (botTarget.staggerRecoveryTimer || 0) > 0 ||
    (botTarget.raptorFlight && botTarget.raptorFlight.jukeTimer > 0) ||
    (botTarget.rocketBoots && botTarget.rocketBoots.dashing)
  );
  if (isHardBlocked) {
    botTarget.turboFlightHold = false;
    botTarget._botTurboDirX = 0;
    botTarget._botTurboDirY = 0;
    brain.mobilityTurboHoldFrames = 0;
    runTurboStep(botTarget, currentArenaId, ctxCamera);
    return false;
  }

  const profile = getBotMobilityProfile(botTarget);
  const jetMax = getMaxJetFuel(botTarget);
  const curFuel = botTarget.jetFuel || 0;
  const fuelRatio = jetMax > 0 ? curFuel / jetMax : 0;
  const wasTurbo = Boolean(botTarget.isTurboFlying || botTarget.turboFlightHold);
  const isAirborne = !botTarget.onGround || botTarget.isJumping;
  const distToTarget = Math.sqrt((targetX - botCenterX) ** 2 + (targetY - botCenterY) ** 2);
  const arenaW = getArenaHorizontalWidth(currentArenaId);

  if (
    !isAirborne &&
    profile.turboRotateEnabled &&
    !brain.hazardActive &&
    !brain.overheadBlocked &&
    !brain.targetAboveBlocked &&
    !brain.edgeCliffAhead &&
    brain.state !== 'TAKE_COVER' &&
    brain.climbPhase !== 'EXIT_SHADOW' &&
    (brain.mobilityTurboCd || 0) <= 0 &&
    (brain.borderBounceTimer || 0) <= 0 &&
    !(brain.navActive && !brain.navWantsTurbo) &&
    botCenterX > 150 &&
    botCenterX < arenaW - 150
  ) {
    const canStartRotate = (
      (brain.state === 'FLANK' || brain.state === 'LOOT' || brain.state === 'PATROL') &&
      brain.verticalFlankMode !== 'DROP_DOWN' &&
      !brain.hasLos &&
      distToTarget > profile.turboRotateMinDist &&
      fuelRatio >= profile.turboMinEngageFuelRatio
    );
    if (canStartRotate && bKeys) {
      bKeys.up = true;
    }
  }

  let wantsTurbo = false;
  let isRecoverTurbo = false;
  let skipForwardAvoid = false;
  let vecX = 0;
  let vecY = -1;

  if (isAirborne && canUseTurboFlight(botTarget)) {
    const isRecover = Boolean(brain.state === 'RECOVER' || brain.rescueActive);
    const isVerticalEscape = Boolean(brain.verticalEscapeActive && !brain.verticalEscapeFuelRest);
    const isGapCross = Boolean(brain.verticalFlankMode === 'GAP_CROSS' && (brain.gapCrossTimer || 0) > 0 && !brain.overheadBlocked);
    const isAscendClear = Boolean(brain.climbPhase === 'ASCEND_CLEAR' && !brain.overheadBlocked && !brain.targetAboveBlocked && botTarget.y > (brain.climbClearY || targetY) + 24);
    const inHazard = (brain.state === 'EVADE_HAZARD');

    if (isRecover) {
      isRecoverTurbo = true;
      const rescueX = (typeof brain.rescueTargetX === 'number') ? brain.rescueTargetX : arenaW * 0.5;
      const rescueY = (typeof brain.rescueTargetY === 'number') ? brain.rescueTargetY : (botTarget.y - 80);
      const safelyAboveLedge = (
        safeUnderFeet !== null &&
        Math.abs(botCenterX - rescueX) < 60 &&
        feetY < rescueY - 12 &&
        (botTarget.vy || 0) <= 1.0
      );
      const hasRecFuel = wasTurbo ? (curFuel > 0) : (fuelRatio >= profile.turboRecoverMinFuelRatio);
      const needRecTrigger = wasTurbo || targetY < botTarget.y - 40 || (botTarget.vy || 0) > 3.5;

      if (!safelyAboveLedge && hasRecFuel && needRecTrigger) {
        wantsTurbo = true;
        if (brain.overheadBlocked) {
          const ceilClearance = (brain.overheadCeilingY > -Infinity) ? (botTarget.y - brain.overheadCeilingY) : Infinity;
          vecX = (brain.overheadExitX - botCenterX) || ((brain.underhangEscapeDir || 1) * 120);
          vecY = (botTarget.vy || 0) > 2.0 ? -0.20 * Math.abs(vecX) : 0.0;
          if (ceilClearance < 34) {
            vecY = Math.max(0, vecY);
          }
        } else if (brain.lastOverhangClearTimer > 0 && feetY > rescueY + 14) {
          vecX = (brain.lastOverhangExitDir || 0) * 0.20;
          vecY = -1.0;
        } else {
          vecX = rescueX - botCenterX;
          vecY = (rescueY - 72) - botCenterY;
        }
      }
    } else if (isGapCross) {
      const gapX = (typeof brain.gapCrossTargetX === 'number') ? brain.gapCrossTargetX : targetX;
      const gapY = (typeof brain.gapCrossTargetY === 'number') ? brain.gapCrossTargetY : targetY;
      const gapDistX = Math.abs(gapX - botCenterX);
      const overTargetIsland = (safeUnderFeet !== null && gapDistX < 90 && feetY <= gapY + 10);
      const canEngageGap = gapDistX > 140 && fuelRatio >= profile.turboGapCrossMinFuelRatio;
      const canContinueGap = wasTurbo && gapDistX > 70 && fuelRatio > 0.14;

      if (!overTargetIsland && (canEngageGap || canContinueGap)) {
        wantsTurbo = true;
        vecX = gapX - botCenterX;
        vecY = (gapY - 84) - botCenterY;
        if (gapDistX > 120 && vecY > -gapDistX * 0.18) {
          vecY = -gapDistX * 0.24;
        }
      }
    } else if (isVerticalEscape) {
      if (brain.verticalEscapePhase === 'CLIMB' && (botTarget.y - brain.verticalEscapeTargetY) > 160 && fuelRatio >= (wasTurbo ? 0.14 : 0.30)) {
        wantsTurbo = true;
        skipForwardAvoid = true;
        vecX = (brain.verticalEscapeTargetX - botCenterX) * 0.5;
        vecY = -180;
      } else if (brain.verticalEscapePhase === 'CLEAR_LIP' && wasTurbo && fuelRatio > 0.16) {
        wantsTurbo = true;
        vecX = (brain.verticalEscapeClearX || targetX) - botCenterX;
        vecY = Math.min(0, (brain.verticalEscapeTargetY - botTarget.y) * 1.2);
      }
    } else if (isAscendClear && fuelRatio >= (brain.climbShaftExitActive ? (wasTurbo ? 0.14 : 0.25) : (wasTurbo ? 0.18 : 0.35))) {
      wantsTurbo = true;
      if (brain.climbShaftExitActive) {
        skipForwardAvoid = true;
        vecX = ((brain.climbExitX || botCenterX) - botCenterX) * 0.65;
        vecY = -180;
      } else {
        vecX = ((brain.climbDir || 1) * 36) + ((brain.climbExitX || botCenterX) - botCenterX) * 0.25;
        vecY = -140;
      }
    } else if (brain.navActive && brain.navWantsTurbo && !brain.navFuelRest && fuelRatio >= (wasTurbo ? 0.12 : 0.24)) {
      wantsTurbo = true;
      vecX = brain.navFlyVecX || 0;
      vecY = brain.navFlyVecY || -120;
      skipForwardAvoid = Math.abs(vecX) < 40 && vecY < -80;
    } else if (inHazard && (profile.turboEvadeHazardAir || (brain.hazardType === 'FIRE' && brain.fireForceJetpack))) {
      const hasHazFuel = wasTurbo ? (fuelRatio > 0.14) : (fuelRatio >= (brain.hazardType === 'FIRE' && brain.fireForceJetpack ? 0.22 : 0.30));
      if (hasHazFuel) {
        if (brain.hazardType === 'ACID') {
          wantsTurbo = true;
          vecX = targetX - botCenterX;
          vecY = (targetY - 40) - botCenterY;
        } else if (brain.hazardType === 'FIRE') {
          const hx = (typeof brain.hazardX === 'number') ? brain.hazardX : botCenterX;
          const hy = (typeof brain.hazardY === 'number') ? brain.hazardY : botCenterY;
          const hDist = Math.sqrt((botCenterX - hx) ** 2 + (botCenterY - hy) ** 2);
          const closeRadius = Math.max(180, brain.hazardRadius || 180);
          if (brain.fireForceJetpack || hDist <= closeRadius) {
            wantsTurbo = true;
            const fDir = brain.hazardSafeDir || (botCenterX >= hx ? 1 : -1);
            vecX = fDir * (brain.fireForceJetpack ? 95 : 155);
            vecY = brain.fireForceJetpack ? -170 : -95;
          }
        } else if (brain.hazardType === 'ROCKET' || brain.hazardType === 'MOLOTOV' || brain.hazardType === 'FALLING_BLOCK') {
          const hx = (typeof brain.hazardX === 'number') ? brain.hazardX : botCenterX;
          const hy = (typeof brain.hazardY === 'number') ? brain.hazardY : botCenterY;
          const hDist = Math.sqrt((botCenterX - hx) ** 2 + (botCenterY - hy) ** 2);
          const closeRadius = Math.max(180, brain.hazardRadius || 180);
          if (hDist <= closeRadius) {
            wantsTurbo = true;
            vecX = (brain.hazardSafeDir || (botCenterX >= hx ? 1 : -1)) * 140;
            vecY = (brain.hazardType === 'FALLING_BLOCK') ? -24 : -110;
          }
        } else {
          const hx = (typeof brain.hazardX === 'number') ? brain.hazardX : botCenterX;
          const hy = (typeof brain.hazardY === 'number') ? brain.hazardY : botCenterY;
          const hDist = Math.sqrt((botCenterX - hx) ** 2 + (botCenterY - hy) ** 2);
          const closeRadius = Math.max(150, (brain.hazardRadius || 160) * 0.85);
          if (hDist <= closeRadius) {
            wantsTurbo = true;
            vecX = (botCenterX - hx) || ((brain.hazardSafeDir || 1) * 160);
            if (safeUnderFeet !== null && hy < botCenterY - 40) {
              vecY = Math.max(80, botCenterY - hy);
            } else {
              vecY = -Math.max(48, Math.abs(vecX) * 0.30);
            }
            if ((botTarget.x > arenaW - 800 && vecX > 0) || (botTarget.x < 800 && vecX < 0)) {
              vecX = (botTarget.x > arenaW * 0.5 ? -1 : 1) * Math.max(40, Math.abs(vecX) * 0.35);
              vecY = -Math.max(120, Math.abs(vecX));
            }
          }
        }
        if (wantsTurbo && brain.overheadBlocked && vecY < 0) {
          vecX = brain.hazardType === 'FIRE'
            ? (brain.hazardSafeDir || 1) * 140
            : ((brain.overheadExitX - botCenterX) || ((brain.underhangEscapeDir || 1) * 120));
          vecY = 0;
        }
      }
    } else if (brain.state === 'RETREAT' && profile.turboRotateEnabled && !brain.overheadBlocked && fuelRatio >= (wasTurbo ? 0.20 : 0.35)) {
      wantsTurbo = true;
      vecX = (brain.retreatTargetX || targetX) - botCenterX;
      vecY = -48;
      if (botTarget.x < 140 && vecX < 0) vecX = Math.abs(vecX) || 120;
      else if (botTarget.x > arenaW - 140 && vecX > 0) vecX = -(Math.abs(vecX) || 120);
    } else if (
      profile.turboRotateEnabled &&
      !(brain.navActive && !brain.navWantsTurbo) &&
      !brain.overheadBlocked &&
      !brain.targetAboveBlocked &&
      brain.climbPhase !== 'EXIT_SHADOW' &&
      brain.verticalFlankMode !== 'DROP_DOWN' &&
      (brain.state === 'FLANK' || brain.state === 'LOOT' || brain.state === 'PATROL')
    ) {
      const canEngageRot = (
        !wasTurbo &&
        (brain.mobilityTurboCd || 0) <= 0 &&
        distToTarget > profile.turboRotateMinDist &&
        fuelRatio >= profile.turboMinEngageFuelRatio &&
        (!brain.hasLos || distToTarget > 650)
      );
      const canContinueRot = (
        wasTurbo &&
        distToTarget > profile.turboRotateStopDist &&
        fuelRatio > profile.turboExitFuelRatio &&
        (!brain.hasLos || distToTarget > 420)
      );
      if (canEngageRot || canContinueRot) {
        wantsTurbo = true;
        vecX = targetX - botCenterX;
        vecY = (targetY - 48) - botCenterY;
        if (botTarget.x < 140 && vecX < 0) vecX = Math.abs(vecX) || 120;
        else if (botTarget.x > arenaW - 140 && vecX > 0) vecX = -(Math.abs(vecX) || 120);
      }
    }
  }

  if (wantsTurbo) {
    if (!skipForwardAvoid) {
      const avoid = adjustTurboVectorForObstacles(botTarget, vecX, vecY, currentArenaId, brain);
      if (avoid.adjusted) {
        vecX = avoid.vecX;
        vecY = avoid.vecY;
      }
    }
    const mag = Math.sqrt(vecX * vecX + vecY * vecY);
    if (mag >= TURBO_FLIGHT_CONFIG.INPUT_DEADZONE) {
      botTarget._botTurboDirX = vecX / mag;
      botTarget._botTurboDirY = vecY / mag;
    } else {
      botTarget._botTurboDirX = 0;
      botTarget._botTurboDirY = -1;
    }
    botTarget.turboFlightHold = true;
    brain.mobilityTurboHoldFrames++;
  } else {
    if (wasTurbo && !isRecoverTurbo) {
      brain.mobilityTurboCd = Math.max(brain.mobilityTurboCd || 0, 24);
    }
    botTarget.turboFlightHold = false;
    botTarget._botTurboDirX = 0;
    botTarget._botTurboDirY = 0;
    brain.mobilityTurboHoldFrames = 0;
  }

  const turboActive = runTurboStep(botTarget, currentArenaId, ctxCamera);
  if ((turboActive || botTarget.isTurboFlying) && bKeys) {
    bKeys.up = false;
    bKeys.down = false;
    bKeys.left = false;
    bKeys.right = false;
  }
  return turboActive;
}

export function updateBotMobility(botTarget, targetEnemy, bKeys, ctx = {}) {
  const brain = ctx.brain;
  if (!botTarget || !brain) return false;
  updateBotDamageTracker(botTarget, brain);

  if (botTarget.isRolling) {
    if (bKeys) {
      bKeys.up = false;
      bKeys.down = false;
    }
    botTarget.turboFlightHold = false;
    botTarget._botTurboDirX = 0;
    botTarget._botTurboDirY = 0;
    brain.mobilityTurboHoldFrames = 0;
    runTurboStep(botTarget, ctx.currentArenaId, ctx.camera);
    return false;
  }

  if (tryBotTacticalRoll(botTarget, targetEnemy, bKeys, ctx)) {
    return true;
  }

  if (tryBotAirJuke(botTarget, targetEnemy, ctx)) {
    botTarget.turboFlightHold = false;
    botTarget._botTurboDirX = 0;
    botTarget._botTurboDirY = 0;
    return true;
  }

  return updateBotTurboFlightDecision(botTarget, targetEnemy, bKeys, ctx);
}
