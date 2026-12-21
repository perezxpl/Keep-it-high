// =========================================================================
// TEST-CROUCH-FOOT-ALIGNMENT.JS
// Regression test for crouch-idle & crouch-walk foot alignment, toe-bend
// articulation, slope adaptation, mirror symmetry, and roll isolation.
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
const { solveBootAnkleAndFlex } = await import('../js/player/limbs/legs.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  PASS: ${name}`);
}

console.log('Running crouch foot alignment & toe-bend tests...');

test('CROUCH idle places front foot flat on floor and rear foot on toes (both facings)', () => {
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
      torsoTilt: 0.25 * facing,
      headPitch: 0,
      upperArmLen: 14,
      forearmLen: 13
    };
    const pose = resolveBasePoseTargets(p, 112, 112, floorY - 30, floorY, floorY, floorY - 70, 0, true, facing, true, 1, 0, false);

    assert.equal(Number.isFinite(pose.footFrontX), true);
    assert.equal(Number.isFinite(pose.footFrontY), true);
    assert.equal(Number.isFinite(pose.footFrontAnkle), true);
    assert.equal(Number.isFinite(pose.footBackAnkle), true);

    assert.equal(pose.footFrontY, floorY, `front foot should touch floorY for facing=${facing}`);
    assert.ok(Math.abs(pose.footFrontAnkle) <= 0.05, `front ankle should be nearly flat (got ${pose.footFrontAnkle})`);
    assert.ok(pose.footBackY < floorY && pose.footBackY >= floorY - 4.5, `rear foot heel lift should stay grounded on toes (got ${pose.footBackY})`);
    assert.ok(pose.footBackAnkle * facing >= 0.55, `rear ankle should show heel-off (got ${pose.footBackAnkle})`);
  }
});

test('CROUCH_WALK trajectory has flat midstance, heel-off push-off, and no NaN', () => {
  let sawFlat = false;
  let maxAnkle = -Infinity;
  let minAnkle = Infinity;

  for (let i = 0; i < 64; i++) {
    const phase = (i / 64) * Math.PI * 2;
    const t = getBlendedFootTrajectory(phase, 'CROUCH_WALK', 2.0, { isMovingBackwards: false });
    assert.equal(Number.isFinite(t.lx), true);
    assert.equal(Number.isFinite(t.ly), true);
    assert.equal(Number.isFinite(t.ankle), true);
    if (Math.abs(t.ly) < 0.001 && Math.abs(t.ankle) < 0.001) sawFlat = true;
    if (t.ankle > maxAnkle) maxAnkle = t.ankle;
    if (t.ankle < minAnkle) minAnkle = t.ankle;
  }

  assert.equal(sawFlat, true, 'CROUCH_WALK must include flat midstance segment');
  assert.ok(maxAnkle >= 0.50, `CROUCH_WALK must produce strong push-off heel lift (got maxAnkle=${maxAnkle})`);
  assert.ok(minAnkle < 0, `CROUCH_WALK must include soft dorsiflexed landing (got minAnkle=${minAnkle})`);
});

test('solveBootAnkleAndFlex keeps support foot flat on flat ground despite tilted shin', () => {
  const floorY = 500;
  // Simulate deep crouch where shin tilts forward heavily (localShinAng ~ 2.25 rad => shinPerp ~ +0.68 rad)
  const tiltedShinAng = 2.25;
  for (const facing of [1, -1]) {
    const p = {
      y: floorY - 70,
      h: 70,
      currentGroundY: floorY,
      onGround: true,
      isCrouching: true,
      gaitMode: 'CROUCH',
      isRolling: false,
      groundSlopeAngle: 0
    };
    const res = solveBootAnkleAndFlex(tiltedShinAng, 0.0, facing, p, floorY);
    assert.ok(Math.abs(res.targetEffAnkle) < 0.15, `support boot must not point down with tilted shin (got ${res.targetEffAnkle})`);
    assert.equal(res.targetFlex, 0, 'flat support boot should have zero toe flex');
  }
});

test('solveBootAnkleAndFlex produces symmetric toe-bend flex during heel-off (facing +1 and -1)', () => {
  const floorY = 500;
  const p = {
    y: floorY - 70,
    h: 70,
    currentGroundY: floorY,
    onGround: true,
    isCrouching: true,
    gaitMode: 'CROUCH_WALK',
    isRolling: false,
    groundSlopeAngle: 0
  };
  const shinAng = 2.05;
  const rRight = solveBootAnkleAndFlex(shinAng, 0.62 * 1, 1, p, floorY - 3.0);
  const rightAnkle = rRight.targetEffAnkle;
  const rightFlex = rRight.targetFlex;
  const rLeft = solveBootAnkleAndFlex(shinAng, 0.62 * -1, -1, p, floorY - 3.0);
  const leftAnkle = rLeft.targetEffAnkle;
  const leftFlex = rLeft.targetFlex;

  assert.ok(rightFlex > 0.55, `heel-off must produce clear toe-bend flex (got ${rightFlex})`);
  assert.ok(Math.abs(rightAnkle + leftAnkle) < 1e-6, `ankle angle must be mirror-symmetric (right=${rightAnkle}, left=${leftAnkle})`);
  assert.ok(Math.abs(rightFlex - leftFlex) < 1e-6, 'toe-bend flex must be mirror-symmetric');
  assert.ok(Math.abs(rightAnkle) < 0.80, 'boot must never point vertically down on rigid toes');
});

test('solveBootAnkleAndFlex aligns crouch feet to uphill/downhill slopes', () => {
  const floorY = 500;
  for (const slope of [-0.28, 0.28]) {
    for (const facing of [1, -1]) {
      const p = {
        y: floorY - 70,
        h: 70,
        currentGroundY: floorY,
        onGround: true,
        isCrouching: true,
        gaitMode: 'CROUCH',
        isRolling: false,
        groundSlopeAngle: slope
      };
      const support = solveBootAnkleAndFlex(2.2, 0.0, facing, p, floorY);
      assert.ok(
        Math.abs(support.targetEffAnkle - slope) < 0.05,
        `support boot should match slope=${slope} for facing=${facing} (got ${support.targetEffAnkle})`
      );

      const heelOff = solveBootAnkleAndFlex(2.1, 0.64 * facing, facing, p, floorY - 3.5);
      assert.ok(heelOff.targetFlex > 0.55, `slope heel-off must bend toes (slope=${slope}, facing=${facing})`);
      assert.equal(Number.isFinite(heelOff.targetEffAnkle), true);
    }
  }
});

test('solveBootAnkleAndFlex preserves rolling pose behavior unchanged', () => {
  const floorY = 500;
  const p = {
    y: floorY - 70,
    h: 70,
    currentGroundY: floorY,
    onGround: true,
    isCrouching: true,
    isRolling: true,
    gaitMode: 'CROUCH_WALK'
  };
  const shinAng = 1.9;
  const ankleRot = 0.4;
  const res = solveBootAnkleAndFlex(shinAng, ankleRot, 1, p, floorY);
  const expectedHeelToBall = (shinAng - Math.PI / 2) + ankleRot * 0.28;
  assert.ok(Math.abs(res.targetEffAnkle - expectedHeelToBall) < 1e-6, 'rolling pose must use legacy ankle formula');
});

console.log(`All ${passed} crouch foot alignment tests passed!`);
