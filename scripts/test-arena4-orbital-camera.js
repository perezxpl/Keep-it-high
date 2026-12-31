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

const { ARENA_4_PLANETOID_DEFS, ARENA_4_PLATFORMS, ARENA_4_WORLD_W, ARENA_4_WORLD_H } = await import('../js/arenas/arena4/layout.js');
const { resetArena4, updateArena4 } = await import('../js/arenas/arena4/state.js');
const { getPlanetoidStateById, planetoidStates } = await import('../js/arenas/arena4/planetoidPhysics.js');
const {
  ORBITAL_UNION_FIT_BOUNDS,
  orbitalControlState,
  activateOrbitalTurretAtTerminal: _rawActivateOrbitalTurretAtTerminal,
  deactivateOrbitalTurret,
  feedOrbitalInput,
  computeOrbitalPanoramicFrame
} = await import('../js/arenas/arena4/planetoidStrike.js');
const { grantTurretCoreModule } = await import('../js/arenas/arena4/turretCoreEvent.js');
const activateOrbitalTurretAtTerminal = (op, opts) => {
  if (!opts?.fromNetwork) grantTurretCoreModule(op);
  return _rawActivateOrbitalTurretAtTerminal(op, opts);
};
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
const { computeBeltRockScreenState, BELT_DEPTH_ROCK_COUNT } = await import('../js/arenas/arena4/beltBackground.js');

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
  let verticalBorderCalls = 0;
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
      if (rw === 60 && rh >= ARENA_4_WORLD_H - 1) verticalBorderCalls++;
    },
    strokeRect(...a) { chk(a); },
    drawImage(_i, ...a) { chk(a); }, fillText(_t, ...a) { chk(a); },
    createLinearGradient() { gradientCalls++; return { addColorStop() {} }; },
    createRadialGradient() { gradientCalls++; return { addColorStop() {} }; }
  };
  return {
    ctx,
    stats: () => ({ nanCount, maxShadowBlur, gradientCalls, filterUsed, setLineDashCalls, strokeCalls, fillCalls, arcCalls, fullBackdropFill, verticalBorderCalls })
  };
}

const VIEWPORTS = [
  { w: 1920, h: 1080, touch: false },
  { w: 1280, h: 720, touch: false },
  { w: 915, h: 412, touch: true },
  { w: 844, h: 390, touch: true }
];

const MIN_TIGHT_ZOOM = {
  '1920x1080': 0.30,
  '1280x720': 0.20,
  '915x412': 0.115,
  '844x390': 0.105
};

