import assert from 'node:assert/strict';

const canvasListeners = {};
globalThis.window = globalThis;
globalThis.innerWidth = 1000;
globalThis.innerHeight = 560;
globalThis.devicePixelRatio = 1;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};

function createGpuAuditCtx() {
  const counts = {
    save: 0, restore: 0, clip: 0, createPattern: 0,
    createLinearGradient: 0, createRadialGradient: 0,
    shadowBlurGt0: 0, filterSet: 0, nonSourceOverGCO: 0,
    arc: 0, stroke: 0, fillText: 0
  };
  const texts = [];
  const strokeStyles = [];
  let _sb = 0, _f = 'none', _gco = 'source-over', _ss = '';

  const ctx = {
    canvas: { width: 1000, height: 560, clientWidth: 1000, clientHeight: 560 },
    globalAlpha: 1, fillStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter',
    font: '10px sans-serif', textAlign: 'left', textBaseline: 'alphabetic', shadowColor: 'transparent',
    get strokeStyle() { return _ss; },
    set strokeStyle(v) { _ss = v; },
    get shadowBlur() { return _sb; },
    set shadowBlur(v) { _sb = v; if (v > 0) counts.shadowBlurGt0++; },
    get filter() { return _f; },
    set filter(v) { _f = v; if (v && v !== 'none') counts.filterSet++; },
    get globalCompositeOperation() { return _gco; },
    set globalCompositeOperation(v) { _gco = v; if (v && v !== 'source-over') counts.nonSourceOverGCO++; },
    save: () => { counts.save++; },
    restore: () => { counts.restore++; },
    translate: () => {}, rotate: () => {}, scale: () => {},
    clip: () => { counts.clip++; },
    createPattern: () => { counts.createPattern++; return {}; },
    createLinearGradient: () => { counts.createLinearGradient++; return { addColorStop: () => {} }; },
    createRadialGradient: () => { counts.createRadialGradient++; return { addColorStop: () => {} }; },
    beginPath: () => {}, closePath: () => {}, moveTo: () => {}, lineTo: () => {},
    quadraticCurveTo: () => {}, rect: () => {}, roundRect: () => {}, ellipse: () => {},
    arc: () => { counts.arc++; },
    fill: () => {},
    stroke: () => { counts.stroke++; strokeStyles.push(_ss); },
    fillRect: () => {}, strokeRect: () => {},
    fillText: (t) => { counts.fillText++; texts.push(String(t)); },
    strokeText: () => {},
    measureText: (t) => ({ width: String(t || '').length * 6 }),
    drawImage: () => {},
    setLineDash: () => {},
    setTransform: () => {},
    resetTransform: () => {},
    clearRect: () => {}
  };
  return { ctx, counts, texts, strokeStyles };
}

function assertGpuSafe(counts, label) {
  assert.strictEqual(counts.clip, 0, `${label}: clip must be 0`);
  assert.strictEqual(counts.createPattern, 0, `${label}: createPattern must be 0`);
  assert.strictEqual(counts.createLinearGradient, 0, `${label}: createLinearGradient must be 0`);
  assert.strictEqual(counts.createRadialGradient, 0, `${label}: createRadialGradient must be 0`);
  assert.strictEqual(counts.shadowBlurGt0, 0, `${label}: shadowBlur > 0 forbidden`);
  assert.strictEqual(counts.filterSet, 0, `${label}: filter forbidden`);
  assert.strictEqual(counts.nonSourceOverGCO, 0, `${label}: gCO must remain source-over`);
  assert.strictEqual(counts.save, counts.restore, `${label}: save (${counts.save}) !== restore (${counts.restore})`);
}

const mockCanvas = {
  width: 1000, height: 560, style: {},
  addEventListener: (type, fn) => {
    if (!canvasListeners[type]) canvasListeners[type] = [];
    canvasListeners[type].push(fn);
  },
  removeEventListener: () => {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 560 }),
  getContext: () => createGpuAuditCtx().ctx
};

globalThis.document = {
  createElement: () => ({ ...mockCanvas, getContext: () => createGpuAuditCtx().ctx }),
  getElementById: (id) => (id === 'game' ? mockCanvas : null),
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  removeEventListener: () => {},
  activeElement: null
};
globalThis.Image = class { constructor() { this.complete = true; this.naturalWidth = 64; this.naturalHeight = 64; } };
globalThis.performance = { now: () => 2000 };
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

