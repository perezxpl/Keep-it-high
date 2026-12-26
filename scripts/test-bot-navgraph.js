// =========================================================================
// SCRIPTS/TEST-BOT-NAVGRAPH.JS
// Comprehensive verification of js/botNavGraph.js across real geometry of
// Arenas 1-5: build stats, connectivity, Arena 2 problem routes, right-wall
// Molotov fire escape, dynamic penalty detours, patrol targets, and 500x A*
// latency benchmark. ZERO EMOJIS.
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
const { applyArena5GridSnapshot } = await import('../js/arenas/arena5/state.js');
const { player } = await import('../js/player.js');
const {
  NAV_NODE_TYPE,
  NAV_EDGE_TYPE,
  NAV_EDGE_TYPE_NAMES,
  buildArenaNavGraph,
  resetDynamicPenalties,
  addHazardPenaltyCircle,
  addHazardPenaltyBox,
  findNearestNavNode,
  findNavPath,
  findSafeEscapeNode,
  getPatrolTargetNode,
  getNavGraphStats
} = await import('../js/botNavGraph.js');

// Guard: js/botNavGraph.js must be a pure leaf module with zero imports
{
  const src = fs.readFileSync(path.join(rootDir, 'js/botNavGraph.js'), 'utf8');
  assert.ok(!/^\s*import\s+/m.test(src), 'js/botNavGraph.js must contain zero static import statements');
  assert.ok(!/export\s+.*\s+from\s+/m.test(src), 'js/botNavGraph.js must contain zero re-exports');
  const lineCount = src.split('\n').length;
  assert.ok(lineCount < 1100, `js/botNavGraph.js should stay under 1100 lines (got ${lineCount})`);
}

function createArenaSnapshot(arenaKey, overrides = {}) {
  switchArena(arenaKey, player);
  const arena = getActiveArena();
  let killY = arena.height + 200;
  let acidY = undefined;
  if (arenaKey === 'ARENA_1') killY = 3620;
  else if (arenaKey === 'ARENA_2') { acidY = 2600; killY = 2700; }
  else if (arenaKey === 'ARENA_3') killY = 1300;
  else if (arenaKey === 'ARENA_4') killY = 1380;
  else if (arenaKey === 'ARENA_5') killY = 1300;

  return {
    arenaId: overrides.arenaId || arenaKey,
    worldMinX: 0,
    worldWidth: arena.width,
    worldMinY: arenaKey === 'ARENA_5' ? -2000 : 0,
    worldHeight: arenaKey === 'ARENA_5' ? 3200 : arena.height,
    killY,
    acidY,
    botWidth: 26,
    botHeight: 72,
    platforms: ARENA_PLATFORMS.slice(),
    ...overrides
  };
}

function pointInsideAnySolid(cx, feetY, halfW, bodyH, graph) {
  const minX = cx - halfW, maxX = cx + halfW, minY = feetY - bodyH, maxY = feetY - 20;
  for (const r of graph._geom.solidRects) {
    if (minX < r.maxX && maxX > r.minX && minY < r.maxY && maxY > r.minY) return r.id || 'rect';
  }
  return null;
}

function formatEdgePath(graph, outBuf, len) {
  const types = [];
  for (let i = 0; i < len - 1; i++) {
    const u = outBuf[i], v = outBuf[i + 1];
    for (let e = graph.edgeOffset[u]; e < graph.edgeOffset[u + 1]; e++) {
      if (graph.edgeTo[e] === v) {
        types.push(NAV_EDGE_TYPE_NAMES[graph.edgeType[e]]);
        break;
      }
    }
  }
  return types;
}

function assertPathEdgeIntegrity(graph, outBuf, len, label) {
  assert.ok(len >= 1, `${label}: expected path length >= 1`);
  for (let i = 0; i < len; i++) {
    const idx = outBuf[i];
    const x = graph.nodeX[idx], y = graph.nodeY[idx];
    assert.ok(x >= graph.worldMinX + graph.halfW + 13 && x <= graph.worldMaxX - graph.halfW - 13,
      `${label}: node ${idx} x=${x.toFixed(1)} out of world margins`);
    assert.ok(y < graph.lethalY, `${label}: node ${idx} y=${y.toFixed(1)} below lethalY=${graph.lethalY}`);
  }
  for (let i = 0; i < len - 1; i++) {
    const u = outBuf[i], v = outBuf[i + 1];
    let found = false;
    for (let e = graph.edgeOffset[u]; e < graph.edgeOffset[u + 1]; e++) {
      if (graph.edgeTo[e] === v) { found = true; break; }
    }
    assert.ok(found, `${label}: missing directed edge ${u} -> ${v}`);
  }
}

