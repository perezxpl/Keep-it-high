// =========================================================================
// PLAYER/DEATH.JS - DYNAMICZNY SILNIK FIZYKI ŚMIERCI I RAGDOLLA (VERLET)
// Odpowiada za punktowy impuls zgonu, bezwładność kończyn i układanie ciała.
// =========================================================================

import { CONFIG, ARENA_LEFT, ARENA_RIGHT, START_X } from '../config.js';
import { GROUND_Y, triggerScreenShake, spawnBloodDecal, spawnBloodFountain, spawnBloodDrip, spawnBloodSpurt, isGroundAt } from '../world.js';
import { ARENA_PLATFORMS, customObstacles, getPlatformSurfaceY, getPlatformBounds, getActiveArena } from '../obstacles.js';
import { resolveCircleVsClosedPolygon } from '../obstacles/polygonCollision.js';
import { getArmAnglesForTarget } from './ik.js';
import { WEAPONS } from '../weapons.js';
import { extinguishCombatant } from '../weapons/flamethrower.js';
import { evaluateSpawnSafety, findDynamicSafeSpawns } from './spawnSafety.js';
import { ACID_SURGE_SYSTEM } from '../arenas/arena2/state.js';
import { getRiverbankGroundY, getSafeArena3Spawn, getSafeSurfaceBelow } from '../arenas/arena3/state.js';
import { deathmatchState } from '../deathmatch/state.js';
import { ctfState } from '../ctf/state.js';
import { clearPlayerThrownTomahawks } from '../projectiles.js';
import { spawnDroppedWeapon } from '../pickup/index.js';
import {
  restorePlayerArmoryLoadout,
  applyPendingMatchLoadoutOnRespawn,
  isThrowableWeapon,
  isEntityUsingThrowable
} from '../loadout/index.js';
import { setPlayerClass } from './state.js';
import { resetCharacterPoseToStanding } from './spawnGrounder.js';
import { onCharacterRespawnCorpse } from '../zombie/index.js';
import { clearJuggernautMode } from './juggernaut.js';

const _ragPolyHit = { hit: false, nx: 0, ny: 0, pen: 0, hitX: 0, hitY: 0, edgeIndex: -1, walkable: false };
const _ragNodes = [null, null, null, null, null, null];
const _ragVel = { vx: 0, vy: 0 };
const _ragPreX = [0, 0, 0, 0, 0, 0];
const _ragPreY = [0, 0, 0, 0, 0, 0];
const _ragStepState = { hitWalkable: false, hitFxDone: false };

const _RAG_BROAD_MARGIN = 64;
const _ragBroadBounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
const _ragBroadRects = new Array(64);
let _ragBroadRectCount = 0;
const _ragBroadPolys = new Array(64);
let _ragBroadPolyCount = 0;
const _ragBroadFloor = new Array(64);
let _ragBroadFloorCount = 0;
const _ragBroadFloorObs = new Array(32);
let _ragBroadFloorObsCount = 0;

export const ragdollPerf = { enabled: false, accMs: 0 };

const _ragBroadStats = {
  enabled: false,
  broadBuilds: 0,
  solidCalls: 0,
  floorCalls: 0,
  rectChecks: 0,
  polyChecks: 0,
  floorChecks: 0
};

export function _setRagdollBroadphaseStatsEnabled(flag) {
  _ragBroadStats.enabled = !!flag;
}

export function _resetRagdollBroadphaseStats() {
  _ragBroadStats.broadBuilds = 0;
  _ragBroadStats.solidCalls = 0;
  _ragBroadStats.floorCalls = 0;
  _ragBroadStats.rectChecks = 0;
  _ragBroadStats.polyChecks = 0;
  _ragBroadStats.floorChecks = 0;
}

export function _getRagdollBroadphaseStats() {
  return {
    broadBuilds: _ragBroadStats.broadBuilds,
    solidCalls: _ragBroadStats.solidCalls,
    floorCalls: _ragBroadStats.floorCalls,
    rectChecks: _ragBroadStats.rectChecks,
    polyChecks: _ragBroadStats.polyChecks,
    floorChecks: _ragBroadStats.floorChecks,
    lastRectCount: _ragBroadRectCount,
    lastPolyCount: _ragBroadPolyCount,
    lastFloorCount: _ragBroadFloorCount
  };
}

function isArena3ExcludedPlat(plat) {
  const id = plat.id;
  return id === 'ground_left' || id === 'ground_right' || id === 'riverbank_left_oval' || id === 'riverbank_right_oval' || id === 'world_boundary_left' || id === 'world_boundary_right';
}

function buildRagdollBroadphase(minX, maxX, minY, maxY, groundY, isA3) {
  _ragBroadBounds.minX = minX;
  _ragBroadBounds.maxX = maxX;
  _ragBroadBounds.minY = minY;
  _ragBroadBounds.maxY = maxY;
  _ragBroadRectCount = 0;
  _ragBroadPolyCount = 0;
  _ragBroadFloorCount = 0;
  _ragBroadFloorObsCount = 0;
  if (_ragBroadStats.enabled) _ragBroadStats.broadBuilds++;

  if (Array.isArray(ARENA_PLATFORMS)) {
    for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
      const plat = ARENA_PLATFORMS[i];
      if (!plat || plat.solid === false || plat.intact === false || plat.destroyed) continue;
      const isA3Excl = isA3 && isArena3ExcludedPlat(plat);
      const isPoly = !!(plat.isClosedPolygon && Array.isArray(plat.polygon) && plat.polygon.length >= 3);

      if (isPoly) {
        const pb = plat._polyBounds;
        if (!pb || (pb.maxX >= minX && pb.minX <= maxX && pb.maxY >= minY && pb.minY <= maxY)) {
          _ragBroadPolys[_ragBroadPolyCount++] = plat;
        }
        continue;
      }

      if (isA3Excl) continue;

      const hasSurfPts = Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2;
      const isAngled = Math.abs(plat.angle || 0) > 0.01;
      const bw = plat.w !== undefined ? plat.w : (plat.width || 0);
      const bh = plat.h !== undefined ? plat.h : (plat.height !== undefined ? plat.height : (plat.thickness || 20));
      const bx = plat.x !== undefined ? plat.x : 0;
      const by = plat.y !== undefined ? plat.y : (groundY - (plat.relY || 0));

      if (!hasSurfPts && !isAngled && bw > 0 && bh > 0 && isSolidFourSidedRect(plat, false)) {
        if (bx + bw >= minX && bx <= maxX && by + bh >= minY && by <= maxY) {
          _ragBroadRects[_ragBroadRectCount++] = plat;
        }
      }

      if (!plat.isWall && plat.isPlatform !== false) {
        if (isAngled || hasSurfPts) {
          const bnds = (typeof getPlatformBounds === 'function') ? getPlatformBounds(plat) : null;
          if (!bnds || (bnds.maxX + 6 >= minX && bnds.minX - 6 <= maxX && bnds.maxY + 16 >= minY && bnds.minY <= maxY)) {
            _ragBroadFloor[_ragBroadFloorCount++] = plat;
          }
        } else if (bx + bw + 6 >= minX && bx - 6 <= maxX && by + bh + 16 >= minY && by <= maxY) {
          _ragBroadFloor[_ragBroadFloorCount++] = plat;
        }
      }
    }
  }

  if (Array.isArray(customObstacles)) {
    for (let i = 0; i < customObstacles.length; i++) {
      const obs = customObstacles[i];
      if (!obs) continue;
      const bx = obs.x !== undefined ? obs.x : 0;
      const bw = obs.w !== undefined ? obs.w : (obs.width || 0);
      const by = obs.y !== undefined ? obs.y : (groundY - (obs.relY || 0));
      const bh = obs.h !== undefined ? obs.h : (obs.height !== undefined ? obs.height : (obs.thickness || 20));
      if (bw > 0 && bh > 0 && isSolidFourSidedRect(obs, isA3)) {
        if (bx + bw >= minX && bx <= maxX && by + bh >= minY && by <= maxY) {
          _ragBroadRects[_ragBroadRectCount++] = obs;
        }
      }
      if (bx + bw + 6 >= minX && bx - 6 <= maxX && by + 16 >= minY && by <= maxY) {
        _ragBroadFloorObs[_ragBroadFloorObsCount++] = obs;
      }
    }
  }
}

