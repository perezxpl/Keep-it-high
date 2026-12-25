// =========================================================================
// SCRIPTS/TEST-BOT-SOAK.JS
// Deterministic multi-arena physics soak test verifying NavGraph pathing,
// Molotov fire escape, world-border pin guard, and zero-stall movement
// across Arenas 1-5 (including Arena 5 stacked Tetris blocks).
// Also guards js/botNavRunner.js import isolation (ONLY ./botNavGraph.js).
// ZERO EMOJIS.
// =========================================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

// Guard: js/botNavRunner.js MUST import ONLY ./botNavGraph.js
{
  const src = fs.readFileSync(path.join(rootDir, 'js/botNavRunner.js'), 'utf8');
  const importMatches = [...src.matchAll(/^\s*import\s+[\s\S]*?from\s+['"]([^'"]+)['"]/gm)].map(m => m[1]);
  assert.deepStrictEqual(importMatches, ['./botNavGraph.js'], `js/botNavRunner.js must import ONLY ./botNavGraph.js (got: ${JSON.stringify(importMatches)})`);
  assert.ok(!/export\s+.*\s+from\s+/m.test(src), 'js/botNavRunner.js must contain zero re-exports');
  const lineCount = src.split('\n').length;
  assert.ok(lineCount <= 950, `js/botNavRunner.js exceeded 950-line budget (got ${lineCount})`);
}

function makeMockElement(id = '') {
  const classes = new Set();
  return {
    id, tagName: 'DIV', style: {}, dataset: {}, value: '', textContent: '', disabled: false, children: [],
    classList: {
      add: (c) => classes.add(c), remove: (c) => classes.delete(c),
      toggle: (c, f) => { if (f === undefined) { if (classes.has(c)) { classes.delete(c); return false; } classes.add(c); return true; } if (f) classes.add(c); else classes.delete(c); return !!f; },
      contains: (c) => classes.has(c)
    },
    appendChild: () => {}, addEventListener: () => {}, querySelector: () => null, querySelectorAll: () => [], getContext: () => null
  };
}

function setupEnv() {
  const store = new Map();
  globalThis.window = globalThis;
  globalThis.innerWidth = 1280;
  globalThis.innerHeight = 720;
  globalThis.devicePixelRatio = 1;
  globalThis.location = { search: '', hostname: 'localhost', pathname: '/' };
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  globalThis.CustomEvent = class CustomEvent { constructor(type, opts = {}) { this.type = type; this.detail = opts.detail; } };
  globalThis.dispatchEvent = () => {};
  globalThis.performance = globalThis.performance || { now: () => Date.now() };
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } };
  globalThis.Image = class { constructor() { this.complete = true; this.naturalWidth = 128; this.naturalHeight = 128; this.src = ''; } };
  globalThis.document = {
    createElement: (tag) => makeMockElement(tag), getElementById: (id) => makeMockElement(id),
    querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, removeEventListener: () => {}
  };
}

setupEnv();

await import('../js/config.js');
await import('../js/world.js');
const { switchArena, checkPlayerPlatformLanding } = await import('../js/obstacles.js');
const { getActiveArena } = await import('../js/arenas/index.js');
const { applyArena5GridSnapshot, arena5State, BASE_FLOOR_Y } = await import('../js/arenas/arena5/state.js');
const { deathmatchState, DEATHMATCH_PHASES, setDeathmatchMode, DEATHMATCH_MODES } = await import('../js/deathmatch/state.js');
const { camera } = await import('../js/camera.js');
const { activeSurfaceFires } = await import('../js/weapons/flamethrower/state.js');
const { activeProjectiles } = await import('../js/projectiles/state.js');
const { resetHazardsState } = await import('../js/hazards/state.js');
const { player } = await import('../js/player.js');
const { ensureBotBrainState } = await import('../js/botSensors.js');
const { resetBotMobilityState } = await import('../js/botMobility.js');
const { invalidateArenaNavGraphCache } = await import('../js/botNavRunner.js');
const {
  createBotInstance,
  setBotDifficulty,
  applyBotClassAndConfig,
  updateBotBrain
} = await import('../js/bot.js');

