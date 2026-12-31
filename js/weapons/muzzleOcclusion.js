// =========================================================================
// WEAPONS/MUZZLEOCCLUSION.JS - DETEKCJA PRZESLONIECIA LUFY I COFANIE BRONI
// Zero-alloc modul wspolny dla broni palnej, miotacza, RPG i rzutow.
// =========================================================================

import { intersectSegmentWithClosedPolygon } from '../obstacles/polygonCollision.js';
import { normalizeObstacleType } from '../obstacles/palette.js';

let _sources = null;
export function registerOcclusionSources(sources) {
  _sources = sources;
}

const _polyBounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
const _polyHit = { hit: false, t: 0, x: 0, y: 0, hitX: 0, hitY: 0, nx: 0, ny: 0, edgeIndex: -1, walkable: false };
const _candHit = { hit: false, t: 0, x: 0, y: 0, nx: 0, ny: 0 };
const _traceHit = { hit: false, t: 0, x: 0, y: 0, nx: 0, ny: 0 };
const _applyOcc = {
  blocked: false, pullback: 0, tuckAngle: 0,
  safeX: 0, safeY: 0, hitX: 0, hitY: 0, nx: 0, ny: 0,
  hitDist: 0, barrelLen: 0, originX: 0, originY: 0
};
const _defaultOut = {
  blocked: false, pullback: 0, tuckAngle: 0,
  safeX: 0, safeY: 0, hitX: 0, hitY: 0, nx: 0, ny: 0,
  hitDist: 0, barrelLen: 0, originX: 0, originY: 0
};
const _throwOut = { x: 0, y: 0, blocked: false };
const _crosshairRayHit = { hit: false, t: 0, x: 0, y: 0, nx: 0, ny: 0 };
const _crosshairBestHit = { hit: false, t: 0, x: 0, y: 0, nx: 0, ny: 0 };
const _crosshairDefaultOut = {
  blocked: false, x: 0, y: 0, dist: 0, nx: 0, ny: 0, dangerClose: false,
  originX: 0, originY: 0
};

function segmentAABBNoAlloc(x1, y1, x2, y2, left, top, right, bottom, out) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (x1 >= left && x1 <= right && y1 >= top && y1 <= bottom) {
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    out.hit = true;
    out.t = 0;
    out.x = x1;
    out.y = y1;
    out.nx = -dx / len;
    out.ny = -dy / len;
    return true;
  }

  let t0 = 0.0;
  let t1 = 1.0;
  let hitNx = 0;
  let hitNy = -1;

  for (let k = 0; k < 4; k++) {
    let p, q, nx, ny;
    if (k === 0) { p = -dx; q = x1 - left; nx = -1; ny = 0; }
    else if (k === 1) { p = dx; q = right - x1; nx = 1; ny = 0; }
    else if (k === 2) { p = -dy; q = y1 - top; nx = 0; ny = -1; }
    else { p = dy; q = bottom - y1; nx = 0; ny = 1; }

    if (p === 0) {
      if (q < 0) return false;
    } else {
      const t = q / p;
      if (p < 0) {
        if (t > t1) return false;
        if (t > t0) {
          t0 = t;
          hitNx = nx;
          hitNy = ny;
        }
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }

  if (t0 <= t1) {
    out.hit = true;
    out.t = t0;
    out.x = x1 + dx * t0;
    out.y = y1 + dy * t0;
    out.nx = hitNx;
    out.ny = hitNy;
    return true;
  }
  return false;
}

function segmentSegmentNoAlloc(x1, y1, x2, y2, sx1, sy1, sx2, sy2, out) {
  const d1x = x2 - x1;
  const d1y = y2 - y1;
  const d2x = sx2 - sx1;
  const d2y = sy2 - sy1;
  const denom = d1x * d2y - d1y * d2x;
  if (Math.abs(denom) < 0.0001) return false;

  const u = ((sx1 - x1) * d2y - (sy1 - y1) * d2x) / denom;
  const v = ((sx1 - x1) * d1y - (sy1 - y1) * d1x) / denom;
  if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
    const len = Math.sqrt(d2x * d2x + d2y * d2y) || 1;
    let nx = -d2y / len;
    let ny = d2x / len;
    if (nx * d1x + ny * d1y > 0) {
      nx = -nx;
      ny = -ny;
    }
    out.hit = true;
    out.t = u;
    out.x = x1 + d1x * u;
    out.y = y1 + d1y * u;
    out.nx = nx;
    out.ny = ny;
    return true;
  }
  return false;
}

function recordClosest(best, cand) {
  if (!cand.hit) return;
  if (!best.hit || cand.t < best.t) {
    best.hit = true;
    best.t = cand.t;
    best.x = cand.x;
    best.y = cand.y;
    best.nx = cand.nx;
    best.ny = cand.ny;
  }
}

