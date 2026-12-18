// =============================================================================
// SCRIPTS/TEST-PAUSE-MENU-LOADOUT.JS - TESTY TACTICAL PAUSE HUB I RESPAWNU
// Weryfikuje:
// 1. budowe tabeli wynikow (gracze, boty, odznaki rang SVG, K/D/PKT/PING) dla TDM i FFA,
// 2. brak natychmiastowej zmiany klasy/broni u zywego gracza (pendingMatchLoadout),
// 3. automatyczne nalozenie nowej klasy (h/hitboxHeight/hp) i broni przy respawnie
//    wraz z wyczyszczeniem pendingMatchLoadout.
// =============================================================================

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

async function run() {
  await import('../js/config.js');
  await import('../js/world.js');
  const {
    createPlayerInstance,
    setPlayerClass
  } = await import('../js/player/state.js');
  const { WEAPONS } = await import('../js/weapons.js');
  const { CLASSES } = await import('../js/classes/index.js');
  const {
    initPlayerLoadout,
    setPendingMatchLoadout,
    getPendingMatchLoadout,
    applyPendingMatchLoadoutOnRespawn,
    normalizeLoadoutClassId,
    normalizeLoadoutGender
  } = await import('../js/loadout/index.js');
  const {
    buildPauseScoreboardData,
    renderRankInsigniaSvg
  } = await import('../js/ui/pauseMenu.js');

  console.log('--- TEST 1: Tabela wynikow TDM i FFA z odznakami rang, K/D/PKT i PING ---');
  const localP = createPlayerInstance({ name: 'JaOperator', team: 'CYAN', isDead: false });
  const remoteAlly = { peerId: 'rp_1', active: true, isRemote: true, isDead: false, team: 'CYAN', name: 'SnajperPL', rankId: 'KAPITAN' };
  const botEnemy = { id: 'bot_1', active: true, isBot: true, botIndex: 0, isDead: true, team: 'ORANGE', name: 'SGT. STRIKER' };

  const fakeDmParticipants = [
    { id: 'player', isPlayer: true, ref: localP, team: 'CYAN', kills: 4, deaths: 1 },
    { id: 'rp_1', isPlayer: false, ref: remoteAlly, team: 'CYAN', kills: 7, deaths: 2 },
    { id: 'bot_1', isPlayer: false, ref: botEnemy, team: 'ORANGE', kills: 3, deaths: 5 }
  ];

  const tdmData = buildPauseScoreboardData({
    localPlayer: localP,
    activeBots: [botEnemy],
    remotePlayers: [remoteAlly],
    dmState: {
      active: true,
      mode: 'TDM',
      playerTeam: 'CYAN',
      teamScores: { CYAN: 11, ORANGE: 3 },
      participants: fakeDmParticipants
    },
    zombieActive: false,
    networkActive: true,
    localPingInfo: { pingMs: 28, status: 'online', tier: 'good' },
    localRankInfo: { rankId: 'MAJOR', rankIndex: 9, label: 'Major', tierColor: '#facc15', borderColor: '#eab308', insigniaType: 'stars', insigniaCount: 1 },
    wsStateRef: { connected: true, roomPlayers: [{ id: 'rp_1', pingMs: 64 }] }
  });

  assert.strictEqual(tdmData.mode, 'TDM');
  assert.strictEqual(tdmData.cyanScore, 11);
  assert.strictEqual(tdmData.orangeScore, 3);
  assert.strictEqual(tdmData.groups.length, 2, 'TDM musi miec 2 grupy druzynowe');
  assert.strictEqual(tdmData.groups[0].rows[0].name, 'SnajperPL', 'Wyzej punktowany gracz musi byc pierwszy w grupie');
  assert.strictEqual(tdmData.groups[0].rows[0].points, 700);
  assert.strictEqual(tdmData.groups[0].rows[0].pingLabel, '64 ms');
  assert.strictEqual(tdmData.groups[0].rows[0].rankInfo.rankId, 'KAPITAN');
  assert.strictEqual(tdmData.groups[0].rows[1].pingLabel, '28 ms');
  assert.strictEqual(tdmData.groups[1].rows[0].pingLabel, 'BOT');
  assert.strictEqual(tdmData.groups[1].rows[0].isDead, true);
  assert.ok(renderRankInsigniaSvg(tdmData.groups[0].rows[0].rankInfo, 18).startsWith('<svg '), 'Odznaka musi byc wektorowym SVG');

  const ffaData = buildPauseScoreboardData({
    localPlayer: localP,
    activeBots: [botEnemy],
    remotePlayers: [remoteAlly],
    dmState: {
      active: true,
      mode: 'FFA',
      playerTeam: 'FFA_PLAYER',
      teamScores: { CYAN: 0, ORANGE: 0 },
      participants: fakeDmParticipants
    },
    zombieActive: false,
    networkActive: false
  });
  assert.strictEqual(ffaData.mode, 'FFA');
  assert.strictEqual(ffaData.groups.length, 1);
  assert.strictEqual(ffaData.groups[0].rows.map(r => r.kills).join(','), '7,4,3');

  console.log('--- TEST 2: Zmiana plci/broni w pauzie u zywego gracza nie zmienia ekwipunku od razu ---');
  setPlayerClass(CLASSES.STRIKER, localP);
  localP.gender = 'male';
  initPlayerLoadout(localP);
  localP.isDead = false;
  localP.currentWeapon = WEAPONS.AK47;
  const origHp = localP.hp;
  const origMaxHp = localP.maxHp;
  const origH = localP.h;

  setPendingMatchLoadout(localP, {
    classId: 'ENFORCER', // stary classId musi zmigrowac do ujednoliconego 'STRIKER'
    gender: 'female',
    slot0: 'SNIPER',
    slot1: 'RPG7',
    slot2: 'AXE',
    throwableId: 'MOLOTOV'
  });

  const queued = getPendingMatchLoadout(localP);
  assert.ok(queued, 'pendingMatchLoadout musi zostac zapisany');
  assert.strictEqual(queued.classId, 'STRIKER', 'Stary classId (ENFORCER) migruje do STRIKER');
  assert.strictEqual(queued.gender, 'female');
  assert.strictEqual(normalizeLoadoutClassId('RAPTOR'), 'STRIKER', 'Migracja RAPTOR -> STRIKER');
  assert.strictEqual(normalizeLoadoutGender('ENFORCER'), 'male', 'Migracja starego classId -> male');
  assert.strictEqual(normalizeLoadoutGender('FEMALE'), 'female');
  assert.deepStrictEqual(queued.slots, ['SNIPER', 'RPG7', 'AXE']);
  assert.strictEqual(queued.throwableId, 'MOLOTOV');

  // Zywy gracz pozostaje w 100% nienaruszony
  assert.strictEqual(localP.currentClass.id, 'STRIKER');
  assert.strictEqual(localP.gender, 'male', 'Zywy gracz zachowuje dotychczasowa plec do respawnu');
  assert.strictEqual(localP.currentWeapon.id, 'AK47');
  assert.strictEqual(localP.hp, origHp);
  assert.strictEqual(localP.maxHp, origMaxHp);
  assert.strictEqual(localP.h, origH);

  console.log('--- TEST 3: Aplikacja pendingMatchLoadout przy respawnie (klasa, h/hitboxHeight, bron, czyszczenie) ---');
  localP.isDead = true;
  localP.isCrouching = true;
  localP.hitboxHeight = 45;
  const applied = applyPendingMatchLoadoutOnRespawn(localP, { setPlayerClass });
  assert.strictEqual(applied, true);
  assert.strictEqual(localP.currentClass.id, 'STRIKER', 'Po respawnie profil bazowy to STRIKER');
  assert.strictEqual(localP.gender, 'female', 'Po respawnie plec musi zmienic sie na female');
  assert.strictEqual(localP.h, CLASSES.STRIKER.body.h);
  assert.strictEqual(localP.hitboxHeight, CLASSES.STRIKER.body.h, 'Po respawnie hitboxHeight musi odpowiadac nowej klasie');
  assert.strictEqual(localP.maxHp, CLASSES.STRIKER.stats.maxHp || CLASSES.STRIKER.stats.hp);
  assert.strictEqual(localP.hp, localP.maxHp);
  assert.deepStrictEqual(localP.loadout.pocket1.slots, ['SNIPER', 'RPG7', 'AXE']);
  assert.deepStrictEqual(localP.loadout.pocket2.throwables, ['MOLOTOV']);
  assert.strictEqual(localP.currentWeapon.id, 'SNIPER', 'Po respawnie w rekach jest nowa bron glowna');
  assert.strictEqual(getPendingMatchLoadout(localP), null, 'Po respawnie pendingMatchLoadout musi zostac wyczyszczony');

  console.log('--- TEST 4: Migracja starego zapisu klas (RAPTOR/STRIKER/ENFORCER) do modelu gender ---');
  const { loadAppearance, selectGender } = await import('../js/ui/creatorUI.js');
  storage.clear();
  storage.set('keep_it_high_class_appearances_v1', JSON.stringify({
    STRIKER: { hairStyle: 'mohawk', torsoColor: '#123456' },
    RAPTOR: { hairStyle: 'buzzcut' },
    ENFORCER: { hairStyle: 'buzzcut' }
  }));
  const fakeUi = { genderAppearances: null, selectedGender: 'ENFORCER', activeCreatorGender: 'ENFORCER' };
  loadAppearance(fakeUi);
  assert.strictEqual(fakeUi.selectedGender, 'male', 'Stary zapis bez plci migruje do male');
  assert.strictEqual(fakeUi.genderAppearances.male.hairStyle, 'mohawk', 'Wyglad dawnego STRIKER trafia do profilu male');
  assert.strictEqual(fakeUi.genderAppearances.male.torsoColor, '#123456');
  assert.strictEqual(fakeUi.genderAppearances.female.hairStyle, 'ponytail', 'Profil female startuje z domyslnym wygladem');
  assert.ok(storage.has('keep_it_high_gender_appearances_v1'), 'Zmigrowany profil zapisany w nowym kluczu');
  selectGender(fakeUi, 'female');
  assert.strictEqual(storage.get('keep_it_high_gender_v1'), 'female', 'Wybor plci zapisany w localStorage');
  const reloaded = { genderAppearances: null };
  loadAppearance(reloaded);
  assert.strictEqual(reloaded.selectedGender, 'female', 'Zapisana plec odtwarzana po ponownym wczytaniu');

  console.log('\n[SUKCES] Wszystkie testy Tactical Pause Hub i respawnowego loadoutu przeszly!');
}

run().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
