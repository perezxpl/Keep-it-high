// =========================================================================
// OBSTACLES/POLYGONCOLLISION.JS - KOLIZJE ZAMKNIETYCH WIELOKATOW SKALNYCH
// Czysty modul matematyczny (0 importow, 0 cykli, ZERO EMOJIS)
// =========================================================================

// Jedno zrodlo prawdy dla fizyki i podgladu/edytora kolizji:
// krawedz wielokata jest chodzona, gdy jej zewnetrzna normalna ma ny < -0.62 (nachylenie <= ~51.7 deg)
export const WALKABLE_POLYGON_NY_THRESHOLD = -0.62;

// Prealokowany, bezalokacyjny provider wielokatow i oslon aktywnej areny (0 importow, 0 cykli DAG)
const _activePolygonPlatforms = [];
const _activePolygonCovers = [];
let _hasActiveClosedPolygons = false;
let _activePolygonArenaId = null;

export function refreshActivePolygonCache(platforms = null, arenaObj = null) {
  _activePolygonPlatforms.length = 0;
  _activePolygonCovers.length = 0;
  if (Array.isArray(platforms)) {
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      if (p && p.isClosedPolygon && Array.isArray(p.polygon) && p.polygon.length >= 3) {
        p._polyBounds = computePolygonBounds(p.polygon);
        _activePolygonPlatforms.push(p);
      }
    }
  }
  if (arenaObj && Array.isArray(arenaObj.covers)) {
    for (let i = 0; i < arenaObj.covers.length; i++) {
      const c = arenaObj.covers[i];
      if (c) _activePolygonCovers.push(c);
    }
  }
  _activePolygonArenaId = arenaObj?.id || null;
  _hasActiveClosedPolygons = _activePolygonPlatforms.length > 0;
}

export function getActivePolygonPlatforms() {
  return _activePolygonPlatforms;
}

export function getActivePolygonCovers() {
  return _activePolygonCovers;
}

export function hasActiveClosedPolygons() {
  return _hasActiveClosedPolygons;
}

export function getActivePolygonArenaId() {
  return _activePolygonArenaId;
}

export function isPlatformDropThroughAllowed(plat) {
  if (!plat || plat.isHull || plat.blocksMovement === false || plat.solid === false) return false;
  if (plat.allowDropThrough === false) return false;
  return !!(
    plat.allowDropThrough === true ||
    plat.isDropThrough === true ||
    plat.dropThrough === true ||
    plat.oneWay === true ||
    plat.type === 'catwalk' ||
    plat.type === 'cyber_catwalk' ||
    plat.type === 'floating_hex'
  );
}

export function computePolygonBounds(poly) {
  if (!Array.isArray(poly) || poly.length === 0) {
    return { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, maxX, minY, maxY };
}

function pointToSegmentDistSq(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-8) {
    const ex = px - ax;
    const ey = py - ay;
    return { distSq: ex * ex + ey * ey, qx: ax, qy: ay };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const qx = ax + t * dx;
  const qy = ay + t * dy;
  const ex = px - qx;
  const ey = py - qy;
  return { distSq: ex * ex + ey * ey, qx, qy };
}

function pointToSegmentDistSqVal(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-8) {
    const ex = px - ax;
    const ey = py - ay;
    return ex * ex + ey * ey;
  }
  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const ex = px - (ax + t * dx);
  const ey = py - (ay + t * dy);
  return ex * ex + ey * ey;
}

export function pointInPolygon(px, py, poly) {
  if (!Array.isArray(poly) || poly.length < 3) return false;
  let inside = false;
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;

    // Punkt lezacy dokladnie na krawedzi uznajemy za bedacy wewnatrz
    if (pointToSegmentDistSqVal(px, py, xi, yi, xj, yj) <= 1e-4) {
      return true;
    }

    const intersect = ((yi > py) !== (yj > py)) &&
      (px < ((xj - xi) * (py - yi)) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

export function getPolygonVerticalSpanAtX(poly, px) {
  if (!Array.isArray(poly) || poly.length < 3) return null;
  let minY = Infinity;
  let maxY = -Infinity;
  let hitCount = 0;
  const n = poly.length;

  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const minEx = a.x < b.x ? a.x : b.x;
    const maxEx = a.x > b.x ? a.x : b.x;
    if (px < minEx - 1e-6 || px > maxEx + 1e-6) continue;

    const dx = b.x - a.x;
    if (Math.abs(dx) <= 1e-6) {
      if (a.y < minY) minY = a.y;
      if (a.y > maxY) maxY = a.y;
      if (b.y < minY) minY = b.y;
      if (b.y > maxY) maxY = b.y;
      hitCount++;
      continue;
    }

    const t = Math.max(0, Math.min(1, (px - a.x) / dx));
    const y = a.y + t * (b.y - a.y);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    hitCount++;
  }

  return (hitCount > 0 && minY <= maxY) ? { minY, maxY } : null;
}

export function getPolygonHorizontalSpanAtY(poly, py) {
  const spans = getPolygonHorizontalSpansAtY(poly, py);
  if (spans.length === 0) return null;
  let minX = spans[0].minX;
  let maxX = spans[0].maxX;
  for (let i = 1; i < spans.length; i++) {
    if (spans[i].minX < minX) minX = spans[i].minX;
    if (spans[i].maxX > maxX) maxX = spans[i].maxX;
  }
  return { minX, maxX };
}

// Prealokowane bufory robocze (ZERO alokacji w goracych petlach fizyki 60 FPS)
const _edgeNormalScratch = { nx: 0, ny: -1, ex: 0, ey: 0, len: 0 };
const _walkInfoScratch = { surfaceY: 0, slope: 0, nx: 0, ny: -1, angle: 0 };
const _walkSurfScratch = { surfaceY: 0, slope: 0, edgeIndex: -1, nx: 0, ny: -1 };
const _mtvCornerX = new Float64Array(4);
const _mtvCornerY = new Float64Array(4);
let _edgeMarkStamp = 1;
let _edgeMarkBuf = new Uint32Array(64);
const _mtvBestClearScratch = { hit: true, axis: 'y', dx: 0, dy: 0, nx: 0, ny: 0, pen: 0, edgeIdx: -1 };
const _mtvBestFallbackScratch = { hit: true, axis: 'y', dx: 0, dy: 0, nx: 0, ny: 0, pen: 0, edgeIdx: -1 };
const _mtvPassOutScratch = { bestClear: null, bestFallback: null };
const _mtvMultiBestScratch = { hit: true, axis: 'y', dx: 0, dy: 0, nx: 0, ny: 0, pen: 0, edgeIdx: -1 };
const _mtvMultiFbScratch = { hit: true, axis: 'y', dx: 0, dy: 0, nx: 0, ny: 0, pen: 0, edgeIdx: -1 };
const _mtvMultiOutScratch = { best: null, fallback: null };
const _aabbFinalScratch = { hit: true, axis: 'y', dx: 0, dy: 0, nx: 0, ny: 0, pen: 0, edgeIdx: -1 };
const _aabbCardScratch = { hit: true, axis: 'y', dx: 0, dy: 0, nx: 0, ny: 0, pen: 0 };
const _sampleYsScratch = new Float64Array(3);
const _sampleXsScratch = new Float64Array(3);
let _spanBufCap = 32;
let _hXsBuf = new Float64Array(_spanBufCap);
let _vHitsYBuf = new Float64Array(_spanBufCap);
let _vHitsWalkBuf = new Uint8Array(_spanBufCap);
const _hSpansScratch = [];
const _vSpansScratch = [];
const _hSpanPool = [];
const _vSpanPool = [];
for (let i = 0; i < 16; i++) {
  _hSpanPool.push({ minX: 0, maxX: 0 });
  _vSpanPool.push({ minY: 0, maxY: 0, topWalkable: false });
}

function ensureEdgeMarkCapacity(n) {
  if (_edgeMarkBuf.length < n) {
    let next = _edgeMarkBuf.length;
    while (next < n) next *= 2;
    _edgeMarkBuf = new Uint32Array(next);
  }
  _edgeMarkStamp = (_edgeMarkStamp + 1) >>> 0;
  if (_edgeMarkStamp === 0) {
    _edgeMarkBuf.fill(0);
    _edgeMarkStamp = 1;
  }
  return _edgeMarkStamp;
}

function ensureSpanCapacity(n) {
  if (_spanBufCap >= n) return;
  while (_spanBufCap < n) _spanBufCap *= 2;
  _hXsBuf = new Float64Array(_spanBufCap);
  _vHitsYBuf = new Float64Array(_spanBufCap);
  _vHitsWalkBuf = new Uint8Array(_spanBufCap);
}

function copyMtvScratch(dst, src) {
  dst.hit = true;
  dst.axis = src.axis;
  dst.dx = src.dx;
  dst.dy = src.dy;
  dst.nx = src.nx;
  dst.ny = src.ny;
  dst.pen = src.pen;
  dst.edgeIdx = src.edgeIdx;
  return dst;
}

function getPolygonHorizontalSpansAtY(poly, py) {
  _hSpansScratch.length = 0;
  if (!Array.isArray(poly) || poly.length < 3) return _hSpansScratch;
  const n = poly.length;
  ensureSpanCapacity(n);
  let count = 0;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    if ((a.y <= py && b.y > py) || (b.y <= py && a.y > py)) {
      const t = (py - a.y) / (b.y - a.y);
      _hXsBuf[count++] = a.x + t * (b.x - a.x);
    }
  }
  if (count < 2) return _hSpansScratch;
  for (let i = 1; i < count; i++) {
    const val = _hXsBuf[i];
    let j = i - 1;
    while (j >= 0 && _hXsBuf[j] > val) {
      _hXsBuf[j + 1] = _hXsBuf[j];
      j--;
    }
    _hXsBuf[j + 1] = val;
  }
  let sIdx = 0;
  for (let i = 0; i + 1 < count; i += 2) {
    if (sIdx >= _hSpanPool.length) _hSpanPool.push({ minX: 0, maxX: 0 });
    const sp = _hSpanPool[sIdx++];
    sp.minX = _hXsBuf[i];
    sp.maxX = _hXsBuf[i + 1];
    _hSpansScratch.push(sp);
  }
  return _hSpansScratch;
}

