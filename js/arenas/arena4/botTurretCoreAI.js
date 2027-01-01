// =========================================================================
// ARENAS/ARENA4/BOTTURRETCOREAI.JS - AI BOTOW DLA WYDARZENIA MODULU DZIAL
// Koordynator rol (anti-clumping TDM/FFA), rozbijanie skaly z modulem,
// zbieranie luznego modulu (z bezpiecznikiem otchlani), transport z histereza
// do terminali P-01 / P-02 / P-03, przechwytywanie wrogiego nosiciela,
// eskorta sojusznika oraz sterowanie dzialem przez bota-operatora.
// Czysty modul DAG. ZERO Math.hypot, ZERO alokacji w update(), ZERO EMOJIS.
// =========================================================================

import {
  ARENA_4_WORLD_W,
  ARENA_4_PLATFORMS,
  ARENA_4_ABYSS_DEATH_Y,
  ARENA_4_TOP_EXIT_Y,
  isAboveArena4TopEdge
} from './layout.js';
import {
  planetoidStates,
  getPlanetoidStateById,
  normalizeAngleDelta
} from './planetoidPhysics.js';
import {
  getTurretCoreSnapshot,
  hasTurretCoreModule
} from './turretCoreEvent.js';
import {
  orbitalControlState,
  hasTerminalLineOfSight,
  activateOrbitalTurretAtTerminal,
  feedOrbitalInput
} from './planetoidStrike.js';
import { intersectSegmentWithClosedPolygon } from '../../obstacles/polygonCollision.js';

export const CORE_ROLE = Object.freeze({
  NONE: 'NONE',
  BREAK_CORE_ROCK: 'BREAK_CORE_ROCK',
  FETCH_CORE_MODULE: 'FETCH_CORE_MODULE',
  DELIVER_CORE_MODULE: 'DELIVER_CORE_MODULE',
  INTERCEPT_CARRIER: 'INTERCEPT_CARRIER',
  ESCORT_CARRIER: 'ESCORT_CARRIER'
});

export const MAX_ROCK_BREAKERS_PER_TEAM = 2;
export const MAX_ROCK_BREAKERS_FFA = 2;
export const MAX_MODULE_FETCHERS_PER_TEAM = 1;
export const MAX_MODULE_FETCHERS_FFA = 2;
export const MAX_CARRIER_INTERCEPTORS_PER_TEAM = 2;
export const MAX_CARRIER_INTERCEPTORS_FFA = 2;
export const MAX_CARRIER_ESCORTS_PER_TEAM = 1;

export const ROCK_OPTIMAL_MIN_DIST = 280;
export const ROCK_OPTIMAL_MAX_DIST = 650;
export const ROCK_OPTIMAL_IDEAL_DIST = 440;
export const ROCK_SELF_DEFENSE_RANGE = 260;

export const CARRIER_INTERCEPT_MAX_RANGE = 1600;
export const CARRIER_SELF_DEFENSE_RANGE = 320;
export const ESCORT_MIN_DIST = 220;
export const ESCORT_MAX_DIST = 420;
export const ESCORT_IDEAL_DIST = 310;

export const ABYSS_ABORT_MARGIN_Y = 190;
export const ABYSS_ABORT_VY = 40;
export const ABYSS_PULL_UP_MARGIN_Y = 230;
export const TOP_SAFE_ALTITUDE_Y = ARENA_4_TOP_EXIT_Y + 46;

export const TERMINAL_HYSTERESIS_BONUS_PX = 260;
export const TERMINAL_MIN_LOCK_TICKS = 45;
export const TERMINAL_CLOSE_APPROACH_DIST = 250;

const MAX_BOT_SLOTS = 16;
const MAX_TEAM_BUCKETS = 12;
const CARRIER_INTERCEPT_RANGE_SQ = CARRIER_INTERCEPT_MAX_RANGE * CARRIER_INTERCEPT_MAX_RANGE;
const ROCK_SELF_DEFENSE_RANGE_SQ = ROCK_SELF_DEFENSE_RANGE * ROCK_SELF_DEFENSE_RANGE;
const CARRIER_SELF_DEFENSE_RANGE_SQ = CARRIER_SELF_DEFENSE_RANGE * CARRIER_SELF_DEFENSE_RANGE;
const ESCORT_MIN_SQ = ESCORT_MIN_DIST * ESCORT_MIN_DIST;
const ESCORT_MAX_SQ = ESCORT_MAX_DIST * ESCORT_MAX_DIST;
const DELIVERY_BLOCK_ENEMY_SQ = 420 * 420;
const TURRET_MAX_ENGAGE_RANGE_SQ = 5200 * 5200;

// Preallocated raycast scratch (zero allocs)
const _rayHitScratch = {
  hit: false, t: 0, x: 0, y: 0, hitX: 0, hitY: 0, nx: 0, ny: 0, edgeIndex: -1, walkable: false
};
const _steerScratch = { x: 0, y: 0, deflected: false };

// Preallocated assignment pool (O(N), zero allocs)
const _botSlots = new Array(MAX_BOT_SLOTS);
for (let i = 0; i < MAX_BOT_SLOTS; i++) {
  _botSlots[i] = {
    bot: null,
    role: CORE_ROLE.NONE,
    team: '',
    distSq: Infinity,
    rankKey: 0
  };
}
let _activeSlotCount = 0;

// Preallocated per-team bucket table for anti-clumping without Map/Set allocations
const _teamBuckets = new Array(MAX_TEAM_BUCKETS);
for (let i = 0; i < MAX_TEAM_BUCKETS; i++) {
  _teamBuckets[i] = {
    team: '',
    best0Idx: -1,
    best0DistSq: Infinity,
    best1Idx: -1,
    best1DistSq: Infinity
  };
}
let _teamBucketCount = 0;

