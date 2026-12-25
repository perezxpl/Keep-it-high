// =========================================================================
// TEST-MP-INTERPOLATION-PREDICTION.JS
// Weryfikacja bufora interpolacji migawek (snapshot buffer), adaptacyjnego
// opoznienia odtwarzania, ograniczonej predykcji predkosci i grawitacji
// (max 140 ms), snapa (respawn / skok > 260 px) oraz izolacji ragdolla.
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
const { GROUND_Y } = await import('../js/world.js');
const { switchArena } = await import('../js/obstacles.js');
const { WEAPONS } = await import('../js/weapons.js');
const {
  INTERP_CONFIG,
  pushRemoteSnapshot,
  sampleRemoteSnapshotState
} = await import('../js/network/interpolation.js');
const {
  remotePlayers,
  getOrCreateRemotePlayer,
  clearAllRemotePlayers,
  updateRemotePlayer,
  handleNetworkData
} = await import('../js/network.js');
const { encodeNetworkY } = await import('../js/network/state.js');

function makePState(overrides = {}) {
  const refG = GROUND_Y || 1000;
  const y = (typeof overrides.y === 'number') ? overrides.y : (refG - 70);
  const onGround = overrides.onGround !== undefined ? overrides.onGround : true;
  const curGround = overrides.currentGroundY !== undefined
    ? overrides.currentGroundY
    : (onGround ? y + 70 : null);
  return {
    type: 'p_state',
    seq: 1,
    x: 400,
    y,
    relY: encodeNetworkY(y, refG),
    vx: 0,
    vy: 0,
    facing: 1,
    aimX: 520,
    aimY: y + 20,
    relAimY: encodeNetworkY(y + 20, refG),
    aimAngle: 0,
    onGround,
    isJumping: !onGround,
    isCrouching: false,
    isProne: false,
    isRunning: false,
    isAiming: true,
    isJetpacking: false,
    currentWeaponId: 'AK47',
    currentGroundY: curGround,
    relCurrentGroundY: curGround !== null ? encodeNetworkY(curGround, refG) : null,
    groundY: refG,
    relGroundY: encodeNetworkY(refG, refG),
    hp: 100,
    maxHp: 100,
    isDead: false,
    lifeEpoch: 1,
    ...overrides
  };
}

console.log('--- TEST 1: Plynna interpolacja z jitterem (40 ms / 95 ms), kolejka i odrzucanie starych seq ---');
{
  switchArena('ARENA_2');
  clearAllRemotePlayers();
  const rp = getOrCreateRemotePlayer('peer_interp', 1, 'Alpha', 'CYAN');
  assert.ok(rp && rp._interpState, 'Zdalny gracz musi miec zainicjalizowany bufor interpolacji');
  assert.strictEqual(rp._interpState.interpDelayMs, 70);

  // S0 (t=1000): x=500, celuje prawie w prawo-gora (-3.0 rad)
  handleNetworkData(makePState({
    seq: 1, x: 500, y: 350, vx: 4.0, aimAngle: -3.0, facing: 1, isCrouching: false,
    currentWeaponId: 'AK47', _receiptTime: 1000
  }), 'peer_interp');

  // S1 (t=1040, delta=40 ms): x=600
  handleNetworkData(makePState({
    seq: 2, x: 600, y: 350, vx: 4.0, aimAngle: 3.1, facing: 1, isCrouching: false,
    currentWeaponId: 'AK47', _receiptTime: 1040
  }), 'peer_interp');

  // S2 (t=1135, delta=95 ms jitter!): x=700, przejscie w kucanie i zmiana broni na SNIPER
  handleNetworkData(makePState({
    seq: 3, x: 700, y: 350, vx: 4.0, aimAngle: 2.9, facing: -1, isCrouching: true,
    currentWeaponId: 'SNIPER', _receiptTime: 1135
  }), 'peer_interp');

  // Spozniony pakiet seq=2 po odebraniu seq=3 musi zostac odrzucony
  const staleRes = pushRemoteSnapshot(rp, makePState({ seq: 2, x: 120 }), { now: 1140 });
  assert.strictEqual(staleRes.accepted, false, 'Starsza sekwencja seq musi byc odrzucona');

  // Sprawdzenie adaptacji opoznien (w zakresie [55, 110] ms)
  assert.ok(
    rp._interpState.interpDelayMs >= INTERP_CONFIG.MIN_DELAY_MS &&
    rp._interpState.interpDelayMs <= INTERP_CONFIG.MAX_DELAY_MS,
    `interpDelayMs musi miescic sie w [55, 110], jest ${rp._interpState.interpDelayMs}`
  );

  // Wymuszenie znanej wartosci interpDelayMs=70 na deterministyczne porownanie punktu posredniego
  rp._interpState.interpDelayMs = 70;
  // W now=1157.5 renderTime = 1087.5 -> dokladnie w polowie miedzy S1(1040) a S2(1135) (alpha = 0.5)
  updateRemotePlayer(GROUND_Y, 1600, 1157.5);
  assert.ok(Math.abs(rp.x - 650) <= 1.0, `Oczekiwano plynnej pozycji posredniej x~650, otrzymano ${rp.x}`);
  // Najkrotszy luk kata miedzy 3.1 a 2.9 daje 3.0 (a nie przejscie przez 0!)
  assert.ok(Math.abs(rp.aimAngle - 3.0) <= 0.05, `Kat celowania powinien interpolowac po najkrotszym luku (~3.0), jest ${rp.aimAngle}`);
  // Przy alpha >= 0.5 dyskretne pola przelaczaja sie czysto na S2
  assert.strictEqual(rp.facing, -1, 'Discrete facing powinien przelaczyc sie na S2');
  assert.strictEqual(rp.isCrouching, true, 'Discrete isCrouching powinien przelaczyc sie na S2');
  assert.strictEqual(rp.currentWeapon.id, 'SNIPER', 'Discrete currentWeapon powinien przelaczyc sie na S2');
}

