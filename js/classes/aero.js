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

const AFTERIMAGE_POOL_SIZE = 5;

export function isRaptorPlayer(player) {
  return Boolean(player && (!player.currentClass || player.currentClass.id === 'RAPTOR'));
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
      jukeMaxTimer: 8,
      jukeCooldown: 0,
      jukeDirX: 0,
      jukeDirY: 0,
      jukeSpeed: 0,
      nozzleAngleOffset: 0,
      isBraking: false,
      horizControlledThisFrame: false,
      afterimagePoints,
      afterimageWriteIdx: 0,

      // Mobile Option B (lewy drazek - sama os axisX + whip-reversal)
      stickLastDirX: 0,
      stickLastFlickTime: 0,
      stickAxisXNeutral: false,
      stickOppDirX: 0,
      stickOppTime: 0,
      prevStickAxisX: 0,

      // PC (klawiatura)
      prevKeyLeft: false,
      prevKeyRight: false,
      prevKeyShift: false,
      lastTapLeftTime: 0,
      lastTapRightTime: 0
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
      const surfY = (typeof plat.y === 'number')
        ? plat.y
        : (typeof getSurfaceYFn === 'function' ? getSurfaceYFn(plat, cx, player.groundY || 1000) : Infinity);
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
  if (player.isDead || player.isAcidDying || player.isCrouching || player.isProne) return false;
  if ((player.staggerTimer || 0) > 0) return false;

  const rf = ensureRaptorFlightState(player);
  if (!rf || rf.jukeCooldown > 0 || rf.jukeTimer > 0) return false;
  if ((player.jetFuel || 0) < 24) return false;

  let dx = Number.isFinite(dirX) ? dirX : (player.facing || 1);
  let dy = Number.isFinite(dirY) ? dirY : -0.08;
  const len = Math.hypot(dx, dy);
  if (len < 0.001) {
    dx = (player.facing || 1);
    dy = -0.08;
  } else {
    dx /= len;
    dy /= len;
  }

  const jukeSpeed = 11.4;
  player.jetFuel = Math.max(0, (player.jetFuel || 0) - 24);

  rf.jukeTimer = 8;
  rf.jukeMaxTimer = 8;
  rf.jukeCooldown = 40;
  rf.jukeDirX = dx;
  rf.jukeDirY = dy;
  rf.jukeSpeed = jukeSpeed;
  rf.isBraking = false;
  rf.nozzleAngleOffset = Math.max(-0.75, Math.min(0.75, -dx * 0.68));

  player.vx = dx * jukeSpeed;
  player.airVx = player.vx;
  player.vy = dy * jukeSpeed;
  player.isJumping = true;
  player.onGround = false;

  const isLocalHuman = !player.isBot && !player.isRemote;
  triggerScreenShake(isLocalHuman ? 2.0 : 0.4);

  const nozzle = getJetpackNozzlePos(player);
  const colors = getRaptorFlameColors(player, isHost);
  const exhaustAngle = Math.atan2(-dy, -dx);
  spawnJetpackSparks(nozzle.x, nozzle.y, player.facing || 1, 12, colors, player.vx, player.vy, exhaustAngle, null, true);

  const floorY = findNearestFloorBelow(player, 95);
  if (floorY !== null) {
    spawnJetpackGroundWash(player.x + (player.w || 24) * 0.5, floorY, 1.45, colors);
  }

  const cx = player.x + (player.w || 24) * 0.5;
  const cy = player.y + (player.h || 70) * 0.5;
  playSound('rocket_boots_dash', { x: cx, y: cy, pitch: 1.32, gainScale: 0.65 });

  return true;
}

