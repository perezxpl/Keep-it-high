// =========================================================================
// PLAYER/LOCOMOTION.JS - TRAJEKTORIE LOKOMOCJI
// Odpowiada za cykle chodu, truchtu i sprintu.
// =========================================================================

import { CONFIG } from '../config.js';
import { ease, parabola, lerp } from './ik.js';

/**
 * Sprawdza stan kucania lub leżenia pod wejściem klawisza Ctrl / przycisku kucania na podstawie czasu trzymania:
 * - Początek trzymania / krótkie wciśnięcie (holdDuration < 450 ms): CROUCH
 * - Przytrzymanie dłużej (holdDuration >= 450 ms, w oknie 400-500 ms): płynne przejście w PRONE
 * - Puszczenie wejścia: STAND (o ile nie blokuje go sufit)
 *
 * @param {Object} player - Obiekt gracza
 * @param {boolean} crouchInputHeld - Czy klawisz crouch / Ctrl jest trzymany
 * @param {number} [holdDurationMs=0] - Czas trzymania w ms
 * @returns {'CROUCH' | 'PRONE' | 'STAND'}
 */
export function evaluateCrouchState(player, crouchInputHeld, holdDurationMs = 0) {
  if (!player || player.isDead) return 'STAND';
  if (!crouchInputHeld) return 'STAND';

  const isGrounded = (player.onGround !== undefined) ? (player.onGround && !player.isJumping) : (!player.isJumping);
  if (!isGrounded) return 'STAND';

  if (holdDurationMs >= 450) {
    return 'PRONE';
  }
  return 'CROUCH';
}

/**
 * Trajektoria stóp w sprincie
 */
export function getSprintFootTrajectory(p, strideMult = 1.0) {
  const t = p / (Math.PI * 2);
  let lx, ly, ankle;
  const maxPushLift = 7.5;

  if (t < 0.32) {
    const u = t / 0.32;
    const eu = ease(u);
    lx = (20 - eu * 58) * strideMult;
    ankle = lerp(0.08, 0.54, eu);
    ly = -Math.sin(ankle) * maxPushLift;
  } else if (t < 0.58) {
    const u = (t - 0.32) / 0.26;
    const eu = ease(u);
    lx = (-38 + eu * 22) * strideMult;
    const startY = -Math.sin(0.54) * maxPushLift;
    const peakY = -42;
    ly = lerp(startY, peakY, Math.sin(eu * Math.PI * 0.5));
    ankle = lerp(0.54, -0.12, eu);
  } else if (t < 0.82) {
    const u = (t - 0.58) / 0.24;
    const eu = ease(u);
    lx = (-16 + eu * 54) * strideMult;
    ly = -42 + (eu * 24);
    ankle = lerp(-0.12, 0.10, eu);
  } else {
    const u = (t - 0.82) / 0.18;
    const eu = ease(u);
    lx = (38 - eu * 18) * strideMult;
    ly = -18 + eu * 18;
    ankle = lerp(0.10, 0.08, eu);
  }

  return { lx, ly, ankle, toeBend: 0, swingFactor: 0 };
}

/**
 * Biomechaniczne trajektorie stóp dla różnych trybów lokomocji
 */