console.log('--- TEST 2: Ograniczona predykcja predkosci i grawitacji (limit 140 ms + kolizja z podlozem) ---');
{
  switchArena('ARENA_5'); // arena 5 ma plaska podloge na 1200
  clearAllRemotePlayers();
  const rp = getOrCreateRemotePlayer('peer_pred', 1, 'Bravo', 'ORANGE');

  // Gracz w powietrzu nad podloga A5 (y=1050, colH=70 -> stopy na 1120, podloga na 1200)
  handleNetworkData(makePState({
    seq: 10, x: 500, y: 1050, vx: 5.0, vy: 2.0, onGround: false, isJumping: true, _receiptTime: 2000
  }), 'peer_pred');
  handleNetworkData(makePState({
    seq: 11, x: 550, y: 1060, vx: 5.0, vy: 2.5, onGround: false, isJumping: true, _receiptTime: 2033
  }), 'peer_pred');
  rp._interpState.interpDelayMs = 70;

  // Lag spike: now = 2173 -> renderTime = 2103 -> 70 ms ekstrapolacji ponad latest(2033)
  updateRemotePlayer(GROUND_Y, 1200, 2173);
  const xAt70 = rp.x;
  const yAt70 = rp.y;
  assert.ok(xAt70 > 555 && xAt70 < 580, `Predykcja pozioma powinna przesunac gracza z tlumieniem (otrzymano ${xAt70.toFixed(2)})`);
  assert.ok(yAt70 > 1060 && (yAt70 + 70) <= 1200, `Grawitacja powinna sprowadzac postac w dol bez przebicia podlogi (y=${yAt70.toFixed(2)})`);

  // Przekroczenie limitu 140 ms: now = 2300 (renderTime=2230, +197 ms) i now = 2600 (+497 ms)
  updateRemotePlayer(GROUND_Y, 1200, 2243); // +140 ms exact boundary (clamped)
  const xAt140 = rp.x;
  const yAt140 = rp.y;
  assert.ok((yAt140 + 70) <= 1200.01, `Predykowana pozycja nie moze zapasc sie pod floorY=1200 (stopy=${yAt140 + 70})`);

  updateRemotePlayer(GROUND_Y, 1200, 2600); // znacznie poza 140 ms
  assert.ok(Math.abs(rp.x - xAt140) < 0.001, `Po przekroczeniu maxExtrapolationMs=140 ms X nie moze dalej uciekac (${rp.x} vs ${xAt140})`);
  assert.ok(Math.abs(rp.y - yAt140) < 0.001, `Po przekroczeniu maxExtrapolationMs=140 ms Y musi sie zatrzymac (${rp.y} vs ${yAt140})`);
  assert.strictEqual(rp.vx, 0, 'Po przekroczeniu limitu predykcji predkosc powinna wygasnac do 0');
}

