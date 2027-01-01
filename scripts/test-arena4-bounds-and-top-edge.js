// =========================================================================
// TEST-ARENA4-BOUNDS-AND-TOP-EDGE.JS
// Regresja:
// 1. Mobile vs Desktop oraz izolacja ARENA_1..3 (brak marginesow i linii otchlani
//    wylacznie na ARENA_4 + mobile; PC oraz ARENA_1..3 w 100% nietkniete).
// 2. Natychmiastowa smierc na dole (ARENA_4_ABYSS_DEATH_Y) na mobile i PC.
// 3. Fizyczny wylot ponad gorna krawedz (y < 0) + miekkie tlumienie + limit bezpieczenstwa.
// 4. Strzalka kierunkowa przy gornej krawedzi ekranu (0 shadowBlur, 0 gradients, 0 NaN).
// 5. Fair play: twarda blokada strzelania i rzucania dla botow ponad gorna krawedzia ARENA_4.
// =========================================================================

import assert from 'node:assert/strict';

globalThis.window = globalThis;
globalThis.innerWidth = 844;
globalThis.innerHeight = 390;
globalThis.devicePixelRatio = 1;
globalThis.location = { search: '', hostname: 'localhost', pathname: '/' };
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {} });
globalThis.isTouchDevice = false;
globalThis.GAME_STATE = { current: 'PLAYING' };
globalThis.gameState = 'PLAYING';
globalThis.leftStick = { active: false, axisX: 0, axisY: 0, power: 0 };
globalThis.rightStick = { active: false, axisX: 0, axisY: 0, power: 0 };
if (!globalThis.navigator) {
  Object.defineProperty(globalThis, 'navigator', {
    value: { maxTouchPoints: 0, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
    configurable: true
  });
}
globalThis.document = {
  createElement: () => ({
    width: 844,
    height: 390,
    getContext: () => ({
      save() {}, restore() {}, clearRect() {}, fillRect() {}, strokeRect() {},
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {},
      scale() {}, translate() {}, rotate() {}, clip() {}, rect() {}, drawImage() {},
      createPattern() { return null; },
      createLinearGradient() { return { addColorStop() {} }; },
      createRadialGradient() { return { addColorStop() {} }; }
    })
  }),
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener() {},
  removeEventListener() {}
};
globalThis.Image = class {
  constructor() {
    this.naturalWidth = 512;
    this.naturalHeight = 512;
    this.width = 512;
    this.height = 512;
    this.complete = true;
    this.src = '';
  }
};

const { setTouchDevice } = await import('../js/config.js');
await import('../js/world.js');
const { switchArena } = await import('../js/obstacles.js');
const { setActiveArenaId } = await import('../js/world/state.js');
const { setActiveArena } = await import('../js/arenas/index.js');
const {
  ARENA_4_WORLD_W,
  ARENA_4_WORLD_H,
  ARENA_4_ABYSS_DEATH_Y,
  ARENA_4_TOP_EXIT_Y,
  ARENA_4_TOP_SOFT_BAND_Y,
  ARENA_4_TOP_SAFETY_Y,
  isArena4Id,
  isAboveArena4TopEdge
} = await import('../js/arenas/arena4/layout.js');
const { resetArena4, updateArena4 } = await import('../js/arenas/arena4/state.js');
const { drawArena4Background } = await import('../js/arenas/arena4/renderer.js');
const { computeTopEdgeArrowLayout, drawArena4TopEdgeArrows } = await import('../js/arenas/arena4/topEdgeHud.js');
const {
  camera,
  setCameraArenaId,
  setCameraCanvas,
  updateCanvasDimensionsCache,
  isMobileDevice,
  getArenaCameraProfile,
  computeEffectiveCameraBounds,
  drawArenaOverscrollMaskAndFrame
} = await import('../js/camera.js');
const { updatePlayer, createPlayerInstance } = await import('../js/player.js');
const { shootWeapon, executeMeleeAttack } = await import('../js/weapons.js');
const { WEAPONS } = await import('../js/weapons/transform.js');
const { throwTacticalGrenade, prepareGrenadeThrow, releaseGrenadeThrow, prepareTomahawkThrow, releaseTomahawkThrow } = await import('../js/player/actions.js');
const { spawnRpgRocket } = await import('../js/weapons/rocket.js');
const { spawnFlamethrowerStream } = await import('../js/weapons/flamethrower/stream.js');
const { updateBotAimAndFire } = await import('../js/botTargeting.js');
const { tryBotGrenadeThrow, updateBotJetpackFlight } = await import('../js/botCombat.js');

let passed = 0;
function test(name, fn) {
  fn();
  console.log(`[PASS] ${name}`);
  passed++;
}

function makeMockCanvas(w, h) {
  return {
    width: w,
    height: h,
    clientWidth: w,
    clientHeight: h,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h })
  };
}