function ensureRagdollBroadphaseCovers(n, prevX, prevY, groundY, isA3) {
  const pad = n.r + 12;
  const loX = (n.x < prevX ? n.x : prevX) - pad;
  const hiX = (n.x > prevX ? n.x : prevX) + pad;
  const loY = (n.y < prevY ? n.y : prevY) - pad;
  const hiY = (n.y > prevY ? n.y : prevY) + pad;
  if (loX < _ragBroadBounds.minX || hiX > _ragBroadBounds.maxX || loY < _ragBroadBounds.minY || hiY > _ragBroadBounds.maxY) {
    const eMinX = (loX < _ragBroadBounds.minX ? loX : _ragBroadBounds.minX) - _RAG_BROAD_MARGIN;
    const eMaxX = (hiX > _ragBroadBounds.maxX ? hiX : _ragBroadBounds.maxX) + _RAG_BROAD_MARGIN;
    const eMinY = (loY < _ragBroadBounds.minY ? loY : _ragBroadBounds.minY) - _RAG_BROAD_MARGIN;
    const eMaxY = (hiY > _ragBroadBounds.maxY ? hiY : _ragBroadBounds.maxY) + _RAG_BROAD_MARGIN;
    buildRagdollBroadphase(eMinX, eMaxX, eMinY, eMaxY, groundY, isA3);
  }
}

function isSolidFourSidedRect(plat, isA3) {
  if (!plat || plat.solid === false || plat.intact === false || plat.destroyed) return false;
  if (plat.blocksMovement === false || plat.isHull || plat.isVine || plat.holeCx !== undefined || plat.type === 'goal') return false;
  if (plat.isClosedPolygon || (Array.isArray(plat.polygon) && plat.polygon.length >= 3)) return false;
  if (Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2) return false;
  if (Math.abs(plat.angle || 0) > 0.01) return false;
  if (isA3 && isArena3ExcludedPlat(plat)) return false;
  if (plat.oneWay === true || plat.isDropThrough === true || plat.dropThrough === true || plat.allowDropThrough === true) return false;
  if (plat.type === 'catwalk' || plat.type === 'cyber_catwalk' || plat.type === 'floating_hex') return false;
  return true;
}

function applyRagdollVelocityResponse(n, nx, ny, hitX, hitY, isWalkable, groundY, rag) {
  const vx = _ragVel.vx;
  const vy = _ragVel.vy;
  const vn = vx * nx + vy * ny;
  if (vn >= 0) return;

  const absVn = -vn;
  let outVn = 0;
  if (absVn > 1.2) {
    outVn = absVn * 0.15;
    if (isWalkable && outVn > 1.2) outVn = 1.2;
  }
  const friction = isWalkable ? 0.68 : 0.85;
  const tx = -ny;
  const ty = nx;
  const vt = (vx * tx + vy * ty) * friction;
  _ragVel.vx = tx * vt + nx * outVn;
  _ragVel.vy = ty * vt + ny * outVn;

  if (!_ragStepState.hitFxDone && absVn > 1.4 && rag && (n === rag.chest || n === rag.pelvis)) {
    _ragStepState.hitFxDone = true;
    triggerScreenShake(1.5);
    if (isWalkable && hitY < groundY + 500) {
      spawnBloodDecal(hitX, hitY, 1.4, vx);
    }
    spawnBloodSpurt(hitX, hitY, (Math.random() - 0.5) * 4, -2.0, 7, 0.9);
  }
}

function resolveRagdollNodeVsRectList(n, prevX, prevY, list, count, applyImpulse, groundY, rag) {
  let anyHit = false;
  const r = n.r;
  const dx = n.x - prevX;
  const dy = n.y - prevY;
  const moveMinX = prevX < n.x ? prevX : n.x;
  const moveMaxX = prevX > n.x ? prevX : n.x;
  const moveMinY = prevY < n.y ? prevY : n.y;
  const moveMaxY = prevY > n.y ? prevY : n.y;
  if (_ragBroadStats.enabled) _ragBroadStats.rectChecks += count;

  for (let i = 0; i < count; i++) {
    const plat = list[i];
    const bx = plat.x !== undefined ? plat.x : 0;
    const bw = plat.w !== undefined ? plat.w : (plat.width || 0);
    const by = plat.y !== undefined ? plat.y : (groundY - (plat.relY || 0));
    const bh = plat.h !== undefined ? plat.h : (plat.height !== undefined ? plat.height : (plat.thickness || 20));
    if (bw <= 0 || bh <= 0) continue;

    const minX = bx - r;
    const maxX = bx + bw + r;
    const minY = by - r;
    const maxY = by + bh + r;

    const curIn = n.x > minX && n.x < maxX && n.y > minY && n.y < maxY;
    if (!curIn && (moveMaxX < minX || moveMinX > maxX || moveMaxY < minY || moveMinY > maxY)) continue;

    const prevIn = prevX > minX && prevX < maxX && prevY > minY && prevY < maxY;
    let nx = 0;
    let ny = 0;
    let hitX = n.x;
    let hitY = n.y;
    let resolved = false;

    // 1. Swept slab entry od strony pozycji poczatkowej podkroku (prevX, prevY)
    if (!prevIn && (dx !== 0 || dy !== 0)) {
      let tMin = -Infinity;
      let tMax = Infinity;
      let entryNx = 0;
      let entryNy = 0;
      let miss = false;

      if (Math.abs(dx) <= 1e-8) {
        if (prevX <= minX || prevX >= maxX) miss = true;
      } else {
        const invX = 1 / dx;
        let t1 = (minX - prevX) * invX;
        let t2 = (maxX - prevX) * invX;
        let sx = -1;
        if (t1 > t2) {
          const tmp = t1; t1 = t2; t2 = tmp;
          sx = 1;
        }
        if (t1 > tMin) {
          tMin = t1;
          entryNx = sx;
          entryNy = 0;
        }
        if (t2 < tMax) tMax = t2;
        if (tMin > tMax) miss = true;
      }

      if (!miss) {
        if (Math.abs(dy) <= 1e-8) {
          if (prevY <= minY || prevY >= maxY) miss = true;
        } else {
          const invY = 1 / dy;
          let t1 = (minY - prevY) * invY;
          let t2 = (maxY - prevY) * invY;
          let sy = -1;
          if (t1 > t2) {
            const tmp = t1; t1 = t2; t2 = tmp;
            sy = 1;
          }
          if (t1 > tMin) {
            tMin = t1;
            entryNx = 0;
            entryNy = sy;
          }
          if (t2 < tMax) tMax = t2;
          if (tMin > tMax) miss = true;
        }
      }

      if (!miss && tMin >= 0 && tMin <= 1 && (entryNx !== 0 || entryNy !== 0)) {
        const oldNodeX = n.x;
        const oldNodeY = n.y;
        nx = entryNx;
        ny = entryNy;
        if (nx < 0) {
          n.x = minX;
          hitX = bx;
          hitY = prevY + dy * tMin;
        } else if (nx > 0) {
          n.x = maxX;
          hitX = bx + bw;
          hitY = prevY + dy * tMin;
        } else if (ny < 0) {
          n.y = minY;
          hitX = prevX + dx * tMin;
          hitY = by;
        } else {
          n.y = maxY;
          hitX = prevX + dx * tMin;
          hitY = by + bh;
        }
        if (!applyImpulse) {
          n.oldX += (n.x - oldNodeX);
          n.oldY += (n.y - oldNodeY);
        }
        resolved = true;
      }
    }

    // 2. Pozycyjne wypchniecie po najblizszej sciance (gdy wezel zaczal juz wewnatrz)
    if (!resolved && curIn) {
      const dLeft = n.x - minX;
      const dRight = maxX - n.x;
      const dTop = n.y - minY;
      const dBot = maxY - n.y;
      let minPen = dLeft;
      nx = -1; ny = 0;
      if (dRight < minPen) { minPen = dRight; nx = 1; ny = 0; }
      if (dTop < minPen) { minPen = dTop; nx = 0; ny = -1; }
      if (dBot < minPen) { minPen = dBot; nx = 0; ny = 1; }

      const pushX = nx * minPen;
      const pushY = ny * minPen;
      n.x += pushX;
      n.y += pushY;
      hitX = nx < 0 ? bx : (nx > 0 ? bx + bw : n.x);
      hitY = ny < 0 ? by : (ny > 0 ? by + bh : n.y);
      if (!applyImpulse) {
        n.oldX += pushX;
        n.oldY += pushY;
      }
      resolved = true;
    }

    if (resolved) {
      anyHit = true;
      const isWalkable = ny < -0.62;
      if (isWalkable) _ragStepState.hitWalkable = true;
      if (applyImpulse) {
        applyRagdollVelocityResponse(n, nx, ny, hitX, hitY, isWalkable, groundY, rag);
      }
    }
  }
  return anyHit;
}

