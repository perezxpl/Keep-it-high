// =========================================================================
// BOTNAVIGATION.JS - SYSTEM INTELIGENTNEJ NAWIGACJI, ANTI-STUCK I HISTEREZY
// Wykrywanie figur/przeszkod nad glowa, okno zaciecia 0.45s (< 12px),
// histereza obrotu (facing) i zerowa alokacja obiektow na klatke.
// =========================================================================

import { arena5State, CELL_SIZE, COLS } from './arenas/arena5/state.js';
import { ARENA_PLATFORMS, customObstacles, getPlatformSurfaceY } from './obstacles/state.js';
import { getPolygonVerticalSpanAtX, hasActiveClosedPolygons } from './obstacles/polygonCollision.js';
import { triggerStrikerGroundDash, hasRocketBootsEquipped } from './classes/striker.js';
import { triggerEnforcerBlastJump } from './classes/enforcer.js';
import { deathmatchState, deathmatchConfig, isDeathmatchFFA } from './deathmatch/state.js';
import { killstreakState } from './killstreaks/state.js';
import { normalizeActiveGameMode } from './gameModes.js';
import { hazardsState } from './hazards/state.js';
import {
  getArena1WalkableLedges,
  getArenaHorizontalWidth,
  getWalkableSurfaceBelow,
  evaluateLookAheadEdge,
  checkOverheadClearance,
  isArena1Id,
  isArena2Id,
  isArena3Id,
  isArena5Id,
  resolveArenaId
} from './botSensors.js';
import { evaluateTargetAboveBlocked, handleBotMacroStallRecovery } from './botVerticalNav.js';

function writeOverheadResult(out, isUnderOverhead, overheadBottomY, clearance, exitLeftX, exitRightX, isLeftBlocked, isRightBlocked, structureType) {
  const target = out || {};
  target.isUnderOverhead = isUnderOverhead;
  target.overheadBottomY = overheadBottomY;
  target.clearance = clearance;
  target.exitLeftX = exitLeftX;
  target.exitRightX = exitRightX;
  target.isLeftBlocked = isLeftBlocked;
  target.isRightBlocked = isRightBlocked;
  target.structureType = structureType;
  return target;
}

/**
 * Wykrywa obecnosc konstrukcji lub figur nad glowa bota oraz wyznacza wolne drogi ewakuacji.
 * Zapisuje wynik w opcjonalnym buforze outInfo, eliminujac alokacje obiektow co klatke.
 */
