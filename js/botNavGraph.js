// =========================================================================
// BOTNAVGRAPH.JS - CZYSTY, ZERO-ALOKACYJNY SILNIK GRAFU NAWIGACYJNEGO AI
// Pure leaf module: 0 imports from js/, 0 cycles, ZERO EMOJIS.
// =========================================================================

export const NAV_NODE_TYPE = Object.freeze({ SURFACE: 0, SLOPE: 1, ONE_WAY: 2, AIR_PORTAL: 3 });
export const NAV_EDGE_TYPE = Object.freeze({ WALK: 0, DROP: 1, JUMP: 2, FLY: 3 });
export const NAV_EDGE_TYPE_NAMES = Object.freeze(['WALK', 'DROP', 'JUMP', 'FLY']);
const WALKABLE_NY_THRESHOLD = -0.62;
const DEFAULT_BOT_WIDTH = 26;
const DEFAULT_BOT_HEIGHT = 72;
const WORLD_MARGIN_PAD = 14;
const HEADROOM_PAD = 8;
const FOOT_LIFT = 3;
const INF_COST = 1e30;
const MAX_STAMP = 0x3fffffff;

// 1. Pure scalar geometry helpers (zero runtime allocations)
function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function computePolygonBounds(poly) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
  }
  return { minX, maxX, minY, maxY };
}
function getPolygonSignedArea2(poly) {
  let area2 = 0;
  for (let i = 0, n = poly.length; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; area2 += (b.x - a.x) * (b.y + a.y); }
  return area2;
}
function getEdgeOutwardNy(poly, i, windingSign) {
  const a = poly[i], b = poly[(i + 1) % poly.length], ex = b.x - a.x, len = Math.hypot(ex, b.y - a.y);
  return len <= 1e-5 ? 0 : (-ex / len) * windingSign;
}
function pointToSegmentDistSq(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-8) return (px - ax) * (px - ax) + (py - ay) * (py - ay);
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
  const ex = px - (ax + t * dx), ey = py - (ay + t * dy);
  return ex * ex + ey * ey;
}
function pointInPolygon(px, py, poly, bounds) {
  if (px < bounds.minX || px > bounds.maxX || py < bounds.minY || py > bounds.maxY) return false;
  let inside = false;
  for (let i = 0, n = poly.length, j = n - 1; i < n; j = i++) {
    const xi = poly[i].x, yi = poly[i].y, xj = poly[j].x, yj = poly[j].y;
    if (pointToSegmentDistSq(px, py, xi, yi, xj, yj) <= 1e-4) return true;
    if (((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}
function segmentIntersectsAABB(ax, ay, bx, by, minX, minY, maxX, maxY) {
  if ((ax > maxX && bx > maxX) || (ax < minX && bx < minX)) return false;
  if ((ay > maxY && by > maxY) || (ay < minY && by < minY)) return false;
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dy = by - ay;
  if (Math.abs(dx) <= 1e-8) { if (ax < minX || ax > maxX) return false; }
  else {
    const inv = 1 / dx;
    let r1 = (minX - ax) * inv, r2 = (maxX - ax) * inv;
    if (r1 > r2) { const tmp = r1; r1 = r2; r2 = tmp; }
    if (r1 > t0) t0 = r1; if (r2 < t1) t1 = r2; if (t0 > t1) return false;
  }
  if (Math.abs(dy) <= 1e-8) { if (ay < minY || ay > maxY) return false; }
  else {
    const inv = 1 / dy;
    let r1 = (minY - ay) * inv, r2 = (maxY - ay) * inv;
    if (r1 > r2) { const tmp = r1; r1 = r2; r2 = tmp; }
    if (r1 > t0) t0 = r1; if (r2 < t1) t1 = r2; if (t0 > t1) return false;
  }
  return t0 <= t1;
}
function aabbOverlapsRect(minX, minY, maxX, maxY, r) {
  return minX < r.maxX && maxX > r.minX && minY < r.maxY && maxY > r.minY;
}
function aabbOverlapsPolygon(minX, minY, maxX, maxY, poly, bounds) {
  const lx = minX + 0.5, rx = maxX - 0.5, ty = minY + 0.5, by = maxY - 0.5;
  if (rx <= lx || by <= ty) return false;
  if (rx <= bounds.minX || lx >= bounds.maxX || by <= bounds.minY || ty >= bounds.maxY) return false;
  if (pointInPolygon(lx, ty, poly, bounds) || pointInPolygon(rx, ty, poly, bounds) || pointInPolygon(lx, by, poly, bounds) || pointInPolygon(rx, by, poly, bounds) || pointInPolygon((lx + rx) * 0.5, (ty + by) * 0.5, poly, bounds)) return true;
  for (let i = 0, n = poly.length; i < n; i++) {
    const a = poly[i];
    if (a.x > lx && a.x < rx && a.y > ty && a.y < by) return true;
    const b = poly[(i + 1) % n];
    if (segmentIntersectsAABB(a.x, a.y, b.x, b.y, lx, ty, rx, by)) return true;
  }
  return false;
}
function isBodyBoxBlocked(cx, feetY, halfW, bodyH, geom, slopeAbs = 0) {
  if (cx < geom.worldMinX + halfW + WORLD_MARGIN_PAD || cx > geom.worldMaxX - halfW - WORLD_MARGIN_PAD) return true;
  if (feetY >= geom.lethalY - 4 || feetY - bodyH < geom.minYBound) return true;
  const hazards = geom.hazardBoxes;
  for (let i = 0; i < hazards.length; i++) {
    const h = hazards[i];
    if (cx + halfW * 0.5 > h.minX && cx - halfW * 0.5 < h.maxX && feetY >= h.minY - 2 && feetY - bodyH < h.maxY) return true;
  }
  const bottomLift = slopeAbs > 0.05 ? Math.min(20, Math.ceil(halfW * slopeAbs) + 3) : FOOT_LIFT;
  const minX = cx - halfW, maxX = cx + halfW, minY = feetY - bodyH, maxY = feetY - bottomLift;
  const sMinX = cx - 2, sMaxX = cx + 2, sMaxY = feetY - 2;
  const rects = geom.solidRects;
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    if (aabbOverlapsRect(minX, minY, maxX, maxY, r)) return true;
    if (bottomLift > FOOT_LIFT && aabbOverlapsRect(sMinX, minY, sMaxX, sMaxY, r)) return true;
  }
  const polys = geom.polygons;
  for (let i = 0; i < polys.length; i++) {
    const p = polys[i];
    if (aabbOverlapsPolygon(minX, minY, maxX, maxY, p.polygon, p.bounds)) return true;
    if (bottomLift > FOOT_LIFT && aabbOverlapsPolygon(sMinX, minY, sMaxX, sMaxY, p.polygon, p.bounds)) return true;
  }
  return false;
}
function sweptBoxHitsSegment(x1, y1, x2, y2, hx, yMinOff, yMaxOff, ax, ay, bx, by) {
  const sMinX = ax < bx ? ax : bx, sMaxX = ax > bx ? ax : bx;
  const sMinY = ay < by ? ay : by, sMaxY = ay > by ? ay : by;
  const pMinX = (x1 < x2 ? x1 : x2) - hx, pMaxX = (x1 > x2 ? x1 : x2) + hx;
  if (sMaxX < pMinX || sMinX > pMaxX) return false;
  const pMinY = (y1 < y2 ? y1 : y2) + yMinOff, pMaxY = (y1 > y2 ? y1 : y2) + yMaxOff;
  if (sMaxY < pMinY || sMinY > pMaxY) return false;
  const hh = (yMaxOff - yMinOff) * 0.5;
  const cyOff = (yMinOff + yMaxOff) * 0.5;
  const c1y = y1 + cyOff, c2y = y2 + cyOff;
  const dx = x2 - x1, dy = y2 - y1;
  // Axis 3: perpendicular to sweep direction (-dy, dx)
  const nx = -dy, ny = dx;
  const rSweep = Math.abs(nx) * hx + Math.abs(ny) * hh;
  const cDot = nx * x1 + ny * c1y;
  const dA = nx * ax + ny * ay, dB = nx * bx + ny * by;
  if ((dA > dB ? dA : dB) < cDot - rSweep || (dA < dB ? dA : dB) > cDot + rSweep) return false;
  // Axis 4: perpendicular to polygon edge (-(by - ay), bx - ax)
  const ex = -(by - ay), ey = bx - ax;
  const rEdge = Math.abs(ex) * hx + Math.abs(ey) * hh;
  const eRef = ex * ax + ey * ay;
  const p1Dot = ex * x1 + ey * c1y, p2Dot = ex * x2 + ey * c2y;
  if ((p1Dot > p2Dot ? p1Dot : p2Dot) + rEdge < eRef || (p1Dot < p2Dot ? p1Dot : p2Dot) - rEdge > eRef) return false;
  return true;
}
function isCorridorClear(x1, y1, x2, y2, geom, footLift = FOOT_LIFT, slopeMask = 0) {
  const halfW = geom.halfW, bodyH = geom.botHeight;
  const minBX = geom.worldMinX + halfW + 4, maxBX = geom.worldMaxX - halfW - 4;
  if (x1 < minBX || x1 > maxBX || x2 < minBX || x2 > maxBX) return false;
  if (y1 >= geom.lethalY - 4 || y2 >= geom.lethalY - 4) return false;
  if (y1 - bodyH < geom.minYBound - 24 || y2 - bodyH < geom.minYBound - 24) return false;
  const expX = halfW - 1, rects = geom.solidRects, hazards = geom.hazardBoxes, polys = geom.polygons;
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    if (segmentIntersectsAABB(x1, y1, x2, y2, r.minX - expX, r.minY + footLift, r.maxX + expX, r.maxY + bodyH - 1)) return false;
  }
  for (let i = 0; i < hazards.length; i++) {
    const h = hazards[i];
    if (segmentIntersectsAABB(x1, y1, x2, y2, h.minX - 2, h.minY, h.maxX + 2, h.maxY + bodyH)) return false;
  }
  const yMinOff = -bodyH + 1, bodyYMax = -16, cyB = (yMinOff + bodyYMax) * 0.5;
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
  const fT0 = ((slopeMask & 1) && len > 1e-4) ? Math.min(0.45, 22 / len) : 0;
  const fT1 = ((slopeMask & 2) && len > 1e-4) ? Math.max(0.55, 1 - 22 / len) : 1;
  const fx1 = x1 + dx * fT0, fy1 = y1 + dy * fT0, fx2 = x1 + dx * fT1, fy2 = y1 + dy * fT1;
  const footActive = footLift < 16 && fT0 < fT1;
  const cyF = (bodyYMax - footLift) * 0.5, midX = (x1 + x2) * 0.5, mCyB = (y1 + y2) * 0.5 + cyB;
  for (let pi = 0; pi < polys.length; pi++) {
    const p = polys[pi], b = p.bounds;
    if (!segmentIntersectsAABB(x1, y1, x2, y2, b.minX - expX, b.minY + footLift, b.maxX + expX, b.maxY + bodyH - 1)) continue;
    const poly = p.polygon;
    if (pointInPolygon(midX, mCyB, poly, b) || pointInPolygon(x1, y1 + cyB, poly, b) || pointInPolygon(x2, y2 + cyB, poly, b)) return false;
    const onP = (slopeMask & 1 && aabbOverlapsPolygon(x1 - expX, y1 - 16, x1 + expX, y1 - footLift, poly, b)) ||
                (slopeMask & 2 && aabbOverlapsPolygon(x2 - expX, y2 - 16, x2 + expX, y2 - footLift, poly, b));
    const sx1 = onP ? fx1 : x1, sy1 = onP ? fy1 : y1, sx2 = onP ? fx2 : x2, sy2 = onP ? fy2 : y2;
    const chkFeet = footLift < 16 && (!onP || footActive);
    if (chkFeet && pointInPolygon((sx1 + sx2) * 0.5, (sy1 + sy2) * 0.5 + cyF, poly, b)) return false;
    for (let i = 0, n = poly.length; i < n; i++) {
      const a = poly[i], c = poly[(i + 1) % n];
      if (sweptBoxHitsSegment(x1, y1, x2, y2, expX, yMinOff, bodyYMax, a.x, a.y, c.x, c.y)) return false;
      if (chkFeet && sweptBoxHitsSegment(sx1, sy1, sx2, sy2, expX, bodyYMax, -footLift, a.x, a.y, c.x, c.y)) return false;
    }
  }
  return true;
}

// 2. Geometry normalization
function isOneWayPlatform(p) {
  return !!(p && (p.oneWay === true || p.isDropThrough === true || p.dropThrough === true || p.allowDropThrough === true || p.type === 'catwalk' || p.type === 'cyber_catwalk' || p.type === 'floating_hex' || p.isVine === true));
}
function hasVaryingSurfacePoints(p) {
  if (!p || !Array.isArray(p.surfacePoints) || p.surfacePoints.length < 2) return false;
  const y0 = p.surfacePoints[0].y;
  for (let i = 1; i < p.surfacePoints.length; i++) {
    if (Math.abs(p.surfacePoints[i].y - y0) > 1.5) return true;
  }
  return false;
}
function getRectW(o) { return typeof o.w === 'number' ? o.w : (typeof o.width === 'number' ? o.width : 0); }
function getRectH(o) { return typeof o.h === 'number' ? o.h : (typeof o.height === 'number' ? o.height : (typeof o.thickness === 'number' ? o.thickness : 0)); }
function sampleSpanY(span, x) {
  if (x < span.minX - 6 || x > span.maxX + 6) return null;
  if (span.isFlat) return span.y;
  const pts = span.points;
  if (!pts || pts.length < 2) return null;
  const cx = clamp(x, span.minX, span.maxX);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const minEx = a.x < b.x ? a.x : b.x, maxEx = a.x > b.x ? a.x : b.x;
    if (cx >= minEx - 1e-4 && cx <= maxEx + 1e-4) {
      const dx = b.x - a.x;
      if (Math.abs(dx) <= 1e-5) return a.y < b.y ? a.y : b.y;
      return a.y + clamp((cx - a.x) / dx, 0, 1) * (b.y - a.y);
    }
  }
  return null;
}
function flushWalkablePolyChain(chain, id, outSpans) {
  if (!chain || chain.length < 2) return;
  let minX = Infinity, maxX = -Infinity;
  for (let i = 0; i < chain.length; i++) {
    if (chain[i].x < minX) minX = chain[i].x;
    if (chain[i].x > maxX) maxX = chain[i].x;
  }
  if (maxX - minX < 44) return;
  const pts = chain[0].x <= chain[chain.length - 1].x ? chain : chain.slice().reverse();
  outSpans.push({ id: id || '', isFlat: false, oneWay: false, points: pts, minX, maxX, y: pts[0].y, nodeType: NAV_NODE_TYPE.SLOPE });
}
function normalizeGeometry(snapshot) {
  const worldMinX = typeof snapshot.worldMinX === 'number' ? snapshot.worldMinX : 0;
  const worldWidth = typeof snapshot.worldWidth === 'number' ? snapshot.worldWidth : 4000;
  const worldMaxX = worldMinX + worldWidth;
  const worldMinY = typeof snapshot.worldMinY === 'number' ? snapshot.worldMinY : 0;
  const worldHeight = typeof snapshot.worldHeight === 'number' ? snapshot.worldHeight : 2400;
  const botWidth = typeof snapshot.botWidth === 'number' ? snapshot.botWidth : DEFAULT_BOT_WIDTH;
  const botHeight = typeof snapshot.botHeight === 'number' ? snapshot.botHeight : DEFAULT_BOT_HEIGHT;
  let lethalY = worldMinY + worldHeight + 200;
  if (typeof snapshot.killY === 'number' && Number.isFinite(snapshot.killY) && snapshot.killY < lethalY) lethalY = snapshot.killY;
  if (typeof snapshot.acidY === 'number' && Number.isFinite(snapshot.acidY) && snapshot.acidY < lethalY) lethalY = snapshot.acidY;
  const solidRects = [], polygons = [], hazardBoxes = [], walkableSpans = [];
  const seenPolys = new Set(), seenPolyIds = new Set();
  const pushPolygon = (obj) => {
    if (!obj || obj.solid === false || obj.intact === false || obj.blocksMovement === false) return;
    if (obj.isDynamicDebris || obj.excludeFromNavGraph) return;
    if (typeof obj.hp === 'number' && obj.hp <= 0) return;
    const pts = obj.polygon || obj.points;
    if (!Array.isArray(pts) || pts.length < 3 || seenPolys.has(pts)) return;
    if (obj.id && seenPolyIds.has(obj.id)) return;
    seenPolys.add(pts);
    if (obj.id) seenPolyIds.add(obj.id);
    polygons.push({ id: obj.id || '', polygon: pts, bounds: obj._polyBounds || computePolygonBounds(pts), windingSign: getPolygonSignedArea2(pts) <= 0 ? 1 : -1, isExtrudedSlope: false });
  };
  const pushSolidRect = (id, x, y, w, h, isWall) => {
    if (w > 0 && h > 0) solidRects.push({ id: id || '', minX: x, minY: y, maxX: x + w, maxY: y + h, w, h, isWall: !!isWall });
  };
  if (Array.isArray(snapshot.hazardBoxes)) {
    for (let i = 0; i < snapshot.hazardBoxes.length; i++) {
      const h = snapshot.hazardBoxes[i];
      if (!h) continue;
      const minX = typeof h.minX === 'number' ? h.minX : (h.x || 0);
      const minY = typeof h.minY === 'number' ? h.minY : (h.y || 0);
      const maxX = typeof h.maxX === 'number' ? h.maxX : (minX + getRectW(h));
      const maxY = typeof h.maxY === 'number' ? h.maxY : (minY + getRectH(h));
      if (maxX > minX && maxY > minY) hazardBoxes.push({ minX, minY, maxX, maxY });
    }
  }
  if (Array.isArray(snapshot.polygons)) {
    for (let i = 0; i < snapshot.polygons.length; i++) pushPolygon(snapshot.polygons[i]);
  }
  if (Array.isArray(snapshot.solidRects)) {
    for (let i = 0; i < snapshot.solidRects.length; i++) {
      const r = snapshot.solidRects[i];
      if (!r || r.solid === false || r.intact === false || r.blocksMovement === false) continue;
      if (typeof r.hp === 'number' && r.hp <= 0) continue;
      pushSolidRect(r.id, r.x || 0, r.y || 0, getRectW(r), getRectH(r), r.isWall);
    }
  }
  if (Array.isArray(snapshot.platforms)) {
    for (let i = 0; i < snapshot.platforms.length; i++) {
      const p = snapshot.platforms[i];
      if (!p) continue;
      if (p.isDynamicDebris || p.excludeFromNavGraph) continue;
      if (p.type === 'water') {
        const w = getRectW(p), h = getRectH(p);
        if (w > 0 && h > 0) hazardBoxes.push({ minX: p.x || 0, minY: p.y || 0, maxX: (p.x || 0) + w, maxY: (p.y || 0) + h });
        continue;
      }
      if (p.solid === false || p.intact === false || p.blocksMovement === false) continue;
      if (typeof p.hp === 'number' && p.hp <= 0) continue;
      if (p.isClosedPolygon && Array.isArray(p.polygon) && p.polygon.length >= 3 && !isOneWayPlatform(p)) { pushPolygon(p); continue; }
      const px = typeof p.x === 'number' ? p.x : 0, py = typeof p.y === 'number' ? p.y : 0;
      const pw = getRectW(p), ph = getRectH(p);
      const oneWay = isOneWayPlatform(p);
      const isSlope = !!(p.isSlope || p.type === 'ramp' || hasVaryingSurfacePoints(p));
      if (isSlope) {
        let pts = null;
        if (Array.isArray(p.surfacePoints) && p.surfacePoints.length >= 2) pts = p.surfacePoints.map(pt => ({ x: pt.x, y: pt.y }));
        else if (typeof p.startY === 'number' && typeof p.endY === 'number' && pw > 0) pts = [{ x: px, y: p.startY }, { x: px + pw, y: p.endY }];
        if (pts && pts.length >= 2) {
          if (pts[0].x > pts[pts.length - 1].x) pts.reverse();
          walkableSpans.push({ id: p.id || '', isFlat: false, oneWay, points: pts, minX: pts[0].x, maxX: pts[pts.length - 1].x, y: pts[0].y, nodeType: oneWay ? NAV_NODE_TYPE.ONE_WAY : NAV_NODE_TYPE.SLOPE });
          if (!oneWay) {
            const thick = Math.min(typeof p.thickness === 'number' ? p.thickness : 32, 34);
            const poly = new Array(pts.length * 2);
            for (let k = 0; k < pts.length; k++) poly[k] = { x: pts[k].x, y: pts[k].y };
            for (let k = pts.length - 1; k >= 0; k--) poly[pts.length + (pts.length - 1 - k)] = { x: pts[k].x, y: pts[k].y + thick };
            polygons.push({ id: (p.id || '') + '_slope_hull', polygon: poly, bounds: computePolygonBounds(poly), windingSign: getPolygonSignedArea2(poly) <= 0 ? 1 : -1, isExtrudedSlope: true });
          }
        }
        continue;
      }
      if (!oneWay) pushSolidRect(p.id, px, py, pw, ph, p.isWall);
      if (!p.isWall && p.isPlatform !== false && pw > 0) {
        walkableSpans.push({ id: p.id || '', isFlat: true, oneWay, points: null, minX: px, maxX: px + pw, y: py, nodeType: oneWay ? NAV_NODE_TYPE.ONE_WAY : NAV_NODE_TYPE.SURFACE });
      }
    }
  }
  for (let pi = 0; pi < polygons.length; pi++) {
    const pObj = polygons[pi];
    if (pObj.isExtrudedSlope) continue;
    const poly = pObj.polygon, n = poly.length, sign = pObj.windingSign;
    let cur = null;
    for (let i = 0; i < n; i++) {
      const a = poly[i], b = poly[(i + 1) % n];
      const ny = getEdgeOutwardNy(poly, i, sign);
      if (ny < WALKABLE_NY_THRESHOLD && Math.abs(b.x - a.x) > 1e-4) {
        if (!cur) cur = [{ x: a.x, y: a.y }, { x: b.x, y: b.y }];
        else if (Math.hypot(a.x - cur[cur.length - 1].x, a.y - cur[cur.length - 1].y) < 3) cur.push({ x: b.x, y: b.y });
        else { flushWalkablePolyChain(cur, pObj.id, walkableSpans); cur = [{ x: a.x, y: a.y }, { x: b.x, y: b.y }]; }
      } else if (cur) { flushWalkablePolyChain(cur, pObj.id, walkableSpans); cur = null; }
    }
    if (cur) flushWalkablePolyChain(cur, pObj.id, walkableSpans);
  }
  let minYBound = worldMinY;
  for (let i = 0; i < walkableSpans.length; i++) {
    const s = walkableSpans[i];
    const sy = s.isFlat ? s.y : Math.min(s.points[0].y, s.points[s.points.length - 1].y);
    if (sy - botHeight - 160 < minYBound) minYBound = sy - botHeight - 160;
  }
  return {
    arenaId: snapshot.arenaId || 'unknown',
    worldMinX, worldMaxX, worldWidth, worldMinY, worldHeight, minYBound, lethalY,
    botWidth, botHeight, halfW: botWidth * 0.5,
    solidRects, polygons, hazardBoxes, walkableSpans
  };
}

// 3. Node generation (surfaces + automatic air portals)
function isNearExistingNode(nodes, x, y, minDistSq) {
  for (let i = 0; i < nodes.length; i++) {
    const dx = nodes[i].x - x, dy = nodes[i].y - y;
    if (dx * dx + dy * dy < minDistSq) return true;
  }
  return false;
}
function getSlopeAbsAtSpanX(span, x) {
  if (span.isFlat || !span.points || span.points.length < 2) return 0;
  const pts = span.points;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const minEx = a.x < b.x ? a.x : b.x, maxEx = a.x > b.x ? a.x : b.x;
    if (x >= minEx - 1e-3 && x <= maxEx + 1e-3) {
      const dx = Math.abs(b.x - a.x);
      return dx > 1e-4 ? Math.abs(b.y - a.y) / dx : 0;
    }
  }
  return 0;
}
function tryAddSurfaceNode(nodes, cx, feetY, type, slopeAbs, geom, minDistSq) {
  if (isNearExistingNode(nodes, cx, feetY, minDistSq)) return false;
  if (isBodyBoxBlocked(cx, feetY, geom.halfW, geom.botHeight + HEADROOM_PAD, geom, slopeAbs)) return false;
  nodes.push({ x: cx, y: feetY, type });
  return true;
}
function generateSurfaceNodes(geom, sampleStep, minNodeDist) {
  const nodes = [];
  const minDistSq = minNodeDist * minNodeDist;
  const clampL = geom.worldMinX + geom.halfW + WORLD_MARGIN_PAD + 2;
  const clampR = geom.worldMaxX - geom.halfW - WORLD_MARGIN_PAD - 2;
  for (let si = 0; si < geom.walkableSpans.length; si++) {
    const span = geom.walkableSpans[si];
    const lo = Math.max(span.minX, clampL), hi = Math.min(span.maxX, clampR);
    const usableW = hi - lo;
    if (usableW < 0) continue;
    if (usableW < 28) {
      const mx = (lo + hi) * 0.5, sy = sampleSpanY(span, mx);
      if (sy !== null) tryAddSurfaceNode(nodes, mx, sy, span.nodeType, getSlopeAbsAtSpanX(span, mx), geom, minDistSq);
      continue;
    }
    const inset = Math.min(24, usableW * 0.25);
    const startX = lo + inset, endX = hi - inset, effW = Math.max(0, endX - startX);
    const count = effW < 50 ? 1 : (Math.ceil(effW / sampleStep) + 1);
    for (let k = 0; k < count; k++) {
      const x = startX + effW * (count === 1 ? 0.5 : k / (count - 1));
      const sy = sampleSpanY(span, x);
      if (sy === null) continue;
      const added = tryAddSurfaceNode(nodes, x, sy, span.nodeType, getSlopeAbsAtSpanX(span, x), geom, minDistSq);
      if (!added && count >= 2 && usableW > 140 && (k === 0 || k === count - 1)) {
        const fx = k === 0 ? startX + 38 : endX - 38;
        const fsy = sampleSpanY(span, fx);
        if (fsy !== null) tryAddSurfaceNode(nodes, fx, fsy, span.nodeType, getSlopeAbsAtSpanX(span, fx), geom, minDistSq);
      }
    }
  }
  return nodes;
}
function tryAddAirPortal(nodes, portalStartIdx, cx, feetY, geom, portalDedupSq, surfaceDedupSq, maxAirPortals) {
  if (nodes.length - portalStartIdx >= maxAirPortals) return false;
  if (cx < geom.worldMinX + geom.halfW + WORLD_MARGIN_PAD || cx > geom.worldMaxX - geom.halfW - WORLD_MARGIN_PAD) return false;
  if (feetY >= geom.lethalY - 40 || feetY - geom.botHeight - HEADROOM_PAD < geom.minYBound) return false;
  for (let i = 0; i < portalStartIdx; i++) {
    const dx = nodes[i].x - cx, dy = nodes[i].y - feetY;
    if (dx * dx + dy * dy < surfaceDedupSq) return false;
  }
  for (let i = portalStartIdx; i < nodes.length; i++) {
    const dx = nodes[i].x - cx, dy = nodes[i].y - feetY;
    if (dx * dx + dy * dy < portalDedupSq) return false;
  }
  if (isBodyBoxBlocked(cx, feetY, geom.halfW, geom.botHeight + HEADROOM_PAD, geom, 0)) return false;
  nodes.push({ x: cx, y: feetY, type: NAV_NODE_TYPE.AIR_PORTAL });
  return true;
}
function generateAirPortals(nodes, geom, portalDedupDist, maxAirPortals) {
  const portalStartIdx = nodes.length, portalDedupSq = portalDedupDist * portalDedupDist, surfaceDedupSq = 3600;
  const rects = geom.solidRects, halfW = geom.halfW, sideOff = Math.max(halfW + 38, 54);
  const shaftCands = [], breachCands = [], lipCands = [];
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i], isBoundary = (r.minX <= geom.worldMinX + 2 || r.maxX >= geom.worldMaxX - 2);
    if (!isBoundary && r.h >= 140 && r.w <= 180 && r.minY >= geom.minYBound + geom.botHeight + 24) {
      const py = r.minY - 24, lDist = r.minX - geom.worldMinX, rDist = geom.worldMaxX - r.maxX;
      shaftCands.push({ x: r.minX - sideOff, y: py }, { x: r.maxX + sideOff, y: py });
      if (lDist >= geom.botWidth + 30 && lDist <= 260) shaftCands.push({ x: geom.worldMinX + lDist * 0.5, y: py });
      if (rDist >= geom.botWidth + 30 && rDist <= 260) shaftCands.push({ x: geom.worldMaxX - rDist * 0.5, y: py });
    }
    if (r.w >= 140 && r.h >= 12 && r.h <= 100 && r.minY < geom.lethalY - 140) {
      const lc = { x: r.minX - (halfW + 28), fallbackX: r.minX - (halfW + 18), y: r.minY };
      const rc = { x: r.maxX + (halfW + 28), fallbackX: r.maxX + (halfW + 18), y: r.minY };
      (r.minX <= 260 ? shaftCands : lipCands).push(lc);
      ((geom.worldMaxX - r.maxX) <= 260 ? shaftCands : lipCands).push(rc);
    }
  }
  for (let i = 0; i < rects.length; i++) {
    const r1 = rects[i];
    for (let j = i + 1; j < rects.length; j++) {
      const r2 = rects[j];
      if (r1.h <= 90 && r2.h <= 90 && Math.abs(r1.minY - r2.minY) <= 24) {
        const left = r1.minX <= r2.minX ? r1 : r2, right = left === r1 ? r2 : r1, gap = right.minX - left.maxX;
        if (gap >= geom.botWidth + 32 && gap <= 260) breachCands.push({ x: left.maxX + gap * 0.5, y: Math.min(left.minY, right.minY) + 12 });
      }
      if (r1.w <= 64 && r2.w <= 64 && Math.abs(r1.minX - r2.minX) <= 24) {
        const top = r1.minY <= r2.minY ? r1 : r2, bot = top === r1 ? r2 : r1, gap = bot.minY - top.maxY;
        if (gap >= geom.botHeight + 24 && gap <= 300) breachCands.push({ x: (top.minX + top.maxX) * 0.5, y: bot.minY - 12 });
      }
    }
  }
  for (let i = 0; i < shaftCands.length; i++) tryAddAirPortal(nodes, portalStartIdx, shaftCands[i].x, shaftCands[i].y, geom, portalDedupSq, surfaceDedupSq, maxAirPortals);
  for (let i = 0; i < lipCands.length; i++) {
    const c = lipCands[i];
    if (!tryAddAirPortal(nodes, portalStartIdx, c.x, c.y, geom, portalDedupSq, surfaceDedupSq, maxAirPortals)) tryAddAirPortal(nodes, portalStartIdx, c.fallbackX, c.y, geom, portalDedupSq, surfaceDedupSq, maxAirPortals);
  }
  for (let i = 0; i < breachCands.length; i++) tryAddAirPortal(nodes, portalStartIdx, breachCands[i].x, breachCands[i].y, geom, portalDedupSq, surfaceDedupSq, maxAirPortals);
}

