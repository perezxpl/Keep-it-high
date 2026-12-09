// =========================================================================
// BOTSENSORS.JS - CZUJNIKI GEOMETRII, LOS, ZAGROZEN I LUPOW DLA AI BOTOW
// Czysty modul bez importow zwrotnych do bot.js / player.js / weapons.js
// ZERO alokacji obiektow/tablic na klatke w petli AI, obsluga ARENA_1..5
// =========================================================================

import {
  arena1AirshipCombatState,
  VTOL_GUNSHIP_DANGER_ZONE,
  VTOL_AIRSTRIKE_CONFIG
} from './arenas/arena1/airshipCombat.js';
import { ARENA_PLATFORMS, customObstacles, activeArenaId, getPlatformSurfaceY } from './obstacles/state.js';
import { getActiveArena } from './arenas/index.js';
import { WALKABLE_POLYGON_NY_THRESHOLD, getPolygonEdgeOutwardNormal, getSegmentPolygonIntersection, getActivePolygonPlatforms, getActivePolygonCovers, hasActiveClosedPolygons, getActivePolygonArenaId, refreshActivePolygonCache } from './obstacles/polygonCollision.js';
import { hasClearLineOfSight, getSegmentAABBIntersection } from './obstacles/raycast.js';
import { activeProjectiles } from './projectiles/state.js';
import { killstreakState } from './killstreaks/state.js';
import { hazardsState } from './hazards/state.js';
import { pickupState } from './pickup/state.js';
import { ARENA_2_CONFIG, ACID_SURGE_SYSTEM } from './arenas/arena2/state.js';
import { ARENA_3_BRIDGE_BLOCKS } from './arenas/arena3/state.js';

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

let _a1WalkableLedges = null, _ledgesArenaId = null, _ledgesPolyCount = -1, _lastSyncPlatLen = -1, _lastSyncPlatHead = null;
function getSyncedPolys() {
  const len = Array.isArray(ARENA_PLATFORMS) ? ARENA_PLATFORMS.length : 0, head = len > 0 ? ARENA_PLATFORMS[0] : null;
  if (len !== _lastSyncPlatLen || head !== _lastSyncPlatHead) {
    _lastSyncPlatLen = len; _lastSyncPlatHead = head;
    if (len > 0 && !hasActiveClosedPolygons() && ARENA_PLATFORMS.some(p => p?.isClosedPolygon)) refreshActivePolygonCache(ARENA_PLATFORMS, typeof getActiveArena === 'function' ? getActiveArena() : null);
  }
  return getActivePolygonPlatforms();
}

export function isArena1Id(arenaId) {
  const id = arenaId || (typeof activeArenaId !== 'undefined' ? activeArenaId : '');
  return id === 'ARENA_1' || id === 'arena-1' || id === 'HALLELUJAH' || id === 'HALLELUJAH_MOUNTAINS';
}

export function isArena2Id(arenaId) {
  const id = arenaId || (typeof activeArenaId !== 'undefined' ? activeArenaId : '');
  return id === 'ARENA_2' || id === 'arena-2' || id === 'ARENA_2_SECTOR_X' || id === 'ARENA_2_PANDORA';
}

export function isArena3Id(arenaId) {
  const id = arenaId || (typeof activeArenaId !== 'undefined' ? activeArenaId : '');
  return id === 'ARENA_3' || id === 'arena-3' || id === 'ARENA_FOUNDRY';
}

export function isArena4Id(arenaId) {
  const id = arenaId || (typeof activeArenaId !== 'undefined' ? activeArenaId : '');
  return (
    id === 'ARENA_4' || id === 'arena-4' || id === 'OBSIDIAN_CALDERA' || id === 'CALDERA' ||
    id === 'OBSIDIAN' || id === 'KRATER' || id === 'USS_TITAN' || id === 'TITAN' ||
    id === 'OIL_RIG_TYPHOON' || id === 'TYPHOON' || id === 'OIL_RIG' || id === 'SPACE_STATION' || id === 'ARES'
  );
}

export function isArena5Id(arenaId) {
  const id = arenaId || (typeof activeArenaId !== 'undefined' ? activeArenaId : '');
  return id === 'ARENA_5' || id === 'arena-5' || id === 'PREFAB_TOWER' || id === 'orbital_prefab';
}

export function resolveArenaId(arenaId) {
  if (arenaId) return arenaId;
  const cur = typeof getActiveArena === 'function' ? getActiveArena() : null;
  return cur?.id || activeArenaId || 'ARENA_2';
}

function getPolygonSignedArea2(poly) {
  let area2 = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    area2 += (b.x - a.x) * (b.y + a.y);
  }
  return area2;
}

export function getArena1WalkableLedges() {
  const polys = getSyncedPolys(), aId = getActivePolygonArenaId();
  if (_a1WalkableLedges && _ledgesArenaId === aId && _ledgesPolyCount === polys.length) return _a1WalkableLedges;
  const ledges = [];
  for (let mIdx = 0; mIdx < polys.length; mIdx++) {
    const m = polys[mIdx];
    if (!m || !Array.isArray(m.polygon) || m.polygon.length < 3) continue;
    const poly = m.polygon;
    const n = poly.length;
    const windingSign = getPolygonSignedArea2(poly) <= 0 ? 1 : -1;

    let curMinX = Infinity;
    let curMaxX = -Infinity;
    let curSumY = 0;
    let curCount = 0;

    const flushSpan = () => {
      if (curCount > 0 && curMaxX - curMinX >= 42) {
        ledges.push({
          mountainId: m.id,
          minX: curMinX,
          maxX: curMaxX,
          midX: (curMinX + curMaxX) * 0.5,
          surfaceY: curSumY / curCount,
          width: curMaxX - curMinX
        });
      }
      curMinX = Infinity;
      curMaxX = -Infinity;
      curSumY = 0;
      curCount = 0;
    };

    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      const norm = getPolygonEdgeOutwardNormal(poly, i, windingSign);
      if (norm && norm.ny < WALKABLE_POLYGON_NY_THRESHOLD && Math.abs(b.x - a.x) > 1e-4) {
        const minEx = a.x < b.x ? a.x : b.x;
        const maxEx = a.x > b.x ? a.x : b.x;
        if (curCount > 0 && (minEx > curMaxX + 24 || maxEx < curMinX - 24)) {
          flushSpan();
        }
        if (minEx < curMinX) curMinX = minEx;
        if (maxEx > curMaxX) curMaxX = maxEx;
        curSumY += (a.y + b.y) * 0.5;
        curCount++;
      } else {
        flushSpan();
      }
    }
    flushSpan();
  }
  _a1WalkableLedges = ledges; _ledgesArenaId = aId; _ledgesPolyCount = polys.length;
  return _a1WalkableLedges;
}

/**
 * Inicjalizuje lub zwraca buforowany obiekt stanu mozgu bota (zero alokacji na klatke)
 */
