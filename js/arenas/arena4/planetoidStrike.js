// =========================================================================
// ARENAS/ARENA4/PLANETOIDSTRIKE.JS - KILLSTREAK ARENY 4: KONTROLA PLANETOIDY
// Podpiecie przy terminalu w rdzeniu na 12s (lub limit salw / zgon / odpiecie).
// Sterowanie: obrot planetoidy + celowanie dzialem w ograniczonym luku (+/-32..38 deg).
// 3 unikalne dziala: TWIN_AUTOCANNON (Odlamek), NAPALM_MORTAR (Kopalnia), RAILGUN (Bastion).
// Prealokowane pule pociskow i smug (0 alokacji w petli). ZERO EMOJIS.
// =========================================================================

import {
  ARENA_4_PLANETOID_DEFS,
  ARENA_4_PLATFORMS,
  ARENA_4_WORLD_W,
  ARENA_4_WORLD_H
} from './layout.js';
import {
  planetoidStates,
  getPlanetoidStateById,
  normalizeAngleDelta,
  applyPlanetoidRotationInPlace
} from './planetoidPhysics.js';
import {
  DRIFTING_ASTEROID_PLATFORMS,
  getDriftingAsteroidByPlatform,
  applyBulletImpulseToDriftingAsteroid,
  applyExplosionImpulseToDriftingAsteroids
} from './driftingAsteroids.js';
import {
  intersectSegmentWithClosedPolygon,
  pointInPolygon
} from '../../obstacles/polygonCollision.js';
import {
  registerArena4OrbitalHandler,
  getOrbitalEngineHooks
} from '../../killstreaks/arenaSpecialBridge.js';
import {
  setCameraOverride,
  clearCameraOverride,
  computeFitBoundsCamera
} from '../../cameraOverride.js';
import {
  orbitalFlakBlasts,
  orbitalFlakParticles,
  segHitScratch,
  closestPointOnSegmentToBox,
  spawnFlakBlast,
  spawnMuzzleSmokePuffs,
  stepFlakFx,
  tickP01BarrelVentSteam,
  resetFlakFx
} from './flakFx.js';
import {
  orbitalMortarBlasts, orbitalMortarParticles, orbitalMortarBomblets,
  P02_CLUSTER_COUNT, P02_CLUSTER_DAMAGE, P02_CLUSTER_RADIUS, P02_IGNORE_OWN_DIST,
  spawnMortarMuzzleFx, spawnMortarTrail, spawnMortarBlast, spawnMortarClusterBomblets,
  stepMortarBombletKinematics, stepMortarFx, tickP02BarrelSteam, resetMortarFx
} from './mortarFx.js';

export { orbitalFlakBlasts, orbitalFlakParticles, orbitalMortarBlasts, orbitalMortarParticles, orbitalMortarBomblets };

export const ORBITAL_CONTROL_DURATION = 16.0;
export const ORBITAL_PANORAMA_MIN_ZOOM = 0.08;
const MAX_ORBITAL_PROJECTILES = 48;
const MAX_ORBITAL_BEAMS = 8;
const P01_IGNORE_OWN_DIST = 180;
const P01_SHAKE_FIRE = 4.2;
const P01_SHAKE_BLAST = 6.5;
const P02_SHAKE_FIRE = 6.0;
const P02_SHAKE_BLAST = 11.5;
const P02_SHAKE_SUB = 3.0;

const ORBITAL_BARREL_X_PAD = 75;

export const ORBITAL_UNION_FIT_BOUNDS = (() => {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < ARENA_4_PLATFORMS.length; i++) {
    const plat = ARENA_4_PLATFORMS[i];
    if (!plat || !plat.planetoidId || !plat.isClosedPolygon || !Array.isArray(plat.polygon)) continue;
    let pDef = null;
    for (let d = 0; d < ARENA_4_PLANETOID_DEFS.length; d++) {
      if (ARENA_4_PLANETOID_DEFS[d].id === plat.planetoidId) { pDef = ARENA_4_PLANETOID_DEFS[d]; break; }
    }
    if (!pDef) continue;
    const poly = plat.polygon;
    for (let v = 0; v < poly.length; v++) {
      const pt = poly[v];
      const wx = pDef.cx + (typeof pt.localX === 'number' ? pt.localX : (pt.x - pDef.cx));
      const wy = pDef.cy + (typeof pt.localY === 'number' ? pt.localY : (pt.y - pDef.cy));
      if (wx < minX) minX = wx;
      if (wx > maxX) maxX = wx;
      if (wy < minY) minY = wy;
      if (wy > maxY) maxY = wy;
    }
  }
  return Object.freeze({
    minX: minX - ORBITAL_BARREL_X_PAD,
    maxX: maxX + ORBITAL_BARREL_X_PAD,
    minY,
    maxY,
    padXRatio: 0.03,
    padYRatio: 0.02,
    hudTopPx: 4,
    hudBottomPx: 4,
    minZoomFloor: ORBITAL_PANORAMA_MIN_ZOOM
  });
})();

const _orbitalOvExtra = {
  absoluteZoom: 0.25,
  minZoomFloor: ORBITAL_PANORAMA_MIN_ZOOM,
  fitBounds: ORBITAL_UNION_FIT_BOUNDS
};

function getOrbitalViewportSize() {
  if (typeof document !== 'undefined') {
    const c = document.getElementById('game') || document.getElementById('gameCanvas') || document.querySelector('canvas');
    if (c && c.clientWidth > 0 && c.clientHeight > 0) {
      return { w: c.clientWidth, h: c.clientHeight };
    }
  }
  if (typeof window !== 'undefined') {
    const vv = window.visualViewport;
    if (vv && vv.width > 0 && vv.height > 0) {
      return { w: Math.ceil(vv.width), h: Math.ceil(vv.height) };
    }
    if (window.innerWidth > 0 && window.innerHeight > 0) {
      return { w: window.innerWidth, h: window.innerHeight };
    }
  }
  return { w: 1920, h: 1080 };
}

export function computeOrbitalPanoramicFrame(viewW = 1920, viewH = 1080) {
  return computeFitBoundsCamera(ORBITAL_UNION_FIT_BOUNDS, viewW, viewH);
}

function applyOrbitalPanoramicCameraOverride() {
  const vp = getOrbitalViewportSize();
  const frame = computeOrbitalPanoramicFrame(vp.w, vp.h);
  _orbitalOvExtra.absoluteZoom = frame.zoom;
  _orbitalOvExtra.minZoomFloor = ORBITAL_PANORAMA_MIN_ZOOM;
  _orbitalOvExtra.fitBounds = ORBITAL_UNION_FIT_BOUNDS;
  setCameraOverride(true, frame.cx, frame.cy, frame.zoom, true, _orbitalOvExtra);
}

const _polyRayHit = {
  hit: false, t: 0, x: 0, y: 0, hitX: 0, hitY: 0, nx: 0, ny: 0, edgeIndex: -1, walkable: false
};
const _terminalPromptScratch = {
  near: false,
  planetoidId: null,
  planetoidName: '',
  weaponName: '',
  x: 0,
  y: 0,
  dist: Infinity
};
const _activeStatusScratch = {
  active: false,
  timeRemaining: 0,
  duration: ORBITAL_CONTROL_DURATION,
  planetoidId: null,
  weaponShort: 'ORBITA',
  ammoLeft: 0,
  maxAmmo: 0
};

export const orbitalProjectiles = new Array(MAX_ORBITAL_PROJECTILES);
for (let i = 0; i < MAX_ORBITAL_PROJECTILES; i++) {
  orbitalProjectiles[i] = {
    active: false,
    kind: 'AUTOCANNON',
    planetoidId: null,
    x: 0,
    y: 0,
    prevX: 0,
    prevY: 0,
    vx: 0,
    vy: 0,
    gravity: 0,
    damage: 24,
    splashDamage: 0,
    blastRadius: 0,
    airburstRadius: 0,
    airburstArmDist: 0,
    distTraveled: 0,
    knockbackDirectX: 4.5,
    knockbackDirectY: 2.5,
    knockbackDirectLift: 1.2,
    knockbackSplashX: 0,
    knockbackSplashY: 0,
    knockbackSplashLift: 0,
    clusterCount: 0, clusterDamage: 0, clusterRadius: 0,
    life: 0,
    color: '#38bdf8',
    owner: null,
    ownerTeam: null,
    ownerName: 'OPERATOR'
  };
}

export const orbitalBeams = new Array(MAX_ORBITAL_BEAMS);
for (let i = 0; i < MAX_ORBITAL_BEAMS; i++) {
  orbitalBeams[i] = {
    active: false,
    x1: 0,
    y1: 0,
    x2: 0,
    y2: 0,
    life: 0,
    maxLife: 0.28,
    color: '#a855f7'
  };
}

