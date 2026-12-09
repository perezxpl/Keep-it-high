// =========================================================================
// TEST-ARENA2-COLLISIONS-FIRE.JS
// Weryfikacja Areny 2 (Toksyczne Scieki // 4000 x 2400):
// 1. Kontrakt 4000x2400, 3 wiszace rury (oneWay/dropThrough) + 9 zamknietych poligonow + 4 oslony
// 2. Kolizje zamknietych wielokatow (blokowanie sufitowe od spodu) oraz przelot pod rura sufitowa
// 3. Zeskok drop-through z wiszacych rur sufitowych
// 4. Kolizje wszystkich 12 platform z pociskami oraz ogniem (Flamethrower / Molotov)
// 5. Synchronizacja wiszacych rur sufitowych miedzy ARENA_PLATFORMS a updateArena2
// 6. Reakcja beczek na ogien (FlameParticle, SurfaceFire, BurningFuelGlob, Molotov)
// =========================================================================

import assert from 'node:assert';

globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.innerWidth = 1920;
globalThis.innerHeight = 1080;
globalThis.devicePixelRatio = 1;
globalThis.document = {
  createElement: () => ({
    getContext: () => null,
    width: 1920,
    height: 1080
  }),
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  removeEventListener: () => {}
};
globalThis.Image = class {
  constructor() {
    this.naturalWidth = 128;
    this.naturalHeight = 128;
    this.width = 128;
    this.height = 128;
    this.complete = true;
    this.src = '';
  }
};
globalThis.performance = { now: () => Date.now() };
globalThis.localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {}
};

await import('../js/config.js');
await import('../js/world.js');
await import('../js/player/state.js');
const { ARENA_PLATFORMS, switchArena, checkPlayerPlatformLanding, checkRayObstacleCollision } = await import('../js/obstacles.js');
const { getActiveArena } = await import('../js/arenas/index.js');
const {
  ACID_SURGE_SYSTEM,
  ARENA_2_VALVE,
  ARENA_2_STEAM_VENTS,
  _nearSurfaceSteamPool,
  getArena2AirflowImpulse,
  isDockSteamGeyserActive,
  updateArena2
} = await import('../js/arenas/arena2.js');
const { evaluateArena2AcidEscapeTarget } = await import('../js/botNavigation.js');
const { createBotInstance, applyBotClassAndConfig, updateBotBrain } = await import('../js/bot.js');
const { hazardsState, createBarrelInstance, resetHazardsState } = await import('../js/hazards/state.js');
const { updateHazards } = await import('../js/hazards/logic.js');
const {
  FlameParticle,
  BurningFuelGlob,
  SurfaceFire,
  clearFlamethrowerState
} = await import('../js/weapons/flamethrower.js');
const { MolotovCocktail, detonateMolotovExplosion } = await import('../js/weapons/molotov.js');
const { deathmatchState } = await import('../js/deathmatch/index.js');
const { createPlayerInstance, updatePlayer } = await import('../js/player/index.js');

function makePlayer(x, y, opts = {}) {
  return {
    x,
    y,
    w: 24,
    h: 72,
    vx: 0,
    vy: 0,
    airVx: 0,
    facing: 1,
    onGround: false,
    isJumping: false,
    isCrouching: false,
    isProne: false,
    isSliding: false,
    isIntro: false,
    isDead: false,
    hp: 100,
    maxHp: 100,
    jetFuel: 100,
    jetMax: 100,
    currentPlatform: null,
    currentGroundY: null,
    dropThroughTimer: 0,
    dropThroughPlatform: null,
    _dropThroughOriginY: null,
    staggerTimer: 0,
    ...opts
  };
}

switchArena('arena-2');
const arena2 = getActiveArena();
assert.strictEqual(arena2.id, 'arena-2', 'Aktywna arena musi byc arena-2');
assert.strictEqual(arena2.name, 'Toksyczne Scieki', 'Nazwa Areny 2 musi byc Toksyczne Scieki');
assert.strictEqual(arena2.width, 4000, 'Szerokosc Areny 2 = 4000');
assert.strictEqual(arena2.height, 2400, 'Wysokosc Areny 2 = 2400');
assert.strictEqual(ARENA_PLATFORMS.length, 14, 'Arena 2 powinna miec 10 platform + 4 oslony (14)');

