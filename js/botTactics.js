// =========================================================================
// BOTTACTICS.JS - TAKTYKA PRZETRWANIA, ZAGROZENIA, PROGI I BLOKI ARENY 5
// Zero alokacji obiektow/tablic na klatke w petli AI, ZERO EMOJIS
// =========================================================================

import {
  arena1AirshipCombatState,
  VTOL_GUNSHIP_DANGER_ZONE,
  VTOL_AIRSTRIKE_CONFIG
} from './arenas/arena1/airshipCombat.js';
import { arena5State, CELL_SIZE, COLS, BASE_FLOOR_Y } from './arenas/arena5/state.js';
import { ARENA_PLATFORMS, customObstacles, getPlatformSurfaceY } from './obstacles/state.js';
import { getActivePolygonCovers, hasActiveClosedPolygons, getPolygonVerticalSpanAtX, isPlatformDropThroughAllowed } from './obstacles/polygonCollision.js';
import { hasClearLineOfSight } from './obstacles/raycast.js';
import { activeProjectiles } from './projectiles/state.js';
import { killstreakState } from './killstreaks/state.js';
import { activeSentryGuns } from './killstreaks/sentryGun.js';
import { hazardsState } from './hazards/state.js';
import { pickupState } from './pickup/state.js';
import { ARENA_2_CONFIG, ACID_SURGE_SYSTEM } from './arenas/arena2/state.js';
import {
  activeSurfaceFires,
  activeFuelGlobs,
  activeFlameStreams
} from './weapons/flamethrower/state.js';
import {
  resolveArenaId,
  isArena1Id,
  isArena2Id,
  isArena5Id,
  getArenaHorizontalWidth,
  getWalkableSurfaceBelow,
  evaluateLookAheadEdge,
  traceArena1Ray,
  isBotHoldingOverheadCover
} from './botSensors.js';
import { normalizeBotDifficulty } from './botTargeting.js';

const WEAPON_TIER_MAP = {
  MINIGUN: 6,
  FLAMETHROWER: 5,
  RPG7: 5,
  SNIPER: 4,
  SHOTGUN: 3,
  AK47: 3,
  SAWED_OFF: 2,
  REVOLVER: 2,
  GLOCK: 1,
  KNIFE: 0,
  MACHETE: 0,
  AXE: 0,
  NANO_SABER: 0
};

export const TACTICS_PROFILES = Object.freeze({
  easy: Object.freeze({
    coverHpRatio: 0.25,
    coverReloadEnabled: false,
    retreatHpRatio: 0.16,
    maxCoverFrames: 75,
    maxRetreatFrames: 85,
    cooldownFrames: 150
  }),
  medium: Object.freeze({
    coverHpRatio: 0.35,
    coverReloadEnabled: true,
    retreatHpRatio: 0.22,
    maxCoverFrames: 95,
    maxRetreatFrames: 110,
    cooldownFrames: 115
  }),
  hard: Object.freeze({
    coverHpRatio: 0.42,
    coverReloadEnabled: true,
    retreatHpRatio: 0.28,
    maxCoverFrames: 105,
    maxRetreatFrames: 120,
    cooldownFrames: 90
  })
});

const _coverResultScratch = {
  found: false,
  x: 0,
  y: 0,
  safeX: 0,
  safeY: 0,
  w: 0,
  h: 0,
  isLow: false,
  dist: Infinity,
  ref: null
};

const _tacticsOutScratch = {
  active: false,
  mode: 'NONE',
  targetX: 0,
  targetY: 0,
  shouldCrouch: false,
  facingDir: 1
};

const _edgeOutScratch = {
  escalatedGapCross: false,
  targetX: 0,
  targetY: 0
};

function getTacticsProfile(botTarget) {
  const key = normalizeBotDifficulty(botTarget?.difficulty);
  return TACTICS_PROFILES[key] || TACTICS_PROFILES.medium;
}

function isSameTeam(a, b) {
  if (!a || !b) return false;
  const tA = a.team;
  if (!tA || tA !== b.team) return false;
  return !(typeof tA === 'string' && tA.charCodeAt(0) === 70 && tA.startsWith('FFA_'));
}

function isSameTeamValue(teamA, teamB) {
  if (!teamA || teamA !== teamB) return false;
  return !(typeof teamA === 'string' && teamA.charCodeAt(0) === 70 && teamA.startsWith('FFA_'));
}

const _fireBoundsScratch = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
const _fireSideLeftScratch = { open: false, cost: Infinity, exitX: 0, isDrop: false };
const _fireSideRightScratch = { open: false, cost: Infinity, exitX: 0, isDrop: false };

function getSurfaceFireBounds(f, out) {
  const w = f.width || 34;
  if (Math.abs(f.nx || 0) > 0.55) {
    const halfSpan = w * 0.60;
    out.minX = f.nx > 0 ? (f.x - 4) : (f.x - 28);
    out.maxX = f.nx > 0 ? (f.x + 28) : (f.x + 4);
    out.minY = f.y - halfSpan - 22;
    out.maxY = f.y + halfSpan + 4;
  } else {
    const halfW = w * 0.55;
    out.minX = f.x - halfW;
    out.maxX = f.x + halfW;
    out.minY = f.y - 36;
    out.maxY = f.y + 18;
  }
  return out;
}

export function tickBotTacticsTimers(brain) {
  if (!brain) return;
  if (brain.edgeBounceWindowTimer > 0) {
    brain.edgeBounceWindowTimer--;
    if (brain.edgeBounceWindowTimer <= 0) {
      brain.edgeBounceCount = 0;
      brain.edgeBounceDir = 0;
    }
  }
  if (brain.edgeCommitTimer > 0) {
    brain.edgeCommitTimer--;
    if (brain.edgeCommitTimer <= 0) {
      brain.edgeCommitDir = 0;
    }
  }
  if (brain.coverCooldown > 0) {
    brain.coverCooldown--;
  }
  if (brain.fireEvadeHoldTimer > 0) {
    brain.fireEvadeHoldTimer--;
    if (brain.fireEvadeHoldTimer <= 0) {
      brain.fireEvadeDir = 0;
    }
  }
}

export function isFireZoneAt(x, feetY) {
  for (let i = 0; i < activeSurfaceFires.length; i++) {
    const f = activeSurfaceFires[i];
    if (!f || f.dead || f.life <= 0) continue;
    const b = getSurfaceFireBounds(f, _fireBoundsScratch);
    if (x >= b.minX - 75 && x <= b.maxX + 75 && feetY >= b.minY - 32 && feetY <= b.maxY + 26) {
      return true;
    }
  }
  for (let i = 0; i < activeFuelGlobs.length; i++) {
    const g = activeFuelGlobs[i];
    if (!g || g.dead || g.life <= 0) continue;
    const rad = (g.radius || 4) + 55;
    if (Math.abs(x - g.x) <= rad && feetY >= g.y - 45 && feetY <= g.y + 95) {
      return true;
    }
  }
  for (let i = 0; i < activeFlameStreams.length; i++) {
    const s = activeFlameStreams[i];
    if (!s || s.dead || s.life <= 0) continue;
    const rad = (s.radius || 18) + 55;
    if (((x - s.x) ** 2 + ((feetY - 35) - s.y) ** 2) <= rad * rad) {
      return true;
    }
  }
  return false;
}

