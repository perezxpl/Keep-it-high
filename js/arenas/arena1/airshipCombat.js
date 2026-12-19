// =========================================================================
// ARENAS/ARENA1/AIRSHIPCOMBAT.JS - BOJOWE TRYBY STATKU VTOL 2.5D (ETAP 4)
// Tryb 1: Nalot z oddali dla #2 NALOT (MORTAR_STRIKE na ARENA_1)
// Tryb 2: Bliskie wsparcie dzialka minigun przez 30 s (#3 DZIALKO VTOL)
//         - pole razenia z ograniczona predkoscia sledzenia aimPoint
//         - fizyczne, uciekalne pociski miniguna + pelne kolizje ze skala
//         - blokada ognia i blysku gdy lufa jest za skala, stozek <= 48 deg
// ZERO clip/pattern/gradient/shadowBlur/filter/gCO na #game, saveDelta === 0, czysty DAG
// =========================================================================

import {
  ARENA_1_CONFIG,
  ARENA_1_MOUNTAINS,
  ARENA_1_COVERS
} from './layout.js';
import {
  arena1AirshipState,
  ARENA_1_AIRSHIP_ANCHORS,
  setAirshipCombatDirective,
  clearAirshipCombatDirective,
  setAirshipTurretControl,
  getAirshipAnchorScreenPos,
  getAirshipCannonMuzzleScreenPos,
  getAirshipCannonMuzzleWorldPos
} from './airship.js';
import { getSegmentPolygonIntersection, pointInPolygon } from '../../obstacles/polygonCollision.js';
import { triggerScreenShake } from '../../camera.js';
import { triggerCombatFeedBanner } from '../../ui/combatFeed.js';
import { playSound } from '../../audio/index.js';
import { deathmatchState, DEATHMATCH_MODES } from '../../deathmatch/state.js';
import { spawnConcreteDebris, spawnShrapnelStreak } from '../../particles.js';

import {
  VTOL_AIRSTRIKE_CONFIG,
  registerVtolAirstrikeDetonator,
  resolveArena1AirstrikeSurfaceY,
  resetVtolAirstrikeState,
  hasVtolAirstrikeWorldEffects,
  triggerVtolAirstrike,
  updateVtolAirstrike,
  drawVtolAirstrikeBackdrop,
  drawVtolAirstrikeWorld
} from './vtolAirstrike.js';

export {
  VTOL_AIRSTRIKE_CONFIG,
  registerVtolAirstrikeDetonator,
  resolveArena1AirstrikeSurfaceY
};

export const VTOL_GUNSHIP_DURATION = 30.0;

// Sektor patrolu i strefa ognia #3 DZIALKO VTOL zakotwiczona do rzuconej flary
export const VTOL_GUNSHIP_FLARE_ZONE = {
  radius: 840,
  patrolHalfWidth: 280,
  altOffsetY: 240,
  minPatrolY: 260,
  maxPatrolY: 2850
};

// Parametry stabilnego, filmowego pulapu ogniowego #3 DZIALKO VTOL (glebia 2.5D)
export const VTOL_GUNSHIP_FLIGHT_TUNING = {
  minY: 420,
  maxY: 1850,
  altOffsetY: 200,
  depthTargetActive: 0.78,
  depthTargetHold: 0.75,
  deadzoneX: 280,
  deadzoneY: 160,
  holdLosRange: 1080,
  regroupPauseSec: 0.75,
  ownerBiasWeight: 0.55
};

// Parametry pola razenia i fizycznego miniguna VTOL (2.5D lot po luku z glebi do Z=1.0)
export const VTOL_GUNSHIP_DANGER_ZONE = {
  radius: 86,
  trackSpeed: 260,
  telegraphDuration: 0.80
};

export const VTOL_GUNSHIP_MINIGUN = {
  fireRate: 13,
  shotInterval: 1 / 13,
  burstDuration: 2.0,
  cooldownDuration: 1.0,
  flightMinSec: 0.10,
  flightMaxSec: 0.42,
  muzzleSpeedPxSec: 2750,
  zWorldScale: 1050,
  arcMinPx: 0,
  arcMaxPx: 30,
  arcStartDistPx: 180,
  arcSpanDistPx: 700,
  maxT: 1.22,
  fgLayerZ: 0.86,
  collisionActiveZ: 0.81,
  minScale: 0.46,
  maxScale: 1.05,
  spreadRadius: 84,
  damage: 8,
  maxProjectiles: 48,
  tracerLength: 52,
  minTracerPx: 26,
  maxConeDeg: 68,
  maxConeTan: Math.tan((68 * Math.PI) / 180),
  minDropY: 40
};

let _muzzleFlashCanvas = null;
let _rocketGlowCanvas = null;
let _smokePuffCanvas = null;
let _impactFlashCanvas = null;
let _dangerZoneGlowCanvas = null;

function clamp(val, minVal, maxVal) {
  return val < minVal ? minVal : (val > maxVal ? maxVal : val);
}

function createRadialSprite64(c0, c1, c2) {
  if (typeof document === 'undefined') return null;
  const size = 64;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  if (!octx) return null;
  const r = size * 0.5;
  const grad = octx.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0.0, c0);
  grad.addColorStop(0.42, c1);
  grad.addColorStop(0.82, c2);
  grad.addColorStop(1.0, 'rgba(0,0,0,0)');
  octx.fillStyle = grad;
  octx.fillRect(0, 0, size, size);
  return off;
}

export function prepareArena1AirshipCombatBuffers() {
  if (typeof document === 'undefined') return;
  if (!_muzzleFlashCanvas) {
    _muzzleFlashCanvas = createRadialSprite64('rgba(255,255,240,1)', 'rgba(251,191,36,0.82)', 'rgba(249,115,22,0.18)');
  }
  if (!_rocketGlowCanvas) {
    _rocketGlowCanvas = createRadialSprite64('rgba(255,244,214,1)', 'rgba(249,115,22,0.86)', 'rgba(239,68,68,0.22)');
  }
  if (!_smokePuffCanvas) {
    _smokePuffCanvas = createRadialSprite64('rgba(226,232,240,0.62)', 'rgba(148,163,184,0.34)', 'rgba(100,116,139,0.08)');
  }
  if (!_impactFlashCanvas) {
    _impactFlashCanvas = createRadialSprite64('rgba(255,255,255,1)', 'rgba(251,191,36,0.80)', 'rgba(249,115,22,0.22)');
  }
  if (!_dangerZoneGlowCanvas) {
    _dangerZoneGlowCanvas = createRadialSprite64('rgba(239,68,68,0.42)', 'rgba(245,158,11,0.26)', 'rgba(239,68,68,0.06)');
  }
}

function getSegmentAABBHit(x1, y1, x2, y2, left, top, right, bottom) {
  let t0 = 0.0;
  let t1 = 1.0;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const p = [-dx, dx, -dy, dy];
  const q = [x1 - left, right - x1, y1 - top, bottom - y1];
  for (let k = 0; k < 4; k++) {
    if (p[k] === 0) {
      if (q[k] < 0) return null;
    } else {
      const t = q[k] / p[k];
      if (p[k] < 0) {
        if (t > t1) return null;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return null;
        if (t < t1) t1 = t;
      }
    }
  }
  if (t0 <= t1) {
    const startInside = x1 >= left && x1 <= right && y1 >= top && y1 <= bottom;
    const hitT = startInside ? 0 : t0;
    return {
      hit: true,
      t: hitT,
      x: x1 + dx * hitT,
      y: y1 + dy * hitT
    };
  }
  return null;
}

function getLiveArena1Covers() {
  if (typeof window !== 'undefined' && Array.isArray(window.ARENA_PLATFORMS)) {
    const covers = [];
    for (let i = 0; i < window.ARENA_PLATFORMS.length; i++) {
      const p = window.ARENA_PLATFORMS[i];
      if (p && p.isCover && p.solid !== false && p.intact !== false && (p.hp === undefined || p.hp > 0)) {
        covers.push(p);
      }
    }
    if (covers.length > 0) return covers;
  }
  return ARENA_1_COVERS;
}

