// =========================================================================
// ARENAS/ARENA2/TUNNELTHERMALXRAY.JS - MIEKKA BIALA TERMOWIZJA (WHITE-HOT FLIR)
// Low-res bufor 44x44 (naturalny blur bez ctx.filter/shadowBlur), 0 broni, 0 EMOJIS.
// =========================================================================

import { ARENA_2_LABYRINTH_V8, ARENA_2_TUNNEL_INTERIOR_ZONES } from './layout.js';
import { getKitbashSpriteDef } from './kitbashCatalog.js';
import { pointInPolygon } from '../../obstacles/polygonCollision.js';

const THERMAL_BUF_SIZE = 44;
const THERMAL_WORLD_SPAN = 140;
const THERMAL_HALF_SPAN = THERMAL_WORLD_SPAN * 0.5;
const THERMAL_SCALE = THERMAL_BUF_SIZE / THERMAL_WORLD_SPAN;
const DEG_TO_RAD = Math.PI / 180;
const MAX_TURBO_DIVE_RAD = 168 * DEG_TO_RAD;
const NOZZLE_BACK_TILT_RAD = 6.5 * DEG_TO_RAD;
const NOZZLE_MIN_BACK_TILT_RAD = 4.0 * DEG_TO_RAD;
const NOZZLE_MAX_BACK_TILT_RAD = 9.0 * DEG_TO_RAD;

const _holeRect = { x: 0, y: 0, w: 0, h: 0 };
const _ikFront = { kneeX: 0, kneeY: 0, footX: 0, footY: 0 };
const _ikBack = { kneeX: 0, kneeY: 0, footX: 0, footY: 0 };
const _rollPose = {
  dir: 1,
  stage: 'NONE',
  angle: 0,
  legTuck: 0,
  hipDropY: 0,
  hipBackOffsetX: 0,
  torsoCurl: 0,
  pivotOffsetY: 16,
  frontFootOffsetX: 0,
  frontFootOffsetY: 0,
  backFootOffsetX: 0,
  backFootOffsetY: 0
};
const _airPose = {
  tilt: 0,
  footFrontX: 0,
  footFrontY: 0,
  footBackX: 0,
  footBackY: 0,
  armFrontSwing: 0.45,
  armFrontElbow: 0.7,
  armBackSwing: -0.25,
  armBackElbow: 0.4
};
const _bodyPts = {
  hipX: 0, hipY: 0,
  shX: 0, shY: 0,
  headX: 0, headY: 0,
  fKneeX: 0, fKneeY: 0, fFootX: 0, fFootY: 0,
  bKneeX: 0, bKneeY: 0, bFootX: 0, bFootY: 0,
  fElbX: 0, fElbY: 0, fWrX: 0, fWrY: 0,
  bElbX: 0, bElbY: 0, bWrX: 0, bWrY: 0
};
let _thermalAlpha = 0;
let _thermalBufCanvas = null;
let _thermalBufCtx = null;
let _thermalBufTried = false;

function clamp01(v) {
  return v <= 0 ? 0 : (v >= 1 ? 1 : v);
}

