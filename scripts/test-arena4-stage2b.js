// =========================================================================
// SCRIPTS/TEST-ARENA4-STAGE2B.JS
// Testy regresyjne dla Etapu 2B Areny 4 (PAS ORBITALNY - MALOWANE WEBP):
// 1. Weryfikacja wszystkich 10 plikow WebP w assets/arena4/ (naglowek RIFF/WEBP,
//    niepuste rozmiary, dokladne wymiary, lekka waga pod mobile) + kopia w dist/
// 2. Dzialanie assets.js w trybie headless Node (brak Image/document -> 0 crashy,
//    czysty fallback Canvas2D) oraz z zamockowanymi obrazami + jednorazowy baking 1:1
// 3. Jednolita paleta chlodnego bazaltu vs cieple wnetrza jaskin na 3 planetoidach
// 4. Wariant 1: stalowe pomosty (steel_catwalk + catwalkSupports) bez jakichkolwiek
//    zmian geometrii kolizji i przy 100% spojnym NavGraph (1 skladowa, 0 jump-streams)
// 5. Audyt renderera (tryb fallback ORAZ aktywne sprite'y WebP + wypieczone warstwy):
//    0 NaN, 0 shadowBlur > 0, 0 gradientow w draw(), 0 ctx.filter, 0 rebakingu w draw()
// ZERO EMOJIS.
// =========================================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function parseWebpDimensions(buf) {
  assert.ok(buf.length >= 30, 'WebP buffer too short');
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF', 'Missing RIFF signature');
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP', 'Missing WEBP signature');
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { width: w, height: h, chunk };
  }
  if (chunk === 'VP8 ') {
    // Lossy keyframe: 3 bytes frame tag + 3 bytes start code 0x9d 0x01 0x2a at offset 23..25
    const w = buf.readUInt16LE(26) & 0x3fff;
    const h = buf.readUInt16LE(28) & 0x3fff;
    return { width: w, height: h, chunk };
  }
  if (chunk === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    const w = (bits & 0x3fff) + 1;
    const h = ((bits >> 14) & 0x3fff) + 1;
    return { width: w, height: h, chunk };
  }
  throw new Error(`Unsupported WebP chunk header: ${chunk}`);
}

const EXPECTED_WEBP_ASSETS = [
  { key: 'rockExteriorTile', file: 'assets/arena4/rock_exterior_tile.webp', width: 1024, height: 1024, maxKB: 260 },
  { key: 'cavernInteriorTile', file: 'assets/arena4/cavern_interior_tile.webp', width: 1024, height: 1024, maxKB: 260 },
  { key: 'debrisRocksSheet', file: 'assets/arena4/debris_rocks_sheet.webp', width: 1024, height: 512, maxKB: 200 },
  { key: 'spaceBackdrop', file: 'assets/arena4/space_backdrop.webp', width: 1600, height: 900, maxKB: 220 },
  { key: 'planetoidP01', file: 'assets/arena4/planetoid_p01.webp', width: 1536, height: 1536, minKB: 100, maxKB: 360 },
  { key: 'planetoidP02', file: 'assets/arena4/planetoid_p02.webp', width: 1728, height: 1728, minKB: 100, maxKB: 360 },
  { key: 'planetoidP03', file: 'assets/arena4/planetoid_p03.webp', width: 1920, height: 1920, minKB: 100, maxKB: 360 },
  { key: 'turretP01Cradle', file: 'assets/arena4/turret_p01_cradle.webp', width: 300, height: 188, maxKB: 96 },
  { key: 'turretP01Station', file: 'assets/arena4/turret_p01_station.webp', width: 512, height: 256, maxKB: 96 },
  { key: 'turretP01Barrel', file: 'assets/arena4/turret_p01_barrel.webp', width: 260, height: 42, maxKB: 64 },
  { key: 'turretP01RecoilBolt', file: 'assets/arena4/turret_p01_recoil_bolt.webp', width: 128, height: 64, maxKB: 48 },
  { key: 'turretP02Barrel', file: 'assets/arena4/turret_p02_barrel.webp', width: 320, height: 204, maxKB: 64 },
  { key: 'turretP03Barrel', file: 'assets/arena4/turret_p03_barrel.webp', width: 356, height: 140, maxKB: 64 },
  { key: 'turretAutocannonCasemate', file: 'assets/arena4/turret_autocannon_casemate.webp', width: 256, height: 256, maxKB: 64 },
  { key: 'turretAutocannonBarrel', file: 'assets/arena4/turret_autocannon_barrel.webp', width: 320, height: 96, maxKB: 64 },
  { key: 'turretMortarCasemate', file: 'assets/arena4/turret_mortar_casemate.webp', width: 256, height: 256, maxKB: 64 },
  { key: 'turretMortarBarrel', file: 'assets/arena4/turret_mortar_barrel.webp', width: 320, height: 144, maxKB: 64 },
  { key: 'turretRailgunCasemate', file: 'assets/arena4/turret_railgun_casemate.webp', width: 256, height: 256, maxKB: 64 },
  { key: 'turretRailgunBarrel', file: 'assets/arena4/turret_railgun_barrel.webp', width: 384, height: 144, maxKB: 64 }
];