export function getSegmentPolygonIntersection(x1, y1, x2, y2, poly, bounds = null) {
  return intersectSegmentWithClosedPolygon(x1, y1, x2, y2, poly, bounds, null);
}

function getPolygonVerticalSpansAtX(poly, px, windingSign = null) {
  _vSpansScratch.length = 0;
  if (!Array.isArray(poly) || poly.length < 3) return _vSpansScratch;
  const sign = (typeof windingSign === 'number') ? windingSign : (getPolygonSignedArea2(poly) <= 0 ? 1 : -1);
  const n = poly.length;
  ensureSpanCapacity(n);
  let count = 0;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    if ((a.x <= px && b.x > px) || (b.x <= px && a.x > px)) {
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const len = Math.sqrt(ex * ex + ey * ey) || 1;
      const ny = (-ex / len) * sign;
      const t = (px - a.x) / ex;
      _vHitsYBuf[count] = a.y + t * ey;
      _vHitsWalkBuf[count] = ny < WALKABLE_POLYGON_NY_THRESHOLD ? 1 : 0;
      count++;
    }
  }
  if (count < 2) return _vSpansScratch;
  for (let i = 1; i < count; i++) {
    const vy = _vHitsYBuf[i];
    const vw = _vHitsWalkBuf[i];
    let j = i - 1;
    while (j >= 0 && _vHitsYBuf[j] > vy) {
      _vHitsYBuf[j + 1] = _vHitsYBuf[j];
      _vHitsWalkBuf[j + 1] = _vHitsWalkBuf[j];
      j--;
    }
    _vHitsYBuf[j + 1] = vy;
    _vHitsWalkBuf[j + 1] = vw;
  }
  let sIdx = 0;
  for (let i = 0; i + 1 < count; i += 2) {
    if (sIdx >= _vSpanPool.length) _vSpanPool.push({ minY: 0, maxY: 0, topWalkable: false });
    const sp = _vSpanPool[sIdx++];
    sp.minY = _vHitsYBuf[i];
    sp.maxY = _vHitsYBuf[i + 1];
    sp.topWalkable = _vHitsWalkBuf[i] === 1;
    _vSpansScratch.push(sp);
  }
  return _vSpansScratch;
}

function getPolygonSignedArea2(poly) {
  const n = poly.length;
  if (n < 3) return 0;
  const p0 = poly[0];
  if (poly._sa2Len === n && poly._sa2X0 === p0.x && poly._sa2Y0 === p0.y) {
    return poly._sa2Val;
  }
  let area2 = 0;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    area2 += (b.x - a.x) * (b.y + a.y);
  }
  poly._sa2Len = n;
  poly._sa2X0 = p0.x;
  poly._sa2Y0 = p0.y;
  poly._sa2Val = area2;
  return area2;
}

export function getPolygonEdgeOutwardNormal(poly, edgeIndex, windingSign = null) {
  if (!Array.isArray(poly) || poly.length < 3) return null;
  const n = poly.length;
  const idx = ((edgeIndex % n) + n) % n;
  const a = poly[idx];
  const c = poly[(idx + 1) % n];
  const ex = c.x - a.x;
  const ey = c.y - a.y;
  const len = Math.sqrt(ex * ex + ey * ey);
  if (len <= 1e-5) return null;
  const sign = (typeof windingSign === 'number') ? windingSign : (getPolygonSignedArea2(poly) <= 0 ? 1 : -1);
  _edgeNormalScratch.nx = (ey / len) * sign;
  _edgeNormalScratch.ny = (-ex / len) * sign;
  _edgeNormalScratch.ex = ex;
  _edgeNormalScratch.ey = ey;
  _edgeNormalScratch.len = len;
  return _edgeNormalScratch;
}

export function isPolygonEdgeWalkable(poly, edgeIndex, windingSign = null) {
  const norm = getPolygonEdgeOutwardNormal(poly, edgeIndex, windingSign);
  return !!(norm && norm.ny < WALKABLE_POLYGON_NY_THRESHOLD);
}

export function getPolygonWalkableSurfaceInfoAtX(poly, px) {
  if (!Array.isArray(poly) || poly.length < 3) return null;
  const n = poly.length;
  const windingSign = getPolygonSignedArea2(poly) <= 0 ? 1 : -1;
  let found = false;
  let bestY = Infinity;
  let bestSlope = 0;
  let bestNx = 0;
  let bestNy = -1;
  let bestDx = 1;
  let bestDy = 0;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const c = poly[(i + 1) % n];
    const minEx = a.x < c.x ? a.x : c.x;
    const maxEx = a.x > c.x ? a.x : c.x;
    if (px < minEx - 1e-4 || px > maxEx + 1e-4) continue;
    const dx = c.x - a.x;
    if (Math.abs(dx) <= 1e-5) continue;
    const dy = c.y - a.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len <= 1e-5) continue;
    const ny = (-dx / len) * windingSign;
    if (ny >= WALKABLE_POLYGON_NY_THRESHOLD) continue;
    const nx = (dy / len) * windingSign;
    let t = (px - a.x) / dx;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const edgeY = a.y + t * dy;
    if (!found || edgeY < bestY) {
      found = true;
      bestY = edgeY;
      bestSlope = -dy / dx;
      bestNx = nx;
      bestNy = ny;
      bestDx = dx;
      bestDy = dy;
    }
  }
  if (!found) return null;
  _walkInfoScratch.surfaceY = bestY;
  _walkInfoScratch.slope = bestSlope;
  _walkInfoScratch.nx = bestNx;
  _walkInfoScratch.ny = bestNy;
  _walkInfoScratch.angle = Math.atan2(bestDy, bestDx);
  return _walkInfoScratch;
}

