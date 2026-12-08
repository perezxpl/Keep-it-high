// =========================================================================
// ARENAS/ARENA1/VTOLAIRSTRIKE.JS - BOMBARDOWANIE RAKIETOWE VTOL 2.5D (#2 NALOT)
// Pelen przelot VTOL-a na dopasowanym pulapie, salwa 7-9 rakiet z glebi z<0.90
// do planu walki z>=0.90 i zakotwiczeniem do targetY (ZERO rozbijania o gorne skaly).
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
import { isPolygonEdgeWalkable } from '../../obstacles/polygonCollision.js';
import { triggerScreenShake } from '../../camera.js';
import { playSound } from '../../audio/index.js';
import { spawnConcreteDebris, spawnShrapnelStreak } from '../../particles.js';
import { deathmatchState, DEATHMATCH_MODES } from '../../deathmatch/state.js';

export const VTOL_AIRSTRIKE_CONFIG = {
  rocketCount: 8,
  leadTimeSec: 0.42,
  staggerSec: 0.09,
  staggerMinSec: 0.075,
  staggerMaxSec: 0.105,
  flightMinSec: 0.45,
  flightMaxSec: 0.68,
  stripHalfWidthPx: 220,
  flightDepth: 0.72,
  flightAltOffsetY: 260,
  flightMinY: 340,
  flightMaxY: 2900,
  fgLayerZ: 0.90,
  terminalHitZ: 0.92,
  terminalWindowAbovePx: 140,
  explosionRadius: 125,
  tailFadeSec: 0.42,
  maxSmokePoints: 14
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
 * Wylicza wysokosc chodzonej powierzchni poligonu ARENA_1 w punkcie X.
 * Gdy referenceY jest podane, wybiera polke najblizsza referenceY (z polkami pod nawisami)
 * i NIGDY nie przeskakuje na gorna skale lezaca powyzej (referenceY - 140).
 */
export function resolveArena1AirstrikeSurfaceY(x, referenceY = null, searchHalfWindow = 360) {
  const hasRef = (typeof referenceY === 'number' && !isNaN(referenceY) && isFinite(referenceY));
  const abyssY = ARENA_1_CONFIG.abyssDeathY || 3960;
  const px = clamp(typeof x === 'number' && !isNaN(x) ? x : 2000, 20, (ARENA_1_CONFIG.width || 4000) - 20);

  let highestEdgeY = Infinity;
  let bestWindowY = null;
  let bestWindowDiff = Infinity;
  let bestBelowY = null;
  let bestBelowDiff = Infinity;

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
      if (edgeY <= 80 || edgeY >= abyssY) continue;

      if (edgeY < highestEdgeY) {
        highestEdgeY = edgeY;
      }
      if (hasRef) {
        const diff = Math.abs(edgeY - referenceY);
        if (edgeY >= referenceY - 140) {
          if (diff <= searchHalfWindow && diff < bestWindowDiff) {
            bestWindowDiff = diff;
            bestWindowY = edgeY;
          }
          if (diff < bestBelowDiff) {
            bestBelowDiff = diff;
            bestBelowY = edgeY;
          }
        }
      }
    }
  }

  if (!hasRef) {
    return isFinite(highestEdgeY) ? highestEdgeY : abyssY;
  }
  if (bestWindowY !== null) return bestWindowY;
  if (bestBelowY !== null) return bestBelowY;
  return null;
}

function resolveImpactOnTargetShelf(safeTargetX, offsetX, resolvedTargetY) {
  const minX = 80;
  const maxX = (ARENA_1_CONFIG.width || 4000) - 80;
  const rawX = clamp(safeTargetX + offsetX, minX, maxX);

  const exactY = resolveArena1AirstrikeSurfaceY(rawX, resolvedTargetY);
  if (exactY !== null) {
    return { impactX: rawX, impactY: exactY };
  }

  // Koniec polki nad przepascia — przesun punkt w strone centrum strefy, zeby rakieta trafila w skraj polki
  for (let step = 1; step <= 3; step++) {
    const frac = 1 - step * 0.25;
    const probeX = clamp(safeTargetX + offsetX * frac, minX, maxX);
    const probeY = resolveArena1AirstrikeSurfaceY(probeX, resolvedTargetY);
    if (probeY !== null) {
      return { impactX: probeX, impactY: probeY };
    }
  }

  // Gdy cala okolica jest nad otwarta przepascia — detonuj na wysokosci targetY
  return { impactX: rawX, impactY: resolvedTargetY };
}

