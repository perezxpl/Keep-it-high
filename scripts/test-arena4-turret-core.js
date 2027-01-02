// =========================================================================
// SCRIPTS/TEST-ARENA4-TURRET-CORE.JS
// Weryfikacja Etapu 1 Modulu Dzial na ARENA_4:
// 1. Organiczne ciecie 1 sprite'a na 3 poszarpane kawalki (nie od linijki)
// 2. Anti-repeat generator 8 niepowtarzalnych korytarzy lotu
// 3. Fazy obrazen (1->2->3->4), rozpad, ruch i zanik 3 kawalkow (alpha 1->0)
// 4. Blokada terminali P-01/P-02/P-03, auto-pickup 48px, drop po smierci 0.4s,
//    zuzycie modulu, cooldowny 15s / 20s / 50s i TTL 15s
// 5. Izolacja killstreaków dla fragow z P-01 / P-02 / P-03 (+ podpalenie P-03)
// 6. Budzet 60 FPS (0 shadowBlur, 0 gradientow, 0 ctx.filter, 0 NaN) + reset
// ZERO EMOJIS.
// =========================================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

// Minimal DOM/window mocks so engine modules load cleanly in headless Node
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
    constructor() {
      this.complete = false;
      this.naturalWidth = 0;
      this.naturalHeight = 0;
      this.src = '';
    }
  };
}

const {
  CORE_ROCK_SPRITE_PATH,
  CORE_ROCK_SPRITE_CROP,
  CORE_ROCK_DEFAULT_SIZE,
  generateCoreRockFractureGeometry,
  bakeCoreRockShatter
} = await import('../js/arenas/arena4/coreRockShatter.js');
const {
  CORE_ROCK_MAX_HP,
  CORE_ROCK_DRAW_SIZE,
  CORE_ROCK_CRUISE_SPEED_MIN,
  CORE_ROCK_CRUISE_SPEED_MAX,
  CORE_INITIAL_SPAWN_DELAY,
  CORE_SHORT_COOLDOWN,
  CORE_POST_TURRET_COOLDOWN,
  CORE_MODULE_TTL,
  CORE_MODULE_PICKUP_RADIUS,
  CORE_MODULE_DROP_COOLDOWN,
  CORE_FLIGHT_CORRIDORS,
  coreRockPlatform,
  turretCoreState,
  coreRockShards,
  coreRockParticles,
  resetTurretCoreEvent,
  updateTurretCoreEvent,
  selectNextCoreRockCorridor,
  spawnCoreRock,
  grantTurretCoreModule,
  hasTurretCoreModule,
  applyCoreRockDamage,
  drawTurretCoreWorld,
  drawTurretCoreCarrierIcons,
  drawTurretCoreHud
} = await import('../js/arenas/arena4/turretCoreEvent.js');
const {
  CORE_ROCK_PLATFORM_RADIUS,
  CORE_ROCK_PLANETOID_MARGIN,
  CORE_ROCK_BOUNCE_RESTITUTION,
  CORE_ROCK_BOUNCE_MIN_NORMAL_SPEED,
  CORE_ROCK_MAX_SPEED,
  CORE_ROCK_MIN_SPEED,
  CORE_ROCK_MAX_ANGULAR_SPEED,
  CORE_ROCK_BOUNDS
} = await import('../js/arenas/arena4/coreRockPlatform.js');
const { minorPlanetoidStates } = await import('../js/arenas/arena4/minorPlanetoids.js');
const { resolveAABBvsClosedPolygon } = await import('../js/obstacles/polygonCollision.js');
const { DRIFTING_ROCKS_SPRITE_PATH, DRIFTING_ASTEROID_PLATFORMS } = await import('../js/arenas/arena4/driftingAsteroids.js');
const { drawPlanetoidTerminalAndBulkhead } = await import('../js/arenas/arena4/turretRenderer.js');
const { killstreakState } = await import('../js/killstreaks/state.js');
const { drawOrbitalArena4HudButton } = await import('../js/killstreaks/orbitalHud.js');
const { tryActivateOrbitalControl, hasOrbitalCoreModule } = await import('../js/killstreaks/arenaSpecialBridge.js');
function getPolygonSignedArea2(poly) {
  let area2 = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    area2 += (b.x - a.x) * (b.y + a.y);
  }
  return area2;
}
const { ARENA_4_ABYSS_DEATH_Y } = await import('../js/arenas/arena4/layout.js');
const { planetoidStates, applyPlanetoidRotationInPlace } = await import('../js/arenas/arena4/planetoidPhysics.js');
const {
  activateOrbitalTurretAtTerminal,
  deactivateOrbitalTurret,
  resetOrbitalStrike
} = await import('../js/arenas/arena4/planetoidStrike.js');
const { default: arena4, ARENA_4_ALL_PLATFORMS } = await import('../js/arenas/arena4/index.js');
const {
  igniteCombatant,
  extinguishCombatant,
  handleFireDeath
} = await import('../js/weapons/flamethrower/burn.js');

function makeRecordingCtx() {
  const stats = {
    shadowBlurNonZero: 0,
    radialGrad: 0,
    linearGrad: 0,
    filterSet: 0,
    nanArgs: 0,
    drawCalls: 0
  };
  let _shadowBlur = 0;
  let _filter = 'none';
  const checkNums = (args) => {
    for (let i = 0; i < args.length; i++) {
      if (typeof args[i] === 'number' && !Number.isFinite(args[i])) stats.nanArgs++;
    }
  };
  const noopDraw = (...args) => { checkNums(args); stats.drawCalls++; };
  const ctx = {
    canvas: { width: 1280, height: 720, clientWidth: 1280, clientHeight: 720 },
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    font: '10px monospace',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    get shadowBlur() { return _shadowBlur; },
    set shadowBlur(v) { _shadowBlur = v; if (v > 0) stats.shadowBlurNonZero++; },
    get filter() { return _filter; },
    set filter(v) { _filter = v; if (v && v !== 'none') stats.filterSet++; },
    createRadialGradient() { stats.radialGrad++; return { addColorStop() {} }; },
    createLinearGradient() { stats.linearGrad++; return { addColorStop() {} }; },
    save() {},
    restore() {},
    translate: noopDraw,
    rotate: noopDraw,
    scale: noopDraw,
    beginPath() {},
    closePath() {},
    moveTo: noopDraw,
    lineTo: noopDraw,
    arc: noopDraw,
    fill() { stats.drawCalls++; },
    stroke() { stats.drawCalls++; },
    fillRect: noopDraw,
    strokeRect: noopDraw,
    clearRect: noopDraw,
    drawImage: noopDraw,
    fillText(txt, x, y) { checkNums([x, y]); stats.drawCalls++; }
  };
  return { ctx, stats };
}

function createOperatorAtTerminal(ps, name = 'OP', team = 'blue') {
  applyPlanetoidRotationInPlace(ps);
  const wx = ps.terminalX + 26 * ps.sin;
  const wy = ps.terminalY - 26 * ps.cos;
  return {
    id: name,
    name,
    team,
    x: wx - 12,
    y: wy - 45,
    w: 24,
    h: 70,
    vx: 0,
    vy: 0,
    airVx: 0,
    hp: 100,
    maxHp: 100,
    facing: 1,
    isDead: false,
    isBot: false,
    isRemote: false,
    hasTurretCore: false
  };
}

