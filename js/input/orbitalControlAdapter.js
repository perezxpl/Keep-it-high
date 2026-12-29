// =========================================================================
// JS/INPUT/ORBITALCONTROLADAPTER.JS - STEROWANIE PLANETOIDA (PC / TOUCH / PAD)
// Wydzielony adapter: lewy drazek / A-D obraca planetoide, prawy drazek / mysz
// celuje dzialem w luku +/-32..38 deg i strzela; ROLL / ESC / 3 / B odpina.
// ZERO importow z js/arenas/arena4/* (korzysta z arenaSpecialBridge.js).
// ZERO EMOJIS.
// =========================================================================

import {
  isOrbitalControlActive,
  deactivateOrbitalControl,
  feedOrbitalControlInput
} from '../killstreaks/arenaSpecialBridge.js';

let _prevGamepadEast = false;

/**
 * Klatkowe przetwarzanie sterowania dla przypietego operatora planetoidy.
 * Zwraca true, jesli gracz aktualnie steruje planetoida (przejmuje wejscie ruchu/strzalu).
 */
export function processOrbitalControlFrame({
  player,
  keys,
  mouseState,
  leftStick,
  rightStick,
  gamepadState,
  camera,
  isTouchDevice
}) {
  if (!player || !isOrbitalControlActive(player)) {
    _prevGamepadEast = !!(gamepadState && gamepadState.connected && gamepadState.buttons?.east);
    return false;
  }

  // Wyjscie na Gamepadzie przyciskiem B (east)
  const gpConnected = !!(gamepadState && gamepadState.connected);
  const gpEast = !!(gpConnected && gamepadState.buttons?.east);
  if (gpEast && !_prevGamepadEast) {
    _prevGamepadEast = true;
    deactivateOrbitalControl('gamepad_cancel');
    return true;
  }
  _prevGamepadEast = gpEast;

  // 1. Os obrotu planetoidy (-1..+1): Touch leftStick.axisX / Gamepad leftStick.x / PC A-D
  let rotateAxis = 0;
  if (leftStick && leftStick.active && Math.abs(leftStick.axisX || 0) > 0.08) {
    rotateAxis = leftStick.axisX;
  } else if (gpConnected && Math.abs(gamepadState.leftStick?.x || 0) > 0.12) {
    rotateAxis = gamepadState.leftStick.x;
  } else if (keys) {
    rotateAxis = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  }

  // 2. Celowanie i strzal dzialem planetoidy
  let aimMode = 'NONE';
  let aimX = 0;
  let aimY = 0;
  let firing = false;

  if (isTouchDevice) {
    if (rightStick && rightStick.active) {
      const rx = rightStick.axisX || 0;
      const ry = rightStick.axisY || 0;
      const power = rightStick.power || Math.hypot(rx, ry);
      if (power > 0.08) {
        aimMode = 'VECTOR';
        aimX = rx;
        aimY = ry;
      }
      // Spojne z obecnym prawym drazkiem strzalu (wychylenie >= 0.72 wyzwala ogien)
      firing = power >= 0.72 || !!rightStick.isShooting;
    }
  } else if (gpConnected && ((gamepadState.rightStick?.magnitude || 0) > 0.16 || gamepadState.buttons?.r2)) {
    if ((gamepadState.rightStick?.magnitude || 0) > 0.16) {
      aimMode = 'VECTOR';
      aimX = gamepadState.rightStick.x;
      aimY = gamepadState.rightStick.y;
    }
    firing = !!(gamepadState.buttons?.r2);
  } else if (mouseState && camera && camera.zoom > 0) {
    aimMode = 'WORLD';
    aimX = camera.x + (mouseState.screenX || 0) / camera.zoom;
    aimY = camera.y + (mouseState.screenY || 0) / camera.zoom;
    firing = !!mouseState.lmbDown;
  }

  feedOrbitalControlInput(rotateAxis, aimMode, aimX, aimY, firing);

  // Zablokuj normalne akcje postaci podczas przypiecia w terminalu
  player.isShooting = false;
  player.isJetpacking = false;
  player.isRolling = false;
  player.vx = 0;
  player.vy = 0;
  return true;
}

export function tryCancelOrbitalControlOnEscape(player) {
  if (player && isOrbitalControlActive(player)) {
    deactivateOrbitalControl('escape');
    return true;
  }
  return false;
}