// Minimal environment for importing engine modules (Test 4 explicitly deletes Image & document)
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
  globalThis.CustomEvent = class CustomEvent {
    constructor(type, opts = {}) { this.type = type; this.detail = opts.detail; }
  };
  globalThis.dispatchEvent = () => {};
  globalThis.performance = globalThis.performance || { now: () => Date.now() };
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); }
  };
  globalThis.Image = class BootMockImage {
    constructor() { this.complete = false; this.naturalWidth = 0; this.naturalHeight = 0; this._src = ''; }
    set src(v) { this._src = String(v || ''); }
    get src() { return this._src; }
  };
  globalThis.document = {
    createElement: () => ({ getContext: () => null, style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, appendChild() {}, addEventListener() {} }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };
}

setupEnv();

await import('../js/config.js');
await import('../js/world.js');
const { switchArena } = await import('../js/obstacles.js');
const { player } = await import('../js/player.js');
const {
  ARENA_4_ASSET_URLS,
  ARENA_4_WORLD_W,
  ARENA_4_WORLD_H,
  ARENA_4_ABYSS_DEATH_Y,
  ARENA_4_PLATFORMS,
  ARENA_4_PLANETOID_DEFS,
  ARENA_4_CTF_BASES,
  planetoidStates,
  orbitalControlState,
  resetArena4,
  updateArena4,
  preloadArena4Backdrop,
  drawArena4Background,
  drawArena4Foreground,
  initArena4Assets,
  getArena4AssetStatus,
  getPlanetoidBakedLayers,
  getPlanetoidUnifiedSprite,
  bakeAllPlanetoidLayers,
  setArena4AssetsForTest,
  resetArena4Assets,
  getTurretSpriteRegistry,
  drawPlanetoidTerminalAndBulkhead,
  getBeltBackgroundStats
} = await import('../js/arenas/arena4/index.js');
const { buildArenaNavGraph, getNavGraphStats, findNavPath } = await import('../js/botNavGraph.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`[PASS] ${name}`);
}

function createAuditCtx() {
  const stats = {
    nanCount: 0,
    maxShadowBlur: 0,
    gradientCalls: 0,
    filterUsed: false,
    drawCalls: 0,
    drawImageCalls: 0,
    drawnSources: new Set(),
    drawnOrder: []
  };
  function checkArgs(args) {
    for (let i = 0; i < args.length; i++) {
      const v = args[i];
      if (typeof v === 'number' && !Number.isFinite(v)) stats.nanCount++;
    }
  }
  let _sb = 0;
  let _flt = 'none';
  const ctx = {
    canvas: { width: 1280, height: 720, clientWidth: 1280, clientHeight: 720 },
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '10px monospace',
    textAlign: 'left',
    textBaseline: 'top',
    globalAlpha: 1,
    get shadowBlur() { return _sb; },
    set shadowBlur(v) { _sb = v; if (v > stats.maxShadowBlur) stats.maxShadowBlur = v; },
    get filter() { return _flt; },
    set filter(v) { _flt = v; if (v && v !== 'none') stats.filterUsed = true; },
    save() {},
    restore() {},
    translate(...a) { checkArgs(a); },
    rotate(...a) { checkArgs(a); },
    scale(...a) { checkArgs(a); },
    setTransform(...a) { checkArgs(a); },
    setLineDash() {},
    beginPath() {},
    closePath() {},
    clip() {},
    moveTo(...a) { checkArgs(a); },
    lineTo(...a) { checkArgs(a); },
    arc(...a) { checkArgs(a); },
    fill() { stats.drawCalls++; },
    stroke() { stats.drawCalls++; },
    fillRect(...a) { checkArgs(a); stats.drawCalls++; },
    strokeRect(...a) { checkArgs(a); stats.drawCalls++; },
    drawImage(src, ...a) {
      checkArgs(a);
      stats.drawCalls++;
      stats.drawImageCalls++;
      const tag = src ? (src._tag || src.src || src) : null;
      if (tag) {
        stats.drawnSources.add(tag);
        stats.drawnOrder.push(tag);
      }
    },
    fillText(_t, ...a) { checkArgs(a); stats.drawCalls++; },
    createLinearGradient() { stats.gradientCalls++; return { addColorStop() {} }; },
    createRadialGradient() { stats.gradientCalls++; return { addColorStop() {} }; },
    createPattern() { return {}; }
  };
  return { ctx, stats };
}

