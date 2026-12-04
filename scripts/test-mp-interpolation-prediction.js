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

console.log('[SUKCES] Wszystkie testy bufora interpolacji, jittera, dead reckoning (<=140ms), snapa i izolacji ragdolla przeszly!');
