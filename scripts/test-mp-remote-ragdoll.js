// =========================================================================
// TEST-MP-REMOTE-RAGDOLL.JS
// Test regresyjny cyklu smierci, ragdolla, ochrony przed spoznionymi
// pakietami p_state oraz respawnu zdalnych graczy (multiplayer).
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
const {
  networkState,
  remotePlayers,
  getOrCreateRemotePlayer,
  clearAllRemotePlayers,
  updateRemotePlayer,
  resolveRemotePhysicsGroundY,
  handleNetworkData
} = await import('../js/network.js');
const { encodeNetworkY } = await import('../js/network/state.js');
const { wsState } = await import('../js/networkWebSocket.js');
const { resolveBasePoseTargets } = await import('../js/player/renderer/poseTargets.js');

function setupArenaAndSockets() {
  clearAllRemotePlayers();
  switchArena('ARENA_2');
  wsState.connected = true;
  wsState.socketId = 'local_sock';
  wsState.isHost = true;
  networkState.isConnected = false;
}

console.log('--- TEST 1: Smierc w powietrzu przez kill_event tworzy aktywny ragdoll bez duplikatow ---');
{
  setupArenaAndSockets();
  const rp = getOrCreateRemotePlayer('peer_air_1', 1, 'Alpha', 'ORANGE');
  const startY = GROUND_Y - 420;
  handleNetworkData({
    type: 'p_state',
    seq: 10,
    x: 900,
    y: startY,
    relY: encodeNetworkY(startY, GROUND_Y),
    vx: 2.0,
    vy: -4.0,
    facing: 1,
    onGround: false,
    isJumping: true,
    hp: 100,
    maxHp: 100,
    isDead: false,
    lifeEpoch: 0
  }, 'peer_air_1');

  assert.strictEqual(rp.isDead, false);

  // Zabojstwo w powietrzu przychodzace przez kill_event z impulsem trafienia
  handleNetworkData({
    type: 'kill_event',
    killerId: 'local_sock',
    killerName: 'Tester',
    victimId: 'peer_air_1',
    victimName: 'Alpha',
    victimType: 'PLAYER',
    impVx: 9.5,
    impVy: -2.2,
    hitX: 912,
    hitY: startY + 14,
    relHitY: encodeNetworkY(startY + 14, GROUND_Y),
    deathEpoch: 1
  }, 'peer_air_1');

  assert.strictEqual(rp.isDead, true, 'Zdalny gracz musi przejsc w isDead=true po kill_event');
  assert.strictEqual(rp._ragdollDeathActive, true, 'Ragdoll musi zostac oznaczony jako aktywny');
  assert.ok(rp.ragdoll && rp.ragdoll.pelvis && rp.ragdoll.chest, 'Ragdoll musi zostac utworzony od razu');

  const initVelX = rp.ragdoll.chest.x - rp.ragdoll.chest.oldX;
  assert.ok(Math.abs(initVelX) > 3.0, `Ragdoll musi miec niezerowy impuls poziomy (otrzymano ${initVelX})`);

  const ragRef = rp.ragdoll;
  // Kolejne zduplikowane pakiety nie moga odpalac drugiego ragdolla ani resetowac pierwszego
  handleNetworkData({
    type: 'p_state',
    seq: 11,
    x: 902,
    y: startY,
    relY: encodeNetworkY(startY, GROUND_Y),
    vx: 0,
    vy: 0,
    facing: 1,
    hp: 0,
    isDead: true,
    lifeEpoch: 0
  }, 'peer_air_1');
  handleNetworkData({
    type: 'kill_event',
    killerId: 'local_sock',
    victimId: 'peer_air_1',
    deathEpoch: 1
  }, 'peer_air_1');

  assert.strictEqual(rp.ragdoll, ragRef, 'Kolejne pakiety smierci nie moga tworzyc duplikatu ragdolla');
}