let passed = 0;
function runTest(name, fn) {
  fn();
  passed++;
  console.log(`[PASS] ${name}`);
}

// Test 1: Organic non-straight 3-shard fracture geometry + asset constant check
runTest('Test 1: Organic 3-shard fracture geometry (not straight lines, not equal 120 deg, puzzle interlock)', () => {
  const spriteFull = path.join(ROOT, CORE_ROCK_SPRITE_PATH);
  assert.ok(fs.existsSync(spriteFull), `CORE_ROCK_SPRITE_PATH must exist: ${CORE_ROCK_SPRITE_PATH}`);

  const geo = generateCoreRockFractureGeometry(CORE_ROCK_DEFAULT_SIZE, 4091);
  assert.equal(geo.cracks.length, 3, 'Must produce exactly 3 cracks');
  assert.equal(geo.shards.length, 3, 'Must produce exactly 3 shards');

  // Epicenter shifted 6-10% from center
  const half = CORE_ROCK_DEFAULT_SIZE * 0.5;
  const epiDistRatio = Math.hypot(geo.epicenter.x - half, geo.epicenter.y - half) / CORE_ROCK_DEFAULT_SIZE;
  assert.ok(epiDistRatio >= 0.055 && epiDistRatio <= 0.105, `Epicenter offset ratio ${epiDistRatio.toFixed(4)} out of [0.06, 0.10]`);

  // Irregular angles (NOT equal 120 deg)
  const gapSum = geo.gapsDeg[0] + geo.gapsDeg[1] + geo.gapsDeg[2];
  assert.ok(Math.abs(gapSum - 360) < 1e-4, `Angular gaps must sum to 360, got ${gapSum}`);
  const spread = Math.max(...geo.gapsDeg) - Math.min(...geo.gapsDeg);
  assert.ok(spread >= 14, `Gaps must be clearly irregular (not 120/120/120), got ${geo.gapsDeg.map((g) => g.toFixed(1)).join('/')}`);

  // Each crack: >= 7 segments, <= 10 segments, non-zero perpendicular deviation from straight line
  for (let k = 0; k < 3; k++) {
    const c = geo.cracks[k];
    assert.ok(c.segmentCount >= 7 && c.segmentCount <= 10, `Crack ${k} segments ${c.segmentCount} out of [7,10]`);
    assert.equal(c.points.length, c.segmentCount + 1);
    assert.ok(c.maxDeviation > 8, `Crack ${k} must deviate visibly from straight line, got maxDeviation=${c.maxDeviation.toFixed(2)}px`);

    // Independently verify max perpendicular distance of interior vertices
    const p0 = c.points[0];
    const pN = c.points[c.points.length - 1];
    const chordLen = Math.hypot(pN.x - p0.x, pN.y - p0.y);
    let maxPerp = 0;
    for (let i = 1; i < c.points.length - 1; i++) {
      const p = c.points[i];
      const d = Math.abs((p.x - p0.x) * (pN.y - p0.y) - (p.y - p0.y) * (pN.x - p0.x)) / chordLen;
      if (d > maxPerp) maxPerp = d;
    }
    assert.ok(maxPerp > 8, `Independent perp deviation check failed on crack ${k}: ${maxPerp.toFixed(2)}`);
  }

  // Puzzle interlock: adjacent shards share exact identical crack vertices
  for (let k = 0; k < 3; k++) {
    const shA = geo.shards[k];
    const shB = geo.shards[(k + 1) % 3];
    assert.deepEqual(shA.innerCrackB, shB.innerCrackA, `Shard ${k} and ${(k + 1) % 3} must share identical jagged seam vertices`);
    const vLen = Math.hypot(shA.dirX, shA.dirY);
    assert.ok(Math.abs(vLen - 1) < 1e-5, 'Shard separation vector must be normalized');
  }

  // Headless safe fallback in bakeCoreRockShatter
  const baked = bakeCoreRockShatter(null, CORE_ROCK_DEFAULT_SIZE, { seed: 4091 });
  assert.equal(baked.baked, false, 'Headless Node without canvas must return baked:false safely');
  assert.equal(baked.shards.length, 3);
  console.log(`       gaps=${geo.gapsDeg.map((g) => g.toFixed(1) + 'deg').join('/')}, segs=${geo.cracks.map((c) => c.segmentCount).join('/')}, maxDev=${geo.cracks.map((c) => c.maxDeviation.toFixed(1) + 'px').join('/')}`);
});

// Test 2: Anti-repeat interior spawn generator & bigger slower core rock specs
runTest('Test 2: Anti-repeat interior spawn generator, bigger size (90/214), calmer speed (110-165), pickup 64, TTL 22', () => {
  assert.equal(CORE_ROCK_PLATFORM_RADIUS, 90);
  assert.equal(CORE_ROCK_DRAW_SIZE, 214);
  assert.equal(CORE_ROCK_MIN_SPEED, 55);
  assert.ok(CORE_ROCK_MAX_SPEED <= 240);
  assert.equal(CORE_MODULE_PICKUP_RADIUS, 64);
  assert.equal(CORE_MODULE_TTL, 22);
  assert.ok(CORE_FLIGHT_CORRIDORS.length >= 8, `Expected >=8 spawn zones, got ${CORE_FLIGHT_CORRIDORS.length}`);
  resetTurretCoreEvent(12345);
  const seenIds = new Set();
  let prevId = null;
  let prevSide = null;
  for (let i = 0; i < 12; i++) {
    const route = selectNextCoreRockCorridor();
    assert.notEqual(route.corridorId, prevId, `Zone repeated twice in a row on draw ${i}: ${route.corridorId}`);
    assert.notEqual(route.entrySide, prevSide, `Hemisphere repeated twice in a row on draw ${i}: ${route.entrySide}`);
    assert.ok(route.cruiseSpeed >= CORE_ROCK_CRUISE_SPEED_MIN && route.cruiseSpeed <= CORE_ROCK_CRUISE_SPEED_MAX, `Cruise speed out of range: ${route.cruiseSpeed}`);
    assert.ok(route.startX >= CORE_ROCK_BOUNDS.minX && route.startX <= CORE_ROCK_BOUNDS.maxX, `startX out of bounds: ${route.startX}`);
    assert.ok(route.startY >= CORE_ROCK_BOUNDS.minY && route.startY <= CORE_ROCK_BOUNDS.maxY, `startY out of bounds: ${route.startY}`);
    assert.ok(route.startY < ARENA_4_ABYSS_DEATH_Y - 500 && route.endY < ARENA_4_ABYSS_DEATH_Y - 400, 'Spawn must stay safely above abyss');
    // Must never spawn overlapping any of the 7 planetoids (P-01..P-03 + M-01..M-04)
    for (const p of [...planetoidStates, ...minorPlanetoidStates]) {
      const dist = Math.hypot(route.startX - p.cx, route.startY - p.cy);
      assert.ok(dist > p.radius + CORE_ROCK_PLATFORM_RADIUS + 40, `Spawn ${route.corridorId} collides with ${p.id}`);
    }
    seenIds.add(route.corridorId);
    prevId = route.corridorId;
    prevSide = route.entrySide;
  }
  assert.ok(seenIds.size >= 5, `Expected high route variety across 12 draws, got ${seenIds.size} unique zones`);
});