let _projCursor = 0;
let _beamCursor = 0;

export const orbitalControlState = {
  active: false,
  planetoidId: null,
  planetoid: null,
  owner: null,
  ownerTeam: null,
  ownerName: 'OPERATOR',
  timer: 0,
  duration: ORBITAL_CONTROL_DURATION,
  ammoLeft: 0,
  maxAmmo: 0,
  fireCooldown: 0,
  barrelToggle: 0,
  burstShotsFired: 0,
  burstResetTimer: 0,
  // Stan ladowania lasera Railguna (krotki sygnal przed strzalem)
  railCharging: false,
  railChargeTimer: 0,
  railChargeAngle: Math.PI,
  railAimEndX: 0,
  railAimEndY: 0,
  // Zewnetrzne wejscie z aktualnej klatki
  inputRotateAxis: 0,
  inputFiring: false,
  inputAimActive: false,
  inputAimMode: 'NONE', // 'WORLD' | 'VECTOR' | 'NONE'
  inputAimX: 0,
  inputAimY: 0
};

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

/**
 * Przycina zadany kat swiatowy do ograniczonego luku dziala (+/- maxArcRad)
 * wzgledem bazowej osi dziala na aktualnie obroconej planetoidzie.
 */
export function clampAngleToPlanetoidTurretArc(ps, desiredWorldAngle) {
  const def = ps.def.turret;
  const centerAxis = def.baseAngle + ps.angle;
  const rel = normalizeAngleDelta(desiredWorldAngle - centerAxis);
  const clampedRel = clamp(rel, -def.maxArcRad, def.maxArcRad);
  return {
    relAngle: clampedRel,
    worldAngle: centerAxis + clampedRel,
    wasClamped: Math.abs(rel) > def.maxArcRad + 1e-4
  };
}

/**
 * Sprawdza, czy operator ma bezposredni dostep do terminala wewnatrz komory
 * (brak litej sciany skalnej / kazamaty miedzy operatorem a konsola terminala).
 * Blokuje aktywacje terminala przez sciane z zewnatrz planetoidy.
 */
export function hasTerminalLineOfSight(ps, entity) {
  if (!ps || !entity || entity.isDead) return false;
  const ex = entity.x + (entity.w || 24) * 0.5;
  const ey = entity.y + (entity.h || 70) * 0.5;
  // Pozycja ekranu konsoli z uwzglednieniem aktualnego obrotu planetoidy (0, -26)
  const consoleX = ps.terminalX + 26 * ps.sin;
  const consoleY = ps.terminalY - 26 * ps.cos;

  const plats = ps.platforms;
  if (!Array.isArray(plats) || plats.length === 0) return true;

  const dx = consoleX - ex;
  const dy = consoleY - ey;
  const distSq = dx * dx + dy * dy;

  for (let i = 0; i < plats.length; i++) {
    const plat = plats[i];
    if (!plat || !plat.isClosedPolygon || plat.solid === false || !Array.isArray(plat.polygon)) continue;
    const b = plat._polyBounds;
    if (b) {
      const segMinX = ex < consoleX ? ex : consoleX;
      const segMaxX = ex > consoleX ? ex : consoleX;
      const segMinY = ey < consoleY ? ey : consoleY;
      const segMaxY = ey > consoleY ? ey : consoleY;
      if (segMaxX < b.minX - 2 || segMinX > b.maxX + 2 || segMaxY < b.minY - 2 || segMinY > b.maxY + 2) {
        continue;
      }
    }
    if (pointInPolygon(ex, ey, plat.polygon)) return false;
    if (distSq > 9) {
      const hit = intersectSegmentWithClosedPolygon(ex, ey, consoleX, consoleY, plat.polygon, b, _polyRayHit);
      if (hit && hit.hit && hit.t > 0.005 && hit.t < 0.995) {
        return false;
      }
    }
  }
  return true;
}

export function findNearestPlanetoidTerminal(entity) {
  _terminalPromptScratch.near = false;
  _terminalPromptScratch.planetoidId = null;
  _terminalPromptScratch.planetoidName = '';
  _terminalPromptScratch.weaponName = '';
  _terminalPromptScratch.x = 0;
  _terminalPromptScratch.y = 0;
  _terminalPromptScratch.dist = Infinity;

  if (!entity || entity.isDead) return _terminalPromptScratch;
  const ex = entity.x + (entity.w || 24) * 0.5;
  const ey = entity.y + (entity.h || 70) * 0.65;

  let bestPs = null;
  let bestDist = Infinity;
  for (let i = 0; i < planetoidStates.length; i++) {
    const ps = planetoidStates[i];
    const tx = ps.terminalX + 26 * ps.sin;
    const ty = ps.terminalY - 26 * ps.cos;
    const d = Math.hypot(ex - tx, ey - ty);
    if (d <= ps.def.terminal.interactRadius && d < bestDist && hasTerminalLineOfSight(ps, entity)) {
      bestDist = d;
      bestPs = ps;
    }
  }

  if (bestPs) {
    _terminalPromptScratch.near = true;
    _terminalPromptScratch.planetoidId = bestPs.id;
    _terminalPromptScratch.planetoidName = bestPs.def.name;
    _terminalPromptScratch.weaponName = bestPs.def.turret.name;
    _terminalPromptScratch.x = bestPs.terminalX;
    _terminalPromptScratch.y = bestPs.terminalY;
    _terminalPromptScratch.dist = bestDist;
  }
  return _terminalPromptScratch;
}

function isHostileToOrbital(target, owner, ownerTeam) {
  if (!target || target.isDead || target.active === false) return false;
  if (owner && target === owner) return false;
  const isFFA = (typeof window !== 'undefined' && window.deathmatchState?.mode === 'FFA');
  if (!isFFA && ownerTeam && target.team && target.team === ownerTeam) return false;
  return true;
}

function applyOrbitalDamage(target, damage, hitX, hitY, impVx, impVy, owner, ownerName, weaponTag) {
  if (!target || target.isDead) return;
  if (target.spawnProtectionTimer && target.spawnProtectionTimer > 0) return;

  const hooks = getOrbitalEngineHooks();
  const prevHp = (typeof target.hp === 'number') ? target.hp : 100;
  target.hp = Math.max(0, prevHp - damage);
  target.lastAttacker = owner || { name: ownerName, isKillstreak: true };
  target.lastAttackerTimer = 240;
  target.vx = (target.vx || 0) + impVx;
  target.vy = Math.min((target.vy || 0) + impVy, -2.0);
  target.airVx = target.vx;
  target.onGround = false;

  if (hooks && typeof hooks.spawnSparks === 'function') {
    hooks.spawnSparks(hitX, hitY, '#ef4444', 6);
  }

  if (target.hp <= 0 && !target.isDead) {
    target.isDead = true;
    target.killer = owner || { name: ownerName, isKillstreak: true };
    target.killedByKillstreak = true;
    target.killedByHeadshot = false;
    target.killerWeaponId = weaponTag || 'ORBITAL_TURRET';
    target.respawnTimer = target.isBot ? 180 : 150;
    target.deathImpulse = { vx: impVx * 1.4, vy: impVy - 2.5 };
    target.deathHitPoint = { x: hitX, y: hitY };
    if (hooks && typeof hooks.onKill === 'function') {
      hooks.onKill(owner, target, weaponTag || 'ORBITAL_TURRET');
    }
  }
}

function raycastArena4Polygons(x1, y1, x2, y2, ignorePlanetoidId = null) {
  let bestT = 1.0001;
  let bestX = x2;
  let bestY = y2;
  let bestNx = 0;
  let bestNy = -1;
  let bestPlat = null;
  let hitAny = false;

  for (let i = 0; i < ARENA_4_PLATFORMS.length; i++) {
    const plat = ARENA_4_PLATFORMS[i];
    if (!plat || !plat.blocksBullets || plat.solid === false) continue;
    if (ignorePlanetoidId && plat.planetoidId === ignorePlanetoidId) continue;

    if (plat.isClosedPolygon && Array.isArray(plat.polygon)) {
      const h = intersectSegmentWithClosedPolygon(x1, y1, x2, y2, plat.polygon, plat._polyBounds, _polyRayHit);
      if (h && h.hit && h.t < bestT) {
        bestT = h.t;
        bestX = h.x;
        bestY = h.y;
        bestNx = h.nx;
        bestNy = h.ny;
        bestPlat = plat;
        hitAny = true;
      }
    } else if (plat.isWall) {
      const dx = x2 - x1;
      if (Math.abs(dx) > 1e-5) {
        const edgeX = dx > 0 ? plat.x : (plat.x + plat.w);
        const t = (edgeX - x1) / dx;
        if (t >= 0 && t <= 1 && t < bestT) {
          bestT = t;
          bestX = edgeX;
          bestY = y1 + (y2 - y1) * t;
          bestNx = dx > 0 ? -1 : 1;
          bestNy = 0;
          bestPlat = plat;
          hitAny = true;
        }
      }
    }
  }

  for (let i = 0; i < DRIFTING_ASTEROID_PLATFORMS.length; i++) {
    const plat = DRIFTING_ASTEROID_PLATFORMS[i];
    if (!plat || !plat.blocksBullets || plat.solid === false || !Array.isArray(plat.polygon)) continue;
    const h = intersectSegmentWithClosedPolygon(x1, y1, x2, y2, plat.polygon, plat._polyBounds, _polyRayHit);
    if (h && h.hit && h.t < bestT) {
      bestT = h.t;
      bestX = h.x;
      bestY = h.y;
      bestNx = h.nx;
      bestNy = h.ny;
      bestPlat = plat;
      hitAny = true;
    }
  }

  return hitAny ? { hit: true, t: bestT, x: bestX, y: bestY, nx: bestNx, ny: bestNy, plat: bestPlat } : null;
}