function traceWallSegmentNoAlloc(x1, y1, x2, y2, groundY, extraObstacles, out) {
  out.hit = false;
  out.t = Infinity;
  out.x = x2;
  out.y = y2;
  out.nx = 0;
  out.ny = 0;

  const rayMinX = (x1 < x2 ? x1 : x2) - 4;
  const rayMaxX = (x1 > x2 ? x1 : x2) + 4;
  const rayMinY = (y1 < y2 ? y1 : y2) - 4;
  const rayMaxY = (y1 > y2 ? y1 : y2) + 4;

  const platforms = _sources ? _sources.getArenaPlatforms() : null;
  const barricades = _sources ? _sources.getGroundBarricades() : null;
  const defaultObstacles = _sources ? _sources.getObstacles() : null;
  const custObs = _sources ? _sources.getCustomObstacles() : null;
  const curArenaId = _sources ? _sources.getActiveArenaId() : '';

  if (Array.isArray(platforms)) {
    for (let i = 0; i < platforms.length; i++) {
      const plat = platforms[i];
      if (!plat || plat.intact === false || plat.destroyed) continue;
      if (plat.ignoreProjectiles || plat.passThroughBullets || plat.isVine || plat.type === 'water') continue;
      const isDestructibleBlock = !!(plat.isBridgeBlock || plat.isRampBlock || plat.isCanopyBlock || plat.isSniperSlab || plat.isTowerBlock || plat.isA5Block);
      if (plat.blocksBullets === false && !isDestructibleBlock) continue;
      if (plat.solid === false && plat.blocksBullets !== true) continue;
      if (plat.oneWay && plat.blocksBullets !== true) continue;

      let pMinX, pMaxX, pMinY, pMaxY;
      if (plat._minX !== undefined) {
        pMinX = plat._minX;
        pMaxX = plat._maxX;
        pMinY = plat._minY;
        pMaxY = plat._maxY;
      } else if (Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
        pMinX = Infinity; pMaxX = -Infinity; pMinY = Infinity; pMaxY = -Infinity;
        for (let pi = 0; pi < plat.polygon.length; pi++) {
          const pt = plat.polygon[pi];
          if (pt.x < pMinX) pMinX = pt.x;
          if (pt.x > pMaxX) pMaxX = pt.x;
          if (pt.y < pMinY) pMinY = pt.y;
          if (pt.y > pMaxY) pMaxY = pt.y;
        }
      } else {
        pMinX = plat.x !== undefined ? plat.x : 0;
        pMaxX = pMinX + (plat.w || 0);
        const py = plat.y !== undefined ? plat.y : (plat.relY !== undefined ? groundY - plat.relY : 0);
        pMinY = plat.startY !== undefined ? (py < plat.startY ? py : plat.startY) : py;
        const baseMaxY = py + (plat.h || plat.thickness || 20);
        pMaxY = plat.endY !== undefined ? (baseMaxY > plat.endY + 20 ? baseMaxY : plat.endY + 20) : baseMaxY;
      }

      if (rayMaxX < pMinX || rayMinX > pMaxX || rayMaxY < pMinY || rayMinY > pMaxY) continue;

      if (plat.isClosedPolygon || (Array.isArray(plat.polygon) && plat.polygon.length >= 3)) {
        let bounds = plat._polyBounds;
        if (!bounds) {
          _polyBounds.minX = pMinX;
          _polyBounds.maxX = pMaxX;
          _polyBounds.minY = pMinY;
          _polyBounds.maxY = pMaxY;
          bounds = _polyBounds;
        }
        const ph = intersectSegmentWithClosedPolygon(x1, y1, x2, y2, plat.polygon, bounds, _polyHit);
        if (ph && ph.hit) {
          _candHit.hit = true;
          _candHit.t = ph.t;
          _candHit.x = ph.x;
          _candHit.y = ph.y;
          _candHit.nx = ph.nx;
          _candHit.ny = ph.ny;
          recordClosest(out, _candHit);
        }
        continue;
      }

      if (plat.isSlope || plat.type === 'ramp') {
        const topY1 = plat.startY !== undefined ? plat.startY : (plat.startRelY !== undefined ? groundY - plat.startRelY : plat.y);
        const topY2 = plat.endY !== undefined ? plat.endY : (plat.endRelY !== undefined ? groundY - plat.endRelY : plat.y);
        if (segmentSegmentNoAlloc(x1, y1, x2, y2, plat.x, topY1, plat.x + plat.w, topY2, _candHit)) {
          recordClosest(out, _candHit);
        }
        if (plat.solid) {
          const thick = plat.thickness || 18;
          const botY1 = plat.fillToGround ? (Math.max(topY1, topY2) + (plat.h || 20)) : (topY1 + thick);
          const botY2 = plat.fillToGround ? botY1 : (topY2 + thick);
          if (segmentSegmentNoAlloc(x1, y1, x2, y2, plat.x, botY1, plat.x + plat.w, botY2, _candHit)) recordClosest(out, _candHit);
          if (segmentSegmentNoAlloc(x1, y1, x2, y2, plat.x, topY1, plat.x, botY1, _candHit)) recordClosest(out, _candHit);
          if (segmentSegmentNoAlloc(x1, y1, x2, y2, plat.x + plat.w, topY2, plat.x + plat.w, botY2, _candHit)) recordClosest(out, _candHit);
        }
        continue;
      }

      if (plat.type === 'catwalk') {
        if (!plat.isTowerDeck && !plat.isSkywalk && !plat.isLadder && !plat.isRavineDeck && !plat.isRavineRoof && !plat.isTunnelFloor) {
          const topY = plat.y !== undefined ? plat.y : (groundY - (plat.relY || 0));
          const thick = plat.thickness || plat.h || 14;
          if (segmentAABBNoAlloc(x1, y1, x2, y2, plat.x, topY, plat.x + plat.w, topY + thick, _candHit)) {
            recordClosest(out, _candHit);
          }
        }
        continue;
      }

      const topY = plat.y !== undefined ? plat.y : (plat.relY !== undefined ? groundY - plat.relY : null);
      if (topY !== null) {
        const thick = plat.h || plat.thickness || 20;
        if (segmentAABBNoAlloc(x1, y1, x2, y2, plat.x, topY, plat.x + (plat.w || 0), topY + thick, _candHit)) {
          recordClosest(out, _candHit);
        }
      }
    }
  }

  if (Array.isArray(barricades)) {
    for (let i = 0; i < barricades.length; i++) {
      const bar = barricades[i];
      if (!bar) continue;
      const bType = normalizeObstacleType(bar.type);
      if (bType === 'sandbags' || bType === 'ammo_depot') {
        if (segmentAABBNoAlloc(x1, y1, x2, y2, bar.x, groundY - bar.h, bar.x + bar.w, groundY, _candHit)) {
          recordClosest(out, _candHit);
        }
      }
    }
  }

  const obsList = extraObstacles || defaultObstacles;
  if (Array.isArray(obsList)) {
    for (let i = 0; i < obsList.length; i++) {
      const obs = obsList[i];
      if (!obs) continue;
      const oType = normalizeObstacleType(obs.type);
      if (oType === 'sandbags' || oType === 'ammo_depot') {
        if (segmentAABBNoAlloc(x1, y1, x2, y2, obs.x, groundY - obs.h, obs.x + obs.w, groundY, _candHit)) {
          recordClosest(out, _candHit);
        }
      } else if (obs.solid || (obs.w && obs.h)) {
        const left = obs.x !== undefined ? obs.x : 0;
        const top = obs.y !== undefined ? obs.y : (groundY - (obs.relY || obs.h || 40));
        const bottom = obs.y !== undefined ? (obs.y + (obs.h || 40)) : groundY;
        if (segmentAABBNoAlloc(x1, y1, x2, y2, left, top, left + (obs.w || 40), bottom, _candHit)) {
          recordClosest(out, _candHit);
        }
      }
    }
  }

  if (Array.isArray(custObs)) {
    for (let i = 0; i < custObs.length; i++) {
      const obs = custObs[i];
      if (!obs || obs.team || obs.holeCx !== undefined || obs.id?.startsWith('goal') || obs.type === 'goal') continue;
      if (obs.type === 'barbed_wire' || obs.type === 'gravity_lift' || obs.type === 'speed_booster_pad') continue;
      if (obs.type === 'explosive_barrel' && (obs.exploded || (typeof obs.hp === 'number' && obs.hp <= 0))) continue;
      const ox = obs.x !== undefined ? obs.x : 0;
      const ow = obs.w || obs.size || 40;
      const oy = obs.y !== undefined ? obs.y : (groundY - (obs.relY || 0));
      const oh = obs.h || obs.size || 40;
      if (rayMaxX < ox || rayMinX > ox + ow || rayMaxY < oy || rayMinY > oy + oh) continue;
      if (segmentAABBNoAlloc(x1, y1, x2, y2, ox, oy, ox + ow, oy + oh, _candHit)) {
        recordClosest(out, _candHit);
      }
    }
  }

  const isA3 = (curArenaId === 'ARENA_3' || curArenaId === 'arena-3' || curArenaId === 'ARENA_FOUNDRY');
  if (isA3 && typeof window !== 'undefined' && window.ARENA_3_TOWER_PILLARS) {
    const pillars = window.ARENA_3_TOWER_PILLARS;
    for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
      const pillar = sideIdx === 0 ? pillars.left : pillars.right;
      if (!pillar || !pillar.intact) continue;
      if (segmentAABBNoAlloc(x1, y1, x2, y2, pillar.stemX - 4, pillar.topY + 22, pillar.stemX + pillar.w + 4, pillar.baseY, _candHit)) {
        recordClosest(out, _candHit);
      }
    }
  }

  return out.hit;
}