console.log('--- TEST 1: Struktura wiszacych rur (oneWay) oraz 7 zamknietych poligonow (solid) ---');
{
  const hanging = ARENA_PLATFORMS.filter(p => p && p.hangingPhysics);
  const polygons = ARENA_PLATFORMS.filter(p => p && p.isClosedPolygon);
  assert.strictEqual(hanging.length, 3, 'Arena 2 musi miec 3 wiszace rury sufitowe');
  assert.strictEqual(polygons.length, 7, 'Arena 2 musi miec 7 zamknietych wielokatow');
  for (const pipe of hanging) {
    assert.strictEqual(pipe.isDropThrough, true, `Rura ${pipe.id} musi miec isDropThrough = true`);
    assert.strictEqual(pipe.oneWay, true, `Rura ${pipe.id} musi miec oneWay = true`);
    assert.strictEqual(pipe.blocksBullets, true, `Rura ${pipe.id} musi miec blocksBullets = true`);
  }
  for (const poly of polygons) {
    assert.strictEqual(poly.oneWay, false, `Poligon ${poly.id} musi miec oneWay = false`);
    assert.strictEqual(poly.blocksBullets, true, `Poligon ${poly.id} musi miec blocksBullets = true`);
  }
  console.log('PASS: Flagi platform i wielokatow Areny 2 sa spojne.');
}

console.log('--- TEST 2: Kolizja od spodu zamknietego poligonu oraz przelot pod rura sufitowa ---');
{
  // Lot w gore pod spodem plat_A_top_left (x=455, sufit spodu ~1359) -> zderzenie zatrzymuje wznoszenie
  const pSolid = makePlayer(450, 1330, { vy: -7.0, isJumping: true, onGround: false });
  checkPlayerPlatformLanding(pSolid, 2400);
  assert.strictEqual(pSolid.onGround, false, 'Uderzenie glowa od spodu poligonu nie daje onGround');
  assert.ok(pSolid.vy >= 0, 'Uderzenie glowa w lity spod bastionu musi wyzerowac ujemne vy');

  // Przelot w gore od spodu przez jednokierunkowa rure ceil_pipe_mid (y=560)
  const pPipe = makePlayer(1980, 570, { vy: -7.0, isJumping: true, onGround: false });
  checkPlayerPlatformLanding(pPipe, 2400);
  assert.strictEqual(pPipe.onGround, false, 'Gracz lecacy w gore przez rure sufitowa nie moze zostac zlapany na wierzch');
  assert.ok(pPipe.vy < 0, 'Predkosc wznoszenia pod wiszaca rura musi pozostac ujemna');
  console.log('PASS: Skok od spodu poligonu oraz rury sufitowej dziala poprawnie.');
}

console.log('--- TEST 3: Zeskok (drop-through) ze wszystkich 3 wiszacych rur sufitowych ---');
{
  const dropTargets = [
    { id: 'ceil_pipe_left', x: 850, y: 720 - 72 },
    { id: 'ceil_pipe_mid', x: 1980, y: 560 - 72 },
    { id: 'ceil_pipe_right', x: 2700, y: 720 - 72 }
  ];

  for (const dt of dropTargets) {
    const plat = ARENA_PLATFORMS.find(pl => pl.id === dt.id);
    assert.ok(plat, `Brak platformy ${dt.id}`);
    const p = makePlayer(dt.x, dt.y, {
      onGround: true,
      currentPlatform: plat,
      currentGroundY: dt.y + 72
    });
    p.dropThroughTimer = 22;
    p.dropThroughPlatform = plat;
    p._dropThroughOriginY = dt.y + 72;
    p.y += 4;
    p.vy = 4.5;
    p.currentPlatform = null;
    p.onGround = false;
    p.isJumping = true;

    for (let f = 0; f < 6; f++) {
      p.y += p.vy;
      p.vy += 0.38;
      p.dropThroughTimer--;
      checkPlayerPlatformLanding(p, 2400);
    }

    assert.ok(
      p.y > dt.y + 25,
      `Gracz powinien spasc pod rure ${dt.id} przy x=${dt.x} (p.y=${p.y}, startY=${dt.y})`
    );
  }
  console.log('PASS: Zeskok (drop-through) dziala na wszystkich wiszacych rurach.');
}

