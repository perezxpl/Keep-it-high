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
const {
  drawPlayer,
  drawPlayerNameplate,
  ORBITAL_PLAYER_LOD_ZOOM,
  beginOrbitalSpriteFrame,
  resetOrbitalSpriteCache,
  getOrbitalSpriteCacheStats
} = await import('../js/player/renderer.js');
const {
  resetArena4,
  drawArena4Background,
  drawArena4Foreground,
  getArena4PerfTelemetry,
  getPlanetoidSpriteForZoom,
  setArena4AssetsForTest,
  resetArena4Assets,
  planetoidStates,
  orbitalBeams,
  BELT_DEPTH_ROCK_COUNT,
  SPACE_DUST_COUNT,
  computeBeltRockScreenState,
  computeSpaceDustScreenPos,
  getBeltBackgroundStats
} = await import('../js/arenas/arena4/index.js');
const {
  drawBackgroundSpaceDust,
  drawForegroundSpaceDust,
  computeTailBackdropRect,
  computeRiverFlowDirection,
  syncPlanetoidRiverFlow,
  drawPlanetoidFlightWakes,
  drawSpinDebris,
  stepBeltBackground
} = await import('../js/arenas/arena4/beltBackground.js');
const {
  driftingAsteroids,
  resetDriftingAsteroids,
  drawDriftingAsteroids
} = await import('../js/arenas/arena4/driftingAsteroids.js');
const { orbitalMortarImpact } = await import('../js/arenas/arena4/planetoidStrike.js');
const { spawnPlasmaScorch, resetPlasmaFx, drawPlasmaScorchesForPlanetoid } = await import('../js/arenas/arena4/plasmaFx.js');
const {
  spawnPlasmaBoreSparks,
  spawnCoolingBoreScar,
  spawnPlasmaSurfaceFire,
  triggerPlasmaBoreBreakthrough,
  updatePlasmaBoreFx,
  resetPlasmaBoreFx,
  orbitalPlasmaBoreSparks,
  orbitalPlasmaSurfaceFires,
  plasmaBoreFxStats
} = await import('../js/arenas/arena4/plasmaBoreFx.js');
const { bloodDecals, drawBloodDecals } = await import('../js/world/bloodDecals.js');
const {
  perfState,
  setPerfMonitorEnabled,
  reset: resetPerfMonitor,
  initLoafObserver,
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
  let mirrorScaleCalls = 0;
  let pathFillCalls = 0;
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
    miterLimit: 10,
    font: '10px monospace',
    textAlign: 'left',
    textBaseline: 'top',
    get shadowBlur() { return _sb; },
    set shadowBlur(v) { _sb = v; if (v > maxShadowBlur) maxShadowBlur = v; },
    get filter() { return _flt; },
    set filter(v) { _flt = v; if (v && v !== 'none') filterUsed = true; },
    save() {}, restore() {},
    translate(...a) { chk(a); }, rotate(...a) { chk(a); },
    scale(...a) { chk(a); if (a[0] === -1 && a[1] === 1) mirrorScaleCalls++; },
    setTransform(...a) { chk(a); },
    transform(...a) { chk(a); },
    beginPath() {}, closePath() {},
    moveTo(...a) { chk(a); }, lineTo(...a) { chk(a); },
    rect(...a) { chk(a); },
    arc(...a) { chk(a); },
    arcTo(...a) { chk(a); },
    ellipse(...a) { chk(a); },
    roundRect(...a) { chk(a); },
    quadraticCurveTo(...a) { chk(a); },
    bezierCurveTo(...a) { chk(a); },
    fill() { pathFillCalls++; }, stroke() {},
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
    createPattern() { return {}; },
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
    get mirrorScaleCalls() { return mirrorScaleCalls; },
    get pathFillCalls() { return pathFillCalls; },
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
const midMipP03 = { id: 'mid_mip_p03', complete: true, naturalWidth: 1024, naturalHeight: 1024, width: 1024, height: 1024 };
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

  // Bore lifecycle: 0 -> 0.35 -> 0.85 (hotspot) -> 1.0 (breakthrough) -> cooling scar -> 0 clipCalls + reset
  resetPlasmaFx();
  resetPlasmaBoreFx();
  spy = createAuditCtx();
  drawArena4Background(spy.ctx, cam);
  drawArena4Foreground(spy.ctx, cam);
  assert.equal(spy.clipCalls, 0, 'Expected 0 clip() when boreProgress=0 and no scars');

  for (const prog of [0.35, 0.85, 1.0]) {
    orbitalBeams[0].active = true;
    orbitalBeams[0].boreActive = true;
    orbitalBeams[0].heatReachedExit = prog >= 1.0;
    orbitalBeams[0].borePierced = prog >= 1.0;
    orbitalBeams[0].borePlanetoidId = 'BASTION';
    orbitalBeams[0].boreProgress = prog;
    orbitalBeams[0].boreDepth = 240 * prog;
    orbitalBeams[0].boreRockThickness = 240;
    orbitalBeams[0].boreHitX = p3.cx - 400;
    orbitalBeams[0].boreHitY = p3.cy;
    orbitalBeams[0].boreExitX = p3.cx - 640;
    orbitalBeams[0].boreExitY = p3.cy;
    orbitalBeams[0].boreDirX = -1;
    orbitalBeams[0].boreDirY = 0;
    spawnPlasmaBoreSparks(p3.cx - 400, p3.cy, 1, 0, -1, 0, 2);
    spawnPlasmaSurfaceFire(p3, p3.cx - 400, p3.cy, 1, 0, null, null, 24, prog >= 1.0);
    if (prog === 1.0) triggerPlasmaBoreBreakthrough(p3.cx - 640, p3.cy, -1, 0);

    const clipBefore = plasmaBoreFxStats.clipCalls;
    spy = createAuditCtx();
    drawArena4Background(spy.ctx, cam);
    drawArena4Foreground(spy.ctx, cam);
    assert.equal(spy.clipCalls, 1, `Expected exactly 1 clip() at boreProgress=${prog}`);
    assert.equal(plasmaBoreFxStats.clipCalls, clipBefore + 1, `Expected plasmaBoreFxStats.clipCalls +1 at boreProgress=${prog}`);
    assert.equal(spy.maxShadowBlur, 0, `boreProgress=${prog}: 0 shadowBlur`);
    assert.equal(spy.gradientCalls, 0, `boreProgress=${prog}: 0 gradients`);
    assert.equal(spy.filterUsed, false, `boreProgress=${prog}: 0 ctx.filter`);
    assert.equal(spy.nanCount, 0, `boreProgress=${prog}: 0 NaN`);
    assert.ok(orbitalPlasmaBoreSparks.some((s) => s.active), `boreProgress=${prog}: active light sparks expected`);
    assert.ok(orbitalPlasmaSurfaceFires.some((f) => f.active), `boreProgress=${prog}: active surface fires expected`);
  }
  orbitalBeams[0].active = false;
  orbitalBeams[0].boreActive = false;
  orbitalBeams[0].heatReachedExit = false;
  orbitalBeams[0].borePierced = false;

  // Stygnacy slad termiczny: 1 clip podczas stygniecia -> 0 po pelnym wygaszeniu (5.0 s),
  // ogniska powierzchniowe w przestrzeni swiata nie zwiekszaja clipCalls!
  spawnCoolingBoreScar('BASTION', -400, 0, -1, 0, 240, 240, 1.0, true);
  spy = createAuditCtx();
  drawArena4Background(spy.ctx, cam);
  assert.equal(spy.clipCalls, 1, 'Expected 1 clip() while cooling bore scar is active');
  for (let f = 0; f < 305; f++) updatePlasmaBoreFx(1 / 60, planetoidStates);
  spy = createAuditCtx();
  drawArena4Background(spy.ctx, cam);
  drawArena4Foreground(spy.ctx, cam);
  assert.equal(spy.clipCalls, 0, 'Expected 0 clip() once cooling bore scars have fully faded');
  assert.equal(spy.maxShadowBlur, 0);
  assert.equal(spy.gradientCalls, 0);
  assert.equal(spy.filterUsed, false);
  assert.equal(spy.nanCount, 0);

  // Reset natychmiast czysci aktywne blizny i czastki -> clipCalls === 0
  spawnCoolingBoreScar('BASTION', -400, 0, -1, 0, 240, 240, 1.0, true);
  resetArena4(42);
  spy = createAuditCtx();
  drawArena4Background(spy.ctx, cam);
  assert.equal(spy.clipCalls, 0, 'resetArena4 must immediately clear cooling bore scars (0 clipCalls)');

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

test('3. 3-tier mipmap selector (512 / 1024 / full), mobile cap <= 1280, and headless fallback', () => {
  resetArena4Assets();
  setArena4AssetsForTest({ planetoidP01: fullP01, planetoidP02: fullP02, planetoidP03: fullP03 });

  // Headless fallback (no document.createElement)
  const fallbackPick = getPlanetoidSpriteForZoom('BASTION', 0.12, 1115);
  assert.equal(fallbackPick.sprite, fullP03);
  assert.equal(fallbackPick.isMipmap, false);
  assert.equal(fallbackPick.mipLevel, 0);

  // With pre-baked 512 + 1024 mipmaps present
  setArena4AssetsForTest({ mipmaps: { BASTION: mipP03 }, midMipmaps: { BASTION: midMipP03 } });

  // zoom=0.12 -> 512
  const panoPick = getPlanetoidSpriteForZoom('BASTION', 0.12, 1920);
  assert.equal(panoPick.sprite, mipP03);
  assert.equal(panoPick.isMipmap, true);
  assert.equal(panoPick.mipLevel, 512);

  // zoom=0.40 -> 1024
  const midPick = getPlanetoidSpriteForZoom('BASTION', 0.40, 1920);
  assert.equal(midPick.sprite, midMipP03);
  assert.equal(midPick.isMipmap, true);
  assert.equal(midPick.mipLevel, 1024);

  // zoom=0.75 desktop (>1280) -> full native sprite
  const desktopPick = getPlanetoidSpriteForZoom('BASTION', 0.75, 1920);
  assert.equal(desktopPick.sprite, fullP03);
  assert.equal(desktopPick.isMipmap, false);
  assert.equal(desktopPick.mipLevel, 0);

  // zoom=0.75 small mobile canvas (<=1280) -> capped at 1024
  const mobileCapPick = getPlanetoidSpriteForZoom('BASTION', 0.75, 1115);
  assert.equal(mobileCapPick.sprite, midMipP03);
  assert.equal(mobileCapPick.isMipmap, true);
  assert.equal(mobileCapPick.mipLevel, 1024);

  // Verify renderer uses 512 mipmap in panorama and 1024 mipmap at zoom=0.40
  const cam = { x: -448, y: 245, zoom: 0.12, viewWidth: 892 / 0.12, viewHeight: 412 / 0.12 };
  const spy = createAuditCtx(1920, 1080);
  drawArena4Background(spy.ctx, cam);
  assert.ok(spy.drawnImages.includes(mipP03), 'Panorama draw must sample 512 mipmap sprite');
  assert.equal(getArena4PerfTelemetry().usedMipmaps, 1);
  assert.equal(getArena4PerfTelemetry().mipLevel, 512);
  assert.ok(getArena4PerfTelemetry().summary.includes('mip=1(512)'));

  const midCam = { x: 2500, y: 1200, zoom: 0.40, viewWidth: 1920 / 0.40, viewHeight: 1080 / 0.40 };
  const midSpy = createAuditCtx(1920, 1080);
  drawArena4Background(midSpy.ctx, midCam);
  assert.ok(midSpy.drawnImages.includes(midMipP03), 'Mid zoom draw must sample 1024 mipmap sprite');
  assert.equal(getArena4PerfTelemetry().mipLevel, 1024);
  assert.ok(getArena4PerfTelemetry().summary.includes('mip=1(1024)'));

  // Verify frustum culling skips off-screen planetoids at normal zoom
  const closeCam = { x: 3298, y: 1879, zoom: 0.65, viewWidth: 892 / 0.65, viewHeight: 412 / 0.65 };
  const closeSpy = createAuditCtx(1920, 1080);
  drawArena4Background(closeSpy.ctx, closeCam);
  assert.ok(getArena4PerfTelemetry().drawnPlanetoids < 3, `Expected frustum culling to skip off-screen planetoids, drew ${getArena4PerfTelemetry().drawnPlanetoids}`);
  resetArena4Assets();
});

test('3b. Batched 64 plasma scorches (0 shadowBlur/grad/NaN, <=1 save, <=6 fills) and orbital decal culling (zoom < 0.28)', () => {
  resetArena4(42);
  resetPlasmaFx();
  const p3 = planetoidStates.find((p) => p.id === 'BASTION');
  for (let i = 0; i < 64; i++) {
    spawnPlasmaScorch('BASTION', Math.cos(i * 0.4) * 260, Math.sin(i * 0.4) * 180, i * 0.1, 0, -1, p3.cx, p3.cy, 0, -1, 38, 5.5);
  }
  let saves = 0;
  const spyLow = createAuditCtx(1115, 515);
  const origSaveLow = spyLow.ctx.save;
  spyLow.ctx.save = () => { saves++; origSaveLow(); };
  drawPlasmaScorchesForPlanetoid(spyLow.ctx, p3, 0.2, 0.30);
  assert.equal(spyLow.clipCalls, 1, 'Batched scorches must clip once');
  assert.equal(saves, 1, 'Batched scorches must not call save() per scorch');
  assert.ok(spyLow.pathFillCalls <= 6, `Expected batched fills <= 6 at zoom=0.30, got ${spyLow.pathFillCalls}`);
  assert.equal(spyLow.maxShadowBlur, 0);
  assert.equal(spyLow.gradientCalls, 0);
  assert.equal(spyLow.nanCount, 0);

  let savesFull = 0;
  const spyFull = createAuditCtx(1920, 1080);
  const origSaveFull = spyFull.ctx.save;
  spyFull.ctx.save = () => { savesFull++; origSaveFull(); };
  drawPlasmaScorchesForPlanetoid(spyFull.ctx, p3, 0.2, 0.45);
  assert.equal(savesFull, 1, 'Full detail batched scorches must not call save() per scorch');
  assert.ok(spyFull.pathFillCalls <= 6, `Expected batched fills <= 6 at zoom=0.45, got ${spyFull.pathFillCalls}`);
  assert.equal(spyFull.maxShadowBlur, 0);
  assert.equal(spyFull.gradientCalls, 0);
  assert.equal(spyFull.nanCount, 0);
  resetPlasmaFx();

  // Blood decals skipped in orbital panorama (zoom < 0.28)
  const prevCam = { x: camera.x, y: camera.y, zoom: camera.zoom, viewWidth: camera.viewWidth, viewHeight: camera.viewHeight };
  const prevLen = bloodDecals.length;
  bloodDecals.push({
    x: 2000, y: 1500, angle: 0, halfLen: 14, lenLeft: 12, lenRight: 12,
    thickness: 6, alpha: 0.9, variant: 0, flipX: 1, totalAge: 0, drips: []
  });
  try {
    camera.x = 0; camera.y = 0; camera.zoom = 0.122;
    camera.viewWidth = 892 / 0.122; camera.viewHeight = 412 / 0.122;
    const decalPanoSpy = createAuditCtx(1115, 515);
    drawBloodDecals(decalPanoSpy.ctx);
    assert.equal(decalPanoSpy.pathFillCalls, 0, 'Blood decals must be skipped at zoom < 0.28');
    assert.equal(decalPanoSpy.drawImageCalls, 0, 'Blood decals must not drawImage at zoom < 0.28');

    camera.zoom = 0.45;
    camera.viewWidth = 892 / 0.45; camera.viewHeight = 412 / 0.45;
    camera.x = 1500; camera.y = 1200;
    const decalCloseSpy = createAuditCtx(1115, 515);
    drawBloodDecals(decalCloseSpy.ctx);
    assert.ok(decalCloseSpy.pathFillCalls + decalCloseSpy.drawImageCalls >= 1, 'Blood decals must still render at zoom >= 0.28');
  } finally {
    bloodDecals.length = prevLen;
    Object.assign(camera, prevCam);
  }
});

test('4. Orbital player LOD headless fallback (zoom = 0.122) draws proportional humanoid + sleek HP bar with 0 clip/grad/text', () => {
  resetOrbitalSpriteCache(true);
  const prevCam = { x: camera.x, y: camera.y, zoom: camera.zoom, viewWidth: camera.viewWidth, viewHeight: camera.viewHeight };
  camera.x = -448;
  camera.y = 245;
  camera.zoom = 0.122;
  camera.viewWidth = 892 / 0.122;
  camera.viewHeight = 412 / 0.122;

  const bot = {
    x: 2000, y: 1500, w: 24, h: 70, vx: 0, vy: 0, facing: 1, hp: 75, maxHp: 100,
    team: 'ORANGE', isBot: true, isDead: false, name: 'VIPER'
  };
  const spy = createAuditCtx();
  drawPlayer(spy.ctx, 4320, bot);
  const npDrawn = drawPlayerNameplate(spy.ctx, bot, { camera, localPlayer: { team: 'CYAN', x: 1000, y: 1000 } });
  const stats = getOrbitalSpriteCacheStats();

  assert.ok(ORBITAL_PLAYER_LOD_ZOOM >= 0.25 && ORBITAL_PLAYER_LOD_ZOOM <= 0.30);
  assert.equal(spy.clipCalls, 0, 'Orbital LOD must emit 0 ctx.clip()');
  assert.equal(spy.gradientCalls, 0, 'Orbital LOD must emit 0 gradients');
  assert.equal(spy.textCalls, 0, 'Orbital LOD must emit 0 text calls');
  assert.equal(spy.maxShadowBlur, 0, 'Orbital LOD must keep shadowBlur=0');
  assert.equal(spy.nanCount, 0, 'Orbital LOD must emit 0 NaN values');
  assert.ok(spy.fillRectCalls >= 10 && spy.fillRectCalls <= 16, `Expected humanoid silhouette + HP bar (10-16 fillRects), got ${spy.fillRectCalls}`);
  assert.equal(stats.totalFallbackDraws, 1, 'Headless mode must use humanoid fallback');
  assert.equal(stats.createdCanvases, 0, 'Headless mode must not allocate offscreen canvases');
  assert.equal(npDrawn, false, 'Nameplate must be skipped in orbital panorama zoom');

  // Verify local player micro-chevron uses path (no text)
  const prevPlayer = globalThis.window.player;
  globalThis.window.player = bot;
  const localSpy = createAuditCtx();
  drawPlayer(localSpy.ctx, 4320, bot);
  globalThis.window.player = prevPlayer;
  assert.equal(localSpy.pathFillCalls, 1, 'Local player must render micro-chevron triangle above HP bar');
  assert.equal(localSpy.textCalls, 0, 'Local player micro-chevron must not use text');

  Object.assign(camera, prevCam);
});

test('4b. Orbital sprite cache bakes max 1/frame, uses drawImage when warm, mirrors on facing flip, and caps pool at 24', () => {
  const prevCam = { x: camera.x, y: camera.y, zoom: camera.zoom, viewWidth: camera.viewWidth, viewHeight: camera.viewHeight };
  const prevDoc = globalThis.document;
  const prevPerfNow = globalThis.performance.now;
  let fakeNow = 50000;
  let createdCanvasCount = 0;

  globalThis.performance.now = () => fakeNow;
  globalThis.document = {
    createElement(tag) {
      if (tag !== 'canvas') return null;
      createdCanvasCount++;
      const offSpy = createAuditCtx(80, 96);
      const canvasObj = {
        width: 80,
        height: 96,
        _id: createdCanvasCount,
        getContext(type) { return type === '2d' ? offSpy.ctx : null; }
      };
      offSpy.ctx.canvas = canvasObj;
      return canvasObj;
    }
  };

  resetOrbitalSpriteCache(true);
  camera.x = -448;
  camera.y = 245;
  camera.zoom = 0.122;
  camera.viewWidth = 892 / 0.122;
  camera.viewHeight = 412 / 0.122;

  try {
    const bots = [];
    for (let i = 0; i < 10; i++) {
      bots.push({
        id: `bot_${i}`,
        x: 1600 + i * 120,
        y: 1500,
        w: 24,
        h: 70,
        vx: 0,
        vy: 0,
        facing: 1,
        hp: 80,
        maxHp: 100,
        team: i < 5 ? 'CYAN' : 'ORANGE',
        isBot: true,
        isDead: false,
        onGround: true,
        currentGroundY: 1570,
        name: `BOT_${i}`
      });
    }

    // Frame 1: only 1 offscreen bake allowed for all 10 bots
    const frame1Spy = createAuditCtx();
    beginOrbitalSpriteFrame();
    for (let i = 0; i < bots.length; i++) {
      drawPlayer(frame1Spy.ctx, 4320, bots[i]);
    }
    const stats1 = getOrbitalSpriteCacheStats();
    assert.equal(stats1.bakesThisFrame, 1, 'Frame 1 must bake at most 1 sprite');
    assert.equal(stats1.totalBakes, 1);
    assert.equal(createdCanvasCount, 1, 'Frame 1 must create exactly 1 offscreen canvas');
    assert.equal(frame1Spy.drawImageCalls, 1, 'Frame 1 must draw 1 cached sprite via drawImage');
    assert.equal(frame1Spy.clipCalls, 0, 'Main ctx must emit 0 ctx.clip()');
    assert.equal(frame1Spy.gradientCalls, 0, 'Main ctx must emit 0 gradients');
    assert.equal(frame1Spy.textCalls, 0, 'Main ctx must emit 0 text calls');
    assert.equal(frame1Spy.maxShadowBlur, 0, 'Main ctx must keep shadowBlur=0');
    assert.equal(frame1Spy.nanCount, 0, 'Main ctx must emit 0 NaN values');

    // Frames 2..10: staggered warmup bakes 1 bot per frame until all 10 cached
    for (let f = 2; f <= 10; f++) {
      fakeNow += 16;
      const fSpy = createAuditCtx();
      for (let i = 0; i < bots.length; i++) {
        drawPlayer(fSpy.ctx, 4320, bots[i]);
      }
      assert.equal(getOrbitalSpriteCacheStats().bakesThisFrame, 1, `Frame ${f} must bake exactly 1 sprite`);
      assert.equal(fSpy.clipCalls, 0);
      assert.equal(fSpy.gradientCalls, 0);
      assert.equal(fSpy.textCalls, 0);
      assert.equal(fSpy.nanCount, 0);
    }

    // Frame 11 (warm cache): 10x drawImage, 0 bakes, 0 clip/grad/text/shadowBlur
    fakeNow += 16;
    const warmSpy = createAuditCtx();
    for (let i = 0; i < bots.length; i++) {
      drawPlayer(warmSpy.ctx, 4320, bots[i]);
    }
    const warmStats = getOrbitalSpriteCacheStats();
    assert.equal(warmStats.cachedCount, 10, 'All 10 bots must be cached');
    assert.equal(warmStats.bakesThisFrame, 0, 'Warm frame 11 must perform 0 bakes');
    assert.equal(warmSpy.drawImageCalls, 10, 'Warm frame must draw all 10 bots via 1x drawImage each');
    assert.equal(warmSpy.clipCalls, 0, 'Warm frame must emit 0 clip()');
    assert.equal(warmSpy.gradientCalls, 0, 'Warm frame must emit 0 gradients');
    assert.equal(warmSpy.textCalls, 0, 'Warm frame must emit 0 text calls');
    assert.equal(warmSpy.maxShadowBlur, 0, 'Warm frame must keep shadowBlur=0');
    assert.equal(warmSpy.nanCount, 0, 'Warm frame must emit 0 NaN values');

    // Facing flip: mirrors existing sprite via scale(-1, 1) without forcing immediate re-bake
    fakeNow += 16;
    bots[1].facing = -1;
    const flipSpy = createAuditCtx();
    for (let i = 0; i < bots.length; i++) {
      drawPlayer(flipSpy.ctx, 4320, bots[i]);
    }
    assert.equal(flipSpy.drawImageCalls, 10);
    assert.ok(flipSpy.mirrorScaleCalls >= 1, 'Flipped bot must mirror cached sprite via scale(-1, 1)');
    assert.equal(getOrbitalSpriteCacheStats().bakesThisFrame, 0, 'Pure facing flip must not force re-bake on fresh sprite');

    // Round-robin refresh after BAKE_REFRESH_FRAMES (frame 13 refreshes oldest bot, max 1/frame)
    fakeNow += 16;
    const rrSpy = createAuditCtx();
    for (let i = 0; i < bots.length; i++) {
      drawPlayer(rrSpy.ctx, 4320, bots[i]);
    }
    assert.equal(getOrbitalSpriteCacheStats().bakesThisFrame, 1, 'Stale sprite must refresh via round-robin (1 bake/frame)');
    assert.equal(rrSpy.drawImageCalls, 10);

    // Pool cap across 32 distinct bots/respawns: must reuse canvases and never exceed 24
    for (let extra = 0; extra < 32; extra++) {
      fakeNow += 16;
      const respawnBot = {
        id: `respawn_${extra}`,
        x: 2000, y: 1500, w: 24, h: 70, vx: 0, vy: 0, facing: 1,
        hp: 100, maxHp: 100, team: 'ORANGE', isBot: true, isDead: false
      };
      const sp = createAuditCtx();
      drawPlayer(sp.ctx, 4320, respawnBot);
    }
    const finalStats = getOrbitalSpriteCacheStats();
    assert.ok(createdCanvasCount <= 24, `Canvas pool exceeded cap 24: created ${createdCanvasCount}`);
    assert.ok(finalStats.createdCanvases <= 24, `Cache createdCanvases exceeded cap 24: ${finalStats.createdCanvases}`);
    assert.equal(createdCanvasCount, 24, 'Pool should fill up to 24 reusable canvases and then reuse them');
  } finally {
    resetOrbitalSpriteCache(true);
    globalThis.performance.now = prevPerfNow;
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    Object.assign(camera, prevCam);
  }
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

test('6. Unthrottled spike counters, Uint32Array histogram, and true session 1% Low / 0.1% Low', () => {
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
    resetPerfMonitor();
    perfState.lastGameState = 'PLAYING';
    perfState.roundStartTime = 5000;

    // Klatka startowa (ustawia lastFrameTime)
    beginFrame(fakeNow);
    endFrame();

    // 30 klatek po 16ms
    for (let i = 0; i < 30; i++) {
      fakeNow += 16;
      beginFrame(fakeNow);
      endFrame();
    }
    // 5 kolejnych klatek po 160ms
    for (let i = 0; i < 5; i++) {
      fakeNow += 160;
      beginFrame(fakeNow);
      endFrame();
    }
    // 10 klatek po 40ms
    for (let i = 0; i < 10; i++) {
      fakeNow += 40;
      beginFrame(fakeNow);
      endFrame();
    }

    assert.equal(perfState.frameHistogram instanceof Uint32Array, true, 'Histogram must be preallocated Uint32Array');
    assert.equal(perfState.frameHistogram.length, 256, 'Histogram must have 256 buckets');
    assert.equal(perfState.histogramTotalFrames, 45, 'Expected 45 measured frames in histogram');
    assert.equal(perfState.frameHistogram[16], 30, 'Expected 30 frames in bucket 16ms');
    assert.equal(perfState.frameHistogram[40], 10, 'Expected 10 frames in bucket 40ms');
    assert.equal(perfState.frameHistogram[160], 5, 'Expected 5 frames in bucket 160ms');

    assert.equal(perfState.totalSpikesAll, 15, 'totalSpikesAll must count all 15 spikes without 500ms throttle');
    assert.equal(perfState.spikes26to50, 10);
    assert.equal(perfState.spikes50to100, 0);
    assert.equal(perfState.spikes100to150, 0);
    assert.equal(perfState.spikesOver150, 5);
    assert.equal(perfState.maxDeltaMs, 160);
    assert.equal(perfState.totalSpikeTimeMs, 1200);
    assert.ok(perfState.avgSpikeIntervalSec > 0, 'Expected positive average spike interval');
    assert.ok(perfState.spikes.length < 15, `Expected 500ms throttle to group TOP 20 buffer, got ${perfState.spikes.length}`);

    const report = generatePerfReportText();
    assert.equal(perfState.sessionP99Ms, 160, 'Session 1% Low must reflect 160ms');
    assert.equal(perfState.sessionP999Ms, 160, 'Session 0.1% Low must reflect 160ms');
    assert.ok(perfState.sessionP99Fps < 10 && perfState.sessionP999Fps < 10, 'Session 1%/0.1% Low FPS must reflect ~6.3 FPS, not 60 FPS');
    assert.ok(report.includes('1% Low (sesja): 6.3 FPS (160 ms)'), 'Report must show session 1% Low');
    assert.ok(report.includes('0.1% Low: 6.3 FPS (160 ms)'), 'Report must show session 0.1% Low');
    assert.ok(report.includes('Łączna liczba zacięć (>=26ms, bez throttle): 15 | Zapisane TOP zrzuty:'), 'Report must show unthrottled spike count vs TOP 20');
    assert.ok(report.includes('Histogram klatek: <17ms: 66.7% (30) | 17-26ms: 0.0% (0) | 26-50ms: 22.2% (10) | 50-100ms: 0.0% (0) | 100-150ms: 0.0% (0) | >=150ms: 11.1% (5)'), 'Report must include exact histogram line');

    // Weryfikacja kubełka przepełnienia (>=255ms) z zachowaniem dokładnego maxDeltaMs
    fakeNow += 320;
    beginFrame(fakeNow);
    endFrame();
    assert.equal(perfState.frameHistogram[255], 1, 'Expected 320ms frame clamped to bucket 255');
    assert.equal(perfState.maxDeltaMs, 320);
    const report2 = generatePerfReportText();
    assert.equal(perfState.sessionP999Ms, 320, '0.1% Low must report exact maxDeltaMs when hitting bucket 255');
    assert.ok(report2.includes('0.1% Low: 3.1 FPS (320 ms)'), 'Report must display exact overflow percentile');

    setPerfMonitorEnabled(false);
  } finally {
    globalThis.performance.now = origPerfNow;
  }
});

test('7. Mocked LoAF PerformanceObserver (phases + top 2 scripts + cap 10) and performance.memory GC detection', () => {
  const origPerfNow = globalThis.performance.now;
  const origObserver = globalThis.PerformanceObserver;
  const origMemoryDesc = Object.getOwnPropertyDescriptor(globalThis.performance, 'memory');

  let capturedCallback = null;
  let capturedObserveOpts = null;
  let fakeNow = 10000;
  let fakeHeapBytes = 40 * 1048576;

  globalThis.performance.now = () => fakeNow;
  Object.defineProperty(globalThis.performance, 'memory', {
    configurable: true,
    get: () => ({ usedJSHeapSize: fakeHeapBytes })
  });
  globalThis.PerformanceObserver = class MockPerformanceObserver {
    static supportedEntryTypes = ['long-animation-frame'];
    constructor(cb) { capturedCallback = cb; }
    observe(opts) { capturedObserveOpts = opts; }
    disconnect() {}
  };

  try {
    setPerfMonitorEnabled(true);
    resetPerfMonitor();
    perfState.lastGameState = 'PLAYING';
    perfState.roundStartTime = 5000;

    const ok = initLoafObserver(true);
    assert.equal(ok, true, 'initLoafObserver should succeed with mocked PerformanceObserver');
    assert.deepEqual(capturedObserveOpts, { type: 'long-animation-frame', buffered: false });

    // Wpis poniżej 50ms ma zostać zignorowany
    capturedCallback({ getEntries: () => [{ duration: 35, startTime: 9000, renderStart: 9020, styleAndLayoutStart: 9030, blockingDuration: 0, scripts: [] }] });
    assert.equal(perfState.loafCount, 0, 'LoAF entries < 50ms must be ignored');

    // Emitujemy 12 wpisów (>=50ms) aby zweryfikować limit TOP 10 i sortowanie skryptów TOP 2
    for (let i = 1; i <= 12; i++) {
      const dur = i === 12 ? 120 : 50 + i * 3;
      capturedCallback({
        getEntries: () => [{
          startTime: 10000 + i * 100,
          duration: dur,
          blockingDuration: dur - 50,
          renderStart: 10000 + i * 100 + 60,
          styleAndLayoutStart: 10000 + i * 100 + 95,
          scripts: [
            { sourceURL: 'http://localhost:8000/js/tiny.js?v=1', sourceFunctionName: 'tinyFn', invoker: 'setTimeout', invokerType: 'classic-script', duration: 4, forcedStyleAndLayoutDuration: 0 },
            { sourceURL: 'http://localhost:8000/js/arenas/arena4/renderer.js?v=v703', sourceFunctionName: 'drawPlanetoid', invoker: 'FrameRequestCallback', invokerType: 'user-callback', duration: 42.5, forcedStyleAndLayoutDuration: 8.2 },
            { sourceURL: 'http://localhost:8000/js/player/renderer.js?v=v703', sourceFunctionName: 'drawPlayer', invoker: 'FrameRequestCallback', invokerType: 'user-callback', duration: 19.3, forcedStyleAndLayoutDuration: 1.5 }
          ]
        }]
      });
    }

    assert.equal(perfState.loafCount, 12, 'loafCount should record all 12 entries');
    assert.equal(perfState.loafEntries.length, 10, 'loafEntries must be capped at TOP 10');
    const heaviest = [...perfState.loafEntries].sort((a, b) => b.duration - a.duration)[0];
    assert.equal(heaviest.duration, 120);
    assert.equal(heaviest.workMs, 60);
    assert.equal(heaviest.renderGapMs, 35);
    assert.equal(heaviest.styleAndLayoutMs, 25);
    assert.equal(heaviest.blockingDuration, 70);
    assert.equal(heaviest.scripts.length, 2, 'Only TOP 2 heaviest scripts should be kept');
    assert.equal(heaviest.scripts[0].sourceFile, 'renderer.js', 'sourceURL must be shortened to filename');

    // Symulacja wzrostu sterty i nagłego spadku GC (-4.0 MB) w klatce ze ścinką
    beginFrame(fakeNow);
    endFrame();
    // 14 dodatkowych klatek => frameCount === 15 (próbka bazowa sterty przed GC)
    for (let i = 0; i < 14; i++) {
      fakeNow += 16;
      fakeHeapBytes += 0.35 * 1048576;
      beginFrame(fakeNow);
      endFrame();
    }
    const peakBeforeGc = fakeHeapBytes;
    fakeHeapBytes = peakBeforeGc - 4.0 * 1048576;
    fakeNow += 95;
    beginFrame(fakeNow);
    endFrame();

    assert.ok(perfState.memorySupported, 'memorySupported should be true with mocked performance.memory');
    assert.ok(perfState.gcCount >= 1, `Expected gcCount >= 1, got ${perfState.gcCount}`);
    assert.ok(perfState.gcTotalFreedMB >= 3.9, `Expected freed MB >= 3.9, got ${perfState.gcTotalFreedMB}`);

    const report = generatePerfReportText();
    assert.ok(report.includes('Pamięć JS (Chrome): Heap'), 'Report must include Chrome heap summary');
    assert.ok(report.includes('Wykryte GC: 1 (zwolniono 4.0 MB)'), 'Report must include GC count and freed MB');
    assert.ok(report.includes('[GC? -4.0MB]'), 'Spike line must include [GC? -4.0MB] tag when GC drop coincides with spike');
    assert.ok(report.includes('LONG ANIMATION FRAMES (LoAF — TOP 10 NAJCIĘŻSZYCH):'), 'Report must include LoAF section header');
    assert.ok(report.includes('work=60ms, rAF=35ms, styleLayout=25ms, blocking=70ms'), 'LoAF entry must print phase breakdown with rAF label');
    assert.ok(report.includes('renderer.js:drawPlanetoid (42.5ms, forcedLayout=8.2ms)'), 'LoAF entry must print top script details');
    assert.ok(report.includes('renderer.js:drawPlayer (19.3ms, forcedLayout=1.5ms)'), 'LoAF entry must print second script details');

    setPerfMonitorEnabled(false);
  } finally {
    globalThis.performance.now = origPerfNow;
    if (origObserver === undefined) {
      delete globalThis.PerformanceObserver;
    } else {
      globalThis.PerformanceObserver = origObserver;
    }
    if (origMemoryDesc) {
      Object.defineProperty(globalThis.performance, 'memory', origMemoryDesc);
    } else {
      delete globalThis.performance.memory;
    }
  }
});

test('8. Graceful fallback without PerformanceObserver/performance.memory and clean reset()', () => {
  const origObserver = globalThis.PerformanceObserver;
  const origMemoryDesc = Object.getOwnPropertyDescriptor(globalThis.performance, 'memory');
  delete globalThis.PerformanceObserver;
  delete globalThis.performance.memory;

  try {
    setPerfMonitorEnabled(true);
    const ok = initLoafObserver(true);
    assert.equal(ok, false, 'initLoafObserver must return false without PerformanceObserver');
    assert.equal(perfState.loafSupported, false);

    resetPerfMonitor();
    assert.equal(perfState.totalSpikesAll, 0);
    assert.equal(perfState.histogramTotalFrames, 0);
    assert.equal(perfState.loafCount, 0);
    assert.equal(perfState.loafEntries.length, 0);
    assert.equal(perfState.gcCount, 0);
    assert.equal(perfState.gcTotalFreedMB, 0);
    assert.equal(perfState.spikes.length, 0);
    assert.equal(perfState.maxDeltaMs, 0);
    assert.equal(perfState.totalSpikeTimeMs, 0);
    assert.equal(perfState.sessionP99Ms, 0);

    // Próba pomiaru klatki bez performance.memory nie rzuca wyjątku
    beginFrame(20000);
    endFrame();
    const report = generatePerfReportText();
    assert.ok(report.includes('Pamięć JS (Chrome): N/A (nieobsługiwane w tej przeglądarce)'), 'Fallback memory message required');
    assert.ok(report.includes('LoAF: nieobsługiwane w tej przeglądarce'), 'Fallback LoAF message required');

    setPerfMonitorEnabled(false);
  } finally {
    if (origObserver !== undefined) globalThis.PerformanceObserver = origObserver;
    if (origMemoryDesc) Object.defineProperty(globalThis.performance, 'memory', origMemoryDesc);
  }
});

test('9. Frame N-1 true self-stall attribution, PrevFrame fallback, and frozen performance.memory detection', () => {
  const origPerfNow = globalThis.performance.now;
  const origMemoryDesc = Object.getOwnPropertyDescriptor(globalThis.performance, 'memory');
  let fakeNow = 10000;
  const frozenBytes = Math.round(124.9 * 1048576);

  globalThis.performance.now = () => fakeNow;
  Object.defineProperty(globalThis.performance, 'memory', {
    configurable: true,
    get: () => ({ usedJSHeapSize: frozenBytes })
  });
  Object.assign(globalThis.window, {
    activeArenaId: 'ARENA_4',
    GAME_STATE: { current: 'PLAYING' },
    camera: { x: -448, y: 245, zoom: 0.122 },
    player: { x: 1400, y: 900, hp: 100 },
    syncDevPerfButtonUI: _noop,
    getArena4PerfTelemetry,
    getActiveBots: () => []
  });

  try {
    setPerfMonitorEnabled(true);
    resetPerfMonitor();
    perfState.lastGameState = 'PLAYING';
    perfState.roundStartTime = 5000;

    // 105 lekkich klatek po 16ms ze zamrożonym usedJSHeapSize (124.9 MB)
    beginFrame(fakeNow);
    endFrame(2.0);
    for (let i = 0; i < 105; i++) {
      fakeNow += 16;
      beginFrame(fakeNow);
      beginSection('update');
      fakeNow += 1.5;
      endSection('update');
      beginSection('bg');
      fakeNow += 0.5;
      endSection('bg');
      endFrame(2.0);
    }

    // Klatka N-1: normalna delta (16ms), ale sama w sobie trwa 115ms (update=110ms, bg=5ms)
    fakeNow += 16;
    beginFrame(fakeNow);
    beginSection('update');
    fakeNow += 110;
    endSection('update');
    beginSection('bg');
    fakeNow += 5;
    endSection('bg');
    endFrame(115);

    // Klatka N: duża delta (115ms), ale sama jest lekka (2.5ms)
    fakeNow += 115;
    beginFrame(fakeNow);
    beginSection('update');
    fakeNow += 2.0;
    endSection('update');
    beginSection('bg');
    fakeNow += 0.5;
    endSection('bg');
    endFrame(2.5);

    assert.equal(perfState.spikes.length, 1, 'Self-stall N-1 and subsequent delta N must merge into 1 spike entry');
    const sp = perfState.spikes[0];
    assert.equal(sp.selfStall, true, 'Merged spike must preserve N-1 selfStall entry');
    assert.ok(sp.timings.updateMs >= 109, `Expected true N-1 updateMs ~110ms, got ${sp.timings.updateMs}`);
    assert.ok(sp.execTotalMs >= 114, `Expected true N-1 execTotalMs ~115ms, got ${sp.execTotalMs}`);
    assert.ok(sp.loopTotalMs >= 114, `Expected true N-1 loopTotalMs ~115ms, got ${sp.loopTotalMs}`);

    // Oddzielne zdarzenie (>600ms później): lekka klatka N-1 (3.0ms), duża delta przed klatką N (88ms)
    fakeNow += 16;
    beginFrame(fakeNow);
    beginSection('update');
    fakeNow += 2.2;
    endSection('update');
    beginSection('bg');
    fakeNow += 0.8;
    endSection('bg');
    endFrame(3.0);

    fakeNow += 800;
    beginFrame(fakeNow);
    beginSection('update');
    fakeNow += 1.5;
    endSection('update');
    endFrame(1.8);

    const report = generatePerfReportText();
    assert.ok(report.includes('LoopTotal: 115ms'), 'Report must display LoopTotal for N-1 self-stall');
    assert.ok(report.includes('PrevFrame: total=3.0ms, js=3.0ms'), 'Light delta spike must include PrevFrame summary');
    assert.ok(
      report.includes('Pamięć JS (Chrome): 124.9 MB (wartość zamrożona przez przeglądarkę — brak precyzyjnej telemetrii GC)'),
      'Frozen performance.memory must be reported honestly instead of ~0.00 MB/s'
    );
    assert.ok(!report.includes('Alokacje ~0.00 MB/s'), 'Frozen memory must not print misleading ~0.00 MB/s');

    setPerfMonitorEnabled(false);
  } finally {
    globalThis.performance.now = origPerfNow;
    if (origMemoryDesc) Object.defineProperty(globalThis.performance, 'memory', origMemoryDesc);
    else delete globalThis.performance.memory;
  }
});

test('10. ARENA_4 3D river micro-gravel: 0 stroke(), 0 foreground dust, rock-synced t-speed, tight lane, zoom 0.40 & 0.122 clean render', () => {
  resetArena4(42);
  resetPlasmaFx();
  const bgStats = getBeltBackgroundStats();
  assert.equal(bgStats.dustPerspective3D, true);
  assert.equal(bgStats.flatHorizontalDust, false);
  assert.equal(bgStats.dustStrokeCalls, 0);
  assert.equal(bgStats.dustForegroundCount, 0);
  assert.equal(bgStats.maxDustStreakPx, 0, `Zero dust streaks allowed (got ${bgStats.maxDustStreakPx})`);
  assert.ok(bgStats.dustMaxLane <= 0.65, `Dust lane must stay tightly inside rock river (got ${bgStats.dustMaxLane})`);
  assert.ok(
    bgStats.maxDustTSpeed <= bgStats.maxRockTSpeed * 1.25 && bgStats.minDustTSpeed >= bgStats.minRockTSpeed * 0.85,
    `Dust t-speed [${bgStats.minDustTSpeed.toFixed(4)}..${bgStats.maxDustTSpeed.toFixed(4)}] must match rock river [${bgStats.minRockTSpeed.toFixed(4)}..${bgStats.maxRockTSpeed.toFixed(4)}]`
  );

  for (const zoom of [0.40, 0.122]) {
    const camX = zoom < 0.2 ? -448 : 2500;
    const camY = zoom < 0.2 ? 245 : 1200;
    const cam = { x: camX, y: camY, zoom, viewWidth: 892 / zoom, viewHeight: 412 / zoom };
    const spy = createAuditCtx(1115, 515);
    drawArena4Background(spy.ctx, cam);
    drawArena4Foreground(spy.ctx, cam);
    assert.equal(spy.maxShadowBlur, 0, `zoom=${zoom}: shadowBlur must remain 0`);
    assert.equal(spy.gradientCalls, 0, `zoom=${zoom}: 0 gradients in draw()`);
    assert.equal(spy.filterUsed, false, `zoom=${zoom}: 0 ctx.filter in draw()`);
    assert.equal(spy.nanCount, 0, `zoom=${zoom}: 0 NaN args in draw()`);
  }

  // Dedicated dust pass audit: strictly 0 stroke() calls, 0 foreground ops, <= 12 batched fill() calls, muted rock tones
  const recordDustPass = (drawFn, w, h, camX, camY, zoom) => {
    let strokeCalls = 0;
    let fillCalls = 0;
    let gradientCalls = 0;
    let maxShadowBlur = 0;
    let filterUsed = false;
    let nanCount = 0;
    let maxAlpha = 0;
    const colorsUsed = new Set();
    let _sb = 0;
    let _flt = 'none';
    const chk = (a) => { for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) nanCount++; };
    const ctx = {
      globalAlpha: 1,
      fillStyle: '#000',
      strokeStyle: '#000',
      lineWidth: 1,
      lineCap: 'butt',
      get shadowBlur() { return _sb; },
      set shadowBlur(v) { _sb = v; if (v > maxShadowBlur) maxShadowBlur = v; },
      get filter() { return _flt; },
      set filter(v) { _flt = v; if (v && v !== 'none') filterUsed = true; },
      beginPath() {},
      closePath() {},
      rect(...a) { chk(a); },
      fillRect(...a) { chk(a); fillCalls++; },
      moveTo(...a) { chk(a); },
      lineTo(...a) { chk(a); },
      fill() { fillCalls++; colorsUsed.add(String(this.fillStyle).toLowerCase()); if (this.globalAlpha > maxAlpha) maxAlpha = this.globalAlpha; },
      stroke() { strokeCalls++; },
      createLinearGradient() { gradientCalls++; return { addColorStop() {} }; },
      createRadialGradient() { gradientCalls++; return { addColorStop() {} }; }
    };
    drawFn(ctx, w, h, camX, camY, zoom);
    return { strokeCalls, fillCalls, totalBatches: strokeCalls + fillCalls, gradientCalls, maxShadowBlur, filterUsed, nanCount, maxAlpha, colorsUsed };
  };

  for (const zoom of [0.40, 0.122]) {
    const bgRes = recordDustPass(drawBackgroundSpaceDust, 892, 412, 3200, 1800, zoom);
    const fgRes = recordDustPass(drawForegroundSpaceDust, 892, 412, 3200, 1800, zoom);

    assert.equal(bgRes.strokeCalls, 0, `bg zoom=${zoom}: ZERO stroke() calls allowed for micro-gravel`);
    assert.equal(bgRes.gradientCalls, 0, `bg zoom=${zoom}: 0 gradients`);
    assert.equal(bgRes.maxShadowBlur, 0, `bg zoom=${zoom}: 0 shadowBlur`);
    assert.equal(bgRes.filterUsed, false, `bg zoom=${zoom}: 0 ctx.filter`);
    assert.equal(bgRes.nanCount, 0, `bg zoom=${zoom}: 0 NaN`);
    assert.ok(bgRes.totalBatches > 0 && bgRes.totalBatches <= 12, `bg zoom=${zoom}: expected <= 12 batched fill calls, got ${bgRes.totalBatches}`);
    assert.ok(bgRes.maxAlpha <= 0.34, `bg zoom=${zoom}: dust alpha must stay subtle <= 0.34 (got ${bgRes.maxAlpha})`);
    assert.equal(bgRes.colorsUsed.has('#cbd5e1'), false, `bg zoom=${zoom}: bright white #cbd5e1 must be removed`);
    assert.equal(bgRes.colorsUsed.has('#7dd3fc'), false, `bg zoom=${zoom}: neon cyan #7dd3fc must be removed`);

    assert.equal(fgRes.fillCalls, 0, `fg zoom=${zoom}: foreground dust must draw 0 fills (behind planetoids only)`);
    assert.equal(fgRes.strokeCalls, 0, `fg zoom=${zoom}: foreground dust must draw 0 strokes`);
    assert.equal(fgRes.nanCount, 0, `fg zoom=${zoom}: 0 NaN`);
  }

  // Depth attenuation check across the 3D river projection
  const out = { x: 0, y: 0, t: 0, u: 0, scale: 0, dirX: 0, dirY: 0, screenSpeed: 0, parallax: 0 };
  let nearScale = 0, nearSpd = 0, nearN = 0;
  let farScale = 0, farSpd = 0, farN = 0;
  for (let i = 0; i < SPACE_DUST_COUNT; i++) {
    computeSpaceDustScreenPos(i, 1280, 720, out, 3800, 2200, 0.40);
    if (out.t < 0.25) { nearScale += out.scale; nearSpd += out.screenSpeed; nearN++; }
    else if (out.t > 0.65) { farScale += out.scale; farSpd += out.screenSpeed; farN++; }
  }
  assert.ok(farScale / farN < (nearScale / nearN) * 0.45, 'Far river gravel must be smaller than near river gravel');
  assert.ok(farSpd / farN < (nearSpd / nearN) * 0.35, 'Far river gravel must move slower on screen than near river gravel');
});

test('11. River dust & mist stay locked to rock belt envelope across P-01 top, P-01 turret, and orbital panorama (1115x515)', () => {
  resetArena4(42);
  const bgStats = getBeltBackgroundStats();
  assert.equal(bgStats.tailBakedStaticDots, 0, 'Static baked dots in _tailCanvas must be removed so nothing drifts off-river');
  assert.equal(bgStats.tailSpineAlignedToRocks, true, 'Tail mist spine must match rock spine formula 1:1');

  const W = 1115;
  const H = 515;
  const cameras = [
    { name: 'P01_TOP',    cx: 1400, cy: 280,  zoom: 0.44 },
    { name: 'P01_CLAMP0', cx: 1400, cy: H / (2 * 0.44), zoom: 0.44 },
    { name: 'P01_TURRET', cx: 1400, cy: 960,  zoom: 0.44 },
    { name: 'PANORAMA',   cx: 3206, cy: 1930, zoom: 0.122 }
  ];
  const rock = {};
  const dust = {};
  const tailRect = {};
  const BELT_PERSP_K = 3.2;
  const BELT_VP_NORM_X = 0.88;
  const BELT_VP_NORM_Y = 0.14;
  const BELT_NEAR_NORM_X = -0.06;
  const BELT_NEAR_NORM_Y = 0.94;
  const BELT_CURVE_AMP_RATIO = 0.068;
  const BELT_PERP_X = 0.28;
  const BELT_PERP_Y = 0.96;

  for (const c of cameras) {
    // 1. Every dust crumb must stay strictly inside the real rock envelope & <= 65% of max rock perpDist at the same t
    let minRockT = 1;
    let maxRockT = 0;
    for (let j = 0; j < BELT_DEPTH_ROCK_COUNT; j++) {
      computeBeltRockScreenState(j, W, H, c.cx, c.cy, rock, c.zoom);
      if (rock.t < minRockT) minRockT = rock.t;
      if (rock.t > maxRockT) maxRockT = rock.t;
    }

    for (let i = 0; i < SPACE_DUST_COUNT; i++) {
      computeSpaceDustScreenPos(i, W, H, dust, c.cx, c.cy, c.zoom);
      assert.ok(dust.t >= minRockT && dust.t <= maxRockT,
        `${c.name}: dust #${i} t=${dust.t.toFixed(3)} escapes rock t-range [${minRockT.toFixed(3)}..${maxRockT.toFixed(3)}]`);
      let maxRockPerp = 0;
      let envMinY = Infinity;
      let envMaxY = -Infinity;
      for (let j = 0; j < BELT_DEPTH_ROCK_COUNT; j++) {
        computeBeltRockScreenState(j, W, H, c.cx, c.cy, rock, c.zoom);
        if (Math.abs(rock.t - dust.t) <= 0.12) {
          if (rock.perpDist > maxRockPerp) maxRockPerp = rock.perpDist;
          if (rock.y < envMinY) envMinY = rock.y;
          if (rock.y > envMaxY) envMaxY = rock.y;
        }
      }
      assert.ok(maxRockPerp > 0, `${c.name}: expected rocks near dust #${i} t=${dust.t.toFixed(3)}`);
      assert.ok(dust.perpDist <= maxRockPerp * 0.65,
        `${c.name}: dust #${i} perpDist ${dust.perpDist.toFixed(1)} exceeds 65% of rock width (${maxRockPerp.toFixed(1)})`);
      assert.ok(dust.y >= envMinY - 12 && dust.y <= envMaxY + 12,
        `${c.name}: dust #${i} y=${dust.y.toFixed(1)} escapes rock y-band [${envMinY.toFixed(1)}..${envMaxY.toFixed(1)}]`);
    }

    // 2. Tail mist backdrop must track the actual rock spine closely (<= 35px drift, down from 219px!)
    computeTailBackdropRect(W, H, c.cx, c.cy, c.zoom, tailRect);
    for (const targetT of [0.10, 0.25, 0.50, 0.75, 0.90]) {
      let bestIdx = 0;
      let bestDt = 9;
      for (let j = 0; j < BELT_DEPTH_ROCK_COUNT; j++) {
        computeBeltRockScreenState(j, W, H, c.cx, c.cy, rock, c.zoom);
        if (Math.abs(rock.t - targetT) < bestDt) { bestDt = Math.abs(rock.t - targetT); bestIdx = j; }
      }
      computeBeltRockScreenState(bestIdx, W, H, c.cx, c.cy, rock, c.zoom);
      const u = (1 - rock.t) / (1 + BELT_PERSP_K * rock.t);
      const curve = Math.sin(u * Math.PI) * BELT_CURVE_AMP_RATIO;
      const bx = BELT_VP_NORM_X + (BELT_NEAR_NORM_X - BELT_VP_NORM_X) * u + BELT_PERP_X * curve;
      const by = BELT_VP_NORM_Y + (BELT_NEAR_NORM_Y - BELT_VP_NORM_Y) * u + BELT_PERP_Y * curve;
      const tailX = tailRect.x + bx * tailRect.w;
      const tailY = tailRect.y + by * tailRect.h;
      const driftX = Math.abs(tailX - rock.spineX);
      const driftY = Math.abs(tailY - rock.spineY);
      assert.ok(driftX <= 35 && driftY <= 35,
        `${c.name} t=${rock.t.toFixed(2)}: tail mist drifted (${driftX.toFixed(1)}, ${driftY.toFixed(1)}) px from rock spine`);
    }
  }
});

test('12. Planetoid wakes, spin debris & drifting asteroid tails align to 3D river flow with muted palette and batched 60 FPS draws', () => {
  resetArena4(42);
  resetDriftingAsteroids(42);
  for (let f = 0; f < 60; f++) {
    stepBeltBackground(f / 60);
  }
  const angDiffDeg = (a, b) => {
    let d = a - b;
    while (d > 180) d -= 360;
    while (d < -180) d += 360;
    return Math.abs(d);
  };
  const allowedMuted = new Set(['#6b7c93', '#5a687d', '#78716c', '#4a5668', '#3f4a5c', '#57534e']);
  const cameras = [
    { name: '1115x515_P01_TOP',    w: 1115, h: 515, cx: 1400, cy: 280,  zoom: 0.44 },
    { name: '1115x515_P01_TURRET', w: 1115, h: 515, cx: 1400, cy: 960,  zoom: 0.44 },
    { name: '1115x515_PANORAMA',   w: 1115, h: 515, cx: 3206, cy: 1930, zoom: 0.122 },
    { name: '1280x720_P01_TOP',    w: 1280, h: 720, cx: 1400, cy: 280,  zoom: 0.44 },
    { name: '1280x720_PANORAMA',   w: 1280, h: 720, cx: 3800, cy: 2200, zoom: 0.122 }
  ];
  const dust = {};
  const flow = {};

  for (const c of cameras) {
    syncPlanetoidRiverFlow(c.w, c.h, c.cx, c.cy, c.zoom);
    let lastM = null;
    let maxWakeAlpha = 0;
    let wakeDrawCalls = 0;
    let wakeStrokeColors = [];
    let wakeFillColors = [];
    let nanCount = 0;
    let maxShadowBlur = 0;
    let gradCalls = 0;
    const segs = [];
    const wakeCtx = {
      globalAlpha: 1, strokeStyle: '#000', fillStyle: '#000', lineWidth: 1,
      get shadowBlur() { return 0; }, set shadowBlur(v) { if (v > maxShadowBlur) maxShadowBlur = v; },
      beginPath() { lastM = null; },
      moveTo(x, y) { if (!Number.isFinite(x) || !Number.isFinite(y)) nanCount++; lastM = { x, y }; },
      lineTo(x, y) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) nanCount++;
        if (lastM) {
          segs.push({ x0: lastM.x, y0: lastM.y, x1: x, y1: y, ang: Math.atan2(lastM.y - y, lastM.x - x) * 180 / Math.PI, a: this.globalAlpha });
          lastM = { x, y };
        }
      },
      closePath() {},
      stroke() { wakeDrawCalls++; wakeStrokeColors.push(String(this.strokeStyle).toLowerCase()); if (this.globalAlpha > maxWakeAlpha) maxWakeAlpha = this.globalAlpha; },
      fill() { wakeDrawCalls++; wakeFillColors.push(String(this.fillStyle).toLowerCase()); if (this.globalAlpha > maxWakeAlpha) maxWakeAlpha = this.globalAlpha; },
      fillRect(x, y, w, h) {
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) nanCount++;
        wakeDrawCalls++; wakeFillColors.push(String(this.fillStyle).toLowerCase());
        if (this.globalAlpha > maxWakeAlpha) maxWakeAlpha = this.globalAlpha;
      },
      createLinearGradient() { gradCalls++; return { addColorStop() {} }; },
      createRadialGradient() { gradCalls++; return { addColorStop() {} }; }
    };
    drawPlanetoidFlightWakes(wakeCtx);
    assert.equal(nanCount, 0, `${c.name}: 0 NaN in wakes`);
    assert.equal(maxShadowBlur, 0, `${c.name}: 0 shadowBlur in wakes`);
    assert.equal(gradCalls, 0, `${c.name}: 0 gradients in wakes`);
    assert.ok(maxWakeAlpha > 0 && maxWakeAlpha <= 0.26, `${c.name}: wake maxAlpha=${maxWakeAlpha} must stay in (0..0.26]`);
    assert.ok(wakeDrawCalls > 0 && wakeDrawCalls <= 60, `${c.name}: wakes must be batched (calls=${wakeDrawCalls})`);
    for (const col of [...wakeStrokeColors, ...wakeFillColors]) {
      assert.ok(allowedMuted.has(col), `${c.name}: wake color ${col} must belong to muted river stone palette (no white/cyan)`);
    }

    const wispSegs = segs.filter((s) => s.a <= 0.16 && s.ang > -90 && s.ang < 30);
    const camLeft = c.cx - c.w / (2 * c.zoom);
    const camTop = c.cy - c.h / (2 * c.zoom);
    for (let pIdx = 0; pIdx < planetoidStates.length; pIdx++) {
      const ps = planetoidStates[pIdx];
      const sx = (ps.cx - camLeft) * c.zoom;
      const sy = (ps.cy - camTop) * c.zoom;
      if (sx < -400 || sx > c.w + 400 || sy < -400 || sy > c.h + 400) continue;
      const pSegs = wispSegs.filter((s) => Math.sqrt((s.x0 - ps.cx) ** 2 + (s.y0 - ps.cy) ** 2) < ps.radius + 500);
      assert.ok(pSegs.length > 0, `${c.name} ${ps.def.code}: expected dust wisp segments`);
      const wakeAng = pSegs[0].ang;
      let bestD = Infinity;
      let riverAng = wakeAng;
      for (let i = 0; i < SPACE_DUST_COUNT; i++) {
        computeSpaceDustScreenPos(i, c.w, c.h, dust, c.cx, c.cy, c.zoom);
        const dd = (dust.x - sx) ** 2 + (dust.y - sy) ** 2;
        if (dd < bestD) { bestD = dd; riverAng = Math.atan2(dust.dirY, dust.dirX) * 180 / Math.PI; }
      }
      const err = angDiffDeg(wakeAng, riverAng);
      assert.ok(err <= 12, `${c.name} ${ps.def.code}: wake ${wakeAng.toFixed(1)} deg drifted ${err.toFixed(1)} deg from river ${riverAng.toFixed(1)} deg`);
      if (c.name.includes('P01_TOP') && ps.def.code === 'P-01') {
        assert.ok(wakeAng <= -30, `${c.name} P-01: wake must angle steeply into upper-right VP, not flat ~-16 deg (got ${wakeAng.toFixed(1)} deg)`);
      }
    }

    // Spin debris & drifting asteroid tail alignment audit
    let spinMaxAlpha = 0;
    const spinCtx = {
      globalAlpha: 1, fillStyle: '#000',
      fillRect() {
        assert.ok(allowedMuted.has(String(this.fillStyle).toLowerCase()), `spinDebris color ${this.fillStyle} must use muted river palette`);
        if (this.globalAlpha > spinMaxAlpha) spinMaxAlpha = this.globalAlpha;
      }
    };
    drawSpinDebris(spinCtx);
    assert.ok(spinMaxAlpha <= 0.26, `${c.name}: spinDebris maxAlpha=${spinMaxAlpha} must be <= 0.26`);

    let tailLast = null;
    const tailSegs = [];
    let tailStrokes = 0;
    const driftCtx = {
      globalAlpha: 1, strokeStyle: '#000', fillStyle: '#000', lineWidth: 1,
      beginPath() { tailLast = null; },
      moveTo(x, y) { tailLast = { x, y }; },
      lineTo(x, y) {
        if (tailLast) tailSegs.push({ x0: tailLast.x, y0: tailLast.y, ang: Math.atan2(y - tailLast.y, x - tailLast.x) * 180 / Math.PI, a: this.globalAlpha });
        tailLast = { x, y };
      },
      closePath() {},
      stroke() {
        if (this.globalAlpha <= 0.16 && String(this.strokeStyle).toLowerCase() === '#5a687d') {
          tailStrokes++;
        }
      },
      fill() {}, fillRect() {}
    };
    drawDriftingAsteroids(driftCtx, 1.0);
    assert.ok(tailStrokes > 0 && tailStrokes <= 2, `${c.name}: drifting asteroid tails must be batched in <= 2 strokes (got ${tailStrokes})`);
    for (const seg of tailSegs) {
      if (seg.a > 0.16) continue;
      let nearest = driftingAsteroids[0];
      let best = Infinity;
      for (const r of driftingAsteroids) {
        if (!r.active) continue;
        const dd = (r.x - seg.x0) ** 2 + (r.y - seg.y0) ** 2;
        if (dd < best) { best = dd; nearest = r; }
      }
      computeRiverFlowDirection(nearest.x, nearest.y, c.w, c.h, c.cx, c.cy, c.zoom, flow);
      const expected = Math.atan2(flow.dy, flow.dx) * 180 / Math.PI;
      assert.ok(angDiffDeg(seg.ang, expected) <= 1.0, `${c.name}: drifting tail ${seg.ang.toFixed(1)} deg != river flow ${expected.toFixed(1)} deg`);
    }
  }
});

console.log(`\nALL ${passed} TESTS PASSED`);