function fallbackAirstrikeExplosion(detX, detY, radius, owner, combatants, opts) {
  const list = Array.isArray(combatants) ? combatants : [];
  const ownerTeam = owner?.team || null;
  const rocketVx = opts?.rocketVx || 0;
  const rocketVy = opts?.rocketVy || 0;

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
  if (rocket.detonated) return;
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
  st.flightY = 1340;
  st.flightDepth = VTOL_AIRSTRIKE_CONFIG.flightDepth;
  st.runDir = 1;
  st.age = 0;
  st.totalDuration = 0;
  st.rockets.length = 0;
  if (Array.isArray(st.detonations)) st.detonations.length = 0;
  else st.detonations = [];
}

export function hasVtolAirstrikeWorldEffects(combatState) {
  const st = combatState?.strike;
  if (!st) return false;
  if (st.active) return true;
  return Array.isArray(st.rockets) && st.rockets.length > 0;
}

export function triggerVtolAirstrike(combatState, targetX = 2000, destYs = [], offsets = [], owner = null, options = {}) {
  const cfg = VTOL_AIRSTRIKE_CONFIG;
  const st = combatState;
  const safeTargetX = (typeof targetX === 'number' && !isNaN(targetX)) ? clamp(targetX, 200, 3800) : 2000;
  const hasExplicitY = (typeof options.targetY === 'number' && !isNaN(options.targetY));

  let resolvedTargetY = null;
  if (hasExplicitY) {
    const snapped = resolveArena1AirstrikeSurfaceY(safeTargetX, options.targetY);
    resolvedTargetY = (snapped !== null) ? snapped : clamp(options.targetY, 160, (ARENA_1_CONFIG.abyssDeathY || 3960) - 40);
  } else if (Array.isArray(destYs) && destYs.length > 0) {
    const valid = destYs.filter(v => typeof v === 'number' && !isNaN(v));
    if (valid.length > 0) resolvedTargetY = Math.min(...valid);
  }
  if (resolvedTargetY === null) {
    resolvedTargetY = resolveArena1AirstrikeSurfaceY(safeTargetX, null);
  }

  const count = cfg.rocketCount;
  const runDir = (arena1AirshipState.x || 2000) <= safeTargetX ? 1 : -1;
  const flightY = clamp(resolvedTargetY - cfg.flightAltOffsetY, cfg.flightMinY, cfg.flightMaxY);
  const flightDepth = cfg.flightDepth;

  const rockets = [];
  let maxFinishTime = 0;

  for (let i = 0; i < count; i++) {
    const normSlot = count > 1 ? ((i / (count - 1)) * 2 - 1) : 0;
    const baseOff = normSlot * cfg.stripHalfWidthPx + Math.sin(i * 2.17) * 18;
    const off = (Array.isArray(offsets) && typeof offsets[i] === 'number') ? offsets[i] : Math.round(baseOff);
    const { impactX, impactY } = resolveImpactOnTargetShelf(safeTargetX, off, resolvedTargetY);

    const staggerStep = cfg.staggerMinSec + ((i % 3) / 2) * (cfg.staggerMaxSec - cfg.staggerMinSec);
    const delay = cfg.leadTimeSec + i * staggerStep;
    const estDist = Math.hypot(impactX - safeTargetX, impactY - flightY);
    const flightDuration = clamp(cfg.flightMinSec + (estDist / 1600) * (cfg.flightMaxSec - cfg.flightMinSec), cfg.flightMinSec, cfg.flightMaxSec);
    const arcHeight = clamp(24 + (estDist / 1200) * 18, 24, 42);
    maxFinishTime = Math.max(maxFinishTime, delay + flightDuration);

    rockets.push({
      index: i,
      delay,
      flightDuration,
      arcHeight,
      launched: false,
      detonated: false,
      finished: false,
      podIdx: i % 2,
      startX: safeTargetX,
      startY: flightY,
      startZ: flightDepth,
      destX: impactX,
      destY: impactY,
      impactX,
      impactY,
      x: safeTargetX,
      y: flightY,
      prevX: safeTargetX,
      prevY: flightY,
      z: flightDepth,
      scale: 0.42,
      t: 0,
      progress: 0,
      dirX: 0,
      dirY: 1,
      fadeTimer: 0,
      smokeTrail: []
    });
  }

  st.strike.active = true;
  st.strike.owner = owner;
  st.strike.ownerTeam = owner?.team || null;
  st.strike.targetX = safeTargetX;
  st.strike.targetY = resolvedTargetY;
  st.strike.flightY = flightY;
  st.strike.flightDepth = flightDepth;
  st.strike.runDir = runDir;
  st.strike.age = 0;
  st.strike.rockets = rockets;
  st.strike.detonations = [];
  st.strike.totalDuration = maxFinishTime + cfg.tailFadeSec + 0.12;

  if (!st.gunship.active) {
    st.mode = 'STRIKE_RUN';
    setAirshipCombatDirective({
      mode: 'STRIKE_RUN',
      x: clamp(safeTargetX - runDir * 240, 480, 3520),
      y: flightY,
      depth: flightDepth,
      followRate: 4.5,
      hoverAmp: 3.5
    });
  }

  return {
    leadTime: cfg.leadTimeSec,
    stagger: cfg.staggerSec,
    ascent: cfg.flightMaxSec,
    rocketCount: count,
    targetY: resolvedTargetY,
    flightY
  };
}