export function isVtolMuzzleOccludedByRock(wx, wy) {
  for (let i = 0; i < ARENA_1_MOUNTAINS.length; i++) {
    const m = ARENA_1_MOUNTAINS[i];
    if (!m || !Array.isArray(m.polygon) || m.polygon.length < 3) continue;
    const b = m._polyBounds;
    if (b && (wx < b.minX || wx > b.maxX || wy < b.minY || wy > b.maxY)) continue;
    if (pointInPolygon(wx, wy, m.polygon)) {
      return { occluded: true, mountain: m };
    }
  }

  const covers = getLiveArena1Covers();
  for (let i = 0; i < covers.length; i++) {
    const cov = covers[i];
    if (!cov || cov.solid === false || cov.intact === false || (cov.hp !== undefined && cov.hp <= 0)) continue;
    if (wx >= cov.x && wx <= cov.x + cov.w && wy >= cov.y && wy <= cov.y + cov.h) {
      return { occluded: true, cover: cov };
    }
  }

  return null;
}

export function isPointInVtolFiringCone(muzzlePos, targetX, targetY) {
  if (!muzzlePos) return false;
  const dx = targetX - muzzlePos.x;
  const dy = targetY - muzzlePos.y;
  if (dy < VTOL_GUNSHIP_MINIGUN.minDropY) return false;
  return Math.abs(dx) <= dy * VTOL_GUNSHIP_MINIGUN.maxConeTan;
}

export function traceArena1VtolObstacleRay(x1, y1, x2, y2) {
  const rayMinX = Math.min(x1, x2) - 4;
  const rayMaxX = Math.max(x1, x2) + 4;
  const rayMinY = Math.min(y1, y2) - 4;
  const rayMaxY = Math.max(y1, y2) + 4;
  let closest = null;

  for (let i = 0; i < ARENA_1_MOUNTAINS.length; i++) {
    const m = ARENA_1_MOUNTAINS[i];
    if (!m || !Array.isArray(m.polygon) || m.polygon.length < 3) continue;
    const b = m._polyBounds;
    if (b && (rayMaxX < b.minX || rayMinX > b.maxX || rayMaxY < b.minY || rayMinY > b.maxY)) continue;
    const hit = getSegmentPolygonIntersection(x1, y1, x2, y2, m.polygon, b || null);
    if (hit && hit.hit && (!closest || hit.t < closest.t)) {
      closest = { ...hit, source: m.id, kind: 'mountain' };
    }
  }

  const covers = getLiveArena1Covers();
  for (let i = 0; i < covers.length; i++) {
    const cov = covers[i];
    if (!cov || cov.solid === false || cov.intact === false || (cov.hp !== undefined && cov.hp <= 0)) continue;
    const left = cov.x || 0;
    const top = cov.y || 0;
    const right = left + (cov.w || 0);
    const bottom = top + (cov.h || 0);
    if (rayMaxX < left || rayMinX > right || rayMaxY < top || rayMinY > bottom) continue;
    const hit = getSegmentAABBHit(x1, y1, x2, y2, left, top, right, bottom);
    if (hit && (!closest || hit.t < closest.t)) {
      closest = { ...hit, source: cov.id || 'cover', kind: 'cover', coverRef: cov };
    }
  }

  if (typeof window !== 'undefined' && Array.isArray(window.customObstacles)) {
    for (let i = 0; i < window.customObstacles.length; i++) {
      const ob = window.customObstacles[i];
      if (!ob || ob.solid === false || ob.destroyed) continue;
      const left = ob.x || 0;
      const top = ob.y || 0;
      const right = left + (ob.w || 40);
      const bottom = top + (ob.h || 40);
      if (rayMaxX < left || rayMinX > right || rayMaxY < top || rayMinY > bottom) continue;
      const hit = getSegmentAABBHit(x1, y1, x2, y2, left, top, right, bottom);
      if (hit && (!closest || hit.t < closest.t)) {
        closest = { ...hit, source: ob.id || 'obstacle', kind: 'obstacle' };
      }
    }
  }

  const abyssY = ARENA_1_CONFIG.abyssDeathY || 3960;
  if (y2 >= abyssY) {
    const dy = y2 - y1;
    const t = dy !== 0 ? clamp((abyssY - y1) / dy, 0, 1) : 0;
    if (!closest || t < closest.t) {
      closest = { hit: true, t, x: x1 + (x2 - x1) * t, y: abyssY, source: 'cloud_abyss', kind: 'abyss' };
    }
  }

  return closest;
}

export function hasArena1VtolLineOfSight(x1, y1, x2, y2) {
  return !traceArena1VtolObstacleRay(x1, y1, x2, y2);
}

export const arena1AirshipCombatState = {
  mode: 'IDLE',
  strike: {
    active: false,
    owner: null,
    targetX: 2000,
    targetY: 1600,
    age: 0,
    totalDuration: 0,
    rockets: []
  },
  gunship: {
    active: false,
    owner: null,
    ownerTeam: null,
    ownerName: 'OPERATOR',
    timer: 0,
    duration: VTOL_GUNSHIP_DURATION,
    firePhase: 'IDLE',
    phaseTimer: 0,
    shotAccum: 0,
    lockedTarget: null,
    orbitPhase: 0,
    holdX: 2000,
    holdY: 960,
    regroupTimer: 0,
    lastTargetRef: null,
    muzzleOccluded: false,
    inFiringCone: false,
    aimPoint: { x: 2000, y: 1400, active: false },
    muzzleFlashTimer: 0,
    recoilOffset: 0,
    killsCount: 0,
    shotsFired: 0,
    flareAnchored: false,
    flareX: null,
    flareY: null,
    zoneRadius: VTOL_GUNSHIP_FLARE_ZONE.radius
  },
  projectiles: [],
  impacts: [],
  podFlashes: []
};

export function resetArena1AirshipCombat() {
  const st = arena1AirshipCombatState;
  st.mode = 'IDLE';
  resetVtolAirstrikeState(st);

  st.gunship.active = false;
  st.gunship.owner = null;
  st.gunship.ownerTeam = null;
  st.gunship.ownerName = 'OPERATOR';
  st.gunship.timer = 0;
  st.gunship.duration = VTOL_GUNSHIP_DURATION;
  st.gunship.firePhase = 'IDLE';
  st.gunship.phaseTimer = 0;
  st.gunship.shotAccum = 0;
  st.gunship.lockedTarget = null;
  st.gunship.orbitPhase = 0;
  st.gunship.holdX = 2000;
  st.gunship.holdY = 960;
  st.gunship.regroupTimer = 0;
  st.gunship.lastTargetRef = null;
  st.gunship.muzzleOccluded = false;
  st.gunship.inFiringCone = false;
  st.gunship.aimPoint.x = 2000;
  st.gunship.aimPoint.y = 1400;
  st.gunship.aimPoint.active = false;
  st.gunship.muzzleFlashTimer = 0;
  st.gunship.recoilOffset = 0;
  st.gunship.killsCount = 0;
  st.gunship.shotsFired = 0;
  st.gunship.flareAnchored = false;
  st.gunship.flareX = null;
  st.gunship.flareY = null;
  st.gunship.zoneRadius = VTOL_GUNSHIP_FLARE_ZONE.radius;

  st.projectiles.length = 0;
  st.impacts.length = 0;
  st.podFlashes.length = 0;
  setAirshipTurretControl(null);
  clearAirshipCombatDirective();
}

export function isArena1VtolGunshipActive() {
  return !!(arena1AirshipCombatState.gunship.active && arena1AirshipCombatState.gunship.timer > 0);
}

export function getArena1VtolGunshipStatus(forOwner = null) {
  const g = arena1AirshipCombatState.gunship;
  const active = !!(g.active && g.timer > 0);
  const isLocalOwner = !forOwner || !g.owner || g.owner === forOwner || (!g.owner.isBot && !g.owner.isRemote && !forOwner.isBot && !forOwner.isRemote);
  return {
    active,
    timeRemaining: active ? Math.max(0, g.timer) : 0,
    duration: g.duration || VTOL_GUNSHIP_DURATION,
    owner: g.owner,
    ownerName: g.ownerName || 'OPERATOR',
    isLocalOwner: active && isLocalOwner
  };
}

