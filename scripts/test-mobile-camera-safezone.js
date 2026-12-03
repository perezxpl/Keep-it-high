// =========================================================================
// TEST-MOBILE-CAMERA-SAFEZONE.JS - WERYFIKACJA KAMERY MOBILNEJ I STREF KCIUKOW
// Testuje:
// 1. Brak wchodzenia sylwetki gracza w lewa i prawa strefe kciukow na mobile (844x390, 667x375)
//    na wszystkich 4 aktywnych arenach (ARENA_2, ARENA_3, ARENA_4, ARENA_5)
//    - w centrum mapy, przy lewej i prawej scianie, na dole/podlodze, w skoku oraz przy max aim look-ahead
// 2. Poprawna izolacje desktopu (1920x1080, 1280x720): brak overscrollu, identyczne granice i clamping
// 3. Zgodnosc worldToScreen <-> screenToWorld oraz cullingu (isPlayerCulledByCamera, getProjectileViewBounds)
// =========================================================================

import assert from 'node:assert';

globalThis.window = globalThis;
globalThis.innerWidth = 844;
globalThis.innerHeight = 390;
globalThis.devicePixelRatio = 1;
if (!globalThis.navigator) {
  Object.defineProperty(globalThis, 'navigator', {
    value: { maxTouchPoints: 5, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' },
    configurable: true
  });
}
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.matchMedia = () => ({ matches: false });
globalThis.location = { search: '' };
globalThis.GAME_STATE = { current: 'PLAYING' };
globalThis.gameState = 'PLAYING';

globalThis.document = {
  createElement: () => ({
    getContext: () => ({
      save() {}, restore() {}, clearRect() {}, fillRect() {}, strokeRect() {},
      beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {}
    }),
    width: 844,
    height: 390
  }),
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  removeEventListener: () => {}
};
globalThis.Image = class {
  constructor() {
    this.naturalWidth = 512;
    this.naturalHeight = 512;
    this.width = 512;
    this.height = 512;
    this.complete = true;
    this.src = '';
  }
};

globalThis.leftStick = { active: false, axisX: 0, axisY: 0, power: 0 };
globalThis.rightStick = { active: false, axisX: 0, axisY: 0, power: 0 };

const { setTouchDevice } = await import('../js/config.js');
const { arena5State } = await import('../js/arenas/arena5/state.js');
globalThis.arena5State = arena5State;

const {
  camera,
  updateCamera,
  clampCamera,
  setCameraArenaId,
  setCameraGroundY,
  updateCanvasDimensionsCache,
  isMobileDevice,
  isTouchCameraActive,
  getMobileThumbSafeMetrics,
  getArenaCameraProfile,
  worldToScreen,
  screenToWorld
} = await import('../js/camera.js');
const { isPlayerCulledByCamera } = await import('../js/player/renderer/overlays.js');
const { getProjectileViewBounds } = await import('../js/projectiles/state.js');

function setViewport(width, height, isTouch) {
  globalThis.innerWidth = width;
  globalThis.innerHeight = height;
  globalThis.isTouchDevice = isTouch;
  setTouchDevice(isTouch);
  Object.defineProperty(globalThis, 'navigator', {
    value: {
      maxTouchPoints: isTouch ? 5 : 0,
      userAgent: isTouch
        ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'
        : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
    },
    configurable: true
  });
  globalThis.leftStick.active = false;
  globalThis.leftStick.power = 0;
  globalThis.rightStick.active = false;
  globalThis.rightStick.axisX = 0;
  globalThis.rightStick.axisY = 0;
  globalThis.rightStick.power = 0;
  camera._initialized = false;
  camera.elevationFactor = 0;
  camera.aimZoomFactor = 0;
  camera.aimZoomHoldFrames = 0;
  camera.shakeX = 0;
  camera.shakeY = 0;
  isMobileDevice(true);
  updateCanvasDimensionsCache();
}

function rectsOverlap(ax1, ay1, ax2, ay2, bx1, by1, bx2, by2) {
  return ax1 < bx2 && ax2 > bx1 && ay1 < by2 && ay2 > by1;
}

function getScreenThumbRectangles(width, height, zoom) {
  const m = getMobileThumbSafeMetrics(width, height, zoom);
  return {
    metrics: m,
    leftThumb: {
      x1: 0,
      y1: m.leftBaseY - m.leftR,
      x2: m.leftBaseX + m.leftR,
      y2: height
    },
    rightThumb: {
      x1: Math.min(m.rightBaseX - m.rightR, m.rightClusterMinX),
      y1: m.thumbTopY + 10,
      x2: width,
      y2: height
    }
  };
}

function stepAndAssertMobileSafeZone(label, player, width, height, stickConfig = null) {
  if (stickConfig) {
    globalThis.rightStick.active = !!stickConfig.active;
    globalThis.rightStick.axisX = stickConfig.axisX || 0;
    globalThis.rightStick.axisY = stickConfig.axisY || 0;
    globalThis.rightStick.power = stickConfig.power || 0;
  } else {
    globalThis.rightStick.active = false;
    globalThis.rightStick.axisX = 0;
    globalThis.rightStick.axisY = 0;
    globalThis.rightStick.power = 0;
  }

  for (let frame = 0; frame < 45; frame++) {
    updateCamera(player, null);
    const tl = worldToScreen(player.x, player.y, camera);
    const br = worldToScreen(player.x + player.w, player.y + player.h, camera);
    const { leftThumb, rightThumb } = getScreenThumbRectangles(width, height, camera.zoom);

    assert.ok(
      tl.x >= -1 && br.x <= width + 1 && tl.y >= -1 && br.y <= height + 1,
      `[${label}] Klatka ${frame}: postac poza ekranem (${tl.x.toFixed(1)}..${br.x.toFixed(1)}, ${tl.y.toFixed(1)}..${br.y.toFixed(1)})`
    );
    assert.ok(
      !rectsOverlap(tl.x, tl.y, br.x, br.y, leftThumb.x1, leftThumb.y1, leftThumb.x2, leftThumb.y2),
      `[${label}] Klatka ${frame}: postac weszla w lewa strefe kciuka (${tl.x.toFixed(1)}..${br.x.toFixed(1)}, ${tl.y.toFixed(1)}..${br.y.toFixed(1)}) vs L(${leftThumb.x1}..${leftThumb.x2}, ${leftThumb.y1}..${leftThumb.y2})`
    );
    assert.ok(
      !rectsOverlap(tl.x, tl.y, br.x, br.y, rightThumb.x1, rightThumb.y1, rightThumb.x2, rightThumb.y2),
      `[${label}] Klatka ${frame}: postac weszla w prawa strefe kciuka (${tl.x.toFixed(1)}..${br.x.toFixed(1)}, ${tl.y.toFixed(1)}..${br.y.toFixed(1)}) vs R(${rightThumb.x1}..${rightThumb.x2}, ${rightThumb.y1}..${rightThumb.y2})`
    );
  }
}

const ARENA_SCENARIOS = [
  { id: 'ARENA_2', groundY: 1150, floorY: 1080, airY: 640 },
  { id: 'ARENA_3', groundY: 1200, floorY: 1130, airY: 680 },
  { id: 'ARENA_4', groundY: 1040, floorY: 970, airY: 560 },
  { id: 'ARENA_5', groundY: 1200, floorY: 1130, airY: 320 }
];

const MOBILE_VIEWPORTS = [
  { width: 844, height: 390 },
  { width: 667, height: 375 }
];

for (const vp of MOBILE_VIEWPORTS) {
  for (const arena of ARENA_SCENARIOS) {
    setViewport(vp.width, vp.height, true);
    setCameraArenaId(arena.id);
    setCameraGroundY(arena.groundY);
    arena5State.currentFloorY = 1200;
    arena5State.minCameraY = null;

    assert.strictEqual(isTouchCameraActive(), true, `${arena.id} ${vp.width}x${vp.height}: isTouchCameraActive musi byc true`);

    const profile = getArenaCameraProfile(arena.id);
    const centerPlayerX = (profile.minX + profile.maxX) * 0.5 - 12;

    const testCases = [
      { name: 'centrum-neutral', x: centerPlayerX, y: arena.floorY, stick: null },
      { name: 'lewa-sciana', x: profile.minX, y: arena.floorY, stick: null },
      { name: 'prawa-sciana', x: profile.maxX - 24, y: arena.floorY, stick: null },
      { name: 'skok-centrum', x: centerPlayerX, y: arena.airY, stick: null },
      { name: 'aim-lewo-max-przy-lewej-scianie', x: profile.minX, y: arena.floorY, stick: { active: true, axisX: -1, axisY: 0.35, power: 1 } },
      { name: 'aim-prawo-max-przy-prawej-scianie', x: profile.maxX - 24, y: arena.floorY, stick: { active: true, axisX: 1, axisY: 0.35, power: 1 } },
      { name: 'aim-gora-max', x: centerPlayerX, y: arena.floorY, stick: { active: true, axisX: 0, axisY: -1, power: 1 } },
      { name: 'aim-dol-max-przy-ziemi', x: centerPlayerX, y: arena.floorY, stick: { active: true, axisX: 0.3, axisY: 1, power: 1 } }
    ];

    for (const tc of testCases) {
      camera._initialized = false;
      const player = {
        x: tc.x,
        y: tc.y,
        w: 24,
        h: 70,
        vx: 0,
        vy: 0,
        facing: tc.x > centerPlayerX ? -1 : 1,
        isDead: false,
        isAiming: !!tc.stick,
        isShooting: false,
        isHolstered: false,
        currentWeapon: { id: 'ASSAULT', isMelee: false }
      };
      stepAndAssertMobileSafeZone(`${arena.id}@${vp.width}x${vp.height}:${tc.name}`, player, vp.width, vp.height, tc.stick);

      if (tc.name === 'centrum-neutral') {
        const pCenterScreen = worldToScreen(player.x + player.w * 0.5, player.y + player.h * 0.5, camera);
        const normY = pCenterScreen.y / vp.height;
        assert.ok(
          normY >= 0.32 && normY <= 0.52,
          `${arena.id}@${vp.width}x${vp.height}: pionowa pozycja gracza w biegu (${(normY * 100).toFixed(1)}%) powinna byc nad dolna strefa kciukow (~42-48%)`
        );
      }
    }
  }
}

// Weryfikacja izolacji desktopu (zero overscrollu, identyczne granice)
for (const vp of [{ width: 1920, height: 1080 }, { width: 1280, height: 720 }]) {
  for (const arena of ARENA_SCENARIOS) {
    setViewport(vp.width, vp.height, false);
    setCameraArenaId(arena.id);
    setCameraGroundY(arena.groundY);
    arena5State.currentFloorY = 1200;
    arena5State.minCameraY = null;

    assert.strictEqual(isTouchCameraActive(), false, `Desktop ${vp.width}x${vp.height}: isTouchCameraActive musi byc false`);

    const profile = getArenaCameraProfile(arena.id);
    const pLeft = { x: profile.minX, y: arena.floorY, w: 24, h: 70, vx: 0, vy: 0, facing: 1, isDead: false };
    updateCamera(pLeft, null);
    clampCamera(camera);

    if (!profile.isVerticalTower && camera.viewWidth < profile.width) {
      assert.ok(camera.x >= profile.minX - 1e-6, `Desktop ${arena.id}: brak lewego overscrollu (cam.x=${camera.x})`);
      const pRight = { x: profile.maxX - 24, y: arena.floorY, w: 24, h: 70, vx: 0, vy: 0, facing: -1, isDead: false };
      camera._initialized = false;
      updateCamera(pRight, null);
      assert.ok(camera.x <= profile.maxX - camera.viewWidth + 1e-6, `Desktop ${arena.id}: brak prawego overscrollu (cam.x=${camera.x})`);
    }
    const maxDesktopY = profile.isVerticalTower ? 1200 - camera.viewHeight : profile.maxY - camera.viewHeight;
    assert.ok(camera.y <= maxDesktopY + 1e-6, `Desktop ${arena.id}: brak dolnego overscrollu (cam.y=${camera.y}, max=${maxDesktopY})`);
  }
}

// Weryfikacja worldToScreen <-> screenToWorld oraz cullingu przy ujemnym overscrollu camera.x < 0
setViewport(844, 390, true);
setCameraArenaId('ARENA_3');
setCameraGroundY(1200);
camera._initialized = false;
const edgePlayer = { x: 0, y: 1130, w: 24, h: 70, vx: 0, vy: 0, facing: 1, isDead: false };
updateCamera(edgePlayer, null);
assert.ok(camera.x < 0, `Oczekiwano ujemnego overscrollu przy lewej scianie na mobile (camera.x=${camera.x})`);

const screenPt = worldToScreen(edgePlayer.x, edgePlayer.y, camera);
const roundTrip = screenToWorld(screenPt.x, screenPt.y, camera);
assert.ok(Math.abs(roundTrip.x - edgePlayer.x) < 1e-6 && Math.abs(roundTrip.y - edgePlayer.y) < 1e-6, 'Round-trip worldToScreen <-> screenToWorld musi byc dokladny');
assert.strictEqual(isPlayerCulledByCamera(edgePlayer, camera), false, 'Gracz przy lewej scianie podczas overscrollu nie moze byc cullowany');

const projBounds = getProjectileViewBounds({ canvas: { width: 844 } }, 100);
assert.ok(Math.abs(projBounds.viewLeft - (camera.x - 100)) < 1e-6, 'getProjectileViewBounds.viewLeft musi uwzgledniac ujemne camera.x');
assert.ok(Math.abs(projBounds.viewRight - (camera.x + (844 / camera.zoom) + 100)) < 1e-6, 'getProjectileViewBounds.viewRight musi uwzgledniac zoom i camera.x');

console.log('TEST-MOBILE-CAMERA-SAFEZONE PASSED');