function resetActor(c, x, y, team = 'ORANGE', facing = 1) {
  c.x = x; c.y = y; c.prevX = x; c.prevY = y; c.oldX = x; c.oldY = y;
  c.vx = 0; c.vy = 0; c.airVx = 0; c.knockbackVx = 0; c.knockbackVy = 0;
  c.isDead = false; c.isAcidDying = false; c.active = true; c.frozen = false;
  c.hp = 100; c.maxHp = 100; c.team = team; c.facing = facing;
  c.onGround = true; c.currentGroundY = y + (c.h || 72); c.currentPlatform = null;
  c.isJumping = false; c.isJetpacking = false; c.isRolling = false; c.isCrouching = false;
  c.isTurboFlying = false; c.turboFlightHold = false; c._botTurboDirX = 0; c._botTurboDirY = 0;
  c.jetFuel = 144; c.jetMax = 144; c.staggerTimer = 0; c.staggerRecoveryTimer = 0;
  c.burnTimer = 0; c.lastAttacker = null; c._lockedTarget = null;
  c.aimX = x + (c.w || 24) * 0.5 + facing * 160; c.aimY = y + 20;
  c.weaponAmmoState = {};
  c._brain = null;
  resetBotMobilityState(c, ensureBotBrainState(c));
  return c;
}

function clearDynamic() {
  activeSurfaceFires.length = 0;
  activeProjectiles.length = 0;
  resetHazardsState();
}

function createTracker(bot) {
  return {
    bot,
    anchorX: bot.x,
    anchorY: bot.y,
    stallFrames: 0,
    maxStallFrames: 0,
    borderPinFrames: 0,
    maxBorderPinFrames: 0,
    minX: bot.x,
    maxX: bot.x,
    minY: bot.y,
    maxY: bot.y
  };
}

function updateTracker(tr, worldW) {
  const b = tr.bot;
  assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.vx) && Number.isFinite(b.vy),
    `NaN/Inf detected for ${b.id}: pos=(${b.x},${b.y}) vel=(${b.vx},${b.vy})`);
  if (b.x < tr.minX) tr.minX = b.x;
  if (b.x > tr.maxX) tr.maxX = b.x;
  if (b.y < tr.minY) tr.minY = b.y;
  if (b.y > tr.maxY) tr.maxY = b.y;
  if (Math.hypot(b.x - tr.anchorX, b.y - tr.anchorY) >= 85) {
    tr.anchorX = b.x; tr.anchorY = b.y; tr.stallFrames = 0;
  } else {
    tr.stallFrames++;
    if (tr.stallFrames > tr.maxStallFrames) tr.maxStallFrames = tr.stallFrames;
  }
  const bW = b.w || 24;
  const k = b.botKeys || {};
  const pinnedL = b.x <= 42 && (k.left || (b.isTurboFlying && (b._botTurboDirX || 0) < -0.25));
  const pinnedR = (b.x + bW) >= (worldW - 42) && (k.right || (b.isTurboFlying && (b._botTurboDirX || 0) > 0.25));
  if (pinnedL || pinnedR) {
    tr.borderPinFrames++;
    if (tr.borderPinFrames > tr.maxBorderPinFrames) tr.maxBorderPinFrames = tr.borderPinFrames;
  } else {
    tr.borderPinFrames = 0;
  }
}

function setupArena(arenaKey) {
  clearDynamic();
  invalidateArenaNavGraphCache();
  switchArena(arenaKey, player);
  const arena = getActiveArena();
  setDeathmatchMode(DEATHMATCH_MODES.TDM);
  deathmatchState.active = true;
  deathmatchState.matchPhase = DEATHMATCH_PHASES.ACTIVE;
  deathmatchState.countdownTimer = 0;
  setBotDifficulty('medium');
  camera.x = 0; camera.y = 0; camera.zoom = 1;
  camera.viewWidth = arena.width || 4000;
  camera.viewHeight = arena.height || 2400;
  return arena;
}

function getArenaGroundY(arenaKey, arena) {
  if (arenaKey === 'ARENA_1') return 3960;
  if (arenaKey === 'ARENA_2') return 2400;
  if (arenaKey === 'ARENA_3') return 1300;
  if (arenaKey === 'ARENA_4') return 1380;
  if (arenaKey === 'ARENA_5') return BASE_FLOOR_Y;
  return arena.height || 1400;
}

