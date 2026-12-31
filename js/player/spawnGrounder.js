// =========================================================================
// PLAYER/SPAWNGROUNDER.JS - PRECYZYJNE UZIEMIENIE, PRZESWIT I RESET POZY
// Zapewnia spawn postaci dokladnie na powierzchni podloza/platformy
// (vy = 0, onGround = true, currentGroundY = surfaceY) oraz neutralna poze stojacej postaci.
// Standard: Zero emojis, ES Module, 0 cycles
// =========================================================================

import { resetPlayerFeedbackState } from './feedback.js';
import { ctfState } from '../ctf/state.js';

/**
 * Jedno zrodlo prawdy: twardy reset pozy, katow ciala, stanow ruchu/lotu/kucania,
 * celowania oraz buforow interpolacji do neutralnej, wyprostowanej pozy stojacej.
 */
export function resetCharacterPoseToStanding(entity, options = {}) {
  if (!entity) return;

  const facing = (options.facing !== undefined)
    ? (options.facing < 0 ? -1 : 1)
    : (entity.facing < 0 ? -1 : 1);
  const neutralAim = facing === 1 ? 0 : Math.PI;
  const standH = entity.h || entity.currentClass?.body?.h || 70;

  // 1. Stany smierci, ragdolla, krwawienia i wszystkie katy przechylu / obrotu ciala
  entity.isDead = false;
  entity.isGibbed = false;
  entity.gibbed = false;
  entity.bleedTimer = 0;
  entity.neckFountainTimer = 0;
  entity.bleeding = false;
  entity.bleedRate = 0;
  entity.deathInitDone = false;
  entity.ragdoll = null;
  entity.deathImpulse = null;
  entity.deathHitPoint = null;
  entity.deathSpiralTimer = 0;
  entity.corpseAngle = 0;
  entity.corpseRotVel = 0;
  entity.deathTilt = 0;
  entity.deathRotVel = 0;
  entity.isSettled = false;
  entity.torsoTilt = 0;
  entity.torsoTiltVel = 0;
  entity.headPitch = 0;
  entity.headBobVel = 0;
  entity.pelvisY = -11.8;
  entity.visualTilt = 0;
  entity.targetTilt = 0;
  entity.bodyAngle = 0;
  entity.angle = 0;
  entity.lean = 0;
  entity.rotation = 0;
  entity.deathAngle = 0;
  entity.fallAngle = 0;
  entity.renderAngle = 0;

  // 2. Stany nie-stojace: kucanie, lezenie, slizg, turlanie, lot jetpackiem, liany
  entity.isCrouching = false;
  entity.crouchToggled = false;
  entity.crouchAmount = 0;
  entity.isProne = false;
  entity.groundNormalX = 0;
  entity.groundNormalY = -1;
  entity.crawlSlopeAngle = 0;
  entity._forcedPosture = 'NONE';
  entity._ceilingHeadroom = 180;
  entity.isRolling = false;
  entity.rollTimer = 0;
  entity.rollCooldown = 0;
  entity.rollProgress = 0;
  entity.rollPrevHeight = 0;
  entity.turboFlightHold = false;
  entity.isTurboFlying = false;
  entity.turboIntensity = 0;
  entity.turboFlightAngle = 0;
  entity.turboBodyAngle = 0;
  entity.turboBodyAngVel = 0;
  entity.turboReleaseFrames = 0;
  entity.turboDirX = 0;
  entity.turboDirY = -1;
  entity._flightAccelX = 0;
  entity._flightAccelY = 0;
  entity._prevFlightVx = 0;
  entity._prevFlightVy = 0;
  entity._turboLegWhip = 0;
  entity._turboSteppedThisFrame = false;
  entity.isSliding = false;
  entity.isWallSliding = false;
  entity.isClimbing = false;
  entity.onVine = false;
  entity.vineId = null;
  entity.state = 'STAND';
  entity.hitboxHeight = standH;
  entity.isJetpacking = false;
  entity.jetpackActive = false;
  entity.flying = false;
  entity.jetThrust = 0;
  entity.isJumping = false;
  entity.isCharging = false;
  entity.isStickCharging = false;
  entity.isJumpCharging = false;
  entity.jumpChargePower = 0;
  entity.jumpTakeoffTimer = 0;
  entity.sprintDuration = 0;
  entity.isSprintJump = false;
  entity.sprintJumpTimer = 0;
  entity.gaitMode = 'IDLE';
  entity.animState = 'IDLE';
  entity.animTime = 0;
  entity.walkCycle = 0;
  entity.legPhase = 0;
  entity.jumpPhase = 0;
  entity.landSquash = 0;
  entity.squashY = 1;
  resetPlayerFeedbackState(entity);

  // 3. Predkosci, odrzut, stagger i akcje bojowe
  entity.vx = 0;
  entity.vy = 0;
  entity.airVx = 0;
  entity.knockbackVx = 0;
  entity.knockbackVy = 0;
  entity.knockbackTimer = 0;
  entity.staggerTimer = 0;
  entity.staggerLanded = false;
  entity.staggerRecoveryTimer = 0;
  entity.staggerImmunityTimer = 0;
  entity.slowTimer = 0;
  entity.kickState = 'IDLE';
  entity.kickMode = null;
  entity.kickCooldown = 0;
  entity.meleeState = null;
  entity.shootPoseTimer = 0;
  entity.shootPoseWeight = 0;
  entity.muzzleFlashTimer = 0;
  entity.recoil = 0;
  entity.recoilOffset = 0;
  entity.muzzleRise = 0;
  entity.kickback = 0;
  entity.isHolstered = false;
  entity.holsterWeight = 0;
  entity.isAiming = false;
  entity.isShooting = false;
  entity.throwMode = false;
  entity.holdingFlareType = null;
  entity._flareFromDev = false;
  entity._flareThrowBlockFrames = 0;
  if (entity.throwAnim && typeof entity.throwAnim === 'object') {
    entity.throwAnim.active = false;
    entity.throwAnim.aiming = false;
    entity.throwAnim.phase = 'IDLE';
    entity.throwAnim.timer = 0;
    entity.throwAnim.cookTimer = 0;
    entity.throwAnim.spawned = false;
    entity.throwAnim.throwType = null;
  }
  if (entity.rocketBoots && typeof entity.rocketBoots === 'object') {
    entity.rocketBoots.dashing = false;
    entity.rocketBoots.dashTimer = 0;
  }
  if (entity.blastBelt && Array.isArray(entity.blastBelt.activeBlasts)) {
    entity.blastBelt.activeBlasts.length = 0;
  }

  // 4. Neutralny kierunek i poziomy kat celowania zgodny z facing
  entity.facing = facing;
  entity.yaw = neutralAim;
  entity.aimAngle = neutralAim;
  entity.aimWorldX = (entity.x || 0) + facing * 120;
  entity.aimWorldY = (entity.y || 0) + standH * 0.35;
  entity.aimX = entity.aimWorldX;
  entity.aimY = entity.aimWorldY;

  // 5. Twarde wyzerowanie buforow poprzedniej klatki i wygladzania pozy (zero lerpa z trupa)
  entity.prevX = entity.x;
  entity.prevY = entity.y;
  entity.oldX = entity.x;
  entity.oldY = entity.y;
  if (options.onGround !== undefined) {
    entity.onGround = !!options.onGround;
  }
  if (entity.onGround && typeof entity.y === 'number') {
    entity.currentGroundY = entity.y + standH;
    entity.lastGroundedFloorY = entity.currentGroundY;
  }
  if (entity.pose && typeof entity.pose === 'object') {
    entity.pose.initialized = false;
    entity.pose.torsoTilt = 0;
    entity.pose.shoulderTilt = 0;
    entity.pose.headPitch = 0;
    entity.pose.flexFront = 0;
    entity.pose.flexBack = 0;
    entity.pose.armFrontSwing = 0;
    entity.pose.armBackSwing = 0;
    entity.pose.isStationaryCorpse = false;
  }
}