const { setTouchDevice } = await import('../js/config.js');
const GAME_STATE = { current: 'PLAYING', previous: 'MENU' };
globalThis.window.GAME_STATE = GAME_STATE;

const { initCanvas, initGroundSegments } = await import('../js/world.js');
initCanvas(mockCanvas);
initGroundSegments();

const { AeroSuperGrenade, GRENADE_MAX_FUSE } = await import('../js/projectiles/grenade.js');
const { player, prepareGrenadeThrow, throwTacticalGrenade } = await import('../js/player.js');
const { initPlayerLoadout } = await import('../js/loadout/state.js');
const { WEAPONS } = await import('../js/weapons/transform.js');
const { leftStick, rightStick, pockets, updateButtonLayout } = await import('../js/mobileControls.js');
const { initAllInputHandlers } = await import('../js/input/index.js');
const { activeCarePackages, initCarePackages } = await import('../js/killstreaks/carePackage.js');
const { ARENA_PLATFORMS } = await import('../js/obstacles/state.js');
const {
  pickupState,
  pickupPromptState,
  resetPickupState,
  spawnDroppedWeapon,
  computeTouchPickupButtonPosition,
  updatePickups,
  handlePickupTouchStart,
  handlePickupTouchMove,
  handlePickupTouchEnd,
  drawPickupPrompt,
  drawRightStickPickupProgress
} = await import('../js/pickup/index.js');

updateButtonLayout(1000, 560);
globalThis.window.pockets = pockets;
globalThis.window.leftStick = leftStick;
globalThis.window.rightStick = rightStick;

initAllInputHandlers({
  GAME_STATE,
  setGameState: () => {},
  selectPlayerClass: () => {},
  teleportToDistance: () => {},
  BIOME_TELEPORT_TARGETS: [],
  devSetClass: () => {},
  toggleDevPanel: () => {},
  toggleArena: () => {},
  setJetpackActive: () => {}
});

// =========================================================================
// 1. GRANAT: CZAS DO WYBUCHU SKROCONY O POLOWE (300 -> 150 klatek = 2500 ms)
// =========================================================================
assert.strictEqual(GRENADE_MAX_FUSE, 150, 'GRENADE_MAX_FUSE must be exactly 150 frames (300 / 2)');
const g = new AeroSuperGrenade(null, 900, 500, 1.0, 600, 500);
assert.strictEqual(g.maxFuse, 150, 'AeroSuperGrenade.maxFuse must be 150');
assert.strictEqual(g.fuse, 150, 'AeroSuperGrenade default fuse must be 150');

for (let f = 0; f < 149; f++) {
  const alive = g.update(1000, [], [], [], null);
  assert.strictEqual(alive, true, `Grenade must not detonate early at frame ${f + 1}`);
}
assert.strictEqual(g.detonated, false, 'Grenade must still be armed right before frame 150');
const onFrame150 = g.update(1000, [], [], [], null);
assert.strictEqual(onFrame150, false, 'Grenade must detonate on frame 150 (2500 ms)');
assert.strictEqual(g.detonated, true, 'Grenade.detonated must be true after 150 frames');

// Gotowanie w dloni tez uzywa maxFuse === 150
initPlayerLoadout(player);
player.isDead = false;
player.grenadeCooldown = 0;
player.throwAnim = null;
prepareGrenadeThrow(player, 800, 500, 1.0);
assert.strictEqual(player.throwAnim.maxFuse, 150, 'prepareGrenadeThrow must set maxFuse = 150');
player.throwAnim = null;
player.grenadeCooldown = 0;
throwTacticalGrenade(player, 800, 500, 1.0);
assert.strictEqual(player.throwAnim.maxFuse, 150, 'throwTacticalGrenade must set maxFuse = 150');
player.throwAnim = null;

// =========================================================================
// 2. ZUNIFIKOWANE PODNOSZENIE NA DOTYKU (BRON + ZRZUT POD STOPAMI + PRAWY DRAZEK)
// =========================================================================
setTouchDevice(true);
resetPickupState();
initCarePackages();

const floorPlat = { id: 'test_touch_floor', x: 300, y: 900, w: 600, h: 40, solid: true, isPlatform: true, intact: true };
ARENA_PLATFORMS.push(floorPlat);

player.currentWeapon = WEAPONS.AK47;
player.x = 500;
player.y = 900 - (player.h || 70);
const cam = { x: 0, y: 450, zoom: 1, viewWidth: 1000, viewHeight: 560 };