function lerpNum(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep01(t) {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

function segProgress(t, t0, t1) {
  return clamp01((t - t0) / Math.max(0.0001, t1 - t0));
}

function computeTargetTurboAngle(fx, fy, facing) {
  const x = Number.isFinite(fx) ? fx : 0;
  const y = Number.isFinite(fy) ? fy : -1;
  const mag = Math.hypot(x, y);
  if (mag < 0.001) return 0;
  const nx = x / mag;
  const ny = y / mag;
  const faceSign = (facing < 0) ? -1 : 1;
  if (Math.abs(nx) < 0.08 && ny > 0.5) {
    return faceSign * MAX_TURBO_DIVE_RAD;
  }
  const raw = Math.atan2(nx, -ny);
  return Math.max(-MAX_TURBO_DIVE_RAD, Math.min(MAX_TURBO_DIVE_RAD, raw));
}

function resolveThermalTurboAngle(lp) {
  if (!lp || lp.isRolling || lp.isDead || lp.isProne || lp.onGround) return 0;
  if (typeof lp.turboBodyAngle === 'number' && Number.isFinite(lp.turboBodyAngle)) {
    return Math.abs(lp.turboBodyAngle) > 0.002 ? lp.turboBodyAngle : 0;
  }
  const tInt = (typeof lp.turboIntensity === 'number' && Number.isFinite(lp.turboIntensity) && lp.turboIntensity > 0)
    ? Math.min(1, lp.turboIntensity)
    : (lp.isTurboFlying ? 1 : 0);
  if (tInt <= 0.005) return 0;
  const easeOut = tInt * (2 - tInt);
  let rawAngle = 0;
  if (typeof lp.turboFlightAngle === 'number' && Number.isFinite(lp.turboFlightAngle)) {
    rawAngle = lp.turboFlightAngle;
  } else {
    const vx = Number.isFinite(lp.vx) ? lp.vx : 0;
    const vy = Number.isFinite(lp.vy) ? lp.vy : -1;
    if (Math.hypot(vx, vy) > 0.5) {
      rawAngle = computeTargetTurboAngle(vx, vy, lp.facing || 1);
    }
  }
  const res = rawAngle * easeOut;
  return Math.abs(res) > 0.002 ? res : 0;
}

function resolveThermalRollPose(lp, out) {
  const dir = (lp.rollDir && lp.rollDir < 0) ? -1 : ((lp.facing < 0 && !lp.rollDir) ? -1 : 1);
  const progress = (typeof lp.rollProgress === 'number' && Number.isFinite(lp.rollProgress)) ? lp.rollProgress : 0;
  const stage = (lp.rollStage === 'DIVE' || lp.rollStage === 'ROLL')
    ? lp.rollStage
    : (progress < 0.28 ? 'DIVE' : 'ROLL');

  let angleDeg = 0;
  let hipDropY = 0;
  let hipBack = 0;
  let legTuck = 0;
  let torsoCurl = 0;
  let pivotOffsetY = 20.0;
  let frontFootX = 6;
  let frontFootY = 32;
  let backFootX = -8;
  let backFootY = 34;

  if (stage === 'DIVE') {
    const diveT = clamp01(
      lp.rollProgress !== undefined ? (progress / 0.28) : ((lp.rollStageFrames || 0) / 10)
    );
    if (diveT <= 0.58) {
      const uLin = segProgress(diveT, 0.0, 0.58);
      const u = smoothstep01(uLin);
      angleDeg = lerpNum(0, 62, uLin * 0.40 + u * 0.60);
      hipDropY = lerpNum(0, -2.0, u);
      hipBack = lerpNum(0, -3.0, u);
      legTuck = 0.0;
      torsoCurl = lerpNum(0.0, 0.22, u);
      pivotOffsetY = lerpNum(20.0, 18.8, u);
      frontFootX = lerpNum(4.0, -8.5, u);
      frontFootY = lerpNum(44.0, 46.4, u);
      backFootX = lerpNum(-6.0, -16.0, u);
      backFootY = lerpNum(46.0, 48.0, u);
    } else {
      const uLin = segProgress(diveT, 0.58, 1.0);
      const u = smoothstep01(uLin);
      angleDeg = lerpNum(62, 88, uLin * 0.45 + u * 0.55);
      hipDropY = lerpNum(-2.0, 12.0, u);
      hipBack = lerpNum(-3.0, -6.0, u);
      legTuck = lerpNum(0.0, 0.28, u);
      torsoCurl = lerpNum(0.22, 0.58, u);
      pivotOffsetY = lerpNum(18.8, 17.4, u);
      frontFootX = lerpNum(-8.5, -1.5, u);
      frontFootY = lerpNum(46.4, 34.0, u);
      backFootX = lerpNum(-16.0, -9.0, u);
      backFootY = lerpNum(48.0, 37.5, u);
    }
  } else {
    const groundT = clamp01(((lp.rollProgress !== undefined ? progress : 0.28) - 0.28) / 0.72);
    const useEntry = Boolean(lp._rollHasEntryPose && !lp._rollStartedOnGround);
    const startAngle = useEntry ? (lp._rollEntryAngle || 0) : (lp._rollStartedOnGround ? 0 : 88);
    const startHipDrop = useEntry ? (lp._rollEntryHipDrop || 0) : (lp._rollStartedOnGround ? 0 : 12.0);
    const startHipBack = useEntry ? (lp._rollEntryHipBack || 0) : (lp._rollStartedOnGround ? 0 : -6.0);
    const startLegTuck = useEntry ? (lp._rollEntryLegTuck || 0) : (lp._rollStartedOnGround ? 0 : 0.28);
    const startTorsoCurl = useEntry ? (lp._rollEntryTorsoCurl || 0) : (lp._rollStartedOnGround ? 0 : 0.58);
    const startPivotY = useEntry ? (lp._rollEntryPivotOffsetY || 17.4) : (lp._rollStartedOnGround ? 20.0 : 17.4);
    const startFrontX = useEntry ? (lp._rollEntryFrontFootX || 0) : (lp._rollStartedOnGround ? 4.0 : -1.5);
    const startFrontY = useEntry ? (lp._rollEntryFrontFootY || 34) : (lp._rollStartedOnGround ? 44.0 : 34.0);
    const startBackX = useEntry ? (lp._rollEntryBackFootX || 0) : (lp._rollStartedOnGround ? -6.0 : -9.0);
    const startBackY = useEntry ? (lp._rollEntryBackFootY || 37.5) : (lp._rollStartedOnGround ? 46.0 : 37.5);

    if (groundT <= 0.34) {
      const uLin = segProgress(groundT, 0.0, 0.34);
      const u = smoothstep01(uLin);
      angleDeg = lerpNum(startAngle, 195, uLin * 0.45 + u * 0.55);
      hipDropY = lerpNum(startHipDrop, 36.0, u);
      hipBack = lerpNum(startHipBack, -10.5, u);
      legTuck = lerpNum(startLegTuck, 1.0, u);
      torsoCurl = lerpNum(startTorsoCurl, 1.22, u);
      pivotOffsetY = lerpNum(startPivotY, 15.5, u);
      frontFootX = lerpNum(startFrontX, 5.5, u);
      frontFootY = lerpNum(startFrontY, 8.0, u);
      backFootX = lerpNum(startBackX, 1.5, u);
      backFootY = lerpNum(startBackY, 10.5, u);
    } else if (groundT <= 0.66) {
      const u = segProgress(groundT, 0.34, 0.66);
      const uEase = smoothstep01(u);
      const crest = Math.sin(u * Math.PI);
      angleDeg = lerpNum(195, 310, u * 0.80 + uEase * 0.20);
      hipDropY = 36 + crest * 1.5;
      hipBack = -10.5 - crest * 0.8;
      legTuck = 1.0;
      torsoCurl = lerpNum(1.22, 1.12, u) + crest * 0.04;
      pivotOffsetY = 15.5 + u * 0.5;
      frontFootX = lerpNum(5.5, 6.5, u);
      frontFootY = lerpNum(8.0, 9.0, u);
      backFootX = lerpNum(1.5, 2.0, u);
      backFootY = lerpNum(10.5, 11.5, u);
    } else if (groundT <= 0.86) {
      const uLin = segProgress(groundT, 0.66, 0.86);
      const u = smoothstep01(uLin);
      angleDeg = lerpNum(310, 355, uLin * 0.45 + u * 0.55);
      hipDropY = lerpNum(36, 14, u);
      hipBack = lerpNum(-10.5, -2.5, u);
      legTuck = lerpNum(1.0, 0.25, u);
      torsoCurl = lerpNum(1.12, 0.32, u);
      pivotOffsetY = lerpNum(16.0, 18.5, u);
      frontFootX = lerpNum(6.5, 13.5, u);
      frontFootY = lerpNum(9.0, 30.0, u);
      backFootX = lerpNum(2.0, -9.5, u);
      backFootY = lerpNum(11.5, 24.0, u);
    } else {
      const uLin = segProgress(groundT, 0.86, 1.0);
      const u = smoothstep01(uLin);
      angleDeg = lerpNum(355, 360, uLin * 0.5 + u * 0.5);
      hipDropY = lerpNum(14, 0, u);
      hipBack = lerpNum(-2.5, 0, u);
      legTuck = lerpNum(0.25, 0.0, u);
      torsoCurl = lerpNum(0.32, 0.0, u);
      pivotOffsetY = lerpNum(18.5, 20.0, u);
      frontFootX = lerpNum(13.5, 8.0, u);
      frontFootY = lerpNum(30.0, 44.0, u);
      backFootX = lerpNum(-9.5, -7.0, u);
      backFootY = lerpNum(24.0, 44.0, u);
    }
  }

  out.dir = dir;
  out.stage = stage;
  out.angle = angleDeg === 0 ? 0 : (dir * angleDeg * DEG_TO_RAD);
  out.legTuck = legTuck;
  out.hipDropY = hipDropY;
  out.hipBackOffsetX = hipBack === 0 ? 0 : (dir * hipBack);
  out.torsoCurl = torsoCurl;
  out.pivotOffsetY = pivotOffsetY;
  out.frontFootOffsetX = frontFootX === 0 ? 0 : (dir * frontFootX);
  out.frontFootOffsetY = frontFootY;
  out.backFootOffsetX = backFootX === 0 ? 0 : (dir * backFootX);
  out.backFootOffsetY = backFootY;
  return out;
}

function solveThermalLegIK(hx, hy, tx, ty, l1, l2, facing, bendDir, allowRaised, out) {
  let targetX = Number.isFinite(tx) ? tx : hx;
  let targetY = Number.isFinite(ty) ? ty : (hy + l1 + l2 - 4);
  if (!allowRaised && bendDir === -1 && targetY < hy + 6) {
    targetY = hy + 6;
  }

  let dx = targetX - hx;
  let dy = targetY - hy;
  let d = Math.hypot(dx, dy);
  if (!Number.isFinite(d) || d < 0.001) {
    dx = 0;
    dy = 1;
    d = 0.001;
  }

  const maxReach = (l1 + l2) * 0.998;
  const minReach = Math.abs(l1 - l2) + 2;
  const softZone = 2.4;
  const softStart = maxReach - softZone;
  let effD = d;
  let effFootX = targetX;
  let effFootY = targetY;

  if (d > softStart) {
    effD = maxReach - softZone * Math.exp(-(d - softStart) / softZone);
    const scale = effD / d;
    effFootX = hx + dx * scale;
    effFootY = hy + dy * scale;
  } else if (d < minReach) {
    effD = minReach;
    const scale = effD / d;
    effFootX = hx + dx * scale;
    effFootY = hy + dy * scale;
  }

  const baseAngle = Math.atan2(effFootY - hy, effFootX - hx);
  const cosAlpha = Math.max(-0.9999, Math.min(0.9999, (l1 * l1 + effD * effD - l2 * l2) / (2 * l1 * effD)));
  const alpha = Math.acos(cosAlpha);

  let thighAngle = baseAngle + bendDir * (facing * alpha);
  if (!allowRaised && bendDir === -1 && Math.sin(thighAngle) < 0.05) {
    thighAngle = facing >= 0 ? 0.08 : (Math.PI - 0.08);
  }

  out.kneeX = hx + l1 * Math.cos(thighAngle);
  out.kneeY = hy + l1 * Math.sin(thighAngle);
  out.footX = effFootX;
  out.footY = effFootY;
  return out;
}

function resolveThermalAirbornePose(lp, hipX, hipY, fDir, turboRot, out) {
  const vyVal = (typeof lp.vy === 'number' && Number.isFinite(lp.vy) && lp.vy < 90) ? lp.vy : 1.0;
  const vxVal = Number.isFinite(lp.vx) ? lp.vx : 0;
  const axVal = Number.isFinite(lp._flightAccelX) ? lp._flightAccelX : 0;
  const ayVal = Number.isFinite(lp._flightAccelY) ? lp._flightAccelY : 0;
  const rawRise = Math.max(0, Math.min(1, (-vyVal + 0.6) / 4.2));
  const rf = lp.raptorFlight;
  const isJuking = !!(rf && rf.jukeTimer > 0);
  const isIgniting = !!(rf && rf.ignitionTimer > 0);
  const isBraking = !!(rf && rf.isBraking);
  const turboInt = (typeof lp.turboIntensity === 'number' && Number.isFinite(lp.turboIntensity) && lp.turboIntensity > 0)
    ? Math.min(1, lp.turboIntensity)
    : (lp.isTurboFlying ? 1 : 0);
  const turboRotW = Math.min(1, Math.abs(turboRot) / 0.48);
  const turboPoseW = Math.max(turboInt, turboRotW * 0.65);
  const isTurbo = turboInt > 0.05 || !!lp.isTurboFlying;
  const isFlight = !!(lp.isJetpacking || lp.jetpackActive || lp.isThrusting || isJuking || isTurbo);
  const riseBlend = isFlight ? Math.max(0.28, rawRise * 0.85) : rawRise;

  let curTilt = (typeof lp.torsoTilt === 'number' && Number.isFinite(lp.torsoTilt)) ? lp.torsoTilt : 0;
  if (Math.abs(curTilt) < 0.001 && turboPoseW <= 0.05) {
    if (isJuking && rf && Number.isFinite(rf.jukeDirX)) {
      curTilt = Math.max(-0.55, Math.min(0.55, rf.jukeDirX * 0.55));
    } else if (isFlight) {
      curTilt = Math.max(-0.42, Math.min(0.42, vxVal * 0.032 + axVal * 0.14));
    } else if (vyVal > 4.5) {
      const fallBlend = clamp01((vyVal - 4.5) / 11.5);
      const vxLean = Math.max(-0.22, Math.min(0.22, vxVal * 0.032));
      curTilt = Math.max(-0.42, Math.min(0.42, (vxLean + 0.09 * fDir) * fallBlend));
    } else {
      curTilt = Math.max(-0.22, Math.min(0.22, vxVal * 0.024));
    }
  } else if (turboPoseW > 0.05) {
    const angVel = Number.isFinite(lp.turboBodyAngVel) ? lp.turboBodyAngVel : 0;
    const cosR = Math.cos(-turboRot);
    const sinR = Math.sin(-turboRot);
    const localAx = axVal * cosR - ayVal * sinR;
    const spineArch = Math.max(-0.21, Math.min(0.21, -angVel * 0.58 + localAx * 0.025));
    curTilt = lerpNum(curTilt, spineArch, turboPoseW);
  }

  const maxTrail = isJuking ? 22.0 : (isFlight ? 17.5 : 5.5);
  const rawTrail = vxVal * (isFlight ? 1.55 : 0.55);
  let flightTrailX = -Math.sin(curTilt) * 18.0 - Math.max(-maxTrail, Math.min(maxTrail, rawTrail));
  if (isBraking) {
    flightTrailX += Math.sign(vxVal || fDir) * 8.5;
  }
  const accelTrailX = isFlight ? -Math.max(-10.5, Math.min(10.5, axVal * 5.2)) : 0;
  const frontTrailX = flightTrailX * (isFlight ? 0.85 : 1.0) + accelTrailX * 0.72;
  const backTrailX = flightTrailX * (isFlight ? 1.16 : 1.0) + accelTrailX * 1.18;
  const burstTuck = (isFlight && ayVal < -0.25) ? Math.min(5.5, (-ayVal - 0.25) * 4.5) : 0;
  const igniteTuck = isFlight && (isIgniting || vyVal < -2.5) ? ((isIgniting ? 8.5 : 5.5) + burstTuck) : burstTuck;

  let fX = hipX + lerpNum(3, 10, riseBlend) * fDir + frontTrailX;
  let fY = hipY + lerpNum(44.5, 26.0, riseBlend) - igniteTuck;
  let bX = hipX + lerpNum(-3, -7, riseBlend) * fDir + backTrailX;
  let bY = hipY + lerpNum(45.0, 34.5, riseBlend) - igniteTuck * 0.42;

  let fSwing = lerpNum(-0.15, -0.35, riseBlend);
  let fElbow = lerpNum(0.45, 0.75, riseBlend);
  let bSwing = lerpNum(0.15, 0.35, riseBlend);
  let bElbow = lerpNum(0.45, 0.65, riseBlend);

  if (!isFlight && turboPoseW < 0.15 && vyVal > 4.5) {
    const fallBlend = clamp01((vyVal - 4.5) / 11.5);
    const fallDriftX = -Math.max(-8.0, Math.min(8.0, vxVal * 0.75)) * fallBlend;
    fX = lerpNum(fX, hipX + 12.5 * fDir + fallDriftX, fallBlend);
    fY = lerpNum(fY, hipY + 31.5, fallBlend);
    bX = lerpNum(bX, hipX - 10.5 * fDir + fallDriftX, fallBlend);
    bY = lerpNum(bY, hipY + 47.0, fallBlend);
    fSwing = lerpNum(fSwing, -0.52, fallBlend);
    fElbow = lerpNum(fElbow, 0.62, fallBlend);
    bSwing = lerpNum(bSwing, 0.48, fallBlend);
    bElbow = lerpNum(bElbow, 0.58, fallBlend);
  }

  if (turboPoseW > 0.05) {
    const angVel = Number.isFinite(lp.turboBodyAngVel) ? lp.turboBodyAngVel : 0;
    const cosR = Math.cos(-turboRot);
    const sinR = Math.sin(-turboRot);
    const localAx = axVal * cosR - ayVal * sinR;
    const localAy = axVal * sinR + ayVal * cosR;
    const whip = Number.isFinite(lp._turboLegWhip)
      ? lp._turboLegWhip
      : Math.max(-0.38, Math.min(0.38, angVel * 1.45 - localAx * 0.055));
    const gLoad = Math.min(1, Math.abs(angVel) * 4.5 + Math.abs(localAx) * 0.16);
    const baseFrontDx = 4.0 * fDir;
    const baseFrontDy = 48.8 - gLoad * 7.2;
    const baseBackDx = -2.5 * fDir;
    const baseBackDy = 46.8 - gLoad * 2.4;
    const cosFW = Math.cos(whip * 0.85);
    const sinFW = Math.sin(whip * 0.85);
    const cosBW = Math.cos(whip * 1.25);
    const sinBW = Math.sin(whip * 1.25);

    fX = lerpNum(fX, hipX + (baseFrontDx * cosFW - baseFrontDy * sinFW), turboPoseW);
    fY = lerpNum(fY, hipY + (baseFrontDx * sinFW + baseFrontDy * cosFW), turboPoseW);
    bX = lerpNum(bX, hipX + (baseBackDx * cosBW - baseBackDy * sinBW), turboPoseW);
    bY = lerpNum(bY, hipY + (baseBackDx * sinBW + baseBackDy * cosBW), turboPoseW);

    const thrustTuck = clamp01((-localAy - 0.15) * 0.65);
    const exitOpen = Math.max(0, 1 - turboInt);
    fSwing = lerpNum(fSwing, lerpNum(-0.26 - thrustTuck * 0.10, -0.14, exitOpen), turboPoseW);
    bSwing = lerpNum(bSwing, lerpNum(-0.34 - thrustTuck * 0.10, -0.20, exitOpen), turboPoseW);
    fElbow = lerpNum(fElbow, lerpNum(0.28 + gLoad * 0.10, 0.38, exitOpen), turboPoseW);
    bElbow = lerpNum(bElbow, lerpNum(0.22 + gLoad * 0.10, 0.34, exitOpen), turboPoseW);
  }

  out.tilt = curTilt;
  out.footFrontX = fX;
  out.footFrontY = fY;
  out.footBackX = bX;
  out.footBackY = bY;
  out.armFrontSwing = fSwing;
  out.armFrontElbow = fElbow;
  out.armBackSwing = bSwing;
  out.armBackElbow = bElbow;
  return out;
}

function getThermalBufferCtx() {
  if (_thermalBufTried) return _thermalBufCtx;
  _thermalBufTried = true;
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const c = document.createElement('canvas');
    if (c && typeof c.getContext === 'function') {
      c.width = THERMAL_BUF_SIZE;
      c.height = THERMAL_BUF_SIZE;
      const bctx = c.getContext('2d');
      if (bctx) {
        _thermalBufCanvas = c;
        _thermalBufCtx = bctx;
      }
    }
  }
  return _thermalBufCtx;
}

export function resetArena2ThermalXrayState() {
  _thermalAlpha = 0;
}

export function isEntityInsideArena2Tunnel(entity, segments = ARENA_2_LABYRINTH_V8.tunnelSegments) {
  if (!entity || !segments) return false;
  if (typeof entity.x !== 'number' || typeof entity.y !== 'number') return false;
  const pw = entity.w || 24;
  const ph = (entity.staggerTimer > 0)
    ? 15
    : (entity.isProne ? (entity.hitboxHeight || 26) : (entity.h || 70));
  const px = entity.x;
  const py = entity.y;

  for (let i = 0; i < segments.length; i++) {
    const t = segments[i];
    if (px + pw > t.x && px < t.x + t.w && py + ph > t.y && py < t.y + t.h) {
      return true;
    }
  }
  return false;
}

export function shouldRenderTunnelXrayForEntity(entity, localPlayerRef, segments = ARENA_2_LABYRINTH_V8.tunnelSegments) {
  if (!entity) return false;
  if (entity.isBot || entity.isRemote || entity.isZombie) return false;
  if (entity.isDead || entity.dead) return false;
  if (typeof entity.hp === 'number' && entity.hp <= 0) return false;

  const ref = localPlayerRef !== undefined
    ? localPlayerRef
    : ((typeof window !== 'undefined' && window.player) ? window.player : null);
  if (ref && entity !== ref) return false;

  return isEntityInsideArena2Tunnel(entity, segments);
}

export function transformNormRectByProp(norm, prop, out = _holeRect) {
  const u0 = norm.x;
  const v0 = norm.y;
  const u1 = norm.x + norm.w;
  const v1 = norm.y + norm.h;

  const nu0 = prop.flipX ? (1 - u1) : u0;
  const nu1 = prop.flipX ? (1 - u0) : u1;
  const nv0 = v0;
  const nv1 = v1;

  const normRot = ((Math.round(Number(prop.rot) || 0) % 360) + 360) % 360;
  let rx0, ry0, rx1, ry1;
  if (normRot === 90) {
    rx0 = 1 - nv1; ry0 = nu0; rx1 = 1 - nv0; ry1 = nu1;
  } else if (normRot === 180) {
    rx0 = 1 - nu1; ry0 = 1 - nv1; rx1 = 1 - nu0; ry1 = 1 - nv0;
  } else if (normRot === 270) {
    rx0 = nv0; ry0 = 1 - nu1; rx1 = nv1; ry1 = 1 - nu0;
  } else {
    rx0 = nu0; ry0 = nv0; rx1 = nu1; ry1 = nv1;
  }

  out.x = prop.x + rx0 * prop.w;
  out.y = prop.y + ry0 * prop.h;
  out.w = (rx1 - rx0) * prop.w;
  out.h = (ry1 - ry0) * prop.h;
  return out;
}

export function isPointInsideArena2TunnelCollisionInterior(cx, cy, zones = ARENA_2_TUNNEL_INTERIOR_ZONES) {
  if (!zones || typeof cx !== 'number' || typeof cy !== 'number') return false;
  const rects = zones.rects;
  if (Array.isArray(rects)) {
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h) {
        return true;
      }
    }
  }
  const elbows = zones.elbows;
  if (Array.isArray(elbows)) {
    for (let i = 0; i < elbows.length; i++) {
      const e = elbows[i];
      if (cx < e.minX || cx > e.maxX || cy < e.minY || cy > e.maxY) continue;
      if (pointInPolygon(cx, cy, e.polygon)) {
        return true;
      }
    }
  }
  return false;
}

