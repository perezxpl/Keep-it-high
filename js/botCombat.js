// =========================================================================
// BOTCOMBAT.JS - UMIEJETNOSCI KLASOWE, JETPACK RECOVER, STRAFE, GRANATY 2.5S
// Czysty modul bez importow zwrotnych do bot.js / player.js / botNavigation.js
// =========================================================================

import { WEAPONS } from './weapons/transform.js';
import { getJetpackFlamePalette } from './player/jetpack.js';

/**
 * Taktyczny rzut granatem 2.5s (bez gotowania do wybuchu w dloni, obsluga rzutu za oslone)
 */
export function tryBotGrenadeThrow(botTarget, targetEnemy, ctx, deps) {
  const { canEngageTarget, distToEnemy, diffCfg, brain } = ctx;
  const { throwTacticalGrenade } = deps;
  if (!botTarget || typeof throwTacticalGrenade !== 'function') return;
  if (botTarget.isRolling || botTarget.isTurboFlying || botTarget.turboFlightHold) return;

  // Zawsze natychmiast wypuszczaj granat jesli jest juz odbezpieczony (nigdy nie gotuj 2.5s w dloni)
  if (botTarget.throwAnim && botTarget.throwAnim.active && botTarget.throwAnim.aiming) {
    throwTacticalGrenade(
      botTarget,
      botTarget.throwAnim.targetX,
      botTarget.throwAnim.targetY,
      botTarget.throwAnim.power || 1.0
    );
    return;
  }

  if (botTarget.grenadeCooldown > 0) return;
  if (brain && (brain.rescueActive || brain.hazardActive || brain.backstabReactTimer > 0 || brain.reactionTimer > 0)) return;
  if (distToEnemy < 180) return;
  if (!canEngageTarget || botTarget.decisionTimer > 1) return;

  const chance = diffCfg.grenadeChance || 0;
  if (chance <= 0) return;

  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const botCenterY = botTarget.y + (botTarget.h || 70) * 0.5;

  if (targetEnemy && !targetEnemy.isDead && (!brain || brain.hasLos) && distToEnemy >= 220 && distToEnemy <= 520) {
    if (Math.random() < chance) {
      throwTacticalGrenade(botTarget, targetEnemy.x + (targetEnemy.w || 24) * 0.5, targetEnemy.y + (targetEnemy.h || 70) * 0.5, 1.0);
      botTarget.grenadeCooldown = diffCfg.grenadeCooldown;
    }
    return;
  }

  // Rzut lobem za oslone gdy bot pamieta ostatnia pozycje wroga (poziom 2 i 3 czesciej)
  if (brain && !brain.hasLos && brain.memoryTimer > 35 && brain.canLobGrenadeOverCover) {
    const distLast = Math.hypot(brain.lastKnownX - botCenterX, brain.lastKnownY - botCenterY);
    if (distLast >= 190 && distLast <= 480) {
      const lobChance = chance * (diffCfg.level === 3 ? 1.45 : (diffCfg.level === 2 ? 1.1 : 0.4));
      if (Math.random() < lobChance) {
        const arcLift = Math.max(32, Math.min(110, distLast * 0.24));
        throwTacticalGrenade(botTarget, brain.lastKnownX, brain.lastKnownY - arcLift, 1.0);
        botTarget.grenadeCooldown = diffCfg.grenadeCooldown;
      }
    }
  }
}

/**
 * Umiejetnosci specjalne klas: Enforcer (Blast Jump & Ground Slam) oraz Striker (Rocket Boots Dash)
 */
