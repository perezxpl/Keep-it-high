// =========================================================================
// BOTVERTICALNAV.JS - AKTYWNY PATROL, WYJSCIE Z SZYBOW, OMIJANIE SUFITOW
// ORAZ ANTY-KOLIZJA 360-DEG TURBO DLA BOTOW (np. ARENA 2 / LABIRYNT V8)
// Czysty modul bez importow zwrotnych do bot.js / botNavigation.js / player.js
// ZERO alokacji obiektow/tablic w petli klatkowej, ZERO EMOJIS.
// =========================================================================

import { ARENA_PLATFORMS, customObstacles } from './obstacles/state.js';
import { getPolygonVerticalSpanAtX, isPlatformDropThroughAllowed } from './obstacles/polygonCollision.js';
import { arena5State, CELL_SIZE, COLS, BASE_FLOOR_Y } from './arenas/arena5/state.js';
import {
  getArena1WalkableLedges,
  getArenaHorizontalWidth,
  getWalkableSurfaceBelow,
  evaluateLookAheadEdge,
  isArena1Id,
  isArena2Id,
  isArena5Id,
  resolveArenaId
} from './botSensors.js';

const _wallProbeScratch = {
  hit: false,
  isWorldBorder: false,
  dist: Infinity,
  wallMinX: 0,
  wallMaxX: 0,
  wallTopY: 0,
  wallBottomY: 0,
  wallHeight: 0
};
const _leftWallScratch = {
  hit: false,
  isWorldBorder: false,
  dist: Infinity,
  wallMinX: 0,
  wallMaxX: 0,
  wallTopY: 0,
  wallBottomY: 0,
  wallHeight: 0
};
const _rightWallScratch = {
  hit: false,
  isWorldBorder: false,
  dist: Infinity,
  wallMinX: 0,
  wallMaxX: 0,
  wallTopY: 0,
  wallBottomY: 0,
  wallHeight: 0
};
const _shaftCheckScratch = {
  clear: true,
  safeClimbX: 0,
  ceilingY: -Infinity,
  clearance: 999
};
const _ceilCheckScratch = {
  blocked: false,
  ceilingY: -Infinity,
  obsMinX: 0,
  obsMaxX: 0,
  obsTopY: 0,
  exitLeftX: 0,
  exitRightX: 0,
  leftOpen: false,
  rightOpen: false,
  chosenDir: 0,
  chosenExitX: 0,
  isBorderShaft: false
};
const _patrolOutScratch = {
  x: 2000,
  y: 900,
  isCustomWaypoint: false
};
const _turboAvoidScratch = {
  adjusted: false,
  vecX: 0,
  vecY: 0,
  wallHit: false,
  wallTopY: 0
};
const _verticalEscapeTargetScratch = {
  active: false,
  targetX: 0,
  targetY: 0
};

let _cachedWaypoints = [];
let _cachedWpArenaId = null;
let _cachedWpPlatLen = -1;
let _cachedWpPlatHead = null;

function isSolidStructuralObstacle(plat) {
  if (!plat || plat.solid === false || plat.intact === false || plat.destroyed) return false;
  if (plat.isVine || plat.type === 'water' || plat.type === 'acid') return false;
  if (plat.blocksMovement === false) return false;
  if (isPlatformDropThroughAllowed(plat)) return false;
  if (typeof plat.hp === 'number' && plat.hp <= 0) return false;
  return true;
}

function getPlatformAABB(plat, out) {
  if (plat._polyBounds) {
    out.minX = plat._polyBounds.minX;
    out.maxX = plat._polyBounds.maxX;
    out.minY = plat._polyBounds.minY;
    out.maxY = plat._polyBounds.maxY;
    return out;
  }
  const x = typeof plat.x === 'number' ? plat.x : 0;
  const y = typeof plat.y === 'number' ? plat.y : 0;
  const w = plat.w ?? plat.width ?? 0;
  const h = plat.h ?? plat.height ?? plat.thickness ?? 24;
  out.minX = x;
  out.maxX = x + w;
  out.minY = y;
  out.maxY = y + h;
  return out;
}

const _boxScratch = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
const _boxScratch2 = { minX: 0, maxX: 0, minY: 0, maxY: 0 };

function getActiveArena5State() {
  return (typeof window !== 'undefined' && window.arena5State) ? window.arena5State : arena5State;
}

function hasBotJetpack(botTarget) {
  if (!botTarget) return false;
  if (botTarget.equipment && typeof botTarget.equipment.jetpack === 'boolean') {
    return botTarget.equipment.jetpack;
  }
  return (botTarget.jetMax || 0) > 0;
}

/**
 * Sprawdza bezalokacyjnie czy punkt (px, py) z marginesem koliduje ze stala przeszkoda lub granica mapy.
 */
export function isPointBlockedBySolidObstacle(px, py, padX = 12, padY = 12, arenaId = '') {
  const effectiveId = resolveArenaId(arenaId);
  const arenaW = getArenaHorizontalWidth(effectiveId);
  if (px - padX < 10 || px + padX > arenaW - 10) return true;
  if (py - padY < 10) return true;

  if (Array.isArray(ARENA_PLATFORMS)) {
    for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
      const plat = ARENA_PLATFORMS[i];
      if (!isSolidStructuralObstacle(plat)) continue;
      const b = getPlatformAABB(plat, _boxScratch);
      if (px + padX <= b.minX || px - padX >= b.maxX || py + padY <= b.minY || py - padY >= b.maxY) continue;
      if (plat.isClosedPolygon && Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
        const span = getPolygonVerticalSpanAtX(plat.polygon, Math.max(b.minX, Math.min(b.maxX, px)));
        if (!span) continue;
        if (py + padY > span.minY && py - padY < span.maxY) return true;
        continue;
      }
      return true;
    }
  }

  if (Array.isArray(customObstacles)) {
    for (let i = 0; i < customObstacles.length; i++) {
      const obs = customObstacles[i];
      if (!obs || obs.exploded || obs.solid === false) continue;
      const ox = obs.x || 0;
      const oy = typeof obs.y === 'number' ? obs.y : (1200 - (obs.relY || 0));
      const ow = obs.w || 40;
      const oh = obs.h || 24;
      if (px + padX > ox && px - padX < ox + ow && py + padY > oy && py - padY < oy + oh) {
        return true;
      }
    }
  }

  if (isArena5Id(effectiveId)) {
    const a5 = getActiveArena5State();
    if (a5 && a5.gridRows && a5.gridRows.size > 0) {
      const minCol = Math.max(0, Math.floor((px - padX) / CELL_SIZE));
      const maxCol = Math.min(COLS - 1, Math.floor((px + padX) / CELL_SIZE));
      const minRow = Math.max(0, Math.floor((BASE_FLOOR_Y - (py + padY)) / CELL_SIZE));
      const maxRow = Math.max(0, Math.floor((BASE_FLOOR_Y - (py - padY)) / CELL_SIZE));
      for (let r = minRow; r <= maxRow; r++) {
        const rowData = a5.gridRows.get(r);
        if (!rowData) continue;
        for (let c = minCol; c <= maxCol; c++) {
          const cell = rowData[c];
          if (cell && cell.hp > 0 && !cell.isFalling) return true;
        }
      }
    }
  }
  return false;
}

/**
 * Sprawdza czy poziomy korytarz [fromX..toX] na wysokosci sylwetki bota jest zablokowany solidna sciana/rura.
 */
export function isHorizontalCorridorBlocked(fromX, toX, bodyTopY, bodyBottomY, arenaId = '') {
  const effectiveId = resolveArenaId(arenaId);
  const arenaW = getArenaHorizontalWidth(effectiveId);
  const minX = Math.min(fromX, toX);
  const maxX = Math.max(fromX, toX);
  if (minX < 14 || maxX > arenaW - 14) return true;

  const yTop = bodyTopY + 10;
  const yBot = bodyBottomY - 10;
  if (yBot <= yTop) return false;

  if (Array.isArray(ARENA_PLATFORMS)) {
    for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
      const plat = ARENA_PLATFORMS[i];
      if (!isSolidStructuralObstacle(plat)) continue;
      if (plat.isCover && (plat.h || plat.height || 0) <= 68) continue;
      const b = getPlatformAABB(plat, _boxScratch);
      if (b.maxX <= minX || b.minX >= maxX || b.maxY <= yTop || b.minY >= yBot) continue;

      if (plat.isClosedPolygon && Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
        const sx0 = Math.max(minX, b.minX);
        const sx1 = Math.min(maxX, b.maxX);
        if (sx1 < sx0) continue;
        for (let s = 0; s < 4; s++) {
          const px = sx0 + ((sx1 - sx0) * s) / 3;
          const span = getPolygonVerticalSpanAtX(plat.polygon, px);
          if (span && span.maxY > yTop && span.minY < yBot) return true;
        }
        continue;
      }
      return true;
    }
  }

  return false;
}

