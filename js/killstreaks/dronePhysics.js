// =============================================================================
// JS/KILLSTREAKS/DRONEPHYSICS.JS - FIZYKA 2. RZEDU DRONA TOWARZYSZACEGO
// Model sprezynowo-tlumiony (spring-damper), przechyl aerodynamiczny (banking),
// histereza zmiany ramienia z lukiem nad glowa, odrzut przy strzale, snap po
// teleporcie oraz miekkie omijanie skal ARENA_1_MOUNTAINS i platform ARENA_2..5.
// ZERO alokacji w petli klatki, czysty DAG, ZERO EMOJIS.
// =============================================================================

import { ARENA_1_MOUNTAINS } from '../arenas/arena1/layout.js';
import { ARENA_PLATFORMS, getActiveArena, activeArenaId } from '../obstacles.js';
import { pointInPolygon } from '../obstacles/polygonCollision.js';

export const DRONE_FLIGHT_CONFIG = Object.freeze({
  omega: 9.2,
  zeta: 0.76,
  maxSpeed: 880,
  boostMaxSpeed: 1650,
  maxAccel: 3200,
  boostMaxAccel: 6800,
  boostDistStart: 180,
  boostDistSpan: 340,
  teleportSnapDist: 750,
  anchorOffsetX: 38,
  anchorOffsetY: -66,
  sideHysteresisSec: 0.22,
  sideSwapDurationSec: 0.36,
  sideSwapArcLiftY: -22,
  hoverFreqX: 1.7,
  hoverFreqY: 2.9,
  hoverAmpX: 5.5,
  hoverAmpY: 4.5,
  hoverTiltAmp: 0.042,
  maxTiltRad: 0.44,
  tiltOmega: 13.5,
  tiltZeta: 0.78,
  tiltFromVx: 0.00058,
  tiltFromAx: 0.00022,
  recoilImpulseSpeed: 125,
  recoilTiltKick: 0.065,
  recoilTiltVel: 2.6,
  droneRadius: 18,
  substepMaxDt: 1 / 60
});

// Pre-alokowana tabela kierunkow sondowania wolnej przestrzeni (ZERO alokacji w petli)
const CLEARANCE_PROBES = Object.freeze([
  Object.freeze({ dx: 0, dy: -22 }),
  Object.freeze({ dx: 0, dy: -46 }),
  Object.freeze({ dx: 26, dy: -16 }),
  Object.freeze({ dx: -26, dy: -16 }),
  Object.freeze({ dx: 48, dy: -24 }),
  Object.freeze({ dx: -48, dy: -24 }),
  Object.freeze({ dx: 0, dy: 24 }),
  Object.freeze({ dx: 36, dy: 16 }),
  Object.freeze({ dx: -36, dy: 16 }),
  Object.freeze({ dx: 68, dy: -36 }),
  Object.freeze({ dx: -68, dy: -36 }),
  Object.freeze({ dx: 0, dy: -74 })
]);

// Pre-alokowany bufor wyjsciowy dla sondowania terenu
const _clearanceOut = { x: 0, y: 0, blocked: false };

function clamp(val, minVal, maxVal) {
  return val < minVal ? minVal : (val > maxVal ? maxVal : val);
}

function isArena1Active() {
  const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const aid = curArena?.id || activeArenaId || (typeof window !== 'undefined' ? window.activeArenaId : null);
  return (aid === 'arena-1' || aid === 'ARENA_1' || activeArenaId === 'ARENA_1' || activeArenaId === 'arena-1' || activeArenaId === 'HALLELUJAH_MOUNTAINS');
}

