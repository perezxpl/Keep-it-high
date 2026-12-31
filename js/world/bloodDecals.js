// =========================================================================
// WORLD/BLOODDECALS.JS - ORGANICZNE PLAMY KRWI, CLAMPING DO KRAWEDZI I ZACIEKI
// Pre-baked offscreen atlas (6 wariantow x 2 stany krzepniecia), ciagly test
// odcinka na poligonach/prostokatach, wycinkowe drawImage bez ctx.clip(),
// pionowe zacieki grawitacyjne i sprzatanie po zniszczonych oslonach isCover.
// ZERO ctx.clip/pattern/gradient/shadowBlur/filter w petli klatki, ZERO EMOJIS.
// =========================================================================

import { CONFIG } from '../config.js';
import { camera, getCanvasLogicalWidth, getCanvasLogicalHeight } from '../camera.js';
import {
  GROUND_Y,
  _worldPlatforms,
  _worldCustomObstacles,
  isGroundAt
} from './state.js';
import { getPolygonEdgeOutwardNormal, getPolygonWalkableSurfaceInfoAtX } from '../obstacles/polygonCollision.js';

export const bloodDecals = [];

const MAX_BLOOD_DECALS = 55;
const ATLAS_VARIANTS = 6;
const TILE_W = 96;
const TILE_H = 32;
const MAX_EDGE_TURN_RAD = (32 * Math.PI) / 180;
const BOX_CORNER_MARGIN = 1.5;

let _decalAtlasCanvas = null;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawOrganicSplatterTile(octx, ox, oy, variantIdx, clotted) {
  const rng = mulberry32(1337 + variantIdx * 7919);
  const baseColor = clotted ? '#6b0f0f' : (variantIdx % 2 === 0 ? '#991b1b' : '#b91c1c');
  const coreColor = clotted ? '#3b0707' : '#450a0a';
  const rimColor = clotted ? '#5c0d0d' : '#8f1111';

  const padL = 7 + rng() * 5;
  const padR = 7 + rng() * 5;
  const xStart = ox + padL;
  const xEnd = ox + TILE_W - padR;
  const span = xEnd - xStart;
  const midY = oy + TILE_H * 0.52;

  // 1. Glowna nieregularna, asymetryczna sylwetka rozbryzgu (18 punktow, ZERO symetrycznych elips)
  const segs = 8;
  const topPts = [];
  const botPts = [];
  const peakShift = (rng() - 0.5) * 0.28;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const x = xStart + u * span;
    const env = Math.sin(Math.PI * Math.max(0.02, Math.min(0.98, u + peakShift * (1 - Math.abs(u - 0.5) * 2))));
    const jagTop = (i === 0 || i === segs) ? 0.5 : (2.2 + env * (4.6 + rng() * 4.4));
    const jagBot = (i === 0 || i === segs) ? 0.5 : (1.8 + env * (3.2 + rng() * 3.4));
    topPts.push({ x, y: midY - jagTop });
    botPts.push({ x, y: midY + jagBot });
  }

  octx.fillStyle = baseColor;
  octx.beginPath();
  octx.moveTo(xStart - 2.5, midY + (rng() - 0.5) * 2.0);
  for (let i = 0; i < topPts.length; i++) {
    octx.lineTo(topPts[i].x, topPts[i].y);
  }
  octx.lineTo(xEnd + 2.5, midY + (rng() - 0.5) * 2.0);
  for (let i = botPts.length - 1; i >= 0; i--) {
    octx.lineTo(botPts[i].x, botPts[i].y);
  }
  octx.closePath();
  octx.fill();

  // 2. Ciemniejszy, zakrzeply rdzen w srodku (nieregularny wielokat)
  octx.fillStyle = coreColor;
  octx.beginPath();
  const cStart = xStart + span * (0.14 + rng() * 0.08);
  const cEnd = xEnd - span * (0.14 + rng() * 0.08);
  const cSpan = Math.max(8, cEnd - cStart);
  octx.moveTo(cStart, midY);
  for (let i = 1; i <= 5; i++) {
    const u = i / 6;
    octx.lineTo(cStart + u * cSpan, midY - (1.4 + Math.sin(u * Math.PI) * (2.6 + rng() * 2.6)));
  }
  octx.lineTo(cEnd, midY + (rng() - 0.5) * 1.4);
  for (let i = 5; i >= 1; i--) {
    const u = i / 6;
    octx.lineTo(cStart + u * cSpan, midY + (1.0 + Math.sin(u * Math.PI) * (1.8 + rng() * 2.0)));
  }
  octx.closePath();
  octx.fill();

  // 3. 2-4 drobne nieregularne mikro-kropelki (satelity rozprysku)
  const satCount = 2 + (variantIdx % 3);
  octx.fillStyle = rimColor;
  for (let s = 0; s < satCount; s++) {
    const sx = ox + 10 + rng() * (TILE_W - 20);
    const side = (s % 2 === 0) ? -1 : 1;
    const sy = midY + side * (6.5 + rng() * 6.0);
    const rw = 1.6 + rng() * 2.4;
    const rh = 1.1 + rng() * 1.6;
    octx.beginPath();
    octx.moveTo(sx - rw, sy);
    octx.lineTo(sx - rw * 0.2, sy - rh);
    octx.lineTo(sx + rw, sy + 0.3);
    octx.lineTo(sx + rw * 0.1, sy + rh);
    octx.closePath();
    octx.fill();
  }
}

