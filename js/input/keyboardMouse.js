// =========================================================================
// INPUT/KEYBOARDMOUSE.JS - OBSŁUGA KLAWIATURY I MYSZY (PC INPUT)
// Wydzielony moduł z js/main.js
// =========================================================================

import { GAME_STATES } from '../config.js';
import {
  canvas, W, H, GROUND_Y, camera,
  isTouchDevice, weaponButtons, spawnGrass, dist,
  setCameraMouseScreenPos
} from '../world.js';
import {
  player, hasJetpackEquipped, initiatePlayerJump, startKickCharge, executeReleaseKick,
  prepareGrenadeThrow, releaseGrenadeThrow,
  prepareTomahawkThrow, releaseTomahawkThrow,
  prepareTacticalFlareThrow, releaseTacticalFlareThrow,
  throwTacticalGrenade, isCeilingBlockingStand, startPlayerRoll, requestStandUpWithClearance
} from '../player.js';
import {
  getObstacleDef, calculateObstaclePlacement, undoCustomObstacle
} from '../obstacles.js';
import { isPlatformDropThroughAllowed } from '../obstacles/polygonCollision.js';
import { CLASSES } from '../classes/index.js';
import { triggerEnforcerBlastJump, triggerEnforcerGroundSlam, initBlastBeltState, isEnforcerFirmlyGrounded } from '../classes/enforcer.js';
import { bot, getActiveBots } from '../bot.js';
import { WEAPONS, reloadWeapon } from '../weapons.js';
import {
  remotePlayer, isChatActive, openChat, closeChat, updateCursorVisibility
} from '../network.js';
import { rightStick, pockets, handleMeleeButtonPress } from '../mobileControls.js';
import { uiManager, playUiClick, playUiPause, playUiResume } from '../uiManager.js';
import {
  editorState,
  updateEditorPaletteHighlight,
  placeSelectedObstacle,
  handleEditorRightClick
} from '../dev/obstacleEditor.js';
import { toggleTouchControls } from '../dev/devPanel.js';
import { toggleWeaponEditor } from '../dev/weaponEditor.js';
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
import { isOrbitalControlActive } from '../killstreaks/arenaSpecialBridge.js';
import {
  tryCancelOrbitalControlOnEscape,
  resetTurretExitInputLatch,
  isTurretExitLatchBlockingInput,
  consumeLmbReleaseIfLatched,
  consumeRmbReleaseIfLatched,
  consumeGrenadeKeyReleaseIfLatched
} from './orbitalControlAdapter.js';
import { deathmatchState } from '../deathmatch/index.js';
import { ctfState } from '../ctf/state.js';
import { equipPocket1Slot, cyclePocket1, quickSwitchPocket1 } from '../loadout/index.js';
import { pickupPromptState } from '../pickup/index.js';
import { notifyKeyboardMouseActivity } from './gamepad.js';
import { queueJumpBuffer } from '../player/movementFeel.js';
import { resetTurboFlightState } from '../player/turboFlight.js';

export const mouseState = {
  lmbDown: false,
  rmbDown: false,
  semiFired: false,
  screenX: 640,
  screenY: 360
};

export const keys = {
  left: false,
  right: false,
  down: false,
  up: false,
  space: false,
  shift: false,
  ctrl: false,
  crouch: false,
  KeyX: false,
  bootsCharge: false,
  KeyE: false,
  KeyG: false,
  interact: false
};

if (typeof window !== 'undefined') {
  window.keys = keys;
  window.mouseState = mouseState;
}

export const inputSession = {
  jetpackAirborneSession: false,
  lastSPressTime: 0,
  jumpKeyPressed: false,
  lastWPressTime: 0,
  isJetpackActive: false,
  ctrlPressStartTime: 0,
  ctrlWasToggledOnKeyDown: false,
  lastKeyboardMouseTime: 0,
  shiftAirHoldStart: -1,
  shiftTurboHold: false,
  shiftTurboLockedUntilRelease: false
};

if (typeof window !== 'undefined') {
  window.inputSession = inputSession;
}

export function resetInputState() {
  for (const k in keys) {
    keys[k] = false;
  }
  inputSession.jumpKeyPressed = false;
  inputSession.isJetpackActive = false;
  inputSession.ctrlPressStartTime = 0;
  inputSession.ctrlWasToggledOnKeyDown = false;
  inputSession.shiftAirHoldStart = -1;
  inputSession.shiftTurboHold = false;
  inputSession.shiftTurboLockedUntilRelease = false;
  if (player) {
    player.isJetpacking = false;
    resetTurboFlightState(player);
    player.crouchToggled = false;
    if (player.isCharging) {
      player.isCharging = false;
      player.chargePower = 0;
      player.kickPower = 0;
    }
    if (player.rocketBoots) {
      player.rocketBoots.isKeyCharging = false;
      player.rocketBoots.keyChargeRatio = 0;
      player.rocketBoots.keyChargePower = 0;
    }
  }
  mouseState.lmbDown = false;
  mouseState.rmbDown = false;
  mouseState.semiFired = false;
  resetTurretExitInputLatch();
  if (typeof player !== 'undefined' && player) {
    player.meleeNeedRelease = false;
  }
}