// 4. Edge verification and generation
function hasContinuousSurfaceSupport(x1, y1, x2, y2, spans) {
  for (let s = 1; s <= 3; s++) {
    const t = s * 0.25, sx = x1 + (x2 - x1) * t, sy = y1 + (y2 - y1) * t;
    let ok = false;
    for (let i = 0; i < spans.length; i++) {
      const spanY = sampleSpanY(spans[i], sx);
      if (spanY !== null && Math.abs(spanY - sy) <= 28) { ok = true; break; }
    }
    if (!ok) return false;
  }
  return true;
}
function isJumpArcClear(x1, y1, x2, y2, geom, sm = 0) {
  const peakLift = Math.max(46, Math.min(130, 56 + Math.max(0, y1 - y2) * 0.45));
  const topY = Math.min(y1, y2) - peakLift;
  let px = x1, py = y1;
  for (let s = 1; s <= 5; s++) {
    const t = s / 5, nx = x1 + (x2 - x1) * t, linY = y1 + (y2 - y1) * t;
    const ny = linY - 4 * t * (1 - t) * (linY - topY);
    if (!isCorridorClear(px, py, nx, ny, geom, FOOT_LIFT, (s === 1 ? (sm & 1) : 0) | (s === 5 ? (sm & 2) : 0))) return false;
    px = nx; py = ny;
  }
  return true;
}
function isWalkCorridorClear(x1, y1, x2, y2, geom, sm = 0) {
  if (!isCorridorClear(x1, y1, x2, y2, geom, FOOT_LIFT, sm)) return false;
  const hw = geom.halfW, bH = geom.botHeight, dist = Math.hypot(x2 - x1, y2 - y1), steps = dist > 60 ? 5 : 3;
  const rects = geom.solidRects, polys = geom.polygons, spans = geom.walkableSpans;
  for (let s = 1; s < steps; s++) {
    const t = s / steps, cx = x1 + (x2 - x1) * t, fy = y1 + (y2 - y1) * t;
    const lx = cx - hw, rx = cx + hw, ty = fy - bH - 2, by = fy - 16;
    for (let i = 0; i < rects.length; i++) if (aabbOverlapsRect(lx, ty, rx, by, rects[i])) return false;
    for (let i = 0; i < polys.length; i++) if (aabbOverlapsPolygon(lx, ty, rx, by, polys[i].polygon, polys[i].bounds)) return false;
  }
  if (sm !== 0) {
    for (let s = 0; s <= 4; s++) {
      const t = 0.15 + s * 0.175, cx = x1 + (x2 - x1) * t, fy = y1 + (y2 - y1) * t;
      const lx = cx - hw + 1, rx = cx + hw - 1, ty = fy - bH, by = fy - 12;
      for (let i = 0; i < polys.length; i++) {
        if (!aabbOverlapsPolygon(lx, ty, rx, by, polys[i].polygon, polys[i].bounds)) continue;
        let ok = false;
        for (let k = 0; k < spans.length; k++) { const sy = sampleSpanY(spans[k], cx); if (sy !== null && Math.abs(sy - fy) <= 10) { ok = true; break; } }
        if (!ok) return false;
      }
    }
  }
  return true;
}
function isFlyDownThroughSolid(x1, y1, x2, y2, geom) {
  if (y2 <= y1 + 24) return false;
  const hw = geom.halfW, rects = geom.solidRects;
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    if (Math.abs(y1 - r.minY) <= 12 && x1 >= r.minX - 72 && x1 <= r.maxX + 72 && x2 > r.minX - hw && x2 < r.maxX + hw && y2 > r.maxY - 2) return true;
  }
  return false;
}
function isDropExitClear(x1, y1, x2, y2, geom) {
  const hw = geom.halfW, bH = geom.botHeight, rs = geom.solidRects, ps = geom.polygons, dir = x2 >= x1 ? 1 : -1;
  for (let i = 0; i < rs.length; i++) {
    const r = rs[i];
    if (r.w < 40 || r.h > 180 || Math.abs(y1 - r.minY) > 12 || x1 < r.minX - hw - 10 || x1 > r.maxX + hw + 10) continue;
    const eX = dir < 0 ? r.minX - hw - 4 : r.maxX + hw + 4;
    if (eX < geom.worldMinX + hw + 6 || eX > geom.worldMaxX - hw - 6) return false;
    const loX = (x1 < eX ? x1 : eX) - hw + 1, hiX = (x1 > eX ? x1 : eX) + hw - 1;
    const hT = r.minY - bH + 4, hB = r.minY - 6, dB = y2 < r.maxY + 24 ? y2 : r.maxY + 24;
    for (let j = 0; j < rs.length; j++) {
      if (j === i) continue; const o = rs[j];
      if ((loX < o.maxX && hiX > o.minX && hT < o.maxY && hB > o.minY) || (eX - hw + 1 < o.maxX && eX + hw - 1 > o.minX && hT < o.maxY && dB > o.minY)) return false;
    }
    for (let j = 0; j < ps.length; j++) {
      const p = ps[j];
      if (aabbOverlapsPolygon(loX, hT, hiX, hB, p.polygon, p.bounds) || aabbOverlapsPolygon(eX - hw + 1, hT, eX + hw - 1, dB, p.polygon, p.bounds)) return false;
    }
  }
  return true;
}
function isDropCorridorClear(x1, y1, x2, y2, geom, sm = 0) {
  return isCorridorClear(x1, y1, x2, y2, geom, FOOT_LIFT, sm) && isDropExitClear(x1, y1, x2, y2, geom);
}
function computeConnectedComponents(n, adj) {
  const comp = new Int32Array(n); comp.fill(-1);
  const undir = Array.from({ length: n }, () => []);
  for (let u = 0; u < n; u++) for (let k = 0; k < adj[u].length; k++) { const v = adj[u][k].to; undir[u].push(v); undir[v].push(u); }
  const queue = new Int32Array(n);
  let compCount = 0, mainId = 0, mainSize = 0;
  for (let start = 0; start < n; start++) {
    if (comp[start] !== -1) continue;
    let head = 0, tail = 0; queue[tail++] = start; comp[start] = compCount;
    while (head < tail) {
      const nbrs = undir[queue[head++]];
      for (let k = 0; k < nbrs.length; k++) { const v = nbrs[k]; if (comp[v] === -1) { comp[v] = compCount; queue[tail++] = v; } }
    }
    if (tail > mainSize) { mainSize = tail; mainId = compCount; }
    compCount++;
  }
  return { comp, compCount, mainId, mainSize };
}
function generateEdges(nodes, geom, sampleStep, cfg) {
  const n = nodes.length;
  const adj = Array.from({ length: n }, () => []);
  const maxWalkDx = sampleStep * 1.45;
  const octDist = new Float64Array(8), octTo = new Int32Array(8), octCost = new Float64Array(8);
  const portalTo = new Int32Array(4), portalDist = new Float64Array(4), portalCost = new Float64Array(4);
  const dropList = [], jumpList = [];
  const pushEdge = (u, v, type, cost) => {
    const list = adj[u];
    for (let k = 0; k < list.length; k++) {
      if (list[k].to === v) { if (cost < list[k].cost) { list[k].type = type; list[k].cost = cost; } return; }
    }
    list.push({ to: v, type, cost });
  };
  for (let i = 0; i < n; i++) {
    const a = nodes[i], aPortal = a.type === NAV_NODE_TYPE.AIR_PORTAL;
    octDist.fill(Infinity); octTo.fill(-1);
    portalDist.fill(Infinity); portalTo.fill(-1);
    dropList.length = 0; jumpList.length = 0;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const b = nodes[j], bPortal = b.type === NAV_NODE_TYPE.AIR_PORTAL;
      const dx = b.x - a.x, dy = b.y - a.y, absDx = Math.abs(dx), dist = Math.hypot(dx, dy);
      const sm = (a.type === NAV_NODE_TYPE.SLOPE ? 1 : 0) | (b.type === NAV_NODE_TYPE.SLOPE ? 2 : 0);
      if (!bPortal && (!aPortal || dy >= 24)) {
        if (!aPortal && absDx <= maxWalkDx && Math.abs(dy) <= Math.max(24, absDx * 1.15) &&
            isWalkCorridorClear(a.x, a.y, b.x, b.y, geom, sm) &&
            hasContinuousSurfaceSupport(a.x, a.y, b.x, b.y, geom.walkableSpans)) {
          pushEdge(i, j, NAV_EDGE_TYPE.WALK, dist);
          continue;
        }
        if (dy >= 24 && dy <= 950 && absDx <= Math.min(480, 140 + dy * 0.65)) {
          dropList.push({ to: j, dist, cost: dist * 1.12 + 18, sm });
        }
        if (!aPortal && dy >= -160 && dy <= 120 && absDx <= (dy < -40 ? 280 : 340) && dist >= 40) {
          jumpList.push({ to: j, dist, cost: dist * 1.35 + 35 + Math.max(0, -dy) * 0.45, sm });
        }
      }
      if (dist <= cfg.maxFlyDist && absDx <= cfg.maxFlyHoriz && dy >= -cfg.maxFlyUp && dy <= cfg.maxFlyDown && !isFlyDownThroughSolid(a.x, a.y, b.x, b.y, geom)) {
        const flyCost = dist * 1.95 + 115 + Math.max(0, -dy) * 0.55;
        if (bPortal) {
          if (dist < portalDist[3]) {
            let slot = 3;
            while (slot > 0 && dist < portalDist[slot - 1]) {
              portalDist[slot] = portalDist[slot - 1];
              portalTo[slot] = portalTo[slot - 1];
              portalCost[slot] = portalCost[slot - 1];
              slot--;
            }
            portalDist[slot] = dist; portalTo[slot] = j; portalCost[slot] = flyCost;
          }
        } else {
          let ang = Math.atan2(dy, dx);
          if (ang < 0) ang += Math.PI * 2;
          const oct = clamp(Math.floor((ang / (Math.PI * 2)) * 8), 0, 7);
          if (dist < octDist[oct] && isCorridorClear(a.x, a.y, b.x, b.y, geom, FOOT_LIFT, sm)) {
            octDist[oct] = dist; octTo[oct] = j; octCost[oct] = flyCost;
          }
        }
      }
    }
    dropList.sort((u, v) => u.dist - v.dist);
    for (let k = 0, added = 0; k < dropList.length && added < 6; k++) {
      const b = nodes[dropList[k].to];
      if (isDropCorridorClear(a.x, a.y, b.x, b.y, geom, dropList[k].sm)) { pushEdge(i, dropList[k].to, NAV_EDGE_TYPE.DROP, dropList[k].cost); added++; }
    }
    jumpList.sort((u, v) => u.dist - v.dist);
    for (let k = 0, added = 0; k < jumpList.length && added < 6; k++) {
      const b = nodes[jumpList[k].to];
      if (isJumpArcClear(a.x, a.y, b.x, b.y, geom, jumpList[k].sm)) { pushEdge(i, jumpList[k].to, NAV_EDGE_TYPE.JUMP, jumpList[k].cost); added++; }
    }
    for (let oct = 0; oct < 8; oct++) {
      if (octTo[oct] !== -1) pushEdge(i, octTo[oct], NAV_EDGE_TYPE.FLY, octCost[oct]);
    }
    for (let p = 0; p < 4 && portalTo[p] !== -1; p++) {
      const b = nodes[portalTo[p]];
      if (isCorridorClear(a.x, a.y, b.x, b.y, geom, FOOT_LIFT, (a.type === NAV_NODE_TYPE.SLOPE ? 1 : 0))) pushEdge(i, portalTo[p], NAV_EDGE_TYPE.FLY, portalCost[p]);
    }
  }
  const bridgeNodeTo = (srcIdx, tgtIdx, mode, px, py) => {
    const a = nodes[srcIdx], b = nodes[tgtIdx];
    if (mode === 0) {
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      pushEdge(srcIdx, tgtIdx, NAV_EDGE_TYPE.FLY, d * 1.95 + 115 + Math.max(0, a.y - b.y) * 0.55);
      pushEdge(tgtIdx, srcIdx, NAV_EDGE_TYPE.FLY, d * 1.95 + 115 + Math.max(0, b.y - a.y) * 0.55);
      return;
    }
    const pIdx = nodes.length;
    nodes.push({ x: px, y: py, type: NAV_NODE_TYPE.AIR_PORTAL });
    adj.push([]);
    const d1 = Math.hypot(px - a.x, py - a.y), d2 = Math.hypot(b.x - px, b.y - py);
    pushEdge(srcIdx, pIdx, NAV_EDGE_TYPE.FLY, d1 * 1.95 + 115 + Math.max(0, a.y - py) * 0.55);
    pushEdge(pIdx, srcIdx, NAV_EDGE_TYPE.FLY, d1 * 1.95 + 115 + Math.max(0, py - a.y) * 0.55);
    pushEdge(pIdx, tgtIdx, NAV_EDGE_TYPE.FLY, d2 * 1.95 + 115 + Math.max(0, py - b.y) * 0.55);
    pushEdge(tgtIdx, pIdx, NAV_EDGE_TYPE.FLY, d2 * 1.95 + 115 + Math.max(0, b.y - py) * 0.55);
  };
  let cc = computeConnectedComponents(adj.length, adj);
  const findBestBridge = (i, poolMask, allowDogleg) => {
    const a = nodes[i], bDist = allowDogleg ? Math.max(cfg.maxFlyDist, 1550) : Math.max(cfg.maxFlyDist, 1400), bUp = Math.max(cfg.maxFlyUp, 1100);
    let bestJ = -1, bestD = Infinity, mode = 0, px = 0, py = 0;
    const tryWp = (j, d, sm, wx, wy, lift) => {
      if (isBodyBoxBlocked(wx, wy, geom.halfW, geom.botHeight, geom, 0) || !isCorridorClear(a.x, a.y, wx, wy, geom, lift, sm & 1) || !isCorridorClear(wx, wy, nodes[j].x, nodes[j].y, geom, lift, sm & 2)) return false;
      bestD = d; bestJ = j; mode = 1; px = wx; py = wy; return true;
    };
    for (let j = 0; j < n; j++) {
      if (!poolMask[j] || j === i) continue;
      const b = nodes[j], dy = b.y - a.y, d = Math.hypot(b.x - a.x, dy);
      if (d > bDist || d >= bestD) continue;
      const sm = (a.type === NAV_NODE_TYPE.SLOPE ? 1 : 0) | (b.type === NAV_NODE_TYPE.SLOPE ? 2 : 0);
      if (dy >= -bUp && !isFlyDownThroughSolid(a.x, a.y, b.x, b.y, geom) && !isFlyDownThroughSolid(b.x, b.y, a.x, a.y, geom) && isCorridorClear(a.x, a.y, b.x, b.y, geom, FOOT_LIFT, sm)) {
        bestD = d; bestJ = j; mode = 0;
      } else if (allowDogleg && d <= 220 && isCorridorClear(a.x, a.y, b.x, b.y, geom, 14, sm)) {
        bestD = d; bestJ = j; mode = 0;
      } else if (allowDogleg && d <= 1500) {
        let found = false;
        if (d <= 900) {
          for (let up = 32; up <= 96 && !found; up += 64) {
            const topY = Math.min(a.y, b.y) - up;
            if (isCorridorClear(a.x, a.y, a.x, topY, geom, FOOT_LIFT, sm & 1) && isCorridorClear(a.x, topY, b.x, b.y, geom, FOOT_LIFT, sm & 2)) { bestD = d; bestJ = j; mode = 1; px = a.x; py = topY; found = true; }
            else if (isCorridorClear(a.x, a.y, b.x, topY, geom, FOOT_LIFT, sm & 1) && isCorridorClear(b.x, topY, b.x, b.y, geom, FOOT_LIFT, sm & 2)) { bestD = d; bestJ = j; mode = 1; px = b.x; py = topY; found = true; }
          }
        }
        const dirX = b.x >= a.x ? 1 : -1;
        if (!found) for (const sx of [140, -140, 360, -360]) if (tryWp(j, d, sm, a.x + dirX * sx, a.y - 40, 14)) { found = true; break; }
        if (!found) {
          const midX = (a.x + b.x) * 0.5, midY = (a.y + b.y) * 0.5;
          for (const oy of [-36, -180, 180, -320, 320]) if (tryWp(j, d, sm, midX, midY + oy, 14)) break;
        }
      }
    }
    return bestJ !== -1 ? { j: bestJ, mode, px, py } : null;
  };
  if (cc.compCount > 1) {
    const inMain = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (cc.comp[i] === cc.mainId) inMain[i] = 1;
    for (let i = 0; i < n; i++) if (!inMain[i]) { const br = findBestBridge(i, inMain, false); if (br) bridgeNodeTo(i, br.j, br.mode, br.px, br.py); }
    cc = computeConnectedComponents(adj.length, adj);
    for (let pass = 0; pass < 8 && cc.compCount > 1; pass++) {
      inMain.fill(0); for (let i = 0; i < n; i++) if (cc.comp[i] === cc.mainId) inMain[i] = 1;
      const bridged = new Set(); let added = 0;
      for (let i = 0; i < n; i++) {
        const ci = cc.comp[i]; if (ci === cc.mainId || bridged.has(ci)) continue;
        const br = findBestBridge(i, inMain, true);
        if (br) { bridgeNodeTo(i, br.j, br.mode, br.px, br.py); bridged.add(ci); added++; continue; }
        if (pass < 4) continue;
        const a = nodes[i], smA = a.type === NAV_NODE_TYPE.SLOPE ? 1 : 0, wy1 = a.y - 14;
        for (const sx of [140, -140, -420, 420, -560, 560]) {
          const wx = clamp(a.x + sx, geom.worldMinX + 48, geom.worldMaxX - 48);
          if (isBodyBoxBlocked(wx, wy1, geom.halfW, geom.botHeight, geom, 0) || !isCorridorClear(a.x, a.y, wx, wy1, geom, 14, smA)) continue;
          const j = nodes.findIndex((b, idx) => idx < n && inMain[idx] && idx !== i && Math.hypot(b.x - a.x, b.y - a.y) <= 1550 && !isBodyBoxBlocked(wx, b.y - 36, geom.halfW, geom.botHeight, geom, 0) && isCorridorClear(wx, wy1, wx, b.y - 36, geom, 14, 0) && isCorridorClear(wx, b.y - 36, b.x, b.y, geom, 14, b.type === NAV_NODE_TYPE.SLOPE ? 2 : 0));
          if (j < 0) continue;
          const p1 = nodes.length, p2 = p1 + 1;
          nodes.push({ x: wx, y: wy1, type: NAV_NODE_TYPE.AIR_PORTAL }, { x: wx, y: nodes[j].y - 36, type: NAV_NODE_TYPE.AIR_PORTAL }); adj.push([], []);
          bridgeNodeTo(i, p1, 0, 0, 0); bridgeNodeTo(p1, p2, 0, 0, 0); bridgeNodeTo(p2, j, 0, 0, 0); bridged.add(ci); added++; break;
        }
      }
      if (!added) break; cc = computeConnectedComponents(adj.length, adj);
    }
  }
  // Ensure directed bidirectional symmetry on clear FLY edges before strong-connectivity check
  for (let u = 0; u < adj.length; u++) {
    const list = adj[u];
    for (let k = 0; k < list.length; k++) {
      const e = list[k];
      if (e.type !== NAV_EDGE_TYPE.FLY) continue;
      const a = nodes[u], b = nodes[e.to], d = Math.hypot(b.x - a.x, b.y - a.y);
      if (isFlyDownThroughSolid(b.x, b.y, a.x, a.y, geom)) continue;
      pushEdge(e.to, u, NAV_EDGE_TYPE.FLY, d * 1.95 + 115 + Math.max(0, b.y - a.y) * 0.55);
    }
  }
  // Repair any directed one-way DROP islands via reverse FLY or dogleg portal
  if (n > 1) {
    let seed = 0;
    for (let i = 1; i < n; i++) if (cc.comp[i] === cc.mainId && adj[i].length > adj[seed].length) seed = i;
    const bfsDir = (rev) => {
      const len = adj.length, seen = new Uint8Array(len), q = new Int32Array(len);
      let h = 0, t = 0;
      seen[seed] = 1; q[t++] = seed;
      if (!rev) {
        while (h < t) {
          const list = adj[q[h++]];
          for (let k = 0; k < list.length; k++) { const v = list[k].to; if (!seen[v]) { seen[v] = 1; q[t++] = v; } }
        }
      } else {
        const radj = Array.from({ length: len }, () => []);
        for (let u = 0; u < len; u++) for (let k = 0; k < adj[u].length; k++) radj[adj[u][k].to].push(u);
        while (h < t) {
          const list = radj[q[h++]];
          for (let k = 0; k < list.length; k++) { const v = list[k]; if (!seen[v]) { seen[v] = 1; q[t++] = v; } }
        }
      }
      return seen;
    };
    const fwd = bfsDir(false), bwd = bfsDir(true);
    const strong = new Uint8Array(n);
    let needRepair = 0;
    for (let i = 0; i < n; i++) {
      if (fwd[i] && bwd[i]) strong[i] = 1;
      else if (cc.comp[i] === cc.mainId) needRepair++;
    }
    if (needRepair > 0) {
      let repairAdded = 0;
      for (let i = 0; i < n; i++) {
        if (strong[i] || cc.comp[i] !== cc.mainId) continue;
        const br = findBestBridge(i, strong, repairAdded < 12);
        if (br) { if (br.mode === 1) repairAdded++; bridgeNodeTo(i, br.j, br.mode, br.px, br.py); strong[i] = 1; }
      }
      cc = computeConnectedComponents(adj.length, adj);
    }
  }
  return { adj, cc };
}
// 5. Graph builder (packed CSR TypedArrays + preallocated search buffers)
export function buildArenaNavGraph(geometrySnapshot) {
  const tStart = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  const snap = geometrySnapshot || {}, cfgIn = snap.config || {}, geom = normalizeGeometry(snap), dense = geom.walkableSpans.length > 50;
  const sampleStep = typeof cfgIn.sampleStep === 'number' ? cfgIn.sampleStep : (dense ? clamp(Math.round(geom.worldWidth / 16), 140, 250) : clamp(Math.round(geom.worldWidth / 21), 120, 190));
  const minNodeDist = typeof cfgIn.minNodeDist === 'number' ? cfgIn.minNodeDist : (dense ? clamp(Math.round(geom.worldWidth / 38), 72, 106) : clamp(Math.round(geom.worldWidth / 52), 66, 78));
  const portalDedupDist = typeof cfgIn.portalDedupDist === 'number' ? cfgIn.portalDedupDist : (dense ? 112 : 92), maxAirPortals = typeof cfgIn.maxAirPortals === 'number' ? cfgIn.maxAirPortals : (dense ? 46 : 44);
  const edgeCfg = { maxFlyUp: typeof cfgIn.maxFlyUp === 'number' ? cfgIn.maxFlyUp : 1180, maxFlyDown: typeof cfgIn.maxFlyDown === 'number' ? cfgIn.maxFlyDown : 700, maxFlyHoriz: typeof cfgIn.maxFlyHoriz === 'number' ? cfgIn.maxFlyHoriz : 920, maxFlyDist: typeof cfgIn.maxFlyDist === 'number' ? cfgIn.maxFlyDist : 1280 };
  const nodes = generateSurfaceNodes(geom, sampleStep, minNodeDist);
  generateAirPortals(nodes, geom, portalDedupDist, maxAirPortals);
  const { adj, cc } = generateEdges(nodes, geom, sampleStep, edgeCfg), nodeCount = nodes.length;
  let totalEdges = 0; for (let i = 0; i < nodeCount; i++) totalEdges += adj[i].length;
  const nodeX = new Float32Array(nodeCount), nodeY = new Float32Array(nodeCount), nodeType = new Uint8Array(nodeCount), nodePenalty = new Float32Array(nodeCount);
  const nodeComponent = new Int32Array(nodeCount), edgeOffset = new Int32Array(nodeCount + 1), edgeTo = new Int32Array(totalEdges), edgeType = new Uint8Array(totalEdges), edgeCost = new Float32Array(totalEdges);
  let walkEdges = 0, dropEdges = 0, jumpEdges = 0, flyEdges = 0, cursor = 0;
  for (let i = 0; i < nodeCount; i++) {
    nodeX[i] = nodes[i].x; nodeY[i] = nodes[i].y; nodeType[i] = nodes[i].type; nodeComponent[i] = cc.comp[i]; edgeOffset[i] = cursor;
    const list = adj[i];
    for (let k = 0; k < list.length; k++) {
      const e = list[k]; edgeTo[cursor] = e.to; edgeType[cursor] = e.type; edgeCost[cursor] = e.cost;
      if (e.type === NAV_EDGE_TYPE.WALK) walkEdges++; else if (e.type === NAV_EDGE_TYPE.DROP) dropEdges++; else if (e.type === NAV_EDGE_TYPE.JUMP) jumpEdges++; else flyEdges++;
      cursor++;
    }
  }
  edgeOffset[nodeCount] = cursor;
  const buildTimeMs = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now()) - tStart;
  const mainComponentPct = nodeCount > 0 ? Math.round((cc.mainSize / nodeCount) * 1000) / 10 : 0;
  return {
    arenaId: geom.arenaId, worldMinX: geom.worldMinX, worldMaxX: geom.worldMaxX, worldWidth: geom.worldWidth,
    worldMinY: geom.worldMinY, worldHeight: geom.worldHeight, minYBound: geom.minYBound, lethalY: geom.lethalY,
    botWidth: geom.botWidth, botHeight: geom.botHeight, halfW: geom.halfW,
    nodeCount, edgeCount: totalEdges, nodeX, nodeY, nodeType, nodePenalty, nodeComponent, edgeOffset, edgeTo, edgeType, edgeCost,
    componentCount: cc.compCount, mainComponentId: cc.mainId, mainComponentSize: cc.mainSize, mainComponentPct,
    buildTimeMs, edgeCounts: { WALK: walkEdges, DROP: dropEdges, JUMP: jumpEdges, FLY: flyEdges }, _geom: geom,
    _search: {
      stamp: 0, gScore: new Float32Array(nodeCount), fScore: new Float32Array(nodeCount), cameFrom: new Int32Array(nodeCount), cameEdgeType: new Uint8Array(nodeCount),
      visitedStamp: new Int32Array(nodeCount), closedStamp: new Int32Array(nodeCount), heapStamp: new Int32Array(nodeCount), heapPos: new Int32Array(nodeCount),
      heapNodes: new Int32Array(nodeCount), heapF: new Float32Array(nodeCount), revBuf: new Int32Array(nodeCount), nearIds: new Int32Array(12), nearScores: new Float32Array(12),
      lastPathMeta: { found: false, nodeCount: 0, totalCost: 0, startNode: -1, goalNode: -1, firstEdgeType: -1, firstEdgeName: 'NONE', nextX: 0, nextY: 0, goalX: 0, goalY: 0, usedHazardFallback: false },
      lastEscapeMeta: { found: false, nodeIndex: -1, x: 0, y: 0, edgeType: -1, edgeName: 'NONE', dist: 0, hopCount: 0 },
      lastStats: { arenaId: geom.arenaId, nodeCount, edgeCount: totalEdges, walkEdges, dropEdges, jumpEdges, flyEdges, componentCount: cc.compCount, mainComponentSize: cc.mainSize, mainComponentPct, buildTimeMs }
    }
  };
}

