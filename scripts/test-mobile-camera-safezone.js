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
  setCameraMouseScreenPos,
  updateCanvasDimensionsCache,
  isMobileDevice,
  isTouchCameraActive,
  getMobileThumbSafeMetrics,
  getArenaCameraProfile,
  getArenaVisualBounds,
  computeArenaOverscrollState,
  drawArenaOverscrollMaskAndFrame,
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

// =========================================================================
// TEST 4: getArenaVisualBounds oraz globalna maska overscrollu (#000000 + ramka)
// =========================================================================
function createMockDrawCtx() {
  const ops = { fillRects: [], strokes: [], colors: [], gradients: [] };
  let _fillStyle = '#000000';
  let _strokeStyle = '#000000';
  return {
    ops,
    save() {},
    restore() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    set fillStyle(v) { _fillStyle = v; },
    get fillStyle() { return _fillStyle; },
    set strokeStyle(v) { _strokeStyle = v; },
    get strokeStyle() { return _strokeStyle; },
    lineWidth: 1,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    shadowBlur: 0,
    createLinearGradient(x0, y0, x1, y1) {
      const g = { x0, y0, x1, y1, stops: [] };
      g.addColorStop = (off, col) => g.stops.push({ off, col });
      ops.gradients.push(g);
      return g;
    },
    fillRect(x, y, w, h) {
      ops.fillRects.push({ x, y, w, h, fill: _fillStyle });
      if (typeof _fillStyle === 'string') ops.colors.push(_fillStyle);
    },
    stroke() {
      ops.strokes.push({ strokeStyle: _strokeStyle, lineWidth: this.lineWidth });
    }
  };
}

// 4a. Dokładne granice dla Aren 2-5
arena5State.currentFloorY = 1200;
arena5State.recyclerY = 1600;
assert.deepStrictEqual(getArenaVisualBounds('ARENA_2'), { key: 'ARENA_2', left: 0, right: 4000, top: 0, bottom: 1600 });
assert.deepStrictEqual(getArenaVisualBounds('ARENA_3'), { key: 'ARENA_3', left: 0, right: 4400, top: 0, bottom: 1400 });
assert.deepStrictEqual(getArenaVisualBounds('ARENA_4'), { key: 'ARENA_4', left: 0, right: 3800, top: 0, bottom: 1500 });
assert.deepStrictEqual(getArenaVisualBounds('ARENA_5'), { key: 'ARENA_5', left: 0, right: 1600, top: null, bottom: 1224 });

// Arena 5 z podniesiona wieza i aktywnym utylizatorem nie obcina utylizatora
arena5State.currentFloorY = 700;
arena5State.recyclerY = 780;
const a5RaisedBounds = getArenaVisualBounds('ARENA_5');
assert.ok(a5RaisedBounds.bottom >= 816, `Arena 5 z podniesiona wieza musi obejmowac utylizator (bottom=${a5RaisedBounds.bottom})`);
arena5State.currentFloorY = 1200;
arena5State.recyclerY = 1600;

// 4b. Desktop (1920x1080): zero overscrollu i zero operacji rysowania maski na wszystkich 4 arenach
for (const arena of ARENA_SCENARIOS) {
  setViewport(1920, 1080, false);
  setCameraArenaId(arena.id);
  setCameraGroundY(arena.groundY);
  const p = { x: 120, y: arena.floorY, w: 24, h: 70, vx: 0, vy: 0, facing: 1, isDead: false };
  updateCamera(p, null);
  const st = computeArenaOverscrollState(camera, arena.id);
  assert.strictEqual(st.hasAnyOverscroll, false, `Desktop ${arena.id}: brak overscrollu dla maski`);
  const dCtx = createMockDrawCtx();
  drawArenaOverscrollMaskAndFrame(dCtx, camera, arena.id);
  assert.strictEqual(dCtx.ops.fillRects.length, 0, `Desktop ${arena.id}: maska nie rysuje zadnych prostokatow`);
  assert.strictEqual(dCtx.ops.strokes.length, 0, `Desktop ${arena.id}: ramka nie rysuje linii na desktopie`);
}

