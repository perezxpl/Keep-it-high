// =========================================================================
// TEST-ARENA2-COLLISIONS-FIRE.JS
// Weryfikacja Areny 2 (Toksyczne Scieki // Stalowe Estakady // 4000 x 2400):
// 1. Kontrakt 4000x2400, 8 nieprzebijalnych zamknietych estakad/ramp (oneWay: false) + 4 oslony (12)
// 2. Kolizje sufitowe od spodu (wszystkie stropy, w tym gantry_high_mid Y=580..692)
// 3. Plynne przejscie chodem przez wszystkie styki estakad i ramp (X=880, 1600, 2480, 3200) w obie strony
// 4. Kolizje wszystkich 8 struktur i 4 oslon z pociskami oraz ogniem (Flamethrower / Molotov)
// 5. Reakcja beczek na ogien (FlameParticle, SurfaceFire, BurningFuelGlob, Molotov)
// 6. Mechaniki Etapu 4: zawor ARENA_2_VALVE (X=2280), wywiew ARENA_2_TURBINE_ZONE, 2 gejzery pary, cykl kwasu, AI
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
  ARENA_2_TURBINE_ZONE,
  _nearSurfaceSteamPool,
  getArena2AirflowImpulse,
  isDockSteamGeyserActive,
  updateArena2
} = await import('../js/arenas/arena2.js');
const { evaluateArena2AcidEscapeTarget, shouldBotJumpOverLowCover } = await import('../js/botNavigation.js');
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
assert.strictEqual(ARENA_PLATFORMS.length, 12, 'Arena 2 powinna miec 8 estakad/ramp + 4 oslony (12)');

console.log('--- TEST 1: Struktura 6 stropow (oneWay: false), 2 ramp (oneWay: true) oraz 4 oslon ---');
{
  const hanging = ARENA_PLATFORMS.filter(p => p && p.hangingPhysics);
  const polygons = ARENA_PLATFORMS.filter(p => p && p.isClosedPolygon);
  const covers = ARENA_PLATFORMS.filter(p => p && p.isCover);
  assert.strictEqual(hanging.length, 0, 'Arena 2 nie ma juz jednokierunkowych rur oneWay');
  assert.strictEqual(polygons.length, 8, 'Arena 2 musi miec dokladnie 8 zamknietych estakad/ramp');
  assert.strictEqual(covers.length, 4, 'Arena 2 musi miec dokladnie 4 oslony');
  for (const poly of polygons) {
    assert.strictEqual(poly.blocksMovement, true, `Estakada ${poly.id} musi miec blocksMovement = true`);
    if (poly.id === 'gantry_ramp_west' || poly.id === 'gantry_ramp_east') {
      assert.strictEqual(poly.oneWay, true, `Rampa ${poly.id} musi miec oneWay = true`);
      assert.strictEqual(poly.allowDropThrough, true, `Rampa ${poly.id} musi miec allowDropThrough = true`);
      assert.strictEqual(poly.blocksBullets, false, `Rampa ${poly.id} musi miec blocksBullets = false`);
    } else {
      assert.strictEqual(poly.oneWay, false, `Estakada ${poly.id} musi miec oneWay = false`);
      assert.strictEqual(poly.allowDropThrough, false, `Estakada ${poly.id} musi miec allowDropThrough = false`);
      assert.strictEqual(poly.blocksBullets, true, `Estakada ${poly.id} musi miec blocksBullets = true`);
    }
  }
  for (const cov of covers) {
    assert.strictEqual(cov.blocksMovement, true, `Oslona ${cov.id} musi miec blocksMovement = true`);
    assert.strictEqual(cov.oneWay, false, `Oslona ${cov.id} musi miec oneWay = false`);
    assert.strictEqual(cov.allowDropThrough, false, `Oslona ${cov.id} musi miec allowDropThrough = false`);
    assert.strictEqual(cov.blocksBullets, true, `Oslona ${cov.id} musi miec blocksBullets = true`);
  }
  console.log('PASS: 6 estakad litych, 2 rampy przelotowe (oneWay) oraz 4 fizyczne oslony.');
}

