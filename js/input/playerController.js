// =========================================================================
// INPUT/PLAYERCONTROLLER.JS - PRZETWARZANIE WEJŚCIA GRACZA W PĘTLI GRY
// Łączy celowanie, strzelanie, jetpack oraz timery drążków (PC / Mobile / Gamepad)
// =========================================================================

import { CONFIG, FRAME_DURATION } from '../config.js';
import { camera, isTouchDevice, spawnGrass } from '../world.js';
import { player, initiatePlayerJump } from '../player.js';
import { WEAPONS, shootWeapon, getMuzzlePosition, reloadWeapon } from '../weapons.js';
import { ARENA_PLATFORMS, getPlatformSurfaceY } from '../obstacles.js';
import { hasJetpackEquipped, updateRaptorAirJukeInput, applyRaptorJetpackThrust } from '../classes/aero.js';
import { hasRocketBootsEquipped, updateStrikerBootsInput } from '../classes/striker.js';
import { networkState, sendShootEvent } from '../network.js';
import { leftStick, rightStick, pockets, btnCluster, mobileInput, tickActionButtonHold, updateMobileControlStates, restorePreviousFirearm } from '../mobileControls.js';
import { keys, mouseState, inputSession } from './keyboardMouse.js';
import { updateDoubleFlickDetection } from './touchHandlers.js';
import { pollGamepadInput, gamepadState } from './gamepad.js';
import { activateNextAvailableStreak, isPlayerHoldingFlare, isFlareThrowType } from '../killstreaks/index.js';
import { isDeathmatchCountdown } from '../deathmatch/index.js';
import { MOVEMENT_FEEL_CONFIG, applyVariableJumpCut, updateTouchJumpBuffer } from '../player/movementFeel.js';
import { updatePlayerTurboFlight, updatePcShiftTurboHold, resetTurboFlightState } from '../player/turboFlight.js';
import {
  processOrbitalControlFrame,
  updateTurretExitInputLatch,
  isTurretExitLatchBlockingInput,
  resetTurretExitInputLatch
} from './orbitalControlAdapter.js';

export function triggerPlayerShoot(p, wep) {
  if (!p || p.isRolling || p.isTurboFlying || p.orbitalControlActive || isTurretExitLatchBlockingInput()) {
    return;
  }
  if (typeof isDeathmatchCountdown === 'function' && isDeathmatchCountdown()) {
    return;
  }
  if (wep && wep.isMelee && !p.isRemote) {
    if (p.meleeNeedRelease) return;
    if (p.shootCooldown > 0) return;
    if (p.meleeState && p.meleeState.phase !== 'RECOVERY') return;
  }
  if (wep && wep.id === 'AXE' && p.axeThrown && !p.isRemote) {
    return;
  }
  if (wep && wep.id === 'MINIGUN' && !p.isBot && !p.isRemote && !p.kickMode && typeof p.aimX === 'number' && !isNaN(p.aimX)) {
    const centerX = p.x + (p.w || 24) * 0.5;
    p.facing = (p.aimX < centerX) ? -1 : 1;
  }
  const muzzle = getMuzzlePosition(p, wep);
  const targetAimX = (typeof p.aimX === 'number' && !isNaN(p.aimX)) ? p.aimX : muzzle.aimX;
  const targetAimY = (typeof p.aimY === 'number' && !isNaN(p.aimY)) ? p.aimY : muzzle.aimY;
  let shootAngle = Math.atan2(targetAimY - muzzle.muzzleY, targetAimX - muzzle.muzzleX);
  if ((p.isProne || (wep && wep.id === 'MINIGUN')) && typeof muzzle.barrelAngle === 'number') {
    shootAngle = muzzle.barrelAngle;
  }
  p.aimAngle = shootAngle;
  const fired = shootWeapon(p, wep, muzzle.muzzleX, muzzle.muzzleY, shootAngle);
  if (fired) {
    sendShootEvent(wep.id, muzzle.muzzleX, muzzle.muzzleY, shootAngle);
  }
}