export function ensureBotBrainState(botTarget) {
  if (!botTarget) return null;
  if (botTarget._brain) return botTarget._brain;

  botTarget._brain = {
    state: 'PATROL',
    tickCounter: 0,
    forceSensorRefresh: true,

    hasLos: true,
    losBlockedBy: null,
    losHitDist: Infinity,
    muzzleObstacleDist: Infinity,
    canLobGrenadeOverCover: false,
    flankDir: 1,

    hazardActive: false,
    hazardType: null,
    hazardX: 0,
    hazardY: 0,
    hazardRadius: 0,
    hazardSafeDir: 1,
    hazardUrgency: 0,
    needsOverheadCover: false,
    hazardDelayCounter: 0,

    barrelOppActive: false,
    barrelRollAccepted: false,
    barrelOppX: 0,
    barrelOppY: 0,
    barrelOppRef: null,

    lootActive: false,
    lootType: null,
    lootX: 0,
    lootY: 0,
    lootRef: null,

    knownTargetId: null,
    reactionTimer: 0,
    memoryTimer: 0,
    lastKnownX: botTarget.x || 0,
    lastKnownY: botTarget.y || 0,
    prevHp: typeof botTarget.hp === 'number' ? botTarget.hp : 100,
    backstabReactTimer: 0,
    backstabDir: 0,
    backstabAttacker: null,
    focusFrames: 0,
    aimDriftPhase: (botTarget.botIndex || 0) * 1.37,

    rescueActive: false,
    rescueTargetX: botTarget.x || 2000,
    rescueTargetY: botTarget.y || 1000,
    rescuePulseCounter: 0,

    overheadBlocked: false,
    overheadCeilingY: -Infinity,
    overheadExitX: 0,
    overheadObstacleMinX: 0,
    overheadObstacleMaxX: 0,
    overheadObstacleTopY: 0,
    underhangEscapeDir: 0,
    underhangLockTimer: 0,
    lastOverhangClearTimer: 0,
    lastOverhangMinX: 0,
    lastOverhangMaxX: 0,
    lastOverhangTopY: 0,
    lastOverhangExitDir: 0,

    edgeCliffAhead: false,
    edgeStatus: 'SAFE_WALK',
    edgeDropSurfaceY: Infinity,
    edgeBrakeTimer: 0,
    edgeTurnDir: 0,

    verticalFlankMode: 'NONE',
    verticalFlankDir: 0,
    verticalFlankTargetX: botTarget.x || 2000,
    verticalFlankOriginY: botTarget.y || 1000,
    verticalFlankLockTimer: 0,
    climbThrustActive: false,

    gapCrossTimer: 0,
    gapCrossDir: 0,
    gapCrossTargetX: 0,
    gapCrossTargetY: 0,
    cornerTime: 0,
    cornerEscapeTimer: 0,
    allySeparateTimer: 0,
    allySeparateDir: 0,
    patrolTargetX: 2000,
    patrolTargetY: 1850,

    stuckAnchorX: botTarget.x || 0,
    stuckAnchorY: botTarget.y || 0,
    stuckWindowFrames: 0,
    unstuckActionTimer: 0,
    unstuckDir: 0,
    stuckRepeatCount: 0,
    lastStuckZoneX: 0,
    lastStuckZoneY: 0,

    facingLockTimer: 0,
    desiredFacing: botTarget.facing || 1,

    meleeTargetsScratch: []
  };
  return botTarget._brain;
}

/**
 * Zwraca wysokosc najblizszej bezpiecznej, chodzonej powierzchni pod (x, feetY) lub null nad przepascia/zagrozeniem.
 */
export function getWalkableSurfaceBelow(x, feetY, arenaId = '') {
  const effectiveId = resolveArenaId(arenaId);
  const polys = getSyncedPolys();
  if (polys.length > 0) {
    let closestTopY = Infinity;
    for (let mIdx = 0; mIdx < polys.length; mIdx++) {
      const m = polys[mIdx];
      if (!m || !Array.isArray(m.polygon) || m.polygon.length < 3) continue;
      const b = m._polyBounds;
      if (b && (x < b.minX - 6 || x > b.maxX + 6)) continue;

      const poly = m.polygon;
      const n = poly.length;
      const windingSign = getPolygonSignedArea2(poly) <= 0 ? 1 : -1;
      for (let i = 0; i < n; i++) {
        const a = poly[i];
        const c = poly[(i + 1) % n];
        const minEx = a.x < c.x ? a.x : c.x;
        const maxEx = a.x > c.x ? a.x : c.x;
        if (x < minEx - 4 || x > maxEx + 4) continue;
        const dx = c.x - a.x;
        if (Math.abs(dx) <= 1e-4) continue;
        const norm = getPolygonEdgeOutwardNormal(poly, i, windingSign);
        if (!norm || norm.ny >= WALKABLE_POLYGON_NY_THRESHOLD) continue;
        const t = Math.max(0, Math.min(1, (x - a.x) / dx));
        const edgeY = a.y + t * (c.y - a.y);
        if (edgeY >= feetY - 42 && edgeY < closestTopY && edgeY < 3620) {
          closestTopY = edgeY;
        }
      }
    }

    const plats = (Array.isArray(ARENA_PLATFORMS) && ARENA_PLATFORMS.length > 0)
      ? ARENA_PLATFORMS
      : (typeof window !== 'undefined' && Array.isArray(window.ARENA_PLATFORMS) ? window.ARENA_PLATFORMS : []);
    for (let i = 0; i < plats.length; i++) {
      const plat = plats[i];
      if (!plat || plat.isClosedPolygon || plat.solid === false || plat.isWall || plat.isVine || plat.intact === false) continue;
      if (typeof plat.hp === 'number' && plat.hp <= 0) continue;
      const pLeft = plat.x || 0;
      const pWidth = plat.width || plat.w || 0;
      if (x >= pLeft - 6 && x <= pLeft + pWidth + 6) {
        let pTopY = typeof plat.y === 'number' ? plat.y : 2100;
        if ((plat.isSlope || Array.isArray(plat.surfacePoints)) && typeof getPlatformSurfaceY === 'function') {
          pTopY = getPlatformSurfaceY(plat, x, 3960);
        }
        if (typeof pTopY === 'number' && !isNaN(pTopY) && pTopY >= feetY - 42 && pTopY < closestTopY && pTopY < 3620) {
          closestTopY = pTopY;
        }
      }
    }
    return closestTopY < Infinity ? closestTopY : null;
  }

  if (isArena2Id(effectiveId)) {
    const hazardY = (ACID_SURGE_SYSTEM && typeof ACID_SURGE_SYSTEM.currentY === 'number')
      ? ACID_SURGE_SYSTEM.currentY
      : ((ARENA_2_CONFIG && ARENA_2_CONFIG.hazardZoneY) || 2160);
    let closestTopY = Infinity;
    if (Array.isArray(ARENA_PLATFORMS)) {
      for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
        const plat = ARENA_PLATFORMS[i];
        if (!plat || plat.solid === false || plat.isWall || plat.isCover) continue;
        if (x >= plat.x - 10 && x <= plat.x + (plat.w || 0) + 10) {
          let topY = plat.y;
          if ((plat.isSlope || Array.isArray(plat.surfacePoints) || plat.isClosedPolygon) && typeof getPlatformSurfaceY === 'function') {
            topY = getPlatformSurfaceY(plat, x, 2400);
          }
          if (typeof topY === 'number' && topY >= feetY - 40 && topY < closestTopY && topY < hazardY - 35) {
            closestTopY = topY;
          }
        }
      }
    }
    return closestTopY < Infinity ? closestTopY : null;
  }

  if (isArena3Id(effectiveId)) {
    if (x >= 1560 && x <= 2840) {
      if (Array.isArray(ARENA_3_BRIDGE_BLOCKS)) {
        for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
          const block = ARENA_3_BRIDGE_BLOCKS[i];
          if (block && block.intact && x >= block.x - 4 && x <= block.x + block.w + 4) {
            if (block.y >= feetY - 14) return block.y;
          }
        }
      }
      return null;
    }
    let closestTopY = Infinity;
    if (Array.isArray(ARENA_PLATFORMS)) {
      for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
        const plat = ARENA_PLATFORMS[i];
        if (!plat || plat.solid === false || plat.isWall || plat.type === 'water' || plat.intact === false) continue;
        if (x >= plat.x - 10 && x <= plat.x + (plat.w || 0) + 10) {
          const topY = (plat.isSlope || Array.isArray(plat.surfacePoints))
            ? getPlatformSurfaceY(plat, x, 1200)
            : plat.y;
          if (typeof topY === 'number' && topY >= feetY - 24 && topY < closestTopY) {
            closestTopY = topY;
          }
        }
      }
    }
    return closestTopY < Infinity ? closestTopY : 1200;
  }

  if (isArena4Id(effectiveId)) {
    let closestTopY = Infinity;
    const plats = (Array.isArray(ARENA_PLATFORMS) && ARENA_PLATFORMS.length > 0)
      ? ARENA_PLATFORMS
      : (typeof window !== 'undefined' && window.arena4 && Array.isArray(window.arena4.platforms) ? window.arena4.platforms : []);
    for (let i = 0; i < plats.length; i++) {
      const plat = plats[i];
      if (!plat || plat.solid === false || plat.isWall) continue;
      const pLeft = plat.x || 0;
      const pWidth = plat.width || plat.w || 0;
      let pTopY = typeof plat.y === 'number' ? plat.y : 780;
      if (plat.isSlope && typeof getPlatformSurfaceY === 'function') {
        pTopY = getPlatformSurfaceY(plat, x, 1400);
      }
      if (x >= pLeft - 8 && x <= pLeft + pWidth + 8) {
        if (pTopY >= feetY - 38 && pTopY < closestTopY && pTopY < 1375) {
          closestTopY = pTopY;
        }
      }
    }
    return closestTopY < Infinity ? closestTopY : null;
  }

  let closestTopY = Infinity;
  if (Array.isArray(ARENA_PLATFORMS)) {
    for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
      const plat = ARENA_PLATFORMS[i];
      if (!plat || plat.solid === false || plat.isWall || plat.intact === false) continue;
      if (x >= plat.x - 10 && x <= plat.x + (plat.w || 0) + 10) {
        if (typeof plat.y === 'number' && plat.y >= feetY - 18 && plat.y < closestTopY) {
          closestTopY = plat.y;
        }
      }
    }
  }
  if (isArena5Id(effectiveId)) {
    const a5Floor = (typeof window !== 'undefined' && typeof window.arena5State?.currentFloorY === 'number')
      ? window.arena5State.currentFloorY
      : 1200;
    if (x >= 0 && x <= 1600 && a5Floor >= feetY - 12 && a5Floor < closestTopY) {
      closestTopY = a5Floor;
    }
    return closestTopY < Infinity ? closestTopY : 1200;
  }
  return closestTopY < Infinity ? closestTopY : 1000;
}

