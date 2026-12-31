// =========================================================================
// INPUT/TOUCHHANDLERS.JS - OBSŁUGA DOTYKOWA EKRANU MOBILNEGO (DUAL-STICK & POCKETS)
// Wydzielony moduł z js/main.js
// =========================================================================

import {
  canvas,
  W,
  H,
  GROUND_Y,
  isTouchDevice,
  setTouchDevice,
  weaponButtons,
  spawnGrass,
  dist,
  triggerScreenShake
} from '../world.js';
import {
  player,
  hasJetpackEquipped,
  initiatePlayerJump,
  throwTacticalGrenade,
  prepareGrenadeThrow,
  releaseGrenadeThrow,
  prepareTomahawkThrow,
  releaseTomahawkThrow,
  prepareTacticalFlareThrow,
  releaseTacticalFlareThrow,
  requestStandUpWithClearance
} from '../player.js';
import { triggerEnforcerBlastJump } from '../classes/enforcer.js';
import { isPlatformDropThroughAllowed } from '../obstacles/polygonCollision.js';
import { WEAPONS, reloadWeapon } from '../weapons.js';
import { cyclePocket1, equipPocket1Slot } from '../loadout/index.js';
import { bot, getActiveBots } from '../bot.js';
import { remotePlayer } from '../network.js';
import { obstacles } from '../obstacles.js';
import {
  leftStick,
  rightStick,
  btnCluster,
  pockets,
  updateButtonLayout,
  updateMobileControlStates,
  handleActionButtonTouchStart,
  handleActionButtonTouchMove,
  handleActionButtonTouchEnd,
  resetActionButtonState,
  handleMeleeButtonPress,
  restorePreviousFirearm
} from '../mobileControls.js';
import { updateDevTouchButtonUI } from '../dev/devPanel.js';
import { screenToWorld } from '../camera.js';
import {
  killstreakState,
  activateNextAvailableStreak,
  equipVtolGunshipFlare,
  activateOrbitalTurret,
  deployCarriedSentry,
  isPlayerHoldingFlare,
  cancelHeldTacticalFlare,
  isFlareThrowType
} from '../killstreaks/index.js';
import { isOrbitalControlActive, deactivateOrbitalControl } from '../killstreaks/arenaSpecialBridge.js';
import {
  TURRET_EXIT_STICK_NEUTRAL_THRESHOLD,
  turretExitInputLatch,
  isTurretExitLatchBlockingInput,
  updateTurretExitInputLatch,
  consumeRightStickReleaseIfLatched,
  clearInfantryAimAndThrowState
} from './orbitalControlAdapter.js';
import { deathmatchState } from '../deathmatch/index.js';
import { ctfState } from '../ctf/state.js';
import {
  handlePickupTouchStart,
  handlePickupTouchMove,
  handlePickupTouchEnd
} from '../pickup/index.js';
import { queueJumpBuffer } from '../player/movementFeel.js';

function applyRightStickAimAndFire(power, aimDirX, aimDirY, baseAimDist) {
  if (isOrbitalControlActive(player) || player.orbitalControlActive || isTurretExitLatchBlockingInput()) {
    rightStick.isShooting = false;
    player.isAiming = false;
    return;
  }
  const isMidMeleeSwing = Boolean(player.meleeState && player.meleeState.phase !== 'RECOVERY');
  // Jeśli gracz ma wybraną broń białą bez rzutu albo rzucił już tomahawk,
  // wychylenie prawego drążka w trybie FIREARM natychmiast przywraca poprzednią broń palną
  if (
    !isMidMeleeSwing &&
    rightStick.armedMode === 'FIREARM' &&
    player.currentWeapon?.isMelee &&
    (player.currentWeapon?.id !== 'AXE' || player.axeThrown)
  ) {
    restorePreviousFirearm(player);
  }

  const isSniper = !player.isHolstered && (player.currentWeapon?.id === 'SNIPER');
  const aimDist = isSniper ? (250 + power * 750) : (baseAimDist + power * 130);
  player.aimOffsetX = aimDirX * aimDist;
  player.aimOffsetY = aimDirY * aimDist;
  player.aimX = player.x + player.w / 2 + player.aimOffsetX;
  player.aimY = player.y + player.h / 2 + player.aimOffsetY;
  player.aimAngle = Math.atan2(aimDirY, aimDirX);
  player.isAiming = true;

  if (Math.abs(aimDirX) > 0.08) {
    player.facing = aimDirX >= 0 ? 1 : -1;
  }

  if (isMidMeleeSwing) {
    player.aimAngle = Math.atan2(aimDirY, aimDirX);
    rightStick.isShooting = false;
    return;
  }

  if (isPlayerHoldingFlare(player)) {
    rightStick.isShooting = false;
    if (power > 0.03 && !player.isDead) {
      const throwPower = Math.min(1.8, Math.max(0.6, power * 1.3));
      prepareTacticalFlareThrow(player, player.aimX, player.aimY, throwPower);
    }
    return;
  }

  if (rightStick.armedMode === 'FIREARM') {
    if ((player.currentWeapon?.id === 'AXE' || player.currentWeapon?.canThrow) && !player.axeThrown) {
      rightStick.isShooting = false;
      if (power > 0.03 && !player.isDead) {
        const throwPower = Math.min(1.8, Math.max(0.6, power * 1.3));
        prepareTomahawkThrow(player, player.aimX, player.aimY, throwPower);
      } else if (player.throwAnim?.throwType === 'TOMAHAWK') {
        player.throwAnim.aiming = false;
        player.throwAnim.active = false;
      }
    } else {
      if (power > 0.15 && player.isHolstered) {
        player.isHolstered = false;
      }
      // Strzał następuje wyłącznie przy maksymalnym wychyleniu drążka (>= 0.90)
      rightStick.isShooting = (power >= 0.90);
    }
  } else if (rightStick.armedMode === 'GRENADE') {
    rightStick.isShooting = false;
    if (power > 0.03 && !player.isDead) {
      const throwPower = Math.min(1.8, Math.max(0.6, power * 1.3));
      prepareGrenadeThrow(player, player.aimX, player.aimY, throwPower);
    }
  } else {
    rightStick.isShooting = false;
  }
}