export function getArena1AirshipCombatTelemetry() {
  const st = arena1AirshipCombatState;
  return {
    mode: st.mode,
    strikeActive: !!st.strike.active,
    gunshipActive: isArena1VtolGunshipActive(),
    gunshipTimeLeft: Number(Math.max(0, st.gunship.timer).toFixed(1)),
    activeRockets: st.strike.rockets.length,
    activeProjectiles: st.projectiles.length,
    killsCount: st.gunship.killsCount || 0
  };
}

export function hasArena1AirshipCombatWorldEffects() {
  const st = arena1AirshipCombatState;
  return st.projectiles.length > 0 || st.impacts.length > 0 || hasVtolAirstrikeWorldEffects(st) || (isArena1VtolGunshipActive() && st.gunship.aimPoint.active);
}

export function triggerArena1AirshipStrike(targetX = 2000, destYs = [], offsets = [], owner = null, options = {}) {
  prepareArena1AirshipCombatBuffers();
  return triggerVtolAirstrike(arena1AirshipCombatState, targetX, destYs, offsets, owner, options);
}

export function activateArena1VtolGunship(owner = null, options = {}) {
  prepareArena1AirshipCombatBuffers();
  const st = arena1AirshipCombatState;
  const g = st.gunship;
  const duration = (typeof options.duration === 'number' && options.duration > 0) ? options.duration : VTOL_GUNSHIP_DURATION;

  g.active = true;
  g.owner = owner;
  g.ownerTeam = owner?.team || null;
  g.ownerName = owner?.name || 'OPERATOR';
  g.timer = duration;
  g.duration = duration;
  g.firePhase = 'IDLE';
  g.phaseTimer = 0;
  g.shotAccum = 0;
  g.lockedTarget = null;
  g.orbitPhase = 0;
  g.regroupTimer = 0;
  g.lastTargetRef = null;
  g.muzzleOccluded = false;
  g.inFiringCone = false;
  g.aimPoint.active = false;
  g.muzzleFlashTimer = 0;
  g.recoilOffset = 0;
  g.killsCount = 0;
  g.shotsFired = 0;

  const hasFlareCoords = (
    typeof options.flareX === 'number' && !isNaN(options.flareX) && isFinite(options.flareX) &&
    typeof options.flareY === 'number' && !isNaN(options.flareY) && isFinite(options.flareY)
  );
  g.flareAnchored = hasFlareCoords;
  if (hasFlareCoords) {
    g.flareX = clamp(options.flareX, 260, 3740);
    g.flareY = clamp(options.flareY, 200, 3600);
    g.zoneRadius = (typeof options.zoneRadius === 'number' && options.zoneRadius > 100)
      ? options.zoneRadius
      : VTOL_GUNSHIP_FLARE_ZONE.radius;
    g.holdX = clamp(g.flareX, 460, 3540);
    g.holdY = clamp(
      g.flareY - VTOL_GUNSHIP_FLARE_ZONE.altOffsetY,
      VTOL_GUNSHIP_FLARE_ZONE.minPatrolY,
      VTOL_GUNSHIP_FLARE_ZONE.maxPatrolY
    );
  } else {
    g.flareX = null;
    g.flareY = null;
    g.zoneRadius = VTOL_GUNSHIP_FLARE_ZONE.radius;
    const anchorX = owner && typeof owner.x === 'number' ? owner.x : arena1AirshipState.x;
    const anchorY = owner && typeof owner.y === 'number' ? owner.y : 1200;
    g.holdX = clamp(anchorX, 480, 3520);
    g.holdY = clamp(anchorY - VTOL_GUNSHIP_FLIGHT_TUNING.altOffsetY, VTOL_GUNSHIP_FLIGHT_TUNING.minY, VTOL_GUNSHIP_FLIGHT_TUNING.maxY);
  }

  st.mode = 'GUNSHIP_SUPPORT';
  setAirshipCombatDirective({
    mode: 'GUNSHIP_SUPPORT',
    x: g.holdX,
    y: g.holdY,
    depth: VTOL_GUNSHIP_FLIGHT_TUNING.depthTargetActive,
    hoverAmp: 4.8
  });

  if (owner && !owner.isBot && !owner.isRemote) {
    triggerCombatFeedBanner('KILL', hasFlareCoords
      ? '[VTOL] DZIALKO MINIGUN KIERUJE SIE NAD FLARE (30S)'
      : '[VTOL] WSPARCIE DZIALKA MINIGUN AKTYWNE (30S)');
    try {
      playSound('ui_click');
    } catch (_) {}
  }

  const isHost = (typeof window !== 'undefined' && typeof window.isMatchHost === 'function') ? window.isMatchHost() : true;
  if (!options.fromNetwork && owner && !owner.isRemote && (!owner.isBot || isHost)) {
    if (typeof window !== 'undefined' && typeof window.sendKillstreakEvent === 'function') {
      window.sendKillstreakEvent({
        subType: 'VTOL_GUNSHIP',
        duration,
        flareX: g.flareAnchored ? Math.round(g.flareX) : null,
        flareY: g.flareAnchored ? Math.round(g.flareY) : null
      }, owner);
    }
  }

  return true;
}

function isHostileToVtol(candidate, owner, ownerTeam) {
  if (!candidate || candidate.isDead || candidate.active === false) return false;
  if (candidate === owner) return false;
  if (owner && candidate.id && owner.id && candidate.id === owner.id) return false;
  if ((candidate.spawnProtectionTimer || 0) > 0) return false;
  if ((candidate.y || 0) > (ARENA_1_CONFIG.cloudPlungeY || 3720)) return false;
  const isFFA = deathmatchState && deathmatchState.mode === DEATHMATCH_MODES.FFA;
  if (!isFFA && !candidate.isZombie && ownerTeam && candidate.team && ownerTeam === candidate.team) {
    return false;
  }
  return true;
}

function acquireVtolTarget(combatants, owner, ownerTeam, muzzlePos, muzzleOccluded, flareZone = null) {
  if (!Array.isArray(combatants) || combatants.length === 0) {
    return { bestConeLos: null, bestLos: null, bestAny: null };
  }
  let bestConeLos = null;
  let bestConeLosScore = Infinity;
  let bestLos = null;
  let bestLosScore = Infinity;
  let bestAny = null;
  let bestAnyScore = Infinity;

  const hasFlare = !!(flareZone && flareZone.active);
  const flareX = hasFlare ? flareZone.x : 0;
  const flareY = hasFlare ? flareZone.y : 0;
  const flareRad = hasFlare ? (flareZone.radius || VTOL_GUNSHIP_FLARE_ZONE.radius) : Infinity;

  const hasOwnerPos = !!(owner && typeof owner.x === 'number' && typeof owner.y === 'number');
  const ownerX = hasOwnerPos ? (owner.x + (owner.w || 28) * 0.5) : muzzlePos.x;
  const ownerY = hasOwnerPos ? (owner.y + (owner.h || 68) * 0.5) : muzzlePos.y;
  const bias = VTOL_GUNSHIP_FLIGHT_TUNING.ownerBiasWeight;

  for (let i = 0; i < combatants.length; i++) {
    const c = combatants[i];
    if (!isHostileToVtol(c, owner, ownerTeam)) continue;
    const tx = (c.x || 0) + (c.w || 28) * 0.5;
    const ty = (c.y || 0) + (c.h || 68) * 0.42;
    const dMuzzle = Math.hypot(tx - muzzlePos.x, ty - muzzlePos.y);
    let score;
    if (hasFlare) {
      const dFlare = Math.hypot(tx - flareX, ty - flareY);
      if (dFlare > flareRad) continue;
      score = dFlare * 0.80 + dMuzzle * 0.20;
    } else {
      const dOwner = hasOwnerPos ? Math.hypot(tx - ownerX, ty - ownerY) : dMuzzle;
      score = dMuzzle * (1 - bias) + dOwner * bias;
    }
    if (score < bestAnyScore) {
      bestAnyScore = score;
      bestAny = c;
    }
    if (!muzzleOccluded && hasArena1VtolLineOfSight(muzzlePos.x, muzzlePos.y, tx, ty)) {
      if (score < bestLosScore) {
        bestLosScore = score;
        bestLos = c;
      }
      if (score < bestConeLosScore && isPointInVtolFiringCone(muzzlePos, tx, ty)) {
        bestConeLosScore = score;
        bestConeLos = c;
      }
    }
  }

  return { bestConeLos, bestLos, bestAny };
}