function checkProjectileTrajectoryHit(proj, botCenterX, botCenterY, maxFrames, hitRadius) {
  const vx = proj.vx || 0;
  const vy = proj.vy || 0;
  const speedSq = vx * vx + vy * vy;
  const relX = botCenterX - proj.x;
  const relY = botCenterY - proj.y;
  const curDist = Math.sqrt(relX * relX + relY * relY);
  if (curDist <= hitRadius) return true;
  if (speedSq < 0.25) return false;
  const dot = relX * vx + relY * vy;
  if (dot <= 0) return false;
  const tFrames = Math.min(maxFrames, dot / speedSq);
  const closestX = proj.x + vx * tFrames;
  const closestY = proj.y + vy * tFrames;
  const dxC = botCenterX - closestX, dyC = botCenterY - closestY;
  return (dxC * dxC + dyC * dyC) < hitRadius * hitRadius;
}

function isBotCurrentlyReloading(botTarget) {
  if (!botTarget) return false;
  if (botTarget.isReloading) return true;
  const wep = botTarget.currentWeapon;
  if (!wep || !botTarget.weaponAmmoState) return false;
  const st = botTarget.weaponAmmoState[wep.id];
  return !!(st && st.isReloading);
}

function isFireCorridorBlocked(fromX, toX, bodyTopY, bodyBottomY, arenaW) {
  const minX = fromX < toX ? fromX : toX;
  const maxX = fromX > toX ? fromX : toX;
  if (minX < 14 || maxX > arenaW - 14) return true;
  const yTop = bodyTopY + 10, yBot = bodyBottomY - 10;
  if (yBot <= yTop || !Array.isArray(ARENA_PLATFORMS)) return false;
  for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
    const p = ARENA_PLATFORMS[i];
    if (!p || p.solid === false || p.intact === false || p.destroyed || p.isVine || p.type === 'water' || p.type === 'acid' || p.blocksMovement === false || isPlatformDropThroughAllowed(p)) continue;
    if (typeof p.hp === 'number' && p.hp <= 0) continue;
    const h = p.h ?? p.height ?? p.thickness ?? 24;
    if (p.isCover && h <= 68) continue;
    const bMinX = p._polyBounds ? p._polyBounds.minX : (p.x || 0), bMaxX = p._polyBounds ? p._polyBounds.maxX : ((p.x || 0) + (p.w ?? p.width ?? 0));
    const bMinY = p._polyBounds ? p._polyBounds.minY : (p.y || 0), bMaxY = p._polyBounds ? p._polyBounds.maxY : ((p.y || 0) + h);
    if (bMaxX <= minX || bMinX >= maxX || bMaxY <= yTop || bMinY >= yBot) continue;
    if (p.isClosedPolygon && Array.isArray(p.polygon) && p.polygon.length >= 3) {
      const sx0 = Math.max(minX, bMinX), sx1 = Math.min(maxX, bMaxX);
      if (sx1 < sx0) continue;
      for (let s = 0; s < 4; s++) {
        const sp = getPolygonVerticalSpanAtX(p.polygon, sx0 + ((sx1 - sx0) * s) / 3);
        if (sp && sp.maxY > yTop && sp.minY < yBot) return true;
      }
      continue;
    }
    return true;
  }
  return false;
}

function evaluateFireEscapeSide(exitX, botCenterX, botTop, feetY, arenaW, effectiveId, out) {
  out.open = false; out.cost = Infinity; out.exitX = exitX; out.isDrop = false;
  const dir = exitX >= botCenterX ? 1 : -1;
  if (exitX < 40 || exitX > arenaW - 40 || isFireCorridorBlocked(botCenterX, exitX + dir * 28, botTop - 6, feetY, arenaW) || isFireZoneAt(exitX, feetY)) return out;
  const surfExit = getWalkableSurfaceBelow(exitX, feetY - 12, effectiveId);
  if (surfExit === null || (surfExit - feetY) > 520) return out;
  const surfMid = getWalkableSurfaceBelow((botCenterX + exitX) * 0.5, feetY - 12, effectiveId);
  if (surfMid === null || (surfMid - feetY) > 520) return out;
  out.open = true; out.isDrop = (surfExit - feetY) > 45;
  out.cost = Math.abs(exitX - botCenterX) + (out.isDrop ? 110 : 0);
  return out;
}

function setFireHazardState(brain, x, y, rad, dir, urg, up, forceJet, escapeX) {
  brain.hazardActive = true; brain.hazardType = 'FIRE';
  brain.hazardX = x; brain.hazardY = y; brain.hazardRadius = rad;
  brain.hazardSafeDir = dir; brain.hazardUrgency = urg;
  brain.hazardEvadeUp = up; brain.fireForceJetpack = forceJet;
  brain.fireEscapeTargetX = escapeX;
  return true;
}

/**
 * Skanuje rozszerzone zagrozenia: rakiety RPG-7 (bez fuse), Mołotowy (bez fuse),
 * strefy ognia, wrogie wiezyczki Sentry Gun oraz spadajace bloki na Arenie 5.
 */