export function isPointOccludedByForegroundProps(cx, cy, props) {
  if (!Array.isArray(props) || props.length === 0) return false;

  // Przebieg 1: strefy otworow wylomow (z marginesem 10 px) -> ZERO termowizji w dziurze!
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (!p || p.layer !== 'foreground') continue;
    const def = getKitbashSpriteDef(p.sprite);
    if (!def || !def.breachHoleNorm) continue;
    const hr = transformNormRectByProp(def.breachHoleNorm, p, _holeRect);
    if (cx >= hr.x - 10 && cx <= hr.x + hr.w + 10 && cy >= hr.y - 10 && cy <= hr.y + hr.h + 10) {
      return false;
    }
  }

  // Przebieg 2: zakryty korpus rury/kolanka foreground (wciecie 12 px od koncow osi)
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (!p || p.layer !== 'foreground') continue;
    if (p.sprite === 'cu_weld_ring' || p.sprite === 'st_weld_ring' || p.sprite === 'weld_ring') continue;
    const def = getKitbashSpriteDef(p.sprite);
    if (def && def.isDecal) continue;

    if (p.sprite === 'cu_elbow' || p.sprite === 'st_elbow') {
      if (p.w <= 0 || p.h <= 0) continue;
      const rx = (cx - p.x) / p.w;
      const ry = (cy - p.y) / p.h;
      if (rx < 0 || rx > 1 || ry < 0 || ry > 1) continue;
      const normRot = ((Math.round(Number(p.rot) || 0) % 360) + 360) % 360;
      let nu, nv;
      if (normRot === 90) {
        nu = ry; nv = 1 - rx;
      } else if (normRot === 180) {
        nu = 1 - rx; nv = 1 - ry;
      } else if (normRot === 270) {
        nu = 1 - ry; nv = rx;
      } else {
        nu = rx; nv = ry;
      }
      const u = p.flipX ? (1 - nu) : nu;
      const v = nv;
      const r = Math.hypot(u, 1 - v);
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1 && r >= 0.35 && r <= 1.03) {
        return true;
      }
      continue;
    }

    const hasHole = !!(def && def.breachHoleNorm);
    const insetX = hasHole
      ? Math.min(4, p.w * 0.1)
      : (p.w >= p.h ? Math.min(12, p.w * 0.25) : Math.min(4, p.w * 0.15));
    const insetY = hasHole
      ? Math.min(4, p.h * 0.1)
      : (p.h > p.w ? Math.min(12, p.h * 0.25) : Math.min(4, p.h * 0.15));
    if (cx >= p.x + insetX && cx <= p.x + p.w - insetX && cy >= p.y + insetY && cy <= p.y + p.h - insetY) {
      return true;
    }
  }
  return false;
}

