// =========================================================================
// PARTICLES/PARTICLECOLLISIONS.JS - BEZALOKACYJNE KOLIZJE CZASTECZEK Z WIELOKATAMI I PLATFORMAMI
// Wydzielony z js/particles.js (Warstwa 1 DAG: importuje wylacznie polygonCollision.js)
// ZERO alokacji w petlach 60 FPS, ZERO EMOJIS
// =========================================================================

import {
  getPolygonWalkableSurfaceInfoAtX,
  intersectSegmentWithClosedPolygon,
  resolveCircleVsClosedPolygon
} from '../obstacles/polygonCollision.js';

const _partPolyHit = { hit: false, t: 0, x: 0, y: 0, hitX: 0, hitY: 0, nx: 0, ny: 0, pen: 0, edgeIndex: -1, walkable: false };
const _partSegHit = { hit: false, t: 0, x: 0, y: 0, hitX: 0, hitY: 0, nx: 0, ny: 0, edgeIndex: -1, walkable: false };
const _shrapnelHit = { x: 0, y: 0, nx: 0, ny: -1 };

export function getParticleAbyssLimitY(groundY = 500) {
  let arenaFloor = 2650;
  if (typeof window !== 'undefined') {
    const id = String(window.activeArenaId || '').toLowerCase();
    if (id.includes('arena-1') || id.includes('arena_1')) arenaFloor = 4200;
    else if (id.includes('arena-2') || id.includes('arena_2')) arenaFloor = 2650;
    else if (typeof window.ARENA_1_CONFIG?.abyssDeathY === 'number') arenaFloor = Math.max(arenaFloor, window.ARENA_1_CONFIG.abyssDeathY + 200);
  }
  return Math.max(groundY + 1100, arenaFloor);
}

/**
 * Sprawdza kolizje czasteczki (kolo + odcinek ruchu) ze wszystkimi zamknietymi wielokatami.
 * Zwraca przekazany obiekt `out` (zero alokacji) lub null gdy brak trafienia.
 */
export function resolveParticleClosedPolygons(prevX, prevY, x, y, radius, platforms, out = _partPolyHit) {
  if (!Array.isArray(platforms) || platforms.length === 0) return null;

  let bestT = Infinity;
  let found = false;
  let hitX = x;
  let hitY = y;
  let hitNx = 0;
  let hitNy = -1;
  let hitPen = 0;
  let hitWalkable = false;

  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    if (!p || p.destroyed || p.isDestroyed || p.intact === false || p.solid === false) continue;
    if (!(p.isClosedPolygon || (Array.isArray(p.polygon) && p.polygon.length >= 3))) continue;
    if (!Array.isArray(p.polygon) || p.polygon.length < 3) continue;

    const bounds = p._polyBounds || null;
    const seg = intersectSegmentWithClosedPolygon(prevX, prevY, x, y, p.polygon, bounds, _partSegHit);
    if (seg && seg.t < bestT) {
      bestT = seg.t;
      hitX = seg.hitX;
      hitY = seg.hitY;
      hitNx = seg.nx;
      hitNy = seg.ny;
      hitPen = radius;
      hitWalkable = !!seg.walkable;
      found = true;
      continue;
    }

    if (!found) {
      const circ = resolveCircleVsClosedPolygon(x, y, radius, p.polygon, bounds, _partPolyHit);
      if (circ) {
        hitX = circ.hitX;
        hitY = circ.hitY;
        hitNx = circ.nx;
        hitNy = circ.ny;
        hitPen = circ.pen;
        hitWalkable = !!circ.walkable;
        found = true;
      }
    }
  }

  if (!found) return null;
  out.hit = true;
  out.t = bestT === Infinity ? 1 : bestT;
  out.x = hitX;
  out.y = hitY;
  out.hitX = hitX;
  out.hitY = hitY;
  out.nx = hitNx;
  out.ny = hitNy;
  out.pen = hitPen;
  out.walkable = hitWalkable;
  return out;
}

/**
 * Wyszukanie powierzchni do ladowania (platformy lub ziemia).
 * Dla zamknietych wielokatow (isClosedPolygon) uzywa wylacznie prawdziwych chodzonych krawedzi
 * (getPolygonWalkableSurfaceInfoAtX) - NIGDY gornej krawedzi AABB (obs.y).
 */
