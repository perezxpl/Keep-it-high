// =========================================================================
// ARENAS/ARENA4/PLANETOIDSTRIKE.JS - FASADA KILLSTREAKA ORBITALNEGO ARENY 4
// Wspolny rdzen (stan, terminal, LOS, celowanie, kamera panoramiczna, helpery
// kolizji/obrazen) oraz dyspozytor do 3 modulow dzial:
// - ./turretP01Flak.js   (P-01 ODLAMEK  - TWIN_AUTOCANNON)
// - ./turretP02Mortar.js (P-02 KOPALNIA - NAPALM_MORTAR / SIEGE_MORTAR)
// - ./turretP03Plasma.js (P-03 BASTION  - RAILGUN / PLAZMA)
// Prealokowane pule pociskow i smug (0 alokacji w petli). ZERO EMOJIS.
// =========================================================================

import { ARENA_4_PLANETOID_DEFS, ARENA_4_PLATFORMS, ARENA_4_WORLD_W, ARENA_4_WORLD_H } from './layout.js';
import { planetoidStates, getPlanetoidStateById, normalizeAngleDelta, applyPlanetoidRotationInPlace } from './planetoidPhysics.js';
import { MINOR_PLANETOID_PLATFORMS } from './minorPlanetoids.js';

const _mortarColliderPlatforms = [...ARENA_4_PLATFORMS, ...MINOR_PLANETOID_PLATFORMS];
import {
  DRIFTING_ASTEROID_PLATFORMS, getDriftingAsteroidByPlatform,
  applyBulletImpulseToDriftingAsteroid, applyExplosionImpulseToDriftingAsteroids
} from './driftingAsteroids.js';
import { intersectSegmentWithClosedPolygon, pointInPolygon } from '../../obstacles/polygonCollision.js';
import { registerArena4OrbitalHandler, getOrbitalEngineHooks, notifyOrbitalControlExited } from '../../killstreaks/arenaSpecialBridge.js';
import { setCameraOverride, clearCameraOverride, computeFitBoundsCamera } from '../../cameraOverride.js';
import { orbitalFlakBlasts, orbitalFlakParticles, segHitScratch, closestPointOnSegmentToBox } from './flakFx.js';
import { orbitalMortarBlasts, orbitalMortarParticles, orbitalMortarBomblets } from './mortarFx.js';
import {
  fireP01FlakShot, updateP01Control, stepP01Projectile, stepP01FallbackProjectile,
  updateP01Fx, tickP01Ambient, resetP01Turret
} from './turretP01Flak.js';
import {
  detonateP02Mortar, fireP02MortarShot, updateP02Control, stepP02Projectile,
  stepP02BallisticPoint, predictMortarImpact,
  updateP02Bomblets, updateP02Fx, tickP02Ambient, resetP02Turret
} from './turretP02Mortar.js';
import { orbitalPlasmaSparks, orbitalPlasmaRings } from './plasmaFx.js';
import {
  hasTurretCoreModule,
  consumeTurretCoreModule,
  notifyTurretSessionStarted,
  notifyTurretSessionEnded,
  devSpawnCoreRock,
  devGrantCoreModule
} from './turretCoreEvent.js';
import {
  orbitalBeams, P03_CONTROL_DURATION, fireP03PlasmaShot, updateP03Control,
  updateP03Beams, tickP03Ambient, abortP03Plasma, resetP03Turret
} from './turretP03Plasma.js';

export {
  orbitalFlakBlasts, orbitalFlakParticles,
  orbitalMortarBlasts, orbitalMortarParticles, orbitalMortarBomblets,
  orbitalBeams, orbitalPlasmaSparks, orbitalPlasmaRings, P03_CONTROL_DURATION
};

export const ORBITAL_CONTROL_DURATION = 16.0;
export const ORBITAL_PANORAMA_MIN_ZOOM = 0.08;
const MAX_ORBITAL_PROJECTILES = 48;
const ORBITAL_BARREL_X_PAD = 75;

export const ORBITAL_UNION_FIT_BOUNDS = (() => {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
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
    minX: minX - ORBITAL_BARREL_X_PAD, maxX: maxX + ORBITAL_BARREL_X_PAD, minY, maxY,
    padXRatio: 0.03, padYRatio: 0.02, hudTopPx: 4, hudBottomPx: 4, minZoomFloor: ORBITAL_PANORAMA_MIN_ZOOM
  });
})();

const _orbitalOvExtra = { absoluteZoom: 0.25, minZoomFloor: ORBITAL_PANORAMA_MIN_ZOOM, fitBounds: ORBITAL_UNION_FIT_BOUNDS };