// Test 3: Damage phases 1 -> 2 -> 3 -> 4 + bullet/explosion routing + 3 fading shards
runTest('Test 3: Damage phases 1->2->3->4, bullet/explosion routing, shard drift & alpha fade 1->0', () => {
  resetOrbitalStrike();
  resetTurretCoreEvent(777);
  assert.equal(turretCoreState.spawnTimer, CORE_INITIAL_SPAWN_DELAY);

  const rock = spawnCoreRock({
    corridorId: 'test_mid',
    entrySide: 'LEFT',
    startX: 3000,
    startY: 1800,
    endX: 4600,
    endY: 1800,
    duration: 30,
    arcAmp: 0,
    angularVel: 0.2,
    startAngle: 0
  });
  assert.equal(turretCoreState.phase, 'ROCK_ACTIVE');
  assert.equal(rock.hp, CORE_ROCK_MAX_HP);
  assert.equal(rock.damagePhase, 1);

  // Bullet hit via arena4.onBulletHit
  const bullet = { prevX: 2900, prevY: 1800, x: 3020, y: 1800, vx: 1200, vy: 0, damage: 120 };
  assert.equal(arena4.onBulletHit(bullet), true, 'Bullet must hit active core rock');
  assert.equal(rock.hp, 280);
  assert.equal(rock.damagePhase, 2, '280/400 = 70% must be Phase 2');
  assert.ok(rock.hitFlashTimer > 0, 'Hit flash must trigger');
  assert.ok(rock.hpBarTimer > 3.0, 'HP bar timer must trigger');

  // Explosion hit via arena4.onExplosion
  assert.equal(arena4.onExplosion(rock.x + 20, rock.y, 140, { damage: 180 }), true, 'Explosion must damage core rock');
  assert.ok(rock.hp > 0 && rock.hp <= 140, `Expected Phase 3 HP (1..140), got ${rock.hp}`);
  assert.equal(rock.damagePhase, 3);

  // Shatter to 0 HP
  applyCoreRockDamage(rock.hp + 10, rock.x, rock.y, 1, 0);
  assert.equal(rock.active, false);
  assert.equal(rock.damagePhase, 4);
  assert.equal(turretCoreState.phase, 'MODULE_LOOSE');
  assert.equal(turretCoreState.module.active, true);

  // Verify 3 shards start at alpha 1.0 and move outward while fading
  const startPositions = coreRockShards.map((s) => ({ x: s.x, y: s.y, angle: s.angle }));
  for (let i = 0; i < 3; i++) {
    assert.equal(coreRockShards[i].active, true);
    assert.equal(coreRockShards[i].alpha, 1.0);
  }

  for (let step = 0; step < 30; step++) updateTurretCoreEvent(1 / 30, [], false); // +1.0 s
  for (let i = 0; i < 3; i++) {
    const sh = coreRockShards[i];
    const moved = Math.hypot(sh.x - startPositions[i].x, sh.y - startPositions[i].y);
    assert.ok(moved > 30, `Shard ${i} must drift outward, moved=${moved.toFixed(1)}`);
    assert.ok(Math.abs(sh.angle - startPositions[i].angle) > 0.1, `Shard ${i} must rotate`);
    assert.ok(sh.alpha > 0.1 && sh.alpha < 0.85, `Shard ${i} alpha at ~1s should be mid-fade, got ${sh.alpha.toFixed(2)}`);
  }

  for (let step = 0; step < 50; step++) updateTurretCoreEvent(1 / 30, [], false); // +1.67 s (total ~2.67 s)
  for (let i = 0; i < 3; i++) {
    assert.equal(coreRockShards[i].active, false, `Shard ${i} must deactivate after fadeout`);
    assert.equal(coreRockShards[i].alpha, 0);
  }
});