function allocOrbitalProjectile() {
  for (let i = 0; i < MAX_ORBITAL_PROJECTILES; i++) {
    const idx = (_projCursor + i) % MAX_ORBITAL_PROJECTILES;
    if (!orbitalProjectiles[idx].active) {
      _projCursor = (idx + 1) % MAX_ORBITAL_PROJECTILES;
      return orbitalProjectiles[idx];
    }
  }
  const slot = orbitalProjectiles[_projCursor];
  _projCursor = (_projCursor + 1) % MAX_ORBITAL_PROJECTILES;
  return slot;
}

function allocOrbitalBeam(x1, y1, x2, y2, color, maxLife = 0.28) {
  let slot = null;
  for (let i = 0; i < MAX_ORBITAL_BEAMS; i++) {
    const idx = (_beamCursor + i) % MAX_ORBITAL_BEAMS;
    if (!orbitalBeams[idx].active) {
      slot = orbitalBeams[idx];
      _beamCursor = (idx + 1) % MAX_ORBITAL_BEAMS;
      break;
    }
  }
  if (!slot) {
    slot = orbitalBeams[_beamCursor];
    _beamCursor = (_beamCursor + 1) % MAX_ORBITAL_BEAMS;
  }
  slot.active = true;
  slot.x1 = x1;
  slot.y1 = y1;
  slot.x2 = x2;
  slot.y2 = y2;
  slot.life = maxLife;
  slot.maxLife = maxLife;
  slot.color = color;
}

function damageBarrelsInFlakRadius(hitX, hitY, radius, splashDmg, directDmg, owner, directBarrel) {
  const hooks = getOrbitalEngineHooks();
  const barrels = (hooks && typeof hooks.getActiveBarrels === 'function') ? hooks.getActiveBarrels() : null;
  if (!Array.isArray(barrels) || barrels.length === 0) return;

  for (let i = 0; i < barrels.length; i++) {
    const b = barrels[i];
    if (!b || b.isDead) continue;
    const bx = b.x + (b.w || 26) * 0.5;
    const by = b.y + (b.h || 38) * 0.5;
    const isDirect = (directBarrel && b === directBarrel);
    const d = Math.hypot(bx - hitX, by - hitY);
    if (!isDirect && d > radius) continue;

    const factor = isDirect ? 1 : Math.max(0.35, 1 - d / Math.max(1, radius));
    const dmg = isDirect ? Math.max(directDmg, 40) : Math.max(26, Math.round(splashDmg * factor));
    const nx = d > 1 ? ((bx - hitX) / d) : 0;
    const ny = d > 1 ? ((by - hitY) / d) : -1;
    const impVx = nx * 6.5 * factor;
    const impVy = ny * 4.5 * factor - 1.5;

    if (hooks && typeof hooks.damageBarrel === 'function') {
      hooks.damageBarrel(b, dmg, owner, impVx, impVy);
    } else {
      b.hp = (typeof b.hp === 'number' ? b.hp : 25) - dmg;
      if (owner) b.lastAttacker = owner;
      if (b.hp <= 0 && (!b.fuseTimer || b.fuseTimer <= 0)) {
        b.fuseTimer = 0.07;
      }
    }
  }
}

function findBarrelHitOnSegment(x1, y1, x2, y2, hooks) {
  const barrels = (hooks && typeof hooks.getActiveBarrels === 'function') ? hooks.getActiveBarrels() : null;
  if (!Array.isArray(barrels) || barrels.length === 0) return null;
  for (let bi = 0; bi < barrels.length; bi++) {
    const b = barrels[bi];
    if (!b || b.isDead) continue;
    const res = closestPointOnSegmentToBox(x1, y1, x2, y2, b.x - 4, b.y - 4, b.x + (b.w || 26) + 4, b.y + (b.h || 38) + 4, segHitScratch);
    if (res.hit) return b;
  }
  return null;
}

function getScaledOrbitalShake(baseShake, hitX, hitY, minShake) {
  if (orbitalControlState.active && orbitalControlState.planetoid) {
    const opDist = Math.hypot(hitX - orbitalControlState.planetoid.turretX, hitY - orbitalControlState.planetoid.turretY);
    if (opDist > 1100) return Math.max(minShake, baseShake * (1100 / opDist));
  }
  return baseShake;
}

function detonateOrbitalAutocannon(proj, hitX, hitY, combatants, directTarget, isAirburst, nx, ny, directBarrel) {
  const hooks = getOrbitalEngineHooks();
  const radius = proj.blastRadius || 96;
  const splashDmg = proj.splashDamage || 46;
  const dirSpd = Math.hypot(proj.vx, proj.vy) || 1;
  const dirX = proj.vx / dirSpd;
  const dirY = proj.vy / dirSpd;

  spawnFlakBlast(hitX, hitY, radius, isAirburst, nx, ny);
  applyExplosionImpulseToDriftingAsteroids(hitX, hitY, radius, { sourceWeapon: 'ORBITAL_AUTOCANNON' });
  damageBarrelsInFlakRadius(hitX, hitY, radius, splashDmg, proj.damage || 72, proj.owner, directBarrel);

  if (directTarget && isHostileToOrbital(directTarget, proj.owner, proj.ownerTeam)) {
    applyOrbitalDamage(
      directTarget,
      proj.damage,
      hitX,
      hitY,
      dirX * (proj.knockbackDirectX || 11.5),
      dirY * (proj.knockbackDirectY || 6.5) - (proj.knockbackDirectLift || 3.4),
      proj.owner,
      proj.ownerName,
      'ORBITAL_AUTOCANNON'
    );
  }

  if (Array.isArray(combatants)) {
    for (let i = 0; i < combatants.length; i++) {
      const tgt = combatants[i];
      if (!tgt || tgt === directTarget) continue;
      if (!isHostileToOrbital(tgt, proj.owner, proj.ownerTeam)) continue;
      const cx = tgt.x + (tgt.w || 24) * 0.5;
      const cy = tgt.y + (tgt.h || 70) * 0.5;
      const d = Math.hypot(cx - hitX, cy - hitY);
      if (d <= radius) {
        const edgeRatio = 1 - (d / Math.max(1, radius));
        const factor = 0.30 + 0.70 * edgeRatio;
        const px = d > 1 ? ((cx - hitX) / d) : dirX;
        const py = d > 1 ? ((cy - hitY) / d) : -1;
        applyOrbitalDamage(
          tgt,
          Math.round(splashDmg * factor),
          cx,
          cy,
          px * (proj.knockbackSplashX || 8.5) * factor,
          py * (proj.knockbackSplashY || 5.5) * factor - (proj.knockbackSplashLift || 2.6),
          proj.owner,
          proj.ownerName,
          'ORBITAL_AUTOCANNON'
        );
      }
    }
  }

  if (hooks) {
    if (typeof hooks.playSound === 'function') {
      hooks.playSound('explosion_grenade', {
        x: hitX,
        y: hitY,
        pitch: isAirburst ? 1.24 : 1.08,
        gainScale: isAirburst ? 0.65 : 0.78,
        cooldownMs: 55
      });
    }
    if (typeof hooks.screenShake === 'function') {
      hooks.screenShake(getScaledOrbitalShake(P01_SHAKE_BLAST, hitX, hitY, 2.0));
    }
    if (typeof hooks.addLight === 'function') {
      hooks.addLight({
        x: hitX,
        y: hitY,
        radius: isAirburst ? 210 : 250,
        color: '#fb923c',
        intensity: 0.90,
        duration: 0.14,
        expand: true
      });
    }
  }
}

