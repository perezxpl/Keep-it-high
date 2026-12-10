// =========================================================================
// TEST-ARENA2-COLLISIONS-FIRE.JS
// Weryfikacja Areny 2 (Toksyczne Scieki // Toksyczny Labirynt v6 // 4000 x 2400):
// 1. Kontrakt 4000x2400, 50 bryl kolizyjnych (1 FLOOR + 16 pipe_h + 10 pipe_v + 18 tunnel_shell + 5 valve_cover)
// 2. Kolizje sufitowe od spodu (PIPE_E_H1, PIPE_A_H3, TUNNEL_T3_TOP)
// 3. Bezszwowy przemarsz po scalonych rurach poziomych i podlodze FLOOR
// 4. Kolizje rur/tuneli z pociskami i ogniem oraz swobodny przelot przez wnetrza tuneli, wlazy 160 px i bgRisers
// 5. Wszystkie 8 spawnow ARENA_2_CONFIG.spawns: czyste podloze, brak kolizji i >= 100 px przeswitu
// 6. Reakcja beczek na ogien na rurze PIPE_B_H1 (FlameParticle, SurfaceFire, BurningFuelGlob, Molotov)
// 7. Brak niewidzialnych scian na krawedziach, wygaszone stare mechaniki 1A oraz rygor GPU renderu 2D v6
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
  ARENA_2_CONFIG,
  ARENA_2_LABYRINTH_V6,
  ARENA_2_VALVE_STATES,
  getArena2ValveState,
  updateArena2Valves,
  resetArena2Valves,
  handleArena2BulletHit,
  handleArena2Explosion,
  ACID_SURGE_SYSTEM,
  ARENA_2_VALVE,
  ARENA_2_STEAM_VENTS,
  _nearSurfaceSteamPool,
  getArena2AirflowImpulse,
  applyArena2AirflowForces,
  applyArena2AcidDripDamage,
  getArena2AcidDripHazard,
  getArena2HazardEscapeState,
  ARENA_2_AIRFLOW_STATE,
  isDockSteamGeyserActive,
  updateArena2,
  drawArena2Foreground,
  isEntityInsideArena2Tunnel,
  shouldRenderTunnelXrayForEntity,
  setArena2PipeAssetsForTest,
  getArena2PipeAssetsStatus
} = await import('../js/arenas/arena2.js');
const { evaluateArena2AcidEscapeTarget, shouldBotJumpOverLowCover, applyArena2AcidDripAvoidance } = await import('../js/botNavigation.js');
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
const { evaluateSpawnSafety } = await import('../js/player/spawnSafety.js');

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
assert.strictEqual(ARENA_PLATFORMS.length, 50, 'Arena 2 v6 musi miec 50 prostokatow kolizji (1 floor + 16 pipe_h + 10 pipe_v + 18 tunnel_shell + 5 valve_cover)');

console.log('--- TEST 1: Struktura v6 (12 bgRisers, 28 rur/floor, 33 zlacza, 6 tuneli, 5 zaworow, 50 kolizji) ---');
{
  assert.strictEqual(ARENA_2_LABYRINTH_V6.bgRisers.length, 12, 'Musi byc 12 bgRisers');
  assert.strictEqual(ARENA_2_LABYRINTH_V6.pipes.length, 28, 'Musi byc 27 odcinkow rur + 1 FLOOR = 28');
  assert.strictEqual(ARENA_2_LABYRINTH_V6.fittings.length, 33, 'Musi byc 33 zlacza (16 flange_bg, 15 elbow, 2 tee)');
  assert.strictEqual(ARENA_2_LABYRINTH_V6.tunnels.length, 6, 'Musi byc 6 tuneli T1-T6');
  assert.strictEqual(ARENA_2_LABYRINTH_V6.valves.length, 5, 'Musi byc 5 zaworow V1-V5');

  const covers = ARENA_PLATFORMS.filter(p => p && p.isCover);
  const pipeH = ARENA_PLATFORMS.filter(p => p && p.kind === 'pipe_h');
  const pipeV = ARENA_PLATFORMS.filter(p => p && p.kind === 'pipe_v');
  const tunnelShells = ARENA_PLATFORMS.filter(p => p && p.kind === 'tunnel_shell');
  assert.strictEqual(covers.length, 5, 'Musi byc 5 statycznych oslon zaworow V1-V5');
  assert.strictEqual(pipeH.length, 16, 'Musi byc 16 scalonych rur poziomych');
  assert.strictEqual(pipeV.length, 10, 'Musi byc 10 rur pionowych');
  assert.strictEqual(tunnelShells.length, 18, 'Musi byc 18 prostokatow obudow 6 tuneli');

  for (const plat of ARENA_PLATFORMS) {
    assert.strictEqual(plat.solid, true, `${plat.id} musi miec solid = true`);
    assert.strictEqual(plat.blocksMovement, true, `${plat.id} musi miec blocksMovement = true`);
    assert.strictEqual(plat.blocksBullets, true, `${plat.id} musi miec blocksBullets = true`);
    assert.strictEqual(plat.oneWay, false, `${plat.id} musi miec oneWay = false`);
  }
  console.log('PASS: Pelna struktura labiryntu v6 i 50 bryl kolizyjnych zweryfikowane.');
}

console.log('--- TEST 2: Kolizja od spodu rur i obudow tuneli (PIPE_E_H1, PIPE_A_H3, TUNNEL_T3_TOP) ---');
{
  const pPipeE = makePlayer(1800, 310, { vy: -7.0, isJumping: true, onGround: false });
  checkPlayerPlatformLanding(pPipeE, 2400);
  assert.strictEqual(pPipeE.onGround, false, 'Uderzenie glowa od spodu PIPE_E_H1 nie daje onGround');
  assert.ok(pPipeE.vy >= 0, 'Uderzenie glowa w spod PIPE_E_H1 (Y=316) musi wyzerowac ujemne vy');
  assert.ok(pPipeE.y >= 314, `Postac pod PIPE_E_H1 musi zostac wypchnieta ponizej Y=316 (y=${pPipeE.y.toFixed(1)})`);

  const pTunnelRoof = makePlayer(1600, 1226, { vy: -7.0, isJumping: true, onGround: false });
  checkPlayerPlatformLanding(pTunnelRoof, 2400);
  assert.strictEqual(pTunnelRoof.onGround, false);
  assert.ok(pTunnelRoof.vy >= 0, 'Strop tunelu TUNNEL_T3_TOP (Y=1200..1232) musi blokowac przelot od spodu');
  console.log('PASS: Rury oraz pancerze tuneli blokuja przelot od spodu.');
}

console.log('--- TEST 3: Bezszwowy przemarsz po scalonych rurach poziomych i podlodze FLOOR ---');
{
  deathmatchState.matchPhase = 'ACTIVE';
  deathmatchState.countdownTimer = 0;

  // Marsz w prawo wzdluz PIPE_A_H1 (x=220..1136, y=260) ponad zlacza i kolanko E-A1
  const walkerA = createPlayerInstance({ isIntro: false });
  walkerA.x = 240;
  walkerA.y = 260 - walkerA.h;
  walkerA.onGround = true;
  walkerA.currentGroundY = 260;
  walkerA.currentPlatform = ARENA_PLATFORMS.find(pl => pl.id === 'PIPE_A_H1');
  for (let i = 0; i < 240; i++) {
    updatePlayer({ left: false, right: true, up: false, down: false }, null, 2400, null, null, walkerA);
    checkPlayerPlatformLanding(walkerA, 2400);
    if (walkerA.x > 1060) break;
  }
  assert.ok(walkerA.x > 1040, `Gracz idacy wzdluz PIPE_A_H1 musi plynnie dojsc do konca ciagu (x=${walkerA.x.toFixed(1)})`);
  assert.strictEqual(walkerA.onGround, true);
  assert.ok(Math.abs((walkerA.y + walkerA.h) - 260) <= 2, 'Stopy na PIPE_A_H1 musza trzymac Y=260 bez szwow');

  // Marsz w lewo po PIPE_G_H1 (x=2684..3776, y=1260) z ominieciem zaworu V5 (3040..3128) od strony wschodniej
  const walkerG = createPlayerInstance({ isIntro: false });
  walkerG.x = 3700;
  walkerG.y = 1260 - walkerG.h;
  walkerG.onGround = true;
  walkerG.currentGroundY = 1260;
  walkerG.currentPlatform = ARENA_PLATFORMS.find(pl => pl.id === 'PIPE_G_H1');
  for (let i = 0; i < 120; i++) {
    updatePlayer({ left: true, right: false, up: false, down: false }, null, 2400, null, null, walkerG);
    checkPlayerPlatformLanding(walkerG, 2400);
    if (walkerG.x < 3160) break;
  }
  assert.ok(walkerG.x < 3200, `Gracz na PIPE_G_H1 musi biec plynnie bez zaciac (x=${walkerG.x.toFixed(1)})`);
  assert.strictEqual(walkerG.onGround, true);
  assert.ok(Math.abs((walkerG.y + walkerG.h) - 1260) <= 2);
  console.log('PASS: Scalone rury poziome nie maja szwow pod stopami.');
}