async function run() {
  const t0 = performance.now();
  const report = [];

  // 1. Arena 2 — Right-wall repro WITHOUT fire (2 allied bots at x=3890..3940, y=2255)
  {
    const arena = setupArena('ARENA_2');
    const worldW = arena.width || 4000;
    const gY = getArenaGroundY('ARENA_2', arena);
    const botA = createBotInstance(0, true); applyBotClassAndConfig(botA, 'STRIKER', 'ORANGE'); resetActor(botA, 3890, 2255, 'ORANGE', 1);
    const botB = createBotInstance(1, true); applyBotClassAndConfig(botB, 'STRIKER', 'ORANGE'); resetActor(botB, 3940, 2255, 'ORANGE', 1);
    const enemy = createBotInstance(2, true); resetActor(enemy, 2200, 1200, 'CYAN', -1);
    const bots = [botA, botB];
    const all = [enemy, botA, botB];
    const trackers = bots.map(createTracker);

    for (let f = 0; f < 360; f++) {
      enemy.x = 2200; enemy.y = 1200; enemy.vx = 0; enemy.vy = 0; enemy.hp = 100; enemy.isDead = false;
      for (let i = 0; i < bots.length; i++) {
        updateBotBrain(null, enemy, gY, () => {}, bots[i], all);
        checkPlayerPlatformLanding(bots[i], gY);
        updateTracker(trackers[i], worldW);
      }
    }
    const maxStall = Math.max(...trackers.map(t => t.maxStallFrames));
    const maxPin = Math.max(...trackers.map(t => t.maxBorderPinFrames));
    const escapedBoth = trackers.every(t => t.minX < 3750 || t.minY < 2050);
    report.push(`A2_RW_NO_FIRE  escaped=${escapedBoth} maxStall=${maxStall} maxPin=${maxPin} minX=[${trackers.map(t => Math.round(t.minX)).join(',')}] minY=[${trackers.map(t => Math.round(t.minY)).join(',')}]`);
    assert.ok(escapedBoth, `Both bots must leave A2 right-wall zone (minX=${trackers.map(t => Math.round(t.minX))}, minY=${trackers.map(t => Math.round(t.minY))})`);
    assert.ok(maxPin < 45, `A2_RW_NO_FIRE maxBorderPinFrames=${maxPin} >= 45`);
    assert.ok(maxStall < 140, `A2_RW_NO_FIRE maxStallFrames=${maxStall} >= 140`);
  }

  // 2. Arena 2 — Right-wall repro WITH Molotov fire (x=3760..3990, y=2327)
  {
    const arena = setupArena('ARENA_2');
    const worldW = arena.width || 4000;
    const gY = getArenaGroundY('ARENA_2', arena);
    const botA = createBotInstance(0, true); applyBotClassAndConfig(botA, 'STRIKER', 'ORANGE'); resetActor(botA, 3890, 2255, 'ORANGE', 1);
    const botB = createBotInstance(1, true); applyBotClassAndConfig(botB, 'STRIKER', 'ORANGE'); resetActor(botB, 3940, 2255, 'ORANGE', 1);
    const enemy = createBotInstance(2, true); resetActor(enemy, 2200, 1200, 'CYAN', -1);
    for (let fx = 3760; fx <= 3990; fx += 38) {
      activeSurfaceFires.push({ x: fx, y: 2327, nx: 0, ny: -1, width: 42, life: 360, dead: false });
    }
    const bots = [botA, botB];
    const all = [enemy, botA, botB];
    const trackers = bots.map(createTracker);
    const escapeFrame = [-1, -1];
    const reentered = [false, false];

    for (let f = 0; f < 360; f++) {
      enemy.x = 2200; enemy.y = 1200; enemy.vx = 0; enemy.vy = 0; enemy.hp = 100; enemy.isDead = false;
      for (let i = 0; i < bots.length; i++) {
        updateBotBrain(null, enemy, gY, () => {}, bots[i], all);
        checkPlayerPlatformLanding(bots[i], gY);
        updateTracker(trackers[i], worldW);
        const outOfFire = bots[i].x < 3720 || bots[i].y < 2175;
        if (escapeFrame[i] === -1 && outOfFire) escapeFrame[i] = f;
        else if (escapeFrame[i] !== -1 && bots[i].x >= 3760 && bots[i].y >= 2240) reentered[i] = true;
      }
    }
    const maxStall = Math.max(...trackers.map(t => t.maxStallFrames));
    const maxPin = Math.max(...trackers.map(t => t.maxBorderPinFrames));
    report.push(`A2_RW_MOLOTOV  escF=[${escapeFrame.join(',')}] reentered=[${reentered.join(',')}] maxStall=${maxStall} maxPin=${maxPin}`);
    assert.ok(escapeFrame[0] !== -1 && escapeFrame[0] <= 60, `Bot A must escape Molotov in <=60f (got ${escapeFrame[0]})`);
    assert.ok(escapeFrame[1] !== -1 && escapeFrame[1] <= 60, `Bot B must escape Molotov in <=60f (got ${escapeFrame[1]})`);
    assert.strictEqual(reentered[0], false, 'Bot A must not re-enter flames');
    assert.strictEqual(reentered[1], false, 'Bot B must not re-enter flames');
    assert.ok(maxPin < 30, `A2_RW_MOLOTOV maxBorderPinFrames=${maxPin} >= 30`);
    clearDynamic();
  }

  // 3. Arena 2 — Full multi-bot patrol (6 bots, 480 frames, no visible enemies)
  {
    const arena = setupArena('ARENA_2');
    const worldW = arena.width || 4000;
    const gY = getArenaGroundY('ARENA_2', arena);
    const spawns = [
      [95, 2255],   // left shaft
      [3900, 2255], // right corner
      [450, 1021],  // under Duct-W
      [3240, 1948], // under PIPE_08_H1
      [1520, 848],  // center
      [3120, 268]   // upper deck
    ];
    const bots = spawns.map(([sx, sy], idx) => {
      const b = createBotInstance(idx, true);
      applyBotClassAndConfig(b, 'STRIKER', 'ORANGE');
      resetActor(b, sx, sy, 'ORANGE', idx % 2 === 0 ? 1 : -1);
      checkPlayerPlatformLanding(b, gY);
      return b;
    });
    const deadEnemy = createBotInstance(6, true);
    resetActor(deadEnemy, 2000, 900, 'CYAN', -1);
    deadEnemy.isDead = true;
    const trackers = bots.map(createTracker);

    for (let f = 0; f < 480; f++) {
      for (let i = 0; i < bots.length; i++) {
        updateBotBrain(null, deadEnemy, gY, () => {}, bots[i], bots);
        checkPlayerPlatformLanding(bots[i], gY);
        updateTracker(trackers[i], worldW);
      }
    }
    const maxStall = Math.max(...trackers.map(t => t.maxStallFrames));
    const maxPin = Math.max(...trackers.map(t => t.maxBorderPinFrames));
    report.push(`A2_PATROL_6    maxStall=${maxStall} maxPin=${maxPin} perBotStall=[${trackers.map(t => t.maxStallFrames).join(',')}]`);
    assert.ok(maxStall <= 150, `A2_PATROL_6 maxStallFrames=${maxStall} > 150`);
    assert.ok(maxPin <= 60, `A2_PATROL_6 maxBorderPinFrames=${maxPin} > 60`);
  }

  // 4. Arenas 1, 3, 4, 5 (with stacked Tetris blocks) — 2 bots, 180f patrol + 180f pursuit
  const multiArenas = [
    { key: 'ARENA_1', spawns: [[970, 1740], [3820, 310]], enemyPos: [2000, 1800] },
    { key: 'ARENA_3', spawns: [[350, 900], [3600, 900]], enemyPos: [2200, 500] },
    { key: 'ARENA_4', spawns: [[400, 820], [2600, 820]], enemyPos: [1500, 620] },
    { key: 'ARENA_5', spawns: [[180, 1000], [1360, 1000]], enemyPos: [800, 600] }
  ];
  for (const cfg of multiArenas) {
    const arena = setupArena(cfg.key);
    if (cfg.key === 'ARENA_5') {
      applyArena5GridSnapshot({
        compact: 1,
        blocks: [
          [0, 1, 'p1', 'O_BLOCK', 'STEEL', 220, 220, '#eab308'],
          [0, 2, 'p1', 'O_BLOCK', 'STEEL', 220, 220, '#eab308'],
          [1, 1, 'p1', 'O_BLOCK', 'STEEL', 220, 220, '#eab308'],
          [1, 2, 'p1', 'O_BLOCK', 'STEEL', 220, 220, '#eab308'],
          [0, 6, 'p2', 'I_HORIZ_4', 'CONCRETE_CRACKED', 80, 80, '#00e5ff'],
          [0, 7, 'p2', 'I_HORIZ_4', 'CONCRETE_CRACKED', 80, 80, '#00e5ff'],
          [0, 8, 'p2', 'I_HORIZ_4', 'CONCRETE_CRACKED', 80, 80, '#00e5ff'],
          [0, 9, 'p2', 'I_HORIZ_4', 'CONCRETE_CRACKED', 80, 80, '#00e5ff'],
          [0, 12, 'p3', 'PILLAR_3', 'STEEL', 220, 220, '#0284c7'],
          [1, 12, 'p3', 'PILLAR_3', 'STEEL', 220, 220, '#0284c7'],
          [2, 12, 'p3', 'PILLAR_3', 'STEEL', 220, 220, '#0284c7']
        ],
        minFloorRow: 0, highestRowIndex: 2, totalBlocksDropped: 3
      });
    }
    const worldW = arena.width || 4000;
    const gY = getArenaGroundY(cfg.key, arena);
    const botA = createBotInstance(0, true); applyBotClassAndConfig(botA, 'STRIKER', 'ORANGE'); resetActor(botA, cfg.spawns[0][0], cfg.spawns[0][1], 'ORANGE', 1);
    const botB = createBotInstance(1, true); applyBotClassAndConfig(botB, 'STRIKER', 'ORANGE'); resetActor(botB, cfg.spawns[1][0], cfg.spawns[1][1], 'ORANGE', -1);
    const enemy = createBotInstance(2, true); resetActor(enemy, cfg.enemyPos[0], cfg.enemyPos[1], 'CYAN', -1);
    enemy.isDead = true;
    const bots = [botA, botB];
    const all = [enemy, botA, botB];
    const trackers = bots.map(createTracker);

    for (let f = 0; f < 360; f++) {
      if (f === 180) {
        enemy.isDead = false; enemy.hp = 100;
        enemy.x = cfg.enemyPos[0]; enemy.y = cfg.enemyPos[1];
      }
      if (!enemy.isDead) { enemy.x = cfg.enemyPos[0]; enemy.y = cfg.enemyPos[1]; enemy.vx = 0; enemy.vy = 0; enemy.hp = 100; }
      for (let i = 0; i < bots.length; i++) {
        updateBotBrain(null, enemy, gY, () => {}, bots[i], all);
        checkPlayerPlatformLanding(bots[i], gY);
        updateTracker(trackers[i], worldW);
      }
    }
    if (cfg.key === 'ARENA_5') arena5State.gridRows.clear();
    const maxStall = Math.max(...trackers.map(t => t.maxStallFrames));
    const maxPin = Math.max(...trackers.map(t => t.maxBorderPinFrames));
    report.push(`${cfg.key.padEnd(14)} maxStall=${maxStall} maxPin=${maxPin} perBotStall=[${trackers.map(t => t.maxStallFrames).join(',')}]`);
    assert.ok(maxStall <= 150, `${cfg.key} maxStallFrames=${maxStall} > 150`);
    assert.ok(maxPin <= 60, `${cfg.key} maxBorderPinFrames=${maxPin} > 60`);
  }

  const elapsedMs = Math.round(performance.now() - t0);
  console.log('=== BOT SOAK TEST REPORT ===');
  for (const line of report) console.log(line);
  console.log(`Total elapsed: ${elapsedMs} ms`);
  assert.ok(elapsedMs < 6000, `test-bot-soak.js exceeded 6000ms budget (${elapsedMs}ms)`);
  console.log('\n[SUKCES] Multi-arena bot soak test passed!');
}

run().catch((err) => {
  console.error('[BLAD TESTU BOT SOAK]', err);
  process.exit(1);
});
