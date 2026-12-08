// =========================================================================
// BOTNAVIGATION.JS - SYSTEM INTELIGENTNEJ NAWIGACJI, ANTI-STUCK I HISTEREZY
// Wykrywanie figur/przeszkod nad glowa, okno zaciecia 0.45s (< 12px),
// histereza obrotu (facing) i zerowa alokacja obiektow na klatke.
// =========================================================================

import { arena5State, CELL_SIZE, COLS } from './arenas/arena5/state.js';
import { ARENA_PLATFORMS, customObstacles, getPlatformSurfaceY } from './obstacles/state.js';
import { getPolygonVerticalSpanAtX } from './obstacles/polygonCollision.js';
import { triggerStrikerGroundDash } from './classes/striker.js';
import { triggerEnforcerBlastJump } from './classes/enforcer.js';
import {
  getArena1WalkableLedges,
  getArenaHorizontalWidth,
  isArena1Id,
  resolveArenaId
} from './botSensors.js';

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
        if (span) pBottom = span.maxY;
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

  if (typeof botTarget._lastNavX !== 'number') botTarget._lastNavX = botTarget.x;
  if (typeof botTarget._lastNavY !== 'number') botTarget._lastNavY = botTarget.y;
  botTarget._stuckTimer = botTarget._stuckTimer || 0;
  botTarget._overheadEscapeLockTimer = botTarget._overheadEscapeLockTimer || 0;
  botTarget._overheadEscapeDir = botTarget._overheadEscapeDir || 0;

  // Okno 0.45 s (27 klatek) i prog przemieszczenia < 12 px
  const isTryingToMove = !!(bKeys.left || bKeys.right || bKeys.up);
  if (brain) {
    if (brain.unstuckActionTimer > 0) {
      brain.unstuckActionTimer--;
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

  // SYTUACJA A0: ZSYNCHRONIZOWANA EWAKUACJA SPOD NAWISU (z checkOverheadClearance w botSensors)
  if (brain && brain.overheadBlocked) {
    const isAirborneUnder = !botTarget.onGround || botTarget.isJumping;
    const wantsClimbUnder = (typeof targetY === 'number' && !isNaN(targetY) && targetY < botTarget.y - 55) || brain.rescueActive || brain.verticalFlankMode === 'CLIMB_AROUND';
    const ceilGap = botTarget.y - brain.overheadCeilingY;
    bKeys.up = false;

    if (isAirborneUnder || wantsClimbUnder || ceilGap < 30) {
      const escDir = brain.underhangEscapeDir || (brain.overheadExitX >= botCenterX ? 1 : -1);
      botTarget._overheadEscapeDir = escDir;
      if (escDir < 0) {
        bKeys.left = true;
        bKeys.right = false;
      } else {
        bKeys.right = true;
        bKeys.left = false;
      }
      applyFacingHysteresis(botTarget, escDir, brain, false);
      if (!isAirborneUnder && ceilGap > -10 && ceilGap < 30) {
        bKeys.down = true;
        botTarget.crouchTimer = 12;
      }
      return true;
    }
    // Bot stoi na przestronnej polce pod skala i walczy na tym samym pietrze: nie zmuszaj do ucieczki, tylko zablokuj skok w sufit
    return false;
  }

  // SYTUACJA A: BOT ZNAJDUJE SIE POD FIGURA LUB SUFITEM (np. ARENA_5 Tetris / tunele ARENA_3)
  if (info.isUnderOverhead) {
    const isA1 = (currentArenaId === 'arena-1' || currentArenaId === 'ARENA_1' || currentArenaId === 'HALLELUJAH' || currentArenaId === 'HALLELUJAH_MOUNTAINS');
    if (isA1 && info.structureType === 'ROCK_OVERHANG' && info.clearance >= 115) {
      return false;
    }
    if (isA1 && info.structureType === 'ROCK_OVERHANG' && botTarget.onGround && info.clearance >= 32 && !(typeof targetY === 'number' && targetY < botTarget.y - 55)) {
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
    const isStriker = (botClassId === 'STRIKER' || botClassId === 'PLAYMAKER' || botClassId === 'SWEEPER');
    const isEnforcer = (botClassId === 'ENFORCER');

    if (botTarget._stuckTimer > 15 || (brain && brain.stuckWindowFrames >= 27)) {
      if (isStriker && botTarget.strikerDashCooldown <= 0 && (botTarget.jetFuel || 0) >= 15 && !botTarget.isCrouching) {
        botTarget.jetFuel = Math.max(0, botTarget.jetFuel - 15);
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

  if (brain && brain.unstuckActionTimer > 0 && brain.unstuckDir !== 0) {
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
  if (triggeredStuck && (bKeys.left || bKeys.right)) {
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
      const topY = (plat.isSlope || Array.isArray(plat.surfacePoints))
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
  const effectiveId = resolveArenaId(arenaId);
  const arenaW = getArenaHorizontalWidth(effectiveId);
  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const botCenterY = botTarget.y + (botTarget.h || 70) * 0.5;

  const nearCorner = botCenterX < 220 || botCenterX > arenaW - 220;
  if (nearCorner && (Math.abs(botTarget.vx || 0) < 2.4 || !targetEnemy || !brain.hasLos)) {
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
    if (!brain.rescueActive && !brain.hazardActive && (!targetEnemy || !brain.hasLos || (outX - botCenterX) * dirToCenter <= 0 || Math.abs(outX - botCenterX) < 90)) {
      outX = Math.max(240, Math.min(arenaW - 240, botCenterX + dirToCenter * 520));
    }
  }

  const inDirectLosFight = !!(targetEnemy && !targetEnemy.isDead && brain.hasLos);
  if (!inDirectLosFight && !brain.rescueActive && !brain.hazardActive && brain.gapCrossTimer <= 0) {
    if (brain.allySeparateTimer > 0) {
      brain.allySeparateTimer--;
    } else if (Array.isArray(allCombatants) && ((brain.tickCounter + (botTarget.botIndex || 0)) % 4 === 0)) {
      for (let i = 0; i < allCombatants.length; i++) {
        const other = allCombatants[i];
        if (!other || other === botTarget || other.isDead || (other.isBot && !other.active)) continue;
        if (!botTarget.team || !other.team || String(botTarget.team).startsWith('FFA_') || botTarget.team !== other.team) continue;
        const dx = botCenterX - (other.x + (other.w || 24) * 0.5);
        const dy = botCenterY - (other.y + (other.h || 70) * 0.5);
        if (Math.abs(dx) < 36 && Math.abs(dy) < 48) {
          let sepDir = Math.abs(dx) >= 4
            ? (dx > 0 ? 1 : -1)
            : (((botTarget.botIndex || 0) < (other.botIndex || 0)) ? -1 : 1);
          if (botCenterX > arenaW - 240 && sepDir > 0) sepDir = -1;
          else if (botCenterX < 240 && sepDir < 0) sepDir = 1;
          brain.allySeparateDir = sepDir;
          brain.allySeparateTimer = 28;
          break;
        }
      }
    }
    if (brain.allySeparateTimer > 0 && brain.allySeparateDir !== 0) {
      if (brain.state === 'PATROL' || Math.abs(outX - botCenterX) < 120 || nearCorner) {
        outX = Math.max(200, Math.min(arenaW - 200, botCenterX + brain.allySeparateDir * 180));
      }
    }
  } else {
    brain.allySeparateTimer = 0;
  }

  if ((brain.state === 'PATROL' || brain.state === 'FLANK') && !brain.rescueActive && !brain.hazardActive) {
    outX = Math.max(190, Math.min(arenaW - 190, outX));
  }
  return outX;
}