console.log('--- TEST 4: Kolizje rur/tuneli z pociskami i ogniem oraz otwarte wlazy 160 px i brak kolizji bgRisers ---');
{
  const solidTargets = [
    { id: 'FLOOR',          x: 2000, y1: 2280, y2: 2380 },
    { id: 'PIPE_A_H1',      x: 500,  y1: 220,  y2: 340 },
    { id: 'PIPE_E_V1',      x1: 2280, x2: 2420, y: 500 },
    { id: 'TUNNEL_T1_TOP_L', x: 350, y1: 810,  y2: 890 },
    { id: 'TUNNEL_T3_BOT_R', x: 1980, y1: 1340, y2: 1420 }
  ];

  for (const r of solidTargets) {
    const x1 = r.x1 ?? r.x;
    const x2 = r.x2 ?? r.x;
    const y1 = r.y1 ?? r.y;
    const y2 = r.y2 ?? r.y;
    const bulletHit = checkRayObstacleCollision(x1, y1, x2, y2, 2400, null, { weaponId: 'AK47' });
    assert.ok(bulletHit && bulletHit.hit, `Pocisk musi kolidowac z ${r.id}`);
    const fireHit = checkRayObstacleCollision(x1, y1, x2, y2, 2400, null, null);
    assert.ok(fireHit && fireHit.hit, `Ogien musi kolidowac z ${r.id}`);
  }

  // Przelot przez wnetrze tunelu T1 (Y=872..1008) oraz otwarty wlaz T1 (X=520..680, Y=840)
  assert.strictEqual(
    checkRayObstacleCollision(260, 940, 880, 940, 2400, null, { weaponId: 'AK47' }),
    null,
    'Wnetrze tunelu T1 musi byc w pelni otwarte dla pociskow'
  );
  assert.strictEqual(
    checkRayObstacleCollision(600, 800, 600, 1000, 2400, null, { weaponId: 'AK47' }),
    null,
    'Wiazka przez gorny wlaz T1 (X=600) musi przelatywac bez przeszkod'
  );
  assert.strictEqual(
    checkRayObstacleCollision(1780, 1300, 1780, 1460, 2400, null, { weaponId: 'AK47' }),
    null,
    'Wiazka przez dolny wlaz T3 (X=1780) musi przelatywac bez przeszkod'
  );

  // Rura tla BG-7 (X=2000..2048, Y=1400..2120) ma ZERO kolizji
  assert.strictEqual(
    checkRayObstacleCollision(1960, 1750, 2090, 1750, 2400, null, { weaponId: 'AK47' }),
    null,
    'Rury tla bgRisers nie moga miec zadnej kolizji'
  );
  console.log('PASS: Pelna kolizja rur/obudow oraz droznosc tuneli, wlazow 160 px i bgRisers.');
}

console.log('--- TEST 5: Weryfikacja 8 punktow spawnu (czyste podloze, brak kolizji, >= 100 px przeswitu) ---');
{
  assert.strictEqual(ARENA_2_CONFIG.spawns.length, 8, 'Arena 2 v6 musi miec 8 zsynchronizowanych spawnow');
  const testChar = createPlayerInstance({ isBot: false, team: 'CYAN' });
  for (let i = 0; i < ARENA_2_CONFIG.spawns.length; i++) {
    const sp = ARENA_2_CONFIG.spawns[i];
    const safety = evaluateSpawnSafety(sp, arena2, testChar, 2400);
    assert.strictEqual(safety.safe, true, `Spawn #${i} (${sp.x}, ${sp.y}) musi byc bezpieczny`);
    assert.strictEqual(safety.lethalSafe, true, `Spawn #${i} (${sp.x}, ${sp.y}) musi byc wolny od stref smiertelnych`);

    // Weryfikacja >= 100 px czystej przestrzeni nad stopami
    const feetY = safety.landY;
    const overheadHit = checkRayObstacleCollision(sp.x + 12, feetY - 2, sp.x + 12, feetY - 102, 2400, null, { weaponId: 'AK47' });
    assert.strictEqual(overheadHit, null, `Spawn #${i} musi miec co najmniej 100 px przeswitu nad stopami (feetY=${feetY})`);
  }
  console.log('PASS: Wszystkie 8 punktow spawnu spelniaja wymogi bezpieczenstwa i przeswitu >= 100 px.');
}

console.log('--- TEST 6: Molotov w otwartym szybie centralnym nie rozbija sie w powietrzu ---');
{
  clearFlamethrowerState();
  const mol = new MolotovCocktail(null, 1780, 1440, 0.5, 1780, 1380);
  mol.vx = 0;
  mol.vy = 6.0;
  mol.prevX = 1780;
  mol.prevY = 1480;
  mol.x = 1780;
  mol.y = 1490;
  const aliveInShaft = mol.update(2400, ARENA_PLATFORMS, null, [], null);
  assert.strictEqual(aliveInShaft, true, 'Molotov w otwartym szybie Y=1490 nie moze zdetonowac w powietrzu');
  assert.strictEqual(mol.detonated, false);
  console.log('PASS: Molotov przelatuje poprawnie w otwartym szybie.');
}

console.log('--- TEST 7: Beczki reaguja na ogien na rurze PIPE_B_H1 (Y=560 -> beczka y=522) ---');
{
  clearFlamethrowerState();

  // 7A. FlameParticle
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';
  const b1 = createBarrelInstance({ type: 'EXPLOSIVE', x: 520, y: 522 });
  b1.onGround = true;
  hazardsState.barrels.push(b1);

  const shooter = makePlayer(440, 488);
  const fp = new FlameParticle(shooter, 500, 540, 0, 22, { damage: 6, bulletSpeed: 22 });
  fp.prevX = 500;
  fp.prevY = 540;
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
  const b2 = createBarrelInstance({ type: 'TOXIC', x: 520, y: 522 });
  b2.onGround = true;
  hazardsState.barrels.push(b2);

  const sf = new SurfaceFire(532, 560, 0, -1, shooter, 'CYAN', 40, 240, 1.0);
  sf.update([], null, 2400, null);
  assert.ok(b2.hp < b2.maxHp, 'Ogien powierzchniowy (SurfaceFire) musi zadac obrazenia beczce');
  assert.ok(b2.burnTimer > 0, 'SurfaceFire musi podpalic beczke');

  // 7C. BurningFuelGlob
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';
  const b3 = createBarrelInstance({ type: 'EXPLOSIVE', x: 520, y: 522 });
  b3.onGround = true;
  hazardsState.barrels.push(b3);

  const glob = new BurningFuelGlob(500, 540, 35, 0, shooter, 'CYAN', 1.0);
  glob.prevX = 500;
  glob.prevY = 540;
  glob.update(2400, ARENA_PLATFORMS, null);
  assert.ok(b3.hp < b3.maxHp, 'Kropla napalmu (BurningFuelGlob) musi uszkodzic beczke');

  // 7D. Molotov
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';
  const b4 = createBarrelInstance({ type: 'EXPLOSIVE', x: 520, y: 522 });
  b4.onGround = true;
  hazardsState.barrels.push(b4);

  const molHit = new MolotovCocktail(shooter, 532, 540, 1.0, 505, 540);
  molHit.x = 525;
  molHit.y = 540;
  const molAlive = molHit.update(2400, ARENA_PLATFORMS, null, [], null);
  assert.strictEqual(molAlive, false, 'Molotov przy uderzeniu w beczke musi sie rozbic');
  assert.strictEqual(molHit.detonated, true, 'Molotov po trafieniu w beczke musi zdetonowac');
  assert.ok(b4.hp <= 0 || b4.burnTimer > 0, 'Wybuch Molotowa musi uszkodzic/podpalic beczke');

  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';
  const b5 = createBarrelInstance({ type: 'EXPLOSIVE', x: 520, y: 522 });
  b5.onGround = true;
  hazardsState.barrels.push(b5);
  detonateMolotovExplosion(570, 555, 140, shooter, 2400, ARENA_PLATFORMS, null, [], null);
  assert.ok(b5.hp < b5.maxHp && b5.burnTimer > 0, 'detonateMolotovExplosion musi uszkodzic i podpalic beczke w zasiegu');

  console.log('PASS: Beczki reaguja poprawnie na kazdy rodzaj ognia.');
}