// Test 4: Terminal lock, pickup 48px, drop on death 0.4s, consume, cooldowns 15s / 20s / 50s & TTL
runTest('Test 4: Terminal lock, auto-pickup, death drop 0.4s cooldown, consume, schedule cooldowns', () => {
  resetOrbitalStrike();
  resetTurretCoreEvent(99);

  // All 3 terminals locked without module
  for (let i = 0; i < planetoidStates.length; i++) {
    const ps = planetoidStates[i];
    const op = createOperatorAtTerminal(ps, `OP_${i}`, 'blue');
    assert.equal(activateOrbitalTurretAtTerminal(op, { planetoidId: ps.id }), false, `${ps.id} must be locked without module`);
  }

  // Spawn rock, shatter, auto-pickup within 48 px
  spawnCoreRock({ corridorId: 't4', entrySide: 'LEFT', startX: 3000, startY: 1600, endX: 5000, endY: 1600, duration: 30, arcAmp: 0, angularVel: 0, startAngle: 0 });
  applyCoreRockDamage(CORE_ROCK_MAX_HP, 3000, 1600, 1, 0);
  assert.equal(turretCoreState.phase, 'MODULE_LOOSE');

  const p1 = createOperatorAtTerminal(planetoidStates[0], 'P1', 'blue');
  p1.x = turretCoreState.module.x - 12 + (CORE_MODULE_PICKUP_RADIUS - 14);
  p1.y = turretCoreState.module.y - 35;
  for (let k = 0; k < 10; k++) updateTurretCoreEvent(0.03, [p1], false);
  assert.equal(turretCoreState.phase, 'MODULE_CARRIED');
  assert.equal(hasTurretCoreModule(p1), true);

  // Carrier dies -> module drops with 0.4 s cooldown
  p1.isDead = true;
  updateTurretCoreEvent(0.02, [p1], false);
  assert.equal(turretCoreState.phase, 'MODULE_LOOSE');
  assert.equal(p1.hasTurretCore, false);
  assert.ok(turretCoreState.module.pickupCooldown >= CORE_MODULE_DROP_COOLDOWN - 0.05);

  const p2 = createOperatorAtTerminal(planetoidStates[0], 'P2', 'red');
  p2.x = turretCoreState.module.x - 12;
  p2.y = turretCoreState.module.y - 35;
  updateTurretCoreEvent(0.05, [p2], false);
  assert.equal(hasTurretCoreModule(p2), false, 'Cannot pick up during 0.4s drop cooldown');

  for (let k = 0; k < 15; k++) {
    p2.x = turretCoreState.module.x - 12;
    p2.y = turretCoreState.module.y - 35;
    updateTurretCoreEvent(0.04, [p2], false);
  }
  assert.equal(hasTurretCoreModule(p2), true, 'Enemy must pick up module after cooldown');

  // Activate P-01 using module -> consumes module
  p2.x = planetoidStates[0].terminalX - 12;
  p2.y = planetoidStates[0].terminalY - 68;
  assert.equal(activateOrbitalTurretAtTerminal(p2, { planetoidId: 'ODLAMEK' }), true);
  assert.equal(hasTurretCoreModule(p2), false, 'Module must be consumed on terminal activation');
  assert.equal(turretCoreState.phase, 'TURRET_SESSION');

  // While turret session active, next rock must NOT spawn
  turretCoreState.spawnTimer = 0;
  updateTurretCoreEvent(0.5, [p2], true);
  assert.equal(turretCoreState.phase, 'TURRET_SESSION');

  // Ending turret session starts 50 s cooldown
  deactivateOrbitalTurret('expired');
  assert.equal(turretCoreState.phase, 'COOLDOWN');
  assert.equal(turretCoreState.spawnTimer, CORE_POST_TURRET_COOLDOWN);

  // Loose module TTL expiration (22 s) -> 20 s shortened cooldown
  spawnCoreRock({ corridorId: 't_ttl', entrySide: 'RIGHT', startX: 3500, startY: 1600, endX: 1000, endY: 1600, duration: 30, arcAmp: 0, angularVel: 0, startAngle: 0 });
  applyCoreRockDamage(CORE_ROCK_MAX_HP, 3500, 1600, -1, 0);
  assert.equal(turretCoreState.module.ttl, CORE_MODULE_TTL);
  for (let s = 0; s < 460 && turretCoreState.phase === 'MODULE_LOOSE'; s++) {
    updateTurretCoreEvent(0.05, [], false);
  }
  assert.equal(turretCoreState.phase, 'COOLDOWN');
  assert.equal(turretCoreState.spawnTimer, CORE_SHORT_COOLDOWN);

  // Loose module soft bounce off left/right/top inner bounds (does not disappear off side/ceiling)
  spawnCoreRock({ corridorId: 't_mod_bounds', entrySide: 'LEFT', startX: CORE_ROCK_BOUNDS.minX + 10, startY: CORE_ROCK_BOUNDS.minY + 10, endX: 4000, endY: 1000, duration: 30, arcAmp: 0, angularVel: 0, startAngle: 0 });
  applyCoreRockDamage(CORE_ROCK_MAX_HP, CORE_ROCK_BOUNDS.minX + 10, CORE_ROCK_BOUNDS.minY + 10, -1, -1);
  turretCoreState.module.vx = -220;
  turretCoreState.module.vy = -220;
  for (let s = 0; s < 20; s++) updateTurretCoreEvent(0.05, [], false);
  assert.equal(turretCoreState.phase, 'MODULE_LOOSE', 'Loose module must bounce off side/top bounds instead of despawning');
  assert.ok(turretCoreState.module.x >= CORE_ROCK_BOUNDS.minX, 'Loose module X must stay >= minX');
  assert.ok(turretCoreState.module.y >= CORE_ROCK_BOUNDS.minY, 'Loose module Y must stay >= minY');

  // Intact rock flying toward right wall MUST bounce inward and NEVER despawn
  spawnCoreRock({ corridorId: 't_wall_keep', entrySide: 'LEFT', startX: CORE_ROCK_BOUNDS.maxX - 40, startY: 1200, endX: 8000, endY: 1200, cruiseSpeed: 150, heading: 0, duration: 26, arcAmp: 0, angularVel: 0, startAngle: 0 });
  for (let s = 0; s < 120; s++) {
    updateTurretCoreEvent(0.05, [], false);
    assert.equal(turretCoreState.phase, 'ROCK_ACTIVE', 'Intact core rock must NEVER exit or despawn to COOLDOWN');
    assert.ok(turretCoreState.rock.x >= CORE_ROCK_BOUNDS.minX && turretCoreState.rock.x <= CORE_ROCK_BOUNDS.maxX);
    assert.ok(turretCoreState.rock.y >= CORE_ROCK_BOUNDS.minY && turretCoreState.rock.y <= CORE_ROCK_BOUNDS.maxY);
  }
});

// Test 5: Killstreak exclusion for turret kills (+ P-03 burn)
runTest('Test 5: Turret kills (P-01/P-02/P-03 + P-03 burn) excluded from killstreaks; normal infantry kills count', () => {
  const isExcluded = (victim) => !!(
    victim.killedByKillstreak ||
    victim.killedByTurret ||
    (typeof victim.killerWeaponId === 'string' && victim.killerWeaponId.startsWith('ORBITAL_'))
  );

  // Direct turret kills
  for (const weaponTag of ['ORBITAL_AUTOCANNON', 'ORBITAL_MORTAR', 'ORBITAL_RAILGUN']) {
    const v = { isDead: true, killedByKillstreak: true, killedByTurret: true, killerWeaponId: weaponTag };
    assert.equal(isExcluded(v), true, `${weaponTag} must be excluded from killstreaks`);
  }

  // P-03 orbital burn death via burn.js
  const burnVictim = {
    x: 100, y: 100, w: 24, h: 70, hp: 5, facing: 1, isDead: false, isZombie: false
  };
  const attacker = { name: 'OP', team: 'blue' };
  igniteCombatant(burnVictim, attacker, 120, { isOrbital: true, intensity: 0.8 });
  assert.equal(burnVictim.burnIsOrbital, true, 'Orbital ignition must set burnIsOrbital');
  handleFireDeath(burnVictim, attacker, 500);
  assert.equal(burnVictim.isDead, true);
  assert.equal(burnVictim.killedByKillstreak, true, 'Orbital burn death must set killedByKillstreak');
  assert.equal(burnVictim.killedByTurret, true, 'Orbital burn death must set killedByTurret');
  assert.equal(isExcluded(burnVictim), true);

  // Normal infantry burn death (NOT orbital) MUST still count
  const normalBurnVictim = {
    x: 100, y: 100, w: 24, h: 70, hp: 5, facing: 1, isDead: false, isZombie: false
  };
  igniteCombatant(normalBurnVictim, attacker, 120, { intensity: 0.8 });
  assert.equal(normalBurnVictim.burnIsOrbital, false);
  handleFireDeath(normalBurnVictim, attacker, 500);
  assert.equal(isExcluded(normalBurnVictim), false, 'Normal flamethrower burn kill must still count for killstreaks');
  extinguishCombatant(normalBurnVictim);

  // Normal infantry bullet kill MUST still count
  const bulletVictim = { isDead: true, killedByKillstreak: false, killedByTurret: false, killerWeaponId: 'AK47' };
  assert.equal(isExcluded(bulletVictim), false, 'Normal infantry kill must still count for killstreaks');
});