/**
 * Sledzi w gore ciag polaczonych pionowych segmentow sciany/kolanka rury, aby wyznaczyc realny wallTopY.
 */
function traceContiguousWallStack(wallBox, botCenterX, maxCeilingGap) {
  let minX = wallBox.minX;
  let maxX = wallBox.maxX;
  let topY = wallBox.minY;
  let botY = wallBox.maxY;
  if (!Array.isArray(ARENA_PLATFORMS)) return wallBox;

  for (let pass = 0; pass < 3; pass++) {
    let expanded = false;
    for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
      const plat = ARENA_PLATFORMS[i];
      if (!isSolidStructuralObstacle(plat)) continue;
      if (plat.id === 'FLOOR' || plat.kind === 'floor') continue;
      const b = getPlatformAABB(plat, _boxScratch2);
      const pw = b.maxX - b.minX;
      // Nie sklejaj szerokiej podlogi ani sufitu wiszacego daleko nad glowa bota jako czesci sciany
      if (b.minY > topY + 24 && b.maxY > botY + 120 && pw > 600) continue;
      if (pw > 380 && b.minX < botCenterX - 40 && b.maxX > botCenterX + 40 && b.maxY < topY - 10) continue;

      const touchVert = (b.maxY >= topY - 36 && b.minY <= topY + 36);
      const nearHoriz = (b.minX <= maxX + 42 && b.maxX >= minX - 42);
      if (touchVert && nearHoriz && b.minY < topY - 2) {
        // Przy laczeniu z kolankiem pionowym unikaj poszerzania bounding boxa przez daleka rure pozioma
        if (pw <= 320 || b.maxY <= topY + 80) {
          topY = b.minY;
          if (pw <= 260) {
            if (b.minX < minX) minX = b.minX;
            if (b.maxX > maxX) maxX = b.maxX;
          }
          expanded = true;
        }
      }
      if (maxCeilingGap > 0 && b.minY <= botY + 28 && b.maxY >= botY - 28 && nearHoriz && b.maxY > botY + 2 && pw <= 260) {
        botY = b.maxY;
      }
    }
    if (!expanded) break;
  }

  wallBox.minX = minX;
  wallBox.maxX = maxX;
  wallBox.minY = topY;
  wallBox.maxY = botY;
  return wallBox;
}

function getPolygonWallXInYBand(poly, yTop, yBot, frontX, dir, maxDist) {
  let bestDist = Infinity;
  let bestHitX = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const segMinY = a.y < b.y ? a.y : b.y;
    const segMaxY = a.y > b.y ? a.y : b.y;
    if (segMaxY <= yTop || segMinY >= yBot) continue;

    // Intersect segment X range restricted to vertical overlap with [yTop, yBot]
    const dy = b.y - a.y;
    let x1 = a.x;
    let x2 = b.x;
    if (Math.abs(dy) > 1e-6) {
      const tLow = Math.max(0, Math.min(1, ((dy > 0 ? yTop : yBot) - a.y) / dy));
      const tHigh = Math.max(0, Math.min(1, ((dy > 0 ? yBot : yTop) - a.y) / dy));
      x1 = a.x + (b.x - a.x) * tLow;
      x2 = a.x + (b.x - a.x) * tHigh;
    }
    const segMinX = x1 < x2 ? x1 : x2;
    const segMaxX = x1 > x2 ? x1 : x2;
    let d = Infinity;
    let hx = 0;
    if (dir > 0) {
      if (segMaxX < frontX - 6 || segMinX > frontX + maxDist) continue;
      hx = Math.max(frontX - 6, segMinX);
      d = Math.max(0, hx - frontX);
    } else {
      if (segMinX > frontX + 6 || segMaxX < frontX - maxDist) continue;
      hx = Math.min(frontX + 6, segMaxX);
      d = Math.max(0, frontX - hx);
    }
    if (d < bestDist) {
      bestDist = d;
      bestHitX = hx;
    }
  }
  return bestDist < Infinity ? bestHitX : NaN;
}

/**
 * Sonda przed botem wykrywajaca wysoka pionowa sciane/rure lub granice mapy w kierunku dir.
 */
export function probeTallWallAhead(botTarget, dir, maxDist = 85, arenaId = '', out = _wallProbeScratch) {
  out.hit = false;
  out.isWorldBorder = false;
  out.dist = Infinity;
  out.wallMinX = 0;
  out.wallMaxX = 0;
  out.wallTopY = 0;
  out.wallBottomY = 0;
  out.wallHeight = 0;
  if (!botTarget || !dir) return out;

  const effectiveId = resolveArenaId(arenaId);
  const arenaW = getArenaHorizontalWidth(effectiveId);
  const bW = botTarget.w || 24;
  const bH = botTarget.h || 70;
  const botCenterX = botTarget.x + bW * 0.5;
  const frontX = dir > 0 ? (botTarget.x + bW) : botTarget.x;
  const bodyTopY = botTarget.y + 6;
  const feetY = botTarget.y + bH;
  const bodyBotY = feetY - 8;

  // 1. Sprawdz granice mapy
  const borderDist = dir > 0 ? (arenaW - frontX) : frontX;
  if (borderDist <= maxDist) {
    out.hit = true;
    out.isWorldBorder = true;
    out.dist = Math.max(0, borderDist);
    out.wallMinX = dir > 0 ? arenaW : 0;
    out.wallMaxX = dir > 0 ? arenaW : 0;
    out.wallTopY = 0;
    out.wallBottomY = feetY;
    out.wallHeight = feetY;
  }

  let bestDist = out.dist;
  let bestMinX = out.wallMinX;
  let bestMaxX = out.wallMaxX;
  let bestTopY = out.wallTopY;
  let bestBotY = out.wallBottomY;
  let bestHit = out.hit;
  let bestIsBorder = out.isWorldBorder;

  if (Array.isArray(ARENA_PLATFORMS)) {
    for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
      const plat = ARENA_PLATFORMS[i];
      if (!isSolidStructuralObstacle(plat)) continue;
      if (plat.id === 'FLOOR' || plat.kind === 'floor') continue;
      if (plat.isCover && (plat.h || plat.height || 0) <= 68) continue;

      const b = getPlatformAABB(plat, _boxScratch);
      if (b.maxY <= bodyTopY || b.minY >= bodyBotY) continue;
      // Odrzuc poziome podlogi przy samych stopach
      if (b.minY >= feetY - 14) continue;

      let dist = Infinity;
      if (plat.isClosedPolygon && Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
        const hitX = getPolygonWallXInYBand(plat.polygon, bodyTopY, bodyBotY, frontX, dir, maxDist);
        if (isNaN(hitX)) continue;
        dist = Math.max(0, dir > 0 ? (hitX - frontX) : (frontX - hitX));
      } else if (dir > 0) {
        if (b.maxX < frontX - 2 || b.minX > frontX + maxDist) continue;
        dist = b.minX >= frontX - 6 ? Math.max(0, b.minX - frontX) : Infinity;
      } else {
        if (b.minX > frontX + 2 || b.maxX < frontX - maxDist) continue;
        dist = b.maxX <= frontX + 6 ? Math.max(0, frontX - b.maxX) : Infinity;
      }
      if (!isFinite(dist) || dist >= bestDist) continue;

      bestHit = true;
      bestIsBorder = false;
      bestDist = dist;
      bestMinX = b.minX;
      bestMaxX = b.maxX;
      bestTopY = b.minY;
      bestBotY = b.maxY;
    }
  }

  if (bestHit && !bestIsBorder) {
    _boxScratch.minX = bestMinX;
    _boxScratch.maxX = bestMaxX;
    _boxScratch.minY = bestTopY;
    _boxScratch.maxY = bestBotY;
    traceContiguousWallStack(_boxScratch, botCenterX, 0);
    out.hit = true;
    out.isWorldBorder = false;
    out.dist = bestDist;
    out.wallMinX = _boxScratch.minX;
    out.wallMaxX = _boxScratch.maxX;
    out.wallTopY = _boxScratch.minY;
    out.wallBottomY = _boxScratch.maxY;
    out.wallHeight = Math.max(0, feetY - out.wallTopY);
  } else if (bestHit) {
    out.hit = true;
    out.isWorldBorder = true;
    out.dist = bestDist;
    out.wallMinX = bestMinX;
    out.wallMaxX = bestMaxX;
    out.wallTopY = bestTopY;
    out.wallBottomY = bestBotY;
    out.wallHeight = feetY;
  }
  return out;
}

