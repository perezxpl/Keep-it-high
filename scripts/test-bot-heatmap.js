// =========================================================================
// SCRIPTS/TEST-BOT-HEATMAP.JS
// Verification of zero-allocation learning NavGraph heatmaps:
// 1. Stamping, 1-hop falloff, clamp, TDM/FFA isolation
// 2. Decay rates (combat faster than danger), epsilon zeroing, reset,
//    automatic entity death/heavy-damage tracker, active hazard stamping
// 3. Real ARENA_2 death-zone avoidance, tactical flanking, soft-cost guarantee
// 4. 500x A* benchmark on ARENA_2 with active heatmap (< 50 ms)
// 5. Architecture, zero-import leaf, line-limit and query-weight guards
// ZERO EMOJIS.
// =========================================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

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
const { switchArena, ARENA_PLATFORMS } = await import('../js/obstacles.js');
const { getActiveArena } = await import('../js/arenas/index.js');
const { player } = await import('../js/player.js');
const { buildArenaNavGraph, findNavPath } = await import('../js/botNavGraph.js');
const {
  HEATMAP_WEIGHT_FLANK,
  HEATMAP_WEIGHT_PATROL,
  HEATMAP_WEIGHT_ENGAGE,
  ensureHeatmapCapacity,
  resetBotNavHeatmap,
  resolveHeatmapTeamIndex,
  stampHeatmapAtNode,
  decayBotNavHeatmap,
  tickBotNavHeatmap,
  getBotHeatmapQuery,
  getBotNavHeatmapBuffers,
  getBotNavHeatmapStats
} = await import('../js/botNavHeatmap.js');

function countLines(relPath) {
  const txt = fs.readFileSync(path.join(rootDir, relPath), 'utf8').replace(/\r?\n$/, '');
  return txt.length === 0 ? 0 : txt.split(/\r?\n/).length;
}

function buildArena2Graph() {
  switchArena('ARENA_2', player);
  const arena = getActiveArena();
  return buildArenaNavGraph({
    arenaId: 'ARENA_2',
    worldMinX: 0,
    worldWidth: arena.width,
    worldMinY: 0,
    worldHeight: arena.height,
    killY: 2700,
    acidY: 2600,
    botWidth: 26,
    botHeight: 72,
    platforms: ARENA_PLATFORMS.slice()
  });
}

function formatPathCoords(graph, buf, len) {
  const parts = [];
  for (let i = 0; i < len; i++) {
    const id = buf[i];
    parts.push(`#${id}(${Math.round(graph.nodeX[id])},${Math.round(graph.nodeY[id])})`);
  }
  return parts.join(' -> ');
}

function assertClose(actual, expected, eps, msg) {
  assert.ok(Math.abs(actual - expected) <= eps, `${msg}: expected ${expected}, got ${actual}`);
}

const g2 = buildArena2Graph();
assert.ok(g2 && g2.nodeCount >= 20, `ARENA_2 graph invalid (nodes=${g2?.nodeCount})`);

