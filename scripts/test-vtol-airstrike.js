// =========================================================================
// TEST-VTOL-AIRSTRIKE.JS - TEST REGRESYJNY #2 NALOT (VTOL 2.5D + ZERO AIR DET)
// Weryfikuje:
// 1. Cel zaznaczony wysoko w powietrzu (+250 px nad polka) na ARENA_1 i ARENA_2 -> rzutowanie w dol na lita kolizje
// 2. Otwarta przepasc (brak kolizji pod spodem) -> 0 wybuchow w powietrzu, rakiety wylatuja poza dno areny
// 3. Ochrona nizszej polki pod gorna gora ARENA_1 (a1_torn_lower pod a1_torn_upper)
// 4. Dwufazowy lot (drop -> ignition -> boost), kaskadowa kadencja (>= 1.4 s), limit dymu <= 160 i rygor GPU
// =========================================================================

import assert from 'node:assert';

globalThis.window = globalThis;
globalThis.innerWidth = 1113;
globalThis.innerHeight = 513;
globalThis.devicePixelRatio = 1;
if (!globalThis.navigator) {
  Object.defineProperty(globalThis, 'navigator', {
    value: { maxTouchPoints: 0, userAgent: 'node-test' },
    configurable: true
  });
}
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.document = {
  createElement: () => ({
    getContext: () => ({
      save() {}, restore() {}, clearRect() {}, fillRect() {}, strokeRect() {},
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {},
      ellipse() {}, fill() {}, stroke() {}, drawImage() {}, translate() {},
      scale() {}, rotate() {},
      createPattern() { return {}; },
      createLinearGradient() { return { addColorStop() {} }; },
      createRadialGradient() { return { addColorStop() {} }; }
    }),
    width: 1113,
    height: 513
  }),
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  removeEventListener: () => {}
};
globalThis.Image = class {
  constructor() {
    this.naturalWidth = 512;
    this.naturalHeight = 512;
    this.width = 512;
    this.height = 512;
    this.complete = true;
    this.src = '';
  }
};
globalThis.performance = { now: () => Date.now() };

await import('../js/config.js');
await import('../js/world.js');
const { camera } = await import('../js/camera.js');
const { switchArena, ARENA_PLATFORMS } = await import('../js/obstacles.js');
const {
  ARENA_1_MOUNTAINS,
  resetArena1,
  updateArena1
} = await import('../js/arenas/arena1/state.js');
const { arena1AirshipState } = await import('../js/arenas/arena1/airship.js');
const {
  arena1AirshipCombatState,
  drawArena1AirshipCombatBackdrop,
  drawArena1AirshipCombatWorld,
  resolveArena1AirstrikeSurfaceY
} = await import('../js/arenas/arena1/airshipCombat.js');
const { VTOL_AIRSTRIKE_CONFIG, resolveArena1DropZone } = await import('../js/arenas/arena1/vtolAirstrike.js');
const {
  spawnMortarStrike,
  updateMortarStrikes,
  activeMortarStrikes
} = await import('../js/killstreaks/supportStrikes.js');
const { createPlayerInstance } = await import('../js/player/state.js');

function getPolyTopYAtX(poly, x) {
  let minY = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if ((x >= a.x && x <= b.x) || (x >= b.x && x <= a.x)) {
      const dx = b.x - a.x;
      const t = Math.abs(dx) > 0.001 ? (x - a.x) / dx : 0.5;
      const y = a.y + (b.y - a.y) * t;
      if (y < minY) minY = y;
    }
  }
  return minY;
}

function makeGpuSpyCtx() {
  let _shadowBlur = 0;
  let _filter = 'none';
  let _gco = 'source-over';
  const spy = {
    save: 0,
    restore: 0,
    clip: 0,
    createPattern: 0,
    createLinearGradient: 0,
    createRadialGradient: 0,
    shadowBlurWrites: 0,
    filterWrites: 0,
    gcoChanges: 0
  };
  const ctx = {
    canvas: { width: 1113, height: 513, clientWidth: 1113, clientHeight: 513 },
    strokeStyle: '#000',
    fillStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    font: '10px monospace',
    textAlign: 'center',
    get shadowBlur() { return _shadowBlur; },
    set shadowBlur(v) { _shadowBlur = v; if (v !== 0) spy.shadowBlurWrites++; },
    get filter() { return _filter; },
    set filter(v) { _filter = v; if (v && v !== 'none') spy.filterWrites++; },
    get globalCompositeOperation() { return _gco; },
    set globalCompositeOperation(v) { _gco = v; if (v !== 'source-over') spy.gcoChanges++; },
    save() { spy.save++; },
    restore() { spy.restore++; },
    translate() {},
    rotate() {},
    scale() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    ellipse() {},
    rect() {},
    fillRect() {},
    fillText() {},
    fill() {},
    stroke() {},
    drawImage() {},
    clip() { spy.clip++; },
    createPattern() { spy.createPattern++; return {}; },
    createLinearGradient() { spy.createLinearGradient++; return { addColorStop() {} }; },
    createRadialGradient() { spy.createRadialGradient++; return { addColorStop() {} }; }
  };
  return { ctx, spy };
}