export function getArenaHorizontalWidth(effectiveId) {
  if (isArena1Id(effectiveId) || isArena2Id(effectiveId)) return 4000;
  if (isArena3Id(effectiveId)) return 4400;
  if (isArena4Id(effectiveId)) return 3200;
  if (isArena5Id(effectiveId)) return 1600;
  const cur = typeof getActiveArena === 'function' ? getActiveArena() : null;
  return (cur && typeof cur.width === 'number') ? cur.width : 4000;
}

/**
 * Bezalokacyjnie wyznacza dolna krawedz (sufit/brzuch) wielokata na linii x = px,
 * ktora blokuje lot w gore z headY do topLimitY. Zwraca Y sufitu lub -Infinity.
 */
function getPolygonCeilingYAtX(poly, px, headY, topLimitY) {
  const n = poly.length;
  let polyMinY = Infinity;
  let polyMaxY = -Infinity;
  let hits = 0;

  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const c = poly[(i + 1) % n];
    const minEx = a.x < c.x ? a.x : c.x;
    const maxEx = a.x > c.x ? a.x : c.x;
    if (px < minEx || px > maxEx) continue;

    const dx = c.x - a.x;
    if (Math.abs(dx) <= 1e-6) {
      if (a.y < polyMinY) polyMinY = a.y;
      if (a.y > polyMaxY) polyMaxY = a.y;
      if (c.y < polyMinY) polyMinY = c.y;
      if (c.y > polyMaxY) polyMaxY = c.y;
      hits++;
    } else {
      const t = (px - a.x) / dx;
      const ey = a.y + t * (c.y - a.y);
      if (ey < polyMinY) polyMinY = ey;
      if (ey > polyMaxY) polyMaxY = ey;
      hits++;
    }
  }

  if (hits === 0 || polyMinY > polyMaxY) return -Infinity;
  // Wyklucz gore, na ktorej bot stoi (jej szczyt lezy ponizej glowy)
  if (polyMinY >= headY - 4) return -Infinity;
  if (polyMaxY <= headY + 18 && polyMaxY >= topLimitY) {
    return polyMaxY;
  }
  return -Infinity;
}

/**
 * Bezalokacyjnie sprawdza, czy punkt (px, py) koliduje z inna gora ARENA_1 (blokada wylotu bocznego).
 */
function isPointInsideOtherArena1Mountain(px, py, ignoreIndex) {
  const polys = getActivePolygonPlatforms();
  for (let mIdx = 0; mIdx < polys.length; mIdx++) {
    if (mIdx === ignoreIndex) continue;
    const m = polys[mIdx];
    if (!m || !Array.isArray(m.polygon) || m.polygon.length < 3) continue;
    const b = m._polyBounds;
    if (b && (px < b.minX - 10 || px > b.maxX + 10 || py < b.minY - 10 || py > b.maxY + 10)) continue;

    const poly = m.polygon;
    const n = poly.length;
    let polyMinY = Infinity;
    let polyMaxY = -Infinity;
    let hits = 0;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const c = poly[(i + 1) % n];
      const minEx = a.x < c.x ? a.x : c.x;
      const maxEx = a.x > c.x ? a.x : c.x;
      if (px < minEx || px > maxEx) continue;
      const dx = c.x - a.x;
      const ey = Math.abs(dx) <= 1e-6 ? a.y : (a.y + ((px - a.x) / dx) * (c.y - a.y));
      if (ey < polyMinY) polyMinY = ey;
      if (ey > polyMaxY) polyMaxY = ey;
      hits++;
    }
    if (hits > 0 && py >= polyMinY - 14 && py <= polyMaxY + 14) {
      return true;
    }
  }
  return false;
}

/**
 * Sprawdza pionowy korytarz nad glowa bota (ARENA_1 poligony oraz ARENA_2..5 solidne platformy).
 * Gdy nad botem znajduje sie lita skala/sufit (np. brzuch a1_torn_lower), wyznacza najblizszy czysty
 * wylot poziomy (obsMinX - 65 lub obsMaxX + 65) i utrzymuje histereze kierunku ucieczki (~0.85 s).
 * Zwraca true jesli korytarz nad glowa jest czysty, false jesli zablokowany nawisem.
 */