export function getOverheadStructureInfo(botTarget, currentArenaId = '', maxDistance = 160, outInfo = null) {
  if (!botTarget || botTarget.isDead) {
    return writeOverheadResult(outInfo, false, -Infinity, 999, 0, 0, false, false, 'NONE');
  }

  const bW = botTarget.w || 24;
  const bH = botTarget.h || 70;
  const bX = botTarget.x;
  const bY = botTarget.y;
  const botLeft = bX + 2;
  const botRight = bX + bW - 2;
  const botCenterX = bX + bW / 2;
  const headY = bY;
  const feetY = bY + bH;
  const checkTopLimit = headY - maxDistance;

  let isUnderOverhead = false;
  let overheadBottomY = -Infinity;
  let exitLeftX = botCenterX - 140;
  let exitRightX = botCenterX + 140;
  let isLeftBlocked = false;
  let isRightBlocked = false;
  let structureType = 'NONE';

  const a5 = (typeof window !== 'undefined' && window.arena5State) || arena5State;
  const isA5 = (currentArenaId === 'arena-5' || currentArenaId === 'ARENA_5' || currentArenaId === 'orbital_prefab') || (a5 && a5.gridRows && a5.gridRows.size > 0);

  if (isA5 && a5 && a5.gridRows) {
    const minCol = Math.max(0, Math.min(COLS - 1, Math.floor(botLeft / CELL_SIZE)));
    const maxCol = Math.max(0, Math.min(COLS - 1, Math.floor(botRight / CELL_SIZE)));
    const minRow = Math.max(0, Math.floor((1200 - feetY) / CELL_SIZE) - 1);
    const maxRow = Math.max(0, Math.ceil((1200 - checkTopLimit) / CELL_SIZE) + 1);

    for (let c = minCol; c <= maxCol; c++) {
      for (let r = minRow; r <= maxRow; r++) {
        const rowData = a5.gridRows.get(r);
        if (!rowData) continue;
        const cell = rowData[c];
        if (!cell || cell.hp <= 0) continue;
        const cellBottom = cell.y + cell.h;
        if (cellBottom <= headY + 14 && cellBottom >= checkTopLimit && feetY > cellBottom) {
          isUnderOverhead = true;
          structureType = 'TETRIS_GRID';
          if (cellBottom > overheadBottomY) overheadBottomY = cellBottom;
        }
      }
    }

    const crane = a5.crane;
    if (crane && crane.shape && (crane.phase === 'WARNING' || crane.phase === 'FALLING')) {
      const craneX = crane.dropX;
      const craneY = crane.currentY;
      for (let ci = 0; ci < crane.shape.cells.length; ci++) {
        const cellDef = crane.shape.cells[ci];
        const blkX = craneX + cellDef.c * CELL_SIZE;
        const blkY = craneY + (crane.shape.h - 1 - cellDef.r) * CELL_SIZE;
        const blkBottom = blkY + CELL_SIZE;
        if (blkX + CELL_SIZE > botLeft && blkX < botRight) {
          if (blkBottom <= headY + 14 && blkBottom >= checkTopLimit && feetY > blkBottom) {
            isUnderOverhead = true;
            structureType = 'FALLING_CRANE';
            if (blkBottom > overheadBottomY) overheadBottomY = blkBottom;
          }
        }
      }
    }

    if (isUnderOverhead) {
      let foundLeft = false;
      for (let c = minCol - 1; c >= 0; c--) {
        let wallAtBody = false;
        let clearAbove = true;
        for (let r = minRow; r <= maxRow; r++) {
          const rowData = a5.gridRows.get(r);
          if (!rowData) continue;
          const cell = rowData[c];
          if (!cell || cell.hp <= 0) continue;
          if (cell.y + cell.h > headY + 10 && cell.y < feetY - 6) {
            wallAtBody = true;
            break;
          }
          if (cell.y + cell.h <= headY + 14 && cell.y + cell.h >= checkTopLimit) clearAbove = false;
        }
        if (wallAtBody) {
          isLeftBlocked = true;
          break;
        }
        if (clearAbove) {
          exitLeftX = c * CELL_SIZE + CELL_SIZE * 0.5;
          foundLeft = true;
          break;
        }
      }
      if (!foundLeft && !isLeftBlocked) exitLeftX = Math.max(40, (minCol - 1) * CELL_SIZE + CELL_SIZE * 0.5);

      let foundRight = false;
      for (let c = maxCol + 1; c < COLS; c++) {
        let wallAtBody = false;
        let clearAbove = true;
        for (let r = minRow; r <= maxRow; r++) {
          const rowData = a5.gridRows.get(r);
          if (!rowData) continue;
          const cell = rowData[c];
          if (!cell || cell.hp <= 0) continue;
          if (cell.y + cell.h > headY + 10 && cell.y < feetY - 6) {
            wallAtBody = true;
            break;
          }
          if (cell.y + cell.h <= headY + 14 && cell.y + cell.h >= checkTopLimit) clearAbove = false;
        }
        if (wallAtBody) {
          isRightBlocked = true;
          break;
        }
        if (clearAbove) {
          exitRightX = c * CELL_SIZE + CELL_SIZE * 0.5;
          foundRight = true;
          break;
        }
      }
      if (!foundRight && !isRightBlocked) exitRightX = Math.min(COLS * CELL_SIZE - 40, (maxCol + 1) * CELL_SIZE + CELL_SIZE * 0.5);
    }
  }

  if (Array.isArray(ARENA_PLATFORMS)) {
    for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
      const plat = ARENA_PLATFORMS[i];
      if (!plat || plat.solid === false || plat.isVine || plat.isDropThrough === true || plat.type === 'catwalk' || plat.type === 'cyber_catwalk') continue;
      if (plat.isCover) continue;

      const pLeft = plat.x;
      const pRight = plat.x + (plat.w || plat.width || 0);
      const pH = plat.h || plat.thickness || 24;
      let pBottom = plat.y + pH;
      if (plat.isClosedPolygon && Array.isArray(plat.polygon) && pRight > botLeft && pLeft < botRight) {
        const span = getPolygonVerticalSpanAtX(plat.polygon, Math.max(pLeft, Math.min(pRight, botCenterX)));
        if (!span) continue;
        pBottom = span.maxY;
      }

      if (pRight > botLeft && pLeft < botRight) {
        if (pBottom <= headY + 14 && pBottom >= checkTopLimit && feetY > pBottom) {
          isUnderOverhead = true;
          if (structureType === 'NONE') structureType = plat.isClosedPolygon ? 'ROCK_OVERHANG' : 'ARENA_PLATFORM';
          if (pBottom > overheadBottomY) overheadBottomY = pBottom;
          const candLeft = pLeft - bW - (plat.isClosedPolygon ? 26 : 14);
          const candRight = pRight + (plat.isClosedPolygon ? 26 : 14);
          if (candLeft < exitLeftX || exitLeftX === botCenterX - 140) exitLeftX = Math.max(30, candLeft);
          if (candRight > exitRightX || exitRightX === botCenterX + 140) exitRightX = candRight;
        }
      }
    }
  }

  if (Array.isArray(customObstacles)) {
    for (let i = 0; i < customObstacles.length; i++) {
      const obs = customObstacles[i];
      if (!obs || obs.exploded || obs.solid === false) continue;
      const oLeft = obs.x;
      const oRight = obs.x + (obs.w || 40);
      const oBottom = (obs.y !== undefined ? obs.y : (1200 - obs.relY)) + (obs.h || 24);
      if (oRight > botLeft && oLeft < botRight) {
        if (oBottom <= headY + 14 && oBottom >= checkTopLimit && feetY > oBottom) {
          isUnderOverhead = true;
          if (structureType === 'NONE') structureType = 'CUSTOM_OBSTACLE';
          if (oBottom > overheadBottomY) overheadBottomY = oBottom;
        }
      }
    }
  }

  const isA3 = (currentArenaId === 'arena-3' || currentArenaId === 'ARENA_3' || currentArenaId === 'ARENA_FOUNDRY');
  if (isA3 && feetY > 970) {
    const isUnderHatch = (botCenterX >= 750 && botCenterX <= 950) || (botCenterX >= 3450 && botCenterX <= 3650);
    if (!isUnderHatch && headY < 970) {
      isUnderOverhead = true;
      structureType = 'TUNNEL_CEILING';
      overheadBottomY = Math.max(overheadBottomY, 970);
      exitLeftX = 850;
      exitRightX = 3550;
    }
  }

  const clearance = isUnderOverhead ? Math.max(0, (feetY - bH) - overheadBottomY) : 999;
  return writeOverheadResult(outInfo, isUnderOverhead, overheadBottomY, clearance, exitLeftX, exitRightX, isLeftBlocked, isRightBlocked, structureType);
}

/**
 * Histereza kierunku patrzenia (facing) zapobiegajaca nerwowemu drganiu bota lewo-prawo.
 */
export function applyFacingHysteresis(botTarget, desiredDir, brain, allowImmediate = false) {
  if (!botTarget || !desiredDir) return;
  const dir = desiredDir > 0 ? 1 : -1;
  if (allowImmediate) {
    botTarget.facing = dir;
    if (brain) {
      brain.desiredFacing = dir;
      brain.facingLockTimer = 0;
    }
    return;
  }
  if (!brain) {
    botTarget.facing = dir;
    return;
  }
  if (brain.facingLockTimer > 0) {
    brain.facingLockTimer--;
    return;
  }
  if (botTarget.facing !== dir) {
    botTarget.facing = dir;
    brain.desiredFacing = dir;
    brain.facingLockTimer = 12;
  }
}

/**
 * Detektor zaciecia (~0.45 s / 27 klatek przy przesunieciu < 12 px) + ewakuacja spod sufitow/glazow.
 */