function fireTurretShot(ps, worldAngle, combatants, fromNetwork = false) {
  const tDef = ps.def.turret;
  const hooks = getOrbitalEngineHooks();
  const cosA = Math.cos(worldAngle);
  const sinA = Math.sin(worldAngle);
  const muzzleLen = (tDef.muzzleOffset && typeof tDef.muzzleOffset.x === 'number')
    ? tDef.muzzleOffset.x
    : (tDef.barrelLen || 44);

  // Dla Podwojnego Dzialka naprzemienne cofanie luf L/R oraz dokladny offset wylotu
  let sideOff = 0;
  if (tDef.type === 'TWIN_AUTOCANNON') {
    const spacing = tDef.barrelSpacing || 8;
    const kick = tDef.recoilKick || 14;
    const firedIdx = orbitalControlState.barrelToggle ? 1 : 0;
    orbitalControlState.barrelToggle = firedIdx ? 0 : 1;
    ps.lastFiredBarrel = firedIdx;
    if (firedIdx === 0) {
      ps.recoilL = kick;
      ps.barrelHeatL = Math.min(1, (ps.barrelHeatL || 0) + 0.16);
      sideOff = -spacing;
    } else {
      ps.recoilR = kick;
      ps.barrelHeatR = Math.min(1, (ps.barrelHeatR || 0) + 0.16);
      sideOff = spacing;
    }
    ps.turretRecoil = kick;
    ps.muzzleFlashTimer = 0.095;
    ps.muzzleFlashMax = 0.095;
  } else if (tDef.type === 'NAPALM_MORTAR') {
    const kick = tDef.recoilKick || 42;
    ps.mortarRecoil = kick;
    ps.mortarSmokeTimer = 0.58;
    ps.mortarHeat = 1.0;
    ps.turretRecoil = kick;
    ps.muzzleFlashTimer = 0.16;
    ps.muzzleFlashMax = 0.16;
  } else {
    const kick = tDef.recoilKick || 14;
    ps.railRecoil = kick;
    ps.railHeat = 1.0;
    ps.turretRecoil = kick;
    ps.muzzleFlashTimer = 0.16;
    ps.muzzleFlashMax = 0.16;
  }
  ps.terminalPulseTimer = 0.30;

  const mx = ps.turretX + cosA * muzzleLen - sinA * sideOff;
  const my = ps.turretY + sinA * muzzleLen + cosA * sideOff;

  if (!fromNetwork) {
    orbitalControlState.ammoLeft = Math.max(0, orbitalControlState.ammoLeft - 1);
    if (tDef.type === 'TWIN_AUTOCANNON' && tDef.burstCount > 1 && tDef.burstCooldown > 0) {
      orbitalControlState.burstShotsFired = (orbitalControlState.burstShotsFired || 0) + 1;
      if (orbitalControlState.burstShotsFired >= tDef.burstCount) {
        orbitalControlState.fireCooldown = tDef.burstCooldown;
        orbitalControlState.burstShotsFired = 0;
        orbitalControlState.burstResetTimer = 0;
      } else {
        orbitalControlState.fireCooldown = tDef.fireInterval;
        orbitalControlState.burstResetTimer = tDef.burstCooldown;
      }
    } else {
      orbitalControlState.fireCooldown = tDef.fireInterval;
    }
  }

  if (tDef.type === 'RAILGUN') {
    // Przeszywajacy strzal szynowy: przebija wszystkie cele na linii az do grubej skaly
    const endX = mx + cosA * (tDef.range || 5000);
    const endY = my + sinA * (tDef.range || 5000);
    const wallHit = raycastArena4Polygons(mx, my, endX, endY, ps.id);
    const fx2 = wallHit ? wallHit.x : endX;
    const fy2 = wallHit ? wallHit.y : endY;

    if (wallHit && wallHit.plat && wallHit.plat.isDriftingAsteroid) {
      const hitRock = getDriftingAsteroidByPlatform(wallHit.plat);
      if (hitRock) {
        applyBulletImpulseToDriftingAsteroid(hitRock, fx2, fy2, cosA, sinA, 'ORBITAL_RAILGUN', tDef.damage);
      }
    }

    allocOrbitalBeam(mx, my, fx2, fy2, ps.def.hasBakedStation ? '#38bdf8' : tDef.color, 0.32);

    const segDx = fx2 - mx;
    const segDy = fy2 - my;
    const segLenSq = Math.max(1, segDx * segDx + segDy * segDy);
    if (Array.isArray(combatants)) {
      for (let i = 0; i < combatants.length; i++) {
        const tgt = combatants[i];
        if (!isHostileToOrbital(tgt, orbitalControlState.owner, orbitalControlState.ownerTeam)) continue;
        const cx = tgt.x + (tgt.w || 24) * 0.5;
        const cy = tgt.y + (tgt.h || 70) * 0.5;
        const proj = clamp(((cx - mx) * segDx + (cy - my) * segDy) / segLenSq, 0, 1);
        const qx = mx + segDx * proj;
        const qy = my + segDy * proj;
        const dSq = (cx - qx) * (cx - qx) + (cy - qy) * (cy - qy);
        if (dSq <= 34 * 34) {
          applyOrbitalDamage(
            tgt,
            tDef.damage,
            qx,
            qy,
            cosA * 10.5,
            sinA * 6.5 - 3.2,
            orbitalControlState.owner,
            orbitalControlState.ownerName,
            'ORBITAL_RAILGUN'
          );
        }
      }
    }

    if (hooks) {
      if (typeof hooks.screenShake === 'function') hooks.screenShake(9);
      if (typeof hooks.playSound === 'function') hooks.playSound('sniper_shot', { x: mx, y: my });
      if (wallHit && typeof hooks.spawnSparks === 'function') hooks.spawnSparks(fx2, fy2, '#c084fc', 12);
      if (typeof hooks.addLight === 'function') {
        hooks.addLight({ x: mx, y: my, radius: 340, color: '#a855f7', intensity: 1.0, duration: 0.24, expand: true });
      }
    }
  } else {
    const p = allocOrbitalProjectile();
    p.active = true;
    p.kind = tDef.type;
    p.planetoidId = ps.id;
    p.x = mx;
    p.y = my;
    p.prevX = mx;
    p.prevY = my;
    p.vx = cosA * tDef.projectileSpeed;
    p.vy = sinA * tDef.projectileSpeed;
    p.gravity = tDef.gravity || 0;
    p.damage = tDef.damage;
    p.splashDamage = tDef.splashDamage || 0;
    p.blastRadius = tDef.blastRadius || 0;
    p.airburstRadius = tDef.airburstRadius || 0;
    p.airburstArmDist = tDef.airburstArmDist || 0;
    p.distTraveled = 0;
    p.knockbackDirectX = tDef.knockbackDirectX || 4.5;
    p.knockbackDirectY = tDef.knockbackDirectY || 2.5;
    p.knockbackDirectLift = tDef.knockbackDirectLift || 1.2;
    p.knockbackSplashX = tDef.knockbackSplashX || 0;
    p.knockbackSplashY = tDef.knockbackSplashY || 0;
    p.knockbackSplashLift = tDef.knockbackSplashLift || 0;
    p.clusterCount = tDef.clusterCount || 0;
    p.clusterDamage = tDef.clusterDamage || 0;
    p.clusterRadius = tDef.clusterRadius || 0;
    p.life = (tDef.type === 'NAPALM_MORTAR') ? 280 : 135;
    p.color = tDef.color;
    p.owner = orbitalControlState.owner;
    p.ownerTeam = orbitalControlState.ownerTeam;
    p.ownerName = orbitalControlState.ownerName;

    if (tDef.type === 'TWIN_AUTOCANNON') {
      spawnMuzzleSmokePuffs(mx, my, cosA, sinA);
      if (hooks) {
        if (typeof hooks.screenShake === 'function') hooks.screenShake(P01_SHAKE_FIRE);
        if (typeof hooks.playSound === 'function') {
          hooks.playSound('weapon_shotgun', { x: mx, y: my, pitch: 0.64, gainScale: 1.08, cooldownMs: 40 });
          hooks.playSound('weapon_rpg7', { x: mx, y: my, pitch: 0.80, gainScale: 0.52, cooldownMs: 70 });
        }
        if (typeof hooks.addLight === 'function') {
          hooks.addLight({ x: mx, y: my, radius: 220, color: '#fb923c', intensity: 0.85, duration: 0.09, expand: false });
        }
      }
    } else {
      spawnMortarMuzzleFx(mx, my, cosA, sinA);
      if (hooks) {
        if (typeof hooks.screenShake === 'function') hooks.screenShake(P02_SHAKE_FIRE);
        if (typeof hooks.playSound === 'function') {
          hooks.playSound('mortar_ship_fire', { x: mx, y: my, pitch: 0.78, gainScale: 1.15, cooldownMs: 80 });
          hooks.playSound('weapon_rpg7', { x: mx, y: my, pitch: 0.68, gainScale: 0.75, cooldownMs: 80 });
        }
        if (typeof hooks.addLight === 'function') {
          hooks.addLight({ x: mx, y: my, radius: 340, color: '#fb923c', intensity: 0.95, duration: 0.18, expand: true });
        }
      }
    }
  }

  if (!fromNetwork && hooks && typeof hooks.sendKillstreakEvent === 'function' && orbitalControlState.owner && !orbitalControlState.owner.isRemote) {
    hooks.sendKillstreakEvent({
      subType: 'ORBITAL_TURRET_FIRE',
      planetoidId: ps.id,
      angle: Math.round(ps.angle * 1000) / 1000,
      worldAngle: Math.round(worldAngle * 1000) / 1000
    }, orbitalControlState.owner);
  }
}

