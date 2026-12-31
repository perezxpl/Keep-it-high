// =========================================================================
// ARENAS/ARENA4/COREROCKPLATFORM.JS - PLATFORMOWY KOLIDER SKALY Z MODULEM
// Czysty modul DAG (bez cykli). ZERO shadowBlur, ZERO gradientow,
// ZERO Math.hypot, ZERO alokacji w update(). ZERO EMOJIS.
//
// Udostepnia pojedynczy, prealokowany zamkniety wielokat kolizyjny (CW)
// dopasowany 1:1 do widocznego konturu sprite'a assets/arena4/core_rock.webp:
// - Gdy skala jest aktywna (HP > 0, Fazy 1-3): pelnoprawny przystanek (platforma),
//   gracze/boty moga na niej ladowac, stac, jechac z dryfem/obrotem i zeskoczyc.
// - Gdy skala peka (0% HP, Faza 4): natychmiastowe parkowanie kolidera
//   i zwolnienie oparcia (onGround = false, currentPlatform = null) w tej samej klatce.
// - blocksBullets = false, ignoreProjectiles = true: strzaly w dol spod stop
//   nie sa polykane przez computeMuzzleOcclusion i zawsze trafiaja arena4.onBulletHit.
// =========================================================================

import {
  WALKABLE_POLYGON_NY_THRESHOLD,
  resolveAABBvsClosedPolygon
} from '../../obstacles/polygonCollision.js';
import { getPlayerColliderHeight } from '../../player/postureClearance.js';
import { planetoidStates } from './planetoidPhysics.js';

export const CORE_ROCK_PLATFORM_RADIUS = 64;
export const CORE_ROCK_PLATFORM_DRAW_HALF = 76; // CORE_ROCK_DRAW_SIZE (152) * 0.5
const PARKED_COORD = -99999;

// 12-wierzcholkowy profil promieniowy zmierzony bezposrednio z alfy nowego kanciastego core_rock.webp
// (katy od -PI + (i + 0.5) * 2PI/12, kolejnosc CW w ukladzie +Y w dol, scisle wypukly).
const CORE_ROCK_RADIAL_PROFILE = Object.freeze([
  0.872, 0.898, 0.776, 0.797, 0.935, 0.852,
  0.776, 0.758, 0.737, 0.716, 0.758, 0.742
]);

const _polygon = new Array(CORE_ROCK_RADIAL_PROFILE.length);
for (let i = 0; i < CORE_ROCK_RADIAL_PROFILE.length; i++) {
  const ang = -Math.PI + (i + 0.5) * ((Math.PI * 2) / CORE_ROCK_RADIAL_PROFILE.length);
  const r = CORE_ROCK_PLATFORM_DRAW_HALF * CORE_ROCK_RADIAL_PROFILE[i];
  _polygon[i] = {
    x: PARKED_COORD,
    y: PARKED_COORD,
    localX: Math.cos(ang) * r,
    localY: Math.sin(ang) * r
  };
}

const _polyBounds = {
  minX: PARKED_COORD,
  maxX: PARKED_COORD,
  minY: PARKED_COORD,
  maxY: PARKED_COORD
};

export const coreRockPlatform = {
  id: 'a4_turret_core_rock',
  name: 'Skala z Modulem Dzial',
  zone: 'turret_core_event',
  type: 'orbital_rock',
  isClosedPolygon: true,
  isOrbitalRock: true,
  isCoreRock: true,
  isDriftingAsteroid: false,
  isDynamicDebris: false,
  excludeFromNavGraph: true,
  polygon: _polygon,
  surfacePoints: null,
  _polyBounds,
  _minX: PARKED_COORD,
  _maxX: PARKED_COORD,
  _minY: PARKED_COORD,
  _maxY: PARKED_COORD,
  x: PARKED_COORD,
  y: PARKED_COORD,
  w: 0,
  h: 0,
  width: 0,
  height: 0,
  thickness: CORE_ROCK_PLATFORM_RADIUS * 2,
  angle: 0,
  solid: false,
  isPlatform: true,
  isGround: true,
  oneWay: false,
  isDropThrough: false,
  allowDropThrough: false,
  blocksMovement: false,
  blocksBullets: false,
  blocksCeiling: false,
  ignoreProjectiles: true,
  indestructible: false
};

