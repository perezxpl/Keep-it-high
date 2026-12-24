// =============================================================================
// SCRIPTS/LIB/IMPORT-CYCLE-CHECK.MJS
// Pure Node.js ES module import graph builder, Tarjan SCC analyzer,
// canonical cycle enumerator, and ratchet gate evaluator.
// Zero external dependencies. ASCII-only / zero emojis.
// =============================================================================

import fs from 'node:fs';
import path from 'node:path';

const REGEX_PREV_KEYWORDS = new Set([
  'return', 'case', 'throw', 'typeof', 'void', 'delete',
  'in', 'instanceof', 'new', 'of', 'yield', 'await', 'else', 'do'
]);

const REGEX_PREV_PUNCT = new Set([
  '(', '[', '{', ',', ';', ':', '=', '!', '?', '&', '|', '^', '~',
  '+', '-', '*', '/', '%', '<', '>'
]);

const IGNORED_SCAN_DIRS = new Set(['node_modules', '.git', 'dist']);

/**
 * Extracts the `imports` mapping object from an HTML file's `<script type="importmap">`.
 * @param {string} htmlContent
 * @returns {Record<string, string>}
 */
export function parseImportMapFromHtml(htmlContent) {
  if (typeof htmlContent !== 'string' || htmlContent.length === 0) {
    return {};
  }
  const match = htmlContent.match(
    /<script\b[^>]*\btype\s*=\s*["']importmap["'][^>]*>([\s\S]*?)<\/script>/i
  );
  if (!match) {
    return {};
  }
  try {
    const parsed = JSON.parse(match[1]);
    if (parsed && typeof parsed.imports === 'object' && parsed.imports !== null) {
      return { ...parsed.imports };
    }
  } catch {
    return {};
  }
  return {};
}

/**
 * Tokenizes JavaScript source and extracts static ES module dependency specifiers:
 * - import 'spec'
 * - import ... from 'spec' (default, namespace, named, multiline)
 * - export * from 'spec'
 * - export * as ns from 'spec'
 * - export { ... } from 'spec' (only when `}` is immediately followed by `from 'spec'`)
 *
 * Ignores line/block comments, strings, template literals (including nested `${...}`),
 * regex literals, dynamic `import(...)`, `import.meta`, property access (`obj.import`),
 * and non-top-level statements inside braces/parens/brackets.
 *
 * @param {string} sourceCode
 * @returns {string[]}
 */
export function extractStaticModuleSpecifiers(sourceCode) {
  if (typeof sourceCode !== 'string' || sourceCode.length === 0) {
    return [];
  }

  const tokens = [];
  let i = 0;
  const n = sourceCode.length;

  function canStartRegex(tokList) {
    if (tokList.length === 0) return true;
    const prev = tokList[tokList.length - 1];
    if (prev.type === 'ident') return REGEX_PREV_KEYWORDS.has(prev.value);
    if (prev.type === 'punct') return REGEX_PREV_PUNCT.has(prev.value);
    return false;
  }

  function skipLineComment() {
    i += 2;
    while (i < n && sourceCode[i] !== '\n') i++;
  }

  function skipBlockComment() {
    i += 2;
    while (i < n && !(sourceCode[i] === '*' && sourceCode[i + 1] === '/')) i++;
    i += 2;
  }

  function readQuotedString() {
    const quote = sourceCode[i++];
    let value = '';
    while (i < n && sourceCode[i] !== quote) {
      if (sourceCode[i] === '\\') {
        value += sourceCode[i + 1] || '';
        i += 2;
        continue;
      }
      value += sourceCode[i++];
    }
    if (i < n) i++;
    return value;
  }

  function skipRegexLiteral() {
    i++; // opening '/'
    let inCharClass = false;
    while (i < n) {
      const c = sourceCode[i];
      if (c === '\\') {
        i += 2;
        continue;
      }
      if (c === '[') {
        inCharClass = true;
        i++;
        continue;
      }
      if (c === ']') {
        inCharClass = false;
        i++;
        continue;
      }
      if (c === '/' && !inCharClass) {
        i++;
        break;
      }
      if (c === '\n') {
        break;
      }
      i++;
    }
    while (i < n && /[a-zA-Z]/.test(sourceCode[i])) i++;
  }

  function skipTemplateLiteral() {
    i++; // opening '`'
    while (i < n) {
      const c = sourceCode[i];
      if (c === '\\') {
        i += 2;
        continue;
      }
      if (c === '`') {
        i++;
        return;
      }
      if (c === '$' && sourceCode[i + 1] === '{') {
        i += 2;
        const innerTokens = [];
        let depth = 1;
        while (i < n && depth > 0) {
          const ic = sourceCode[i];
          const inx = sourceCode[i + 1];
          if (ic === '/' && inx === '/') {
            skipLineComment();
            continue;
          }
          if (ic === '/' && inx === '*') {
            skipBlockComment();
            continue;
          }
          if (ic === '"' || ic === "'") {
            innerTokens.push({ type: 'string', value: readQuotedString() });
            continue;
          }
          if (ic === '`') {
            skipTemplateLiteral();
            innerTokens.push({ type: 'template', value: '' });
            continue;
          }
          if (ic === '/' && canStartRegex(innerTokens)) {
            skipRegexLiteral();
            innerTokens.push({ type: 'regex', value: '' });
            continue;
          }
          if (ic === '{') {
            depth++;
            innerTokens.push({ type: 'punct', value: '{' });
            i++;
            continue;
          }
          if (ic === '}') {
            depth--;
            if (depth > 0) {
              innerTokens.push({ type: 'punct', value: '}' });
            }
            i++;
            continue;
          }
          if (/[a-zA-Z_$]/.test(ic)) {
            let id = '';
            while (i < n && /[a-zA-Z0-9_$]/.test(sourceCode[i])) id += sourceCode[i++];
            innerTokens.push({ type: 'ident', value: id });
            continue;
          }
          if (/[0-9]/.test(ic)) {
            while (i < n && /[0-9a-zA-Z._]/.test(sourceCode[i])) i++;
            innerTokens.push({ type: 'number', value: '' });
            continue;
          }
          if (!/\s/.test(ic)) {
            if ((ic === '+' && inx === '+') || (ic === '-' && inx === '-')) {
              innerTokens.push({ type: 'incdec', value: ic + inx });
              i += 2;
              continue;
            }
            innerTokens.push({ type: 'punct', value: ic });
          }
          i++;
        }
        continue;
      }
      i++;
    }
  }

  while (i < n) {
    const ch = sourceCode[i];
    const next = sourceCode[i + 1];

    if (ch === '/' && next === '/') {
      skipLineComment();
      continue;
    }
    if (ch === '/' && next === '*') {
      skipBlockComment();
      continue;
    }
    if (ch === '"' || ch === "'") {
      tokens.push({ type: 'string', value: readQuotedString() });
      continue;
    }
    if (ch === '`') {
      skipTemplateLiteral();
      tokens.push({ type: 'template', value: '' });
      continue;
    }
    if (ch === '/' && canStartRegex(tokens)) {
      skipRegexLiteral();
      tokens.push({ type: 'regex', value: '' });
      continue;
    }
    if (/[a-zA-Z_$]/.test(ch)) {
      let id = '';
      while (i < n && /[a-zA-Z0-9_$]/.test(sourceCode[i])) id += sourceCode[i++];
      tokens.push({ type: 'ident', value: id });
      continue;
    }
    if (/[0-9]/.test(ch)) {
      while (i < n && /[0-9a-zA-Z._]/.test(sourceCode[i])) i++;
      tokens.push({ type: 'number', value: '' });
      continue;
    }
    if (!/\s/.test(ch)) {
      if ((ch === '+' && next === '+') || (ch === '-' && next === '-')) {
        tokens.push({ type: 'incdec', value: ch + next });
        i += 2;
        continue;
      }
      tokens.push({ type: 'punct', value: ch });
    }
    i++;
  }

  function updateDepth(tok, depths) {
    if (tok.type !== 'punct') return;
    if (tok.value === '{') depths.brace++;
    else if (tok.value === '}') depths.brace = Math.max(0, depths.brace - 1);
    else if (tok.value === '(') depths.paren++;
    else if (tok.value === ')') depths.paren = Math.max(0, depths.paren - 1);
    else if (tok.value === '[') depths.bracket++;
    else if (tok.value === ']') depths.bracket = Math.max(0, depths.bracket - 1);
  }

  const specifiers = [];
  const depths = { brace: 0, paren: 0, bracket: 0 };

  for (let t = 0; t < tokens.length; t++) {
    const tok = tokens[t];
    const atTopLevel = depths.brace === 0 && depths.paren === 0 && depths.bracket === 0;

    if (!atTopLevel) {
      updateDepth(tok, depths);
      continue;
    }

    const prev = tokens[t - 1];
    const nxt = tokens[t + 1];
    if (
      !nxt ||
      (prev && prev.type === 'punct' && prev.value === '.') ||
      (nxt.type === 'punct' && nxt.value === ':')
    ) {
      updateDepth(tok, depths);
      continue;
    }

    if (tok.type === 'ident' && tok.value === 'import') {
      // Ignore dynamic import(...) and import.meta
      if (nxt.type === 'punct' && (nxt.value === '(' || nxt.value === '.')) {
        updateDepth(tok, depths);
        continue;
      }
      // Side-effect import: import './mod.js'
      if (nxt.type === 'string') {
        specifiers.push(nxt.value);
        t++;
        continue;
      }
      // import <clause> from 'spec'
      let k = t + 1;
      let innerBrace = 0;
      let matched = false;
      while (k < tokens.length) {
        const kt = tokens[k];
        if (kt.type === 'punct' && kt.value === '{') {
          innerBrace++;
        } else if (kt.type === 'punct' && kt.value === '}') {
          innerBrace = Math.max(0, innerBrace - 1);
        } else if (
          innerBrace === 0 &&
          kt.type === 'ident' &&
          kt.value === 'from' &&
          tokens[k + 1] &&
          tokens[k + 1].type === 'string'
        ) {
          specifiers.push(tokens[k + 1].value);
          t = k + 1;
          matched = true;
          break;
        } else if (innerBrace === 0 && kt.type === 'punct' && kt.value === ';') {
          break;
        }
        k++;
      }
      if (!matched) {
        updateDepth(tok, depths);
      }
      continue;
    }

    if (tok.type === 'ident' && tok.value === 'export') {
      // export * from 'spec'  |  export * as ns from 'spec'
      if (nxt.type === 'punct' && nxt.value === '*') {
        let k = t + 2;
        if (
          tokens[k] &&
          tokens[k].type === 'ident' &&
          tokens[k].value === 'as' &&
          tokens[k + 1]
        ) {
          k += 2;
        }
        if (
          tokens[k] &&
          tokens[k].type === 'ident' &&
          tokens[k].value === 'from' &&
          tokens[k + 1] &&
          tokens[k + 1].type === 'string'
        ) {
          specifiers.push(tokens[k + 1].value);
          t = k + 1;
          continue;
        }
      }

      // export { ... } from 'spec' (only when '}' is immediately followed by `from 'spec'`)
      if (nxt.type === 'punct' && nxt.value === '{') {
        let k = t + 2;
        let innerBrace = 1;
        while (k < tokens.length && innerBrace > 0) {
          if (tokens[k].type === 'punct' && tokens[k].value === '{') innerBrace++;
          else if (tokens[k].type === 'punct' && tokens[k].value === '}') innerBrace--;
          k++;
        }
        if (
          innerBrace === 0 &&
          tokens[k] &&
          tokens[k].type === 'ident' &&
          tokens[k].value === 'from' &&
          tokens[k + 1] &&
          tokens[k + 1].type === 'string'
        ) {
          specifiers.push(tokens[k + 1].value);
          t = k + 1;
          continue;
        }
      }
    }

    updateDepth(tok, depths);
  }

  return specifiers;
}

/**
 * Resolves a module specifier relative to `fromRelPath` using POSIX semantics.
 * Supports exact and prefix `importMap` entries, strips `?query` / `#hash`,
 * skips bare/builtin/remote specifiers, and probes `.js` / `.mjs` extensions.
 *
 * @param {string} fromRelPath
 * @param {string} specifier
 * @param {{ importMap?: Record<string, string>, fileSet: Set<string> }} options
 * @returns {string | null}
 */
export function resolveModuleSpecifier(fromRelPath, specifier, { importMap = {}, fileSet }) {
  if (typeof specifier !== 'string' || specifier.length === 0) {
    return null;
  }

  let mapped = specifier;
  if (Object.prototype.hasOwnProperty.call(importMap, mapped)) {
    mapped = importMap[mapped];
  } else {
    let bestPrefix = '';
    for (const key of Object.keys(importMap)) {
      if (key.endsWith('/') && mapped.startsWith(key) && key.length > bestPrefix.length) {
        bestPrefix = key;
      }
    }
    if (bestPrefix) {
      mapped = importMap[bestPrefix] + mapped.slice(bestPrefix.length);
    }
  }

  const clean = mapped.split(/[?#]/)[0];
  if (
    !clean.startsWith('./') &&
    !clean.startsWith('../') &&
    !clean.startsWith('/')
  ) {
    return null;
  }

  let candidate;
  if (clean.startsWith('/')) {
    candidate = path.posix.normalize(clean.slice(1));
  } else {
    const fromDir = path.posix.dirname(fromRelPath.replace(/\\/g, '/'));
    candidate = path.posix.normalize(path.posix.join(fromDir, clean));
  }

  if (candidate.startsWith('./')) {
    candidate = candidate.slice(2);
  }

  if (fileSet.has(candidate)) {
    return candidate;
  }
  if (!candidate.endsWith('.js') && !candidate.endsWith('.mjs')) {
    if (fileSet.has(candidate + '.js')) return candidate + '.js';
    if (fileSet.has(candidate + '.mjs')) return candidate + '.mjs';
  }
  return null;
}

/**
 * Builds a deterministic sorted import graph from an in-memory map/object of files.
 * @param {Map<string, string> | Record<string, string>} fileMap
 * @param {{ importMap?: Record<string, string> }} [options]
 * @returns {Map<string, string[]>}
 */
export function buildImportGraphFromFiles(fileMap, options = {}) {
  const importMap = options.importMap || {};
  const entries = fileMap instanceof Map
    ? Array.from(fileMap.entries())
    : Object.entries(fileMap);

  const normalized = entries
    .map(([k, v]) => [k.replace(/\\/g, '/').replace(/^\.\//, ''), String(v)])
    .sort((a, b) => a[0].localeCompare(b[0]));

  const fileSet = new Set(normalized.map(([k]) => k));
  const graph = new Map();

  for (const [relPath, code] of normalized) {
    const specs = extractStaticModuleSpecifiers(code);
    const deps = [];
    const seen = new Set();
    for (const spec of specs) {
      const target = resolveModuleSpecifier(relPath, spec, { importMap, fileSet });
      if (target && !seen.has(target)) {
        seen.add(target);
        deps.push(target);
      }
    }
    deps.sort();
    graph.set(relPath, deps);
  }

  return graph;
}

function scanModuleFiles(dir, out) {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (IGNORED_SCAN_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanModuleFiles(full, out);
    } else if (entry.isFile() && /\.(m?js)$/i.test(entry.name)) {
      out.push(full);
    }
  }
}

/**
 * Scans `scanDirs` on disk and builds a deterministic ES module import graph.
 * @param {string} rootDir
 * @param {{ scanDirs?: string[], importMapHtmlPath?: string | null }} [options]
 * @returns {Map<string, string[]>}
 */
export function buildImportGraphFromDisk(
  rootDir,
  { scanDirs = ['js', 'server'], importMapHtmlPath = 'index.html' } = {}
) {
  let importMap = {};
  if (importMapHtmlPath) {
    const htmlAbs = path.join(rootDir, importMapHtmlPath);
    if (fs.existsSync(htmlAbs)) {
      importMap = parseImportMapFromHtml(fs.readFileSync(htmlAbs, 'utf8'));
    }
  }

  const absFiles = [];
  for (const relDir of scanDirs) {
    scanModuleFiles(path.join(rootDir, relDir), absFiles);
  }
  absFiles.sort();

  const fileMap = new Map();
  for (const abs of absFiles) {
    const rel = path.relative(rootDir, abs).replace(/\\/g, '/');
    fileMap.set(rel, fs.readFileSync(abs, 'utf8'));
  }

  return buildImportGraphFromFiles(fileMap, { importMap });
}

/**
 * Computes all non-trivial Strongly Connected Components via Tarjan's algorithm in O(V + E).
 * Includes components of size >= 2 and single nodes with a self-loop (`v -> v`).
 * @param {Map<string, string[]>} graph
 * @returns {string[][]}
 */
export function findTarjanSCCs(graph) {
  let nextIndex = 0;
  const stack = [];
  const onStack = new Set();
  const indices = new Map();
  const lowlink = new Map();
  const sccs = [];

  const nodes = Array.from(graph.keys()).sort();

  function strongConnect(v) {
    indices.set(v, nextIndex);
    lowlink.set(v, nextIndex);
    nextIndex++;
    stack.push(v);
    onStack.add(v);

    const neighbors = graph.get(v) || [];
    for (const w of neighbors) {
      if (!graph.has(w)) continue;
      if (!indices.has(w)) {
        strongConnect(w);
        lowlink.set(v, Math.min(lowlink.get(v), lowlink.get(w)));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v), indices.get(w)));
      }
    }

    if (lowlink.get(v) === indices.get(v)) {
      const comp = [];
      while (true) {
        const w = stack.pop();
        onStack.delete(w);
        comp.push(w);
        if (w === v) break;
      }
      const hasSelfLoop = comp.length === 1 && (graph.get(v) || []).includes(v);
      if (comp.length > 1 || hasSelfLoop) {
        comp.sort();
        sccs.push(comp);
      }
    }
  }

  for (const node of nodes) {
    if (!indices.has(node)) {
      strongConnect(node);
    }
  }

  sccs.sort((a, b) => a[0].localeCompare(b[0]) || a.length - b.length);
  return sccs;
}

/**
 * Rotates a cycle node list so the lexicographically smallest node is first,
 * closes the loop (`min -> ... -> min`), and returns its canonical string.
 * @param {string[]} cycleNodes
 * @returns {string}
 */
export function canonicalizeCycle(cycleNodes) {
  if (!Array.isArray(cycleNodes) || cycleNodes.length === 0) {
    return '';
  }
  const nodes =
    cycleNodes.length > 1 && cycleNodes[0] === cycleNodes[cycleNodes.length - 1]
      ? cycleNodes.slice(0, -1)
      : cycleNodes.slice();

  let minIdx = 0;
  for (let i = 1; i < nodes.length; i++) {
    if (nodes[i].localeCompare(nodes[minIdx]) < 0) {
      minIdx = i;
    }
  }
  const rotated = [...nodes.slice(minIdx), ...nodes.slice(0, minIdx), nodes[minIdx]];
  return rotated.join(' -> ');
}

/**
 * Enumerates canonical elementary simple cycles inside SCCs up to `maxSccSize`.
 * Records larger SCCs in `oversizedSccs` to avoid exponential blowup.
 * @param {Map<string, string[]>} graph
 * @param {{ maxSccSize?: number, maxCycles?: number }} [options]
 * @returns {{ sccs: string[][], cycles: string[], oversizedSccs: string[][] }}
 */
export function findCanonicalSimpleCycles(graph, { maxSccSize = 20, maxCycles = 500 } = {}) {
  const sccs = findTarjanSCCs(graph);
  const cycles = [];
  const seen = new Set();
  const oversizedSccs = [];

  for (const comp of sccs) {
    if (comp.length > maxSccSize) {
      oversizedSccs.push(comp);
      continue;
    }
    for (let si = 0; si < comp.length; si++) {
      if (cycles.length >= maxCycles) break;
      const start = comp[si];
      const allowed = new Set(comp.slice(si));
      const pathStack = [start];
      const visited = new Set([start]);

      function dfs(u) {
        if (cycles.length >= maxCycles) return;
        const neighbors = graph.get(u) || [];
        for (const w of neighbors) {
          if (!allowed.has(w)) continue;
          if (w === start) {
            const canon = canonicalizeCycle(pathStack);
            if (!seen.has(canon)) {
              seen.add(canon);
              cycles.push(canon);
            }
          } else if (!visited.has(w)) {
            visited.add(w);
            pathStack.push(w);
            dfs(w);
            pathStack.pop();
            visited.delete(w);
          }
          if (cycles.length >= maxCycles) return;
        }
      }

      dfs(start);
    }
  }

  cycles.sort();
  return { sccs, cycles, oversizedSccs };
}

/**
 * Finds the shortest canonical witness cycle containing the directed edge `u -> v`
 * inside `sccSet` using deterministic BFS.
 * @param {Map<string, string[]>} graph
 * @param {Set<string>} sccSet
 * @param {string} u
 * @param {string} v
 * @returns {string}
 */
export function findShortestWitnessCycleForEdge(graph, sccSet, u, v) {
  if (u === v) {
    return `${u} -> ${u}`;
  }
  const queue = [[v]];
  const visited = new Set([v]);

  while (queue.length > 0) {
    const currentPath = queue.shift();
    const tail = currentPath[currentPath.length - 1];
    const neighbors = graph.get(tail) || [];
    for (const w of neighbors) {
      if (!sccSet.has(w)) continue;
      if (w === u) {
        return canonicalizeCycle([u, ...currentPath]);
      }
      if (!visited.has(w)) {
        visited.add(w);
        queue.push([...currentPath, w]);
      }
    }
  }

  return canonicalizeCycle([u, v]);
}

/**
 * Returns all sorted `'u -> v'` directed edges whose endpoints belong to the same
 * non-trivial SCC.
 * @param {Map<string, string[]>} graph
 * @param {string[][]} sccs
 * @returns {string[]}
 */
export function getCyclicEdges(graph, sccs) {
  const edges = [];
  for (const comp of sccs) {
    const compSet = new Set(comp);
    for (const u of comp) {
      const neighbors = graph.get(u) || [];
      for (const v of neighbors) {
        if (compSet.has(v)) {
          edges.push(`${u} -> ${v}`);
        }
      }
    }
  }
  edges.sort();
  return edges;
}

function toPredicate(pattern) {
  if (!pattern) return null;
  if (typeof pattern === 'function') return pattern;
  if (pattern instanceof RegExp) return (f) => pattern.test(f);
  return null;
}

function buildInducedSubgraph(graph, predicate) {
  const sub = new Map();
  const kept = new Set();
  for (const node of graph.keys()) {
    if (predicate(node)) kept.add(node);
  }
  for (const node of kept) {
    const deps = (graph.get(node) || []).filter((d) => kept.has(d));
    sub.set(node, deps);
  }
  return sub;
}

/**
 * Evaluates the ES module import cycle gate against a graph.
 *
 * Modes:
 * - Mode 1 (`legacyCyclicEdges` provided and non-empty): cyclic-edge ratchet for
 *   graphs containing large legacy SCCs. New cyclic edges fail with shortest witness
 *   cycles; resolved legacy edges are reported in `staleLegacyEntries`. If
 *   `legacyCycles` is also provided, small SCCs are checked strictly against it.
 * - Mode 2 (`legacyCycles` provided without `legacyCyclicEdges`): canonical simple
 *   cycle ratchet. Any cycle touching `forbiddenPattern` fails even if listed.
 * - Mode 3 (neither provided / both empty): strict mode; any cycle fails.
 *
 * In all modes, when `forbiddenPattern` and `enforceStrictSubgraph` are set, the
 * induced subgraph of matching files must have 0 internal cycles.
 */
export function evaluateImportCycleGate(graph, options = {}) {
  const {
    forbiddenPattern = (f) => /^js\/bot[^/]*\.js$/.test(f),
    enforceStrictSubgraph = true,
    legacyCycles = null,
    legacyCyclicEdges = null,
    maxSccSize = 20,
    maxCycles = 500
  } = options;

  const isForbidden = toPredicate(forbiddenPattern);
  const sccs = findTarjanSCCs(graph);
  const forbiddenSubgraphCycles = [];
  const forbiddenCycles = [];
  const newCycles = [];
  const newCyclicEdges = [];
  const knownLegacyCycles = [];
  const staleLegacyEntries = [];
  let cycles = [];
  let knownLegacyEdgeCount = 0;

  // Always enforce 0 internal cycles inside the forbidden (e.g. AI js/bot*.js) subgraph.
  if (isForbidden && enforceStrictSubgraph) {
    const subGraph = buildInducedSubgraph(graph, isForbidden);
    const subRes = findCanonicalSimpleCycles(subGraph, { maxSccSize, maxCycles });
    if (subRes.cycles.length > 0) {
      forbiddenSubgraphCycles.push(...subRes.cycles);
    } else if (subRes.oversizedSccs.length > 0) {
      for (const comp of subRes.oversizedSccs) {
        const compSet = new Set(comp);
        const u = comp[0];
        const v = (subGraph.get(u) || []).find((w) => compSet.has(w));
        if (v) {
          forbiddenSubgraphCycles.push(findShortestWitnessCycleForEdge(subGraph, compSet, u, v));
        }
      }
    }
  }

  const edgeAllowlist = legacyCyclicEdges ? new Set(legacyCyclicEdges) : null;
  const cycleAllowlist = legacyCycles ? new Set(legacyCycles) : null;
  const hasEdgeRatchet = edgeAllowlist !== null && edgeAllowlist.size > 0;
  const hasCycleRatchet = cycleAllowlist !== null && cycleAllowlist.size > 0;

  if (hasEdgeRatchet) {
    // Mode 1: cyclic-edge ratchet (tractable for arbitrarily large legacy SCCs)
    const currentEdges = getCyclicEdges(graph, sccs);
    const currentEdgeSet = new Set(currentEdges);

    // Map each node to its SCC set for witness cycle construction.
    const nodeToSccSet = new Map();
    for (const comp of sccs) {
      const compSet = new Set(comp);
      for (const node of comp) {
        nodeToSccSet.set(node, compSet);
      }
    }

    const witnessSeen = new Set();
    for (const edge of currentEdges) {
      if (edgeAllowlist.has(edge)) {
        knownLegacyEdgeCount++;
      } else {
        newCyclicEdges.push(edge);
        const [u, v] = edge.split(' -> ');
        const sccSet = nodeToSccSet.get(u);
        if (sccSet) {
          const witness = findShortestWitnessCycleForEdge(graph, sccSet, u, v);
          if (!witnessSeen.has(witness)) {
            witnessSeen.add(witness);
            newCycles.push(witness);
          }
        }
      }
    }

    for (const allowedEdge of edgeAllowlist) {
      if (!currentEdgeSet.has(allowedEdge)) {
        staleLegacyEntries.push(allowedEdge);
      }
    }

    // Also validate small SCCs canonically when legacyCycles is provided.
    const smallResult = findCanonicalSimpleCycles(graph, { maxSccSize, maxCycles });
    cycles = smallResult.cycles;
    if (hasCycleRatchet) {
      const detectedSmallSet = new Set(smallResult.cycles);
      for (const cyc of smallResult.cycles) {
        if (cycleAllowlist.has(cyc)) {
          knownLegacyCycles.push(cyc);
        } else if (!witnessSeen.has(cyc)) {
          witnessSeen.add(cyc);
          newCycles.push(cyc);
        }
      }
      for (const allowedCyc of cycleAllowlist) {
        if (!detectedSmallSet.has(allowedCyc)) {
          staleLegacyEntries.push(allowedCyc);
        }
      }
    }
  } else if (hasCycleRatchet) {
    // Mode 2: canonical simple-cycle ratchet
    const result = findCanonicalSimpleCycles(graph, { maxSccSize, maxCycles });
    cycles = result.cycles;
    const detectedSet = new Set(result.cycles);

    for (const cyc of result.cycles) {
      const nodes = cyc.split(' -> ').slice(0, -1);
      const touchesForbidden = isForbidden ? nodes.some((n) => isForbidden(n)) : false;
      if (touchesForbidden) {
        forbiddenCycles.push(cyc);
      } else if (cycleAllowlist.has(cyc)) {
        knownLegacyCycles.push(cyc);
      } else {
        newCycles.push(cyc);
      }
    }

    for (const comp of result.oversizedSccs) {
      const compSet = new Set(comp);
      const u = comp[0];
      const v = (graph.get(u) || []).find((w) => compSet.has(w));
      if (v) {
        const witness = findShortestWitnessCycleForEdge(graph, compSet, u, v);
        newCycles.push(witness);
      }
    }

    for (const allowedCyc of cycleAllowlist) {
      if (!detectedSet.has(allowedCyc)) {
        staleLegacyEntries.push(allowedCyc);
      }
    }
  } else {
    // Mode 3: strict mode - any cycle fails
    const result = findCanonicalSimpleCycles(graph, { maxSccSize, maxCycles });
    cycles = result.cycles;
    const seen = new Set();

    for (const cyc of result.cycles) {
      const nodes = cyc.split(' -> ').slice(0, -1);
      const touchesForbidden = isForbidden ? nodes.some((n) => isForbidden(n)) : false;
      if (touchesForbidden) {
        forbiddenCycles.push(cyc);
      } else {
        newCycles.push(cyc);
      }
      seen.add(cyc);
    }

    for (const comp of result.oversizedSccs) {
      const compSet = new Set(comp);
      const u = comp[0];
      const v = (graph.get(u) || []).find((w) => compSet.has(w));
      if (v) {
        const witness = findShortestWitnessCycleForEdge(graph, compSet, u, v);
        if (!seen.has(witness)) {
          seen.add(witness);
          newCycles.push(witness);
        }
      }
    }
  }

  newCycles.sort();
  newCyclicEdges.sort();
  forbiddenSubgraphCycles.sort();
  forbiddenCycles.sort();
  knownLegacyCycles.sort();
  staleLegacyEntries.sort();

  const ok =
    forbiddenSubgraphCycles.length === 0 &&
    forbiddenCycles.length === 0 &&
    newCycles.length === 0 &&
    newCyclicEdges.length === 0;

  return {
    ok,
    sccs,
    cycles,
    forbiddenSubgraphCycles,
    forbiddenCycles,
    newCycles,
    newCyclicEdges,
    knownLegacyCycles,
    knownLegacyEdgeCount,
    staleLegacyEntries
  };
}
