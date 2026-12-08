import assert from 'node:assert/strict';

globalThis.window = {
  innerWidth: 1280,
  innerHeight: 720,
  devicePixelRatio: 1,
  activeArenaId: 'ARENA_1',
  addEventListener: () => {},
  removeEventListener: () => {}
};

globalThis.Image = class MockImage {
  constructor() {
    this.complete = true;
    this.naturalWidth = 512;
    this.naturalHeight = 704;
    this.width = 512;
    this.height = 704;
  }
};

globalThis.document = {
  createElement: (tag) => {
    if (tag === 'canvas') {
      const grad = { addColorStop: () => {} };
      return {
        width: 128,
        height: 128,
        getContext: () => ({
          fillStyle: '',
          createRadialGradient: () => grad,
          createLinearGradient: () => grad,
          beginPath: () => {},
          ellipse: () => {},
          fill: () => {},
          drawImage: () => {}
        })
      };
    }
    return {};
  }
};

const {
  ARENA_1_MOUNTAINS,
  ARENA_1_COVERS,
  ARENA_1_WATERFALL,
  ARENA_1_CONFIG
} = await import('../js/arenas/arena1/layout.js');
const {
  ARENA_BARREL_SPAWNS,
  BARREL_CONFIG,
  hazardsState,
  createBarrelInstance,
  getPolygonBarrelSurfaceY
} = await import('../js/hazards/state.js');
const {
  initHazardsForArena,
  updateHazards,
  damageBarrel,
  detonateBarrel
} = await import('../js/hazards/logic.js');
const { drawHazards } = await import('../js/hazards/renderer.js');
const { setActiveArena } = await import('../js/arenas/index.js');
const { getSegmentAABBHitT } = await import('../js/weapons/flamethrower/state.js');
const { pointInPolygon } = await import('../js/obstacles/polygonCollision.js');

setActiveArena('ARENA_1');
initHazardsForArena('ARENA_1', 3960);

// ---------------------------------------------------------------------------
// 1. Poprawnosc rozmieszczenia 100% beczek na ARENA_1
// ---------------------------------------------------------------------------
const barrels = hazardsState.barrels;
assert.ok(barrels.length >= 6 && barrels.length <= 9, `Expected 6..9 barrels on ARENA_1, got ${barrels.length}`);

const coveredMountains = new Set();
const presetList = ARENA_BARREL_SPAWNS['arena-1'];
assert.strictEqual(barrels.length, presetList.length, 'All tactical ARENA_1 barrel presets must spawn');

for (let i = 0; i < barrels.length; i++) {
  const b = barrels[i];
  const preset = presetList[i];
  const mtn = ARENA_1_MOUNTAINS.find((m) => m.id === preset.mountainId);
  assert.ok(mtn, `Mountain ${preset.mountainId} must exist for ${b.id}`);
  coveredMountains.add(mtn.id);

  const leftX = b.x;
  const midX = b.x + b.w * 0.5;
  const rightX = b.x + b.w;
  const feetY = b.y + b.h;

  const yL = getPolygonBarrelSurfaceY(mtn.polygon, leftX, feetY - 12);
  const yM = getPolygonBarrelSurfaceY(mtn.polygon, midX, feetY - 12);
  const yR = getPolygonBarrelSurfaceY(mtn.polygon, rightX, feetY - 12);

  assert.ok(Number.isFinite(yL) && Number.isFinite(yM) && Number.isFinite(yR), `${b.id}: both bottom corners must be supported on ${mtn.id}`);
  const refSurface = Math.max(yL, yM, yR);
  assert.ok(
    Math.abs(feetY - refSurface) <= 4,
    `${b.id}: feetY=${feetY} deviates > 4px from real polygon surface ${refSurface.toFixed(1)}`
  );
  // Srodek korpusu nie moze byc zakopany w skale
  assert.strictEqual(pointInPolygon(midX, b.y + b.h * 0.5, mtn.polygon), false, `${b.id}: barrel center must not be buried inside rock`);

  // Zero nakladania z glazami ARENA_1_COVERS (min 28px odstepu)
  for (const cov of ARENA_1_COVERS) {
    const overlap = (b.x + b.w + 28 > cov.x && b.x - 28 < cov.x + cov.w && b.y + b.h + 28 > cov.y && b.y - 28 < cov.y + cov.h);
    assert.strictEqual(overlap, false, `${b.id}: too close to cover ${cov.id}`);
  }

  // Zero nakladania z wodospadem Wschodniego Klifu
  const wfOverlap = (b.x + b.w + 28 > ARENA_1_WATERFALL.x && b.x - 28 < ARENA_1_WATERFALL.x + ARENA_1_WATERFALL.w && b.y + b.h > ARENA_1_WATERFALL.topY - 40);
  assert.strictEqual(wfOverlap, false, `${b.id}: too close to East Cliff waterfall`);

  // Zero nakladania ze spawnami graczy/botow (min 60px)
  for (const sp of ARENA_1_CONFIG.spawns) {
    const dist = Math.hypot(sp.x - midX, (sp.y + 70) - feetY);
    assert.ok(dist >= 60, `${b.id}: too close to spawn ${sp.label} (dist=${dist.toFixed(1)}px)`);
  }
}