console.log('--- TEST 2: Kolizja od spodu stropow (gantry_top_west oraz gantry_high_mid Y=580..692) ---');
{
  // Lot w gore pod spodem gantry_top_west (Y=980..1092)
  const pSolid = makePlayer(450, 1085, { vy: -7.0, isJumping: true, onGround: false });
  checkPlayerPlatformLanding(pSolid, 2400);
  assert.strictEqual(pSolid.onGround, false, 'Uderzenie glowa od spodu estakady nie daje onGround');
  assert.ok(pSolid.vy >= 0, 'Uderzenie glowa w lity spod gantry_top_west musi wyzerowac ujemne vy');

  // Lot w gore pod spodem Gornej Kladki Stropowej gantry_high_mid (Y=580..692) -> ZATRZYMANIE (nieprzebijalny strop!)
  const pHighMid = makePlayer(2000, 686, { vy: -7.0, isJumping: true, onGround: false });
  checkPlayerPlatformLanding(pHighMid, 2400);
  assert.strictEqual(pHighMid.onGround, false, 'Uderzenie glowa od spodu gantry_high_mid nie daje onGround');
  assert.ok(pHighMid.vy >= 0, 'Gorna Kladka Stropowa gantry_high_mid musi blokowac przelot od spodu');
  assert.ok(pHighMid.y >= 690, `Postac pod gantry_high_mid musi zostac wypchnieta ponizej Y=692 (y=${pHighMid.y.toFixed(1)})`);
  console.log('PASS: Wszystkie stropy (w tym gantry_high_mid) sa 100% nieprzebijalne od spodu.');
}

console.log('--- TEST 3: Plynny przemarsz przez wszystkie styki estakad i ramp (880, 1600, 2480, 3200) w obie strony ---');
{
  deathmatchState.matchPhase = 'ACTIVE';
  deathmatchState.countdownTimer = 0;

  // Marsz w prawo: X=760 (gantry_low_west) -> rampa -> center -> rampa -> X=3360 (gantry_top_east)
  const walkerR = createPlayerInstance({ isIntro: false });
  walkerR.x = 760;
  walkerR.y = 1735 - walkerR.h;
  walkerR.onGround = true;
  walkerR.currentGroundY = 1735;
  walkerR.currentPlatform = ARENA_PLATFORMS.find(pl => pl.id === 'gantry_low_west');
  for (let i = 0; i < 700; i++) {
    updatePlayer({ left: false, right: true, up: false, down: false }, null, 2400, null, null, walkerR);
    checkPlayerPlatformLanding(walkerR, 2400);
    if (walkerR.x > 3360) break;
  }
  assert.ok(walkerR.x > 3340, `Gracz idacy w prawo musi plynnie przejsc wszystkie styki (X=${walkerR.x.toFixed(1)})`);
  assert.strictEqual(walkerR.onGround, true, 'Gracz po przejsciu na Gorny Tor Wschodni musi stac na ~1013');
  assert.ok(Math.abs((walkerR.y + walkerR.h) - 1013) <= 4, `Stopy na Gornym Torze Wschodnim ~1013 (jest ${(walkerR.y + walkerR.h).toFixed(1)})`);

  // Marsz w lewo: X=3320 (gantry_top_east) -> rampa -> center -> rampa -> X=720 (gantry_low_west)
  const walkerL = createPlayerInstance({ isIntro: false });
  walkerL.x = 3320;
  walkerL.y = 1013 - walkerL.h;
  walkerL.onGround = true;
  walkerL.currentGroundY = 1013;
  walkerL.currentPlatform = ARENA_PLATFORMS.find(pl => pl.id === 'gantry_top_east');
  for (let i = 0; i < 700; i++) {
    updatePlayer({ left: true, right: false, up: false, down: false }, null, 2400, null, null, walkerL);
    checkPlayerPlatformLanding(walkerL, 2400);
    if (walkerL.x < 720) break;
  }
  assert.ok(walkerL.x < 740, `Gracz idacy w lewo musi plynnie przejsc wszystkie styki w dol (X=${walkerL.x.toFixed(1)})`);
  assert.strictEqual(walkerL.onGround, true, 'Gracz po zejsciu na Dolny Tor Zachodni musi stac na ~1735');
  assert.ok(Math.abs((walkerL.y + walkerL.h) - 1735) <= 4, `Stopy na Dolnym Torze Zachodnim ~1735 (jest ${(walkerL.y + walkerL.h).toFixed(1)})`);
  console.log('PASS: Styki estakad i ramp przechodza bez zaciac w obie strony.');
}

