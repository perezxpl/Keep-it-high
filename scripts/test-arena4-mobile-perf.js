// =========================================================================
// TEST-ARENA4-MOBILE-PERF.JS
// Weryfikacja optymalizacji mobilnych ARENA_4:
// 1. Twardy guard ctx.clip(): 0 clipow bez plam/szram/przewiertu, >= 1 gdy aktywne
// 2. Mipmapa panoramiczna 512px (zoom < 0.30) + bezpieczny fallback w headless Node
// 3. Frustum culling planetoid poza kadrem w normalnym zoomie (0.65)
// 4. LOD postaci w panoramie orbitalnej (zoom < 0.28): 0 clip, 0 grad, 0 text
// 5. ZERO shadowBlur > 0, ZERO gradientow, ZERO ctx.filter, ZERO NaN
// 6. Telemetria Stan Areny + Gap (rAF/unmeas) dla ARENA_4 w perfBlackbox
// =========================================================================

import assert from 'node:assert/strict';

const _noop = () => {};
const _mockStore = new Map();
globalThis.localStorage = {
  getItem: (k) => (_mockStore.has(k) ? _mockStore.get(k) : null),
  setItem: (k, v) => _mockStore.set(k, String(v)),
  removeItem: (k) => _mockStore.delete(k)
};
globalThis.window = {
  innerWidth: 892,
  innerHeight: 412,
  devicePixelRatio: 2.625,
  location: { search: '', href: 'http://localhost/' },
  localStorage: globalThis.localStorage,
  addEventListener: _noop,
  removeEventListener: _noop,
  requestAnimationFrame: () => 0,
  matchMedia: () => ({ matches: false, addListener: _noop, removeListener: _noop })
};
globalThis.Image = class MockImage {
  constructor() { this.complete = false; this.naturalWidth = 0; this.naturalHeight = 0; this.src = ''; }
};

await import('../js/config.js');
await import('../js/world.js');
const { camera } = await import('../js/camera.js');
await import('../js/player/state.js');
const { drawPlayer, drawPlayerNameplate, ORBITAL_PLAYER_LOD_ZOOM } = await import('../js/player/renderer.js');
const {
  resetArena4,
  drawArena4Background,
  drawArena4Foreground,
  getArena4PerfTelemetry,
  getPlanetoidSpriteForZoom,
  setArena4AssetsForTest,
  resetArena4Assets,
  planetoidStates,
  orbitalBeams
} = await import('../js/arenas/arena4/index.js');
const { orbitalMortarImpact } = await import('../js/arenas/arena4/planetoidStrike.js');
const { spawnPlasmaScorch, resetPlasmaFx } = await import('../js/arenas/arena4/plasmaFx.js');
const {
  perfState,
  setPerfMonitorEnabled,
  beginFrame,
  beginSection,
  endSection,
  endFrame,
  generatePerfReportText
} = await import('../js/dev/mobilePerfMonitor.js');
const { watchdogState } = await import('../js/dev/physicsWatchdog.js');