export function getWalkablePolygonSurfaceYAtX(poly, px, feetY, prevFeetY, opts = null) {
  if (!Array.isArray(poly) || poly.length < 3) return null;
  const n = poly.length;
  const windingSign = getPolygonSignedArea2(poly) <= 0 ? 1 : -1;
  const vy = (opts && typeof opts.vy === 'number') ? opts.vy : 0;
  const headY = (opts && typeof opts.headY === 'number') ? opts.headY : (feetY - 72);
  const maxStepUp = (opts && typeof opts.maxStepUp === 'number') ? opts.maxStepUp : 28;
  const maxRetentionDiff = (opts && typeof opts.maxRetentionDiff === 'number') ? opts.maxRetentionDiff : 36;
  const wasGrounded = !!(opts && opts.wasGrounded);
  const isOneWay = !!(opts && opts.oneWay);
  const isGroundedStep = !!(opts && opts.isGroundedStep);
  const effStepUp = isOneWay && !isGroundedStep ? Math.min(10, maxStepUp) : maxStepUp;
  const minAirVy = isOneWay ? 0 : -1.0;
  const horizEps = (opts && typeof opts.horizEps === 'number') ? opts.horizEps : 1.0;

  let found = false;
  let bestDist = Infinity;
  let bestY = 0;
  let bestSlope = 0;
  let bestEdgeIdx = -1;
  let bestNx = 0;
  let bestNy = -1;

  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const c = poly[(i + 1) % n];
    const minEx = a.x < c.x ? a.x : c.x;
    const maxEx = a.x > c.x ? a.x : c.x;
    if (px < minEx - horizEps || px > maxEx + horizEps) continue;

    const dx = c.x - a.x;
    if (Math.abs(dx) <= 1e-5) continue;
    const dy = c.y - a.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len <= 1e-5) continue;
    const ny = (-dx / len) * windingSign;
    if (ny >= WALKABLE_POLYGON_NY_THRESHOLD) continue;
    const nx = (dy / len) * windingSign;

    let t = (px - a.x) / dx;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const edgeY = a.y + t * dy;

    // Twarda ochrona przed teleportem w gore przez sufit nawisu na gorny grzbiet
    if (edgeY < headY + 8) continue;

    const canAirLand = (vy >= minAirVy) && (prevFeetY <= edgeY + effStepUp) && (feetY >= edgeY - 14);
    const canRetain = wasGrounded && Math.abs(feetY - edgeY) <= maxRetentionDiff;
    const canStepOver = isGroundedStep && Math.abs(feetY - edgeY) <= Math.min(24, maxRetentionDiff);
    if (!canAirLand && !canRetain && !canStepOver) continue;

    const dist = Math.abs(feetY - edgeY);
    if (dist < bestDist) {
      found = true;
      bestDist = dist;
      bestY = edgeY;
      bestSlope = dy / dx;
      bestEdgeIdx = i;
      bestNx = nx;
      bestNy = ny;
    }
  }

  if (!found) return null;
  _walkSurfScratch.surfaceY = bestY;
  _walkSurfScratch.slope = bestSlope;
  _walkSurfScratch.edgeIndex = bestEdgeIdx;
  _walkSurfScratch.nx = bestNx;
  _walkSurfScratch.ny = bestNy;
  return _walkSurfScratch;
}

function segmentIntersectsAABB(ax, ay, bx, by, minX, minY, maxX, maxY) {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dy = by - ay;
  if (Math.abs(dx) <= 1e-8) {
    if (ax < minX || ax > maxX) return false;
  } else {
    let r1 = (minX - ax) / dx;
    let r2 = (maxX - ax) / dx;
    if (r1 > r2) { const tmp = r1; r1 = r2; r2 = tmp; }
    if (r1 > t0) t0 = r1;
    if (r2 < t1) t1 = r2;
    if (t0 > t1) return false;
  }
  if (Math.abs(dy) <= 1e-8) {
    if (ay < minY || ay > maxY) return false;
  } else {
    let r1 = (minY - ay) / dy;
    let r2 = (maxY - ay) / dy;
    if (r1 > r2) { const tmp = r1; r1 = r2; r2 = tmp; }
    if (r1 > t0) t0 = r1;
    if (r2 < t1) t1 = r2;
    if (t0 > t1) return false;
  }
  return t0 <= t1;
}

function aabbOverlapsClosedPolygon(boxX, boxY, boxW, boxH, poly, bounds) {
  const boxRight = boxX + boxW;
  const boxBottom = boxY + boxH;
  if (boxRight <= bounds.minX || boxX >= bounds.maxX || boxBottom <= bounds.minY || boxY >= bounds.maxY) {
    return false;
  }
  if (
    pointInPolygon(boxX + 0.5, boxY + 0.5, poly) ||
    pointInPolygon(boxRight - 0.5, boxY + 0.5, poly) ||
    pointInPolygon(boxX + 0.5, boxBottom - 0.5, poly) ||
    pointInPolygon(boxRight - 0.5, boxBottom - 0.5, poly) ||
    pointInPolygon(boxX + boxW * 0.5, boxY + boxH * 0.5, poly)
  ) {
    return true;
  }
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    if (a.x > boxX && a.x < boxRight && a.y > boxY && a.y < boxBottom) return true;
    const c = poly[(i + 1) % n];
    if (segmentIntersectsAABB(a.x, a.y, c.x, c.y, boxX, boxY, boxRight, boxBottom)) return true;
  }
  return false;
}

const GHOST_CAP_MAX_LEN = 26;
const GHOST_CAP_MAX_PEN = 8;
const THICK_CORNER_MAX_LEN = 76;
const THICK_CORNER_MAX_PEN = 7;
export const SEAM_BEVEL_MAX_OVERLAP = 7;
const _ghostCapBevelOut = { hit: true, axis: 'x', dx: 0, dy: 0, nx: 0, ny: 0, pen: 0, edgeIdx: -1 };

