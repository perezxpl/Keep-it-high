// =========================================================================
// BOTNAVRUNNER.JS - ZERO-ALLOCATION NAVGRAPH CACHE, HAZARD SYNC & RUNNER
// Pure branch module: imports ONLY ./botNavGraph.js (0 SCC cycles).
// ZERO EMOJIS, zero per-tick allocations.
// =========================================================================

import {
  NAV_NODE_TYPE,
  NAV_EDGE_TYPE,
  buildArenaNavGraph,
  resetDynamicPenalties,
  addHazardPenaltyCircle,
  addHazardPenaltyBox,
  findNearestNavNode,
  findNavPath,
  findSafeEscapeNode,
  getPatrolTargetNode
} from './botNavGraph.js';

export const NAV_MODE = Object.freeze({
  NONE: 0,
  PATROL: 1,
  PURSUIT: 2,
  FIRE_ESCAPE: 3
});

const NAV_PATH_CAPACITY = 24;
const REBUILD_COOLDOWN_FRAMES = 20;
const MAX_ASTAR_PER_FRAME = 1;

// Module-level cached arena graph state (zero allocations in tick)
let _cachedGraph = null;
let _cachedArenaId = '';
let _cachedGeomSig = 0;
let _cachedPlatLen = -1;
let _cachedSolidLen = -1;
let _cachedPolyLen = -1;
let _cachedGraphVersion = 0;
let _lastRebuildFrame = -9999;
let _lastSigCheckFrame = -9999;

// Per-frame A* budget guard (strict <= 1 full path search per game tick)
let _astarBudgetFrame = -9999;
let _astarBudgetUsed = 0;
let _lastFrameAstarCount = 0;
let _totalAstarCount = 0;

// Dynamic hazard sync guard (shared across all bots on same frame)
let _lastHazardSyncFrame = -9999;
let _lastHazardSig = 0;
let _lastHazardGraphVersion = -1;
let _hadDynamicHazards = false;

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

// Preallocated scratches
const _snapshotScratch = {
  arenaId: '',
  worldMinX: 0,
  worldWidth: 4000,
  worldMinY: 0,
  worldHeight: 2400,
  killY: 2700,
  acidY: undefined,
  botWidth: 26,
  botHeight: 72,
  platforms: null,
  solidRects: null,
  polygons: null
};

const _pathMetaScratch = {
  found: false,
  nodeCount: 0,
  totalCost: 0,
  startNode: -1,
  goalNode: -1,
  firstEdgeType: -1,
  firstEdgeName: 'NONE',
  nextX: 0,
  nextY: 0,
  goalX: 0,
  goalY: 0,
  usedHazardFallback: false
};

const _pathOptsScratch = {
  avoidHazards: true,
  allowFly: true,
  flyCostScale: 1.0,
  startNode: -1,
  goalNode: -1,
  outMeta: _pathMetaScratch
};

const _escapeScratch = {
  found: false,
  nodeIndex: -1,
  x: 0,
  y: 0,
  edgeType: -1,
  edgeName: 'NONE',
  dist: 0,
  hopCount: 0
};

const _nearestOptsScratch = {
  avoidHazards: true,
  strictSafe: false,
  maxDist: Infinity,
  preferSurface: false,
  allowAirPortals: true,
  componentId: -1
};

const _stepResultScratch = {
  active: false,
  mode: 0,
  edgeType: 0,
  targetX: 0,
  targetY: 0,
  goalX: 0,
  goalY: 0,
  isPortal: false,
  wantsJump: false,
  wantsDrop: false,
  wantsFly: false,
  wantsTurbo: false,
  flyVecX: 0,
  flyVecY: 0
};

