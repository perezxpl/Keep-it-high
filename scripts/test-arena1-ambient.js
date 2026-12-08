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
  const drawCalls = [];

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
      if (args.length === 5) {
        drawCalls.push({ dx: args[1], dy: args[2], dw: args[3], dh: args[4], alpha: _globalAlpha });
      }
    }
  };

  return { ctx, counts, strokeStyles, lineMoves, drawCalls };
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
// 1. Kotwice dalekich wodospadow + animacja w czasie + zero wplywu na kolizje
// ---------------------------------------------------------------------------
assert.ok(Array.isArray(ARENA_1_DISTANT_WATERFALLS) && ARENA_1_DISTANT_WATERFALLS.length >= 3, 'Expected >= 3 distant waterfalls');
assert.strictEqual(ARENA_1_MOUNTAINS.length, 9, 'ARENA_1_MOUNTAINS count must remain unchanged (9)');

for (const wf of ARENA_1_DISTANT_WATERFALLS) {
  assert.ok(wf.u >= 0 && wf.u <= 1, `${wf.id}: u out of [0,1]`);
  assert.ok(wf.v >= 0 && wf.v <= 1, `${wf.id}: v out of [0,1]`);
  assert.ok(wf.uw > 0 && wf.u + wf.uw <= 1, `${wf.id}: uw invalid`);
  assert.ok(wf.vh > 0 && wf.v + wf.vh <= 1, `${wf.id}: vh invalid`);
  assert.ok(wf.speed > 0 && wf.speed < 1, `${wf.id}: distant waterfall speed must be slow`);
  assert.ok(wf.alpha >= 0.20 && wf.alpha <= 0.42, `${wf.id}: alpha out of subtle range`);
}

const wfT1 = createGpuAuditCtx(1920, 1080);
drawArena1DistantWaterfalls(wfT1.ctx, 0, 0, 1920, 1080, 0, 0, 1920, 1080, 0.5);
assertGpuSafe(wfT1.counts, 'distantWaterfalls_t1');
assert.ok(wfT1.counts.drawImage > 0, 'Distant waterfalls must draw pre-baked sprite layers');
assert.ok(wfT1.counts.stroke > 0, 'Distant waterfalls must draw animated water streaks');

const wfT2 = createGpuAuditCtx(1920, 1080);
drawArena1DistantWaterfalls(wfT2.ctx, 0, 0, 1920, 1080, 0, 0, 1920, 1080, 2.1);
assertGpuSafe(wfT2.counts, 'distantWaterfalls_t2');

const movedLines = wfT1.lineMoves.some((pt, idx) => {
  const other = wfT2.lineMoves[idx];
  return other && Math.abs(pt.y - other.y) > 1.0;
});
assert.ok(movedLines, 'Distant waterfall water streaks must animate between t1 and t2');

// ---------------------------------------------------------------------------
// 2. Stadka odleglych ptakow: pula 7..9, plynnosc, wrap-around, niski kontrast
// ---------------------------------------------------------------------------
assert.ok(
  ARENA_1_DISTANT_BIRDS.length >= 7 && ARENA_1_DISTANT_BIRDS.length <= 9,
  `Bird pool must have 7..9 birds, got ${ARENA_1_DISTANT_BIRDS.length}`
);

const flocks = new Set(ARENA_1_DISTANT_BIRDS.map((b) => b.flock));
const depths = new Set(ARENA_1_DISTANT_BIRDS.map((b) => b.parallax));
assert.ok(flocks.size >= 2 && flocks.size <= 3, `Expected 2..3 flocks, got ${flocks.size}`);
assert.ok(depths.size >= 2, `Expected >= 2 parallax depths, got ${depths.size}`);

const rgbaRe = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)$/;
for (const bird of ARENA_1_DISTANT_BIRDS) {
  assert.ok(bird.wingSpan >= 6 && bird.wingSpan <= 12, `${bird.id}: wingSpan must be 6..12px`);
  assert.ok(Math.abs(bird.speedX) >= 18 && Math.abs(bird.speedX) <= 38, `${bird.id}: speedX must be 18..38 px/s`);
  assert.ok(bird.alpha > 0 && bird.alpha <= 0.55, `${bird.id}: alpha must be <= 0.55`);

  const m = rgbaRe.exec(bird.strokeStyle);
  assert.ok(m, `${bird.id}: strokeStyle must be rgba(...)`);
  const r = Number(m[1]);
  const g = Number(m[2]);
  const b = Number(m[3]);
  const a = Number(m[4]);
  assert.ok(r + g + b >= 180, `${bird.id}: bird color must be hazy atmospheric, never black (${bird.strokeStyle})`);
  assert.ok(a <= 0.55, `${bird.id}: stroke alpha (${a}) must be <= 0.55`);

  const times = [0, 1.5, 45, 180, -12, 999];
  for (const t of times) {
    const st = computeDistantBirdState(bird, t, 400, 300, 1280, 720);
    assert.ok(Number.isFinite(st.x) && Number.isFinite(st.y) && Number.isFinite(st.wingLift), `${bird.id}: NaN/Inf at t=${t}`);
    assert.ok(st.x >= -120 && st.x <= 2120, `${bird.id}: wrap-around out of bounds at t=${t} (x=${st.x})`);
  }
  const stA = computeDistantBirdState(bird, 0.5, 400, 300, 1280, 720);
  const stB = computeDistantBirdState(bird, 2.5, 400, 300, 1280, 720);
  assert.ok(Math.abs(stB.x - stA.x) > 10, `${bird.id}: bird must advance smoothly in time`);
}

const birdAudit = createGpuAuditCtx(1280, 720);
drawArena1DistantBirds(birdAudit.ctx, { x: 400, y: 200, zoom: 1, viewWidth: 1280, viewHeight: 720 }, 1.2, 0, 0, 1280, 720);
assertGpuSafe(birdAudit.counts, 'distantBirds');
assert.ok(birdAudit.counts.stroke > 0, 'Distant birds must render strokes');
for (const style of birdAudit.strokeStyles) {
  const m = rgbaRe.exec(style);
  assert.ok(m, `Rendered bird strokeStyle must be rgba(...): ${style}`);
  assert.ok(Number(m[1]) + Number(m[2]) + Number(m[3]) >= 180, `Rendered bird must not be black: ${style}`);
  assert.ok(Number(m[4]) <= 0.55, `Rendered bird alpha must be <= 0.55: ${style}`);
}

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
  assert.ok(fullAudit.counts.drawImage >= 2, `${label}: expected background + waterfall sprite draws`);
  assert.ok(fullAudit.counts.stroke >= 1, `${label}: expected ambient bird/waterfall strokes`);
}

console.log(
  `[OK] test-arena1-ambient: ${ARENA_1_DISTANT_WATERFALLS.length} distant waterfalls, ${ARENA_1_DISTANT_BIRDS.length} birds (${flocks.size} flocks), GPU audit PASS (0 clip/pattern/gradient/shadowBlur/filter/gCO, save===restore)`
);