function applyMortarSplashDamage(hitX, hitY, radius, splashDmg, combatants, directTarget, kbX, kbY, kbLift, edgeFloor, owner, ownerTeam, ownerName) {
  if (!Array.isArray(combatants)) return;
  const span = 1 - edgeFloor;
  for (let i = 0; i < combatants.length; i++) {
    const tgt = combatants[i];
    if (!tgt || tgt === directTarget || !isHostileToOrbital(tgt, owner, ownerTeam)) continue;
    const cx = tgt.x + (tgt.w || 24) * 0.5;
    const cy = tgt.y + (tgt.h || 70) * 0.5;
    const d = Math.hypot(cx - hitX, cy - hitY);
    if (d > radius) continue;
    const factor = edgeFloor + span * (1 - d / Math.max(1, radius));
    const px = d > 1 ? ((cx - hitX) / d) : 0;
    const py = d > 1 ? ((cy - hitY) / d) : -1;
    applyOrbitalDamage(tgt, Math.round(splashDmg * factor), cx, cy, px * kbX * factor, py * kbY * factor - kbLift * Math.max(0.42, factor), owner, ownerName, 'ORBITAL_MORTAR');
  }
}

function detonateMortarBomblet(b, hitX, hitY, combatants, nx, ny, directBarrel) {
  const hooks = getOrbitalEngineHooks();
  const radius = b.blastRadius || P02_CLUSTER_RADIUS;
  spawnMortarBlast(hitX, hitY, radius, true, nx, ny);
  applyExplosionImpulseToDriftingAsteroids(hitX, hitY, radius, { sourceWeapon: 'ORBITAL_MORTAR' });
  damageBarrelsInFlakRadius(hitX, hitY, radius, b.damage, b.damage, b.owner, directBarrel);
  applyMortarSplashDamage(hitX, hitY, radius, b.damage, combatants, null, 7.5, 4.5, 2.8, 0.35, b.owner, b.ownerTeam, b.ownerName);
  if (hooks) {
    if (typeof hooks.screenShake === 'function') hooks.screenShake(getScaledOrbitalShake(P02_SHAKE_SUB, hitX, hitY, 1.0));
    if (typeof hooks.playSound === 'function') hooks.playSound('explosion_grenade', { x: hitX, y: hitY, pitch: 1.12 + (Math.abs(hitX * 0.013) % 0.26), gainScale: 0.55, cooldownMs: 45 });
    if (typeof hooks.addLight === 'function') hooks.addLight({ x: hitX, y: hitY, radius: 190, color: '#fb923c', intensity: 0.80, duration: 0.16, expand: true });
  }
}

function detonateOrbitalMortar(proj, hitX, hitY, combatants, directTarget = null, nx = 0, ny = -1, directBarrel = null) {
  const hooks = getOrbitalEngineHooks();
  const radius = proj.blastRadius || 210;
  const splashDmg = proj.splashDamage || 92;
  const dirSpd = Math.hypot(proj.vx, proj.vy) || 1;
  spawnMortarBlast(hitX, hitY, radius, false, nx, ny);
  spawnMortarClusterBomblets(hitX, hitY, nx, ny, proj.clusterCount || P02_CLUSTER_COUNT, proj.clusterDamage || P02_CLUSTER_DAMAGE, proj.clusterRadius || P02_CLUSTER_RADIUS, proj.planetoidId, proj.owner, proj.ownerTeam, proj.ownerName);
  applyExplosionImpulseToDriftingAsteroids(hitX, hitY, radius, { sourceWeapon: 'ORBITAL_MORTAR' });
  damageBarrelsInFlakRadius(hitX, hitY, radius, splashDmg, proj.damage || 130, proj.owner, directBarrel);
  if (directTarget && isHostileToOrbital(directTarget, proj.owner, proj.ownerTeam)) {
    applyOrbitalDamage(directTarget, proj.damage, hitX, hitY, (proj.vx / dirSpd) * (proj.knockbackDirectX || 16.5), (proj.vy / dirSpd) * (proj.knockbackDirectY || 9.0) - (proj.knockbackDirectLift || 5.5), proj.owner, proj.ownerName, 'ORBITAL_MORTAR');
  }
  applyMortarSplashDamage(hitX, hitY, radius, splashDmg, combatants, directTarget, proj.knockbackSplashX || 13.5, proj.knockbackSplashY || 7.5, proj.knockbackSplashLift || 4.8, 0.28, proj.owner, proj.ownerTeam, proj.ownerName);
  if (hooks) {
    if (typeof hooks.spawnExplosion === 'function') hooks.spawnExplosion(hitX, hitY, radius);
    if (typeof hooks.screenShake === 'function') hooks.screenShake(getScaledOrbitalShake(P02_SHAKE_BLAST, hitX, hitY, 3.8));
    if (typeof hooks.playSound === 'function') hooks.playSound('explosion_heavy', { x: hitX, y: hitY, pitch: 0.76, gainScale: 1.2, cooldownMs: 60 });
    if (typeof hooks.addLight === 'function') hooks.addLight({ x: hitX, y: hitY, radius: 520, color: '#f97316', intensity: 1.0, duration: 0.42, expand: true });
    if (typeof hooks.spawnNapalmFire === 'function') hooks.spawnNapalmFire(hitX, hitY, proj.owner, proj.ownerTeam);
  }
}