async function run() {
  console.log('=== SUITE 1: Build, Quality & Connectivity (Arena 1-5) ===');
  const graphs = {};
  const arenaKeys = ['ARENA_1', 'ARENA_2', 'ARENA_3', 'ARENA_4', 'ARENA_5'];
  const statsRows = [];

  for (const key of arenaKeys) {
    const snap = createArenaSnapshot(key);
    const coldGraph = buildArenaNavGraph(snap);
    const coldMs = coldGraph.buildTimeMs;
    buildArenaNavGraph(snap);
    const g = buildArenaNavGraph(snap);
    graphs[key] = g;
    const st = getNavGraphStats(g);
    statsRows.push(st);

    console.log(
      `[${key}] nodes=${st.nodeCount} edges=${st.edgeCount} ` +
      `(W=${st.walkEdges} D=${st.dropEdges} J=${st.jumpEdges} F=${st.flyEdges}) ` +
      `build=${st.buildTimeMs.toFixed(2)}ms (cold=${coldMs.toFixed(2)}ms) comps=${st.componentCount} main=${st.mainComponentPct}%`
    );

    assert.ok(st.buildTimeMs < 50, `${key}: warm buildTimeMs=${st.buildTimeMs.toFixed(2)} exceeded 50ms`);
    if (key === 'ARENA_5') {
      assert.ok(st.nodeCount >= 10, `ARENA_5 empty floor should have >= 10 nodes (got ${st.nodeCount})`);
    } else {
      assert.ok(st.nodeCount >= 30 && st.nodeCount <= 200, `${key}: nodeCount=${st.nodeCount} outside expected [30, 200]`);
    }

    for (let i = 0; i < g.nodeCount; i++) {
      const nx = g.nodeX[i], ny = g.nodeY[i];
      assert.ok(nx >= g.worldMinX + g.halfW + 13.5 && nx <= g.worldMaxX - g.halfW - 13.5,
        `${key}: node ${i} too close to world edge x=${nx}`);
      assert.ok(ny < g.lethalY, `${key}: node ${i} below lethalY=${g.lethalY} (y=${ny})`);
      const hitId = pointInsideAnySolid(nx, ny, g.halfW - 1, g.botHeight, g);
      assert.strictEqual(hitId, null, `${key}: node ${i} (${nx.toFixed(0)},${ny.toFixed(0)}) inside solid ${hitId}`);
    }

    let surfTotal = 0, surfMain = 0;
    for (let i = 0; i < g.nodeCount; i++) {
      if (g.nodeType[i] !== NAV_NODE_TYPE.AIR_PORTAL) {
        surfTotal++;
        if (g.nodeComponent[i] === g.mainComponentId) surfMain++;
      }
    }
    const surfPct = surfTotal > 0 ? (surfMain / surfTotal) * 100 : 100;
    assert.ok(surfPct >= 90, `${key}: surface main-component connectivity ${surfPct.toFixed(1)}% < 90%`);
  }

  // Stacked Arena 5 with Tetris blocks
  {
    switchArena('ARENA_5', player);
    const sampleBlocks = [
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
    ];
    applyArena5GridSnapshot({ compact: 1, blocks: sampleBlocks, minFloorRow: 0, highestRowIndex: 2, totalBlocksDropped: 3 });
    const arena5 = getActiveArena();
    const g5s = buildArenaNavGraph({
      arenaId: 'ARENA_5_STACKED', worldMinX: 0, worldWidth: arena5.width,
      worldMinY: -2000, worldHeight: 3200, killY: 1300, botWidth: 26, botHeight: 72,
      platforms: ARENA_PLATFORMS.slice()
    });
    graphs.ARENA_5_STACKED = g5s;
    const st = getNavGraphStats(g5s);
    console.log(
      `[ARENA_5_STACKED] nodes=${st.nodeCount} edges=${st.edgeCount} ` +
      `(W=${st.walkEdges} D=${st.dropEdges} J=${st.jumpEdges} F=${st.flyEdges}) ` +
      `build=${st.buildTimeMs.toFixed(2)}ms comps=${st.componentCount} main=${st.mainComponentPct}%`
    );
    assert.ok(st.buildTimeMs < 50, `ARENA_5_STACKED buildTimeMs=${st.buildTimeMs.toFixed(2)} exceeded 50ms`);
    assert.ok(st.mainComponentPct >= 90, `ARENA_5_STACKED connectivity ${st.mainComponentPct}% < 90%`);
  }

  console.log('\n=== SUITE 2: Arena 2 Critical Real-World Routes ===');
  const g2 = graphs.ARENA_2;
  const outBuf = new Int32Array(256);
  const meta = {};

  // Route 1: Bottom-right corner -> center & upper pipes
  {
    const lenC = findNavPath(g2, 3940, 2327, 2000, 1580, outBuf, 256, { outMeta: meta });
    assertPathEdgeIntegrity(g2, outBuf, lenC, 'A2 R1a corner->center');
    assert.ok(meta.found, 'A2 R1a must find path');
    assert.ok(meta.nextX < 3940 || meta.nextY < 2280, `A2 R1a must move away from right wall (next=${meta.nextX.toFixed(0)},${meta.nextY.toFixed(0)})`);
    console.log(`[A2 R1a] corner->center len=${lenC} first=${meta.firstEdgeName} next=(${meta.nextX.toFixed(0)},${meta.nextY.toFixed(0)})`);

    const lenU = findNavPath(g2, 3940, 2327, 3150, 340, outBuf, 256, { outMeta: meta });
    assertPathEdgeIntegrity(g2, outBuf, lenU, 'A2 R1b corner->upper');
    assert.ok(meta.found, 'A2 R1b must find path');
    console.log(`[A2 R1b] corner->upper len=${lenU} first=${meta.firstEdgeName} edges=${formatEdgePath(g2, outBuf, lenU).join(',')}`);
  }

  // Route 2: Bottom-left shaft (x~95, y~2327) -> center (must FLY above vertical pipe y<=1478)
  {
    const lenS = findNavPath(g2, 95, 2327, 1500, 920, outBuf, 256, { outMeta: meta });
    assertPathEdgeIntegrity(g2, outBuf, lenS, 'A2 R2 shaft->center');
    assert.ok(meta.found, 'A2 R2 must find path out of left shaft');
    let minY = Infinity;
    let hasFly = false;
    for (let i = 0; i < lenS; i++) {
      if (g2.nodeY[outBuf[i]] < minY) minY = g2.nodeY[outBuf[i]];
    }
    const edgeTypes = formatEdgePath(g2, outBuf, lenS);
    hasFly = edgeTypes.includes('FLY');
    assert.ok(hasFly, 'A2 R2 must use FLY edge to climb out of left shaft');
    assert.ok(minY <= 1478, `A2 R2 must climb above TUNNEL_DSW_V1_LEFT top (minY=${minY.toFixed(0)})`);
    console.log(`[A2 R2] shaft->center len=${lenS} minY=${minY.toFixed(0)} edges=${edgeTypes.join(',')}`);
  }

  // Route 3: Under Duct-W / PIPE_02_H1 -> above
  {
    const lenP2 = findNavPath(g2, 450, 1614, 420, 1093, outBuf, 256, { outMeta: meta });
    assertPathEdgeIntegrity(g2, outBuf, lenP2, 'A2 R3a under PIPE_02_H1 -> top');
    assert.ok(meta.found, 'A2 R3a must find path');
    console.log(`[A2 R3a] under PIPE_02_H1 len=${lenP2} edges=${formatEdgePath(g2, outBuf, lenP2).join(',')}`);

    const lenDW = findNavPath(g2, 450, 1093, 420, 673, outBuf, 256, { outMeta: meta });
    assertPathEdgeIntegrity(g2, outBuf, lenDW, 'A2 R3b under Duct-W -> top');
    assert.ok(meta.found, 'A2 R3b must find path');
    console.log(`[A2 R3b] under Duct-W len=${lenDW} edges=${formatEdgePath(g2, outBuf, lenDW).join(',')}`);
  }

  // Route 4: Under elbow PIPE_08_H1 -> top of PIPE_08_H1 (must exit via OPEN LEFT side x < 2966)
  {
    const lenE8 = findNavPath(g2, 3240, 2020, 3260, 1678, outBuf, 256, { outMeta: meta });
    assertPathEdgeIntegrity(g2, outBuf, lenE8, 'A2 R4 elbow PIPE_08_H1');
    assert.ok(meta.found, 'A2 R4 must find path');
    let minX = Infinity;
    for (let i = 0; i < lenE8; i++) {
      if (g2.nodeX[outBuf[i]] < minX) minX = g2.nodeX[outBuf[i]];
    }
    assert.ok(minX < 2966, `A2 R4 must exit left of PIPE_08_H1 (minX=${minX.toFixed(0)} vs 2966)`);
    console.log(`[A2 R4] under PIPE_08_H1 len=${lenE8} minX=${minX.toFixed(0)} edges=${formatEdgePath(g2, outBuf, lenE8).join(',')}`);
  }

  console.log('\n=== SUITE 3: Fire Escape at Arena 2 Right Wall & Left Shaft ===');
  {
    resetDynamicPenalties(g2);
    addHazardPenaltyBox(g2, 3680, 2240, 4000, 2340, 1200);
    const esc = findSafeEscapeNode(g2, 3920, 2327, 160);
    assert.strictEqual(esc.found, true, 'Must find safe escape node from right-wall fire');
    assert.strictEqual(g2.nodePenalty[esc.nodeIndex], 0, 'Escape node must have penalty === 0');
    assert.ok(esc.x < 3680 || esc.y < 2200, `Escape node must exit left of fire or upward (got ${esc.x.toFixed(0)},${esc.y.toFixed(0)})`);
    assert.ok(esc.x <= 3960, `Escape node must stay away from right wall (got ${esc.x.toFixed(0)})`);
    const lenEsc = findNavPath(g2, 3920, 2327, esc.x, esc.y, outBuf, 256, { outMeta: meta });
    assert.ok(lenEsc >= 1 && meta.found, 'Path to right-wall escape node must exist');
    console.log(`[FIRE RIGHT] escape node=${esc.nodeIndex} (${esc.x.toFixed(0)},${esc.y.toFixed(0)}) edge=${esc.edgeName} dist=${esc.dist.toFixed(0)} hops=${esc.hopCount}`);

    resetDynamicPenalties(g2);
    addHazardPenaltyBox(g2, 0, 2240, 210, 2340, 1200);
    const escL = findSafeEscapeNode(g2, 95, 2327, 160);
    assert.strictEqual(escL.found, true, 'Must find safe escape node from left-shaft fire');
    assert.strictEqual(g2.nodePenalty[escL.nodeIndex], 0, 'Left escape node must have penalty === 0');
    assert.ok(escL.y < 2240 || escL.x > 210, `Left escape must leave fire box (got ${escL.x.toFixed(0)},${escL.y.toFixed(0)})`);
    console.log(`[FIRE LEFT] escape node=${escL.nodeIndex} (${escL.x.toFixed(0)},${escL.y.toFixed(0)}) edge=${escL.edgeName} dist=${escL.dist.toFixed(0)} hops=${escL.hopCount}`);
    resetDynamicPenalties(g2);
  }

  console.log('\n=== SUITE 4: Dynamic Detour, Patrol Targets, Determinism & 500x A* Benchmark ===');
  {
    // Dynamic detour around hazard circle on Arena 2 bottom floor
    resetDynamicPenalties(g2);
    const lenBase = findNavPath(g2, 2900, 2327, 3900, 2327, outBuf, 256, { outMeta: meta });
    assert.ok(meta.found && lenBase >= 2, 'Base floor path must exist');
    const baseCost = meta.totalCost;
    addHazardPenaltyCircle(g2, 3400, 2310, 160, 4000);
    const lenDetour = findNavPath(g2, 2900, 2327, 3900, 2327, outBuf, 256, { outMeta: meta });
    assert.ok(meta.found && lenDetour >= 2, 'Detour path must still exist');
    assert.ok(meta.usedHazardFallback === false || meta.totalCost > baseCost,
      'Hazard penalty must alter route or increase cost');
    console.log(`[DETOUR A2] baseCost=${baseCost.toFixed(0)} -> detourCost=${meta.totalCost.toFixed(0)} usedFallback=${meta.usedHazardFallback}`);
    resetDynamicPenalties(g2);

    // Dynamic block avoidance on Arena 5 stacked
    const g5s = graphs.ARENA_5_STACKED;
    resetDynamicPenalties(g5s);
    const len5Base = findNavPath(g5s, 100, 1200, 1500, 1200, outBuf, 256, { outMeta: meta });
    assert.ok(len5Base >= 2 && meta.found, 'A5 stacked base path must exist');
    const cost5Base = meta.totalCost;
    addHazardPenaltyBox(g5s, 650, 1100, 950, 1220, 1500);
    const len5Det = findNavPath(g5s, 100, 1200, 1500, 1200, outBuf, 256, { outMeta: meta });
    assert.ok(len5Det >= 2 && meta.found, 'A5 stacked detour path must exist');
    assert.ok(meta.totalCost > cost5Base || !meta.usedHazardFallback, 'A5 hazard box must reroute or penalize');
    resetDynamicPenalties(g5s);

    // Patrol targets across all arenas
    for (const key of arenaKeys) {
      const g = graphs[key];
      const p1 = getPatrolTargetNode(g, g.nodeX[0], g.nodeY[0], 0, -1, 250);
      assert.ok(p1 >= 0 && p1 < g.nodeCount, `${key}: invalid patrol target p1`);
      assert.strictEqual(g.nodePenalty[p1], 0, `${key}: patrol target must be safe`);
      const p2 = getPatrolTargetNode(g, g.nodeX[p1], g.nodeY[p1], 0, p1, 250);
      assert.ok(p2 >= 0 && p2 !== p1, `${key}: sequential patrol target must differ`);
    }

    // Determinism + 500x A* benchmark on Arena 2
    const pairs = [
      [3940, 2327, 2000, 1580],
      [95, 2327, 1500, 920],
      [450, 1614, 420, 1093],
      [3240, 2020, 3260, 1678],
      [260, 240, 3520, 740]
    ];
    const refBuf = new Int32Array(256);
    const refLen = findNavPath(g2, pairs[0][0], pairs[0][1], pairs[0][2], pairs[0][3], refBuf, 256, { outMeta: meta });
    const t0 = performance.now();
    for (let i = 0; i < 500; i++) {
      const p = pairs[i % pairs.length];
      const l = findNavPath(g2, p[0], p[1], p[2], p[3], outBuf, 256, { outMeta: meta });
      assert.ok(l >= 1 && meta.found, `Benchmark query ${i} failed`);
      if (i % pairs.length === 0) {
        assert.strictEqual(l, refLen, 'A* must be deterministic');
        for (let k = 0; k < l; k++) assert.strictEqual(outBuf[k], refBuf[k], 'A* path nodes must match identically');
      }
    }
    const elapsed = performance.now() - t0;
    console.log(`[BENCH 500x A*] total=${elapsed.toFixed(2)}ms avg=${(elapsed / 500).toFixed(4)}ms/query`);
    assert.ok(elapsed < 50, `500x A* took ${elapsed.toFixed(2)}ms (limit < 50ms)`);
  }

  console.log('\n=== SUITE 5: Mobile Startup Perf Guard (A* Frame Budget & drawPlayer Canvas2D) ===');
  {
    const {
      NAV_MODE,
      updateBotNavRunner,
      invalidateArenaNavGraphCache,
      resetBotNavState,
      getNavRunnerPerfStats,
      resetNavRunnerPerfStats
    } = await import('../js/botNavRunner.js');
    const { drawPlayer } = await import('../js/player/renderer.js');
    const { camera } = await import('../js/camera.js');
    const { WEAPONS } = await import('../js/weapons/transform.js');
    const { createBotInstance, balanceBotClasses } = await import('../js/bot.js');

    // 5a. Simultaneous 5-bot start on Arena 2: strict <= 1 A* search per frame
    const snap2 = createArenaSnapshot('ARENA_2');
    invalidateArenaNavGraphCache();
    resetNavRunnerPerfStats();
    const starts = [[300, 1100], [900, 1500], [2000, 2200], [3200, 2200], [3800, 2200]];
    const brains = starts.map(() => {
      const br = {};
      resetBotNavState(br);
      return br;
    });
    const targets = starts.map(([x, y]) => ({ x, y, w: 24, h: 70, onGround: true, isJumping: false, jetFuel: 144, jetMax: 144 }));

    let maxAstarInFrame = 0;
    let totalAstar = 0;
    for (let f = 0; f < 30; f++) {
      const prevTotal = getNavRunnerPerfStats().totalAstarCount;
      for (let i = 0; i < 5; i++) {
        updateBotNavRunner(
          targets[i],
          brains[i],
          { ...snap2, frameCounter: f },
          { mode: NAV_MODE.PURSUIT, goalX: 2000, goalY: 960, botIndex: i, frameCounter: f, hasJetpack: true, safeUnderFeet: 0 }
        );
      }
      const frameAstar = getNavRunnerPerfStats().totalAstarCount - prevTotal;
      if (frameAstar > maxAstarInFrame) maxAstarInFrame = frameAstar;
      totalAstar += frameAstar;
    }
    const allHavePaths = brains.every(br => br.navPathLen > 0);
    console.log(`[A* BUDGET] maxPerFrame=${maxAstarInFrame} total30Frames=${totalAstar} allHavePaths=${allHavePaths}`);
    assert.ok(maxAstarInFrame <= 1, `Expected <= 1 A* search per frame on 5-bot start, got ${maxAstarInFrame}`);
    assert.ok(allHavePaths, 'All 5 bots must acquire valid NavGraph paths within 30 frames');

    // 5b. drawPlayer x 6 characters Canvas2D overhead guard (post-warmup steady state)
    const gradObj = { addColorStop() {} };
    const counts = { save: 0, restore: 0, linGrad: 0, radGrad: 0, shadowPos: 0, nanArgs: 0 };
    const checkFinite = (args) => {
      for (let i = 0; i < args.length; i++) {
        if (typeof args[i] === 'number' && !Number.isFinite(args[i])) counts.nanArgs++;
      }
    };
    const mockCtx = {
      font: '10px monospace', textAlign: 'left', textBaseline: 'alphabetic', imageSmoothingEnabled: true,
      fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', globalAlpha: 1,
      globalCompositeOperation: 'source-over', filter: 'none',
      _sb: 0, get shadowBlur() { return this._sb; }, set shadowBlur(v) { if (v > 0) counts.shadowPos++; this._sb = v; },
      save() { counts.save++; }, restore() { counts.restore++; },
      createLinearGradient() { counts.linGrad++; return gradObj; },
      createRadialGradient() { counts.radGrad++; return gradObj; },
      createPattern() { return {}; },
      beginPath() {}, closePath() {},
      moveTo(...a) { checkFinite(a); }, lineTo(...a) { checkFinite(a); },
      quadraticCurveTo(...a) { checkFinite(a); }, bezierCurveTo(...a) { checkFinite(a); },
      arc(...a) { checkFinite(a); }, ellipse(...a) { checkFinite(a); },
      rect(...a) { checkFinite(a); }, roundRect(...a) { checkFinite(a); },
      fill() {}, stroke() {}, fillRect(...a) { checkFinite(a); }, strokeRect(...a) { checkFinite(a); }, clearRect(...a) { checkFinite(a); },
      fillText() {}, strokeText() {}, measureText() { return { width: 40 }; }, drawImage() {}, clip() {},
      translate(...a) { checkFinite(a); }, rotate(...a) { checkFinite(a); }, scale(...a) { checkFinite(a); },
      setTransform() {}, resetTransform() {}, getTransform() { return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }; },
      setLineDash() {}, getLineDash() { return []; }
    };

    camera.x = 1200; camera.y = 600; camera.zoom = 0.72;
    camera.viewWidth = 1115 / 0.72; camera.viewHeight = 478 / 0.72;
    const testBots = [0, 1, 2, 3, 4].map(i => createBotInstance(i, true));
    balanceBotClasses(player, testBots, 'TDM');
    const chars = [player, ...testBots];
    chars.forEach((c, i) => {
      c.x = 1500 + i * 150; c.y = 950; c.vx = i % 2 === 0 ? 3.2 : -2.8; c.vy = 0;
      c.onGround = true; c.isJumping = false; c.isDead = false; c.hp = 100; c.maxHp = 100;
      c.hasVest = true; c.hasHelmet = true; c.currentGroundY = 1020;
      c.currentWeapon = i % 2 === 0 ? WEAPONS.AK47 : WEAPONS.M4A1;
      c.facing = i % 2 === 0 ? 1 : -1; c.aimX = c.x + c.facing * 200; c.aimY = c.y + 18;
      c.isJetpacking = (i === 1 || i === 4); c.jetFuel = 120; c.jetMax = 144;
    });

    // Warm up gradient caches across 2 frames
    for (let f = 0; f < 2; f++) {
      for (let i = 0; i < chars.length; i++) drawPlayer(mockCtx, 1600, chars[i]);
    }
    counts.save = 0; counts.restore = 0; counts.linGrad = 0; counts.radGrad = 0; counts.shadowPos = 0; counts.nanArgs = 0;
    for (let i = 0; i < chars.length; i++) drawPlayer(mockCtx, 1600, chars[i]);

    console.log(`[DRAW 6 CHARS] save=${counts.save} restore=${counts.restore} linGrad=${counts.linGrad} radGrad=${counts.radGrad} shadowPos=${counts.shadowPos} nan=${counts.nanArgs}`);
    assert.strictEqual(counts.save, counts.restore, 'drawPlayer save/restore must stay balanced');
    assert.strictEqual(counts.nanArgs, 0, 'drawPlayer must not emit NaN/Infinity canvas args');
    assert.strictEqual(counts.shadowPos, 0, 'drawPlayer must not use shadowBlur > 0');
    assert.strictEqual(counts.radGrad, 0, 'drawPlayer must not allocate radial gradients');
    assert.ok(counts.linGrad <= 50, `drawPlayer x6 linearGradient regression: ${counts.linGrad} > 50 (baseline was 158)`);
    assert.ok(counts.save <= 175, `drawPlayer x6 save/restore regression: ${counts.save} > 175 (baseline was 182)`);
  }

  console.log('\n=== SUITE 6: Arena 2 Strict Edge Geometry & 3 Recording Scenarios ===');
  {
    const { ARENA_2_CONFIG } = await import('../js/arenas/arena2.js');
    const { checkPlayerPlatformLanding } = await import('../js/obstacles.js');
    const { ensureBotBrainState } = await import('../js/botSensors.js');
    const { resetBotMobilityState } = await import('../js/botMobility.js');
    const { invalidateArenaNavGraphCache } = await import('../js/botNavRunner.js');
    const { createBotInstance, applyBotClassAndConfig, updateBotBrain } = await import('../js/bot.js');
    const { deathmatchState, DEATHMATCH_PHASES, setDeathmatchMode, DEATHMATCH_MODES } = await import('../js/deathmatch/state.js');

    const segHitAABB = (ax, ay, bx, by, minX, minY, maxX, maxY) => {
      let t0 = 0, t1 = 1;
      const dx = bx - ax, dy = by - ay;
      if (Math.abs(dx) <= 1e-8) { if (ax < minX || ax > maxX) return false; }
      else { let r1 = (minX - ax) / dx, r2 = (maxX - ax) / dx; if (r1 > r2) { const t = r1; r1 = r2; r2 = t; } t0 = Math.max(t0, r1); t1 = Math.min(t1, r2); if (t0 > t1) return false; }
      if (Math.abs(dy) <= 1e-8) { if (ay < minY || ay > maxY) return false; }
      else { let r1 = (minY - ay) / dy, r2 = (maxY - ay) / dy; if (r1 > r2) { const t = r1; r1 = r2; r2 = t; } t0 = Math.max(t0, r1); t1 = Math.min(t1, r2); if (t0 > t1) return false; }
      return t0 <= t1;
    };
    const ptInPoly = (px, py, poly) => {
      let inside = false;
      for (let i = 0, n = poly.length, j = n - 1; i < n; j = i++) {
        const xi = poly[i].x, yi = poly[i].y, xj = poly[j].x, yj = poly[j].y;
        if (((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi) + xi)) inside = !inside;
      }
      return inside;
    };
    const boxHitPoly = (minX, minY, maxX, maxY, poly, b) => {
      if (maxX <= b.minX || minX >= b.maxX || maxY <= b.minY || minY >= b.maxY) return false;
      if (ptInPoly(minX, minY, poly) || ptInPoly(maxX, minY, poly) || ptInPoly(minX, maxY, poly) || ptInPoly(maxX, maxY, poly) || ptInPoly((minX + maxX) * 0.5, (minY + maxY) * 0.5, poly)) return true;
      for (let i = 0, n = poly.length; i < n; i++) {
        const a = poly[i], c = poly[(i + 1) % n];
        if (a.x > minX && a.x < maxX && a.y > minY && a.y < maxY) return true;
        if (segHitAABB(a.x, a.y, c.x, c.y, minX, minY, maxX, maxY)) return true;
      }
      return false;
    };
    const checkGeomEdge = (ax, ay, bx, by, geom, isStartSlope, isEndSlope) => {
      const halfW = geom.halfW - 1, bodyH = geom.botHeight, dist = Math.hypot(bx - ax, by - ay);
      const steps = Math.max(6, Math.ceil(dist / 4));
      for (let s = 1; s < steps; s++) {
        const t = s / steps, cx = ax + (bx - ax) * t, fy = ay + (by - ay) * t;
        const minX = cx - halfW, maxX = cx + halfW, minY = fy - bodyH + 1, maxY = fy - 3;
        for (const r of geom.solidRects) {
          if (minX < r.maxX && maxX > r.minX && minY < r.maxY && maxY > r.minY) return `RECT:${r.id}`;
        }
        const bodyMaxY = fy - 16;
        for (const p of geom.polygons) {
          if (boxHitPoly(minX, minY, maxX, bodyMaxY, p.polygon, p.bounds)) return `POLY_BODY:${p.id}`;
          const nearSlopeEnd = (isStartSlope && t * dist <= 24) || (isEndSlope && (1 - t) * dist <= 24);
          if (!nearSlopeEnd && boxHitPoly(minX, bodyMaxY, maxX, maxY, p.polygon, p.bounds)) return `POLY_FEET:${p.id}`;
        }
      }
      return null;
    };

    // 6a. Scan EVERY DROP, JUMP, FLY edge on Arena 2 for ZERO violations
    const a2Snap = createArenaSnapshot('ARENA_2');
    const g2Strict = buildArenaNavGraph(a2Snap);
    let illegalDrop = 0, illegalJump = 0, illegalFly = 0;
    const samples = [];
    for (let u = 0; u < g2Strict.nodeCount; u++) {
      const ax = g2Strict.nodeX[u], ay = g2Strict.nodeY[u], uSlope = g2Strict.nodeType[u] === NAV_NODE_TYPE.SLOPE;
      for (let e = g2Strict.edgeOffset[u]; e < g2Strict.edgeOffset[u + 1]; e++) {
        const v = g2Strict.edgeTo[e], et = g2Strict.edgeType[e];
        if (et === NAV_EDGE_TYPE.WALK) continue;
        const bx = g2Strict.nodeX[v], by = g2Strict.nodeY[v], vSlope = g2Strict.nodeType[v] === NAV_NODE_TYPE.SLOPE;
        let bad = null;
        if (et === NAV_EDGE_TYPE.JUMP) {
          const peakLift = Math.max(46, Math.min(130, 56 + Math.max(0, ay - by) * 0.45));
          const topY = Math.min(ay, by) - peakLift;
          let px = ax, py = ay;
          for (let k = 1; k <= 5; k++) {
            const t = k / 5, nx = ax + (bx - ax) * t, linY = ay + (by - ay) * t, ny = linY - 4 * t * (1 - t) * (linY - topY);
            bad = checkGeomEdge(px, py, nx, ny, g2Strict._geom, k === 1 && uSlope, k === 5 && vSlope);
            if (bad) break;
            px = nx; py = ny;
          }
        } else {
          bad = checkGeomEdge(ax, ay, bx, by, g2Strict._geom, uSlope, vSlope);
        }
        if (bad) {
          if (et === NAV_EDGE_TYPE.DROP) illegalDrop++;
          else if (et === NAV_EDGE_TYPE.JUMP) illegalJump++;
          else illegalFly++;
          if (samples.length < 5) samples.push(`${NAV_EDGE_TYPE_NAMES[et]} ${u}(${Math.round(ax)},${Math.round(ay)})->${v}(${Math.round(bx)},${Math.round(by)}) ${bad}`);
        }
      }
    }
    console.log(`[A2 STRICT AUDIT] illegal DROP=${illegalDrop} JUMP=${illegalJump} FLY=${illegalFly}` + (samples.length ? ` samples=${samples.join('; ')}` : ''));
    assert.strictEqual(illegalDrop, 0, `Arena 2 must have 0 illegal DROP edges (${samples.join('; ')})`);
    assert.strictEqual(illegalJump, 0, `Arena 2 must have 0 illegal JUMP edges (${samples.join('; ')})`);
    assert.strictEqual(illegalFly, 0, `Arena 2 must have 0 illegal FLY edges (${samples.join('; ')})`);

    // 6b. All 8 Arena 2 spawns must be mutually reachable
    const spawns2 = ARENA_2_CONFIG.spawns;
    assert.strictEqual(spawns2.length, 8, 'Expected 8 Arena 2 spawns');
    for (let i = 0; i < spawns2.length; i++) {
      for (let j = i + 1; j < spawns2.length; j++) {
        const s = spawns2[i], t = spawns2[j];
        const l = findNavPath(g2Strict, s.x + 12, s.y + 72, t.x + 12, t.y + 72, outBuf, 256, { outMeta: meta });
        assert.ok(l >= 1 && meta.found, `Arena 2 spawn ${i} -> ${j} must be reachable`);
      }
    }
    console.log('[A2 SPAWNS] all 28 spawn pairs mutually reachable');

    // Helper for 3 behavioral physics simulations
    const setupSimBot = (idx, x, y, team, facing) => {
      const b = createBotInstance(idx, true);
      applyBotClassAndConfig(b, 'STRIKER', team);
      b.x = x; b.y = y; b.prevX = x; b.prevY = y; b.oldX = x; b.oldY = y;
      b.vx = 0; b.vy = 0; b.airVx = 0; b.isDead = false; b.isAcidDying = false; b.active = true; b.frozen = false;
      b.hp = 100; b.maxHp = 100; b.facing = facing; b.onGround = true; b.currentGroundY = y + 72; b.currentPlatform = null;
      b.isJumping = false; b.isJetpacking = false; b.isRolling = false; b.isTurboFlying = false; b.turboFlightHold = false;
      b.jetFuel = 144; b.jetMax = 144; b.weaponAmmoState = {}; b._brain = null;
      resetBotMobilityState(b, ensureBotBrainState(b));
      return b;
    };
    const initDm = () => {
      setDeathmatchMode(DEATHMATCH_MODES.TDM);
      deathmatchState.active = true;
      deathmatchState.matchPhase = DEATHMATCH_PHASES.ACTIVE;
      deathmatchState.countdownTimer = 0;
      camera.x = 0; camera.y = 0; camera.zoom = 1; camera.viewWidth = 4000; camera.viewHeight = 2400;
    };

    // Scenario 1: Bot outside vertical shaft TUNNEL_DSW_V1_LEFT with goal inside elbow DSW-E1
    {
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player); initDm();
      const b = setupSimBot(0, 175, 1750, 'ORANGE', 1);
      const tgt = setupSimBot(1, 305, 2150, 'CYAN', -1);
      const len1 = findNavPath(g2Strict, b.x + 12, b.y + 72, tgt.x + 12, tgt.y + 72, outBuf, 256, { outMeta: meta });
      assert.ok(len1 >= 2 && meta.found, 'Scenario 1 path from outside shaft to elbow must exist');
      let maxStall1 = 0, stall1 = 0, ax = b.x, ay = b.y, climbedOver = false;
      for (let f = 0; f < 240; f++) {
        tgt.x = 305; tgt.y = 2150; tgt.vx = 0; tgt.vy = 0; tgt.hp = 100; tgt.isDead = false;
        updateBotBrain(null, tgt, 2400, () => {}, b, [tgt, b]);
        checkPlayerPlatformLanding(b, 2400);
        if (b.y < 1460) climbedOver = true;
        if (Math.hypot(b.x - ax, b.y - ay) >= 85) { ax = b.x; ay = b.y; stall1 = 0; }
        else { stall1++; if (stall1 > maxStall1) maxStall1 = stall1; }
      }
      console.log(`[SCENARIO 1] outside shaft->elbow pathLen=${len1} climbedOver=${climbedOver} maxStall=${maxStall1} final=(${Math.round(b.x)},${Math.round(b.y)})`);
      assert.ok(maxStall1 < 120, `Scenario 1 bot stalled against vertical wall (maxStall=${maxStall1})`);
    }

    // Scenario 2a: Bot on middle of Arena 2 solid top pipe PIPE_01_H2 (not one-way) with goal beneath
    {
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player); initDm();
      const b = setupSimBot(0, 1080, 241 - 72, 'ORANGE', 1);
      const tgt = setupSimBot(1, 1080, 600, 'CYAN', -1);
      checkPlayerPlatformLanding(b, 2400);
      let leftMiddle = false, maxStall2 = 0, stall2 = 0, ax = b.x, ay = b.y;
      for (let f = 0; f < 220; f++) {
        tgt.x = 1080; tgt.y = 600; tgt.vx = 0; tgt.vy = 0; tgt.hp = 100; tgt.isDead = false;
        updateBotBrain(null, tgt, 2400, () => {}, b, [tgt, b]);
        checkPlayerPlatformLanding(b, 2400);
        if (b.x < 900 || b.x > 1260 || b.y > 260) leftMiddle = true;
        if (Math.hypot(b.x - ax, b.y - ay) >= 85) { ax = b.x; ay = b.y; stall2 = 0; }
        else { stall2++; if (stall2 > maxStall2) maxStall2 = stall2; }
      }
      console.log(`[SCENARIO 2a] A2 solid top pipe leftMiddle=${leftMiddle} maxStall=${maxStall2} final=(${Math.round(b.x)},${Math.round(b.y)})`);
      assert.ok(leftMiddle, 'Scenario 2a bot must exit middle of solid pipe instead of bouncing in place');
      assert.ok(maxStall2 < 120, `Scenario 2a bot stalled on solid pipe (maxStall=${maxStall2})`);
    }

    // Scenario 2b: Bot on middle of real one-way platform (ARENA_4 caldera_bridge_high) with goal directly beneath
    {
      invalidateArenaNavGraphCache(); switchArena('ARENA_4', player); initDm();
      const b = setupSimBot(0, 1520, 520 - 72, 'ORANGE', 1);
      const tgt = setupSimBot(1, 1520, 640, 'CYAN', -1);
      checkPlayerPlatformLanding(b, 1380);
      let droppedFrame = -1;
      for (let f = 0; f < 90; f++) {
        tgt.x = 1520; tgt.y = 640; tgt.vx = 0; tgt.vy = 0; tgt.hp = 100; tgt.isDead = false;
        updateBotBrain(null, tgt, 1380, () => {}, b, [tgt, b]);
        checkPlayerPlatformLanding(b, 1380);
        if (droppedFrame === -1 && b.y > 540) droppedFrame = f;
      }
      console.log(`[SCENARIO 2b] A4 one-way drop-through droppedFrame=${droppedFrame} finalY=${Math.round(b.y)}`);
      assert.ok(droppedFrame !== -1 && droppedFrame <= 60, `Scenario 2b bot must drop through one-way platform cleanly (droppedFrame=${droppedFrame})`);
    }

    // Scenario 3: Bot under overhang of giant horizontal pipe PIPE_08_H1 with goal on its top
    {
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player); initDm();
      const b = setupSimBot(0, 3180, 2020 - 72, 'ORANGE', -1);
      const tgt = setupSimBot(1, 3180, 1678 - 72, 'CYAN', 1);
      checkPlayerPlatformLanding(b, 2400);
      let exitedSide = false, reachedTop = false, bonks = 0;
      for (let f = 0; f < 260; f++) {
        tgt.x = 3180; tgt.y = 1678 - 72; tgt.vx = 0; tgt.vy = 0; tgt.hp = 100; tgt.isDead = false;
        const prevVy = b.vy;
        updateBotBrain(null, tgt, 2400, () => {}, b, [tgt, b]);
        checkPlayerPlatformLanding(b, 2400);
        if (b.x + 12 < 2966 || b.x + 12 > 3419) exitedSide = true;
        if (b.y + 72 <= 1690 && b.x >= 2950 && b.x <= 3430) reachedTop = true;
        if (prevVy < -1.5 && b.vy === 0 && b.y >= 1720 && b.y <= 1760 && b.x + 24 > 2966 && b.x < 3419) bonks++;
      }
      console.log(`[SCENARIO 3] under PIPE_08_H1 exitedSide=${exitedSide} reachedTop=${reachedTop} bonks=${bonks} final=(${Math.round(b.x)},${Math.round(b.y)})`);
      assert.strictEqual(exitedSide, true, 'Scenario 3 bot must exit laterally past PIPE_08_H1 overhang');
      assert.ok(bonks <= 1, `Scenario 3 bot repeatedly slammed head into pipe underside (bonks=${bonks})`);
    }
  }

  console.log('\n=== SUITE 7: Arena 2 WALK Headroom, FLY-Down, T-Junction DROP, Corner Overhang & STALL Blacklist ===');
  {
    const {
      NAV_MODE,
      updateBotNavRunner,
      invalidateArenaNavGraphCache,
      resetBotNavState
    } = await import('../js/botNavRunner.js');
    const { checkPlayerPlatformLanding } = await import('../js/obstacles.js');
    const { ensureBotBrainState } = await import('../js/botSensors.js');
    const { resetBotMobilityState } = await import('../js/botMobility.js');
    const { createBotInstance, applyBotClassAndConfig, updateBotBrain } = await import('../js/bot.js');
    const { deathmatchState, DEATHMATCH_PHASES, setDeathmatchMode, DEATHMATCH_MODES } = await import('../js/deathmatch/state.js');
    const { camera } = await import('../js/camera.js');

    const a2Snap = createArenaSnapshot('ARENA_2');
    const g2s = buildArenaNavGraph(a2Snap);
    const geom = g2s._geom;
    const hw = geom.halfW, bH = geom.botHeight;

    const segHitAABB = (ax, ay, bx, by, minX, minY, maxX, maxY) => {
      let t0 = 0, t1 = 1;
      const dx = bx - ax, dy = by - ay;
      if (Math.abs(dx) <= 1e-8) { if (ax < minX || ax > maxX) return false; }
      else { let r1 = (minX - ax) / dx, r2 = (maxX - ax) / dx; if (r1 > r2) { const t = r1; r1 = r2; r2 = t; } t0 = Math.max(t0, r1); t1 = Math.min(t1, r2); if (t0 > t1) return false; }
      if (Math.abs(dy) <= 1e-8) { if (ay < minY || ay > maxY) return false; }
      else { let r1 = (minY - ay) / dy, r2 = (maxY - ay) / dy; if (r1 > r2) { const t = r1; r1 = r2; r2 = t; } t0 = Math.max(t0, r1); t1 = Math.min(t1, r2); if (t0 > t1) return false; }
      return t0 <= t1;
    };
    const ptInPoly = (px, py, poly) => {
      let inside = false;
      for (let i = 0, n = poly.length, j = n - 1; i < n; j = i++) {
        const xi = poly[i].x, yi = poly[i].y, xj = poly[j].x, yj = poly[j].y;
        if (((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi) + xi)) inside = !inside;
      }
      return inside;
    };
    const boxHitPoly = (lx, ty, rx, by, p) => {
      const b = p.bounds;
      if (rx <= b.minX || lx >= b.maxX || by <= b.minY || ty >= b.maxY) return false;
      const poly = p.polygon;
      if (ptInPoly(lx, ty, poly) || ptInPoly(rx, ty, poly) || ptInPoly(lx, by, poly) || ptInPoly(rx, by, poly) || ptInPoly((lx + rx) * 0.5, (ty + by) * 0.5, poly)) return true;
      for (let i = 0, n = poly.length; i < n; i++) {
        const a = poly[i], c = poly[(i + 1) % n];
        if ((a.x > lx && a.x < rx && a.y > ty && a.y < by) || segHitAABB(a.x, a.y, c.x, c.y, lx, ty, rx, by)) return true;
      }
      return false;
    };

    // 7a. Strict Arena 2 audit: 0 illegal WALK (full bodyH headroom), 0 FLY-down-through-solid, 0 blind T-junction DROP
    let badWalk = 0, badFlyDown = 0, badTJuncDrop = 0;
    for (let u = 0; u < g2s.nodeCount; u++) {
      const ax = g2s.nodeX[u], ay = g2s.nodeY[u];
      for (let e = g2s.edgeOffset[u]; e < g2s.edgeOffset[u + 1]; e++) {
        const v = g2s.edgeTo[e], et = g2s.edgeType[e];
        const bx = g2s.nodeX[v], by = g2s.nodeY[v];
        if (et === NAV_EDGE_TYPE.WALK) {
          const dist = Math.hypot(bx - ax, by - ay);
          const steps = Math.max(6, Math.ceil(dist / 6));
          for (let s = 1; s < steps; s++) {
            const t = s / steps, cx = ax + (bx - ax) * t, fy = ay + (by - ay) * t;
            const lx = cx - hw, rx = cx + hw, ty = fy - bH - 1, bodyBy = fy - 16;
            let hit = false;
            for (const r of geom.solidRects) { if (lx < r.maxX && rx > r.minX && ty < r.maxY && bodyBy > r.minY) { hit = true; break; } }
            if (!hit) for (const p of geom.polygons) { if (boxHitPoly(lx, ty, rx, bodyBy, p)) { hit = true; break; } }
            if (hit) { badWalk++; break; }
          }
        } else if (et === NAV_EDGE_TYPE.FLY && by > ay + 24) {
          for (const r of geom.solidRects) {
            if (Math.abs(ay - r.minY) <= 12 && ax >= r.minX - 72 && ax <= r.maxX + 72 && bx > r.minX - hw && bx < r.maxX + hw && by > r.maxY - 2) {
              badFlyDown++; break;
            }
          }
        } else if (et === NAV_EDGE_TYPE.DROP) {
          const dir = bx >= ax ? 1 : -1;
          for (let i = 0; i < geom.solidRects.length; i++) {
            const r = geom.solidRects[i];
            if (r.w < 40 || r.h > 180 || Math.abs(ay - r.minY) > 12 || ax < r.minX - hw - 10 || ax > r.maxX + hw + 10) continue;
            const eX = dir < 0 ? r.minX - hw - 4 : r.maxX + hw + 4;
            const loX = (ax < eX ? ax : eX) - hw + 1, hiX = (ax > eX ? ax : eX) + hw - 1;
            const hT = r.minY - bH + 4, hB = r.minY - 6, dB = by < r.maxY + 24 ? by : r.maxY + 24;
            let blocked = eX < geom.worldMinX + hw + 6 || eX > geom.worldMaxX - hw - 6;
            if (!blocked) {
              for (let j = 0; j < geom.solidRects.length; j++) {
                if (j === i) continue;
                const o = geom.solidRects[j];
                if ((loX < o.maxX && hiX > o.minX && hT < o.maxY && hB > o.minY) || (eX - hw + 1 < o.maxX && eX + hw - 1 > o.minX && hT < o.maxY && dB > o.minY)) { blocked = true; break; }
              }
            }
            if (!blocked) {
              for (const p of geom.polygons) {
                if (boxHitPoly(loX, hT, hiX, hB, p) || boxHitPoly(eX - hw + 1, hT, eX + hw - 1, dB, p)) { blocked = true; break; }
              }
            }
            if (blocked) { badTJuncDrop++; break; }
          }
        }
      }
    }
    console.log(`[A2 SUITE 7 AUDIT] illegal WALK=${badWalk} FLY_DOWN_SOLID=${badFlyDown} BLIND_T_DROP=${badTJuncDrop}`);
    assert.strictEqual(badWalk, 0, `Arena 2 must have 0 low-headroom WALK edges (got ${badWalk})`);
    assert.strictEqual(badFlyDown, 0, `Arena 2 must have 0 FLY edges piercing downward through solid pipes (got ${badFlyDown})`);
    assert.strictEqual(badTJuncDrop, 0, `Arena 2 must have 0 blind T-junction DROP edges (got ${badTJuncDrop})`);

    // 7b. Simulation 1: Bot on upper mossy pipe PIPE_01_H1 near portal 162 with goal directly below (564, 673)
    const setupBot = (idx, x, y, team, facing) => {
      const b = createBotInstance(idx, true);
      applyBotClassAndConfig(b, 'STRIKER', team);
      b.x = x; b.y = y; b.prevX = x; b.prevY = y; b.oldX = x; b.oldY = y;
      b.vx = 0; b.vy = 0; b.airVx = 0; b.isDead = false; b.isAcidDying = false; b.active = true; b.frozen = false;
      b.hp = 100; b.maxHp = 100; b.facing = facing; b.onGround = true; b.currentGroundY = y + 72; b.currentPlatform = null;
      b.isJumping = false; b.isJetpacking = false; b.isRolling = false; b.isTurboFlying = false; b.turboFlightHold = false;
      b.jetFuel = 144; b.jetMax = 144; b.weaponAmmoState = {}; b._brain = null;
      resetBotMobilityState(b, ensureBotBrainState(b));
      return b;
    };
    const initDm = () => {
      setDeathmatchMode(DEATHMATCH_MODES.TDM);
      deathmatchState.active = true;
      deathmatchState.matchPhase = DEATHMATCH_PHASES.ACTIVE;
      deathmatchState.countdownTimer = 0;
      camera.x = 0; camera.y = 0; camera.zoom = 1; camera.viewWidth = 4000; camera.viewHeight = 2400;
    };

    {
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player); initDm();
      const b = setupBot(0, 575 - 13, 241 - 72, 'ORANGE', 1);
      const tgt = setupBot(1, 564 - 13, 673 - 72, 'CYAN', -1);
      checkPlayerPlatformLanding(b, 2400);
      let exited = false, maxS = 0, s = 0, ax = b.x, ay = b.y;
      for (let f = 0; f < 180; f++) {
        tgt.x = 564 - 13; tgt.y = 673 - 72; tgt.vx = 0; tgt.vy = 0; tgt.hp = 100; tgt.isDead = false;
        updateBotBrain(null, tgt, 2400, () => {}, b, [tgt, b]);
        checkPlayerPlatformLanding(b, 2400);
        if (b.y > 260 || b.x + 13 > 610) exited = true;
        if (Math.hypot(b.x - ax, b.y - ay) >= 85) { ax = b.x; ay = b.y; s = 0; }
        else { s++; if (s > maxS) maxS = s; }
      }
      console.log(`[7b FLY-DOWN] PIPE_01_H1->below exited=${exited} maxStall=${maxS} final=(${Math.round(b.x)},${Math.round(b.y)})`);
      assert.strictEqual(exited, true, 'Bot on PIPE_01_H1 must exit open edge instead of bouncing on FLY-down');
      assert.ok(maxS < 100, `Bot on PIPE_01_H1 stalled too long (maxStall=${maxS})`);
    }

    // 7c. Simulation 2: Bot on T-junction PIPE_02_H2 (680..960) touching vertical shaft TUNNEL_DW_V1_LEFT (960..976)
    {
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player); initDm();
      const br = {}; resetBotNavState(br);
      const stub = { x: 910 - 13, y: 1371 - 72, w: 26, h: 72, onGround: true, isJumping: false, jetFuel: 144, jetMax: 144 };
      const step = updateBotNavRunner(stub, br, { ...a2Snap, frameCounter: 0 }, { mode: NAV_MODE.PURSUIT, goalX: 900, goalY: 1613, botIndex: 0, frameCounter: 0, hasJetpack: true, safeUnderFeet: 0 });
      console.log(`[7c T-JUNCTION] PIPE_02_H2 targetX=${Math.round(step.targetX)} edge=${NAV_EDGE_TYPE_NAMES[step.edgeType]}`);
      assert.ok(step.active && step.targetX < 910, `T-junction bot must route toward open LEFT end (targetX=${step.targetX})`);

      // Also test direct DROP edge exit forcing with bot right next to TUNNEL_DW_V1_LEFT wall
      const b = setupBot(0, 910 - 13, 1371 - 72, 'ORANGE', 1);
      const tgt = setupBot(1, 880 - 13, 1613 - 72, 'CYAN', -1);
      checkPlayerPlatformLanding(b, 2400);
      let wentLeft = false, maxS = 0, s = 0, ax = b.x, ay = b.y;
      for (let f = 0; f < 200; f++) {
        tgt.x = 880 - 13; tgt.y = 1613 - 72; tgt.vx = 0; tgt.vy = 0; tgt.hp = 100; tgt.isDead = false;
        updateBotBrain(null, tgt, 2400, () => {}, b, [tgt, b]);
        checkPlayerPlatformLanding(b, 2400);
        if (b.x + 13 < 680) wentLeft = true;
        if (Math.hypot(b.x - ax, b.y - ay) >= 85) { ax = b.x; ay = b.y; s = 0; }
        else { s++; if (s > maxS) maxS = s; }
      }
      console.log(`[7c T-JUNCTION SIM] wentOpenLeft=${wentLeft} maxStall=${maxS} final=(${Math.round(b.x)},${Math.round(b.y)})`);
      assert.strictEqual(wentLeft, true, 'Bot on T-junction PIPE_02_H2 must exit open LEFT side');
      assert.ok(maxS < 120, `Bot on T-junction PIPE_02_H2 stalled (maxStall=${maxS})`);
    }

    // 7d. Simulation 3: Bot in bottom-left corner of Arena 2 under overhang with goal above
    {
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player); initDm();
      const b = setupBot(0, 240 - 13, 2327 - 72, 'ORANGE', -1);
      const tgt = setupBot(1, 590 - 13, 1880 - 72, 'CYAN', 1);
      checkPlayerPlatformLanding(b, 2400);
      let minX = b.x, maxS = 0, s = 0, ax = b.x, ay = b.y;
      for (let f = 0; f < 220; f++) {
        tgt.x = 590 - 13; tgt.y = 1880 - 72; tgt.vx = 0; tgt.vy = 0; tgt.hp = 100; tgt.isDead = false;
        updateBotBrain(null, tgt, 2400, () => {}, b, [tgt, b]);
        checkPlayerPlatformLanding(b, 2400);
        if (b.x < minX) minX = b.x;
        if (Math.hypot(b.x - ax, b.y - ay) >= 85) { ax = b.x; ay = b.y; s = 0; }
        else { s++; if (s > maxS) maxS = s; }
      }
      console.log(`[7d BL CORNER] minX=${Math.round(minX)} maxStall=${maxS} final=(${Math.round(b.x)},${Math.round(b.y)})`);
      assert.ok(minX >= 14, `Bot must never clip into world left border (minX=${minX})`);
      assert.ok(maxS < 120, `Bot in bottom-left corner stalled (maxStall=${maxS})`);
    }

    // 7e. Simulation 4: STALL edge blacklist fuse (zero alloc, bans in <= 120 frames, reroutes A*, clears on reset)
    {
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player);
      const br = {}; resetBotNavState(br);
      assert.ok(br.navBanFrom instanceof Int16Array && br.navBanTo instanceof Int16Array && br.navBanUntil instanceof Int32Array, 'Blacklist must use preallocated TypedArrays');
      const stub = { x: 2000, y: 2255, w: 26, h: 72, onGround: true, isJumping: false, jetFuel: 144, jetMax: 144 };
      let bannedFrame = -1, origWp = -1, newWp = -1;
      for (let f = 0; f < 130; f++) {
        updateBotNavRunner(stub, br, { ...a2Snap, frameCounter: f }, { mode: NAV_MODE.PURSUIT, goalX: 3400, goalY: 2327, botIndex: 0, frameCounter: f, hasJetpack: true, safeUnderFeet: 0 });
        if (f === 1) origWp = br.navPathNodes[br.navPathCursor];
        if (bannedFrame === -1 && br.navBanTo[0] !== -1) bannedFrame = f;
        if (bannedFrame !== -1 && f > bannedFrame + 2 && br.navPathLen > 0) {
          const curWp = br.navPathNodes[br.navPathCursor];
          if (curWp !== origWp) { newWp = curWp; break; }
        }
      }
      console.log(`[7e STALL BLACKLIST] bannedFrame=${bannedFrame} origWp=${origWp} bannedTo=${br.navBanTo[0]} reroutedWp=${newWp}`);
      assert.ok(bannedFrame > 0 && bannedFrame <= 120, `STALL blacklist must trigger within 120 frames (got ${bannedFrame})`);
      assert.ok(newWp !== -1 && newWp !== origWp, `A* must reroute around banned edge (orig=${origWp}, new=${newWp})`);
      resetBotNavState(br);
      assert.strictEqual(br.navBanTo[0], -1, 'resetBotNavState must clear blacklist');
      assert.strictEqual(br.navBanUntil[0], 0, 'resetBotNavState must clear blacklist expiry');
    }
  }

  console.log('\n=== SUITE 8: Bot Blackbox Arena 2 Trap Regressions & Spatial Box Anti-Oscillation ===');
  {
    const {
      NAV_MODE,
      updateBotNavRunner,
      invalidateArenaNavGraphCache,
      resetBotNavState
    } = await import('../js/botNavRunner.js');
    const { checkPlayerPlatformLanding } = await import('../js/obstacles.js');
    const { ensureBotBrainState } = await import('../js/botSensors.js');
    const { resetBotMobilityState } = await import('../js/botMobility.js');
    const { createBotInstance, applyBotClassAndConfig, updateBotBrain } = await import('../js/bot.js');
    const { deathmatchState, DEATHMATCH_PHASES, setDeathmatchMode, DEATHMATCH_MODES } = await import('../js/deathmatch/state.js');
    const { camera } = await import('../js/camera.js');
    const a2Snap = createArenaSnapshot('ARENA_2');

    const setupS8Bot = (idx, x, y, team, facing, fuel = 144) => {
      const b = createBotInstance(idx, true);
      applyBotClassAndConfig(b, 'STRIKER', team);
      b.x = x; b.y = y; b.prevX = x; b.prevY = y; b.oldX = x; b.oldY = y;
      b.vx = 0; b.vy = 0; b.airVx = 0; b.isDead = false; b.isAcidDying = false; b.active = true; b.frozen = false;
      b.hp = 100; b.maxHp = 100; b.facing = facing; b.onGround = true; b.currentGroundY = y + 72; b.currentPlatform = null;
      b.isJumping = false; b.isJetpacking = false; b.isRolling = false; b.isTurboFlying = false; b.turboFlightHold = false;
      b.jetFuel = fuel; b.jetMax = 144; b.weaponAmmoState = {}; b._brain = null;
      resetBotMobilityState(b, ensureBotBrainState(b));
      return b;
    };
    const runTrapSim = (label, bx, by, tx, ty, fuel = 144, maxFrames = 240, checkUnstuckConflict = false) => {
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player);
      setDeathmatchMode(DEATHMATCH_MODES.TDM);
      deathmatchState.active = true; deathmatchState.matchPhase = DEATHMATCH_PHASES.ACTIVE; deathmatchState.countdownTimer = 0;
      camera.x = 0; camera.y = 0; camera.zoom = 1; camera.viewWidth = 4000; camera.viewHeight = 2400;
      const b = setupS8Bot(0, bx, by, 'ORANGE', 1, fuel);
      const t = setupS8Bot(1, tx, ty, 'CYAN', -1, 144);
      checkPlayerPlatformLanding(b, 2400);
      const br = ensureBotBrainState(b);
      let escFrame = -1, maxDisp = 0, unstuckConflict = 0, navActiveFrames = 0;
      for (let f = 0; f < maxFrames; f++) {
        t.x = tx; t.y = ty; t.vx = 0; t.vy = 0; t.hp = 100; t.isDead = false; t.active = true; t.onGround = true;
        updateBotBrain(null, t, 2400, () => {}, b, [t, b]);
        checkPlayerPlatformLanding(b, 2400);
        if (br.navActive) navActiveFrames++;
        if (checkUnstuckConflict && br.navActive && br.navDropExitDir > 0 && br.unstuckActionTimer > 0 && br.unstuckDir < 0 && b.botKeys.left) unstuckConflict++;
        const d = Math.max(Math.abs(b.x - bx), Math.abs(b.y - by));
        if (d > maxDisp) maxDisp = d;
        if (escFrame === -1 && d > 75) escFrame = f;
      }
      console.log(`[S8 ${label}] escFrame=${escFrame} maxDisp=${Math.round(maxDisp)} navActive=${navActiveFrames}/${maxFrames} end=(${Math.round(b.x)},${Math.round(b.y)})`);
      assert.ok(escFrame !== -1 && escFrame < maxFrames, `${label}: bot failed to exit 150x150px box within ${maxFrames} frames`);
      assert.ok(navActiveFrames > 0, `${label}: NavGraph must remain active during escape`);
      if (checkUnstuckConflict) assert.strictEqual(unstuckConflict, 0, `${label}: unstuck must never invert horizontal keys against navDropExitDir=1`);
    };

    // 8a. B3/C (950, 1541) -> (2810, 1386) (former 100.5s WALL_PUSH)
    runTrapSim('8a_B3C_950_1541', 950, 1541, 2810, 1386, 144, 240);
    // 8b. B4/O (3974, 2255) fuel 12% -> (2810, 1549) (former 19.4s WALL_PUSH + navActive=0%)
    runTrapSim('8b_B4O_3974_2255', 3974, 2255, 2810, 1549, 17, 240);
    // 8c. B1/O (2950, 1302) -> (3597, 2020) and (2933, 1541) -> (2776, 2252) (former 7.4s OSCILLATION)
    runTrapSim('8c1_B1O_2950_1302', 2950, 1302, 3597, 2020, 144, 240);
    runTrapSim('8c2_B1O_2933_1541', 2933, 1541, 2776, 2252, 144, 240);
    // 8d. B2/O upper pipe (550, 169) -> (847, 673) (former 4x STALL_LOOP unstuck vs dropExit=1)
    runTrapSim('8d_B2O_550_169', 550, 169, 847, 673, 144, 240, true);

    // 8e. Spatial Box Anti-Oscillation unit test: 80x60px loop despite PURSUIT repath every 20 frames
    {
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player);
      const br = {}; resetBotNavState(br);
      const stub = { x: 2000, y: 2255, w: 26, h: 72, onGround: true, isJumping: false, jetFuel: 144, jetMax: 144 };
      let bannedFrame = -1, origWp = -1, newWp = -1;
      for (let f = 0; f < 135; f++) {
        // Oscillate inside an 80x60px box (resets ordinary 12px stall every ~8 frames)
        stub.x = 2000 + Math.sin(f * 0.35) * 40;
        stub.y = 2255 + Math.cos(f * 0.35) * 30;
        // Force routine PURSUIT goal shift > 140px every 20 frames
        const shiftGoalX = (Math.floor(f / 20) % 2 === 0) ? 3400 : 3620;
        updateBotNavRunner(stub, br, { ...a2Snap, frameCounter: f }, {
          mode: NAV_MODE.PURSUIT, goalX: shiftGoalX, goalY: 2327,
          botIndex: 0, frameCounter: f, hasJetpack: true, safeUnderFeet: 0,
          hasLos: false, inMeleeOrDodge: false
        });
        if (f === 1) origWp = br.navPathNodes[br.navPathCursor];
        if (bannedFrame === -1 && br.navBanTo[0] !== -1) bannedFrame = f;
        if (bannedFrame !== -1 && f > bannedFrame + 2 && br.navPathLen > 0) {
          const curWp = br.navPathNodes[br.navPathCursor];
          if (curWp !== origWp) { newWp = curWp; break; }
        }
      }
      console.log(`[S8 8e SPATIAL BOX] bannedFrame=${bannedFrame} origWp=${origWp} bannedTo=${br.navBanTo[0]} reroutedWp=${newWp}`);
      assert.ok(bannedFrame > 0 && bannedFrame <= 130, `Spatial Box Anti-Oscillation must ban within 130 frames (got ${bannedFrame})`);
      assert.ok(newWp !== -1 && newWp !== origWp, `Spatial Box guard must reroute path/goal (orig=${origWp}, new=${newWp})`);
    }
  }

  console.log('\n=== SUITE 9: Arena 2 Bot Blackbox Post-a3bfb07 (5 Exact Coordinates) ===');
  {
    const {
      NAV_MODE,
      updateBotNavRunner,
      invalidateArenaNavGraphCache,
      resetBotNavState
    } = await import('../js/botNavRunner.js');
    const { checkPlayerPlatformLanding } = await import('../js/obstacles.js');
    const { ensureBotBrainState } = await import('../js/botSensors.js');
    const { resetBotMobilityState } = await import('../js/botMobility.js');
    const { createBotInstance, applyBotClassAndConfig, updateBotBrain } = await import('../js/bot.js');
    const { triggerStrikerGroundDash } = await import('../js/classes/striker.js');
    const { deathmatchState, DEATHMATCH_PHASES, setDeathmatchMode, DEATHMATCH_MODES } = await import('../js/deathmatch/state.js');
    const { camera } = await import('../js/camera.js');
    const a2Snap = createArenaSnapshot('ARENA_2');

    const setupS9Bot = (idx, x, y, team, fuel, onGround = true) => {
      const b = createBotInstance(idx, true);
      applyBotClassAndConfig(b, 'STRIKER', team);
      b.x = x; b.y = y; b.prevX = x; b.prevY = y; b.oldX = x; b.oldY = y;
      b.vx = 0; b.vy = 0; b.airVx = 0; b.isDead = false; b.isAcidDying = false; b.active = true; b.frozen = false;
      b.hp = 100; b.maxHp = 100; b.facing = 1; b.onGround = onGround; b.currentGroundY = onGround ? y + 72 : null; b.currentPlatform = null;
      b.isJumping = !onGround; b.isJetpacking = false; b.isRolling = false; b.isTurboFlying = false; b.turboFlightHold = false;
      b.jetFuel = fuel; b.jetMax = 144; b.weaponAmmoState = {}; b._brain = null;
      resetBotMobilityState(b, ensureBotBrainState(b));
      return b;
    };
    const initS9Dm = () => {
      setDeathmatchMode(DEATHMATCH_MODES.TDM);
      deathmatchState.active = true; deathmatchState.matchPhase = DEATHMATCH_PHASES.ACTIVE; deathmatchState.countdownTimer = 0;
      camera.x = 0; camera.y = 0; camera.zoom = 1; camera.viewWidth = 4000; camera.viewHeight = 2400;
    };
    const runS9Box = (label, bx, by, tx, ty, fuel, onGround, staleDashDir, maxFrames = 240, checkFuelRegen = false) => {
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player); initS9Dm();
      const b = setupS9Bot(0, bx, by, 'ORANGE', fuel, onGround);
      const t = setupS9Bot(1, tx, ty, 'CYAN', 144, true);
      if (onGround) checkPlayerPlatformLanding(b, 2400);
      // Verify triggerStrikerGroundDash is blocked when rocketBoots are not equipped
      triggerStrikerGroundDash(b, staleDashDir, 'STICK', 1.0);
      assert.strictEqual(b.rocketBoots.dashing, false, `${label}: triggerStrikerGroundDash must not arm dashing without rocketBoots`);
      // Also inject stale dashing state to prove onUpdate clears it safely
      b.rocketBoots.dashing = true;
      b.rocketBoots.dashType = 'GROUND';
      b.rocketBoots.dashDir = staleDashDir;
      b.rocketBoots.dashDirX = staleDashDir;
      b.rocketBoots.dashSpeed = 11.8;
      let escFrame = -1, maxFuelSeen = fuel, maxDisp = 0, stuckDashFrames = 0;
      for (let f = 0; f < maxFrames; f++) {
        t.x = tx; t.y = ty; t.vx = 0; t.vy = 0; t.hp = 100; t.isDead = false; t.active = true; t.onGround = true;
        updateBotBrain(null, t, 2400, () => {}, b, [t, b]);
        checkPlayerPlatformLanding(b, 2400);
        if (b.rocketBoots.dashing) stuckDashFrames++;
        if (b.jetFuel > maxFuelSeen) maxFuelSeen = b.jetFuel;
        const d = Math.max(Math.abs(b.x - bx), Math.abs(b.y - by));
        if (d > maxDisp) maxDisp = d;
        if (escFrame === -1 && d > 75) escFrame = f;
      }
      console.log(`[S9 ${label}] escFrame=${escFrame} maxDisp=${Math.round(maxDisp)} maxFuel=${((maxFuelSeen / 144) * 100).toFixed(1)}% stuckDash=${stuckDashFrames} end=(${Math.round(b.x)},${Math.round(b.y)})`);
      assert.strictEqual(stuckDashFrames, 0, `${label}: stale rocketBoots.dashing must be cleared immediately when rocketBoots=false`);
      assert.ok(escFrame !== -1 && escFrame < maxFrames, `${label}: bot failed to leave 150x150px box within ${maxFrames} frames (escFrame=${escFrame})`);
      if (checkFuelRegen) assert.ok(maxFuelSeen > fuel + 5, `${label}: fuel must regenerate above initial ${(fuel / 144 * 100).toFixed(1)}% (max=${(maxFuelSeen / 144 * 100).toFixed(1)}%)`);
    };

    // 9a. B3/C (0, 2255) fuel=8% -> fuel regenerates and bot leaves 150x150px box in < 240 frames
    runS9Box('9a_B3C_0_2255', 0, 2255, 2000, 1500, 0.08 * 144, true, -1, 240, true);
    // 9a-unit. navFuelRest deadlock fuse: stalled fuel at 8% on ground must release rest within 65 frames
    {
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player);
      const br = {}; resetBotNavState(br);
      const stub = { x: 0, y: 2255, w: 26, h: 72, onGround: true, isJumping: false, jetFuel: 0.08 * 144, jetMax: 144 };
      let entered = false, releasedFrame = -1;
      for (let f = 0; f < 90; f++) {
        updateBotNavRunner(stub, br, { ...a2Snap, frameCounter: f }, {
          mode: NAV_MODE.PURSUIT, goalX: 2000, goalY: 1500, botIndex: 0, frameCounter: f,
          hasJetpack: true, safeUnderFeet: 0, hasLos: false, inMeleeOrDodge: false
        });
        if (br.navFuelRest) entered = true;
        else if (entered && releasedFrame === -1) { releasedFrame = f; break; }
      }
      assert.ok(entered && releasedFrame > 0 && releasedFrame <= 65, `9a-unit: navFuelRest deadlock fuse must release within 65 frames (entered=${entered}, released=${releasedFrame})`);
      console.log(`[S9 9a-unit FUEL_REST_FUSE] releasedFrame=${releasedFrame} cooldown=${br.navFuelRestCooldown}`);
    }
    // 9b. B1/O (228, 2007) ground=false, fuel=10%
    runS9Box('9b_B1O_228_2007', 228, 2007, 2000, 1500, 0.10 * 144, false, -1, 240, false);
    // 9c. B5/C (2848, 1990) ground=false, fuel=16%
    runS9Box('9c_B5C_2848_1990', 2848, 1990, 2000, 1500, 0.16 * 144, false, 1, 240, false);
    // 9d. B3/C (950, 1541) moving left -> clears point in < 120 frames
    runS9Box('9d_B3C_950_1541', 950, 1541, 400, 1541, 144, true, 1, 120, false);

    // 9e. B5/C (1609, 848) state=FLANK, wp 1/1 (1616, 920), LOS=false -> exits idle wp 1/1 in < 60 frames
    {
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player); initS9Dm();
      const b = setupS9Bot(0, 1609, 848, 'ORANGE', 144, true);
      const t = setupS9Bot(1, 200, 2255, 'CYAN', 144, true);
      checkPlayerPlatformLanding(b, 2400);
      const br = ensureBotBrainState(b);
      br.hasValidLkp = true;
      br.lastKnownX = 1616;
      br.lastKnownY = 920 - 72;
      br.lastKnownVx = 0;
      br.lastKnownVy = 0;
      br.lastKnownTimer = 400;
      br.memoryTimer = 400;
      br.lastKnownTargetRef = t;
      br.hasLos = false;
      br.state = 'FLANK';
      let resumedFrame = -1, leftFlank = false, maxDisp = 0;
      for (let f = 0; f < 80; f++) {
        t.x = 200; t.y = 2255; t.vx = 0; t.vy = 0; t.hp = 100; t.isDead = false; t.active = true; t.onGround = true;
        updateBotBrain(null, t, 2400, () => {}, b, [t, b]);
        checkPlayerPlatformLanding(b, 2400);
        const k = b.botKeys;
        const d = Math.hypot(b.x - 1609, b.y - 848);
        if (d > maxDisp) maxDisp = d;
        if (br.state === 'PATROL' && br.navMode === NAV_MODE.PATROL && (k.left || k.right || k.up)) leftFlank = true;
        if (resumedFrame === -1 && (k.left || k.right || k.up || d > 30)) resumedFrame = f;
      }
      console.log(`[S9 9e_B5C_1609_848] resumedFrame=${resumedFrame} leftFlank=${leftFlank} maxDisp=${Math.round(maxDisp)} end=(${Math.round(b.x)},${Math.round(b.y)}) st=${br.state}`);
      assert.ok(resumedFrame !== -1 && resumedFrame < 60, `9e: bot must resume active movement within 60 frames (got ${resumedFrame})`);
      assert.ok(leftFlank && maxDisp > 30, `9e: bot must leave idle FLANK wp 1/1 and actively move (leftFlank=${leftFlank}, maxDisp=${Math.round(maxDisp)})`);
    }

    // 9e-unit. Direct NavRunner check: FLANK/PURSUIT wp 1/1 with LOS=false and dist<=40 aborts within 30 frames
    {
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player);
      const br = {}; resetBotNavState(br);
      const stub = { x: 1609, y: 848, w: 26, h: 72, onGround: true, isJumping: false, jetFuel: 144, jetMax: 144 };
      let abortedFrame = -1;
      for (let f = 0; f < 45; f++) {
        updateBotNavRunner(stub, br, { ...a2Snap, frameCounter: f }, {
          mode: NAV_MODE.PURSUIT, goalX: 1616, goalY: 920, botIndex: 0, frameCounter: f,
          hasJetpack: true, safeUnderFeet: 0, hasLos: false, inMeleeOrDodge: false
        });
        if (br.navIdleGoalAborted && abortedFrame === -1) { abortedFrame = f; break; }
      }
      console.log(`[S9 9e-unit IDLE_WP_ABORT] abortedFrame=${abortedFrame} forcePatrolUntil=${br.navForcePatrolUntil}`);
      assert.ok(abortedFrame > 0 && abortedFrame <= 30, `9e-unit: idle wp 1/1 must abort within 30 frames (got ${abortedFrame})`);
    }
  }

  console.log('\n=== SUITE 10: navOvTimer Lifecycle, TUNNEL_DC, JUMP 60->59 & Fuel Rest Calmness ===');
  {
    const {
      NAV_MODE,
      updateBotNavRunner,
      invalidateArenaNavGraphCache,
      resetBotNavState
    } = await import('../js/botNavRunner.js');
    const { checkPlayerPlatformLanding } = await import('../js/obstacles.js');
    const { ensureBotBrainState } = await import('../js/botSensors.js');
    const { resetBotMobilityState } = await import('../js/botMobility.js');
    const { createBotInstance, applyBotClassAndConfig, updateBotBrain } = await import('../js/bot.js');
    const { deathmatchState, DEATHMATCH_PHASES, setDeathmatchMode, DEATHMATCH_MODES } = await import('../js/deathmatch/state.js');
    const { camera } = await import('../js/camera.js');
    const a2Snap = createArenaSnapshot('ARENA_2');

    // 10a. navOvTimer clears immediately on deactivateNav and on WALK transition (no #15 leak)
    {
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player);
      const br = {}; resetBotNavState(br);
      const stub = { x: 2315, y: 1623, w: 26, h: 72, onGround: true, isJumping: false, jetFuel: 144, jetMax: 144 };
      br.navOvTimer = 32; br.navOvDir = 1;
      updateBotNavRunner(stub, br, { ...a2Snap, frameCounter: 1 }, {
        mode: NAV_MODE.PURSUIT, goalX: 2552, goalY: 1720, botIndex: 0, frameCounter: 1,
        hasJetpack: true, safeUnderFeet: 0, hasLos: false, inMeleeOrDodge: false
      });
      assert.strictEqual(br.navOvTimer, 0, `10a: WALK edge must immediately clear stale navOvTimer (got ${br.navOvTimer})`);
      assert.strictEqual(br.navOvDir, 0, `10a: WALK edge must clear navOvDir (got ${br.navOvDir})`);
      br.navOvTimer = 28; br.navOvDir = -1;
      updateBotNavRunner(stub, br, { ...a2Snap, frameCounter: 2 }, {
        mode: NAV_MODE.NONE, goalX: 0, goalY: 0, botIndex: 0, frameCounter: 2,
        hasJetpack: true, safeUnderFeet: 0, hasLos: false, inMeleeOrDodge: false
      });
      assert.strictEqual(br.navOvTimer, 0, '10a: deactivateNav must clear navOvTimer');
      assert.strictEqual(br.navOvDir, 0, '10a: deactivateNav must clear navOvDir');
      console.log('[S10 10a OV_TIMER_CLEAR] OK');
    }

    // 10b. TUNNEL_DC (2930, 1477) -> (2500, 1500): no ovTimer=100% loop, exits 150x150px box in < 180 frames
    {
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player);
      setDeathmatchMode(DEATHMATCH_MODES.TDM);
      deathmatchState.active = true; deathmatchState.matchPhase = DEATHMATCH_PHASES.ACTIVE; deathmatchState.countdownTimer = 0;
      camera.x = 0; camera.y = 0; camera.zoom = 1; camera.viewWidth = 4000; camera.viewHeight = 2400;
      const b = createBotInstance(0, true); applyBotClassAndConfig(b, 'STRIKER', 'ORANGE');
      b.x = 2930; b.y = 1477; b.prevX = b.x; b.prevY = b.y; b.oldX = b.x; b.oldY = b.y;
      b.vx = 0; b.vy = 0; b.airVx = 0; b.isDead = false; b.isAcidDying = false; b.active = true; b.frozen = false;
      b.hp = 100; b.maxHp = 100; b.facing = -1; b.onGround = false; b.isJumping = true; b.jetFuel = 144; b.jetMax = 144;
      b.weaponAmmoState = {}; b._brain = null; resetBotMobilityState(b, ensureBotBrainState(b));
      const t = createBotInstance(1, true); applyBotClassAndConfig(t, 'STRIKER', 'CYAN');
      t.x = 2500; t.y = 1500; t.onGround = true; t.hp = 100; t.isDead = false; t.active = true;
      const br = ensureBotBrainState(b);
      let escFrame = -1, ovFrames = 0;
      for (let f = 0; f < 180; f++) {
        t.x = 2500; t.y = 1500; t.vx = 0; t.vy = 0; t.hp = 100; t.isDead = false; t.active = true; t.onGround = true;
        updateBotBrain(null, t, 2400, () => {}, b, [t, b]);
        checkPlayerPlatformLanding(b, 2400);
        if ((br.navOvTimer || 0) > 0) ovFrames++;
        if (escFrame === -1 && Math.max(Math.abs(b.x - 2930), Math.abs(b.y - 1477)) > 75) escFrame = f;
      }
      console.log(`[S10 10b TUNNEL_DC] escFrame=${escFrame} ovFrames=${ovFrames}/180 end=(${Math.round(b.x)},${Math.round(b.y)})`);
      assert.ok(escFrame !== -1 && escFrame < 180, `10b: TUNNEL_DC bot must exit 150x150px box in < 180 frames (got ${escFrame})`);
      assert.ok(ovFrames < 90, `10b: TUNNEL_DC bot must not lock in ovTimer loop (ovFrames=${ovFrames})`);
    }

    // 10c. (865, 1541) on JUMP (60->59): must trigger bKeys.up and cross gap over PIPE_09_H2 -> PIPE_09_H1
    {
      const { activeProjectiles } = await import('../js/projectiles/state.js');
      const { activeSurfaceFires } = await import('../js/weapons/flamethrower/state.js');
      activeProjectiles.length = 0; activeSurfaceFires.length = 0;
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player);
      setDeathmatchMode(DEATHMATCH_MODES.TDM);
      deathmatchState.active = true; deathmatchState.matchPhase = DEATHMATCH_PHASES.ACTIVE; deathmatchState.countdownTimer = 0;
      camera.x = 0; camera.y = 0; camera.zoom = 1; camera.viewWidth = 4000; camera.viewHeight = 2400;
      const b = createBotInstance(0, true); applyBotClassAndConfig(b, 'STRIKER', 'ORANGE');
      b.x = 865; b.y = 1541; b.prevX = b.x; b.prevY = b.y; b.oldX = b.x; b.oldY = b.y;
      b.vx = 0; b.vy = 0; b.airVx = 0; b.isDead = false; b.isAcidDying = false; b.active = true; b.frozen = false;
      b.hp = 100; b.maxHp = 100; b.facing = -1; b.onGround = true; b.currentGroundY = 1613; b.currentPlatform = null;
      b.isJumping = false; b.jetFuel = 144; b.jetMax = 144; b.weaponAmmoState = {}; b._brain = null;
      const br = ensureBotBrainState(b); resetBotMobilityState(b, br);
      br.navPatrolNode = 59;
      checkPlayerPlatformLanding(b, 2400);
      let jumpedOnEdge = false, crossedGap = false;
      const g = buildArenaNavGraph(a2Snap);
      for (let f = 0; f < 65; f++) {
        // Keep patrol pinned to node 59 so graph-version init doesn't pick a random rightward patrol
        if (f === 0) {
          br.navLastGraphVersion = -1;
        }
        updateBotBrain(null, null, 2400, () => {}, b, [b]);
        if (f === 0) {
          br.navPatrolNode = 59;
          br.navPatrolBestDist = Math.hypot(g.nodeX[59] - (b.x + 13), g.nodeY[59] - (b.y + 72));
          br.navPathLen = 0;
          br.navRepathTimer = 0;
        }
        checkPlayerPlatformLanding(b, 2400);
        if (br.navEdgeType === 2 && (b.botKeys.up || (!b.onGround && b.vy < -2))) jumpedOnEdge = true;
        if (b.x <= 630 && b.y < 1650) { crossedGap = true; break; }
      }
      console.log(`[S10 10c JUMP_60_59] jumpedOnEdge=${jumpedOnEdge} crossedGap=${crossedGap} end=(${Math.round(b.x)},${Math.round(b.y)}) pat=${br.navPatrolNode} et=${br.navEdgeType} vy=${b.vy.toFixed(1)}`);
      assert.ok(jumpedOnEdge, '10c: bot on JUMP (60->59) must trigger jump under PIPE_02_H2');
      assert.ok(crossedGap, `10c: bot must cross gap onto PIPE_09_H1 (end x=${Math.round(b.x)}, y=${Math.round(b.y)})`);
    }

    // 10d. navFuelRest must not trigger while airborne (mid-air at (3502, 2240), fuel=8%)
    {
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player);
      const br = {}; resetBotNavState(br);
      const stub = { x: 3502, y: 2240, w: 26, h: 72, onGround: false, isJumping: true, jetFuel: 0.08 * 144, jetMax: 144 };
      updateBotNavRunner(stub, br, { ...a2Snap, frameCounter: 1 }, {
        mode: NAV_MODE.PURSUIT, goalX: 3947, goalY: 2327, botIndex: 0, frameCounter: 1,
        hasJetpack: true, safeUnderFeet: 2327, hasLos: false, inMeleeOrDodge: false
      });
      assert.strictEqual(br.navFuelRest, false, '10d: navFuelRest must not trigger while airborne');
      console.log('[S10 10d FUEL_REST_NO_AIR] OK');
    }

    // 10e. Chimney climb (163, 2255) -> (166, 1454) at fuel=24%: dynamic navFuelRest holds until high-climb fuel, unstuck never interrupts
    {
      const { evaluateBotUnstuck } = await import('../js/botNavigation.js');
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player);
      const br = ensureBotBrainState(createBotInstance(0, true)); resetBotNavState(br);
      const stub = { x: 163, y: 2255, w: 26, h: 72, onGround: true, isJumping: false, jetFuel: 0.24 * 144, jetMax: 144, vy: 0 };
      const k = { left: false, right: false, up: false, down: false };
      let entered = false, stayedInRestAt50 = false, exitedAtFull = false, unstuckFired = false;
      for (let f = 1; f <= 160; f++) {
        if (br.navFuelRest) stub.jetFuel = Math.min(144, stub.jetFuel + 0.9);
        updateBotNavRunner(stub, br, { ...a2Snap, frameCounter: f }, {
          mode: NAV_MODE.PURSUIT, goalX: 166, goalY: 1454, botIndex: 0, frameCounter: f,
          hasJetpack: true, safeUnderFeet: 2327, hasLos: false, inMeleeOrDodge: false
        });
        evaluateBotUnstuck(stub, k, 166, 1454, 'ARENA_2', 2400, null, br);
        if (br.unstuckActionTimer > 0) unstuckFired = true;
        if (f === 1) entered = !!br.navFuelRest;
        if (entered && stub.jetFuel / 144 >= 0.48 && stub.jetFuel / 144 <= 0.65 && br.navFuelRest) stayedInRestAt50 = true;
        if (entered && stub.jetFuel / 144 >= 0.90 && !br.navFuelRest) { exitedAtFull = true; break; }
      }
      console.log(`[S10 10e CHIMNEY_FUEL_REST] entered=${entered} stayedAt50=${stayedInRestAt50} exitedAtFull=${exitedAtFull} unstuckFired=${unstuckFired} fuel=${Math.round(stub.jetFuel / 144 * 100)}%`);
      assert.ok(entered, '10e: tall chimney climb at 24% fuel must enter navFuelRest');
      assert.ok(stayedInRestAt50, '10e: navFuelRest must NOT exit at old 36% threshold on tall climb');
      assert.ok(!unstuckFired, '10e: unstuck must NOT interrupt grounded navFuelRest');
      assert.ok(exitedAtFull, '10e: navFuelRest must release once high-climb fuel threshold is reached');
    }

    // 10f. lowHeadCrouch cooldown at (2715, 2303) with ovBlocked: after failed crouch, sets cooldown, clears down, and flips direction
    {
      const { evaluateBotUnstuck } = await import('../js/botNavigation.js');
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player);
      const b = createBotInstance(0, true);
      b.x = 2715; b.y = 2303; b.w = 26; b.h = 72; b.onGround = true; b.isJumping = false; b.isDead = false;
      const br = ensureBotBrainState(b); resetBotNavState(br);
      br.overheadBlocked = true; br.navActive = false;
      const k = { left: true, right: false, up: false, down: false };
      let enteredCrouch = false, cooldownSet = false, downCleared = false, flipped = false;
      for (let f = 0; f < 65; f++) {
        k.left = br.unstuckDir > 0 ? false : true; k.right = br.unstuckDir > 0;
        evaluateBotUnstuck(b, k, 2500, 2303, 'ARENA_2', 2400, null, br);
        if ((br.lowHeadCrouchTimer || 0) > 0) enteredCrouch = true;
        if (enteredCrouch && (br.lowHeadCrouchCooldown || 0) >= 60) {
          cooldownSet = true;
          downCleared = !k.down;
          flipped = br.unstuckDir > 0;
          break;
        }
      }
      console.log(`[S10 10f LOW_HEAD_COOLDOWN] entered=${enteredCrouch} cooldownSet=${cooldownSet} downCleared=${downCleared} flipped=${flipped} cd=${br.lowHeadCrouchCooldown}`);
      assert.ok(enteredCrouch, '10f: bot must enter lowHeadCrouch when pushing under low overhang');
      assert.ok(cooldownSet && downCleared && flipped, '10f: failed lowHeadCrouch must trigger cooldown, clear down key, and flip direction');
    }
  }

  console.log('\n=== SUITE 11: Arena 2 Vertical Yo-Yo Regressions (Node 176, EVADE_HAZARD Wall-Pin, Shaft Guard, Mid-Air Jump) ===');
  {
    const { createBotInstance, applyBotClassAndConfig, updateBotBrain } = await import('../js/bot.js');
    const { ensureBotBrainState } = await import('../js/botSensors.js');
    const { evaluateBotUnstuck } = await import('../js/botNavigation.js');
    const { updateBotVerticalEscape } = await import('../js/botVerticalNav.js');
    const { invalidateArenaNavGraphCache, resetBotNavState, updateBotNavRunner, NAV_MODE } = await import('../js/botNavRunner.js');
    const { checkPlayerPlatformLanding } = await import('../js/obstacles.js');
    const { deathmatchState, deathmatchConfig, setDeathmatchMode, DEATHMATCH_MODES, DEATHMATCH_PHASES } = await import('../js/deathmatch/state.js');
    const { activeProjectiles } = await import('../js/projectiles/state.js');
    const { camera } = await import('../js/world.js');
    const a2Snap = createArenaSnapshot('ARENA_2');

    // 11a. DROP (176->55) between TUNNEL_DC_V1_RIGHT and PIPE_08_H1 must NOT be hijacked by verticalEscapeActive
    {
      activeProjectiles.length = 0;
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player);
      const b = createBotInstance(0, true); applyBotClassAndConfig(b, 'STRIKER', 'CYAN');
      b.x = 2926; b.y = 1720; b.w = 26; b.h = 72; b.vy = 6.0; b.onGround = false; b.isJumping = true; b.isDead = false; b.jetFuel = 144; b.jetMax = 144;
      const br = ensureBotBrainState(b); resetBotNavState(br);
      br.navActive = true; br.navEdgeType = NAV_EDGE_TYPE.DROP; br.navWantsDrop = true; br.navWantsFly = false;
      br.verticalFlankMode = 'DROP_DOWN'; br.state = 'PATROL'; br.hasLos = false;
      const k = { left: false, right: true, up: false, down: false };
      const res = updateBotVerticalEscape(b, k, 2984, 1950, 'ARENA_2', br);
      assert.strictEqual(res.active, false, '11a: updateBotVerticalEscape must not hijack active DROP (176->55)');
      assert.strictEqual(br.verticalEscapeActive, false, '11a: verticalEscapeActive must remain false during DROP (176->55)');
      br.verticalEscapeActive = true; br.verticalEscapePhase = 'CLIMB';
      updateBotVerticalEscape(b, k, 2984, 1950, 'ARENA_2', br);
      assert.strictEqual(br.verticalEscapeActive, false, '11a: active verticalEscape must cancel when NavGraph switches to DROP');
      console.log('[S11 11a DROP_176_55_NO_HIJACK] OK');
    }

    // 11b. Vertical yo-yo inside narrow X column triggers navShaftFrames ban even when wpY >= bot.y - 200
    {
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player);
      const b = createBotInstance(0, true);
      b.x = 1920; b.y = 1400; b.w = 26; b.h = 72; b.onGround = false; b.isJumping = true; b.jetFuel = 144; b.jetMax = 144;
      const br = ensureBotBrainState(b); resetBotNavState(br);
      let banned = false;
      for (let f = 1; f <= 200; f++) {
        b.x = 1920 + ((f % 4) * 8);
        b.y = (f % 40 < 20) ? 1120 : 1490;
        updateBotNavRunner(b, br, { ...a2Snap, frameCounter: f }, {
          mode: NAV_MODE.PURSUIT, goalX: 987, goalY: 241, botIndex: 0, frameCounter: f,
          hasJetpack: true, safeUnderFeet: 1584, hasLos: false, inMeleeOrDodge: false
        });
        for (let i = 0; i < br.navBanUntil.length; i++) {
          if (br.navBanUntil[i] > f) { banned = true; break; }
        }
        if (banned) break;
      }
      assert.ok(banned, '11b: vertical yo-yo inside narrow X column must ban stuck edge via navShaftFrames');
      console.log('[S11 11b SHAFT_YOYO_BAN] OK');
    }

    // 11c. EVADE_HAZARD (GRENADE) holding R=100% into wall while bouncing vertically must flip via horizStallFrames
    {
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player);
      const b = createBotInstance(0, true);
      b.x = 2836; b.y = 2063; b.w = 26; b.h = 72; b.onGround = false; b.isJumping = true; b.isDead = false; b.jetFuel = 144; b.jetMax = 144;
      const br = ensureBotBrainState(b); resetBotNavState(br);
      br.state = 'EVADE_HAZARD'; br.hazardActive = true; br.hazardType = 'GRENADE'; br.navActive = false; br.hasLos = false;
      const k = { left: false, right: true, up: false, down: false };
      let flipped = false;
      for (let f = 0; f < 60; f++) {
        b.y = (f % 16 < 8) ? 1660 : 2100;
        k.left = false; k.right = true;
        evaluateBotUnstuck(b, k, 3100, b.y, 'ARENA_2', 2400, null, br);
        if (br.unstuckActionTimer > 0 && br.unstuckDir < 0 && k.left && !k.right) { flipped = true; break; }
      }
      assert.ok(flipped, '11c: EVADE_HAZARD wall-push with vertical yo-yo must flip away from blocked wall');
      console.log('[S11 11c EVADE_HAZARD_WALL_FLIP] OK');
    }

    // 11d. Bot in mid-air with onGround=false and isJumping=false must NOT fire free initiatePlayerJump (-9.4 vy)
    {
      activeProjectiles.length = 0;
      invalidateArenaNavGraphCache(); switchArena('ARENA_2', player);
      setDeathmatchMode(DEATHMATCH_MODES.TDM);
      deathmatchState.active = true; deathmatchState.matchPhase = DEATHMATCH_PHASES.ACTIVE; deathmatchState.countdownTimer = 0;
      camera.x = 0; camera.y = 0; camera.zoom = 1; camera.viewWidth = 4000; camera.viewHeight = 2400;
      const b = createBotInstance(0, true); applyBotClassAndConfig(b, 'STRIKER', 'CYAN');
      b.x = 1850; b.y = 1190; b.prevX = b.x; b.prevY = b.y; b.vy = 2.0; b.onGround = false; b.isJumping = false; b.isDead = false; b.active = true;
      b.jetFuel = 0; b.jetMax = 144; b.hp = 100; b.maxHp = 100;
      const t = createBotInstance(1, true); applyBotClassAndConfig(t, 'STRIKER', 'ORANGE');
      t.x = 1850; t.y = 900; t.onGround = true; t.hp = 100; t.isDead = false; t.active = true;
      const br = ensureBotBrainState(b); resetBotNavState(br);
      br.hasValidLkp = true; br.lastKnownX = 1850; br.lastKnownY = 900; br.lastKnownTimer = 200;
      updateBotBrain(null, t, 2400, () => {}, b, [t, b]);
      checkPlayerPlatformLanding(b, 2400);
      assert.ok(b.vy > 0, `11d: airborne bot (onGround=false, isJumping=false, fuel=0) must not free-jump mid-air (vy=${b.vy.toFixed(2)})`);
      console.log(`[S11 11d NO_MIDAIR_FREE_JUMP] vy=${b.vy.toFixed(2)} OK`);
    }
  }

  console.log('\nALL NAVGRAPH TESTS PASSED.');
}

run().catch((err) => {
  console.error('[NAVGRAPH TEST FAIL]', err);
  process.exit(1);
});