export function getBiomechanicFootTrajectory(phase, mode, speed, playerRef) {
  const p = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const isGroundDashing = !!(playerRef?.rocketBoots?.dashing && playerRef?.rocketBoots?.dashType === 'GROUND');
  const strideMult = isGroundDashing ? 1.45 : 1.0;

  if (mode === 'SPRINT') {
    return getSprintFootTrajectory(p, strideMult);
  }

  let lx = 0, ly = 0, ankle = 0, toeBend = 0, swingFactor = 0;

  if (mode === 'CROUCH_WALK') {
    // Chod w niskim pochyleniu (tactical prowl / hunched stalker walk):
    // W stance stopa przechodzi plynnie od ladowania przez podparcie do wyraznego push-off (~49 deg),
    // a realny kat lydki w legs.js dodatkowo dociaga piete przy ostrym ugieciu nogi (do ~60 deg)
    // z pelnym ugieciem palcow (toeBend = -heelLift) plasko na podlozu.
    // W fazie swing swingFactor (0->1->0) oddaje kontrole nad butem wektorowi piszczeli,
    // by pod koniec wykroku plynnie wyrownac stope do ladowania.
    const isBack = !!(playerRef && playerRef.isMovingBackwards);
    const strideLen = isBack ? 11.5 : 14.5;
    const stanceRatio = 0.56;
    const pr = p / (Math.PI * 2);
    const peakHeelLift = 0.86; // ~49 deg (w parze z katem lydki daje 45-60 deg)
    // Kompensacja wysokosci kostki wokol przegubu srodstopia (hingeX=3.6, solePivotY=4.1)
    const calcPivotLiftY = (hl) => (3.6 * Math.sin(hl) + 4.1 * (Math.cos(hl) - 1));

    if (pr < stanceRatio) {
      const u = pr / stanceRatio;
      lx = (0.5 - u) * (strideLen * 2);
      swingFactor = 0;
      if (u < 0.14) {
        const hu = ease(u / 0.14);
        ankle = lerp(-0.05, 0.0, hu);
        ly = 0;
        toeBend = 0;
      } else if (u < 0.48) {
        ankle = 0.0;
        ly = 0;
        toeBend = 0;
      } else {
        const tu = ease((u - 0.48) / 0.52);
        const heelLift = lerp(0.0, peakHeelLift, tu);
        ankle = heelLift;
        toeBend = -heelLift;
        ly = -calcPivotLiftY(heelLift);
      }
    } else {
      const u = (pr - stanceRatio) / (1.0 - stanceRatio);
      const eu = ease(u);
      lx = (-0.5 + eu) * (strideLen * 2);
      const stepHeight = 6.2;
      const endLift = calcPivotLiftY(peakHeelLift);
      ly = -Math.sin(u * Math.PI) * stepHeight - endLift * (1.0 - u) * (1.0 - u);

      // Plynny profil fazy powietrznej swing (0 na wybiciu -> 1 w locie -> 0 przed ladowaniem)
      if (u < 0.14) {
        swingFactor = ease(u / 0.14);
      } else if (u < 0.72) {
        swingFactor = 1.0;
      } else {
        swingFactor = 1.0 - ease((u - 0.72) / 0.28);
      }

      if (u < 0.24) {
        const su = ease(u / 0.24);
        ankle = lerp(peakHeelLift * 0.72, 0.22, su);
      } else if (u < 0.74) {
        const mu = (u - 0.24) / 0.50;
        ankle = lerp(0.22, 0.06, mu);
      } else {
        const prep = ease((u - 0.74) / 0.26);
        ankle = lerp(0.06, -0.05, prep);
      }

      if (u < 0.14) {
        const tuRel = ease(u / 0.14);
        toeBend = lerp(-peakHeelLift * 0.45, 0.0, tuRel);
      } else {
        toeBend = 0;
      }
    }
  } else if (mode === 'WALK') {
    const stanceRatio = 0.58;
    const stanceLimit = Math.PI * 2 * stanceRatio;
    const strideLen = 18.5 * strideMult;
    const stepHeight = 11.5;
    const toePinLiftMax = 5.8;

    if (p < stanceLimit) {
      const u = p / stanceLimit;
      lx = (0.5 - u) * (strideLen * 2);

      if (u < 0.18) {
        const hu = ease(u / 0.18);
        ankle = lerp(-0.12, 0.0, hu);
        ly = 0;
      } else if (u < 0.62) {
        ankle = 0.0;
        ly = 0;
      } else {
        const tu = ease((u - 0.62) / 0.38);
        ankle = lerp(0.0, 0.42, tu);
        ly = -Math.sin(ankle) * toePinLiftMax;
      }
    } else {
      const u = (p - stanceLimit) / (Math.PI * 2 - stanceLimit);
      const eu = ease(u);
      lx = (-0.5 + eu) * (strideLen * 2);

      const endLift = Math.sin(0.42) * toePinLiftMax;
      ly = -Math.sin(u * Math.PI) * stepHeight - endLift * (1.0 - u) * (1.0 - u);

      if (u < 0.25) {
        const su = ease(u / 0.25);
        ankle = lerp(0.42, -0.04, su);
      } else if (u < 0.75) {
        ankle = -0.04;
      } else {
        const prep = ease((u - 0.75) / 0.25);
        ankle = lerp(-0.04, -0.12, prep);
      }
    }
  } else if (mode === 'JOG') {
    const stanceRatio = 0.42;
    const stanceLimit = Math.PI * 2 * stanceRatio;
    const strideLen = (22 + ((speed - CONFIG.WALK_MAX) / (CONFIG.JOG_MAX - CONFIG.WALK_MAX)) * 4.5) * strideMult;
    const stepHeight = 15.5;
    const toePinLiftMax = 7.5;

    if (p < stanceLimit) {
      const u = p / stanceLimit;
      const eu = ease(u);
      lx = (0.5 - eu) * strideLen * 2;

      if (u < 0.18) {
        const hu = ease(u / 0.18);
        ankle = lerp(-0.14, 0.0, hu);
        ly = 0;
      } else if (u < 0.55) {
        ankle = 0.0;
        ly = 0;
      } else {
        const tu = ease((u - 0.55) / 0.45);
        ankle = lerp(0.0, 0.52, tu);
        ly = -Math.sin(ankle) * toePinLiftMax;
      }
    } else {
      const u = (p - stanceLimit) / (Math.PI * 2 - stanceLimit);
      const eu = ease(u);
      lx = (-0.5 + eu) * strideLen * 2;

      const endLift = Math.sin(0.52) * toePinLiftMax;
      ly = -Math.sin(u * Math.PI) * stepHeight - endLift * (1.0 - u) * (1.0 - u);

      if (u < 0.3) {
        const su = ease(u / 0.3);
        ankle = lerp(0.52, 0.10, su);
      } else if (u < 0.7) {
        const su = ease((u - 0.3) / 0.4);
        ankle = lerp(0.10, -0.05, su);
      } else {
        const su = ease((u - 0.7) / 0.3);
        ankle = lerp(-0.05, -0.14, su);
      }
    }
  }

  return { lx, ly, ankle, toeBend, swingFactor };
}