function drawWhiteHotBodyPass(
  tctx, s, ox, oy, pts, headR, isProne, fDir,
  torsoW, neckW, thighW, shinW, armW, headExpand, color, coreOnly
) {
  tctx.strokeStyle = color;
  tctx.fillStyle = color;

  const hx = ox + pts.hipX * s, hy = oy + pts.hipY * s;
  const sx = ox + pts.shX * s, sy = oy + pts.shY * s;
  const hdx = ox + pts.headX * s, hdy = oy + pts.headY * s;

  // Tulow + szyja
  tctx.lineWidth = torsoW * s;
  tctx.beginPath();
  if (isProne) {
    tctx.moveTo(hx - fDir * 4 * s, hy); tctx.lineTo(sx + fDir * 2 * s, sy);
  } else {
    tctx.moveTo(hx, hy); tctx.lineTo(sx, sy);
  }
  tctx.stroke();

  tctx.lineWidth = neckW * s;
  tctx.beginPath();
  tctx.moveTo(sx, sy); tctx.lineTo(hdx, hdy);
  tctx.stroke();

  // Glowa
  const r = Math.max(1.2, (headR + headExpand) * s);
  tctx.beginPath();
  tctx.arc(hdx, hdy, r, 0, Math.PI * 2);
  tctx.fill();

  // Uda (w rdzeniu glownie gorna czesc ud i ramion)
  tctx.lineWidth = thighW * s;
  tctx.beginPath();
  tctx.moveTo(hx, hy); tctx.lineTo(ox + pts.bKneeX * s, oy + pts.bKneeY * s);
  tctx.moveTo(hx, hy); tctx.lineTo(ox + pts.fKneeX * s, oy + pts.fKneeY * s);
  tctx.stroke();

  tctx.lineWidth = armW * s;
  tctx.beginPath();
  tctx.moveTo(sx, sy); tctx.lineTo(ox + pts.bElbX * s, oy + pts.bElbY * s);
  tctx.moveTo(sx, sy); tctx.lineTo(ox + pts.fElbX * s, oy + pts.fElbY * s);
  tctx.stroke();

  if (!coreOnly) {
    tctx.lineWidth = shinW * s;
    tctx.beginPath();
    tctx.moveTo(ox + pts.bKneeX * s, oy + pts.bKneeY * s); tctx.lineTo(ox + pts.bFootX * s, oy + pts.bFootY * s);
    tctx.moveTo(ox + pts.fKneeX * s, oy + pts.fKneeY * s); tctx.lineTo(ox + pts.fFootX * s, oy + pts.fFootY * s);
    tctx.stroke();

    tctx.lineWidth = Math.max(1.5, armW * 0.85) * s;
    tctx.beginPath();
    tctx.moveTo(ox + pts.bElbX * s, oy + pts.bElbY * s); tctx.lineTo(ox + pts.bWrX * s, oy + pts.bWrY * s);
    tctx.moveTo(ox + pts.fElbX * s, oy + pts.fElbY * s); tctx.lineTo(ox + pts.fWrX * s, oy + pts.fWrY * s);
    tctx.stroke();
  }
}

