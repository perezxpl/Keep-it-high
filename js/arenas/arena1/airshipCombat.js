// =========================================================================
// ARENAS/ARENA1/AIRSHIPCOMBAT.JS - BOJOWE TRYBY STATKU VTOL 2.5D (ETAP 4)
// Tryb 1: Nalot z oddali dla #2 NALOT (MORTAR_STRIKE na ARENA_1)
// Tryb 2: Bliskie wsparcie dzialka pokladowego przez 30 s (#3 DZIALKO VTOL)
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
  getAirshipAnchorScreenPos,
  getAirshipAnchorWorldPos
} from './airship.js';
import { getSegmentPolygonIntersection } from '../../obstacles/polygonCollision.js';
import { triggerScreenShake } from '../../camera.js';
import { triggerCombatFeedBanner } from '../../ui/combatFeed.js';
import { playSound } from '../../audio/index.js';
import { deathmatchState, DEATHMATCH_MODES } from '../../deathmatch/state.js';
import { spawnConcreteDebris, spawnShrapnelStreak } from '../../particles.js';

export const VTOL_GUNSHIP_DURATION = 30.0;
export const VTOL_STRIKE_LEAD_TIME = 0.85;
export const VTOL_STRIKE_STAGGER = 0.28;
export const VTOL_STRIKE_ASCENT = 0.68;

// Parametry stabilnego, dowodczego pulapu ogniowego #3 DZIALKO VTOL
export const VTOL_GUNSHIP_FLIGHT_TUNING = {
  minY: 440,
  maxY: 1620,
  altOffsetY: 340,
  deadzoneX: 280,
  deadzoneY: 170,
  holdLosRange: 960,
  regroupPauseSec: 0.75,
  ownerBiasWeight: 0.55
};

let _muzzleFlashCanvas = null;
let _rocketGlowCanvas = null;
let _smokePuffCanvas = null;
let _impactFlashCanvas = null;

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
    _impactFlashCanvas = createRadialSprite64('rgba(255,255,255,1)', 'rgba(45,212,191,0.75)', 'rgba(249,115,22,0.2)');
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
      closest = { ...hit, source: m.id };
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
      closest = { ...hit, source: cov.id || 'cover' };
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
        closest = { ...hit, source: ob.id || 'obstacle' };
      }
    }
  }

  const abyssY = ARENA_1_CONFIG.abyssDeathY || 3960;
  if (y2 >= abyssY) {
    const dy = y2 - y1;
    const t = dy !== 0 ? clamp((abyssY - y1) / dy, 0, 1) : 0;
    if (!closest || t < closest.t) {
      closest = { hit: true, t, x: x1 + (x2 - x1) * t, y: abyssY, source: 'cloud_abyss' };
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
    fireCooldown: 0,
    burstRemaining: 0,
    burstCooldown: 0,
    lockedTarget: null,
    orbitPhase: 0,
    holdX: 2000,
    holdY: 960,
    regroupTimer: 0,
    lastTargetRef: null,
    muzzleFlashTimer: 0,
    recoilOffset: 0,
    killsCount: 0,
    shotsFired: 0
  },
  tracers: [],
  impacts: [],
  podFlashes: []
};

export function resetArena1AirshipCombat() {
  const st = arena1AirshipCombatState;
  st.mode = 'IDLE';
  st.strike.active = false;
  st.strike.owner = null;
  st.strike.targetX = 2000;
  st.strike.targetY = 1600;
  st.strike.age = 0;
  st.strike.totalDuration = 0;
  st.strike.rockets.length = 0;

  st.gunship.active = false;
  st.gunship.owner = null;
  st.gunship.ownerTeam = null;
  st.gunship.ownerName = 'OPERATOR';
  st.gunship.timer = 0;
  st.gunship.duration = VTOL_GUNSHIP_DURATION;
  st.gunship.fireCooldown = 0;
  st.gunship.burstRemaining = 0;
  st.gunship.burstCooldown = 0;
  st.gunship.lockedTarget = null;
  st.gunship.orbitPhase = 0;
  st.gunship.holdX = 2000;
  st.gunship.holdY = 960;
  st.gunship.regroupTimer = 0;
  st.gunship.lastTargetRef = null;
  st.gunship.muzzleFlashTimer = 0;
  st.gunship.recoilOffset = 0;
  st.gunship.killsCount = 0;
  st.gunship.shotsFired = 0;

  st.tracers.length = 0;
  st.impacts.length = 0;
  st.podFlashes.length = 0;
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
    activeTracers: st.tracers.length,
    killsCount: st.gunship.killsCount || 0
  };
}

