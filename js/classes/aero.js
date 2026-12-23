// =========================================================================
// KLASA LEKKA: RAPTOR - Zwiadowca / Lotnik
// Specjalnosc: Plecak odrzutowy (Jetpack), Ignition Snap, Fall-Arrest,
//              Counter-Thrust oraz Air Juke (Opcja B - lewy drazek / PC).
// =========================================================================

import { CONFIG } from '../config.js';
import { triggerScreenShake, spawnJetpackSparks, spawnJetpackGroundWash } from '../world.js';
import { getJetpackFlamePalette } from '../player/jetpack.js';
import { getJetpackNozzlePos } from '../player/limbs/equipment.js';
import { playSound } from '../audio/index.js';
import { triggerSquash, PLAYER_FEEDBACK_CONFIG } from '../player/feedback.js';
import {
  resolveEntityCosmetics,
  emitWingFlightBurst,
  emitWingGroundWash
} from '../player/renderer/legendaryCosmetics.js';

const AFTERIMAGE_POOL_SIZE = 6;
export const RAPTOR_JUKE_FUEL_COST = 28;
export const RAPTOR_JUKE_DURATION = 10;
export const RAPTOR_JUKE_COOLDOWN = 36;
export const RAPTOR_JUKE_SPEED = 15.2;
export const RAPTOR_JUKE_DECAY = 0.945;

export function hasJetpackEquipped(player) {
  if (!player || player.isZombie) return false;
  if (player.equipment && typeof player.equipment === 'object' && typeof player.equipment.jetpack === 'boolean') {
    return player.equipment.jetpack !== false;
  }
  return player.hasJetpack !== false;
}

export function isRaptorPlayer(player) {
  return hasJetpackEquipped(player);
}

export function ensureRaptorFlightState(player) {
  if (!player) return null;
  if (!player.raptorFlight) {
    const afterimagePoints = new Array(AFTERIMAGE_POOL_SIZE);
    for (let i = 0; i < AFTERIMAGE_POOL_SIZE; i++) {
      afterimagePoints[i] = { x: 0, y: 0, tilt: 0, alpha: 0, dirX: 0, dirY: 0 };
    }
    player.raptorFlight = {
      wasJetpacking: false,
      ignitionTimer: 0,
      ignitionCooldown: 0,
      jukeTimer: 0,
      jukeMaxTimer: RAPTOR_JUKE_DURATION,
      jukeCooldown: 0,
      jukeDirX: 0,
      jukeDirY: 0,
      jukeSpeed: 0,
      nozzleAngleOffset: 0,
      isBraking: false,
      horizControlledThisFrame: false,
      afterimagePoints,
      afterimageWriteIdx: 0,

      // PC (Shift edge)
      prevKeyShift: false
    };
  }
  return player.raptorFlight;
}

export function resetRaptorFlightRuntime(player) {
  if (!player || !player.raptorFlight) return;
  const rf = player.raptorFlight;
  rf.wasJetpacking = false;
  rf.ignitionTimer = 0;
  rf.jukeTimer = 0;
  rf.jukeSpeed = 0;
  rf.nozzleAngleOffset = 0;
  rf.isBraking = false;
  rf.horizControlledThisFrame = false;
  if (Array.isArray(rf.afterimagePoints)) {
    for (let i = 0; i < rf.afterimagePoints.length; i++) {
      rf.afterimagePoints[i].alpha = 0;
    }
  }
}

function getRaptorFlameColors(player, isHost = true) {
  const customFlame = player?.customVisuals?.jetpackColor || (isHost ? '#00e5ff' : '#f97316');
  return getJetpackFlamePalette(customFlame).particles;
}

