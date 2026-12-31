// =========================================================================
// JS/INPUT/ORBITALCONTROLADAPTER.JS - STEROWANIE PLANETOIDA (PC / TOUCH / PAD)
// Wydzielony adapter: lewy drazek / A-D obraca planetoide (jedyne celowanie dziala),
// prawy drazek (mobile) / R2 (pad) / LPM (PC) uruchamia ogien dziala bez obrotu lufy;
// ROLL / ESC / 3 / B odpina operatora.
// ZERO importow z js/arenas/arena4/* (korzysta z arenaSpecialBridge.js).
// ZERO EMOJIS.
// =========================================================================

import {
  isOrbitalControlActive,
  deactivateOrbitalControl,
  feedOrbitalControlInput,
  setOrbitalExitListener
} from '../killstreaks/arenaSpecialBridge.js';

export const TURRET_EXIT_STICK_NEUTRAL_THRESHOLD = 0.15;

// Prealokowany singleton latcha wyjscia z dziala (ZERO alokacji na klatke)
export const turretExitInputLatch = {
  active: false,
  requireRightStickNeutral: false,
  suppressNextRightStickRelease: false,
  suppressNextLmbRelease: false,
  suppressNextRmbRelease: false,
  suppressNextGrenadeKeyRelease: false,
  suppressNextThrowablePocketRelease: false,
  suppressNextMeleePocketRelease: false,
  requireGamepadNeutral: false
};

const _lastControlRefs = {
  player: null,
  keys: null,
  mouseState: null,
  leftStick: null,
  rightStick: null,
  pockets: null,
  gamepadState: null
};

let _prevGamepadEast = false;
let _wasOrbitalControlActive = false;

export function clearInfantryAimAndThrowState(p) {
  if (!p) return;
  p.isShooting = false;
  p.isAiming = false;
  p.isCharging = false;
  p.isStickCharging = false;
  p.chargePower = 0;
  p.meleeNeedRelease = false;
  p.throwMode = false;
  if (p.throwAnim && typeof p.throwAnim === 'object') {
    p.throwAnim.active = false;
    p.throwAnim.aiming = false;
    p.throwAnim.phase = 'IDLE';
    p.throwAnim.timer = 0;
    p.throwAnim.cookTimer = 0;
    p.throwAnim.spawned = false;
    p.throwAnim.throwType = null;
  }
}

export function resetTurretExitInputLatch() {
  turretExitInputLatch.active = false;
  turretExitInputLatch.requireRightStickNeutral = false;
  turretExitInputLatch.suppressNextRightStickRelease = false;
  turretExitInputLatch.suppressNextLmbRelease = false;
  turretExitInputLatch.suppressNextRmbRelease = false;
  turretExitInputLatch.suppressNextGrenadeKeyRelease = false;
  turretExitInputLatch.suppressNextThrowablePocketRelease = false;
  turretExitInputLatch.suppressNextMeleePocketRelease = false;
  turretExitInputLatch.requireGamepadNeutral = false;
  _wasOrbitalControlActive = false;
}

export function isTurretExitLatchBlockingInput() {
  return turretExitInputLatch.active;
}

function isRightStickDeflectedOrActive(rs) {
  if (!rs) return false;
  if (rs.active || rs.isShooting || (rs.id !== null && rs.id !== undefined)) return true;
  const power = rs.power || 0;
  if (power >= TURRET_EXIT_STICK_NEUTRAL_THRESHOLD) return true;
  const ax = rs.axisX || 0;
  const ay = rs.axisY || 0;
  return (ax * ax + ay * ay) >= (TURRET_EXIT_STICK_NEUTRAL_THRESHOLD * TURRET_EXIT_STICK_NEUTRAL_THRESHOLD);
}

function isRightStickInNeutralZone(rs) {
  if (!rs) return true;
  if (!rs.active && (rs.id === null || rs.id === undefined)) return true;
  const power = rs.power || 0;
  const ax = rs.axisX || 0;
  const ay = rs.axisY || 0;
  return power < TURRET_EXIT_STICK_NEUTRAL_THRESHOLD &&
    (ax * ax + ay * ay) < (TURRET_EXIT_STICK_NEUTRAL_THRESHOLD * TURRET_EXIT_STICK_NEUTRAL_THRESHOLD);
}

function isGamepadTriggerOrStickHeld(gp) {
  if (!gp || !gp.connected) return false;
  if (gp.buttons && (gp.buttons.r2 || gp.buttons.l2)) return true;
  return (gp.rightStick && (gp.rightStick.magnitude || 0) >= TURRET_EXIT_STICK_NEUTRAL_THRESHOLD) || false;
}