if (typeof window !== 'undefined') {
  window.resetCharacterPoseToStanding = resetCharacterPoseToStanding;
}

import { START_X } from '../config.js';
import { ACID_SURGE_SYSTEM, ARENA_2_COVERS } from '../arenas/arena2/state.js';
import { getSafeSurfaceBelow, getRiverbankGroundY } from '../arenas/arena3/state.js';
import { arena5State, CELL_SIZE, COLS, SHAFT_LEFT, SHAFT_RIGHT, BASE_FLOOR_Y } from '../arenas/arena5/state.js';
import { getPolygonVerticalSpanAtX, getPolygonWalkableSurfaceInfoAtX, resolveAABBvsClosedPolygon } from '../obstacles/polygonCollision.js';

export function normalizeSpawnArenaKeyBase(activeArena) {
  const raw = activeArena?.id || activeArena?.alias || (typeof window !== 'undefined' ? window.activeArenaId : '') || 'ARENA_2';
  const s = String(raw).toUpperCase();
  if (s.includes('ARENA_1') || s === 'ARENA-1' || s.includes('HALLELUJAH') || s.includes('ALLELUJA')) return 'ARENA_1';
  if (s.includes('ARENA_2') || s === 'ARENA-2' || s.includes('SECTOR_X') || s.includes('PANDORA')) return 'ARENA_2';
  if (s.includes('ARENA_3') || s === 'ARENA-3' || s.includes('JUNGLE') || s.includes('FOUNDRY')) return 'ARENA_3';
  if (s.includes('ARENA_4') || s === 'ARENA-4' || s.includes('ORBITAL_BELT') || s.includes('PAS_ORBITALNY') || s.includes('ARENA_6') || s === 'ARENA-6' || s.includes('CANYON') || s.includes('ZAPORA')) return 'ARENA_4';
  if (s.includes('ARENA_5') || s === 'ARENA-5' || s.includes('PREFAB') || s.includes('TOWER')) return 'ARENA_5';
  return 'ARENA_2';
}

