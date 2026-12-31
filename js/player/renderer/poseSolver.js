// =========================================================================
// PLAYER/RENDERER/POSESOLVER.JS - INTERPOLACJA POZY, BARKI I IK ZOMBIE
// =========================================================================

import { isTouchDevice } from '../../config.js';
import { rightStick } from '../../mobileControls.js';
import { getArmAnglesForTarget, lerp, lerpAngle } from '../ik.js';
import { getRollPoseTransform } from '../roll.js';
import { resolveTurboFlightAngle, getTurboBodyRotation } from '../turboFlight.js';

const DEG_TO_RAD = Math.PI / 180;

export const HEAD_AIM_CONFIG = Object.freeze({
  MAX_HEAD_UP: 0.96,               // ~55.0 deg w gore (zakres 53-57 deg)
  MAX_HEAD_DOWN: 0.72,             // ~41.3 deg w dol (zakres 39-44 deg)
  FULL_AIM_RAD: 85 * DEG_TO_RAD,
  UP_ASSIST_START_RAD: 35 * DEG_TO_RAD,
  UP_ASSIST_FULL_RAD: 85 * DEG_TO_RAD,
  MAX_TORSO_ASSIST: 0.18,          // ~10.3 deg odchylenia tulowia w tyl przy 85 deg w gore
  HEAD_SMOOTH_RATE: 0.40,          // responsywne wygladzanie glowy (0.35-0.45)
  TORSO_SMOOTH_RATE: 0.24,
  PRONE_AIM_UP_MIN: -0.75,
  PRONE_AIM_DOWN_MAX: 0.38,
  PRONE_HEAD_MIN: -1.52,
  PRONE_HEAD_MAX: -0.40
});

// Statyczny bufor zwracany synchronicznie bez alokacji w petli 60 FPS
const _aimTargetsOut = {
  headPitch: 0,
  torsoAssist: 0,
  upAssistRatio: 0
};

/**
 * Rozwiazuje lokalny kat celowania wzgledem kierunku patrzenia facingDir:
 * ujemny = w gore (0 .. -PI/2), dodatni = w dol (0 .. +PI/2), 0 = poziom / neutral.
 * Jedno spojne zrodlo dla myszy PC, prawego drazka mobile, auto-aim, bota i MP.
 */
export function resolveLocalAimPitch(p, facingDir = 1, originX = null, originY = null) {
  if (!p || p.isDead || p.isZombie || p.orbitalControlActive || p._isCreatorPreview || p._isLobbyPreview) return 0;
  const hWeight = (typeof p.holsterWeight === 'number') ? p.holsterWeight : (p.isHolstered ? 1.0 : 0.0);
  if (!p.currentWeapon || p.isHolstered || hWeight >= 0.99) return 0;

  const fDir = (facingDir < 0) ? -1 : 1;
  const isLocalHuman = !p.isBot && !p.isRemote;

  // 1. Aktywny prawy drazek (mobile / touch) - bezposredni wektor bez paralaksy i bez kursora PC
  if (isLocalHuman && rightStick && rightStick.active) {
    const sx = rightStick.axisX || 0;
    const sy = rightStick.axisY || 0;
    if (sx * sx + sy * sy > 0.0004) {
      return Math.max(-Math.PI * 0.5, Math.min(Math.PI * 0.5, Math.atan2(sy, Math.max(0.0001, sx * fDir))));
    }
    return 0;
  }

  // 2. Tryb dotykowy (mobile) bez aktywnego drazka: neutralny powrot do 0 albo jawny aimAngle/aimOffset
  if (isLocalHuman && isTouchDevice) {
    if (!p.isAiming && !p.isShooting && !(p.shootPoseTimer > 0)) {
      return 0;
    }
    if (typeof p.aimAngle === 'number' && Number.isFinite(p.aimAngle)) {
      const dx = Math.cos(p.aimAngle);
      const dy = Math.sin(p.aimAngle);
      return Math.max(-Math.PI * 0.5, Math.min(Math.PI * 0.5, Math.atan2(dy, Math.max(0.0001, dx * fDir))));
    }
    if (typeof p.aimOffsetX === 'number' && Number.isFinite(p.aimOffsetX) && typeof p.aimOffsetY === 'number' && Number.isFinite(p.aimOffsetY)) {
      if (p.aimOffsetX * p.aimOffsetX + p.aimOffsetY * p.aimOffsetY > 4) {
        return Math.max(-Math.PI * 0.5, Math.min(Math.PI * 0.5, Math.atan2(p.aimOffsetY, Math.max(0.0001, p.aimOffsetX * fDir))));
      }
      return 0;
    }
  }

  // 3. Celowanie ze wspolrzednych swiata (PC mysz, bot, zdalny gracz)
  const hasWorldAim = (typeof p.aimX === 'number' && Number.isFinite(p.aimX) && typeof p.aimY === 'number' && Number.isFinite(p.aimY));
  if (hasWorldAim) {
    const ox = (typeof originX === 'number' && Number.isFinite(originX)) ? originX : ((p.x || 0) + (p.w || 24) * 0.5);
    const oy = (typeof originY === 'number' && Number.isFinite(originY)) ? originY : ((p.y || 0) + (p.h || 70) * 0.35);
    const dx = p.aimX - ox;
    const dy = p.aimY - oy;
    if (dx * dx + dy * dy > 16) {
      const localDx = Math.max(0.0001, dx * fDir);
      return Math.max(-Math.PI * 0.5, Math.min(Math.PI * 0.5, Math.atan2(dy, localDx)));
    }
    return 0;
  }

  // 4. Fallback: jawny p.aimAngle
  if (typeof p.aimAngle === 'number' && Number.isFinite(p.aimAngle)) {
    const dx = Math.cos(p.aimAngle);
    const dy = Math.sin(p.aimAngle);
    return Math.max(-Math.PI * 0.5, Math.min(Math.PI * 0.5, Math.atan2(dy, Math.max(0.0001, dx * fDir))));
  }

  return 0;
}

