// =========================================================================
// TEST-MATCH-STATE-ISOLATION.JS
// Weryfikuje centralny reset tymczasowego stanu meczowego:
// 1. Zerowanie kamizelki/pancerza, helmu, Juggernauta, killstreaków,
//    podniesionej broni z ziemi, efektow statusowych, pociskow/ognia
//    i statystyk rundy przy zakonczeniu i starcie kolejnego meczu.
// 2. Zachowanie trwalego postepu konta (XP, ranga, bazowa Zbrojownia).
// 3. Izolacje zdalnych graczy (remotePlayers) przy starcie nowego meczu MP.
// =========================================================================

import assert from 'node:assert';

globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.innerWidth = 1920;
globalThis.innerHeight = 1080;
globalThis.devicePixelRatio = 1;
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};
globalThis.document = {
  createElement: () => ({
    getContext: () => null,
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
    this.naturalWidth = 128;
    this.naturalHeight = 128;
    this.width = 128;
    this.height = 128;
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

await import('../js/config.js');
await import('../js/world.js');
const { switchArena, resetArena } = await import('../js/obstacles.js');
const { player, createPlayerInstance } = await import('../js/player/state.js');
const { activateJuggernautMode } = await import('../js/player/juggernaut.js');
const { resetAllMatchState, resetCombatantMatchState } = await import('../js/player/matchReset.js');
const { WEAPONS, bullets } = await import('../js/weapons/transform.js');
const { activeProjectiles } = await import('../js/projectiles/state.js');
const { activeSurfaceFires } = await import('../js/weapons/flamethrower/state.js');
const { pickupState, spawnDroppedWeapon } = await import('../js/pickup/index.js');
const { killstreakState, initKillstreaks, registerKillstreakKill, activateKillstreak } = await import('../js/killstreaks/index.js');
const { activeCarePackages } = await import('../js/killstreaks/carePackage.js');
const { activeSentryGuns } = await import('../js/killstreaks/sentryGun.js');
const { saveStoredLoadout, setPendingMatchLoadout } = await import('../js/loadout/state.js');
const { deathmatchState } = await import('../js/deathmatch/index.js');
const { addPlayerXP, getPlayerXP, getLocalPlayerRankInfo } = await import('../js/progression.js');
const {
  networkState,
  remotePlayers,
  getOrCreateRemotePlayer,
  clearAllRemotePlayers,
  resetRemotePlayerMatchState,
  sendPlayerState,
  handleNetworkData
} = await import('../js/network.js');
const { clientConnections } = await import('../js/network/state.js');

async function run() {
  console.log('--- TEST 1: Pelne czyszczenie pancerza, killstreaków, broni, statusow i statystyk po meczu (z zachowaniem XP i rangi) ---');
  {
    storage.clear();
    switchArena('ARENA_2', player);
    initKillstreaks();

    // Bazowy zapisany loadout ze Zbrojowni (powinien zostac przywrocony na kolejny mecz)
    const armoryBase = {
      pocket1: { slots: ['AK47', 'GLOCK', 'KNIFE'], activeSlotIndex: 0 },
      pocket2: { throwables: ['GRENADE'], activeThrowableIndex: 0 },
      previousSlotIndex: 1
    };
    player.armoryLoadout = armoryBase;
    saveStoredLoadout(armoryBase);

    // Zdobycz trwala: XP i awans rangi w trakcie meczu
    const xpBefore = getPlayerXP();
    addPlayerXP(600);
    const xpEarned = getPlayerXP();
    const rankEarned = getLocalPlayerRankInfo();
    assert.ok(xpEarned >= xpBefore + 600, 'Gracz powinien otrzymac XP w trakcie meczu');

    // Zdobycze tymczasowe w trakcie Meczu 1:
    activateJuggernautMode(player); // daje isJuggernaut, hasVest=true, vestHp=250, hasHelmet=true, MINIGUN
    player.hasVest = true;
    player.vestHp = 180;
    player.hasHelmet = true;
    player.helmetHits = 3;
    if (!player.visuals) player.visuals = {};
    player.visuals.hasVest = true;
    player.visuals.hasHelmet = true;

    // Podniesienie obcej broni z ziemi i kolejkowanie pendingMatchLoadout
    player.currentWeapon = WEAPONS.RPG7;
    player.ammo.RPG7.currentAmmo = 0;
    player.ammo.RPG7.reserveAmmo = 0;
    setPendingMatchLoadout(player, { classId: 'ENFORCER', primaryId: 'SNIPER', throwableId: 'MOLOTOV' });

    // Odblokowanie i aktywacja killstreaków
    registerKillstreakKill();
    registerKillstreakKill();
    registerKillstreakKill(); // 3 kille -> UAV
    registerKillstreakKill(); // 4 kille -> CARE_PACKAGE
    assert.ok(killstreakState.availableStreaks.length >= 1, 'W meczu powinny odblokowac sie killstreaki');
    activateKillstreak('UAV');
    activeCarePackages.push({ id: 'cp_test', x: 500, y: 400 });
    activeSentryGuns.push({ id: 'sentry_test', x: 700, y: 400 });

    // Statusy, statystyki i obiekty na arenie
    player.burnTimer = 140;
    player.burnIntensity = 0.9;
    player.infected = true;
    player.isAcidDying = true;
    player.staggerTimer = 20;
    player.kills = 9;
    player.deaths = 2;
    player.score = 900;
    player.headshots = 4;

    const testBot = createPlayerInstance({ isBot: true, x: 900, y: 350 });
    testBot.hasVest = true;
    testBot.vestHp = 100;
    testBot.hasHelmet = true;
    testBot.isJuggernaut = true;
    testBot.kills = 5;
    testBot.burnTimer = 90;

    spawnDroppedWeapon(600, 400, 0, 0, WEAPONS.SNIPER, 1);
    bullets.push({ x: 100, y: 100, vx: 10, vy: 0 });
    activeProjectiles.push({ x: 200, y: 200 });
    activeSurfaceFires.push({ x: 300, y: 400, life: 5 });

    // Opuszczenie / zakonczenie Meczu 1 (centralny reset)
    resetAllMatchState({
      player,
      bots: [testBot],
      remotePlayers: [],
      networkState,
      resetArenaFn: resetArena,
      resetRemotePlayerMatchFn: resetRemotePlayerMatchState,
      resetArena: true,
      resetDeathmatch: true,
      resetZombie: true,
      forceResetZombie: true,
      resetHazards: true
    });

    // Asercje czystosci po wyjsciu z Meczu 1
    assert.strictEqual(player.hasVest, false, 'Kamizelka musi byc zdjeta po zakonczeniu meczu');
    assert.strictEqual(player.vestHp, 0, 'vestHp musi wynosic 0 po zakonczeniu meczu');
    assert.strictEqual(player.hasHelmet, false, 'Helm musi byc zdjety po zakonczeniu meczu');
    assert.strictEqual(player.helmetHits, 0, 'helmetHits musi wynosic 0 po zakonczeniu meczu');
    assert.strictEqual(player.isJuggernaut, false, 'Status Juggernaut musi zostac usuniety');
    assert.strictEqual(player.visuals.hasVest, false, 'visuals.hasVest musi byc false (podglad Lobby/Kreator)');
    assert.strictEqual(player.visuals.hasHelmet, false, 'visuals.hasHelmet musi byc false');

    assert.strictEqual(killstreakState.currentStreak, 0, 'Licznik serii zabojstw musi byc wyzerowany');
    assert.strictEqual(killstreakState.highestStreak, 0, 'highestStreak musi byc wyzerowany');
    assert.strictEqual(killstreakState.availableStreaks.length, 0, 'Kolejka gotowych killstreaków musi byc pusta');
    assert.strictEqual(killstreakState.activeStreaks.length, 0, 'Aktywne killstreaki (np. UAV) musza zostac usuniete');
    assert.strictEqual(activeCarePackages.length, 0, 'Zrzuty zaopatrzenia z poprzedniego meczu musza zniknac');
    assert.strictEqual(activeSentryGuns.length, 0, 'Wiezyczki z poprzedniego meczu musza zniknac');

    assert.strictEqual(player.pendingMatchLoadout, null, 'pendingMatchLoadout musi zostac wyczyszczony');
    // W Meczu 1 player mial setPendingMatchLoadout z primaryId SNIPER tylko jako oczekujacy w tamtym meczu?
    // Sprawdzmy przywrocenie bazowego slotu 0 z armoryLoadout (reset broni z RPG7 z ziemi)
    assert.notStrictEqual(player.currentWeapon.id, 'RPG7', 'Podniesiona bron (RPG7) nie moze przetrwac do kolejnego meczu');
    assert.strictEqual(player.ammo.AK47.currentAmmo, 30, 'Amunicja bazowa musi wrocic do wartosci poczatkowych');
    assert.strictEqual(player.ammo.RPG7.currentAmmo, 1, 'Amunicja RPG7 musi zostac zresetowana');

    assert.strictEqual(player.burnTimer, 0, 'Podpalenie musi byc ugaszone');
    assert.strictEqual(player.infected, false, 'Infekcja zombie musi zostac usunieta');
    assert.strictEqual(player.isAcidDying, false, 'Rozpuszczanie w kwasie musi zostac wyczyszczone');
    assert.strictEqual(player.staggerTimer, 0, 'Ogluszenie musi zostac wyzerowane');
    assert.strictEqual(player.kills, 0, 'Licznik zabojstw rundy musi wynosic 0');
    assert.strictEqual(player.deaths, 0, 'Licznik zgonow rundy musi wynosic 0');
    assert.strictEqual(player.score, 0, 'Wynik punktowy rundy musi wynosic 0');

    assert.strictEqual(testBot.hasVest, false, 'Bot nie moze przenosic kamizelki do kolejnego meczu');
    assert.strictEqual(testBot.vestHp, 0);
    assert.strictEqual(testBot.kills, 0);
    assert.strictEqual(testBot.burnTimer, 0);

    assert.strictEqual(pickupState.droppedWeapons.length, 0, 'Lezace bronie musza zniknac po meczu');
    assert.strictEqual(bullets.length, 0, 'Pociski z poprzedniego meczu musza zostac wyczyszczone');
    assert.strictEqual(activeProjectiles.length, 0, 'Granaty/toporki z poprzedniego meczu musza zostac wyczyszczone');
    assert.strictEqual(activeSurfaceFires.length, 0, 'Rozlane ognie z poprzedniego meczu musza zniknac');
    assert.strictEqual(deathmatchState.active, false, 'deathmatchState.active po wyjsciu musi byc false');

    // Trwaly postep konta pozostaje nietkniety!
    assert.strictEqual(getPlayerXP(), xpEarned, 'Zdobyte XP musi przetrwac po resecie meczu');
    assert.strictEqual(getLocalPlayerRankInfo().rankId, rankEarned.rankId, 'Ranga wojskowa musi przetrwac po resecie meczu');

    // Start kolejnego meczu (np. na Arenie 4) nadal zachowuje czysty pancerz i zero killstreakow
    switchArena('ARENA_4', player, [testBot]);
    resetAllMatchState({
      player,
      bots: [testBot],
      resetArenaFn: resetArena,
      resetArena: true,
      resetDeathmatch: false
    });
    assert.strictEqual(player.hasVest, false, 'Na starcie Meczu 2 kamizelka musi byc wyłączona');
    assert.strictEqual(player.vestHp, 0);
    assert.strictEqual(killstreakState.availableStreaks.length, 0);
    assert.strictEqual(deathmatchState.active, true, 'Na starcie Meczu 2 deathmatch musi pozostac aktywny');
  }

  console.log('--- TEST 2: Izolacja pancerza, statystyk i buforow zdalnych graczy (remotePlayers) przy nowym meczu MP ---');
  {
    clearAllRemotePlayers();
    const sentPackets = [];
    const mockConn = { open: true, send: (pkt) => sentPackets.push(pkt) };
    clientConnections.clear();
    clientConnections.set('peer_mp_iso', mockConn);
    networkState.isConnected = true;
    networkState.isHost = true;
    networkState.lastStateSent = 0;

    const rp = getOrCreateRemotePlayer('peer_mp_iso', 1, 'Rival', 'ORANGE');
    handleNetworkData({
      type: 'p_state',
      seq: 5,
      x: 800,
      y: 400,
      vx: 0,
      vy: 0,
      facing: -1,
      hp: 100,
      maxHp: 100,
      hasVest: true,
      vestHp: 120,
      hasHelmet: true,
      helmetHits: 2,
      isJuggernaut: true,
      isDead: false
    }, 'peer_mp_iso');

    assert.strictEqual(rp.hasVest, true, 'W trakcie Meczu 1 remotePlayer mogl miec kamizelke');
    assert.strictEqual(rp.vestHp, 120);
    assert.strictEqual(rp.hasHelmet, true);
    assert.strictEqual(rp.isJuggernaut, true);
    rp.kills = 6;
    rp.deaths = 1;
    rp.score = 600;

    // Nowy mecz MP przez start_game zeruje zdalnego przeciwnika
    handleNetworkData({ type: 'start_game' }, 'peer_mp_iso');

    assert.strictEqual(rp.hasVest, false, 'Przy nowym meczu MP remotePlayer nie moze miec kamizelki z poprzedniego meczu');
    assert.strictEqual(rp.vestHp, 0);
    assert.strictEqual(rp.hasHelmet, false);
    assert.strictEqual(rp.helmetHits, 0);
    assert.strictEqual(rp.isJuggernaut, false);
    assert.strictEqual(rp.kills, 0);
    assert.strictEqual(rp.deaths, 0);
    assert.strictEqual(rp.score, 0);

    // Wyslanie wyzerowanego p_state lokalnego gracza po resecie
    resetCombatantMatchState(player);
    networkState.lastStateSent = -9999;
    sentPackets.length = 0;
    sendPlayerState(player);
    assert.strictEqual(sentPackets.length, 1);
    assert.strictEqual(sentPackets[0].hasVest, false, 'Pakiet p_state po resecie musi wysylac hasVest: false');
    assert.strictEqual(sentPackets[0].vestHp, 0, 'Pakiet p_state po resecie musi wysylac vestHp: 0');
    assert.strictEqual(sentPackets[0].isJuggernaut, false);
  }

  console.log('[SUKCES] Wszystkie testy izolacji stanu meczowego (kamizelka, killstreaki, loadout, MP, XP) przeszly!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