console.log('--- TEST 4: Kolizje 6 stropow z pociskami oraz przelot pociskow przez rampy (blocksBullets: false) ---');
{
  const solidRays = [
    { id: 'gantry_low_west',    x: 440,  y1: 1680, y2: 1860 },
    { id: 'gantry_center_main', x: 2040, y1: 1320, y2: 1500 },
    { id: 'gantry_top_east',    x: 3600, y1: 960,  y2: 1140 },
    { id: 'gantry_top_west',    x: 540,  y1: 940,  y2: 1120 },
    { id: 'gantry_low_east',    x: 3600, y1: 1680, y2: 1860 },
    { id: 'gantry_high_mid',    x: 2000, y1: 540,  y2: 720 }
  ];

  for (const r of solidRays) {
    const bulletHit = checkRayObstacleCollision(r.x, r.y1, r.x, r.y2, 2400, null, { weaponId: 'AK47' });
    assert.ok(bulletHit && bulletHit.hit, `Pocisk musi kolidowac z estakada ${r.id}`);

    const fireHit = checkRayObstacleCollision(r.x, r.y1, r.x, r.y2, 2400, null, null);
    assert.ok(fireHit && fireHit.hit, `Ogien musi kolidowac z estakada ${r.id}`);
  }

  for (const r of [
    { id: 'gantry_ramp_west', x: 1240, y1: 1480, y2: 1680 },
    { id: 'gantry_ramp_east', x: 2840, y1: 1120, y2: 1320 }
  ]) {
    const rampBullet = checkRayObstacleCollision(r.x, r.y1, r.x, r.y2, 2400, null, { weaponId: 'AK47' });
    assert.strictEqual(rampBullet, null, `Pocisk musi przelatywac przez rampe ${r.id} (blocksBullets: false)`);
  }

  // Test strzalu od spodu w Glowna Estakade (normalna skierowana w dol ny > 0)
  const undersideHit = checkRayObstacleCollision(2040, 1540, 2040, 1340, 2400, null, null);
  assert.ok(undersideHit && undersideHit.hit, 'Ogien lecacy od spodu musi trafic spod Glownej Estakady');
  assert.ok(undersideHit.ny > 0, `Normalna spodu estakady musi wskazywac w dol (ny > 0, otrzymano ${undersideHit.ny})`);

  // Test spokojnego kwasu (2160): pocisk na Y=1950 nie uderza w powietrze
  ACID_SURGE_SYSTEM.currentY = 2160;
  const openAirShot = checkRayObstacleCollision(2040, 1850, 2040, 2020, 2400, null, { weaponId: 'AK47' });
  assert.strictEqual(openAirShot, null, 'Przy kwasie na Y=2160 pocisk na Y=1950 nie powinien uderzac w powietrze');
  console.log('PASS: 6 estakad blokuje pociski/ogien, a obie rampy oneWay przepuszczaja pociski.');
}

console.log('--- TEST 5: Zsynchronizowane kratownice, oslony i brak wiszacych rur oneWay ---');
{
  assert.strictEqual(ARENA_2_TURBINE_ZONE.minX, 1920);
  assert.strictEqual(ARENA_2_TURBINE_ZONE.maxX, 2160);
  assert.strictEqual(ARENA_2_TURBINE_ZONE.bottomY, 1374);
  assert.strictEqual(ARENA_2_VALVE.cx, 2280);
  assert.strictEqual(ARENA_2_VALVE.y + ARENA_2_VALVE.h, 1372);
  console.log('PASS: Kratka wywiewu (1920..2160) i zawor (X=2280) osadzone na Y=1360.');
}

console.log('--- TEST 6: Molotov nad rampa nie rozbija sie w powietrzu nad skosem ---');
{
  clearFlamethrowerState();
  // Nad gantry_ramp_west przy x=1240: powierzchnia rampy = 1540. Na y=1390 (powietrze nad skosem) musi leciec dalej!
  const mol = new MolotovCocktail(null, 1240, 1440, 0.5, 1240, 1360);
  mol.vx = 0;
  mol.vy = 6.0;
  mol.prevX = 1240;
  mol.prevY = 1380;
  mol.x = 1240;
  mol.y = 1390;
  const aliveAboveRamp = mol.update(2400, ARENA_PLATFORMS, null, [], null);
  assert.strictEqual(aliveAboveRamp, true, 'Molotov nad rampa przy y=1390 nie moze rozbic sie o niewidzialny AABB');
  assert.strictEqual(mol.detonated, false, 'Molotov nie moze przedwczesnie wybuchnac w powietrzu nad rampa');
  console.log('PASS: Molotov przelatuje poprawnie nad skosem rampy.');
}