function applyVtolGunshipDamage(target, owner, hitX, hitY, shotDirX, shotDirY = 0) {
  const baseDmg = VTOL_GUNSHIP_MINIGUN.damage;
  let hpDmg = baseDmg;
  if (target.hasVest && (target.vestHp || 0) > 0) {
    const absorbed = Math.min(target.vestHp, Math.max(1, Math.round(baseDmg * 0.45)));
    target.vestHp = Math.max(0, target.vestHp - absorbed);
    if (target.vestHp <= 0) {
      target.hasVest = false;
      if (target.visuals) target.visuals.hasVest = false;
    }
    hpDmg = Math.max(3, baseDmg - Math.round(absorbed * 0.65));
  }

  target.hp = Math.max(0, (target.hp || 0) - hpDmg);
  target.hitFlash = 0.85;
  target.lastAttacker = owner;
  target.lastAttackerTimer = 300;
  if (typeof target.vx === 'number') {
    target.vx += shotDirX * 1.25;
  }
  if (typeof triggerScreenShake === 'function') {
    triggerScreenShake(0.65);
  }
  try {
    spawnShrapnelStreak(hitX, hitY, shotDirX * 2.4, Math.min(-1.2, shotDirY * 1.6 - 1.4), 3);
    if (typeof window !== 'undefined' && typeof window.spawnBloodSpurt === 'function') {
      window.spawnBloodSpurt(hitX, hitY, shotDirX * 4.5, shotDirY * 3.5, 5);
    }
  } catch (_) {}

  if (typeof window !== 'undefined' && typeof window.sendHitDamage === 'function' && owner && !owner.isRemote && !owner.isBot) {
    if (target.isRemote && target.peerId) {
      window.sendHitDamage({
        target: 'remote',
        targetPeerId: target.peerId,
        damage: hpDmg,
        isHeadshot: false,
        isTorsoShot: true,
        hitX,
        hitY,
        weaponId: 'VTOL_GUNSHIP'
      });
    } else if (target.isBot && typeof window.getActiveBots === 'function') {
      const bIdx = window.getActiveBots().indexOf(target);
      if (bIdx !== -1) {
        window.sendHitDamage({
          target: 'bot',
          botIdx: bIdx,
          damage: hpDmg,
          isHeadshot: false,
          isTorsoShot: true,
          hitX,
          hitY,
          weaponId: 'VTOL_GUNSHIP'
        });
      }
    }
  }

  if (target.hp <= 0 && !target.isDead) {
    target.hp = 0;
    target.isDead = true;
    target.killer = owner || { name: 'DZIALKO VTOL', isSelf: false };
    target.killedByKillstreak = true;
    target.killerWeaponId = 'VTOL_GUNSHIP';
    target.killerBulletId = null;
    target.killedByHeadshot = false;
    target.respawnTimer = 180;
    target.deathImpulse = { vx: shotDirX * 4.2, vy: Math.min(-2.2, shotDirY * 2.4 - 2.2) };
    arena1AirshipCombatState.gunship.killsCount++;
    arena1AirshipCombatState.gunship.regroupTimer = VTOL_GUNSHIP_FLIGHT_TUNING.regroupPauseSec;
    if (typeof target.die === 'function') {
      target.die();
    }
  }
}

export function computeVtolProjectileKinematics(startX, startY, endX, endY, startZ = 0.78) {
  const cfg = VTOL_GUNSHIP_MINIGUN;
  const clampedZ = clamp(startZ, 0.55, 0.90);
  const dx = endX - startX;
  const dy = endY - startY;
  const dist2D = Math.max(1, Math.hypot(dx, dy));
  const zWorldDelta = Math.max(0, 1.0 - clampedZ) * cfg.zWorldScale;
  const effDist = Math.hypot(dx, dy, zWorldDelta);
  const flightDuration = clamp(effDist / cfg.muzzleSpeedPxSec, cfg.flightMinSec, cfg.flightMaxSec);
  const arcScale = clamp((dist2D - cfg.arcStartDistPx) / cfg.arcSpanDistPx, 0, 1);
  const arcHeight = cfg.arcMinPx + arcScale * (cfg.arcMaxPx - cfg.arcMinPx);
  return { dx, dy, dist2D, zWorldDelta, effDist, flightDuration, arcHeight, startZ: clampedZ };
}

function spawnVtolMinigunProjectile(muzzlePos, aimX, aimY) {
  const st = arena1AirshipCombatState;
  const g = st.gunship;
  if (g.muzzleOccluded) return false;
  if (!isPointInVtolFiringCone(muzzlePos, aimX, aimY)) return false;

  // Organiczny rozrzut wewnatrz promienia pola razenia (rozklad jednorodny na kole)
  const angle = Math.random() * Math.PI * 2;
  const rad = Math.sqrt(Math.random()) * VTOL_GUNSHIP_MINIGUN.spreadRadius;
  const endX = aimX + Math.cos(angle) * rad;
  const endY = aimY + Math.sin(angle) * rad;

  const startX = muzzlePos.x;
  const startY = muzzlePos.y;
  const kin = computeVtolProjectileKinematics(startX, startY, endX, endY, arena1AirshipState.depth || 0.76);
  const { dx, dy, flightDuration, arcHeight, startZ } = kin;

  // Styczna poczatkowa przy t=0 (plaska z bliska, delikatny luk 2.5D z daleka)
  const tanX0 = dx;
  const tanY0 = dy - 4 * arcHeight;
  const tanLen0 = Math.max(1, Math.hypot(tanX0, tanY0));

  st.projectiles.push({
    startX,
    startY,
    startZ,
    endX,
    endY,
    arcHeight,
    flightDuration,
    t: 0,
    x: startX,
    y: startY,
    prevX: startX,
    prevY: startY,
    z: startZ,
    scale: VTOL_GUNSHIP_MINIGUN.minScale,
    dirX: tanX0 / tanLen0,
    dirY: tanY0 / tanLen0,
    owner: g.owner,
    ownerTeam: g.ownerTeam
  });
  if (st.projectiles.length > VTOL_GUNSHIP_MINIGUN.maxProjectiles) {
    st.projectiles.shift();
  }

  g.muzzleFlashTimer = 0.068;
  g.recoilOffset = 1.0;
  g.shotsFired++;
  setAirshipTurretControl({
    deploy: true,
    aimWorldX: aimX,
    aimWorldY: aimY,
    spinning: true,
    firing: true,
    recoilImpulse: 0.48,
    camera: (typeof window !== 'undefined' && window.camera) ? window.camera : null
  });

  try {
    playSound('weapon_ak47', { volume: 0.28, pitch: 0.86 + Math.random() * 0.14 });
  } catch (_) {}

  return true;
}

function damageArena1CoverFromVtol(cov, dmg) {
  if (!cov || cov.solid === false || cov.intact === false || typeof cov.hp !== 'number') return;
  cov.hp = Math.max(0, cov.hp - dmg);
  if (cov.hp <= 0) {
    cov.intact = false;
    cov.solid = false;
    cov.isPlatform = false;
    cov.blocksBullets = false;
    try {
      spawnConcreteDebris(cov.x + cov.w * 0.5, cov.y + cov.h * 0.5, 10, 0, -2.2);
    } catch (_) {}
  }
}