export function ensureBloodDecalAtlas() {
  if (_decalAtlasCanvas || typeof document === 'undefined') return _decalAtlasCanvas;
  const off = document.createElement('canvas');
  off.width = TILE_W * ATLAS_VARIANTS; // 576 px
  off.height = TILE_H * 2;             // 64 px (wiersz 0: swieza, wiersz 1: zakrzepnieta)
  const octx = off.getContext('2d');
  if (!octx) return null;

  for (let v = 0; v < ATLAS_VARIANTS; v++) {
    drawOrganicSplatterTile(octx, v * TILE_W, 0, v, false);
    drawOrganicSplatterTile(octx, v * TILE_W, TILE_H, v, true);
  }
  _decalAtlasCanvas = off;
  return _decalAtlasCanvas;
}

export function getBloodDecalAtlasInfo() {
  const atlas = ensureBloodDecalAtlas();
  return {
    variants: ATLAS_VARIANTS,
    tileW: TILE_W,
    tileH: TILE_H,
    width: atlas ? atlas.width : TILE_W * ATLAS_VARIANTS,
    height: atlas ? atlas.height : TILE_H * 2,
    ready: !!atlas
  };
}

function normalizeAngleDelta(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

function intersectSegments(x1, y1, x2, y2, x3, y3, x4, y4) {
  const rX = x2 - x1;
  const rY = y2 - y1;
  const sX = x4 - x3;
  const sY = y4 - y3;
  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) < 1e-8) return null;
  const qpX = x3 - x1;
  const qpY = y3 - y1;
  const t = (qpX * sY - qpY * sX) / denom;
  const u = (qpX * rY - qpY * rX) / denom;
  if (t >= -1e-4 && t <= 1 + 1e-4 && u >= -1e-4 && u <= 1 + 1e-4) {
    const ct = Math.max(0, Math.min(1, t));
    const cu = Math.max(0, Math.min(1, u));
    return { t: ct, u: cu, x: x1 + rX * ct, y: y1 + rY * ct };
  }
  return null;
}

function computePolygonContiguousSpan(poly, edgeIdx, hitU, baseAngle, tangentDir) {
  const n = poly.length;
  const a = poly[edgeIdx];
  const b = poly[(edgeIdx + 1) % n];
  const edgeLen = Math.hypot(b.x - a.x, b.y - a.y);

  // Dystans od punktu trafienia do konca biezacej krawedzi w kierunku +1 (do b) lub -1 (do a)
  let total = tangentDir > 0 ? (1 - hitU) * edgeLen : hitU * edgeLen;
  let prevAngle = baseAngle;
  let curIdx = edgeIdx;

  for (let step = 0; step < 3; step++) {
    const nextIdx = (curIdx + tangentDir + n) % n;
    const p0 = poly[nextIdx];
    const p1 = poly[(nextIdx + 1) % n];
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const segLen = Math.hypot(dx, dy);
    if (segLen < 1e-4) break;
    const segAngle = Math.atan2(dy, dx);
    if (normalizeAngleDelta(segAngle, prevAngle) > MAX_EDGE_TURN_RAD) break;
    total += segLen;
    prevAngle = segAngle;
    curIdx = nextIdx;
  }
  return Math.max(0, total - 1.0);
}