export function updateVtolAirstrike(combatState, safeDt, combatants) {
  const st = combatState;
  const strike = st.strike;
  if (!strike.active) return;

  const cfg = VTOL_AIRSTRIKE_CONFIG;
  strike.age += safeDt;

  // Plynny przelot bojowy VTOL-a w glebi z ~ 0.72 wzdluz strefy na wysokosci targetY - 260
  if (!st.gunship.active) {
    const passSpan = Math.max(0.2, strike.totalDuration - cfg.tailFadeSec);
    const passT = clamp(strike.age / passSpan, 0, 1);
    const passX = clamp(strike.targetX + strike.runDir * (-240 + passT * 520), 460, 3540);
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
  let allSettled = true;

  for (let i = 0; i < strike.rockets.length; i++) {
    const r = strike.rockets[i];

    if (!r.launched) {
      allSettled = false;
      if (strike.age >= r.delay) {
        r.launched = true;
        const podAnchor = pods[r.podIdx % pods.length];
        const muzzle = getAirshipAnchorWorldPos(podAnchor, cam);
        r.startX = muzzle ? muzzle.x : (arena1AirshipState.x || strike.targetX);
        r.startY = muzzle ? muzzle.y : strike.flightY;
        r.startZ = clamp(arena1AirshipState.depth || strike.flightDepth, 0.56, 0.84);
        r.x = r.startX;
        r.y = r.startY;
        r.prevX = r.startX;
        r.prevY = r.startY;
        r.z = r.startZ;
        const dx0 = r.impactX - r.startX;
        const dy0 = r.impactY - r.startY - 4 * r.arcHeight;
        const l0 = Math.max(1, Math.hypot(dx0, dy0));
        r.dirX = dx0 / l0;
        r.dirY = dy0 / l0;

        st.podFlashes.push({ podIdx: r.podIdx, life: 0.16, maxLife: 0.16 });
        try {
          playSound('shoot_rpg', { volume: 0.30, pitch: 1.05 + (i % 3) * 0.04 });
        } catch (_) {}
      } else {
        continue;
      }
    }

    if (r.detonated) {
      r.fadeTimer += safeDt;
      for (let s = r.smokeTrail.length - 1; s >= 0; s--) {
        r.smokeTrail[s].alpha -= safeDt * 2.4;
        r.smokeTrail[s].r += safeDt * 6.0;
        if (r.smokeTrail[s].alpha <= 0.04) r.smokeTrail.splice(s, 1);
      }
      if (r.smokeTrail.length > 0 && r.fadeTimer < cfg.tailFadeSec) {
        allSettled = false;
      }
      continue;
    }

    allSettled = false;
    r.prevX = r.x;
    r.prevY = r.y;
    r.t += safeDt / Math.max(0.15, r.flightDuration);
    const tClamped = clamp(r.t, 0, 1);
    r.progress = tClamped;

    const spanX = r.impactX - r.startX;
    const spanY = r.impactY - r.startY;
    const arcOffsetY = -r.arcHeight * 4 * tClamped * (1 - tClamped);
    r.x = r.startX + spanX * tClamped;
    r.y = r.startY + spanY * tClamped + arcOffsetY;
    r.z = r.startZ + (1.0 - r.startZ) * tClamped;

    const zNorm = clamp((r.z - r.startZ) / Math.max(0.05, 1.0 - r.startZ), 0, 1);
    r.scale = 0.42 + (1.05 - 0.42) * zNorm;

    const stepDx = r.x - r.prevX;
    const stepDy = r.y - r.prevY;
    const stepLen = Math.hypot(stepDx, stepDy);
    if (stepLen > 0.001) {
      r.dirX = stepDx / stepLen;
      r.dirY = stepDy / stepLen;
    }

    const tailX = r.x - r.dirX * (14 * r.scale);
    const tailY = r.y - r.dirY * (14 * r.scale);
    r.smokeTrail.push({ x: tailX, y: tailY, z: r.z, r: 2.2 + 3.2 * zNorm, alpha: 0.68 });
    if (r.smokeTrail.length > cfg.maxSmokePoints) r.smokeTrail.shift();

    // Twarda ochrona gornych polek (depth-gated + okno wysokosci): brak kolizji z gornymi gorami przy z < 0.92
    if (r.z >= cfg.terminalHitZ && r.y >= r.impactY - cfg.terminalWindowAbovePx) {
      let bestHit = null;
      let bestT = Infinity;

      for (let cIdx = 0; cIdx < list.length; cIdx++) {
        const c = list[cIdx];
        if (!isHostileToStrike(c, strike.owner, strike.ownerTeam)) continue;
        const cBottom = (c.y || 0) + (c.h || 68);
        if (cBottom < r.impactY - cfg.terminalWindowAbovePx) continue;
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

      const covers = getLiveArena1Covers();
      for (let k = 0; k < covers.length; k++) {
        const cov = covers[k];
        if (!cov || cov.solid === false || cov.intact === false || (cov.hp !== undefined && cov.hp <= 0)) continue;
        if ((cov.y + cov.h) < r.impactY - cfg.terminalWindowAbovePx) continue;
        const hit = getSegmentAABBHit(r.prevX, r.prevY, r.x, r.y, cov.x, cov.y, cov.x + cov.w, cov.y + cov.h);
        if (hit && hit.t < bestT) {
          bestT = hit.t;
          bestHit = hit;
        }
      }

      if (bestHit) {
        detonateAirstrikeRocket(st, r, bestHit.x, bestHit.y, list);
        continue;
      }
    }

    if (r.t >= 1.0) {
      detonateAirstrikeRocket(st, r, r.impactX, r.impactY, list);
    }
  }

  if (allSettled || strike.age >= strike.totalDuration) {
    strike.active = false;
    strike.rockets.length = 0;
    if (!st.gunship.active) {
      st.mode = 'IDLE';
      clearAirshipCombatDirective();
    }
  }
}

function drawAirstrikeRocketBody(ctx, x, y, dirX, dirY, scale, alpha = 1) {
  const angle = Math.atan2(dirY, dirX);
  const len = 18 * scale;
  const halfH = Math.max(1.8, 3.4 * scale);

  ctx.save();
  try {
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Dwuwarstwowy plomien silnika z tylu
    ctx.globalAlpha = 0.88 * alpha;
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(-len * 0.45, -halfH * 0.9);
    ctx.lineTo(-len * 1.15, 0);
    ctx.lineTo(-len * 0.45, halfH * 0.9);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.moveTo(-len * 0.42, -halfH * 0.45);
    ctx.lineTo(-len * 0.82, 0);
    ctx.lineTo(-len * 0.42, halfH * 0.45);
    ctx.closePath();
    ctx.fill();

    // Grafitowy kadlub z ciemnym konturem
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#0f121a';
    ctx.lineWidth = Math.max(1.0, 1.3 * scale);
    ctx.beginPath();
    ctx.moveTo(-len * 0.48, -halfH);
    ctx.lineTo(len * 0.28, -halfH);
    ctx.lineTo(len * 0.62, 0);
    ctx.lineTo(len * 0.28, halfH);
    ctx.lineTo(-len * 0.48, halfH);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Czerwony czubek glowicy
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(len * 0.22, -halfH * 0.85);
    ctx.lineTo(len * 0.60, 0);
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
  const fgLayerZ = VTOL_AIRSTRIKE_CONFIG.fgLayerZ;

  let hasBackRockets = false;
  for (let i = 0; i < rockets.length; i++) {
    const r = rockets[i];
    if (r.launched && !r.detonated && r.z < fgLayerZ) {
      hasBackRockets = true;
      break;
    }
  }
  const hasPods = shipVisible && rocketGlowCanvas && st.podFlashes.length > 0;
  if (!hasPods && !hasBackRockets) return;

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

    if (hasBackRockets) {
      for (let i = 0; i < rockets.length; i++) {
        const r = rockets[i];
        if (!r.launched || r.detonated || r.z >= fgLayerZ) continue;

        for (let s = 0; s < r.smokeTrail.length; s++) {
          const smk = r.smokeTrail[s];
          if (smk.z >= fgLayerZ) continue;
          const sx = (smk.x - camX) * zoom;
          const sy = (smk.y - camY) * zoom;
          ctx.globalAlpha = clamp(smk.alpha * 0.36, 0, 1);
          ctx.fillStyle = '#334155';
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(1.2, smk.r * zoom * 0.85), 0, Math.PI * 2);
          ctx.fill();
        }

        const rx = (r.x - camX) * zoom;
        const ry = (r.y - camY) * zoom;
        if (rocketGlowCanvas) {
          ctx.globalAlpha = 0.65;
          const glSz = 22 * r.scale * zoom;
          ctx.drawImage(rocketGlowCanvas, rx - glSz * 0.5, ry - glSz * 0.5, glSz, glSz);
        }
        drawAirstrikeRocketBody(ctx, rx, ry, r.dirX, r.dirY, r.scale * zoom, 0.88);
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
  if (!strike.active && rockets.length === 0) return;

  const fgLayerZ = VTOL_AIRSTRIKE_CONFIG.fgLayerZ;
  const halfW = VTOL_AIRSTRIKE_CONFIG.stripHalfWidthPx;
  const pulse = 0.5 + 0.5 * Math.sin(animTime * 11 + strike.age * 10);

  ctx.save();
  try {
    // 1. Czytelny znacznik strefy bombardowania na docelowej polce (targetY) + dym flary
    if (strike.active) {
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

      // Krotki slup dymu czerwonej flary na samej docelowej polce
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

      ctx.globalAlpha = 0.94;
      ctx.font = '700 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0f121a';
      ctx.fillRect(tx - 48, ty - 26, 96, 14);
      ctx.fillStyle = '#fca5a5';
      ctx.fillText('[NALOT VTOL]', tx, ty - 16);
    }

    // 2. Ciemne smugi dymu i ostre rakiety salwy w warstwie pierwszego planu (z >= 0.90)
    for (let i = 0; i < rockets.length; i++) {
      const r = rockets[i];
      if (!r.launched) continue;

      for (let s = 0; s < r.smokeTrail.length; s++) {
        const smk = r.smokeTrail[s];
        if (!r.detonated && smk.z < fgLayerZ) continue;
        ctx.globalAlpha = clamp(smk.alpha * 0.48, 0, 1);
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(smk.x, smk.y, smk.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!r.detonated && r.z >= fgLayerZ) {
        drawAirstrikeRocketBody(ctx, r.x, r.y, r.dirX, r.dirY, r.scale, 1.0);
      }
    }
  } finally {
    ctx.restore();
  }
}