/**
 * Wyznacza anatomiczny kat pochylenia glowy oraz subtelne wsteczne wsparcie gornego tulowia.
 * Zapisuje wynik do wspoldzielonego bufora _aimTargetsOut (zero alokacji na klatke).
 */
export function computeHeadAimTargets(localAimPitch, baseLocalTorsoTilt = 0, allowTorsoAssist = true) {
  const pitch = Number.isFinite(localAimPitch)
    ? Math.max(-Math.PI * 0.5, Math.min(Math.PI * 0.5, localAimPitch))
    : 0;
  const baseTorso = Number.isFinite(baseLocalTorsoTilt) ? baseLocalTorsoTilt : 0;

  let upAssistRatio = 0;
  let torsoAssist = 0;
  if (allowTorsoAssist && pitch < -HEAD_AIM_CONFIG.UP_ASSIST_START_RAD) {
    const span = HEAD_AIM_CONFIG.UP_ASSIST_FULL_RAD - HEAD_AIM_CONFIG.UP_ASSIST_START_RAD;
    const t = Math.max(0, Math.min(1, (-pitch - HEAD_AIM_CONFIG.UP_ASSIST_START_RAD) / span));
    upAssistRatio = t * t * (3 - 2 * t);
    torsoAssist = -HEAD_AIM_CONFIG.MAX_TORSO_ASSIST * upAssistRatio;
  }

  // Kompensuj wylacznie pochylenie tulowia w przod (kucanie/bieg),
  // aby wsteczne wsparcie tulowia w niebo dodawalo sie do kata glowy
  const forwardTorsoComp = Math.max(0, baseTorso + torsoAssist) * 0.40;
  const effPitch = pitch - forwardTorsoComp;

  let headPitch = 0;
  if (effPitch < 0) {
    const u = Math.min(1, (-effPitch) / HEAD_AIM_CONFIG.FULL_AIM_RAD);
    const curve = 0.35 * u + 0.65 * Math.sin(u * Math.PI * 0.5);
    headPitch = -HEAD_AIM_CONFIG.MAX_HEAD_UP * curve;
  } else if (effPitch > 0) {
    const u = Math.min(1, effPitch / HEAD_AIM_CONFIG.FULL_AIM_RAD);
    const curve = 0.25 * u + 0.75 * Math.sin(u * Math.PI * 0.5);
    headPitch = HEAD_AIM_CONFIG.MAX_HEAD_DOWN * curve;
  }

  _aimTargetsOut.headPitch = headPitch;
  _aimTargetsOut.torsoAssist = torsoAssist;
  _aimTargetsOut.upAssistRatio = upAssistRatio;
  return _aimTargetsOut;
}

// Statyczny bufor zwracany synchronicznie bez alokacji w petli 60 FPS
const _jointsOut = {
  shRightX: 0,
  shRightY: 0,
  shLeftX: 0,
  shLeftY: 0,
  effUpperArmLen: 14,
  effForearmLen: 13
};

/**
 * Inicjalizuje i wygladza p.pose, wylicza pochylenie tulowia/barkow, pozycje glowy oraz barkow,
 * a takze naklada kinematyke siegania i wgryzania zombie (z IK chwytu ofiary).
 * Zwraca statyczny bufor _jointsOut (zero alokacji na klatke).
 */