export function updateBotClassAbilities(botTarget, targetEnemy, bKeys, ctx, deps) {
  const {
    isAirborne,
    isEnforcer,
    isStriker,
    botCenterX,
    botCenterY,
    distToEnemy,
    diffCfg,
    isA1,
    isA2,
    isA3,
    currentArenaId,
    spawnGrass,
    brain
  } = ctx;
  const {
    triggerEnforcerBlastJump,
    triggerEnforcerGroundSlam,
    triggerStrikerAirDash,
    triggerStrikerGroundDash,
    getSafeSurfaceBelow
  } = deps;

  if (!botTarget || botTarget.isRolling || botTarget.isTurboFlying || botTarget.turboFlightHold) return;

  if (isEnforcer) {
    if (botTarget.onGround && !botTarget.isJumping && botTarget.enforcerBlastCooldown <= 0) {
      let shouldBlast = false;
      let bDirX = 0;

      if (targetEnemy && !targetEnemy.isDead && distToEnemy < 100 && (!brain || !brain.edgeCliffAhead)) {
        shouldBlast = true;
        bDirX = Math.sign(targetEnemy.x - botCenterX) * 0.6;
      } else if ((isA2 && botTarget.y > 900) || (isA3 && botCenterX >= 1540 && botCenterX <= 2860 && botTarget.y > 1150) || (isA1 && botTarget.y > 3450)) {
        shouldBlast = true;
        bDirX = (botCenterX < 2000 ? 1.0 : -1.0);
      }

      if (shouldBlast) {
        triggerEnforcerBlastJump(botTarget, bDirX, spawnGrass);
        bKeys.up = false;
        botTarget.enforcerBlastCooldown = diffCfg.enforcerStompCooldown;
      }
    } else if (isAirborne && !botTarget.isGroundSlamming && (!botTarget.enforcerGroundSlamCooldown || botTarget.enforcerGroundSlamCooldown <= 0) && (botTarget.vy || 0) > -1.5) {
      if (targetEnemy && !targetEnemy.isDead) {
        const safeUnder = getSafeSurfaceBelow(botCenterX, botTarget.y + botTarget.h + 8, currentArenaId);
        if (safeUnder !== null) {
          const enemyMidX = targetEnemy.x + (targetEnemy.w || 24) * 0.5;
          const xDiff = enemyMidX - botCenterX;
          const yDiff = targetEnemy.y - botTarget.y;
          if (Math.abs(xDiff) < 42 && yDiff > 50 && yDiff < 320) {
            botTarget.vx = Math.sign(xDiff) * Math.min(2.0, Math.abs(xDiff) * 0.08);
            triggerEnforcerGroundSlam(botTarget);
            botTarget.enforcerGroundSlamCooldown = 180;
          }
        }
      }
    }
  }

  if (isStriker && botTarget.strikerDashCooldown <= 0) {
    const isAirborneNow = botTarget.isJumping || !botTarget.onGround;
    const isGroundedNow = botTarget.onGround && !botTarget.isJumping;
    const jetMax = botTarget.jetMax || 144;
    const airDashCost = jetMax * 0.50;
    const groundDashCost = jetMax * 0.15;

    if (isAirborneNow && (botTarget.jetFuel || 0) >= airDashCost) {
      let triggerAir = false;
      let nx = 0;
      let ny = 0;

      if (brain && brain.rescueActive && (botTarget.vy || 0) > 0.2) {
        if (!brain.overheadBlocked) {
          const feetY = botTarget.y + (botTarget.h || 70);
          if (brain.lastOverhangClearTimer > 0 && feetY > (brain.rescueTargetY || botCenterY) + 18) {
            // Po wyjsciu spod nawisu wznos sie pionowo w gore zamiast w bok skaly
            nx = 0;
            ny = -0.95;
            triggerAir = true;
          } else {
            const dxR = (brain.rescueTargetX || 2000) - botCenterX;
            const dyR = ((brain.rescueTargetY || botCenterY) - 45) - botCenterY;
            const rMag = Math.hypot(dxR, dyR) || 1;
            nx = dxR / rMag;
            ny = Math.min(-0.35, Math.max(-0.85, dyR / rMag));
            triggerAir = true;
          }
        }
      } else if (targetEnemy && !targetEnemy.isDead && distToEnemy >= 140 && distToEnemy <= 380 && (!brain || (brain.hasLos && !brain.overheadBlocked)) && (botTarget.jetFuel || 0) >= jetMax * 0.75) {
        const dxE = (targetEnemy.x + (targetEnemy.w || 24) / 2) - botCenterX;
        const dyE = (targetEnemy.y + (targetEnemy.h || 70) / 2) - botCenterY;
        const dMag = Math.hypot(dxE, dyE) || 1;
        nx = dxE / dMag;
        ny = Math.max(-0.8, Math.min(0.4, dyE / dMag));
        triggerAir = true;
      }

      if (triggerAir) {
        botTarget.jetFuel = Math.max(0, botTarget.jetFuel - airDashCost);
        triggerStrikerAirDash(botTarget, nx, ny, 1.0);
        botTarget.strikerDashCooldown = diffCfg.strikerAirCooldown;
      }
    } else if (isGroundedNow && (botTarget.jetFuel || 0) >= jetMax * 0.42) {
      let triggerGround = false;
      let gDir = 0;

      const safeForDash = !brain || (brain.edgeStatus === 'SAFE_WALK' && !brain.edgeCliffAhead && brain.verticalFlankMode === 'NONE');
      if (brain && brain.hazardActive && brain.hazardUrgency >= 2 && !brain.edgeCliffAhead) {
        gDir = brain.hazardSafeDir || 1;
        triggerGround = true;
      } else if (targetEnemy && !targetEnemy.isDead && distToEnemy > 290 && safeForDash && (!brain || brain.hasLos)) {
        gDir = Math.sign(targetEnemy.x - botCenterX) || botTarget.facing || 1;
        triggerGround = true;
      } else if (targetEnemy && !targetEnemy.isDead && botTarget.hp < 35 && distToEnemy < 180 && safeForDash) {
        gDir = -Math.sign(targetEnemy.x - botCenterX) || -botTarget.facing || -1;
        triggerGround = true;
      }

      if (triggerGround && gDir !== 0) {
        botTarget.jetFuel = Math.max(0, botTarget.jetFuel - groundDashCost);
        triggerStrikerGroundDash(botTarget, gDir, 'STICK', 1.0);
        botTarget.strikerDashCooldown = diffCfg.strikerGroundCooldown;
      }
    }
  }
}