const _mtvScratch = { vy: 0, prevBottom: 0, prevX: 0, prevY: 0 };
let _ridersRef = null;

export function registerCoreRockCombatants(combatants) {
  _ridersRef = Array.isArray(combatants) ? combatants : null;
}

export function releaseCombatantsFromCoreRock(combatants = _ridersRef) {
  if (!Array.isArray(combatants)) return;
  for (let i = 0; i < combatants.length; i++) {
    const c = combatants[i];
    if (!c) continue;
    if (c.currentPlatform === coreRockPlatform) {
      c.currentPlatform = null;
      c.onGround = false;
    }
  }
}

export function syncCoreRockPlatform(rock, active = !!(rock && rock.active)) {
  if (!active || !rock || !rock.active) {
    parkCoreRockPlatform();
    return;
  }

  const cx = rock.x;
  const cy = rock.y;
  const c = Math.cos(rock.angle || 0);
  const s = Math.sin(rock.angle || 0);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < _polygon.length; i++) {
    const pt = _polygon[i];
    const wx = cx + pt.localX * c - pt.localY * s;
    const wy = cy + pt.localX * s + pt.localY * c;
    pt.x = wx;
    pt.y = wy;
    if (wx < minX) minX = wx;
    if (wx > maxX) maxX = wx;
    if (wy < minY) minY = wy;
    if (wy > maxY) maxY = wy;
  }

  _polyBounds.minX = minX;
  _polyBounds.maxX = maxX;
  _polyBounds.minY = minY;
  _polyBounds.maxY = maxY;
  coreRockPlatform._minX = minX;
  coreRockPlatform._maxX = maxX;
  coreRockPlatform._minY = minY;
  coreRockPlatform._maxY = maxY;
  const w = maxX - minX;
  const h = maxY - minY;
  coreRockPlatform.x = minX;
  coreRockPlatform.y = minY;
  coreRockPlatform.w = w;
  coreRockPlatform.h = h;
  coreRockPlatform.width = w;
  coreRockPlatform.height = h;
  coreRockPlatform.solid = true;
  coreRockPlatform.blocksMovement = true;
  coreRockPlatform.blocksCeiling = true;
  coreRockPlatform.blocksBullets = false;
  coreRockPlatform.ignoreProjectiles = true;
}

export function parkCoreRockPlatform(combatants = _ridersRef) {
  for (let i = 0; i < _polygon.length; i++) {
    _polygon[i].x = PARKED_COORD;
    _polygon[i].y = PARKED_COORD;
  }
  _polyBounds.minX = PARKED_COORD;
  _polyBounds.maxX = PARKED_COORD;
  _polyBounds.minY = PARKED_COORD;
  _polyBounds.maxY = PARKED_COORD;
  coreRockPlatform._minX = PARKED_COORD;
  coreRockPlatform._maxX = PARKED_COORD;
  coreRockPlatform._minY = PARKED_COORD;
  coreRockPlatform._maxY = PARKED_COORD;
  coreRockPlatform.x = PARKED_COORD;
  coreRockPlatform.y = PARKED_COORD;
  coreRockPlatform.w = 0;
  coreRockPlatform.h = 0;
  coreRockPlatform.width = 0;
  coreRockPlatform.height = 0;
  coreRockPlatform.solid = false;
  coreRockPlatform.blocksMovement = false;
  coreRockPlatform.blocksCeiling = false;
  coreRockPlatform.blocksBullets = false;
  coreRockPlatform.ignoreProjectiles = true;

  releaseCombatantsFromCoreRock(combatants);
}

