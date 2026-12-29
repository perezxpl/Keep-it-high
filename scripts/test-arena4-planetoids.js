// =========================================================================
// SCRIPTS/TEST-ARENA4-PLANETOIDS.JS
// Kompleksowy pakiet testow regresyjnych dla Areny 4 (SEKTOR 04 // PAS ORBITALNY):
// 1. 3 unikalne planetoidy (ODLAMEK, KOPALNIA, BASTION), kanaly, dziala i 3 strumienie
// 2. Spawny TDM/FFA, bazy CTF, beczki, pickupy i strefa smierci prozni
// 3. NavGraph przy angle===0: 1 spojna skladowa (100%), sciezki CTF Blue <-> Red
// 4. Fizyka obrotu: in-place bez alokacji (0 NaN), zsuwanie postaci i beczki,
//    impuls ratunkowy bota, przypiecie operatora, strumienie przelotowe
// 5. Killstreak ORBITAL_TURRET (prog 5), ograniczenie kata +/-maxArc, strzaly
//    z flaga killedByKillstreak=true, zgon/odpiecie + auto-poziomowanie do 0 deg
// 6. Audyt renderera Canvas2D: 0 NaN, 0 shadowBlur>0, 0 gradientow, 0 ctx.filter
// ZERO EMOJIS.
// =========================================================================

import assert from 'node:assert/strict';

function makeMockElement(id = '') {
  const classes = new Set();
  return {
    id, tagName: 'DIV', style: {}, dataset: {}, value: '', textContent: '', disabled: false, children: [],
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      toggle: (c, f) => {
        if (f === undefined) {
          if (classes.has(c)) { classes.delete(c); return false; }
          classes.add(c); return true;
        }
        if (f) classes.add(c); else classes.delete(c);
        return !!f;
      },
      contains: (c) => classes.has(c)
    },
    appendChild: () => {},
    addEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    getContext: () => null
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
  globalThis.Image = class MockImage {
    constructor() { this.complete = true; this.naturalWidth = 512; this.naturalHeight = 288; this._src = ''; }
    set src(v) { this._src = String(v || ''); }
    get src() { return this._src; }
  };
  globalThis.document = {
    createElement: (tag) => makeMockElement(tag),
    getElementById: (id) => makeMockElement(id),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };
}

setupEnv();

await import('../js/config.js');
await import('../js/world.js');
const { switchArena, ARENA_PLATFORMS } = await import('../js/obstacles.js');
const { getActiveArena } = await import('../js/arenas/index.js');
const {
  ARENA_4_CONFIG,
  ARENA_4_PLATFORMS,
  ARENA_4_CTF_BASES,
  ARENA_4_BARREL_SPAWNS,
  ARENA_4_PICKUP_SPAWNS,
  ARENA_4_PLANETOID_DEFS,
  ARENA_4_JUMP_STREAMS,
  ARENA_4_WORLD_W,
  ARENA_4_WORLD_H,
  ARENA_4_ABYSS_DEATH_Y,
  planetoidStates,
  getPlanetoidStateById,
  orbitalControlState,
  orbitalProjectiles,
  orbitalBeams,
  clampAngleToPlanetoidTurretArc,
  activateOrbitalTurretAtTerminal,
  deactivateOrbitalTurret,
  feedOrbitalInput,
  drawArena4Background,
  drawArena4Foreground,
  updateArena4,
  resetArena4
} = await import('../js/arenas/arena4/index.js');
const { ARENA_BARREL_SPAWNS, hazardsState } = await import('../js/hazards/state.js');
const { measureCeilingClearance, FIRE_MAX_CEILING_PROBE } = await import('../js/hazards/fireSurface.js');
const { pointInPolygon, getPolygonEdgeOutwardNormal } = await import('../js/obstacles/polygonCollision.js');
const { player } = await import('../js/player.js');
const {
  killstreakState,
  initKillstreaks,
  registerKillstreakKill,
  activateOrbitalTurret,
  isArena4ActiveForKillstreaks
} = await import('../js/killstreaks/index.js');
const { isOrbitalControlActive } = await import('../js/killstreaks/arenaSpecialBridge.js');
const { processOrbitalControlFrame } = await import('../js/input/orbitalControlAdapter.js');
const { getCameraOverride } = await import('../js/cameraOverride.js');
const {
  buildArenaNavGraph,
  findNearestNavNode,
  findNavPath,
  getNavGraphStats
} = await import('../js/botNavGraph.js');
const { CTF_ARENA_BASES, normalizeCtfArenaKey } = await import('../js/ctf/state.js');

