// =========================================================================
// TEST: ARENA 4 - P-03 OGIEN POWIERZCHNIOWY (ROZLEWANIE NA BOKI + SCIEKANIE)
// Weryfikuje:
// 1. Plynny rozrost spreadWidth (~34 -> ~86 px) i 1-krokowe rozlewanie ognia
//    wzdluz rzeczywistej krawedzi kolizji (bez wiszenia w pustce i <= MAX_SURFACE_FIRES).
// 2. Sciekanie plonacych kropel z sufitu (worldNy > 0.25) i sciany bocznej
//    (|worldNx| > 0.50), uwzgledniajace aktualny obrot planetoidy, uderzenie
//    w dolna podloge i podpalenie wroga stojacego na dole.
// 3. Brak kapania z plaskiej podlogi (worldNy <= -0.55), trafienie wroga przez
//    spadajaca krople w locie (ochrona sojusznika) i limit kaskady dripGen <= 2.
// 4. Budzet 60 FPS (0 shadowBlur, 0 gradientow w draw, 0 ctx.filter, 0 NaN,
//    0 clipCalls w warstwie ognia/kropel, reuzycie sprite'ow 64x64) i pelny reset.
// =========================================================================

import assert from 'node:assert/strict';
import {
  MAX_SURFACE_FIRES,
  MAX_DRIP_DROPS,
  SURFACE_FIRE_MIN_SPACING,
  SURFACE_FIRE_BASE_WIDTH,
  SURFACE_FIRE_MAX_WIDTH,
  DRIP_MAX_GEN,
  surfaceFireFxStats,
  orbitalPlasmaSurfaceFires,
  orbitalPlasmaFireDrips,
  spawnPlasmaSurfaceFire,
  spawnPlasmaFireDrip,
  resetPlasmaSurfaceFireFx
} from '../js/arenas/arena4/plasmaSurfaceFireFx.js';
import {
  ensurePlasmaGlowSprites,
  resetPlasmaGlowSpritesForTest,
  updatePlasmaBoreFx,
  resetPlasmaBoreFx,
  drawPlasmaBoreSplashRays,
  plasmaBoreFxStats,
  orbitalPlasmaBoreSparks
} from '../js/arenas/arena4/plasmaBoreFx.js';