function isPointInsideArena1Solid(px, py, radius) {
  const r = radius > 0 ? radius : 0;
  for (let i = 0; i < ARENA_1_MOUNTAINS.length; i++) {
    const m = ARENA_1_MOUNTAINS[i];
    const poly = m && m.polygon;
    if (!Array.isArray(poly) || poly.length < 3) continue;
    const b = m._polyBounds;
    if (b && (px + r < b.minX || px - r > b.maxX || py + r < b.minY || py - r > b.maxY)) continue;
    if (pointInPolygon(px, py, poly)) return true;
    if (r > 0) {
      if (
        pointInPolygon(px + r, py, poly) ||
        pointInPolygon(px - r, py, poly) ||
        pointInPolygon(px, py + r, poly) ||
        pointInPolygon(px, py - r, poly)
      ) {
        return true;
      }
    }
  }
  const plats = ARENA_PLATFORMS;
  if (Array.isArray(plats)) {
    for (let i = 0; i < plats.length; i++) {
      const p = plats[i];
      if (!p || !p.isCover || p.solid === false || p.intact === false || (p.hp !== undefined && p.hp <= 0)) continue;
      const w = p.w ?? p.width ?? 0;
      const h = p.h ?? p.height ?? 0;
      if (w <= 0 || h <= 0 || typeof p.y !== 'number') continue;
      if (px + r > p.x && px - r < p.x + w && py + r > p.y && py - r < p.y + h) {
        return true;
      }
    }
  }
  return false;
}

function isPointInsideGenericSolid(px, py, radius) {
  const plats = ARENA_PLATFORMS;
  if (!Array.isArray(plats)) return false;
  const r = radius > 0 ? radius : 0;
  for (let i = 0; i < plats.length; i++) {
    const p = plats[i];
    if (!p || p.solid === false || p.intact === false || p.destroyed || p.isVine || p.type === 'water') continue;
    if (p.oneWay || p.isDropThrough || p.isClosedPolygon) continue;
    if (typeof p.hp === 'number' && p.hp <= 0) continue;
    if (p.cellRef && (p.cellRef.hp <= 0 || p.cellRef.isFalling)) continue;
    const w = p.w ?? p.width ?? 0;
    const h = p.h ?? p.height ?? p.thickness ?? 0;
    if (w <= 0 || h <= 0 || typeof p.x !== 'number' || typeof p.y !== 'number') continue;
    if (px + r > p.x && px - r < p.x + w && py + r > p.y && py - r < p.y + h) {
      return true;
    }
  }
  return false;
}

export function isDronePointBlocked(px, py, radius = DRONE_FLIGHT_CONFIG.droneRadius) {
  if (isArena1Active()) {
    return isPointInsideArena1Solid(px, py, radius);
  }
  return isPointInsideGenericSolid(px, py, radius);
}

/**
 * Zwraca wspoldzielony obiekt _clearanceOut z bezpiecznym punktem poza bryla terenu.
 * ZERO alokacji w petli klatki.
 */
export function resolveDroneTerrainClearance(targetX, targetY, ownerX, ownerY, radius = DRONE_FLIGHT_CONFIG.droneRadius) {
  const blocked = isDronePointBlocked(targetX, targetY, radius);
  if (!blocked) {
    _clearanceOut.x = targetX;
    _clearanceOut.y = targetY;
    _clearanceOut.blocked = false;
    return _clearanceOut;
  }

  // 1. Najpierw probuj blizej osi nad glowa wlasciciela
  const ownerMidX = ownerX;
  const ownerHeadY = ownerY - 34;
  for (let step = 1; step <= 3; step++) {
    const frac = step / 3;
    const cx = targetX + (ownerMidX - targetX) * frac;
    const cy = targetY + (ownerHeadY - targetY) * frac;
    if (!isDronePointBlocked(cx, cy, radius)) {
      _clearanceOut.x = cx;
      _clearanceOut.y = cy;
      _clearanceOut.blocked = true;
      return _clearanceOut;
    }
  }

  // 2. Sondowanie w wolna przestrzen wokol punktu (skaly, sciany, nawisy, sufity)
  const dirBias = ownerMidX >= targetX ? 1 : -1;
  for (let i = 0; i < CLEARANCE_PROBES.length; i++) {
    const pr = CLEARANCE_PROBES[i];
    const px = targetX + pr.dx * dirBias;
    const py = targetY + pr.dy;
    if (!isDronePointBlocked(px, py, radius)) {
      _clearanceOut.x = px;
      _clearanceOut.y = py;
      _clearanceOut.blocked = true;
      return _clearanceOut;
    }
  }

  // 3. Fallback: delikatne przesuniecie w strone wlasciciela
  _clearanceOut.x = ownerMidX;
  _clearanceOut.y = ownerHeadY;
  _clearanceOut.blocked = true;
  return _clearanceOut;
}