function getPolygonSignedArea2(poly) {
  let area2 = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    area2 += (b.x - a.x) * (b.y + a.y);
  }
  return area2;
}

function sampleTopSurfaceAtX(plat, x) {
  const pts = plat.surfacePoints;
  if (!Array.isArray(pts) || pts.length < 2) return null;
  const a = pts[0];
  const b = pts[pts.length - 1];
  if (x < Math.min(a.x, b.x) - 1 || x > Math.max(a.x, b.x) + 1) return null;
  const dx = b.x - a.x;
  if (Math.abs(dx) < 1e-5) return a.y;
  const t = Math.max(0, Math.min(1, (x - a.x) / dx));
  return a.y + t * (b.y - a.y);
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`[PASS] ${name}`);
}

// 1. 3 unikalne planetoidy, rozne rozmiary, rozne bronie, niskie kanaly (<136px) i 3 strumienie
test('1. 3 unique planetoids (ODLAMEK, KOPALNIA, BASTION), distinct turrets, low L-channel (<136px), 3 jump-streams', () => {
  resetArena4();
  assert.equal(ARENA_4_PLANETOID_DEFS.length, 3, 'Expected exactly 3 planetoids');
  assert.equal(ARENA_4_JUMP_STREAMS.length, 3, 'Expected exactly 3 directional jump-streams');

  const ids = ARENA_4_PLANETOID_DEFS.map((d) => d.id);
  assert.deepEqual(ids, ['ODLAMEK', 'KOPALNIA', 'BASTION']);

  // Rozne promienie (Odlamek < Kopalnia < Bastion) i rozne typy dzial
  assert.ok(ARENA_4_PLANETOID_DEFS[0].radius < ARENA_4_PLANETOID_DEFS[1].radius);
  assert.ok(ARENA_4_PLANETOID_DEFS[1].radius < ARENA_4_PLANETOID_DEFS[2].radius);
  const turretTypes = new Set(ARENA_4_PLANETOID_DEFS.map((d) => d.turret.type));
  assert.equal(turretTypes.size, 3, 'Each planetoid must have a distinct turret weapon');

  // Układ trojkata: 2 po lewej pietrowo, 1 wieksza po prawej
  assert.ok(ARENA_4_PLANETOID_DEFS[0].cy < ARENA_4_PLANETOID_DEFS[1].cy - 400, 'ODLAMEK above KOPALNIA');
  assert.ok(ARENA_4_PLANETOID_DEFS[2].cx > ARENA_4_PLANETOID_DEFS[0].cx + 1200, 'BASTION on right side');
  assert.ok(ARENA_4_PLANETOID_DEFS[2].cx > ARENA_4_PLANETOID_DEFS[1].cx + 1000, 'BASTION right of KOPALNIA');

  // Wszystkie wielokaty musza miec poprawne nawijanie CW (area2 < 0) oraz walkable gorna krawedz
  const closedPolys = ARENA_4_PLATFORMS.filter((p) => p.isClosedPolygon);
  assert.ok(closedPolys.length >= 11, `Expected >= 11 closed polygons, got ${closedPolys.length}`);
  for (const p of closedPolys) {
    const area2 = getPolygonSignedArea2(p.polygon);
    assert.ok(area2 < 0, `${p.id} must have CW winding (area2 < 0), got ${area2}`);
    const edgeNorm = getPolygonEdgeOutwardNormal(p.polygon, 0, 1);
    assert.ok(edgeNorm && edgeNorm.ny < -0.62, `${p.id} edge 0 must be walkable (ny=${edgeNorm?.ny})`);
  }

  // Kanal serwisowy L w KOPALNI musi miec przeswit < FIRE_MAX_CEILING_PROBE (136 px) pod splaszczanie ognia!
  const mineClearance = measureCeilingClearance(1280, 1292, ARENA_4_WORLD_H, ARENA_4_PLATFORMS, null, null, FIRE_MAX_CEILING_PROBE);
  assert.ok(mineClearance < FIRE_MAX_CEILING_PROBE && mineClearance >= 96, `KOPALNIA L-channel clearance expected in [96..135], got ${mineClearance}`);
});

