// =========================================================================
// TEST-ARENA5-DROP-JUMP-SPAWN.JS
// Weryfikuje trzy poprawki oraz polowiczny zwykly wyskok:
// 1. Arena 5 Care Package: brak zawisania obok sciany bocznej klocka oraz
//    ponowne opadanie po zniszczeniu/usunieciu klocka pod spodem.
// 2. Zwykly wyskok o 50% nizszy (v0 * Math.SQRT1_2) dla gracza i bota,
//    przy nienaruszonym jetpacku i grawitacji.
// 3. Czysta mapa na starcie meczu (zero krwi/sladow/czasteczek) oraz
//    uziemione spawny z przeswitem >= h + 12 na ARENA_2..ARENA_5 (takze
//    podczas 3-sekundowego odliczania COUNTDOWN).
// =========================================================================

import assert from 'node:assert';

globalThis.window = globalThis;
globalThis.innerWidth = 1920;
globalThis.innerHeight = 1080;
globalThis.devicePixelRatio = 1;
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
if (!globalThis.navigator) {
  Object.defineProperty(globalThis, 'navigator', {
    value: { maxTouchPoints: 0, userAgent: 'node-test' },
    configurable: true
  });
}
globalThis.document = {
  createElement: () => ({
    getContext: () => ({
      save() {}, restore() {}, clearRect() {}, fillRect() {}, strokeRect() {},
      beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {},
      drawImage() {}, translate() {}, scale() {}, rotate() {},
      createLinearGradient() { return { addColorStop() {} }; },
      createRadialGradient() { return { addColorStop() {} }; },
      createPattern() { return {}; }
    }),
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
    this.naturalWidth = 256;
    this.naturalHeight = 256;
    this.width = 256;
    this.height = 256;
    this.complete = true;
    this.src = '';
  }
};
globalThis.performance = { now: () => Date.now() };
const storage = new Map();
globalThis.localStorage = {
  getItem: (k) => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => { storage.set(k, String(v)); },
  removeItem: (k) => { storage.delete(k); }
};

const { CONFIG } = await import('../js/config.js');
await import('../js/world.js');
const { switchArena, resetArena, getActiveArena, ARENA_PLATFORMS, customObstacles, barrelExplosionParticles } = await import('../js/obstacles.js');
const { player, createPlayerInstance, setPlayerClass, initiatePlayerJump, updatePlayer } = await import('../js/player/index.js');
const { CLASSES } = await import('../js/classes/index.js');
const RaptorClass = CLASSES.RAPTOR;
const StrikerClass = CLASSES.STRIKER;
const EnforcerClass = CLASSES.ENFORCER;
const { bots, setBotEnabled, setBotCount, getActiveBots, updateBotBrain } = await import('../js/bot.js');
const { deathmatchState, deathmatchConfig, DEATHMATCH_PHASES } = await import('../js/deathmatch/index.js');
const { arena5State, CELL_SIZE, COLS, BASE_FLOOR_Y, getGridX, getGridY } = await import('../js/arenas/arena5/state.js');
const { activeCarePackages, spawnCarePackage, updateCarePackages, initCarePackages } = await import('../js/killstreaks/carePackage.js');
const { resetAllMatchState } = await import('../js/player/matchReset.js');
const {
  findGroundedSurfaceForCandidate,
  hasOverheadBlock,
  hasSpawnBodyCollision,
  normalizeSpawnArenaKeyBase
} = await import('../js/player/spawnGrounder.js');
const { bloodParticles, bloodDecals, headGibs, bodyGibs, droppedWeapons } = await import('../js/world/gore.js');
const { grassParticles, jetpackParticles } = await import('../js/world/state.js');
const { bulletCasings, heavySmokePuffs } = await import('../js/particles.js');
const { bulletHoles } = await import('../js/weapons/bulletRenderer.js');
const { bullets } = await import('../js/weapons/transform.js');
const { activeProjectiles, rubbleParticles, explosionCraters, grenadeSmokeParticles } = await import('../js/projectiles/state.js');
const { activeSurfaceFires } = await import('../js/weapons/flamethrower/state.js');

function addArena5TestCell(row, col, material = 'STEEL') {
  let rowData = arena5State.gridRows.get(row);
  if (!rowData) {
    rowData = new Array(COLS).fill(null);
    arena5State.gridRows.set(row, rowData);
  }
  const cellObj = {
    pieceId: `test_${row}_${col}`,
    shapeId: 'TEST',
    accentColor: '#eab308',
    material,
    hp: 200,
    maxHp: 200,
    x: getGridX(col),
    y: getGridY(row),
    w: CELL_SIZE,
    h: CELL_SIZE,
    col,
    row,
    isSolid: true,
    isFalling: false,
    platformObj: null
  };
  const platObj = {
    id: `a5_block_${row}_${col}`,
    x: cellObj.x,
    y: cellObj.y,
    w: CELL_SIZE,
    h: CELL_SIZE,
    width: CELL_SIZE,
    height: CELL_SIZE,
    solid: true,
    isGround: true,
    isA5Block: true,
    gridRow: row,
    gridCol: col,
    cellRef: cellObj
  };
  cellObj.platformObj = platObj;
  rowData[col] = cellObj;
  arena5State.platforms.push(platObj);
  ARENA_PLATFORMS.push(platObj);
  if (row > (arena5State.highestRowIndex || 0)) arena5State.highestRowIndex = row;
  return { cellObj, platObj };
}

function measureRegularJumpPeak(cls, isBot = false) {
  const ent = createPlayerInstance({ isBot, active: true, x: 500, y: 1200 - cls.body.h });
  setPlayerClass(cls, ent);
  ent.y = 1200 - ent.h;
  ent.onGround = true;
  ent.isJumping = false;
  ent.currentGroundY = 1200;
  ent.vx = 0;
  ent.vy = 0;

  const startY = ent.y;
  const jumped = initiatePlayerJump(ent);
  assert.strictEqual(jumped, true, `Postac (${cls.id}, bot=${isBot}) musi moc wykonac zwykly skok`);

  let minY = ent.y;
  const idleKeys = { left: false, right: false, up: false, down: false, space: false };
  for (let frame = 0; frame < 120; frame++) {
    updatePlayer(idleKeys, null, 1200, null, null, ent, []);
    if (ent.y < minY) minY = ent.y;
    if (ent.onGround && frame > 2) break;
  }
  return {
    peakHeight: startY - minY,
    jumpForce: ent.currentClass.stats.jumpForce
  };
}

console.log('--- TEST 1: Arena 5 Care Package (brak zawisania obok klocka + ponowne opadanie po zniszczeniu) ---');
{
  switchArena('ARENA_5', player, []);
  initCarePackages();

  // Wyższy klocek w kolumnie 3 (x: 300..400, y: 1000..1200) i niższy klocek w kolumnie 2 (x: 200..300, y: 1100..1200)
  addArena5TestCell(0, 3);
  addArena5TestCell(1, 3);
  const lower = addArena5TestCell(0, 2);

  // Zrzut przy X=292 (8 px obok ściany wyższego klocka w kolumnie 3 — dawniej łapany przez margines +/-12 px)
  spawnCarePackage(player, 292);
  assert.strictEqual(activeCarePackages.length, 1);
  const crate = activeCarePackages[0];
  crate.y = 850;

  for (let i = 0; i < 180 && !crate.isGrounded; i++) {
    updateCarePackages(1 / 60, player, [player]);
  }
  assert.strictEqual(crate.isGrounded, true, 'Skrzynia powinna wyladowac na nizszym klocku');
  assert.ok(crate.y + crate.h > 1060, `Skrzynia nie moze zawisnac w powietrzu na wysokosci wyzszego klocka (y+h=${crate.y + crate.h})`);
  assert.ok(Math.abs((crate.y + crate.h) - 1100) <= 1, `Skrzynia powinna spoczac dokladnie na dachu nizszego klocka (1100), jest ${crate.y + crate.h}`);
  assert.ok(crate.x + crate.w <= 300.5, `Skrzynia nie moze przenikac w sciane wyzszego klocka (x+w=${crate.x + crate.w})`);

  // Zrzut po prawej stronie wyższego klocka nad pustą podłogą szybu (X=408, y=1200)
  spawnCarePackage(player, 408);
  const crate2 = activeCarePackages[1];
  crate2.y = 850;
  for (let i = 0; i < 200 && !crate2.isGrounded; i++) {
    updateCarePackages(1 / 60, player, [player]);
  }
  assert.strictEqual(crate2.isGrounded, true);
  assert.ok(Math.abs((crate2.y + crate2.h) - BASE_FLOOR_Y) <= 1, `Skrzynia obok klocka nad podloga musi spasc na fundament (${BASE_FLOOR_Y}), jest ${crate2.y + crate2.h}`);

  // Zniszczenie niższego klocka pod wylądowaną skrzynią -> skrzynia musi ponownie spaść na dno szybu (1200)
  lower.cellObj.hp = 0;
  lower.platObj.solid = false;
  const idxPlat = ARENA_PLATFORMS.indexOf(lower.platObj);
  if (idxPlat >= 0) ARENA_PLATFORMS.splice(idxPlat, 1);

  updateCarePackages(1 / 60, player, [player]);
  assert.strictEqual(crate.isFalling, true, 'Po zniszczeniu klocka pod skrzynia musi ponownie uruchomic sie grawitacja');
  assert.strictEqual(crate.isGrounded, false);

  for (let i = 0; i < 120 && !crate.isGrounded; i++) {
    updateCarePackages(1 / 60, player, [player]);
  }
  assert.strictEqual(crate.isGrounded, true, 'Po usunieciu podparcia skrzynia musi wyladowac na dnie szybu');
  assert.ok(Math.abs((crate.y + crate.h) - BASE_FLOOR_Y) <= 1, `Oczekiwano spoczynku na ${BASE_FLOOR_Y}, jest ${crate.y + crate.h}`);
  console.log('PASS: Care Package A5 nie zawisa obok sciany bocznej i ponownie spada po zniszczeniu bloku.');
}

console.log('--- TEST 2: Polowiczna wysokosc zwykłego wyskoku dla gracza i bota (nienaruszony jetpack) ---');
{
  switchArena('ARENA_5', player, []);
  deathmatchState.matchPhase = 'ACTIVE';
  CONFIG.GRAVITY = 0.38;

  // Ujednolicony profil bazowy (Striker): jedna fizyka dla obu plci i wszystkich starych classId.
  const legacyBaselineDiscrete = 121.5; // dawny dyskretny peak Strikera (pelny skok)
  const legacyBaselineForce = 9.8;      // dawna sila skoku Strikera (przed polowieniem wysokosci)

  // Migracja: stare classId (RAPTOR/ENFORCER/AERO) wskazuja ten sam ujednolicony profil.
  assert.strictEqual(CLASSES.RAPTOR, StrikerClass, 'RAPTOR migruje do ujednoliconego profilu STRIKER');
  assert.strictEqual(CLASSES.ENFORCER, StrikerClass, 'ENFORCER migruje do ujednoliconego profilu STRIKER');

  for (const [id, cls] of [['STRIKER', StrikerClass], ['RAPTOR(alias)', RaptorClass], ['ENFORCER(alias)', EnforcerClass]]) {
    for (const gender of ['male', 'female']) {
      const resPlayer = measureRegularJumpPeak(cls, false);
      const resBot = measureRegularJumpPeak(cls, true);
      const expectedHalfDiscrete = legacyBaselineDiscrete * 0.5;
      const oldAnalytic = (legacyBaselineForce ** 2) / (2 * 0.38);
      const newAnalytic = (resPlayer.jumpForce ** 2) / (2 * 0.38);

      assert.ok(
        Math.abs((newAnalytic / oldAnalytic) - 0.5) < 0.005,
        `${id}/${gender}: teoretyczna wysokosc skoku musi wynosic 50% (${newAnalytic.toFixed(2)} vs ${(oldAnalytic * 0.5).toFixed(2)})`
      );
      assert.ok(
        Math.abs(resPlayer.peakHeight - expectedHalfDiscrete) <= 4.0,
        `${id}/${gender} gracz: zmierzony skok ${resPlayer.peakHeight.toFixed(2)}px powinien wynosic ~${expectedHalfDiscrete.toFixed(2)}px`
      );
      assert.ok(
        Math.abs(resBot.peakHeight - resPlayer.peakHeight) <= 0.1,
        `${id}/${gender} bot (${resBot.peakHeight.toFixed(2)}px) musi skakac identycznie wysoko jak gracz (${resPlayer.peakHeight.toFixed(2)}px)`
      );
      console.log(`  [${id}/${gender}] v0=${resPlayer.jumpForce}, analytic=${newAnalytic.toFixed(2)}px, discretePlayer=${resPlayer.peakHeight.toFixed(2)}px, discreteBot=${resBot.peakHeight.toFixed(2)}px`);
    }
  }

  // Flagi ekwipunku bazowego: jetpack: true, rocketBoots: false (dla obu plci)
  for (const gender of ['male', 'female']) {
    const gp = createPlayerInstance({ x: 300, y: 300, isBot: false, name: `T_${gender}`, team: 'CYAN', gender });
    setPlayerClass(StrikerClass, gp);
    assert.strictEqual(gp.gender, gender, `Plec ${gender} musi przetrwac setPlayerClass`);
    assert.strictEqual(gp.equipment.jetpack, true, `${gender}: jetpack domyslnie wlaczony`);
    assert.strictEqual(gp.equipment.rocketBoots, false, `${gender}: rocketBoots domyslnie wylaczone`);
  }

  assert.strictEqual(StrikerClass.stats.jetMax, 100, 'Zasobnik jetpacka bazowego profilu musi pozostac nienaruszony');
  assert.strictEqual(CONFIG.GRAVITY, 0.38, 'Grawitacja nie moze byc zmieniona');
  console.log('PASS: Zwykly wyskok ma polowe wysokosci dla obu plci i botow, jetpack bez zmian.');
}

console.log('--- TEST 3: Czysta mapa po resecie i uziemione spawny z przeswitem na ARENA_2..ARENA_5 ---');
{
  // Wypelnij wszystkie bufory krwi, plam, kraterow, dymu i czasteczek
  bloodParticles.push({ x: 100, y: 100, vx: 1, vy: 1, life: 1, decay: 0.01, size: 2, color: '#991b1b' });
  bloodDecals.push({ x: 100, y: 420, w: 12, h: 4, alpha: 0.9, lifeTime: 300 });
  headGibs.push({ x: 120, y: 300 });
  bodyGibs.push({ x: 130, y: 300 });
  droppedWeapons.push({ x: 140, y: 300 });
  bulletCasings.push({ x: 150, y: 300 });
  bulletHoles.push({ x: 160, y: 300 });
  grassParticles.push({ x: 170, y: 300 });
  jetpackParticles.push({ x: 180, y: 300 });
  barrelExplosionParticles.push({ x: 190, y: 300 });
  activeSurfaceFires.push({ x: 200, y: 420, life: 5 });
  activeProjectiles.push({ x: 210, y: 300 });
  bullets.push({ x: 220, y: 300 });
  explosionCraters.push({ x: 230, y: 420 });
  rubbleParticles.push({ x: 240, y: 300 });
  grenadeSmokeParticles.push({ x: 250, y: 300 });
  heavySmokePuffs.push({ x: 260, y: 300 });

  setBotEnabled(true, { skipStorage: true });
  setBotCount(5, { skipStorage: true });
  const activeBots = getActiveBots();
  assert.strictEqual(activeBots.length, 5);

  resetAllMatchState({
    player,
    bots: activeBots,
    resetArenaFn: resetArena,
    resetArena: true,
    resetDeathmatch: true,
    resetZombie: true,
    forceResetZombie: true,
    resetHazards: true
  });

  assert.strictEqual(bloodParticles.length, 0, 'bloodParticles musi byc puste po resecie');
  assert.strictEqual(bloodDecals.length, 0, 'bloodDecals musi byc puste po resecie');
  assert.strictEqual(headGibs.length, 0, 'headGibs musi byc puste po resecie');
  assert.strictEqual(bodyGibs.length, 0, 'bodyGibs musi byc puste po resecie');
  assert.strictEqual(droppedWeapons.length, 0, 'droppedWeapons musi byc puste po resecie');
  assert.strictEqual(bulletCasings.length, 0, 'bulletCasings musi byc puste po resecie');
  assert.strictEqual(bulletHoles.length, 0, 'bulletHoles musi byc puste po resecie');
  assert.strictEqual(grassParticles.length, 0, 'grassParticles musi byc puste po resecie');
  assert.strictEqual(jetpackParticles.length, 0, 'jetpackParticles musi byc puste po resecie');
  assert.strictEqual(barrelExplosionParticles.length, 0, 'barrelExplosionParticles musi byc puste po resecie');
  assert.strictEqual(activeSurfaceFires.length, 0, 'activeSurfaceFires musi byc puste po resecie');
  assert.strictEqual(activeProjectiles.length, 0, 'activeProjectiles musi byc puste po resecie');
  assert.strictEqual(bullets.length, 0, 'bullets musi byc puste po resecie');
  assert.strictEqual(explosionCraters.length, 0, 'explosionCraters musi byc puste po resecie');
  assert.strictEqual(rubbleParticles.length, 0, 'rubbleParticles musi byc puste po resecie');
  assert.strictEqual(grenadeSmokeParticles.length, 0, 'grenadeSmokeParticles musi byc puste po resecie');
  assert.strictEqual(heavySmokePuffs.length, 0, 'heavySmokePuffs musi byc puste po resecie');

  for (const mode of ['TDM', 'FFA']) {
    deathmatchConfig.mode = mode;
    for (const arenaId of ['ARENA_2', 'ARENA_3', 'ARENA_4', 'ARENA_5']) {
      switchArena(arenaId, player, activeBots);
      resetAllMatchState({
        player,
        bots: activeBots,
        resetArenaFn: resetArena,
        resetArena: true,
        resetDeathmatch: false,
        resetZombie: true,
        resetHazards: true
      });

      const activeArena = getActiveArena();
      const arenaKey = normalizeSpawnArenaKeyBase(activeArena);
      const groundY = (arenaKey === 'ARENA_5') ? 1200 : (arenaKey === 'ARENA_4' ? 1040 : (arenaKey === 'ARENA_3' ? 1200 : 1350));

      const entities = [player, ...activeBots];
      for (const ent of entities) {
        assert.strictEqual(ent.onGround, true, `${arenaId} (${mode}): ${ent.name || 'player'} musi stac na podlozu`);
        assert.strictEqual(ent.vy, 0, `${arenaId} (${mode}): vy na starcie musi wynosic 0`);
        assert.strictEqual(ent.isJumping, false, `${arenaId} (${mode}): isJumping na starcie musi byc false`);

        const w = ent.w || 26;
        const h = ent.h || 70;
        const feetY = ent.y + h;
        const sup = findGroundedSurfaceForCandidate(ent.x, feetY, w, h, activeArena, ARENA_PLATFORMS, customObstacles, groundY, 40);
        assert.ok(sup && typeof sup.surfaceY === 'number', `${arenaId} (${mode}): ${ent.name || 'player'} brak bezpiecznej powierzchni pod (x=${ent.x}, y=${ent.y})`);
        assert.ok(Math.abs(feetY - sup.surfaceY) <= 2, `${arenaId} (${mode}): stopy (${feetY}) musza przylegac do surfaceY (${sup.surfaceY})`);
        assert.ok(Math.abs(ent.currentGroundY - sup.surfaceY) <= 2, `${arenaId} (${mode}): currentGroundY (${ent.currentGroundY}) musi rownac sie surfaceY (${sup.surfaceY})`);
        assert.strictEqual(hasSpawnBodyCollision(ent.x, sup.surfaceY, w, h, ARENA_PLATFORMS, customObstacles, arenaKey, groundY), false, `${arenaId}: kolizja ciala na spawnie`);
        assert.strictEqual(hasOverheadBlock(ent.x, sup.surfaceY, w, h, ARENA_PLATFORMS, arenaKey, groundY, 12), false, `${arenaId}: brak przeswitu >= h + 12 pod platforma`);
      }

      // Symulacja klatek podczas 3s odliczania COUNTDOWN -> zero opadania / dryfu botów
      deathmatchState.active = true;
      deathmatchState.matchPhase = DEATHMATCH_PHASES.COUNTDOWN;
      const beforeYs = activeBots.map(b => b.y);
      for (let f = 0; f < 10; f++) {
        for (const b of activeBots) {
          updateBotBrain(null, player, groundY, null, b, entities);
        }
      }
      activeBots.forEach((b, idx) => {
        assert.ok(Math.abs(b.y - beforeYs[idx]) <= 0.1, `${arenaId}: bot[${idx}] nie moze dryfowac pionowo podczas COUNTDOWN`);
        assert.strictEqual(b.vy, 0, `${arenaId}: bot[${idx}].vy musi pozostac 0 podczas COUNTDOWN`);
        assert.strictEqual(b.onGround, true);
      });
    }
  }
  console.log('PASS: Mapa wyczyszczona w 100%, wszyscy operatorzy uziemieni z przeswitem na ARENA_2..ARENA_5.');
}

console.log('\n[SUKCES] Wszystkie testy regresyjne Arena 5 Care Package, polowicznego skoku, czystosci mapy i spawnow zaliczone!');