const dropWep = spawnDroppedWeapon(512, 896, 0, 0, WEAPONS.SHOTGUN, 1, { currentAmmo: 6, reserveAmmo: 24 }, null);
dropWep.isGrounded = true;
dropWep.stuckPlatform = floorPlat;
dropWep.stuckOffsetX = dropWep.x - floorPlat.x;

for (let i = 0; i < 8; i++) updatePickups(0.05, player, [], cam);

assert.strictEqual(pickupPromptState.currentInteractable?.type, 'WEAPON', 'Weapon target must be detected');
assert.strictEqual(pickupPromptState.touchButtonBounds.active, true, 'Contextual touch button must be active for WEAPON');
const feetScreenY = (player.y + (player.h || 70)) - cam.y;
assert.ok(
  pickupPromptState.touchButtonBounds.y > feetScreenY && pickupPromptState.touchButtonBounds.y <= feetScreenY + 34,
  `Touch button must sit a few pixels below player feet (feetY=${feetScreenY}, btnY=${pickupPromptState.touchButtonBounds.y})`
);

// Test bezpiecznego clampa: gdy stopy sa na samym dole ekranu lub na prawym drazku, przycisk nie wychodzi poza ekran ani nie zaslania srodka drazka
const clampBottom = computeTouchPickupButtonPosition({ x: rightStick.baseX - 12, y: cam.y + rightStick.baseY - 70, w: 24, h: 70 }, cam, 104, 28);
assert.ok(clampBottom.y >= 26 && clampBottom.y <= 560 - 26, 'Clamped button Y must stay within viewport');
assert.ok(
  Math.hypot(clampBottom.x - rightStick.baseX, clampBottom.y - rightStick.baseY) >= (rightStick.maxRadius || 58) * 0.80,
  'Clamped button must avoid rightStick center'
);

// Klikniecie kieszeni broni na dotyku NIE zamienia lezacej broni
const pFarm = pockets.firearm;
for (const fn of (canvasListeners.touchstart || [])) {
  fn({ touches: [{ identifier: 10, clientX: pFarm.x, clientY: pFarm.y }], changedTouches: [{ identifier: 10, clientX: pFarm.x, clientY: pFarm.y }], preventDefault() {} });
}
for (const fn of (canvasListeners.touchend || [])) {
  fn({ touches: [], changedTouches: [{ identifier: 10, clientX: pFarm.x, clientY: pFarm.y }], preventDefault() {} });
}
assert.notStrictEqual(player.currentWeapon.id, 'SHOTGUN', 'Pocket tap must NOT swap dropped weapon');
assert.ok(pickupState.droppedWeapons.includes(dropWep), 'Dropped SHOTGUN must stay on ground after pocket tap');
player.currentWeapon = WEAPONS.AK47;

// Przytrzymanie przycisku pod stopami laduje progress na prawym drazku
const btn = pickupPromptState.touchButtonBounds;
const captured = handlePickupTouchStart(btn.x, btn.y, 42);
assert.strictEqual(captured, true, 'Touch on under-feet button must be captured');

// Lekkie przesuniecie palca (drganie/ruch postaci) NIE przerywa ladowania!
handlePickupTouchMove(btn.x + 80, btn.y + 40, 42);
assert.strictEqual(pickupPromptState.isHoldingTouch, true, 'Slight touch/player movement must NOT cancel active hold');

updatePickups(0.25, player, [], cam);
assert.strictEqual(pickupPromptState.rightStickProgress.active, true, 'Right stick progress must be active while holding');
assert.ok(pickupPromptState.rightStickProgress.progress >= 0.45 && pickupPromptState.rightStickProgress.progress < 1.0, 'Weapon hold progress must advance toward 1.0');
assert.strictEqual(pickupPromptState.rightStickProgress.type, 'WEAPON');

// GPU audit dla przycisku pod stopami + pierscienia ladowania na prawym drazku (BRON)
const btnSpy = createGpuAuditCtx();
drawPickupPrompt(btnSpy.ctx, cam, true);
assertGpuSafe(btnSpy.counts, 'drawPickupPrompt_touch_weapon');
assert.ok(btnSpy.texts.some(t => t.includes('ZAMIANA')), 'Touch button must show weapon swap label');