export function evaluateBotUnstuck(botTarget, bKeys, targetX, targetY, currentArenaId = '', groundY = 1200, spawnGrass = null, brain = null) {
  if (!botTarget || botTarget.isDead || !bKeys) return false;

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
      const netDisp = Math.hypot(botTarget.x - brain.stuckAnchorX, botTarget.y - brain.stuckAnchorY);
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

    // Makro-postep: takze w PATROL i przy bliskim celu w X za sufitem (promien < 85 px przez >= 105 kl.)
    const exemptFromMacro = (
      (brain.state === 'ENGAGE' && brain.hasLos) ||
      brain.state === 'TAKE_COVER' ||
      brain.state === 'RECOVER' ||
      brain.verticalEscapeActive ||
      botTarget.isCrouching
    );
    if (!exemptFromMacro) {
      const macroDisp = Math.hypot(botTarget.x - brain.macroAnchorX, botTarget.y - brain.macroAnchorY);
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

  const movedDist = Math.hypot(botTarget.x - botTarget._lastNavX, botTarget.y - botTarget._lastNavY);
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
  const distSinceCached = Math.hypot(botTarget.x - (botTarget._cachedOverheadX || 0), botTarget.y - (botTarget._cachedOverheadY || 0));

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
      const distFromLastStuck = Math.hypot(botTarget.x - brain.lastStuckZoneX, botTarget.y - brain.lastStuckZoneY);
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

export function shouldBotJumpOverLowCover(botTarget, moveDir, currentArenaId = '') {
  if (!botTarget || !moveDir || !botTarget.onGround || botTarget.isJumping || botTarget.isDead) return false;
  const bw = botTarget.w || 24;
  const bh = botTarget.h || 70;
  const botLeft = botTarget.x;
  const botRight = botLeft + bw;
  const botTop = botTarget.y;
  const feetY = botTop + bh;

  if (Array.isArray(ARENA_PLATFORMS) && ARENA_PLATFORMS.length > 0) {
    for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
      const p = ARENA_PLATFORMS[i];
      if (!p || !p.isCover || p.blocksMovement === false || p.solid === false || p.intact === false || p.oneWay) continue;
      const pw = p.w ?? p.width ?? 0;
      const ph = p.h ?? p.height ?? 0;
      if (pw <= 0 || ph <= 0 || ph > 68) continue;
      const pLeft = p.x;
      const pRight = pLeft + pw;
      const pTop = p.y;
      const pBottom = pTop + ph;
      if (feetY <= pTop + 6 || botTop >= pBottom - 4) continue;
      if (moveDir > 0) {
        if (pLeft >= botRight - 6 && pLeft <= botRight + 30) return true;
      } else if (pRight <= botLeft + 6 && pRight >= botLeft - 30) {
        return true;
      }
    }
  }

  // Przeskakiwanie fizycznych beczek przed botem (zamiast bezradnego pchania ich na krawedzi)
  const barrels = hazardsState?.barrels;
  if (Array.isArray(barrels) && barrels.length > 0 && Math.abs(botTarget.vx || 0) < 0.85) {
    for (let i = 0; i < barrels.length; i++) {
      const b = barrels[i];
      if (!b || b.isDead || b.isExploding || b.fuseTimer > 0) continue;
      const bW = b.w || 26;
      const bH = b.h || 38;
      const bLeft = b.x;
      const bRight = bLeft + bW;
      const bTop = b.y;
      const bBottom = bTop + bH;
      if (feetY <= bTop + 6 || botTop >= bBottom - 4) continue;
      const inFront = moveDir > 0
        ? (bLeft >= botRight - 6 && bLeft <= botRight + 45)
        : (bRight <= botLeft + 6 && bRight >= botLeft - 45);
      if (!inFront) continue;
      const beyondX = moveDir > 0 ? (bRight + 24) : (bLeft - 24);
      const surfBeyond = getWalkableSurfaceBelow(beyondX, feetY - 10, currentArenaId);
      if (surfBeyond !== null && evaluateLookAheadEdge(botTarget, moveDir, currentArenaId, null) !== 'ABYSS_CLIFF') {
        return true;
      }
    }
  }
  return false;
}

const _climbTargetScratch = { x: 0, y: 0, overheadChecked: false };

/**
 * 2-etapowe obejscie nawisu:
 * - Faza A (EXIT_SHADOW): wyjdz 120 px poza krawedz cienia nawisu bez skakania w sufit
 * - Faza B (ASCEND_CLEAR): wznies sie w czystym niebie powyzej gornej polki/celu przed powrotem
 */
export function resolveBotClimbAroundTarget(botTarget, goalX, goalY, currentArenaId, brain, outPos = null) {
  const out = outPos || _climbTargetScratch;
  out.x = goalX;
  out.y = goalY;
  out.overheadChecked = false;
  if (!botTarget || !brain) return out;

  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const arenaW = getArenaHorizontalWidth(resolveArenaId(currentArenaId));
  checkOverheadClearance(botTarget, goalY, currentArenaId, brain);
  const ceilInfo = evaluateTargetAboveBlocked(botTarget, goalX, goalY, currentArenaId, brain);
  const isBlockedAbove = !!(brain.overheadBlocked || ceilInfo.blocked);
  out.overheadChecked = true;

  if (brain.climbPhaseTimer > 0) brain.climbPhaseTimer--;

  if (brain.climbPhase === 'EXIT_SHADOW') {
    const passedExit = brain.climbDir < 0
      ? (botCenterX <= brain.climbExitX + 18)
      : (botCenterX >= brain.climbExitX - 18);
    if ((passedExit && !isBlockedAbove) || brain.climbPhaseTimer <= 0) {
      brain.climbPhase = 'ASCEND_CLEAR';
      brain.climbPhaseTimer = brain.climbShaftExitActive ? 115 : 80;
      brain.borderBounceTimer = 0;
      brain.edgeBrakeTimer = 0;
      brain.edgeCommitTimer = 0;
    } else {
      out.x = brain.climbExitX;
      out.y = botTarget.y;
      return out;
    }
  }

  if (brain.climbPhase === 'ASCEND_CLEAR') {
    if (botTarget.y <= brain.climbClearY + 24 || brain.climbPhaseTimer <= 0) {
      brain.climbPhase = 'NONE';
      brain.climbPhaseTimer = 0;
      brain.climbShaftExitActive = false;
    } else if (isBlockedAbove) {
      brain.climbPhase = 'EXIT_SHADOW';
      brain.climbShaftExitActive = !!(ceilInfo.blocked && ceilInfo.isBorderShaft);
      brain.climbPhaseTimer = brain.climbShaftExitActive ? 115 : 95;
      const dir = ceilInfo.blocked
        ? ceilInfo.chosenDir
        : (brain.climbDir || brain.underhangEscapeDir || 1);
      brain.climbDir = dir;
      brain.climbExitX = ceilInfo.blocked
        ? ceilInfo.chosenExitX
        : (dir < 0 ? Math.max(75, (brain.overheadObstacleMinX || botCenterX - 120) - 128) : Math.min(arenaW - 75, (brain.overheadObstacleMaxX || botCenterX + 120) + 128));
      out.x = brain.climbExitX;
      out.y = botTarget.y;
      return out;
    } else {
      out.x = brain.climbExitX;
      out.y = brain.climbClearY - 40;
      return out;
    }
  }

  if (isBlockedAbove && goalY < botTarget.y - 60) {
    const dir = ceilInfo.blocked
      ? ceilInfo.chosenDir
      : (brain.underhangEscapeDir || (brain.overheadExitX >= botCenterX ? 1 : -1));
    const obsMinX = ceilInfo.blocked ? ceilInfo.obsMinX : (brain.overheadObstacleMinX || (botCenterX - 120));
    const obsMaxX = ceilInfo.blocked ? ceilInfo.obsMaxX : (brain.overheadObstacleMaxX || (botCenterX + 120));
    const obsTopY = ceilInfo.blocked ? ceilInfo.obsTopY : (brain.overheadObstacleTopY || goalY);
    brain.climbPhase = 'EXIT_SHADOW';
    brain.climbShaftExitActive = !!(ceilInfo.blocked && ceilInfo.isBorderShaft);
    brain.climbDir = dir;
    brain.climbExitX = ceilInfo.blocked
      ? ceilInfo.chosenExitX
      : (dir < 0 ? Math.max(75, obsMinX - 128) : Math.min(arenaW - 75, obsMaxX + 128));
    brain.climbClearY = Math.min(goalY, obsTopY - 45);
    brain.climbPhaseTimer = brain.climbShaftExitActive ? 115 : 95;
    out.x = brain.climbExitX;
    out.y = botTarget.y;
    return out;
  }

  if (isBlockedAbove) {
    out.x = ceilInfo.blocked ? ceilInfo.chosenExitX : brain.overheadExitX;
    out.y = botTarget.y;
  }
  return out;
}

export function shouldBotJetpackAssistStep(botTarget, bKeys, isUnderFigure, isA5) {
  return !!(
    !isUnderFigure &&
    isA5 &&
    botTarget &&
    bKeys &&
    (botTarget.isJumping || !botTarget.onGround) &&
    (bKeys.left || bKeys.right) &&
    Math.abs(botTarget.vx || 0) < 0.85 &&
    (botTarget.vy || 0) > -3.5
  );
}

/**
 * Sprawdza po cache polek (ARENA_1_MOUNTAINS / ARENA_PLATFORMS), czy w kierunku moveDir
 * znajduje sie sasiednia wyspa/polka w zasiegu lotu (120..650 px w poziomie, dy -320..+420 px).
 */
export function findGapCrossIslandTarget(botTarget, moveDir, arenaId = '', outBrain = null) {
  if (!botTarget || !moveDir) return false;
  const effectiveId = resolveArenaId(arenaId);
  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const feetY = botTarget.y + (botTarget.h || 70);
  let bestScore = Infinity;
  let bestX = 0;
  let bestY = 0;
  let found = false;

  if (isArena1Id(effectiveId)) {
    const ledges = getArena1WalkableLedges();
    for (let i = 0; i < ledges.length; i++) {
      const l = ledges[i];
      if (!l || l.width < 42) continue;
      const pad = Math.min(44, l.width * 0.3);
      let edgeDist;
      let landX;
      if (moveDir < 0) {
        if (l.maxX >= botCenterX - 55) continue;
        edgeDist = botCenterX - l.maxX;
        landX = Math.max(l.minX + pad, l.maxX - pad);
      } else {
        if (l.minX <= botCenterX + 55) continue;
        edgeDist = l.minX - botCenterX;
        landX = Math.min(l.maxX - pad, l.minX + pad);
      }
      if (edgeDist < 65 || edgeDist > 650) continue;
      const dx = Math.abs(landX - botCenterX);
      if (dx < 120 || dx > 690) continue;
      const dy = l.surfaceY - feetY;
      if (dy < -320 || dy > 420) continue;
      const score = edgeDist + (dy < 0 ? Math.abs(dy) * 1.15 : dy * 0.45);
      if (score < bestScore) {
        bestScore = score;
        bestX = landX;
        bestY = l.surfaceY;
        found = true;
      }
    }
  } else if (Array.isArray(ARENA_PLATFORMS)) {
    for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
      const plat = ARENA_PLATFORMS[i];
      if (!plat || plat.solid === false || plat.isWall || plat.isVine || plat.intact === false || plat.type === 'water') continue;
      const w = plat.w || plat.width || 0;
      if (w < 44) continue;
      const pLeft = plat.x || 0;
      const pRight = pLeft + w;
      const pad = Math.min(40, w * 0.3);
      let edgeDist;
      let landX;
      if (moveDir < 0) {
        if (pRight >= botCenterX - 55) continue;
        edgeDist = botCenterX - pRight;
        landX = Math.max(pLeft + pad, pRight - pad);
      } else {
        if (pLeft <= botCenterX + 55) continue;
        edgeDist = pLeft - botCenterX;
        landX = Math.min(pRight - pad, pLeft + pad);
      }
      if (edgeDist < 65 || edgeDist > 650) continue;
      const dx = Math.abs(landX - botCenterX);
      if (dx < 120 || dx > 690) continue;
      const topY = (plat.isClosedPolygon || plat.isSlope || Array.isArray(plat.surfacePoints))
        ? getPlatformSurfaceY(plat, landX, 1200)
        : (plat.y ?? 900);
      if (typeof topY !== 'number' || isNaN(topY)) continue;
      const dy = topY - feetY;
      if (dy < -320 || dy > 420) continue;
      const score = edgeDist + (dy < 0 ? Math.abs(dy) * 1.15 : dy * 0.45);
      if (score < bestScore) {
        bestScore = score;
        bestX = landX;
        bestY = topY;
        found = true;
      }
    }
  }

  if (found && outBrain) {
    outBrain.gapCrossTargetX = bestX;
    outBrain.gapCrossTargetY = bestY;
  }
  return found;
}