export function scanExtendedBotHazards(botTarget, targetEnemy, arenaId, groundY, diffCfg, brain) {
  if (!botTarget || !brain) return false;
  const bW = botTarget.w || 24, bH = botTarget.h || 70;
  const botLeft = botTarget.x, botRight = botTarget.x + bW;
  const botCenterX = botLeft + bW * 0.5, botCenterY = botTarget.y + bH * 0.5;
  const botTop = botTarget.y, feetY = botTop + bH;
  const effectiveId = resolveArenaId(arenaId), arenaW = getArenaHorizontalWidth(effectiveId);
  const hasPolys = hasActiveClosedPolygons(), maxHp = botTarget.maxHp || 100;
  const hpRatio = maxHp > 0 ? ((botTarget.hp || 0) / maxHp) : 1;

  brain.hazardEvadeUp = false; brain.fireForceJetpack = false;
  brain.sentryThreatActive = false; brain.sentryThreatRef = null;

  // 1. Lecace rakiety RPG-7 oraz koktajle Molotowa (pociski bez pola fuse)
  if (!brain.hazardActive && Array.isArray(activeProjectiles)) {
    for (let i = 0; i < activeProjectiles.length; i++) {
      const proj = activeProjectiles[i];
      if (!proj || proj.detonated || proj.state === 'GROUNDED' || typeof proj.fuse === 'number') continue;
      const projId = proj.id ? String(proj.id) : '';
      const isRocket = (proj.type === 'ROCKET' || projId.startsWith('rpg_rocket') || (typeof proj.motorBurnTime === 'number' && proj.motorBurnTime > 0));
      const isMolotov = !isRocket && (proj.type === 'MOLOTOV' || projId.startsWith('molotov_') || (typeof proj.flameTimer === 'number' && (proj.blastRadius || 0) >= 100));
      if (isRocket) {
        if (proj.shooter === botTarget || isSameTeamValue(botTarget.team, proj.team)) continue;
        if (checkProjectileTrajectoryHit(proj, botCenterX, botCenterY, 42, 95)) {
          const vx = proj.vx || 0, vy = proj.vy || 0;
          const cross = vx * (botCenterY - proj.y) - vy * (botCenterX - proj.x);
          brain.hazardActive = true; brain.hazardType = 'ROCKET'; brain.hazardX = proj.x; brain.hazardY = proj.y;
          brain.hazardRadius = (proj.blastRadius || 145) + 35;
          brain.hazardSafeDir = Math.abs(vx) > Math.abs(vy) * 1.6 ? (botCenterX >= proj.x ? 1 : -1) : (cross >= 0 ? -1 : 1);
          brain.hazardUrgency = 2; brain.hazardEvadeUp = true;
          return true;
        }
      } else if (isMolotov) {
        if (proj.shooter === botTarget || isSameTeamValue(botTarget.team, proj.team)) continue;
        if (((botCenterX - proj.x) ** 2 + (botCenterY - proj.y) ** 2) <= 28900 || checkProjectileTrajectoryHit(proj, botCenterX, botCenterY, 32, 115)) {
          brain.hazardActive = true; brain.hazardType = 'MOLOTOV'; brain.hazardX = proj.x; brain.hazardY = proj.y;
          brain.hazardRadius = (proj.blastRadius || 140) + 30;
          brain.hazardSafeDir = botCenterX >= proj.x ? 1 : -1;
          brain.hazardUrgency = 2; brain.hazardEvadeUp = true;
          return true;
        }
      }
    }
  }

  // 2. Plonace strefy ognia, krople paliwa i strumienie miotacza ognia
  if (!brain.hazardActive) {
    let fireMatched = false, inFireCore = false, spanMinX = Infinity, spanMaxX = -Infinity, spanY = feetY;
    for (let i = 0; i < activeSurfaceFires.length; i++) {
      const f = activeSurfaceFires[i];
      if (!f || f.dead || f.life <= 0) continue;
      const b = getSurfaceFireBounds(f, _fireBoundsScratch);
      if (feetY < b.minY - 36 || botTop > b.maxY + 24) continue;
      if (botCenterX >= b.minX - 78 && botCenterX <= b.maxX + 78) {
        fireMatched = true; spanY = f.y;
        if (b.minX < spanMinX) spanMinX = b.minX;
        if (b.maxX > spanMaxX) spanMaxX = b.maxX;
        if (botLeft <= b.maxX + 6 && botRight >= b.minX - 6) inFireCore = true;
      }
    }

    if (fireMatched) {
      for (let pass = 0; pass < 3; pass++) {
        let grew = false;
        for (let i = 0; i < activeSurfaceFires.length; i++) {
          const f = activeSurfaceFires[i];
          if (!f || f.dead || f.life <= 0) continue;
          const b = getSurfaceFireBounds(f, _fireBoundsScratch);
          if (feetY < b.minY - 36 || botTop > b.maxY + 24) continue;
          if (b.minX <= spanMaxX + 95 && b.maxX >= spanMinX - 95) {
            if (b.minX < spanMinX) { spanMinX = b.minX; grew = true; }
            if (b.maxX > spanMaxX) { spanMaxX = b.maxX; grew = true; }
          }
        }
        if (!grew) break;
      }
      brain.fireStuckFrames = (inFireCore || (botTarget.burnTimer || 0) > 0) ? ((brain.fireStuckFrames || 0) + 1) : Math.max(0, (brain.fireStuckFrames || 0) - 1);
      const lSide = evaluateFireEscapeSide(spanMinX - 82, botCenterX, botTop, feetY, arenaW, effectiveId, _fireSideLeftScratch);
      const rSide = evaluateFireEscapeSide(spanMaxX + 82, botCenterX, botTop, feetY, arenaW, effectiveId, _fireSideRightScratch);
      let safeDir = 1, escapeX = spanMaxX + 82, forceJetpack = false;
      if (rSide.open && !lSide.open) { safeDir = 1; escapeX = rSide.exitX; }
      else if (lSide.open && !rSide.open) { safeDir = -1; escapeX = lSide.exitX; }
      else if (lSide.open && rSide.open) {
        if (lSide.cost <= rSide.cost) { safeDir = -1; escapeX = lSide.exitX; }
        else { safeDir = 1; escapeX = rSide.exitX; }
      } else {
        safeDir = botCenterX < arenaW * 0.5 ? 1 : -1;
        escapeX = Math.max(48, Math.min(arenaW - 48, botCenterX + safeDir * 160));
        forceJetpack = true;
      }
      if (brain.fireStuckFrames >= 15) forceJetpack = true;
      brain.fireEvadeHoldTimer = 25; brain.fireEvadeDir = safeDir;
      return setFireHazardState(brain, (spanMinX + spanMaxX) * 0.5, spanY, Math.max(95, (spanMaxX - spanMinX) * 0.5 + 78), safeDir, 2, true, forceJetpack, escapeX);
    }

    brain.fireStuckFrames = 0;
    if (activeSurfaceFires.length === 0) {
      brain.fireEvadeHoldTimer = 0; brain.fireEvadeDir = 0;
    } else if ((brain.fireEvadeHoldTimer || 0) > 0 && brain.fireEvadeDir !== 0) {
      const hDir = brain.fireEvadeDir;
      return setFireHazardState(brain, botCenterX - hDir * 100, feetY, 95, hDir, 1, false, false, Math.max(48, Math.min(arenaW - 48, botCenterX + hDir * 120)));
    }

    for (let i = 0; i < activeFuelGlobs.length; i++) {
      const g = activeFuelGlobs[i];
      if (!g || g.dead || g.life <= 0) continue;
      const rad = (g.radius || 4) + 55;
      if (Math.abs(botCenterX - g.x) <= rad && feetY >= g.y - 48 && feetY <= g.y + 95) {
        let gDir = botCenterX >= g.x ? 1 : -1;
        if (botCenterX < 95 && gDir < 0) gDir = 1;
        else if (botCenterX > arenaW - 95 && gDir > 0) gDir = -1;
        return setFireHazardState(brain, g.x, g.y, rad, gDir, 2, true, false, Math.max(48, Math.min(arenaW - 48, botCenterX + gDir * 140)));
      }
    }
    for (let i = 0; i < activeFlameStreams.length; i++) {
      const s = activeFlameStreams[i];
      if (!s || s.dead || s.life <= 0 || s.shooter === botTarget || isSameTeamValue(botTarget.team, s.team)) continue;
      const rad = (s.radius || 18) + 55;
      if (((botCenterX - s.x) ** 2 + (botCenterY - s.y) ** 2) <= rad * rad) {
        let sDir = botCenterX >= s.x ? 1 : -1;
        if (botCenterX < 95 && sDir < 0) sDir = 1;
        else if (botCenterX > arenaW - 95 && sDir > 0) sDir = -1;
        return setFireHazardState(brain, s.x, s.y, rad, sDir, 2, true, false, Math.max(48, Math.min(arenaW - 48, botCenterX + sDir * 140)));
      }
    }
  }

  // 3. Spadajace bloki Tetris na Arenie 5 (crane + cell.isFalling w gridRows)
  if (!brain.hazardActive && isArena5Id(effectiveId)) {
    const a5 = (typeof window !== 'undefined' && window.arena5State) ? window.arena5State : arena5State;
    if (a5 && a5.gridRows && a5.gridRows.size > 0) {
      for (const rowData of a5.gridRows.values()) {
        if (!rowData) continue;
        for (let c = 0; c < rowData.length; c++) {
          const cell = rowData[c];
          if (!cell || cell.hp <= 0 || !cell.isFalling) continue;
          const cw = cell.w || CELL_SIZE;
          const ch = cell.h || CELL_SIZE;
          const cellBottom = (cell.y || 0) + ch;
          if (botCenterX >= cell.x - 24 && botCenterX <= cell.x + cw + 24 && cellBottom >= botTop - 520 && cellBottom <= botTop + 18) {
            const centerX = cell.x + cw * 0.5;
            const leftFree = cell.x - 70 >= 40;
            const rightFree = cell.x + cw + 70 <= COLS * CELL_SIZE - 40;
            let safeDir = botCenterX >= centerX ? 1 : -1;
            if (safeDir < 0 && !leftFree) safeDir = 1;
            else if (safeDir > 0 && !rightFree) safeDir = -1;
            brain.hazardActive = true;
            brain.hazardType = 'FALLING_BLOCK';
            brain.hazardX = centerX;
            brain.hazardY = cellBottom;
            brain.hazardRadius = cw * 0.5 + 45;
            brain.hazardSafeDir = safeDir;
            brain.hazardUrgency = 2;
            return true;
          }
        }
      }
    }
    const crane = a5?.crane;
    if (crane && (crane.phase === 'WARNING' || crane.phase === 'FALLING') && crane.shape) {
      const dropLeft = crane.dropX - 24;
      const dropRight = crane.dropX + crane.shape.w * CELL_SIZE + 24;
      if (botCenterX >= dropLeft && botCenterX <= dropRight) {
        const leftDist = Math.abs(botCenterX - dropLeft);
        const rightDist = Math.abs(botCenterX - dropRight);
        let safeDir = leftDist <= rightDist ? -1 : 1;
        if (safeDir < 0 && dropLeft < 50) safeDir = 1;
        else if (safeDir > 0 && dropRight > COLS * CELL_SIZE - 50) safeDir = -1;
        brain.hazardActive = true;
        brain.hazardType = 'FALLING_BLOCK';
        brain.hazardX = (dropLeft + dropRight) * 0.5;
        brain.hazardY = crane.currentY || 0;
        brain.hazardRadius = (dropRight - dropLeft) * 0.5 + 24;
        brain.hazardSafeDir = safeDir;
        brain.hazardUrgency = 2;
        return true;
      }
    }
  }

  // 4. Wrogie aktywne wiezyczki Sentry Gun z czystym LOS
  if (Array.isArray(activeSentryGuns) && activeSentryGuns.length > 0) {
    for (let i = 0; i < activeSentryGuns.length; i++) {
      const s = activeSentryGuns[i];
      if (!s || s.state !== 'ACTIVE' || s.hp <= 0) continue;
      if (s.owner === botTarget || isSameTeamValue(botTarget.team, s.team)) continue;
      const pivotX = s.x;
      const pivotY = s.y - 22;
      const dist = Math.sqrt((botCenterX - pivotX) ** 2 + (botCenterY - pivotY) ** 2);
      if (dist > 580) continue;
      const hasLos = hasPolys
        ? !traceArena1Ray(pivotX, pivotY, botCenterX, botCenterY)
        : hasClearLineOfSight(pivotX, pivotY, botCenterX, botCenterY, groundY);
      if (!hasLos) continue;

      brain.sentryThreatActive = true;
      brain.sentryThreatX = pivotX;
      brain.sentryThreatY = pivotY;
      brain.sentryThreatRef = s;

      if (!brain.hazardActive && (hpRatio < 0.72 || dist < 320 || isBotCurrentlyReloading(botTarget) || s.lockedTarget === botTarget)) {
        const cov = findNearbyTacticalCover(botTarget, pivotX, pivotY, effectiveId, groundY, 280);
        brain.hazardActive = true;
        brain.hazardType = 'SENTRY_GUN';
        brain.hazardX = pivotX;
        brain.hazardY = pivotY;
        brain.hazardRadius = Math.max(220, Math.min(460, dist + 90));
        brain.hazardSafeDir = cov.found
          ? (cov.safeX >= botCenterX ? 1 : -1)
          : (botCenterX >= pivotX ? 1 : -1);
        brain.hazardUrgency = (s.lockedTarget === botTarget || hpRatio < 0.45) ? 2 : 1;
        return true;
      }
    }
  }

  return false;
}