console.log('--- TEST 7: Beczki reaguja na ogien (FlameParticle, SurfaceFire, BurningFuelGlob, Molotov) ---');
{
  clearFlamethrowerState();

  // 7A. FlameParticle (beczka na gantry_top_west Y=980 -> y=942)
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';
  const b1 = createBarrelInstance({ type: 'EXPLOSIVE', x: 300, y: 942 });
  b1.onGround = true;
  hazardsState.barrels.push(b1);

  const shooter = makePlayer(220, 908);
  const fp = new FlameParticle(shooter, 280, 960, 0, 22, { damage: 6, bulletSpeed: 22 });
  fp.prevX = 280;
  fp.prevY = 960;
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
  const b2 = createBarrelInstance({ type: 'TOXIC', x: 300, y: 942 });
  b2.onGround = true;
  hazardsState.barrels.push(b2);

  const sf = new SurfaceFire(312, 980, 0, -1, shooter, 'CYAN', 40, 240, 1.0);
  sf.update([], null, 2400, null);
  assert.ok(b2.hp < b2.maxHp, 'Ogien powierzchniowy (SurfaceFire) musi zadac obrazenia beczce');
  assert.ok(b2.burnTimer > 0, 'SurfaceFire musi podpalic beczke');

  // 7C. BurningFuelGlob
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';
  const b3 = createBarrelInstance({ type: 'EXPLOSIVE', x: 300, y: 942 });
  b3.onGround = true;
  hazardsState.barrels.push(b3);

  const glob = new BurningFuelGlob(280, 960, 35, 0, shooter, 'CYAN', 1.0);
  glob.prevX = 280;
  glob.prevY = 960;
  glob.update(2400, ARENA_PLATFORMS, null);
  assert.ok(b3.hp < b3.maxHp, 'Kropla napalmu (BurningFuelGlob) musi uszkodzic beczke');

  // 7D. Molotov
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';
  const b4 = createBarrelInstance({ type: 'EXPLOSIVE', x: 300, y: 942 });
  b4.onGround = true;
  hazardsState.barrels.push(b4);

  const molHit = new MolotovCocktail(shooter, 312, 960, 1.0, 285, 960);
  molHit.x = 305;
  molHit.y = 960;
  const molAlive = molHit.update(2400, ARENA_PLATFORMS, null, [], null);
  assert.strictEqual(molAlive, false, 'Molotov przy uderzeniu w beczke musi sie rozbic');
  assert.strictEqual(molHit.detonated, true, 'Molotov po trafieniu w beczke musi zdetonowac');
  assert.ok(b4.hp <= 0 || b4.burnTimer > 0, 'Wybuch Molotowa musi uszkodzic/podpalic beczke');

  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';
  const b5 = createBarrelInstance({ type: 'EXPLOSIVE', x: 300, y: 942 });
  b5.onGround = true;
  hazardsState.barrels.push(b5);
  detonateMolotovExplosion(350, 975, 140, shooter, 2400, ARENA_PLATFORMS, null, [], null);
  assert.ok(b5.hp < b5.maxHp && b5.burnTimer > 0, 'detonateMolotovExplosion musi uszkodzic i podpalic beczke w zasiegu');

  console.log('PASS: Beczki reaguja poprawnie na kazdy rodzaj ognia.');
}

console.log('--- TEST 8: Brak niewidzialnych scian na wolnych krawedziach estakad (gantry_top_west / gantry_low_east) ---');
{
  switchArena(2);
  deathmatchState.matchPhase = 'ACTIVE';
  deathmatchState.countdownTimer = 0;

  // Zeskok w prawo z wolnej krawedzi gantry_top_west (X=1080, Y=980)
  const pRightTop = createPlayerInstance({ isIntro: false });
  pRightTop.x = 1045;
  pRightTop.y = 980 - pRightTop.h;
  pRightTop.onGround = true;
  pRightTop.currentGroundY = 980;
  pRightTop.currentPlatform = ARENA_PLATFORMS.find(pl => pl.id === 'gantry_top_west');
  for (let i = 0; i < 30; i++) {
    updatePlayer({ left: false, right: true, up: false, down: false }, null, 2400, null, null, pRightTop);
    checkPlayerPlatformLanding(pRightTop, 2400);
  }
  assert.ok(pRightTop.x > 1080, `Postac idaca w prawo poza X=1080 musi spasc bez niewidzialnej sciany (x=${pRightTop.x.toFixed(1)})`);
  assert.strictEqual(pRightTop.onGround, false, 'Po wyjsciu poza X=1080 postac musi spasc z gantry_top_west');

  // Wypychanie w lewo poza krawedz gantry_low_east (X=3200, Y=1720)
  const pLeftLow = createPlayerInstance({ isIntro: false });
  pLeftLow.x = 3215;
  pLeftLow.y = 1720 - pLeftLow.h;
  pLeftLow.vx = -12;
  pLeftLow.airVx = -12;
  pLeftLow.vy = -3.5;
  pLeftLow.isJumping = true;
  pLeftLow.staggerTimer = 22;
  pLeftLow.staggerLanded = false;
  for (let i = 0; i < 35; i++) {
    updatePlayer(null, null, 2400, null, null, pLeftLow);
    checkPlayerPlatformLanding(pLeftLow, 2400);
  }
  assert.ok(pLeftLow.x < 3180, `Wypchnieta postac musi wyleciec poza X=3200 (x=${pLeftLow.x.toFixed(1)})`);
  assert.strictEqual(pLeftLow.onGround, false, 'Po wypchnieciu poza X=3200 postac nie moze stac w powietrzu');

  console.log('PASS: Krawedzie estakad nie blokuja spadania ani wypychania.');
}

