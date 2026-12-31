// =========================================================================
// BOTNAVRUNNER.JS - ZERO-ALLOCATION NAVGRAPH CACHE, HAZARD SYNC & RUNNER
// Pure branch module: imports ONLY ./botNavGraph.js (0 SCC cycles).
// ZERO EMOJIS, zero per-tick allocations.
// =========================================================================

import { NAV_NODE_TYPE, NAV_EDGE_TYPE, buildArenaNavGraph, resetDynamicPenalties, addHazardPenaltyCircle, addHazardPenaltyBox, findNearestNavNode, findNavPath, findSafeEscapeNode, getPatrolTargetNode } from './botNavGraph.js';

export const NAV_MODE = Object.freeze({ NONE: 0, PATROL: 1, PURSUIT: 2, FIRE_ESCAPE: 3 });
const NAV_PATH_CAPACITY = 24, REBUILD_COOLDOWN_FRAMES = 20, MAX_ASTAR_PER_FRAME = 1;
const NAV_BAN_CAP = 6, STALL_BAN_THRESHOLD = 96, BAN_DURATION_FRAMES = 420;

let _cachedGraph = null, _cachedArenaId = '', _cachedGeomSig = 0, _cachedPlatLen = -1, _cachedSolidLen = -1, _cachedPolyLen = -1, _cachedGraphVersion = 0, _lastRebuildFrame = -9999, _lastSigCheckFrame = -9999;
let _astarBudgetFrame = -9999, _astarBudgetUsed = 0, _lastFrameAstarCount = 0, _totalAstarCount = 0;
let _lastHazardSyncFrame = -9999, _lastHazardSig = 0, _lastHazardGraphVersion = -1, _hadDynamicHazards = false;

export function getNavRunnerPerfStats() {
  return {
    lastFrameAstarCount: _lastFrameAstarCount,
    currentFrameAstarCount: _astarBudgetUsed,
    totalAstarCount: _totalAstarCount,
    budgetFrame: _astarBudgetFrame
  };
}

export function resetNavRunnerPerfStats() {
  _astarBudgetFrame = -9999;
  _astarBudgetUsed = 0;
  _lastFrameAstarCount = 0;
  _totalAstarCount = 0;
}

function beginFrameAstarBudget(frameCounter) {
  if (_astarBudgetFrame !== frameCounter) {
    _lastFrameAstarCount = _astarBudgetUsed;
    _astarBudgetFrame = frameCounter;
    _astarBudgetUsed = 0;
  }
}

function tryConsumeAstarBudget(frameCounter) {
  beginFrameAstarBudget(frameCounter);
  if (_astarBudgetUsed >= MAX_ASTAR_PER_FRAME) return false;
  _astarBudgetUsed++;
  _totalAstarCount++;
  if (_astarBudgetUsed > _lastFrameAstarCount) {
    _lastFrameAstarCount = _astarBudgetUsed;
  }
  return true;
}

// Preallocated scratches (zero per-tick allocations)
const _snapshotScratch = { arenaId: '', worldMinX: 0, worldWidth: 4000, worldMinY: 0, worldHeight: 2400, killY: 2700, acidY: undefined, botWidth: 26, botHeight: 72, platforms: null, solidRects: null, polygons: null };
const _pathMetaScratch = { found: false, nodeCount: 0, totalCost: 0, startNode: -1, goalNode: -1, firstEdgeType: -1, firstEdgeName: 'NONE', nextX: 0, nextY: 0, goalX: 0, goalY: 0, usedHazardFallback: false };
const _pathOptsScratch = { avoidHazards: true, allowFly: true, flyCostScale: 1.0, startNode: -1, goalNode: -1, outMeta: _pathMetaScratch, banFrom: null, banTo: null, banUntil: null, banTick: 0, banCount: 0 };
const _escapeScratch = { found: false, nodeIndex: -1, x: 0, y: 0, edgeType: -1, edgeName: 'NONE', dist: 0, hopCount: 0 };
const _nearestOptsScratch = { avoidHazards: true, strictSafe: false, maxDist: Infinity, preferSurface: false, allowAirPortals: true, componentId: -1 };
const _stepResultScratch = { active: false, mode: 0, edgeType: 0, targetX: 0, targetY: 0, goalX: 0, goalY: 0, isPortal: false, wantsJump: false, wantsDrop: false, wantsFly: false, wantsTurbo: false, flyVecX: 0, flyVecY: 0 };
const _geomOvScratch = { blocked: false, ceilY: -Infinity, minX: 0, maxX: 0, topY: 0, exitX: 0, dir: 0 };

