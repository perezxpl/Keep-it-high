// =========================================================================
// SCRIPTS/TEST-ARENA1.JS - TESTY GEOMETRII POLIGONOWEJ, KOLIZJI I LIAN ARENA_1
// Sprawdza rejestracje, 1. pozycje w UI/arenaPool, zamkniete poligony 6 gor,
// waski przeswit Rozerwanej Gory (110..145 px), pelna kolizje bryl (brak przelotu/przestrzalu),
// 2..3 ugięte liany bez kolizji z pociskami/granatami/molotovami, 10 spawnow i Care Package.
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
function readWebpDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  assert.strictEqual(buf.subarray(0, 4).toString('ascii'), 'RIFF', `Niepoprawny naglowek RIFF: ${filePath}`);
  assert.strictEqual(buf.subarray(8, 12).toString('ascii'), 'WEBP', `Niepoprawny naglowek WEBP: ${filePath}`);
  let off = 12;
  while (off + 8 <= buf.length) {
    const fourcc = buf.subarray(off, off + 4).toString('ascii');
    const chunkSize = buf.readUInt32LE(off + 4);
    const dataOff = off + 8;
    if (fourcc === 'VP8X' && chunkSize >= 10) {
      const w = 1 + (buf[dataOff + 4] | (buf[dataOff + 5] << 8) | (buf[dataOff + 6] << 16));
      const h = 1 + (buf[dataOff + 7] | (buf[dataOff + 8] << 8) | (buf[dataOff + 9] << 16));
      return { width: w, height: h };
    }
    if (fourcc === 'VP8L' && chunkSize >= 5) {
      const b0 = buf[dataOff + 1], b1 = buf[dataOff + 2], b2 = buf[dataOff + 3], b3 = buf[dataOff + 4];
      const w = 1 + (b0 | ((b1 & 0x3f) << 8));
      const h = 1 + (((b1 & 0xc0) >> 6) | (b2 << 2) | ((b3 & 0x0f) << 10));
      return { width: w, height: h };
    }
    if (fourcc === 'VP8 ' && chunkSize >= 10) {
      const w = buf.readUInt16LE(dataOff + 6) & 0x3fff;
      const h = buf.readUInt16LE(dataOff + 8) & 0x3fff;
      return { width: w, height: h };
    }
    off += 8 + chunkSize + (chunkSize & 1);
  }
  throw new Error(`Nie udalo sie odczytac wymiarow WebP: ${filePath}`);
}