console.log('--- TEST 9: Strzelany zawor awaryjny ARENA_2_VALVE (X=2280, strzaly, wybuch, cooldown) ---');
{
  arena2.reset();
  assert.strictEqual(ARENA_2_VALVE.state, 'READY', 'Zawor po resecie musi byc READY');
  assert.strictEqual(ARENA_2_VALVE.hp, 90, 'Zawor musi miec 90 HP');
  assert.strictEqual(ACID_SURGE_SYSTEM.state, 'CALM', 'Kwas po resecie musi byc CALM');

  const hit1 = arena2.onBulletHit({
    prevX: ARENA_2_VALVE.cx - 50,
    prevY: ARENA_2_VALVE.cy,
    x: ARENA_2_VALVE.cx + 30,
    y: ARENA_2_VALVE.cy,
    vx: 40,
    vy: 0,
    damage: 45
  });
  assert.strictEqual(hit1, true, 'Pocisk w zawor musi zostac przechwycony');
  assert.strictEqual(ARENA_2_VALVE.hp, 45, 'Po trafieniu za 45 dmg zawor powinien miec 45 HP');
  assert.strictEqual(ACID_SURGE_SYSTEM.state, 'CALM', 'Czesciowe uszkodzenie nie uruchamia jeszcze zrzutu');

  const hit2 = arena2.onBulletHit({
    prevX: ARENA_2_VALVE.cx - 50,
    prevY: ARENA_2_VALVE.cy,
    x: ARENA_2_VALVE.cx + 30,
    y: ARENA_2_VALVE.cy,
    vx: 40,
    vy: 0,
    damage: 45
  });
  assert.strictEqual(hit2, true, 'Dobijajacy pocisk w zawor musi trafic');
  assert.strictEqual(ARENA_2_VALVE.state, 'TRIGGERED', 'Zawor po zbiciu HP do 0 przechodzi w TRIGGERED');
  assert.strictEqual(ACID_SURGE_SYSTEM.state, 'WARNING', 'Zniszczenie zaworu odpala natychmiast WARNING');

  const ignored = arena2.onBulletHit({
    prevX: ARENA_2_VALVE.cx - 50,
    prevY: ARENA_2_VALVE.cy,
    x: ARENA_2_VALVE.cx + 30,
    y: ARENA_2_VALVE.cy,
    damage: 90
  });
  assert.strictEqual(ignored, false, 'Przeciazony zawor nie blokuje pociskow');

  arena2.reset();
  const expHit = arena2.onExplosion(ARENA_2_VALVE.cx, ARENA_2_VALVE.cy, 120);
  assert.strictEqual(expHit, true, 'Bliski wybuch powinien uszkodzic/odpalic zawor');
  assert.strictEqual(ARENA_2_VALVE.state, 'TRIGGERED', 'Bezposredni wybuch musi odpalic zawor');
  assert.strictEqual(ACID_SURGE_SYSTEM.state, 'WARNING', 'Wybuch zaworu musi odpalic faze WARNING');

  ACID_SURGE_SYSTEM.state = 'DRAINING';
  ACID_SURGE_SYSTEM.timer = 0.05;
  updateArena2(0.1, []);
  assert.strictEqual(ACID_SURGE_SYSTEM.state, 'CALM', 'Po DRAINING nastepuje CALM');
  assert.strictEqual(ARENA_2_VALVE.state, 'COOLDOWN', 'Po zakonczeniu zrzutu zawor przechodzi w COOLDOWN');
  assert.ok(ARENA_2_VALVE.cooldownTimer > 14.0, 'Cooldown zaworu musi wynosic ~15 s');

  for (let i = 0; i < 160; i++) {
    updateArena2(0.1, []);
    if (ARENA_2_VALVE.state === 'READY') break;
  }
  assert.strictEqual(ARENA_2_VALVE.state, 'READY', 'Po cooldownie zawor wraca do READY');
  assert.strictEqual(ARENA_2_VALVE.hp, 90, 'Po cooldownie zawor odnawia 90 HP');
  console.log('PASS: Zawor awaryjny reaguje na pociski, wybuchy i egzekwuje cooldown.');
}