function updateVtolMinigunProjectiles(safeDt, combatants) {
  const st = arena1AirshipCombatState;
  const projs = st.projectiles;
  const list = Array.isArray(combatants) ? combatants : [];
  const cfg = VTOL_GUNSHIP_MINIGUN;

  for (let i = projs.length - 1; i >= 0; i--) {
    const p = projs[i];
    p.prevX = p.x;
    p.prevY = p.y;
    p.t += safeDt / Math.max(0.1, p.flightDuration || 0.44);

    if (p.t > cfg.maxT) {
      projs.splice(i, 1);
      continue;
    }

    const dxSpan = p.endX - p.startX;
    const dySpan = p.endY - p.startY;
    if (p.t <= 1.0) {
      const arcOffsetY = -p.arcHeight * 4 * p.t * (1 - p.t);
      p.x = p.startX + dxSpan * p.t;
      p.y = p.startY + dySpan * p.t + arcOffsetY;
      p.z = p.startZ + (1.0 - p.startZ) * p.t;
    } else {
      // Krotki wybieg po stycznej po przekroczeniu planu walki Z=1.0 (t <= 1.22)
      const over = p.t - 1.0;
      p.x = p.endX + dxSpan * over;
      p.y = p.endY + (dySpan + 4 * p.arcHeight) * over;
      p.z = 1.0;
    }

    const stepDx = p.x - p.prevX;
    const stepDy = p.y - p.prevY;
    const stepLen = Math.hypot(stepDx, stepDy);
    if (stepLen > 0.001) {
      p.dirX = stepDx / stepLen;
      p.dirY = stepDy / stepLen;
    }

    const zNorm = clamp((p.z - p.startZ) / Math.max(0.05, 1.0 - p.startZ), 0, 1);
    p.scale = cfg.minScale + (cfg.maxScale - cfg.minScale) * zNorm;

    if (p.x < -120 || p.x > 4120 || p.y < -120 || p.y > 4050) {
      projs.splice(i, 1);
      continue;
    }

    // Kolizje z planem walki (9 gor, glazy, wrogowie) aktywuja sie przy wejsciu pocisku w plan Z >= 0.84
    if (p.z < cfg.collisionActiveZ) continue;

    // 1. Test kolizji odcinka ruchu z 9 gorami ARENA_1_MOUNTAINS, glazami ARENA_1_COVERS i otchlania
    const obsHit = traceArena1VtolObstacleRay(p.prevX, p.prevY, p.x, p.y);
    const obsT = obsHit ? obsHit.t : Infinity;

    // 2. Test kolizji z wrogimi graczami i botami (przed przeszkoda!)
    let bestEnemy = null;
    let bestEnemyHit = null;
    let bestEnemyT = obsT;

    for (let cIdx = 0; cIdx < list.length; cIdx++) {
      const c = list[cIdx];
      if (!isHostileToVtol(c, p.owner, p.ownerTeam)) continue;
      const hit = getSegmentAABBHit(
        p.prevX,
        p.prevY,
        p.x,
        p.y,
        (c.x || 0) - 4,
        (c.y || 0) - 4,
        (c.x || 0) + (c.w || 28) + 4,
        (c.y || 0) + (c.h || 68) + 4
      );
      if (hit && hit.t < bestEnemyT) {
        bestEnemyT = hit.t;
        bestEnemy = c;
        bestEnemyHit = hit;
      }
    }

    if (bestEnemy && bestEnemyHit) {
      applyVtolGunshipDamage(bestEnemy, p.owner, bestEnemyHit.x, bestEnemyHit.y, p.dirX, p.dirY);
      st.impacts.push({
        x: bestEnemyHit.x,
        y: bestEnemyHit.y,
        life: 0.20,
        maxLife: 0.20,
        scale: 1.05,
        isHit: true
      });
      if (st.impacts.length > 28) st.impacts.shift();
      projs.splice(i, 1);
      continue;
    }

    if (obsHit) {
      if (obsHit.kind === 'cover' && obsHit.coverRef) {
        damageArena1CoverFromVtol(obsHit.coverRef, VTOL_GUNSHIP_MINIGUN.damage);
      }
      if (obsHit.kind !== 'abyss') {
        try {
          spawnConcreteDebris(obsHit.x, obsHit.y, 2, -p.dirX * 1.4, -1.6);
        } catch (_) {}
        st.impacts.push({
          x: obsHit.x,
          y: obsHit.y,
          life: 0.18,
          maxLife: 0.18,
          scale: 0.78,
          isHit: false
        });
        if (st.impacts.length > 28) st.impacts.shift();
      }
      projs.splice(i, 1);
    }
  }
}

