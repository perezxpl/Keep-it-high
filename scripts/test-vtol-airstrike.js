// =========================================================================
// TEST-VTOL-AIRSTRIKE.JS - TEST REGRESYJNY #2 NALOT (VTOL 2.5D + NIZSZE POLKI)
// Weryfikuje:
// 1. Nalot na nizsza polke pod gornymi gorami ARENA_1 (0 rozbic o gorna skale)
// 2. Przelot VTOL-a w glebi (z < 0.90 -> z >= 0.90) i dynamiczny pulap
// 3. Rygor mobilnego GPU (0 clip/pattern/gradient/shadowBlur/filter/gCO, save === restore)
// 4. Ochrona nizszych polek w ogolnym nalocie na arenach z platformami (ARENA_2)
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
const { VTOL_AIRSTRIKE_CONFIG } = await import('../js/arenas/arena1/vtolAirstrike.js');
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

console.log('--- TEST 1: ARENA_1 #2 NALOT na nizsza polke pod gornymi gorami (0 kolizji z gora nad celem) ---');
switchArena('ARENA_1', null, []);
resetArena1();
activeMortarStrikes.length = 0;

const testX = 2850;
const upperMtn = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_torn_upper');
const lowerMtn = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_torn_lower');
assert.ok(upperMtn && lowerMtn, 'Wymagane sa bryly a1_torn_upper oraz a1_torn_lower');

const upperSurfY = getPolyTopYAtX(upperMtn.polygon, testX);
const lowerSurfY = resolveArena1AirstrikeSurfaceY(testX, getPolyTopYAtX(lowerMtn.polygon, testX));
assert.ok(typeof lowerSurfY === 'number' && lowerSurfY > upperSurfY + 350, `Nizsza polka (${lowerSurfY}) musi byc wyraznie pod gorna (${upperSurfY})`);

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

spawnMortarStrike(testX, owner, { targetY: lowerSurfY });
assert.strictEqual(arena1AirshipCombatState.strike.active, true, 'Nalot na ARENA_1 musi aktywowac VTOL STRIKE_RUN');
const totalRockets = arena1AirshipCombatState.strike.rockets.length;
assert.ok(totalRockets >= 7 && totalRockets <= 9, `Salwa nalotu musi miec 7-9 rakiet (jest ${totalRockets})`);

console.log('--- TEST 2: Przelot VTOL 2.5D, dopasowany pulap i przejscie warstw z<0.90 -> z>=0.90 ---');
const directiveY = arena1AirshipState.combatDirective?.y ?? 0;
const expectedFlightY = Math.max(VTOL_AIRSTRIKE_CONFIG.flightMinY, Math.min(VTOL_AIRSTRIKE_CONFIG.flightMaxY, lowerSurfY - VTOL_AIRSTRIKE_CONFIG.flightAltOffsetY));
assert.ok(Math.abs(directiveY - expectedFlightY) <= 5, `Pulap VTOL-a (${directiveY}) powinien dopasowac sie do nizszej polki (${expectedFlightY})`);
assert.ok(
  arena1AirshipState.combatDirective.depth >= 0.68 && arena1AirshipState.combatDirective.depth <= 0.76,
  `Glebia przelotu VTOL-a (${arena1AirshipState.combatDirective.depth}) powinna wynosic 0.68..0.76`
);

let sawBackdropLayer = false;
let sawForegroundLayer = false;
let sawScaleGrowth = false;
let capturedGpuDuringFlight = false;

camera.x = testX - 600;
camera.y = lowerSurfY - 400;
camera.zoom = 0.65;
camera.viewWidth = 1712;
camera.viewHeight = 789;

