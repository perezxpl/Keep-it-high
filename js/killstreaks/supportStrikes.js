// =============================================================================
// JS/KILLSTREAKS/SUPPORTSTRIKES.JS - NALOT MOŹDZIERZOWY I DRON BOJOWY
// Podmoduł obsługujący salwy artyleryjskie oraz drony bojowe serii zabójstw
// Styl: Modern Military (ZERO EMOJIS, taktyczne lasery, balistyka i dym)
// =============================================================================

import { camera as globalCamera, triggerScreenShake } from '../camera.js';
import { GROUND_Y, spawnGroundPuff, spawnJetpackSparks } from '../world/state.js';
import { ARENA_PLATFORMS, getActiveArena, activeArenaId, getPlatformSurfaceY } from '../obstacles.js';
import { detonateGrenadeExplosion } from '../projectiles.js';
import { bullets } from '../weapons/transform.js';
import { triggerCombatFeedBanner } from '../ui/combatFeed.js';
import { getRiverbankGroundY } from '../arenas/arena3/state.js';
import {
  triggerArena3ShipMortarSalvo,
  updateArena3ShipMortars
} from '../arenas/arena3/background.js';
import {
  ARENA3_SHIP_MORTAR_STAGGER,
  ARENA3_SHIP_MORTAR_ASCENT,
  ARENA3_MORTAR_SCALE_APEX,
  ARENA3_MORTAR_SCALE_IMPACT,
  clampVal,
  computeUnifiedShipMortarArc,
  solveMortarFallTicks,
  drawMortarBombSprite
} from './mortarBallistics.js';
import { drawDroneBody } from './droneModel.js';
import {
  DRONE_INBOUND_CONFIG,
  initDroneFlightState,
  initDroneVtolInboundState,
  stepDroneInboundFlight,
  stepDroneFlightPhysics,
  applyDroneRecoilImpulse
} from './dronePhysics.js';
import { isArena3ActiveForDrones, spawnShipDroneTransport } from './droneTransports.js';
import {
  arena1AirshipState,
  ARENA_1_AIRSHIP_ANCHORS,
  getAirshipAnchorWorldPos
} from '../arenas/arena1/airship.js';
import { registerArena1BackdropDroneDrawer } from '../arenas/arena1/background.js';
import {
  arena1AirshipCombatState,
  registerVtolAirstrikeDetonator,
  resolveArena1AirstrikeSurfaceY,
  triggerArena1AirshipStrike
} from '../arenas/arena1/airshipCombat.js';
import { killstreakState } from './state.js';

registerVtolAirstrikeDetonator((expX, expY, radius, owner, combatants, opts) => {
  detonateGrenadeExplosion(expX, expY, radius, owner, expY, ARENA_PLATFORMS, null, combatants, null, 'MORTAR', opts);
});

export const activeMortarStrikes = [];
export const activeAttackDrones = [];
killstreakState.activeMortarStrikes = activeMortarStrikes;

// Wspoldzielony bufor opcji renderu drona (ZERO alokacji co klatke)
const _droneDrawOpts = {
  x: 0,
  y: 0,
  scale: 1.0,
  facing: 1,
  tilt: 0,
  rotorAngle: 0,
  aimAngle: 0,
  gunRecoil: 0,
  muzzleFlashTimer: 0,
  lockedTarget: null,
  life: 25,
  totalLife: 25,
  leaving: false,
  thrustLevel: 0.25,
  cargoType: 'NONE',
  showTurret: true
};

function isArena1Active() {
  const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
  return (curArena?.id === 'arena-1' || activeArenaId === 'ARENA_1' || activeArenaId === 'arena-1' || activeArenaId === 'HALLELUJAH_MOUNTAINS');
}

function isArena3Active() {
  const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
  return (curArena?.id === 'arena-3' || activeArenaId === 'ARENA_3' || activeArenaId === 'arena-3' || activeArenaId === 'ARENA_FOUNDRY');
}

function findHighestPlatformAtXBelow(x, minY, groundY) {
  let bestY = Infinity;
  const plats = ARENA_PLATFORMS || [];
  for (const plat of plats) {
    if (!plat || plat.solid === false || plat.isWall || plat.intact === false || plat.destroyed) continue;
    const minX = (plat._minX !== undefined) ? plat._minX : (plat.x !== undefined ? plat.x : 0);
    const maxX = (plat._maxX !== undefined) ? plat._maxX : (minX + (plat.w || 0));
    if (x >= minX - 10 && x <= maxX + 10) {
      const useSurfaceFn = (plat.isClosedPolygon || (Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2) || plat.isSlope) && typeof getPlatformSurfaceY === 'function';
      const topY = useSurfaceFn
        ? getPlatformSurfaceY(plat, x, groundY)
        : ((plat.y !== undefined) ? plat.y : (groundY - (plat.relY || 0)));
      if (typeof topY === 'number' && !isNaN(topY) && topY > 80 && topY >= minY && topY < bestY) {
        bestY = topY;
      }
    }
  }
  return isFinite(bestY) ? bestY : null;
}

/**
 * Oblicza wysokość powierzchni lądowania w danym punkcie X.
 * Gdy podano referenceY (nawet w pustym powietrzu), rzutuje cel w dół na pierwszą
 * realną powierzchnię kolizji pod kursorem (surfaceY >= referenceY - 24) i ignoruje
 * wyższe platformy/góry ponad celem.
 */