/**
 * Smoothly blends WALK <-> JOG <-> SPRINT foot trajectories using continuous weights on playerRef,
 * without altering playerRef.gaitMode (preserving audio/AI/network semantics).
 */
export function getBlendedFootTrajectory(phase, mode, speed, playerRef) {
  if (!playerRef || mode === 'CROUCH_WALK' || mode === 'CRAWL' || mode === 'PRONE' || mode === 'IDLE') {
    return getBiomechanicFootTrajectory(phase, mode, speed, playerRef);
  }

  const w2j = Math.max(0, Math.min(1, playerRef.gaitWalkToJog || 0));
  const j2s = Math.max(0, Math.min(1, playerRef.gaitJogToSprint || 0));

  if (j2s > 0.01 && j2s < 0.99) {
    const jogT = getBiomechanicFootTrajectory(phase, 'JOG', speed, playerRef);
    const sprT = getBiomechanicFootTrajectory(phase, 'SPRINT', speed, playerRef);
    return {
      lx: lerp(jogT.lx, sprT.lx, j2s),
      ly: lerp(jogT.ly, sprT.ly, j2s),
      ankle: lerp(jogT.ankle, sprT.ankle, j2s)
    };
  }

  if (w2j > 0.01 && w2j < 0.99 && j2s <= 0.01) {
    const walkT = getBiomechanicFootTrajectory(phase, 'WALK', speed, playerRef);
    const jogT = getBiomechanicFootTrajectory(phase, 'JOG', speed, playerRef);
    return {
      lx: lerp(walkT.lx, jogT.lx, w2j),
      ly: lerp(walkT.ly, jogT.ly, w2j),
      ankle: lerp(walkT.ankle, jogT.ankle, w2j)
    };
  }

  return getBiomechanicFootTrajectory(phase, mode, speed, playerRef);
}