function resolveRagdollNodePolygons(n, prevX, prevY, applyImpulse, groundY, rag = null) {
  const count = _ragBroadPolyCount;
  if (count === 0) return false;
  if (_ragBroadStats.enabled) _ragBroadStats.polyChecks += count;
  let anyHit = false;
  for (let i = 0; i < count; i++) {
    const plat = _ragBroadPolys[i];
    const hit = resolveCircleVsClosedPolygon(n.x, n.y, n.r, plat.polygon, plat._polyBounds || null, _ragPolyHit, prevX, prevY);
    if (!hit) continue;
    anyHit = true;
    const pushX = hit.nx * hit.pen;
    const pushY = hit.ny * hit.pen;
    n.x += pushX;
    n.y += pushY;
    if (hit.walkable) _ragStepState.hitWalkable = true;

    if (applyImpulse) {
      applyRagdollVelocityResponse(n, hit.nx, hit.ny, hit.hitX, hit.hitY, hit.walkable, groundY, rag);
    } else {
      n.oldX += pushX;
      n.oldY += pushY;
    }
  }
  return anyHit;
}

function resolveRagdollNodeSolidCollisions(n, prevX, prevY, applyImpulse, groundY, isA3, rag) {
  ensureRagdollBroadphaseCovers(n, prevX, prevY, groundY, isA3);
  if (_ragBroadStats.enabled) _ragBroadStats.solidCalls++;
  for (let pass = 0; pass < 2; pass++) {
    const pX = pass === 0 ? prevX : n.x;
    const pY = pass === 0 ? prevY : n.y;
    const hitRect = _ragBroadRectCount > 0
      ? resolveRagdollNodeVsRectList(n, pX, pY, _ragBroadRects, _ragBroadRectCount, applyImpulse, groundY, rag)
      : false;
    const hitPoly = resolveRagdollNodePolygons(n, pX, pY, applyImpulse, groundY, rag);
    if (!hitRect && !hitPoly) break;
    ensureRagdollBroadphaseCovers(n, pX, pY, groundY, isA3);
  }
}

/**
 * Zwraca wysokość najbliższej platformy lub ziemi pod danym punktem (x, y)
 */
function getSurfaceUnderPoint(x, y, groundY, isA1, isA2, isA3, arenaAbyssFloor) {
  let baseGroundY = groundY;
  if (isA3 && typeof getRiverbankGroundY === 'function') {
    baseGroundY = getRiverbankGroundY(x);
  }
  const hasGround = (typeof isGroundAt === 'function') ? isGroundAt(x) : true;
  let floor = isA1
    ? arenaAbyssFloor
    : ((isA2 || (!hasGround && !isA3)) ? arenaAbyssFloor : baseGroundY);

  const floorCount = _ragBroadFloorCount;
  const obsCount = _ragBroadFloorObsCount;
  if (_ragBroadStats.enabled) {
    _ragBroadStats.floorCalls++;
    _ragBroadStats.floorChecks += floorCount + obsCount;
  }

  for (let i = 0; i < floorCount; i++) {
    const plat = _ragBroadFloor[i];
    const isAngled = Math.abs(plat.angle || 0) > 0.01;
    const hasSurfPts = Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2;
    let minX, maxX;
    if (isAngled || hasSurfPts) {
      const bnds = (typeof getPlatformBounds === 'function') ? getPlatformBounds(plat) : null;
      minX = bnds ? bnds.minX : plat.x;
      maxX = bnds ? bnds.maxX : (plat.x + plat.w);
    } else {
      minX = plat.x !== undefined ? plat.x : 0;
      maxX = minX + (plat.w !== undefined ? plat.w : (plat.width || 0));
    }
    if (x >= minX - 6 && x <= maxX + 6) {
      const topY = (hasSurfPts && typeof getPlatformSurfaceY === 'function')
        ? getPlatformSurfaceY(plat, x, groundY)
        : ((plat.y !== undefined) ? (typeof getPlatformSurfaceY === 'function' ? getPlatformSurfaceY(plat, x, groundY) : plat.y) : (groundY - (plat.relY || 0)));
      if (typeof topY === 'number' && !Number.isNaN(topY) && y <= topY + 16 && topY < floor) {
        floor = topY;
      }
    }
  }
  for (let i = 0; i < obsCount; i++) {
    const obs = _ragBroadFloorObs[i];
    const topY = obs.y !== undefined ? obs.y : (groundY - obs.relY);
    if (x >= obs.x - 6 && x <= obs.x + obs.w + 6) {
      if (typeof topY === 'number' && !Number.isNaN(topY) && y <= topY + 16 && topY < floor) {
        floor = topY;
      }
    }
  }
  return floor;
}

/**
 * Sztywny więz odległości (odcinek kręgosłupa miednica-klatka)
 */
function solveDistanceConstraint(p1, p2, targetDist) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dist = Math.hypot(dx, dy) || 0.001;
  const diff = (dist - targetDist) / dist;
  const offsetX = dx * diff * 0.5;
  const offsetY = dy * diff * 0.5;
  p1.x += offsetX;
  p1.y += offsetY;
  p2.x -= offsetX;
  p2.y -= offsetY;
}

/**
 * Więz maksymalnej odległości (zapobiega rozciąganiu rąk i nóg)
 */
function solveMaxDistanceConstraint(p1, p2, maxDist) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dist = Math.hypot(dx, dy) || 0.001;
  if (dist > maxDist) {
    const diff = (dist - maxDist) / dist;
    p1.x += dx * diff * 0.5;
    p1.y += dy * diff * 0.5;
    p2.x -= dx * diff * 0.5;
    p2.y -= dy * diff * 0.5;
  }
}

