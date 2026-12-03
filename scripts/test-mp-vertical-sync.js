// =========================================================================
// TEST-MP-VERTICAL-SYNC.JS
// Weryfikacja regresyjna synchronizacji pionowej w trybie multiplayer:
// 1. Niezależność pozycji gracza od GROUND_Y / rozdzielczości (1080p vs 720p vs 390px)
// 2. Spójność na Arenie 2 (bastiony A/B/C/D, hub, rampy, wiszące rury, kwas)
//    oraz na Arenach 3, 4 i 5
// 3. Synchronizacja kucania, leżenia (prone), skoku w powietrze, ogłuszenia
//    oraz wysokości klas (Raptor 70px, Striker 72px, Enforcer 74px)
// 4. Spójność botów (bots_state), zombie (zombies_state), kwasu (acid_sync)
//    oraz pocisków / granatów / toporków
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
globalThis.localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {}
};

await import('../js/config.js');
const { GROUND_Y } = await import('../js/world.js');
const { player, createPlayerInstance, setPlayerClass, updatePlayer } = await import('../js/player/index.js');
const { switchArena, checkPlayerPlatformLanding } = await import('../js/obstacles.js');
const {
  networkState,
  remotePlayers,
  getOrCreateRemotePlayer,
  clearAllRemotePlayers,
  updateRemotePlayer,
  sendPlayerState,
  sendBotsState,
  sendAcidSurgeSync,
  sendGrenadeThrow,
  sendTomahawkThrow,
  handleNetworkData
} = await import('../js/network.js');
const { clientConnections, resolveEffectiveCollisionHeight, decodeNetworkY, encodeNetworkY } = await import('../js/network/state.js');
const { updateRemoteBots } = await import('../js/network/combatSync.js');
const { bots, setBotCount, getActiveBots } = await import('../js/bot.js');
const { ACID_SURGE_SYSTEM } = await import('../js/arenas/arena2.js');
const { resolveBasePoseTargets } = await import('../js/player/renderer/poseTargets.js');
const { smoothAndFinalizePose } = await import('../js/player/renderer/poseSolver.js');
const { activeProjectiles } = await import('../js/projectiles.js');
const { zombieState, isZombieModeActive, setZombieModeActive, createZombieInstance } = await import('../js/zombie/state.js');
const { serializeZombiesState, applyRemoteZombiesState } = await import('../js/zombie/network.js');

const capturedPackets = [];

function setupMockNetwork(isHost = true) {
  capturedPackets.length = 0;
  clientConnections.clear();
  const mockConn = {
    open: true,
    send: (pkt) => capturedPackets.push(JSON.parse(JSON.stringify(pkt)))
  };
  networkState.isConnected = true;
  networkState.isHost = isHost;
  networkState.lastStateSent = -9999;
  networkState.lastBotsStateSent = -9999;
  networkState._pStateSeq = 0;
  networkState.conn = mockConn;
  if (isHost) {
    clientConnections.set('mock_client', mockConn);
  }
}

function getFloorOffsetsForRenderedRemote(rp) {
  const colH = resolveEffectiveCollisionHeight(rp);
  const isGrounded = (rp.onGround !== undefined)
    ? (rp.onGround && !rp.isJumping)
    : (!rp.isJumping && (typeof rp.currentGroundY === 'number' && Math.abs(rp.y + colH - rp.currentGroundY) < 6));
  const standingY = (isGrounded && typeof rp.currentGroundY === 'number') ? rp.currentGroundY : (rp.y + colH);
  const plantFloorY = standingY - 3.5;
  const hipX = rp.x + (rp.w || 24) / 2;
  const hipY = rp.y + colH - 40 + (rp.pelvisY !== undefined ? rp.pelvisY : -11.8);
  const targets = resolveBasePoseTargets(
    rp, hipX, hipX, hipY, standingY, plantFloorY, standingY,
    Math.abs(rp.vx || 0), isGrounded, rp.facing || 1, true, 1, 0, false
  );
  smoothAndFinalizePose(rp, targets, hipX, plantFloorY, Math.abs(rp.vx || 0), isGrounded, 1, 0, rp.facing || 1, true);
  return { colH, isGrounded, standingY, plantFloorY, hipY, targets };
}