function findNearestFloorBelow(player, maxDist = 95, platforms = null, getSurfaceYFn = null) {
  if (!player) return null;
  const cx = player.x + (player.w || 24) * 0.5;
  const feetY = player.y + (player.h || 70);
  let bestFloor = Infinity;

  if (typeof player.currentGroundY === 'number' && player.currentGroundY >= feetY - 6) {
    bestFloor = Math.min(bestFloor, player.currentGroundY);
  }
  if (typeof player.groundY === 'number' && player.groundY >= feetY - 6) {
    bestFloor = Math.min(bestFloor, player.groundY);
  }
  if (Array.isArray(platforms)) {
    for (let i = 0; i < platforms.length; i++) {
      const plat = platforms[i];
      if (!plat || plat.isWall || plat.solid === false) continue;
      const px = plat.x ?? 0;
      const pw = plat.w ?? 0;
      if (cx < px - 8 || cx > px + pw + 8) continue;
      const useSurfaceFn = (plat.isClosedPolygon || plat.isSlope || (Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2)) && typeof getSurfaceYFn === 'function';
      const surfY = useSurfaceFn
        ? getSurfaceYFn(plat, cx, player.groundY || 1000)
        : ((typeof plat.y === 'number')
          ? plat.y
          : (typeof getSurfaceYFn === 'function' ? getSurfaceYFn(plat, cx, player.groundY || 1000) : Infinity));
      if (Number.isFinite(surfY) && surfY >= feetY - 6 && surfY < bestFloor) {
        bestFloor = surfY;
      }
    }
  }

  if (!Number.isFinite(bestFloor)) return null;
  const dist = bestFloor - feetY;
  return (dist >= -6 && dist < maxDist) ? bestFloor : null;
}

export function triggerRaptorAirJuke(player, dirX, dirY, isHost = true) {
  if (!isRaptorPlayer(player)) return false;
  if (player.isDead || player.isAcidDying || player.isCrouching || player.isProne || player.isRolling) return false;
  if ((player.staggerTimer || 0) > 0) return false;

  const rf = ensureRaptorFlightState(player);
  if (!rf || rf.jukeCooldown > 0 || rf.jukeTimer > 0) return false;
  if ((player.jetFuel || 0) < RAPTOR_JUKE_FUEL_COST) return false;

  let dx = Number.isFinite(dirX) ? dirX : (player.facing || 1);
  let dy = Number.isFinite(dirY) ? dirY : -0.14;
  const len = Math.hypot(dx, dy);
  if (len < 0.001) {
    dx = (player.facing || 1);
    dy = -0.14;
    const fLen = Math.hypot(dx, dy);
    dx /= fLen;
    dy /= fLen;
  } else {
    dx /= len;
    dy /= len;
  }

  player.jetFuel = Math.max(0, (player.jetFuel || 0) - RAPTOR_JUKE_FUEL_COST);

  rf.jukeTimer = RAPTOR_JUKE_DURATION;
  rf.jukeMaxTimer = RAPTOR_JUKE_DURATION;
  rf.jukeCooldown = RAPTOR_JUKE_COOLDOWN;
  rf.jukeDirX = dx;
  rf.jukeDirY = dy;
  rf.jukeSpeed = RAPTOR_JUKE_SPEED;
  rf.isBraking = false;
  rf.nozzleAngleOffset = Math.max(-0.75, Math.min(0.75, -dx * 0.68));

  player.vx = dx * RAPTOR_JUKE_SPEED;
  player.airVx = player.vx;
  player.vy = dy * RAPTOR_JUKE_SPEED;
  player.isJumping = true;
  player.onGround = false;
  triggerSquash(player, PLAYER_FEEDBACK_CONFIG.AIR_JUKE_STRETCH);

  const isLocalHuman = !player.isBot && !player.isRemote;
  triggerScreenShake(isLocalHuman ? 3.8 : 0.6);

  const nozzle = getJetpackNozzlePos(player);
  const wingSkin = resolveEntityCosmetics(player).jetpackSkin;
  const exhaustAngle = Math.atan2(-dy, -dx);
  const floorY = findNearestFloorBelow(player, 95);
  if (wingSkin) {
    emitWingFlightBurst(player, wingSkin, 'juke', exhaustAngle);
    if (floorY !== null) {
      emitWingGroundWash(player.x + (player.w || 24) * 0.5, floorY, wingSkin, 1.45);
    }
  } else {
    const colors = getRaptorFlameColors(player, isHost);
    spawnJetpackSparks(nozzle.x, nozzle.y, player.facing || 1, 18, colors, player.vx, player.vy, exhaustAngle, null, true);
    if (floorY !== null) {
      spawnJetpackGroundWash(player.x + (player.w || 24) * 0.5, floorY, 1.45, colors);
    }
  }

  const cx = player.x + (player.w || 24) * 0.5;
  const cy = player.y + (player.h || 70) * 0.5;
  playSound('rocket_boots_dash', { x: cx, y: cy, pitch: 1.24, gainScale: 0.95 });

  return true;
}