// Preallocated per-bot delivery hysteresis state
const _deliveryLocks = new Array(MAX_BOT_SLOTS);
for (let i = 0; i < MAX_BOT_SLOTS; i++) {
  _deliveryLocks[i] = {
    bot: null,
    planetoidId: null,
    lockTicks: 0
  };
}

// Preallocated turret operator AI state (only 1 turret session active at a time)
const _turretOpState = {
  owner: null,
  planetoidId: null,
  target: null,
  reactionTimer: 0,
  aimPhase: 0,
  aimBiasRad: 0,
  lastTick: -1,
  shotsFired: 0
};

// Preallocated decision return object (read-only snapshot for caller inside single bot tick)
const _decisionOut = {
  active: false,
  role: CORE_ROLE.NONE,
  phase: 'COOLDOWN',
  goalX: 0,
  goalY: 0,
  hasLos: false,
  suppressGrenade: false,
  suppressChase: false,
  selfDefenseEnemy: null,
  carrier: null,
  targetPlanetoidId: null,
  moduleDoomed: false,
  rockX: 0,
  rockY: 0,
  rockVx: 0,
  rockVy: 0,
  rockRadius: 0
};

let _lastComputedTick = -999999;
let _lastComputedPhase = '';
let _lastComputedCarrier = null;
let _lastComputedCount = -1;
let _lastComputedFfa = false;
let _lastModuleDoomed = false;

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function isSameTeamCombat(a, b, isFFA) {
  if (isFFA || !a || !b) return false;
  const tA = a.team;
  if (!tA || tA !== b.team) return false;
  return !(typeof tA === 'string' && tA.charCodeAt(0) === 70 && tA.startsWith('FFA_'));
}

function isBotCombatantAlive(c) {
  return !!(c && c.isBot && c.active !== false && !c.isDead && !c.isRemote && !c.orbitalControlActive);
}

function isLivingHostile(actor, cand, isFFA) {
  if (!actor || !cand || cand === actor) return false;
  if (cand.isDead || cand.active === false) return false;
  if (cand.isBot && cand.active === false) return false;
  if (isSameTeamCombat(actor, cand, isFFA)) return false;
  return true;
}

function getTeamBucketIndex(teamKey) {
  const key = teamKey || '__DEFAULT__';
  for (let i = 0; i < _teamBucketCount; i++) {
    if (_teamBuckets[i].team === key) return i;
  }
  if (_teamBucketCount >= MAX_TEAM_BUCKETS) return -1;
  const idx = _teamBucketCount++;
  const b = _teamBuckets[idx];
  b.team = key;
  b.best0Idx = -1;
  b.best0DistSq = Infinity;
  b.best1Idx = -1;
  b.best1DistSq = Infinity;
  return idx;
}

function insertTopTwo(bucket, slotIdx, distSq, maxAllowed) {
  if (!bucket || maxAllowed <= 0) return;
  if (distSq < bucket.best0DistSq || (distSq === bucket.best0DistSq && (bucket.best0Idx < 0 || _botSlots[slotIdx].rankKey < _botSlots[bucket.best0Idx].rankKey))) {
    if (maxAllowed >= 2) {
      bucket.best1Idx = bucket.best0Idx;
      bucket.best1DistSq = bucket.best0DistSq;
    }
    bucket.best0Idx = slotIdx;
    bucket.best0DistSq = distSq;
  } else if (maxAllowed >= 2 && (distSq < bucket.best1DistSq || (distSq === bucket.best1DistSq && (bucket.best1Idx < 0 || _botSlots[slotIdx].rankKey < _botSlots[bucket.best1Idx].rankKey)))) {
    bucket.best1Idx = slotIdx;
    bucket.best1DistSq = distSq;
  }
}

function getDeliveryLock(botTarget) {
  let emptyIdx = -1;
  for (let i = 0; i < MAX_BOT_SLOTS; i++) {
    const l = _deliveryLocks[i];
    if (l.bot === botTarget) return l;
    if (emptyIdx < 0 && !l.bot) emptyIdx = i;
  }
  const idx = emptyIdx >= 0 ? emptyIdx : 0;
  const slot = _deliveryLocks[idx];
  slot.bot = botTarget;
  slot.planetoidId = null;
  slot.lockTicks = 0;
  return slot;
}

function clearDeliveryLock(botTarget) {
  for (let i = 0; i < MAX_BOT_SLOTS; i++) {
    if (_deliveryLocks[i].bot === botTarget) {
      _deliveryLocks[i].bot = null;
      _deliveryLocks[i].planetoidId = null;
      _deliveryLocks[i].lockTicks = 0;
      return;
    }
  }
}

function isModuleDoomedInAbyss(snap) {
  return !!(snap && snap.moduleActive && snap.moduleY > ARENA_4_ABYSS_DEATH_Y - ABYSS_ABORT_MARGIN_Y && snap.moduleVy > ABYSS_ABORT_VY);
}