/**
 * Lot jetpackiem z rezerwa paliwa (>= 28%) oraz priorytetowym trybem ratunkowym RECOVER
 */
export function updateBotJetpackFlight(botTarget, targetEnemy, bKeys, ctx, deps) {
  const {
    isEnforcer,
    isRaptor,
    isAirborne,
    isA1,
    isA2,
    isA3,
    isA5,
    currentArenaId,
    botCenterX,
    targetY,
    isUnderFigure,
    distToEnemy,
    diffCfg,
    acidHazardY,
    brain
  } = ctx;
  const {
    shouldBotJetpackAssistStep,
    getSafeSurfaceBelow,
    getJetpackNozzlePos,
    spawnJetpackSparks
  } = deps;

  if (botTarget.isTurboFlying || botTarget.turboFlightHold || botTarget.isRolling) {
    if (botTarget.isRolling) {
      botTarget.isJetpacking = false;
      botTarget.jetpackPower = 0;
    }
    return;
  }

  let wantsJetpack = false;
  let hoverMode = false;
  const jetMax = botTarget.jetMax || 144;
  const curFuel = botTarget.jetFuel || 0;
  const hasFuelReserve = curFuel > jetMax * 0.28;
  const feetY = botTarget.y + (botTarget.h || 70);
  const overheadBlocked = !!(brain && brain.overheadBlocked);
  const ceilClearance = (brain && brain.overheadCeilingY > -Infinity) ? (botTarget.y - brain.overheadCeilingY) : Infinity;
  const gapCrossActive = !!(brain && brain.gapCrossTimer > 0 && curFuel > jetMax * 0.22);

  if (brain && (brain.verticalFlankMode !== 'CLIMB_AROUND' || overheadBlocked || ceilClearance < 115)) {
    brain.climbThrustActive = false;
  }

  if (!isEnforcer && isAirborne && curFuel > jetMax * 0.02) {
    const safeDirectlyUnder = getSafeSurfaceBelow(botCenterX, feetY + 8, currentArenaId);
    const extremeDanger = !!(
      (isA2 && feetY > acidHazardY - 120) ||
      (isA3 && botCenterX >= 1540 && botCenterX <= 2860 && feetY > 1250) ||
      (isA1 && feetY > 3480)
    );
    const isEmergency = !!(
      extremeDanger ||
      (!gapCrossActive && (
        (brain && brain.rescueActive) ||
        (safeDirectlyUnder === null && (botTarget.vy || 0) > -0.6) ||
        (isA2 && feetY > acidHazardY - 170) ||
        (isA3 && botCenterX >= 1540 && botCenterX <= 2860 && feetY > 1200) ||
        (isA1 && feetY > 3500)
      ))
    );
    const wantsClimb = !!(
      isEmergency ||
      (brain && brain.verticalFlankMode === 'CLIMB_AROUND') ||
      targetY < botTarget.y - 52
    );

    // 0. NAJWYZSZY PRIORYTET POD NAWISEM: wylot poziomy do exitX + delikatny hover bez walenia w brzuch gory
    if (overheadBlocked && wantsClimb) {
      const escDir = (brain.underhangEscapeDir || (brain.overheadExitX >= botCenterX ? 1 : -1));
      if (escDir < 0) {
        bKeys.left = true;
        bKeys.right = false;
      } else {
        bKeys.right = true;
        bKeys.left = false;
      }

      const vy = botTarget.vy || 0;
      if (ceilClearance < 34) {
        // Zbyt blisko brzucha skaly: nie dobijaj w gore, podtrzymuj tylko przy szybkim spadaniu
        if (vy > 2.1) {
          wantsJetpack = true;
          hoverMode = true;
        }
      } else if (vy > 0.25 || (isEmergency && vy > -0.15 && ceilClearance > 54)) {
        wantsJetpack = true;
        hoverMode = true;
      }
    } else if (isEmergency) {
      // 1. RECOVER na otwartym niebie: po wyjsciu spod nawisu najpierw wzbij sie nad krawedz, potem laduj
      const targetLedgeX = brain ? brain.rescueTargetX : 2000;
      const targetLedgeY = brain ? brain.rescueTargetY : 1600;
      const clearingLip = !!(brain && brain.lastOverhangClearTimer > 0 && feetY > targetLedgeY + 14);

      if (clearingLip) {
        if (brain.lastOverhangExitDir < 0) {
          if (botCenterX > brain.lastOverhangMinX - 30) {
            bKeys.left = true;
            bKeys.right = false;
          } else {
            bKeys.left = false;
            bKeys.right = false;
          }
        } else if (brain.lastOverhangExitDir > 0) {
          if (botCenterX < brain.lastOverhangMaxX + 30) {
            bKeys.right = true;
            bKeys.left = false;
          } else {
            bKeys.left = false;
            bKeys.right = false;
          }
        }
        wantsJetpack = true;
      } else {
        if (!isUnderFigure) {
          if (botCenterX > targetLedgeX + 24) {
            bKeys.left = true;
            bKeys.right = false;
          } else if (botCenterX < targetLedgeX - 24) {
            bKeys.right = true;
            bKeys.left = false;
          }
        }

        if ((botTarget.vy || 0) > -0.4 || botTarget.y > targetLedgeY + 30) {
          wantsJetpack = true;
        } else if ((botTarget.vy || 0) < -1.8) {
          if (brain) {
            brain.rescuePulseCounter = (brain.rescuePulseCounter + 1) % 3;
            wantsJetpack = brain.rescuePulseCounter !== 2;
          } else {
            wantsJetpack = true;
          }
        } else {
          wantsJetpack = true;
        }
      }
    } else if (gapCrossActive && !overheadBlocked) {
      // 2A. Swiadomy przelot GAP_CROSS nad szczelina w strone gornej powierzchni sasiedniej wyspy
      if (brain.gapCrossDir < 0) {
        bKeys.left = true;
        bKeys.right = false;
      } else if (brain.gapCrossDir > 0) {
        bKeys.right = true;
        bKeys.left = false;
      }
      const destY = (brain.gapCrossTargetY || targetY) - 52;
      if (botTarget.y > destY || (botTarget.vy || 0) > -0.35) {
        wantsJetpack = true;
      } else if ((botTarget.vy || 0) < -2.0) {
        brain.rescuePulseCounter = (brain.rescuePulseCounter + 1) % 3;
        wantsJetpack = brain.rescuePulseCounter !== 2;
      } else {
        wantsJetpack = true;
      }
    } else if (!overheadBlocked) {
      // 2B. Ciagly ciag w CLIMB_AROUND (ceilClearance >= 115, start >= 35%, rezerwa 25%) oraz zwykly lot (> 28%)
      const isClimbAround = !!(brain && brain.verticalFlankMode === 'CLIMB_AROUND');
      const isExitShadow = !!(brain && brain.climbPhase === 'EXIT_SHADOW');
      const isAscendClear = !!(brain && brain.climbPhase === 'ASCEND_CLEAR' && !isUnderFigure && botTarget.y > (brain.climbClearY || targetY) + 24);
      const isTakeCover = !!(brain && brain.state === 'TAKE_COVER');
      const clearingClimbLip = !!(isClimbAround && !isExitShadow && brain.lastOverhangClearTimer > 0 && feetY > targetY + 16 && botTarget.y > (brain.lastOverhangTopY || -Infinity));
      if (clearingClimbLip) {
        if (brain.lastOverhangExitDir < 0 && botCenterX > brain.lastOverhangMinX - 32) {
          bKeys.left = true;
          bKeys.right = false;
        } else if (brain.lastOverhangExitDir > 0 && botCenterX < brain.lastOverhangMaxX + 32) {
          bKeys.right = true;
          bKeys.left = false;
        }
      }

      if (isExitShadow || isTakeCover) {
        brain.climbThrustActive = false;
      } else if (isAscendClear && curFuel > jetMax * 0.16) {
        wantsJetpack = true;
        brain.climbThrustActive = true;
      } else if (isClimbAround && ceilClearance >= 115) {
        if (!brain.climbThrustActive && curFuel >= jetMax * 0.35 && targetY < botTarget.y - 38) {
          brain.climbThrustActive = true;
        }
        if (brain.climbThrustActive) {
          if (curFuel <= jetMax * 0.25 || botTarget.y <= targetY + 32) {
            brain.climbThrustActive = false;
          } else if (!isUnderFigure) {
            wantsJetpack = true;
          }
        }
      }

      if (!wantsJetpack && hasFuelReserve && !isExitShadow && !isTakeCover) {
        const isGapCross = !!(brain && brain.verticalFlankMode === 'GAP_CROSS');
        if (
          clearingClimbLip ||
          isGapCross ||
          (targetY < botTarget.y - 52 && !isUnderFigure) ||
          shouldBotJetpackAssistStep(botTarget, bKeys, isUnderFigure, isA5)
        ) {
          wantsJetpack = true;
        }

        const isDroppingDown = !!(brain && brain.verticalFlankMode === 'DROP_DOWN');
        if (!isDroppingDown && isRaptor && diffCfg.kitingEnabled !== false && targetEnemy && !targetEnemy.isDead) {
          if (distToEnemy < 125 && !isUnderFigure) {
            bKeys.up = true;
            wantsJetpack = true;
            if (!brain || !brain.edgeCliffAhead) {
              if (targetEnemy.x > botCenterX) {
                bKeys.left = true;
                bKeys.right = false;
              } else {
                bKeys.right = true;
                bKeys.left = false;
              }
            }
          } else if (botTarget.y > targetEnemy.y - 110 && !isUnderFigure) {
            wantsJetpack = true;
          }
          if (botTarget.y < targetEnemy.y - 60 && (botTarget.vy || 0) > 0.1 && !isUnderFigure) {
            botTarget.vy = Math.min(botTarget.vy * 0.45, 0.35);
            wantsJetpack = true;
          }
        }
      }
    }
  }

  if (wantsJetpack) {
    botTarget.isJetpacking = true;
    botTarget.jetpackPower = hoverMode ? 0.65 : 1.0;
    const lift = hoverMode ? 0.56 : 0.72;
    const maxRise = hoverMode ? -1.8 : -6.8;
    botTarget.vy = Math.max(maxRise, (botTarget.vy || 0) - lift);
    botTarget.jetFuel = Math.max(0, curFuel - (hoverMode ? 0.44 : 0.70));

    const nozzle = getJetpackNozzlePos(botTarget);
    const flameCol = (botTarget.team === 'CYAN') ? '#00e5ff' : '#f97316';
    const flameColors = getJetpackFlamePalette(flameCol).particles;
    spawnJetpackSparks(nozzle.x, nozzle.y, botTarget.facing, hoverMode ? 1 : 2, flameColors, botTarget.vx || 0, botTarget.vy || 0, nozzle.angle);
  } else {
    botTarget.isJetpacking = false;
    botTarget.jetpackPower = 0;
  }
}