export function initDroneFlightState(drone, owner) {
  const facing = (owner && owner.facing) ? owner.facing : 1;
  const anchorSide = -facing;
  drone.vx = 0;
  drone.vy = 0;
  drone.ax = 0;
  drone.ay = 0;
  drone.tilt = 0;
  drone.tiltAngle = 0;
  drone.tiltVel = 0;
  drone.targetTilt = 0;
  drone.thrustLevel = 0.25;
  drone.hoverClock = 0;
  drone.anchorSide = anchorSide;
  drone.pendingSide = anchorSide;
  drone.sideHoldTimer = 0;
  drone.sideBlend = anchorSide;
  drone.sideSwapFrom = anchorSide;
  drone.sideSwapTimer = 0;
  drone.isSwappingSide = false;
  return drone;
}

/**
 * Nadaje dronowi fizyczny impuls odrzutu przeciwny do wektora strzalu.
 */
export function applyDroneRecoilImpulse(drone, aimDirX, aimDirY, strength = 1.0) {
  if (!drone) return;
  const cfg = DRONE_FLIGHT_CONFIG;
  const scale = (typeof strength === 'number' && strength > 0) ? strength : 1.0;
  drone.vx = (drone.vx || 0) - aimDirX * cfg.recoilImpulseSpeed * scale;
  drone.vy = (drone.vy || 0) - aimDirY * cfg.recoilImpulseSpeed * scale;
  drone.tiltVel = (drone.tiltVel || 0) - aimDirX * cfg.recoilTiltVel * scale;
  const nextTilt = clamp((drone.tiltAngle || 0) - aimDirX * cfg.recoilTiltKick * scale, -cfg.maxTiltRad, cfg.maxTiltRad);
  drone.tiltAngle = nextTilt;
  drone.tilt = nextTilt;
  drone.thrustLevel = clamp((drone.thrustLevel || 0.25) + 0.25 * scale, 0, 1);
}

/**
 * Krok fizyki 2. rzedu (spring-damper + banking + histereza ramienia + omijanie terenu).
 * Stabilny dla kazdego dt (clamp <= 0.05 i podzial na podkroki <= 1/60 s).
 */