export function hasArena1AirshipCombatWorldEffects() {
  const st = arena1AirshipCombatState;
  return st.tracers.length > 0 || st.impacts.length > 0 || isArena1VtolGunshipActive();
}

export function triggerArena1AirshipStrike(targetX = 2000, destYs = [], offsets = [], owner = null) {
  prepareArena1AirshipCombatBuffers();
  const st = arena1AirshipCombatState;
  const safeTargetX = (typeof targetX === 'number' && !isNaN(targetX)) ? clamp(targetX, 200, 3800) : 2000;
  let minDestY = 1800;
  if (Array.isArray(destYs) && destYs.length > 0) {
    minDestY = Math.min(...destYs.filter(v => typeof v === 'number' && !isNaN(v)));
    if (!isFinite(minDestY)) minDestY = 1800;
  }

  const rockets = [];
  const count = 5;
  for (let i = 0; i < count; i++) {
    const off = (Array.isArray(offsets) && typeof offsets[i] === 'number') ? offsets[i] : Math.round((i - 2) * 58);
    const delay = VTOL_STRIKE_LEAD_TIME + i * VTOL_STRIKE_STAGGER;
    rockets.push({
      delay,
      ascent: VTOL_STRIKE_ASCENT,
      launched: false,
      finished: false,
      podIdx: i % 2,
      destX: clamp(safeTargetX + off, 80, 3920),
      destY: (Array.isArray(destYs) && typeof destYs[i] === 'number') ? destYs[i] : minDestY,
      progress: 0,
      puffs: []
    });
  }

  st.strike.active = true;
  st.strike.owner = owner;
  st.strike.targetX = safeTargetX;
  st.strike.targetY = minDestY;
  st.strike.age = 0;
  st.strike.rockets = rockets;
  st.strike.totalDuration = VTOL_STRIKE_LEAD_TIME + (count - 1) * VTOL_STRIKE_STAGGER + VTOL_STRIKE_ASCENT + 0.55;

  if (!st.gunship.active) {
    st.mode = 'STRIKE_RUN';
    setAirshipCombatDirective({
      mode: 'STRIKE_RUN',
      x: clamp(safeTargetX, 520, 3480),
      y: clamp(minDestY - 620, 440, 1480),
      depth: 0.42,
      hoverAmp: 4.0
    });
  }

  return {
    leadTime: VTOL_STRIKE_LEAD_TIME,
    stagger: VTOL_STRIKE_STAGGER,
    ascent: VTOL_STRIKE_ASCENT
  };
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
  g.fireCooldown = 0.65;
  g.burstRemaining = 0;
  g.burstCooldown = 0;
  g.lockedTarget = null;
  g.orbitPhase = 0;
  g.regroupTimer = 0;
  g.lastTargetRef = null;
  g.muzzleFlashTimer = 0;
  g.recoilOffset = 0;
  g.killsCount = 0;
  g.shotsFired = 0;

  st.mode = 'GUNSHIP_SUPPORT';

  const anchorX = owner && typeof owner.x === 'number' ? owner.x : arena1AirshipState.x;
  const anchorY = owner && typeof owner.y === 'number' ? owner.y : 1200;
  g.holdX = clamp(anchorX, 480, 3520);
  g.holdY = clamp(anchorY - VTOL_GUNSHIP_FLIGHT_TUNING.altOffsetY, VTOL_GUNSHIP_FLIGHT_TUNING.minY, VTOL_GUNSHIP_FLIGHT_TUNING.maxY);
  setAirshipCombatDirective({
    mode: 'GUNSHIP_SUPPORT',
    x: g.holdX,
    y: g.holdY,
    depth: 0.88,
    hoverAmp: 4.8
  });

  if (owner && !owner.isBot && !owner.isRemote) {
    triggerCombatFeedBanner('KILL', '[VTOL] WSPARCIE DZIALKA POKLADOWEGO AKTYWNE (30S)');
    try {
      playSound('ui_click');
    } catch (_) {}
  }

  const isHost = (typeof window !== 'undefined' && typeof window.isMatchHost === 'function') ? window.isMatchHost() : true;
  if (!options.fromNetwork && owner && !owner.isRemote && (!owner.isBot || isHost)) {
    if (typeof window !== 'undefined' && typeof window.sendKillstreakEvent === 'function') {
      window.sendKillstreakEvent({
        subType: 'VTOL_GUNSHIP',
        duration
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

function acquireVtolTarget(combatants, owner, ownerTeam, muzzlePos) {
  if (!Array.isArray(combatants) || combatants.length === 0) return { bestLos: null, bestAny: null };
  let bestLos = null;
  let bestLosScore = Infinity;
  let bestAny = null;
  let bestAnyScore = Infinity;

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
    const dOwner = hasOwnerPos ? Math.hypot(tx - ownerX, ty - ownerY) : dMuzzle;
    // Preferuj cele w rejonie aktywnej walki wlasciciela, by VTOL nie uciekal na drugi kraniec mapy
    const score = dMuzzle * (1 - bias) + dOwner * bias;
    if (score < bestAnyScore) {
      bestAnyScore = score;
      bestAny = c;
    }
    if (score < bestLosScore && hasArena1VtolLineOfSight(muzzlePos.x, muzzlePos.y, tx, ty)) {
      bestLosScore = score;
      bestLos = c;
    }
  }

  return { bestLos, bestAny };
}

function applyVtolGunshipDamage(target, owner, hitX, hitY, shotDirX) {
  const baseDmg = 16;
  let hpDmg = baseDmg;
  if (target.hasVest && (target.vestHp || 0) > 0) {
    const absorbed = Math.min(target.vestHp, Math.round(baseDmg * 0.45));
    target.vestHp = Math.max(0, target.vestHp - absorbed);
    if (target.vestHp <= 0) {
      target.hasVest = false;
      if (target.visuals) target.visuals.hasVest = false;
    }
    hpDmg = Math.max(4, baseDmg - Math.round(absorbed * 0.65));
  }

  target.hp = Math.max(0, (target.hp || 0) - hpDmg);
  target.hitFlash = 1.0;
  target.lastAttacker = owner;
  target.lastAttackerTimer = 300;
  if (typeof triggerScreenShake === 'function') {
    triggerScreenShake(1.1);
  }
  try {
    spawnShrapnelStreak(hitX, hitY, shotDirX * 2.5, -2.5, 4);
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
    target.deathImpulse = { vx: shotDirX * 4.2, vy: -3.0 };
    arena1AirshipCombatState.gunship.killsCount++;
    // Naturalna pauza przegrupowania (0.75s zawisu/dryfu) po zabiciu celu
    arena1AirshipCombatState.gunship.regroupTimer = VTOL_GUNSHIP_FLIGHT_TUNING.regroupPauseSec;
    if (typeof target.die === 'function') {
      target.die();
    }
  }
}

function fireVtolGunshipShot(muzzlePos, target) {
  const st = arena1AirshipCombatState;
  const g = st.gunship;
  const tx = (target.x || 0) + (target.w || 28) * 0.5 + (Math.random() - 0.5) * 26;
  const ty = (target.y || 0) + (target.h || 68) * 0.42 + (Math.random() - 0.5) * 22;

  const dx = tx - muzzlePos.x;
  const dy = ty - muzzlePos.y;
  const rawDist = Math.max(1, Math.hypot(dx, dy));
  const dirX = dx / rawDist;
  const dirY = dy / rawDist;
  const maxReachX = muzzlePos.x + dirX * (rawDist + 64);
  const maxReachY = muzzlePos.y + dirY * (rawDist + 64);

  const obsHit = traceArena1VtolObstacleRay(muzzlePos.x, muzzlePos.y, maxReachX, maxReachY);
  const obsDist = obsHit ? Math.hypot(obsHit.x - muzzlePos.x, obsHit.y - muzzlePos.y) : Infinity;

  let endX = maxReachX;
  let endY = maxReachY;
  let isTargetHit = false;

  if (obsDist < rawDist - 8) {
    endX = obsHit.x;
    endY = obsHit.y;
    try {
      spawnConcreteDebris(endX, endY, 3, -dirX * 1.4, -1.8);
    } catch (_) {}
  } else {
    endX = tx;
    endY = ty;
    isTargetHit = true;
    applyVtolGunshipDamage(target, g.owner, endX, endY, dirX);
  }

  g.muzzleFlashTimer = 0.085;
  g.recoilOffset = 1.0;
  g.shotsFired++;

  st.tracers.push({
    x0: muzzlePos.x,
    y0: muzzlePos.y,
    x1: endX,
    y1: endY,
    life: 0.14,
    maxLife: 0.14,
    isHit: isTargetHit
  });
  if (st.tracers.length > 28) st.tracers.shift();

  st.impacts.push({
    x: endX,
    y: endY,
    life: 0.22,
    maxLife: 0.22,
    scale: isTargetHit ? 1.15 : 0.8,
    isHit: isTargetHit
  });
  if (st.impacts.length > 24) st.impacts.shift();

  try {
    playSound('shoot_ak', { volume: 0.36, pitch: 0.72 });
  } catch (_) {}
}

export function updateArena1AirshipCombat(dt = (1 / 60), combatants = [], animTime = 0) {
  const safeDt = Math.min(Math.max(dt || (1 / 60), 0.001), 0.05);
  const st = arena1AirshipCombatState;

  // 1. Aktualizacja trybu #2 NALOT z oddali
  if (st.strike.active) {
    st.strike.age += safeDt;
    for (let i = 0; i < st.strike.rockets.length; i++) {
      const r = st.strike.rockets[i];
      if (st.strike.age >= r.delay && !r.launched) {
        r.launched = true;
        st.podFlashes.push({ podIdx: r.podIdx, life: 0.18, maxLife: 0.18 });
        try {
          playSound('shoot_rpg', { volume: 0.34, pitch: 1.08 });
        } catch (_) {}
      }
      if (r.launched && !r.finished) {
        r.progress = clamp((st.strike.age - r.delay) / Math.max(0.1, r.ascent), 0, 1);
        if (r.progress >= 1) {
          r.finished = true;
        }
      }
    }
    if (st.strike.age >= st.strike.totalDuration) {
      st.strike.active = false;
      st.strike.rockets.length = 0;
      if (!st.gunship.active) {
        st.mode = 'IDLE';
        clearAirshipCombatDirective();
      }
    }
  }

  // 2. Aktualizacja trybu #3 DZIALKO VTOL (30s z bliska, bez kontry)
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
      g.burstRemaining = 0;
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
      const muzzlePos = getAirshipAnchorWorldPos(ARENA_1_AIRSHIP_ANCHORS.cannon, cam);
      const { bestLos, bestAny } = acquireVtolTarget(combatants, g.owner, g.ownerTeam, muzzlePos);

      // Jesli poprzedni namierzony cel wlasnie zginal (nawet z innego zrodla), wprowadz pauze przegrupowania
      if (g.lastTargetRef && g.lastTargetRef.isDead && g.regroupTimer <= 0) {
        g.regroupTimer = VTOL_GUNSHIP_FLIGHT_TUNING.regroupPauseSec;
      }
      g.lockedTarget = bestLos;
      if (bestLos) {
        g.lastTargetRef = bestLos;
      }

      if (g.regroupTimer > 0) {
        g.regroupTimer = Math.max(0, g.regroupTimer - safeDt);
      } else {
        const tune = VTOL_GUNSHIP_FLIGHT_TUNING;
        const focusEntity = bestLos || bestAny || g.owner;
        if (focusEntity && typeof focusEntity.x === 'number' && typeof focusEntity.y === 'number') {
          const fx = focusEntity.x + (focusEntity.w || 28) * 0.5;
          const fy = focusEntity.y + (focusEntity.h || 68) * 0.42;
          const idealX = clamp(fx, 480, 3520);
          // Stabilny, dowodczy pulap ogniowy (440..1620), zawsze 260..420 px ponad celem (nigdy w dol przepasci)
          const idealY = clamp(fy - tune.altOffsetY, tune.minY, tune.maxY);

          const distToTarget = Math.hypot(fx - muzzlePos.x, fy - muzzlePos.y);
          const hasCloseLos = !!(bestLos && distToTarget <= tune.holdLosRange);
          const dxFromHold = Math.abs(idealX - g.holdX);
          const dyFromHold = Math.abs(idealY - g.holdY);

          if (hasCloseLos) {
            // Duza martwa strefa (deadzone): gdy cel jest juz w czystym LOS i zasiegu, gunship spokojnie wisi/dryfuje
            if (dxFromHold > tune.deadzoneX) {
              g.holdX = clamp(g.holdX + (idealX - g.holdX) * Math.min(1, safeDt * 1.1), 480, 3520);
            }
            if (dyFromHold > tune.deadzoneY) {
              g.holdY = clamp(g.holdY + (idealY - g.holdY) * Math.min(1, safeDt * 0.85), tune.minY, tune.maxY);
            }
          } else {
            // Spokojna korekta pozycji w kierunku sektora celu (bez nerwowego zrywania sie)
            g.holdX = clamp(g.holdX + (idealX - g.holdX) * Math.min(1, safeDt * 1.4), 480, 3520);
            g.holdY = clamp(g.holdY + (idealY - g.holdY) * Math.min(1, safeDt * 1.1), tune.minY, tune.maxY);
          }
        }
      }

      const slowDriftX = Math.sin(g.orbitPhase * 0.48) * 46;
      const slowDriftY = Math.cos(g.orbitPhase * 0.36) * 18;
      setAirshipCombatDirective({
        mode: 'GUNSHIP_SUPPORT',
        x: clamp(g.holdX + slowDriftX, 460, 3540),
        y: clamp(g.holdY + slowDriftY, VTOL_GUNSHIP_FLIGHT_TUNING.minY, VTOL_GUNSHIP_FLIGHT_TUNING.maxY),
        depth: bestLos ? 0.88 : 0.85,
        hoverAmp: 4.8
      });

      if (g.fireCooldown > 0) {
        g.fireCooldown -= safeDt;
      } else if (g.burstRemaining > 0) {
        if (bestLos) {
          fireVtolGunshipShot(muzzlePos, bestLos);
          g.burstRemaining--;
          g.fireCooldown = g.burstRemaining > 0 ? 0.095 : 0.62;
        } else {
          g.burstRemaining = 0;
          g.fireCooldown = 0.25;
        }
      } else if (bestLos) {
        g.burstRemaining = 5;
        fireVtolGunshipShot(muzzlePos, bestLos);
        g.burstRemaining--;
        g.fireCooldown = 0.095;
      } else {
        g.fireCooldown = 0.2;
      }
    }
  }

  // 3. Wygaszanie blyskow i smugaczy
  for (let i = st.tracers.length - 1; i >= 0; i--) {
    st.tracers[i].life -= safeDt;
    if (st.tracers[i].life <= 0) st.tracers.splice(i, 1);
  }
  for (let i = st.impacts.length - 1; i >= 0; i--) {
    st.impacts[i].life -= safeDt;
    if (st.impacts[i].life <= 0) st.impacts.splice(i, 1);
  }
  for (let i = st.podFlashes.length - 1; i >= 0; i--) {
    st.podFlashes[i].life -= safeDt;
    if (st.podFlashes[i].life <= 0) st.podFlashes.splice(i, 1);
  }
}

export function drawArena1AirshipCombatBackdrop(ctx, camera, animTime = 0) {
  if (!ctx || !arena1AirshipState.visible || !arena1AirshipState.lastDrawMetrics) return;
  const st = arena1AirshipCombatState;
  const hasAny = st.gunship.muzzleFlashTimer > 0 || st.podFlashes.length > 0 || st.strike.active;
  if (!hasAny) return;

  prepareArena1AirshipCombatBuffers();
  const metrics = arena1AirshipState.lastDrawMetrics;
  const zoom = metrics.zoom || 1;
  const camX = metrics.camX || 0;
  const camY = metrics.camY || 0;

  ctx.save();
  try {
    // 1. Blyski wyrzutni rakiet pod skrzydlami podczas odpalania #2 NALOT
    if (_rocketGlowCanvas && st.podFlashes.length > 0) {
      const flashSize = Math.max(14, metrics.drawW * 0.14);
      for (let i = 0; i < st.podFlashes.length; i++) {
        const pf = st.podFlashes[i];
        const pod = ARENA_1_AIRSHIP_ANCHORS.rocketPods[pf.podIdx % ARENA_1_AIRSHIP_ANCHORS.rocketPods.length];
        const sp = getAirshipAnchorScreenPos(pod, metrics);
        if (!sp) continue;
        ctx.globalAlpha = clamp(pf.life / pf.maxLife, 0, 1);
        ctx.drawImage(_rocketGlowCanvas, sp.x - flashSize * 0.5, sp.y - flashSize * 0.5, flashSize, flashSize);
      }
    }

    // 2. Wylatujace w gore rakiety salwy z oddali (#2 NALOT)
    if (st.strike.active) {
      for (let i = 0; i < st.strike.rockets.length; i++) {
        const r = st.strike.rockets[i];
        if (!r.launched || r.finished) continue;
        const pod = ARENA_1_AIRSHIP_ANCHORS.rocketPods[r.podIdx % ARENA_1_AIRSHIP_ANCHORS.rocketPods.length];
        const sp = getAirshipAnchorScreenPos(pod, metrics);
        if (!sp) continue;
        const t = r.progress;
        const targetScreenX = (r.destX - camX) * zoom;
        const arcPeakY = Math.min(sp.y - 260 * zoom, -80);
        const rx = sp.x + (targetScreenX - sp.x) * (t * 0.35);
        const ry = sp.y + (arcPeakY - sp.y) * Math.pow(t, 0.78);
        const sizeScale = (1 - t * 0.42) * clamp(metrics.depth + 0.35, 0.5, 1.15);

        if (_smokePuffCanvas) {
          ctx.globalAlpha = (1 - t) * 0.52;
          const smkSz = 26 * sizeScale;
          ctx.drawImage(_smokePuffCanvas, rx - smkSz * 0.5, ry + 10 * sizeScale, smkSz, smkSz);
        }
        if (_rocketGlowCanvas) {
          ctx.globalAlpha = 0.92 * (1 - t * 0.25);
          const glSz = 24 * sizeScale;
          ctx.drawImage(_rocketGlowCanvas, rx - glSz * 0.5, ry - glSz * 0.5, glSz, glSz);
        }
        ctx.globalAlpha = 1.0;
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(rx - 2 * sizeScale, ry - 8 * sizeScale, 4 * sizeScale, 12 * sizeScale);
      }
    }

    // 3. Blysk lufy dzialka pokladowego na nosie VTOL (#3 DZIALKO VTOL)
    if (st.gunship.muzzleFlashTimer > 0 && _muzzleFlashCanvas) {
      const cp = getAirshipAnchorScreenPos(ARENA_1_AIRSHIP_ANCHORS.cannon, metrics);
      if (cp) {
        const flashRatio = clamp(st.gunship.muzzleFlashTimer / 0.085, 0, 1);
        const mSize = Math.max(18, metrics.drawW * 0.16) * (0.85 + 0.3 * flashRatio);
        ctx.globalAlpha = flashRatio;
        ctx.drawImage(_muzzleFlashCanvas, cp.x - mSize * 0.5, cp.y - mSize * 0.5, mSize, mSize);
      }
    }
  } finally {
    ctx.restore();
  }
}

export function drawArena1AirshipCombatWorld(ctx) {
  if (!ctx) return;
  const st = arena1AirshipCombatState;
  if (!hasArena1AirshipCombatWorldEffects()) return;
  prepareArena1AirshipCombatBuffers();

  ctx.save();
  try {
    // 0. Wyrazny czerwony laser namierzania gunshipa (3 warstwy kontrastu na jasnym niebie, zero shadowBlur/gradientow)
    const g = st.gunship;
    if (g.active && g.lockedTarget && !g.lockedTarget.isDead) {
      const cam = (typeof window !== 'undefined' && window.camera) ? window.camera : null;
      const muzzlePos = getAirshipAnchorWorldPos(ARENA_1_AIRSHIP_ANCHORS.cannon, cam);
      const tx = (g.lockedTarget.x || 0) + (g.lockedTarget.w || 28) * 0.5;
      const ty = (g.lockedTarget.y || 0) + (g.lockedTarget.h || 68) * 0.42;
      const obsHit = traceArena1VtolObstacleRay(muzzlePos.x, muzzlePos.y, tx, ty);
      const lx1 = obsHit ? obsHit.x : tx;
      const ly1 = obsHit ? obsHit.y : ty;

      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.42;
      ctx.strokeStyle = '#180507';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(muzzlePos.x, muzzlePos.y);
      ctx.lineTo(lx1, ly1);
      ctx.stroke();

      ctx.globalAlpha = 0.82;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(muzzlePos.x, muzzlePos.y);
      ctx.lineTo(lx1, ly1);
      ctx.stroke();

      ctx.globalAlpha = 0.94;
      ctx.strokeStyle = '#fecaca';
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(muzzlePos.x, muzzlePos.y);
      ctx.lineTo(lx1, ly1);
      ctx.stroke();

      // Krotki taktyczny krzyz namierzania na celu (proste fillRect, zero gradientow)
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(lx1 - 10, ly1 - 1, 6, 2);
      ctx.fillRect(lx1 + 4, ly1 - 1, 6, 2);
      ctx.fillRect(lx1 - 1, ly1 - 10, 2, 6);
      ctx.fillRect(lx1 - 1, ly1 + 4, 2, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(lx1 - 1.5, ly1 - 1.5, 3, 3);
    }

    // 1. Smugacze dzialka pokladowego VTOL (ciemna obwodka kontrastowa + ognisty rdzen, zero gradientow/shadowBlur)
    if (st.tracers.length > 0) {
      ctx.lineCap = 'round';
      for (let i = 0; i < st.tracers.length; i++) {
        const tr = st.tracers[i];
        const a = clamp(tr.life / tr.maxLife, 0, 1);

        ctx.globalAlpha = a * 0.48;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 6.2;
        ctx.beginPath();
        ctx.moveTo(tr.x0, tr.y0);
        ctx.lineTo(tr.x1, tr.y1);
        ctx.stroke();

        ctx.globalAlpha = a * 0.88;
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 3.8;
        ctx.beginPath();
        ctx.moveTo(tr.x0, tr.y0);
        ctx.lineTo(tr.x1, tr.y1);
        ctx.stroke();

        ctx.globalAlpha = a;
        ctx.strokeStyle = '#fffbeb';
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(tr.x0, tr.y0);
        ctx.lineTo(tr.x1, tr.y1);
        ctx.stroke();
      }
    }

    // 2. Rozblyski trafien z pre-baked sprite'a 64x64
    if (st.impacts.length > 0 && _impactFlashCanvas) {
      for (let i = 0; i < st.impacts.length; i++) {
        const imp = st.impacts[i];
        const a = clamp(imp.life / imp.maxLife, 0, 1);
        const sz = (34 + (1 - a) * 16) * (imp.scale || 1);
        ctx.globalAlpha = a;
        ctx.drawImage(_impactFlashCanvas, imp.x - sz * 0.5, imp.y - sz * 0.5, sz, sz);
      }
    }
  } finally {
    ctx.restore();
  }
}
