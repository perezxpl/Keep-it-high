import assert from 'node:assert/strict';

globalThis.window = globalThis.window || { activeArenaId: 'ARENA_2', arena2VisualProps: null };
globalThis.performance = globalThis.performance || { now: () => 1000 };

const { drawLocalPlayerThermalVision } = await import('../js/arenas/arena2/tunnelThermalXray.js');

function createCaptureCtx() {
  const arcs = [];
  const segments = [];
  const fills = [];
  let curX = 0;
  let curY = 0;
  let inPath = false;
  let poly = [];
  let rotateCalls = 0;
  let saveCalls = 0;
  let restoreCalls = 0;
  let nanDetected = false;

  const checkNums = (...vals) => {
    for (const v of vals) {
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        nanDetected = true;
      }
    }
  };

  const ctx = {
    globalAlpha: 1,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    imageSmoothingEnabled: true,
    save() { saveCalls++; },
    restore() { restoreCalls++; },
    translate(x, y) { checkNums(x, y); },
    rotate(a) { checkNums(a); rotateCalls++; },
    scale(x, y) { checkNums(x, y); },
    clearRect(x, y, w, h) { checkNums(x, y, w, h); },
    beginPath() { inPath = true; poly = []; },
    closePath() {},
    moveTo(x, y) {
      checkNums(x, y);
      curX = x;
      curY = y;
      if (inPath) poly.push({ x, y });
    },
    lineTo(x, y) {
      checkNums(x, y);
      segments.push({
        x1: curX,
        y1: curY,
        x2: x,
        y2: y,
        alpha: ctx.globalAlpha,
        lineWidth: ctx.lineWidth,
        strokeStyle: ctx.strokeStyle
      });
      curX = x;
      curY = y;
      if (inPath) poly.push({ x, y });
    },
    arc(x, y, r, sa, ea) {
      checkNums(x, y, r, sa, ea);
      arcs.push({ x, y, r, alpha: ctx.globalAlpha, fillStyle: ctx.fillStyle });
    },
    stroke() {},
    fill() {
      if (poly.length >= 3) {
        fills.push(poly.slice());
      }
    },
    drawImage() {}
  };

  return {
    ctx,
    arcs,
    segments,
    fills,
    stats: () => ({ rotateCalls, saveCalls, restoreCalls, nanDetected })
  };
}

function getTorsoAndHead(capture) {
  // Pass 2 (alpha ~0.72) head is the arc with radius ~7.5
  const headArc = capture.arcs.find(a => Math.abs(a.alpha - 0.72) < 0.05);
  assert.ok(headArc, 'Expected body-pass head arc');
  // Pass 2 torso is the first segment drawn with lineWidth ~14.5
  const torsoSeg = capture.segments.find(s => Math.abs(s.alpha - 0.72) < 0.05 && Math.abs(s.lineWidth - 14.5) < 0.2);
  assert.ok(torsoSeg, 'Expected body-pass torso segment');
  // Pass 2 legs are the 2nd & 3rd segments drawn with lineWidth ~7.5 (thighs) and ~5.5 (shins)
  const thighs = capture.segments.filter(s => Math.abs(s.alpha - 0.72) < 0.05 && Math.abs(s.lineWidth - 7.5) < 0.2);
  const shins = capture.segments.filter(s => Math.abs(s.alpha - 0.72) < 0.05 && Math.abs(s.lineWidth - 5.5) < 0.2);
  assert.equal(thighs.length, 2, 'Expected 2 thigh segments');
  assert.equal(shins.length, 2, 'Expected 2 shin segments');

  // Vector from hip -> head (canvas Y-down; upright = angle 0, right = +PI/2, down = +-PI)
  const bodyAngle = Math.atan2(headArc.x - torsoSeg.x1, -(headArc.y - torsoSeg.y1));
  return { headArc, torsoSeg, thighs, shins, bodyAngle };
}

function angleDiff(a, b) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

console.log('--- TEST: Tunnel thermal vision flight poses (run / jetpack / 360 Turbo / roll / remote / bot) ---');

// 1. Standing baseline (no pose, grounded)
const standing = createCaptureCtx();
drawLocalPlayerThermalVision(standing.ctx, {
  x: 1000, y: 1000, w: 24, h: 70,
  vx: 0, vy: 0, facing: 1, onGround: true, isJumping: false
}, 1);
assert.equal(standing.stats().nanDetected, false, 'No NaN in standing thermal pose');
assert.equal(standing.stats().saveCalls, standing.stats().restoreCalls);
assert.equal(standing.stats().rotateCalls, 0);
const standGeo = getTorsoAndHead(standing);
assert.ok(angleDiff(standGeo.bodyAngle, 0) < 0.02, `Standing body should be vertical, got ${standGeo.bodyAngle}`);

// 2. Running with pose (preserves smooth ground run pose)
const running = createCaptureCtx();
drawLocalPlayerThermalVision(running.ctx, {
  x: 1000, y: 1000, w: 24, h: 70,
  vx: 5.5, vy: 0, facing: 1, onGround: true, isJumping: false,
  pose: {
    initialized: true,
    torsoTilt: 0.28,
    footFrontX: 1030, footFrontY: 1068,
    footBackX: 992, footBackY: 1066,
    armFrontSwing: -0.9, armFrontElbow: 1.2,
    armBackSwing: 0.8, armBackElbow: 1.1
  }
}, 1);
assert.equal(running.stats().nanDetected, false, 'No NaN in running thermal pose');
assert.equal(running.stats().rotateCalls, 0);
const runGeo = getTorsoAndHead(running);
assert.ok(angleDiff(runGeo.bodyAngle, 0.28) < 0.05, `Running torso should mirror pose.torsoTilt (~0.28), got ${runGeo.bodyAngle}`);