function ptInPoly2(px, py, poly, b) {
  if (px < b.minX || px > b.maxX || py < b.minY || py > b.maxY) return false;
  let inside = false;
  for (let i = 0, n = poly.length, j = n - 1; i < n; j = i++) {
    const xi = poly[i].x, yi = poly[i].y, xj = poly[j].x, yj = poly[j].y;
    if (((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}
function segHitAABB2(ax, ay, bx, by, minX, minY, maxX, maxY) {
  let t0 = 0, t1 = 1; const dx = bx - ax, dy = by - ay;
  if (Math.abs(dx) <= 1e-8) { if (ax < minX || ax > maxX) return false; }
  else { let r1 = (minX - ax) / dx, r2 = (maxX - ax) / dx; if (r1 > r2) { const t = r1; r1 = r2; r2 = t; } if (r1 > t0) t0 = r1; if (r2 < t1) t1 = r2; if (t0 > t1) return false; }
  if (Math.abs(dy) <= 1e-8) { if (ay < minY || ay > maxY) return false; }
  else { let r1 = (minY - ay) / dy, r2 = (maxY - ay) / dy; if (r1 > r2) { const t = r1; r1 = r2; r2 = t; } if (r1 > t0) t0 = r1; if (r2 < t1) t1 = r2; if (t0 > t1) return false; }
  return t0 <= t1;
}
function aabbHitPoly2(lx, ty, rx, by, p) {
  const b = p.bounds; if (rx <= b.minX || lx >= b.maxX || by <= b.minY || ty >= b.maxY) return false;
  const poly = p.polygon;
  if (ptInPoly2(lx, ty, poly, b) || ptInPoly2(rx, ty, poly, b) || ptInPoly2(lx, by, poly, b) || ptInPoly2(rx, by, poly, b) || ptInPoly2((lx + rx) * 0.5, (ty + by) * 0.5, poly, b)) return true;
  for (let i = 0, n = poly.length; i < n; i++) {
    const a = poly[i], c = poly[(i + 1) % n];
    if ((a.x > lx && a.x < rx && a.y > ty && a.y < by) || segHitAABB2(a.x, a.y, c.x, c.y, lx, ty, rx, by)) return true;
  }
  return false;
}
function boxClearOfGeom(geom, lx, ty, rx, by, ignoreRect) {
  const rs = geom.solidRects, ps = geom.polygons;
  for (let i = 0; i < rs.length; i++) {
    const r = rs[i];
    if (r !== ignoreRect && rx > r.minX && lx < r.maxX && by > r.minY && ty < r.maxY) return false;
  }
  for (let i = 0; i < ps.length; i++) if (aabbHitPoly2(lx, ty, rx, by, ps[i])) return false;
  return true;
}
function isHorizExitClear(geom, fromX, toX, topY, botY, ignoreRect = null) {
  if (toX < geom.worldMinX + geom.halfW + 6 || toX > geom.worldMaxX - geom.halfW - 6) return false;
  const hw = geom.halfW - 1, loX = (fromX < toX ? fromX : toX) - hw, hiX = (fromX > toX ? fromX : toX) + hw;
  return boxClearOfGeom(geom, loX, topY + 6, hiX, botY - 6, ignoreRect);
}
function isVerticalClimbOpen(geom, cx, feetY, halfW, targetTopY) {
  const topY = targetTopY < feetY - 120 ? targetTopY : feetY - 120;
  return boxClearOfGeom(geom, cx - halfW + 1, topY, cx + halfW - 1, feetY - 14, null);
}
function isSolidFloorBlockingDown(geom, cx, feetY, halfW, wpX, wpY) {
  if (!geom || wpY <= feetY + 24) return null;
  const rs = geom.solidRects;
  for (let i = 0; i < rs.length; i++) {
    const r = rs[i];
    if (r.w < 40 || r.h > 180) continue;
    if (cx >= r.minX - halfW && cx <= r.maxX + halfW && Math.abs(feetY - r.minY) <= 14 && wpY > r.maxY - 2 && wpX > r.minX - halfW && wpX < r.maxX + halfW) return r;
  }
  return null;
}
function isDropExitSideOpen(geom, cx, r, sideDir, halfW) {
  const exitX = sideDir < 0 ? r.minX - halfW - 24 : r.maxX + halfW + 24;
  if (exitX < geom.worldMinX + halfW + 6 || exitX > geom.worldMaxX - halfW - 6) return false;
  const hTop = r.minY - geom.botHeight + 4, hBot = r.minY - 4;
  const loX = (cx < exitX ? cx : exitX) - halfW + 1, hiX = (cx > exitX ? cx : exitX) + halfW - 1;
  if (!boxClearOfGeom(geom, loX, hTop, hiX, hBot, r)) return false;
  return boxClearOfGeom(geom, exitX - halfW + 1, hTop, exitX + halfW - 1, r.maxY + 24, r);
}
function probeGeomOverhead(geom, cx, headY, halfW, goalY, wpX, brain) {
  const o = _geomOvScratch; o.blocked = false; o.ceilY = -Infinity; o.dir = 0; o.exitX = cx;
  if (!geom || goalY >= headY - 24) return o;
  const topLim = Math.max(headY - 260, goalY - 12), rs = geom.solidRects, ps = geom.polygons;
  for (let i = 0; i < rs.length; i++) {
    const r = rs[i];
    if (cx + halfW - 1 > r.minX && cx - halfW + 1 < r.maxX && r.minY < headY - 4 && r.maxY <= headY + 14 && r.maxY >= topLim && r.maxY > o.ceilY) {
      o.blocked = true; o.ceilY = r.maxY; o.minX = r.minX; o.maxX = r.maxX; o.topY = r.minY;
    }
  }
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i], b = p.bounds;
    if (cx + halfW - 1 <= b.minX || cx - halfW + 1 >= b.maxX || b.minY >= headY - 4 || b.maxY < topLim) continue;
    const poly = p.polygon; let pCeil = -Infinity, pMinY = Infinity;
    for (let k = 0, n = poly.length; k < n; k++) {
      const a = poly[k], c = poly[(k + 1) % n], eMinX = a.x < c.x ? a.x : c.x, eMaxX = a.x > c.x ? a.x : c.x;
      if (cx + halfW - 1 < eMinX || cx - halfW + 1 > eMaxX) continue;
      const dx = c.x - a.x, t = Math.abs(dx) <= 1e-5 ? 0.5 : (cx < eMinX ? 0 : (cx > eMaxX ? 1 : (cx - a.x) / dx));
      const ey = a.y + (c.y - a.y) * (t < 0 ? 0 : (t > 1 ? 1 : t));
      if (ey < pMinY) pMinY = ey; if (ey > pCeil) pCeil = ey;
    }
    if (pMinY < headY - 4 && pCeil <= headY + 14 && pCeil >= topLim && pCeil > o.ceilY) {
      o.blocked = true; o.ceilY = pCeil; o.minX = b.minX; o.maxX = b.maxX; o.topY = b.minY;
    }
  }
  if (!o.blocked || headY - o.ceilY >= 115) { o.blocked = false; return o; }
  const minBX = geom.worldMinX + halfW + 12, maxBX = geom.worldMaxX - halfW - 12;
  const lX = o.minX - halfW - 22, rX = o.maxX + halfW + 22, botY = headY + geom.botHeight;
  const lOk = lX >= minBX && isHorizExitClear(geom, cx, lX, headY, botY);
  const rOk = rX <= maxBX && isHorizExitClear(geom, cx, rX, headY, botY);
  const lUp = lOk && isVerticalClimbOpen(geom, lX, botY, halfW, o.topY);
  const rUp = rOk && isVerticalClimbOpen(geom, rX, botY, halfW, o.topY);
  const dL = Math.abs(cx - lX), dR = Math.abs(rX - cx), hDir = (brain && brain.navOvTimer > 0) ? brain.navOvDir : 0;
  if (lUp && !rUp) o.dir = -1;
  else if (rUp && !lUp) o.dir = 1;
  else if (lOk && !rOk) o.dir = -1;
  else if (rOk && !lOk) o.dir = 1;
  else if (hDir !== 0 && ((hDir < 0 && lOk) || (hDir > 0 && rOk))) o.dir = hDir;
  else if (!lOk && !rOk) o.dir = cx < (geom.worldMinX + geom.worldMaxX) * 0.5 ? 1 : -1;
  else o.dir = Math.abs(dL - dR) < 56 ? (wpX < cx ? -1 : 1) : (dL <= dR ? -1 : 1);
  const rawX = o.dir < 0 ? lX : rX;
  o.exitX = rawX < minBX ? minBX : (rawX > maxBX ? maxBX : rawX);
  return o;
}
function findSolidPlatformExitX(geom, cx, feetY, halfW, wpX, brain) {
  if (!geom) return cx;
  const rs = geom.solidRects;
  for (let i = 0; i < rs.length; i++) {
    const r = rs[i];
    if (cx < r.minX - halfW || cx > r.maxX + halfW || Math.abs(feetY - r.minY) > 12 || r.w < 40 || r.h > 180) continue;
    const lX = r.minX - halfW - 24, rX = r.maxX + halfW + 24;
    const lOk = isDropExitSideOpen(geom, cx, r, -1, halfW), rOk = isDropExitSideOpen(geom, cx, r, 1, halfW);
    if (!lOk && !rOk) return cx;
    let dir = 0;
    if (lOk && !rOk) dir = -1;
    else if (rOk && !lOk) dir = 1;
    else if (brain && brain.navDropExitRectMinX === r.minX && brain.navDropExitDir !== 0) dir = brain.navDropExitDir;
    else { const dL = Math.abs(cx - lX), dR = Math.abs(rX - cx); dir = Math.abs(dL - dR) < 56 ? (wpX < cx ? -1 : 1) : (dL <= dR ? -1 : 1); }
    if (brain) { brain.navDropExitDir = dir; brain.navDropExitRectMinX = r.minX; }
    return dir < 0 ? lX : rX;
  }
  return cx;
}

function clearStepResult(out) {
  out.active = false; out.mode = 0; out.edgeType = 0; out.targetX = 0; out.targetY = 0; out.goalX = 0; out.goalY = 0;
  out.isPortal = false; out.wantsJump = false; out.wantsDrop = false; out.wantsFly = false; out.wantsTurbo = false; out.flyVecX = 0; out.flyVecY = 0;
  return out;
}

export function ensureBotNavState(brain) {
  if (!brain) return null;
  if (!brain.navInitialized) {
    brain.navInitialized = true; brain.navPathNodes = new Int32Array(NAV_PATH_CAPACITY);
    brain.navBanFrom = new Int16Array(NAV_BAN_CAP); brain.navBanFrom.fill(-1);
    brain.navBanTo = new Int16Array(NAV_BAN_CAP); brain.navBanTo.fill(-1);
    brain.navBanUntil = new Int32Array(NAV_BAN_CAP); brain.navBanCursor = 0;
    brain.navPathLen = 0; brain.navPathCursor = 0; brain.navGoalX = 0; brain.navGoalY = 0; brain.navRepathTimer = 0;
    brain.navActive = false; brain.navMode = 0; brain.navEdgeType = 0; brain.navWaypointX = 0; brain.navWaypointY = 0;
    brain.navWaypointIsPortal = false; brain.navWaypointStuckFrames = 0; brain.navWaypointBestDist = Infinity;
    brain.navEdgeStallFrames = 0; brain.navEdgeStallFrom = -1; brain.navEdgeStallTo = -1; brain.navEdgeStallBestDist = Infinity;
    brain.navPatrolNode = -1; brain.navPatrolStallFrames = 0; brain.navPatrolBestDist = Infinity; brain.navBorderPinFrames = 0;
    brain.navFuelRest = false; brain.navWantsFly = false; brain.navWantsJump = false; brain.navWantsDrop = false; brain.navWantsTurbo = false;
  brain.navFuelRestFrames = 0; brain.navFuelRestAirFrames = 0; brain.navFuelRestStartFuel = 0; brain.navFuelRestCooldown = 0; brain.navIdleGoalAborted = false;
    brain.navFlyVecX = 0; brain.navFlyVecY = 0; brain.navLastGraphVersion = -1;
    brain.navOvTimer = 0; brain.navOvDir = 0; brain.navOvExitX = 0; brain.navOvMinX = 0; brain.navOvMaxX = 0; brain.navOvTopY = 0;
    brain.navDropExitDir = 0; brain.navDropExitRectMinX = -99999;
    brain.navAnchorX = 0; brain.navAnchorY = 0; brain.navAnchorFrames = 0; brain.navTrapCount = 0; brain.navForcePatrolUntil = 0;
    brain.navShaftAnchorX = 0; brain.navShaftFrames = 0; brain.navShaftMinY = 0; brain.navShaftMaxY = 0;
  }
  return brain;
}
export function resetBotNavState(brain) {
  if (!brain) return;
  if (!brain.navInitialized) { ensureBotNavState(brain); return; }
  brain.navBanFrom.fill(-1); brain.navBanTo.fill(-1); brain.navBanUntil.fill(0); brain.navBanCursor = 0;
  brain.navPathLen = 0; brain.navPathCursor = 0; brain.navGoalX = 0; brain.navGoalY = 0; brain.navRepathTimer = 0;
  brain.navActive = false; brain.navMode = 0; brain.navEdgeType = 0; brain.navWaypointX = 0; brain.navWaypointY = 0;
  brain.navWaypointIsPortal = false; brain.navWaypointStuckFrames = 0; brain.navWaypointBestDist = Infinity;
  brain.navEdgeStallFrames = 0; brain.navEdgeStallFrom = -1; brain.navEdgeStallTo = -1; brain.navEdgeStallBestDist = Infinity;
  brain.navPatrolNode = -1; brain.navPatrolStallFrames = 0; brain.navPatrolBestDist = Infinity; brain.navBorderPinFrames = 0;
  brain.navFuelRest = false; brain.navWantsFly = false; brain.navWantsJump = false; brain.navWantsDrop = false; brain.navWantsTurbo = false;
  brain.navFuelRestFrames = 0; brain.navFuelRestAirFrames = 0; brain.navFuelRestStartFuel = 0; brain.navFuelRestCooldown = 0; brain.navIdleGoalAborted = false;
  brain.navFlyVecX = 0; brain.navFlyVecY = 0;
  brain.navOvTimer = 0; brain.navOvDir = 0; brain.navOvExitX = 0; brain.navOvMinX = 0; brain.navOvMaxX = 0; brain.navOvTopY = 0;
  brain.navDropExitDir = 0; brain.navDropExitRectMinX = -99999;
  brain.navAnchorX = 0; brain.navAnchorY = 0; brain.navAnchorFrames = 0; brain.navTrapCount = 0; brain.navForcePatrolUntil = 0;
  brain.navShaftAnchorX = 0; brain.navShaftFrames = 0; brain.navShaftMinY = 0; brain.navShaftMaxY = 0;
}
function banNavEdge(brain, fromNode, toNode, frameCounter) {
  const c = brain.navBanCursor % NAV_BAN_CAP;
  brain.navBanFrom[c] = fromNode === toNode ? -1 : fromNode;
  brain.navBanTo[c] = toNode;
  brain.navBanUntil[c] = (frameCounter | 0) + BAN_DURATION_FRAMES;
  brain.navBanCursor = (c + 1) % NAV_BAN_CAP;
}
function countActiveBans(brain, frameCounter) {
  const until = brain.navBanUntil; let cnt = 0;
  for (let i = 0; i < NAV_BAN_CAP; i++) if (until[i] > frameCounter) cnt++;
  return cnt;
}

export function invalidateArenaNavGraphCache() {
  _cachedGraph = null;
  _cachedArenaId = '';
  _cachedGeomSig = 0;
  _cachedPlatLen = -1;
  _cachedSolidLen = -1;
  _cachedPolyLen = -1;
  _lastRebuildFrame = -9999;
  _lastSigCheckFrame = -9999;
  _lastHazardSyncFrame = -9999;
  _lastHazardSig = 0;
  _lastHazardGraphVersion = -1;
  _hadDynamicHazards = false;
  _astarBudgetFrame = -9999;
  _astarBudgetUsed = 0;
  _lastFrameAstarCount = 0;
}

function hashMix(h, v) {
  h ^= (v | 0);
  return Math.imul(h, 16777619) | 0;
}

function computeGeometrySignature(navCtx) {
  let h = 0x811c9dc5 | 0;
  h = hashMix(h, (navCtx.worldWidth || 0) | 0);
  h = hashMix(h, (navCtx.worldHeight || 0) | 0);
  h = hashMix(h, (navCtx.worldMinY || 0) | 0);
  const plats = navCtx.platforms;
  if (Array.isArray(plats)) {
    const pLen = plats.length;
    h = hashMix(h, pLen);
    for (let i = 0; i < pLen; i++) {
      const p = plats[i];
      if (!p || p.isDynamicDebris || p.excludeFromNavGraph) continue;
      const aliveBit = (p.solid === false || p.intact === false || p.blocksMovement === false || (typeof p.hp === 'number' && p.hp <= 0)) ? 0 : 1;
      if (p.planetoidId) {
        // Rotating ARENA_4 planetoids share static angle===0 NavGraph parity; skip float bounds jitter
        h = hashMix(h, aliveBit);
        continue;
      }
      h = hashMix(h, (p.x || 0) | 0);
      h = hashMix(h, (p.y || 0) | 0);
      h = hashMix(h, ((p.w ?? p.width ?? 0) | 0));
      h = hashMix(h, ((p.h ?? p.height ?? p.thickness ?? 0) | 0));
      h = hashMix(h, aliveBit);
    }
  }
  const solids = navCtx.solidRects;
  if (Array.isArray(solids)) {
    h = hashMix(h, solids.length);
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (!s || s.exploded || s.solid === false) continue;
      h = hashMix(h, (s.x || 0) | 0);
      h = hashMix(h, (s.y || 0) | 0);
    }
  }
  const polys = navCtx.polygons;
  if (Array.isArray(polys)) {
    h = hashMix(h, polys.length);
  }
  return h;
}

export function ensureArenaNavGraph(navCtx) {
  if (!navCtx) return null;
  const arenaId = navCtx.arenaId || 'unknown';
  const frameCounter = navCtx.frameCounter | 0;
  const platLen = Array.isArray(navCtx.platforms) ? navCtx.platforms.length : 0;
  const solidLen = Array.isArray(navCtx.solidRects) ? navCtx.solidRects.length : 0;
  const polyLen = Array.isArray(navCtx.polygons) ? navCtx.polygons.length : 0;
  const arenaChanged = arenaId !== _cachedArenaId;

  // Avoid scanning all platforms/solids 5x inside the same game tick when nothing resized
  if (
    !arenaChanged &&
    _cachedGraph !== null &&
    _lastSigCheckFrame === frameCounter &&
    platLen === _cachedPlatLen &&
    solidLen === _cachedSolidLen &&
    polyLen === _cachedPolyLen
  ) {
    return _cachedGraph;
  }
  _lastSigCheckFrame = frameCounter;

  const geomSig = computeGeometrySignature(navCtx);
  const geomChanged = (geomSig !== _cachedGeomSig || platLen !== _cachedPlatLen || solidLen !== _cachedSolidLen || polyLen !== _cachedPolyLen);

  if (!arenaChanged && !geomChanged) {
    return _cachedGraph;
  }
  if (!arenaChanged && (frameCounter - _lastRebuildFrame) >= 0 && (frameCounter - _lastRebuildFrame) < REBUILD_COOLDOWN_FRAMES) {
    return _cachedGraph;
  }

  _cachedArenaId = arenaId;
  _cachedGeomSig = geomSig;
  _cachedPlatLen = platLen;
  _cachedSolidLen = solidLen;
  _cachedPolyLen = polyLen;
  _lastRebuildFrame = frameCounter;

  _snapshotScratch.arenaId = arenaId;
  _snapshotScratch.worldMinX = typeof navCtx.worldMinX === 'number' ? navCtx.worldMinX : 0;
  _snapshotScratch.worldWidth = typeof navCtx.worldWidth === 'number' ? navCtx.worldWidth : 4000;
  _snapshotScratch.worldMinY = typeof navCtx.worldMinY === 'number' ? navCtx.worldMinY : 0;
  _snapshotScratch.worldHeight = typeof navCtx.worldHeight === 'number' ? navCtx.worldHeight : 2400;
  _snapshotScratch.killY = typeof navCtx.killY === 'number' ? navCtx.killY : (_snapshotScratch.worldHeight + 200);
  _snapshotScratch.acidY = typeof navCtx.acidY === 'number' ? navCtx.acidY : undefined;
  _snapshotScratch.botWidth = typeof navCtx.botWidth === 'number' ? navCtx.botWidth : 26;
  _snapshotScratch.botHeight = typeof navCtx.botHeight === 'number' ? navCtx.botHeight : 72;
  _snapshotScratch.platforms = Array.isArray(navCtx.platforms) ? navCtx.platforms : null;
  _snapshotScratch.solidRects = Array.isArray(navCtx.solidRects) ? navCtx.solidRects : null;
  _snapshotScratch.polygons = Array.isArray(navCtx.polygons) ? navCtx.polygons : null;

  const built = buildArenaNavGraph(_snapshotScratch);
  if (!built || built.nodeCount < 2) {
    _cachedGraph = null;
    _cachedGraphVersion++;
    _hadDynamicHazards = false;
    return null;
  }
  _cachedGraph = built;
  _cachedGraphVersion++;
  _lastHazardSyncFrame = -9999;
  _lastHazardSig = 0;
  _lastHazardGraphVersion = -1;
  _hadDynamicHazards = false;
  return _cachedGraph;
}

function computeHazardSignature(fires, globs, streams, projs, rockets) {
  let h = 0x811c9dc5 | 0;
  const fLen = Array.isArray(fires) ? fires.length : 0;
  const gLen = Array.isArray(globs) ? globs.length : 0;
  const sLen = Array.isArray(streams) ? streams.length : 0;
  const pLen = Array.isArray(projs) ? projs.length : 0;
  const rLen = Array.isArray(rockets) ? rockets.length : 0;
  h = hashMix(h, fLen);
  h = hashMix(h, gLen);
  h = hashMix(h, sLen);
  h = hashMix(h, pLen);
  h = hashMix(h, rLen);
  if (fLen > 0) {
    const f0 = fires[0];
    const fL = fires[fLen - 1];
    if (f0) { h = hashMix(h, (f0.x || 0) | 0); h = hashMix(h, (f0.life || 0) | 0); }
    if (fL && fL !== f0) { h = hashMix(h, (fL.x || 0) | 0); h = hashMix(h, (fL.life || 0) | 0); }
  }
  if (pLen > 0) {
    const p0 = projs[0];
    const pL = projs[pLen - 1];
    if (p0) { h = hashMix(h, (p0.x || 0) | 0); h = hashMix(h, (p0.y || 0) | 0); }
    if (pL && pL !== p0) { h = hashMix(h, (pL.x || 0) | 0); h = hashMix(h, (pL.y || 0) | 0); }
  }
  if (rLen > 0) {
    const r0 = rockets[0];
    if (r0) { h = hashMix(h, (r0.x || 0) | 0); h = hashMix(h, (r0.y || 0) | 0); }
  }
  return h;
}

function applyProjectilePenaltyList(graph, list) {
  if (!Array.isArray(list) || list.length === 0) return false;
  let added = false;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p || p.detonated || p.state === 'GROUNDED') continue;
    if (typeof p.fuse === 'number') {
      addHazardPenaltyCircle(graph, p.x || 0, p.y || 0, 185, 1100);
      added = true;
      continue;
    }
    const pId = p.id ? String(p.id) : '';
    const isRocket = (p.type === 'ROCKET' || pId.startsWith('rpg_rocket') || (typeof p.motorBurnTime === 'number' && p.motorBurnTime > 0));
    const isMolotov = !isRocket && (p.type === 'MOLOTOV' || pId.startsWith('molotov_') || (typeof p.flameTimer === 'number' && (p.blastRadius || 0) >= 100));
    if (isRocket || isMolotov) {
      addHazardPenaltyCircle(graph, p.x || 0, p.y || 0, (p.blastRadius || 145) + 45, 1100);
      added = true;
    }
  }
  return added;
}

