// =========================================================================
// SCRIPTS/TEST-BOT-AI-BRAIN.JS
// Kompleksowy pakiet testow nowego mozgu AI botow (3 poziomy trudnosci,
// ARENA_1 RECOVER nad przepascia, look-ahead krawedzi, anti-stuck,
// prawdziwy raycast LOS, zakaz samobojstw RPG-7, unikanie granatow/flar/VTOL,
// ludzki czas reakcji na strzal w plecy oraz zasada prywatny vs otwarty mecz).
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

const _elementsById = new Map();
const _roomDiffButtons = ['easy', 'medium', 'hard'].map((d) => {
  const el = makeMockElement();
  el.dataset.roomBotDiff = d;
  return el;
});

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
    getElementById: (id) => {
      if (!_elementsById.has(id)) {
        _elementsById.set(id, makeMockElement(id));
      }
      return _elementsById.get(id);
    },
    querySelector: () => null,
    querySelectorAll: (sel) => {
      if (sel === '[data-room-bot-diff]') return _roomDiffButtons;
      return [];
    },
    addEventListener: () => {},
    removeEventListener: () => {}
  };
}

setupEnv();

await import('../js/config.js');
await import('../js/world.js');
const { switchArena, checkPlayerPlatformLanding } = await import('../js/obstacles.js');
const { deathmatchState, DEATHMATCH_PHASES } = await import('../js/deathmatch/state.js');
const { camera } = await import('../js/camera.js');
const { ARENA_1_COVERS, ARENA_1_MOUNTAINS } = await import('../js/arenas/arena1/layout.js');
const { arena1AirshipCombatState, resetArena1AirshipCombat } = await import('../js/arenas/arena1/airshipCombat.js');
const { killstreakState } = await import('../js/killstreaks/state.js');
const { resetTacticalFlares, spawnRemoteBurningFlare } = await import('../js/killstreaks/tacticalFlare.js');
const { activeProjectiles } = await import('../js/projectiles/state.js');
const { AeroSuperGrenade } = await import('../js/projectiles/grenade.js');
const { hazardsState, createBarrelInstance, resetHazardsState } = await import('../js/hazards/state.js');
const { WEAPONS, bullets, getWeaponAmmo } = await import('../js/weapons/transform.js');
const { player } = await import('../js/player.js');
const {
  BOT_DIFFICULTY_CONFIG,
  createBotInstance,
  setBotDifficulty,
  getBotDifficulty,
  enforceOpenMatchBotDifficulty,
  updateBotBrain,
  applyBotClassAndConfig
} = await import('../js/bot.js');
const { ensureBotBrainState, checkLookAheadEdge, evaluateLookAheadEdge, checkOverheadClearance } = await import('../js/botSensors.js');
const { resolveBotModeObjective } = await import('../js/botNavigation.js');
const { setDeathmatchMode, DEATHMATCH_MODES } = await import('../js/deathmatch/state.js');
const { lobbyHubState, applyLobbyBotDifficultyPolicy } = await import('../js/ui/lobbyHub.js');
const { wsState } = await import('../js/networkWebSocket.js');

