// =========================================================================
// TEST-TURRET-CONTROLS-AND-RESPAWN.JS
// Testy regresyjne 3 poprawek sterowania i stanu broni piechoty:
// 1. Pelna blokada trybu celowania broni piechoty podczas obslugi P-01/P-02/P-03.
// 2. Latch ponownego uzbrojenia drazka/przycisku po wyjsciu z dziala (timeout i reczne)
//    wraz z blokada pulapki "on release" dla broni miotanej.
// 3. Automatyczny powrot na bron glowna z loadoutu po smierci w trakcie uzywania broni miotanej.
// ZERO EMOJIS.
// =========================================================================

import assert from 'node:assert/strict';

const windowListeners = new Map();
const canvasListeners = new Map();

function addListener(map, type, fn) {
  if (!map.has(type)) map.set(type, []);
  map.get(type).push(fn);
}

function dispatch(map, type, evt) {
  const list = map.get(type) || [];
  for (const fn of list) fn(evt);
}

const mockCanvas = {
  id: 'game',
  width: 915,
  height: 412,
  clientWidth: 915,
  clientHeight: 412,
  style: {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 915, height: 412 }),
  getContext: () => null,
  addEventListener: (t, fn) => addListener(canvasListeners, t, fn),
  removeEventListener: () => {}
};

globalThis.window = {
  innerWidth: 915,
  innerHeight: 412,
  devicePixelRatio: 1,
  location: { search: '', hostname: 'localhost', pathname: '/' },
  localStorage: {
    _data: new Map(),
    getItem(k) { return this._data.get(k) || null; },
    setItem(k, v) { this._data.set(k, String(v)); },
    removeItem(k) { this._data.delete(k); }
  },
  addEventListener: (t, fn) => addListener(windowListeners, t, fn),
  removeEventListener: () => {},
  matchMedia: () => ({ matches: false, addListener() {}, removeListener() {} }),
  isTouchDevice: false
};

globalThis.document = {
  hidden: false,
  activeElement: null,
  getElementById: (id) => ((id === 'game' || id === 'gameCanvas') ? mockCanvas : null),
  querySelector: (sel) => (sel === 'canvas' || sel === '#game' || sel === '#gameCanvas' ? mockCanvas : null),
  createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => null, addEventListener() {} }),
  addEventListener: () => {}
};

if (typeof globalThis.performance === 'undefined') {
  globalThis.performance = { now: () => Date.now() };
}
if (typeof globalThis.Image === 'undefined') {
  globalThis.Image = class { constructor() { this.complete = false; this.naturalWidth = 0; this.naturalHeight = 0; } };
}

await import('../js/config.js');
const { setTouchDevice, initCanvas } = await import('../js/world.js');
initCanvas(mockCanvas);
const { player } = await import('../js/player/state.js');
const { WEAPONS, bullets, drawSniperLaserSight } = await import('../js/weapons.js');
const { activeProjectiles } = await import('../js/projectiles/state.js');
const {
  prepareGrenadeThrow,
  releaseGrenadeThrow,
  prepareTomahawkThrow,
  releaseTomahawkThrow,
  prepareTacticalFlareThrow,
  releaseTacticalFlareThrow,
  throwTacticalGrenade
} = await import('../js/player/actions.js');
const { handlePlayerDeath } = await import('../js/player/death.js');
const {
  THROWABLE_WEAPON_IDS,
  isThrowableWeapon,
  isEntityUsingThrowable
} = await import('../js/loadout/index.js');
const {
  leftStick,
  rightStick,
  pockets,
  handleMeleeButtonPress,
  updateButtonLayout
} = await import('../js/mobileControls.js');
const {
  keys,
  mouseState,
  resetInputState,
  initKeyboardMouseHandlers,
  initTouchInputHandlers,
  triggerPlayerShoot,
  updatePlayerInputAndCombat
} = await import('../js/input/index.js');
const {
  turretExitInputLatch,
  isTurretExitLatchBlockingInput,
  resetTurretExitInputLatch,
  processOrbitalControlFrame,
  updateTurretExitInputLatch
} = await import('../js/input/orbitalControlAdapter.js');
const {
  orbitalControlState,
  activateOrbitalTurretAtTerminal: _rawActivateOrbitalTurretAtTerminal,
  deactivateOrbitalTurret,
  updateOrbitalStrike
} = await import('../js/arenas/arena4/planetoidStrike.js');
const { grantTurretCoreModule } = await import('../js/arenas/arena4/turretCoreEvent.js');
const activateOrbitalTurretAtTerminal = (op, opts) => {
  if (!opts?.fromNetwork) grantTurretCoreModule(op);
  return _rawActivateOrbitalTurretAtTerminal(op, opts);
};
const { resetArena4 } = await import('../js/arenas/arena4/state.js');
const { planetoidStates } = await import('../js/arenas/arena4/planetoidPhysics.js');
const { switchArena } = await import('../js/obstacles.js');
const { resolveLocalAimPitch } = await import('../js/player/renderer/poseSolver.js');
const { deathmatchState } = await import('../js/deathmatch/index.js');