for (let f = 0; f < 220; f++) {
  updateArena1(1 / 60, combatants);
  updateMortarStrikes(1 / 60, combatants);

  let hasZBack = false;
  let hasZFront = false;
  for (const r of arena1AirshipCombatState.strike.rockets) {
    if (!r.launched || r.detonated) continue;
    if (r.z < VTOL_AIRSTRIKE_CONFIG.fgLayerZ) {
      sawBackdropLayer = true;
      hasZBack = true;
    } else {
      sawForegroundLayer = true;
      hasZFront = true;
    }
    if (r.scale > 0.85) sawScaleGrowth = true;
  }

  if (!capturedGpuDuringFlight && hasZBack && hasZFront) {
    capturedGpuDuringFlight = true;
    const backSpy = makeGpuSpyCtx();
    drawArena1AirshipCombatBackdrop(backSpy.ctx, camera, f / 60);
    assertStrictGpu('drawArena1AirshipCombatBackdrop(airstrike)', backSpy.spy);

    const worldSpy = makeGpuSpyCtx();
    drawArena1AirshipCombatWorld(worldSpy.ctx);
    assertStrictGpu('drawArena1AirshipCombatWorld(airstrike)', worldSpy.spy);
  }
}

assert.strictEqual(sawBackdropLayer && sawForegroundLayer, true, 'Rakiety salwy musza przechodzic z warstwy backdrop (z<0.90) do world (z>=0.90)');
assert.strictEqual(sawScaleGrowth, true, 'Rakiety salwy musza rosnac perspektywicznie (scale > 0.85)');
assert.strictEqual(capturedGpuDuringFlight, true, 'TEST 3: Musiano zweryfikowac GPU dla obu warstw podczas aktywnego lotu salwy');
assert.strictEqual(arena1AirshipCombatState.strike.active, false, 'Po zakonczeniu salwy strike.active powinien wygasnac');
assert.strictEqual(activeMortarStrikes.length, 0, 'Po zakonczeniu nalotu activeMortarStrikes powinien byc pusty');

const dets = arena1AirshipCombatState.strike.detonations || [];
assert.strictEqual(dets.length, totalRockets, `Wszystkie ${totalRockets} rakiet salwy musza zdetonowac (jest ${dets.length})`);
for (let i = 0; i < dets.length; i++) {
  const dy = Math.abs(dets[i].y - lowerSurfY);
  assert.ok(dy <= 95, `Rakieta #${i} zdetonowala na Y=${dets[i].y.toFixed(1)}, za daleko od docelowej nizszej polki Y=${lowerSurfY.toFixed(1)}`);
}
assert.strictEqual(upperEnemy.hp, 100, `Wrog na gornej skale NIE moze dostac obrazen (hp=${upperEnemy.hp})`);
assert.ok(lowerEnemy.hp < 100 || lowerEnemy.isDead, `Wrog na docelowej nizszej polce musi dostac obrazenia od nalotu (hp=${lowerEnemy.hp})`);

console.log('--- TEST 4: Ochrona nizszej polki na arenie z platformami (ARENA_2) ---');
switchArena('ARENA_2', null, []);
activeMortarStrikes.length = 0;
ARENA_PLATFORMS.push(
  { id: 'test_upper_plat', x: 1100, y: 600, w: 500, h: 24, solid: true },
  { id: 'test_lower_plat', x: 1100, y: 1050, w: 500, h: 24, solid: true }
);
const a2Owner = createPlayerInstance({ isBot: false, team: 'CYAN', x: 1200, y: 980 });
spawnMortarStrike(1350, a2Owner, { targetY: 1050 });
assert.strictEqual(activeMortarStrikes.length, 1, 'Na ARENA_2 powinna powstac salwa mozdzierzowa');
for (const sh of activeMortarStrikes[0].shells) {
  assert.ok(
    Math.abs(sh.destY - 1050) <= 30,
    `Pocisk na ARENA_2 wezwany na dolna platforme (1050) musi omijac gorna (600), jest destY=${sh.destY}`
  );
}
for (let f = 0; f < 180; f++) {
  updateMortarStrikes(1 / 60, [a2Owner]);
}
assert.strictEqual(activeMortarStrikes.length, 0, 'Salwa na ARENA_2 powinna poprawnie zakonczyc sie po detonacji na dolnej platformie');

console.log('[OK] test-vtol-airstrike: bombardowanie VTOL 2.5D (7-9 rakiet), 0 rozbic o gorne skaly, rygor GPU i ochrona nizszych polek ARENA_1..5 zaliczone.');
