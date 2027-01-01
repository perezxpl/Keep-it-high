// =========================================================================
// PLAYER/INDEX.JS - GŁÓWNY MODUŁ POSTACI (STAN, FIZYKA, CYKL ŻYCIA)
// Łączy w całość logikę ruchową, akcje, renderowanie i stan encji gracza.
// =========================================================================

import { CONFIG, START_X, ARENA_LEFT, ARENA_RIGHT, isTouchDevice } from '../config.js';
import { activeArenaId, customObstacles, ARENA_PLATFORMS, getPlatformSurfaceY } from '../obstacles.js';
import { triggerScreenShake, spawnGroundPuff, spawnBloodDrip, isGroundAt, getCaveCeilingY } from '../world.js';
import { camera } from '../camera.js';
import { DEFAULT_CLASS, CLASSES } from '../classes/index.js';
import { triggerEnforcerBlastJump, executeEnforcerGroundSlamImpact } from '../classes/enforcer.js';
import { WEAPONS, updateWeaponState } from '../weapons.js';
import { getActiveArena } from '../arenas/index.js';
import { getRiverbankGroundY } from '../arenas/arena3/state.js';
import { ARENA_4_TOP_SAFETY_Y, ARENA_4_TOP_SOFT_BAND_Y } from '../arenas/arena4/layout.js';
import { isDeathmatchCountdown } from '../deathmatch/index.js';

import { ease, parabola, lerp, lerpAngle, solve2BoneIK, getArmAnglesForTarget, getAimArmAngles } from './ik.js';
import { getSprintFootTrajectory, getBiomechanicFootTrajectory, evaluateCrouchState } from './locomotion.js';

import {
  isCeilingBlockingStand,
  DEFAULT_BODY,
  DEFAULT_STATS,
  DEFAULT_CLASS_SCHEMA,
  mergeClassWithSchema,
  createPlayerInstance,
  player,
  player as localPlayerRef,
  setPlayerClass,
  initiatePlayerJump
} from './state.js';
import {
  tickJumpBuffer,
  consumeJumpBuffer,
  tickGroundMoveMemory,
  getGroundAccelRate,
  maybeSpawnSkidDust,
  decayVisualYOffset,
  applyLandingFeedback
} from './movementFeel.js';
import { updatePlayerFeedback } from './feedback.js';
import { updatePlayerRoll, getRollPoseTransform } from './roll.js';
import { resetTurboFlightState, syncTurboFlightLifecycle } from './turboFlight.js';
import {
  startJumpCharge, playerJump, executeReleaseJump,
  startKickCharge, executeReleaseKick,
  findMeleeTarget, triggerSpartanKick, getSpartanKickTargets, getProneIKTargets,
  applySpartanKickHit,
  updatePlayerThrow, prepareGrenadeThrow, releaseGrenadeThrow, throwTacticalGrenade,
  prepareTomahawkThrow, releaseTomahawkThrow
} from './actions.js';
import { handlePlayerDeath, getRagdollRenderPose } from './death.js';
import { renderArm, renderIKLeg, drawFrontLegOnly, drawPlayer, drawLimbStump, DEFAULT_VISUALS } from './renderer.js';
import { resolveLocalAimPitch, computeHeadAimTargets, HEAD_AIM_CONFIG } from './renderer/poseSolver.js';
import {
  getPlayerColliderHeight,
  enforcePlayerPostureClearance,
  stepCrawlSlopeAngle
} from './postureClearance.js';

const _postureOptsScratch = {
  wantStand: false,
  crouchInputHeld: false,
  platforms: null,
  customObstacles: null,
  groundY: 500,
  arenaId: null
};

// Re-eksporty modułów dla zachowania pełnej kompatybilności wstecznej
export * from './state.js';
export * from './postureClearance.js';
export * from './ik.js';
export * from './locomotion.js';
export * from './actions.js';
export * from './roll.js';
export * from './turboFlight.js';
export * from './death.js';
export * from './renderer.js';
export * from './marker.js';

export function updatePlayer(keys, leftStick, GROUND_Y, _unusedBall, spawnGrass, p = player, targets = null) {
  _updateCharacter(keys, leftStick, GROUND_Y, spawnGrass, p, targets);
}