export function updateOrbitalProjectiles(dt, combatants) {
  const safeDt = (typeof dt === 'number' && dt > 0 && dt < 0.1) ? dt : (1 / 60);
  const stepScale = safeDt * 60;
  const hooks = getOrbitalEngineHooks();

  for (let i = 0; i < MAX_ORBITAL_BEAMS; i++) {
    const bm = orbitalBeams[i];
    if (!bm.active) continue;
    bm.life -= safeDt;
    if (bm.life <= 0) bm.active = false;
  }

  stepFlakFx(safeDt, stepScale);
  stepMortarFx(safeDt, stepScale);

  for (let i = 0; i < MAX_ORBITAL_PROJECTILES; i++) {
    const p = orbitalProjectiles[i];
    if (!p.active) continue;

    p.prevX = p.x;
    p.prevY = p.y;
    if (p.gravity > 0) {
      p.vy += p.gravity * stepScale;
    }
    p.x += p.vx * stepScale;
    p.y += p.vy * stepScale;
    p.distTraveled += Math.hypot(p.x - p.prevX, p.y - p.prevY);
    p.life -= stepScale;

    if (p.life <= 0 || p.x < -80 || p.x > ARENA_4_WORLD_W + 80 || p.y < -260 || p.y > ARENA_4_WORLD_H + 120) {
      if (p.kind === 'NAPALM_MORTAR' && p.life <= 0) detonateOrbitalMortar(p, p.x, p.y, combatants, null, 0, -1, null);
      p.active = false;
      continue;
    }
    if (p.kind === 'NAPALM_MORTAR') spawnMortarTrail(p.x, p.y, p.vx, p.vy, false);

    // 1. Kolizja z wielokatami planetoid (bezpieczeństwo własnej kazamaty: distTraveled < 180 px)
    const ignoreOwn = p.distTraveled < (p.kind === 'NAPALM_MORTAR' ? P02_IGNORE_OWN_DIST : P01_IGNORE_OWN_DIST);
    const wallHit = raycastArena4Polygons(p.prevX, p.prevY, p.x, p.y, ignoreOwn ? p.planetoidId : null);
    if (wallHit && wallHit.hit) {
      if (p.kind === 'NAPALM_MORTAR') {
        detonateOrbitalMortar(p, wallHit.x, wallHit.y, combatants, null, wallHit.nx, wallHit.ny, null);
      } else {
        if (wallHit.plat && wallHit.plat.isDriftingAsteroid) {
          const hitRock = getDriftingAsteroidByPlatform(wallHit.plat);
          if (hitRock) {
            applyBulletImpulseToDriftingAsteroid(hitRock, wallHit.x, wallHit.y, p.vx, p.vy, 'ORBITAL_AUTOCANNON', p.damage);
          }
        }
        detonateOrbitalAutocannon(p, wallHit.x, wallHit.y, combatants, null, false, wallHit.nx, wallHit.ny, null);
      }
      p.active = false;
      continue;
    }

    // 1b. Bezposrednie trafienie P-01 / P-02 w beczke paliwowa
    if (p.kind === 'TWIN_AUTOCANNON' || p.kind === 'NAPALM_MORTAR') {
      const hitB = findBarrelHitOnSegment(p.prevX, p.prevY, p.x, p.y, hooks);
      if (hitB) {
        if (p.kind === 'NAPALM_MORTAR') detonateOrbitalMortar(p, segHitScratch.qx, segHitScratch.qy, combatants, null, 0, -1, hitB);
        else detonateOrbitalAutocannon(p, segHitScratch.qx, segHitScratch.qy, combatants, null, false, 0, -1, hitB);
        p.active = false;
        continue;
      }
    }

    // 2. Kolizja z wrogimi celami (+ segment sweep i detonacja zblizeniowa flak dla P-01)
    if (Array.isArray(combatants)) {
      if (p.kind === 'TWIN_AUTOCANNON') {
        let hitTarget = false;
        for (let j = 0; j < combatants.length; j++) {
          const tgt = combatants[j];
          if (!isHostileToOrbital(tgt, p.owner, p.ownerTeam)) continue;
          const tx = tgt.x;
          const ty = tgt.y;
          const tw = tgt.w || 24;
          const th = tgt.h || 70;
          const res = closestPointOnSegmentToBox(p.prevX, p.prevY, p.x, p.y, tx - 8, ty - 8, tx + tw + 8, ty + th + 8, segHitScratch);
          if (res.hit) {
            detonateOrbitalAutocannon(p, res.qx, res.qy, combatants, tgt, false, 0, -1, null);
            p.active = false;
            hitTarget = true;
            break;
          }
        }
        if (hitTarget) continue;

        // Airburst flak: zblizeniowa detonacja na celach w locie po bezpiecznym dystansie
        if (p.airburstRadius > 0 && p.distTraveled >= (p.airburstArmDist || 260)) {
          const abRadSq = p.airburstRadius * p.airburstRadius;
          for (let j = 0; j < combatants.length; j++) {
            const tgt = combatants[j];
            if (!isHostileToOrbital(tgt, p.owner, p.ownerTeam)) continue;
            if (tgt.onGround) continue;
            const tx = tgt.x;
            const ty = tgt.y;
            const tw = tgt.w || 24;
            const th = tgt.h || 70;
            const res = closestPointOnSegmentToBox(p.prevX, p.prevY, p.x, p.y, tx, ty, tx + tw, ty + th, segHitScratch);
            if (res.distSq <= abRadSq) {
              detonateOrbitalAutocannon(p, res.qx, res.qy, combatants, null, true, 0, -1, null);
              p.active = false;
              hitTarget = true;
              break;
            }
          }
          if (hitTarget) continue;
        }
      } else {
        let hitTarget = false;
        for (let j = 0; j < combatants.length; j++) {
          const tgt = combatants[j];
          if (!isHostileToOrbital(tgt, p.owner, p.ownerTeam)) continue;
          const tx = tgt.x;
          const ty = tgt.y;
          const tw = tgt.w || 24;
          const th = tgt.h || 70;
          const res = p.kind === 'NAPALM_MORTAR' ? closestPointOnSegmentToBox(p.prevX, p.prevY, p.x, p.y, tx - 10, ty - 10, tx + tw + 10, ty + th + 10, segHitScratch) : null;
          if ((res && res.hit) || (p.x >= tx - 8 && p.x <= tx + tw + 8 && p.y >= ty - 8 && p.y <= ty + th + 8)) {
            if (p.kind === 'NAPALM_MORTAR') {
              detonateOrbitalMortar(p, res ? res.qx : p.x, res ? res.qy : p.y, combatants, tgt, 0, -1, null);
            } else {
              const spd = Math.hypot(p.vx, p.vy) || 1;
              applyOrbitalDamage(
                tgt,
                p.damage,
                p.x,
                p.y,
                (p.vx / spd) * 4.5,
                (p.vy / spd) * 2.5 - 1.2,
                p.owner,
                p.ownerName,
                'ORBITAL_AUTOCANNON'
              );
            }
            p.active = false;
            hitTarget = true;
            break;
          }
        }
        if (hitTarget) continue;
      }
    }
  }

  for (let i = 0; i < orbitalMortarBomblets.length; i++) {
    const b = orbitalMortarBomblets[i];
    if (!b.active) continue;
    stepMortarBombletKinematics(b, safeDt, stepScale);
    if (b.x < -80 || b.x > ARENA_4_WORLD_W + 80 || b.y < -260 || b.y > ARENA_4_WORLD_H + 120) { b.active = false; continue; }
    const wHit = raycastArena4Polygons(b.prevX, b.prevY, b.x, b.y, null);
    if (wHit && wHit.hit) { detonateMortarBomblet(b, wHit.x, wHit.y, combatants, wHit.nx, wHit.ny, null); b.active = false; continue; }
    const armed = (b.maxFuse - b.fuse) >= 0.08;
    const hitB = armed ? findBarrelHitOnSegment(b.prevX, b.prevY, b.x, b.y, hooks) : null;
    if (hitB) { detonateMortarBomblet(b, segHitScratch.qx, segHitScratch.qy, combatants, 0, -1, hitB); b.active = false; continue; }
    let hitAny = false;
    if (armed && Array.isArray(combatants)) {
      for (let j = 0; j < combatants.length; j++) {
        const tgt = combatants[j];
        if (!isHostileToOrbital(tgt, b.owner, b.ownerTeam)) continue;
        const res = closestPointOnSegmentToBox(b.prevX, b.prevY, b.x, b.y, tgt.x - 6, tgt.y - 6, tgt.x + (tgt.w || 24) + 6, tgt.y + (tgt.h || 70) + 6, segHitScratch);
        if (res.hit) { detonateMortarBomblet(b, res.qx, res.qy, combatants, 0, -1, null); b.active = false; hitAny = true; break; }
      }
    }
    if (!hitAny && b.fuse <= 0) { detonateMortarBomblet(b, b.x, b.y, combatants, 0, -1, null); b.active = false; }
  }
}

export function pinOperatorToTerminal(ps, owner) {
  if (!ps || !owner) return;
  const pW = owner.w || 24;
  const pH = owner.h || 70;
  owner.x = ps.terminalX - pW * 0.5;
  owner.y = ps.terminalY - pH;
  owner.vx = 0;
  owner.vy = 0;
  owner.airVx = 0;
  owner.onGround = true;
  owner.isJumping = false;
  owner.isJetpacking = false;
  owner.isRolling = false;
  owner.isShooting = false;
  owner.orbitalControlActive = true;
}

export function deactivateOrbitalTurret(reason = 'manual') {
  if (!orbitalControlState.active) return false;
  const prevOwner = orbitalControlState.owner;
  const prevPs = orbitalControlState.planetoid;
  const prevId = orbitalControlState.planetoidId;

  if (prevPs) {
    prevPs.isControlled = false;
    prevPs.spinInput = 0;
    prevPs.turretRelVel = 0;
    prevPs.chargeRatio = 0;
  }
  if (prevOwner) {
    prevOwner.orbitalControlActive = false;
    prevOwner.isShooting = false;
  }

  orbitalControlState.active = false;
  orbitalControlState.planetoidId = null;
  orbitalControlState.planetoid = null;
  orbitalControlState.owner = null;
  orbitalControlState.timer = 0;
  orbitalControlState.burstShotsFired = 0;
  orbitalControlState.burstResetTimer = 0;
  orbitalControlState.railCharging = false;
  orbitalControlState.railChargeTimer = 0;
  orbitalControlState.inputRotateAxis = 0;
  orbitalControlState.inputFiring = false;
  orbitalControlState.inputAimActive = false;
  orbitalControlState.inputAimMode = 'NONE';
  clearCameraOverride();

  const hooks = getOrbitalEngineHooks();
  if (reason !== 'network' && hooks && typeof hooks.sendKillstreakEvent === 'function' && prevOwner && !prevOwner.isRemote) {
    hooks.sendKillstreakEvent({
      subType: 'ORBITAL_TURRET_STOP',
      planetoidId: prevId,
      reason
    }, prevOwner);
  }
  return true;
}