export function triggerRaptorButtonJuke(player, leftStick = null, isHost = true) {
  if (!isRaptorPlayer(player)) return false;
  const isAirborne = (!player.onGround || player.isJumping || Math.abs(player.vy || 0) > 0.5);
  if (!isAirborne) return false;
  if (player.isDead || player.isAcidDying || player.isRolling) return false;
  if ((player.staggerTimer || 0) > 0) return false;

  const rf = ensureRaptorFlightState(player);
  if (!rf || rf.jukeCooldown > 0 || rf.jukeTimer > 0) return false;
  if ((player.jetFuel || 0) < RAPTOR_JUKE_FUEL_COST) return false;

  let dirX = player.facing || 1;
  let dirY = -0.14;
  if (leftStick && leftStick.active) {
    const ax = leftStick.axisX || 0;
    const ay = leftStick.axisY || 0;
    const mag = Math.hypot(ax, ay);
    if (mag >= 0.22) {
      dirX = ax / mag;
      dirY = ay / mag;
    }
  }

  return triggerRaptorAirJuke(player, dirX, dirY, isHost);
}

export function updateRaptorAirJukeInput(player, keys, leftStick, isAirborne, nowMs = Date.now(), isHost = true) {
  if (!isRaptorPlayer(player)) return false;
  const rf = ensureRaptorFlightState(player);
  if (!rf) return false;

  const keyShift = !!(keys && (keys.shift || keys.ShiftLeft || keys.ShiftRight));
  const shiftEdge = keyShift && !rf.prevKeyShift;
  rf.prevKeyShift = keyShift;

  const canJuke = isAirborne
    && !player.isDead
    && !player.isAcidDying
    && !player.isCrouching
    && !player.isProne
    && !player.isRolling
    && (player.staggerTimer || 0) <= 0
    && rf.jukeCooldown <= 0
    && rf.jukeTimer <= 0
    && (player.jetFuel || 0) >= RAPTOR_JUKE_FUEL_COST;

  if (!canJuke || !shiftEdge) {
    return false;
  }

  // PC (klawiatura): czyste wcisniecie Shift + 8-kierunkowy wektor z W/A/S/D (strzalek)
  const dx = ((keys?.right || keys?.KeyD) ? 1 : 0) - ((keys?.left || keys?.KeyA) ? 1 : 0);
  const dy = ((keys?.down || keys?.KeyS) ? 1 : 0) - ((keys?.up || keys?.KeyW) ? 1 : 0);
  if (dx === 0 && dy === 0) {
    return triggerRaptorAirJuke(player, player.facing || 1, -0.14, isHost);
  }
  return triggerRaptorAirJuke(player, dx, dy, isHost);
}