globalThis.Image = class {
  constructor() {
    this.complete = true;
    this.naturalWidth = 1920;
    this.naturalHeight = 1080;
    this._src = '';
  }
  get src() { return this._src; }
  set src(val) {
    this._src = val;
    const rel = String(val || '').split('?')[0].replace(/^\.\//, '');
    const full = path.join(ROOT, rel);
    if (fs.existsSync(full) && rel.endsWith('.webp')) {
      const dims = readWebpDimensions(full);
      this.naturalWidth = dims.width;
      this.naturalHeight = dims.height;
    } else {
      this.naturalWidth = 1920;
      this.naturalHeight = 1080;
    }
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
const { isGroundAt } = await import('../js/world.js');
const {
  switchArena,
  ARENA_PLATFORMS,
  getPlatformSurfaceY,
  checkPlayerPlatformLanding,
  checkRayObstacleCollision,
  hasClearLineOfSight
} = await import('../js/obstacles.js');
const {
  pointInPolygon,
  getPolygonVerticalSpanAtX,
  resolveAABBvsClosedPolygon
} = await import('../js/obstacles/polygonCollision.js');
const { player } = await import('../js/player/state.js');
const { ARENAS, getActiveArena, setActiveArena, arena1 } = await import('../js/arenas/index.js');
const {
  ARENA_1_CONFIG,
  ARENA_1_MOUNTAINS,
  ARENA_1_VINE_CHAINS,
  ARENA_1_VINES,
  ARENA_1_COVERS,
  ARENA_1_WATERFALL,
  ARENA_1_GAP_VINES
} = await import('../js/arenas/arena1/layout.js');
const {
  arena1State,
  resetArena1,
  updateArena1,
  isArena1DebugCollisionsEnabled,
  setArena1DebugCollisions
} = await import('../js/arenas/arena1/state.js');
const {
  initArena1GeometryCache,
  resetArena1GeometryCache,
  getArena1MountainCacheStatus,
  drawArena1Mountains,
  drawArena1MossyCovers
} = await import('../js/arenas/arena1/geometry.js');
const {
  drawArena1BackAirspace,
  drawArena1BackgroundLayers,
  drawArena1BackClouds,
  drawArena1WaterfallAndLedge,
  prepareArena1BackgroundCache,
  getArena1BackgroundStatus
} = await import('../js/arenas/arena1/background.js');
const {
  drawArena1Background,
  drawArena1Foreground,
  getArena1PerfTelemetry
} = await import('../js/arenas/arena1/renderer.js');
const {
  arena1AirshipState,
  ARENA_1_AIRSHIP_ANCHORS,
  drawArena1Airship,
  prepareArena1AirshipBuffers,
  getArena1AirshipBufferStatus,
  getAirshipAnchorWorldPos,
  getAirshipCannonMuzzleWorldPos
} = await import('../js/arenas/arena1/airship.js');
const {
  arena1AirshipCombatState,
  resetArena1AirshipCombat,
  hasArena1VtolLineOfSight,
  isVtolMuzzleOccludedByRock,
  isPointInVtolFiringCone,
  drawArena1AirshipCombatBackdrop,
  VTOL_GUNSHIP_DANGER_ZONE
} = await import('../js/arenas/arena1/airshipCombat.js');
const {
  killstreakState,
  initKillstreaks,
  registerKillstreakKill,
  resetKillstreak,
  activateVtolGunship,
  spawnMortarStrike,
  setEquippedKillstreaks,
  getEquippedKillstreaks
} = await import('../js/killstreaks/index.js');
const { getSurfaceY: getMortarSurfaceY, activeMortarStrikes } = await import('../js/killstreaks/supportStrikes.js');
const { normalizeCameraArenaKey, getArenaCameraProfile, getArenaVisualBounds } = await import('../js/camera.js');
const { BRIEFING_ARENAS } = await import('../js/ui/uiState.js');
const { ACTIVE_LOBBY_ARENAS, normalizeLobbyArenaId } = await import('../js/ui/lobbyTemplate.js');
const { groundEntityAtSafeSpawn } = await import('../js/player/spawnGrounder.js');
const { evaluateSpawnSafety } = await import('../js/player/spawnSafety.js');
const { getCarePackageSurfaceY, rollCarePackageLoot } = await import('../js/killstreaks/carePackage.js');
const { AeroSuperGrenade } = await import('../js/projectiles/grenade.js');
const { MolotovCocktail } = await import('../js/weapons/molotov.js');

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

const serverSrc = read('server/index.js');
const fnMatch = serverSrc.match(/function normalizeServerArenaId\(rawId\)\s*\{[\s\S]*?\n\}/);
assert.ok(fnMatch, 'Brak normalizeServerArenaId w server/index.js');
const normalizeServerArenaId = vm.runInNewContext(`(${fnMatch[0]})`);
for (const alias of ['ARENA_1', 'arena-1', '1', 'HALLELUJAH', 'HALLELUJAH_MOUNTAINS']) {
  assert.strictEqual(normalizeServerArenaId(alias), 'ARENA_1', `Serwer nie znormalizowal ${alias}`);
}

assert.strictEqual(BRIEFING_ARENAS[0].id, 'ARENA_1', 'ARENA_1 musi byc 1. w BRIEFING_ARENAS');
assert.strictEqual(ACTIVE_LOBBY_ARENAS[0].id, 'ARENA_1', 'ARENA_1 musi byc 1. w ACTIVE_LOBBY_ARENAS');

const htmlSrc = read('index.html');
const firstMpCardMatch = htmlSrc.match(/<div class="mp-arena-selector-grid">[\s\S]*?data-arena="([^"]+)"/);
assert.ok(firstMpCardMatch && firstMpCardMatch[1] === 'arena-1', 'Pierwsza karta w #mp-arena-select-card musi miec data-arena="arena-1"');

const wsSrc = read('js/networkWebSocket.js');
assert.ok(/arenaPool\s*=\s*\[\s*'ARENA_1'/.test(wsSrc), 'ARENA_1 musi byc na 1. pozycji arenaPool w js/networkWebSocket.js');

console.log('--- TEST 2: 6 organicznych gor (zamkniete poligony, nierowne podloza) i waski przeswit Rozerwanej Gory ---');
assert.strictEqual(arena1.width, 4000);
assert.strictEqual(arena1.height, 4000);
assert.deepStrictEqual(ARENA_1_CONFIG.bounds, { minX: 0, maxX: 4000, minY: 0, maxY: 4000 });
assert.strictEqual(ARENA_1_CONFIG.cloudBackY, 3600);
assert.strictEqual(ARENA_1_CONFIG.cloudFogY, 3680);
assert.strictEqual(ARENA_1_CONFIG.cloudPlungeY, 3720);
assert.strictEqual(ARENA_1_CONFIG.cloudOpaqueY, 3860);
assert.strictEqual(ARENA_1_CONFIG.abyssDeathY, 3960);

const mountainGroups = new Set(ARENA_1_MOUNTAINS.map(m => m.mountainGroup));
assert.strictEqual(mountainGroups.size, 6, 'Musi byc dokladnie 6 gor');
assert.strictEqual(ARENA_1_MOUNTAINS.length, 9, '6 gor musi skladac sie z 9 zamknietych poligonow / spriteow');
for (const m of ARENA_1_MOUNTAINS) {
  assert.strictEqual(m.isClosedPolygon, true, `${m.id} musi miec isClosedPolygon: true`);
  assert.ok(Array.isArray(m.polygon) && m.polygon.length >= 16, `${m.id} musi miec gesty zamkniety wielokat >= 16 wierzcholkow (ma ${m.polygon?.length})`);
  const minSurfPts = 7;
  assert.ok(Array.isArray(m.surfacePoints) && m.surfacePoints.length >= minSurfPts, `${m.id} musi miec lamana grzbietu >= ${minSurfPts} wierzcholkow (ma ${m.surfacePoints?.length})`);
  assert.ok(m.spriteUrl && m.spriteBox && m.spriteBox.w > 0 && m.spriteBox.h > 0, `${m.id} musi miec spriteUrl i spriteBox`);
  assert.strictEqual(m.solid, true);
  assert.strictEqual(m.isPlatform, true);
  assert.strictEqual(m.oneWay, false);
  const topYs = m.surfacePoints.map(pt => pt.y);
  const distinctYs = new Set(topYs);
  assert.ok(distinctYs.size >= 4, `${m.id} grzbiet gorny nie moze byc plaska linia`);
  assert.ok(Math.max(...topYs) - Math.min(...topYs) >= 20, `${m.id} musi miec pofaldowany profil (>= 20 px roznicy)`);
  const maxAllowedSlopeDeg = 87;
  for (let i = 0; i < m.surfacePoints.length - 1; i++) {
    const a = m.surfacePoints[i];
    const b = m.surfacePoints[i + 1];
    const deg = Math.abs(Math.atan2(b.y - a.y, b.x - a.x) * (180 / Math.PI));
    assert.ok(deg <= maxAllowedSlopeDeg, `${m.id} segment grzbietu ${i} ma zbyt strome nachylenie ${deg.toFixed(1)} deg (limit ${maxAllowedSlopeDeg})`);
  }
}

assert.strictEqual(ARENA_1_COVERS.length, 2, 'Polnocny Szczyt ma 2 omszale glazy (isCover)');

const northWest = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_north_peak_west');
const northEast = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_north_peak_east');
assert.ok(northWest && northEast, 'Polnocny Szczyt musi byc podzielony na a1_north_peak_west i a1_north_peak_east');
assert.strictEqual(northWest.mountainGroup, 1);
assert.strictEqual(northEast.mountainGroup, 1);

// Weryfikacja kretego komina "S" miedzy polowkami Polnocnego Szczytu (przeswit gardla 145..190 px, S-przesuniecie >= 85 px)
const sampleWallXAtY = (pts, y) => {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if ((y >= a.y && y <= b.y) || (y >= b.y && y <= a.y)) {
      const dy = b.y - a.y;
      const t = Math.abs(dy) > 1e-6 ? (y - a.y) / dy : 0;
      return a.x + (b.x - a.x) * t;
    }
  }
  return null;
};
let minChimneyW = Infinity;
let maxChimneyW = -Infinity;
let minChimneyCx = Infinity;
let maxChimneyCx = -Infinity;
for (let sy = 660; sy <= 1320; sy += 15) {
  const xL = sampleWallXAtY(northWest.chimneyWallPoints, sy);
  const xR = sampleWallXAtY(northEast.chimneyWallPoints, sy);
  assert.ok(xL !== null && xR !== null, `Brak scian komina przy Y=${sy}`);
  const wGap = xR - xL;
  assert.ok(wGap >= 140 && wGap <= 380, `Przeswit komina przy Y=${sy} wynosi ${wGap.toFixed(1)} px (poza [140, 380])`);
  if (wGap < minChimneyW) minChimneyW = wGap;
  if (wGap > maxChimneyW) maxChimneyW = wGap;
  const cx = (xL + xR) * 0.5;
  if (cx < minChimneyCx) minChimneyCx = cx;
  if (cx > maxChimneyCx) maxChimneyCx = cx;
}
const chimneyShift = maxChimneyCx - minChimneyCx;
assert.ok(chimneyShift >= 85 && chimneyShift <= 220, `Poziome odchylenie kretego komina wynosi ${chimneyShift.toFixed(1)} px (poza [85, 220])`);
console.log(`Komin Polnocnego Szczytu: szerokosc=${minChimneyW.toFixed(1)}..${maxChimneyW.toFixed(1)} px, odchylenie S=${chimneyShift.toFixed(1)} px`);

// Weryfikacja asymetrii i skosnego pekniecia Rozerwanej Gory (108..160 px 1:1 ze sprite'ami)
const tornUp = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_torn_upper');
const tornLow = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_torn_lower');
assert.ok(tornUp && tornLow);
assert.ok(tornUp.x - tornLow.x >= 220, `Rozerwana Gora musi miec otwarty taras wejsciowy >= 220 px (ma ${tornUp.x - tornLow.x} px)`);
assert.ok((tornUp.x + tornUp.w) - (tornLow.x + tornLow.w) >= 80, 'Czapa gorna Rozerwanej Gory musi tworzyc poszarpany nawis wschodni');
let minGap = Infinity;
let maxGap = -Infinity;
let sumGap = 0;
let gapSamples = 0;
for (let sx = 2420; sx <= 3300; sx += 20) {
  const upSpan = getPolygonVerticalSpanAtX(tornUp.polygon, sx);
  const lowSpan = getPolygonVerticalSpanAtX(tornLow.polygon, sx);
  assert.ok(upSpan && lowSpan, `Brak przekroju Rozerwanej Gory przy X=${sx}`);
  const gapH = lowSpan.minY - upSpan.maxY;
  assert.ok(gapH >= 108 && gapH <= 210, `Przeswit Rozerwanej Gory przy X=${sx} wynosi ${gapH.toFixed(1)} px (poza [108, 210])`);
  if (gapH < minGap) minGap = gapH;
  if (gapH > maxGap) maxGap = gapH;
  sumGap += gapH;
  gapSamples++;
}
const avgGap = sumGap / gapSamples;
console.log(`Przeswit Rozerwanej Gory (X=2420..3300): min=${minGap.toFixed(1)} px, max=${maxGap.toFixed(1)} px, sr=${avgGap.toFixed(1)} px`);

assert.ok(ARENA_1_GAP_VINES.rear.length >= 6 && ARENA_1_GAP_VINES.front.length >= 8, 'Kurtyna lian musi miec wystarczajaca liczbe pasm');
for (const strand of [...ARENA_1_GAP_VINES.rear, ...ARENA_1_GAP_VINES.front]) {
  const upSpan = getPolygonVerticalSpanAtX(tornUp.polygon, strand.x);
  const lowSpan = getPolygonVerticalSpanAtX(tornLow.polygon, strand.x);
  assert.ok(upSpan && lowSpan, `Pnacze szczeliny X=${strand.x} musi znajdowac sie scisle nad a1_torn_lower i pod a1_torn_upper`);
  const clearance = lowSpan.minY - upSpan.maxY;
  assert.ok(clearance >= 90, `Pnacze szczeliny X=${strand.x} lezy w zbyt waskim przeswicie (${clearance.toFixed(1)} px < 90 px)`);
  assert.ok(Math.abs(strand.topY - upSpan.maxY) <= 4, `Pnacze X=${strand.x} topY=${strand.topY} odbiega od dolnej krawedzi czapy (${upSpan.maxY.toFixed(1)})`);
  assert.ok(Math.abs(strand.bottomY - lowSpan.minY) <= 4, `Pnacze X=${strand.x} bottomY=${strand.bottomY} odbiega od gornej krawedzi podstawy (${lowSpan.minY.toFixed(1)})`);
  for (let sy = strand.topY + 4; sy <= strand.bottomY - 4; sy += 8) {
    assert.strictEqual(pointInPolygon(strand.x, sy, tornUp.polygon), false, `Pnacze X=${strand.x}, Y=${sy} przebija lita skale a1_torn_upper`);
    assert.strictEqual(pointInPolygon(strand.x, sy, tornLow.polygon), false, `Pnacze X=${strand.x}, Y=${sy} przebija lita skale a1_torn_lower`);
  }
}

for (const plat of arena1.platforms) {
  if (plat === tornUp || plat === tornLow) continue;
  const pLeft = plat.x;
  const pRight = plat.x + (plat.w || 0);
  const pTop = plat.y;
  const pBot = plat.y + (plat.h || plat.thickness || 20);
  const overlapX = pRight > 2410 && pLeft < 3300;
  const overlapGapY = pBot > 1995 && pTop < 2080;
  assert.ok(!(overlapX && overlapGapY), `Kolidujaca platforma ${plat.id} wewnatrz szczeliny Rozerwanej Gory!`);
}

console.log('--- TEST 3: Pelny obrys kolizyjny wszystkich 6 gor (brak przelotu jetpackiem i brak przestrzalu) ---');
switchArena('ARENA_1', player);

for (const m of ARENA_1_MOUNTAINS) {
  const b = m._polyBounds;
  const midX = Math.round((b.minX + b.maxX) * 0.5);
  const vSpan = getPolygonVerticalSpanAtX(m.polygon, midX);
  assert.ok(vSpan, `${m.id} brak przekroju pionowego przy X=${midX}`);

  const lowerMidY = Math.round(vSpan.minY + (vSpan.maxY - vSpan.minY) * 0.65);
  assert.strictEqual(pointInPolygon(midX, lowerMidY, m.polygon), true, `${m.id} srodek dolnej czesci musi lezec wewnatrz wielokata`);

  const jetpackProbe = resolveAABBvsClosedPolygon(midX - 12, lowerMidY - 35, 24, 70, m.polygon, b, {
    prevBottom: lowerMidY + 55,
    prevTop: lowerMidY - 15,
    vy: -6
  });
  assert.ok(jetpackProbe && jetpackProbe.hit, `${m.id} musi blokowac postac w dolnej polowie skaly (brak przelotu jetpackiem)`);

  const hRay = checkRayObstacleCollision(b.minX - 80, lowerMidY, b.maxX + 80, lowerMidY, 3860, [], null);
  assert.ok(hRay && hRay.hit, `${m.id} promien poziomy przez dolna polowe skaly musi zostac zablokowany (Y=${lowerMidY})`);

  const vRay = checkRayObstacleCollision(midX, b.maxY + 80, midX, vSpan.minY + 10, 3860, [], null);
  assert.ok(vRay && vRay.hit, `${m.id} promien pionowy z dolu musi trafic w spod skaly`);
}

// Test zderzenia gracza lecacego jetpackiem w gore ze spodem Czapy Gornej Rozerwanej Gory oraz chodu po wszystkich 9 gorach
const jetUpSpan = getPolygonVerticalSpanAtX(tornUp.polygon, 2824);
const jetTest = { x: 2812, y: jetUpSpan.maxY - 10, w: 24, h: 70, vx: 0, vy: -8, onGround: false, isJumping: true };
checkPlayerPlatformLanding(jetTest, 3860);
assert.ok(jetTest.y >= jetUpSpan.maxY - 2, `Gracz lecacy w gore w spod Rozerwanej Gory musi zostac wypchniety ponizej sufitu (y=${jetTest.y}, ceil=${jetUpSpan.maxY})`);
assert.ok(jetTest.vy >= 0, `Predkosc w gore musi zostac wyzerowana (vy=${jetTest.vy})`);

// Test swobodnego wlotu do kretego komina Polnocnego Szczytu (brak niewidzialnej polki nad nawisem S!)
const chimneyDropper = { x: 968, y: 630, w: 24, h: 70, vx: 0, vy: 8, onGround: false, isJumping: true };
checkPlayerPlatformLanding(chimneyDropper, 3860);
assert.strictEqual(chimneyDropper.onGround, false, 'Gracz wpadajacy w wlot komina (X=980) nie moze ladowac na niewidzialnej polce nad nawisem S');
assert.strictEqual(
  checkRayObstacleCollision(968, 660, 945, 860, 3860, [], { isBullet: true }),
  null,
  'Gorna galaz komina S musi byc w pelni drozna bez koliderow'
);
assert.strictEqual(
  checkRayObstacleCollision(945, 860, 1065, 1180, 3860, [], { isBullet: true }),
  null,
  'Srodkowo-dolna galaz komina S musi byc w pelni drozna bez koliderow'
);

for (const m of ARENA_1_MOUNTAINS) {
  const startWalkX = m.id === 'a1_torn_upper' ? 2870 : (m.surfacePoints[0].x + 30);
  const endWalkX = m.surfacePoints[m.surfacePoints.length - 1].x - 35;
  for (let wx = startWalkX; wx <= endWalkX; wx += 45) {
    const expectedTop = getPlatformSurfaceY(m, wx + 12, 3860);
    const walker = { x: wx, y: expectedTop - 70, w: 24, h: 70, vx: 5, vy: 0, onGround: true, isJumping: false, currentPlatform: m, currentGroundY: expectedTop };
    checkPlayerPlatformLanding(walker, 3860);
    assert.strictEqual(walker.onGround, true, `Chod po grzbiecie ${m.id} przy X=${wx} nie moze odrywac`);
    assert.ok(Math.abs(walker.x - wx) < 0.01, `Chod po pofaldowanym grzbiecie ${m.id} przy X=${wx} nie moze haczyc w osi X (x=${walker.x})`);
  }
}

console.log('--- TEST 4: 2..3 ugięte liany i calkowity brak kolizji z pociskami/granatami/molotovami ---');
assert.ok(ARENA_1_VINE_CHAINS.length >= 2 && ARENA_1_VINE_CHAINS.length <= 3, `Liczba polaczen lianowych musi wynosic 2..3, ma ${ARENA_1_VINE_CHAINS.length}`);
for (const chain of ARENA_1_VINE_CHAINS) {
  assert.ok(chain.segments.length >= 4 && chain.segments.length <= 6, `${chain.id} musi miec 4..6 segmentow luku`);
  const midIdx = Math.floor(chain.points.length / 2);
  const midPt = chain.points[midIdx];
  const midT = midIdx / chain.segmentCount;
  const linearMidY = chain.y1 + (chain.y2 - chain.y1) * midT;
  assert.ok(midPt.y > linearMidY + 20, `${chain.id} musi miec naturalny zwis w dol (mid=${midPt.y} vs lin=${linearMidY})`);
}

for (const v of ARENA_1_VINES) {
  assert.strictEqual(v.isSlope, true);
  assert.strictEqual(v.isDropThrough, true);
  assert.strictEqual(v.dropThrough, true);
  assert.strictEqual(v.isVine, true);
  assert.strictEqual(v.ignoreProjectiles, true);
  assert.strictEqual(v.passThroughBullets, true);
  assert.strictEqual(v.blocksBullets, false);

  const midX = (v.x1 + v.x2) * 0.5;
  const midY = (v.y1 + v.y2) * 0.5;
  const rayHit = checkRayObstacleCollision(midX, midY - 60, midX, midY + 60, 3860, [], { isBullet: true });
  assert.strictEqual(rayHit, null, `Pocisk / raycast NIE moze trafiac liany ${v.id}`);
  assert.strictEqual(hasClearLineOfSight(midX, midY - 22, midX, midY + 22, 3860), true, `LoS NIE moze byc blokowany przez liane ${v.id}`);
}

// Granat i Molotov przelatujace dokladnie przez srodek segmentu liany
const sampleVine = ARENA_1_VINES[Math.floor(ARENA_1_VINES.length / 2)];
const vMidX = (sampleVine.x1 + sampleVine.x2) * 0.5;
const vMidY = (sampleVine.y1 + sampleVine.y2) * 0.5;

const testGrenade = new AeroSuperGrenade(null, vMidX, vMidY + 40, 1.0, vMidX, vMidY - 8);
testGrenade.vx = 0;
testGrenade.vy = 14;
testGrenade.update(3860, ARENA_PLATFORMS, [], [], null);
assert.strictEqual(testGrenade.bounces, 0, 'Granat nie moze odbijac sie od liany');
assert.ok(testGrenade.y > vMidY, 'Granat musi swobodnie przeleciec przez liane');

const testMolotov = new MolotovCocktail(null, vMidX, vMidY + 40, 1.0, vMidX, vMidY - 8);
testMolotov.vx = 0;
testMolotov.vy = 14;
const molAlive = testMolotov.update(3860, ARENA_PLATFORMS, [], [], null);
assert.strictEqual(molAlive, true, 'Molotov nie moze rozbijac sie o liane');
assert.strictEqual(testMolotov.detonated, false, 'Molotov musi swobodnie przeleciec przez liane');

console.log('--- TEST 5: Wszystkie 10 spawnow i Care Package na pofaldowanych grzbietach ---');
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

const tornSummitSpawn = ARENA_1_CONFIG.spawns.find(s => s.label === 'ROZERWANA_GORA_SZCZYT');
assert.ok(tornSummitSpawn, 'Brak otwartego spawnu na szczycie Rozerwanej Gory');
const summitProbe = { w: 28, h: 74, facing: -1, team: 'ORANGE' };
const summitGrounded = groundEntityAtSafeSpawn(summitProbe, tornSummitSpawn, arena1, ARENA_PLATFORMS, [], 3860, []);
assert.ok(summitGrounded.surfaceY < 1900, `Spawn Rozerwanej Gory musi stac na otwartej czapie gornej (Y=${summitGrounded.surfaceY}), nie w ciasnej szczelinie`);

assert.ok(Math.abs(getCarePackageSurfaceY(600) - getPlatformSurfaceY(northWest, 600, 3860)) < 0.5, 'Care Package nad Polnocnym Szczytem (Zachod) musi ladowac na grzbiecie');
assert.ok(Math.abs(getCarePackageSurfaceY(1400) - getPlatformSurfaceY(northEast, 1400, 3860)) < 0.5, 'Care Package nad Polnocnym Szczytem (Wschod) musi ladowac na grzbiecie');
assert.ok(getCarePackageSurfaceY(980) > 1500, 'Care Package nad wlotem komina (X=980) musi przelatywac przez szczeline w dol');
const eastCliffLeft = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_east_cliff_left');
assert.ok(Math.abs(getCarePackageSurfaceY(2900) - getPlatformSurfaceY(eastCliffLeft, 2900, 3860)) < 0.5, 'Care Package nad Wschodnim Klifem musi ladowac na grzbiecie');
assert.ok(Math.abs(getCarePackageSurfaceY(3450) - getPlatformSurfaceY(tornUp, 3450, 3860)) < 0.5, 'Care Package w szczelinie wodospadu (3450) przelatuje na czape Rozerwanej Gory');
assert.ok(Math.abs(getCarePackageSurfaceY(2820, { fromBottomY: 2010 }) - getPlatformSurfaceY(tornLow, 2820, 3860)) < 0.5, 'Care Package zrzucany ponizej czapy laduje na podstawie Rozerwanej Gory');
assert.strictEqual(getCarePackageSurfaceY(200, { fromBottomY: 2500 }), ARENA_1_CONFIG.abyssDeathY, 'Care Package nad otwarta otchlania spada do abyssDeathY (3960)');

console.log('--- TEST 6: Etap 2 (geometry/background, reaktywne liany, kanapka chmur >=3860 -> smierc 3960) ---');
assert.strictEqual(typeof initArena1GeometryCache, 'function');
assert.strictEqual(typeof getArena1MountainCacheStatus, 'function');
assert.strictEqual(typeof drawArena1Mountains, 'function');
assert.strictEqual(typeof drawArena1MossyCovers, 'function');
assert.strictEqual(typeof drawArena1BackAirspace, 'function');
assert.strictEqual(typeof drawArena1BackgroundLayers, 'function');
assert.strictEqual(typeof drawArena1BackClouds, 'function');
assert.strictEqual(typeof drawArena1WaterfallAndLedge, 'function');

// Prog wodospadu we Wschodnim Klifie nie blokuje przelotu na jetpacku (0 koliderow w szczelinie)
assert.strictEqual(
  checkRayObstacleCollision(3450, 400, 3450, 750, ARENA_1_CONFIG.abyssDeathY, [], { isBullet: true }),
  null,
  'Skalny prog wodospadu w tle nie moze kolidowac w szczelinie (X=3320..3580)'
);

// Smoke test renderowania 2D na lekkim mocku Context2D (bez bledow i shadowBlur/filter)
const makeMockGrad = () => ({ addColorStop: () => {} });
const mockCtx = {
  canvas: { width: 1920, height: 1080, clientWidth: 1920, clientHeight: 1080 },
  save: () => {},
  restore: () => {},
  scale: () => {},
  rotate: () => {},
  translate: () => {},
  beginPath: () => {},
  closePath: () => {},
  moveTo: () => {},
  lineTo: () => {},
  quadraticCurveTo: () => {},
  bezierCurveTo: () => {},
  ellipse: () => {},
  arc: () => {},
  fill: () => {},
  stroke: () => {},
  clip: () => {},
  fillRect: () => {},
  strokeRect: () => {},
  drawImage: () => {},
  createPattern: () => ({}),
  createLinearGradient: makeMockGrad,
  createRadialGradient: makeMockGrad
};
drawArena1Background(mockCtx, { x: 400, y: 300, zoom: 1, viewWidth: 1920, viewHeight: 1080 });
drawArena1Foreground(mockCtx, { x: 400, y: 300, zoom: 1, viewWidth: 1920, viewHeight: 1080 });

// Weryfikacja istnienia, wymiarow <= 960 px i sumy pikseli <= 3.8M px wszystkich 12 malarskich spriteow + arena1_bg.webp
const mountainWebps = [
  'assets/arena1/arena1_mtn_north_w.webp',
  'assets/arena1/arena1_mtn_north_e.webp',
  'assets/arena1/arena1_mtn_east_w.webp',
  'assets/arena1/arena1_mtn_east_e.webp',
  'assets/arena1/arena1_mtn_west.webp',
  'assets/arena1/arena1_mtn_torn_upper.webp',
  'assets/arena1/arena1_mtn_torn_lower.webp',
  'assets/arena1/arena1_mtn_lower.webp',
  'assets/arena1/arena1_mtn_se.webp'
];
let sumMountainPixels = 0;
for (const webpRel of mountainWebps) {
  const fullPath = path.join(ROOT, webpRel);
  assert.ok(fs.existsSync(fullPath), `Brak wymaganego spritea gory: ${webpRel}`);
  const dims = readWebpDimensions(fullPath);
  assert.ok(dims.width <= 960 && dims.height <= 960, `Sprite ${webpRel} (${dims.width}x${dims.height}) przekracza limit 960 px`);
  sumMountainPixels += dims.width * dims.height;
}
assert.ok(
  sumMountainPixels <= 3_800_000,
  `Suma pikseli 9 spriteow gor przekracza 3.8M px: ${sumMountainPixels}`
);
for (const propRel of [
  'assets/arena1_bg.webp',
  'assets/arena1/arena1_vine_rope.webp',
  'assets/arena1/arena1_vine_curtain.webp',
  'assets/arena1/arena1_boulder.webp'
]) {
  const fullPath = path.join(ROOT, propRel);
  assert.ok(fs.existsSync(fullPath), `Brak wymaganego assetu WebP: ${propRel}`);
  readWebpDimensions(fullPath);
}
for (const oldRel of ['assets/arena1_rock_tile.webp', 'assets/arena1_roots_sheet.webp', 'assets/arena1_trees_sheet.webp']) {
  assert.strictEqual(fs.existsSync(path.join(ROOT, oldRel)), false, `Stary nieuzywany plik ${oldRel} powinien zostac usuniety`);
}

// Reaktywna kurtyna lian w Rozerwanej Gorze: odchylenie przy przejsciu i tlumiony powrot
resetArena1();
const strandRef = ARENA_1_GAP_VINES.front[5];
const gapRunner = {
  x: strandRef.x - 12,
  y: (strandRef.topY + strandRef.bottomY) * 0.5 - 35,
  w: 24,
  h: 70,
  vx: 8,
  vy: 0,
  isDead: false
};
for (let f = 0; f < 6; f++) {
  updateArena1(1 / 60, [gapRunner]);
}
const deflectedOffset = arena1State.gapVineStates.front[5].offsetX;
assert.ok(deflectedOffset > 1.0, `Przednia liana powinna odchylic sie w kierunku ruchu gracza (offsetX=${deflectedOffset})`);
for (let f = 0; f < 180; f++) {
  updateArena1(1 / 60, []);
}
const settledOffset = Math.abs(arena1State.gapVineStates.front[5].offsetX);
assert.ok(settledOffset < 0.5, `Przednia liana powinna tlumic wychylenie po oddaleniu gracza (offsetX=${settledOffset})`);

// Kanapka chmur i brak sztucznej podlogi / przedwczesnej eliminacji przed calkowitym zanikiem
assert.strictEqual(isGroundAt(200), false, 'Na Arenie 1 pod chmurami nie moze byc stalego gruntu (isGroundAt === false)');
assert.ok(ARENA_1_CONFIG.abyssDeathY - 74 > ARENA_1_CONFIG.cloudOpaqueY, 'Cala sylwetka (74 px) musi zniknac za przednia warstwa chmur przed smiercia');

resetArena1();
const faller = {
  x: 200,
  y: 3600,
  w: 24,
  h: 72,
  vx: 0,
  vy: 8,
  hp: 100,
  isDead: false
};
faller.y = 3730 - 72; // stopy mijaja punkt zanurzenia 3720
updateArena1(1 / 60, [faller]);
assert.strictEqual(faller.isDead, false, 'Przy Y=3730 postac dopiero wpada w chmury i musi zyc');
assert.ok(arena1State.cloudPlunges.length > 0, 'Wpadniecie przy Y~3720 powinno wzbic kleby turkusowej mgly');

faller.y = 3870 - 72; // wchodzi w strefe pelnego krycia 3860
updateArena1(1 / 60, [faller]);
assert.strictEqual(faller.isDead, false, 'Przy stopach na Y=3870 postac nadal tonie za chmura');

faller.y = ARENA_1_CONFIG.abyssDeathY - 72; // stopy osiagaja abyssDeathY = 3960
updateArena1(1 / 60, [faller]);
assert.strictEqual(faller.isDead, true, 'Na progu abyssDeathY (3960) za chmurami postac zostaje wyeliminowana');
assert.strictEqual(faller._droppedWeaponThisDeath, true, 'Zgon w chmurach nie zostawia lewitujacej broni na wierzchu chmur');

console.log('--- TEST 7: Budzet pamieci GPU offscreen gor oraz frustum culling (mobile 1113x513 i desktop) ---');
const origCreateElement = globalThis.document.createElement;
globalThis.document.createElement = (tag) => {
  if (tag === 'canvas') {
    const c = { width: 0, height: 0, style: {} };
    c.getContext = () => ({ ...mockCtx, canvas: c });
    return c;
  }
  return origCreateElement(tag);
};

// 7a. Desktop (1920x1080)
globalThis.innerWidth = 1920;
globalThis.innerHeight = 1080;
resetArena1GeometryCache();
const desktopCache = getArena1MountainCacheStatus();
assert.strictEqual(desktopCache.cachedCount, ARENA_1_MOUNTAINS.length, 'Wszystkie 9 spriteow gor musi zaladowac sie');
assert.ok(
  desktopCache.totalPixels <= 3_800_000,
  `Budzet pikseli 9 spriteow gor przekracza 3.8M px: ${desktopCache.totalPixels}`
);
assert.ok(
  desktopCache.estimatedGpuBytes <= 14.5 * 1024 * 1024,
  `Szacowany RAM GPU 9 spriteow gor przekracza 14.5 MB: ${(desktopCache.estimatedGpuBytes / (1024 * 1024)).toFixed(2)} MB`
);

// 7b. Mobile landscape 1113x513 (szerokosc > 1024, ale minDim <= 768)
globalThis.innerWidth = 1113;
globalThis.innerHeight = 513;
resetArena1GeometryCache();
prepareArena1BackgroundCache();
const mobileCache = getArena1MountainCacheStatus();
assert.strictEqual(mobileCache.cachedCount, ARENA_1_MOUNTAINS.length, 'Wszystkie 9 spriteow gor musi zaladowac sie na mobile');
assert.strictEqual(mobileCache.boulderLoaded, true, 'Sprite glazu arena1_boulder.webp musi byc zaladowany');
assert.ok(
  mobileCache.totalPixels <= 3_800_000,
  `Budzet pikseli 9 spriteow gor na mobile 1113x513 przekracza 3.8M px: ${mobileCache.totalPixels}`
);
assert.ok(
  mobileCache.maxBufferDim <= 960,
  `Maksymalny wymiar pojedynczego spritea gory przekracza 960 px: ${mobileCache.maxBufferDim}`
);
const mobileBgStatus = getArena1BackgroundStatus();
assert.strictEqual(mobileBgStatus.isMobileBaked, true, 'Na mobile tlo musi byc wypieczone do lekkiego offscreen canvasu');
assert.ok(
  mobileBgStatus.srcW <= 1024 && mobileBgStatus.srcH <= 576,
  `Bufor tla mobile przekracza 1024x576: ${mobileBgStatus.srcW}x${mobileBgStatus.srcH}`
);
console.log(
  `Budzet 9 malarskich spriteow WebP gor: ${(mobileCache.totalPixels / 1e6).toFixed(2)}M px (${(mobileCache.estimatedGpuBytes / (1024 * 1024)).toFixed(2)} MB RGBA, maxDim=${mobileCache.maxBufferDim}px, bgSrc=${mobileBgStatus.srcW}x${mobileBgStatus.srcH})`
);

// 7c. Frustum culling oraz twarde gwarancje braku sticky Skia fallback i bilansu save/restore
const makeSpyCtx = () => {
  const counts = {
    save: 0,
    restore: 0,
    clip: 0,
    createPattern: 0,
    drawImage: 0,
    fillRect: 0,
    fill: 0,
    stroke: 0,
    createLinearGradient: 0,
    createRadialGradient: 0,
    drawImage9Calls: []
  };
  const ctx = {
    ...mockCtx,
    globalAlpha: 1,
    canvas: { width: 1113, height: 513, clientWidth: 1113, clientHeight: 513 },
    save: () => { counts.save++; },
    restore: () => { counts.restore++; },
    clip: () => { counts.clip++; },
    createPattern: () => { counts.createPattern++; return {}; },
    drawImage: (...args) => {
      counts.drawImage++;
      if (args.length === 9) {
        const [img, sx, sy, sw, sh, dx, dy, dw, dh] = args;
        const srcW = img?.naturalWidth || img?.width || 0;
        const srcH = img?.naturalHeight || img?.height || 0;
        counts.drawImage9Calls.push({ sx, sy, sw, sh, dx, dy, dw, dh, srcW, srcH });
      }
    },
    fillRect: () => { counts.fillRect++; },
    fill: () => { counts.fill++; },
    stroke: () => { counts.stroke++; },
    createLinearGradient: () => { counts.createLinearGradient++; return makeMockGrad(); },
    createRadialGradient: () => { counts.createRadialGradient++; return makeMockGrad(); }
  };
  return { ctx, counts };
};

const upperLeftCam = { x: 200, y: 500, zoom: 1, viewWidth: 1113, viewHeight: 513 };

assert.strictEqual(isArena1DebugCollisionsEnabled(), false, 'Podglad kolizji A1 musi byc domyslnie wylaczony');
const fgSpy = makeSpyCtx();
drawArena1Foreground(fgSpy.ctx, upperLeftCam);
assert.strictEqual(
  fgSpy.counts.drawImage + fgSpy.counts.fillRect + fgSpy.counts.fill + fgSpy.counts.stroke,
  0,
  'Foreground w gornym lewym rogu (bez chmur, szczeliny i debugu) musi miec 0 draw calli'
);

setArena1DebugCollisions(true);
const fgDebugSpy = makeSpyCtx();
drawArena1Foreground(fgDebugSpy.ctx, upperLeftCam);
assert.ok(fgDebugSpy.counts.stroke > 0, 'Po wlaczeniu podgladu kolizji A1 musza rysowac sie obrysy');
assert.strictEqual(fgDebugSpy.counts.save, fgDebugSpy.counts.restore, 'Debug kolizji A1 musi bilansowac save/restore');
assert.strictEqual(fgDebugSpy.counts.clip + fgDebugSpy.counts.createPattern + fgDebugSpy.counts.createRadialGradient, 0);
setArena1DebugCollisions(false);

const backCloudsSpy = makeSpyCtx();
drawArena1BackClouds(backCloudsSpy.ctx, upperLeftCam, 1.0);
assert.strictEqual(
  backCloudsSpy.counts.drawImage + backCloudsSpy.counts.fillRect,
  0,
  'Tylne chmury musza byc w pelni wyciete poza kamera'
);

const wfSpy = makeSpyCtx();
drawArena1WaterfallAndLedge(wfSpy.ctx, upperLeftCam, 1.0);
assert.strictEqual(
  wfSpy.counts.drawImage + wfSpy.counts.fillRect + wfSpy.counts.fill + wfSpy.counts.stroke,
  0,
  'Wodospad musi byc w pelni wyciety poza kamera'
);

// Wariant A: wodospad zakotwiczony na prawej krawedzi a1_east_cliff_left (0 px w pustej szczelinie, 0 kolizji, 0 GPU violations)
const eastLeft = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_east_cliff_left');
const eastRight = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_east_cliff_right');
const eastLeftMaxX = eastLeft.x + eastLeft.w;
assert.strictEqual(ARENA_1_WATERFALL.anchorMountainId, 'a1_east_cliff_left');
assert.ok(ARENA_1_WATERFALL.w >= 48 && ARENA_1_WATERFALL.w <= 72, `Szerokosc kaskady poza [48, 72]: ${ARENA_1_WATERFALL.w}`);
assert.ok(
  ARENA_1_WATERFALL.x >= eastLeft.x && (ARENA_1_WATERFALL.x + ARENA_1_WATERFALL.w) <= eastLeftMaxX,
  `Zrodlo wodospadu [${ARENA_1_WATERFALL.x}, ${ARENA_1_WATERFALL.x + ARENA_1_WATERFALL.w}] musi lezec na a1_east_cliff_left (maxX=${eastLeftMaxX}), NIE w szczelinie przed ${eastRight.x}`
);
assert.ok(
  !arena1.platforms.some(p => p.id === 'a1_waterfall' || p.type === 'waterfall'),
  'Wodospad musi byc w 100% wizualny (bez obiektow kolizyjnych)'
);
assert.strictEqual(
  hasClearLineOfSight(ARENA_1_WATERFALL.x + 10, ARENA_1_WATERFALL.rockDetachY + 90, eastRight.x - 20, ARENA_1_WATERFALL.rockDetachY + 90),
  true,
  'Strumien wodospadu ponizej skaly NIE moze blokowac pociskow ani LoS'
);
const wfVisSpy = makeSpyCtx();
drawArena1WaterfallAndLedge(wfVisSpy.ctx, { x: 2600, y: 300, zoom: 0.65, viewWidth: 1712, viewHeight: 789 }, 1.25);
assert.ok(wfVisSpy.counts.drawImage + wfVisSpy.counts.stroke > 0, 'Widoczny wodospad musi rysowac tafla/strugi');
assert.strictEqual(wfVisSpy.counts.save, wfVisSpy.counts.restore, 'Wodospad musi bilansowac save/restore');
assert.strictEqual(
  wfVisSpy.counts.clip + wfVisSpy.counts.createPattern + wfVisSpy.counts.createLinearGradient + wfVisSpy.counts.createRadialGradient,
  0,
  'Wodospad nie moze uzywac clip/pattern/gradientow w petli klatki'
);

const mtnSpy = makeSpyCtx();
drawArena1Mountains(mtnSpy.ctx, upperLeftCam);
assert.ok(
  mtnSpy.counts.drawImage > 0 && mtnSpy.counts.drawImage < ARENA_1_MOUNTAINS.length,
  `Frustum culling gor musi rysowac tylko widoczne gory (< ${ARENA_1_MOUNTAINS.length}), narysowano: ${mtnSpy.counts.drawImage}`
);

// 7d. 4 kluczowe kamery (overscroll lewy -580, Polnocny Szczyt z glazami, prawa krawedz, nad chmurami)
const criticalCameras = [
  { label: 'lewy_gorny_overscroll', cam: { x: -580, y: 0, zoom: 0.65, viewWidth: 1712, viewHeight: 789 } },
  { label: 'polnocny_szczyt_z_glazami', cam: { x: 75, y: 305, zoom: 0.65, viewWidth: 1712, viewHeight: 789 } },
  { label: 'prawa_krawedz', cam: { x: 2600, y: 300, zoom: 0.65, viewWidth: 1712, viewHeight: 789 } },
  { label: 'nad_chmurami', cam: { x: 1000, y: 3200, zoom: 0.65, viewWidth: 1712, viewHeight: 789 } }
];

for (const { label, cam } of criticalCameras) {
  const frameSpy = makeSpyCtx();
  drawArena1Background(frameSpy.ctx, cam);
  drawArena1Foreground(frameSpy.ctx, cam);

  assert.strictEqual(
    frameSpy.counts.save,
    frameSpy.counts.restore,
    `Niezbalansowane ctx.save/restore w kamerze ${label}: save=${frameSpy.counts.save}, restore=${frameSpy.counts.restore}`
  );
  assert.strictEqual(
    frameSpy.counts.clip,
    0,
    `Zakaz ctx.clip() na glownym kontekscie w kamerze ${label} (wykryto ${frameSpy.counts.clip})`
  );
  assert.strictEqual(
    frameSpy.counts.createPattern,
    0,
    `Zakaz ctx.createPattern() na glownym kontekscie w kamerze ${label} (wykryto ${frameSpy.counts.createPattern})`
  );
  assert.strictEqual(
    frameSpy.counts.createRadialGradient,
    0,
    `Zakaz ctx.createRadialGradient() na glownym kontekscie w kamerze ${label}`
  );

  assert.ok(frameSpy.counts.drawImage9Calls.length >= 1, `Oczekiwano 9-arg drawImage tla w kamerze ${label}`);
  for (const call of frameSpy.counts.drawImage9Calls) {
    assert.ok(call.sx >= 0, `${label}: ujemne sx=${call.sx}`);
    assert.ok(call.sy >= 0, `${label}: ujemne sy=${call.sy}`);
    assert.ok(call.sw > 0, `${label}: niepoprawne sw=${call.sw}`);
    assert.ok(call.sh > 0, `${label}: niepoprawne sh=${call.sh}`);
    assert.ok(call.sx + call.sw <= call.srcW + 1e-6, `${label}: sx+sw (${call.sx + call.sw}) > srcW (${call.srcW})`);
    assert.ok(call.sy + call.sh <= call.srcH + 1e-6, `${label}: sy+sh (${call.sy + call.sh}) > srcH (${call.srcH})`);
  }
}

// 7e. Telemetria Perf Blackbox dla ARENA_1 oraz czyszczenie starych czasteczek Areny 3 przy switchArena
const northPeakSpy = makeSpyCtx();
drawArena1Background(northPeakSpy.ctx, { x: 75, y: 305, zoom: 0.65, viewWidth: 1712, viewHeight: 789 });
const perfTel = getArena1PerfTelemetry();
assert.ok(perfTel.covers >= 1, `Na Polnocnym Szczycie powinny byc narysowane glazy isCover (covers=${perfTel.covers})`);
assert.strictEqual(perfTel.saveDelta, 0, 'saveDelta w telemetrii musi wynosic 0');
assert.ok(
  perfTel.summary.includes('mtns=') &&
  perfTel.summary.includes('covers=') &&
  perfTel.summary.includes('bgSrc=') &&
  perfTel.summary.includes('spritePx=') &&
  perfTel.summary.includes('vtol=') &&
  perfTel.summary.includes('saveDelta=0'),
  `Niekompletny format telemetrii Stan Areny: ${perfTel.summary}`
);

console.log('--- TEST 8: Etap 3 VTOL 2.5D (sprite RGBA <=768px, szybkie wejscie, 4 fazy lotu, brak kolizji, frustum culling, zero sticky GPU) ---');
const vtolFull = path.join(ROOT, 'assets/arena1_vtol_hull.webp');
assert.ok(fs.existsSync(vtolFull), 'Brak frontowego spritea VTOL: assets/arena1_vtol_hull.webp');
const vtolDims = readWebpDimensions(vtolFull);
assert.ok(vtolDims.width <= 768 && vtolDims.height <= 768, `VTOL hull (${vtolDims.width}x${vtolDims.height}) przekracza limit 768 px`);
assert.strictEqual(ARENA_1_AIRSHIP_ANCHORS.rotors.length, 2, 'VTOL musi miec 2 skalibrowane kotwice wirnikow');
assert.strictEqual(ARENA_1_AIRSHIP_ANCHORS.navLights.length, 2, 'VTOL musi miec 2 swiatla pozycyjne (L/R)');

prepareArena1AirshipBuffers();
const airshipBufs = getArena1AirshipBufferStatus();
assert.ok(airshipBufs.fogWidth > 0 && airshipBufs.fogWidth <= 512 && airshipBufs.fogHeight <= 512, `Bufor mgly VTOL przekracza 512px: ${airshipBufs.fogWidth}x${airshipBufs.fogHeight}`);
assert.ok(airshipBufs.rotorSize > 0 && airshipBufs.rotorSize <= 96 && airshipBufs.haloSize > 0 && airshipBufs.haloSize <= 96, 'Mini spritey wirnika/halo przekraczaja 96px');

// 8a. 60 s bezczynnego patrolu bez nagrod serii: VTOL pozostaje WYLACZNIE daleko w tle (depth 0.14..0.35)
resetArena1();
let idleMinX = Infinity;
let idleMaxX = -Infinity;
for (let f = 0; f < 3600; f++) {
  updateArena1(1 / 60, []);
  assert.ok(Number.isFinite(arena1AirshipState.x) && Number.isFinite(arena1AirshipState.y) && Number.isFinite(arena1AirshipState.depth), 'Bezczynny lot VTOL nie moze generowac NaN');
  assert.ok(arena1AirshipState.x >= 350 && arena1AirshipState.x <= 3650, `VTOL X poza zakresem: ${arena1AirshipState.x}`);
  assert.ok(arena1AirshipState.y >= 320 && arena1AirshipState.y <= 2900, `VTOL Y poza zakresem: ${arena1AirshipState.y}`);
  assert.ok(arena1AirshipState.depth >= 0.14 && arena1AirshipState.depth <= 0.35, `Bezczynny patrol musi zostac daleko w tle (0.14..0.35), wykryto depth=${arena1AirshipState.depth.toFixed(3)}`);
  assert.ok(Math.abs(arena1AirshipState.rollAngle) <= 0.145, `VTOL rollAngle przekracza limit +-0.14 rad: ${arena1AirshipState.rollAngle}`);
  if (arena1AirshipState.x < idleMinX) idleMinX = arena1AirshipState.x;
  if (arena1AirshipState.x > idleMaxX) idleMaxX = arena1AirshipState.x;
}
assert.ok(idleMaxX - idleMinX >= 900, `Bezczynny VTOL powinien plynnie przemierzac daleki kanion (spanX=${(idleMaxX - idleMinX).toFixed(0)} px)`);

// 8b. Po odpaleniu #3 DZIALKO VTOL statek zbliza sie do glebi roboczej 0.72..0.85, a po 30s wraca w glab do depth <= 0.34
activateVtolGunship(player, { fromDev: true });
for (let f = 0; f < 220; f++) {
  updateArena1(1 / 60, [player]);
}
assert.ok(arena1AirshipState.depth >= 0.72 && arena1AirshipState.depth <= 0.85, `Po odpaleniu #3 DZIALKO VTOL musi nadleciec na glebie bojowa 0.72..0.85 (depth=${arena1AirshipState.depth.toFixed(2)})`);
for (let f = 0; f < 2050; f++) {
  updateArena1(1 / 60, [player]);
}
assert.ok(arena1AirshipState.depth <= 0.34, `Po zakonczeniu 30s #3 DZIALKO VTOL musi wrocic daleko w tlo (depth=${arena1AirshipState.depth.toFixed(2)})`);
resetArena1();

// 8c. ZERO kolizji i strzelania w bezczynnym patrolu
arena1AirshipState.x = 2000;
arena1AirshipState.y = 700;
assert.strictEqual(ARENA_PLATFORMS.some(p => p && p.id && p.id.includes('vtol')), false, 'VTOL nie moze dodawac koliderow do ARENA_PLATFORMS');
assert.strictEqual(
  checkRayObstacleCollision(arena1AirshipState.x - 120, arena1AirshipState.y, arena1AirshipState.x + 120, arena1AirshipState.y, 3860, [], { isBullet: true }),
  null,
  'Pocisk w przestrzeni powietrznej nie moze kolidowac z VTOLem'
);

// 8d. Twardy frustum culling i zakaz clip/pattern/gradient/shadowBlur/filter/gCO na #game
const offscreenAirshipSpy = makeSpyCtx();
drawArena1Airship(offscreenAirshipSpy.ctx, { x: 0, y: 0, zoom: 1, viewWidth: 250, viewHeight: 250 }, 1.0);
assert.strictEqual(
  offscreenAirshipSpy.counts.drawImage + offscreenAirshipSpy.counts.fillRect + offscreenAirshipSpy.counts.fill + offscreenAirshipSpy.counts.stroke,
  0,
  'VTOL poza widoczna kamera musi miec 0 draw calli'
);
assert.strictEqual(offscreenAirshipSpy.counts.save + offscreenAirshipSpy.counts.restore, 0, 'VTOL poza kamera musi miec 0 save/restore');

resetArena1();
for (let f = 0; f < 132; f++) updateArena1(1 / 60, []);
let vtolSetShadow = 0;
let vtolSetFilter = 0;
let vtolBadGco = 0;
const vtolSpy = makeSpyCtx();
const vtolCtx = new Proxy(vtolSpy.ctx, {
  set(target, prop, value) {
    if (prop === 'shadowBlur' && value > 0) vtolSetShadow++;
    if (prop === 'filter' && value && value !== 'none') vtolSetFilter++;
    if (prop === 'globalCompositeOperation' && value !== 'source-over') vtolBadGco++;
    target[prop] = value;
    return true;
  }
});
const shipParallax = 0.42 + 0.58 * arena1AirshipState.depth;
const onShipCamCenterX = 2000 + (arena1AirshipState.x - 2000) / shipParallax;
const onShipCamCenterY = 2000 + (arena1AirshipState.y - 2000) / shipParallax;
const onShipCam = { x: onShipCamCenterX - 556.5, y: onShipCamCenterY - 256.5, zoom: 1, viewWidth: 1113, viewHeight: 513 };
drawArena1Airship(vtolCtx, onShipCam, 2.2);
assert.strictEqual(arena1AirshipState.visible, true, 'VTOL w centrum kamery musi miec visible=true');
assert.ok(vtolSpy.counts.drawImage >= 3, 'Widoczny VTOL musi narysowac kadlub, mgle i efekty/wirniki');
assert.strictEqual(vtolSpy.counts.save, vtolSpy.counts.restore, 'VTOL musi zachowac bilans save === restore');
assert.strictEqual(vtolSpy.counts.clip, 0, 'Zakaz ctx.clip() przy rysowaniu VTOL');
assert.strictEqual(vtolSpy.counts.createPattern, 0, 'Zakaz ctx.createPattern() przy rysowaniu VTOL');
assert.strictEqual(vtolSpy.counts.createRadialGradient, 0, 'Zakaz ctx.createRadialGradient() przy rysowaniu VTOL');
assert.strictEqual(vtolSpy.counts.createLinearGradient, 0, 'Zakaz ctx.createLinearGradient() przy rysowaniu VTOL');
assert.strictEqual(vtolSetShadow, 0, 'Zakaz shadowBlur przy rysowaniu VTOL');
assert.strictEqual(vtolSetFilter, 0, 'Zakaz ctx.filter przy rysowaniu VTOL');
assert.strictEqual(vtolBadGco, 0, 'Zakaz zmiany globalCompositeOperation poza source-over przy rysowaniu VTOL');

globalThis.ARENA_3_WATER_SPLASHES = new Array(24).fill({});
globalThis.BRIDGE_SPLINTERS = new Array(40).fill({});
globalThis.STONE_DEBRIS = new Array(10).fill({});
switchArena('ARENA_1', player);
assert.strictEqual(globalThis.ARENA_3_WATER_SPLASHES.length, 0, 'switchArena(ARENA_1) musi wyczyscic stare ARENA_3_WATER_SPLASHES');
assert.strictEqual(globalThis.BRIDGE_SPLINTERS.length, 0, 'switchArena(ARENA_1) musi wyczyscic stare BRIDGE_SPLINTERS');
assert.strictEqual(globalThis.STONE_DEBRIS.length, 0, 'switchArena(ARENA_1) musi wyczyscic stare STONE_DEBRIS');

console.log('--- TEST 9: Etap 4 bojowy VTOL (#2 NALOT z oddali, #3 DZIALKO VTOL 7 fragow + Zrzut ~7%, LoS, zero re-triggera, GPU) ---');
// 9a. Wylacznosc ARENA_1 dla 7 fragow oraz brak w globalnym selektorze 3 slotow
setEquippedKillstreaks(['UAV', 'CARE_PACKAGE', 'VTOL_GUNSHIP']);
assert.strictEqual(getEquippedKillstreaks().includes('VTOL_GUNSHIP'), false, 'VTOL_GUNSHIP nie moze wejsc do globalnego ekwipunku Zbrojowni');

switchArena('ARENA_2', player);
initKillstreaks();
for (let k = 0; k < 7; k++) registerKillstreakKill();
assert.strictEqual(killstreakState.vtolGunshipReady, 0, 'Na ARENA_2 7 zabojstw NIE moze przyznac #3 DZIALKO VTOL');

switchArena('ARENA_1', player);
initKillstreaks();
for (let k = 0; k < 7; k++) registerKillstreakKill();
assert.strictEqual(killstreakState.vtolGunshipReady, 1, 'Na ARENA_1 7 zabojstw musi przyznac #3 DZIALKO VTOL');

// 9b. Rzadki drop Zrzutu (~7% wylacznie na ARENA_1, 0% na pozostalych)
let a1VtolDrops = 0;
for (let i = 0; i < 4000; i++) {
  if (rollCarePackageLoot() === 'VTOL_GUNSHIP') a1VtolDrops++;
}
const a1Rate = a1VtolDrops / 4000;
assert.ok(a1Rate >= 0.045 && a1Rate <= 0.105, `Szansa dropu VTOL na ARENA_1 poza zakresem 4.5%-10.5%: ${(a1Rate * 100).toFixed(2)}%`);

switchArena('ARENA_3', player);
let a3VtolDrops = 0;
for (let i = 0; i < 1000; i++) {
  if (rollCarePackageLoot() === 'VTOL_GUNSHIP') a3VtolDrops++;
}
assert.strictEqual(a3VtolDrops, 0, 'Na ARENA_3 szansa dropu VTOL w Care Package musi wynosic dokladnie 0%');

// 9c. #2 NALOT (MORTAR_STRIKE) na ARENA_1: powierzchnia grzbietow gor + lot VTOL z oddali + powrot do patrolu
switchArena('ARENA_1', player);
initKillstreaks();
resetArena1();
const strikeTargetX = 2850;
const expectedMtnSurf = getCarePackageSurfaceY(strikeTargetX);
const strikeSurf = getMortarSurfaceY(strikeTargetX);
assert.ok(strikeSurf > 250 && strikeSurf < 3500 && strikeSurf !== 960 && Math.abs(strikeSurf - expectedMtnSurf) <= 60, `getSurfaceY na ARENA_1 bledna (${strikeSurf} vs ${expectedMtnSurf})`);

spawnMortarStrike(strikeTargetX, player);
assert.strictEqual(arena1AirshipCombatState.strike.active, true, 'spawnMortarStrike na ARENA_1 musi aktywowac nalot VTOL z oddali');
assert.strictEqual(arena1AirshipState.phase, 'STRIKE_RUN', 'VTOL powinien wejsc w faze STRIKE_RUN');
assert.strictEqual(activeMortarStrikes.length, 1, 'Powinna powstac aktywna salwa #2 NALOT');

for (let f = 0; f < 220; f++) {
  updateArena1(1 / 60, []);
}
assert.strictEqual(arena1AirshipCombatState.strike.active, false, 'Po zakonczeniu salwy #2 NALOT strike.active powinien zgasnac');
assert.strictEqual(arena1AirshipState.combatDirective, null, 'Po nalocie VTOL wraca do patrolu (combatDirective = null)');

// 9d. #3 DZIALKO VTOL (30s z bliska): LoS, brak strzalu przez skale, brak rekurencji killstreaka, powrot do patrolu
resetArena1();
initKillstreaks();
registerKillstreakKill();
for (let k = 1; k < 7; k++) registerKillstreakKill();
assert.strictEqual(killstreakState.vtolGunshipReady, 1);

player.x = 1800;
player.y = 1400;
player.w = 28;
player.h = 70;
player.isDead = false;
player.team = 'CYAN';

const openEnemy = {
  id: 'bot_open',
  name: 'OPEN_BOT',
  team: 'ORANGE',
  x: 1920,
  y: 1480,
  w: 28,
  h: 70,
  hp: 32,
  maxHp: 100,
  isDead: false,
  spawnProtectionTimer: 0,
  die() { this.isDead = true; }
};
const shieldMtn = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_torn_lower');
const shieldSpan = getPolygonVerticalSpanAtX(shieldMtn.polygon, 2850);
const shieldedEnemy = {
  id: 'bot_shielded',
  name: 'SHIELDED_BOT',
  team: 'ORANGE',
  x: 2836,
  y: shieldSpan.minY - 76,
  w: 28,
  h: 70,
  hp: 100,
  maxHp: 100,
  isDead: false,
  spawnProtectionTimer: 0,
  die() { this.isDead = true; }
};

assert.strictEqual(hasArena1VtolLineOfSight(1960, 800, shieldedEnemy.x + 14, shieldedEnemy.y + 28), false, 'Cel ukryty pod czapa Rozerwanej Gory nie moze miec czystej linii wzroku');

const actOk = activateVtolGunship(player);
assert.strictEqual(actOk, true, 'activateVtolGunship powinno odpalic #3 DZIALKO VTOL');
assert.strictEqual(killstreakState.vtolGunshipReady, 0, 'Odpalenie powinno zuzyc 1 ladunek vtolGunshipReady');
assert.strictEqual(arena1AirshipCombatState.gunship.active, true, 'Gunship powinien byc aktywny przez 30s');

// Weryfikacja fizycznych pociskow miniguna 2.5D (bez instant-hitu, rosnace z i skala, luk, backdrop->foreground)
let sawInFlightWithoutInstantHit = false;
let sawBackdropProj = false;
let sawForegroundProj = false;
let sawScaleGrowth = false;
for (let f = 0; f < 480; f++) {
  const prevShots = arena1AirshipCombatState.gunship.shotsFired;
  const prevHp = openEnemy.hp;
  updateArena1(1 / 60, [player, openEnemy, shieldedEnemy]);
  if (prevShots === 0 && arena1AirshipCombatState.gunship.shotsFired > 0) {
    assert.ok(arena1AirshipCombatState.projectiles.length > 0, 'Pierwszy strzal musi zespawnowac fizyczny pocisk w locie');
    assert.strictEqual(openEnemy.hp, prevHp, 'Fizyczny pocisk miniguna nie moze zadawac obrazen natychmiast w klatce t=0');
    const p0 = arena1AirshipCombatState.projectiles[0];
    assert.ok(p0.arcHeight >= 26 && p0.arcHeight <= 52, `Pocisk 2.5D musi miec subtelny luk 26..52 px (arcHeight=${p0.arcHeight})`);
    sawInFlightWithoutInstantHit = true;
  }
  for (let pi = 0; pi < arena1AirshipCombatState.projectiles.length; pi++) {
    const pr = arena1AirshipCombatState.projectiles[pi];
    if (pr.z < 0.86) sawBackdropProj = true;
    if (pr.z >= 0.86) sawForegroundProj = true;
    if (pr.scale > 0.78) sawScaleGrowth = true;
  }
}
assert.strictEqual(sawInFlightWithoutInstantHit, true, 'Oczekiwano zaobserwowania fizycznego lotu pocisku miniguna bez instant-hitu');
assert.strictEqual(sawBackdropProj && sawForegroundProj && sawScaleGrowth, true, 'Pociski 2.5D musza przechodzic z warstwy backdrop (z<0.86) do foreground (z>=0.86) z rosnaca skala');
assert.ok(arena1AirshipState.depth >= 0.72 && arena1AirshipState.depth <= 0.85, `Podczas #3 DZIALKO VTOL glebia musi byc w 0.72..0.85 (depth=${arena1AirshipState.depth.toFixed(2)})`);
assert.ok(openEnemy.hp < 32 || openEnemy.isDead, 'Otwarty przeciwnik w stozku ognia musi otrzymac obrazenia od pociskow miniguna');
if (openEnemy.isDead) {
  assert.strictEqual(openEnemy.killer, player, 'Zabojstwo z VTOL-a musi byc przypisane wlascicielowi');
  assert.strictEqual(openEnemy.killedByKillstreak, true, 'Zabojstwo z VTOL-a musi miec flage killedByKillstreak=true');
}
assert.strictEqual(shieldedEnemy.hp, 100, 'Przeciwnik w szczelinie Rozerwanej Gory nie moze dostac obrazen przez poligon skaly');

let combatShadow = 0;
let combatFilter = 0;
let combatBadGco = 0;
const combatSpy = makeSpyCtx();
const combatCtx = new Proxy(combatSpy.ctx, {
  set(target, prop, value) {
    if (prop === 'shadowBlur' && value > 0) combatShadow++;
    if (prop === 'filter' && value && value !== 'none') combatFilter++;
    if (prop === 'globalCompositeOperation' && value !== 'source-over') combatBadGco++;
    target[prop] = value;
    return true;
  }
});
const combatCam = { x: arena1AirshipState.x - 556, y: arena1AirshipState.y - 256, zoom: 1, viewWidth: 1113, viewHeight: 513 };
drawArena1Background(combatCtx, combatCam);
drawArena1Foreground(combatCtx, combatCam);
assert.strictEqual(combatSpy.counts.save, combatSpy.counts.restore, 'Bojowy VTOL musi zachowac bilans save === restore');
assert.strictEqual(combatSpy.counts.clip, 0, 'Zakaz ctx.clip() w bojowym renderze VTOL');
assert.strictEqual(combatSpy.counts.createPattern, 0, 'Zakaz ctx.createPattern() w bojowym renderze VTOL');
assert.strictEqual(combatSpy.counts.createRadialGradient, 0, 'Zakaz ctx.createRadialGradient() w bojowym renderze VTOL');
assert.strictEqual(combatShadow, 0, 'Zakaz shadowBlur w bojowym renderze VTOL');
assert.strictEqual(combatFilter, 0, 'Zakaz ctx.filter w bojowym renderze VTOL');
assert.strictEqual(combatBadGco, 0, 'Zakaz globalCompositeOperation != source-over w bojowym renderze VTOL');

// Dogranie do konca 30 sekund z symulacja skaczacych/ginacych celow -> pomiar |vx|, |vy|, |dRoll/dt| i pulapu
const jumpingBotA = {
  id: 'bot_jump_a',
  name: 'JUMP_A',
  team: 'ORANGE',
  x: 1650,
  y: 1200,
  w: 28,
  h: 70,
  hp: 80,
  maxHp: 100,
  isDead: false,
  spawnProtectionTimer: 0,
  die() { this.isDead = true; }
};
const fallingBotB = {
  id: 'bot_fall_b',
  name: 'FALL_B',
  team: 'ORANGE',
  x: 2450,
  y: 2650,
  w: 28,
  h: 70,
  hp: 100,
  maxHp: 100,
  isDead: false,
  spawnProtectionTimer: 0,
  die() { this.isDead = true; }
};

let maxGunshipVx = 0;
let maxGunshipVy = 0;
let maxGunshipRollRate = 0;
let maxGunshipY = 0;
let prevRoll = arena1AirshipState.rollAngle;
const simDt = 1 / 60;

for (let f = 0; f < 1750; f++) {
  // Symulacja skokow i przeskakiwania celow oraz zgonu w trakcie 30s
  if (!jumpingBotA.isDead) {
    jumpingBotA.y = 1200 + Math.sin(f * 0.25) * 260;
    jumpingBotA.x = 1650 + Math.cos(f * 0.14) * 240;
  } else if (f === 360) {
    jumpingBotA.isDead = false;
    jumpingBotA.hp = 60;
    jumpingBotA.x = 2900;
    jumpingBotA.y = 1100;
  }
  fallingBotB.y = 2400 + Math.sin(f * 0.08) * 350;

  const wasActive = arena1AirshipCombatState.gunship.active;
  updateArena1(simDt, [player, jumpingBotA, fallingBotB]);
  if (wasActive && arena1AirshipCombatState.gunship.active) {
    const absVx = Math.abs(arena1AirshipState.vx);
    const absVy = Math.abs(arena1AirshipState.vy);
    const rollRate = Math.abs(arena1AirshipState.rollAngle - prevRoll) / simDt;
    if (absVx > maxGunshipVx) maxGunshipVx = absVx;
    if (absVy > maxGunshipVy) maxGunshipVy = absVy;
    if (rollRate > maxGunshipRollRate) maxGunshipRollRate = rollRate;
    if (arena1AirshipState.y > maxGunshipY) maxGunshipY = arena1AirshipState.y;
    assert.ok(Math.abs(arena1AirshipState.rollAngle) <= 0.145, `Przechyl rollAngle w gunship przekroczyl +-0.14 rad: ${arena1AirshipState.rollAngle}`);
  }
  prevRoll = arena1AirshipState.rollAngle;
}
assert.ok(maxGunshipVx <= 210.5, `max |vx| w GUNSHIP_SUPPORT przekroczylo limit 210 px/s: ${maxGunshipVx.toFixed(1)}`);
assert.ok(maxGunshipVy <= 115.5, `max |vy| w GUNSHIP_SUPPORT przekroczylo limit 115 px/s: ${maxGunshipVy.toFixed(1)}`);
assert.ok(maxGunshipRollRate <= 0.30, `max |dRoll/dt| przekroczylo plynny limit 0.30 rad/s: ${maxGunshipRollRate.toFixed(3)}`);
assert.ok(maxGunshipY <= 1900, `VTOL zszedl zbyt nisko w przepasc w GUNSHIP_SUPPORT: maxY=${maxGunshipY.toFixed(1)}`);
assert.strictEqual(arena1AirshipCombatState.gunship.active, false, 'Po 30s #3 DZIALKO VTOL musi sie wylaczyc');
assert.strictEqual(arena1AirshipState.combatDirective, null, 'Po 30s wsparcia VTOL wraca do normalnego patrolu');

// 9e. Frustum culling na krawedzi ekranu: srodek kadluba 20 px za prawa krawedzia (screenX = W + 20) nadal rysowany
arena1AirshipState.x = 2000;
arena1AirshipState.y = 900;
arena1AirshipState.bobY = 0;
arena1AirshipState.depth = 0.88;
const edgeW = 1113;
const edgeH = 513;
const edgeParallax = 0.42 + 0.58 * arena1AirshipState.depth;
// Chcemy screenX = edgeW + 20 -> edgeW/2 + (2000 - effCamCenterX) = edgeW + 20 -> effCamCenterX = 2000 - (edgeW/2 + 20)
const desiredEffCamCx = 2000 - (edgeW * 0.5 + 20);
const desiredCamCx = 2000 + (desiredEffCamCx - 2000) / edgeParallax;
const edgeCam = { x: desiredCamCx - edgeW * 0.5, y: 900 - edgeH * 0.5, zoom: 1, viewWidth: edgeW, viewHeight: edgeH };
const edgeSpy = makeSpyCtx();
drawArena1Airship(edgeSpy.ctx, edgeCam, 3.0);
assert.strictEqual(arena1AirshipState.visible, true, 'VTOL ze srodkiem 20 px poza prawa krawedzia ekranu (skrzydlo w kadrze) NIE moze znikac');
assert.ok(edgeSpy.counts.drawImage >= 2, 'VTOL na krawedzi ekranu musi byc normalnie rysowany');
assert.ok(Math.abs(arena1AirshipState.lastDrawMetrics.screenX - (edgeW + 20)) < 1.5, 'Kalibracja testu screenX = W + 20');

// 9f. Blokada strzelania i blysku lufy za skala, limit stozka <= 48 deg oraz uciekalnosc aimPoint
const savedWinCam = globalThis.window.camera;
globalThis.window.camera = null;
resetArena1();
resetArena1AirshipCombat();
const occMtn = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_north_peak_west');
const occBounds = occMtn._polyBounds;
const occMidX = Math.round((occBounds.minX + occBounds.maxX) * 0.5);
const occSpan = getPolygonVerticalSpanAtX(occMtn.polygon, occMidX);
const occMidY = Math.round((occSpan.minY + occSpan.maxY) * 0.5);
assert.ok(isVtolMuzzleOccludedByRock(occMidX, occMidY), 'Srodek poligonu gory musi byc wykryty jako zasloniecie lufy');

assert.strictEqual(activateVtolGunship(player, { fromDev: true }), true, 'activateVtolGunship (fromDev) musi wlaczyc gunship do testu 9f');
arena1AirshipState.lastDrawMetrics = null;
arena1AirshipState.bobY = 0;
arena1AirshipState.depth = 0.88;
arena1AirshipState.x = occMidX;
arena1AirshipState.y = occMidY - 100;
const probeMuzzle = getAirshipCannonMuzzleWorldPos(null);
const occShiftY = occMidY - probeMuzzle.y;
const occShipY = arena1AirshipState.y + occShiftY;
arena1AirshipState.y = occShipY;
const underRockBot = {
  id: 'bot_under_occ',
  name: 'OCC_BOT',
  team: 'ORANGE',
  x: occMidX - 14,
  y: occSpan.maxY + 260,
  w: 28,
  h: 70,
  hp: 100,
  maxHp: 100,
  isDead: false,
  spawnProtectionTimer: 0,
  die() { this.isDead = true; }
};
for (let f = 0; f < 30; f++) {
  arena1AirshipState.x = occMidX;
  arena1AirshipState.y = occShipY;
  updateArena1(1 / 60, [player, underRockBot]);
}
assert.strictEqual(arena1AirshipCombatState.gunship.muzzleOccluded, true, 'Lufa wewnatrz poligonu gory musi ustawic muzzleOccluded=true');
assert.strictEqual(arena1AirshipCombatState.gunship.shotsFired, 0, 'Gdy lufa jest za skala, VTOL musi wystrzelic 0 pociskow');
assert.strictEqual(arena1AirshipCombatState.gunship.muzzleFlashTimer, 0, 'Gdy lufa jest za skala, blysk lufy musi byc zablokowany (0)');
const occBackdropSpy = makeSpyCtx();
arena1AirshipState.visible = true;
arena1AirshipState.lastDrawMetrics = { screenX: 500, screenY: 300, drawW: 300, drawH: 120, rollAngle: 0, depth: 0.88, zoom: 1, camX: 0, camY: 0, viewW: 1113, viewH: 513, W: 1113, H: 513 };
drawArena1AirshipCombatBackdrop(occBackdropSpy.ctx, null, 1.0);
assert.strictEqual(occBackdropSpy.counts.drawImage, 0, 'Gdy lufa jest za skala, drawArena1AirshipCombatBackdrop nie moze rysowac blysku lufy');

// Szerszy stozek ognia 2.5D <= 68 deg od pionu w dol oraz dy >= 40 px
assert.strictEqual(isPointInVtolFiringCone({ x: 2000, y: 800 }, 2000, 1200), true, 'Cel pionowo pod dziobem musi byc w stozku');
assert.strictEqual(isPointInVtolFiringCone({ x: 2000, y: 800 }, 2350, 980), true, 'Cel pod lagodnym skosem (~63 deg <= 68 deg, dy >= 40) musi byc w stozku 2.5D');
assert.strictEqual(isPointInVtolFiringCone({ x: 2000, y: 800 }, 2000, 825), false, 'Cel zbyt blisko/powyzej (dy < 40) musi byc poza stozkiem');
assert.strictEqual(isPointInVtolFiringCone({ x: 2000, y: 800 }, 2700, 920), false, 'Cel pod ostrym katem bocznym (>68 deg) musi byc poza stozkiem');

resetArena1();
resetArena1AirshipCombat();
assert.strictEqual(activateVtolGunship(player, { fromDev: true }), true, 'activateVtolGunship (fromDev) musi wlaczyc gunship do testu 9f');
arena1AirshipState.lastDrawMetrics = null;
arena1AirshipState.x = 2000;
arena1AirshipState.y = 850;
arena1AirshipState.depth = 0.88;
const sideBot = {
  id: 'bot_side',
  name: 'SIDE_BOT',
  team: 'ORANGE',
  x: 3150,
  y: 920,
  w: 28,
  h: 70,
  hp: 100,
  maxHp: 100,
  isDead: false,
  spawnProtectionTimer: 0,
  die() { this.isDead = true; }
};
for (let f = 0; f < 65; f++) {
  arena1AirshipState.x = 2000;
  arena1AirshipState.y = 850;
  updateArena1(1 / 60, [player, sideBot]);
}
assert.strictEqual(arena1AirshipCombatState.gunship.shotsFired, 0, 'Cel poza stozkiem <=48 deg nie moze byc ostrzeliwany pod ostrym katem');

// Test ograniczonej predkosci sledzenia aimPoint (uciekalnosc sprintujacego celu)
const sprintBot = {
  id: 'bot_sprint',
  name: 'SPRINT_BOT',
  team: 'ORANGE',
  x: 1990,
  y: 1450,
  w: 28,
  h: 70,
  hp: 100,
  maxHp: 100,
  isDead: false,
  spawnProtectionTimer: 0,
  die() { this.isDead = true; }
};
updateArena1(1 / 60, [player, sprintBot]);
const aimStartX = arena1AirshipCombatState.gunship.aimPoint.x;
sprintBot.x = 2420; // szybki odskok o +430 px (wciaz w stozku)
for (let f = 0; f < 15; f++) { // 0.25 s
  arena1AirshipState.x = 2000;
  arena1AirshipState.y = 850;
  updateArena1(1 / 60, [player, sprintBot]);
}
const aimMovedX = Math.abs(arena1AirshipCombatState.gunship.aimPoint.x - aimStartX);
assert.ok(aimMovedX <= VTOL_GUNSHIP_DANGER_ZONE.trackSpeed * 0.25 + 6, `aimPoint przesunal sie za szybko (${aimMovedX.toFixed(1)} px w 0.25s)`);
assert.ok(Math.abs(sprintBot.x + 14 - arena1AirshipCombatState.gunship.aimPoint.x) > VTOL_GUNSHIP_DANGER_ZONE.radius, 'Szybko uciekajacy gracz musi moc wyjsc poza promien pola razenia');

// 9g. Czolowa wiezyczka miniguna w skrocie perspektywicznym (6 otworow, krotki skrot 10..22 px, obrot luf, warstwowanie 2.5D)
resetArena1();
resetArena1AirshipCombat();
assert.strictEqual(activateVtolGunship(player, { fromDev: true }), true);
arena1AirshipState.lastDrawMetrics = null;
arena1AirshipState.x = 2000;
arena1AirshipState.y = 850;
arena1AirshipState.depth = 0.78;
arena1AirshipState.rollAngle = 0;
const rightConeBot = {
  id: 'bot_turret_right',
  name: 'TURRET_R',
  team: 'ORANGE',
  x: 2320,
  y: 1250,
  w: 28,
  h: 70,
  hp: 200,
  maxHp: 200,
  isDead: false,
  spawnProtectionTimer: 0,
  die() { this.isDead = true; }
};
for (let f = 0; f < 95; f++) {
  arena1AirshipState.x = 2000;
  arena1AirshipState.y = 850;
  updateArena1(1 / 60, [player, rightConeBot]);
}
assert.ok(arena1AirshipState.turret.deployProgress >= 0.95, `Wiezyczka miniguna musi sie w pelni rozlozyc w GUNSHIP_SUPPORT (deploy=${arena1AirshipState.turret.deployProgress.toFixed(2)})`);
assert.ok(arena1AirshipState.turret.barrelSpin > 5, `Lufy miniguna musza sie obracac podczas ostrzalu (barrelSpin=${arena1AirshipState.turret.barrelSpin.toFixed(2)})`);
const mountPos = getAirshipAnchorWorldPos(ARENA_1_AIRSHIP_ANCHORS.cannon, null);
const tipPos = getAirshipCannonMuzzleWorldPos(null);
const tipOffsetX = tipPos.x - mountPos.x;
const tipOffsetY = tipPos.y - mountPos.y;
const tipDist = Math.hypot(tipOffsetX, tipOffsetY);
assert.ok(tipDist >= 5 && tipDist <= 28, `Skrot perspektywiczny wylotu musi byc krotki (nie dluga lufa w dol): dist=${tipDist.toFixed(1)}`);
assert.ok(tipOffsetX > 2 && tipOffsetY > 4, `Tarcza wylotowa musi wychylac sie lekko w strone celu po prawej w dol (dx=${tipOffsetX.toFixed(1)}, dy=${tipOffsetY.toFixed(1)})`);

const {
  arena1CollisionEditorState,
  setArena1CollisionEditorEnabled,
  moveMountainVertex,
  moveVineHandle,
  undoArena1CollisionEdit,
  exportModifiedCoords,
  drawArena1CollisionEditor
} = await import('../js/dev/arena1CollisionEditor.js');

console.log('--- TEST 10: Interaktywny edytor kolizji ARENA_1 (zero narzutu gdy WYL, sync surface/polygon/AABB, liany, Undo, eksport, GPU) ---');
setArena1CollisionEditorEnabled(false);
const offEdSpy = makeSpyCtx();
drawArena1CollisionEditor(offEdSpy.ctx, { left: 0, right: 4000, top: 0, bottom: 4000 });
assert.strictEqual(offEdSpy.counts.save + offEdSpy.counts.restore + offEdSpy.counts.drawImage + (offEdSpy.counts.fillRect || 0), 0, 'Wylaczony edytor kolizji musi miec 0 wywolan rysowania');

setArena1CollisionEditorEnabled(true);
assert.strictEqual(arena1CollisionEditorState.enabled, true, 'Edytor kolizji musi sie wlaczyc');
const edMtn = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_west_bastion');
const origSurfX = edMtn.surfacePoints[0].x;
const origSurfY = edMtn.surfacePoints[0].y;
assert.strictEqual(moveMountainVertex('a1_west_bastion', 0, origSurfX - 35, origSurfY - 25, true), true);
assert.strictEqual(edMtn.surfacePoints[0].x, Math.round(origSurfX - 35), 'surfacePoints[0].x musi sie zaktualizowac');
assert.strictEqual(edMtn.polygon[0].x, Math.round(origSurfX - 35), 'polygon[0].x musi byc zsynchronizowane z surfacePoints[0]');
assert.ok(edMtn._polyBounds.minX <= edMtn.polygon[0].x && edMtn.x === edMtn._polyBounds.minX, 'Granice AABB gory musza sie przeliczyc po przesunieciu wierzcholka');

const edVine = ARENA_1_VINE_CHAINS[0];
const origVineX1 = edVine.x1;
const origVineY1 = edVine.y1;
assert.strictEqual(moveVineHandle(edVine.id, 'start', origVineX1 + 24, origVineY1 - 18, true), true);
assert.strictEqual(edVine.points[0].x, Math.round(origVineX1 + 24), 'Krzywa liany musi przeliczyc punkt startowy');
assert.strictEqual(edVine.segments[0].x1, Math.round(origVineX1 + 24), 'Kolizyjny segment liany musi przeliczyc x1');

const exportedTxt = exportModifiedCoords(false);
assert.ok(exportedTxt.includes('a1_west_bastion') && exportedTxt.includes(String(Math.round(origSurfX - 35))), 'Eksport musi zawierac zmodyfikowana gore i nowe wspolrzedne');
assert.ok(exportedTxt.includes(edVine.id) && exportedTxt.includes(String(Math.round(origVineX1 + 24))), 'Eksport musi zawierac zmodyfikowana liane i nowe wspolrzedne');

// Test GPU przy aktywnym rysowaniu uchwytow edytora + aktywnego punktu z etykieta
arena1CollisionEditorState.selected = { kind: 'mountain', id: 'a1_west_bastion', polyIdx: 0, x: edMtn.surfacePoints[0].x, y: edMtn.surfacePoints[0].y, label: 'a1_west_bastion [S#0]' };
let edShadow = 0;
let edFilter = 0;
let edBadGco = 0;
const onEdSpy = makeSpyCtx();
const onEdCtx = new Proxy(onEdSpy.ctx, {
  set(target, prop, value) {
    if (prop === 'shadowBlur' && value > 0) edShadow++;
    if (prop === 'filter' && value && value !== 'none') edFilter++;
    if (prop === 'globalCompositeOperation' && value !== 'source-over') edBadGco++;
    target[prop] = value;
    return true;
  }
});
drawArena1CollisionEditor(onEdCtx, { left: 0, right: 4000, top: 0, bottom: 4000 });
assert.strictEqual(onEdSpy.counts.save, onEdSpy.counts.restore, 'Edytor kolizji musi zachowac bilans save === restore');
assert.strictEqual(onEdSpy.counts.clip + onEdSpy.counts.createPattern + onEdSpy.counts.createRadialGradient + onEdSpy.counts.createLinearGradient, 0, 'Zakaz clip/pattern/gradient w edytorze kolizji');
assert.strictEqual(edShadow + edFilter + edBadGco, 0, 'Zakaz shadowBlur/filter/gCO w edytorze kolizji');

// Cofniecie obu zmian przez undo() przywraca dokladnie oryginalne wspolrzedne
assert.strictEqual(undoArena1CollisionEdit(), true, 'Undo #1 musi cofnac zmiane liany');
assert.strictEqual(edVine.x1, origVineX1, 'Undo musi przywrocic x1 liany');
assert.strictEqual(undoArena1CollisionEdit(), true, 'Undo #2 musi cofnac zmiane gory');
assert.strictEqual(edMtn.surfacePoints[0].x, origSurfX, 'Undo musi przywrocic oryginalny surfacePoints[0].x');
assert.strictEqual(edMtn.polygon[0].y, origSurfY, 'Undo musi przywrocic oryginalny polygon[0].y');
setArena1CollisionEditorEnabled(false);
assert.strictEqual(globalThis.window._drawArena1CollisionEditorOverlay, null, 'Wylaczenie edytora musi wyczyscic hook rysowania');

globalThis.window.camera = savedWinCam;
resetKillstreak();
resetArena1AirshipCombat();

globalThis.document.createElement = origCreateElement;
globalThis.innerWidth = 1920;
globalThis.innerHeight = 1080;

console.log('[OK] test-arena1: poligony 6 gor, przeswit Rozerwanej Gory, pelne kolizje, 3 ugięte liany, Etap 2 cache/paralaksa/chmury, Etap 3/4 VTOL (nalot + 30s dzialko + Zrzut + 7 fragow + LoS), Edytor Kolizji A1, budzet GPU, brak sticky clip/pattern i frustum culling zaliczone.');
