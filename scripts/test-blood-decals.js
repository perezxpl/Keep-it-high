// =========================================================================
// TEST-BLOOD-DECALS.JS - ORGANICZNE PLAMY KRWI, CLAMPING, ZACIEKI I GPU
// Weryfikuje brak plam w pustym AABB ARENA_1, dopasowanie kata do krawedzi,
// wycinkowe przycinanie do urwisk/platform (0 px wystawania, 0 ctx.clip),
// pionowe zacieki na scianach, sprzatanie po isCover i rygor mobilnego GPU.
// =========================================================================

import assert from 'assert';

function makeOffscreenMockCtx() {
  return {
    fillStyle: '#000',
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    fill() {}
  };
}

if (typeof globalThis.window === 'undefined') {
  globalThis.window = {
    innerWidth: 1113,
    innerHeight: 513,
    devicePixelRatio: 1,
    location: { search: '' },
    addEventListener: () => {},
    removeEventListener: () => {}
  };
}
if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    getElementById: () => null,
    querySelector: () => null,
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => makeOffscreenMockCtx()
    }),
    addEventListener: () => {}
  };
}
if (typeof globalThis.performance === 'undefined') {
  globalThis.performance = { now: () => Date.now() };
}
if (typeof globalThis.Image === 'undefined') {
  globalThis.Image = class { constructor() { this.complete = false; this.naturalWidth = 0; this.naturalHeight = 0; } };
}

const { CONFIG } = await import('../js/config.js');
const { camera } = await import('../js/camera.js');
const { ARENA_1_MOUNTAINS, ARENA_1_COVERS } = await import('../js/arenas/arena1/layout.js');
const { resetArena1 } = await import('../js/arenas/arena1/state.js');
const {
  bloodDecals,
  getBloodDecalAtlasInfo,
  findBloodSegmentHit,
  addBloodDecal,
  updateBloodDecals,
  drawBloodDecals
} = await import('../js/world/bloodDecals.js');

CONFIG.GORE_ENABLED = true;

function makeGpuSpyCtx() {
  let _shadowBlur = 0;
  let _filter = 'none';
  let _gco = 'source-over';
  const spy = {
    save: 0,
    restore: 0,
    clip: 0,
    ellipse: 0,
    createPattern: 0,
    createLinearGradient: 0,
    createRadialGradient: 0,
    shadowBlurWrites: 0,
    filterWrites: 0,
    gcoChanges: 0,
    drawImage9: [],
    fillRects: 0
  };
  const ctx = {
    canvas: { width: 1113, height: 513, clientWidth: 1113, clientHeight: 513 },
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    globalAlpha: 1,
    get shadowBlur() { return _shadowBlur; },
    set shadowBlur(v) { _shadowBlur = v; if (v !== 0) spy.shadowBlurWrites++; },
    get filter() { return _filter; },
    set filter(v) { _filter = v; if (v && v !== 'none') spy.filterWrites++; },
    get globalCompositeOperation() { return _gco; },
    set globalCompositeOperation(v) { _gco = v; if (v !== 'source-over') spy.gcoChanges++; },
    save() { spy.save++; },
    restore() { spy.restore++; },
    translate() {},
    rotate() {},
    scale() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    ellipse() { spy.ellipse++; },
    fillRect() { spy.fillRects++; },
    fill() {},
    stroke() {},
    drawImage(...args) {
      if (args.length === 9) {
        const [img, sx, sy, sw, sh, dx, dy, dw, dh] = args;
        spy.drawImage9.push({ sx, sy, sw, sh, dx, dy, dw, dh, imgW: img.width, imgH: img.height });
      }
    },
    clip() { spy.clip++; },
    createPattern() { spy.createPattern++; return {}; },
    createLinearGradient() { spy.createLinearGradient++; return { addColorStop() {} }; },
    createRadialGradient() { spy.createRadialGradient++; return { addColorStop() {} }; }
  };
  return { ctx, spy };
}

