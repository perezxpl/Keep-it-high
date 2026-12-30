// =========================================================================
// OBSTACLES/PLAYERPHYSICS.JS - KOLIZJE GRACZA Z PLATFORMAMI, DRABINAMI I PRZESZKODAMI
// Wydzielony moduł z js/obstacles.js
// =========================================================================

import {
  triggerScreenShake,
  spawnJetpackSparks,
  spawnDroppedWeapon,
  spawnGroundPuff,
  isGroundAt
} from '../world.js';
import { getActiveArena } from '../arenas/index.js';
import { ACID_SURGE_SYSTEM } from '../arenas/arena2.js';
import {
  customObstacles,
  spawnObstacleSparks,
  activeArenaId,
  ARENA_PLATFORMS,
  getPlatformBounds,
  getPlatformSurfaceInfo,
  getPlatformSurfaceY
} from './state.js';
import { getRiverbankGroundY } from '../arenas/arena3/state.js';
import { executeEnforcerGroundSlamImpact } from '../classes/enforcer.js';
import { hazardsState } from '../hazards/state.js';
import {
  WALKABLE_POLYGON_NY_THRESHOLD,
  resolveAABBvsClosedPolygon,
  getWalkablePolygonSurfaceYAtX,
  isPlatformDropThroughAllowed,
  resolveSolidRectSeamBevel
} from './polygonCollision.js';
import { recordHitboxHeightVisualOffset, applyLandingFeedback } from '../player/movementFeel.js';
import { getPlayerColliderHeight, setPlayerGroundNormal, setPlayerGroundNormalFromSlope, clearPlayerGroundNormal } from '../player/postureClearance.js';

const MAX_SUBSTEP_PX = 6;
const MAX_SUBSTEPS = 8;
const _polyOptsScratch = { prevBottom: 0, prevTop: 0, prevX: 0, prevY: 0, vy: 0 };
const _walkPolyOptsScratch = {
  vy: 0, headY: 0, wasGrounded: false, oneWay: false,
  isGroundedStep: false, maxStepUp: 28, maxRetentionDiff: 36, horizEps: 8
};
const _seamBevelScratch = { x: 0, y: 0, dir: 0 };
const _stepUpOptsScratch = {
  vy: 0, headY: 0, wasGrounded: true, oneWay: false,
  isGroundedStep: true, maxStepUp: 12, maxRetentionDiff: 12, horizEps: 4
};
const _substepState = {
  landed: false,
  landedSurface: null,
  landedSlope: 0,
  landedWorldSlope: 0,
  landedNx: 0,
  landedNy: -1,
  hasNormal: false,
  landedPlatform: null,
  impactVy: 0,
  collided: false
};

function isWideTerrainSkip(plat) {
  if (plat.id === 'ground_left' || plat.id === 'ground_right' ||
      plat.id === 'riverbank_left_oval' || plat.id === 'riverbank_right_oval' ||
      plat.isTerrain || plat.kind === 'floor') {
    return true;
  }
  return (plat.w > 600 && !plat.isWall && !plat.isClosedPolygon && plat.kind !== 'tunnel_shell' && plat.kind !== 'pipe_h');
}

function resolveSolidRectSwept(p, plat, bnds, pW, colH, stepPrevX, stepPrevY, isA5, state, groundY) {
  const prevLeft = stepPrevX;
  const prevRight = stepPrevX + pW;
  const prevTop = stepPrevY;
  const prevBottom = stepPrevY + colH;
  const wasAbove = (prevBottom <= bnds.minY + 2);
  const wasBelow = (prevTop >= bnds.maxY - 2);
  const wasLeft = (prevRight <= bnds.minX + 2);
  const wasRight = (prevLeft >= bnds.maxX - 2);

  const dx = p.x - stepPrevX;
  const dy = p.y - stepPrevY;

  let hitSide = 0; // 1=top, 2=bottom, 3=left, 4=right
  if (wasAbove && !wasBelow) {
    if (wasLeft && dx > 0 && dy > 0) {
      const tY = (bnds.minY - prevBottom) / dy;
      const tX = (bnds.minX - prevRight) / dx;
      hitSide = (tY >= tX) ? 1 : 3;
    } else if (wasRight && dx < 0 && dy > 0) {
      const tY = (bnds.minY - prevBottom) / dy;
      const tX = (bnds.maxX - prevLeft) / dx;
      hitSide = (tY >= tX) ? 1 : 4;
    } else {
      hitSide = 1;
    }
  } else if (wasBelow && !wasAbove) {
    if (wasLeft && dx > 0 && dy < 0) {
      const tY = (bnds.maxY - prevTop) / dy;
      const tX = (bnds.minX - prevRight) / dx;
      hitSide = (tY >= tX) ? 2 : 3;
    } else if (wasRight && dx < 0 && dy < 0) {
      const tY = (bnds.maxY - prevTop) / dy;
      const tX = (bnds.maxX - prevLeft) / dx;
      hitSide = (tY >= tX) ? 2 : 4;
    } else {
      hitSide = 2;
    }
  } else if (wasLeft && !wasRight) {
    hitSide = 3;
  } else if (wasRight && !wasLeft) {
    hitSide = 4;
  } else {
    // Fallback when already overlapping at substep start: push along shortest axis, biased toward stepPrev side
    const penTop = (p.y + colH) - bnds.minY;
    const penBot = bnds.maxY - p.y;
    const penLeft = (p.x + pW) - bnds.minX;
    const penRight = bnds.maxX - p.x;
    const prevCx = prevLeft + pW * 0.5;
    const prevCy = prevTop + colH * 0.5;
    const rectCx = (bnds.minX + bnds.maxX) * 0.5;
    const rectCy = (bnds.minY + bnds.maxY) * 0.5;
    const minY = penTop <= penBot ? penTop : penBot;
    const minX = penLeft <= penRight ? penLeft : penRight;
    if (minY <= minX) {
      if (Math.abs(penTop - penBot) <= 6) hitSide = (prevCy <= rectCy) ? 1 : 2;
      else hitSide = (penTop <= penBot) ? 1 : 2;
    } else {
      if (Math.abs(penLeft - penRight) <= 6) hitSide = (prevCx <= rectCx) ? 3 : 4;
      else hitSide = (penLeft <= penRight) ? 3 : 4;
    }
  }

  const bevelAxis = resolveSolidRectSeamBevel(p.x, p.y, pW, colH, bnds, stepPrevX, stepPrevY, p.vx, p.vy, hitSide, plat, ARENA_PLATFORMS, groundY, isA5, _seamBevelScratch);
  if (bevelAxis === 2) {
    p.y = _seamBevelScratch.y;
    if ((_seamBevelScratch.dir < 0 && p.vy > 0) || (_seamBevelScratch.dir > 0 && p.vy < 0)) p.vy = 0;
    state.collided = true;
    return;
  }
  if (bevelAxis === 1) {
    p.x = _seamBevelScratch.x;
    if ((_seamBevelScratch.dir < 0 && p.vx > 0) || (_seamBevelScratch.dir > 0 && p.vx < 0)) p.vx = 0;
    if (typeof p.airVx === 'number' && ((_seamBevelScratch.dir < 0 && p.airVx > 0) || (_seamBevelScratch.dir > 0 && p.airVx < 0))) p.airVx = 0;
    state.collided = true;
    return;
  }

  state.collided = true;
  if (hitSide === 1) {
    if (isA5 && plat.isA5Block && plat.topExposed === false) return;
    const prevVy = p.vy || 0;
    p.y = bnds.minY - colH;
    if (p.vy > 0) p.vy = 0;
    if (state.landedSurface === null || bnds.minY < state.landedSurface) {
      state.landed = true;
      state.landedSurface = bnds.minY;
      state.landedSlope = 0;
      state.landedWorldSlope = 0;
      state.landedPlatform = plat;
      state.impactVy = Math.max(state.impactVy, prevVy);
    }
  } else if (hitSide === 2) {
    p.y = bnds.maxY;
    if (p.vy < 0) p.vy = 0;
    if (p.rocketBoots?.dashing && p.rocketBoots.dashDirY < -0.1) {
      p.rocketBoots.dashing = false;
    }
    if (p.raptorFlight?.jukeTimer > 0 && p.raptorFlight.jukeDirY < -0.1) {
      p.raptorFlight.jukeTimer = 0;
    }
  } else if (hitSide === 3) {
    p.x = bnds.minX - pW;
    if (p.vx > 0) p.vx = 0;
    if (typeof p.airVx === 'number' && p.airVx > 0) p.airVx = 0;
  } else {
    p.x = bnds.maxX;
    if (p.vx < 0) p.vx = 0;
    if (typeof p.airVx === 'number' && p.airVx < 0) p.airVx = 0;
  }
}

// =========================================================================
// OBSŁUGA LĄDOWANIA I ZESKOKU (DROP-THROUGH)
// =========================================================================
let _jpCacheArr = null, _jpCacheLen = -1, _jpCacheHead = null, _jpCacheHas = false;