function resetCombatant(c, x, y, team = 'CYAN', facing = 1) {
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
  c.active = true;
  c.frozen = false;
  c.hp = 100;
  c.maxHp = 100;
  c.team = team;
  c.facing = facing;
  c.aimX = x + (c.w || 24) * 0.5 + facing * 160;
  c.aimY = y + 20;
  c.onGround = true;
  c.currentGroundY = y + (c.h || 70);
  c.currentPlatform = null;
  c.isJumping = false;
  c.isJetpacking = false;
  c.jetFuel = 100;
  c.jetMax = 100;
  c.staggerTimer = 0;
  c.staggerRecoveryTimer = 0;
  c.lastAttacker = null;
  c._lockedTarget = null;
  c._brain = null;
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

  console.log('--- TEST 1: Przezywalnosc i RECOVER nad przepascia ARENA_1 na wszystkich 3 poziomach ---');
  for (const diff of ['easy', 'medium', 'hard']) {
    setBotDifficulty(diff);
    const b = createBotInstance(0, true);
    applyBotClassAndConfig(b, 'STRIKER', 'ORANGE');
    b.difficulty = diff;
    // Umiesc bota w otchlani chmur na X=2000, Y=3200 (brak podloza, opadanie w dol)
    resetCombatant(b, 2000, 3200, 'ORANGE', 1);
    b.onGround = false;
    b.isJumping = true;
    b.vy = 2.8;
    b.jetFuel = 90;

    const enemy = createBotInstance(1, true);
    resetCombatant(enemy, 1000, 1200, 'CYAN', 1);

    updateBotBrain(null, enemy, 3960, () => {}, b, [enemy, b]);
    const brain = ensureBotBrainState(b);
    assert.strictEqual(brain.state, 'RECOVER', `[${diff}] Bot nad przepascia musi wejsc w stan RECOVER`);
    assert.strictEqual(brain.rescueActive, true, `[${diff}] Flaga rescueActive musi byc wlaczona`);
    assert.strictEqual(b.isJetpacking, true, `[${diff}] Bot musi natychmiast uruchomic jetpack ratunkowy`);
  }

  // Look-ahead przed krawedzia na Zachodnim Bastionie (krawedz kolo X ~ 1520)
  {
    setBotDifficulty('easy');
    const edgeBot = createBotInstance(0, true);
    applyBotClassAndConfig(edgeBot, 'STRIKER', 'ORANGE');
    resetCombatant(edgeBot, 1475, 1980, 'ORANGE', 1);
    edgeBot.vx = 3.5;
    const cliffAhead = checkLookAheadEdge(edgeBot, 1, 'ARENA_1');
    assert.strictEqual(cliffAhead, true, 'Look-ahead musi wykryc urwisko przed krawedzia ARENA_1');

    // W trybie PATROL bez skoku przez wyrwe bot musi wyhamowac (nie biec w przepasc)
    const farEnemy = createBotInstance(1, true);
    resetCombatant(farEnemy, 3100, 1800, 'CYAN', -1);
    farEnemy.isDead = true;
    updateBotBrain(null, farEnemy, 3960, () => {}, edgeBot, [farEnemy, edgeBot]);
    assert.strictEqual(edgeBot.botKeys.right, false, 'Bot przy urwisku nie moze dalej cisnac w prawo w przepasc');
  }

  console.log('--- TEST 2: Anti-stuck (0.45s / < 12px) na glazie ARENA_1_COVERS i histereza obrotu ---');
  {
    setBotDifficulty('medium');
    const stuckBot = createBotInstance(0, true);
    applyBotClassAndConfig(stuckBot, 'STRIKER', 'ORANGE');
    const cover = ARENA_1_COVERS[0];
    const startX = cover.x - 28;
    const startY = cover.y + 4;
    resetCombatant(stuckBot, startX, startY, 'ORANGE', 1);

    const enemyRight = createBotInstance(1, true);
    resetCombatant(enemyRight, cover.x + 180, startY, 'CYAN', -1);

    let triggeredEscape = false;
    for (let f = 0; f < 34; f++) {
      // Symuluj twarde zablokowanie o glaz (brak realnego przesuniecia)
      stuckBot.x = startX + (f % 2);
      stuckBot.y = startY;
      stuckBot.onGround = true;
      stuckBot.isJumping = false;
      updateBotBrain(null, enemyRight, 3960, () => {}, stuckBot, [enemyRight, stuckBot]);
      const br = ensureBotBrainState(stuckBot);
      if (br.unstuckActionTimer > 0 || stuckBot.botKeys.up) {
        triggeredEscape = true;
        break;
      }
    }
    assert.strictEqual(triggeredEscape, true, 'Detektor zaciecia (0.45s / <12px) musi uruchomic manewr wyjscia');
  }

  console.log('--- TEST 3: Prawdziwy raycast LOS przez ARENA_1_MOUNTAINS oraz zakaz samobojstwa z RPG-7 ---');
  {
    setBotDifficulty('hard');
    const shooterBot = createBotInstance(0, true);
    applyBotClassAndConfig(shooterBot, 'STRIKER', 'ORANGE');
    // Zachodni Bastion vs srodek po drugiej stronie gory a1_west_bastion
    const mtn = ARENA_1_MOUNTAINS.find((m) => m.id === 'a1_west_bastion');
    assert.ok(mtn, 'Musi istniec a1_west_bastion');
    const midX = (mtn._polyBounds.minX + mtn._polyBounds.maxX) * 0.5;
    const midY = (mtn._polyBounds.minY + mtn._polyBounds.maxY) * 0.5;

    resetCombatant(shooterBot, mtn._polyBounds.minX - 60, midY, 'ORANGE', 1);
    const hiddenEnemy = createBotInstance(1, true);
    resetCombatant(hiddenEnemy, mtn._polyBounds.maxX + 60, midY, 'CYAN', -1);

    bullets.length = 0;
    for (let f = 0; f < 25; f++) {
      shooterBot.x = mtn._polyBounds.minX - 60;
      shooterBot.y = midY;
      updateBotBrain(null, hiddenEnemy, 3960, () => {}, shooterBot, [hiddenEnemy, shooterBot]);
    }
    const br = ensureBotBrainState(shooterBot);
    assert.strictEqual(br.hasLos, false, 'Gora ARENA_1_MOUNTAINS musi blokowac raycast LOS bota');
    assert.strictEqual(bullets.length, 0, 'Bot bez LOS nie moze ladowac magazynka w skale');

    // Test zakazu samobojstwa z RPG-7 z bliska (90 px) oraz przed przeszkoda (< 120 px)
    const rpgBot = createBotInstance(2, true);
    applyBotClassAndConfig(rpgBot, 'STRIKER', 'ORANGE');
    resetCombatant(rpgBot, 1050, 1800, 'ORANGE', 1);
    rpgBot.currentWeapon = WEAPONS.RPG7;
    const rpgAmmo = getWeaponAmmo(rpgBot, WEAPONS.RPG7);
    rpgAmmo.currentAmmo = 1;
    rpgAmmo.reserveAmmo = 3;

    const closeEnemy = createBotInstance(3, true);
    resetCombatant(closeEnemy, 1140, 1800, 'CYAN', -1); // 90 px odleglosci!

    bullets.length = 0;
    const prevRpgCount = activeProjectiles.length;
    for (let f = 0; f < 15; f++) {
      updateBotBrain(null, closeEnemy, 3960, () => {}, rpgBot, [closeEnemy, rpgBot]);
    }
    assert.notStrictEqual(rpgBot.currentWeapon.id, 'RPG7', 'Bot z RPG-7 przy wrogu na 90 px musi przelaczyc bron zamiast strzelac sobie pod nogi');
    assert.strictEqual(activeProjectiles.length, prevRpgCount, 'Nie wolno odpalic rakiety RPG-7 na dystansie 90 px');

    // Przeszkoda/beczka < 120 px przed lufa z RPG-7 przy dalekim wrogu (500 px)
    resetHazardsState();
    resetCombatant(rpgBot, 1000, 1800, 'ORANGE', 1);
    rpgBot.currentWeapon = WEAPONS.RPG7;
    rpgAmmo.currentAmmo = 1;
    hazardsState.barrels.push(createBarrelInstance({ id: 'rpg_block_b', type: 'EXPLOSIVE', x: 1065, y: 1810 }));
    const farTarget = createBotInstance(4, true);
    resetCombatant(farTarget, 1500, 1800, 'CYAN', -1);
    ensureBotBrainState(rpgBot).forceSensorRefresh = true;
    for (let f = 0; f < 10; f++) {
      updateBotBrain(null, farTarget, 3960, () => {}, rpgBot, [farTarget, rpgBot]);
    }
    assert.notStrictEqual(rpgBot.currentWeapon.id, 'RPG7', 'Bot z RPG-7 przed przeszkoda/beczka < 120 px musi zmienic bron zamiast wysadzic sie');
    resetHazardsState();
  }

  console.log('--- TEST 4: Unikanie granatu 2.5s, flary #2 NALOT i ludzka reakcja na strzal w plecy ---');
  {
    activeProjectiles.length = 0;
    resetTacticalFlares();
    resetArena1AirshipCombat();
    resetHazardsState();

    // 4A. Strzal w plecy: poziom 3 (hard) NIE obraca sie w klatce 1 (0 ms), tylko po czasie reakcji
    setBotDifficulty('hard');
    const victimBot = createBotInstance(0, true);
    applyBotClassAndConfig(victimBot, 'STRIKER', 'ORANGE');
    resetCombatant(victimBot, 1150, 1800, 'ORANGE', 1); // patrzy w PRAWO (+1)
    const brVictim = ensureBotBrainState(victimBot);
    brVictim.prevHp = 100;

    const backAttacker = createBotInstance(1, true);
    resetCombatant(backAttacker, 880, 1800, 'CYAN', 1); // stoi za plecami (-X)
    // Symuluj trafienie z tylu
    victimBot.hp = 82;
    victimBot.lastAttacker = backAttacker;

    // Klatka 1: bot NIE moze sie jeszcze odwrocic w 0 ms!
    updateBotBrain(null, null, 3960, () => {}, victimBot, [victimBot, backAttacker]);
    assert.strictEqual(victimBot.facing, 1, 'Poziom 3 nie moze obrocic sie w 0 ms (klatka 1 po trafieniu w plecy)');
    assert.ok(brVictim.backstabReactTimer > 0, 'Musi byc aktywny ludzki timer reakcji na strzal w plecy');

    // Po odczekaniu okna reakcji (~15 klatek) bot obraca sie ku napastnikowi
    for (let f = 0; f < 16; f++) {
      updateBotBrain(null, null, 3960, () => {}, victimBot, [victimBot, backAttacker]);
    }
    assert.strictEqual(victimBot.facing, -1, 'Po uplywie ludzkiego czasu reakcji bot musi obrocic sie do napastnika za plecami');

    // 4B. Granat 2.5s pod nogami uruchamia EVADE_HAZARD
    activeProjectiles.length = 0;
    setBotDifficulty('hard');
    const evadeBot = createBotInstance(2, true);
    applyBotClassAndConfig(evadeBot, 'STRIKER', 'ORANGE');
    resetCombatant(evadeBot, 1100, 1823, 'ORANGE', 1);
    const gren = new AeroSuperGrenade(backAttacker, 1085, 1875);
    gren.x = 1085;
    gren.y = 1875;
    gren.vx = 0;
    gren.vy = 0;
    gren.fuse = 120;
    activeProjectiles.push(gren);

    for (let f = 0; f < 6; f++) {
      updateBotBrain(null, null, 3960, () => {}, evadeBot, [evadeBot]);
    }
    const brEvade = ensureBotBrainState(evadeBot);
    assert.strictEqual(brEvade.hazardActive, true, 'Bot musi wykryc granat 2.5s w zasiegu razenia');
    assert.strictEqual(brEvade.hazardType, 'GRENADE');
    assert.strictEqual(brEvade.state, 'EVADE_HAZARD', 'Bot musi przejsc w stan EVADE_HAZARD przy granacie pod stopami');
    assert.strictEqual(evadeBot.botKeys.right, true, 'Bot po prawej stronie granatu musi uciekac w prawo');
    activeProjectiles.length = 0;

    // 4C. Flara #2 NALOT
    const flare = spawnRemoteBurningFlare('MORTAR_STRIKE', 1110, 1860, backAttacker);
    assert.ok(flare, 'Flara #2 NALOT musi zostac utworzona');
    brEvade.forceSensorRefresh = true;
    for (let f = 0; f < 6; f++) {
      updateBotBrain(null, null, 3960, () => {}, evadeBot, [evadeBot]);
    }
    assert.strictEqual(brEvade.hazardActive, true, 'Bot musi wykryc flara #2 NALOT');
    assert.strictEqual(brEvade.hazardType, 'FLARE_NALOT');
    assert.strictEqual(brEvade.state, 'EVADE_HAZARD', 'Bot musi uciekac ze strefy nalotu flary #2');
    resetTacticalFlares();

    // 4C2. Strefa #3 DZIALKO VTOL
    arena1AirshipCombatState.gunship.active = true;
    arena1AirshipCombatState.gunship.owner = backAttacker;
    arena1AirshipCombatState.gunship.aimPoint.active = true;
    arena1AirshipCombatState.gunship.aimPoint.x = 1120;
    arena1AirshipCombatState.gunship.aimPoint.y = 1835;
    brEvade.forceSensorRefresh = true;
    for (let f = 0; f < 6; f++) {
      updateBotBrain(null, null, 3960, () => {}, evadeBot, [evadeBot]);
    }
    assert.strictEqual(brEvade.hazardActive, true, 'Bot musi wykryc strefe ognia #3 DZIALKO VTOL');
    assert.strictEqual(brEvade.hazardType, 'VTOL_GUNSHIP');
    assert.strictEqual(brEvade.state, 'EVADE_HAZARD', 'Bot musi opuscic strefe razenia dzialka VTOL');
    resetArena1AirshipCombat();

    // 4D. Okazja na beczke przy wrogu (test czystego skanu w botSensors)
    const barrel = createBarrelInstance({ id: 'test_b1', type: 'EXPLOSIVE', x: 1320, y: 1830 });
    hazardsState.barrels.push(barrel);
    const targetNearBarrel = createBotInstance(3, true);
    resetCombatant(targetNearBarrel, 1345, 1800, 'CYAN', -1);
    resetCombatant(evadeBot, 1020, 1800, 'ORANGE', 1);
    ensureBotBrainState(evadeBot).forceSensorRefresh = true;
    updateBotBrain(null, targetNearBarrel, 3960, () => {}, evadeBot, [evadeBot, targetNearBarrel]);
    assert.strictEqual(ensureBotBrainState(evadeBot).barrelOppActive, true, 'Sensor musi wykryc wybuchowa beczke blisko wroga gdy bot jest w bezpiecznej odleglosci');
    resetHazardsState();
  }

  console.log('--- TEST 5: Realne skalowanie parametrow 3 poziomow (1 < 2 < 3, bez aimbota 0 ms) ---');
  {
    const e = BOT_DIFFICULTY_CONFIG.easy;
    const m = BOT_DIFFICULTY_CONFIG.medium;
    const h = BOT_DIFFICULTY_CONFIG.hard;

    assert.ok(e.reactionFramesMin > m.reactionFramesMin && m.reactionFramesMin > h.reactionFramesMin, 'Czas reakcji musi malec z poziomem');
    assert.ok(h.reactionFramesMin >= 6, 'Poziom 3 musi zachowac ludzki czas reakcji > 0 ms (~110+ ms)');
    assert.ok(e.aimErrorMax > m.aimErrorMax && m.aimErrorMax > h.aimErrorMax, 'Rozrzut musi malec z poziomem');
    assert.ok(e.aimLerp < m.aimLerp && m.aimLerp < h.aimLerp, 'Predkosc sledzenia celownika musi rosnac');
    assert.ok(e.leadPrediction < m.leadPrediction && m.leadPrediction < h.leadPrediction, 'Wyprzedzenie celu (lead) musi rosnac');
    assert.ok(e.barrelHuntChance < m.barrelHuntChance && m.barrelHuntChance < h.barrelHuntChance, 'Polowanie na beczki musi rosnac');
    assert.ok(e.grenadeChance < m.grenadeChance && m.grenadeChance < h.grenadeChance, 'Czestotliwosc granatow musi rosnac');
    assert.ok(e.memoryFrames < m.memoryFrames && m.memoryFrames < h.memoryFrames, 'Pamiec pozycji celu musi rosnac');
  }

  console.log('--- TEST 6: Zasada prywatny vs otwarty mecz (klient UI + stan) ---');
  {
    wsState.connected = false;
    wsState.roomId = null;

    // 1. Prywatny pokoj w zakladce room -> odblokowuje selektor i pozwala na poziom 3 (hard)
    lobbyHubState.activeTab = 'room';
    lobbyHubState.roomVisibility = 'private';
    lobbyHubState.privateBotDifficulty = 'hard';
    const privRes = applyLobbyBotDifficultyPolicy();
    assert.strictEqual(privRes.isPrivateFlow, true);
    assert.strictEqual(privRes.activeDiff, 'hard');
    assert.strictEqual(getBotDifficulty(), 'hard', 'Prywatny pokoj musi zachowac wybrany poziom 3 (hard)');
    assert.strictEqual(_elementsById.get('lobby-room-bot-diff-box').style.display, 'flex', 'Selektor trudnosci musi byc widoczny w pokoju prywatnym');

    // 2. Przelaczenie na otwarty (public) -> ukrywa selektor i natychmiast wymusza poziom 2 (medium) bez wycieku!
    lobbyHubState.roomVisibility = 'public';
    const pubRes = applyLobbyBotDifficultyPolicy();
    assert.strictEqual(pubRes.isPrivateFlow, false);
    assert.strictEqual(pubRes.activeDiff, 'medium');
    assert.strictEqual(getBotDifficulty(), 'medium', 'Otwarty pokoj musi natychmiast wymusic poziom 2 (medium)');
    assert.strictEqual(_elementsById.get('lobby-room-bot-diff-box').style.display, 'none', 'Selektor trudnosci musi byc ukryty w pokoju otwartym');

    // 3. Przelaczenie z prywatnego (easy) do Szybkiego Meczu (quick) -> ukrywa selektor i resetuje na poziom 2!
    lobbyHubState.roomVisibility = 'private';
    lobbyHubState.privateBotDifficulty = 'easy';
    applyLobbyBotDifficultyPolicy();
    assert.strictEqual(getBotDifficulty(), 'easy');

    lobbyHubState.activeTab = 'quick';
    const quickRes = applyLobbyBotDifficultyPolicy();
    assert.strictEqual(quickRes.isPrivateFlow, false);
    assert.strictEqual(getBotDifficulty(), 'medium', 'Szybki Mecz musi resetowac trudnosc na poziom 2 bez wycieku z prywatnego');
    assert.strictEqual(_elementsById.get('lobby-quick-bots-diff-box').style.display, 'none');

    // 4. Przelaczenie z powrotem do prywatnego nadal pamieta prywatna preferencje hosta (easy), ale nigdy nie wycieka do otwartego!
    lobbyHubState.activeTab = 'room';
    lobbyHubState.roomVisibility = 'private';
    applyLobbyBotDifficultyPolicy();
    assert.strictEqual(getBotDifficulty(), 'easy');
    enforceOpenMatchBotDifficulty();
    assert.strictEqual(getBotDifficulty(), 'medium');
  }

  console.log('--- TEST 7: Ucieczka spod brzucha a1_torn_lower (ARENA_1, pelna fizyka poligonow, <= 240 klatek) ---');
  {
    setBotDifficulty('medium');
    const underBot = createBotInstance(0, true);
    applyBotClassAndConfig(underBot, 'STRIKER', 'ORANGE');
    const startX = 2220;
    const startY = 2380;
    resetCombatant(underBot, startX, startY, 'ORANGE', 1);
    underBot.onGround = false;
    underBot.isJumping = true;
    underBot.vy = 1.0;
    underBot.jetFuel = 100;
    underBot.jetMax = 100;

    const farEnemy = createBotInstance(1, true);
    resetCombatant(farEnemy, 2900, 1700, 'CYAN', -1);

    const br = ensureBotBrainState(underBot);
    const clearAtStart = checkOverheadClearance(underBot, 2100, 'ARENA_1', br);
    assert.strictEqual(clearAtStart, false, 'checkOverheadClearance musi wykryc brzuch a1_torn_lower nad glowa bota');
    assert.strictEqual(br.overheadBlocked, true, 'Flaga overheadBlocked musi byc true pod nawisem a1_torn_lower');

    let minXReached = underBot.x;
    let landedOnSafeLedge = false;
    let clearFrame = -1;
    for (let f = 0; f < 240; f++) {
      updateBotBrain(null, farEnemy, 3960, () => {}, underBot, [farEnemy, underBot]);
      checkPlayerPlatformLanding(underBot, 3960);
      if (underBot.x < minXReached) minXReached = underBot.x;
      if (clearFrame === -1 && !br.overheadBlocked) clearFrame = f;
      if (underBot.onGround && underBot.y < 2300) {
        landedOnSafeLedge = true;
        break;
      }
    }
    const endX = Math.round(underBot.x);
    const endY = Math.round(underBot.y);
    console.log(`[TEST 7] start=(${startX}, ${startY}) -> end=(${endX}, ${endY}), minX=${Math.round(minXReached)}, clearFrame=${clearFrame}, onGround=${underBot.onGround}, fuel=${Math.round(underBot.jetFuel)}`);

    assert.strictEqual(underBot.isDead, false, 'Bot pod nawisem a1_torn_lower nie moze zginac w przepasci');
    assert.ok(minXReached < 2030, `Bot musi wyleciec poziomo poza obrys a1_torn_lower (minX=2030), osiagnal minX=${Math.round(minXReached)}`);
    assert.ok(landedOnSafeLedge || underBot.y < 2220, `Bot musi wyladowac na gornej polce lub wzniesc sie powyzej brzucha gory, end=(${endX},${endY}), onGround=${underBot.onGround}`);
  }

  console.log('--- TEST 8: Zejscie z a1_torn_upper do wroga na a1_torn_lower i odzyskanie LOS (<= 360 klatek) ---');
  {
    setBotDifficulty('medium');
    const upperBot = createBotInstance(0, true);
    applyBotClassAndConfig(upperBot, 'STRIKER', 'ORANGE');
    const startX = 2640;
    const startY = 1518;
    resetCombatant(upperBot, startX, startY, 'ORANGE', -1);

    const lowerEnemy = createBotInstance(1, true);
    const enemyX = 2580;
    const enemyY = 2096;
    resetCombatant(lowerEnemy, enemyX, enemyY, 'CYAN', -1);

    // Sprawdz tez klasyfikacje krawedzi DROP_TO_LEDGE na lewej krawedzi a1_torn_upper
    const probeBot = createBotInstance(2, true);
    resetCombatant(probeBot, 2405, 1835, 'ORANGE', -1);
    const edgeState = evaluateLookAheadEdge(probeBot, -1, 'ARENA_1', ensureBotBrainState(probeBot));
    assert.strictEqual(edgeState, 'DROP_TO_LEDGE', 'Lewa krawedz a1_torn_upper nad a1_torn_lower musi zwracac DROP_TO_LEDGE');

    const br = ensureBotBrainState(upperBot);
    let initialNoLos = false;
    let usedDropDown = false;
    let descendedToLower = false;
    let regainedLos = false;
    let losFrame = -1;

    // Clean path without old mid-air navOvTimer/navFuelRest brake lands closer to enemy (~248-330f)
    for (let f = 0; f < 360; f++) {
      // Utrzymaj wroga nieruchomo na a1_torn_lower
      lowerEnemy.x = enemyX;
      lowerEnemy.y = enemyY;
      lowerEnemy.vx = 0;
      lowerEnemy.vy = 0;
      lowerEnemy.hp = 100;
      lowerEnemy.isDead = false;

      updateBotBrain(null, lowerEnemy, 3960, () => {}, upperBot, [lowerEnemy, upperBot]);
      checkPlayerPlatformLanding(upperBot, 3960);
      if (f === 0 && !br.hasLos) initialNoLos = true;
      if (br.verticalFlankMode === 'DROP_DOWN') usedDropDown = true;
      if (upperBot.y > 1960) descendedToLower = true;
      if (descendedToLower && br.hasLos && upperBot.onGround) {
        regainedLos = true;
        losFrame = f;
        break;
      }
    }
    const endX = Math.round(upperBot.x);
    const endY = Math.round(upperBot.y);
    console.log(`[TEST 8] start=(${startX}, ${startY}) -> end=(${endX}, ${endY}), enemy=(${enemyX}, ${enemyY}), losFrame=${losFrame}, hasLos=${br.hasLos}, onGround=${upperBot.onGround}`);

    assert.strictEqual(upperBot.isDead, false, 'Bot schodzacy z a1_torn_upper nie moze zginac');
    assert.strictEqual(initialNoLos, true, 'Na starcie a1_torn_upper musi blokowac LOS miedzy botem a wrogiem na a1_torn_lower');
    assert.strictEqual(usedDropDown, true, 'Bot bez LOS do wroga pietro nizej musi wejsc w tryb DROP_DOWN');
    assert.strictEqual(descendedToLower, true, `Bot musi zejsc z gornej polki a1_torn_upper (endY=${endY})`);
    assert.strictEqual(regainedLos, true, `Bot po zejsciu na a1_torn_lower musi odzyskac LOS do wroga (end=(${endX},${endY}))`);
  }

  console.log('--- TEST 9: Wlot pod Polnocnym Szczytem / kominem (ARENA_1, brak falszywego blokowania, <= 220 klatek) ---');
  {
    setBotDifficulty('medium');
    const chimneyBot = createBotInstance(0, true);
    applyBotClassAndConfig(chimneyBot, 'STRIKER', 'ORANGE');
    const startX = 970;
    const startY = 1815;
    resetCombatant(chimneyBot, startX, startY, 'ORANGE', 1);

    const highEnemy = createBotInstance(1, true);
    const enemyX = 1320;
    const enemyY = 550;
    resetCombatant(highEnemy, enemyX, enemyY, 'CYAN', -1);

    const br = ensureBotBrainState(chimneyBot);
    const clearUnderMouth = checkOverheadClearance(chimneyBot, enemyY, 'ARENA_1', br);
    assert.strictEqual(clearUnderMouth, true, 'Pod wlotem komina (przeswit > 115 px) checkOverheadClearance nie moze falszywie blokowac lotu');
    assert.strictEqual(br.overheadBlocked, false, 'Flaga overheadBlocked musi byc false przy przeswicie >= 115 px');

    let minYReached = chimneyBot.y;
    for (let f = 0; f < 220; f++) {
      highEnemy.x = enemyX;
      highEnemy.y = enemyY;
      highEnemy.vx = 0;
      highEnemy.vy = 0;
      highEnemy.hp = 100;
      highEnemy.isDead = false;

      updateBotBrain(null, highEnemy, 3960, () => {}, chimneyBot, [highEnemy, chimneyBot]);
      checkPlayerPlatformLanding(chimneyBot, 3960);
      if (chimneyBot.y < minYReached) minYReached = chimneyBot.y;
    }
    const endX = Math.round(chimneyBot.x);
    const endY = Math.round(chimneyBot.y);
    const minY = Math.round(minYReached);
    console.log(`[TEST 9] start=(${startX}, ${startY}) -> end=(${endX}, ${endY}), minY=${minY}, enemy=(${enemyX}, ${enemyY}), dead=${chimneyBot.isDead}`);

    assert.strictEqual(chimneyBot.isDead, false, 'Bot wlatujacy w komin pod Polnocnym Szczytem nie moze zginac');
    assert.ok(minY < startY - 300, `Bot musi wyraznie wzbic sie w gore w strone komina (minY=${minY} vs startY=${startY})`);
  }

  console.log('--- TEST 10: Ucieczka ze wschodniego rogu przez szczeline GAP_CROSS i separacja sojusznikow (<= 260 klatek) ---');
  {
    setBotDifficulty('medium');
    const eastBot = createBotInstance(0, true);
    applyBotClassAndConfig(eastBot, 'STRIKER', 'ORANGE');
    const startX = 3860;
    const startY = 315;
    resetCombatant(eastBot, startX, startY, 'ORANGE', -1);

    const westEnemy = createBotInstance(1, true);
    const enemyX = 2850;
    const enemyY = 355;
    resetCombatant(westEnemy, enemyX, enemyY, 'CYAN', 1);

    const br = ensureBotBrainState(eastBot);
    let usedGapCross = false;
    for (let f = 0; f < 260; f++) {
      westEnemy.x = enemyX;
      westEnemy.y = enemyY;
      westEnemy.vx = 0;
      westEnemy.vy = 0;
      westEnemy.hp = 100;
      westEnemy.isDead = false;

      updateBotBrain(null, westEnemy, 3960, () => {}, eastBot, [westEnemy, eastBot]);
      checkPlayerPlatformLanding(eastBot, 3960);
      if (br.verticalFlankMode === 'GAP_CROSS' || br.gapCrossTimer > 0) usedGapCross = true;
    }
    const finalX = Math.round(eastBot.x);
    const finalY = Math.round(eastBot.y);
    console.log(`[TEST 10] start=(${startX}, ${startY}) -> end=(${finalX}, ${finalY}), enemy=(${enemyX}, ${enemyY}), usedGapCross=${usedGapCross}, onGround=${eastBot.onGround}, dead=${eastBot.isDead}`);

    assert.strictEqual(eastBot.isDead, false, 'Bot uciekajacy ze wschodniego rogu nie moze zginac w przepasci');
    assert.strictEqual(usedGapCross, true, 'Bot musi uruchomic przelot GAP_CROSS nad szczelina wschodnia');
    assert.ok(finalX < startX - 280, `Bot musi odleciec w lewo z prawego rogu (finalX=${finalX} vs startX=${startX})`);

    // Podtest 10B: 3 sklejone sojusznicze boty w prawym rogu bez LOS musza sie rozproszyc i opuscic rog
    activeProjectiles.length = 0;
    const allies = [0, 1, 2].map((idx) => {
      const a = createBotInstance(idx, true);
      applyBotClassAndConfig(a, 'STRIKER', 'ORANGE');
      resetCombatant(a, 3860, 315, 'ORANGE', -1);
      return a;
    });
    const hiddenEnemy = createBotInstance(3, true);
    resetCombatant(hiddenEnemy, 1200, 1820, 'CYAN', 1);
    for (let f = 0; f < 260; f++) {
      hiddenEnemy.x = 1200;
      hiddenEnemy.y = 1820;
      hiddenEnemy.vx = 0;
      hiddenEnemy.vy = 0;
      hiddenEnemy.hp = 100;
      hiddenEnemy.isDead = false;
      for (let i = 0; i < allies.length; i++) {
        updateBotBrain(null, hiddenEnemy, 3960, () => {}, allies[i], [hiddenEnemy, allies[0], allies[1], allies[2]]);
        checkPlayerPlatformLanding(allies[i], 3960);
      }
    }
    for (let i = 0; i < allies.length; i++) {
      assert.strictEqual(allies[i].isDead, false, `Sojusznik ${i + 1} nie moze zginac podczas ucieczki z rogu`);
      assert.ok(allies[i].x < 3500, `Sojusznik ${i + 1} musi opuscic prawy rog mapy (x=${Math.round(allies[i].x)})`);
    }
  }

  console.log('--- TEST 11: Makro-cel z trybu gry (TDM / FFA / fallback centrum / rozproszenie 3 sojusznikow) ---');
  {
    setBotDifficulty('medium');
    for (const modeKey of [DEATHMATCH_MODES.TDM, DEATHMATCH_MODES.FFA]) {
      setDeathmatchMode(modeKey);
      const scoutBot = createBotInstance(0, true);
      applyBotClassAndConfig(scoutBot, 'STRIKER', modeKey === DEATHMATCH_MODES.FFA ? 'FFA_BOT_1' : 'ORANGE');
      const startX = 3860;
      const startY = 315;
      resetCombatant(scoutBot, startX, startY, scoutBot.team, -1);

      const farEnemy = createBotInstance(1, true);
      resetCombatant(farEnemy, 590, 670, modeKey === DEATHMATCH_MODES.FFA ? 'FFA_BOT_2' : 'CYAN', 1);

      updateBotBrain(null, farEnemy, 3960, () => {}, scoutBot, [farEnemy, scoutBot]);
      const br = ensureBotBrainState(scoutBot);
      assert.ok(br.modeObjective && br.modeObjective.active, `[${modeKey}] brain.modeObjective musi byc aktywny`);
      assert.strictEqual(br.modeObjective.kind, 'HUNT_ENEMY', `[${modeKey}] Makro-cel musi wskazywac na wroga na drugiej stronie mapy`);
      assert.ok(br.modeObjective.x >= 220 && br.modeObjective.x <= 3780, `[${modeKey}] Makro-cel nie moze wskazywac w martwy rog mapy (x=${br.modeObjective.x})`);

      for (let f = 0; f < 30; f++) {
        farEnemy.x = 590;
        farEnemy.y = 670;
        farEnemy.vx = 0;
        farEnemy.vy = 0;
        farEnemy.isDead = false;
        farEnemy.hp = 100;
        updateBotBrain(null, farEnemy, 3960, () => {}, scoutBot, [farEnemy, scoutBot]);
        checkPlayerPlatformLanding(scoutBot, 3960);
      }
      assert.ok(scoutBot.x < startX - 60, `[${modeKey}] Bot na skrajnej wyspie musi aktywnie ruszyc w strone makro-celu (x=${Math.round(scoutBot.x)} vs ${startX})`);
    }

    // TDM: 3 sojusznicze boty dostaja zroznicowane makro-cele (rozproszenie bez zbijania w jeden punkt)
    setDeathmatchMode(DEATHMATCH_MODES.TDM);
    const tdmAllies = [0, 1, 2].map((idx) => {
      const a = createBotInstance(idx, true);
      applyBotClassAndConfig(a, 'STRIKER', 'ORANGE');
      resetCombatant(a, 3860, 315, 'ORANGE', -1);
      return a;
    });
    const enemyA = createBotInstance(3, true);
    resetCombatant(enemyA, 1100, 1820, 'CYAN', 1);
    const enemyB = createBotInstance(4, true);
    resetCombatant(enemyB, 1450, 1820, 'CYAN', 1);

    for (let i = 0; i < tdmAllies.length; i++) {
      updateBotBrain(null, enemyA, 3960, () => {}, tdmAllies[i], [enemyA, enemyB, tdmAllies[0], tdmAllies[1], tdmAllies[2]]);
    }
    const objXs = tdmAllies.map((a) => Math.round(ensureBotBrainState(a).modeObjective.x));
    const uniqueXCount = new Set(objXs).size;
    assert.ok(uniqueXCount >= 2, `3 sojusznicze boty TDM musza dostac zroznicowane cele X (otrzymano: ${objXs.join(', ')})`);

    // Fallback gdy wszyscy wrogowie sie respawnuja + sprawdzenie celu strefowego
    const fallbackBrain = ensureBotBrainState(tdmAllies[0]);
    fallbackBrain.modeObjective.active = false;
    const fbObj = resolveBotModeObjective(tdmAllies[0], fallbackBrain, [], tdmAllies.slice(1), { arenaId: 'ARENA_1', mode: 'TDM', worldWidth: 4000, centerX: 2000, centerY: 1850 });
    assert.strictEqual(fbObj.kind, 'PATROL_CENTER');
    assert.ok(fbObj.x >= 1800 && fbObj.x <= 2200, `Fallback musi kierowac ku centrum areny, nie w rog (x=${fbObj.x})`);

    fallbackBrain.modeObjective.active = false;
    const zoneObj = resolveBotModeObjective(tdmAllies[1], fallbackBrain, [], [], { arenaId: 'ARENA_1', mode: 'ZONE', worldWidth: 4000, objectiveZone: { active: true, id: 'hill_1', x: 2050, y: 1850 } });
    assert.strictEqual(zoneObj.kind, 'MODE_ZONE');

    console.log(`[TEST 11] TDM/FFA modeObjective aktywne, rozproszenie 3 sojusznikow X=[${objXs.join(', ')}], fallback=${Math.round(fbObj.x)}`);
  }

  console.log('--- TEST 12: Zakaz skakania w miejscu przy prawej granicy mapy (ARENA_1) ---');
  {
    setBotDifficulty('medium');
    setDeathmatchMode(DEATHMATCH_MODES.TDM);
    const worldW = 4000;
    const borderBot = createBotInstance(0, true);
    applyBotClassAndConfig(borderBot, 'STRIKER', 'ORANGE');
    const startX = worldW - 45;
    const startY = 295;
    resetCombatant(borderBot, startX, startY, 'ORANGE', 1);
    const br = ensureBotBrainState(borderBot);
    br.verticalFlankDir = 1;
    br.verticalFlankLockTimer = 60;
    br.underhangEscapeDir = 1;
    br.underhangLockTimer = 60;

    const borderEnemy = createBotInstance(1, true);
    resetCombatant(borderEnemy, worldW - 30, 120, 'CYAN', -1);

    let minX = borderBot.x;
    let borderStuckJumps = 0;
    let prevJumping = !!borderBot.isJumping;

    for (let f = 0; f < 140; f++) {
      borderEnemy.x = worldW - 30;
      borderEnemy.y = 120;
      borderEnemy.vx = 0;
      borderEnemy.vy = 0;
      borderEnemy.hp = 100;
      borderEnemy.isDead = false;

      updateBotBrain(null, borderEnemy, 3960, () => {}, borderBot, [borderEnemy, borderBot]);
      checkPlayerPlatformLanding(borderBot, 3960);

      if (borderBot.x < minX) minX = borderBot.x;
      if (borderBot.x > worldW - 110 && borderBot.isJumping && !prevJumping) {
        borderStuckJumps++;
      }
      prevJumping = !!borderBot.isJumping;
    }

    const finalX = Math.round(borderBot.x);
    const minXRounded = Math.round(minX);
    console.log(`[TEST 12] start=${startX} -> end=${finalX}, minX=${minXRounded}, borderStuckJumps=${borderStuckJumps}, dead=${borderBot.isDead}`);

    assert.strictEqual(borderBot.isDead, false, 'Bot przy prawej granicy mapy nie moze zginac');
    assert.ok(finalX < worldW - 200 || minX < worldW - 200, `Bot musi odejsc od prawej granicy do srodka wyspy (finalX=${finalX}, minX=${minXRounded})`);
    assert.ok(borderStuckJumps <= 1, `Bot nie moze skakac w miejscu przy prawej granicy (borderStuckJumps=${borderStuckJumps})`);
  }

  console.log('\n[SUKCES] Wszystkie testy mozgu AI botow (3 poziomy, RECOVER, nawisy, DROP_DOWN, CLIMB_AROUND, GAP_CROSS, modeObjective, zakaz skakania przy granicy, LOS, RPG, zagrozenia, prywatny vs otwarty) przeszly!');
}

run().catch((err) => {
  console.error('[BLAD TESTU BOT AI BRAIN]', err);
  process.exit(1);
});
