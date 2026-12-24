// =============================================================================
// SCRIPTS/TEST-IMPORT-CYCLES.JS
// Pure in-memory unit tests for scripts/lib/import-cycle-check.mjs
// Covers 2-node cycles, 3-node canonical deduplication, multiline/re-export/
// importmap parsing, diamond DAG & comment/string/regex false-positive guards,
// and ratchet behavior (legacy allowlist, stale entries, AI js/bot*.js lock).
// ZERO EMOJIS. Zero temp files on disk.
// =============================================================================

import assert from 'node:assert/strict';
import {
  parseImportMapFromHtml,
  buildImportGraphFromFiles,
  evaluateImportCycleGate,
  findCanonicalSimpleCycles,
  getCyclicEdges,
  findTarjanSCCs
} from './lib/import-cycle-check.mjs';

let passed = 0;

function runTest(name, fn) {
  fn();
  passed++;
  console.log(`[PASS] ${name}`);
}

// 1. Direct 2-node cycle in strict mode
runTest('1. Detects direct 2-node cycle (a.js -> b.js -> a.js)', () => {
  const graph = buildImportGraphFromFiles({
    'a.js': "import { b } from './b.js';\nexport const a = b;\n",
    'b.js': "import { a } from './a.js';\nexport const b = a;\n"
  });

  const res = evaluateImportCycleGate(graph);
  assert.equal(res.ok, false, 'Expected strict gate to fail on 2-node cycle');
  assert.deepEqual(res.newCycles, ['a.js -> b.js -> a.js']);
  assert.deepEqual(res.cycles, ['a.js -> b.js -> a.js']);
});

// 2. 3-node cycle with canonical deduplication, multiline import, re-export, and importmap
runTest('2. Detects 3-node cycle once (canonical) with multiline, re-export, and importmap', () => {
  const importMap = parseImportMapFromHtml(
    '<script type="importmap">{"imports":{"@alias/a":"./a.js?v=99"}}</script>'
  );
  assert.equal(importMap['@alias/a'], './a.js?v=99');

  const graph = buildImportGraphFromFiles(
    {
      'c.js': "import { a } from '@alias/a';\nexport const c = a;\n",
      'b.js': "export { z } from './c.js?v=42';\n",
      'a.js': "import {\n  x,\n  y\n} from './b.js';\nexport const a = [x, y];\n"
    },
    { importMap }
  );

  const res = evaluateImportCycleGate(graph);
  assert.equal(res.ok, false, 'Expected strict gate to fail on 3-node cycle');
  assert.equal(res.cycles.length, 1, 'Expected canonical deduplication (1 cycle, not 3)');
  assert.deepEqual(res.cycles, ['a.js -> b.js -> c.js -> a.js']);
  assert.deepEqual(res.newCycles, ['a.js -> b.js -> c.js -> a.js']);
});

// 3. Valid diamond DAG + false-positive guards (comments, strings, templates, regex, dynamic import, local export)
runTest('3. Passes valid diamond DAG and ignores comments/strings/templates/regex/dynamic import', () => {
  const graph = buildImportGraphFromFiles({
    'a.js': [
      "import { b } from './b.js';",
      "import { c } from './c.js';",
      "// import { leak } from './d.js';",
      "/* import { leak2 } from './a.js'; */",
      "const url = 'https://example.com//not-a-comment';",
      'const fakeStr = "import { x } from \'./a.js\';";',
      'const fakeTpl = `header ${`nested ${"import \'./a.js\'"}`} footer`;',
      "const rx = /import\\s+'\\.\\/a\\.js'/g;",
      "const dyn = () => import('./a.js');",
      'const meta = import.meta.url;',
      'const obj = { import: 1, export: 2 };',
      'export { b, c, url, fakeStr, fakeTpl, rx, dyn, meta, obj };'
    ].join('\n'),
    'b.js': [
      "import { d } from './d.js';",
      'export { d }',
      "export const b = d + 1;"
    ].join('\n'),
    'c.js': [
      "import { d } from './d.js';",
      'export const c = d + 2;'
    ].join('\n'),
    'd.js': [
      'export const d = 10;',
      'const holder = { load() { return "import \'./a.js\'"; } };',
      'export { holder };'
    ].join('\n')
  });

  // Ensure ASI edge case `export { d }\n` did not absorb subsequent tokens
  assert.deepEqual(graph.get('a.js'), ['b.js', 'c.js']);
  assert.deepEqual(graph.get('b.js'), ['d.js']);
  assert.deepEqual(graph.get('c.js'), ['d.js']);
  assert.deepEqual(graph.get('d.js'), []);

  const res = evaluateImportCycleGate(graph);
  assert.equal(res.ok, true, 'Expected valid diamond DAG to pass with 0 cycles');
  assert.deepEqual(res.cycles, []);
  assert.deepEqual(res.sccs, []);
});