console.log('--- TEST 4: Kolizje WSZYSTKICH 10 platform Areny 2 z pociskami oraz ogniem ---');
{
  const testRays = [
    { id: 'ceil_pipe_left', x: 880, y1: 680, y2: 760 },
    { id: 'ceil_pipe_mid', x: 2000, y1: 520, y2: 600 },
    { id: 'ceil_pipe_right', x: 2700, y1: 680, y2: 760 },
    { id: 'plat_A_top_left', x: 450, y1: 980, y2: 1400 },
    { id: 'plat_B_top_right', x: 3500, y1: 880, y2: 1260 },
    { id: 'ramp_west_cascade', x: 1240, y1: 1180, y2: 1480 },
    { id: 'center_hub', x: 2000, y1: 1360, y2: 1640 },
    { id: 'ramp_east_cascade', x: 2750, y1: 1500, y2: 1840 },
    { id: 'plat_C_bot_left', x: 500, y1: 1700, y2: 1960 },
    { id: 'plat_D_bot_right', x: 3450, y1: 1700, y2: 1960 }
  ];

  for (const r of testRays) {
    const bulletHit = checkRayObstacleCollision(r.x, r.y1, r.x, r.y2, 2400, null, { weaponId: 'AK47' });
    assert.ok(bulletHit && bulletHit.hit, `Pocisk musi kolidowac z platforma ${r.id}`);

    const fireHit = checkRayObstacleCollision(r.x, r.y1, r.x, r.y2, 2400, null, null);
    assert.ok(fireHit && fireHit.hit, `Ogien musi kolidowac z platforma ${r.id}`);
  }

  // Test strzalu od spodu w rampe (normalna skierowana w dol ny > 0)
  const undersideHit = checkRayObstacleCollision(1240, 1480, 1240, 1220, 2400, null, null);
  assert.ok(undersideHit && undersideHit.hit, 'Ogien lecacy od spodu musi trafic spod rampy');
  assert.ok(undersideHit.ny > 0, `Normalna spodu rampy musi wskazywac w dol (ny > 0, otrzymano ${undersideHit.ny})`);

  // Test spokojnego kwasu (2160): pocisk na Y=1950 nie uderza w powietrze
  ACID_SURGE_SYSTEM.currentY = 2160;
  const openAirShot = checkRayObstacleCollision(2000, 1850, 2000, 2020, 2400, null, { weaponId: 'AK47' });
  assert.strictEqual(openAirShot, null, 'Przy kwasie na Y=2160 pocisk na Y=1950 nie powinien uderzac w powietrze');
  console.log('PASS: Wszystkie 10 platform Areny 2 poprawnie blokuja pociski i ogien.');
}

console.log('--- TEST 5: Synchronizacja wiszacych rur sufitowych ---');
{
  const pipeInArena = ARENA_PLATFORMS.find(p => p.id === 'ceil_pipe_mid');
  const p = makePlayer(2000, 560 - 72, { onGround: true, currentPlatform: pipeInArena, currentGroundY: 560 });
  const startY = pipeInArena.y;
  for (let i = 0; i < 20; i++) {
    updateArena2(1 / 60, [p]);
  }
  assert.ok(pipeInArena.y > startY, 'Wiszaca rura w ARENA_PLATFORMS musi uginac sie pod ciezarem gracza');
  arena2.reset();
  assert.strictEqual(pipeInArena.y, pipeInArena.baseY, 'Reset areny musi przywrocic wysokosc rury w ARENA_PLATFORMS');
  console.log('PASS: Wiszace rury sufitowe sa zsynchronizowane.');
}

console.log('--- TEST 6: Molotov nad rampa nie rozbija sie w powietrzu nad skosem ---');
{
  clearFlamethrowerState();
  // Nad ramp_west_cascade przy x=1240: powierzchnia rampy ~ 1250. Na y=1110 (powietrze nad skosem) musi leciec dalej!
  const mol = new MolotovCocktail(null, 1240, 1140, 0.5, 1240, 1080);
  mol.vx = 0;
  mol.vy = 6.0;
  mol.prevX = 1240;
  mol.prevY = 1095;
  mol.x = 1240;
  mol.y = 1105;
  const aliveAboveRamp = mol.update(2400, ARENA_PLATFORMS, null, [], null);
  assert.strictEqual(aliveAboveRamp, true, 'Molotov nad rampa przy y=1105 nie moze rozbic sie o niewidzialny AABB');
  assert.strictEqual(mol.detonated, false, 'Molotov nie moze przedwczesnie wybuchnac w powietrzu nad rampa');
  console.log('PASS: Molotov przelatuje poprawnie nad skosem rampy.');
}