function isEnemyCombatant(botTarget, cand) {
  if (!cand || cand === botTarget) return false;
  const isLyingZombie = !!(cand.isZombie && cand.isDead && cand.hasHead && !cand.decapitated);
  if (cand.isDead && !isLyingZombie) return false;
  if (cand.isBot && !cand.active && !isLyingZombie) return false;
  const tBot = botTarget.team;
  const tCand = cand.team;
  if (!cand.isZombie && tBot && tCand && !String(tBot).startsWith('FFA_') && !String(tCand).startsWith('FFA_') && tBot === tCand) {
    return false;
  }
  return true;
}

export function hasAnyAliveEnemy(botTarget, humanPlayer, allCombatants) {
  if (!botTarget) return false;
  if (isEnemyCombatant(botTarget, humanPlayer)) return true;
  if (Array.isArray(allCombatants)) {
    for (let i = 0; i < allCombatants.length; i++) {
      if (isEnemyCombatant(botTarget, allCombatants[i])) return true;
    }
  }
  return false;
}

/**
 * Wyznacza waypoint patrolu ku srodkowi areny lub najblizszemu zywemu wrogowi (nigdy w martwy rog mapy).
 */
export function resolvePatrolTarget(botTarget, humanPlayer, allCombatants, arenaId, isA1, isA2, isA3, isA5, brain) {
  const effectiveId = resolveArenaId(arenaId);
  const arenaW = getArenaHorizontalWidth(effectiveId);
  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const botCenterY = botTarget.y + (botTarget.h || 70) * 0.5;
  const centerX = isA1 ? 2000 : (isA2 ? 2000 : (isA3 ? 2200 : (isA5 ? 800 : 1600)));
  let bestEnemy = isEnemyCombatant(botTarget, humanPlayer) ? humanPlayer : null;
  let bestDist = bestEnemy
    ? Math.hypot((bestEnemy.x + (bestEnemy.w || 24) * 0.5) - botCenterX, (bestEnemy.y + (bestEnemy.h || 70) * 0.5) - botCenterY)
    : Infinity;

  if (Array.isArray(allCombatants)) {
    for (let i = 0; i < allCombatants.length; i++) {
      const c = allCombatants[i];
      if (!isEnemyCombatant(botTarget, c)) continue;
      const d = Math.hypot((c.x + (c.w || 24) * 0.5) - botCenterX, (c.y + (c.h || 70) * 0.5) - botCenterY);
      if (d < bestDist) {
        bestDist = d;
        bestEnemy = c;
      }
    }
  }

  const rawX = bestEnemy ? (bestEnemy.x + (bestEnemy.w || 24) * 0.5) : centerX;
  const safeX = Math.max(220, Math.min(arenaW - 220, rawX));
  const safeY = bestEnemy ? bestEnemy.y : (isA1 ? 1850 : (isA2 ? 420 : (isA3 ? 1130 : 900)));
  if (brain) {
    brain.patrolTargetX = safeX;
    brain.patrolTargetY = safeY;
  }
  return safeX;
}