export function getPlatformXSpan(plat) {
  if (!plat) return { minX: 0, maxX: 0 };
  if (Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2) {
    let minX = Infinity;
    let maxX = -Infinity;
    for (let i = 0; i < plat.surfacePoints.length; i++) {
      const px = plat.surfacePoints[i].x;
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
    }
    return { minX, maxX };
  }
  const w = plat.w ?? plat.width ?? 100;
  return { minX: plat.x ?? 0, maxX: (plat.x ?? 0) + w };
}

export function getPlatformTopAtX(plat, px, groundY = 1000) {
  if (!plat) return groundY;
  if (plat.isClosedPolygon && Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
    const info = getPolygonWalkableSurfaceInfoAtX(plat.polygon, px);
    return info ? info.surfaceY : NaN;
  }
  if (Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2) {
    const pts = plat.surfacePoints;
    const getPtY = (pt) => (pt && pt.y !== undefined ? pt.y : (groundY - ((pt && pt.relY) || 0)));
    if (px <= pts[0].x) return getPtY(pts[0]);
    if (px >= pts[pts.length - 1].x) return getPtY(pts[pts.length - 1]);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      if (px >= p0.x && px <= p1.x) {
        const dx = p1.x - p0.x;
        const y0 = getPtY(p0);
        const y1 = getPtY(p1);
        const t = dx > 0 ? (px - p0.x) / dx : 0;
        return y0 + t * (y1 - y0);
      }
    }
  }
  if (plat.isSlope || plat.type === 'ramp') {
    const dx = plat.w || plat.width || 1;
    const y0 = plat.startY !== undefined ? plat.startY : (groundY - (plat.startRelY || 0));
    const y1 = plat.endY !== undefined ? plat.endY : (groundY - (plat.endRelY || 0));
    const t = Math.max(0, Math.min(1, (px - (plat.x || 0)) / dx));
    return y0 + t * (y1 - y0);
  }
  return plat.y !== undefined ? plat.y : (groundY - (plat.relY || 0));
}

function getAcidYForArena(activeArena) {
  if (typeof ACID_SURGE_SYSTEM !== 'undefined' && typeof ACID_SURGE_SYSTEM.currentY === 'number') {
    return ACID_SURGE_SYSTEM.currentY;
  }
  if (activeArena?.acidSurge && typeof activeArena.acidSurge.currentY === 'number') {
    return activeArena.acidSurge.currentY;
  }
  return activeArena?.hazardZoneY ?? 2160;
}

function isPlatformUsable(plat) {
  if (!plat || plat.isWall || plat.solid === false || plat.isPlatform === false) return false;
  if (plat.type === 'water' || plat.intact === false || (plat.collapseDelay && plat.collapseDelay > 0)) return false;
  if (typeof plat.hp === 'number' && plat.hp <= 0) return false;
  if (plat.cellRef && (plat.cellRef.hp <= 0 || plat.cellRef.isFalling)) return false;
  return true;
}

/**
 * Sprawdza, czy nad punktem (candX, surfaceY) znajduje sie sufit/platforma/klocek
 * o niewystarczajacym przeswicie (< entityH + minClearance) lub w kolizji z gora postaci.
 */
export function hasOverheadBlock(candX, surfaceY, entityW, entityH, platforms = [], arenaKey = 'ARENA_2', groundY = 1000, minClearance = 12) {
  const bodyMinX = candX + 2;
  const bodyMaxX = candX + entityW - 2;
  const requiredTopY = surfaceY - entityH - minClearance;

  if (Array.isArray(platforms)) {
    for (let i = 0; i < platforms.length; i++) {
      const plat = platforms[i];
      if (!plat || plat.isWall || plat.solid === false || plat.type === 'water' || plat.intact === false || plat.isVine) continue;
      if (typeof plat.hp === 'number' && plat.hp <= 0) continue;
      if (plat.cellRef && (plat.cellRef.hp <= 0 || plat.cellRef.isFalling)) continue;
      const span = getPlatformXSpan(plat);
      if (bodyMaxX <= span.minX || bodyMinX >= span.maxX) continue;
      const sampleX = Math.max(span.minX, Math.min(span.maxX, candX + entityW * 0.5));
      const topY = getPlatformTopAtX(plat, sampleX, groundY);
      if (typeof topY !== 'number' || Number.isNaN(topY)) continue;
      if (topY >= surfaceY - 4) continue;
      let bottomY;
      if (plat.isClosedPolygon && Array.isArray(plat.polygon)) {
        const vSpan = getPolygonVerticalSpanAtX(plat.polygon, sampleX);
        bottomY = vSpan ? vSpan.maxY : (topY + (plat.h ?? plat.thickness ?? 20));
      } else {
        const thick = (Array.isArray(plat.surfacePoints) || plat.isSlope || plat.type === 'ramp')
          ? (plat.thickness || 20)
          : (plat.h ?? plat.height ?? plat.thickness ?? 20);
        bottomY = topY + thick;
      }
      if (bottomY > requiredTopY && bottomY <= surfaceY + 4) {
        return true;
      }
    }
  }

  if (arenaKey === 'ARENA_5' && arena5State?.gridRows) {
    const minRow = arena5State.minFloorRow || 0;
    const maxRow = (arena5State.highestRowIndex || 0) + 4;
    const colL = Math.max(0, Math.floor((bodyMinX - SHAFT_LEFT) / CELL_SIZE));
    const colR = Math.min(COLS - 1, Math.floor((bodyMaxX - SHAFT_LEFT) / CELL_SIZE));
    for (let c = colL; c <= colR; c++) {
      for (let r = minRow; r <= maxRow; r++) {
        const rowData = arena5State.gridRows.get(r);
        const cell = rowData ? rowData[c] : null;
        if (!cell || cell.hp <= 0 || cell.isFalling) continue;
        if (cell.y >= surfaceY - 4) continue;
        const bottomY = cell.y + (cell.h || CELL_SIZE);
        if (bottomY > requiredTopY && bottomY <= surfaceY + 4) {
          return true;
        }
      }
    }
  }

  return false;
}