export function syncDynamicNavHazards(graph, navCtx, frameCounter) {
  if (!graph || !navCtx) return;
  const fires = navCtx.activeSurfaceFires;
  const globs = navCtx.activeFuelGlobs;
  const streams = navCtx.activeFlameStreams;
  const projs = navCtx.activeProjectiles;
  const rockets = navCtx.activeRockets;

  const hasAny = (
    (Array.isArray(fires) && fires.length > 0) ||
    (Array.isArray(globs) && globs.length > 0) ||
    (Array.isArray(streams) && streams.length > 0) ||
    (Array.isArray(projs) && projs.length > 0) ||
    (Array.isArray(rockets) && rockets.length > 0)
  );

  if (!hasAny) {
    if (_hadDynamicHazards) {
      resetDynamicPenalties(graph);
      _hadDynamicHazards = false;
      _lastHazardSig = 0;
    }
    _lastHazardSyncFrame = frameCounter;
    _lastHazardGraphVersion = _cachedGraphVersion;
    return;
  }

  const sig = computeHazardSignature(fires, globs, streams, projs, rockets);
  if (_lastHazardSyncFrame === frameCounter && _lastHazardSig === sig && _lastHazardGraphVersion === _cachedGraphVersion) {
    return;
  }
  _lastHazardSyncFrame = frameCounter;
  _lastHazardSig = sig;
  _lastHazardGraphVersion = _cachedGraphVersion;

  resetDynamicPenalties(graph);
  let appliedAny = false;

  if (Array.isArray(fires)) {
    for (let i = 0; i < fires.length; i++) {
      const f = fires[i];
      if (!f || f.dead || f.life <= 0) continue;
      const w = f.width || 34;
      if (Math.abs(f.nx || 0) > 0.55) {
        const halfSpan = w * 0.6;
        const minX = f.nx > 0 ? ((f.x || 0) - 24) : ((f.x || 0) - 68);
        const maxX = f.nx > 0 ? ((f.x || 0) + 68) : ((f.x || 0) + 24);
        addHazardPenaltyBox(graph, minX, (f.y || 0) - halfSpan - 32, maxX, (f.y || 0) + halfSpan + 18, 1200);
      } else {
        const halfW = w * 0.55;
        addHazardPenaltyBox(graph, (f.x || 0) - halfW - 70, (f.y || 0) - 78, (f.x || 0) + halfW + 70, (f.y || 0) + 24, 1400);
      }
      appliedAny = true;
    }
  }

  if (Array.isArray(globs)) {
    for (let i = 0; i < globs.length; i++) {
      const g = globs[i];
      if (!g || g.dead || g.life <= 0) continue;
      addHazardPenaltyCircle(graph, g.x || 0, g.y || 0, (g.radius || 4) + 65, 900);
      appliedAny = true;
    }
  }

  if (Array.isArray(streams)) {
    for (let i = 0; i < streams.length; i++) {
      const s = streams[i];
      if (!s || s.dead || s.life <= 0) continue;
      addHazardPenaltyCircle(graph, s.x || 0, s.y || 0, (s.radius || 18) + 65, 900);
      appliedAny = true;
    }
  }

  if (applyProjectilePenaltyList(graph, projs)) appliedAny = true;
  if (applyProjectilePenaltyList(graph, rockets)) appliedAny = true;
  _hadDynamicHazards = appliedAny;
}