function assertHeightWithinTolerance(actualRelHeight, expectedRelHeight, label) {
  const err = Math.abs(actualRelHeight - expectedRelHeight);
  assert(
    err <= 1.0,
    `${label}: oczekiwano wysokosci ${expectedRelHeight.toFixed(2)} wzgledem podlogi, otrzymano ${actualRelHeight.toFixed(2)} (blad: ${err.toFixed(2)}px > 1px)`
  );
}

// =========================================================================
// TEST 1: Arena 2 - wszystkie platformy, rozne klasy, rozne GROUND_Y odbiorcy
// =========================================================================
{
  switchArena('ARENA_2', player, bots[0]);
  clearAllRemotePlayers();
  setupMockNetwork(true);

  const scenarios = [
    { name: 'Desktop 1080p', receiverGroundY: 1000 },
    { name: 'Laptop 720p', receiverGroundY: 640 },
    { name: 'iPhone 390px', receiverGroundY: 310 }
  ];

  const spots = [
    { name: 'Bastion A (top-left)', x: 520, platformTopY: 420 },
    { name: 'Center Hub', x: 1980, platformTopY: 720 },
    { name: 'Bastion C (bot-left)', x: 520, platformTopY: 1080 },
    { name: 'Ramp Upper Left mid', x: 1220, platformTopY: 570 },
    { name: 'Ceiling Pipe Left', x: 880, platformTopY: 180 }
  ];

  const classesToTest = ['RAPTOR', 'STRIKER', 'ENFORCER'];

  for (const sc of scenarios) {
    for (const clsId of classesToTest) {
      clearAllRemotePlayers();
      const sender = createPlayerInstance({ x: 520, y: 350, facing: 1 });
      setPlayerClass(clsId, sender);

      for (const spot of spots) {
        sender.x = spot.x;
        sender.y = spot.platformTopY - sender.h;
        sender.vx = 4.2;
        sender.vy = 0;
        sender.onGround = true;
        sender.isJumping = false;
        sender.isCrouching = false;
        sender.isProne = false;
        sender.staggerTimer = 0;
        sender.gaitMode = 'JOG';
        sender.pelvisY = -7.5;
        sender.currentGroundY = spot.platformTopY;
        sender.groundY = 1350;
        sender.aimX = spot.x + 160;
        sender.aimY = spot.platformTopY - 40;

        networkState.lastStateSent = -9999;
        capturedPackets.length = 0;
        sendPlayerState(sender);
        assert.strictEqual(capturedPackets.length, 1, 'Powinien zostac wyslany pakiet p_state');

        const pkt = capturedPackets[0];
        handleNetworkData(pkt, 'peer_sender');
        updateRemotePlayer(sc.receiverGroundY);

        const rp = remotePlayers.get('peer_sender');
        assert(rp && rp.active, 'Zdalny gracz powinien byc aktywny');

        const expectedOffsetAboveGround = GROUND_Y - spot.platformTopY;
        const receiverPlatformTopY = sc.receiverGroundY - expectedOffsetAboveGround;
        const actualFeetY = rp.y + resolveEffectiveCollisionHeight(rp);

        assertHeightWithinTolerance(
          actualFeetY,
          receiverPlatformTopY,
          `[Arena 2 / ${sc.name} / ${clsId} / ${spot.name}] stopy (y+colH)`
        );
        assertHeightWithinTolerance(
          rp.currentGroundY,
          receiverPlatformTopY,
          `[Arena 2 / ${sc.name} / ${clsId} / ${spot.name}] currentGroundY`
        );

        const renderCheck = getFloorOffsetsForRenderedRemote(rp);
        assert.strictEqual(renderCheck.isGrounded, true, `[${spot.name}] zdalny gracz powinien miec stan uziemiony`);
        assertHeightWithinTolerance(
          renderCheck.standingY,
          receiverPlatformTopY,
          `[Arena 2 / ${sc.name} / ${clsId} / ${spot.name}] standingY`
        );
        assertHeightWithinTolerance(
          rp.pose.footFrontY,
          receiverPlatformTopY - 3.5,
          `[Arena 2 / ${sc.name} / ${clsId} / ${spot.name}] footFrontY IK`
        );
      }
    }
  }
}