console.log('--- TEST 3: Natychmiastowy przeskok (Snap) i czyszczenie bufora przy respawnie oraz skoku > 260 px ---');
{
  switchArena('ARENA_4');
  clearAllRemotePlayers();
  const rp = getOrCreateRemotePlayer('peer_snap', 2, 'Charlie', 'CYAN');

  handleNetworkData(makePState({
    seq: 20, x: 300, y: 500, vx: 3.0, _receiptTime: 3000
  }), 'peer_snap');
  handleNetworkData(makePState({
    seq: 21, x: 330, y: 500, vx: 3.0, _receiptTime: 3033
  }), 'peer_snap');

  // Nagly skok o > 260 px (teleport / korekta) -> twarde czyszczenie bufora i brak interpolacji posredniej
  handleNetworkData(makePState({
    seq: 22, x: 1800, y: 450, vx: 0, _receiptTime: 3066
  }), 'peer_snap');
  assert.strictEqual(rp._interpState.snapshots.length, 1, 'Po skoku > 260 px bufor musi zostac zresetowany do nowej migawki');
  assert.ok(Math.abs(rp.x - 1800) < 0.5 && Math.abs(rp.y - 450) < 0.5, 'Po skoku > 260 px postac ma natychmiast przeskoczyc');

  // Smierc i respawn (isDead: true -> false) po drugiej stronie areny -> czyszczenie bufora bez przelotu przez mape
  handleNetworkData(makePState({
    seq: 23, x: 1800, y: 450, isDead: true, hp: 0, lifeEpoch: 1, _receiptTime: 3100
  }), 'peer_snap');
  assert.strictEqual(rp.isDead, true);

  handleNetworkData(makePState({
    seq: 24, x: 2400, y: 900, isDead: false, isRespawn: true, hp: 100, lifeEpoch: 2, _receiptTime: 4000
  }), 'peer_snap');
  assert.strictEqual(rp.isDead, false);
  assert.strictEqual(rp._interpState.snapshots.length, 1, 'Respawn musi wyczyscic stare migawki ze smierci');
  updateRemotePlayer(GROUND_Y, 1200, 4050);
  assert.ok(Math.abs(rp.x - 2400) < 0.5 && Math.abs(rp.y - 900) < 0.5, `Po respawnie gracz nie moze interpolowac ze zwlok (jest x=${rp.x}, y=${rp.y})`);
}

console.log('--- TEST 4: Pelna izolacja ragdolla martwego gracza (bufor nie nadpisuje isDead) ---');
{
  switchArena('ARENA_2');
  clearAllRemotePlayers();
  const rp = getOrCreateRemotePlayer('peer_dead', 3, 'Delta', 'ORANGE');
  handleNetworkData(makePState({
    seq: 1, x: 900, y: 500, _receiptTime: 5000
  }), 'peer_dead');
  handleNetworkData(makePState({
    seq: 2, x: 940, y: 500, _receiptTime: 5033
  }), 'peer_dead');

  // Smierc z impaktem
  handleNetworkData(makePState({
    seq: 3, x: 945, y: 500, isDead: true, hp: 0, impVx: 8.5, impVy: -2.0, _receiptTime: 5066
  }), 'peer_dead');
  assert.strictEqual(rp.isDead, true);
  assert.ok(rp.ragdoll && rp.ragdoll.chest, 'Martwy gracz musi miec aktywny ragdoll');

  const chestX0 = rp.ragdoll.chest.x;
  const chestY0 = rp.ragdoll.chest.y;
  updateRemotePlayer(GROUND_Y, 1600, 5100);
  updateRemotePlayer(GROUND_Y, 1600, 5116);
  assert.notStrictEqual(rp.ragdoll.chest.x, chestX0, 'Fizyka ragdolla musi normalnie poruszac cialem po smierci');
  assert.notStrictEqual(rp.ragdoll.chest.y, chestY0, 'Grawitacja ragdolla musi opuszczac klatke piersiowa');
  // Spozniony pakiet zywego stanu w oknie ochrony smierci nie moze nadpisac ragdolla
  handleNetworkData(makePState({
    seq: 4, x: 200, y: 200, isDead: false, lifeEpoch: 1, _receiptTime: 5130
  }), 'peer_dead');
  assert.strictEqual(rp.isDead, true, 'Spozniony pakiet p_state po smierci nie moze wybudzic interpolacji ani wskrzesic gracza');
}