export function checkOverheadClearance(botTarget, targetY, arenaId = '', outBrain = null) {
  if (!botTarget || botTarget.isDead) {
    if (outBrain) {
      outBrain.overheadBlocked = false;
      outBrain.overheadCeilingY = -Infinity;
    }
    return true;
  }

  const effectiveId = resolveArenaId(arenaId);
  const bW = botTarget.w || 24;
  const bH = botTarget.h || 70;
  const botCenterX = botTarget.x + bW * 0.5;
  const headY = botTarget.y;
  const botCenterY = headY + bH * 0.5;
  const desiredTop = (typeof targetY === 'number' && !isNaN(targetY))
    ? Math.max(headY - 340, Math.min(targetY, headY - 180))
    : (headY - 180);

  let blocked = false;
  let lowestCeilingY = -Infinity;
  let obsMinX = 0;
  let obsMaxX = 0;
  let obsTopY = headY - 180;
  let obsMountainIdx = -1;

  const polys = getSyncedPolys(), hasPolys = polys.length > 0;
  if (hasPolys) {
    for (let mIdx = 0; mIdx < polys.length; mIdx++) {
      const m = polys[mIdx];
      if (!m || !Array.isArray(m.polygon) || m.polygon.length < 3) continue;
      const b = m._polyBounds;
      if (b) {
        if (botCenterX + 14 < b.minX || botCenterX - 14 > b.maxX) continue;
        if (b.maxY < desiredTop || b.minY >= headY - 4) continue;
      }

      const poly = m.polygon;
      let hitCeil = getPolygonCeilingYAtX(poly, botCenterX, headY, desiredTop);
      const hitL = getPolygonCeilingYAtX(poly, botCenterX - 12, headY, desiredTop);
      const hitR = getPolygonCeilingYAtX(poly, botCenterX + 12, headY, desiredTop);
      if (hitL > hitCeil) hitCeil = hitL;
      if (hitR > hitCeil) hitCeil = hitR;

      if (hitCeil !== -Infinity && hitCeil > lowestCeilingY) {
        blocked = true;
        lowestCeilingY = hitCeil;
        obsMountainIdx = mIdx;
        if (b) {
          obsMinX = b.minX;
          obsMaxX = b.maxX;
          obsTopY = b.minY;
        } else {
          let mnX = Infinity;
          let mxX = -Infinity;
          let mnY = Infinity;
          for (let p = 0; p < poly.length; p++) {
            if (poly[p].x < mnX) mnX = poly[p].x;
            if (poly[p].x > mxX) mxX = poly[p].x;
            if (poly[p].y < mnY) mnY = poly[p].y;
          }
          obsMinX = mnX;
          obsMaxX = mxX;
          obsTopY = mnY;
        }
      }
    }
  }

  if (Array.isArray(ARENA_PLATFORMS)) {
    for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
      const plat = ARENA_PLATFORMS[i];
      if (!plat || plat.isClosedPolygon || plat.solid === false || plat.isVine || plat.isCover || plat.intact === false) continue;
      if (plat.isDropThrough === true || plat.type === 'catwalk' || plat.type === 'cyber_catwalk') continue;
      const pLeft = plat.x || 0;
      const pRight = pLeft + (plat.w || plat.width || 0);
      if (botCenterX + 12 < pLeft || botCenterX - 12 > pRight) continue;
      const pTop = typeof plat.y === 'number' ? plat.y : 0;
      const pBottom = pTop + (plat.h || plat.thickness || 24);
      if (pTop >= headY - 4) continue;
      if (pBottom <= headY + 18 && pBottom >= desiredTop && pBottom > lowestCeilingY) {
        blocked = true;
        lowestCeilingY = pBottom;
        obsMinX = pLeft;
        obsMaxX = pRight;
        obsTopY = pTop;
        obsMountainIdx = -1;
      }
    }
  }

  const ceilClearance = blocked ? (headY - lowestCeilingY) : Infinity;
  if (!blocked || ceilClearance >= 115) {
    if (outBrain) {
      outBrain.overheadBlocked = false;
      outBrain.overheadCeilingY = blocked ? lowestCeilingY : -Infinity;
      outBrain.underhangLockTimer = 0;
    }
    return true;
  }

  const arenaW = getArenaHorizontalWidth(effectiveId);
  const rawLeftX = obsMinX - 65;
  const rawRightX = obsMaxX + 65;
  const leftInBounds = rawLeftX >= 120;
  const rightInBounds = rawRightX <= arenaW - 120;
  let leftClear = leftInBounds && (!hasPolys || !isPointInsideOtherArena1Mountain(rawLeftX, botCenterY, obsMountainIdx));
  let rightClear = rightInBounds && (!hasPolys || !isPointInsideOtherArena1Mountain(rawRightX, botCenterY, obsMountainIdx));
  if (botTarget.onGround) {
    if (leftClear && evaluateLookAheadEdge(botTarget, -1, effectiveId, null) === 'ABYSS_CLIFF') leftClear = false;
    if (rightClear && evaluateLookAheadEdge(botTarget, 1, effectiveId, null) === 'ABYSS_CLIFF') rightClear = false;
  }

  let chosenDir = 0;
  if (outBrain && outBrain.underhangLockTimer > 0 && outBrain.underhangEscapeDir !== 0 && Math.abs((outBrain.overheadObstacleMinX || 0) - obsMinX) < 120) {
    if (outBrain.underhangEscapeDir < 0 && leftClear) chosenDir = -1;
    else if (outBrain.underhangEscapeDir > 0 && rightClear) chosenDir = 1;
  }

  if (chosenDir === 0) {
    const distLeft = Math.abs(botCenterX - rawLeftX);
    const distRight = Math.abs(rawRightX - botCenterX);
    if (leftClear && !rightClear) {
      chosenDir = -1;
    } else if (rightClear && !leftClear) {
      chosenDir = 1;
    } else if (!leftClear && !rightClear) {
      chosenDir = botCenterX >= arenaW * 0.5 ? -1 : 1;
    } else if (Math.abs(distLeft - distRight) < 60 && typeof botTarget.lastTargetX === 'number') {
      chosenDir = (botTarget.lastTargetX < botCenterX) ? -1 : 1;
    } else {
      chosenDir = (distLeft <= distRight) ? -1 : 1;
    }
    if (outBrain) {
      outBrain.underhangEscapeDir = chosenDir;
      outBrain.underhangLockTimer = 52;
    }
  }

  const exitX = chosenDir < 0
    ? Math.max(120, rawLeftX)
    : Math.min(arenaW - 120, rawRightX);

  if (outBrain) {
    outBrain.overheadBlocked = true;
    outBrain.overheadCeilingY = lowestCeilingY;
    outBrain.overheadExitX = exitX;
    outBrain.overheadObstacleMinX = obsMinX;
    outBrain.overheadObstacleMaxX = obsMaxX;
    outBrain.overheadObstacleTopY = obsTopY;
    outBrain.lastOverhangMinX = obsMinX;
    outBrain.lastOverhangMaxX = obsMaxX;
    outBrain.lastOverhangTopY = obsTopY;
    outBrain.lastOverhangExitDir = chosenDir;
    outBrain.lastOverhangClearTimer = 60;
  }
  return false;
}