test('1. Tight real-polygon union bounding box frames all 3 planetoids across 1920x1080, 1280x720, 915x412, 844x390 with NO vertical border bars', () => {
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
    const vpKey = `${vp.w}x${vp.h}`;

    console.log(
      `  ${vpKey}: zoom=${camera.zoom.toFixed(4)} (target=${frame.zoom.toFixed(4)}, normal=${normalZoom.toFixed(4)}) ` +
      `cam=(${Math.round(camera.x)}, ${Math.round(camera.y)}) view=(${Math.round(viewW)}x${Math.round(viewH)})`
    );

    assert.ok(camera.zoom < normalZoom, `${vpKey}: orbital zoom must pull back below normal player zoom`);
    assert.ok(camera.zoom >= MIN_TIGHT_ZOOM[vpKey], `${vpKey}: zoom ${camera.zoom.toFixed(4)} must be >= ${MIN_TIGHT_ZOOM[vpKey]} (tight real-rock framing)`);
    assert.ok(Math.abs(camera.zoom - frame.zoom) < 0.005, `${vpKey}: camera.zoom must reach panoramic target (got ${camera.zoom}, expected ${frame.zoom})`);

    // Real rock polygon vertices of all 3 planetoids must sit completely inside frame
    for (const def of ARENA_4_PLANETOID_DEFS) {
      let polyMinX = Infinity, polyMaxX = -Infinity, polyMinY = Infinity, polyMaxY = -Infinity;
      for (const plat of ARENA_4_PLATFORMS) {
        if (plat.planetoidId !== def.id || !plat.isClosedPolygon || !Array.isArray(plat.polygon)) continue;
        for (const pt of plat.polygon) {
          if (pt.x < polyMinX) polyMinX = pt.x;
          if (pt.x > polyMaxX) polyMaxX = pt.x;
          if (pt.y < polyMinY) polyMinY = pt.y;
          if (pt.y > polyMaxY) polyMaxY = pt.y;
        }
      }
      assert.ok(polyMinX >= camera.x - 1, `${vpKey}: ${def.code} rock left edge clipped (${polyMinX} < ${camera.x})`);
      assert.ok(polyMaxX <= camera.x + viewW + 1, `${vpKey}: ${def.code} rock right edge clipped (${polyMaxX} > ${camera.x + viewW})`);
      assert.ok(polyMinY >= camera.y - 1, `${vpKey}: ${def.code} rock top edge clipped (${polyMinY} < ${camera.y})`);
      assert.ok(polyMaxY <= camera.y + viewH + 1, `${vpKey}: ${def.code} rock bottom edge clipped (${polyMaxY} > ${camera.y + viewH})`);
    }

    // Background 100% coverage, ZERO vertical border bars & clean Canvas2D audit at panoramic zoom
    const spy = makeSpyCtx(vp.w, vp.h);
    drawArena4Background(spy.ctx, camera);
    drawArena4Foreground(spy.ctx, camera);
    const st = spy.stats();
    assert.equal(st.fullBackdropFill, true, `${vpKey}: backdrop must fill 100% of viewport`);
    assert.equal(st.verticalBorderCalls, 0, `${vpKey}: vertical 60px world-border bars must NOT be drawn on Arena 4`);
    assert.equal(st.nanCount, 0, `${vpKey}: NaN in render`);
    assert.equal(st.maxShadowBlur, 0, `${vpKey}: shadowBlur > 0`);
    assert.equal(st.gradientCalls, 0, `${vpKey}: gradient in draw()`);
    assert.equal(st.filterUsed, false, `${vpKey}: ctx.filter used`);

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
    assert.ok(camera.minZoom <= 0.08 + 1e-6, `${id} orbital mode must lower minZoom floor (got ${camera.minZoom})`);
    assert.ok(camera.zoom < 0.30, `${id} panoramic zoom must pull well below player zoom (got ${camera.zoom})`);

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

test('4. Asteroid river stays anchored between P-01/P-02 and P-03 in panoramic orbital zoom (1920x1080 & 844x390)', () => {
  for (const vp of [{ w: 1920, h: 1080 }, { w: 844, h: 390 }]) {
    resetArena4();
    const frame = computeOrbitalPanoramicFrame(vp.w, vp.h);
    const viewW = vp.w / frame.zoom;
    const viewH = vp.h / frame.zoom;
    const camX = frame.cx - viewW * 0.5;
    const camY = frame.cy - viewH * 0.5;
    const camCenterX = camX + viewW * 0.5;
    const camCenterY = camY + viewH * 0.5;

    const p1x = (ARENA_4_PLANETOID_DEFS[0].cx - camX) * frame.zoom;
    const p2x = (ARENA_4_PLANETOID_DEFS[1].cx - camX) * frame.zoom;
    const p3x = (ARENA_4_PLANETOID_DEFS[2].cx - camX) * frame.zoom;

    let nearSumX = 0, nearN = 0, midSumX = 0, midN = 0, allSumX = 0;
    const rock = {};
    for (let i = 0; i < BELT_DEPTH_ROCK_COUNT; i++) {
      computeBeltRockScreenState(i, vp.w, vp.h, camCenterX, camCenterY, rock, frame.zoom);
      assert.ok(Number.isFinite(rock.x) && Number.isFinite(rock.y), `${vp.w}x${vp.h}: rock #${i} coords must be finite`);
      allSumX += rock.x;
      if (rock.t < 0.25) {
        nearSumX += rock.x;
        nearN++;
      } else if (rock.t < 0.65) {
        midSumX += rock.x;
        midN++;
      }
    }
    const nearAvgX = nearSumX / nearN;
    const midAvgX = midSumX / midN;
    const allAvgX = allSumX / BELT_DEPTH_ROCK_COUNT;
    const vpKey = `${vp.w}x${vp.h}`;
    console.log(
      `  RIVER ${vpKey}: nearAvgX=${Math.round(nearAvgX)} midAvgX=${Math.round(midAvgX)} allAvgX=${Math.round(allAvgX)} ` +
      `(${(allAvgX / vp.w * 100).toFixed(1)}% W) | P-01=${Math.round(p1x)} P-02=${Math.round(p2x)} P-03=${Math.round(p3x)}`
    );

    // Near/mid river must flow through the central arena zone between P-01/P-02 and P-03, NOT off the right edge behind P-03
    assert.ok(nearAvgX > p1x && nearAvgX < p3x, `${vpKey}: near river (${nearAvgX.toFixed(1)}) must sit between P-01 (${p1x.toFixed(1)}) and P-03 (${p3x.toFixed(1)})`);
    assert.ok(midAvgX > p2x && midAvgX < p3x + vp.w * 0.05, `${vpKey}: mid river (${midAvgX.toFixed(1)}) must sit in central-right band, not off edge behind P-03 (${p3x.toFixed(1)})`);
    assert.ok(allAvgX < p3x, `${vpKey}: overall river average (${allAvgX.toFixed(1)}) must remain left of P-03 (${p3x.toFixed(1)})`);
    assert.ok(allAvgX > vp.w * 0.35 && allAvgX < vp.w * 0.72, `${vpKey}: river average norm ${(allAvgX / vp.w).toFixed(3)} must sit in central zone [0.35..0.72]`);

    const spy = makeSpyCtx(vp.w, vp.h);
    drawArena4Background(spy.ctx, { x: camX, y: camY, zoom: frame.zoom, viewWidth: viewW, viewHeight: viewH });
    const st = spy.stats();
    assert.equal(st.nanCount, 0, `${vpKey}: NaN in river render`);
    assert.equal(st.maxShadowBlur, 0, `${vpKey}: shadowBlur > 0 in river render`);
    assert.equal(st.gradientCalls, 0, `${vpKey}: gradient called in river draw()`);
    assert.equal(st.filterUsed, false, `${vpKey}: ctx.filter used in river render`);
  }
});

test('5. All 3 turret barrels (P-01, P-02, P-03) remain permanently locked to turretRelAngle === 0 during control, exit, and reconnect', () => {
  const dt = 1 / 60;
  for (const id of ['ODLAMEK', 'KOPALNIA', 'BASTION']) {
    for (const startAngle of [0.35, -0.35]) {
      resetArena4();
      const ps = getPlanetoidStateById(id);
      const op = { name: 'OP', team: 'CYAN', isDead: false, hp: 100, w: 24, h: 70, x: ps.terminalX - 12, y: ps.terminalY - 70, vx: 0, vy: 0 };

      assert.equal(activateOrbitalTurretAtTerminal(op, { planetoidId: id }), true);
      assert.equal(ps.turretRelAngle, 0, `${id}: barrel must start at exact 0`);
      assert.equal(ps.turretRelVel, 0, `${id}: barrel velocity must start at 0`);

      // Aim input (WORLD / VECTOR) must never rotate turretRelAngle away from 0
      for (let f = 0; f < 20; f++) {
        feedOrbitalInput(0, 'VECTOR', Math.cos(startAngle), Math.sin(startAngle), false);
        updateArena4(dt, [op]);
        assert.equal(ps.turretRelAngle, 0, `${id} (${startAngle}): VECTOR aim must not rotate barrel`);
        assert.equal(ps.turretRelVel, 0, `${id} (${startAngle}): barrel velocity must remain 0`);
        assert.ok(Math.abs(ps.turretWorldAngle - (ps.def.turret.baseAngle + ps.angle)) < 1e-9, `${id}: world angle must align with baseAngle + planetoid.angle`);
      }

      // Even if manually perturbed, deactivate & update immediately enforce 0
      ps.turretRelAngle = startAngle;
      deactivateOrbitalTurret('manual');
      assert.equal(ps.isControlled, false);
      assert.equal(ps.turretRelAngle, 0, `${id} (${startAngle}): deactivate must lock barrel at 0`);
      assert.equal(ps.turretRelVel, 0, `${id} (${startAngle}): deactivate must zero barrel velocity`);

      ps.turretRelAngle = startAngle;
      updateArena4(dt, [op]);
      assert.equal(ps.turretRelAngle, 0, `${id} (${startAngle}): update must enforce turretRelAngle === 0`);
      assert.equal(ps.turretRelVel, 0, `${id} (${startAngle}): update must enforce turretRelVel === 0`);
      assert.ok(Math.abs(ps.turretWorldAngle - (ps.def.turret.baseAngle + ps.angle)) < 1e-9, `${id}: world angle must align with baseAngle`);

      // Reconnect must also guarantee exact 0
      ps.turretRelAngle = startAngle;
      assert.equal(activateOrbitalTurretAtTerminal(op, { planetoidId: id }), true);
      assert.equal(ps.turretRelAngle, 0, `${id}: reconnecting must keep turretRelAngle === 0`);
      deactivateOrbitalTurret('done');
    }
  }
});

console.log(`\nALL ARENA 4 ORBITAL CAMERA TESTS PASSED (${passed}/${passed}).`);