function createMockOffscreenDocument() {
  const createdCanvases = [];
  const doc = {
    createElement(tag) {
      if (tag === 'canvas') {
        const c = {
          width: 0,
          height: 0,
          _tag: `offscreen_${createdCanvases.length}`,
          getContext(type) {
            if (type !== '2d') return null;
            return {
              canvas: c,
              fillStyle: '#000',
              strokeStyle: '#000',
              lineWidth: 1,
              lineCap: 'butt',
              lineJoin: 'miter',
              globalAlpha: 1,
              globalCompositeOperation: 'source-over',
              save() {},
              restore() {},
              clearRect() {},
              scale() {},
              translate() {},
              beginPath() {},
              closePath() {},
              moveTo() {},
              lineTo() {},
              arc() {},
              clip() {},
              fill() {},
              stroke() {},
              fillRect() {},
              strokeRect() {},
              createPattern() { return {}; },
              createLinearGradient() { return { addColorStop() {} }; },
              createRadialGradient() { return { addColorStop() {} }; }
            };
          }
        };
        createdCanvases.push(c);
        return c;
      }
      return { getContext: () => null };
    }
  };
  return { doc, createdCanvases };
}

// 1. Wszystkie 14 plikow WebP w assets/arena4/ (w tym 4 nowe P-01 Art-First: RIFF/WEBP, wymiary, waga + dist/)
test('1. All 14 Arena 4 WebP files (incl. 4 P-01 Art-First assets) exist with valid RIFF/WEBP headers, exact dimensions, mobile-friendly size, and dist/ build copy', () => {
  let totalBytes = 0;
  for (const spec of EXPECTED_WEBP_ASSETS) {
    assert.equal(ARENA_4_ASSET_URLS[spec.key], spec.file, `ARENA_4_ASSET_URLS.${spec.key} mismatch`);
    const absPath = path.join(ROOT_DIR, spec.file);
    assert.equal(fs.existsSync(absPath), true, `Missing required WebP asset: ${spec.file}`);
    const buf = fs.readFileSync(absPath);
    assert.ok(buf.length > 512, `${spec.file} unexpectedly tiny (${buf.length} B)`);
    const kb = buf.length / 1024;
    if (spec.minKB) {
      assert.ok(kb >= spec.minKB, `${spec.file} unexpectedly small: ${kb.toFixed(1)} KB < ${spec.minKB} KB`);
    }
    assert.ok(kb <= spec.maxKB, `${spec.file} too heavy for mobile: ${kb.toFixed(1)} KB > ${spec.maxKB} KB`);
    totalBytes += buf.length;

    const dims = parseWebpDimensions(buf);
    assert.equal(dims.width, spec.width, `${spec.file} width expected ${spec.width}, got ${dims.width}`);
    assert.equal(dims.height, spec.height, `${spec.file} height expected ${spec.height}, got ${dims.height}`);
  }
  const totalKB = totalBytes / 1024;
  assert.ok(totalKB <= 1400, `Total Arena 4 WebP bundle (${totalKB.toFixed(1)} KB) should stay lightweight <= 1400 KB`);

  // Weryfikacja, ze scripts/build-static.mjs kopiuje rekurencyjnie caly katalog assets/ do dist/assets/
  const buildScript = fs.readFileSync(path.join(ROOT_DIR, 'scripts', 'build-static.mjs'), 'utf8');
  assert.ok(buildScript.includes("fs.cpSync(path.join(ROOT_DIR, 'assets'), path.join(DIST_DIR, 'assets'), { recursive: true })"),
    'build-static.mjs must recursively copy assets/ into dist/assets/');

  // Jesli dist/ juz istnieje (np. po npm run build), potwierdz obecnosc kazdego WebP w dist/assets/arena4/
  const distArena4Dir = path.join(ROOT_DIR, 'dist', 'assets', 'arena4');
  if (fs.existsSync(distArena4Dir)) {
    for (const spec of EXPECTED_WEBP_ASSETS) {
      const distFile = path.join(ROOT_DIR, 'dist', spec.file);
      assert.equal(fs.existsSync(distFile), true, `Missing built WebP in dist/: ${spec.file}`);
    }
  }
});