/**
 * Skanuje zagrozenia (granaty 2.5s, RPG-7, ogien/Molotow, Sentry Gun, flary #2/#3,
 * VTOL, palace beczki, kwas, suwnice), okazje beczek oraz zrzuty/bronie (ZERO alokacji).
 */
export function scanTacticalEnvironment(botTarget, targetEnemy, arenaId, groundY, diffCfg, brain) {
  if (!botTarget || !brain) return;
  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const botCenterY = botTarget.y + (botTarget.h || 70) * 0.5;
  const feetY = botTarget.y + (botTarget.h || 70);
  const effectiveId = resolveArenaId(arenaId);
  const isA1 = isArena1Id(effectiveId);

  brain.hazardActive = false;
  brain.hazardType = null;
  brain.needsOverheadCover = false;
  brain.hazardUrgency = 0;
  brain.hazardEvadeUp = false;
  brain.sentryThreatActive = false;
  brain.sentryThreatRef = null;

  // 1A. Lecace / tykajace granaty odlamkowe (lont 2.5 s)
  if (Array.isArray(activeProjectiles)) {
    for (let i = 0; i < activeProjectiles.length; i++) {
      const proj = activeProjectiles[i];
      if (!proj || proj.detonated || proj.state === 'GROUNDED' || typeof proj.fuse !== 'number') continue;
      const dist = Math.sqrt((botCenterX - proj.x) ** 2 + (botCenterY - proj.y) ** 2);
      if (dist <= 195) {
        brain.hazardActive = true;
        brain.hazardType = 'GRENADE';
        brain.hazardX = proj.x;
        brain.hazardY = proj.y;
        brain.hazardRadius = 195;
        brain.hazardSafeDir = botCenterX >= proj.x ? 1 : -1;
        brain.hazardUrgency = proj.fuse < 55 ? 2 : 1;
        break;
      }
    }
  }

  // 1A2. Rozszerzone zagrozenia: RPG-7, Molotow, ogien, spadajace bloki A5, wrogi Sentry Gun
  scanExtendedBotHazards(botTarget, targetEnemy, effectiveId, groundY, diffCfg, brain);

  // 1B. Rzucone flary sygnalizacyjne (#2 NALOT oraz #3 DZIALKO VTOL)
  const flaresList = killstreakState?.activeTacticalFlares;
  if (!brain.hazardActive && Array.isArray(flaresList)) {
    for (let i = 0; i < flaresList.length; i++) {
      const flare = flaresList[i];
      if (!flare) continue;
      if (flare.flareType === 'MORTAR_STRIKE') {
        const dx = Math.abs(botCenterX - flare.x);
        const dy = Math.abs(botCenterY - flare.y);
        if (dx < 255 && dy < 320) {
          brain.hazardActive = true;
          brain.hazardType = 'FLARE_NALOT';
          brain.hazardX = flare.x;
          brain.hazardY = flare.y;
          brain.hazardRadius = 255;
          brain.hazardSafeDir = botCenterX >= flare.x ? 1 : -1;
          brain.hazardUrgency = 2;
          break;
        }
      } else if (flare.flareType === 'GUNSHIP_SUPPORT' && flare.state === 'BURNING') {
        if (!isSameTeam(botTarget, flare.owner)) {
          const dist = Math.sqrt((botCenterX - flare.x) ** 2 + (botCenterY - flare.y) ** 2);
          if (dist < 380 && !isBotHoldingOverheadCover(botCenterX, feetY, effectiveId)) {
            brain.hazardActive = true;
            brain.hazardType = 'FLARE_VTOL';
            brain.hazardX = flare.x;
            brain.hazardY = flare.y;
            brain.hazardRadius = 380;
            brain.hazardSafeDir = botCenterX >= flare.x ? 1 : -1;
            brain.needsOverheadCover = true;
            brain.hazardUrgency = 1;
            break;
          }
        }
      }
    }
  }

  // 1C. Aktywny nalot lub strefa ognia #3 DZIALKO VTOL na ARENA_1
  if (!brain.hazardActive && isA1 && arena1AirshipCombatState) {
    const strike = arena1AirshipCombatState.strike;
    if (strike && strike.active) {
      const stripHalf = (VTOL_AIRSTRIKE_CONFIG?.stripHalfWidthPx || 230) + 35;
      if (Math.abs(botCenterX - strike.targetX) < stripHalf && Math.abs(botCenterY - strike.targetY) < 360) {
        brain.hazardActive = true;
        brain.hazardType = 'FLARE_NALOT';
        brain.hazardX = strike.targetX;
        brain.hazardY = strike.targetY;
        brain.hazardRadius = stripHalf;
        brain.hazardSafeDir = botCenterX >= strike.targetX ? 1 : -1;
        brain.hazardUrgency = 2;
      }
    }
    const gun = arena1AirshipCombatState.gunship;
    if (!brain.hazardActive && gun && gun.active && gun.aimPoint && gun.aimPoint.active && !isSameTeam(botTarget, gun.owner)) {
      const dzRadius = (VTOL_GUNSHIP_DANGER_ZONE?.radius || 86) + 100;
      const dist = Math.sqrt((botCenterX - gun.aimPoint.x) ** 2 + (botCenterY - gun.aimPoint.y) ** 2);
      if (dist < dzRadius) {
        brain.hazardActive = true;
        brain.hazardType = 'VTOL_GUNSHIP';
        brain.hazardX = gun.aimPoint.x;
        brain.hazardY = gun.aimPoint.y;
        brain.hazardRadius = dzRadius;
        brain.hazardSafeDir = botCenterX >= gun.aimPoint.x ? 1 : -1;
        brain.needsOverheadCover = true;
        brain.hazardUrgency = 2;
      }
    }
  }

  // 1D. Aktywne salwy mozdzierzowe (#2 NALOT na A2..5)
  const mortarList = killstreakState?.activeMortarStrikes;
  if (!brain.hazardActive && Array.isArray(mortarList)) {
    for (let i = 0; i < mortarList.length; i++) {
      const ms = mortarList[i];
      if (!ms || ms.detonated) continue;
      const mx = typeof ms.targetX === 'number' ? ms.targetX : ms.x;
      const my = typeof ms.targetY === 'number' ? ms.targetY : ms.y;
      if (typeof mx === 'number' && ((botCenterX - mx) ** 2 + (botCenterY - (my || botCenterY)) ** 2) < 46225) {
        brain.hazardActive = true;
        brain.hazardType = 'MORTAR';
        brain.hazardX = mx;
        brain.hazardY = my || botCenterY;
        brain.hazardRadius = 215;
        brain.hazardSafeDir = botCenterX >= mx ? 1 : -1;
        brain.hazardUrgency = 2;
        break;
      }
    }
  }

  // 1E. Palace sie lub uszkodzone beczki wybuchowe + okazja wysadzenia beczki przy wrogu
  brain.barrelOppActive = false;
  brain.barrelOppRef = null;
  const barrels = hazardsState?.barrels;
  if (Array.isArray(barrels) && barrels.length > 0) {
    let bestOppDistToEnemy = 150;
    const enemyX = targetEnemy ? targetEnemy.x + (targetEnemy.w || 24) * 0.5 : 0;
    const enemyY = targetEnemy ? targetEnemy.y + (targetEnemy.h || 70) * 0.5 : 0;

    for (let i = 0; i < barrels.length; i++) {
      const b = barrels[i];
      if (!b || b.isDead) continue;
      const bx = b.x + (b.w || 26) * 0.5;
      const by = b.y + (b.h || 38) * 0.5;
      const rad = (b.typeDef?.radius || 155) + 35;
      const distBot = Math.sqrt((botCenterX - bx) ** 2 + (botCenterY - by) ** 2);

      if (!brain.hazardActive && (b.isExploding || b.fuseTimer > 0 || b.isKicked || b.hp < b.maxHp) && distBot <= rad) {
        brain.hazardActive = true;
        brain.hazardType = 'BARREL_FIRE';
        brain.hazardX = bx;
        brain.hazardY = by;
        brain.hazardRadius = rad;
        brain.hazardSafeDir = botCenterX >= bx ? 1 : -1;
        brain.hazardUrgency = (b.isExploding || b.fuseTimer > 0) ? 2 : 1;
      }

      if (targetEnemy && !targetEnemy.isDead && distBot > 195 && distBot < 920 && !b.isExploding && b.hp > 0) {
        const distEnemy = Math.sqrt((enemyX - bx) ** 2 + (enemyY - by) ** 2);
        if (distEnemy < bestOppDistToEnemy) {
          const ox = botCenterX;
          const oy = botTarget.y + 20;
          const clear = hasActiveClosedPolygons() ? !traceArena1Ray(ox, oy, bx, by) : hasClearLineOfSight(ox, oy, bx, by, groundY);
          if (clear) {
            bestOppDistToEnemy = distEnemy;
            brain.barrelOppActive = true;
            brain.barrelOppX = bx;
            brain.barrelOppY = by;
            brain.barrelOppRef = b;
          }
        }
      }
    }
  }

  // 1F. Fala kwasu na ARENA_2
  if (!brain.hazardActive && isArena2Id(effectiveId) && ACID_SURGE_SYSTEM) {
    if ((ACID_SURGE_SYSTEM.state === 'WARNING' || ACID_SURGE_SYSTEM.state === 'RISING' || ACID_SURGE_SYSTEM.state === 'FLOODED') && botTarget.y > 880) {
      brain.hazardActive = true;
      brain.hazardType = 'ACID';
      brain.hazardX = 2000;
      brain.hazardY = ACID_SURGE_SYSTEM.currentY || (ARENA_2_CONFIG && ARENA_2_CONFIG.hazardZoneY) || 720;
      brain.hazardRadius = 400;
      brain.hazardSafeDir = botCenterX < 2000 ? 1 : -1;
      brain.hazardUrgency = 2;
    }
  }

  // 2. Zrzuty (Care Package) i ulepszenia broni w bezpiecznym zasiegu
  brain.lootActive = false;
  brain.lootType = null;
  brain.lootRef = null;
  const lootRange = diffCfg?.lootSearchRange || 0;
  if (!brain.hazardActive && lootRange > 0) {
    let bestLootDist = lootRange;
    const carePkgList = killstreakState?.activeCarePackages;
    if (Array.isArray(carePkgList)) {
      for (let i = 0; i < carePkgList.length; i++) {
        const c = carePkgList[i];
        if (!c || c.isOpen || !c.isGrounded || c.awaitingVtol) continue;
        const cx = c.x + (c.w || 38) * 0.5;
        const cy = c.y + (c.h || 34) * 0.5;
        if (Math.abs(cy - botCenterY) > 260) continue;
        const d = Math.sqrt((cx - botCenterX) ** 2 + (cy - botCenterY) ** 2);
        if (d < bestLootDist) {
          bestLootDist = d;
          brain.lootActive = true;
          brain.lootType = 'CARE_PACKAGE';
          brain.lootX = cx;
          brain.lootY = cy;
          brain.lootRef = c;
        }
      }
    }

    if (!brain.lootActive && Array.isArray(pickupState?.droppedWeapons)) {
      const curTier = WEAPON_TIER_MAP[botTarget.currentWeapon?.id || 'AK47'] ?? 2;
      const distToEnemy = targetEnemy ? Math.sqrt(((targetEnemy.x + (targetEnemy.w || 24) * 0.5) - botCenterX) ** 2 + ((targetEnemy.y + (targetEnemy.h || 70) * 0.5) - botCenterY) ** 2) : Infinity;
      for (let i = 0; i < pickupState.droppedWeapons.length; i++) {
        const dw = pickupState.droppedWeapons[i];
        if (!dw || !dw.isGrounded || dw.life <= 0) continue;
        if (dw.weaponId === 'RPG7' && distToEnemy < 200) continue;
        const tier = WEAPON_TIER_MAP[dw.weaponId] ?? 1;
        if (tier <= curTier) continue;
        if (Math.abs(dw.y - feetY) > 220) continue;
        const d = Math.sqrt((dw.x - botCenterX) ** 2 + (dw.y - feetY) ** 2);
        if (d < bestLootDist) {
          bestLootDist = d;
          brain.lootActive = true;
          brain.lootType = 'WEAPON';
          brain.lootX = dw.x;
          brain.lootY = dw.y;
          brain.lootRef = dw;
        }
      }
    }
  }
}

