// =========================================================================
// PLAYER/RENDERER/POSETARGETS.JS - DOCELOWE POZY KONCZYN, IK BRONI I RZUTU
// =========================================================================

import { getArmAnglesForTarget, lerp, lerpAngle } from '../ik.js';
import { getBlendedFootTrajectory } from '../locomotion.js';
import { getSpartanKickTargets, getProneIKTargets } from '../actions.js';
import { getRollPoseTransform } from '../roll.js';
import { getRagdollRenderPose } from '../death.js';
import { getTurboBodyRotation } from '../turboFlight.js';
import { getWeaponHoldTransform } from '../../weapons.js';

// Statyczne bufory zwracane synchronicznie bez alokacji w petli 60 FPS
const _rollWeaponHold = {
  pivotX: 0,
  pivotY: 0,
  angle: 0,
  charFacing: 1,
  weight: 0,
  boltOffset: 0,
  isMagInGun: true,
  heldMag: null,
  rightHandTarget: { x: 0, y: 0 },
  leftHandTarget: { x: 0, y: 0 }
};

const _turboWeaponHold = {
  pivotX: 0,
  pivotY: 0,
  angle: 0,
  charFacing: 1,
  weight: 0,
  boltOffset: 0,
  isMagInGun: true,
  heldMag: null,
  rightHandTarget: { x: 0, y: 0 },
  leftHandTarget: { x: 0, y: 0 }
};

const _idleWeaponHold = {
  pivotX: 0,
  pivotY: 0,
  angle: 0,
  charFacing: 1,
  weight: 0,
  boltOffset: 0,
  isMagInGun: true,
  heldMag: null,
  rightShoulderX: 0,
  rightShoulderY: 0,
  shoulderPocketX: 0,
  shoulderPocketY: 0,
  aimX: 0,
  aimY: 0,
  kickback: 0,
  muzzleRise: 0,
  barrelLen: 0,
  rightHandTarget: { x: 0, y: 0 },
  leftHandTarget: { x: 0, y: 0 }
};

export const IDLE_BREATH_CONFIG = Object.freeze({
  BREATH_PERIOD_SEC: 3.25,          // spokojny oddech klatki piersiowej (~3.0-3.5 s)
  WEAPON_PHASE_LAG_RAD: 0.50,       // opoznienie fazowe ciezaru broni (~0.4-0.6 rad)
  HEAD_SCAN_PERIOD_SEC: 6.7,        // asynchroniczny cykl czujnosci glowy (~5.5-7.5 s)
  BLINK_PERIOD_SEC: 4.6,            // subtelne mrugniecie co kilka sekund
  BLINK_DURATION_SEC: 0.14,
  PELVIS_BASE_OFFSET_Y: 0.76,       // efektywne pelvisY ~ -11.04 bez ruszania p.pelvisY i hitboxow
  PELVIS_BREATH_AMP_Y: 0.03,        // praca miednicy <= 0.06 px (kolana <= 0.3 px)
  CHEST_LIFT_AMP_Y: 0.65,           // unoszenie/opadanie barkow i klatki (~1.36 px z miednica)
  TORSO_BASE_LEAN_RAD: 0.042,       // subtelny przechył bojowy tulowia w przod (+0.035..0.05 rad)
  TORSO_TILT_AMP_RAD: 0.018,        // subtelna praca torsoTilt wokol bazowego przechyłu
  WEAPON_HEAVE_AMP_Y: 0.72,         // pionowa praca ciezaru broni
  WEAPON_SWAY_AMP_X: 0.24,
  WEAPON_PITCH_AMP_RAD: 0.020,      // mikrorotacja lufy (~0.015-0.025 rad)
  HEAD_PITCH_AMP_RAD: 0.0155,       // subtelny mikroruch glowy (< 1 deg)
  LEAD_FOOT_REST_X: 9.5,            // lewa / dalsza noga wykroczna (facing > 0)
  LEAD_FOOT_BRACE_X: 13.5,
  REAR_FOOT_REST_X: -11.5,          // prawa / blizsza noga zakroczna, wyprostowana podpora (facing > 0)
  REAR_FOOT_BRACE_X: -13.5
});

const _TWO_PI = Math.PI * 2;
const _BREATH_OMEGA = _TWO_PI / IDLE_BREATH_CONFIG.BREATH_PERIOD_SEC;
const _HEAD_OMEGA = _TWO_PI / IDLE_BREATH_CONFIG.HEAD_SCAN_PERIOD_SEC;

const _idleMotionOut = {
  weight: 0,
  pelvisOffsetY: 0,
  chestLiftY: 0,
  torsoTilt: 0,
  weaponX: 0,
  weaponY: 0,
  weaponPitch: 0,
  headPitch: 0,
  eyeLookX: 0,
  eyeLookY: 0,
  blink: 0,
  armBreathSwing: 0,
  armBreathElbow: 0
};

/**
 * Wylicza bezalokacyjny, asynchroniczny mikroruch taktycznego IDLE (oddech klatki,
 * opozniony w fazie ciezar broni, wolniejszy mikroruch glowy i oczu).
 * Stopy pozostaja zakotwiczone na podlozu (zero zmiany footY).
 */
export function computeIdleMotion(p, isGrounded, speed, out = _idleMotionOut) {
  const isStandingIdle = !!(
    p &&
    !p.isDead &&
    !p.isZombie &&
    !p.isRolling &&
    !p.isProne &&
    !p.isCrouching &&
    isGrounded &&
    !p.isJumping &&
    !(p.staggerTimer > 0) &&
    !p.isJumpCharging &&
    !(p.kickMode === 'SPARTAN' && p.kickState !== 'IDLE') &&
    !p.isGroundSlamming &&
    !(p.throwAnim && p.throwAnim.active) &&
    !((p.turboIntensity || 0) > 0.05) &&
    p.gaitMode === 'IDLE' &&
    speed < 0.2
  );

  if (!isStandingIdle) {
    out.weight = 0;
    out.pelvisOffsetY = 0;
    out.chestLiftY = 0;
    out.torsoTilt = 0;
    out.weaponX = 0;
    out.weaponY = 0;
    out.weaponPitch = 0;
    out.headPitch = 0;
    out.eyeLookX = 0;
    out.eyeLookY = 0;
    out.blink = 0;
    out.armBreathSwing = 0;
    out.armBreathElbow = 0;
    return out;
  }

  const tSec = (typeof p.idleTime === 'number' && Number.isFinite(p.idleTime))
    ? p.idleTime
    : (typeof performance !== 'undefined' ? performance.now() * 0.001 : 0);
  const braceW = Math.max(0, Math.min(1, p.shootPoseWeight || 0));
  const aimDamp = 1.0 - braceW * 0.55;
  const leanScale = 1.0 - braceW * 0.75;

  const bPhase = tSec * _BREATH_OMEGA;
  const breath = (Math.sin(bPhase) + 0.12 * Math.sin(bPhase * 2 - 0.5)) / 1.12;

  const wPhase = bPhase - IDLE_BREATH_CONFIG.WEAPON_PHASE_LAG_RAD;
  const wepBreath = (Math.sin(wPhase) + 0.10 * Math.sin(wPhase * 2 - 0.5)) / 1.10;

  const hPhase = tSec * _HEAD_OMEGA;
  const headScan = Math.sin(hPhase + 0.7) * 0.72 + Math.sin(hPhase * 0.53 + 2.1) * 0.28;

  const blinkPeriod = IDLE_BREATH_CONFIG.BLINK_PERIOD_SEC;
  const blinkDur = IDLE_BREATH_CONFIG.BLINK_DURATION_SEC;
  let blinkPhase = (tSec + 1.35) % blinkPeriod;
  if (blinkPhase < 0) blinkPhase += blinkPeriod;
  const blink = blinkPhase < blinkDur ? Math.sin((blinkPhase / blinkDur) * Math.PI) : 0;

  out.weight = 1;
  out.pelvisOffsetY = (IDLE_BREATH_CONFIG.PELVIS_BASE_OFFSET_Y * (1 - braceW)) - breath * IDLE_BREATH_CONFIG.PELVIS_BREATH_AMP_Y;
  out.chestLiftY = breath * IDLE_BREATH_CONFIG.CHEST_LIFT_AMP_Y;
  out.torsoTilt = (IDLE_BREATH_CONFIG.TORSO_BASE_LEAN_RAD * leanScale) - (breath * IDLE_BREATH_CONFIG.TORSO_TILT_AMP_RAD * aimDamp);
  out.weaponX = wepBreath * IDLE_BREATH_CONFIG.WEAPON_SWAY_AMP_X * aimDamp;
  out.weaponY = -wepBreath * IDLE_BREATH_CONFIG.WEAPON_HEAVE_AMP_Y * aimDamp;
  out.weaponPitch = wepBreath * IDLE_BREATH_CONFIG.WEAPON_PITCH_AMP_RAD * aimDamp;
  out.headPitch = headScan * IDLE_BREATH_CONFIG.HEAD_PITCH_AMP_RAD;
  out.eyeLookX = Math.cos(hPhase * 1.15) * 0.14;
  out.eyeLookY = headScan * 0.16;
  out.blink = blink;
  out.armBreathSwing = wepBreath * 0.024;
  out.armBreathElbow = -wepBreath * 0.018;
  return out;
}