export function getSurfaceY(x, referenceY = null) {
  const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const isA1 = isArena1Active();
  const isA2 = (curArena?.id === 'arena-2' || activeArenaId === 'ARENA_2' || activeArenaId === 'arena-2' || activeArenaId === 'ARENA_2_SECTOR_X' || activeArenaId === 'ARENA_2_PANDORA');
  const isA3 = (curArena?.id === 'arena-3' || activeArenaId === 'ARENA_3' || activeArenaId === 'arena-3' || activeArenaId === 'ARENA_FOUNDRY');
  const hasRef = (typeof referenceY === 'number' && !isNaN(referenceY) && isFinite(referenceY));

  if (isA1) {
    const snapped = resolveArena1AirstrikeSurfaceY(x, hasRef ? referenceY : null);
    if (snapped !== null) return snapped;
    return curArena?.abyssDeathY ?? 3960;
  }

  let groundY = GROUND_Y || 960;
  if (isA2) {
    groundY = (typeof curArena?.acidSurge?.currentY === 'number')
      ? (curArena.acidSurge.currentY - 10)
      : (curArena?.hazardZoneY ?? 1440);
  } else if (isA3) {
    groundY = (typeof getRiverbankGroundY === 'function') ? getRiverbankGroundY(x) : 1200;
  }

  if (!hasRef) {
    const topPlat = findHighestPlatformAtXBelow(x, 80, groundY);
    return (topPlat !== null && topPlat < groundY) ? topPlat : groundY;
  }

  // 1. Szukaj pierwszej realnej platformy na lub ponizej kursora (surfaceY >= referenceY - 24)
  const directPlatY = findHighestPlatformAtXBelow(x, referenceY - 24, groundY);
  if (directPlatY !== null && directPlatY <= groundY) {
    return directPlatY;
  }

  // 2. Jesli pod X jest szczelina miedzy platformami nad przepascia, skanuj poziomo +-280 px krokiem 20 px
  for (let d = 20; d <= 280; d += 20) {
    for (let dir = -1; dir <= 1; dir += 2) {
      const probeY = findHighestPlatformAtXBelow(x + dir * d, referenceY - 60, groundY);
      if (probeY !== null && probeY <= groundY) {
        return probeY;
      }
    }
  }

  // 3. Gdy brak platformy pod spodem, rzutuj na realne dno areny (jesli jest ponizej kursora)
  if (groundY >= referenceY - 40) {
    return groundY;
  }
  return groundY;
}

// =============================================================================
// NALOT MOŹDZIERZOWY (MORTAR STRIKE)
// =============================================================================

/**
 * Uruchamia salwę 5 pocisków moździerzowych uderzających w wybrany sektor
 * @param {number} targetX - środek strefy uderzenia
 * @param {object} owner - podmiot wzywający nalot (gracz / bot)
 */
export function spawnMortarStrike(targetX, owner, options = {}) {
  const safeTargetX = (typeof targetX === 'number' && !isNaN(targetX)) ? targetX : 600;
  const hasTargetY = (typeof options.targetY === 'number' && !isNaN(options.targetY) && isFinite(options.targetY));
  const targetY = hasTargetY ? options.targetY : null;
  const shells = [];
  const offsets = Array.isArray(options.offsets) && options.offsets.length === 5
    ? options.offsets
    : Array.from({ length: 5 }, (_, i) => Math.round((i - 2) * 58 + (Math.random() - 0.5) * 45));

  const fromWarship = isArena3Active();
  const fromAirship = !fromWarship && isArena1Active();

  if (fromAirship) {
    const vtolOffsets = Array.isArray(options.offsets) && options.offsets.length >= 7 ? options.offsets : [];
    const strikeInfo = triggerArena1AirshipStrike(safeTargetX, [], vtolOffsets, owner, {
      targetY,
      fromFlare: !!options.fromFlare
    });
    activeMortarStrikes.push({
      owner,
      targetX: safeTargetX,
      targetY: strikeInfo?.targetY ?? targetY,
      isVtolAirstrike: true,
      fromFlare: !!options.fromFlare,
      age: 0,
      shells: [],
      created: Date.now()
    });

    if (owner && !owner.isBot && !owner.isRemote) {
      triggerCombatFeedBanner('KILL', '[NALOT VTOL] BOMBARDOWANIE RAKIETOWE W DRODZE...');
    }

    const isHost = (typeof window !== 'undefined' && typeof window.isMatchHost === 'function') ? window.isMatchHost() : true;
    if (!options.fromNetwork && owner && !owner.isRemote && (!owner.isBot || isHost)) {
      if (typeof window !== 'undefined' && typeof window.sendKillstreakEvent === 'function') {
        window.sendKillstreakEvent({
          subType: 'MORTAR_STRIKE',
          targetX: Math.round(safeTargetX),
          targetY: targetY !== null ? Math.round(targetY) : null,
          fromFlare: !!options.fromFlare,
          offsets
        }, owner);
      }
    }
    return;
  }

  const destYs = [];
  const arcs = [];

  for (let i = 0; i < 5; i++) {
    const destX = safeTargetX + offsets[i];
    const destY = getSurfaceY(destX, targetY);
    destYs.push(destY);
    if (fromWarship) {
      arcs.push(computeUnifiedShipMortarArc(destX, destY, globalCamera, i % 2));
    }
  }

  if (fromWarship) {
    triggerArena3ShipMortarSalvo(safeTargetX, offsets, arcs);
  }

  // Salwa 5 pocisków moździerzowych z płynnym przejęciem ze szczytu paraboli okrętu
  for (let i = 0; i < 5; i++) {
    const offsetX = offsets[i];
    const destX = safeTargetX + offsetX;
    const destY = destYs[i];
    const arc = fromWarship ? arcs[i] : null;
    const startY = arc ? arc.apexWorldY : ((globalCamera?.y || 0) - (340 + i * 30));
    const vx = arc ? arc.fallVx : (Math.random() - 0.5) * 1.5;
    const vy = arc ? arc.fallVyStart : (17 + Math.random() * 3);
    const gravity = arc ? arc.fallGravity : 0.12;
    const fallTicks = solveMortarFallTicks(startY, destY, vy, gravity);
    const startX = arc ? arc.apexWorldX : (destX - vx * fallTicks);
    const handoffTime = fromWarship
      ? (i * ARENA3_SHIP_MORTAR_STAGGER + ARENA3_SHIP_MORTAR_ASCENT)
      : (i * 0.38);

    shells.push({
      x: startX,
      y: startY,
      startY,
      destX,
      destY,
      vx,
      vy,
      gravity,
      angle: Math.atan2(vy, vx),
      handoffTime,
      hasVisibleApex: fromWarship,
      fromAirship: false,
      approachProg: 0,
      enteredSky: false,
      detonated: false,
      smokeTrail: []
    });
  }

  activeMortarStrikes.push({
    owner,
    targetX: safeTargetX,
    targetY,
    fromFlare: !!options.fromFlare,
    age: 0,
    shells,
    created: Date.now()
  });

  if (owner && !owner.isBot && !owner.isRemote) {
    triggerCombatFeedBanner('KILL', '[NALOT] SALWA MOŹDZIERZOWA W DRODZE...');
  }

  const isHost = (typeof window !== 'undefined' && typeof window.isMatchHost === 'function') ? window.isMatchHost() : true;
  if (!options.fromNetwork && owner && !owner.isRemote && (!owner.isBot || isHost)) {
    if (typeof window !== 'undefined' && typeof window.sendKillstreakEvent === 'function') {
      window.sendKillstreakEvent({
        subType: 'MORTAR_STRIKE',
        targetX: Math.round(safeTargetX),
        targetY: targetY !== null ? Math.round(targetY) : null,
        fromFlare: !!options.fromFlare,
        offsets
      }, owner);
    }
  }
}