function createAuditCtx(w = 1115, h = 515) {
  let clipCalls = 0;
  let gradientCalls = 0;
  let maxShadowBlur = 0;
  let filterUsed = false;
  let nanCount = 0;
  let fillRectCalls = 0;
  let textCalls = 0;
  let drawImageCalls = 0;
  const drawnImages = [];
  let _sb = 0;
  let _flt = 'none';
  const chk = (args) => {
    for (let i = 0; i < args.length; i++) {
      if (typeof args[i] === 'number' && !Number.isFinite(args[i])) nanCount++;
    }
  };
  const ctx = {
    canvas: { width: w, height: h, clientWidth: 892, clientHeight: 412 },
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '10px monospace',
    textAlign: 'left',
    textBaseline: 'top',
    get shadowBlur() { return _sb; },
    set shadowBlur(v) { _sb = v; if (v > maxShadowBlur) maxShadowBlur = v; },
    get filter() { return _flt; },
    set filter(v) { _flt = v; if (v && v !== 'none') filterUsed = true; },
    save() {}, restore() {},
    translate(...a) { chk(a); }, rotate(...a) { chk(a); }, scale(...a) { chk(a); },
    setTransform(...a) { chk(a); },
    beginPath() {}, closePath() {},
    moveTo(...a) { chk(a); }, lineTo(...a) { chk(a); },
    rect(...a) { chk(a); },
    arc(...a) { chk(a); },
    ellipse(...a) { chk(a); },
    roundRect(...a) { chk(a); },
    quadraticCurveTo(...a) { chk(a); },
    fill() {}, stroke() {},
    clip() { clipCalls++; },
    fillRect(...a) { chk(a); fillRectCalls++; },
    strokeRect(...a) { chk(a); },
    clearRect(...a) { chk(a); },
    drawImage(img, ...a) { chk(a); drawImageCalls++; drawnImages.push(img); },
    fillText(_t, ...a) { chk(a); textCalls++; },
    strokeText(_t, ...a) { chk(a); textCalls++; },
    measureText(t) { return { width: String(t || '').length * 6 }; },
    createLinearGradient() { gradientCalls++; return { addColorStop() {} }; },
    createRadialGradient() { gradientCalls++; return { addColorStop() {} }; },
    setLineDash() {}
  };
  return {
    ctx,
    get clipCalls() { return clipCalls; },
    get gradientCalls() { return gradientCalls; },
    get maxShadowBlur() { return maxShadowBlur; },
    get filterUsed() { return filterUsed; },
    get nanCount() { return nanCount; },
    get fillRectCalls() { return fillRectCalls; },
    get textCalls() { return textCalls; },
    get drawImageCalls() { return drawImageCalls; },
    drawnImages
  };
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

const fullP01 = { id: 'full_p01', complete: true, naturalWidth: 1536, naturalHeight: 1536, width: 1536, height: 1536 };
const fullP02 = { id: 'full_p02', complete: true, naturalWidth: 1728, naturalHeight: 1728, width: 1728, height: 1728 };
const fullP03 = { id: 'full_p03', complete: true, naturalWidth: 1920, naturalHeight: 1920, width: 1920, height: 1920 };
const mipP03 = { id: 'mip_p03', complete: true, naturalWidth: 512, naturalHeight: 512, width: 512, height: 512 };

test('1. Zero clip() calls in ARENA_4 panorama when no scorch/bore/mortar active, and clean render invariants', () => {
  resetArena4(42);
  resetPlasmaFx();
  resetArena4Assets();
  setArena4AssetsForTest({ planetoidP01: fullP01, planetoidP02: fullP02, planetoidP03: fullP03 });

  const cam = { x: -448, y: 245, zoom: 0.115, viewWidth: 892 / 0.115, viewHeight: 412 / 0.115 };
  const spy = createAuditCtx();
  drawArena4Background(spy.ctx, cam);
  drawArena4Foreground(spy.ctx, cam);

  const tel = getArena4PerfTelemetry();
  assert.equal(spy.clipCalls, 0, `Expected 0 ctx.clip() calls, got ${spy.clipCalls}`);
  assert.equal(tel.clipCalls, 0, `Expected telemetry clipCalls=0, got ${tel.clipCalls}`);
  assert.equal(tel.drawnPlanetoids, 3, 'All 3 planetoids should be in panorama view');
  assert.equal(spy.maxShadowBlur, 0, 'shadowBlur must remain 0');
  assert.equal(spy.gradientCalls, 0, 'Zero gradients in ARENA_4 draw');
  assert.equal(spy.filterUsed, false, 'Zero ctx.filter in ARENA_4 draw');
  assert.equal(spy.nanCount, 0, 'Zero NaN args in ARENA_4 draw');
});

test('2. clip() IS invoked when plasma scorch, plasma bore, or mortar impact is active', () => {
  resetArena4(42);
  resetPlasmaFx();
  const cam = { x: -448, y: 245, zoom: 0.115, viewWidth: 892 / 0.115, viewHeight: 412 / 0.115 };

  // Scorch
  const p3 = planetoidStates.find((p) => p.id === 'BASTION');
  spawnPlasmaScorch('BASTION', 0, 0, 0, 0, -1, p3.cx, p3.cy, 0, -1, 40, 5.0);
  let spy = createAuditCtx();
  drawArena4Background(spy.ctx, cam);
  assert.ok(spy.clipCalls >= 1, 'Expected clip() call when plasma scorch is active');
  assert.ok(getArena4PerfTelemetry().clipCalls >= 1);

  // Bore
  resetPlasmaFx();
  orbitalBeams[0].active = true;
  orbitalBeams[0].boreActive = true;
  orbitalBeams[0].borePlanetoidId = 'BASTION';
  orbitalBeams[0].boreProgress = 0.5;
  orbitalBeams[0].boreDepth = 120;
  orbitalBeams[0].boreHitX = p3.cx - 400;
  orbitalBeams[0].boreHitY = p3.cy;
  orbitalBeams[0].boreDirX = -1;
  orbitalBeams[0].boreDirY = 0;
  spy = createAuditCtx();
  drawArena4Background(spy.ctx, cam);
  assert.ok(spy.clipCalls >= 1, 'Expected clip() call when plasma bore is active');
  orbitalBeams[0].active = false;
  orbitalBeams[0].boreActive = false;

  // Mortar impact zone
  orbitalMortarImpact.active = true;
  orbitalMortarImpact.hit = true;
  orbitalMortarImpact.x = p3.cx;
  orbitalMortarImpact.y = p3.cy;
  spy = createAuditCtx();
  drawArena4Background(spy.ctx, cam);
  assert.ok(spy.clipCalls >= 1, 'Expected clip() call when mortar impact zone is active');
  orbitalMortarImpact.active = false;
  orbitalMortarImpact.hit = false;
});

test('3. Mipmap selector uses 512px mipmap in panorama (zoom < 0.30), full sprite close up, and falls back safely in headless Node', () => {
  resetArena4Assets();
  setArena4AssetsForTest({ planetoidP01: fullP01, planetoidP02: fullP02, planetoidP03: fullP03 });

  // Headless fallback (no document.createElement)
  const fallbackPick = getPlanetoidSpriteForZoom('BASTION', 0.115);
  assert.equal(fallbackPick.sprite, fullP03);
  assert.equal(fallbackPick.isMipmap, false);

  // With pre-baked mipmap present
  setArena4AssetsForTest({ mipmaps: { BASTION: mipP03 } });
  const panoPick = getPlanetoidSpriteForZoom('BASTION', 0.115);
  assert.equal(panoPick.sprite, mipP03);
  assert.equal(panoPick.isMipmap, true);

  const closePick = getPlanetoidSpriteForZoom('BASTION', 0.65);
  assert.equal(closePick.sprite, fullP03);
  assert.equal(closePick.isMipmap, false);

  // Verify renderer actually uses mipmap in panorama
  const cam = { x: -448, y: 245, zoom: 0.115, viewWidth: 892 / 0.115, viewHeight: 412 / 0.115 };
  const spy = createAuditCtx();
  drawArena4Background(spy.ctx, cam);
  assert.ok(spy.drawnImages.includes(mipP03), 'Panorama draw must sample mipmap sprite');
  assert.equal(getArena4PerfTelemetry().usedMipmaps, 1);

  // Verify frustum culling skips off-screen planetoids at normal zoom
  const closeCam = { x: 3298, y: 1879, zoom: 0.65, viewWidth: 892 / 0.65, viewHeight: 412 / 0.65 };
  const closeSpy = createAuditCtx();
  drawArena4Background(closeSpy.ctx, closeCam);
  assert.ok(getArena4PerfTelemetry().drawnPlanetoids < 3, `Expected frustum culling to skip off-screen planetoids, drew ${getArena4PerfTelemetry().drawnPlanetoids}`);
  resetArena4Assets();
});

test('4. Orbital player LOD (zoom < 0.28) uses 0 clip, 0 gradients, 0 text, and skips nameplates', () => {
  const prevCam = { x: camera.x, y: camera.y, zoom: camera.zoom, viewWidth: camera.viewWidth, viewHeight: camera.viewHeight };
  camera.x = -448;
  camera.y = 245;
  camera.zoom = 0.115;
  camera.viewWidth = 892 / 0.115;
  camera.viewHeight = 412 / 0.115;

  const bot = {
    x: 2000, y: 1500, w: 24, h: 70, hp: 75, maxHp: 100,
    team: 'ORANGE', isBot: true, isDead: false, name: 'VIPER'
  };
  const spy = createAuditCtx();
  drawPlayer(spy.ctx, 4320, bot);
  const npDrawn = drawPlayerNameplate(spy.ctx, bot, { camera, localPlayer: { team: 'CYAN', x: 1000, y: 1000 } });

  assert.ok(ORBITAL_PLAYER_LOD_ZOOM >= 0.25 && ORBITAL_PLAYER_LOD_ZOOM <= 0.30);
  assert.equal(spy.clipCalls, 0, 'Orbital LOD must emit 0 ctx.clip()');
  assert.equal(spy.gradientCalls, 0, 'Orbital LOD must emit 0 gradients');
  assert.equal(spy.textCalls, 0, 'Orbital LOD must emit 0 text calls');
  assert.ok(spy.fillRectCalls >= 4 && spy.fillRectCalls <= 8, `Expected 4-8 fillRect calls, got ${spy.fillRectCalls}`);
  assert.equal(npDrawn, false, 'Nameplate must be skipped in orbital panorama zoom');

  Object.assign(camera, prevCam);
});

test('5. perfBlackbox reports real ARENA_4 Stan Areny and physicsWatchdog defaults to disabled in production', () => {
  assert.equal(watchdogState.enabled, false, 'physicsWatchdog must default to disabled outside ?aiTest=1');

  Object.assign(globalThis.window, {
    activeArenaId: 'ARENA_4',
    GAME_STATE: { current: 'PLAYING' },
    camera: { x: -448, y: 245, zoom: 0.115 },
    player: { x: 1400, y: 900, hp: 100 },
    syncDevPerfButtonUI: _noop,
    getArena4PerfTelemetry,
    getActiveBots: () => []
  });

  const origPerfNow = globalThis.performance.now;
  let fakeNow = 10000;
  globalThis.performance.now = () => fakeNow;
  try {
    setPerfMonitorEnabled(true);
    perfState.spikes.length = 0;
    perfState.lastGameState = 'PLAYING';
    perfState.roundStartTime = 5000;
    perfState.lastFrameTime = fakeNow - 160;
    perfState.lastDrawEndTime = fakeNow - 10;

    beginFrame(fakeNow);
    fakeNow += 4;
    beginSection('bg');
    fakeNow += 2;
    endSection('bg');
    endFrame();

    const report = generatePerfReportText();
    assert.ok(!report.includes('Stan Areny: N/A'), 'ARENA_4 report must not show Stan Areny: N/A');
    assert.ok(report.includes('zoom=') && report.includes('turret='), 'ARENA_4 Stan Areny must include telemetry fields');
    assert.ok(report.includes('Gap:'), 'Report must include explicit Gap timing');

    setPerfMonitorEnabled(false);
  } finally {
    globalThis.performance.now = origPerfNow;
  }
});

console.log(`\nALL ${passed} TESTS PASSED`);