// Obsługa Keyboard Lock API w trybie pełnoekranowym (pełna blokada skrótów systemowych, w tym Ctrl+W)
async function requestKeyboardLock() {
  if (typeof navigator !== 'undefined' && navigator.keyboard && typeof navigator.keyboard.lock === 'function') {
    try {
      await navigator.keyboard.lock(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight', 'Space']);
    } catch (_) { }
  }
}

export function initKeyboardMouseHandlers({
  GAME_STATE,
  setGameState,
  selectPlayerClass,
  teleportToDistance,
  BIOME_TELEPORT_TARGETS,
  devSetClass,
  toggleDevPanel,
  toggleArena
}) {
  window.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('blur', () => {
    resetInputState();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      resetInputState();
    }
  });

  // Ochrona przed przypadkowym zamknięciem karty (skrót Ctrl+W, odświeżenie itp.) w trakcie gry
  window.addEventListener('beforeunload', (e) => {
    e.preventDefault();
    e.returnValue = '';
    return '';
  });

  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) {
      requestKeyboardLock();
    }
  });

  mouseState.screenX = W * 0.65;
  mouseState.screenY = H * 0.45;

  window.addEventListener('keydown', (e) => {
    inputSession.lastKeyboardMouseTime = performance.now();
    notifyKeyboardMouseActivity();
    // Bezwzględna blokada skrótu Ctrl+W / Cmd+W (zamykanie karty w przeglądarce)
    if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyW' || e.key === 'w' || e.key === 'W')) {
      e.preventDefault();
    }

    // Obsługa otwierania czatu sieciowego klawiszem "T"
    if (e.code === 'KeyT' && !isChatActive && GAME_STATE.current === 'PLAYING') {
      const activeEl = document.activeElement;
      const isInput = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA');
      if (!isInput) {
        e.preventDefault();
        resetInputState();
        openChat();
        return;
      }
    }

    // Blokada klawiszy gry gdy czat jest aktywny lub fokus jest w polu tekstowym
    const activeEl = document.activeElement;
    const isInputFocused = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA');
    if (isChatActive || isInputFocused) {
      if (e.code === 'Escape' && isChatActive) {
        e.preventDefault();
        closeChat();
      }
      return;
    }

    // Obsługa klawisza Escape oraz P dla Pauzy / Menu / Ustawień
    const isEscapeKey = (e.code === 'Escape' || e.key === 'Escape');
    if (isEscapeKey && tryCancelOrbitalControlOnEscape(player)) {
      e.preventDefault();
      return;
    }
    if (isEscapeKey && isPlayerHoldingFlare(player)) {
      e.preventDefault();
      cancelHeldTacticalFlare(player, { notify: true });
      return;
    }

    const isPauseKey = (e.code === 'KeyP' || e.key === 'p' || e.key === 'P');
    if (isEscapeKey || (isPauseKey && (GAME_STATE.current === 'PLAYING' || GAME_STATE.current === 'PAUSED'))) {
      const mpModal = document.getElementById('mp-modal');
      if (mpModal && !mpModal.classList.contains('mp-modal-hidden')) {
        e.preventDefault();
        mpModal.classList.add('mp-modal-hidden');
        updateCursorVisibility();
        return;
      }

      e.preventDefault();
      if (GAME_STATE.current === 'PLAYING') {
        playUiPause();
        setGameState('PAUSED');
      } else if (GAME_STATE.current === 'PAUSED') {
        playUiResume();
        setGameState('PLAYING');
      } else if (GAME_STATE.current === 'SETTINGS') {
        playUiClick();
        setGameState(GAME_STATE.previous || 'MENU');
      } else if (GAME_STATE.current === 'CREATOR') {
        if (uiManager && uiManager.isOnboardingActive) return;
        playUiClick();
        setGameState(GAME_STATE.previous || 'MENU');
      } else if (GAME_STATE.current === 'ARENA_SELECT') {
        playUiClick();
        setGameState('MENU');
      } else if (GAME_STATE.current === 'SHOP') {
        playUiClick();
        const prev = GAME_STATE.previous;
        setGameState((prev && prev !== 'SHOP' && prev !== 'PLAYING') ? prev : 'MENU');
      }
      return;
    }

    const activeTag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
    const isTypingInInput = (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT' || !!(e.target && e.target.isContentEditable));

    // Obsługa klawiszy w Menu Głównym (Start: Spacja / Enter uruchamia onboarding lub Lobby Hub)
    if (GAME_STATE.current === 'MENU') {
      if (!isTypingInInput && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        playUiClick();
        if (uiManager?.callbacks && typeof uiManager.callbacks.onStartGame === 'function') {
          uiManager.callbacks.onStartGame();
        } else {
          setGameState('ARENA_SELECT');
        }
        return;
      }
      return; // Blokada pozostałych klawiszy gry w Menu
    }

    // Obsługa klawiszy w Lobby Hub (blokada klawiszy rozgrywki podczas konfiguracji)
    if (GAME_STATE.current === 'ARENA_SELECT') {
      return;
    }

    // Blokada klawiszy gry gdy gra jest wstrzymana, w ustawieniach lub w kreatorze
    if (GAME_STATE.current === 'PAUSED' || GAME_STATE.current === 'SETTINGS' || GAME_STATE.current === 'CREATOR') {
      return;
    }

    // Blokada domyślnych skrótów przeglądarki (prevent default) w trakcie rozgrywki
    // Nie blokujemy klawiszy narzędziowych / odświeżania: F12 (DevTools), F5 (Refresh) itp.
    const isFunctionKey = e.code === 'F5' || e.key === 'F5' || e.code === 'F12' || e.key === 'F12' ||
      (typeof e.key === 'string' && /^F\d+$/.test(e.key));

    if (!isFunctionKey) {
      const isControlKey = (
        e.code === 'Space' || e.key === ' ' ||
        e.code === 'Tab' || e.key === 'Tab' ||
        e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight' ||
        e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.key === 'Shift' ||
        e.code === 'ControlLeft' || e.code === 'ControlRight' || e.key === 'Control' ||
        e.code === 'AltLeft' || e.code === 'AltRight' || e.key === 'Alt'
      );

      const hasModifier = e.ctrlKey || e.shiftKey || e.altKey || e.metaKey;
      const isGameKey = (
        e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD' ||
        e.code === 'KeyC' || e.code === 'KeyR' || e.code === 'KeyG' || e.code === 'KeyE' ||
        e.code === 'KeyF' || e.code === 'KeyQ' || e.code === 'KeyZ' ||
        e.code === 'Space' ||
        (typeof e.code === 'string' && (e.code.startsWith('Arrow') || e.code.startsWith('Digit') || e.code.startsWith('Numpad')))
      );

      // Blokada kombinacji np. Ctrl+W/A/S/D oraz klawiszy modyfikatorów/sterujących (Spacja, Tab, Strzałki, Shift, Ctrl, Alt)
      if (isControlKey || (hasModifier && isGameKey)) {
        e.preventDefault();
      }
    }

    if (e.code === 'KeyE') {
      keys.KeyE = true;
      keys.interact = true;
    }

    if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.left = true;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.right = true;

    if (e.code === 'ControlLeft' || e.code === 'ControlRight' || e.key === 'Control') {
      e.preventDefault();
      if (!e.repeat) {
        inputSession.ctrlPressStartTime = performance.now();
        inputSession.ctrlWasToggledOnKeyDown = !!player.crouchToggled;
      }
      keys.ctrl = true;
      keys.crouch = true;
    }

    if (e.code === 'KeyS' || e.code === 'ArrowDown') {
      if (e.repeat) {
        keys.down = true;
        return;
      }
      const now = performance.now();
      const isDoublePress = (now - inputSession.lastSPressTime < 280);
      const curPlat = player.currentPlatform;
      const isCurrentPlatDropThrough = !!(
        player.onGround &&
        curPlat &&
        isPlatformDropThroughAllowed(curPlat)
      );

      if (isDoublePress && isCurrentPlatDropThrough) {
        player.dropThroughTimer = 22;
        player.dropThroughPlatform = curPlat || null;
        player._dropThroughOriginY = (typeof player.currentGroundY === 'number') ? player.currentGroundY : (player.y + (player.h || 72));
        if (curPlat) {
          player.y += 4;
          player.currentPlatform = null;
          player.onGround = false;
          player.isJumping = true;
          player.isCrouching = false;
          player.vy = Math.max(player.vy || 0, 4.5);
        }
      }
      inputSession.lastSPressTime = now;
      player._lastDownPressTime = now;
      if (player.currentClass?.id === 'ENFORCER') {
        const isFirmlyGrounded = isEnforcerFirmlyGrounded(player);
        if (isFirmlyGrounded) {
          if (!player.blastBelt) initBlastBeltState(player);
          player.blastBelt.downTapDetected = true;
          player.blastBelt.downTapTime = now;
          player.isJumpCharging = true;
          player.jumpChargePower = 1.0;
        } else if (!player.isGroundSlamming && (keys.space || keys.up || keys.kick || keys.KeyW || keys.KeyE || keys.KeyF)) {
          triggerEnforcerGroundSlam(player);
        }
      }
      keys.down = true;
    }

    if ((e.code === 'KeyW' || e.code === 'ArrowUp') && !inputSession.jumpKeyPressed) {
      inputSession.jumpKeyPressed = true;
      keys.up = true;

      // Klawisz W podnosi postać do najwyższej pozycji dopuszczalnej przez prześwit stropu
      requestStandUpWithClearance(player, null, null, GROUND_Y);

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

      const canCoyoteJump = ((player.coyoteTimer || 0) > 0 && !player.isJumping && (Math.abs(relVy) < 5.0 || player.onGround));
      const isAirborne = (!player.onGround && !canCoyoteJump) || player.isJumping;

      if (!player.isRolling && hasJetpackEquipped(player) && isAirborne && player.jetpackKeyNeutralized && (player.jetFuel || 0) > 0) {
        // W POWIETRZU: uruchomienie jetpacka (tylko jeśli klawisz W został puszczony po wyskoku z ziemi)
        inputSession.isJetpackActive = true;
        player.isJetpacking = true;
        inputSession.jetpackAirborneSession = true;
      } else if (!player.isRolling && !player.isJumping) {
        if (!initiatePlayerJump(player, spawnGrass)) {
          queueJumpBuffer(player);
        } else {
          player.jetpackKeyNeutralized = false; // Po wyskoku z ziemi wymagamy puszczenia klawisza W
        }
      } else if (!player.isRolling) {
        queueJumpBuffer(player);
      }
    }
    if (e.code === 'Space' && !e.repeat && !keys.space) {
      keys.space = true;
      if (!player.isRolling && !isOrbitalControlActive(player)) {
        // Spacja podnosi postać do optymalnej pozycji pod stropem i rozpoczyna wykop
        const kickPosture = requestStandUpWithClearance(player, null, null, GROUND_Y);
        if (kickPosture === 'STAND') {
          const activeBots = (typeof getActiveBots === 'function') ? getActiveBots() : (bot.active ? [bot] : []);
          const meleeTargets = [...activeBots, remotePlayer.active ? remotePlayer : null].filter(Boolean);
          startKickCharge(player, meleeTargets);
        }
      }
    }
    if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyC') && !e.repeat && !keys.shift) {
      keys.shift = true;
      if ((GAME_STATE.current === 'PLAYING' || GAME_STATE.current === GAME_STATES.PLAYING) && !player.isDead && player.onGround && !player.isJumping) {
        const moveDir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        startPlayerRoll(player, moveDir);
      }
    }
    if ((e.code === 'KeyX' || e.key === 'x' || e.key === 'X') && !e.repeat) {
      keys.KeyX = true;
      keys.bootsCharge = true;
    }
    if (e.code === 'KeyR' || e.key === 'r' || e.key === 'R') {
      if (!e.repeat && !player.isDead && !player.isRolling && !isOrbitalControlActive(player)) {
        if (player.isHolstered) player.isHolstered = false;
        reloadWeapon(player, player.currentWeapon);
      }
    }
    if (e.code === 'KeyF' && !e.repeat) {
      if ((GAME_STATE.current === 'PLAYING' || GAME_STATE.current === GAME_STATES.PLAYING) && !player.isDead && ctfState.active && player.carryingFlagTeam) {
        if (typeof window !== 'undefined' && typeof window.throwOrDropCarriedFlag === 'function') {
          window.throwOrDropCarriedFlag(player, player.aimX, player.aimY);
        }
      }
    }

    if (e.code === 'KeyQ') {
      if ((GAME_STATE.current === 'PLAYING' || GAME_STATE.current === GAME_STATES.PLAYING) && !player.isDead && !isOrbitalControlActive(player)) {
        quickSwitchPocket1(player);
      }
    }
    if (e.code === 'KeyG') {
      keys.KeyG = true;
      if ((GAME_STATE.current === 'PLAYING' || GAME_STATE.current === GAME_STATES.PLAYING) && !player.isDead && !isOrbitalControlActive(player) && !isTurretExitLatchBlockingInput()) {
        if (!e.repeat) {
          if (isPlayerHoldingFlare(player)) {
            prepareTacticalFlareThrow(player);
          } else {
            prepareGrenadeThrow(player);
          }
        }
      }
    }
    if (e.code === 'KeyB') {
      if ((GAME_STATE.current === 'PLAYING' || GAME_STATE.current === GAME_STATES.PLAYING) && !player.isDead && !isOrbitalControlActive(player)) {
        if (!e.repeat && (player.carriedSentryCount || 0) > 0) {
          deployCarriedSentry(player);
        }
      }
    }

    if (e.code === 'Digit1' || e.code === 'Numpad1' || e.key === '1') {
      if (!isOrbitalControlActive(player)) equipPocket1Slot(player, 0);
    } else if (e.code === 'Digit2' || e.code === 'Numpad2' || e.key === '2') {
      if (!isOrbitalControlActive(player)) equipPocket1Slot(player, 1);
    } else if (e.code === 'Digit3' || e.code === 'Numpad3' || e.key === '3') {
      if (!activateOrbitalTurret() && !equipVtolGunshipFlare() && !isOrbitalControlActive(player)) {
        equipPocket1Slot(player, 2);
      }
    } else if (e.code === 'Digit4' || e.code === 'Numpad4' || e.key === '4' || e.code === 'KeyK') {
      const activated = activateNextAvailableStreak();
      if (!activated && (e.code === 'Digit4' || e.code === 'Numpad4' || e.key === '4')) {
        teleportToDistance(BIOME_TELEPORT_TARGETS.JUNGLE);
      }
    } else if (e.code === 'Digit5' || e.code === 'Numpad5' || e.key === '5') {
      teleportToDistance(BIOME_TELEPORT_TARGETS.HELL);
    }

    if (e.code === 'Digit6' || e.code === 'Numpad6' || e.key === '6') devSetClass('male');
    else if (e.code === 'Digit7' || e.code === 'Numpad7' || e.key === '7') devSetClass('female');

    if (e.code === 'Backquote' || e.key === '`' || e.key === '~') toggleDevPanel();
    if (e.code === 'F6') {
      e.preventDefault();
      toggleWeaponEditor();
    }

    if (e.code === 'KeyM' || e.code === 'F2' || e.code === 'Digit0' || e.code === 'Numpad0') {
      if (!isChatActive) {
        toggleArena();
      }
    }

    if (e.code === 'KeyP') {
      if (!isChatActive) {
        toggleTouchControls();
      }
    }

    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
      const isDmEnded = (deathmatchState.matchEnded && deathmatchState.endCelebrationTimer > 0);
      if (isDmEnded) {
        if (typeof window !== 'undefined' && typeof window.concludeMatchAndReturnToLobby === 'function') {
          window.concludeMatchAndReturnToLobby();
          return;
        }
      }
    }

    if (e.code === 'Escape') {
      if (editorState.active) {
        if (editorState.selectedType) {
          editorState.selectedType = null;
          updateEditorPaletteHighlight();
        }
      }
    }
    if (e.code === 'KeyZ' && (e.ctrlKey || e.metaKey)) {
      if (editorState.active) {
        undoCustomObstacle();
      }
    }
  });

  window.addEventListener('wheel', (e) => {
    if (GAME_STATE.current === 'PLAYING' || GAME_STATE.current === GAME_STATES.PLAYING) {
      if (!isOrbitalControlActive(player) && Math.abs(e.deltaY) > 5) {
        cyclePocket1(player, e.deltaY > 0 ? 1 : -1);
      }
    }
  }, { passive: false });

  window.addEventListener('keyup', (e) => {
    if (isChatActive) {
      resetInputState();
      return;
    }
    const activeEl = document.activeElement;
    if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) return;

    if (e.code === 'KeyE') {
      keys.KeyE = false;
      keys.interact = false;
    }

    if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.left = false;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.right = false;

    if (e.code === 'ControlLeft' || e.code === 'ControlRight' || e.key === 'Control') {
      const pressDuration = performance.now() - inputSession.ctrlPressStartTime;
      keys.ctrl = false;
      keys.crouch = false;

      // Krótkie kliknięcie klawisza Ctrl (< 320 ms) przełącza stan kucania (Toggle Crouch)
      if (pressDuration < 320 && !player.isProne && !player.isJumping) {
        if (inputSession.ctrlWasToggledOnKeyDown) {
          // Ponowne krótkie kliknięcie podnosi do najwyższej dopuszczalnej pozycji
          requestStandUpWithClearance(player, null, null, GROUND_Y);
        } else {
          // Krótkie kliknięcie aktywuje kucanie
          player.crouchToggled = true;
          player.isCrouching = true;
          player.isProne = false;
          player.state = 'CROUCH';
          player.hitboxHeight = 45;
        }
      } else {
        // Długie przytrzymanie (hold-to-crouch / hold-to-prone) - zwolnienie podnosi optymalnie (STAND lub CROUCH)
        requestStandUpWithClearance(player, null, null, GROUND_Y);
      }
    }
    if (e.code === 'KeyS' || e.code === 'ArrowDown') {
      keys.down = false;
    }

    if (e.code === 'KeyW' || e.code === 'ArrowUp') {
      inputSession.jumpKeyPressed = false;
      keys.up = false;
      player.jetpackKeyNeutralized = true;
      inputSession.isJetpackActive = false;
      if (!player.isTurboFlying) {
        player.isJetpacking = false;
      }
    }
    if (e.code === 'Space' || e.key === ' ') {
      keys.space = false;
      const activeBots = (typeof getActiveBots === 'function') ? getActiveBots() : (bot.active ? [bot] : []);
      const meleeTargets = [...activeBots, remotePlayer.active ? remotePlayer : null].filter(Boolean);
      executeReleaseKick(player, meleeTargets);
    }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyC' || e.key === 'Shift') {
      keys.shift = false;
      inputSession.shiftAirHoldStart = -1;
      inputSession.shiftTurboHold = false;
      inputSession.shiftTurboLockedUntilRelease = false;
      if (player) {
        player.turboFlightHold = false;
        player.isTurboFlying = false;
      }
    }
    if (e.code === 'KeyX' || e.key === 'x' || e.key === 'X') {
      keys.KeyX = false;
      keys.bootsCharge = false;
    }
    if (e.code === 'KeyG') {
      keys.KeyG = false;
      if (consumeGrenadeKeyReleaseIfLatched(keys) || isOrbitalControlActive(player)) {
        return;
      }
      if ((GAME_STATE.current === 'PLAYING' || GAME_STATE.current === GAME_STATES.PLAYING) && !player.isDead) {
        if (player.throwAnim && player.throwAnim.active && isFlareThrowType(player.throwAnim.throwType)) {
          releaseTacticalFlareThrow(player);
        } else if (isPlayerHoldingFlare(player)) {
          releaseTacticalFlareThrow(player);
        } else if (player.throwAnim && player.throwAnim.active) {
          releaseGrenadeThrow(player);
        } else {
          throwTacticalGrenade(player);
        }
      }
    }
  });

  window.addEventListener('mousemove', (e) => {
    mouseState.screenX = e.clientX;
    mouseState.screenY = e.clientY;
    setCameraMouseScreenPos(e.clientX, e.clientY);

    const isDmEnded = (deathmatchState.matchEnded && deathmatchState.endCelebrationTimer > 0);
    if (isDmEnded) {
      const b = deathmatchState.returnButtonBounds;
      const isOverBtn = b && (mouseState.screenX >= b.x && mouseState.screenX <= b.x + b.w && mouseState.screenY >= b.y && mouseState.screenY <= b.y + b.h);
      canvas.style.cursor = isOverBtn ? 'pointer' : 'default';
    }

    if (editorState.active) {
      const worldX = camera.x + mouseState.screenX / camera.zoom;
      const worldY = camera.y + mouseState.screenY / camera.zoom;
      editorState.cursorWorldX = worldX;
      editorState.cursorWorldY = worldY;

      if (editorState.selectedType) {
        const def = getObstacleDef(editorState.selectedType);
        const placement = calculateObstaclePlacement(def, worldX, worldY, {
          snapToGrid: editorState.snapToGrid,
          gridSize: editorState.gridSize,
          groundY: GROUND_Y,
          surfaceSnapActive: editorState.surfaceSnap,
          snapThreshold: editorState.snapThreshold
        });
        editorState.hoverX = placement.x + placement.w / 2;
        editorState.hoverY = placement.y + placement.h / 2;
      } else {
        if (editorState.snapToGrid) {
          editorState.hoverX = Math.round(worldX / editorState.gridSize) * editorState.gridSize;
          editorState.hoverY = Math.round((worldY - GROUND_Y) / editorState.gridSize) * editorState.gridSize + GROUND_Y;
        } else {
          editorState.hoverX = Math.round(worldX);
          editorState.hoverY = Math.round(worldY);
        }
      }
    }
  });

  canvas.addEventListener('touchstart', (e) => {
    if (GAME_STATE.current !== 'PLAYING') {
      return;
    }
  }, { passive: false });

  canvas.addEventListener('mousedown', (e) => {
    inputSession.lastKeyboardMouseTime = performance.now();
    notifyKeyboardMouseActivity();
    mouseState.screenX = e.clientX;
    mouseState.screenY = e.clientY;
    setCameraMouseScreenPos(e.clientX, e.clientY);

    if (GAME_STATE.current !== 'PLAYING') {
      return;
    }

    // Obsługa kliknięcia w przycisk "POWRÓT DO LOBBY" na ekranie zakończenia meczu
    const isDmEnded = (deathmatchState.matchEnded && deathmatchState.endCelebrationTimer > 0);
    if (isDmEnded && e.button === 0) {
      const b = deathmatchState.returnButtonBounds;
      const isOverBtn = b && (e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h);
      const canSkip = ((deathmatchState.maxEndCelebrationTimer - deathmatchState.endCelebrationTimer) > 60);
      if (isOverBtn || canSkip) {
        if (typeof window !== 'undefined' && typeof window.concludeMatchAndReturnToLobby === 'function') {
          window.concludeMatchAndReturnToLobby();
          return;
        }
      }
    }

    if (isChatActive) return;
    const mpModal = document.getElementById('mp-modal');
    if (mpModal && !mpModal.classList.contains('mp-modal-hidden')) return;

    // 00. Obsługa kliknięcia w pływający przycisk podnoszenia broni / interakcji
    if (e.button === 0 && pickupPromptState.touchButtonBounds.active) {
      const b = pickupPromptState.touchButtonBounds;
      const hitW = b.hitHalfW || b.hitR || 44;
      const hitH = b.hitHalfH || b.hitR || 28;
      if (Math.abs(e.clientX - b.x) <= hitW && Math.abs(e.clientY - b.y) <= hitH) {
        pickupPromptState.isHoldingMouse = true;
        return;
      }
    }

    // 0a. Obsługa kieszeni broni palnej (oraz karty broni w lewym górnym rogu) dla myszy / pada dotykowego
    if (e.button === 0 && isTouchDevice && pockets.firearm) {
      const pFarm = pockets.firearm;
      const distToFarm = dist(e.clientX, e.clientY, pFarm.x, pFarm.y);
      const inTopCard = (e.clientX >= 10 && e.clientX <= 235 && e.clientY >= 28 && e.clientY <= 78);
      if (distToFarm < pFarm.r + 20 || inTopCard) {
        if (pFarm.holdTimerId) clearTimeout(pFarm.holdTimerId);
        rightStick.draggedSlot = null;
        pFarm.active = true;
        pFarm.id = 'mouse';
        pFarm.startX = e.clientX;
        pFarm.startY = e.clientY;
        pFarm.touchStartTime = performance.now();
        pFarm.isDragging = false;
        pFarm.reloadTriggered = false;
        pFarm.swapIntent = false;
        pFarm.swapCompleted = false;
        pFarm.holdTimerId = setTimeout(() => {
          pFarm.holdTimerId = null;
          if (pFarm.active && !pFarm.isDragging && !pFarm.reloadTriggered) {
            pFarm.reloadTriggered = true;
            player.isHolstered = false;
            rightStick.armedMode = 'FIREARM';
            reloadWeapon(player, player.currentWeapon);
          }
        }, 500);
        return;
      }
    }

    // 0b. Obsługa dedykowanego przycisku broni białej dla myszy / pada dotykowego
    if (e.button === 0 && pockets.melee && pockets.melee.x > 0) {
      const pMel = pockets.melee;
      const distToMel = dist(e.clientX, e.clientY, pMel.x, pMel.y);
      if (distToMel < pMel.r + 18) {
        if (isPlayerHoldingFlare(player)) {
          cancelHeldTacticalFlare(player, { notify: false });
        }
        pMel.active = true;
        pMel.id = 'mouse';
        pMel.touchStartTime = performance.now();
        handleMeleeButtonPress(player);
        return;
      }
    }

    // 0a. Obsługa kliknięcia myszą w widget serii zabójstw oraz przycisk #3 DZIALKO VTOL / POSTAW SENTRY
    const sb = killstreakState.sentryPlaceHudButtonBounds;
    if (sb && e.clientX >= sb.x && e.clientX <= sb.x + sb.w &&
      e.clientY >= sb.y && e.clientY <= sb.y + sb.h) {
      deployCarriedSentry(player);
      return;
    }
    const vb = killstreakState.vtolHudButtonBounds;
    if (vb && e.clientX >= vb.x && e.clientX <= vb.x + vb.w &&
      e.clientY >= vb.y && e.clientY <= vb.y + vb.h) {
      equipVtolGunshipFlare();
      return;
    }
    const ob = killstreakState.orbitalHudButtonBounds;
    if (ob && e.clientX >= ob.x && e.clientX <= ob.x + ob.w &&
      e.clientY >= ob.y && e.clientY <= ob.y + ob.h) {
      activateOrbitalTurret();
      return;
    }
    const kb = killstreakState.hudButtonBounds;
    if (kb && e.clientX >= kb.x && e.clientX <= kb.x + kb.w &&
      e.clientY >= kb.y && e.clientY <= kb.y + kb.h) {
      activateNextAvailableStreak();
      return;
    }

    // 0. Obsługa kliknięcia myszą w kafelki broni (dolny lewy róg)
    if (!isOrbitalControlActive(player)) {
      for (const btn of weaponButtons) {
        if (e.clientX >= btn.x && e.clientX <= btn.x + btn.w &&
          e.clientY >= btn.y && e.clientY <= btn.y + btn.h) {
          if (isPlayerHoldingFlare(player)) {
            cancelHeldTacticalFlare(player, { notify: false });
          }
          if (btn.id === 'GRENADE') {
            const throwAngle = -0.62;
            const throwDist = 320;
            const throwAimX = player.x + player.w / 2 + (player.facing || 1) * Math.cos(throwAngle) * throwDist;
            const throwAimY = player.y + player.h * 0.42 + Math.sin(throwAngle) * throwDist;
            throwTacticalGrenade(player, throwAimX, throwAimY);
          } else if (player.currentWeapon?.id === btn.id) {
            if (!player.isHolstered) {
              player.isHolstered = true;
            } else {
              player.isHolstered = false;
            }
          } else {
            const slotIdx = player.loadout?.pocket1?.slots?.indexOf(btn.id);
            if (typeof slotIdx === 'number' && slotIdx >= 0) {
              equipPocket1Slot(player, slotIdx);
            } else {
              player.currentWeapon = WEAPONS[btn.id] || WEAPONS.AK47;
              player.isHolstered = false;
            }
          }
          return;
        }
      }
    }

    if (editorState.active) {
      if (e.button === 0 && editorState.selectedType) {
        placeSelectedObstacle(mouseState.screenX, mouseState.screenY);
        return;
      }
      if (e.button === 2) {
        handleEditorRightClick(mouseState.screenX, mouseState.screenY);
        return;
      }
    }

    if (e.button === 0) {
      if (isOrbitalControlActive(player)) {
        mouseState.lmbDown = true;
        mouseState.semiFired = false;
        return;
      }
      if (isPlayerHoldingFlare(player)) {
        prepareTacticalFlareThrow(player, player.aimX, player.aimY, 1.0);
        return;
      }
      if (player.throwAnim && player.throwAnim.active && player.throwAnim.throwType === 'TOMAHAWK') {
        releaseTomahawkThrow(player);
        return;
      }
      mouseState.lmbDown = true;
      mouseState.semiFired = false;
    } else if (e.button === 2) {
      if (isOrbitalControlActive(player)) {
        return;
      }
      if (isPlayerHoldingFlare(player)) {
        cancelHeldTacticalFlare(player, { notify: true });
        return;
      }
      mouseState.rmbDown = true;
      player.isProne = false;
      player.isCrouching = false;
      player.crouchToggled = false;
      if (player.currentWeapon?.id === 'AXE' && !player.axeThrown) {
        prepareTomahawkThrow(player);
      } else {
        const activeBots = (typeof getActiveBots === 'function') ? getActiveBots() : (bot.active ? [bot] : []);
        const meleeTargets = [...activeBots, remotePlayer.active ? remotePlayer : null].filter(Boolean);
        startKickCharge(player, meleeTargets);
      }
    }
  });

  window.addEventListener('mouseup', (e) => {
    pickupPromptState.isHoldingMouse = false;
    if (e.button === 0 && (isOrbitalControlActive(player) || consumeLmbReleaseIfLatched(mouseState))) {
      mouseState.lmbDown = false;
      mouseState.semiFired = false;
      player.meleeNeedRelease = false;
      return;
    }
    if (e.button === 0 && (isPlayerHoldingFlare(player) || (player.throwAnim?.active && player.throwAnim.aiming && isFlareThrowType(player.throwAnim.throwType)))) {
      mouseState.lmbDown = false;
      mouseState.semiFired = true;
      releaseTacticalFlareThrow(player, player.aimX, player.aimY, 1.0);
      return;
    }
    if (e.button === 0 && pockets.firearm && pockets.firearm.active && pockets.firearm.id === 'mouse') {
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

      if (!wasReloadTriggered) {
        const touchDur = performance.now() - touchStartTime;
        if (touchDur >= 500) {
          player.isHolstered = false;
          rightStick.armedMode = 'FIREARM';
          reloadWeapon(player, player.currentWeapon);
        } else {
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
              if (curId === 'AK47') player.currentWeapon = WEAPONS.GLOCK || WEAPONS.SHOTGUN;
              else if (curId === 'GLOCK') player.currentWeapon = WEAPONS.SHOTGUN;
              else if (curId === 'SHOTGUN') player.currentWeapon = WEAPONS.SNIPER;
              else player.currentWeapon = WEAPONS.AK47;
            }
          }
        }
      }
      return;
    }

    if (e.button === 0 && pockets.melee && pockets.melee.active && pockets.melee.id === 'mouse') {
      pockets.melee.active = false;
      pockets.melee.id = null;
      player.meleeNeedRelease = false;
      return;
    }

    if (editorState.active) {
      mouseState.lmbDown = false;
      mouseState.rmbDown = false;
      return;
    }
    if (e.button === 0) {
      mouseState.lmbDown = false;
      mouseState.semiFired = false;
      player.meleeNeedRelease = false;
    } else if (e.button === 2) {
      mouseState.rmbDown = false;
      if (isOrbitalControlActive(player) || consumeRmbReleaseIfLatched(mouseState)) {
        return;
      }
      if (player.throwAnim && player.throwAnim.active && player.throwAnim.throwType === 'TOMAHAWK') {
        releaseTomahawkThrow(player);
      } else {
        const activeBots = (typeof getActiveBots === 'function') ? getActiveBots() : (bot.active ? [bot] : []);
        const meleeTargets = [...activeBots, remotePlayer.active ? remotePlayer : null].filter(Boolean);
        executeReleaseKick(player, meleeTargets);
      }
    }
  });
}