// 2. Jednolita kolorystyka chlodnego bazaltu na zewnatrz vs cieple wnetrza jaskin na 3 planetoidach
test('2. Unified basalt exterior palette and warm cutaway cavern interior across all 3 planetoids (no cyan/orange/purple rock outlines)', () => {
  const p1 = ARENA_4_PLANETOID_DEFS[0];
  const p2 = ARENA_4_PLANETOID_DEFS[1];
  const p3 = ARENA_4_PLANETOID_DEFS[2];

  assert.equal(p1.rockFill, p2.rockFill, 'P-01 and P-02 must share unified rockFill');
  assert.equal(p2.rockFill, p3.rockFill, 'P-02 and P-03 must share unified rockFill');
  assert.equal(p1.rockStroke, p2.rockStroke, 'P-01 and P-02 must share unified rockStroke');
  assert.equal(p2.rockStroke, p3.rockStroke, 'P-02 and P-03 must share unified rockStroke');
  assert.equal(p1.channelFill, p2.channelFill, 'All planetoids must share warm cavern channelFill');
  assert.equal(p2.channelFill, p3.channelFill, 'All planetoids must share warm cavern channelFill');
  assert.equal(p1.linerColor, p2.linerColor, 'Rock liners must be unified neutral slate');
  assert.equal(p2.linerColor, p3.linerColor, 'Rock liners must be unified neutral slate');

  // Wyklucz stare kolorowe kontury skal (cyjan/pomarancz/fiolet)
  for (const def of ARENA_4_PLANETOID_DEFS) {
    assert.notEqual(def.rockStroke.toLowerCase(), '#38bdf8');
    assert.notEqual(def.rockStroke.toLowerCase(), '#f97316');
    assert.notEqual(def.rockStroke.toLowerCase(), '#a855f7');
    assert.notEqual(def.linerColor.toLowerCase(), '#38bdf8');
    assert.notEqual(def.linerColor.toLowerCase(), '#f97316');
    assert.notEqual(def.linerColor.toLowerCase(), '#22d3ee');
  }
});

// 3. P-01 / P-02 / P-03 Art-First: calkowity brak steel_catwalk na wszystkich 3 planetoidach, 1-skladowy NavGraph (100%)
test('3. All 3 planetoids use Art-First unified WebPs (ZERO steel_catwalk, offset 0/0, 0 caveBraces) with 1-component 100% NavGraph and 0 jump-streams', () => {
  const p1Platforms = ARENA_4_PLATFORMS.filter((p) => p && p.planetoidId === 'ODLAMEK');
  assert.equal(p1Platforms.some((p) => p.id === 'a4_p1_chimney_ledge'), false,
    'a4_p1_chimney_ledge must be completely removed from P-01');
  assert.equal(ARENA_4_PLANETOID_DEFS[0].unifiedSpriteUrl, 'assets/arena4/planetoid_p01.webp',
    'P-01 must declare unifiedSpriteUrl pointing to planetoid_p01.webp');
  assert.equal(ARENA_4_PLANETOID_DEFS[1].unifiedSpriteUrl, 'assets/arena4/planetoid_p02.webp',
    'P-02 must declare unifiedSpriteUrl pointing to planetoid_p02.webp');
  assert.equal(ARENA_4_PLANETOID_DEFS[2].unifiedSpriteUrl, 'assets/arena4/planetoid_p03.webp',
    'P-03 must declare unifiedSpriteUrl pointing to planetoid_p03.webp');
  for (const def of ARENA_4_PLANETOID_DEFS) {
    assert.equal(def.unifiedSpriteOffsetX, 0, `${def.code} unifiedSpriteOffsetX must stay 0 (1:1 match with manual collisions)`);
    assert.equal(def.unifiedSpriteOffsetY, 0, `${def.code} unifiedSpriteOffsetY must stay 0 (1:1 match with manual collisions)`);
    assert.equal(def.caveBraces.length, 0, `${def.code} must have ZERO mining caveBraces`);
    assert.equal(def.hasBakedStation, true, `${def.code} must declare hasBakedStation=true`);
  }

  // ZERO steel_catwalk po wpieciu wszystkich 3 planetoid Art-First
  const catwalks = ARENA_4_PLATFORMS.filter((p) => p && p.surfaceStyle === 'steel_catwalk');
  assert.equal(catwalks.length, 0, `All 3 Art-First planetoids must have ZERO steel_catwalk platforms (found ${catwalks.map((c) => c.id).join(', ')})`);

  // Pelna spojnosc NavGraph (1 skladowa, 0 jump-streams, trasa CTF Blue <-> Red)
  const jumpStreams = ARENA_4_PLATFORMS.filter((p) => p.type === 'jump_stream' || p.isJumpStream);
  assert.equal(jumpStreams.length, 0, `Arena 4 must keep 0 jump-streams (found ${jumpStreams.length})`);

  switchArena('ARENA_4', player);
  resetArena4();
  const graph = buildArenaNavGraph({
    arenaId: 'ARENA_4',
    worldMinX: 0,
    worldWidth: ARENA_4_WORLD_W,
    worldMinY: 0,
    worldHeight: ARENA_4_WORLD_H,
    killY: ARENA_4_ABYSS_DEATH_Y,
    botWidth: 26,
    botHeight: 72,
    platforms: ARENA_4_PLATFORMS.slice()
  });
  const navStats = getNavGraphStats(graph);
  assert.equal(navStats.componentCount, 1, `NavGraph must stay 1 connected component (got ${navStats.componentCount})`);
  assert.equal(navStats.mainComponentPct, 100, `NavGraph must stay 100% connected (got ${navStats.mainComponentPct}%)`);

  const buf = new Int32Array(256);
  const opts = { canFly: true, maxFlyFuel: 144 };
  const pathBtoR = findNavPath(graph, ARENA_4_CTF_BASES.blue.x, ARENA_4_CTF_BASES.blue.y, ARENA_4_CTF_BASES.red.x, ARENA_4_CTF_BASES.red.y, buf, 256, opts);
  const pathRtoB = findNavPath(graph, ARENA_4_CTF_BASES.red.x, ARENA_4_CTF_BASES.red.y, ARENA_4_CTF_BASES.blue.x, ARENA_4_CTF_BASES.blue.y, buf, 256, opts);
  assert.ok(pathBtoR >= 2, `NavGraph must connect CTF Blue -> Red (len=${pathBtoR})`);
  assert.ok(pathRtoB >= 2, `NavGraph must connect CTF Red -> Blue (len=${pathRtoB})`);
});

