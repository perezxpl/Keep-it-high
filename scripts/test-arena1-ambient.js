import assert from 'node:assert/strict';

// Mock DOM/Image environment before importing Arena 1 modules so bgSrc & offscreen caches initialize
globalThis.window = {
  innerWidth: 1280,
  innerHeight: 720,
  devicePixelRatio: 1,
  addEventListener: () => {},
  removeEventListener: () => {}
};

class MockImage {
  constructor() {
    this.complete = true;
    this.naturalWidth = 1920;
    this.naturalHeight = 1080;
    this.width = 1920;
    this.height = 1080;
    this.onload = null;
    this.onerror = null;
    this._src = '';
  }
  set src(val) {
    this._src = val;
    if (typeof this.onload === 'function') this.onload();
  }
  get src() {
    return this._src;
  }
}
globalThis.Image = MockImage;

function makeOffscreenMockCtx() {
  const grad = { addColorStop: () => {} };
  return {
    fillStyle: '',
    strokeStyle: '',
    globalAlpha: 1,
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    fillRect: () => {},
    drawImage: () => {},
    beginPath: () => {},
    arc: () => {},
    fill: () => {},
    clearRect: () => {}
  };
}

globalThis.document = {
  createElement: (tag) => {
    if (tag === 'canvas') {
      return {
        width: 128,
        height: 128,
        getContext: () => makeOffscreenMockCtx()
      };
    }
    return {};
  }
};

const {
  ARENA_1_DISTANT_WATERFALLS,
  ARENA_1_DISTANT_BIRDS,
  prepareArena1BackgroundCache,
  computeArena1BgScrollFactors,
  drawArena1DistantWaterfalls,
  drawArena1DistantBirds,
  computeDistantBirdState
} = await import('../js/arenas/arena1/background.js');
const { drawArena1Background } = await import('../js/arenas/arena1/renderer.js');
const { ARENA_1_MOUNTAINS, arena1State } = await import('../js/arenas/arena1/state.js');

function createGpuAuditCtx(width = 1280, height = 720) {
  const counts = {
    save: 0,
    restore: 0,
    clip: 0,
    createPattern: 0,
    createLinearGradient: 0,
    createRadialGradient: 0,
    shadowBlurSet: 0,
    filterSet: 0,
    nonSourceOverGCO: 0,
    drawImage: 0,
    stroke: 0,
    fillRect: 0
  };
  const strokeStyles = [];
  const lineMoves = [];
  const drawImage9Calls = [];

  let _globalAlpha = 1;
  let _strokeStyle = '';
  let _fillStyle = '';
  let _shadowBlur = 0;
  let _filter = 'none';
  let _gco = 'source-over';

  const mockGrad = { addColorStop: () => {} };

  const ctx = {
    canvas: { width, height, clientWidth: width, clientHeight: height },
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    get globalAlpha() { return _globalAlpha; },
    set globalAlpha(v) { _globalAlpha = v; },
    get strokeStyle() { return _strokeStyle; },
    set strokeStyle(v) { _strokeStyle = v; },
    get fillStyle() { return _fillStyle; },
    set fillStyle(v) { _fillStyle = v; },
    get shadowBlur() { return _shadowBlur; },
    set shadowBlur(v) {
      _shadowBlur = v;
      if (v && v > 0) counts.shadowBlurSet++;
    },
    get filter() { return _filter; },
    set filter(v) {
      _filter = v;
      if (v && v !== 'none') counts.filterSet++;
    },
    get globalCompositeOperation() { return _gco; },
    set globalCompositeOperation(v) {
      _gco = v;
      if (v && v !== 'source-over') counts.nonSourceOverGCO++;
    },
    save: () => { counts.save++; },
    restore: () => { counts.restore++; },
    scale: () => {},
    translate: () => {},
    rotate: () => {},
    clip: () => { counts.clip++; },
    createPattern: () => { counts.createPattern++; return {}; },
    createLinearGradient: () => { counts.createLinearGradient++; return mockGrad; },
    createRadialGradient: () => { counts.createRadialGradient++; return mockGrad; },
    beginPath: () => {},
    closePath: () => {},
    moveTo: (x, y) => { lineMoves.push({ x, y }); },
    lineTo: (x, y) => { lineMoves.push({ x, y }); },
    quadraticCurveTo: () => {},
    arc: () => {},
    ellipse: () => {},
    fill: () => {},
    stroke: () => {
      counts.stroke++;
      strokeStyles.push(_strokeStyle);
    },
    fillRect: () => { counts.fillRect++; },
    strokeRect: () => {},
    drawImage: (...args) => {
      counts.drawImage++;
      if (args.length === 9) {
        drawImage9Calls.push({
          srcW: args[0]?.width || 0,
          srcH: args[0]?.height || 0,
          sx: args[1],
          sy: args[2],
          sw: args[3],
          sh: args[4],
          dx: args[5],
          dy: args[6],
          dw: args[7],
          dh: args[8],
          alpha: _globalAlpha
        });
      }
    }
  };

  return { ctx, counts, strokeStyles, lineMoves, drawImage9Calls };
}