function makeSpyCtx(w, h) {
  const fills = [];
  const strokes = [];
  const polys = [];
  let curPath = [];
  let nanCount = 0;
  let maxShadowBlur = 0;
  let gradientCalls = 0;
  let filterUsed = false;
  let _sb = 0;
  let _flt = 'none';
  const chk = (vals) => {
    for (const v of vals) {
      if (typeof v === 'number' && !Number.isFinite(v)) nanCount++;
    }
  };
  const ctx = {
    canvas: makeMockCanvas(w, h),
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineJoin: 'miter',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    get shadowBlur() { return _sb; },
    set shadowBlur(v) { _sb = v; if (v > maxShadowBlur) maxShadowBlur = v; },
    get filter() { return _flt; },
    set filter(v) { _flt = v; if (v && v !== 'none') filterUsed = true; },
    save() {}, restore() {},
    translate(...a) { chk(a); }, rotate(...a) { chk(a); }, scale(...a) { chk(a); },
    setTransform(...a) { chk(a); },
    beginPath() { curPath = []; },
    closePath() {},
    moveTo(x, y) { chk([x, y]); curPath.push([x, y]); },
    lineTo(x, y) { chk([x, y]); curPath.push([x, y]); },
    arc(...a) { chk(a); },
    fill() { if (curPath.length > 0) polys.push({ pts: curPath.slice(), style: ctx.fillStyle }); },
    stroke() { strokes.push({ pts: curPath.slice(), style: ctx.strokeStyle, lw: ctx.lineWidth }); },
    fillRect(x, y, rw, rh) { chk([x, y, rw, rh]); fills.push({ x, y, w: rw, h: rh, style: ctx.fillStyle }); },
    strokeRect(...a) { chk(a); },
    fillText(_t, ...a) { chk(a); },
    drawImage(_i, ...a) { chk(a); },
    font: '10px monospace',
    textAlign: 'left',
    textBaseline: 'top',
    createLinearGradient() { gradientCalls++; return { addColorStop() {} }; },
    createRadialGradient() { gradientCalls++; return { addColorStop() {} }; }
  };
  return {
    ctx,
    fills,
    strokes,
    polys,
    stats: () => ({ nanCount, maxShadowBlur, gradientCalls, filterUsed })
  };
}

function setMode(w, h, touch) {
  globalThis.innerWidth = w;
  globalThis.innerHeight = h;
  globalThis.isTouchDevice = touch;
  setTouchDevice(touch);
  globalThis.location.search = touch ? '?mobile=1' : '';
  Object.defineProperty(globalThis, 'navigator', {
    value: {
      maxTouchPoints: touch ? 5 : 0,
      userAgent: touch
        ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'
        : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
    },
    configurable: true
  });
  setCameraCanvas(makeMockCanvas(w, h));
  isMobileDevice(true);
  updateCanvasDimensionsCache();
}

