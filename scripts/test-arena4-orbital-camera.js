// =========================================================================
// TEST-ARENA4-ORBITAL-CAMERA.JS
// Weryfikacja panoramicznej kamery orbitalnej (wszystkie 3 planetoidy w kadrze)
// na 1920x1080, 1280x720, 915x412, 844x390 oraz braku linii lasera celowniczego.
// =========================================================================

import assert from 'node:assert/strict';

globalThis.window = {
  innerWidth: 1920,
  innerHeight: 1080,
  devicePixelRatio: 1,
  location: { search: '', hostname: 'localhost', pathname: '/' },
  addEventListener() {},
  removeEventListener() {},
  matchMedia: () => ({ matches: false, addListener() {}, removeListener() {} }),
  isTouchDevice: false
};

const { ARENA_4_PLANETOID_DEFS, ARENA_4_WORLD_W, ARENA_4_WORLD_H } = await import('../js/arenas/arena4/layout.js');
const { resetArena4, updateArena4 } = await import('../js/arenas/arena4/state.js');
const { getPlanetoidStateById, planetoidStates } = await import('../js/arenas/arena4/planetoidPhysics.js');
const {
  ORBITAL_UNION_FIT_BOUNDS,
  orbitalControlState,
  activateOrbitalTurretAtTerminal,
  deactivateOrbitalTurret,
  computeOrbitalPanoramicFrame
} = await import('../js/arenas/arena4/planetoidStrike.js');
const {
  camera,
  setCameraArenaId,
  setCameraCanvas,
  updateCamera,
  clampCamera,
  computeArenaMinZoom,
  getArenaCameraProfile,
  updateCanvasDimensionsCache
} = await import('../js/camera.js');
const { getCameraOverride, clearCameraOverride } = await import('../js/cameraOverride.js');
const { drawArena4Background, drawArena4Foreground } = await import('../js/arenas/arena4/renderer.js');
const { drawPlanetoidTurretAimAndMuzzleFx } = await import('../js/arenas/arena4/turretRenderer.js');

let passed = 0;
function test(name, fn) {
  fn();
  console.log(`[PASS] ${name}`);
  passed++;
}

function makeMockCanvas(w, h) {
  return {
    width: w,
    height: h,
    clientWidth: w,
    clientHeight: h,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h })
  };
}

function makeSpyCtx(w, h) {
  let nanCount = 0;
  let maxShadowBlur = 0;
  let gradientCalls = 0;
  let filterUsed = false;
  let setLineDashCalls = 0;
  let strokeCalls = 0;
  let fillCalls = 0;
  let arcCalls = 0;
  let fullBackdropFill = false;
  let _sb = 0;
  let _flt = 'none';
  const chk = (a) => {
    for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) nanCount++;
  };
  const ctx = {
    canvas: makeMockCanvas(w, h),
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '10px monospace',
    textAlign: 'left', textBaseline: 'top', globalAlpha: 1, globalCompositeOperation: 'source-over',
    get shadowBlur() { return _sb; },
    set shadowBlur(v) { _sb = v; if (v > maxShadowBlur) maxShadowBlur = v; },
    get filter() { return _flt; },
    set filter(v) { _flt = v; if (v && v !== 'none') filterUsed = true; },
    save() {}, restore() {},
    translate(...a) { chk(a); }, rotate(...a) { chk(a); }, scale(...a) { chk(a); },
    setTransform(...a) { chk(a); },
    setLineDash() { setLineDashCalls++; },
    beginPath() {}, closePath() {},
    moveTo(...a) { chk(a); }, lineTo(...a) { chk(a); }, arc(...a) { chk(a); arcCalls++; },
    fill() { fillCalls++; }, stroke() { strokeCalls++; },
    fillRect(x, y, rw, rh) {
      chk([x, y, rw, rh]);
      if (x <= 0 && y <= 0 && rw >= w && rh >= h) fullBackdropFill = true;
    },
    strokeRect(...a) { chk(a); },
    drawImage(_i, ...a) { chk(a); }, fillText(_t, ...a) { chk(a); },
    createLinearGradient() { gradientCalls++; return { addColorStop() {} }; },
    createRadialGradient() { gradientCalls++; return { addColorStop() {} }; }
  };
  return {
    ctx,
    stats: () => ({ nanCount, maxShadowBlur, gradientCalls, filterUsed, setLineDashCalls, strokeCalls, fillCalls, arcCalls, fullBackdropFill })
  };
}

const VIEWPORTS = [
  { w: 1920, h: 1080, touch: false },
  { w: 1280, h: 720, touch: false },
  { w: 915, h: 412, touch: true },
  { w: 844, h: 390, touch: true }
];