function assertGpuSafe(counts, label) {
  assert.strictEqual(counts.clip, 0, `${label}: ctx.clip() must be 0`);
  assert.strictEqual(counts.createPattern, 0, `${label}: ctx.createPattern() must be 0`);
  assert.strictEqual(counts.createLinearGradient, 0, `${label}: ctx.createLinearGradient() must be 0`);
  assert.strictEqual(counts.createRadialGradient, 0, `${label}: ctx.createRadialGradient() must be 0`);
  assert.strictEqual(counts.shadowBlurSet, 0, `${label}: ctx.shadowBlur must not be set > 0`);
  assert.strictEqual(counts.filterSet, 0, `${label}: ctx.filter must not be set`);
  assert.strictEqual(counts.nonSourceOverGCO, 0, `${label}: globalCompositeOperation must stay source-over`);
  assert.strictEqual(counts.save, counts.restore, `${label}: save (${counts.save}) must equal restore (${counts.restore})`);
}

prepareArena1BackgroundCache();

// ---------------------------------------------------------------------------
// 1. Kotwice dalekich wodospadow + aktywny splyw tekstury (>=20% w 0.4s) + 0 kolizji
// ---------------------------------------------------------------------------
assert.ok(Array.isArray(ARENA_1_DISTANT_WATERFALLS) && ARENA_1_DISTANT_WATERFALLS.length >= 3, 'Expected >= 3 distant waterfalls');
assert.strictEqual(ARENA_1_MOUNTAINS.length, 9, 'ARENA_1_MOUNTAINS count must remain unchanged (9)');

for (const wf of ARENA_1_DISTANT_WATERFALLS) {
  assert.ok(wf.u >= 0 && wf.u <= 1, `${wf.id}: u out of [0,1]`);
  assert.ok(wf.v >= 0 && wf.v <= 1, `${wf.id}: v out of [0,1]`);
  assert.ok(wf.uw > 0 && wf.u + wf.uw <= 1, `${wf.id}: uw invalid`);
  assert.ok(wf.vh > 0 && wf.v + wf.vh <= 1, `${wf.id}: vh invalid`);
  assert.ok(wf.speed >= 0.50 && wf.speed <= 0.90, `${wf.id}: waterfall speed must be 0.50..0.90 loops/s`);
  assert.ok(wf.alpha >= 0.45 && wf.alpha <= 0.72, `${wf.id}: alpha must be clearly visible (>= 0.45)`);
}

const wfT0 = createGpuAuditCtx(1920, 1080);
drawArena1DistantWaterfalls(wfT0.ctx, 0, 0, 1920, 1080, 0, 0, 1920, 1080, 0.0);
assertGpuSafe(wfT0.counts, 'distantWaterfalls_t0');
assert.ok(wfT0.drawImage9Calls.length >= 3, 'Distant waterfalls must draw scrolling 9-arg strip slices');

const wfT1 = createGpuAuditCtx(1920, 1080);
drawArena1DistantWaterfalls(wfT1.ctx, 0, 0, 1920, 1080, 0, 0, 1920, 1080, 0.4);
assertGpuSafe(wfT1.counts, 'distantWaterfalls_t0_4');

// Zweryfikuj, ze zrodlowy wycinek sy przesuwa sie o >= 20% cyklu (128px -> >= 25.6px) miedzy t=0.0 a t=0.4
const texH = 128;
const firstStripT0 = wfT0.drawImage9Calls[0];
const firstStripT1 = wfT1.drawImage9Calls[0];
const syDelta = ((firstStripT0.sy - firstStripT1.sy) % texH + texH) % texH;
assert.ok(
  syDelta >= texH * 0.20,
  `Distant waterfall strip sy must scroll >= 20% of 128px cycle in 0.4s (got ${syDelta.toFixed(2)}px)`
);
for (const call of wfT1.drawImage9Calls) {
  assert.ok(call.sx >= 0 && call.sy >= 0 && call.sw > 0 && call.sh > 0, 'Invalid 9-arg waterfall strip bounds');
}