function findEdgeTypeBetween(graph, u, v) {
  if (u < 0 || u >= graph.nodeCount || v < 0 || v >= graph.nodeCount) return NAV_EDGE_TYPE.WALK;
  const startE = graph.edgeOffset[u];
  const endE = graph.edgeOffset[u + 1];
  for (let e = startE; e < endE; e++) {
    if (graph.edgeTo[e] === v) return graph.edgeType[e];
  }
  const dx = Math.abs(graph.nodeX[v] - graph.nodeX[u]);
  const dy = graph.nodeY[v] - graph.nodeY[u];
  if (dy > 45) return NAV_EDGE_TYPE.DROP;
  if (dy < -120) return NAV_EDGE_TYPE.FLY;
  if (dy < -36 || dx > 190) return NAV_EDGE_TYPE.JUMP;
  return NAV_EDGE_TYPE.WALK;
}

function computePath(graph, brain, botCenterX, botBottomY, goalX, goalY, goalNode, allowFly, frameCounter) {
  const prevCur = brain.navPathCursor < brain.navPathLen ? brain.navPathCursor : -1;
  const prevWp = prevCur >= 0 ? brain.navPathNodes[prevCur] : -1;
  const prevFrom = prevCur > 0 ? brain.navPathNodes[prevCur - 1] : prevWp;
  const hasBans = countActiveBans(brain, frameCounter) > 0;
  _pathOptsScratch.avoidHazards = true; _pathOptsScratch.allowFly = !!allowFly; _pathOptsScratch.flyCostScale = 1.0;
  _pathOptsScratch.startNode = -1; _pathOptsScratch.goalNode = goalNode; _pathOptsScratch.outMeta = _pathMetaScratch;
  _pathOptsScratch.banFrom = hasBans ? brain.navBanFrom : null; _pathOptsScratch.banTo = hasBans ? brain.navBanTo : null;
  _pathOptsScratch.banUntil = hasBans ? brain.navBanUntil : null; _pathOptsScratch.banTick = frameCounter | 0; _pathOptsScratch.banCount = hasBans ? NAV_BAN_CAP : 0;
  const heatBuf = brain._navHeatBuf || null, heatW = heatBuf ? (brain._navHeatWeight || 0) : 0;
  let len = findNavPath(graph, botCenterX, botBottomY, goalX, goalY, brain.navPathNodes, NAV_PATH_CAPACITY, _pathOptsScratch, heatBuf, heatW);
  if ((len <= 0 || !_pathMetaScratch.found) && hasBans && brain.navMode !== NAV_MODE.PATROL) {
    _pathOptsScratch.banCount = 0;
    len = findNavPath(graph, botCenterX, botBottomY, goalX, goalY, brain.navPathNodes, NAV_PATH_CAPACITY, _pathOptsScratch, heatBuf, heatW);
  }
  if (len <= 0 || !_pathMetaScratch.found) { brain.navPathLen = 0; brain.navPathCursor = 0; return false; }
  if (brain.navMode === NAV_MODE.PATROL && _pathMetaScratch.usedHazardFallback) { brain.navPathLen = 0; brain.navPathCursor = 0; return false; }
  const nextCur = len >= 2 ? 1 : 0, nextWp = brain.navPathNodes[nextCur], nextFrom = nextCur > 0 ? brain.navPathNodes[nextCur - 1] : nextWp;
  const sameEdge = (prevWp === nextWp && prevFrom === nextFrom);
  brain.navPathLen = len; brain.navPathCursor = nextCur; brain.navGoalX = _pathMetaScratch.goalX; brain.navGoalY = _pathMetaScratch.goalY;
  if (!sameEdge) { brain.navWaypointBestDist = Infinity; brain.navWaypointStuckFrames = 0; }
  return true;
}