console.log('=== TEST 1: Stamping, 1-hop Falloff, Clamp & TDM/FFA Isolation ===');
{
  resetBotNavHeatmap('ARENA_2', g2.nodeCount);
  const hm = getBotNavHeatmapBuffers();
  assert.ok(hm.capacity >= g2.nodeCount, 'Capacity must cover nodeCount');
  assert.ok(hm.dangerT0 instanceof Float32Array && hm.costT0 instanceof Float32Array, 'Buffers must be Float32Array');

  // Pick a node with >= 2 distinct neighbors
  let testNode = -1;
  let testNbr = -1;
  for (let u = 0; u < g2.nodeCount; u++) {
    const s = g2.edgeOffset[u], e = g2.edgeOffset[u + 1];
    if (e - s >= 2) {
      for (let k = s; k < e; k++) {
        if (g2.edgeTo[k] !== u) { testNode = u; testNbr = g2.edgeTo[k]; break; }
      }
    }
    if (testNode >= 0) break;
  }
  assert.ok(testNode >= 0 && testNbr >= 0, 'Must find node with direct neighbor');

  // Stamp TDM team 0 death (+0.75)
  stampHeatmapAtNode(g2, testNode, 0, 0.75, false);
  assertClose(hm.dangerT0[testNode], 0.75, 1e-4, 'Primary node dangerT0');
  assertClose(hm.dangerT0[testNbr], 0.75 * 0.45, 1e-4, '1-hop neighbor dangerT0 falloff');
  assert.strictEqual(hm.dangerT1[testNode], 0, 'TDM dangerT0 must not leak into dangerT1');
  assert.strictEqual(hm.dangerFFA[testNode], 0, 'TDM dangerT0 must not leak into dangerFFA');
  assertClose(hm.costT0[testNode], 0.75, 1e-4, 'Pre-mixed costT0 must equal dangerT0');
  assert.strictEqual(hm.costT1[testNode], 0, 'Pre-mixed costT1 must stay 0');

  // Stamp TDM team 1 heavy damage (+0.28) and clamp overflow check
  stampHeatmapAtNode(g2, testNode, 0, 0.90, false);
  assertClose(hm.dangerT0[testNode], 1.0, 1e-4, 'dangerT0 must clamp to 1.0');
  stampHeatmapAtNode(g2, testNode, 1, 0.28, false);
  assertClose(hm.dangerT1[testNode], 0.28, 1e-4, 'dangerT1 must track team 1 independently');

  // Stamp FFA (+0.75) and combat (+0.45) -> costFFA = min(1.5, 0.75 + 0.65 * 0.45)
  stampHeatmapAtNode(g2, testNode, -1, 0.75, false);
  stampHeatmapAtNode(g2, testNode, -1, 0.45, true);
  assertClose(hm.dangerFFA[testNode], 0.75, 1e-4, 'dangerFFA primary');
  assertClose(hm.combatHeat[testNode], 0.45, 1e-4, 'combatHeat primary');
  assertClose(hm.combatHeat[testNbr], 0.45 * 0.45, 1e-4, 'combatHeat 1-hop neighbor');
  assertClose(hm.costFFA[testNode], 0.75 + 0.65 * 0.45, 1e-4, 'costFFA pre-mix');

  // Clamp combined cost to 1.5
  stampHeatmapAtNode(g2, testNode, 0, 1.0, true);
  assertClose(hm.combatHeat[testNode], 1.0, 1e-4, 'combatHeat must clamp to 1.0');
  assertClose(hm.costT0[testNode], 1.5, 1e-4, 'costT0 must clamp to 1.5');
  console.log(`[PASS] Test 1: node=#${testNode} nbr=#${testNbr} costT0=${hm.costT0[testNode].toFixed(2)} costT1=${hm.costT1[testNode].toFixed(2)} costFFA=${hm.costFFA[testNode].toFixed(2)}`);
}