export function resetBotTurretCoreAI() {
  _activeSlotCount = 0;
  _teamBucketCount = 0;
  _lastComputedTick = -999999;
  _lastComputedPhase = '';
  _lastComputedCarrier = null;
  _lastComputedCount = -1;
  _lastComputedFfa = false;
  _lastModuleDoomed = false;

  for (let i = 0; i < MAX_BOT_SLOTS; i++) {
    _botSlots[i].bot = null;
    _botSlots[i].role = CORE_ROLE.NONE;
    _botSlots[i].team = '';
    _botSlots[i].distSq = Infinity;
    _botSlots[i].rankKey = 0;
    _deliveryLocks[i].bot = null;
    _deliveryLocks[i].planetoidId = null;
    _deliveryLocks[i].lockTicks = 0;
  }

  _turretOpState.owner = null;
  _turretOpState.planetoidId = null;
  _turretOpState.target = null;
  _turretOpState.reactionTimer = 0;
  _turretOpState.aimPhase = 0;
  _turretOpState.aimBiasRad = 0;
  _turretOpState.lastTick = -1;
  _turretOpState.shotsFired = 0;

  _decisionOut.active = false;
  _decisionOut.role = CORE_ROLE.NONE;
  _decisionOut.selfDefenseEnemy = null;
  _decisionOut.carrier = null;
  _decisionOut.targetPlanetoidId = null;
  _decisionOut.moduleDoomed = false;
}

/**
 * Bezalokacyjny raycast sprawdzajacy czysta linie wzroku wzgledem planetoid ARENA_4.
 */
export function hasArena4ClearRay(x1, y1, x2, y2, ignorePlanetoidId = null) {
  const segMinX = x1 < x2 ? x1 : x2;
  const segMaxX = x1 > x2 ? x1 : x2;
  const segMinY = y1 < y2 ? y1 : y2;
  const segMaxY = y1 > y2 ? y1 : y2;
  for (let i = 0; i < ARENA_4_PLATFORMS.length; i++) {
    const plat = ARENA_4_PLATFORMS[i];
    if (!plat || !plat.isClosedPolygon || plat.solid === false || !plat.blocksBullets || !Array.isArray(plat.polygon)) continue;
    if (plat.isCoreRock || plat.isDriftingAsteroid) continue;
    if (ignorePlanetoidId && plat.planetoidId === ignorePlanetoidId) continue;
    const b = plat._polyBounds;
    if (b && (segMaxX < b.minX - 2 || segMinX > b.maxX + 2 || segMaxY < b.minY - 2 || segMinY > b.maxY + 2)) continue;
    const h = intersectSegmentWithClosedPolygon(x1, y1, x2, y2, plat.polygon, b, _rayHitScratch);
    if (h && h.hit && h.t > 0.01 && h.t < 0.99) return false;
  }
  return true;
}

function findBlockingPlanetoid(x1, y1, x2, y2, ignorePlanetoidId = null) {
  const segMinX = x1 < x2 ? x1 : x2;
  const segMaxX = x1 > x2 ? x1 : x2;
  const segMinY = y1 < y2 ? y1 : y2;
  const segMaxY = y1 > y2 ? y1 : y2;
  for (let i = 0; i < ARENA_4_PLATFORMS.length; i++) {
    const plat = ARENA_4_PLATFORMS[i];
    if (!plat || !plat.isClosedPolygon || plat.solid === false || !Array.isArray(plat.polygon)) continue;
    if (plat.isCoreRock || plat.isDriftingAsteroid) continue;
    if (ignorePlanetoidId && plat.planetoidId === ignorePlanetoidId) continue;
    const b = plat._polyBounds;
    if (b && (segMaxX < b.minX - 2 || segMinX > b.maxX + 2 || segMaxY < b.minY - 2 || segMinY > b.maxY + 2)) continue;
    const h = intersectSegmentWithClosedPolygon(x1, y1, x2, y2, plat.polygon, b, _rayHitScratch);
    if (h && h.hit && h.t > 0.02 && h.t < 0.98) {
      return plat.planetoidId ? getPlanetoidStateById(plat.planetoidId) : null;
    }
  }
  return null;
}

function computeAvoidancePoint(bx, by, gx, gy, ignorePlanetoidId, out) {
  out.x = gx;
  out.y = gy;
  out.deflected = false;
  const blocker = findBlockingPlanetoid(bx, by, gx, gy, ignorePlanetoidId);
  if (!blocker) return out;
  const dx = gx - bx;
  const dy = gy - by;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1) return out;
  const invLen = 1 / Math.sqrt(lenSq);
  const px = -dy * invLen;
  const py = dx * invLen;
  // Wybierz strone omijajaca blizej gory / dalej od otchlani ARENA_4
  const opt1X = bx + px * 280;
  const opt1Y = by + py * 280;
  const opt2X = bx - px * 280;
  const opt2Y = by - py * 280;
  const d1 = (opt1X - blocker.cx) * (opt1X - blocker.cx) + (opt1Y - blocker.cy) * (opt1Y - blocker.cy);
  const d2 = (opt2X - blocker.cx) * (opt2X - blocker.cx) + (opt2Y - blocker.cy) * (opt2Y - blocker.cy);
  const abyssPen1 = opt1Y > ARENA_4_ABYSS_DEATH_Y - 280 ? -1e6 : 0;
  const abyssPen2 = opt2Y > ARENA_4_ABYSS_DEATH_Y - 280 ? -1e6 : 0;
  const use1 = (d1 + abyssPen1) >= (d2 + abyssPen2);
  out.x = clamp(use1 ? opt1X : opt2X, 140, ARENA_4_WORLD_W - 140);
  out.y = clamp(use1 ? opt1Y : opt2Y, TOP_SAFE_ALTITUDE_Y, ARENA_4_ABYSS_DEATH_Y - ABYSS_PULL_UP_MARGIN_Y);
  out.deflected = true;
  return out;
}

/**
 * Aktualizuje przydzial rol raz na tick (O(N), zero alokacji, pelne anti-clumping).
 */