export function checkPlayerPlatformLanding(p, groundY) {
  if (!p) return;

  if (p.boostCooldown > 0) p.boostCooldown--;
  if (p.laserCooldown > 0) p.laserCooldown--;

  if (!Number.isFinite(p.vx)) p.vx = 0;
  if (!Number.isFinite(p.vy)) p.vy = 0;
  if (!Number.isFinite(p.x)) p.x = 200;
  if (!Number.isFinite(p.y)) p.y = 200;
  p.vx = Math.max(-28, Math.min(28, p.vx));
  p.vy = Math.max(-28, Math.min(28, p.vy));

  const colH = getPlayerColliderHeight(p);
  let centerX = p.x + p.w / 2;

  // Korekta wysokości przy zmianie stanu (stagger / wstawanie ze staggara / prone oraz kładzenie się):
  // Gdy postać wstaje ze staggara lub z prone i jej hitbox rośnie w dół o deltaH = colH - p.lastColH:
  // Zawsze (niezależnie od onGround) przesuń p.y -= deltaH, aby stopy nie wbiły się w podłoże/klocek pod spodem.
  // Gdy hitbox maleje (kładzenie się), natychmiast wyrównaj p.y do podłoża, zachowując kontakt z klockiem/ziemią.
  if (typeof p.lastColH === 'number') {
    if (colH > p.lastColH) {
      const deltaH = colH - p.lastColH;
      p.y -= deltaH;
      recordHitboxHeightVisualOffset(p, deltaH);
    } else if (colH < p.lastColH && p.onGround) {
      p.y = (typeof p.currentGroundY === 'number') ? (p.currentGroundY - colH) : (p.y + (p.lastColH - colH));
    }
  }
  p.lastColH = colH;
  if (p.onGround && typeof p.currentGroundY === 'number' && p.y + colH > p.currentGroundY) {
    p.y = p.currentGroundY - colH;
    if (p.vy > 0) p.vy = 0;
  }

  const frameDx = p.vx || 0;
  const frameDy = p.vy || 0;
  const frameStartX = p.x - frameDx;
  const frameStartY = p.y - frameDy;
  const frameMaxDisp = Math.max(Math.abs(frameDx), Math.abs(frameDy));
  const needsAdaptiveSubstep = frameMaxDisp > MAX_SUBSTEP_PX;

  let feetY = p.y + colH;
  if (!p.dropThroughTimer || p.dropThroughTimer <= 0) {
    p.dropThroughPlatform = null;
    p.dropThroughTimer = 0;
  }
  const wantDrop = (p.dropThroughTimer > 0);
  const wasGrounded = !!(p.onGround && !p.isJumping);

  const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const isA1 = (curArena?.id === 'arena-1' || activeArenaId === 'ARENA_1' || activeArenaId === 'arena-1' || activeArenaId === 'HALLELUJAH_MOUNTAINS');
  const isA5 = (curArena?.id === 'arena-5' || activeArenaId === 'ARENA_5' || activeArenaId === 'arena-5' || activeArenaId === 'PREFAB_TOWER');
  const isA4 = (curArena?.id === 'arena-4' || activeArenaId === 'ARENA_4' || activeArenaId === 'arena-4' || activeArenaId === 'ARENA_4_ORBITAL_BELT' || activeArenaId === 'ARENA_4_CANYON_DAM');
  const isA3 = (curArena?.id === 'arena-3' || activeArenaId === 'ARENA_3' || activeArenaId === 'ARENA_FOUNDRY' || activeArenaId === 'arena-3');
  const isA2 = (curArena?.id === 'arena-2' || activeArenaId === 'ARENA_2' || activeArenaId === 'ARENA_2_PANDORA' || activeArenaId === 'arena-2' || activeArenaId === 'ARENA_2_SECTOR_X');
  const hasNoFloor = isA3 || isA2 || isA1 || isA4;

  if (wantDrop && p.onGround && p.currentPlatform) {
    const curPlat = p.currentPlatform;
    const isDropAllowed = isPlatformDropThroughAllowed(curPlat);
    if (isDropAllowed) {
      p.dropThroughPlatform = curPlat;
      p.dropThroughTimer = Math.max(p.dropThroughTimer || 0, 22);
      p._dropThroughOriginY = (typeof p.currentGroundY === 'number') ? p.currentGroundY : feetY;
      p.currentPlatform = null;
      p.onGround = false;
      p.isJumping = true;
      p.isCrouching = false;
      p.y += 4;
      p.vy = Math.max(p.vy || 0, 4.5);
      p.airVx = p.vx;
      p.currentGroundY = hasNoFloor ? null : groundY;
      return;
    }
  }

  // Obsługa wyrzutni / gejzerów na platformach areny (np. industrial steam vents w tunelu Areny 3)
  if (!isA5 && ARENA_PLATFORMS.length > 0) {
    if (_jpCacheArr !== ARENA_PLATFORMS || _jpCacheLen !== ARENA_PLATFORMS.length || _jpCacheHead !== ARENA_PLATFORMS[0]) {
      _jpCacheArr = ARENA_PLATFORMS; _jpCacheLen = ARENA_PLATFORMS.length; _jpCacheHead = ARENA_PLATFORMS[0];
      _jpCacheHas = false;
      for (let ji = 0; ji < ARENA_PLATFORMS.length; ji++) {
        const jp = ARENA_PLATFORMS[ji];
        if (jp && (jp.isJumpPad || jp.type === 'jump_pad')) { _jpCacheHas = true; break; }
      }
    }
    if (_jpCacheHas) {
      for (const plat of ARENA_PLATFORMS) {
        if (plat && (plat.isJumpPad || plat.type === 'jump_pad')) {
          const topY = (plat.y !== undefined) ? plat.y : (groundY - (plat.relY || 0));
          if (centerX >= plat.x - 6 && centerX <= plat.x + plat.w + 6) {
            if (feetY >= topY - 14 && feetY <= topY + Math.max(22, p.vy + 12)) {
              p.y = topY - p.h - 4;
              p.vy = plat.launchVy || -12.5;
              p.isJumping = true;
              p.onGround = false;
              p.currentPlatform = null;
              p.isCrouching = false;
              p.airVx = p.vx;
              triggerScreenShake(5.0);
              spawnJetpackSparks(centerX, topY, 0, 8);
              return;
            }
          }
        }
      }
    }
  }

  if (!isA5) {
    for (const obs of customObstacles) {
      const topY = obs.y !== undefined ? obs.y : (groundY - obs.relY);
      const bottomY = topY + obs.h;

      if (obs.type === 'jump_pad') {
        if (centerX >= obs.x - 6 && centerX <= obs.x + obs.w + 6) {
          if (feetY >= topY - 14 && feetY <= topY + Math.max(22, p.vy + 12)) {
            p.y = topY - p.h - 4;
            p.vy = -12.5;
            p.isJumping = true;
            p.isCrouching = false;
            p.airVx = p.vx;
            triggerScreenShake(5.0);
            spawnJetpackSparks(centerX, topY, 0, 6);
            return;
          }
        }
      } else if (obs.type === 'speed_booster_pad') {
        if (centerX >= obs.x && centerX <= obs.x + obs.w && feetY >= topY - 8 && feetY <= topY + 12) {
          if (!p.boostCooldown || p.boostCooldown <= 0) {
            const facing = p.facing || (p.vx >= 0 ? 1 : -1);
            p.vx += facing * 8.5;
            p.boostCooldown = 18;
            spawnJetpackSparks(centerX, topY, facing, 5);
            triggerScreenShake(3.0);
          }
        }
      } else if (obs.type === 'gravity_lift') {
        if (p.x + p.w > obs.x && p.x < obs.x + obs.w && feetY > topY && p.y < bottomY) {
          p.vy = Math.max(-6.5, p.vy - 0.7);
          p.isJumping = true;
          p.airVx = p.vx;
          spawnJetpackSparks(centerX, p.y + p.h, 0, 1);
        }
      } else if (obs.type === 'cyber_bumper') {
        const cx = obs.x + obs.w / 2;
        const cy = topY + obs.h / 2;
        const px = p.x + p.w / 2;
        const py = p.y + p.h / 2;
        const bdist = Math.hypot(px - cx, py - cy);
        if (bdist < 20 + 16) {
          const nx = bdist > 0.001 ? (px - cx) / bdist : 0;
          const ny = bdist > 0.001 ? (py - cy) / bdist : -1;
          p.x = cx + nx * 38 - p.w / 2;
          p.y = cy + ny * 38 - p.h / 2;
          p.vx = nx * 15.0;
          p.vy = ny * 15.0;
          p.isJumping = true;
          obs.hitTimer = 14;
          triggerScreenShake(5.0);
          spawnJetpackSparks(cx + nx * 20, cy + ny * 20, 0, 8);
        }
      } else if (obs.type === 'barbed_wire') {
        if (p.x + p.w > obs.x && p.x < obs.x + obs.w && feetY >= topY && p.y <= bottomY) {
          p.vx *= 0.45;
          obs.wireDmgTick = (obs.wireDmgTick || 0) + 1;
          if (obs.wireDmgTick % 18 === 0 && (!p.spawnProtectionTimer || p.spawnProtectionTimer <= 0)) {
            p.hp = Math.max(0, (p.hp !== undefined ? p.hp : 100) - 1);
            if (p.hp <= 0 && !p.isDead) {
              p.isDead = true;
              p.respawnTimer = 180;
              p.hasHead = true;
              p.isGibbed = false;
              p.corpseAngle = 0;
              if (p.currentWeapon) spawnDroppedWeapon(p.x + p.w / 2, p.y + 20, p.vx, -3, p.currentWeapon, p.facing);
            }
          }
        }
      } else if (obs.type === 'laser_gate') {
        if (p.x + p.w > obs.x && p.x < obs.x + obs.w && feetY > topY && p.y < bottomY) {
          if (!p.laserCooldown || p.laserCooldown <= 0) {
            if (!p.spawnProtectionTimer || p.spawnProtectionTimer <= 0) {
              p.hp = Math.max(0, (p.hp !== undefined ? p.hp : 100) - 15);
            }
            p.laserCooldown = 30;
            triggerScreenShake(4.0);
            spawnObstacleSparks(obs.x + obs.w / 2, p.y + p.h / 2, 0, -1, 6);
            if (p.hp <= 0 && !p.isDead) {
              p.isDead = true;
              p.respawnTimer = 180;
              p.hasHead = true;
              p.isGibbed = false;
              p.corpseAngle = 0;
              if (p.currentWeapon) spawnDroppedWeapon(p.x + p.w / 2, p.y + 20, p.vx, -3, p.currentWeapon, p.facing);
            }
          }
        }
      }
    }
  }

  // =========================================================================
  // ADAPTACYJNY SUB-STEPPING (ochrona przed tunelowaniem na Turbo i przy szybkim spadaniu)
  // Dla normalnego chodu (max(|dx|,|dy|) <= 6 px) nie wykonuje sie zadna petla podkrokow.
  // =========================================================================
  let landedSurface = null;
  let landedSlope = 0;
  let landedWorldSlope = 0;
  let landedNx = 0, landedNy = -1, landedHasNormal = false;
  let landedPlatform = null;
  let substepImpactVy = null;

  const MAX_STEP_UP_PX = 12;
  const canMicroStepUp = () => (
    Math.abs(p.vx || 0) > 0.05 &&
    (p.onGround || (p.coyoteTimer || 0) > 0) &&
    !p.isDead &&
    !p.isProne &&
    (p.staggerTimer || 0) <= 0 &&
    !(p.isJumping && (p.vy || 0) < -0.5)
  );
  const isStepUpHeadClear = (pX, targetY, pW, cH, ignorePlat) => {
    const headH = Math.max(4, Math.min(cH - 4, 24));
    for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
      const other = ARENA_PLATFORMS[i];
      if (!other || other === ignorePlat || other.solid === false || other.blocksMovement === false || other.oneWay) continue;
      if (!(other.blocksCeiling || other.isWall || other.isA5Block || other.isClosedPolygon)) continue;
      const ob = getPlatformBounds(other);
      if (pX + pW <= ob.minX + 1 || pX >= ob.maxX - 1 || targetY + cH - 4 <= ob.minY + 1 || targetY >= ob.maxY - 1) continue;
      if (other.isClosedPolygon && Array.isArray(other.polygon)) {
        if (resolveAABBvsClosedPolygon(pX + 1, targetY, Math.max(2, pW - 2), headH, other.polygon, ob)) return false;
      } else {
        return false;
      }
    }
    return true;
  };

  if (needsAdaptiveSubstep) {
    const pW = p.w || 24;
    const numSteps = Math.min(MAX_SUBSTEPS, Math.ceil(frameMaxDisp / MAX_SUBSTEP_PX));
    const invSteps = 1 / numSteps;
    const useA2Bounds = isA2 && frameStartX >= 0 && (frameStartX + pW) <= 4000;
    const useA3TopBound = isA3 && frameStartY >= 0;

    _substepState.landed = false;
    _substepState.landedSurface = null;
    _substepState.landedSlope = 0;
    _substepState.landedWorldSlope = 0;
    _substepState.landedNx = 0; _substepState.landedNy = -1; _substepState.hasNormal = false;
    _substepState.landedPlatform = null;
    _substepState.impactVy = frameDy;
    _substepState.collided = false;

    p.x = frameStartX;
    p.y = frameStartY;

    for (let s = 0; s < numSteps; s++) {
      const stepPrevX = p.x;
      const stepPrevY = p.y;
      p.x += (p.vx || 0) * invSteps;
      p.y += (p.vy || 0) * invSteps;

      if (useA2Bounds) {
        if (p.x < 0) {
          p.x = 0;
          if (p.vx < 0) p.vx = 0;
          if (typeof p.airVx === 'number' && p.airVx < 0) p.airVx = 0;
        } else if (p.x + pW > 4000) {
          p.x = 4000 - pW;
          if (p.vx > 0) p.vx = 0;
          if (typeof p.airVx === 'number' && p.airVx > 0) p.airVx = 0;
        }
        if (p.y < 0 && frameStartY >= 0) {
          p.y = 0;
          if (p.vy < 0) p.vy = 0;
        }
      } else if (useA3TopBound && p.y < 0) {
        p.y = 0;
        if (p.vy < 0) p.vy = 0;
      }

      for (let pass = 0; pass < 2; pass++) {
        _substepState.collided = false;
        let pBottom = p.y + colH;

        for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
          const plat = ARENA_PLATFORMS[i];
          if (!plat || plat.solid === false || plat.blocksMovement === false || plat.isJumpPad || plat.type === 'jump_pad' || plat.isPlatform === false || plat.type === 'water') continue;
          if (isA5 && !plat.isA5Block && plat.id !== 'a5_base_floor' && !plat.isWall) continue;
          if (isA3 && plat.intact === false && plat.y >= 1310) continue;
          if (plat.oneWay) continue;

          if (p.dropThroughTimer > 0 && plat.intact !== false && !plat.isDebris) {
            const isDroppedPlat = (plat === p.dropThroughPlatform || (p.dropThroughPlatform && plat.id === p.dropThroughPlatform.id));
            if (isDroppedPlat) continue;
          }

          if (plat.isClosedPolygon && Array.isArray(plat.polygon)) {
            const bnds = getPlatformBounds(plat);
            if (p.x + pW <= bnds.minX || p.x >= bnds.maxX || pBottom <= bnds.minY || p.y >= bnds.maxY) continue;
            for (let iter = 0; iter < 4; iter++) {
              _polyOptsScratch.prevBottom = stepPrevY + colH;
              _polyOptsScratch.prevTop = stepPrevY;
              _polyOptsScratch.prevX = stepPrevX;
              _polyOptsScratch.prevY = stepPrevY;
              _polyOptsScratch.vy = p.vy || 0;
              const res = resolveAABBvsClosedPolygon(p.x, p.y, pW, colH, plat.polygon, bnds, _polyOptsScratch);
              if (!res || !res.hit) break;

              const nx = typeof res.nx === 'number' ? res.nx : (res.dx > 0 ? 1 : (res.dx < 0 ? -1 : 0));
              const ny = typeof res.ny === 'number' ? res.ny : (res.dy > 0 ? 1 : (res.dy < 0 ? -1 : 0));
              if (!plat.isCover && !plat.isWall && Math.abs(nx) > 0.35 && ((p.vx || 0) * nx < 0) && canMicroStepUp()) {
                const probeX = (p.vx > 0) ? (p.x + pW - 1) : (p.x + 1);
                _stepUpOptsScratch.vy = p.vy || 0;
                _stepUpOptsScratch.headY = p.y;
                _stepUpOptsScratch.maxStepUp = MAX_STEP_UP_PX;
                _stepUpOptsScratch.maxRetentionDiff = MAX_STEP_UP_PX;
                const surf = getWalkablePolygonSurfaceYAtX(plat.polygon, probeX, pBottom, stepPrevY + colH, _stepUpOptsScratch)
                  || getWalkablePolygonSurfaceYAtX(plat.polygon, p.x + pW * 0.5, pBottom, stepPrevY + colH, _stepUpOptsScratch);
                if (surf) {
                  const lift = pBottom - surf.surfaceY;
                  if (lift > 0 && lift <= MAX_STEP_UP_PX) {
                    const targetY = p.y - lift;
                    _polyOptsScratch.prevBottom = surf.surfaceY;
                    _polyOptsScratch.vy = 0;
                    if (
                      isStepUpHeadClear(p.x, targetY, pW, colH, plat) &&
                      !resolveAABBvsClosedPolygon(p.x, targetY - 0.5, pW, colH - 2, plat.polygon, bnds, _polyOptsScratch)
                    ) {
                      p.y = targetY;
                      pBottom = p.y + colH;
                      if (p.vy > 0) p.vy = 0;
                      _substepState.landed = true;
                      _substepState.landedSurface = surf.surfaceY;
                      _substepState.landedSlope = Number.isFinite(surf.slope) ? surf.slope : 0;
                      _substepState.landedWorldSlope = _substepState.landedSlope;
                      _substepState.landedNx = surf.nx || 0; _substepState.landedNy = surf.ny || -1; _substepState.hasNormal = typeof surf.ny === 'number';
                      _substepState.landedPlatform = plat;
                      break;
                    }
                  }
                }
              }

              _substepState.collided = true;
              const prevVyPoly = p.vy || 0;
              p.x += res.dx || 0;
              p.y += res.dy || 0;
              pBottom = p.y + colH;

              const vn = (p.vx || 0) * nx + (p.vy || 0) * ny;
              if (vn < 0) {
                p.vx = (p.vx || 0) - vn * nx;
                p.vy = (p.vy || 0) - vn * ny;
              }
              if (ny > 0.72 && (p.vy || 0) < 0) {
                p.vy = 0;
              }
              if (typeof p.airVx === 'number' && nx !== 0) {
                if (p.airVx * nx < 0) {
                  p.airVx = p.vx || 0;
                } else if (!p.onGround && Math.abs(p.vx || 0) > Math.abs(p.airVx) && Math.sign(p.vx || 0) === Math.sign(nx)) {
                  p.airVx = p.vx;
                }
              }
              if (ny > 0.55 && p.rocketBoots?.dashing && p.rocketBoots.dashDirY < -0.1) {
                p.rocketBoots.dashing = false;
              }
              if (ny > 0.55 && p.raptorFlight?.jukeTimer > 0 && p.raptorFlight.jukeDirY < -0.1) {
                p.raptorFlight.jukeTimer = 0;
              }
              if (ny < WALKABLE_POLYGON_NY_THRESHOLD && (p.vy || 0) >= -0.5) {
                if (p.vy > 0) p.vy = 0;
                _substepState.landed = true;
                _substepState.landedSurface = p.y + colH;
                _substepState.landedSlope = Math.abs(nx) > 1e-4 ? -(nx / ny) : 0;
                _substepState.landedWorldSlope = _substepState.landedSlope;
                _substepState.landedNx = nx; _substepState.landedNy = ny; _substepState.hasNormal = true;
                _substepState.landedPlatform = plat;
                _substepState.impactVy = Math.max(_substepState.impactVy, prevVyPoly);
              }
            }
            continue;
          }

          if (plat.isWall) {
            const topY = (plat.y !== undefined) ? plat.y : (groundY - (plat.relY || 0));
            const bottomY = topY + (plat.h || plat.thickness || 200);
            if (pBottom > topY + 4 && p.y < bottomY - 4 && p.x + pW > plat.x && p.x < plat.x + plat.w) {
              _substepState.collided = true;
              let pushLeft;
              if (plat.pushSide === 'left') pushLeft = true;
              else if (plat.pushSide === 'right') pushLeft = false;
              else if (stepPrevX + pW <= plat.x + 2) pushLeft = true;
              else if (stepPrevX >= plat.x + plat.w - 2) pushLeft = false;
              else pushLeft = ((p.x + pW) - plat.x) <= ((plat.x + plat.w) - p.x);

              if (pushLeft) {
                p.x = plat.x - pW;
                if (p.vx > 0) p.vx = 0;
                if (typeof p.airVx === 'number' && p.airVx > 0) p.airVx = 0;
              } else {
                p.x = plat.x + plat.w;
                if (p.vx < 0) p.vx = 0;
                if (typeof p.airVx === 'number' && p.airVx < 0) p.airVx = 0;
              }
            }
            continue;
          }

          if (isWideTerrainSkip(plat)) continue;
          const isSolidRect = (plat.intact === false && !plat.isTowerBlock) || plat.isA5Block || (plat.blocksMovement === true);
          if (!isSolidRect) continue;

          const bnds = getPlatformBounds(plat);
          if (p.x + pW <= bnds.minX || p.x >= bnds.maxX || pBottom <= bnds.minY || p.y >= bnds.maxY) continue;

          // Ghost-vertex guard: walking/sliding strictly on top edge never blocks sideways
          if (pBottom <= bnds.minY + 2 && stepPrevY + colH <= bnds.minY + 2) continue;

          // Micro step-up when grounded and encountering a tiny lip
          const lift = pBottom - bnds.minY;
          if (!plat.isCover && !plat.isA5Block && lift > 0 && lift <= MAX_STEP_UP_PX && canMicroStepUp() && (stepPrevX + pW <= bnds.minX + 2 || stepPrevX >= bnds.maxX - 2)) {
            const targetY = p.y - lift;
            if (isStepUpHeadClear(p.x, targetY, pW, colH, plat)) {
              p.y = targetY;
              pBottom = p.y + colH;
              if (p.vy > 0) p.vy = 0;
              _substepState.landed = true;
              _substepState.landedSurface = bnds.minY;
              _substepState.landedPlatform = plat;
              continue;
            }
          }

          resolveSolidRectSwept(p, plat, bnds, pW, colH, stepPrevX, stepPrevY, isA5, _substepState, groundY);
          pBottom = p.y + colH;
        }

        if (!_substepState.collided) break;
      }
    }

    centerX = p.x + pW * 0.5;
    feetY = p.y + colH;
    if (_substepState.landed && _substepState.landedSurface !== null) {
      landedSurface = _substepState.landedSurface;
      landedSlope = _substepState.landedSlope;
      landedWorldSlope = _substepState.landedWorldSlope;
      landedNx = _substepState.landedNx; landedNy = _substepState.landedNy; landedHasNormal = _substepState.hasNormal;
      landedPlatform = _substepState.landedPlatform;
      substepImpactVy = _substepState.impactVy;
    }
  }

  // =========================================================================
  // SEPARACJA OSI: FAZA 1 - RUCH I KOLIZJA W OSI Y (Sub-tile AABB Swept Landing)
  // =========================================================================
  const prevBottom = needsAdaptiveSubstep ? (frameStartY + colH) : (feetY - p.vy);
  const newBottom = feetY;

  if (landedSurface === null) for (const plat of ARENA_PLATFORMS) {
    if (plat.isWall || plat.isJumpPad || plat.type === 'jump_pad' || plat.solid === false || plat.blocksMovement === false || plat.isPlatform === false || plat.type === 'water') continue;
    if (isA5 && !plat.isA5Block && plat.id !== 'a5_base_floor' && !plat.isWall) continue;
    // Arena 3: Klocki w toni śmiertelnej rzeki (y >= 1310) nie mogą być platformami do lądowania
    if (isA3 && plat.intact === false && plat.y >= 1310) continue;

    // Szybkie odrzucenie poziome O(1) dla nieobróconych platform prostokątnych
    if (!plat.surfacePoints && (!plat.angle || Math.abs(plat.angle) < 0.01)) {
      const pw = plat.w !== undefined ? plat.w : (plat.width || 100);
      if (centerX < plat.x - 32 || centerX > plat.x + pw + 32) continue;
    }

    // Arena 5: Jeśli klocek jest przykryty od góry innym litym klockiem, jego dach NIE jest dostępny do lądowania
    if (isA5 && plat.isA5Block) {
      if (plat.topExposed === false) {
        continue;
      }
      if (typeof plat.gridRow === 'number' && typeof plat.gridCol === 'number') {
        const a5St = (typeof arena5State !== 'undefined' && arena5State) ? arena5State : ((typeof window !== 'undefined' && window.arena5State) ? window.arena5State : null);
        const rowAbove = a5St?.gridRows?.get(plat.gridRow + 1);
        if (rowAbove && rowAbove[plat.gridCol] && rowAbove[plat.gridCol].hp > 0 && !rowAbove[plat.gridCol].isFalling) {
          continue;
        }
      }
      // Jeśli klocek jest w trakcie opadania, pozwól na lądowanie wyłącznie wtedy, gdy gracz był na lub ponad dachem
      if (plat.cellRef && plat.cellRef.isFalling) {
        if (p.y >= plat.y - 8) {
          continue;
        }
        const isAlreadyRiding = (p.currentPlatform === plat);
        if (!isAlreadyRiding) {
          const prevRoofY = (typeof plat.cellRef.oldY === 'number') ? plat.cellRef.oldY : plat.y;
          if (prevBottom > prevRoofY + 14 || prevBottom < prevRoofY - 24) {
            continue;
          }
        }
      }
    }

    const bnds = getPlatformBounds(plat);
    // Histereza na krawędziach: uwzględnia szerokość modelu postaci (Raptor 24, Striker 26, Enforcer 30)
    const halfW = (p.w || 24) * 0.5;
    const isCurrent = (p.onGround && p.currentPlatform === plat);
    const horizMargin = isCurrent ? Math.max(10, halfW) : (isA5 ? Math.max(4, halfW - 4) : Math.max(10, halfW - 2));

    if (centerX >= bnds.minX - horizMargin && centerX <= bnds.maxX + horizMargin) {
      let surf = null;
      let surfWorldSlope = 0;
      if (plat.isClosedPolygon && Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
        // Wielopoziomowe chodzone krawedzie poligonu (gorny grzbiet ORAZ wewnetrzne polki pod nawisami).
        // Twarda zasada: ZADNEGO fallbacku na AABB (plat.y / plat.x..plat.x+plat.w) ani surfacePoints!
        _walkPolyOptsScratch.vy = p.vy || 0;
        _walkPolyOptsScratch.headY = p.y;
        _walkPolyOptsScratch.wasGrounded = isCurrent && !p.isJumping;
        _walkPolyOptsScratch.oneWay = !!plat.oneWay;
        _walkPolyOptsScratch.isGroundedStep = !!(p.onGround && !p.isJumping);
        _walkPolyOptsScratch.maxStepUp = 28;
        _walkPolyOptsScratch.maxRetentionDiff = 36;
        _walkPolyOptsScratch.horizEps = Math.max(4, halfW * 0.65);
        surf = getWalkablePolygonSurfaceYAtX(plat.polygon, centerX, feetY, prevBottom, _walkPolyOptsScratch);
        if (!surf) continue;
        surfWorldSlope = Number.isFinite(surf.slope) ? surf.slope : 0;
      } else {
        surf = getPlatformSurfaceInfo(plat, centerX, groundY);
        if (!surf || typeof surf.surfaceY !== 'number') continue;
        surfWorldSlope = Number.isFinite(surf.slope) ? -surf.slope : 0;
      }
      let topY = surf.surfaceY;

      // Sprawdzenie podwyższeń i cokołów bezpośrednio na platformie (np. centralny ołtarz z cokołem w Arenie 1)
      if (plat.props && plat.props.length > 0) {
        let tier = null;
        for (let pi = 0; pi < plat.props.length; pi++) {
          const pr = plat.props[pi];
          if (pr && (pr.type === 'altar_pedestal' || pr.type === 'sandbag_trench')) { tier = pr; break; }
        }
        if (tier) {
          const tierLeft = plat.x + tier.rx;
          const tierRight = tierLeft + tier.w;
          if (centerX >= tierLeft - 4 && centerX <= tierRight + 4) {
            topY = surf.surfaceY - tier.h;
          }
        }
      }

      const prevFeetY = feetY - p.vy;
      const isFallenDebris = (plat.intact === false) || plat.isDebris;
      const platThickness = plat.thickness || plat.h || 20;
      const isA3Ground = isA3 && (plat.id === 'ground_left' || plat.id === 'ground_right' || plat.id === 'riverbank_left_oval' || plat.id === 'riverbank_right_oval');

      // Kolizja sufitowa dla klocków Areny 5 oraz prostych bryl z flaga blocksCeiling (zamkniete wielokaty rozwiazuje Faza 2)
      if (!plat.oneWay && ((isA5 && plat.isA5Block) || (plat.blocksCeiling && !plat.isClosedPolygon)) && p.vy < 0) {
        const bottomY = topY + platThickness;
        const headY = p.y;
        const prevHeadY = headY - p.vy;
        const pWCeil = p.w || 24;
        const insideCeilX = (isA5 && plat.isA5Block) || (p.x + pWCeil > bnds.minX + 1 && p.x < bnds.maxX - 1);
        if (insideCeilX && headY <= bottomY && prevHeadY >= bottomY - 4 && feetY > topY) {
          const ceilBevel = (isA5 && plat.isA5Block) ? 0 : resolveSolidRectSeamBevel(p.x, headY, pWCeil, colH, bnds, frameStartX, frameStartY, p.vx, p.vy, 2, plat, ARENA_PLATFORMS, groundY, isA5, _seamBevelScratch);
          if (ceilBevel === 1) {
            p.x = _seamBevelScratch.x;
            centerX = p.x + pWCeil * 0.5;
            if ((_seamBevelScratch.dir < 0 && p.vx > 0) || (_seamBevelScratch.dir > 0 && p.vx < 0)) p.vx = 0;
            continue;
          }
          p.y = bottomY;
          p.vy = 0.5;
          if (p.rocketBoots?.dashing && p.rocketBoots.dashDirY < -0.1) {
            p.rocketBoots.dashing = false;
          }
          if (p.raptorFlight?.jukeTimer > 0 && p.raptorFlight.jukeDirY < -0.1) {
            p.raptorFlight.jukeTimer = 0;
          }
        }
      }

      // 1. Lądowanie z powietrza (Swept-test wzdłuż osi Y chroniący przed tunelowaniem):
      // Sprawdzamy czy odcinek od prevBottom do newBottom przecina subTile.top
      const tolerance = (isA5 && plat.isA5Block) ? Math.max(16, p.vy + 8) : Math.min(30, Math.max(18, platThickness * 0.9));
      const isOneWayPoly = !!(plat.isClosedPolygon && plat.oneWay);
      const minAirVy = (isA5 && plat.isA5Block) ? -0.8 : (isOneWayPoly ? 0 : -1.0);
      const effTolerance = isOneWayPoly ? ((p.onGround && !p.isJumping) ? tolerance : 10) : tolerance;
      const sweptBottomMargin = (isA5 && plat.isA5Block) ? 2 : 14;
      const isAirLanding = p.vy >= minAirVy && (
        prevBottom <= topY + effTolerance && newBottom >= topY - sweptBottomMargin && p.y < topY + platThickness
      );

      // 2. Stabilne utrzymanie na bieżącej platformie (Ground Retention):
      // Gracz nie odpada od platformy przy mikro-wahaniach pionowych ani przy wstawaniu ze staggara
      const maxRetentionDiff = isA3Ground ? 85 : ((p.staggerTimer > 0 || (p.staggerRecoveryTimer || 0) > 0) ? 60 : (p.isProne ? 42 : 36));
      const isGroundedRetention = isCurrent && !p.isJumping && !(p.rocketBoots?.dashing && p.rocketBoots.dashType === 'AIR' && p.rocketBoots.dashDirY < -0.1) && Math.abs(newBottom - topY) <= maxRetentionDiff;

      // 3. Płynne przejście między sąsiadującymi klockami/platformami (Step-over transition na modularnych kładkach i rampach):
      // Dla klocków Areny 5 (100px) i oslon isCover krok poziomy bez skoku dozwolony wyłącznie na ten sam poziom (<= 8px):
      const maxStepOver = ((isA5 && plat.isA5Block) || plat.isCover) ? 8 : 32;
      const isStepOver = p.onGround && !p.isJumping && Math.abs(newBottom - topY) <= maxStepOver;

      let isLanding = isAirLanding || isGroundedRetention || isStepOver;

      // Wejście na zawalony / leżący klocek (Step-up mechanic na leżący gruz):
      if (!isLanding && isFallenDebris) {
        const stepDiff = feetY - topY;
        if (stepDiff >= 0 && stepDiff <= 34 && feetY >= bnds.minY - 12 && feetY <= bnds.maxY + 18) {
          isLanding = true;
        }
      }

      // Twarde zabezpieczenie przed zapadaniem się w lity grunt / kratery na Arenie 3
      const isDiveHopRising = Boolean(p._rollDiveAirborne && p.vy < 0);
      if (!isLanding && !isDiveHopRising && isA3Ground && (!p.isJumping || p.vy >= 0)) {
        if (feetY >= topY - 14 && feetY <= topY + platThickness) {
          isLanding = true;
        }
      }

      // Twarde zabezpieczenie przed wpadaniem do wnętrza odsłoniętych klocków w Arenie 5 (Solid Top Blocks):
      // Wymaga odsłoniętego dachu (topExposed !== false), znajdowania się nad obrysem klocka oraz przecięcia dachu w osi Y
      if (!isLanding && !isDiveHopRising && isA5 && plat.isA5Block && (!p.isJumping || p.vy >= -1.0)) {
        if (plat.topExposed !== false) {
          const isOverHoriz = (p.x + (p.w || 24) > bnds.minX + 4 && p.x < bnds.maxX - 4);
          if (isOverHoriz && prevBottom <= topY + Math.max(16, p.vy + 8) && newBottom >= topY - 2 && p.y < topY + platThickness) {
            isLanding = true;
          }
        }
      }

      if (isLanding) {
        const isDroppedPlat = (plat === p.dropThroughPlatform || (p.dropThroughPlatform && plat.id === p.dropThroughPlatform.id));
        const isSameVineChain = !!(plat.vineChainId && p.dropThroughPlatform?.vineChainId && plat.vineChainId === p.dropThroughPlatform.vineChainId);
        const isSeamNeighbor = (
          p.dropThroughTimer > 12 &&
          isPlatformDropThroughAllowed(plat) &&
          typeof p._dropThroughOriginY === 'number' &&
          Math.abs(topY - p._dropThroughOriginY) <= 10
        );
        if (p.dropThroughTimer > 0 && (isDroppedPlat || isSameVineChain || isSeamNeighbor) && !isFallenDebris) {
          continue;
        }
        if (p.onGround && p.currentPlatform === plat) {
          landedSurface = topY;
          landedSlope = surf.slope;
          landedWorldSlope = surfWorldSlope;
          landedNx = surf.nx || 0; landedNy = surf.ny || -1; landedHasNormal = (typeof surf.ny === 'number' && surf.ny < -1e-4);
          landedPlatform = plat;
          break;
        }
        if (landedSurface === null || topY < landedSurface) {
          landedSurface = topY;
          landedSlope = surf.slope;
          landedWorldSlope = surfWorldSlope;
          landedNx = surf.nx || 0; landedNy = surf.ny || -1; landedHasNormal = (typeof surf.ny === 'number' && surf.ny < -1e-4);
          landedPlatform = plat;
        }
      }
    }
  }

  if (!isA5) {
    for (const obs of customObstacles) {
      if (!obs || obs.team || obs.holeCx !== undefined || obs.id?.startsWith('goal') || obs.type === 'goal') {
        continue;
      }
      if (obs.type === 'hedgehog' || obs.type === 'gravity_lift' || obs.type === 'barbed_wire' || obs.type === 'laser_gate' || obs.type === 'cyber_bumper' || obs.type === 'speed_booster_pad') {
        continue;
      }

      const baseTopY = obs.y !== undefined ? obs.y : (groundY - obs.relY);
      const halfW = (p.w || 24) * 0.5;
      const isCurrentObs = (p.onGround && p.currentPlatform === obs);
      const obsMargin = isCurrentObs ? Math.max(16, halfW + 4) : Math.max(12, halfW);

      if (obs.type === 'metal_ramp_left') {
        if (centerX >= obs.x - obsMargin && centerX <= obs.x + obs.w + obsMargin) {
          const t = Math.max(0, Math.min(1, (centerX - obs.x) / obs.w));
          const rampSurfaceY = baseTopY + t * obs.h;
          const prevFeetY = feetY - p.vy;
          const isAirLanding = p.vy >= 0 && prevFeetY <= rampSurfaceY + Math.max(16, obs.h * 0.8) && feetY >= rampSurfaceY - 12 && feetY <= rampSurfaceY + Math.max(24, p.vy + 16);
          const isGroundedRetention = isCurrentObs && !(p.isJumping && p.vy < -2.0) && Math.abs(feetY - rampSurfaceY) <= 30;
          const isStepOver = p.onGround && !p.isJumping && Math.abs(feetY - rampSurfaceY) <= 26;

          if (isAirLanding || isGroundedRetention || isStepOver) {
            if (p.dropThroughTimer > 0 && (obs === p.dropThroughPlatform || (p.dropThroughPlatform && obs.id && obs.id === p.dropThroughPlatform.id))) {
              continue;
            }
            if (landedSurface === null || rampSurfaceY < landedSurface) {
              landedSurface = rampSurfaceY;
              landedPlatform = obs;
              landedSlope = obs.h / (obs.w || 1);
              landedWorldSlope = landedSlope;
            }
          }
        }
      } else if (obs.type === 'metal_ramp_right') {
        if (centerX >= obs.x - obsMargin && centerX <= obs.x + obs.w + obsMargin) {
          const t = Math.max(0, Math.min(1, (centerX - obs.x) / obs.w));
          const rampSurfaceY = baseTopY + (1 - t) * obs.h;
          const prevFeetY = feetY - p.vy;
          const isAirLanding = p.vy >= 0 && prevFeetY <= rampSurfaceY + Math.max(16, obs.h * 0.8) && feetY >= rampSurfaceY - 12 && feetY <= rampSurfaceY + Math.max(24, p.vy + 16);
          const isGroundedRetention = isCurrentObs && !(p.isJumping && p.vy < -2.0) && Math.abs(feetY - rampSurfaceY) <= 30;
          const isStepOver = p.onGround && !p.isJumping && Math.abs(feetY - rampSurfaceY) <= 26;

          if (isAirLanding || isGroundedRetention || isStepOver) {
            if (p.dropThroughTimer > 0 && (obs === p.dropThroughPlatform || (p.dropThroughPlatform && obs.id && obs.id === p.dropThroughPlatform.id))) {
              continue;
            }
            if (landedSurface === null || rampSurfaceY < landedSurface) {
              landedSurface = rampSurfaceY;
              landedPlatform = obs;
              landedSlope = -obs.h / (obs.w || 1);
              landedWorldSlope = landedSlope;
            }
          }
        }
      } else {
        if (centerX >= obs.x - obsMargin && centerX <= obs.x + obs.w + obsMargin) {
          const prevFeetY = feetY - p.vy;
          const isAirLanding = p.vy >= 0 && prevFeetY <= baseTopY + Math.max(16, (obs.h || 20) * 0.8) && feetY >= baseTopY - 12 && feetY <= baseTopY + Math.max(24, p.vy + 16);
          const isGroundedRetention = isCurrentObs && !(p.isJumping && p.vy < -2.0) && Math.abs(feetY - baseTopY) <= 30;
          const isStepOver = p.onGround && !p.isJumping && Math.abs(feetY - baseTopY) <= 26;

          if (isAirLanding || isGroundedRetention || isStepOver) {
            if (p.dropThroughTimer > 0 && (obs === p.dropThroughPlatform || (p.dropThroughPlatform && obs.id && obs.id === p.dropThroughPlatform.id))) {
              continue;
            }
            if (landedSurface === null || baseTopY < landedSurface) {
              landedSurface = baseTopY;
              landedPlatform = obs;
              landedSlope = 0;
              landedWorldSlope = 0;
            }
          }
        }
      }
    }
  }

  if (!isA5) {
    for (const obs of customObstacles) {
      if (!obs || obs.team || obs.holeCx !== undefined || obs.id?.startsWith('goal') || obs.type === 'goal') {
        continue;
      }
      if (obs.type === 'bunker_block' || obs.type === 'cyber_pillar' || obs.type === 'tall_concrete_wall' || obs.type === 'explosive_barrel') {
        const topY = obs.y !== undefined ? obs.y : (groundY - obs.relY);
        const bottomY = topY + obs.h;
        if (feetY > topY + 8 && p.y < bottomY - 4) {
          if (p.x + p.w > obs.x && p.x < obs.x + obs.w) {
            const midX = obs.x + obs.w / 2;
            if (p.x + p.w / 2 < midX) {
              p.x = obs.x - p.w;
              if (p.vx > 0) p.vx = 0;
            } else {
              p.x = obs.x + obs.w;
              if (p.vx < 0) p.vx = 0;
            }
          }
        }
      }
    }
  }

  // Zabezpieczenie przed ugrzęźnięciem w bryle terenu (Zakaz bocznego wypychania dla terenu / skarpy)
  if (!isA5) {
    const pCenterX = p.x + p.w * 0.5;
    for (const plat of ARENA_PLATFORMS) {
      if (!plat || plat.solid === false || plat.isClosedPolygon) continue;
      const isTerrainBlock = (
        plat.id === 'ground_left' || plat.id === 'ground_right' ||
        plat.id === 'riverbank_left_oval' || plat.id === 'riverbank_right_oval' ||
        plat.isTerrain
      ) && !plat.oneWay && !plat.isDropThrough && !plat.isSlope;
      if (!isTerrainBlock) continue;

      if (pCenterX >= plat.x - 4 && pCenterX <= plat.x + plat.w + 4) {
        const surf = getPlatformSurfaceInfo(plat, pCenterX, groundY);
        const topY = surf ? surf.surfaceY : ((plat.y !== undefined) ? plat.y : (groundY - (plat.relY || 0)));
        const platThick = plat.thickness || plat.h || 200;
        const bottomY = topY + platThick;

        if (feetY > topY && p.y < bottomY - 4) {
          p.y = topY - colH;
          feetY = topY;
          if (p.vy > 0) p.vy = 0;
          p.onGround = true;
          p.isJumping = false;
          p.currentGroundY = topY;
          p.currentPlatform = plat;
          landedSurface = topY;
          landedPlatform = plat;
        }
      }
    }
  }

  // Twarda blokada przechodzenia przez pionowe monolity i formacje skalne
  if (!isA5) {
    for (const plat of ARENA_PLATFORMS) {
      if (plat && plat.solid && plat.isMonolith && !plat.isClosedPolygon) {
        if (plat.id === 'ground_left' || plat.id === 'ground_right' ||
            plat.id === 'riverbank_left_oval' || plat.id === 'riverbank_right_oval' ||
            plat.isTerrain || (plat.w > 600 && !plat.isWall)) {
          continue;
        }
        const topY = groundY - plat.relY;
        const bottomY = topY + (plat.thickness || 470);
        if (feetY > topY + 8 && p.y < bottomY - 4) {
          if (p.x + p.w > plat.x && p.x < plat.x + plat.w) {
            const midX = plat.x + plat.w / 2;
            if (p.x + p.w / 2 < midX) {
              p.x = plat.x - p.w;
              if (p.vx > 0) p.vx = 0;
            } else {
              p.x = plat.x + plat.w;
              if (p.vx < 0) p.vx = 0;
            }
          }
        }
      }
    }
  }

  p.isClimbing = false;

  if (landedSurface === null && !isA5) {
    for (const plat of ARENA_PLATFORMS) {
      if (plat.props) {
        const tier = plat.props.find(pr => pr.type === 'altar_pedestal' || pr.type === 'sandbag_trench');
        if (tier) {
          const tierLeft = plat.x + tier.rx;
          const tierRight = tierLeft + tier.w;
          const halfW = (p.w || 24) * 0.5;
          if (centerX >= tierLeft - halfW && centerX <= tierRight + halfW) {
            const tierTopY = getPlatformSurfaceY(plat, centerX, groundY) - tier.h;
            const prevFeetY = feetY - p.vy;
            const isAirLanding = p.vy >= 0 && prevFeetY <= tierTopY + Math.max(16, tier.h * 0.8) && feetY >= tierTopY - 12 && feetY <= tierTopY + Math.max(24, p.vy + 16);
            const isGrounded = p.onGround && !(p.isJumping && p.vy < -2.0) && Math.abs(feetY - tierTopY) <= 30;
            if (isAirLanding || isGrounded) {
              landedSurface = tierTopY;
              landedSlope = 0;
              landedWorldSlope = 0;
              landedPlatform = plat;
              break;
            }
          }
        }
      }
    }
  }

  // Wsparcie stania i lądowania na wierzchu aktywnych beczek (zapobiega przelatywaniu w dół lub zrzucaniu w bok)
  let standingBarrel = null;
  const activeBarrels = (hazardsState && Array.isArray(hazardsState.barrels)) ? hazardsState.barrels : null;
  if (activeBarrels && activeBarrels.length > 0 && !(p.dropThroughTimer > 0)) {
    for (let bi = 0; bi < activeBarrels.length; bi++) {
      const bar = activeBarrels[bi];
      if (!bar || bar.isDead) continue;
      const bw = bar.w || 26;
      const barLeft = bar.x;
      const barRight = bar.x + bw;
      const barTop = bar.y;
      if (centerX >= barLeft - 4 && centerX <= barRight + 4) {
        const isAirLand = p.vy >= 0 && prevBottom <= barTop + Math.max(14, p.vy + 6) && feetY >= barTop - 2 && p.y < barTop + (bar.h || 38);
        const isKeepStand = p._standingOnBarrel === bar && !p.isJumping && Math.abs(feetY - barTop) <= 18;
        if ((isAirLand || isKeepStand) && (landedSurface === null || barTop < landedSurface)) {
          landedSurface = barTop;
          landedSlope = 0;
          landedWorldSlope = 0;
          landedPlatform = { id: bar.id, x: bar.x, y: bar.y, w: bw, h: bar.h || 38, isBarrelPlatform: true, solid: true, isPlatform: true };
          standingBarrel = bar;
        }
      }
    }
  }
  p._standingOnBarrel = standingBarrel;

  if (landedSurface !== null) {
    const impactVy = (substepImpactVy !== null) ? substepImpactVy : p.vy;
    p.y = landedSurface - colH;
    const isFallingPlatform = !!(landedPlatform?.cellRef?.isFalling);
    p.vy = isFallingPlatform ? (landedPlatform.cellRef.vy || 0) : (p._ridingFallingVy || 0);
    p._ridingFallingVy = isFallingPlatform ? p.vy : 0;
    p.isJumping = false;
    p.isSprintJump = false;
    p.sprintJumpTimer = 0;
    p.coyoteTimer = 8;
    p.lastGroundVx = p.vx;
    p.lastGroundedFloorY = landedSurface;
    p.onGround = true;
    p.airVx = 0;
    p.currentGroundY = landedSurface;
    p.currentPlatform = landedPlatform;

    // Reset stanu drop-through po pomyślnym wylądowaniu na platformie
    p.dropThroughTimer = 0;
    p.dropThroughPlatform = null;
    p._dropThroughOriginY = null;

    // Przerwanie powietrznego dasha Strikera oraz Air Juke Raptora przy kontakcie z platformą
    if (p.rocketBoots?.dashing && p.rocketBoots.dashType === 'AIR') {
      p.rocketBoots.dashing = false;
      p.rocketBoots.dashType = 'NONE';
      p.rocketBoots.dashTimer = 0;
    }
    if (p.raptorFlight?.jukeTimer > 0) {
      p.raptorFlight.jukeTimer = 0;
    }

    // Enforcer Ground Slam (Tąpnięcie z powietrza / Meteor Drop) lądowanie na platformie
    if (p.isGroundSlamming) {
      executeEnforcerGroundSlamImpact(p, landedSurface);
    }

    // Obsługa nachylenia (slopes physics): dynamiczny bieg po pochyłym terenie
    if (Math.abs(landedSlope) > 0.01) {
      p.slopeAngle = Math.atan(-landedSlope) * 0.6;
    } else {
      p.slopeAngle = 0;
    }
    if (landedHasNormal && landedNy < -1e-4) setPlayerGroundNormal(p, landedNx, landedNy);
    else setPlayerGroundNormalFromSlope(p, landedWorldSlope);

    applyLandingFeedback(p, impactVy, {
      wasGrounded,
      centerX,
      floorY: landedSurface,
      spawnGroundPuffFn: spawnGroundPuff,
      allowHardLandingPuff: true
    });
  } else {
    p._ridingFallingVy = 0;
    p.currentPlatform = null;
    p.slopeAngle = 0;
    p.groundSlope = 0;
    p.groundSlopeAngle = 0;
    const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
    const isA1 = (curArena?.id === 'arena-1' || activeArenaId === 'ARENA_1' || activeArenaId === 'arena-1' || activeArenaId === 'HALLELUJAH_MOUNTAINS');
    const isA3 = (curArena?.id === 'arena-3' || activeArenaId === 'ARENA_3' || activeArenaId === 'ARENA_FOUNDRY' || activeArenaId === 'arena-3');
    const isA2 = (curArena?.id === 'arena-2' || activeArenaId === 'ARENA_2' || activeArenaId === 'ARENA_2_PANDORA' || activeArenaId === 'arena-2' || activeArenaId === 'ARENA_2_SECTOR_X');
    const hasNoFloor = isA3 || isA2 || isA1;

    if (p.inMinecart || p._inCart) {
      // Pasażer w wagoniku kopalnianym stoi stabilnie na podłodze wózka
      p.onGround = true;
      p.isJumping = false;
      p.vy = 0;
      if (p._inCart) {
        const cartFloor = p._inCart.y + 48;
        p.currentGroundY = cartFloor;
        p.y = cartFloor - colH;
      }
    } else if (hasNoFloor) {
      if (isA3 && (centerX <= 1750 || centerX >= 2650)) {
        // W Arenie 3 na lądzie pod postacią zawsze znajduje się lita skała / dno krateru
        const maxFloorY = (typeof getRiverbankGroundY === 'function') ? getRiverbankGroundY(centerX) : 1200;
        const isAscendingJump = p.isJumping && (p.vy < 0);
        if (!isAscendingJump && feetY >= maxFloorY - 6) {
          p.y = maxFloorY - colH;
          p.vy = 0;
          p.isJumping = false;
          p.onGround = true;
          p.currentGroundY = maxFloorY;
          if (!p.currentPlatform) {
            const groundPlat = ARENA_PLATFORMS.find(pl => pl && (pl.id === 'ground_left' || pl.id === 'ground_right' || pl.id === 'riverbank_left_oval' || pl.id === 'riverbank_right_oval') && centerX >= pl.x && centerX <= pl.x + pl.w);
            if (groundPlat) p.currentPlatform = groundPlat;
          }
        } else {
          p.onGround = false;
          p.currentGroundY = null;
        }
      } else {
        // W Arenie 3 (nad rzeką) oraz Arenie 2 (Pandora) brak płaskiej podłogi – mapa składa się wyłącznie z zawieszonych w powietrzu wysp i otchłani
        p.onGround = false;
        p.currentGroundY = null;
      }
    } else {
      const isA5 = (activeArenaId === 'ARENA_5' || activeArenaId === 'arena-5' || activeArenaId === 'PREFAB_TOWER');
      const a5 = (typeof window !== 'undefined' && window.arena5State) ? window.arena5State : null;
      const crane = a5?.crane;
      const isOnFallingCrane = !!(
        isA5 &&
        crane?.phase === 'FALLING' &&
        crane.shape &&
        (
          p._ridingCrane ||
          (
            p.x + (p.w || 26) >= crane.dropX - 16 &&
            p.x <= crane.dropX + (crane.shape.w || 1) * 100 + 16 &&
            p.currentGroundY &&
            Math.abs(p.currentGroundY - (p.y + colH)) <= 8 &&
            Math.abs(p.currentGroundY - crane.currentY) <= ((crane.shape.h || 4) * 100 + 16) &&
            (!p.isJumping || p.vy >= -0.5)
          )
        )
      );

      if (isOnFallingCrane) {
        // Postać stoi stabilnie na opadającym klocku suwnicy w Arenie 5
        p.onGround = true;
        p.coyoteTimer = 8;
        p.lastGroundedFloorY = p.currentGroundY;
      } else {
        p._ridingCrane = false;
        // Sprawdzenie czy pod postacią znajduje się niezniszczony segment podłoża
        const isSupported = isA5 ? true : ((typeof isGroundAt === 'function')
          ? (isGroundAt(p.x + 6) || isGroundAt(p.x + (p.w || 24) - 6))
          : true);

        if (isSupported) {
          p.currentGroundY = groundY;
          p.onGround = (p.y >= groundY - colH - 1);
          if (p.onGround && p.y > groundY - colH) {
            p.y = groundY - colH;
            p.vy = 0;
          }
          if (p.onGround && p.isGroundSlamming) {
            executeEnforcerGroundSlamImpact(p, groundY);
          }
          if (p.onGround && p.staggerTimer > 0 && !p.staggerLanded) {
            p.staggerLanded = true;
            p.vy = 0;
            p.vx *= 0.70;
            spawnGroundPuff(centerX, groundY);
          }
        } else {
          // Postać nad wyrwą w geometrii – natychmiast traci podparcie
          p.onGround = false;
          p.currentGroundY = null;
        }
      }
    }
  }

  // =========================================================================
  // SEPARACJA OSI: FAZA 2 - KOLIZJA W OSI X (Sub-tile AABB z ochroną Ghost Vertices i Sub-steppingiem)
  // =========================================================================
  const resolveWallCollisionAtX = (testX) => {
    p.x = testX;
    const pW = p.w || 24;
    let playerBottom = p.y + colH;
    let collided = false;

    for (const plat of ARENA_PLATFORMS) {
      if (!plat || plat.solid === false || plat.blocksMovement === false || plat.oneWay) continue;

      // Zakaz bocznego wypychania dla terenu, skarp i wielkich bloków podłoża (zachowujac cienkie scianki tunnel_shell i pipe_h)
      if (isWideTerrainSkip(plat)) {
        continue;
      }

      // A0. Pelne zamkniete wielokaty skalne (np. Gory Alleluja na Arenie 1)
      // Wypchniecie wzdluz najkrotszego wektora separacji (MTV) i projekcja predkosci (v . n < 0),
      // bez sztywnego snapowania do AABB maxY ani falszywego onGround na dolnych/stromych skosach.
      if (plat.isClosedPolygon && Array.isArray(plat.polygon)) {
        const bnds = getPlatformBounds(plat);
        if (p.x + pW <= bnds.minX || p.x >= bnds.maxX || playerBottom <= bnds.minY || p.y >= bnds.maxY) continue;
        for (let iter = 0; iter < 4; iter++) {
          _polyOptsScratch.prevBottom = frameStartY + colH;
          _polyOptsScratch.prevTop = frameStartY;
          _polyOptsScratch.prevX = frameStartX;
          _polyOptsScratch.prevY = frameStartY;
          _polyOptsScratch.vy = p.vy || 0;
          const res = resolveAABBvsClosedPolygon(p.x, p.y, pW, colH, plat.polygon, bnds, _polyOptsScratch);
          if (!res || !res.hit) break;

          const nx = typeof res.nx === 'number' ? res.nx : (res.dx > 0 ? 1 : (res.dx < 0 ? -1 : 0));
          const ny = typeof res.ny === 'number' ? res.ny : (res.dy > 0 ? 1 : (res.dy < 0 ? -1 : 0));
          if (!plat.isCover && !plat.isWall && Math.abs(nx) > 0.35 && ((p.vx || 0) * nx < 0) && canMicroStepUp()) {
            const probeX = (p.vx > 0) ? (p.x + pW - 1) : (p.x + 1);
            _stepUpOptsScratch.vy = p.vy || 0;
            _stepUpOptsScratch.headY = p.y;
            _stepUpOptsScratch.maxStepUp = MAX_STEP_UP_PX;
            _stepUpOptsScratch.maxRetentionDiff = MAX_STEP_UP_PX;
            const surf = getWalkablePolygonSurfaceYAtX(plat.polygon, probeX, playerBottom, prevBottom, _stepUpOptsScratch)
              || getWalkablePolygonSurfaceYAtX(plat.polygon, p.x + pW * 0.5, playerBottom, prevBottom, _stepUpOptsScratch);
            if (surf) {
              const lift = playerBottom - surf.surfaceY;
              if (lift > 0 && lift <= MAX_STEP_UP_PX) {
                const targetY = p.y - lift;
                _polyOptsScratch.prevBottom = surf.surfaceY;
                _polyOptsScratch.vy = 0;
                if (
                  isStepUpHeadClear(p.x, targetY, pW, colH, plat) &&
                  !resolveAABBvsClosedPolygon(p.x, targetY - 0.5, pW, colH - 2, plat.polygon, bnds, _polyOptsScratch)
                ) {
                  p.y = targetY;
                  playerBottom = p.y + colH;
                  p.onGround = true;
                  if (p.vy > 0) p.vy = 0;
                  p.currentGroundY = surf.surfaceY;
                  p.currentPlatform = plat;
                  setPlayerGroundNormal(p, surf.nx, surf.ny);
                  break;
                }
              }
            }
          }

          collided = true;
          p.x += res.dx || 0;
          p.y += res.dy || 0;
          playerBottom = p.y + colH;

          const vn = (p.vx || 0) * nx + (p.vy || 0) * ny;
          if (vn < 0) {
            p.vx = (p.vx || 0) - vn * nx;
            p.vy = (p.vy || 0) - vn * ny;
          }
          if (ny > 0.72 && (p.vy || 0) < 0) {
            p.vy = 0;
          }
          if (typeof p.airVx === 'number' && nx !== 0) {
            if (p.airVx * nx < 0) {
              p.airVx = p.vx || 0;
            } else if (!p.onGround && Math.abs(p.vx || 0) > Math.abs(p.airVx) && Math.sign(p.vx || 0) === Math.sign(nx)) {
              p.airVx = p.vx;
            }
          }
          if (ny > 0.55 && p.rocketBoots?.dashing && p.rocketBoots.dashDirY < -0.1) {
            p.rocketBoots.dashing = false;
          }
          if (ny > 0.55 && p.raptorFlight?.jukeTimer > 0 && p.raptorFlight.jukeDirY < -0.1) {
            p.raptorFlight.jukeTimer = 0;
          }
          // onGround wylacznie dla chodzonej krawedzi (normalna skierowana wyraznie w gore: ny < WALKABLE_POLYGON_NY_THRESHOLD)
          if (ny < WALKABLE_POLYGON_NY_THRESHOLD && (p.vy || 0) >= -0.5) {
            if (p.vy > 0) p.vy = 0;
            p.onGround = true;
            p.currentPlatform = plat;
            p.currentGroundY = p.y + colH;
            setPlayerGroundNormal(p, nx, ny);
          }
        }
        continue;
      }

      // A. Ściany dedykowane (plat.isWall)
      if (plat.isWall) {
        const topY = (plat.y !== undefined) ? plat.y : (groundY - (plat.relY || 0));
        const bottomY = topY + (plat.h || plat.thickness || 200);
        if (playerBottom > topY + 4 && p.y < bottomY - 4) {
          if (p.x + p.w > plat.x && p.x < plat.x + plat.w) {
            collided = true;
            let pushLeft;
            if (plat.pushSide === 'left') pushLeft = true;
            else if (plat.pushSide === 'right') pushLeft = false;
            else if (frameStartX + p.w <= plat.x + 2) pushLeft = true;
            else if (frameStartX >= plat.x + plat.w - 2) pushLeft = false;
            else pushLeft = ((p.x + p.w) - plat.x) <= ((plat.x + plat.w) - p.x);
            if (pushLeft) {
              p.x = plat.x - p.w;
              if (p.vx > 0) p.vx = 0;
              if (typeof p.airVx === 'number' && p.airVx > 0) p.airVx = 0;
            } else {
              p.x = plat.x + plat.w;
              if (p.vx < 0) p.vx = 0;
              if (typeof p.airVx === 'number' && p.airVx < 0) p.airVx = 0;
            }
          }
        }
        continue;
      }

      // B. Klocki Areny 5, zwalone segmenty oraz twarde oslony / bloki z blocksMovement: true (Sub-tile AABB)
      const isObstacleToBlock = (plat.intact === false && !plat.isTowerBlock) || plat.isA5Block || (!plat.isClosedPolygon && !plat.isWall && !plat.isTerrain && plat.blocksMovement === true && !plat.oneWay);
      if (!isObstacleToBlock) continue;

      const bnds = getPlatformBounds(plat);

      // Ignorowanie wewnętrznych krawędzi (Internal Edges / Ghost Vertices):
      // Podczas chodzenia poziomo po dwóch sąsiadujących kafelkach tego samego lub innego klocka,
      // jeśli player.bottom <= subTile.top + 2px (skin width / step margin), kafelek ten NIE blokuje ani nie spycha gracza w osi X.
      if (playerBottom <= bnds.minY + 2) continue;

      // Kafelek wystaje pionowo ponad stopy gracza – sprawdź micro step-up (<= 12px) lub pełna kolizja w osi X/Y
      if (playerBottom > bnds.minY + 2 && p.y < bnds.maxY - 2) {
        if (p.x + pW > bnds.minX && p.x < bnds.maxX) {
          const lift = playerBottom - bnds.minY;
          if (!plat.isCover && !plat.isWall && !plat.isA5Block && lift > 0 && lift <= MAX_STEP_UP_PX && canMicroStepUp()) {
            const targetY = p.y - lift;
            if (isStepUpHeadClear(p.x, targetY, pW, colH, plat)) {
              p.y = targetY;
              playerBottom = p.y + colH;
              p.onGround = true;
              if (p.vy > 0) p.vy = 0;
              p.currentGroundY = bnds.minY;
              p.currentPlatform = plat;
              continue;
            }
          }
          _substepState.collided = false;
          _substepState.landed = false;
          _substepState.landedSurface = null;
          _substepState.impactVy = p.vy || 0;
          resolveSolidRectSwept(p, plat, bnds, pW, colH, frameStartX, frameStartY, isA5, _substepState, groundY);
          collided = collided || _substepState.collided;
          playerBottom = p.y + colH;
          if (_substepState.landed && _substepState.landedSurface !== null) {
            p.onGround = true;
            p.currentGroundY = _substepState.landedSurface;
            p.currentPlatform = plat;
          }
        }
      }
    }
    return collided;
  };

  if (!needsAdaptiveSubstep) {
    resolveWallCollisionAtX(p.x);
  }
  if (!p.onGround) clearPlayerGroundNormal(p);
  else if (landedSurface === null && p.groundSlope === 0) setPlayerGroundNormal(p, 0, -1);

  // Bezpieczne pobranie referencji do aktywnej areny
  const activeArena = (typeof getActiveArena === 'function' ? getActiveArena() : null) ||
    (typeof window !== 'undefined' ? (window.curArenaObj || window.currentArena) : null);

  const activeArenaRefId = activeArena?.id || (typeof activeArenaId !== 'undefined' ? activeArenaId : null);
  const isA2Active = (activeArenaRefId === 'arena-2' || activeArenaRefId === 'ARENA_2' || activeArenaRefId === 'ARENA_2_PANDORA' || activeArenaRefId === 'ARENA_2_SECTOR_X');
  const isA3Active = (activeArenaRefId === 'arena-3' || activeArenaRefId === 'ARENA_3' || activeArenaRefId === 'ARENA_FOUNDRY');

  // Bezpieczne wyznaczenie poziomu kwasu / strefy zagrożenia
  const hazardLevelY = (typeof ACID_SURGE_SYSTEM !== 'undefined' && ACID_SURGE_SYSTEM.currentY)
    ? ACID_SURGE_SYSTEM.currentY
    : (activeArena?.acidSurge?.currentY ?? activeArena?.hazardZoneY ?? 1440);

  // Obsługa strefy kwasu toksycznego w Sektorze X (Arena 2)
  if (isA2Active) {
    if (p && !p.isDead && !p.isAcidDying && (!p.acidDeath || !p.acidDeath.active)) {
      const px = (p.x !== undefined ? p.x : 0) + (p.w || 24) * 0.5;
      const time = performance.now() * 0.001;
      const waveOffset = Math.sin(time * 3.0 + px * 0.02) * 5.0;
      const exactSurfaceY = hazardLevelY + waveOffset;
      const playerFeetY = (p.origin === 'bottom') ? p.y : (p.y + (p.h || 70));
      const SUBMERGE_DEPTH = 15; // margines zanurzenia: 15 pikseli w głąb kwasu

      if (playerFeetY >= (exactSurfaceY + SUBMERGE_DEPTH)) {
        if (typeof window !== 'undefined' && typeof window.triggerPlayerAcidDeath === 'function') {
          window.triggerPlayerAcidDeath(p, exactSurfaceY);
        }
      }
    }
  }

  // Górny limit otwartego nieba w Arenie 3 (Y = 0)
  if (isA3) {
    if (p.y < 0) {
      p.y = 0;
      if (p.vy < 0) p.vy = 0;
    }
  }

  // Wpadnięcie do śmiertelnej rzeki w Arenie 3 (utonięcie po wejściu głębiej do wody)
  if (isA3 && !p.isDead) {
    const pw = p.w || 24;
    const ph = p.h || 70;
    const pCenterX = p.x + pw * 0.5;
    const pFeetY = p.y + ph;
    const pCenterY = p.y + ph * 0.5;
    const inWaterX = (pCenterX >= 1560 && pCenterX <= 2840);
    const inWaterY = (pFeetY >= 1300);

    if (inWaterX && inWaterY) {
      const inOpenChannel = (pCenterX > 1750 && pCenterX < 2650);
      const isDeepWater = (pFeetY >= 1350) || (pCenterY >= 1325) || (inOpenChannel && pFeetY >= 1335);

      if (isDeepWater) {
        p.hp = 0;
        p.isDead = true;
        p.killer = { name: 'UTONIĘCIE W RZECE', isSelf: true, cause: 'DROWN' };
        p.respawnTimer = 85;
        p.vx = 0;
        p.vy = 2.0; // tonie w głąb rzeki
        p.onGround = false;
        p.currentPlatform = null;
        if (typeof triggerScreenShake === 'function') {
          triggerScreenShake(6);
        }
      } else {
        // Płytka woda na brzegu - opór ruchu
        p.vx *= 0.82;
        if (p.vy > 0) p.vy *= 0.92;
      }
    }
  }

  // Wpadnięcie do strefy śmierci poniżej spągu (Arena 1 obsługiwana w updateArena1, Arena 4 przez próżnię, Arena 2 przez kwas, Arena 5 przez utylizator)
  if (!isA1 && !isA2 && !isA5 && !p.inMinecart && !p._inCart && !p.isDead) {
    const deathLimitY = isA3 ? 1420 : (groundY + 160);
    if (p.y > deathLimitY) {
      p.hp = 0;
      p.isDead = true;
      p.killer = { name: 'UPADEK W PRZEPAŚĆ', isSelf: true, cause: 'FALL' };
      p.respawnTimer = 75;
      if (typeof triggerScreenShake === 'function') {
        triggerScreenShake(12);
      }
    }
  }

  p.vx = Math.max(-28, Math.min(28, p.vx || 0));
  p.vy = Math.max(-28, Math.min(28, p.vy || 0));
}

