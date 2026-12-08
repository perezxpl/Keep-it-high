// =========================================================================
// TEST-PROJECTILE-VISIBILITY.JS - SMUKLE IGLY PREDKOSCI, ANTI-TUNNELING I GPU
// Weryfikuje 4-punktowy wielokat igly (bez grubych linii >= 5 px i lineCap='round'),
// ciagly anti-tunneling przy nowej predkosci SNIPER (78 px/klatke) oraz rygor GPU.
// =========================================================================

import assert from 'assert';

if (typeof globalThis.window === 'undefined') {
  globalThis.window = {
    innerWidth: 1113,
    innerHeight: 513,
    devicePixelRatio: 1,
    location: { search: '' },
    addEventListener: () => {},
    removeEventListener: () => {}
  };
}
if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    getElementById: () => null,
    querySelector: () => null,
    createElement: () => ({ width: 0, height: 0, getContext: () => null }),
    addEventListener: () => {}
  };
}
if (typeof globalThis.performance === 'undefined') {
  globalThis.performance = { now: () => Date.now() };
}
if (typeof globalThis.Image === 'undefined') {
  globalThis.Image = class { constructor() { this.complete = false; this.naturalWidth = 0; this.naturalHeight = 0; } };
}

const { camera } = await import('../js/camera.js');
const { WEAPONS, bullets } = await import('../js/weapons/transform.js');
const { drawBullets } = await import('../js/weapons/bulletRenderer.js');
const { updateBullets } = await import('../js/weapons.js');
const { RpgRocket } = await import('../js/weapons/rocket.js');
const { AeroSuperGrenade } = await import('../js/projectiles/grenade.js');
const { checkRayObstacleCollision } = await import('../js/obstacles.js');
const { handleArena1BulletHit, resetArena1 } = await import('../js/arenas/arena1/state.js');
const { ARENA_1_COVERS, ARENA_1_MOUNTAINS } = await import('../js/arenas/arena1/layout.js');
const {
  arena1AirshipCombatState,
  resetArena1AirshipCombat,
  computeVtolProjectileKinematics,
  updateArena1AirshipCombat,
  drawArena1AirshipCombatBackdrop,
  drawArena1AirshipCombatWorld
} = await import('../js/arenas/arena1/airshipCombat.js');

function makeGpuSpyCtx() {
  let _shadowBlur = 0;
  let _filter = 'none';
  let _gco = 'source-over';
  const spy = {
    save: 0,
    restore: 0,
    clip: 0,
    createPattern: 0,
    createLinearGradient: 0,
    createRadialGradient: 0,
    shadowBlurWrites: 0,
    filterWrites: 0,
    gcoChanges: 0,
    moveToCount: 0,
    lineToCount: 0,
    closePathCount: 0,
    roundCapUsed: false,
    strokes: [],
    fills: []
  };
  let _lineCap = 'butt';
  const ctx = {
    canvas: { width: 1113, height: 513, clientWidth: 1113, clientHeight: 513 },
    strokeStyle: '#000',
    fillStyle: '#000',
    lineWidth: 1,
    get lineCap() { return _lineCap; },
    set lineCap(v) { _lineCap = v; if (v === 'round') spy.roundCapUsed = true; },
    lineJoin: 'miter',
    globalAlpha: 1,
    get shadowBlur() { return _shadowBlur; },
    set shadowBlur(v) { _shadowBlur = v; if (v !== 0) spy.shadowBlurWrites++; },
    get filter() { return _filter; },
    set filter(v) { _filter = v; if (v && v !== 'none') spy.filterWrites++; },
    get globalCompositeOperation() { return _gco; },
    set globalCompositeOperation(v) { _gco = v; if (v !== 'source-over') spy.gcoChanges++; },
    save() { spy.save++; },
    restore() { spy.restore++; },
    translate() {},
    rotate() {},
    scale() {},
    beginPath() {},
    closePath() { spy.closePathCount++; },
    moveTo() { spy.moveToCount++; },
    lineTo() { spy.lineToCount++; },
    arc() {},
    ellipse() {},
    rect() {},
    roundRect() {},
    fillRect() { spy.fills.push({ style: this.fillStyle }); },
    fill() { spy.fills.push({ style: this.fillStyle }); },
    stroke() { spy.strokes.push({ style: this.strokeStyle, width: this.lineWidth, cap: _lineCap, join: this.lineJoin }); },
    drawImage() {},
    clip() { spy.clip++; },
    createPattern() { spy.createPattern++; return {}; },
    createLinearGradient() { spy.createLinearGradient++; return { addColorStop() {} }; },
    createRadialGradient() { spy.createRadialGradient++; return { addColorStop() {} }; }
  };
  return { ctx, spy };
}