test('1. Union bounding box frames all 3 planetoids across 1920x1080, 1280x720, 915x412, 844x390', () => {
  console.log('ORBITAL_UNION_FIT_BOUNDS:', ORBITAL_UNION_FIT_BOUNDS);
  setCameraArenaId('ARENA_4');

  for (const vp of VIEWPORTS) {
    resetArena4();
    clearCameraOverride();
    globalThis.window.innerWidth = vp.w;
    globalThis.window.innerHeight = vp.h;
    globalThis.window.isTouchDevice = vp.touch;
    globalThis.window.location.search = vp.touch ? '?mobile=1' : '';
    setCameraCanvas(makeMockCanvas(vp.w, vp.h));
    updateCanvasDimensionsCache();

    const p1 = getPlanetoidStateById('ODLAMEK');
    const op = { name: 'OP', team: 'CYAN', isDead: false, hp: 100, w: 24, h: 70, x: p1.terminalX - 12, y: p1.terminalY - 70, vx: 0, vy: 0 };

    camera._initialized = false;
    updateCamera(op, null);
    const normalZoom = camera.zoom;

    assert.equal(activateOrbitalTurretAtTerminal(op, { planetoidId: 'ODLAMEK' }), true);
    for (let f = 0; f < 90; f++) {
      updateOrbitalSafe(op);
      updateCamera(op, null);
    }
    clampCamera(camera);

    const viewW = vp.w / camera.zoom;
    const viewH = vp.h / camera.zoom;
    const frame = computeOrbitalPanoramicFrame(vp.w, vp.h);

    console.log(
      `  ${vp.w}x${vp.h}: zoom=${camera.zoom.toFixed(4)} (target=${frame.zoom.toFixed(4)}, normal=${normalZoom.toFixed(4)}) ` +
      `cam=(${Math.round(camera.x)}, ${Math.round(camera.y)}) view=(${Math.round(viewW)}x${Math.round(viewH)})`
    );

    assert.ok(camera.zoom < normalZoom, `${vp.w}x${vp.h}: orbital zoom must pull back below normal player zoom`);
    assert.ok(Math.abs(camera.zoom - frame.zoom) < 0.005, `${vp.w}x${vp.h}: camera.zoom must reach panoramic target (got ${camera.zoom}, expected ${frame.zoom})`);

    for (const def of ARENA_4_PLANETOID_DEFS) {
      const r = Math.max(def.radius, (def.unifiedSpriteWorldSize || 0) * 0.5);
      assert.ok(def.cx - r >= camera.x - 1, `${vp.w}x${vp.h}: ${def.code} left edge clipped (${def.cx - r} < ${camera.x})`);
      assert.ok(def.cx + r <= camera.x + viewW + 1, `${vp.w}x${vp.h}: ${def.code} right edge clipped (${def.cx + r} > ${camera.x + viewW})`);
      assert.ok(def.cy - r >= camera.y - 1, `${vp.w}x${vp.h}: ${def.code} top edge clipped (${def.cy - r} < ${camera.y})`);
      assert.ok(def.cy + r <= camera.y + viewH + 1, `${vp.w}x${vp.h}: ${def.code} bottom edge clipped (${def.cy + r} > ${camera.y + viewH})`);
    }

    // Background 100% coverage & clean Canvas2D audit at panoramic zoom
    const spy = makeSpyCtx(vp.w, vp.h);
    drawArena4Background(spy.ctx, camera);
    drawArena4Foreground(spy.ctx, camera);
    const st = spy.stats();
    assert.equal(st.fullBackdropFill, true, `${vp.w}x${vp.h}: backdrop must fill 100% of viewport`);
    assert.equal(st.nanCount, 0, `${vp.w}x${vp.h}: NaN in render`);
    assert.equal(st.maxShadowBlur, 0, `${vp.w}x${vp.h}: shadowBlur > 0`);
    assert.equal(st.gradientCalls, 0, `${vp.w}x${vp.h}: gradient in draw()`);
    assert.equal(st.filterUsed, false, `${vp.w}x${vp.h}: ctx.filter used`);

    deactivateOrbitalTurret('done');
  }
  globalThis.window.location.search = '';
});

function updateOrbitalSafe(op) {
  updateArena4(1 / 60, [op]);
}