export function drawLocalPlayerThermalVision(ctx, lp, alpha = 1.0) {
  if (!ctx || !lp || alpha <= 0.01) return;

  const pw = lp.w || 24;
  const rawH = (lp.staggerTimer > 0) ? 15 : (lp.isProne ? (lp.hitboxHeight || 26) : (lp.h || 70));
  const isProne = !!(lp.isProne || lp.staggerTimer > 0);
  const isRollingVisual = Boolean(!lp.isZombie && !lp.isDead && lp.isRolling && !isProne);
  const isGrounded = (lp.onGround !== undefined)
    ? (Boolean(lp.onGround) && !lp.isJumping)
    : !lp.isJumping;
  const floorY = (isGrounded && typeof lp.currentGroundY === 'number' && Number.isFinite(lp.currentGroundY))
    ? lp.currentGroundY
    : (lp.y + rawH);
  const feetY = floorY;
  const cx = lp.x + pw * 0.5;
  const pelvisY = (typeof lp.pelvisY === 'number' && Number.isFinite(lp.pelvisY)) ? lp.pelvisY : -11.8;

  let fDir = (lp.facing < 0) ? -1 : 1;
  let hipX, hipY, shX, shY, headX, headY, headR;
  let bodyAngle = 0;
  let pivotX = cx;
  let pivotY = lp.y + rawH * 0.45;
  let roll = null;

  if (isRollingVisual) {
    roll = resolveThermalRollPose(lp, _rollPose);
    fDir = roll.dir;
    hipX = cx + roll.hipBackOffsetX;
    hipY = floorY - 51.8 + roll.hipDropY;
    bodyAngle = roll.angle;
    pivotX = cx;
    pivotY = floorY - roll.pivotOffsetY;
  } else {
    hipX = cx;
    if (isProne) {
      hipY = (lp.staggerTimer > 0)
        ? ((lp.staggerLanded || lp.onGround) ? (floorY - 6) : (lp.y + 10))
        : (floorY - 6.0);
    } else {
      const rollStandH = (lp.isRolling && lp.rollPrevHeight > 0) ? lp.rollPrevHeight : rawH;
      hipY = lp.y + rollStandH - 40 + pelvisY;
    }
    bodyAngle = (!isProne && !lp.isZombie && !lp.isDead) ? resolveThermalTurboAngle(lp) : 0;
    pivotX = hipX;
    pivotY = hipY - 8;
  }

  const pose = lp.pose || null;
  const hasPose = Boolean(
    pose && pose.initialized !== false &&
    typeof pose.footFrontX === 'number' && Number.isFinite(pose.footFrontX) &&
    typeof pose.footFrontY === 'number' && Number.isFinite(pose.footFrontY) &&
    typeof pose.footBackX === 'number' && Number.isFinite(pose.footBackX) &&
    typeof pose.footBackY === 'number' && Number.isFinite(pose.footBackY)
  );
  const vyNum = (typeof lp.vy === 'number' && Number.isFinite(lp.vy)) ? lp.vy : 0;
  const isJuke = !!(lp.raptorFlight && lp.raptorFlight.jukeTimer > 0);
  const turboInt = (!isRollingVisual && typeof lp.turboIntensity === 'number' && Number.isFinite(lp.turboIntensity) && lp.turboIntensity > 0)
    ? Math.min(1, lp.turboIntensity)
    : ((!isRollingVisual && lp.isTurboFlying) ? 1 : 0);
  const isTurboActive = !isRollingVisual && (!!lp.isTurboFlying || turboInt > 0.05 || Math.abs(bodyAngle) > 0.002);
  const isJetActive = !isRollingVisual && Boolean(
    lp.isJetpacking || lp.jetpackActive || lp.isThrusting || isJuke || isTurboActive ||
    (lp.rocketBoots && lp.rocketBoots.dashing)
  );
  const isAirborne = !isProne && !isRollingVisual && (lp.isJumping || !isGrounded || Math.abs(vyNum) > 1.2 || isJetActive);

  let tilt = 0;
  let fTargetX, fTargetY, bTargetX, bTargetY;
  let fSwing = 0.45, fElbowA = 0.7, bSwing = -0.25, bElbowA = 0.4;

  if (hasPose) {
    tilt = (typeof pose.torsoTilt === 'number' && Number.isFinite(pose.torsoTilt))
      ? pose.torsoTilt
      : (Number.isFinite(lp.torsoTilt) ? lp.torsoTilt : (isRollingVisual ? (roll.torsoCurl * fDir) : 0));
    fTargetX = pose.footFrontX;
    fTargetY = pose.footFrontY;
    bTargetX = pose.footBackX;
    bTargetY = pose.footBackY;
    fSwing = (typeof pose.armFrontSwing === 'number' && Number.isFinite(pose.armFrontSwing)) ? pose.armFrontSwing : 0.45;
    fElbowA = (typeof pose.armFrontElbow === 'number' && Number.isFinite(pose.armFrontElbow)) ? pose.armFrontElbow : 0.7;
    bSwing = (typeof pose.armBackSwing === 'number' && Number.isFinite(pose.armBackSwing)) ? pose.armBackSwing : -0.25;
    bElbowA = (typeof pose.armBackElbow === 'number' && Number.isFinite(pose.armBackElbow)) ? pose.armBackElbow : 0.4;
  } else if (isRollingVisual && roll) {
    const tuck = roll.legTuck;
    tilt = (typeof lp.torsoTilt === 'number' && Number.isFinite(lp.torsoTilt)) ? lp.torsoTilt : (roll.torsoCurl * fDir);
    fTargetX = hipX + roll.frontFootOffsetX;
    fTargetY = hipY + roll.frontFootOffsetY;
    bTargetX = hipX + roll.backFootOffsetX;
    bTargetY = hipY + roll.backFootOffsetY;
    fSwing = lerpNum(0.22, 0.92, tuck);
    fElbowA = lerpNum(0.55, 1.52, tuck);
    bSwing = lerpNum(-0.08, 0.72, tuck);
    bElbowA = lerpNum(0.48, 1.42, tuck);
  } else if (isAirborne) {
    const air = resolveThermalAirbornePose(lp, hipX, hipY, fDir, bodyAngle, _airPose);
    tilt = air.tilt;
    fTargetX = air.footFrontX;
    fTargetY = air.footFrontY;
    bTargetX = air.footBackX;
    bTargetY = air.footBackY;
    fSwing = air.armFrontSwing;
    fElbowA = air.armFrontElbow;
    bSwing = air.armBackSwing;
    bElbowA = air.armBackElbow;
  } else {
    tilt = (typeof lp.torsoTilt === 'number' && Number.isFinite(lp.torsoTilt)) ? lp.torsoTilt : 0;
    fTargetX = isProne ? (cx - fDir * 32) : (cx + fDir * 5);
    fTargetY = feetY;
    bTargetX = isProne ? (cx - fDir * 28) : (cx - fDir * 5);
    bTargetY = feetY;
  }

  const sinTilt = Math.sin(tilt);
  const cosTilt = Math.cos(tilt);
  if (isProne) {
    hipX = cx - fDir * 8;
    hipY = feetY - 10;
    shX = cx + fDir * 9;
    shY = feetY - 11;
    headX = (lp.head && Number.isFinite(lp.head.x)) ? lp.head.x : (shX + fDir * 9);
    headY = (lp.head && Number.isFinite(lp.head.y)) ? lp.head.y : (shY - 2);
    headR = 6.8;
  } else {
    shX = hipX + sinTilt * 20;
    shY = hipY - cosTilt * 20;
    const hasAttachedHead = Boolean(
      !isRollingVisual && lp.head &&
      Number.isFinite(lp.head.x) && Number.isFinite(lp.head.y) &&
      Math.hypot(lp.head.x - hipX, lp.head.y - hipY) <= 44
    );
    headX = hasAttachedHead ? lp.head.x : (hipX + sinTilt * 32);
    headY = hasAttachedHead ? lp.head.y : (hipY - cosTilt * 32);
    headR = 7.5;
  }

  const thighL = lp.thighLen || 25;
  const shinL = lp.shinLen || 24;
  const allowRaisedLegs = isProne || isRollingVisual;
  const ikF = solveThermalLegIK(hipX, hipY, fTargetX, fTargetY, thighL, shinL, fDir, -1, allowRaisedLegs, _ikFront);
  const ikB = solveThermalLegIK(hipX, hipY, bTargetX, bTargetY, thighL, shinL, fDir, -1, allowRaisedLegs, _ikBack);

  const upperL = lp.upperArmLen || 14;
  const foreL = lp.forearmLen || 13;
  const fElbX = shX + Math.sin(fSwing) * upperL * fDir;
  const fElbY = shY + Math.cos(fSwing) * upperL;
  const fWrX = fElbX + Math.sin(fSwing + fElbowA) * foreL * fDir;
  const fWrY = fElbY + Math.cos(fSwing + fElbowA) * foreL;

  const bElbX = shX + Math.sin(bSwing) * upperL * fDir;
  const bElbY = shY + Math.cos(bSwing) * upperL;
  const bWrX = bElbX + Math.sin(bSwing + bElbowA) * foreL * fDir;
  const bWrY = bElbY + Math.cos(bSwing + bElbowA) * foreL;

  // Pelny obrot ciala (360 Turbo lub przewrot) liczony analitycznie wokol pivota glownego renderera
  const isBodyRotated = Math.abs(bodyAngle) > 0.002;
  const cosB = isBodyRotated ? Math.cos(bodyAngle) : 1;
  const sinB = isBodyRotated ? Math.sin(bodyAngle) : 0;

  if (isBodyRotated) {
    let dx = hipX - pivotX, dy = hipY - pivotY;
    _bodyPts.hipX = pivotX + dx * cosB - dy * sinB;
    _bodyPts.hipY = pivotY + dx * sinB + dy * cosB;
    dx = shX - pivotX; dy = shY - pivotY;
    _bodyPts.shX = pivotX + dx * cosB - dy * sinB;
    _bodyPts.shY = pivotY + dx * sinB + dy * cosB;
    dx = headX - pivotX; dy = headY - pivotY;
    _bodyPts.headX = pivotX + dx * cosB - dy * sinB;
    _bodyPts.headY = pivotY + dx * sinB + dy * cosB;
    dx = ikF.kneeX - pivotX; dy = ikF.kneeY - pivotY;
    _bodyPts.fKneeX = pivotX + dx * cosB - dy * sinB;
    _bodyPts.fKneeY = pivotY + dx * sinB + dy * cosB;
    dx = ikF.footX - pivotX; dy = ikF.footY - pivotY;
    _bodyPts.fFootX = pivotX + dx * cosB - dy * sinB;
    _bodyPts.fFootY = pivotY + dx * sinB + dy * cosB;
    dx = ikB.kneeX - pivotX; dy = ikB.kneeY - pivotY;
    _bodyPts.bKneeX = pivotX + dx * cosB - dy * sinB;
    _bodyPts.bKneeY = pivotY + dx * sinB + dy * cosB;
    dx = ikB.footX - pivotX; dy = ikB.footY - pivotY;
    _bodyPts.bFootX = pivotX + dx * cosB - dy * sinB;
    _bodyPts.bFootY = pivotY + dx * sinB + dy * cosB;
    dx = fElbX - pivotX; dy = fElbY - pivotY;
    _bodyPts.fElbX = pivotX + dx * cosB - dy * sinB;
    _bodyPts.fElbY = pivotY + dx * sinB + dy * cosB;
    dx = fWrX - pivotX; dy = fWrY - pivotY;
    _bodyPts.fWrX = pivotX + dx * cosB - dy * sinB;
    _bodyPts.fWrY = pivotY + dx * sinB + dy * cosB;
    dx = bElbX - pivotX; dy = bElbY - pivotY;
    _bodyPts.bElbX = pivotX + dx * cosB - dy * sinB;
    _bodyPts.bElbY = pivotY + dx * sinB + dy * cosB;
    dx = bWrX - pivotX; dy = bWrY - pivotY;
    _bodyPts.bWrX = pivotX + dx * cosB - dy * sinB;
    _bodyPts.bWrY = pivotY + dx * sinB + dy * cosB;
  } else {
    _bodyPts.hipX = hipX; _bodyPts.hipY = hipY;
    _bodyPts.shX = shX; _bodyPts.shY = shY;
    _bodyPts.headX = headX; _bodyPts.headY = headY;
    _bodyPts.fKneeX = ikF.kneeX; _bodyPts.fKneeY = ikF.kneeY;
    _bodyPts.fFootX = ikF.footX; _bodyPts.fFootY = ikF.footY;
    _bodyPts.bKneeX = ikB.kneeX; _bodyPts.bKneeY = ikB.kneeY;
    _bodyPts.bFootX = ikB.footX; _bodyPts.bFootY = ikB.footY;
    _bodyPts.fElbX = fElbX; _bodyPts.fElbY = fElbY;
    _bodyPts.fWrX = fWrX; _bodyPts.fWrY = fWrY;
    _bodyPts.bElbX = bElbX; _bodyPts.bElbY = bElbY;
    _bodyPts.bWrX = bWrX; _bodyPts.bWrY = bWrY;
  }

  let aimAngle;
  if (typeof lp.aimAngle === 'number' && Number.isFinite(lp.aimAngle)) {
    aimAngle = lp.aimAngle;
  } else if (typeof lp.aimX === 'number' && typeof lp.aimY === 'number') {
    aimAngle = Math.atan2(lp.aimY - shY, lp.aimX - shX);
  } else {
    aimAngle = fDir < 0 ? Math.PI : 0;
  }

  const bufCenterX = cx;
  const bufCenterY = isBodyRotated ? pivotY : (lp.y + rawH * 0.45);
  const bufCtx = getThermalBufferCtx();
  const useBuf = !!bufCtx;
  const tctx = useBuf ? bufCtx : ctx;
  const s = useBuf ? THERMAL_SCALE : 1;
  const ox = useBuf ? (THERMAL_BUF_SIZE * 0.5 - bufCenterX * s) : 0;
  const oy = useBuf ? (THERMAL_BUF_SIZE * 0.5 - bufCenterY * s) : 0;
  const layerAlpha = useBuf ? 1.0 : alpha;

  if (useBuf) {
    tctx.clearRect(0, 0, THERMAL_BUF_SIZE, THERMAL_BUF_SIZE);
  }

  tctx.save();
  try {
    tctx.lineCap = 'round';
    tctx.lineJoin = 'round';

    // Warstwa 1: Miekka poswiata cieplna (halo White-Hot)
    tctx.globalAlpha = 0.24 * layerAlpha;
    drawWhiteHotBodyPass(
      tctx, s, ox, oy, _bodyPts, headR, isProne, fDir,
      20.0, 12.5, 13.0, 11.0, 11.5, 2.8, '#ffffff', false
    );

    // Warstwa 2: Pelna bryla ciala i konczyn (jasna chlodna biel)
    tctx.globalAlpha = 0.72 * layerAlpha;
    drawWhiteHotBodyPass(
      tctx, s, ox, oy, _bodyPts, headR, isProne, fDir,
      14.5, 7.0, 7.5, 5.5, 6.0, 0.0, '#e2e8f0', false
    );

    // Warstwa 3: Goracy rdzen (czysta jaskrawa biel w klatce, szyi, glowie i nasadzie konczyn)
    tctx.globalAlpha = 0.96 * layerAlpha;
    drawWhiteHotBodyPass(
      tctx, s, ox, oy, _bodyPts, headR, isProne, fDir,
      9.0, 4.0, 3.8, 3.0, 3.5, -2.2, '#ffffff', true
    );

    // Brak broni — wylacznie bialy rozblysk strzalu podczas wystrzalu
    if ((lp.muzzleFlashTimer || 0) > 0) {
      const worldAimAngle = aimAngle + bodyAngle;
      const cosA = Math.cos(worldAimAngle);
      const sinA = Math.sin(worldAimAngle);
      const perpX = -sinA;
      const perpY = cosA;
      const flashStartX = ox + (_bodyPts.fWrX + cosA * 18) * s;
      const flashStartY = oy + (_bodyPts.fWrY + sinA * 18) * s;
      const flashTipX = ox + (_bodyPts.fWrX + cosA * 38) * s;
      const flashTipY = oy + (_bodyPts.fWrY + sinA * 38) * s;

      tctx.globalAlpha = 0.35 * layerAlpha;
      tctx.fillStyle = '#e2e8f0';
      tctx.beginPath();
      tctx.arc(flashStartX + cosA * 5 * s, flashStartY + sinA * 5 * s, 9 * s, 0, Math.PI * 2);
      tctx.fill();

      tctx.globalAlpha = 0.95 * layerAlpha;
      tctx.fillStyle = '#ffffff';
      tctx.beginPath();
      tctx.moveTo(flashStartX + perpX * 4.5 * s, flashStartY + perpY * 4.5 * s);
      tctx.lineTo(flashStartX - perpX * 4.5 * s, flashStartY - perpY * 4.5 * s);
      tctx.lineTo(flashTipX, flashTipY);
      tctx.closePath();
      tctx.fill();

      tctx.beginPath();
      tctx.arc(flashStartX + cosA * 3 * s, flashStartY + sinA * 3 * s, 4.5 * s, 0, Math.PI * 2);
      tctx.fill();
    }

    // Biala, miekka struga ciepla napedu (Jetpack / ZRYW / 360 Turbo / Rocket Boots)
    if (isJetActive) {
      const backSign = -fDir;
      const localNozX = backSign * 8.0;
      const localNozY = -1.5;
      const rawNozX = hipX + (localNozX * cosTilt - localNozY * sinTilt);
      const rawNozY = hipY + (localNozX * sinTilt + localNozY * cosTilt);
      const rNozDx = rawNozX - pivotX;
      const rNozDy = rawNozY - pivotY;
      const nozX = ox + (pivotX + rNozDx * cosB - rNozDy * sinB) * s;
      const nozY = oy + (pivotY + rNozDx * sinB + rNozDy * cosB) * s;

      const rawDyn = (lp.raptorFlight && Number.isFinite(lp.raptorFlight.nozzleAngleOffset))
        ? lp.raptorFlight.nozzleAngleOffset
        : 0;
      const rawTheta = fDir * NOZZLE_BACK_TILT_RAD + rawDyn * 0.25;
      const clampedBack = Math.max(NOZZLE_MIN_BACK_TILT_RAD, Math.min(NOZZLE_MAX_BACK_TILT_RAD, rawTheta * fDir));
      const nozAngle = (Math.PI * 0.5) + tilt + fDir * clampedBack + bodyAngle;
      const dirX = Math.cos(nozAngle);
      const dirY = Math.sin(nozAngle);
      const perpX = -dirY;
      const perpY = dirX;
      const flameLen = (isTurboActive ? 30 : (isJuke ? 28 : 18)) * s;

      tctx.globalAlpha = 0.35 * layerAlpha;
      tctx.fillStyle = '#ffffff';
      tctx.beginPath();
      tctx.moveTo(nozX + perpX * 6.5 * s, nozY + perpY * 6.5 * s);
      tctx.lineTo(nozX - perpX * 6.5 * s, nozY - perpY * 6.5 * s);
      tctx.lineTo(nozX + dirX * flameLen, nozY + dirY * flameLen);
      tctx.closePath();
      tctx.fill();

      tctx.globalAlpha = 0.96 * layerAlpha;
      tctx.fillStyle = '#ffffff';
      tctx.beginPath();
      tctx.moveTo(nozX + perpX * 3.0 * s, nozY + perpY * 3.0 * s);
      tctx.lineTo(nozX - perpX * 3.0 * s, nozY - perpY * 3.0 * s);
      tctx.lineTo(nozX + dirX * (flameLen * 0.7), nozY + dirY * (flameLen * 0.7));
      tctx.closePath();
      tctx.fill();
    }

    tctx.globalAlpha = 1.0;
  } finally {
    tctx.restore();
  }

  if (useBuf) {
    ctx.save();
    try {
      ctx.imageSmoothingEnabled = true;
      ctx.globalAlpha = alpha;
      ctx.drawImage(
        _thermalBufCanvas,
        0, 0, THERMAL_BUF_SIZE, THERMAL_BUF_SIZE,
        bufCenterX - THERMAL_HALF_SPAN, bufCenterY - THERMAL_HALF_SPAN, THERMAL_WORLD_SPAN, THERMAL_WORLD_SPAN
      );
      ctx.globalAlpha = 1.0;
    } finally {
      ctx.restore();
    }
  }
}