let flickFirstDownTime = 0;
let flickReturnedToCenter = false;
let enforcerFlickDownTime = 0;
let enforcerFlickDownDetected = false;

export function updateDoubleFlickDetection(axisY) {
  const now = performance.now();
  const curPlat = player.currentPlatform;
  const isCurrentPlatDropThrough = !!(
    player.onGround &&
    curPlat &&
    isPlatformDropThroughAllowed(curPlat)
  );

  const doDropThrough = () => {
    player.dropThroughTimer = 22;
    player._dropThroughOriginY = (typeof player.currentGroundY === 'number') ? player.currentGroundY : (player.y + (player.h || 72));
    if (player.currentPlatform) {
      player.y += 4;
      player.dropThroughPlatform = player.currentPlatform;
      player.currentPlatform = null;
      player.onGround = false;
      player.isJumping = true;
      player.isCrouching = false;
      player.vy = Math.max(player.vy || 0, 4.5);
    }
    flickFirstDownTime = 0;
    flickReturnedToCenter = false;
  };

  const isStrongDownIntent = (axisY > 0.65 && Math.abs((leftStick && leftStick.axisX) || 0) < 0.72);

  if (isStrongDownIntent) {
    if (flickFirstDownTime > 0 && flickReturnedToCenter) {
      const dt = now - flickFirstDownTime;
      if (dt >= 80 && dt <= 350) {
        if (isCurrentPlatDropThrough) {
          doDropThrough();
        }
        flickFirstDownTime = 0;
        flickReturnedToCenter = false;
      } else if (dt > 350) {
        flickFirstDownTime = now;
        flickReturnedToCenter = false;
      }
    } else if (flickFirstDownTime === 0) {
      flickFirstDownTime = now;
      flickReturnedToCenter = false;
    }
  } else if (axisY < 0.25) {
    if (flickFirstDownTime > 0) {
      flickReturnedToCenter = true;
    }
  }

  if (flickFirstDownTime > 0 && (now - flickFirstDownTime > 400)) {
    flickFirstDownTime = 0;
    flickReturnedToCenter = false;
  }
}


