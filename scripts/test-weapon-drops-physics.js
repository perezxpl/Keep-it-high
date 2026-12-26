// =========================================================================
// TEST-WEAPON-DROPS-PHYSICS.JS
// Weryfikuje fizyke upuszczonej broni po smierci postaci we wszystkich
// aktywnych arenach (ARENA_2 - ARENA_5), budzenie po zniszczeniu/ruchu
// platformy, brak zawisania nad przepascia oraz drop w multiplayerze.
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
await import('../js/world.js');
const { switchArena, ARENA_PLATFORMS } = await import('../js/obstacles.js');
const { WEAPONS } = await import('../js/weapons.js');
const { carveTerrainCrater, getRiverbankGroundY } = await import('../js/arenas/arena3/state.js');
const { arena5State } = await import('../js/arenas/arena5/state.js');
const {
  pickupState,
  resetPickups,
  spawnDroppedWeapon,
  updatePickups
} = await import('../js/pickup/index.js');
const {
  getOrCreateRemotePlayer,
  triggerRemotePlayerDeathRagdoll,
  resetRemotePlayerRespawnState,
  remotePlayers
} = await import('../js/networkPlayers.js');

function stepPickups(frames) {
  for (let i = 0; i < frames; i++) {
    updatePickups(1 / 60, null, [], null);
  }
}