function resolveSafeOrigin(shooter, shoulderX, shoulderY, out) {
  let ox = shoulderX;
  let oy = shoulderY;
  if (shooter && typeof shooter.x === 'number' && typeof shooter.y === 'number') {
    const sw = shooter.w || 24;
    const sh = shooter.isProne ? (shooter.hitboxHeight || 26) : (shooter.h || 70);
    if (sw > 4) ox = Math.max(shooter.x + 2, Math.min(shooter.x + sw - 2, shoulderX));
    if (sh > 8) oy = Math.max(shooter.y + 4, Math.min(shooter.y + sh - 4, shoulderY));
  }
  out.originX = ox;
  out.originY = oy;
}

export function computeMuzzleOcclusion(shooter, shoulderX, shoulderY, muzzleX, muzzleY, aimAngle, out = _defaultOut, extraObstacles = null) {
  resolveSafeOrigin(shooter, shoulderX, shoulderY, out);
  const ox = out.originX;
  const oy = out.originY;

  out.blocked = false;
  out.pullback = 0;
  out.tuckAngle = 0;
  out.safeX = muzzleX;
  out.safeY = muzzleY;
  out.hitX = muzzleX;
  out.hitY = muzzleY;
  out.nx = 0;
  out.ny = 0;
  out.hitDist = 0;

  const dx = muzzleX - ox;
  const dy = muzzleY - oy;
  const barrelLen = Math.sqrt(dx * dx + dy * dy);
  out.barrelLen = barrelLen;
  if (barrelLen < 0.001) return out;

  const effectiveGroundY = (typeof shooter?.groundY === 'number' && shooter.groundY > 0) ? shooter.groundY : 1200;
  if (traceWallSegmentNoAlloc(ox, oy, muzzleX, muzzleY, effectiveGroundY, extraObstacles, _traceHit)) {
    const hitDist = _traceHit.t * barrelLen;
    out.blocked = true;
    out.hitX = _traceHit.x;
    out.hitY = _traceHit.y;
    out.nx = _traceHit.nx;
    out.ny = _traceHit.ny;
    out.hitDist = hitDist;

    const rawPullback = Math.max(0, (barrelLen - hitDist) + 4);
    out.pullback = Math.min(rawPullback, barrelLen * 0.65);

    if (hitDist < barrelLen * 0.35) {
      const thresh = Math.max(1, barrelLen * 0.35);
      const tuckRatio = Math.max(0, Math.min(1, (thresh - hitDist) / thresh));
      out.tuckAngle = -0.45 * tuckRatio;
    }

    const safeDist = Math.max(0, hitDist - 3.5);
    const invLen = 1 / barrelLen;
    out.safeX = ox + dx * invLen * safeDist;
    out.safeY = oy + dy * invLen * safeDist;
  }
  return out;
}