export function initTouchInputHandlers({ GAME_STATE, setJetpackActive, triggerPlayerShoot }) {
window.addEventListener('touchstart', () => {
  if (!isTouchDevice) {
    setTouchDevice(true);
    updateButtonLayout(W, H);
    updateDevTouchButtonUI();
    const hudPauseBtn = document.getElementById('hud-pause-btn');
    if (hudPauseBtn && GAME_STATE.current === 'PLAYING') {
      hudPauseBtn.style.display = 'flex';
    }
  }
}, { once: true });

canvas.addEventListener('touchstart', (e) => {
  if (GAME_STATE.current !== 'PLAYING') return;
  e.preventDefault();
  if (!isTouchDevice) {
    setTouchDevice(true);
    updateButtonLayout(W, H);
    updateDevTouchButtonUI();
    const hudPauseBtn = document.getElementById('hud-pause-btn');
    if (hudPauseBtn) {
      hudPauseBtn.style.display = 'flex';
    }
  }

  // Obsługa dotknięcia ekranu podczas prezentacji wyników (podium)
  const isDmEnded = (deathmatchState.matchEnded && deathmatchState.endCelebrationTimer > 0);
  if (isDmEnded) {
    const t0 = e.changedTouches[0];
    const b = deathmatchState.returnButtonBounds;
    const isOverBtn = b && t0 && (t0.clientX >= b.x && t0.clientX <= b.x + b.w && t0.clientY >= b.y && t0.clientY <= b.y + b.h);
    const canSkip = ((deathmatchState.maxEndCelebrationTimer - deathmatchState.endCelebrationTimer) > 60);
    if (isOverBtn || canSkip) {
      if (typeof window !== 'undefined' && typeof window.concludeMatchAndReturnToLobby === 'function') {
        window.concludeMatchAndReturnToLobby();
        return;
      }
    }
  }

  const midX = W / 2;

  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i];

    // =======================================================================
    // 00a. PRZYTRZYMANIE PRZYCISKU PODNOSZENIA BRONI / INTERAKCJI
    // =======================================================================
    if (handlePickupTouchStart(t.clientX, t.clientY, t.identifier)) {
      continue;
    }

    // =======================================================================
    // 0a. DOTKNIĘCIE PRZYCISKU CTF (RZUĆ FLAGĘ), WIDGETU KILLSTREAKS, VTOL I SENTRY
    // =======================================================================
    const ctfBtn = ctfState.active ? ctfState.mobileDropBtn : null;
    if (ctfBtn && ctfBtn.visible && !player.isDead && player.carryingFlagTeam) {
      const cPad = 10;
      if (t.clientX >= (ctfBtn.x - cPad) && t.clientX <= (ctfBtn.x + ctfBtn.w + cPad) &&
        t.clientY >= (ctfBtn.y - cPad) && t.clientY <= (ctfBtn.y + ctfBtn.h + cPad)) {
        if (typeof window !== 'undefined' && typeof window.throwOrDropCarriedFlag === 'function') {
          window.throwOrDropCarriedFlag(player, player.aimX, player.aimY);
        }
        continue;
      }
    }
    const sb = killstreakState.sentryPlaceHudButtonBounds;
    const sPad = 10;
    if (sb && t.clientX >= (sb.x - sPad) && t.clientX <= (sb.x + sb.w + sPad) &&
      t.clientY >= (sb.y - sPad) && t.clientY <= (sb.y + sb.h + sPad)) {
      deployCarriedSentry(player);
      continue;
    }
    const vb = killstreakState.vtolHudButtonBounds;
    const vPad = 10;
    if (vb && t.clientX >= (vb.x - vPad) && t.clientX <= (vb.x + vb.w + vPad) &&
      t.clientY >= (vb.y - vPad) && t.clientY <= (vb.y + vb.h + vPad)) {
      equipVtolGunshipFlare();
      continue;
    }
    const ob = killstreakState.orbitalHudButtonBounds;
    if (ob && t.clientX >= (ob.x - vPad) && t.clientX <= (ob.x + ob.w + vPad) &&
      t.clientY >= (ob.y - vPad) && t.clientY <= (ob.y + ob.h + vPad)) {
      activateOrbitalTurret();
      continue;
    }
    const kb = killstreakState.hudButtonBounds;
    const pad = 12;
    if (kb && t.clientX >= (kb.x - pad) && t.clientX <= (kb.x + kb.w + pad) &&
      t.clientY >= (kb.y - pad) && t.clientY <= (kb.y + kb.h + pad)) {
      activateNextAvailableStreak();
      continue;
    }

    // =======================================================================
    // 0. KLIKNIĘCIE W DEDYKOWANE PRZYCISKI WYBORU BRONI
    // =======================================================================
    let touchedWeaponBtn = false;
    for (const btn of weaponButtons) {
      if (btn.x > -100 && t.clientX >= btn.x && t.clientX <= btn.x + btn.w &&
        t.clientY >= btn.y && t.clientY <= btn.y + btn.h) {
        if (isOrbitalControlActive(player)) {
          touchedWeaponBtn = true;
          break;
        }
        // Sprawdź czy to pojedyncza zunifikowana ikona na ekranie dotykowym
        if (isPlayerHoldingFlare(player)) {
          cancelHeldTacticalFlare(player, { notify: false });
        }
        const isSingleMobileIcon = (weaponButtons[1] && weaponButtons[1].x < 0);
        if (isSingleMobileIcon) {
          // Dotknięcie ikony przełącza slot w Kieszeni 1
          cyclePocket1(player, 1);
        } else {
          if (btn.id === 'GRENADE') {
            const throwAngle = -0.62;
            const throwDist = 320;
            const throwAimX = player.x + player.w / 2 + (player.facing || 1) * Math.cos(throwAngle) * throwDist;
            const throwAimY = player.y + player.h * 0.42 + Math.sin(throwAngle) * throwDist;
            throwTacticalGrenade(player, throwAimX, throwAimY);
          } else if (player.currentWeapon?.id === btn.id) {
            reloadWeapon(player, player.currentWeapon);
          } else {
            player.currentWeapon = WEAPONS[btn.id];
          }
        }
        touchedWeaponBtn = true;
        break;
      }
    }
    if (touchedWeaponBtn) continue;

    updateButtonLayout(W, H);

    // =======================================================================
    // LEWA STRONA EKRANU: PŁYWAJĄCY DRĄŻEK RUCHU (FLOATING / DYNAMIC JOYSTICK)
    // Drążek nie jest przyklejony do jednego miejsca – natychmiast centruje się dokładnie tam, gdzie gracz dotknie!
    // =======================================================================
    if (t.clientX < midX && !leftStick.active) {
      leftStick.active = true;
      leftStick.id = t.identifier;

      const maxR = leftStick.maxRadius || 55;
      const screenH = typeof window !== 'undefined' ? window.innerHeight : 600;

      // Centrowanie bazy drążka bezpośrednio w miejscu dotknięcia palca (z marginesem ekranu)
      leftStick.baseX = Math.round(Math.max(maxR + 8, Math.min(midX - maxR - 8, t.clientX)));
      leftStick.baseY = Math.round(Math.max(maxR + 8, Math.min(screenH - maxR - 8, t.clientY)));
      leftStick.curX = leftStick.baseX;
      leftStick.curY = leftStick.baseY;
      leftStick.axisX = 0;
      leftStick.axisY = 0;

      leftStick.downIntent = false;
      leftStick.downStartTime = 0;
      leftStick.downFlickDetected = false;

      const isAirborne = (!player.onGround || player.isJumping || Math.abs(player.vy) > 0.5);
      if (isAirborne) {
        // Nowe dotknięcie ekranu w powietrzu oznacza, że drążek był wcześniej zwolniony (zneutralizowany)
        leftStick.jetpackNeutralized = true;
      }
      leftStick.isJetpacking = false;
      if (!hasJetpackEquipped(player)) player.isJetpacking = false;

      if (player.blastBelt) {
        player.blastBelt.isCharging = false;
        player.blastBelt.isArmed = false;
      }
      if (performance.now() - enforcerFlickDownTime > 300) {
        enforcerFlickDownDetected = false;
        enforcerFlickDownTime = 0;
        if (player.blastBelt) {
          player.blastBelt.downTapDetected = false;
          player.blastBelt.downTapTime = 0;
        }
        player.isJumpCharging = false;
        player.jumpChargePower = 0;
      }
    }

    // =======================================================================
    // PRAWA STRONA EKRANU: PRZYCISKI (KOP, WŚLIZG, KUCANIE, GRANAT) I DRĄŻEK CELOWANIA
    // =======================================================================
    if (t.clientX >= midX) {
      // 1. ZUNIFIKOWANY PRZYCISK AKCJI DYNAMICZNEJ (WŚLIZG / LEŻENIE / WSTANIE / KOPNIAK)
      const pAct = pockets.action;
      const distToAct = pAct ? dist(t.clientX, t.clientY, pAct.x, pAct.y) : 999;

      // 2. KIESZEŃ NA BROŃ PALNĄ
      const pFarm = pockets.firearm;
      const distToFarm = pFarm ? dist(t.clientX, t.clientY, pFarm.x, pFarm.y) : 999;

      // 3. KIESZEŃ NA BROŃ MIOTANĄ (GRANAT)
      const pThrow = pockets.throwable;
      const distToThrow = pThrow ? dist(t.clientX, t.clientY, pThrow.x, pThrow.y) : 999;

      // 4. DEDYKOWANY PRZYCISK BRONI BIAŁEJ (NÓŻ / MACZETA / TOPOREK)
      const pMelee = pockets.melee;
      const distToMelee = pMelee ? dist(t.clientX, t.clientY, pMelee.x, pMelee.y) : 999;

      const distToRightStick = Math.hypot(t.clientX - rightStick.baseX, t.clientY - rightStick.baseY);
      const maxRightTouchDist = (rightStick.maxRadius || 58) + 24;

      const minDist = Math.min(distToAct, distToFarm, distToThrow, distToMelee);
      if (minDist === distToAct && pAct && distToAct < pAct.r + 18) {
        if (isOrbitalControlActive(player)) {
          deactivateOrbitalControl('touch_roll');
          continue;
        }
        handleActionButtonTouchStart(t.identifier, t.clientX, t.clientY, player, performance.now());
      } else if (minDist === distToMelee && pMelee && distToMelee < pMelee.r + 18) {
        if (isOrbitalControlActive(player)) continue;
        if (isPlayerHoldingFlare(player)) {
          cancelHeldTacticalFlare(player, { notify: false });
        }
        pMelee.active = true;
        pMelee.id = t.identifier;
        pMelee.touchStartTime = performance.now();
        handleMeleeButtonPress(player);
      } else if (minDist === distToFarm && pFarm && distToFarm < pFarm.r + 20) {
        if (isOrbitalControlActive(player)) continue;
        // Kieszen broni na dotyku sluzy wylacznie do przelaczania posiadanych slotow broni i 500ms przeladowania
        if (pFarm.holdTimerId) clearTimeout(pFarm.holdTimerId);
        rightStick.draggedSlot = null;
        pFarm.active = true;
        pFarm.id = t.identifier;
        pFarm.startX = t.clientX;
        pFarm.startY = t.clientY;
        pFarm.touchStartTime = performance.now();
        pFarm.isDragging = false;
        pFarm.reloadTriggered = false;
        pFarm.swapIntent = false;
        pFarm.swapCompleted = false;
        pFarm.holdTimerId = setTimeout(() => {
          pFarm.holdTimerId = null;
          if (pFarm.active && !pFarm.isDragging && !pFarm.reloadTriggered && !player.isRolling && !isOrbitalControlActive(player)) {
            pFarm.reloadTriggered = true;
            player.isHolstered = false;
            rightStick.armedMode = 'FIREARM';
            reloadWeapon(player, player.currentWeapon);
          }
        }, 500);
      } else if (minDist === distToThrow && pThrow && distToThrow < pThrow.r + 18) {
        if (isOrbitalControlActive(player)) continue;
        rightStick.draggedSlot = null;
        pThrow.active = true;
        pThrow.id = t.identifier;
        pThrow.startX = t.clientX;
        pThrow.startY = t.clientY;
        pThrow.touchStartTime = performance.now();
        pThrow.isDragging = false;
      } else if (!rightStick.active && distToRightStick <= maxRightTouchDist) {
        // Zabezpieczenie przed nakładaniem się stref kieszeni i prawego drążka
        if (distToAct < pAct.r + 14 || distToFarm < pFarm.r + 16 || distToThrow < pThrow.r + 14 || (pMelee && distToMelee < pMelee.r + 14)) continue;

        rightStick.active = true;
        rightStick.id = t.identifier;
        rightStick.touchStartTime = performance.now();
        rightStick.startX = t.clientX;
        rightStick.startY = t.clientY;
        rightStick.movedDist = 0;
        rightStick.curX = t.clientX;
        rightStick.curY = t.clientY;

        const dx = t.clientX - rightStick.baseX;
        const dy = t.clientY - rightStick.baseY;
        const sDist = Math.hypot(dx, dy);
        const maxR = rightStick.maxRadius || 58;

        if (sDist > 6) {
          const factor = Math.min(1.0, (sDist - 6) / (maxR - 6));
          const nx = dx / sDist;
          const ny = dy / sDist;
          rightStick.axisX = nx * factor;
          rightStick.axisY = ny * factor;
          rightStick.power = factor;

          if (isOrbitalControlActive(player)) {
            rightStick.isShooting = factor >= 0.72;
          } else if (isTurretExitLatchBlockingInput()) {
            rightStick.isShooting = false;
            clearInfantryAimAndThrowState(player);
          } else {
            applyRightStickAimAndFire(factor, nx, ny, 180);
          }
        } else {
          rightStick.axisX = 0;
          rightStick.axisY = 0;
          rightStick.power = 0;
          rightStick.isShooting = false;
          if (!isOrbitalControlActive(player)) {
            if (player.throwAnim?.throwType === 'TOMAHAWK') {
              player.throwAnim.active = false;
              player.throwAnim.aiming = false;
            }
            player.aimOffsetX = (player.facing || 1) * 180;
            player.aimOffsetY = -20;
          }
        }
      }
    }
  }
}, { passive: false });