export function findPlatformLandingY(x, prevY, currentY, groundY = 500, obstaclesList = null) {
  const isA3 = (typeof window !== 'undefined' && (window.activeArenaId === 'arena-3' || window.activeArenaId === 'ARENA_3'));
  const isNoFlatGround = (typeof window !== 'undefined' && (
    window.activeArenaId === 'arena-1' || window.activeArenaId === 'ARENA_1' ||
    window.activeArenaId === 'arena-2' || window.activeArenaId === 'ARENA_2' ||
    window.activeArenaId === 'arena-4' || window.activeArenaId === 'ARENA_4'
  ));
  let bestFloorY = Infinity;

  if (isA3 && typeof window !== 'undefined' && typeof window.getRiverbankGroundY === 'function') {
    bestFloorY = window.getRiverbankGroundY(x);
  } else if (!isNoFlatGround && groundY < 1500) {
    const hasGround = (typeof window !== 'undefined' && typeof window.isGroundAt === 'function')
      ? window.isGroundAt(x, 0)
      : true;
    if (hasGround) {
      bestFloorY = groundY;
    }
  }

  if (obstaclesList && Array.isArray(obstaclesList)) {
    for (let i = 0; i < obstaclesList.length; i++) {
      const obs = obstaclesList[i];
      if (!obs || obs.destroyed || obs.isDestroyed || obs.intact === false || obs.solid === false || obs.isPlatform === false) continue;
      if (isA3 && (obs.id === 'ground_left' || obs.id === 'ground_right' || obs.id === 'riverbank_left_oval' || obs.id === 'riverbank_right_oval' || obs.id === 'world_boundary_left' || obs.id === 'world_boundary_right')) continue;

      if (obs.isClosedPolygon || (Array.isArray(obs.polygon) && obs.polygon.length >= 3)) {
        if (Array.isArray(obs.polygon) && obs.polygon.length >= 3) {
          const b = obs._polyBounds;
          if (b && (x < b.minX - 4 || x > b.maxX + 4)) continue;
          const info = getPolygonWalkableSurfaceInfoAtX(obs.polygon, x);
          if (info && prevY <= info.surfaceY + 8 && currentY >= info.surfaceY - 6 && info.surfaceY < bestFloorY) {
            bestFloorY = info.surfaceY;
          }
        }
        continue;
      }

      if (obs.isWall || typeof obs.x !== 'number' || typeof obs.w !== 'number') continue;

      if (x >= obs.x - 4 && x <= obs.x + obs.w + 4) {
        let topY = obs.y;
        if (topY === undefined) {
          if (typeof obs.relY === 'number') {
            topY = groundY - obs.relY;
          } else if (obs.anchor === 'bottom' && typeof obs.h === 'number') {
            topY = groundY - obs.h;
          } else {
            continue;
          }
        }

        if (obs.surfacePoints && Array.isArray(obs.surfacePoints) && obs.surfacePoints.length >= 2) {
          const p0 = obs.surfacePoints[0];
          const p1 = obs.surfacePoints[1];
          const minPx = Math.min(p0.x, p1.x);
          const maxPx = Math.max(p0.x, p1.x);
          if (x >= minPx && x <= maxPx) {
            const dx = p1.x - p0.x;
            const t = dx !== 0 ? (x - p0.x) / dx : 0;
            topY = p0.y + t * (p1.y - p0.y);
          }
        } else if (obs.type === 'metal_ramp_left') {
          const t = Math.max(0, Math.min(1, (x - obs.x) / obs.w));
          topY = topY + t * obs.h;
        } else if (obs.type === 'metal_ramp_right') {
          const t = Math.max(0, Math.min(1, (x - obs.x) / obs.w));
          topY = topY + (1 - t) * obs.h;
        }

        if (prevY <= topY + 8 && currentY >= topY - 6 && topY < bestFloorY) {
          bestFloorY = topY;
        }
      }
    }
  }

  return bestFloorY;
}

/**
 * Wykrywanie przeciecia promienia szrapnela z platforma, wielokatem lub podlozem.
 * Zamkniete wielokaty (isClosedPolygon) sa sprawdzane wylacznie po rzeczywistych krawedziach.
 */