export function updateWeaponWallPullback(entity, targetPullback, targetTuckAngle, dt = 1 / 60) {
  if (!entity) return;
  const prevPb = entity._wallPullback || 0;
  const prevTk = entity._wallTuckAngle || 0;
  const alpha = Math.min(1, dt / 0.10);

  if (targetPullback >= prevPb) {
    entity._wallPullback = targetPullback;
  } else {
    const nextPb = prevPb + (targetPullback - prevPb) * alpha;
    entity._wallPullback = nextPb < 0.15 && targetPullback === 0 ? 0 : nextPb;
  }

  if (Math.abs(targetTuckAngle) >= Math.abs(prevTk)) {
    entity._wallTuckAngle = targetTuckAngle;
  } else {
    const nextTk = prevTk + (targetTuckAngle - prevTk) * alpha;
    entity._wallTuckAngle = Math.abs(nextTk) < 0.004 && targetTuckAngle === 0 ? 0 : nextTk;
  }
}

export function applyWeaponWallPullback(entity, shoulderX, shoulderY, pivotX, pivotY, localAngle, charFacing, barrelLen, barrelOffsetY, out) {
  if (!entity || entity._isCreatorPreview || entity.isDead) {
    out.pivotX = pivotX;
    out.pivotY = pivotY;
    out.angle = localAngle;
    out.pullback = 0;
    out.tuckAngle = 0;
    out.blocked = false;
    return out;
  }

  const c = Math.cos(localAngle);
  const s = Math.sin(localAngle);
  const mx = pivotX + (c * barrelLen - s * barrelOffsetY) * charFacing;
  const my = pivotY + (s * barrelLen + c * barrelOffsetY);
  const worldAim = Math.atan2(s, c * charFacing);

  computeMuzzleOcclusion(entity, shoulderX, shoulderY, mx, my, worldAim, _applyOcc);
  updateWeaponWallPullback(entity, _applyOcc.pullback, _applyOcc.tuckAngle, 1 / 60);

  const pb = entity._wallPullback || 0;
  const tk = entity._wallTuckAngle || 0;
  out.pivotX = pivotX - c * pb * charFacing;
  out.pivotY = pivotY - s * pb;
  out.angle = localAngle + tk;
  out.pullback = pb;
  out.tuckAngle = tk;
  out.blocked = _applyOcc.blocked;
  return out;
}

export function clampThrowOrigin(shooter, originX, originY, targetHandX, targetHandY, out = _throwOut) {
  const angle = Math.atan2(targetHandY - originY, targetHandX - originX);
  computeMuzzleOcclusion(shooter, originX, originY, targetHandX, targetHandY, angle, _applyOcc);
  if (_applyOcc.blocked) {
    out.x = _applyOcc.safeX;
    out.y = _applyOcc.safeY;
    out.blocked = true;
  } else {
    out.x = targetHandX;
    out.y = targetHandY;
    out.blocked = false;
  }
  return out;
}

/**
 * Bezalokacyjny raycast celownika wzdluz linii strzalu od bezpiecznego barku do (rawTargetX, rawTargetY).
 * Dla RPG (opts.clearanceRadius > 0) wykonuje 3 rownolegle raycasty (os + krawedzie ±clearanceRadius)
 * i wybiera najblizsze trafienie, aby celownik zatrzymywal sie na krawedzi rury/kolanka.
 * NIGDY nie mutuje stanu sterowania strzelca (aimAngle, aimX, aimY).
 */