/**
 * Wymusza ucieczke ze skrajnego rogu mapy (x < 220 lub x > worldWidth - 220 po ~1.2 s)
 * oraz lekko rozprasza sklejone sojusznicze boty (|dx| < 36 && |dy| < 48).
 */
export function updateCornerEscapeAndAllySeparation(botTarget, allCombatants, targetEnemy, arenaId, brain, targetX) {
  if (!botTarget || !brain) return targetX;
  if (brain.navActive) {
    brain.allySeparateTimer = 0;
    brain.cornerEscapeTimer = 0;
    return targetX;
  }
  const effectiveId = resolveArenaId(arenaId);
  const arenaW = getArenaHorizontalWidth(effectiveId);
  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const botCenterY = botTarget.y + (botTarget.h || 70) * 0.5;

  const inClimbOrEscape = !!(brain.climbPhase === 'EXIT_SHADOW' || brain.climbPhase === 'ASCEND_CLEAR' || brain.verticalEscapeActive);
  const nearCorner = botCenterX < 220 || botCenterX > arenaW - 220;
  if (nearCorner && !inClimbOrEscape && (Math.abs(botTarget.vx || 0) < 2.4 || !targetEnemy || !brain.hasLos)) {
    brain.cornerTime++;
    if (brain.cornerTime >= 72) {
      brain.cornerEscapeTimer = 95;
      brain.cornerTime = 0;
    }
  } else if (!nearCorner) {
    brain.cornerTime = Math.max(0, brain.cornerTime - 2);
  }

  let outX = targetX;
  if (brain.cornerEscapeTimer > 0) {
    brain.cornerEscapeTimer--;
    const dirToCenter = botCenterX < arenaW * 0.5 ? 1 : -1;
    if (!inClimbOrEscape && !brain.rescueActive && !brain.hazardActive && (!targetEnemy || !brain.hasLos || (outX - botCenterX) * dirToCenter <= 0 || Math.abs(outX - botCenterX) < 90)) {
      outX = Math.max(240, Math.min(arenaW - 240, botCenterX + dirToCenter * 520));
    }
  }

  const inDirectLosFight = !!(targetEnemy && !targetEnemy.isDead && brain.hasLos);
  if (!inDirectLosFight && !inClimbOrEscape && !brain.rescueActive && !brain.hazardActive && brain.gapCrossTimer <= 0 && brain.state !== 'TAKE_COVER') {
    if (brain.allySeparateTimer > 0) {
      brain.allySeparateTimer--;
    } else if (Array.isArray(allCombatants) && ((brain.tickCounter + (botTarget.botIndex || 0)) % 2 === 0)) {
      for (let i = 0; i < allCombatants.length; i++) {
        const other = allCombatants[i];
        if (!other || other === botTarget || other.isDead || (other.isBot && !other.active)) continue;
        if (!botTarget.team || !other.team || String(botTarget.team).startsWith('FFA_') || botTarget.team !== other.team) continue;
        const dx = botCenterX - (other.x + (other.w || 24) * 0.5);
        const dy = botCenterY - (other.y + (other.h || 70) * 0.5);
        if (Math.abs(dx) < 95 && Math.abs(dy) < 75) {
          let sepDir = Math.abs(dx) >= 4
            ? (dx > 0 ? 1 : -1)
            : (((botTarget.botIndex || 0) < (other.botIndex || 0)) ? -1 : 1);
          const objX = (brain.modeObjective && brain.modeObjective.active) ? brain.modeObjective.x : outX;
          if (botCenterX > arenaW - 240 && sepDir > 0) sepDir = -1;
          else if (botCenterX < 240 && sepDir < 0) sepDir = 1;
          else if (botCenterX > arenaW - 900 && sepDir > 0 && (outX < botCenterX - 180 || objX < botCenterX - 180)) sepDir = -1;
          else if (botCenterX < 900 && sepDir < 0 && (outX > botCenterX + 180 || objX > botCenterX + 180)) sepDir = 1;
          brain.allySeparateDir = sepDir;
          brain.allySeparateTimer = 34;
          break;
        }
      }
    }
    if (brain.allySeparateTimer > 0 && brain.allySeparateDir !== 0) {
      if (brain.state === 'PATROL' || brain.state === 'FLANK' || Math.abs(outX - botCenterX) < 160 || nearCorner) {
        const offsetMag = 180 + Math.abs((brain.patrolOffsetX || 0) * 0.35);
        outX = Math.max(200, Math.min(arenaW - 200, botCenterX + brain.allySeparateDir * offsetMag));
      }
    }
  } else {
    brain.allySeparateTimer = 0;
  }

  if ((brain.state === 'PATROL' || brain.state === 'FLANK') && !inClimbOrEscape && !brain.rescueActive && !brain.hazardActive) {
    outX = Math.max(190, Math.min(arenaW - 190, outX));
  }
  return outX;
}

