// =============================================================================
// JS/KILLSTREAKS/TACTICALFLARE.JS - RZUCANA FLARA SYGNALIZACYJNA (#2 NALOT / #3 DZIALKO)
// Obsluga trzymania flary w dloni, podgladu luku rzutu, balistyki i kolizji
// z poligonami ARENA_1_MOUNTAINS oraz platformami ARENA_2..5, palenia i slupa dymu.
// Twardy rygor GPU: ZERO clip/pattern/gradient/shadowBlur/filter/gCO, save === restore.
// =============================================================================

import { CONFIG, ARENA_LEFT, ARENA_RIGHT } from '../config.js';
import { GROUND_Y, isGroundAt } from '../world/state.js';
import { ARENA_PLATFORMS, activeArenaId, getPlatformSurfaceY } from '../obstacles/state.js';
import { getActiveArena } from '../arenas/index.js';
import { getSegmentPolygonIntersection, resolveCircleVsClosedPolygon } from '../obstacles/polygonCollision.js';
import { ARENA_1_MOUNTAINS, ARENA_1_COVERS, ARENA_1_CONFIG } from '../arenas/arena1/layout.js';
import { getRiverbankGroundY } from '../arenas/arena3/state.js';
import { playSound } from '../audio/index.js';
import {
  killstreakState,
  setKillstreakNotification,
  triggerKillstreakActivateAnim
} from './state.js';

export const TACTICAL_FLARE_CONFIG = {
  radius: 6,
  restitution: 0.16,
  groundFriction: 0.56,
  gravityMult: 0.95,
  baseSpeedPxFrame: 960 / 60,
  upwardLift: 3.2,
  settleSpeedThreshold: 1.45,
  maxSettleTimerSec: 0.45,
  smokeEmitIntervalSec: 0.055,
  maxSmokePuffs: 72,
  maxActiveFlares: 12
};

export const TACTICAL_FLARE_PALETTES = {
  MORTAR_STRIKE: {
    flareType: 'MORTAR_STRIKE',
    streakId: 'MORTAR_STRIKE',
    throwType: 'FLARE_MORTAR',
    bodyColor: '#dc2626',
    bandColor: '#f97316',
    tipColor: '#fff7ed',
    sparkColor: '#fb923c',
    accentColor: '#ef4444',
    arcRgb: '239, 68, 68',
    smokeColors: ['#ef4444', '#f97316', '#fca5a5', '#cbd5e1'],
    burnDuration: 6.0,
    handLabel: '[FLARA #2 NALOT]',
    worldTag: '[#2 NALOT]'
  },
  GUNSHIP_SUPPORT: {
    flareType: 'GUNSHIP_SUPPORT',
    streakId: 'VTOL_GUNSHIP',
    throwType: 'FLARE_GUNSHIP',
    bodyColor: '#d97706',
    bandColor: '#facc15',
    tipColor: '#fefce8',
    sparkColor: '#fde047',
    accentColor: '#f59e0b',
    arcRgb: '245, 158, 11',
    smokeColors: ['#f59e0b', '#facc15', '#fde68a', '#cbd5e1'],
    burnDuration: 30.0,
    handLabel: '[FLARA #3 DZIALKO]',
    worldTag: '[#3 DZIALKO]'
  }
};

export const tacticalFlareState = {
  activeFlares: [],
  smokePuffs: []
};

export const activeTacticalFlares = tacticalFlareState.activeFlares;
killstreakState.activeTacticalFlares = activeTacticalFlares;

let _ignitionHandler = null;
let _flareIdSeq = 1;

function clamp(v, minV, maxV) {
  return v < minV ? minV : (v > maxV ? maxV : v);
}

export function registerTacticalFlareIgnitionHandler(fn) {
  _ignitionHandler = (typeof fn === 'function') ? fn : null;
}

export function resetTacticalFlares() {
  tacticalFlareState.activeFlares.length = 0;
  tacticalFlareState.smokePuffs.length = 0;
}

export function getFlarePalette(flareType) {
  return flareType === 'GUNSHIP_SUPPORT'
    ? TACTICAL_FLARE_PALETTES.GUNSHIP_SUPPORT
    : TACTICAL_FLARE_PALETTES.MORTAR_STRIKE;
}

export function isFlareThrowType(throwType) {
  return throwType === 'FLARE_MORTAR' || throwType === 'FLARE_GUNSHIP';
}

export function getFlareTypeFromThrowType(throwType) {
  if (throwType === 'FLARE_GUNSHIP') return 'GUNSHIP_SUPPORT';
  if (throwType === 'FLARE_MORTAR') return 'MORTAR_STRIKE';
  return null;
}

export function isPlayerHoldingFlare(p) {
  return Boolean(
    p &&
    !p.isDead &&
    (p.holdingFlareType === 'MORTAR_STRIKE' || p.holdingFlareType === 'GUNSHIP_SUPPORT')
  );
}

/**
 * Wyjmuje flare sygnalizacyjna w dlon gracza lub chowa ja przy ponownym kliknieciu (bez utraty killstreaka).
 */