/**
 * Klasyfikuje krawedz przed botem (look-ahead 48..110 px):
 * - 'SAFE_WALK': ciagle podloze,
 * - 'DROP_TO_LEDGE': bezpieczny zeskok na nizsza chodzona polke (<= 520 px nizej),
 * - 'ABYSS_CLIFF': prawdziwa przepasc / smiertelny spadek (> 520 px lub null).
 */
export function evaluateLookAheadEdge(botTarget, moveDir, arenaId = '', outBrain = null) {
  if (!botTarget || !moveDir) {
    if (outBrain) {
      outBrain.edgeStatus = 'SAFE_WALK';
      outBrain.edgeDropSurfaceY = Infinity;
    }
    return 'SAFE_WALK';
  }
  const effectiveId = resolveArenaId(arenaId);
  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const feetY = botTarget.y + (botTarget.h || 70);
  const speed = Math.abs(botTarget.vx || 0);
  const lookDist = Math.max(48, Math.min(85, 50 + speed * 6));

  const probeFarX = botCenterX + moveDir * lookDist;
  const probeNearX = botCenterX + moveDir * (lookDist * 0.62);

  const surfNear = getWalkableSurfaceBelow(probeNearX, feetY, effectiveId);
  const surfFar = getWalkableSurfaceBelow(probeFarX, feetY, effectiveId);

  if (surfNear !== null && (surfNear - feetY) <= 175 && surfFar !== null && (surfFar - feetY) <= 175) {
    if (outBrain) {
      outBrain.edgeStatus = 'SAFE_WALK';
      outBrain.edgeDropSurfaceY = surfFar;
    }
    return 'SAFE_WALK';
  }

  // Sprawdz czy 55..110 px przed krawedzia istnieje bezpieczna nizsza polka (> 45 i <= 520 px w dol)
  let bestDropY = Infinity;
  if (surfFar !== null && (surfFar - feetY) > 45 && (surfFar - feetY) <= 520) {
    bestDropY = surfFar;
  }
  for (let d = 60; d <= 110; d += 25) {
    const s = getWalkableSurfaceBelow(botCenterX + moveDir * d, feetY, effectiveId);
    if (s !== null && (s - feetY) > 45 && (s - feetY) <= 520 && s < bestDropY) {
      bestDropY = s;
    }
  }

  if (bestDropY < Infinity) {
    if (outBrain) {
      outBrain.edgeStatus = 'DROP_TO_LEDGE';
      outBrain.edgeDropSurfaceY = bestDropY;
    }
    return 'DROP_TO_LEDGE';
  }

  if (outBrain) {
    outBrain.edgeStatus = 'ABYSS_CLIFF';
    outBrain.edgeDropSurfaceY = Infinity;
  }
  return 'ABYSS_CLIFF';
}

/**
 * Sonda wyprzedzajaca krawedz (kompatybilna wstecznie): true dla urwiska lub zeskoku (nie-SAFE_WALK).
 */
export function checkLookAheadEdge(botTarget, moveDir, arenaId = '') {
  return evaluateLookAheadEdge(botTarget, moveDir, arenaId, null) !== 'SAFE_WALK';
}

/**
 * Dla trybu obejscia pionowego (cel pietro nizej bez LOS): wyznacza krawedz biezacej wyspy/platformy
 * z priorytetem bezpiecznego zeskoku na nizsza polke (DROP_TO_LEDGE) i zapisuje w outBrain.
 */
export function findCurrentIslandDropTarget(botTarget, targetX, targetY, arenaId = '', outBrain = null) {
  if (!botTarget) return targetX;
  const effectiveId = resolveArenaId(arenaId);
  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const feetY = botTarget.y + (botTarget.h || 70);
  const arenaW = getArenaHorizontalWidth(effectiveId);

  let islandMinX = botCenterX - 180;
  let islandMaxX = botCenterX + 180;
  let foundIsland = false;

  const polys = getSyncedPolys();
  if (polys.length > 0) {
    let bestVertDist = Infinity;
    for (let mIdx = 0; mIdx < polys.length; mIdx++) {
      const m = polys[mIdx];
      if (!m || !Array.isArray(m.polygon) || m.polygon.length < 3) continue;
      const b = m._polyBounds;
      if (b && (botCenterX < b.minX - 18 || botCenterX > b.maxX + 18)) continue;
      if (b && (feetY < b.minY - 60 || feetY > b.maxY + 24)) continue;

      const poly = m.polygon;
      const n = poly.length;
      const windingSign = getPolygonSignedArea2(poly) <= 0 ? 1 : -1;
      for (let i = 0; i < n; i++) {
        const a = poly[i];
        const c = poly[(i + 1) % n];
        const minEx = a.x < c.x ? a.x : c.x;
        const maxEx = a.x > c.x ? a.x : c.x;
        if (botCenterX < minEx - 10 || botCenterX > maxEx + 10) continue;
        const dx = c.x - a.x;
        if (Math.abs(dx) <= 1e-4) continue;
        const norm = getPolygonEdgeOutwardNormal(poly, i, windingSign);
        if (!norm || norm.ny >= WALKABLE_POLYGON_NY_THRESHOLD) continue;
        const t = Math.max(0, Math.min(1, (botCenterX - a.x) / dx));
        const edgeY = a.y + t * (c.y - a.y);
        const vDist = Math.abs(edgeY - feetY);
        if (vDist < 55 && vDist < bestVertDist) {
          bestVertDist = vDist;
          foundIsland = true;
          if (b) {
            islandMinX = b.minX;
            islandMaxX = b.maxX;
          }
        }
      }
    }
  } else if (Array.isArray(ARENA_PLATFORMS)) {
    let bestVertDist = Infinity;
    for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
      const plat = ARENA_PLATFORMS[i];
      if (!plat || plat.solid === false || plat.isWall || plat.isVine || plat.intact === false) continue;
      const pLeft = plat.x || 0;
      const pRight = pLeft + (plat.w || plat.width || 0);
      if (botCenterX < pLeft - 12 || botCenterX > pRight + 12) continue;
      const pTop = (plat.isSlope || Array.isArray(plat.surfacePoints))
        ? getPlatformSurfaceY(plat, botCenterX, 1200)
        : (plat.y ?? 900);
      const vDist = Math.abs(pTop - feetY);
      if (vDist < 48 && vDist < bestVertDist) {
        bestVertDist = vDist;
        foundIsland = true;
        islandMinX = pLeft;
        islandMaxX = pRight;
      }
    }
  }

  const leftEdgeX = Math.max(45, islandMinX - 45);
  const rightEdgeX = Math.min(arenaW - 45, islandMaxX + 45);

  const leftEdgeSurf = getWalkableSurfaceBelow(islandMinX + 24, feetY - 80, effectiveId);
  const rightEdgeSurf = getWalkableSurfaceBelow(islandMaxX - 24, feetY - 80, effectiveId);
  const leftRefY = leftEdgeSurf !== null ? Math.max(feetY, leftEdgeSurf) : feetY;
  const rightRefY = rightEdgeSurf !== null ? Math.max(feetY, rightEdgeSurf) : feetY;

  const leftDropSurf1 = getWalkableSurfaceBelow(leftEdgeX, leftRefY + 12, effectiveId);
  const leftDropSurf2 = getWalkableSurfaceBelow(Math.max(45, leftEdgeX - 35), leftRefY + 12, effectiveId);
  const leftDropY = (leftDropSurf1 !== null && (leftDropSurf1 - leftRefY) <= 540)
    ? leftDropSurf1
    : ((leftDropSurf2 !== null && (leftDropSurf2 - leftRefY) <= 540) ? leftDropSurf2 : null);

  const rightDropSurf1 = getWalkableSurfaceBelow(rightEdgeX, rightRefY + 12, effectiveId);
  const rightDropSurf2 = getWalkableSurfaceBelow(Math.min(arenaW - 45, rightEdgeX + 35), rightRefY + 12, effectiveId);
  const rightDropY = (rightDropSurf1 !== null && (rightDropSurf1 - rightRefY) <= 540)
    ? rightDropSurf1
    : ((rightDropSurf2 !== null && (rightDropSurf2 - rightRefY) <= 540) ? rightDropSurf2 : null);

  const leftInBounds = leftEdgeX >= 120;
  const rightInBounds = rightEdgeX <= arenaW - 120;
  const leftValid = leftInBounds && leftDropY !== null;
  const rightValid = rightInBounds && rightDropY !== null;

  let chosenDir = 0;
  if (outBrain && outBrain.verticalFlankLockTimer > 0 && outBrain.verticalFlankDir !== 0) {
    if (outBrain.verticalFlankDir < 0 && (leftValid || (leftInBounds && !rightValid))) chosenDir = -1;
    else if (outBrain.verticalFlankDir > 0 && (rightValid || (rightInBounds && !leftValid))) chosenDir = 1;
  }

  if (chosenDir === 0) {
    if (leftValid && !rightValid) {
      chosenDir = -1;
    } else if (rightValid && !leftValid) {
      chosenDir = 1;
    } else if (leftInBounds && !rightInBounds) {
      chosenDir = -1;
    } else if (rightInBounds && !leftInBounds) {
      chosenDir = 1;
    } else if (!leftInBounds && !rightInBounds) {
      chosenDir = botCenterX >= arenaW * 0.5 ? -1 : 1;
    } else {
      const tx = (typeof targetX === 'number' && !isNaN(targetX)) ? targetX : botCenterX;
      const costLeft = Math.abs(botCenterX - leftEdgeX) + Math.abs(tx - leftEdgeX) * 0.65;
      const costRight = Math.abs(rightEdgeX - botCenterX) + Math.abs(tx - rightEdgeX) * 0.65;
      chosenDir = costLeft <= costRight ? -1 : 1;
    }
    if (outBrain) {
      outBrain.verticalFlankDir = chosenDir;
      outBrain.verticalFlankLockTimer = 60;
      if (foundIsland) {
        outBrain.verticalFlankOriginY = feetY;
      }
    }
  }

  const chosenTargetX = chosenDir < 0 ? Math.max(120, leftEdgeX) : Math.min(arenaW - 120, rightEdgeX);
  if (outBrain) {
    outBrain.verticalFlankTargetX = chosenTargetX;
  }
  return chosenTargetX;
}