switchArena('ARENA_4', null, []);
resetArena4();
updateButtonLayout(915, 412);
deathmatchState.active = false;
deathmatchState.matchPhase = 'ACTIVE';

const GAME_STATE = { current: 'PLAYING', previous: 'MENU' };
window.GAME_STATE = GAME_STATE;
window.player = player;

initKeyboardMouseHandlers({
  GAME_STATE,
  setGameState: (s) => { GAME_STATE.previous = GAME_STATE.current; GAME_STATE.current = s; },
  selectPlayerClass: () => {},
  teleportToDistance: () => {},
  BIOME_TELEPORT_TARGETS: {},
  devSetClass: () => {},
  toggleDevPanel: () => {},
  toggleArena: () => {}
});

initTouchInputHandlers({
  GAME_STATE,
  setJetpackActive: () => {},
  triggerPlayerShoot
});

let passed = 0;
function test(name, fn) {
  resetInputState();
  resetTurretExitInputLatch();
  deactivateOrbitalTurret('reset');
  resetArena4();
  bullets.length = 0;
  activeProjectiles.length = 0;
  player.isDead = false;
  player.hp = player.maxHp || 100;
  player.isHolstered = false;
  player.isRolling = false;
  player.isTurboFlying = false;
  player.turboFlightHold = false;
  player.staggerTimer = 0;
  player.staggerRecoveryTimer = 0;
  player.shootCooldown = 0;
  player.grenadeCooldown = 0;
  player.axeThrown = false;
  player.holdingFlareType = null;
  player._flareThrowBlockFrames = 0;
  player.orbitalControlActive = false;
  player.isAiming = false;
  player.isShooting = false;
  player.throwMode = false;
  player.meleeNeedRelease = false;
  player._diedWithThrowable = false;
  player._deathThrowableCaptured = false;
  player._preserveWeaponOnRespawn = false;
  player.throwAnim = {
    active: false, aiming: false, phase: 'IDLE', timer: 0,
    cookTimer: 0, maxFuse: 150, spawned: false, throwType: null
  };
  player.armoryLoadout = {
    pocket1: { slots: ['SNIPER', 'GLOCK', 'AXE'], activeSlotIndex: 0 },
    pocket2: { throwables: ['GRENADE'], activeThrowableIndex: 0 },
    previousSlotIndex: 1
  };
  player.loadout = {
    pocket1: { slots: ['SNIPER', 'GLOCK', 'AXE'], activeSlotIndex: 0 },
    pocket2: { throwables: ['GRENADE'], activeThrowableIndex: 0 },
    previousSlotIndex: 1
  };
  player.currentWeapon = WEAPONS.SNIPER;
  player._previousFirearm = WEAPONS.SNIPER;
  player.ammo = {
    AK47: { magSize: 30, currentAmmo: 30, reserveAmmo: 90, reloadTime: 2.0, reloadDuration: 120, isReloading: false, reloadTimer: 0 },
    SNIPER: { magSize: 5, currentAmmo: 5, reserveAmmo: 25, reloadTime: 2.8, reloadDuration: 168, isReloading: false, reloadTimer: 0 },
    SHOTGUN: { magSize: 8, currentAmmo: 8, reserveAmmo: 64, reloadTime: 2.5, reloadDuration: 150, isReloading: false, reloadTimer: 0 }
  };
  rightStick.active = false;
  rightStick.id = null;
  rightStick.axisX = 0;
  rightStick.axisY = 0;
  rightStick.power = 0;
  rightStick.isShooting = false;
  rightStick.armedMode = 'FIREARM';
  leftStick.active = false;
  leftStick.id = null;
  leftStick.axisX = 0;
  leftStick.axisY = 0;
  pockets.throwable.active = false;
  pockets.throwable.id = null;
  pockets.melee.active = false;
  pockets.melee.id = null;
  mouseState.lmbDown = false;
  mouseState.rmbDown = false;
  mouseState.semiFired = false;
  keys.KeyG = false;

  fn();
  console.log(`[PASS] ${name}`);
  passed++;
}