/**
 * Sprawdza pionowa kolumne powietrza nad botem w okolicach climbX do targetTopY.
 */
export function checkVerticalShaftClearance(botTarget, climbX, targetTopY, arenaId = '', out = _shaftCheckScratch) {
  out.clear = true;
  out.safeClimbX = climbX;
  out.ceilingY = -Infinity;
  out.clearance = 999;
  if (!botTarget) return out;

  const effectiveId = resolveArenaId(arenaId);
  const arenaW = getArenaHorizontalWidth(effectiveId);
  const bW = botTarget.w || 24;
  const halfW = bW * 0.5;
  const edgePad = halfW + 6;
  const probeHalf = Math.max(12, halfW + 2);
  const headY = botTarget.y;
  const topLim = Math.min(targetTopY, headY - 120);

  let bestClear = false;
  let bestX = Math.max(edgePad, Math.min(arenaW - edgePad, climbX));
  let bestCeilY = -Infinity;
  let bestClearance = -1;

  for (let o = 0; o < 3; o++) {
    const offset = o === 0 ? 0 : (o === 1 ? -20 : 20);
    if (o > 0 && (climbX + offset < edgePad || climbX + offset > arenaW - edgePad)) continue;
    const cx = Math.max(edgePad, Math.min(arenaW - edgePad, climbX + offset));
    let lowestCeil = -Infinity;

    if (Array.isArray(ARENA_PLATFORMS)) {
      for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
        const plat = ARENA_PLATFORMS[i];
        if (!isSolidStructuralObstacle(plat)) continue;
        const b = getPlatformAABB(plat, _boxScratch);
        if (cx + probeHalf <= b.minX || cx - probeHalf >= b.maxX) continue;
        if (b.minY >= headY - 4) continue;
        let ceilY = b.maxY;
        if (plat.isClosedPolygon && Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
          const span = getPolygonVerticalSpanAtX(plat.polygon, Math.max(b.minX, Math.min(b.maxX, cx)));
          if (!span || span.minY >= headY - 4) continue;
          ceilY = span.maxY;
        }
        if (ceilY <= headY + 10 && ceilY >= topLim && ceilY > lowestCeil) {
          lowestCeil = ceilY;
        }
      }
    }

    if (isArena5Id(effectiveId)) {
      const a5 = getActiveArena5State();
      if (a5 && a5.gridRows && a5.gridRows.size > 0) {
        const minCol = Math.max(0, Math.floor((cx - 16) / CELL_SIZE));
        const maxCol = Math.min(COLS - 1, Math.floor((cx + 16) / CELL_SIZE));
        const minRow = Math.max(0, Math.floor((BASE_FLOOR_Y - headY) / CELL_SIZE));
        const maxRow = Math.max(0, Math.ceil((BASE_FLOOR_Y - topLim) / CELL_SIZE));
        for (let r = minRow; r <= maxRow; r++) {
          const rowData = a5.gridRows.get(r);
          if (!rowData) continue;
          for (let c = minCol; c <= maxCol; c++) {
            const cell = rowData[c];
            if (!cell || cell.hp <= 0 || cell.isFalling) continue;
            const cb = cell.y + (cell.h || CELL_SIZE);
            if (cb <= headY + 10 && cb >= topLim && cb > lowestCeil) lowestCeil = cb;
          }
        }
      }
    }

    const isClear = (lowestCeil === -Infinity || lowestCeil <= targetTopY + 12);
    const clr = lowestCeil === -Infinity ? 999 : Math.max(0, headY - lowestCeil);
    if (isClear && (!bestClear || o === 0)) {
      bestClear = true;
      bestX = cx;
      bestCeilY = lowestCeil;
      bestClearance = clr;
      if (o === 0) break;
    } else if (!bestClear && clr > bestClearance) {
      bestX = cx;
      bestCeilY = lowestCeil;
      bestClearance = clr;
    }
  }

  out.clear = bestClear;
  out.safeClimbX = bestX;
  out.ceilingY = bestCeilY;
  out.clearance = bestClearance;
  return out;
}

/**
 * Zwraca buforowana liste rzeczywistych wielopoziomowych punktow patrolu dla biezacej areny.
 */
export function getArenaPatrolWaypoints(arenaId = '') {
  const effectiveId = resolveArenaId(arenaId);
  const platLen = Array.isArray(ARENA_PLATFORMS) ? ARENA_PLATFORMS.length : 0;
  const platHead = platLen > 0 ? ARENA_PLATFORMS[0] : null;

  if (
    _cachedWaypoints.length > 0 &&
    _cachedWpArenaId === effectiveId &&
    _cachedWpPlatLen === platLen &&
    _cachedWpPlatHead === platHead
  ) {
    return _cachedWaypoints;
  }

  const list = [];
  const arenaW = getArenaHorizontalWidth(effectiveId);

  if (isArena1Id(effectiveId)) {
    const ledges = getArena1WalkableLedges();
    for (let i = 0; i < ledges.length; i++) {
      const l = ledges[i];
      if (!l || l.width < 80) continue;
      list.push({ x: Math.max(260, Math.min(arenaW - 260, l.midX)), y: l.surfaceY - 72 });
    }
  } else if (isArena5Id(effectiveId)) {
    const xs = [260, 560, 800, 1040, 1340];
    for (let i = 0; i < xs.length; i++) {
      list.push({ x: xs[i], y: BASE_FLOOR_Y - 72 });
    }
  } else if (Array.isArray(ARENA_PLATFORMS)) {
    const minBoundX = 260;
    const maxBoundX = Math.max(minBoundX + 100, arenaW - 260);
    for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
      const plat = ARENA_PLATFORMS[i];
      if (!plat || plat.solid === false || plat.isWall || plat.isCover || plat.isVine || plat.isClosedPolygon || plat.intact === false || plat.type === 'water') continue;
      const w = plat.w ?? plat.width ?? 0;
      const h = plat.h ?? plat.height ?? plat.thickness ?? 24;
      if (w < 140 || w < h) continue;
      const topY = typeof plat.y === 'number' ? plat.y : 900;
      if (topY < 110) continue;
      const segs = Math.max(1, Math.floor(w / 520));
      for (let s = 0; s < segs; s++) {
        const rawX = (plat.x || 0) + ((s + 0.5) * w) / segs;
        const px = Math.max(minBoundX, Math.min(maxBoundX, rawX));
        if (px < (plat.x || 0) + 40 || px > (plat.x || 0) + w - 40) continue;
        if (!isPointBlockedBySolidObstacle(px, topY - 36, 14, 24, effectiveId)) {
          list.push({ x: px, y: topY - 72 });
        }
      }
    }
  }

  if (list.length === 0) {
    list.push({ x: Math.round(arenaW * 0.5), y: isArena2Id(effectiveId) ? 920 : 1200 });
  }

  _cachedWaypoints = list;
  _cachedWpArenaId = effectiveId;
  _cachedWpPlatLen = platLen;
  _cachedWpPlatHead = platHead;
  return _cachedWaypoints;
}

/**
 * Aktywny wielopoziomowy PATROL (Krok 2.1): bot bez LOS/LKP nigdy nie stoi zamrozony na krotkiej rurze.
 */