canvas.addEventListener('touchmove', (e) => {
  e.preventDefault();
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i];

    handlePickupTouchMove(t.clientX, t.clientY, t.identifier);

    if (pockets.action && pockets.action.active && t.identifier === pockets.action.id) {
      handleActionButtonTouchMove(t.identifier, t.clientX, t.clientY, player, performance.now());
      continue;
    }


    if (leftStick.active && t.identifier === leftStick.id) {
      leftStick.curX = t.clientX;
      leftStick.curY = t.clientY;
      let dx = leftStick.curX - leftStick.baseX;
      let dy = leftStick.curY - leftStick.baseY;
      let sDist = Math.hypot(dx, dy);
      const maxR = leftStick.maxRadius || 55;

      // Dynamiczne podążanie bazy drążka za kciukiem gracza (floating joystick follow mode)
      if (sDist > maxR + 12) {
        const excess = sDist - (maxR + 12);
        leftStick.baseX += (dx / sDist) * excess;
        leftStick.baseY += (dy / sDist) * excess;
        dx = leftStick.curX - leftStick.baseX;
        dy = leftStick.curY - leftStick.baseY;
        sDist = Math.hypot(dx, dy);
      }

      const deadzone = 5;
      if (sDist > deadzone) {
        const factor = Math.min(1.0, (sDist - deadzone) / (maxR - deadzone));
        leftStick.axisX = (dx / sDist) * factor;
        leftStick.axisY = (dy / sDist) * factor;
        if (isOrbitalControlActive(player)) continue;

        // Jeśli gracz trzyma niemiotaną broń białą po ataku, ruch lewym drążkiem również automatycznie przywraca broń palną
        if (player.currentWeapon?.isMelee && player.currentWeapon?.id !== 'AXE') {
          if (!pockets.melee?.active && (!player.meleeState || player.meleeState.phase === 'RECOVERY')) {
            restorePreviousFirearm(player);
          }
        }
      } else {
        leftStick.axisX = 0;
        leftStick.axisY = 0;
      }

      // Kucanie na lewym drążku (przytrzymanie lub pojedyncze wysunięcie w dół)
      if (leftStick.axisY > 0.45) {
        if (!leftStick.downIntent) {
          leftStick.downIntent = true;
          leftStick.downStartTime = performance.now();
          leftStick.downFlickDetected = false;
        }
        player.isCrouching = true;
        player.state = 'CROUCH';
        player.hitboxHeight = 45;
        if (leftStick.axisY > 0.70) {
          leftStick.downFlickDetected = true;
        }
      } else if (leftStick.axisY <= 0.25) {
        if (leftStick.downIntent) {
          const duration = performance.now() - leftStick.downStartTime;
          // Pojedyncze szybkie wysunięcie gałki w dół i powrót (< 380 ms lub flick): przełącz stan kucania (toggle)
          // Dla Enforcera w trakcie szybkiej kombinacji dół-góra nie włączamy trwałego kucania toggle!
          const skipToggleForEnforcer = (player.currentClass?.id === 'ENFORCER' && enforcerFlickDownDetected);
          if (!skipToggleForEnforcer && (duration < 380 || leftStick.downFlickDetected)) {
            player.crouchToggled = !player.crouchToggled;
            if (player.crouchToggled) {
              player.isCrouching = true;
              player.state = 'CROUCH';
              player.hitboxHeight = 45;
            } else {
              requestStandUpWithClearance(player, null, null, GROUND_Y);
            }
          } else {
            // Trzymane kucanie: powrót gałki stawia postać na nogi (z poszanowaniem prześwitu stropu)
            if (!player.crouchToggled && !player.isProne) {
              requestStandUpWithClearance(player, null, null, GROUND_Y);
            }
          }
          leftStick.downIntent = false;
          leftStick.downStartTime = 0;
          leftStick.downFlickDetected = false;
        }
      }

      const isEnforcer = (player.currentClass?.id === 'ENFORCER');
      const now = performance.now();
      const a5 = (typeof window !== 'undefined' && window.arena5State) ? window.arena5State : null;
      const crane = a5?.crane;
      const isOnFallingCrane = !!(
        crane?.phase === 'FALLING' &&
        player.onGround &&
        typeof player.currentGroundY === 'number' &&
        crane.shape &&
        player.x + (player.w || 26) >= crane.dropX &&
        player.x <= crane.dropX + (crane.shape.w || 1) * 100 &&
        Math.abs(player.currentGroundY - crane.currentY) <= ((crane.shape.h || 4) * 100 + 16)
      );
      const craneVy = isOnFallingCrane ? (crane.vy || 0) : 0;
      const relVy = (player.vy || 0) - craneVy;

      const isFirmlyGrounded = !player.isJumping && (player.onGround || (((player.coyoteTimer || 0) > 0) && Math.abs(relVy) < 5.0));

      // Enforcer: rejestracja szybkiego wychylenia w dół (krok 1 kombinacji dół-góra do 300ms)
      if (isEnforcer) {
        if (leftStick.axisY > 0.42 && isFirmlyGrounded) {
          player._lastDownPressTime = now;
          if (!enforcerFlickDownDetected) {
            enforcerFlickDownTime = now;
            enforcerFlickDownDetected = true;
            if (player.blastBelt) {
              player.blastBelt.downTapDetected = true;
              player.blastBelt.downTapTime = now;
            }
            player.isJumpCharging = true;
            player.jumpChargePower = 1.0;
          } else if (now - enforcerFlickDownTime > 300) {
            enforcerFlickDownDetected = false;
            if (player.blastBelt) {
              player.blastBelt.downTapDetected = false;
              player.blastBelt.downTapTime = 0;
            }
            player.isJumpCharging = false;
            player.jumpChargePower = 0;
          }
        } else if (enforcerFlickDownDetected && (now - enforcerFlickDownTime > 300)) {
          enforcerFlickDownDetected = false;
          if (player.blastBelt) {
            player.blastBelt.downTapDetected = false;
            player.blastBelt.downTapTime = 0;
          }
          player.isJumpCharging = false;
          player.jumpChargePower = 0;
        }
      }

      // Ruch w górę anuluje kucanie i leżenie
      if (leftStick.axisY < -0.30) {
        player.crouchToggled = false;
        player.isCrouching = false;
        player.isProne = false;
      }

      // Aktualizacja kontekstu przycisków mobilnych (w tym pojawiania się przycisku leżenia)
      updateMobileControlStates(player, leftStick, btnCluster);

      // Uniesienie drążka w górę (skok na ziemi/krawędzi platformy lub płynny analogowy jetpack w powietrzu)
      const canCoyoteJump = ((player.coyoteTimer || 0) > 0 && !player.isJumping && (Math.abs(relVy) < 5.0 || player.onGround));
      const isAirborne = (!player.onGround && !canCoyoteJump) || player.isJumping;

      // Jeśli drążek został odchylony z powrotem w stronę centrum (axisY > -0.12), uznaj go za zneutralizowany
      if (leftStick.axisY > -0.12) {
        leftStick.jetpackNeutralized = true;
      }

      if (leftStick.axisY < -0.16) {
        if (leftStick.axisY < -0.30) {
          player.crouchToggled = false;
          player.isCrouching = false;
          player.isProne = false;
        }

        if (isAirborne) {
          // W POWIETRZU: jetpack działa po uprzednim puszczeniu / odchyleniu drążka po skoku z ziemi
          if (!player.isRolling && hasJetpackEquipped(player) && leftStick.jetpackNeutralized && (player.jetFuel || 0) > 0) {
            leftStick.isJetpacking = true;
            setJetpackActive(true);
            player.isJetpacking = true;
            player.jetpackUsedInAir = true;
          } else {
            leftStick.isJetpacking = false;
            setJetpackActive(false);
            if (!player.isTurboFlying) player.isJetpacking = false;
          }
          if (leftStick.axisY < -0.55 && !leftStick.jumpTriggered && (player.vy || 0) > -0.5) {
            queueJumpBuffer(player, true);
            player.touchJumpWasUp = true;
            leftStick.jumpTriggered = true;
          }
        } else {
          // NA ZIEMI:
          if (isEnforcer) {
            const isDownUpCombo = (enforcerFlickDownDetected && ((now - enforcerFlickDownTime) <= 300)) ||
              (player._lastDownPressTime && ((now - player._lastDownPressTime) <= 300));
            if (isDownUpCombo && leftStick.axisY < -0.45 && !leftStick.jumpTriggered && isFirmlyGrounded) {
              // ZDOLNOŚĆ SPECJALNA ENFORCERA: KINETIC PISTON LEAP (W OKNIE DO 300MS)
              enforcerFlickDownDetected = false;
              enforcerFlickDownTime = 0;
              flickFirstDownTime = 0;
              flickReturnedToCenter = false;
              if (player.blastBelt) {
                player.blastBelt.downTapDetected = false;
                player.blastBelt.downTapTime = 0;
              }
              player.isJumpCharging = false;
              player.jumpChargePower = 0;

              player.crouchToggled = false;
              player.isCrouching = false;
              player.isProne = false;
              player.state = 'STAND';
              player.hitboxHeight = player.h || 74;
              leftStick.downIntent = false;

              triggerEnforcerBlastJump(player, leftStick.axisX, spawnGrass);
              leftStick.jumpTriggered = true;
              leftStick.jetpackNeutralized = false;
            } else if (leftStick.axisY < -0.55 && !leftStick.jumpTriggered) {
              // Zwykły skok Enforcera z nóg (gdy nie wykonano szybkiej sekwencji dół-góra)
              enforcerFlickDownDetected = false;
              enforcerFlickDownTime = 0;
              if (player.blastBelt) {
                player.blastBelt.downTapDetected = false;
                player.blastBelt.downTapTime = 0;
              }
              player.isJumpCharging = false;
              player.jumpChargePower = 0;

              initiatePlayerJump(player, spawnGrass);
              leftStick.jumpTriggered = true;
              leftStick.jetpackNeutralized = false;
            }
          } else {
            // Skok dla pozostałych klas (Raptor, Striker)
            if (leftStick.axisY < -0.55 && !leftStick.jumpTriggered) {
              initiatePlayerJump(player, spawnGrass);
              leftStick.jumpTriggered = true;
              leftStick.jetpackNeutralized = false; // Po skoku z ziemi wymagamy puszczenia/odchylenia drążka
            }
          }
        }
      } else if (leftStick.axisY > -0.12) {
        // Powrót do centrum lub ruch w dół: odcięcie silników jetpacka i gotowość do odpalenia w locie
        leftStick.jumpTriggered = false;
        leftStick.jetpackNeutralized = true;
        leftStick.isJetpacking = false;
        setJetpackActive(false);
        if (!player.isTurboFlying) player.isJetpacking = false;
      }

      // Podwójne szybkie szarpnięcie w dół (Double flick w oknie 80-350ms): zeskakiwanie z platformy
      updateDoubleFlickDetection(leftStick.axisY);
    }

    // Kieszenie broni na ekranie dotykowym: przeciąganie na drążek zostało usunięte na rzecz bezpośredniego wyboru przez kliknięcie i przytrzymania 500ms do przeładowania

    // C. Wychylenie prawego drążka (celowanie, natychmiastowy ogień lub miotanie)
    if (rightStick.active && t.identifier === rightStick.id) {
      rightStick.curX = t.clientX;
      rightStick.curY = t.clientY;
      const dx = rightStick.curX - rightStick.baseX;
      const dy = rightStick.curY - rightStick.baseY;
      const sDist = Math.hypot(dx, dy);
      const deadzone = 6;
      const maxR = rightStick.maxRadius || 58;

      rightStick.movedDist = sDist;

      if (sDist > deadzone) {
        const power = Math.min(1.0, (sDist - deadzone) / (maxR - deadzone));
        const nx = dx / sDist;
        const ny = dy / sDist;

        rightStick.axisX = nx * power;
        rightStick.axisY = ny * power;
        rightStick.power = power;

        if (isOrbitalControlActive(player)) {
          rightStick.isShooting = power >= 0.72;
        } else if (isTurretExitLatchBlockingInput()) {
          rightStick.isShooting = false;
          clearInfantryAimAndThrowState(player);
          if (power < TURRET_EXIT_STICK_NEUTRAL_THRESHOLD) {
            updateTurretExitInputLatch({ player, rightStick, pockets });
          }
        } else {
          applyRightStickAimAndFire(power, nx, ny, 160);
        }
      } else {
        rightStick.axisX = 0;
        rightStick.axisY = 0;
        rightStick.power = 0;
        rightStick.isShooting = false;
        if (isTurretExitLatchBlockingInput()) {
          updateTurretExitInputLatch({ player, rightStick, pockets });
          clearInfantryAimAndThrowState(player);
        } else if ((rightStick.armedMode === 'GRENADE' || player.throwAnim?.throwType === 'TOMAHAWK' || isFlareThrowType(player.throwAnim?.throwType)) && player.throwAnim && player.throwAnim.aiming) {
          player.throwAnim.aiming = false;
          player.throwAnim.active = false;
        }
      }
    }
  }
}, { passive: false });

