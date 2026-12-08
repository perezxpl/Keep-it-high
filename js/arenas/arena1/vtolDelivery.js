// =========================================================================
// ARENAS/ARENA1/VTOLMODULE -> VTOLDELIVERY.JS - FIZYCZNA DOSTAWA ZRZUTOW VTOL 2.5D
// Dostarcza standardowe paczki (#1 ZRZUT) oraz paczki z wiezyczka (#SENTRY)
// przez fizyczny dolot statku VTOL w glebi 2.5D, otwarcie luku i opadanie na spadochronie.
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
  getPolygonEdgeOutwardNormal
} from '../../obstacles/polygonCollision.js';
import { triggerScreenShake } from '../../camera.js';
import { playSound } from '../../audio/index.js';

export const VTOL_DELIVERY_CONFIG = {
  walkableNyThreshold: -0.78,
  fallbackNyThreshold: -0.62,
  flightDepth: 0.72,
  flightAltOffsetY: 250,
  flightMinY: 260,
  flightMaxY: 2850,
  shipMinX: 350,
  shipMaxX: 3650,
  minApproachSec: 1.65,
  hoverReleaseSec: 0.85,
  maxApproachSec: 9.0,
  arrivalTolX: 34,
  arrivalTolY: 30,
  arrivalTolDepth: 0.05,
  arrivalMaxVx: 65,
  fgLayerZ: 0.90,
  descentMinSec: 1.35,
  descentMaxSec: 1.80,
  maxFlareSmokePuffsPerFlare: 36,
  maxTotalFlareSmokePuffs: 80,
  maxCompletedHistory: 16
};

let _onTouchdownFn = null;

export function registerVtolDeliveryTouchdownHandler(fn) {
  _onTouchdownFn = (typeof fn === 'function') ? fn : null;
}

export const vtolDeliveryState = {
  activeJob: null,
  queue: [],
  fallingDrops: [],
  flares: [],
  completedDrops: []
};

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

function isCrateBlockedByCover(centerX, groundY, crateW) {
  const covers = getLiveArena1Covers();
  const left = centerX - crateW * 0.5 - 3;
  const right = centerX + crateW * 0.5 + 3;
  const top = groundY - 32;
  const bottom = groundY + 4;
  for (let i = 0; i < covers.length; i++) {
    const cov = covers[i];
    if (!cov || cov.solid === false || cov.intact === false || (cov.hp !== undefined && cov.hp <= 0)) continue;
    const cLeft = cov.x || 0;
    const cTop = cov.y || 0;
    const cRight = cLeft + (cov.w || 0);
    const cBottom = cTop + (cov.h || 0);
    if (right > cLeft && left < cRight && bottom > cTop && top < cBottom) {
      return true;
    }
  }
  return false;
}

function collectWalkableEdgeHitsAtX(px, minY, maxY, nyThreshold) {
  const hits = [];
  for (let mIdx = 0; mIdx < ARENA_1_MOUNTAINS.length; mIdx++) {
    const m = ARENA_1_MOUNTAINS[mIdx];
    const poly = m && m.polygon;
    if (!Array.isArray(poly) || poly.length < 3) continue;
    const b = m._polyBounds;
    if (b && (px < b.minX - 4 || px > b.maxX + 4)) continue;

    const n = poly.length;
    for (let k = 0; k < n; k++) {
      const norm = getPolygonEdgeOutwardNormal(poly, k);
      if (!norm || norm.ny >= nyThreshold) continue;
      const a = poly[k];
      const c = poly[(k + 1) % n];
      const minX = Math.min(a.x, c.x);
      const maxX = Math.max(a.x, c.x);
      if (px < minX - 1 || px > maxX + 1) continue;

      const dx = c.x - a.x;
      const t = Math.abs(dx) > 0.001 ? clamp((px - a.x) / dx, 0, 1) : 0.5;
      const edgeY = a.y + (c.y - a.y) * t;
      if (edgeY >= minY && edgeY <= maxY) {
        hits.push({ y: edgeY, mountainId: m.id, ny: norm.ny });
      }
    }
  }
  hits.sort((u, v) => u.y - v.y);
  return hits;
}