// 6. Zero-allocation binary min-heap & stamp helpers
function nextSearchStamp(search) {
  if (++search.stamp >= MAX_STAMP) { search.visitedStamp.fill(0); search.closedStamp.fill(0); search.heapStamp.fill(0); search.stamp = 1; }
  return search.stamp;
}
function heapSiftUp(search, idx) {
  const heapNodes = search.heapNodes, heapF = search.heapF, heapPos = search.heapPos, node = heapNodes[idx], fVal = heapF[idx];
  while (idx > 0) {
    const parent = (idx - 1) >> 1, pf = heapF[parent];
    if (fVal >= pf) break;
    const pNode = heapNodes[parent];
    heapNodes[idx] = pNode; heapF[idx] = pf; heapPos[pNode] = idx; idx = parent;
  }
  heapNodes[idx] = node; heapF[idx] = fVal; heapPos[node] = idx;
}
function heapInsertOrUpdate(search, stamp, node, fVal, size) {
  if (search.heapStamp[node] === stamp) { const pos = search.heapPos[node]; if (fVal < search.heapF[pos]) { search.heapF[pos] = fVal; heapSiftUp(search, pos); } return size; }
  search.heapNodes[size] = node; search.heapF[size] = fVal; search.heapPos[node] = size; search.heapStamp[node] = stamp;
  heapSiftUp(search, size); return size + 1;
}
function heapPop(search, size) {
  const heapNodes = search.heapNodes, heapF = search.heapF, heapPos = search.heapPos, top = heapNodes[0];
  search.heapStamp[top] = -1;
  const nextSize = size - 1;
  if (nextSize > 0) {
    const lastNode = heapNodes[nextSize], lastF = heapF[nextSize], half = nextSize >> 1;
    let idx = 0;
    while (idx < half) {
      let child = (idx << 1) + 1; const right = child + 1;
      if (right < nextSize && heapF[right] < heapF[child]) child = right;
      if (lastF <= heapF[child]) break;
      const cNode = heapNodes[child]; heapNodes[idx] = cNode; heapF[idx] = heapF[child]; heapPos[cNode] = idx; idx = child;
    }
    heapNodes[idx] = lastNode; heapF[idx] = lastF; heapPos[lastNode] = idx;
  }
  return top;
}