/**
 * Sprawdza nakladanie sie sylwetki postaci ze scianami, oslonami i blokami.
 */
export function hasSpawnBodyCollision(candX, surfaceY, entityW, entityH, platforms = [], customObstacles = [], arenaKey = 'ARENA_2', groundY = 1000) {
  const minX = candX;
  const maxX = candX + entityW;
  const minY = surfaceY - entityH;
  const maxY = surfaceY - 1;

  if (Array.isArray(platforms)) {
    for (let i = 0; i < platforms.length; i++) {
      const plat = platforms[i];
      if (!plat || plat.solid === false) continue;
      if (plat.isClosedPolygon && Array.isArray(plat.polygon)) {
        const polyHit = resolveAABBvsClosedPolygon(candX, minY, entityW, entityH - 1, plat.polygon, plat._polyBounds || null, { prevBottom: surfaceY - 1, vy: 0 });
        if (polyHit && polyHit.hit) return true;
        continue;
      }
      if (!plat.isWall && !plat.isCover) continue;
      if (typeof plat.hp === 'number' && plat.hp <= 0) continue;
      const pw = plat.w ?? plat.width ?? 40;
      const ph = plat.h ?? plat.height ?? plat.thickness ?? 100;
      const py = plat.y !== undefined ? plat.y : (groundY - (plat.relY || 0));
      if (maxX > plat.x && minX < plat.x + pw && maxY > py && minY < py + ph) {
        return true;
      }
    }
  }

  if (arenaKey === 'ARENA_2' && Array.isArray(ARENA_2_COVERS)) {
    for (let i = 0; i < ARENA_2_COVERS.length; i++) {
      const cov = ARENA_2_COVERS[i];
      if (!cov || !cov.isSolid) continue;
      if (maxX > cov.x && minX < cov.x + (cov.w || 54) && maxY > cov.y && minY < cov.y + (cov.h || 42)) {
        return true;
      }
    }
  }

  if (Array.isArray(customObstacles)) {
    for (let i = 0; i < customObstacles.length; i++) {
      const obs = customObstacles[i];
      if (!obs || obs.solid === false) continue;
      const oy = obs.y !== undefined ? obs.y : (groundY - (obs.relY || 0));
      const pad = (obs.type === 'barbed_wire' || obs.type === 'laser_gate') ? 18 : 0;
      if (maxX > obs.x - pad && minX < obs.x + (obs.w || 40) + pad && maxY > oy - pad && minY < oy + (obs.h || 40) + pad) {
        return true;
      }
    }
  }

  if (arenaKey === 'ARENA_5' && arena5State?.gridRows) {
    const minRow = arena5State.minFloorRow || 0;
    const maxRow = (arena5State.highestRowIndex || 0) + 4;
    const colL = Math.max(0, Math.floor((minX - SHAFT_LEFT) / CELL_SIZE));
    const colR = Math.min(COLS - 1, Math.floor((maxX - SHAFT_LEFT) / CELL_SIZE));
    for (let c = colL; c <= colR; c++) {
      for (let r = minRow; r <= maxRow; r++) {
        const rowData = arena5State.gridRows.get(r);
        const cell = rowData ? rowData[c] : null;
        if (!cell || cell.hp <= 0 || cell.isFalling) continue;
        if (maxX > cell.x && minX < cell.x + CELL_SIZE && maxY > cell.y && minY < cell.y + CELL_SIZE) {
          return true;
        }
      }
    }
  }

  return false;
}