assert.ok(coveredMountains.size >= 6, `Barrels must be distributed across >= 6 mountains, got ${coveredMountains.size}`);

// Symulacja 30 klatek stabilnosci: zadna beczka (w tym na Dolnej Gorze Korzeni i Masywie SE przy Y~3100) nie moze wybuchnac ani spasc
for (let f = 0; f < 30; f++) {
  updateHazards(1 / 60, [], 3960);
}
assert.strictEqual(hazardsState.barrels.length, presetList.length, 'All 8 Arena 1 barrels must remain intact and stable after 30 frames (no false Y>2400 abyss kill)');

// ---------------------------------------------------------------------------
// 2. Fizyka poligonowa beczki upuszczonej nad skosnym zboczem (w gornym AABB gory!)
// ---------------------------------------------------------------------------
const northWest = ARENA_1_MOUNTAINS.find((m) => m.id === 'a1_north_peak_west');
const dropX = 238; // nad lagodnym zachodnim zboczem (edge 1: y ~ 834), podczas gdy gorne AABB gory to y ~ 630!
const expectedPolyY = getPolygonBarrelSurfaceY(northWest.polygon, dropX, 550);
assert.ok(expectedPolyY > northWest.y + 150, `Test point must be well below mountain AABB top (${northWest.y} vs ${expectedPolyY})`);

const dropBarrel = createBarrelInstance({
  id: 'test_polygon_drop_barrel',
  type: 'EXPLOSIVE',
  x: dropX - BARREL_CONFIG.WIDTH * 0.5,
  y: northWest.y - 20
});
dropBarrel.onGround = false;
hazardsState.barrels.push(dropBarrel);

for (let f = 0; f < 90; f++) {
  updateHazards(1 / 60, [], 3960);
}
assert.strictEqual(dropBarrel.isDead, false, 'Dropped barrel on gentle polygon slope must survive landing');
const landedFeetY = dropBarrel.y + dropBarrel.h;
assert.ok(
  landedFeetY > northWest.y + 120,
  `Dropped barrel must fall past mountain AABB top (${northWest.y}) down to real polygon edge (${expectedPolyY.toFixed(1)}), got feetY=${landedFeetY.toFixed(1)}`
);
const finalPolyY = getPolygonBarrelSurfaceY(northWest.polygon, dropBarrel.x + dropBarrel.w * 0.5, landedFeetY - 20);
assert.ok(
  Math.abs(landedFeetY - finalPolyY) <= 6,
  `Dropped barrel must rest on real polygon edge (feetY=${landedFeetY.toFixed(1)}, polyY=${finalPolyY.toFixed(1)})`
);

// ---------------------------------------------------------------------------
// 3. Hitbox 1:1 i anti-tunneling (SNIPER 78 px/f) + czysta dezaktywacja kolizji po wybuchu
// ---------------------------------------------------------------------------
const targetBarrel = hazardsState.barrels[0];
const bCx = targetBarrel.x + targetBarrel.w * 0.5;
const bCy = targetBarrel.y + targetBarrel.h * 0.5;

// Szybki pocisk SNIPER (78 px/f) przelatujacy przez srodek beczki w 1 klatce
const sniperHitT = getSegmentAABBHitT(
  bCx - 39, bCy,
  bCx + 39, bCy,
  targetBarrel.x, targetBarrel.y, targetBarrel.x + targetBarrel.w, targetBarrel.y + targetBarrel.h
);
assert.ok(sniperHitT !== null && sniperHitT >= 0 && sniperHitT <= 1, 'SNIPER 78 px/f must hit barrel via continuous segment test');