export function activateOrbitalTurretAtTerminal(owner, options = {}) {
  if (!owner || owner.isDead) return false;
  if (orbitalControlState.active) {
    // Ponowne uzycie przez tego samego operatora odpina kontrole
    if (orbitalControlState.owner === owner && !options.fromNetwork) {
      deactivateOrbitalTurret('toggle');
      return true;
    }
    return false;
  }

  let ps = null;
  if (options.planetoidId) {
    const cand = getPlanetoidStateById(options.planetoidId);
    if (cand) {
      if (options.fromNetwork || options.allowNearestFallback || hasTerminalLineOfSight(cand, owner)) {
        ps = cand;
      }
    }
  } else {
    const prompt = findNearestPlanetoidTerminal(owner);
    if (prompt.near) {
      ps = getPlanetoidStateById(prompt.planetoidId);
    } else if (options.allowNearestFallback) {
      // W trybie DEV (przycisk testowy) podpinamy najblizsza planetoide i teleportujemy operatora do jej terminala
      let bestDist = Infinity;
      const ex = owner.x + (owner.w || 24) * 0.5;
      const ey = owner.y + (owner.h || 70) * 0.5;
      for (let i = 0; i < planetoidStates.length; i++) {
        const cand = planetoidStates[i];
        const d = Math.hypot(ex - cand.terminalX, ey - cand.terminalY);
        if (d < bestDist) {
          bestDist = d;
          ps = cand;
        }
      }
    }
  }

  if (!ps) return false;

  const duration = (typeof options.duration === 'number' && options.duration > 0)
    ? options.duration
    : ORBITAL_CONTROL_DURATION;

  orbitalControlState.active = true;
  orbitalControlState.planetoidId = ps.id;
  orbitalControlState.planetoid = ps;
  orbitalControlState.owner = owner;
  orbitalControlState.ownerTeam = owner.team || null;
  orbitalControlState.ownerName = owner.name || 'OPERATOR';
  orbitalControlState.timer = duration;
  orbitalControlState.duration = duration;
  orbitalControlState.ammoLeft = ps.def.turret.maxAmmo || 24;
  orbitalControlState.maxAmmo = ps.def.turret.maxAmmo || 24;
  orbitalControlState.fireCooldown = 0.15;
  orbitalControlState.barrelToggle = 0;
  orbitalControlState.burstShotsFired = 0;
  orbitalControlState.burstResetTimer = 0;
  orbitalControlState.railCharging = false;
  orbitalControlState.railChargeTimer = 0;
  orbitalControlState.inputRotateAxis = 0;
  orbitalControlState.inputFiring = false;
  orbitalControlState.inputAimActive = false;
  orbitalControlState.inputAimMode = 'NONE';

  ps.isControlled = true;
  ps.returning = false;
  ps.turretRelVel = 0;
  ps.chargeRatio = 0;
  applyPlanetoidRotationInPlace(ps);
  pinOperatorToTerminal(ps, owner);

  const hooks = getOrbitalEngineHooks();
  if (!owner.isBot && !owner.isRemote) {
    applyOrbitalPanoramicCameraOverride();
    if (hooks && typeof hooks.combatFeed === 'function') {
      hooks.combatFeed('KILL', `[ORBITA] PODPIETO: ${ps.def.name} // ${ps.def.turret.name} (${Math.round(duration)}S)`);
    }
    if (hooks && typeof hooks.playSound === 'function') {
      hooks.playSound('ui_click');
    }
  }

  if (!options.fromNetwork && hooks && typeof hooks.sendKillstreakEvent === 'function' && !owner.isRemote) {
    hooks.sendKillstreakEvent({
      subType: 'ORBITAL_TURRET_START',
      planetoidId: ps.id,
      duration
    }, owner);
  }

  return true;
}

export function feedOrbitalInput(rotateAxis, aimMode, aimX, aimY, firing) {
  if (!orbitalControlState.active) return false;
  orbitalControlState.inputRotateAxis = clamp(Number.isFinite(rotateAxis) ? rotateAxis : 0, -1, 1);
  orbitalControlState.inputAimMode = aimMode || 'NONE';
  orbitalControlState.inputAimActive = (aimMode === 'WORLD' || aimMode === 'VECTOR');
  if (Number.isFinite(aimX)) orbitalControlState.inputAimX = aimX;
  if (Number.isFinite(aimY)) orbitalControlState.inputAimY = aimY;
  orbitalControlState.inputFiring = !!firing;
  return true;
}