/**
 * Inicjalizacja bezwładnego szkieletu w DOKŁADNYM układzie z ostatniej klatki życia
 */
export function initPlayerRagdoll(p, groundY) {
  const hipX = p.x + p.w / 2;
  const hipY = p.y + p.h - 40 + (p.pelvisY || 0);
  const facing = p.facing || 1;

  const torsoAngle = p.pose?.torsoTilt || p.torsoTilt || 0;
  const chestX = hipX + 22 * Math.sin(torsoAngle);
  const chestY = hipY - 22 * Math.cos(torsoAngle);

  // Rzeczywiste współrzędne kończyn z ostatniej klatki animacji (tylko gdy poza jest zainicjalizowana)
  const hasValidPose = !!(
    p.pose &&
    p.pose.initialized &&
    typeof p.pose.footFrontX === 'number' &&
    typeof p.pose.footFrontY === 'number' &&
    Math.hypot(p.pose.footFrontX - hipX, p.pose.footFrontY - hipY) < 120
  );
  const fFX = hasValidPose ? p.pose.footFrontX : (hipX + 10 * facing);
  const fFY = hasValidPose ? p.pose.footFrontY : (hipY + 44);
  const fBX = (hasValidPose && typeof p.pose.footBackX === 'number') ? p.pose.footBackX : (hipX - 10 * facing);
  const fBY = (hasValidPose && typeof p.pose.footBackY === 'number') ? p.pose.footBackY : (hipY + 44);

  // Pozycje dłoni obliczone z geometrii barków
  const shArmLen = p.upperArmLen + p.forearmLen;
  const armFrontSwing = hasValidPose ? (p.pose.armFrontSwing || 0) : 0;
  const armBackSwing = hasValidPose ? (p.pose.armBackSwing || 0) : 0;
  const hFX = chestX + Math.sin(armFrontSwing) * shArmLen * facing;
  const hFY = chestY + Math.cos(armFrontSwing) * shArmLen;
  const hBX = chestX + Math.sin(armBackSwing) * shArmLen * facing;
  const hBY = chestY + Math.cos(armBackSwing) * shArmLen;

  // Zachowanie pędu postaci + punktowy impuls od kuli/wybuchu
  const baseVx = Math.max(-28, Math.min(28, p.vx || 0));
  const baseVy = Math.max(-28, Math.min(28, p.vy || 0));
  const rawImp = p.deathImpulse || { vx: -facing * 3.5, vy: -1.2 };
  const imp = {
    vx: Math.max(-24, Math.min(24, rawImp.vx || 0)),
    vy: Math.max(-24, Math.min(24, rawImp.vy || 0))
  };
  const hitY = p.deathHitPoint?.y ?? (hipY - 10);

  // Podział energii kinetycznej w zależności od miejsca trafienia
  const isUpper = hitY < hipY - 6;
  const chestImpX = imp.vx * (isUpper ? 1.15 : 0.45);
  const chestImpY = imp.vy * (isUpper ? 1.15 : 0.45);
  const pelvisImpX = imp.vx * (isUpper ? 0.45 : 1.15);
  const pelvisImpY = imp.vy * (isUpper ? 0.45 : 1.15);

  // Ograniczenie początkowej prędkości pionowej – zwłoki nigdy nie powinny być katapultowane w niebo
  const initChestVy = Math.max(-3.5, Math.min(8.0, baseVy * 0.4 + chestImpY));
  const initPelvisVy = Math.max(-3.0, Math.min(8.0, baseVy * 0.4 + pelvisImpY));
  const initLimbVy = Math.max(-2.5, Math.min(6.0, baseVy * 0.3 + imp.vy * 0.3));

  p.ragdoll = {
    pelvis:    { x: hipX,   y: hipY,   oldX: hipX - (baseVx + pelvisImpX), oldY: hipY - initPelvisVy, r: 8 },
    chest:     { x: chestX, y: chestY, oldX: chestX - (baseVx + chestImpX), oldY: chestY - initChestVy, r: 8 },
    footFront: { x: fFX,    y: fFY,    oldX: fFX - (baseVx * 0.8 + imp.vx * 0.3), oldY: fFY - initLimbVy, r: 5 },
    footBack:  { x: fBX,    y: fBY,    oldX: fBX - (baseVx * 0.8 + imp.vx * 0.3), oldY: fBY - initLimbVy, r: 5 },
    handFront: { x: hFX,    y: hFY,    oldX: hFX - (baseVx * 0.9 + imp.vx * 0.6), oldY: hFY - initLimbVy, r: 4 },
    handBack:  { x: hBX,    y: hBY,    oldX: hBX - (baseVx * 0.9 + imp.vx * 0.6), oldY: hBY - initLimbVy, r: 4 },

    torsoLen: 22,
    legMax: (p.thighLen + p.shinLen) * 0.96,
    armMax: (p.upperArmLen + p.forearmLen) * 0.95
  };
}

/**
 * Krok fizyki cząsteczkowej Verlet: grawitacja, tarcie, kolizje z ziemią i więzy
 */