function recomputeLatchActive() {
  turretExitInputLatch.active = Boolean(
    turretExitInputLatch.requireRightStickNeutral ||
    turretExitInputLatch.suppressNextRightStickRelease ||
    turretExitInputLatch.suppressNextLmbRelease ||
    turretExitInputLatch.suppressNextRmbRelease ||
    turretExitInputLatch.suppressNextGrenadeKeyRelease ||
    turretExitInputLatch.suppressNextThrowablePocketRelease ||
    turretExitInputLatch.suppressNextMeleePocketRelease ||
    turretExitInputLatch.requireGamepadNeutral
  );
  return turretExitInputLatch.active;
}

/**
 * Uzbraja blokade ponownego uzycia (latch) po zejsciu z dziala ARENA_4,
 * aby przytrzymany drazek/przycisk nie oddal ani strzalu, ani rzutu (takze "on release").
 */
export function armTurretExitInputLatch(context = null) {
  const ctx = context || _lastControlRefs;
  const p = ctx.player || _lastControlRefs.player;
  const ks = ctx.keys || _lastControlRefs.keys;
  const ms = ctx.mouseState || _lastControlRefs.mouseState;
  const rs = ctx.rightStick || _lastControlRefs.rightStick;
  const pk = ctx.pockets || _lastControlRefs.pockets;
  const gp = ctx.gamepadState || _lastControlRefs.gamepadState;
  const reason = ctx.reason || 'manual';

  if (rs) rs.isShooting = false;
  if (p) {
    clearInfantryAimAndThrowState(p);
    p.holdingFlareType = null;
    p._flareFromDev = false;
  }

  if (reason === 'reset' || reason === 'operator_dead') {
    resetTurretExitInputLatch();
    return false;
  }

  if (isRightStickDeflectedOrActive(rs)) {
    turretExitInputLatch.requireRightStickNeutral = true;
    turretExitInputLatch.suppressNextRightStickRelease = true;
  }
  if (pk && pk.throwable && pk.throwable.active) {
    turretExitInputLatch.suppressNextThrowablePocketRelease = true;
  }
  if (pk && pk.melee && pk.melee.active) {
    turretExitInputLatch.suppressNextMeleePocketRelease = true;
    if (p) p.meleeNeedRelease = true;
  }
  if (ms && ms.lmbDown) {
    turretExitInputLatch.suppressNextLmbRelease = true;
  }
  if (ms && ms.rmbDown) {
    turretExitInputLatch.suppressNextRmbRelease = true;
  }
  if (ks && ks.KeyG) {
    turretExitInputLatch.suppressNextGrenadeKeyRelease = true;
  }
  if (isGamepadTriggerOrStickHeld(gp)) {
    turretExitInputLatch.requireGamepadNeutral = true;
  }

  _wasOrbitalControlActive = false;
  return recomputeLatchActive();
}

/**
 * Aktualizuje stan latcha w klatce lub po ruchu/puszczeniu drazka.
 * Zwraca true, jesli blokada jest nadal aktywna.
 */
export function updateTurretExitInputLatch(context = null) {
  if (!turretExitInputLatch.active) return false;
  const ctx = context || _lastControlRefs;
  const p = ctx.player || _lastControlRefs.player;
  const ks = ctx.keys || _lastControlRefs.keys;
  const ms = ctx.mouseState || _lastControlRefs.mouseState;
  const rs = ctx.rightStick || _lastControlRefs.rightStick;
  const pk = ctx.pockets || _lastControlRefs.pockets;
  const gp = ctx.gamepadState || _lastControlRefs.gamepadState;

  if (p && p.isDead) {
    resetTurretExitInputLatch();
    return false;
  }

  if ((turretExitInputLatch.requireRightStickNeutral || turretExitInputLatch.suppressNextRightStickRelease) && isRightStickInNeutralZone(rs)) {
    turretExitInputLatch.requireRightStickNeutral = false;
    turretExitInputLatch.suppressNextRightStickRelease = false;
  }
  if (turretExitInputLatch.suppressNextThrowablePocketRelease && (!pk || !pk.throwable || !pk.throwable.active)) {
    turretExitInputLatch.suppressNextThrowablePocketRelease = false;
  }
  if (turretExitInputLatch.suppressNextMeleePocketRelease && (!pk || !pk.melee || !pk.melee.active)) {
    turretExitInputLatch.suppressNextMeleePocketRelease = false;
  }
  if (turretExitInputLatch.suppressNextLmbRelease && (!ms || !ms.lmbDown)) {
    turretExitInputLatch.suppressNextLmbRelease = false;
  }
  if (turretExitInputLatch.suppressNextRmbRelease && (!ms || !ms.rmbDown)) {
    turretExitInputLatch.suppressNextRmbRelease = false;
  }
  if (turretExitInputLatch.suppressNextGrenadeKeyRelease && (!ks || !ks.KeyG)) {
    turretExitInputLatch.suppressNextGrenadeKeyRelease = false;
  }
  if (turretExitInputLatch.requireGamepadNeutral && !isGamepadTriggerOrStickHeld(gp)) {
    turretExitInputLatch.requireGamepadNeutral = false;
  }

  const stillActive = recomputeLatchActive();
  if (stillActive) {
    if (rs) rs.isShooting = false;
    if (p) clearInfantryAimAndThrowState(p);
  }
  return stillActive;
}

