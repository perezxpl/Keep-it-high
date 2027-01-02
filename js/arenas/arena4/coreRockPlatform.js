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

import { ARENA_4_ABYSS_DEATH_Y } from './layout.js';
import {
  WALKABLE_POLYGON_NY_THRESHOLD,
  resolveAABBvsClosedPolygon
} from '../../obstacles/polygonCollision.js';
import { getPlayerColliderHeight } from '../../player/postureClearance.js';
import { planetoidStates } from './planetoidPhysics.js';
import { minorPlanetoidStates } from './minorPlanetoids.js';

export const CORE_ROCK_PLATFORM_RADIUS = 90;
export const CORE_ROCK_PLATFORM_DRAW_SIZE = 214;
export const CORE_ROCK_PLATFORM_DRAW_HALF = 107; // CORE_ROCK_DRAW_SIZE (214) * 0.5
export const CORE_ROCK_PLANETOID_MARGIN = 6; // bezpieczenstwo poza promieniem P-01..P-03 i M-01..M-04
export const CORE_ROCK_BOUNCE_RESTITUTION = 0.42; // lekkie, masywne odbicie bez efektu pinballa
export const CORE_ROCK_BOUNCE_MIN_NORMAL_SPEED = 32; // px/s minimalny odskok po kontakcie
export const CORE_ROCK_BOUNCE_MAX_NORMAL_SPEED = 120; // px/s twardy sufit normalnego odbicia
export const CORE_ROCK_MAX_SPEED = 240; // px/s twardy sufit calkowitej predkosci dryfu
export const CORE_ROCK_MIN_SPEED = 55; // px/s anti-stall dolna granica dryfu
export const CORE_ROCK_MAX_ANGULAR_SPEED = 0.70; // rad/s miekki clamp obrotu ciezkiego glazu
export const CORE_ROCK_BOUNCE_FX_COOLDOWN = 0.18; // s cooldown czasteczek przy slizgu po skorupie
// Niewidoczna wewnetrzna ramka utrzymania skaly na arenie (ZERO rysowanych linii/ramek)
export const CORE_ROCK_BOUNDS = Object.freeze({
  minX: 360,
  maxX: 7240,
  minY: 300,
  maxY: 3860
});
const CORE_ROCK_ABYSS_GUARD_Y = CORE_ROCK_BOUNDS.maxY;
const CORE_ROCK_TOP_GUARD_Y = CORE_ROCK_BOUNDS.minY;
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
const _crushScratch = { ps: null, dx: 0, dy: 0 };
let _ridersRef = null;

function clampVal(v, minV, maxV) {
  return v < minV ? minV : (v > maxV ? maxV : v);
}

function clampCoreRockSpeed(rock, minSpeedFloor = CORE_ROCK_BOUNCE_MIN_NORMAL_SPEED) {
  const spdSq = rock.vx * rock.vx + rock.vy * rock.vy;
  if (spdSq > CORE_ROCK_MAX_SPEED * CORE_ROCK_MAX_SPEED) {
    const inv = CORE_ROCK_MAX_SPEED / Math.sqrt(spdSq);
    rock.vx *= inv;
    rock.vy *= inv;
  } else if (spdSq > 1e-6 && spdSq < minSpeedFloor * minSpeedFloor) {
    const inv = minSpeedFloor / Math.sqrt(spdSq);
    rock.vx *= inv;
    rock.vy *= inv;
  } else if (spdSq <= 1e-6) {
    rock.vx = rock.entrySide === 'LEFT' ? minSpeedFloor : -minSpeedFloor;
    rock.vy = 0;
  }
}