function intersectSegmentWithPolygon(x0, y0, x1, y1, poly, targetObj, isPlatform) {
  if (!Array.isArray(poly) || poly.length < 3) return null;
  const n = poly.length;
  const dx = x1 - x0;
  const dy = y1 - y0;
  let area2 = 0;
  for (let k = 0; k < n; k++) {
    const ka = poly[k];
    const kb = poly[(k + 1) % n];
    area2 += (kb.x - ka.x) * (kb.y + ka.y);
  }
  const windingSign = area2 <= 0 ? 1 : -1;
  let best = null;

  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const hit = intersectSegments(x0, y0, x1, y1, a.x, a.y, b.x, b.y);
    if (!hit) continue;
    const norm = getPolygonEdgeOutwardNormal(poly, i, windingSign);
    if (!norm) continue;
    // Ignoruj krawedzie od wewnatrz wielokata
    if (dx * norm.nx + dy * norm.ny > 0.08) continue;

    if (!best || hit.t < best.t) {
      // Styczna (tx, ty) = (-ny, nx) ma +X skierowane w prawo wzgledem zewnetrznej normalnej
      const tx = -norm.ny;
      const ty = norm.nx;
      const edgeAngle = Math.atan2(ty, tx);
      const edgeDotT = norm.ex * tx + norm.ey * ty;
      const rightStep = edgeDotT >= 0 ? 1 : -1;
      const leftStep = -rightStep;
      const basePolyAngle = Math.atan2(norm.ey, norm.ex);

      const availRight = computePolygonContiguousSpan(poly, i, hit.u, basePolyAngle, rightStep);
      const availLeft = computePolygonContiguousSpan(poly, i, hit.u, basePolyAngle, leftStep);
      const wallDropMax = Math.max(8, Math.max(a.y, b.y) - hit.y);

      best = {
        t: hit.t,
        x: hit.x,
        y: hit.y,
        nx: norm.nx,
        ny: norm.ny,
        angle: edgeAngle,
        availLeft,
        availRight,
        wallDropMax,
        platform: isPlatform ? targetObj : null,
        obstacle: isPlatform ? null : targetObj,
        isCover: !!targetObj.isCover
      };
    }
  }
  return best;
}

function intersectSegmentWithBox(x0, y0, x1, y1, obj, isPlatform) {
  const rx = obj.x !== undefined ? obj.x : 0;
  const ry = obj.y !== undefined ? obj.y : 0;
  const rw = obj.w !== undefined ? obj.w : (obj.width || 0);
  const rh = obj.h !== undefined ? obj.h : (obj.height || obj.thickness || 16);
  if (rw <= 0 || rh <= 0) return null;

  const isOneWay = !!(obj.oneWay || obj.dropThrough || obj.isDropThrough);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const sides = isOneWay
    ? [{ ax: rx, ay: ry, bx: rx + rw, by: ry, nx: 0, ny: -1 }]
    : [
        { ax: rx, ay: ry, bx: rx + rw, by: ry, nx: 0, ny: -1 },
        { ax: rx + rw, ay: ry + rh, bx: rx, by: ry + rh, nx: 0, ny: 1 },
        { ax: rx, ay: ry + rh, bx: rx, by: ry, nx: -1, ny: 0 },
        { ax: rx + rw, ay: ry, bx: rx + rw, by: ry + rh, nx: 1, ny: 0 }
      ];

  let best = null;
  for (let i = 0; i < sides.length; i++) {
    const s = sides[i];
    if (dx * s.nx + dy * s.ny > 0.05) continue;
    const hit = intersectSegments(x0, y0, x1, y1, s.ax, s.ay, s.bx, s.by);
    if (!hit) continue;
    if (!best || hit.t < best.t) {
      const segLen = Math.hypot(s.bx - s.ax, s.by - s.ay);
      const tx = -s.ny;
      const ty = s.nx;
      const ex = s.bx - s.ax;
      const ey = s.by - s.ay;
      const dot = ex * tx + ey * ty;
      const distToA = hit.u * segLen;
      const distToB = (1 - hit.u) * segLen;
      const availLeft = Math.max(0, (dot >= 0 ? distToA : distToB) - BOX_CORNER_MARGIN);
      const availRight = Math.max(0, (dot >= 0 ? distToB : distToA) - BOX_CORNER_MARGIN);
      const wallDropMax = Math.max(6, (ry + rh) - hit.y - 2);

      best = {
        t: hit.t,
        x: hit.x,
        y: hit.y,
        nx: s.nx,
        ny: s.ny,
        angle: Math.atan2(ty, tx),
        availLeft,
        availRight,
        wallDropMax,
        platform: isPlatform ? obj : null,
        obstacle: isPlatform ? null : obj,
        isCover: !!obj.isCover
      };
    }
  }
  return best;
}