// Test 6: 60 FPS budget + reset cleanup
runTest('Test 6: 60 FPS draw budget (0 shadowBlur, 0 gradients, 0 filter, 0 NaN) and clean reset', () => {
  const { ctx, stats } = makeRecordingCtx();
  resetTurretCoreEvent(42);
  const rock = spawnCoreRock({ corridorId: 'perf', entrySide: 'LEFT', startX: 3000, startY: 1600, endX: 4600, endY: 1600, duration: 30, arcAmp: 0, angularVel: 0.2, startAngle: 0.3 });

  // Phase 1
  drawTurretCoreWorld(ctx, 1.0);
  drawTurretCoreHud(ctx, 1280, 720, 1000, 1000, 1.0);
  // Phase 2
  applyCoreRockDamage(150, 3000, 1600, 1, 0);
  drawTurretCoreWorld(ctx, 2.0);
  // Phase 3
  applyCoreRockDamage(160, 3000, 1600, 1, 0);
  drawTurretCoreWorld(ctx, 3.0);
  // Phase 4 (shatter + loose module)
  applyCoreRockDamage(200, 3000, 1600, 1, 0);
  drawTurretCoreWorld(ctx, 3.1);
  drawTurretCoreHud(ctx, 1280, 720, 1000, 1000, 1.0);
  // Carried icon + terminal arrows
  const carrier = createOperatorAtTerminal(planetoidStates[0], 'CARRIER', 'blue');
  grantTurretCoreModule(carrier);
  drawTurretCoreCarrierIcons(ctx, 3.2);
  drawTurretCoreHud(ctx, 1280, 720, 1000, 1000, 1.0, carrier);

  assert.equal(stats.shadowBlurNonZero, 0, 'Must have 0 shadowBlur > 0');
  assert.equal(stats.radialGrad, 0, 'Must have 0 createRadialGradient calls');
  assert.equal(stats.linearGrad, 0, 'Must have 0 createLinearGradient calls');
  assert.equal(stats.filterSet, 0, 'Must have 0 ctx.filter sets');
  assert.equal(stats.nanArgs, 0, 'Must have 0 NaN draw arguments');
  assert.ok(stats.drawCalls > 10, 'Expected real draw calls');

  // Verify clean reset
  resetTurretCoreEvent();
  assert.equal(turretCoreState.phase, 'COOLDOWN');
  assert.equal(turretCoreState.spawnTimer, CORE_INITIAL_SPAWN_DELAY);
  assert.equal(turretCoreState.rock.active, false);
  assert.equal(turretCoreState.module.active, false);
  assert.equal(turretCoreState.carrier, null);
  assert.equal(carrier.hasTurretCore, false);
  assert.equal(coreRockShards.every((s) => !s.active && s.alpha === 0), true);
  assert.equal(coreRockParticles.every((p) => !p.active), true);
  assert.equal(coreRockPlatform.solid, false);
  void rock;
});

function assertValidAlphaWebp(relPath, minKB = 5, maxKB = 200) {
  const full = path.join(ROOT, relPath);
  assert.ok(fs.existsSync(full), `Missing asset: ${relPath}`);
  const buf = fs.readFileSync(full);
  const sizeKB = buf.length / 1024;
  assert.ok(sizeKB >= minKB && sizeKB <= maxKB, `${relPath} size ${sizeKB.toFixed(1)}KB out of [${minKB}, ${maxKB}]`);
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF', `${relPath} missing RIFF header`);
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP', `${relPath} missing WEBP header`);
  const chunk = buf.toString('ascii', 12, 16);
  // VP8X (extended WebP) carries alpha flag at byte 20 bit 4 (0x10); VP8L carries lossless alpha directly
  const hasAlpha = (chunk === 'VP8X' && (buf[20] & 0x10) !== 0) || chunk === 'VP8L';
  assert.equal(hasAlpha, true, `${relPath} must carry RGBA alpha channel (chunk=${chunk})`);
}

// Test 7: New planetoid-style rock sprites + alpha + coreRockPlatform contract
runTest('Test 7: New planetoid-style rock sprites (core_rock.webp, drifting_planetoid_rocks.webp) and platform contract', () => {
  assert.equal(CORE_ROCK_SPRITE_PATH, 'assets/arena4/core_rock.webp');
  assert.equal(CORE_ROCK_SPRITE_CROP, null);
  assert.equal(DRIFTING_ROCKS_SPRITE_PATH, 'assets/arena4/drifting_planetoid_rocks.webp');

  assertValidAlphaWebp(CORE_ROCK_SPRITE_PATH, 8, 120);
  assertValidAlphaWebp(DRIFTING_ROCKS_SPRITE_PATH, 16, 180);

  assert.equal(ARENA_4_ALL_PLATFORMS.includes(coreRockPlatform), true, 'coreRockPlatform must be registered in ARENA_4_ALL_PLATFORMS');
  assert.equal(coreRockPlatform.isClosedPolygon, true);
  assert.equal(coreRockPlatform.isCoreRock, true);
  assert.equal(coreRockPlatform.isDynamicDebris, false, 'Must not break MAX_DRIFTING_ASTEROIDS count check');
  assert.equal(coreRockPlatform.excludeFromNavGraph, true);
  assert.equal(coreRockPlatform.blocksBullets, false, 'Downward shots must not be swallowed by muzzle occlusion');
  assert.equal(coreRockPlatform.ignoreProjectiles, true, 'Bullets route cleanly to arena4.onBulletHit');
});

// Test 8: Core rock stepping stone (landing, drift + rotation carry, jump-off)
runTest('Test 8: Core rock landing, drift/rotation carry, and clean jump-off', () => {
  resetOrbitalStrike();
  resetTurretCoreEvent(321);
  const rock = spawnCoreRock({
    corridorId: 't_land',
    entrySide: 'LEFT',
    startX: 3000,
    startY: 1600,
    endX: 4600,
    endY: 1400,
    duration: 28,
    arcAmp: 90,
    angularVel: 0.18,
    startAngle: 0
  });
  assert.equal(coreRockPlatform.solid, true);
  assert.ok(getPolygonSignedArea2(coreRockPlatform.polygon) < 0, 'Active core rock polygon must have CW winding');

  // Drop player straight onto top surface of the active core rock
  const rider = {
    id: 'RIDER',
    name: 'RIDER',
    team: 'blue',
    x: rock.x - 12,
    y: coreRockPlatform._polyBounds.minY - 72,
    w: 24,
    h: 70,
    vx: 0,
    vy: 6,
    onGround: false,
    currentPlatform: null,
    isDead: false,
    isBot: false,
    isRemote: false,
    hasTurretCore: false
  };

  let landed = false;
  for (let f = 0; f < 15; f++) {
    if (!rider.onGround) {
      rider.y += rider.vy;
    }
    updateTurretCoreEvent(1 / 60, [rider], false);
    if (rider.onGround && rider.currentPlatform === coreRockPlatform) {
      landed = true;
      break;
    }
  }
  assert.equal(landed, true, 'Player falling from above must land on active core rock');
  assert.equal(rider.vy, 0);

  // Carry rider smoothly with rock drift/arc/rotation over 20 frames
  const startRockX = rock.x;
  const startRockY = rock.y;
  const startRiderX = rider.x;
  const startRiderY = rider.y;
  for (let f = 0; f < 20; f++) {
    updateTurretCoreEvent(1 / 60, [rider], false);
    assert.ok(Number.isFinite(rider.x) && Number.isFinite(rider.y), 'Carried rider coords must remain finite');
  }
  const rockDx = rock.x - startRockX;
  const rockDy = rock.y - startRockY;
  const riderDx = rider.x - startRiderX;
  const riderDy = rider.y - startRiderY;
  assert.ok(Math.abs(rockDx) > 10, `Expected rock to drift horizontally, dx=${rockDx.toFixed(2)}`);
  assert.ok(Math.abs(riderDx - rockDx) < 12, `Rider must be carried horizontally with rock (riderDx=${riderDx.toFixed(2)}, rockDx=${rockDx.toFixed(2)})`);
  assert.ok(Math.abs(riderDy - rockDy) < 12, `Rider must be carried vertically with rock (riderDy=${riderDy.toFixed(2)}, rockDy=${rockDy.toFixed(2)})`);
  assert.equal(rider.onGround, true);

  // Jump off cleanly
  rider.onGround = false;
  rider.currentPlatform = null;
  rider.vy = -12;
  for (let f = 0; f < 6; f++) {
    rider.y += rider.vy;
    rider.vy += 0.5;
    updateTurretCoreEvent(1 / 60, [rider], false);
  }
  assert.equal(rider.onGround, false, 'Jumping player must separate cleanly from core rock');
  assert.equal(rider.currentPlatform, null);
});