export function applyRaptorJetpackThrust(player, opts = {}) {
  if (!isRaptorPlayer(player)) return;
  const rf = ensureRaptorFlightState(player);
  if (!rf) return;

  const {
    isFlightActive = false,
    isTouchFlight = false,
    isKeyFlight = false,
    isStickRaised = false,
    keys = null,
    leftStick = null,
    activeArenaId = 'ARENA_2',
    camera = null,
    isTouchDevice = false,
    rightStick = null,
    isHost = true,
    platforms = null,
    getPlatformSurfaceY = null
  } = opts;

  if (player.isTurboFlying && !player.isRolling) {
    return;
  }

  if (!isFlightActive || player.isRolling) {
    if (player.isRolling) {
      player.isJetpacking = false;
      player.jetpackPower = 0;
      rf.ignitionTimer = 0;
    }
    rf.wasJetpacking = false;
    rf.isBraking = false;
    rf.horizControlledThisFrame = false;
    return;
  }

  player.isJetpacking = true;

  const myJetColors = getRaptorFlameColors(player, isHost);
  const nozzlePre = getJetpackNozzlePos(player);
  const wingSkin = resolveEntityCosmetics(player).jetpackSkin;

  // Ignition Snap (zryw zaplonu przez pierwsze 6 klatek po odpaleniu ciagu)
  if (!rf.wasJetpacking && rf.ignitionCooldown <= 0) {
    rf.ignitionTimer = 6;
    rf.ignitionCooldown = 28;
    triggerSquash(player, PLAYER_FEEDBACK_CONFIG.JETPACK_IGNITE_STRETCH);
    const cx = player.x + (player.w || 24) * 0.5;
    const cy = player.y + (player.h || 70) * 0.5;
    const floorY = findNearestFloorBelow(player, 95, platforms, getPlatformSurfaceY);
    if (wingSkin) {
      emitWingFlightBurst(player, wingSkin, 'ignite', nozzlePre.angle);
      if (floorY !== null) {
        emitWingGroundWash(cx, floorY, wingSkin, 1.25);
      }
    } else {
      spawnJetpackSparks(nozzlePre.x, nozzlePre.y, player.facing || 1, 8, myJetColors, player.vx, player.vy, nozzlePre.angle, null, true);
      if (floorY !== null) {
        spawnJetpackGroundWash(cx, floorY, 1.25, myJetColors);
      }
    }
    playSound('rocket_boots_dash', { x: cx, y: cy, pitch: 1.48, gainScale: 0.32, cooldownMs: 260 });
  }
  rf.wasJetpacking = true;

  const curArenaId = activeArenaId || (typeof window !== 'undefined' ? window.activeArenaId : 'ARENA_2');
  const isA5Flight = (curArenaId === 'ARENA_5' || curArenaId === 'arena-5' || curArenaId === 'PREFAB_TOWER');
  const isA4Flight = (curArenaId === 'ARENA_4' || curArenaId === 'arena-4' || curArenaId === 'ARMORED_TRAIN' || curArenaId === 'SPACE_STATION' || curArenaId === 'ARES');
  const camTopY = (camera && typeof camera.y === 'number') ? camera.y : 0;
  const dynamicCeilingY = (isA5Flight || isA4Flight) ? (camTopY + 12) : 30;
  const minClampedY = (isA5Flight || isA4Flight) ? (camTopY + 12) : 20;

  const grav = CONFIG.GRAVITY || 0.38;
  const ignitionMult = rf.ignitionTimer > 0 ? 1.55 : 1.0;

  let sparkCount = 3;
  if (isTouchFlight && !isKeyFlight) {
    const stickUp = Math.min(1.0, Math.max(0.0, (-leftStick.axisY - 0.15) / (0.90 - 0.15)));
    player.jetpackPower = stickUp;

    const fallArrestMult = (player.vy > 1.2) ? (1.0 + 0.6 * stickUp) : 1.0;
    const thrustScale = ignitionMult * fallArrestMult;

    if (stickUp < 0.28) {
      const cushion = stickUp / 0.28;
      player.vy -= grav * (0.35 + cushion * 0.65) * thrustScale;
      if (player.vy > 1.2) {
        player.vy *= (1.0 - cushion * 0.22);
      }
    } else if (stickUp <= 0.52) {
      player.vy -= grav * thrustScale;
      player.vy *= 0.76;
      if (Math.abs(player.vy) < 0.06) {
        player.vy = 0;
      }
    } else {
      const climbT = (stickUp - 0.52) / (1.0 - 0.52);
      const netUpThrust = 0.12 + climbT * ((0.95 - grav) - 0.12);
      const maxClimbVy = -(1.2 + climbT * 7.3);
      player.vy -= (grav + netUpThrust) * thrustScale;
      if (player.vy < maxClimbVy && rf.ignitionTimer <= 0) {
        player.vy += (maxClimbVy - player.vy) * 0.28;
      }
      if (player.y <= dynamicCeilingY && player.vy < 0) {
        player.vy = 0;
      }
    }

    const fuelDrain = 0.38 + stickUp * 0.57;
    player.jetFuel = Math.max(0, player.jetFuel - fuelDrain);
    sparkCount = Math.max(2, Math.round(1 + stickUp * 2));
  } else {
    player.jetpackPower = 1.0;
    const netUpThrust = 0.32;
    const maxClimbVy = -5.8;
    const fallArrestMult = (player.vy > 1.2) ? 1.6 : 1.0;

    player.vy -= (grav + netUpThrust) * ignitionMult * fallArrestMult;
    if (player.vy < maxClimbVy && rf.ignitionTimer <= 0) {
      player.vy += (maxClimbVy - player.vy) * 0.25;
    }
    if (player.y <= dynamicCeilingY && player.vy < 0) {
      player.vy = 0;
    }

    player.jetFuel = Math.max(0, player.jetFuel - 0.70);
    sparkCount = 3;
  }

  let inputAxisX = 0;
  if (keys?.left) inputAxisX -= 1;
  if (keys?.right) inputAxisX += 1;
  if (leftStick && leftStick.active && isStickRaised) {
    inputAxisX = Math.abs(leftStick.axisX) > 0.04 ? leftStick.axisX : 0;
  }

  const maxAirVx = (player.currentClass?.stats?.sprintMax || CONFIG.SPRINT_MAX) * 1.1;
  let targetNozzleOffset = 0;

  if (Math.abs(inputAxisX) > 0.04) {
    const isCounter = Math.sign(inputAxisX) !== 0
      && Math.sign(inputAxisX) !== Math.sign(player.vx)
      && Math.abs(player.vx) > 0.8;
    rf.isBraking = isCounter;

    const targetJetVx = inputAxisX * maxAirVx;
    if (Math.abs(player.vx) > maxAirVx && Math.sign(inputAxisX) === Math.sign(player.vx) && !isCounter) {
      // Szybuje szybciej w te sama strone - nie wyhamowuj pedu
    } else {
      const lerpRate = isCounter ? 0.32 : ((isTouchFlight && !isKeyFlight) ? 0.18 : 0.16);
      player.vx += (targetJetVx - player.vx) * lerpRate;
    }

    const effectiveMaxJet = Math.max(maxAirVx, Math.abs(player.vx));
    player.vx = Math.max(-effectiveMaxJet, Math.min(effectiveMaxJet, player.vx));
    player.airVx = player.vx;

    const isAimingNow = (player.isAiming || player.isShooting || (player.shootPoseTimer > 0))
      && !(player.meleeState && !(isTouchDevice && rightStick && rightStick.active));
    if (!isAimingNow) {
      if (inputAxisX > 0.1) player.facing = 1;
      else if (inputAxisX < -0.1) player.facing = -1;
    }

    targetNozzleOffset = Math.max(-0.22, Math.min(0.22, inputAxisX * (isCounter ? 0.16 : 0.12)));
  } else {
    rf.isBraking = false;
    if (Math.abs(player.vx) < 1.0) {
      player.vx *= 0.93;
      if (Math.abs(player.vx) < 0.04) player.vx = 0;
    } else {
      player.vx *= 0.96;
    }
    player.airVx = player.vx;
  }

  rf.horizControlledThisFrame = true;
  rf.nozzleAngleOffset += (targetNozzleOffset - rf.nozzleAngleOffset) * 0.25;

  player.isJumping = true;
  player.isCrouching = false;
  player.isProne = false;

  if (player.y < minClampedY) {
    player.y = minClampedY;
    if (player.vy < 0) player.vy = 0;
  }

  const nozzle = getJetpackNozzlePos(player);
  const isBoostFrame = rf.ignitionTimer > 0;
  const floorY = findNearestFloorBelow(player, 95, platforms, getPlatformSurfaceY);
  if (wingSkin) {
    emitWingFlightBurst(player, wingSkin, 'thrust', nozzle.angle);
    if (floorY !== null && Math.random() < (isBoostFrame ? 0.65 : 0.25)) {
      emitWingGroundWash(player.x + (player.w || 24) * 0.5, floorY, wingSkin, player.jetpackPower || 1.0);
    }
  } else {
    spawnJetpackSparks(nozzle.x, nozzle.y, player.facing || 1, sparkCount, myJetColors, player.vx, player.vy, nozzle.angle, null, isBoostFrame);
    // Ground Wash przy niskim locie nad platforma/ziemia
    if (floorY !== null && Math.random() < (isBoostFrame ? 0.9 : 0.45)) {
      spawnJetpackGroundWash(player.x + (player.w || 24) * 0.5, floorY, player.jetpackPower || 1.0, myJetColors);
    }
  }
}

