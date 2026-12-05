// =========================================================================
// SCRIPTS/TEST-ARENA1.JS - TESTY ETAPU 1 NOWEJ MAPY ARENA_1 (GORY ALLELUJA)
// Sprawdza rejestracje, 1. pozycje w UI/arenaPool, geometrie 4000x4000,
// 6 plaskich gor, 5 skosnych lian, przelot Rozerwanej Gory, 10 spawnow
// (spawnGrounder + evaluateSpawnSafety) oraz Care Package.
// =========================================================================

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.innerWidth = 1920;
globalThis.innerHeight = 1080;
globalThis.devicePixelRatio = 1;
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};
globalThis.document = {
  createElement: () => ({
    getContext: () => null,
    width: 1920,
    height: 1080,
    style: {}
  }),
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  removeEventListener: () => {}
};
globalThis.Image = class {
  constructor() {
    this.complete = true;
    this.src = '';
  }
};
globalThis.performance = { now: () => Date.now() };
const _store = new Map();
globalThis.localStorage = {
  getItem: (k) => (_store.has(k) ? _store.get(k) : null),
  setItem: (k, v) => _store.set(k, String(v)),
  removeItem: (k) => _store.delete(k)
};

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

await import('../js/config.js');
await import('../js/world.js');
const { switchArena, ARENA_PLATFORMS, getPlatformSurfaceY } = await import('../js/obstacles.js');
const { player } = await import('../js/player/state.js');
const { ARENAS, getActiveArena, setActiveArena, arena1 } = await import('../js/arenas/index.js');
const { ARENA_1_CONFIG, ARENA_1_MOUNTAINS, ARENA_1_VINES, ARENA_1_COVERS } = await import('../js/arenas/arena1/layout.js');
const { normalizeCameraArenaKey, getArenaCameraProfile, getArenaVisualBounds } = await import('../js/camera.js');
const { BRIEFING_ARENAS } = await import('../js/ui/uiState.js');
const { ACTIVE_LOBBY_ARENAS, normalizeLobbyArenaId } = await import('../js/ui/lobbyTemplate.js');
const { groundEntityAtSafeSpawn } = await import('../js/player/spawnGrounder.js');
const { evaluateSpawnSafety } = await import('../js/player/spawnSafety.js');
const { getCarePackageSurfaceY } = await import('../js/killstreaks/carePackage.js');

console.log('--- TEST 1: Rejestracja, normalizacja ID (klient/serwer) i 1. pozycja UI/arenaPool ---');
assert.strictEqual(ARENAS[Object.keys(ARENAS)[0]].id, 'arena-1', 'Pierwszy klucz w ARENAS musi wskazywac na arena-1');
assert.strictEqual(Object.keys(ARENAS).filter(k => k.startsWith('arena-'))[0], 'arena-1', 'arena-1 musi byc 1. wpisem arena-* w ARENAS');
for (const alias of ['ARENA_1', 'arena-1', '1', 'HALLELUJAH', 'HALLELUJAH_MOUNTAINS']) {
  setActiveArena(alias);
  assert.strictEqual(getActiveArena().id, 'arena-1', `Alias klienta nie rozwinal sie do arena-1: ${alias}`);
  assert.strictEqual(normalizeCameraArenaKey(alias), 'ARENA_1', `Kamera nie znormalizowala ${alias}`);
  assert.strictEqual(normalizeLobbyArenaId(alias), 'ARENA_1', `Lobby nie znormalizowalo ${alias}`);
}

const camProfile = getArenaCameraProfile('ARENA_1');
assert.strictEqual(camProfile.width, 4000);
assert.strictEqual(camProfile.height, 4000);
assert.deepStrictEqual(getArenaVisualBounds('ARENA_1'), { key: 'ARENA_1', left: 0, right: 4000, top: 0, bottom: 4000 });

