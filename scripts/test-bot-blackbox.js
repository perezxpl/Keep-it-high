// =========================================================================
// TEST-BOT-BLACKBOX.JS - Unit tests for js/dev/botBlackbox.js
// =========================================================================
import assert from 'node:assert/strict';
import {
  isBotBlackboxEnabled,
  setBotBlackboxEnabled,
  resetBotBlackbox,
  recordBotBlackboxTick,
  buildBotBlackboxReport,
  getBotBlackboxStats
} from '../js/dev/botBlackbox.js';

function makeBot(overrides = {}) {
  return {
    botIndex: 0,
    team: 'ORANGE',
    name: 'CPL. NOVA',
    x: 500,
    y: 800,
    vx: 0,
    vy: 0,
    onGround: true,
    jetFuel: 120,
    jetMax: 144,
    hp: 100,
    isDead: false,
    ...overrides
  };
}

function makeBrain(overrides = {}) {
  return {
    state: 'PATROL',
    navActive: true,
    navMode: 1,
    navEdgeType: 0,
    navPathNodes: new Int32Array([10, 11, 12, 13]),
    navPathLen: 4,
    navPathCursor: 1,
    navWaypointX: 600,
    navWaypointY: 800,
    navGoalX: 1200,
    navGoalY: 800,
    navEdgeStallFrames: 0,
    navEdgeStallFrom: 10,
    navEdgeStallTo: 11,
    navWaypointStuckFrames: 0,
    navFuelRest: false,
    navOvTimer: 0,
    navOvDir: 0,
    navDropExitDir: 0,
    navBanUntil: new Int32Array(16),
    hasLos: false,
    overheadBlocked: false,
    unstuckActionTimer: 0,
    verticalEscapeActive: false,
    borderBounceTimer: 0,
    ...overrides
  };
}

function makeKeys(overrides = {}) {
  return { left: false, right: false, up: false, down: false, ...overrides };
}