export function stepDroneFlightPhysics(drone, owner, dt) {
  if (!drone || !owner) return;
  const cfg = DRONE_FLIGHT_CONFIG;
  const clampedDt = clamp((typeof dt === 'number' && isFinite(dt) && dt > 0) ? dt : (1 / 60), 0.0005, 0.05);

  if (typeof drone.anchorSide !== 'number') {
    initDroneFlightState(drone, owner);
  }

  const ownerW = owner.w || 24;
  const ownerMidX = (owner.x || 0) + ownerW * 0.5;
  const ownerTopY = owner.y || 0;
  const ownerFacing = (owner.facing && owner.facing < 0) ? -1 : 1;
  const desiredSide = -ownerFacing;

  // 1. Histereza zmiany ramienia przy szybkim strafe'owaniu lewo <-> prawo
  if (desiredSide !== drone.anchorSide) {
    if (drone.pendingSide !== desiredSide) {
      drone.pendingSide = desiredSide;
      drone.sideHoldTimer = 0;
    }
    drone.sideHoldTimer += clampedDt;
    if (drone.sideHoldTimer >= cfg.sideHysteresisSec) {
      drone.sideSwapFrom = drone.sideBlend;
      drone.anchorSide = desiredSide;
      drone.sideSwapTimer = 0;
      drone.isSwappingSide = true;
      drone.sideHoldTimer = 0;
    }
  } else {
    drone.pendingSide = drone.anchorSide;
    drone.sideHoldTimer = 0;
  }

  // 2. Plynne przejscie na druga strone z lukiem nad glowa gracza
  let swapArcY = 0;
  if (drone.isSwappingSide) {
    drone.sideSwapTimer += clampedDt;
    const p = clamp(drone.sideSwapTimer / cfg.sideSwapDurationSec, 0, 1);
    const smoothP = p * p * (3 - 2 * p);
    drone.sideBlend = drone.sideSwapFrom + (drone.anchorSide - drone.sideSwapFrom) * smoothP;
    swapArcY = cfg.sideSwapArcLiftY * Math.sin(p * Math.PI);
    if (p >= 1) {
      drone.sideBlend = drone.anchorSide;
      drone.isSwappingSide = false;
    }
  } else {
    drone.sideBlend = drone.anchorSide;
  }

  // 3. Organiczny zawis dwuczestotliwosciowy (niewspolmierne okresy X i Y)
  drone.hoverClock = (drone.hoverClock || 0) + clampedDt;
  const hc = drone.hoverClock;
  const hoverX = Math.sin(hc * cfg.hoverFreqX) * cfg.hoverAmpX + Math.cos(hc * 0.93) * 1.6;
  const hoverY = Math.sin(hc * cfg.hoverFreqY) * cfg.hoverAmpY + Math.cos(hc * 1.37) * 1.8;

  const rawDesiredX = ownerMidX + drone.sideBlend * cfg.anchorOffsetX + hoverX;
  const rawDesiredY = ownerTopY + cfg.anchorOffsetY + swapArcY + hoverY;

  // 4. Twarde przyciagniecie po respie / teleporcie (> 750 px)
  const rawDist = Math.hypot(rawDesiredX - drone.x, rawDesiredY - drone.y);
  if (rawDist > cfg.teleportSnapDist) {
    const safeSnap = resolveDroneTerrainClearance(rawDesiredX, rawDesiredY, ownerMidX, ownerTopY, cfg.droneRadius);
    drone.x = safeSnap.x;
    drone.y = safeSnap.y;
    drone.vx = 0;
    drone.vy = 0;
    drone.ax = 0;
    drone.ay = 0;
    drone.tilt = 0;
    drone.tiltAngle = 0;
    drone.tiltVel = 0;
    drone.thrustLevel = 0.25;
    return;
  }

  // 5. Miekkie omijanie skal i sufitow dla punktu kotwicy
  const clearGoal = resolveDroneTerrainClearance(rawDesiredX, rawDesiredY, ownerMidX, ownerTopY, cfg.droneRadius);
  const goalX = clearGoal.x;
  const goalY = clearGoal.y;

  // 6. Integracja 2. rzedu (spring-damper) z podzialem na stabilne podkroki
  const steps = Math.max(1, Math.ceil(clampedDt / cfg.substepMaxDt));
  const h = clampedDt / steps;
  const k = cfg.omega * cfg.omega;
  const c = 2 * cfg.zeta * cfg.omega;
  const tk = cfg.tiltOmega * cfg.tiltOmega;
  const tc = 2 * cfg.tiltZeta * cfg.tiltOmega;

  let lastAx = 0;
  let lastAy = 0;

  for (let s = 0; s < steps; s++) {
    const ex = goalX - drone.x;
    const ey = goalY - drone.y;
    const dist = Math.hypot(ex, ey);

    const boostFrac = clamp((dist - cfg.boostDistStart) / cfg.boostDistSpan, 0, 1);
    const curMaxAccel = cfg.maxAccel + (cfg.boostMaxAccel - cfg.maxAccel) * boostFrac;
    const curMaxSpeed = cfg.maxSpeed + (cfg.boostMaxSpeed - cfg.maxSpeed) * boostFrac;

    let ax = ex * k - drone.vx * c;
    let ay = ey * k - drone.vy * c;

    const accelMag = Math.hypot(ax, ay);
    if (accelMag > curMaxAccel && accelMag > 0.001) {
      const inv = curMaxAccel / accelMag;
      ax *= inv;
      ay *= inv;
    }

    drone.vx += ax * h;
    drone.vy += ay * h;

    const spd = Math.hypot(drone.vx, drone.vy);
    if (spd > curMaxSpeed && spd > 0.001) {
      const inv = curMaxSpeed / spd;
      drone.vx *= inv;
      drone.vy *= inv;
    }

    drone.x += drone.vx * h;
    drone.y += drone.vy * h;

    // Jesli dron mimo wszystko zahaczyl o skale/sufit, miekko wysun go w strone wolnej przestrzeni
    if (isDronePointBlocked(drone.x, drone.y, cfg.droneRadius)) {
      const escape = resolveDroneTerrainClearance(drone.x, drone.y, ownerMidX, ownerTopY, cfg.droneRadius);
      const pushBlend = clamp(14.0 * h, 0.12, 0.55);
      drone.x += (escape.x - drone.x) * pushBlend;
      drone.y += (escape.y - drone.y) * pushBlend;
      drone.vx *= 0.82;
      drone.vy *= 0.82;
    }

    // Dynamiczny przechyl kadluba (banking z vx + przyspieszenia ax + delikatny zawis +-2.4 deg)
    const idleHoverTilt = Math.sin(hc * cfg.hoverFreqX + 0.7) * cfg.hoverTiltAmp * clamp(1 - spd / 140, 0, 1);
    const targetTilt = clamp(drone.vx * cfg.tiltFromVx + ax * cfg.tiltFromAx + idleHoverTilt, -cfg.maxTiltRad, cfg.maxTiltRad);
    const tiltAcc = (targetTilt - drone.tiltAngle) * tk - drone.tiltVel * tc;
    drone.tiltVel += tiltAcc * h;
    drone.tiltAngle = clamp(drone.tiltAngle + drone.tiltVel * h, -cfg.maxTiltRad, cfg.maxTiltRad);

    lastAx = ax;
    lastAy = ay;
  }

  drone.ax = lastAx;
  drone.ay = lastAy;
  drone.tilt = drone.tiltAngle;
  drone.targetTilt = drone.tiltAngle;

  // 7. Intensywnosc ciagu silnikow (do efektu podmuchu i plomienia dysz)
  const climbFactor = clamp(-drone.vy / 420, 0, 0.55);
  const accelFactor = clamp(Math.hypot(lastAx, lastAy) / 1800, 0, 0.65);
  const rawThrust = clamp(0.22 + climbFactor + accelFactor, 0.18, 1.0);
  drone.thrustLevel = drone.thrustLevel + (rawThrust - drone.thrustLevel) * clamp(clampedDt * 10, 0, 1);
}