function makeLaserSpyCtx() {
  let drawOps = 0;
  return {
    ctx: {
      save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() {}, arc() {},
      setLineDash() {}, stroke() { drawOps++; }, fill() { drawOps++; },
      strokeStyle: '', fillStyle: '', lineWidth: 1, lineDashOffset: 0
    },
    getDrawOps: () => drawOps
  };
}

// =========================================================================
// TEST 1: BLOKADA CELOWANIA BRONI PIECHOTY W DZIALACH P-01 / P-02 / P-03
// =========================================================================
test('1A. Entering P-01/P-02/P-03 cancels active aiming, cooking grenade, flare, and blocks all infantry aim/throw', () => {
  setTouchDevice(false);
  const ids = planetoidStates.map((ps) => ps.id);
  assert.equal(ids.length, 3, 'ARENA_4 must have 3 planetoids');

  for (const pid of ids) {
    player.isAiming = true;
    player.isShooting = true;
    player.isCharging = true;
    player.isStickCharging = true;
    player.chargePower = 0.8;
    player.holdingFlareType = 'MORTAR_STRIKE';
    player.throwAnim = {
      active: true, aiming: true, phase: 'WINDUP', timer: 4,
      cookTimer: 55, maxFuse: 150, spawned: false, throwType: 'GRENADE'
    };

    const entered = activateOrbitalTurretAtTerminal(player, { planetoidId: pid, allowNearestFallback: true });
    assert.equal(entered, true, `should enter ${pid}`);
    assert.equal(player.orbitalControlActive, true);
    assert.equal(player.isAiming, false, `${pid}: isAiming must be cancelled on entry`);
    assert.equal(player.isShooting, false, `${pid}: isShooting must be cancelled on entry`);
    assert.equal(player.isCharging, false, `${pid}: isCharging must be cancelled on entry`);
    assert.equal(player.holdingFlareType, null, `${pid}: holdingFlareType must be cancelled on entry`);
    assert.equal(player.throwAnim.active, false, `${pid}: throwAnim.active must be cancelled on entry`);
    assert.equal(player.throwAnim.aiming, false, `${pid}: throwAnim.aiming must be cancelled on entry`);
    assert.equal(player.throwAnim.cookTimer, 0, `${pid}: cookTimer must reset on entry`);

    // Infantry throw/aim/shoot APIs must all refuse while in turret
    assert.equal(prepareGrenadeThrow(player), false);
    assert.equal(releaseGrenadeThrow(player), false);
    assert.equal(throwTacticalGrenade(player), false);
    assert.equal(prepareTomahawkThrow(player), false);
    assert.equal(releaseTomahawkThrow(player), false);
    player.holdingFlareType = 'MORTAR_STRIKE';
    assert.equal(prepareTacticalFlareThrow(player), false);
    assert.equal(releaseTacticalFlareThrow(player), false);
    assert.equal(handleMeleeButtonPress(player), false);

    // Desktop RMB & KeyG must not trigger aim/throw/kick
    dispatch(windowListeners, 'keydown', { code: 'KeyG', key: 'g', repeat: false, preventDefault() {} });
    assert.equal(player.throwAnim.active, false);
    dispatch(canvasListeners, 'mousedown', { button: 2, clientX: 400, clientY: 200 });
    assert.equal(mouseState.rmbDown, false, `${pid}: RMB aim must be blocked inside turret`);
    dispatch(windowListeners, 'mouseup', { button: 2, clientX: 400, clientY: 200 });
    dispatch(windowListeners, 'keyup', { code: 'KeyG', key: 'g' });

    // Turret fire via LMB must KEEP working while infantry isAiming stays false!
    mouseState.lmbDown = true;
    const handled = processOrbitalControlFrame({
      player, keys, mouseState, leftStick, rightStick, pockets, gamepadState: null, camera: null, isTouchDevice: false
    });
    assert.equal(handled, true);
    assert.equal(orbitalControlState.inputFiring, true, `${pid}: turret firing MUST stay enabled`);
    assert.equal(player.isAiming, false, `${pid}: infantry isAiming must stay false while firing turret`);
    assert.equal(player.isShooting, false, `${pid}: infantry isShooting must stay false while firing turret`);
    assert.equal(resolveLocalAimPitch(player), 0, `${pid}: infantry aim pitch must stay 0 in turret`);

    // Sniper laser must NOT render in turret
    const spy = makeLaserSpyCtx();
    drawSniperLaserSight(spy.ctx, player);
    assert.equal(spy.getDrawOps(), 0, `${pid}: sniper laser must NOT draw in turret`);

    // Infantry triggerPlayerShoot must be blocked
    const beforeBullets = bullets.length;
    triggerPlayerShoot(player, WEAPONS.SNIPER);
    assert.equal(bullets.length, beforeBullets, `${pid}: no infantry bullets in turret`);

    mouseState.lmbDown = false;
    deactivateOrbitalTurret('toggle');
  }
});