function getSafeSurfaceAtX(x, refFeetY, arenaKey, activeArena, platforms, groundY, maxDrop) {
  if (arenaKey === 'ARENA_3') {
    const supY = getSafeSurfaceBelow(x, refFeetY - 40, 'ARENA_3');
    if (supY === null || supY >= 1285) return null;
    if (supY < refFeetY - 26 || supY > refFeetY + maxDrop) return null;
    return { surfaceY: supY, platform: null };
  }

  if (arenaKey === 'ARENA_5') {
    if (x < SHAFT_LEFT + 10 || x > SHAFT_RIGHT - 10) return null;
    const col = Math.max(0, Math.min(COLS - 1, Math.floor((x - SHAFT_LEFT) / CELL_SIZE)));
    const minRow = arena5State.minFloorRow || 0;
    const recyclerLimitY = (typeof arena5State.recyclerY === 'number' ? arena5State.recyclerY : 1600) - 55;
    let bestY = null;
    let bestPlat = null;
    for (let r = (arena5State.highestRowIndex || 0) + 2; r >= minRow; r--) {
      const rowData = arena5State.gridRows?.get(r);
      const cell = rowData ? rowData[col] : null;
      if (cell && cell.hp > 0 && !cell.isFalling) {
        if (cell.y >= refFeetY - 26 && cell.y < recyclerLimitY && cell.y <= refFeetY + maxDrop) {
          if (bestY === null || cell.y < bestY) {
            bestY = cell.y;
            bestPlat = cell.platformObj || null;
          }
        }
      }
    }
    if (bestY !== null) return { surfaceY: bestY, platform: bestPlat };
    const floorY = arena5State.currentFloorY || BASE_FLOOR_Y;
    if (minRow === 0 && floorY < recyclerLimitY && floorY >= refFeetY - 26 && floorY <= refFeetY + maxDrop) {
      const floorPlat = Array.isArray(platforms) ? platforms.find(p => p && p.id === 'a5_base_floor') : null;
      return { surfaceY: floorY, platform: floorPlat || null };
    }
    return null;
  }

  let bestTopY = Infinity;
  let bestPlat = null;
  if (Array.isArray(platforms)) {
    for (let i = 0; i < platforms.length; i++) {
      const plat = platforms[i];
      if (!isPlatformUsable(plat) || plat.isCover || plat.isVine) continue;
      const bnds = getPlatformXSpan(plat);
      if (x >= bnds.minX && x <= bnds.maxX) {
        const topY = getPlatformTopAtX(plat, x, groundY);
        if (typeof topY === 'number' && !Number.isNaN(topY) && topY >= refFeetY - 26 && topY <= refFeetY + maxDrop && topY < bestTopY) {
          bestTopY = topY;
          bestPlat = plat;
        }
      }
    }
  }

  if (bestTopY < Infinity) {
    if (arenaKey === 'ARENA_1' && bestTopY >= ((activeArena?.cloudFogY ?? 3680) - 60)) return null;
    if (arenaKey === 'ARENA_2' && bestTopY >= getAcidYForArena(activeArena) - 40) return null;
    return { surfaceY: bestTopY, platform: bestPlat };
  }

  return null;
}

/**
 * Zwraca powierzchnie pod postacia pod warunkiem stabilnosci stop, braku kolizji ciala i przeswitu >= h + 12.
 */
export function findGroundedSurfaceForCandidate(candX, refFeetY, entityW, entityH, activeArena, platforms = [], customObstacles = [], groundY = 1000, maxDrop = 190) {
  const arenaKey = normalizeSpawnArenaKeyBase(activeArena);
  let minBoundX = activeArena?.bounds?.minX ?? 20;
  let maxBoundX = activeArena?.bounds?.maxX ?? activeArena?.width ?? 3600;
  if (arenaKey === 'ARENA_5') {
    minBoundX = SHAFT_LEFT + 12;
    maxBoundX = SHAFT_RIGHT - 12;
  }
  if (candX < minBoundX || candX + entityW > maxBoundX) return null;

  const supC = getSafeSurfaceAtX(candX + entityW * 0.5, refFeetY, arenaKey, activeArena, platforms, groundY, maxDrop);
  const supL = getSafeSurfaceAtX(candX + 3, refFeetY, arenaKey, activeArena, platforms, groundY, maxDrop);
  const supR = getSafeSurfaceAtX(candX + entityW - 3, refFeetY, arenaKey, activeArena, platforms, groundY, maxDrop);
  if (!supC || !supL || !supR) return null;
  if (Math.abs(supL.surfaceY - supC.surfaceY) > 36 || Math.abs(supR.surfaceY - supC.surfaceY) > 36) return null;

  const surfaceY = supC.surfaceY;
  if (surfaceY - entityH < 10) return null;

  if (arenaKey === 'ARENA_3') {
    const cx = candX + entityW * 0.5;
    if (cx >= 1560 && cx <= 2840 && surfaceY >= 1250) return null;
  } else if (arenaKey === 'ARENA_5') {
    const crane = arena5State.crane;
    if (crane && crane.shape && (crane.phase === 'WARNING' || crane.phase === 'FALLING')) {
      const cLeft = crane.dropX - 20;
      const cRight = crane.dropX + (crane.shape.w || 1) * CELL_SIZE + 20;
      if (candX + entityW >= cLeft && candX <= cRight) return null;
    }
  }

  if (hasSpawnBodyCollision(candX, surfaceY, entityW, entityH, platforms, customObstacles, arenaKey, groundY)) {
    return null;
  }
  if (hasOverheadBlock(candX, surfaceY, entityW, entityH, platforms, arenaKey, groundY, 12)) {
    return null;
  }

  return supC;
}