function intersectSegmentWithPolyline(x0, y0, x1, y1, pts, obj, isPlatform) {
  if (!Array.isArray(pts) || pts.length < 2) return null;
  const dx = x1 - x0;
  const dy = y1 - y0;
  let best = null;

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const hit = intersectSegments(x0, y0, x1, y1, a.x, a.y, b.x, b.y);
    if (!hit) continue;
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const len = Math.hypot(ex, ey);
    if (len < 1e-4) continue;
    // Normalna ku gorze
    let nx = ey / len;
    let ny = -ex / len;
    if (ny > 0) { nx = -nx; ny = -ny; }
    if (dx * nx + dy * ny > 0.08) continue;

    if (!best || hit.t < best.t) {
      const tx = -ny;
      const ty = nx;
      const baseAngle = Math.atan2(ey, ex);
      const dot = ex * tx + ey * ty;
      const availLeft = Math.max(0, (dot >= 0 ? hit.u * len : (1 - hit.u) * len) - 1.5);
      const availRight = Math.max(0, (dot >= 0 ? (1 - hit.u) * len : hit.u * len) - 1.5);
      best = {
        t: hit.t,
        x: hit.x,
        y: hit.y,
        nx,
        ny,
        angle: Math.atan2(ty, tx),
        availLeft,
        availRight,
        wallDropMax: 14,
        platform: isPlatform ? obj : null,
        obstacle: isPlatform ? null : obj,
        isCover: !!obj.isCover,
        isThin: !!obj.isVine
      };
    }
  }
  return best;
}

export function isSurfaceEntityDestroyed(ref) {
  if (!ref) return false;
  if (ref.isDestroyed || ref.destroyed || ref.solid === false || ref.intact === false || ref._isActive === false) {
    return true;
  }
  if (typeof ref.hp === 'number' && ref.hp <= 0) return true;
  if (ref.cellRef && (ref.cellRef.hp <= 0 || !ref.cellRef.isSolid)) return true;
  return false;
}

export function findBloodSegmentHit(x0, y0, x1, y1, groundY = GROUND_Y, platforms = null, obstacles = null) {
  const plats = platforms || (typeof window !== 'undefined' && Array.isArray(window.ARENA_PLATFORMS) ? window.ARENA_PLATFORMS : _worldPlatforms);
  const obsList = obstacles || _worldCustomObstacles;
  const minX = Math.min(x0, x1) - 4;
  const maxX = Math.max(x0, x1) + 4;
  const minY = Math.min(y0, y1) - 4;
  const maxY = Math.max(y0, y1) + 4;

  let best = null;

  if (Array.isArray(plats)) {
    for (let i = 0; i < plats.length; i++) {
      const ent = plats[i];
      if (!ent || ent.holeCx !== undefined || ent.type === 'goal' || ent.isVine) continue;
      if (isSurfaceEntityDestroyed(ent)) continue;

      const pb = ent._polyBounds;
      const ex = pb ? pb.minX : (ent.x !== undefined ? ent.x : 0);
      const ey = pb ? pb.minY : (ent.y !== undefined ? ent.y : 0);
      const ew = pb ? (pb.maxX - pb.minX) : (ent.w !== undefined ? ent.w : (ent.width || 0));
      const eh = pb ? (pb.maxY - pb.minY) : (ent.h !== undefined ? ent.h : (ent.height || ent.thickness || 20));
      if (maxX < ex - 6 || minX > ex + ew + 6 || maxY < ey - 6 || minY > ey + eh + 6) continue;

      let hit = null;
      if (ent.isClosedPolygon || (Array.isArray(ent.polygon) && ent.polygon.length >= 3)) {
        if (Array.isArray(ent.polygon) && ent.polygon.length >= 3) {
          hit = intersectSegmentWithPolygon(x0, y0, x1, y1, ent.polygon, ent, true);
        } else {
          continue;
        }
      } else if (Array.isArray(ent.surfacePoints) && ent.surfacePoints.length >= 2) {
        hit = intersectSegmentWithPolyline(x0, y0, x1, y1, ent.surfacePoints, ent, true);
      } else {
        hit = intersectSegmentWithBox(x0, y0, x1, y1, ent, true);
      }
      if (hit && (!best || hit.t < best.t)) {
        best = hit;
      }
    }
  }
  if (Array.isArray(obsList)) {
    for (let i = 0; i < obsList.length; i++) {
      const ent = obsList[i];
      if (!ent || ent.holeCx !== undefined || ent.type === 'goal' || ent.isVine) continue;
      if (isSurfaceEntityDestroyed(ent)) continue;

      const pb = ent._polyBounds;
      const ex = pb ? pb.minX : (ent.x !== undefined ? ent.x : 0);
      const ey = pb ? pb.minY : (ent.y !== undefined ? ent.y : 0);
      const ew = pb ? (pb.maxX - pb.minX) : (ent.w !== undefined ? ent.w : (ent.width || 0));
      const eh = pb ? (pb.maxY - pb.minY) : (ent.h !== undefined ? ent.h : (ent.height || ent.thickness || 20));
      if (maxX < ex - 6 || minX > ex + ew + 6 || maxY < ey - 6 || minY > ey + eh + 6) continue;

      let hit = null;
      if (ent.isClosedPolygon || (Array.isArray(ent.polygon) && ent.polygon.length >= 3)) {
        if (Array.isArray(ent.polygon) && ent.polygon.length >= 3) {
          hit = intersectSegmentWithPolygon(x0, y0, x1, y1, ent.polygon, ent, false);
        } else {
          continue;
        }
      } else if (Array.isArray(ent.surfacePoints) && ent.surfacePoints.length >= 2) {
        hit = intersectSegmentWithPolyline(x0, y0, x1, y1, ent.surfacePoints, ent, false);
      } else {
        hit = intersectSegmentWithBox(x0, y0, x1, y1, ent, false);
      }
      if (hit && (!best || hit.t < best.t)) {
        best = hit;
      }
    }
  }

  // Grunt bazowy (jesli arena go posiada)
  if (y0 <= groundY + 1 && y1 >= groundY - 0.5 && (y1 - y0) > 1e-5) {
    const t = Math.max(0, Math.min(1, (groundY - y0) / (y1 - y0)));
    const hx = x0 + (x1 - x0) * t;
    const hasGround = (typeof isGroundAt === 'function') ? isGroundAt(hx) : true;
    if (hasGround && (!best || t < best.t)) {
      best = {
        t,
        x: hx,
        y: groundY,
        nx: 0,
        ny: -1,
        angle: 0,
        availLeft: 48,
        availRight: 48,
        wallDropMax: 0,
        platform: null,
        obstacle: null,
        isCover: false
      };
    }
  }

  return best;
}

