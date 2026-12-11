// =========================================================================
// INPUT/PLAYERCONTROLLER.JS - PRZETWARZANIE WEJŚCIA GRACZA W PĘTLI GRY
// Łączy celowanie, strzelanie, jetpack oraz timery drążków (PC / Mobile / Gamepad)
// =========================================================================

import { CONFIG, FRAME_DURATION } from '../config.js';
import { camera, isTouchDevice, spawnJetpackSparks, spawnGrass } from '../world.js';
import { player, getJetpackNozzlePos, initiatePlayerJump } from '../player.js';
import { getJetpackFlamePalette } from '../player/jetpack.js';
import { WEAPONS, shootWeapon, getMuzzlePosition, reloadWeapon } from '../weapons.js';
import { updateStrikerBootsInput } from '../classes/striker.js';
import { updateEnforcerBeltInput } from '../classes/enforcer.js';
import { networkState, sendShootEvent } from '../network.js';
import { leftStick, rightStick, pockets, btnCluster, updateMobileControlStates, restorePreviousFirearm } from '../mobileControls.js';
import { keys, mouseState, inputSession } from './keyboardMouse.js';
import { updateDoubleFlickDetection } from './touchHandlers.js';
import { pollGamepadInput, gamepadState } from './gamepad.js';
import { activateNextAvailableStreak, isPlayerHoldingFlare, isFlareThrowType } from '../killstreaks/index.js';
import { isDeathmatchCountdown } from '../deathmatch/index.js';