export function updatePlayerInputAndCombat(activeArenaId) {
  // W menu taktycznym (PAUSED), ustawieniach oraz w trybie edytora rur gracz nie strzela ani nie steruje jetpackiem
  const isPropEditorOverlay = (typeof window !== 'undefined' && !!window._propEditorActive);
  const isMenuOverlayActive = isPropEditorOverlay || (typeof window !== 'undefined' && window.GAME_STATE && (window.GAME_STATE.current === 'PAUSED' || (window.GAME_STATE.current === 'SETTINGS' && window.GAME_STATE.previous !== 'MENU')));
  if (isMenuOverlayActive) {
    player.isShooting = false;
    player.isAiming = false;
    player.isJetpacking = false;
    resetTurboFlightState(player);
    mouseState.lmbDown = false;
    mouseState.rmbDown = false;
    keys.left = false;
    keys.right = false;
    keys.up = false;
    keys.down = false;
    keys.shift = false;
    inputSession.shiftAirHoldStart = -1;
    inputSession.shiftTurboHold = false;
    if (leftStick) {
      leftStick.active = false;
      leftStick.isJetpacking = false;
    }
    return;
  }

  // Odczyt stanu kontrolera (Gamepad API), jeśli podłączony
  pollGamepadInput();

  if (player.isDead) {
    resetTurretExitInputLatch();
  }

  if (processOrbitalControlFrame({ player, keys, mouseState, leftStick, rightStick, pockets, gamepadState, camera, isTouchDevice })) {
    return;
  }

  const isExitLatched = updateTurretExitInputLatch({ player, keys, mouseState, rightStick, pockets, gamepadState });

  if (gamepadState && gamepadState.buttons) {
    if (gamepadState.buttons.dpadUp && !gamepadState._lastDpadUp) {
      activateNextAvailableStreak();
    }
    gamepadState._lastDpadUp = !!gamepadState.buttons.dpadUp;
  }

  if (!isTouchDevice) {
    const worldMouseX = camera.x + mouseState.screenX / camera.zoom;
    const worldMouseY = camera.y + mouseState.screenY / camera.zoom;
    player.aimX = worldMouseX;
    player.aimY = worldMouseY;
    if (!player.isDead && !player.isHolstered) {
      const aimOriginX = player.x + (player.w || 24) * 0.5;
      const aimOriginY = player.y + (player.h || 70) * 0.35;
      const dxM = worldMouseX - aimOriginX;
      const dyM = worldMouseY - aimOriginY;
      if (dxM * dxM + dyM * dyM > 16) {
        player.aimAngle = Math.atan2(dyM, dxM);
      }
    }
    const isGamepadAim = !isExitLatched && !!(gamepadState && gamepadState.connected && (gamepadState.buttons?.l2 || gamepadState.buttons?.r2 || (gamepadState.rightStick?.magnitude || 0) > 0.25));
    const isMouseAim = !isExitLatched && (mouseState.rmbDown || mouseState.lmbDown || (player.shootPoseTimer > 0) || player.isShooting);
    player.isAiming = !isExitLatched && !player.isHolstered && (isMouseAim || isGamepadAim);
  }

  // CELOWNIK ZAWSZE PODĄŻAJĄCY ZA POSTACIĄ NA EKRANIE DOTYKOWYM
  if (isTouchDevice && !player.isDead) {
    tickActionButtonHold(player);
    updateMobileControlStates(player, leftStick, btnCluster);
    const hipX = player.x + player.w / 2;
    const hipY = player.y + player.h / 2;
    const isMeleeActiveOrEquipped = Boolean(player.meleeState || player.currentWeapon?.isMelee);

    if (typeof player.aimOffsetX !== 'number' || isNaN(player.aimOffsetX)) {
      player.aimOffsetX = (player.facing || 1) * 180;
      player.aimOffsetY = 0;
    }

    if (!isExitLatched && rightStick.active && ((rightStick.axisX * rightStick.axisX + rightStick.axisY * rightStick.axisY) > 0.0004)) {
      const mag = Math.hypot(rightStick.axisX, rightStick.axisY) || 1;
      const nx = rightStick.axisX / mag;
      const ny = rightStick.axisY / mag;
      const aimDist = Math.max(160, Math.hypot(player.aimOffsetX || 0, player.aimOffsetY || 0));
      player.aimOffsetX = nx * aimDist;
      player.aimOffsetY = ny * aimDist;
      player.aimAngle = Math.atan2(ny, nx);
      player.isAiming = true;
    } else if (!rightStick.active && isMeleeActiveOrEquipped) {
      if (leftStick.active && Math.abs(leftStick.axisX) > 0.1) {
        player.facing = leftStick.axisX > 0 ? 1 : -1;
      }
      const aimDist = Math.max(120, Math.abs(player.aimOffsetX || 160));
      player.aimOffsetX = (player.facing || 1) * aimDist;
      player.aimOffsetY = 0;
      player.aimAngle = (player.facing < 0) ? Math.PI : 0;
    } else if (!rightStick.active && (!player.isShooting && !player.isAiming && !(player.shootPoseTimer > 0))) {
      const aimDist = Math.max(160, Math.hypot(player.aimOffsetX || 0, player.aimOffsetY || 0));
      player.aimOffsetY = (Math.abs(player.aimOffsetY || 0) < 0.5) ? 0 : (player.aimOffsetY * 0.80);
      player.aimOffsetX = (player.facing < 0 ? -1 : 1) * Math.sqrt(Math.max(100, aimDist * aimDist - player.aimOffsetY * player.aimOffsetY));
      player.aimAngle = Math.atan2(player.aimOffsetY, player.aimOffsetX);
    }

    player.aimX = hipX + player.aimOffsetX;
    player.aimY = hipY + player.aimOffsetY;
  }

  if (player._flareThrowBlockFrames > 0) {
    player._flareThrowBlockFrames--;
  }
  const isFlareBlockingFire = isPlayerHoldingFlare(player) ||
    (player._flareThrowBlockFrames > 0) ||
    Boolean(player.throwAnim && player.throwAnim.active && isFlareThrowType(player.throwAnim.throwType));

  // Podczas odliczania przedmeczowego (Lockdown 3s) gracz może swobodnie celować celownikiem / bronią,
  // lecz nie może oddawać strzałów, rzucać granatów ani uruchamiać dopalaczy
  if (typeof isDeathmatchCountdown === 'function' && isDeathmatchCountdown()) {
    player.isShooting = false;
    mouseState.lmbDown = false;
    return;
  }

  // OBSŁUGA OKIEN CZASOWYCH DRĄŻKÓW (300 MS)
  if (leftStick.jetpackWindowTimer > 0) {
    leftStick.jetpackWindowTimer -= FRAME_DURATION;
    if (leftStick.jetpackWindowTimer <= 0) {
      leftStick.jetpackWindowTimer = 0;
      leftStick.waitingForJetpackTap = false;
    }
  }

  if (rightStick.windowTimer > 0) {
    rightStick.windowTimer -= FRAME_DURATION;
    rightStick.lingerAlpha = 1.0;
    if (rightStick.windowTimer <= 0) {
      rightStick.windowTimer = 0;
      rightStick.waitingForSecondTap = false;
      rightStick.lingerAlpha = 0;
    }
  }

  // 500-MS PRZYTRZYMANIE KIESZENI BRONI PALNEJ NA EKRANIE DOTYKOWYM -> PRZEŁADOWANIE
  if (!player.isRolling && pockets.firearm && pockets.firearm.active && !pockets.firearm.reloadTriggered && !pockets.firearm.swapIntent) {
    const holdElapsed = performance.now() - (pockets.firearm.touchStartTime || 0);
    if (holdElapsed >= 500) {
      if (pockets.firearm.holdTimerId) {
        clearTimeout(pockets.firearm.holdTimerId);
        pockets.firearm.holdTimerId = null;
      }
      pockets.firearm.reloadTriggered = true;
      player.isHolstered = false;
      rightStick.armedMode = 'FIREARM';
      reloadWeapon(player, player.currentWeapon);
    }
  }

  // OBSŁUGA STRZELANIA GRACZA I AUTOMATYCZNEGO PRZEŁADOWANIA W BOJU
  window.activeArenaId = activeArenaId;

  // Jeśli gracz próbuje strzelać (drążkiem dotykowym, myszką na PC lub padem), a w dłoniach ma niemiotaną broń białą
  // lub rzucił już tomahawk: natychmiast przywróć poprzednią broń palną i nią strzelaj
  let activeWep = player.currentWeapon || WEAPONS.AK47;
  const isMidMeleeSwing = Boolean(player.meleeState && player.meleeState.phase !== 'RECOVERY');
  const isTriggeringShootIntent = !isExitLatched && !isFlareBlockingFire && (mouseState.lmbDown || (rightStick.active && rightStick.power >= 0.85) || (gamepadState && gamepadState.connected && gamepadState.r2));
  if (isTriggeringShootIntent && !isMidMeleeSwing && activeWep?.isMelee && (activeWep.id !== 'AXE' || player.axeThrown) && !(pockets.melee && pockets.melee.active)) {
    activeWep = restorePreviousFirearm(player) || activeWep;
    if (rightStick.active && rightStick.armedMode === 'FIREARM' && rightStick.power >= 0.90 && activeWep && !activeWep.isMelee) {
      rightStick.isShooting = true;
    }
  }
  const curWep = activeWep;

  // Broń biała niemiotana (nóż, maczeta): pozwól obracać się w dowolnym kierunku myszą (PC) lub drążkiem (Touch)
  if (curWep?.isMelee && curWep.id !== 'AXE') {
    if (!isTouchDevice && typeof player.aimX === 'number' && !isNaN(player.aimX) && typeof player.aimY === 'number' && !isNaN(player.aimY)) {
      const cx = player.x + (player.w || 24) * 0.5;
      const cy = player.y + (player.h || 70) * 0.45;
      player.aimAngle = Math.atan2(player.aimY - cy, player.aimX - cx);
    } else if (isTouchDevice && rightStick.active) {
      player.aimAngle = Math.atan2(player.aimOffsetY || 0, player.aimOffsetX || ((player.facing || 1) * 160));
    } else {
      player.aimAngle = (player.facing === 1 ? 0 : Math.PI);
    }
    player.isAiming = false;
  }

  const isRollBlocking = Boolean(player.isRolling);
  const isTurboBlocking = Boolean(player.isTurboFlying || player.turboFlightHold);
  const isActionBlocking = isRollBlocking || isTurboBlocking || isExitLatched;
  if (isExitLatched) {
    rightStick.isShooting = false;
    player.isAiming = false;
  }
  const isTouchFiring = !isActionBlocking && !isFlareBlockingFire && rightStick.active && rightStick.isShooting && (rightStick.power >= 0.90) && (rightStick.armedMode === 'FIREARM') && !player.isDead && !player.isHolstered && (player.staggerTimer <= 0) && !(player.staggerRecoveryTimer > 0);
  const isGamepadFiring = !isActionBlocking && !isFlareBlockingFire && !!(gamepadState && gamepadState.connected && gamepadState.r2);
  const isHoldingMeleeBtn = !isActionBlocking && !isFlareBlockingFire && !!(pockets.melee && pockets.melee.active && !player.isDead && !player.isHolstered && curWep?.isMelee);
  const isHoldingFire = !isActionBlocking && !isFlareBlockingFire && (mouseState.lmbDown || isTouchFiring || isGamepadFiring || isHoldingMeleeBtn) && !player.isDead && !player.isHolstered && (player.staggerTimer <= 0) && !(player.staggerRecoveryTimer > 0);

  if (!isExitLatched && !mouseState.lmbDown && !isTouchFiring && !isGamepadFiring && !(pockets.action && pockets.action.active) && !(pockets.melee && pockets.melee.active)) {
    player.meleeNeedRelease = false;
  }

  player.isShooting = isHoldingFire;
  if (isTurboBlocking) {
    player.isAiming = false;
  }

  const curAmmoObj = player.ammo?.[curWep.id];
  const isOutOfAmmo = curAmmoObj && curAmmoObj.currentAmmo <= 0;
  const isReloading = curAmmoObj ? curAmmoObj.isReloading : !!player.isReloading;

  if (!isActionBlocking && isTouchFiring && (player.staggerTimer <= 0) && !(player.staggerRecoveryTimer > 0)) {
    // Automatyczne przeładowanie w boju, gdy amunicja spadnie do 0
    if (isOutOfAmmo && !isReloading && curAmmoObj.reserveAmmo > 0) {
      reloadWeapon(player, curWep);
    } else if (!isReloading && player.shootCooldown <= 0 && (!curAmmoObj || curAmmoObj.currentAmmo > 0)) {
      triggerPlayerShoot(player, curWep);
    }
  } else if (!isActionBlocking && isHoldingMeleeBtn && (player.staggerTimer <= 0) && !(player.staggerRecoveryTimer > 0)) {
    if (player.shootCooldown <= 0 && !player.meleeNeedRelease && !(player.meleeState && player.meleeState.phase !== 'RECOVERY')) {
      triggerPlayerShoot(player, curWep);
    }
  } else if (!isActionBlocking && mouseState.lmbDown && !player.isDead && (player.staggerTimer <= 0) && !(player.staggerRecoveryTimer > 0)) {
    if (isOutOfAmmo && !isReloading && curAmmoObj.reserveAmmo > 0) {
      reloadWeapon(player, curWep);
    } else if (!isReloading && player.shootCooldown <= 0 && (!curAmmoObj || curAmmoObj.currentAmmo > 0)) {
      triggerPlayerShoot(player, curWep);
    }
  }

  // SILNIK JETPACKA (Działa w powietrzu po uprzednim puszczeniu / odchyleniu drążka po skoku z ziemi)
  const nowMs = (typeof performance !== 'undefined' && typeof performance.now === 'function') ? performance.now() : Date.now();
  const isAirborne = (!player.onGround || player.isJumping || Math.abs(player.vy) > 0.5);
  const pcShiftTurbo = updatePcShiftTurboHold(inputSession, keys, isAirborne, player.isDead || isRollBlocking, nowMs);
  player.turboFlightHold = Boolean(
    !player.isDead &&
    !isRollBlocking &&
    isAirborne &&
    (mobileInput.turboFlightHold || pcShiftTurbo)
  );

  if (player.onGround && !player.isJumping) {
    leftStick.jumpTriggered = false;
    leftStick.jetpackNeutralized = true;
    player.jetpackKeyNeutralized = true;
    player.jetpackUsedInAir = false;
    player.jumpAgeFrames = 0;
  } else if (isAirborne) {
    if (!leftStick.active || leftStick.axisY > -0.12) {
      leftStick.jetpackNeutralized = true;
    }
  }

  // GADZET MOBILNOSCI (ODPIETY DOMYSLNIE): Buty odrzutowe (Rocket Boots) za flaga ekwipunku
  if (!isRollBlocking && hasRocketBootsEquipped(player)) {
    updateStrikerBootsInput(player, keys, leftStick, gamepadState);
  }

  const isStickRaised = !!(leftStick && leftStick.active && leftStick.axisY < -0.16 && leftStick.jetpackNeutralized);
  const isTouchFlight = !!(isStickRaised && isAirborne);
  const isKeyFlight = !!(keys && (keys.up || keys.KeyW) && isAirborne && player.jetpackKeyNeutralized);
  const hasJetpack = hasJetpackEquipped(player);
  if (hasJetpack) {
    updateRaptorAirJukeInput(player, keys, leftStick, isAirborne, nowMs, networkState.isHost);
  }
  const isTurboActive = hasJetpack
    ? updatePlayerTurboFlight(player, {
        turboHoldActive: player.turboFlightHold,
        keys,
        leftStick,
        activeArenaId,
        camera,
        isTouchDevice,
        rightStick
      })
    : false;
  const isFlightActive = !isTurboActive && !isRollBlocking && hasJetpack && (isKeyFlight || isTouchFlight) && !player.isDead && (player.jetFuel > 0) && (player.staggerTimer <= 0) && !(player.staggerRecoveryTimer > 0);
  if (hasJetpack && !isTurboActive) {
    applyRaptorJetpackThrust(player, {
      isFlightActive,
      isTouchFlight,
      isKeyFlight,
      isStickRaised,
      keys,
      leftStick,
      activeArenaId,
      camera,
      isTouchDevice,
      rightStick,
      isHost: networkState.isHost,
      platforms: ARENA_PLATFORMS,
      getPlatformSurfaceY
    });
  }
  if (isFlightActive || isTurboActive) {
    player.jetpackUsedInAir = true;
  } else {
    inputSession.isJetpackActive = false;
    if (leftStick) leftStick.isJetpacking = false;
    player.isJetpacking = false;
    player.jetpackPower = 0;
  }

  if (isTouchDevice) {
    updateTouchJumpBuffer(player, leftStick);
  }

  const isPcJumpHeld = !!(keys && (keys.up || keys.KeyW)) || !!(inputSession && inputSession.jumpKeyPressed);
  const isGpJumpHeld = !!(gamepadState && gamepadState.connected && gamepadState.buttons?.south);
  const isTouchJumpHeld = !!(isTouchDevice && leftStick && leftStick.active && leftStick.axisY < MOVEMENT_FEEL_CONFIG.TOUCH_JUMP_HOLD_AXIS_Y);
  const isJumpHeld = isPcJumpHeld || isGpJumpHeld || isTouchJumpHeld;
  const canCutJump = !player.isDead &&
    !isRollBlocking &&
    !isTurboActive &&
    !player.isTurboFlying &&
    !player.isJetpacking &&
    !isFlightActive &&
    !player.jetpackUsedInAir &&
    !((player.knockbackTimer || 0) > 0) &&
    !((player._craneBounceCooldown || 0) > 0) &&
    !(player.rocketBoots && player.rocketBoots.dashing) &&
    !(player.raptorFlight && player.raptorFlight.jukeTimer > 0);
  applyVariableJumpCut(player, isJumpHeld, canCutJump);

  if (leftStick && leftStick.active) {
    updateDoubleFlickDetection(leftStick.axisY);
  }
}
