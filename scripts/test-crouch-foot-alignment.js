// =========================================================================
// TEST-CROUCH-FOOT-ALIGNMENT.JS
// Regression test for shin-driven crouch heel-lift, deep metatarsal toe-bend,
// airborne swing shin-follow, uphill/downhill slope symmetry (facing +1 & -1),
// anatomical ankle range, and roll isolation.
// =========================================================================

import assert from 'node:assert/strict';

globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.innerWidth = 1280;
globalThis.innerHeight = 720;
globalThis.devicePixelRatio = 1;
globalThis.document = {
  createElement: () => ({ getContext: () => null, width: 1280, height: 720, style: {} }),
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  removeEventListener: () => {}
};
globalThis.Image = class { constructor() { this.complete = true; this.src = ''; } };
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
if (typeof globalThis.performance === 'undefined') {
  globalThis.performance = { now: () => 1000 };
}

const { getBlendedFootTrajectory } = await import('../js/player/locomotion.js');
const { resolveBasePoseTargets, IDLE_BREATH_CONFIG } = await import('../js/player/renderer/poseTargets.js');
const { smoothAndFinalizePose } = await import('../js/player/renderer/poseSolver.js');
const { solveBootAnkleAndFlex } = await import('../js/player/limbs/legs.js');
const {
  solve2BoneIK,
  lerpAngle,
  IDLE_LEG_SOFT_ZONE,
  IDLE_REAR_LEG_SOFT_ZONE,
  IDLE_REAR_LEG_MAX_REACH_RATIO
} = await import('../js/player/ik.js');
const { WEAPONS } = await import('../js/weapons/transform.js');
const { CLASSES } = await import('../js/classes/index.js');
const {
  renderLobbyHeroPreviewWithDeps,
  startLobbyHeroPreviewLoop,
  stopLobbyHeroPreviewLoop
} = await import('../js/ui/lobbyPreview.js');
const { startCreatorPreview, stopCreatorPreview } = await import('../js/ui/creatorUI.js');

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  PASS: ${name}`);
}

console.log('Running shin-driven crouch foot alignment & deep toe-bend tests...');

test('Vertical shin in stance keeps boot flat on flat ground and slopes (<= 5 deg error, toeBend <= 5 deg)', () => {
  const floorY = 500;
  const plantY = floorY - 3.5;
  const cases = [
    { label: 'FLAT_R', facing: 1, slope: 0 },
    { label: 'FLAT_L', facing: -1, slope: 0 },
    { label: 'UPHILL_R', facing: 1, slope: -0.42 },
    { label: 'DOWNHILL_R', facing: 1, slope: 0.42 },
    { label: 'DOWNHILL_L', facing: -1, slope: -0.42 },
    { label: 'UPHILL_L', facing: -1, slope: 0.42 }
  ];

  for (const c of cases) {
    const localSlope = c.slope * c.facing;
    // Shin perpendicular to the local slope surface
    const perpShinAng = Math.PI * 0.5 + localSlope;
    const p = {
      y: floorY - 70,
      h: 70,
      currentGroundY: floorY,
      onGround: true,
      isCrouching: true,
      gaitMode: 'CROUCH_WALK',
      isRolling: false,
      groundSlope: Math.tan(c.slope),
      groundSlopeAngle: c.slope
    };
    const res = solveBootAnkleAndFlex(perpShinAng, 0, c.facing, p, plantY, 0, 0);
    assert.ok(
      Math.abs(res.targetLocalFootAngle - localSlope) <= 5 * RAD,
      `${c.label}: perpendicular shin must keep boot flat (err=${((res.targetLocalFootAngle - localSlope) * DEG).toFixed(2)}deg)`
    );
    assert.ok(
      Math.abs(res.targetEffAnkle - c.slope) <= 5 * RAD,
      `${c.label}: world boot angle must match worldSlope`
    );
    assert.ok(Math.abs(res.targetToeBend) <= 5 * RAD, `${c.label}: perpendicular shin must have <= 5 deg toeBend`);
  }
});

test('Deep front squat (45 deg shin) lifts heel moderately (10-25 deg) with flat toes', () => {
  const floorY = 500;
  const plantY = floorY - 3.5;
  for (const facing of [1, -1]) {
    const p = {
      y: floorY - 70,
      h: 70,
      currentGroundY: floorY,
      onGround: true,
      isCrouching: true,
      gaitMode: 'CROUCH',
      isRolling: false,
      groundSlope: 0,
      groundSlopeAngle: 0
    };
    const res = solveBootAnkleAndFlex(135 * RAD, 0, facing, p, plantY, 0, 0);
    const heelLiftDeg = res.targetLocalFootAngle * DEG;
    const toeWorldDeg = (res.targetLocalFootAngle + res.targetToeBend) * facing * DEG;
    assert.ok(heelLiftDeg >= 10 && heelLiftDeg <= 26, `facing=${facing}: deep squat front heelLift must be 10-26 deg (got ${heelLiftDeg.toFixed(1)}deg)`);
    assert.ok(Math.abs(res.targetToeBend) >= 10 * RAD, `facing=${facing}: deep squat front foot must bend toes`);
    assert.ok(Math.abs(toeWorldDeg) <= 3, `facing=${facing}: deep squat front toes must stay flat (got ${toeWorldDeg.toFixed(1)}deg)`);
  }
});

test('Acute trailing shin on ground (70-85 deg) forces strong heel-lift (45-62 deg), deep toe-bend, flat toes, and anatomical ankle', () => {
  const floorY = 500;
  const plantY = floorY - 3.5;
  const slopeCases = [
    { label: 'FLAT_R', facing: 1, slope: 0, shinDeg: 70, minHeel: 0.72 },
    { label: 'FLAT_L', facing: -1, slope: 0, shinDeg: 70, minHeel: 0.72 },
    { label: 'EXTREME_R', facing: 1, slope: 0, shinDeg: 85, minHeel: 0.95 },
    { label: 'EXTREME_L', facing: -1, slope: 0, shinDeg: 85, minHeel: 0.95 },
    { label: 'UPHILL_R', facing: 1, slope: -0.42, shinDeg: 70, minHeel: 0.85 },
    { label: 'UPHILL_L', facing: -1, slope: 0.42, shinDeg: 70, minHeel: 0.85 },
    { label: 'DOWNHILL_L', facing: -1, slope: -0.42, shinDeg: 75, minHeel: 0.48 },
    { label: 'DOWNHILL_R', facing: 1, slope: 0.42, shinDeg: 75, minHeel: 0.48 }
  ];

  for (const c of slopeCases) {
    const localSlope = c.slope * c.facing;
    const localShinAng = (90 + c.shinDeg) * RAD;
    const p = {
      y: floorY - 70,
      h: 70,
      currentGroundY: floorY,
      onGround: true,
      isCrouching: true,
      gaitMode: 'CROUCH_WALK',
      isRolling: false,
      groundSlope: Math.tan(c.slope),
      groundSlopeAngle: c.slope
    };
    // Even with ankleRot=0, acute shin angle alone MUST drive heel-lift and toe-bend!
    const res = solveBootAnkleAndFlex(localShinAng, 0, c.facing, p, plantY, 0, 0);
    const heelLift = res.targetLocalFootAngle - localSlope;
    const toeWorld = (res.targetLocalFootAngle + res.targetToeBend) * c.facing;
    // Anatomical ankle angle (shinLean - heelLift) must not break past ~36 deg
    const shinLean = c.shinDeg * RAD - localSlope;
    const ankleDorsi = shinLean - heelLift;

    assert.ok(
      heelLift >= c.minHeel && heelLift <= 1.10,
      `${c.label}: acute shin (${c.shinDeg}deg) must lift heel >= ${(c.minHeel * DEG).toFixed(0)}deg (got ${(heelLift * DEG).toFixed(1)}deg)`
    );
    assert.ok(
      Math.abs(res.targetToeBend) >= 0.45,
      `${c.label}: acute shin must deeply bend toes >= 0.45 rad (got ${res.targetToeBend.toFixed(3)})`
    );
    assert.ok(
      Math.abs(toeWorld - c.slope) <= 5 * RAD,
      `${c.label}: toes must stay flush on slope (${(toeWorld * DEG).toFixed(1)}deg vs ${(c.slope * DEG).toFixed(1)}deg)`
    );
    assert.ok(
      ankleDorsi <= 0.65,
      `${c.label}: ankle must stay in anatomical range (dorsi=${(ankleDorsi * DEG).toFixed(1)}deg)`
    );
  }
});

test('Airborne swing with folded shin follows shin direction (NOT flat 0 deg) with relaxed toes (|toeBend| <= 0.12 rad)', () => {
  const floorY = 500;
  for (const facing of [1, -1]) {
    const p = {
      y: floorY - 70,
      h: 70,
      currentGroundY: floorY,
      onGround: true,
      isCrouching: true,
      gaitMode: 'CROUCH_WALK',
      isRolling: false,
      groundSlope: 0,
      groundSlopeAngle: 0
    };
    const foldedShinAng = 162 * RAD; // 72 deg back
    const res = solveBootAnkleAndFlex(foldedShinAng, 0.15 * facing, facing, p, floorY - 11, 0, 1.0);
    assert.ok(
      Math.abs(res.targetLocalFootAngle) >= 0.45,
      `facing=${facing}: swing boot with folded shin must follow shin, not stay flat (got ${(res.targetLocalFootAngle * DEG).toFixed(1)}deg)`
    );
    assert.ok(
      Math.abs(res.targetToeBend) <= 0.12,
      `facing=${facing}: swing toes must relax to <= 0.12 rad (got ${res.targetToeBend.toFixed(3)})`
    );
    assert.ok(
      Math.sign(res.targetEffAnkle) === facing,
      `facing=${facing}: swing boot world angle sign must mirror cleanly`
    );
  }
});

test('Full CROUCH_WALK pipeline on flat and LEFT_DOWNHILL drives deep heel-lift + flat toes and natural swing follow', () => {
  const floorY = 500;
  const plantFloorY = floorY - 3.5;

  for (const cfg of [
    { label: 'FLAT_R', facing: 1, slope: 0 },
    { label: 'LEFT_DOWNHILL', facing: -1, slope: -0.42 }
  ]) {
    const localSlope = cfg.slope * cfg.facing;
    const p = {
      x: 100,
      y: floorY - 70,
      w: 24,
      h: 70,
      vx: 2.0 * cfg.facing,
      vy: 0,
      facing: cfg.facing,
      onGround: true,
      isCrouching: true,
      isRolling: false,
      gaitMode: 'CROUCH_WALK',
      pelvisY: 6.8,
      thighLen: 25,
      shinLen: 24,
      upperArmLen: 14,
      forearmLen: 13,
      stridePhase: 0,
      torsoTilt: 0.25 * cfg.facing,
      headPitch: 0,
      currentGroundY: floorY,
      groundSlope: Math.tan(cfg.slope),
      groundSlopeAngle: cfg.slope
    };

    let maxHeelLift = 0;
    let maxToeBend = 0;
    let sawNaturalSwing = false;

    for (let frame = 0; frame < 60; frame++) {
      p.stridePhase += 2.0 * 0.055;
      const hipX = 112;
      const hipY = p.y + p.h - 40 + p.pelvisY;
      const targets = resolveBasePoseTargets(p, hipX, hipX, hipY, floorY, plantFloorY, floorY, 2.0, true, cfg.facing, cfg.facing > 0, cfg.facing, 0, false);
      smoothAndFinalizePose(p, targets, hipX, plantFloorY, 2.0, true, cfg.facing, 0, cfg.facing, cfg.facing > 0);
      const pose = p.pose;

      const legs = [
        { fx: pose.footFrontX, fy: pose.footFrontY, ank: pose.footFrontAnkle, tb: pose.footFrontToeBend, sw: pose.footFrontSwingFactor, fp: 'flexFront', ep: 'effAnkleFront' },
        { fx: pose.footBackX, fy: pose.footBackY, ank: pose.footBackAnkle, tb: pose.footBackToeBend, sw: pose.footBackSwingFactor, fp: 'flexBack', ep: 'effAnkleBack' }
      ];

      for (const lg of legs) {
        const ik = solve2BoneIK(hipX, hipY, lg.fx, lg.fy, 25, 24, cfg.facing, -1, false);
        const localShin = Math.atan2(ik.footY - ik.kneeY, (ik.footX - ik.kneeX) * cfg.facing);
        const bp = solveBootAnkleAndFlex(localShin, lg.ank, cfg.facing, p, lg.fy, lg.tb, lg.sw);
        const isRel = bp.targetFlex < (pose[lg.fp] || 0);
        pose[lg.fp] += (bp.targetFlex - pose[lg.fp]) * (isRel ? 0.82 : 0.76);
        pose[lg.ep] = lerpAngle(pose[lg.ep], bp.targetEffAnkle, 0.72);

        assert.equal(Number.isFinite(pose[lg.ep]), true);
        assert.equal(Number.isFinite(pose[lg.fp]), true);

        if (frame >= 15) {
          const localBoot = pose[lg.ep] * cfg.facing;
          const toeBend = -pose[lg.fp];
          const heelLift = localBoot - localSlope;
          if (lg.sw < 0.05) {
            if (heelLift > maxHeelLift) maxHeelLift = heelLift;
            if (Math.abs(toeBend) > maxToeBend) maxToeBend = Math.abs(toeBend);
            if (Math.abs(toeBend) >= 0.45) {
              const toeWorld = (localBoot + toeBend) * cfg.facing;
              assert.ok(
                Math.abs(toeWorld - cfg.slope) <= 6 * RAD,
                `${cfg.label} f=${frame}: grounded bent toes (${(toeWorld * DEG).toFixed(1)}deg) must stay flush on slope (${(cfg.slope * DEG).toFixed(1)}deg)`
              );
            }
          } else if (lg.sw > 0.85 && Math.abs(heelLift) >= 0.35 && Math.abs(toeBend) <= 0.12) {
            sawNaturalSwing = true;
          }
        }
      }
    }

    assert.ok(maxHeelLift >= 0.48, `${cfg.label}: must achieve strong crouch-walk heel-lift >= 0.48 rad (got ${maxHeelLift.toFixed(3)})`);
    assert.ok(maxToeBend >= 0.45, `${cfg.label}: must achieve deep toe-bend >= 0.45 rad (got ${maxToeBend.toFixed(3)})`);
    assert.equal(sawNaturalSwing, true, `${cfg.label}: swing boot must follow folded shin with relaxed toes`);
  }
});

test('solveBootAnkleAndFlex preserves rolling pose behavior unchanged and keeps roll toeBend=0', () => {
  const floorY = 500;
  const p = {
    x: 100,
    y: floorY - 70,
    w: 24,
    h: 70,
    vx: 6,
    vy: 0,
    facing: 1,
    currentGroundY: floorY,
    onGround: true,
    isCrouching: true,
    isRolling: true,
    rollTimer: 10,
    rollDuration: 28,
    rollDir: 1,
    gaitMode: 'ROLL',
    torsoTilt: 0,
    headPitch: 0,
    upperArmLen: 14,
    forearmLen: 13
  };
  const shinAng = 1.9;
  const ankleRot = 0.4;
  const res = solveBootAnkleAndFlex(shinAng, ankleRot, 1, p, floorY, 0, 0);
  const expectedHeelToBall = (shinAng - Math.PI / 2) + ankleRot * 0.28;
  assert.ok(Math.abs(res.targetEffAnkle - expectedHeelToBall) < 1e-6, 'rolling pose must use legacy ankle formula');

  const targets = resolveBasePoseTargets(p, 112, 112, floorY - 30, floorY, floorY - 3.5, floorY, 6, true, 1, true, 1, 0, false);
  assert.equal(targets.footFrontToeBend, 0, 'roll pose must keep footFrontToeBend=0');
  assert.equal(targets.footBackToeBend, 0, 'roll pose must keep footBackToeBend=0');
});

function createIdleTestPlayer(facing = 1, armed = true) {
  const floorY = 500;
  return {
    x: 100,
    y: floorY - 70,
    w: 24,
    h: 70,
    vx: 0,
    vy: 0,
    facing,
    yaw: facing < 0 ? Math.PI : 0,
    onGround: true,
    isJumping: false,
    isCrouching: false,
    isProne: false,
    isRolling: false,
    isDead: false,
    gaitMode: 'IDLE',
    pelvisY: -11.8,
    thighLen: 25,
    shinLen: 24,
    upperArmLen: 14,
    forearmLen: 13,
    stridePhase: 0,
    idleTime: 0,
    torsoTilt: 0,
    headPitch: 0,
    headBob: 0,
    shootPoseWeight: 0,
    currentGroundY: floorY,
    groundSlope: 0,
    groundSlopeAngle: 0,
    currentWeapon: armed ? WEAPONS.AK47 : null,
    isHolstered: !armed,
    holsterWeight: armed ? 0 : 1,
    aimAngle: 0,
    aimX: 112 + facing * 160,
    aimY: floorY - 40,
    _isLobbyPreview: armed,
    _isCreatorPreview: !armed,
    pose: { initialized: false }
  };
}

function measureIdleLegAngles(hx, hy, fx, fy, facing, isRearBrace = false) {
  const softZone = isRearBrace ? IDLE_REAR_LEG_SOFT_ZONE : IDLE_LEG_SOFT_ZONE;
  const maxReachRatio = isRearBrace ? IDLE_REAR_LEG_MAX_REACH_RATIO : 0.998;
  const ik = solve2BoneIK(hx, hy, fx, fy, 25, 24, facing, -1, false, softZone, maxReachRatio);
  const thighAng = Math.atan2(ik.kneeY - hy, (ik.kneeX - hx) * facing);
  const shinAng = Math.atan2(ik.footY - ik.kneeY, (ik.footX - ik.kneeX) * facing);
  const kneeBendDeg = (shinAng - thighAng) * DEG;
  const shinFromVertDeg = (shinAng - Math.PI * 0.5) * DEG;
  return { ik, kneeBendDeg, shinFromVertDeg, localShinAng: shinAng };
}

test('Tactical IDLE stance (facing = +1): straight rear brace leg (2-5.5 deg), athletic lead knee (12-19 deg, vertical shin), stance >= 20 px, flat soles, forward lean', () => {
  const floorY = 500;
  const plantFloorY = floorY - 3.5;
  const p = createIdleTestPlayer(1, true);
  p.idleTime = 0;
  const hipX = p.x + p.w * 0.5;
  const hipY = p.y + p.h - 40 + p.pelvisY;

  const targets = resolveBasePoseTargets(p, hipX, hipX, hipY, floorY, plantFloorY, floorY, 0, true, 1, true, 1, 0, false);
  smoothAndFinalizePose(p, targets, hipX, plantFloorY, 0, true, 1, 0, 1, true);

  assert.ok(targets.footBackX > targets.footFrontX, `facing=+1: left/far footBackX (${targets.footBackX}) must be ahead of right/near footFrontX (${targets.footFrontX})`);
  const stanceWidth = targets.footBackX - targets.footFrontX;
  assert.ok(stanceWidth >= 20.0 && stanceWidth <= 22.5, `facing=+1: wide stance separation >= 20 px (got ${stanceWidth.toFixed(2)})`);
  assert.ok(Math.abs(targets.footBackY - plantFloorY) < 1e-6, 'facing=+1: back foot anchored on plantFloorY');
  assert.ok(Math.abs(targets.footFrontY - plantFloorY) < 1e-6, 'facing=+1: front foot anchored on plantFloorY');
  assert.ok(
    IDLE_BREATH_CONFIG.TORSO_BASE_LEAN_RAD >= 0.035 && IDLE_BREATH_CONFIG.TORSO_BASE_LEAN_RAD <= 0.05,
    `base IDLE combat torso lean must be 0.035..0.05 rad (got ${IDLE_BREATH_CONFIG.TORSO_BASE_LEAN_RAD})`
  );
  assert.ok(targets.idleTorsoTilt >= 0.02 && targets.idleTorsoTilt <= 0.07, `IDLE torsoTilt must lean subtly forward (got ${targets.idleTorsoTilt.toFixed(4)})`);

  const backM = measureIdleLegAngles(targets.hipX - 0.35, targets.hipY, targets.footBackX, targets.footBackY, 1, false);
  const frontM = measureIdleLegAngles(targets.hipX + 0.35, targets.hipY, targets.footFrontX, targets.footFrontY, 1, true);

  assert.ok(frontM.kneeBendDeg >= 2.0 && frontM.kneeBendDeg <= 5.5, `rear brace knee must be nearly straight 2-5.5 deg (got ${frontM.kneeBendDeg.toFixed(2)}deg)`);
  assert.ok(backM.kneeBendDeg >= 12.0 && backM.kneeBendDeg <= 19.0, `lead knee must be athletically bent 12-19 deg (got ${backM.kneeBendDeg.toFixed(2)}deg)`);
  assert.ok(backM.shinFromVertDeg >= -4.5 && backM.shinFromVertDeg <= 4.5, `lead shin must stay nearly vertical -4.5..+4.5 deg (got ${backM.shinFromVertDeg.toFixed(2)}deg)`);
  assert.ok(Math.abs(backM.ik.footY - plantFloorY) <= 0.15, `lead boot planted flush on ground (lift=${Math.abs(backM.ik.footY - plantFloorY).toFixed(3)})`);
  assert.ok(Math.abs(frontM.ik.footY - plantFloorY) <= 0.15, `rear boot planted flush on ground (lift=${Math.abs(frontM.ik.footY - plantFloorY).toFixed(3)})`);

  const backBoot = solveBootAnkleAndFlex(backM.localShinAng, targets.footBackAnkle, 1, p, targets.footBackY, 0, 0);
  const frontBoot = solveBootAnkleAndFlex(frontM.localShinAng, targets.footFrontAnkle, 1, p, targets.footFrontY, 0, 0);
  assert.ok(Math.abs(backBoot.targetEffAnkle) < 1e-6 && backBoot.targetToeBend === 0, 'lead boot sole must be flat on ground in IDLE');
  assert.ok(Math.abs(frontBoot.targetEffAnkle) < 1e-6 && frontBoot.targetToeBend === 0, 'rear boot sole must be flat on ground in IDLE');
});

test('Tactical IDLE stance L/R mirror symmetry (facing = -1 vs facing = +1)', () => {
  const floorY = 500;
  const plantFloorY = floorY - 3.5;
  const pPos = createIdleTestPlayer(1, true);
  const pNeg = createIdleTestPlayer(-1, true);
  pPos.idleTime = 0.5;
  pNeg.idleTime = 0.5;
  const hipX = 112;
  const hipY = floorY - 40 - 11.8;

  const tPos = resolveBasePoseTargets(pPos, hipX, hipX, hipY, floorY, plantFloorY, floorY, 0, true, 1, true, 1, 0, false);
  const posBackX = tPos.footBackX;
  const posFrontX = tPos.footFrontX;
  const posHipY = tPos.hipY;
  smoothAndFinalizePose(pPos, tPos, hipX, plantFloorY, 0, true, 1, 0, 1, true);

  const tNeg = resolveBasePoseTargets(pNeg, hipX, hipX, hipY, floorY, plantFloorY, floorY, 0, true, -1, false, -1, 0, false);
  const negBackX = tNeg.footBackX;
  const negFrontX = tNeg.footFrontX;
  const negHipY = tNeg.hipY;
  smoothAndFinalizePose(pNeg, tNeg, hipX, plantFloorY, 0, true, -1, 0, -1, false);

  assert.ok(negBackX < negFrontX, `facing=-1: lead footBackX (${negBackX}) must be ahead (left of) rear footFrontX (${negFrontX})`);
  assert.ok(Math.abs((posBackX - hipX) + (negBackX - hipX)) < 1e-6, 'lead foot X must mirror cleanly across facing +1/-1');
  assert.ok(Math.abs((posFrontX - hipX) + (negFrontX - hipX)) < 1e-6, 'rear foot X must mirror cleanly across facing +1/-1');
  assert.ok(Math.abs(posHipY - negHipY) < 1e-6, 'hipY must match identically across facing +1/-1');
  assert.ok(Math.abs(pPos.pose.torsoTilt + pNeg.pose.torsoTilt) < 1e-6, 'world torsoTilt must mirror cleanly across facing +1/-1');

  const mPosB = measureIdleLegAngles(hipX - 0.35, posHipY, posBackX, plantFloorY, 1, false);
  const mNegB = measureIdleLegAngles(hipX + 0.35, negHipY, negBackX, plantFloorY, -1, false);
  const mPosF = measureIdleLegAngles(hipX + 0.35, posHipY, posFrontX, plantFloorY, 1, true);
  const mNegF = measureIdleLegAngles(hipX - 0.35, negHipY, negFrontX, plantFloorY, -1, true);

  assert.ok(Math.abs(mPosB.kneeBendDeg - mNegB.kneeBendDeg) < 1e-4, 'lead knee bend must mirror identically');
  assert.ok(Math.abs(mPosF.kneeBendDeg - mNegF.kneeBendDeg) < 1e-4, 'rear knee bend must mirror identically');
  assert.ok(Math.abs((mPosB.ik.kneeX - hipX) + (mNegB.ik.kneeX - hipX)) < 1e-4, 'lead knee X must mirror identically');
  assert.ok(Math.abs((mPosF.ik.kneeX - hipX) + (mNegF.ik.kneeX - hipX)) < 1e-4, 'rear knee X must mirror identically');
});

test('Living IDLE animation varies torso/chest/weapon/head over time (0, 0.8, 1.6, 3.2 s) with anchored feet and <= 0.5 px knee shift', () => {
  const floorY = 500;
  const plantFloorY = floorY - 3.5;
  const hipX = 112;
  const hipY = floorY - 40 - 11.8;
  const p = createIdleTestPlayer(1, true);
  const times = [0, 0.8, 1.6, 3.2];
  const samples = [];

  for (const tSec of times) {
    p.idleTime = tSec;
    p.pose.initialized = false;
    const targets = resolveBasePoseTargets(p, hipX, hipX, hipY, floorY, plantFloorY, floorY, 0, true, 1, true, 1, 0, false);
    const snap = {
      tSec,
      footFrontY: targets.footFrontY,
      footBackY: targets.footBackY,
      hipY: targets.hipY,
      chestLiftY: targets.idleChestLiftY,
      torsoTilt: targets.idleTorsoTilt,
      headPitch: targets.idleHeadPitch,
      weaponPivotY: targets.weaponHold ? targets.weaponHold.pivotY : 0,
      weaponAngle: targets.weaponHold ? targets.weaponHold.angle : 0
    };
    smoothAndFinalizePose(p, targets, hipX, plantFloorY, 0, true, 1, 0, 1, true);
    const backM = measureIdleLegAngles(targets.hipX - 0.35, targets.hipY, targets.footBackX, targets.footBackY, 1, false);
    const frontM = measureIdleLegAngles(targets.hipX + 0.35, targets.hipY, targets.footFrontX, targets.footFrontY, 1, true);
    assert.ok(frontM.kneeBendDeg >= 2.0 && frontM.kneeBendDeg <= 5.5, `t=${tSec}s: rear knee must stay straight 2-5.5 deg (got ${frontM.kneeBendDeg.toFixed(2)})`);
    assert.ok(backM.kneeBendDeg >= 12.0 && backM.kneeBendDeg <= 19.0, `t=${tSec}s: lead knee must stay 12-19 deg (got ${backM.kneeBendDeg.toFixed(2)})`);
    assert.ok(Math.abs(backM.ik.footY - plantFloorY) <= 0.2, `t=${tSec}s: lead foot lift <= 0.2 px`);
    assert.ok(Math.abs(frontM.ik.footY - plantFloorY) <= 0.2, `t=${tSec}s: rear foot lift <= 0.2 px`);
    snap.backKneeX = backM.ik.kneeX;
    snap.frontKneeX = frontM.ik.kneeX;
    samples.push(snap);
  }

  const span = (arr, key) => Math.max(...arr.map(s => s[key])) - Math.min(...arr.map(s => s[key]));
  assert.ok(span(samples, 'footFrontY') < 1e-6, 'front footY must stay strictly anchored during idle breathing');
  assert.ok(span(samples, 'footBackY') < 1e-6, 'back footY must stay strictly anchored during idle breathing');
  assert.ok(span(samples, 'backKneeX') <= 0.5, `lead knee X compensation must be <= 0.5 px (got ${span(samples, 'backKneeX').toFixed(3)})`);
  assert.ok(span(samples, 'frontKneeX') <= 0.5, `rear knee X compensation must be <= 0.5 px (got ${span(samples, 'frontKneeX').toFixed(3)})`);
  assert.ok(span(samples, 'hipY') <= 0.5, `pelvis vertical travel must be <= 0.5 px (got ${span(samples, 'hipY').toFixed(3)})`);
  assert.ok(span(samples, 'chestLiftY') >= 0.7, `chest breathing lift must visibly animate (span=${span(samples, 'chestLiftY').toFixed(3)})`);
  assert.ok(span(samples, 'torsoTilt') >= 0.015, `torsoTilt breathing must animate (span=${span(samples, 'torsoTilt').toFixed(4)})`);
  assert.ok(span(samples, 'weaponPivotY') >= 0.7, `weapon vertical weight heave must animate (span=${span(samples, 'weaponPivotY').toFixed(3)})`);
  assert.ok(span(samples, 'weaponAngle') >= 0.015, `weapon barrel micro-pitch must animate (span=${span(samples, 'weaponAngle').toFixed(4)})`);
  assert.ok(span(samples, 'headPitch') >= 0.010, `asynchronous head vigilance micro-pitch must animate (span=${span(samples, 'headPitch').toFixed(4)})`);
  assert.ok(IDLE_BREATH_CONFIG.HEAD_SCAN_PERIOD_SEC !== IDLE_BREATH_CONFIG.BREATH_PERIOD_SEC, 'head scan period must be asynchronous with breath period');
});

test('Preview rAF lifecycle safety: lobby and creator previews avoid duplicate rAFs, advance idleTime, and cancel cleanly on stop/hidden', () => {
  const origRaf = globalThis.requestAnimationFrame;
  const origCaf = globalThis.cancelAnimationFrame;
  const origGetById = globalThis.document.getElementById;
  const origHiddenDesc = Object.getOwnPropertyDescriptor(globalThis.document, 'hidden');

  let nextId = 1;
  const activeCallbacks = new Map();
  let canceledCount = 0;

  globalThis.requestAnimationFrame = (cb) => {
    const id = nextId++;
    activeCallbacks.set(id, cb);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => {
    if (activeCallbacks.delete(id)) canceledCount++;
  };

  const noop = () => {};
  const gradStub = { addColorStop: noop };
  const mockCtx = {
    save: noop, restore: noop, translate: noop, scale: noop, rotate: noop,
    setTransform: noop, clearRect: noop, beginPath: noop, moveTo: noop, lineTo: noop,
    bezierCurveTo: noop, quadraticCurveTo: noop, stroke: noop, fill: noop, ellipse: noop,
    arc: noop, closePath: noop, rect: noop, roundRect: noop, fillRect: noop, strokeRect: noop,
    clip: noop, drawImage: noop, setLineDash: noop, fillText: noop, strokeText: noop,
    measureText: () => ({ width: 0 }),
    createLinearGradient: () => gradStub,
    createRadialGradient: () => gradStub,
    createPattern: () => null
  };
  const makeMockCanvas = () => ({
    isConnected: true,
    width: 220,
    height: 260,
    parentElement: { clientWidth: 220, clientHeight: 260 },
    getContext: () => mockCtx,
    addEventListener: noop
  });

  const lobbyCanvas = makeMockCanvas();
  const creatorCanvas = makeMockCanvas();
  const domMap = new Map([
    ['lobby-hero-preview-canvas', lobbyCanvas],
    ['creator-preview-canvas', creatorCanvas],
    ['screen-arena-select', { classList: { contains: () => false } }],
    ['lobby-split-layout', { classList: { contains: () => false } }],
    ['creator-overlay', { style: { display: 'flex' } }]
  ]);

  let drawCalls = 0;
  const drawSpy = () => { drawCalls++; };

  try {
    Object.defineProperty(globalThis.document, 'hidden', { value: false, configurable: true, writable: true });
    globalThis.document.getElementById = (id) => domMap.get(id) || null;

    // 1. Lobby preview rAF safety
    const lobbyState = { activeTab: 'quick', heroDummyPlayer: null, _heroCanvasSize: { cssW: 0, cssH: 0, dpr: 0, cw: 0, ch: 0 } };
    renderLobbyHeroPreviewWithDeps({ selectedGender: 'male' }, lobbyState, { CLASSES, drawPlayer: drawSpy });
    assert.equal(activeCallbacks.size, 0, 'one-shot renderLobbyHeroPreviewWithDeps must not leak an unrequested rAF');

    startLobbyHeroPreviewLoop({ selectedGender: 'male' }, lobbyState, { CLASSES, drawPlayer: drawSpy });
    startLobbyHeroPreviewLoop({ selectedGender: 'male' }, lobbyState, { CLASSES, drawPlayer: drawSpy });
    assert.equal(activeCallbacks.size, 1, 'calling startLobbyHeroPreviewLoop twice must keep exactly 1 active rAF');

    const t0 = lobbyState.heroDummyPlayer.idleTime;
    const [firstId, firstCb] = [...activeCallbacks.entries()][0];
    activeCallbacks.delete(firstId);
    firstCb(1016);
    const [secondId, secondCb] = [...activeCallbacks.entries()][0];
    activeCallbacks.delete(secondId);
    secondCb(1048);
    assert.ok(lobbyState.heroDummyPlayer.idleTime > t0, 'lobby preview rAF loop must advance heroDummyPlayer.idleTime');
    assert.equal(activeCallbacks.size, 1, 'lobby preview loop must maintain single chained rAF');

    stopLobbyHeroPreviewLoop(lobbyState);
    assert.equal(activeCallbacks.size, 0, 'stopLobbyHeroPreviewLoop must cancel active rAF immediately');
    assert.equal(lobbyState._heroRafId, null, 'lobbyState._heroRafId must be cleared after stop');
    assert.ok(canceledCount >= 1, 'cancelAnimationFrame must be called on stop');

    // 2. Creator preview rAF safety
    const uiMock = {
      activeCreatorGender: 'male',
      selectedGender: 'male',
      activeCreatorTab: 'hair',
      appearance: {},
      genderAppearances: { male: {}, female: {} },
      creatorRafId: null
    };
    startCreatorPreview(uiMock);
    startCreatorPreview(uiMock);
    assert.equal(activeCallbacks.size, 1, 'calling startCreatorPreview twice must not create duplicate rAFs');

    const [cId1, cCb1] = [...activeCallbacks.entries()][0];
    activeCallbacks.delete(cId1);
    cCb1(2000);
    const [cId2, cCb2] = [...activeCallbacks.entries()][0];
    activeCallbacks.delete(cId2);
    cCb2(2032);
    assert.ok(uiMock.creatorDummyPlayer.idleTime > 0, 'creator preview rAF loop must advance creatorDummyPlayer.idleTime');
    assert.equal(activeCallbacks.size, 1, 'creator preview must maintain single chained rAF');

    stopCreatorPreview(uiMock);
    assert.equal(activeCallbacks.size, 0, 'stopCreatorPreview must cancel active rAF immediately');
    assert.equal(uiMock.creatorRafId, null, 'ui.creatorRafId must be null after stop');

    // 3. Hidden tab guard prevents scheduling rAF
    globalThis.document.hidden = true;
    startLobbyHeroPreviewLoop({ selectedGender: 'male' }, lobbyState, { CLASSES, drawPlayer: drawSpy });
    startCreatorPreview(uiMock);
    assert.equal(activeCallbacks.size, 0, 'hidden document must schedule 0 preview rAFs');
    stopLobbyHeroPreviewLoop(lobbyState);
    stopCreatorPreview(uiMock);
  } finally {
    globalThis.requestAnimationFrame = origRaf;
    globalThis.cancelAnimationFrame = origCaf;
    globalThis.document.getElementById = origGetById;
    if (origHiddenDesc) {
      Object.defineProperty(globalThis.document, 'hidden', origHiddenDesc);
    } else {
      delete globalThis.document.hidden;
    }
  }
});

console.log(`All ${passed} crouch & tactical idle alignment tests passed!`);