export function getSurfaceYForPlatform(plat, px, groundY = GROUND_Y) {
  if (!plat) return groundY;
  if (plat.isClosedPolygon && Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
    const info = getPolygonWalkableSurfaceInfoAtX(plat.polygon, px);
    return info ? info.surfaceY : NaN;
  }
  if (plat.surfacePoints && Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2) {
    let bestY = null;
    for (let i = 0; i < plat.surfacePoints.length - 1; i++) {
      const p1 = plat.surfacePoints[i];
      const p2 = plat.surfacePoints[i + 1];
      const minX = Math.min(p1.x, p2.x);
      const maxX = Math.max(p1.x, p2.x);
      if (px >= minX - 2 && px <= maxX + 2) {
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const yAtPx = Math.abs(dx) < 0.001 ? Math.min(p1.y, p2.y) : (p1.y + Math.max(0, Math.min(1, (px - p1.x) / dx)) * dy);
        if (bestY === null || yAtPx < bestY) bestY = yAtPx;
      }
    }
    if (bestY !== null) return bestY;
  }
  return plat.y !== undefined ? plat.y : (groundY - (plat.relY || 0));
}

export function getDecalSupportingSurfaceInfo(x, y, maxDistance = 18, platforms = null, obstacles = null) {
  // Pionowa sonda odcinkowa z gory w dol (wykrywa realna krawedz poligonu zamiast pustego AABB)
  const hit = findBloodSegmentHit(x, y - maxDistance, x, y + maxDistance, GROUND_Y, platforms, obstacles);
  if (hit) {
    return {
      y: hit.y,
      type: hit.platform ? 'platform' : (hit.obstacle ? 'obstacle' : 'ground'),
      platform: hit.platform,
      obstacle: hit.obstacle,
      hit
    };
  }
  return null;
}

export function getDecalSupportingSurfaceY(x, y, maxDistance = 16) {
  const info = getDecalSupportingSurfaceInfo(x, y, maxDistance);
  return info ? info.y : null;
}

function buildDripsForDecal(nx, ny, lenLeft, lenRight, availLeft, availRight, halfLen, wallDropMax) {
  const isWall = Math.abs(nx) >= 0.5;
  const isCeiling = ny > 0.5;
  const nearEdge = (availLeft < halfLen * 0.85 || availRight < halfLen * 0.85);
  if (!isWall && !isCeiling && !nearEdge) return [];

  const count = isWall ? (1 + Math.floor(Math.random() * 3)) : (1 + Math.floor(Math.random() * 2));
  const drips = [];
  for (let i = 0; i < count; i++) {
    const frac = count === 1 ? 0 : ((i / (count - 1)) * 2 - 1);
    const offsetT = frac * Math.min(lenLeft, lenRight) * 0.65 + (Math.random() - 0.5) * 3;
    const clampedT = Math.max(-lenLeft * 0.85, Math.min(lenRight * 0.85, offsetT));
    const rawMaxLen = isWall ? (10 + Math.random() * 16) : (7 + Math.random() * 7);
    const maxLen = isWall ? Math.min(rawMaxLen, Math.max(6, wallDropMax || 22)) : Math.min(13, rawMaxLen);
    drips.push({
      offsetT: clampedT,
      width: 1.5 + Math.random() * 1.1,
      maxLen,
      curLen: 1.5,
      growDuration: 36 + Math.floor(Math.random() * 48) // 0.6 - 1.4 s przy 60 FPS
    });
  }
  return drips;
}