// =========================================================================
// TEST 2: LATCH DRAZKA PO WYJSCIU Z DZIALA (TIMEOUT + RECZNE + ON RELEASE)
// =========================================================================
test('2A. Mobile right stick held across turret timeout blocks rifle shots until released and re-engaged', () => {
  setTouchDevice(true);
  const pid = planetoidStates[0].id;
  player.currentWeapon = WEAPONS.AK47;
  rightStick.armedMode = 'FIREARM';

  assert.equal(activateOrbitalTurretAtTerminal(player, { planetoidId: pid, duration: 0.1, allowNearestFallback: true }), true);
  rightStick.active = true;
  rightStick.id = 1;
  rightStick.axisX = 0.95;
  rightStick.axisY = 0;
  rightStick.power = 0.95;
  rightStick.isShooting = true;

  // Prime adapter refs while inside turret
  updatePlayerInputAndCombat('ARENA_4');
  assert.equal(orbitalControlState.inputFiring, true);

  // Expire turret timer while player keeps thumb pushed out on right stick
  orbitalControlState.timer = 0.01;
  updateOrbitalStrike(0.05, [player]);
  assert.equal(orbitalControlState.active, false, 'turret should exit on timeout');
  assert.equal(isTurretExitLatchBlockingInput(), true, 'latch must arm on timeout exit with deflected stick');
  assert.equal(rightStick.isShooting, false);
  assert.equal(player.isShooting, false);
  assert.equal(player.isAiming, false);

  // Next 10 frames with thumb STILL pushed out -> 0 shots!
  const beforeBullets = bullets.length;
  for (let i = 0; i < 10; i++) {
    updatePlayerInputAndCombat('ARENA_4');
    assert.equal(player.isShooting, false, `frame ${i}: must not shoot while latched`);
    assert.equal(player.isAiming, false, `frame ${i}: must not aim while latched`);
    assert.equal(rightStick.isShooting, false, `frame ${i}: stick isShooting must stay false`);
  }
  assert.equal(bullets.length, beforeBullets, '0 bullets must be fired while stick remains deflected after timeout');

  // Lifting finger releases latch WITHOUT firing on release
  dispatch(windowListeners, 'touchend', {
    type: 'touchend',
    target: mockCanvas,
    cancelable: false,
    touches: [],
    changedTouches: [{ identifier: 1, clientX: rightStick.baseX + 50, clientY: rightStick.baseY }]
  });
  assert.equal(isTurretExitLatchBlockingInput(), false, 'latch must clear after stick release');
  assert.equal(bullets.length, beforeBullets, '0 bullets on latch release');

  // Re-engaging right stick allows normal shooting again
  rightStick.active = true;
  rightStick.id = 2;
  rightStick.axisX = 0.96;
  rightStick.axisY = 0;
  rightStick.power = 0.96;
  rightStick.isShooting = true;
  updatePlayerInputAndCombat('ARENA_4');
  assert.equal(player.isShooting, true, 'must fire normally after releasing and pushing stick again');
  assert.ok(bullets.length > beforeBullets, 'at least 1 bullet must fire on re-engage');
});