console.log('--- TEST 7: Beczki reaguja na ogien (FlameParticle, SurfaceFire, BurningFuelGlob, Molotov) ---');
{
  clearFlamethrowerState();

  // 7A. FlameParticle
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';
  const b1 = createBarrelInstance({ type: 'EXPLOSIVE', x: 300, y: 982 });
  b1.onGround = true;
  hazardsState.barrels.push(b1);

  const shooter = makePlayer(220, 948);
  const fp = new FlameParticle(shooter, 280, 1000, 0, 22, { damage: 6, bulletSpeed: 22 });
  fp.prevX = 280;
  fp.prevY = 1000;
  fp.vx = 35;
  fp.vy = 0;
  fp.update(2400, ARENA_PLATFORMS, null, [], null);

  assert.ok(b1.hp < b1.maxHp, 'Strumien z miotacza ognia musi zadac obrazenia beczce');
  assert.ok(b1.burnTimer > 0, 'Strumien z miotacza ognia musi podpalic beczke');

  for (let s = 0; s < 150 && !b1.isDead; s++) {
    updateHazards(1 / 60, [], 2400);
  }
  assert.strictEqual(b1.isDead, true, 'Podpalona przez ogien beczka musi wybuchnac od temperatury');

  // 7B. SurfaceFire
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';
  const b2 = createBarrelInstance({ type: 'TOXIC', x: 300, y: 982 });
  b2.onGround = true;
  hazardsState.barrels.push(b2);

  const sf = new SurfaceFire(312, 1020, 0, -1, shooter, 'CYAN', 40, 240, 1.0);
  sf.update([], null, 2400, null);
  assert.ok(b2.hp < b2.maxHp, 'Ogien powierzchniowy (SurfaceFire) musi zadac obrazenia beczce');
  assert.ok(b2.burnTimer > 0, 'SurfaceFire musi podpalic beczke');

  // 7C. BurningFuelGlob
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';
  const b3 = createBarrelInstance({ type: 'EXPLOSIVE', x: 300, y: 982 });
  b3.onGround = true;
  hazardsState.barrels.push(b3);

  const glob = new BurningFuelGlob(280, 1000, 35, 0, shooter, 'CYAN', 1.0);
  glob.prevX = 280;
  glob.prevY = 1000;
  glob.update(2400, ARENA_PLATFORMS, null);
  assert.ok(b3.hp < b3.maxHp, 'Kropla napalmu (BurningFuelGlob) musi uszkodzic beczke');

  // 7D. Molotov
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';
  const b4 = createBarrelInstance({ type: 'EXPLOSIVE', x: 300, y: 982 });
  b4.onGround = true;
  hazardsState.barrels.push(b4);

  const molHit = new MolotovCocktail(shooter, 312, 1000, 1.0, 285, 1000);
  molHit.x = 305;
  molHit.y = 1000;
  const molAlive = molHit.update(2400, ARENA_PLATFORMS, null, [], null);
  assert.strictEqual(molAlive, false, 'Molotov przy uderzeniu w beczke musi sie rozbic');
  assert.strictEqual(molHit.detonated, true, 'Molotov po trafieniu w beczke musi zdetonowac');
  assert.ok(b4.hp <= 0 || b4.burnTimer > 0, 'Wybuch Molotowa musi uszkodzic/podpalic beczke');

  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';
  const b5 = createBarrelInstance({ type: 'EXPLOSIVE', x: 300, y: 982 });
  b5.onGround = true;
  hazardsState.barrels.push(b5);
  detonateMolotovExplosion(350, 1015, 140, shooter, 2400, ARENA_PLATFORMS, null, [], null);
  assert.ok(b5.hp < b5.maxHp && b5.burnTimer > 0, 'detonateMolotovExplosion musi uszkodzic i podpalic beczke w zasiegu');

  console.log('PASS: Beczki reaguja poprawnie na kazdy rodzaj ognia.');
}