function run() {
  // Test 1: Disabled by default -> 0 incidents after 200 ticks
  resetBotBlackbox();
  setBotBlackboxEnabled(false);
  assert.equal(isBotBlackboxEnabled(), false, 'Should start disabled when explicitly OFF');
  {
    const bot = makeBot({ x: 500, y: 800 });
    const brain = makeBrain({ hasLos: false });
    const keys = makeKeys({ right: true });
    for (let f = 1; f <= 200; f++) {
      recordBotBlackboxTick(bot, brain, keys, 'arena-2', f);
    }
    const stats = getBotBlackboxStats();
    assert.equal(stats.incidentCount, 0, 'OFF mode must record 0 incidents');
    assert.equal(stats.recordedFrames, 0, 'OFF mode must record 0 frames');
  }

  // Test 2: WALL_PUSH (150 ticks at x=500, right=true, hasLos=false)
  resetBotBlackbox();
  setBotBlackboxEnabled(true);
  {
    const bot = makeBot({ botIndex: 1, name: 'SGT. WALL', x: 500, y: 800 });
    const brain = makeBrain({ hasLos: false, navActive: true });
    const keys = makeKeys({ right: true });
    for (let f = 1; f <= 150; f++) {
      recordBotBlackboxTick(bot, brain, keys, 'arena-2', f);
    }
    const stats = getBotBlackboxStats();
    assert.equal(stats.wallPush, 1, 'Expected 1 consolidated WALL_PUSH incident');
    assert.equal(stats.incidentCount, 1, 'Expected total incidentCount === 1');
  }

  // Test 3: OSCILLATION (180 ticks bouncing between x=1000 and x=1070, dirFlips >= 6, hasLos=false)
  resetBotBlackbox();
  setBotBlackboxEnabled(true);
  {
    const bot = makeBot({ botIndex: 2, name: 'CPL. BUZZ', x: 1000, y: 800 });
    const brain = makeBrain({ hasLos: false, navActive: true });
    const keys = makeKeys();
    for (let f = 1; f <= 180; f++) {
      const goingRight = (Math.floor(f / 15) % 2) === 0;
      keys.right = goingRight;
      keys.left = !goingRight;
      const phase = (f % 15) / 15;
      bot.x = goingRight ? (1000 + phase * 70) : (1070 - phase * 70);
      bot.vx = goingRight ? 3.5 : -3.5;
      recordBotBlackboxTick(bot, brain, keys, 'arena-2', f);
    }
    const stats = getBotBlackboxStats();
    assert.equal(stats.oscillation, 1, 'Expected 1 consolidated OSCILLATION incident');
    assert.equal(stats.wallPush, 0, 'OSCILLATION should not be classified as WALL_PUSH');
    assert.equal(stats.incidentCount, 1, 'OSCILLATION must consolidate into a single incident');
  }

  // Test 4: Normal traversal & combat strafe with LOS -> 0 false positives
  resetBotBlackbox();
  setBotBlackboxEnabled(true);
  {
    const runner = makeBot({ botIndex: 3, name: 'RUNNER', x: 200, y: 800 });
    const runnerBrain = makeBrain({ hasLos: false, navActive: true });
    const runnerKeys = makeKeys({ right: true });

    const strafer = makeBot({ botIndex: 4, name: 'STRAFER', x: 1000, y: 800 });
    const straferBrain = makeBrain({ state: 'ENGAGE', hasLos: true, navActive: false });
    const straferKeys = makeKeys();

    for (let f = 1; f <= 180; f++) {
      runner.x = 200 + (f / 180) * 1200;
      runner.vx = 5.0;
      recordBotBlackboxTick(runner, runnerBrain, runnerKeys, 'arena-2', f);

      const right = (Math.floor(f / 15) % 2) === 0;
      straferKeys.right = right;
      straferKeys.left = !right;
      strafer.x = right ? (1000 + ((f % 15) / 15) * 60) : (1060 - ((f % 15) / 15) * 60);
      recordBotBlackboxTick(strafer, straferBrain, straferKeys, 'arena-2', f);
    }
    const stats = getBotBlackboxStats();
    assert.equal(stats.incidentCount, 0, 'Normal traversal & LOS combat strafe must yield 0 incidents');
  }

  // Test 5: STALL_LOOP detection and full report sanity check
  resetBotBlackbox();
  setBotBlackboxEnabled(true);
  {
    const bot = makeBot({ botIndex: 0, name: 'CPL. STALL', x: 1420, y: 845 });
    const brain = makeBrain({ hasLos: false, navActive: true, navEdgeStallFrames: 82 });
    brain.navBanUntil[0] = 500;
    brain.navBanUntil[1] = 500;
    const keys = makeKeys({ left: true });
    for (let f = 1; f <= 150; f++) {
      recordBotBlackboxTick(bot, brain, keys, 'arena-2', f);
    }
    const stats = getBotBlackboxStats();
    assert.ok(stats.incidentCount >= 1, 'Expected at least 1 STALL_LOOP or WALL_PUSH incident');

    const report = buildBotBlackboxReport();
    assert.ok(report.includes('BOT BLACKBOX'), 'Report must include BOT BLACKBOX header');
    assert.ok(report.includes('PODSUMOWANIE PER BOT'), 'Report must include per-bot summary');
    assert.ok(report.includes('TOP 15 NAJCIEZSZYCH INCYDENTOW'), 'Report must include incidents section');
    assert.ok(report.includes('Slad (x,y):'), 'Report must include trail');
    assert.ok(!report.includes('NaN'), 'Report must not contain NaN');
    assert.ok(!report.includes('undefined'), 'Report must not contain undefined');
    assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(report), 'Report must not contain emojis');
  }

  // Test 6: STALL_LOOP false positive guard (activeBans=3 with high NetDisp or high LOS -> 0 STALL_LOOP)
  resetBotBlackbox();
  setBotBlackboxEnabled(true);
  {
    const escaper = makeBot({ botIndex: 1, name: 'ESCAPER', x: 500, y: 800 });
    const escBrain = makeBrain({ hasLos: false, navActive: true, navEdgeStallFrames: 80 });
    escBrain.navBanUntil[0] = 500; escBrain.navBanUntil[1] = 500; escBrain.navBanUntil[2] = 500;
    const escKeys = makeKeys({ right: true });

    const fighter = makeBot({ botIndex: 2, name: 'FIGHTER', x: 1800, y: 800 });
    const figBrain = makeBrain({ state: 'ENGAGE', hasLos: true, navActive: true, navEdgeStallFrames: 90 });
    figBrain.navBanUntil[0] = 500; figBrain.navBanUntil[1] = 500; figBrain.navBanUntil[2] = 500;
    const figKeys = makeKeys();

    for (let f = 1; f <= 150; f++) {
      escaper.x = 500 + (f / 150) * 420;
      escaper.vx = 2.8;
      recordBotBlackboxTick(escaper, escBrain, escKeys, 'arena-2', f);
      recordBotBlackboxTick(fighter, figBrain, figKeys, 'arena-2', f);
    }
    const stats = getBotBlackboxStats();
    assert.equal(stats.stallLoop, 0, 'Escaping bot (NetDisp>300px) and fighting bot (LOS=100%) must yield 0 STALL_LOOP incidents');
  }

  // Test 7: Vertical chimney yo-yo OSCILLATION vs single upward climb
  resetBotBlackbox();
  setBotBlackboxEnabled(true);
  {
    const yoyo = makeBot({ botIndex: 5, name: 'CHIMNEY', x: 163, y: 2255, onGround: false });
    const yoyoBrain = makeBrain({ hasLos: false, navActive: true, navFuelRest: false });
    const yoyoKeys = makeKeys({ up: true });

    const climber = makeBot({ botIndex: 6, name: 'CLIMBER', x: 300, y: 2255, onGround: false });
    const climberBrain = makeBrain({ hasLos: false, navActive: true, navFuelRest: false });
    const climberKeys = makeKeys({ up: true });

    for (let f = 1; f <= 180; f++) {
      const goingUp = (Math.floor(f / 30) % 2) === 0;
      const p = (f % 30) / 30;
      yoyo.x = 163 + p * 17;
      yoyo.y = goingUp ? (2255 - p * 405) : (1850 + p * 405);
      recordBotBlackboxTick(yoyo, yoyoBrain, yoyoKeys, 'arena-2', f);

      climber.y = 2255 - (f / 180) * 500;
      recordBotBlackboxTick(climber, climberBrain, climberKeys, 'arena-2', f);
    }
    const stats = getBotBlackboxStats();
    assert.equal(stats.oscillation, 1, 'Vertical chimney yo-yo must trigger exactly 1 OSCILLATION incident');
    assert.equal(stats.incidentCount, 1, 'Single upward climb (NetDisp=500px) must trigger 0 incidents');
  }

  // Reset to clean OFF state
  resetBotBlackbox();
  setBotBlackboxEnabled(false);

  console.log('test-bot-blackbox.js: ALL 7 TESTS PASSED');
}

run();