export function equipTacticalFlare(p, flareType, options = {}) {
  if (!p || p.isDead) return false;
  if (flareType !== 'MORTAR_STRIKE' && flareType !== 'GUNSHIP_SUPPORT') return false;

  if (p.holdingFlareType === flareType) {
    cancelHeldTacticalFlare(p, { notify: true });
    return false;
  }

  if (p.throwAnim && p.throwAnim.active) {
    p.throwAnim.active = false;
    p.throwAnim.aiming = false;
  }

  p.holdingFlareType = flareType;
  p._flareFromDev = !!options.fromDev;
  p.isHolstered = false;

  const pal = getFlarePalette(flareType);
  try {
    playSound('ui_click');
  } catch (_) {}
  triggerKillstreakActivateAnim(pal.streakId);
  setKillstreakNotification(
    pal.handLabel,
    'WYCELUJ I RZUC FLARE NA PODLOZE • PONOWNIE / ZMIANA BRONI = ANULUJ',
    pal.accentColor,
    3.6,
    pal.streakId
  );
  return true;
}

/**
 * Bezpiecznie odklada flare trzymana w dloni bez utraty ladunku killstreaka.
 */
export function cancelHeldTacticalFlare(p, options = {}) {
  if (!p) return false;
  const hadFlare = Boolean(
    p.holdingFlareType ||
    (p.throwAnim && p.throwAnim.active && isFlareThrowType(p.throwAnim.throwType))
  );
  const prevType = p.holdingFlareType || getFlareTypeFromThrowType(p.throwAnim?.throwType);

  p.holdingFlareType = null;
  p._flareFromDev = false;
  if (p.throwAnim && isFlareThrowType(p.throwAnim.throwType)) {
    p.throwAnim.active = false;
    p.throwAnim.aiming = false;
  }

  if (hadFlare && options.notify) {
    const pal = getFlarePalette(prevType);
    setKillstreakNotification(
      '[FLARA] SCHOWANA',
      'ANULOWANO RZUT BEZ UTRATY WSPARCIA',
      '#94a3b8',
      2.0,
      pal.streakId
    );
  }
  return hadFlare;
}

/**
 * Wspolna balistyka rzutu flary (identyczna jak rzut granatem) uzywana przez fizyke i podglad luku.
 */
export function computeTacticalFlareLaunchVelocity(p, startX, startY, targetX, targetY, customPower = 1.0) {
  const dx = targetX - startX;
  const dy = targetY - startY;
  const angle = Math.atan2(dy, dx);
  const speedMult = (typeof customPower === 'number' && customPower > 0)
    ? clamp(customPower, 0.35, 1.8)
    : 1.0;
  const initialSpeed = TACTICAL_FLARE_CONFIG.baseSpeedPxFrame * speedMult;
  const vx = Math.cos(angle) * initialSpeed + (p ? (p.vx || 0) * 0.35 : 0);
  const vy = Math.sin(angle) * initialSpeed + (p ? (p.vy || 0) * 0.25 : 0) - (TACTICAL_FLARE_CONFIG.upwardLift * Math.min(1.2, speedMult));
  const grav = (CONFIG.GRAVITY || 0.38) * TACTICAL_FLARE_CONFIG.gravityMult;
  return { vx, vy, grav, angle, speedMult };
}

function getArenaKeyForFlares(curArena) {
  const raw = curArena?.id || activeArenaId || (typeof window !== 'undefined' ? window.activeArenaId : '') || 'ARENA_2';
  const s = String(raw).toUpperCase();
  if (s.includes('ARENA_1') || s === 'ARENA-1' || s.includes('HALLELUJAH')) return 'ARENA_1';
  if (s.includes('ARENA_2') || s === 'ARENA-2' || s.includes('SECTOR_X') || s.includes('PANDORA')) return 'ARENA_2';
  if (s.includes('ARENA_3') || s === 'ARENA-3' || s.includes('FOUNDRY') || s.includes('JUNGLE')) return 'ARENA_3';
  if (s.includes('ARENA_4') || s === 'ARENA-4' || s.includes('CALDERA') || s.includes('OBSIDIAN') || s.includes('SPACE') || s.includes('TITAN')) return 'ARENA_4';
  if (s.includes('ARENA_5') || s === 'ARENA-5' || s.includes('PREFAB') || s.includes('TOWER')) return 'ARENA_5';
  return 'ARENA_2';
}

function getAbyssResetY(arenaKey, curArena) {
  if (arenaKey === 'ARENA_1') {
    return curArena?.abyssDeathY ?? ARENA_1_CONFIG.abyssDeathY ?? 3960;
  }
  if (arenaKey === 'ARENA_2') {
    if (typeof curArena?.acidSurge?.currentY === 'number') return curArena.acidSurge.currentY;
    return curArena?.hazardZoneY ?? 1440;
  }
  if (arenaKey === 'ARENA_4') {
    return curArena?.deathY ?? 1380;
  }
  if (arenaKey === 'ARENA_5') {
    const baseH = curArena?.height || 1600;
    return Math.max(baseH + 80, (curArena?.recyclerY ?? baseH) + 40);
  }
  return (curArena?.height || 1600) + 180;
}