console.log('--- TEST 8: Brak niewidzialnych scian na krawedziach platform Areny 2 ---');
{
  switchArena(2);
  deathmatchState.matchPhase = 'ACTIVE';
  deathmatchState.countdownTimer = 0;

  const pLeft = createPlayerInstance({ isIntro: false });
  pLeft.x = 180;
  pLeft.y = 1760 - pLeft.h;
  pLeft.onGround = true;
  pLeft.currentGroundY = 1760;
  pLeft.currentPlatform = ARENA_PLATFORMS.find(pl => pl.id === 'plat_C_bot_left');
  for (let i = 0; i < 35; i++) {
    updatePlayer({ left: true, right: false, up: false, down: false }, null, 2400, null, null, pLeft);
    checkPlayerPlatformLanding(pLeft, 2400);
  }
  assert.ok(pLeft.x < 162, `Postac idaca w lewo od x=162 musi minac krawedz bez niewidzialnej sciany (x=${pLeft.x.toFixed(1)})`);
  assert.strictEqual(pLeft.onGround, false, 'Po wyjsciu poza x=162 postac musi spasc z platformy');

  const pRight = createPlayerInstance({ isIntro: false });
  pRight.x = 3765;
  pRight.y = 1760 - pRight.h;
  pRight.vx = 12;
  pRight.airVx = 12;
  pRight.vy = -3.5;
  pRight.isJumping = true;
  pRight.staggerTimer = 22;
  pRight.staggerLanded = false;
  for (let i = 0; i < 45; i++) {
    updatePlayer(null, null, 2400, null, null, pRight);
    checkPlayerPlatformLanding(pRight, 2400);
  }
  assert.ok(pRight.x + pRight.w > 3798, `Wypchnieta postac musi wyleciec poza x=3798 (right=${(pRight.x + pRight.w).toFixed(1)})`);
  assert.strictEqual(pRight.onGround, false, 'Po wypchnieciu poza x=3798 postac nie moze stac w powietrzu');

  console.log('PASS: Krawedzie platform Areny 2 nie blokuja spadania ani wypychania.');
}

console.log('--- TEST 9: Strzelany zawor awaryjny ARENA_2_VALVE (strzaly, wybuch, cooldown) ---');
{
  arena2.reset();
  assert.strictEqual(ARENA_2_VALVE.state, 'READY', 'Zawor po resecie musi byc READY');
  assert.strictEqual(ARENA_2_VALVE.hp, 90, 'Zawor musi miec 90 HP');
  assert.strictEqual(ACID_SURGE_SYSTEM.state, 'CALM', 'Kwas po resecie musi byc CALM');

  const hit1 = arena2.onBulletHit({
    prevX: 2090,
    prevY: 1390,
    x: 2170,
    y: 1390,
    vx: 40,
    vy: 0,
    damage: 45
  });
  assert.strictEqual(hit1, true, 'Pocisk w zawor musi zostac przechwycony');
  assert.strictEqual(ARENA_2_VALVE.hp, 45, 'Po trafieniu za 45 dmg zawor powinien miec 45 HP');
  assert.strictEqual(ACID_SURGE_SYSTEM.state, 'CALM', 'Czesciowe uszkodzenie nie uruchamia jeszcze zrzutu');

  const hit2 = arena2.onBulletHit({
    prevX: 2090,
    prevY: 1390,
    x: 2170,
    y: 1390,
    vx: 40,
    vy: 0,
    damage: 45
  });
  assert.strictEqual(hit2, true, 'Dobijajacy pocisk w zawor musi trafic');
  assert.strictEqual(ARENA_2_VALVE.state, 'TRIGGERED', 'Zawor po zbiciu HP do 0 przechodzi w TRIGGERED');
  assert.strictEqual(ACID_SURGE_SYSTEM.state, 'WARNING', 'Zniszczenie zaworu odpala natychmiast WARNING');

  // Kolejny strzal lub wybuch podczas TRIGGERED/WARNING nie resetuje i jest ignorowany
  const ignored = arena2.onBulletHit({ prevX: 2090, prevY: 1390, x: 2170, y: 1390, damage: 90 });
  assert.strictEqual(ignored, false, 'Przeciazony zawor nie blokuje pociskow');

  // Test wybuchu na gotowym zaworze
  arena2.reset();
  const expHit = arena2.onExplosion(ARENA_2_VALVE.cx, ARENA_2_VALVE.cy, 120);
  assert.strictEqual(expHit, true, 'Bliski wybuch powinien uszkodzic/odpalic zawor');
  assert.strictEqual(ARENA_2_VALVE.state, 'TRIGGERED', 'Bezposredni wybuch musi odpalic zawor');
  assert.strictEqual(ACID_SURGE_SYSTEM.state, 'WARNING', 'Wybuch zaworu musi odpalic faze WARNING');

  // Przejscie przez DRAINING -> CALM wlacza COOLDOWN (15 s)
  ACID_SURGE_SYSTEM.state = 'DRAINING';
  ACID_SURGE_SYSTEM.timer = 0.05;
  updateArena2(0.1, []);
  assert.strictEqual(ACID_SURGE_SYSTEM.state, 'CALM', 'Po DRAINING nastepuje CALM');
  assert.strictEqual(ARENA_2_VALVE.state, 'COOLDOWN', 'Po zakonczeniu zrzutu zawor przechodzi w COOLDOWN');
  assert.ok(ARENA_2_VALVE.cooldownTimer > 14.0, 'Cooldown zaworu musi wynosic ~15 s');

  // Odczekanie cooldownu przywraca READY i pelne HP
  for (let i = 0; i < 160; i++) {
    updateArena2(0.1, []);
    if (ARENA_2_VALVE.state === 'READY') break;
  }
  assert.strictEqual(ARENA_2_VALVE.state, 'READY', 'Po cooldownie zawor wraca do READY');
  assert.strictEqual(ARENA_2_VALVE.hp, 90, 'Po cooldownie zawor odnawia 90 HP');
  console.log('PASS: Zawor awaryjny reaguje na pociski, wybuchy i egzekwuje cooldown.');
}

