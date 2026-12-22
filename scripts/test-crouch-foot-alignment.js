// =========================================================================
// TEST-CROUCH-FOOT-ALIGNMENT.JS
// Regression test for crouch-idle & crouch-walk foot alignment, metatarsal
// toe-bend articulation, downhill/uphill slope symmetry (facing +1 & -1),
// full poseTargets -> poseSolver -> solveBootAnkleAndFlex pipeline, and
// roll isolation.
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

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  PASS: ${name}`);
}

console.log('Running crouch foot alignment & metatarsal toe-bend tests...');

test('CROUCH idle places front foot flat on floor/slope and rear foot on bent toes (both facings)', () => {
  const floorY = 500;
  for (const facing of [1, -1]) {
    const p = {
      x: 100,
      y: floorY - 70,
      w: 24,
      h: 70,
      vx: 0,
      vy: 0,
      facing,
      onGround: true,
      isCrouching: true,
      gaitMode: 'CROUCH',
      shootPoseWeight: 0,
      groundSlope: 0,
      groundSlopeAngle: 0,
      torsoTilt: 0.25 * facing,
      headPitch: 0,
      upperArmLen: 14,
      forearmLen: 13
    };
    const pose = resolveBasePoseTargets(p, 112, 112, floorY - 30, floorY, floorY, floorY - 70, 0, true, facing, facing > 0, facing, 0, false);

    assert.equal(Number.isFinite(pose.footFrontX), true);
    assert.equal(Number.isFinite(pose.footFrontY), true);
    assert.equal(Number.isFinite(pose.footFrontAnkle), true);
    assert.equal(Number.isFinite(pose.footFrontToeBend), true);
    assert.equal(Number.isFinite(pose.footBackAnkle), true);
    assert.equal(Number.isFinite(pose.footBackToeBend), true);

    assert.equal(pose.footFrontY, floorY, `front foot should touch floorY for facing=${facing}`);
    assert.ok(Math.abs(pose.footFrontAnkle) <= 0.05, `front ankle should be flat (got ${pose.footFrontAnkle})`);
    assert.equal(pose.footFrontToeBend, 0, 'flat front foot should have zero toeBend');
    assert.ok(pose.footBackAnkle * facing >= 0.45 && pose.footBackAnkle * facing <= 0.65, `rear heel-lift should stay realistic (got ${pose.footBackAnkle})`);
    assert.ok(Math.abs(pose.footBackToeBend) >= 0.45, `rear foot must bend toes in crouch idle (got ${pose.footBackToeBend})`);
    assert.ok(Math.abs((pose.footBackAnkle * facing) + pose.footBackToeBend) < 1e-6, 'rear toeBend must cancel rear heel-lift so toes rest flat');
  }
});

test('CROUCH_WALK trajectory has flat midstance, realistic push-off toe-bend, and relaxed swing', () => {
  let sawFlat = false;
  let sawPushOffBend = false;
  let sawRelaxedSwing = false;
  let maxAnkle = -Infinity;

  for (let i = 0; i < 64; i++) {
    const phase = (i / 64) * Math.PI * 2;
    const t = getBlendedFootTrajectory(phase, 'CROUCH_WALK', 2.0, { isMovingBackwards: false });
    assert.equal(Number.isFinite(t.lx), true);
    assert.equal(Number.isFinite(t.ly), true);
    assert.equal(Number.isFinite(t.ankle), true);
    assert.equal(Number.isFinite(t.toeBend), true);
    if (Math.abs(t.ly) < 0.001 && Math.abs(t.ankle) < 0.001 && Math.abs(t.toeBend) < 0.001) {
      sawFlat = true;
    }
    if (t.ankle >= 0.45 && Math.abs(t.toeBend) >= 0.45 && Math.abs(t.ankle + t.toeBend) < 1e-6) {
      sawPushOffBend = true;
    }
    if (t.ly < -3.0 && Math.abs(t.toeBend) < 0.01 && Math.abs(t.ankle) < 0.10) {
      sawRelaxedSwing = true;
    }
    if (t.ankle > maxAnkle) maxAnkle = t.ankle;
  }

  assert.equal(sawFlat, true, 'CROUCH_WALK must include flat midstance segment');
  assert.equal(sawPushOffBend, true, 'CROUCH_WALK push-off must produce compensating toeBend');
  assert.equal(sawRelaxedSwing, true, 'CROUCH_WALK mid-swing must relax toeBend and keep sole parallel');
  assert.ok(maxAnkle >= 0.45 && maxAnkle <= 0.72, `CROUCH_WALK peak heel-lift must stay realistic (got ${maxAnkle})`);
});

test('Slope sign symmetry: uphill & downhill for facing +1 and -1 (stance flat, push-off toe flat on slope)', () => {
  const floorY = 500;
  const cases = [
    { label: 'RIGHT_UPHILL', facing: 1, worldSlope: -0.42 },
    { label: 'RIGHT_DOWNHILL', facing: 1, worldSlope: 0.42 },
    { label: 'LEFT_DOWNHILL', facing: -1, worldSlope: -0.42 },
    { label: 'LEFT_UPHILL', facing: -1, worldSlope: 0.42 }
  ];

  for (const c of cases) {
    const localSlope = c.worldSlope * c.facing;
    const p = {
      y: floorY - 70,
      h: 70,
      currentGroundY: floorY,
      onGround: true,
      isCrouching: true,
      gaitMode: 'CROUCH_WALK',
      isRolling: false,
      groundSlope: Math.tan(c.worldSlope),
      groundSlopeAngle: c.worldSlope
    };

    // 1. Stance: sole aligns flush with slope despite deeply tilted crouch shin
    const stance = solveBootAnkleAndFlex(2.35, 0.0, c.facing, p, floorY, 0);
    assert.ok(
      Math.abs(stance.targetEffAnkle - c.worldSlope) < 0.05,
      `${c.label} stance effAnkle=${stance.targetEffAnkle} must match worldSlope=${c.worldSlope}`
    );
    assert.ok(
      Math.abs(stance.targetLocalFootAngle - localSlope) < 0.05,
      `${c.label} stance localFootAngle must match localSlope`
    );
    assert.equal(stance.targetToeBend, 0, `${c.label} stance should have zero toeBend`);

    // 2. Push-off: heel lifts realistically, |toeBend| >= 0.25 rad, and footAngle + toeBend === localSlope
    const pushOff = solveBootAnkleAndFlex(2.55, 0.56 * c.facing, c.facing, p, floorY - 2.0, -0.56);
    assert.ok(
      Math.abs(pushOff.targetToeBend) >= 0.25,
      `${c.label} push-off must have real toeBend >= 0.25 rad (got ${pushOff.targetToeBend})`
    );
    const resultantLocalToe = pushOff.targetLocalFootAngle + pushOff.targetToeBend;
    assert.ok(
      Math.abs(resultantLocalToe - localSlope) < 0.06,
      `${c.label} push-off footAngle+toeBend (${resultantLocalToe}) must stay flush on localSlope (${localSlope})`
    );
    assert.ok(
      Math.abs(pushOff.targetEffAnkle) < 1.0,
      `${c.label} boot must never tilt vertically downward (got ${pushOff.targetEffAnkle})`
    );

    // 3. Swing: toeBend returns to 0 and boot stays near-parallel to slope
    const swing = solveBootAnkleAndFlex(1.85, 0.01 * c.facing, c.facing, p, floorY - 6.0, 0);
    assert.equal(swing.targetToeBend, 0, `${c.label} swing must relax toeBend to 0`);
    assert.ok(
      Math.abs(swing.targetEffAnkle - c.worldSlope) < 0.12,
      `${c.label} swing sole must stay parallel to slope (got ${swing.targetEffAnkle} vs ${c.worldSlope})`
    );
  }
});

test('Full crouch-walk pipeline on LEFT_DOWNHILL never tips both boots downward and keeps toes flush on slope', () => {
  const floorY = 500;
  const plantFloorY = floorY - 3.5;
  const facing = -1;
  const worldSlope = -0.42; // slopes down to the left (-24 deg)
  const localSlope = worldSlope * facing; // +0.42 rad

  const p = {
    x: 100,
    y: floorY - 70,
    w: 24,
    h: 70,
    vx: -2.0,
    vy: 0,
    facing,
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
    torsoTilt: 0.25 * facing,
    headPitch: 0,
    currentGroundY: floorY,
    groundSlope: Math.tan(worldSlope),
    groundSlopeAngle: worldSlope
  };

  let maxPushOffToeBend = 0;
  let sawFlatSupportFoot = false;

  for (let frame = 0; frame < 60; frame++) {
    p.stridePhase += 2.0 * 0.055;
    const hipX = 112;
    const hipY = p.y + p.h - 40 + p.pelvisY;
    const targets = resolveBasePoseTargets(p, hipX, hipX, hipY, floorY, plantFloorY, floorY, 2.0, true, facing, false, facing, 0, false);
    smoothAndFinalizePose(p, targets, hipX, plantFloorY, 2.0, true, facing, 0, facing, false);
    const pose = p.pose;

    const legStates = [
      { fx: pose.footFrontX, fy: pose.footFrontY, ank: pose.footFrontAnkle, tb: pose.footFrontToeBend, fp: 'flexFront', ep: 'effAnkleFront' },
      { fx: pose.footBackX, fy: pose.footBackY, ank: pose.footBackAnkle, tb: pose.footBackToeBend, fp: 'flexBack', ep: 'effAnkleBack' }
    ];

    let bothSteeplyHeelLifted = true;
    for (const lg of legStates) {
      const ik = solve2BoneIK(hipX, hipY, lg.fx, lg.fy, 25, 24, facing, -1, false);
      const localShin = Math.atan2(ik.footY - ik.kneeY, (ik.footX - ik.kneeX) * facing);
      const bp = solveBootAnkleAndFlex(localShin, lg.ank, facing, p, lg.fy, lg.tb);
      const isRel = bp.targetFlex < (pose[lg.fp] || 0);
      pose[lg.fp] += (bp.targetFlex - pose[lg.fp]) * (isRel ? 0.78 : 0.68);
      pose[lg.ep] = lerpAngle(pose[lg.ep], bp.targetEffAnkle, 0.62);

      assert.equal(Number.isFinite(pose[lg.ep]), true);
      assert.equal(Number.isFinite(pose[lg.fp]), true);

      if (frame >= 15) {
        const localBoot = pose[lg.ep] * facing;
        const toeBend = -pose[lg.fp];
        const heelAboveSlope = localBoot - localSlope;
        if (heelAboveSlope <= 0.18) {
          bothSteeplyHeelLifted = false;
        }
        if (Math.abs(heelAboveSlope) < 0.08 && Math.abs(toeBend) < 0.05) {
          sawFlatSupportFoot = true;
        }
        if (Math.abs(toeBend) > maxPushOffToeBend) {
          maxPushOffToeBend = Math.abs(toeBend);
        }
        // When foot is actively bent on the slope (push-off), toes must stay close to localSlope
        if (Math.abs(toeBend) >= 0.25) {
          const toeLocal = localBoot + toeBend;
          assert.ok(
            Math.abs(toeLocal - localSlope) < 0.12,
            `frame=${frame} downhill push-off toes (${toeLocal.toFixed(3)}) must stay near localSlope (${localSlope.toFixed(3)})`
          );
        }
      }
    }

    if (frame >= 15) {
      assert.equal(bothSteeplyHeelLifted, false, `frame=${frame}: both boots must NOT tilt down on tiptoes simultaneously`);
    }
  }

  assert.equal(sawFlatSupportFoot, true, 'must observe flat support boot aligned to downhill slope');
  assert.ok(maxPushOffToeBend >= 0.35, `must observe strong toe-bend during downhill crouch-walk (got ${maxPushOffToeBend})`);
});

test('solveBootAnkleAndFlex preserves rolling pose behavior unchanged and poseSolver keeps roll toeBend=0', () => {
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
  const res = solveBootAnkleAndFlex(shinAng, ankleRot, 1, p, floorY, 0);
  const expectedHeelToBall = (shinAng - Math.PI / 2) + ankleRot * 0.28;
  assert.ok(Math.abs(res.targetEffAnkle - expectedHeelToBall) < 1e-6, 'rolling pose must use legacy ankle formula');

  const targets = resolveBasePoseTargets(p, 112, 112, floorY - 30, floorY, floorY - 3.5, floorY, 6, true, 1, true, 1, 0, false);
  assert.equal(targets.footFrontToeBend, 0, 'roll pose must keep footFrontToeBend=0');
  assert.equal(targets.footBackToeBend, 0, 'roll pose must keep footBackToeBend=0');
});

console.log(`All ${passed} crouch foot alignment tests passed!`);