function getLiveA1Covers() {
  if (typeof window !== 'undefined' && Array.isArray(window.ARENA_PLATFORMS)) {
    const out = [];
    for (let i = 0; i < window.ARENA_PLATFORMS.length; i++) {
      const p = window.ARENA_PLATFORMS[i];
      if (p && p.isCover && p.solid !== false && p.intact !== false && (p.hp === undefined || p.hp > 0)) {
        out.push(p);
      }
    }
    if (out.length > 0) return out;
  }
  return ARENA_1_COVERS;
}

function pushFlareSmokePuff(x, y, vx, vy, radius, color, maxLife) {
  const puffs = tacticalFlareState.smokePuffs;
  puffs.push({
    x,
    y,
    vx,
    vy,
    r: radius,
    color,
    life: maxLife,
    maxLife
  });
  while (puffs.length > TACTICAL_FLARE_CONFIG.maxSmokePuffs) {
    puffs.shift();
  }
}

function emitFlareSmokeBurst(flare, count = 4) {
  const pal = getFlarePalette(flare.flareType);
  for (let i = 0; i < count; i++) {
    const col = pal.smokeColors[i % pal.smokeColors.length];
    const vx = (Math.random() - 0.5) * 28;
    const vy = -(34 + Math.random() * 34);
    const r = 4.2 + Math.random() * 4.0;
    const life = 0.85 + Math.random() * 0.65;
    pushFlareSmokePuff(flare.x + (Math.random() - 0.5) * 6, flare.y - 4, vx, vy, r, col, life);
  }
}

export function spawnTacticalFlare(owner, flareType, targetX, targetY, customPower = 1.0, originX = null, originY = null, options = {}) {
  const pal = getFlarePalette(flareType);
  const startX = (typeof originX === 'number' && !isNaN(originX))
    ? originX
    : (owner ? (owner.x + (owner.w || 24) * 0.5 + (owner.facing || 1) * 14) : targetX);
  const startY = (typeof originY === 'number' && !isNaN(originY))
    ? originY
    : (owner ? (owner.y + (owner.h || 70) * 0.42) : targetY);

  const tx = (typeof targetX === 'number' && !isNaN(targetX)) ? targetX : (startX + (owner?.facing || 1) * 200);
  const ty = (typeof targetY === 'number' && !isNaN(targetY)) ? targetY : (startY - 60);
  const vel = computeTacticalFlareLaunchVelocity(owner, startX, startY, tx, ty, customPower);

  const flare = {
    id: `flare_${_flareIdSeq++}`,
    owner: owner || null,
    flareType: pal.flareType,
    streakId: pal.streakId,
    x: startX,
    y: startY,
    prevX: startX,
    prevY: startY,
    vx: vel.vx,
    vy: vel.vy,
    rot: vel.angle,
    vRot: (vel.vx >= 0 ? 1 : -1) * 0.22,
    radius: TACTICAL_FLARE_CONFIG.radius,
    state: 'FLYING',
    touchedWalkable: false,
    settleTimer: 0,
    age: 0,
    burnTimer: 0,
    burnDuration: pal.burnDuration,
    smokeAccum: 0,
    fromDev: !!options.fromDev,
    fromNetwork: !!options.fromNetwork
  };

  tacticalFlareState.activeFlares.push(flare);
  while (tacticalFlareState.activeFlares.length > TACTICAL_FLARE_CONFIG.maxActiveFlares) {
    tacticalFlareState.activeFlares.shift();
  }
  return flare;
}

export function spawnRemoteBurningFlare(flareType, x, y, owner = null) {
  if (typeof x !== 'number' || isNaN(x) || typeof y !== 'number' || isNaN(y)) return null;
  const pal = getFlarePalette(flareType);
  const flare = {
    id: `flare_net_${_flareIdSeq++}`,
    owner: owner || null,
    flareType: pal.flareType,
    streakId: pal.streakId,
    x,
    y,
    prevX: x,
    prevY: y,
    vx: 0,
    vy: 0,
    rot: 0,
    vRot: 0,
    radius: TACTICAL_FLARE_CONFIG.radius,
    state: 'BURNING',
    touchedWalkable: true,
    settleTimer: 0,
    age: 0,
    burnTimer: pal.burnDuration,
    burnDuration: pal.burnDuration,
    smokeAccum: 0,
    fromDev: false,
    fromNetwork: true
  };
  tacticalFlareState.activeFlares.push(flare);
  while (tacticalFlareState.activeFlares.length > TACTICAL_FLARE_CONFIG.maxActiveFlares) {
    tacticalFlareState.activeFlares.shift();
  }
  emitFlareSmokeBurst(flare, 5);
  return flare;
}