// 2. Spawny, bazy CTF, beczki, pickupy i strefa smierci prozni
test('2. Spawns (6 CYAN + 6 ORANGE), CTF bases, barrels, pickups are collision-free and void kills fallen players', () => {
  resetArena4();
  assert.equal(ARENA_4_CONFIG.spawns.length, 12, 'Expected 12 spawns');
  const cyanSpawns = ARENA_4_CONFIG.spawns.filter((s) => s.team === 'CYAN');
  const orangeSpawns = ARENA_4_CONFIG.spawns.filter((s) => s.team === 'ORANGE');
  assert.equal(cyanSpawns.length, 6, 'Expected 6 CYAN spawns');
  assert.equal(orangeSpawns.length, 6, 'Expected 6 ORANGE spawns');

  const closedPolys = ARENA_4_PLATFORMS.filter((p) => p.isClosedPolygon);
  const walls = ARENA_4_PLATFORMS.filter((p) => p.isWall);

  function assertPointClear(label, cx, feetY, bodyH = 68) {
    assert.ok(cx > 80 && cx < ARENA_4_WORLD_W - 80, `${label} x=${cx} too close to boundary`);
    assert.ok(feetY < ARENA_4_ABYSS_DEATH_Y - 20, `${label} feetY=${feetY} in abyss`);
    for (const w of walls) {
      assert.ok(!(cx >= w.x && cx <= w.x + w.w), `${label} inside wall ${w.id}`);
    }
    const probesY = [feetY - 8, feetY - bodyH * 0.5, feetY - bodyH + 4];
    for (const py of probesY) {
      for (const poly of closedPolys) {
        assert.equal(pointInPolygon(cx, py, poly.polygon), false, `${label} (${cx},${py}) penetrates ${poly.id}`);
      }
    }
    let nearestDist = Infinity;
    for (const p of ARENA_4_PLATFORMS) {
      if (p.isWall) continue;
      const sy = sampleTopSurfaceAtX(p, cx);
      if (sy !== null) {
        const d = Math.abs(sy - feetY);
        if (d < nearestDist) nearestDist = d;
      }
    }
    assert.ok(nearestDist <= 4, `${label} not grounded on walkable surface (nearestDist=${nearestDist.toFixed(1)}px)`);
  }

  for (let i = 0; i < ARENA_4_CONFIG.spawns.length; i++) {
    const sp = ARENA_4_CONFIG.spawns[i];
    assertPointClear(`spawn[${i}]`, sp.x, sp.y + 72, 68);
  }

  assertPointClear('ctf_blue', ARENA_4_CTF_BASES.blue.x, ARENA_4_CTF_BASES.blue.y, 64);
  assertPointClear('ctf_red', ARENA_4_CTF_BASES.red.x, ARENA_4_CTF_BASES.red.y, 64);
  assert.deepEqual(CTF_ARENA_BASES.ARENA_4.blue, ARENA_4_CTF_BASES.blue);
  assert.deepEqual(CTF_ARENA_BASES.ARENA_4.red, ARENA_4_CTF_BASES.red);
  assert.equal(normalizeCtfArenaKey('PAS_ORBITALNY'), 'ARENA_4');
  assert.equal(normalizeCtfArenaKey('ORBITAL_BELT'), 'ARENA_4');

  assert.ok(ARENA_4_BARREL_SPAWNS.length >= 6);
  assert.equal(ARENA_BARREL_SPAWNS['arena-4'].length, ARENA_4_BARREL_SPAWNS.length);
  for (const b of ARENA_4_BARREL_SPAWNS) {
    assertPointClear(b.id, b.x + 13, b.y + 38, 36);
  }

  assert.ok(ARENA_4_PICKUP_SPAWNS.length >= 6);
  for (const pk of ARENA_4_PICKUP_SPAWNS) {
    assertPointClear(pk.id, pk.x, pk.y, 32);
  }

  // Smierc w prozni na dole
  const fallen = { x: 1850, y: ARENA_4_ABYSS_DEATH_Y - 20, w: 24, h: 70, hp: 100, isDead: false, isBot: false };
  updateArena4(1 / 60, [fallen]);
  assert.equal(fallen.isDead, true, 'Entity below abyssDeathY must die');
});