export function computeCrosshairAimHit(shooter, rawTargetX, rawTargetY, opts = null, out = _crosshairDefaultOut) {
  const hasOriginOpts = !!(opts && typeof opts.originX === 'number' && typeof opts.originY === 'number');
  const rawOx = hasOriginOpts
    ? opts.originX
    : ((shooter && typeof shooter.x === 'number') ? shooter.x + (shooter.w || 24) * 0.5 : rawTargetX);
  const rawOy = hasOriginOpts
    ? opts.originY
    : ((shooter && typeof shooter.y === 'number')
      ? shooter.y + (shooter.isProne ? (shooter.hitboxHeight || 26) * 0.45 : (shooter.h || 70) * 0.35)
      : rawTargetY);

  resolveSafeOrigin(shooter, rawOx, rawOy, out);
  const ox = out.originX;
  const oy = out.originY;

  out.blocked = false;
  out.x = rawTargetX;
  out.y = rawTargetY;
  out.dist = 0;
  out.nx = 0;
  out.ny = 0;
  out.dangerClose = false;

  if (typeof rawTargetX !== 'number' || typeof rawTargetY !== 'number' || isNaN(rawTargetX) || isNaN(rawTargetY)) {
    return out;
  }

  const dx = rawTargetX - ox;
  const dy = rawTargetY - oy;
  const maxDist = Math.sqrt(dx * dx + dy * dy);
  out.dist = maxDist;
  if (maxDist < 0.001) return out;

  const effectiveGroundY = (opts && typeof opts.groundY === 'number' && opts.groundY > 0)
    ? opts.groundY
    : ((typeof shooter?.groundY === 'number' && shooter.groundY > 0) ? shooter.groundY : 1200);
  const extraObstacles = (opts && opts.extraObstacles) ? opts.extraObstacles : null;
  const clearanceRadius = (opts && typeof opts.clearanceRadius === 'number' && opts.clearanceRadius > 0)
    ? opts.clearanceRadius
    : 0;
  const rpgSelfBlastRadius = (opts && typeof opts.rpgSelfBlastRadius === 'number' && opts.rpgSelfBlastRadius > 0)
    ? opts.rpgSelfBlastRadius
    : 0;

  _crosshairBestHit.hit = false;
  _crosshairBestHit.t = Infinity;
  _crosshairBestHit.x = rawTargetX;
  _crosshairBestHit.y = rawTargetY;
  _crosshairBestHit.nx = 0;
  _crosshairBestHit.ny = 0;

  if (traceWallSegmentNoAlloc(ox, oy, rawTargetX, rawTargetY, effectiveGroundY, extraObstacles, _crosshairRayHit)) {
    recordClosest(_crosshairBestHit, _crosshairRayHit);
  }

  if (clearanceRadius > 0) {
    const invLen = 1 / maxDist;
    const offX = (-dy * invLen) * clearanceRadius;
    const offY = (dx * invLen) * clearanceRadius;

    if (traceWallSegmentNoAlloc(ox + offX, oy + offY, rawTargetX + offX, rawTargetY + offY, effectiveGroundY, extraObstacles, _crosshairRayHit)) {
      recordClosest(_crosshairBestHit, _crosshairRayHit);
    }
    if (traceWallSegmentNoAlloc(ox - offX, oy - offY, rawTargetX - offX, rawTargetY - offY, effectiveGroundY, extraObstacles, _crosshairRayHit)) {
      recordClosest(_crosshairBestHit, _crosshairRayHit);
    }
  }

  if (_crosshairBestHit.hit) {
    const clampedT = _crosshairBestHit.t < 0 ? 0 : (_crosshairBestHit.t > 1 ? 1 : _crosshairBestHit.t);
    const hitDist = clampedT * maxDist;
    out.blocked = true;
    out.x = ox + dx * clampedT;
    out.y = oy + dy * clampedT;
    out.dist = hitDist;
    out.nx = _crosshairBestHit.nx;
    out.ny = _crosshairBestHit.ny;
    out.dangerClose = (rpgSelfBlastRadius > 0 && hitDist <= rpgSelfBlastRadius);
  }

  return out;
}

const _DEG_TO_RAD = Math.PI / 180;
const _MAX_TURBO_DIVE_RAD = 168 * _DEG_TO_RAD;
const _rotLocalHit = { t: 0, lx: 0, ly: 0 };
const _rollHitPose = {
  dir: 1,
  angle: 0,
  hipBack: 0,
  hipDropY: 0,
  legTuck: 0,
  headOffsetY: 0,
  pivotOffsetY: 20.0
};

function clamp01Local(v) {
  return v <= 0 ? 0 : (v >= 1 ? 1 : v);
}

function segProgLocal(t, a, b) {
  return clamp01Local((t - a) / (b - a));
}

function smoothstepLocal(u) {
  return u * u * (3 - 2 * u);
}

function lerpLocal(a, b, t) {
  return a + (b - a) * t;
}