export function resolveActivePatrolWaypoint(botTarget, brain, modeObj, currentArenaId = '', groundY = 1200, out = _patrolOutScratch) {
  const effectiveId = resolveArenaId(currentArenaId);
  const arenaW = getArenaHorizontalWidth(effectiveId);
  const fallbackX = isArena1Id(effectiveId) ? 2000 : (isArena2Id(effectiveId) ? 2000 : (isArena5Id(effectiveId) ? 800 : Math.round(arenaW * 0.5)));
  const fallbackY = isArena1Id(effectiveId) ? 1850 : (isArena2Id(effectiveId) ? 920 : groundY);

  if (!botTarget || !brain) {
    out.x = fallbackX;
    out.y = fallbackY;
    out.isCustomWaypoint = false;
    return out;
  }

  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const hasRealModeObj = !!(modeObj && modeObj.active && modeObj.kind !== 'PATROL_CENTER');

  if (hasRealModeObj && !brain.patrolWaypointActive) {
    const dMode = Math.sqrt((modeObj.x - botCenterX) ** 2 + (modeObj.y - botTarget.y) ** 2);
    if (dMode < (brain.patrolWaypointBestDist - 22)) {
      brain.patrolWaypointBestDist = dMode;
      brain.patrolWaypointStallFrames = 0;
    } else {
      brain.patrolWaypointStallFrames = (brain.patrolWaypointStallFrames || 0) + 1;
    }
    if (dMode >= 75 && brain.patrolWaypointStallFrames < 110) {
      out.x = modeObj.x;
      out.y = modeObj.y;
      out.isCustomWaypoint = false;
      return out;
    }
  }

  let needNew = !brain.patrolWaypointActive;
  if (brain.patrolWaypointActive) {
    const curDist = Math.sqrt((brain.patrolTargetX - botCenterX) ** 2 + (brain.patrolTargetY - botTarget.y) ** 2);
    if (curDist < 75) {
      needNew = true;
    } else {
      if (curDist < (brain.patrolWaypointBestDist - 22)) {
        brain.patrolWaypointBestDist = curDist;
        brain.patrolWaypointStallFrames = 0;
      } else {
        brain.patrolWaypointStallFrames = (brain.patrolWaypointStallFrames || 0) + 1;
      }
      if (brain.patrolWaypointStallFrames >= 110) {
        needNew = true;
      }
    }
  }

  if (needNew) {
    const wps = getArenaPatrolWaypoints(effectiveId);
    const botIdx = Math.abs(botTarget.botIndex || 0);
    const leftWall = probeTallWallAhead(botTarget, -1, 75, effectiveId, _leftWallScratch);
    const rightWall = probeTallWallAhead(botTarget, 1, 75, effectiveId, _rightWallScratch);
    const openRight = !rightWall.hit;
    const openLeft = !leftWall.hit;
    const startIdx = (Math.max(0, (brain.patrolWaypointHoldIndex || -1) + 1) + botIdx * 3 + (brain.tickCounter % wps.length)) % wps.length;

    let bestWp = null;
    let bestIdx = 0;
    let bestScore = -Infinity;

    for (let k = 0; k < wps.length; k++) {
      const idx = (startIdx + k) % wps.length;
      const wp = wps[idx];
      const dx = wp.x - botCenterX;
      const dy = wp.y - botTarget.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist <= 260) continue;

      let score = 0;
      if (dist >= 340 && dist <= 1350) score += 80;
      else if (dist > 1350) score += 20;
      if (Math.abs(dy) > 110) score += 55;
      if (dx > 0 && openRight) score += 45;
      else if (dx < 0 && openLeft) score += 45;
      if (idx !== brain.patrolWaypointHoldIndex) score += 30;
      // Rozbicie na indeks bota, aby sojusznicy patrolowali rozne rejony
      score += ((idx + botIdx * 5) % 7) * 6;
      if (isArena2Id(effectiveId) && wp.y > 2200) score -= 25;

      if (score > bestScore) {
        bestScore = score;
        bestWp = wp;
        bestIdx = idx;
      }
    }

    if (!bestWp) {
      const dir = (openRight && !openLeft) ? 1 : ((openLeft && !openRight) ? -1 : (botCenterX < arenaW * 0.5 ? 1 : -1));
      const tx = Math.max(260, Math.min(arenaW - 260, botCenterX + dir * 420));
      brain.patrolTargetX = tx;
      brain.patrolTargetY = fallbackY;
      brain.patrolWaypointHoldIndex = -1;
    } else {
      brain.patrolTargetX = bestWp.x;
      brain.patrolTargetY = bestWp.y;
      brain.patrolWaypointHoldIndex = bestIdx;
    }
    brain.patrolWaypointActive = true;
    brain.patrolWaypointStallFrames = 0;
    brain.patrolWaypointBestDist = Math.sqrt((brain.patrolTargetX - botCenterX) ** 2 + (brain.patrolTargetY - botTarget.y) ** 2);
  }

  out.x = brain.patrolTargetX;
  out.y = brain.patrolTargetY;
  out.isCustomWaypoint = true;
  return out;
}

function resolveOpenSideExit(botTarget, botCenterX, botCenterY, headY, feetY, edgeX, dir, targetTopY, arenaW, effectiveId) {
  const bW = botTarget.w || 24;
  const botHalfW = bW * 0.5;
  const gapWidth = dir < 0 ? edgeX : (arenaW - edgeX);
  if (gapWidth < bW + 16) return NaN;

  if (gapWidth <= 240) {
    const rawMid = dir < 0 ? (edgeX - gapWidth * 0.5) : (edgeX + gapWidth * 0.5);
    const midGapX = dir < 0
      ? Math.max(botHalfW + 8, Math.min(edgeX - botHalfW - 6, rawMid))
      : Math.min(arenaW - botHalfW - 8, Math.max(edgeX + botHalfW + 6, rawMid));
    const hasFuelForAir = hasBotJetpack(botTarget) && (botTarget.jetFuel || 0) >= (botTarget.jetMax || 144) * 0.25;
    const groundedCand = edgeX + dir * 52;
    const tightCand = edgeX + dir * Math.min(44, Math.max(botHalfW + 8, gapWidth * 0.35));
    for (let i = 0; i < 3; i++) {
      const candX = i === 0 ? groundedCand : (i === 1 ? midGapX : tightCand);
      if (candX < botHalfW + 8 || candX > arenaW - botHalfW - 8) continue;
      if (i === 0) {
        if (!botTarget.onGround || gapWidth < 90) continue;
        const gSurf = getWalkableSurfaceBelow(candX, feetY - 12, effectiveId);
        if (gSurf === null || gSurf > feetY + 45) continue;
      } else if (botTarget.onGround) {
        const surf = getWalkableSurfaceBelow(candX, feetY - 12, effectiveId);
        if (surf === null && !hasFuelForAir) continue;
      }
      if (isHorizontalCorridorBlocked(botCenterX, candX, headY, feetY, effectiveId)) continue;
      if (isPointBlockedBySolidObstacle(candX, botCenterY, botHalfW, 24, effectiveId)) continue;
      const shaft = checkVerticalShaftClearance(botTarget, candX, targetTopY, effectiveId, _shaftCheckScratch);
      if (shaft.clear) return shaft.safeClimbX;
    }
    return NaN;
  }

  for (let i = 0; i < 3; i++) {
    const m = i === 0 ? 128 : (i === 1 ? 72 : 44);
    const candX = edgeX + dir * m;
    if (candX < 65 || candX > arenaW - 65) continue;
    if (isHorizontalCorridorBlocked(botCenterX, candX, headY, feetY, effectiveId)) continue;
    if (isPointBlockedBySolidObstacle(candX, botCenterY, 13, 24, effectiveId)) continue;
    const shaft = checkVerticalShaftClearance(botTarget, candX, targetTopY, effectiveId, _shaftCheckScratch);
    if (shaft.clear) return shaft.safeClimbX;
  }
  return NaN;
}

/**
 * Wykrywanie celu bezposrednio nad sufitem/rura (Krok 2.3): blokuje bicie glowa w spod rury
 * i odrzuca strone kolanka zamknieta pionowa rura lub granica mapy.
 */