// 3. NavGraph przy angle===0: 1 spojna skladowa, pelne sciezki CTF Blue <-> Red i ze wszystkich spawnow
test('3. NavGraph on ARENA_4 at angle===0 has 1 connected component (100%) and full CTF paths', () => {
  switchArena('ARENA_4', player);
  const arena = getActiveArena();
  assert.equal(arena.id, 'arena-4');
  assert.equal(arena.alias, 'ARENA_4_ORBITAL_BELT');
  assert.equal(isArena4ActiveForKillstreaks(), true);

  const graph = buildArenaNavGraph({
    arenaId: 'ARENA_4',
    worldMinX: 0,
    worldWidth: ARENA_4_WORLD_W,
    worldMinY: 0,
    worldHeight: ARENA_4_WORLD_H,
    killY: ARENA_4_ABYSS_DEATH_Y,
    botWidth: 26,
    botHeight: 72,
    platforms: ARENA_PLATFORMS.slice()
  });

  const stats = getNavGraphStats(graph);
  assert.ok(stats.nodeCount >= 40, `Expected >= 40 NavGraph nodes, got ${stats.nodeCount}`);
  assert.ok(stats.edgeCount >= 80, `Expected >= 80 NavGraph edges, got ${stats.edgeCount}`);
  assert.equal(stats.componentCount, 1, `Expected 1 connected NavGraph component, got ${stats.componentCount}`);
  assert.equal(stats.mainComponentPct, 100, `Expected 100% main component, got ${stats.mainComponentPct}%`);

  const pathBuf = new Int32Array(256);
  const navOpts = { canFly: true, maxFlyFuel: 144 };
  const blueNode = findNearestNavNode(graph, ARENA_4_CTF_BASES.blue.x, ARENA_4_CTF_BASES.blue.y);
  const redNode = findNearestNavNode(graph, ARENA_4_CTF_BASES.red.x, ARENA_4_CTF_BASES.red.y);
  assert.ok(blueNode >= 0 && redNode >= 0);

  const lenB2R = findNavPath(graph, ARENA_4_CTF_BASES.blue.x, ARENA_4_CTF_BASES.blue.y, ARENA_4_CTF_BASES.red.x, ARENA_4_CTF_BASES.red.y, pathBuf, pathBuf.length, navOpts);
  const lenR2B = findNavPath(graph, ARENA_4_CTF_BASES.red.x, ARENA_4_CTF_BASES.red.y, ARENA_4_CTF_BASES.blue.x, ARENA_4_CTF_BASES.blue.y, pathBuf, pathBuf.length, navOpts);
  assert.ok(lenB2R >= 2, `Missing Blue -> Red NavGraph path (len=${lenB2R})`);
  assert.ok(lenR2B >= 2, `Missing Red -> Blue NavGraph path (len=${lenR2B})`);

  for (let i = 0; i < ARENA_4_CONFIG.spawns.length; i++) {
    const sp = ARENA_4_CONFIG.spawns[i];
    const feetY = sp.y + 72;
    const toRed = findNavPath(graph, sp.x, feetY, ARENA_4_CTF_BASES.red.x, ARENA_4_CTF_BASES.red.y, pathBuf, pathBuf.length, navOpts);
    const toBlue = findNavPath(graph, sp.x, feetY, ARENA_4_CTF_BASES.blue.x, ARENA_4_CTF_BASES.blue.y, pathBuf, pathBuf.length, navOpts);
    assert.ok(toRed >= 1, `Spawn #${i} cannot reach Red Flag`);
    assert.ok(toBlue >= 1, `Spawn #${i} cannot reach Blue Flag`);
  }
});