test('2B. CRITICAL: Throwable GRENADE armed + right stick held across timeout & release throws 0 grenades', () => {
  setTouchDevice(true);
  const pid = planetoidStates[1].id;
  rightStick.armedMode = 'GRENADE';

  assert.equal(activateOrbitalTurretAtTerminal(player, { planetoidId: pid, duration: 0.1, allowNearestFallback: true }), true);
  rightStick.active = true;
  rightStick.id = 7;
  rightStick.axisX = 0.92;
  rightStick.axisY = 0;
  rightStick.power = 0.92;
  rightStick.isShooting = true;

  updatePlayerInputAndCombat('ARENA_4');
  orbitalControlState.timer = 0.01;
  updateOrbitalStrike(0.05, [player]);
  assert.equal(orbitalControlState.active, false);
  assert.equal(isTurretExitLatchBlockingInput(), true);
  assert.equal(player.throwAnim.active, false);

  // Hold deflected for several frames -> still no charge / no throw
  for (let i = 0; i < 6; i++) {
    dispatch(canvasListeners, 'touchmove', {
      preventDefault() {},
      changedTouches: [{ identifier: 7, clientX: rightStick.baseX + 52, clientY: rightStick.baseY }]
    });
    updatePlayerInputAndCombat('ARENA_4');
    assert.equal(player.throwAnim.active, false, 'must NOT start charging grenade while latched');
  }

  // CRITICAL "ON RELEASE" TRAP: lift finger while power is still 0.92 -> 0 throws!
  dispatch(windowListeners, 'touchend', {
    type: 'touchend',
    target: mockCanvas,
    cancelable: false,
    touches: [],
    changedTouches: [{ identifier: 7, clientX: rightStick.baseX + 52, clientY: rightStick.baseY }]
  });
  assert.equal(isTurretExitLatchBlockingInput(), false, 'latch clears on lift');
  assert.equal(player.throwAnim.active, false, 'releasing latched stick MUST NOT start grenade throw');
  assert.equal(activeProjectiles.length, 0, 'releasing latched stick MUST spawn 0 projectiles');

  // Re-engage after release -> throw charging works again
  rightStick.active = true;
  rightStick.id = 8;
  dispatch(canvasListeners, 'touchmove', {
    preventDefault() {},
    changedTouches: [{ identifier: 8, clientX: rightStick.baseX + 48, clientY: rightStick.baseY }]
  });
  assert.equal(player.throwAnim.active, true, 'after release and new push, grenade charging works normally');
});

test('2C. Manual exit with AXE (Tomahawk) held throws 0 tomahawks on release; neutral zone <0.15 clears latch', () => {
  setTouchDevice(true);
  const pid = planetoidStates[0].id;
  player.currentWeapon = WEAPONS.AXE;
  player.axeThrown = false;
  rightStick.armedMode = 'FIREARM';

  assert.equal(activateOrbitalTurretAtTerminal(player, { planetoidId: pid, allowNearestFallback: true }), true);
  rightStick.active = true;
  rightStick.id = 11;
  rightStick.axisX = 0.85;
  rightStick.axisY = 0;
  rightStick.power = 0.85;
  updatePlayerInputAndCombat('ARENA_4');

  // Manual exit while stick is pushed out
  deactivateOrbitalTurret('toggle');
  assert.equal(isTurretExitLatchBlockingInput(), true, 'manual exit must also arm latch when stick is held');

  // Release -> 0 tomahawks thrown
  dispatch(windowListeners, 'touchend', {
    type: 'touchend',
    target: mockCanvas,
    cancelable: false,
    touches: [],
    changedTouches: [{ identifier: 11, clientX: rightStick.baseX + 45, clientY: rightStick.baseY }]
  });
  assert.equal(player.throwAnim.active, false, '0 tomahawk throw on release after manual exit');
  assert.equal(player.axeThrown, false);
  assert.equal(isTurretExitLatchBlockingInput(), false);

  // Neutral zone (<0.15) test without lifting finger
  assert.equal(activateOrbitalTurretAtTerminal(player, { planetoidId: pid, allowNearestFallback: true }), true);
  rightStick.active = true;
  rightStick.id = 12;
  rightStick.axisX = 0.8;
  rightStick.axisY = 0;
  rightStick.power = 0.8;
  updatePlayerInputAndCombat('ARENA_4');
  deactivateOrbitalTurret('escape');
  assert.equal(isTurretExitLatchBlockingInput(), true);

  rightStick.axisX = 0.10;
  rightStick.axisY = 0;
  rightStick.power = 0.10;
  assert.equal(updateTurretExitInputLatch({ player, keys, mouseState, rightStick, pockets, gamepadState: null }), false, 'returning stick below 0.15 must clear latch');
});