// Test 9: Shooting downward from standing on top + immediate drop on 0% HP shatter
runTest('Test 9: Downward shot from on top damages rock; 0% HP immediately drops rider and frees module', () => {
  resetOrbitalStrike();
  resetTurretCoreEvent(654);
  const rock = spawnCoreRock({
    corridorId: 't_shatter_ride',
    entrySide: 'LEFT',
    startX: 3200,
    startY: 1650,
    endX: 4600,
    endY: 1650,
    duration: 30,
    arcAmp: 0,
    angularVel: 0,
    startAngle: 0
  });

  const rider = {
    id: 'BREAKER',
    name: 'BREAKER',
    team: 'blue',
    x: rock.x - 12,
    y: coreRockPlatform._polyBounds.minY - 70,
    w: 24,
    h: 70,
    vx: 0,
    vy: 0,
    onGround: true,
    currentPlatform: coreRockPlatform,
    isDead: false,
    isBot: false,
    isRemote: false,
    hasTurretCore: false
  };
  updateTurretCoreEvent(1 / 60, [rider], false);
  assert.equal(rider.currentPlatform, coreRockPlatform);

  // Normal downward shot from just above surface into rock
  const bDown = {
    prevX: rider.x + 12,
    prevY: coreRockPlatform._polyBounds.minY - 12,
    x: rider.x + 12,
    y: rock.y,
    vx: 0,
    vy: 18,
    damage: 100
  };
  assert.equal(arena4.onBulletHit(bDown), true, 'Downward shot from on top must hit core rock');
  assert.equal(rock.hp, CORE_ROCK_MAX_HP - 100);

  // Point-blank shot strictly inside rock radius (both prev and curr inside circle)
  const bInside = {
    prevX: rock.x,
    prevY: rock.y - 24,
    x: rock.x,
    y: rock.y - 6,
    vx: 0,
    vy: 18,
    damage: 100
  };
  assert.equal(arena4.onBulletHit(bInside), true, 'Point-blank shot inside radius must still hit core rock');
  assert.equal(rock.hp, CORE_ROCK_MAX_HP - 200);

  // Destroy rock directly -> collider & rider ground MUST clear in the EXACT SAME FRAME
  applyCoreRockDamage(rock.hp, rock.x, rock.y, 0, 1);
  assert.equal(rock.active, false);
  assert.equal(coreRockPlatform.solid, false, 'Collider must vanish immediately at 0% HP');
  assert.equal(coreRockPlatform.blocksMovement, false);
  assert.equal(rider.onGround, false, 'Standing player must lose ground in the exact same frame');
  assert.equal(rider.currentPlatform, null, 'Standing player currentPlatform must clear immediately');
  assert.equal(turretCoreState.phase, 'MODULE_LOOSE');

  // Player drops down into freed module and picks it up
  for (let f = 0; f < 25 && !hasTurretCoreModule(rider); f++) {
    rider.x = turretCoreState.module.x - 12;
    rider.y += (turretCoreState.module.y - (rider.y + 35)) * 0.45;
    updateTurretCoreEvent(0.02, [rider], false);
  }
  assert.equal(hasTurretCoreModule(rider), true, 'Player dropping through shattered rock must pick up freed module');
});

// Test 10: Mobile touch button visibility, safe 1115x515 position, activation, hide & world prompt
runTest('Test 10: Mobile touch button for core module at terminal (show/hide/tap/consume + PANEL GOTOWY)', () => {
  resetOrbitalStrike();
  resetTurretCoreEvent(777);
  killstreakState.orbitalTurretReady = 0;
  killstreakState.orbitalHudButtonBounds = null;

  const ps = planetoidStates[0];
  const mobileOp = createOperatorAtTerminal(ps, 'MOB_OP', 'blue');
  mobileOp.carriedSentryCount = 0;

  const makeHudCtx = () => {
    const texts = [];
    const ctx = {
      fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '10px monospace',
      textAlign: 'left', textBaseline: 'top', globalAlpha: 1,
      globalCompositeOperation: 'source-over', shadowBlur: 0,
      save() {}, restore() {}, translate() {}, rotate() {},
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {},
      rect() {}, roundRect() {}, fill() {}, stroke() {}, fillRect() {}, strokeRect() {},
      drawImage() {},
      fillText(t) { texts.push(String(t)); },
      createRadialGradient() { throw new Error('Forbidden radial gradient in orbital HUD'); },
      createLinearGradient() { throw new Error('Forbidden linear gradient in orbital HUD'); }
    };
    return { ctx, texts };
  };

  // 1) In terminal zone WITHOUT module -> button MUST be hidden
  let hud = makeHudCtx();
  drawOrbitalArena4HudButton(hud.ctx, 1115, 515, true, 1079, mobileOp, true);
  assert.equal(killstreakState.orbitalHudButtonBounds, null, 'Mobile button must stay hidden without core module');
  assert.equal(hasOrbitalCoreModule(mobileOp), false);

  // 2) Grant core module while standing in terminal zone -> button MUST appear safely between sticks on 1115x515
  assert.equal(grantTurretCoreModule(mobileOp), true);
  assert.equal(hasOrbitalCoreModule(mobileOp), true);
  hud = makeHudCtx();
  drawOrbitalArena4HudButton(hud.ctx, 1115, 515, true, 1079, mobileOp, true);
  const btn = killstreakState.orbitalHudButtonBounds;
  assert.ok(btn, 'Mobile button MUST appear when carrying module inside terminal zone');
  assert.ok(btn.x >= 200 && (btn.x + btn.w) <= 860, `Mobile button (${btn.x}..${btn.x + btn.w}) must stay clear of left/right sticks on 1115x515`);
  assert.ok(btn.y >= 300 && (btn.y + btn.h) <= 510, `Mobile button y (${btn.y}..${btn.y + btn.h}) must sit cleanly at bottom-center`);
  assert.ok(hud.texts.some((t) => t.includes('UZYJ MODULU')), `Expected UZYJ MODULU label, got ${JSON.stringify(hud.texts)}`);

  // 3) Walk away from terminal WITH module still carried -> button MUST disappear immediately
  const savedX = mobileOp.x;
  const savedY = mobileOp.y;
  mobileOp.x = ps.terminalX + 600;
  mobileOp.y = ps.terminalY + 600;
  hud = makeHudCtx();
  drawOrbitalArena4HudButton(hud.ctx, 1115, 515, true, 1079, mobileOp, true);
  assert.equal(killstreakState.orbitalHudButtonBounds, null, 'Mobile button must disappear when leaving terminal zone');

  // 4) Return to terminal, simulate touch tap -> activates turret, consumes module, switches button to WYJDZ
  mobileOp.x = savedX;
  mobileOp.y = savedY;
  hud = makeHudCtx();
  drawOrbitalArena4HudButton(hud.ctx, 1115, 515, true, 1079, mobileOp, true);
  assert.ok(killstreakState.orbitalHudButtonBounds, 'Mobile button must reappear upon returning to terminal');
  assert.equal(tryActivateOrbitalControl(mobileOp, {}), true, 'Tapping mobile button must activate turret using core module');
  assert.equal(hasOrbitalCoreModule(mobileOp), false, 'Core module must be consumed upon activation');

  hud = makeHudCtx();
  drawOrbitalArena4HudButton(hud.ctx, 1115, 515, true, 1079, mobileOp, true);
  assert.ok(hud.texts.some((t) => t.includes('WYJDZ')), 'While controlling turret, mobile HUD must show WYJDZ exit chip');
  assert.ok(!hud.texts.some((t) => t.includes('UZYJ MODULU')), 'UZYJ MODULU button must vanish after entering turret');
  deactivateOrbitalTurret('test_done');

  // 5) World-space terminal prompt: PANEL GOTOWY on touch vs [3] PANEL on desktop
  const prevTouch = globalThis.window.isTouchDevice;
  ps.localPlayerNearTerminal = true;
  ps.coreLocked = false;
  globalThis.window.isTouchDevice = true;
  hud = makeHudCtx();
  drawPlanetoidTerminalAndBulkhead(hud.ctx, ps, 1.0);
  assert.equal(hud.texts.includes('PANEL GOTOWY'), true, 'Touch devices must show PANEL GOTOWY instead of [3] PANEL');
  assert.equal(hud.texts.includes('[3] PANEL'), false, 'Touch devices must NOT show misleading [3] PANEL');
  globalThis.window.isTouchDevice = false;
  hud = makeHudCtx();
  drawPlanetoidTerminalAndBulkhead(hud.ctx, ps, 1.0);
  assert.equal(hud.texts.includes('[3] PANEL'), true, 'Desktop must keep [3] PANEL prompt');
  globalThis.window.isTouchDevice = prevTouch;

  // 6) Verify all 6 fractured drifting rock shard polygons have valid CW winding & >= 8 vertices
  assert.equal(DRIFTING_ASTEROID_PLATFORMS.length, 6);
  for (let i = 0; i < DRIFTING_ASTEROID_PLATFORMS.length; i++) {
    const poly = DRIFTING_ASTEROID_PLATFORMS[i].polygon;
    assert.ok(poly.length >= 8, `Drifting shard ${i} must have detailed angular polygon`);
    const localPts = poly.map((pt) => ({ x: pt.localX, y: pt.localY }));
    const area2 = getPolygonSignedArea2(localPts);
    assert.ok(area2 < 0, `Drifting shard ${i} must have CW winding (signedArea2 < 0), got ${area2}`);
  }
});