export function syncTurretCoreAssignments(allCombatants, frameCounter = 0, isFFA = false) {
  const snap = getTurretCoreSnapshot();
  const listLen = Array.isArray(allCombatants) ? allCombatants.length : 0;
  const doomed = isModuleDoomedInAbyss(snap);

  if (
    frameCounter === _lastComputedTick &&
    snap.phase === _lastComputedPhase &&
    snap.carrier === _lastComputedCarrier &&
    listLen === _lastComputedCount &&
    isFFA === _lastComputedFfa &&
    doomed === _lastModuleDoomed
  ) {
    return _activeSlotCount;
  }

  _lastComputedTick = frameCounter;
  _lastComputedPhase = snap.phase;
  _lastComputedCarrier = snap.carrier;
  _lastComputedCount = listLen;
  _lastComputedFfa = isFFA;
  _lastModuleDoomed = doomed;

  _activeSlotCount = 0;
  _teamBucketCount = 0;

  if (!Array.isArray(allCombatants) || listLen === 0) return 0;
  if (snap.phase !== 'ROCK_ACTIVE' && snap.phase !== 'MODULE_LOOSE' && snap.phase !== 'MODULE_CARRIED') {
    return 0;
  }

  for (let i = 0; i < listLen && _activeSlotCount < MAX_BOT_SLOTS; i++) {
    const c = allCombatants[i];
    if (!isBotCombatantAlive(c)) continue;
    const s = _botSlots[_activeSlotCount++];
    s.bot = c;
    s.role = CORE_ROLE.NONE;
    s.team = c.team || '__DEFAULT__';
    s.distSq = Infinity;
    s.rankKey = (typeof c.botIndex === 'number') ? c.botIndex : i;
  }

  if (_activeSlotCount === 0) return 0;

  if (snap.phase === 'ROCK_ACTIVE' && snap.rockActive) {
    for (let i = 0; i < _activeSlotCount; i++) {
      const s = _botSlots[i];
      const bx = s.bot.x + (s.bot.w || 24) * 0.5;
      const by = s.bot.y + (s.bot.h || 70) * 0.5;
      const dx = snap.rockX - bx;
      const dy = snap.rockY - by;
      s.distSq = dx * dx + dy * dy;
      const bIdx = getTeamBucketIndex(isFFA ? '__FFA__' : s.team);
      if (bIdx >= 0) {
        insertTopTwo(_teamBuckets[bIdx], i, s.distSq, isFFA ? MAX_ROCK_BREAKERS_FFA : MAX_ROCK_BREAKERS_PER_TEAM);
      }
    }
    for (let b = 0; b < _teamBucketCount; b++) {
      const bucket = _teamBuckets[b];
      if (bucket.best0Idx >= 0) _botSlots[bucket.best0Idx].role = CORE_ROLE.BREAK_CORE_ROCK;
      if (bucket.best1Idx >= 0) _botSlots[bucket.best1Idx].role = CORE_ROLE.BREAK_CORE_ROCK;
    }
    return _activeSlotCount;
  }

  if (snap.phase === 'MODULE_LOOSE' && snap.moduleActive && !doomed) {
    for (let i = 0; i < _activeSlotCount; i++) {
      const s = _botSlots[i];
      const bx = s.bot.x + (s.bot.w || 24) * 0.5;
      const by = s.bot.y + (s.bot.h || 70) * 0.5;
      const dx = snap.moduleX - bx;
      const dy = snap.moduleY - by;
      s.distSq = dx * dx + dy * dy;
      const bIdx = getTeamBucketIndex(isFFA ? '__FFA__' : s.team);
      if (bIdx >= 0) {
        insertTopTwo(_teamBuckets[bIdx], i, s.distSq, isFFA ? MAX_MODULE_FETCHERS_FFA : MAX_MODULE_FETCHERS_PER_TEAM);
      }
    }
    for (let b = 0; b < _teamBucketCount; b++) {
      const bucket = _teamBuckets[b];
      if (bucket.best0Idx >= 0) _botSlots[bucket.best0Idx].role = CORE_ROLE.FETCH_CORE_MODULE;
      if (bucket.best1Idx >= 0) _botSlots[bucket.best1Idx].role = CORE_ROLE.FETCH_CORE_MODULE;
    }
    return _activeSlotCount;
  }

  if (snap.phase === 'MODULE_CARRIED' && snap.carrier && !snap.carrier.isDead) {
    const carrier = snap.carrier;
    const cx = carrier.x + (carrier.w || 24) * 0.5;
    const cy = carrier.y + (carrier.h || 70) * 0.5;
    for (let i = 0; i < _activeSlotCount; i++) {
      const s = _botSlots[i];
      const bot = s.bot;
      if (bot === carrier) {
        s.role = CORE_ROLE.DELIVER_CORE_MODULE;
        s.distSq = 0;
        continue;
      }
      const bx = bot.x + (bot.w || 24) * 0.5;
      const by = bot.y + (bot.h || 70) * 0.5;
      const dx = cx - bx;
      const dy = cy - by;
      s.distSq = dx * dx + dy * dy;
      if (isSameTeamCombat(bot, carrier, isFFA)) {
        const bIdx = getTeamBucketIndex('__ESCORT__');
        if (bIdx >= 0) insertTopTwo(_teamBuckets[bIdx], i, s.distSq, MAX_CARRIER_ESCORTS_PER_TEAM);
      } else if (s.distSq <= CARRIER_INTERCEPT_RANGE_SQ) {
        const bIdx = getTeamBucketIndex(isFFA ? '__FFA_INT__' : s.team);
        if (bIdx >= 0) {
          insertTopTwo(_teamBuckets[bIdx], i, s.distSq, isFFA ? MAX_CARRIER_INTERCEPTORS_FFA : MAX_CARRIER_INTERCEPTORS_PER_TEAM);
        }
      }
    }
    for (let b = 0; b < _teamBucketCount; b++) {
      const bucket = _teamBuckets[b];
      const role = (bucket.team === '__ESCORT__') ? CORE_ROLE.ESCORT_CARRIER : CORE_ROLE.INTERCEPT_CARRIER;
      if (bucket.best0Idx >= 0) _botSlots[bucket.best0Idx].role = role;
      if (bucket.best1Idx >= 0) _botSlots[bucket.best1Idx].role = role;
    }
  }
  return _activeSlotCount;
}