function clampObjectiveX(x, arenaW) {
  return Math.max(220, Math.min(arenaW - 220, x));
}

export function ensureBotModeObjective(brain) {
  if (!brain) return null;
  if (!brain.modeObjective) {
    brain.modeObjective = {
      active: false,
      kind: 'PATROL_CENTER',
      x: 2000,
      y: 1850,
      targetId: null,
      refreshTimer: 0
    };
  }
  if (!brain._enemiesScratch) brain._enemiesScratch = [];
  if (!brain._teammatesScratch) brain._teammatesScratch = [];
  if (!brain._arenaCtxScratch) brain._arenaCtxScratch = { arenaId: '', mode: 'TDM', worldWidth: 4000, centerX: 2000, centerY: 1850 };
  return brain.modeObjective;
}

/**
 * Wypelnia prealokowane bufory enemies/teammates/arenaCtx bez alokacji tablic co klatke.
 */
export function fillBotModeInputs(botTarget, humanPlayer, allCombatants, arenaId, brain) {
  ensureBotModeObjective(brain);
  const enemies = brain._enemiesScratch;
  const teammates = brain._teammatesScratch;
  enemies.length = 0;
  teammates.length = 0;

  const isFFA = isDeathmatchFFA();
  const botTeam = botTarget?.team;
  const pushCandidate = (cand) => {
    if (!cand || cand === botTarget) return;
    const isLyingZombie = !!(cand.isZombie && cand.isDead && cand.hasHead && !cand.decapitated);
    if (cand.isDead && !isLyingZombie) return;
    if (cand.isBot && !cand.active && !isLyingZombie) return;
    const sameTeam = !isFFA && !cand.isZombie && botTeam && cand.team && !String(botTeam).startsWith('FFA_') && !String(cand.team).startsWith('FFA_') && botTeam === cand.team;
    if (sameTeam) {
      if (!teammates.includes(cand)) teammates[teammates.length] = cand;
    } else if (!enemies.includes(cand)) {
      enemies[enemies.length] = cand;
    }
  };

  pushCandidate(humanPlayer);
  if (Array.isArray(allCombatants)) {
    for (let i = 0; i < allCombatants.length; i++) {
      pushCandidate(allCombatants[i]);
    }
  }

  const ctx = brain._arenaCtxScratch;
  ctx.arenaId = resolveArenaId(arenaId);
  ctx.mode = isFFA ? 'FFA' : normalizeActiveGameMode(deathmatchState?.mode || deathmatchConfig?.mode);
  ctx.worldWidth = getArenaHorizontalWidth(ctx.arenaId);
  ctx.centerX = isArena1Id(ctx.arenaId) ? 2000 : (isArena2Id(ctx.arenaId) ? 2000 : (isArena3Id(ctx.arenaId) ? 2200 : (isArena5Id(ctx.arenaId) ? 800 : Math.round(ctx.worldWidth * 0.5))));
  ctx.centerY = isArena1Id(ctx.arenaId) ? 1850 : (isArena2Id(ctx.arenaId) ? 420 : (isArena3Id(ctx.arenaId) ? 1130 : 900));
  return ctx;
}

function findMatchingCrate(targetId) {
  const list = killstreakState?.activeCarePackages;
  if (!Array.isArray(list) || !targetId) return null;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (!c || c.isOpen || !c.isGrounded || c.awaitingVtol) continue;
    const cid = c.id || `crate_${i}`;
    if (cid === targetId) return c;
  }
  return null;
}

/**
 * Bezalokacyjnie wyznacza i odswieza co ~30-45 klatek makro-cel bota wynikajacy z trybu gry
 * (TDM, FFA, opcjonalne tryby strefowe/flagowe oraz fallback na centrum areny).
 */