function applySurfaceResponse(flare, nx, ny, hitWalkableRef) {
  const rest = TACTICAL_FLARE_CONFIG.restitution;
  const fric = TACTICAL_FLARE_CONFIG.groundFriction;
  const vDotN = flare.vx * nx + flare.vy * ny;
  if (vDotN < 0) {
    if (ny < -0.35 && Math.abs(vDotN) < 1.2) {
      flare.vx -= vDotN * nx;
      flare.vy -= vDotN * ny;
    } else {
      flare.vx -= (1 + rest) * vDotN * nx;
      flare.vy -= (1 + rest) * vDotN * ny;
    }
  }
  if (ny < -0.35) {
    flare.vx *= fric;
    flare.vRot *= 0.65;
    hitWalkableRef.value = true;
  } else {
    flare.vx *= 0.86;
    flare.vRot = -flare.vRot * 0.7;
  }
}

function stepFlareSubstep(flare, subFrames, arenaKey, curArena) {
  const r = flare.radius;
  const grav = (CONFIG.GRAVITY || 0.38) * TACTICAL_FLARE_CONFIG.gravityMult;
  const hitWalkable = { value: false };

  flare.vy += grav * subFrames;
  flare.prevX = flare.x;
  flare.prevY = flare.y;
  flare.x += flare.vx * subFrames;
  flare.y += flare.vy * subFrames;
  flare.rot += flare.vRot * subFrames;

  const arenaLeft = (typeof curArena?.bounds?.minX === 'number') ? curArena.bounds.minX : ARENA_LEFT;
  const arenaRight = (arenaKey === 'ARENA_3')
    ? 4400
    : ((typeof curArena?.width === 'number')
      ? curArena.width
      : ((typeof curArena?.bounds?.maxX === 'number') ? curArena.bounds.maxX : ARENA_RIGHT));

  if (flare.x - r < arenaLeft) {
    flare.x = arenaLeft + r;
    flare.vx = Math.abs(flare.vx) * TACTICAL_FLARE_CONFIG.restitution;
  } else if (flare.x + r > arenaRight) {
    flare.x = arenaRight - r;
    flare.vx = -Math.abs(flare.vx) * TACTICAL_FLARE_CONFIG.restitution;
  }

  if (arenaKey === 'ARENA_1') {
    for (let i = 0; i < ARENA_1_MOUNTAINS.length; i++) {
      const m = ARENA_1_MOUNTAINS[i];
      if (!m || !Array.isArray(m.polygon) || m.polygon.length < 3) continue;
      const b = m._polyBounds;
      if (b) {
        const minSegX = Math.min(flare.prevX, flare.x) - r;
        const maxSegX = Math.max(flare.prevX, flare.x) + r;
        const minSegY = Math.min(flare.prevY, flare.y) - r;
        const maxSegY = Math.max(flare.prevY, flare.y) + r;
        if (maxSegX < b.minX || minSegX > b.maxX || maxSegY < b.minY || minSegY > b.maxY) continue;
      }

      const segHit = getSegmentPolygonIntersection(flare.prevX, flare.prevY, flare.x, flare.y, m.polygon, b || null);
      if (segHit && segHit.hit) {
        flare.x = segHit.x + segHit.nx * (r + 0.4);
        flare.y = segHit.y + segHit.ny * (r + 0.4);
        applySurfaceResponse(flare, segHit.nx, segHit.ny, hitWalkable);
      }

      const polyHit = resolveCircleVsClosedPolygon(flare.x, flare.y, r, m.polygon, b || null);
      if (polyHit && polyHit.hit) {
        flare.x += polyHit.nx * polyHit.pen;
        flare.y += polyHit.ny * polyHit.pen;
        applySurfaceResponse(flare, polyHit.nx, polyHit.ny, hitWalkable);
      }
    }

    const covers = getLiveA1Covers();
    for (let i = 0; i < covers.length; i++) {
      const cov = covers[i];
      if (!cov || cov.solid === false || cov.intact === false || (cov.hp !== undefined && cov.hp <= 0)) continue;
      const topY = cov.y || 0;
      const botY = topY + (cov.h || 20);
      if (flare.x + r >= cov.x && flare.x - r <= cov.x + (cov.w || 40) && flare.y + r >= topY && flare.y - r <= botY) {
        if (flare.prevY + r <= topY + 10 && flare.vy >= 0) {
          flare.y = topY - r;
          applySurfaceResponse(flare, 0, -1, hitWalkable);
        }
      }
    }
  } else {
    const activePlats = ARENA_PLATFORMS || [];
    const groundY = (arenaKey === 'ARENA_3' && typeof getRiverbankGroundY === 'function')
      ? getRiverbankGroundY(flare.x)
      : (GROUND_Y || 960);

    for (let i = 0; i < activePlats.length; i++) {
      const plat = activePlats[i];
      if (!plat || plat.solid === false || plat.ignoreProjectiles || plat.passThroughBullets || plat.isVine) continue;
      if (plat.intact === false || plat.destroyed || (typeof plat.hp === 'number' && plat.hp <= 0)) continue;
      if (arenaKey === 'ARENA_3' && (plat.id === 'ground_left' || plat.id === 'ground_right' || plat.id === 'riverbank_left_oval' || plat.id === 'riverbank_right_oval' || plat.id === 'world_boundary_left' || plat.id === 'world_boundary_right')) {
        continue;
      }

      if (plat.isClosedPolygon && Array.isArray(plat.polygon)) {
        const segHit = getSegmentPolygonIntersection(flare.prevX, flare.prevY, flare.x, flare.y, plat.polygon, plat._polyBounds || null);
        if (segHit && segHit.hit) {
          flare.x = segHit.x + segHit.nx * (r + 0.4);
          flare.y = segHit.y + segHit.ny * (r + 0.4);
          applySurfaceResponse(flare, segHit.nx, segHit.ny, hitWalkable);
        }
        const polyHit = resolveCircleVsClosedPolygon(flare.x, flare.y, r, plat.polygon, plat._polyBounds || null);
        if (polyHit && polyHit.hit) {
          flare.x += polyHit.nx * polyHit.pen;
          flare.y += polyHit.ny * polyHit.pen;
          applySurfaceResponse(flare, polyHit.nx, polyHit.ny, hitWalkable);
        }
        continue;
      }

      const platX = plat.x ?? 0;
      const platW = plat.w ?? 60;
      const thick = plat.h || plat.thickness || 20;
      const topY = (plat.surfacePoints && typeof getPlatformSurfaceY === 'function')
        ? getPlatformSurfaceY(plat, flare.x, groundY)
        : ((plat.y !== undefined) ? plat.y : (groundY - (plat.relY || 0)));
      const bottomY = topY + thick;

      if ((plat.isWall || plat.pushSide) && flare.y + r >= topY && flare.y - r <= bottomY) {
        if (flare.prevX + r <= platX + 4 && flare.x + r >= platX) {
          flare.x = platX - r;
          applySurfaceResponse(flare, -1, 0, hitWalkable);
          continue;
        } else if (flare.prevX - r >= platX + platW - 4 && flare.x - r <= platX + platW) {
          flare.x = platX + platW + r;
          applySurfaceResponse(flare, 1, 0, hitWalkable);
          continue;
        }
      }

      if (plat.isA5Block || (thick >= 40 && !plat.oneWay && !plat.isSlope)) {
        if (flare.x + r >= platX && flare.x - r <= platX + platW && flare.y + r >= topY && flare.y - r <= bottomY) {
          const dTop = (flare.y + r) - topY;
          const dBottom = bottomY - (flare.y - r);
          const dLeft = (flare.x + r) - platX;
          const dRight = (platX + platW) - (flare.x - r);
          const minPen = Math.min(dTop, dBottom, dLeft, dRight);
          if (minPen === dTop && flare.vy >= 0) {
            flare.y = topY - r;
            applySurfaceResponse(flare, 0, -1, hitWalkable);
          } else if (minPen === dBottom && flare.vy <= 0) {
            flare.y = bottomY + r;
            applySurfaceResponse(flare, 0, 1, hitWalkable);
          } else if (minPen === dLeft && flare.vx >= 0) {
            flare.x = platX - r;
            applySurfaceResponse(flare, -1, 0, hitWalkable);
          } else if (minPen === dRight && flare.vx <= 0) {
            flare.x = platX + platW + r;
            applySurfaceResponse(flare, 1, 0, hitWalkable);
          }
        }
        continue;
      }

      if (flare.x >= platX - r && flare.x <= platX + platW + r) {
        if (flare.vy >= 0 && flare.prevY + r <= topY + 10 && flare.y + r >= topY - 4) {
          flare.y = topY - r;
          applySurfaceResponse(flare, 0, -1, hitWalkable);
        } else if (!plat.oneWay && flare.vy < 0 && flare.prevY - r >= bottomY - 8 && flare.y - r <= bottomY + 4) {
          flare.y = bottomY + r;
          applySurfaceResponse(flare, 0, 1, hitWalkable);
        }
      }
    }

    if (arenaKey === 'ARENA_3') {
      const gx = flare.x;
      const inRiverZone = (gx >= 1650 && gx <= 2750);
      if (!inRiverZone && groundY < 1340 && flare.y + r >= groundY) {
        flare.y = groundY - r;
        applySurfaceResponse(flare, 0, -1, hitWalkable);
      }
    } else if (arenaKey !== 'ARENA_2' && arenaKey !== 'ARENA_4' && arenaKey !== 'ARENA_5') {
      const hasGround = (typeof isGroundAt === 'function') ? isGroundAt(flare.x, 2) : true;
      if (hasGround && flare.y + r >= groundY) {
        flare.y = groundY - r;
        applySurfaceResponse(flare, 0, -1, hitWalkable);
      }
    }
  }

  if (hitWalkable.value) {
    flare.touchedWalkable = true;
  }
  return hitWalkable.value;
}