function readRollHitboxPose(ch, out) {
  const dir = (ch.rollDir && ch.rollDir < 0) ? -1 : 1;
  const stage = (ch.rollStage === 'DIVE' || ch.rollStage === 'ROLL')
    ? ch.rollStage
    : ((ch.rollProgress || 0) < 0.28 ? 'DIVE' : 'ROLL');
  let angleDeg = 0;
  let hipDropY = 0;
  let hipBack = 0;
  let legTuck = 0;
  let headOffsetY = 0;
  let pivotOffsetY = 20.0;

  if (stage === 'DIVE') {
    const diveT = clamp01Local(ch.rollProgress !== undefined ? (ch.rollProgress / 0.28) : ((ch.rollStageFrames || 0) / 14));
    if (diveT <= 0.58) {
      const uLin = segProgLocal(diveT, 0.0, 0.58);
      const u = smoothstepLocal(uLin);
      angleDeg = lerpLocal(0, 62, uLin * 0.40 + u * 0.60);
      hipDropY = lerpLocal(0, -2.0, u);
      hipBack = lerpLocal(0, -3.0, u);
      legTuck = 0.0;
      headOffsetY = lerpLocal(0, 1.2, u);
      pivotOffsetY = lerpLocal(20.0, 18.8, u);
    } else {
      const uLin = segProgLocal(diveT, 0.58, 1.0);
      const u = smoothstepLocal(uLin);
      angleDeg = lerpLocal(62, 88, uLin * 0.45 + u * 0.55);
      hipDropY = lerpLocal(-2.0, 12.0, u);
      hipBack = lerpLocal(-3.0, -6.0, u);
      legTuck = lerpLocal(0.0, 0.28, u);
      headOffsetY = lerpLocal(1.2, 2.6, u);
      pivotOffsetY = lerpLocal(18.8, 17.4, u);
    }
  } else {
    const groundT = clamp01Local(((ch.rollProgress !== undefined ? ch.rollProgress : 0.28) - 0.28) / 0.72);
    const useEntry = Boolean(ch._rollHasEntryPose && !ch._rollStartedOnGround);
    const startAngle = useEntry ? ch._rollEntryAngle : (ch._rollStartedOnGround ? 0 : 88);
    const startHipDrop = useEntry ? ch._rollEntryHipDrop : (ch._rollStartedOnGround ? 0 : 12.0);
    const startHipBack = useEntry ? ch._rollEntryHipBack : (ch._rollStartedOnGround ? 0 : -6.0);
    const startLegTuck = useEntry ? ch._rollEntryLegTuck : (ch._rollStartedOnGround ? 0 : 0.28);
    const startHeadOff = useEntry ? ch._rollEntryHeadOffsetY : (ch._rollStartedOnGround ? 0 : 2.6);
    const startPivotY = useEntry ? ch._rollEntryPivotOffsetY : (ch._rollStartedOnGround ? 20.0 : 17.4);

    if (groundT <= 0.34) {
      const uLin = segProgLocal(groundT, 0.0, 0.34);
      const u = smoothstepLocal(uLin);
      angleDeg = lerpLocal(startAngle, 195, uLin * 0.45 + u * 0.55);
      hipDropY = lerpLocal(startHipDrop, 36.0, u);
      hipBack = lerpLocal(startHipBack, -10.5, u);
      legTuck = lerpLocal(startLegTuck, 1.0, u);
      headOffsetY = lerpLocal(startHeadOff, 4.6, u);
      pivotOffsetY = lerpLocal(startPivotY, 15.5, u);
    } else if (groundT <= 0.66) {
      const u = segProgLocal(groundT, 0.34, 0.66);
      const uEase = smoothstepLocal(u);
      const crest = Math.sin(u * Math.PI);
      angleDeg = lerpLocal(195, 310, u * 0.80 + uEase * 0.20);
      hipDropY = 36 + crest * 1.5;
      hipBack = -10.5 - crest * 0.8;
      legTuck = 1.0;
      headOffsetY = 4.6 + crest * 0.6;
      pivotOffsetY = 15.5 + u * 0.5;
    } else if (groundT <= 0.86) {
      const uLin = segProgLocal(groundT, 0.66, 0.86);
      const u = smoothstepLocal(uLin);
      angleDeg = lerpLocal(310, 355, uLin * 0.45 + u * 0.55);
      hipDropY = lerpLocal(36, 14, u);
      hipBack = lerpLocal(-10.5, -2.5, u);
      legTuck = lerpLocal(1.0, 0.25, u);
      headOffsetY = lerpLocal(4.6, 1.2, u);
      pivotOffsetY = lerpLocal(16.0, 18.5, u);
    } else {
      const uLin = segProgLocal(groundT, 0.86, 1.0);
      const u = smoothstepLocal(uLin);
      angleDeg = lerpLocal(355, 360, uLin * 0.5 + u * 0.5);
      hipDropY = lerpLocal(14, 0, u);
      hipBack = lerpLocal(-2.5, 0, u);
      legTuck = lerpLocal(0.25, 0.0, u);
      headOffsetY = lerpLocal(1.2, 0.0, u);
      pivotOffsetY = lerpLocal(18.5, 20.0, u);
    }
  }

  out.dir = dir;
  out.angle = angleDeg === 0 ? 0 : (dir * angleDeg * _DEG_TO_RAD);
  out.hipBack = dir * hipBack;
  out.hipDropY = hipDropY;
  out.legTuck = legTuck;
  out.headOffsetY = headOffsetY;
  out.pivotOffsetY = pivotOffsetY;
}

function readTurboBodyAngleNoAlloc(ch) {
  if (!ch || ch.isRolling || ch.isDead || ch.isProne || ch.onGround) return 0;
  if (typeof ch.turboBodyAngle === 'number' && Number.isFinite(ch.turboBodyAngle)) {
    return Math.abs(ch.turboBodyAngle) > 0.002 ? ch.turboBodyAngle : 0;
  }
  const tInt = (typeof ch.turboIntensity === 'number' && ch.turboIntensity > 0)
    ? Math.min(1, ch.turboIntensity)
    : 0;
  if (tInt <= 0.005) return 0;
  const easeOut = tInt * (2 - tInt);
  if (typeof ch.turboFlightAngle === 'number' && Number.isFinite(ch.turboFlightAngle)) {
    return ch.turboFlightAngle * easeOut;
  }
  const vx = Number.isFinite(ch.vx) ? ch.vx : 0;
  const vy = Number.isFinite(ch.vy) ? ch.vy : -1;
  const mag = Math.sqrt(vx * vx + vy * vy);
  if (mag <= 0.5) return 0;
  const nx = vx / mag;
  const ny = vy / mag;
  if (Math.abs(nx) < 0.08 && ny > 0.5) {
    return ((ch.facing < 0) ? -1 : 1) * _MAX_TURBO_DIVE_RAD * easeOut;
  }
  const raw = Math.atan2(nx, -ny);
  const clamped = raw < -_MAX_TURBO_DIVE_RAD ? -_MAX_TURBO_DIVE_RAD : (raw > _MAX_TURBO_DIVE_RAD ? _MAX_TURBO_DIVE_RAD : raw);
  return clamped * easeOut;
}

/**
 * Bezalokacyjny test odcinka (x1,y1)->(x2,y2) przeciwko AABB (slab method).
 * Zwraca parametr t in [0, 1] lub null przy braku trafienia.
 */
export function segmentAABBHitTNoAlloc(x1, y1, x2, y2, left, top, right, bottom) {
  let t0 = 0.0;
  let t1 = 1.0;
  const dx = x2 - x1;
  const dy = y2 - y1;

  for (let k = 0; k < 4; k++) {
    let p, q;
    if (k === 0) { p = -dx; q = x1 - left; }
    else if (k === 1) { p = dx; q = right - x1; }
    else if (k === 2) { p = -dy; q = y1 - top; }
    else { p = dy; q = bottom - y1; }

    if (p === 0) {
      if (q < 0) return null;
    } else {
      const t = q / p;
      if (p < 0) {
        if (t > t1) return null;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return null;
        if (t < t1) t1 = t;
      }
    }
  }
  if (t0 <= t1) {
    return (x1 >= left && x1 <= right && y1 >= top && y1 <= bottom) ? 0 : t0;
  }
  return null;
}