const _poseOut = {
  footFrontX: 0,
  footFrontY: 0,
  footFrontAnkle: 0,
  footFrontToeBend: 0,
  footFrontSwingFactor: 0,
  footBackX: 0,
  footBackY: 0,
  footBackAnkle: 0,
  footBackToeBend: 0,
  footBackSwingFactor: 0,
  frontSwing: 0.05,
  frontElbow: 0.32,
  backSwing: -0.03,
  backElbow: 0.26,
  hipX: 0,
  hipY: 0,
  hasActiveWeapon: false,
  weaponHold: null,
  idleWeight: 0,
  idleChestLiftY: 0,
  idleTorsoTilt: 0,
  idleHeadPitch: 0,
  idleEyeLookX: 0,
  idleEyeLookY: 0,
  idleBlink: 0
};

function getCrouchWorldSlopeTan(p) {
  if (!p) return 0;
  let tanSlope = 0;
  if (Number.isFinite(p.groundSlope)) {
    tanSlope = p.groundSlope;
  } else if (Number.isFinite(p.groundSlopeAngle)) {
    tanSlope = Math.tan(p.groundSlopeAngle);
  }
  return Math.max(-0.72, Math.min(0.72, tanSlope));
}

/**
 * Oblicza surowe docelowe wspolrzedne stop, katy ramion oraz kinematyke broni i rzutu.
 * Zapisuje wynik do wspoldzielonego bufora _poseOut (zero alokacji na klatke).
 */