test('2D. Desktop LMB/RMB/KeyG held across timeout block fire & release traps until released', () => {
  setTouchDevice(false);
  const pid = planetoidStates[2].id;
  player.currentWeapon = WEAPONS.AK47;

  assert.equal(activateOrbitalTurretAtTerminal(player, { planetoidId: pid, duration: 0.1, allowNearestFallback: true }), true);
  mouseState.lmbDown = true;
  mouseState.rmbDown = true;
  keys.KeyG = true;
  updatePlayerInputAndCombat('ARENA_4');

  orbitalControlState.timer = 0.01;
  updateOrbitalStrike(0.05, [player]);
  assert.equal(orbitalControlState.active, false);
  assert.equal(isTurretExitLatchBlockingInput(), true);

  const beforeBullets = bullets.length;
  for (let i = 0; i < 8; i++) {
    updatePlayerInputAndCombat('ARENA_4');
    assert.equal(player.isShooting, false);
    assert.equal(player.isAiming, false);
  }
  assert.equal(bullets.length, beforeBullets, '0 bullets while desktop LMB remains held after timeout');

  // Release LMB, RMB, KeyG -> 0 shots, 0 throws, latch clears
  dispatch(windowListeners, 'mouseup', { button: 0, clientX: 400, clientY: 200 });
  dispatch(windowListeners, 'mouseup', { button: 2, clientX: 400, clientY: 200 });
  dispatch(windowListeners, 'keyup', { code: 'KeyG', key: 'g' });
  assert.equal(player.throwAnim.active, false, '0 grenade/tomahawk throws on release');
  assert.equal(bullets.length, beforeBullets);
  assert.equal(turretExitInputLatch.active, false, 'latch clears once all held inputs are released');

  // Reset clears latch unconditionally
  turretExitInputLatch.active = true;
  turretExitInputLatch.requireRightStickNeutral = true;
  resetInputState();
  assert.equal(turretExitInputLatch.active, false, 'resetInputState must clear latch');
});

// =========================================================================
// TEST 3: RESPAWN NA BRON GLOWNA PO SMIERCI Z BRONIA MIOTANA
// =========================================================================
test('3A. Throwable detector covers full list of throwables', () => {
  for (const id of ['GRENADE', 'MOLOTOV', 'C4', 'DYNAMITE', 'SHURIKEN', 'THROWING_KNIFE', 'AXE']) {
    assert.equal(THROWABLE_WEAPON_IDS.includes(id), true, `missing throwable id ${id}`);
    assert.equal(isThrowableWeapon(id), true, `${id} string must be throwable`);
    assert.equal(isThrowableWeapon({ id }), true, `${id} object must be throwable`);
  }
  assert.equal(isThrowableWeapon({ id: 'CUSTOM_BOOM', isThrowable: true }), true);
  assert.equal(isThrowableWeapon({ id: 'CUSTOM_SPEAR', canThrow: true }), true);
  assert.equal(isThrowableWeapon({ id: 'CUSTOM_TAC', type: 'TACTICAL' }), true);
  assert.equal(isThrowableWeapon({ id: 'CUSTOM_CAT', category: 'THROWABLE' }), true);
  assert.equal(isThrowableWeapon(WEAPONS.AK47), false);
  assert.equal(isThrowableWeapon(WEAPONS.SNIPER), false);
});