export function updateAndDrawArena2ThermalXray(ctx, lp, kitbashProps, hideLegacy) {
  if (!ctx || !lp) return;
  if (lp.isBot || lp.isRemote || lp.isZombie || lp.isDead || lp.dead || (typeof lp.hp === 'number' && lp.hp <= 0)) {
    _thermalAlpha = 0;
    return;
  }

  const pw = lp.w || 24;
  const rawH = (lp.staggerTimer > 0) ? 15 : (lp.isProne ? (lp.hitboxHeight || 26) : (lp.h || 70));
  const cx = lp.x + pw * 0.5;
  const torsoCy = lp.y + rawH * 0.45;

  const isOccluded = (hideLegacy && Array.isArray(kitbashProps) && kitbashProps.length > 0)
    ? (isPointInsideArena2TunnelCollisionInterior(cx, torsoCy) && isPointOccludedByForegroundProps(cx, torsoCy, kitbashProps))
    : isEntityInsideArena2Tunnel(lp, ARENA_2_LABYRINTH_V8.tunnelSegments);

  if (hideLegacy && Array.isArray(kitbashProps) && kitbashProps.length > 0) {
    _thermalAlpha = isOccluded ? Math.min(1, _thermalAlpha + 0.16) : Math.max(0, _thermalAlpha - 0.16);
    if (_thermalAlpha > 0.01) {
      drawLocalPlayerThermalVision(ctx, lp, _thermalAlpha);
    }
  } else if (isOccluded) {
    _thermalAlpha = 1;
    drawLocalPlayerThermalVision(ctx, lp, 1);
  } else {
    _thermalAlpha = 0;
  }
}