console.log('\n=== TEST 2: Decay, Reset, Entity Tracker & Hazard Stamping ===');
{
  resetBotNavHeatmap('ARENA_2', g2.nodeCount);
  const hm = getBotNavHeatmapBuffers();
  stampHeatmapAtNode(g2, 0, 0, 1.0, false);
  stampHeatmapAtNode(g2, 0, 0, 1.0, true);

  for (let i = 0; i < 20; i++) decayBotNavHeatmap(g2.nodeCount);
  assert.ok(hm.combatHeat[0] < hm.dangerT0[0], `combatHeat (${hm.combatHeat[0].toFixed(3)}) must decay faster than dangerT0 (${hm.dangerT0[0].toFixed(3)})`);
  const midDanger = hm.dangerT0[0];
  const midCombat = hm.combatHeat[0];

  // Long decay zeroes tiny residuals (< 0.005)
  for (let i = 0; i < 400; i++) decayBotNavHeatmap(g2.nodeCount);
  assert.strictEqual(hm.dangerT0[0], 0, 'Danger residual must decay to exact 0');
  assert.strictEqual(hm.combatHeat[0], 0, 'Combat residual must decay to exact 0');
  assert.strictEqual(hm.costT0[0], 0, 'Cost buffer must decay to exact 0');
  assert.strictEqual(hm.hasAnyHeat, false, 'hasAnyHeat must become false when cleared');

  // Reset clears immediately
  stampHeatmapAtNode(g2, 1, 1, 0.9, false);
  resetBotNavHeatmap('ARENA_2', g2.nodeCount);
  assert.strictEqual(hm.dangerT1[1], 0, 'Reset must zero dangerT1');
  assert.strictEqual(hm.hasAnyHeat, false, 'Reset must clear hasAnyHeat');

  // Entity tracker: heavy hit (>= 25 HP) and death detection, guarded to 1 execution per frameTick
  const entCyan = { x: g2.nodeX[4], y: g2.nodeY[4] - 70, w: 24, h: 70, hp: 100, isDead: false, team: 'CYAN', active: true };
  tickBotNavHeatmap(g2, [entCyan], true, 10);
  assert.strictEqual(hm.hasAnyHeat, false, 'Initial entity registration must not stamp heat');

  // Same frameTick guard must ignore second call
  entCyan.hp = 60; // -40 HP (>= 25)
  tickBotNavHeatmap(g2, [entCyan], true, 10);
  assert.strictEqual(hm.hasAnyHeat, false, 'Same frameTick must be ignored by once-per-tick guard');

  // Next frame detects -40 HP heavy hit
  tickBotNavHeatmap(g2, [entCyan], true, 11);
  assert.ok(hm.hasAnyHeat && hm.costT0[4] > 0.25, `Heavy hit must stamp dangerT0+combat (got ${hm.costT0[4]})`);
  const afterHit = hm.costT0[4];

  // Death stamps additional +0.75 danger and +0.45 combat
  entCyan.hp = 0;
  entCyan.isDead = true;
  tickBotNavHeatmap(g2, [entCyan], true, 12);
  assert.ok(hm.costT0[4] > afterHit + 0.3, `Death must stamp heavy heat (before=${afterHit}, after=${hm.costT0[4]})`);

  // Decay triggers every 30 frames + active hazard stamping
  const beforeDecay = hm.combatHeat[4];
  const hazCtx = {
    activeSurfaceFires: [{ x: g2.nodeX[8], y: g2.nodeY[8], life: 120, dead: false }],
    barrels: [{ x: g2.nodeX[10] - 13, y: g2.nodeY[10] - 38, w: 26, h: 38, fuseTimer: 30, isDead: false, isExploding: false }],
    acidY: 2600
  };
  tickBotNavHeatmap(g2, [entCyan], true, 42, null, hazCtx);
  assert.ok(hm.combatHeat[4] < beforeDecay, 'Frame +30 must decay combatHeat');
  assert.ok(hm.combatHeat[8] > 0.2, `Active fire must stamp combatHeat (got ${hm.combatHeat[8]})`);
  assert.ok(hm.combatHeat[10] > 0.2, `Active barrel fuse must stamp combatHeat (got ${hm.combatHeat[10]})`);

  // Query weight profile test
  const dummyBrain = {};
  assert.strictEqual(getBotHeatmapQuery(0, true, 'FLANK', 1.0, 'ASSAULT', dummyBrain), HEATMAP_WEIGHT_FLANK);
  assert.strictEqual(dummyBrain._navHeatBuf, hm.costT0, 'TDM team 0 must read costT0');
  assert.strictEqual(getBotHeatmapQuery(1, true, 'PATROL', 0.3, 'ASSAULT', dummyBrain), HEATMAP_WEIGHT_FLANK, 'Low HP must escalate to FLANK weight');
  assert.strictEqual(dummyBrain._navHeatBuf, hm.costT1, 'TDM team 1 must read costT1');
  assert.strictEqual(getBotHeatmapQuery(-1, false, 'PATROL', 1.0, 'RECON', dummyBrain), HEATMAP_WEIGHT_PATROL * 1.15);
  assert.strictEqual(dummyBrain._navHeatBuf, hm.costFFA, 'FFA must read costFFA');
  assert.strictEqual(getBotHeatmapQuery(0, true, 'ENGAGE', 0.9, 'BREACHER', dummyBrain), HEATMAP_WEIGHT_ENGAGE * 0.85);
  assert.strictEqual(resolveHeatmapTeamIndex('CYAN', true), 0);
  assert.strictEqual(resolveHeatmapTeamIndex('ORANGE', true), 1);
  assert.strictEqual(resolveHeatmapTeamIndex('CYAN', false), -1);

  console.log(`[PASS] Test 2: after20Decays danger=${midDanger.toFixed(3)} combat=${midCombat.toFixed(3)} fireHeat=${hm.combatHeat[8].toFixed(2)} barrelHeat=${hm.combatHeat[10].toFixed(2)}`);
}