// 4a. Canonical simple-cycle ratchet: known legacy passes, new fails
runTest('4a. Ratchet allows known legacy cycle and fails on new cycle', () => {
  const graphWithOnlyLegacy = buildImportGraphFromFiles({
    'js/oldA.js': "import './oldB.js';",
    'js/oldB.js': "import './oldA.js';"
  });

  const legacyOnly = evaluateImportCycleGate(graphWithOnlyLegacy, {
    legacyCycles: ['js/oldA.js -> js/oldB.js -> js/oldA.js']
  });
  assert.equal(legacyOnly.ok, true);
  assert.deepEqual(legacyOnly.knownLegacyCycles, ['js/oldA.js -> js/oldB.js -> js/oldA.js']);
  assert.deepEqual(legacyOnly.staleLegacyEntries, []);

  const graphWithNew = buildImportGraphFromFiles({
    'js/oldA.js': "import './oldB.js';",
    'js/oldB.js': "import './oldA.js';",
    'js/newA.js': "import './newB.js';",
    'js/newB.js': "import './newA.js';"
  });

  const withNew = evaluateImportCycleGate(graphWithNew, {
    legacyCycles: ['js/oldA.js -> js/oldB.js -> js/oldA.js']
  });
  assert.equal(withNew.ok, false);
  assert.deepEqual(withNew.newCycles, ['js/newA.js -> js/newB.js -> js/newA.js']);
  assert.deepEqual(withNew.knownLegacyCycles, ['js/oldA.js -> js/oldB.js -> js/oldA.js']);
});

// 4b. Forbidden AI modules (js/bot*.js) fail even if listed in legacyCycles
runTest('4b. Cycle touching js/bot*.js hard-fails even if allowlisted', () => {
  const graph = buildImportGraphFromFiles({
    'js/botA.js': "import './botB.js';",
    'js/botB.js': "import './botA.js';"
  });

  const res = evaluateImportCycleGate(graph, {
    legacyCycles: ['js/botA.js -> js/botB.js -> js/botA.js']
  });
  assert.equal(res.ok, false);
  assert.ok(res.forbiddenSubgraphCycles.includes('js/botA.js -> js/botB.js -> js/botA.js'));
  assert.ok(res.forbiddenCycles.includes('js/botA.js -> js/botB.js -> js/botA.js'));
});

// 4c. Resolved legacy cycle triggers staleLegacyEntries
runTest('4c. Reports staleLegacyEntries when a legacy cycle is resolved', () => {
  const graph = buildImportGraphFromFiles({
    'js/oldA.js': "import './oldB.js';",
    'js/oldB.js': 'export const ok = true;'
  });

  const res = evaluateImportCycleGate(graph, {
    legacyCycles: ['js/oldA.js -> js/oldB.js -> js/oldA.js']
  });
  assert.equal(res.ok, true);
  assert.deepEqual(res.staleLegacyEntries, ['js/oldA.js -> js/oldB.js -> js/oldA.js']);
});