export const DRONE_INBOUND_CONFIG = Object.freeze({
  minDurationSec: 3.0,
  maxDurationSec: 4.0,
  cruiseSpeedRef: 780,
  dropPhaseEnd: 0.15,
  dropDistanceY: 38,
  fgLayerZ: 0.90,
  fireUnlockZ: 0.94,
  maxTrailPoints: 18,
  trailSampleIntervalSec: 0.028,
  trailLifeSec: 0.34,
  bayFlashDurationSec: 0.34
});

/**
 * Inicjalizuje 2.5D dolot drona z luku VTOL-a na ARENA_1 (3.0 - 4.0 s)
 * bez zaklocania biezacej misji VTOL-a i z zachowaniem danych pod plynne przejecie 2. rzedu.
 */
export function initDroneVtolInboundState(drone, owner, startX, startY, startZ = 0.72) {
  if (!drone || !owner) return drone;
  const cfg = DRONE_FLIGHT_CONFIG;
  const inCfg = DRONE_INBOUND_CONFIG;

  const ownerW = owner.w || 24;
  const ownerMidX = (owner.x || 0) + ownerW * 0.5;
  const ownerTopY = owner.y || 0;
  const ownerFacing = (owner.facing && owner.facing < 0) ? -1 : 1;
  const anchorSide = -ownerFacing;

  const safeStartX = Number.isFinite(startX) ? startX : ownerMidX;
  const safeStartY = Number.isFinite(startY) ? startY : (ownerTopY - 220);
  const safeStartZ = clamp(Number.isFinite(startZ) ? startZ : 0.72, 0.22, 0.78);
  const startScale = clamp(0.28 + safeStartZ * 0.26, 0.34, 0.48);

  const goalX = ownerMidX + anchorSide * cfg.anchorOffsetX;
  const goalY = ownerTopY + cfg.anchorOffsetY;
  const dist = Math.hypot(goalX - safeStartX, goalY - safeStartY);
  const duration = clamp(dist / inCfg.cruiseSpeedRef, inCfg.minDurationSec, inCfg.maxDurationSec);

  initDroneFlightState(drone, owner);

  drone.flightPhase = 'INBOUND';
  drone.x = safeStartX;
  drone.y = safeStartY;
  drone.z = safeStartZ;
  drone.scale = startScale;
  drone.startX = safeStartX;
  drone.startY = safeStartY;
  drone.startZ = safeStartZ;
  drone.startScale = startScale;
  drone.inboundElapsed = 0;
  drone.inboundDuration = duration;
  drone.inboundInitialDist = dist;
  drone.facing = (goalX >= safeStartX) ? 1 : -1;
  drone.vx = 0;
  drone.vy = 45;
  drone.tilt = 0;
  drone.tiltAngle = 0;
  drone.tiltVel = 0;
  drone.targetTilt = 0;
  drone.thrustLevel = 0.55;
  drone.aimAngle = drone.facing > 0 ? 0.08 : (Math.PI - 0.08);
  drone.inboundTrail = [];
  drone.inboundTrailAccum = 0;
  drone.bayFlash = {
    x: safeStartX,
    y: safeStartY,
    z: safeStartZ,
    timer: inCfg.bayFlashDurationSec,
    maxTimer: inCfg.bayFlashDurationSec
  };
  return drone;
}