const _geomOvScratch = { blocked: false, ceilY: -Infinity, minX: 0, maxX: 0, topY: 0, exitX: 0, dir: 0 };
function isHorizExitClear(geom, fromX, toX, topY, botY) {
  if (toX < geom.worldMinX + geom.halfW + 6 || toX > geom.worldMaxX - geom.halfW - 6) return false;
  const loX = fromX < toX ? fromX : toX, hiX = fromX > toX ? fromX : toX;
  for (let i = 0, rs = geom.solidRects; i < rs.length; i++) {
    const r = rs[i];
    if (r.maxX > loX && r.minX < hiX && r.maxY > topY + 8 && r.minY < botY - 8) return false;
  }
  return true;
}
function probeGeomOverhead(geom, cx, headY, halfW, goalY, wpX) {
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
      if (ey < pMinY) pMinY = ey;
      if (ey > pCeil) pCeil = ey;
    }
    if (pMinY < headY - 4 && pCeil <= headY + 14 && pCeil >= topLim && pCeil > o.ceilY) {
      o.blocked = true; o.ceilY = pCeil; o.minX = b.minX; o.maxX = b.maxX; o.topY = b.minY;
    }
  }
  if (!o.blocked || headY - o.ceilY >= 115) { o.blocked = false; return o; }
  const lX = o.minX - halfW - 22, rX = o.maxX + halfW + 22, botY = headY + geom.botHeight;
  const lOk = isHorizExitClear(geom, cx, lX, headY, botY), rOk = isHorizExitClear(geom, cx, rX, headY, botY);
  const dL = Math.abs(cx - lX), dR = Math.abs(rX - cx);
  o.dir = (lOk && !rOk) ? -1 : ((rOk && !lOk) ? 1 : (Math.abs(dL - dR) < 56 ? (wpX < cx ? -1 : 1) : (dL <= dR ? -1 : 1)));
  o.exitX = o.dir < 0 ? lX : rX;
  return o;
}
function findSolidPlatformExitX(geom, cx, feetY, halfW, wpX) {
  if (!geom) return cx;
  const rs = geom.solidRects;
  for (let i = 0; i < rs.length; i++) {
    const r = rs[i];
    if (cx >= r.minX - halfW && cx <= r.maxX + halfW && Math.abs(feetY - r.minY) <= 10) {
      const lX = r.minX - halfW - 28, rX = r.maxX + halfW + 28;
      const lOk = lX >= geom.worldMinX + halfW + 6, rOk = rX <= geom.worldMaxX - halfW - 6;
      const dL = Math.abs(cx - lX), dR = Math.abs(rX - cx);
      return (lOk && !rOk) ? lX : ((rOk && !lOk) ? rX : (Math.abs(dL - dR) < 56 ? (wpX < cx ? lX : rX) : (dL <= dR ? lX : rX)));
    }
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
    brain.navPathLen = 0; brain.navPathCursor = 0; brain.navGoalX = 0; brain.navGoalY = 0; brain.navRepathTimer = 0;
    brain.navActive = false; brain.navMode = 0; brain.navEdgeType = 0; brain.navWaypointX = 0; brain.navWaypointY = 0;
    brain.navWaypointIsPortal = false; brain.navWaypointStuckFrames = 0; brain.navWaypointBestDist = Infinity;
    brain.navPatrolNode = -1; brain.navPatrolStallFrames = 0; brain.navPatrolBestDist = Infinity; brain.navBorderPinFrames = 0;
    brain.navFuelRest = false; brain.navWantsFly = false; brain.navWantsJump = false; brain.navWantsDrop = false; brain.navWantsTurbo = false;
    brain.navFlyVecX = 0; brain.navFlyVecY = 0; brain.navLastGraphVersion = -1;
    brain.navOvTimer = 0; brain.navOvDir = 0; brain.navOvExitX = 0; brain.navOvMinX = 0; brain.navOvMaxX = 0; brain.navOvTopY = 0;
  }
  return brain;
}