function igniteTacticalFlare(flare) {
  const ok = _ignitionHandler ? (_ignitionHandler(flare) !== false) : true;
  if (!ok) return false;
  const pal = getFlarePalette(flare.flareType);
  flare.state = 'BURNING';
  flare.vx = 0;
  flare.vy = 0;
  flare.vRot = 0;
  flare.rot = 0;
  flare.burnTimer = pal.burnDuration;
  flare.burnDuration = pal.burnDuration;
  flare.smokeAccum = 0;
  emitFlareSmokeBurst(flare, 5);
  return true;
}

/**
 * Krok symulacji rzuconych flar, twardego ladowania, zaplonu oraz klebow kolorowego dymu.
 */
export function updateTacticalFlares(dt = (1 / 60), activePlayer = null) {
  const safeDt = (typeof dt === 'number' && dt > 0 && dt < 0.25) ? dt : (1 / 60);

  if (activePlayer && activePlayer.isDead && activePlayer.holdingFlareType) {
    cancelHeldTacticalFlare(activePlayer, { notify: false });
  }

  const curArena = (typeof getActiveArena === 'function') ? getActiveArena() : null;
  const arenaKey = getArenaKeyForFlares(curArena);
  const abyssY = getAbyssResetY(arenaKey, curArena);
  const dtFrames = clamp(safeDt * 60, 0.1, 2.5);
  const subFrames = dtFrames * 0.5;
  const flares = tacticalFlareState.activeFlares;

  for (let i = flares.length - 1; i >= 0; i--) {
    const flare = flares[i];
    flare.age += safeDt;

    if (flare.state === 'BURNING') {
      flare.burnTimer -= safeDt;
      flare.smokeAccum += safeDt;
      while (flare.smokeAccum >= TACTICAL_FLARE_CONFIG.smokeEmitIntervalSec) {
        flare.smokeAccum -= TACTICAL_FLARE_CONFIG.smokeEmitIntervalSec;
        const pal = getFlarePalette(flare.flareType);
        const col = pal.smokeColors[Math.floor(Math.random() * pal.smokeColors.length)];
        pushFlareSmokePuff(
          flare.x + (Math.random() - 0.5) * 5,
          flare.y - 5,
          (Math.random() - 0.5) * 20 + 6,
          -(38 + Math.random() * 28),
          4.0 + Math.random() * 3.5,
          col,
          0.95 + Math.random() * 0.55
        );
      }
      if (flare.burnTimer <= 0) {
        flares.splice(i, 1);
      }
      continue;
    }

    let touchedThisFrame = false;
    for (let s = 0; s < 2; s++) {
      if (stepFlareSubstep(flare, subFrames, arenaKey, curArena)) {
        touchedThisFrame = true;
      }
    }

    if (flare.y + flare.radius >= abyssY) {
      const pal = getFlarePalette(flare.flareType);
      setKillstreakNotification(
        '[FLARA] W PRZEPASCI',
        'FLARA W PRZEPASCI - SPROBUJ PONOWNIE',
        '#f59e0b',
        2.8,
        pal.streakId
      );
      flares.splice(i, 1);
      continue;
    }

    if (flare.touchedWalkable) {
      flare.settleTimer += safeDt;
      if (touchedThisFrame) {
        flare.vx *= 0.85;
      }
      const speed = Math.hypot(flare.vx, flare.vy);
      if ((speed <= TACTICAL_FLARE_CONFIG.settleSpeedThreshold && Math.abs(flare.vy) <= 1.2) ||
          flare.settleTimer >= TACTICAL_FLARE_CONFIG.maxSettleTimerSec) {
        if (!igniteTacticalFlare(flare)) {
          flares.splice(i, 1);
        }
      }
    }
  }

  const puffs = tacticalFlareState.smokePuffs;
  for (let i = puffs.length - 1; i >= 0; i--) {
    const p = puffs[i];
    p.life -= safeDt;
    if (p.life <= 0) {
      puffs.splice(i, 1);
      continue;
    }
    p.x += p.vx * safeDt;
    p.y += p.vy * safeDt;
    p.vx *= 0.985;
    p.r += safeDt * 7.2;
  }
}