function deactivateNav(brain) {
  brain.navActive = false; brain.navMode = NAV_MODE.NONE;
  brain.navWantsFly = false; brain.navWantsJump = false; brain.navWantsDrop = false; brain.navWantsTurbo = false;
  brain.navFlyVecX = 0; brain.navFlyVecY = 0; brain.navOvTimer = 0; brain.navOvDir = 0;
  return clearStepResult(_stepResultScratch);
}

export function updateBotNavRunner(botTarget, brain, navCtx, intent) {
  if (!botTarget || !brain || !navCtx || !intent) {
    return clearStepResult(_stepResultScratch);
  }
  ensureBotNavState(brain);
  if (intent.mode === NAV_MODE.NONE) {
    return deactivateNav(brain);
  }

  const graph = ensureArenaNavGraph(navCtx);
  if (!graph) {
    return deactivateNav(brain);
  }

  const frameCounter = intent.frameCounter | 0;
  beginFrameAstarBudget(frameCounter);
  syncDynamicNavHazards(graph, navCtx, frameCounter);

  const botW = botTarget.w || 24;
  const botH = botTarget.h || 70;
  const botCenterX = botTarget.x + botW * 0.5;
  const botBottomY = botTarget.y + botH;
  const botIndex = intent.botIndex | 0;
  const hasJetpack = !!intent.hasJetpack;
  const mode = (intent.mode === NAV_MODE.PURSUIT && frameCounter < (brain.navForcePatrolUntil || 0)) ? NAV_MODE.PATROL : intent.mode;

  if (brain.navLastGraphVersion !== _cachedGraphVersion) {
    brain.navLastGraphVersion = _cachedGraphVersion;
    brain.navPathLen = 0;
    brain.navPathCursor = 0;
    brain.navPatrolNode = -1;
    // Phase-stagger initial repath across bots to avoid simultaneous startup bursts
    brain.navRepathTimer = Math.abs(botIndex) % 5;
  }

  if (brain.navMode !== mode) {
    brain.navMode = mode;
    brain.navPathLen = 0;
    brain.navPathCursor = 0;
    brain.navRepathTimer = 0;
    brain.navWaypointStuckFrames = 0;
    brain.navWaypointBestDist = Infinity;
  }

  if (brain.navRepathTimer > 0) brain.navRepathTimer--;

  const nodeX = graph.nodeX;
  const nodeY = graph.nodeY;
  const nodeType = graph.nodeType;
  const nodePenalty = graph.nodePenalty;

  let pathOk = brain.navPathLen > 0 && brain.navPathCursor < brain.navPathLen;
  let deferredByBudget = false;

  if (mode === NAV_MODE.FIRE_ESCAPE) {
    const curGoalIdx = pathOk ? brain.navPathNodes[brain.navPathLen - 1] : -1;
    const goalBad = curGoalIdx < 0 || curGoalIdx >= graph.nodeCount || nodePenalty[curGoalIdx] > 0;
    if (!pathOk || goalBad || brain.navRepathTimer <= 0 || brain.navWaypointStuckFrames > 30) {
      if (tryConsumeAstarBudget(frameCounter)) {
        const esc = findSafeEscapeNode(graph, botCenterX, botBottomY, 150, _escapeScratch);
        if (esc && esc.found && esc.nodeIndex >= 0) { pathOk = computePath(graph, brain, botCenterX, botBottomY, esc.x, esc.y, esc.nodeIndex, hasJetpack, frameCounter); brain.navRepathTimer = 14 + (Math.abs(botIndex) % 4); }
        else return deactivateNav(brain);
      } else { deferredByBudget = true; brain.navRepathTimer = 0; }
    }
  } else if (mode === NAV_MODE.PATROL) {
    let pIdx = brain.navPatrolNode;
    let needNewPatrol = (pIdx < 0 || pIdx >= graph.nodeCount || nodePenalty[pIdx] > 0);
    if (!needNewPatrol) {
      const pDist = Math.sqrt((nodeX[pIdx] - botCenterX) ** 2 + (nodeY[pIdx] - botBottomY) ** 2);
      if (pDist < 65) needNewPatrol = true;
      else if (pDist < brain.navPatrolBestDist - 22) { brain.navPatrolBestDist = pDist; brain.navPatrolStallFrames = 0; }
      else if (++brain.navPatrolStallFrames >= 100) needNewPatrol = true;
    }
    if (needNewPatrol) {
      pIdx = getPatrolTargetNode(graph, botCenterX, botBottomY, botIndex, brain.navPatrolNode, 380);
      brain.navPatrolNode = pIdx; brain.navPatrolStallFrames = 0;
      brain.navPatrolBestDist = pIdx >= 0 ? Math.sqrt((nodeX[pIdx] - botCenterX) ** 2 + (nodeY[pIdx] - botBottomY) ** 2) : Infinity;
      brain.navRepathTimer = 0; brain.navEdgeStallFrames = 0; pathOk = false;
    }
    if (pIdx >= 0 && (!pathOk || brain.navRepathTimer <= 0 || brain.navWaypointStuckFrames > 55)) {
      if (tryConsumeAstarBudget(frameCounter)) {
        pathOk = computePath(graph, brain, botCenterX, botBottomY, nodeX[pIdx], nodeY[pIdx], pIdx, hasJetpack, frameCounter);
        if (!pathOk) { brain.navPatrolNode = -1; brain.navRepathTimer = 0; }
        else brain.navRepathTimer = 26 + (Math.abs(botIndex) % 5) * 3;
      } else { deferredByBudget = true; brain.navRepathTimer = 0; }
    }
  } else {
    const gX = intent.goalX, gY = intent.goalY, gdx = gX - brain.navGoalX, gdy = gY - brain.navGoalY, goalShift = Math.sqrt(gdx * gdx + gdy * gdy);
    if (!pathOk || brain.navRepathTimer <= 0 || goalShift > 140 || brain.navWaypointStuckFrames > 55) {
      if (tryConsumeAstarBudget(frameCounter)) {
        pathOk = computePath(graph, brain, botCenterX, botBottomY, gX, gY, -1, hasJetpack, frameCounter);
        if (!pathOk) {
          const escP = getPatrolTargetNode(graph, botCenterX, botBottomY, botIndex, -1, 260);
          if (escP >= 0) pathOk = computePath(graph, brain, botCenterX, botBottomY, nodeX[escP], nodeY[escP], escP, hasJetpack, frameCounter);
          if (pathOk) { brain.navPatrolNode = escP; brain.navForcePatrolUntil = frameCounter + 120; }
        }
        brain.navRepathTimer = 22 + (Math.abs(botIndex) % 5) * 2;
      } else { deferredByBudget = true; brain.navRepathTimer = 0; }
    }
  }

  if (!pathOk || brain.navPathLen <= 0) {
    if (deferredByBudget) {
      brain.navActive = false; brain.navWantsFly = false; brain.navWantsJump = false; brain.navWantsDrop = false; brain.navWantsTurbo = false; brain.navFlyVecX = 0; brain.navFlyVecY = 0; brain.navOvTimer = 0; brain.navOvDir = 0;
      return clearStepResult(_stepResultScratch);
    }
    if (mode !== NAV_MODE.FIRE_ESCAPE) {
      brain.navForcePatrolUntil = frameCounter + 120; brain.navPatrolNode = -1; brain.navRepathTimer = 0;
    }
    return deactivateNav(brain);
  }

  const isAirborneInit = !botTarget.onGround || !!botTarget.isJumping;
  // Advance cursor through reached waypoints (never skip portal over solid floor blocking downward next node)
  while (brain.navPathCursor < brain.navPathLen) {
    const wpNode = brain.navPathNodes[brain.navPathCursor];
    const wx = nodeX[wpNode], wy = nodeY[wpNode], isP = nodeType[wpNode] === NAV_NODE_TYPE.AIR_PORTAL;
    const dx = wx - botCenterX, dy = wy - botBottomY, dist = Math.sqrt(dx * dx + dy * dy);
    let reached = isP ? (dist < 72) : (Math.abs(dx) < 48 && Math.abs(dy) < 62);
    if (reached && isP && !isAirborneInit && brain.navPathCursor + 1 < brain.navPathLen) {
      const nextN = brain.navPathNodes[brain.navPathCursor + 1];
      if (isSolidFloorBlockingDown(graph._geom, botCenterX, botBottomY, graph.halfW, nodeX[nextN], nodeY[nextN])) reached = dist < 24;
    }
    if (reached && brain.navPathCursor + 1 < brain.navPathLen) {
      brain.navPathCursor++; brain.navWaypointBestDist = Infinity; brain.navWaypointStuckFrames = 0; brain.navEdgeStallFrames = 0; continue;
    }
    break;
  }

  const cursor = brain.navPathCursor < brain.navPathLen ? brain.navPathCursor : (brain.navPathLen - 1);
  const wpNode = brain.navPathNodes[cursor], prevNode = cursor > 0 ? brain.navPathNodes[cursor - 1] : wpNode;
  if ((mode === NAV_MODE.PATROL && nodePenalty[wpNode] > 0) || (mode === NAV_MODE.PURSUIT && nodePenalty[wpNode] >= 1200)) { brain.navPatrolNode = -1; brain.navPathLen = 0; brain.navRepathTimer = 0; if (mode === NAV_MODE.PURSUIT) brain.navForcePatrolUntil = frameCounter + 120; return deactivateNav(brain); }
  const wpX = nodeX[wpNode], wpY = nodeY[wpNode], isPortal = nodeType[wpNode] === NAV_NODE_TYPE.AIR_PORTAL;
  const dx = wpX - botCenterX, dy = wpY - botBottomY, dist = Math.sqrt(dx * dx + dy * dy);

  if (dist < brain.navWaypointBestDist - 12) { brain.navWaypointBestDist = dist; brain.navWaypointStuckFrames = 0; }
  else brain.navWaypointStuckFrames++;
  if (brain.navEdgeStallFrom !== prevNode || brain.navEdgeStallTo !== wpNode) {
    brain.navEdgeStallFrom = prevNode; brain.navEdgeStallTo = wpNode; brain.navEdgeStallBestDist = dist; brain.navEdgeStallFrames = 0;
  } else if (dist < brain.navEdgeStallBestDist - 12) { brain.navEdgeStallBestDist = dist; brain.navEdgeStallFrames = 0; }
  else {
    brain.navEdgeStallFrames++;
    const idleFinalWp = (mode === NAV_MODE.PURSUIT && !intent.hasLos && !intent.inMeleeOrDodge && brain.navPathLen <= 1 && dist <= 40);
    if (idleFinalWp && brain.navEdgeStallFrames >= 24) {
      banNavEdge(brain, prevNode, wpNode, frameCounter);
      brain.navForcePatrolUntil = frameCounter + 210; brain.navIdleGoalAborted = true;
      brain.navPatrolNode = getPatrolTargetNode(graph, botCenterX, botBottomY, botIndex, wpNode, 420);
      brain.navPatrolStallFrames = 0;
      brain.navPatrolBestDist = brain.navPatrolNode >= 0 ? Math.sqrt((nodeX[brain.navPatrolNode] - botCenterX) ** 2 + (nodeY[brain.navPatrolNode] - botBottomY) ** 2) : Infinity;
      brain.navEdgeStallFrames = 0; brain.navEdgeStallFrom = -1; brain.navEdgeStallTo = -1; brain.navEdgeStallBestDist = Infinity;
      brain.navPathLen = 0; brain.navPathCursor = 0; brain.navRepathTimer = 0; brain.navWaypointStuckFrames = 0;
    } else if (brain.navEdgeStallFrames >= STALL_BAN_THRESHOLD && (prevNode !== wpNode || dist > 36)) {
      banNavEdge(brain, prevNode, wpNode, frameCounter);
      brain.navEdgeStallFrames = 0; brain.navEdgeStallFrom = -1; brain.navEdgeStallTo = -1; brain.navEdgeStallBestDist = Infinity;
      brain.navPathLen = 0; brain.navPathCursor = 0; brain.navRepathTimer = 0; brain.navWaypointStuckFrames = 0;
      if (mode === NAV_MODE.PATROL && wpNode === brain.navPatrolNode) brain.navPatrolNode = -1;
    }
  }
  const trackTrap = (!intent.hasLos && !intent.inMeleeOrDodge && mode !== NAV_MODE.FIRE_ESCAPE && (prevNode !== wpNode || dist > 36));
  const ancDx = Math.abs(botCenterX - brain.navAnchorX), ancDy = Math.abs(botBottomY - brain.navAnchorY);
  if (!trackTrap) { brain.navAnchorFrames = 0; brain.navTrapCount = 0; }
  else if (brain.navAnchorFrames === 0 || ancDx > 150 || ancDy > 150) {
    if (brain.navAnchorFrames > 0) brain.navTrapCount = 0;
    brain.navAnchorX = botCenterX; brain.navAnchorY = botBottomY; brain.navAnchorFrames = 1;
  } else if (++brain.navAnchorFrames >= 120) {
    banNavEdge(brain, prevNode, wpNode, frameCounter);
    brain.navTrapCount = (brain.navTrapCount || 0) + 1;
    if (brain.navTrapCount >= 2 || mode === NAV_MODE.PATROL) {
      brain.navForcePatrolUntil = frameCounter + 210;
      brain.navPatrolNode = getPatrolTargetNode(graph, botCenterX, botBottomY, botIndex, wpNode, 420);
      brain.navPatrolStallFrames = 0;
      brain.navPatrolBestDist = brain.navPatrolNode >= 0 ? Math.sqrt((nodeX[brain.navPatrolNode] - botCenterX) ** 2 + (nodeY[brain.navPatrolNode] - botBottomY) ** 2) : Infinity;
    }
    brain.navDropExitDir = 0; brain.navDropExitRectMinX = -99999; brain.navOvTimer = 0; brain.navOvDir = 0; brain.unstuckActionTimer = 0;
    brain.navEdgeStallFrames = 0; brain.navEdgeStallFrom = -1; brain.navEdgeStallTo = -1; brain.navEdgeStallBestDist = Infinity;
    brain.navPathLen = 0; brain.navPathCursor = 0; brain.navRepathTimer = 0; brain.navWaypointStuckFrames = 0;
    brain.navAnchorX = botCenterX; brain.navAnchorY = botBottomY; brain.navAnchorFrames = 1;
  }

  let edgeType = cursor > 0 ? findEdgeTypeBetween(graph, prevNode, wpNode) : NAV_EDGE_TYPE.WALK;
  if (mode === NAV_MODE.PURSUIT && brain.navPathLen === 1 && (intent.goalY - botBottomY) > 70 && intent.onOneWay) edgeType = NAV_EDGE_TYPE.DROP;
  else if (edgeType !== NAV_EDGE_TYPE.FLY && dy < -120 && hasJetpack) edgeType = NAV_EDGE_TYPE.FLY;
  else if (edgeType === NAV_EDGE_TYPE.WALK && dy < -42 && Math.abs(dx) < 260) edgeType = NAV_EDGE_TYPE.JUMP;

  const jetMax = botTarget.jetMax || 144;
  const fuelRatio = jetMax > 0 ? ((botTarget.jetFuel || 0) / jetMax) : 0;
  const isAirborne = !botTarget.onGround || !!botTarget.isJumping;

  const curFuel = botTarget.jetFuel || 0;
  const climbDy = (hasJetpack && edgeType === NAV_EDGE_TYPE.FLY && wpY < botTarget.y) ? (botTarget.y - wpY) : 0;
  const reqFuel = climbDy > 220 ? Math.min(0.90, 0.36 + (climbDy - 220) * 0.00108) : 0.36;
  if ((brain.navFuelRestCooldown || 0) > 0) brain.navFuelRestCooldown--;
  if (!brain.navFuelRest) {
    if ((fuelRatio < 0.10 || (climbDy > 220 && fuelRatio < reqFuel * 0.85)) && !isAirborne && intent.safeUnderFeet !== null && (brain.navFuelRestCooldown || 0) <= 0) {
      brain.navFuelRest = true; brain.navFuelRestFrames = 0; brain.navFuelRestAirFrames = 0; brain.navFuelRestStartFuel = curFuel;
    }
  } else if ((!isAirborne && fuelRatio >= reqFuel) || intent.safeUnderFeet === null) {
    brain.navFuelRest = false; brain.navFuelRestFrames = 0; brain.navFuelRestAirFrames = 0;
  } else {
    brain.navFuelRestAirFrames = isAirborne ? ((brain.navFuelRestAirFrames || 0) + 1) : 0;
    if (curFuel >= (brain.navFuelRestStartFuel || 0) + jetMax * 0.05) { brain.navFuelRestStartFuel = curFuel; brain.navFuelRestFrames = 0; }
    else brain.navFuelRestFrames = (brain.navFuelRestFrames || 0) + 1;
    if (brain.navFuelRestAirFrames > 45 || brain.navFuelRestFrames >= 60) {
      brain.navFuelRest = false; brain.navFuelRestFrames = 0; brain.navFuelRestAirFrames = 0; brain.navFuelRestCooldown = 90; brain.navRepathTimer = 0;
    }
  }
  const inShaftClimb = (!intent.hasLos && !brain.navFuelRest && mode !== NAV_MODE.FIRE_ESCAPE && (edgeType === NAV_EDGE_TYPE.FLY || edgeType === NAV_EDGE_TYPE.DROP || (brain.overheadBlocked && isAirborne) || (isAirborne && wpY < botTarget.y - 120)));
  if (!inShaftClimb || brain.navShaftFrames === 0 || Math.abs(botCenterX - brain.navShaftAnchorX) > 125) {
    brain.navShaftAnchorX = botCenterX; brain.navShaftFrames = inShaftClimb ? 1 : 0; brain.navShaftMinY = botBottomY; brain.navShaftMaxY = botBottomY;
  } else {
    if (botBottomY < brain.navShaftMinY) brain.navShaftMinY = botBottomY;
    if (botBottomY > brain.navShaftMaxY) brain.navShaftMaxY = botBottomY;
    const isTallYoYo = (brain.navShaftMaxY - brain.navShaftMinY) >= 160;
    const shaftLimit = (edgeType === NAV_EDGE_TYPE.FLY && wpY < botTarget.y - 200) ? 270 : (isTallYoYo ? 180 : 300);
    if (++brain.navShaftFrames >= shaftLimit) {
      banNavEdge(brain, prevNode, wpNode, frameCounter);
      brain.navForcePatrolUntil = frameCounter + 210; brain.verticalEscapeActive = false; brain.verticalEscapePhase = 'NONE';
      brain.navPatrolNode = getPatrolTargetNode(graph, botCenterX, botBottomY, botIndex, wpNode, 420);
      brain.navPatrolStallFrames = 0; brain.navPathLen = 0; brain.navPathCursor = 0; brain.navRepathTimer = 0; brain.navOvTimer = 0; brain.navOvDir = 0;
      brain.navShaftAnchorX = botCenterX; brain.navShaftFrames = 0; brain.navShaftMinY = botBottomY; brain.navShaftMaxY = botBottomY;
    }
  }

  let targetX = wpX;
  let targetY = wpY - botH;
  let wantsJump = false;
  let wantsDrop = false;
  let wantsFly = false;
  let wantsTurbo = false;
  let flyVecX = 0;
  let flyVecY = 0;

  if (edgeType !== NAV_EDGE_TYPE.DROP || isAirborne || intent.onOneWay) { brain.navDropExitDir = 0; brain.navDropExitRectMinX = -99999; }
  if (edgeType === NAV_EDGE_TYPE.WALK || edgeType === NAV_EDGE_TYPE.DROP) { brain.navOvTimer = 0; brain.navOvDir = 0; }
  else if (edgeType !== NAV_EDGE_TYPE.FLY && (brain.navOvTimer || 0) > 0) brain.navOvTimer--;
  if (edgeType === NAV_EDGE_TYPE.DROP) {
    wantsDrop = true; targetY = (brain.navPathLen === 1 ? intent.goalY : wpY) - botH + 30;
    if (!isAirborne && !intent.onOneWay && nodeType[prevNode] !== NAV_NODE_TYPE.ONE_WAY && (Math.abs(dx) <= 48 || isSolidFloorBlockingDown(graph._geom, botCenterX, botBottomY, graph.halfW, wpX, wpY))) {
      const eX = findSolidPlatformExitX(graph._geom, botCenterX, botBottomY, graph.halfW, wpX, brain);
      if (Math.abs(eX - botCenterX) > 4) { targetX = eX; brain.navRepathTimer = 0; }
    }
  } else if (edgeType === NAV_EDGE_TYPE.JUMP) {
    const ovJ = (wpY < botTarget.y - 24 && !brain.navFuelRest) ? probeGeomOverhead(graph._geom, botCenterX, botTarget.y, graph.halfW, wpY - botH, wpX, brain) : null;
    if (ovJ && ovJ.blocked) { targetX = ovJ.exitX; targetY = botTarget.y; }
    else {
      wantsJump = !isAirborne && dy <= 24 && (Math.abs(dx) < 260 || dy < -28);
      wantsFly = isAirborne && botBottomY > wpY + 12 && (botTarget.vy || 0) > -1.2 && fuelRatio > 0.18 && !brain.navFuelRest;
    }
  } else if (edgeType === NAV_EDGE_TYPE.FLY && !brain.navFuelRest && hasJetpack) {
    const floorBlock = (dy > 24) ? isSolidFloorBlockingDown(graph._geom, botCenterX, botBottomY, graph.halfW, wpX, wpY) : null;
    if (floorBlock) {
      const eX = findSolidPlatformExitX(graph._geom, botCenterX, botBottomY, graph.halfW, wpX, brain);
      wantsDrop = true; wantsJump = false; wantsFly = false; wantsTurbo = false;
      targetX = Math.abs(eX - botCenterX) > 4 ? eX : (wpX < botCenterX ? floorBlock.minX - graph.halfW - 24 : floorBlock.maxX + graph.halfW + 24);
      targetY = wpY - botH + 30;
    } else {
      const needsAscendOv = (wpY < botTarget.y - 24);
      const ov = (mode !== NAV_MODE.FIRE_ESCAPE && needsAscendOv) ? probeGeomOverhead(graph._geom, botCenterX, botTarget.y, graph.halfW, wpY - botH, wpX, brain) : null;
      if (ov && ov.blocked) {
        brain.navOvTimer = 36; brain.navOvDir = ov.dir; brain.navOvExitX = ov.exitX;
        brain.navOvMinX = ov.minX; brain.navOvMaxX = ov.maxX; brain.navOvTopY = ov.topY;
        targetX = ov.exitX; targetY = botTarget.y; wantsJump = false; wantsFly = isAirborne; wantsTurbo = false;
        flyVecX = ov.exitX - botCenterX; flyVecY = 1;
      } else if (mode !== NAV_MODE.FIRE_ESCAPE && needsAscendOv && (brain.navOvTimer || 0) > 0 && isAirborne && botBottomY > brain.navOvTopY + 8 && (brain.navOvDir < 0 ? wpX > brain.navOvMinX - 8 : wpX < brain.navOvMaxX + 8)) {
        brain.navOvTimer--;
        targetX = brain.navOvExitX; wantsJump = false; wantsFly = true; wantsTurbo = false;
        flyVecX = (brain.navOvExitX - botCenterX) * 0.35; flyVecY = -180;
      } else {
        brain.navOvTimer = 0; brain.navOvDir = 0;
        wantsJump = !isAirborne; wantsFly = isAirborne;
        const isTurbo = !!botTarget.isTurboFlying;
        wantsTurbo = isAirborne && (dist > 150 || dy < -140 || mode === NAV_MODE.FIRE_ESCAPE) && fuelRatio >= (isTurbo ? 0.12 : 0.24);
        flyVecX = Math.abs(dx) < 30 && dy < -60 ? dx * 0.35 : dx;
        flyVecY = (wpY - botH * 0.5 - (isPortal ? 0 : 26)) - (botTarget.y + botH * 0.5);
      }
    }
  }

  brain.navActive = true; brain.navEdgeType = edgeType; brain.navWaypointX = wpX; brain.navWaypointY = wpY;
  brain.navWaypointIsPortal = isPortal; brain.navWantsFly = wantsFly; brain.navWantsJump = wantsJump;
  brain.navWantsDrop = wantsDrop; brain.navWantsTurbo = wantsTurbo; brain.navFlyVecX = flyVecX; brain.navFlyVecY = flyVecY;
  const out = _stepResultScratch;
  out.active = true; out.mode = mode; out.edgeType = edgeType; out.targetX = targetX; out.targetY = targetY;
  out.goalX = brain.navGoalX; out.goalY = brain.navGoalY; out.isPortal = isPortal; out.wantsJump = wantsJump;
  out.wantsDrop = wantsDrop; out.wantsFly = wantsFly; out.wantsTurbo = wantsTurbo; out.flyVecX = flyVecX; out.flyVecY = flyVecY;
  return out;
}