/**
 * Aktualizacja trajektorii pocisków moździerzowych
 */
export function updateMortarStrikes(dt = (1 / 60), combatants = []) {
  const safeDt = (typeof dt === 'number' && dt > 0 && dt < 1) ? dt : (1 / 60);
  updateArena3ShipMortars(safeDt, globalCamera);

  for (let i = activeMortarStrikes.length - 1; i >= 0; i--) {
    const strike = activeMortarStrikes[i];
    if (strike.isVtolAirstrike) {
      if (!arena1AirshipCombatState.strike.active) {
        activeMortarStrikes.splice(i, 1);
      }
      continue;
    }
    strike.age = (strike.age || 0) + safeDt;
    let allDone = true;

    for (let s = 0; s < strike.shells.length; s++) {
      const shell = strike.shells[s];
      if (shell.detonated) continue;
      allDone = false;

      if (!shell.enteredSky) {
        if (strike.age < shell.handoffTime) {
          continue;
        }
        shell.enteredSky = true;
        if (!shell.hasVisibleApex) {
          const camTop = (globalCamera && typeof globalCamera.y === 'number') ? globalCamera.y : 0;
          shell.y = Math.min(shell.destY - 220, camTop - 25);
          const fallTicks = solveMortarFallTicks(shell.y, shell.destY, shell.vy, shell.gravity || 0);
          shell.x = shell.destX - shell.vx * fallTicks;
          shell.angle = Math.atan2(shell.vy, shell.vx);
        }
      }

      if (typeof shell.gravity === 'number' && shell.gravity > 0) {
        shell.vy += shell.gravity;
      }
      shell.x += shell.vx;
      shell.y += shell.vy;
      shell.angle = Math.atan2(shell.vy, shell.vx);

      if (shell.hasVisibleApex) {
        const fallSpan = Math.max(40, shell.destY - (shell.startY || 0));
        const fallFrac = clampVal((shell.y - (shell.startY || 0)) / fallSpan, 0, 1);
        shell.approachProg = Math.sqrt(fallFrac);
      }

      // Zapis punktów smugi dymnej tuż za ogonem bomby
      const tailX = shell.x - Math.cos(shell.angle) * 10;
      const tailY = shell.y - Math.sin(shell.angle) * 10;
      const trailR = shell.hasVisibleApex ? (2.1 + (shell.approachProg || 0) * 2.1) : 3.6;
      shell.smokeTrail.push({ x: tailX, y: tailY, alpha: 0.78, r: trailR });
      if (shell.smokeTrail.length > 26) shell.smokeTrail.shift();

      // Kolizja z realna powierzchnią ziemi / platformy (nigdy w pustym powietrzu!)
      const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
      const arenaBottom = (curArena?.height || 1600) + 120;
      if (shell.y > arenaBottom) {
        shell.detonated = true;
        continue;
      }
      if (shell.y >= shell.destY) {
        const liveSurfY = getSurfaceY(shell.x, shell.destY - 20);
        if (typeof liveSurfY === 'number' && liveSurfY > shell.destY + 32) {
          // Platforma pod celem zostala zniszczona lub minelismy krawedz — lecimy dalej do kolejnej kolizji!
          shell.destY = liveSurfY;
          continue;
        }
        shell.detonated = true;
        detonateGrenadeExplosion(
          shell.x,
          shell.destY,
          125,
          strike.owner,
          shell.destY,
          ARENA_PLATFORMS,
          null,
          combatants,
          null,
          'MORTAR'
        );

        triggerScreenShake(10);
        spawnGroundPuff(shell.x, shell.destY);
        spawnJetpackSparks(shell.x, shell.destY, 1, 14, ['#f97316', '#ef4444', '#facc15', '#ffffff'], 0, -3.2);
      }
    }

    // Wygasanie smug dymnych po detonacji
    for (const shell of strike.shells) {
      if (shell.detonated && shell.smokeTrail.length > 0) {
        for (const p of shell.smokeTrail) {
          p.alpha -= safeDt * 1.5;
          p.r += safeDt * 4.0;
        }
        shell.smokeTrail = shell.smokeTrail.filter(p => p.alpha > 0.05);
        if (shell.smokeTrail.length > 0) allDone = false;
      }
    }

    if (allDone) {
      activeMortarStrikes.splice(i, 1);
    }
  }
}