/**
 * Rysuje flare trzymana w dloni postaci (100% GPU-safe, zero shadowBlur/gradientow/clip).
 */
export function drawHandheldTacticalFlare(ctx, x, y, scale = 1.0, facing = 1, flareType = 'MORTAR_STRIKE') {
  if (!ctx) return;
  const pal = getFlarePalette(flareType);
  const fDir = facing < 0 ? -1 : 1;
  const tNow = performance.now() * 0.014;

  ctx.save();
  try {
    ctx.translate(x, y);
    ctx.scale(scale, scale * fDir);
    ctx.rotate(-0.32);

    ctx.fillStyle = pal.bodyColor;
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 0.85;
    ctx.fillRect(-1.8, -6.5, 3.6, 11.0);
    ctx.strokeRect(-1.8, -6.5, 3.6, 11.0);

    ctx.fillStyle = pal.bandColor;
    ctx.fillRect(-1.5, -2.0, 3.0, 2.4);

    ctx.fillStyle = pal.tipColor;
    ctx.beginPath();
    ctx.arc(0, -7.2, 2.1, 0, Math.PI * 2);
    ctx.fill();

    for (let s = 0; s < 3; s++) {
      const ang = tNow + s * 2.1;
      const dist = 3.2 + (s % 2) * 1.4;
      ctx.fillStyle = s === 0 ? '#ffffff' : pal.sparkColor;
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * dist * 0.55, -7.5 - Math.abs(Math.sin(ang)) * dist, 1.05, 0, Math.PI * 2);
      ctx.fill();
    }
  } finally {
    ctx.restore();
  }
}