// Normalizacja serwerowa (ekstrakcja funkcji z server/index.js bez odpalania nasluchu WS)
const serverSrc = read('server/index.js');
const fnMatch = serverSrc.match(/function normalizeServerArenaId\(rawId\)\s*\{[\s\S]*?\n\}/);
assert.ok(fnMatch, 'Brak normalizeServerArenaId w server/index.js');
const normalizeServerArenaId = vm.runInNewContext(`(${fnMatch[0]})`);
for (const alias of ['ARENA_1', 'arena-1', '1', 'HALLELUJAH', 'HALLELUJAH_MOUNTAINS']) {
  assert.strictEqual(normalizeServerArenaId(alias), 'ARENA_1', `Serwer nie znormalizowal ${alias}`);
}

// 1. pozycja w BRIEFING_ARENAS, ACTIVE_LOBBY_ARENAS, index.html i arenaPool
assert.strictEqual(BRIEFING_ARENAS[0].id, 'ARENA_1', 'ARENA_1 musi byc 1. w BRIEFING_ARENAS');
assert.strictEqual(ACTIVE_LOBBY_ARENAS[0].id, 'ARENA_1', 'ARENA_1 musi byc 1. w ACTIVE_LOBBY_ARENAS');

const htmlSrc = read('index.html');
const firstMpCardMatch = htmlSrc.match(/<div class="mp-arena-selector-grid">[\s\S]*?data-arena="([^"]+)"/);
assert.ok(firstMpCardMatch && firstMpCardMatch[1] === 'arena-1', 'Pierwsza karta w #mp-arena-select-card musi miec data-arena="arena-1"');

