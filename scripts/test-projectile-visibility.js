// =========================================================================
// TEST-PROJECTILE-VISIBILITY.JS - KONTRAST POCISKOW NA JASNYM TLE ARENA_1
// Weryfikuje 3-warstwowy render z ciemna obwodka, kompensacje zoomu (0.65)
// oraz pelny rygor mobilnego GPU (0 clip/pattern/gradient/blur/composite, save===restore).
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
const { bullets } = await import('../js/weapons/transform.js');
const { drawBullets } = await import('../js/weapons/bulletRenderer.js');
const { RpgRocket } = await import('../js/weapons/rocket.js');
const { AeroSuperGrenade } = await import('../js/projectiles/grenade.js');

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
    strokes: [],
    fills: []
  };
  const ctx = {
    canvas: { width: 1113, height: 513, clientWidth: 1113, clientHeight: 513 },
    strokeStyle: '#000',
    fillStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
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
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    ellipse() {},
    rect() {},
    roundRect() {},
    fillRect() { spy.fills.push({ style: this.fillStyle }); },
    fill() { spy.fills.push({ style: this.fillStyle }); },
    stroke() { spy.strokes.push({ style: this.strokeStyle, width: this.lineWidth }); },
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

// Konfiguracja oddalonej kamery ARENA_1 (zoom = 0.65 na telefonie)
camera.x = 500;
camera.y = 300;
camera.zoom = 0.65;
camera.viewWidth = 1712;
camera.viewHeight = 789;

console.log('--- TEST 1: Pociski broni palnej (AK47, SNIPER, SHOTGUN) przy zoom=0.65 ---');
bullets.length = 0;
bullets.push(
  { x: 900, y: 600, vx: 26, vy: 2, weaponId: 'AK47' },
  { x: 1050, y: 580, vx: 38, vy: -3, weaponId: 'SNIPER', isSniper: true },
  { x: 1200, y: 620, vx: 20, vy: 4, weaponId: 'SHOTGUN' }
);
const bulletSpy = makeGpuSpyCtx();
drawBullets(bulletSpy.ctx);
assertStrictMobileGpu('drawBullets', bulletSpy.spy);
assert.strictEqual(bulletSpy.spy.strokes.length, 9, '3 pociski x 3 warstwy smugacza = 9 wywolan stroke()');

// Kazdy z 3 pociskow musi zaczynac sie od ciemnej obwodki kontrastowej i kompensowanej szerokosci
for (let i = 0; i < 3; i++) {
  const casing = bulletSpy.spy.strokes[i * 3];
  const body = bulletSpy.spy.strokes[i * 3 + 1];
  const core = bulletSpy.spy.strokes[i * 3 + 2];
  assert.ok(String(casing.style).includes('15, 18, 26'), `Pocisk #${i}: pierwsza warstwa musi byc ciemna obwodka kontrastowa (jest ${casing.style})`);
  assert.ok(casing.width > body.width + 2.5, `Pocisk #${i}: obwodka (${casing.width.toFixed(2)}) musi byc wyraznie szersza od korpusu (${body.width.toFixed(2)})`);
  assert.ok(body.width >= 2.8, `Pocisk #${i}: kompensacja zoom=0.65 musi utrzymac czytelna szerokosc korpusu >= 2.8 px (jest ${body.width.toFixed(2)})`);
  assert.ok(core.width >= 1.2, `Pocisk #${i}: jasny rdzen musi miec szerokosc >= 1.2 px (jest ${core.width.toFixed(2)})`);
}
bullets.length = 0;

console.log('--- TEST 2: Rakieta RPG-7 (brak gradientu w klatce, ciemna obwodka i dym) ---');
const rocket = new RpgRocket(null, 1000, 600, 0.15, { damage: 95 });
const rocketSpy = makeGpuSpyCtx();
rocket.draw(rocketSpy.ctx);
assertStrictMobileGpu('RpgRocket.draw', rocketSpy.spy);
assert.ok(
  rocketSpy.spy.strokes.some(s => String(s.style).includes('15, 18, 26') && s.width >= 2.4),
  'Rakieta RPG-7 musi miec ciemna obwodke kontrastowa sylwetki'
);

console.log('--- TEST 3: Granat AeroSuperGrenade (ciemna obwodka i kontrastowa dioda) ---');
const grenade = new AeroSuperGrenade(null, 1100, 600, 1.0, 1000, 600);
const grenadeSpy = makeGpuSpyCtx();
grenade.draw(grenadeSpy.ctx);
assertStrictMobileGpu('AeroSuperGrenade.draw', grenadeSpy.spy);
assert.ok(
  grenadeSpy.spy.strokes.some(s => String(s.style).includes('15, 18, 26') && s.width >= 2.4),
  'Granat musi miec ciemna obwodke kontrastowa czytelna na jasnym tle'
);

console.log('[OK] test-projectile-visibility: 3-warstwowy kontrast, kompensacja zoom=0.65 i pelny rygor mobilnego GPU zaliczone.');