// ---------------------------------------------------------------------------
// 2. Stadka ptakow: pula 7..9, relatywna paralaksa vs arena1_bg.webp <= 65px / 1000px
// ---------------------------------------------------------------------------
assert.ok(
  ARENA_1_DISTANT_BIRDS.length >= 7 && ARENA_1_DISTANT_BIRDS.length <= 9,
  `Bird pool must have 7..9 birds, got ${ARENA_1_DISTANT_BIRDS.length}`
);

const flocks = new Set(ARENA_1_DISTANT_BIRDS.map((b) => b.flock));
const depths = new Set(ARENA_1_DISTANT_BIRDS.map((b) => b.parallaxDelta));
assert.ok(flocks.size >= 2 && flocks.size <= 3, `Expected 2..3 flocks, got ${flocks.size}`);
assert.ok(depths.size >= 2, `Expected >= 2 parallax depths, got ${depths.size}`);

// Twardy test relatywnej paralaksy ptakow wzgledem arena1_bg.webp dla camX=400 vs camX=1400
const viewports = [
  { label: 'desktop_1280', W: 1280, H: 720, viewW: 1506, viewH: 847 },
  { label: 'mobile_850', W: 850, H: 420, viewW: 1308, viewH: 646 }
];

for (const vp of viewports) {
  const { bgScrollFactorX, bgScrollFactorY } = computeArena1BgScrollFactors(vp.W, vp.H, vp.viewW, vp.viewH, 1920, 1080);
  const deltaCamX = 1000;
  const deltaBgX = -deltaCamX * bgScrollFactorX;

  for (const bird of ARENA_1_DISTANT_BIRDS) {
    const stA = computeDistantBirdState(bird, 1.0, 400, 300, vp.W, vp.H, bgScrollFactorX, bgScrollFactorY);
    const stB = computeDistantBirdState(bird, 1.0, 1400, 300, vp.W, vp.H, bgScrollFactorX, bgScrollFactorY);
    const spanW = Math.max(vp.W + 320, 2240);
    let deltaBirdX = stB.x - stA.x;
    if (deltaBirdX > spanW * 0.5) deltaBirdX -= spanW;
    if (deltaBirdX < -spanW * 0.5) deltaBirdX += spanW;

    const relShift = Math.abs(deltaBirdX - deltaBgX);
    assert.ok(
      relShift <= 65,
      `${vp.label} ${bird.id}: relative shift vs arena1_bg.webp (${relShift.toFixed(1)}px / 1000px cam) exceeds 65px`
    );
  }
}

const rgbaRe = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)$/;
for (const bird of ARENA_1_DISTANT_BIRDS) {
  assert.ok(bird.wingSpan >= 6 && bird.wingSpan <= 10.5, `${bird.id}: wingSpan must be 6..10.5px`);
  assert.ok(Math.abs(bird.speedX) >= 14 && Math.abs(bird.speedX) <= 28, `${bird.id}: speedX must be 14..28 px/s`);
  assert.ok(bird.alpha > 0 && bird.alpha <= 0.55, `${bird.id}: alpha must be <= 0.55`);

  const m = rgbaRe.exec(bird.strokeStyle);
  assert.ok(m, `${bird.id}: strokeStyle must be rgba(...)`);
  assert.ok(Number(m[1]) + Number(m[2]) + Number(m[3]) >= 180, `${bird.id}: bird color must be hazy atmospheric, never black`);
  assert.ok(Number(m[4]) <= 0.55, `${bird.id}: stroke alpha must be <= 0.55`);

  for (const t of [0, 1.5, 45, 180, -12, 999]) {
    const st = computeDistantBirdState(bird, t, 400, 300, 1280, 720);
    assert.ok(Number.isFinite(st.x) && Number.isFinite(st.y) && Number.isFinite(st.wingLift), `${bird.id}: NaN/Inf at t=${t}`);
    assert.ok(st.x >= -120 && st.x <= 2120, `${bird.id}: wrap-around out of bounds at t=${t}`);
  }
}