function hasWalkableSideSupport(sampleX, refY, nyThreshold, tolY = 16) {
  const hits = collectWalkableEdgeHitsAtX(sampleX, refY - tolY, refY + tolY, nyThreshold);
  return hits.length > 0;
}

/**
 * Szuka najwyzszej chodzonej krawedzi poligonu ARENA_1_MOUNTAINS w [minY, maxY],
 * ktora zapewnia pelne podparcie szerokosci skrzyni i nie koliduje z glazami ARENA_1_COVERS.
 */
export function findArena1WalkableCrateSurfaceY(x, minY = 80, maxY = 3950, crateW = 38) {
  const worldW = ARENA_1_CONFIG.width || 4000;
  const px = clamp(typeof x === 'number' && !isNaN(x) ? x : 2000, 40, worldW - 40);
  const nyThr = VTOL_DELIVERY_CONFIG.walkableNyThreshold;
  const halfSpan = crateW * 0.44;
  const candidates = collectWalkableEdgeHitsAtX(px, minY, maxY, nyThr);

  for (let i = 0; i < candidates.length; i++) {
    const cand = candidates[i];
    if (!hasWalkableSideSupport(px - halfSpan, cand.y, nyThr, 16)) continue;
    if (!hasWalkableSideSupport(px + halfSpan, cand.y, nyThr, 16)) continue;
    if (isCrateBlockedByCover(px, cand.y, crateW)) continue;
    return cand;
  }
  return null;
}

/**
 * Zwraca wsparcie pod skrzynia lub wiezyczka na poligonach ARENA_1_MOUNTAINS
 * od poziomu fromBottomY w dol (ochrona nizszych polek przed przeskakiwaniem na gorna skale).
 */
export function findArena1GroundedSupportY(x, fromBottomY = null, crateW = 38) {
  const worldW = ARENA_1_CONFIG.width || 4000;
  const abyssY = ARENA_1_CONFIG.abyssDeathY || 3960;
  const px = clamp(typeof x === 'number' && !isNaN(x) ? x : 2000, 40, worldW - 40);
  const minY = (typeof fromBottomY === 'number' && isFinite(fromBottomY)) ? (fromBottomY - 8) : 80;
  const maxY = abyssY - 10;
  const halfSpan = crateW * 0.35;

  const primaryHits = collectWalkableEdgeHitsAtX(px, minY, maxY, VTOL_DELIVERY_CONFIG.walkableNyThreshold);
  for (let i = 0; i < primaryHits.length; i++) {
    const c = primaryHits[i];
    if (
      hasWalkableSideSupport(px - halfSpan, c.y, VTOL_DELIVERY_CONFIG.walkableNyThreshold, 18) ||
      hasWalkableSideSupport(px + halfSpan, c.y, VTOL_DELIVERY_CONFIG.walkableNyThreshold, 18)
    ) {
      return c.y;
    }
  }
  if (primaryHits.length > 0) return primaryHits[0].y;

  const fallbackHits = collectWalkableEdgeHitsAtX(px, minY, maxY, VTOL_DELIVERY_CONFIG.fallbackNyThreshold);
  return fallbackHits.length > 0 ? fallbackHits[0].y : null;
}

/**
 * Rzutuje strefe zrzutu na najblizsza realna chodzona polke ARENA_1_MOUNTAINS (ny < -0.78),
 * szanujac nizsze polki pod gornymi gorami (ignoruje skaly nad rawY - 36).
 */