console.log('\n=== TEST 3: ARENA_2 Death-Zone Avoidance & Tactical Flanking ===');
{
  resetBotNavHeatmap('ARENA_2', g2.nodeCount);
  const hm = getBotNavHeatmapBuffers();
  const baseBuf = new Int32Array(256);
  const flankBuf = new Int32Array(256);
  const metaBase = {};
  const metaFlank = {};

  // Test across candidate long Arena 2 routes to pick a multi-route corridor
  const candidateRoutes = [
    [95, 2327, 3940, 2327],
    [260, 240, 3520, 740],
    [95, 2327, 1500, 920],
    [3940, 2327, 2000, 1580]
  ];

  let chosenRoute = null;
  for (const r of candidateRoutes) {
    resetBotNavHeatmap('ARENA_2', g2.nodeCount);
    const lBase = findNavPath(g2, r[0], r[1], r[2], r[3], baseBuf, 256, { outMeta: metaBase });
    if (lBase < 4 || !metaBase.found) continue;
    const baseCost = metaBase.totalCost;
    const midIdx = Math.floor(lBase / 2);
    const hotNode = baseBuf[midIdx];

    stampHeatmapAtNode(g2, hotNode, 0, 1.0, false);
    stampHeatmapAtNode(g2, hotNode, 0, 1.0, true);
    assertClose(hm.costT0[hotNode], 1.5, 1e-4, 'Hot middle node cost must reach 1.5');

    const lFlank = findNavPath(g2, r[0], r[1], r[2], r[3], flankBuf, 256, { outMeta: metaFlank }, hm.costT0, HEATMAP_WEIGHT_FLANK);
    assert.ok(lFlank >= 2 && metaFlank.found, 'Flank path must always be found (soft cost)');

    let avoided = true;
    for (let i = 0; i < lFlank; i++) {
      if (flankBuf[i] === hotNode) { avoided = false; break; }
    }
    if (avoided) {
      chosenRoute = { r, lBase, baseCost, hotNode, lFlank, flankCost: metaFlank.totalCost };
      break;
    }
  }

  assert.ok(chosenRoute !== null, 'Expected FLANK weight (560) to reroute around a hot death zone on at least one ARENA_2 route');
  console.log(`[ARENA_2 FLANK] hotNode=#${chosenRoute.hotNode}(${Math.round(g2.nodeX[chosenRoute.hotNode])},${Math.round(g2.nodeY[chosenRoute.hotNode])})`);
  console.log(`  baseline (${chosenRoute.lBase} nodes, cost=${chosenRoute.baseCost.toFixed(0)}): ${formatPathCoords(g2, baseBuf, chosenRoute.lBase)}`);
  console.log(`  flank    (${chosenRoute.lFlank} nodes, cost=${chosenRoute.flankCost.toFixed(0)}): ${formatPathCoords(g2, flankBuf, chosenRoute.lFlank)}`);

  // Soft-cost reachability guarantee: even if EVERY node on the map is saturated at max heat (1.5), A* must still return a path!
  for (let i = 0; i < g2.nodeCount; i++) {
    hm.dangerT0[i] = 1.0;
    hm.combatHeat[i] = 1.0;
    hm.costT0[i] = 1.5;
  }
  hm.hasAnyHeat = true;
  const r0 = chosenRoute.r;
  const lSat = findNavPath(g2, r0[0], r0[1], r0[2], r0[3], flankBuf, 256, { outMeta: metaFlank }, hm.costT0, HEATMAP_WEIGHT_FLANK);
  assert.ok(lSat >= 2 && metaFlank.found, 'Saturated heatmap must remain 100% soft-cost reachable (never null)');
  console.log(`[PASS] Test 3: soft-cost reachability verified under 100% saturated map (nodes=${lSat}, cost=${metaFlank.totalCost.toFixed(0)})`);
}