function tryGhostEndCapBevel(boxX, boxY, boxW, boxH, poly, bounds, windingSign, capRes, refCx, refCy, hasPrevPos, moveDx, moveDy) {
  const capEdgeIdx = capRes.edgeIdx;
  if (capEdgeIdx < 0 || capRes.pen > GHOST_CAP_MAX_PEN) return null;
  const n = poly.length;
  const capA = poly[capEdgeIdx];
  const capB = poly[(capEdgeIdx + 1) % n];
  const capDx = capB.x - capA.x; const capDy = capB.y - capA.y; const capLen = Math.sqrt(capDx * capDx + capDy * capDy);
  const isShortCap = (capLen > 1e-5 && capLen <= GHOST_CAP_MAX_LEN);
  const isThickCorner = (!isShortCap && capLen <= THICK_CORNER_MAX_LEN && capRes.pen <= THICK_CORNER_MAX_PEN);
  if (!isShortCap && !isThickCorner) return null;

  const moveLen = hasPrevPos ? Math.sqrt(moveDx * moveDx + moveDy * moveDy) : 0;
  if (moveLen > 0.1) {
    const intoCap = (moveDx * capRes.nx + moveDy * capRes.ny) / moveLen;
    if (intoCap > -0.4) return null;
  }

  const maxAdjPen = isShortCap ? GHOST_CAP_MAX_PEN : THICK_CORNER_MAX_PEN;
  const maxMoveDotAdj = isShortCap ? 0.65 : 0.55;
  const boxRight = boxX + boxW;
  const boxBottom = boxY + boxH;
  let bestPen = Infinity;
  let bestDx = 0;
  let bestDy = 0;
  let bestNx = 0;
  let bestNy = 0;
  let bestIdx = -1;

  for (let side = 0; side < 2; side++) {
    const adjIdx = (side === 0) ? ((capEdgeIdx - 1 + n) % n) : ((capEdgeIdx + 1) % n);
    const aa = poly[adjIdx];
    const ab = poly[(adjIdx + 1) % n];
    const aex = ab.x - aa.x;
    const aey = ab.y - aa.y;
    const aLen = Math.sqrt(aex * aex + aey * aey);
    if (aLen < 10) continue;

    const anx = (aey / aLen) * windingSign;
    const any = (-aex / aLen) * windingSign;
    if (Math.abs(anx * capRes.nx + any * capRes.ny) > 0.65) continue;

    // Uzyj wierzcholka styku miedzy capEdge a adjEdge i kardynalnej odleglosci,
    // aby nachylenie sasiedniej krawedzi nie zawyzalo penetracji na odleglym narozniku AABB (colH = 72 px).
    const v = (side === 0) ? ab : aa;
    let pushNx = 0;
    let pushNy = 0;
    let rawPen = 0;
    if (Math.abs(anx) >= Math.abs(any)) {
      pushNx = anx >= 0 ? 1 : -1;
      rawPen = pushNx > 0 ? (v.x - boxX) : (boxRight - v.x);
    } else {
      pushNy = any >= 0 ? 1 : -1;
      rawPen = pushNy > 0 ? (v.y - boxY) : (boxBottom - v.y);
    }

    if (rawPen <= 0 || rawPen > maxAdjPen) continue;
    if ((refCx - v.x) * pushNx + (refCy - v.y) * pushNy < -2) continue;
    if (moveLen > 0.1 && Math.abs((moveDx * pushNx + moveDy * pushNy) / moveLen) > maxMoveDotAdj) continue;

    const pushDist = rawPen + 0.35;
    if (pushDist >= bestPen) continue;
    const dx = pushNx * pushDist;
    const dy = pushNy * pushDist;
    if (!aabbOverlapsClosedPolygon(boxX + dx, boxY + dy, boxW, boxH, poly, bounds)) {
      bestPen = pushDist;
      bestDx = dx;
      bestDy = dy;
      bestNx = pushNx;
      bestNy = pushNy;
      bestIdx = adjIdx;
    }
  }

  if (bestIdx < 0) return null;
  _ghostCapBevelOut.axis = Math.abs(bestNx) >= Math.abs(bestNy) ? 'x' : 'y';
  _ghostCapBevelOut.dx = bestDx;
  _ghostCapBevelOut.dy = bestDy;
  _ghostCapBevelOut.nx = bestNx;
  _ghostCapBevelOut.ny = bestNy;
  _ghostCapBevelOut.pen = bestPen;
  _ghostCapBevelOut.edgeIdx = bestIdx;
  return _ghostCapBevelOut;
}

export function isRectClearOfSolidPlatforms(nx, ny, pW, colH, ignorePlat, platforms, groundY, isA5) {
  if (!platforms) return true;
  const eps = 0.5;
  const rMinX = nx + eps;
  const rMaxX = nx + pW - eps;
  const rMinY = ny + eps;
  const rMaxY = ny + colH - eps;
  const rW = rMaxX - rMinX;
  const rH = rMaxY - rMinY;
  if (rW <= 0 || rH <= 0) return true;
  for (let i = 0; i < platforms.length; i++) {
    const o = platforms[i];
    if (!o || o === ignorePlat || o.solid === false || o.blocksMovement === false || o.oneWay || o.isJumpPad || o.type === 'jump_pad' || o.type === 'water' || o.isPlatform === false) continue;
    if (isA5 && !o.isA5Block && o.id !== 'a5_base_floor' && !o.isWall) continue;
    if (o.id === 'ground_left' || o.id === 'ground_right' || o.id === 'riverbank_left_oval' || o.id === 'riverbank_right_oval' || o.isTerrain || o.kind === 'floor') continue;
    if (o.w > 600 && !o.isWall && !o.isClosedPolygon && o.kind !== 'tunnel_shell' && o.kind !== 'pipe_h') continue;
    if (o.isClosedPolygon && Array.isArray(o.polygon)) {
      const b = o._polyBounds || o._cachedBounds || fillPolygonBoundsFast(o.polygon, _tmpSegPolyBounds);
      if (rMaxX <= b.minX || rMinX >= b.maxX || rMaxY <= b.minY || rMinY >= b.maxY) continue;
      if (aabbOverlapsClosedPolygon(rMinX, rMinY, rW, rH, o.polygon, b)) return false;
    } else if (o.isWall) {
      const topY = (o.y !== undefined) ? o.y : (groundY - (o.relY || 0));
      const botY = topY + (o.h || o.thickness || 200);
      if (rMaxX > o.x && rMinX < o.x + o.w && rMaxY > topY + 4 && rMinY < botY - 4) return false;
    } else {
      const isSolid = (o.intact === false && !o.isTowerBlock) || o.isA5Block || (o.blocksMovement === true);
      if (!isSolid) continue;
      const b = o._cachedBounds;
      const minX = b ? b.minX : o.x;
      const maxX = b ? b.maxX : (o.x + (o.w !== undefined ? o.w : (o.width || 100)));
      const minY = b ? b.minY : (o.y !== undefined ? o.y : 0);
      const maxY = b ? b.maxY : (minY + (o.h !== undefined ? o.h : (o.height !== undefined ? o.height : (o.thickness || 20))));
      if (rMaxX > minX && rMinX < maxX && rMaxY > minY && rMinY < maxY) return false;
    }
  }
  return true;
}