export function triggerPlayerShoot(p, wep) {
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
    mouseState.lmbDown = false;
    mouseState.rmbDown = false;
    keys.left = false;
    keys.right = false;
    keys.up = false;
    keys.down = false;
    if (leftStick) {
      leftStick.active = false;
      leftStick.isJetpacking = false;
    }
    return;
  }

  // Odczyt stanu kontrolera (Gamepad API), jeśli podłączony
  pollGamepadInput();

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
    const isGamepadAim = !!(gamepadState && gamepadState.connected && (gamepadState.buttons?.l2 || gamepadState.buttons?.r2 || (gamepadState.rightStick?.magnitude || 0) > 0.25));
    const isMouseAim = mouseState.rmbDown || mouseState.lmbDown || (player.shootPoseTimer > 0) || player.isShooting;
    player.isAiming = !player.isHolstered && (isMouseAim || isGamepadAim);
  }

  // CELOWNIK ZAWSZE PODĄŻAJĄCY ZA POSTACIĄ NA EKRANIE DOTYKOWYM
  if (isTouchDevice && !player.isDead) {
    updateMobileControlStates(player, leftStick, btnCluster);
    const hipX = player.x + player.w / 2;
    const hipY = player.y + player.h / 2;
    const isMeleeActiveOrEquipped = Boolean(player.meleeState || player.currentWeapon?.isMelee);

    if (typeof player.aimOffsetX !== 'number' || isNaN(player.aimOffsetX)) {
      player.aimOffsetX = (player.facing || 1) * 180;
      player.aimOffsetY = -20;
    }

    if (!rightStick.active && isMeleeActiveOrEquipped) {
      if (leftStick.active && Math.abs(leftStick.axisX) > 0.1) {
        player.facing = leftStick.axisX > 0 ? 1 : -1;
      }
      const aimDist = Math.max(120, Math.abs(player.aimOffsetX || 160));
      player.aimOffsetX = (player.facing || 1) * aimDist;
      player.aimOffsetY = 0;
    } else if (!rightStick.active && (!player.isShooting && !player.isAiming)) {
      if (player.facing === 1 && player.aimOffsetX < 0) {
        player.aimOffsetX = Math.abs(player.aimOffsetX);
      } else if (player.facing === -1 && player.aimOffsetX > 0) {
        player.aimOffsetX = -Math.abs(player.aimOffsetX);
      }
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
  if (pockets.firearm && pockets.firearm.active && !pockets.firearm.reloadTriggered && !pockets.firearm.swapIntent) {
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
  const isTriggeringShootIntent = !isFlareBlockingFire && (mouseState.lmbDown || (rightStick.active && rightStick.power >= 0.85) || (gamepadState && gamepadState.connected && gamepadState.r2));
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

  const isTouchFiring = !isFlareBlockingFire && rightStick.active && rightStick.isShooting && (rightStick.power >= 0.90) && (rightStick.armedMode === 'FIREARM') && !player.isDead && !player.isHolstered && (player.staggerTimer <= 0) && !(player.staggerRecoveryTimer > 0);
  const isGamepadFiring = !isFlareBlockingFire && !!(gamepadState && gamepadState.connected && gamepadState.r2);
  const isHoldingMeleeBtn = !isFlareBlockingFire && !!(pockets.melee && pockets.melee.active && !player.isDead && !player.isHolstered && curWep?.isMelee);
  const isHoldingFire = !isFlareBlockingFire && (mouseState.lmbDown || isTouchFiring || isGamepadFiring || isHoldingMeleeBtn) && !player.isDead && !player.isHolstered && (player.staggerTimer <= 0) && !(player.staggerRecoveryTimer > 0);

  if (!mouseState.lmbDown && !isTouchFiring && !isGamepadFiring && !(pockets.action && pockets.action.active) && !(pockets.melee && pockets.melee.active)) {
    player.meleeNeedRelease = false;
  }

  player.isShooting = isHoldingFire;

  const curAmmoObj = player.ammo?.[curWep.id];
  const isOutOfAmmo = curAmmoObj && curAmmoObj.currentAmmo <= 0;
  const isReloading = curAmmoObj ? curAmmoObj.isReloading : !!player.isReloading;

  if (isTouchFiring && (player.staggerTimer <= 0) && !(player.staggerRecoveryTimer > 0)) {
    // Automatyczne przeładowanie w boju, gdy amunicja spadnie do 0
    if (isOutOfAmmo && !isReloading && curAmmoObj.reserveAmmo > 0) {
      reloadWeapon(player, curWep);
    } else if (!isReloading && player.shootCooldown <= 0 && (!curAmmoObj || curAmmoObj.currentAmmo > 0)) {
      triggerPlayerShoot(player, curWep);
    }
  } else if (isHoldingMeleeBtn && (player.staggerTimer <= 0) && !(player.staggerRecoveryTimer > 0)) {
    if (player.shootCooldown <= 0 && !player.meleeNeedRelease && !(player.meleeState && player.meleeState.phase !== 'RECOVERY')) {
      triggerPlayerShoot(player, curWep);
    }
  } else if (mouseState.lmbDown && !player.isDead && (player.staggerTimer <= 0) && !(player.staggerRecoveryTimer > 0)) {
    if (isOutOfAmmo && !isReloading && curAmmoObj.reserveAmmo > 0) {
      reloadWeapon(player, curWep);
    } else if (!isReloading && player.shootCooldown <= 0 && (!curAmmoObj || curAmmoObj.currentAmmo > 0)) {
      triggerPlayerShoot(player, curWep);
    }
  }

  // SILNIK JETPACKA (Działa w powietrzu po uprzednim puszczeniu / odchyleniu drążka po skoku z ziemi)
  const isAirborne = (!player.onGround || player.isJumping || Math.abs(player.vy) > 0.5);

  if (player.onGround && !player.isJumping) {
    leftStick.jumpTriggered = false;
    leftStick.jetpackNeutralized = true;
    player.jetpackKeyNeutralized = true;
  } else if (isAirborne) {
    if (!leftStick.active || leftStick.axisY > -0.12) {
      leftStick.jetpackNeutralized = true;
    }
  }

  // OBSŁUGA KLASY STRIKER: Buty odrzutowe (Rocket Boots) zamiast ciągłego lotu
  const isStriker = (player.currentClass?.id === 'STRIKER');
  if (isStriker) {
    updateStrikerBootsInput(player, keys, leftStick, gamepadState);
  }

  // OBSŁUGA KLASY ENFORCER: Pas Ładunków Wybuchowych (Blast Belt) – skok po puszczeniu i bomby >= 1000ms
  const isEnforcer = (player.currentClass?.id === 'ENFORCER');
  if (isEnforcer) {
    updateEnforcerBeltInput(player, keys, leftStick, gamepadState, spawnGrass, initiatePlayerJump);
  }

  const isStickRaised = !!(leftStick && leftStick.active && leftStick.axisY < -0.16 && leftStick.jetpackNeutralized);
  const isTouchFlight = !!(isStickRaised && isAirborne);
  const isKeyFlight = !!(keys && (keys.up || keys.KeyW) && isAirborne && player.jetpackKeyNeutralized);
  const isRaptor = (!player.currentClass || player.currentClass.id === 'RAPTOR');
  const isFlightActive = isRaptor && (isKeyFlight || isTouchFlight) && !player.isDead && (player.jetFuel > 0) && (player.staggerTimer <= 0) && !(player.staggerRecoveryTimer > 0);
  if (isFlightActive) {
    player.isJetpacking = true;

    const curArenaId = activeArenaId || (typeof window !== 'undefined' ? window.activeArenaId : 'ARENA_2');
    const isA5Flight = (curArenaId === 'ARENA_5' || curArenaId === 'arena-5' || curArenaId === 'PREFAB_TOWER');
    const isA4Flight = (curArenaId === 'ARENA_4' || curArenaId === 'arena-4' || curArenaId === 'ARMORED_TRAIN' || curArenaId === 'SPACE_STATION' || curArenaId === 'ARES');
    const camTopY = (camera && typeof camera.y === 'number') ? camera.y : 0;
    const dynamicCeilingY = (isA5Flight || isA4Flight) ? (camTopY + 12) : 30;
    const minClampedY = (isA5Flight || isA4Flight) ? (camTopY + 12) : 20;

    let sparkCount = 3;
    if (isTouchFlight && !isKeyFlight) {
      // Wersja mobilna: siła ciągu płynnie dostosowana do wychylenia drążka (umożliwia zawis w powietrzu)
      const stickUp = Math.min(1.0, Math.max(0.0, (-leftStick.axisY - 0.15) / (0.90 - 0.15)));
      player.jetpackPower = stickUp;

      const grav = CONFIG.GRAVITY || 0.38;
      if (stickUp < 0.28) {
        // Lekkie wychylenie: wyhamowywanie opadania (miękkie szybowanie w dół)
        const cushion = stickUp / 0.28;
        player.vy -= grav * (0.35 + cushion * 0.65);
        if (player.vy > 1.2) {
          player.vy *= (1.0 - cushion * 0.18);
        }
      } else if (stickUp <= 0.52) {
        // Środkowa strefa drążka (~połowa wychylenia w górę): stabilny ZAWIS W POWIETRZU (Hover)
        player.vy -= grav;
        player.vy *= 0.76;
        if (Math.abs(player.vy) < 0.06) {
          player.vy = 0;
        }
      } else {
        // Wyższe wychylenie drążka (> 52%): płynne wznoszenie proporcjonalne do wychylenia aż do pełnej mocy
        const climbT = (stickUp - 0.52) / (1.0 - 0.52);
        const netUpThrust = 0.12 + climbT * ((0.95 - grav) - 0.12);
        const maxClimbVy = -(1.2 + climbT * 7.3);
        player.vy -= (grav + netUpThrust);
        if (player.vy < maxClimbVy) {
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
      // Klawiatura PC: zbalansowany, płynny ciąg pionowy (dopasowany do fizyki mobilnej)
      player.jetpackPower = 1.0;
      const grav = CONFIG.GRAVITY || 0.38;
      const netUpThrust = 0.32; // Zrównoważony ciąg wznoszący (zamiast natychmiastowego -0.95)
      const maxClimbVy = -5.8;  // Komfortowy sufit prędkości wznoszenia (zamiast rakietowego -8.5)

      player.vy -= (grav + netUpThrust);
      if (player.vy < maxClimbVy) {
        player.vy += (maxClimbVy - player.vy) * 0.25;
      }
      if (player.y <= dynamicCeilingY && player.vy < 0) {
        player.vy = 0;
      }

      player.jetFuel = Math.max(0, player.jetFuel - 0.70);
      sparkCount = 3;
    }

    let inputAxisX = 0;
    if (keys.left) inputAxisX -= 1;
    if (keys.right) inputAxisX += 1;
    if (leftStick && leftStick.active && isStickRaised) {
      inputAxisX = Math.abs(leftStick.axisX) > 0.04 ? leftStick.axisX : 0;
    }

    const maxAirVx = (player.currentClass?.stats?.sprintMax || CONFIG.SPRINT_MAX) * 1.1;
    if (Math.abs(inputAxisX) > 0.04) {
      const targetJetVx = inputAxisX * maxAirVx;
      if (Math.abs(player.vx) > maxAirVx && Math.sign(inputAxisX) === Math.sign(player.vx)) {
        // Szybuje szybciej w tę samą stronę – nie wyhamowuj pędu
      } else {
        const lerpRate = (isTouchFlight && !isKeyFlight) ? 0.16 : 0.14;
        player.vx += (targetJetVx - player.vx) * lerpRate;
      }
      const effectiveMaxJet = Math.max(maxAirVx, Math.abs(player.vx));
      player.vx = Math.max(-effectiveMaxJet, Math.min(effectiveMaxJet, player.vx));
      player.airVx = player.vx;
      const isAimingNow = (player.isAiming || player.isShooting || (player.shootPoseTimer > 0)) && !(player.meleeState && !(isTouchDevice && rightStick.active));
      if (!isAimingNow) {
        if (inputAxisX > 0.1) player.facing = 1;
        else if (inputAxisX < -0.1) player.facing = -1;
      }
    } else {
      // Puszczenie drążka lub klawiszy A/D w locie: naturalny opór aerodynamiczny (zarówno PC, jak i Mobile)
      if (Math.abs(player.vx) < 1.0) {
        player.vx *= 0.94;
        if (Math.abs(player.vx) < 0.04) player.vx = 0;
      } else {
        player.vx *= 0.97;
      }
      player.airVx = player.vx;
    }

    player.isJumping = true;
    player.isCrouching = false;
    player.isProne = false;

    // Zabezpieczenie przed wylotem ponad najwyższą granicę nieba
    if (player.y < minClampedY) {
      player.y = minClampedY;
      if (player.vy < 0) player.vy = 0;
    }

    const nozzle = getJetpackNozzlePos(player);
    const customFlame = player.customVisuals?.jetpackColor || (networkState.isHost ? '#00e5ff' : '#f97316');
    const myJetColors = getJetpackFlamePalette(customFlame).particles;
    spawnJetpackSparks(nozzle.x, nozzle.y, player.facing, sparkCount, myJetColors, player.vx, player.vy, nozzle.angle);
  } else {
    inputSession.isJetpackActive = false;
    if (leftStick) leftStick.isJetpacking = false;
    player.isJetpacking = false;
    player.jetpackPower = 0;
  }

  if (leftStick && leftStick.active) {
    updateDoubleFlickDetection(leftStick.axisY);
  }
}
