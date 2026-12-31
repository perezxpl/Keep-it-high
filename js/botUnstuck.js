// =========================================================================
// BOTUNSTUCK.JS - DETEKTOR ZACIECIA, HARD-PIN RECOVERY I LOW-HEAD CROUCH
// Czysty modul pomocniczy dla botNavigation.js (kierunek: botNavigation -> botUnstuck).
// ZERO importow zwrotnych do bot*.js ani modulow z legacy SCC; ZERO alokacji per-frame.
// =========================================================================

import { hasActiveClosedPolygons } from './obstacles/polygonCollision.js';

/**
 * Detektor zaciecia (~0.45 s / 27 klatek przy przesunieciu < 12 px) + ewakuacja spod sufitow/glazow.
 * Przyjmuje prealokowany na poziomie modulu obiekt deps (zero alokacji per-frame).
 */
export function evaluateBotUnstuckCore(
  botTarget,
  bKeys,
  targetX,
  targetY,
  currentArenaId,
  groundY,
  spawnGrass,
  brain,
  deps
) {
  if (!botTarget || botTarget.isDead || !bKeys) return false;

  const {
    getArenaHorizontalWidth,
    resolveArenaId,
    handleBotMacroStallRecovery,
    triggerStrikerGroundDash,
    hasRocketBootsEquipped,
    triggerEnforcerBlastJump,
    writeOverheadResult,
    getOverheadStructureInfo,
    applyFacingHysteresis
  } = deps;

  const botCenterX = botTarget.x + (botTarget.w || 24) / 2;
  const arenaW = getArenaHorizontalWidth(resolveArenaId(currentArenaId));
  const isFireEvade = !!(brain && brain.state === 'EVADE_HAZARD' && brain.hazardType === 'FIRE');
  const allowBorderClimb = !!(brain && (brain.climbPhase === 'ASCEND_CLEAR' || (brain.climbPhase === 'EXIT_SHADOW' && brain.climbShaftExitActive) || brain.verticalEscapeActive || isFireEvade));
  const nearWorldBorder = !allowBorderClimb && (botTarget.x < 110 || botTarget.x > arenaW - 110);

  if (typeof botTarget._lastNavX !== 'number') botTarget._lastNavX = botTarget.x;
  if (typeof botTarget._lastNavY !== 'number') botTarget._lastNavY = botTarget.y;
  botTarget._stuckTimer = botTarget._stuckTimer || 0;
  botTarget._overheadEscapeLockTimer = botTarget._overheadEscapeLockTimer || 0;
  botTarget._overheadEscapeDir = botTarget._overheadEscapeDir || 0;

  // Okno 0.45 s (27 klatek) i prog przemieszczenia < 12 px + detektor makro-stagnacji / head-bonk
  const isTryingToMove = !!(bKeys.left || bKeys.right || bKeys.up);
  if (brain) {
    if ((brain.lowHeadCrouchCooldown || 0) > 0) brain.lowHeadCrouchCooldown--;
    // Low-headroom auto-crouch continuation (keeps horizontal movement, suppresses jump)
    if ((brain.lowHeadCrouchTimer || 0) > 0) {
      brain.lowHeadCrouchTimer--;
      bKeys.down = true; bKeys.up = false;
      botTarget.crouchTimer = Math.max(botTarget.crouchTimer || 0, 2);
      if (brain.lowHeadCrouchTimer <= 0 && Math.abs(botTarget.x - (brain.lowHeadCrouchStartX ?? botTarget.x)) < 12) {
        brain.lowHeadCrouchCooldown = 84; brain.lowHeadFrames = 0;
        bKeys.down = false; botTarget.crouchTimer = 0;
        const flipDir = bKeys.left ? 1 : (bKeys.right ? -1 : (botCenterX < arenaW * 0.5 ? 1 : -1));
        brain.unstuckDir = flipDir; brain.unstuckActionTimer = 30; brain.navRepathTimer = 0;
        bKeys.left = flipDir < 0; bKeys.right = flipDir > 0;
        applyFacingHysteresis(botTarget, flipDir, brain, false);
      }
    }
    if (brain.navFuelRest && botTarget.onGround) {
      brain.stuckWindowFrames = 0; brain.stuckAnchorX = botTarget.x; brain.stuckAnchorY = botTarget.y;
      brain.macroStallFrames = 0; brain.macroAnchorX = botTarget.x; brain.macroAnchorY = botTarget.y;
      brain.hardPinFrames = 0; brain.hardPinX = botTarget.x; brain.hardPinY = botTarget.y;
      brain.unstuckActionTimer = 0; botTarget._stuckTimer = 0;
      return false;
    }
    // Hard-Pin Recovery: zero-alloc escape when bot stays pinned inside <=12x12px for >=75 frames
    if ((brain.hardPinTimer || 0) > 0) {
      brain.hardPinTimer--;
      if (botTarget.rocketBoots && botTarget.rocketBoots.dashing) {
        botTarget.rocketBoots.dashing = false;
        botTarget.rocketBoots.dashType = 'NONE';
        botTarget.rocketBoots.dashInputSource = 'NONE';
        botTarget.rocketBoots.dashTimer = 0;
      }
      const hpDir = brain.hardPinDir || (botCenterX < arenaW * 0.5 ? 1 : -1);
      bKeys.left = hpDir < 0;
      bKeys.right = hpDir > 0;
      if (brain.hardPinTimer >= 18) {
        bKeys.down = true;
        bKeys.up = false;
        botTarget.crouchTimer = Math.max(botTarget.crouchTimer || 0, 2);
      } else if (!brain.overheadBlocked && (botTarget.jetFuel || 0) > 12) {
        bKeys.up = true;
      }
      applyFacingHysteresis(botTarget, hpDir, brain, false);
      return true;
    }
    const pinActive = (!brain.hasLos && (bKeys.left || bKeys.right || bKeys.up || !botTarget.onGround));
    if (pinActive && !botTarget.isDead) {
      const hpDx = Math.abs(botTarget.x - (brain.hardPinX ?? botTarget.x));
      const hpDy = Math.abs(botTarget.y - (brain.hardPinY ?? botTarget.y));
      if (brain.hardPinX === undefined || hpDx > 6 || hpDy > 6) {
        brain.hardPinX = botTarget.x;
        brain.hardPinY = botTarget.y;
        brain.hardPinFrames = 0;
      } else if (++brain.hardPinFrames >= 75) {
        if (botTarget.rocketBoots && botTarget.rocketBoots.dashing) {
          botTarget.rocketBoots.dashing = false;
          botTarget.rocketBoots.dashType = 'NONE';
          botTarget.rocketBoots.dashInputSource = 'NONE';
          botTarget.rocketBoots.dashTimer = 0;
        }
        const openDir = (botTarget.x < 110) ? 1 : ((botTarget.x > arenaW - 110) ? -1 : ((brain.hardPinDir ? -brain.hardPinDir : (botCenterX < arenaW * 0.5 ? 1 : -1))));
        brain.hardPinDir = openDir;
        brain.hardPinTimer = 36;
        brain.hardPinFrames = 0;
        brain.navFuelRest = false;
        brain.navFuelRestCooldown = 90;
        brain.navRepathTimer = 0;
        bKeys.left = openDir < 0;
        bKeys.right = openDir > 0;
        bKeys.down = true;
        bKeys.up = false;
        botTarget.crouchTimer = Math.max(botTarget.crouchTimer || 0, 2);
        applyFacingHysteresis(botTarget, openDir, brain, false);
        return true;
      }
    } else {
      brain.hardPinX = botTarget.x;
      brain.hardPinY = botTarget.y;
      brain.hardPinFrames = 0;
    }

    if (brain.unstuckActionTimer > 0) {
      brain.unstuckActionTimer--;
    }
    if (brain.headBonkWindowTimer > 0) {
      brain.headBonkWindowTimer--;
      if (brain.headBonkWindowTimer <= 0) brain.headBonkCount = 0;
    }
    if (brain.macroDetourTimer > 0) {
      brain.macroDetourTimer--;
    }
    if (isTryingToMove && !botTarget.isCrouching) {
      brain.stuckWindowFrames++;
      const netDisp = Math.sqrt((botTarget.x - brain.stuckAnchorX) ** 2 + (botTarget.y - brain.stuckAnchorY) ** 2);
      if (netDisp >= 12) {
        brain.stuckAnchorX = botTarget.x;
        brain.stuckAnchorY = botTarget.y;
        brain.stuckWindowFrames = 0;
      }
    } else {
      brain.stuckAnchorX = botTarget.x;
      brain.stuckAnchorY = botTarget.y;
      brain.stuckWindowFrames = 0;
    }

    // Wykrycie odbicia glowa o sufit w locie
    const curVy = botTarget.vy || 0;
    if ((!botTarget.onGround || botTarget.isJumping) && brain.prevVyForBonk < -1.8 && curVy >= -0.2 && (brain.overheadBlocked || brain.targetAboveBlocked || (botTarget._cachedOverheadInfo && botTarget._cachedOverheadInfo.isUnderOverhead))) {
      brain.headBonkCount = (brain.headBonkCount || 0) + 1;
      brain.headBonkWindowTimer = 110;
    }
    brain.prevVyForBonk = curVy;

    if (isFireEvade) return false;

    // Horizontal wall-pin / vertical yo-yo guard (catches R=100%/L=100% wall push even when Y bounces 260-460px)
    const hMoveDir = bKeys.right ? 1 : (bKeys.left ? -1 : 0);
    const inNonFireHazard = (brain.state === 'EVADE_HAZARD' && brain.hazardType !== 'FIRE');
    if (hMoveDir !== 0 && (!brain.hasLos || inNonFireHazard) && !botTarget.isCrouching) {
      if (brain.horizStallDir !== hMoveDir || Math.abs(botTarget.x - (brain.horizStallX ?? botTarget.x)) >= 24) {
        brain.horizStallX = botTarget.x;
        brain.horizStallDir = hMoveDir;
        brain.horizStallFrames = 0;
      } else if (++brain.horizStallFrames >= (inNonFireHazard ? 48 : 96)) {
        const atB = (botTarget.x < 110 && hMoveDir < 0) || (botTarget.x > arenaW - 110 && hMoveDir > 0);
        const flipH = (nearWorldBorder && !atB) ? (botTarget.x < 110 ? 1 : -1) : -hMoveDir;
        brain.horizStallFrames = 0;
        brain.horizStallX = botTarget.x;
        brain.horizStallDir = flipH;
        brain.unstuckDir = flipH;
        brain.unstuckActionTimer = 42;
        brain.verticalEscapeActive = false;
        brain.verticalEscapePhase = 'NONE';
        if (brain.navActive) brain.navRepathTimer = 0;
        bKeys.left = flipH < 0;
        bKeys.right = flipH > 0;
        if (brain.overheadBlocked) bKeys.up = false;
        applyFacingHysteresis(botTarget, flipH, brain, false);
        return false;
      }
    } else {
      brain.horizStallFrames = 0;
      brain.horizStallDir = 0;
      brain.horizStallX = botTarget.x;
    }

    // Makro-postep: takze w PATROL i przy bliskim celu w X za sufitem (promien < 85 px przez >= 105 kl.)
    const exemptFromMacro = (
      (brain.state === 'ENGAGE' && brain.hasLos) ||
      brain.state === 'TAKE_COVER' ||
      brain.state === 'RECOVER' ||
      brain.verticalEscapeActive ||
      botTarget.isCrouching
    );
    if (!exemptFromMacro) {
      const macroDisp = Math.sqrt((botTarget.x - brain.macroAnchorX) ** 2 + (botTarget.y - brain.macroAnchorY) ** 2);
      if (macroDisp >= 85) {
        brain.macroAnchorX = botTarget.x;
        brain.macroAnchorY = botTarget.y;
        brain.macroStallFrames = 0;
      } else {
        brain.macroStallFrames++;
      }
    } else {
      brain.macroAnchorX = botTarget.x;
      brain.macroAnchorY = botTarget.y;
      brain.macroStallFrames = 0;
    }

    if ((brain.macroStallFrames >= 105 || brain.headBonkCount >= 2) && brain.macroDetourTimer <= 0) {
      handleBotMacroStallRecovery(botTarget, bKeys, targetX, targetY, currentArenaId, brain);
    }

    if (brain.macroDetourTimer > 0 && brain.macroDetourDir !== 0 && !(brain.navActive && (brain.navDropExitDir !== 0 || (brain.navWantsFly && (brain.navOvTimer || 0) > 0)))) {
      bKeys.left = brain.macroDetourDir < 0;
      bKeys.right = brain.macroDetourDir > 0;
      if (brain.overheadBlocked || brain.targetAboveBlocked) bKeys.up = false;
      applyFacingHysteresis(botTarget, brain.macroDetourDir, brain, false);
    }
  }

  const movedDist = Math.sqrt((botTarget.x - botTarget._lastNavX) ** 2 + (botTarget.y - botTarget._lastNavY) ** 2);
  botTarget._lastNavX = botTarget.x;
  botTarget._lastNavY = botTarget.y;
  if (isTryingToMove && movedDist < 0.45) {
    botTarget._stuckTimer++;
  } else if (movedDist > 1.2) {
    botTarget._stuckTimer = Math.max(0, botTarget._stuckTimer - 2);
  }

  if (!botTarget._cachedOverheadInfo) {
    botTarget._cachedOverheadInfo = writeOverheadResult(null, false, -Infinity, 999, 0, 0, false, false, 'NONE');
  }
  const info = botTarget._cachedOverheadInfo;
  botTarget._overheadCacheTimer = (botTarget._overheadCacheTimer || 0) - 1;
  const distSinceCached = Math.sqrt((botTarget.x - (botTarget._cachedOverheadX || 0)) ** 2 + (botTarget.y - (botTarget._cachedOverheadY || 0)) ** 2);

  if (botTarget._overheadCacheTimer <= 0 || distSinceCached > 8) {
    getOverheadStructureInfo(botTarget, currentArenaId, 160, info);
    botTarget._cachedOverheadX = botTarget.x;
    botTarget._cachedOverheadY = botTarget.y;
    botTarget._overheadCacheTimer = 5;
  }

  // Low-headroom auto-crouch: if grounded and pushing left/right under a low overhang with zero X progress for >= 18 frames
  if (brain && (brain.lowHeadCrouchTimer || 0) <= 0 && (brain.lowHeadCrouchCooldown || 0) <= 0 && botTarget.onGround && (bKeys.left || bKeys.right) && (brain.overheadBlocked || (info.isUnderOverhead && info.clearance <= 20))) {
    const lhDx = Math.abs(botTarget.x - (brain.lowHeadX ?? botTarget.x));
    if (brain.lowHeadX === undefined || lhDx >= 2) { brain.lowHeadX = botTarget.x; brain.lowHeadFrames = 0; }
    else if (++brain.lowHeadFrames >= 18) {
      brain.lowHeadFrames = 0; brain.lowHeadCrouchTimer = 30; brain.lowHeadCrouchStartX = botTarget.x;
      bKeys.down = true; bKeys.up = false; botTarget.crouchTimer = Math.max(botTarget.crouchTimer || 0, 2);
      return false;
    }
  } else if (brain) { brain.lowHeadX = botTarget.x; brain.lowHeadFrames = 0; }

  // SYTUACJA A0: ZSYNCHRONIZOWANA EWAKUACJA SPOD NAWISU / RURY NAD CELEM
  if (brain && brain.navActive && brain.overheadBlocked) {
    if ((botTarget.y - brain.overheadCeilingY) < 34) bKeys.up = false;
    return false;
  }
  if (brain && !brain.navActive && (brain.overheadBlocked || brain.targetAboveBlocked)) {
    const isAirborneUnder = !botTarget.onGround || botTarget.isJumping;
    const wantsClimbUnder = brain.targetAboveBlocked || (typeof targetY === 'number' && !isNaN(targetY) && targetY < botTarget.y - 55) || brain.rescueActive || brain.verticalFlankMode === 'CLIMB_AROUND';
    const ceilGap = brain.overheadBlocked ? (botTarget.y - brain.overheadCeilingY) : 999;
    bKeys.up = false;

    if (isAirborneUnder || wantsClimbUnder || ceilGap < 30) {
      const escDir = brain.targetAboveBlocked
        ? (brain.targetAboveExitDir || (brain.targetAboveExitX >= botCenterX ? 1 : -1))
        : (brain.underhangEscapeDir || (brain.overheadExitX >= botCenterX ? 1 : -1));
      botTarget._overheadEscapeDir = escDir;
      bKeys.left = escDir < 0; bKeys.right = escDir > 0;
      applyFacingHysteresis(botTarget, escDir, brain, false);
      if (!isAirborneUnder && ceilGap > -10 && ceilGap < 30) { bKeys.down = true; botTarget.crouchTimer = 12; }
      return true;
    }
    return false;
  }

  // SYTUACJA A: BOT ZNAJDUJE SIE POD FIGURA LUB SUFITEM (np. ARENA_5 Tetris / tunele ARENA_3)
  if (info.isUnderOverhead) {
    if (brain && brain.navActive && botTarget.onGround && (
      ((brain.navEdgeType === 0 || brain.navEdgeType === 1) && info.clearance >= 4) ||
      (brain.navEdgeType === 2 && info.clearance >= 48)
    )) {
      if (brain.navEdgeType !== 2) { bKeys.up = false; if (info.clearance < 16) { bKeys.down = true; botTarget.crouchTimer = 12; } }
      return false;
    }
    const hasPolys = hasActiveClosedPolygons();
    const isA1 = (currentArenaId === 'arena-1' || currentArenaId === 'ARENA_1' || currentArenaId === 'HALLELUJAH' || currentArenaId === 'HALLELUJAH_MOUNTAINS');
    if (hasPolys && info.structureType === 'ROCK_OVERHANG' && info.clearance >= 115) {
      return false;
    }
    if (hasPolys && info.structureType === 'ROCK_OVERHANG' && botTarget.onGround && info.clearance >= 32 && !(typeof targetY === 'number' && targetY < botTarget.y - 55)) {
      bKeys.up = false;
      return false;
    }
    const abyssSafeHover = !!(isA1 && (botTarget.y + (botTarget.h || 70) > 3350) && info.clearance > 28);
    if (!abyssSafeHover) {
      bKeys.up = false;
      botTarget.isJetpacking = false;
      botTarget.jetpackPower = 0;
    }

    if (botTarget._overheadEscapeLockTimer > 0) {
      botTarget._overheadEscapeLockTimer--;
    } else {
      const distLeft = Math.abs(botCenterX - info.exitLeftX);
      const distRight = Math.abs(botCenterX - info.exitRightX);
      if (info.isLeftBlocked && !info.isRightBlocked) {
        botTarget._overheadEscapeDir = 1;
      } else if (info.isRightBlocked && !info.isLeftBlocked) {
        botTarget._overheadEscapeDir = -1;
      } else {
        const tX = (typeof targetX === 'number' && !isNaN(targetX)) ? targetX : botCenterX;
        const targetDir = Math.sign(tX - botCenterX);
        if (targetDir < 0 && distLeft <= distRight + 120) botTarget._overheadEscapeDir = -1;
        else if (targetDir > 0 && distRight <= distLeft + 120) botTarget._overheadEscapeDir = 1;
        else botTarget._overheadEscapeDir = (distLeft <= distRight) ? -1 : 1;
      }
      botTarget._overheadEscapeLockTimer = 16;
    }

    if (botTarget._overheadEscapeDir < 0) {
      bKeys.left = true;
      bKeys.right = false;
    } else if (botTarget._overheadEscapeDir > 0) {
      bKeys.right = true;
      bKeys.left = false;
    }

    const clearance = info.overheadBottomY - botTarget.y;
    if (clearance > -10 && clearance < 70) {
      bKeys.down = true;
      botTarget.crouchTimer = 16;
    }

    const botClassId = (botTarget.currentClass?.id || '').toUpperCase();
    const isStriker = hasRocketBootsEquipped(botTarget);
    const isEnforcer = (botClassId === 'ENFORCER');

    if (botTarget._stuckTimer > 15 || (brain && brain.stuckWindowFrames >= 27)) {
      if (nearWorldBorder) {
        const inwardDir = botTarget.x < 110 ? 1 : -1;
        botTarget._overheadEscapeDir = inwardDir;
        botTarget._overheadEscapeLockTimer = 62;
        botTarget._stuckTimer = 0;
        bKeys.up = false;
        bKeys.left = inwardDir < 0;
        bKeys.right = inwardDir > 0;
        if (brain) {
          brain.verticalFlankDir = inwardDir;
          brain.verticalFlankLockTimer = 62;
          brain.underhangEscapeDir = inwardDir;
          brain.underhangLockTimer = 62;
          brain.unstuckDir = inwardDir;
          brain.unstuckActionTimer = 62;
          brain.stuckWindowFrames = 0;
          brain.stuckAnchorX = botTarget.x;
          brain.stuckAnchorY = botTarget.y;
        }
        applyFacingHysteresis(botTarget, inwardDir, brain, false);
        return true;
      }
      const jetMax = botTarget.jetMax || 144;
      const groundDashCost = jetMax * 0.15;
      if (isStriker && !(botTarget.rocketBoots && botTarget.rocketBoots.dashing) && botTarget.strikerDashCooldown <= 0 && (botTarget.jetFuel || 0) >= groundDashCost && !botTarget.isCrouching) {
        botTarget.jetFuel = Math.max(0, botTarget.jetFuel - groundDashCost);
        triggerStrikerGroundDash(botTarget, botTarget._overheadEscapeDir || 1, 'STICK', 1.0);
        botTarget.strikerDashCooldown = 50;
      } else if (isEnforcer && botTarget.enforcerBlastCooldown <= 0 && botTarget.onGround) {
        triggerEnforcerBlastJump(botTarget, (botTarget._overheadEscapeDir || 1) * 0.75, spawnGrass);
        botTarget.enforcerBlastCooldown = 60;
      }
      botTarget._overheadEscapeDir = (botTarget._overheadEscapeDir === 1) ? -1 : 1;
      botTarget._overheadEscapeLockTimer = 28;
      botTarget._stuckTimer = 0;
      if (brain) {
        brain.stuckWindowFrames = 0;
        brain.stuckAnchorX = botTarget.x;
        brain.stuckAnchorY = botTarget.y;
        brain.unstuckDir = botTarget._overheadEscapeDir;
        brain.unstuckActionTimer = 30;
      }
    }
    return true;
  }

  // SYTUACJA B: DETEKTOR ZACIECIA NA OTWARTEJ PRZESTRZENI (GLAZ / PROG / SCIANA KOMINA)
  botTarget._overheadEscapeDir = 0;

  const navOwnsExit = !!(brain && brain.navActive && (brain.navDropExitDir !== 0 || (brain.navWantsFly && (brain.navOvTimer || 0) > 0)));
  if (navOwnsExit) return false;

  if (brain && brain.unstuckActionTimer > 0 && brain.unstuckDir !== 0) {
    if (!brain.navActive) {
      if (brain.unstuckNoMoveFrames === undefined || Math.abs(botTarget.x - (brain.unstuckLastX || 0)) >= 8) {
        brain.unstuckLastX = botTarget.x; brain.unstuckNoMoveFrames = 0;
      } else if (++brain.unstuckNoMoveFrames >= 35) {
        const atBorder = (botTarget.x < 110 && brain.unstuckDir < 0) || (botTarget.x > arenaW - 110 && brain.unstuckDir > 0);
        if (!nearWorldBorder || atBorder) brain.unstuckDir = -brain.unstuckDir;
        if ((botTarget.jetFuel || 0) > 12 && !brain.overheadBlocked) bKeys.up = true;
        brain.unstuckLastX = botTarget.x; brain.unstuckNoMoveFrames = 0;
      }
    }
    if (nearWorldBorder && ((botTarget.x < 110 && brain.unstuckDir < 0) || (botTarget.x > arenaW - 110 && brain.unstuckDir > 0))) {
      brain.unstuckDir = -brain.unstuckDir;
      bKeys.up = false;
    }
    if (brain.unstuckDir > 0) {
      bKeys.right = true;
      bKeys.left = false;
    } else {
      bKeys.left = true;
      bKeys.right = false;
    }
    applyFacingHysteresis(botTarget, brain.unstuckDir, brain, false);
    return false;
  }

  const triggeredStuck = (brain && brain.stuckWindowFrames >= 27) || (botTarget._stuckTimer >= 27);
  if (triggeredStuck && (bKeys.left || bKeys.right || (nearWorldBorder && bKeys.up))) {
    if (brain && brain.navActive) {
      brain.navRepathTimer = 0;
    }
    if (nearWorldBorder) {
      const inwardDir = botTarget.x < 110 ? 1 : -1;
      bKeys.up = false;
      bKeys.left = inwardDir < 0;
      bKeys.right = inwardDir > 0;
      if (brain) {
        brain.verticalFlankDir = inwardDir;
        brain.verticalFlankLockTimer = 65;
        brain.underhangEscapeDir = inwardDir;
        brain.underhangLockTimer = 65;
        brain.unstuckDir = inwardDir;
        brain.unstuckActionTimer = 62;
        brain.stuckRepeatCount = 0;
        brain.stuckWindowFrames = 0;
        brain.stuckAnchorX = botTarget.x;
        brain.stuckAnchorY = botTarget.y;
      }
      applyFacingHysteresis(botTarget, inwardDir, brain, false);
      botTarget._stuckTimer = 0;
      return false;
    }
    const moveDir = bKeys.right ? 1 : -1;
    const botClassId = (botTarget.currentClass?.id || '').toUpperCase();

    if (brain) {
      const distFromLastStuck = Math.sqrt((botTarget.x - brain.lastStuckZoneX) ** 2 + (botTarget.y - brain.lastStuckZoneY) ** 2);
      if (distFromLastStuck < 60) {
        brain.stuckRepeatCount++;
      } else {
        brain.stuckRepeatCount = 1;
        brain.lastStuckZoneX = botTarget.x;
        brain.lastStuckZoneY = botTarget.y;
      }

      // 2+ zaciecia w tym samym miejscu: zamiast podskakiwac w miejscu, przelacz kierunek na przeciwna krawedz wyspy
      if (brain.stuckRepeatCount >= 2) {
        const flipDir = -(brain.verticalFlankDir || moveDir || 1);
        brain.verticalFlankDir = flipDir;
        brain.verticalFlankLockTimer = 78;
        brain.unstuckDir = flipDir;
        brain.unstuckActionTimer = 46;
        brain.stuckRepeatCount = 0;
        brain.stuckWindowFrames = 0;
        brain.stuckAnchorX = botTarget.x;
        brain.stuckAnchorY = botTarget.y;
        bKeys.up = false;
        bKeys.left = flipDir < 0;
        bKeys.right = flipDir > 0;
        applyFacingHysteresis(botTarget, flipDir, brain, false);
        botTarget._stuckTimer = 0;
        return false;
      }
    }

    if (botTarget.onGround && !botTarget.isJumping) {
      if (botClassId === 'ENFORCER' && (botTarget.enforcerBlastCooldown || 0) <= 0) {
        triggerEnforcerBlastJump(botTarget, moveDir * 0.75, spawnGrass);
        botTarget.enforcerBlastCooldown = 75;
      } else {
        bKeys.up = true;
      }
    }
    if (brain) {
      // Po probie skoku lub w razie sciany: commit na 0.48 - 0.72 s (29-43 klatek)
      brain.unstuckDir = (botTarget._lastJumpStuckTick && (brain.tickCounter - botTarget._lastJumpStuckTick) < 90)
        ? -moveDir
        : moveDir;
      botTarget._lastJumpStuckTick = brain.tickCounter;
      brain.unstuckActionTimer = 29 + ((botTarget.botIndex || 0) * 5) % 15;
      brain.stuckWindowFrames = 0;
      brain.stuckAnchorX = botTarget.x;
      brain.stuckAnchorY = botTarget.y;
      applyFacingHysteresis(botTarget, brain.unstuckDir, brain, false);
    }
    botTarget._stuckTimer = 0;
  }

  return false;
}