export function resolveSolidRectSeamBevel(boxX, boxY, pW, colH, bnds, prevX, prevY, vx, vy, hitSide, plat, platforms, groundY, isA5, out) {
  if (!plat || plat.isA5Block || isA5) return 0;
  const rectW = bnds.maxX - bnds.minX;
  const rectH = bnds.maxY - bnds.minY;
  const rectCx = (bnds.minX + bnds.maxX) * 0.5;
  const rectCy = (bnds.minY + bnds.maxY) * 0.5;
  const absVx = Math.abs(vx || 0);
  const absVy = Math.abs(vy || 0);

  if (hitSide === 3 || hitSide === 4) {
    if (absVx <= 0.1 || absVx <= absVy * 1.1 || rectH < 12) return 0;
    const maxOv = Math.min(SEAM_BEVEL_MAX_OVERLAP, rectH * 0.48);
    const ovTop = (boxY + colH) - bnds.minY;
    const ovBot = bnds.maxY - boxY;
    const prevCy = prevY + colH * 0.5;
    let targetY = NaN;
    let dir = 0;
    if (ovTop > 0 && ovTop <= maxOv && ovTop <= ovBot && prevY + colH <= bnds.minY + SEAM_BEVEL_MAX_OVERLAP + 0.5 && prevCy < rectCy) {
      targetY = bnds.minY - colH;
      dir = -1;
    } else if (ovBot > 0 && ovBot <= maxOv && ovBot < ovTop && prevY >= bnds.maxY - SEAM_BEVEL_MAX_OVERLAP - 0.5 && prevCy > rectCy) {
      targetY = bnds.maxY;
      dir = 1;
    } else {
      return 0;
    }
    if (!isRectClearOfSolidPlatforms(boxX, targetY, pW, colH, plat, platforms, groundY, isA5)) return 0;
    out.x = boxX;
    out.y = targetY;
    out.dir = dir;
    return 2;
  }

  if (hitSide === 1 || hitSide === 2) {
    if (absVy <= 0.1 || absVy <= absVx * 1.1 || rectW < 12) return 0;
    const maxOv = Math.min(SEAM_BEVEL_MAX_OVERLAP, rectW * 0.48);
    const ovLeft = (boxX + pW) - bnds.minX;
    const ovRight = bnds.maxX - boxX;
    const prevCx = prevX + pW * 0.5;
    let targetX = NaN;
    let dir = 0;
    if (ovLeft > 0 && ovLeft <= maxOv && ovLeft <= ovRight && prevX + pW <= bnds.minX + SEAM_BEVEL_MAX_OVERLAP + 0.5 && prevCx < rectCx) {
      targetX = bnds.minX - pW;
      dir = -1;
    } else if (ovRight > 0 && ovRight <= maxOv && ovRight < ovLeft && prevX >= bnds.maxX - SEAM_BEVEL_MAX_OVERLAP - 0.5 && prevCx > rectCx) {
      targetX = bnds.maxX;
      dir = 1;
    } else {
      return 0;
    }
    if (!isRectClearOfSolidPlatforms(targetX, boxY, pW, colH, plat, platforms, groundY, isA5)) return 0;
    out.x = targetX;
    out.y = boxY;
    out.dir = dir;
    return 1;
  }
  return 0;
}

function findSinglePassPolygonMtv(boxX, boxY, boxW, boxH, poly, bounds, windingSign, allowBackFacing = false, centerInside = false, refCx = null, refCy = null) {
  const boxRight = boxX + boxW;
  const boxBottom = boxY + boxH;
  const cx = (typeof refCx === 'number') ? refCx : (boxX + boxW * 0.5);
  const cy = (typeof refCy === 'number') ? refCy : (boxY + boxH * 0.5);
  const n = poly.length;
  _mtvCornerX[0] = boxX; _mtvCornerY[0] = boxY;
  _mtvCornerX[1] = boxRight; _mtvCornerY[1] = boxY;
  _mtvCornerX[2] = boxRight; _mtvCornerY[2] = boxBottom;
  _mtvCornerX[3] = boxX; _mtvCornerY[3] = boxBottom;

  // Zbierz aktywne krawedzie kolizyjne do prealokowanej tablicy znacznikow (ZERO new Set)
  const stamp = centerInside ? 0 : ensureEdgeMarkCapacity(n);
  if (!centerInside) {
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const c = poly[(i + 1) % n];
      if (segmentIntersectsAABB(a.x, a.y, c.x, c.y, boxX - 2, boxY - 2, boxRight + 2, boxBottom + 2)) {
        _edgeMarkBuf[i] = stamp;
      }
    }
    for (let ci = 0; ci < 4; ci++) {
      const cpx = _mtvCornerX[ci];
      const cpy = _mtvCornerY[ci];
      if (!pointInPolygon(cpx, cpy, poly)) continue;
      let bestE = -1;
      let bestD = Infinity;
      for (let i = 0; i < n; i++) {
        const a = poly[i];
        const c = poly[(i + 1) % n];
        const d = pointToSegmentDistSqVal(cpx, cpy, a.x, a.y, c.x, c.y);
        if (d < bestD) {
          bestD = d;
          bestE = i;
        }
      }
      if (bestE >= 0) _edgeMarkBuf[bestE] = stamp;
    }
  }

  // Testuj najkrotszy wektor separacji (MTV) wzdluz normalnych aktywnych krawedzi wielokata.
  // Gdy srodek AABB jest poza bryla (!centerInside), odfiltruj krawedzie tylne (back-facing),
  // aby cienka wstega luku nie wypychala postaci na druga strone (do wnetrza rury).
  const maxReasonablePush = centerInside ? Infinity : (Math.max(boxW, boxH) + 36);
  let hasClear = false;
  let hasFallback = false;

  for (let edgeIdx = 0; edgeIdx < n; edgeIdx++) {
    if (!centerInside && _edgeMarkBuf[edgeIdx] !== stamp) continue;
    const a = poly[edgeIdx];
    const c = poly[(edgeIdx + 1) % n];
    const ex = c.x - a.x;
    const ey = c.y - a.y;
    const len = Math.sqrt(ex * ex + ey * ey);
    if (len <= 1e-5) continue;

    const nx = (ey / len) * windingSign;
    const ny = (-ex / len) * windingSign;

    if (!centerInside && !allowBackFacing) {
      const centerSigned = (cx - a.x) * nx + (cy - a.y) * ny;
      if (centerSigned < -2) continue;
    }

    const edgeProj = a.x * nx + a.y * ny;

    let minCornerProj = Infinity;
    for (let ci = 0; ci < 4; ci++) {
      const proj = _mtvCornerX[ci] * nx + _mtvCornerY[ci] * ny;
      if (proj < minCornerProj) minCornerProj = proj;
    }

    const pen = edgeProj - minCornerProj;
    if (pen <= 0 || pen > maxReasonablePush) continue;

    const pushDist = pen + 0.35;
    const dx = nx * pushDist;
    const dy = ny * pushDist;

    const cleared = !aabbOverlapsClosedPolygon(boxX + dx, boxY + dy, boxW, boxH, poly, bounds);
    if (cleared) {
      if (!hasClear || pushDist < _mtvBestClearScratch.pen) {
        hasClear = true;
        _mtvBestClearScratch.axis = Math.abs(nx) >= Math.abs(ny) ? 'x' : 'y';
        _mtvBestClearScratch.dx = dx;
        _mtvBestClearScratch.dy = dy;
        _mtvBestClearScratch.nx = nx;
        _mtvBestClearScratch.ny = ny;
        _mtvBestClearScratch.pen = pushDist;
        _mtvBestClearScratch.edgeIdx = edgeIdx;
      }
    } else if (!hasFallback || pushDist < _mtvBestFallbackScratch.pen) {
      hasFallback = true;
      _mtvBestFallbackScratch.axis = Math.abs(nx) >= Math.abs(ny) ? 'x' : 'y';
      _mtvBestFallbackScratch.dx = dx;
      _mtvBestFallbackScratch.dy = dy;
      _mtvBestFallbackScratch.nx = nx;
      _mtvBestFallbackScratch.ny = ny;
      _mtvBestFallbackScratch.pen = pushDist;
      _mtvBestFallbackScratch.edgeIdx = edgeIdx;
    }
  }

  _mtvPassOutScratch.bestClear = hasClear ? _mtvBestClearScratch : null;
  _mtvPassOutScratch.bestFallback = hasFallback ? _mtvBestFallbackScratch : null;
  return _mtvPassOutScratch;
}