export function getAssignedCoreRole(botTarget) {
  for (let i = 0; i < _activeSlotCount; i++) {
    if (_botSlots[i].bot === botTarget) return _botSlots[i].role;
  }
  return CORE_ROLE.NONE;
}

function findClosestHostileInRangeSq(botTarget, allCombatants, maxRangeSq, isFFA, requireLos) {
  if (!Array.isArray(allCombatants)) return null;
  const bx = botTarget.x + (botTarget.w || 24) * 0.5;
  const by = botTarget.y + 20;
  let best = null;
  let bestSq = maxRangeSq;
  for (let i = 0; i < allCombatants.length; i++) {
    const c = allCombatants[i];
    if (!isLivingHostile(botTarget, c, isFFA)) continue;
    const cx = c.x + (c.w || 24) * 0.5;
    const cy = c.y + (c.h || 70) * 0.45;
    const dSq = (cx - bx) * (cx - bx) + (cy - by) * (cy - by);
    if (dSq <= bestSq) {
      if (!requireLos || hasArena4ClearRay(bx, by, cx, cy)) {
        bestSq = dSq;
        best = c;
      }
    }
  }
  return best;
}

function selectBestTerminalForCarrier(botTarget) {
  const bx = botTarget.x + (botTarget.w || 24) * 0.5;
  const by = botTarget.y + (botTarget.h || 70) * 0.5;
  const lock = getDeliveryLock(botTarget);
  if (lock.lockTicks > 0) lock.lockTicks--;

  let bestPs = null;
  let bestScore = Infinity;
  let prevStillFree = false;

  for (let i = 0; i < planetoidStates.length; i++) {
    const ps = planetoidStates[i];
    if (!ps || ps.isControlled) continue;
    const tx = ps.terminalX + 26 * ps.sin;
    const ty = ps.terminalY - 26 * ps.cos;
    const dx = tx - bx;
    const dy = ty - by;
    const dist = Math.sqrt(dx * dx + dy * dy);
    let score = dist;
    if (lock.planetoidId === ps.id) {
      prevStillFree = true;
      score -= TERMINAL_HYSTERESIS_BONUS_PX;
      if (lock.lockTicks > 0) score -= 180;
    }
    if (score < bestScore) {
      bestScore = score;
      bestPs = ps;
    }
  }

  if (!bestPs) {
    lock.planetoidId = null;
    lock.lockTicks = 0;
    return null;
  }
  if (!prevStillFree || lock.planetoidId !== bestPs.id) {
    lock.planetoidId = bestPs.id;
    lock.lockTicks = TERMINAL_MIN_LOCK_TICKS;
  }
  return bestPs;
}

/**
 * Zwraca bezalokacyjna decyzje AI bota dla wydarzenia Modulu Dzial na ARENA_4.
 */