function assertStrictGpu(label, spy) {
  assert.strictEqual(spy.save, spy.restore, `${label}: save (${spy.save}) !== restore (${spy.restore})`);
  assert.strictEqual(spy.clip, 0, `${label}: zakaz ctx.clip()`);
  assert.strictEqual(spy.createPattern, 0, `${label}: zakaz ctx.createPattern()`);
  assert.strictEqual(spy.createLinearGradient, 0, `${label}: zakaz ctx.createLinearGradient()`);
  assert.strictEqual(spy.createRadialGradient, 0, `${label}: zakaz ctx.createRadialGradient()`);
  assert.strictEqual(spy.shadowBlurWrites, 0, `${label}: zakaz shadowBlur`);
  assert.strictEqual(spy.filterWrites, 0, `${label}: zakaz filter`);
  assert.strictEqual(spy.gcoChanges, 0, `${label}: zakaz zmian globalCompositeOperation`);
}

console.log('--- TEST 1 & 3: Cel w powietrzu (+250 px nad nizsza polka pod gorna gora) + brak obrazen na gornej skale ---');
switchArena('ARENA_1', null, []);
resetArena1();
activeMortarStrikes.length = 0;

const testX = 2850;
const upperMtn = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_torn_upper');
const lowerMtn = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_torn_lower');
assert.ok(upperMtn && lowerMtn, 'Wymagane sa bryly a1_torn_upper oraz a1_torn_lower');

const upperSurfY = getPolyTopYAtX(upperMtn.polygon, testX);
const lowerSurfY = resolveArena1AirstrikeSurfaceY(testX, getPolyTopYAtX(lowerMtn.polygon, testX));
const midAirClickY = lowerSurfY - 250; // Cel zaznaczony 250 px w pustym powietrzu nad a1_torn_lower (ponizej a1_torn_upper!)

const owner = createPlayerInstance({ isBot: false, team: 'CYAN', x: 1800, y: 1800 });
const upperEnemy = {
  id: 'upper_enemy', team: 'ORANGE', x: testX - 14, y: upperSurfY - 68, w: 28, h: 68,
  hp: 100, maxHp: 100, vx: 0, vy: 0, onGround: true, isDead: false, spawnProtectionTimer: 0,
  die() { this.isDead = true; }
};
const lowerEnemy = {
  id: 'lower_enemy', team: 'ORANGE', x: testX - 14, y: lowerSurfY - 68, w: 28, h: 68,
  hp: 100, maxHp: 100, vx: 0, vy: 0, onGround: true, isDead: false, spawnProtectionTimer: 0,
  die() { this.isDead = true; }
};
const combatants = [owner, upperEnemy, lowerEnemy];

spawnMortarStrike(testX, owner, { targetY: midAirClickY });
assert.strictEqual(arena1AirshipCombatState.strike.active, true, 'Nalot na ARENA_1 musi aktywowac VTOL STRIKE_RUN');
assert.strictEqual(arena1AirshipCombatState.strike.hasGround, true, 'Cel w powietrzu nad polka musi zostac zrzutowany na realne podloze');
assert.ok(
  Math.abs(arena1AirshipCombatState.strike.targetY - lowerSurfY) <= 25,
  `Strefa nalotu musi zakotwiczyc sie na dolnej polce (${lowerSurfY.toFixed(1)}), a nie w powietrzu (${midAirClickY.toFixed(1)}), jest ${arena1AirshipCombatState.strike.targetY.toFixed(1)}`
);

const rocketsInit = arena1AirshipCombatState.strike.rockets;
const totalRockets = rocketsInit.length;
assert.ok(totalRockets >= 8 && totalRockets <= 9, `Salwa nalotu musi miec 8-9 rakiet (jest ${totalRockets})`);