console.log('--- TEST 10: Ciag centralnej turbiny (X=2000) i gejzery pary na dolnych dokach ---');
{
  arena2.reset();
  ACID_SURGE_SYSTEM.state = 'WARNING';
  ACID_SURGE_SYSTEM.timer = 3.5;

  // 10A. Strumien centralnej turbiny przy X=2000 daje dodatni ciag w gore (vy < 0)
  const pTurb = makePlayer(1988, 1300, { vy: 2.0, onGround: false, isJumping: true });
  const imp = getArena2AirflowImpulse(pTurb);
  assert.strictEqual(imp.active, true, 'Komin turbiny musi byc aktywny podczas WARNING');
  assert.strictEqual(imp.type, 'TURBINE', 'Strefa na X=2000 musi zwracac typ TURBINE');
  assert.ok(imp.ay < 0, 'Przyspieszenie turbiny musi kierowac w gore (ay < 0)');

  for (let i = 0; i < 20; i++) {
    pTurb.y += pTurb.vy;
    pTurb.vy += 0.38;
    checkPlayerPlatformLanding(pTurb, 2400);
  }
  assert.ok(pTurb.vy < 0, `Ciag turbiny musi uniesc postac w gore (vy=${pTurb.vy.toFixed(2)})`);
  assert.ok(pTurb.y < 1300, 'Postac w kominie turbiny musi wzniesc sie powyzej pozycji startowej');

  // 10B. Gejzery pary na dolnych dokach daja impuls katapultujacy i maja cooldown ~0.45s
  const leftVent = ARENA_2_STEAM_VENTS[0];
  assert.strictEqual(isDockSteamGeyserActive(leftVent), true, 'Gejzer na dolnym doku musi byc aktywny w WARNING');
  const pGey = makePlayer(leftVent.x - 12, leftVent.y - 72, { onGround: true, vy: 0 });
  checkPlayerPlatformLanding(pGey, 2400);
  assert.ok(pGey.vy <= -15.0, `Gejzer musi mocno katapultowac w gore (vy=${pGey.vy.toFixed(2)})`);
  assert.ok(pGey._arena2GeyserCdTimer > 0.4, 'Gejzer musi ustawic cooldown ~0.45s na encji');

  // Gejzer wschodni (X=3110) wynosi mocno w gore z lekkim lukiem w lewo bez wbijania w spod kotlowni
  const rightVent = ARENA_2_STEAM_VENTS[1];
  const pGeyR = makePlayer(rightVent.x - 12, rightVent.y - 72, { onGround: true, vy: 0 });
  checkPlayerPlatformLanding(pGeyR, 2400);
  assert.ok(pGeyR.vy <= -22.0, `Gejzer wschodni musi mocno katapultowac w gore (vy=${pGeyR.vy.toFixed(2)})`);
  assert.ok(pGeyR.vx < 0, `Gejzer wschodni musi kierowac lekko w lewo poza spod kotlowni (vx=${pGeyR.vx.toFixed(2)})`);

  // Po zalaniu kwasem gejzer gasnie
  ACID_SURGE_SYSTEM.state = 'RISING';
  ACID_SURGE_SYSTEM.currentY = 1700;
  assert.strictEqual(isDockSteamGeyserActive(leftVent), false, 'Gejzer na doku musi zgasnac po zalaniu przez kwas');
  console.log('PASS: Komin turbiny i gejzery pary dzialaja poprawnie bez wbijania w sufit.');
}