function considerCoverCandidate(cand, botCenterX, feetY, enemyX, arenaId, arenaW, groundY, maxDist, out) {
  if (!cand || cand.solid === false || cand.intact === false || cand.blocksMovement === false || cand.oneWay) return;
  if (typeof cand.hp === 'number' && cand.hp <= 0) return;
  const pw = cand.w ?? cand.width ?? 0;
  const ph = cand.h ?? cand.height ?? 0;
  if (pw < 20 || pw > 190 || ph < 26 || ph > 110) return;
  const isTaggedCover = !!(cand.isCover || cand.isCoverWall || cand.type === 'mossy_boulder');
  if (!isTaggedCover && (ph < 32 || ph > 105 || pw > 140)) return;
  const px = cand.x || 0;
  const py = cand.y !== undefined ? cand.y : (groundY - (cand.relY || 0));
  const coverBottom = py + ph;
  if (Math.abs(coverBottom - feetY) > 95) return;
  const cx = px + pw * 0.5;
  const hDist = Math.abs(cx - botCenterX);
  if (hDist > maxDist) return;

  const awayDir = enemyX >= cx ? -1 : 1;
  const safeX = awayDir < 0 ? (px - 22) : (px + pw + 22);
  if (safeX < 80 || safeX > arenaW - 80) return;
  const surf = getWalkableSurfaceBelow(safeX, feetY - 24, arenaId, false);
  if (surf === null || (surf - feetY) > 120) return;
  if (isFireZoneAt(safeX, surf)) return;

  const distToSafe = Math.abs(safeX - botCenterX);
  if (distToSafe < out.dist) {
    out.found = true;
    out.x = cx;
    out.y = py;
    out.safeX = safeX;
    out.safeY = surf;
    out.w = pw;
    out.h = ph;
    out.isLow = (ph <= 78);
    out.dist = distToSafe;
    out.ref = cand;
  }
}