/**
 * Aktualizuje dolot 2.5D drona z VTOL-a do barku wlasciciela na ARENA_1.
 * Zwraca true po zakonczeniu dolotu i plynnie oddaje (vx, vy, tiltAngle) fizyce 2. rzedu.
 */
export function stepDroneInboundFlight(drone, owner, dt) {
  if (!drone || !owner) return true;
  const cfg = DRONE_FLIGHT_CONFIG;
  const inCfg = DRONE_INBOUND_CONFIG;
  const safeDt = clamp((typeof dt === 'number' && isFinite(dt) && dt > 0) ? dt : (1 / 60), 0.0005, 0.05);

  if (drone.bayFlash && drone.bayFlash.timer > 0) {
    drone.bayFlash.timer = Math.max(0, drone.bayFlash.timer - safeDt);
  }

  if (Array.isArray(drone.inboundTrail)) {
    for (let i = drone.inboundTrail.length - 1; i >= 0; i--) {
      drone.inboundTrail[i].life -= safeDt;
      if (drone.inboundTrail[i].life <= 0) {
        drone.inboundTrail.splice(i, 1);
      }
    }
  } else {
    drone.inboundTrail = [];
  }

  drone.inboundElapsed = (drone.inboundElapsed || 0) + safeDt;
  const duration = Math.max(0.1, drone.inboundDuration || inCfg.minDurationSec);
  const u = clamp(drone.inboundElapsed / duration, 0, 1);

  const ownerW = owner.w || 24;
  const ownerMidX = (owner.x || 0) + ownerW * 0.5;
  const ownerTopY = owner.y || 0;
  const ownerFacing = (owner.facing && owner.facing < 0) ? -1 : 1;
  const anchorSide = -ownerFacing;

  const rawGoalX = ownerMidX + anchorSide * cfg.anchorOffsetX;
  const rawGoalY = ownerTopY + cfg.anchorOffsetY;

  let goalX = rawGoalX;
  let goalY = rawGoalY;
  if ((drone.z ?? 0) >= inCfg.fgLayerZ) {
    const clearGoal = resolveDroneTerrainClearance(rawGoalX, rawGoalY, ownerMidX, ownerTopY, cfg.droneRadius);
    goalX = clearGoal.x;
    goalY = clearGoal.y;
  }

  const prevX = drone.x;
  const prevY = drone.y;
  const startX = drone.startX ?? drone.x;
  const startY = drone.startY ?? drone.y;
  const startZ = drone.startZ ?? 0.72;
  const startScale = drone.startScale ?? 0.42;
  const dropEnd = inCfg.dropPhaseEnd;
  const dropY = startY + inCfg.dropDistanceY;

  let nextX;
  let nextY;
  let nextZ;

  if (u < dropEnd) {
    const d = u / dropEnd;
    const dSmooth = d * d * (3 - 2 * d);
    nextX = startX + (goalX - startX) * (0.04 * dSmooth);
    nextY = startY + inCfg.dropDistanceY * dSmooth;
    nextZ = startZ + 0.04 * dSmooth;
    drone.thrustLevel = 0.48 + 0.32 * dSmooth;
  } else {
    const s = (u - dropEnd) / (1 - dropEnd);
    const sCurve = s * s * (3 - 2 * s);
    const decelCurve = 1 - Math.pow(1 - s, 2.4);
    const e = 0.55 * sCurve + 0.45 * decelCurve;

    const baseX = startX + (goalX - startX) * 0.04;
    const baseY = dropY;
    const remDist = Math.hypot(goalX - baseX, goalY - baseY);
    const arcHeight = clamp(remDist * 0.11, 32, 118);
    const arcY = -Math.sin(s * Math.PI) * arcHeight;

    nextX = baseX + (goalX - baseX) * e;
    nextY = baseY + (goalY - baseY) * e + arcY;

    const zStart = startZ + 0.04;
    nextZ = zStart + (1.0 - zStart) * sCurve;
    drone.thrustLevel = clamp(0.96 - 0.52 * Math.pow(s, 2.4), 0.35, 1.0);
  }

  drone.x = nextX;
  drone.y = nextY;
  drone.z = clamp(nextZ, startZ, 1.0);

  const zNorm = clamp((drone.z - startZ) / Math.max(0.01, 1.0 - startZ), 0, 1);
  drone.scale = startScale + (1.0 - startScale) * zNorm;

  const rawVx = (nextX - prevX) / safeDt;
  const rawVy = (nextY - prevY) / safeDt;
  let nvx = (drone.vx || 0) + (rawVx - (drone.vx || 0)) * 0.45;
  let nvy = (drone.vy || 0) + (rawVy - (drone.vy || 0)) * 0.45;
  const spd = Math.hypot(nvx, nvy);
  if (spd > cfg.boostMaxSpeed && spd > 0.001) {
    const inv = cfg.boostMaxSpeed / spd;
    nvx *= inv;
    nvy *= inv;
  }
  drone.vx = nvx;
  drone.vy = nvy;

  if (Math.abs(goalX - drone.x) > 8) {
    drone.facing = (goalX >= drone.x) ? 1 : -1;
  }

  const targetTilt = clamp(drone.vx * 0.00068, -cfg.maxTiltRad, cfg.maxTiltRad);
  drone.tiltAngle = (drone.tiltAngle || 0) + (targetTilt - (drone.tiltAngle || 0)) * clamp(safeDt * 11, 0, 1);
  drone.tilt = drone.tiltAngle;
  drone.targetTilt = drone.tiltAngle;
  drone.aimAngle = drone.facing > 0 ? 0.08 : (Math.PI - 0.08);

  // Lekki slad spalin/ciagu FIFO (100% GPU-safe, zero alokacji ponad limit puli)
  drone.inboundTrailAccum = (drone.inboundTrailAccum || 0) + safeDt;
  if (u >= dropEnd * 0.65 && drone.inboundTrailAccum >= inCfg.trailSampleIntervalSec) {
    drone.inboundTrailAccum = 0;
    if (drone.inboundTrail.length >= inCfg.maxTrailPoints) {
      drone.inboundTrail.shift();
    }
    drone.inboundTrail.push({
      x: drone.x - Math.cos(drone.tilt) * (drone.facing * 8),
      y: drone.y + 4,
      z: drone.z,
      scale: drone.scale,
      life: inCfg.trailLifeSec,
      maxLife: inCfg.trailLifeSec
    });
  }

  if (u >= 1.0) {
    drone.flightPhase = 'ESCORT';
    drone.z = 1.0;
    drone.scale = 1.0;
    drone.anchorSide = anchorSide;
    drone.pendingSide = anchorSide;
    drone.sideBlend = anchorSide;
    drone.sideSwapFrom = anchorSide;
    drone.sideHoldTimer = 0;
    drone.sideSwapTimer = 0;
    drone.isSwappingSide = false;
    drone.hoverClock = 0;
    drone.ax = 0;
    drone.ay = 0;
    drone.tiltVel = 0;
    return true;
  }

  return false;
}