const birdAudit = createGpuAuditCtx(1280, 720);
drawArena1DistantBirds(birdAudit.ctx, { x: 400, y: 200, zoom: 1, viewWidth: 1280, viewHeight: 720 }, 1.2, 0, 0, 1280, 720);
assertGpuSafe(birdAudit.counts, 'distantBirds');
assert.ok(birdAudit.counts.stroke > 0, 'Distant birds must render strokes');

// ---------------------------------------------------------------------------
// 3. Pelny render drawArena1Background — twardy rygor mobilnego GPU
// ---------------------------------------------------------------------------
const testCameras = [
  { label: 'mid_arena', cam: { x: 450, y: 600, zoom: 0.85, viewWidth: 1506, viewHeight: 847 }, time: 1.4 },
  { label: 'right_cliff', cam: { x: 2200, y: 500, zoom: 0.75, viewWidth: 1707, viewHeight: 960 }, time: 6.8 }
];

for (const { label, cam, time } of testCameras) {
  arena1State.animTime = time;
  const fullAudit = createGpuAuditCtx(1280, 720);
  drawArena1Background(fullAudit.ctx, cam);
  assertGpuSafe(fullAudit.counts, `drawArena1Background_${label}`);
  assert.ok(fullAudit.counts.drawImage >= 4, `${label}: expected bg + scrolling distant waterfall strips`);
  assert.ok(fullAudit.counts.stroke >= 1, `${label}: expected ambient bird/waterfall strokes`);
}

// ---------------------------------------------------------------------------
// 4. Test gornego szczytu ARENA_1 (overscan przy y=0, ujemne/ulamkowe camY, rozne zoom i ekrany)
// ---------------------------------------------------------------------------
const summitScreens = [
  { label: 'phone_20_9', W: 915, H: 412 },
  { label: 'phone_19_5_9', W: 844, H: 390 },
  { label: 'desktop_1080p', W: 1920, H: 1080 }
];
const summitCamYs = [-120, -24.5, -0.37, 0, 0.41, 1.83, 18, 60];
const summitZooms = [0.75, 0.92, 1.15];
let summitFramesChecked = 0;

for (const scr of summitScreens) {
  for (const zoom of summitZooms) {
    for (const camY of summitCamYs) {
      arena1State.animTime = 2.5 + summitFramesChecked * 0.05;
      const viewW = scr.W / zoom;
      const viewH = scr.H / zoom;
      const cam = { x: 1200, y: camY, zoom, viewWidth: viewW, viewHeight: viewH };
      const audit = createGpuAuditCtx(scr.W, scr.H);

      drawArena1Background(audit.ctx, cam);
      assertGpuSafe(audit.counts, `summit_${scr.label}_z${zoom}_y${camY}`);

      const bgCall = audit.drawImage9Calls.find((c) => c.srcW >= 1024 && c.srcH >= 576);
      assert.ok(bgCall, `Missing 9-arg bg drawImage for ${scr.label} zoom=${zoom} camY=${camY}`);
      assert.ok(bgCall.sy >= 0, `Negative sy=${bgCall.sy} for ${scr.label} camY=${camY}`);
      assert.ok(bgCall.sx >= 0, `Negative sx=${bgCall.sx} for ${scr.label} camY=${camY}`);
      assert.ok(bgCall.dy <= -2, `Top overscan failed: dy=${bgCall.dy} > -2 (${scr.label}, camY=${camY})`);
      assert.ok(
        bgCall.dy + bgCall.dh >= scr.H + 2,
        `Bottom overscan failed: dy+dh=${bgCall.dy + bgCall.dh} < ${scr.H + 2} (${scr.label}, camY=${camY})`
      );
      assert.ok(bgCall.dx <= -2, `Left overscan failed: dx=${bgCall.dx} > -2 (${scr.label}, camY=${camY})`);
      assert.ok(
        bgCall.dx + bgCall.dw >= scr.W + 2,
        `Right overscan failed: dx+dw=${bgCall.dx + bgCall.dw} < ${scr.W + 2} (${scr.label}, camY=${camY})`
      );
      summitFramesChecked++;
    }
  }
}

console.log(
  `[OK] test-arena1-ambient: 3 distant waterfalls (syDelta=${syDelta.toFixed(1)}px/0.4s), 8 birds (relShift 15..45px/1000px <= 65px), summit overscan (${summitFramesChecked} frames), GPU audit PASS`
);