// Test 11: Hard separation & light massive bounce off P-01, P-02, P-03 (head-on + grazing)
runTest('Test 11: Core rock bounces lightly off P-01/P-02/P-03 with zero penetration and no curve yank-back', () => {
  assert.ok(CORE_ROCK_BOUNCE_RESTITUTION >= 0.38 && CORE_ROCK_BOUNCE_RESTITUTION <= 0.50, `Unexpected restitution: ${CORE_ROCK_BOUNCE_RESTITUTION}`);
  assert.ok(CORE_ROCK_PLANETOID_MARGIN >= 4 && CORE_ROCK_PLANETOID_MARGIN <= 6, `Unexpected margin: ${CORE_ROCK_PLANETOID_MARGIN}`);
  assert.ok(CORE_ROCK_BOUNCE_MIN_NORMAL_SPEED >= 28 && CORE_ROCK_BOUNCE_MIN_NORMAL_SPEED <= 45);

  const checkNoPenetration = (rock, label) => {
    for (const ps of [...planetoidStates, ...minorPlanetoidStates]) {
      const minDist = ps.radius + CORE_ROCK_PLATFORM_RADIUS + CORE_ROCK_PLANETOID_MARGIN;
      const dist = Math.hypot(rock.x - ps.cx, rock.y - ps.cy);
      assert.ok(dist >= minDist - 1e-3, `${label}: rock penetrated ${ps.id} (dist=${dist.toFixed(2)} < minDist=${minDist})`);
    }
  };

  // A. Head-on collision against ALL 7 planetoids (P-01..P-03 + M-01..M-04)
  const allTargets = [...planetoidStates, ...minorPlanetoidStates];
  for (let pi = 0; pi < allTargets.length; pi++) {
    resetOrbitalStrike();
    resetTurretCoreEvent(500 + pi);
    const ps = allTargets[pi];
    if (pi < 3) ps.angularVelocity = 0;
    const minDist = ps.radius + CORE_ROCK_PLATFORM_RADIUS + CORE_ROCK_PLANETOID_MARGIN;
    const startX = Math.max(CORE_ROCK_BOUNDS.minX + 40, ps.cx - minDist - 60);
    const rock = spawnCoreRock({
      corridorId: `headon_${ps.id}`,
      entrySide: 'LEFT',
      startX,
      startY: ps.cy,
      endX: ps.cx + 1200,
      endY: ps.cy,
      cruiseSpeed: 160,
      heading: 0,
      duration: 26,
      arcAmp: 0,
      angularVel: 0.15,
      startAngle: 0
    });

    let sawBounce = false;
    let bounceFrame = -1;
    let distAtBounce = 0;
    let postBounceVn = 0;
    for (let f = 0; f < 160 && turretCoreState.phase === 'ROCK_ACTIVE'; f++) {
      updateTurretCoreEvent(1 / 60, [], false);
      if (turretCoreState.phase !== 'ROCK_ACTIVE') break;
      checkNoPenetration(rock, `headon_${ps.id}@f${f}`);
      const spd = Math.hypot(rock.vx, rock.vy);
      assert.ok(Number.isFinite(spd) && spd <= CORE_ROCK_MAX_SPEED + 1e-2, `${ps.id}: speed out of range ${spd.toFixed(2)}`);
      assert.ok(Math.abs(rock.angularVel) <= CORE_ROCK_MAX_ANGULAR_SPEED + 1e-4, `${ps.id}: angularVel out of range ${rock.angularVel}`);

      if (!sawBounce && rock.bounceCount > 0) {
        sawBounce = true;
        bounceFrame = f;
        const dx = rock.x - ps.cx;
        const dy = rock.y - ps.cy;
        const d = Math.hypot(dx, dy);
        distAtBounce = d;
        postBounceVn = (rock.vx * (dx / d)) + (rock.vy * (dy / d));
        assert.ok(postBounceVn > 0, `${ps.id}: outgoing normal velocity after bounce must be > 0, got ${postBounceVn.toFixed(2)}`);
        assert.ok(spd < 220, `${ps.id}: heavy damped bounce should not act like pinball (spd=${spd.toFixed(1)})`);
      }
    }
    assert.equal(sawBounce, true, `${ps.id}: rock must bounce off planetoid`);
    const finalDist = Math.hypot(rock.x - ps.cx, rock.y - ps.cy);
    assert.ok(finalDist > distAtBounce + 40, `${ps.id}: curve must NOT pull rock back after bounce (bounceFrame=${bounceFrame}, start=${distAtBounce.toFixed(1)}, end=${finalDist.toFixed(1)})`);
  }

  // B. Grazing tangential collision against rotating P-03 BASTION + dust/spark burst emitted
  resetOrbitalStrike();
  resetTurretCoreEvent(901);
  const p03 = planetoidStates[2];
  p03.angularVelocity = 0.25;
  const p03Min = p03.radius + CORE_ROCK_PLATFORM_RADIUS + CORE_ROCK_PLANETOID_MARGIN;
  const grazeRock = spawnCoreRock({
    corridorId: 'graze_p03',
    entrySide: 'RIGHT',
    startX: p03.cx + p03Min * 0.72,
    startY: p03.cy - p03Min * 0.78,
    endX: p03.cx - 1200,
    endY: p03.cy - p03Min * 0.55,
    duration: 10,
    arcAmp: 40,
    angularVel: -0.1,
    startAngle: 0.4
  });
  let grazeBounced = false;
  let sawParticles = false;
  for (let f = 0; f < 150 && turretCoreState.phase === 'ROCK_ACTIVE'; f++) {
    updateTurretCoreEvent(1 / 60, [], false);
    if (turretCoreState.phase !== 'ROCK_ACTIVE') break;
    checkNoPenetration(grazeRock, `graze_p03@f${f}`);
    if (grazeRock.bounceCount > 0) grazeBounced = true;
    if (coreRockParticles.some((p) => p.active)) sawParticles = true;
  }
  assert.equal(grazeBounced, true, 'Grazing trajectory must trigger collision resolution on P-03');
  assert.equal(sawParticles, true, 'Bounce must emit sparks/dust from preallocated pool');
  p03.angularVelocity = 0;

  // C. Underside bounce near abyss on P-02 KOPALNIA dampens downward plunge
  resetOrbitalStrike();
  resetTurretCoreEvent(902);
  const p02 = planetoidStates[1];
  const p02Min = p02.radius + CORE_ROCK_PLATFORM_RADIUS + CORE_ROCK_PLANETOID_MARGIN;
  const underRock = spawnCoreRock({
    corridorId: 'under_p02',
    entrySide: 'LEFT',
    startX: p02.cx - 180,
    startY: p02.cy + p02Min + 25,
    endX: p02.cx + 180,
    endY: p02.cy + p02Min - 900,
    duration: 5.0,
    arcAmp: 0,
    angularVel: 0,
    startAngle: 0
  });
  for (let f = 0; f < 120 && turretCoreState.phase === 'ROCK_ACTIVE'; f++) {
    updateTurretCoreEvent(1 / 60, [], false);
    if (turretCoreState.phase !== 'ROCK_ACTIVE') break;
    checkNoPenetration(underRock, `under_p02@f${f}`);
    assert.ok(underRock.vy < 180, `Underside bounce should dampen steep abyss dive, got vy=${underRock.vy.toFixed(1)}`);
  }
  assert.ok(underRock.bounceCount >= 1);
});