function applyGroundedPose(entity, x, surfaceY, platform, facing, arenaKey, activeArena, groundY) {
  const h = entity.h || entity.currentClass?.body?.h || 70;
  entity.x = x;
  entity.y = surfaceY - h;
  resetCharacterPoseToStanding(entity, { facing, onGround: true });
  entity.currentGroundY = surfaceY;
  entity.lastGroundedFloorY = surfaceY;
  entity.currentPlatform = platform || null;
  entity.respawnTimer = 0;
  entity.hp = entity.maxHp || entity.currentClass?.stats?.hp || 100;
  entity.groundY = groundY;
  return { x: entity.x, y: entity.y, surfaceY, platform, facing };
}

/**
 * Ustawia pojedyncza postac dokladnie na bezpiecznej powierzchni z przeswitem >= entity.h + 12.
 */
export function groundEntityAtSafeSpawn(entity, candidateSpawn, activeArena, platforms = [], customObstacles = [], groundY = 1000, fallbackSpawns = []) {
  if (!entity) return null;
  const arenaKey = normalizeSpawnArenaKeyBase(activeArena);
  const w = entity.w || entity.currentClass?.body?.w || 26;
  const h = entity.h || entity.currentClass?.body?.h || 70;

  const trySpawnPoint = (sp, offsets = [0, -45, 45, -90, 90, -140, 140]) => {
    if (!sp || typeof sp.x !== 'number') return null;
    const baseY = typeof sp.y === 'number' ? sp.y : (groundY - h);
    const refFeetY = baseY + h;
    const facing = sp.facing !== undefined ? sp.facing : (sp.x < 2000 ? 1 : -1);
    for (let i = 0; i < offsets.length; i++) {
      const candX = sp.x + offsets[i];
      const sup = findGroundedSurfaceForCandidate(candX, refFeetY, w, h, activeArena, platforms, customObstacles, groundY, 220);
      if (sup) {
        return applyGroundedPose(entity, candX, sup.surfaceY, sup.platform, facing, arenaKey, activeArena, groundY);
      }
    }
    return null;
  };

  const direct = trySpawnPoint(candidateSpawn);
  if (direct) return direct;

  const pool = [
    ...(Array.isArray(fallbackSpawns) ? fallbackSpawns : []),
    ...(Array.isArray(activeArena?.spawns) ? activeArena.spawns : [])
  ];
  for (let i = 0; i < pool.length; i++) {
    const res = trySpawnPoint(pool[i], [0, -55, 55, -110, 110]);
    if (res) return res;
  }

  // Pelne skanowanie dostepnych platform / kolumn / brzegow
  if (Array.isArray(platforms)) {
    for (let i = 0; i < platforms.length; i++) {
      const plat = platforms[i];
      if (!isPlatformUsable(plat) || plat.isCover || plat.isVine) continue;
      const bnds = getPlatformXSpan(plat);
      if (bnds.maxX - bnds.minX < w + 24) continue;
      for (let px = bnds.minX + 24; px <= bnds.maxX - w - 24; px += 90) {
        const topY = getPlatformTopAtX(plat, px + w * 0.5, groundY);
        const sup = findGroundedSurfaceForCandidate(px, topY, w, h, activeArena, platforms, customObstacles, groundY, 120);
        if (sup) {
          return applyGroundedPose(entity, px, sup.surfaceY, sup.platform, px < 1800 ? 1 : -1, arenaKey, activeArena, groundY);
        }
      }
    }
  }

  if (arenaKey === 'ARENA_3') {
    for (let px = 320; px <= 4080; px += 140) {
      const supY = getSafeSurfaceBelow(px + w * 0.5, groundY - 40, 'ARENA_3');
      if (supY !== null) {
        const sup = findGroundedSurfaceForCandidate(px, supY, w, h, activeArena, platforms, customObstacles, groundY, 120);
        if (sup) {
          return applyGroundedPose(entity, px, sup.surfaceY, sup.platform, px < 2200 ? 1 : -1, arenaKey, activeArena, groundY);
        }
      }
    }
  }

  const fbX = candidateSpawn?.x ?? START_X;
  const fbY = (arenaKey === 'ARENA_5') ? (arena5State.currentFloorY || BASE_FLOOR_Y) : groundY;
  return applyGroundedPose(entity, fbX, fbY, null, candidateSpawn?.facing || 1, arenaKey, activeArena, groundY);
}

const ARENA2_MIN_START_DIST = 500;

function getMinDistToPositions(sp, usedPositions) {
  if (!usedPositions || usedPositions.length === 0) return Infinity;
  let minD = Infinity;
  for (let i = 0; i < usedPositions.length; i++) {
    const u = usedPositions[i];
    const d = Math.hypot((sp.x || 0) - u.x, (sp.y || 0) - u.y);
    if (d < minD) minD = d;
  }
  return minD;
}

/**
 * Wybiera unikalny punkt spawnu dla Areny 2 metoda farthest-first z preferencja
 * strony druzyny w TDM (CYAN: zachod, ORANGE: wschod) oraz twardym min. odstepem.
 */