let passed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`[PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`[FAIL] ${name}`);
    throw err;
  }
}

function makeMockPlanetoid(id, cx, cy, rectDefs) {
  const platforms = rectDefs.map((r) => {
    const pts = [
      { localX: r.x, localY: r.y, x: cx + r.x, y: cy + r.y },
      { localX: r.x + r.w, localY: r.y, x: cx + r.x + r.w, y: cy + r.y },
      { localX: r.x + r.w, localY: r.y + r.h, x: cx + r.x + r.w, y: cy + r.y + r.h },
      { localX: r.x, localY: r.y + r.h, x: cx + r.x, y: cy + r.y + r.h }
    ];
    return {
      planetoidId: id,
      solid: true,
      isWall: false,
      isClosedPolygon: true,
      polygon: pts,
      _polyBounds: { minX: cx + r.x, maxX: cx + r.x + r.w, minY: cy + r.y, maxY: cy + r.y + r.h }
    };
  });
  return { id, cx, cy, angle: 0, cos: 1, sin: 0, platforms };
}

function rotateMockPlanetoid(ps, angle) {
  ps.angle = angle;
  ps.cos = Math.cos(angle);
  ps.sin = Math.sin(angle);
  for (const plat of ps.platforms) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const pt of plat.polygon) {
      pt.x = ps.cx + pt.localX * ps.cos - pt.localY * ps.sin;
      pt.y = ps.cy + pt.localX * ps.sin + pt.localY * ps.cos;
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
    plat._polyBounds = { minX, maxX, minY, maxY };
  }
}

function makeAuditCtx() {
  let clipCalls = 0;
  let gradientCalls = 0;
  let maxShadowBlur = 0;
  let filterUsed = false;
  let nanCount = 0;
  let drawImageCalls = 0;
  let fillCalls = 0;
  let _sb = 0;
  let _flt = 'none';
  const fillColors = new Set();
  const chk = (a) => {
    for (let i = 0; i < a.length; i++) {
      if (typeof a[i] === 'number' && !Number.isFinite(a[i])) nanCount++;
    }
  };
  let _fs = '#000';
  const ctx = {
    canvas: { width: 844, height: 390 },
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    get fillStyle() { return _fs; },
    set fillStyle(v) { _fs = v; },
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    get shadowBlur() { return _sb; },
    set shadowBlur(v) { _sb = v; if (v > maxShadowBlur) maxShadowBlur = v; },
    get filter() { return _flt; },
    set filter(v) { _flt = v; if (v && v !== 'none') filterUsed = true; },
    save() {}, restore() {},
    translate(...a) { chk(a); }, rotate(...a) { chk(a); },
    beginPath() {}, closePath() {},
    moveTo(...a) { chk(a); }, lineTo(...a) { chk(a); },
    arc(...a) { chk(a); },
    fill() { fillCalls++; if (typeof _fs === 'string') fillColors.add(_fs.toLowerCase()); },
    stroke() {},
    clip() { clipCalls++; },
    drawImage(_img, ...a) { chk(a); drawImageCalls++; },
    createLinearGradient() { gradientCalls++; return { addColorStop() {} }; },
    createRadialGradient() { gradientCalls++; return { addColorStop() {} }; }
  };
  return {
    ctx,
    stats() {
      return { clipCalls, gradientCalls, maxShadowBlur, filterUsed, nanCount, drawImageCalls, fillCalls, fillColors };
    }
  };
}

function mockIgnite(target, attacker, frames, opts = {}) {
  target.burnTimer = Math.max(target.burnTimer || 0, frames);
  target.burnIntensity = Math.max(target.burnIntensity || 0, opts.intensity || 0.65);
  target.burnAttacker = attacker || target.burnAttacker;
}

function mockHostile(tgt, owner, ownerTeam) {
  if (!tgt || tgt.isDead) return false;
  if (owner && tgt === owner) return false;
  if (ownerTeam && tgt.team && tgt.team === ownerTeam) return false;
  return true;
}

// -------------------------------------------------------------------------
// 1. Rozlewanie na boki wzdluz rzeczywistej krawedzi + zakaz wiszenia w pustce
// -------------------------------------------------------------------------
test('1. Lateral spread grows spreadWidth, spawns 1-step side fires on long edges, and never floats past short ledges', () => {
  resetPlasmaBoreFx();
  assert.ok(MAX_SURFACE_FIRES >= 32 && MAX_SURFACE_FIRES <= 36);
  assert.ok(SURFACE_FIRE_MIN_SPACING >= 48 && SURFACE_FIRE_MIN_SPACING <= 56);
  assert.equal(MAX_DRIP_DROPS, 32);

  // Dluga plaska krawedz (400 px) oraz krotka polke (40 px)
  const ps = makeMockPlanetoid('TEST_ROCK', 2000, 1500, [
    { x: -200, y: 0, w: 400, h: 60 },
    { x: 500, y: 0, w: 40, h: 40 }
  ]);
  const op = { name: 'OP', team: 'ORANGE', isDead: false };

  // A. Dluga krawedz -> rozrost spreadWidth i dokładnie 2 boczne ogniska (spreadGen = 1)
  assert.equal(spawnPlasmaSurfaceFire(ps, 2000, 1500, 0, -1, op, 'ORANGE', 30, false), true);
  const rootFire = orbitalPlasmaSurfaceFires.find((f) => f.active);
  assert.equal(rootFire.spreadWidth, SURFACE_FIRE_BASE_WIDTH);

  for (let f = 0; f < 65; f++) {
    updatePlasmaBoreFx(1 / 60, [ps], [], mockIgnite, mockHostile);
  }
  assert.ok(rootFire.spreadWidth >= SURFACE_FIRE_MAX_WIDTH - 2,
    `Expected spreadWidth to grow near ${SURFACE_FIRE_MAX_WIDTH}px, got ${rootFire.spreadWidth.toFixed(1)}px`);
  const activeLong = orbitalPlasmaSurfaceFires.filter((f) => f.active);
  assert.equal(activeLong.length, 3, `Expected root + 2 lateral spread fires on 400px edge (got ${activeLong.length})`);
  assert.ok(surfaceFireFxStats.totalSpreads >= 2);
  for (const af of activeLong) {
    assert.ok(af.worldX >= 1800 && af.worldX <= 2200, `Spread fire must stay within polygon edge X bounds (got ${af.worldX})`);
    assert.ok(Math.abs(af.worldY - 1500) < 2, 'Spread fire must stay strictly on top collision edge');
  }
  // Czekamy dluzej -> spreadGen=1 nie rozlewa sie dalej w nieskonczonosc
  for (let f = 0; f < 90; f++) {
    updatePlasmaBoreFx(1 / 60, [ps], [], mockIgnite, mockHostile);
  }
  assert.equal(orbitalPlasmaSurfaceFires.filter((f) => f.active).length, 3,
    'spreadGen=1 fires must NOT recursively spread into an infinite chain');

  // B. Krotka polke (40 px) -> ZERO bocznych ognisk wiszacych w pustce
  resetPlasmaBoreFx();
  assert.equal(spawnPlasmaSurfaceFire(ps, 2520, 1500, 0, -1, op, 'ORANGE', 30, false), true);
  for (let f = 0; f < 90; f++) {
    updatePlasmaBoreFx(1 / 60, [ps], [], mockIgnite, mockHostile);
  }
  assert.equal(orbitalPlasmaSurfaceFires.filter((f) => f.active).length, 1,
    'Short 40px ledge must NOT spawn lateral fires floating in empty space');
});

// -------------------------------------------------------------------------
// 2. Sciekanie kropel z sufitu/sciany -> podpalenie dolnej podlogi i wroga na niej
//    + dynamiczny obrot planetoidy zmieniajacy klasyfikacje sciana -> podloga
// -------------------------------------------------------------------------
test('2. Ceiling and side-wall fires drip downward, ignite cave floor below, burn enemy on floor, and respect planetoid rotation', () => {
  resetPlasmaBoreFx();
  // Komora jaskini: sufit y=-160 (dolna krawedz y=-120, normalna (0, +1)), podloga y=+40 (normalna (0, -1))
  const cave = makeMockPlanetoid('CAVE', 3000, 2000, [
    { x: -240, y: -160, w: 480, h: 40 },
    { x: -240, y: 40, w: 480, h: 40 }
  ]);
  const op = { name: 'OP', team: 'ORANGE', isDead: false };
  const floorEnemy = {
    name: 'FLOOR_BOT', team: 'CYAN', isDead: false, isBot: true, hp: 100, w: 24, h: 70,
    x: 3000 - 12, y: 2040 - 70, vx: 0, vy: 0
  };
  const ally = {
    name: 'ALLY', team: 'ORANGE', isDead: false, isBot: true, hp: 100, w: 24, h: 70,
    x: 3000 - 12, y: 2040 - 70, vx: 0, vy: 0
  };

  // Zapalamy ogien na suficie (worldNy = +1 > 0.25)
  assert.equal(spawnPlasmaSurfaceFire(cave, 3000, 1880, 0, 1, op, 'ORANGE', 30, true), true);
  let sawFallingDrip = false;
  let floorFire = null;

  for (let f = 0; f < 180; f++) {
    updatePlasmaBoreFx(1 / 60, [cave], [op, floorEnemy, ally], mockIgnite, mockHostile);
    if (surfaceFireFxStats.activeDrips > 0) sawFallingDrip = true;
    const hitFloor = orbitalPlasmaSurfaceFires.find((x) => x.active && x.worldNy <= -0.55);
    if (hitFloor) {
      floorFire = hitFloor;
      break;
    }
  }

  assert.equal(sawFallingDrip, true, 'Ceiling fire (worldNy=+1) must spawn falling flame drips');
  assert.ok(surfaceFireFxStats.totalDripsSpawned >= 1);
  assert.ok(floorFire, 'Falling drip must hit cave floor below and ignite a new floor fire');
  assert.ok(Math.abs(floorFire.worldY - 2040) < 4, `Floor fire must sit exactly on lower collision edge (y=${floorFire.worldY.toFixed(1)})`);
  assert.ok(surfaceFireFxStats.totalDripIgnitions >= 1);

  // Kolejne kilka klatek: ogien na podlodze podpala wroga (i nie rusza sojusznika)
  for (let f = 0; f < 15; f++) {
    updatePlasmaBoreFx(1 / 60, [cave], [op, floorEnemy, ally], mockIgnite, mockHostile);
  }
  assert.ok(floorEnemy.burnTimer > 0 && floorEnemy.burnAttacker === op,
    'Floor fire ignited by drip must burn hostile enemy standing on lower floor');
  assert.ok(!ally.burnTimer, 'Floor fire must NOT ignite friendly ally');

  // B. Sciana boczna + obrot planetoidy zmieniajacy sciane w plaska podloge
  resetPlasmaBoreFx();
  const wallRock = makeMockPlanetoid('WALL_ROCK', 2500, 1600, [
    { x: -30, y: -120, w: 60, h: 240 }
  ]);
  // Prawa sciana: localNx = +1, localNy = 0 -> w kacie 0 to sciana boczna (kapie!)
  spawnPlasmaSurfaceFire(wallRock, 2530, 1580, 1, 0, op, 'ORANGE', 28, false);
  for (let f = 0; f < 90; f++) {
    updatePlasmaBoreFx(1 / 60, [wallRock], [], mockIgnite, mockHostile);
  }
  assert.ok(surfaceFireFxStats.totalDripsSpawned >= 1, 'Side-wall fire (|worldNx|=1) must drip downward');

  // Obracamy o -PI/2 -> lokalna normalna (+1, 0) wskazuje teraz (0, -1), czyli staje sie PLASKA PODLOGA!
  rotateMockPlanetoid(wallRock, -Math.PI * 0.5);
  // Czyscimy aktywne krople i zliczamy nowe
  for (const d of orbitalPlasmaFireDrips) d.active = false;
  const dripsBeforeFloorRot = surfaceFireFxStats.totalDripsSpawned;
  for (let f = 0; f < 180; f++) {
    updatePlasmaBoreFx(1 / 60, [wallRock], [], mockIgnite, mockHostile);
  }
  assert.equal(surfaceFireFxStats.totalDripsSpawned, dripsBeforeFloorRot,
    'Once rotated so its outward normal faces UP (worldNy <= -0.55), surface must STOP dripping');
});

// -------------------------------------------------------------------------
// 3. Brak kapania z plaskiej podlogi, trafienie wroga w locie i limit dripGen <= 2
// -------------------------------------------------------------------------
test('3. Flat floor never drips, mid-air drip ignites enemy (FF-safe), and cascade respects DRIP_MAX_GEN', () => {
  resetPlasmaBoreFx();
  const floorOnly = makeMockPlanetoid('FLOOR_ONLY', 1000, 1000, [
    { x: -200, y: 0, w: 400, h: 60 }
  ]);
  const op = { name: 'OP', team: 'ORANGE', isDead: false };

  // Plaska podloga (worldNy = -1) NIE kapie nawet po 4 sekundach
  spawnPlasmaSurfaceFire(floorOnly, 1000, 1000, 0, -1, op, 'ORANGE', 30, false);
  for (let f = 0; f < 240; f++) {
    updatePlasmaBoreFx(1 / 60, [floorOnly], [], mockIgnite, mockHostile);
  }
  assert.equal(surfaceFireFxStats.totalDripsSpawned, 0, 'Flat floor fire (worldNy <= -0.55) must NEVER drip');
  assert.equal(surfaceFireFxStats.activeDrips, 0);

  // Limit kaskady dripGen: proba wygenerowania kropli z gen > DRIP_MAX_GEN musi byc odrzucona
  assert.equal(spawnPlasmaFireDrip(1000, 800, 0, 1, DRIP_MAX_GEN + 1, op, 'ORANGE'), false);

  // Spadajaca kropla trafia wroga w locie i znika z iskrami (sojusznik ignorowany)
  resetPlasmaBoreFx();
  const ally = { name: 'ALLY_MID', team: 'ORANGE', isDead: false, hp: 100, w: 24, h: 70, x: 988, y: 510 };
  const enemy = { name: 'ENEMY_MID', team: 'CYAN', isDead: false, hp: 100, w: 24, h: 70, x: 988, y: 560 };
  assert.equal(spawnPlasmaFireDrip(1000, 480, 0, 1, 0, op, 'ORANGE'), true);
  for (let f = 0; f < 45; f++) {
    updatePlasmaBoreFx(1 / 60, [], [op, ally, enemy], mockIgnite, mockHostile);
    if (enemy.burnTimer > 0) break;
  }
  assert.ok(!ally.burnTimer, 'Mid-air falling drip must NOT ignite friendly ally');
  assert.ok(enemy.burnTimer > 0 && enemy.burnAttacker === op, 'Mid-air falling drip must ignite enemy');
  assert.equal(surfaceFireFxStats.activeDrips, 0, 'Drip must deactivate immediately after igniting enemy');
  assert.ok(orbitalPlasmaBoreSparks.some((s) => s.active), 'Drip hit must emit splash sparks');
});

// -------------------------------------------------------------------------
// 4. Budzet 60 FPS (pre-baked 64x64 sprite'y, 0 shadowBlur/grad/filter/clip/NaN) + reset
// -------------------------------------------------------------------------
test('4. 60 FPS render budget with active fires & falling drips + full reset to zero', () => {
  const prevDoc = globalThis.document;
  let createdCanvases = 0;
  let bakeGrads = 0;
  globalThis.document = {
    createElement(tag) {
      if (tag !== 'canvas') return null;
      createdCanvases++;
      return {
        width: 0, height: 0,
        getContext(t) {
          if (t !== '2d') return null;
          return {
            fillStyle: '#000', clearRect() {}, fillRect() {},
            createRadialGradient() { bakeGrads++; return { addColorStop() {} }; }
          };
        }
      };
    }
  };
  try {
    resetPlasmaGlowSpritesForTest();
    resetPlasmaBoreFx();
    assert.equal(ensurePlasmaGlowSprites(), true);
    assert.equal(createdCanvases, 2);
    assert.equal(bakeGrads, 2);

    const op = { name: 'OP', team: 'ORANGE', isDead: false };
    const ps = makeMockPlanetoid('P', 1500, 1200, [{ x: -200, y: 0, w: 400, h: 40 }]);
    spawnPlasmaSurfaceFire(ps, 1500, 1240, 0, 1, op, 'ORANGE', 32, true);
    spawnPlasmaFireDrip(1500, 1248, 0, 1, 0, op, 'ORANGE');
    updatePlasmaBoreFx(1 / 60, [ps], [], mockIgnite, mockHostile);

    for (let k = 0; k < 3; k++) {
      const spy = makeAuditCtx();
      drawPlasmaBoreSplashRays(spy.ctx, [], 2.0 + k * 0.016);
      const st = spy.stats();
      assert.equal(st.clipCalls, 0, 'World-space fires & drips must emit 0 clipCalls');
      assert.equal(st.gradientCalls, 0, 'ZERO gradients allowed in draw()');
      assert.equal(st.maxShadowBlur, 0, 'ZERO shadowBlur allowed in draw()');
      assert.equal(st.filterUsed, false, 'ZERO ctx.filter allowed in draw()');
      assert.equal(st.nanCount, 0, 'ZERO NaN allowed in draw()');
      assert.ok(st.drawImageCalls >= 3, `Expected pre-baked sprite drawImage calls for fires + drips (got ${st.drawImageCalls})`);
      assert.ok(st.fillColors.has('#f97316') && st.fillColors.has('#fef08a'), 'Must render vibrant orange/yellow flame & drip cores');
    }
    assert.equal(createdCanvases, 2, 'draw() must NEVER allocate new canvases');
    assert.equal(bakeGrads, 2, 'draw() must NEVER re-create gradients');

    resetPlasmaBoreFx();
    assert.equal(plasmaBoreFxStats.activeSurfaceFires, 0);
    assert.equal(plasmaBoreFxStats.activeDrips, 0);
    assert.equal(surfaceFireFxStats.activeSurfaceFires, 0);
    assert.equal(surfaceFireFxStats.activeDrips, 0);
    assert.equal(orbitalPlasmaSurfaceFires.filter((f) => f.active).length, 0);
    assert.equal(orbitalPlasmaFireDrips.filter((d) => d.active).length, 0);
    resetPlasmaSurfaceFireFx();
  } finally {
    resetPlasmaGlowSpritesForTest();
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});

console.log(`\nALL P-03 SURFACE FIRE SPREAD & DRIP TESTS PASSED (${passed}/4).`);