export function consumeRightStickReleaseIfLatched(player = null, rightStick = null) {
  const wasLatched = turretExitInputLatch.suppressNextRightStickRelease || turretExitInputLatch.requireRightStickNeutral;
  if (!wasLatched) return false;
  turretExitInputLatch.suppressNextRightStickRelease = false;
  turretExitInputLatch.requireRightStickNeutral = false;
  if (rightStick) rightStick.isShooting = false;
  if (player) clearInfantryAimAndThrowState(player);
  recomputeLatchActive();
  return true;
}

export function consumeLmbReleaseIfLatched(mouseState = null) {
  if (!turretExitInputLatch.suppressNextLmbRelease) return false;
  turretExitInputLatch.suppressNextLmbRelease = false;
  if (mouseState) {
    mouseState.lmbDown = false;
    mouseState.semiFired = false;
  }
  recomputeLatchActive();
  return true;
}

export function consumeRmbReleaseIfLatched(mouseState = null) {
  if (!turretExitInputLatch.suppressNextRmbRelease) return false;
  turretExitInputLatch.suppressNextRmbRelease = false;
  if (mouseState) {
    mouseState.rmbDown = false;
  }
  recomputeLatchActive();
  return true;
}

export function consumeGrenadeKeyReleaseIfLatched(keys = null) {
  if (!turretExitInputLatch.suppressNextGrenadeKeyRelease) return false;
  turretExitInputLatch.suppressNextGrenadeKeyRelease = false;
  if (keys) keys.KeyG = false;
  recomputeLatchActive();
  return true;
}

setOrbitalExitListener((owner, reason) => {
  if (!_lastControlRefs.player || (owner && owner === _lastControlRefs.player)) {
    armTurretExitInputLatch({
      player: owner || _lastControlRefs.player,
      keys: _lastControlRefs.keys,
      mouseState: _lastControlRefs.mouseState,
      rightStick: _lastControlRefs.rightStick,
      pockets: _lastControlRefs.pockets,
      gamepadState: _lastControlRefs.gamepadState,
      reason
    });
  }
});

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
  pockets,
  gamepadState,
  camera,
  isTouchDevice
}) {
  void camera;
  _lastControlRefs.player = player || null;
  _lastControlRefs.keys = keys || null;
  _lastControlRefs.mouseState = mouseState || null;
  _lastControlRefs.leftStick = leftStick || null;
  _lastControlRefs.rightStick = rightStick || null;
  _lastControlRefs.pockets = pockets || null;
  _lastControlRefs.gamepadState = gamepadState || null;

  const isActive = !!(player && isOrbitalControlActive(player));
  if (!isActive) {
    if (_wasOrbitalControlActive) {
      armTurretExitInputLatch({
        player,
        keys,
        mouseState,
        rightStick,
        pockets,
        gamepadState,
        reason: (player && player.isDead) ? 'operator_dead' : 'transition'
      });
    }
    _prevGamepadEast = !!(gamepadState && gamepadState.connected && gamepadState.buttons?.east);
    return false;
  }

  _wasOrbitalControlActive = true;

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

  // 2. Odpalanie dziala (lufy na stale w osi kazamaty - brak niezaleznego obrotu lufy)
  let firing = false;

  if (isTouchDevice) {
    if (rightStick && rightStick.active) {
      const rx = rightStick.axisX || 0;
      const ry = rightStick.axisY || 0;
      const power = rightStick.power || Math.hypot(rx, ry);
      // Wychylenie prawego drazka w dowolnym kierunku >= 0.72 wyzwala ogien
      firing = power >= 0.72 || !!rightStick.isShooting;
    }
  } else {
    if (gpConnected && gamepadState.buttons?.r2) {
      firing = true;
    }
    if (!firing && mouseState && mouseState.lmbDown) {
      firing = true;
    }
  }

  feedOrbitalControlInput(rotateAxis, 'NONE', 0, 0, firing);

  // Zablokuj normalne akcje i celowanie broni piechoty podczas przypiecia w terminalu
  clearInfantryAimAndThrowState(player);
  player.holdingFlareType = null;
  player._flareFromDev = false;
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
