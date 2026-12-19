// =========================================================================
// ARENAS/ARENA1/VTOLAIRSTRIKE.JS - BOMBARDOWANIE RAKIETOWE VTOL 2.5D (#2 NALOT)
// Dwufazowy lot (odczepienie -> zaplon dopalacza), kaskadowy rytm salwy (9 rakiet),
// dlugie dwuwarstwowe smugi dymu (FIFO <= 160), ZERO wybuchow w pustym powietrzu
// i pelna ochrona nizszych polek przed rozbijaniem o gorne skaly.
// ZERO clip/pattern/gradient/shadowBlur/filter/gCO na #game, saveDelta === 0, czysty DAG.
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
import {
  isPolygonEdgeWalkable,
  getSegmentPolygonIntersection
} from '../../obstacles/polygonCollision.js';
import { triggerScreenShake } from '../../camera.js';
import { playSound } from '../../audio/index.js';
import { spawnConcreteDebris, spawnShrapnelStreak } from '../../particles.js';
import { deathmatchState, DEATHMATCH_MODES } from '../../deathmatch/state.js';

export const VTOL_AIRSTRIKE_CONFIG = {
  rocketCount: 9,
  leadTimeSec: 0.24,
  // Nieregularny, kaskadowy rytm salwy (rozpietosc 1.65 s: para + pauza + nierowna kaskada + domkniecie)
  cascadeDelaysSec: [0.00, 0.11, 0.40, 0.54, 0.78, 0.93, 1.24, 1.38, 1.65],
  flightDurationsSec: [1.26, 1.42, 1.12, 1.36, 1.02, 1.28, 1.16, 1.06, 0.98],
  arcHeightsPx: [38, 56, 22, 48, 18, 44, 30, 24, 18],
  dropPhaseEndT: 0.22,
  stripHalfWidthPx: 230,
  flightDepth: 0.72,
  flightAltOffsetY: 260,
  flightMinY: 340,
  flightMaxY: 2900,
  fgLayerZ: 0.90,
  terminalHitZ: 0.92,
  terminalWindowAbovePx: 130,
  upperRockGuardPx: 120,
  explosionRadius: 125,
  maxSmokePuffs: 160,
  smokeEmitIntervalSec: 0.030,
  smokeMinLifeSec: 0.78,
  smokeMaxLifeSec: 1.15
};

let _detonatorFn = null;

export function registerVtolAirstrikeDetonator(fn) {
  _detonatorFn = (typeof fn === 'function') ? fn : null;
}