test('1. Mobile ARENA_4 removes side/bottom overscroll margins & abyss warning line; PC & ARENA_1..3 remain 100% untouched', () => {
  resetArena4();

  // A. Mobile ARENA_4: camera bounds strictly locked to world (no overscroll padding)
  setMode(844, 390, true);
  setCameraArenaId('ARENA_4');
  const a4Profile = getArenaCameraProfile('ARENA_4');
  const a4MobBounds = computeEffectiveCameraBounds(a4Profile, 844, 390, 844 / 0.44, 390 / 0.44, 0.44, 2225, 1200, null, true);
  assert.equal(a4MobBounds.minCamX, 0, 'Mobile ARENA_4 minCamX must be 0 (no left overscroll margin)');
  assert.ok(Math.abs(a4MobBounds.maxCamX - (ARENA_4_WORLD_W - 844 / 0.44)) < 1e-3, 'Mobile ARENA_4 maxCamX must match right edge (no right overscroll margin)');
  assert.ok(Math.abs(a4MobBounds.maxCamY - (ARENA_4_WORLD_H - 390 / 0.44)) < 1e-3, 'Mobile ARENA_4 maxCamY must match bottom edge (no bottom overscroll margin)');

  // Bottom red abyss strip & line MUST NOT be drawn on mobile ARENA_4 (both close & panorama zoom)
  for (const zoom of [0.44, 0.122]) {
    const mobSpy = makeSpyCtx(844, 390);
    drawArena4Background(mobSpy.ctx, { x: 1000, y: 3400, zoom, viewWidth: 844 / zoom, viewHeight: 390 / zoom });
    const hasAbyssFill = mobSpy.fills.some((f) => f.style === 'rgba(239, 68, 68, 0.08)');
    const hasAbyssLine = mobSpy.strokes.some((s) => s.style === 'rgba(239, 68, 68, 0.45)');
    const hasFullCosmos = mobSpy.fills.some((f) => f.x <= 0 && f.y <= 0 && f.w >= 844 && f.h >= 390);
    assert.equal(hasAbyssFill, false, `Mobile ARENA_4 zoom=${zoom}: abyss red band must be hidden`);
    assert.equal(hasAbyssLine, false, `Mobile ARENA_4 zoom=${zoom}: abyss red line must be hidden`);
    assert.equal(hasFullCosmos, true, `Mobile ARENA_4 zoom=${zoom}: cosmos must fill 100% of viewport`);
    const st = mobSpy.stats();
    assert.equal(st.maxShadowBlur, 0);
    assert.equal(st.gradientCalls, 0);
    assert.equal(st.filterUsed, false);
    assert.equal(st.nanCount, 0);
  }

  // B. Desktop ARENA_4: red abyss warning strip & line MUST remain intact
  setMode(1280, 720, false);
  const pcSpy = makeSpyCtx(1280, 720);
  drawArena4Background(pcSpy.ctx, { x: 1000, y: 3400, zoom: 0.55, viewWidth: 1280 / 0.55, viewHeight: 720 / 0.55 });
  assert.equal(pcSpy.fills.some((f) => f.style === 'rgba(239, 68, 68, 0.08)'), true, 'Desktop ARENA_4 must keep abyss red band');
  assert.equal(pcSpy.strokes.some((s) => s.style === 'rgba(239, 68, 68, 0.45)'), true, 'Desktop ARENA_4 must keep abyss red line');

  // C. ARENA_1..3 on mobile: overscroll padding AND black side/bottom bars MUST remain 100% untouched
  setMode(844, 390, true);
  for (const aId of ['ARENA_1', 'ARENA_2', 'ARENA_3']) {
    setCameraArenaId(aId);
    const prof = getArenaCameraProfile(aId);
    const mobB = computeEffectiveCameraBounds(prof, 844, 390, 844 / 0.45, 390 / 0.45, 0.45, 1200, 1200, null, true);
    assert.ok(mobB.minCamX < prof.minX - 50, `${aId}: mobile overscrollLeft must remain intact`);
    assert.ok(mobB.maxCamX > (prof.maxX - 844 / 0.45) + 50, `${aId}: mobile overscrollRight must remain intact`);
    assert.ok(mobB.maxCamY > Math.max(prof.minY, prof.maxY - 390 / 0.45) + 50, `${aId}: mobile overscrollBottom must remain intact`);

    const maskSpy = makeSpyCtx(844, 390);
    drawArenaOverscrollMaskAndFrame(maskSpy.ctx, { x: -200, y: 100, zoom: 0.45, viewWidth: 844 / 0.45, viewHeight: 390 / 0.45 }, aId);
    assert.ok(maskSpy.fills.some((f) => f.style === '#000000'), `${aId}: mobile black overscroll mask must remain intact`);
  }
});