console.log('--- TEST 4: Dwufazowy lot, kaskadowa kadencja, limit dymu <= 160 i rygor GPU ---');
const minDelay = Math.min(...rocketsInit.map(r => r.delay));
const maxDelay = Math.max(...rocketsInit.map(r => r.delay));
const cascadeSpan = maxDelay - minDelay;
assert.ok(cascadeSpan >= 1.4, `Rozpietosc kaskadowej salwy musi wynosic >= 1.4 s (jest ${cascadeSpan.toFixed(2)} s)`);
for (const r of rocketsInit) {
  assert.ok(r.flightDuration >= 0.90 && r.flightDuration <= 1.60, `Czas lotu rakiety poza 0.90..1.60 s: ${r.flightDuration}`);
}

let sawBackdropLayer = false;
let sawForegroundLayer = false;
let sawIgnitionPhase = false;
let maxObservedSmokePuffs = 0;
let capturedGpuDuringFlight = false;
let r0PosAt25 = null;
let r0PosAt75 = null;
let r0StartPos = null;
let r0EndPos = null;

camera.x = testX - 600;
camera.y = lowerSurfY - 400;
camera.zoom = 0.65;
camera.viewWidth = 1712;
camera.viewHeight = 789;

for (let f = 0; f < 240; f++) {
  updateArena1(1 / 60, combatants);
  updateMortarStrikes(1 / 60, combatants);

  const puffCount = arena1AirshipCombatState.strike.smokePuffs?.length || 0;
  if (puffCount > maxObservedSmokePuffs) maxObservedSmokePuffs = puffCount;
  assert.ok(puffCount <= 160, `Przekroczono limit FIFO <= 160 klebow dymu (jest ${puffCount})`);

  let hasZBack = false;
  let hasZFront = false;
  for (const r of arena1AirshipCombatState.strike.rockets) {
    if (!r.launched || r.detonated || r.expired) continue;
    if (r.index === 0) {
      if (!r0StartPos) r0StartPos = { x: r.startX, y: r.startY };
      if (!r0PosAt25 && r.t >= 0.22 && r.t <= 0.30) r0PosAt25 = { x: r.x, y: r.y };
      if (!r0PosAt75 && r.t >= 0.72 && r.t <= 0.80) r0PosAt75 = { x: r.x, y: r.y };
      r0EndPos = { x: r.x, y: r.y };
    }
    if (r.ignited) sawIgnitionPhase = true;
    if (r.z < VTOL_AIRSTRIKE_CONFIG.fgLayerZ) {
      sawBackdropLayer = true;
      hasZBack = true;
    } else {
      sawForegroundLayer = true;
      hasZFront = true;
    }
  }

  if (!capturedGpuDuringFlight && hasZBack && hasZFront && puffCount > 8) {
    capturedGpuDuringFlight = true;
    const backSpy = makeGpuSpyCtx();
    drawArena1AirshipCombatBackdrop(backSpy.ctx, camera, f / 60);
    assertStrictGpu('drawArena1AirshipCombatBackdrop(airstrike)', backSpy.spy);

    const worldSpy = makeGpuSpyCtx();
    drawArena1AirshipCombatWorld(worldSpy.ctx);
    assertStrictGpu('drawArena1AirshipCombatWorld(airstrike)', worldSpy.spy);
  }
}

assert.strictEqual(sawBackdropLayer && sawForegroundLayer, true, 'Rakiety musza przechodzic z backdrop (z<0.90) do world (z>=0.90)');
assert.strictEqual(sawIgnitionPhase, true, 'Rakiety musza przejsc przez faze zaplonu dopalacza (t > 0.22)');
assert.ok(maxObservedSmokePuffs > 10 && maxObservedSmokePuffs <= 160, `Oczekiwano aktywnych klebow dymu 11..160 (max=${maxObservedSmokePuffs})`);
assert.strictEqual(capturedGpuDuringFlight, true, 'Musiano zweryfikowac GPU dla obu warstw podczas aktywnego lotu salwy i smug dymu');
assert.ok(r0StartPos && r0PosAt25 && r0PosAt75 && r0EndPos, 'Brak probek dwufazowego lotu pierwszej rakiety');
const distQ1 = Math.hypot(r0PosAt25.x - r0StartPos.x, r0PosAt25.y - r0StartPos.y);
const distQ4 = Math.hypot(r0EndPos.x - r0PosAt75.x, r0EndPos.y - r0PosAt75.y);
assert.ok(distQ1 < distQ4, `Pierwsza cwiartka lotu (drop=${distQ1.toFixed(1)} px) musi byc wolniejsza niz ostatnia (boost=${distQ4.toFixed(1)} px)`);