async function run() {
  // =========================================================================
  // 2. ARENA 2 (SEKTOR X): RURY LABIRYNTU V8 ORAZ PODLOGA FLOOR
  // =========================================================================
  switchArena('ARENA_2');
  resetPickups();

  const a2PipeDrop = spawnDroppedWeapon(1960, 1480, 0, 0, WEAPONS.AK47, 1, null, null);
  a2PipeDrop.vx = 0;
  stepPickups(120);
  assert.strictEqual(a2PipeDrop.isGrounded, true, 'Bron na rurze PIPE_04_H2 (Y=1580) powinna sie uziemic');
  assert.ok(
    Math.abs(a2PipeDrop.y - 1576) <= 6,
    `Bron na rurze PIPE_04_H2 powinna lezec na ~1576, otrzymano ${a2PipeDrop.y.toFixed(1)}`
  );

  resetPickups();
  const a2ShaftDrop = spawnDroppedWeapon(1800, 1720, 0, 0, WEAPONS.MINIGUN, 1, null, null);
  a2ShaftDrop.vx = 0;
  stepPickups(30);
  assert.strictEqual(a2ShaftDrop.isGrounded, false, 'Bron w otwartym szybie centralnym A2 powinna swobodnie spadac');
  stepPickups(90);
  assert.strictEqual(a2ShaftDrop.isGrounded, true, 'Bron spadajaca szybie centralnym A2 powinna uziemic sie na FLOOR (Y=2327)');
  assert.ok(Math.abs(a2ShaftDrop.y - 2323) <= 6, `Bron na FLOOR A2 powinna lezec na ~2323, otrzymano ${a2ShaftDrop.y.toFixed(1)}`);

  // =========================================================================
  // 3. ARENA 3 (TAJEMNICZA DŻUNGLA): LĄD, KRATER I DESTRUKCJA MOSTU
  // =========================================================================
  switchArena('ARENA_3');
  resetPickups();

  // 3a. Ladowanie na lewym brzegu (getRiverbankGroundY(500) = 1200) mimo isGroundAt(500) === false
  const a3BankDrop = spawnDroppedWeapon(500, 950, 0, 0, WEAPONS.AK47, 1, null, null);
  a3BankDrop.vx = 0;
  stepPickups(130);
  assert.strictEqual(a3BankDrop.isGrounded, true, 'Bron nad ladem A3 musi wyladowac na brzegu zamiast wpasc pod ziemie');
  const bankY = getRiverbankGroundY(a3BankDrop.x) - 4;
  assert.ok(Math.abs(a3BankDrop.y - bankY) <= 5, `Oczekiwano y~${bankY} na brzegu A3, jest ${a3BankDrop.y}`);

  // 3b. Wybicie krateru pod lezaca bronia na brzegu -> bron wpada w lej i osiada na dnie krateru
  carveTerrainCrater(a3BankDrop.x, 1200, 140);
  const craterFloorY = getRiverbankGroundY(a3BankDrop.x) - 4;
  assert.ok(craterFloorY > bankY + 10, 'Krater na A3 powinien obnizyc poziom ziemi pod bronia');
  stepPickups(60);
  assert.strictEqual(a3BankDrop.isGrounded, true, 'Po wybuchu krateru bron powinna ponownie oprzec sie na dnie krateru');
  assert.ok(Math.abs(a3BankDrop.y - craterFloorY) <= 5, `Bron powinna oprzec sie na dnie krateru ~${craterFloorY.toFixed(1)}, jest ${a3BankDrop.y.toFixed(1)}`);

  // 3c. Ladowanie na moscie A3 i spadek do wody po zniszczeniu przęsła
  resetPickups();
  const bridgePlat = ARENA_PLATFORMS.find(p => p && p.x <= 2150 && (p.x + p.w) >= 2150 && !p.isWall && p.y < 1250);
  assert.ok(bridgePlat, 'Na A3 powinna byc platforma mostu nad X=2150');
  const a3BridgeDrop = spawnDroppedWeapon(2150, bridgePlat.y - 80, 0, 0, WEAPONS.GLOCK, 1, null, null);
  a3BridgeDrop.vx = 0;
  stepPickups(90);
  assert.strictEqual(a3BridgeDrop.isGrounded, true, 'Bron nad mostem A3 powinna wyladowac na przęśle');
  bridgePlat.isDestroyed = true;
  bridgePlat.solid = false;
  stepPickups(80);
  assert.strictEqual(a3BridgeDrop.isGrounded, false, 'Po zniszczeniu mostu nad rzeka A3 bron musi wpasc w rzeke');

  // =========================================================================
  // 4. ARENA 5 (PREFABRYKATOR ORBITALNY): PODŁOGA I RUCHOME / ZNIKAJĄCE KLOCKI
  // =========================================================================
  switchArena('ARENA_5');
  resetPickups();

  const a5Block = {
    id: 'a5_test_block',
    isA5Block: true,
    x: 500,
    y: 900,
    w: 200,
    h: 100,
    solid: true,
    isDestroyed: false
  };
  ARENA_PLATFORMS.push(a5Block);

  const a5Drop = spawnDroppedWeapon(600, 720, 0, 0, WEAPONS.REVOLVER, 1, null, null);
  a5Drop.vx = 0;
  stepPickups(100);
  assert.strictEqual(a5Drop.isGrounded, true, 'Bron na A5 powinna wyladowac na klocku');
  assert.ok(Math.abs(a5Drop.y - 896) <= 4, `Oczekiwano y~896 na klocku A5, jest ${a5Drop.y}`);

  // Przesuniecie klocka wraz z bronia vs usuniecie klocka spod broni
  a5Block.x = 580;
  stepPickups(5);
  assert.strictEqual(a5Drop.isGrounded, true, 'Bron powinna podazac poziomo za przesuwanym klockiem A5');
  a5Block.isDestroyed = true;
  a5Block.solid = false;
  stepPickups(90);
  const a5ExpectedFloor = (arena5State.currentFloorY || 1200) - 4;
  assert.strictEqual(a5Drop.isGrounded, true, 'Po zniszczeniu klocka A5 bron powinna spasc na podloge wiezy');
  assert.ok(Math.abs(a5Drop.y - a5ExpectedFloor) <= 4, `Oczekiwano oparcia na podlodze A5 (${a5ExpectedFloor}), jest ${a5Drop.y}`);

  // =========================================================================
  // 5. MULTIPLAYER: DROP BRONI ZDALNEGO GRACZA PO ŚMIERCI W POWIETRZU
  // =========================================================================
  switchArena('ARENA_2');
  resetPickups();
  remotePlayers.clear();

  const rp = getOrCreateRemotePlayer('peer-air-drop', 1, 'PEER_TEST', 'CYAN');
  rp.x = 1960;
  rp.y = 1380;
  rp.facing = 1;
  rp.currentWeapon = WEAPONS.AK47;
  rp._droppedWeaponThisDeath = false;

  const deathOk = triggerRemotePlayerDeathRagdoll(rp, {
    attackerId: 'attacker-peer',
    deathImpulse: { vx: 1.5, vy: -2.0 }
  });
  assert.strictEqual(deathOk, true, 'Smierc zdalnego gracza powinna uruchomic ragdoll i drop broni');
  assert.strictEqual(pickupState.droppedWeapons.length, 1, 'Smierc zdalnego gracza w powietrzu musi zespawnowac 1 upuszczona bron');

  // Ponowne wywolanie w ramach tej samej smierci nie moze duplikowac broni
  triggerRemotePlayerDeathRagdoll(rp, { attackerId: 'attacker-peer' });
  assert.strictEqual(pickupState.droppedWeapons.length, 1, 'Nie wolno duplikowac broni przy wielokrotnym pakiecie smierci');

  // Symulacja lotu broni na rure PIPE_04_H2 na A2 (x ~ 1960, y = 1580)
  const mpDrop = pickupState.droppedWeapons[0];
  mpDrop.vx = 0;
  stepPickups(140);
  assert.strictEqual(mpDrop.isGrounded, true, 'Bron upuszczona przez zdalnego gracza w powietrzu musi spasc na platforme A2');
  assert.ok(Math.abs(mpDrop.y - 1576) <= 6, `Bron zdalnego gracza powinna lezec na rurze PIPE_04_H2 (y~1576), jest ${mpDrop.y}`);

  // Respawn zdalnego gracza resetuje flage jednorazowego dropu na kolejne zycie
  resetRemotePlayerRespawnState(rp, { x: 2220, y: 970 });
  assert.strictEqual(rp._droppedWeaponThisDeath, false, 'Respawn zdalnego gracza musi resetowac _droppedWeaponThisDeath');

  console.log('TEST PASSED: fizyka opadania upuszczonych broni (ARENA_2/3/5 + Multiplayer + destrukcja platform) OK.');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