// 4. Bezpieczny tryb headless Node (brak Image / document): 0 crashy, czysty fallback + audyt renderera
test('4. Headless Node fallback (no Image, no document): zero crashes, clean Canvas2D fallback, 0 NaN/shadowBlur/gradients/filter', () => {
  const savedImage = globalThis.Image;
  const savedDocument = globalThis.document;
  delete globalThis.Image;
  delete globalThis.document;

  resetArena4Assets();
  assert.equal(typeof globalThis.Image, 'undefined');
  assert.equal(typeof globalThis.document, 'undefined');

  initArena4Assets();
  preloadArena4Backdrop();
  resetArena4(2028);
  for (let f = 0; f < 10; f++) {
    updateArena4(1 / 60, []);
  }

  const status = getArena4AssetStatus();
  assert.equal(status.loadedCount, 0, 'No images should be loaded when global Image is absent');
  assert.equal(status.bakedPlanetoids.ODLAMEK, false);
  assert.equal(status.bakedPlanetoids.KOPALNIA, false);
  assert.equal(status.bakedPlanetoids.BASTION, false);

  const { ctx, stats } = createAuditCtx();
  // Wymus aktywne stany ladowania/odrzutu dla pelnego pokrycia
  planetoidStates[0].recoilL = 10;
  planetoidStates[0].muzzleFlashTimer = 0.05;
  planetoidStates[1].mortarRecoil = 15;
  planetoidStates[1].mortarSmokeTimer = 0.25;
  planetoidStates[2].railRecoil = 11;
  planetoidStates[2].chargeRatio = 0.65;
  planetoidStates[2].railHeat = 0.70;

  drawArena4Background(ctx, { x: 2200, y: 1200, zoom: 0.55 });
  drawArena4Foreground(ctx, { x: 2200, y: 1200, zoom: 0.55 });

  assert.equal(stats.nanCount, 0, `Fallback renderer produced ${stats.nanCount} NaN args`);
  assert.equal(stats.maxShadowBlur, 0, `shadowBlur must stay 0 in fallback (got ${stats.maxShadowBlur})`);
  assert.equal(stats.gradientCalls, 0, `Gradients forbidden in draw() fallback (got ${stats.gradientCalls})`);
  assert.equal(stats.filterUsed, false, 'ctx.filter forbidden in fallback');
  assert.ok(stats.drawCalls > 150, `Expected rich fallback draw calls, got ${stats.drawCalls}`);

  globalThis.Image = savedImage;
  globalThis.document = savedDocument;
});