export function addBloodDecal(x, y, radiusMult = 1.0, impactVx = 0, targetPlatform = null, hitInfo = null) {
  if (!CONFIG.GORE_ENABLED) return null;

  let hit = hitInfo;
  if (!hit) {
    const probe = getDecalSupportingSurfaceInfo(x, y, 18);
    hit = probe ? probe.hit : null;
  }
  if (!hit && !targetPlatform) return null;
  if (!hit && targetPlatform) {
    if (targetPlatform.isClosedPolygon) return null;
    if (isSurfaceEntityDestroyed(targetPlatform) || targetPlatform.isVine) return null;
    const rx = targetPlatform.x !== undefined ? targetPlatform.x : 0;
    const rw = targetPlatform.w !== undefined ? targetPlatform.w : (targetPlatform.width || 40);
    const surfY = getSurfaceYForPlatform(targetPlatform, x, GROUND_Y);
    hit = {
      x: Math.max(rx + BOX_CORNER_MARGIN, Math.min(rx + rw - BOX_CORNER_MARGIN, x)),
      y: surfY,
      nx: 0,
      ny: -1,
      angle: 0,
      availLeft: Math.max(0, x - rx - BOX_CORNER_MARGIN),
      availRight: Math.max(0, (rx + rw) - x - BOX_CORNER_MARGIN),
      wallDropMax: 12,
      platform: targetPlatform,
      obstacle: null,
      isCover: !!targetPlatform.isCover
    };
  }

  const totalAvail = (hit.availLeft || 0) + (hit.availRight || 0);
  if (totalAvail < 3.0) return null;

  const plat = hit.platform || targetPlatform || null;
  const obs = hit.obstacle || null;
  const coverRef = (plat && plat.isCover) ? plat : ((obs && obs.isCover) ? obs : null);

  let halfLen = (9 + Math.random() * 9) * radiusMult;
  if (totalAvail < 8) {
    halfLen = Math.min(3.4, totalAvail * 0.5);
  }
  const thickness = Math.max(4.5, Math.min(11.5, (5.5 + Math.random() * 3.5) * radiusMult));

  // Delikatne cofniecie srodka wzdluz stycznej, jesli jeden bok dotyka krawedzi a drugi ma zapas
  let shiftT = 0;
  let availL = hit.availLeft;
  let availR = hit.availRight;
  if (availL < halfLen && availR > halfLen) {
    shiftT = Math.min(4.0, halfLen - availL, availR - halfLen);
  } else if (availR < halfLen && availL > halfLen) {
    shiftT = -Math.min(4.0, halfLen - availR, availL - halfLen);
  }
  availL = Math.max(0, availL + shiftT);
  availR = Math.max(0, availR - shiftT);

  const tx = Math.cos(hit.angle);
  const ty = Math.sin(hit.angle);
  // Lekkie wpuszczenie osi o 1.2 px w glab materialu (-normal), zeby plama organicznie przylegala
  const decalX = hit.x + tx * shiftT - hit.nx * 1.2;
  const decalY = hit.y + ty * shiftT - hit.ny * 1.2;
  const lenLeft = Math.min(halfLen, availL);
  const lenRight = Math.min(halfLen, availR);
  if (lenLeft + lenRight < 2.5) return null;

  // Zlewanie sie kropel na tej samej krawedzi (zachowujac twardy clamping availL / availR)
  for (let j = bloodDecals.length - 1; j >= Math.max(0, bloodDecals.length - 18); j--) {
    const d = bloodDecals[j];
    if (d.platformRef === plat && d.obstacleRef === obs && Math.hypot(d.x - decalX, d.y - decalY) <= 12 && normalizeAngleDelta(d.angle, hit.angle) < 0.35) {
      if ((d.totalAge || 0) < 360) {
        const grownHalf = Math.min(26, d.halfLen + (1.2 + Math.random() * 1.4) * radiusMult);
        d.halfLen = grownHalf;
        d.lenLeft = Math.min(grownHalf, d.maxAvailLeft);
        d.lenRight = Math.min(grownHalf, d.maxAvailRight);
        d.thickness = Math.min(13.5, d.thickness + 0.5 * radiusMult);
        d.lifeTime = Math.min(Math.max(0, 360 - (d.totalAge || 0)), (d.lifeTime || 300) + 35);
        d.alpha = Math.min(0.94, (d.alpha || 0.72) + 0.06);
      }
      return d;
    }
  }

  while (bloodDecals.length >= MAX_BLOOD_DECALS) {
    bloodDecals.shift();
  }

  const drips = buildDripsForDecal(hit.nx, hit.ny, lenLeft, lenRight, availL, availR, halfLen, hit.wallDropMax);
  const anchorRef = plat || obs;
  const decal = {
    x: decalX,
    y: decalY,
    angle: hit.angle,
    nx: hit.nx,
    ny: hit.ny,
    halfLen,
    lenLeft,
    lenRight,
    maxAvailLeft: availL,
    maxAvailRight: availR,
    thickness,
    variant: Math.floor(Math.random() * ATLAS_VARIANTS),
    flipX: Math.random() < 0.5 ? 1 : -1,
    drips,
    baseAlpha: Math.random() * 0.22 + 0.72,
    alpha: Math.random() * 0.22 + 0.72,
    totalAge: 0,
    lifeTime: 300,
    fadeDuration: 60,
    fadeTimer: 60,
    platformRef: plat,
    cellRef: (plat && (plat.cellRef || (plat.isA5Block ? plat : null))) || null,
    obstacleRef: obs,
    coverRef,
    coverId: coverRef ? (coverRef.id || null) : null,
    offsetX: anchorRef && anchorRef.x !== undefined ? (decalX - anchorRef.x) : 0,
    offsetY: anchorRef && anchorRef.y !== undefined ? (decalY - anchorRef.y) : 0
  };
  bloodDecals.push(decal);
  return decal;
}