// 4d. Cyclic-edge ratchet mode (large-SCC mode)
runTest('4d. Cyclic-edge ratchet passes frozen edges, fails new edge, flags stale edge, blocks internal bot cycle', () => {
  const baseGraph = buildImportGraphFromFiles({
    'js/coreA.js': "import './coreB.js';",
    'js/coreB.js': "import './coreC.js';",
    'js/coreC.js': "import './coreA.js';"
  });
  const baseSccs = findTarjanSCCs(baseGraph);
  const frozenEdges = getCyclicEdges(baseGraph, baseSccs);
  const frozenSmall = findCanonicalSimpleCycles(baseGraph).cycles;

  // Frozen state passes cleanly
  const passRes = evaluateImportCycleGate(baseGraph, {
    legacyCyclicEdges: frozenEdges,
    legacyCycles: frozenSmall
  });
  assert.equal(passRes.ok, true);
  assert.equal(passRes.knownLegacyEdgeCount, 3);
  assert.deepEqual(passRes.staleLegacyEntries, []);

  // Adding a new cyclic edge fails with canonical witness cycle
  const expandedGraph = buildImportGraphFromFiles({
    'js/coreA.js': "import './coreB.js';\nimport './coreC.js';",
    'js/coreB.js': "import './coreC.js';",
    'js/coreC.js': "import './coreA.js';"
  });
  const failRes = evaluateImportCycleGate(expandedGraph, {
    legacyCyclicEdges: frozenEdges,
    legacyCycles: frozenSmall
  });
  assert.equal(failRes.ok, false);
  assert.deepEqual(failRes.newCyclicEdges, ['js/coreA.js -> js/coreC.js']);
  assert.deepEqual(failRes.newCycles, ['js/coreA.js -> js/coreC.js -> js/coreA.js']);

  // Removing a legacy edge reports stale entries
  const resolvedGraph = buildImportGraphFromFiles({
    'js/coreA.js': "import './coreB.js';",
    'js/coreB.js': "import './coreC.js';",
    'js/coreC.js': 'export const done = true;'
  });
  const staleRes = evaluateImportCycleGate(resolvedGraph, {
    legacyCyclicEdges: frozenEdges,
    legacyCycles: frozenSmall
  });
  assert.equal(staleRes.ok, true);
  assert.equal(staleRes.staleLegacyEntries.length, 4);

  // Internal js/bot*.js cycle always hard-fails in edge-ratchet mode too
  const botCycleGraph = buildImportGraphFromFiles({
    'js/coreA.js': "import './coreB.js';",
    'js/coreB.js': "import './coreC.js';",
    'js/coreC.js': "import './coreA.js';",
    'js/botX.js': "import './botY.js';",
    'js/botY.js': "import './botX.js';"
  });
  const botFailRes = evaluateImportCycleGate(botCycleGraph, {
    legacyCyclicEdges: [
      ...frozenEdges,
      'js/botX.js -> js/botY.js',
      'js/botY.js -> js/botX.js'
    ],
    legacyCycles: frozenSmall
  });
  assert.equal(botFailRes.ok, false);
  assert.deepEqual(botFailRes.forbiddenSubgraphCycles, ['js/botX.js -> js/botY.js -> js/botX.js']);
});

// 4e. Self-loop detection (a.js -> a.js) and ASI export brace guard
runTest('4e. Detects self-loop and avoids ASI export-brace false match', () => {
  const graph = buildImportGraphFromFiles({
    'self.js': "import './self.js';",
    'safe.js': "export { value }\nconst from = 'x';\nexport const value = from;"
  });
  assert.deepEqual(graph.get('safe.js'), []);
  const res = evaluateImportCycleGate(graph);
  assert.equal(res.ok, false);
  assert.deepEqual(res.newCycles, ['self.js -> self.js']);
});

console.log(`\nAll ${passed} import cycle gate unit tests PASSED.`);