// 4. Fizyka obrotu in-place (0 alokacji, 0 NaN), zsuwanie gracza/beczki, impuls ratunkowy bota i jump-streams
test('4. Planetoid rotation updates polygons in-place (0 alloc, 0 NaN), slides unpinned player/barrel, rescues bot, pins operator', () => {
  switchArena('ARENA_4', player);
  resetArena4();
  initKillstreaks();

  // Próg 5 zabójstw odblokowuje ORBITAL_TURRET na ARENA_4
  for (let k = 0; k < 5; k++) registerKillstreakKill();
  assert.equal(killstreakState.orbitalTurretReady, 1, '5 kills on ARENA_4 must grant 1 ORBITAL_TURRET charge');

  const mine = getPlanetoidStateById('KOPALNIA');
  const topRoof = mine.platforms.find((p) => p.id === 'a4_p2_top_roof');
  const pt0Ref = topRoof.polygon[0];
  const boundsRef = topRoof._polyBounds;
  const origX0 = pt0Ref.x;
  const origY0 = pt0Ref.y;

  // Ustawiamy operatora przy terminalu KOPALNI
  player.isDead = false;
  player.hp = 100;
  player.w = 24;
  player.h = 70;
  player.x = mine.terminalX - 12;
  player.y = mine.terminalY - 70;

  // Nieprzypiety gracz i bot na gornej powierzchni KOPALNI + beczka
  const bystander = {
    x: 1320, y: 990 - 70, w: 24, h: 70, vx: 0, vy: 0, airVx: 0,
    hp: 100, isDead: false, isBot: false, onGround: true, currentPlatform: topRoof
  };
  const rescuedBot = {
    x: 1220, y: 990 - 70, w: 26, h: 72, vx: 0, vy: 0, airVx: 0,
    hp: 100, isDead: false, isBot: true, jetFuel: 20, onGround: true, currentPlatform: topRoof
  };
  const testBarrel = {
    id: 'test_barrel', x: 1380, y: 990 - 38, w: 26, h: 38, vx: 0, vy: 0, rotVel: 0,
    onGround: true, isDead: false, _restValid: true, _restPlat: topRoof
  };
  hazardsState.barrels.length = 0;
  hazardsState.barrels.push(testBarrel);

  const okAct = activateOrbitalTurret(player);
  assert.equal(okAct, true, 'Activating ORBITAL_TURRET near terminal must succeed');
  assert.equal(killstreakState.orbitalTurretReady, 0, 'Charge must be consumed on activation');
  assert.equal(isOrbitalControlActive(player), true);
  assert.equal(getCameraOverride().active, true, 'Camera zoom override must activate during orbital control');

  // Symulujemy obrot w prawo lewym drazkiem przez 0.7 s (42 klatki)
  const combatants = [player, bystander, rescuedBot];
  for (let f = 0; f < 42; f++) {
    processOrbitalControlFrame({
      player,
      keys: { left: false, right: true },
      mouseState: { screenX: 900, screenY: 320, lmbDown: false },
      leftStick: { active: true, axisX: 1.0, axisY: 0 },
      rightStick: { active: false, axisX: 0, axisY: 0, power: 0, isShooting: false },
      gamepadState: { connected: false },
      camera: { x: 600, y: 600, zoom: 0.75 },
      isTouchDevice: true
    });
    updateArena4(1 / 60, combatants);
  }

  // Weryfikacja bezalokacyjnej rotacji w miejscu i braku NaN
  assert.equal(topRoof.polygon[0], pt0Ref, 'Polygon vertex object reference must be mutated in-place');
  assert.equal(topRoof._polyBounds, boundsRef, '_polyBounds object reference must be mutated in-place');
  assert.ok(Math.abs(mine.angle) > 0.35, `Planetoid must visibly rotate (angle=${mine.angle.toFixed(3)})`);
  assert.ok(Number.isFinite(pt0Ref.x) && Number.isFinite(pt0Ref.y));
  assert.ok(Math.hypot(pt0Ref.x - origX0, pt0Ref.y - origY0) > 40, 'Rotated vertex must move significantly');

  // Operator nadal bezpiecznie przypiety w rdzeniu
  assert.ok(Math.hypot((player.x + 12) - mine.terminalX, (player.y + 70) - mine.terminalY) < 2, 'Operator must stay pinned to core terminal');

  // Nieprzypiety gracz i beczka dostaly zsuw i beczka utracila _restValid
  assert.ok(bystander.vx > 0.5, `Unpinned player must slide on tilted rock (vx=${bystander.vx})`);
  assert.equal(testBarrel._restValid, false, 'Barrel rest cache must be invalidated on rotation');
  assert.ok(testBarrel.vx > 0.5, `Barrel must slide on tilted rock (vx=${testBarrel.vx})`);

  // Bot otrzymal impuls ratunkowy jetpackiem przy |angle| > 0.14
  assert.equal(rescuedBot.isJetpacking, true, 'Bot on tilted planetoid must fire jetpack rescue');
  assert.ok(rescuedBot.vy < -2, `Bot rescue jetpack must push upward (vy=${rescuedBot.vy})`);

  // Test strumienia przelotowego (jump-stream)
  const jumper = { x: ARENA_4_JUMP_STREAMS[0].x - 12, y: ARENA_4_JUMP_STREAMS[0].y - 35, w: 24, h: 70, vx: 0, vy: 0, onGround: true, isDead: false };
  updateArena4(1 / 60, [player, jumper]);
  assert.ok(jumper.vy < -10, `Jump-stream must launch entity upward (vy=${jumper.vy})`);
  assert.equal(jumper.onGround, false);
});