export function updateOrbitalStrike(dt, combatants) {
  const safeDt = (typeof dt === 'number' && dt > 0 && dt < 0.1) ? dt : (1 / 60);

  if (orbitalControlState.active) {
    const ps = orbitalControlState.planetoid;
    const owner = orbitalControlState.owner;

    // Zgon operatora natychmiast przerywa kontrole!
    if (!ps || !owner || owner.isDead) {
      deactivateOrbitalTurret('operator_dead');
    } else {
      orbitalControlState.timer -= safeDt;
      if (orbitalControlState.fireCooldown > 0) {
        orbitalControlState.fireCooldown = Math.max(0, orbitalControlState.fireCooldown - safeDt);
      }

      // Przekazujemy sterowanie obrotu planetoidy
      ps.isControlled = true;
      ps.spinInput = orbitalControlState.inputRotateAxis;

      // Operator pozostaje przypiety w rdzeniu planetoidy podczas jej obrotu
      pinOperatorToTerminal(ps, owner);

      // Panoramiczna kamera orbitalna obejmujaca jednoczesnie wszystkie 3 planetoidy
      if (!owner.isBot && !owner.isRemote) {
        applyOrbitalPanoramicCameraOverride();
      }

      // Ciezki, mechaniczny obrot lufy z bezwladnoscia i limitem predkosci sledzenia (P-01 > P-02 > P-03)
      const tDef = ps.def.turret;
      const maxSlew = tDef.turretSlewSpeed || 0.85;
      const slewAccel = tDef.turretSlewAccel || 2.4;
      if (orbitalControlState.inputAimActive) {
        let desiredWorldAngle = ps.turretWorldAngle;
        if (orbitalControlState.inputAimMode === 'WORLD') {
          const dx = orbitalControlState.inputAimX - ps.turretX;
          const dy = orbitalControlState.inputAimY - ps.turretY;
          if (dx * dx + dy * dy > 16) {
            desiredWorldAngle = Math.atan2(dy, dx);
          }
        } else if (orbitalControlState.inputAimMode === 'VECTOR') {
          const vx = orbitalControlState.inputAimX;
          const vy = orbitalControlState.inputAimY;
          if (vx * vx + vy * vy > 0.0025) {
            desiredWorldAngle = Math.atan2(vy, vx);
          }
        }
        const clamped = clampAngleToPlanetoidTurretArc(ps, desiredWorldAngle);
        const targetRel = clamped.relAngle;
        const err = targetRel - ps.turretRelAngle;
        const absErr = Math.abs(err);
        if (absErr < 0.0008 && Math.abs(ps.turretRelVel) < 0.02) {
          ps.turretRelAngle = targetRel;
          ps.turretRelVel = 0;
        } else {
          // Profil hamowania kinematycznego bez przesterowania + ograniczenie predkosci katowej
          const brakeSpeed = Math.sqrt(2 * slewAccel * absErr);
          const desiredSpeed = Math.min(maxSlew, brakeSpeed);
          const desiredVel = err >= 0 ? desiredSpeed : -desiredSpeed;
          const isReversing = (ps.turretRelVel * desiredVel < 0);
          const velStep = (isReversing ? slewAccel * 1.45 : slewAccel) * safeDt;
          const velDiff = desiredVel - ps.turretRelVel;
          if (Math.abs(velDiff) <= velStep) {
            ps.turretRelVel = desiredVel;
          } else {
            ps.turretRelVel += (velDiff > 0 ? velStep : -velStep);
          }
          ps.turretRelVel = clamp(ps.turretRelVel, -maxSlew, maxSlew);
          let nextRel = ps.turretRelAngle + ps.turretRelVel * safeDt;
          // Zapobiegaj przestrzeleniu celu w pojedynczej klatce
          if ((err > 0 && nextRel > targetRel) || (err < 0 && nextRel < targetRel)) {
            nextRel = targetRel;
            ps.turretRelVel = 0;
          }
          ps.turretRelAngle = clamp(nextRel, -tDef.maxArcRad, tDef.maxArcRad);
          if ((ps.turretRelAngle >= tDef.maxArcRad && ps.turretRelVel > 0) ||
              (ps.turretRelAngle <= -tDef.maxArcRad && ps.turretRelVel < 0)) {
            ps.turretRelVel = 0;
          }
        }
        ps.turretWorldAngle = tDef.baseAngle + ps.angle + ps.turretRelAngle;
      } else {
        // Plynne wygaszenie bezwladnosci lufy po puszczeniu celowania
        if (Math.abs(ps.turretRelVel) > 0.001) {
          const dampStep = slewAccel * 1.25 * safeDt;
          if (Math.abs(ps.turretRelVel) <= dampStep) {
            ps.turretRelVel = 0;
          } else {
            ps.turretRelVel -= (ps.turretRelVel > 0 ? dampStep : -dampStep);
          }
          ps.turretRelAngle = clamp(ps.turretRelAngle + ps.turretRelVel * safeDt, -tDef.maxArcRad, tDef.maxArcRad);
        }
        ps.turretWorldAngle = tDef.baseAngle + ps.angle + ps.turretRelAngle;
      }

      if (tDef.type === 'RAILGUN') {
        // Krotki sygnal linii lasera przed strzalem
        if (orbitalControlState.railCharging) {
          orbitalControlState.railChargeTimer += safeDt;
          const cTime = tDef.chargeTime || 0.42;
          ps.chargeRatio = Math.min(1, orbitalControlState.railChargeTimer / cTime);
          const aimA = ps.turretWorldAngle;
          const mLen = (tDef.muzzleOffset && typeof tDef.muzzleOffset.x === 'number')
            ? tDef.muzzleOffset.x
            : (tDef.barrelLen || 44);
          const sx = ps.turretX + Math.cos(aimA) * mLen;
          const sy = ps.turretY + Math.sin(aimA) * mLen;
          const ex = sx + Math.cos(aimA) * (tDef.range || 5000);
          const ey = sy + Math.sin(aimA) * (tDef.range || 5000);
          const hit = raycastArena4Polygons(sx, sy, ex, ey, ps.id);
          orbitalControlState.railAimEndX = hit ? hit.x : ex;
          orbitalControlState.railAimEndY = hit ? hit.y : ey;

          if (orbitalControlState.railChargeTimer >= cTime) {
            orbitalControlState.railCharging = false;
            orbitalControlState.railChargeTimer = 0;
            ps.chargeRatio = 0;
            fireTurretShot(ps, aimA, combatants, false);
          }
        } else if (orbitalControlState.inputFiring && orbitalControlState.fireCooldown <= 0 && orbitalControlState.ammoLeft > 0) {
          orbitalControlState.railCharging = true;
          orbitalControlState.railChargeTimer = 0;
          ps.chargeRatio = 0.02;
          const hooks = getOrbitalEngineHooks();
          if (hooks && typeof hooks.playSound === 'function') {
            hooks.playSound('ui_click', { x: ps.turretX, y: ps.turretY });
          }
        } else {
          ps.chargeRatio = 0;
        }
      } else {
        ps.chargeRatio = 0;
        if (tDef.type === 'TWIN_AUTOCANNON' && tDef.burstCount > 1 && !orbitalControlState.inputFiring && orbitalControlState.burstShotsFired > 0) {
          orbitalControlState.burstResetTimer -= safeDt;
          if (orbitalControlState.burstResetTimer <= 0) {
            orbitalControlState.burstShotsFired = 0;
            orbitalControlState.burstResetTimer = 0;
          }
        }
        if (orbitalControlState.inputFiring && orbitalControlState.fireCooldown <= 0 && orbitalControlState.ammoLeft > 0) {
          fireTurretShot(ps, ps.turretWorldAngle, combatants, false);
        }
      }

      if (orbitalControlState.timer <= 0 || (orbitalControlState.ammoLeft <= 0 && !orbitalControlState.railCharging)) {
        deactivateOrbitalTurret(orbitalControlState.ammoLeft <= 0 ? 'ammo_empty' : 'expired');
      }
    }
  }

  // Aktualizacja flagi zasiegu lokalnego gracza przy terminalu (dla czystego promptu tekstowego [3] PANEL)
  for (let i = 0; i < planetoidStates.length; i++) {
    planetoidStates[i].localPlayerNearTerminal = false;
  }
  if (!orbitalControlState.active && Array.isArray(combatants)) {
    for (let i = 0; i < combatants.length; i++) {
      const c = combatants[i];
      if (!c || c.isDead || c.isBot || c.isRemote) continue;
      const prompt = findNearestPlanetoidTerminal(c);
      if (prompt.near && prompt.planetoidId) {
        const nearPs = getPlanetoidStateById(prompt.planetoidId);
        if (nearPs) nearPs.localPlayerNearTerminal = true;
      }
      break;
    }
  }

  // Okazjonalna smuga pary / dymku z rozgrzanych luf P-01 po przerwaniu ognia ciaglego
  tickP01BarrelVentSteam(safeDt, planetoidStates[0]);
  tickP02BarrelSteam(safeDt, planetoidStates[1]);

  updateOrbitalProjectiles(safeDt, combatants);
}

export function resetOrbitalStrike() {
  deactivateOrbitalTurret('reset');
  for (let i = 0; i < MAX_ORBITAL_PROJECTILES; i++) {
    orbitalProjectiles[i].active = false;
    orbitalProjectiles[i].owner = null;
  }
  for (let i = 0; i < MAX_ORBITAL_BEAMS; i++) {
    orbitalBeams[i].active = false;
  }
  resetFlakFx();
  resetMortarFx();
  _projCursor = 0;
  _beamCursor = 0;
}

function handleRemoteOrbitalEvent(data, owner) {
  if (!data || !data.subType) return false;
  if (data.subType === 'ORBITAL_TURRET_START') {
    return activateOrbitalTurretAtTerminal(owner, {
      fromNetwork: true,
      planetoidId: data.planetoidId,
      duration: data.duration
    });
  }
  if (data.subType === 'ORBITAL_TURRET_STOP') {
    return deactivateOrbitalTurret('network');
  }
  if (data.subType === 'ORBITAL_TURRET_FIRE') {
    const ps = getPlanetoidStateById(data.planetoidId);
    if (!ps) return false;
    if (typeof data.angle === 'number' && Number.isFinite(data.angle)) {
      ps.angle = data.angle;
      applyPlanetoidRotationInPlace(ps);
    }
    const worldAngle = (typeof data.worldAngle === 'number' && Number.isFinite(data.worldAngle))
      ? data.worldAngle
      : ps.turretWorldAngle;
    const clamped = clampAngleToPlanetoidTurretArc(ps, worldAngle);
    ps.turretRelAngle = clamped.relAngle;
    ps.turretWorldAngle = clamped.worldAngle;
    const combs = (typeof window !== 'undefined' && Array.isArray(window.combatants)) ? window.combatants : [];
    fireTurretShot(ps, ps.turretWorldAngle, combs, true);
    return true;
  }
  return false;
}

// Rejestracja handlera Areny 4 w bezcyklicznym moscie arenaSpecialBridge.js
registerArena4OrbitalHandler({
  isControlActive(entity = null) {
    if (!orbitalControlState.active) return false;
    if (entity) return orbitalControlState.owner === entity;
    return true;
  },
  getControlState() {
    return orbitalControlState;
  },
  getTerminalPrompt(entity) {
    return findNearestPlanetoidTerminal(entity);
  },
  tryActivate(owner, options) {
    return activateOrbitalTurretAtTerminal(owner, options);
  },
  deactivate(reason) {
    return deactivateOrbitalTurret(reason);
  },
  feedInput(rotateAxis, aimMode, aimX, aimY, firing) {
    return feedOrbitalInput(rotateAxis, aimMode, aimX, aimY, firing);
  },
  getActiveStatus(owner = null) {
    if (!orbitalControlState.active) return null;
    if (owner && orbitalControlState.owner && orbitalControlState.owner !== owner) return null;
    _activeStatusScratch.active = true;
    _activeStatusScratch.timeRemaining = Math.max(0, orbitalControlState.timer);
    _activeStatusScratch.duration = orbitalControlState.duration || ORBITAL_CONTROL_DURATION;
    _activeStatusScratch.planetoidId = orbitalControlState.planetoidId;
    _activeStatusScratch.weaponShort = orbitalControlState.planetoid?.def?.turret?.short || 'ORBITA';
    _activeStatusScratch.ammoLeft = orbitalControlState.ammoLeft;
    _activeStatusScratch.maxAmmo = orbitalControlState.maxAmmo;
    return _activeStatusScratch;
  },
  handleRemoteEvent(data, owner) {
    return handleRemoteOrbitalEvent(data, owner);
  },
  reset() {
    resetOrbitalStrike();
  }
});