const stickSpyWep = createGpuAuditCtx();
drawRightStickPickupProgress(stickSpyWep.ctx, rightStick, 2000);
assertGpuSafe(stickSpyWep.counts, 'drawRightStickPickupProgress_weapon');
assert.ok(stickSpyWep.counts.arc >= 3, 'Right stick progress must draw contrast track + radial progress arc');
assert.ok(stickSpyWep.strokeStyles.includes('#f59e0b'), 'Weapon progress arc must use amber #f59e0b');

// Puszczenie przycisku natychmiast zeruje efekt na prawym drazku
handlePickupTouchEnd(42);
assert.strictEqual(pickupPromptState.rightStickProgress.active, false, 'Release must immediately clear rightStickProgress.active');
assert.strictEqual(pickupPromptState.rightStickProgress.progress, 0, 'Release must immediately reset rightStickProgress.progress to 0');

// Pelne przytrzymanie 0 -> 100% wykonuje zamiane broni + wyzwala krotki blysk potwierdzenia
assert.strictEqual(handlePickupTouchStart(btn.x, btn.y, 43), true);
for (let i = 0; i < 12; i++) updatePickups(0.05, player, [], cam);
assert.strictEqual(player.currentWeapon.id, 'SHOTGUN', 'Completing hold must swap player weapon to SHOTGUN');
assert.ok(pickupPromptState.rightStickProgress.flashTimer > 0, 'Completion must trigger confirmation flash on right stick');

// =========================================================================
// 3. ZRZUT ZAOPATRZENIA (CARE_PACKAGE): TEN SAM PRZYCISK + LADOWANIE NA PRAWYM DRAZKU
// =========================================================================
const crate = {
  id: 'cp_test_touch',
  x: player.x - 6,
  y: 900 - 28,
  w: 38,
  h: 28,
  isGrounded: true,
  isOpen: false,
  captureProgress: 0,
  capturingEntity: null
};
activeCarePackages.push(crate);

for (let i = 0; i < 6; i++) updatePickups(0.05, player, [], cam);
assert.strictEqual(pickupPromptState.currentInteractable?.type, 'CARE_PACKAGE', 'CARE_PACKAGE must take priority when in range');
assert.strictEqual(pickupPromptState.touchButtonBounds.active, true, 'Touch button below feet must be active for CARE_PACKAGE');

const cBtn = pickupPromptState.touchButtonBounds;
assert.strictEqual(handlePickupTouchStart(cBtn.x, cBtn.y, 55), true);
updatePickups(0.60, player, [], cam);
assert.strictEqual(pickupPromptState.rightStickProgress.active, true, 'Right stick progress must be active for CARE_PACKAGE');
assert.strictEqual(pickupPromptState.rightStickProgress.type, 'CARE_PACKAGE');
assert.ok(pickupPromptState.rightStickProgress.progress >= 0.45 && pickupPromptState.rightStickProgress.progress < 1.0);

const stickSpyCrate = createGpuAuditCtx();
drawRightStickPickupProgress(stickSpyCrate.ctx, rightStick, 2100);
assertGpuSafe(stickSpyCrate.counts, 'drawRightStickPickupProgress_carePackage');
assert.ok(stickSpyCrate.strokeStyles.includes('#10b981'), 'Care package progress arc must use emerald #10b981');

// Odejscie poza zasieg zrzutu anuluje ladowanie natychmiast
const origX = player.x;
player.x = origX + 260;
updatePickups(0.05, player, [], cam);
assert.strictEqual(pickupPromptState.rightStickProgress.active, false, 'Leaving care package range must cancel right stick progress');
assert.strictEqual(crate.captureProgress, 0, 'Leaving range must reset crate captureProgress');

// Powrot w zasieg i pelne przytrzymanie otwiera zrzut!
player.x = origX;
for (let i = 0; i < 6; i++) updatePickups(0.05, player, [], cam);
assert.strictEqual(handlePickupTouchStart(pickupPromptState.touchButtonBounds.x, pickupPromptState.touchButtonBounds.y, 56), true);
for (let i = 0; i < 26; i++) updatePickups(0.05, player, [], cam);
assert.strictEqual(crate.isOpen, true, 'Completing touch hold must open CARE_PACKAGE');

// Sprzatanie
resetPickupState();
initCarePackages();
const fpIdx = ARENA_PLATFORMS.indexOf(floorPlat);
if (fpIdx !== -1) ARENA_PLATFORMS.splice(fpIdx, 1);
setTouchDevice(false);

console.log('[OK] test-grenade-and-touch-pickup: grenade fuse=150f (2500ms), under-feet touch pickup (weapon + carePackage), right-stick radial progress & GPU audit PASS');