export function updateRaptorFlightTimers(player) {
  if (!isRaptorPlayer(player)) return;
  const rf = ensureRaptorFlightState(player);
  if (!rf) return;

  if (rf.ignitionTimer > 0) rf.ignitionTimer--;
  if (rf.ignitionCooldown > 0) rf.ignitionCooldown--;
  if (rf.jukeCooldown > 0) rf.jukeCooldown--;

  // Wygaszanie alfy smug po Air Juke (zero alokacji)
  const pts = rf.afterimagePoints;
  if (Array.isArray(pts)) {
    for (let i = 0; i < pts.length; i++) {
      if (pts[i].alpha > 0) {
        pts[i].alpha = Math.max(0, pts[i].alpha - 0.11);
      }
    }
  }

  if (player.isRolling) {
    player.isJetpacking = false;
    player.jetpackPower = 0;
    rf.wasJetpacking = false;
    rf.ignitionTimer = 0;
    rf.jukeTimer = 0;
    rf.jukeSpeed = 0;
    rf.isBraking = false;
    rf.horizControlledThisFrame = false;
  }

  if (rf.jukeTimer > 0) {
    rf.jukeSpeed *= RAPTOR_JUKE_DECAY;

    if (Array.isArray(pts) && pts.length > 0) {
      const slot = pts[rf.afterimageWriteIdx % pts.length];
      slot.x = player.x + (player.w || 24) * 0.5;
      slot.y = player.y + (player.h || 70) * 0.48;
      slot.tilt = player.torsoTilt || 0;
      slot.alpha = 0.85;
      slot.dirX = rf.jukeDirX;
      slot.dirY = rf.jukeDirY;
      rf.afterimageWriteIdx = (rf.afterimageWriteIdx + 1) % pts.length;
    }

    const targetOffset = Math.max(-0.75, Math.min(0.75, -rf.jukeDirX * 0.68));
    rf.nozzleAngleOffset += (targetOffset - rf.nozzleAngleOffset) * 0.35;

    const nozzle = getJetpackNozzlePos(player);
    const wingSkin = resolveEntityCosmetics(player).jetpackSkin;
    const exhaustAngle = Math.atan2(-rf.jukeDirY, -rf.jukeDirX);
    if (wingSkin) {
      emitWingFlightBurst(player, wingSkin, 'turbo_stream', exhaustAngle);
    } else {
      const colors = getRaptorFlameColors(player, true);
      spawnJetpackSparks(nozzle.x, nozzle.y, player.facing || 1, 2, colors, player.vx, player.vy, exhaustAngle, null, true);
    }

    rf.jukeTimer--;
    if (rf.jukeTimer <= 0) {
      rf.jukeTimer = 0;
      player.airVx = player.vx;
    }
  } else if (!player.isJetpacking && !player.isTurboFlying) {
    rf.isBraking = false;
    rf.nozzleAngleOffset *= 0.80;
    if (Math.abs(rf.nozzleAngleOffset) < 0.005) rf.nozzleAngleOffset = 0;
  }
}