export function applyNavControlToKeys(botTarget, bKeys, brain, navStep) {
  if (!botTarget || !bKeys || !brain || !navStep || !navStep.active) return;
  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const dx = navStep.targetX - botCenterX;

  if (brain.navFuelRest) { bKeys.left = false; bKeys.right = false; bKeys.up = false; return; }

  if (Math.abs(dx) <= (navStep.wantsDrop ? 10 : 22)) {
    bKeys.left = false;
    bKeys.right = false;
  } else if (dx > 0) {
    bKeys.right = true;
    bKeys.left = false;
  } else {
    bKeys.left = true;
    bKeys.right = false;
  }

  if (brain.navFuelRest || navStep.wantsDrop) bKeys.up = false;
  else if (navStep.wantsJump && botTarget.onGround && !botTarget.isJumping) bKeys.up = true;
}

export function enforceNavWorldBorderGuard(botTarget, bKeys, brain, worldWidth) {
  if (!botTarget || !bKeys || !brain) return;
  const w = worldWidth || 4000;
  const bW = botTarget.w || 24;
  const bH = botTarget.h || 70;
  const botCenterX = botTarget.x + bW * 0.5;
  const botBottomY = botTarget.y + bH;

  const atLeftWall = botTarget.x <= 42;
  const atRightWall = (botTarget.x + bW) >= (w - 42);
  const pushingLeft = atLeftWall && (bKeys.left || (botTarget.isTurboFlying && (botTarget._botTurboDirX || 0) < -0.25));
  const pushingRight = atRightWall && (bKeys.right || (botTarget.isTurboFlying && (botTarget._botTurboDirX || 0) > 0.25));

  if (!pushingLeft && !pushingRight) {
    brain.navBorderPinFrames = Math.max(0, (brain.navBorderPinFrames || 0) - 2);
    return;
  }

  brain.navBorderPinFrames = (brain.navBorderPinFrames || 0) + 1;
  const inwardDir = pushingLeft ? 1 : -1;
  const wpInward = brain.navActive && ((inwardDir > 0 && brain.navWaypointX > botCenterX + 18) || (inwardDir < 0 && brain.navWaypointX < botCenterX - 18));

  if (!wpInward && brain.navBorderPinFrames <= 12) {
    return;
  }

  if (inwardDir > 0) {
    bKeys.left = false;
    if (botTarget.isTurboFlying && (botTarget._botTurboDirX || 0) < 0) botTarget._botTurboDirX = 0;
  } else {
    bKeys.right = false;
    if (botTarget.isTurboFlying && (botTarget._botTurboDirX || 0) > 0) botTarget._botTurboDirX = 0;
  }

  let steerUp = false;
  if (_cachedGraph && _cachedGraph.nodeCount > 0) {
    _nearestOptsScratch.avoidHazards = true;
    _nearestOptsScratch.strictSafe = true;
    _nearestOptsScratch.maxDist = Infinity;
    _nearestOptsScratch.preferSurface = false;
    _nearestOptsScratch.allowAirPortals = true;
    _nearestOptsScratch.componentId = -1;
    const safeIdx = findNearestNavNode(_cachedGraph, botCenterX + inwardDir * 120, botBottomY, _nearestOptsScratch);
    if (safeIdx >= 0) {
      const sx = _cachedGraph.nodeX[safeIdx];
      const sy = _cachedGraph.nodeY[safeIdx];
      if (sy < botBottomY - 90 && Math.abs(sx - botCenterX) < 110) {
        steerUp = true;
      }
    }
  }

  if (steerUp) {
    bKeys.up = true;
    if (botTarget.isTurboFlying) {
      botTarget._botTurboDirX = inwardDir * 0.25;
      botTarget._botTurboDirY = -0.96;
    }
  } else {
    bKeys.left = inwardDir < 0;
    bKeys.right = inwardDir > 0;
    if (!(brain.state === 'EVADE_HAZARD' && brain.hazardType === 'FIRE')) {
      bKeys.up = false;
    }
    if (botTarget.isTurboFlying) {
      botTarget._botTurboDirX = inwardDir * 0.9;
      botTarget._botTurboDirY = Math.min(0, botTarget._botTurboDirY || -0.2);
    }
  }

  brain.navRepathTimer = 0;
  brain.climbShaftExitActive = false;
  brain.climbPhase = 'NONE';
  brain.edgeCommitTimer = 0;
}
export function getCachedArenaNavGraph() { return _cachedGraph; }