function tryMultiPassPolygonMtv(boxX, boxY, boxW, boxH, poly, bounds, windingSign, allowBackFacing, centerInside, refCx = null, refCy = null) {
  const pass1 = findSinglePassPolygonMtv(boxX, boxY, boxW, boxH, poly, bounds, windingSign, allowBackFacing, centerInside, refCx, refCy);
  let hasBest = false;
  if (pass1.bestClear) {
    copyMtvScratch(_mtvMultiBestScratch, pass1.bestClear);
    hasBest = true;
  }
  let hasFb = false;
  if (pass1.bestFallback) {
    copyMtvScratch(_mtvMultiFbScratch, pass1.bestFallback);
    hasFb = true;
  }

  // Wielokrotna projekcja MTV (do 3 krokow) dla wkleslych naroznikow i lukow,
  // porownywana dlugoscia z pojedynczym przejsciem (krotsze wyjscie z naroznika wygrywa).
  if (hasFb && (!hasBest || _mtvMultiFbScratch.pen < _mtvMultiBestScratch.pen)) {
    let accDx = _mtvMultiFbScratch.dx;
    let accDy = _mtvMultiFbScratch.dy;
    const hasRef = (typeof refCx === 'number' && typeof refCy === 'number');
    for (let step = 0; step < 2; step++) {
      const curCenterIn = hasRef ? false : pointInPolygon(boxX + accDx + boxW * 0.5, boxY + accDy + boxH * 0.5, poly);
      const next = findSinglePassPolygonMtv(
        boxX + accDx, boxY + accDy, boxW, boxH, poly, bounds, windingSign, allowBackFacing, curCenterIn,
        hasRef ? (refCx + accDx) : null, hasRef ? (refCy + accDy) : null
      );
      const pick = next.bestClear || next.bestFallback;
      if (!pick) break;
      accDx += pick.dx;
      accDy += pick.dy;
      const totalPen = Math.sqrt(accDx * accDx + accDy * accDy);
      if (totalPen > 1e-5 && !aabbOverlapsClosedPolygon(boxX + accDx, boxY + accDy, boxW, boxH, poly, bounds)) {
        const effNx = accDx / totalPen;
        const effNy = accDy / totalPen;
        if (!hasBest || totalPen < _mtvMultiBestScratch.pen) {
          hasBest = true;
          _mtvMultiBestScratch.axis = Math.abs(effNx) >= Math.abs(effNy) ? 'x' : 'y';
          _mtvMultiBestScratch.dx = accDx;
          _mtvMultiBestScratch.dy = accDy;
          _mtvMultiBestScratch.nx = effNx;
          _mtvMultiBestScratch.ny = effNy;
          _mtvMultiBestScratch.pen = totalPen;
          _mtvMultiBestScratch.edgeIdx = -1;
        }
        break;
      }
    }
  }

  _mtvMultiOutScratch.best = hasBest ? _mtvMultiBestScratch : null;
  _mtvMultiOutScratch.fallback = hasFb ? _mtvMultiFbScratch : null;
  return _mtvMultiOutScratch;
}

export function resolveAABBvsClosedPolygon(boxX, boxY, boxW, boxH, poly, bounds = null, opts = null) {
  if (!Array.isArray(poly) || poly.length < 3) return null;
  const b = bounds || computePolygonBounds(poly);
  const boxRight = boxX + boxW;
  const boxBottom = boxY + boxH;

  if (!aabbOverlapsClosedPolygon(boxX, boxY, boxW, boxH, poly, b)) {
    return null;
  }

  const vy = (opts && typeof opts.vy === 'number') ? opts.vy : 0;
  const prevBottom = (opts && typeof opts.prevBottom === 'number') ? opts.prevBottom : boxBottom;

  // Kierunek nawijania (dla CW w Y-down area2 < 0 -> normalna zewnetrzna krawedzi a->c to (dy, -dx))
  const windingSign = getPolygonSignedArea2(poly) <= 0 ? 1 : -1;
  const centerX = boxX + boxW * 0.5;
  const centerY = boxY + boxH * 0.5;
  const centerInside = pointInPolygon(centerX, centerY, poly);
  const hasPrevPos = !!(opts && typeof opts.prevX === 'number' && typeof opts.prevY === 'number' && Number.isFinite(opts.prevX) && Number.isFinite(opts.prevY));
  const prevCx = hasPrevPos ? (opts.prevX + boxW * 0.5) : centerX;
  const prevCy = hasPrevPos ? (opts.prevY + boxH * 0.5) : centerY;
  const prevCenterOutside = hasPrevPos && !pointInPolygon(prevCx, prevCy, poly);

  // Ochrona plynnego chodu po grzbiecie gornym ORAZ po wewnetrznych polkach pod nawisami:
  // wylacznie gdy srodek postaci jest NA ZEWNATRZ bryly, gorny korpus nie zahacza o sciane luku,
  // a stopy tylko plytko muskaja faktycznie chodzona krawedz ( Proporcjonalnie do grubosci pasma).
  const vSpansCenter = getPolygonVerticalSpansAtX(poly, centerX, windingSign);
  let hasWalkableTopOverlap = false;
  if (!centerInside && vSpansCenter.length > 0 && vy >= -1) {
    const upperBodyOverlaps = (boxH > 20) && aabbOverlapsClosedPolygon(boxX, boxY, boxW, boxH - 16, poly, b);
    for (let si = 0; si < vSpansCenter.length; si++) {
      const sp = vSpansCenter[si];
      const spanThick = Math.max(0, sp.maxY - sp.minY);
      const maxFootDip = Math.min(14, Math.max(4, spanThick * 0.55));
      if (!upperBodyOverlaps && sp.topWalkable && boxBottom >= sp.minY - 2 && boxBottom <= sp.minY + maxFootDip && boxY < sp.minY && prevBottom <= sp.minY + maxFootDip + 4) {
        return null;
      }
      if (sp.topWalkable && boxBottom >= sp.minY - 2 && boxY < sp.minY) {
        hasWalkableTopOverlap = true;
      }
    }
  }

  // 1. Preferuj krawedzie frontowe (po stronie pozycji startowej podkroku prevX/prevY lub srodka AABB)
  //    aby cienki luk (12px) przy szybkim locie Turbo nigdy nie wypychal postaci na druga strone rury.
  if (prevCenterOutside || !centerInside) {
    const refCx = prevCenterOutside ? prevCx : centerX;
    const refCy = prevCenterOutside ? prevCy : centerY;
    const frontRes = tryMultiPassPolygonMtv(boxX, boxY, boxW, boxH, poly, b, windingSign, false, false, refCx, refCy);
    if (frontRes.best) {
      if (!centerInside) {
        const bevel = tryGhostEndCapBevel(
          boxX, boxY, boxW, boxH, poly, b, windingSign,
          frontRes.best, refCx, refCy, hasPrevPos,
          hasPrevPos ? (boxX - opts.prevX) : 0,
          hasPrevPos ? (boxY - opts.prevY) : 0
        );
        if (bevel) return bevel;
      }
      return copyMtvScratch(_aabbFinalScratch, frontRes.best);
    }
  }

  // 2. Pelna projekcja po wszystkich krawedziach (takze dla srodka wewnatrz SOLID poligonu)
  const anyRes = tryMultiPassPolygonMtv(boxX, boxY, boxW, boxH, poly, b, windingSign, true, centerInside);
  if (anyRes.best) return copyMtvScratch(_aabbFinalScratch, anyRes.best);

  // 3. Awaryjne wypchniecie po najblizszej krawedzi na ZEWNATRZ, gdy srodek (cx, cy) jest wewnatrz SOLID wielokata
  if (centerInside) {
    const n = poly.length;
    let bestEdge = -1;
    let bestDistSq = Infinity;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const c = poly[(i + 1) % n];
      const dSq = pointToSegmentDistSqVal(centerX, centerY, a.x, a.y, c.x, c.y);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestEdge = i;
      }
    }
    if (bestEdge >= 0) {
      const norm = getPolygonEdgeOutwardNormal(poly, bestEdge, windingSign);
      if (norm) {
        const a = poly[bestEdge];
        const edgeProj = a.x * norm.nx + a.y * norm.ny;
        _mtvCornerX[0] = boxX; _mtvCornerY[0] = boxY;
        _mtvCornerX[1] = boxRight; _mtvCornerY[1] = boxY;
        _mtvCornerX[2] = boxRight; _mtvCornerY[2] = boxBottom;
        _mtvCornerX[3] = boxX; _mtvCornerY[3] = boxBottom;
        let minCornerProj = Infinity;
        for (let ci = 0; ci < 4; ci++) {
          const proj = _mtvCornerX[ci] * norm.nx + _mtvCornerY[ci] * norm.ny;
          if (proj < minCornerProj) minCornerProj = proj;
        }
        const pushDist = Math.max(1.0, (edgeProj - minCornerProj) + 1.0);
        _aabbFinalScratch.hit = true;
        _aabbFinalScratch.axis = Math.abs(norm.nx) >= Math.abs(norm.ny) ? 'x' : 'y';
        _aabbFinalScratch.dx = norm.nx * pushDist;
        _aabbFinalScratch.dy = norm.ny * pushDist;
        _aabbFinalScratch.nx = norm.nx;
        _aabbFinalScratch.ny = norm.ny;
        _aabbFinalScratch.pen = pushDist;
        _aabbFinalScratch.edgeIdx = bestEdge;
        return _aabbFinalScratch;
      }
    }
  }

  // 4. Fallback dla glebokiego zakleszczenia: najmniejsze wypchniecie z faktycznego przedzialu poziomego/pionowego (NIGDY AABB maxY!)
  let hasCard = false;
  if (anyRes.fallback) {
    hasCard = true;
    _aabbCardScratch.axis = anyRes.fallback.axis;
    _aabbCardScratch.dx = anyRes.fallback.dx;
    _aabbCardScratch.dy = anyRes.fallback.dy;
    _aabbCardScratch.nx = anyRes.fallback.nx;
    _aabbCardScratch.ny = anyRes.fallback.ny;
    _aabbCardScratch.pen = anyRes.fallback.pen;
  }
  _sampleYsScratch[0] = boxY + 2;
  _sampleYsScratch[1] = centerY;
  _sampleYsScratch[2] = boxBottom - 2;
  for (let i = 0; i < 3; i++) {
    const hSpans = getPolygonHorizontalSpansAtY(poly, _sampleYsScratch[i]);
    for (let s = 0; s < hSpans.length; s++) {
      const sp = hSpans[s];
      if (boxRight > sp.minX && boxX < sp.maxX) {
        const pLeft = boxRight - sp.minX + 0.5;
        if (!hasCard || pLeft < _aabbCardScratch.pen) {
          hasCard = true;
          _aabbCardScratch.axis = 'x'; _aabbCardScratch.dx = -pLeft; _aabbCardScratch.dy = 0;
          _aabbCardScratch.nx = -1; _aabbCardScratch.ny = 0; _aabbCardScratch.pen = pLeft;
        }
        const pRight = sp.maxX - boxX + 0.5;
        if (!hasCard || pRight < _aabbCardScratch.pen) {
          hasCard = true;
          _aabbCardScratch.axis = 'x'; _aabbCardScratch.dx = pRight; _aabbCardScratch.dy = 0;
          _aabbCardScratch.nx = 1; _aabbCardScratch.ny = 0; _aabbCardScratch.pen = pRight;
        }
      }
    }
  }

  _sampleXsScratch[0] = boxX + 2;
  _sampleXsScratch[1] = centerX;
  _sampleXsScratch[2] = boxRight - 2;
  for (let i = 0; i < 3; i++) {
    const vSpans = getPolygonVerticalSpansAtX(poly, _sampleXsScratch[i], windingSign);
    for (let s = 0; s < vSpans.length; s++) {
      const sp = vSpans[s];
      if (boxBottom > sp.minY && boxY < sp.maxY) {
        const pUp = boxBottom - sp.minY + 0.5;
        if ((sp.topWalkable || hasWalkableTopOverlap) && (!hasCard || pUp < _aabbCardScratch.pen)) {
          hasCard = true;
          _aabbCardScratch.axis = 'y'; _aabbCardScratch.dx = 0; _aabbCardScratch.dy = -pUp;
          _aabbCardScratch.nx = 0; _aabbCardScratch.ny = -1; _aabbCardScratch.pen = pUp;
        }
        const pDown = sp.maxY - boxY + 0.5;
        if (!hasCard || pDown < _aabbCardScratch.pen) {
          hasCard = true;
          _aabbCardScratch.axis = 'y'; _aabbCardScratch.dx = 0; _aabbCardScratch.dy = pDown;
          _aabbCardScratch.nx = 0; _aabbCardScratch.ny = 1; _aabbCardScratch.pen = pDown;
        }
      }
    }
  }

  return hasCard ? _aabbCardScratch : null;
}