// 5. Ograniczenie kata celowania (+/-maxArc), strzaly z killedByKillstreak=true, smierc/odpiecie + auto-poziomowanie do 0 deg
test('5. Turret arc clamping (+/-32..38 deg), killedByKillstreak flag, operator death abort, and auto-leveling to 0 deg', () => {
  resetArena4();

  // Sprawdzenie przycinania kata dla wszystkich 3 planetoid (w tym po obrocie planetoidy)
  for (const ps of planetoidStates) {
    ps.angle = 0.42;
    const center = ps.def.turret.baseAngle + ps.angle;
    const maxArc = ps.def.turret.maxArcRad;

    const overPos = clampAngleToPlanetoidTurretArc(ps, center + maxArc + 1.1);
    assert.equal(overPos.wasClamped, true, `${ps.id} must clamp +overflow angle`);
    assert.ok(Math.abs(overPos.relAngle - maxArc) < 1e-6);

    const overNeg = clampAngleToPlanetoidTurretArc(ps, center - maxArc - 1.1);
    assert.equal(overNeg.wasClamped, true, `${ps.id} must clamp -overflow angle`);
    assert.ok(Math.abs(overNeg.relAngle + maxArc) < 1e-6);

    const inside = clampAngleToPlanetoidTurretArc(ps, center + maxArc * 0.4);
    assert.equal(inside.wasClamped, false, `${ps.id} must keep in-arc aim unclamped`);
  }

  // Test strzalu z BASTION Railgun (ladowanie lasera + zabojstwo z flaga killedByKillstreak = true)
  resetArena4();
  const bastion = getPlanetoidStateById('BASTION');
  const operator = {
    name: 'OP1', team: 'ORANGE', isDead: false, hp: 100, w: 24, h: 70,
    x: bastion.terminalX - 12, y: bastion.terminalY - 70
  };
  const enemy = {
    name: 'TARGET', team: 'CYAN', isDead: false, isBot: true, hp: 60, w: 24, h: 70,
    x: bastion.turretX - 420, y: bastion.turretY - 35, vx: 0, vy: 0
  };
  assert.equal(activateOrbitalTurretAtTerminal(operator, { planetoidId: 'BASTION' }), true);
  // Wyceluj w wroga na linii poziomej w lewo (w ramach +/-32 deg) i przytrzymaj ogien przez 0.6 s
  for (let f = 0; f < 40; f++) {
    feedOrbitalInput(0.5, 'WORLD', enemy.x + 12, enemy.y + 35, true);
    updateArena4(1 / 60, [operator, enemy]);
  }
  assert.equal(enemy.isDead, true, 'Railgun shot must eliminate low-HP enemy in line of fire');
  assert.equal(enemy.killedByKillstreak, true, 'Orbital turret kill MUST set killedByKillstreak = true');
  assert.ok(orbitalBeams.some((b) => b.active), 'Railgun shot must spawn visible beam');

  // Test strzalu z ODLAMEK Podwojne Dzialko (pocisk z puli + killedByKillstreak)
  deactivateOrbitalTurret('test_switch');
  resetArena4();
  const shard = getPlanetoidStateById('ODLAMEK');
  const op2 = { name: 'OP2', team: 'CYAN', isDead: false, hp: 100, w: 24, h: 70, x: shard.terminalX - 12, y: shard.terminalY - 70 };
  const enemy2 = { name: 'T2', team: 'ORANGE', isDead: false, isBot: true, hp: 18, w: 24, h: 70, x: shard.turretX + 190, y: shard.turretY - 25, vx: 0, vy: 0 };
  assert.equal(activateOrbitalTurretAtTerminal(op2, { planetoidId: 'ODLAMEK' }), true);
  for (let f = 0; f < 28; f++) {
    feedOrbitalInput(-0.8, 'WORLD', enemy2.x + 12, enemy2.y + 35, true);
    updateArena4(1 / 60, [op2, enemy2]);
  }
  assert.ok(orbitalProjectiles.some((p) => p.active) || enemy2.isDead, 'Autocannon must spawn projectiles or hit target');
  if (enemy2.isDead) {
    assert.equal(enemy2.killedByKillstreak, true);
  }

  // Zgon operatora natychmiast przerywa kontrole i planetoida plynnie wraca do 0 deg
  assert.ok(Math.abs(shard.angle) > 0.1, 'Shard must be tilted before operator death');
  op2.isDead = true;
  updateArena4(1 / 60, [op2]);
  assert.equal(orbitalControlState.active, false, 'Operator death must immediately terminate orbital control');
  assert.equal(getCameraOverride().active, false, 'Camera override must clear on abort');

  // Symuluj 5.5 s auto-poziomowania
  for (let f = 0; f < 330; f++) {
    updateArena4(1 / 60, []);
  }
  assert.ok(Math.abs(shard.angle) < 0.01, `Planetoid must smoothly auto-level back to 0 deg (got ${shard.angle})`);
  assert.equal(shard.angle, 0, 'Planetoid must snap cleanly to exact 0 for static NavGraph parity');
});

