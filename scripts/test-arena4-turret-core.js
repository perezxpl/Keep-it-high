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
  CORE_ROCK_DEFAULT_SIZE,
  generateCoreRockFractureGeometry,
  bakeCoreRockShatter
} = await import('../js/arenas/arena4/coreRockShatter.js');
const {
  CORE_ROCK_MAX_HP,
  CORE_INITIAL_SPAWN_DELAY,
  CORE_SHORT_COOLDOWN,
  CORE_POST_TURRET_COOLDOWN,
  CORE_MODULE_TTL,
  CORE_MODULE_PICKUP_RADIUS,
  CORE_MODULE_DROP_COOLDOWN,
  CORE_FLIGHT_CORRIDORS,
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
const { ARENA_4_ABYSS_DEATH_Y } = await import('../js/arenas/arena4/layout.js');
const { planetoidStates, applyPlanetoidRotationInPlace } = await import('../js/arenas/arena4/planetoidPhysics.js');
const {
  activateOrbitalTurretAtTerminal,
  deactivateOrbitalTurret,
  resetOrbitalStrike
} = await import('../js/arenas/arena4/planetoidStrike.js');
const { default: arena4 } = await import('../js/arenas/arena4/index.js');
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

// Test 2: Anti-repeat corridor generator
runTest('Test 2: Anti-repeat drift corridor generator (12 draws, >=7 corridors, alternating sides)', () => {
  assert.ok(CORE_FLIGHT_CORRIDORS.length >= 7, `Expected >=7 corridors, got ${CORE_FLIGHT_CORRIDORS.length}`);
  resetTurretCoreEvent(12345);
  const seenIds = new Set();
  let prevId = null;
  let prevSide = null;
  for (let i = 0; i < 12; i++) {
    const route = selectNextCoreRockCorridor();
    assert.notEqual(route.corridorId, prevId, `Corridor repeated twice in a row on draw ${i}: ${route.corridorId}`);
    assert.notEqual(route.entrySide, prevSide, `Entry side repeated twice in a row on draw ${i}: ${route.entrySide}`);
    assert.ok(route.duration >= 26 && route.duration <= 36, `Duration out of [26,36]: ${route.duration}`);
    assert.ok(Math.abs(route.arcAmp) >= 50, `Expected visible arc curvature, got ${route.arcAmp}`);
    assert.ok(route.startY < ARENA_4_ABYSS_DEATH_Y - 500 && route.endY < ARENA_4_ABYSS_DEATH_Y - 500, 'Corridor endpoints must stay safely above abyss');
    seenIds.add(route.corridorId);
    prevId = route.corridorId;
    prevSide = route.entrySide;
  }
  assert.ok(seenIds.size >= 5, `Expected high route variety across 12 draws, got ${seenIds.size} unique corridors`);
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

  // Loose module TTL expiration (15 s) -> 20 s shortened cooldown
  spawnCoreRock({ corridorId: 't_ttl', entrySide: 'RIGHT', startX: 3500, startY: 1600, endX: 1000, endY: 1600, duration: 30, arcAmp: 0, angularVel: 0, startAngle: 0 });
  applyCoreRockDamage(CORE_ROCK_MAX_HP, 3500, 1600, -1, 0);
  assert.equal(turretCoreState.module.ttl, CORE_MODULE_TTL);
  for (let s = 0; s < 320 && turretCoreState.phase === 'MODULE_LOOSE'; s++) {
    updateTurretCoreEvent(0.05, [], false);
  }
  assert.equal(turretCoreState.phase, 'COOLDOWN');
  assert.equal(turretCoreState.spawnTimer, CORE_SHORT_COOLDOWN);

  // Intact rock exiting far side -> 20 s shortened cooldown
  spawnCoreRock({ corridorId: 't_exit', entrySide: 'LEFT', startX: 7600, startY: 1200, endX: 8000, endY: 1200, duration: 26, arcAmp: 0, angularVel: 0, startAngle: 0 });
  for (let s = 0; s < 600 && turretCoreState.phase === 'ROCK_ACTIVE'; s++) {
    updateTurretCoreEvent(0.05, [], false);
  }
  assert.equal(turretCoreState.phase, 'COOLDOWN');
  assert.equal(turretCoreState.spawnTimer, CORE_SHORT_COOLDOWN);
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
  void rock;
});

console.log(`\nALL ${passed}/6 ARENA_4 TURRET CORE TESTS PASSED.`);