console.log('--- TEST 8: Brak niewidzialnych scian na wolnych krawedziach rur (PIPE_A_H3 / PIPE_E_H1) ---');
{
  switchArena(2);
  deathmatchState.matchPhase = 'ACTIVE';
  deathmatchState.countdownTimer = 0;

  // Zeskok w prawo z wolnej krawedzi PIPE_A_H3 (X=1756, Y=900)
  const pRightPipe = createPlayerInstance({ isIntro: false });
  pRightPipe.x = 1725;
  pRightPipe.y = 900 - pRightPipe.h;
  pRightPipe.onGround = true;
  pRightPipe.currentGroundY = 900;
  pRightPipe.currentPlatform = ARENA_PLATFORMS.find(pl => pl.id === 'PIPE_A_H3');
  for (let i = 0; i < 30; i++) {
    updatePlayer({ left: false, right: true, up: false, down: false }, null, 2400, null, null, pRightPipe);
    checkPlayerPlatformLanding(pRightPipe, 2400);
  }
  assert.ok(pRightPipe.x > 1756, `Postac idaca w prawo poza X=1756 musi spasc bez niewidzialnej sciany (x=${pRightPipe.x.toFixed(1)})`);
  assert.strictEqual(pRightPipe.onGround, false, 'Po wyjsciu poza X=1756 postac musi spasc z PIPE_A_H3');

  // Wypychanie w lewo poza krawedz PIPE_E_H1 (X=1404, Y=260)
  const pLeftPipe = createPlayerInstance({ isIntro: false });
  pLeftPipe.x = 1418;
  pLeftPipe.y = 260 - pLeftPipe.h;
  pLeftPipe.vx = -12;
  pLeftPipe.airVx = -12;
  pLeftPipe.vy = -3.5;
  pLeftPipe.isJumping = true;
  pLeftPipe.staggerTimer = 22;
  pLeftPipe.staggerLanded = false;
  for (let i = 0; i < 35; i++) {
    updatePlayer(null, null, 2400, null, null, pLeftPipe);
    checkPlayerPlatformLanding(pLeftPipe, 2400);
  }
  assert.ok(pLeftPipe.x < 1380, `Wypchnieta postac musi wyleciec poza X=1404 (x=${pLeftPipe.x.toFixed(1)})`);
  assert.strictEqual(pLeftPipe.onGround, false, 'Po wypchnieciu poza X=1404 postac nie moze stac w powietrzu');

  console.log('PASS: Krawedzie rur nie blokuja spadania ani wypychania.');
}

console.log('--- TEST 9: Stary zawor awaryjny ARENA_2_VALVE wygaszony (brak reakcji na starym miejscu X=2280, kwas CALM) ---');
{
  arena2.reset();
  assert.strictEqual(ARENA_2_VALVE.state, 'DISABLED', 'Stary zawor po resecie musi byc DISABLED');
  assert.strictEqual(ARENA_2_VALVE.disabled, true, 'Stary zawor musi miec flage disabled = true');
  assert.strictEqual(ACID_SURGE_SYSTEM.state, 'CALM', 'Kwas po resecie musi byc CALM');
  assert.ok(ACID_SURGE_SYSTEM.currentY >= 2400, 'Poziom kwasu musi byc bezpiecznie ponizej dna mapy');

  const hitOldPos = arena2.onBulletHit({
    prevX: 2230,
    prevY: 1322,
    x: 2310,
    y: 1322,
    vx: 40,
    vy: 0,
    damage: 45
  });
  assert.strictEqual(hitOldPos, false, 'Stara pozycja zaworu (2280, 1322) nie przechwytuje pociskow');
  assert.strictEqual(ACID_SURGE_SYSTEM.state, 'CALM', 'Kwas pozostaje w stanie CALM');

  const expOldPos = arena2.onExplosion(2280, 1322, 120);
  assert.strictEqual(expOldPos, false, 'Stara pozycja zaworu nie reaguje na wybuch');
  assert.strictEqual(ACID_SURGE_SYSTEM.state, 'CALM', 'Wybuch nie odpala przyplywu kwasu');
  console.log('PASS: Stary zawor awaryjny i przyplyw kwasu pozostaja wygaszone.');
}

console.log('--- TEST 10: Wywiew centralny i gejzery pary wygaszone (zero sil i zero renderu) ---');
{
  arena2.reset();

  const pTurb = makePlayer(1760, 1400, { vy: 2.0, onGround: false, isJumping: true });
  const imp = getArena2AirflowImpulse(pTurb);
  assert.strictEqual(imp.active, false, 'Wywiew cisnieniowy musi byc nieaktywny po wygaszeniu');
  assert.strictEqual(imp.type, 'NONE', 'Typ impulsu musi byc NONE');
  assert.strictEqual(arena2.applyAirflowForces(pTurb, 1 / 60), false, 'applyAirflowForces musi zwracac false');

  assert.strictEqual(ARENA_2_STEAM_VENTS.length, 0, 'Stare gejzery pary zostaly usuniete');
  assert.strictEqual(isDockSteamGeyserActive(null), false);
  console.log('PASS: Wywiew centralny i gejzery pary sa wygaszone.');
}

console.log('--- TEST 11: Cykl przyplywu kwasu wygaszony (staly stan CALM, brak NaN) ---');
{
  arena2.reset();
  const nearPlayer = makePlayer(1880, 2248, { isJetpacking: true, vx: 2.0 });
  for (let step = 0; step < 120; step++) {
    updateArena2(0.1, [nearPlayer]);
    assert.strictEqual(ACID_SURGE_SYSTEM.state, 'CALM', 'Stan kwasu musi pozostac CALM');
    assert.ok(Number.isFinite(ACID_SURGE_SYSTEM.currentY) && ACID_SURGE_SYSTEM.currentY >= 2400, 'currentY musi pozostac skonczone i ponizej dna mapy');
    assert.strictEqual(ACID_SURGE_SYSTEM.sluiceOpen, 0, 'sluiceOpen musi wynosic 0');
    assert.strictEqual(ACID_SURGE_SYSTEM.sluiceStreamIntensity, 0, 'sluiceStreamIntensity musi wynosic 0');
    assert.strictEqual(ACID_SURGE_SYSTEM.vortexIntensity, 0, 'vortexIntensity musi wynosic 0');
    assert.strictEqual(ACID_SURGE_SYSTEM.turbinePower, 0, 'turbinePower musi wynosic 0');
  }
  assert.strictEqual(_nearSurfaceSteamPool.length, 0, 'Pula oparow nad tafla kwasu jest wygaszona');
  console.log('PASS: Cykl kwasu pozostaje stabilnie nieaktywny (CALM, bez NaN, bez alokacji).');
}

console.log('--- TEST 12: Brak falszywego wyzwalania EVADE_HAZARD u botow przez wygaszony kwas ---');
{
  arena2.reset();

  const testBot = createBotInstance(0, true);
  applyBotClassAndConfig(testBot, 'STRIKER', 'ORANGE');
  testBot.x = 520;
  testBot.y = 1600 - 70;
  testBot.onGround = true;
  testBot.jetFuel = 100;

  const esc = evaluateArena2AcidEscapeTarget(testBot, arena2, null);
  assert.strictEqual(esc.shouldEscape, false, 'Bot przy wygaszonym kwasie nie moze wlaczac ucieczki');

  updateBotBrain(null, null, 2400, null, testBot, [testBot]);
  assert.notStrictEqual(testBot._brain.state, 'EVADE_HAZARD', 'Maszyna stanow bota nie moze wchodzic w EVADE_HAZARD przez wygaszony kwas');
  console.log('PASS: Boty nie wyzwalaja EVADE_HAZARD dla wygaszonego kwasu.');
}

