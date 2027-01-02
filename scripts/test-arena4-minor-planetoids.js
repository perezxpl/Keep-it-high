// =========================================================================
// SCRIPTS/TEST-ARENA4-MINOR-PLANETOIDS.JS
// Weryfikacja 4 mniejszych planetoid przesiadkowych (M-01..M-04) oraz
// powiekszonych zwyklych dryfujacych skalek na ARENA_4:
// 1. Geometria, strefy zewnetrznego pierscienia, scisla wypuklosc CW,
//    zapas nad otchlania, brak kolizji z P-01..P-03 / spawnami i przeswit
//    >= 140 px od linii strzalow P-01<->P-03, P-01<->P-02, P-02<->P-03
// 2. Plik assets/arena4/minor_planetoids_sheet.webp: rozmiar, alfa,
//    narożniki alpha == 0 i niepuste srodki komorek
// 3. Pelne platformy (ladowanie, carry obrot+kolysanie bez NaN, zeskok,
//    blokowanie pociskow i dzial orbitalnych)
// 4. Powiekszone dryfujace skalki (+25-30%) + odbijanie od M-01..M-04
// 5. Budzet 60 FPS (0 shadowBlur, 0 gradientow, 0 filter, 0 Math.hypot,
//    frustum culling) i dokladnie 3 uzbrojone planetoidy P-01..P-03.
// ZERO EMOJIS.
// =========================================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

if (typeof globalThis.window === 'undefined') {
  globalThis.window = {
    innerWidth: 1280,
    innerHeight: 720,
    addEventListener() {},
    removeEventListener() {}
  };
}
if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    hidden: false,
    getElementById() { return null; },
    querySelector() { return null; },
    createElement() { return null; },
    addEventListener() {},
    removeEventListener() {}
  };
}
if (typeof globalThis.localStorage === 'undefined') {
  const _store = new Map();
  globalThis.localStorage = {
    getItem(k) { return _store.has(k) ? _store.get(k) : null; },
    setItem(k, v) { _store.set(k, String(v)); },
    removeItem(k) { _store.delete(k); }
  };
}
if (typeof globalThis.Image === 'undefined') {
  globalThis.Image = class MockImage {
    constructor() { this.complete = false; this.naturalWidth = 0; this.naturalHeight = 0; this.src = ''; }
  };
}

const {
  ARENA_4_WORLD_W,
  ARENA_4_WORLD_H,
  ARENA_4_ABYSS_DEATH_Y,
  ARENA_4_PLANETOID_DEFS,
  ARENA_4_CONFIG,
  ARENA_4_BARREL_SPAWNS,
  ARENA_4_PICKUP_SPAWNS
} = await import('../js/arenas/arena4/layout.js');
const { planetoidStates } = await import('../js/arenas/arena4/planetoidPhysics.js');
const {
  MINOR_PLANETOIDS_SPRITE_PATH,
  MINOR_PLANETOID_COUNT,
  MINOR_PLANETOID_DEFS,
  minorPlanetoidStates,
  MINOR_PLANETOID_PLATFORMS,
  minorPlanetoidPerfStats,
  resetMinorPlanetoids,
  updateMinorPlanetoids,
  raycastMinorPlanetoids,
  drawMinorPlanetoids
} = await import('../js/arenas/arena4/minorPlanetoids.js');
const {
  driftingAsteroids,
  driftingAsteroidStats,
  resetDriftingAsteroids,
  updateDriftingAsteroids
} = await import('../js/arenas/arena4/driftingAsteroids.js');
const { ARENA_4_ALL_PLATFORMS } = await import('../js/arenas/arena4/index.js');

function getPolygonSignedArea2(poly) {
  let area2 = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    area2 += (b.x - a.x) * (b.y + a.y);
  }
  return area2;
}

function isStrictlyConvex(poly) {
  const n = poly.length;
  let sign = 0;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const c = poly[(i + 2) % n];
    const cr = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cr) < 1e-4) return false;
    const s = cr > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

function segPointDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq > 0 ? ((px - x1) * dx + (py - y1) * dy) / lenSq : 0;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  return Math.sqrt((px - (x1 + t * dx)) ** 2 + (py - (y1 + t * dy)) ** 2);
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`[PASS] ${name}`);
}

// =========================================================================
// Test 1: Geometry, CW convexity, fire-line clearance >= 140px, spawns clear
// =========================================================================
test('Test 1: M-01..M-04 zones, strict CW convexity, abyss margin, fire-line clearance >= 140px, spawns clear', () => {
  resetMinorPlanetoids();
  assert.equal(MINOR_PLANETOID_COUNT, 4);
  assert.equal(MINOR_PLANETOID_DEFS.length, 4);
  assert.equal(MINOR_PLANETOID_PLATFORMS.length, 4);

  const expectedZones = [
    { code: 'M-01', xPct: [11, 14], yPct: [52, 56], r: [210, 235] },
    { code: 'M-02', xPct: [52, 56], yPct: [16, 20], r: [215, 240] },
    { code: 'M-03', xPct: [84, 88], yPct: [19, 24], r: [165, 190] },
    { code: 'M-04', xPct: [58, 62], yPct: [82, 86], r: [205, 230] }
  ];

  for (let i = 0; i < 4; i++) {
    const def = MINOR_PLANETOID_DEFS[i];
    const z = expectedZones[i];
    const xp = (def.baseX / ARENA_4_WORLD_W) * 100;
    const yp = (def.baseY / ARENA_4_WORLD_H) * 100;
    assert.equal(def.code, z.code);
    assert.ok(xp >= z.xPct[0] && xp <= z.xPct[1], `${def.code} x=${xp.toFixed(1)}% out of ${z.xPct}`);
    assert.ok(yp >= z.yPct[0] && yp <= z.yPct[1], `${def.code} y=${yp.toFixed(1)}% out of ${z.yPct}`);
    assert.ok(def.radius >= z.r[0] && def.radius <= z.r[1], `${def.code} radius=${def.radius} out of ${z.r}`);
    assert.ok(Math.abs(def.angularVelocity) >= 0.03 && Math.abs(def.angularVelocity) <= 0.06, `${def.code} spin out of range`);
    assert.ok(def.swayAmpX >= 16 && def.swayAmpX <= 26 && def.swayAmpY >= 16 && def.swayAmpY <= 26, `${def.code} sway out of range`);

    const plat = MINOR_PLANETOID_PLATFORMS[i];
    assert.equal(plat.isMinorPlanetoid, true);
    assert.equal(plat.solid, true);
    assert.equal(plat.blocksMovement, true);
    assert.equal(plat.blocksBullets, true);
    assert.equal(plat.isClosedPolygon, true);
    assert.equal(plat.isDynamicDebris, false);
    assert.equal(plat.isCoreRock, false);
    assert.equal(plat.polygon.length, 12);
    assert.ok(ARENA_4_ALL_PLATFORMS.includes(plat), `${def.code} must be in ARENA_4_ALL_PLATFORMS`);

    const localPts = plat.polygon.map((pt) => ({ x: pt.localX, y: pt.localY }));
    assert.ok(getPolygonSignedArea2(localPts) < 0, `${def.code} must have CW winding (signedArea2 < 0)`);
    assert.ok(isStrictlyConvex(localPts), `${def.code} polygon must be strictly convex`);

    // Abyss safety margin
    const maxBottom = def.baseY + def.radius + def.swayAmpY;
    assert.ok(ARENA_4_ABYSS_DEATH_Y - maxBottom >= 350, `${def.code} too close to abyss: margin=${ARENA_4_ABYSS_DEATH_Y - maxBottom}`);

    // Player, barrel, pickup spawns must not overlap minor planetoid
    const allSpawns = [
      ...ARENA_4_CONFIG.spawns,
      ...ARENA_4_BARREL_SPAWNS,
      ...ARENA_4_PICKUP_SPAWNS
    ];
    for (const sp of allSpawns) {
      const dist = Math.sqrt((sp.x - def.baseX) ** 2 + (sp.y - def.baseY) ** 2);
      assert.ok(dist > def.radius + def.swayAmpX + 50, `Spawn at (${sp.x},${sp.y}) collides with ${def.code}`);
    }
  }

  // Simulate 120 s of motion and verify zero collisions with P-01..P-03 and >= 140 px clearance from all 3 fire lines
  const pPairs = [[0, 2], [0, 1], [1, 2]];
  let minLineClearance = Infinity;
  let minPlanetGap = Infinity;
  for (let step = 0; step < 240; step++) {
    updateMinorPlanetoids(0.05, []);
    for (let i = 0; i < 4; i++) {
      const mp = minorPlanetoidStates[i];
      for (let p = 0; p < 3; p++) {
        const ps = planetoidStates[p];
        const gap = Math.sqrt((mp.cx - ps.cx) ** 2 + (mp.cy - ps.cy) ** 2) - mp.radius - ps.radius;
        if (gap < minPlanetGap) minPlanetGap = gap;
        assert.ok(gap >= 140, `${mp.code} gap to ${ps.id} too tight: ${gap.toFixed(1)}`);
      }
      for (const [aIdx, bIdx] of pPairs) {
        const a = planetoidStates[aIdx];
        const b = planetoidStates[bIdx];
        const clr = segPointDist(mp.cx, mp.cy, a.cx, a.cy, b.cx, b.cy) - mp.radius;
        if (clr < minLineClearance) minLineClearance = clr;
        assert.ok(clr >= 140, `${mp.code} intrudes on ${a.id}<->${b.id} fire corridor: ${clr.toFixed(1)}`);
      }
    }
  }
  console.log(`       minPlanetGap=${minPlanetGap.toFixed(1)}px, minFireLineClearance=${minLineClearance.toFixed(1)}px`);
});

