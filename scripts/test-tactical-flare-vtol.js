// =========================================================================
// TEST-TACTICAL-FLARE-VTOL.JS
// Weryfikuje:
// 1. Trzymanie, anulowanie (bez utraty killstreaka) i rzut flary #2 NALOT / #3 DZIALKO
// 2. Ladowanie flary na poligonie ARENA_1 (a1_torn_lower pod a1_torn_upper),
//    uruchomienie #2 NALOT z 0 trafien w gorna skale oraz zwrot w przepasci bez straty ladunku
// 3. Strefa ognia #3 DZIALKO VTOL zakotwiczona do flary (patrolY pod dolna wyspe,
//    namierzanie celow w strefie flary, ignorowanie wrogow daleko poza strefa)
// 4. Pelne usuniecie starego celownika mortarTargeting oraz twardy rygor GPU
// =========================================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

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
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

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
    textBaseline: 'middle',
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
    setTransform() {},
    resetTransform() {},
    clearRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    arc() {},
    ellipse() {},
    rect() {},
    roundRect() {},
    fillRect() {},
    strokeRect() {},
    fillText() {},
    strokeText() {},
    measureText: (t) => ({ width: String(t || '').length * 6 }),
    setLineDash() {},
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

const mockCanvas = {
  width: 1113,
  height: 513,
  clientWidth: 1113,
  clientHeight: 513,
  style: {},
  addEventListener: () => {},
  removeEventListener: () => {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 1113, height: 513 }),
  getContext: () => makeGpuSpyCtx().ctx
};

