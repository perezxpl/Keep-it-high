// =========================================================================
// BOTNAVIGATION.JS - SYSTEM INTELIGENTNEJ NAWIGACJI, ANTI-STUCK I HISTEREZY
// Wykrywanie figur/przeszkod nad glowa, okno zaciecia 0.45s (< 12px),
// histereza obrotu (facing) i zerowa alokacja obiektow na klatke.
// =========================================================================

import { arena5State, CELL_SIZE, COLS } from './arenas/arena5/state.js';
import { ARENA_PLATFORMS, customObstacles, getPlatformSurfaceY } from './obstacles/state.js';
import { getPolygonVerticalSpanAtX } from './obstacles/polygonCollision.js';
import { triggerStrikerGroundDash, hasRocketBootsEquipped } from './classes/striker.js';
import { triggerEnforcerBlastJump } from './classes/enforcer.js';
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
import { evaluateBotUnstuckCore } from './botUnstuck.js';
import {
  hasAnyAliveEnemy,
  resolvePatrolTargetCore,
  updateCornerEscapeAndAllySeparationCore,
  ensureBotModeObjective,
  fillBotModeInputsCore,
  resolveBotModeObjectiveCore
} from './botModeObjectives.js';

export { hasAnyAliveEnemy, ensureBotModeObjective };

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

const _unstuckDeps = {
  getArenaHorizontalWidth,
  resolveArenaId,
  handleBotMacroStallRecovery,
  triggerStrikerGroundDash,
  hasRocketBootsEquipped,
  triggerEnforcerBlastJump,
  writeOverheadResult,
  getOverheadStructureInfo,
  applyFacingHysteresis
};

/**
 * Detektor zaciecia (~0.45 s / 27 klatek przy przesunieciu < 12 px) + ewakuacja spod sufitow/glazow.
 */
export function evaluateBotUnstuck(botTarget, bKeys, targetX, targetY, currentArenaId = '', groundY = 1200, spawnGrass = null, brain = null) {
  return evaluateBotUnstuckCore(botTarget, bKeys, targetX, targetY, currentArenaId, groundY, spawnGrass, brain, _unstuckDeps);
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

const _arenaHelpers = {
  resolveArenaId,
  getArenaHorizontalWidth,
  isArena1Id,
  isArena2Id,
  isArena3Id,
  isArena5Id
};

/**
 * Wyznacza waypoint patrolu ku srodkowi areny lub najblizszemu zywemu wrogowi (nigdy w martwy rog mapy).
 */
export function resolvePatrolTarget(botTarget, humanPlayer, allCombatants, arenaId, isA1, isA2, isA3, isA5, brain) {
  return resolvePatrolTargetCore(botTarget, humanPlayer, allCombatants, arenaId, isA1, isA2, isA3, isA5, brain, _arenaHelpers);
}

/**
 * Wymusza ucieczke ze skrajnego rogu mapy (x < 220 lub x > worldWidth - 220 po ~1.2 s)
 * oraz lekko rozprasza sklejone sojusznicze boty (|dx| < 36 && |dy| < 48).
 */
export function updateCornerEscapeAndAllySeparation(botTarget, allCombatants, targetEnemy, arenaId, brain, targetX) {
  return updateCornerEscapeAndAllySeparationCore(botTarget, allCombatants, targetEnemy, arenaId, brain, targetX, _arenaHelpers);
}

/**
 * Wypelnia prealokowane bufory enemies/teammates/arenaCtx bez alokacji tablic co klatke.
 */
export function fillBotModeInputs(botTarget, humanPlayer, allCombatants, arenaId, brain) {
  return fillBotModeInputsCore(botTarget, humanPlayer, allCombatants, arenaId, brain, _arenaHelpers);
}

/**
 * Bezalokacyjnie wyznacza i odswieza co ~30-45 klatek makro-cel bota wynikajacy z trybu gry
 * (TDM, FFA, opcjonalne tryby strefowe/flagowe oraz fallback na centrum areny).
 */
export function resolveBotModeObjective(bot, brain, enemies, teammates, arenaContext) {
  return resolveBotModeObjectiveCore(bot, brain, enemies, teammates, arenaContext, _arenaHelpers);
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