export function evaluateTargetAboveBlocked(botTarget, goalX, goalY, currentArenaId = '', brain = null, out = _ceilCheckScratch) {
  out.blocked = false;
  out.ceilingY = -Infinity;
  out.obsMinX = 0;
  out.obsMaxX = 0;
  out.obsTopY = 0;
  out.exitLeftX = 0;
  out.exitRightX = 0;
  out.leftOpen = false;
  out.rightOpen = false;
  out.chosenDir = 0;
  out.chosenExitX = goalX;
  out.isBorderShaft = false;

  if (!botTarget || botTarget.isDead || (brain && brain.state === 'RECOVER')) {
    if (brain) brain.targetAboveBlocked = false;
    return out;
  }
  if (typeof goalY !== 'number' || isNaN(goalY) || goalY >= botTarget.y - 65) {
    if (brain) brain.targetAboveBlocked = false;
    return out;
  }

  const effectiveId = resolveArenaId(currentArenaId);
  const isA1 = isArena1Id(effectiveId);
  const arenaW = getArenaHorizontalWidth(effectiveId);
  const bW = botTarget.w || 24;
  const bH = botTarget.h || 70;
  const botCenterX = botTarget.x + bW * 0.5;
  const headY = botTarget.y;
  const botCenterY = headY + bH * 0.5;
  const feetY = headY + bH;
  const minScanY = Math.max(goalY - 16, headY - 340);

  let found = false;
  let lowestCeilingY = -Infinity;
  let obsMinX = 0;
  let obsMaxX = 0;
  let obsTopY = headY - 160;

  if (Array.isArray(ARENA_PLATFORMS)) {
    for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
      const plat = ARENA_PLATFORMS[i];
      if (!isSolidStructuralObstacle(plat)) continue;
      const b = getPlatformAABB(plat, _boxScratch);
      const inBorderChimney = (b.minX <= 260 && botCenterX < b.minX) || (arenaW - b.maxX <= 260 && botCenterX > b.maxX);
      const bodyCheckHalf = inBorderChimney ? (bW * 0.5 + 4) : 35;
      if (botCenterX + bodyCheckHalf <= b.minX || botCenterX - bodyCheckHalf >= b.maxX) continue;
      if (b.minY >= headY - 4) continue;

      let ceilY = b.maxY;
      if (plat.isClosedPolygon && Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
        const span = getPolygonVerticalSpanAtX(plat.polygon, Math.max(b.minX, Math.min(b.maxX, botCenterX)));
        if (!span || span.minY >= headY - 4) continue;
        ceilY = span.maxY;
        const clearance = headY - ceilY;
        // Zachowaj kontrakt Areny 1 (Test 9 komin: przeswit ~397 px i duzy |dx|)
        if (isA1 && clearance >= 115 && !(Math.abs(goalX - botCenterX) < 180 && clearance < 260)) continue;
      }

      if (ceilY <= headY + 16 && ceilY >= minScanY && b.minY >= goalY - 40 && ceilY > lowestCeilingY) {
        found = true;
        lowestCeilingY = ceilY;
        obsMinX = b.minX;
        obsMaxX = b.maxX;
        obsTopY = b.minY;
      }
    }
  }

  if (!found) {
    if (brain) brain.targetAboveBlocked = false;
    return out;
  }

  // Scal sasiednie segmenty poziomego sufitu oraz nadrzedna rure nad drobnymi uchwytami (bez przeskakiwania wylomow >= 60 px)
  if (Array.isArray(ARENA_PLATFORMS)) {
    for (let pass = 0; pass < 4; pass++) {
      let grew = false;
      for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
        const plat = ARENA_PLATFORMS[i];
        if (!isSolidStructuralObstacle(plat)) continue;
        const b = getPlatformAABB(plat, _boxScratch2);
        if (b.minY >= headY - 4) continue;
        if (b.maxX - b.minX > 900 && plat.id === 'FLOOR') continue;
        const sameBand = (b.maxY >= lowestCeilingY - 60 && b.maxY <= lowestCeilingY + 60);
        const touchesTop = (b.maxY >= obsTopY - 36 && b.minY <= obsTopY + 12 && b.maxX >= obsMinX - 4 && b.minX <= obsMaxX + 4 && b.minY >= goalY - 40);
        if (touchesTop && (b.minX < obsMinX || b.maxX > obsMaxX || b.minY < obsTopY)) {
          if (b.minX < obsMinX) obsMinX = b.minX;
          if (b.maxX > obsMaxX) obsMaxX = b.maxX;
          if (b.minY < obsTopY) obsTopY = b.minY;
          if (b.maxY < lowestCeilingY && b.maxY > goalY) lowestCeilingY = b.maxY;
          grew = true;
          continue;
        }
        if (!sameBand) continue;
        const nearLeft = (b.maxX >= obsMinX - 60 && b.minX < obsMinX);
        const nearRight = (b.minX <= obsMaxX + 60 && b.maxX > obsMaxX);
        if (nearLeft) {
          obsMinX = b.minX;
          if (b.minY < obsTopY) obsTopY = b.minY;
          grew = true;
        } else if (nearRight) {
          obsMaxX = b.maxX;
          if (b.minY < obsTopY) obsTopY = b.minY;
          grew = true;
        }
      }
      if (!grew) break;
    }
  }

  const targetTopY = Math.min(goalY, obsTopY - 40);
  const resolvedLeftX = resolveOpenSideExit(botTarget, botCenterX, botCenterY, headY, feetY, obsMinX, -1, targetTopY, arenaW, effectiveId);
  const resolvedRightX = resolveOpenSideExit(botTarget, botCenterX, botCenterY, headY, feetY, obsMaxX, 1, targetTopY, arenaW, effectiveId);

  let leftOpen = !isNaN(resolvedLeftX);
  let rightOpen = !isNaN(resolvedRightX);
  const exitLeftX = leftOpen ? resolvedLeftX : Math.max(75, obsMinX - 128);
  const exitRightX = rightOpen ? resolvedRightX : Math.min(arenaW - 75, obsMaxX + 128);

  // Jesli nad wyjsciem jest przeszkoda wyzej, nadal preferuj droge bez pionowej sciany obok (nie otwieraj za waskiej szczeliny)
  if (!leftOpen && !rightOpen) {
    const leftGapWidth = obsMinX;
    const rightGapWidth = arenaW - obsMaxX;
    const leftCandX = Math.max(bW * 0.5 + 8, obsMinX - 44);
    const rightCandX = Math.min(arenaW - bW * 0.5 - 8, obsMaxX + 44);
    const leftWallBlocked = (leftGapWidth < bW + 16) ||
      isHorizontalCorridorBlocked(botCenterX, leftCandX, headY, feetY, effectiveId) ||
      isPointBlockedBySolidObstacle(leftCandX, botCenterY, 13, 24, effectiveId);
    const rightWallBlocked = (rightGapWidth < bW + 16) ||
      isHorizontalCorridorBlocked(botCenterX, rightCandX, headY, feetY, effectiveId) ||
      isPointBlockedBySolidObstacle(rightCandX, botCenterY, 13, 24, effectiveId);
    leftOpen = !leftWallBlocked;
    rightOpen = !rightWallBlocked;
  }

  if (botTarget.onGround) {
    if (leftOpen && rightOpen && evaluateLookAheadEdge(botTarget, -1, effectiveId, null) === 'ABYSS_CLIFF' && getWalkableSurfaceBelow(exitLeftX, feetY - 12, effectiveId) === null) {
      leftOpen = false;
    } else if (rightOpen && leftOpen && evaluateLookAheadEdge(botTarget, 1, effectiveId, null) === 'ABYSS_CLIFF' && getWalkableSurfaceBelow(exitRightX, feetY - 12, effectiveId) === null) {
      rightOpen = false;
    }
  }

  let chosenDir = 0;
  if (brain && (brain.targetAboveLockTimer || 0) > 0 && brain.targetAboveExitDir !== 0) {
    if (brain.targetAboveExitDir < 0 && leftOpen) chosenDir = -1;
    else if (brain.targetAboveExitDir > 0 && rightOpen) chosenDir = 1;
  }

  if (chosenDir === 0) {
    if (leftOpen && !rightOpen) chosenDir = -1;
    else if (rightOpen && !leftOpen) chosenDir = 1;
    else if (!leftOpen && !rightOpen) chosenDir = botCenterX >= arenaW * 0.5 ? -1 : 1;
    else {
      const distL = Math.abs(botCenterX - exitLeftX);
      const distR = Math.abs(exitRightX - botCenterX);
      const costL = distL + Math.abs(goalX - exitLeftX) * 0.25;
      const costR = distR + Math.abs(goalX - exitRightX) * 0.25;
      chosenDir = costL <= costR ? -1 : 1;
    }
  }

  const chosenExitX = chosenDir < 0 ? exitLeftX : exitRightX;
  const isBorderShaft = (chosenDir < 0 && leftOpen && obsMinX <= 260) || (chosenDir > 0 && rightOpen && (arenaW - obsMaxX) <= 260);
  out.blocked = true;
  out.ceilingY = lowestCeilingY;
  out.obsMinX = obsMinX;
  out.obsMaxX = obsMaxX;
  out.obsTopY = obsTopY;
  out.exitLeftX = exitLeftX;
  out.exitRightX = exitRightX;
  out.leftOpen = leftOpen;
  out.rightOpen = rightOpen;
  out.chosenDir = chosenDir;
  out.chosenExitX = chosenExitX;
  out.isBorderShaft = isBorderShaft;

  if (brain) {
    brain.targetAboveBlocked = true;
    brain.targetAboveExitX = chosenExitX;
    brain.targetAboveExitDir = chosenDir;
    brain.targetAboveClearY = Math.min(goalY, obsTopY - 52);
    brain.targetAboveLockTimer = Math.max(brain.targetAboveLockTimer || 0, leftOpen !== rightOpen ? 95 : 55);
    if (leftOpen !== rightOpen) {
      brain.underhangLockTimer = Math.max(brain.underhangLockTimer || 0, 80);
    }
    brain.climbShaftExitActive = isBorderShaft;
    brain.overheadObstacleMinX = obsMinX;
    brain.overheadObstacleMaxX = obsMaxX;
    brain.overheadObstacleTopY = obsTopY;
  }
  return out;
}