// 5. Pelna integracja WebP (P-01 / P-02 / P-03 Art-First unifiedSprite + lufy bez pudelka Canvas2D i bez wypiekania offscreen)
test('5. Loaded WebP sprites: all 3 planetoids use unifiedSprite + painted barrels (zero Canvas2D terminal box, zero offscreen baking, 0 draw() gradients/rebakes)', () => {
  const { doc, createdCanvases } = createMockOffscreenDocument();
  globalThis.document = doc;

  const mockImg = (tag, w, h) => ({
    _tag: tag,
    src: tag,
    complete: true,
    naturalWidth: w,
    naturalHeight: h
  });

  const mockSet = {
    rockExteriorTile: mockImg('rock_exterior_tile.webp', 1024, 1024),
    cavernInteriorTile: mockImg('cavern_interior_tile.webp', 1024, 1024),
    debrisRocksSheet: mockImg('debris_rocks_sheet.webp', 1024, 512),
    spaceBackdrop: mockImg('space_backdrop.webp', 1600, 900),
    planetoidP01: mockImg('planetoid_p01.webp', 1536, 1536),
    planetoidP02: mockImg('planetoid_p02.webp', 1728, 1728),
    planetoidP03: mockImg('planetoid_p03.webp', 1920, 1920),
    turretP01Cradle: mockImg('turret_p01_cradle.webp', 300, 188),
    turretP01Station: mockImg('turret_p01_station.webp', 512, 256),
    turretP01Barrel: mockImg('turret_p01_barrel.webp', 260, 42),
    turretP01RecoilBolt: mockImg('turret_p01_recoil_bolt.webp', 128, 64),
    turretP02Barrel: mockImg('turret_p02_barrel.webp', 320, 204),
    turretP03Barrel: mockImg('turret_p03_barrel.webp', 356, 140),
    turretAutocannonCasemate: mockImg('turret_autocannon_casemate.webp', 256, 256),
    turretAutocannonBarrel: mockImg('turret_autocannon_barrel.webp', 320, 96),
    turretMortarCasemate: mockImg('turret_mortar_casemate.webp', 256, 256),
    turretMortarBarrel: mockImg('turret_mortar_barrel.webp', 320, 144),
    turretRailgunCasemate: mockImg('turret_railgun_casemate.webp', 256, 256),
    turretRailgunBarrel: mockImg('turret_railgun_barrel.webp', 384, 144)
  };

  resetArena4Assets();
  setArena4AssetsForTest(mockSet);

  const status = getArena4AssetStatus();
  assert.equal(status.loadedCount, 19, `Expected all 19 WebP assets ready, got ${status.loadedCount}`);
  assert.equal(status.unifiedPlanetoids.ODLAMEK, true, 'P-01 ODLAMEK must expose unified painted sprite');
  assert.equal(status.unifiedPlanetoids.KOPALNIA, true, 'P-02 KOPALNIA must expose unified painted sprite');
  assert.equal(status.unifiedPlanetoids.BASTION, true, 'P-03 BASTION must expose unified painted sprite');
  assert.equal(getPlanetoidUnifiedSprite('ODLAMEK'), mockSet.planetoidP01);
  assert.equal(getPlanetoidUnifiedSprite('KOPALNIA'), mockSet.planetoidP02);
  assert.equal(getPlanetoidUnifiedSprite('BASTION'), mockSet.planetoidP03);
  assert.equal(status.bakedPlanetoids.ODLAMEK, false, 'P-01 must NOT waste offscreen canvas baking when unified sprite is ready');
  assert.equal(status.bakedPlanetoids.KOPALNIA, false, 'P-02 must NOT waste offscreen canvas baking when unified sprite is ready');
  assert.equal(status.bakedPlanetoids.BASTION, false, 'P-03 must NOT waste offscreen canvas baking when unified sprite is ready');

  // Rejestr sprite'ow dzial w turretRenderer.js (P-01: cradle + barrel, P-02: turretP02Barrel, P-03: turretP03Barrel, hasBakedStation=true)
  const reg = getTurretSpriteRegistry();
  assert.equal(reg.ODLAMEK.cradle, mockSet.turretP01Cradle);
  assert.equal(reg.ODLAMEK.station, mockSet.turretP01Station);
  assert.equal(reg.ODLAMEK.recoilBolt, mockSet.turretP01RecoilBolt);
  assert.equal(reg.ODLAMEK.barrelLeft, mockSet.turretP01Barrel);
  assert.equal(reg.ODLAMEK.barrelRight, mockSet.turretP01Barrel);
  assert.equal(reg.KOPALNIA.casemateShield, mockSet.turretMortarCasemate);
  assert.equal(reg.KOPALNIA.barrel, mockSet.turretP02Barrel);
  assert.equal(reg.BASTION.casemateShield, mockSet.turretRailgunCasemate);
  assert.equal(reg.BASTION.barrel, mockSet.turretP03Barrel);

  // Audyt P-01 drawPlanetoidTerminalAndBulkhead przy zaladowanych sprite'ach:
  // ZERO wektorowej skrzynki terminala (strokeRect=0, stroke=0, arc=0) — tylko minimalistyczna 2-3 px dioda + opcjonalny prompt!
  {
    let p1StrokeRects = 0;
    let p1Strokes = 0;
    let p1Arcs = 0;
    let p1FillRects = 0;
    let p1Texts = [];
    const p1SpyCtx = {
      fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '10px monospace',
      textAlign: 'left', textBaseline: 'top', globalAlpha: 1,
      save() {}, restore() {}, translate() {}, rotate() {}, beginPath() {}, closePath() {},
      moveTo() {}, lineTo() {}, drawImage() {},
      arc() { p1Arcs++; },
      stroke() { p1Strokes++; },
      strokeRect() { p1StrokeRects++; },
      fillRect() { p1FillRects++; },
      fillText(t) { p1Texts.push(t); }
    };
    resetArena4(2029);
    planetoidStates[0].localPlayerNearTerminal = true;
    planetoidStates[0].coreLocked = true;
    drawPlanetoidTerminalAndBulkhead(p1SpyCtx, planetoidStates[0], 1.2);
    assert.equal(p1Texts.includes('[MODUL WYMAGANY]'), true, 'P-01 must show [MODUL WYMAGANY] when locked');
    p1Texts = []; p1StrokeRects = 0; p1Strokes = 0; p1Arcs = 0; p1FillRects = 0;
    planetoidStates[0].coreLocked = false;
    drawPlanetoidTerminalAndBulkhead(p1SpyCtx, planetoidStates[0], 1.2);
    assert.equal(p1StrokeRects, 0, 'P-01 painted station must NOT draw vector terminal strokeRect box');
    assert.equal(p1Strokes, 0, 'P-01 painted station must NOT draw vector cables or range ring stroke');
    assert.equal(p1Arcs, 0, 'P-01 painted station must NOT draw cyan range circle arc');
    assert.ok(p1FillRects <= 2, `P-01 terminal overlay should only draw subtle LED/screen pulse (got ${p1FillRects} fillRects)`);
    assert.equal(p1Texts.includes('[3] PANEL'), true, 'P-01 must show clean [3] PANEL prompt when unlocked and player is near terminal');
  }

  const bgStats = getBeltBackgroundStats();
  assert.equal(bgStats.hasSpaceBackdrop, true);
  assert.equal(bgStats.riverMode, 'stardust');
  assert.equal(bgStats.riverRockCount, 0);
  assert.equal(bgStats.hasDebrisRocksSheet, false);

  const canvasCountBeforeDraw = createdCanvases.length;

  // Rysowanie 3 klatek z pelnymi sprite'ami WebP i wypieczonymi warstwami
  resetArena4(2029);
  planetoidStates[0].recoilL = 12;
  planetoidStates[1].mortarRecoil = 18;
  planetoidStates[2].railRecoil = 11;
  planetoidStates[2].chargeRatio = 0.78;
  planetoidStates[2].railHeat = 0.80;

  const { ctx, stats } = createAuditCtx();
  for (let f = 0; f < 3; f++) {
    updateArena4(1 / 60, []);
    drawArena4Background(ctx, { x: 2200, y: 1200, zoom: 0.55 });
    drawArena4Foreground(ctx, { x: 2200, y: 1200, zoom: 0.55 });
  }

  // ZERO ponownego wypiekania ani alokacji canvasow w petli draw()
  assert.equal(createdCanvases.length, canvasCountBeforeDraw,
    `draw() must NEVER allocate or rebake offscreen canvases (created ${createdCanvases.length - canvasCountBeforeDraw})`);
  assert.equal(stats.nanCount, 0, `Sprite renderer produced ${stats.nanCount} NaN args`);
  assert.equal(stats.maxShadowBlur, 0, `shadowBlur must remain 0 in WebP mode (got ${stats.maxShadowBlur})`);
  assert.equal(stats.gradientCalls, 0, `Gradients strictly forbidden in draw() WebP mode (got ${stats.gradientCalls})`);
  assert.equal(stats.filterUsed, false, 'ctx.filter strictly forbidden in draw() WebP mode');
  assert.ok(stats.drawImageCalls >= 20, `Expected WebP drawImage usage (backdrop + planetoids + turrets), got ${stats.drawImageCalls}`);

  // Potwierdz drawImage dla kazdej wymaganej kategorii grafik (bez debris_rocks_sheet.webp w rzece gwiezdnego pylu)
  const requiredDrawn = [
    'space_backdrop.webp',
    'planetoid_p01.webp',
    'turret_p01_cradle.webp',
    'turret_p01_barrel.webp',
    'planetoid_p02.webp',
    'turret_p02_barrel.webp',
    'planetoid_p03.webp',
    'turret_p03_barrel.webp'
  ];
  for (const tag of requiredDrawn) {
    assert.equal(stats.drawnSources.has(tag), true, `Expected ctx.drawImage to draw ${tag}`);
  }
  assert.equal(stats.drawnSources.has('debris_rocks_sheet.webp'), false, 'Stardust river must NOT draw debris_rocks_sheet.webp');
  assert.equal(stats.drawnSources.has('turret_p01_station.webp'), false, 'P-01 with hasBakedStation must NOT draw legacy turret_p01_station.webp');
  assert.equal(stats.drawnSources.has('turret_p01_recoil_bolt.webp'), false, 'P-01 with hasBakedStation must NOT draw legacy turret_p01_recoil_bolt.webp');
  assert.equal(stats.drawnSources.has('ODLAMEK_interiorCanvas'), false, 'P-01 must NOT draw legacy interiorCanvas when planetoid_p01.webp is ready');
  assert.equal(stats.drawnSources.has('ODLAMEK_exteriorCanvas'), false, 'P-01 must NOT draw legacy exteriorCanvas when planetoid_p01.webp is ready');
  assert.equal(stats.drawnSources.has('turret_mortar_casemate.webp'), false, 'P-02 with hasBakedStation must NOT draw legacy turret_mortar_casemate.webp');
  assert.equal(stats.drawnSources.has('KOPALNIA_interiorCanvas'), false, 'P-02 must NOT draw legacy interiorCanvas when planetoid_p02.webp is ready');
  assert.equal(stats.drawnSources.has('KOPALNIA_exteriorCanvas'), false, 'P-02 must NOT draw legacy exteriorCanvas when planetoid_p02.webp is ready');
  assert.equal(stats.drawnSources.has('turret_railgun_casemate.webp'), false, 'P-03 with hasBakedStation must NOT draw legacy turret_railgun_casemate.webp');
  assert.equal(stats.drawnSources.has('turret_railgun_barrel.webp'), false, 'P-03 with hasBakedStation must NOT draw legacy turret_railgun_barrel.webp');
  assert.equal(stats.drawnSources.has('BASTION_interiorCanvas'), false, 'P-03 must NOT draw legacy interiorCanvas when planetoid_p03.webp is ready');
  assert.equal(stats.drawnSources.has('BASTION_exteriorCanvas'), false, 'P-03 must NOT draw legacy exteriorCanvas when planetoid_p03.webp is ready');

  // Dokladna kolejnosc warstw P-01: barrel -> cradle -> planetoid_p01.webp
  const firstBarrelIdx = stats.drawnOrder.indexOf('turret_p01_barrel.webp');
  const firstCradleIdx = stats.drawnOrder.indexOf('turret_p01_cradle.webp');
  const firstPlanetoidIdx = stats.drawnOrder.indexOf('planetoid_p01.webp');
  assert.ok(firstBarrelIdx >= 0 && firstCradleIdx > firstBarrelIdx && firstPlanetoidIdx > firstCradleIdx,
    `P-01 draw order must be barrel -> cradle -> planetoid (got barrel=${firstBarrelIdx}, cradle=${firstCradleIdx}, planetoid=${firstPlanetoidIdx})`);

  // Dokladna kolejnosc warstw P-02: turret_p02_barrel.webp -> planetoid_p02.webp
  const firstP2BarrelIdx = stats.drawnOrder.indexOf('turret_p02_barrel.webp');
  const firstP2PlanetoidIdx = stats.drawnOrder.indexOf('planetoid_p02.webp');
  assert.ok(firstP2BarrelIdx >= 0 && firstP2PlanetoidIdx > firstP2BarrelIdx,
    `P-02 draw order must be barrel -> planetoid (got barrel=${firstP2BarrelIdx}, planetoid=${firstP2PlanetoidIdx})`);

  // Dokladna kolejnosc warstw P-03: turret_p03_barrel.webp -> planetoid_p03.webp
  const firstP3BarrelIdx = stats.drawnOrder.indexOf('turret_p03_barrel.webp');
  const firstP3PlanetoidIdx = stats.drawnOrder.indexOf('planetoid_p03.webp');
  assert.ok(firstP3BarrelIdx >= 0 && firstP3PlanetoidIdx > firstP3BarrelIdx,
    `P-03 draw order must be barrel -> planetoid (got barrel=${firstP3BarrelIdx}, planetoid=${firstP3PlanetoidIdx})`);

  // Powtorne wywolanie bakeAllPlanetoidLayers(false) jest idempotentne (0 nowych canvasow)
  const beforeRebakeCheck = createdCanvases.length;
  bakeAllPlanetoidLayers(false);
  assert.equal(createdCanvases.length, beforeRebakeCheck, 'Idempotent bakeAllPlanetoidLayers(false) must reuse existing canvases');

  resetArena4Assets();
  delete globalThis.document;
});

console.log(`\nALL ARENA 4 STAGE 2B WEBP & CATWALK TESTS PASSED (${passed}/${passed}).`);