function _updateCharacter(keys, leftStick, GROUND_Y, spawnGrass, player, targets = null) {
  if (!Number.isFinite(player.vx)) player.vx = 0;
  player.vx = Math.max(-28, Math.min(28, player.vx));

  if (keys) player.keys = keys;
  if (leftStick) player.leftStick = leftStick;

  if (targets) player._targets = targets;

  if (player.spawnProtectionTimer > 0) {
    player.spawnProtectionTimer--;
  }
  if (player.juggernautDeployAnim > 0) {
    player.juggernautDeployAnim = Math.max(0, player.juggernautDeployAnim - 0.018);
  }

  if (player.isDead) {
    if (player.raptorFlight) {
      player.raptorFlight.jukeTimer = 0;
      player.raptorFlight.isBraking = false;
    }
    resetTurboFlightState(player);
    handlePlayerDeath(player, GROUND_Y, targets || player._targets);
    return;
  }

  // Blokada sterowania podczas sekwencji rozpuszczania w kwasie (Arena 2)
  if (player.isAcidDying || (player.acidDeath && player.acidDeath.active)) {
    keys = null;
    leftStick = null;
    player.isShooting = false;
    player.isAiming = false;
    player.isCharging = false;
    player.isJumpCharging = false;
    player.isJumping = false;
    player.jumpSquatTimer = 0;
    player.jumpTakeoffTimer = 0;
    player.landingSquatTimer = 0;
    player.isJetpacking = false;
    syncTurboFlightLifecycle(player);
    player.isProne = false;
    player.isCrouching = false;
    player.dropThroughTimer = 0;
    if (player.keys) {
      player.keys.left = false; player.keys.right = false;
      player.keys.up = false; player.keys.down = false;
      player.keys.space = false;
    }
  }

  // Blokada poruszania się podczas 3-sekundowego odliczania przedmeczowego w Deathmatch
  const isCountdown = (typeof isDeathmatchCountdown === 'function' && isDeathmatchCountdown());
  if (isCountdown) {
    keys = null;
    leftStick = null;
    player.vx = 0;
    player.airVx = 0;
    player.isShooting = false;
    player.isCharging = false;
    player.isJumpCharging = false;
    player.isJumping = false;
    player.jumpSquatTimer = 0;
    player.jumpTakeoffTimer = 0;
    player.isJetpacking = false;
    syncTurboFlightLifecycle(player);
    if (player.keys) {
      player.keys.left = false; player.keys.right = false;
      player.keys.up = false; player.keys.down = false;
      player.keys.space = false;
    }
  }

  if (targets) player._targets = targets;

  const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const isA1 = (curArena?.id === 'arena-1' || activeArenaId === 'ARENA_1' || activeArenaId === 'arena-1' || activeArenaId === 'HALLELUJAH_MOUNTAINS');
  const isA3 = (curArena?.id === 'arena-3' || activeArenaId === 'ARENA_3' || activeArenaId === 'ARENA_FOUNDRY' || activeArenaId === 'arena-3');
  const isA2 = (curArena?.id === 'arena-2' || activeArenaId === 'ARENA_2' || activeArenaId === 'ARENA_2_PANDORA' || activeArenaId === 'arena-2' || activeArenaId === 'ARENA_2_SECTOR_X');
  const isA4 = (curArena?.id === 'arena-4' || activeArenaId === 'ARENA_4' || activeArenaId === 'arena-4' || activeArenaId === 'ARENA_4_ORBITAL_BELT' || activeArenaId === 'ARENA_4_CANYON_DAM');
  const noFlatGround = isA3 || isA2 || isA1 || isA4;
  player.groundY = isA1 ? ((curArena && typeof curArena.mainDeckY === 'number') ? curArena.mainDeckY : 2100) : (isA4 ? ((curArena && typeof curArena.mainDeckY === 'number') ? curArena.mainDeckY : 1986) : (isA3 ? 900 : (isA2 ? 1350 : GROUND_Y)));
  if (!noFlatGround && !player.currentGroundY) player.currentGroundY = GROUND_Y;

  // Jeśli gracz stał na poziomie gruntu, a podłoże zniknęło (wyrwa) -> natychmiast traci kontakt z ziemią
  if (!noFlatGround && player.onGround && player.currentGroundY === GROUND_Y) {
    const isSupported = (typeof isGroundAt === 'function')
      ? (isGroundAt(player.x + 6) || isGroundAt(player.x + (player.w || 24) - 6))
      : true;
    if (!isSupported) {
      player.onGround = false;
      player.currentGroundY = null;
    }
  }

  // Obsługa Coyote Time i śledzenia stanu super-biegu przed opuszczeniem podłoża
  const sprintMaxSpeedVal = player.currentClass?.stats?.sprintMax || CONFIG.SPRINT_MAX || 6.8;
  const isCurrentlyGrounded = (player.onGround !== undefined ? player.onGround : true) && !player.isJumping;

  if (isCurrentlyGrounded) {
    player.coyoteTimer = 8;
    player.lastGroundedFloorY = player.currentGroundY || player.groundY || GROUND_Y;
    player.lastGroundVx = player.vx || 0;
    player.wasSprintingBeforeAir = (
      player.gaitMode === 'SPRINT' ||
      (player.sprintDuration || 0) >= 3 ||
      Math.abs(player.vx || 0) >= sprintMaxSpeedVal * 0.72 ||
      !!(player.rocketBoots && player.rocketBoots.dashing)
    );
  } else if (!player.isJumping) {
    if ((player.coyoteTimer || 0) > 0) {
      player.coyoteTimer--;
    }
  } else {
    player.coyoteTimer = 0;
  }

  if (spawnGrass) player._spawnGrass = spawnGrass;

  const isLocalHuman = (player === localPlayerRef && !player.isBot && !player.isRemote && !player.isAiTestControlled);
  decayVisualYOffset(player);
  updatePlayerFeedback(player);
  if (isLocalHuman) {
    if (isCurrentlyGrounded) {
      player.jumpAgeFrames = 0;
      player.jetpackUsedInAir = false;
    } else {
      player.jumpAgeFrames = (player.jumpAgeFrames || 0) + 1;
    }
  }

  player.currentClass?.onUpdate?.(player);

  // Krew kapiąca z ran przy krytycznie niskim HP (< 35%)
  const curHpDrip = Math.max(0, player.hp ?? 100);
  const maxHpDrip = player.maxHp || 100;
  if (curHpDrip < maxHpDrip * 0.35 && !player.isDead) {
    const dripChance = 0.025 + (1.0 - (curHpDrip / (maxHpDrip * 0.35))) * 0.045;
    if (Math.random() < dripChance) {
      const px = player.x + (player.w || 24) * (0.3 + Math.random() * 0.4);
      const py = player.y + (player.h || 70) * (0.35 + Math.random() * 0.35);
      spawnBloodDrip(px, py, (player.vx || 0) * 0.3 + (Math.random() - 0.5) * 0.6, 0.8 + Math.random() * 0.8, 1);
    }
  }

  let isMovingBackwards = (player.vx * player.facing < -0.1);
  player.isMovingBackwards = isMovingBackwards;

  if (player.kickBufferTimer > 0) player.kickBufferTimer--;
  if (player.headshotImmunityTimer > 0) player.headshotImmunityTimer--;
  if (player.helmetBurstGuardTimer > 0) player.helmetBurstGuardTimer--;
  if (player.kickCooldown > 0 && player.kickState === 'IDLE') player.kickCooldown--;
  if (player.shootCooldown > 0) player.shootCooldown--;
  if (player.dropThroughTimer > 0) {
    player.dropThroughTimer--;
    if (player.dropThroughTimer <= 0) {
      player.dropThroughPlatform = null;
      player._dropThroughOriginY = null;
    }
  }
  if (player.muzzleFlashTimer > 0) player.muzzleFlashTimer--;
  if (player.shootPoseTimer > 0) player.shootPoseTimer--;
  if (player.grenadeCooldown > 0) {
    player.grenadeCooldown = Math.max(0, player.grenadeCooldown - (1 / 60));
  }

  // Obsługa procedury pchnięcia nogami (Piston Takeoff) oraz amortyzacji lądowania
  if (player.jumpTakeoffTimer > 0) {
    player.jumpTakeoffTimer--;
  }

  if (player.landingSquatTimer > 0) {
    player.landingSquatTimer--;
  }

  // Obsługa oszołomienia (staggerTimer po Spartan Kick)
  const isStaggered = (player.staggerTimer > 0);
  if (isStaggered) {
    player.staggerTimer--;
    player.isCharging = false;
    player.isShooting = false;
    player.isJumpCharging = false;
    player.jumpSquatTimer = 0;
    player.jumpTakeoffTimer = 0;
    player.landingSquatTimer = 0;
    player.isJetpacking = false;
    syncTurboFlightLifecycle(player);
    player.jetpackPower = 0;
    if (player.raptorFlight) {
      player.raptorFlight.jukeTimer = 0;
      player.raptorFlight.isBraking = false;
    }
    if (player.throwAnim) {
      player.throwAnim.active = false;
      player.throwAnim.aiming = false;
    }
    if (player.staggerTimer === 0) {
      // 4. PŁYNNE WSTANIE PO UPŁYWIE OGŁUSZENIA:
      // Przywróć pełny collider stojący tylko jeśli gracz faktycznie leży na ziemi lub platformie.
      // Jeśli ogłuszenie wygasło w powietrzu (w locie), NIE teleportuj gracza – kontynuuje lot/opadanie.
      if (player.onGround && player.staggerLanded) {
        const platSurf = player.currentPlatform
          ? ((player.currentPlatform.isClosedPolygon || player.currentPlatform.isSlope || (Array.isArray(player.currentPlatform.surfacePoints) && player.currentPlatform.surfacePoints.length >= 2))
            ? getPlatformSurfaceY(player.currentPlatform, player.x + (player.w || 24) / 2, player.groundY || 1000)
            : (player.currentPlatform.y !== undefined ? player.currentPlatform.y : getPlatformSurfaceY(player.currentPlatform, player.x + (player.w || 24) / 2, player.groundY || 1000)))
          : null;
        const currentFloor = player.currentGroundY || player.lastGroundedFloorY || platSurf || (player.groundY || 1000);
        if (currentFloor) {
          player.y = currentFloor - (player.h || 70);
        }
        player.vy = 0;
        player.isJumping = false;
        player.onGround = true;
      } else {
        player.isJumping = true;
        player.onGround = false;
      }
      player.staggerRecoveryTimer = 14; // płynny powrót broni i ciała do stanu gotowości bojowej
      player.staggerImmunityTimer = 65; // ~1.1s nietykalności przed pętlą ponownego powalenia / stagger-lock
      player.staggerLanded = false;
    }
  }
  if (player.staggerRecoveryTimer > 0) {
    player.staggerRecoveryTimer--;
  }
  if (player.staggerImmunityTimer > 0) {
    player.staggerImmunityTimer--;
  }

  updateWeaponState(player);
  updatePlayerThrow(player);
  updatePlayerRoll(player, (pl) => !isCeilingBlockingStand(pl, GROUND_Y));
  syncTurboFlightLifecycle(player);

  const targetHolster = (player.isHolstered || !player.currentWeapon) ? 1.0 : 0.0;
  if (typeof player.holsterWeight !== 'number') {
    player.holsterWeight = targetHolster;
  } else {
    player.holsterWeight += (targetHolster - player.holsterWeight) * 0.22;
    if (Math.abs(targetHolster - player.holsterWeight) < 0.005) {
      player.holsterWeight = targetHolster;
    }
  }

  const isShootingStance = (!player.isHolstered && !player.isTurboFlying && !player.orbitalControlActive) && ((player.isShooting) || (player.shootPoseTimer > 0) || (player.shootCooldown > 0) || (player.muzzleFlashTimer > 0) || (player.isAiming) || (player.meleeState) || (player.isReloading));
  const targetWeight = isShootingStance ? 1.0 : 0.0;
  const weightRate = (targetWeight > (player.shootPoseWeight || 0)) ? 0.32 : 0.14;
  player.shootPoseWeight = (typeof player.shootPoseWeight === 'number')
    ? player.shootPoseWeight + (targetWeight - player.shootPoseWeight) * weightRate
    : targetWeight;
  if (player.shootPoseWeight < 0.001) player.shootPoseWeight = 0;
  else if (player.shootPoseWeight > 0.999) player.shootPoseWeight = 1;

  if (player.isCharging && !player.isStickCharging && !isStaggered) {
    const chargeRate = player.currentClass?.stats?.chargeSpeed || 0.035;
    player.chargePower = Math.min(1.0, player.chargePower + chargeRate);
  }

  if (player.isJumpCharging && !isStaggered) {
    player.jumpChargePower = Math.min(1.0, player.jumpChargePower + 0.038);
  }

  let inputAxisX = 0;
  let inputAxisY = 0;

  _postureOptsScratch.platforms = ARENA_PLATFORMS;
  _postureOptsScratch.customObstacles = customObstacles;
  _postureOptsScratch.groundY = GROUND_Y;
  _postureOptsScratch.arenaId = activeArenaId;

  // Wciśnięcie skoku / wykopu podnosi postać do najwyższej pozycji mieszczącej się pod stropem
  const standUpRequested = !player.isRolling && !!((keys && (keys.up || keys.space)) || (leftStick && leftStick.jumpTriggered) || (leftStick && leftStick.axisY < -0.40));
  if (standUpRequested && (player.isProne || player.isCrouching || player.crouchToggled)) {
    _postureOptsScratch.wantStand = true;
    _postureOptsScratch.crouchInputHeld = false;
    enforcePlayerPostureClearance(player, _postureOptsScratch);
  }

  // Wstawanie przy puszczeniu kierunku w dół na drążku (z poszanowaniem prześwitu stropu)
  if (player.isProne && player.enteredProneViaStickDown) {
    if (!leftStick || !leftStick.active || leftStick.axisY < 0.25) {
      player.enteredProneViaStickDown = false;
      _postureOptsScratch.wantStand = true;
      _postureOptsScratch.crouchInputHeld = false;
      enforcePlayerPostureClearance(player, _postureOptsScratch);
    }
  }

  // =========================================================================
  // OBSŁUGA KUCANIA I LEŻENIA (CROUCH & PRONE) POD KLAWISZEM CTRL / MOBILE
  // 1. Krótkie wciśnięcie / początek trzymania Ctrl (holdDuration < 450 ms):
  //    - postać wchodzi w stan kucania (CROUCH)
  // 2. Przytrzymanie Ctrl dłużej (> 400-500 ms, ok. 450 ms):
  //    - postać płynnie przechodzi ze stanu kucania w stan leżenia (PRONE)
  // 3. Puszczenie klawisza Ctrl / zwolnienie przycisku lub drążka:
  //    - postać natychmiast wstaje do pozycji stojącej (STAND), o ile sufit nie blokuje
  // 4. WŚLIZG (SLIDE) NIE JEST wyzwalany klawiszem Ctrl (wślizg wyłącznie pod Shiftem!)
  // =========================================================================
  const isCrouchInputActive = !!(
    (keys && (keys.crouch || keys.ctrl)) ||
    (leftStick && leftStick.active && leftStick.axisY > 0.40)
  );

  const crouchHeld = isCrouchInputActive && !isStaggered && !player.isRolling;

  if (crouchHeld) {
    if (!player.isDead) {
      const isGrounded = (player.onGround !== undefined) ? (player.onGround && !player.isJumping) : (!player.isJumping);
      if (isGrounded) {
        if (!player._crouchStartTime) {
          player._crouchStartTime = performance.now();
        }
        player.crouchHoldTimer = (player.crouchHoldTimer || 0) + 1;
        const holdDurationMs = performance.now() - player._crouchStartTime;
        const isStickCrouch = (leftStick && leftStick.active && leftStick.axisY > 0.40);
        let targetPosture;
        if (isStickCrouch) {
          // Na ekranie dotykowym drążek w dół to wyłącznie kucanie (pojedyncze lub trzymane),
          // a leżenie wyzwalane jest dedykowanym przyciskiem
          targetPosture = 'CROUCH';
        } else {
          targetPosture = evaluateCrouchState(player, true, Math.max(holdDurationMs, player.crouchHoldTimer * 16.666));
        }

        if (targetPosture === 'PRONE') {
          player.isProne = true;
          player.isCrouching = false;
          player.state = 'PRONE';
          player.hitboxHeight = 26;
        } else {
          player.isCrouching = true;
          player.isProne = false;
          player.state = 'CROUCH';
          player.hitboxHeight = 45;
        }
      }
    }
  } else {
    // Puszczenie klawisza Ctrl / zwolnienie przycisku lub powrót drążka do neutralnej pozycji
    player._crouchStartTime = 0;
    player.crouchHoldTimer = 0;

    if (player.isCrouching && !player.isProne) {
      const isHoldingDownArrow = !!(keys && keys.down);
      if (!isHoldingDownArrow && !player.crouchToggled) {
        if (!isCeilingBlockingStand(player, GROUND_Y)) {
          player.isCrouching = false;
          player.state = 'STAND';
          player.hitboxHeight = player.h || 70;
        }
      }
    }
  }

  // Utrzymanie stanu kucania przy aktywnym przełączniku (toggle crouch)
  if (player.crouchToggled && !player.isProne && !player.isJumping && !player.isRolling) {
    player.isCrouching = true;
    player.state = 'CROUCH';
    player.hitboxHeight = 45;
  }

  if (isLocalHuman && !isStaggered && !player.isRolling && !player.isJumping && player.jumpSquatTimer <= 0 && (player.onGround || (player.coyoteTimer || 0) > 0) && consumeJumpBuffer(player)) {
    if (initiatePlayerJump(player, spawnGrass)) {
      if (keys) keys.up = false;
      if (leftStick && leftStick.active && leftStick.axisY < -0.16) {
        leftStick.jetpackNeutralized = false;
        leftStick.jumpTriggered = true;
      }
    }
  }
  if (isLocalHuman) tickJumpBuffer(player);

  if (keys && !isStaggered) {
    if (keys.right) inputAxisX += 1;
    if (keys.left) inputAxisX -= 1;

    const isHoldingDown = !!keys.down;
    if (isHoldingDown) {
      inputAxisY += 1;
      if (!player.isProne && !player.isJumping) {
        player.isCrouching = true;
        player.state = 'CROUCH';
      }
    } else if (!player.crouchToggled && !crouchHeld && !player.isProne) {
      if (!isCeilingBlockingStand(player, GROUND_Y)) {
        player.isCrouching = false;
        if (player.state === 'CROUCH') {
          player.state = 'STAND';
          player.hitboxHeight = player.h || 70;
        }
      }
    }

    if (keys.up && !player.isJumping && player.jumpSquatTimer <= 0) {
      if (player.currentClass?.id === 'ENFORCER') {
        const now = (typeof performance !== 'undefined') ? performance.now() : Date.now();
        const belt = player.blastBelt;
        const isDownCombo = (belt && belt.downTapDetected && ((now - belt.downTapTime) <= 300)) ||
          (player._lastDownPressTime && ((now - player._lastDownPressTime) <= 300));
        if (belt) {
          belt.downTapDetected = false;
          belt.downTapTime = 0;
        }
        player.isJumpCharging = false;
        player.jumpChargePower = 0;
        if (isDownCombo) {
          triggerEnforcerBlastJump(player, player.facing || 0, spawnGrass);
        } else {
          initiatePlayerJump(player, spawnGrass);
        }
      } else {
        initiatePlayerJump(player, spawnGrass);
      }
      keys.up = false;
    }
  }

  if (leftStick && leftStick.active && !isStaggered) {
    const sMag = Math.hypot(leftStick.axisX, leftStick.axisY);
    if (sMag < 0.18 || leftStick.axisY < -0.20) {
      if (!keys?.down && !crouchHeld) {
        if (!isCeilingBlockingStand(player, GROUND_Y)) {
          // Resetuj pozycję tylko przy celowym pchnięciu w górę (axisY < -0.30)
          // lub jeśli gracz nie miał aktywnego przełącznika (crouchToggled) i nie leżał
          if (leftStick.axisY < -0.30) {
            player.isCrouching = false;
            player.isProne = false;
            player.crouchToggled = false;
            if (player.state === 'CROUCH' || player.state === 'PRONE') {
              player.state = 'STAND';
              player.hitboxHeight = player.h || 70;
            }
          } else if (!player.crouchToggled && !player.isProne) {
            player.isCrouching = false;
            if (player.state === 'CROUCH') {
              player.state = 'STAND';
              player.hitboxHeight = player.h || 70;
            }
          }
        }
      }
    }

    inputAxisX = leftStick.axisX;
    inputAxisY = leftStick.axisY;

    if (leftStick.axisY > 0.40) {
      const angleFromDownRad = Math.atan2(Math.abs(leftStick.axisX), Math.max(0.0001, leftStick.axisY));
      const angleDeg = angleFromDownRad * (180 / Math.PI);
      if (angleDeg < 20) {
        inputAxisX = 0; // Kucanie w miejscu
      }
    }
  } else if (!keys?.down && !crouchHeld && !isStaggered && leftStick && !leftStick.active) {
    // Puszczenie gałki podrywa postać na równe nogi tylko jeśli nie ma toggle i nie leży
    if (player.isCrouching && !player.crouchToggled && !player.isProne) {
      if (!isCeilingBlockingStand(player, GROUND_Y)) {
        player.isCrouching = false;
        if (player.state === 'CROUCH') {
          player.state = 'STAND';
          player.hitboxHeight = player.h || 70;
        }
      }
    }
  }

  if (player.isProne) {
    player.isCrouching = false;
  }
  _postureOptsScratch.wantStand = false;
  _postureOptsScratch.crouchInputHeld = Boolean(crouchHeld || (keys && keys.down));
  enforcePlayerPostureClearance(player, _postureOptsScratch);

  if (isStaggered) {
    inputAxisX = 0;
    inputAxisY = 0;
    if (player.onGround || player.staggerLanded) {
      player.vx *= 0.70; // Gwałtowne wygaszanie prędkości poziomej (tarcie ciała o podłoże)
      if (Math.abs(player.vx) < 0.15) player.vx = 0;
      if (typeof player.airVx === 'number') player.airVx = 0;
    } else {
      player.vx *= 0.985;
      if (typeof player.airVx === 'number') player.airVx *= 0.985;
    }
  }

  const isTryingToMoveBackwards = (inputAxisX * player.facing < -0.05);

  const walkMax = player.currentClass?.stats?.walkMax || CONFIG.WALK_MAX;
  const jogMax = player.currentClass?.stats?.jogMax || CONFIG.JOG_MAX;
  const sprintMax = player.currentClass?.stats?.sprintMax || CONFIG.SPRINT_MAX;
  const accel = player.currentClass?.stats?.accel || CONFIG.ACCEL;
  const decel = player.currentClass?.stats?.decel || CONFIG.DECEL;

  let targetTopSpeed;
  if (player.isProne) {
    targetTopSpeed = Math.round(walkMax * 0.28 * 100) / 100;
  } else if (player.isCrouching) {
    targetTopSpeed = CONFIG.CROUCH_SPEED;
  } else {
    const isSprint = Math.abs(inputAxisX) > 0.75;
    if (isSprint && !isTryingToMoveBackwards) targetTopSpeed = sprintMax;
    else if (Math.abs(inputAxisX) > 0.45 || isTryingToMoveBackwards) targetTopSpeed = jogMax;
    else targetTopSpeed = walkMax;
  }
  if (isTryingToMoveBackwards && targetTopSpeed > jogMax) {
    targetTopSpeed = jogMax;
  }

  // Lekki spadek mobilności ciężkiego pancerza Juggernaut oraz wagi M134 Minigun
  if (player.isJuggernaut) {
    targetTopSpeed *= 0.88;
  }
  if (player.currentWeapon?.id === 'MINIGUN' && !player.isHolstered) {
    const spinSlowdown = (player.minigunSpin || 0) * 0.35;
    const baseHeavySlowdown = 0.15;
    targetTopSpeed *= Math.max(0.40, 1.0 - (baseHeavySlowdown + spinSlowdown));
  }

  const curSpeedPre = Math.abs(player.vx);
  if (player.isJumpCharging && curSpeedPre < 0.8) {
    targetTopSpeed *= (1.0 - player.jumpChargePower * 0.55);
  }
  if (!player.isJumping) {
    if (player.kickMode === 'SPARTAN' && player.kickState !== 'IDLE') {
      targetTopSpeed = 0;
    } else if (player.kickState === 'SWING' || player.kickState === 'RECOVER') {
      targetTopSpeed = walkMax * 0.45;
    } else if (player.isCharging) {
      targetTopSpeed *= (1.0 - (player.chargePower || 0) * 0.40);
    }
  }
  player.intendedVx = Math.abs(inputAxisX) > 0.05 ? inputAxisX * targetTopSpeed : 0;

  const isHighSpeedTurn = Math.abs(player.vx) > 2.0;

  let targetFacing = player.facing;
  const isAimingActive = player.isAiming || player.isShooting || (player.shootPoseTimer > 0);
  const touchRightStickActive = Boolean(typeof window !== 'undefined' && window.rightStick && window.rightStick.active);
  const isMeleeActiveOrEquipped = Boolean(player.meleeState || player.currentWeapon?.isMelee);

  if (player.isRolling) {
    const rollDirLock = (player.rollDir && player.rollDir < 0) ? -1 : 1;
    player.facing = rollDirLock;
    player.facingDir = rollDirLock;
    player.yaw = rollDirLock < 0 ? Math.PI : 0;
    targetFacing = rollDirLock;
  } else if (player.isTurboFlying) {
    targetFacing = (player.facing < 0) ? -1 : 1;
  } else if (isTouchDevice && !player.isBot) {
    if (touchRightStickActive && typeof player.aimX === 'number' && !isNaN(player.aimX)) {
      targetFacing = (player.aimX < player.x + player.w / 2) ? -1 : 1;
    } else if (isMeleeActiveOrEquipped) {
      if (inputAxisX > 0.1) {
        targetFacing = 1;
      } else if (inputAxisX < -0.1) {
        targetFacing = -1;
      }
    } else if (isAimingActive && typeof player.aimX === 'number' && !isNaN(player.aimX)) {
      targetFacing = (player.aimX < player.x + player.w / 2) ? -1 : 1;
    } else if (inputAxisX > 0.1) {
      targetFacing = 1;
    } else if (inputAxisX < -0.1) {
      targetFacing = -1;
    }
  } else {
    if (typeof player.aimX === 'number' && !isNaN(player.aimX)) {
      targetFacing = (player.aimX < player.x + player.w / 2) ? -1 : 1;
    } else if (inputAxisX > 0.1) {
      targetFacing = 1;
    } else if (inputAxisX < -0.1) {
      targetFacing = -1;
    }
  }

  if (!player.isRolling) {
    if (player.facing !== targetFacing) {
      player.facing = targetFacing;
      player.sprintDuration = 0;
      player.turnMode = isHighSpeedTurn ? 'BACK' : 'FRONT';
      if (player.turnMode === 'FRONT') {
        if (player.yaw <= -Math.PI + 0.05) player.yaw = Math.PI;
      } else {
        if (player.yaw >= Math.PI - 0.05) player.yaw = -Math.PI;
      }
    }

    let targetYaw = 0;
    if (player.facing === 1) {
      targetYaw = 0;
    } else {
      targetYaw = (player.turnMode === 'FRONT') ? Math.PI : -Math.PI;
    }

    const turnRate = player.meleeState ? 0.42 : (isHighSpeedTurn ? 0.30 : 0.22);
    player.yaw += (targetYaw - player.yaw) * turnRate;

    if (Math.abs(targetYaw - player.yaw) < 0.03) {
      player.yaw = targetYaw;
    }
  }

  if (player.rocketBoots && player.rocketBoots.dashing) {
    // AKTYWNY RAKIETOWY DASH (KLASA STRIKER / ROCKET BOOTS)
    // Wektor prędkości jest w 100% narzucany przez silniki butów odrzutowych.
    player.vx = player.rocketBoots.dashDirX * player.rocketBoots.dashSpeed;
    player.airVx = player.vx;
    if (player.rocketBoots.dashType === 'AIR') {
      player.vy = player.rocketBoots.dashDirY * player.rocketBoots.dashSpeed;
    }
  } else if (player.raptorFlight && player.raptorFlight.jukeTimer > 0) {
    // AKTYWNY AIR JUKE KLASY RAPTOR
    player.vx = player.raptorFlight.jukeDirX * player.raptorFlight.jukeSpeed;
    player.airVx = player.vx;
  } else if (player.staggerTimer > 0) {
      // Podczas ogłuszenia (stagger po wykopie) gracz nie kontroluje ruchu (brak sterowania A/D)
      if (player.onGround && player.staggerLanded) {
        player.vx *= 0.82;
      } else {
        player.vx *= 0.985;
      }
      player.airVx = player.vx;
      player.sprintDuration = 0;
    } else if (player.knockbackTimer > 0) {
      // Odrzut po eksplozji RPG/granatu: zachowaj wysoka predkosc paraboli bez natychmiastowego clampowania
      player.knockbackTimer--;
      player.vx = (player.vx || 0) * (player.onGround ? 0.88 : 0.990) + inputAxisX * 0.14;
      player.airVx = player.vx;
      player.sprintDuration = 0;
    } else if (player.isJumping) {
      if (player.sprintJumpTimer > 0) player.sprintJumpTimer--;
      const isSprintLeap = !!(player.isSprintJump || (player.sprintJumpTimer > 0));
      const sprintSpeed = (player.currentClass?.stats?.sprintMax || CONFIG.SPRINT_MAX);
      const launchSpeed = Math.max(sprintSpeed, Math.abs(player.jumpLaunchSpeed || player.airVx || 0));
      const maxAirSpeed = player.isJetpacking
        ? (sprintSpeed * 1.1)
        : (isSprintLeap ? (launchSpeed * 1.05) : jogMax);

      if (player.isJetpacking && player.raptorFlight && player.raptorFlight.horizControlledThisFrame) {
        // Poziomy ciag i hamowanie Raptora zostaly juz przeliczone w applyRaptorJetpackThrust
        player.raptorFlight.horizControlledThisFrame = false;
        player.vx = player.airVx;
      } else {
        if (Math.abs(inputAxisX) > 0.05) {
          if (player.isJetpacking) {
            const targetJetVx = inputAxisX * maxAirSpeed;
            if (Math.abs(player.airVx) > maxAirSpeed && Math.sign(inputAxisX) === Math.sign(player.airVx)) {
              // Szybuje szybciej w tę samą stronę – nie wyhamowuj pędu
            } else {
              player.airVx += (targetJetVx - player.airVx) * 0.14;
            }
          } else if (isSprintLeap && Math.sign(inputAxisX) === Math.sign(player.airVx)) {
            // Trzymanie kierunku podczas wyskoku ze sprintu/super-biegu:
            // Pełne podtrzymanie pędu dalekiego skoku bez wyhamowywania do prędkości truchtu
            if (Math.abs(player.airVx) < launchSpeed) {
              player.airVx += inputAxisX * accel * 0.8;
            }
          } else {
            player.airVx += inputAxisX * accel * 0.7;
          }
          // Zachowanie pędu: nie przycinaj jeśli postać leci z prędkością wyskoku ze sprintu
          const effectiveMax = Math.max(maxAirSpeed, Math.abs(player.airVx));
          player.airVx = Math.max(-effectiveMax, Math.min(effectiveMax, player.airVx));
        } else if (player.isJetpacking) {
          // Puszczenie wejścia w locie na jetpacku: wygaszanie pędu szybowania (PC i Mobile)
          if (Math.abs(player.airVx) < 1.0) {
            player.airVx *= 0.94;
          } else {
            player.airVx *= 0.97;
          }
        }
        player.vx = player.airVx;
        player.airVx *= isSprintLeap ? 0.9985 : (player.isJetpacking ? 0.985 : 0.995);
      }
    } else if (player.isRolling) {
      player.sprintDuration = 0;
    } else if (player.kickMode === 'SPARTAN' && player.kickState !== 'IDLE') {
      // Dynamiczny Running Spartan Kick w pełnym biegu z zachowaniem pędu natarcia
      const isRunningKick = (Math.abs(player.vx) > 2.0);
      if (isRunningKick) {
        player.vx *= 0.94;
      } else {
        player.vx *= 0.76;
      }
      player.sprintDuration = 0;
    } else {
      if (isLocalHuman) tickGroundMoveMemory(player);
      const targetVx = inputAxisX * targetTopSpeed;
      if (Math.abs(inputAxisX) > 0.05) {
        const useTouchTurn = isTouchDevice && !!(leftStick && leftStick.active);
        const effAccel = isLocalHuman ? getGroundAccelRate(player, inputAxisX, accel, useTouchTurn) : accel;
        player.vx += (targetVx - player.vx) * effAccel;
        if (isLocalHuman) {
          maybeSpawnSkidDust(player, inputAxisX, () => spawnGroundPuff(
            player.x + (player.w || 24) * 0.5,
            player.currentGroundY || GROUND_Y,
            { count: isTouchDevice ? 4 : 5, dirX: Math.sign(player.vx || 1), spreadDir: 'skid', speedScale: 1.10 }
          ));
        }
      } else {
        player.vx *= decel;
      }

      if (player.kickState === 'SWING' || player.kickState === 'RECOVER') {
        player.vx *= 0.80;
        player.sprintDuration = 0;
      }

      if (player.shootPoseWeight > 0.2 && Math.abs(inputAxisX) < 0.15) {
        player.vx *= 0.65;
      }
    }

    if (Math.abs(player.vx) < 0.02) player.vx = 0;
    player.vx = Math.max(-28, Math.min(28, player.vx || 0));
    player.x += player.vx;

    // Automatyczne znizenie pozycji przy wejsciu w szczeline (przed kolizja) oraz zwolnienie po wyjsciu
    _postureOptsScratch.wantStand = false;
    _postureOptsScratch.crouchInputHeld = Boolean(crouchHeld || (keys && keys.down));
    enforcePlayerPostureClearance(player, _postureOptsScratch);

    const speed = Math.abs(player.vx);

    isMovingBackwards = (player.vx * player.facing < -0.1);
    player.isMovingBackwards = isMovingBackwards;

    if (player.isRolling) {
      player.gaitMode = 'ROLL';
      player.state = 'ROLL';
      player.hitboxHeight = player.h;
    } else if (player.isProne) {
      player.gaitMode = speed > 0.08 ? 'CRAWL' : 'PRONE';
      player.state = 'PRONE';
      player.hitboxHeight = 26;
      const crawlDir = isMovingBackwards ? -1 : 1;
      player.crawlPhase = (player.crawlPhase || 0) + crawlDir * speed * 0.16;
    } else if (player.isCrouching) {
      player.gaitMode = speed > 0.1 ? 'CROUCH_WALK' : 'CROUCH';
      player.state = 'CROUCH';
      player.hitboxHeight = 45; // 60-70% normalnej wysokości (~64.3% z 70)
    } else {
      player.hitboxHeight = player.h || 70;
      if (player.isJumping) player.state = 'JUMP';
      else player.state = 'STAND';

      if (speed < 0.1) player.gaitMode = 'IDLE';
      else if (speed <= walkMax + 0.15) player.gaitMode = 'WALK';
      else if (speed <= jogMax + 0.15) player.gaitMode = 'JOG';
      else player.gaitMode = 'SPRINT';
    }

    if (player.gaitMode === 'SPRINT' && !isMovingBackwards && !player.isJumping && !player.isCrouching && !player.isProne && player.kickState === 'IDLE' && !player.isCharging) {
      player.sprintDuration = (player.sprintDuration || 0) + 1;
    } else {
      player.sprintDuration = 0;
    }

    if (player.gaitMode !== 'IDLE' && player.gaitMode !== 'CROUCH' && player.gaitMode !== 'PRONE' && player.gaitMode !== 'CRAWL' && !player.isJumping) {
      let freq = 0.038;
      if (player.gaitMode === 'CROUCH_WALK') freq = 0.055;
      if (player.gaitMode === 'WALK') freq = 0.1047;
      if (player.gaitMode === 'JOG') freq = 0.052;
      if (player.gaitMode === 'SPRINT') freq = player.rocketBoots?.dashing ? 0.026 : 0.040;

      if (isMovingBackwards) {
        player.stridePhase -= speed * freq;
      } else {
        player.stridePhase += speed * freq;
      }

      const currentFloor = player.currentGroundY || GROUND_Y;
      const grassFn = spawnGrass || player._spawnGrass;
      if (player.gaitMode === 'SPRINT' && Math.sin(player.stridePhase) > 0.85 && typeof grassFn === 'function') {
        grassFn(player.x + player.w / 2, currentFloor, player.facing);
      }
    }

  const hipX = player.x + player.w / 2;
  const hipY = player.y + getPlayerColliderHeight(player) - 40 + player.pelvisY;

  const classCooldownSec = player.kickCooldownTime ?? player.currentClass?.stats?.kickCooldown ?? player.classConfig?.stats?.kickCooldown ?? 0.50;
  const baseKickCd = Math.max(24, Math.round(classCooldownSec * 60));

  if (player.kickMode === 'SPARTAN' && player.kickState !== 'IDLE') {
    player.spartanTimer++;
    const duration = player.spartanDuration || 22;
    const kickTargets = getSpartanKickTargets(player.spartanTimer, duration, hipX, hipY, player.facing, player.currentGroundY || GROUND_Y);
    player.kickingFootX = kickTargets.kicking.x;
    player.kickingFootY = kickTargets.kicking.y;

    if (player.spartanTimer >= 6 && player.spartanTimer <= 9 && !player.hitThisSwing) {
      const activeArena = getActiveArena();
      const kickHitbox = {
        x: player.facing === 1 ? hipX : hipX - 50,
        y: hipY - 20,
        w: 50,
        h: 40,
        footX: player.kickingFootX,
        footY: player.kickingFootY
      };
      activeArena?.onKickHit?.(player, kickHitbox);
      applySpartanKickHit(player, targets || player._targets, customObstacles, player.currentGroundY || GROUND_Y, spawnGrass);
    }

    if (player.spartanTimer >= duration) {
      const whiffPenalty = player.hitThisSwing ? 0 : 10;
      player.kickState = 'IDLE';
      player.kickMode = 'SPARTAN';
      player.hitThisSwing = false;
      player.kickCooldown = Math.max(36, baseKickCd + 12 + whiffPenalty);
      player.spartanTarget = null;
      player.chargePower = 0;
      player.kickPower = 0;
      player.kickingFootX = 0;
      player.kickingFootY = 0;
    }
  }

  let targetTilt = 0;
  if (player.jumpTakeoffTimer > 0 && !player.isJetpacking) {
    targetTilt = (player.jumpLaunchSpeed > 0.8 ? 0.20 : 0.08) * player.facing;
  } else if (player.isJumpCharging) {
    if (speed < 0.8) {
      targetTilt = 0.12 * player.jumpChargePower * player.facing;
    } else {
      const baseTilt = (player.gaitMode === 'SPRINT')
        ? 0.28 + ((speed - jogMax) / 2.6) * 0.10
        : (player.gaitMode === 'JOG')
          ? 0.08 + ((speed - walkMax) / 2.0) * 0.04
          : (speed / walkMax) * 0.015;
      targetTilt = (baseTilt + player.jumpChargePower * 0.08) * player.facing;
    }
  } else if (player.staggerTimer > 0) {
    targetTilt = -Math.PI / 2 * player.facing;
  } else if (player.kickMode === 'SPARTAN' && player.kickState !== 'IDLE') {
    const t = player.spartanTimer || 0;
    if (t <= 4) {
      targetTilt = 0.15 * player.facing;
    } else if (t <= 15) {
      targetTilt = -0.45 * player.facing;
    } else {
      const w = Math.min(1.0, (t - 15) / 7);
      targetTilt = lerp(-0.45, 0.0, w) * player.facing;
    }
  } else if (player.isRolling) {
    const rollPose = getRollPoseTransform(player);
    targetTilt = rollPose.torsoCurl * rollPose.dir;
  } else if (player.isProne) {
    // Dynamiczne unoszenie klatki piersiowej na łokciach:
    // W poziomie (~1.25 rad / 71 st), przy celowaniu w górę korpus unosi się płynnie ku górze (~0.84 rad / 48 st),
    // a przy celowaniu w dół lub czołganiu klatka przylega nisko do ziemi (~1.34 rad / 77 st)
    const isCrawlingNow = speed > 0.08;
    const crawlP = player.crawlPhase || 0;
    let rawAimP = 0;
    if (typeof player.aimX === 'number' && typeof player.aimY === 'number' && !isNaN(player.aimX) && !isNaN(player.aimY)) {
      const shEstX = hipX + 20 * player.facing;
      const shEstY = (player.currentGroundY || GROUND_Y) - 14;
      const dxAim = (player.aimX - shEstX) * player.facing;
      const dyAim = player.aimY - shEstY;
      rawAimP = Math.atan2(dyAim, Math.max(12, dxAim)) - (Number.isFinite(player.crawlSlopeAngle) ? player.crawlSlopeAngle * (player.facing || 1) : 0);
    }
    const clampedAimP = Math.max(-1.18, Math.min(0.42, rawAimP));

    let proneTilt = isCrawlingNow
      ? (1.28 + Math.sin(crawlP * 2) * 0.025)
      : 1.25;

    if (clampedAimP < 0) {
      proneTilt = Math.max(0.84, proneTilt + clampedAimP * 0.38);
    } else {
      proneTilt = Math.min(1.36, proneTilt + clampedAimP * 0.25);
    }
    targetTilt = proneTilt * player.facing;
  } else if (player.isCrouching) {
    if (player.gaitMode === 'CROUCH_WALK') {
      if (isMovingBackwards) {
        // Czujny krok wsteczny z bronią w przykucu
        targetTilt = 0.28 * player.facing;
      } else {
        // Chodzenie w niskim pochyleniu (tactical prowl / hunched stalker walk):
        const crouchLean = 0.40 + Math.min(0.06, (speed / 1.6) * 0.06);
        targetTilt = crouchLean * player.facing;
      }
    } else {
      // W miejscu (CROUCH) - stabilna pozycja taktyczna z ugiętymi kolanami i lekkim pochyleniem
      targetTilt = 0.20 * player.facing;
    }
  } else if (player.isJumping || player.isJetpacking || (player.raptorFlight?.jukeTimer > 0)) {
    const velXRatio = Math.max(-1.0, Math.min(1.0, (player.vx || 0) / (sprintMax || 6.8)));
    const isUsingStick = !!(leftStick && leftStick.active && !player.isBot);
    const rf = player.raptorFlight;
    const isRaptorJuking = !!(rf && rf.jukeTimer > 0);
    const isRaptorBraking = !!(rf && rf.isBraking);
    if (isRaptorJuking) {
      targetTilt = Math.max(-0.55, Math.min(0.55, rf.jukeDirX * 0.55));
    } else if (isUsingStick) {
      // Na drążku dotykowym: płynne pochylenie bezpośrednio według wychylenia gałki i prędkości lotu
      const stickX = leftStick.axisX || 0;
      if (player.isJetpacking) {
        targetTilt = Math.max(-0.52, Math.min(0.52, stickX * 0.38 + velXRatio * 0.14));
      } else {
        targetTilt = Math.max(-0.28, Math.min(0.28, stickX * 0.16 + velXRatio * 0.12));
      }
    } else {
      // Na klawiaturze: wyraźniejsze pochylenie w kierunku lotu Raptora
      if (player.isJetpacking) {
        targetTilt = Math.max(-0.38, Math.min(0.38, inputAxisX * 0.24 + velXRatio * 0.14));
      } else {
        targetTilt = Math.max(-0.18, Math.min(0.18, inputAxisX * 0.07 + velXRatio * 0.09));
      }
    }
    if (isRaptorBraking && !isRaptorJuking) {
      const brakeLean = -Math.sign(player.vx || 0) * 0.36;
      targetTilt = Math.max(-0.52, Math.min(0.52, targetTilt * 0.45 + brakeLean * 0.55));
    }
  } else if (isMovingBackwards) {
    targetTilt = -0.08 * player.facing;
  } else if (player.gaitMode === 'IDLE') {
    targetTilt = 0;
  } else {
    if (player.gaitMode === 'WALK') targetTilt = ((speed / walkMax) * 0.045) * player.facing;
    else if (player.gaitMode === 'JOG') targetTilt = (0.08 + ((speed - walkMax) / 2.0) * 0.04) * player.facing;
    else if (player.gaitMode === 'SPRINT') targetTilt = (0.28 + ((speed - jogMax) / 2.6) * 0.10) * player.facing;
  }

  const canAimTorsoAssist = !player.isProne && !player.isRolling && !player.isJumping && !player.isJetpacking && !(player.raptorFlight?.jukeTimer > 0) && !player.isJumpCharging && !(player.staggerTimer > 0) && !(player.kickMode === 'SPARTAN' && player.kickState !== 'IDLE') && !(player.throwAnim && player.throwAnim.active);
  const localAimPitch = resolveLocalAimPitch(player, player.facing || 1, hipX, hipY - 24);
  const aimTorsoTargets = computeHeadAimTargets(localAimPitch, targetTilt * (player.facing || 1), canAimTorsoAssist);
  player._aimTorsoAssistApplied = canAimTorsoAssist ? (aimTorsoTargets.torsoAssist * (player.facing || 1)) : 0;

  if (player.shootPoseWeight > 0 && !player.isProne && !player.isJumping && !player.isJetpacking) {
    const shootingLean = (player.isCrouching ? 0.09 : 0.075) * (1 - aimTorsoTargets.upAssistRatio);
    targetTilt += shootingLean * player.facing * player.shootPoseWeight;
  }
  targetTilt += player._aimTorsoAssistApplied;

  if ((player.kickMode === 'SPARTAN' && player.kickState !== 'IDLE') || player.staggerTimer > 0) {
    player.torsoTilt = targetTilt;
    player.torsoTiltVel = 0;
  } else if (player.isJumping || player.isJetpacking) {
    // Miękka, krytycznie tłumiona interpolacja kąta pochylenia w locie (bez szarpnięć)
    const tiltForce = (targetTilt - player.torsoTilt) * 0.15;
    player.torsoTiltVel = (player.torsoTiltVel + tiltForce) * 0.72;
    player.torsoTilt += player.torsoTiltVel;
  } else {
    const tiltForce = (targetTilt - player.torsoTilt) * 0.22;
    player.torsoTiltVel = (player.torsoTiltVel + tiltForce) * 0.76;
    player.torsoTilt += player.torsoTiltVel;
  }

  const colH = getPlayerColliderHeight(player);
  if (!player.isProne || !player.onGround) {
    stepCrawlSlopeAngle(player, 0);
  }

  if (player.inMinecart || player._inCart) {
    // Postać w wagoniku stoi stabilnie na podłodze wózka i porusza się razem z nim
    player.onGround = true;
    player.isJumping = false;
    player.vy = 0;
    if (player._inCart) {
      const cartFloor = player._inCart.y + 48;
      player.currentGroundY = cartFloor;
      player.y = cartFloor - colH;
    }
  } else if (player.staggerTimer > 0 && player.staggerLanded && player.onGround) {
    // Przez resztę czasu ogłuszenia (do końca 2 sekund) postać leży nieruchomo płasko na powierzchni gruntu
    player.vy = 0;
    player.isJumping = false;
    const platSurf = player.currentPlatform
      ? ((player.currentPlatform.isClosedPolygon || player.currentPlatform.isSlope || (Array.isArray(player.currentPlatform.surfacePoints) && player.currentPlatform.surfacePoints.length >= 2))
        ? getPlatformSurfaceY(player.currentPlatform, player.x + (player.w || 24) / 2, player.groundY || 1000)
        : (player.currentPlatform.y !== undefined ? player.currentPlatform.y : getPlatformSurfaceY(player.currentPlatform, player.x + (player.w || 24) / 2, player.groundY || 1000)))
      : null;
    const currentFloor = player.currentGroundY || player.lastGroundedFloorY || platSurf || (player.groundY || 1000);
    if (currentFloor) {
      player.y = currentFloor - colH;
    }
    if (player.currentGroundY && player.y + colH > player.currentGroundY) {
      player.y = player.currentGroundY - colH;
    }
  } else if (player.isProne && player.onGround && typeof player.currentGroundY === 'number') {
    // W leżeniu na platformie/stoku podążaj płynnie za kątem nachylenia (bez mikropodskoków przy zejściu w dół)
    const slopeDy = (Number.isFinite(player.groundSlope) && Math.abs(player.groundSlope) > 0.005)
      ? Math.max(-6, Math.min(6, (player.vx || 0) * player.groundSlope))
      : 0;
    const expectedFloor = player.currentGroundY + slopeDy;
    if (player.y + colH > expectedFloor || Math.abs(player.y + colH - expectedFloor) < 6.0) {
      player.y = expectedFloor - colH;
      if (player.vy > 0) player.vy = 0;
    }
  } else if (player.isAcidDying || (player.acidDeath && player.acidDeath.active)) {
    // Spowolnienie opadania - ociężałe zanurzanie w gęstym kwasie
    player.vx = 0;
    player.vy = Math.min(Math.max((player.vy || 0) * 0.85, 0.3), 1.0);
    player.y += player.vy;
    player.onGround = false;
    player.currentGroundY = null;
    player.currentPlatform = null;
  } else {
    if (player.rocketBoots && player.rocketBoots.dashing && player.rocketBoots.dashType === 'AIR') {
      // Wektor pionowy jest w 100% narzucany przez kierunek dasha butów odrzutowych (góra, skosy, boki)
      player.vy = player.rocketBoots.dashDirY * player.rocketBoots.dashSpeed;
    } else if (player.raptorFlight && player.raptorFlight.jukeTimer > 0) {
      player.vy = player.raptorFlight.jukeDirY * player.raptorFlight.jukeSpeed + CONFIG.GRAVITY * 0.05;
    } else {
      player.vy += CONFIG.GRAVITY;
    }
    player.y += player.vy;

    const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
    const isA1 = (curArena?.id === 'arena-1' || activeArenaId === 'ARENA_1' || activeArenaId === 'arena-1' || activeArenaId === 'HALLELUJAH_MOUNTAINS');
    const isA5 = (curArena?.id === 'arena-5' || activeArenaId === 'ARENA_5' || activeArenaId === 'arena-5' || activeArenaId === 'PREFAB_TOWER');
    const isA4 = (curArena?.id === 'arena-4' || activeArenaId === 'ARENA_4' || activeArenaId === 'arena-4' || activeArenaId === 'ARENA_4_ORBITAL_BELT' || activeArenaId === 'ARENA_4_CANYON_DAM');
    const isA3 = (curArena?.id === 'arena-3' || activeArenaId === 'ARENA_3' || activeArenaId === 'ARENA_FOUNDRY' || activeArenaId === 'arena-3');
    const isA2 = (curArena?.id === 'arena-2' || activeArenaId === 'ARENA_2' || activeArenaId === 'ARENA_2_PANDORA' || activeArenaId === 'arena-2' || activeArenaId === 'ARENA_2_SECTOR_X');
    if (isA5) {
      const a5Floor = (typeof window !== 'undefined' && typeof window.arena5State?.currentFloorY === 'number')
        ? window.arena5State.currentFloorY
        : 1200;
      const groundFloorLimit = a5Floor - colH;
      if (player.y >= groundFloorLimit && player.y <= groundFloorLimit + Math.max(30, player.vy + 16)) {
        const wasGrounded = !!(player.onGround && !player.isJumping);
        const impactVy = player.vy;
        player.y = groundFloorLimit;
        player.vy = 0;
        player.isJumping = false;
        player.isSprintJump = false;
        player.sprintJumpTimer = 0;
        player.coyoteTimer = 8;
        player.lastGroundVx = player.vx;
        player.onGround = true;
        player.jetpackKeyNeutralized = true;
        player.airVx = 0;
        player.currentGroundY = a5Floor;
        player.dropThroughTimer = 0;
        player.dropThroughPlatform = null;

        if (player.isGroundSlamming) {
          executeEnforcerGroundSlamImpact(player, a5Floor);
        }
        if (player.rocketBoots?.dashing && player.rocketBoots.dashType === 'AIR') {
          player.rocketBoots.dashing = false;
          player.rocketBoots.dashType = 'NONE';
          player.rocketBoots.dashTimer = 0;
        }
        if (player.raptorFlight?.jukeTimer > 0) {
          player.raptorFlight.jukeTimer = 0;
        }
        applyLandingFeedback(player, impactVy, {
          wasGrounded,
          centerX: player.x + (player.w || 24) * 0.5,
          floorY: a5Floor,
          spawnGroundPuffFn: spawnGroundPuff,
          allowHardLandingPuff: true
        });
      }
    } else if (!isA3 && !isA2 && !isA1 && !isA4) {
      const groundFloorLimit = GROUND_Y - colH;
      const isSupported = (typeof isGroundAt === 'function')
        ? (isGroundAt(player.x + 6) || isGroundAt(player.x + (player.w || 24) - 6))
        : true;

      if (isSupported && player.y >= groundFloorLimit && player.y <= groundFloorLimit + Math.max(30, player.vy + 16)) {
        const wasGrounded = !!(player.onGround && !player.isJumping);
        const impactVy = player.vy;
        player.y = groundFloorLimit;
        player.vy = 0;
        player.isJumping = false;
        player.isSprintJump = false;
        player.sprintJumpTimer = 0;
        player.coyoteTimer = 8;
        player.lastGroundVx = player.vx;
        player.onGround = true;
        player.jetpackKeyNeutralized = true;
        player.airVx = 0;
        player.currentGroundY = GROUND_Y;
        player.dropThroughTimer = 0;
        player.dropThroughPlatform = null;

        if (player.isGroundSlamming) {
          executeEnforcerGroundSlamImpact(player, GROUND_Y);
        }

        if (player.rocketBoots?.dashing && player.rocketBoots.dashType === 'AIR') {
          player.rocketBoots.dashing = false;
          player.rocketBoots.dashType = 'NONE';
          player.rocketBoots.dashTimer = 0;
        }
        if (player.raptorFlight?.jukeTimer > 0) {
          player.raptorFlight.jukeTimer = 0;
        }

        applyLandingFeedback(player, impactVy, {
          wasGrounded,
          centerX: player.x + (player.w || 24) * 0.5,
          floorY: GROUND_Y,
          spawnGroundPuffFn: spawnGroundPuff,
          allowHardLandingPuff: true
        });
      } else if (!isSupported && player.y >= groundFloorLimit - 4) {
        // Postać wpada w wyrwę w geometrii – grawitacja ściąga ją w dół przez otwór w kładce
        player.onGround = false;
        player.currentGroundY = null;
      }
    } else if (isA3) {
      // W Arenie 3 na stałym lądzie (sektory X <= 1750 oraz X >= 2650) podłoże jest litą skałą z lejami po wybuchach
      const pCenterX = player.x + (player.w || 24) * 0.5;
      if (pCenterX <= 1750 || pCenterX >= 2650) {
        const floorY = (typeof getRiverbankGroundY === 'function') ? getRiverbankGroundY(pCenterX) : 1200;
        const groundFloorLimit = floorY - colH;
        const isAscending = (player.isJumping || player._rollDiveAirborne) && (player.vy < 0);
        if (!isAscending && player.y >= groundFloorLimit && player.y <= groundFloorLimit + Math.max(30, player.vy + 16)) {
          const wasGrounded = !!(player.onGround && !player.isJumping);
          const impactVy = player.vy;
          player.y = groundFloorLimit;
          player.vy = 0;
          player.isJumping = false;
          player.isSprintJump = false;
          player.sprintJumpTimer = 0;
          player.coyoteTimer = 8;
          player.lastGroundVx = player.vx;
          player.onGround = true;
          player.jetpackKeyNeutralized = true;
          player.airVx = 0;
          player.currentGroundY = floorY;
          player.dropThroughTimer = 0;
          player.dropThroughPlatform = null;

          if (player.isGroundSlamming) {
            executeEnforcerGroundSlamImpact(player, floorY);
          }

          if (player.rocketBoots?.dashing && player.rocketBoots.dashType === 'AIR') {
            player.rocketBoots.dashing = false;
            player.rocketBoots.dashType = 'NONE';
            player.rocketBoots.dashTimer = 0;
          }
          if (player.raptorFlight?.jukeTimer > 0) {
            player.raptorFlight.jukeTimer = 0;
          }

          applyLandingFeedback(player, impactVy, {
            wasGrounded,
            centerX: pCenterX,
            floorY,
            spawnGroundPuffFn: spawnGroundPuff,
            allowHardLandingPuff: true
          });
        } else if (!isAscending && player.y > groundFloorLimit) {
          player.y = groundFloorLimit;
          player.vy = 0;
          player.isJumping = false;
          player.onGround = true;
          player.currentGroundY = floorY;
          if (player.isGroundSlamming) {
            executeEnforcerGroundSlamImpact(player, floorY);
          }
        }
      }
    }

    // Strefa toksycznego kwasu i otchłani śmierci w Sektorze X (Arena 2)
    if (isA2) {
      const curArenaObj = typeof getActiveArena === 'function' ? getActiveArena() : null;
      const hazardY = curArenaObj?.acidSurge?.currentY || (typeof window !== 'undefined' && window.ACID_SURGE_SYSTEM ? window.ACID_SURGE_SYSTEM.currentY : 1440);
      const px = player.x + (player.w || 24) * 0.5;
      const time = performance.now() * 0.001;
      const waveOffset = Math.sin(time * 3.0 + px * 0.02) * 5.0;
      const exactSurfaceY = hazardY + waveOffset;
      const playerFeetY = (player.origin === 'bottom') ? player.y : (player.y + (player.h || 70));
      const SUBMERGE_DEPTH = 15; // margines zanurzenia: 15 pikseli w głąb kwasu

      if (playerFeetY >= (exactSurfaceY + SUBMERGE_DEPTH)) {
        if (!player.isDead && !player.isAcidDying && (!player.acidDeath || !player.acidDeath.active)) {
          if (typeof window !== 'undefined' && typeof window.triggerPlayerAcidDeath === 'function') {
            window.triggerPlayerAcidDeath(player, exactSurfaceY);
          }
        }
      }
    } else {
      // Wpadnięcie do strefy śmierci w dolnym kanale technicznym (Arena 5 obsługiwana przez utylizator, Arena 4 przez próżnię)
      const isA3Death = isA3;
      const deathLimitY = isA3Death ? 1390 : (GROUND_Y + 160);
      const pCenterX = player.x + (player.w || 24) * 0.5;
      const isA3Void = isA3Death ? (pCenterX > 1750 && pCenterX < 2650) : true;
      if (!isA5 && !isA1 && !player.inMinecart && !player._inCart && player.y > deathLimitY && !player.isDead && isA3Void) {
        player.hp = 0;
        player.isDead = true;
        player.killer = { name: 'UPADEK W PRZEPAŚĆ', isSelf: true, cause: 'FALL' };
        player.respawnTimer = 75;
        if (typeof triggerScreenShake === 'function') {
          triggerScreenShake(12);
        }
      }
    }
  }

  let targetPelvisY = -11.8;

  if (player.isJumpCharging && player.onGround && !player.isJumping) {
    if (speed < 0.8) {
      targetPelvisY = -11.8 + (player.jumpChargePower * 14);
    } else {
      const basePelvis = (player.gaitMode === 'SPRINT')
        ? Math.sin(player.stridePhase * 2 - Math.PI / 2) * 5.4 - 1.5
        : (player.gaitMode === 'JOG')
          ? Math.sin(player.stridePhase * 2 - Math.PI / 2) * 4.8 - 1.2
          : Math.cos(player.stridePhase * 2) * 2.2;
      targetPelvisY = -11.8 + basePelvis + (player.jumpChargePower * 5.0);
    }
  } else if (player.isCharging && speed < 0.8) {
    const chargeDip = (player.chargePower || 0) * 4.2;
    targetPelvisY = -11.8 + chargeDip;
  } else if (player.kickMode === 'SPARTAN' && player.kickState !== 'IDLE') {
    targetPelvisY = -4.0;
  } else if (player.isRolling) {
    targetPelvisY = -11.8 + getRollPoseTransform(player).hipDropY;
  } else if (player.isProne) {
    targetPelvisY = 34;
  } else if (player.isCrouching) {
    if (player.gaitMode === 'CROUCH_WALK') {
      // Wyraźnie obniżony, taktyczny chód w przykucnięciu: miednica na wysokości ~6.8 px (obniżona o ok. 19 px ze stania),
      // co daje wyraźnie niską sylwetkę, a jednocześnie zachowuje bezpieczny prześwit kolan 12-20 px nad ziemią
      targetPelvisY = 6.8 - Math.cos(player.stridePhase * 2 - 0.2) * 1.0;
    } else {
      // W miejscu (CROUCH): głęboki, stabilny klęk/przykuc taktyczny
      targetPelvisY = 16.5;
    }
  } else if (player.gaitMode === 'IDLE') {
    const braceDip = (player.shootPoseWeight || 0) * 3.2;
    targetPelvisY = -11.8 + braceDip;
  } else if (player.gaitMode === 'WALK') {
    targetPelvisY = -10.4 - Math.cos(player.stridePhase * 2 - 0.3) * 1.8;
  } else if (player.gaitMode === 'JOG') {
    targetPelvisY = -7.5 + Math.sin(player.stridePhase * 2 - Math.PI / 2) * 4.2;
  } else if (player.gaitMode === 'SPRINT') {
    targetPelvisY = -5.5 + Math.sin(player.stridePhase * 2 - Math.PI / 2) * 5.0;
  }

  // Dynamiczne zaangażowanie środka ciężkości i ugięcie kolan w ataku toporkiem
  if (player.meleeState && player.onGround && !player.isJumping) {
    const ms = player.meleeState;
    const cfg = ms.cfg;
    if (cfg && cfg.type === 'OVERHEAD_CHOP') {
      const wFrames = cfg.windupFrames || 8;
      const aFrames = cfg.activeFrames || 6;
      if (ms.phase === 'WINDUP') {
        const u = ms.timer / Math.max(1, wFrames);
        targetPelvisY -= 1.8 * Math.sin(u * Math.PI * 0.5);
      } else if (ms.phase === 'ACTIVE') {
        const u = (ms.timer - wFrames) / Math.max(1, aFrames);
        targetPelvisY += 5.2 * Math.sin(u * Math.PI * 0.5);
      } else if (ms.phase === 'RECOVERY') {
        const u = (ms.timer - wFrames - aFrames) / Math.max(1, cfg.recoveryFrames || 12);
        targetPelvisY += 5.2 * (1.0 - Math.min(1.0, u));
      }
    }
  }

  if (player.isJumping) targetPelvisY = -4.0;

  if (player.landingSquatTimer > 0 && !player.isJumping && player.onGround) {
    const maxTimer = player.landingSquatMax || 5;
    const u = 1.0 - (player.landingSquatTimer / maxTimer);
    const dip = Math.sin(u * Math.PI) * (6.5 * (player.landingSquatIntensity || 0.7));
    targetPelvisY += dip;
  }

  const pelvisRate = (player.jumpSquatTimer > 0 || player.jumpTakeoffTimer > 0 || player.landingSquatTimer > 0) ? 0.45 : 0.18;
  player.pelvisY += (targetPelvisY - player.pelvisY) * pelvisRate;

  const targetHeadBob = player.isProne
    ? (speed > 0.08 ? Math.sin((player.crawlPhase || 0) * 2) * 1.1 : 0)
    : ((player.pelvisY * 0.35) + (Math.abs(player.vx) > 0 ? Math.sin(player.stridePhase * 2) * 1.4 : 0));
  const headForce = (targetHeadBob - player.headBob) * 0.32;
  player.headBobVel = (player.headBobVel + headForce) * 0.65;
  player.headBob += player.headBobVel;

  const headX = hipX + (28 * Math.sin(player.torsoTilt));
  const headY = hipY - (28 * Math.cos(player.torsoTilt)) - 10 + player.headBob;
  player.head = { x: headX, y: headY };
  player.height = player.h || 70;
  if (!player.width) player.width = player.w || 24;

  let desiredPitch = 0;
  if (player.isRolling) {
    desiredPitch = getRollPoseTransform(player).headTuckPitch;
  } else if (player.isProne) {
    const pronePitch = Math.max(HEAD_AIM_CONFIG.PRONE_AIM_UP_MIN, Math.min(HEAD_AIM_CONFIG.PRONE_AIM_DOWN_MAX, localAimPitch));
    const absTorso = Math.abs(player.torsoTilt) || 1.25;
    desiredPitch = Math.max(HEAD_AIM_CONFIG.PRONE_HEAD_MIN, Math.min(HEAD_AIM_CONFIG.PRONE_HEAD_MAX, -absTorso + pronePitch));
  } else {
    const baseLocalTorso = (player.torsoTilt - (player._aimTorsoAssistApplied || 0)) * (player.facing || 1);
    desiredPitch = computeHeadAimTargets(localAimPitch, baseLocalTorso, canAimTorsoAssist).headPitch;
  }

  player.headPitch += (desiredPitch - player.headPitch) * HEAD_AIM_CONFIG.HEAD_SMOOTH_RATE;

  const curArenaWall = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const isArena5 = (curArenaWall?.id === 'arena-5' || activeArenaId === 'ARENA_5' || activeArenaId === 'arena-5' || activeArenaId === 'PREFAB_TOWER');
  const isArena4 = (curArenaWall?.id === 'arena-4' || activeArenaId === 'ARENA_4' || activeArenaId === 'arena-4' || activeArenaId === 'ARENA_4_ORBITAL_BELT' || activeArenaId === 'ARENA_4_CANYON_DAM');
  const isArena3 = (curArenaWall?.id === 'arena-3' || activeArenaId === 'ARENA_3' || activeArenaId === 'ARENA_FOUNDRY' || activeArenaId === 'arena-3');
  const isArena2 = (curArenaWall?.id === 'arena-2' || activeArenaId === 'ARENA_2' || activeArenaId === 'ARENA_2_PANDORA' || activeArenaId === 'arena-2' || activeArenaId === 'ARENA_2_SECTOR_X');
  const isArena1 = (curArenaWall?.id === 'arena-1' || activeArenaId === 'ARENA_1' || activeArenaId === 'arena-1' || activeArenaId === 'HALLELUJAH_MOUNTAINS');
  const dynamicMinX = (typeof curArenaWall?.bounds?.minX === 'number') ? curArenaWall.bounds.minX : null;
  const dynamicMaxX = (typeof curArenaWall?.bounds?.maxX === 'number')
    ? curArenaWall.bounds.maxX
    : ((typeof curArenaWall?.width === 'number') ? curArenaWall.width : null);
  const wallLeft = dynamicMinX !== null ? dynamicMinX : ((isArena5 || isArena4 || isArena3 || isArena2 || isArena1) ? 0 : ARENA_LEFT);
  const wallRight = isArena5
    ? 1600
    : (isArena4
      ? (dynamicMaxX ?? 7600)
      : (isArena3 ? 4400 : ((isArena2 || isArena1) ? 4000 : (dynamicMaxX ?? ARENA_RIGHT))));

  // Pułap / sufit areny:
  // W Arenie 5 gracz nie może wylecieć wyżej niż aktualny widok areny (górna krawędź kamery).
  const camTopY = (camera && typeof camera.y === 'number')
    ? camera.y
    : ((typeof window !== 'undefined' && window.camera && typeof window.camera.y === 'number') ? window.camera.y : (1200 - 900));
  const ceilingY = isArena5 ? (camTopY + 12) : (isArena4 ? ARENA_4_TOP_SAFETY_Y : 30);

  // Na Arenie 4 postac moze fizycznie wyleciec ponad gorna krawedz (y < 0);
  // powyzej ARENA_4_TOP_SOFT_BAND_Y dziala miekkie tlumienie predkosci pionowej przed bezpiecznym limitem.
  if (isArena4) {
    if (!Number.isFinite(player.y)) player.y = 0;
    if (!Number.isFinite(player.vy)) player.vy = 0;
    if (player.y < ARENA_4_TOP_SOFT_BAND_Y && player.vy < 0) {
      const span = Math.max(1, ARENA_4_TOP_SOFT_BAND_Y - ARENA_4_TOP_SAFETY_Y);
      const t = Math.max(0, Math.min(1, (ARENA_4_TOP_SOFT_BAND_Y - player.y) / span));
      const maxUpVy = -Math.max(0.35, (1 - t) * 7.0);
      if (player.vy < maxUpVy) player.vy = maxUpVy;
      if (typeof player.airVy === 'number' && player.airVy < maxUpVy) player.airVy = maxUpVy;
    }
  }

  // 1. Twarda blokada gornej krawedzi mapy (Ceiling Clamping - na Arenie 4 dopiero na wysokim limicie bezpieczenstwa)
  if (player.y < ceilingY) {
    player.y = ceilingY;
    if (player.vy < 0) player.vy = 0;
    if (player.airVy < 0) player.airVy = 0;
    if (player.rocketBoots && player.rocketBoots.dashing && player.rocketBoots.dashDirY < 0) {
      player.rocketBoots.dashDirY = 0;
    }
    if (player.raptorFlight && player.raptorFlight.jukeTimer > 0 && player.raptorFlight.jukeDirY < 0) {
      player.raptorFlight.jukeDirY = 0;
    }
  }

  // 2. Twarda blokada bocznych scian areny (Left & Right Wall Clamping)
  if (player.x < wallLeft) {
    player.x = wallLeft;
    if (player.vx < 0) player.vx = 0;
    if (player.airVx < 0) player.airVx = 0;
    if (player.raptorFlight && player.raptorFlight.jukeTimer > 0 && player.raptorFlight.jukeDirX < 0) {
      player.raptorFlight.jukeTimer = 0;
    }
  } else if (player.x + player.w > wallRight) {
    player.x = wallRight - player.w;
    if (player.vx > 0) player.vx = 0;
    if (player.airVx > 0) player.airVx = 0;
    if (player.raptorFlight && player.raptorFlight.jukeTimer > 0 && player.raptorFlight.jukeDirX > 0) {
      player.raptorFlight.jukeTimer = 0;
    }
  }
}

export { throwTacticalGrenade, prepareGrenadeThrow, releaseGrenadeThrow, prepareTomahawkThrow, releaseTomahawkThrow } from './actions.js';