export function updateRaptorAirJukeInput(player, keys, leftStick, isAirborne, nowMs = Date.now(), isHost = true) {
  if (!isRaptorPlayer(player)) return false;
  const rf = ensureRaptorFlightState(player);
  if (!rf) return false;

  const keyLeft = !!(keys && keys.left);
  const keyRight = !!(keys && keys.right);
  const keyShift = !!(keys && keys.shift);
  const keyUp = !!(keys && (keys.up || keys.KeyW));

  const leftEdge = keyLeft && !rf.prevKeyLeft;
  const rightEdge = keyRight && !rf.prevKeyRight;
  const shiftEdge = keyShift && !rf.prevKeyShift;

  rf.prevKeyLeft = keyLeft;
  rf.prevKeyRight = keyRight;
  rf.prevKeyShift = keyShift;

  const stickActive = !!(leftStick && leftStick.active);
  const axisX = stickActive ? (leftStick.axisX || 0) : 0;
  const axisY = stickActive ? (leftStick.axisY || 0) : 0;
  rf.prevStickAxisX = axisX;

  const canJuke = isAirborne
    && !player.isDead
    && !player.isAcidDying
    && !player.isCrouching
    && !player.isProne
    && (player.staggerTimer || 0) <= 0
    && rf.jukeCooldown <= 0
    && rf.jukeTimer <= 0
    && (player.jetFuel || 0) >= 24;

  if (!canJuke) {
    if (!stickActive) {
      rf.stickLastDirX = 0;
      rf.stickAxisXNeutral = false;
      rf.stickOppDirX = 0;
    }
    return false;
  }

  // 1. Mobile (Opcja B - wylacznie lewy drazek, prawy kciuk wolny do celowania)
  if (stickActive) {
    // Nigdy nie koliduj z zeskakiwaniem z platformy / kucaniem (szarpniecie w dol)
    if (axisY > 0.55) {
      rf.stickOppDirX = 0;
      return false;
    }

    const absX = Math.abs(axisX);
    const dirX = Math.sign(axisX);
    const jukeDirY = (axisY < -0.35) ? -0.32 : -0.08;

    // Wyzwalacz 2: Blyskawiczna kontra (Whip-Reversal <= 180 ms)
    if (absX >= 0.75 && rf.stickOppDirX !== 0 && dirX === -rf.stickOppDirX && (nowMs - rf.stickOppTime) <= 180) {
      rf.stickOppDirX = 0;
      rf.stickLastDirX = 0;
      rf.stickAxisXNeutral = false;
      return triggerRaptorAirJuke(player, dirX, jukeDirY, isHost);
    }

    if (absX >= 0.60) {
      if (rf.stickOppDirX === 0 || rf.stickOppDirX === dirX) {
        rf.stickOppDirX = dirX;
        rf.stickOppTime = nowMs;
      }
    } else if (absX < 0.25) {
      rf.stickOppDirX = 0;
    }

    // Wyzwalacz 1: Podwojne szarpniecie w bok na axisX (bez przerywania trzymania axisY w gorze)
    if (absX >= 0.72) {
      if (rf.stickAxisXNeutral && rf.stickLastDirX === dirX && (nowMs - rf.stickLastFlickTime) <= 320) {
        rf.stickLastDirX = 0;
        rf.stickLastFlickTime = 0;
        rf.stickAxisXNeutral = false;
        return triggerRaptorAirJuke(player, dirX, jukeDirY, isHost);
      }
      if (rf.stickLastDirX !== dirX || (nowMs - rf.stickLastFlickTime) > 320 || !rf.stickAxisXNeutral) {
        rf.stickLastDirX = dirX;
        rf.stickLastFlickTime = nowMs;
        rf.stickAxisXNeutral = false;
      }
    } else if (absX <= 0.32) {
      if (rf.stickLastDirX !== 0) {
        rf.stickAxisXNeutral = true;
      }
    }
  } else {
    rf.stickLastDirX = 0;
    rf.stickAxisXNeutral = false;
    rf.stickOppDirX = 0;
  }

  // 2. PC (Klawiatura: Shift lub podwojne A / D w oknie <= 280 ms)
  const pcDirY = keyUp ? -0.32 : -0.08;
  if (shiftEdge) {
    const dirX = (keyRight ? 1 : 0) - (keyLeft ? 1 : 0) || (player.facing || 1);
    return triggerRaptorAirJuke(player, dirX, pcDirY, isHost);
  }
  if (leftEdge) {
    if (rf.lastTapLeftTime > 0 && (nowMs - rf.lastTapLeftTime) <= 280) {
      rf.lastTapLeftTime = 0;
      return triggerRaptorAirJuke(player, -1, pcDirY, isHost);
    }
    rf.lastTapLeftTime = nowMs;
  }
  if (rightEdge) {
    if (rf.lastTapRightTime > 0 && (nowMs - rf.lastTapRightTime) <= 280) {
      rf.lastTapRightTime = 0;
      return triggerRaptorAirJuke(player, 1, pcDirY, isHost);
    }
    rf.lastTapRightTime = nowMs;
  }

  return false;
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

  if (!isFlightActive) {
    rf.wasJetpacking = false;
    rf.isBraking = false;
    rf.horizControlledThisFrame = false;
    return;
  }

  player.isJetpacking = true;

  const myJetColors = getRaptorFlameColors(player, isHost);
  const nozzlePre = getJetpackNozzlePos(player);

  // Ignition Snap (zryw zaplonu przez pierwsze 6 klatek po odpaleniu ciagu)
  if (!rf.wasJetpacking && rf.ignitionCooldown <= 0) {
    rf.ignitionTimer = 6;
    rf.ignitionCooldown = 28;
    spawnJetpackSparks(nozzlePre.x, nozzlePre.y, player.facing || 1, 8, myJetColors, player.vx, player.vy, nozzlePre.angle, null, true);
    const cx = player.x + (player.w || 24) * 0.5;
    const cy = player.y + (player.h || 70) * 0.5;
    playSound('rocket_boots_dash', { x: cx, y: cy, pitch: 1.48, gainScale: 0.32, cooldownMs: 260 });
    const floorY = findNearestFloorBelow(player, 95, platforms, getPlatformSurfaceY);
    if (floorY !== null) {
      spawnJetpackGroundWash(cx, floorY, 1.25, myJetColors);
    }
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

    targetNozzleOffset = Math.max(-0.48, Math.min(0.48, -inputAxisX * (isCounter ? 0.44 : 0.28)));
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
  spawnJetpackSparks(nozzle.x, nozzle.y, player.facing || 1, sparkCount, myJetColors, player.vx, player.vy, nozzle.angle, null, isBoostFrame);

  // Ground Wash przy niskim locie nad platforma/ziemia
  const floorY = findNearestFloorBelow(player, 95, platforms, getPlatformSurfaceY);
  if (floorY !== null && Math.random() < (isBoostFrame ? 0.9 : 0.45)) {
    spawnJetpackGroundWash(player.x + (player.w || 24) * 0.5, floorY, player.jetpackPower || 1.0, myJetColors);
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

  if (rf.jukeTimer > 0) {
    rf.jukeSpeed *= 0.96;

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
    const colors = getRaptorFlameColors(player, true);
    const exhaustAngle = Math.atan2(-rf.jukeDirY, -rf.jukeDirX);
    spawnJetpackSparks(nozzle.x, nozzle.y, player.facing || 1, 2, colors, player.vx, player.vy, exhaustAngle, null, true);

    rf.jukeTimer--;
    if (rf.jukeTimer <= 0) {
      rf.jukeTimer = 0;
      player.airVx = player.vx;
    }
  } else if (!player.isJetpacking) {
    rf.isBraking = false;
    rf.nozzleAngleOffset *= 0.80;
    if (Math.abs(rf.nozzleAngleOffset) < 0.005) rf.nozzleAngleOffset = 0;
  }
}

export const RaptorClass = {
  id: 'RAPTOR',
  name: 'Raptor',
  tier: 'LIGHT',
  role: 'Zwiadowca / Lotnik',

  // 1. ANATOMIA SZKIELETU IK - Lekka, zwinna sylwetka zwiadowcy (Lightweight Scout)
  body: {
    w: 24,
    h: 70,
    thighLen: 25,
    shinLen: 24,
    upperArmLen: 14,
    forearmLen: 13
  },

  // 2. Statystyki fizyczne i ruchowe (Klasa Lekka: wysoka zwinnosc, nizsze HP)
  stats: {
    hp: 85,
    maxHp: 85,
    walkMax: 2.4,
    jogMax: 4.6,
    sprintMax: 7.4,
    accel: 0.28,
    decel: 0.84,
    jumpForce: Number((11.4 * Math.SQRT1_2).toFixed(4)),
    chargeSpeed: 0.038,
    hitReach: 58,
    whiffReach: 92,
    jetMax: 150,
    spartanKnockback: 9.5,
    spartanStagger: 14,
    spartanDamage: 8,
    knockback: 0.70,
    knockbackMultiplier: 0.70,
    kickCooldown: 0.35
  },

  // 2. Kolorystyka i dane wizualne renderera - Oliwka / Ranger Green PMC
  visuals: {
    jerseyFront0: '#283618',
    jerseyFront1: '#3a5a40',
    jerseyFront2: '#588157',
    jerseyFront3: '#344e41',
    jerseyBack0: '#1b2a1a',
    jerseyBack1: '#283618',
    jerseyBack2: '#131e13',
    jerseyStripe: '#588157',
    armColorFront: '#3a5a40',
    armColorBack: '#283618',
    skinLight: '#fed7aa',
    skinMid: '#f5b078',
    skinDark: '#b45309',
    skinBack: '#de935e',
    shortsColor0: '#283618',
    shortsColor1: '#344e41',
    shortsColor2: '#1b2a1a',
    legThighFront: '#3a5a40',
    legShinFront: '#344e41',
    legThighBack: '#283618',
    legShinBack: '#1b2a1a',
    bootColor: '#18181b',
    bootBack: '#09090b',
    bootAccent: '#588157',
    crestColor: '#a3b18a',
    seamColor: '#1b2a1a',
    crosshairColor: '#ef4444',
    number: '07'
  },

  // 3. Cykl zycia (Lifecycle Hooks)
  onInit(player) {
    player.jetFuel = this.stats.jetMax;
    player.jetMax = this.stats.jetMax;
    ensureRaptorFlightState(player);
    resetRaptorFlightRuntime(player);
  },

  onDestroy(player) {
    resetRaptorFlightRuntime(player);
  },

  // Akrobata: zwiekszona manewrowosc w powietrzu + timery lotu Raptora
  onUpdate(player, ball, keys) {
    updateRaptorFlightTimers(player);
    if (player.isJumping && typeof player.airVx === 'number' && !(player.raptorFlight?.jukeTimer > 0)) {
      if (player.intendedVx !== undefined && Math.abs(player.intendedVx) > 0.05) {
        if (Math.sign(player.airVx) === Math.sign(player.intendedVx) && Math.abs(player.airVx) >= Math.abs(player.intendedVx)) {
          // Nie wyhamowuj wyzszego pedu z wyskoku ze sprintu / super-biegu
        } else {
          player.airVx += (player.intendedVx - player.airVx) * 0.08;
        }
      }
    }
  },

  onPrePhysics(player, keys) {},
  onPostPhysics(player) {},
  onJump(player, spawnGrass) {},

  // Lekkie smugi predkosci / powidok podczas Air Juke (bez shadowBlur i bez alokacji)
  onDrawUnder(ctx, player) {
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

    const flameCol = player.customVisuals?.jetpackColor || (player.team === 'ORANGE' ? '#f97316' : '#00e5ff');
    const pal = getJetpackFlamePalette(flameCol);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = pal.base;
    ctx.lineWidth = 2.2;
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      if (pt.alpha <= 0.05) continue;
      const tailLen = 18 + pt.alpha * 14;
      ctx.globalAlpha = pt.alpha * 0.65;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y - 10);
      ctx.lineTo(pt.x - pt.dirX * tailLen, pt.y - 10 - pt.dirY * tailLen);
      ctx.moveTo(pt.x, pt.y + 8);
      ctx.lineTo(pt.x - pt.dirX * (tailLen * 0.8), pt.y + 8 - pt.dirY * (tailLen * 0.8));
      ctx.stroke();
    }
    ctx.restore();
  },

  onDrawOverlay(ctx, player) {}
};

export const AeroClass = RaptorClass;