export function checkShrapnelRayHit(x1, y1, x2, y2, groundY = 500, platforms = null) {
  const isNoFlatGround = (typeof window !== 'undefined' && (
    window.activeArenaId === 'arena-1' || window.activeArenaId === 'ARENA_1' ||
    window.activeArenaId === 'arena-2' || window.activeArenaId === 'ARENA_2' ||
    window.activeArenaId === 'arena-4' || window.activeArenaId === 'ARENA_4'
  ));
  const hasGround = !isNoFlatGround && (groundY < 1500) && (
    typeof window !== 'undefined' && typeof window.isGroundAt === 'function'
      ? window.isGroundAt(x2, 4)
      : true
  );

  // 1. Przeciecie z podlozem (tylko na mapach ze stalym gruntem)
  if (hasGround && y1 < groundY && y2 >= groundY) {
    const t = (groundY - y1) / (y2 - y1);
    _shrapnelHit.x = x1 + (x2 - x1) * t;
    _shrapnelHit.y = groundY;
    _shrapnelHit.nx = 0;
    _shrapnelHit.ny = -1;
    return _shrapnelHit;
  }

  // 2. Przeciecie z platformami i zamknietymi wielokatami
  if (platforms && Array.isArray(platforms)) {
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      if (!p || p.destroyed || p.isDestroyed || p.intact === false || p.solid === false) continue;

      if (p.isClosedPolygon || (Array.isArray(p.polygon) && p.polygon.length >= 3)) {
        if (Array.isArray(p.polygon) && p.polygon.length >= 3) {
          const ph = intersectSegmentWithClosedPolygon(x1, y1, x2, y2, p.polygon, p._polyBounds || null, _partSegHit);
          if (ph) {
            _shrapnelHit.x = ph.hitX;
            _shrapnelHit.y = ph.hitY;
            _shrapnelHit.nx = ph.nx;
            _shrapnelHit.ny = ph.ny;
            return _shrapnelHit;
          }
        }
        continue;
      }

      if (typeof p.x !== 'number' || typeof p.w !== 'number') continue;
      const topY = (p.y !== undefined) ? p.y : (groundY - (p.relY || 0));
      const thick = p.thickness || p.h || 20;
      const bottomY = topY + thick;
      const left = p.x;
      const right = p.x + p.w;

      if (Math.min(x1, x2) > right || Math.max(x1, x2) < left || Math.min(y1, y2) > bottomY || Math.max(y1, y2) < topY) continue;
      if (y1 <= topY && y2 >= topY) {
        const hitX = x1 + (x2 - x1) * ((topY - y1) / (y2 - y1));
        if (hitX >= left && hitX <= right) {
          _shrapnelHit.x = hitX; _shrapnelHit.y = topY; _shrapnelHit.nx = 0; _shrapnelHit.ny = -1;
          return _shrapnelHit;
        }
      }
      if (y1 >= bottomY && y2 <= bottomY) {
        const hitX = x1 + (x2 - x1) * ((bottomY - y1) / (y2 - y1));
        if (hitX >= left && hitX <= right) {
          _shrapnelHit.x = hitX; _shrapnelHit.y = bottomY; _shrapnelHit.nx = 0; _shrapnelHit.ny = 1;
          return _shrapnelHit;
        }
      }
      if (x1 <= left && x2 >= left) {
        const hitY = y1 + (y2 - y1) * ((left - x1) / (x2 - x1));
        if (hitY >= topY && hitY <= bottomY) {
          _shrapnelHit.x = left; _shrapnelHit.y = hitY; _shrapnelHit.nx = -1; _shrapnelHit.ny = 0;
          return _shrapnelHit;
        }
      }
      if (x1 >= right && x2 <= right) {
        const hitY = y1 + (y2 - y1) * ((right - x1) / (x2 - x1));
        if (hitY >= topY && hitY <= bottomY) {
          _shrapnelHit.x = right; _shrapnelHit.y = hitY; _shrapnelHit.nx = 1; _shrapnelHit.ny = 0;
          return _shrapnelHit;
        }
      }
    }
  }

  return null;
}