// 4c. Mobile (844x390 i 667x375): maska #000000 dokladnie poza granicami, bez zakrycia gracza
for (const vp of MOBILE_VIEWPORTS) {
  for (const arena of ARENA_SCENARIOS) {
    setViewport(vp.width, vp.height, true);
    setCameraArenaId(arena.id);
    setCameraGroundY(arena.groundY);
    const profile = getArenaCameraProfile(arena.id);
    const bounds = getArenaVisualBounds(arena.id);

    // Scenariusz lewej sciany oraz prawej sciany (przy podlodze/dole)
    for (const edgeCase of [
      { label: 'lewa-krawedz', x: profile.minX, y: arena.floorY },
      { label: 'prawa-krawedz', x: profile.maxX - 24, y: arena.floorY }
    ]) {
      camera._initialized = false;
      const p = { x: edgeCase.x, y: edgeCase.y, w: 24, h: 70, vx: 0, vy: 0, facing: 1, isDead: false };
      updateCamera(p, null);
      const st = computeArenaOverscrollState(camera, arena.id);
      assert.strictEqual(st.hasAnyOverscroll, true, `${arena.id}@${vp.width}x${vp.height} ${edgeCase.label}: oczekiwano aktywnego overscrollu`);

      if (edgeCase.label === 'lewa-krawedz') {
        assert.ok(st.overscrollLeft && st.leftMaskRect, `${arena.id} ${edgeCase.label}: brak lewej maski`);
        assert.ok(st.leftMaskRect.x <= camera.x, 'Lewa maska musi siegac co najmniej do lewej krawedzi kamery');
        assert.ok(st.leftMaskRect.x + st.leftMaskRect.w >= bounds.left, 'Lewa maska musi pokrywac obszar do x=bounds.left');
      } else {
        assert.ok(st.overscrollRight && st.rightMaskRect, `${arena.id} ${edgeCase.label}: brak prawej maski`);
        assert.ok(st.rightMaskRect.x <= bounds.right, 'Prawa maska musi zaczynac sie przy x=bounds.right');
        assert.ok(st.rightMaskRect.x + st.rightMaskRect.w >= camera.x + camera.viewWidth, 'Prawa maska musi siegac za prawa krawedz kamery');
      }

      if (camera.y + camera.viewHeight > bounds.bottom + (0.25 / camera.zoom)) {
        assert.ok(st.overscrollBottom && st.bottomMaskRect, `${arena.id} ${edgeCase.label}: brak dolnej maski`);
        assert.ok(st.bottomMaskRect.y <= bounds.bottom, 'Dolna maska musi zaczynac sie przy y=bounds.bottom');
        assert.ok(st.bottomMaskRect.y + st.bottomMaskRect.h >= camera.y + camera.viewHeight, 'Dolna maska musi pokrywac dol ekranu');
      }

      // Weryfikacja, ze zadna maska nie zaslania wnetrza/pozycji ekranowej gracza (margines 1px stykowej ramki)
      const pScreenCenter = worldToScreen(p.x + p.w * 0.5, p.y + p.h * 0.5, camera);
      const maskRects = [st.leftMaskRect, st.rightMaskRect, st.bottomMaskRect, st.topMaskRect].filter(Boolean);
      for (const mr of maskRects) {
        const mTL = worldToScreen(mr.x, mr.y, camera);
        const mBR = worldToScreen(mr.x + mr.w, mr.y + mr.h, camera);
        const insideMask = pScreenCenter.x >= mTL.x && pScreenCenter.x <= mBR.x && pScreenCenter.y >= mTL.y && pScreenCenter.y <= mBR.y;
        assert.strictEqual(insideMask, false, `${arena.id}@${vp.width}x${vp.height} ${edgeCase.label}: maska nie moze zaslaniac gracza`);
      }

      const mCtx = createMockDrawCtx();
      drawArenaOverscrollMaskAndFrame(mCtx, camera, arena.id);
      assert.ok(mCtx.ops.colors.includes('#000000'), `${arena.id} ${edgeCase.label}: maska musi uzywac czystej czerni #000000`);
      assert.strictEqual(mCtx.ops.gradients.length, 0, `${arena.id} ${edgeCase.label}: bez createLinearGradient w petli klatki`);
      assert.ok(mCtx.ops.colors.some((c) => c.startsWith('rgba(0, 0, 0,')), `${arena.id} ${edgeCase.label}: musi rysowac subtelna winiete przy granicy`);
      assert.ok(mCtx.ops.strokes.length === 1 && mCtx.ops.strokes[0].strokeStyle === 'rgba(148, 163, 184, 0.28)', `${arena.id} ${edgeCase.label}: musi rysowac stonowana ramke granicy`);
    }
  }
}

// =========================================================================
// TEST 5: Pionowy look-ahead (gora/dol) na PC i mobile (ARENA_1 915x412)
// =========================================================================
function stepCameraFrames(player, frames = 50) {
  for (let i = 0; i < frames; i++) {
    updateCamera(player, null);
  }
}