test('2. Clean minZoom override bypass & full camera restoration on terminal exit (all 3 turrets)', () => {
  globalThis.window.innerWidth = 1280;
  globalThis.window.innerHeight = 720;
  globalThis.window.isTouchDevice = false;
  globalThis.window.location.search = '';
  setCameraCanvas(makeMockCanvas(1280, 720));
  updateCanvasDimensionsCache();
  setCameraArenaId('ARENA_4');

  const profile = getArenaCameraProfile('ARENA_4');
  const normalMinZoom = computeArenaMinZoom(profile, 1280, 720, false);

  for (const id of ['ODLAMEK', 'KOPALNIA', 'BASTION']) {
    resetArena4();
    const ps = getPlanetoidStateById(id);
    const op = { name: 'OP', team: 'CYAN', isDead: false, hp: 100, w: 24, h: 70, x: ps.terminalX - 12, y: ps.terminalY - 70, vx: 0, vy: 0 };
    camera._initialized = false;
    updateCamera(op, null);

    assert.equal(activateOrbitalTurretAtTerminal(op, { planetoidId: id }), true);
    for (let f = 0; f < 90; f++) {
      updateArena4(1 / 60, [op]);
      updateCamera(op, null);
    }
    const ov = getCameraOverride();
    assert.equal(ov.active, true);
    assert.ok(ov.fitBounds !== null, `${id} must set panoramic fitBounds`);
    assert.ok(camera.zoom <= normalMinZoom + 0.01, `${id} panoramic zoom should bypass elevated zoom limits`);

    deactivateOrbitalTurret('manual');
    const ovAfter = getCameraOverride();
    assert.equal(ovAfter.active, false);
    assert.equal(ovAfter.fitBounds, null);
    assert.equal(ovAfter.absoluteZoom, null);
    assert.equal(ovAfter.zoomMult, 1.0);

    for (let f = 0; f < 90; f++) {
      updateCamera(op, null);
    }
    assert.ok(camera.minZoom >= normalMinZoom - 1e-6, `${id}: camera.minZoom must restore after exit`);
    assert.ok(camera.zoom >= normalMinZoom - 1e-6, `${id}: camera.zoom must restore after exit`);
    assert.ok(camera.zoom > 0.35, `${id}: camera.zoom must smoothly return to player view (got ${camera.zoom})`);
    assert.ok(camera.x >= 0 && camera.x + camera.viewWidth <= ARENA_4_WORLD_W + 1);
    assert.ok(camera.y >= 0 && camera.y + camera.viewHeight <= ARENA_4_WORLD_H + 1);
  }
});

test('3. Aiming laser guide line completely removed for P-01/P-02/P-03; P-03 combat charge beam preserved', () => {
  resetArena4();
  for (const ps of planetoidStates) {
    ps.isControlled = true;
    ps.muzzleFlashTimer = 0;
    ps.mortarSmokeTimer = 0;
    orbitalControlState.railCharging = false;

    const spy = makeSpyCtx(1280, 720);
    drawPlanetoidTurretAimAndMuzzleFx(spy.ctx, ps, orbitalControlState, 1.5);
    const s = spy.stats();
    assert.equal(s.setLineDashCalls, 0, `${ps.id}: must NOT call setLineDash for aiming laser`);
    assert.equal(s.strokeCalls, 0, `${ps.id}: must NOT draw aiming laser / ticks / chevron`);
    assert.equal(s.fillCalls, 0, `${ps.id}: must NOT draw arc sector`);
    assert.equal(s.arcCalls, 0, `${ps.id}: must NOT draw arc cone`);
    ps.isControlled = false;
  }

  // P-03 active combat charge beam MUST still draw
  const bastion = getPlanetoidStateById('BASTION');
  bastion.isControlled = true;
  bastion.chargeRatio = 0.7;
  orbitalControlState.railCharging = true;
  orbitalControlState.railAimEndX = bastion.turretX - 1800;
  orbitalControlState.railAimEndY = bastion.turretY;
  const chargeSpy = makeSpyCtx(1280, 720);
  drawPlanetoidTurretAimAndMuzzleFx(chargeSpy.ctx, bastion, orbitalControlState, 1.5);
  const cs = chargeSpy.stats();
  assert.ok(cs.strokeCalls >= 1, 'P-03 combat charge beam must still render while charging');
  assert.equal(cs.setLineDashCalls, 0, 'P-03 combat charge beam must be solid, not dashed guide');
  assert.equal(cs.nanCount, 0);
  assert.equal(cs.maxShadowBlur, 0);
  assert.equal(cs.gradientCalls, 0);
  assert.equal(cs.filterUsed, false);
  bastion.isControlled = false;
  orbitalControlState.railCharging = false;
});

console.log(`\nALL ARENA 4 ORBITAL CAMERA TESTS PASSED (${passed}/${passed}).`);