// 7. Runtime zero-allocation API
export function resetDynamicPenalties(graph) {
  if (graph && graph.nodePenalty) graph.nodePenalty.fill(0);
}

export function addHazardPenaltyCircle(graph, x, y, radius, penalty = 600) {
  if (!graph || graph.nodeCount === 0 || radius <= 0) return;
  const rSq = radius * radius, nodeX = graph.nodeX, nodeY = graph.nodeY, nodePenalty = graph.nodePenalty, bodyH = graph.botHeight;
  for (let i = 0, n = graph.nodeCount; i < n; i++) {
    const feetY = nodeY[i], headY = feetY - bodyH;
    const cy = y < headY ? headY : (y > feetY ? feetY : y);
    const dx = nodeX[i] - x, dy = cy - y;
    if (dx * dx + dy * dy <= rSq) nodePenalty[i] += penalty;
  }
}

export function addHazardPenaltyBox(graph, minX, minY, maxX, maxY, penalty = 800) {
  if (!graph || graph.nodeCount === 0) return;
  const nodeX = graph.nodeX, nodeY = graph.nodeY, nodePenalty = graph.nodePenalty, halfW = graph.halfW, bodyH = graph.botHeight;
  for (let i = 0, n = graph.nodeCount; i < n; i++) {
    const nx = nodeX[i], feetY = nodeY[i];
    if (nx + halfW >= minX && nx - halfW <= maxX && feetY >= minY && feetY - bodyH <= maxY) nodePenalty[i] += penalty;
  }
}