// 5a. PC (1920x1080) na ARENA_1: celowanie w gore (-PI/2), poziom (0) i w dol (+PI/2)
setViewport(1920, 1080, false);
setCameraArenaId('ARENA_1');
setCameraGroundY(2100);
const pcPlayer = {
  x: 1988, y: 1500, w: 24, h: 70, vx: 0, vy: 0, facing: 1,
  isDead: false, isAiming: true, isShooting: false, isHolstered: false,
  aimAngle: 0, currentWeapon: { id: 'ASSAULT', isMelee: false }
};
setCameraMouseScreenPos(960, 540);
camera._initialized = false;
stepCameraFrames(pcPlayer, 50);
const pcNeutralY = camera.y;

pcPlayer.aimAngle = -Math.PI / 2;
setCameraMouseScreenPos(960, 40);
stepCameraFrames(pcPlayer, 50);
const pcUpY = camera.y;
assert.ok(pcUpY < pcNeutralY - 80, `PC celowanie w gore powinno wyraznie podniesc kamere (up=${pcUpY.toFixed(1)} vs neutral=${pcNeutralY.toFixed(1)})`);

pcPlayer.aimAngle = Math.PI / 2;
setCameraMouseScreenPos(960, 1040);
stepCameraFrames(pcPlayer, 50);
const pcDownY = camera.y;
assert.ok(pcDownY > pcNeutralY + 100, `PC celowanie w dol powinno wyraznie obnizyc kamere (down=${pcDownY.toFixed(1)} vs neutral=${pcNeutralY.toFixed(1)})`);

// Powrot celownika do poziomu na PC
pcPlayer.aimAngle = 0;
setCameraMouseScreenPos(960, 540);
stepCameraFrames(pcPlayer, 85);
assert.ok(Math.abs(camera.aimLeadY) < 1, `PC aimLeadY powinien wrocic do zera po powrocie do poziomu (aimLeadY=${camera.aimLeadY.toFixed(2)})`);
assert.ok(Math.abs(camera.y - pcNeutralY) < 2, `PC kamera powinna wrocic do pozycji neutralnej (y=${camera.y.toFixed(1)} vs neutral=${pcNeutralY.toFixed(1)})`);

// 5b. Mobile panoramiczny (915x412) na ARENA_1: celowanie w gore/dol + twarda ochrona widocznosci gracza
setViewport(915, 412, true);
setCameraArenaId('ARENA_1');
setCameraGroundY(2100);
const mobPlayer = {
  x: 1988, y: 1500, w: 24, h: 70, vx: 0, vy: 0, facing: 1,
  isDead: false, isAiming: false, isShooting: false, isHolstered: false,
  aimAngle: 0, currentWeapon: { id: 'ASSAULT', isMelee: false }
};
camera._initialized = false;
stepCameraFrames(mobPlayer, 50);
const mobNeutralY = camera.y;

// Celowanie w gore prawym drazkiem
mobPlayer.isAiming = true;
mobPlayer.aimAngle = -Math.PI / 2;
globalThis.rightStick = { active: true, axisX: 0, axisY: -1, power: 1 };
stepCameraFrames(mobPlayer, 50);
const mobUpY = camera.y;
const mobCamDeltaY = mobNeutralY - mobUpY;
assert.ok(
  mobUpY === 0 || mobCamDeltaY >= 0.22 * camera.viewHeight,
  `Mobile 915x412 celowanie w gore powinno wyraznie podniesc kamere (deltaY=${mobCamDeltaY.toFixed(1)}, viewH=${camera.viewHeight.toFixed(1)})`
);
const mobUpScreen = worldToScreen(mobPlayer.x + mobPlayer.w * 0.5, mobPlayer.y + mobPlayer.h * 0.5, camera);
const mobUpScreenRatio = mobUpScreen.y / 412;
assert.ok(
  mobUpScreenRatio >= 0.64 && mobUpScreenRatio <= 0.86,
  `Mobile up: gracz powinien zjechac wyraznie ponizej srodka kadru i pozostac bezpiecznie nad dolna krawedzia (screenY/H=${mobUpScreenRatio.toFixed(3)})`
);