function endTouch(e) {
  if (e.target === canvas || (e.target && e.target.id === 'canvas-container')) {
    if (e.cancelable) e.preventDefault();
  } else if (e.cancelable && !e.target?.closest?.('button, a, input, select, textarea, #dev-panel-container, #dev-menu, #mp-modal, .mp-modal-box, #armory-overlay, .armory-modal-box, .ui-view-overlay, .armory-slot-card, .armory-weapon-card, .armory-picker-modal')) {
    e.preventDefault();
  }
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i];
    handlePickupTouchEnd(t.identifier);

    if (leftStick.active && t.identifier === leftStick.id) {
      leftStick.active = false;
      leftStick.id = null;
      leftStick.jumpTriggered = false;
      leftStick.jetpackNeutralized = true;

      setJetpackActive(false);
      leftStick.isJetpacking = false;
      if (!player.isTurboFlying) player.isJetpacking = false;

      if (player.rocketBoots) {
        player.rocketBoots.isTouchCharging = false;
        player.rocketBoots.touchChargeStartTime = 0;
        player.rocketBoots.touchChargeRatio = 0;
        player.rocketBoots.touchChargePower = 0;
        player.rocketBoots.touchAirDashReady = false;
      }

      if (player.blastBelt) {
        player.blastBelt.isCharging = false;
        player.blastBelt.isArmed = false;
      }
      if (performance.now() - enforcerFlickDownTime > 300) {
        enforcerFlickDownDetected = false;
        enforcerFlickDownTime = 0;
        if (player.blastBelt) {
          player.blastBelt.downTapDetected = false;
          player.blastBelt.downTapTime = 0;
        }
        player.isJumpCharging = false;
        player.jumpChargePower = 0;
      }

      if (leftStick.downIntent) {
        const duration = performance.now() - leftStick.downStartTime;
        if (duration < 380 || leftStick.downFlickDetected) {
          // Szybkie pojedyncze wysunięcie w dół i puszczenie: przełącz stałe kucanie (toggle crouch)
          const skipToggleForEnforcer = (player.currentClass?.id === 'ENFORCER' && enforcerFlickDownDetected);
          if (!skipToggleForEnforcer) {
            player.crouchToggled = !player.crouchToggled;
          }
          if (player.crouchToggled) {
            player.isCrouching = true;
            player.state = 'CROUCH';
            player.hitboxHeight = 45;
          } else {
            player.isCrouching = false;
            player.isProne = false;
            player.state = 'STAND';
            player.hitboxHeight = player.h || 70;
          }
        } else {
          // Trzymane kucanie: puszczenie drążka stawia postać na nogi
          if (!player.crouchToggled && !player.isProne) {
            player.isCrouching = false;
            player.state = 'STAND';
            player.hitboxHeight = player.h || 70;
          }
        }
        leftStick.downIntent = false;
        leftStick.downStartTime = 0;
        leftStick.downFlickDetected = false;
      } else {
        if (!player.crouchToggled && !player.isProne) {
          player.isCrouching = false;
          player.state = 'STAND';
          player.hitboxHeight = player.h || 70;
        }
      }

      player.enteredProneViaStickDown = false;
      leftStick.axisX = 0;
      leftStick.axisY = 0;
      leftStick.jumpTriggered = false;

      // Przywrócenie domyślnej ergonomicznej pozycji po zwolnieniu dotyku
      if (leftStick.defaultBaseX) {
        leftStick.baseX = leftStick.defaultBaseX;
        leftStick.baseY = leftStick.defaultBaseY;
        leftStick.curX = leftStick.baseX;
        leftStick.curY = leftStick.baseY;
      }

      updateMobileControlStates(player, leftStick, btnCluster);
    }

    // A. Zwolnienie przeciągalnego przycisku akcji dynamicznej (Tap / Hold-hook / Drag-to-Kick / Cancel)
    if (pockets.action && pockets.action.active && t.identifier === pockets.action.id) {
      const isCancel = (e.type === 'touchcancel');
      const activeBots = (typeof getActiveBots === 'function') ? getActiveBots() : (bot.active ? [bot] : []);
      handleActionButtonTouchEnd(t.identifier, isCancel, player, spawnGrass, GROUND_Y, {
        targets: [...activeBots, remotePlayer.active ? remotePlayer : null].filter(Boolean),
        obstacles: obstacles,
        leftStick: leftStick
      });
    }

    // B. Zwolnienie kieszeni na broń palną (kliknięcie = wybór/zmiana broni, przytrzymanie 500ms = przeładowanie)
    const isFarmTouch = pockets.firearm && (
      pockets.firearm.active && (pockets.firearm.id === null || t.identifier === pockets.firearm.id)
    );
    if (isFarmTouch) {
      if (pockets.firearm.holdTimerId) {
        clearTimeout(pockets.firearm.holdTimerId);
        pockets.firearm.holdTimerId = null;
      }
      const wasReloadTriggered = !!pockets.firearm.reloadTriggered;
      const touchStartTime = pockets.firearm.touchStartTime || 0;
      pockets.firearm.active = false;
      pockets.firearm.isDragging = false;
      pockets.firearm.id = null;
      pockets.firearm.reloadTriggered = false;
      pockets.firearm.swapIntent = false;
      pockets.firearm.swapCompleted = false;
      rightStick.draggedSlot = null;

      if (!wasReloadTriggered && !isOrbitalControlActive(player)) {
        if (isPlayerHoldingFlare(player)) {
          cancelHeldTacticalFlare(player, { notify: false });
        }
        const now = performance.now();
        const touchDur = now - touchStartTime;
        if (touchDur >= 500) {
          // Przytrzymanie 500ms -> przeładowanie bez zmiany broni
          player.isHolstered = false;
          rightStick.armedMode = 'FIREARM';
          reloadWeapon(player, player.currentWeapon);
        } else {
          // Zwykłe kliknięcie (< 500ms) -> wybór broni palnej / zmiana typu broni
          if (player.isHolstered || rightStick.armedMode !== 'FIREARM' || player.currentWeapon?.isMelee) {
            player.isHolstered = false;
            rightStick.armedMode = 'FIREARM';
            if (player.currentWeapon?.isMelee) {
              const curSlot = (player.loadout?.pocket1?.activeSlotIndex === 1) ? 1 : 0;
              equipPocket1Slot(player, curSlot);
            }
          } else {
            if (player.loadout) {
              cyclePocket1(player, 1);
            } else {
              const curId = player.currentWeapon?.id || 'AK47';
              if (curId === 'AK47') {
                player.currentWeapon = WEAPONS.GLOCK || WEAPONS.SHOTGUN;
              } else if (curId === 'GLOCK') {
                player.currentWeapon = WEAPONS.SHOTGUN;
              } else if (curId === 'SHOTGUN') {
                player.currentWeapon = WEAPONS.SNIPER;
              } else {
                player.currentWeapon = WEAPONS.AK47;
              }
            }
          }
        }
      }
    }

    // C. Zwolnienie kieszeni na broń miotaną (granat) - wybór przez kliknięcie
    const isThrowTouch = pockets.throwable && (
      pockets.throwable.active && (pockets.throwable.id === null || t.identifier === pockets.throwable.id)
    );
    if (isThrowTouch) {
      pockets.throwable.active = false;
      pockets.throwable.isDragging = false;
      pockets.throwable.id = null;
      rightStick.draggedSlot = null;

      // Kliknięcie / tap ikony granatu -> uzbrojenie granatu lub powrót do broni palnej
      const blockThrowPocketToggle = isOrbitalControlActive(player) || turretExitInputLatch.suppressNextThrowablePocketRelease;
      if (turretExitInputLatch.suppressNextThrowablePocketRelease) {
        updateTurretExitInputLatch({ player, rightStick, pockets });
      }
      if (!blockThrowPocketToggle) {
        if (isPlayerHoldingFlare(player)) {
          cancelHeldTacticalFlare(player, { notify: false });
        }
        if (rightStick.armedMode === 'GRENADE') {
          rightStick.armedMode = 'FIREARM';
          player.isHolstered = false;
        } else {
          rightStick.armedMode = 'GRENADE';
          player.isHolstered = false;
        }
      }
    }

    // D. Zwolnienie dedykowanego przycisku broni białej
    if (pockets.melee && pockets.melee.active && t.identifier === pockets.melee.id) {
      pockets.melee.active = false;
      pockets.melee.id = null;
      if (turretExitInputLatch.suppressNextMeleePocketRelease) {
        updateTurretExitInputLatch({ player, rightStick, pockets });
      }
      player.meleeNeedRelease = false;
    }

    // E. Zwolnienie prawego drążka
    if (rightStick.active && t.identifier === rightStick.id) {
      rightStick.active = false;
      rightStick.id = null;

      // KRYTYCZNE: Wyjscie z dziala lub zwolnienie latcha NIGDY nie wyzwala rzutu ani strzalu "on release"!
      const suppressReleaseAction = isOrbitalControlActive(player) || consumeRightStickReleaseIfLatched(player, rightStick);
      if (suppressReleaseAction) {
        rightStick.isShooting = false;
        clearInfantryAimAndThrowState(player);
      } else if (isPlayerHoldingFlare(player) || (player.throwAnim && player.throwAnim.active && isFlareThrowType(player.throwAnim.throwType))) {
        if (rightStick.power > 0.08 && !player.isDead) {
          const throwPower = Math.min(1.8, Math.max(0.6, rightStick.power * 1.3));
          releaseTacticalFlareThrow(player, player.aimX, player.aimY, throwPower);
        } else if (player.throwAnim && player.throwAnim.active && isFlareThrowType(player.throwAnim.throwType)) {
          player.throwAnim.active = false;
          player.throwAnim.aiming = false;
        }
        rightStick.isShooting = false;
        player.isShooting = false;
      } else if (rightStick.armedMode === 'GRENADE') {
        // Rzut wykonuje się wychyleniem drążka i puszczeniu; odległość wychylenia wyzwala siłę rzutu
        if (rightStick.power > 0.08 && !player.isDead) {
          const throwPower = Math.min(1.8, Math.max(0.6, rightStick.power * 1.3));
          if (player.throwAnim && player.throwAnim.active) {
            releaseGrenadeThrow(player, player.aimX, player.aimY, throwPower);
          } else {
            throwTacticalGrenade(player, player.aimX, player.aimY, throwPower);
          }
        } else if (player.throwAnim && player.throwAnim.active) {
          player.throwAnim.active = false;
          player.throwAnim.aiming = false;
        }
        // Drążek POZOSTAJE w trybie GRENADE! Wybór między bronią miotaną a palną
        // odbywa się WYŁĄCZNIE poprzez przeciągnięcie kieszeni na prawy drążek!
      } else if ((player.currentWeapon?.id === 'AXE' || player.currentWeapon?.canThrow) && !player.axeThrown) {
        if (rightStick.power > 0.08 && !player.isDead) {
          const throwPower = Math.min(1.8, Math.max(0.6, rightStick.power * 1.3));
          releaseTomahawkThrow(player, player.aimX, player.aimY, throwPower);
        } else if (player.throwAnim && player.throwAnim.active && player.throwAnim.throwType === 'TOMAHAWK') {
          player.throwAnim.active = false;
          player.throwAnim.aiming = false;
        }
        rightStick.isShooting = false;
        player.isShooting = false;
      } else {
        // Zakończenie ognia z broni palnej lub białej
        rightStick.isShooting = false;
        player.isShooting = false;
        player.meleeNeedRelease = false;
      }

      player.isCharging = false;
      player.isStickCharging = false;
      player.chargePower = 0;
      rightStick.axisX = 0;
      rightStick.axisY = 0;
      rightStick.power = 0;
      rightStick.movedDist = 0;
      player.isAiming = false;
      player.aimAngle = (player.facing < 0) ? Math.PI : 0;
    }
  }

  // Zabezpieczenie globalne: gdy wszystkie palce zeszły z ekranu, ZAWSZE czyść sloty przeciągania
  if (!e.touches || e.touches.length === 0) {
    handlePickupTouchEnd(null);
    rightStick.draggedSlot = null;
    if (pockets.firearm) {
      if (pockets.firearm.holdTimerId) {
        clearTimeout(pockets.firearm.holdTimerId);
        pockets.firearm.holdTimerId = null;
      }
      pockets.firearm.isDragging = false;
      pockets.firearm.active = false;
      pockets.firearm.id = null;
      pockets.firearm.reloadTriggered = false;
      pockets.firearm.swapIntent = false;
      pockets.firearm.swapCompleted = false;
    }
    if (pockets.throwable) {
      pockets.throwable.isDragging = false;
      pockets.throwable.active = false;
      pockets.throwable.id = null;
    }
    if (pockets.melee) {
      pockets.melee.active = false;
      pockets.melee.id = null;
    }
    resetActionButtonState(player);
  }
}
canvas.addEventListener('touchend', endTouch, { passive: false });
canvas.addEventListener('touchcancel', endTouch, { passive: false });
window.addEventListener('touchend', endTouch, { passive: false });
window.addEventListener('touchcancel', endTouch, { passive: false });

}