// =========================================================================
// TEST 2: Kucanie, lezenie (prone), skok w powietrze (null currentGroundY) i rampa lerp
// =========================================================================
{
  clearAllRemotePlayers();
  setupMockNetwork(true);
  const sender = createPlayerInstance({ x: 520, y: 348, facing: 1 });
  setPlayerClass('STRIKER', sender);

  // 2a. Kucanie na Bastionie A (y=420)
  sender.onGround = true;
  sender.isJumping = false;
  sender.isCrouching = true;
  sender.isProne = false;
  sender.gaitMode = 'CROUCH';
  sender.pelvisY = 16.5;
  sender.hitboxHeight = 45;
  sender.y = 420 - sender.h;
  sender.currentGroundY = 420;

  networkState.lastStateSent = -9999;
  capturedPackets.length = 0;
  sendPlayerState(sender);
  handleNetworkData(capturedPackets[0], 'peer_stance');
  updateRemotePlayer(640);

  const rp = remotePlayers.get('peer_stance');
  assert.strictEqual(rp.gaitMode, 'CROUCH');
  assert(Math.abs(rp.pelvisY - 16.5) < 0.01, 'pelvisY powinno zsynchronizowac obnizenie bioder w kucaniu');
  const crouchFloor = 640 - (GROUND_Y - 420);
  const crouchRender = getFloorOffsetsForRenderedRemote(rp);
  assertHeightWithinTolerance(crouchRender.standingY, crouchFloor, '[Kucanie] standingY');
  assertHeightWithinTolerance(rp.pose.footFrontY, crouchFloor - 10.0, '[Kucanie] stopy na powierzchni');

  // 2b. Lezenie (prone) na Bastionie A
  sender.isCrouching = false;
  sender.isProne = true;
  sender.gaitMode = 'PRONE';
  sender.pelvisY = 34;
  sender.hitboxHeight = 26;
  sender.y = 420 - 26;
  sender.currentGroundY = 420;
  networkState.lastStateSent = -9999;
  capturedPackets.length = 0;
  sendPlayerState(sender);
  handleNetworkData(capturedPackets[0], 'peer_stance');
  updateRemotePlayer(640);
  assert.strictEqual(rp.isProne, true);
  assertHeightWithinTolerance(rp.y + 26, crouchFloor, '[Prone] stopy i brzuch na poziomie 420');

  // 2c. Skok w powietrze: currentGroundY staje sie null (brak sklejania z poprzednia platforma)
  sender.isProne = false;
  sender.hitboxHeight = sender.h;
  sender.onGround = false;
  sender.isJumping = true;
  sender.gaitMode = 'IDLE';
  sender.pelvisY = -4.0;
  sender.y = 260;
  sender.vy = -5.5;
  sender.currentGroundY = null;
  networkState.lastStateSent = -9999;
  capturedPackets.length = 0;
  sendPlayerState(sender);
  handleNetworkData(capturedPackets[0], 'peer_stance');
  updateRemotePlayer(640);
  assert.strictEqual(rp.onGround, false);
  assert.strictEqual(rp.currentGroundY, null, 'W powietrzu currentGroundY musi zostac wyzerowane do null');

  // 2d. Plynny zbieg po rampie (interpolacja Y + currentGroundY bez rozjazdu bioder i stop)
  sender.onGround = true;
  sender.isJumping = false;
  sender.gaitMode = 'SPRINT';
  sender.pelvisY = -5.5;
  for (let step = 0; step < 5; step++) {
    const platY = 420 + step * 18;
    sender.x = 880 + step * 30;
    sender.y = platY - sender.h;
    sender.currentGroundY = platY;
    networkState.lastStateSent = -9999;
    capturedPackets.length = 0;
    sendPlayerState(sender);
    handleNetworkData(capturedPackets[0], 'peer_stance');
    updateRemotePlayer(640);
    assert(rp.currentGroundY !== null, 'Na rampie currentGroundY musi byc liczba');
    assertHeightWithinTolerance(rp.currentGroundY - (rp.y + sender.h), 0, `[Rampa krok ${step}] zerowy rozjazd lerp y vs currentGroundY`);
  }
}