console.log('--- TEST 13: Kolejnosc renderu 2D v6 (9-arg drawImage dla 7 modulow WebP + fallback, 0 naruszen GPU) ---');
{
  const makeRenderSpy = () => {
    const counts = {
      save: 0, restore: 0, drawImage: 0, non9ArgDrawImage: 0,
      fillRect: 0, clip: 0, createPattern: 0, createRadialGradient: 0, createLinearGradient: 0
    };
    const drawImageCalls = [];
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
      drawImage(...args) {
        counts.drawImage++;
        if (args.length !== 9) counts.non9ArgDrawImage++;
        drawImageCalls.push(args);
      },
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
    return { ctx, counts, drawImageCalls, getBadGpu: () => badGpu };
  };

  const cam = { x: 0, y: 0, zoom: 1, viewWidth: 1920, viewHeight: 1080 };
  const v1Render = getArena2ValveState('V1');
  v1Render.isOn = true;
  v1Render.cooldown = 0.9;
  v1Render.flashTimer = 0.15;

  // 13A. Tryb zaladowanych 7 modulow WebP (domyslny mock Image ma complete=true, naturalWidth=128)
  const status = getArena2PipeAssetsStatus();
  assert.strictEqual(
    status.solidHReady && status.solidVReady && status.fittingsAtlasReady &&
    status.bgRiserReady && status.tunnelClosedReady && status.tunnelMouthReady && status.valveUnitReady,
    true,
    'Wszystkie 7 modulow WebP Areny 2 musza byc zarejestrowane i gotowe'
  );

  const bgSpy = makeRenderSpy();
  arena2.drawBackground(bgSpy.ctx, cam);
  assert.strictEqual(bgSpy.counts.save, bgSpy.counts.restore, 'drawBackground musi zachowac bilans save === restore');
  assert.ok(bgSpy.counts.drawImage > 20, 'drawBackground musi kafelkowac moduly WebP przez 9-arg drawImage');
  assert.strictEqual(bgSpy.counts.non9ArgDrawImage, 0, 'Kazde wywolanie drawImage w drawBackground musi byc 9-argumentowe');
  assert.strictEqual(bgSpy.counts.clip + bgSpy.counts.createPattern + bgSpy.counts.createRadialGradient + bgSpy.counts.createLinearGradient + bgSpy.getBadGpu(), 0, 'Zero zakazanych operacji GPU w drawBackground');

  // Sprawdzenie klatki ON zaworu V1 (sx=88) oraz OFF innych zaworow (sx=0)
  const valveOnCalls = bgSpy.drawImageCalls.filter(a => a[0]?.src?.includes('pipe_valve_unit.webp') && a[1] === 88);
  const valveOffCalls = bgSpy.drawImageCalls.filter(a => a[0]?.src?.includes('pipe_valve_unit.webp') && a[1] === 0);
  assert.ok(valveOnCalls.length >= 1, 'Wlaczony zawor V1 musi pobierac klatke sx=88 z pipe_valve_unit.webp');
  assert.ok(valveOffCalls.length >= 1, 'Wylaczone zawory musza pobierac klatke sx=0 z pipe_valve_unit.webp');
  resetArena2Valves();

  const fgSpy = makeRenderSpy();
  arena2.draw(fgSpy.ctx, cam);
  assert.strictEqual(fgSpy.counts.save, fgSpy.counts.restore, 'drawForeground musi zachowac bilans save === restore');
  assert.ok(fgSpy.counts.drawImage >= 10, 'drawForeground musi rysowac zamkniete tunele, kolnierze i spawy przez 9-arg drawImage');
  assert.strictEqual(fgSpy.counts.non9ArgDrawImage, 0, 'Kazde wywolanie drawImage w drawForeground musi byc 9-argumentowe');
  assert.strictEqual(fgSpy.counts.clip + fgSpy.counts.createPattern + fgSpy.counts.createRadialGradient + fgSpy.counts.createLinearGradient + fgSpy.getBadGpu(), 0, 'Zero zakazanych operacji GPU w drawForeground');

  // 13B. Tryb fallback (brak zaladowanych obrazow -> lekki fillRect bez bledow)
  setArena2PipeAssetsForTest({
    solidH: { complete: false, naturalWidth: 0 },
    solidV: { complete: false, naturalWidth: 0 },
    fittingsAtlas: { complete: false, naturalWidth: 0 },
    bgRiser: { complete: false, naturalWidth: 0 },
    tunnelClosed: { complete: false, naturalWidth: 0 },
    tunnelMouth: { complete: false, naturalWidth: 0 },
    valveUnit: { complete: false, naturalWidth: 0 }
  });
  const bgFallbackSpy = makeRenderSpy();
  arena2.drawBackground(bgFallbackSpy.ctx, cam);
  assert.strictEqual(bgFallbackSpy.counts.save, bgFallbackSpy.counts.restore);
  assert.ok(bgFallbackSpy.counts.fillRect > 20, 'Fallback drawBackground musi rysowac lekkim fillRect');
  assert.strictEqual(bgFallbackSpy.counts.clip + bgFallbackSpy.counts.createPattern + bgFallbackSpy.counts.createRadialGradient + bgFallbackSpy.counts.createLinearGradient + bgFallbackSpy.getBadGpu(), 0);

  const fgFallbackSpy = makeRenderSpy();
  arena2.draw(fgFallbackSpy.ctx, cam);
  assert.strictEqual(fgFallbackSpy.counts.save, fgFallbackSpy.counts.restore);
  assert.strictEqual(fgFallbackSpy.counts.drawImage, 0, 'Fallback drawForeground nie wywoluje drawImage gdy obrazy nie sa gotowe');
  assert.ok(fgFallbackSpy.counts.fillRect > 20, 'Fallback drawForeground musi rysowac lekkim fillRect');
  assert.strictEqual(fgFallbackSpy.counts.clip + fgFallbackSpy.counts.createPattern + fgFallbackSpy.counts.createRadialGradient + fgFallbackSpy.counts.createLinearGradient + fgFallbackSpy.getBadGpu(), 0);
  setArena2PipeAssetsForTest(null);

  console.log('PASS: Architektura labiryntu v6 (9-arg drawImage 7x WebP + fallback fillRect) rysuje sie z 0 naruszeniami GPU.');
}

console.log('--- TEST 14: Pionowa rura PIPE_E_V1 blokuje poziomy ruch, a wlaz T1 (160 px) przepuszcza w dol/gore ---');
{
  switchArena('arena-2');
  deathmatchState.matchPhase = 'ACTIVE';
  deathmatchState.countdownTimer = 0;

  // 14A. Pozioma kolizja ze sciana pionowej rury PIPE_E_V1 (x=2320..2376, y=316..960)
  const pWall = createPlayerInstance({ isIntro: false });
  pWall.x = 2285;
  pWall.y = 500;
  pWall.vy = 0;
  pWall.onGround = false;
  for (let i = 0; i < 15; i++) {
    updatePlayer({ left: false, right: true, up: false, down: false }, null, 2400, null, null, pWall);
    checkPlayerPlatformLanding(pWall, 2400);
  }
  assert.ok(pWall.x + pWall.w <= 2321, `Pionowa rura PIPE_E_V1 musi blokowac ruch poziomy (right=${(pWall.x + pWall.w).toFixed(1)})`);

  // 14B. Wlot/spadanie przez gorny wlaz tunelu T1 (X=520..680, Y=840) do wnetrza na podloge Y=1008
  const pHatch = makePlayer(588, 790, { vy: 6.0, onGround: false, isJumping: true });
  for (let f = 0; f < 40; f++) {
    pHatch.y += pHatch.vy;
    pHatch.vy += 0.38;
    checkPlayerPlatformLanding(pHatch, 2400);
    if (pHatch.onGround) break;
  }
  assert.strictEqual(pHatch.onGround, true, 'Postac wpadajaca przez otwarty wlaz T1 musi stanac na dnie tunelu (Y=1008)');
  assert.ok(Math.abs((pHatch.y + pHatch.h) - 1008) <= 3, `Stopy w tunelu T1 musza byc na 1008 (jest ${(pHatch.y + pHatch.h).toFixed(1)})`);
  console.log('PASS: Pionowe rury blokuja ruch, a wlazy tuneli przepuszczaja postacie.');
}