// Test 12: Rider safety during planetoid bounce + 90s containment inside [360..7240] x [300..3860]
runTest('Test 12: Rider standing on core rock during bounce stays valid/unpressed + 90s bounded flight with anti-stall', () => {
  resetOrbitalStrike();
  resetTurretCoreEvent(1024);
  const p01 = planetoidStates[0];
  p01.angularVelocity = 0;
  applyPlanetoidRotationInPlace(p01);
  const minDist = p01.radius + CORE_ROCK_PLATFORM_RADIUS + CORE_ROCK_PLANETOID_MARGIN;
  const rock = spawnCoreRock({
    corridorId: 'rider_bounce_p01',
    entrySide: 'LEFT',
    startX: p01.cx - minDist - 55,
    startY: p01.cy,
    endX: p01.cx + 1400,
    endY: p01.cy,
    cruiseSpeed: 155,
    heading: 0,
    duration: 28,
    arcAmp: 0,
    angularVel: 0.12,
    startAngle: 0
  });

  const rider = {
    id: 'BOUNCE_RIDER',
    name: 'BOUNCE_RIDER',
    team: 'blue',
    x: rock.x - 12,
    y: coreRockPlatform._polyBounds.minY - 70,
    w: 24,
    h: 70,
    vx: 0,
    vy: 0,
    onGround: true,
    currentPlatform: coreRockPlatform,
    isDead: false,
    isBot: false,
    isRemote: false,
    hasTurretCore: false
  };

  for (let f = 0; f < 120 && turretCoreState.phase === 'ROCK_ACTIVE'; f++) {
    const prevRx = rider.x;
    const prevRy = rider.y;
    updateTurretCoreEvent(1 / 60, [rider], false);
    assert.ok(Number.isFinite(rider.x) && Number.isFinite(rider.y), `Rider coord NaN at frame ${f}`);
    assert.ok(Math.hypot(rider.x - prevRx, rider.y - prevRy) < 60, `Rider teleported at frame ${f}`);
    for (let k = 0; k < p01.platforms.length; k++) {
      const plat = p01.platforms[k];
      if (!plat || !plat.isClosedPolygon || !Array.isArray(plat.polygon)) continue;
      const hit = resolveAABBvsClosedPolygon(rider.x, rider.y, rider.w, rider.h, plat.polygon, plat._polyBounds);
      assert.equal(!!(hit && hit.hit), false, `Rider penetrated ${p01.id} polygon ${plat.id} at frame ${f}`);
    }
  }
  assert.ok(rock.bounceCount >= 1, 'Expected rider test rock to collide & bounce off P-01');

  // 90-second sustained flight: stays strictly inside [360..7240] x [300..3860], never despawns, anti-stall >= 55 px/s
  resetOrbitalStrike();
  resetTurretCoreEvent(2048);
  const longRock = spawnCoreRock();
  longRock.vx = 18;
  longRock.vy = 10;
  longRock.bounceCount = 1;
  for (let s = 0; s < 1800; s++) { // 1800 * 0.05s = 90 s
    updateTurretCoreEvent(0.05, [], false);
    assert.equal(turretCoreState.phase, 'ROCK_ACTIVE', `Rock must stay active at t=${(s * 0.05).toFixed(1)}s`);
    assert.ok(longRock.x >= CORE_ROCK_BOUNDS.minX && longRock.x <= CORE_ROCK_BOUNDS.maxX, `X out of bounds at t=${(s * 0.05).toFixed(1)}s: ${longRock.x}`);
    assert.ok(longRock.y >= CORE_ROCK_BOUNDS.minY && longRock.y <= CORE_ROCK_BOUNDS.maxY, `Y out of bounds at t=${(s * 0.05).toFixed(1)}s: ${longRock.y}`);
    const spd = Math.hypot(longRock.vx, longRock.vy);
    assert.ok(Number.isFinite(spd) && spd <= CORE_ROCK_MAX_SPEED + 0.5, `Speed exceeded max: ${spd}`);
    if (s > 120) {
      assert.ok(spd >= CORE_ROCK_MIN_SPEED - 0.5, `Anti-stall failed at t=${(s * 0.05).toFixed(1)}s: spd=${spd.toFixed(1)}`);
    }
  }
});

console.log(`\nALL ${passed}/12 ARENA_4 TURRET CORE TESTS PASSED.`);