export function smoothAndFinalizePose(
  p, targets, centerX, plantFloorY, speed, isGrounded,
  cosYaw, sinYaw, currentFacingDir, isRightLimbForeground
) {
  const hipX = targets.hipX;
  const hipY = targets.hipY;
  const hasActiveWeapon = targets.hasActiveWeapon;

  if (!p.pose) {
    p.pose = { initialized: false };
  }
  const pose = p.pose;
  if (!pose.initialized || Math.abs(targets.footFrontX - pose.footFrontX) > 150 || Math.abs(targets.footFrontY - pose.footFrontY) > 150) {
    pose.footFrontX = targets.footFrontX;
    pose.footFrontY = targets.footFrontY;
    pose.footFrontAnkle = targets.footFrontAnkle;
    pose.footFrontToeBend = targets.footFrontToeBend || 0;
    pose.footFrontSwingFactor = targets.footFrontSwingFactor || 0;
    pose.footBackX = targets.footBackX;
    pose.footBackY = targets.footBackY;
    pose.footBackAnkle = targets.footBackAnkle;
    pose.footBackToeBend = targets.footBackToeBend || 0;
    pose.footBackSwingFactor = targets.footBackSwingFactor || 0;
    pose.groundSlopeAngle = Number.isFinite(p.groundSlopeAngle) ? p.groundSlopeAngle : (Number.isFinite(p.groundSlope) ? Math.atan(p.groundSlope) : 0);
    pose.effAnkleFront = targets.footFrontAnkle;
    pose.effAnkleBack = targets.footBackAnkle;
    pose.flexFront = Math.max(0, -(targets.footFrontToeBend || 0));
    pose.flexBack = Math.max(0, -(targets.footBackToeBend || 0));
    pose.armFrontSwing = targets.frontSwing;
    pose.armFrontElbow = targets.frontElbow;
    pose.armBackSwing = targets.backSwing;
    pose.armBackElbow = targets.backElbow;
    pose.torsoTilt = p.torsoTilt;
    pose.shoulderTilt = 0;
    pose.headPitch = p.headPitch;
    pose.idleChestLift = targets.idleChestLiftY || 0;
    pose.idleEyeLookX = targets.idleEyeLookX || 0;
    pose.idleEyeLookY = targets.idleEyeLookY || 0;
    pose.idleBlink = targets.idleBlink || 0;
    pose.initialized = true;
  }

  const isStationaryZombieCorpse = !!(p.isZombie && p.isDead && (p.onGround || p.isSettled) && Math.abs(p.vx || 0) < 0.05 && Math.abs(p.vy || 0) < 0.05);

  if (isStationaryZombieCorpse && pose.isStationaryCorpse && pose._cachedCorpsePlantY === plantFloorY && pose._cachedCorpseCenterX === centerX && pose._cachedFacing === p.facing) {
    // Zachowaj obliczone pozycje konczyn i katy lezacego ciala bez zbednego przeliczania
  } else {
    let footBlend = (p.isDead && p.ragdoll && !p.isZombie) ? 1.0 : ((p.isDead || p.isZombie) ? 0.90 : 0.32);
    let armBlend = (p.isDead && p.ragdoll && !p.isZombie) ? 1.0 : ((p.isDead || p.isZombie) ? 0.90 : ((p.currentWeapon && !p.isHolstered && !p.isDead) ? 0.98 : 0.28));

    if (p.meleeState && !p.isDead) {
      armBlend = 0.96;
      footBlend = 0.65;
    }

    if (p.jumpTakeoffTimer > 0) {
      footBlend = 0.85;
      armBlend = 0.55;
    } else if (p.isRolling) {
      const rollPose = getRollPoseTransform(p);
      if (rollPose.stage === 'DIVE') {
        footBlend = 0.58;
      } else {
        footBlend = lerp(0.60, 0.88, Math.max(0, Math.min(1, rollPose.legTuck || 0)));
      }
      armBlend = 0.92;
    } else if (!isGrounded && p.vy > 0.8) {
      footBlend = 0.45;
    } else if (isGrounded && p.isJumpCharging && speed < 0.8) {
      footBlend = 0.40;
      armBlend = 0.35;
    } else if (p.kickState === 'SWING') {
      footBlend = 0.65;
      armBlend = 0.45;
    } else if (p.kickMode === 'SPARTAN' && p.kickState !== 'IDLE') {
      footBlend = 0.75;
      armBlend = 0.55;
    } else if (p.staggerTimer > 0) {
      footBlend = 0.85;
      armBlend = 0.85;
    } else if (p.isProne) {
      footBlend = 0.55;
      armBlend = 0.45;
    } else if (p.isCrouching || p.gaitMode === 'CROUCH' || p.gaitMode === 'CROUCH_WALK') {
      footBlend = 0.62;
    }

    if (p.throwAnim && p.throwAnim.active) {
      armBlend = 0.85;
    } else if (p.isReloading && !p.isDead) {
      armBlend = 0.96;
    }

    if ((!isGrounded || p.isJumping) && !(p.isDead && p.ragdoll)) {
      const deltaY = (typeof p.vy === 'number' && !isNaN(p.vy)) ? p.vy : 0;
      const deltaX = (typeof p.vx === 'number' && !isNaN(p.vx)) ? p.vx : 0;
      pose.footFrontX += deltaX;
      pose.footFrontY += deltaY;
      pose.footBackX += deltaX;
      pose.footBackY += deltaY;
    }

    pose.footFrontX += (targets.footFrontX - pose.footFrontX) * footBlend;
    pose.footFrontY += (targets.footFrontY - pose.footFrontY) * footBlend;
    pose.footFrontAnkle = lerpAngle(pose.footFrontAnkle, targets.footFrontAnkle, footBlend);

    pose.footBackX += (targets.footBackX - pose.footBackX) * footBlend;
    pose.footBackY += (targets.footBackY - pose.footBackY) * footBlend;
    pose.footBackAnkle = lerpAngle(pose.footBackAnkle, targets.footBackAnkle, footBlend);

    const targetFrontToe = p.isRolling ? 0 : (targets.footFrontToeBend || 0);
    const targetBackToe = p.isRolling ? 0 : (targets.footBackToeBend || 0);
    if (typeof pose.footFrontToeBend !== 'number' || Number.isNaN(pose.footFrontToeBend)) pose.footFrontToeBend = targetFrontToe;
    if (typeof pose.footBackToeBend !== 'number' || Number.isNaN(pose.footBackToeBend)) pose.footBackToeBend = targetBackToe;
    const frontToeSmooth = Math.abs(targetFrontToe) < Math.abs(pose.footFrontToeBend) ? 0.72 : 0.58;
    const backToeSmooth = Math.abs(targetBackToe) < Math.abs(pose.footBackToeBend) ? 0.72 : 0.58;
    pose.footFrontToeBend += (targetFrontToe - pose.footFrontToeBend) * frontToeSmooth;
    pose.footBackToeBend += (targetBackToe - pose.footBackToeBend) * backToeSmooth;

    const targetFrontSwingF = p.isRolling ? 0 : (targets.footFrontSwingFactor || 0);
    const targetBackSwingF = p.isRolling ? 0 : (targets.footBackSwingFactor || 0);
    if (typeof pose.footFrontSwingFactor !== 'number' || Number.isNaN(pose.footFrontSwingFactor)) pose.footFrontSwingFactor = targetFrontSwingF;
    if (typeof pose.footBackSwingFactor !== 'number' || Number.isNaN(pose.footBackSwingFactor)) pose.footBackSwingFactor = targetBackSwingF;
    pose.footFrontSwingFactor += (targetFrontSwingF - pose.footFrontSwingFactor) * 0.72;
    pose.footBackSwingFactor += (targetBackSwingF - pose.footBackSwingFactor) * 0.72;

    const rawWorldSlope = isGrounded
      ? (Number.isFinite(p.groundSlopeAngle) ? p.groundSlopeAngle : (Number.isFinite(p.groundSlope) ? Math.atan(p.groundSlope) : 0))
      : 0;
    const clampedSlope = Math.max(-0.62, Math.min(0.62, rawWorldSlope));
    if (typeof pose.groundSlopeAngle !== 'number' || Number.isNaN(pose.groundSlopeAngle)) pose.groundSlopeAngle = clampedSlope;
    pose.groundSlopeAngle += (clampedSlope - pose.groundSlopeAngle) * (isGrounded ? 0.42 : 0.25);

    pose.armFrontSwing = lerpAngle(pose.armFrontSwing, targets.frontSwing, armBlend);
    pose.armFrontElbow = lerpAngle(pose.armFrontElbow, targets.frontElbow, armBlend);
    pose.armBackSwing = lerpAngle(pose.armBackSwing, targets.backSwing, armBlend);
    pose.armBackElbow = lerpAngle(pose.armBackElbow, targets.backElbow, armBlend);

    const targetIdleChest = targets.idleChestLiftY || 0;
    if (typeof pose.idleChestLift !== 'number' || Number.isNaN(pose.idleChestLift)) pose.idleChestLift = targetIdleChest;
    pose.idleChestLift += (targetIdleChest - pose.idleChestLift) * 0.28;
    pose.idleEyeLookX = targets.idleEyeLookX || 0;
    pose.idleEyeLookY = targets.idleEyeLookY || 0;
    pose.idleBlink = targets.idleBlink || 0;

    if (p.isDead || p.isZombie) {
      pose.torsoTilt = p.torsoTilt;
      pose.headPitch = p.headPitch;
      pose.idleChestLift = 0;
      pose.idleBlink = 0;
    } else if (p.staggerTimer > 0) {
      pose.torsoTilt = -Math.PI / 2 * p.facing;
      pose.headPitch = 0;
    } else if (p.kickMode === 'SPARTAN' && p.kickState !== 'IDLE') {
      const t = p.spartanTimer || 0;
      if (t <= 4) {
        pose.torsoTilt = 0.15 * p.facing;
        pose.headPitch = 0.08 * p.facing;
      } else if (t <= 15) {
        pose.torsoTilt = -0.45 * p.facing;
        pose.headPitch = 0.14 * p.facing;
      } else {
        const w = Math.min(1.0, (t - 15) / 7);
        pose.torsoTilt = lerp(-0.45, 0.0, w) * p.facing;
        pose.headPitch = lerp(0.14, 0.0, w) * p.facing;
      }
    } else if (p.isRolling) {
      const rollPose = getRollPoseTransform(p);
      pose.torsoTilt = rollPose.torsoCurl * rollPose.dir;
      pose.headPitch = rollPose.headTuckPitch;
    } else if (p.isProne) {
      const isCrawlingNow = speed > 0.08;
      const crawlP = p.crawlPhase || 0;

      const slopePitchComp = Number.isFinite(p.crawlSlopeAngle) ? (p.crawlSlopeAngle * currentFacingDir) : 0;
      const rawProneAim = resolveLocalAimPitch(p, currentFacingDir, hipX + 20 * currentFacingDir, hipY - 7) - slopePitchComp;
      const crawlBasePitch = isCrawlingNow ? (0.06 + Math.sin(crawlP * 2) * 0.03) : 0.0;
      const proneWorldAimPitch = Math.max(
        HEAD_AIM_CONFIG.PRONE_AIM_UP_MIN,
        Math.min(HEAD_AIM_CONFIG.PRONE_AIM_DOWN_MAX, rawProneAim !== 0 ? rawProneAim : crawlBasePitch)
      );

      let targetProneTilt = isCrawlingNow
        ? (1.28 + Math.sin(crawlP * 2) * 0.025)
        : 1.25;

      if (proneWorldAimPitch < 0) {
        targetProneTilt = Math.max(0.84, targetProneTilt + proneWorldAimPitch * 0.38);
      } else {
        targetProneTilt = Math.min(1.36, targetProneTilt + proneWorldAimPitch * 0.25);
      }

      const finalProneTilt = targetProneTilt * currentFacingDir;
      pose.torsoTilt += (finalProneTilt - pose.torsoTilt) * 0.28;

      const absTorso = Math.abs(pose.torsoTilt);
      const proneCheekWeld = (hasActiveWeapon && (p.shootPoseWeight || 0) > 0.05) ? (0.06 * p.shootPoseWeight) : 0;
      const rawProneHead = -absTorso + proneWorldAimPitch + proneCheekWeld;
      const targetProneHeadPitch = Math.max(
        HEAD_AIM_CONFIG.PRONE_HEAD_MIN,
        Math.min(HEAD_AIM_CONFIG.PRONE_HEAD_MAX, rawProneHead)
      );
      pose.headPitch += (targetProneHeadPitch - pose.headPitch) * 0.34;
    } else {
      const turboInt = (!p.isRolling && !p.isDead && !p.isProne && typeof p.turboIntensity === 'number' && p.turboIntensity > 0)
        ? Math.min(1, p.turboIntensity)
        : 0;
      const turboRot = (!p.isRolling && !p.isDead && !p.isProne) ? getTurboBodyRotation(p) : 0;
      const turboRotW = Math.min(1, Math.abs(turboRot) / 0.48);
      const turboPoseW = Math.max(turboInt, turboRotW * 0.65);
      const isTurboIronMan = turboPoseW > 0.05;
      const canTorsoAssist = !p.isRemote && !p.isJumping && !p.isJetpacking && !p.isTurboFlying && !isTurboIronMan && !(p.raptorFlight && p.raptorFlight.jukeTimer > 0) && !p.isJumpCharging && !(p.throwAnim && p.throwAnim.active);
      const localAimPitch = resolveLocalAimPitch(p, currentFacingDir, hipX, hipY - 24);
      const appliedAssist = (typeof p._aimTorsoAssistApplied === 'number' && Number.isFinite(p._aimTorsoAssistApplied))
        ? p._aimTorsoAssistApplied
        : 0;
      const baseWorldTorso = (Number.isFinite(p.torsoTilt) ? p.torsoTilt : 0) - appliedAssist;
      const aimT = computeHeadAimTargets(localAimPitch, baseWorldTorso * currentFacingDir, canTorsoAssist);
      let targetWorldTorso = baseWorldTorso + (canTorsoAssist ? (aimT.torsoAssist * currentFacingDir) : 0);
      let targetHeadPitch = aimT.headPitch;

      if ((targets.idleWeight || 0) > 0.01) {
        targetWorldTorso += (targets.idleTorsoTilt || 0) * currentFacingDir;
        if (Math.abs(localAimPitch) < 0.05 && (p.shootPoseWeight || 0) < 0.25) {
          targetHeadPitch += (targets.idleHeadPitch || 0);
        }
      }

      if (isTurboIronMan) {
        // Full-body spring rotation is applied on the rig in renderer.js -> add live G-load spine arch (+-5..12 deg) and forward look-ahead head pitch
        const angVel = Number.isFinite(p.turboBodyAngVel) ? p.turboBodyAngVel : 0;
        const ax = Number.isFinite(p._flightAccelX) ? p._flightAccelX : 0;
        const ay = Number.isFinite(p._flightAccelY) ? p._flightAccelY : 0;
        const cosR = Math.cos(-turboRot);
        const sinR = Math.sin(-turboRot);
        const localAx = ax * cosR - ay * sinR;
        const spineArch = Math.max(-0.21, Math.min(0.21, -angVel * 0.58 + localAx * 0.025));

        targetWorldTorso = lerp(targetWorldTorso, spineArch, turboPoseW);
        const turboAng = Math.abs(turboRot) > 0.002 ? turboRot : resolveTurboFlightAngle(p);
        const sinTilt = Math.sin(Math.min(Math.PI * 0.5, Math.abs(turboAng)));
        const ironManHeadPitch = -(0.16 + 0.48 * sinTilt);
        targetHeadPitch = lerp(targetHeadPitch, ironManHeadPitch, turboPoseW);
      } else if (p.isJetpacking && !p.isRolling && !p.isProne && !p.isDead) {
        // Subtle acceleration-driven lean during regular jetpack flight (preserving independent head aim)
        const ax = Number.isFinite(p._flightAccelX) ? p._flightAccelX : 0;
        if (Math.abs(ax) > 0.02) {
          const accelLean = Math.max(-0.24, Math.min(0.24, ax * 0.14));
          targetWorldTorso = Math.max(-0.58, Math.min(0.58, targetWorldTorso + accelLean));
        }
      } else if (!isGrounded && !p.isRolling && !p.isProne && !p.isDead && (p.vy || 0) > 4.5) {
        // Natural dynamic body lean during long freefall (vy > 4.5)
        const fallBlend = Math.max(0, Math.min(1, ((p.vy || 0) - 4.5) / 11.5));
        const vxLean = Math.max(-0.22, Math.min(0.22, (p.vx || 0) * 0.032));
        const fallLean = (vxLean + 0.09 * currentFacingDir) * fallBlend;
        targetWorldTorso = Math.max(-0.42, Math.min(0.42, targetWorldTorso + fallLean));
      }

      pose.torsoTilt += (targetWorldTorso - pose.torsoTilt) * HEAD_AIM_CONFIG.TORSO_SMOOTH_RATE;
      pose.headPitch += (targetHeadPitch - pose.headPitch) * HEAD_AIM_CONFIG.HEAD_SMOOTH_RATE;
    }

    if (p.meleeTorsoTilt) {
      pose.torsoTilt += p.meleeTorsoTilt;
    }

    if (isStationaryZombieCorpse) {
      pose.isStationaryCorpse = true;
      pose._cachedCorpsePlantY = plantFloorY;
      pose._cachedCorpseCenterX = centerX;
      pose._cachedFacing = p.facing;
    } else {
      pose.isStationaryCorpse = false;
    }
  }

  let shoulderCounterTilt = 0;
  if (!p.isDead && !p.isRolling && speed > 0.08) {
    if (p.isProne) {
      shoulderCounterTilt = -Math.cos(p.crawlPhase || 0) * 0.08 * currentFacingDir;
    } else {
      let targetShoulderAmp = 0.05;
      if (p.gaitMode === 'SPRINT') targetShoulderAmp = 0.12;
      else if (p.gaitMode === 'JOG') targetShoulderAmp = 0.08;
      const strideAngle = (typeof p.stridePhase === 'number' && !isNaN(p.stridePhase)) ? p.stridePhase : (p.walkAnim || 0);
      shoulderCounterTilt = -Math.sin(strideAngle) * targetShoulderAmp * currentFacingDir;
    }
  }
  if (typeof pose.shoulderTilt !== 'number' || isNaN(pose.shoulderTilt)) pose.shoulderTilt = 0;
  pose.shoulderTilt += (shoulderCounterTilt - pose.shoulderTilt) * 0.20;
  if (typeof pose.shoulderTilt !== 'number' || isNaN(pose.shoulderTilt)) pose.shoulderTilt = 0;

  // Wymuszenie widocznego wyciagania rak, chwytu i wgryzienia zombie
  const isLivingStandingZombie = (p.isZombie && !p.isDead && !p.isCrawling && (p.riseTimer || 0) <= 0);
  const zReach = isLivingStandingZombie
    ? Math.max(0, Math.min(1, p.reachBlend || (p.isReaching ? 1 : 0)))
    : 0;

  const fLeanDir = (p.facing >= 0 ? 1 : -1);
  let targetFrontSwing = 1.48;
  let targetBackSwing  = 1.34;
  let targetFrontElbow = 0.28;
  let targetBackElbow  = 0.34;

  if (isLivingStandingZombie) {
    let zTorsoTilt = (0.08 + 0.20 * zReach) * fLeanDir;
    let zHeadPitch = 0.15;
    const clampedPitch = Math.max(-0.45, Math.min(0.45, p.reachAngle || 0));

    if (p.biteWindupTimer && p.biteWindupTimer > 0) {
      const windupDur = 0.30;
      const w = Math.max(0, Math.min(1, 1 - (p.biteWindupTimer / windupDur)));

      zTorsoTilt -= 0.06 * w * fLeanDir;
      zHeadPitch = 0.10 - 0.32 * w;

      targetFrontSwing = (1.50 + 0.24 * w) - clampedPitch;
      targetBackSwing  = (1.36 + 0.20 * w) - clampedPitch;
      targetFrontElbow = 0.24 - 0.10 * w;
      targetBackElbow  = 0.30 - 0.10 * w;
    } else if (p.attackAnim && p.attackAnim > 0) {
      const atkDur = 0.45;
      const u = Math.max(0, Math.min(1, 1 - (p.attackAnim / atkDur)));
      const biteSnap = u < 0.28 ? (u / 0.28) : (u < 0.72 ? 1.0 : Math.max(0, 1 - (u - 0.72) / 0.28));
      const gnawJitter = (p.lastBiteHit && u >= 0.25 && u <= 0.72) ? Math.sin(u * 38) * 0.09 : 0;

      if (p.lastBiteHit) {
        zTorsoTilt = (0.28 + 0.22 * biteSnap) * fLeanDir;
        zHeadPitch = 0.08 + 0.24 * biteSnap + gnawJitter;

        targetFrontSwing = 1.48;
        targetFrontElbow = 0.38;
        targetBackSwing  = 1.32;
        targetBackElbow  = 0.44;
      } else {
        zHeadPitch = 0.12 + 0.32 * biteSnap;
        zTorsoTilt += 0.18 * biteSnap * fLeanDir;
        targetFrontSwing = 1.54 - clampedPitch;
        targetBackSwing  = 1.46 - clampedPitch;
        targetFrontElbow = 0.22;
        targetBackElbow  = 0.26;
      }
    } else {
      const animTime = (p.walkAnim || 0) * 0.85 + (typeof performance !== 'undefined' ? performance.now() * 0.0022 : 0);
      targetFrontSwing = 1.48 - clampedPitch + Math.sin(animTime) * 0.11;
      targetBackSwing  = 1.34 - clampedPitch + Math.sin(animTime + Math.PI * 0.85) * 0.11;
      targetFrontElbow = 0.28 + Math.sin(animTime) * 0.08;
      targetBackElbow  = 0.34 + Math.sin(animTime + Math.PI * 0.85) * 0.08;
    }

    pose.torsoTilt = zTorsoTilt;
    pose.headPitch = zHeadPitch;
  }

  const cosTorsoT = Math.cos(pose.torsoTilt);
  const sinTorsoT = Math.sin(pose.torsoTilt);
  const idleChestLift = Number.isFinite(pose.idleChestLift) ? pose.idleChestLift : 0;

  const headTopX = hipX + ((36 + idleChestLift) * sinTorsoT);
  const headTopY = hipY - ((36 + idleChestLift) * cosTorsoT) + ((p.headBob || 0) * 0.75);
  if (p.head) {
    p.head.x = headTopX;
    p.head.y = headTopY;
  } else {
    p.head = { x: headTopX, y: headTopY };
  }
  if (!p.height) p.height = p.h || 70;
  if (!p.width) p.width = p.w || 24;

  const shOffsetHoriz = (-cosYaw * 0.35) - (sinYaw * 4.5);
  const lyRightSh = -19.5 - idleChestLift - (pose.shoulderTilt * 7.5 * cosYaw);
  const lyLeftSh = -19.5 - idleChestLift + (pose.shoulderTilt * 7.5 * cosYaw);

  let shRightX = hipX + (shOffsetHoriz * cosTorsoT - lyRightSh * sinTorsoT);
  let shRightY = hipY + (shOffsetHoriz * sinTorsoT + lyRightSh * cosTorsoT);

  const tacticalLeadSh = hasActiveWeapon ? (1.8 * cosYaw) : 0;
  let shLeftX = hipX + ((-shOffsetHoriz + tacticalLeadSh) * cosTorsoT - lyLeftSh * sinTorsoT);
  let shLeftY = hipY + ((-shOffsetHoriz + tacticalLeadSh) * sinTorsoT + lyLeftSh * cosTorsoT);

  if (!Number.isFinite(shRightX) || !Number.isFinite(shRightY)) {
    shRightX = hipX + (shOffsetHoriz * cosTorsoT - (-19.5 - idleChestLift) * sinTorsoT);
    shRightY = hipY + (shOffsetHoriz * sinTorsoT + (-19.5 - idleChestLift) * cosTorsoT);
  }
  if (!Number.isFinite(shLeftX) || !Number.isFinite(shLeftY)) {
    shLeftX = hipX + ((-shOffsetHoriz + tacticalLeadSh) * cosTorsoT - (-19.5 - idleChestLift) * sinTorsoT);
    shLeftY = hipY + ((-shOffsetHoriz + tacticalLeadSh) * sinTorsoT + (-19.5 - idleChestLift) * cosTorsoT);
  }

  const activeReach = (isLivingStandingZombie && ((p.biteWindupTimer && p.biteWindupTimer > 0) || (p.attackAnim && p.attackAnim > 0)))
    ? 1.0
    : zReach;

  const zArmExtra = (p.isZombie && !p.isDead && !p.isCrawling) ? (activeReach * 1.5) : 0;
  const effUpperArmLen = (p.upperArmLen || 14) + zArmExtra;
  const effForearmLen = (p.forearmLen || 13) + zArmExtra;

  // Celowanie ramionami bezposrednio w klatke/barki ofiary podczas fizycznego chwytu
  if (isLivingStandingZombie && p.attackAnim && p.attackAnim > 0 && p.lastBiteHit) {
    let grabTarget = p._grabTarget;
    if (!grabTarget && p.grabTargetId && typeof window !== 'undefined') {
      if (p.grabTargetId === 'player' && window.player) {
        grabTarget = window.player;
      } else if (Array.isArray(window.bots)) {
        for (let i = 0; i < window.bots.length; i++) {
          const b = window.bots[i];
          if (b && b.id === p.grabTargetId) {
            grabTarget = b;
            break;
          }
        }
      }
    }

    if (grabTarget) {
      const targetChestX = grabTarget.x + (grabTarget.w || 24) * 0.5 - fLeanDir * 3;
      const targetChestYFront = grabTarget.y + 18;
      const targetChestYBack  = grabTarget.y + 24;

      const shFrontX = isRightLimbForeground ? shRightX : shLeftX;
      const shFrontY = isRightLimbForeground ? shRightY : shLeftY;
      const shBackX  = isRightLimbForeground ? shLeftX : shRightX;
      const shBackY  = isRightLimbForeground ? shLeftY : shRightY;

      const relFrontX = (targetChestX - shFrontX) * currentFacingDir;
      const relFrontY = targetChestYFront - shFrontY;
      const relBackX  = (targetChestX - shBackX) * currentFacingDir;
      const relBackY  = targetChestYBack - shBackY;

      const ikFront = getArmAnglesForTarget(relFrontX, relFrontY, effUpperArmLen, effForearmLen, 1);
      const ikBack  = getArmAnglesForTarget(relBackX,  relBackY,  effUpperArmLen, effForearmLen, 1);

      if (ikFront && Number.isFinite(ikFront.swing) && Number.isFinite(ikFront.elbow)) {
        targetFrontSwing = ikFront.swing;
        targetFrontElbow = ikFront.elbow;
      } else {
        targetFrontSwing = 1.48;
        targetFrontElbow = 0.38;
      }

      if (ikBack && Number.isFinite(ikBack.swing) && Number.isFinite(ikBack.elbow)) {
        targetBackSwing = ikBack.swing;
        targetBackElbow = ikBack.elbow;
      } else {
        targetBackSwing = 1.32;
        targetBackElbow = 0.44;
      }
    } else {
      targetFrontSwing = 1.48;
      targetFrontElbow = 0.38;
      targetBackSwing  = 1.32;
      targetBackElbow  = 0.44;
    }
  }

  if (activeReach > 0.01) {
    if (isRightLimbForeground) {
      pose.armFrontSwing = lerp(pose.armFrontSwing, targetFrontSwing, activeReach);
      pose.armFrontElbow = lerp(pose.armFrontElbow, targetFrontElbow, activeReach);
      pose.armBackSwing  = lerp(pose.armBackSwing,  targetBackSwing,  activeReach);
      pose.armBackElbow  = lerp(pose.armBackElbow,  targetBackElbow,  activeReach);
    } else {
      pose.armBackSwing  = lerp(pose.armBackSwing,  targetFrontSwing, activeReach);
      pose.armBackElbow  = lerp(pose.armBackElbow,  targetFrontElbow, activeReach);
      pose.armFrontSwing = lerp(pose.armFrontSwing, targetBackSwing,  activeReach);
      pose.armFrontElbow = lerp(pose.armFrontElbow, targetBackElbow,  activeReach);
    }
  }

  _jointsOut.shRightX = shRightX;
  _jointsOut.shRightY = shRightY;
  _jointsOut.shLeftX = shLeftX;
  _jointsOut.shLeftY = shLeftY;
  _jointsOut.effUpperArmLen = effUpperArmLen;
  _jointsOut.effForearmLen = effForearmLen;
  return _jointsOut;
}