// =========================================================================
// TEST 3: Pozostale aktywne areny (Arena 3, Arena 4, Arena 5) przy roznych GROUND_Y
// =========================================================================
{
  const arenaCases = [
    { arenaId: 'ARENA_3', label: 'Arena 3 (Dzungla)', x: 1050, floorY: 1150 },
    { arenaId: 'ARENA_3', label: 'Arena 3 (Most)', x: 2200, floorY: 1160 },
    { arenaId: 'ARENA_4', label: 'Arena 4 (Kaldera deck)', x: 980, floorY: 1040 },
    { arenaId: 'ARENA_4', label: 'Arena 4 (Gorny most)', x: 1600, floorY: 520 },
    { arenaId: 'ARENA_5', label: 'Arena 5 (Podloga wiezy)', x: 500, floorY: 1200 },
    { arenaId: 'ARENA_5', label: 'Arena 5 (Klocek R2)', x: 700, floorY: 1000 }
  ];

  for (const ac of arenaCases) {
    switchArena(ac.arenaId, player, bots[0]);
    clearAllRemotePlayers();
    setupMockNetwork(true);

    const sender = createPlayerInstance({ x: ac.x, y: ac.floorY - 72, facing: 1 });
    setPlayerClass('STRIKER', sender);
    sender.y = ac.floorY - sender.h;
    sender.onGround = true;
    sender.isJumping = false;
    sender.currentGroundY = ac.floorY;

    for (const recvGroundY of [1000, 640, 310]) {
      clearAllRemotePlayers();
      networkState.lastStateSent = -9999;
      capturedPackets.length = 0;
      sendPlayerState(sender);
      handleNetworkData(capturedPackets[0], `peer_${ac.arenaId}`);
      updateRemotePlayer(recvGroundY);

      const rp = remotePlayers.get(`peer_${ac.arenaId}`);
      const expectedLocalFloor = recvGroundY - (GROUND_Y - ac.floorY);
      assertHeightWithinTolerance(rp.y + rp.h, expectedLocalFloor, `[${ac.label} @ G=${recvGroundY}] stopy`);
      assertHeightWithinTolerance(rp.currentGroundY, expectedLocalFloor, `[${ac.label} @ G=${recvGroundY}] currentGroundY`);
    }
  }
}