function findPressedPlanetoid(c, pW, pH) {
  const cx = c.x + pW * 0.5;
  const cy = c.y + pH * 0.5;
  for (let pi = 0; pi < planetoidStates.length; pi++) {
    const ps = planetoidStates[pi];
    if (!ps) continue;
    const checkR = ps.radius + 70;
    const dx = cx - ps.cx;
    const dy = cy - ps.cy;
    if (dx * dx + dy * dy > checkR * checkR) continue;
    const plats = ps.platforms;
    if (!Array.isArray(plats)) continue;
    for (let k = 0; k < plats.length; k++) {
      const plat = plats[k];
      if (!plat || !plat.isClosedPolygon || !Array.isArray(plat.polygon)) continue;
      const b = plat._polyBounds;
      if (b && (c.x + pW <= b.minX || c.x >= b.maxX || c.y + pH <= b.minY || c.y >= b.maxY)) continue;
      const hit = resolveAABBvsClosedPolygon(c.x, c.y, pW, pH, plat.polygon, b);
      if (hit && hit.hit) return ps;
    }
  }
  return null;
}

export function resolveCombatantsAgainstCoreRock(rock, prevX, prevY, prevAngle, combatants, pinnedOperator = null) {
  if (!rock || !rock.active || !coreRockPlatform.solid || !Array.isArray(combatants)) return;

  const stepDx = rock.x - prevX;
  const stepDy = rock.y - prevY;
  const stepDAng = (rock.angle || 0) - prevAngle;
  const cosD = Math.cos(stepDAng);
  const sinD = Math.sin(stepDAng);

  for (let ci = 0; ci < combatants.length; ci++) {
    const c = combatants[ci];
    if (!c || c.isDead || c.isRemote || (pinnedOperator && c === pinnedOperator)) continue;

    const pW = c.w || 24;
    const pH = getPlayerColliderHeight(c);
    const standingOnRock = !!(c.onGround && c.currentPlatform === coreRockPlatform);

    if (standingOnRock) {
      const feetRelX = (c.x + pW * 0.5) - prevX;
      const feetRelY = (c.y + pH) - prevY;
      const rotDx = feetRelX * (cosD - 1) - feetRelY * sinD;
      const rotDy = feetRelX * sinD + feetRelY * (cosD - 1);
      c.x += stepDx + rotDx;
      c.y += stepDy + rotDy;
    }

    if (
      c.x + pW <= _polyBounds.minX - 2 ||
      c.x >= _polyBounds.maxX + 2 ||
      c.y + pH <= _polyBounds.minY - 2 ||
      c.y >= _polyBounds.maxY + 2
    ) {
      continue;
    }

    _mtvScratch.vy = c.vy || 0;
    _mtvScratch.prevBottom = c.y + pH;
    _mtvScratch.prevX = c.x;
    _mtvScratch.prevY = c.y;
    const res = resolveAABBvsClosedPolygon(c.x, c.y, pW, pH, _polygon, _polyBounds, _mtvScratch);
    if (!res || !res.hit) continue;

    const beforeX = c.x;
    const beforeY = c.y;
    c.x += res.dx;
    c.y += res.dy;

    const crushPs = findPressedPlanetoid(c, pW, pH);
    if (crushPs) {
      c.x = beforeX;
      c.y = beforeY;
      const awayX = rock.x - crushPs.cx;
      const awayY = rock.y - crushPs.cy;
      const awayLen = Math.sqrt(awayX * awayX + awayY * awayY) || 1;
      const pushLen = Math.sqrt(res.dx * res.dx + res.dy * res.dy) + 12;
      rock.steerOffsetX += (awayX / awayLen) * pushLen;
      rock.steerOffsetY += (awayY / awayLen) * pushLen;
    } else if (res.ny < WALKABLE_POLYGON_NY_THRESHOLD && (c.vy || 0) >= -0.5) {
      c.vy = 0;
      c.onGround = true;
      c.currentPlatform = coreRockPlatform;
    } else if (res.ny > 0.5 && (c.vy || 0) < 0) {
      c.vy = 0;
    }
  }
}