/**
 * Strafe bojowy skalowany po trudnosci oraz bezpieczny wzgledem krawedzi
 */
export function updateBotCombatStrafe(botTarget, targetEnemy, bKeys, ctx) {
  const { distToEnemy, diffCfg, brain, currentArenaId, checkLookAheadEdge, evaluateLookAheadEdge, isUnderFigure } = ctx;
  if (!targetEnemy || targetEnemy.isDead) return;
  if (botTarget.isRolling || botTarget.isTurboFlying || botTarget.turboFlightHold) {
    botTarget.strafeDir = 0;
    botTarget.strafeTimer = 0;
    return;
  }
  if (isUnderFigure) {
    botTarget.strafeDir = 0;
    botTarget.strafeTimer = 0;
    return;
  }
  if (
    brain && (
      brain.rescueActive ||
      brain.hazardActive ||
      brain.state === 'TAKE_COVER' ||
      brain.state === 'RETREAT' ||
      (brain.edgeCommitTimer || 0) > 0 ||
      (brain.macroDetourTimer || 0) > 0 ||
      brain.climbPhase === 'EXIT_SHADOW' ||
      brain.unstuckActionTimer > 0 ||
      (brain.borderBounceTimer || 0) > 0 ||
      (brain.edgeBrakeTimer || 0) > 0 ||
      brain.edgeCliffAhead ||
      brain.overheadBlocked ||
      (brain.underhangLockTimer || 0) > 0 ||
      (brain.overheadBlocked === undefined && brain.overheadExitX !== null && brain.overheadExitX !== undefined && brain.overheadExitX !== 0)
    )
  ) {
    botTarget.strafeDir = 0;
    botTarget.strafeTimer = 0;
    return;
  }
  if (brain && !brain.hasLos) return;

  const jetMax = botTarget.jetMax || 144;
  const strafeFreq = diffCfg?.strafeFreq ?? 0.6;
  if (botTarget.idleDecisionTimer <= 0) {
    botTarget.idleDecisionTimer = Math.floor(Math.random() * 38 + 24);
    if (botTarget.currentWeapon === WEAPONS.SNIPER) {
      if (distToEnemy > 280 && Math.random() < 0.45) {
        bKeys.down = true;
        botTarget.crouchTimer = Math.floor(Math.random() * 35 + 25);
      } else {
        botTarget.strafeDir = 0;
        botTarget.strafeTimer = 0;
      }
    } else if (Math.random() < strafeFreq) {
      botTarget.strafeDir = Math.random() < 0.5 ? -1 : 1;
      botTarget.strafeTimer = Math.floor(Math.random() * 16 + 10);
      if (diffCfg?.level === 3 && botTarget.onGround && !botTarget.isJumping && Math.random() < 0.25 && (botTarget.jetFuel || 0) > jetMax * 0.35) {
        bKeys.up = true;
      }
    } else {
      botTarget.strafeDir = 0;
      botTarget.strafeTimer = 0;
    }
  }

  if (botTarget.strafeTimer > 0 && botTarget.strafeDir !== 0) {
    let dir = botTarget.strafeDir;
    const isDirUnsafe = (checkDir) => {
      if (!botTarget.onGround) return false;
      if (typeof evaluateLookAheadEdge === 'function') {
        return evaluateLookAheadEdge(botTarget, checkDir, currentArenaId, null) !== 'SAFE_WALK';
      }
      if (typeof checkLookAheadEdge === 'function') {
        return Boolean(checkLookAheadEdge(botTarget, checkDir, currentArenaId));
      }
      return false;
    };
    if (isDirUnsafe(dir)) {
      dir = -dir;
      if (isDirUnsafe(dir)) {
        botTarget.strafeDir = 0;
        botTarget.strafeTimer = 0;
        return;
      }
      botTarget.strafeDir = dir;
    }
    if (dir > 0) {
      bKeys.right = true;
      bKeys.left = false;
    } else {
      bKeys.left = true;
      bKeys.right = false;
    }
  }
}