/**
 * Bezalokacyjnie wyszukuje najblizsza bezpieczna oslone (<= maxDist px) od strony wroga.
 */
export function findNearbyTacticalCover(botTarget, enemyX, enemyY, arenaId = '', groundY = 1200, maxDist = 280) {
  const out = _coverResultScratch;
  out.found = false;
  out.dist = Infinity;
  out.ref = null;
  if (!botTarget) return out;

  const effectiveId = resolveArenaId(arenaId);
  const arenaW = getArenaHorizontalWidth(effectiveId);
  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const feetY = botTarget.y + (botTarget.h || 70);

  if (Array.isArray(ARENA_PLATFORMS)) {
    for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
      const p = ARENA_PLATFORMS[i];
      if (!p || p.isClosedPolygon || p.isVine || p.isWall || p.isA5Block) continue;
      if (p.isCover || p.isCoverWall || p.type === 'mossy_boulder') {
        considerCoverCandidate(p, botCenterX, feetY, enemyX, effectiveId, arenaW, groundY, maxDist, out);
      }
    }
  }
  const polyCovers = getActivePolygonCovers();
  if (Array.isArray(polyCovers)) {
    for (let i = 0; i < polyCovers.length; i++) {
      considerCoverCandidate(polyCovers[i], botCenterX, feetY, enemyX, effectiveId, arenaW, groundY, maxDist, out);
    }
  }
  if (Array.isArray(customObstacles)) {
    for (let i = 0; i < customObstacles.length; i++) {
      const o = customObstacles[i];
      if (!o || o.exploded) continue;
      considerCoverCandidate(o, botCenterX, feetY, enemyX, effectiveId, arenaW, groundY, maxDist, out);
    }
  }
  if (isArena5Id(effectiveId)) {
    const a5 = (typeof window !== 'undefined' && window.arena5State) ? window.arena5State : arena5State;
    if (a5 && a5.gridRows && a5.gridRows.size > 0) {
      const botCol = Math.max(0, Math.min(COLS - 1, Math.floor(botCenterX / CELL_SIZE)));
      const minC = Math.max(0, botCol - 3);
      const maxC = Math.min(COLS - 1, botCol + 3);
      for (const [r, rowData] of a5.gridRows.entries()) {
        if (!rowData) continue;
        const aboveRow = a5.gridRows.get(r + 1);
        for (let c = minC; c <= maxC; c++) {
          const cell = rowData[c];
          if (!cell || cell.hp <= 0 || cell.isFalling) continue;
          if (aboveRow && aboveRow[c] && aboveRow[c].hp > 0 && !aboveRow[c].isFalling) continue;
          const cellTop = typeof cell.y === 'number' ? cell.y : (BASE_FLOOR_Y - (r + 1) * CELL_SIZE);
          if (Math.abs((cellTop + CELL_SIZE) - feetY) > 35) continue;
          const cx = (cell.x !== undefined ? cell.x : c * CELL_SIZE) + CELL_SIZE * 0.5;
          if (Math.abs(cx - botCenterX) > maxDist) continue;
          const awayDir = enemyX >= cx ? -1 : 1;
          const safeX = awayDir < 0 ? (cx - CELL_SIZE * 0.5 - 22) : (cx + CELL_SIZE * 0.5 + 22);
          if (safeX < 50 || safeX > arenaW - 50) continue;
          const surf = getWalkableSurfaceBelow(safeX, feetY - 24, effectiveId, false);
          if (surf === null || (surf - feetY) > 100 || isFireZoneAt(safeX, surf)) continue;
          const d = Math.abs(safeX - botCenterX);
          if (d < out.dist) {
            out.found = true;
            out.x = cx;
            out.y = cellTop;
            out.safeX = safeX;
            out.safeY = surf;
            out.w = CELL_SIZE;
            out.h = CELL_SIZE;
            out.isLow = true;
            out.dist = d;
            out.ref = cell;
          }
        }
      }
    }
  }
  return out;
}

/**
 * Zarzadza stanami przetrwania TAKE_COVER (kucanie za oslona przy przeladowaniu / niskim HP)
 * oraz RETREAT (taktyczny odwrot przy krytycznym HP bez oslony) z anti-camp timeoutem.
 */