/**
 * Sprawdza, czy za krawedzia (110..240 px dalej) znajduje sie bezpieczna sasiednia wyspa do przeskoku.
 */
export function hasJumpableIslandAhead(botCenterX, feetY, moveDir, arenaId = '') {
  if (!moveDir) return false;
  const effectiveId = resolveArenaId(arenaId);
  for (let d = 115; d <= 235; d += 40) {
    const surf = getWalkableSurfaceBelow(botCenterX + moveDir * d, feetY - 60, effectiveId);
    if (surf !== null && (surf - feetY) < 160) {
      return true;
    }
  }
  return false;
}

/**
 * Wyznacza najblizsza bezpieczna polke/platforme ratunkowa i zapisuje ja bezalokacyjnie w outBrain.
 * Premiuje polki bez zablokowanego nawisu miedzy botem a docelowa polka (lub uwzglednia koszt objazdu).
 */
export function findNearestSafeLedge(botCenterX, feetY, arenaId = '', outBrain = null) {
  const effectiveId = resolveArenaId(arenaId);
  const polys = getSyncedPolys();
  let bestX = isArena4Id(effectiveId) ? 1600 : (isArena5Id(effectiveId) ? 800 : 2000);
  let bestY = isArena1Id(effectiveId) ? 1850 : 900;
  let bestCost = Infinity;
  const headY = feetY - 70;

  if (polys.length > 0) {
    const ledges = getArena1WalkableLedges();
    for (let i = 0; i < ledges.length; i++) {
      const l = ledges[i];
      const pad = l.width > 80 ? 36 : l.width * 0.35;
      const clampedX = Math.max(l.minX + pad, Math.min(l.maxX - pad, botCenterX));
      const dx = Math.abs(clampedX - botCenterX);
      const dy = l.surfaceY - feetY;
      let vertCost;
      if (dy < -360) vertCost = Math.abs(dy) * 3.1;
      else if (dy < -40) vertCost = Math.abs(dy) * 1.15;
      else if (dy > 320) vertCost = 320 * 0.35 + (dy - 320) * 0.95;
      else vertCost = dy * 0.35;

      // Kara za lita skale / nawis bezposrednio nad botem blokujaca pionowy lot na te polke
      let overhangPenalty = 0;
      if (dy < -16) {
        const probeTopY = l.surfaceY - 20;
        for (let mIdx = 0; mIdx < polys.length; mIdx++) {
          const m = polys[mIdx];
          if (!m || !Array.isArray(m.polygon) || m.polygon.length < 3) continue;
          const b = m._polyBounds;
          if (b && (botCenterX < b.minX - 16 || botCenterX > b.maxX + 16 || b.maxY < probeTopY || b.minY >= headY - 4)) continue;
          const ceilY = getPolygonCeilingYAtX(m.polygon, botCenterX, headY, probeTopY);
          if (ceilY !== -Infinity) {
            const obsMinX = b ? b.minX : l.minX;
            const obsMaxX = b ? b.maxX : l.maxX;
            const detour = Math.min(Math.abs(botCenterX - (obsMinX - 65)), Math.abs(botCenterX - (obsMaxX + 65)));
            overhangPenalty = Math.max(overhangPenalty, detour * 1.45 + 220);
          }
        }
      }

      const cost = dx + vertCost + overhangPenalty;
      if (cost < bestCost) {
        bestCost = cost;
        bestX = clampedX;
        bestY = l.surfaceY;
      }
    }
  } else {
    const plats = Array.isArray(ARENA_PLATFORMS) ? ARENA_PLATFORMS : [];
    const acidLimit = isArena2Id(effectiveId)
      ? ((ACID_SURGE_SYSTEM && typeof ACID_SURGE_SYSTEM.currentY === 'number' ? ACID_SURGE_SYSTEM.currentY : 1440) - 45)
      : 9999;
    const isA3 = isArena3Id(effectiveId);
    const isA4 = isArena4Id(effectiveId);

    for (let i = 0; i < plats.length; i++) {
      const plat = plats[i];
      if (!plat || plat.solid === false || plat.isWall || plat.isVine || plat.intact === false || plat.type === 'water') continue;
      const w = plat.w || plat.width || 0;
      if (w < 44) continue;
      const pLeft = plat.x || 0;
      const pad = w > 76 ? 32 : w * 0.35;
      const clampedX = Math.max(pLeft + pad, Math.min(pLeft + w - pad, botCenterX));
      if (isA3 && clampedX >= 1560 && clampedX <= 2840 && !plat.isBridgeBlock) continue;
      const topY = (plat.isSlope || Array.isArray(plat.surfacePoints))
        ? getPlatformSurfaceY(plat, clampedX, 1200)
        : (plat.y ?? 900);
      if (typeof topY !== 'number' || isNaN(topY)) continue;
      if (isArena2Id(effectiveId) && topY >= acidLimit) continue;
      if (isA4 && topY >= 1365) continue;

      const dx = Math.abs(clampedX - botCenterX);
      const dy = topY - feetY;
      const vertCost = dy < -260 ? Math.abs(dy) * 3.0 : (dy < -30 ? Math.abs(dy) * 1.4 : dy * 0.35);

      let overhangPenalty = 0;
      if (dy < -16 && !plat.isDropThrough && plat.type !== 'catwalk' && plat.type !== 'cyber_catwalk') {
        const pRight = pLeft + w;
        const pBottom = topY + (plat.h || plat.thickness || 24);
        if (botCenterX >= pLeft - 14 && botCenterX <= pRight + 14 && pBottom <= headY + 18) {
          const detour = Math.min(Math.abs(botCenterX - (pLeft - 65)), Math.abs(botCenterX - (pRight + 65)));
          overhangPenalty = detour * 1.45 + 220;
        }
      }

      const cost = dx + vertCost + overhangPenalty;
      if (cost < bestCost) {
        bestCost = cost;
        bestX = clampedX;
        bestY = topY;
      }
    }
  }

  if (outBrain) {
    outBrain.rescueTargetX = bestX;
    outBrain.rescueTargetY = bestY;
  }
  return bestX;
}