console.log('--- TEST 1: Skosna gora ARENA_1 (brak plam w pustym AABB + kat zgodny z krawedzia + wariant 0..5) ---');
bloodDecals.length = 0;
const northWest = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_north_peak_west');
assert.ok(northWest, 'Brak a1_north_peak_west');

// Wewnatrz AABB gory (minX=111, minY=630), ale wysoko w powietrzu nad skosnym zboczem y~855:
const airHit = findBloodSegmentHit(160, 700, 160, 725, 3960, [northWest], []);
assert.strictEqual(airHit, null, 'Kropla w pustym AABB nad skosna gora NIE moze utworzyc plamy w powietrzu');

// Przeciecie pierwszej skosnej krawedzi grzbietu (111, 878) -> (192, 840):
const p0 = northWest.surfacePoints[0];
const p1 = northWest.surfacePoints[1];
const expectedAngle = Math.atan2(p1.y - p0.y, p1.x - p0.x);
const midX = (p0.x + p1.x) * 0.5;
const midY = (p0.y + p1.y) * 0.5;
const slopeHit = findBloodSegmentHit(midX, midY - 12, midX, midY + 12, 3960, [northWest], []);
assert.ok(slopeHit, 'Kropla przecinajaca skosna krawedz poligonu musi zostac wykryta');
const slopeDecal = addBloodDecal(slopeHit.x, slopeHit.y, 1.0, 0, northWest, slopeHit);
assert.ok(slopeDecal, 'Powinna powstac plama na skosnym zboczu');
assert.ok(Math.abs(slopeDecal.angle - expectedAngle) < 0.05, `Kat plamy (${slopeDecal.angle.toFixed(3)}) odbiega od kata krawedzi (${expectedAngle.toFixed(3)})`);
assert.ok(slopeDecal.variant >= 0 && slopeDecal.variant <= 5, `Wariant organiczny poza 0..5: ${slopeDecal.variant}`);

console.log('--- TEST 2: Clamping do krawedzi platformy (trafienie 3 px od konca -> 0 px wystawania) ---');
bloodDecals.length = 0;
const testPlat = { id: 'plat_edge', x: 500, y: 400, w: 120, h: 24, solid: true };
const edgeHit = findBloodSegmentHit(617, 385, 617, 412, 1200, [testPlat], []);
assert.ok(edgeHit, 'Trafienie 3 px od konca platformy musi zostac wykryte');
const edgeDecal = addBloodDecal(edgeHit.x, edgeHit.y, 1.4, 0, testPlat, edgeHit);
assert.ok(edgeDecal, 'Powinna powstac przycieta plama przy krawedzi');
assert.ok(
  edgeDecal.x + edgeDecal.lenRight <= testPlat.x + testPlat.w + 0.01,
  `Plama nie moze wystawac za prawa krawedz platformy (${(edgeDecal.x + edgeDecal.lenRight).toFixed(2)} > ${testPlat.x + testPlat.w})`
);
assert.ok(
  edgeDecal.x - edgeDecal.lenLeft >= testPlat.x - 0.01,
  'Plama nie moze wystawac za lewa krawedz platformy'
);

console.log('--- TEST 3: Sciana boczna + pionowe zacieki grawitacyjne ---');
const wallBlock = { id: 'wall_blk', x: 800, y: 300, w: 60, h: 120, solid: true };
const wallHit = findBloodSegmentHit(788, 340, 810, 340, 1200, [wallBlock], []);
assert.ok(wallHit && wallHit.nx === -1, 'Kropla lecaca w prawo w bok bloku musi trafic lewa sciane (nx=-1)');
const wallDecal = addBloodDecal(wallHit.x, wallHit.y, 1.0, 4, wallBlock, wallHit);
assert.ok(wallDecal && Array.isArray(wallDecal.drips) && wallDecal.drips.length >= 1, 'Plama na pionowej scianie musi miec zacieki grawitacyjne');
const initDripLen = wallDecal.drips[0].curLen;
for (let f = 0; f < 30; f++) updateBloodDecals();
assert.ok(wallDecal.drips[0].curLen > initDripLen, 'Zacieki grawitacyjne musza plynnie wydluzac sie w czasie');