export function evaluateBotSurvivalTactics(botTarget, targetEnemy, arenaId, groundY, diffCfg, brain) {
  const out = _tacticsOutScratch;
  out.active = false;
  out.mode = 'NONE';
  out.targetX = 0;
  out.targetY = 0;
  out.shouldCrouch = false;
  out.facingDir = botTarget?.facing || 1;
  if (!botTarget || !brain || botTarget.isDead) return out;

  const profile = getTacticsProfile(botTarget);
  const maxHp = botTarget.maxHp || 100;
  const hpRatio = maxHp > 0 ? ((botTarget.hp || 0) / maxHp) : 1;
  const reloading = isBotCurrentlyReloading(botTarget);
  const underFire = (brain.recentDamageTimer || 0) > 0;
  const hasEnemy = !!(targetEnemy && !targetEnemy.isDead);
  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const enemyX = hasEnemy
    ? (targetEnemy.x + (targetEnemy.w || 24) * 0.5)
    : (brain.sentryThreatActive ? brain.sentryThreatX : (brain.memoryTimer > 0 ? brain.lastKnownX : botCenterX + (botTarget.facing || 1) * 200));
  const enemyY = hasEnemy ? targetEnemy.y : (brain.sentryThreatActive ? brain.sentryThreatY : botTarget.y);
  const threatPresent = (hasEnemy && (brain.hasLos || underFire || (brain.memoryTimer || 0) > 0)) || brain.sentryThreatActive || underFire;
  const effectiveId = resolveArenaId(arenaId);
  const arenaW = getArenaHorizontalWidth(effectiveId);

  const finishTactics = (cooldownMult = 1.0) => {
    brain.tacticsMode = 'NONE';
    brain.coverTimer = 0;
    brain.retreatTimer = 0;
    brain.coverCooldown = Math.round(profile.cooldownFrames * cooldownMult);
    out.active = false;
    out.mode = 'NONE';
    return out;
  };

  if (brain.tacticsMode === 'TAKE_COVER') {
    brain.coverTimer++;
    const needCoverStill = (reloading && profile.coverReloadEnabled) || hpRatio < profile.coverHpRatio + 0.08 || underFire;
    if (brain.coverTimer >= profile.maxCoverFrames || !threatPresent || (!needCoverStill && brain.coverTimer > 24)) {
      return finishTactics(1.0);
    }
    const arrived = Math.abs(botCenterX - brain.coverTargetX) <= 38;
    out.active = true;
    out.mode = 'TAKE_COVER';
    out.targetX = brain.coverTargetX;
    out.targetY = brain.coverTargetY;
    out.shouldCrouch = !!(arrived && botTarget.onGround && !botTarget.isJumping);
    out.facingDir = enemyX >= botCenterX ? 1 : -1;
    return out;
  }

  if (brain.tacticsMode === 'RETREAT') {
    brain.retreatTimer++;
    if (brain.retreatTimer >= profile.maxRetreatFrames || !threatPresent || hpRatio >= profile.retreatHpRatio + 0.14) {
      return finishTactics(1.0);
    }
    out.active = true;
    out.mode = 'RETREAT';
    out.targetX = brain.retreatTargetX;
    out.targetY = brain.retreatTargetY;
    out.shouldCrouch = false;
    out.facingDir = brain.retreatTargetX >= botCenterX ? 1 : -1;
    return out;
  }

  if (brain.coverCooldown > 0 || !threatPresent) return out;

  const wantsCoverForReload = !!(reloading && profile.coverReloadEnabled && (brain.hasLos || underFire || brain.sentryThreatActive));
  const wantsCoverForHp = hpRatio < profile.coverHpRatio;
  if (wantsCoverForReload || wantsCoverForHp) {
    const cov = findNearbyTacticalCover(botTarget, enemyX, enemyY, effectiveId, groundY, 280);
    if (cov.found) {
      brain.tacticsMode = 'TAKE_COVER';
      brain.coverTimer = 0;
      brain.coverTargetX = cov.safeX;
      brain.coverTargetY = cov.safeY - (botTarget.h || 70);
      brain.coverFacingDir = enemyX >= cov.safeX ? 1 : -1;
      brain.coverIsLow = cov.isLow;
      const arrived = Math.abs(botCenterX - cov.safeX) <= 38;
      out.active = true;
      out.mode = 'TAKE_COVER';
      out.targetX = brain.coverTargetX;
      out.targetY = brain.coverTargetY;
      out.shouldCrouch = !!(arrived && botTarget.onGround && !botTarget.isJumping);
      out.facingDir = enemyX >= botCenterX ? 1 : -1;
      return out;
    }
  }

  if (hpRatio < profile.retreatHpRatio && (hasEnemy || brain.sentryThreatActive || underFire)) {
    let retreatDir = enemyX >= botCenterX ? -1 : 1;
    if (botCenterX < 240 && retreatDir < 0) retreatDir = 1;
    else if (botCenterX > arenaW - 240 && retreatDir > 0) retreatDir = -1;
    if (evaluateLookAheadEdge(botTarget, retreatDir, effectiveId, null) === 'ABYSS_CLIFF') {
      retreatDir = -retreatDir;
      if (evaluateLookAheadEdge(botTarget, retreatDir, effectiveId, null) === 'ABYSS_CLIFF') {
        return out;
      }
    }
    const rtx = Math.max(180, Math.min(arenaW - 180, botCenterX + retreatDir * 280));
    if (!isFireZoneAt(rtx, botTarget.y + (botTarget.h || 70))) {
      brain.tacticsMode = 'RETREAT';
      brain.retreatTimer = 0;
      brain.retreatTargetX = rtx;
      brain.retreatTargetY = botTarget.y;
      out.active = true;
      out.mode = 'RETREAT';
      out.targetX = rtx;
      out.targetY = botTarget.y;
      out.shouldCrouch = false;
      out.facingDir = retreatDir;
      return out;
    }
  }

  return out;
}

/**
 * Anty-oscylacyjna obsluga prawdziwego urwiska ABYSS_CLIFF:
 * po >= 2 odbiciach w tym samym kierunku w oknie ~95 klatek wymusza zdecydowany GAP_CROSS
 * (jesli paliwo >= 32% i istnieje zasieg) albo plynny odwrot/commit na 52 klatki zamiast ping-pongu co 14 kl.
 */