console.log('--- TEST 2: Fallback smierci przez p_state (isDead: false -> true) ---');
{
  setupArenaAndSockets();
  const rp2 = getOrCreateRemotePlayer('peer_pstate_1', 2, 'Bravo', 'ORANGE');
  const startY = GROUND_Y - 380;

  handleNetworkData({
    type: 'p_state',
    seq: 1,
    x: 1950,
    y: startY,
    relY: encodeNetworkY(startY, GROUND_Y),
    vx: -5.5,
    vy: -2.0,
    facing: -1,
    onGround: false,
    hp: 40,
    isDead: false,
    lifeEpoch: 0
  }, 'peer_pstate_1');

  handleNetworkData({
    type: 'p_state',
    seq: 2,
    x: 1945,
    y: startY - 2,
    relY: encodeNetworkY(startY - 2, GROUND_Y),
    vx: -5.5,
    vy: -1.8,
    facing: -1,
    onGround: false,
    hp: 0,
    isDead: true,
    lifeEpoch: 0
  }, 'peer_pstate_1');

  assert.strictEqual(rp2.isDead, true);
  assert.strictEqual(rp2._ragdollDeathActive, true);
  assert.ok(rp2.ragdoll, 'Przejscie isDead false -> true w p_state musi wyzwalac ragdolla');
  const vxRag = rp2.ragdoll.pelvis.x - rp2.ragdoll.pelvis.oldX;
  assert.ok(Math.abs(vxRag) > 1.0, 'Ragdoll z p_state musi zachowac ped/kierunek postaci');
}

console.log('--- TEST 3: Grawitacja, spadek ragdolla i render poza ragdoll w kolejnych klatkach ---');
{
  const rp = remotePlayers.get('peer_pstate_1');
  const physicsGroundY = resolveRemotePhysicsGroundY(GROUND_Y);
  const initialY = rp.y;
  const initialPelvisY = rp.ragdoll.pelvis.y;
  const initialPelvisX = rp.ragdoll.pelvis.x;

  for (let frame = 0; frame < 24; frame++) {
    updateRemotePlayer(GROUND_Y, physicsGroundY);
  }

  assert.ok(rp.ragdoll.pelvis.y > initialPelvisY + 40, `Ragdoll musi spadac z grawitacja (${initialPelvisY} -> ${rp.ragdoll.pelvis.y})`);
  assert.ok(rp.y > initialY + 40, 'Wspolrzedna rp.y musi podazac za spadajacym ragdollem');
  assert.ok(Math.abs(rp.ragdoll.pelvis.x - initialPelvisX) > 10, 'Ragdoll musi przemieszczac sie w locie od impulsu');

  // Sprawdzenie czy renderer korzysta z pozy ragdolla zamiast stojacej sylwetki
  const centerX = rp.x + rp.w / 2;
  const standingY = rp.y + rp.h;
  const pose = resolveBasePoseTargets(rp, centerX, centerX, rp.ragdoll.pelvis.y, standingY, standingY - 3.5, standingY, 0, false, 1, true, 1, 0, false);
  assert.strictEqual(pose.hipX, rp.ragdoll.pelvis.x, 'Renderer musi rysowac biodra ze wspolrzednych ragdolla');
  assert.strictEqual(pose.hipY, rp.ragdoll.pelvis.y, 'Renderer musi rysowac biodra na wysokosci ragdolla');
}