function traceArena1Ray(x1, y1, x2, y2) {
  const polys = getSyncedPolys();
  const activeCovers = getActivePolygonCovers();
  const rayMinX = Math.min(x1, x2) - 4;
  const rayMaxX = Math.max(x1, x2) + 4;
  const rayMinY = Math.min(y1, y2) - 4;
  const rayMaxY = Math.max(y1, y2) + 4;
  let bestT = 2;
  let bestSource = null;

  for (let i = 0; i < polys.length; i++) {
    const m = polys[i];
    if (!m || !Array.isArray(m.polygon) || m.polygon.length < 3) continue;
    const b = m._polyBounds;
    if (b && (rayMaxX < b.minX || rayMinX > b.maxX || rayMaxY < b.minY || rayMinY > b.maxY)) continue;
    const hit = getSegmentPolygonIntersection(x1, y1, x2, y2, m.polygon, b || null);
    if (hit && hit.hit && hit.t < bestT) {
      bestT = hit.t;
      bestSource = 'mountain';
    }
  }

  const plats = Array.isArray(ARENA_PLATFORMS) ? ARENA_PLATFORMS : [];
  for (let i = 0; i < plats.length; i++) {
    const cov = plats[i];
    if (!cov || !cov.isCover || cov.solid === false || cov.intact === false) continue;
    if (typeof cov.hp === 'number' && cov.hp <= 0) continue;
    const left = cov.x || 0;
    const top = cov.y || 0;
    const right = left + (cov.w || 40);
    const bottom = top + (cov.h || 40);
    if (rayMaxX < left || rayMinX > right || rayMaxY < top || rayMinY > bottom) continue;
    const hit = getSegmentAABBIntersection(x1, y1, x2, y2, left, top, right, bottom);
    if (hit && hit.hit && hit.t < bestT) {
      bestT = hit.t;
      bestSource = 'cover';
    }
  }

  if (bestSource === null && activeCovers.length > 0) {
    for (let i = 0; i < activeCovers.length; i++) {
      const cov = activeCovers[i];
      if (!cov || cov.solid === false || cov.intact === false || (typeof cov.hp === 'number' && cov.hp <= 0)) continue;
      const left = cov.x || 0;
      const top = cov.y || 0;
      const right = left + (cov.w || 40);
      const bottom = top + (cov.h || 40);
      if (rayMaxX < left || rayMinX > right || rayMaxY < top || rayMinY > bottom) continue;
      const hit = getSegmentAABBIntersection(x1, y1, x2, y2, left, top, right, bottom);
      if (hit && hit.hit && hit.t < bestT) {
        bestT = hit.t;
        bestSource = 'cover';
      }
    }
  }

  if (bestSource === null) return null;
  return { t: bestT, source: bestSource };
}

function getMuzzleBarrelBlockingDist(ox, oy, dirX, dirY, probeLen) {
  const barrels = hazardsState?.barrels;
  if (!Array.isArray(barrels) || barrels.length === 0) return Infinity;
  const ex = ox + dirX * probeLen;
  const ey = oy + dirY * probeLen;
  let minDist = Infinity;
  for (let i = 0; i < barrels.length; i++) {
    const b = barrels[i];
    if (!b || b.isDead || b.isExploding || b.hp <= 0) continue;
    const hit = getSegmentAABBIntersection(ox, oy, ex, ey, b.x - 4, b.y - 4, b.x + b.w + 4, b.y + b.h + 4);
    if (hit && hit.hit) {
      const d = hit.t * probeLen;
      if (d < minDist) minDist = d;
    }
  }
  return minDist;
}

/**
 * Prawdziwy raycast LOS przeciwko poligonom ARENA_1_MOUNTAINS, glazom isCover, platformom ARENA_2..5 oraz beczkom.
 */