export function findNearestNavNode(graph, x, y, options = null) {
  if (!graph || graph.nodeCount === 0) return -1;
  const avoidHazards = options ? !!options.avoidHazards : false;
  const strictSafe = options ? !!options.strictSafe : false;
  const maxDist = (options && typeof options.maxDist === 'number') ? options.maxDist : Infinity;
  const maxDistSq = maxDist < Infinity ? maxDist * maxDist : Infinity;
  const preferSurface = options ? !!options.preferSurface : false;
  const allowAirPortals = (options && options.allowAirPortals === false) ? false : true;
  const reqComp = (options && typeof options.componentId === 'number') ? options.componentId : -1;
  const nodeX = graph.nodeX, nodeY = graph.nodeY, nodeType = graph.nodeType;
  const nodePenalty = graph.nodePenalty, nodeComponent = graph.nodeComponent, geom = graph._geom;
  const nearIds = graph._search.nearIds, nearScores = graph._search.nearScores, K = nearIds.length;
  let count = 0;
  for (let i = 0, n = graph.nodeCount; i < n; i++) {
    const isP = nodeType[i] === NAV_NODE_TYPE.AIR_PORTAL, pen = nodePenalty[i];
    if ((!allowAirPortals && isP) || (reqComp >= 0 && nodeComponent[i] !== reqComp) || (strictSafe && pen > 0)) continue;
    const dx = nodeX[i] - x, dy = nodeY[i] - y, dSq = dx * dx + dy * dy;
    if (dSq > maxDistSq) continue;
    const score = Math.sqrt(dSq) + (preferSurface && isP ? 90 : 0) + (avoidHazards && pen > 0 ? pen * 0.6 : 0);
    if (count < K || score < nearScores[K - 1]) {
      let pos = count < K ? count++ : K - 1;
      while (pos > 0 && score < nearScores[pos - 1]) { nearIds[pos] = nearIds[pos - 1]; nearScores[pos] = nearScores[pos - 1]; pos--; }
      nearIds[pos] = i; nearScores[pos] = score;
    }
  }
  if (count === 0) return -1;
  if (geom) {
    for (let k = 0; k < count; k++) if (isCorridorClear(x, y, nodeX[nearIds[k]], nodeY[nearIds[k]], geom)) return nearIds[k];
    let bestClearId = -1, bestClearScore = Infinity, bestSameSide = -1;
    for (let i = 0, n = graph.nodeCount; i < n; i++) {
      const isP = nodeType[i] === NAV_NODE_TYPE.AIR_PORTAL, pen = nodePenalty[i];
      if ((!allowAirPortals && isP) || (reqComp >= 0 && nodeComponent[i] !== reqComp) || (strictSafe && pen > 0)) continue;
      const dx = nodeX[i] - x, dy = nodeY[i] - y, dSq = dx * dx + dy * dy;
      if (dSq > maxDistSq) continue;
      const score = Math.sqrt(dSq) + (preferSurface && isP ? 90 : 0) + (avoidHazards && pen > 0 ? pen * 0.6 : 0);
      if (score < bestClearScore && isCorridorClear(x, y, nodeX[i], nodeY[i], geom)) { bestClearScore = score; bestClearId = i; }
    }
    if (bestClearId >= 0) return bestClearId;
    for (let k = 0; k < count; k++) if (!isFlyDownThroughSolid(x, y, nodeX[nearIds[k]], nodeY[nearIds[k]], geom)) { bestSameSide = nearIds[k]; break; }
    if (bestSameSide >= 0) return bestSameSide;
  }
  return nearIds[0];
}

