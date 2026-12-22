// =========================================================================
// TEST-HEAD-AIM-PITCH.JS
// Regression test for full head aim-pitch tracking + subtle upper-torso
// assist across PC mouse, mobile right-stick, both facings (+1 / -1),
// crouch/prone/holster/neutral states, zenith crossing, and roll isolation.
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
globalThis.Image = class {
  constructor() {
    this.complete = true;
    this.src = '';
  }
};
globalThis.performance = { now: () => 1000 };
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

const { setTouchDevice } = await import('../js/config.js');
await import('../js/world.js');
const { createPlayerInstance } = await import('../js/player/state.js');
const { updatePlayer } = await import('../js/player/index.js');
const { startPlayerRoll, getRollPoseTransform, resetPlayerRollState } = await import('../js/player/roll.js');
const { resolveBasePoseTargets } = await import('../js/player/renderer/poseTargets.js');
const {
  smoothAndFinalizePose,
  resolveLocalAimPitch,
  computeHeadAimTargets,
  HEAD_AIM_CONFIG
} = await import('../js/player/renderer/poseSolver.js');
const { rightStick } = await import('../js/mobileControls.js');
const { WEAPONS } = await import('../js/weapons.js');

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  PASS: ${name}`);
}

function resetStick() {
  rightStick.active = false;
  rightStick.axisX = 0;
  rightStick.axisY = 0;
  rightStick.power = 0;
  rightStick.isShooting = false;
}

/**
 * Runs the full updatePlayer + resolveBasePoseTargets + smoothAndFinalizePose
 * pipeline for 40 frames and returns steady-state head and torso angles.
 */
function runAimPipeline({
  mode = 'PC',
  facing = 1,
  aimDeg = 0,
  isAiming = true,
  isCrouching = false,
  isProne = false,
  isJumping = false,
  isHolstered = false,
  vx = 0,
  frames = 45
}) {
  const floorY = 500;
  const plantFloorY = floorY - 3.5;
  const p = createPlayerInstance({
    x: 400,
    y: floorY - 70,
    w: 24,
    h: 70,
    vx,
    vy: 0,
    facing,
    yaw: facing < 0 ? Math.PI : 0,
    onGround: !isJumping,
    isJumping,
    isCrouching,
    crouchToggled: isCrouching,
    isProne,
    currentGroundY: isJumping ? null : floorY,
    currentWeapon: WEAPONS.AK47,
    isHolstered,
    holsterWeight: isHolstered ? 1.0 : 0.0,
    isAiming,
    shootPoseWeight: isAiming && !isHolstered ? 1.0 : 0.0,
    shootPoseTimer: isAiming && !isHolstered ? 10 : 0
  });

  const rad = aimDeg * RAD;
  const dx = Math.cos(rad) * facing;
  const dy = Math.sin(rad);

  if (mode === 'MOBILE_STICK') {
    setTouchDevice(true);
    rightStick.active = true;
    rightStick.axisX = dx;
    rightStick.axisY = dy;
    rightStick.power = 0.85;
    // Deliberately keep PC cursor aimX/aimY flat horizontal to prove mobile does not depend on PC mouse
    p.aimX = p.x + p.w * 0.5 + facing * 240;
    p.aimY = p.y + p.h * 0.5;
    p.aimAngle = Math.atan2(dy, dx);
  } else if (mode === 'MOBILE_AIM_ANGLE') {
    setTouchDevice(true);
    resetStick();
    p.aimX = p.x + p.w * 0.5 + facing * 240;
    p.aimY = p.y + p.h * 0.5;
    p.aimAngle = Math.atan2(dy, dx);
  } else if (mode === 'MOBILE_NEUTRAL') {
    setTouchDevice(true);
    resetStick();
    p.isAiming = false;
    p.isShooting = false;
    p.shootPoseTimer = 0;
    // Residual upward aimX/aimY from prior drag should be ignored when stick is neutral
    p.aimX = p.x + p.w * 0.5 + facing * 20;
    p.aimY = p.y - 300;
  } else {
    setTouchDevice(false);
    resetStick();
  }

  for (let f = 0; f < frames; f++) {
    p.x = 400;
    p.vx = vx;
    if (!isJumping) {
      p.y = floorY - (isProne ? 26 : 70);
      p.vy = 0;
      p.onGround = true;
      p.currentGroundY = floorY;
    } else {
      p.y = floorY - 140;
      p.vy = -1.2;
      p.onGround = false;
    }
    p.facing = facing;
    p.yaw = facing < 0 ? Math.PI : 0;
    if (isAiming && mode !== 'MOBILE_NEUTRAL' && !isHolstered) {
      p.isAiming = true;
      p.shootPoseTimer = 10;
    }

    const hipX = p.x + p.w * 0.5;
    const hipY = p.y + p.h - 40 + (p.pelvisY ?? -11.8);
    if (mode === 'PC') {
      p.aimX = hipX + dx * 240;
      p.aimY = (hipY - 24) + dy * 240;
      p.aimAngle = Math.atan2(dy, dx);
    }

    updatePlayer(null, null, floorY, null, null, p);
    if (!isJumping) {
      p.y = floorY - (isProne ? 26 : 70);
      p.vy = 0;
      p.onGround = true;
      p.currentGroundY = floorY;
    }
    p.facing = facing;
    p.yaw = facing < 0 ? Math.PI : 0;

    const finalHipX = p.x + p.w * 0.5;
    const finalHipY = isProne ? (plantFloorY - 2.5) : (p.y + p.h - 40 + p.pelvisY);
    const speed = Math.abs(vx);
    const targets = resolveBasePoseTargets(
      p, finalHipX, finalHipX, finalHipY, floorY, plantFloorY, floorY,
      speed, !isJumping, facing, facing > 0, facing, 0, false
    );
    smoothAndFinalizePose(
      p, targets, finalHipX, plantFloorY, speed, !isJumping,
      facing, 0, facing, facing > 0
    );

    assert.equal(Number.isFinite(p.headPitch), true, `p.headPitch finite (${mode}, f=${f})`);
    assert.equal(Number.isFinite(p.torsoTilt), true, `p.torsoTilt finite (${mode}, f=${f})`);
    assert.equal(Number.isFinite(p.pose.headPitch), true, `pose.headPitch finite (${mode}, f=${f})`);
    assert.equal(Number.isFinite(p.pose.torsoTilt), true, `pose.torsoTilt finite (${mode}, f=${f})`);
  }

  resetStick();
  setTouchDevice(false);

  return {
    headPitchRad: p.pose.headPitch,
    headPitchDeg: p.pose.headPitch * DEG,
    torsoTiltWorldRad: p.pose.torsoTilt,
    torsoTiltLocalRad: p.pose.torsoTilt * facing,
    torsoTiltDeg: p.pose.torsoTilt * facing * DEG,
    worldHeadDeg: (p.pose.torsoTilt * facing + p.pose.headPitch) * DEG
  };
}

console.log('Running head aim-pitch & upper-torso assist regression tests...');

// 1. Horizontal aim (0 deg): |headPitchDeg| <= 4 deg on PC and Mobile for both facings
test('Horizontal aim (0 deg) keeps head level within +-4 deg (PC & Mobile, facing +1 & -1)', () => {
  for (const mode of ['PC', 'MOBILE_STICK', 'MOBILE_AIM_ANGLE']) {
    const pos = runAimPipeline({ mode, facing: 1, aimDeg: 0 });
    const neg = runAimPipeline({ mode, facing: -1, aimDeg: 0 });
    assert.ok(Math.abs(pos.headPitchDeg) <= 4.0, `${mode} +1: |headPitchDeg| <= 4 (got ${pos.headPitchDeg.toFixed(2)})`);
    assert.ok(Math.abs(neg.headPitchDeg) <= 4.0, `${mode} -1: |headPitchDeg| <= 4 (got ${neg.headPitchDeg.toFixed(2)})`);
    assert.ok(Math.abs(pos.headPitchDeg - neg.headPitchDeg) < 0.2, `${mode}: mirror symmetry at 0 deg`);
    assert.ok(Math.abs(pos.torsoTiltDeg - neg.torsoTiltDeg) < 0.2, `${mode}: torso mirror symmetry at 0 deg`);
  }
});

// 2. 45 deg upward aim: clear upward head tilt (30..44 deg up), mirror symmetric
test('45 deg upward aim tilts head 30-44 deg up with exact +1/-1 mirror symmetry', () => {
  for (const mode of ['PC', 'MOBILE_STICK', 'MOBILE_AIM_ANGLE']) {
    const pos = runAimPipeline({ mode, facing: 1, aimDeg: -45 });
    const neg = runAimPipeline({ mode, facing: -1, aimDeg: -45 });
    assert.ok(pos.headPitchDeg <= -30 && pos.headPitchDeg >= -44, `${mode} +1: 45deg up -> head -30..-44 (got ${pos.headPitchDeg.toFixed(2)})`);
    assert.ok(neg.headPitchDeg <= -30 && neg.headPitchDeg >= -44, `${mode} -1: 45deg up -> head -30..-44 (got ${neg.headPitchDeg.toFixed(2)})`);
    assert.ok(Math.abs(pos.headPitchDeg - neg.headPitchDeg) < 0.2, `${mode}: exact mirror symmetry at -45 deg`);
  }
});

// 3. 85 deg upward aim (screenshot scenario): strong upward head tilt (48..62 deg) + backward upper-torso assist on PC and Mobile
test('85 deg upward aim achieves 48-62 deg head tilt + subtle backward torso assist on PC & Mobile (without PC mouse)', () => {
  for (const mode of ['PC', 'MOBILE_STICK', 'MOBILE_AIM_ANGLE']) {
    const pos = runAimPipeline({ mode, facing: 1, aimDeg: -85 });
    const neg = runAimPipeline({ mode, facing: -1, aimDeg: -85 });
    assert.ok(pos.headPitchDeg <= -48 && pos.headPitchDeg >= -62, `${mode} +1: 85deg up -> head -48..-62 (got ${pos.headPitchDeg.toFixed(2)})`);
    assert.ok(neg.headPitchDeg <= -48 && neg.headPitchDeg >= -62, `${mode} -1: 85deg up -> head -48..-62 (got ${neg.headPitchDeg.toFixed(2)})`);
    assert.ok(pos.torsoTiltLocalRad <= -0.14 && pos.torsoTiltLocalRad >= -0.22, `${mode} +1: backward torso assist -0.14..-0.22 rad (got ${pos.torsoTiltLocalRad.toFixed(3)})`);
    assert.ok(neg.torsoTiltLocalRad <= -0.14 && neg.torsoTiltLocalRad >= -0.22, `${mode} -1: backward torso assist -0.14..-0.22 rad (got ${neg.torsoTiltLocalRad.toFixed(3)})`);
    // World torsoTilt must have opposite sign for facing +1 vs -1 (mirror symmetry)
    assert.ok(pos.torsoTiltWorldRad < -0.12 && neg.torsoTiltWorldRad > 0.12, `${mode}: world torsoTilt mirrors cleanly across +1/-1`);
    assert.ok(Math.abs(pos.headPitchDeg - neg.headPitchDeg) < 0.2, `${mode}: exact head mirror symmetry at -85 deg`);
    assert.ok(Math.abs(pos.torsoTiltWorldRad + neg.torsoTiltWorldRad) < 0.01, `${mode}: exact world torso mirror symmetry at -85 deg`);
  }
});

// 4. 65 deg downward aim: clear downward head tilt (32..48 deg), mirror symmetric
test('65 deg downward aim tilts head 32-48 deg down on PC & Mobile (+1/-1)', () => {
  for (const mode of ['PC', 'MOBILE_STICK', 'MOBILE_AIM_ANGLE']) {
    const pos = runAimPipeline({ mode, facing: 1, aimDeg: 65 });
    const neg = runAimPipeline({ mode, facing: -1, aimDeg: 65 });
    assert.ok(pos.headPitchDeg >= 32 && pos.headPitchDeg <= 48, `${mode} +1: 65deg down -> head +32..+48 (got ${pos.headPitchDeg.toFixed(2)})`);
    assert.ok(neg.headPitchDeg >= 32 && neg.headPitchDeg <= 48, `${mode} -1: 65deg down -> head +32..+48 (got ${neg.headPitchDeg.toFixed(2)})`);
    assert.ok(Math.abs(pos.headPitchDeg - neg.headPitchDeg) < 0.2, `${mode}: exact mirror symmetry at +65 deg`);
  }
});

// 5. Roll isolation: isRolling = true while aiming 85 deg up MUST keep 100% headTuckPitch priority
test('Roll isolation: isRolling ignores 85 deg sky aim and preserves headTuckPitch', () => {
  for (const dir of [1, -1]) {
    const floorY = 500;
    const p = createPlayerInstance({
      x: 400, y: floorY - 70, w: 24, h: 70,
      facing: dir, onGround: true, currentGroundY: floorY,
      currentWeapon: WEAPONS.AK47, isHolstered: false, isAiming: true
    });
    assert.equal(startPlayerRoll(p, dir, { isCeilingBlocked: true }), true);
    p.rollStage = 'ROLL';
    p.rollProgress = 0.56; // peak ball phase
    const expectedRollPose = getRollPoseTransform(p);
    assert.ok(expectedRollPose.headTuckPitch > 0.7, 'Sanity check: peak roll headTuckPitch > 0.7 rad');

    // Aim 85 deg straight up via both PC aimX/aimY and mobile rightStick
    const rad = -85 * RAD;
    rightStick.active = true;
    rightStick.axisX = Math.cos(rad) * dir;
    rightStick.axisY = Math.sin(rad);
    p.aimX = p.x + 12 + Math.cos(rad) * dir * 240;
    p.aimY = p.y - 240;
    p.aimAngle = Math.atan2(Math.sin(rad), Math.cos(rad) * dir);

    const hipX = p.x + p.w * 0.5;
    const hipY = floorY - 51.8 + expectedRollPose.hipDropY;
    const targets = resolveBasePoseTargets(p, hipX, hipX, hipY, floorY, floorY - 3.5, floorY, 6, true, dir, dir > 0, dir, 0, false);
    smoothAndFinalizePose(p, targets, hipX, floorY - 3.5, 6, true, dir, 0, dir, dir > 0);

    assert.ok(
      Math.abs(p.pose.headPitch - expectedRollPose.headTuckPitch) < 1e-6,
      `dir=${dir}: roll pose.headPitch (${p.pose.headPitch}) must equal headTuckPitch (${expectedRollPose.headTuckPitch})`
    );
    assert.ok(p.pose.headPitch > 0.7, `dir=${dir}: head must stay tucked down into chest during roll`);
    resetStick();
    resetPlayerRollState(p);
  }
});

// 6. All poses compatibility: CROUCH, WALK, JUMP/FLY, PRONE clamp, HOLSTERED & NEUTRAL STICK return to 0 deg
test('Crouch, walk, airborne, prone safe clamp, holstered & neutral mobile stick behave cleanly', () => {
  // Crouch aiming 85 deg up
  const crouchUp = runAimPipeline({ mode: 'MOBILE_STICK', facing: 1, aimDeg: -85, isCrouching: true });
  assert.ok(crouchUp.headPitchDeg <= -48 && crouchUp.headPitchDeg >= -62, `Crouch -85deg head=${crouchUp.headPitchDeg.toFixed(1)}`);
  assert.ok(crouchUp.torsoTiltLocalRad < 0.12, `Crouch torso lifts out of hunch (got ${(crouchUp.torsoTiltLocalRad * DEG).toFixed(1)}deg)`);

  // Airborne aiming 85 deg up
  const airUp = runAimPipeline({ mode: 'PC', facing: -1, aimDeg: -85, isJumping: true });
  assert.ok(airUp.headPitchDeg <= -48 && airUp.headPitchDeg >= -62, `Airborne -85deg head=${airUp.headPitchDeg.toFixed(1)}`);

  // Prone aiming 85 deg up: safely clamped without breaking neck into spine
  const proneUp = runAimPipeline({ mode: 'MOBILE_STICK', facing: 1, aimDeg: -85, isProne: true });
  assert.ok(proneUp.headPitchRad >= HEAD_AIM_CONFIG.PRONE_HEAD_MIN - 0.02, `Prone head clamped safely >= ${HEAD_AIM_CONFIG.PRONE_HEAD_MIN} (got ${proneUp.headPitchRad.toFixed(3)})`);

  // Holstered weapon returns head smoothly to 0 deg
  const holstered = runAimPipeline({ mode: 'PC', facing: 1, aimDeg: -85, isHolstered: true, isAiming: false });
  assert.ok(Math.abs(holstered.headPitchDeg) <= 1.0, `Holstered weapon returns head to 0 deg (got ${holstered.headPitchDeg.toFixed(2)})`);

  // Neutral mobile stick returns head smoothly to 0 deg
  const neutralMob = runAimPipeline({ mode: 'MOBILE_NEUTRAL', facing: 1, aimDeg: -85, isAiming: false });
  assert.ok(Math.abs(neutralMob.headPitchDeg) <= 1.0, `Neutral mobile stick returns head to 0 deg (got ${neutralMob.headPitchDeg.toFixed(2)})`);
});

// 7. Zenith crossing (-89 -> -90 -> -91 deg) continuity without glitch or NaN
test('Zenith crossing across +-90 deg is continuous with zero jump or NaN', () => {
  const p = createPlayerInstance({ x: 400, y: 430, facing: 1, currentWeapon: WEAPONS.AK47, isHolstered: false });
  const samples = [
    { facing: 1, dx: Math.cos(-88 * RAD), dy: Math.sin(-88 * RAD) },
    { facing: 1, dx: Math.cos(-90 * RAD), dy: Math.sin(-90 * RAD) },
    { facing: 1, dx: Math.cos(-92 * RAD), dy: Math.sin(-92 * RAD) }, // 1 frame past zenith before flip
    { facing: -1, dx: Math.cos(-92 * RAD), dy: Math.sin(-92 * RAD) } // after flip
  ];
  let prev = null;
  for (const s of samples) {
    rightStick.active = true;
    rightStick.axisX = s.dx;
    rightStick.axisY = s.dy;
    const pitch = resolveLocalAimPitch(p, s.facing, 412, 420);
    const out = computeHeadAimTargets(pitch, 0, true);
    assert.equal(Number.isFinite(pitch), true);
    assert.equal(Number.isFinite(out.headPitch), true);
    if (prev !== null) {
      assert.ok(Math.abs(out.headPitch - prev) < 0.05, `Continuous across zenith (delta=${Math.abs(out.headPitch - prev).toFixed(4)})`);
    }
    prev = out.headPitch;
  }
  resetStick();
});

console.log(`All ${passed} head aim-pitch regression tests passed!`);