export function evaluateBotTurretCoreDecision(botTarget, allCombatants, frameCounter = 0, isFFA = false) {
  _decisionOut.active = false;
  _decisionOut.role = CORE_ROLE.NONE;
  _decisionOut.hasLos = false;
  _decisionOut.suppressGrenade = false;
  _decisionOut.suppressChase = false;
  _decisionOut.selfDefenseEnemy = null;
  _decisionOut.carrier = null;
  _decisionOut.targetPlanetoidId = null;
  _decisionOut.moduleDoomed = false;

  if (!isBotCombatantAlive(botTarget)) return _decisionOut;
  syncTurretCoreAssignments(allCombatants, frameCounter, isFFA);

  const snap = getTurretCoreSnapshot();
  _decisionOut.phase = snap.phase;
  _decisionOut.moduleDoomed = isModuleDoomedInAbyss(snap);

  const role = getAssignedCoreRole(botTarget);
  if (role === CORE_ROLE.NONE) {
    clearDeliveryLock(botTarget);
    return _decisionOut;
  }

  const bx = botTarget.x + (botTarget.w || 24) * 0.5;
  const by = botTarget.y + (botTarget.h || 70) * 0.5;
  _decisionOut.active = true;
  _decisionOut.role = role;

  if (role === CORE_ROLE.BREAK_CORE_ROCK) {
    clearDeliveryLock(botTarget);
    const dx = snap.rockX - bx;
    const dy = snap.rockY - by;
    const distSq = dx * dx + dy * dy;
    const dist = Math.sqrt(distSq) || 1;
    const hasLos = hasArena4ClearRay(bx, by - 14, snap.rockX, snap.rockY);
    _decisionOut.hasLos = hasLos;
    _decisionOut.suppressGrenade = true;
    _decisionOut.rockX = snap.rockX;
    _decisionOut.rockY = snap.rockY;
    _decisionOut.rockVx = snap.rockVx;
    _decisionOut.rockVy = snap.rockVy;
    _decisionOut.rockRadius = snap.rockRadius;
    _decisionOut.selfDefenseEnemy = findClosestHostileInRangeSq(botTarget, allCombatants, ROCK_SELF_DEFENSE_RANGE_SQ, isFFA, true);

    if (!hasLos) {
      const av = computeAvoidancePoint(bx, by, snap.rockX, snap.rockY, null, _steerScratch);
      _decisionOut.goalX = av.x;
      _decisionOut.goalY = av.y;
    } else if (dist > ROCK_OPTIMAL_MAX_DIST) {
      _decisionOut.goalX = snap.rockX - (dx / dist) * ROCK_OPTIMAL_IDEAL_DIST;
      _decisionOut.goalY = snap.rockY - (dy / dist) * ROCK_OPTIMAL_IDEAL_DIST;
    } else if (dist < ROCK_OPTIMAL_MIN_DIST) {
      _decisionOut.goalX = snap.rockX - (dx / dist) * ROCK_OPTIMAL_IDEAL_DIST;
      _decisionOut.goalY = snap.rockY - (dy / dist) * ROCK_OPTIMAL_IDEAL_DIST;
    } else {
      _decisionOut.goalX = bx;
      _decisionOut.goalY = clamp(snap.rockY - 24, TOP_SAFE_ALTITUDE_Y, ARENA_4_ABYSS_DEATH_Y - ABYSS_PULL_UP_MARGIN_Y);
    }
    _decisionOut.goalX = clamp(_decisionOut.goalX, 140, ARENA_4_WORLD_W - 140);
    _decisionOut.goalY = clamp(_decisionOut.goalY, TOP_SAFE_ALTITUDE_Y, ARENA_4_ABYSS_DEATH_Y - ABYSS_PULL_UP_MARGIN_Y);
    return _decisionOut;
  }

  if (role === CORE_ROLE.FETCH_CORE_MODULE) {
    clearDeliveryLock(botTarget);
    _decisionOut.suppressGrenade = true;
    _decisionOut.suppressChase = true;
    if (_decisionOut.moduleDoomed) {
      _decisionOut.active = false;
      _decisionOut.role = CORE_ROLE.NONE;
      return _decisionOut;
    }
    const av = computeAvoidancePoint(bx, by, snap.moduleX, snap.moduleY, null, _steerScratch);
    _decisionOut.goalX = clamp(av.x, 140, ARENA_4_WORLD_W - 140);
    _decisionOut.goalY = clamp(av.y, TOP_SAFE_ALTITUDE_Y, ARENA_4_ABYSS_DEATH_Y - ABYSS_ABORT_MARGIN_Y + 40);
    return _decisionOut;
  }

  if (role === CORE_ROLE.DELIVER_CORE_MODULE) {
    _decisionOut.suppressGrenade = true;
    _decisionOut.suppressChase = true;
    _decisionOut.carrier = botTarget;
    _decisionOut.selfDefenseEnemy = findClosestHostileInRangeSq(botTarget, allCombatants, DELIVERY_BLOCK_ENEMY_SQ, isFFA, true);

    if (!hasTurretCoreModule(botTarget) || orbitalControlState.active) {
      _decisionOut.active = false;
      _decisionOut.role = CORE_ROLE.NONE;
      return _decisionOut;
    }

    const ps = selectBestTerminalForCarrier(botTarget);
    if (!ps) {
      _decisionOut.active = false;
      _decisionOut.role = CORE_ROLE.NONE;
      return _decisionOut;
    }
    const tx = ps.terminalX + 26 * ps.sin;
    const ty = ps.terminalY - 26 * ps.cos;
    const dx = tx - bx;
    const dy = ty - (botTarget.y + (botTarget.h || 70) * 0.65);
    const dSq = dx * dx + dy * dy;
    const interactR = ps.def.terminal.interactRadius;

    _decisionOut.targetPlanetoidId = ps.id;
    if (dSq <= interactR * interactR && hasTerminalLineOfSight(ps, botTarget)) {
      activateOrbitalTurretAtTerminal(botTarget, { planetoidId: ps.id });
      _decisionOut.goalX = tx;
      _decisionOut.goalY = ty - (botTarget.h || 70) * 0.5;
      clearDeliveryLock(botTarget);
      return _decisionOut;
    }

    if (dSq > TERMINAL_CLOSE_APPROACH_DIST * TERMINAL_CLOSE_APPROACH_DIST) {
      const av = computeAvoidancePoint(bx, by, tx, ty, ps.id, _steerScratch);
      _decisionOut.goalX = av.x;
      _decisionOut.goalY = av.y;
    } else {
      _decisionOut.goalX = tx;
      _decisionOut.goalY = ty - (botTarget.h || 70) * 0.45;
    }
    _decisionOut.goalX = clamp(_decisionOut.goalX, 120, ARENA_4_WORLD_W - 120);
    _decisionOut.goalY = clamp(_decisionOut.goalY, TOP_SAFE_ALTITUDE_Y, ARENA_4_ABYSS_DEATH_Y - ABYSS_PULL_UP_MARGIN_Y);
    return _decisionOut;
  }

  if (role === CORE_ROLE.INTERCEPT_CARRIER && snap.carrier && !snap.carrier.isDead) {
    clearDeliveryLock(botTarget);
    const c = snap.carrier;
    _decisionOut.carrier = c;
    _decisionOut.selfDefenseEnemy = findClosestHostileInRangeSq(botTarget, allCombatants, CARRIER_SELF_DEFENSE_RANGE_SQ, isFFA, true);
    const cx = c.x + (c.w || 24) * 0.5;
    const cy = c.y + (c.h || 70) * 0.5;
    const av = computeAvoidancePoint(bx, by, cx, cy, null, _steerScratch);
    _decisionOut.goalX = clamp(av.x, 120, ARENA_4_WORLD_W - 120);
    _decisionOut.goalY = clamp(av.y, TOP_SAFE_ALTITUDE_Y, ARENA_4_ABYSS_DEATH_Y - ABYSS_PULL_UP_MARGIN_Y);
    _decisionOut.hasLos = hasArena4ClearRay(bx, by - 14, cx, cy);
    return _decisionOut;
  }

  if (role === CORE_ROLE.ESCORT_CARRIER && snap.carrier && !snap.carrier.isDead) {
    clearDeliveryLock(botTarget);
    const c = snap.carrier;
    _decisionOut.carrier = c;
    const cx = c.x + (c.w || 24) * 0.5;
    const cy = c.y + (c.h || 70) * 0.5;
    const dx = bx - cx;
    const dy = by - cy;
    const dSq = dx * dx + dy * dy;
    if (dSq > ESCORT_MAX_SQ || dSq < ESCORT_MIN_SQ) {
      const dist = Math.sqrt(dSq) || 1;
      const sx = dSq > 4 ? (dx / dist) : ((botTarget.botIndex & 1) ? 1 : -1);
      const sy = dSq > 4 ? (dy / dist) : -0.35;
      _decisionOut.goalX = clamp(cx + sx * ESCORT_IDEAL_DIST, 140, ARENA_4_WORLD_W - 140);
      _decisionOut.goalY = clamp(cy + sy * ESCORT_IDEAL_DIST - 30, TOP_SAFE_ALTITUDE_Y, ARENA_4_ABYSS_DEATH_Y - ABYSS_PULL_UP_MARGIN_Y);
    } else {
      _decisionOut.goalX = bx;
      _decisionOut.goalY = clamp(cy - 30, TOP_SAFE_ALTITUDE_Y, ARENA_4_ABYSS_DEATH_Y - ABYSS_PULL_UP_MARGIN_Y);
    }
    return _decisionOut;
  }

  return _decisionOut;
}