export const spawnBloodDecal = addBloodDecal;

export function updateBloodDecals() {
  while (bloodDecals.length > MAX_BLOOD_DECALS) {
    bloodDecals.shift();
  }

  for (let i = bloodDecals.length - 1; i >= 0; i--) {
    const d = bloodDecals[i];
    d.totalAge = (d.totalAge || 0) + 1;

    if (d.totalAge >= 360) d.lifeTime = 0;
    if (d.totalAge >= 420) {
      bloodDecals.splice(i, 1);
      continue;
    }

    // Natychmiastowe sprzatanie po zniszczonej oslonie isCover, platformie lub klocku
    if (isSurfaceEntityDestroyed(d.coverRef) || isSurfaceEntityDestroyed(d.platformRef) || isSurfaceEntityDestroyed(d.obstacleRef) || (d.cellRef && (d.cellRef.hp <= 0 || !d.cellRef.isSolid))) {
      bloodDecals.splice(i, 1);
      continue;
    }

    // Synchronizacja pozycji z ruchomymi platformami (np. Arena 5)
    if (d.platformRef && d.platformRef.x !== undefined && d.platformRef.y !== undefined) {
      d.x = d.platformRef.x + (d.offsetX || 0);
      d.y = d.platformRef.y + (d.offsetY || 0);
    }

    // Plynne splywanie grawitacyjnych zacieków przez 0.6 - 1.4 s, potem zastygniecie
    if (Array.isArray(d.drips) && d.drips.length > 0) {
      for (let k = 0; k < d.drips.length; k++) {
        const dr = d.drips[k];
        if (d.totalAge <= dr.growDuration) {
          const p = d.totalAge / dr.growDuration;
          const ease = 1 - (1 - p) * (1 - p);
          dr.curLen = Math.max(1.5, dr.maxLen * ease);
        } else {
          dr.curLen = dr.maxLen;
        }
      }
    }

    if (d.lifeTime > 0) {
      d.lifeTime--;
      d.alpha = d.baseAlpha;
    } else {
      d.fadeTimer = Math.max(0, (d.fadeTimer || 0) - 1);
      d.alpha = d.baseAlpha * (d.fadeTimer / (d.fadeDuration || 60));
      if (d.alpha <= 0.005) {
        bloodDecals.splice(i, 1);
      }
    }
  }
}

export function removeBloodDecalsOnPlatform(platformOrCell) {
  if (!platformOrCell || bloodDecals.length === 0) return;
  for (let i = bloodDecals.length - 1; i >= 0; i--) {
    const d = bloodDecals[i];
    if (
      d.platformRef === platformOrCell ||
      d.coverRef === platformOrCell ||
      d.obstacleRef === platformOrCell ||
      d.cellRef === platformOrCell ||
      (d.platformRef && d.platformRef.cellRef === platformOrCell) ||
      (platformOrCell.platformObj && d.platformRef === platformOrCell.platformObj)
    ) {
      bloodDecals.splice(i, 1);
    }
  }
}

export function removeBloodDecalsInArea(minX, minY, w, h) {
  if (bloodDecals.length === 0) return;
  const maxX = minX + w;
  const maxY = minY + h;
  for (let i = bloodDecals.length - 1; i >= 0; i--) {
    const d = bloodDecals[i];
    if (d.x >= minX && d.x <= maxX && d.y >= minY && d.y <= maxY) {
      bloodDecals.splice(i, 1);
    }
  }
}