test('2. Abyss death at ARENA_4_ABYSS_DEATH_Y still kills immediately on both mobile and desktop', () => {
  for (const touch of [true, false]) {
    setMode(touch ? 844 : 1280, touch ? 390 : 720, touch);
    resetArena4();
    const p = { x: 2400, y: ARENA_4_ABYSS_DEATH_Y - 10, w: 24, h: 70, hp: 100, isDead: false, isBot: false, vx: 0, vy: 5 };
    updateArena4(1 / 60, [p]);
    assert.equal(p.isDead, true, `touch=${touch}: combatant falling below ARENA_4_ABYSS_DEATH_Y must die immediately`);
    assert.equal(p.hp, 0);
  }
});

test('3. Physical flight above Arena 4 top edge (y < 0) with soft damping and high safety ceiling (no -Infinity / NaN)', () => {
  switchArena('ARENA_4');
  setActiveArenaId('ARENA_4');
  setActiveArena('arena-4');
  setCameraArenaId('ARENA_4');
  globalThis.activeArenaId = 'ARENA_4';
  const keys = { left: false, right: false, up: false, down: false, crouch: false, space: false };

  // Start near y=10 moving upward -> must pass cleanly above y=0 (no clamp at 0 or 30!)
  const p = createPlayerInstance({ x: 1400, y: 10 });
  p.vy = -8;
  p.onGround = false;
  p.isJumping = true;
  p.isDead = false;
  for (let f = 0; f < 3; f++) {
    updatePlayer(keys, null, ARENA_4_ABYSS_DEATH_Y, null, null, p, []);
  }
  assert.ok(p.y < ARENA_4_TOP_EXIT_Y, `Player on ARENA_4 must physically fly above y=0 (got y=${p.y})`);

  // Soft damping in [-360..-540] band
  p.y = ARENA_4_TOP_SOFT_BAND_Y - 100;
  p.vy = -25;
  updatePlayer(keys, null, ARENA_4_ABYSS_DEATH_Y, null, null, p, []);
  assert.ok(p.vy > -10, `Vertical upward speed must soften in safety band (got vy=${p.vy})`);
  assert.ok(Number.isFinite(p.y) && Number.isFinite(p.vy));

  // Hard safety ceiling prevents flying to -Infinity
  p.y = ARENA_4_TOP_SAFETY_Y - 200;
  p.vy = -50;
  updatePlayer(keys, null, ARENA_4_ABYSS_DEATH_Y, null, null, p, []);
  assert.equal(p.y, ARENA_4_TOP_SAFETY_Y, `Safety ceiling must clamp at ${ARENA_4_TOP_SAFETY_Y}`);
  assert.equal(p.vy, 0);

  // Camera stays grounded at y=0 (does NOT drag the whole arena down into black space)
  assert.equal(getArenaCameraProfile('ARENA_4').getMinCamY(), 0, 'ARENA_4 camera minY must stay at 0 so character flies above top edge');
  assert.ok(isArena4Id('ARENA_4') && isArena4Id('arena-4') && !isArena4Id('ARENA_3'));
});