function resolveSinglePlanetoidCoreBounce(rock, ps, rockRadius, stateAcc, outResult) {
  const minDist = ps.radius + rockRadius + CORE_ROCK_PLANETOID_MARGIN;
  const dx = rock.x - ps.cx;
  const dy = rock.y - ps.cy;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist) return false;

  const dist = Math.sqrt(distSq);
  let nx;
  let ny;
  if (dist > 1e-4) {
    nx = dx / dist;
    ny = dy / dist;
  } else {
    nx = rock.vx >= 0 ? -1 : 1;
    ny = 0;
  }

  // 1. Twarda separacja na zewnetrzna obwiednie planetoidy (0 przenikania)
  rock.x = ps.cx + nx * minDist;
  rock.y = ps.cy + ny * minDist;

  // 2. Predkosc wzgledna wzgledem planetoidy (translacja + obrot powierzchni)
  const pVx = ps.vx || 0;
  const pVy = ps.vy || 0;
  const pOmega = ps.angularVelocity || 0;
  const surfTangVx = -pOmega * (ny * ps.radius);
  const surfTangVy = pOmega * (nx * ps.radius);

  const rvx = rock.vx - pVx;
  const rvy = rock.vy - pVy;
  const vn = rvx * nx + rvy * ny;

  if (vn < 0) {
    const incoming = -vn;
    if (incoming > stateAcc.maxImpact) stateAcc.maxImpact = incoming;

    // Lekkie, masywne odbicie skladowej normalnej (restitution 0.42, bez pinballa)
    const bounceSpeed = clampVal(
      incoming * CORE_ROCK_BOUNCE_RESTITUTION,
      CORE_ROCK_BOUNCE_MIN_NORMAL_SPEED,
      CORE_ROCK_BOUNCE_MAX_NORMAL_SPEED
    );
    rock.vx += (bounceSpeed - vn) * nx;
    rock.vy += (bounceSpeed - vn) * ny;

    // Subtelny wplyw obrotu skorupy planetoidy i impuls katowy ze skladowej stycznej
    rock.vx += surfTangVx * 0.16;
    rock.vy += surfTangVy * 0.16;
    const tangVel = -rvx * ny + rvy * nx;
    const spinDelta = (tangVel / Math.max(180, rockRadius * 4.5)) * 0.22 - pOmega * 0.2;
    rock.angularVel = clampVal(
      (rock.angularVel || 0) + spinDelta,
      -CORE_ROCK_MAX_ANGULAR_SPEED,
      CORE_ROCK_MAX_ANGULAR_SPEED
    );

    // Ochrona przed natychmiastowym odbiciem prosto w dolna strefe graniczna
    if (ny > 0.25 && rock.y > CORE_ROCK_ABYSS_GUARD_Y - 700 && rock.vy > 0) {
      rock.vy *= 0.46;
      const sideSign = Math.abs(rock.vx) > 8 ? (rock.vx > 0 ? 1 : -1) : (nx >= 0 ? 1 : -1);
      rock.vx += sideSign * 22;
    }
    if (ny < -0.25 && rock.y < CORE_ROCK_TOP_GUARD_Y + 140 && rock.vy < -75) {
      rock.vy *= 0.55;
    }
  } else if (vn < 12) {
    rock.vx += nx * 16;
    rock.vy += ny * 16;
  }

  // 3. Twardy sufit i anti-stall predkosci (brak rozpedzania w pinball i brak spadku ponizej 55 px/s)
  clampCoreRockSpeed(rock, CORE_ROCK_MIN_SPEED);

  stateAcc.hitCount++;
  stateAcc.anyHit = true;

  if (outResult) {
    outResult.hit = true;
    outResult.count = stateAcc.hitCount;
    outResult.contactX = ps.cx + nx * ps.radius;
    outResult.contactY = ps.cy + ny * ps.radius;
    outResult.nx = nx;
    outResult.ny = ny;
    outResult.impactSpeed = stateAcc.maxImpact;
  }
  return true;
}

const _bounceAccScratch = { anyHit: false, hitCount: 0, maxImpact: 0 };