export function updatePlayerRagdoll(p, groundY) {
  const _pm = ragdollPerf.enabled;
  const _ragT0 = _pm ? performance.now() : 0;
  if (!p.ragdoll) {
    initPlayerRagdoll(p, groundY);
  }

  const rag = p.ragdoll;
  _ragNodes[0] = rag.pelvis;
  _ragNodes[1] = rag.chest;
  _ragNodes[2] = rag.footFront;
  _ragNodes[3] = rag.footBack;
  _ragNodes[4] = rag.handFront;
  _ragNodes[5] = rag.handBack;

  const curArena = (typeof getActiveArena === 'function') ? getActiveArena() : null;
  const arenaIdNow = curArena?.id || '';
  const platLenNow = Array.isArray(ARENA_PLATFORMS) ? ARENA_PLATFORMS.length : 0;

  // Szybki sleep dla ustabilizowanych zwlok (bez zamrazania w powietrzu)
  if (rag.asleep) {
    const pxNow = rag.pelvis.x;
    const pyNow = rag.pelvis.y;
    const cxNow = rag.chest.x;
    const cyNow = rag.chest.y;
    const sp = rag._sleepPlat;
    const supportValid = !sp || (!sp.destroyed && !sp.isDestroyed && sp.intact !== false && sp.solid !== false && (sp.hp === undefined || sp.hp > 0) && sp.y === rag._sleepPlatY);
    if (
      supportValid &&
      rag._sleepArenaId === arenaIdNow &&
      rag._sleepGroundY === groundY &&
      rag._sleepPlatLen === platLenNow &&
      pxNow === rag._sleepPX && pyNow === rag._sleepPY &&
      cxNow === rag._sleepCX && cyNow === rag._sleepCY &&
      rag.pelvis.oldX === pxNow && rag.pelvis.oldY === pyNow &&
      rag.chest.oldX === cxNow && rag.chest.oldY === cyNow &&
      rag.footFront.x === rag.footFront.oldX && rag.footFront.y === rag.footFront.oldY &&
      rag.footBack.x === rag.footBack.oldX && rag.footBack.y === rag.footBack.oldY &&
      rag.handFront.x === rag.handFront.oldX && rag.handFront.y === rag.handFront.oldY &&
      rag.handBack.x === rag.handBack.oldX && rag.handBack.y === rag.handBack.oldY
    ) {
      if (_pm) ragdollPerf.accMs += performance.now() - _ragT0;
      return;
    }
    rag.asleep = false;
    rag.sleepFrames = 0;
  }

  const isA1 = (arenaIdNow === 'arena-1');
  const isA2 = (arenaIdNow === 'arena-2');
  const isA3 = (arenaIdNow === 'arena-3');
  const arenaAbyssFloor = isA1
    ? ((curArena?.abyssDeathY ?? 3960) + 900)
    : Math.max(groundY + 600, ((curArena?.abyssDeathY ?? curArena?.height ?? 2400) + 600));
  const wallRight = isA3 ? 4400 : ((typeof curArena?.width === 'number') ? curArena.width : ARENA_RIGHT);

  // 0. Jednorazowy bezalokacyjny broadphase AABB dla wszystkich wezlow ragdolla (biezaca + przewidywana pozycja + margines)
  let ragMinX = Infinity;
  let ragMaxX = -Infinity;
  let ragMinY = Infinity;
  let ragMaxY = -Infinity;
  for (let ni = 0; ni < 6; ni++) {
    const n = _ragNodes[ni];
    let vx = (n.x - n.oldX) * 0.985;
    let vy = (n.y - n.oldY) * 0.985 + 0.38;
    if (vx < -28) vx = -28;
    else if (vx > 28) vx = 28;
    if (vy < -5.5) vy = -5.5;
    else if (vy > 28) vy = 28;
    const r = n.r;
    const x1 = n.x + vx;
    const y1 = n.y + vy;
    const loX = (n.x < x1 ? n.x : x1) - r;
    const hiX = (n.x > x1 ? n.x : x1) + r;
    const loY = (n.y < y1 ? n.y : y1) - r;
    const hiY = (n.y > y1 ? n.y : y1) + r;
    if (loX < ragMinX) ragMinX = loX;
    if (hiX > ragMaxX) ragMaxX = hiX;
    if (loY < ragMinY) ragMinY = loY;
    if (hiY > ragMaxY) ragMaxY = hiY;
  }
  buildRagdollBroadphase(
    ragMinX - _RAG_BROAD_MARGIN,
    ragMaxX + _RAG_BROAD_MARGIN,
    ragMinY - _RAG_BROAD_MARGIN,
    ragMaxY + _RAG_BROAD_MARGIN,
    groundY,
    isA3
  );

  let _anyGrounded = false;
  let _maxNodeSpeedSq = 0;

  // 1. Integracja pozycji z tlumieniem, grawitacja i adaptacyjnymi podkrokami dla szybkiego ruchu
  for (let ni = 0; ni < 6; ni++) {
    const n = _ragNodes[ni];
    let vx = (n.x - n.oldX) * 0.985;
    let vy = (n.y - n.oldY) * 0.985 + 0.38;

    vx = Math.max(-28, Math.min(28, vx));
    // Zabezpieczenie przed wystrzałami w górę (Verlet velocity blowout cap)
    if (vy < -5.5) vy = -5.5;
    if (vy > 28) vy = 28;

    const absVx = vx < 0 ? -vx : vx;
    const absVy = vy < 0 ? -vy : vy;
    const maxDisp = absVx > absVy ? absVx : absVy;
    const steps = maxDisp > 6 ? Math.min(8, Math.ceil(maxDisp / 6)) : 1;
    const invSteps = 1 / steps;

    _ragVel.vx = vx;
    _ragVel.vy = vy;
    _ragStepState.hitFxDone = false;

    for (let s = 0; s < steps; s++) {
      const stepPrevX = n.x;
      const stepPrevY = n.y;
      n.x += _ragVel.vx * invSteps;
      n.y += _ragVel.vy * invSteps;
      _ragStepState.hitWalkable = false;

      // Kolizje ze wszystkimi solidnymi prostokatami (w tym 16 px TUNNEL_*, rury) oraz wielokatami (12 px custom_arc_*)
      resolveRagdollNodeSolidCollisions(n, stepPrevX, stepPrevY, true, groundY, isA3, rag);

      // Kolizja z podłożem / platformami jednokierunkowymi / brzegami rzeki (A3)
      const floorY = getSurfaceUnderPoint(n.x, n.y, groundY, isA1, isA2, isA3, arenaAbyssFloor);
      if (!_ragStepState.hitWalkable && n.y >= floorY - n.r) {
        n.y = floorY - n.r;
        if (n === rag.pelvis || n === rag.chest) _anyGrounded = true;
        if (isA3 && typeof getRiverbankGroundY === 'function') {
          const slope = (getRiverbankGroundY(n.x + 4) - getRiverbankGroundY(n.x - 4)) / 8;
          if (Math.abs(slope) > 0.03) {
            _ragVel.vx += slope * 0.25;
          }
        }
        applyRagdollVelocityResponse(n, 0, -1, n.x, floorY, true, groundY, rag);
      } else if (_ragStepState.hitWalkable && (n === rag.pelvis || n === rag.chest)) {
        _anyGrounded = true;
      }

      // Ściany areny
      if (n.x < ARENA_LEFT + n.r) {
        n.x = ARENA_LEFT + n.r;
        if (_ragVel.vx < 0) {
          _ragVel.vx = -_ragVel.vx * 0.15;
          _ragVel.vy *= 0.85;
        }
      } else if (n.x > wallRight - n.r) {
        n.x = wallRight - n.r;
        if (_ragVel.vx > 0) {
          _ragVel.vx = -_ragVel.vx * 0.15;
          _ragVel.vy *= 0.85;
        }
      }
    }

    n.oldX = n.x - _ragVel.vx;
    n.oldY = n.y - _ragVel.vy;
  }

  // 2. Relaksacja więzów szkieletu (z ochrona przed przepychaniem przez cienkie scianki)
  for (let i = 0; i < 6; i++) {
    for (let ni = 0; ni < 6; ni++) {
      _ragPreX[ni] = _ragNodes[ni].x;
      _ragPreY[ni] = _ragNodes[ni].y;
    }

    solveDistanceConstraint(rag.pelvis, rag.chest, rag.torsoLen);

    solveMaxDistanceConstraint(rag.pelvis, rag.footFront, rag.legMax);
    solveMaxDistanceConstraint(rag.pelvis, rag.footBack, rag.legMax);
    solveMaxDistanceConstraint(rag.chest, rag.handFront, rag.armMax);
    solveMaxDistanceConstraint(rag.chest, rag.handBack, rag.armMax);

    // Zabezpieczenie przed zapadaniem się stawów i przepychaniem przez rury/tunnels/luki
    for (let ni = 0; ni < 6; ni++) {
      const n = _ragNodes[ni];
      const prevX = _ragPreX[ni];
      const prevY = _ragPreY[ni];
      const moved = (n.x !== prevX || n.y !== prevY);
      if (moved) {
        resolveRagdollNodeSolidCollisions(n, prevX, prevY, false, groundY, isA3, rag);
      }
      if (moved || i === 0) {
        const fl = getSurfaceUnderPoint(n.x, n.y, groundY, isA1, isA2, isA3, arenaAbyssFloor);
        const minY = fl - n.r;
        if (n.y > minY) {
          const delta = n.y - minY;
          n.y = minY;
          n.oldY -= delta; // Przesuń oldY o tę samą deltę – zapobiega wstrzykiwaniu energii kinetycznej w górę
          if (ni <= 1) _anyGrounded = true;
        }
      }
      if (n.x < ARENA_LEFT + n.r) {
        const delta = (ARENA_LEFT + n.r) - n.x;
        n.x = ARENA_LEFT + n.r;
        n.oldX += delta;
      } else if (n.x > wallRight - n.r) {
        const delta = (wallRight - n.r) - n.x;
        n.x = wallRight - n.r;
        n.oldX += delta;
      }
    }
  }

  // Aktualizacja licznika uspienia ustabilizowanych zwlok
  for (let ni = 0; ni < 6; ni++) {
    const n = _ragNodes[ni];
    const dvx = n.x - n.oldX;
    const dvy = n.y - n.oldY;
    const spSq = dvx * dvx + dvy * dvy;
    if (spSq > _maxNodeSpeedSq) _maxNodeSpeedSq = spSq;
  }
  if (_anyGrounded && _maxNodeSpeedSq < 0.04) {
    rag.sleepFrames = (rag.sleepFrames || 0) + 1;
    if (rag.sleepFrames >= 30) {
      let sleepPlat = null;
      for (let i = 0; i < _ragBroadFloorCount; i++) {
        const plat = _ragBroadFloor[i];
        const px = plat.x !== undefined ? plat.x : 0;
        const pw = plat.w !== undefined ? plat.w : (plat.width || 0);
        if (rag.pelvis.x >= px - 8 && rag.pelvis.x <= px + pw + 8) {
          sleepPlat = plat;
          break;
        }
      }
      if (!sleepPlat && _ragBroadRectCount > 0) {
        sleepPlat = _ragBroadRects[0];
      }
      for (let ni = 0; ni < 6; ni++) {
        const n = _ragNodes[ni];
        n.oldX = n.x;
        n.oldY = n.y;
      }
      rag.asleep = true;
      rag._sleepArenaId = arenaIdNow;
      rag._sleepGroundY = groundY;
      rag._sleepPlatLen = platLenNow;
      rag._sleepPlat = sleepPlat;
      rag._sleepPlatY = sleepPlat ? sleepPlat.y : undefined;
      rag._sleepPX = rag.pelvis.x;
      rag._sleepPY = rag.pelvis.y;
      rag._sleepCX = rag.chest.x;
      rag._sleepCY = rag.chest.y;
    }
  } else {
    rag.sleepFrames = 0;
  }

  // Synchronizacja współrzędnych gracza z miednicą
  p.x = rag.pelvis.x - p.w / 2;
  p.y = rag.pelvis.y - p.h + 20;
  p.vx = Math.max(-28, Math.min(28, rag.pelvis.x - rag.pelvis.oldX));
  p.vy = Math.max(-28, Math.min(28, rag.pelvis.y - rag.pelvis.oldY));
  if (_pm) ragdollPerf.accMs += performance.now() - _ragT0;
}