/**
 * Inicjuje lub kontynuuje stan VERTICAL_ESCAPE (Krok 2.2) w pionowych szybach i przy wysokich rurach.
 */
export function updateBotVerticalEscape(botTarget, bKeys, targetX, targetY, currentArenaId = '', brain = null, outTarget = _verticalEscapeTargetScratch) {
  outTarget.active = false;
  outTarget.targetX = targetX;
  outTarget.targetY = targetY;
  if (!botTarget || !brain || botTarget.isDead) return outTarget;

  if ((brain.verticalEscapeCooldown || 0) > 0) brain.verticalEscapeCooldown--;

  if (brain.hazardActive || brain.state === 'RECOVER' || brain.state === 'EVADE_HAZARD' || brain.state === 'TAKE_COVER') {
    brain.verticalEscapeActive = false;
    brain.verticalEscapePhase = 'NONE';
    return outTarget;
  }

  const navWantsDrop = !!(brain.navActive && (brain.navWantsDrop || brain.navEdgeType === 1));
  const navWantsWalk = !!(brain.navActive && brain.navEdgeType === 0 && !brain.navWantsFly);
  if (brain.verticalEscapeActive && (navWantsDrop || (brain.verticalEscapePhase === 'CLEAR_LIP' && navWantsWalk && botTarget.y <= brain.verticalEscapeWallTopY + 12))) {
    brain.verticalEscapeActive = false;
    brain.verticalEscapePhase = 'NONE';
    brain.verticalEscapeCooldown = 25;
    return outTarget;
  }

  const effectiveId = resolveArenaId(currentArenaId);
  const arenaW = getArenaHorizontalWidth(effectiveId);
  const bW = botTarget.w || 24;
  const botCenterX = botTarget.x + bW * 0.5;
  const jetMax = botTarget.jetMax || 144;
  const fuelRatio = jetMax > 0 ? ((botTarget.jetFuel || 0) / jetMax) : 0;

  if (!brain.verticalEscapeActive) {
    if ((brain.verticalEscapeCooldown || 0) > 0 || !hasBotJetpack(botTarget) || fuelRatio < 0.25) return outTarget;
    if (brain.state === 'ENGAGE' && brain.hasLos) return outTarget;
    if (navWantsDrop || brain.overheadBlocked || (!botTarget.onGround && (botTarget.vy || 0) > 1.0 && brain.navActive && !brain.navWantsFly)) return outTarget;
    if (brain.verticalFlankMode === 'DROP_DOWN' && (brain.stuckWindowFrames || 0) < 20) return outTarget;

    const left = probeTallWallAhead(botTarget, -1, 240, effectiveId, _leftWallScratch);
    const right = probeTallWallAhead(botTarget, 1, 240, effectiveId, _rightWallScratch);
    const leftTall = left.hit && (left.isWorldBorder ? left.dist <= 145 : left.wallHeight > 95);
    const rightTall = right.hit && (right.isWorldBorder ? right.dist <= 145 : right.wallHeight > 95);
    const inShaftPocket = leftTall && rightTall && ((left.hit && !left.isWorldBorder && left.wallHeight > 95) || (right.hit && !right.isWorldBorder && right.wallHeight > 95));

    let chosenWallDir = 0;
    let wall = null;
    if (inShaftPocket && (!brain.navActive || botTarget.onGround || (brain.stuckWindowFrames || 0) >= 14)) {
      if (!left.isWorldBorder && (right.isWorldBorder || left.wallTopY >= right.wallTopY)) {
        chosenWallDir = -1;
        wall = left;
      } else {
        chosenWallDir = 1;
        wall = right;
      }
    } else if (brain.navActive || (brain.verticalFlankMode === 'DROP_DOWN' && (brain.stuckWindowFrames || 0) < 20)) {
      return outTarget;
    } else {
      const wantDir = (bKeys && bKeys.right) ? 1 : ((bKeys && bKeys.left) ? -1 : (targetX > botCenterX + 35 ? 1 : (targetX < botCenterX - 35 ? -1 : 0)));
      const candWall = wantDir > 0 ? right : (wantDir < 0 ? left : null);
      const isWallStuck = !!(candWall && candWall.hit && !candWall.isWorldBorder && candWall.wallHeight > 95 && (
        (brain.stuckWindowFrames || 0) >= 14 ||
        (botTarget._stuckTimer || 0) >= 14
      ));
      if (isWallStuck) {
        chosenWallDir = wantDir;
        wall = candWall;
      }
    }

    if (!wall || !chosenWallDir) return outTarget;

    const escapeTargetY = Math.max(80, wall.wallTopY - 58);
    let idealClimbX;
    if (chosenWallDir > 0) {
      const leftBound = left.isWorldBorder ? 36 : (left.hit ? left.wallMaxX + 26 : Math.max(36, wall.wallMinX - 110));
      idealClimbX = Math.max(leftBound, Math.min(wall.wallMinX - 42, (leftBound + wall.wallMinX) * 0.5));
    } else {
      const rightBound = right.isWorldBorder ? (arenaW - 36) : (right.hit ? right.wallMinX - 26 : Math.min(arenaW - 36, wall.wallMaxX + 110));
      idealClimbX = Math.min(rightBound, Math.max(wall.wallMaxX + 42, (rightBound + wall.wallMaxX) * 0.5));
    }

    const shaft = checkVerticalShaftClearance(botTarget, idealClimbX, escapeTargetY, effectiveId, _shaftCheckScratch);
    if ((!shaft.clear && shaft.ceilingY >= wall.wallTopY - 68) || shaft.clearance < 140) {
      return outTarget;
    }

    brain.verticalEscapeActive = true;
    brain.verticalEscapeWallDir = chosenWallDir;
    brain.verticalEscapeWallTopY = wall.wallTopY;
    brain.verticalEscapeTargetY = escapeTargetY;
    brain.verticalEscapeTargetX = shaft.safeClimbX;
    brain.verticalEscapeClearX = chosenWallDir > 0
      ? Math.min(arenaW - 80, wall.wallMaxX + 95)
      : Math.max(80, wall.wallMinX - 95);
    brain.verticalEscapePhase = (wall.dist < 30 && Math.abs(botCenterX - shaft.safeClimbX) > 20) ? 'STEP_BACK' : 'CLIMB';
    brain.verticalEscapeTimer = 220;
    brain.verticalEscapeFuelRest = false;
    brain.borderBounceTimer = 0;
    brain.edgeBrakeTimer = 0;
    brain.climbPhase = 'NONE';
  }

  brain.verticalEscapeTimer--;
  if (brain.verticalEscapeTimer <= 0) {
    brain.verticalEscapeActive = false;
    brain.verticalEscapePhase = 'NONE';
    brain.verticalEscapeCooldown = 25;
    return outTarget;
  }

  if (brain.verticalEscapePhase === 'CLIMB' && fuelRatio < 0.08) {
    brain.verticalEscapeFuelRest = true;
  } else if (brain.verticalEscapeFuelRest && botTarget.onGround && fuelRatio >= 0.42) {
    brain.verticalEscapeFuelRest = false;
  }

  const wallDir = brain.verticalEscapeWallDir || 1;
  if (brain.verticalEscapePhase === 'STEP_BACK') {
    const dxBack = brain.verticalEscapeTargetX - botCenterX;
    const wallNow = probeTallWallAhead(botTarget, wallDir, 90, effectiveId, _wallProbeScratch);
    if (Math.abs(dxBack) <= 22 || wallNow.dist >= 30 || brain.verticalEscapeTimer <= 202) {
      brain.verticalEscapePhase = 'CLIMB';
    } else if (bKeys) {
      bKeys.left = dxBack < 0;
      bKeys.right = dxBack > 0;
      bKeys.up = false;
    }
    outTarget.active = true;
    outTarget.targetX = brain.verticalEscapeTargetX;
    outTarget.targetY = botTarget.y;
    return outTarget;
  }

  if (brain.verticalEscapePhase === 'CLIMB') {
    if (brain.overheadBlocked && (botTarget.y - brain.overheadCeilingY) < 42) {
      brain.verticalEscapeActive = false;
      brain.verticalEscapePhase = 'NONE';
      brain.verticalEscapeCooldown = 25;
      return outTarget;
    }
    if (botTarget.y <= brain.verticalEscapeTargetY + 12) {
      brain.verticalEscapePhase = 'CLEAR_LIP';
    } else {
      const dxClimb = brain.verticalEscapeTargetX - botCenterX;
      if (bKeys) {
        if (brain.verticalEscapeFuelRest) {
          bKeys.left = false;
          bKeys.right = false;
          bKeys.up = false;
        } else {
          bKeys.left = dxClimb < -16;
          bKeys.right = dxClimb > 16;
          if (botTarget.onGround && !botTarget.isJumping) bKeys.up = true;
        }
      }
      outTarget.active = true;
      outTarget.targetX = brain.verticalEscapeTargetX;
      outTarget.targetY = brain.verticalEscapeTargetY;
      return outTarget;
    }
  }

  if (brain.verticalEscapePhase === 'CLEAR_LIP') {
    const crossed = wallDir > 0
      ? (botCenterX >= brain.verticalEscapeClearX - 28)
      : (botCenterX <= brain.verticalEscapeClearX + 28);
    if (crossed || (brain.verticalEscapeTimer < 30 && botTarget.onGround && botTarget.y < brain.verticalEscapeWallTopY)) {
      brain.verticalEscapeActive = false;
      brain.verticalEscapePhase = 'NONE';
      brain.verticalEscapeCooldown = 18;
      return outTarget;
    }
    if (bKeys) {
      bKeys.left = wallDir < 0;
      bKeys.right = wallDir > 0;
      if (botTarget.onGround && botTarget.y > brain.verticalEscapeWallTopY - 36) bKeys.up = true;
    }
    outTarget.active = true;
    outTarget.targetX = brain.verticalEscapeClearX;
    outTarget.targetY = Math.min(botTarget.y, brain.verticalEscapeWallTopY - 40);
    return outTarget;
  }

  return outTarget;
}