console.log('\n=== TEST 4: 500x A* Performance Benchmark with Active Heatmap (ARENA_2) ===');
{
  resetBotNavHeatmap('ARENA_2', g2.nodeCount);
  const hm = getBotNavHeatmapBuffers();
  // Populate ~30% of Arena 2 nodes with realistic battle heat
  for (let i = 0; i < g2.nodeCount; i += 3) {
    stampHeatmapAtNode(g2, i, 0, 0.75, false);
    stampHeatmapAtNode(g2, i, 0, 0.45, true);
  }
  const stats = getBotNavHeatmapStats();
  const pairs = [
    [3940, 2327, 2000, 1580],
    [95, 2327, 1500, 920],
    [450, 1614, 420, 1093],
    [3240, 2020, 3260, 1678],
    [260, 240, 3520, 740]
  ];
  const outBuf = new Int32Array(256);
  const meta = {};

  // Warmup
  for (let i = 0; i < 10; i++) {
    const p = pairs[i % pairs.length];
    findNavPath(g2, p[0], p[1], p[2], p[3], outBuf, 256, { outMeta: meta }, hm.costT0, HEATMAP_WEIGHT_FLANK);
  }

  const t0 = performance.now();
  for (let i = 0; i < 500; i++) {
    const p = pairs[i % pairs.length];
    const l = findNavPath(g2, p[0], p[1], p[2], p[3], outBuf, 256, { outMeta: meta }, hm.costT0, HEATMAP_WEIGHT_FLANK);
    assert.ok(l >= 1 && meta.found, `Heatmap benchmark query ${i} failed`);
  }
  const elapsed = performance.now() - t0;
  console.log(`[BENCH 500x A* + HEATMAP] hotNodes=${stats.hotNodes}/${g2.nodeCount} total=${elapsed.toFixed(2)}ms avg=${(elapsed / 500).toFixed(4)}ms/query`);
  assert.ok(elapsed < 50, `500x A* with active heatmap took ${elapsed.toFixed(2)}ms (limit < 50ms)`);

  // Ensure capacity reuse does not shrink or reallocate when resetting with smaller arena
  const capBefore = hm.capacity;
  ensureHeatmapCapacity(Math.max(10, g2.nodeCount - 10));
  assert.strictEqual(hm.capacity, capBefore, 'Capacity must be reused without reallocation');
}

console.log('\n=== TEST 5: Architecture, Import-Leaf & Line-Limit Guards ===');
{
  const hmSrc = fs.readFileSync(path.join(rootDir, 'js/botNavHeatmap.js'), 'utf8');
  assert.ok(!/^\s*import\s+/m.test(hmSrc), 'js/botNavHeatmap.js must have 0 imports');
  assert.ok(!/export\s+.*\s+from\s+/m.test(hmSrc), 'js/botNavHeatmap.js must have 0 re-exports');

  const gSrc = fs.readFileSync(path.join(rootDir, 'js/botNavGraph.js'), 'utf8');
  assert.ok(!/^\s*import\s+/m.test(gSrc), 'js/botNavGraph.js must have 0 imports');
  assert.ok(!/export\s+.*\s+from\s+/m.test(gSrc), 'js/botNavGraph.js must have 0 re-exports');
  const gLines = countLines('js/botNavGraph.js');
  assert.ok(gLines < 1100, `js/botNavGraph.js must stay < 1100 lines (got ${gLines})`);

  const rSrc = fs.readFileSync(path.join(rootDir, 'js/botNavRunner.js'), 'utf8');
  const rImports = rSrc.match(/^\s*import\s+/gm) || [];
  assert.strictEqual(rImports.length, 1, `js/botNavRunner.js must have exactly 1 import (got ${rImports.length})`);
  assert.ok(/from\s+['"]\.\/botNavGraph\.js['"]/.test(rSrc), 'js/botNavRunner.js must import only ./botNavGraph.js');
  assert.ok(!/export\s+.*\s+from\s+/m.test(rSrc), 'js/botNavRunner.js must have 0 re-exports');
  const rLines = countLines('js/botNavRunner.js');
  assert.ok(rLines <= 950, `js/botNavRunner.js must stay <= 950 lines (got ${rLines})`);

  const idxLines = countLines('index.html');
  assert.ok(idxLines <= 1484, `index.html must stay <= 1484 lines (got ${idxLines})`);

  const hmLines = countLines('js/botNavHeatmap.js');
  console.log(`[PASS] Test 5: botNavHeatmap=${hmLines}L (0 imports) botNavGraph=${gLines}/1100L (0 imports) botNavRunner=${rLines}/950L (1 import) index.html=${idxLines}/1484L`);
}

console.log('\nPASS: test-bot-heatmap.js');