test('3B. Death while holding throwable (ammo > 0) or cooking respawns on loadout primary slot 0 and clears HUD/throw state', () => {
  // Case 1: Custom primary SNIPER, holding GRENADE with ammo > 0 and rightStick.armedMode = 'GRENADE'
  player.armoryLoadout.pocket1.slots = ['SNIPER', 'GLOCK', 'AXE'];
  player.loadout.pocket1.slots = ['SNIPER', 'GLOCK', 'AXE'];
  player.loadout.pocket1.activeSlotIndex = 2;
  player.currentWeapon = WEAPONS.GRENADE;
  player.grenades = 2;
  rightStick.armedMode = 'GRENADE';
  assert.equal(isEntityUsingThrowable(player, rightStick), true);

  player.isDead = true;
  player.respawnTimer = 2;
  player._droppedWeaponThisDeath = true;
  handlePlayerDeath(player, 1200, []);
  assert.equal(player._diedWithThrowable, true);
  handlePlayerDeath(player, 1200, []);
  assert.equal(player.isDead, false);
  assert.equal(player.currentWeapon.id, 'SNIPER', 'must respawn on loadout primary weapon SNIPER');
  assert.equal(player.loadout.pocket1.activeSlotIndex, 0, 'HUD activeSlotIndex must be 0');
  assert.equal(rightStick.armedMode, 'FIREARM', 'mobile stick must reset from GRENADE to FIREARM');
  assert.equal(player.throwAnim.active, false);
  assert.equal(player.throwAnim.aiming, false);
  assert.equal(player.isAiming, false);

  // Case 2: Custom primary SHOTGUN, dying while cooking a MOLOTOV
  player.armoryLoadout.pocket1.slots = ['SHOTGUN', 'REVOLVER', 'KNIFE'];
  player.loadout.pocket1.slots = ['SHOTGUN', 'REVOLVER', 'KNIFE'];
  player.loadout.pocket1.activeSlotIndex = 1;
  player.currentWeapon = { id: 'MOLOTOV', isThrowable: true };
  player.throwAnim = {
    active: true, aiming: true, phase: 'WINDUP', timer: 5,
    cookTimer: 77, maxFuse: 150, spawned: false, throwType: 'MOLOTOV'
  };
  rightStick.armedMode = 'GRENADE';

  player.isDead = true;
  player.respawnTimer = 1;
  player._droppedWeaponThisDeath = true;
  handlePlayerDeath(player, 1200, []);
  assert.equal(player.isDead, false);
  assert.equal(player.currentWeapon.id, 'SHOTGUN', 'must respawn on loadout primary weapon SHOTGUN');
  assert.equal(player.loadout.pocket1.activeSlotIndex, 0);
  assert.equal(rightStick.armedMode, 'FIREARM');
  assert.equal(player.throwAnim.active, false);
  assert.equal(player.throwAnim.cookTimer, 0);
  assert.equal(player.throwAnim.phase, 'IDLE');
  assert.equal(player.throwAnim.throwType, null);

  // Case 3: Dying with AXE (Tomahawk) thrown and active throwAnim
  player.armoryLoadout.pocket1.slots = ['AK47', 'GLOCK', 'AXE'];
  player.loadout.pocket1.slots = ['AK47', 'GLOCK', 'AXE'];
  player.currentWeapon = WEAPONS.AXE;
  player.axeThrown = true;
  player.throwAnim = {
    active: true, aiming: true, phase: 'WINDUP', timer: 3,
    cookTimer: 0, maxFuse: 999999, spawned: false, throwType: 'TOMAHAWK'
  };
  player.isDead = true;
  player.respawnTimer = 1;
  player._droppedWeaponThisDeath = true;
  handlePlayerDeath(player, 1200, []);
  assert.equal(player.isDead, false);
  assert.equal(player.currentWeapon.id, 'AK47');
  assert.equal(player.axeThrown, false);
  assert.equal(player.throwAnim.active, false);

  // Case 4: Special mode guard (_preserveWeaponOnRespawn simulating Gun Game)
  player.currentWeapon = WEAPONS.REVOLVER;
  player._preserveWeaponOnRespawn = true;
  player.isDead = true;
  player.respawnTimer = 1;
  player._droppedWeaponThisDeath = true;
  handlePlayerDeath(player, 1200, []);
  assert.equal(player.currentWeapon.id, 'REVOLVER', 'special mode must keep forced weapon');
  player._preserveWeaponOnRespawn = false;
});

console.log(`\n[ALL PASS] ${passed} test(s) passed!`);