export function resolveArena1SupplyDropZone(rawX, rawY = null, crateW = 38) {
  const worldW = ARENA_1_CONFIG.width || 4000;
  const abyssY = ARENA_1_CONFIG.abyssDeathY || 3960;
  const safeX = clamp(typeof rawX === 'number' && !isNaN(rawX) ? rawX : 2000, 80, worldW - 80);
  const hasRef = (typeof rawY === 'number' && !isNaN(rawY) && isFinite(rawY));
  const maxSearchY = abyssY - 10;

  if (hasRef) {
    const direct = findArena1WalkableCrateSurfaceY(safeX, rawY - 36, maxSearchY, crateW);
    if (direct) {
      return { x: safeX, y: direct.y, mountainId: direct.mountainId, ny: direct.ny, hasGround: true };
    }

    for (let d = 20; d <= 280; d += 20) {
      for (let dir = -1; dir <= 1; dir += 2) {
        const probeX = clamp(safeX + dir * d, 80, worldW - 80);
        const hit = findArena1WalkableCrateSurfaceY(probeX, rawY - 60, maxSearchY, crateW);
        if (hit) {
          return { x: probeX, y: hit.y, mountainId: hit.mountainId, ny: hit.ny, hasGround: true };
        }
      }
    }

    for (let d = 300; d <= 720; d += 30) {
      for (let dir = -1; dir <= 1; dir += 2) {
        const probeX = clamp(safeX + dir * d, 80, worldW - 80);
        const hit = findArena1WalkableCrateSurfaceY(probeX, rawY - 140, maxSearchY, crateW);
        if (hit) {
          return { x: probeX, y: hit.y, mountainId: hit.mountainId, ny: hit.ny, hasGround: true };
        }
      }
    }
  } else {
    const direct = findArena1WalkableCrateSurfaceY(safeX, 80, maxSearchY, crateW);
    if (direct) {
      return { x: safeX, y: direct.y, mountainId: direct.mountainId, ny: direct.ny, hasGround: true };
    }
    for (let d = 20; d <= 720; d += 20) {
      for (let dir = -1; dir <= 1; dir += 2) {
        const probeX = clamp(safeX + dir * d, 80, worldW - 80);
        const hit = findArena1WalkableCrateSurfaceY(probeX, 80, maxSearchY, crateW);
        if (hit) {
          return { x: probeX, y: hit.y, mountainId: hit.mountainId, ny: hit.ny, hasGround: true };
        }
      }
    }
  }

  // Ostateczny skan calej areny, by zrzut nigdy nie wpadl w otchlan
  for (let d = 0; d <= 1800; d += 40) {
    for (let dir = -1; dir <= 1; dir += 2) {
      const probeX = clamp(safeX + dir * d, 80, worldW - 80);
      const hit = findArena1WalkableCrateSurfaceY(probeX, 80, maxSearchY, crateW);
      if (hit) {
        return { x: probeX, y: hit.y, mountainId: hit.mountainId, ny: hit.ny, hasGround: true };
      }
      if (d === 0) break;
    }
  }

  return { x: safeX, y: 1200, mountainId: null, ny: -1, hasGround: false };
}

export function resetVtolDeliveryState() {
  vtolDeliveryState.activeJob = null;
  vtolDeliveryState.queue.length = 0;
  vtolDeliveryState.fallingDrops.length = 0;
  vtolDeliveryState.flares.length = 0;
  vtolDeliveryState.completedDrops.length = 0;
}

export function getVtolDeliveryTelemetry() {
  const act = vtolDeliveryState.activeJob;
  return {
    activePhase: act ? act.phase : null,
    activeCrateId: act ? act.crateId : null,
    queuedCount: vtolDeliveryState.queue.length,
    fallingCount: vtolDeliveryState.fallingDrops.length,
    flareCount: vtolDeliveryState.flares.length,
    completedCount: vtolDeliveryState.completedDrops.length
  };
}

function getPackagePalette(packageType) {
  if (packageType === 'SENTRY_GUN') {
    return {
      smokeA: '#06b6d4',
      smokeB: '#38bdf8',
      flareCore: '#22d3ee',
      crateBody: '#0f1e2e',
      crateBorder: '#0284c7',
      stripeColor: '#06b6d4',
      chuteMain: '#1e3a5f',
      chuteTrim: '#38bdf8',
      tag: '[SENTRY VTOL]',
      crateLabel: '[SENTRY]'
    };
  }
  return {
    smokeA: '#10b981',
    smokeB: '#facc15',
    flareCore: '#34d399',
    crateBody: '#1e281e',
    crateBorder: '#334155',
    stripeColor: '#ca8a04',
    chuteMain: '#2f3e2f',
    chuteTrim: '#4b5f4b',
    tag: '[ZRZUT VTOL]',
    crateLabel: '[ZRZUT]'
  };
}