test('4. Top-edge HUD directional arrow tracks off-screen actors above top edge (0 shadowBlur, 0 gradients, 0 NaN) and vanishes on return', () => {
  const localP = { x: 1500, y: -120, w: 24, h: 70, team: 'CYAN', isDead: false };
  const enemy = { x: 100, y: -90, w: 24, h: 70, team: 'ORANGE', isDead: false };
  const inside = { x: 1800, y: 80, w: 24, h: 70, team: 'ORANGE', isDead: false };

  const layout = {};
  computeTopEdgeArrowLayout(localP, 844, 1000, 0, 0.44, true, layout);
  assert.equal(layout.visible, true, 'Arrow must be visible when local player is above cam.y');
  const expectedX = ((localP.x + 12) - 1000) * 0.44;
  assert.ok(Math.abs(layout.screenX - expectedX) < 0.01, `Arrow screenX must match actor X (got ${layout.screenX}, expected ${expectedX})`);

  // Actor at screen center should shift arrow below central top score bar
  const centerActor = { x: 1000 + (422 / 0.44) - 12, y: -50, w: 24, h: 70, isDead: false };
  computeTopEdgeArrowLayout(centerActor, 844, 1000, 0, 0.44, true, layout);
  assert.equal(layout.avoidingTopBar, true, 'Arrow centered over scoreboard must shift below top bar');
  assert.ok(layout.tipY >= 36, `tipY=${layout.tipY} must clear mobile top scoreboard`);

  // Returning below top edge immediately hides arrow
  computeTopEdgeArrowLayout(inside, 844, 1000, 0, 0.44, true, layout);
  assert.equal(layout.visible, false, 'Arrow must immediately hide once actor returns below cam.y');

  // Render pass audit
  const spy = makeSpyCtx(844, 390);
  const drawn = drawArena4TopEdgeArrows(spy.ctx, 844, 390, 1000, 0, 0.44, [localP, enemy, inside], localP, true);
  assert.equal(drawn, 2, 'Exactly 2 off-screen actors (localP + enemy) should render arrows');
  const st = spy.stats();
  assert.equal(st.maxShadowBlur, 0, 'Arrow HUD must use 0 shadowBlur');
  assert.equal(st.gradientCalls, 0, 'Arrow HUD must use 0 gradients');
  assert.equal(st.filterUsed, false, 'Arrow HUD must use 0 ctx.filter');
  assert.equal(st.nanCount, 0, 'Arrow HUD must produce 0 NaN');

  // Returning local player below top edge removes its arrow
  localP.y = 20;
  const spy2 = makeSpyCtx(844, 390);
  const drawnAfter = drawArena4TopEdgeArrows(spy2.ctx, 844, 390, 1000, 0, 0.44, [localP, enemy, inside], localP, true);
  assert.equal(drawnAfter, 1, 'After local player descends below top edge, only enemy arrow remains');
});