function assertStrictMobileGpu(label, spy) {
  assert.strictEqual(spy.save, spy.restore, `${label}: save (${spy.save}) !== restore (${spy.restore})`);
  assert.strictEqual(spy.clip, 0, `${label}: zakaz ctx.clip()`);
  assert.strictEqual(spy.createPattern, 0, `${label}: zakaz ctx.createPattern()`);
  assert.strictEqual(spy.createLinearGradient, 0, `${label}: zakaz ctx.createLinearGradient()`);
  assert.strictEqual(spy.createRadialGradient, 0, `${label}: zakaz ctx.createRadialGradient()`);
  assert.strictEqual(spy.shadowBlurWrites, 0, `${label}: zakaz shadowBlur`);
  assert.strictEqual(spy.filterWrites, 0, `${label}: zakaz filter`);
  assert.strictEqual(spy.gcoChanges, 0, `${label}: zakaz zmian globalCompositeOperation poza source-over`);
}

camera.x = 500;
camera.y = 300;
camera.zoom = 0.65;
camera.viewWidth = 1712;
camera.viewHeight = 789;

console.log('--- TEST 1: Smukla, szpiczasta igla 4-punktowa (AK47, SNIPER, SHOTGUN) przy zoom=0.65 ---');
bullets.length = 0;
bullets.push(
  { x: 900, y: 600, vx: WEAPONS.AK47.bulletSpeed, vy: 2, weaponId: 'AK47' },
  { x: 1050, y: 580, vx: WEAPONS.SNIPER.bulletSpeed, vy: -3, weaponId: 'SNIPER', isSniper: true },
  { x: 1200, y: 620, vx: WEAPONS.SHOTGUN.bulletSpeed, vy: 4, weaponId: 'SHOTGUN' }
);
const bulletSpy = makeGpuSpyCtx();
drawBullets(bulletSpy.ctx);
assertStrictMobileGpu('drawBullets', bulletSpy.spy);
assert.strictEqual(bulletSpy.spy.roundCapUsed, false, 'Smukle igly NIE moga uzywac lineCap="round" jako korpusu');
assert.ok(bulletSpy.spy.closePathCount >= 6, `Oczekiwano zamknietych wielokatow igly + rdzenia (>= 6), jest ${bulletSpy.spy.closePathCount}`);
assert.ok(bulletSpy.spy.fills.length >= 6, `Oczekiwano wypelnien wielokatow igly (>= 6), jest ${bulletSpy.spy.fills.length}`);
assert.ok(bulletSpy.spy.strokes.length >= 6, `Oczekiwano smug air-wake + cienkich konturow miter (>= 6), jest ${bulletSpy.spy.strokes.length}`);
for (const s of bulletSpy.spy.strokes) {
  assert.ok(s.width <= 2.2, `Kontur/air-wake igly musi byc cienki (<= 2.2 px), wykryto ${s.width} px`);
  assert.ok(s.width < 5.0, `Zakaz grubych linii >= 5 px (wykryto ${s.width} px)`);
}
bullets.length = 0;

console.log('--- TEST 2: Podbite predkosci broni palnej (+45..60%) bez przyspieszania RPG7 ---');
assert.ok(WEAPONS.AK47.bulletSpeed >= 36 && WEAPONS.AK47.bulletSpeed <= 42, `AK47 bulletSpeed=${WEAPONS.AK47.bulletSpeed}`);
assert.ok(WEAPONS.SNIPER.bulletSpeed >= 75 && WEAPONS.SNIPER.bulletSpeed <= 84, `SNIPER bulletSpeed=${WEAPONS.SNIPER.bulletSpeed}`);
assert.ok(WEAPONS.SHOTGUN.bulletSpeed >= 30 && WEAPONS.SHOTGUN.bulletSpeed <= 35, `SHOTGUN bulletSpeed=${WEAPONS.SHOTGUN.bulletSpeed}`);
assert.strictEqual(WEAPONS.RPG7.bulletSpeed, 21, 'RPG7 NIE moze byc przyspieszone');

console.log('--- TEST 3: Anti-tunneling przy nowej predkosci SNIPER (78 px/klatke) vs cienka sciana, postac i glaz A1 ---');
const thinWall = { id: 'thin_wall', x: 1030, y: 520, w: 10, h: 120, solid: true, blocksBullets: true };
const wallHit = checkRayObstacleCollision(990, 580, 990 + WEAPONS.SNIPER.bulletSpeed, 580, 1200, [thinWall], null);
assert.ok(wallHit && wallHit.x >= 1029 && wallHit.x <= 1041, 'Szybki pocisk SNIPER (78 px/f) NIE moze przeleciec przez cienka sciane 10 px');