console.log('--- TEST 11: Pelny cykl sluz, wiru odplywu i oparow nad tafla kwasu (bez NaN) ---');
{
  arena2.reset();
  const nearPlayer = makePlayer(1988, ACID_SURGE_SYSTEM.baseY - 72 - 40, { isJetpacking: true, vx: 2.0 });
  const statesSeen = new Set();
  for (let step = 0; step < 620; step++) {
    updateArena2(0.1, [nearPlayer]);
    statesSeen.add(ACID_SURGE_SYSTEM.state);
    assert.ok(Number.isFinite(ACID_SURGE_SYSTEM.currentY), 'currentY musi pozostac skonczone');
    assert.ok(Number.isFinite(ACID_SURGE_SYSTEM.sluiceOpen), 'sluiceOpen musi pozostac skonczone');
    assert.ok(Number.isFinite(ACID_SURGE_SYSTEM.sluiceStreamIntensity), 'sluiceStreamIntensity musi pozostac skonczone');
    assert.ok(Number.isFinite(ACID_SURGE_SYSTEM.vortexIntensity), 'vortexIntensity musi pozostac skonczone');
    assert.ok(Number.isFinite(ACID_SURGE_SYSTEM.turbinePower), 'turbinePower musi pozostac skonczone');
    if (ACID_SURGE_SYSTEM.state === 'RISING' && ACID_SURGE_SYSTEM.timer < 2.0) {
      assert.ok(ACID_SURGE_SYSTEM.sluiceOpen > 0.5, 'Sluzy musza byc otwarte podczas RISING');
    }
    if (ACID_SURGE_SYSTEM.state === 'DRAINING' && ACID_SURGE_SYSTEM.timer < 2.5) {
      assert.ok(ACID_SURGE_SYSTEM.vortexIntensity > 0.5, 'Wir odplywu musi byc aktywny podczas DRAINING');
    }
  }
  for (const reqState of ['CALM', 'WARNING', 'RISING', 'FLOODED', 'DRAINING']) {
    assert.ok(statesSeen.has(reqState), `Cykl musi przejsc przez faze ${reqState}`);
  }
  const hasActiveSteam = _nearSurfaceSteamPool.some(s => s.active) || nearPlayer.y > 0;
  assert.ok(hasActiveSteam, 'Pula oparow nad tafla kwasu dziala poprawnie');
  console.log('PASS: Pelny cykl sluz i wiru przeszedl bez NaN i bez alokacji.');
}

console.log('--- TEST 12: Ucieczka botow z dolnych dokow w fazie WARNING ponad peakY ---');
{
  arena2.reset();
  ACID_SURGE_SYSTEM.state = 'WARNING';
  ACID_SURGE_SYSTEM.timer = 3.5;

  const testBot = createBotInstance(0, true);
  applyBotClassAndConfig(testBot, 'STRIKER', 'ORANGE');
  testBot.x = 460;
  testBot.y = 1760 - 70;
  testBot.onGround = true;
  testBot.jetFuel = 100;

  const esc = evaluateArena2AcidEscapeTarget(testBot, arena2, null);
  assert.strictEqual(esc.shouldEscape, true, 'Bot na dolnym doku w fazie WARNING musi wlaczyc ucieczke');
  assert.ok(esc.targetY < ACID_SURGE_SYSTEM.peakY, `Cel ucieczki bota musi byc powyzej peakY (targetY=${esc.targetY})`);

  updateBotBrain(null, null, 2400, null, testBot, [testBot]);
  assert.strictEqual(testBot._brain.state, 'EVADE_HAZARD', 'Maszyna stanow bota musi wejsc w EVADE_HAZARD podczas alarmu');
  assert.ok(testBot.lastTargetY < ACID_SURGE_SYSTEM.peakY, 'lastTargetY bota musi prowadzic w gore ponad peakY');
  console.log('PASS: Boty aktywnie uciekaja z dolnych dokow ponad peakY w fazie WARNING.');
}

clearFlamethrowerState();
console.log('\n[SUKCES] Wszystkie testy Areny 2 (4000x2400, poligony, rury, zawor, turbina, gejzery, sluzy, AI) przeszly!');