function pickArena2SpreadSpawnIndex(spawns, usedIndices, usedPositions, options = {}) {
  const { preferSide = null, minDistTarget = ARENA2_MIN_START_DIST, midX = 2000 } = options;
  if (!Array.isArray(spawns) || spawns.length === 0) return -1;

  const pickBest = (requireUnused, requireSide, requireMinDist) => {
    let bestIdx = -1;
    let bestMinDist = -1;
    for (let i = 0; i < spawns.length; i++) {
      if (requireUnused && usedIndices.has(i)) continue;
      const sp = spawns[i];
      if (!sp || typeof sp.x !== 'number' || typeof sp.y !== 'number') continue;
      if (requireSide !== null) {
        const isLeft = sp.x < midX;
        if (requireSide === 'LEFT' && !isLeft) continue;
        if (requireSide === 'RIGHT' && isLeft) continue;
      }
      const d = getMinDistToPositions(sp, usedPositions);
      if (requireMinDist && d < minDistTarget) continue;
      if (d > bestMinDist) {
        bestMinDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  };

  let idx = -1;
  if (preferSide) {
    idx = pickBest(true, preferSide, true);
    if (idx !== -1) return idx;
  }
  idx = pickBest(true, null, true);
  if (idx !== -1) return idx;
  if (preferSide) {
    idx = pickBest(true, preferSide, false);
    if (idx !== -1) return idx;
  }
  idx = pickBest(true, null, false);
  if (idx !== -1) return idx;
  return pickBest(false, null, false);
}

function orderSpawnsFarthestFirst(spawns, usedPositions) {
  if (!Array.isArray(spawns) || spawns.length === 0) return [];
  if (!usedPositions || usedPositions.length === 0) return spawns;
  return [...spawns].sort((a, b) => getMinDistToPositions(b, usedPositions) - getMinDistToPositions(a, usedPositions));
}

/**
 * Rozmieszcza i uziemia gracza oraz wszystkie aktywne boty na starcie/resecie meczu.
 */
export function groundMatchCombatants(activeArena, playerObj = null, activeBots = [], platforms = [], customObstacles = [], groundY = 1000, isClientFn = null, isFFA = false) {
  const arenaKey = normalizeSpawnArenaKeyBase(activeArena);
  const spawns = Array.isArray(activeArena?.spawns) ? activeArena.spawns : [];
  const arena2MidX = (activeArena?.width || 4000) * 0.5;
  const arena2UsedIndices = new Set();
  const arena2UsedPositions = [];
  const isCtfActive = Boolean(ctfState && ctfState.active);
  const ctfMidX = isCtfActive ? ((ctfState.flags.blue.baseX + ctfState.flags.red.baseX) * 0.5) : arena2MidX;

  if (playerObj) {
    const isClient = typeof isClientFn === 'function' ? !!isClientFn(playerObj) : false;
    const playerIsOrange = !isFFA && playerObj.team === 'ORANGE';
    let pIdx = isClient ? 1 : 0;
    if (isCtfActive && spawns.length >= 2) {
      const targetBaseX = playerIsOrange ? ctfState.flags.red.baseX : ctfState.flags.blue.baseX;
      const targetBaseY = playerIsOrange ? ctfState.flags.red.baseY : ctfState.flags.blue.baseY;
      let bestDist = Infinity;
      for (let i = 0; i < spawns.length; i++) {
        const d = Math.hypot((spawns[i].x || 0) - targetBaseX, (spawns[i].y || 0) - targetBaseY);
        if (d < bestDist) {
          bestDist = d;
          pIdx = i;
        }
      }
    } else if (arenaKey === 'ARENA_1') pIdx = (spawns.length >= 4) ? (isClient ? 2 : 0) : (isClient ? 1 : 0);
    else if (arenaKey === 'ARENA_5') pIdx = isClient ? 2 : 0;
    else if (arenaKey === 'ARENA_2' && spawns.length >= 2) {
      if (isClient) {
        let bestFarIdx = 1;
        let bestFarDist = -1;
        const p0 = spawns[0];
        for (let i = 1; i < spawns.length; i++) {
          const d = Math.hypot((spawns[i].x || 0) - (p0.x || 0), (spawns[i].y || 0) - (p0.y || 0));
          if (d > bestFarDist) {
            bestFarDist = d;
            bestFarIdx = i;
          }
        }
        pIdx = bestFarIdx;
      } else {
        pIdx = 0;
      }
    }
    const preferred = spawns[pIdx] || spawns[0] || { x: isClient ? 1200 : 400, y: groundY - (playerObj.h || 70), facing: isClient ? -1 : 1 };
    const fallbackOrder = (arenaKey === 'ARENA_2' && spawns.length > 0)
      ? orderSpawnsFarthestFirst(spawns, [preferred])
      : spawns;
    groundEntityAtSafeSpawn(playerObj, {
      ...preferred,
      facing: preferred.facing !== undefined ? preferred.facing : (playerIsOrange ? -1 : (isClient ? -1 : 1))
    }, activeArena, platforms, customObstacles, groundY, fallbackOrder);
    playerObj.isIntro = false;
    if (arenaKey === 'ARENA_2') {
      if (spawns[pIdx]) arena2UsedIndices.add(pIdx);
      arena2UsedPositions.push({ x: playerObj.x, y: playerObj.y });
    }
  }

  const botList = Array.isArray(activeBots) ? activeBots : [];
  for (let idx = 0; idx < botList.length; idx++) {
    const b = botList[idx];
    if (!b) continue;
    b.active = true;
    b.isHolstered = false;
    b.holsterWeight = 0;

    const isCyan = (b.team === 'CYAN');
    const stepShift = (Math.floor(idx / 2) + 1) * 55;
    let cand = null;
    let fallbackPool = spawns;

    if (arenaKey === 'ARENA_1') {
      if (isFFA && spawns.length > 0) {
        const s = spawns[(idx + 1) % spawns.length] || spawns[0];
        cand = { x: s.x, y: s.y, facing: s.facing !== undefined ? s.facing : (s.x < 2000 ? 1 : -1) };
      } else {
        const s = isCyan ? (spawns[idx % 2 === 0 ? 0 : 1] || spawns[0]) : (spawns[idx % 2 === 0 ? 2 : 3] || spawns[2] || spawns[0]);
        const shift = (idx >= 2) ? (idx % 2 === 0 ? 36 : -36) : 0;
        cand = { x: (s?.x ?? 1120) + shift, y: s?.y ?? 2028, facing: isCyan ? 1 : -1 };
      }
    } else if (arenaKey === 'ARENA_5') {
      if (isCtfActive) {
        const ownBaseX = isCyan ? ctfState.flags.blue.baseX : ctfState.flags.red.baseX;
        const floorY = (arena5State.currentFloorY || BASE_FLOOR_Y) - (b.h || 70);
        const offset = (idx % 4) * 34 * (isCyan ? 1 : -1);
        cand = { x: Math.max(120, Math.min(1480, ownBaseX + offset)), y: floorY, facing: isCyan ? 1 : -1 };
      } else {
        const base = spawns[(idx + 1) % Math.max(1, spawns.length)] || { x: 800, y: (arena5State.currentFloorY || BASE_FLOOR_Y) - (b.h || 70), facing: -1 };
        cand = { x: base.x + ((idx % 2 === 0 ? -1 : 1) * ((idx + 1) * 28)), y: base.y, facing: (idx % 2 === 0) ? -1 : 1 };
      }
    } else if (arenaKey === 'ARENA_4') {
      const a4MidX = (activeArena?.bounds?.maxX ?? activeArena?.width ?? 7600) * 0.5;
      if (isFFA && spawns.length > 0) {
        const s = spawns[(idx + 1) % spawns.length] || spawns[0];
        cand = { x: s.x, y: s.y, facing: s.facing !== undefined ? s.facing : (s.x < a4MidX ? 1 : -1) };
      } else {
        const sideSpawns = spawns.filter(s => s && (isCyan ? (s.team === 'CYAN' || s.x < a4MidX) : (s.team === 'ORANGE' || s.x >= a4MidX)));
        const pool = sideSpawns.length > 0 ? sideSpawns : spawns;
        const s = pool[(idx + 1) % Math.max(1, pool.length)] || { x: isCyan ? 2330 : 4780, y: 816, facing: isCyan ? 1 : -1 };
        cand = { x: s.x, y: s.y, facing: isCyan ? 1 : -1 };
      }
    } else if (arenaKey === 'ARENA_3') {
      if (isFFA && spawns.length > 2) {
        const s = spawns[((idx + 1) % (spawns.length - 1)) + 1] || spawns[1];
        cand = { x: s.x, y: s.y, facing: s.facing || (s.x < 2200 ? 1 : -1) };
      } else {
        const base = isCyan ? (spawns[0] || { x: 1050, y: 1130, facing: 1 }) : (spawns[1] || { x: 3350, y: 1130, facing: -1 });
        cand = { x: base.x + (isCyan ? -stepShift : stepShift), y: base.y, facing: isCyan ? 1 : -1 };
      }
    } else {
      if (spawns.length >= 2) {
        const preferSide = isFFA ? null : (isCyan ? 'LEFT' : 'RIGHT');
        const chosenIdx = pickArena2SpreadSpawnIndex(spawns, arena2UsedIndices, arena2UsedPositions, {
          preferSide,
          minDistTarget: isCtfActive ? 220 : ARENA2_MIN_START_DIST,
          midX: ctfMidX
        });
        const s = (chosenIdx >= 0 ? spawns[chosenIdx] : null) || spawns[idx % spawns.length];
        if (chosenIdx >= 0) arena2UsedIndices.add(chosenIdx);
        cand = { x: s.x, y: s.y, facing: s.facing !== undefined ? s.facing : (s.x < arena2MidX ? 1 : -1) };
        fallbackPool = orderSpawnsFarthestFirst(spawns, arena2UsedPositions);
      } else {
        const base = isCyan ? (spawns[0] || { x: 260, y: 168, facing: 1 }) : (spawns[1] || { x: 3640, y: 2255, facing: -1 });
        cand = { x: base.x + (isCyan ? stepShift : -stepShift), y: base.y, facing: isCyan ? 1 : -1 };
      }
    }

    groundEntityAtSafeSpawn(b, cand, activeArena, platforms, customObstacles, groundY, fallbackPool);
    if (arenaKey === 'ARENA_2') {
      arena2UsedPositions.push({ x: b.x, y: b.y });
    }
  }
}