// =========================================================================
// Test 2: WebP asset exists, RGBA alpha, transparent corners, opaque centers
// =========================================================================
test('Test 2: minor_planetoids_sheet.webp exists, 1024x1024 RGBA, corners alpha==0, centers opaque', () => {
  const fullPath = path.join(ROOT, MINOR_PLANETOIDS_SPRITE_PATH);
  assert.ok(fs.existsSync(fullPath), `Missing sprite sheet: ${MINOR_PLANETOIDS_SPRITE_PATH}`);
  const buf = fs.readFileSync(fullPath);
  const sizeKB = buf.length / 1024;
  assert.ok(sizeKB >= 15 && sizeKB <= 250, `Unexpected sheet size: ${sizeKB.toFixed(1)}KB`);
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
  const chunk = buf.toString('ascii', 12, 16);
  const hasAlpha = (chunk === 'VP8X' && (buf[20] & 0x10) !== 0) || chunk === 'VP8L';
  assert.equal(hasAlpha, true, `Sheet must have RGBA alpha channel (chunk=${chunk})`);

  // Deep pixel check when Python + Pillow is installed
  try {
    const out = execFileSync('python', ['-c', `
from PIL import Image
im = Image.open(r'${fullPath.replace(/\\/g, '\\\\')}').convert('RGBA')
assert im.size == (1024, 1024), f'Bad size {im.size}'
for idx in range(4):
    ox = (idx & 1) * 512
    oy = (idx >> 1) * 512
    for cx, cy in ((0,0),(511,0),(0,511),(511,511)):
        a = im.getpixel((ox+cx, oy+cy))[3]
        assert a == 0, f'Cell {idx} corner ({cx},{cy}) alpha={a}'
    ca = im.getpixel((ox+256, oy+256))[3]
    assert ca > 200, f'Cell {idx} center alpha={ca}'
print('PIXELS_OK')
`], { encoding: 'utf8' });
    assert.ok(out.includes('PIXELS_OK'));
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      console.log('       [SKIP] python not found; RIFF/WEBP/VP8X alpha header verified');
    } else {
      throw err;
    }
  }
});