export function enqueueArena1VtolDelivery({
  crateId,
  packageType = 'STANDARD',
  rawX = 2000,
  rawY = null,
  owner = null
} = {}) {
  const cfg = VTOL_DELIVERY_CONFIG;
  const zone = resolveArena1SupplyDropZone(rawX, rawY, 38);
  const dropFlightY = clamp(zone.y - cfg.flightAltOffsetY, cfg.flightMinY, cfg.flightMaxY);
  const id = crateId || `vtol_cp_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const pkgType = (packageType === 'SENTRY_GUN') ? 'SENTRY_GUN' : 'STANDARD';

  vtolDeliveryState.flares.push({
    id: `vtol_flare_${id}`,
    crateId: id,
    packageType: pkgType,
    x: zone.x,
    y: zone.y,
    timer: 22.0,
    extinguishing: false,
    smokeAccum: 0,
    particles: []
  });

  const job = {
    crateId: id,
    packageType: pkgType,
    owner,
    dropX: zone.x,
    dropGroundY: zone.y,
    dropFlightY,
    shipTargetX: clamp(zone.x, cfg.shipMinX, cfg.shipMaxX),
    mountainId: zone.mountainId,
    phase: 'QUEUED',
    totalAge: 0,
    approachElapsed: 0,
    hoverElapsed: 0,
    bayOpenProgress: 0,
    startShipX: arena1AirshipState.x,
    startShipY: arena1AirshipState.y,
    startShipDepth: arena1AirshipState.depth,
    initialDist: Math.hypot(zone.x - arena1AirshipState.x, dropFlightY - arena1AirshipState.y),
    releasedAtSec: null
  };

  vtolDeliveryState.queue.push(job);

  return {
    crateId: id,
    packageType: pkgType,
    dropX: zone.x,
    dropGroundY: zone.y,
    dropFlightY,
    mountainId: zone.mountainId
  };
}

function totalFlareParticlesCount() {
  let count = 0;
  for (let i = 0; i < vtolDeliveryState.flares.length; i++) {
    count += vtolDeliveryState.flares[i].particles.length;
  }
  return count;
}

function updateDeliveryFlares(safeDt) {
  const cfg = VTOL_DELIVERY_CONFIG;
  const flares = vtolDeliveryState.flares;

  for (let i = flares.length - 1; i >= 0; i--) {
    const fl = flares[i];
    fl.timer -= safeDt;
    if (fl.timer <= 0) fl.extinguishing = true;

    if (!fl.extinguishing) {
      fl.smokeAccum += safeDt;
      if (fl.smokeAccum >= 0.09) {
        fl.smokeAccum -= 0.09;
        if (fl.particles.length < cfg.maxFlareSmokePuffsPerFlare && totalFlareParticlesCount() < cfg.maxTotalFlareSmokePuffs) {
          const idx = fl.particles.length;
          fl.particles.push({
            x: fl.x + ((idx % 5) - 2) * 2.2,
            y: fl.y - 4,
            vx: (((idx * 7) % 11) - 5) * 3.2,
            vy: -42 - (idx % 4) * 9,
            r: 4.5 + (idx % 3) * 1.4,
            alpha: 0.66,
            isAlt: (idx % 2 === 1)
          });
        }
      }
    }

    const fadeRate = fl.extinguishing ? 1.5 : 0.44;
    for (let p = fl.particles.length - 1; p >= 0; p--) {
      const part = fl.particles[p];
      part.x += part.vx * safeDt;
      part.y += part.vy * safeDt;
      part.vx *= 0.96;
      part.r += safeDt * 9.5;
      part.alpha -= safeDt * fadeRate;
      if (part.alpha <= 0.02) {
        fl.particles.splice(p, 1);
      }
    }

    if (fl.extinguishing && fl.particles.length === 0) {
      flares.splice(i, 1);
    }
  }
}

function updateFallingDrops(safeDt) {
  const drops = vtolDeliveryState.fallingDrops;
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    d.elapsed += safeDt;
    const t = clamp(d.elapsed / Math.max(0.2, d.descentDuration), 0, 1);
    const easeT = t < 0.20
      ? (t * 0.55)
      : (0.11 + 0.89 * ((t - 0.20) / 0.80));

    d.chuteOpen = clamp((t - 0.08) / 0.18, 0, 1);
    const sway = Math.sin(t * Math.PI * 3.2 + d.swaySeed) * 14 * d.chuteOpen * (1 - t * 0.78);
    d.swayAngle = Math.sin(t * Math.PI * 3.2 + d.swaySeed) * 0.11 * d.chuteOpen * (1 - t * 0.7);
    d.x = d.startX + (d.dropX - d.startX) * easeT + sway;
    d.y = d.startY + (d.dropGroundY - d.crateH - d.startY) * easeT;
    d.z = d.startZ + (1.0 - d.startZ) * Math.pow(t, 0.85);
    d.scale = 0.48 + 0.52 * clamp((d.z - d.startZ) / Math.max(0.05, 1.0 - d.startZ), 0, 1);

    if (t >= 1.0) {
      const verifiedY = findArena1GroundedSupportY(d.dropX, d.dropGroundY - 6, 38);
      if (typeof verifiedY === 'number' && Math.abs(verifiedY - d.dropGroundY) <= 16) {
        d.dropGroundY = verifiedY;
      }
      d.x = d.dropX;
      d.y = d.dropGroundY - d.crateH;
      d.z = 1.0;
      d.scale = 1.0;

      for (let f = 0; f < vtolDeliveryState.flares.length; f++) {
        const fl = vtolDeliveryState.flares[f];
        if (fl.crateId === d.crateId) {
          fl.extinguishing = true;
          fl.timer = 0;
        }
      }

      vtolDeliveryState.completedDrops.push({
        crateId: d.crateId,
        packageType: d.packageType,
        dropX: d.dropX,
        dropGroundY: d.dropGroundY,
        releaseElapsed: d.releaseElapsed,
        touchdownElapsed: d.releaseElapsed + d.elapsed
      });
      if (vtolDeliveryState.completedDrops.length > VTOL_DELIVERY_CONFIG.maxCompletedHistory) {
        vtolDeliveryState.completedDrops.shift();
      }

      try {
        triggerScreenShake(3.0);
      } catch (_) {}

      if (_onTouchdownFn) {
        _onTouchdownFn(d);
      }
      drops.splice(i, 1);
    }
  }
}

export function updateVtolDelivery(dt = (1 / 60), vtolCombatBusy = false, animTime = 0) {
  const safeDt = Math.min(Math.max(dt || (1 / 60), 0.001), 0.05);
  const cfg = VTOL_DELIVERY_CONFIG;

  for (let i = 0; i < vtolDeliveryState.queue.length; i++) {
    vtolDeliveryState.queue[i].totalAge += safeDt;
  }
  if (vtolDeliveryState.activeJob) {
    vtolDeliveryState.activeJob.totalAge += safeDt;
  }

  updateDeliveryFlares(safeDt);
  updateFallingDrops(safeDt);

  if (vtolCombatBusy) {
    if (vtolDeliveryState.activeJob && vtolDeliveryState.activeJob.phase === 'HOVER_RELEASE') {
      vtolDeliveryState.activeJob.phase = 'APPROACH';
      vtolDeliveryState.activeJob.hoverElapsed = 0;
      vtolDeliveryState.activeJob.bayOpenProgress = 0;
    }
    return;
  }

  if (!vtolDeliveryState.activeJob && vtolDeliveryState.queue.length > 0) {
    const nextJob = vtolDeliveryState.queue.shift();
    nextJob.phase = 'APPROACH';
    nextJob.approachElapsed = 0;
    nextJob.hoverElapsed = 0;
    nextJob.bayOpenProgress = 0;
    nextJob.startShipX = arena1AirshipState.x;
    nextJob.startShipY = arena1AirshipState.y;
    nextJob.startShipDepth = arena1AirshipState.depth;
    nextJob.initialDist = Math.hypot(nextJob.shipTargetX - arena1AirshipState.x, nextJob.dropFlightY - arena1AirshipState.y);
    vtolDeliveryState.activeJob = nextJob;
  }

  const job = vtolDeliveryState.activeJob;
  if (!job) return;

  const s = arena1AirshipState;

  if (job.phase === 'APPROACH') {
    job.approachElapsed += safeDt;
    const isCloseStart = job.initialDist < 520;
    const closeSettleDur = cfg.minApproachSec * 0.65;
    const closeBlend = isCloseStart ? clamp(1 - job.approachElapsed / closeSettleDur, 0, 1) : 0;
    const approachTargetY = clamp(job.dropFlightY + 55 * closeBlend, cfg.flightMinY, cfg.flightMaxY);

    const directive = {
      mode: 'SUPPLY_DROP',
      x: job.shipTargetX,
      y: approachTargetY,
      depth: cfg.flightDepth,
      hoverAmp: 3.2
    };
    if (isCloseStart && job.approachElapsed < cfg.minApproachSec * 0.75) {
      directive.maxVx = 240;
      directive.maxVy = 180;
      directive.maxAccelX = 240;
      directive.maxAccelY = 200;
    }
    setAirshipCombatDirective(directive);

    const dx = Math.abs(s.x - job.shipTargetX);
    const dy = Math.abs(s.y - job.dropFlightY);
    const dd = Math.abs(s.depth - cfg.flightDepth);
    const spdX = Math.abs(s.vx || 0);

    const inArrivalBox = (
      job.approachElapsed >= cfg.minApproachSec &&
      dx <= cfg.arrivalTolX &&
      dy <= cfg.arrivalTolY &&
      dd <= cfg.arrivalTolDepth &&
      spdX <= cfg.arrivalMaxVx
    );

    if (inArrivalBox || job.approachElapsed >= cfg.maxApproachSec) {
      job.phase = 'HOVER_RELEASE';
      job.hoverElapsed = 0;
    }
  } else if (job.phase === 'HOVER_RELEASE') {
    job.hoverElapsed += safeDt;
    job.bayOpenProgress = clamp(job.hoverElapsed / (cfg.hoverReleaseSec * 0.55), 0, 1);

    setAirshipCombatDirective({
      mode: 'SUPPLY_DROP',
      x: job.shipTargetX,
      y: job.dropFlightY,
      depth: cfg.flightDepth,
      hoverAmp: 2.0,
      maxVx: 140,
      maxVy: 120
    });

    if (job.hoverElapsed >= cfg.hoverReleaseSec) {
      const cam = (typeof window !== 'undefined' && window.camera) ? window.camera : null;
      const bayPos = getAirshipAnchorWorldPos(ARENA_1_AIRSHIP_ANCHORS.cargoBay, cam);
      const startX = bayPos ? bayPos.x : s.x;
      const startY = bayPos ? bayPos.y : (s.y + 34);
      const startZ = clamp(s.depth || 0.74, 0.64, 0.80);
      const fallDist = Math.abs(job.dropGroundY - startY);
      const descentDuration = clamp(1.35 + (fallDist / 900) * 0.35, cfg.descentMinSec, cfg.descentMaxSec);

      vtolDeliveryState.fallingDrops.push({
        crateId: job.crateId,
        packageType: job.packageType,
        owner: job.owner,
        startX,
        startY,
        startZ,
        dropX: job.dropX,
        dropGroundY: job.dropGroundY,
        x: startX,
        y: startY,
        z: startZ,
        scale: 0.48,
        crateW: 38,
        crateH: 28,
        chuteOpen: 0,
        swayAngle: 0,
        swaySeed: (animTime || 0) * 1.7 + vtolDeliveryState.fallingDrops.length * 1.3,
        elapsed: 0,
        descentDuration,
        releaseElapsed: job.totalAge
      });

      try {
        playSound('ui_click', { volume: 0.28, pitch: 0.88 });
      } catch (_) {}

      vtolDeliveryState.activeJob = null;
      if (vtolDeliveryState.queue.length === 0) {
        clearAirshipCombatDirective();
      }
    }
  }
}

export function hasVtolDeliveryWorldEffects() {
  if (vtolDeliveryState.flares.length > 0) return true;
  for (let i = 0; i < vtolDeliveryState.fallingDrops.length; i++) {
    if (vtolDeliveryState.fallingDrops[i].z >= VTOL_DELIVERY_CONFIG.fgLayerZ) return true;
  }
  return false;
}

function drawParachuteAndCrate(ctx, cx, cy, scale, chuteOpen, swayAngle, packageType, alpha = 1.0) {
  const pal = getPackagePalette(packageType);
  const w = 38 * scale;
  const h = 28 * scale;

  ctx.save();
  try {
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.translate(cx, cy);

    if (chuteOpen > 0.05) {
      ctx.save();
      try {
        ctx.globalAlpha = clamp(alpha * chuteOpen, 0, 1);
        ctx.rotate(swayAngle || 0);
        const chuteW = 68 * scale * (0.45 + 0.55 * chuteOpen);
        const chuteH = 32 * scale * (0.45 + 0.55 * chuteOpen);
        const topY = -66 * scale;

        ctx.strokeStyle = 'rgba(203, 213, 225, 0.72)';
        ctx.lineWidth = Math.max(0.8, 1.0 * scale);
        ctx.beginPath();
        ctx.moveTo(-chuteW * 0.44, topY + chuteH); ctx.lineTo(-w * 0.42, -h * 0.45);
        ctx.moveTo(-chuteW * 0.20, topY + chuteH); ctx.lineTo(-w * 0.20, -h * 0.45);
        ctx.moveTo(chuteW * 0.20, topY + chuteH); ctx.lineTo(w * 0.20, -h * 0.45);
        ctx.moveTo(chuteW * 0.44, topY + chuteH); ctx.lineTo(w * 0.42, -h * 0.45);
        ctx.stroke();

        ctx.fillStyle = pal.chuteMain;
        ctx.beginPath();
        ctx.arc(0, topY + chuteH, chuteW * 0.5, Math.PI, 0, false);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = pal.chuteTrim;
        ctx.lineWidth = Math.max(1.0, 1.8 * scale);
        ctx.stroke();
      } finally {
        ctx.restore();
      }
    }

    const left = -w * 0.5;
    const top = -h * 0.5;
    ctx.fillStyle = pal.crateBody;
    ctx.fillRect(left, top, w, h);

    ctx.strokeStyle = pal.crateBorder;
    ctx.lineWidth = Math.max(1.0, 1.8 * scale);
    ctx.strokeRect(left, top, w, h);

    const stripeY = top + h * 0.36;
    const stripeH = Math.max(2, h * 0.25);
    ctx.fillStyle = pal.stripeColor;
    ctx.fillRect(left + 2 * scale, stripeY, w - 4 * scale, stripeH);

    if (scale >= 0.65) {
      ctx.font = `bold ${Math.max(6, Math.round(7 * scale))}px monospace`;
      ctx.fillStyle = '#e2e8f0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pal.crateLabel, 0, top + h * 0.20);
    }

    ctx.fillStyle = pal.flareCore;
    ctx.beginPath();
    ctx.arc(0, top - 2 * scale, Math.max(1.5, 2.4 * scale), 0, Math.PI * 2);
    ctx.fill();
  } finally {
    ctx.restore();
  }
}

export function drawVtolDeliveryBackdrop(ctx, camera, animTime = 0) {
  if (!ctx) return;
  const act = vtolDeliveryState.activeJob;
  const showBay = !!(
    act &&
    act.phase === 'HOVER_RELEASE' &&
    arena1AirshipState.visible &&
    arena1AirshipState.lastDrawMetrics
  );
  const fgZ = VTOL_DELIVERY_CONFIG.fgLayerZ;
  let hasBackDrop = false;
  for (let i = 0; i < vtolDeliveryState.fallingDrops.length; i++) {
    if (vtolDeliveryState.fallingDrops[i].z < fgZ) {
      hasBackDrop = true;
      break;
    }
  }
  if (!showBay && !hasBackDrop) return;

  const metrics = arena1AirshipState.lastDrawMetrics;
  const zoom = (camera && camera.zoom) ? camera.zoom : (metrics ? (metrics.zoom || 1) : 1);
  const camX = (camera && typeof camera.x === 'number') ? camera.x : (metrics ? (metrics.camX || 0) : 0);
  const camY = (camera && typeof camera.y === 'number') ? camera.y : (metrics ? (metrics.camY || 0) : 0);

  ctx.save();
  try {
    if (showBay) {
      const sp = getAirshipAnchorScreenPos(ARENA_1_AIRSHIP_ANCHORS.cargoBay, metrics);
      if (sp) {
        const pal = getPackagePalette(act.packageType);
        const open = clamp(act.bayOpenProgress || 0, 0, 1);
        const bayW = Math.max(12, metrics.drawW * 0.08 * open);
        const bayH = Math.max(5, metrics.drawH * 0.045 * open);
        const pulse = 0.55 + 0.45 * Math.sin(animTime * 16);

        ctx.globalAlpha = 0.90;
        ctx.fillStyle = '#090d14';
        ctx.fillRect(sp.x - bayW * 0.5, sp.y - bayH * 0.5, bayW, bayH);

        ctx.strokeStyle = pal.flareCore;
        ctx.lineWidth = 1.4;
        ctx.strokeRect(sp.x - bayW * 0.5, sp.y - bayH * 0.5, bayW, bayH);

        ctx.globalAlpha = 0.72 * pulse;
        ctx.fillStyle = pal.flareCore;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y + bayH * 0.45, Math.max(3, bayW * 0.22), 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 0.45 * open;
        ctx.strokeStyle = pal.smokeB;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(sp.x - bayW * 0.4, sp.y + bayH * 0.5);
        ctx.lineTo(sp.x - bayW * 0.5, sp.y + bayH * 0.5 + 14 * zoom);
        ctx.moveTo(sp.x + bayW * 0.4, sp.y + bayH * 0.5);
        ctx.lineTo(sp.x + bayW * 0.5, sp.y + bayH * 0.5 + 14 * zoom);
        ctx.stroke();
      }
    }

    if (hasBackDrop) {
      for (let i = 0; i < vtolDeliveryState.fallingDrops.length; i++) {
        const d = vtolDeliveryState.fallingDrops[i];
        if (d.z >= fgZ) continue;
        const sx = (d.x - camX) * zoom;
        const sy = (d.y + d.crateH * 0.5 - camY) * zoom;
        const fogAlpha = clamp(0.76 + 0.22 * ((d.z - 0.70) / 0.20), 0.74, 0.94);
        drawParachuteAndCrate(ctx, sx, sy, d.scale * zoom, d.chuteOpen, d.swayAngle, d.packageType, fogAlpha);
      }
    }
  } finally {
    ctx.restore();
  }
}

export function drawVtolDeliveryWorld(ctx, animTime = 0) {
  if (!ctx) return;
  const flares = vtolDeliveryState.flares;
  const drops = vtolDeliveryState.fallingDrops;
  const fgZ = VTOL_DELIVERY_CONFIG.fgLayerZ;
  if (!hasVtolDeliveryWorldEffects()) return;

  ctx.save();
  try {
    // 1. Flary strefy zrzutu na realnym podlozu poligonow ARENA_1
    for (let i = 0; i < flares.length; i++) {
      const fl = flares[i];
      const pal = getPackagePalette(fl.packageType);

      for (let p = 0; p < fl.particles.length; p++) {
        const part = fl.particles[p];
        ctx.globalAlpha = clamp(part.alpha * 0.50, 0, 0.75);
        ctx.fillStyle = part.isAlt ? pal.smokeB : pal.smokeA;
        ctx.beginPath();
        ctx.arc(part.x, part.y, part.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1.0;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(fl.x - 4, fl.y - 7, 8, 7);

      if (!fl.extinguishing) {
        const pulse = 0.5 + 0.5 * Math.sin(animTime * 12 + i);
        ctx.fillStyle = pal.flareCore;
        ctx.fillRect(fl.x - 2.5, fl.y - 9, 5, 3);

        ctx.globalAlpha = 0.16 + pulse * 0.14;
        ctx.fillStyle = pal.smokeA;
        ctx.beginPath();
        ctx.arc(fl.x, fl.y - 6, 24, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = pal.smokeB;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(fl.x - 22, fl.y - 1);
        ctx.lineTo(fl.x + 22, fl.y - 1);
        ctx.stroke();

        ctx.font = 'bold 8.5px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(fl.x - 44, fl.y - 25, 88, 12);
        ctx.fillStyle = pal.flareCore;
        ctx.fillText(pal.tag, fl.x, fl.y - 16);
      }
    }

    // 2. Spadajace paczki w warstwie pierwszego planu (z >= 0.90)
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      if (d.z < fgZ) continue;
      drawParachuteAndCrate(
        ctx,
        d.x,
        d.y + d.crateH * 0.5,
        d.scale,
        d.chuteOpen,
        d.swayAngle,
        d.packageType,
        1.0
      );
    }
  } finally {
    ctx.restore();
  }
}