/**
 * Sterowanie lotem i jetpackiem bota dla aktywnych rol kosmicznych na ARENA_4.
 */
export function applyBotTurretCoreMovement(botTarget, bKeys, decision, currentArenaId) {
  if (!botTarget || !bKeys || !decision || !decision.active) return false;
  if (decision.role === CORE_ROLE.NONE || decision.role === CORE_ROLE.INTERCEPT_CARRIER) return false;
  if (botTarget.orbitalControlActive) return false;

  if (isAboveArena4TopEdge(botTarget, currentArenaId)) {
    bKeys.up = false;
    bKeys.space = false;
    botTarget.isJetpacking = false;
    botTarget.turboFlightHold = false;
    return true;
  }

  const bx = botTarget.x + (botTarget.w || 24) * 0.5;
  const by = botTarget.y + (botTarget.h || 70) * 0.5;
  const feetY = botTarget.y + (botTarget.h || 70);
  const dx = decision.goalX - bx;
  const dy = decision.goalY - by;
  const jetMax = botTarget.jetMax || 144;
  const curFuel = botTarget.jetFuel || 0;

  // Bezpiecznik otchlani: najpierw wyrwij sie w gore
  const nearAbyss = feetY > ARENA_4_ABYSS_DEATH_Y - ABYSS_PULL_UP_MARGIN_Y;
  bKeys.left = dx < -18;
  bKeys.right = dx > 18;
  bKeys.down = false;

  const needsLift = nearAbyss || dy < -22 || (dy < 35 && (botTarget.vy || 0) > 0.45);
  if (needsLift && curFuel > jetMax * 0.03) {
    bKeys.up = true;
    botTarget.isJetpacking = true;
    botTarget.jetpackPower = dy < -40 ? 1.0 : 0.72;
    botTarget.vy = Math.max(-6.6, (botTarget.vy || 0) - (nearAbyss ? 0.92 : 0.72));
    if (!botTarget.onGround) {
      botTarget.jetFuel = Math.max(0, curFuel - 0.52);
    }
  } else if (dy > 55 && !nearAbyss) {
    bKeys.up = false;
    botTarget.isJetpacking = false;
    botTarget.jetpackPower = 0;
  }

  // Delikatna korekta pozioma w przestrzeni dla precyzyjnego podejscia do modulu/terminala
  if (!botTarget.onGround) {
    const absDx = dx < 0 ? -dx : dx;
    const maxHoriz = (decision.role === CORE_ROLE.FETCH_CORE_MODULE || decision.role === CORE_ROLE.DELIVER_CORE_MODULE) ? 5.2 : 4.2;
    if (absDx > 16) {
      const wantDir = dx > 0 ? 1 : -1;
      botTarget.vx = clamp((botTarget.vx || 0) + wantDir * 0.35, -maxHoriz, maxHoriz);
      botTarget.airVx = botTarget.vx;
    } else {
      botTarget.vx = (botTarget.vx || 0) * 0.85;
      botTarget.airVx = botTarget.vx;
    }
  }
  return true;
}

const _AIM_EASY = Object.freeze({ react: 0.42, sway: 0.072, lead: 0.32 });
const _AIM_MED = Object.freeze({ react: 0.30, sway: 0.048, lead: 0.48 });
const _AIM_HARD = Object.freeze({ react: 0.20, sway: 0.028, lead: 0.65 });

function getDiffAimParams(diffCfg) {
  const lvl = diffCfg?.level || 2;
  if (lvl === 1) return _AIM_EASY;
  if (lvl === 3) return _AIM_HARD;
  return _AIM_MED;
}

/**
 * Sterowanie dzialem P-01 / P-02 / P-03 przez bota po legalnym wpieciu Modulu Dzial.
 */
