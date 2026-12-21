// =========================================================================
// TEST-CAMERA-IMPULSE-REGRESSION.JS - REGRESJA PO ETAPIE 3 (IDLE + DPR)
// 1. Brak drgan w bezruchu przez 120 klatek (w tym po legacy triggerScreenShake)
// 2. Bezpieczny setter camera.shake (brak resetu kick/roll, brak podbicia traumy)
// 3. Powrot do dokladnego 0 w < 45 klatek po silnym wybuchu / strzale
// 4. Pelne pokrycie ekranu bez czarnego pasa dla DPR = 1, 2, 3 (844x390 CSS)
// =========================================================================

import assert from 'node:assert/strict';

globalThis.window = globalThis;
globalThis.innerWidth = 844;
globalThis.innerHeight = 390;
globalThis.devicePixelRatio = 3;
globalThis.visualViewport = { width: 844, height: 390, addEventListener: () => {} };
globalThis.isTouchDevice = true;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.matchMedia = () => ({ matches: false });
globalThis.location = { search: '' };
globalThis.GAME_STATE = { current: 'PLAYING' };
globalThis.gameState = 'PLAYING';
Object.defineProperty(globalThis, 'navigator', {
  value: { maxTouchPoints: 5, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' },
  configurable: true
});

const mockCanvas = {
  width: 1055,
  height: 488,
  clientWidth: 0,
  clientHeight: 0,
  getContext: () => null
};
globalThis.document = {
  getElementById: () => mockCanvas,
  querySelector: () => mockCanvas,
  querySelectorAll: () => [],
  createElement: () => ({ width: 0, height: 0, getContext: () => null }),
  addEventListener: () => {},
  removeEventListener: () => {}
};

const {
  cameraImpulseState,
  addCameraKick,
  addCameraTrauma,
  triggerExplosionCameraImpulse,
  triggerWeaponCameraKick,
  triggerMeleeImpactCameraImpulse,
  updateCameraImpulses,
  getCameraImpulseTransform,
  resetCameraImpulses
} = await import('../js/camera/impulse.js');

const {
  camera,
  setCameraCanvas,
  updateCanvasDimensionsCache,
  getCanvasLogicalWidth,
  getCanvasLogicalHeight,
  updateCamera,
  applyCameraTransform,
  triggerScreenShake,
  shakeImpulse
} = await import('../js/camera.js');

setCameraCanvas(mockCanvas);

// TEST 1: Cache wymiarow dla DPR = 1, 2, 3 gdy clientWidth === 0 (przed layoutem / po obrocie)
for (const dpr of [1, 2, 3]) {
  globalThis.devicePixelRatio = dpr;
  const optDpr = Math.min(dpr, 1.25);
  mockCanvas.width = Math.ceil(844 * optDpr);
  mockCanvas.height = Math.ceil(390 * optDpr);
  mockCanvas.clientWidth = 0;
  mockCanvas.clientHeight = 0;
  updateCanvasDimensionsCache();
  assert.equal(getCanvasLogicalWidth(), 844, `DPR=${dpr}: logicalWidth musi byc 844`);
  assert.equal(getCanvasLogicalHeight(), 390, `DPR=${dpr}: logicalHeight musi byc 390`);
}

// TEST 2: Bezruch przez 120 klatek + legacy triggerScreenShake/shakeImpulse od botow
resetCameraImpulses();
triggerScreenShake(12);
shakeImpulse(18, 0.2);
for (let i = 0; i < 120; i++) {
  updateCamera({ x: 260, y: 169, w: 24, h: 70, currentGroundY: 500, onGround: true, isDead: false }, null);
  const t = getCameraImpulseTransform();
  assert.equal(t.kickX, 0, 'idle kickX != 0');
  assert.equal(t.kickY, 0, 'idle kickY != 0');
  assert.equal(t.roll, 0, 'idle roll != 0');
  assert.equal(t.zoomOffset, 0, 'idle zoomOffset != 0');
  assert.equal(t.rollOverscanScale, 1, 'idle overscan != 1');
  assert.equal(camera.shakeX, 0, 'idle shakeX != 0');
  assert.equal(camera.shakeY, 0, 'idle shakeY != 0');
}

// TEST 3: applyCameraTransform w bezruchu jest identyczne z baza (2 operacje, zero rotate/pivot)
function captureTransformOps(w, h) {
  const ops = [];
  const ctx = {
    save: () => ops.push(['save']),
    translate: (x, y) => ops.push(['translate', x, y]),
    rotate: (r) => ops.push(['rotate', r]),
    scale: (sx, sy) => ops.push(['scale', sx, sy])
  };
  applyCameraTransform(ctx, camera, w, h);
  return ops;
}
const idleOps = captureTransformOps(844, 390);
assert.equal(idleOps.length, 3, 'idle transform musi miec wylacznie save/scale/translate');
assert.equal(idleOps[1][0], 'scale');
assert.equal(idleOps[1][1], camera.zoom);
assert.equal(idleOps[2][0], 'translate');
assert.equal(idleOps[2][1], -camera.x);
assert.equal(idleOps[2][2], -camera.y);

// TEST 4: Bezpieczny setter camera.shake
resetCameraImpulses();
addCameraTrauma(12, 0.82);
addCameraKick(5, 0);
camera.shake = 4;
assert.equal(cameraImpulseState.trauma, 4, 'mniejsze przypisanie musi obnizyc traume');
assert.equal(cameraImpulseState.kickVx > 0, true, 'setter nie moze zerowac kick');
camera.shake = 0;
assert.equal(cameraImpulseState.trauma, 0, 'camera.shake = 0 musi zerowac traume');
assert.equal(cameraImpulseState.kickVx > 0, true, 'camera.shake = 0 nie moze zerowac kick');

// TEST 5: Powrot do dokladnego 0 w < 45 klatek po maksymalnych impulsach
for (const triggerFn of [
  () => triggerExplosionCameraImpulse(100, 100, 120, 120, 1.35),
  () => triggerWeaponCameraKick({ id: 'SNIPER', kickbackDistance: 7.8, muzzleRise: 0.22, crouchRecoilMult: 0.4 }, 0, false),
  () => triggerMeleeImpactCameraImpulse(1, true)
]) {
  resetCameraImpulses();
  triggerFn();
  let settledAt = -1;
  for (let i = 1; i <= 45; i++) {
    updateCameraImpulses(true);
    const t = getCameraImpulseTransform();
    if (
      t.kickX === 0 && t.kickY === 0 && t.roll === 0 &&
      t.zoomOffset === 0 && t.rollOverscanScale === 1 &&
      cameraImpulseState.trauma === 0 && cameraImpulseState.shakeX === 0 && cameraImpulseState.shakeY === 0
    ) {
      settledAt = i;
      break;
    }
  }
  assert.ok(settledAt > 0 && settledAt < 45, `impuls nie wrocil do 0 w < 45 klatek (settledAt=${settledAt})`);
}

// TEST 6: Overscan przy maksymalnym roll = 0.026 rad pokrywa wszystkie 4 rogi ekranu 844x390
const W = 844, H = 390, maxRoll = 0.026;
const scale = 1 + maxRoll * 2.15;
const cos = Math.cos(maxRoll), sin = Math.sin(maxRoll);
const halfW = W * 0.5, halfH = H * 0.5;
// Odwrotna transformacja rogow ekranu do przestrzeni warstwy swiata:
for (const [sx, sy] of [[0, 0], [W, 0], [0, H], [W, H]]) {
  const dx = sx - halfW;
  const dy = sy - halfH;
  const wx = (dx * cos + dy * sin) / scale;
  const wy = (-dx * sin + dy * cos) / scale;
  assert.ok(Math.abs(wx) <= halfW + 0.01, `rog (${sx},${sy}) poza pokryciem X: ${wx}`);
  assert.ok(Math.abs(wy) <= halfH + 0.01, `rog (${sx},${sy}) poza pokryciem Y: ${wy}`);
}

console.log('[PASS] test-camera-impulse-regression: idle 120f, DPR 1/2/3, setter, settle <45f, corner overscan OK');