export function handleBotAbyssCliffEdge(botTarget, bKeys, moveDir, targetX, targetY, ctx, helpers) {
  const {
    brain,
    currentArenaId,
    botCenterX,
    curFuel,
    jetMax,
    isEnforcer,
    isLocalDropDown,
    hasCrossIntent,
    spawnGrass
  } = ctx;
  const {
    findGapCrossIslandTarget,
    triggerEnforcerBlastJump,
    applyFacingHysteresis
  } = helpers;

  const out = _edgeOutScratch;
  out.escalatedGapCross = false;
  out.targetX = targetX;
  out.targetY = targetY;
  if (!brain || !moveDir) return out;

  if (brain.edgeBounceWindowTimer > 0 && brain.edgeBounceDir === moveDir) {
    brain.edgeBounceCount++;
  } else {
    brain.edgeBounceCount = 1;
    brain.edgeBounceDir = moveDir;
  }
  brain.edgeBounceWindowTimer = 95;

  const isRepeatedBounce = brain.edgeBounceCount >= 2;
  const minFuelRatio = isRepeatedBounce ? 0.32 : 0.42;
  const hasCrossFuel = (curFuel >= jetMax * minFuelRatio) || (isEnforcer && (botTarget.enforcerBlastCooldown || 0) <= 0);
  const canCross = !isLocalDropDown && hasCrossIntent && hasCrossFuel && findGapCrossIslandTarget(botTarget, moveDir, currentArenaId, brain);

  if (canCross) {
    const crossDist = Math.abs((brain.gapCrossTargetX || botCenterX) - botCenterX);
    brain.gapCrossTimer = Math.min(75, Math.max(48, Math.round(crossDist / 6.5)));
    brain.gapCrossDir = moveDir;
    brain.verticalFlankMode = 'GAP_CROSS';
    brain.edgeBrakeTimer = 0;
    brain.edgeCommitTimer = 0;
    brain.edgeCommitDir = 0;
    brain.edgeBounceCount = 0;
    brain.edgeBounceDir = 0;
    brain.edgeBounceWindowTimer = 0;
    out.escalatedGapCross = true;
    out.targetX = brain.gapCrossTargetX;
    out.targetY = brain.gapCrossTargetY - 56;
    if (isEnforcer && (botTarget.enforcerBlastCooldown || 0) <= 0) {
      triggerEnforcerBlastJump(botTarget, moveDir * 0.95, spawnGrass);
      botTarget.enforcerBlastCooldown = 85;
    } else if (bKeys) {
      bKeys.up = true;
    }
    return out;
  }

  const flipDir = -moveDir;
  if (isRepeatedBounce) {
    brain.edgeBrakeTimer = 0;
    brain.edgeCommitDir = flipDir;
    brain.edgeCommitTimer = 52;
    brain.edgeBounceCount = 0;
    brain.edgeBounceDir = 0;
    brain.edgeBounceWindowTimer = 0;
    if (bKeys) {
      bKeys.left = flipDir < 0;
      bKeys.right = flipDir > 0;
    }
  } else {
    brain.edgeBrakeTimer = 14;
    if (bKeys) {
      bKeys.left = false;
      bKeys.right = false;
    }
  }

  if (brain.verticalFlankMode === 'DROP_DOWN' || brain.verticalFlankMode === 'CLIMB_AROUND' || brain.state === 'FLANK') {
    brain.verticalFlankDir = flipDir;
    brain.verticalFlankLockTimer = 60;
    brain.flankDir = flipDir;
  }
  if (brain.overheadBlocked || brain.underhangLockTimer > 0 || brain.underhangEscapeDir === moveDir) {
    brain.underhangEscapeDir = flipDir;
    brain.underhangLockTimer = 60;
  }
  applyFacingHysteresis(botTarget, flipDir, brain, false);
  return out;
}

/**
 * Swiadome pokonywanie schodkow blokow Tetris Areny 5 z arena5State.gridRows
 * zamiast slepej petli podskakiwania co 22 klatki.
 */
export function updateArena5BotStepJump(botTarget, bKeys, brain) {
  if (!botTarget || !bKeys) return false;
  const a5 = (typeof window !== 'undefined' && window.arena5State) ? window.arena5State : arena5State;
  if (!a5) return false;

  if (typeof a5.recyclerY === 'number' && a5.recyclerY < BASE_FLOOR_Y && botTarget.y > a5.recyclerY - 120) {
    bKeys.up = true;
    return true;
  }
  if (botTarget._jumpAttemptCooldown > 0) botTarget._jumpAttemptCooldown--;
  if (!botTarget.onGround || botTarget.isJumping || (brain && brain.overheadBlocked)) return false;

  const moveDir = bKeys.right ? 1 : (bKeys.left ? -1 : 0);
  if (moveDir === 0) return false;

  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const feetY = botTarget.y + (botTarget.h || 70);

  if (a5.gridRows && a5.gridRows.size > 0) {
    const col = Math.max(0, Math.min(COLS - 1, Math.floor(botCenterX / CELL_SIZE)));
    const nextCol = col + moveDir;
    if (nextCol >= 0 && nextCol < COLS) {
      const distToEdge = moveDir > 0
        ? ((col + 1) * CELL_SIZE - botCenterX)
        : (botCenterX - col * CELL_SIZE);
      if (distToEdge <= 56) {
        for (const [r, rowData] of a5.gridRows.entries()) {
          if (!rowData) continue;
          const cell = rowData[nextCol];
          if (!cell || cell.hp <= 0 || cell.isFalling) continue;
          const aboveRow = a5.gridRows.get(r + 1);
          if (aboveRow && aboveRow[nextCol] && aboveRow[nextCol].hp > 0 && !aboveRow[nextCol].isFalling) continue;
          const cellTop = typeof cell.y === 'number' ? cell.y : (BASE_FLOOR_Y - (r + 1) * CELL_SIZE);
          const stepH = feetY - cellTop;
          if (stepH >= 20 && stepH <= 125 && (!botTarget._jumpAttemptCooldown || botTarget._jumpAttemptCooldown <= 0)) {
            bKeys.up = true;
            botTarget._jumpAttemptCooldown = 14;
            return true;
          }
        }
      }
    }
  }

  // Awaryjny fallback tylko przy dlugim zatrzymaniu bez postepu (nie co 22 klatki w slepo)
  if (brain && brain.stuckWindowFrames >= 20 && Math.abs(botTarget.vx || 0) < 0.25 && (!botTarget._jumpAttemptCooldown || botTarget._jumpAttemptCooldown <= 0)) {
    bKeys.up = true;
    botTarget._jumpAttemptCooldown = 36;
    return true;
  }
  return false;
}

/**
 * Obsluguje krawedz ABYSS_CLIFF podczas ucieczki z ognia lub wyjscia przez waski komin przy granicy swiata.
 */
export function handleBotEdgeDuringClimbOrFire(botTarget, bKeys, moveDir, currentArenaId, brain) {
  if (!botTarget || !brain) return false;
  if (brain.state === 'EVADE_HAZARD' && brain.hazardType === 'FIRE') {
    brain.fireForceJetpack = true;
    if (bKeys) bKeys.up = true;
    brain.edgeCliffAhead = false;
    return true;
  }
  const activeShaftDir = brain.climbDir || brain.targetAboveExitDir;
  if ((brain.climbPhase === 'EXIT_SHADOW' || brain.targetAboveBlocked) && brain.climbShaftExitActive && moveDir === activeShaftDir) {
    const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
    const feetY = botTarget.y + (botTarget.h || 70);
    const exitX = brain.climbPhase === 'EXIT_SHADOW' ? brain.climbExitX : (brain.targetAboveExitX || botCenterX);
    const shortStepX = botCenterX + moveDir * 16;
    const notReached = moveDir < 0 ? (botCenterX > exitX + 18) : (botCenterX < exitX - 18);
    if (notReached && getWalkableSurfaceBelow(shortStepX, feetY - 12, currentArenaId) !== null) {
      brain.edgeCliffAhead = false;
      return true;
    }
    brain.climbPhase = 'ASCEND_CLEAR';
    brain.climbDir = activeShaftDir;
    brain.climbExitX = exitX;
    if (brain.targetAboveClearY) brain.climbClearY = brain.targetAboveClearY;
    else if (!brain.climbClearY) brain.climbClearY = botTarget.y - 220;
    brain.climbPhaseTimer = 115;
    brain.borderBounceTimer = 0;
    brain.edgeBrakeTimer = 0;
    brain.edgeCommitTimer = 0;
    if (bKeys) bKeys.up = true;
    brain.edgeCliffAhead = false;
    return true;
  }
  return false;
}

/**
 * Bezalokacyjnie wypelnia kontekst zywych zagrozen i przeszkod dla botNavRunner.js
 * bez dodawania nowych importow cyklicznych w js/bot.js.
 */
export function fillNavLiveHazardContext(outCtx) {
  if (!outCtx) return outCtx;
  outCtx.activeSurfaceFires = activeSurfaceFires;
  outCtx.activeFuelGlobs = activeFuelGlobs;
  outCtx.activeFlameStreams = activeFlameStreams;
  outCtx.activeProjectiles = activeProjectiles;
  outCtx.solidRects = customObstacles;
  outCtx.barrels = hazardsState ? hazardsState.barrels : null;
  return outCtx;
}