const dummyTarget = { id: 'target_1', x: 1030, y: 550, w: 26, h: 70, hp: 100, isDead: false, team: 'ORANGE', facing: -1 };
bullets.length = 0;
bullets.push({
  x: 990, y: 580, prevX: 990, prevY: 580,
  vx: WEAPONS.SNIPER.bulletSpeed, vy: 0,
  damage: 90, weaponId: 'SNIPER', isSniper: true,
  gravity: 0.015, drag: 0.998, life: 40, shooter: { id: 'p1', team: 'CYAN' }
});
updateBullets(1200, [], null, [dummyTarget]);
assert.ok(dummyTarget.hp < 100, `Szybki pocisk SNIPER (78 px/f) musi trafic postac szerokosci 26 px bez tunelowania (hp=${dummyTarget.hp})`);
bullets.length = 0;

resetArena1();
const boulder = ARENA_1_COVERS[0];
const hpBefore = boulder.hp;
const hitCover = handleArena1BulletHit({
  prevX: boulder.x - 10,
  prevY: boulder.y + boulder.h * 0.5,
  x: boulder.x + boulder.w + 15,
  y: boulder.y + boulder.h * 0.5,
  vx: WEAPONS.SNIPER.bulletSpeed,
  vy: 0,
  damage: 50
});
assert.strictEqual(hitCover, true, 'handleArena1BulletHit musi wykrywac ciagly odcinek (prevX->x) bez tunelowania przez glaz');
assert.ok(boulder.hp < hpBefore, 'Glaz ARENA_1_COVERS musi otrzymac obrazenia od szybkiego pocisku');
resetArena1();

console.log('--- TEST 4: Rakieta RPG-7 (bilans save/restore) i Granat (rygor GPU + ciemny kontur) ---');
const rocket = new RpgRocket(null, 1000, 600, 0.15, { damage: 95 });
const rocketSpy = makeGpuSpyCtx();
rocket.draw(rocketSpy.ctx);
assert.strictEqual(rocketSpy.spy.save, rocketSpy.spy.restore, 'RpgRocket.draw musi bilansowac save/restore');
assert.strictEqual(rocketSpy.spy.clip + rocketSpy.spy.createPattern + rocketSpy.spy.shadowBlurWrites, 0, 'RpgRocket.draw bez clip/pattern/shadowBlur');

const grenade = new AeroSuperGrenade(null, 1100, 600, 1.0, 1000, 600);
const grenadeSpy = makeGpuSpyCtx();
grenade.draw(grenadeSpy.ctx);
assertStrictMobileGpu('AeroSuperGrenade.draw', grenadeSpy.spy);

console.log('--- TEST 5: Kinematyka pociskow VTOL (#3 DZIALKO) — bliski cel (~160 px) vs daleki (~1100 px) ---');
const vtolNear = computeVtolProjectileKinematics(1000, 600, 1080, 738.56, 0.78); // dist2D ~= 160 px
const vtolFar = computeVtolProjectileKinematics(1000, 600, 1952.6, 1150, 0.78); // dist2D ~= 1100 px
assert.ok(vtolNear.flightDuration <= 0.16, `Bliski strzal VTOL (~160 px) musi byc bardzo szybki (<= 0.16 s), jest ${vtolNear.flightDuration.toFixed(3)} s`);
assert.ok(vtolNear.arcHeight <= 6, `Bliski strzal VTOL (~160 px) musi leciec plasko bez nienaturalnego luku (<= 6 px), jest ${vtolNear.arcHeight.toFixed(1)} px`);
assert.ok(vtolFar.flightDuration > vtolNear.flightDuration * 2.5, `Daleki strzal VTOL (~1100 px) musi leciec wyraznie dluzej niz bliski (${vtolFar.flightDuration.toFixed(3)} s vs ${vtolNear.flightDuration.toFixed(3)} s)`);
assert.ok(vtolFar.flightDuration <= 0.44, `Daleki strzal VTOL (~1100 px) musi byc dynamiczny (<= 0.44 s), jest ${vtolFar.flightDuration.toFixed(3)} s`);
assert.ok(vtolFar.arcHeight >= 18 && vtolFar.arcHeight <= 32, `Daleki strzal VTOL (~1100 px) powinien zachowac subtelny luk 2.5D (18..32 px), jest ${vtolFar.arcHeight.toFixed(1)} px`);
console.log(`VTOL kinematyka: near(~160px)=${Math.round(vtolNear.flightDuration * 1000)}ms (arc=${vtolNear.arcHeight.toFixed(1)}px), far(~1100px)=${Math.round(vtolFar.flightDuration * 1000)}ms (arc=${vtolFar.arcHeight.toFixed(1)}px)`);