const _findNearOpts = { avoidHazards: true };
export function findNavPath(graph, startX, startY, goalX, goalY, outNodeIndices, maxOutLen, options = null, penaltyArr = null, penaltyWeight = 0) {
  const search = graph ? graph._search : null;
  if (!graph || !search || graph.nodeCount === 0 || !outNodeIndices || maxOutLen <= 0) {
    if (search) {
      const m = search.lastPathMeta;
      m.found = false; m.nodeCount = 0; m.totalCost = 0; m.firstEdgeType = -1; m.firstEdgeName = 'NONE';
    }
    return 0;
  }
  const meta = (options && options.outMeta) ? options.outMeta : search.lastPathMeta;
  meta.found = false; meta.nodeCount = 0; meta.totalCost = 0;
  meta.startNode = -1; meta.goalNode = -1; meta.firstEdgeType = -1; meta.firstEdgeName = 'NONE';
  meta.nextX = goalX; meta.nextY = goalY; meta.goalX = goalX; meta.goalY = goalY; meta.usedHazardFallback = false;
  const avoidHazards = (options && typeof options.avoidHazards === 'boolean') ? options.avoidHazards : true;
  const allowFly = (options && typeof options.allowFly === 'boolean') ? options.allowFly : true;
  const flyCostScale = (options && typeof options.flyCostScale === 'number') ? options.flyCostScale : 1.0;
  const banCount = (options && options.banCount > 0 && options.banFrom && options.banTo && options.banUntil) ? options.banCount : 0;
  const banFrom = banCount > 0 ? options.banFrom : null, banTo = banCount > 0 ? options.banTo : null, banUntil = banCount > 0 ? options.banUntil : null, banTick = banCount > 0 ? (options.banTick | 0) : 0;
  const startNode = (options && typeof options.startNode === 'number' && options.startNode >= 0) ? options.startNode : findNearestNavNode(graph, startX, startY, null);
  const goalNode = (options && typeof options.goalNode === 'number' && options.goalNode >= 0) ? options.goalNode : findNearestNavNode(graph, goalX, goalY, avoidHazards ? _findNearOpts : null);
  if (startNode < 0 || startNode >= graph.nodeCount || goalNode < 0 || goalNode >= graph.nodeCount) return 0;
  meta.startNode = startNode; meta.goalNode = goalNode;
  const nodeX = graph.nodeX, nodeY = graph.nodeY, nodePenalty = graph.nodePenalty;
  if (startNode === goalNode) {
    outNodeIndices[0] = startNode;
    meta.found = true; meta.nodeCount = 1;
    meta.nextX = nodeX[startNode]; meta.nextY = nodeY[startNode];
    meta.goalX = nodeX[startNode]; meta.goalY = nodeY[startNode];
    meta.usedHazardFallback = nodePenalty[startNode] > 0;
    return 1;
  }
  const stamp = nextSearchStamp(search);
  const gScore = search.gScore, fScore = search.fScore, cameFrom = search.cameFrom, cameEdgeType = search.cameEdgeType;
  const visitedStamp = search.visitedStamp, closedStamp = search.closedStamp;
  const edgeOffset = graph.edgeOffset, edgeTo = graph.edgeTo, edgeType = graph.edgeType, edgeCost = graph.edgeCost;
  const useHeat = (penaltyArr !== null && penaltyWeight > 0 && penaltyArr.length >= graph.nodeCount);
  const gx = nodeX[goalNode], gy = nodeY[goalNode];
  visitedStamp[startNode] = stamp; gScore[startNode] = 0;
  fScore[startNode] = Math.hypot(gx - nodeX[startNode], gy - nodeY[startNode]);
  cameFrom[startNode] = -1; cameEdgeType[startNode] = 0;
  let heapSize = heapInsertOrUpdate(search, stamp, startNode, fScore[startNode], 0);
  let found = false;
  while (heapSize > 0) {
    const u = heapPop(search, heapSize);
    heapSize--;
    if (closedStamp[u] === stamp) continue;
    closedStamp[u] = stamp;
    if (u === goalNode) { found = true; break; }
    const baseG = gScore[u], startE = edgeOffset[u], endE = edgeOffset[u + 1];
    for (let eIdx = startE; eIdx < endE; eIdx++) {
      const eType = edgeType[eIdx];
      if (!allowFly && eType === NAV_EDGE_TYPE.FLY) continue;
      const v = edgeTo[eIdx];
      if (closedStamp[v] === stamp) continue;
      if (banCount > 0) {
        let banned = false;
        for (let bi = 0; bi < banCount; bi++) {
          if (banUntil[bi] > banTick && banTo[bi] === v && (banFrom[bi] === u || banFrom[bi] === -1)) { banned = true; break; }
        }
        if (banned) continue;
      }
      let stepCost = edgeCost[eIdx];
      if (eType === NAV_EDGE_TYPE.FLY && flyCostScale !== 1.0) stepCost *= flyCostScale;
      if (avoidHazards && nodePenalty[v] > 0) stepCost += nodePenalty[v] * 4;
      if (useHeat) stepCost += penaltyArr[v] * penaltyWeight;
      const tentativeG = baseG + stepCost;
      if (visitedStamp[v] !== stamp || tentativeG < gScore[v]) {
        visitedStamp[v] = stamp; cameFrom[v] = u; cameEdgeType[v] = eType; gScore[v] = tentativeG;
        const f = tentativeG + Math.hypot(gx - nodeX[v], gy - nodeY[v]);
        fScore[v] = f;
        heapSize = heapInsertOrUpdate(search, stamp, v, f, heapSize);
      }
    }
  }
  if (!found) return 0;
  const revBuf = search.revBuf;
  let len = 0, cur = goalNode, usedHazard = false;
  while (cur !== -1 && len < graph.nodeCount) {
    revBuf[len++] = cur;
    if (nodePenalty[cur] > 0) usedHazard = true;
    cur = cameFrom[cur];
  }
  const outLen = len < maxOutLen ? len : maxOutLen;
  for (let i = 0; i < outLen; i++) outNodeIndices[i] = revBuf[len - 1 - i];
  const firstIdx = outLen >= 2 ? outNodeIndices[1] : outNodeIndices[0];
  const firstET = outLen >= 2 ? cameEdgeType[firstIdx] : NAV_EDGE_TYPE.WALK;
  meta.found = true; meta.nodeCount = outLen; meta.totalCost = gScore[goalNode];
  meta.firstEdgeType = firstET; meta.firstEdgeName = NAV_EDGE_TYPE_NAMES[firstET] || 'WALK';
  meta.nextX = nodeX[firstIdx]; meta.nextY = nodeY[firstIdx]; meta.goalX = gx; meta.goalY = gy;
  meta.usedHazardFallback = usedHazard;
  return outLen;
}