function segmentRotatedBoxHitNoAlloc(x1, y1, x2, y2, pivotX, pivotY, angle, left, top, right, bottom, outLocal) {
  const c = Math.cos(-angle);
  const s = Math.sin(-angle);
  const rx1 = x1 - pivotX;
  const ry1 = y1 - pivotY;
  const rx2 = x2 - pivotX;
  const ry2 = y2 - pivotY;
  const lx1 = rx1 * c - ry1 * s;
  const ly1 = rx1 * s + ry1 * c;
  const lx2 = rx2 * c - ry2 * s;
  const ly2 = rx2 * s + ry2 * c;
  const t = segmentAABBHitTNoAlloc(lx1, ly1, lx2, ly2, left, top, right, bottom);
  if (t === null) return false;
  outLocal.t = t;
  outLocal.lx = lx1 + (lx2 - lx1) * t;
  outLocal.ly = ly1 + (ly2 - ly1) * t;
  return true;
}

/**
 * Bezalokacyjny test odcinka pocisku przeciwko sylwetce postaci (zombie / bot / gracz).
 * Uwzględnia pochylenie tułowia (bieg, kucanie, chód w kucki, jetpack), obrót 360 turbo,
 * przewrót (DIVE/ROLL) oraz przesunięcie wizualne visualYOffset.
 * out = { hit, t, hitZone (0=auto, 1=head, 2=torso, 3=legs), zoneY }.
 */