/**
 * Bezalokacyjna, 2-iteracyjna detekcja kolizji, twarda separacja i lekkie
 * fizyczne odbicie aktywnej skaly z modulem od wszystkich 7 planetoid (P-01..P-03 + M-01..M-04).
 * Zwraca przekazany obiekt `outResult` (zero alokacji w update()).
 */
export function resolveCoreRockPlanetoidCollisions(rock, dt, outResult = null) {
  if (outResult) {
    outResult.hit = false;
    outResult.emitFx = false;
    outResult.count = 0;
    outResult.contactX = 0;
    outResult.contactY = 0;
    outResult.nx = 0;
    outResult.ny = 0;
    outResult.impactSpeed = 0;
  }
  if (!rock || !rock.active) return outResult;

  const safeDt = dt > 0 ? dt : 0;
  if (rock.bounceFxCooldown > 0) {
    rock.bounceFxCooldown = Math.max(0, rock.bounceFxCooldown - safeDt);
  }

  const rockRadius = rock.radius > 0 ? rock.radius : CORE_ROCK_PLATFORM_RADIUS;
  _bounceAccScratch.anyHit = false;
  _bounceAccScratch.hitCount = 0;
  _bounceAccScratch.maxImpact = 0;

  // 2 krotkie iteracje gwarantuja brak przenikania nawet przy zblizeniu do 2 planetoid naraz
  for (let iter = 0; iter < 2; iter++) {
    let iterHit = false;
    for (let pi = 0; pi < planetoidStates.length; pi++) {
      const ps = planetoidStates[pi];
      if (!ps) continue;
      if (resolveSinglePlanetoidCoreBounce(rock, ps, rockRadius, _bounceAccScratch, outResult)) {
        iterHit = true;
      }
    }
    for (let mi = 0; mi < minorPlanetoidStates.length; mi++) {
      const mp = minorPlanetoidStates[mi];
      if (!mp) continue;
      if (resolveSinglePlanetoidCoreBounce(rock, mp, rockRadius, _bounceAccScratch, outResult)) {
        iterHit = true;
      }
    }
    if (!iterHit) break;
  }

  if (_bounceAccScratch.anyHit) {
    rock.bounceCount = (rock.bounceCount || 0) + 1;
    if (outResult && rock.bounceFxCooldown <= 0) {
      outResult.emitFx = true;
      rock.bounceFxCooldown = CORE_ROCK_BOUNCE_FX_COOLDOWN;
    }
  }

  return outResult;
}

/**
 * Niewidoczne, ciezkie odbijanie aktywnej skaly od wewnetrznych granic mapy
 * [CORE_ROCK_BOUNDS.minX..maxX] x [CORE_ROCK_BOUNDS.minY..maxY].
 * Gwarantuje, ze skala NIGDY nie wylatuje poza arene i nie znika z ekranu.
 */