test('5. Fair play: bots above Arena 4 top edge CANNOT shoot, throw, melee, rocket, or flame; resume immediately below y=0', () => {
  switchArena('ARENA_4');
  setActiveArenaId('ARENA_4');
  setActiveArena('arena-4');
  globalThis.activeArenaId = 'ARENA_4';

  const bot = createPlayerInstance({ x: 1500, y: -40 });
  bot.isBot = true;
  bot.isDead = false;
  bot.currentWeapon = WEAPONS.AK47;
  bot.shootCooldown = 0;
  bot.grenadeCooldown = 0;
  bot.onGround = false;

  const target = createPlayerInstance({ x: 1500, y: 180 });
  target.isDead = false;

  assert.equal(isAboveArena4TopEdge(bot, 'ARENA_4'), true, 'Helper must detect bot above y=0 on ARENA_4');
  assert.equal(isAboveArena4TopEdge(bot, 'ARENA_2'), false, 'Helper must be false on ARENA_2');

  // Direct weapon / throw / rocket / flame / melee hard guards for bot above top edge
  assert.equal(shootWeapon(bot, WEAPONS.AK47), false, 'Bot above top edge must NOT fire AK47');
  assert.equal(executeMeleeAttack(bot, WEAPONS.KNIFE || { id: 'KNIFE', isMelee: true }), false, 'Bot above top edge must NOT melee');
  assert.equal(throwTacticalGrenade(bot, 1500, 200, 1.0), false, 'Bot above top edge must NOT throw grenade');
  assert.equal(prepareGrenadeThrow(bot, 1500, 200, 1.0), false, 'Bot above top edge must NOT windup grenade');
  assert.equal(prepareTomahawkThrow(bot, 1500, 200, 1.0), false, 'Bot above top edge must NOT windup tomahawk');
  bot.throwAnim = { active: true, aiming: true, throwType: 'GRENADE', targetX: 1500, targetY: 200, power: 1.0 };
  assert.equal(releaseGrenadeThrow(bot, 1500, 200, 1.0), false, 'Bot above top edge must NOT release grenade');
  assert.equal(bot.throwAnim.active, false, 'Aborted grenade release must deactivate throwAnim');
  bot.throwAnim = { active: true, aiming: true, throwType: 'TOMAHAWK', targetX: 1500, targetY: 200, power: 1.0 };
  assert.equal(releaseTomahawkThrow(bot, 1500, 200, 1.0), false, 'Bot above top edge must NOT release tomahawk');
  assert.equal(spawnRpgRocket(bot, 1500, -20, Math.PI * 0.5, WEAPONS.RPG7), null, 'Bot above top edge must NOT spawn RPG rocket');
  assert.doesNotThrow(() => spawnFlamethrowerStream(bot, 1500, -20, Math.PI * 0.5, WEAPONS.FLAMETHROWER));

  // AI decision layer: updateBotAimAndFire & tryBotGrenadeThrow MUST NOT trigger shot
  let shotsFired = 0;
  let grenadesThrown = 0;
  const mockAimDeps = { shootWeapon: () => { shotsFired++; } };
  const mockGrenDeps = { throwTacticalGrenade: () => { grenadesThrown++; } };
  const aimCtx = {
    botCenterX: 1512, botCenterY: -5, distToEnemy: 220,
    diffCfg: { level: 3, aimFocusRate: 1, shotHesitation: 0, akBurstShots: 3, akBurstPause: 10 },
    canEngageTarget: true, brain: { hasLos: true }, arenaId: 'ARENA_4', groundY: ARENA_4_ABYSS_DEATH_Y
  };
  bot.aimAngle = Math.PI * 0.5;
  updateBotAimAndFire(bot, target, aimCtx, mockAimDeps);
  assert.equal(shotsFired, 0, 'AI updateBotAimAndFire must fire 0 shots while bot is above top edge');
  assert.equal(bot.isShooting, false);

  const grenCtx = { canEngageTarget: true, distToEnemy: 220, diffCfg: { grenadeChance: 1, grenadeCooldown: 60 }, brain: { hasLos: true }, currentArenaId: 'ARENA_4', groundY: ARENA_4_ABYSS_DEATH_Y, rng: () => 0 };
  assert.equal(tryBotGrenadeThrow(bot, target, grenCtx, mockGrenDeps), false);
  assert.equal(grenadesThrown, 0, 'AI tryBotGrenadeThrow must throw 0 grenades while bot is above top edge');

  // AI jetpack layer: cuts upward thrust immediately when bot is above top edge
  const bKeys = { up: true, left: false, right: false, down: false };
  bot.isJetpacking = true;
  updateBotJetpackFlight(bot, target, bKeys, { isEnforcer: false, isRaptor: true, isAirborne: true, currentArenaId: 'ARENA_4', botCenterX: 1512, targetY: -300, brain: {} }, { shouldBotJetpackAssistStep: () => true, getSafeSurfaceBelow: () => 400, getJetpackNozzlePos: () => ({ x: 0, y: 0, angle: 0 }), spawnJetpackSparks: () => {} });
  assert.equal(bKeys.up, false, 'Bot above top edge must cut upward jetpack thrust');
  assert.equal(bot.isJetpacking, false);

  // Immediately upon returning below y = 0, bot can shoot again normally!
  bot.y = 10;
  bot.shootCooldown = 0;
  bot.burstPauseTimer = 0;
  bot.burstShotsRemaining = 0;
  aimCtx.botCenterY = bot.y + 35;
  aimCtx.brain.aimInitialized = true;
  aimCtx.brain.aimAngle = Math.PI * 0.5;
  bot.aimAngle = Math.PI * 0.5;
  assert.equal(isAboveArena4TopEdge(bot, 'ARENA_4'), false);
  updateBotAimAndFire(bot, target, aimCtx, mockAimDeps);
  assert.ok(shotsFired >= 1, 'Bot must immediately regain firing capability upon returning below y=0');
  assert.equal(shootWeapon(bot, WEAPONS.AK47), true, 'shootWeapon must allow bot to fire immediately after returning below y=0');
});

console.log(`\nALL ARENA 4 BOUNDS & TOP-EDGE TESTS PASSED (${passed}/${passed}).`);