export function drawBloodDecals(ctx) {
  if (!ctx || !CONFIG.GORE_ENABLED || bloodDecals.length === 0) return;

  const zoom = camera && camera.zoom ? camera.zoom : 1;
  // W panoramie orbitalnej (zoom < 0.28) plamy krwi maja < 2 px i sa nieczytelne
  if (zoom < 0.28) return;

  const camW = typeof getCanvasLogicalWidth === 'function' ? getCanvasLogicalWidth() : 1920;
  const camH = typeof getCanvasLogicalHeight === 'function' ? getCanvasLogicalHeight() : 1080;
  const viewW = camera.viewWidth || (camW / zoom);
  const viewH = camera.viewHeight || (camH / zoom);
  const margin = 80;
  const minX = camera.x - margin;
  const maxX = camera.x + viewW + margin;
  const minY = camera.y - margin;
  const maxY = camera.y + viewH + margin;

  const atlas = ensureBloodDecalAtlas();

  ctx.save();
  try {
    for (let i = 0; i < bloodDecals.length; i++) {
      const d = bloodDecals[i];
      if ((d.alpha || 0) <= 0.01) continue;
      if (d.x < minX || d.x > maxX || d.y < minY || d.y > maxY) continue;
      if (isSurfaceEntityDestroyed(d.coverRef) || isSurfaceEntityDestroyed(d.platformRef) || isSurfaceEntityDestroyed(d.obstacleRef)) {
        continue;
      }

      const isClotted = (d.totalAge || 0) >= 150;
      const halfLen = Math.max(2, d.halfLen || 10);
      const lenL = Math.max(0, Math.min(halfLen, d.lenLeft !== undefined ? d.lenLeft : halfLen));
      const lenR = Math.max(0, Math.min(halfLen, d.lenRight !== undefined ? d.lenRight : halfLen));
      const drawW = lenL + lenR;
      if (drawW < 1.5) continue;
      const drawH = (d.thickness || 7) * 2;

      ctx.globalAlpha = d.alpha;

      // 1. Organiczny rozbryzg z wycinkowym przycinaniem (sx, sw) na krawedzi - ZERO ctx.clip()
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.angle || 0);

      if (atlas) {
        const leftFrac = lenL / halfLen;
        const rightFrac = lenR / halfLen;
        const u0 = 0.5 * (1 - leftFrac);
        const u1 = 0.5 * (1 + rightFrac);
        const variant = (d.variant || 0) % ATLAS_VARIANTS;
        const sy = isClotted ? TILE_H : 0;
        const sx = variant * TILE_W + u0 * TILE_W;
        const sw = Math.max(2, (u1 - u0) * TILE_W);

        if (d.flipX === -1) {
          ctx.scale(-1, 1);
          const flippedSx = variant * TILE_W + (1 - u1) * TILE_W;
          ctx.drawImage(atlas, flippedSx, sy, sw, TILE_H, -lenR, -drawH * 0.52, drawW, drawH);
        } else {
          ctx.drawImage(atlas, sx, sy, sw, TILE_H, -lenL, -drawH * 0.52, drawW, drawH);
        }
      } else {
        // Fallback headless (bez DOM): nieregularny wielokat przyciety do [-lenL, +lenR], ZERO ctx.ellipse
        const th = (d.thickness || 6) * 0.45;
        ctx.fillStyle = isClotted ? '#5c0d0d' : '#991b1b';
        ctx.beginPath();
        ctx.moveTo(-lenL, 0);
        ctx.lineTo(-lenL * 0.45, -th * 1.15);
        ctx.lineTo(lenR * 0.25, -th * 0.85);
        ctx.lineTo(lenR, 0);
        ctx.lineTo(lenR * 0.4, th * 0.95);
        ctx.lineTo(-lenL * 0.3, th * 0.75);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 2. Pionowe zacieki grawitacyjne w ukladzie swiata (+Y w dol)
      if (Array.isArray(d.drips) && d.drips.length > 0) {
        const cosA = Math.cos(d.angle || 0);
        const sinA = Math.sin(d.angle || 0);
        ctx.fillStyle = isClotted ? '#450a0a' : '#7f1d1d';
        for (let k = 0; k < d.drips.length; k++) {
          const dr = d.drips[k];
          if (dr.curLen <= 1.2) continue;
          const ox = d.x + cosA * dr.offsetT;
          const oy = d.y + sinA * dr.offsetT;
          const hw = dr.width * 0.5;
          ctx.fillRect(ox - hw, oy, dr.width, dr.curLen);
          // Mala kropelka na koncu zacieku
          ctx.beginPath();
          ctx.arc(ox, oy + dr.curLen, hw * 1.25, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  } finally {
    ctx.restore();
  }
}