const wsSrc = read('js/networkWebSocket.js');
assert.ok(/arenaPool\s*=\s*\[\s*'ARENA_1'/.test(wsSrc), 'ARENA_1 musi byc na 1. pozycji arenaPool w js/networkWebSocket.js');

console.log('--- TEST 2: Geometria 4000x4000, 6 plaskich gor, 5 skosnych lian i przelot Rozerwanej Gory ---');
assert.strictEqual(arena1.width, 4000);
assert.strictEqual(arena1.height, 4000);
assert.deepStrictEqual(ARENA_1_CONFIG.bounds, { minX: 0, maxX: 4000, minY: 0, maxY: 4000 });
assert.strictEqual(ARENA_1_CONFIG.cloudFogY, 3680);
assert.strictEqual(ARENA_1_CONFIG.abyssDeathY, 3860);

const mountainGroups = new Set(ARENA_1_MOUNTAINS.map(m => m.mountainGroup));
assert.strictEqual(mountainGroups.size, 6, 'Musi byc dokladnie 6 gor');
for (const m of ARENA_1_MOUNTAINS) {
  assert.strictEqual(m.solid, true);
  assert.strictEqual(m.isPlatform, true);
  assert.strictEqual(m.oneWay, false);
  assert.strictEqual(m.isSlope, undefined, `${m.id} musi miec idealnie plaski szczyt`);
}

assert.strictEqual(ARENA_1_COVERS.length, 2, 'Polnocny Szczyt ma 2 omszale glazy (isCover)');
assert.strictEqual(ARENA_1_VINES.length, 5, 'Musi byc dokladnie 5 skosnych lian');
for (const v of ARENA_1_VINES) {
  assert.strictEqual(v.isSlope, true, `${v.id} musi miec isSlope: true`);
  assert.strictEqual(v.isDropThrough, true, `${v.id} musi miec isDropThrough: true`);
  assert.strictEqual(v.dropThrough, true, `${v.id} musi miec dropThrough: true`);
  const angleDeg = Math.abs(Math.atan2(v.endY - v.startY, v.w) * (180 / Math.PI));
  assert.ok(angleDeg >= 22 && angleDeg <= 35, `${v.id} kat ${angleDeg.toFixed(1)} deg poza [22, 35]`);
  const midX = v.x + v.w * 0.5;
  const midY = getPlatformSurfaceY(v, midX, 3860);
  assert.ok(Math.abs(midY - (v.startY + v.endY) * 0.5) < 1, `${v.id} powierzchnia skosu nie zgadza sie`);
}

// Rozerwana Gora: przelot >= 260 px i 0 koliderow w srodku
const tornUp = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_torn_upper');
const tornLow = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_torn_lower');
assert.ok(tornUp && tornLow);
const gapHeight = tornLow.y - (tornUp.y + tornUp.h);
assert.ok(gapHeight >= 260, `Przelot Rozerwanej Gory musi miec >= 260 px, ma ${gapHeight}`);
assert.strictEqual(gapHeight, 290);

for (const plat of arena1.platforms) {
  if (plat === tornUp || plat === tornLow) continue;
  const pLeft = plat.x;
  const pRight = plat.x + (plat.w || 0);
  const pTop = plat.y;
  const pBot = plat.y + (plat.h || plat.thickness || 20);
  const overlapX = pRight > tornUp.x + 2 && pLeft < tornUp.x + tornUp.w - 2;
  const overlapGapY = pBot > (tornUp.y + tornUp.h + 2) && pTop < (tornLow.y - 2);
  assert.ok(!(overlapX && overlapGapY), `Kolidujaca platforma ${plat.id} wewnatrz szczeliny Rozerwanej Gory!`);
}

console.log('--- TEST 3: Wszystkie 10 spawnow uziemiaja sie bezpiecznie (< 3620) ---');
switchArena('ARENA_1', player);
assert.strictEqual(ARENA_1_CONFIG.spawns.length, 10, 'Musi byc dokladnie 10 punktow spawnu');
for (let i = 0; i < ARENA_1_CONFIG.spawns.length; i++) {
  const sp = ARENA_1_CONFIG.spawns[i];
  const probe = { w: 28, h: 74, facing: sp.facing || 1, team: sp.team || 'CYAN' };
  const grounded = groundEntityAtSafeSpawn(probe, sp, arena1, ARENA_PLATFORMS, [], 3860, ARENA_1_CONFIG.spawns);
  assert.ok(grounded, `Spawn ${i} (${sp.label}) nie przeszedl groundEntityAtSafeSpawn`);
  assert.ok(grounded.surfaceY < 3620, `Spawn ${i} za nisko: ${grounded.surfaceY}`);
  const safety = evaluateSpawnSafety({ x: grounded.x, y: grounded.y, facing: grounded.facing }, arena1, probe, 3860);
  assert.ok(safety.safe, `Spawn ${i} (${sp.label}) nie przeszedl evaluateSpawnSafety`);
}

// Punkt spawnu nr 9 w przelocie Rozerwanej Gory na Y = 2180
const gapSpawn = ARENA_1_CONFIG.spawns.find(s => s.label === 'ROZERWANA_GORA_PRZELOT');
assert.ok(gapSpawn);
const gapProbe = { w: 28, h: 74, facing: -1, team: 'ORANGE' };
const gapGrounded = groundEntityAtSafeSpawn(gapProbe, gapSpawn, arena1, ARENA_PLATFORMS, [], 3860, []);
assert.strictEqual(gapGrounded.surfaceY, 2180, 'Spawn w Rozerwanej Gorze musi stac na Y = 2180');

console.log('--- TEST 4: Care Package poprawnie wyznacza ladowanie na gorach i nie klinuje sie w szczelinach ---');
assert.strictEqual(getCarePackageSurfaceY(1000), 880, 'Care Package nad Polnocnym Szczytem musi ladowac na Y = 880');
assert.strictEqual(getCarePackageSurfaceY(3000), 420, 'Care Package nad Wschodnim Klifem musi ladowac na Y = 420');
assert.strictEqual(getCarePackageSurfaceY(3450), 1800, 'Care Package w szczelinie wodospadu (3450) przelatuje przez luke Y=420 i laduje na Rozerwanej Gorze (Y=1800)');
assert.strictEqual(getCarePackageSurfaceY(200, { fromBottomY: 2300 }), 3860, 'Care Package nad otwarta otchlania (200, fromBottomY=2300) spada do abyssDeathY (3860)');
assert.strictEqual(getCarePackageSurfaceY(2800, { fromBottomY: 1920 }), 2180, 'Care Package zrzucany w szczeline Rozerwanej Gory (fromBottomY: 1920) musi ladowac na Y = 2180');

console.log('[OK] test-arena1: rejestracja, geometria 4000x4000, 10 spawnow, 5 lian i Care Package przeszly pomyslnie.');