const _tmpCirclePolyBounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
const _tmpSegPolyBounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 };

function fillPolygonBoundsFast(poly, outBounds) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  outBounds.minX = minX;
  outBounds.maxX = maxX;
  outBounds.minY = minY;
  outBounds.maxY = maxY;
  return outBounds;
}

export function resolveCircleVsClosedPolygon(cx, cy, r, poly, bounds = null, out = null, prevX = null, prevY = null) {
  if (!Array.isArray(poly) || poly.length < 3) return null;
  const b = bounds || fillPolygonBoundsFast(poly, _tmpCirclePolyBounds);
  const hasPrev = (typeof prevX === 'number' && typeof prevY === 'number' && Number.isFinite(prevX) && Number.isFinite(prevY));
  if (hasPrev) {
    const mMinX = (prevX < cx ? prevX : cx) - r;
    const mMaxX = (prevX > cx ? prevX : cx) + r;
    const mMinY = (prevY < cy ? prevY : cy) - r;
    const mMaxY = (prevY > cy ? prevY : cy) + r;
    if (mMaxX < b.minX || mMinX > b.maxX || mMaxY < b.minY || mMinY > b.maxY) {
      return null;
    }
  } else if (cx + r < b.minX || cx - r > b.maxX || cy + r < b.minY || cy - r > b.maxY) {
    return null;
  }

  const n = poly.length;
  const windingSign = getPolygonSignedArea2(poly) <= 0 ? 1 : -1;

  // Jesli przekazano pozycje poczatkowa kroku (prevX, prevY) spoza bryly, najpierw wykryj
  // pierwsza frontowa krawedz wejscia, aby cienki luk (12 px) nigdy nie wypychal na druga strone.
  if (hasPrev) {
    const d1x = cx - prevX;
    const d1y = cy - prevY;
    if (d1x * d1x + d1y * d1y > 1e-8 && !pointInPolygon(prevX, prevY, poly)) {
      let bestT = Infinity;
      let bestSegIdx = -1;
      let bestSegNx = 0;
      let bestSegNy = -1;
      for (let i = 0; i < n; i++) {
        const a = poly[i];
        const c = poly[(i + 1) % n];
        const d2x = c.x - a.x;
        const d2y = c.y - a.y;
        const denom = d1x * d2y - d1y * d2x;
        if (Math.abs(denom) < 1e-6) continue;
        const u = ((a.x - prevX) * d2y - (a.y - prevY) * d2x) / denom;
        const v = ((a.x - prevX) * d1y - (a.y - prevY) * d1x) / denom;
        if (u >= 0 && u <= 1 && v >= 0 && v <= 1 && u < bestT) {
          const len = Math.sqrt(d2x * d2x + d2y * d2y);
          if (len <= 1e-5) continue;
          const enx = (d2y / len) * windingSign;
          const eny = (-d2x / len) * windingSign;
          // Akceptuj tylko krawedz frontowa (normalna skierowana w strone pozycji startowej)
          if (enx * d1x + eny * d1y < 0) {
            bestT = u;
            bestSegIdx = i;
            bestSegNx = enx;
            bestSegNy = eny;
          }
        }
      }
      if (bestSegIdx >= 0) {
        const hx = prevX + d1x * bestT;
        const hy = prevY + d1y * bestT;
        const pen = ((hx - cx) * bestSegNx + (hy - cy) * bestSegNy) + r;
        if (pen > 0) {
          const res = out || {};
          res.hit = true;
          res.nx = bestSegNx;
          res.ny = bestSegNy;
          res.pen = pen;
          res.hitX = hx;
          res.hitY = hy;
          res.edgeIndex = bestSegIdx;
          res.walkable = bestSegNy < WALKABLE_POLYGON_NY_THRESHOLD;
          return res;
        }
      }
    }
  }

  let minDistSq = Infinity;
  let closestX = cx;
  let closestY = cy;
  let bestEdgeIdx = -1;

  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const c = poly[(i + 1) % n];
    const dx = c.x - a.x;
    const dy = c.y - a.y;
    const lenSq = dx * dx + dy * dy;
    let qx = a.x;
    let qy = a.y;
    if (lenSq > 1e-8) {
      let t = ((cx - a.x) * dx + (cy - a.y) * dy) / lenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      qx = a.x + t * dx;
      qy = a.y + t * dy;
    }
    const ex = cx - qx;
    const ey = cy - qy;
    const dSq = ex * ex + ey * ey;
    if (dSq < minDistSq) {
      minDistSq = dSq;
      closestX = qx;
      closestY = qy;
      bestEdgeIdx = i;
    }
  }

  const minDist = Math.sqrt(minDistSq);
  const inside = pointInPolygon(cx, cy, poly);
  if (!inside && minDist >= r) return null;

  let edgeNx = 0;
  let edgeNy = -1;
  if (bestEdgeIdx >= 0) {
    const ea = poly[bestEdgeIdx];
    const ec = poly[(bestEdgeIdx + 1) % n];
    const eex = ec.x - ea.x;
    const eey = ec.y - ea.y;
    const eLen = Math.sqrt(eex * eex + eey * eey);
    if (eLen > 1e-5) {
      edgeNx = (eey / eLen) * windingSign;
      edgeNy = (-eex / eLen) * windingSign;
    }
  }
  const walkable = edgeNy < WALKABLE_POLYGON_NY_THRESHOLD;

  let nx = cx - closestX;
  let ny = cy - closestY;
  const nLen = Math.sqrt(nx * nx + ny * ny);
  if (inside || nLen <= 1e-5) {
    nx = edgeNx;
    ny = edgeNy;
  } else {
    nx /= nLen;
    ny /= nLen;
  }

  const pen = inside ? (r + minDist) : (r - minDist);
  const res = out || {};
  res.hit = true;
  res.nx = nx;
  res.ny = ny;
  res.pen = pen;
  res.hitX = closestX;
  res.hitY = closestY;
  res.edgeIndex = bestEdgeIdx;
  res.walkable = walkable;
  return res;
}