console.log('--- TEST 4: Zniszczona oslona isCover natychmiast usuwa powiazane plamy ---');
bloodDecals.length = 0;
resetArena1();
const cover = ARENA_1_COVERS[0];
const coverHit = findBloodSegmentHit(cover.x + 25, cover.y - 10, cover.x + 25, cover.y + 10, 3960, [cover], []);
assert.ok(coverHit, 'Trafienie w oslone isCover musi zostac wykryte');
const coverDecal = addBloodDecal(coverHit.x, coverHit.y, 1.0, 0, cover, coverHit);
assert.strictEqual(coverDecal.coverRef, cover, 'Plama na isCover musi przechowywac referencje coverRef');
assert.strictEqual(bloodDecals.length, 1);
cover.hp = 0;
cover.intact = false;
cover.solid = false;
updateBloodDecals();
assert.strictEqual(bloodDecals.length, 0, 'Po zniszczeniu oslony isCover powiazane plamy musza natychmiast zniknac');
resetArena1();

console.log('--- TEST 5: Atlas organiczny (6 wariantow) + pelny rygor mobilnego GPU ---');
const atlasInfo = getBloodDecalAtlasInfo();
assert.strictEqual(atlasInfo.variants, 6, 'Atlas musi miec 6 organicznych wariantow');
assert.strictEqual(atlasInfo.ready, true, 'Offscreen atlas musi byc gotowy');

bloodDecals.length = 0;
addBloodDecal(edgeHit.x, edgeHit.y, 1.2, 0, testPlat, edgeHit);
addBloodDecal(wallHit.x, wallHit.y, 1.1, 4, wallBlock, wallHit);
camera.x = 300;
camera.y = 150;
camera.zoom = 1.0;
camera.viewWidth = 1200;
camera.viewHeight = 700;

const gpuSpy = makeGpuSpyCtx();
drawBloodDecals(gpuSpy.ctx);
assert.strictEqual(gpuSpy.spy.save, gpuSpy.spy.restore, `Niezbalansowane save/restore: ${gpuSpy.spy.save} vs ${gpuSpy.spy.restore}`);
assert.strictEqual(gpuSpy.spy.ellipse, 0, 'Glowny ksztalt plam z atlasu NIE moze uzywac ctx.ellipse()');
assert.strictEqual(gpuSpy.spy.clip, 0, 'Zakaz ctx.clip() przy renderowaniu plam krwi');
assert.strictEqual(gpuSpy.spy.createPattern, 0, 'Zakaz ctx.createPattern()');
assert.strictEqual(gpuSpy.spy.createLinearGradient, 0, 'Zakaz ctx.createLinearGradient()');
assert.strictEqual(gpuSpy.spy.createRadialGradient, 0, 'Zakaz ctx.createRadialGradient()');
assert.strictEqual(gpuSpy.spy.shadowBlurWrites, 0, 'Zakaz shadowBlur');
assert.strictEqual(gpuSpy.spy.filterWrites, 0, 'Zakaz filter');
assert.strictEqual(gpuSpy.spy.gcoChanges, 0, 'Zakaz zmian globalCompositeOperation');
assert.strictEqual(gpuSpy.spy.drawImage9.length, 2, 'Kazda z 2 plam musi byc narysowana 9-arg wycinkiem drawImage z atlasu');
for (const call of gpuSpy.spy.drawImage9) {
  assert.ok(call.sx >= 0 && call.sw > 0 && call.sx + call.sw <= call.imgW + 0.01, `Niepoprawny wycinek sx=${call.sx}, sw=${call.sw}`);
}
assert.ok(gpuSpy.spy.fillRects >= 1, 'Zacieki grawitacyjne na scianie musza zostac narysowane');
bloodDecals.length = 0;

console.log('[OK] test-blood-decals: skosne poligony ARENA_1, wycinkowy clamping bez clip(), zacieki, isCover i rygor GPU zaliczone.');