console.log('--- TEST 4: Spozniony pakiet p_state (isDead: false) nie zatrzymuje ani nie wskrzesza ragdolla ---');
{
  const rp = remotePlayers.get('peer_pstate_1');
  const physicsGroundY = resolveRemotePhysicsGroundY(GROUND_Y);
  const yBeforeStale = rp.ragdoll.pelvis.y;

  // Spozniony pakiet z tej samej epoki zycia (sprzed zgonu)
  handleNetworkData({
    type: 'p_state',
    seq: 3,
    x: 1950,
    y: GROUND_Y - 380,
    relY: encodeNetworkY(GROUND_Y - 380, GROUND_Y),
    vx: 0,
    vy: 0,
    facing: -1,
    onGround: false,
    hp: 40,
    isDead: false,
    lifeEpoch: 0
  }, 'peer_pstate_1');

  assert.strictEqual(rp.isDead, true, 'Spozniony pakiet p_state z tym samym lifeEpoch nie moze przywrocic zycia');
  updateRemotePlayer(GROUND_Y, physicsGroundY);
  assert.ok(rp.ragdoll.pelvis.y > yBeforeStale, 'Ragdoll po spoznionym pakiecie p_state musi dalej swobodnie spadac');

  // Wariant bez lifeEpoch (stary format pakietu blisko miejsca smierci)
  handleNetworkData({
    type: 'p_state',
    seq: 4,
    x: 1941,
    y: GROUND_Y - 382,
    relY: encodeNetworkY(GROUND_Y - 382, GROUND_Y),
    vx: 0,
    vy: 0,
    facing: -1,
    onGround: false,
    hp: 30,
    isDead: false
  }, 'peer_pstate_1');

  assert.strictEqual(rp.isDead, true, 'Spozniony pakiet p_state bez lifeEpoch w poblizu smierci musi byc odrzucony');
}

console.log('--- TEST 5: Czysty respawn (isDead: true -> false) i ponowna smierc z nowym ragdollem ---');
{
  const rp = remotePlayers.get('peer_pstate_1');
  const physicsGroundY = resolveRemotePhysicsGroundY(GROUND_Y);
  const spawnY = GROUND_Y - 70;

  handleNetworkData({
    type: 'p_state',
    seq: 20,
    x: 420,
    y: spawnY,
    relY: encodeNetworkY(spawnY, GROUND_Y),
    vx: 0,
    vy: 0,
    facing: 1,
    onGround: true,
    hp: 100,
    maxHp: 100,
    isDead: false,
    lifeEpoch: 1,
    spawnProtectionTimer: 150
  }, 'peer_pstate_1');

  assert.strictEqual(rp.isDead, false, 'Po prawdziwym respawnie isDead musi byc false');
  assert.strictEqual(rp._ragdollDeathActive, false, 'Flaga ragdolla musi zostac wyczyszczona na respawnie');
  assert.strictEqual(rp.ragdoll, null, 'Stary obiekt ragdoll musi zostac usuniety na respawnie');
  assert.strictEqual(rp.x, 420, 'Pozycja X musi zostac ustawiona na punkt respawnu');

  updateRemotePlayer(GROUND_Y, physicsGroundY);
  assert.strictEqual(rp.ragdoll, null, 'Zywy zrespawnowany gracz nie moze miec aktywnego ragdolla');

  // Ponowne zabojstwo tego samego gracza w kolejnym starciu
  handleNetworkData({
    type: 'kill_event',
    killerId: 'local_sock',
    victimId: 'peer_pstate_1',
    victimType: 'PLAYER',
    impVx: -10.0,
    impVy: -2.0,
    decapitated: true,
    deathEpoch: 2
  }, 'peer_pstate_1');

  assert.strictEqual(rp.isDead, true, 'Drugie zabojstwo po respawnie musi ponownie uruchomic smierc');
  assert.strictEqual(rp.decapitated, true, 'Dekapitacja z kill_event musi zostac zastosowana');
  assert.ok(rp.ragdoll, 'Drugie zabojstwo musi utworzyc nowy ragdoll');
  const yStartSecondDeath = rp.ragdoll.pelvis.y;
  for (let i = 0; i < 10; i++) updateRemotePlayer(GROUND_Y, physicsGroundY);
  assert.ok(rp.ragdoll.pelvis.y > yStartSecondDeath, 'Nowy ragdoll po drugim zabojstwie rowniez musi spadac z grawitacja');
}

console.log('\n[SUKCES] Wszystkie testy ragdolla zdalnych graczy (kill_event, p_state, grawitacja, stale-guard, respawn) przeszly!');
