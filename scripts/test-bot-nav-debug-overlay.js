// =========================================================================
// TEST-BOT-NAV-DEBUG-OVERLAY.JS
// Unit test for js/dev/botNavDebugOverlay.js (default OFF, zero-cost when OFF,
// A* path polyline, active waypoint marker, state labels, REMOTE/dead/NaN safety).
// =========================================================================

import assert from 'node:assert/strict';
import {
  isBotNavOverlayEnabled,
  setBotNavOverlayEnabled,
  toggleBotNavOverlay,
  drawBotNavDebugOverlay
} from '../js/dev/botNavDebugOverlay.js';
import { ensureArenaNavGraph, invalidateArenaNavGraphCache } from '../js/botNavRunner.js';

function createMockCtx() {
  const ops = [];
  const texts = [];
  let shadowBlurWrites = 0;
  let nanArgs = 0;

  const checkNums = (args) => {
    for (const a of args) {
      if (typeof a === 'number' && !Number.isFinite(a)) {
        nanArgs++;
      }
    }
  };

  const ctx = {
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '10px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    set shadowBlur(v) {
      if (v && v !== 0) shadowBlurWrites++;
    },
    get shadowBlur() {
      return 0;
    },
    save() { ops.push(['save']); },
    restore() { ops.push(['restore']); },
    beginPath() { ops.push(['beginPath']); },
    moveTo(...args) { checkNums(args); ops.push(['moveTo', ...args]); },
    lineTo(...args) { checkNums(args); ops.push(['lineTo', ...args]); },
    arc(...args) { checkNums(args); ops.push(['arc', ...args]); },
    stroke() { ops.push(['stroke']); },
    fill() { ops.push(['fill']); },
    fillRect(...args) { checkNums(args); ops.push(['fillRect', ...args]); },
    strokeRect(...args) { checkNums(args); ops.push(['strokeRect', ...args]); },
    fillText(text, ...args) {
      checkNums(args);
      texts.push(String(text));
      ops.push(['fillText', text, ...args]);
    }
  };

  return {
    ctx,
    ops,
    texts,
    get shadowBlurWrites() { return shadowBlurWrites; },
    get nanArgs() { return nanArgs; }
  };
}

// Seed a minimal real NavGraph into botNavRunner cache
invalidateArenaNavGraphCache();
const graph = ensureArenaNavGraph({
  arenaId: 'ARENA_2_TEST',
  worldWidth: 1600,
  worldHeight: 1200,
  worldMinY: 0,
  frameCounter: 1,
  platforms: [
    { x: 0, y: 800, w: 1600, h: 40, solid: true, oneWay: false },
    { x: 300, y: 650, w: 400, h: 20, solid: true, oneWay: true }
  ],
  solidRects: [],
  polygons: []
});
assert.ok(graph && graph.nodeCount >= 3, 'Expected minimal NavGraph with >= 3 nodes');

const pathNodes = new Int32Array(24);
pathNodes[0] = 0;
pathNodes[1] = 1;
pathNodes[2] = Math.min(2, graph.nodeCount - 1);

const sampleBots = [
  {
    active: true,
    isDead: false,
    botIndex: 0,
    team: 'CYAN',
    x: 200,
    y: 740,
    w: 24,
    h: 54,
    isTurboFlying: true,
    _brain: {
      state: 'COMBAT',
      navActive: true,
      navMode: 2,
      navPathNodes: pathNodes,
      navPathLen: 3,
      navPathCursor: 1,
      navWaypointX: graph.nodeX[1],
      navWaypointY: graph.nodeY[1],
      navWaypointStuckFrames: 20,
      navFuelRest: true,
      hasLos: true,
      navWantsTurbo: false
    }
  },
  {
    active: true,
    isDead: false,
    botIndex: 1,
    team: 'ORANGE',
    x: 600,
    y: 740,
    w: 24,
    h: 54,
    _brain: {
      state: 'PATROL',
      navActive: false,
      navMode: 1,
      navPathNodes: new Int32Array(24),
      navPathLen: 0,
      navPathCursor: 0,
      hasLos: false
    }
  },
  {
    active: true,
    isDead: true,
    botIndex: 2,
    team: 'ORANGE',
    x: 800,
    y: 740,
    w: 24,
    h: 54,
    _brain: { state: 'DEAD_SHOULD_SKIP' }
  },
  {
    active: true,
    isDead: false,
    botIndex: 3,
    team: 'CYAN',
    x: 900,
    y: 740,
    w: 24,
    h: 54
    // No _brain (remote MP bot)
  },
  {
    active: true,
    isDead: false,
    botIndex: 4,
    team: 'ORANGE',
    x: NaN,
    y: 740,
    w: 24,
    h: 54,
    _brain: { state: 'NAN_SHOULD_SKIP' }
  }
];

const camera = { x: 0, y: 0, zoom: 1, viewWidth: 1600, viewHeight: 1200 };

// 1. Default OFF: 0 ops on ctx
assert.equal(isBotNavOverlayEnabled(), false, 'Overlay must default to OFF');
const offMock = createMockCtx();
drawBotNavDebugOverlay(offMock.ctx, sampleBots, camera);
assert.equal(offMock.ops.length, 0, 'OFF overlay must perform exactly 0 canvas operations');

// 2. Toggle ON and draw
assert.equal(toggleBotNavOverlay(), true, 'toggleBotNavOverlay should enable overlay');
const onMock = createMockCtx();
drawBotNavDebugOverlay(onMock.ctx, sampleBots, camera);

assert.equal(onMock.shadowBlurWrites, 0, 'Overlay must never use shadowBlur');
assert.equal(onMock.nanArgs, 0, 'Overlay must never pass NaN to Canvas2D');

const saveCount = onMock.ops.filter((o) => o[0] === 'save').length;
const restoreCount = onMock.ops.filter((o) => o[0] === 'restore').length;
assert.equal(saveCount, 1, 'Overlay should call ctx.save() once');
assert.equal(restoreCount, 1, 'Overlay should call ctx.restore() once');

const hasPolyline = onMock.ops.some((o) => o[0] === 'lineTo') && onMock.ops.some((o) => o[0] === 'stroke');
assert.ok(hasPolyline, 'Overlay must draw A* path polyline and waypoint vector');

const hasWaypointArc = onMock.ops.some((o) => o[0] === 'arc');
assert.ok(hasWaypointArc, 'Overlay must draw waypoint marker ring');

assert.equal(onMock.texts.length, 3, 'Expected 3 labels (B1 active, B2 no-path, B4 remote); dead and NaN skipped');
assert.ok(onMock.texts[0].includes('B1/C [COMBAT] wp 2/3 STALL FUEL LOS TURBO'), `Unexpected B1 label: ${onMock.texts[0]}`);
assert.ok(onMock.texts[1].includes('B2/O [PATROL] wp -'), `Unexpected B2 label: ${onMock.texts[1]}`);
assert.ok(onMock.texts[2].includes('B4/C [REMOTE]'), `Unexpected B4 label: ${onMock.texts[2]}`);

// 3. Disable back to OFF -> 0 ops again
setBotNavOverlayEnabled(false);
const offAgain = createMockCtx();
drawBotNavDebugOverlay(offAgain.ctx, sampleBots, camera);
assert.equal(offAgain.ops.length, 0, 'Disabling overlay must return to 0 canvas operations');

console.log('PASS: test-bot-nav-debug-overlay.js');