console.log('--- TEST 15: Statyczna obudowa zaworu VALVE_V1 (ARENA_2_COVERS) — blokuje ruch, daje wskok, zatrzymuje pociski i bot przeskakuje ---');
{
  switchArena('arena-2');
  deathmatchState.matchPhase = 'ACTIVE';
  deathmatchState.countdownTimer = 0;
  const valveV1 = ARENA_PLATFORMS.find(p => p && p.id === 'VALVE_V1');
  assert.ok(valveV1, 'VALVE_V1 musi istniec w ARENA_PLATFORMS');

  // 15A. Blokada pozioma na PIPE_B_H1 (y=560), przed VALVE_V1 (x=560, y=512, w=88, h=48)
  const walker = createPlayerInstance({ isIntro: false });
  walker.x = valveV1.x - walker.w - 8;
  walker.y = (valveV1.y + valveV1.h) - walker.h;
  walker.onGround = true;
  walker.currentGroundY = valveV1.y + valveV1.h;
  walker.currentPlatform = ARENA_PLATFORMS.find(pl => pl.id === 'PIPE_B_H1');
  for (let i = 0; i < 20; i++) {
    updatePlayer({ left: false, right: true, up: false, down: false }, null, 2400, null, null, walker);
    checkPlayerPlatformLanding(walker, 2400);
  }
  assert.ok(walker.x + walker.w <= valveV1.x + 1, `Postac nie moze przejsc poziomo przez VALVE_V1 (right=${(walker.x + walker.w).toFixed(1)}, valveX=${valveV1.x})`);

  // 15B. Wskok na obudowe zaworu
  const jumper = createPlayerInstance({ isIntro: false });
  jumper.x = valveV1.x + 28;
  jumper.y = valveV1.y - jumper.h - 40;
  jumper.vy = 2;
  for (let i = 0; i < 20; i++) {
    jumper.y += jumper.vy;
    jumper.vy += 0.38;
    checkPlayerPlatformLanding(jumper, 2400);
    if (jumper.onGround) break;
  }
  assert.strictEqual(jumper.onGround, true, 'Postac musi moc stanac na gorze obudowy VALVE_V1');
  assert.ok(Math.abs((jumper.y + jumper.h) - valveV1.y) <= 3, `Stopy musza stac na wierzchu VALVE_V1 (${valveV1.y})`);

  // 15C. Blokowanie pocisku
  const covHit = checkRayObstacleCollision(valveV1.x - 60, valveV1.y + valveV1.h * 0.5, valveV1.x + valveV1.w + 60, valveV1.y + valveV1.h * 0.5, 2400, null, { weaponId: 'AK47' });
  assert.ok(covHit && covHit.hit, 'Pocisk musi zatrzymac sie na obudowie VALVE_V1');
  assert.ok(Math.abs(covHit.x - valveV1.x) <= 2, `Pocisk musi trafic lewa sciane VALVE_V1 (hitX=${covHit.x.toFixed(1)}, valveX=${valveV1.x})`);

  // 15D. Wykrywanie skoku bota nad niska oslona
  const botNearCov = makePlayer(valveV1.x - 36, (valveV1.y + valveV1.h) - 70, { onGround: true, isJumping: false });
  assert.strictEqual(shouldBotJumpOverLowCover(botNearCov, 1), true, 'Bot podchodzacy do VALVE_V1 musi wykryc skok przez przeszkode');
  console.log('PASS: Obudowy zaworow V1-V5 sa twardymi oslonami kolizyjnymi.');
}

console.log('--- TEST 16: Strzelane zawory-przelaczniki V1-V5 (przelaczanie, blokada cooldown 1.5s, eksplozja, reset) ---');
{
  arena2.reset();
  assert.strictEqual(ARENA_2_VALVE_STATES.length, 5, 'Musi byc dokladnie 5 stanow zaworow V1-V5');

  // 16A. Poczatkowy stan isOn === false dla wszystkich 5 zaworow
  for (const id of ['V1', 'V2', 'V3', 'V4', 'V5']) {
    const st = getArena2ValveState(id);
    assert.ok(st, `Stan zaworu ${id} musi istniec`);
    assert.strictEqual(st.isOn, false, `Zawor ${id} na starcie musi miec isOn === false`);
    assert.strictEqual(st.cooldown, 0, `Zawor ${id} na starcie musi miec cooldown === 0`);
  }

  // 16B. Przelaczenie kazdego z 5 zaworow V1-V5 strzalem (szybki pocisk przechodzacy przez 88x48)
  for (const id of ['V1', 'V2', 'V3', 'V4', 'V5']) {
    const st = getArena2ValveState(id);
    const cy = st.y + st.h * 0.5;
    const hit = handleArena2BulletHit({
      prevX: st.x - 60,
      prevY: cy,
      x: st.x + st.w + 60,
      y: cy,
      vx: 120,
      vy: 0,
      damage: 25
    });
    assert.strictEqual(hit, true, `Pocisk przez zawor ${id} musi trafic i zatrzymac sie`);
    assert.strictEqual(st.isOn, true, `Zawor ${id} po pierwszym trafieniu musi przelaczyc sie na ON`);
    assert.strictEqual(st.cooldown, 1.5, `Zawor ${id} musi ustawic cooldown = 1.5 s`);
    assert.ok(st.flashTimer > 0.2, `Zawor ${id} musi uruchomic flashTimer`);
  }

  // 16C. Brak ponownego przelaczenia w trakcie cooldown (dt = 0.2 s)
  updateArena2Valves(0.2);
  const v1 = getArena2ValveState('V1');
  assert.ok(v1.cooldown > 1.2 && v1.cooldown < 1.4, `Po 0.2s cooldown V1 powinien wynosic ~1.3s (jest ${v1.cooldown})`);
  const hitDuringCd = handleArena2BulletHit({
    prevX: v1.x - 20,
    prevY: v1.y + v1.h * 0.5,
    x: v1.x + v1.w + 20,
    y: v1.y + v1.h * 0.5,
    damage: 25
  });
  assert.strictEqual(hitDuringCd, true, 'Zawor w trakcie cooldown nadal blokuje pocisk jako fizyczna oslona');
  assert.strictEqual(v1.isOn, true, 'Drugi strzal w trakcie cooldown nie moze przelaczyc V1');

  // 16D. Ponowne przelaczenie na false po uplywie cooldown (updateArena2Valves(1.6))
  updateArena2Valves(1.6);
  assert.strictEqual(v1.cooldown, 0, 'Po 1.6s cooldown V1 musi spasc do 0');
  const hitAfterCd = handleArena2BulletHit({
    x: v1.x + v1.w * 0.5,
    y: v1.y + v1.h * 0.5,
    damage: 25
  });
  assert.strictEqual(hitAfterCd, true);
  assert.strictEqual(v1.isOn, false, 'Po uplywie cooldown trafienie musi przelaczyc V1 z powrotem na OFF');

  // 16E. Przelaczenie eksplozja
  updateArena2Valves(1.6);
  const expHit = handleArena2Explosion(v1.x + v1.w * 0.5, v1.y + v1.h * 0.5, 100);
  assert.strictEqual(expHit, true, 'Eksplozja w zasiegu V1 musi trafic zawor');
  assert.strictEqual(v1.isOn, true, 'Eksplozja musi przelaczyc V1 na ON');

  // 16F. Pelny reset zaworow
  resetArena2Valves();
  for (const id of ['V1', 'V2', 'V3', 'V4', 'V5']) {
    const st = getArena2ValveState(id);
    assert.strictEqual(st.isOn, false, `Po resetArena2Valves() zawor ${id} musi wrocic do OFF`);
    assert.strictEqual(st.cooldown, 0, `Po resetArena2Valves() cooldown ${id} musi wynosic 0`);
    assert.strictEqual(st.flashTimer, 0, `Po resetArena2Valves() flashTimer ${id} musi wynosic 0`);
  }
  console.log('PASS: Wszystkie 5 zaworow V1-V5 przelacza sie poprawnie z blokada cooldown 1.5s i resetem.');
}