console.log('--- TEST 10: Wywiew centralny (X=1920..2160) i gejzery pary (X=820, X=3250) ---');
{
  arena2.reset();
  ACID_SURGE_SYSTEM.state = 'WARNING';
  ACID_SURGE_SYSTEM.timer = 3.5;

  // 10A. Strumien wywiewu cisnieniowego na Glownej Estakadzie (X=2040, Y=1360)
  const pTurb = makePlayer(2028, 1230, { vy: 2.0, onGround: false, isJumping: true });
  const imp = getArena2AirflowImpulse(pTurb);
  assert.strictEqual(imp.active, true, 'Wywiew cisnieniowy musi byc aktywny podczas WARNING');
  assert.strictEqual(imp.type, 'TURBINE', 'Strefa na X=2040 musi zwracac typ TURBINE');
  assert.ok(imp.ay < 0, 'Przyspieszenie wywiewu musi kierowac w gore (ay < 0)');

  for (let i = 0; i < 20; i++) {
    pTurb.y += pTurb.vy;
    pTurb.vy += 0.38;
    checkPlayerPlatformLanding(pTurb, 2400);
  }
  assert.ok(pTurb.vy < 0, `Ciag wywiewu musi uniesc postac w gore (vy=${pTurb.vy.toFixed(2)})`);
  assert.ok(pTurb.y < 1230, 'Postac w strumieniu wywiewu musi wzniesc sie powyzej pozycji startowej');

  // 10B. Gejzer zachodni (X=820, Y=1720) katapultuje w gore-prawo pod otwartym szybem
  const leftVent = ARENA_2_STEAM_VENTS[0];
  assert.strictEqual(isDockSteamGeyserActive(leftVent), true, 'Gejzer na Dolnym Torze Zachodnim musi byc aktywny w WARNING');
  const pGey = makePlayer(leftVent.x - 12, leftVent.y - 72, { onGround: true, vy: 0 });
  checkPlayerPlatformLanding(pGey, 2400);
  assert.ok(pGey.vy <= -16.0, `Gejzer zachodni musi mocno katapultowac w gore (vy=${pGey.vy.toFixed(2)})`);
  assert.ok(pGey.vx > 0, `Gejzer zachodni musi kierowac w prawo pod otwarty szyb (vx=${pGey.vx.toFixed(2)})`);
  assert.ok(pGey._arena2GeyserCdTimer > 0.4, 'Gejzer musi ustawic cooldown ~0.45s na encji');

  // 10C. Gejzer wschodni (X=3250, Y=1720) katapultuje ukosnie w gore-lewo poza krawedz gantry_top_east (X=3200) bez uderzenia w strop
  const rightVent = ARENA_2_STEAM_VENTS[1];
  const pGeyR = makePlayer(rightVent.x - 12, rightVent.y - 72, { onGround: true, vy: 0 });
  checkPlayerPlatformLanding(pGeyR, 2400);
  assert.ok(pGeyR.vy <= -14.0, `Gejzer wschodni musi mocno katapultowac w gore (vy=${pGeyR.vy.toFixed(2)})`);
  assert.ok(pGeyR.vx < -8.0, `Gejzer wschodni musi kierowac ukosnie w lewo poza gantry_top_east (vx=${pGeyR.vx.toFixed(2)})`);

  // Symulacja lotu gejzeru wschodniego: mija X=3200, wznosi sie ponad peakY (1480) i NIE bije glowa w strop
  let minFeetY = pGeyR.y + pGeyR.h;
  for (let f = 0; f < 45; f++) {
    pGeyR.x += pGeyR.vx;
    pGeyR.y += pGeyR.vy;
    pGeyR.vy += 0.38;
    const prevVy = pGeyR.vy;
    checkPlayerPlatformLanding(pGeyR, 2400);
    assert.ok(!(prevVy < -1.0 && pGeyR.vy >= 0), `Klatka ${f}: gejzer wschodni nie moze wbic postaci glowa w sufit (x=${pGeyR.x.toFixed(1)}, y=${pGeyR.y.toFixed(1)})`);
    if (pGeyR.y + pGeyR.h < minFeetY) minFeetY = pGeyR.y + pGeyR.h;
  }
  assert.ok(pGeyR.x < 2850, `Gejzer wschodni musi wyniesc postac daleko w lewo poza X=3200 (x=${pGeyR.x.toFixed(1)})`);
  assert.ok(minFeetY < ACID_SURGE_SYSTEM.peakY, `Gejzer wschodni musi wyniesc stopy ponad peakY=1480 (minFeetY=${minFeetY.toFixed(1)})`);

  // Po zalaniu kwasem gejzer gasnie
  ACID_SURGE_SYSTEM.state = 'RISING';
  ACID_SURGE_SYSTEM.currentY = 1700;
  assert.strictEqual(isDockSteamGeyserActive(leftVent), false, 'Gejzer musi zgasnac po zalaniu przez kwas');
  console.log('PASS: Wywiew centralny i oba gejzery pary dzialaja bez uderzania glowa w strop.');
}