export function findSafeEscapeNode(graph, botX, botY, minSafeDist = 140, outResult = null) {
  const search = graph ? graph._search : null;
  const out = outResult || (search ? search.lastEscapeMeta : null);
  if (!out) return null;
  out.found = false; out.nodeIndex = -1; out.x = botX; out.y = botY;
  out.edgeType = -1; out.edgeName = 'NONE'; out.dist = 0; out.hopCount = 0;
  if (!graph || !search || graph.nodeCount === 0) return out;
  const startNode = findNearestNavNode(graph, botX, botY, null);
  if (startNode < 0) return out;
  const nodeX = graph.nodeX, nodeY = graph.nodeY, nodeType = graph.nodeType, nodePenalty = graph.nodePenalty;
  const edgeOffset = graph.edgeOffset, edgeTo = graph.edgeTo, edgeType = graph.edgeType, edgeCost = graph.edgeCost;
  const safeMinX = graph.worldMinX + graph.halfW + 20, safeMaxX = graph.worldMaxX - graph.halfW - 20;
  const stamp = nextSearchStamp(search);
  const gScore = search.gScore, cameFrom = search.cameFrom, cameEdgeType = search.cameEdgeType;
  const visitedStamp = search.visitedStamp, closedStamp = search.closedStamp;
  visitedStamp[startNode] = stamp; gScore[startNode] = 0; cameFrom[startNode] = -1; cameEdgeType[startNode] = 0;
  let heapSize = heapInsertOrUpdate(search, stamp, startNode, 0, 0);
  let bestPrefNode = -1, bestPrefScore = INF_COST, bestAnyNode = -1, bestAnyScore = INF_COST;
  while (heapSize > 0) {
    const u = heapPop(search, heapSize);
    heapSize--;
    if (closedStamp[u] === stamp) continue;
    closedStamp[u] = stamp;
    const uCost = gScore[u], ux = nodeX[u], uy = nodeY[u];
    if (nodePenalty[u] === 0 && ux >= safeMinX && ux <= safeMaxX) {
      const dBot = Math.hypot(ux - botX, uy - botY);
      const score = uCost + (nodeType[u] !== NAV_NODE_TYPE.AIR_PORTAL ? 0 : 120);
      if (dBot >= minSafeDist && score < bestPrefScore) { bestPrefScore = score; bestPrefNode = u; }
      if (score < bestAnyScore) { bestAnyScore = score; bestAnyNode = u; }
      if (bestPrefNode !== -1 && uCost > bestPrefScore + 60) break;
    }
    for (let eIdx = edgeOffset[u], endE = edgeOffset[u + 1]; eIdx < endE; eIdx++) {
      const v = edgeTo[eIdx];
      if (closedStamp[v] === stamp) continue;
      const stepCost = edgeCost[eIdx] + (nodePenalty[v] > 0 ? Math.min(220, nodePenalty[v] * 0.2) : 0);
      const tG = uCost + stepCost;
      if (visitedStamp[v] !== stamp || tG < gScore[v]) {
        visitedStamp[v] = stamp; cameFrom[v] = u; cameEdgeType[v] = edgeType[eIdx]; gScore[v] = tG;
        heapSize = heapInsertOrUpdate(search, stamp, v, tG, heapSize);
      }
    }
  }
  const chosen = bestPrefNode !== -1 ? bestPrefNode : bestAnyNode;
  if (chosen === -1) return out;
  let hops = 0, firstEdge = NAV_EDGE_TYPE.WALK, cur = chosen;
  while (cur !== -1 && cur !== startNode && hops < graph.nodeCount) {
    if (cameFrom[cur] === startNode) firstEdge = cameEdgeType[cur];
    cur = cameFrom[cur]; hops++;
  }
  out.found = true; out.nodeIndex = chosen; out.x = nodeX[chosen]; out.y = nodeY[chosen];
  out.edgeType = firstEdge; out.edgeName = NAV_EDGE_TYPE_NAMES[firstEdge] || 'WALK';
  out.dist = Math.hypot(nodeX[chosen] - botX, nodeY[chosen] - botY); out.hopCount = hops;
  return out;
}