console.log('--- TEST 5: Interpolacja 360 Turbo (shortest-angle ±PI), przewrot (roll) i kompatybilnosc wsteczna ---');
{
  const { drawLocalPlayerThermalVision } = await import('../js/arenas/arena2/tunnelThermalXray.js');
  const { getActiveBots, setBotCount } = await import('../js/bot.js');

  function createThermalCaptureCtx() {
    const arcs = [];
    const segments = [];
    let curX = 0;
    let curY = 0;
    let nanDetected = false;
    const checkNums = (...vals) => {
      for (const v of vals) {
        if (typeof v !== 'number' || !Number.isFinite(v)) nanDetected = true;
      }
    };
    const ctx = {
      globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1,
      lineCap: 'round', lineJoin: 'round', imageSmoothingEnabled: true,
      save() {}, restore() {}, translate(x, y) { checkNums(x, y); },
      rotate(a) { checkNums(a); }, scale(x, y) { checkNums(x, y); },
      clearRect(x, y, w, h) { checkNums(x, y, w, h); },
      beginPath() {}, closePath() {},
      moveTo(x, y) { checkNums(x, y); curX = x; curY = y; },
      lineTo(x, y) {
        checkNums(x, y);
        segments.push({ x1: curX, y1: curY, x2: x, y2: y, alpha: ctx.globalAlpha, lineWidth: ctx.lineWidth });
        curX = x; curY = y;
      },
      arc(x, y, r, sa, ea) { checkNums(x, y, r, sa, ea); arcs.push({ x, y, r, alpha: ctx.globalAlpha }); },
      stroke() {}, fill() {}, drawImage() {}
    };
    return { ctx, arcs, segments, hasNaN: () => nanDetected };
  }

  function measureThermalBodyAngle(cap) {
    const head = cap.arcs.find(a => Math.abs(a.alpha - 0.72) < 0.05);
    const torso = cap.segments.find(s => Math.abs(s.alpha - 0.72) < 0.05 && Math.abs(s.lineWidth - 14.5) < 0.2);
    assert.ok(head && torso, 'Termowizja powinna narysowac glowe i tulow');
    return Math.atan2(head.x - torso.x1, -(head.y - torso.y1));
  }

  // 5a. Zdalny gracz: 360 Turbo przez granice ±Math.PI (3.0 -> -3.0 rad)
  clearAllRemotePlayers();
  const rp = getOrCreateRemotePlayer('peer_turbo', 1, 'Turbo', 'CYAN');
  handleNetworkData(makePState({
    seq: 1, x: 1000, y: 800, vx: 0, vy: 12, onGround: false, isJumping: true, isJetpacking: true,
    isTurboFlying: true, turboIntensity: 0.8, turboBodyAngle: 3.0, turboFlightAngle: 3.0,
    _receiptTime: 7000
  }), 'peer_turbo');
  handleNetworkData(makePState({
    seq: 2, x: 1000, y: 820, vx: 0, vy: 12, onGround: false, isJumping: true, isJetpacking: true,
    isTurboFlying: true, turboIntensity: 1.0, turboBodyAngle: -3.0, turboFlightAngle: -3.0,
    _receiptTime: 7100
  }), 'peer_turbo');
  rp._interpState.interpDelayMs = 70;
  // now = 7120 -> renderTime = 7050 -> alpha = 0.5
  updateRemotePlayer(GROUND_Y, 1600, 7120);
  assert.strictEqual(rp.isTurboFlying, true, 'Interpolacja musi zachowac isTurboFlying');
  assert.ok(Math.abs(rp.turboIntensity - 0.9) < 0.01, `Oczekiwano turboIntensity~0.9, jest ${rp.turboIntensity}`);
  assert.ok(Math.abs(Math.abs(rp.turboBodyAngle) - Math.PI) < 0.05, `turboBodyAngle musi przejsc przez ±PI, jest ${rp.turboBodyAngle}`);
  assert.ok(Math.abs(Math.abs(rp.turboFlightAngle) - Math.PI) < 0.05, `turboFlightAngle musi przejsc przez ±PI, jest ${rp.turboFlightAngle}`);

  const capTurbo = createThermalCaptureCtx();
  drawLocalPlayerThermalVision(capTurbo.ctx, rp, 1);
  assert.strictEqual(capTurbo.hasNaN(), false, 'Brak NaN w termowizji zdalnego gracza Turbo');
  const turboAngleDrawn = measureThermalBodyAngle(capTurbo);
  assert.ok(Math.abs(Math.abs(turboAngleDrawn) - Math.PI) < 0.12, `Termowizja zdalnego Turbo musi byc obrocona ~±PI, jest ${turboAngleDrawn}`);

  // 5b. Zdalny gracz: przewrot (isRolling: true) i czyste wyjscie (!isRolling)
  handleNetworkData(makePState({
    seq: 3, x: 1020, y: 1040, onGround: true, isJumping: false, isJetpacking: false,
    isTurboFlying: false, turboIntensity: 0, h: 30,
    isRolling: true, rollStage: 'ROLL', rollProgress: 0.4, rollDir: 1, rollPrevHeight: 70,
    _receiptTime: 7200
  }), 'peer_turbo');
  handleNetworkData(makePState({
    seq: 4, x: 1040, y: 1040, onGround: true, isJumping: false, isJetpacking: false,
    isTurboFlying: false, turboIntensity: 0, h: 30,
    isRolling: true, rollStage: 'ROLL', rollProgress: 0.6, rollDir: 1, rollPrevHeight: 70,
    _receiptTime: 7300
  }), 'peer_turbo');
  rp._interpState.interpDelayMs = 70;
  // renderTime = 7250 -> alpha = 0.5 -> rollProgress = 0.5
  updateRemotePlayer(GROUND_Y, 1600, 7320);
  assert.strictEqual(rp.isRolling, true, 'Interpolacja musi zachowac isRolling');
  assert.strictEqual(rp.rollStage, 'ROLL');
  assert.ok(Math.abs(rp.rollProgress - 0.5) < 0.02, `Oczekiwano rollProgress~0.5, jest ${rp.rollProgress}`);
  assert.strictEqual(rp.rollDir, 1);
  assert.strictEqual(rp.rollPrevHeight, 70);

  const capRoll = createThermalCaptureCtx();
  drawLocalPlayerThermalVision(capRoll.ctx, rp, 1);
  assert.strictEqual(capRoll.hasNaN(), false, 'Brak NaN w termowizji zdalnego przewrotu');
  const rollAngleDrawn = measureThermalBodyAngle(capRoll);
  assert.ok(Math.abs(rollAngleDrawn) > 1.0, `Termowizja zdalnego przewrotu musi wyraznie obracac cialo, jest ${rollAngleDrawn}`);

  // Zakonczenie przewrotu (nowy pakiet bez pol roll*)
  handleNetworkData(makePState({
    seq: 5, x: 1055, y: 1000, onGround: true, isJumping: false, _receiptTime: 7400
  }), 'peer_turbo');
  updateRemotePlayer(GROUND_Y, 1600, 7470);
  assert.strictEqual(rp.isRolling, false, 'Po zakonczeniu przewrotu isRolling musi byc false');
  assert.strictEqual(rp.rollStage, 'NONE');
  assert.strictEqual(rp.rollProgress, 0);
  assert.strictEqual(rp.rollPrevHeight, 0);

  // 5c. Kompatybilnosc wsteczna: stary pakiet bez pol Turbo / roll
  const legacyRp = getOrCreateRemotePlayer('peer_legacy', 2, 'Legacy', 'ORANGE');
  handleNetworkData(makePState({
    seq: 1, x: 600, y: 500, _receiptTime: 8000
  }), 'peer_legacy');
  assert.strictEqual(legacyRp.isTurboFlying, false);
  assert.strictEqual(legacyRp.turboIntensity, 0);
  assert.strictEqual(Number.isFinite(legacyRp.turboBodyAngle || 0), true);
  assert.strictEqual(legacyRp.isRolling, false);
  assert.strictEqual(legacyRp.rollProgress, 0);

  // 5d. Klient MP: bots_state z Turbo i przewrotem
  const { networkState } = await import('../js/network/state.js');
  const prevNetConnected = networkState.isConnected;
  const prevNetHost = networkState.isHost;
  networkState.isConnected = true;
  networkState.isHost = false;
  try {
    setBotCount(1, { isRemote: true, skipStorage: true });
    handleNetworkData({
      type: 'bots_state',
      bots: [{
        idx: 0, id: 'bot_0', x: 900, y: 800, vx: 10, vy: -10, facing: 1,
        onGround: false, isJumping: true, isJetpacking: true,
        isTurboFlying: true, turboIntensity: 1, turboBodyAngle: 0.785, turboFlightAngle: 0.785,
        hp: 100, maxHp: 100, isDead: false, team: 'ORANGE', name: 'Bot1'
      }]
    }, 'host_peer');
    const clientBot = getActiveBots()[0];
    assert.ok(clientBot, 'Bot klienta MP musi istniec');
    assert.strictEqual(clientBot.isTurboFlying, true);
    assert.strictEqual(clientBot.turboIntensity, 1);
    assert.ok(Math.abs(clientBot.turboBodyAngle - 0.785) < 0.001);
    const capBotTurbo = createThermalCaptureCtx();
    drawLocalPlayerThermalVision(capBotTurbo.ctx, clientBot, 1);
    assert.strictEqual(capBotTurbo.hasNaN(), false, 'Brak NaN w termowizji bota Turbo');
    assert.ok(Math.abs(measureThermalBodyAngle(capBotTurbo) - 0.785) < 0.12, 'Termowizja bota Turbo powinna zachowac kat ~0.785');

    handleNetworkData({
      type: 'bots_state',
      bots: [{
        idx: 0, id: 'bot_0', x: 920, y: 1040, vx: 7, vy: 0, facing: 1,
        onGround: true, isJumping: false, isJetpacking: false,
        isRolling: true, rollStage: 'ROLL', rollProgress: 0.55, rollDir: 1, rollPrevHeight: 70,
        hp: 100, maxHp: 100, isDead: false, team: 'ORANGE', name: 'Bot1'
      }]
    }, 'host_peer');
    assert.strictEqual(clientBot.isRolling, true);
    assert.strictEqual(clientBot.rollStage, 'ROLL');
    assert.strictEqual(clientBot.rollProgress, 0.55);
    assert.strictEqual(clientBot.rollPrevHeight, 70);

    // Stary pakiet bots_state bez pol Turbo/roll -> czysty reset bez NaN
    handleNetworkData({
      type: 'bots_state',
      bots: [{
        idx: 0, id: 'bot_0', x: 930, y: 1000, vx: 0, vy: 0, facing: 1,
        onGround: true, isJumping: false, isJetpacking: false,
        hp: 100, maxHp: 100, isDead: false, team: 'ORANGE', name: 'Bot1'
      }]
    }, 'host_peer');
    assert.strictEqual(clientBot.isTurboFlying, false);
    assert.strictEqual(clientBot.turboIntensity, 0);
    assert.strictEqual(clientBot.turboBodyAngle, 0);
    assert.strictEqual(clientBot.isRolling, false);
    assert.strictEqual(clientBot.rollStage, 'NONE');
    assert.strictEqual(clientBot.rollProgress, 0);
  } finally {
    networkState.isConnected = prevNetConnected;
    networkState.isHost = prevNetHost;
  }
}

console.log('[SUKCES] Wszystkie testy bufora interpolacji, jittera, dead reckoning (<=140ms), snapa i izolacji ragdolla przeszly!');