function clamp(val, minVal, maxVal) {
  return val < minVal ? minVal : (val > maxVal ? maxVal : val);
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

function isHostileToStrike(entity, owner, ownerTeam) {
  if (!entity || entity.isDead) return false;
  if (entity.spawnProtectionTimer && entity.spawnProtectionTimer > 0) return false;
  const isFFA = !!(
    deathmatchState &&
    (deathmatchState.mode === DEATHMATCH_MODES.FFA || deathmatchState.mode === 'FFA')
  );
  if (owner && entity === owner) return false;
  if (!isFFA && ownerTeam && entity.team && entity.team === ownerTeam) return false;
  return true;
}

/**
 * Znajduje najwyzsza (pierwsza od gory) chodzona krawedz poligonow ARENA_1_MOUNTAINS
 * w punkcie X w przedziale [minY, maxY]. Zwraca null jesli pod X jest przepasc.
 */
function findHighestWalkableEdgeAtX(x, minY = 80, maxY = 3950) {
  const px = clamp(typeof x === 'number' && !isNaN(x) ? x : 2000, 20, (ARENA_1_CONFIG.width || 4000) - 20);
  let bestY = Infinity;

  for (let mIdx = 0; mIdx < ARENA_1_MOUNTAINS.length; mIdx++) {
    const m = ARENA_1_MOUNTAINS[mIdx];
    const poly = m && m.polygon;
    if (!Array.isArray(poly) || poly.length < 3) continue;
    const b = m._polyBounds;
    if (b && (px < b.minX - 6 || px > b.maxX + 6)) continue;

    const n = poly.length;
    for (let k = 0; k < n; k++) {
      if (!isPolygonEdgeWalkable(poly, k)) continue;
      const a = poly[k];
      const c = poly[(k + 1) % n];
      const minX = Math.min(a.x, c.x);
      const maxX = Math.max(a.x, c.x);
      if (px < minX - 2 || px > maxX + 2) continue;

      const dx = c.x - a.x;
      const t = Math.abs(dx) > 0.001 ? clamp((px - a.x) / dx, 0, 1) : 0.5;
      const edgeY = a.y + (c.y - a.y) * t;
      if (edgeY >= minY && edgeY <= maxY && edgeY < bestY) {
        bestY = edgeY;
      }
    }
  }

  return isFinite(bestY) ? bestY : null;
}

/**
 * Rzutuje punkt (rawX, rawY) — nawet zaznaczony w pustym powietrzu — na realna
 * chodzona powierzchnie kolizji ARENA_1 na lub ponizej rawY (surfaceY >= rawY - 24).
 * Jesli pod rawX jest szczelina, skanuje poziomo +-280 px krokiem 20 px.
 */
export function resolveArena1DropZone(rawX, rawY = null) {
  const worldW = ARENA_1_CONFIG.width || 4000;
  const abyssY = ARENA_1_CONFIG.abyssDeathY || 3960;
  const safeX = clamp(typeof rawX === 'number' && !isNaN(rawX) ? rawX : 2000, 60, worldW - 60);
  const hasRef = (typeof rawY === 'number' && !isNaN(rawY) && isFinite(rawY));

  if (!hasRef) {
    const topY = findHighestWalkableEdgeAtX(safeX, 80, abyssY - 10);
    if (topY !== null) {
      return { x: safeX, y: topY, hasGround: true };
    }
    return { x: safeX, y: null, hasGround: false };
  }

  // 1. Szukaj pierwszej realnej polki na lub ponizej kursora (nigdy gornej gory nad kursorem!)
  const directY = findHighestWalkableEdgeAtX(safeX, rawY - 24, abyssY - 10);
  if (directY !== null) {
    return { x: safeX, y: directY, hasGround: true };
  }

  // 2. Pod rawX jest szczelina/przepasc — przeskanuj poziomo +-280 px krokiem 20 px
  for (let d = 20; d <= 280; d += 20) {
    for (let dir = -1; dir <= 1; dir += 2) {
      const probeX = clamp(safeX + dir * d, 60, worldW - 60);
      const probeY = findHighestWalkableEdgeAtX(probeX, rawY - 60, abyssY - 10);
      if (probeY !== null) {
        return { x: probeX, y: probeY, hasGround: true };
      }
    }
  }

  // 3. Calkowita otwarta przepasc bez podloza pod spodem
  return { x: safeX, y: null, hasGround: false };
}

/**
 * Zwraca wysokosc powierzchni dla (x, referenceY) na ARENA_1.
 * Zawsze rzutuje punkt w powietrzu w dol na realna powierzchnie kolizji.
 */
export function resolveArena1AirstrikeSurfaceY(x, referenceY = null) {
  const zone = resolveArena1DropZone(x, referenceY);
  if (zone.hasGround && typeof zone.y === 'number') return zone.y;
  if (typeof referenceY !== 'number' || isNaN(referenceY)) {
    return ARENA_1_CONFIG.abyssDeathY || 3960;
  }
  return null;
}

function resolveRocketImpactOnShelf(zoneX, offsetX, zoneY, hasGround) {
  const minX = 60;
  const maxX = (ARENA_1_CONFIG.width || 4000) - 60;
  const abyssY = ARENA_1_CONFIG.abyssDeathY || 3960;
  const rawX = clamp(zoneX + offsetX, minX, maxX);

  if (!hasGround || typeof zoneY !== 'number') {
    // Otwarta przepasc — rakieta leci dalej w dol bez wymuszonej detonacji w powietrzu
    return {
      impactX: rawX,
      impactY: abyssY + 220,
      targetGroundY: null,
      hasGround: false
    };
  }

  const minSurfY = zoneY - 120;
  const maxSurfY = Math.min(abyssY - 10, zoneY + 260);
  const directY = findHighestWalkableEdgeAtX(rawX, minSurfY, maxSurfY);
  if (directY !== null) {
    return { impactX: rawX, impactY: directY, targetGroundY: directY, hasGround: true };
  }

  // Skraj urwiska / dziura — cofnij impactX do wewnatrz na realny skraj polki (margines 14 px na litej skale)
  const steps = 8;
  for (let s = 1; s <= steps; s++) {
    const frac = 1 - s / steps;
    const probeX = clamp(zoneX + offsetX * frac, minX, maxX);
    const probeY = findHighestWalkableEdgeAtX(probeX, minSurfY, maxSurfY);
    if (probeY !== null) {
      const inward = Math.sign(zoneX - probeX) * 14;
      const safeEdgeX = clamp(probeX + inward, minX, maxX);
      const safeEdgeY = findHighestWalkableEdgeAtX(safeEdgeX, minSurfY, maxSurfY);
      const finalX = safeEdgeY !== null ? safeEdgeX : probeX;
      const finalY = safeEdgeY !== null ? safeEdgeY : probeY;
      return { impactX: finalX, impactY: finalY, targetGroundY: finalY, hasGround: true };
    }
  }

  // Fallback: jesli mimo to brak skaly na tym poziomie, skieruj na znane centrum strefy
  return { impactX: zoneX, impactY: zoneY, targetGroundY: zoneY, hasGround: true };
}

function traceAirstrikeSolidCollision(prevX, prevY, x, y, minCollisionY) {
  const rayMinX = Math.min(prevX, x) - 4;
  const rayMaxX = Math.max(prevX, x) + 4;
  const rayMinY = Math.min(prevY, y) - 4;
  const rayMaxY = Math.max(prevY, y) + 4;
  let closest = null;

  for (let i = 0; i < ARENA_1_MOUNTAINS.length; i++) {
    const m = ARENA_1_MOUNTAINS[i];
    if (!m || !Array.isArray(m.polygon) || m.polygon.length < 3) continue;
    const b = m._polyBounds;
    if (b) {
      if (rayMaxX < b.minX || rayMinX > b.maxX || rayMaxY < b.minY || rayMinY > b.maxY) continue;
      if (b.maxY < minCollisionY) continue; // Gorna gora nad celem — calkowicie ignorowana!
    }
    const hit = getSegmentPolygonIntersection(prevX, prevY, x, y, m.polygon, b || null);
    if (hit && hit.hit && hit.y >= minCollisionY && (!closest || hit.t < closest.t)) {
      closest = { ...hit, kind: 'mountain', source: m.id };
    }
  }

  const covers = getLiveArena1Covers();
  for (let i = 0; i < covers.length; i++) {
    const cov = covers[i];
    if (!cov || cov.solid === false || cov.intact === false || (cov.hp !== undefined && cov.hp <= 0)) continue;
    if ((cov.y + cov.h) < minCollisionY) continue;
    const hit = getSegmentAABBHit(prevX, prevY, x, y, cov.x, cov.y, cov.x + cov.w, cov.y + cov.h);
    if (hit && hit.y >= minCollisionY && (!closest || hit.t < closest.t)) {
      closest = { ...hit, kind: 'cover', coverRef: cov };
    }
  }

  return closest;
}

function pushAirstrikeSmokePuff(strike, x, y, z, radius, alpha, vx, vy, maxLife) {
  if (!Array.isArray(strike.smokePuffs)) strike.smokePuffs = [];
  const puffs = strike.smokePuffs;
  puffs.push({
    x,
    y,
    z,
    r: radius,
    alpha,
    vx,
    vy,
    life: maxLife,
    maxLife
  });
  const limit = VTOL_AIRSTRIKE_CONFIG.maxSmokePuffs;
  while (puffs.length > limit) {
    puffs.shift();
  }
}

function fallbackAirstrikeExplosion(detX, detY, radius, owner, combatants, opts) {
  const list = Array.isArray(combatants) ? combatants : [];
  const ownerTeam = owner?.team || null;
  const rocketVx = opts?.rocketVx || 0;

  for (let i = 0; i < list.length; i++) {
    const ch = list[i];
    if (!isHostileToStrike(ch, owner, ownerTeam)) continue;
    const cx = (ch.x || 0) + (ch.w || 28) * 0.5;
    const cy = (ch.y || 0) + (ch.h || 68) * 0.5;
    const dist = Math.hypot(cx - detX, cy - detY);
    if (dist > radius) continue;

    const factor = Math.max(0, 1 - dist / radius);
    const dmg = Math.max(12, Math.round(135 * factor));
    const normX = dist > 0.001 ? (cx - detX) / dist : (ch.facing || 1);
    const normY = dist > 0.001 ? (cy - detY) / dist : -0.8;
    const impulse = (0.30 + 0.70 * factor) * 24.0;

    ch.vx = (ch.vx || 0) + normX * impulse + rocketVx * 0.12 * factor;
    ch.airVx = ch.vx;
    ch.vy = Math.min((ch.vy || 0) + normY * impulse - 4.5, -Math.max(4.5, factor * 10.0));
    ch.onGround = false;
    ch.knockbackTimer = Math.max(ch.knockbackTimer || 0, 28);
    ch.hp = Math.max(0, (ch.hp ?? 100) - dmg);
    ch.lastAttacker = owner;
    ch.lastAttackerTimer = 240;

    if (ch.hp <= 0 && !ch.isDead) {
      ch.hp = 0;
      ch.isDead = true;
      ch.killer = owner || { name: 'NALOT VTOL', isSelf: false };
      ch.killedByKillstreak = true;
      ch.killerWeaponId = 'MORTAR';
      ch.respawnTimer = 180;
      if (typeof ch.die === 'function') ch.die();
    }
  }

  const covers = getLiveArena1Covers();
  for (let i = 0; i < covers.length; i++) {
    const cov = covers[i];
    if (!cov || cov.solid === false || cov.intact === false || (cov.hp !== undefined && cov.hp <= 0)) continue;
    const cx = cov.x + cov.w * 0.5;
    const cy = cov.y + cov.h * 0.5;
    if (Math.hypot(cx - detX, cy - detY) <= radius + cov.w * 0.5) {
      cov.hp = Math.max(0, (cov.hp ?? 100) - 90);
      if (cov.hp <= 0) {
        cov.intact = false;
        cov.solid = false;
        cov.isPlatform = false;
        cov.blocksBullets = false;
      }
    }
  }
}

function triggerAttenuatedExplosionShake(detX, detY) {
  let listenerX = detX;
  let listenerY = detY;
  if (typeof window !== 'undefined' && window.camera) {
    const cam = window.camera;
    const vw = cam.viewWidth || 1600;
    const vh = cam.viewHeight || 900;
    listenerX = (cam.x || 0) + vw * 0.5;
    listenerY = (cam.y || 0) + vh * 0.5;
  }
  const dist = Math.hypot(detX - listenerX, detY - listenerY);
  const atten = clamp(1 - dist / 1800, 0.25, 1.0);
  try {
    triggerScreenShake(9.5 * atten);
  } catch (_) {}
}

function detonateAirstrikeRocket(combatState, rocket, detX, detY, combatants) {
  if (rocket.detonated || rocket.expired) return;
  rocket.detonated = true;
  rocket.detonationX = detX;
  rocket.detonationY = detY;
  rocket.finished = true;
  rocket.progress = 1;

  const strike = combatState.strike;
  if (Array.isArray(strike.detonations)) {
    strike.detonations.push({ x: detX, y: detY, impactY: rocket.impactY, z: rocket.z });
  }

  const speedPxFrame = 18;
  const opts = {
    rocketVx: (rocket.dirX || 0) * speedPxFrame,
    rocketVy: (rocket.dirY || 1) * speedPxFrame
  };
  const radius = VTOL_AIRSTRIKE_CONFIG.explosionRadius;
  if (_detonatorFn) {
    _detonatorFn(detX, detY, radius, strike.owner, combatants, opts);
  } else {
    fallbackAirstrikeExplosion(detX, detY, radius, strike.owner, combatants, opts);
  }

  triggerAttenuatedExplosionShake(detX, detY);
  try {
    spawnShrapnelStreak(detX, detY, opts.rocketVx * 0.14, -2.8, 6);
    spawnConcreteDebris(detX, detY, 4, -opts.rocketVx * 0.08, -2.0);
  } catch (_) {}

  combatState.impacts.push({
    x: detX,
    y: detY,
    life: 0.26,
    maxLife: 0.26,
    scale: 1.55,
    isHit: true
  });
  if (combatState.impacts.length > 32) combatState.impacts.shift();
}

export function resetVtolAirstrikeState(combatState) {
  const st = combatState?.strike;
  if (!st) return;
  st.active = false;
  st.owner = null;
  st.ownerTeam = null;
  st.targetX = 2000;
  st.targetY = 1600;
  st.hasGround = true;
  st.fromFlare = false;
  st.flightY = 1340;
  st.flightDepth = VTOL_AIRSTRIKE_CONFIG.flightDepth;
  st.runDir = 1;
  st.age = 0;
  st.totalDuration = 0;
  st.rockets.length = 0;
  if (Array.isArray(st.detonations)) st.detonations.length = 0;
  else st.detonations = [];
  if (Array.isArray(st.smokePuffs)) st.smokePuffs.length = 0;
  else st.smokePuffs = [];
}

export function hasVtolAirstrikeWorldEffects(combatState) {
  const st = combatState?.strike;
  if (!st) return false;
  if (st.active) return true;
  if (Array.isArray(st.rockets) && st.rockets.length > 0) return true;
  return Array.isArray(st.smokePuffs) && st.smokePuffs.length > 0;
}

export function triggerVtolAirstrike(combatState, targetX = 2000, destYs = [], offsets = [], owner = null, options = {}) {
  const cfg = VTOL_AIRSTRIKE_CONFIG;
  const st = combatState;
  const rawX = (typeof targetX === 'number' && !isNaN(targetX)) ? clamp(targetX, 60, 3940) : 2000;
  const hasExplicitY = (typeof options.targetY === 'number' && !isNaN(options.targetY) && isFinite(options.targetY));

  let zone = resolveArena1DropZone(rawX, hasExplicitY ? options.targetY : null);
  if (!zone.hasGround && !hasExplicitY && Array.isArray(destYs) && destYs.length > 0) {
    const valid = destYs.filter(v => typeof v === 'number' && !isNaN(v));
    if (valid.length > 0) {
      zone = { x: rawX, y: Math.min(...valid), hasGround: true };
    }
  }

  const safeTargetX = zone.x;
  const resolvedTargetY = zone.hasGround ? zone.y : (hasExplicitY ? options.targetY : 1800);
  const count = cfg.rocketCount;
  const runDir = (arena1AirshipState.x || 2000) <= safeTargetX ? 1 : -1;
  const flightY = clamp(resolvedTargetY - cfg.flightAltOffsetY, cfg.flightMinY, cfg.flightMaxY);
  const flightDepth = cfg.flightDepth;

  const rockets = [];
  let maxFinishTime = 0;

  for (let i = 0; i < count; i++) {
    const normSlot = count > 1 ? ((i / (count - 1)) * 2 - 1) : 0;
    const baseOff = normSlot * cfg.stripHalfWidthPx + Math.sin(i * 2.31) * 18;
    const off = (Array.isArray(offsets) && typeof offsets[i] === 'number') ? offsets[i] : Math.round(baseOff);
    const resolved = resolveRocketImpactOnShelf(safeTargetX, off, zone.y, zone.hasGround);

    const cascadeOffset = cfg.cascadeDelaysSec[i] ?? (i * 0.20);
    const delay = cfg.leadTimeSec + cascadeOffset;
    const flightDuration = cfg.flightDurationsSec[i] ?? 1.15;
    const arcHeight = cfg.arcHeightsPx[i] ?? 32;
    const dropPx = 18 + (i % 4) * 4.5;
    const wobbleAmp = 4 + (i % 3) * 2.4;
    const wobbleFreq = 9.5 + (i % 4) * 2.1;
    maxFinishTime = Math.max(maxFinishTime, delay + flightDuration);

    rockets.push({
      index: i,
      delay,
      flightDuration,
      arcHeight,
      dropPx,
      wobbleAmp,
      wobbleFreq,
      wobblePhase: i * 1.37,
      pylonSide: (i % 2 === 0) ? -1 : 1,
      launched: false,
      ignited: false,
      detonated: false,
      expired: false,
      finished: false,
      podIdx: i % 2,
      startX: safeTargetX,
      startY: flightY,
      startZ: flightDepth,
      destX: resolved.impactX,
      destY: resolved.impactY,
      impactX: resolved.impactX,
      impactY: resolved.impactY,
      // Celujemy 18 px w glab litej powierzchni, aby odcinek (prev->cur) gwarantowanie przecial poligon
      aimPenetrateY: resolved.hasGround ? (resolved.impactY + 18) : resolved.impactY,
      targetGroundY: resolved.targetGroundY,
      hasGround: resolved.hasGround,
      x: safeTargetX,
      y: flightY,
      prevX: safeTargetX,
      prevY: flightY,
      vx: 0,
      vy: 420,
      z: flightDepth,
      scale: 0.42,
      t: 0,
      progress: 0,
      dirX: 0,
      dirY: 1,
      smokeAccum: 0
    });
  }

  st.strike.active = true;
  st.strike.owner = owner;
  st.strike.ownerTeam = owner?.team || null;
  st.strike.targetX = safeTargetX;
  st.strike.targetY = resolvedTargetY;
  st.strike.hasGround = zone.hasGround;
  st.strike.fromFlare = !!options.fromFlare;
  st.strike.flightY = flightY;
  st.strike.flightDepth = flightDepth;
  st.strike.runDir = runDir;
  st.strike.age = 0;
  st.strike.rockets = rockets;
  st.strike.detonations = [];
  if (!Array.isArray(st.strike.smokePuffs)) st.strike.smokePuffs = [];
  st.strike.totalDuration = maxFinishTime + 0.35;

  if (!st.gunship.active) {
    st.mode = 'STRIKE_RUN';
    setAirshipCombatDirective({
      mode: 'STRIKE_RUN',
      x: clamp(safeTargetX - runDir * 260, 460, 3540),
      y: flightY,
      depth: flightDepth,
      followRate: 4.5,
      hoverAmp: 3.5
    });
  }

  return {
    leadTime: cfg.leadTimeSec,
    stagger: 0.20,
    ascent: 1.20,
    rocketCount: count,
    targetX: safeTargetX,
    targetY: resolvedTargetY,
    hasGround: zone.hasGround,
    flightY
  };
}

export function updateVtolAirstrike(combatState, safeDt, combatants) {
  const st = combatState;
  const strike = st.strike;
  const cfg = VTOL_AIRSTRIKE_CONFIG;

  // 1. Wygaszanie niezaleznej puli klebow dymu (FIFO <= 160, dogasa plynnie nawet po odlocie VTOL-a)
  if (Array.isArray(strike.smokePuffs) && strike.smokePuffs.length > 0) {
    for (let s = strike.smokePuffs.length - 1; s >= 0; s--) {
      const p = strike.smokePuffs[s];
      p.life -= safeDt;
      if (p.life <= 0) {
        strike.smokePuffs.splice(s, 1);
        continue;
      }
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.r += safeDt * 7.5;
    }
  }

  if (!strike.active) return;

  strike.age += safeDt;

  // 2. Plynny przelot bojowy VTOL-a w glebi z ~ 0.72 przez caly czas schodzenia salwy z pylonow
  if (!st.gunship.active) {
    const lastDelay = cfg.leadTimeSec + (cfg.cascadeDelaysSec[cfg.cascadeDelaysSec.length - 1] || 1.65);
    const passSpan = Math.max(1.2, lastDelay + 0.35);
    const passT = clamp(strike.age / passSpan, 0, 1);
    const passX = clamp(strike.targetX + strike.runDir * (-260 + passT * 560), 460, 3540);
    setAirshipCombatDirective({
      mode: 'STRIKE_RUN',
      x: passX,
      y: strike.flightY,
      depth: strike.flightDepth,
      followRate: 4.5,
      hoverAmp: 3.5
    });
  }

  const cam = (typeof window !== 'undefined' && window.camera) ? window.camera : null;
  const pods = ARENA_1_AIRSHIP_ANCHORS.rocketPods;
  const list = Array.isArray(combatants) ? combatants : [];
  const arenaBottomLimit = (ARENA_1_CONFIG.height || 4000) + 120;
  let anyRocketAlive = false;

  for (let i = 0; i < strike.rockets.length; i++) {
    const r = strike.rockets[i];
    if (r.detonated || r.expired) continue;

    if (!r.launched) {
      anyRocketAlive = true;
      if (strike.age >= r.delay) {
        r.launched = true;
        const podAnchor = pods[r.podIdx % pods.length];
        const muzzle = getAirshipAnchorWorldPos(podAnchor, cam);
        r.startX = muzzle ? muzzle.x : (arena1AirshipState.x || strike.targetX) + r.pylonSide * 38;
        r.startY = muzzle ? muzzle.y : strike.flightY + 14;
        r.startZ = clamp(arena1AirshipState.depth || strike.flightDepth, 0.56, 0.84);
        r.x = r.startX;
        r.y = r.startY;
        r.prevX = r.startX;
        r.prevY = r.startY;
        r.z = r.startZ;
        const dx0 = r.impactX - r.startX;
        const dy0 = r.aimPenetrateY - r.startY;
        const l0 = Math.max(1, Math.hypot(dx0, dy0));
        r.dirX = dx0 / l0;
        r.dirY = dy0 / l0;

        st.podFlashes.push({ podIdx: r.podIdx, life: 0.16, maxLife: 0.16 });
        pushAirstrikeSmokePuff(strike, r.startX, r.startY, r.startZ, 4.5, 0.52, r.pylonSide * 18, 12, 0.85);
        try {
          playSound('weapon_rpg7', { volume: 0.28, pitch: 1.02 + (i % 4) * 0.04 });
        } catch (_) {}
      } else {
        continue;
      }
    }

    anyRocketAlive = true;
    r.prevX = r.x;
    r.prevY = r.y;

    const prevT = r.t;
    r.t += safeDt / Math.max(0.20, r.flightDuration);
    const dropEnd = cfg.dropPhaseEndT;

    if (r.t <= 1.0) {
      // Dwufazowy lot: Faza 1 (odczepienie 0..0.22) -> Faza 2 (zaplon dopalacza 0.22..1.00)
      let u = 0;
      let extraY = 0;
      let wobble = 0;
      if (r.t <= dropEnd) {
        const dtFrac = clamp(r.t / dropEnd, 0, 1);
        u = dtFrac * 0.085;
        extraY = r.dropPx * Math.sin(dtFrac * Math.PI * 0.5);
      } else {
        if (!r.ignited) {
          r.ignited = true;
          pushAirstrikeSmokePuff(strike, r.x, r.y, r.z, 6.5, 0.70, -r.dirX * 32, -r.dirY * 22, 0.95);
        }
        const bt = clamp((r.t - dropEnd) / (1 - dropEnd), 0, 1);
        u = 0.085 + 0.915 * Math.pow(bt, 1.45);
        const dropFade = (1 - bt) * (1 - bt);
        const arcY = -r.arcHeight * 4 * bt * (1 - bt);
        extraY = r.dropPx * dropFade + arcY;
        wobble = Math.sin(bt * r.wobbleFreq + r.wobblePhase) * r.wobbleAmp * (1 - bt);
      }

      const spanX = r.impactX - r.startX;
      const spanY = r.aimPenetrateY - r.startY;
      const spanLen = Math.max(1, Math.hypot(spanX, spanY));
      const perpX = -spanY / spanLen;
      const perpY = spanX / spanLen;

      r.x = r.startX + spanX * u + perpX * wobble;
      r.y = r.startY + spanY * u + extraY + perpY * wobble;
      r.z = r.startZ + (1.0 - r.startZ) * clamp(u, 0, 1);
      r.progress = clamp(r.t, 0, 1);

      const stepDx = r.x - r.prevX;
      const stepDy = r.y - r.prevY;
      r.vx = stepDx / safeDt;
      r.vy = stepDy / safeDt;
    } else {
      // Po t > 1.0 (np. nad przepascia albo tuz przed kolizja) — lot balistyczny, ZERO wybuchu z timera w powietrzu!
      if (prevT <= 1.0 && Math.hypot(r.vx, r.vy) < 200) {
        r.vx = r.dirX * 850;
        r.vy = Math.max(450, r.dirY * 850);
      }
      r.vy += 680 * safeDt;
      r.x += r.vx * safeDt;
      r.y += r.vy * safeDt;
      r.z = 1.0;
      r.progress = 1.0;
    }

    const zNorm = clamp((r.z - r.startZ) / Math.max(0.05, 1.0 - r.startZ), 0, 1);
    r.scale = 0.42 + (1.05 - 0.42) * zNorm;

    const stepDx = r.x - r.prevX;
    const stepDy = r.y - r.prevY;
    const stepLen = Math.hypot(stepDx, stepDy);
    if (stepLen > 0.001) {
      r.dirX = stepDx / stepLen;
      r.dirY = stepDy / stepLen;
    }

    // Emitowanie dlugiej, dwuwarstwowej smugi dymu w fazie dopalacza
    r.smokeAccum += safeDt;
    const emitStep = r.ignited ? cfg.smokeEmitIntervalSec : (cfg.smokeEmitIntervalSec * 2.2);
    if (r.smokeAccum >= emitStep) {
      r.smokeAccum -= emitStep;
      const tailX = r.x - r.dirX * (15 * r.scale);
      const tailY = r.y - r.dirY * (15 * r.scale);
      const puffLife = cfg.smokeMinLifeSec + ((i % 4) / 3) * (cfg.smokeMaxLifeSec - cfg.smokeMinLifeSec);
      pushAirstrikeSmokePuff(
        strike,
        tailX,
        tailY,
        r.z,
        (r.ignited ? 3.0 : 2.0) + 3.4 * zNorm,
        r.ignited ? 0.64 : 0.36,
        -r.dirX * 22 + r.pylonSide * 6,
        -10 - r.dirY * 14,
        puffLife
      );
    }

    // Wylot poza dno areny (np. otwarta przepasc) -> znika bez detonacji w powietrzu!
    if (r.y > arenaBottomLimit || r.x < -220 || r.x > 4220) {
      r.expired = true;
      r.finished = true;
      continue;
    }

    // Twardy warunek kolizji: z >= 0.90 i rzeczywiste przeciecie odcinka (prev->cur) z lita geometria lub wrogiem
    if (r.z >= cfg.fgLayerZ) {
      const minCollisionY = (typeof r.targetGroundY === 'number')
        ? (r.targetGroundY - cfg.upperRockGuardPx)
        : -Infinity;

      let bestHit = traceAirstrikeSolidCollision(r.prevX, r.prevY, r.x, r.y, minCollisionY);
      let bestT = bestHit ? bestHit.t : Infinity;

      // Bezposrednie trafienie w cialo zywego wroga w koncowej strefie dolotu
      if (r.z >= cfg.terminalHitZ && r.y >= ((r.targetGroundY ?? r.impactY) - cfg.terminalWindowAbovePx)) {
        for (let cIdx = 0; cIdx < list.length; cIdx++) {
          const c = list[cIdx];
          if (!isHostileToStrike(c, strike.owner, strike.ownerTeam)) continue;
          const cBottom = (c.y || 0) + (c.h || 68);
          if (typeof r.targetGroundY === 'number' && cBottom < r.targetGroundY - cfg.terminalWindowAbovePx) continue;
          const hit = getSegmentAABBHit(
            r.prevX, r.prevY, r.x, r.y,
            (c.x || 0) - 6, (c.y || 0) - 6,
            (c.x || 0) + (c.w || 28) + 6, cBottom + 6
          );
          if (hit && hit.t < bestT) {
            bestT = hit.t;
            bestHit = hit;
          }
        }
      }

      if (bestHit) {
        detonateAirstrikeRocket(st, r, bestHit.x, bestHit.y, list);
      }
    }
  }

  // Zakoncz faze aktywnego przelotu gdy wszystkie rakiety zdetonowaly lub wylecialy poza mape
  if (!anyRocketAlive || strike.age >= strike.totalDuration + 1.4) {
    strike.active = false;
    strike.rockets.length = 0;
    if (!st.gunship.active) {
      st.mode = 'IDLE';
      clearAirshipCombatDirective();
    }
  }
}

function drawAirstrikeRocketBody(ctx, x, y, dirX, dirY, scale, ignited, alpha = 1) {
  const angle = Math.atan2(dirY, dirX);
  const len = 19 * scale;
  const halfH = Math.max(1.8, 3.5 * scale);
  const flameLen = ignited ? (len * 1.55) : (len * 0.72);
  const coreLen = ignited ? (len * 1.02) : (len * 0.54);

  ctx.save();
  try {
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Dwuwarstwowy plomien silnika (wyraznie dluzszy i jasniejszy po zaplonie dopalacza t > 0.22)
    ctx.globalAlpha = (ignited ? 0.94 : 0.58) * alpha;
    ctx.fillStyle = ignited ? '#ff6b00' : '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(-len * 0.45, -halfH * (ignited ? 1.05 : 0.70));
    ctx.lineTo(-flameLen, 0);
    ctx.lineTo(-len * 0.45, halfH * (ignited ? 1.05 : 0.70));
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = (ignited ? 1.0 : 0.72) * alpha;
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.moveTo(-len * 0.42, -halfH * (ignited ? 0.52 : 0.34));
    ctx.lineTo(-coreLen, 0);
    ctx.lineTo(-len * 0.42, halfH * (ignited ? 0.52 : 0.34));
    ctx.closePath();
    ctx.fill();

    // Grafitowy kadlub z ciemnym konturem
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#0f121a';
    ctx.lineWidth = Math.max(1.0, 1.3 * scale);
    ctx.beginPath();
    ctx.moveTo(-len * 0.48, -halfH);
    ctx.lineTo(len * 0.28, -halfH);
    ctx.lineTo(len * 0.64, 0);
    ctx.lineTo(len * 0.28, halfH);
    ctx.lineTo(-len * 0.48, halfH);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Czerwony czubek glowicy
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(len * 0.22, -halfH * 0.85);
    ctx.lineTo(len * 0.62, 0);
    ctx.lineTo(len * 0.22, halfH * 0.85);
    ctx.closePath();
    ctx.fill();
  } finally {
    ctx.restore();
  }
}

export function drawVtolAirstrikeBackdrop(ctx, combatState, camera, rocketGlowCanvas) {
  const st = combatState;
  const metrics = arena1AirshipState.lastDrawMetrics;
  const shipVisible = !!(arena1AirshipState.visible && metrics);
  const rockets = st.strike.rockets || [];
  const puffs = st.strike.smokePuffs || [];
  const fgLayerZ = VTOL_AIRSTRIKE_CONFIG.fgLayerZ;

  let hasBackRockets = false;
  for (let i = 0; i < rockets.length; i++) {
    const r = rockets[i];
    if (r.launched && !r.detonated && !r.expired && r.z < fgLayerZ) {
      hasBackRockets = true;
      break;
    }
  }
  let hasBackSmoke = false;
  for (let i = 0; i < puffs.length; i++) {
    if (puffs[i].z < fgLayerZ) {
      hasBackSmoke = true;
      break;
    }
  }
  const hasPods = shipVisible && rocketGlowCanvas && st.podFlashes.length > 0;
  if (!hasPods && !hasBackRockets && !hasBackSmoke) return;

  const zoom = (camera && camera.zoom) ? camera.zoom : (metrics ? (metrics.zoom || 1) : 1);
  const camX = (camera && typeof camera.x === 'number') ? camera.x : (metrics ? (metrics.camX || 0) : 0);
  const camY = (camera && typeof camera.y === 'number') ? camera.y : (metrics ? (metrics.camY || 0) : 0);

  ctx.save();
  try {
    if (hasPods) {
      const flashSize = Math.max(14, metrics.drawW * 0.14);
      for (let i = 0; i < st.podFlashes.length; i++) {
        const pf = st.podFlashes[i];
        const pod = ARENA_1_AIRSHIP_ANCHORS.rocketPods[pf.podIdx % ARENA_1_AIRSHIP_ANCHORS.rocketPods.length];
        const sp = getAirshipAnchorScreenPos(pod, metrics);
        if (!sp) continue;
        ctx.globalAlpha = clamp(pf.life / pf.maxLife, 0, 1);
        ctx.drawImage(rocketGlowCanvas, sp.x - flashSize * 0.5, sp.y - flashSize * 0.5, flashSize, flashSize);
      }
    }

    if (hasBackSmoke) {
      for (let i = 0; i < puffs.length; i++) {
        const smk = puffs[i];
        if (smk.z >= fgLayerZ) continue;
        const frac = clamp(smk.life / Math.max(0.05, smk.maxLife), 0, 1);
        const sx = (smk.x - camX) * zoom;
        const sy = (smk.y - camY) * zoom;
        const rad = Math.max(1.2, smk.r * zoom * 0.85);
        ctx.globalAlpha = clamp(smk.alpha * frac * 0.34, 0, 1);
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(sx, sy + rad * 0.18, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = clamp(smk.alpha * frac * 0.30, 0, 1);
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(sx, sy - rad * 0.12, rad * 0.82, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (hasBackRockets) {
      for (let i = 0; i < rockets.length; i++) {
        const r = rockets[i];
        if (!r.launched || r.detonated || r.expired || r.z >= fgLayerZ) continue;
        const rx = (r.x - camX) * zoom;
        const ry = (r.y - camY) * zoom;
        if (rocketGlowCanvas && r.ignited) {
          ctx.globalAlpha = 0.68;
          const glSz = 24 * r.scale * zoom;
          ctx.drawImage(rocketGlowCanvas, rx - glSz * 0.5, ry - glSz * 0.5, glSz, glSz);
        }
        drawAirstrikeRocketBody(ctx, rx, ry, r.dirX, r.dirY, r.scale * zoom, r.ignited, 0.90);
      }
    }
  } finally {
    ctx.restore();
  }
}

export function drawVtolAirstrikeWorld(ctx, combatState, animTime = 0) {
  const st = combatState;
  const strike = st.strike;
  const rockets = strike.rockets || [];
  const puffs = strike.smokePuffs || [];
  if (!strike.active && rockets.length === 0 && puffs.length === 0) return;

  const fgLayerZ = VTOL_AIRSTRIKE_CONFIG.fgLayerZ;
  const halfW = VTOL_AIRSTRIKE_CONFIG.stripHalfWidthPx;
  const pulse = 0.5 + 0.5 * Math.sin(animTime * 11 + strike.age * 10);

  ctx.save();
  try {
    // 1. Znacznik strefy i flara wylacznie gdy strefa jest zakotwiczona na realnym podlozu (NIGDY w pustym powietrzu!)
    if (strike.active && strike.hasGround) {
      const tx = strike.targetX;
      const ty = strike.targetY;
      const leftX = tx - halfW;
      const rightX = tx + halfW;

      ctx.globalAlpha = 0.62;
      ctx.strokeStyle = '#0f121a';
      ctx.lineWidth = 6.0;
      ctx.beginPath();
      ctx.moveTo(leftX, ty);
      ctx.lineTo(rightX, ty);
      ctx.stroke();

      ctx.globalAlpha = 0.78 + pulse * 0.22;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(leftX, ty);
      ctx.lineTo(rightX, ty);
      ctx.moveTo(leftX, ty - 14);
      ctx.lineTo(leftX, ty + 8);
      ctx.moveTo(rightX, ty - 14);
      ctx.lineTo(rightX, ty + 8);
      ctx.stroke();

      if (!strike.fromFlare) {
        for (let p = 0; p < 5; p++) {
          const frac = ((strike.age * 1.4 + p * 0.2) % 1);
          const px = tx + Math.sin(strike.age * 4.5 + p * 1.3) * (6 + frac * 14);
          const py = ty - 6 - frac * 54;
          ctx.globalAlpha = (1 - frac) * 0.42;
          ctx.fillStyle = p % 2 === 0 ? '#ef4444' : '#cbd5e1';
          ctx.beginPath();
          ctx.arc(px, py, 4 + frac * 8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalAlpha = 0.94;
      ctx.font = '700 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0f121a';
      ctx.fillRect(tx - 48, ty - 26, 96, 14);
      ctx.fillStyle = '#fca5a5';
      ctx.fillText('[NALOT VTOL]', tx, ty - 16);
    }

    // 2. Dwuwarstwowe kleby dymu pierwszego planu (z >= 0.90)
    for (let i = 0; i < puffs.length; i++) {
      const smk = puffs[i];
      if (smk.z < fgLayerZ) continue;
      const frac = clamp(smk.life / Math.max(0.05, smk.maxLife), 0, 1);
      ctx.globalAlpha = clamp(smk.alpha * frac * 0.48, 0, 1);
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(smk.x, smk.y + smk.r * 0.20, smk.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = clamp(smk.alpha * frac * 0.42, 0, 1);
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(smk.x, smk.y - smk.r * 0.14, smk.r * 0.80, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Ostre rakiety salwy w warstwie pierwszego planu (z >= 0.90)
    for (let i = 0; i < rockets.length; i++) {
      const r = rockets[i];
      if (!r.launched || r.detonated || r.expired || r.z < fgLayerZ) continue;
      drawAirstrikeRocketBody(ctx, r.x, r.y, r.dirX, r.dirY, r.scale, r.ignited, 1.0);
    }
  } finally {
    ctx.restore();
  }
}