/**
 * Spartan Melee Kick wykonywany przez bota w zwarciu
 */
export function tryBotSpartanKick(botTarget, targetEnemy, ctx, deps) {
  const { hitReach, hipX, hipY, diffCfg, meleeTargets } = ctx;
  const { executeReleaseKick } = deps;

  if (!botTarget || botTarget.isRolling || botTarget.isTurboFlying || botTarget.turboFlightHold) {
    if (botTarget) {
      botTarget.isCharging = false;
      botTarget.chargePower = 0;
    }
    return;
  }

  if (targetEnemy && !targetEnemy.isDead) {
    const isTargetVulnerableToKick = !(targetEnemy.staggerTimer > 0) && !((targetEnemy.staggerImmunityTimer || 0) > 0) && !targetEnemy.isProne;
    const distToEnemyFromHip = Math.hypot((targetEnemy.x + (targetEnemy.w || 24) / 2) - hipX, (targetEnemy.y + (targetEnemy.h || 70) / 2) - hipY);
    if (distToEnemyFromHip <= hitReach + 20 && isTargetVulnerableToKick) {
      if (!botTarget.isCharging && botTarget.kickState === 'IDLE' && botTarget.kickCooldown <= 0) {
        if (Math.random() < (diffCfg.kickChance !== undefined ? diffCfg.kickChance : 0.70)) {
          botTarget.isCharging = true;
          botTarget.chargePower = 0;
          botTarget.chargeTarget = Math.random() * 0.40 + 0.45;
        }
      } else if (botTarget.isCharging) {
        if (botTarget.chargePower >= botTarget.chargeTarget) {
          executeReleaseKick(botTarget, meleeTargets);
        }
      }
    } else if (botTarget.isCharging) {
      if (isTargetVulnerableToKick) {
        executeReleaseKick(botTarget, meleeTargets);
      } else {
        botTarget.isCharging = false;
        botTarget.chargePower = 0;
      }
    }
  }
}