export function resolveBasePoseTargets(
  p, centerX, hipX, hipY, floorY, plantFloorY, standingY, speed, isGrounded,
  currentFacingDir, isRightLimbForeground, cosYaw, sinYaw, isArmedThrowableIdle
) {
  let rawFootBackTargetX, rawFootBackTargetY, rawFootBackAnkle;
  let rawFootFrontTargetX, rawFootFrontTargetY, rawFootFrontAnkle;
  let rawFootFrontToeBend = 0;
  let rawFootBackToeBend = 0;
  let rawFootFrontSwingFactor = 0;
  let rawFootBackSwingFactor = 0;
  let rawFrontSwing = 0.05, rawFrontElbow = 0.32;
  let rawBackSwing = -0.03, rawBackElbow = 0.26;
  const idle = computeIdleMotion(p, isGrounded, speed);

  if (p.isDead) {
    if (p.isZombie) {
      const fDir = (p.facing >= 0 ? 1 : -1);
      const twitchOffset = (p.twitch || 0);
      hipX = centerX;
      hipY = plantFloorY - 5 + twitchOffset;
      p.torsoTilt = 1.52 * fDir;
      p.headPitch = 0.2;

      rawFootFrontTargetX = hipX - 22 * fDir;
      rawFootFrontTargetY = plantFloorY - 2;
      rawFootFrontAnkle = 0.3 * fDir;

      rawFootBackTargetX = hipX - 28 * fDir;
      rawFootBackTargetY = plantFloorY - 2;
      rawFootBackAnkle = 0.2 * fDir;

      rawFrontSwing = 0.4;
      rawFrontElbow = 0.15;
      rawBackSwing = 0.2;
      rawBackElbow = 0.15;
    } else {
      const ragPose = getRagdollRenderPose(p, standingY);
      hipX = ragPose.hipX;
      hipY = ragPose.hipY;
      p.torsoTilt = ragPose.torsoTilt;
      p.headPitch = ragPose.headPitch;

      rawFootFrontTargetX = ragPose.footFrontX;
      rawFootFrontTargetY = ragPose.footFrontY;
      rawFootFrontAnkle = ragPose.footFrontAnkle;

      rawFootBackTargetX = ragPose.footBackX;
      rawFootBackTargetY = ragPose.footBackY;
      rawFootBackAnkle = ragPose.footBackAnkle;

      rawFrontSwing = ragPose.armFrontSwing;
      rawFrontElbow = ragPose.armFrontElbow;
      rawBackSwing = ragPose.armBackSwing;
      rawBackElbow = ragPose.armBackElbow;
    }
  } else if (p.isZombie && p.riseTimer > 0) {
    const progress = Math.max(0, Math.min(1, 1 - (p.riseTimer / 1.4)));
    const fDir = (p.facing >= 0 ? 1 : -1);
    const riseTilt = (1 - progress) * 1.52 * fDir + progress * (0.22 * fDir);
    hipX = centerX;
    hipY = (plantFloorY - 5) * (1 - progress) + (plantFloorY - 48.3) * progress;
    p.torsoTilt = riseTilt;
    p.headPitch = 0.3 * (1 - progress) + 0.15 * progress;

    rawFootFrontTargetX = hipX + (progress * 4 - (1 - progress) * 20) * fDir;
    rawFootFrontTargetY = plantFloorY;
    rawFootFrontAnkle = 0;

    rawFootBackTargetX = hipX + (progress * (-6) - (1 - progress) * 26) * fDir;
    rawFootBackTargetY = plantFloorY;
    rawFootBackAnkle = 0;

    rawFrontSwing = (1 - progress) * 0.65 + progress * 0.22;
    rawFrontElbow = (1 - progress) * 0.20 + progress * 0.36;
    rawBackSwing = (1 - progress) * 0.45 + progress * 0.12;
    rawBackElbow = (1 - progress) * 0.20 + progress * 0.32;
  } else if (p.isZombie && p.isCrawling && !p.isDead) {
    const fDir = (p.facing >= 0 ? 1 : -1);
    const crawlPhase = p.crawlPhase || 0;

    p.torsoTilt = (1.32 + Math.sin(crawlPhase * 2) * 0.035) * fDir;
    p.headPitch = -0.32 + Math.sin(crawlPhase) * 0.05;

    hipX = centerX - 8 * fDir;
    hipY = plantFloorY - 3.5;

    rawFootFrontTargetX = hipX - 22 * fDir;
    rawFootFrontTargetY = plantFloorY - 1;
    rawFootFrontAnkle = 0.25 * fDir;

    rawFootBackTargetX = hipX - 26 * fDir;
    rawFootBackTargetY = plantFloorY - 1;
    rawFootBackAnkle = 0.20 * fDir;

    const armCycleFront = Math.sin(crawlPhase);
    const armCycleBack = Math.sin(crawlPhase + Math.PI);

    rawFrontSwing = 1.35 + armCycleFront * 0.45;
    rawFrontElbow = 0.35 + Math.max(0, -armCycleFront) * 0.40;

    rawBackSwing = 1.35 + armCycleBack * 0.45;
    rawBackElbow = 0.35 + Math.max(0, -armCycleBack) * 0.40;
  } else if (p.isZombie) {
    const fDir = (p.facing >= 0 ? 1 : -1);
    p.torsoTilt = 0.08 * fDir;
    p.headPitch = 0.15;
    const walkAnim = p.walkAnim || 0;
    const isMoving = speed > 0.4;
    const stride = Math.sin(walkAnim) * 13;
    const lift = Math.max(0, Math.cos(walkAnim)) * 7;

    rawFootFrontTargetX = hipX + (isMoving ? stride : 4) * fDir;
    rawFootFrontTargetY = plantFloorY - (isMoving && stride > 0 ? lift : 0);
    rawFootFrontAnkle = (isMoving && stride > 0 ? 0.25 * fDir : 0);

    rawFootBackTargetX = hipX - (isMoving ? stride : 6) * fDir;
    rawFootBackTargetY = plantFloorY - (isMoving && stride < 0 ? lift : 0);
    rawFootBackAnkle = (isMoving && stride < 0 ? 0.25 * fDir : 0);

    const walkSwing = isMoving ? Math.sin(walkAnim) * 0.32 : Math.sin((typeof performance !== 'undefined' ? performance.now() * 0.003 : 0)) * 0.06;
    rawFrontSwing = 0.08 + walkSwing;
    rawFrontElbow = 0.36 + Math.max(0, walkSwing) * 0.18;
    rawBackSwing  = -0.05 - walkSwing;
    rawBackElbow  = 0.32 + Math.max(0, -walkSwing) * 0.18;
  } else if (p.staggerTimer > 0) {
    rawFootFrontTargetX = hipX + (28 * p.facing);
    rawFootFrontTargetY = floorY - 2;
    rawFootFrontAnkle = 0.10 * p.facing;

    rawFootBackTargetX = hipX + (22 * p.facing);
    rawFootBackTargetY = floorY - 3;
    rawFootBackAnkle = 0.20 * p.facing;

    rawFrontSwing = -1.25;
    rawFrontElbow = 0.85;
    rawBackSwing = -1.50;
    rawBackElbow = 0.20;
  } else if (p.isGroundSlamming) {
    rawFootFrontTargetX = hipX + 6 * p.facing;
    rawFootFrontTargetY = hipY + 54;
    rawFootFrontAnkle = 0.35 * p.facing;

    rawFootBackTargetX = hipX - 6 * p.facing;
    rawFootBackTargetY = hipY + 52;
    rawFootBackAnkle = 0.30 * p.facing;

    rawFrontSwing = -0.75;
    rawFrontElbow = 0.95;
    rawBackSwing = 0.65;
    rawBackElbow = 0.85;
  } else if (p.kickMode === 'SPARTAN' && p.kickState !== 'IDLE') {
    const targets = getSpartanKickTargets(p.spartanTimer || 0, p.spartanDuration || 22, hipX, hipY, p.facing, plantFloorY);
    const isFrontKicking = (p.kickLeg === 'front');

    if (isFrontKicking) {
      rawFootFrontTargetX = targets.kicking.x;
      rawFootFrontTargetY = targets.kicking.y;
      rawFootFrontAnkle = targets.kicking.ankle;

      rawFootBackTargetX = targets.support.x;
      rawFootBackTargetY = targets.support.y;
      rawFootBackAnkle = targets.support.ankle;
    } else {
      rawFootBackTargetX = targets.kicking.x;
      rawFootBackTargetY = targets.kicking.y;
      rawFootBackAnkle = targets.kicking.ankle;

      rawFootFrontTargetX = targets.support.x;
      rawFootFrontTargetY = targets.support.y;
      rawFootFrontAnkle = targets.support.ankle;
    }

    const t = p.spartanTimer || 0;
    if (t <= 4) {
      rawFrontSwing = -0.35;
      rawFrontElbow = 1.10;
      rawBackSwing = 0.40;
      rawBackElbow = 0.80;
    } else if (t <= 15) {
      rawFrontSwing = -0.75;
      rawFrontElbow = 0.50;
      rawBackSwing = -0.80;
      rawBackElbow = 0.60;
    } else {
      const w = Math.min(1.0, (t - 15) / 7);
      rawFrontSwing = lerp(-0.75, 0.0, w);
      rawFrontElbow = lerp(0.50, 0.35, w);
      rawBackSwing = lerp(-0.80, 0.0, w);
      rawBackElbow = lerp(0.60, 0.30, w);
    }
  } else if (p.isRolling) {
    const rollPose = getRollPoseTransform(p);
    const fDir = rollPose.dir;
    const tuck = rollPose.legTuck;
    p.torsoTilt = rollPose.torsoCurl * fDir;
    p.headPitch = rollPose.headTuckPitch;

    // 2-etapowa poza przewrotu: 'DIVE' (faza 1) to czysty szczupak w locie bez clampu do ziemi,
    // a 'ROLL' (fazy 4-5) rozwija przednia stope na floorY w niski wykrok
    const isDiveStage = (rollPose.stage === 'DIVE');
    const allowFrontClamp = !isDiveStage && (rollPose.phase === 4 || rollPose.phase === 5) && !p._rollDiveAirborne;
    const allowBackClamp = !isDiveStage && (rollPose.phase === 5) && !p._rollDiveAirborne;
    const frontGroundClampY = allowFrontClamp ? Math.min(plantFloorY, hipY + rollPose.frontFootOffsetY) : (hipY + rollPose.frontFootOffsetY);
    const backGroundClampY = allowBackClamp ? Math.min(plantFloorY, hipY + rollPose.backFootOffsetY) : (hipY + rollPose.backFootOffsetY);

    rawFootFrontTargetX = hipX + rollPose.frontFootOffsetX;
    rawFootFrontTargetY = frontGroundClampY;
    // W DIVE lekko obciagniete stopy (plantarflexja) wzdluz piszczeli, bez sterczenia do gory
    rawFootFrontAnkle = (isDiveStage ? 0.46 : lerp(0.06, 0.34, tuck)) * fDir;
    rawFootFrontToeBend = 0;

    rawFootBackTargetX = hipX + rollPose.backFootOffsetX;
    rawFootBackTargetY = backGroundClampY;
    rawFootBackAnkle = (isDiveStage ? 0.56 : lerp(0.04, 0.38, tuck)) * fDir;
    rawFootBackToeBend = 0;

    // Zlozone ramiona przy zebrach (baza przed ewentualnym docisnieciem broni)
    rawFrontSwing = lerp(0.22, 0.92, tuck);
    rawFrontElbow = lerp(0.55, 1.52, tuck);
    rawBackSwing = lerp(-0.08, 0.72, tuck);
    rawBackElbow = lerp(0.48, 1.42, tuck);
  } else if (p.isProne) {
    const isCrawling = speed > 0.08;
    const crawlP = p.crawlPhase || 0;
    const proneTargets = getProneIKTargets(crawlP, isCrawling, hipX, plantFloorY, p.facing);

    rawFootFrontTargetX = proneTargets.front.x;
    rawFootFrontTargetY = proneTargets.front.y;
    rawFootFrontAnkle = proneTargets.front.ankle;

    rawFootBackTargetX = proneTargets.back.x;
    rawFootBackTargetY = proneTargets.back.y;
    rawFootBackAnkle = proneTargets.back.ankle;

    rawFrontSwing = proneTargets.frontArm.swing;
    rawFrontElbow = proneTargets.frontArm.elbow;
    rawBackSwing = proneTargets.backArm.swing;
    rawBackElbow = proneTargets.backArm.elbow;
  } else if (isGrounded && p.isJumpCharging && speed < 0.8) {
    rawFootFrontTargetX = hipX + (4 * p.facing);
    rawFootFrontTargetY = plantFloorY;
    rawFootFrontAnkle = 0.08 * p.facing;

    rawFootBackTargetX = hipX - (4 * p.facing);
    rawFootBackTargetY = plantFloorY;
    rawFootBackAnkle = -0.08 * p.facing;

    rawFrontSwing = -0.55 * p.jumpChargePower;
    rawFrontElbow = 0.85 + 0.35 * p.jumpChargePower;
    rawBackSwing = -0.65 * p.jumpChargePower;
    rawBackElbow = 0.85 + 0.35 * p.jumpChargePower;
  } else if (p.isJumping || !isGrounded || Math.abs(p.vy) > 1.2 || p.vy > 100) {
    if (p.jumpTakeoffTimer > 0) {
      const maxLegReach = (p.thighLen || 25) + (p.shinLen || 24) + 7.5;
      const launchFloor = (p.jumpLaunchFloorY !== undefined && p.jumpLaunchFloorY > 0)
        ? (p.jumpLaunchFloorY - 3.5)
        : plantFloorY;
      const contactY = Math.min(launchFloor, hipY + maxLegReach);
      const isExtended = (hipY + maxLegReach) <= launchFloor;
      const isStandstill = (p.jumpLaunchSpeed !== undefined ? p.jumpLaunchSpeed : speed) <= 0.8;

      if (isStandstill) {
        rawFootFrontTargetX = hipX + (4.0 * p.facing);
        rawFootFrontTargetY = contactY;
        rawFootFrontAnkle = (isExtended ? 0.45 : 0.65) * p.facing;

        rawFootBackTargetX = hipX - (4.0 * p.facing);
        rawFootBackTargetY = contactY;
        rawFootBackAnkle = (isExtended ? 0.40 : 0.60) * p.facing;

        rawFrontSwing = -0.58;
        rawFrontElbow = 0.70;
        rawBackSwing = -0.58;
        rawBackElbow = 0.70;
      } else {
        rawFootBackTargetX = hipX - (16.0 * p.facing);
        rawFootBackTargetY = contactY;
        rawFootBackAnkle = -0.58 * p.facing;

        const maxTakeoff = p.jumpTakeoffMax || 8;
        const uTakeoff = 1.0 - (p.jumpTakeoffTimer / maxTakeoff);
        const leadProg = Math.sin(uTakeoff * Math.PI * 0.5);

        rawFootFrontTargetX = hipX + (14.0 + leadProg * 8.0) * p.facing;
        rawFootFrontTargetY = hipY + lerp(22.0, 11.0, leadProg);
        rawFootFrontAnkle = 0.38 * p.facing;

        rawFrontSwing = -0.72;
        rawFrontElbow = 0.80;
        rawBackSwing = 0.60;
        rawBackElbow = 0.60;
      }
    } else {
      const vyVal = (typeof p.vy === 'number' && p.vy < 90) ? p.vy : 1.0;
      const vxVal = Number.isFinite(p.vx) ? p.vx : 0;
      const axVal = Number.isFinite(p._flightAccelX) ? p._flightAccelX : 0;
      const ayVal = Number.isFinite(p._flightAccelY) ? p._flightAccelY : 0;
      const rawRise = Math.max(0, Math.min(1, (-vyVal + 0.6) / 4.2));
      const rf = p.raptorFlight;
      const isJuking = !!(rf && rf.jukeTimer > 0);
      const isIgniting = !!(rf && rf.ignitionTimer > 0);
      const isBraking = !!(rf && rf.isBraking);
      const turboInt = (!p.isRolling && !p.isDead && typeof p.turboIntensity === 'number' && p.turboIntensity > 0)
        ? Math.min(1, p.turboIntensity)
        : 0;
      const turboRot = (!p.isRolling && !p.isDead && !p.isProne) ? getTurboBodyRotation(p) : 0;
      const turboRotW = Math.min(1, Math.abs(turboRot) / 0.48);
      const turboPoseW = Math.max(turboInt, turboRotW * 0.65);
      const isTurbo = turboInt > 0.05;
      const isFlight = !!p.isJetpacking || isJuking || isTurbo;
      const riseBlend = isFlight ? Math.max(0.28, rawRise * 0.85) : rawRise;
      const curTilt = (p.pose && typeof p.pose.torsoTilt === 'number') ? p.pose.torsoTilt : (p.torsoTilt || 0);
      const maxTrail = isJuking ? 22.0 : (isFlight ? 17.5 : 5.5);
      const rawTrail = vxVal * (isFlight ? 1.55 : 0.55);
      let flightTrailX = -Math.sin(curTilt) * 18.0 - Math.max(-maxTrail, Math.min(maxTrail, rawTrail));
      if (isBraking) {
        flightTrailX += Math.sign(vxVal || p.facing || 1) * 8.5;
      }
      // Acceleration pendulum drag in normal flight: torso leads while legs swing with inertia
      const accelTrailX = isFlight ? -Math.max(-10.5, Math.min(10.5, axVal * 5.2)) : 0;
      const frontTrailX = flightTrailX * (isFlight ? 0.85 : 1.0) + accelTrailX * 0.72;
      const backTrailX = flightTrailX * (isFlight ? 1.16 : 1.0) + accelTrailX * 1.18;
      const burstTuck = (isFlight && ayVal < -0.25) ? Math.min(5.5, (-ayVal - 0.25) * 4.5) : 0;
      const igniteTuck = isFlight && (isIgniting || vyVal < -2.5) ? ((isIgniting ? 8.5 : 5.5) + burstTuck) : burstTuck;

      rawFootFrontTargetX = hipX + lerp(3, 10, riseBlend) * p.facing + frontTrailX;
      rawFootFrontTargetY = hipY + lerp(44.5, 26.0, riseBlend) - igniteTuck;
      rawFootFrontAnkle = lerp(0.15, 0.22, riseBlend) * p.facing + curTilt * 0.35 - accelTrailX * 0.022;

      rawFootBackTargetX = hipX + lerp(-3, -7, riseBlend) * p.facing + backTrailX;
      rawFootBackTargetY = hipY + lerp(45.0, 34.5, riseBlend) - igniteTuck * 0.42;
      rawFootBackAnkle = lerp(0.08, -0.12, riseBlend) * p.facing + curTilt * 0.35 - accelTrailX * 0.028;

      rawFrontSwing = lerp(-0.15, -0.35, riseBlend);
      rawFrontElbow = lerp(0.45, 0.75, riseBlend);
      rawBackSwing = lerp(0.15, 0.35, riseBlend);
      rawBackElbow = lerp(0.45, 0.65, riseBlend);

      // Alive long freefall silhouette (vy > 4.5 -> 16+): asymmetric landing-ready knees, air-rush flutter & balance arms
      if (!isFlight && turboPoseW < 0.15 && vyVal > 4.5) {
        const fallBlend = Math.max(0, Math.min(1, (vyVal - 4.5) / 11.5));
        const fDir = currentFacingDir;
        const fallDriftX = -Math.max(-8.0, Math.min(8.0, vxVal * 0.75)) * fallBlend;
        const flutterAmp = vyVal > 11.0 ? Math.min(1.0, (vyVal - 11.0) / 8.0) * 1.9 : 0;
        const flutterPhase = (typeof performance !== 'undefined' ? performance.now() * 0.022 : 0) + (p.animTimer || 0);
        const fFlutterX = flutterAmp > 0 ? Math.sin(flutterPhase) * flutterAmp : 0;
        const bFlutterX = flutterAmp > 0 ? Math.sin(flutterPhase + 1.7) * flutterAmp * 1.15 : 0;
        const fFlutterY = flutterAmp > 0 ? Math.cos(flutterPhase * 1.15) * flutterAmp * 0.65 : 0;
        const bFlutterY = flutterAmp > 0 ? Math.cos(flutterPhase * 1.15 + 1.9) * flutterAmp * 0.7 : 0;

        rawFootFrontTargetX = lerp(rawFootFrontTargetX, hipX + 12.5 * fDir + fallDriftX + fFlutterX, fallBlend);
        rawFootFrontTargetY = lerp(rawFootFrontTargetY, hipY + 31.5 + fFlutterY, fallBlend);
        rawFootFrontAnkle = lerp(rawFootFrontAnkle, 0.12 * fDir, fallBlend);

        rawFootBackTargetX = lerp(rawFootBackTargetX, hipX - 10.5 * fDir + fallDriftX + bFlutterX, fallBlend);
        rawFootBackTargetY = lerp(rawFootBackTargetY, hipY + 47.0 + bFlutterY, fallBlend);
        rawFootBackAnkle = lerp(rawFootBackAnkle, 0.42 * fDir, fallBlend);

        rawFrontSwing = lerp(rawFrontSwing, -0.52, fallBlend);
        rawFrontElbow = lerp(rawFrontElbow, 0.62, fallBlend);
        rawBackSwing = lerp(rawBackSwing, 0.48, fallBlend);
        rawBackElbow = lerp(rawBackElbow, 0.58, fallBlend);
      }

      if (turboPoseW > 0.05) {
        // Aerodynamic Iron Man legs with angular-drag whip and G-load knee compression
        const fDir = currentFacingDir;
        const angVel = Number.isFinite(p.turboBodyAngVel) ? p.turboBodyAngVel : 0;
        const cosR = Math.cos(-turboRot);
        const sinR = Math.sin(-turboRot);
        const localAx = axVal * cosR - ayVal * sinR;
        const localAy = axVal * sinR + ayVal * cosR;

        const rawWhip = Math.max(-0.38, Math.min(0.38, angVel * 1.45 - localAx * 0.055));
        const prevWhip = Number.isFinite(p._turboLegWhip) ? p._turboLegWhip : 0;
        const whip = prevWhip + (rawWhip - prevWhip) * 0.36;
        p._turboLegWhip = whip;

        const gLoad = Math.min(1, Math.abs(angVel) * 4.5 + Math.abs(localAx) * 0.16);
        const baseFrontDx = 4.0 * fDir;
        const baseFrontDy = 48.8 - gLoad * 7.2;
        const baseBackDx = -2.5 * fDir;
        const baseBackDy = 46.8 - gLoad * 2.4;

        const fWhipAng = whip * 0.85;
        const bWhipAng = whip * 1.25;
        const cosFW = Math.cos(fWhipAng);
        const sinFW = Math.sin(fWhipAng);
        const cosBW = Math.cos(bWhipAng);
        const sinBW = Math.sin(bWhipAng);

        const imFrontX = hipX + (baseFrontDx * cosFW - baseFrontDy * sinFW);
        const imFrontY = hipY + (baseFrontDx * sinFW + baseFrontDy * cosFW);
        const imBackX = hipX + (baseBackDx * cosBW - baseBackDy * sinBW);
        const imBackY = hipY + (baseBackDx * sinBW + baseBackDy * cosBW);

        rawFootFrontTargetX = lerp(rawFootFrontTargetX, imFrontX, turboPoseW);
        rawFootFrontTargetY = lerp(rawFootFrontTargetY, imFrontY, turboPoseW);
        rawFootFrontAnkle = lerp(rawFootFrontAnkle, (0.62 * fDir) - fWhipAng * 0.38, turboPoseW);
        rawFootFrontToeBend = 0;

        rawFootBackTargetX = lerp(rawFootBackTargetX, imBackX, turboPoseW);
        rawFootBackTargetY = lerp(rawFootBackTargetY, imBackY, turboPoseW);
        rawFootBackAnkle = lerp(rawFootBackAnkle, (0.68 * fDir) - bWhipAng * 0.45, turboPoseW);
        rawFootBackToeBend = 0;

        // Sleek swept arms during thrust, slightly opened for balance on exit or deceleration
        const thrustTuck = Math.max(0, Math.min(1, (-localAy - 0.15) * 0.65));
        const exitOpen = Math.max(0, 1 - turboInt);
        const armFSwing = lerp(-0.26 - thrustTuck * 0.10, -0.14, exitOpen);
        const armBSwing = lerp(-0.34 - thrustTuck * 0.10, -0.20, exitOpen);
        const armFElbow = lerp(0.28 + gLoad * 0.10, 0.38, exitOpen);
        const armBElbow = lerp(0.22 + gLoad * 0.10, 0.34, exitOpen);

        rawFrontSwing = lerp(rawFrontSwing, armFSwing, turboPoseW);
        rawFrontElbow = lerp(rawFrontElbow, armFElbow, turboPoseW);
        rawBackSwing = lerp(rawBackSwing, armBSwing, turboPoseW);
        rawBackElbow = lerp(rawBackElbow, armBElbow, turboPoseW);
      } else if (p._turboLegWhip) {
        p._turboLegWhip *= 0.72;
        if (Math.abs(p._turboLegWhip) < 0.004) p._turboLegWhip = 0;
      }
    }
  } else if (p.gaitMode === 'CROUCH') {
    const braceW = (p.shootPoseWeight || 0);
    const slopeTan = getCrouchWorldSlopeTan(p);
    const frontDx = lerp(8, 13, braceW) * p.facing;
    const backDx = -lerp(9, 14, braceW) * p.facing;
    const frontSlopeY = Math.max(-9, Math.min(9, frontDx * slopeTan));
    const backSlopeY = Math.max(-9, Math.min(9, backDx * slopeTan));

    // Przednia stopa oparta stabilnie i plasko na ziemi/zboczu, przejmuje ciezar ciala
    rawFootFrontTargetX = hipX + frontDx;
    rawFootFrontTargetY = plantFloorY + frontSlopeY;
    rawFootFrontAnkle = 0;
    rawFootFrontToeBend = 0;

    // Tylna stopa cofnieta, wsparta na zgietych palcach z glebokim uniesieniem piety (~44-50 deg, dociaganym przez kat lydki)
    const rearHeelLift = lerp(0.76, 0.88, braceW);
    const rearAnkleLiftY = 3.6 * Math.sin(rearHeelLift) + 4.1 * (Math.cos(rearHeelLift) - 1);
    rawFootBackTargetX = hipX + backDx;
    rawFootBackTargetY = plantFloorY + backSlopeY - rearAnkleLiftY;
    rawFootBackAnkle = rearHeelLift * p.facing;
    rawFootBackToeBend = -rearHeelLift;
    rawFootFrontSwingFactor = 0;
    rawFootBackSwingFactor = 0;

    rawFrontSwing = 0.12;
    rawFrontElbow = 0.55;
    rawBackSwing = -0.12;
    rawBackElbow = 0.55;
  } else if (isGrounded && p.isJumpCharging && speed < 0.8) {
    const cp = (p.jumpChargePower || 0);
    const frontOffset = (7 + cp * 10) * p.facing;
    const backOffset = (-7 - cp * 10) * p.facing;

    rawFootFrontTargetX = hipX + frontOffset;
    rawFootFrontTargetY = plantFloorY;
    rawFootFrontAnkle = (0.08 + cp * 0.20) * p.facing;

    rawFootBackTargetX = hipX + backOffset;
    rawFootBackTargetY = plantFloorY;
    rawFootBackAnkle = (-0.08 - cp * 0.20) * p.facing;

    rawFrontSwing = -0.12 - cp * 0.30;
    rawFrontElbow = 0.60 + cp * 0.40;
    rawBackSwing = 0.12 + cp * 0.30;
    rawBackElbow = 0.60 + cp * 0.40;
  } else if (p.gaitMode === 'IDLE') {
    let braceW = (p.shootPoseWeight || 0);
    if (p.meleeState) {
      braceW = Math.max(braceW, 0.85);
    }
    // Taktyczna postawa strzelecka: lewa/dalsza noga (backLeg przy facing > 0) wykroczna do przodu,
    // prawa/blizsza (frontLeg) pewnie odstawiona w tyl jako podparcie odrzutu, pelne lustro dla facing < 0
    const backOffset = lerp(IDLE_BREATH_CONFIG.LEAD_FOOT_REST_X, IDLE_BREATH_CONFIG.LEAD_FOOT_BRACE_X, braceW) * p.facing;
    const frontOffset = lerp(IDLE_BREATH_CONFIG.REAR_FOOT_REST_X, IDLE_BREATH_CONFIG.REAR_FOOT_BRACE_X, braceW) * p.facing;

    if (idle.weight > 0) {
      hipY += idle.pelvisOffsetY;
    }

    rawFootFrontTargetX = hipX + frontOffset;
    rawFootFrontTargetY = plantFloorY;
    rawFootFrontAnkle = 0;

    rawFootBackTargetX = hipX + backOffset;
    rawFootBackTargetY = plantFloorY;
    rawFootBackAnkle = 0;

    rawFrontSwing = 0.05 + idle.armBreathSwing;
    rawFrontElbow = 0.35 + idle.armBreathElbow;
    rawBackSwing = -0.05 - idle.armBreathSwing * 0.85;
    rawBackElbow = 0.30 + idle.armBreathElbow;
  } else {
    const legBackTraj = getBlendedFootTrajectory(p.stridePhase + Math.PI, p.gaitMode, speed, p);
    const legFrontTraj = getBlendedFootTrajectory(p.stridePhase, p.gaitMode, speed, p);

    const isCrouchWalkGait = (p.gaitMode === 'CROUCH_WALK');
    const slopeTan = isCrouchWalkGait ? getCrouchWorldSlopeTan(p) : 0;
    const backDx = legBackTraj.lx * p.facing;
    const frontDx = legFrontTraj.lx * p.facing;
    const backSlopeY = isCrouchWalkGait ? Math.max(-9, Math.min(9, backDx * slopeTan)) : 0;
    const frontSlopeY = isCrouchWalkGait ? Math.max(-9, Math.min(9, frontDx * slopeTan)) : 0;

    rawFootBackTargetX = hipX + backDx;
    rawFootBackTargetY = plantFloorY + backSlopeY + legBackTraj.ly;
    rawFootBackAnkle = legBackTraj.ankle * p.facing;
    rawFootBackToeBend = isCrouchWalkGait ? (legBackTraj.toeBend || 0) : 0;
    rawFootBackSwingFactor = isCrouchWalkGait ? (legBackTraj.swingFactor || 0) : 0;

    rawFootFrontTargetX = hipX + frontDx;
    rawFootFrontTargetY = plantFloorY + frontSlopeY + legFrontTraj.ly;
    rawFootFrontAnkle = legFrontTraj.ankle * p.facing;
    rawFootFrontToeBend = isCrouchWalkGait ? (legFrontTraj.toeBend || 0) : 0;
    rawFootFrontSwingFactor = isCrouchWalkGait ? (legFrontTraj.swingFactor || 0) : 0;

    const armPhase = Math.sin(p.stridePhase);

    if (p.gaitMode === 'CROUCH_WALK') {
      rawFrontSwing = -armPhase * 0.28;
      rawBackSwing = armPhase * 0.28;
      rawFrontElbow = 0.85;
      rawBackElbow = 0.85;
    } else {
      const w2j = Math.max(0, Math.min(1, p.gaitWalkToJog || 0));
      const j2s = Math.max(0, Math.min(1, p.gaitJogToSprint || 0));
      const walkFSw = -armPhase * 0.38;
      const walkBSw = armPhase * 0.38;
      const walkFEl = 0.32 + Math.max(0, -armPhase) * 0.16;
      const walkBEl = 0.32 + Math.max(0, armPhase) * 0.16;
      const jogFSw = -armPhase * 0.75;
      const jogBSw = armPhase * 0.75;
      const jogFEl = 1.05 + Math.max(0, -armPhase) * 0.22;
      const jogBEl = 1.05 + Math.max(0, armPhase) * 0.22;
      const sprFSw = -armPhase * 1.68 - 0.10;
      const sprBSw = armPhase * 1.68 - 0.10;
      const sprFEl = 1.48 + Math.max(0, -armPhase) * 0.36 + Math.max(0, armPhase) * 0.15;
      const sprBEl = 1.48 + Math.max(0, armPhase) * 0.36 + Math.max(0, -armPhase) * 0.15;

      const baseFSw = lerp(walkFSw, jogFSw, w2j);
      const baseBSw = lerp(walkBSw, jogBSw, w2j);
      const baseFEl = lerp(walkFEl, jogFEl, w2j);
      const baseBEl = lerp(walkBEl, jogBEl, w2j);

      rawFrontSwing = lerp(baseFSw, sprFSw, j2s);
      rawBackSwing = lerp(baseBSw, sprBSw, j2s);
      rawFrontElbow = lerp(baseFEl, sprFEl, j2s);
      rawBackElbow = lerp(baseBEl, sprBEl, j2s);
    }

    if (isGrounded && p.isJumpCharging) {
      rawFrontSwing -= p.jumpChargePower * 0.40;
      rawBackSwing -= p.jumpChargePower * 0.40;
      rawFrontElbow += p.jumpChargePower * 0.25;
      rawBackElbow += p.jumpChargePower * 0.25;
    }
  }

  const hWeight = (typeof p.holsterWeight === 'number') ? p.holsterWeight : (p.isHolstered ? 1.0 : 0.0);
  const hasActiveWeapon = !!(p.currentWeapon && hWeight < 0.99 && !p.isDead && !(p.staggerTimer > 0) && !(p.throwAnim && p.throwAnim.active) && !isArmedThrowableIdle && !p.isZombie);
  let weaponHold = null;

  if (hasActiveWeapon) {
    weaponHold = getWeaponHoldTransform(p);
    let hold = weaponHold;

    if (p.isRolling && hold) {
      const rollPose = getRollPoseTransform(p);
      const wt = rollPose.weaponTuck;
      if (wt > 0.01) {
        const fDir = rollPose.dir;
        const rTilt = rollPose.torsoCurl * fDir;
        const cosRT = Math.cos(rTilt);
        const sinRT = Math.sin(rTilt);
        // Punkt docisniecia broni wzdluz klatki piersiowej w lokalnym ukladzie torsu
        const chestLX = 5.5 * fDir;
        const chestLY = -12.5;
        const tuckedPivotX = hipX + (chestLX * cosRT - chestLY * sinRT);
        const tuckedPivotY = hipY + (chestLX * sinRT + chestLY * cosRT);
        const tuckedAngle = rollPose.weaponAngle;
        const cosWA = Math.cos(tuckedAngle);
        const sinWA = Math.sin(tuckedAngle);

        _rollWeaponHold.pivotX = lerp(hold.pivotX, tuckedPivotX, wt);
        _rollWeaponHold.pivotY = lerp(hold.pivotY, tuckedPivotY, wt);
        _rollWeaponHold.angle = lerpAngle(hold.angle, tuckedAngle, wt);
        _rollWeaponHold.charFacing = fDir;
        _rollWeaponHold.weight = lerp(hold.weight || 0, 0, wt);
        _rollWeaponHold.boltOffset = hold.boltOffset || 0;
        _rollWeaponHold.isMagInGun = hold.isMagInGun !== false;
        _rollWeaponHold.heldMag = wt > 0.35 ? null : hold.heldMag;

        const rTuckX = tuckedPivotX - fDir * cosWA * 1.5;
        const rTuckY = tuckedPivotY + 2.0 - sinWA * 1.5;
        const lTuckX = tuckedPivotX + fDir * cosWA * 7.5;
        const lTuckY = tuckedPivotY + 1.0 + sinWA * 7.5;
        _rollWeaponHold.rightHandTarget.x = lerp(hold.rightHandTarget.x, rTuckX, wt);
        _rollWeaponHold.rightHandTarget.y = lerp(hold.rightHandTarget.y, rTuckY, wt);
        _rollWeaponHold.leftHandTarget.x = lerp(hold.leftHandTarget.x, lTuckX, wt);
        _rollWeaponHold.leftHandTarget.y = lerp(hold.leftHandTarget.y, lTuckY, wt);
        hold = _rollWeaponHold;
        weaponHold = _rollWeaponHold;
      }
    } else if (!p.isRolling && (p.turboIntensity || 0) > 0.05 && hold) {
      const wt = Math.min(1, p.turboIntensity || 0);
      const fDir = currentFacingDir;
      const tTilt = p.pose?.torsoTilt || 0;
      const cosTT = Math.cos(tTilt);
      const sinTT = Math.sin(tTilt);
      const chestLX = 4.5 * fDir;
      const chestLY = -11.5;
      const tuckedPivotX = hipX + (chestLX * cosTT - chestLY * sinTT);
      const tuckedPivotY = hipY + (chestLX * sinTT + chestLY * cosTT);
      const tuckedAngle = -1.05;
      const cosWA = Math.cos(tuckedAngle);
      const sinWA = Math.sin(tuckedAngle);

      _turboWeaponHold.pivotX = lerp(hold.pivotX, tuckedPivotX, wt);
      _turboWeaponHold.pivotY = lerp(hold.pivotY, tuckedPivotY, wt);
      _turboWeaponHold.angle = lerpAngle(hold.angle, tuckedAngle, wt);
      _turboWeaponHold.charFacing = fDir;
      _turboWeaponHold.weight = lerp(hold.weight || 0, 0, wt);
      _turboWeaponHold.boltOffset = hold.boltOffset || 0;
      _turboWeaponHold.isMagInGun = hold.isMagInGun !== false;
      _turboWeaponHold.heldMag = wt > 0.35 ? null : hold.heldMag;

      const rTuckX = tuckedPivotX - fDir * cosWA * 1.5;
      const rTuckY = tuckedPivotY + 2.0 - sinWA * 1.5;
      const lTuckX = tuckedPivotX + fDir * cosWA * 7.2;
      const lTuckY = tuckedPivotY + 1.0 + sinWA * 7.2;
      _turboWeaponHold.rightHandTarget.x = lerp(hold.rightHandTarget.x, rTuckX, wt);
      _turboWeaponHold.rightHandTarget.y = lerp(hold.rightHandTarget.y, rTuckY, wt);
      _turboWeaponHold.leftHandTarget.x = lerp(hold.leftHandTarget.x, lTuckX, wt);
      _turboWeaponHold.leftHandTarget.y = lerp(hold.leftHandTarget.y, lTuckY, wt);
      hold = _turboWeaponHold;
      weaponHold = _turboWeaponHold;
    } else if (idle.weight > 0.01 && hold) {
      const fDir = (hold.charFacing < 0) ? -1 : 1;
      const dX = idle.weaponX * fDir;
      const dY = idle.weaponY;
      const dAng = idle.weaponPitch;
      const cosD = Math.cos(dAng);
      const sinD = Math.sin(dAng);
      const basePX = hold.pivotX;
      const basePY = hold.pivotY;
      const newPX = basePX + dX;
      const newPY = basePY + dY;

      _idleWeaponHold.pivotX = newPX;
      _idleWeaponHold.pivotY = newPY;
      _idleWeaponHold.angle = hold.angle + dAng;
      _idleWeaponHold.charFacing = hold.charFacing;
      _idleWeaponHold.weight = hold.weight || 0;
      _idleWeaponHold.boltOffset = hold.boltOffset || 0;
      _idleWeaponHold.isMagInGun = hold.isMagInGun !== false;
      _idleWeaponHold.heldMag = hold.heldMag || null;
      _idleWeaponHold.rightShoulderX = hold.rightShoulderX || 0;
      _idleWeaponHold.rightShoulderY = hold.rightShoulderY || 0;
      _idleWeaponHold.shoulderPocketX = hold.shoulderPocketX || 0;
      _idleWeaponHold.shoulderPocketY = hold.shoulderPocketY || 0;
      _idleWeaponHold.aimX = hold.aimX || 0;
      _idleWeaponHold.aimY = hold.aimY || 0;
      _idleWeaponHold.kickback = hold.kickback || 0;
      _idleWeaponHold.muzzleRise = hold.muzzleRise || 0;
      _idleWeaponHold.barrelLen = hold.barrelLen || 0;

      const rLocX = (hold.rightHandTarget.x - basePX) * fDir;
      const rLocY = hold.rightHandTarget.y - basePY;
      _idleWeaponHold.rightHandTarget.x = newPX + (rLocX * cosD - rLocY * sinD) * fDir;
      _idleWeaponHold.rightHandTarget.y = newPY + (rLocX * sinD + rLocY * cosD);

      const lLocX = (hold.leftHandTarget.x - basePX) * fDir;
      const lLocY = hold.leftHandTarget.y - basePY;
      _idleWeaponHold.leftHandTarget.x = newPX + (lLocX * cosD - lLocY * sinD) * fDir;
      _idleWeaponHold.leftHandTarget.y = newPY + (lLocX * sinD + lLocY * cosD);

      hold = _idleWeaponHold;
      weaponHold = _idleWeaponHold;
    }

    const tiltWep = p.pose?.torsoTilt || p.torsoTilt || 0;
    const cosTWep = Math.cos(tiltWep);
    const sinTWep = Math.sin(tiltWep);
    const shTiltWep = p.pose?.shoulderTilt || 0;

    const shOffsetHorizWep = p.isProne
      ? ((-cosYaw * 0.35) - (sinYaw * 4.5))
      : ((cosYaw * 1.6) - (sinYaw * 4.6));
    const lyBaseWep = p.isProne ? -19.5 : (-24.0 - idle.chestLiftY);
    const lyRightWep = lyBaseWep - (shTiltWep * 7.5 * cosYaw);
    const lyLeftWep = lyBaseWep + (shTiltWep * 7.5 * cosYaw);

    const shRightX = hipX + (shOffsetHorizWep * cosTWep - lyRightWep * sinTWep);
    const shRightY = hipY + (shOffsetHorizWep * sinTWep + lyRightWep * cosTWep);

    const tacticalLeadSh = (1.8 * cosYaw);
    const shLeftX = hipX + ((-shOffsetHorizWep + tacticalLeadSh) * cosTWep - lyLeftWep * sinTWep);
    const shLeftY = hipY + ((-shOffsetHorizWep + tacticalLeadSh) * sinTWep + lyLeftWep * cosTWep);

    const rightArmRelX = (hold.rightHandTarget.x - shRightX) * currentFacingDir;
    const rightArmRelY = hold.rightHandTarget.y - shRightY;

    const leftArmRelX = (hold.leftHandTarget.x - shLeftX) * currentFacingDir;
    const leftArmRelY = hold.leftHandTarget.y - shLeftY;

    const armRight = getArmAnglesForTarget(rightArmRelX, rightArmRelY, p.upperArmLen, p.forearmLen, 1);
    const armLeft = getArmAnglesForTarget(leftArmRelX, leftArmRelY, p.upperArmLen, p.forearmLen, 1);

    if (hWeight > 0.01) {
      rawFrontSwing = lerpAngle(armRight.swing, rawFrontSwing, hWeight);
      rawFrontElbow = lerpAngle(armRight.elbow, rawFrontElbow, hWeight);
      rawBackSwing = lerpAngle(armLeft.swing, rawBackSwing, hWeight);
      rawBackElbow = lerpAngle(armLeft.elbow, rawBackElbow, hWeight);
    } else {
      rawFrontSwing = armRight.swing;
      rawFrontElbow = armRight.elbow;
      rawBackSwing = armLeft.swing;
      rawBackElbow = armLeft.elbow;
    }
  }

  // PROCEDURALNA KINEMATYKA TRZYMANIA I RZUTU BRONIA MIOTANA (GRANAT / MOLOTOW)
  if (isArmedThrowableIdle && !(p.throwAnim && p.throwAnim.active)) {
    const idleSwing = 0.42;
    const idleElbow = 1.08;
    if (isRightLimbForeground) {
      rawFrontSwing = idleSwing;
      rawFrontElbow = idleElbow;
      rawBackSwing = lerp(rawBackSwing, -0.18, 0.75);
      rawBackElbow = lerp(rawBackElbow, 0.45, 0.75);
    } else {
      rawBackSwing = idleSwing;
      rawBackElbow = idleElbow;
      rawFrontSwing = lerp(rawFrontSwing, -0.18, 0.75);
      rawFrontElbow = lerp(rawFrontElbow, 0.45, 0.75);
    }
  } else if (p.throwAnim && p.throwAnim.active) {
    const tAnim = p.throwAnim;
    const facingDir = p.facing || 1;
    const handBaseX = p.x + p.w / 2;
    const handBaseY = p.y + p.h * 0.38;
    const targetX = (typeof tAnim.targetX === 'number' && !isNaN(tAnim.targetX)) ? tAnim.targetX : (handBaseX + facingDir * 120);
    const targetY = (typeof tAnim.targetY === 'number' && !isNaN(tAnim.targetY)) ? tAnim.targetY : (handBaseY - 60);
    const localAimAngle = Math.atan2(targetY - handBaseY, (targetX - handBaseX) * facingDir);

    let throwSwing = 0, throwElbow = 0;
    let guideSwing = 0, guideElbow = 0;

    const windupSwing = Math.max(-2.35, Math.min(-1.82, -2.05 + localAimAngle * 0.16));
    const windupElbow = -0.78;
    const windupTorsoTilt = -0.15;
    const windupShoulderTilt = -0.11;
    const releaseOverhandSwing = -(Math.PI * 1.5) - localAimAngle;
    const followOverhandSwing = releaseOverhandSwing - 0.45;

    if (tAnim.phase === 'WINDUP') {
      const uWindup = Math.min(1.0, (tAnim.timer || 0) / (tAnim.windupDuration || 6));
      const wEase = Math.max(0.45, uWindup);
      throwSwing = lerpAngle(rawFrontSwing, windupSwing, wEase);
      throwElbow = lerp(rawFrontElbow, windupElbow, wEase);

      const pointSwing = 1.10 + localAimAngle * 0.55;
      guideSwing = lerpAngle(rawBackSwing, pointSwing, wEase);
      guideElbow = 0.30;

      p.torsoTilt = lerp(p.torsoTilt || 0, windupTorsoTilt * facingDir, wEase);
      if (p.pose) {
        p.pose.torsoTilt = p.torsoTilt;
        p.pose.shoulderTilt = windupShoulderTilt;
      }
    } else if (tAnim.phase === 'THROW') {
      const dur = tAnim.throwDuration || 5;
      const uT = Math.min(1.0, (tAnim.timer || 0) / dur);

      if (uT < 0.45) {
        const uApex = uT / 0.45;
        throwSwing = lerp(windupSwing, releaseOverhandSwing, uApex);
        throwElbow = lerp(windupElbow, 0.22, uApex);
        guideSwing = lerp(1.10, -0.55, uApex);
        guideElbow = lerp(0.30, 0.85, uApex);
        p.torsoTilt = lerp(windupTorsoTilt, 0.35, uApex) * facingDir;
        if (p.pose) p.pose.shoulderTilt = lerp(windupShoulderTilt, 0.20, uApex);
      } else {
        const uFollow = (uT - 0.45) / 0.55;
        throwSwing = lerp(releaseOverhandSwing, followOverhandSwing, uFollow);
        throwElbow = lerp(0.22, 0.45, uFollow);
        guideSwing = -0.55;
        guideElbow = 0.85;
        p.torsoTilt = 0.35 * facingDir;
        if (p.pose) p.pose.shoulderTilt = 0.20;
      }
      if (p.pose) p.pose.torsoTilt = p.torsoTilt;
    } else if (tAnim.phase === 'RECOVERY') {
      const uRec = Math.min(1.0, (tAnim.timer || 0) / (tAnim.recoveryDuration || 8));
      const normFollow = Math.atan2(Math.sin(followOverhandSwing), Math.cos(followOverhandSwing));

      throwSwing = lerp(normFollow, 0.05, uRec);
      throwElbow = lerp(0.45, 0.35, uRec);
      guideSwing = lerp(-0.55, -0.05, uRec);
      guideElbow = lerp(0.85, 0.28, uRec);

      p.torsoTilt = lerp(0.35, 0, uRec) * facingDir;
      if (p.pose) {
        p.pose.torsoTilt = p.torsoTilt;
        p.pose.shoulderTilt = lerp(0.20, 0, uRec);
      }
    }

    if (isRightLimbForeground) {
      rawFrontSwing = throwSwing;
      rawFrontElbow = throwElbow;
      rawBackSwing = guideSwing;
      rawBackElbow = guideElbow;
    } else {
      rawBackSwing = throwSwing;
      rawBackElbow = throwElbow;
      rawFrontSwing = guideSwing;
      rawFrontElbow = guideElbow;
    }
  }

  _poseOut.footFrontX = rawFootFrontTargetX;
  _poseOut.footFrontY = rawFootFrontTargetY;
  _poseOut.footFrontAnkle = rawFootFrontAnkle;
  _poseOut.footFrontToeBend = rawFootFrontToeBend;
  _poseOut.footFrontSwingFactor = rawFootFrontSwingFactor;
  _poseOut.footBackX = rawFootBackTargetX;
  _poseOut.footBackY = rawFootBackTargetY;
  _poseOut.footBackAnkle = rawFootBackAnkle;
  _poseOut.footBackToeBend = rawFootBackToeBend;
  _poseOut.footBackSwingFactor = rawFootBackSwingFactor;
  _poseOut.frontSwing = rawFrontSwing;
  _poseOut.frontElbow = rawFrontElbow;
  _poseOut.backSwing = rawBackSwing;
  _poseOut.backElbow = rawBackElbow;
  _poseOut.hipX = hipX;
  _poseOut.hipY = hipY;
  _poseOut.hasActiveWeapon = hasActiveWeapon;
  _poseOut.weaponHold = weaponHold;
  _poseOut.idleWeight = idle.weight;
  _poseOut.idleChestLiftY = idle.chestLiftY;
  _poseOut.idleTorsoTilt = idle.torsoTilt;
  _poseOut.idleHeadPitch = idle.headPitch;
  _poseOut.idleEyeLookX = idle.eyeLookX;
  _poseOut.idleEyeLookY = idle.eyeLookY;
  _poseOut.idleBlink = idle.blink;
  return _poseOut;
}