export function getPatrolTargetNode(graph, botX, botY, botIndex = 0, lastNodeIdx = -1, minDist = 360) {
  if (!graph || graph.nodeCount === 0) return -1;
  const n = graph.nodeCount, startNode = findNearestNavNode(graph, botX, botY, null);
  const reqComp = startNode >= 0 ? graph.nodeComponent[startNode] : graph.mainComponentId;
  const nodeX = graph.nodeX, nodeY = graph.nodeY, nodeType = graph.nodeType, nodePenalty = graph.nodePenalty, nodeComponent = graph.nodeComponent;
  const stride = 17 + ((Math.abs(botIndex) * 7) % 13), offset = Math.abs(botIndex * 31 + (lastNodeIdx >= 0 ? lastNodeIdx * 13 + 11 : 5)) % n;
  for (let k = 0; k < n; k++) {
    const idx = (offset + k * stride) % n;
    if (idx === lastNodeIdx || idx === startNode || nodeComponent[idx] !== reqComp || nodeType[idx] === NAV_NODE_TYPE.AIR_PORTAL || nodePenalty[idx] > 0) continue;
    if (Math.hypot(nodeX[idx] - botX, nodeY[idx] - botY) >= minDist) return idx;
  }
  for (let k = 0; k < n; k++) {
    const idx = (offset + k * stride) % n;
    if (idx !== lastNodeIdx && nodeComponent[idx] === reqComp && nodeType[idx] !== NAV_NODE_TYPE.AIR_PORTAL && nodePenalty[idx] === 0) return idx;
  }
  for (let k = 0; k < n; k++) { const idx = (offset + k) % n; if (nodeComponent[idx] === reqComp && nodePenalty[idx] === 0) return idx; }
  return startNode;
}
export function getNavGraphStats(graph, outStats = null) {
  if (!graph || !graph._search) return null;
  const d = outStats || graph._search.lastStats;
  d.arenaId = graph.arenaId; d.nodeCount = graph.nodeCount; d.edgeCount = graph.edgeCount;
  d.walkEdges = graph.edgeCounts.WALK; d.dropEdges = graph.edgeCounts.DROP; d.jumpEdges = graph.edgeCounts.JUMP; d.flyEdges = graph.edgeCounts.FLY;
  d.componentCount = graph.componentCount; d.mainComponentSize = graph.mainComponentSize; d.mainComponentPct = graph.mainComponentPct; d.buildTimeMs = graph.buildTimeMs;
  return d;
}
export function getLastPathMeta(graph) { return graph && graph._search ? graph._search.lastPathMeta : null; }