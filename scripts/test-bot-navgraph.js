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

  console.log('\nALL NAVGRAPH TESTS PASSED.');
}

run().catch((err) => {
  console.error('[NAVGRAPH TEST FAIL]', err);
  process.exit(1);
});