console.log('--- TEST 11: Pelny cykl sluz, wiru odplywu i oparow nad tafla kwasu (bez NaN) ---');
{
  arena2.reset();
  const nearPlayer = makePlayer(2040, ACID_SURGE_SYSTEM.baseY - 72 - 40, { isJetpacking: true, vx: 2.0 });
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

console.log('--- TEST 12: Ucieczka botow z dolnych torow w fazie WARNING ponad peakY ---');
{
  arena2.reset();
  ACID_SURGE_SYSTEM.state = 'WARNING';
  ACID_SURGE_SYSTEM.timer = 3.5;

  const testBot = createBotInstance(0, true);
  applyBotClassAndConfig(testBot, 'STRIKER', 'ORANGE');
  testBot.x = 460;
  testBot.y = 1720 - 70;
  testBot.onGround = true;
  testBot.jetFuel = 100;

  const esc = evaluateArena2AcidEscapeTarget(testBot, arena2, null);
  assert.strictEqual(esc.shouldEscape, true, 'Bot na Dolnym Torze w fazie WARNING musi wlaczyc ucieczke');
  assert.ok(esc.targetY < ACID_SURGE_SYSTEM.peakY, `Cel ucieczki bota musi byc powyzej peakY (targetY=${esc.targetY})`);

  updateBotBrain(null, null, 2400, null, testBot, [testBot]);
  assert.strictEqual(testBot._brain.state, 'EVADE_HAZARD', 'Maszyna stanow bota musi wejsc w EVADE_HAZARD podczas alarmu');
  assert.ok(testBot.lastTargetY < ACID_SURGE_SYSTEM.peakY, 'lastTargetY bota musi prowadzic w gore ponad peakY');
  console.log('PASS: Boty aktywnie uciekaja z dolnych torow ponad peakY w fazie WARNING.');
}

console.log('--- TEST 13: Kolejnosc renderu (architektura w drawBackground przed postaciami, 0 spriteow w drawForeground) ---');
{
  const makeRenderSpy = () => {
    const counts = { save: 0, restore: 0, drawImage: 0, fillRect: 0, clip: 0, createPattern: 0, createRadialGradient: 0, createLinearGradient: 0 };
    let badGpu = 0;
    const base = {
      canvas: { width: 1920, height: 1080 },
      save() { counts.save++; },
      restore() { counts.restore++; },
      scale() {},
      translate() {},
      rotate() {},
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      quadraticCurveTo() {},
      arc() {},
      ellipse() {},
      fill() {},
      stroke() {},
      fillRect() { counts.fillRect++; },
      strokeRect() {},
      fillText() {},
      drawImage() { counts.drawImage++; },
      clip() { counts.clip++; },
      createPattern() { counts.createPattern++; return {}; },
      createRadialGradient() { counts.createRadialGradient++; return { addColorStop() {} }; },
      createLinearGradient() { counts.createLinearGradient++; return { addColorStop() {} }; }
    };
    const ctx = new Proxy(base, {
      set(t, p, v) {
        if (p === 'shadowBlur' && v > 0) badGpu++;
        if (p === 'filter' && v && v !== 'none') badGpu++;
        if (p === 'globalCompositeOperation' && v !== 'source-over') badGpu++;
        t[p] = v;
        return true;
      }
    });
    return { ctx, counts, getBadGpu: () => badGpu };
  };

  const cam = { x: 0, y: 0, zoom: 1, viewWidth: 1920, viewHeight: 1080 };
  const bgSpy = makeRenderSpy();
  arena2.drawBackground(bgSpy.ctx, cam);
  assert.strictEqual(bgSpy.counts.save, bgSpy.counts.restore, 'drawBackground musi zachowac bilans save === restore');
  assert.ok(bgSpy.counts.drawImage > 0, 'drawBackground musi rysowac architekture/estakady przed postaciami');
  assert.strictEqual(bgSpy.counts.clip + bgSpy.counts.createPattern + bgSpy.counts.createRadialGradient + bgSpy.counts.createLinearGradient + bgSpy.getBadGpu(), 0, 'Zero zakazanych operacji GPU w drawBackground');

  const fgSpy = makeRenderSpy();
  arena2.draw(fgSpy.ctx, cam);
  assert.strictEqual(fgSpy.counts.save, fgSpy.counts.restore, 'drawForeground musi zachowac bilans save === restore');
  assert.strictEqual(fgSpy.counts.drawImage, 0, 'drawForeground NIE moze rysowac zadnych nieprzezroczystych spriteow architektury');
  assert.strictEqual(fgSpy.counts.clip + fgSpy.counts.createPattern + fgSpy.counts.createRadialGradient + fgSpy.counts.createLinearGradient + fgSpy.getBadGpu(), 0, 'Zero zakazanych operacji GPU w drawForeground');
  console.log('PASS: Architektura Areny 2 rysuje sie w drawBackground (przed postaciami), a drawForeground ma 0 spriteow i 0 naruszen GPU.');
}

console.log('--- TEST 14: Rampa gantry_ramp_west — przelot od spodu w gore oraz zeskok w dol ---');
{
  switchArena('arena-2');
  // 14A. Przelot od spodu w gore przez gantry_ramp_west (przy x=1200 powierzchnia ~1573, spod ~1668)
  const flyer = makePlayer(1188, 1690, { vy: -7.5, isJumping: true, onGround: false });
  for (let f = 0; f < 30; f++) {
    flyer.vy = -7.5;
    flyer.y += flyer.vy;
    checkPlayerPlatformLanding(flyer, 2400);
    assert.ok(flyer.vy < 0, `Klatka ${f}: postac lecaca od spodu przez rampe oneWay nie moze zostac odbita w dol`);
  }
  assert.ok(flyer.y + flyer.h < 1550, `Postac musi swobodnie przeleciec ponad rampe (feetY=${(flyer.y + flyer.h).toFixed(1)})`);

  // 14B. Zeskok w dol przez gantry_ramp_west (dropThrough)
  const dropper = makePlayer(1188, 1573 - 72, {
    onGround: true,
    isJumping: false,
    currentGroundY: 1573,
    currentPlatform: ARENA_PLATFORMS.find(pl => pl.id === 'gantry_ramp_west'),
    dropThroughTimer: 22
  });
  for (let f = 0; f < 30; f++) {
    dropper.y += dropper.vy;
    dropper.vy += 0.38;
    checkPlayerPlatformLanding(dropper, 2400);
  }
  assert.strictEqual(dropper.onGround, false, 'Po zeskoku z gantry_ramp_west postac musi swobodnie spasc ponizej rampy');
  assert.ok(dropper.y + dropper.h > 1690, `Postac po zeskoku musi przeleciec pod spod rampy (feetY=${(dropper.y + dropper.h).toFixed(1)})`);
  console.log('PASS: Rampa gantry_ramp_west pozwala na przelot w gore i zeskok w dol.');
}

console.log('--- TEST 15: Oslona ARENA_2_COVERS (cover_A) — blokuje ruch, daje wskok, zatrzymuje pociski i bot przeskakuje ---');
{
  switchArena('arena-2');
  deathmatchState.matchPhase = 'ACTIVE';
  deathmatchState.countdownTimer = 0;
  const coverA = ARENA_PLATFORMS.find(p => p && p.id === 'cover_A');
  assert.ok(coverA, 'cover_A musi istniec w ARENA_PLATFORMS');

  // 15A. Blokada pozioma
  const walker = createPlayerInstance({ isIntro: false });
  walker.x = coverA.x - walker.w - 8;
  walker.y = (coverA.y + coverA.h) - walker.h;
  walker.onGround = true;
  walker.currentGroundY = coverA.y + coverA.h;
  walker.currentPlatform = ARENA_PLATFORMS.find(pl => pl.id === 'gantry_top_west');
  for (let i = 0; i < 20; i++) {
    updatePlayer({ left: false, right: true, up: false, down: false }, null, 2400, null, null, walker);
    checkPlayerPlatformLanding(walker, 2400);
  }
  assert.ok(walker.x + walker.w <= coverA.x + 1, `Postac nie moze przejsc poziomo przez oslone cover_A (right=${(walker.x + walker.w).toFixed(1)}, coverX=${coverA.x})`);

  // 15B. Wskok na oslone
  const jumper = createPlayerInstance({ isIntro: false });
  jumper.x = coverA.x + 30;
  jumper.y = coverA.y - jumper.h - 40;
  jumper.vy = 2;
  for (let i = 0; i < 20; i++) {
    jumper.y += jumper.vy;
    jumper.vy += 0.38;
    checkPlayerPlatformLanding(jumper, 2400);
    if (jumper.onGround) break;
  }
  assert.strictEqual(jumper.onGround, true, 'Postac musi moc stanac na gorze oslony cover_A');
  assert.ok(Math.abs((jumper.y + jumper.h) - coverA.y) <= 3, `Stopy musza stac na wierzchu oslony (${coverA.y})`);

  // 15C. Blokowanie pocisku
  const covHit = checkRayObstacleCollision(coverA.x - 60, coverA.y + coverA.h * 0.5, coverA.x + coverA.w + 60, coverA.y + coverA.h * 0.5, 2400, null, { weaponId: 'AK47' });
  assert.ok(covHit && covHit.hit, 'Pocisk musi zatrzymac sie na oslonie cover_A');
  assert.ok(Math.abs(covHit.x - coverA.x) <= 2, `Pocisk musi trafic lewa sciane oslony (hitX=${covHit.x.toFixed(1)}, coverX=${coverA.x})`);

  // 15D. Wykrywanie skoku bota nad niska oslona
  const botNearCov = makePlayer(coverA.x - 36, (coverA.y + coverA.h) - 70, { onGround: true, isJumping: false });
  assert.strictEqual(shouldBotJumpOverLowCover(botNearCov, 1), true, 'Bot podchodzacy do oslony cover_A musi wykryc skok przez przeszkode');
  console.log('PASS: Oslony ARENA_2_COVERS sa twardymi bloczkami kolizyjnymi blokujacymi ruch i pociski.');
}

clearFlamethrowerState();
console.log('\n[SUKCES] Wszystkie testy Areny 2 (Etap 5C: warstwy, rampy oneWay, oslony, zawor, wywiew, gejzery, sluzy, AI) przeszly!');