export function intersectSegmentWithClosedPolygon(x1, y1, x2, y2, poly, bounds = null, out = null) {
  if (!Array.isArray(poly) || poly.length < 3) return null;
  const b = bounds || fillPolygonBoundsFast(poly, _tmpSegPolyBounds);
  const rMinX = x1 < x2 ? x1 : x2;
  const rMaxX = x1 > x2 ? x1 : x2;
  const rMinY = y1 < y2 ? y1 : y2;
  const rMaxY = y1 > y2 ? y1 : y2;

  if (rMaxX < b.minX || rMinX > b.maxX || rMaxY < b.minY || rMinY > b.maxY) {
    return null;
  }

  const n = poly.length;
  const windingSign = getPolygonSignedArea2(poly) <= 0 ? 1 : -1;

  if (pointInPolygon(x1, y1, poly)) {
    let bestEdgeIdx = 0;
    let bestDistSq = Infinity;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const c = poly[(i + 1) % n];
      const dSq = pointToSegmentDistSqVal(x1, y1, a.x, a.y, c.x, c.y);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestEdgeIdx = i;
      }
    }
    const ea = poly[bestEdgeIdx];
    const ec = poly[(bestEdgeIdx + 1) % n];
    const eex = ec.x - ea.x;
    const eey = ec.y - ea.y;
    const eLen = Math.sqrt(eex * eex + eey * eey) || 1;
    const nx = (eey / eLen) * windingSign;
    const ny = (-eex / eLen) * windingSign;

    const res = out || {};
    res.hit = true;
    res.t = 0;
    res.x = x1;
    res.y = y1;
    res.hitX = x1;
    res.hitY = y1;
    res.nx = nx;
    res.ny = ny;
    res.edgeIndex = bestEdgeIdx;
    res.walkable = ny < WALKABLE_POLYGON_NY_THRESHOLD;
    return res;
  }

  const d1x = x2 - x1;
  const d1y = y2 - y1;
  let bestT = Infinity;
  let bestEdgeIdx = -1;
  let bestNx = 0;
  let bestNy = -1;

  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const c = poly[(i + 1) % n];
    const d2x = c.x - a.x;
    const d2y = c.y - a.y;
    const denom = d1x * d2y - d1y * d2x;
    if (Math.abs(denom) < 1e-6) continue;

    const u = ((a.x - x1) * d2y - (a.y - y1) * d2x) / denom;
    const v = ((a.x - x1) * d1y - (a.y - y1) * d1x) / denom;
    if (u >= 0 && u <= 1 && v >= 0 && v <= 1 && u < bestT) {
      const len = Math.sqrt(d2x * d2x + d2y * d2y) || 1;
      let nx = (d2y / len) * windingSign;
      let ny = (-d2x / len) * windingSign;
      if (nx * d1x + ny * d1y > 0) {
        nx = -nx;
        ny = -ny;
      }
      bestT = u;
      bestEdgeIdx = i;
      bestNx = nx;
      bestNy = ny;
    }
  }

  if (bestEdgeIdx < 0) return null;
  const hx = x1 + d1x * bestT;
  const hy = y1 + d1y * bestT;
  const res = out || {};
  res.hit = true;
  res.t = bestT;
  res.x = hx;
  res.y = hy;
  res.hitX = hx;
  res.hitY = hy;
  res.nx = bestNx;
  res.ny = bestNy;
  res.edgeIndex = bestEdgeIdx;
  res.walkable = bestNy < WALKABLE_POLYGON_NY_THRESHOLD;
  return res;
}

export function isPointInsideSolidPlatform(x, y, plat, groundY = 1200) {
  if (!plat || plat.solid === false || plat.intact === false || plat.destroyed) return false;
  if (plat.isClosedPolygon && Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
    const b = plat._polyBounds || fillPolygonBoundsFast(plat.polygon, _tmpCirclePolyBounds);
    if (x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) return false;
    return pointInPolygon(x, y, plat.polygon);
  }
  const px = plat.x !== undefined ? plat.x : 0;
  const pw = plat.w !== undefined ? plat.w : (plat.width || 0);
  const py = plat.y !== undefined ? plat.y : (groundY - (plat.relY || 0));
  const ph = plat.h !== undefined ? plat.h : (plat.height || plat.thickness || 20);
  return x >= px && x <= px + pw && y >= py && y <= py + ph;
}