function tracePreviewSegmentHit(x1, y1, x2, y2, arenaKey, groundY) {
  let best = null;
  if (arenaKey === 'ARENA_1') {
    for (let i = 0; i < ARENA_1_MOUNTAINS.length; i++) {
      const m = ARENA_1_MOUNTAINS[i];
      if (!m || !Array.isArray(m.polygon) || m.polygon.length < 3) continue;
      const hit = getSegmentPolygonIntersection(x1, y1, x2, y2, m.polygon, m._polyBounds || null);
      if (hit && hit.hit && (!best || hit.t < best.t)) {
        best = hit;
      }
    }
    return best;
  }

  const plats = ARENA_PLATFORMS || [];
  for (let i = 0; i < plats.length; i++) {
    const plat = plats[i];
    if (!plat || plat.solid === false || plat.ignoreProjectiles || plat.isVine) continue;
    if (plat.intact === false || plat.destroyed || (typeof plat.hp === 'number' && plat.hp <= 0)) continue;
    if (plat.isClosedPolygon && Array.isArray(plat.polygon)) {
      const hit = getSegmentPolygonIntersection(x1, y1, x2, y2, plat.polygon, plat._polyBounds || null);
      if (hit && hit.hit && (!best || hit.t < best.t)) {
        best = hit;
      }
      continue;
    }
    const px = plat.x ?? 0;
    const pw = plat.w ?? 60;
    if (Math.max(x1, x2) < px || Math.min(x1, x2) > px + pw) continue;
    const topY = (plat.surfacePoints && typeof getPlatformSurfaceY === 'function')
      ? getPlatformSurfaceY(plat, (x1 + x2) * 0.5, groundY)
      : ((plat.y !== undefined) ? plat.y : (groundY - (plat.relY || 0)));
    if (y2 >= y1 && y1 <= topY && y2 >= topY) {
      const dy = y2 - y1;
      const t = dy > 0.001 ? clamp((topY - y1) / dy, 0, 1) : 0;
      if (!best || t < best.t) {
        best = { hit: true, t, x: x1 + (x2 - x1) * t, y: topY, nx: 0, ny: -1 };
      }
    }
  }

  if (y2 >= groundY && y1 <= groundY) {
    const gx = (x1 + x2) * 0.5;
    const hasG = (arenaKey !== 'ARENA_2' && arenaKey !== 'ARENA_4' && arenaKey !== 'ARENA_5') &&
      ((typeof isGroundAt === 'function') ? isGroundAt(gx, 2) : true);
    if (hasG) {
      const dy = y2 - y1;
      const t = dy > 0.001 ? clamp((groundY - y1) / dy, 0, 1) : 0;
      if (!best || t < best.t) {
        best = { hit: true, t, x: x1 + (x2 - x1) * t, y: groundY, nx: 0, ny: -1 };
      }
    }
  }
  return best;
}

/**
 * Rysuje wyrazny, przerywany podglad luku rzutu flara w kolorze wsparcia (100% GPU-safe).
 */