console.log('--- TEST 17: Zamkniete rury T1-T6 w foreground + rentgen wylacznie dla lokalnego gracza ---');
{
  arena2.reset();
  assert.strictEqual(ACID_SURGE_SYSTEM.disabled, true, 'ACID_SURGE_SYSTEM.disabled pozostaje true w 1D');

  const localPlayer = makePlayer(420, 938, {
    isBot: false,
    isRemote: false,
    isJetpacking: true,
    aimAngle: 0.25,
    facing: 1
  });
  const outsidePlayer = makePlayer(420, 840 - 72, {
    isBot: false,
    isRemote: false,
    facing: 1
  });
  const enemyBotInTunnel = makePlayer(460, 938, {
    isBot: true,
    isRemote: false,
    facing: -1
  });
  const remoteEnemyInTunnel = makePlayer(500, 938, {
    isBot: false,
    isRemote: true,
    facing: -1
  });
  const deadLocalInTunnel = makePlayer(420, 938, {
    isBot: false,
    isRemote: false,
    isDead: true,
    hp: 0
  });

  // 17A. Test widocznosci rentgenu (helper)
  assert.strictEqual(isEntityInsideArena2Tunnel(localPlayer), true, 'Lokalny gracz w T1 musi przecinac AABB tunelu');
  assert.strictEqual(shouldRenderTunnelXrayForEntity(localPlayer, localPlayer), true, 'Lokalny gracz wewnatrz T1 musi dostac rentgen');
  assert.strictEqual(shouldRenderTunnelXrayForEntity(outsidePlayer, outsidePlayer), false, 'Lokalny gracz stojacy NA rurze T1 nie moze dostac rentgenu');
  assert.strictEqual(shouldRenderTunnelXrayForEntity(deadLocalInTunnel, deadLocalInTunnel), false, 'Martwy lokalny gracz nie moze dostac rentgenu');
  assert.strictEqual(shouldRenderTunnelXrayForEntity(enemyBotInTunnel, localPlayer), false, 'Bot wewnatrz T1 NIE moze dostac rentgenu');
  assert.strictEqual(shouldRenderTunnelXrayForEntity(remoteEnemyInTunnel, localPlayer), false, 'Zdalny wrog wewnatrz T1 NIE moze dostac rentgenu');
  assert.strictEqual(shouldRenderTunnelXrayForEntity(makePlayer(480, 938), localPlayer), false, 'Inny gracz != localPlayer wewnatrz T1 NIE moze dostac rentgenu');

  // Czesciowe wejscie w T5 (granica wlotu)
  const partialT5 = makePlayer(2608, 600, { isBot: false, isRemote: false });
  assert.strictEqual(shouldRenderTunnelXrayForEntity(partialT5, partialT5), true, 'Czesciowe przeciecie wlotu T5 musi wlaczyc rentgen lokalnego gracza');

  // 17B. Rygor GPU foreground (9-arg drawImage + rentgen lokalnego gracza oraz brak rentgenu gdy gracz jest poza tunelem)
  const makeFgSpy = () => {
    const counts = {
      save: 0, restore: 0, fillRect: 0, strokeRect: 0,
      arc: 0, lineTo: 0, drawImage: 0, non9ArgDrawImage: 0,
      clip: 0, createPattern: 0, createRadialGradient: 0, createLinearGradient: 0
    };
    const drawImageCalls = [];
    let badGpu = 0;
    const base = {
      canvas: { width: 1920, height: 1080 },
      save() { counts.save++; },
      restore() { counts.restore++; },
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() { counts.lineTo++; },
      arc() { counts.arc++; },
      fill() {},
      stroke() {},
      fillRect() { counts.fillRect++; },
      strokeRect() { counts.strokeRect++; },
      drawImage(...args) {
        counts.drawImage++;
        if (args.length !== 9) counts.non9ArgDrawImage++;
        drawImageCalls.push(args);
      },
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
    return { ctx, counts, drawImageCalls, getBadGpu: () => badGpu };
  };

  const cam = { x: 0, y: 0, zoom: 1, viewWidth: 1920, viewHeight: 1080 };
  const spyWithXray = makeFgSpy();
  drawArena2Foreground(spyWithXray.ctx, cam, localPlayer);
  assert.strictEqual(spyWithXray.counts.save, spyWithXray.counts.restore, 'Foreground z rentgenem musi miec bilans save === restore');
  assert.ok(spyWithXray.counts.drawImage >= 10, 'Foreground musi rysowac zamkniete rury T1-T6, kolnierze i spawy przez 9-arg drawImage');
  assert.strictEqual(spyWithXray.counts.non9ArgDrawImage, 0);
  // Sprawdzenie wyciecia wlazu top (sy=32, sh=168) oraz spawu na T1 (340, 784)
  const hatchTopSlice = spyWithXray.drawImageCalls.find(a => a[0]?.src?.includes('pipe_tunnel_closed.webp') && a[2] === 32 && a[4] === 168);
  const weldT1 = spyWithXray.drawImageCalls.find(a => a[0]?.src?.includes('pipe_fittings_atlas.webp') && a[1] === 112 && a[2] === 112 && a[5] === 340 && a[6] === 784);
  assert.ok(hatchTopSlice, 'Odcinek gornego wlazu musi wycinac sy=32, sh=168 z pipe_tunnel_closed.webp');
  assert.ok(weldT1, 'Spaw B-V1 na dachu T1 musi byc rysowany z WELD_TUNNEL_TOP na (340, 784)');
  assert.ok(spyWithXray.counts.strokeRect >= 1, 'Rentgen musi rysowac obrys tulowia');
  assert.ok(spyWithXray.counts.arc >= 2 && spyWithXray.counts.lineTo >= 4, 'Rentgen musi rysowac glowe, nogi, linie celowania i jetpack');
  assert.strictEqual(
    spyWithXray.counts.clip + spyWithXray.counts.createPattern + spyWithXray.counts.createRadialGradient + spyWithXray.counts.createLinearGradient + spyWithXray.getBadGpu(),
    0,
    'Zero zakazanych operacji GPU przy renderze zamknietych rur WebP + rentgenu'
  );

  // Gdy lokalny gracz jest poza tunelem (mimo ze bot jest w srodku), rentgen sie nie rysuje
  const prevWindowPlayer = globalThis.window.player;
  globalThis.window.player = outsidePlayer;
  const spyOutside = makeFgSpy();
  arena2.draw(spyOutside.ctx, cam);
  globalThis.window.player = prevWindowPlayer;

  assert.strictEqual(spyOutside.counts.save, spyOutside.counts.restore);
  assert.strictEqual(spyOutside.counts.arc, 0, 'Poza tunelem nie wolno rysowac glowy rentgenowskiej');
  assert.strictEqual(spyOutside.counts.lineTo, 0, 'Poza tunelem nie wolno rysowac linii celowania rentgena');
  console.log('PASS: Zamkniete rury T1-T6 (9-arg drawImage WebP), spawy, strefy air_h oraz rentgen lokalnego gracza dzialaja z 0 naruszeniami GPU.');
}

console.log('--- TEST 18: Fizyka ciagow powietrza V1, V3, V4 oraz bezalokacyjne smugi w renderer.js ---');
{
  switchArena('arena-2');
  arena2.reset();
  deathmatchState.matchPhase = 'ACTIVE';
  deathmatchState.countdownTimer = 0;

  // 18A. Gdy V1, V3, V4 sa OFF: brak impulsu i brak modyfikacji predkosci
  const pT1Off = makePlayer(420, 938, { vx: 1.5, vy: 0.5 });
  const pT5Off = makePlayer(2900, 638, { vx: -1.2, vy: 0.4 });
  const pV3Off = makePlayer(1760, 1800, { vx: 0.3, vy: 2.0 });
  for (const p of [pT1Off, pT5Off, pV3Off]) {
    const imp = getArena2AirflowImpulse(p);
    assert.strictEqual(imp.active, false, 'Przy wylaczonych zaworach getArena2AirflowImpulse musi zwracac active === false');
    assert.strictEqual(imp.type, 'NONE');
    const prevVx = p.vx;
    const prevVy = p.vy;
    assert.strictEqual(applyArena2AirflowForces(p, 1 / 60), false, 'Przy wylaczonych zaworach applyArena2AirflowForces musi zwracac false');
    assert.strictEqual(p.vx, prevVx, 'Predkosc vx nie moze sie zmienic przy wylaczonym zaworze');
    assert.strictEqual(p.vy, prevVy, 'Predkosc vy nie moze sie zmienic przy wylaczonym zaworze');
  }

  // 18B. V1 ON: ciag poziomy w prawo (+X) wewnatrz T1 (256..884, 880..1000), respektowanie limitu predkosci i brak poza T1
  const v1 = getArena2ValveState('V1');
  v1.isOn = true;
  const pT1 = makePlayer(340, 938, { vx: 0, vy: 0, onGround: true, isJumping: false });
  const impV1 = getArena2AirflowImpulse(pT1);
  assert.strictEqual(impV1.active, true, 'V1 ON musi aktywowac ciag wewnatrz T1');
  assert.strictEqual(impV1.type, 'air_h');
  assert.ok(impV1.ax > 0 && impV1.dirX === 1, 'V1 musi pchac w prawo (+X)');

  for (let f = 0; f < 30; f++) {
    assert.strictEqual(applyArena2AirflowForces(pT1, 1 / 60), true);
  }
  assert.ok(pT1.vx > 8.0 && pT1.vx <= impV1.maxHorizSpeed + 1e-6, `V1 musi przyspieszyc w prawo z poszanowaniem limitu (vx=${pT1.vx.toFixed(2)})`);

  // Poza T1 (na dachu T1 oraz poza wylotem) brak impulsu
  assert.strictEqual(getArena2AirflowImpulse(makePlayer(420, 840 - 72)).active, false, 'Na dachu T1 nie moze dzialac ciag V1');
  assert.strictEqual(getArena2AirflowImpulse(makePlayer(920, 938)).active, false, 'Poza wylotem T1 nie moze dzialac ciag V1');

  // 18C. V4 ON: ciag poziomy w lewo (-X) wewnatrz T5 (2636..3284, 580..700), respektowanie limitu predkosci
  const v4 = getArena2ValveState('V4');
  v4.isOn = true;
  const pT5 = makePlayer(3100, 638, { vx: 0, vy: 0, onGround: true, isJumping: false });
  const impV4 = getArena2AirflowImpulse(pT5);
  assert.strictEqual(impV4.active, true, 'V4 ON musi aktywowac ciag wewnatrz T5');
  assert.strictEqual(impV4.type, 'air_h');
  assert.ok(impV4.ax < 0 && impV4.dirX === -1, 'V4 musi pchac w lewo (-X)');

  for (let f = 0; f < 30; f++) {
    assert.strictEqual(applyArena2AirflowForces(pT5, 1 / 60), true);
  }
  assert.ok(pT5.vx < -8.0 && pT5.vx >= -impV4.maxHorizSpeed - 1e-6, `V4 musi przyspieszyc w lewo z poszanowaniem limitu (vx=${pT5.vx.toFixed(2)})`);
  assert.strictEqual(getArena2AirflowImpulse(makePlayer(2900, 540 - 72)).active, false, 'Na dachu T5 nie moze dzialac ciag V4');

  // 18D. V3 ON: pionowa winda z FLOOR (Y=2320) do T3 (Y<=1368) z centrowaniem do X=1780 i miekkim tlumieniem Y<1310
  const v3 = getArena2ValveState('V3');
  v3.isOn = true;

  const pShaft = createPlayerInstance({ isIntro: false });
  pShaft.x = 1720; // centerX = 1732..1735 (na lewo od osi 1780)
  pShaft.y = 2320 - pShaft.h;
  pShaft.vx = 0;
  pShaft.vy = 0;
  pShaft.onGround = true;
  pShaft.isJumping = false;
  pShaft.currentGroundY = 2320;
  pShaft.currentPlatform = ARENA_PLATFORMS.find(pl => pl.id === 'FLOOR');

  const startCenterX = pShaft.x + pShaft.w * 0.5;
  const impV3 = getArena2AirflowImpulse(pShaft);
  assert.strictEqual(impV3.active, true, 'V3 ON musi aktywowac winde na podlodze szybu');
  assert.strictEqual(impV3.type, 'air_v');
  assert.ok(impV3.ay < -0.5, 'V3 musi nadawac przyspieszenie w gore (-Y) silniejsze od grawitacji');
  assert.ok(impV3.ax > 0, 'Po lewej od osi 1780 V3 musi delikatnie centrowac w prawo');

  let enteredT3Frame = -1;
  let minYReached = pShaft.y;
  for (let f = 0; f < 140; f++) {
    updateArena2(1 / 60, [pShaft]);
    updatePlayer(null, null, 2400, null, null, pShaft);
    checkPlayerPlatformLanding(pShaft, 2400);
    if (pShaft.y < minYReached) minYReached = pShaft.y;
    if (enteredT3Frame < 0 && (pShaft.y + pShaft.h) <= 1368) {
      enteredT3Frame = f;
    }
  }
  const endCenterX = pShaft.x + pShaft.w * 0.5;
  assert.ok(enteredT3Frame >= 70 && enteredT3Frame <= 125, `Winda V3 powinna uniesc postac do T3 w ok. 1.4-1.8s (frame=${enteredT3Frame})`);
  assert.ok(Math.abs(endCenterX - 1780) < Math.abs(startCenterX - 1780), `V3 powinno przyblizyc postac do osi 1780 (${startCenterX.toFixed(1)} -> ${endCenterX.toFixed(1)})`);
  assert.ok(minYReached >= 1232, `Miekkie tlumienie V3 nie moze wbic postaci w sufit T3 Y=1232 (minY=${minYReached.toFixed(1)})`);
  assert.ok(ARENA_2_AIRFLOW_STATE.airflowAnimTime > 2.0, 'updateArena2Valves musi inkrementowac airflowAnimTime');

  // 18E. Audyt mobilnego GPU w renderer.js z wlaczonymi V1, V3, V4 (obie kamery: T1/V3 oraz T5)
  const makeGpuSpy = () => {
    const counts = {
      save: 0, restore: 0, fillRect: 0, strokeRect: 0,
      arc: 0, lineTo: 0, drawImage: 0, non9ArgDrawImage: 0,
      clip: 0, createPattern: 0, createRadialGradient: 0, createLinearGradient: 0
    };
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
      lineTo() { counts.lineTo++; },
      quadraticCurveTo() {},
      arc() { counts.arc++; },
      ellipse() {},
      fill() {},
      stroke() {},
      fillRect() { counts.fillRect++; },
      strokeRect() { counts.strokeRect++; },
      fillText() {},
      drawImage(...args) {
        counts.drawImage++;
        if (args.length !== 9) counts.non9ArgDrawImage++;
      },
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

  const prevWinPlayer = globalThis.window.player;
  globalThis.window.player = makePlayer(100, 200, { isBot: false, isRemote: false });

  const camLeftCenter = { x: 0, y: 700, zoom: 1, viewWidth: 1920, viewHeight: 1080 };
  const bgV3Spy = makeGpuSpy();
  arena2.drawBackground(bgV3Spy.ctx, camLeftCenter);
  assert.strictEqual(bgV3Spy.counts.save, bgV3Spy.counts.restore);
  assert.strictEqual(bgV3Spy.counts.non9ArgDrawImage, 0);
  assert.ok(bgV3Spy.counts.fillRect >= 10, 'drawBackground z V3 ON musi rysowac pionowe smugi fillRect');
  assert.strictEqual(
    bgV3Spy.counts.clip + bgV3Spy.counts.createPattern + bgV3Spy.counts.createRadialGradient + bgV3Spy.counts.createLinearGradient + bgV3Spy.getBadGpu(),
    0,
    'Zero zakazanych operacji GPU w drawBackground przy V1/V3/V4 ON'
  );

  const fgV1Spy = makeGpuSpy();
  arena2.draw(fgV1Spy.ctx, camLeftCenter);
  assert.strictEqual(fgV1Spy.counts.save, fgV1Spy.counts.restore);
  assert.strictEqual(fgV1Spy.counts.non9ArgDrawImage, 0);
  assert.ok(fgV1Spy.counts.fillRect >= 20, 'drawForeground z V1 ON musi rysowac smugi pancerza i wylotu T1');
  assert.strictEqual(fgV1Spy.counts.arc + fgV1Spy.counts.lineTo, 0, 'Smugi V1 nie moga uzywac arc/lineTo ani ujawniac wrogow');
  assert.strictEqual(
    fgV1Spy.counts.clip + fgV1Spy.counts.createPattern + fgV1Spy.counts.createRadialGradient + fgV1Spy.counts.createLinearGradient + fgV1Spy.getBadGpu(),
    0,
    'Zero zakazanych operacji GPU w drawForeground przy V1 ON'
  );

  const camEast = { x: 2100, y: 200, zoom: 1, viewWidth: 1920, viewHeight: 1080 };
  const fgV4Spy = makeGpuSpy();
  arena2.draw(fgV4Spy.ctx, camEast);
  assert.strictEqual(fgV4Spy.counts.save, fgV4Spy.counts.restore);
  assert.strictEqual(fgV4Spy.counts.non9ArgDrawImage, 0);
  assert.ok(fgV4Spy.counts.fillRect >= 20, 'drawForeground z V4 ON musi rysowac smugi pancerza i wylotu T5');
  assert.strictEqual(
    fgV4Spy.counts.clip + fgV4Spy.counts.createPattern + fgV4Spy.counts.createRadialGradient + fgV4Spy.counts.createLinearGradient + fgV4Spy.getBadGpu(),
    0,
    'Zero zakazanych operacji GPU w drawForeground przy V4 ON'
  );

  globalThis.window.player = prevWinPlayer;
  resetArena2Valves();
  assert.strictEqual(ARENA_2_AIRFLOW_STATE.airflowAnimTime, 0, 'resetArena2Valves musi zerowac airflowAnimTime');
  console.log('PASS: Fizyka ciagow V1, V3, V4 oraz bezalokacyjne smugi w renderer.js przeszly wszystkie testy i audyt GPU.');
}

console.log('--- TEST 19: Zrzuty kwasu V2 i V5 (warmup 0.4s, tick 14HP/0.35s, unikanie botow, audyt GPU) ---');
{
  resetArena2Valves();
  const v2 = getArena2ValveState('V2');
  const v5 = getArena2ValveState('V5');
  assert.ok(v2 && v5, 'Zawory V2 i V5 musza istniec');
  assert.strictEqual(getArena2HazardEscapeState().active, false, 'Stara panika EVADE_HAZARD musi pozostac nieaktywna');

  // 19A. Gdy V2 i V5 sa OFF: brak obrazen i getArena2AcidDripHazard.active === false
  const pV2 = makePlayer(592, 1600 - 72, { hp: 100, isRemote: false });
  const pV5 = makePlayer(3072, 1540 - 72, { hp: 100, isRemote: false });
  assert.strictEqual(getArena2AcidDripHazard(pV2.x, pV2.y, pV2.w, pV2.h, 36).active, false);
  assert.strictEqual(getArena2AcidDripHazard(pV5.x, pV5.y, pV5.w, pV5.h, 36).active, false);
  assert.strictEqual(applyArena2AcidDripDamage(pV2, 0.35), false);
  assert.strictEqual(applyArena2AcidDripDamage(pV5, 0.35), false);
  assert.strictEqual(pV2.hp, 100);
  assert.strictEqual(pV5.hp, 100);

  // 19B. Wlaczenie V2 -> warmup < 0.4: sygnalizuje active=true i isWarmup=true, brak obrazen, audyt GPU w fazie warmup
  v2.isOn = true;
  updateArena2Valves(0.15);
  const hzWarmup = getArena2AcidDripHazard(pV2.x, pV2.y, pV2.w, pV2.h, 36);
  assert.strictEqual(hzWarmup.active, true, 'W fazie warmup getArena2AcidDripHazard musi sygnalizowac active=true');
  assert.strictEqual(hzWarmup.valveId, 'V2');
  assert.strictEqual(hzWarmup.isWarmup, true, 'Dla warmup=0.15s isWarmup musi byc true');
  assert.strictEqual(applyArena2AcidDripDamage(pV2, 0.1), false, 'W fazie warmup struga nie moze zadawac obrazen');
  assert.strictEqual(pV2.hp, 100);

  const makeGpuSpyAcid = () => {
    const counts = {
      save: 0, restore: 0, fillRect: 0, strokeRect: 0,
      arc: 0, lineTo: 0, drawImage: 0, non9ArgDrawImage: 0,
      clip: 0, createPattern: 0, createRadialGradient: 0, createLinearGradient: 0
    };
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
      lineTo() { counts.lineTo++; },
      quadraticCurveTo() {},
      arc() { counts.arc++; },
      ellipse() {},
      fill() {},
      stroke() {},
      fillRect() { counts.fillRect++; },
      strokeRect() { counts.strokeRect++; },
      fillText() {},
      drawImage(...args) {
        counts.drawImage++;
        if (args.length !== 9) counts.non9ArgDrawImage++;
      },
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

  const camV2 = { x: 0, y: 900, zoom: 1, viewWidth: 1920, viewHeight: 1080 };
  const camV5 = { x: 2200, y: 900, zoom: 1, viewWidth: 1920, viewHeight: 1080 };
  v5.isOn = true;
  const spyWarmV2 = makeGpuSpyAcid();
  arena2.drawBackground(spyWarmV2.ctx, camV2);
  assert.strictEqual(spyWarmV2.counts.save, spyWarmV2.counts.restore);
  assert.strictEqual(spyWarmV2.counts.clip + spyWarmV2.counts.createPattern + spyWarmV2.counts.createRadialGradient + spyWarmV2.counts.createLinearGradient + spyWarmV2.getBadGpu(), 0);

  // 19C. Pelna struga po updateArena2Valves(0.45): tick 14 HP co 0.35s dla V2 i V5, brak dla poza strefa / isRemote / spawnShield
  updateArena2Valves(0.45);
  const hzFullV2 = getArena2AcidDripHazard(pV2.x, pV2.y, pV2.w, pV2.h, 0);
  const hzFullV5 = getArena2AcidDripHazard(pV5.x, pV5.y, pV5.w, pV5.h, 0);
  assert.strictEqual(hzFullV2.active, true);
  assert.strictEqual(hzFullV2.isWarmup, false);
  assert.strictEqual(hzFullV5.active, true);
  assert.strictEqual(hzFullV5.isWarmup, false);

  assert.strictEqual(applyArena2AirflowForces(pV2, 1 / 60), false, 'applyArena2AirflowForces musi wywolac obrazenia kwasu bez falszowania zwrotu air');
  assert.strictEqual(pV2.hp, 86, 'Pierwszy tick V2 powinien zadac 14 HP (100 -> 86)');
  assert.strictEqual(applyArena2AcidDripDamage(pV2, 0.2), false, 'Przed uplywem 0.35s kolejny tick nie moze wejsc');
  assert.strictEqual(pV2.hp, 86);
  assert.strictEqual(applyArena2AcidDripDamage(pV2, 0.16), true, 'Po 0.35s kolejny tick musi zadac 14 HP');
  assert.strictEqual(pV2.hp, 72);

  assert.strictEqual(applyArena2AcidDripDamage(pV5, 1 / 60), true, 'Pelna struga V5 musi zadawac 14 HP');
  assert.strictEqual(pV5.hp, 86);

  const pOutside = makePlayer(450, 1600 - 72, { hp: 100 });
  const pRemote = makePlayer(592, 1600 - 72, { hp: 100, isRemote: true });
  const pShield = makePlayer(592, 1600 - 72, { hp: 100, spawnProtectionTimer: 60 });
  assert.strictEqual(applyArena2AcidDripDamage(pOutside, 0.35), false);
  assert.strictEqual(applyArena2AcidDripDamage(pRemote, 0.35), false);
  assert.strictEqual(applyArena2AcidDripDamage(pShield, 0.35), false);
  assert.strictEqual(pOutside.hp, 100);
  assert.strictEqual(pRemote.hp, 100);
  assert.strictEqual(pShield.hp, 100);

  // Smierc po wielokrotnych tickach w V5
  for (let t = 0; t < 7; t++) {
    applyArena2AcidDripDamage(pV5, 0.35);
  }
  assert.strictEqual(pV5.isDead, true, 'Zablokowana w strudze V5 postac musi zginac po zsumowanych tickach');
  assert.strictEqual(pV5.hp, 0);

  // 19D. Natychmiastowe ustanie obrazen po wylaczeniu V2 (isOn = false)
  v2.isOn = false;
  assert.strictEqual(applyArena2AcidDripDamage(pV2, 0.35), false, 'Po wylaczeniu zaworu obrazenia musza natychmiast ustac');
  assert.strictEqual(pV2.hp, 72);

  // 19E. Unikanie aktywnych strug przez bota (V2 ON)
  v2.isOn = true;
  const botInStream = makePlayer(590, 1600 - 72, { isBot: true, onGround: true, isJumping: false });
  const keysIn = { left: false, right: true, up: false, down: false };
  assert.strictEqual(applyArena2AcidDripAvoidance(botInStream, keysIn, true, null), true);
  assert.strictEqual(keysIn.left, true, 'Bot po lewej od srodka V2 powinien uciekac w lewo');
  assert.strictEqual(keysIn.up, true, 'Bot w strudze powinien podskoczyc podczas ewakuacji');

  const botApproach = makePlayer(520, 1600 - 72, { isBot: true, onGround: true, isJumping: false });
  const keysApp = { left: false, right: true, up: false, down: false };
  assert.strictEqual(applyArena2AcidDripAvoidance(botApproach, keysApp, true, null), true);
  assert.strictEqual(keysApp.left, true, 'Bot zblizajacy sie od lewej do V2 powinien zawrocic');
  assert.strictEqual(keysApp.right, false);

  // 19F. Audyt GPU w pelnej strudze dla V2 i V5
  updateArena2Valves(0.45);
  for (const [label, cam] of [['V2', camV2], ['V5', camV5]]) {
    const spy = makeGpuSpyAcid();
    arena2.drawBackground(spy.ctx, cam);
    assert.strictEqual(spy.counts.save, spy.counts.restore, `Bilans save/restore w ${label}`);
    assert.strictEqual(spy.counts.non9ArgDrawImage, 0, `Tylko 9-arg drawImage w ${label}`);
    assert.ok(spy.counts.fillRect >= 15, `Struga i rozpryski ${label} musza rysowac fillRect`);
    assert.strictEqual(
      spy.counts.clip + spy.counts.createPattern + spy.counts.createRadialGradient + spy.counts.createLinearGradient + spy.getBadGpu(),
      0,
      `Zero zakazanych operacji GPU w pelnej strudze ${label}`
    );
  }

  resetArena2Valves();
  console.log('PASS: Zrzuty kwasu V2/V5 (warmup, obrazenia 14HP/0.35s, unikanie botow, audyt GPU) przeszly wszystkie testy.');
}

clearFlamethrowerState();
console.log('\n[SUKCES] Wszystkie testy Areny 2 (Etap 2A+2B: ciagi V1/V3/V4, zrzuty kwasu V2/V5, 7 modulow WebP, GPU) przeszly!');