// =========================================================================
// Test 3: Landing, carry (sway + rotation, 0 NaN), jump-off, bullet blocking
// =========================================================================
test('Test 3: M-01..M-04 landing, carry (rotation+sway), jump-off, and bullet blocking', () => {
  resetMinorPlanetoids();
  for (let i = 0; i < 4; i++) {
    const mp = minorPlanetoidStates[i];
    const plat = mp.platform;
    const rider = {
      id: `RIDER_${i}`,
      x: mp.cx - 12,
      y: plat._polyBounds.minY - 72,
      w: 24,
      h: 70,
      vx: 0,
      vy: 8,
      onGround: false,
      currentPlatform: null,
      isDead: false,
      isRemote: false
    };

    let landed = false;
    for (let f = 0; f < 16; f++) {
      if (!rider.onGround) rider.y += rider.vy;
      updateMinorPlanetoids(1 / 60, [rider]);
      if (rider.onGround && rider.currentPlatform === plat) {
        landed = true;
        break;
      }
    }
    assert.equal(landed, true, `${mp.code}: player must land on top deck`);

    const startX = rider.x;
    const startY = rider.y;
    const startMpX = mp.cx;
    const startMpY = mp.cy;
    for (let f = 0; f < 30; f++) {
      updateMinorPlanetoids(1 / 60, [rider]);
      assert.ok(Number.isFinite(rider.x) && Number.isFinite(rider.y), `${mp.code}: carried rider NaN`);
    }
    const dMp = Math.sqrt((mp.cx - startMpX) ** 2 + (mp.cy - startMpY) ** 2);
    const dRider = Math.sqrt((rider.x - startX) ** 2 + (rider.y - startY) ** 2);
    assert.ok(dMp > 0.5 && dRider > 0.5, `${mp.code}: expected visible carry motion`);

    // Jump off cleanly
    rider.onGround = false;
    rider.currentPlatform = null;
    rider.vy = -12;
    for (let f = 0; f < 6; f++) {
      rider.y += rider.vy;
      rider.vy += 0.5;
      updateMinorPlanetoids(1 / 60, [rider]);
    }
    assert.equal(rider.onGround, false, `${mp.code}: player must jump off cleanly`);

    // Bullet raycast blocked by minor planetoid
    const hitRes = { hit: false };
    const blocked = raycastMinorPlanetoids(mp.cx - mp.radius - 120, mp.cy, mp.cx + mp.radius + 120, mp.cy, hitRes);
    assert.equal(blocked, true, `${mp.code}: bullet ray must be blocked by minor planetoid`);
    assert.equal(hitRes.platform, plat);
  }
});

// =========================================================================
// Test 4: Enlarged drifting rocks (+25-30%) and bounce off M-01..M-04
// =========================================================================
test('Test 4: Drifting asteroids enlarged +25-30% and bounce off M-01..M-04', () => {
  resetMinorPlanetoids();
  resetDriftingAsteroids(42);
  const oldRadii = [54, 62, 70, 78, 84, 90];
  for (let i = 0; i < 6; i++) {
    const r = driftingAsteroids[i].radius;
    const ratio = r / oldRadii[i];
    assert.ok(ratio >= 1.25 && ratio <= 1.30, `Rock #${i} radius ${r} vs ${oldRadii[i]} ratio=${ratio.toFixed(3)} out of [1.25, 1.30]`);
  }

  // Test bounce off M-02
  const mp = minorPlanetoidStates[1];
  const rock = driftingAsteroids[0];
  rock.active = true;
  rock.age = 0;
  rock.x = mp.cx - (mp.radius + rock.radius + 18);
  rock.y = mp.cy;
  rock.vx = 130;
  rock.vy = 0;
  const beforeBounces = driftingAsteroidStats.totalPlanetoidBounces;
  for (let f = 0; f < 25; f++) {
    updateDriftingAsteroids(1 / 60, []);
    const dist = Math.sqrt((rock.x - mp.cx) ** 2 + (rock.y - mp.cy) ** 2);
    assert.ok(dist >= mp.radius + rock.radius - 1, `Drifting rock penetrated ${mp.code}: dist=${dist.toFixed(1)}`);
  }
  assert.ok(driftingAsteroidStats.totalPlanetoidBounces > beforeBounces, 'Drifting rock must bounce off M-02');
  assert.ok(rock.vx < 0, `Drifting rock must rebound left off M-02, vx=${rock.vx.toFixed(1)}`);
});