export function drawTacticalFlareTrajectory(ctx, p, targetX, targetY, power = 1.0, flareType = 'MORTAR_STRIKE', handPos = null) {
  if (!ctx || !p) return;
  const pal = getFlarePalette(flareType);
  const pFacing = p.facing || 1;
  const startX = handPos ? handPos.x : (p.x + (p.w || 24) * 0.5 + pFacing * 14);
  const startY = handPos ? handPos.y : (p.y + (p.h || 70) * 0.42);
  const aimX = (typeof targetX === 'number' && !isNaN(targetX)) ? targetX : (startX + pFacing * 200);
  const aimY = (typeof targetY === 'number' && !isNaN(targetY)) ? targetY : (startY - 60);

  const vel = computeTacticalFlareLaunchVelocity(p, startX, startY, aimX, aimY, power);
  const curArena = (typeof getActiveArena === 'function') ? getActiveArena() : null;
  const arenaKey = getArenaKeyForFlares(curArena);
  const baseGroundY = (arenaKey === 'ARENA_3' && typeof getRiverbankGroundY === 'function')
    ? getRiverbankGroundY(aimX)
    : (GROUND_Y || 960);

  const pts = [{ x: startX, y: startY }];
  let impactPt = null;
  let prevX = startX;
  let prevY = startY;
  const maxSteps = 22;
  const stepFrames = 2.6;

  for (let s = 1; s <= maxSteps; s++) {
    const tF = s * stepFrames;
    const nx = startX + vel.vx * tF;
    const ny = startY + vel.vy * tF + 0.5 * vel.grav * tF * tF;
    const hit = tracePreviewSegmentHit(prevX, prevY, nx, ny, arenaKey, baseGroundY);
    if (hit && hit.hit) {
      pts.push({ x: hit.x, y: hit.y });
      impactPt = { x: hit.x, y: hit.y };
      break;
    }
    pts.push({ x: nx, y: ny });
    prevX = nx;
    prevY = ny;
  }

  ctx.save();
  try {
    ctx.font = '900 10.5px monospace';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#050810';
    ctx.lineWidth = 2.5;
    ctx.fillStyle = pal.bandColor;
    ctx.strokeText(pal.handLabel, startX, startY - 26);
    ctx.fillText(pal.handLabel, startX, startY - 26);

    if (pts.length >= 2) {
      ctx.lineCap = 'round';
      if (typeof ctx.setLineDash === 'function') ctx.setLineDash([7, 5]);
      ctx.strokeStyle = 'rgba(5, 8, 16, 0.72)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();

      ctx.strokeStyle = pal.accentColor;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
      if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);
    }

    for (let i = 1; i < pts.length; i++) {
      const alpha = Math.max(0.24, 0.90 - (i / maxSteps) * 0.60);
      const rad = Math.max(2.0, 3.6 - i * 0.08);
      ctx.fillStyle = `rgba(${pal.arcRgb}, ${alpha})`;
      ctx.beginPath();
      ctx.arc(pts[i].x, pts[i].y, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    if (impactPt) {
      ctx.strokeStyle = '#050810';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(impactPt.x, impactPt.y, 11, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = pal.bandColor;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(impactPt.x, impactPt.y, 11, 0, Math.PI * 2);
      ctx.stroke();
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Renderuje lecace i palace sie flary oraz slupy kolorowego dymu w swiecie gry (100% GPU-safe).
 */
export function drawTacticalFlaresWorld(ctx, camera = null) {
  if (!ctx) return;
  const flares = tacticalFlareState.activeFlares;
  const puffs = tacticalFlareState.smokePuffs;
  if (flares.length === 0 && puffs.length === 0) return;

  ctx.save();
  try {
    // 1. Kleby kolorowego dymu (FIFO <= 72, dwuwarstwowe solid-alpha bez gradientow)
    for (let i = 0; i < puffs.length; i++) {
      const smk = puffs[i];
      const frac = clamp(smk.life / Math.max(0.05, smk.maxLife), 0, 1);
      ctx.globalAlpha = frac * 0.36;
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(smk.x, smk.y + smk.r * 0.16, smk.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = frac * 0.56;
      ctx.fillStyle = smk.color;
      ctx.beginPath();
      ctx.arc(smk.x, smk.y - smk.r * 0.10, smk.r * 0.84, 0, Math.PI * 2);
      ctx.fill();
    }

    const tNow = performance.now() * 0.015;
    // 2. Same tubki flar (lecace oraz palace sie na powierzchni kolizji)
    for (let i = 0; i < flares.length; i++) {
      const f = flares[i];
      const pal = getFlarePalette(f.flareType);
      const isBurning = (f.state === 'BURNING');

      if (isBurning) {
        const pulse = 0.5 + 0.5 * Math.sin(tNow + i * 1.7);
        ctx.globalAlpha = 0.65 + pulse * 0.30;
        ctx.strokeStyle = pal.accentColor;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.ellipse(f.x, f.y + 4, 18 + pulse * 4, 5.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.save();
      try {
        ctx.translate(f.x, f.y);
        ctx.rotate(isBurning ? 0.14 : f.rot);

        ctx.globalAlpha = 1.0;
        ctx.fillStyle = pal.bodyColor;
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 1.1;
        ctx.fillRect(-3, -6, 6, 11);
        ctx.strokeRect(-3, -6, 6, 11);

        ctx.fillStyle = pal.bandColor;
        ctx.fillRect(-2.5, -1.5, 5, 2.6);

        ctx.fillStyle = pal.tipColor;
        ctx.beginPath();
        ctx.arc(0, -6.5, isBurning ? 2.8 : 1.9, 0, Math.PI * 2);
        ctx.fill();

        if (isBurning) {
          for (let s = 0; s < 3; s++) {
            const ang = tNow * 1.4 + s * 2.09;
            ctx.fillStyle = s === 0 ? '#ffffff' : pal.sparkColor;
            ctx.beginPath();
            ctx.arc(Math.cos(ang) * 4.2, -7.2 - Math.abs(Math.sin(ang)) * 5.2, 1.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } finally {
        ctx.restore();
      }

      if (isBurning) {
        ctx.globalAlpha = 0.92;
        ctx.font = '700 9.5px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#0f121a';
        ctx.fillRect(f.x - 40, f.y - 24, 80, 13);
        ctx.fillStyle = pal.tipColor;
        ctx.fillText(pal.worldTag, f.x, f.y - 14);
      }
    }
  } finally {
    ctx.restore();
  }
}