export function evaluateBotLineOfSight(botTarget, targetX, targetY, arenaId, groundY, brain) {
  if (!botTarget || !brain) return false;
  const ox = botTarget.x + (botTarget.w || 24) * 0.5;
  const oy = botTarget.y + 20;
  const dx = targetX - ox;
  const dy = targetY - oy;
  const totalDist = Math.hypot(dx, dy) || 1;
  const dirX = dx / totalDist;
  const dirY = dy / totalDist;
  const hasPolys = getSyncedPolys().length > 0;

  let hasLos = true;
  let losBlockedBy = null;
  let losHitDist = Infinity;
  let muzzleObstacleDist = Infinity;

  if (hasPolys) {
    const hit = traceArena1Ray(ox, oy, targetX, targetY);
    if (hit) {
      hasLos = false;
      losBlockedBy = hit.source;
      losHitDist = hit.t * totalDist;
      muzzleObstacleDist = losHitDist;
    } else {
      const probeLen = 130;
      const probeHit = traceArena1Ray(ox, oy, ox + dirX * probeLen, oy + dirY * probeLen);
      if (probeHit) {
        muzzleObstacleDist = probeHit.t * probeLen;
      }
    }
  } else {
    hasLos = hasClearLineOfSight(ox, oy, targetX, targetY, groundY);
    if (!hasLos) {
      losBlockedBy = 'obstacle';
      const probeLen = Math.min(totalDist, 140);
      if (!hasClearLineOfSight(ox, oy, ox + dirX * probeLen, oy + dirY * probeLen, groundY)) {
        muzzleObstacleDist = probeLen * 0.5;
        losHitDist = muzzleObstacleDist;
      } else {
        losHitDist = totalDist * 0.7;
      }
    } else {
      const probeLen = 130;
      if (!hasClearLineOfSight(ox, oy, ox + dirX * probeLen, oy + dirY * probeLen, groundY)) {
        muzzleObstacleDist = probeLen * 0.7;
      }
    }
  }

  const barrelDist = getMuzzleBarrelBlockingDist(ox, oy, dirX, dirY, 128);
  if (barrelDist < muzzleObstacleDist) {
    muzzleObstacleDist = barrelDist;
  }

  brain.hasLos = hasLos;
  brain.losBlockedBy = losBlockedBy;
  brain.losHitDist = losHitDist;
  brain.muzzleObstacleDist = muzzleObstacleDist;

  if (!hasLos && totalDist >= 180 && totalDist <= 520) {
    const apexX = (ox + targetX) * 0.5;
    const apexY = Math.min(oy, targetY) - 125;
    if (hasPolys) {
      brain.canLobGrenadeOverCover = !traceArena1Ray(ox, oy, apexX, apexY) && !traceArena1Ray(apexX, apexY, targetX, targetY);
    } else {
      brain.canLobGrenadeOverCover = hasClearLineOfSight(ox, oy, apexX, apexY, groundY) && hasClearLineOfSight(apexX, apexY, targetX, targetY, groundY);
    }
  } else {
    brain.canLobGrenadeOverCover = false;
  }

  if (!hasLos) {
    const leftClear = hasPolys ? !traceArena1Ray(ox - 105, oy, targetX, targetY) : hasClearLineOfSight(ox - 105, oy, targetX, targetY, groundY);
    const rightClear = hasPolys ? !traceArena1Ray(ox + 105, oy, targetX, targetY) : hasClearLineOfSight(ox + 105, oy, targetX, targetY, groundY);
    if (leftClear && !rightClear) brain.flankDir = -1;
    else if (rightClear && !leftClear) brain.flankDir = 1;
    else brain.flankDir = dx >= 0 ? 1 : -1;
  }

  return hasLos;
}

function isSameTeam(a, b) {
  if (!a || !b) return false;
  const tA = a.team;
  const tB = b.team;
  if (!tA || !tB) return false;
  if (String(tA).startsWith('FFA_') || String(tB).startsWith('FFA_')) return false;
  return tA === tB;
}

function isBotHoldingOverheadCover(botCenterX, feetY, arenaId) {
  const polys = getSyncedPolys();
  if (polys.length > 0) {
    for (let i = 0; i < polys.length; i++) {
      const m = polys[i];
      if (!m || !m._polyBounds) continue;
      if (botCenterX < m._polyBounds.minX || botCenterX > m._polyBounds.maxX) continue;
      if (m._polyBounds.minY < feetY - 110 && m._polyBounds.maxY < feetY - 40 && m._polyBounds.maxY >= feetY - 340) return true;
    }
  } else if (Array.isArray(ARENA_PLATFORMS)) {
    for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
      const p = ARENA_PLATFORMS[i];
      if (!p || p.solid === false || p.isVine || p.oneWay) continue;
      const py = p.y || 0;
      if (botCenterX >= p.x && botCenterX <= p.x + (p.w || 0) && py < feetY - 85 && py >= feetY - 340) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Skanuje zagrozenia (granaty 2.5s, flary #2/#3, VTOL, palace beczki, kwas, suwnice),
 * okazje wysadzenia beczek przy wrogu oraz zrzuty/bronie do przejecia (ZERO alokacji).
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

  // 1A. Lecace / tykajace granaty odlamkowe (lont 2.5 s)
  if (Array.isArray(activeProjectiles)) {
    for (let i = 0; i < activeProjectiles.length; i++) {
      const proj = activeProjectiles[i];
      if (!proj || proj.detonated || proj.state === 'GROUNDED' || typeof proj.fuse !== 'number') continue;
      const dist = Math.hypot(botCenterX - proj.x, botCenterY - proj.y);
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
          const dist = Math.hypot(botCenterX - flare.x, botCenterY - flare.y);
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
      const dist = Math.hypot(botCenterX - gun.aimPoint.x, botCenterY - gun.aimPoint.y);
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
      if (typeof mx === 'number' && Math.hypot(botCenterX - mx, botCenterY - (my || botCenterY)) < 215) {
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
      const distBot = Math.hypot(botCenterX - bx, botCenterY - by);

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
        const distEnemy = Math.hypot(enemyX - bx, enemyY - by);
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

  // 1F. Fala kwasu na ARENA_2 i suwnica na ARENA_5
  if (!brain.hazardActive && isArena2Id(effectiveId) && ACID_SURGE_SYSTEM) {
    if ((ACID_SURGE_SYSTEM.state === 'WARNING' || ACID_SURGE_SYSTEM.state === 'RISING' || ACID_SURGE_SYSTEM.state === 'FLOODED') && botTarget.y > 880) {
      brain.hazardActive = true;
      brain.hazardType = 'ACID';
      brain.hazardX = 2000;
      brain.hazardY = ACID_SURGE_SYSTEM.currentY || 720;
      brain.hazardRadius = 400;
      brain.hazardSafeDir = botCenterX < 2000 ? 1 : -1;
      brain.hazardUrgency = 2;
    }
  }
  if (!brain.hazardActive && isArena5Id(effectiveId) && typeof window !== 'undefined' && window.arena5State?.crane) {
    const crane = window.arena5State.crane;
    if ((crane.phase === 'WARNING' || crane.phase === 'FALLING') && crane.shape) {
      const dropLeft = crane.dropX - 18;
      const dropRight = crane.dropX + crane.shape.w * 100 + 18;
      if (botCenterX >= dropLeft && botCenterX <= dropRight) {
        brain.hazardActive = true;
        brain.hazardType = 'CRANE';
        brain.hazardX = (dropLeft + dropRight) * 0.5;
        brain.hazardY = crane.currentY || 0;
        brain.hazardRadius = (dropRight - dropLeft) * 0.5;
        brain.hazardSafeDir = Math.abs(botCenterX - dropLeft) <= Math.abs(botCenterX - dropRight) ? -1 : 1;
        brain.hazardUrgency = 2;
      }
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
        const d = Math.hypot(cx - botCenterX, cy - botCenterY);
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
      const distToEnemy = targetEnemy ? Math.hypot((targetEnemy.x + (targetEnemy.w || 24) * 0.5) - botCenterX, (targetEnemy.y + (targetEnemy.h || 70) * 0.5) - botCenterY) : Infinity;
      for (let i = 0; i < pickupState.droppedWeapons.length; i++) {
        const dw = pickupState.droppedWeapons[i];
        if (!dw || !dw.isGrounded || dw.life <= 0) continue;
        if (dw.weaponId === 'RPG7' && distToEnemy < 200) continue;
        const tier = WEAPON_TIER_MAP[dw.weaponId] ?? 1;
        if (tier <= curTier) continue;
        if (Math.abs(dw.y - feetY) > 220) continue;
        const d = Math.hypot(dw.x - botCenterX, dw.y - feetY);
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