export function resolveBotModeObjective(bot, brain, enemies, teammates, arenaContext) {
  const obj = ensureBotModeObjective(brain);
  if (!bot || !obj) return obj;

  const botCenterX = bot.x + (bot.w || 24) * 0.5;
  const botCenterY = bot.y + (bot.h || 70) * 0.5;
  const arenaId = resolveArenaId(arenaContext?.arenaId || '');
  const arenaW = arenaContext?.worldWidth || getArenaHorizontalWidth(arenaId);
  const isA1 = isArena1Id(arenaId);
  const centerX = typeof arenaContext?.centerX === 'number'
    ? arenaContext.centerX
    : (isA1 ? 2000 : (isArena2Id(arenaId) ? 2000 : (isArena3Id(arenaId) ? 2200 : (isArena5Id(arenaId) ? 800 : Math.round(arenaW * 0.5)))));
  const centerY = typeof arenaContext?.centerY === 'number'
    ? arenaContext.centerY
    : (isA1 ? 1850 : (isArena2Id(arenaId) ? 420 : (isArena3Id(arenaId) ? 1130 : 900)));

  const rawMode = arenaContext?.mode || (isDeathmatchFFA() ? 'FFA' : (deathmatchState?.mode || deathmatchConfig?.mode || 'TDM'));
  const mode = (rawMode === 'ZONE' || rawMode === 'KOTH' || rawMode === 'CTF' || rawMode === 'FLAG')
    ? rawMode
    : normalizeActiveGameMode(rawMode);

  const enemyCount = Array.isArray(enemies) ? enemies.length : 0;
  let needRefresh = !obj.active || obj.refreshTimer <= 0;

  if (!needRefresh) {
    if (obj.kind === 'SUPPLY') {
      const crate = findMatchingCrate(obj.targetId);
      if (!crate || Math.hypot(botCenterX - obj.x, botCenterY - obj.y) < 38) {
        needRefresh = true;
      }
    } else if (obj.kind === 'HUNT_ENEMY') {
      let locked = null;
      for (let i = 0; i < enemyCount; i++) {
        const e = enemies[i];
        if (!e || e.isDead) continue;
        const eid = e.id || e.name || 'enemy';
        if (eid === obj.targetId) {
          locked = e;
          break;
        }
      }
      if (!locked) {
        needRefresh = true;
      } else {
        obj.x = clampObjectiveX(locked.x + (locked.w || 24) * 0.5, arenaW);
        obj.y = locked.y;
        if (Math.hypot(botCenterX - obj.x, botCenterY - obj.y) < 60 && !brain.hasLos) {
          needRefresh = true;
        }
      }
    } else if (obj.kind === 'PATROL_CENTER' && enemyCount > 0) {
      needRefresh = true;
    }
  }

  if (!needRefresh) {
    obj.x = Math.max(130, Math.min(arenaW - 130, obj.x));
    obj.refreshTimer--;
    return obj;
  }

  const botIdx = bot.botIndex || 0;
  const wasInactive = !obj.active;
  obj.refreshTimer = wasInactive ? (10 + (botIdx * 7) % 25) : (32 + (botIdx * 5) % 14);
  obj.active = true;

  // 1. Opcjonalne tryby obiektowe (strefy / flagi), jesli przekazane w arenaContext
  if (arenaContext?.objectiveFlag?.active) {
    const f = arenaContext.objectiveFlag;
    obj.kind = 'MODE_FLAG';
    const spread = ((botIdx % 3) === 0) ? 0 : (((botIdx % 2) === 0) ? -75 : 75);
    obj.x = clampObjectiveX((f.x || centerX) + spread, arenaW);
    obj.y = typeof f.y === 'number' ? f.y : centerY;
    obj.targetId = f.id || 'mode_flag';
    return obj;
  }
  if (arenaContext?.objectiveZone?.active) {
    const z = arenaContext.objectiveZone;
    obj.kind = 'MODE_ZONE';
    const spread = ((botIdx % 3) === 0) ? 0 : (((botIdx % 2) === 0) ? -90 : 90);
    obj.x = clampObjectiveX((z.x || centerX) + spread, arenaW);
    obj.y = typeof z.y === 'number' ? z.y : centerY;
    obj.targetId = z.id || 'mode_zone';
    return obj;
  }

  // 2. Zbadaj najblizszego, drugiego najblizszego oraz srodek skupiska zywych wrogow
  let closest1 = null;
  let dist1 = Infinity;
  let closest2 = null;
  let dist2 = Infinity;
  let sumX = 0;
  let sumY = 0;
  let aliveCount = 0;
  for (let i = 0; i < enemyCount; i++) {
    const e = enemies[i];
    if (!e || e.isDead) continue;
    const ex = e.x + (e.w || 24) * 0.5;
    const ey = e.y + (e.h || 70) * 0.5;
    const d = Math.hypot(ex - botCenterX, ey - botCenterY);
    sumX += ex;
    sumY += ey;
    aliveCount++;
    if (d < dist1) {
      dist2 = dist1;
      closest2 = closest1;
      dist1 = d;
      closest1 = e;
    } else if (d < dist2) {
      dist2 = d;
      closest2 = e;
    }
  }

  // 3. Sprawdz aktywne zrzuty (Care Package / SENTRY_GUN): max 1 najblizszy bot bez LOS w TDM
  const crates = killstreakState?.activeCarePackages;
  if (Array.isArray(crates) && crates.length > 0 && !brain.hasLos) {
    let bestCrate = null;
    let bestCrateDist = Infinity;
    let bestCrateId = null;
    for (let i = 0; i < crates.length; i++) {
      const c = crates[i];
      if (!c || c.isOpen || !c.isGrounded || c.awaitingVtol) continue;
      const cx = c.x + (c.w || 38) * 0.5;
      const cy = c.y + (c.h || 34) * 0.5;
      const d = Math.hypot(cx - botCenterX, cy - botCenterY);
      if (d < bestCrateDist) {
        bestCrateDist = d;
        bestCrate = c;
        bestCrateId = c.id || `crate_${i}`;
      }
    }
    if (bestCrate) {
      let claimedByOther = false;
      if (mode === 'TDM' && Array.isArray(teammates)) {
        const crateX = bestCrate.x + (bestCrate.w || 38) * 0.5;
        const crateY = bestCrate.y + (bestCrate.h || 34) * 0.5;
        for (let i = 0; i < teammates.length; i++) {
          const tm = teammates[i];
          if (!tm || tm.isDead) continue;
          const tmObj = tm._brain?.modeObjective;
          if (tmObj && tmObj.active && tmObj.kind === 'SUPPLY' && tmObj.targetId === bestCrateId) {
            claimedByOther = true;
            break;
          }
          const tmD = Math.hypot((tm.x + (tm.w || 24) * 0.5) - crateX, (tm.y + (tm.h || 70) * 0.5) - crateY);
          if (tmD + 20 < bestCrateDist) {
            claimedByOther = true;
            break;
          }
        }
      }
      const ffaSupplyOk = (mode !== 'FFA') || (bestCrateDist < 520 && bestCrateDist < dist1 * 0.85);
      if (!claimedByOther && ffaSupplyOk) {
        obj.kind = 'SUPPLY';
        obj.x = clampObjectiveX(bestCrate.x + (bestCrate.w || 38) * 0.5, arenaW);
        obj.y = bestCrate.y;
        obj.targetId = bestCrateId;
        return obj;
      }
    }
  }

  // 4. Przydzial celu bojowego w TDM / FFA (z rozproszeniem po botIndex w TDM)
  if (aliveCount > 0 && closest1) {
    obj.kind = 'HUNT_ENEMY';
    if (mode === 'TDM') {
      const slot = botIdx % 3;
      let targetE = closest1;
      let spreadX = 0;
      if (slot === 1) {
        targetE = closest2 || closest1;
        spreadX = closest2 ? 55 : 110;
      } else if (slot === 2) {
        if (aliveCount >= 2) {
          const avgX = sumX / aliveCount;
          const avgY = sumY / aliveCount;
          obj.x = clampObjectiveX(avgX - 65, arenaW);
          obj.y = avgY - 35;
          obj.targetId = closest1.id || closest1.name || 'cluster';
          return obj;
        }
        spreadX = -110;
      }
      const rawX = targetE.x + (targetE.w || 24) * 0.5 + spreadX;
      obj.x = clampObjectiveX(rawX, arenaW);
      obj.y = targetE.y;
      obj.targetId = targetE.id || targetE.name || 'enemy';
    } else {
      obj.x = clampObjectiveX(closest1.x + (closest1.w || 24) * 0.5, arenaW);
      obj.y = closest1.y;
      obj.targetId = closest1.id || closest1.name || 'enemy';
    }
    return obj;
  }

  // 5. Fallback (wszyscy wrogowie w trakcie respawnu): taktyczny rozrzut w centrum areny
  const centerSpread = ((botIdx % 3) - 1) * 180;
  obj.kind = 'PATROL_CENTER';
  obj.x = clampObjectiveX(centerX + centerSpread, arenaW);
  obj.y = centerY;
  obj.targetId = 'center';
  return obj;
}