// Celowanie w dol prawym drazkiem
mobPlayer.aimAngle = Math.PI / 2;
globalThis.rightStick = { active: true, axisX: 0, axisY: 1, power: 1 };
stepCameraFrames(mobPlayer, 50);
const mobDownY = camera.y;
assert.ok(mobDownY > mobNeutralY + 90, `Mobile 915x412 celowanie w dol powinno wyraznie przesunac kamere w dol (down=${mobDownY.toFixed(1)} vs neutral=${mobNeutralY.toFixed(1)})`);
const mobDownScreen = worldToScreen(mobPlayer.x + mobPlayer.w * 0.5, mobPlayer.y + mobPlayer.h * 0.5, camera);
assert.ok(mobDownScreen.y >= 412 * 0.18 && mobDownScreen.y <= 412 * 0.82, `Mobile down: gracz musi pozostac bezpiecznie w kadrze (screenY=${mobDownScreen.y.toFixed(1)} / 412)`);

// Puszczenie prawego drazka -> plynna neutralizacja
mobPlayer.isAiming = false;
mobPlayer.aimAngle = 0;
globalThis.rightStick = { active: false, axisX: 0, axisY: 0, power: 0 };
stepCameraFrames(mobPlayer, 65);
assert.ok(Math.abs(camera.aimLeadY) < 1, `Mobile aimLeadY musi wrocic do 0 po puszczeniu drazka (aimLeadY=${camera.aimLeadY.toFixed(2)})`);
stepCameraFrames(mobPlayer, 140);
assert.ok(Math.abs(camera.y - mobNeutralY) < 3, `Mobile kamera musi wrocic do pozycji neutralnej (y=${camera.y.toFixed(1)} vs neutral=${mobNeutralY.toFixed(1)})`);

// =========================================================================
// TEST 6: Plynne oddalenie snajperskie (+20% FOV) na 915x412 (ARENA_1)
// =========================================================================
setViewport(915, 412, true);
setCameraArenaId('ARENA_1');
setCameraGroundY(2100);
const sniperTestPlayer = {
  x: 1988, y: 1500, w: 24, h: 70, vx: 0, vy: 0, facing: 1,
  isDead: false, isAiming: true, isShooting: false, isHolstered: false,
  aimAngle: 0, currentWeapon: { id: 'ASSAULT_RIFLE', isMelee: false }
};
globalThis.rightStick = { active: true, axisX: 1, axisY: 0, power: 1 };
camera._initialized = false;
stepCameraFrames(sniperTestPlayer, 60);
const baseSniperTestZoom = camera.zoom;
const baseSniperTestW = camera.viewWidth;
const baseSniperTestH = camera.viewHeight;

sniperTestPlayer.currentWeapon = { id: 'SNIPER', isMelee: false };
stepCameraFrames(sniperTestPlayer, 80);
const activeSniperZoom = camera.zoom;
const activeSniperW = camera.viewWidth;
const activeSniperH = camera.viewHeight;
const zoomDropRatio = 1 - (activeSniperZoom / baseSniperTestZoom);
const fovGainW = (activeSniperW / baseSniperTestW) - 1;
const fovGainH = (activeSniperH / baseSniperTestH) - 1;
assert.ok(
  zoomDropRatio >= 0.14 && zoomDropRatio <= 0.21,
  `Sniper zoom powinien spasc o ~15%-20% (spadek=${(zoomDropRatio * 100).toFixed(1)}%, base=${baseSniperTestZoom.toFixed(4)}, sniper=${activeSniperZoom.toFixed(4)})`
);
assert.ok(
  fovGainW >= 0.17 && fovGainW <= 0.24 && fovGainH >= 0.17 && fovGainH <= 0.24,
  `Sniper viewWidth/viewHeight powinny wzrosnac o ~18%-22% (dW=${(fovGainW * 100).toFixed(1)}%, dH=${(fovGainH * 100).toFixed(1)}%)`
);
assert.ok(activeSniperW <= 4000 && activeSniperH <= 4000, 'Sniper FOV nie moze przekroczyc rozmiarow areny');

// Powrot po puszczeniu drazka + wygasnieciu podtrzymania
globalThis.rightStick = { active: false, axisX: 0, axisY: 0, power: 0 };
sniperTestPlayer.isAiming = false;
stepCameraFrames(sniperTestPlayer, 180);
assert.ok(Math.abs(camera.sniperZoomFactor - 1.0) < 0.01, `sniperZoomFactor musi wrocic do 1.0 (got ${camera.sniperZoomFactor.toFixed(3)})`);
const returnedZoom = camera.zoom;
assert.ok(returnedZoom > activeSniperZoom + 0.05, `Zoom powinien plynnie wrocic po puszczeniu drazka (returned=${returnedZoom.toFixed(4)} vs sniper=${activeSniperZoom.toFixed(4)})`);
const sniperReturnScreen = worldToScreen(sniperTestPlayer.x + sniperTestPlayer.w * 0.5, sniperTestPlayer.y + sniperTestPlayer.h * 0.5, camera);
assert.ok(
  sniperReturnScreen.x >= 40 && sniperReturnScreen.x <= 875 && sniperReturnScreen.y >= 40 && sniperReturnScreen.y <= 372,
  `Gracz musi pozostac w bezpiecznym kadrze po powrocie zoomu (${sniperReturnScreen.x.toFixed(1)}, ${sniperReturnScreen.y.toFixed(1)})`
);