export function resolveCoreRockArenaBounds(rock, _dt = 0, outResult = null) {
  if (!rock || !rock.active) return false;
  const minX = CORE_ROCK_BOUNDS.minX;
  const maxX = CORE_ROCK_BOUNDS.maxX;
  const minY = CORE_ROCK_BOUNDS.minY;
  const maxY = CORE_ROCK_BOUNDS.maxY;
  let bounced = false;
  let nx = 0;
  let ny = 0;
  let impact = 0;

  if (rock.x <= minX) {
    rock.x = minX;
    if (rock.vx < 0) {
      impact = Math.max(impact, -rock.vx);
      rock.vx = clampVal(-rock.vx * CORE_ROCK_BOUNCE_RESTITUTION, CORE_ROCK_BOUNCE_MIN_NORMAL_SPEED, CORE_ROCK_BOUNCE_MAX_NORMAL_SPEED);
      rock.vy += (rock.y < 2200 ? 18 : -18);
      rock.angularVel = clampVal((rock.angularVel || 0) + 0.06, -CORE_ROCK_MAX_ANGULAR_SPEED, CORE_ROCK_MAX_ANGULAR_SPEED);
      bounced = true;
      nx = 1;
    }
  } else if (rock.x >= maxX) {
    rock.x = maxX;
    if (rock.vx > 0) {
      impact = Math.max(impact, rock.vx);
      rock.vx = -clampVal(rock.vx * CORE_ROCK_BOUNCE_RESTITUTION, CORE_ROCK_BOUNCE_MIN_NORMAL_SPEED, CORE_ROCK_BOUNCE_MAX_NORMAL_SPEED);
      rock.vy += (rock.y < 2200 ? 18 : -18);
      rock.angularVel = clampVal((rock.angularVel || 0) - 0.06, -CORE_ROCK_MAX_ANGULAR_SPEED, CORE_ROCK_MAX_ANGULAR_SPEED);
      bounced = true;
      nx = -1;
    }
  }

  if (rock.y <= minY) {
    rock.y = minY;
    if (rock.vy < 0) {
      impact = Math.max(impact, -rock.vy);
      rock.vy = clampVal(-rock.vy * CORE_ROCK_BOUNCE_RESTITUTION, CORE_ROCK_BOUNCE_MIN_NORMAL_SPEED, CORE_ROCK_BOUNCE_MAX_NORMAL_SPEED);
      rock.vx += (rock.x < 3800 ? 18 : -18);
      bounced = true;
      ny = 1;
    }
  } else if (rock.y >= maxY) {
    rock.y = maxY;
    if (rock.vy > 0) {
      impact = Math.max(impact, rock.vy);
      rock.vy = -clampVal(rock.vy * CORE_ROCK_BOUNCE_RESTITUTION, CORE_ROCK_BOUNCE_MIN_NORMAL_SPEED, CORE_ROCK_BOUNCE_MAX_NORMAL_SPEED);
      rock.vx += (rock.x < 3800 ? 18 : -18);
      bounced = true;
      ny = -1;
    }
  }

  if (bounced) {
    rock.bounceCount = (rock.bounceCount || 0) + 1;
    clampCoreRockSpeed(rock, CORE_ROCK_MIN_SPEED);
    if (outResult && rock.bounceFxCooldown <= 0) {
      outResult.hit = true;
      outResult.emitFx = true;
      outResult.contactX = rock.x - nx * (rock.radius || CORE_ROCK_PLATFORM_RADIUS) * 0.5;
      outResult.contactY = rock.y - ny * (rock.radius || CORE_ROCK_PLATFORM_RADIUS) * 0.5;
      outResult.nx = nx;
      outResult.ny = ny;
      outResult.impactSpeed = impact;
      rock.bounceFxCooldown = CORE_ROCK_BOUNCE_FX_COOLDOWN;
    }
  }
  return bounced;
}

/**
 * Miekke odbicie luznego Modulu Dzial od lewej, prawej i gornej granicy strefy roboczej.
 * Dolna otchlan ARENA_4_ABYSS_DEATH_Y pozostaje otwarta (reset cyklu po upadku).
 */
export function resolveLooseModuleArenaBounds(module) {
  if (!module || !module.active) return;
  if (module.x < CORE_ROCK_BOUNDS.minX) {
    module.x = CORE_ROCK_BOUNDS.minX;
    if (module.vx < 0) module.vx = Math.abs(module.vx) * 0.55;
  } else if (module.x > CORE_ROCK_BOUNDS.maxX) {
    module.x = CORE_ROCK_BOUNDS.maxX;
    if (module.vx > 0) module.vx = -Math.abs(module.vx) * 0.55;
  }
  if (module.y < CORE_ROCK_BOUNDS.minY) {
    module.y = CORE_ROCK_BOUNDS.minY;
    if (module.vy < 0) module.vy = Math.abs(module.vy) * 0.55;
  }
}

/**
 * Miekka ochrona gornej/dolnej krawedzi strefy gry (zachowany eksport kompatybilnosci).
 */