/**
 * Anty-kolizja przed pionowymi rurami/scianami w locie 360-deg Turbo i ASCEND_CLEAR (Krok 2.4).
 */
export function adjustTurboVectorForObstacles(botTarget, vecX, vecY, currentArenaId = '', brain = null, out = _turboAvoidScratch) {
  out.adjusted = false;
  out.vecX = vecX;
  out.vecY = vecY;
  out.wallHit = false;
  out.wallTopY = 0;
  if (!botTarget) return out;

  const effectiveId = resolveArenaId(currentArenaId);
  const bW = botTarget.w || 24;
  const bH = botTarget.h || 70;
  const botCenterX = botTarget.x + bW * 0.5;
  const botCenterY = botTarget.y + bH * 0.5;
  const feetY = botTarget.y + bH;
  const vx = botTarget.vx || 0;
  const vy = botTarget.vy || 0;
  const speed = Math.sqrt(vx * vx + vy * vy);
  const probeDist = Math.max(95, Math.min(130, 88 + speed * 3.5));

  const vMag = Math.sqrt(vecX * vecX + vecY * vecY) || 1;
  const blendX = (vecX / vMag) * 0.6 + (speed > 1.2 ? (vx / speed) * 0.4 : (vecX / vMag) * 0.4);
  const blendY = (vecY / vMag) * 0.6 + (speed > 1.2 ? (vy / speed) * 0.4 : (vecY / vMag) * 0.4);
  const bMag = Math.sqrt(blendX * blendX + blendY * blendY) || 1;
  const dirX = blendX / bMag;
  if (Math.abs(dirX) < 0.15) return out;

  const hitMinX = dirX > 0 ? botCenterX : (botCenterX + dirX * probeDist);
  const hitMaxX = dirX > 0 ? (botCenterX + dirX * probeDist) : botCenterX;
  const checkTopY = botTarget.y + 4;
  const checkBotY = feetY - 8;

  let hit = false;
  let bestDist = Infinity;
  let wMinX = 0;
  let wMaxX = 0;
  let wTopY = 0;
  let wBotY = 0;

  if (Array.isArray(ARENA_PLATFORMS)) {
    for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
      const plat = ARENA_PLATFORMS[i];
      if (!isSolidStructuralObstacle(plat)) continue;
      if (plat.id === 'FLOOR' || plat.kind === 'floor') continue;
      const b = getPlatformAABB(plat, _boxScratch);
      if (b.maxX <= hitMinX || b.minX >= hitMaxX || b.maxY <= checkTopY || b.minY >= checkBotY) continue;
      if (plat.isClosedPolygon && Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
        const px = Math.max(b.minX, Math.min(b.maxX, dirX > 0 ? b.minX + 12 : b.maxX - 12));
        const span = getPolygonVerticalSpanAtX(plat.polygon, px);
        if (!span || span.maxY <= checkTopY || span.minY >= checkBotY) continue;
      }
      const dist = dirX > 0 ? Math.max(0, b.minX - (botTarget.x + bW)) : Math.max(0, botTarget.x - b.maxX);
      if (dist < bestDist) {
        bestDist = dist;
        hit = true;
        wMinX = b.minX;
        wMaxX = b.maxX;
        wTopY = b.minY;
        wBotY = b.maxY;
      }
    }
  }

  if (!hit && isArena5Id(effectiveId)) {
    const a5 = getActiveArena5State();
    if (a5 && a5.gridRows && a5.gridRows.size > 0) {
      const minCol = Math.max(0, Math.floor(hitMinX / CELL_SIZE));
      const maxCol = Math.min(COLS - 1, Math.floor(hitMaxX / CELL_SIZE));
      const minRow = Math.max(0, Math.floor((BASE_FLOOR_Y - checkBotY) / CELL_SIZE));
      const maxRow = Math.max(0, Math.ceil((BASE_FLOOR_Y - checkTopY) / CELL_SIZE));
      for (let r = minRow; r <= maxRow; r++) {
        const rowData = a5.gridRows.get(r);
        if (!rowData) continue;
        for (let c = minCol; c <= maxCol; c++) {
          const cell = rowData[c];
          if (!cell || cell.hp <= 0 || cell.isFalling) continue;
          const dist = dirX > 0 ? Math.max(0, cell.x - (botTarget.x + bW)) : Math.max(0, botTarget.x - (cell.x + CELL_SIZE));
          if (dist < bestDist) {
            bestDist = dist;
            hit = true;
            wMinX = cell.x;
            wMaxX = cell.x + CELL_SIZE;
            wTopY = cell.y;
            wBotY = cell.y + CELL_SIZE;
          }
        }
      }
    }
  }

  if (!hit) return out;

  _boxScratch.minX = wMinX;
  _boxScratch.maxX = wMaxX;
  _boxScratch.minY = wTopY;
  _boxScratch.maxY = wBotY;
  traceContiguousWallStack(_boxScratch, botCenterX, 1);

  const stackMinX = _boxScratch.minX;
  const stackMaxX = _boxScratch.maxX;
  const stackTopY = _boxScratch.minY;
  const stackBotY = _boxScratch.maxY;
  const wallCenterX = (stackMinX + stackMaxX) * 0.5;
  const openAbove = stackTopY > 95 && !isPointBlockedBySolidObstacle(wallCenterX, stackTopY - 46, 16, 28, effectiveId);
  out.adjusted = true;
  out.wallHit = true;
  out.wallTopY = stackTopY;

  if (openAbove) {
    const urgency = Math.max(0.25, Math.min(1, 1 - bestDist / probeDist));
    const horizScale = (bestDist < 65 && botTarget.y > stackTopY - 35) ? 0.35 : 0.65;
    const desiredX = Math.sign(dirX) * horizScale * 140;
    const climbNeeded = Math.max(100, botCenterY - (stackTopY - 52));
    const slopeRise = Math.max(Math.abs(desiredX) * (0.95 + 0.85 * urgency), climbNeeded * 0.9);
    out.vecX = desiredX;
    out.vecY = Math.min(vecY < 0 ? Math.min(vecY, -120) : -120, -slopeRise);
  } else if (!isPointBlockedBySolidObstacle(wallCenterX, stackBotY + 55, 16, 28, effectiveId)) {
    out.vecX = Math.sign(dirX) * 60;
    out.vecY = Math.max(vecY, 115);
  } else {
    out.vecX = -Math.sign(dirX) * 110;
    out.vecY = 0;
  }

  if (brain && !openAbove) brain.macroDetourTimer = Math.max(brain.macroDetourTimer || 0, 20);
  return out;
}

