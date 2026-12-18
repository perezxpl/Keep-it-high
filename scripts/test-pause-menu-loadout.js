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
globalThis.WebSocket = undefined;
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

  console.log('--- TEST 4: Migracja starego zapisu klas (RAPTOR/STRIKER/ENFORCER) do modelu gender + onboarding ---');
  const { loadAppearance, selectGender, completeOnboarding } = await import('../js/ui/creatorUI.js');
  const {
    ONBOARDING_COMPLETED_STORAGE_KEY,
    shouldStartOnboarding,
    resolveOnboardingCompleted
  } = await import('../js/ui/uiState.js');

  // 4A. Nowy gracz (czysty localStorage) musi trafic do onboardingu i nie moze zasmiecac storage przed potwierdzeniem
  storage.clear();
  const newPlayerUi = { genderAppearances: null, selectedGender: 'male', activeCreatorGender: 'male' };
  loadAppearance(newPlayerUi);
  assert.strictEqual(newPlayerUi.onboardingCompleted, false, 'Nowy gracz musi miec onboardingCompleted=false');
  assert.strictEqual(shouldStartOnboarding(newPlayerUi, ''), true, 'Nowy gracz jest kierowany do onboardingu w Kreatorze');
  assert.strictEqual(storage.has('keep_it_high_gender_appearances_v1'), false, 'loadAppearance nie moze zapisywac danych dla nowego gracza przed potwierdzeniem');
  assert.strictEqual(shouldStartOnboarding(newPlayerUi, '?autostart=STRIKER'), false, '?autostart= musi omijac onboarding');
  assert.strictEqual(shouldStartOnboarding(newPlayerUi, '?aiTest=1'), false, '?aiTest=1 musi omijac onboarding');
  assert.strictEqual(shouldStartOnboarding(newPlayerUi, '?room=ABCD'), false, '?room= musi omijac onboarding');

  // W trakcie onboardingu zmiana plci nie zapisuje sie przed potwierdzeniem
  newPlayerUi.isOnboardingActive = true;
  selectGender(newPlayerUi, 'female');
  assert.strictEqual(storage.has('keep_it_high_gender_v1'), false, 'Przed zatwierdzeniem onboarding nie zapisuje plci');
  const onboardingResult = completeOnboarding(newPlayerUi, { nickOverride: '   ' });
  assert.strictEqual(onboardingResult.nick, 'OPERATOR', 'Pusty nick musi miec bezpieczny fallback OPERATOR');
  assert.strictEqual(onboardingResult.gender, 'female');
  assert.strictEqual(newPlayerUi.onboardingCompleted, true);
  assert.strictEqual(newPlayerUi.isOnboardingActive, false);
  assert.strictEqual(storage.get(ONBOARDING_COMPLETED_STORAGE_KEY), '1');
  assert.strictEqual(storage.get('keep_it_high_gender_v1'), 'female');
  assert.ok(storage.has('keep_it_high_loadout'), 'Onboarding musi zapewnic domyslny zestaw startowy broni');

  // 4B. Migracja powracajacego gracza ze starym zapisem klas (RAPTOR/STRIKER/ENFORCER)
  storage.clear();
  storage.set('keep_it_high_class_appearances_v1', JSON.stringify({
    STRIKER: { hairStyle: 'mohawk', torsoColor: '#123456' },
    RAPTOR: { hairStyle: 'buzzcut' },
    ENFORCER: { hairStyle: 'buzzcut' }
  }));
  const fakeUi = { genderAppearances: null, selectedGender: 'ENFORCER', activeCreatorGender: 'ENFORCER' };
  loadAppearance(fakeUi);
  assert.strictEqual(fakeUi.onboardingCompleted, true, 'Powracajacy gracz ze starym zapisem jest automatycznie zmigrowany');
  assert.strictEqual(shouldStartOnboarding(fakeUi, ''), false, 'Zmigrowany gracz wchodzi prosto do Lobby');
  assert.strictEqual(storage.get(ONBOARDING_COMPLETED_STORAGE_KEY), '1');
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
  assert.strictEqual(resolveOnboardingCompleted(), true);

  console.log('--- TEST 5: Przelacznik plci SVG WYLACZNIE w Kreatorze, brak wyboru postaci w Lobby/Pauzie/starcie ---');
  const fsMod = await import('node:fs');
  const lobbyTplSrc = fsMod.readFileSync('js/ui/lobbyTemplate.js', 'utf8');
  const lobbyHubSrc = fsMod.readFileSync('js/ui/lobbyHub.js', 'utf8');
  const pauseSrc = fsMod.readFileSync('js/ui/pauseMenu.js', 'utf8');
  const indexSrc = fsMod.readFileSync('index.html', 'utf8');
  const briefingSrc = fsMod.readFileSync('js/ui/briefingUI.js', 'utf8');
  const lobbyPrevSrc = fsMod.readFileSync('js/ui/lobbyPreview.js', 'utf8');
  const mainSrc = fsMod.readFileSync('js/main.js', 'utf8');
  const kmSrc = fsMod.readFileSync('js/input/keyboardMouse.js', 'utf8');
  const routerSrc = fsMod.readFileSync('js/ui/screenRouter.js', 'utf8');

  for (const [label, src] of [
    ['lobbyTemplate.js', lobbyTplSrc],
    ['lobbyHub.js', lobbyHubSrc],
    ['lobbyPreview.js', lobbyPrevSrc],
    ['pauseMenu.js', pauseSrc],
    ['briefingUI.js', briefingSrc]
  ]) {
    assert.ok(!/MĘŻCZYZNA|KOBIETA|MEZCZYZNA/.test(src), `${label} nie moze zawierac etykiet tekstowych plci`);
    assert.ok(!/[\u2640\u2642]/.test(src), `${label} nie moze zawierac znakow Unicode plci`);
  }
  assert.ok(!lobbyTplSrc.includes('lobby-hero-stage-badge'), 'Gornoboczne badge nad podgladem lobby musi byc usuniete');
  assert.ok(!lobbyTplSrc.includes('lobby-hero-class-pills'), 'Przelacznik plci musi byc usuniety z lewego panelu Lobby');
  assert.ok(!lobbyTplSrc.includes('data-op-gender'), 'Zbrojownia/Lobby nie moze zawierac przelacznika plci');
  assert.ok(!lobbyTplSrc.includes('lobby-hero-edit-btn'), 'Przycisk EDYTUJ POSTAC musi byc usuniety z Lobby (dubluje zakladke Kreatora)');
  assert.ok(!lobbyTplSrc.includes('lobby-hero-class'), '100 HP musi byc usuniete z wiersza tozsamosci w Lobby');
  assert.ok(!lobbyTplSrc.includes('lobby-topbar-ping'), 'Gorny pasek Lobby nie moze zawierac sprzecznej pigulki OFFLINE');
  assert.ok(lobbyTplSrc.includes('id="btn-arena-back" title="Powrót do ekranu startowego">MENU</button>'), 'Przycisk powrotu w Lobby musi miec etykiete MENU');
  assert.ok(!lobbyTplSrc.includes('WYBIERZ TRYB GRY'), 'Zdublowany naglowek WYBIERZ TRYB GRY musi byc usuniety');
  assert.ok(lobbyTplSrc.includes('ROZGRYWKA'), 'Przelacznik ONLINE/TYLKO BOTY musi miec etykiete ROZGRYWKA');
  assert.ok(!pauseSrc.includes('data-pause-gender') && !pauseSrc.includes('pause-class-grid'), 'Menu Pauzy nie moze zawierac sekcji zmiany postaci/plci');
  assert.ok(!fsMod.existsSync('js/ui/classSelectModal.js'), 'classSelectModal.js musi byc usuniety');
  assert.ok(!mainSrc.includes('classSelectModal') && !mainSrc.includes("setGameState('CLASS_SELECT')"), 'main.js nie moze otwierac modalu wyboru postaci');
  assert.ok(!kmSrc.includes('classSelectModal') && !kmSrc.includes('CLASS_SELECT'), 'keyboardMouse.js nie moze obslugiwac martwego CLASS_SELECT');
  assert.ok(!routerSrc.includes("case 'CLASS_SELECT'"), 'screenRouter.js nie moze zawierac martwego case CLASS_SELECT');
  assert.ok(!indexSrc.includes('classSelectModal.js'), 'index.html importmap nie moze zawierac classSelectModal.js');
  assert.ok(indexSrc.includes('id="creator-nick-input"'), 'Kreator musi zawierac pole nicku gracza');
  assert.ok(indexSrc.includes('data-creator-gender="male"') && indexSrc.includes('data-creator-gender="female"') && indexSrc.includes('<svg class="gender-icon"'), 'Kreator musi uzywac ikon SVG wyboru plci');
  assert.ok(!/MĘŻCZYZNA|KOBIETA/.test(indexSrc), 'index.html nie moze zawierac tekstowych etykiet plci');

  const { updateBeardTabVisibility, switchCreatorTab } = await import('../js/ui/creatorUI.js');
  const { getGenderIconSvg } = await import('../js/ui/uiState.js');
  assert.ok(getGenderIconSvg('male').includes('<svg') && getGenderIconSvg('female').includes('<svg'));

  const creatorMock = {
    activeCreatorGender: 'male',
    activeCreatorTab: 'beard',
    genderAppearances: {
      male: { beardStyle: 'stubble' },
      female: { beardStyle: 'stubble' }
    },
    appearance: { beardStyle: 'stubble' }
  };
  const fakeBeardBtn = { style: { display: '' }, hidden: false };
  const fakeBeardPane = { style: { display: 'flex' }, classList: { remove() {}, toggle() {} } };
  const origQuerySelector = globalThis.document.querySelector;
  const origGetById = globalThis.document.getElementById;
  globalThis.document.querySelector = (sel) => (sel === '.creator-tab-btn[data-creator-tab="beard"]' ? fakeBeardBtn : null);
  globalThis.document.getElementById = (id) => (id === 'creator-tab-beard' ? fakeBeardPane : null);
  try {
    creatorMock.activeCreatorGender = 'female';
    creatorMock.appearance = creatorMock.genderAppearances.female;
    updateBeardTabVisibility(creatorMock, 'female');
    assert.strictEqual(fakeBeardBtn.style.display, 'none', 'Zakladka Zarost musi byc ukryta dla female');
    assert.strictEqual(fakeBeardBtn.hidden, true, 'Zakladka Zarost musi miec hidden=true dla female');
    assert.strictEqual(creatorMock.activeCreatorTab, 'hair', 'Zmiana z male(beard) na female musi przelaczyc zakladke na hair');
    assert.strictEqual(creatorMock.genderAppearances.female.beardStyle, 'clean', 'Zarost dla female musi zostac wymuszony na clean');
    switchCreatorTab(creatorMock, 'beard');
    assert.strictEqual(creatorMock.activeCreatorTab, 'hair', 'Proba otwarcia beard na female musi przekierowac na hair');

    creatorMock.activeCreatorGender = 'male';
    updateBeardTabVisibility(creatorMock, 'male');
    assert.strictEqual(fakeBeardBtn.style.display, '', 'Po powrocie na male zakladka Zarost wraca');
    assert.strictEqual(fakeBeardBtn.hidden, false);
  } finally {
    globalThis.document.querySelector = origQuerySelector;
    globalThis.document.getElementById = origGetById;
  }

  // Weryfikacja identycznego hitboxa i renderowania obu plci bez NaN
  const { drawPlayer } = await import('../js/player/renderer.js');
  const maleP = createPlayerInstance({ x: 100, y: 100, gender: 'male' });
  const femaleP = createPlayerInstance({ x: 100, y: 100, gender: 'female' });
  assert.strictEqual(maleP.w, femaleP.w, 'Hitbox W musi byc identyczny dla obu plci');
  assert.strictEqual(maleP.h, femaleP.h, 'Hitbox H musi byc identyczny dla obu plci');
  assert.strictEqual(maleP.thighLen, femaleP.thighLen, 'Dlugosc uda IK musi byc identyczna');
  assert.strictEqual(maleP.shinLen, femaleP.shinLen, 'Dlugosc lydki IK musi byc identyczna');
  assert.strictEqual(maleP.upperArmLen, femaleP.upperArmLen, 'Dlugosc ramienia IK musi byc identyczna');
  assert.strictEqual(maleP.forearmLen, femaleP.forearmLen, 'Dlugosc przedramienia IK musi byc identyczna');

  const checkCoord = (v) => {
    if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`NaN/Infinity wykryte w ctx: ${v}`);
  };
  const noopGrad = { addColorStop() {} };
  const dummyCtx = new Proxy({}, {
    get(_t, prop) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
        return (...args) => { args.forEach(checkCoord); return noopGrad; };
      }
      if (prop === 'measureText') return () => ({ width: 20 });
      if (prop === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
      return (...args) => {
        for (const a of args) {
          if (typeof a === 'number') checkCoord(a);
        }
      };
    },
    set() { return true; }
  });
  for (const subject of [maleP, femaleP]) {
    for (const facing of [1, -1]) {
      subject.facing = facing;
      subject.customVisuals = { gender: subject.gender, hairStyle: subject.gender === 'female' ? 'ponytail' : 'spiky', headgearStyle: 'none' };
      drawPlayer(dummyCtx, 0, subject);
      assert.ok(Number.isFinite(subject.pose.torsoTilt) && Number.isFinite(subject.pose.headPitch), `Brak NaN w pozie ${subject.gender}/${facing}`);
    }
  }

  console.log('--- TEST: Lobby Hub 4-slotowy ekwipunek, bron glowna i aspect 1:1 podgladu ---');
  const { ensureLobbyHubDOM } = await import('../js/ui/lobbyTemplate.js');
  const {
    resolveLobbyHeroLoadout,
    syncPreviewCanvasSize,
    renderLobbyHeroPreviewWithDeps
  } = await import('../js/ui/lobbyPreview.js');

  let capturedShellHtml = '';
  const fakeShell = {
    tagName: 'DIV',
    querySelector: () => null,
    get innerHTML() { return capturedShellHtml; },
    set innerHTML(v) { capturedShellHtml = String(v); }
  };
  const origGetByIdLobby = globalThis.document.getElementById;
  try {
    globalThis.document.getElementById = (id) => (id === 'screen-arena-select' ? fakeShell : null);
    ensureLobbyHubDOM();
  } finally {
    globalThis.document.getElementById = origGetByIdLobby;
  }
  assert.ok(capturedShellHtml.includes('id="lobby-hero-loadout-grid"'), 'Brak siatki ekwipunku 2x2 w szablonie Lobby');
  assert.ok(capturedShellHtml.includes('id="lobby-hero-weapon"'), 'Brak slotu broni glownej w Lobby');
  assert.ok(capturedShellHtml.includes('id="lobby-hero-secondary"'), 'Brak slotu broni bocznej w Lobby');
  assert.ok(capturedShellHtml.includes('id="lobby-hero-throwable"'), 'Brak slotu miotanego w Lobby');
  assert.ok(capturedShellHtml.includes('id="lobby-hero-gadget"'), 'Brak slotu gadzetu w Lobby');
  assert.ok(!capturedShellHtml.includes('lobby-loadout-key'), 'Siatka 2x2 w Lobby nie powinna zawierac etykiet kieszeni');
  assert.ok(capturedShellHtml.includes('Starcie drużynowe Alpha vs Beta z punktacją za eliminacje.'), 'Brak polskich znakow w opisie TDM');
  assert.ok(capturedShellHtml.includes('Każdy na każdego bez sojuszy, liczy się indywidualny wynik.'), 'Brak polskich znakow w opisie FFA');

  // Test synchronizacji rozmiaru bufora 1:1 (np. 176x175 -> 176x246 przy dpr=1)
  const fakeCanvas = {
    width: 220,
    height: 230,
    clientWidth: 184,
    clientHeight: 245,
    parentElement: { clientWidth: 184, clientHeight: 245 },
    getContext: () => dummyCtx
  };
  const sizeCache = { cssW: 0, cssH: 0, dpr: 0, cw: 0, ch: 0 };
  const resizedInfo = syncPreviewCanvasSize(fakeCanvas, sizeCache);
  assert.strictEqual(resizedInfo.resized, true);
  assert.strictEqual(fakeCanvas.width, 184);
  assert.strictEqual(fakeCanvas.height, 245);

  // Test broni glownej nawet gdy activeSlotIndex wskazuje pistolet (1)
  const mockPlayerPrimary = {
    gender: 'male',
    armoryLoadout: {
      pocket1: { slots: ['SNIPER', 'REVOLVER', 'KNIFE'], activeSlotIndex: 1 },
      pocket2: { throwables: ['MOLOTOV'], activeThrowableIndex: 0 }
    }
  };
  const resolved = resolveLobbyHeroLoadout(mockPlayerPrimary);
  assert.strictEqual(resolved.primaryId, 'SNIPER', 'Lobby musi wybierac bron glowna (slot 0)');
  assert.strictEqual(resolved.secondaryId, 'REVOLVER', 'Lobby musi czytac bron boczna (slot 1)');
  assert.strictEqual(resolved.throwableLabel, 'MOLOTOW', 'Lobby musi czytac miotane');
  assert.strictEqual(resolved.gadgetLabel, 'JETPACK', 'Lobby musi pokazywac JETPACK');

  const prevWinPlayer = globalThis.window.player;
  const lobbyDomMap = new Map([
    ['lobby-hero-preview-canvas', fakeCanvas],
    ['lobby-hero-weapon', { textContent: '' }],
    ['lobby-hero-secondary', { textContent: '' }],
    ['lobby-hero-throwable', { textContent: '' }],
    ['lobby-hero-gadget', { textContent: '' }]
  ]);
  const lobbyStateMock = { heroDummyPlayer: null, _heroCanvasSize: { cssW: 0, cssH: 0, dpr: 0, cw: 0, ch: 0 } };
  try {
    globalThis.window.player = mockPlayerPrimary;
    globalThis.document.getElementById = (id) => lobbyDomMap.get(id) || null;
    renderLobbyHeroPreviewWithDeps({ selectedGender: 'male' }, lobbyStateMock, { CLASSES, drawPlayer });
  } finally {
    globalThis.window.player = prevWinPlayer;
    globalThis.document.getElementById = origGetByIdLobby;
  }
  assert.strictEqual(lobbyStateMock.heroDummyPlayer?.currentWeapon?.id, 'SNIPER', 'Dummy w Lobby musi trzymac w rekach bron glowna (SNIPER)');
  assert.strictEqual(lobbyStateMock.heroDummyPlayer?.loadout?.pocket1?.activeSlotIndex, 0, 'activeSlotIndex na dummy musi byc 0 (brak karabinu na plecach)');
  assert.strictEqual(lobbyDomMap.get('lobby-hero-weapon').textContent, 'BARRETT .50');
  assert.strictEqual(lobbyDomMap.get('lobby-hero-secondary').textContent, 'MAGNUM .44');
  assert.strictEqual(lobbyDomMap.get('lobby-hero-throwable').textContent, 'MOLOTOW');
  assert.strictEqual(lobbyDomMap.get('lobby-hero-gadget').textContent, 'JETPACK');

  console.log('--- TEST: Powrot do Menu Glownego nie nadpisuje display:flex na block ---');
  assert.ok(!/menuMainView\.style\.display\s*=\s*['"]block['"]/.test(routerSrc), 'screenRouter.js nie moze ustawiac menuMainView.style.display = block');
  const { syncUI } = await import('../js/ui/screenRouter.js');
  const makeClassList = (initial = []) => {
    const set = new Set(initial);
    return {
      add: (...cls) => cls.forEach((c) => set.add(c)),
      remove: (...cls) => cls.forEach((c) => set.delete(c)),
      toggle: (c, force) => {
        if (force === undefined) {
          if (set.has(c)) { set.delete(c); return false; }
          set.add(c); return true;
        }
        if (force) set.add(c); else set.delete(c);
        return !!force;
      },
      contains: (c) => set.has(c)
    };
  };
  const menuElMock = { style: { display: 'flex' }, classList: makeClassList() };
  const menuMainViewMock = { style: { display: '' }, classList: makeClassList(['menu-view-active']) };
  const arenaSelectMock = { style: { display: '' }, classList: makeClassList(['hidden']) };
  const routerDomMap = new Map([
    ['main-menu-overlay', menuElMock],
    ['menu-main-view', menuMainViewMock],
    ['screen-arena-select', arenaSelectMock]
  ]);
  const prevGetByIdRouter = globalThis.document.getElementById;
  const prevQueryAllRouter = globalThis.document.querySelectorAll;
  try {
    globalThis.document.getElementById = (id) => routerDomMap.get(id) || null;
    globalThis.document.querySelectorAll = () => [];
    const uiMock = { isOnboardingActive: false, onboardingCompleted: true, selectedGender: 'male', activeCreatorGender: 'male', settings: {} };
    syncUI(uiMock, 'ARENA_SELECT');
    assert.strictEqual(menuMainViewMock.style.display, 'none', 'W Lobby #menu-main-view musi byc ukryty');
    assert.strictEqual(menuMainViewMock.classList.contains('hidden'), true, 'W Lobby #menu-main-view musi miec klase hidden');
    syncUI(uiMock, 'MENU');
    assert.strictEqual(menuMainViewMock.style.display, '', 'Po powrocie do MENU inline display musi byc wyczyszczony (CSS flex)');
    assert.strictEqual(menuMainViewMock.classList.contains('hidden'), false, 'Po powrocie do MENU klasa hidden musi byc usunieta');
    assert.strictEqual(menuElMock.style.display, 'flex', 'Po powrocie do MENU overlay musi miec display: flex');
    assert.strictEqual(menuElMock.classList.contains('in-arena-select'), false, 'Po powrocie do MENU klasa in-arena-select musi byc usunieta');
  } finally {
    globalThis.document.getElementById = prevGetByIdRouter;
    globalThis.document.querySelectorAll = prevQueryAllRouter;
  }

  console.log('--- TEST: v9H Safe guards podgladu canvasa (w/h < 16, limit 1024, contextlost/restored) ---');
  const {
    MIN_PREVIEW_STAGE_PX,
    MAX_PREVIEW_BUFFER_PX,
    syncPreviewCanvasSize: syncPreviewCanvasSizeV9H,
    ensurePreviewContextListeners,
    isPreviewContextLost
  } = await import('../js/ui/lobbyPreview.js');

  assert.strictEqual(MIN_PREVIEW_STAGE_PX, 16);
  assert.ok(MAX_PREVIEW_BUFFER_PX >= 768 && MAX_PREVIEW_BUFFER_PX <= 1024, 'Limit bufora musi miescic sie w 768-1024 px');

  const guardCanvas = { width: 240, height: 220, parentElement: { clientWidth: 0, clientHeight: 0 } };
  const guardCache = { cssW: 240, cssH: 220, dpr: 1, cw: 240, ch: 220 };
  const hiddenRes = syncPreviewCanvasSizeV9H(guardCanvas, guardCache);
  assert.strictEqual(hiddenRes.skipped, true, 'Ukryty kontener (0x0) musi byc pominiety');
  assert.strictEqual(guardCanvas.width, 240, 'Nie wolno zerowac canvas.width przy 0x0');
  assert.strictEqual(guardCanvas.height, 220, 'Nie wolno zerowac canvas.height przy 0x0');

  guardCanvas.parentElement = { clientWidth: 12, clientHeight: 150 };
  assert.strictEqual(syncPreviewCanvasSizeV9H(guardCanvas, guardCache).skipped, true, 'Kontener < 16px musi byc pominiety');
  assert.strictEqual(guardCanvas.width, 240);

  // Limit 1024 px z zachowaniem proporcji 1:1
  const prevDpr = globalThis.devicePixelRatio;
  try {
    globalThis.devicePixelRatio = 2;
    const bigCanvas = { width: 0, height: 0, parentElement: { clientWidth: 900, clientHeight: 450 } };
    const bigCache = { cssW: 0, cssH: 0, dpr: 0, cw: 0, ch: 0 };
    const bigRes = syncPreviewCanvasSizeV9H(bigCanvas, bigCache);
    assert.strictEqual(bigRes.skipped, false);
    assert.ok(bigCanvas.width <= MAX_PREVIEW_BUFFER_PX && bigCanvas.height <= MAX_PREVIEW_BUFFER_PX, 'Bufor nie moze przekroczyc MAX_PREVIEW_BUFFER_PX');
    const aspectDiff = Math.abs((bigCanvas.width / bigCanvas.height) - (900 / 450));
    assert.ok(aspectDiff < 0.01, `Clamping musi zachowac proporcje 1:1 (diff=${aspectDiff})`);

    // Brak realokacji przy drgnieciu o 1px CSS -> 1px bufora (dpr=1)
    globalThis.devicePixelRatio = 1;
    const tinyCanvas = { width: 200, height: 220, parentElement: { clientWidth: 201, clientHeight: 221 } };
    const tinyCache = { cssW: 200, cssH: 220, dpr: 1, cw: 200, ch: 220 };
    const tinyRes = syncPreviewCanvasSizeV9H(tinyCanvas, tinyCache);
    assert.strictEqual(tinyRes.resized, false, 'Zmiana < 2px nie powinna realokowac bufora');
    assert.strictEqual(tinyCanvas.width, 200);
    assert.strictEqual(tinyCanvas.height, 220);
  } finally {
    globalThis.devicePixelRatio = prevDpr;
  }

  // Test contextlost / contextrestored (raz podpinane na wezel DOM)
  const evtListeners = new Map();
  let restoreCalls = 0;
  const ctxCanvas = {
    width: 240,
    height: 220,
    addEventListener: (name, fn) => {
      if (!evtListeners.has(name)) evtListeners.set(name, []);
      evtListeners.get(name).push(fn);
    }
  };
  const ctxCache = { cssW: 240, cssH: 220, dpr: 1, cw: 240, ch: 220 };
  ensurePreviewContextListeners(ctxCanvas, ctxCache, () => { restoreCalls++; });
  ensurePreviewContextListeners(ctxCanvas, ctxCache, () => { restoreCalls++; });
  assert.strictEqual((evtListeners.get('contextlost') || []).length, 1, 'Listener contextlost musi byc podpiety dokladnie raz');
  assert.strictEqual((evtListeners.get('contextrestored') || []).length, 1, 'Listener contextrestored musi byc podpiety dokladnie raz');

  let prevented = false;
  evtListeners.get('contextlost')[0]({ preventDefault: () => { prevented = true; } });
  assert.strictEqual(prevented, true, 'contextlost musi wywolac e.preventDefault()');

  assert.strictEqual(isPreviewContextLost({ isContextLost: () => true }), true);
  assert.strictEqual(isPreviewContextLost({ isContextLost: () => false }), false);
  assert.strictEqual(isPreviewContextLost({}), false);

  evtListeners.get('contextrestored')[0]();
  assert.strictEqual(ctxCache.cw, 0, 'contextrestored musi wyzerowac cache cw');
  assert.strictEqual(ctxCache.ch, 0, 'contextrestored musi wyzerowac cache ch');
  assert.strictEqual(restoreCalls, 1, 'contextrestored musi natychmiast wywolac przerysowanie');

  // TEST v9I: Menu Glowne bez LIVE FEED, bez OPERATOR //, a RESET wylacznie w panelu DEV
  const { readFileSync } = await import('node:fs');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(!html.includes('deck-brand-pill'), 'W index.html nie moze byc pigułki LIVE FEED (deck-brand-pill)');
  assert.ok(!html.includes('menu-sector-tag'), 'W index.html nie moze byc menu-sector-tag');
  assert.ok(!html.includes('LIVE FEED'), 'W index.html nie moze byc tekstu LIVE FEED');
  assert.ok(!html.includes('OPERATOR //'), 'W index.html nie moze byc prefiksu OPERATOR //');
  assert.ok(!html.includes('menu-btn-reset-stats'), 'Przycisk menu-btn-reset-stats musi byc usuniety z Menu Glownego');

  const devStart = html.indexOf('id="dev-panel-container"');
  const devEnd = html.indexOf('id="mp-modal"');
  assert.ok(devStart !== -1 && devEnd > devStart, 'Nie znaleziono granic kontenera panelu DEV');
  const devSectionHtml = html.slice(devStart, devEnd);
  assert.ok(devSectionHtml.includes('id="dev-reset-stats-btn"'), 'Przycisk dev-reset-stats-btn musi znajdowac sie w kontenerze panelu DEV');

  const mainMenuStart = html.indexOf('id="menu-main-view"');
  const mainMenuEnd = html.indexOf('id="menu-briefing-view"');
  if (mainMenuStart !== -1 && mainMenuEnd > mainMenuStart) {
    const mainMenuHtml = html.slice(mainMenuStart, mainMenuEnd);
    assert.ok(!mainMenuHtml.includes('dev-reset-stats-btn'), 'Reset nie moze znajdowac sie w Menu Glownym');
  }

  const ranksUiSrc = readFileSync(new URL('../js/ui/ranksUI.js', import.meta.url), 'utf8');
  assert.ok(ranksUiSrc.includes("getElementById('dev-reset-stats-btn')"), 'ranksUI.js musi podpinac dev-reset-stats-btn');
  assert.ok(!ranksUiSrc.includes('ELITA ARENY (MAX)'), 'ranksUI.js nie moze dublowac komunikatu ELITA ARENY (MAX) przy stopniu maksymalnym');

  // TEST v9K: Rebranding na MAD OPS i brak MODERN MILITARY w index.html
  assert.ok(html.includes('<title>MAD OPS</title>'), 'Tytul strony w index.html musi byc ustawiony na MAD OPS');
  assert.ok(html.includes('MAD OPS'), 'index.html musi zawierac marke MAD OPS');
  assert.ok(!html.includes('MODERN MILITARY'), 'index.html nie moze juz zawierac starej nazwy MODERN MILITARY');
  assert.ok(!html.includes('KEEP IT HIGH'), 'index.html nie moze juz zawierac starej nazwy KEEP IT HIGH');

  // TEST v9L: Komplet ikon MAD OPS i manifest.json w index.html
  const expectedIconFiles = [
    'assets/icons/favicon-32x32.png',
    'assets/icons/favicon-16x16.png',
    'assets/icons/apple-touch-icon.png',
    'assets/icons/icon-512.png',
    'assets/icons/icon-192.png'
  ];
  for (const relIcon of expectedIconFiles) {
    assert.ok(fsMod.existsSync(relIcon), `Brak pliku ikony: ${relIcon}`);
    assert.ok(fsMod.statSync(relIcon).size > 0, `Pusty plik ikony: ${relIcon}`);
  }
  assert.ok(html.includes('href="assets/icons/favicon-32x32.png?v=v9l_mad_ops_icon"'));
  assert.ok(html.includes('href="assets/icons/favicon-16x16.png?v=v9l_mad_ops_icon"'));
  assert.ok(html.includes('href="assets/icons/apple-touch-icon.png?v=v9l_mad_ops_icon"'));
  assert.ok(html.includes('content="assets/icons/icon-512.png?v=v9l_mad_ops_icon"'));
  assert.ok(html.includes('href="manifest.json?v=v9l_mad_ops_icon"'));
  const manifestObj = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  assert.strictEqual(manifestObj.name, 'MAD OPS');
  assert.strictEqual(manifestObj.short_name, 'MAD OPS');
  assert.ok(Array.isArray(manifestObj.icons) && manifestObj.icons.some((i) => i.src === 'assets/icons/icon-192.png' && i.sizes === '192x192'));
  assert.ok(Array.isArray(manifestObj.icons) && manifestObj.icons.some((i) => i.src === 'assets/icons/icon-512.png' && i.sizes === '512x512'));

  console.log('\n[SUKCES] Wszystkie testy Tactical Pause Hub i respawnowego loadoutu przeszly!');
}

run().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