export function resetBotNavState(brain) {
  if (!brain) return;
  if (!brain.navInitialized) { ensureBotNavState(brain); return; }
  brain.navPathLen = 0; brain.navPathCursor = 0; brain.navGoalX = 0; brain.navGoalY = 0; brain.navRepathTimer = 0;
  brain.navActive = false; brain.navMode = 0; brain.navEdgeType = 0; brain.navWaypointX = 0; brain.navWaypointY = 0;
  brain.navWaypointIsPortal = false; brain.navWaypointStuckFrames = 0; brain.navWaypointBestDist = Infinity;
  brain.navPatrolNode = -1; brain.navPatrolStallFrames = 0; brain.navPatrolBestDist = Infinity; brain.navBorderPinFrames = 0;
  brain.navFuelRest = false; brain.navWantsFly = false; brain.navWantsJump = false; brain.navWantsDrop = false; brain.navWantsTurbo = false;
  brain.navFlyVecX = 0; brain.navFlyVecY = 0;
  brain.navOvTimer = 0; brain.navOvDir = 0; brain.navOvExitX = 0; brain.navOvMinX = 0; brain.navOvMaxX = 0; brain.navOvTopY = 0;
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
      if (!p) continue;
      const aliveBit = (p.solid === false || p.intact === false || p.blocksMovement === false || (typeof p.hp === 'number' && p.hp <= 0)) ? 0 : 1;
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

function computePath(graph, brain, botCenterX, botBottomY, goalX, goalY, goalNode, allowFly) {
  _pathOptsScratch.avoidHazards = true;
  _pathOptsScratch.allowFly = !!allowFly;
  _pathOptsScratch.flyCostScale = 1.0;
  _pathOptsScratch.startNode = -1;
  _pathOptsScratch.goalNode = goalNode;
  _pathOptsScratch.outMeta = _pathMetaScratch;

  const len = findNavPath(graph, botCenterX, botBottomY, goalX, goalY, brain.navPathNodes, NAV_PATH_CAPACITY, _pathOptsScratch);
  if (len <= 0 || !_pathMetaScratch.found) {
    brain.navPathLen = 0;
    brain.navPathCursor = 0;
    return false;
  }
  brain.navPathLen = len;
  brain.navPathCursor = len >= 2 ? 1 : 0;
  brain.navGoalX = _pathMetaScratch.goalX;
  brain.navGoalY = _pathMetaScratch.goalY;
  brain.navWaypointBestDist = Infinity;
  brain.navWaypointStuckFrames = 0;
  return true;
}

function deactivateNav(brain) {
  brain.navActive = false;
  brain.navMode = NAV_MODE.NONE;
  brain.navWantsFly = false;
  brain.navWantsJump = false;
  brain.navWantsDrop = false;
  brain.navWantsTurbo = false;
  brain.navFlyVecX = 0;
  brain.navFlyVecY = 0;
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
  const mode = intent.mode;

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
    const needRepath = !pathOk || goalBad || brain.navRepathTimer <= 0 || brain.navWaypointStuckFrames > 30;
    if (needRepath) {
      if (tryConsumeAstarBudget(frameCounter)) {
        const esc = findSafeEscapeNode(graph, botCenterX, botBottomY, 150, _escapeScratch);
        if (esc && esc.found && esc.nodeIndex >= 0) {
          pathOk = computePath(graph, brain, botCenterX, botBottomY, esc.x, esc.y, esc.nodeIndex, hasJetpack);
          brain.navRepathTimer = 14 + (Math.abs(botIndex) % 4);
        } else {
          return deactivateNav(brain);
        }
      } else {
        // Deferred to next frame (strict <= 1 A* per frame budget)
        deferredByBudget = true;
        brain.navRepathTimer = 0;
      }
    }
  } else if (mode === NAV_MODE.PATROL) {
    let pIdx = brain.navPatrolNode;
    let needNewPatrol = (pIdx < 0 || pIdx >= graph.nodeCount || nodePenalty[pIdx] > 0);
    if (!needNewPatrol) {
      const pDist = Math.hypot(nodeX[pIdx] - botCenterX, nodeY[pIdx] - botBottomY);
      if (pDist < 65) {
        needNewPatrol = true;
      } else if (pDist < brain.navPatrolBestDist - 22) {
        brain.navPatrolBestDist = pDist;
        brain.navPatrolStallFrames = 0;
      } else {
        brain.navPatrolStallFrames++;
        if (brain.navPatrolStallFrames >= 100) needNewPatrol = true;
      }
    }
    if (needNewPatrol) {
      pIdx = getPatrolTargetNode(graph, botCenterX, botBottomY, botIndex, brain.navPatrolNode, 380);
      brain.navPatrolNode = pIdx;
      brain.navPatrolStallFrames = 0;
      brain.navPatrolBestDist = pIdx >= 0 ? Math.hypot(nodeX[pIdx] - botCenterX, nodeY[pIdx] - botBottomY) : Infinity;
      brain.navRepathTimer = 0;
      pathOk = false;
    }
    if (pIdx >= 0 && (!pathOk || brain.navRepathTimer <= 0 || brain.navWaypointStuckFrames > 55)) {
      if (tryConsumeAstarBudget(frameCounter)) {
        pathOk = computePath(graph, brain, botCenterX, botBottomY, nodeX[pIdx], nodeY[pIdx], pIdx, hasJetpack);
        brain.navRepathTimer = 26 + (Math.abs(botIndex) % 5) * 3;
      } else {
        deferredByBudget = true;
        brain.navRepathTimer = 0;
      }
    }
  } else {
    // NAV_MODE.PURSUIT
    const gX = intent.goalX;
    const gY = intent.goalY;
    const goalShift = Math.hypot(gX - brain.navGoalX, gY - brain.navGoalY);
    const needRepath = !pathOk || brain.navRepathTimer <= 0 || goalShift > 140 || brain.navWaypointStuckFrames > 55;
    if (needRepath) {
      if (tryConsumeAstarBudget(frameCounter)) {
        pathOk = computePath(graph, brain, botCenterX, botBottomY, gX, gY, -1, hasJetpack);
        brain.navRepathTimer = 22 + (Math.abs(botIndex) % 5) * 2;
      } else {
        deferredByBudget = true;
        brain.navRepathTimer = 0;
      }
    }
  }

  if (!pathOk || brain.navPathLen <= 0) {
    if (deferredByBudget) {
      brain.navActive = false;
      brain.navWantsFly = false;
      brain.navWantsJump = false;
      brain.navWantsDrop = false;
      brain.navWantsTurbo = false;
      brain.navFlyVecX = 0;
      brain.navFlyVecY = 0;
      return clearStepResult(_stepResultScratch);
    }
    return deactivateNav(brain);
  }

  // Advance cursor through reached waypoints
  while (brain.navPathCursor < brain.navPathLen) {
    const wpNode = brain.navPathNodes[brain.navPathCursor];
    const wx = nodeX[wpNode];
    const wy = nodeY[wpNode];
    const isP = nodeType[wpNode] === NAV_NODE_TYPE.AIR_PORTAL;
    const dx = wx - botCenterX;
    const dy = wy - botBottomY;
    const dist = Math.hypot(dx, dy);
    const reached = isP ? (dist < 72) : (Math.abs(dx) < 48 && Math.abs(dy) < 62);
    if (reached && brain.navPathCursor + 1 < brain.navPathLen) {
      brain.navPathCursor++;
      brain.navWaypointBestDist = Infinity;
      brain.navWaypointStuckFrames = 0;
      continue;
    }
    break;
  }

  const cursor = brain.navPathCursor < brain.navPathLen ? brain.navPathCursor : (brain.navPathLen - 1);
  const wpNode = brain.navPathNodes[cursor];
  const prevNode = cursor > 0 ? brain.navPathNodes[cursor - 1] : wpNode;
  const wpX = nodeX[wpNode];
  const wpY = nodeY[wpNode];
  const isPortal = nodeType[wpNode] === NAV_NODE_TYPE.AIR_PORTAL;
  const dx = wpX - botCenterX;
  const dy = wpY - botBottomY;
  const dist = Math.hypot(dx, dy);

  if (dist < brain.navWaypointBestDist - 12) {
    brain.navWaypointBestDist = dist;
    brain.navWaypointStuckFrames = 0;
  } else {
    brain.navWaypointStuckFrames++;
  }

  let edgeType = cursor > 0 ? findEdgeTypeBetween(graph, prevNode, wpNode) : NAV_EDGE_TYPE.WALK;
  if (mode === NAV_MODE.PURSUIT && brain.navPathLen === 1 && (intent.goalY - botBottomY) > 70 && intent.onOneWay) edgeType = NAV_EDGE_TYPE.DROP;
  else if (edgeType !== NAV_EDGE_TYPE.FLY && dy < -120 && hasJetpack) edgeType = NAV_EDGE_TYPE.FLY;
  else if (edgeType === NAV_EDGE_TYPE.WALK && dy < -42 && Math.abs(dx) < 260) edgeType = NAV_EDGE_TYPE.JUMP;

  const jetMax = botTarget.jetMax || 144;
  const fuelRatio = jetMax > 0 ? ((botTarget.jetFuel || 0) / jetMax) : 0;
  const isAirborne = !botTarget.onGround || !!botTarget.isJumping;

  if (fuelRatio < 0.10 && intent.safeUnderFeet !== null) {
    brain.navFuelRest = true;
  } else if (brain.navFuelRest && ((!isAirborne && fuelRatio >= 0.36) || intent.safeUnderFeet === null)) {
    brain.navFuelRest = false;
  }

  let targetX = wpX;
  let targetY = wpY - botH;
  let wantsJump = false;
  let wantsDrop = false;
  let wantsFly = false;
  let wantsTurbo = false;
  let flyVecX = 0;
  let flyVecY = 0;

  if (edgeType === NAV_EDGE_TYPE.DROP) {
    wantsDrop = true;
    targetY = (brain.navPathLen === 1 ? intent.goalY : wpY) - botH + 30;
    if (!isAirborne && !intent.onOneWay && nodeType[prevNode] !== NAV_NODE_TYPE.ONE_WAY && Math.abs(dx) <= 44) {
      const eX = findSolidPlatformExitX(graph._geom, botCenterX, botBottomY, graph.halfW, wpX);
      if (Math.abs(eX - botCenterX) > 4) { targetX = eX; brain.navRepathTimer = 0; }
    }
  } else if (edgeType === NAV_EDGE_TYPE.JUMP) {
    const ovJ = (dy < -30 && !brain.navFuelRest) ? probeGeomOverhead(graph._geom, botCenterX, botTarget.y, graph.halfW, wpY - botH, wpX) : null;
    if (ovJ && ovJ.blocked) { targetX = ovJ.exitX; targetY = botTarget.y; }
    else {
      wantsJump = !isAirborne && dy <= 24 && (Math.abs(dx) < 260 || dy < -28);
      wantsFly = isAirborne && botBottomY > wpY + 12 && (botTarget.vy || 0) > -1.2 && fuelRatio > 0.18 && !brain.navFuelRest;
    }
  } else if (edgeType === NAV_EDGE_TYPE.FLY && !brain.navFuelRest && hasJetpack) {
    const ov = mode !== NAV_MODE.FIRE_ESCAPE ? probeGeomOverhead(graph._geom, botCenterX, botTarget.y, graph.halfW, wpY - botH, wpX) : null;
    if (ov && ov.blocked) {
      brain.navOvTimer = 36; brain.navOvDir = ov.dir; brain.navOvExitX = ov.exitX;
      brain.navOvMinX = ov.minX; brain.navOvMaxX = ov.maxX; brain.navOvTopY = ov.topY;
      targetX = ov.exitX; targetY = botTarget.y; wantsJump = false; wantsFly = isAirborne; wantsTurbo = false;
      flyVecX = ov.exitX - botCenterX; flyVecY = 1;
    } else if (mode !== NAV_MODE.FIRE_ESCAPE && (brain.navOvTimer || 0) > 0 && isAirborne && botBottomY > brain.navOvTopY + 8 && wpY < botBottomY - 24 && (brain.navOvDir < 0 ? wpX > brain.navOvMinX - 8 : wpX < brain.navOvMaxX + 8)) {
      brain.navOvTimer--;
      targetX = brain.navOvExitX; wantsJump = false; wantsFly = true; wantsTurbo = false;
      flyVecX = (brain.navOvExitX - botCenterX) * 0.35; flyVecY = -180;
    } else {
      if ((brain.navOvTimer || 0) > 0) brain.navOvTimer--;
      wantsJump = !isAirborne; wantsFly = isAirborne;
      const isTurbo = !!botTarget.isTurboFlying;
      wantsTurbo = isAirborne && (dist > 150 || dy < -140 || mode === NAV_MODE.FIRE_ESCAPE) && fuelRatio >= (isTurbo ? 0.12 : 0.24);
      flyVecX = Math.abs(dx) < 30 && dy < -60 ? dx * 0.35 : dx;
      flyVecY = (wpY - botH * 0.5 - (isPortal ? 0 : 26)) - (botTarget.y + botH * 0.5);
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

  if (brain.navFuelRest && botTarget.onGround) {
    bKeys.left = false;
    bKeys.right = false;
    bKeys.up = false;
    return;
  }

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