// Pocisk przelatujacy 8 px obok widocznej krawedzi beczki NIE moze trafic
const missTop = getSegmentAABBHitT(
  bCx - 39, targetBarrel.y - 8,
  bCx + 39, targetBarrel.y - 8,
  targetBarrel.x, targetBarrel.y, targetBarrel.x + targetBarrel.w, targetBarrel.y + targetBarrel.h
);
const missRight = getSegmentAABBHitT(
  targetBarrel.x + targetBarrel.w + 8, bCy - 39,
  targetBarrel.x + targetBarrel.w + 8, bCy + 39,
  targetBarrel.x, targetBarrel.y, targetBarrel.x + targetBarrel.w, targetBarrel.y + targetBarrel.h
);
assert.strictEqual(missTop, null, 'Bullet 8px above barrel must miss');
assert.strictEqual(missRight, null, 'Bullet 8px right of barrel must miss');

// Zniszczenie beczki natychmiast usuwa kolizje i zeruje _standingOnBarrel u postaci
const standingDummy = { x: targetBarrel.x, y: targetBarrel.y - 70, w: 24, h: 70, hp: 100, onGround: true, _standingOnBarrel: targetBarrel };
damageBarrel(targetBarrel, 100, null, 78, 0);
detonateBarrel(targetBarrel, [standingDummy], 3960);
assert.strictEqual(targetBarrel.isDead, true, 'Detonated barrel must be marked isDead');
assert.strictEqual(hazardsState.barrels.includes(targetBarrel), false, 'Detonated barrel must be removed from active collision list');
assert.strictEqual(standingDummy._standingOnBarrel, null, 'Standing combatant reference must be cleared immediately on detonation');

// ---------------------------------------------------------------------------
// 4. Rygor mobilnego GPU podczas renderu beczek na ARENA_1
// ---------------------------------------------------------------------------
function makeGpuSpyCtx() {
  const counts = {
    save: 0, restore: 0, clip: 0, createPattern: 0,
    createLinearGradient: 0, createRadialGradient: 0,
    shadowBlurGt0: 0, filterSet: 0, nonSourceOverGCO: 0, drawCalls: 0
  };
  let _sb = 0, _f = 'none', _gco = 'source-over';
  const ctx = {
    canvas: { width: 1280, height: 720, clientWidth: 1280, clientHeight: 720 },
    globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, shadowColor: 'transparent',
    get shadowBlur() { return _sb; },
    set shadowBlur(v) { _sb = v; if (v > 0) counts.shadowBlurGt0++; },
    get filter() { return _f; },
    set filter(v) { _f = v; if (v && v !== 'none') counts.filterSet++; },
    get globalCompositeOperation() { return _gco; },
    set globalCompositeOperation(v) { _gco = v; if (v && v !== 'source-over') counts.nonSourceOverGCO++; },
    save: () => { counts.save++; },
    restore: () => { counts.restore++; },
    translate: () => {}, rotate: () => {}, scale: () => {},
    clip: () => { counts.clip++; },
    createPattern: () => { counts.createPattern++; return {}; },
    createLinearGradient: () => { counts.createLinearGradient++; return { addColorStop: () => {} }; },
    createRadialGradient: () => { counts.createRadialGradient++; return { addColorStop: () => {} }; },
    beginPath: () => {}, closePath: () => {}, moveTo: () => {}, lineTo: () => {},
    quadraticCurveTo: () => {}, arc: () => {}, ellipse: () => {},
    fill: () => { counts.drawCalls++; },
    stroke: () => { counts.drawCalls++; },
    fillRect: () => { counts.drawCalls++; },
    strokeRect: () => { counts.drawCalls++; },
    drawImage: () => { counts.drawCalls++; }
  };
  return { ctx, counts };
}

const gpuSpy = makeGpuSpyCtx();
drawHazards(gpuSpy.ctx, { x: 0, y: 0, zoom: 0.4, viewWidth: 4000, viewHeight: 4000 });
assert.strictEqual(gpuSpy.counts.save, gpuSpy.counts.restore, 'drawHazards must balance save === restore');
assert.strictEqual(
  gpuSpy.counts.clip + gpuSpy.counts.createPattern + gpuSpy.counts.createLinearGradient +
  gpuSpy.counts.createRadialGradient + gpuSpy.counts.shadowBlurGt0 + gpuSpy.counts.filterSet +
  gpuSpy.counts.nonSourceOverGCO,
  0,
  'drawHazards must use 0 forbidden mobile GPU ops'
);
assert.ok(gpuSpy.counts.drawCalls > 0, 'drawHazards must render active Arena 1 barrels');

console.log(
  `[OK] test-barrels-arena1: ${presetList.length} tactical barrels across ${coveredMountains.size} mountains, polygon drop landed at y=${landedFeetY.toFixed(1)} (poly=${finalPolyY.toFixed(1)}), SNIPER 78px/f hit + 8px miss OK, GPU audit PASS`
);