// =========================================================================
// TEST 4: Boty (bots_state), Zombie (zombies_state), Kwas (acid_sync) i Pociski
// =========================================================================
{
  switchArena('ARENA_2', player, bots[0]);
  setBotCount(1);
  const activeBots = getActiveBots();
  const hostBot = activeBots[0];
  hostBot.active = true;
  hostBot.x = 560;
  hostBot.y = 420 - hostBot.h;
  hostBot.vx = 3.5;
  hostBot.vy = 0;
  hostBot.onGround = true;
  hostBot.isJumping = false;
  hostBot.gaitMode = 'JOG';
  hostBot.pelvisY = -7.5;
  hostBot.currentGroundY = 420;
  hostBot.groundY = 1350;

  setupMockNetwork(true);
  sendBotsState(activeBots);
  assert.strictEqual(capturedPackets.length, 1);
  const botsPkt = capturedPackets[0];

  // Symulacja klienta odbierajacego stan bota
  networkState.isHost = false;
  hostBot.x = 200;
  hostBot.y = 950;
  hostBot.onGround = false;
  hostBot.currentGroundY = 1600;
  hostBot.hasReceivedState = false;
  handleNetworkData(botsPkt, 'host_peer');
  updateRemoteBots(activeBots, 1600);

  assert.strictEqual(hostBot.onGround, true, 'Bot na platformie musi zachowac onGround = true od Hosta');
  assertHeightWithinTolerance(hostBot.y + hostBot.h, 420, '[Bot Arena 2] wysokosc stop na Bastionie A');
  assertHeightWithinTolerance(hostBot.currentGroundY, 420, '[Bot Arena 2] currentGroundY na Bastionie A');

  // Kwas Arena 2 (acid_sync)
  networkState.isHost = true;
  ACID_SURGE_SYSTEM.currentY = 920;
  capturedPackets.length = 0;
  sendAcidSurgeSync(ACID_SURGE_SYSTEM);
  assert.strictEqual(capturedPackets.length, 1);
  assert.strictEqual(capturedPackets[0].relCurrentY, GROUND_Y - 920);
  networkState.isHost = false;
  ACID_SURGE_SYSTEM.currentY = 1440;
  handleNetworkData(capturedPackets[0], 'host_peer');
  assertHeightWithinTolerance(ACID_SURGE_SYSTEM.currentY, 920, '[Acid Sync] currentY');

  // Granat i tomahawk (relY / relOriginY)
  activeProjectiles.length = 0;
  networkState.isHost = true;
  capturedPackets.length = 0;
  sendGrenadeThrow(900, 400, 1.0, 540, 380, 120, 'GRENADE');
  sendTomahawkThrow(950, 410, 1.1, 540, 380);
  assert.strictEqual(capturedPackets.length, 2);
  handleNetworkData(capturedPackets[0], 'peer_sender');
  handleNetworkData(capturedPackets[1], 'peer_sender');
  assert.strictEqual(activeProjectiles.length, 2, 'Granat i toporek powinny powstac z pakietow');
  assertHeightWithinTolerance(activeProjectiles[0].y, 380, '[Grenade Throw] originY');
  assertHeightWithinTolerance(activeProjectiles[1].y, 380, '[Tomahawk Throw] originY');

  // Zombie state (relY / relGroundY / relFeetY)
  setZombieModeActive(true);
  zombieState.zombies.length = 0;
  zombieState.corpses.length = 0;
  const hostZombie = createZombieInstance(600, 420 - 70, 1, { id: 'z_test_1', rawCoords: true });
  hostZombie.groundY = 420;
  hostZombie.onGround = true;
  zombieState.zombies.push(hostZombie);
  zombieState.corpses.push({
    id: 'c_test_1',
    x: 640,
    y: 420 - 70,
    centerX: 652,
    feetY: 420,
    facing: 1,
    hasHead: true,
    decapitated: false,
    timer: 2.0,
    twitch: 0
  });
  const zSnap = serializeZombiesState();
  assert.strictEqual(zSnap.zombies[0].relY, encodeNetworkY(350, GROUND_Y));
  assert.strictEqual(zSnap.zombies[0].relGroundY, encodeNetworkY(420, GROUND_Y));
  assert.strictEqual(zSnap.corpses[0].relFeetY, encodeNetworkY(420, GROUND_Y));

  zombieState.zombies.length = 0;
  zombieState.corpses.length = 0;
  applyRemoteZombiesState(zSnap);
  assert.strictEqual(zombieState.zombies.length, 1);
  assertHeightWithinTolerance(zombieState.zombies[0].y + 70, 420, '[Zombie Sync] stopy');
  assertHeightWithinTolerance(zombieState.zombies[0].groundY, 420, '[Zombie Sync] groundY');
  assertHeightWithinTolerance(zombieState.corpses[0].feetY, 420, '[Zombie Corpse Sync] feetY');
  assertHeightWithinTolerance(decodeNetworkY(999, encodeNetworkY(420, 1000), 310), -270, '[Helper] relY zachowuje offset niezaleznie od GROUND_Y');
  setZombieModeActive(false);
}

console.log('[PASS] test-mp-vertical-sync.js: wszystkie testy synchronizacji pionowej zakonczone pomyslnie!');