export function applyCoreRockVerticalSafety(rock, dt) {
  resolveCoreRockArenaBounds(rock, dt, null);
}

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

function findPressedPlanetoid(c, pW, pH, outCrush = _crushScratch) {
  outCrush.ps = null;
  outCrush.dx = 0;
  outCrush.dy = 0;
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
      if (hit && hit.hit) {
        outCrush.ps = ps;
        outCrush.dx = hit.dx || 0;
        outCrush.dy = hit.dy || 0;
        return outCrush;
      }
    }
  }
  for (let mi = 0; mi < minorPlanetoidStates.length; mi++) {
    const mp = minorPlanetoidStates[mi];
    if (!mp || !mp.platform) continue;
    const checkR = mp.radius + 70;
    const dx = cx - mp.cx;
    const dy = cy - mp.cy;
    if (dx * dx + dy * dy > checkR * checkR) continue;
    const plat = mp.platform;
    if (!plat.isClosedPolygon || !Array.isArray(plat.polygon)) continue;
    const b = plat._polyBounds;
    if (b && (c.x + pW <= b.minX || c.x >= b.maxX || c.y + pH <= b.minY || c.y >= b.maxY)) continue;
    const hit = resolveAABBvsClosedPolygon(c.x, c.y, pW, pH, plat.polygon, b);
    if (hit && hit.hit) {
      outCrush.ps = mp;
      outCrush.dx = hit.dx || 0;
      outCrush.dy = hit.dy || 0;
      return outCrush;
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
    if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) continue;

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
      // Kolizja postaci z planetoida ma bezwzgledne pierwszenstwo nad carry ze skaly
      const carryCrush = findPressedPlanetoid(c, pW, pH);
      if (carryCrush && carryCrush.ps) {
        c.x += carryCrush.dx;
        c.y += carryCrush.dy;
        c.currentPlatform = null;
        c.onGround = false;
      }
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

    const crush = findPressedPlanetoid(c, pW, pH);
    if (crush && crush.ps) {
      const crushPs = crush.ps;
      // Wypchnij postac na zewnatrz planetoidy (priorytet kolizji planetoidy)
      c.x = beforeX;
      c.y = beforeY;
      const postCrush = findPressedPlanetoid(c, pW, pH);
      if (postCrush && postCrush.ps) {
        c.x += postCrush.dx;
        c.y += postCrush.dy;
      }
      c.currentPlatform = null;
      c.onGround = false;

      // Delikatnie odsun sama skale od planetoidy bez powrotu na gumke
      const awayX = rock.x - crushPs.cx;
      const awayY = rock.y - crushPs.cy;
      const awayLen = Math.sqrt(awayX * awayX + awayY * awayY) || 1;
      const anx = awayX / awayLen;
      const any = awayY / awayLen;
      const pushLen = Math.sqrt(res.dx * res.dx + res.dy * res.dy) + 12;
      rock.x += anx * pushLen;
      rock.y += any * pushLen;
      rock.bounceCount = (rock.bounceCount || 0) + 1;
      const vnOut = rock.vx * anx + rock.vy * any;
      if (vnOut < CORE_ROCK_BOUNCE_MIN_NORMAL_SPEED) {
        rock.vx += (CORE_ROCK_BOUNCE_MIN_NORMAL_SPEED - vnOut) * anx;
        rock.vy += (CORE_ROCK_BOUNCE_MIN_NORMAL_SPEED - vnOut) * any;
      }
      syncCoreRockPlatform(rock, true);
    } else if (res.ny < WALKABLE_POLYGON_NY_THRESHOLD && (c.vy || 0) >= -0.5) {
      c.vy = 0;
      c.onGround = true;
      c.currentPlatform = coreRockPlatform;
    } else if (res.ny > 0.5 && (c.vy || 0) < 0) {
      c.vy = 0;
    }
  }
}