export function drawJetpackJukeAfterimages(ctx, player) {
  if (!hasJetpackEquipped(player)) return;
  const rf = player?.raptorFlight;
  const pts = rf?.afterimagePoints;
  if (!ctx || !Array.isArray(pts)) return;

  let hasAny = false;
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].alpha > 0.05) {
      hasAny = true;
      break;
    }
  }
  if (!hasAny) return;

  const wingSkin = resolveEntityCosmetics(player).jetpackSkin;
  const flameCol = wingSkin === 'angel_wings'
    ? '#eab308'
    : (wingSkin === 'obsidian_cyber_wings'
      ? '#f97316'
      : (wingSkin === 'reaper_wings'
        ? '#ff9e1b'
        : (player.customVisuals?.jetpackColor || (player.team === 'ORANGE' ? '#f97316' : '#00e5ff'))));
  const pal = getJetpackFlamePalette(flameCol);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = pal.base;
  ctx.lineWidth = 2.6;
  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i];
    if (pt.alpha <= 0.05) continue;
    const tailLen = 22 + pt.alpha * 16;
    ctx.globalAlpha = pt.alpha * 0.72;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y - 10);
    ctx.lineTo(pt.x - pt.dirX * tailLen, pt.y - 10 - pt.dirY * tailLen);
    ctx.moveTo(pt.x, pt.y + 8);
    ctx.lineTo(pt.x - pt.dirX * (tailLen * 0.8), pt.y + 8 - pt.dirY * (tailLen * 0.8));
    ctx.stroke();
  }

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i];
    if (pt.alpha <= 0.25) continue;
    const tailLen = 14 + pt.alpha * 10;
    ctx.globalAlpha = pt.alpha * 0.65;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y - 10);
    ctx.lineTo(pt.x - pt.dirX * tailLen, pt.y - 10 - pt.dirY * tailLen);
    ctx.moveTo(pt.x, pt.y + 8);
    ctx.lineTo(pt.x - pt.dirX * (tailLen * 0.8), pt.y + 8 - pt.dirY * (tailLen * 0.8));
    ctx.stroke();
  }
  ctx.restore();
}