export function testBulletVsCharacterNoAlloc(x1, y1, x2, y2, ch, isLyingZombie, minBx, maxBx, minBy, maxBy, out) {
  out.hit = false;
  out.t = 2.0;
  out.hitZone = 0;
  out.zoneY = 0;

  const hitW = ch.w || 24;
  const hitH = ch.h || 70;

  // 1. Stany leżące / czołgające / zombie (zachowują dotychczasowy kontrakt hitboxów)
  if (ch.isProne || ch.staggerTimer > 0 || isLyingZombie || (ch.isZombie && ch.isCrawling)) {
    const charTop = ch.y + (ch.isCrawling ? (hitH - 26) : (hitH - 32));
    const charBottom = ch.y + hitH + 8;
    const charLeft = ch.x - (ch.facing === 1 ? 28 : 42);
    const charRight = ch.x + hitW + (ch.facing === 1 ? 42 : 28);
    if (maxBx < charLeft || minBx > charRight || maxBy < charTop || minBy > charBottom) return false;
    const t = segmentAABBHitTNoAlloc(x1, y1, x2, y2, charLeft, charTop, charRight, charBottom);
    if (t === null) return false;
    out.hit = true;
    out.t = t;
    return true;
  }

  if (ch.isZombie && ch.riseTimer > 0) {
    const progress = Math.max(0, Math.min(1, 1 - (ch.riseTimer / 1.4)));
    const riseH = 32 + 42 * progress;
    const charTop = ch.y + hitH - riseH;
    const charBottom = ch.y + hitH + 8;
    const lyingExtraL = (ch.facing === 1 ? 28 : 42) * (1 - progress);
    const lyingExtraR = (ch.facing === 1 ? 42 : 28) * (1 - progress);
    const standReachL = (ch.facing === -1 ? 22 : 10) * progress;
    const standReachR = (ch.facing === 1 ? 22 : 10) * progress;
    const charLeft = ch.x - lyingExtraL - standReachL;
    const charRight = ch.x + hitW + lyingExtraR + standReachR;
    if (maxBx < charLeft || minBx > charRight || maxBy < charTop || minBy > charBottom) return false;
    const t = segmentAABBHitTNoAlloc(x1, y1, x2, y2, charLeft, charTop, charRight, charBottom);
    if (t === null) return false;
    out.hit = true;
    out.t = t;
    return true;
  }

  if (ch.isZombie) {
    const forwardReach = 22;
    const backwardReach = 10;
    const charLeft = ch.x - (ch.facing === 1 ? backwardReach : forwardReach);
    const charRight = ch.x + hitW + (ch.facing === 1 ? forwardReach : backwardReach);
    const charTop = ch.y - 24;
    const charBottom = ch.y + hitH + 6;
    if (maxBx < charLeft || minBx > charRight || maxBy < charTop || minBy > charBottom) return false;
    const t = segmentAABBHitTNoAlloc(x1, y1, x2, y2, charLeft, charTop, charRight, charBottom);
    if (t === null) return false;
    out.hit = true;
    out.t = t;
    return true;
  }

  // 2. Ludzie i boty: pełne dopasowanie do rysowanej sylwetki
  const visOffY = (!ch.isDead && Number.isFinite(ch.visualYOffset)) ? ch.visualYOffset : 0;
  const centerX = ch.x + hitW * 0.5;
  const floorY = ch.y + hitH;
  const vFloorY = floorY + visOffY;
  const halfW = Math.max(hitW * 0.5, 12);
  const headBobOff = Number.isFinite(ch.headBob) ? ch.headBob * 0.35 : 0;

  // 2a. Przewrót (DIVE w powietrzu / ROLL na ziemi)
  if (ch.isRolling && !ch.isDead) {
    const midY = floorY - 20 + visOffY;
    const pad = 74;
    if (maxBx < centerX - pad || minBx > centerX + pad || maxBy < midY - pad || minBy > midY + pad) return false;

    readRollHitboxPose(ch, _rollHitPose);
    const rollPivotY = floorY - _rollHitPose.pivotOffsetY + visOffY;
    const hipX = centerX + _rollHitPose.hipBack;
    const hipY = floorY - 51.8 + _rollHitPose.hipDropY + visOffY;
    const rollHalfW = Math.max(halfW, 14);
    const localTop = (hipY - 39 + _rollHitPose.headOffsetY) - rollPivotY;
    const localBot = (_rollHitPose.legTuck > 0.55 ? (hipY + 18) : (floorY + visOffY)) - rollPivotY;
    const localL = (hipX - rollHalfW) - centerX;
    const localR = (hipX + rollHalfW) - centerX;

    if (segmentRotatedBoxHitNoAlloc(x1, y1, x2, y2, centerX, rollPivotY, _rollHitPose.angle, localL, localTop, localR, localBot, _rotLocalHit)) {
      const worldLocalY = rollPivotY + _rotLocalHit.ly;
      out.hit = true;
      out.t = _rotLocalHit.t;
      out.zoneY = worldLocalY - visOffY;
      out.hitZone = (worldLocalY <= hipY - 22 + _rollHitPose.headOffsetY) ? 1 : (worldLocalY >= hipY + 8 ? 3 : 2);
      return true;
    }
    return false;
  }

  const tilt = (ch.pose && Number.isFinite(ch.pose.torsoTilt)) ? ch.pose.torsoTilt : (Number.isFinite(ch.torsoTilt) ? ch.torsoTilt : 0);
  const pelvisY = Number.isFinite(ch.pelvisY) ? ch.pelvisY : (ch.isCrouching ? 16.5 : -11.8);
  const hipY = floorY - 40 + pelvisY + visOffY;
  const turboAngle = readTurboBodyAngleNoAlloc(ch);

  // 2b. Lot Turbo 360 (Iron Man rotation around (centerX, hipY - 8))
  if (Math.abs(turboAngle) > 0.002) {
    const turboPivotY = hipY - 8;
    const pad = 68;
    if (maxBx < centerX - pad || minBx > centerX + pad || maxBy < turboPivotY - pad || minBy > turboPivotY + pad) return false;

    const c = Math.cos(-turboAngle);
    const s = Math.sin(-turboAngle);
    const rx1 = x1 - centerX;
    const ry1 = y1 - turboPivotY;
    const rx2 = x2 - centerX;
    const ry2 = y2 - turboPivotY;
    const tx1 = centerX + rx1 * c - ry1 * s;
    const ty1 = turboPivotY + rx1 * s + ry1 * c;
    const tx2 = centerX + rx2 * c - ry2 * s;
    const ty2 = turboPivotY + rx2 * s + ry2 * c;

    let bestT = 2.0;
    let bestZone = 0;
    let bestZoneY = 0;

    const baseTop = (ch.isCrouching ? Math.min(hipY - 4, ch.y + 24 + visOffY) : (ch.y - 25 + visOffY));
    const tBase = segmentAABBHitTNoAlloc(tx1, ty1, tx2, ty2, ch.x, baseTop, ch.x + hitW, vFloorY);
    if (tBase !== null) {
      bestT = tBase;
      bestZone = 0;
      bestZoneY = (ty1 + (ty2 - ty1) * tBase) - visOffY;
    }

    if ((ch.isCrouching || Math.abs(tilt) > 0.05) &&
        segmentRotatedBoxHitNoAlloc(tx1, ty1, tx2, ty2, centerX, hipY, tilt, -halfW, -40 + headBobOff, halfW, 6, _rotLocalHit)) {
      if (_rotLocalHit.t < bestT) {
        bestT = _rotLocalHit.t;
        bestZone = (_rotLocalHit.ly <= -22.5 + headBobOff) ? 1 : 2;
        bestZoneY = hipY + _rotLocalHit.ly - visOffY;
      }
    }

    if (bestT <= 1.0) {
      out.hit = true;
      out.t = bestT;
      out.hitZone = bestZone;
      out.zoneY = bestZoneY;
      return true;
    }
    return false;
  }

  // 2c. Standardowe pozy: stanie, bieg, skok, jetpack, kucanie, chód w kucki
  const isTilted = Math.abs(tilt) > 0.05;
  const baseTop = (ch.isCrouching ? Math.min(hipY - 4, ch.y + 24 + visOffY) : (ch.y - 25 + visOffY));
  if (ch.isCrouching || isTilted) {
    const padX = halfW + (isTilted ? 34 : 2);
    const topBound = Math.min(baseTop, hipY - 42 + headBobOff);
    if (maxBx < centerX - padX || minBx > centerX + padX || maxBy < topBound || minBy > vFloorY) return false;
  } else {
    if (maxBx < ch.x || minBx > ch.x + hitW || maxBy < baseTop || minBy > vFloorY) return false;
  }

  let bestT = 2.0;
  let bestZone = 0;
  let bestZoneY = 0;

  const tBase = segmentAABBHitTNoAlloc(x1, y1, x2, y2, ch.x, baseTop, ch.x + hitW, vFloorY);
  if (tBase !== null) {
    bestT = tBase;
    bestZone = 0;
    bestZoneY = (y1 + (y2 - y1) * tBase) - visOffY;
  }

  if ((ch.isCrouching || isTilted) &&
      segmentRotatedBoxHitNoAlloc(x1, y1, x2, y2, centerX, hipY, tilt, -halfW, -40 + headBobOff, halfW, 6, _rotLocalHit)) {
    if (_rotLocalHit.t < bestT) {
      bestT = _rotLocalHit.t;
      bestZone = (_rotLocalHit.ly <= -22.5 + headBobOff) ? 1 : 2;
      bestZoneY = hipY + _rotLocalHit.ly - visOffY;
    }
  }

  if (bestT <= 1.0) {
    out.hit = true;
    out.t = bestT;
    out.hitZone = bestZone;
    out.zoneY = bestZoneY;
    return true;
  }
  return false;
}