assert.strictEqual(arena1AirshipCombatState.strike.active, false, 'Po zakonczeniu salwy strike.active powinien wygasnac');
assert.strictEqual(arena1AirshipState.combatDirective, null, 'Po nalocie VTOL wraca do patrolu');

const dets = arena1AirshipCombatState.strike.detonations || [];
assert.strictEqual(dets.length, totalRockets, `Wszystkie ${totalRockets} rakiet musza uderzyc w lita skale (jest ${dets.length})`);
for (let i = 0; i < dets.length; i++) {
  assert.ok(
    Math.abs(dets[i].y - lowerSurfY) <= 105,
    `Rakieta #${i} zdetonowala na Y=${dets[i].y.toFixed(1)} zamiast na dolnej polce Y=${lowerSurfY.toFixed(1)} (klik w powietrzu byl na ${midAirClickY.toFixed(1)})`
  );
}
assert.strictEqual(upperEnemy.hp, 100, `Wrog na gornej skale NIE moze dostac obrazen (hp=${upperEnemy.hp})`);
assert.ok(lowerEnemy.hp < 100 || lowerEnemy.isDead, `Wrog na docelowej nizszej polce musi dostac obrazenia (hp=${lowerEnemy.hp})`);

console.log('--- TEST 2: Otwarta przepasc na ARENA_1 (0 wybuchow w pustym powietrzu!) ---');
resetArena1();
activeMortarStrikes.length = 0;
// Wybierz punkt nad otwarta przepascia (Y=3620, X=1950 — ponizej nie ma zadnej gory w promieniu +-280 px)
const abyssX = 1950;
const abyssClickY = 3620;
const abyssZone = resolveArena1DropZone(abyssX, abyssClickY);
assert.strictEqual(abyssZone.hasGround, false, 'Punkt testowy nad przepascia nie powinien miec gruntu pod spodem');
spawnMortarStrike(abyssX, owner, { targetY: abyssClickY });
assert.strictEqual(arena1AirshipCombatState.strike.hasGround, false, 'Strefa nad otwarta przepascia nie moze wieszac flary w powietrzu');
for (let f = 0; f < 300; f++) {
  updateArena1(1 / 60, []);
  updateMortarStrikes(1 / 60, []);
}
assert.strictEqual(
  (arena1AirshipCombatState.strike.detonations || []).length,
  0,
  `Nad otwarta przepascia ZERO rakiet nie moze wybuchnac w powietrzu (wybuchlo ${(arena1AirshipCombatState.strike.detonations || []).length})`
);
assert.strictEqual(arena1AirshipCombatState.strike.active, false, 'Po wylocie rakiet poza dno areny salwa musi sie zakonczyc');

console.log('--- TEST 5: Cel w powietrzu (+250 px nad dolna platforma) na ARENA_2 ---');
switchArena('ARENA_2', null, []);
activeMortarStrikes.length = 0;
ARENA_PLATFORMS.length = 0;
ARENA_PLATFORMS.push(
  { id: 'test_upper_plat', x: 1100, y: 600, w: 500, h: 24, solid: true },
  { id: 'test_lower_plat', x: 1100, y: 1050, w: 500, h: 24, solid: true }
);
const a2Owner = createPlayerInstance({ isBot: false, team: 'CYAN', x: 1200, y: 980 });
// Klikniecie 250 px w powietrzu nad dolna platforma (Y=800, miedzy gorna 600 a dolna 1050)
spawnMortarStrike(1350, a2Owner, { targetY: 800 });
assert.strictEqual(activeMortarStrikes.length, 1, 'Na ARENA_2 powinna powstac salwa mozdzierzowa');
for (const sh of activeMortarStrikes[0].shells) {
  assert.ok(
    Math.abs(sh.destY - 1050) <= 30,
    `Pocisk na ARENA_2 klikniety w powietrzu (800) musi zrzutowac sie na dolna platforme (1050), nie na 600 ani w powietrze (destY=${sh.destY})`
  );
}
for (let f = 0; f < 180; f++) {
  updateMortarStrikes(1 / 60, [a2Owner]);
}
assert.strictEqual(activeMortarStrikes.length, 0, 'Salwa na ARENA_2 powinna zakonczyc sie po detonacji na dolnej platformie');

console.log('[OK] test-vtol-airstrike: rzutowanie z powietrza na kolizje, 0 wybuchow nad przepascia, dwufazowy lot kaskadowy, limit dymu <=160 i rygor GPU zaliczone.');