console.log('--- TEST 6: Ostra 4-punktowa igla i rygor GPU dla serii VTOL przy zoom=0.65 ---');
resetArena1AirshipCombat();
arena1AirshipCombatState.projectiles.push(
  {
    startX: 1000, startY: 600, startZ: 0.78, endX: 1080, endY: 738,
    arcHeight: vtolNear.arcHeight, flightDuration: vtolNear.flightDuration,
    t: 0.25, x: 1020, y: 635, prevX: 1005, prevY: 610, z: 0.82, scale: 0.62,
    dirX: 0.5, dirY: 0.866, owner: null, ownerTeam: 'CYAN'
  },
  {
    startX: 1000, startY: 600, startZ: 0.78, endX: 1952, endY: 1150,
    arcHeight: vtolFar.arcHeight, flightDuration: vtolFar.flightDuration,
    t: 0.75, x: 1714, y: 985, prevX: 1680, prevY: 965, z: 0.94, scale: 0.92,
    dirX: 0.866, dirY: 0.5, owner: null, ownerTeam: 'CYAN'
  }
);
const vtolBackSpy = makeGpuSpyCtx();
drawArena1AirshipCombatBackdrop(vtolBackSpy.ctx, camera, 1.0);
assertStrictMobileGpu('drawArena1AirshipCombatBackdrop', vtolBackSpy.spy);
assert.strictEqual(vtolBackSpy.spy.roundCapUsed, false, 'Igla VTOL backdrop nie moze uzywac lineCap="round"');
assert.ok(vtolBackSpy.spy.closePathCount >= 2, 'Igla VTOL backdrop musi rysowac 4-punktowy wielokat + rdzen');

const vtolWorldSpy = makeGpuSpyCtx();
drawArena1AirshipCombatWorld(vtolWorldSpy.ctx);
assertStrictMobileGpu('drawArena1AirshipCombatWorld', vtolWorldSpy.spy);
assert.strictEqual(vtolWorldSpy.spy.roundCapUsed, false, 'Igla VTOL foreground nie moze uzywac lineCap="round"');
assert.ok(vtolWorldSpy.spy.closePathCount >= 2, 'Igla VTOL foreground musi rysowac 4-punktowy wielokat + rdzen');
for (const s of [...vtolBackSpy.spy.strokes, ...vtolWorldSpy.spy.strokes]) {
  assert.ok(s.width <= 2.2, `Kontur/air-wake igly VTOL musi byc cienki (<= 2.2 px), wykryto ${s.width} px`);
}

console.log('--- TEST 7: Anti-tunneling szybkiego pocisku VTOL na bliskim dystansie vs skala ARENA_1 ---');
resetArena1AirshipCombat();
const mountain = ARENA_1_MOUNTAINS[0];
const mTop = mountain.surfacePoints[Math.floor(mountain.surfacePoints.length * 0.5)];
const rockStartX = mTop.x;
const rockStartY = mTop.y - 60;
const rockEndX = mTop.x;
const rockEndY = mTop.y + 110; // cel za/w skale w dystansie 170 px
const rockKin = computeVtolProjectileKinematics(rockStartX, rockStartY, rockEndX, rockEndY, 0.78);
const shieldedTarget = { id: 'behind_rock', x: rockEndX - 14, y: rockEndY - 20, w: 28, h: 68, hp: 100, isDead: false, team: 'ORANGE' };
arena1AirshipCombatState.projectiles.push({
  startX: rockStartX, startY: rockStartY, startZ: rockKin.startZ,
  endX: rockEndX, endY: rockEndY,
  arcHeight: rockKin.arcHeight, flightDuration: rockKin.flightDuration,
  t: 0, x: rockStartX, y: rockStartY, prevX: rockStartX, prevY: rockStartY,
  z: rockKin.startZ, scale: 0.46, dirX: 0, dirY: 1,
  owner: { id: 'p1', team: 'CYAN' }, ownerTeam: 'CYAN'
});
for (let f = 0; f < 16; f++) {
  updateArena1AirshipCombat(1 / 60, [shieldedTarget], f / 60);
}
assert.strictEqual(arena1AirshipCombatState.projectiles.length, 0, 'Szybki pocisk VTOL musi zatrzymac sie na poligonie gory ARENA_1');
assert.strictEqual(shieldedTarget.hp, 100, 'Szybki pocisk VTOL nie moze przeleciec przez skale i trafic celu za nia');
resetArena1AirshipCombat();

console.log('[OK] test-projectile-visibility: smukle igly 4-punktowe, predkosci +50%, szybki VTOL z bliska/daleka, anti-tunneling i rygor mobilnego GPU zaliczone.');