/**
 * Centralna procedura wyjscia z makro-zaciecia (>= 105 kl. w promieniu < 85 px lub >= 2 head-bonk).
 */
export function handleBotMacroStallRecovery(botTarget, bKeys, targetX, targetY, currentArenaId, brain) {
  if (!botTarget || !brain) return;
  if (brain.navActive) {
    brain.navRepathTimer = 0;
    brain.navWaypointStuckFrames = 99;
    brain.macroAnchorX = botTarget.x;
    brain.macroAnchorY = botTarget.y;
    brain.macroStallFrames = 0;
    brain.headBonkCount = 0;
    brain.headBonkWindowTimer = 0;
    return;
  }
  const effectiveId = resolveArenaId(currentArenaId);
  const arenaW = getArenaHorizontalWidth(effectiveId);
  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const baseDir = brain.climbDir || brain.underhangEscapeDir || brain.verticalFlankDir || (bKeys.right ? 1 : (bKeys.left ? -1 : 1));

  // Priorytet 1: szyb pionowy lub wysoka sciana -> uruchom VERTICAL_ESCAPE
  if (!brain.verticalEscapeActive && !brain.overheadBlocked && !brain.targetAboveBlocked) {
    const left = probeTallWallAhead(botTarget, -1, 145, effectiveId, _leftWallScratch);
    const right = probeTallWallAhead(botTarget, 1, 145, effectiveId, _rightWallScratch);
    const hasTallWall = (left.hit && !left.isWorldBorder && left.wallHeight > 95) || (right.hit && !right.isWorldBorder && right.wallHeight > 95);
    if (hasTallWall && hasBotJetpack(botTarget) && ((botTarget.jetFuel || 0) / (botTarget.jetMax || 144)) >= 0.25) {
      const esc = updateBotVerticalEscape(botTarget, bKeys, targetX, targetY, effectiveId, brain);
      if (esc.active) {
        brain.macroAnchorX = botTarget.x;
        brain.macroAnchorY = botTarget.y;
        brain.macroStallFrames = 0;
        brain.headBonkCount = 0;
        brain.headBonkWindowTimer = 0;
        return;
      }
    }
  }

  let flipDir = -baseDir;

  // Priorytet 2: sufit / kolanko nad botem lub powtarzajace sie head-bonk
  let ceilBlocked = false;
  let ceilLeftOpen = false;
  let ceilRightOpen = false;
  let ceilExitLeftX = 0;
  let ceilExitRightX = 0;
  let ceilIsBorderShaft = false;
  if (brain.overheadBlocked || brain.targetAboveBlocked || (brain.headBonkCount || 0) >= 2) {
    const ceil = evaluateTargetAboveBlocked(botTarget, targetX, Math.min(targetY, botTarget.y - 120), effectiveId, brain);
    if (ceil.blocked) {
      ceilBlocked = true;
      ceilLeftOpen = ceil.leftOpen;
      ceilRightOpen = ceil.rightOpen;
      ceilExitLeftX = ceil.exitLeftX;
      ceilExitRightX = ceil.exitRightX;
      ceilIsBorderShaft = ceil.isBorderShaft;
      if (ceil.leftOpen && !ceil.rightOpen) flipDir = -1;
      else if (ceil.rightOpen && !ceil.leftOpen) flipDir = 1;
      else if (flipDir < 0 && !ceil.leftOpen && ceil.rightOpen) flipDir = 1;
      else if (flipDir > 0 && !ceil.rightOpen && ceil.leftOpen) flipDir = -1;
    }
    brain.climbDir = flipDir;
    brain.climbPhase = 'EXIT_SHADOW';
    brain.climbShaftExitActive = ceilBlocked && ceilIsBorderShaft;
    brain.climbPhaseTimer = brain.climbShaftExitActive ? 115 : 100;
    const obsMinX = brain.overheadObstacleMinX || brain.lastOverhangMinX || botCenterX - 120;
    const obsMaxX = brain.overheadObstacleMaxX || brain.lastOverhangMaxX || botCenterX + 120;
    brain.climbExitX = ceilBlocked
      ? (flipDir < 0 ? ceilExitLeftX : ceilExitRightX)
      : (flipDir < 0 ? Math.max(75, obsMinX - 128) : Math.min(arenaW - 75, obsMaxX + 128));
    if (bKeys) bKeys.up = false;
  } else if (brain.state === 'PATROL') {
    // Priorytet 3: zamrozony patrol -> natychmiastowy wybor nowego dalekiego waypointu
    brain.patrolWaypointActive = false;
    brain.patrolWaypointStallFrames = 120;
    const rw = probeTallWallAhead(botTarget, 1, 75, effectiveId, _rightWallScratch);
    const lw = probeTallWallAhead(botTarget, -1, 75, effectiveId, _leftWallScratch);
    if (rw.hit && !lw.hit) flipDir = -1;
    else if (lw.hit && !rw.hit) flipDir = 1;
  }

  // Priorytet 4: standardowy obrot kierunku objazdu (nie nadpisuj otwartego komina przy krawedzi swiata)
  if (botTarget.x < 180 && flipDir < 0 && !(ceilBlocked && ceilLeftOpen)) flipDir = 1;
  else if (botTarget.x > arenaW - 180 && flipDir > 0 && !(ceilBlocked && ceilRightOpen)) flipDir = -1;

  brain.macroDetourDir = flipDir;
  brain.macroDetourTimer = 75;
  brain.verticalFlankDir = flipDir;
  brain.verticalFlankLockTimer = 75;
  brain.underhangEscapeDir = flipDir;
  brain.underhangLockTimer = 75;
  brain.flankDir = flipDir;
  if (brain.climbPhase === 'EXIT_SHADOW' || brain.climbPhase === 'ASCEND_CLEAR') {
    brain.climbDir = flipDir;
    brain.climbPhase = 'EXIT_SHADOW';
    brain.climbPhaseTimer = Math.max(brain.climbPhaseTimer || 0, 75);
    const obsMinX = brain.overheadObstacleMinX || brain.lastOverhangMinX || botCenterX - 120;
    const obsMaxX = brain.overheadObstacleMaxX || brain.lastOverhangMaxX || botCenterX + 120;
    brain.climbExitX = ceilBlocked
      ? (flipDir < 0 ? ceilExitLeftX : ceilExitRightX)
      : (flipDir < 0 ? Math.max(75, obsMinX - 128) : Math.min(arenaW - 75, obsMaxX + 128));
  }
  brain.macroAnchorX = botTarget.x;
  brain.macroAnchorY = botTarget.y;
  brain.macroStallFrames = 0;
  brain.headBonkCount = 0;
  brain.headBonkWindowTimer = 0;
}