function getOrbitalViewportSize() {
  if (typeof document !== 'undefined') {
    const c = document.getElementById('game') || document.getElementById('gameCanvas') || document.querySelector('canvas');
    if (c && c.clientWidth > 0 && c.clientHeight > 0) return { w: c.clientWidth, h: c.clientHeight };
  }
  if (typeof window !== 'undefined') {
    const vv = window.visualViewport;
    if (vv && vv.width > 0 && vv.height > 0) return { w: Math.ceil(vv.width), h: Math.ceil(vv.height) };
    if (window.innerWidth > 0 && window.innerHeight > 0) return { w: window.innerWidth, h: window.innerHeight };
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

const _polyRayHit = { hit: false, t: 0, x: 0, y: 0, hitX: 0, hitY: 0, nx: 0, ny: 0, edgeIndex: -1, walkable: false };
const _terminalPromptScratch = { near: false, planetoidId: null, planetoidCode: '', planetoidName: '', weaponName: '', x: 0, y: 0, dist: Infinity };
const _activeStatusScratch = {
  active: false, timeRemaining: 0, duration: ORBITAL_CONTROL_DURATION,
  planetoidId: null, weaponShort: 'ORBITA', ammoLeft: 0, maxAmmo: 0
};

export const orbitalProjectiles = new Array(MAX_ORBITAL_PROJECTILES);
for (let i = 0; i < MAX_ORBITAL_PROJECTILES; i++) {
  orbitalProjectiles[i] = {
    active: false, kind: 'AUTOCANNON', planetoidId: null,
    x: 0, y: 0, prevX: 0, prevY: 0, vx: 0, vy: 0, gravity: 0,
    damage: 24, splashDamage: 0, blastRadius: 0,
    airburstRadius: 0, airburstArmDist: 0, distTraveled: 0,
    knockbackDirectX: 4.5, knockbackDirectY: 2.5, knockbackDirectLift: 1.2,
    knockbackSplashX: 0, knockbackSplashY: 0, knockbackSplashLift: 0,
    clusterCount: 0, clusterDamage: 0, clusterRadius: 0,
    whistlePlayed: false,
    life: 0, color: '#38bdf8', owner: null, ownerTeam: null, ownerName: 'OPERATOR'
  };
}

let _projCursor = 0;

export const orbitalMortarImpact = {
  active: false, hit: false, x: 0, y: 0, impactVx: 0, impactVy: 0, ticks: 0, dist: 0
};

export const orbitalControlState = {
  active: false, planetoidId: null, planetoid: null,
  owner: null, ownerTeam: null, ownerName: 'OPERATOR',
  timer: 0, duration: ORBITAL_CONTROL_DURATION,
  ammoLeft: 0, maxAmmo: 0, fireCooldown: 0,
  barrelToggle: 0, burstShotsFired: 0, burstResetTimer: 0,
  railCharging: false, railChargeTimer: 0, railChargeAngle: Math.PI, railAimEndX: 0, railAimEndY: 0,
  plasmaFiring: false, plasmaBeamTimer: 0,
  inputRotateAxis: 0, inputFiring: false, inputAimActive: false, inputAimMode: 'NONE', inputAimX: 0, inputAimY: 0
};

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

/**
 * Lufy wszystkich 3 dzial sa na stale zablokowane w osi kazamaty (relAngle === 0).
 * Celowanie odbywa sie wylacznie przez obrot calej planetoidy.
 */
export function clampAngleToPlanetoidTurretArc(ps, desiredWorldAngle) {
  const def = ps.def.turret;
  const centerAxis = def.baseAngle + ps.angle;
  const rel = normalizeAngleDelta(desiredWorldAngle - centerAxis);
  return { relAngle: 0, worldAngle: centerAxis, wasClamped: Math.abs(rel) > 1e-4 };
}

/**
 * Sprawdza bezposredni dostep operatora do terminala wewnatrz komory (brak litej sciany).
 */
export function hasTerminalLineOfSight(ps, entity) {
  if (!ps || !entity || entity.isDead) return false;
  const ex = entity.x + (entity.w || 24) * 0.5;
  const ey = entity.y + (entity.h || 70) * 0.5;
  const consoleX = ps.terminalX + 26 * ps.sin;
  const consoleY = ps.terminalY - 26 * ps.cos;
  const plats = ps.platforms;
  if (!Array.isArray(plats) || plats.length === 0) return true;

  const dx = consoleX - ex;
  const dy = consoleY - ey;
  const distSq = dx * dx + dy * dy;
  const segMinX = ex < consoleX ? ex : consoleX;
  const segMaxX = ex > consoleX ? ex : consoleX;
  const segMinY = ey < consoleY ? ey : consoleY;
  const segMaxY = ey > consoleY ? ey : consoleY;

  for (let i = 0; i < plats.length; i++) {
    const plat = plats[i];
    if (!plat || !plat.isClosedPolygon || plat.solid === false || !Array.isArray(plat.polygon)) continue;
    const b = plat._polyBounds;
    if (b && (segMaxX < b.minX - 2 || segMinX > b.maxX + 2 || segMaxY < b.minY - 2 || segMinY > b.maxY + 2)) continue;
    if (pointInPolygon(ex, ey, plat.polygon)) return false;
    if (distSq > 9) {
      const hit = intersectSegmentWithClosedPolygon(ex, ey, consoleX, consoleY, plat.polygon, b, _polyRayHit);
      if (hit && hit.hit && hit.t > 0.005 && hit.t < 0.995) return false;
    }
  }
  return true;
}

export function findNearestPlanetoidTerminal(entity) {
  _terminalPromptScratch.near = false;
  _terminalPromptScratch.planetoidId = null;
  _terminalPromptScratch.planetoidCode = '';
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
    const d = Math.hypot(ex - (ps.terminalX + 26 * ps.sin), ey - (ps.terminalY - 26 * ps.cos));
    if (d <= ps.def.terminal.interactRadius && d < bestDist && hasTerminalLineOfSight(ps, entity)) {
      bestDist = d;
      bestPs = ps;
    }
  }
  if (bestPs) {
    _terminalPromptScratch.near = true;
    _terminalPromptScratch.planetoidId = bestPs.id;
    _terminalPromptScratch.planetoidCode = bestPs.def.code || '';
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

  if (hooks && typeof hooks.spawnSparks === 'function') hooks.spawnSparks(hitX, hitY, '#ef4444', 6);
  if (target.hp <= 0 && !target.isDead) {
    target.isDead = true;
    target.killer = owner || { name: ownerName, isKillstreak: true };
    target.killedByKillstreak = true;
    target.killedByTurret = true;
    target.killedByHeadshot = false;
    target.killerWeaponId = weaponTag || 'ORBITAL_TURRET';
    target.respawnTimer = target.isBot ? 180 : 150;
    target.deathImpulse = { vx: impVx * 1.4, vy: impVy - 2.5 };
    target.deathHitPoint = { x: hitX, y: hitY };
    if (hooks && typeof hooks.onKill === 'function') hooks.onKill(owner, target, weaponTag || 'ORBITAL_TURRET');
  }
}

function applyOrbitalThermalDamage(target, damage, hitX, hitY, owner, ownerName, weaponTag) {
  if (!target || target.isDead || !(damage > 0)) return;
  if (target.spawnProtectionTimer && target.spawnProtectionTimer > 0) return;

  const hooks = getOrbitalEngineHooks();
  const prevHp = (typeof target.hp === 'number') ? target.hp : 100;
  target.hp = Math.max(0, prevHp - damage);
  target.lastAttacker = owner || { name: ownerName, isKillstreak: true };
  target.lastAttackerTimer = 240;

  if (target.hp <= 0 && !target.isDead) {
    target.isDead = true;
    target.killer = owner || { name: ownerName, isKillstreak: true };
    target.killedByKillstreak = true;
    target.killedByTurret = true;
    target.killedByHeadshot = false;
    target.killerWeaponId = weaponTag || 'ORBITAL_RAILGUN';
    target.respawnTimer = target.isBot ? 180 : 150;
    target.deathImpulse = { vx: 0, vy: -1.8 };
    target.deathHitPoint = { x: hitX, y: hitY };
    if (hooks && typeof hooks.onKill === 'function') hooks.onKill(owner, target, weaponTag || 'ORBITAL_RAILGUN');
  }
}

function applyOrbitalIgnite(target, attacker, durationFrames = 195, options = null) {
  if (!target || target.isDead) return;
  if (!target.isZombie && target.spawnProtectionTimer && target.spawnProtectionTimer > 0) return;

  const hooks = getOrbitalEngineHooks();
  const orbitalOpts = options ? Object.assign({}, options, { isOrbital: true }) : { isOrbital: true };
  if (hooks && typeof hooks.igniteCombatant === 'function') {
    hooks.igniteCombatant(target, attacker, durationFrames, orbitalOpts);
    target.burnIsOrbital = true;
    return;
  }

  // Natywny fallback 1:1 z js/weapons/flamethrower/burn.js (zero cykli importow)
  const opts = orbitalOpts;
  const prevTimer = target.burnTimer || 0;
  const prevInt = target.burnIntensity || 0;
  const maxDur = (typeof opts.maxDuration === 'number') ? opts.maxDuration : 265;
  const maxInt = (typeof opts.maxIntensity === 'number') ? opts.maxIntensity : 1.0;

  if (prevTimer <= 0) {
    target.burnTimer = Math.min(maxDur, durationFrames);
  } else {
    const addDur = (typeof opts.additiveDuration === 'number') ? opts.additiveDuration : 0;
    target.burnTimer = Math.min(maxDur, Math.max(prevTimer, durationFrames) + addDur);
  }

  const baseInt = (typeof opts.intensity === 'number')
    ? opts.intensity
    : Math.min(0.85, Math.max(0.25, durationFrames / 220));
  const addInt = (prevTimer > 0 && typeof opts.additiveIntensity === 'number') ? opts.additiveIntensity : 0;
  const nextInt = prevTimer > 0 ? Math.max(prevInt + addInt, baseInt) : baseInt;

  target.burnIntensity = Math.min(maxInt, Math.max(0.12, nextInt));
  target.burnAttacker = attacker || target.burnAttacker;
  target.burnIsOrbital = true;
}

function raycastArena4PolygonsInto(x1, y1, x2, y2, ignorePlanetoidId, outHit) {
  let bestT = 1.0001, bestX = x2, bestY = y2, bestNx = 0, bestNy = -1, bestPlat = null, hitAny = false;

  for (let i = 0; i < ARENA_4_PLATFORMS.length; i++) {
    const plat = ARENA_4_PLATFORMS[i];
    if (!plat || !plat.blocksBullets || plat.solid === false) continue;
    if (ignorePlanetoidId && plat.planetoidId === ignorePlanetoidId) continue;
    if (plat.isClosedPolygon && Array.isArray(plat.polygon)) {
      const h = intersectSegmentWithClosedPolygon(x1, y1, x2, y2, plat.polygon, plat._polyBounds, _polyRayHit);
      if (h && h.hit && h.t < bestT) {
        bestT = h.t; bestX = h.x; bestY = h.y; bestNx = h.nx; bestNy = h.ny; bestPlat = plat; hitAny = true;
      }
    } else if (plat.isWall) {
      const dx = x2 - x1;
      if (Math.abs(dx) > 1e-5) {
        const edgeX = dx > 0 ? plat.x : (plat.x + plat.w);
        const t = (edgeX - x1) / dx;
        if (t >= 0 && t <= 1 && t < bestT) {
          bestT = t; bestX = edgeX; bestY = y1 + (y2 - y1) * t;
          bestNx = dx > 0 ? -1 : 1; bestNy = 0; bestPlat = plat; hitAny = true;
        }
      }
    }
  }

  for (let i = 0; i < MINOR_PLANETOID_PLATFORMS.length; i++) {
    const plat = MINOR_PLANETOID_PLATFORMS[i];
    if (!plat || !plat.blocksBullets || plat.solid === false || !Array.isArray(plat.polygon)) continue;
    const h = intersectSegmentWithClosedPolygon(x1, y1, x2, y2, plat.polygon, plat._polyBounds, _polyRayHit);
    if (h && h.hit && h.t < bestT) {
      bestT = h.t; bestX = h.x; bestY = h.y; bestNx = h.nx; bestNy = h.ny; bestPlat = plat; hitAny = true;
    }
  }

  for (let i = 0; i < DRIFTING_ASTEROID_PLATFORMS.length; i++) {
    const plat = DRIFTING_ASTEROID_PLATFORMS[i];
    if (!plat || !plat.blocksBullets || plat.solid === false || !Array.isArray(plat.polygon)) continue;
    const h = intersectSegmentWithClosedPolygon(x1, y1, x2, y2, plat.polygon, plat._polyBounds, _polyRayHit);
    if (h && h.hit && h.t < bestT) {
      bestT = h.t; bestX = h.x; bestY = h.y; bestNx = h.nx; bestNy = h.ny; bestPlat = plat; hitAny = true;
    }
  }

  if (!hitAny) {
    if (outHit) {
      outHit.hit = false;
      outHit.plat = null;
    }
    return null;
  }
  outHit.hit = true;
  outHit.t = bestT;
  outHit.x = bestX;
  outHit.y = bestY;
  outHit.nx = bestNx;
  outHit.ny = bestNy;
  outHit.plat = bestPlat;
  return outHit;
}

function raycastArena4Polygons(x1, y1, x2, y2, ignorePlanetoidId = null) {
  const res = raycastArena4PolygonsInto(x1, y1, x2, y2, ignorePlanetoidId, {
    hit: false, t: 1.0001, x: x2, y: y2, nx: 0, ny: -1, plat: null
  });
  return res;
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
      if (b.hp <= 0 && (!b.fuseTimer || b.fuseTimer <= 0)) b.fuseTimer = 0.07;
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

function applyBulletImpulseToAsteroid(plat, hitX, hitY, vx, vy, sourceWeapon, damage) {
  if (!plat || !plat.isDriftingAsteroid) return;
  const hitRock = getDriftingAsteroidByPlatform(plat);
  if (hitRock) applyBulletImpulseToDriftingAsteroid(hitRock, hitX, hitY, vx, vy, sourceWeapon, damage);
}

// Reuzywalny obiekt zaleznosci dla modulow P-01 / P-02 / P-03 (alokowany raz)
const turretDeps = {
  worldW: ARENA_4_WORLD_W,
  worldH: ARENA_4_WORLD_H,
  controlState: orbitalControlState,
  segHitScratch,
  closestPointOnSegmentToBox,
  getHooks: getOrbitalEngineHooks,
  isHostile: isHostileToOrbital,
  applyDamage: applyOrbitalDamage,
  applyThermalDamage: applyOrbitalThermalDamage,
  igniteCombatant: applyOrbitalIgnite,
  raycastPolygons: raycastArena4Polygons,
  raycastPolygonsInto: raycastArena4PolygonsInto,
  allocProjectile: allocOrbitalProjectile,
  damageBarrelsInRadius: damageBarrelsInFlakRadius,
  findBarrelHitOnSegment,
  getScaledShake: getScaledOrbitalShake,
  applyBulletImpulseToAsteroid,
  applyExplosionImpulseToAsteroids: applyExplosionImpulseToDriftingAsteroids
};

function fireTurretShot(ps, worldAngle, combatants, fromNetwork = false) {
  const tDef = ps.def.turret;
  const hooks = getOrbitalEngineHooks();
  const cosA = Math.cos(worldAngle);
  const sinA = Math.sin(worldAngle);
  const muzzleLen = (tDef.muzzleOffset && typeof tDef.muzzleOffset.x === 'number')
    ? tDef.muzzleOffset.x
    : (tDef.barrelLen || 44);

  if (tDef.type === 'TWIN_AUTOCANNON') {
    fireP01FlakShot(ps, cosA, sinA, muzzleLen, fromNetwork, turretDeps);
  } else if (tDef.type === 'NAPALM_MORTAR') {
    fireP02MortarShot(ps, cosA, sinA, muzzleLen, fromNetwork, turretDeps);
  } else {
    fireP03PlasmaShot(ps, cosA, sinA, muzzleLen, combatants, fromNetwork, turretDeps);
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

export function updateOrbitalProjectiles(dt, combatants) {
  const safeDt = (typeof dt === 'number' && dt > 0 && dt < 0.1) ? dt : (1 / 60);
  const stepScale = safeDt * 60;
  const hooks = getOrbitalEngineHooks();

  updateP03Beams(safeDt);
  updateP01Fx(safeDt, stepScale);
  updateP02Fx(safeDt, stepScale);

  for (let i = 0; i < MAX_ORBITAL_PROJECTILES; i++) {
    const p = orbitalProjectiles[i];
    if (!p.active) continue;

    if (p.kind === 'NAPALM_MORTAR') {
      stepP02BallisticPoint(p, stepScale);
    } else {
      p.prevX = p.x;
      p.prevY = p.y;
      if (p.gravity > 0) p.vy += p.gravity * stepScale;
      p.x += p.vx * stepScale;
      p.y += p.vy * stepScale;
      p.distTraveled += Math.hypot(p.x - p.prevX, p.y - p.prevY);
    }
    p.life -= stepScale;

    if (p.life <= 0 || p.x < -80 || p.x > ARENA_4_WORLD_W + 80 || p.y < -260 || p.y > ARENA_4_WORLD_H + 120) {
      if (p.kind === 'NAPALM_MORTAR' && p.life <= 0) {
        detonateP02Mortar(p, p.x, p.y, combatants, null, 0, -1, null, turretDeps);
      }
      p.active = false;
      continue;
    }

    if (p.kind === 'TWIN_AUTOCANNON') stepP01Projectile(p, combatants, hooks, turretDeps);
    else if (p.kind === 'NAPALM_MORTAR') stepP02Projectile(p, combatants, hooks, turretDeps);
    else stepP01FallbackProjectile(p, combatants, turretDeps);
  }

  updateP02Bomblets(safeDt, stepScale, combatants, hooks, turretDeps);
}

function clearOperatorInfantryAimAndThrowState(owner) {
  if (!owner) return;
  owner.isShooting = false;
  owner.isAiming = false;
  owner.isCharging = false;
  owner.isStickCharging = false;
  owner.chargePower = 0;
  owner.meleeNeedRelease = false;
  owner.throwMode = false;
  owner.holdingFlareType = null;
  owner._flareFromDev = false;
  if (owner.throwAnim && typeof owner.throwAnim === 'object') {
    owner.throwAnim.active = false;
    owner.throwAnim.aiming = false;
    owner.throwAnim.phase = 'IDLE';
    owner.throwAnim.timer = 0;
    owner.throwAnim.cookTimer = 0;
    owner.throwAnim.spawned = false;
    owner.throwAnim.throwType = null;
  }
}

export function pinOperatorToTerminal(ps, owner) {
  if (!ps || !owner) return;
  owner.x = ps.terminalX - (owner.w || 24) * 0.5;
  owner.y = ps.terminalY - (owner.h || 70);
  owner.vx = 0;
  owner.vy = 0;
  owner.airVx = 0;
  owner.onGround = true;
  owner.isJumping = false;
  owner.isJetpacking = false;
  owner.isRolling = false;
  clearOperatorInfantryAimAndThrowState(owner);
  owner.orbitalControlActive = true;
}

export function deactivateOrbitalTurret(reason = 'manual') {
  if (!orbitalControlState.active) return false;
  const prevOwner = orbitalControlState.owner;
  const prevPs = orbitalControlState.planetoid;
  const prevId = orbitalControlState.planetoidId;

  if (prevPs) {
    if (prevPs.def && prevPs.def.turret && prevPs.def.turret.type === 'RAILGUN') {
      abortP03Plasma(prevPs, orbitalControlState);
    }
    prevPs.isControlled = false;
    prevPs.spinInput = 0;
    prevPs.turretRelAngle = 0;
    prevPs.turretRelVel = 0;
    prevPs.chargeRatio = 0;
  }
  if (prevOwner) {
    prevOwner.orbitalControlActive = false;
    clearOperatorInfantryAimAndThrowState(prevOwner);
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
  orbitalControlState.plasmaFiring = false;
  orbitalControlState.plasmaBeamTimer = 0;
  orbitalControlState.inputRotateAxis = 0;
  orbitalControlState.inputFiring = false;
  orbitalControlState.inputAimActive = false;
  orbitalControlState.inputAimMode = 'NONE';
  orbitalMortarImpact.active = false;
  orbitalMortarImpact.hit = false;
  clearCameraOverride();

  notifyOrbitalControlExited(prevOwner, reason);
  if (reason !== 'reset') {
    notifyTurretSessionEnded();
  }

  const hooks = getOrbitalEngineHooks();
  if (reason !== 'network' && hooks && typeof hooks.sendKillstreakEvent === 'function' && prevOwner && !prevOwner.isRemote) {
    hooks.sendKillstreakEvent({ subType: 'ORBITAL_TURRET_STOP', planetoidId: prevId, reason }, prevOwner);
  }
  return true;
}

export function activateOrbitalTurretAtTerminal(owner, options = {}) {
  if (!owner || owner.isDead) return false;
  if (orbitalControlState.active) {
    if (orbitalControlState.owner === owner && !options.fromNetwork) {
      deactivateOrbitalTurret('toggle');
      return true;
    }
    return false;
  }

  let ps = null;
  if (options.planetoidId) {
    const cand = getPlanetoidStateById(options.planetoidId);
    if (cand && (options.fromNetwork || options.allowNearestFallback || hasTerminalLineOfSight(cand, owner))) ps = cand;
  } else {
    const prompt = findNearestPlanetoidTerminal(owner);
    if (prompt.near) {
      ps = getPlanetoidStateById(prompt.planetoidId);
    } else if (options.allowNearestFallback) {
      let bestDist = Infinity;
      const ex = owner.x + (owner.w || 24) * 0.5;
      const ey = owner.y + (owner.h || 70) * 0.5;
      for (let i = 0; i < planetoidStates.length; i++) {
        const cand = planetoidStates[i];
        const d = Math.hypot(ex - cand.terminalX, ey - cand.terminalY);
        if (d < bestDist) { bestDist = d; ps = cand; }
      }
    }
  }
  if (!ps) return false;

  // Blokada terminali P-01 / P-02 / P-03: wymagany aktywny Modul Dzial (chyba ze zdalna replikacja z sieci)
  if (!options.fromNetwork && !options.bypassCoreLock) {
    if (!hasTurretCoreModule(owner)) {
      if (!owner.isBot && !owner.isRemote) {
        const lockHooks = getOrbitalEngineHooks();
        if (lockHooks && typeof lockHooks.combatFeed === 'function') {
          lockHooks.combatFeed('INFO', '[ORBITA] TERMINAL ZABLOKOWANY - WYMAGA MODULU DZIAL');
        }
      }
      return false;
    }
  }

  const defaultDur = (ps.def.turret && typeof ps.def.turret.controlDuration === 'number' && ps.def.turret.controlDuration > 0)
    ? ps.def.turret.controlDuration
    : (ps.def.turret && ps.def.turret.type === 'RAILGUN' ? P03_CONTROL_DURATION : ORBITAL_CONTROL_DURATION);
  const duration = (typeof options.duration === 'number' && options.duration > 0) ? options.duration : defaultDur;
  if (!options.fromNetwork && !options.bypassCoreLock) {
    consumeTurretCoreModule(owner);
  } else {
    notifyTurretSessionStarted();
  }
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
  orbitalControlState.plasmaFiring = false;
  orbitalControlState.plasmaBeamTimer = 0;
  orbitalControlState.inputRotateAxis = 0;
  orbitalControlState.inputFiring = false;
  orbitalControlState.inputAimActive = false;
  orbitalControlState.inputAimMode = 'NONE';

  ps.isControlled = true;
  ps.returning = false;
  ps.turretRelAngle = 0;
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
    if (hooks && typeof hooks.playSound === 'function') hooks.playSound('ui_click');
  }
  if (!options.fromNetwork && hooks && typeof hooks.sendKillstreakEvent === 'function' && !owner.isRemote) {
    hooks.sendKillstreakEvent({ subType: 'ORBITAL_TURRET_START', planetoidId: ps.id, duration }, owner);
  }
  return true;
}

export function feedOrbitalInput(rotateAxis, aimMode, aimX, aimY, firing) {
  if (!orbitalControlState.active) return false;
  orbitalControlState.inputRotateAxis = clamp(Number.isFinite(rotateAxis) ? rotateAxis : 0, -1, 1);
  orbitalControlState.inputAimMode = aimMode || 'NONE';
  orbitalControlState.inputAimActive = false;
  if (Number.isFinite(aimX)) orbitalControlState.inputAimX = aimX;
  if (Number.isFinite(aimY)) orbitalControlState.inputAimY = aimY;
  orbitalControlState.inputFiring = !!firing;
  return true;
}

function updateControlledTurretAim(ps) {
  // Lufy sa na stale zablokowane w osi kazamaty (turretRelAngle === 0); celowanie wylacznie obrotem planetoidy
  ps.turretRelAngle = 0;
  ps.turretRelVel = 0;
  ps.turretWorldAngle = ps.def.turret.baseAngle + ps.angle;
}

export function updateOrbitalStrike(dt, combatants) {
  const safeDt = (typeof dt === 'number' && dt > 0 && dt < 0.1) ? dt : (1 / 60);

  if (orbitalControlState.active) {
    const ps = orbitalControlState.planetoid;
    const owner = orbitalControlState.owner;
    if (!ps || !owner || owner.isDead) {
      deactivateOrbitalTurret('operator_dead');
    } else {
      orbitalControlState.timer -= safeDt;
      if (orbitalControlState.fireCooldown > 0) orbitalControlState.fireCooldown = Math.max(0, orbitalControlState.fireCooldown - safeDt);
      ps.isControlled = true;
      ps.spinInput = orbitalControlState.inputRotateAxis;
      pinOperatorToTerminal(ps, owner);
      if (!owner.isBot && !owner.isRemote) applyOrbitalPanoramicCameraOverride();

      updateControlledTurretAim(ps);

      const tType = ps.def.turret.type;
      if (tType === 'RAILGUN') updateP03Control(ps, safeDt, combatants, fireTurretShot, turretDeps);
      else if (tType === 'TWIN_AUTOCANNON') updateP01Control(ps, safeDt, combatants, fireTurretShot, turretDeps);
      else updateP02Control(ps, combatants, fireTurretShot, turretDeps);

      if (tType === 'NAPALM_MORTAR' && orbitalControlState.active) {
        predictMortarImpact(ps, ps.def.turret, _mortarColliderPlatforms, orbitalMortarImpact);
      } else {
        orbitalMortarImpact.active = false;
        orbitalMortarImpact.hit = false;
      }

      if (orbitalControlState.timer <= 0 || (orbitalControlState.ammoLeft <= 0 && !orbitalControlState.railCharging && !orbitalControlState.plasmaFiring)) {
        deactivateOrbitalTurret(orbitalControlState.ammoLeft <= 0 ? 'ammo_empty' : 'expired');
      }
    }
  } else {
    orbitalMortarImpact.active = false;
    orbitalMortarImpact.hit = false;
  }

  for (let i = 0; i < planetoidStates.length; i++) {
    planetoidStates[i].localPlayerNearTerminal = false;
    planetoidStates[i].coreLocked = !orbitalControlState.active;
  }
  if (!orbitalControlState.active && Array.isArray(combatants)) {
    for (let i = 0; i < combatants.length; i++) {
      const c = combatants[i];
      if (!c || c.isDead || c.isBot || c.isRemote) continue;
      const localHasCore = hasTurretCoreModule(c);
      for (let pi = 0; pi < planetoidStates.length; pi++) {
        planetoidStates[pi].coreLocked = !localHasCore;
      }
      const prompt = findNearestPlanetoidTerminal(c);
      if (prompt.near && prompt.planetoidId) {
        const nearPs = getPlanetoidStateById(prompt.planetoidId);
        if (nearPs) nearPs.localPlayerNearTerminal = true;
      }
      break;
    }
  }

  tickP01Ambient(safeDt, planetoidStates[0]);
  tickP02Ambient(safeDt, planetoidStates[1]);
  tickP03Ambient(safeDt, planetoidStates[2], combatants, turretDeps);
  updateOrbitalProjectiles(safeDt, combatants);
}

export function resetOrbitalStrike() {
  deactivateOrbitalTurret('reset');
  for (let i = 0; i < MAX_ORBITAL_PROJECTILES; i++) {
    orbitalProjectiles[i].active = false;
    orbitalProjectiles[i].owner = null;
  }
  resetP01Turret();
  resetP02Turret();
  resetP03Turret(turretDeps);
  orbitalMortarImpact.active = false;
  orbitalMortarImpact.hit = false;
  _projCursor = 0;
}

function handleRemoteOrbitalEvent(data, owner) {
  if (!data || !data.subType) return false;
  if (data.subType === 'ORBITAL_TURRET_START') {
    return activateOrbitalTurretAtTerminal(owner, { fromNetwork: true, planetoidId: data.planetoidId, duration: data.duration });
  }
  if (data.subType === 'ORBITAL_TURRET_STOP') return deactivateOrbitalTurret('network');
  if (data.subType === 'ORBITAL_TURRET_FIRE') {
    const ps = getPlanetoidStateById(data.planetoidId);
    if (!ps) return false;
    if (typeof data.angle === 'number' && Number.isFinite(data.angle)) {
      ps.angle = data.angle;
      applyPlanetoidRotationInPlace(ps);
    }
    ps.turretRelAngle = 0;
    ps.turretRelVel = 0;
    ps.turretWorldAngle = ps.def.turret.baseAngle + ps.angle;
    const combs = (typeof window !== 'undefined' && Array.isArray(window.combatants)) ? window.combatants : [];
    fireTurretShot(ps, ps.turretWorldAngle, combs, true);
    return true;
  }
  return false;
}

registerArena4OrbitalHandler({
  isControlActive(entity = null) { return orbitalControlState.active ? (entity ? orbitalControlState.owner === entity : true) : false; },
  getControlState() { return orbitalControlState; },
  getTerminalPrompt(entity) { return findNearestPlanetoidTerminal(entity); },
  hasCoreModule(entity) { return hasTurretCoreModule(entity); },
  tryActivate(owner, options) { return activateOrbitalTurretAtTerminal(owner, options); },
  deactivate(reason) { return deactivateOrbitalTurret(reason); },
  feedInput(rotateAxis, aimMode, aimX, aimY, firing) { return feedOrbitalInput(rotateAxis, aimMode, aimX, aimY, firing); },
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
  handleRemoteEvent(data, owner) { return handleRemoteOrbitalEvent(data, owner); },
  devSpawnCoreRock(options) { return devSpawnCoreRock(options); },
  devGrantCoreModule(entity) { return devGrantCoreModule(entity); },
  reset() { resetOrbitalStrike(); }
});