export function updateArena1AirshipCombat(dt = (1 / 60), combatants = [], animTime = 0) {
  const safeDt = Math.min(Math.max(dt || (1 / 60), 0.001), 0.05);
  const st = arena1AirshipCombatState;

  // 1. Aktualizacja trybu #2 NALOT (bombardowanie rakietowe VTOL 2.5D)
  updateVtolAirstrike(st, safeDt, combatants);

  // 2. Aktualizacja trybu #3 DZIALKO VTOL (30s z bliska, pole razenia + fizyczny minigun)
  const g = st.gunship;
  if (g.active) {
    g.timer -= safeDt;
    g.orbitPhase += safeDt * 0.85;
    if (g.muzzleFlashTimer > 0) g.muzzleFlashTimer = Math.max(0, g.muzzleFlashTimer - safeDt);
    if (g.recoilOffset > 0) g.recoilOffset = Math.max(0, g.recoilOffset - safeDt * 6.0);

    if (g.timer <= 0) {
      g.active = false;
      g.timer = 0;
      g.lockedTarget = null;
      g.firePhase = 'IDLE';
      g.phaseTimer = 0;
      g.shotAccum = 0;
      g.aimPoint.active = false;
      g.muzzleFlashTimer = 0;
      if (g.owner && !g.owner.isBot && !g.owner.isRemote) {
        triggerCombatFeedBanner('KILL', '[VTOL] WSPARCIE POWIETRZNE ZAKONCZONE - ODLOT');
      }
      if (!st.strike.active) {
        st.mode = 'IDLE';
        clearAirshipCombatDirective();
      } else {
        st.mode = 'STRIKE_RUN';
      }
    } else {
      st.mode = 'GUNSHIP_SUPPORT';
      const cam = (typeof window !== 'undefined' && window.camera) ? window.camera : null;
      const muzzlePos = getAirshipCannonMuzzleWorldPos(cam);
      const occlusion = isVtolMuzzleOccludedByRock(muzzlePos.x, muzzlePos.y);
      g.muzzleOccluded = !!occlusion;

      const flareZone = (g.flareAnchored && typeof g.flareX === 'number' && typeof g.flareY === 'number')
        ? { active: true, x: g.flareX, y: g.flareY, radius: g.zoneRadius || VTOL_GUNSHIP_FLARE_ZONE.radius }
        : null;
      const { bestConeLos, bestLos, bestAny } = acquireVtolTarget(combatants, g.owner, g.ownerTeam, muzzlePos, g.muzzleOccluded, flareZone);
      const chosenTarget = bestConeLos || bestLos || null;

      if (g.lastTargetRef && g.lastTargetRef.isDead && g.regroupTimer <= 0) {
        g.regroupTimer = VTOL_GUNSHIP_FLIGHT_TUNING.regroupPauseSec;
      }
      g.lockedTarget = chosenTarget;
      if (chosenTarget) {
        g.lastTargetRef = chosenTarget;
      }

      const tune = VTOL_GUNSHIP_FLIGHT_TUNING;
      const fZone = VTOL_GUNSHIP_FLARE_ZONE;
      const activeMinY = g.flareAnchored ? fZone.minPatrolY : tune.minY;
      const activeMaxY = g.flareAnchored ? fZone.maxPatrolY : tune.maxY;

      // Pozycjonowanie ciezkiego gunshipa (z ucieczka zza skaly gdy lufa jest zaslonieta)
      if (g.muzzleOccluded) {
        g.muzzleFlashTimer = 0;
        g.firePhase = 'IDLE';
        g.phaseTimer = 0;
        g.shotAccum = 0;
        g.aimPoint.active = false;
        g.inFiringCone = false;
        const mBounds = occlusion.mountain?._polyBounds;
        const mCenterX = mBounds ? (mBounds.minX + mBounds.maxX) * 0.5 : 2000;
        const escapeDirX = (muzzlePos.x >= mCenterX) ? 1 : -1;
        g.holdX = clamp(g.holdX + escapeDirX * 160 * safeDt, 480, 3520);
        g.holdY = clamp(g.holdY - 120 * safeDt, activeMinY, activeMaxY);
      } else if (g.regroupTimer > 0) {
        g.regroupTimer = Math.max(0, g.regroupTimer - safeDt);
      } else if (g.flareAnchored) {
        const patrolCenterX = clamp(g.flareX, 460, 3540);
        const patrolBaseY = clamp(g.flareY - fZone.altOffsetY, fZone.minPatrolY, fZone.maxPatrolY);
        const halfW = fZone.patrolHalfWidth;
        const zoneMinX = clamp(g.flareX - halfW, 460, 3540);
        const zoneMaxX = clamp(g.flareX + halfW, 460, 3540);
        const focusEntity = chosenTarget || bestAny || null;
        if (focusEntity && typeof focusEntity.x === 'number' && typeof focusEntity.y === 'number') {
          const fx = focusEntity.x + (focusEntity.w || 28) * 0.5;
          const fy = focusEntity.y + (focusEntity.h || 68) * 0.42;
          const desiredX = clamp(fx, zoneMinX, zoneMaxX);
          const desiredY = clamp(Math.min(patrolBaseY, fy - 180), fZone.minPatrolY, fZone.maxPatrolY);
          g.holdX = clamp(g.holdX + (desiredX - g.holdX) * Math.min(1, safeDt * 1.4), 460, 3540);
          g.holdY = clamp(g.holdY + (desiredY - g.holdY) * Math.min(1, safeDt * 1.2), fZone.minPatrolY, fZone.maxPatrolY);
        } else {
          const sectorPatrolX = clamp(patrolCenterX + Math.sin(g.orbitPhase * 0.42) * halfW, 460, 3540);
          g.holdX = clamp(g.holdX + (sectorPatrolX - g.holdX) * Math.min(1, safeDt * 1.2), 460, 3540);
          g.holdY = clamp(g.holdY + (patrolBaseY - g.holdY) * Math.min(1, safeDt * 1.1), fZone.minPatrolY, fZone.maxPatrolY);
        }
      } else {
        const focusEntity = chosenTarget || bestAny || g.owner;
        if (focusEntity && typeof focusEntity.x === 'number' && typeof focusEntity.y === 'number') {
          const fx = focusEntity.x + (focusEntity.w || 28) * 0.5;
          const fy = focusEntity.y + (focusEntity.h || 68) * 0.42;
          const idealX = clamp(fx, 480, 3520);
          const idealY = clamp(fy - tune.altOffsetY, tune.minY, tune.maxY);

          const distToTarget = Math.hypot(fx - muzzlePos.x, fy - muzzlePos.y);
          const inConeNow = !!(bestConeLos && distToTarget <= tune.holdLosRange);
          const dxFromHold = Math.abs(idealX - g.holdX);
          const dyFromHold = Math.abs(idealY - g.holdY);

          if (inConeNow) {
            if (dxFromHold > tune.deadzoneX) {
              g.holdX = clamp(g.holdX + (idealX - g.holdX) * Math.min(1, safeDt * 1.1), 480, 3520);
            }
            if (dyFromHold > tune.deadzoneY) {
              g.holdY = clamp(g.holdY + (idealY - g.holdY) * Math.min(1, safeDt * 0.85), tune.minY, tune.maxY);
            }
          } else {
            g.holdX = clamp(g.holdX + (idealX - g.holdX) * Math.min(1, safeDt * 1.4), 480, 3520);
            g.holdY = clamp(g.holdY + (idealY - g.holdY) * Math.min(1, safeDt * 1.1), tune.minY, tune.maxY);
          }
        }
      }

      const slowDriftX = Math.sin(g.orbitPhase * 0.48) * (g.flareAnchored ? 28 : 46);
      const slowDriftY = Math.cos(g.orbitPhase * 0.36) * 18;
      setAirshipCombatDirective({
        mode: 'GUNSHIP_SUPPORT',
        x: clamp(g.holdX + slowDriftX, 460, 3540),
        y: clamp(g.holdY + slowDriftY, activeMinY, activeMaxY),
        depth: bestConeLos ? tune.depthTargetActive : tune.depthTargetHold,
        hoverAmp: 4.8
      });

      // Aktualizacja pola razenia (aimPoint z ograniczona predkoscia sledzenia) i cyklu miniguna
      if (!g.muzzleOccluded) {
        if (bestConeLos) {
          const tx = (bestConeLos.x || 0) + (bestConeLos.w || 28) * 0.5;
          const ty = (bestConeLos.y || 0) + (bestConeLos.h || 68) * 0.42;

          if (!g.aimPoint.active) {
            g.aimPoint.x = tx;
            g.aimPoint.y = ty;
            g.aimPoint.active = true;
          } else {
            const adx = tx - g.aimPoint.x;
            const ady = ty - g.aimPoint.y;
            const adist = Math.hypot(adx, ady);
            const maxStep = VTOL_GUNSHIP_DANGER_ZONE.trackSpeed * safeDt;
            if (adist > maxStep && adist > 0.001) {
              g.aimPoint.x += (adx / adist) * maxStep;
              g.aimPoint.y += (ady / adist) * maxStep;
            } else {
              g.aimPoint.x = tx;
              g.aimPoint.y = ty;
            }
          }

          g.inFiringCone = isPointInVtolFiringCone(muzzlePos, g.aimPoint.x, g.aimPoint.y);

          if (!g.inFiringCone) {
            g.firePhase = 'IDLE';
            g.phaseTimer = 0;
            g.shotAccum = 0;
          } else if (g.firePhase === 'IDLE') {
            g.firePhase = 'TELEGRAPH';
            g.phaseTimer = VTOL_GUNSHIP_DANGER_ZONE.telegraphDuration;
            g.shotAccum = 0;
            try {
              playSound('ui_mortar_lock', { volume: 0.32 });
            } catch (_) {}
          } else if (g.firePhase === 'TELEGRAPH') {
            g.phaseTimer -= safeDt;
            if (g.phaseTimer <= 0) {
              g.firePhase = 'FIRING';
              g.phaseTimer = VTOL_GUNSHIP_MINIGUN.burstDuration;
              g.shotAccum = VTOL_GUNSHIP_MINIGUN.shotInterval;
            }
          } else if (g.firePhase === 'FIRING') {
            g.phaseTimer -= safeDt;
            g.shotAccum += safeDt;
            const interval = VTOL_GUNSHIP_MINIGUN.shotInterval;
            while (g.shotAccum >= interval) {
              g.shotAccum -= interval;
              spawnVtolMinigunProjectile(muzzlePos, g.aimPoint.x, g.aimPoint.y);
            }
            if (g.phaseTimer <= 0) {
              g.firePhase = 'COOLDOWN';
              g.phaseTimer = VTOL_GUNSHIP_MINIGUN.cooldownDuration;
              g.shotAccum = 0;
            }
          } else if (g.firePhase === 'COOLDOWN') {
            g.phaseTimer -= safeDt;
            if (g.phaseTimer <= 0) {
              g.firePhase = 'TELEGRAPH';
              g.phaseTimer = VTOL_GUNSHIP_DANGER_ZONE.telegraphDuration;
              g.shotAccum = 0;
              try {
                playSound('ui_mortar_lock', { volume: 0.28 });
              } catch (_) {}
            }
          }
        } else {
          g.inFiringCone = false;
          if (g.firePhase === 'FIRING' || g.firePhase === 'TELEGRAPH') {
            g.firePhase = 'IDLE';
            g.phaseTimer = 0;
            g.shotAccum = 0;
          }
          g.aimPoint.active = false;
        }
      }

      // Synchronizacja ruchomej wiezyczki miniguna (rozlozenie, kat sledzenia, rozkrecanie luf)
      const aimTargetX = g.aimPoint.active
        ? g.aimPoint.x
        : (chosenTarget ? ((chosenTarget.x || 0) + (chosenTarget.w || 28) * 0.5) : null);
      const aimTargetY = g.aimPoint.active
        ? g.aimPoint.y
        : (chosenTarget ? ((chosenTarget.y || 0) + (chosenTarget.h || 68) * 0.42) : null);
      setAirshipTurretControl({
        deploy: true,
        aimWorldX: aimTargetX,
        aimWorldY: aimTargetY,
        spinning: !g.muzzleOccluded && (g.firePhase === 'TELEGRAPH' || g.firePhase === 'FIRING'),
        firing: !g.muzzleOccluded && g.firePhase === 'FIRING',
        camera: cam
      });
    }
  } else {
    setAirshipTurretControl(null);
  }

  // 3. Fizyka lecacych pociskow miniguna (dziala rowniez po wygasnieciu 30s az doleca)
  if (st.projectiles.length > 0) {
    updateVtolMinigunProjectiles(safeDt, combatants);
  }

  // 4. Wygaszanie blyskow trafien i wyrzutni
  for (let i = st.impacts.length - 1; i >= 0; i--) {
    st.impacts[i].life -= safeDt;
    if (st.impacts[i].life <= 0) st.impacts.splice(i, 1);
  }
  for (let i = st.podFlashes.length - 1; i >= 0; i--) {
    st.podFlashes[i].life -= safeDt;
    if (st.podFlashes[i].life <= 0) st.podFlashes.splice(i, 1);
  }
}