/**
 * Zwraca dynamiczną pozę ragdolla do przekazania do renderera
 */
export function getRagdollRenderPose(p, groundY) {
  if (!p.ragdoll) {
    initPlayerRagdoll(p, groundY);
  }

  const rag = p.ragdoll;
  const dx = rag.chest.x - rag.pelvis.x;
  const dy = rag.chest.y - rag.pelvis.y;

  const torsoTilt = Math.atan2(dx, -dy);
  const facingDir = (rag.chest.x >= rag.pelvis.x) ? 1 : -1;

  const armRight = getArmAnglesForTarget(
    (rag.handFront.x - rag.chest.x) * facingDir,
    rag.handFront.y - rag.chest.y,
    p.upperArmLen,
    p.forearmLen,
    1
  );

  const armLeft = getArmAnglesForTarget(
    (rag.handBack.x - rag.chest.x) * facingDir,
    rag.handBack.y - rag.chest.y,
    p.upperArmLen,
    p.forearmLen,
    1
  );

  return {
    hipX: rag.pelvis.x,
    hipY: rag.pelvis.y,
    torsoTilt,
    headPitch: Math.sin(torsoTilt) * 0.45,
    footFrontX: rag.footFront.x,
    footFrontY: rag.footFront.y,
    footFrontAnkle: torsoTilt * 0.35,
    footBackX: rag.footBack.x,
    footBackY: rag.footBack.y,
    footBackAnkle: torsoTilt * 0.35,
    armFrontSwing: armRight.swing,
    armFrontElbow: armRight.elbow,
    armBackSwing: armLeft.swing,
    armBackElbow: armLeft.elbow
  };
}

/**
 * Wybiera bezpieczny punkt odrodzenia maksymalnie oddalony od wszystkich żywych przeciwników.
 * Automatycznie odrzuca pozycje z ogniem, kwasem, lawą, przepaścią, wodą lub opadającą suwnicą.
 */