const _arena2EscInfoScratch = {
  active: false,
  surgeState: 'CALM',
  currentY: 2160,
  peakY: 1480,
  turbineActive: false,
  turbineMinX: 1920,
  turbineMaxX: 2160,
  turbineCenterX: 2040,
  leftGeyserActive: false,
  rightGeyserActive: false
};

const _arena2EscResultScratch = {
  shouldEscape: false,
  targetX: 2040,
  targetY: 980,
  useAirflow: false,
  preferJetpack: false
};

/**
 * Bezalokacyjnie wyznacza droge ucieczki bota w gore podczas alarmu/przyplywu kwasu w Arenie 2.
 * Wykorzystuje najblizszy aktywny gejzer pary na dolnych torach, kratke wywiewu na Glownej Estakadzie lub rampy.
 */
export function evaluateArena2AcidEscapeTarget(botTarget, arenaObj, brain, outTarget = null) {
  const out = outTarget || _arena2EscResultScratch;
  out.shouldEscape = false;
  out.useAirflow = false;
  out.preferJetpack = false;

  if (!botTarget || botTarget.isDead || !arenaObj || typeof arenaObj.getHazardEscapeState !== 'function') {
    return out;
  }

  const esc = arenaObj.getHazardEscapeState(_arena2EscInfoScratch);
  if (!esc || !esc.active) return out;

  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const botY = botTarget.y;
  const peakY = esc.peakY || 1480;
  const feetY = botY + (botTarget.h || 70);

  // Bot jest nisko (ponizej bezpieczenstwa peakY - 120) lub blisko podnoszacego sie kwasu
  const isLow = (botY > peakY - 120) || (feetY > esc.currentY - 220);
  if (!isLow) return out;

  out.shouldEscape = true;
  out.preferJetpack = true;

  const leftVentX = esc.leftGeyserX || 820;
  const rightVentX = esc.rightGeyserX || 3250;

  const jetMax = botTarget.jetMax || 144;
  if (botCenterX < 1050) {
    if (esc.leftGeyserActive && Math.abs(botCenterX - leftVentX) < 520) {
      out.targetX = leftVentX;
      out.targetY = 980;
      out.useAirflow = true;
    } else if (!botTarget.onGround && (botTarget.jetFuel || 0) > jetMax * 0.25) {
      out.targetX = 820;
      out.targetY = 980;
    } else {
      out.targetX = 1220;
      out.targetY = 1360;
    }
  } else if (botCenterX > 2950) {
    if (esc.rightGeyserActive && Math.abs(botCenterX - rightVentX) < 520) {
      out.targetX = rightVentX;
      out.targetY = 1000;
      out.useAirflow = true;
    } else if (!botTarget.onGround && (botTarget.jetFuel || 0) > jetMax * 0.25) {
      out.targetX = 2860;
      out.targetY = 1000;
    } else {
      out.targetX = 3360;
      out.targetY = 1000;
    }
  } else if (esc.turbineActive) {
    out.targetX = esc.turbineCenterX || 2040;
    out.targetY = 580;
    out.useAirflow = true;
    if (botCenterX >= (esc.turbineMinX || 1920) && botCenterX <= (esc.turbineMaxX || 2160)) {
      out.preferJetpack = (botTarget.vy || 0) > -0.5;
    }
  } else {
    out.targetX = botCenterX < 2040 ? 720 : 3360;
    out.targetY = botCenterX < 2040 ? 980 : 1000;
  }

  return out;
}