export const RaptorClass = {
  id: 'STRIKER',
  name: 'Operator',
  tier: 'UNIFIED',
  role: 'Operator Taktyczny',

  // 1. ANATOMIA SZKIELETU IK - Ujednolicona baza ze Strikera
  body: {
    w: 26,
    h: 72,
    thighLen: 25.2,
    shinLen: 24.2,
    upperArmLen: 15.0,
    forearmLen: 13.5
  },

  // 2. Statystyki fizyczne i ruchowe - Ujednolicona baza ze Strikera
  stats: {
    hp: 100,
    maxHp: 100,
    walkMax: 2.1,
    jogMax: 4.0,
    sprintMax: 6.6,
    accel: 0.22,
    decel: 0.85,
    jumpForce: 9.8,
    chargeSpeed: 0.045,
    hitReach: 60,
    whiffReach: 90,
    jetMax: CONFIG.JETPACK_MAX_FUEL,
    spartanKnockback: 12.0,
    spartanStagger: 18,
    spartanDamage: 14,
    knockback: 1.10,
    knockbackMultiplier: 1.10,
    kickCooldown: 0.45
  },

  // 3. Kolorystyka bazowa - Grafit / Urban Slate PMC
  visuals: {
    sculptedMuscles: true,
    muscleMult: 1.08,
    sleeveLengthMult: 0.90,
    hasRocketBoots: false,
    jerseyFront0: '#18181b',
    jerseyFront1: '#334155',
    jerseyFront2: '#475569',
    jerseyFront3: '#1e293b',
    jerseyBack0: '#0f172a',
    jerseyBack1: '#1e293b',
    jerseyBack2: '#09090b',
    jerseyStripe: '#475569',
    armColorFront: '#334155',
    armColorBack: '#1e293b',
    skinLight: '#fed7aa',
    skinMid: '#f5b078',
    skinDark: '#b45309',
    skinBack: '#de935e',
    shortsColor0: '#1e293b',
    shortsColor1: '#334155',
    shortsColor2: '#0f172a',
    legThighFront: '#334155',
    legShinFront: '#475569',
    legThighBack: '#1e293b',
    legShinBack: '#0f172a',
    bootColor: '#18181b',
    bootBack: '#09090b',
    bootAccent: '#64748b',
    crestColor: '#94a3b8',
    seamColor: '#0f172a',
    crosshairColor: '#ef4444',
    number: '10'
  },

  onInit(player) {
    player.jetFuel = this.stats.jetMax;
    player.jetMax = this.stats.jetMax;
    if (hasJetpackEquipped(player)) {
      ensureRaptorFlightState(player);
      resetRaptorFlightRuntime(player);
    }
  },

  onDestroy(player) {
    resetRaptorFlightRuntime(player);
  },

  onUpdate(player, ball, keys) {
    if (hasJetpackEquipped(player)) {
      updateRaptorFlightTimers(player);
      if (player.isJumping && typeof player.airVx === 'number' && !(player.raptorFlight?.jukeTimer > 0)) {
        if (player.intendedVx !== undefined && Math.abs(player.intendedVx) > 0.05) {
          if (Math.sign(player.airVx) === Math.sign(player.intendedVx) && Math.abs(player.airVx) >= Math.abs(player.intendedVx)) {
            // Nie wyhamowuj wyzszego pedu z wyskoku ze sprintu
          } else {
            player.airVx += (player.intendedVx - player.airVx) * 0.08;
          }
        }
      }
    }
  },

  onPrePhysics(player, keys) {},
  onPostPhysics(player) {},
  onJump(player, spawnGrass) {},

  onDrawUnder(ctx, player) {
    drawJetpackJukeAfterimages(ctx, player);
  },

  onDrawOverlay(ctx, player) {}
};

export const AeroClass = RaptorClass;