function drawFrontalMuzzleStarburst(ctx, cx, cy, baseR, rot, alpha) {
  const rays = 6;
  ctx.globalAlpha = clamp(alpha * 0.92, 0, 1);
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  for (let i = 0; i < rays * 2; i++) {
    const a = rot + (i * Math.PI) / rays;
    const rad = (i % 2 === 0) ? baseR : (baseR * 0.34);
    const px = cx + Math.cos(a) * rad;
    const py = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  for (let i = 0; i < rays * 2; i++) {
    const a = rot + 0.26 + (i * Math.PI) / rays;
    const rad = (i % 2 === 0) ? (baseR * 0.56) : (baseR * 0.20);
    const px = cx + Math.cos(a) * rad;
    const py = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

export function drawArena1AirshipCombatBackdrop(ctx, camera, animTime = 0) {
  if (!ctx) return;
  const st = arena1AirshipCombatState;
  const shipVisible = !!(arena1AirshipState.visible && arena1AirshipState.lastDrawMetrics);
  const showMuzzle = shipVisible && st.gunship.muzzleFlashTimer > 0 && !st.gunship.muzzleOccluded;
  const fgLayerZ = VTOL_GUNSHIP_MINIGUN.fgLayerZ;
  let hasBackProjs = false;
  for (let i = 0; i < st.projectiles.length; i++) {
    if (st.projectiles[i].z < fgLayerZ) {
      hasBackProjs = true;
      break;
    }
  }
  let hasBackStrikeRockets = false;
  const strikeRockets = st.strike.rockets || [];
  for (let i = 0; i < strikeRockets.length; i++) {
    const r = strikeRockets[i];
    if (r.launched && !r.detonated && !r.expired && r.z < VTOL_AIRSTRIKE_CONFIG.fgLayerZ) {
      hasBackStrikeRockets = true;
      break;
    }
  }
  const strikePuffs = st.strike.smokePuffs || [];
  if (!hasBackStrikeRockets) {
    for (let i = 0; i < strikePuffs.length; i++) {
      if (strikePuffs[i].z < VTOL_AIRSTRIKE_CONFIG.fgLayerZ) {
        hasBackStrikeRockets = true;
        break;
      }
    }
  }
  const hasAny = showMuzzle || hasBackProjs || hasBackStrikeRockets || (shipVisible && st.podFlashes.length > 0);
  if (!hasAny) return;

  prepareArena1AirshipCombatBuffers();
  const metrics = arena1AirshipState.lastDrawMetrics;
  const zoom = (camera && camera.zoom) ? camera.zoom : (metrics ? (metrics.zoom || 1) : 1);
  const camX = (camera && typeof camera.x === 'number') ? camera.x : (metrics ? (metrics.camX || 0) : 0);
  const camY = (camera && typeof camera.y === 'number') ? camera.y : (metrics ? (metrics.camY || 0) : 0);

  drawVtolAirstrikeBackdrop(ctx, st, camera, _rocketGlowCanvas);

  if (!showMuzzle && !hasBackProjs) return;

  ctx.save();
  try {
    // 3. Czolowy, gwiazdzisty blysk wylotowy na tarczy miniguna (WYLACZNIE gdy !muzzleOccluded)
    if (showMuzzle) {
      const cp = getAirshipCannonMuzzleScreenPos(metrics);
      if (cp) {
        const flashRatio = clamp(st.gunship.muzzleFlashTimer / 0.068, 0, 1);
        const flicker = 0.80 + 0.32 * Math.abs(Math.sin(animTime * 48));
        const depthScale = clamp(0.65 + (metrics.depth || 0.76) * 0.45, 0.70, 1.12);
        const haloSz = Math.max(16, metrics.drawW * 0.13) * flicker * depthScale;
        if (_muzzleFlashCanvas) {
          ctx.globalAlpha = flashRatio * 0.85;
          ctx.drawImage(_muzzleFlashCanvas, cp.x - haloSz * 0.5, cp.y - haloSz * 0.5, haloSz, haloSz);
        }
        drawFrontalMuzzleStarburst(ctx, cp.x, cp.y, haloSz * 0.34, animTime * 32, flashRatio);
      }
    }

    // 4. Pierwsza faza lotu pociskow 2.5D (z < 0.86, ZA 9 brylami gor — smukla igla w mgle)
    if (hasBackProjs) {
      const cfg = VTOL_GUNSHIP_MINIGUN;
      const baseLen = cfg.tracerLength;
      ctx.lineJoin = 'miter';
      ctx.lineCap = 'butt';
      for (let i = 0; i < st.projectiles.length; i++) {
        const p = st.projectiles[i];
        if (p.z >= fgLayerZ) continue;
        const sc = p.scale || cfg.minScale;
        const lenPx = Math.max(cfg.minTracerPx * zoom, baseLen * (0.56 + 0.44 * sc) * zoom);
        const halfW = Math.max(0.9, 1.50 * sc * zoom);
        const sx1 = (p.x - camX) * zoom;
        const sy1 = (p.y - camY) * zoom;
        const perpX = -p.dirY;
        const perpY = p.dirX;
        const shX = sx1 - p.dirX * (lenPx * 0.20);
        const shY = sy1 - p.dirY * (lenPx * 0.20);
        const tailX = sx1 - p.dirX * lenPx;
        const tailY = sy1 - p.dirY * lenPx;
        const fogFade = clamp(0.56 + 0.44 * ((p.z - 0.72) / 0.28), 0.52, 0.90);

        ctx.globalAlpha = 0.24 * fogFade;
        ctx.strokeStyle = '#121822';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(sx1 - p.dirX * (lenPx * 0.80), sy1 - p.dirY * (lenPx * 0.80));
        ctx.lineTo(sx1 - p.dirX * (lenPx * 1.45), sy1 - p.dirY * (lenPx * 1.45));
        ctx.stroke();

        ctx.globalAlpha = 0.88 * fogFade;
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(sx1, sy1);
        ctx.lineTo(shX + perpX * halfW, shY + perpY * halfW);
        ctx.lineTo(tailX, tailY);
        ctx.lineTo(shX - perpX * halfW, shY - perpY * halfW);
        ctx.closePath();
        ctx.fill();

        ctx.globalAlpha = 0.72 * fogFade;
        ctx.strokeStyle = '#0f121a';
        ctx.lineWidth = 1.0;
        ctx.stroke();

        ctx.globalAlpha = 0.94 * fogFade;
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.moveTo(sx1, sy1);
        ctx.lineTo(shX + perpX * (halfW * 0.45), shY + perpY * (halfW * 0.45));
        ctx.lineTo(sx1 - p.dirX * (lenPx * 0.55), sy1 - p.dirY * (lenPx * 0.55));
        ctx.lineTo(shX - perpX * (halfW * 0.45), shY - perpY * (halfW * 0.45));
        ctx.closePath();
        ctx.fill();
      }
    }
  } finally {
    ctx.restore();
  }
}

function drawVtolDangerZone(ctx, g) {
  if (!g.active || !g.aimPoint.active || g.muzzleOccluded) return;
  const ax = g.aimPoint.x;
  const ay = g.aimPoint.y;
  const isFiring = (g.firePhase === 'FIRING');
  const isTelegraph = (g.firePhase === 'TELEGRAPH');
  if (!isFiring && !isTelegraph && g.firePhase !== 'COOLDOWN') return;

  const pulse = 0.5 + 0.5 * Math.sin((g.orbitPhase || 0) * (isFiring ? 14 : 8));
  const baseR = VTOL_GUNSHIP_DANGER_ZONE.radius;
  const r = isFiring ? (baseR * (0.94 + pulse * 0.06)) : (baseR * (0.98 + pulse * 0.05));

  // 1. Miekka czerwono-bursztynowa poswiata z pre-baked sprite'a 64x64 (zero gradientow na #game)
  if (_dangerZoneGlowCanvas) {
    ctx.globalAlpha = isFiring ? (0.42 + pulse * 0.16) : (isTelegraph ? (0.28 + pulse * 0.14) : 0.14);
    ctx.drawImage(_dangerZoneGlowCanvas, ax - r, ay - r, r * 2, r * 2);
  }

  // 2. Segmentowany obrys strefy zagrozenia z ciemna obwodka kontrastowa (czytelny na jasnym niebie i skale)
  const mainCol = isFiring ? '#ef4444' : (isTelegraph ? '#f59e0b' : '#fb923c');
  const segCount = 4;
  const gap = 0.24;
  const rotOffset = (g.orbitPhase || 0) * (isFiring ? 1.1 : 0.55);

  ctx.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass === 0 ? 'rgba(15, 6, 8, 0.55)' : mainCol;
    ctx.lineWidth = pass === 0 ? 4.6 : 2.2;
    ctx.globalAlpha = pass === 0 ? 0.58 : (isFiring ? 0.92 : (0.68 + pulse * 0.22));
    ctx.beginPath();
    for (let s = 0; s < segCount; s++) {
      const a0 = rotOffset + s * (Math.PI * 0.5) + gap;
      const a1 = rotOffset + (s + 1) * (Math.PI * 0.5) - gap;
      ctx.moveTo(ax + Math.cos(a0) * r, ay + Math.sin(a0) * r);
      ctx.arc(ax, ay, r, a0, a1);
    }
    ctx.stroke();
  }

  // 3. 4 wyrazne narozniki celownicze wokol pola razenia
  const bOff = r + 6;
  const bLen = 14;
  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass === 0 ? 'rgba(15, 6, 8, 0.62)' : (isFiring ? '#fef08a' : mainCol);
    ctx.lineWidth = pass === 0 ? 4.0 : 1.9;
    ctx.globalAlpha = pass === 0 ? 0.62 : 0.92;
    ctx.beginPath();
    ctx.moveTo(ax - bOff, ay - bOff + bLen); ctx.lineTo(ax - bOff, ay - bOff); ctx.lineTo(ax - bOff + bLen, ay - bOff);
    ctx.moveTo(ax + bOff - bLen, ay - bOff); ctx.lineTo(ax + bOff, ay - bOff); ctx.lineTo(ax + bOff, ay - bOff + bLen);
    ctx.moveTo(ax - bOff, ay + bOff - bLen); ctx.lineTo(ax - bOff, ay + bOff); ctx.lineTo(ax - bOff + bLen, ay + bOff);
    ctx.moveTo(ax + bOff - bLen, ay + bOff); ctx.lineTo(ax + bOff, ay + bOff); ctx.lineTo(ax + bOff, ay + bOff - bLen);
    ctx.stroke();
  }
}

export function drawArena1AirshipCombatWorld(ctx) {
  if (!ctx) return;
  const st = arena1AirshipCombatState;
  if (!hasArena1AirshipCombatWorldEffects()) return;
  prepareArena1AirshipCombatBuffers();

  ctx.save();
  try {
    // 1. Widoczne, uciekalne pole razenia miniguna oraz strefa bombardowania #2 NALOT
    drawVtolDangerZone(ctx, st.gunship);
    drawVtolAirstrikeWorld(ctx, st, arena1AirshipState.animTime || 0);

    // 2. Druga faza lotu pociskow 2.5D (z >= 0.86, PRZED gorami i postaciami — smukla igla predkosci)
    if (st.projectiles.length > 0) {
      const cfg = VTOL_GUNSHIP_MINIGUN;
      const baseLen = cfg.tracerLength;
      const fgLayerZ = cfg.fgLayerZ;
      ctx.lineJoin = 'miter';
      ctx.lineCap = 'butt';
      for (let i = 0; i < st.projectiles.length; i++) {
        const p = st.projectiles[i];
        if (p.z < fgLayerZ) continue;
        const sc = p.scale || 1.0;
        const len = Math.max(cfg.minTracerPx * 1.25, baseLen * (0.68 + 0.48 * sc));
        const halfW = Math.max(1.15, 1.60 * sc);
        const perpX = -p.dirY;
        const perpY = p.dirX;
        const shX = p.x - p.dirX * (len * 0.20);
        const shY = p.y - p.dirY * (len * 0.20);
        const tailX = p.x - p.dirX * len;
        const tailY = p.y - p.dirY * len;

        ctx.globalAlpha = 0.26;
        ctx.strokeStyle = '#121822';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(p.x - p.dirX * (len * 0.82), p.y - p.dirY * (len * 0.82));
        ctx.lineTo(p.x - p.dirX * (len * 1.50), p.y - p.dirY * (len * 1.50));
        ctx.stroke();

        ctx.globalAlpha = 0.95;
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(shX + perpX * halfW, shY + perpY * halfW);
        ctx.lineTo(tailX, tailY);
        ctx.lineTo(shX - perpX * halfW, shY - perpY * halfW);
        ctx.closePath();
        ctx.fill();

        ctx.globalAlpha = 0.80;
        ctx.strokeStyle = '#0f121a';
        ctx.lineWidth = 1.1;
        ctx.stroke();

        ctx.globalAlpha = 1.0;
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.moveTo(p.x - p.dirX * 0.8, p.y - p.dirY * 0.8);
        ctx.lineTo(shX + perpX * (halfW * 0.46), shY + perpY * (halfW * 0.46));
        ctx.lineTo(p.x - p.dirX * (len * 0.55), p.y - p.dirY * (len * 0.55));
        ctx.lineTo(shX - perpX * (halfW * 0.46), shY - perpY * (halfW * 0.46));
        ctx.closePath();
        ctx.fill();
      }
    }

    // 3. Rozblyski trafien na skale i celach z pre-baked sprite'a 64x64
    if (st.impacts.length > 0 && _impactFlashCanvas) {
      for (let i = 0; i < st.impacts.length; i++) {
        const imp = st.impacts[i];
        const a = clamp(imp.life / imp.maxLife, 0, 1);
        const sz = (30 + (1 - a) * 14) * (imp.scale || 1);
        ctx.globalAlpha = a;
        ctx.drawImage(_impactFlashCanvas, imp.x - sz * 0.5, imp.y - sz * 0.5, sz, sz);
      }
    }
  } finally {
    ctx.restore();
  }
}

export const drawArena1AirshipCombatForeground = drawArena1AirshipCombatWorld;