export function getFarthestSpawnPoint(activeArena, respawningChar, combatantsList = null, groundY = GROUND_Y) {
  let rawCandidates = [];
  if (activeArena && Array.isArray(activeArena.spawns) && activeArena.spawns.length > 0) {
    rawCandidates = [...activeArena.spawns];
  } else {
    rawCandidates = [
      { x: START_X - 60, y: Math.min(580, groundY - 74), facing: 1 },
      { x: START_X + 600, y: Math.min(580, groundY - 74), facing: -1 }
    ];
  }

  let candidates = [];
  for (let i = 0; i < rawCandidates.length; i++) {
    const res = evaluateSpawnSafety(rawCandidates[i], activeArena, respawningChar, groundY);
    if (res.safe && res.adjustedSpawn) {
      candidates.push(res.adjustedSpawn);
    }
  }

  // Jeśli wszystkie predefiniowane spawny są zagrożone (np. spalone ogniem, pod suwnicą, w kwasie lub kraterach),
  // dynamicznie wyszukaj pewne punkty na stabilnych platformach i gruncie aktywnej areny.
  if (candidates.length === 0) {
    candidates = findDynamicSafeSpawns(activeArena, respawningChar, groundY, rawCandidates);
  }

  const isCyan = (respawningChar.team === 'CYAN' || (!respawningChar.team && !respawningChar.isBot));
  const isFFA = (typeof deathmatchState !== 'undefined' && deathmatchState.active && deathmatchState.mode === 'FFA');
  const isCtf = Boolean(ctfState && ctfState.active);

  // W trybie CTF przypisujemy spawny drużynom stronami do własnych baz
  if (isCtf && candidates.length > 1) {
    const blueBaseX = ctfState.flags.blue.baseX;
    const redBaseX = ctfState.flags.red.baseX;
    const midX = (blueBaseX + redBaseX) * 0.5;
    const ownBaseX = isCyan ? blueBaseX : redBaseX;
    const ownBaseY = isCyan ? ctfState.flags.blue.baseY : ctfState.flags.red.baseY;
    const sidePool = candidates.filter((s) => (isCyan ? (s.x <= midX + 80) : (s.x >= midX - 80)));
    if (sidePool.length > 0) {
      candidates = sidePool;
    } else {
      // Fallback: posortuj najbliżej własnej bazy i weź pierwszą połowę
      candidates = [...candidates].sort((a, b) =>
        Math.hypot(a.x - ownBaseX, a.y - ownBaseY) - Math.hypot(b.x - ownBaseX, b.y - ownBaseY)
      ).slice(0, Math.max(1, Math.ceil(candidates.length * 0.5)));
    }
  }

  // Wyszukaj wszystkich żywych przeciwników
  const livingEnemies = [];
  let sourceCombatants = Array.isArray(combatantsList) && combatantsList.length > 0 ? combatantsList : null;
  if (!sourceCombatants && Array.isArray(respawningChar._targets) && respawningChar._targets.length > 0) {
    sourceCombatants = respawningChar._targets;
  }
  if (!sourceCombatants && typeof deathmatchState !== 'undefined' && Array.isArray(deathmatchState.participants)) {
    sourceCombatants = deathmatchState.participants.map(p => p.ref).filter(Boolean);
  }

  if (Array.isArray(sourceCombatants)) {
    for (const c of sourceCombatants) {
      if (!c || c === respawningChar || c.isDead || (c.isBot && !c.active)) continue;
      // W trybie drużynowym pomijaj sojuszników
      if (!isFFA && respawningChar.team && c.team && respawningChar.team === c.team) continue;
      livingEnemies.push(c);
    }
  }

  // Jeśli brak żywych wrogów, wybierz spawn według drużyny
  if (livingEnemies.length === 0) {
    const teamSpawns = candidates.filter(s => (isCyan ? (s.facing >= 0 || s.x < 2000) : (s.facing < 0 || s.x >= 2000)));
    const pool = (teamSpawns.length > 0) ? teamSpawns : candidates;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  // Oblicz min-odległość do wroga dla każdego kandydata i wybierz ten o największej odległości
  let maxMinDist = -1;
  const scored = [];

  for (const s of candidates) {
    let minDist = Infinity;
    for (const enemy of livingEnemies) {
      const ex = enemy.x + (enemy.w || 24) * 0.5;
      const ey = enemy.y + (enemy.h || 70) * 0.5;
      const d = Math.hypot(s.x - ex, s.y - ey);
      if (d < minDist) {
        minDist = d;
      }
    }
    scored.push({ spawn: s, dist: minDist });
    if (minDist > maxMinDist) {
      maxMinDist = minDist;
    }
  }

  // Wybierz losowo spośród najlepszych (w obrębie 140px od maksimum)
  const topTier = scored.filter(item => item.dist >= maxMinDist - 140);
  if (topTier.length > 0) {
    return topTier[Math.floor(Math.random() * topTier.length)].spawn;
  }
  return candidates[0];
}

/**
 * Pętla aktualizacji stanu śmierci i respawnu (wywoływana w pętli gracza)
 */
export function handlePlayerDeath(player, groundY, combatants = null) {
  // Jednorazowe zapamietanie, czy postac zginela z bronia miotana (lub podczas celowania/rzutu)
  if (!player._deathThrowableCaptured) {
    player._deathThrowableCaptured = true;
    player._diedWithThrowable = isEntityUsingThrowable(player);
  }
  // Natychmiastowe anulowanie aktywnego gotowania/celowania rzutem w momencie smierci
  player.isAiming = false;
  player.isShooting = false;
  player.throwMode = false;
  if (player.throwAnim && typeof player.throwAnim === 'object' && player.throwAnim.active) {
    player.throwAnim.active = false;
    player.throwAnim.aiming = false;
    player.throwAnim.phase = 'IDLE';
    player.throwAnim.timer = 0;
    player.throwAnim.cookTimer = 0;
    player.throwAnim.spawned = false;
    player.throwAnim.throwType = null;
  }

  // Gwarantowane jednorazowe upuszczenie broni przy zgonie postaci
  if (!player._droppedWeaponThisDeath && player.currentWeapon) {
    player._droppedWeaponThisDeath = true;
    const dropFacing = player.facing || 1;
    const dropVx = (player.deathImpulse?.vx || player.vx || 0) * 0.35 + dropFacing * 2.0;
    const dropVy = (player.deathImpulse?.vy || -3.6);
    spawnDroppedWeapon(
      player.x + (player.w || 24) * 0.5,
      player.y + 24,
      dropVx,
      dropVy,
      player.currentWeapon,
      dropFacing,
      null,
      player
    );
  }

  player.respawnTimer--;

  player.kickMode = 'GROUND';
  player.kickState = 'IDLE';
  player.bicycleTimer = 0;
  player.spinVolleyTimer = 0;
  player.scissorTimer = 0;

  if (player.isReloading) {
    player.isReloading = false;
    player.reloadTimer = 0;
    if (player.ammo) {
      for (const k in player.ammo) {
        player.ammo[k].isReloading = false;
        player.ammo[k].reloadTimer = 0;
      }
    }
  }

  const isGibbedOrDissolved = !!(player.isGibbed || player.gibbed || (player.acidDeath && (player.acidDeath.active || player.acidDeath.dissolved)));
  if (isGibbedOrDissolved) {
    // Postac rozerwana/rozpuszczona — ZERO stacjonarnego krwawienia z pustego powietrza w (player.x, player.y)!
    player.bleedTimer = 0;
    player.neckFountainTimer = 0;
    player.bleeding = false;
    player.bleedRate = 0;
    player.vx = 0;
    player.vy = 0;
  } else {
    if (player.bleedTimer === undefined) {
      player.bleedTimer = 90;
    }
    // Swobodne lanie się i kapanie krwi z bezwładnego, nierozerwanego ciała
    if (player.bleedTimer > 0) {
      player.bleedTimer--;
      if (player.bleedTimer % 2 === 0) {
        const woundX = (player.ragdoll ? player.ragdoll.chest.x : (player.x + player.w / 2)) + (Math.random() * 8 - 4);
        const woundY = (player.ragdoll ? player.ragdoll.chest.y : (player.y + player.h / 2)) + (Math.random() * 6 - 3);
        const pVx = player.ragdoll ? (player.ragdoll.chest.x - player.ragdoll.chest.oldX) : (player.vx || 0);
        const pVy = player.ragdoll ? (player.ragdoll.chest.y - player.ragdoll.chest.oldY) : (player.vy || 0);
        spawnBloodDrip(woundX, woundY, pVx * 0.35 + (Math.random() - 0.5) * 1.4, pVy * 0.35 + Math.random() * 1.2, 2);
      }
    }

    if (player.neckFountainTimer > 0) {
      player.neckFountainTimer--;
      if (player.neckFountainTimer % 2 === 0) {
        const neckX = player.ragdoll ? player.ragdoll.chest.x : (player.x + player.w / 2);
        const neckY = player.ragdoll ? (player.ragdoll.chest.y - 10) : (player.y + 14);
        spawnBloodFountain(neckX, neckY, player.facing, 4);
      }
    }

    updatePlayerRagdoll(player, groundY);
  }
  player.vx = Math.max(-28, Math.min(28, player.vx || 0));
  player.vy = Math.max(-28, Math.min(28, player.vy || 0));

  // Respawn: odnowienie stanu i przywrócenie kompletnych kończyn
  if (player.respawnTimer <= 0) {
    onCharacterRespawnCorpse(player, groundY);
    extinguishCombatant(player);
    player._lifeEpoch = (player._lifeEpoch || 0) + 1;
    player.lastDamageImpulse = null;
    player.lastDamageHitPoint = null;
    player.isDead = false;
    player.isSquashed = false;
    player.isCrushed = false;
    player.isGibbed = false;
    player.infected = false;
    player.infectionTimer = 0;
    player.zombieBiteCount = 0;
    player._droppedWeaponThisDeath = false;
    player.axeThrown = false;
    player.meleeBloodTimer = 0;
    clearPlayerThrownTomahawks(player);
    clearJuggernautMode(player);
    player.isAcidDying = false;
    player.hp = player.maxHp;
    player.killer = null;
    player.killerBulletId = null;
    player.killedByHeadshot = false;
    player.lastAttacker = null;
    player.lastAttackerTimer = 0;
    player._fragRecorded = false;
    player._dmDeathRecorded = false;
    player._calloutDeathRecorded = false;
    player.acidDeath = {
      active: false,
      timer: 0,
      maxDuration: 1.2,
      splashTriggered: false,
      dissolved: false
    };

    // Odnowienie zapasu amunicji po odrodzeniu
    if (player.ammo) {
      const wepDefaults = {
        AK47: { currentAmmo: 30, reserveAmmo: 90, reloadTime: 2.0 },
        SHOTGUN: { currentAmmo: 8, reserveAmmo: 64, reloadTime: 2.5 },
        SNIPER: { currentAmmo: 5, reserveAmmo: 25, reloadTime: 2.8 },
        GLOCK: { currentAmmo: 17, reserveAmmo: 68, reloadTime: 1.4 },
        REVOLVER: { currentAmmo: 6, reserveAmmo: 36, reloadTime: 2.2 },
        SAWED_OFF: { currentAmmo: 2, reserveAmmo: 18, reloadTime: 1.8 },
        RPG7: { currentAmmo: 1, reserveAmmo: 3, reloadTime: 2.6 },
        FLAMETHROWER: { currentAmmo: 100, reserveAmmo: 200, reloadTime: 2.6 },
        MINIGUN: { currentAmmo: 150, reserveAmmo: 300, reloadTime: 3.5 }
      };
      for (const [wepId, def] of Object.entries(wepDefaults)) {
        if (!player.ammo[wepId]) {
          player.ammo[wepId] = {
            magSize: def.currentAmmo,
            currentAmmo: def.currentAmmo,
            reserveAmmo: def.reserveAmmo,
            reloadTime: def.reloadTime,
            reloadDuration: Math.round(def.reloadTime * 60),
            isReloading: false,
            reloadTimer: 0
          };
        } else {
          player.ammo[wepId].currentAmmo = def.currentAmmo;
          player.ammo[wepId].reserveAmmo = def.reserveAmmo;
          player.ammo[wepId].isReloading = false;
          player.ammo[wepId].reloadTimer = 0;
        }
      }
    }
    player.isReloading = false;
    player.reloadTimer = 0;
    player.emptyAmmoAlert = 0;

    // Przywrócenie początkowego uzbrojenia (lub nałożenie oczekującego zestawu z menu pauzy) przy odrodzeniu
    const isSpecialWeaponMode = Boolean(player._preserveWeaponOnRespawn || deathmatchState?.mode === 'GUN_GAME');
    const diedWithThrowable = Boolean(player._diedWithThrowable || isEntityUsingThrowable(player));
    if (!isSpecialWeaponMode) {
      if (player.isBot) {
        if (player.combatRole === 'RECON' || player.classType === 'AERO') player.currentWeapon = WEAPONS.SNIPER;
        else if (player.combatRole === 'BREACHER' || player.classType === 'STRIKER') player.currentWeapon = WEAPONS.SHOTGUN;
        else player.currentWeapon = WEAPONS.AK47;
        player._previousFirearm = player.currentWeapon;
      } else {
        applyPendingMatchLoadoutOnRespawn(player, { setPlayerClass });
        if (diedWithThrowable && isThrowableWeapon(player.currentWeapon)) {
          const slot0Id = player.loadout?.pocket1?.slots?.[0] || player.armoryLoadout?.pocket1?.slots?.[0] || 'AK47';
          const fallbackPrimary = (!isThrowableWeapon(slot0Id) && WEAPONS[slot0Id]) ? WEAPONS[slot0Id] : WEAPONS.AK47;
          player.currentWeapon = fallbackPrimary;
          player._previousFirearm = fallbackPrimary;
          if (player.loadout?.pocket1) player.loadout.pocket1.activeSlotIndex = 0;
          player.isHolstered = false;
        }
      }
    }
    player._diedWithThrowable = false;
    player._deathThrowableCaptured = false;

    player.hasHead = true;
    player.decapitated = false;
    player.isGibbed = false;
    player.neckFountainTimer = 0;
    player.bleedTimer = 0;
    player.deathSpiralTimer = 0;
    player.deathInitDone = false;
    player.corpseAngle = 0;
    player.corpseRotVel = 0;
    player.deathTilt = 0;
    player.deathRotVel = 0;
    player.isSettled = false;
    player.pelvisY = -11.8;
    player.torsoTilt = 0;
    player.torsoTiltVel = 0;
    player.headBobVel = 0;
    player.severedHead = null;
    player.ragdoll = null;
    player.deathHitPoint = null;
    player.deathImpulse = null;

    player.dismembered = {
      armFront: false,
      armBack: false,
      legFront: false,
      legBack: false
    };

    if (player.pose) player.pose.initialized = false;

    player.spawnProtectionTimer = 150; // 2.5 sekundy nietykalności i zakazu zadawania obrażeń

    const activeArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
    const isCyan = (player.team === 'CYAN' || (!player.team && !player.isBot));
    const scatterX = (Math.random() - 0.5) * 24;

    const chosenSpawn = getFarthestSpawnPoint(activeArena, player, combatants, groundY);
    const isA3Respawn = (activeArena?.id === 'arena-3' || activeArena?.alias === 'JUNGLE_ARENA' || activeArena?.alias === 'ARENA_3' || activeArena?.alias === 'ARENA_FOUNDRY');
    if (chosenSpawn) {
      const baseSpawnX = chosenSpawn.x !== undefined ? chosenSpawn.x : (isCyan ? 530 : 3470);
      const baseSpawnY = chosenSpawn.y !== undefined ? chosenSpawn.y : 350;
      const baseFacing = chosenSpawn.facing !== undefined ? chosenSpawn.facing : (baseSpawnX < 2000 ? 1 : -1);

      const scatteredCheck = evaluateSpawnSafety(
        { x: baseSpawnX + scatterX, y: baseSpawnY, facing: baseFacing },
        activeArena,
        player,
        groundY
      );
      const verifiedSpawn = (scatteredCheck.safe && scatteredCheck.adjustedSpawn)
        ? scatteredCheck.adjustedSpawn
        : (evaluateSpawnSafety({ x: baseSpawnX, y: baseSpawnY, facing: baseFacing }, activeArena, player, groundY).adjustedSpawn || { x: baseSpawnX, y: baseSpawnY, facing: baseFacing });

      player.x = verifiedSpawn.x;
      player.y = verifiedSpawn.y;
      player.facing = verifiedSpawn.facing;

      if (isA3Respawn) {
        const safeCandidate = getSafeArena3Spawn({ x: player.x, y: player.y, facing: player.facing }, player.h || 72, player.team || (isCyan ? 'CYAN' : 'ORANGE'));
        if (safeCandidate) {
          player.x = safeCandidate.x;
          player.y = safeCandidate.y;
        }
      }
    } else {
      player.x = player.isBot ? (START_X + 600 + scatterX) : (START_X - 60);
      if (isA3Respawn) {
        const safeA3Fallback = getSafeArena3Spawn({ x: player.x, y: 1120, facing: player.isBot ? -1 : 1 }, player.h || 72, isCyan ? 'CYAN' : 'ORANGE');
        if (safeA3Fallback) {
          player.x = safeA3Fallback.x;
          player.y = safeA3Fallback.y;
        } else {
          const safeBankX = isCyan ? 450 : 3950;
          const fallbackGroundY = (typeof getRiverbankGroundY === 'function') ? getRiverbankGroundY(safeBankX) : 1200;
          player.x = safeBankX;
          player.y = fallbackGroundY - (player.h || 72);
        }
      } else {
        player.y = groundY - player.h;
      }
      player.facing = player.isBot ? -1 : 1;
    }
    const baseJetMax = player.currentClass?.stats?.jetMax || player.jetMax || 144;
    player.jetMax = baseJetMax;
    player.jetFuel = baseJetMax;
    resetCharacterPoseToStanding(player, { facing: player.facing, onGround: true });
  }
}