// =========================================================================
// Test 5: 60 FPS draw budget, frustum culling, 0 Math.hypot, 3 armed main planetoids
// =========================================================================
test('Test 5: 60 FPS budget (0 shadowBlur/grad/filter/NaN/Math.hypot), culling, exactly 3 armed planetoids', () => {
  assert.equal(ARENA_4_PLANETOID_DEFS.length, 3, 'Must still have exactly 3 armed main planetoids P-01..P-03');
  assert.equal(planetoidStates.length, 3);

  const rawSrc = fs.readFileSync(path.join(ROOT, 'js/arenas/arena4/minorPlanetoids.js'), 'utf8');
  const src = rawSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.equal(/\bMath\.hypot\s*\(/.test(src), false, 'minorPlanetoids.js must NOT use Math.hypot');
  assert.equal(/shadowBlur|createLinearGradient|createRadialGradient|ctx\.filter/.test(src), false, 'minorPlanetoids.js must obey 60 FPS rules');

  const stats = { shadowBlurNonZero: 0, grad: 0, filterSet: 0, nanArgs: 0, draws: 0 };
  const check = (...args) => {
    for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) stats.nanArgs++;
    stats.draws++;
  };
  let _sb = 0;
  let _flt = 'none';
  const ctx = {
    globalAlpha: 1,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    get shadowBlur() { return _sb; },
    set shadowBlur(v) { _sb = v; if (v > 0) stats.shadowBlurNonZero++; },
    get filter() { return _flt; },
    set filter(v) { _flt = v; if (v && v !== 'none') stats.filterSet++; },
    createLinearGradient() { stats.grad++; return { addColorStop() {} }; },
    createRadialGradient() { stats.grad++; return { addColorStop() {} }; },
    save() {}, restore() {},
    translate: check, rotate: check,
    beginPath() {}, closePath() {},
    moveTo: check, lineTo: check,
    fill() { stats.draws++; },
    stroke() { stats.draws++; },
    drawImage: check
  };

  resetMinorPlanetoids();
  // Full world view draws all 4
  drawMinorPlanetoids(ctx, 0, 0, ARENA_4_WORLD_W, ARENA_4_WORLD_H);
  assert.equal(minorPlanetoidPerfStats.drawnCount, 4);
  assert.equal(minorPlanetoidPerfStats.culledCount, 0);

  // Tight view around M-01 only culls the other 3
  drawMinorPlanetoids(ctx, 600, 2000, 1400, 2800);
  assert.equal(minorPlanetoidPerfStats.drawnCount, 1);
  assert.equal(minorPlanetoidPerfStats.culledCount, 3);

  assert.equal(stats.shadowBlurNonZero, 0);
  assert.equal(stats.grad, 0);
  assert.equal(stats.filterSet, 0);
  assert.equal(stats.nanArgs, 0);
  assert.ok(stats.draws > 5);
});

console.log(`\nALL ${passed}/5 ARENA_4 MINOR PLANETOIDS & DRIFTING ROCKS TESTS PASSED.`);