// 6. Audyt renderera Canvas2D: 0 NaN, 0 shadowBlur > 0, 0 gradientow, 0 ctx.filter
test('6. Cutaway Canvas2D renderer audit: 0 NaN, 0 shadowBlur > 0, 0 gradients, 0 ctx.filter', () => {
  resetArena4();
  let drawCalls = 0;
  let gradientCalls = 0;
  let nanCount = 0;
  let maxShadowBlur = 0;
  let filterUsed = false;

  function checkArgs(args) {
    for (const a of args) {
      if (typeof a === 'number' && !Number.isFinite(a)) nanCount++;
    }
  }

  let _shadowBlur = 0;
  let _filter = 'none';
  const mockCtx = {
    canvas: { width: 1280, height: 720, clientWidth: 1280, clientHeight: 720 },
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '10px monospace',
    textAlign: 'left',
    textBaseline: 'top',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    get shadowBlur() { return _shadowBlur; },
    set shadowBlur(v) { _shadowBlur = v; if (v > maxShadowBlur) maxShadowBlur = v; },
    get filter() { return _filter; },
    set filter(v) { _filter = v; if (v && v !== 'none') filterUsed = true; },
    save() {},
    restore() {},
    translate(...a) { checkArgs(a); },
    rotate(...a) { checkArgs(a); },
    scale(...a) { checkArgs(a); },
    setLineDash() {},
    beginPath() {},
    closePath() {},
    moveTo(...a) { checkArgs(a); },
    lineTo(...a) { checkArgs(a); },
    arc(...a) { checkArgs(a); },
    fill() { drawCalls++; },
    stroke() { drawCalls++; },
    fillRect(...a) { checkArgs(a); drawCalls++; },
    strokeRect(...a) { checkArgs(a); drawCalls++; },
    fillText(_t, ...a) { checkArgs(a); drawCalls++; },
    createLinearGradient() { gradientCalls++; return { addColorStop() {} }; },
    createRadialGradient() { gradientCalls++; return { addColorStop() {} }; }
  };

  // Przetestuj takze klatke z aktywna kontrola planetoidy i ladowaniem Railguna
  const bastion = getPlanetoidStateById('BASTION');
  const op = { name: 'OP', isDead: false, hp: 100, w: 24, h: 70, x: bastion.terminalX - 12, y: bastion.terminalY - 70 };
  activateOrbitalTurretAtTerminal(op, { planetoidId: 'BASTION' });
  feedOrbitalInput(0.7, 'WORLD', 1200, 700, true);
  updateArena4(1 / 60, [op]);

  const cams = [
    { x: 0, y: 0, zoom: 0.72 },
    { x: 900, y: 200, zoom: 0.80 },
    { x: 2100, y: 220, zoom: 0.75 }
  ];
  for (const cam of cams) {
    drawArena4Background(mockCtx, cam);
    drawArena4Foreground(mockCtx, cam);
  }
  deactivateOrbitalTurret('audit_done');

  assert.equal(nanCount, 0, `Detected ${nanCount} NaN arguments in Canvas2D calls`);
  assert.equal(maxShadowBlur, 0, `shadowBlur must stay 0, got ${maxShadowBlur}`);
  assert.equal(gradientCalls, 0, `Gradients forbidden in Arena 4 renderer, got ${gradientCalls}`);
  assert.equal(filterUsed, false, 'ctx.filter forbidden in Arena 4 renderer');
  assert.ok(drawCalls > 150, `Expected rich cutaway prototype draw calls, got ${drawCalls}`);
});

console.log(`\nALL ARENA 4 ORBITAL BELT PLANETOIDS TESTS PASSED (${passed}/${passed}).`);
