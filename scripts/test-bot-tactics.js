// =========================================================================
// SCRIPTS/TEST-BOT-TACTICS.JS
// Testy jednostkowe i regresyjne Etapu 2 przebudowy AI botow:
// 1. Most linowy Areny 1 + koniec z telepaniem krawedziowym + skok przez beczke
// 2. 2-etapowe CLIMB_AROUND + makro detektor braku postepu / head-bonk
// 3. Rozszerzone zagrozenia: RPG-7 (bez fuse), ogien/Molotow, wrogi Sentry Gun
// 4. Taktyka przetrwania TAKE_COVER (kucanie za oslona) i RETREAT (anti-camp)
// 5. Widzenie blokow Tetris na Arenie 5 (arena5State.gridRows) i spadajacych blokow
// =========================================================================

import assert from 'node:assert/strict';

function makeMockElement(id = '') {
  const classes = new Set();
  return {
    id,
    tagName: 'DIV',
    style: {},
    dataset: {},
    value: '',
    textContent: '',
    disabled: false,
    children: [],
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      toggle: (c, force) => {
        if (force === undefined) {
          if (classes.has(c)) { classes.delete(c); return false; }
          classes.add(c); return true;
        }
        if (force) classes.add(c); else classes.delete(c);
        return !!force;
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
  globalThis.Image = class {
    constructor() {
      this.complete = true;
      this.naturalWidth = 128;
      this.naturalHeight = 128;
      this.src = '';
    }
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
const { deathmatchState, DEATHMATCH_PHASES } = await import('../js/deathmatch/state.js');
const { camera } = await import('../js/camera.js');
const { ARENA_1_COVERS, ARENA_1_VINE_CHAINS } = await import('../js/arenas/arena1/layout.js');
const { arena5State, CELL_SIZE, COLS, BASE_FLOOR_Y } = await import('../js/arenas/arena5/state.js');
const { activeProjectiles } = await import('../js/projectiles/state.js');
const { activeSurfaceFires } = await import('../js/weapons/flamethrower/state.js');
const { activeSentryGuns } = await import('../js/killstreaks/sentryGun.js');
const { hazardsState, createBarrelInstance, resetHazardsState } = await import('../js/hazards/state.js');
const { WEAPONS } = await import('../js/weapons/transform.js');
const { player } = await import('../js/player.js');
const {
  ensureBotBrainState,
  getWalkableSurfaceBelow,
  evaluateLookAheadEdge,
  checkOverheadClearance
} = await import('../js/botSensors.js');
const {
  evaluateBotUnstuck,
  shouldBotJumpOverLowCover,
  resolveBotClimbAroundTarget,
  findGapCrossIslandTarget,
  applyFacingHysteresis
} = await import('../js/botNavigation.js');
const {
  scanTacticalEnvironment,
  evaluateBotSurvivalTactics,
  handleBotAbyssCliffEdge,
  tickBotTacticsTimers,
  updateArena5BotStepJump
} = await import('../js/botTactics.js');
const {
  tryBotTacticalRoll,
  tryBotAirJuke,
  resetBotMobilityState
} = await import('../js/botMobility.js');
const {
  createBotInstance,
  setBotDifficulty,
  applyBotClassAndConfig,
  updateBotBrain
} = await import('../js/bot.js');

function resetActor(c, x, y, team = 'ORANGE', facing = 1) {
  c.x = x;
  c.y = y;
  c.prevX = x;
  c.prevY = y;
  c.oldX = x;
  c.oldY = y;
  c.vx = 0;
  c.vy = 0;
  c.airVx = 0;
  c.isDead = false;
  c.isAcidDying = false;
  c.active = true;
  c.frozen = false;
  c.hp = 100;
  c.maxHp = 100;
  c.team = team;
  c.facing = facing;
  c.onGround = true;
  c.currentGroundY = y + (c.h || 72);
  c.currentPlatform = null;
  c.isJumping = false;
  c.isJetpacking = false;
  c.isRolling = false;
  c.isCrouching = false;
  c.isReloading = false;
  c.isTurboFlying = false;
  c.turboFlightHold = false;
  c.jetFuel = 144;
  c.jetMax = 144;
  c.staggerTimer = 0;
  c.staggerRecoveryTimer = 0;
  c.aimX = x + (c.w || 24) * 0.5 + facing * 160;
  c.aimY = y + 20;
  c.weaponAmmoState = {};
  c._brain = null;
  resetBotMobilityState(c, ensureBotBrainState(c));
  return c;
}

function clearDynamicHazards() {
  activeProjectiles.length = 0;
  activeSurfaceFires.length = 0;
  activeSentryGuns.length = 0;
  resetHazardsState();
}

async function run() {
  switchArena('ARENA_1', player);
  deathmatchState.active = true;
  deathmatchState.matchPhase = DEATHMATCH_PHASES.ACTIVE;
  deathmatchState.countdownTimer = 0;
  camera.x = 0;
  camera.y = 0;
  camera.zoom = 1;
  camera.viewWidth = 4000;
  camera.viewHeight = 4000;

  console.log('--- TEST 1: Most linowy Areny 1, anty-oscylacja krawedzi i skok przez beczke ---');
  {
    const vineChain = ARENA_1_VINE_CHAINS.find((c) => c.id === 'a1_vine_west_to_torn');
    assert.ok(vineChain, 'Musi istniec liana a1_vine_west_to_torn');
    const midPt = vineChain.points[Math.floor(vineChain.points.length / 2)];
    const vineSurf = getWalkableSurfaceBelow(midPt.x, midPt.y - 10, 'ARENA_1');
    assert.ok(vineSurf !== null && Math.abs(vineSurf - midPt.y) < 35, `getWalkableSurfaceBelow musi widziec srodek mostu linowego (surf=${vineSurf}, expected~${midPt.y})`);

    // Prog mostu: bot na skraju Zachodniego Bastionu tuz przed liana widzi SAFE_WALK / DROP_TO_LEDGE
    const bridgeBot = createBotInstance(0, true);
    applyBotClassAndConfig(bridgeBot, 'STRIKER', 'ORANGE');
    resetActor(bridgeBot, 1525, 1818, 'ORANGE', 1);
    const thresholdEdge = evaluateLookAheadEdge(bridgeBot, 1, 'ARENA_1', ensureBotBrainState(bridgeBot));
    assert.notStrictEqual(thresholdEdge, 'ABYSS_CLIFF', 'Prog mostu linowego Areny 1 nie moze zwracac ABYSS_CLIFF');

    // Podskok w polowie mostu nie odpala falszywego RECOVER
    const hopBot = createBotInstance(1, true);
    applyBotClassAndConfig(hopBot, 'STRIKER', 'ORANGE');
    resetActor(hopBot, midPt.x - 12, midPt.y - 95, 'ORANGE', 1);
    hopBot.onGround = false;
    hopBot.isJumping = true;
    hopBot.vy = 1.2;
    const farEnemy = createBotInstance(2, true);
    resetActor(farEnemy, 2500, 2100, 'CYAN', -1);
    updateBotBrain(null, farEnemy, 3960, () => {}, hopBot, [farEnemy, hopBot]);
    assert.notStrictEqual(ensureBotBrainState(hopBot).state, 'RECOVER', 'Skok nad srodkiem mostu linowego nie moze wyzwalac falszywego RECOVER');

    // Wielokrotne odbicie od prawdziwego ABYSS_CLIFF (bez ping-pongu co 14 kl.)
    const cliffBot = createBotInstance(3, true);
    applyBotClassAndConfig(cliffBot, 'STRIKER', 'ORANGE');
    resetActor(cliffBot, 1787, 2904, 'ORANGE', 1);
    cliffBot.jetFuel = 144 * 0.35; // wystarcza do eskalacji GAP_CROSS na 2. odbiciu (>= 32%, < 42%)
    const brCliff = ensureBotBrainState(cliffBot);
    const bKeys = { left: false, right: true, up: false, down: false, crouch: false, space: false };
    const ctx1 = {
      brain: brCliff,
      currentArenaId: 'ARENA_1',
      botCenterX: cliffBot.x + 12,
      curFuel: cliffBot.jetFuel,
      jetMax: 144,
      isEnforcer: false,
      isLocalDropDown: false,
      hasCrossIntent: true,
      spawnGrass: () => {}
    };
    const helpers = {
      findGapCrossIslandTarget,
      triggerEnforcerBlastJump: () => {},
      applyFacingHysteresis
    };
    const r1 = handleBotAbyssCliffEdge(cliffBot, bKeys, 1, 2300, 2900, ctx1, helpers);
    assert.strictEqual(r1.escalatedGapCross, false, '1. odbicie przy 35% paliwa jeszcze nie odpala GAP_CROSS (prog 42%)');
    assert.strictEqual(brCliff.edgeBounceCount, 1);
    const r2 = handleBotAbyssCliffEdge(cliffBot, bKeys, 1, 2300, 2900, ctx1, helpers);
    assert.strictEqual(r2.escalatedGapCross, true, '2. odbicie przy >=32% paliwa eskaluje do zdecydowanego GAP_CROSS');
    assert.strictEqual(brCliff.verticalFlankMode, 'GAP_CROSS');

    // Gdy paliwa brakuje -> dlugi commit odwrotu (52 klatki) zamiast ping-pongu co 14 kl.
    resetActor(cliffBot, 1787, 2904, 'ORANGE', 1);
    cliffBot.jetFuel = 5;
    const brLow = ensureBotBrainState(cliffBot);
    const ctxLow = { ...ctx1, brain: brLow, curFuel: 5 };
    handleBotAbyssCliffEdge(cliffBot, bKeys, 1, 2300, 2900, ctxLow, helpers);
    handleBotAbyssCliffEdge(cliffBot, bKeys, 1, 2300, 2900, ctxLow, helpers);
    assert.ok(brLow.edgeCommitTimer >= 40, `Przy braku paliwa 2. odbicie musi ustawic dlugi commit odwrotu (got ${brLow.edgeCommitTimer})`);
    assert.strictEqual(brLow.edgeCommitDir, -1, 'Kierunek commitu musi byc przeciwny do klifu');
    tickBotTacticsTimers(brLow);
    assert.strictEqual(brLow.edgeCommitTimer, 51);

    // Skok nad fizyczna beczka przed botem na bezpiecznej polce
    clearDynamicHazards();
    const barrelBot = createBotInstance(4, true);
    applyBotClassAndConfig(barrelBot, 'STRIKER', 'ORANGE');
    resetActor(barrelBot, 1100, 1818, 'ORANGE', 1);
    barrelBot.vx = 0.2;
    hazardsState.barrels.push(createBarrelInstance({ id: 'jump_b1', type: 'EXPLOSIVE', x: 1142, y: 1850, w: 26, h: 38 }));
    assert.strictEqual(shouldBotJumpOverLowCover(barrelBot, 1, 'ARENA_1'), true, 'Wolny bot przed beczka na bezpiecznej polce musi przeskoczyc beczke');
    clearDynamicHazards();
  }

  console.log('--- TEST 2: 2-etapowe CLIMB_AROUND + makro detektor braku postepu / head-bonk ---');
  {
    const underBot = createBotInstance(0, true);
    applyBotClassAndConfig(underBot, 'STRIKER', 'ORANGE');
    resetActor(underBot, 2220, 2380, 'ORANGE', 1);
    const br = ensureBotBrainState(underBot);
    checkOverheadClearance(underBot, 2100, 'ARENA_1', br);
    assert.strictEqual(br.overheadBlocked, true, 'Bot pod a1_torn_lower musi wykryc nawis');

    // Faza A: EXIT_SHADOW z zapasem >= 110 px poza obrysem nawisu
    const resA = resolveBotClimbAroundTarget(underBot, 2600, 1900, 'ARENA_1', br);
    assert.strictEqual(br.climbPhase, 'EXIT_SHADOW', 'Najpierw bot musi wejsc w faze EXIT_SHADOW');
    assert.ok(br.climbExitX <= br.overheadObstacleMinX - 110 || br.climbExitX >= br.overheadObstacleMaxX + 110,
      `climbExitX (${br.climbExitX}) musi miec >= 110 px zapasu poza [${br.overheadObstacleMinX}, ${br.overheadObstacleMaxX}]`);
    assert.strictEqual(resA.y, underBot.y, 'W fazie EXIT_SHADOW bot nie moze jeszcze celowac w gore w sufit');

    // Po wyjsciu w otwarte niebo poza climbExitX -> przejscie do ASCEND_CLEAR
    underBot.x = br.climbExitX - 30;
    const resB = resolveBotClimbAroundTarget(underBot, 2600, 1900, 'ARENA_1', br);
    assert.strictEqual(br.climbPhase, 'ASCEND_CLEAR', 'Po minieciu climbExitX bez nawisu bot przechodzi do ASCEND_CLEAR');
    assert.ok(resB.y < underBot.y, 'W fazie ASCEND_CLEAR bot wznosi sie powyzej gornej polki');

    // Makro detektor braku postepu (> 150 klatek w promieniu < 130 px)
    const stallBot = createBotInstance(1, true);
    applyBotClassAndConfig(stallBot, 'STRIKER', 'ORANGE');
    resetActor(stallBot, 1200, 1818, 'ORANGE', 1);
    const brStall = ensureBotBrainState(stallBot);
    brStall.state = 'FLANK';
    brStall.verticalFlankDir = 1;
    const sKeys = { left: false, right: true, up: false, down: false, crouch: false, space: false };
    for (let f = 0; f < 160; f++) {
      stallBot.x = 1200 + (f % 4) * 18; // biega 54 px tam i z powrotem (< 130 px)
      sKeys.right = true;
      sKeys.left = false;
      evaluateBotUnstuck(stallBot, sKeys, 2000, 1818, 'ARENA_1', 3960, () => {}, brStall);
    }
    assert.ok(brStall.macroDetourTimer > 0, 'Po >150 klatkach w promieniu <130px makro-detektor musi uruchomic objazd');
    assert.strictEqual(brStall.macroDetourDir, -1, 'Objazd musi odwrocic kierunek wzgledem zablokowanego');

    // Head-bonk detector (>= 2 odbicia glowa pod sufitem)
    const bonkBot = createBotInstance(2, true);
    applyBotClassAndConfig(bonkBot, 'STRIKER', 'ORANGE');
    resetActor(bonkBot, 2220, 2380, 'ORANGE', 1);
    const brBonk = ensureBotBrainState(bonkBot);
    brBonk.overheadBlocked = true;
    brBonk.underhangEscapeDir = -1;
    bonkBot.onGround = false;
    bonkBot.isJumping = true;
    const bKeysBonk = { left: true, right: false, up: false, down: false, crouch: false, space: false };
    for (let i = 0; i < 2; i++) {
      bonkBot.vy = -3.0;
      evaluateBotUnstuck(bonkBot, bKeysBonk, 2600, 1900, 'ARENA_1', 3960, () => {}, brBonk);
      bonkBot.vy = 0.0;
      evaluateBotUnstuck(bonkBot, bKeysBonk, 2600, 1900, 'ARENA_1', 3960, () => {}, brBonk);
    }
    assert.ok(brBonk.macroDetourTimer > 0, '2 odbicia glowa o sufit musza uruchomic makro-objazd');
  }

  console.log('--- TEST 3: Rozszerzone zagrozenia (RPG-7 bez fuse, ogien/Molotow, Sentry Gun) ---');
  {
    clearDynamicHazards();
    setBotDifficulty('hard');
    const enemy = createBotInstance(1, true);
    resetActor(enemy, 800, 1818, 'CYAN', 1);

    const bot = createBotInstance(0, true);
    applyBotClassAndConfig(bot, 'STRIKER', 'ORANGE');
    resetActor(bot, 1150, 1818, 'ORANGE', -1);
    bot.difficulty = 'hard';
    const br = ensureBotBrainState(bot);

    // 3A. Rakieta RPG-7 (bez pola fuse) lecaca w strone bota
    activeProjectiles.push({
      id: 'rpg_rocket_test_1',
      type: 'ROCKET',
      x: 920,
      y: 1848,
      vx: 18,
      vy: 0,
      motorBurnTime: 60,
      blastRadius: 145,
      detonated: false,
      shooter: enemy,
      team: 'CYAN'
    });
    scanTacticalEnvironment(bot, enemy, 'ARENA_1', 3960, { lootSearchRange: 0 }, br);
    assert.strictEqual(br.hazardActive, true, 'Bot musi wykryc lecaca rakiete RPG-7 bez fuse');
    assert.strictEqual(br.hazardType, 'ROCKET');
    br.state = 'EVADE_HAZARD';
    const rolledFromRocket = tryBotTacticalRoll(bot, enemy, { left: false, right: false, up: false, down: false }, {
      brain: br,
      currentArenaId: 'ARENA_1',
      distToEnemy: 350,
      targetY: bot.y,
      rng: () => 0.0
    });
    assert.strictEqual(rolledFromRocket, true, 'Bot hard na ziemi musi wykonac unik/przewrot przed rakieta RPG-7');
    bot.isRolling = false;
    bot.onGround = false;
    bot.isJumping = true;
    const jukedFromRocket = tryBotAirJuke(bot, enemy, {
      brain: br,
      currentArenaId: 'ARENA_1',
      targetX: 1400,
      targetY: bot.y,
      safeUnderFeet: 1890,
      rng: () => 0.0
    });
    assert.strictEqual(jukedFromRocket, true, 'Bot hard w powietrzu musi wykonac Air Juke przed rakieta RPG-7');
    clearDynamicHazards();

    // 3B. Koktajl Molotowa w locie (bez fuse)
    resetActor(bot, 1150, 1818, 'ORANGE', -1);
    const brMol = ensureBotBrainState(bot);
    activeProjectiles.push({
      id: 'molotov_test_1',
      x: 1030,
      y: 1840,
      vx: 10,
      vy: 0,
      flameTimer: 2.0,
      blastRadius: 140,
      detonated: false,
      shooter: enemy,
      team: 'CYAN'
    });
    scanTacticalEnvironment(bot, enemy, 'ARENA_1', 3960, { lootSearchRange: 0 }, brMol);
    assert.strictEqual(brMol.hazardActive, true, 'Bot musi wykryc lecacy koktajl Molotowa bez fuse');
    assert.strictEqual(brMol.hazardType, 'MOLOTOV');
    clearDynamicHazards();

    // 3C. Aktywna strefa ognia powierzchniowego pod botem
    resetActor(bot, 1150, 1818, 'ORANGE', -1);
    const brFire = ensureBotBrainState(bot);
    activeSurfaceFires.push({ x: 1165, y: 1885, width: 42, life: 120, dead: false });
    scanTacticalEnvironment(bot, enemy, 'ARENA_1', 3960, { lootSearchRange: 0 }, brFire);
    assert.strictEqual(brFire.hazardActive, true, 'Bot musi wykryc strefe ognia pod stopami');
    assert.strictEqual(brFire.hazardType, 'FIRE');
    clearDynamicHazards();

    // 3D. Wrogi Sentry Gun z LOS uruchamia zagrozenie, sojuszniczy nie
    resetActor(bot, 1150, 1818, 'ORANGE', -1);
    bot.hp = 60;
    const brSentry = ensureBotBrainState(bot);
    activeSentryGuns.push({
      id: 'sentry_ally',
      owner: bot,
      team: 'ORANGE',
      x: 1260,
      y: 1890,
      hp: 120,
      state: 'ACTIVE',
      lockedTarget: null
    });
    scanTacticalEnvironment(bot, enemy, 'ARENA_1', 3960, { lootSearchRange: 0 }, brSentry);
    assert.strictEqual(brSentry.sentryThreatActive, false, 'Sojuszniczy Sentry Gun nie moze byc traktowany jako zagrozenie');

    activeSentryGuns.length = 0;
    activeSentryGuns.push({
      id: 'sentry_enemy',
      owner: enemy,
      team: 'CYAN',
      x: 1260,
      y: 1890,
      hp: 120,
      state: 'ACTIVE',
      lockedTarget: bot
    });
    scanTacticalEnvironment(bot, enemy, 'ARENA_1', 3960, { lootSearchRange: 0 }, brSentry);
    assert.strictEqual(brSentry.sentryThreatActive, true, 'Wrogi aktywny Sentry Gun z LOS musi zostac wykryty');
    assert.strictEqual(brSentry.hazardActive, true);
    assert.strictEqual(brSentry.hazardType, 'SENTRY_GUN');
    clearDynamicHazards();
  }

  console.log('--- TEST 4: TAKE_COVER (kucanie za oslona) i RETREAT (anti-camp timeout) ---');
  {
    setBotDifficulty('hard');
    const cover = ARENA_1_COVERS[0]; // a1_cover_north_west (x~715, w=74, h=54)
    const coverBot = createBotInstance(0, true);
    applyBotClassAndConfig(coverBot, 'STRIKER', 'ORANGE');
    coverBot.difficulty = 'hard';
    // Ustaw bota tuz po lewej stronie oslony, wrog po prawej
    resetActor(coverBot, cover.x - 32, cover.y - 16, 'ORANGE', 1);
    coverBot.hp = 35; // < 0.42 na hard
    const enemy = createBotInstance(1, true);
    resetActor(enemy, cover.x + 260, cover.y - 16, 'CYAN', -1);

    const brCov = ensureBotBrainState(coverBot);
    brCov.hasLos = true;
    const covRes = evaluateBotSurvivalTactics(coverBot, enemy, 'ARENA_1', 3960, { level: 3 }, brCov);
    assert.strictEqual(covRes.active, true, 'Bot hard z HP 35% obok oslony isCover musi wejsc w TAKE_COVER');
    assert.strictEqual(covRes.mode, 'TAKE_COVER');
    assert.ok(covRes.targetX < cover.x, 'Bezpieczna strona oslony musi byc przeciwna do wroga');
    assert.strictEqual(covRes.shouldCrouch, true, 'Bot stojacy po bezpiecznej stronie oslony musi kucac');

    // Przeladowanie pod ostrzalem na medium -> TAKE_COVER
    setBotDifficulty('medium');
    resetActor(coverBot, cover.x - 32, cover.y - 16, 'ORANGE', 1);
    coverBot.difficulty = 'medium';
    coverBot.hp = 100;
    coverBot.isReloading = true;
    const brReload = ensureBotBrainState(coverBot);
    brReload.hasLos = true;
    const reloadRes = evaluateBotSurvivalTactics(coverBot, enemy, 'ARENA_1', 3960, { level: 2 }, brReload);
    assert.strictEqual(reloadRes.active, true, 'Bot medium przeladowujacy pod ostrzalem obok oslony musi wejsc w TAKE_COVER');
    assert.strictEqual(reloadRes.mode, 'TAKE_COVER');

    // Integracja przez updateBotBrain: ustawia bKeys.crouch === true (bot wlasnie schowal sie pod ostrzalem)
    brReload.memoryTimer = 60;
    brReload.recentDamageTimer = 12;
    coverBot.isReloading = true;
    updateBotBrain(null, enemy, 3960, () => {}, coverBot, [enemy, coverBot]);
    assert.strictEqual(coverBot.botKeys.crouch, true, 'W TAKE_COVER za oslona bot musi ustawiac bKeys.crouch === true');

    // Anti-camp timeout: po maxCoverFrames wraca do normalnej gry z cooldownem
    let exitedCover = false;
    for (let f = 0; f < 130; f++) {
      coverBot.isReloading = true;
      const r = evaluateBotSurvivalTactics(coverBot, enemy, 'ARENA_1', 3960, { level: 2 }, brReload);
      if (!r.active) {
        exitedCover = true;
        break;
      }
    }
    assert.strictEqual(exitedCover, true, 'TAKE_COVER musi wygasnac po maxCoverFrames (brak wiecznego kampienia)');
    assert.ok(brReload.coverCooldown > 0, 'Po zakonczeniu TAKE_COVER musi zostac nalozony cooldown');

    // RETREAT przy krytycznym HP bez oslony
    const retreatBot = createBotInstance(2, true);
    applyBotClassAndConfig(retreatBot, 'STRIKER', 'ORANGE');
    retreatBot.difficulty = 'hard';
    resetActor(retreatBot, 1150, 1818, 'ORANGE', 1); // brak oslony w 280 px na Zachodnim Bastionie
    retreatBot.hp = 18; // < 0.28 na hard
    const nearEnemy = createBotInstance(3, true);
    resetActor(nearEnemy, 1340, 1818, 'CYAN', -1);
    const brRet = ensureBotBrainState(retreatBot);
    brRet.hasLos = true;
    const retRes = evaluateBotSurvivalTactics(retreatBot, nearEnemy, 'ARENA_1', 3960, { level: 3 }, brRet);
    assert.strictEqual(retRes.active, true, 'Bot hard z HP 18% bez oslony musi przejsc w RETREAT');
    assert.strictEqual(retRes.mode, 'RETREAT');
    assert.ok(retRes.targetX < retreatBot.x, 'RETREAT musi oddalac bota od wroga');
  }

  console.log('--- TEST 5: Arena 5 gridRows (osadzone i spadajace bloki Tetris) ---');
  {
    switchArena('ARENA_5', player);
    arena5State.gridRows.clear();
    arena5State.currentFloorY = BASE_FLOOR_Y;
    arena5State.crane.phase = 'COOLDOWN';

    // Osadzony blok w kolumnie 4, wiersz 0 (y = 1100) oraz wiersz 1 (y = 1000)
    const row0 = new Array(COLS).fill(null);
    row0[4] = { x: 4 * CELL_SIZE, y: BASE_FLOOR_Y - CELL_SIZE, w: CELL_SIZE, h: CELL_SIZE, hp: 100, isFalling: false };
    const row1 = new Array(COLS).fill(null);
    row1[4] = { x: 4 * CELL_SIZE, y: BASE_FLOOR_Y - 2 * CELL_SIZE, w: CELL_SIZE, h: CELL_SIZE, hp: 100, isFalling: false };
    // Spadajacy blok w kolumnie 7 (nie moze byc chodzonym podlozem, musi uruchomic FALLING_BLOCK)
    row1[7] = { x: 7 * CELL_SIZE, y: 780, w: CELL_SIZE, h: CELL_SIZE, hp: 100, isFalling: true };
    arena5State.gridRows.set(0, row0);
    arena5State.gridRows.set(1, row1);

    const topCol4 = getWalkableSurfaceBelow(4 * CELL_SIZE + 50, 900, 'ARENA_5');
    assert.strictEqual(topCol4, 1000, `Dla ARENA_5 getWalkableSurfaceBelow musi zwrocic dach najwyzszego osadzonego bloku (got ${topCol4})`);

    const topCol7 = getWalkableSurfaceBelow(7 * CELL_SIZE + 50, 700, 'ARENA_5');
    assert.strictEqual(topCol7, BASE_FLOOR_Y, 'Spadajacy blok (isFalling=true) nie moze byc traktowany jako stale podloze');

    // Wykrycie spadajacego bloku bezposrednio nad botem
    const a5Bot = createBotInstance(0, true);
    applyBotClassAndConfig(a5Bot, 'STRIKER', 'ORANGE');
    resetActor(a5Bot, 7 * CELL_SIZE + 30, BASE_FLOOR_Y - 70, 'ORANGE', 1);
    const brA5 = ensureBotBrainState(a5Bot);
    scanTacticalEnvironment(a5Bot, null, 'ARENA_5', BASE_FLOOR_Y, { lootSearchRange: 0 }, brA5);
    assert.strictEqual(brA5.hazardActive, true, 'Spadajacy blok gridRows nad botem musi uruchomic zagrozenie');
    assert.strictEqual(brA5.hazardType, 'FALLING_BLOCK');

    // Swiadomy skok na stopien bloku w kolumnie 4 z kolumny 3
    resetActor(a5Bot, 3 * CELL_SIZE + 70, BASE_FLOOR_Y - 70, 'ORANGE', 1);
    row1[4] = null; // 1 blok wys. 100 px w kolumnie 4
    const stepKeys = { left: false, right: true, up: false, down: false, crouch: false, space: false };
    const jumped = updateArena5BotStepJump(a5Bot, stepKeys, ensureBotBrainState(a5Bot));
    assert.strictEqual(jumped, true, 'Bot przed blokiem 100 px w ARENA_5 powinien wykonac swiadomy skok na stopien');
    assert.strictEqual(stepKeys.up, true);

    arena5State.gridRows.clear();
  }

  console.log('--- TEST 6: Ucieczka z ognia Molotowa przy lewej granicy Areny 2 ---');
  {
    const { checkPlayerPlatformLanding } = await import('../js/obstacles.js');
    switchArena('ARENA_2', player);
    deathmatchState.active = true;
    deathmatchState.matchPhase = DEATHMATCH_PHASES.ACTIVE;
    deathmatchState.countdownTimer = 0;
    camera.viewWidth = 4000;
    camera.viewHeight = 2400;
    clearDynamicHazards();

    // 6A: Ogien Molotowa x=0..160 na PIPE_01_H1 (y=241, w=605), wolna platforma x=160..605 po prawej
    setBotDifficulty('medium');
    const fireBot = createBotInstance(0, true);
    applyBotClassAndConfig(fireBot, 'STRIKER', 'ORANGE');
    const pipeTopY = 241;
    resetActor(fireBot, 45, pipeTopY - (fireBot.h || 72), 'ORANGE', -1);
    const enemy = createBotInstance(1, true);
    resetActor(enemy, 420, pipeTopY - (enemy.h || 72), 'CYAN', -1);

    for (let fx = 15; fx <= 155; fx += 35) {
      activeSurfaceFires.push({ x: fx, y: pipeTopY, nx: 0, ny: -1, width: 42, life: 240, dead: false });
    }
    const brFire = ensureBotBrainState(fireBot);
    scanTacticalEnvironment(fireBot, enemy, 'ARENA_2', 2400, { lootSearchRange: 0 }, brFire);
    assert.strictEqual(brFire.hazardActive, true, 'Bot w kaluzy Molotowa przy x=0 musi wykryc zagrozenie');
    assert.strictEqual(brFire.hazardType, 'FIRE', 'Typ zagrozenia musi byc FIRE');
    assert.strictEqual(brFire.hazardSafeDir, 1, 'Przy zablokowanej lewej granicy bot musi wybrac otwarta prawa strone (+1)');

    let minX = fireBot.x;
    let maxX = fireBot.x;
    let returnedToFire = false;
    let leftFireOnce = false;
    for (let f = 0; f < 120; f++) {
      enemy.x = 420;
      enemy.y = pipeTopY - (enemy.h || 72);
      enemy.isDead = false;
      enemy.hp = 100;
      updateBotBrain(null, enemy, 2400, () => {}, fireBot, [enemy, fireBot]);
      checkPlayerPlatformLanding(fireBot, 2400);
      if (fireBot.x < minX) minX = fireBot.x;
      if (fireBot.x > maxX) maxX = fireBot.x;
      if (fireBot.x >= 220) leftFireOnce = true;
      else if (leftFireOnce && fireBot.x < 185) returnedToFire = true;
    }
    console.log(`[TEST 6A] minX=${Math.round(minX)}, maxX=${Math.round(maxX)}, end=(${Math.round(fireBot.x)},${Math.round(fireBot.y)}), returnedToFire=${returnedToFire}`);
    assert.ok(minX >= 10, `Bot nie moze pchac sie w lewa sciane swiata (minX=${Math.round(minX)})`);
    assert.ok(maxX >= 220, `Bot musi opuscic strefe ognia w prawo (maxX=${Math.round(maxX)})`);
    assert.strictEqual(returnedToFire, false, 'Bot nie moze natychmiast wracac w plomienie po wyjsciu');
    clearDynamicHazards();

    // 6B: Obie strony po ziemi zablokowane (lewa sciana x=0, prawa TUNNEL_DSW_V1_LEFT x=220) -> wymuszony jetpack w gore
    const trapBot = createBotInstance(2, true);
    applyBotClassAndConfig(trapBot, 'STRIKER', 'ORANGE');
    const trapStartY = 2327 - (trapBot.h || 72);
    resetActor(trapBot, 55, trapStartY, 'ORANGE', 1);
    for (let fx = 15; fx <= 205; fx += 38) {
      activeSurfaceFires.push({ x: fx, y: 2327, nx: 0, ny: -1, width: 42, life: 240, dead: false });
    }
    const brTrap = ensureBotBrainState(trapBot);
    scanTacticalEnvironment(trapBot, null, 'ARENA_2', 2400, { lootSearchRange: 0 }, brTrap);
    assert.strictEqual(brTrap.hazardEvadeUp, true, 'Gdy obie strony po ziemi sa zablokowane, hazardEvadeUp musi byc true');
    assert.strictEqual(brTrap.fireForceJetpack, true, 'Gdy obie strony po ziemi sa zablokowane, fireForceJetpack musi byc true');

    let minY = trapBot.y;
    for (let f = 0; f < 80; f++) {
      updateBotBrain(null, null, 2400, () => {}, trapBot, [trapBot]);
      checkPlayerPlatformLanding(trapBot, 2400);
      if (trapBot.y < minY) minY = trapBot.y;
    }
    console.log(`[TEST 6B] startY=${trapStartY}, minY=${Math.round(minY)}, end=(${Math.round(trapBot.x)},${Math.round(trapBot.y)})`);
    assert.ok(minY < trapStartY - 120, `Bot zamkniety w ogniu musi wystartowac pionowo w gore (minY=${Math.round(minY)} vs startY=${trapStartY})`);
    clearDynamicHazards();
  }

  console.log('\n[SUKCES] Wszystkie testy Etapu 2 AI (most A1, krawedzie, nawis 2-etapowy, makro anti-loop, RPG/ogien/Molotow/Sentry, TAKE_COVER/RETREAT, Arena 5 gridRows, ogien przy krawedzi A2) przeszly!');
}

run().catch((err) => {
  console.error('[BLAD TESTU BOT TACTICS]', err);
  process.exit(1);
});