/**
 * Renderowanie pocisków moździerzowych i znaczników celów w świecie gry
 */
export function drawMortarStrikes(ctx, camera) {
  if (activeMortarStrikes.length === 0) return;

  ctx.save();

  for (const strike of activeMortarStrikes) {
    if (strike.isVtolAirstrike) continue;
    // 1. Czerwony celownik taktyczny na strefie uderzenia (zakotwiczony do targetY)
    const cx = strike.targetX;
    const cy = getSurfaceY(cx, strike.targetY);
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.012);

    ctx.strokeStyle = `rgba(239, 68, 68, ${0.4 + pulse * 0.4})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, 32 + pulse * 6, 0, Math.PI * 2);
    ctx.moveTo(cx - 44, cy); ctx.lineTo(cx + 44, cy);
    ctx.moveTo(cx, cy - 14); ctx.lineTo(cx, cy + 14);
    ctx.stroke();

    ctx.font = 'bold 9px monospace';
    ctx.fillStyle = '#ef4444';
    ctx.textAlign = 'center';
    ctx.fillText('[STREFA NALOTU]', cx, cy - 22);

    // 2. Rysowanie pocisków i ich smug dymnych
    for (const shell of strike.shells) {
      // Smuga dymna
      for (const smk of shell.smokeTrail) {
        ctx.fillStyle = `rgba(148, 163, 184, ${Math.max(0, smk.alpha * 0.45)})`;
        ctx.beginPath();
        ctx.arc(smk.x, smk.y, smk.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!shell.detonated && shell.enteredSky) {
        const bombScale = shell.hasVisibleApex
          ? (ARENA3_MORTAR_SCALE_APEX + (ARENA3_MORTAR_SCALE_IMPACT - ARENA3_MORTAR_SCALE_APEX) * (shell.approachProg || 0))
          : 1.05;
        drawMortarBombSprite(ctx, shell.x, shell.y, shell.angle ?? (Math.PI * 0.5), bombScale);
      }
    }
  }

  ctx.restore();
}

// =============================================================================
// DRON BOJOWY (ATTACK DRONE)
// =============================================================================

/**
 * Płynna interpolacja kątowa z obsługą zawijania wokół PI
 */
function lerpAngle(current, target, factor) {
  let diff = (target - current) % (Math.PI * 2);
  if (diff < -Math.PI) diff += Math.PI * 2;
  if (diff > Math.PI) diff -= Math.PI * 2;
  return current + diff * factor;
}

/**
 * Wypuszcza drona asystującego, który podąża za właścicielem i prowadzi ogień
 * @param {object} owner
 */
export function spawnAttackDrone(owner, options = {}) {
  if (!owner) return;

  // Usuwamy poprzedniego drona tego samego właściciela, jeśli istniał
  for (let i = activeAttackDrones.length - 1; i >= 0; i--) {
    if (activeAttackDrones[i].owner === owner) {
      activeAttackDrones.splice(i, 1);
    }
  }

  const facing = owner.facing || 1;
  const shipDelivery = isArena3ActiveForDrones();
  const vtolInbound = !shipDelivery && isArena1Active() && !options.skipVtolInbound;
  const drone = {
    owner,
    x: owner.x - facing * 38,
    y: owner.y - 72,
    vx: 0,
    vy: 0,
    ax: 0,
    ay: 0,
    z: 1.0,
    scale: 1.0,
    flightPhase: 'ESCORT',
    life: 25.0,
    totalLife: 25.0,
    rotorAngle: 0,
    tilt: 0,
    tiltAngle: 0,
    tiltVel: 0,
    targetTilt: 0,
    thrustLevel: 0.25,
    aimAngle: facing > 0 ? 0.1 : (Math.PI - 0.1),
    gunRecoil: 0,
    fireCooldown: 0.45,
    lockedTarget: null,
    facing: facing,
    muzzleFlashTimer: 0,
    shells: [],
    inboundTrail: [],
    bayFlash: null,
    awaitingShipArrival: shipDelivery,
    leaving: false
  };
  if (vtolInbound) {
    const cam = (typeof window !== 'undefined' && window.camera) ? window.camera : globalCamera;
    const bayPos = getAirshipAnchorWorldPos(ARENA_1_AIRSHIP_ANCHORS.cargoBay, cam);
    const startX = (bayPos && Number.isFinite(bayPos.x)) ? bayPos.x : (arena1AirshipState.x || 1850);
    const startY = (bayPos && Number.isFinite(bayPos.y)) ? bayPos.y : ((arena1AirshipState.y || 740) + 28);
    const startZ = (typeof arena1AirshipState.depth === 'number' && Number.isFinite(arena1AirshipState.depth))
      ? arena1AirshipState.depth
      : 0.72;
    initDroneVtolInboundState(drone, owner, startX, startY, startZ);
  } else {
    initDroneFlightState(drone, owner);
  }
  activeAttackDrones.push(drone);

  if (shipDelivery) {
    spawnShipDroneTransport({
      cargoType: 'NONE',
      showTurret: true,
      approachDuration: 0.92,
      arcLift: 120,
      returnOnArrive: false,
      owner,
      getTargetPos: () => (!owner || owner.isDead)
        ? null
        : { x: owner.x - (owner.facing || 1) * 38, y: owner.y - 72 },
      onArrive: (tr) => {
        drone.awaitingShipArrival = false;
        drone.x = tr.x;
        drone.y = tr.y;
        drone.facing = owner.facing || tr.facing || 1;
        initDroneFlightState(drone, owner);
        drone.aimAngle = drone.facing > 0 ? 0.1 : (Math.PI - 0.1);
      }
    });
  }

  if (!owner.isBot && !owner.isRemote) {
    triggerCombatFeedBanner(
      'KILL',
      shipDelivery
        ? '[DRON] DRON BOJOWY WYLATUJE Z OKRĘTU - WSPARCIE 25S'
        : (vtolInbound
          ? '[DRON] DRON BOJOWY WYLATUJE Z VTOL-A - DOLOT 3-4S (WSPARCIE 25S)'
          : '[DRON] DRON BOJOWY W POZYCJI - WSPARCIE 25S')
    );
  }

  const isHost = (typeof window !== 'undefined' && typeof window.isMatchHost === 'function') ? window.isMatchHost() : true;
  if (!options.fromNetwork && !owner.isRemote && (!owner.isBot || isHost)) {
    if (typeof window !== 'undefined' && typeof window.sendKillstreakEvent === 'function') {
      window.sendKillstreakEvent({ subType: 'ATTACK_DRONE' }, owner);
    }
  }
}

/**
 * Aktualizacja pozycji drona, fizyki lotu, wyszukiwania wrogów i prowadzenia ognia
 */
export function updateAttackDrones(dt = (1 / 60), combatants = []) {
  const safeDt = (typeof dt === 'number' && dt > 0 && dt < 1) ? dt : (1 / 60);

  for (let i = activeAttackDrones.length - 1; i >= 0; i--) {
    const drone = activeAttackDrones[i];
    const owner = drone.owner;

    if (!owner || owner.isDead) {
      activeAttackDrones.splice(i, 1);
      continue;
    }

    if (drone.awaitingShipArrival) {
      continue;
    }

    if (drone.flightPhase === 'INBOUND') {
      drone.rotorAngle += safeDt * (52 + (drone.thrustLevel || 0.7) * 32);
      const arrived = stepDroneInboundFlight(drone, owner, safeDt);
      drone.lockedTarget = null;
      if (arrived) {
        drone.fireCooldown = Math.max(drone.fireCooldown || 0, 0.12);
      }
      continue;
    }

    if (Array.isArray(drone.inboundTrail) && drone.inboundTrail.length > 0) {
      for (let tIdx = drone.inboundTrail.length - 1; tIdx >= 0; tIdx--) {
        drone.inboundTrail[tIdx].life -= safeDt;
        if (drone.inboundTrail[tIdx].life <= 0) {
          drone.inboundTrail.splice(tIdx, 1);
        }
      }
    }
    if (drone.bayFlash && drone.bayFlash.timer > 0) {
      drone.bayFlash.timer = Math.max(0, drone.bayFlash.timer - safeDt);
    }

    drone.life -= safeDt;
    if (drone.life <= 0) {
      activeAttackDrones.splice(i, 1);
      continue;
    }

    // Ostatnie 1.8 sekundy - odlot z powrotem na okręt (Arena 3) lub w górę ekranu
    if (drone.life < 1.8 && !drone.leaving) {
      drone.leaving = true;
      if (isArena3ActiveForDrones()) {
        spawnShipDroneTransport({
          cargoType: 'NONE',
          showTurret: true,
          startPhase: 'RETURN',
          initialX: drone.x,
          initialY: drone.y,
          initialFacing: drone.facing,
          returnDuration: 1.05,
          arcLift: 130,
          owner
        });
        activeAttackDrones.splice(i, 1);
        continue;
      }
    }

    drone.rotorAngle += safeDt * (46 + (drone.thrustLevel || 0.25) * 26);
    if (drone.muzzleFlashTimer > 0) drone.muzzleFlashTimer -= safeDt;
    if (drone.gunRecoil > 0) drone.gunRecoil = Math.max(0, drone.gunRecoil - safeDt * 22);

    // Aktualizacja wyrzuconych łusek mosiężnych
    if (drone.shells && drone.shells.length > 0) {
      for (let sIdx = drone.shells.length - 1; sIdx >= 0; sIdx--) {
        const s = drone.shells[sIdx];
        s.x += s.vx * safeDt;
        s.y += s.vy * safeDt;
        s.vy += 450 * safeDt; // grawitacja
        s.rot += s.vRot * safeDt;
        s.life -= safeDt;
        if (s.life <= 0) {
          drone.shells.splice(sIdx, 1);
        }
      }
    }

    // Fizyka lotu drona podczas odlotu
    if (drone.leaving) {
      drone.vy -= 420 * safeDt;
      drone.vx += (drone.facing * 180) * safeDt;
      drone.x += drone.vx * safeDt;
      drone.y += drone.vy * safeDt;
      drone.tilt += (drone.facing * 0.35 - drone.tilt) * Math.min(1, safeDt * 7.5);
      drone.tiltAngle = drone.tilt;
      drone.thrustLevel = 1.0;
      continue;
    }

    // Fizyka 2. rzedu (sprezyna + tlumienie + bezwladnosc + histereza strony + omijanie skal)
    stepDroneFlightPhysics(drone, owner, safeDt);

    // Skanowanie w poszukiwaniu najbliższego wroga (bez alokacji tablicy)
    let nearestEnemy = null;
    let nearestDist = 540;
    const isFFA = (typeof window !== 'undefined' && window.deathmatchState?.mode === 'FFA');

    if (Array.isArray(combatants)) {
      for (let tIdx = 0; tIdx < combatants.length; tIdx++) {
        const c = combatants[tIdx];
        if (!c || c === owner || c.isDead || c.active === false) continue;
        // Nie strzelaj do sojuszników z tej samej drużyny
        if (!isFFA && !c.isZombie && owner.team && c.team && owner.team === c.team) continue;

        const d = Math.hypot((c.x + c.w / 2) - drone.x, (c.y + c.h / 2) - drone.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearestEnemy = c;
        }
      }
    }

    drone.lockedTarget = nearestEnemy;

    // Wyznaczenie pozycji wieżyczki w koordynatach świata
    const turretWorldX = drone.x + Math.cos(drone.tilt) * (drone.facing * 6) - Math.sin(drone.tilt) * 5;
    const turretWorldY = drone.y + Math.sin(drone.tilt) * (drone.facing * 6) + Math.cos(drone.tilt) * 5;

    // Obrót wieżyczki
    if (nearestEnemy) {
      drone.facing = (nearestEnemy.x + nearestEnemy.w / 2 >= drone.x) ? 1 : -1;
      const tx = nearestEnemy.x + nearestEnemy.w / 2;
      const ty = nearestEnemy.y + nearestEnemy.h * 0.45;
      const targetAngle = Math.atan2(ty - turretWorldY, tx - turretWorldX);
      drone.aimAngle = lerpAngle(drone.aimAngle, targetAngle, 0.22);
    } else {
      drone.facing = owner.facing || 1;
      const baseAngle = (drone.facing > 0) ? 0.08 : (Math.PI - 0.08);
      const sweep = Math.sin(drone.life * 2.6) * 0.35;
      drone.aimAngle = lerpAngle(drone.aimAngle, baseAngle + sweep, 0.12);
    }

    // Prowadzenie ognia w kierunku namierzonego celu (wylacznie po pelnym wyjsciu na 1. plan)
    if ((drone.z ?? 1.0) < DRONE_INBOUND_CONFIG.fireUnlockZ) {
      continue;
    }
    if (drone.fireCooldown > 0) {
      drone.fireCooldown -= safeDt;
    } else if (nearestEnemy) {
      drone.fireCooldown = 0.50;
      drone.muzzleFlashTimer = 0.09;
      drone.gunRecoil = 4.5;

      const aimDirX = Math.cos(drone.aimAngle);
      const aimDirY = Math.sin(drone.aimAngle);

      // Fizyczny odrzut kadluba drona przeciwny do kierunku strzalu
      applyDroneRecoilImpulse(drone, aimDirX, aimDirY, 1.0);
      const muzzleX = turretWorldX + aimDirX * 13;
      const muzzleY = turretWorldY + aimDirY * 13;
      const spd = 28;

      // Wyrzut łuski nabojowej w górę i w tył
      if (drone.shells.length < 16) {
        drone.shells.push({
          x: turretWorldX - aimDirX * 2,
          y: turretWorldY + 3,
          vx: -aimDirX * 45 + (Math.random() - 0.5) * 20,
          vy: -65 - Math.random() * 35,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 25,
          life: 0.75,
          maxLife: 0.75
        });
      }

      // Wystrzelenie pocisku smugowego z lufy drona
      if (Array.isArray(bullets)) {
        bullets.push({
          x: muzzleX,
          y: muzzleY,
          prevX: muzzleX,
          prevY: muzzleY,
          originX: muzzleX,
          originY: muzzleY,
          weaponId: 'DRONE_CANNON',
          vx: aimDirX * spd,
          vy: aimDirY * spd,
          damage: 11,
          ballPush: 0.15,
          bodyPush: 0.04,
          ragdollPushMult: 1.2,
          color: '#00e5ff',
          shooter: owner,
          life: 60,
          isSniper: false
        });
      }
    }
  }
}

function fillDroneDrawOpts(drone, x, y, scale, thrustLevel) {
  _droneDrawOpts.x = x;
  _droneDrawOpts.y = y;
  _droneDrawOpts.scale = scale;
  _droneDrawOpts.facing = drone.facing || 1;
  _droneDrawOpts.tilt = drone.tilt || 0;
  _droneDrawOpts.rotorAngle = drone.rotorAngle;
  _droneDrawOpts.aimAngle = drone.aimAngle;
  _droneDrawOpts.gunRecoil = drone.gunRecoil || 0;
  _droneDrawOpts.muzzleFlashTimer = drone.muzzleFlashTimer || 0;
  _droneDrawOpts.lockedTarget = drone.lockedTarget;
  _droneDrawOpts.life = drone.life;
  _droneDrawOpts.totalLife = drone.totalLife || 25;
  _droneDrawOpts.leaving = drone.leaving;
  _droneDrawOpts.thrustLevel = thrustLevel;
  _droneDrawOpts.cargoType = 'NONE';
  _droneDrawOpts.showTurret = true;
  return _droneDrawOpts;
}

/**
 * Renderuje wylot drona z VTOL-a i smugę dolotu w warstwie tla (z < 0.90, ZA gorami ARENA_1).
 * 100% GPU-safe (brak clip/pattern/gradient/shadowBlur/filter/gCO, save === restore).
 */
export function drawAttackDronesBackdrop(ctx, camera) {
  if (!ctx || activeAttackDrones.length === 0) return;

  const fgZ = DRONE_INBOUND_CONFIG.fgLayerZ;
  let hasWork = false;
  for (let i = 0; i < activeAttackDrones.length; i++) {
    const d = activeAttackDrones[i];
    if ((d.bayFlash && d.bayFlash.timer > 0) || (!d.awaitingShipArrival && (d.z ?? 1.0) < fgZ)) {
      hasWork = true;
      break;
    }
  }
  if (!hasWork) return;

  const metrics = arena1AirshipState.lastDrawMetrics;
  const cam = camera || globalCamera;
  const zoom = (cam && cam.zoom) ? cam.zoom : (metrics ? (metrics.zoom || 1) : 1);
  const camX = (cam && typeof cam.x === 'number') ? cam.x : (metrics ? (metrics.camX || 0) : 0);
  const camY = (cam && typeof cam.y === 'number') ? cam.y : (metrics ? (metrics.camY || 0) : 0);

  ctx.save();
  try {
    for (let i = 0; i < activeAttackDrones.length; i++) {
      const drone = activeAttackDrones[i];

      if (drone.bayFlash && drone.bayFlash.timer > 0) {
        const bf = drone.bayFlash;
        const frac = clampVal(bf.timer / Math.max(0.01, bf.maxTimer || 0.34), 0, 1);
        const fx = (bf.x - camX) * zoom;
        const fy = (bf.y - camY) * zoom;
        const rBase = (6 + (1 - frac) * 14) * zoom;

        ctx.globalAlpha = frac * 0.42;
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(fx, fy, rBase, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = frac * 0.85;
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.arc(fx, fy, rBase * 0.42, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = Math.max(1, 1.4 * zoom);
        ctx.beginPath();
        for (let s = 0; s < 4; s++) {
          const ang = -0.8 + s * 0.53;
          const spLen = rBase * (0.85 + (1 - frac) * 0.65);
          ctx.moveTo(fx, fy);
          ctx.lineTo(fx + Math.sin(ang) * spLen, fy + Math.cos(ang) * spLen);
        }
        ctx.stroke();
      }

      if (drone.awaitingShipArrival || (drone.z ?? 1.0) >= fgZ) continue;

      if (Array.isArray(drone.inboundTrail) && drone.inboundTrail.length > 0) {
        for (let tIdx = 0; tIdx < drone.inboundTrail.length; tIdx++) {
          const pt = drone.inboundTrail[tIdx];
          if ((pt.z ?? drone.z) >= fgZ) continue;
          const alpha = clampVal((pt.life / Math.max(0.01, pt.maxLife)) * 0.48, 0, 0.55);
          if (alpha <= 0.02) continue;
          const tx = (pt.x - camX) * zoom;
          const ty = (pt.y - camY) * zoom;
          const rad = Math.max(1.2, 3.2 * (pt.scale || drone.scale || 0.45) * zoom);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = (tIdx % 2 === 0) ? '#38bdf8' : '#e0f2fe';
          ctx.beginPath();
          ctx.arc(tx, ty, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const sx = (drone.x - camX) * zoom;
      const sy = (drone.y - camY) * zoom;
      const drawScale = (drone.scale || 0.42) * zoom;
      ctx.globalAlpha = clampVal(0.74 + 0.24 * (((drone.z ?? 0.72) - 0.68) / 0.22), 0.72, 0.96);
      drawDroneBody(ctx, fillDroneDrawOpts(drone, sx, sy, drawScale, drone.thrustLevel || 0.7));
    }
  } finally {
    ctx.restore();
  }
}

registerArena1BackdropDroneDrawer(drawAttackDronesBackdrop);

/**
 * Renderowanie drona bojowego, wirników, wieżyczki, laserów i efektów taktycznych
 */
export function drawAttackDrones(ctx, camera) {
  if (activeAttackDrones.length === 0) return;
  const fgZ = DRONE_INBOUND_CONFIG.fgLayerZ;
  let hasFg = false;
  for (let i = 0; i < activeAttackDrones.length; i++) {
    const d = activeAttackDrones[i];
    if (!d.awaitingShipArrival && (d.z ?? 1.0) >= fgZ) {
      hasFg = true;
      break;
    }
  }
  if (!hasFg) return;

  ctx.save();
  try {
    for (let i = 0; i < activeAttackDrones.length; i++) {
      const drone = activeAttackDrones[i];
      if (drone.awaitingShipArrival || (drone.z ?? 1.0) < fgZ) continue;
      const dx = drone.x;
      const dy = drone.y;
      const facing = drone.facing || 1;
      const tilt = drone.tilt || 0;
      const thrustLevel = drone.leaving ? 1.0 : (drone.thrustLevel || 0.25);
      const droneScale = drone.scale ?? 1.0;

      if (Array.isArray(drone.inboundTrail) && drone.inboundTrail.length > 0) {
        for (let tIdx = 0; tIdx < drone.inboundTrail.length; tIdx++) {
          const pt = drone.inboundTrail[tIdx];
          if ((pt.z ?? 1.0) < fgZ) continue;
          const alpha = clampVal((pt.life / Math.max(0.01, pt.maxLife)) * 0.46, 0, 0.50);
          if (alpha <= 0.02) continue;
          ctx.globalAlpha = alpha;
          ctx.fillStyle = (tIdx % 2 === 0) ? '#38bdf8' : '#e0f2fe';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, Math.max(1.4, 3.4 * (pt.scale || droneScale)), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1.0;
      }

      const cosTilt = Math.cos(tilt);
      const sinTilt = Math.sin(tilt);

      // -------------------------------------------------------------------------
      // 1. ŁUSKI NABOJOWE (Wyrzucane mosiężne łuski w przestrzeni świata)
      // -------------------------------------------------------------------------
      if (drone.shells && drone.shells.length > 0) {
        for (let sIdx = 0; sIdx < drone.shells.length; sIdx++) {
          const s = drone.shells[sIdx];
          const alpha = Math.max(0, s.life / s.maxLife);
          ctx.save();
          try {
            ctx.translate(s.x, s.y);
            ctx.rotate(s.rot);
            ctx.globalAlpha = alpha;
            ctx.fillStyle = '#fbbf24';
            ctx.fillRect(-2, -0.9, 4, 1.8);
            ctx.fillStyle = '#b45309';
            ctx.fillRect(-2, -0.9, 0.9, 1.8);
          } finally {
            ctx.restore();
          }
        }
      }

      // -------------------------------------------------------------------------
      // 2. FALE POWIETRZA / PRZEPŁYW DÓŁ (DOWNWASH TURBULENCE - REAKTYWNE NA CIĄG)
      // -------------------------------------------------------------------------
      const rotorOffsetL = -23;
      const rotorOffsetR = 23;
      const rotLY = dy - sinTilt * rotorOffsetL;
      const rotLX = dx + cosTilt * rotorOffsetL;
      const rotRY = dy - sinTilt * rotorOffsetR;
      const rotRX = dx + cosTilt * rotorOffsetR;

      const wavePhase = (drone.rotorAngle * 0.4) % 1;
      const waveDist = 8 + wavePhase * (12 + thrustLevel * 8);
      const waveAlpha = (1 - wavePhase) * (0.16 + thrustLevel * 0.18);
      const waveRadiusX = 9 + thrustLevel * 4.2;
      ctx.strokeStyle = `rgba(255, 255, 255, ${waveAlpha.toFixed(3)})`;
      ctx.lineWidth = 1.0;
      // Fale pod lewym wirnikiem
      ctx.beginPath();
      ctx.ellipse(rotLX, rotLY + waveDist, waveRadiusX, 2.5, 0, 0, Math.PI);
      ctx.stroke();
      // Fale pod prawym wirnikiem
      ctx.beginPath();
      ctx.ellipse(rotRX, rotRY + waveDist, waveRadiusX, 2.5, 0, 0, Math.PI);
      ctx.stroke();

      // -------------------------------------------------------------------------
      // 3. RAMKI NAMIERZANIA CELU (bez promieni laserowych)
      // -------------------------------------------------------------------------
      if (drone.lockedTarget) {
        const target = drone.lockedTarget;
        const tx = target.x + target.w / 2;
        const ty = target.y + target.h * 0.45;

        // Taktyczna ramka namierzania [LOCK // AUTO] wokół celu
        const bx = target.x - 4;
        const by = target.y - 4;
        const bw = target.w + 8;
        const bh = target.h + 8;
        const bracketLen = 6;

        ctx.strokeStyle = '#00e5ff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        // Górny-lewy
        ctx.moveTo(bx, by + bracketLen); ctx.lineTo(bx, by); ctx.lineTo(bx + bracketLen, by);
        // Górny-prawy
        ctx.moveTo(bx + bw - bracketLen, by); ctx.lineTo(bx + bw, by); ctx.lineTo(bx + bw, by + bracketLen);
        // Dolny-lewy
        ctx.moveTo(bx, by + bh - bracketLen); ctx.lineTo(bx, by + bh); ctx.lineTo(bx + bracketLen, by + bh);
        // Dolny-prawy
        ctx.moveTo(bx + bw - bracketLen, by + bh); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx + bw, by + bh - bracketLen);
        ctx.stroke();

        // Etykieta namierzenia wroga
        ctx.font = '700 8px monospace';
        ctx.fillStyle = '#00e5ff';
        ctx.fillText('[LOCK // AUTO]', bx, by - 3);
        const distMeters = Math.round(Math.hypot(tx - dx, ty - dy) * 0.1);
        ctx.fillText(`${distMeters}M`, bx + bw - 16, by - 3);
      }

      // -------------------------------------------------------------------------
      // 4. WSPÓLNY MODEL KADŁUBA DRONA I WIEŻYCZKI (DRONEMODEL.JS, ZERO ALOKACJI)
      // -------------------------------------------------------------------------
      drawDroneBody(ctx, fillDroneDrawOpts(drone, dx, dy, droneScale, thrustLevel));
    }
  } finally {
    ctx.restore();
  }
}