// 3. Jetpack flight (no pose initialized -> must NOT be stiff vertical standing pose)
const jetpack = createCaptureCtx();
drawLocalPlayerThermalVision(jetpack.ctx, {
  x: 1000, y: 900, w: 24, h: 70,
  vx: 6.5, vy: -4.2, facing: 1, onGround: false, isJumping: true, isJetpacking: true
}, 1);
assert.equal(jetpack.stats().nanDetected, false, 'No NaN in jetpack thermal pose');
assert.equal(jetpack.stats().saveCalls, jetpack.stats().restoreCalls);
assert.equal(jetpack.stats().rotateCalls, 0);
const jetGeo = getTorsoAndHead(jetpack);
assert.ok(jetGeo.bodyAngle > 0.12, `Jetpack flight forward lean expected > 0.12 rad, got ${jetGeo.bodyAngle}`);
assert.ok(jetpack.fills.length >= 2, 'Jetpack flight must draw thermal thrust plume');
const jetFootDelta = Math.hypot(
  jetGeo.shins[1].x2 - standGeo.shins[1].x2,
  (jetGeo.shins[1].y2 - jetGeo.torsoSeg.y1) - (standGeo.shins[1].y2 - standGeo.torsoSeg.y1)
);
assert.ok(jetFootDelta > 10, `Jetpack legs must differ strongly from standing pose (delta=${jetFootDelta.toFixed(1)})`);

// 4. 360 Turbo at +45 deg (explicit turboBodyAngle, matching local player & host bots)
const turbo45 = createCaptureCtx();
drawLocalPlayerThermalVision(turbo45.ctx, {
  x: 1000, y: 900, w: 24, h: 70,
  vx: 10, vy: -10, facing: 1, onGround: false, isJumping: true, isJetpacking: true,
  isTurboFlying: true, turboIntensity: 1, turboBodyAngle: Math.PI / 4
}, 1);
assert.equal(turbo45.stats().nanDetected, false, 'No NaN in Turbo 45 deg');
assert.equal(turbo45.stats().rotateCalls, 0);
const t45Geo = getTorsoAndHead(turbo45);
assert.ok(angleDiff(t45Geo.bodyAngle, Math.PI / 4) < 0.08, `Turbo 45 deg expected ~0.785 rad, got ${t45Geo.bodyAngle}`);
assert.ok(turbo45.fills.length >= 2, 'Turbo 45 deg must draw thermal thrust plume');

// 5. 360 Turbo at 180 deg (inverted dive)
const turbo180 = createCaptureCtx();
drawLocalPlayerThermalVision(turbo180.ctx, {
  x: 1000, y: 900, w: 24, h: 70,
  vx: 0, vy: 18, facing: 1, onGround: false, isJumping: true, isJetpacking: true,
  isTurboFlying: true, turboIntensity: 1, turboBodyAngle: Math.PI
}, 1);
assert.equal(turbo180.stats().nanDetected, false, 'No NaN in Turbo 180 deg');
const t180Geo = getTorsoAndHead(turbo180);
assert.ok(angleDiff(t180Geo.bodyAngle, Math.PI) < 0.08, `Turbo 180 deg expected ~PI rad, got ${t180Geo.bodyAngle}`);
assert.ok(t180Geo.headArc.y > t180Geo.torsoSeg.y1, 'At 180 deg head must be below hips');
assert.ok(t180Geo.shins[0].y2 < t180Geo.torsoSeg.y1, 'At 180 deg feet must be above hips');

// 6. Remote MP player / client bot in Turbo without turboBodyAngle (inferred from vx, vy)
const turboRemoteLeft = createCaptureCtx();
drawLocalPlayerThermalVision(turboRemoteLeft.ctx, {
  x: 1000, y: 900, w: 24, h: 70,
  vx: -12, vy: 0, facing: -1, onGround: false, isJumping: true,
  isJetpacking: true, isTurboFlying: true, turboIntensity: 1,
  isRemote: true
}, 1);
assert.equal(turboRemoteLeft.stats().nanDetected, false, 'No NaN in remote Turbo left');
const trGeo = getTorsoAndHead(turboRemoteLeft);
assert.ok(angleDiff(trGeo.bodyAngle, -Math.PI / 2) < 0.12, `Remote Turbo flying left expected ~-PI/2, got ${trGeo.bodyAngle}`);

// 7. Rolling / Dive rotation
const rollMid = createCaptureCtx();
drawLocalPlayerThermalVision(rollMid.ctx, {
  x: 1000, y: 1040, w: 24, h: 30, rollPrevHeight: 70,
  vx: 7, vy: 0, facing: 1, rollDir: 1, onGround: true,
  isRolling: true, rollStage: 'ROLL', rollProgress: 0.6
}, 1);
assert.equal(rollMid.stats().nanDetected, false, 'No NaN in roll thermal pose');
assert.equal(rollMid.stats().rotateCalls, 0);
const rollGeo = getTorsoAndHead(rollMid);
assert.ok(angleDiff(rollGeo.bodyAngle, 0) > 1.0, `Mid-roll must rotate body far from upright vertical, got ${rollGeo.bodyAngle}`);

console.log('PASS: Tunnel thermal vision faithfully mirrors running, jetpack, 360 Turbo (45/180/remote), and roll poses.');