export function updateBotTurretOperator(botTarget, allCombatants, diffCfg = null, frameCounter = 0, isFFA = false) {
  if (!botTarget || !botTarget.orbitalControlActive) return false;
  if (!orbitalControlState.active || orbitalControlState.owner !== botTarget) {
    // Bezpieczne wyczyszczenie flagi, jesli sesja juz wygasla
    botTarget.orbitalControlActive = false;
    return false;
  }

  const ps = orbitalControlState.planetoid;
  if (!ps || !ps.def || !ps.def.turret) {
    feedOrbitalInput(0, 'NONE', 0, 0, false);
    return true;
  }

  const safeDt = 1 / 60;
  if (_turretOpState.owner !== botTarget || _turretOpState.planetoidId !== ps.id) {
    _turretOpState.owner = botTarget;
    _turretOpState.planetoidId = ps.id;
    _turretOpState.target = null;
    _turretOpState.reactionTimer = getDiffAimParams(diffCfg).react;
    _turretOpState.aimPhase = (botTarget.botIndex || 0) * 1.7;
    _turretOpState.aimBiasRad = (((botTarget.botIndex || 0) % 2 === 0) ? 1 : -1) * 0.02;
    _turretOpState.lastTick = frameCounter;
    _turretOpState.shotsFired = 0;
  }

  _turretOpState.aimPhase += safeDt * 2.1;
  const aimCfg = getDiffAimParams(diffCfg);
  const tDef = ps.def.turret;
  const tType = tDef.type;

  // Wybor zywego wroga (nigdy sojusznika!) z lekka histereza
  let target = _turretOpState.target;
  if (!isLivingHostile(botTarget, target, isFFA)) target = null;

  let bestEnemy = null;
  let bestScore = Infinity;
  if (Array.isArray(allCombatants)) {
    for (let i = 0; i < allCombatants.length; i++) {
      const c = allCombatants[i];
      if (!isLivingHostile(botTarget, c, isFFA)) continue;
      const dx = (c.x + (c.w || 24) * 0.5) - ps.turretX;
      const dy = (c.y + (c.h || 70) * 0.5) - ps.turretY;
      const dSq = dx * dx + dy * dy;
      if (dSq > TURRET_MAX_ENGAGE_RANGE_SQ) continue;
      const score = dSq - (c === target ? 180000 : 0);
      if (score < bestScore) {
        bestScore = score;
        bestEnemy = c;
      }
    }
  }

  if (bestEnemy !== _turretOpState.target) {
    _turretOpState.target = bestEnemy;
    _turretOpState.reactionTimer = aimCfg.react;
    _turretOpState.aimBiasRad = (Math.sin(_turretOpState.aimPhase * 3.1) * aimCfg.sway * 0.7);
  }
  if (_turretOpState.reactionTimer > 0) {
    _turretOpState.reactionTimer = Math.max(0, _turretOpState.reactionTimer - safeDt);
  }

  const isPlasmaChargingOrFiring = (tType === 'RAILGUN' && (ps.plasmaPhase === 'CHARGING' || ps.plasmaPhase === 'FIRING'));
  if (!bestEnemy) {
    feedOrbitalInput(0, 'NONE', 0, 0, isPlasmaChargingOrFiring);
    return true;
  }

  const ex = bestEnemy.x + (bestEnemy.w || 24) * 0.5;
  const ey = bestEnemy.y + (bestEnemy.h || 70) * 0.45;
  const dx = ex - ps.turretX;
  const dy = ey - ps.turretY;
  const dist = Math.sqrt(dx * dx + dy * dy) || 1;
  const pSpeed = tDef.projectileSpeed || 44;
  const leadFrames = clamp(dist / pSpeed, 0, tType === 'NAPALM_MORTAR' ? 120 : 60) * aimCfg.lead;
  let aimX = ex + (bestEnemy.vx || 0) * leadFrames;
  let aimY = ey + (bestEnemy.vy || 0) * leadFrames * 0.6;
  if (tType === 'NAPALM_MORTAR' && tDef.gravity > 0) {
    // Prosta kompensacja paraboli dla mozdzierza P-02
    const gravFrames = clamp(dist / Math.max(18, pSpeed), 0, 115);
    aimY -= 0.5 * tDef.gravity * gravFrames * gravFrames * 0.55;
  }

  const sway = Math.sin(_turretOpState.aimPhase) * aimCfg.sway + _turretOpState.aimBiasRad;
  const desiredAngle = Math.atan2(aimY - ps.turretY, aimX - ps.turretX) + sway;
  const curAngle = ps.turretWorldAngle;
  const err = normalizeAngleDelta(desiredAngle - curAngle);

  // Regulator PD tlumi bezwladnosc ciezkich planetoid (P-02 / P-03)
  const rotCmd = clamp(err * 3.8 - (ps.angularVelocity || 0) * 1.15, -1, 1);
  const absErr = err < 0 ? -err : err;

  let shouldFire = false;
  if (_turretOpState.reactionTimer <= 0) {
    if (tType === 'TWIN_AUTOCANNON') {
      shouldFire = absErr <= 0.16;
    } else if (tType === 'NAPALM_MORTAR') {
      shouldFire = absErr <= 0.20;
    } else {
      // P-03: trzymaj spust podczas ladowania i strzalu
      shouldFire = isPlasmaChargingOrFiring || absErr <= 0.24;
    }
  } else if (isPlasmaChargingOrFiring) {
    shouldFire = true;
  }

  feedOrbitalInput(rotCmd, 'NONE', aimX, aimY, shouldFire);
  return true;
}

export function getTurretCoreDecisionScratch() {
  return _decisionOut;
}