globalThis.document = {
  createElement: () => ({ ...mockCanvas, getContext: () => makeGpuSpyCtx().ctx }),
  getElementById: (id) => (id === 'game' ? mockCanvas : null),
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  removeEventListener: () => {},
  activeElement: null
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
const { switchArena, ARENA_PLATFORMS } = await import('../js/obstacles.js');
const {
  ARENA_1_MOUNTAINS,
  resetArena1,
  updateArena1
} = await import('../js/arenas/arena1/state.js');
const { arena1AirshipState } = await import('../js/arenas/arena1/airship.js');
const {
  arena1AirshipCombatState,
  drawArena1AirshipCombatWorld,
  resolveArena1AirstrikeSurfaceY,
  VTOL_GUNSHIP_FLARE_ZONE
} = await import('../js/arenas/arena1/airshipCombat.js');
const { getPolygonVerticalSpanAtX } = await import('../js/obstacles/polygonCollision.js');
const { player } = await import('../js/player/state.js');
const {
  prepareTacticalFlareThrow,
  releaseTacticalFlareThrow,
  updatePlayerThrow
} = await import('../js/player/actions.js');
const { resetCharacterPoseToStanding } = await import('../js/player/spawnGrounder.js');
const { equipPocket1Slot } = await import('../js/loadout/logic.js');
const {
  killstreakState,
  initKillstreaks,
  activateKillstreak,
  equipVtolGunshipFlare,
  resetKillstreak,
  updateKillstreaks,
  activeMortarStrikes,
  activeTacticalFlares,
  tacticalFlareState,
  TACTICAL_FLARE_CONFIG,
  isPlayerHoldingFlare,
  spawnTacticalFlare,
  drawTacticalFlaresWorld,
  drawTacticalFlareTrajectory,
  drawHandheldTacticalFlare,
  resetTacticalFlares
} = await import('../js/killstreaks/index.js');
const killstreakExports = await import('../js/killstreaks/index.js');

const DT = 1 / 60;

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

// =========================================================================
// TEST 1: Trzymanie, anulowanie (bez utraty) i rzut flary
// =========================================================================
console.log('--- TEST 1: Wyjecie flary w dlon, anulowanie bez straty ladunku oraz rzut balistyczny ---');
{
  switchArena('ARENA_1', player, []);
  resetArena1();
  initKillstreaks();
  resetCharacterPoseToStanding(player);

  player.isDead = false;
  player.x = 1200;
  player.y = 1400;
  player.vx = 0;
  player.vy = 0;
  player.grenadeCooldown = 0;
  player.loadout = {
    pocket1: { slots: ['AK47', 'GLOCK', 'KNIFE'], activeSlotIndex: 0 },
    pocket2: { throwables: ['GRENADE'], activeThrowableIndex: 0 }
  };

  killstreakState.availableStreaks = ['MORTAR_STRIKE'];
  killstreakState.vtolGunshipReady = 1;

  // Aktywacja #2 NALOT wyjmuje flare w dlon bez zabierania ladunku i bez starego trybu kamery
  const okMortar = activateKillstreak('MORTAR_STRIKE');
  assert.strictEqual(okMortar, true, 'activateKillstreak(MORTAR_STRIKE) powinno wlozyc flare do dloni');
  assert.strictEqual(player.holdingFlareType, 'MORTAR_STRIKE');
  assert.strictEqual(isPlayerHoldingFlare(player), true);
  assert.strictEqual(killstreakState.availableStreaks.includes('MORTAR_STRIKE'), true, 'Wyjecie flary nie moze jeszcze zuzywac killstreaka');
  assert.strictEqual('mortarTargeting' in killstreakState, false, 'killstreakState nie moze juz posiadac pola mortarTargeting');

  // Ponowne klikniecie anuluje bez utraty nagrody
  const toggleOff = activateKillstreak('MORTAR_STRIKE');
  assert.strictEqual(toggleOff, false);
  assert.strictEqual(player.holdingFlareType, null);
  assert.strictEqual(killstreakState.availableStreaks.includes('MORTAR_STRIKE'), true);

  // Zmiana broni bezpiecznie odklada flare
  assert.strictEqual(activateKillstreak('MORTAR_STRIKE'), true);
  equipPocket1Slot(player, 1);
  assert.strictEqual(player.holdingFlareType, null, 'Zmiana kieszeni broni musi bezpiecznie odlozyc flare');
  assert.strictEqual(killstreakState.availableStreaks.includes('MORTAR_STRIKE'), true, 'Zmiana broni nie moze zabierac #2 NALOT');

  // Smierc przed rzutem czysci flare bez utraty nagrody
  assert.strictEqual(equipVtolGunshipFlare(), true);
  assert.strictEqual(player.holdingFlareType, 'GUNSHIP_SUPPORT');
  resetKillstreak();
  assert.strictEqual(player.holdingFlareType, null, 'Smierc przed rzutem musi schowac flare');
  assert.strictEqual(killstreakState.vtolGunshipReady, 1, 'Smierc przed rzutem nie moze zabierac ladunku #3 DZIALKO');

  // Celowanie + rzut flary przez prepareTacticalFlareThrow -> releaseTacticalFlareThrow -> updatePlayerThrow
  assert.strictEqual(activateKillstreak('MORTAR_STRIKE'), true);
  assert.strictEqual(prepareTacticalFlareThrow(player, player.x + 220, player.y - 40, 1.0), true);
  assert.strictEqual(player.throwAnim.active, true);
  assert.strictEqual(player.throwAnim.aiming, true);
  assert.strictEqual(player.throwAnim.throwType, 'FLARE_MORTAR');

  assert.strictEqual(releaseTacticalFlareThrow(player, player.x + 240, player.y - 50, 1.0), true);
  assert.strictEqual(player.holdingFlareType, null);
  assert.ok(player._flareThrowBlockFrames > 0, 'Po rzucie flary musi byc aktywna blokada przypadkowego strzalu');
  assert.strictEqual(player.throwAnim.aiming, false);
  assert.strictEqual(player.throwAnim.phase, 'THROW');

  for (let f = 0; f < 6; f++) {
    updatePlayerThrow(player);
  }
  assert.strictEqual(activeTacticalFlares.length, 1, 'updatePlayerThrow musi zespawnowac fizyczna flare w locie');
  assert.strictEqual(activeTacticalFlares[0].state, 'FLYING');
  assert.ok(Math.hypot(activeTacticalFlares[0].vx, activeTacticalFlares[0].vy) > 5, 'Rzucona flara musi miec predkosc balistyczna');
  assert.strictEqual(player.grenadeCooldown, 0, 'Rzut flary nie moze nakladac cooldownu granatu');
}

// =========================================================================
// TEST 2: Ladowanie flary na poligonie a1_torn_lower, ochrona gornej skaly + zwrot przy przepasci
// =========================================================================
console.log('--- TEST 2: Ladowanie na poligonie a1_torn_lower (0 trafien w gorna polke) + zwrot przy przepasci ---');
{
  switchArena('ARENA_1', player, []);
  resetArena1();
  initKillstreaks();
  resetTacticalFlares();

  const testX = 2850;
  const upperMtn = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_torn_upper');
  const lowerMtn = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_torn_lower');
  assert.ok(upperMtn && lowerMtn, 'Wymagane poligony a1_torn_upper i a1_torn_lower');

  const upperSurfY = getPolyTopYAtX(upperMtn.polygon, testX);
  const lowerSpan = getPolygonVerticalSpanAtX(lowerMtn.polygon, testX);
  const lowerSurfY = resolveArena1AirstrikeSurfaceY(testX, lowerSpan.minY);

  const owner = { id: 'p_owner', team: 'CYAN', x: 2600, y: lowerSurfY - 70, w: 24, h: 70, vx: 0, vy: 0, isDead: false };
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

  killstreakState.availableStreaks = ['MORTAR_STRIKE'];
  const droppedFlare = spawnTacticalFlare(
    owner,
    'MORTAR_STRIKE',
    testX,
    lowerSurfY - 120,
    0.55,
    testX - 40,
    lowerSurfY - 140
  );
  assert.strictEqual(droppedFlare.state, 'FLYING');

  for (let f = 0; f < 160 && droppedFlare.state !== 'BURNING'; f++) {
    updateKillstreaks(DT, owner, combatants);
    updateArena1(DT, combatants);
  }
  assert.strictEqual(droppedFlare.state, 'BURNING', 'Flara rzucona nad a1_torn_lower musi wyladowac na poligonie i zapalic sie');
  assert.ok(Math.abs((droppedFlare.y + droppedFlare.radius) - lowerSurfY) <= 45, `Flara musi usiasc na dolnej polce (~${lowerSurfY.toFixed(1)}), a jest ${(droppedFlare.y + droppedFlare.radius).toFixed(1)}`);
  assert.strictEqual(killstreakState.availableStreaks.includes('MORTAR_STRIKE'), false, 'Zaplon flary musi zuzyc 1 ladunek MORTAR_STRIKE');
  assert.strictEqual(arena1AirshipCombatState.strike.active, true, 'Zapalona flara musi uruchomic #2 NALOT VTOL');
  assert.strictEqual(arena1AirshipCombatState.strike.fromFlare, true, 'Nalot z flary musi miec flagge fromFlare=true');
  assert.ok(Math.abs(arena1AirshipCombatState.strike.targetY - lowerSurfY) <= 30, 'Nalot musi celowac w dolna polke');

  for (let f = 0; f < 240; f++) {
    updateKillstreaks(DT, owner, combatants);
    updateArena1(DT, combatants);
  }
  assert.strictEqual(upperEnemy.hp, 100, 'Wrog na gornej skale a1_torn_upper musi otrzymac 0 obrazen');
  assert.ok(lowerEnemy.hp < 100 || lowerEnemy.isDead, 'Wrog na dolnej polce przy flarze musi zostac trafiony nalotem');

  // Test przepasci: rzut w otwarta przepasc nie wywoluje nalotu i nie zabiera ladunku
  resetTacticalFlares();
  resetArena1();
  killstreakState.availableStreaks = ['MORTAR_STRIKE'];
  killstreakState.vtolGunshipReady = 1;
  const abyssFlare = spawnTacticalFlare(owner, 'MORTAR_STRIKE', 2000, 3950, 1.0, 2000, 3450);
  let sawAbyssNotice = false;
  for (let f = 0; f < 200; f++) {
    updateKillstreaks(DT, owner, [owner]);
    updateArena1(DT, [owner]);
    if (killstreakState.recentNotification?.text?.includes('PRZEPASCI')) {
      sawAbyssNotice = true;
    }
  }
  assert.strictEqual(activeTacticalFlares.includes(abyssFlare), false, 'Flara w przepasci musi zniknac');
  assert.strictEqual(arena1AirshipCombatState.strike.active, false, 'Flara w przepasci nie moze wywolac nalotu');
  assert.strictEqual(killstreakState.availableStreaks.includes('MORTAR_STRIKE'), true, 'Flara w przepasci NIE moze zabrac ladunku #2 NALOT');
  assert.strictEqual(sawAbyssNotice, true, 'Powinien wyswietlic sie komunikat o flarze w przepasci');

  // Rzut flary #3 DZIALKO w przepasc rowniez nie zabiera ladunku
  const abyssGunFlare = spawnTacticalFlare(owner, 'GUNSHIP_SUPPORT', 2000, 3950, 1.0, 2000, 3450);
  for (let f = 0; f < 200; f++) {
    updateKillstreaks(DT, owner, [owner]);
    updateArena1(DT, [owner]);
  }
  assert.strictEqual(activeTacticalFlares.includes(abyssGunFlare), false);
  assert.strictEqual(arena1AirshipCombatState.gunship.active, false);
  assert.strictEqual(killstreakState.vtolGunshipReady, 1, 'Flara #3 DZIALKO w przepasci NIE moze zabrac ladunku');

  // Test ladowania flary na ARENA_2 z ochrona nizszej polki
  switchArena('ARENA_2', player, []);
  initKillstreaks();
  resetTacticalFlares();
  ARENA_PLATFORMS.push(
    { id: 't_upper_a2', x: 1100, y: 760, w: 260, h: 20, solid: true, isPlatform: true, intact: true },
    { id: 't_lower_a2', x: 1100, y: 1080, w: 260, h: 20, solid: true, isPlatform: true, intact: true }
  );
  killstreakState.availableStreaks = ['MORTAR_STRIKE'];
  const a2Flare = spawnTacticalFlare(owner, 'MORTAR_STRIKE', 1230, 1080, 0.45, 1180, 960);
  for (let f = 0; f < 160 && a2Flare.state !== 'BURNING'; f++) {
    updateKillstreaks(DT, owner, [owner]);
  }
  assert.strictEqual(a2Flare.state, 'BURNING', 'Flara na ARENA_2 powinna wyladowac na dolnej polce');
  assert.ok(Math.abs((a2Flare.y + a2Flare.radius) - 1080) <= 6, `Flara ARENA_2 powinna zatrzymac sie na y=1080, jest ${a2Flare.y + a2Flare.radius}`);
  assert.strictEqual(activeMortarStrikes.length, 1);
  assert.ok(Math.abs((activeMortarStrikes[0].targetY ?? 0) - 1080) <= 25, 'Nalot na ARENA_2 ma celowac w dolna polke (1080)');
}

// =========================================================================
// TEST 3: Strefa ognia #3 DZIALKO VTOL przy flarze na dolnej wyspie ARENA_1
// =========================================================================
console.log('--- TEST 3: Strefa ognia #3 DZIALKO VTOL przy flarze (dolna wyspa, patrol, ignorowanie dalekiego wroga) ---');
{
  switchArena('ARENA_1', player, []);
  resetArena1();
  initKillstreaks();
  resetTacticalFlares();

  // Dolna wyspa ARENA_1 (a1_lower_roots w otwartym korytarzu x=1660, wysokie Y ~ 2950)
  const lowerRootMtn = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_lower_roots');
  assert.ok(lowerRootMtn, 'Wymagana dolna wyspa a1_lower_roots ARENA_1');
  const flareTargetX = 1660;
  const rootSpan = getPolygonVerticalSpanAtX(lowerRootMtn.polygon, flareTargetX);
  const flareSurfY = rootSpan.minY;

  const owner = { id: 'p_vtol_owner', team: 'CYAN', x: 560, y: 1200, w: 24, h: 70, vx: 0, vy: 0, isDead: false };
  const nearEnemy = {
    id: 'near_enemy',
    team: 'ORANGE',
    x: flareTargetX + 90,
    y: flareSurfY - 70,
    w: 28,
    h: 70,
    hp: 100,
    maxHp: 100,
    vx: 0,
    vy: 0,
    isDead: false,
    spawnProtectionTimer: 0,
    die() { this.isDead = true; }
  };
  const farEnemy = {
    id: 'far_enemy',
    team: 'ORANGE',
    x: 3450,
    y: 1120,
    w: 28,
    h: 70,
    hp: 100,
    maxHp: 100,
    vx: 0,
    vy: 0,
    isDead: false,
    spawnProtectionTimer: 0,
    die() { this.isDead = true; }
  };

  killstreakState.vtolGunshipReady = 1;
  const gunFlare = spawnTacticalFlare(
    owner,
    'GUNSHIP_SUPPORT',
    flareTargetX,
    flareSurfY - 40,
    0.45,
    flareTargetX - 35,
    flareSurfY - 120
  );

  for (let f = 0; f < 160 && gunFlare.state !== 'BURNING'; f++) {
    updateKillstreaks(DT, owner, [owner, nearEnemy, farEnemy]);
    updateArena1(DT, [owner, nearEnemy, farEnemy]);
  }

  assert.strictEqual(gunFlare.state, 'BURNING', 'Flara #3 DZIALKO musi zapalic sie na dolnej wyspie');
  assert.strictEqual(killstreakState.vtolGunshipReady, 0, 'Zaplon flary #3 DZIALKO musi zuzyc 1 ladunek');
  assert.strictEqual(arena1AirshipCombatState.gunship.active, true, 'Zaplon flary #3 DZIALKO musi aktywowac gunshipa');
  assert.strictEqual(arena1AirshipCombatState.gunship.flareAnchored, true, 'Gunship musi byc zakotwiczony do flary');

  const expectedPatrolY = Math.max(
    VTOL_GUNSHIP_FLARE_ZONE.minPatrolY,
    Math.min(VTOL_GUNSHIP_FLARE_ZONE.maxPatrolY, gunFlare.y - VTOL_GUNSHIP_FLARE_ZONE.altOffsetY)
  );
  assert.ok(
    Math.abs(arena1AirshipCombatState.gunship.holdY - expectedPatrolY) <= 50,
    `holdY (${arena1AirshipCombatState.gunship.holdY.toFixed(1)}) musi zejsc pod dolna wyspe (~${expectedPatrolY.toFixed(1)})`
  );

  for (let f = 0; f < 1200; f++) {
    updateKillstreaks(DT, owner, [owner, nearEnemy, farEnemy]);
    updateArena1(DT, [owner, nearEnemy, farEnemy]);
  }

  assert.ok(
    Math.abs(arena1AirshipState.x - flareTargetX) <= VTOL_GUNSHIP_FLARE_ZONE.patrolHalfWidth + 140,
    `VTOL musi utrzymywac sektor wokol flary (${flareTargetX}), aktualnie x=${arena1AirshipState.x.toFixed(1)}`
  );
  assert.ok(
    arena1AirshipState.y > 2200,
    `VTOL musi fizycznie zejsc nisko dla dolnej wyspy (y=${arena1AirshipState.y.toFixed(1)})`
  );
  assert.ok(
    nearEnemy.hp < 100 || nearEnemy.isDead,
    'Wrog w strefie flary musi zostac ostrzelany przez dzialko VTOL'
  );
  assert.strictEqual(farEnemy.hp, 100, 'Wrog daleko poza strefa flary musi pozostac nietkniety (hp=100)');
}

// =========================================================================
// TEST 4: Brak starego celownika mortarTargeting i twardy rygor GPU
// =========================================================================
console.log('--- TEST 4: Brak starego celownika mortarTargeting + twardy rygor GPU (0 clip/grad/shadow/filter/gCO, FIFO<=72) ---');
{
  const forbiddenExports = [
    'beginMortarCrosshairDrag',
    'moveMortarCrosshairDrag',
    'endMortarCrosshairDrag',
    'confirmMortarStrikeTarget',
    'cancelMortarStrikeTargeting'
  ];
  for (const name of forbiddenExports) {
    assert.strictEqual(name in killstreakExports, false, `Usuniety symbol ${name} nie moze byc eksportowany`);
  }

  const camSource = fs.readFileSync(path.join(rootDir, 'js/camera.js'), 'utf8');
  assert.strictEqual(camSource.includes('mortarTargeting'), false, 'js/camera.js nie moze zawierac mortarTargeting');

  // Test FIFO limitu klebow dymu (<= 72)
  switchArena('ARENA_1', player, []);
  resetTacticalFlares();
  const owner = { id: 'gpu_owner', team: 'CYAN', x: 1800, y: 1400, w: 24, h: 70, vx: 0, vy: 0, isDead: false };
  for (let i = 0; i < 6; i++) {
    const f = spawnTacticalFlare(owner, i % 2 === 0 ? 'MORTAR_STRIKE' : 'GUNSHIP_SUPPORT', 1800, 1400, 0.5, 1800, 1360, { fromDev: true });
    f.state = 'BURNING';
    f.burnTimer = 10;
  }
  for (let f = 0; f < 120; f++) {
    updateKillstreaks(DT, owner, [owner]);
  }
  assert.ok(
    tacticalFlareState.smokePuffs.length <= TACTICAL_FLARE_CONFIG.maxSmokePuffs,
    `Liczba klebow dymu przekroczyla limit FIFO ${TACTICAL_FLARE_CONFIG.maxSmokePuffs}: ${tacticalFlareState.smokePuffs.length}`
  );

  const gpuSpy = makeGpuSpyCtx();
  drawHandheldTacticalFlare(gpuSpy.ctx, 120, 120, 1.0, 1, 'MORTAR_STRIKE');
  drawHandheldTacticalFlare(gpuSpy.ctx, 140, 120, 1.0, -1, 'GUNSHIP_SUPPORT');
  drawTacticalFlareTrajectory(gpuSpy.ctx, owner, 2100, 1350, 1.0, 'MORTAR_STRIKE');
  drawTacticalFlareTrajectory(gpuSpy.ctx, owner, 2100, 1350, 1.0, 'GUNSHIP_SUPPORT');
  drawTacticalFlaresWorld(gpuSpy.ctx, { x: 1200, y: 1000, zoom: 1 });
  drawArena1AirshipCombatWorld(gpuSpy.ctx);
  assertStrictGpu('TacticalFlare + VTOL Combat', gpuSpy.spy);
}

console.log('ALL TACTICAL FLARE + VTOL TESTS PASSED!');