// Natychmiastowy powrot po zmianie broni ze SNIPER na ASSAULT_RIFLE
sniperTestPlayer.isAiming = true;
globalThis.rightStick = { active: true, axisX: 1, axisY: 0, power: 1 };
stepCameraFrames(sniperTestPlayer, 60);
sniperTestPlayer.currentWeapon = { id: 'ASSAULT_RIFLE', isMelee: false };
stepCameraFrames(sniperTestPlayer, 120);
assert.ok(Math.abs(camera.zoom - baseSniperTestZoom) < 0.01, `Po zmianie broni zoom musi wrocic do bazowego (${camera.zoom.toFixed(4)} vs ${baseSniperTestZoom.toFixed(4)})`);
console.log(`SNIPER_ZOOM_TEST: base=${baseSniperTestZoom.toFixed(4)} (${baseSniperTestW.toFixed(1)}x${baseSniperTestH.toFixed(1)}) -> sniper=${activeSniperZoom.toFixed(4)} (${activeSniperW.toFixed(1)}x${activeSniperH.toFixed(1)})`);

// =========================================================================
// TEST 7: Brak gornej maski przy y=0 i shakeY=-12 + zachowany prawy pas overscroll
// =========================================================================
setViewport(915, 412, true);
setCameraArenaId('ARENA_1');
camera.zoom = 1;
camera.viewWidth = 915;
camera.viewHeight = 412;
camera.x = 1200;
camera.y = 0;
camera.shakeX = 0;
camera.shakeY = -12;

const topShakeState = computeArenaOverscrollState(camera, 'ARENA_1', 915, 412);
assert.strictEqual(topShakeState.overscrollTop, false, 'overscrollTop musi byc false na szczycie areny (y=0, shakeY=-12)');
assert.strictEqual(topShakeState.topMaskRect, null, 'topMaskRect musi byc null na szczycie areny');
assert.strictEqual(topShakeState.hasAnyOverscroll, false, 'hasAnyOverscroll musi byc false przy samym shakeY=-12 na gornej krawedzi');

const overscrollCalls = [];
const mockOverscrollCtx = {
  globalAlpha: 1,
  globalCompositeOperation: 'source-over',
  shadowBlur: 0,
  fillStyle: '',
  strokeStyle: '',
  lineWidth: 1,
  save() {},
  restore() {},
  beginPath() {},
  moveTo() {},
  lineTo() {},
  stroke() {},
  fillRect(x, y, w, h) {
    overscrollCalls.push({ x, y, w, h, fillStyle: this.fillStyle });
  },
  createLinearGradient() {
    throw new Error('createLinearGradient nie moze byc wywolywane w drawArenaOverscrollMaskAndFrame');
  }
};
drawArenaOverscrollMaskAndFrame(mockOverscrollCtx, camera, 'ARENA_1');
assert.strictEqual(overscrollCalls.length, 0, 'Na szczycie ARENA_1 (y=0, shakeY=-12) nie wolno rysowac zadnego gornego paska');

camera.x = 4000 - camera.viewWidth + 120;
camera.y = 0;
camera.shakeY = -12;
const rightOverscrollState = computeArenaOverscrollState(camera, 'ARENA_1', 915, 412);
assert.strictEqual(rightOverscrollState.overscrollTop, false, 'overscrollTop pozostaje false nawet przy prawym overscrollu');
assert.strictEqual(rightOverscrollState.topMaskRect, null, 'topMaskRect pozostaje null');
assert.strictEqual(rightOverscrollState.overscrollRight, true, 'Celowy prawy pas overscrollRight musi byc aktywny');
assert.ok(rightOverscrollState.rightMaskRect !== null, 'rightMaskRect musi istniec przy cam.x > worldWidth - viewWidth');
drawArenaOverscrollMaskAndFrame(mockOverscrollCtx, camera, 'ARENA_1');
assert.ok(
  overscrollCalls.some((c) => c.fillStyle === '#000000' && c.x >= 3999),
  'drawArenaOverscrollMaskAndFrame musi narysowac prawy czarny pas poza x=4000'
);

console.log('TEST-MOBILE-CAMERA-SAFEZONE PASSED');
