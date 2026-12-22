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

const { getBlendedFootTrajectory } = await import('../js/player/locomotion.js');
const { resolveBasePoseTargets } = await import('../js/player/renderer/poseTargets.js');
const { smoothAndFinalizePose } = await import('../js/player/renderer/poseSolver.js');
const { solveBootAnkleAndFlex } = await import('../js/player/limbs/legs.js');
const { solve2BoneIK, lerpAngle } = await import('../js/player/ik.js');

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

console.log(`All ${passed} shin-driven crouch foot alignment tests passed!`);
