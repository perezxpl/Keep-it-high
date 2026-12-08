// =========================================================================
// TEST-KINETIC-GORE.JS - KINETYKA ZIEMIA VS POWIETRZE, WYBUCHY I LIMITY PULI
// Weryfikuje:
// 1. Rakieta vs cel NA ZIEMI (podbicie w gore vy < -4, mocniejszy impuls niz pistolet)
// 2. Rakieta vs cel W LOCIE (nad celem -> w dol + dziedziczenie pedu; z lewej -> mocno w prawo)
// 3. Granat (odrzut zywego celu na ziemi/w powietrzu + fala + odlamki + pelny rygor GPU)
// 4. Snajperka/strzelba (kierunkowy stozek wylotowy zgodny z kierunkiem lotu pocisku)
// 5. Twarde limity puli pod mobile (FIFO)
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

const { CONFIG } = await import('../js/config.js');
const { camera } = await import('../js/camera.js');
const {
  MAX_BLOOD_PARTICLES,
  MAX_BODY_GIBS,
  MAX_HEAD_GIBS,
  bloodParticles,
  bodyGibs,
  headGibs,
  clearGore,
  spawnKineticGoreBurst,
  spawnBloodSpurt
} = await import('../js/world/gore.js');
const { detonateGrenadeExplosion } = await import('../js/projectiles/explosion.js');
const { explosionEffects } = await import('../js/projectiles/state.js');
const { updateExplosionEffects, drawExplosionEffects } = await import('../js/projectiles/effects.js');

CONFIG.GORE_ENABLED = true;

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
    strokes: 0,
    fills: 0
  };
  const ctx = {
    canvas: { width: 1113, height: 513, clientWidth: 1113, clientHeight: 513 },
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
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
    fillRect() { spy.fills++; },
    fill() { spy.fills++; },
    stroke() { spy.strokes++; },
    drawImage() {},
    clip() { spy.clip++; },
    createPattern() { spy.createPattern++; return {}; },
    createLinearGradient() { spy.createLinearGradient++; return { addColorStop() {} }; },
    createRadialGradient() { spy.createRadialGradient++; return { addColorStop() {} }; }
  };
  return { ctx, spy };
}

console.log('--- TEST 1: Rakieta vs cel NA ZIEMI (isAirborne=false -> podbicie w gore vy < -4) ---');
clearGore();
spawnKineticGoreBurst(500, 500, {
  weaponType: 'rocket',
  originX: 485,
  originY: 495,
  force: 1.2,
  isAirborne: false,
  isLethal: true
});
assert.ok(bodyGibs.length >= 5, `Rakieta powinna wyrzucic >= 5 szczatkow (jest ${bodyGibs.length})`);
const avgGroundGibVy = bodyGibs.reduce((s, g) => s + g.vy, 0) / bodyGibs.length;
const avgGroundGibSpd = bodyGibs.reduce((s, g) => s + Math.hypot(g.vx, g.vy), 0) / bodyGibs.length;
assert.ok(avgGroundGibVy < -4.0, `Cel NA ZIEMI musi dostac podbicie w gore (avgVy=${avgGroundGibVy.toFixed(2)})`);
assert.ok(bodyGibs.every(g => g.trailTimer > 0), 'Szczatki po rakiecie musza miec trailTimer dla smugi kropli krwi');

// Porownanie z pistoletem / standardowym pociskiem
clearGore();
spawnBloodSpurt(500, 500, 1, 0, 8, 1.0, { weaponType: 'bullet', dirX: 1, dirY: 0, isAirborne: false });
const avgBulletSpd = bloodParticles.reduce((s, p) => s + Math.hypot(p.vx, p.vy), 0) / bloodParticles.length;
assert.ok(avgGroundGibSpd > avgBulletSpd * 1.4, `Rakieta (${avgGroundGibSpd.toFixed(1)}) musi miec wyraznie wieksza predkosc niz pistolet (${avgBulletSpd.toFixed(1)})`);

console.log('--- TEST 2: Rakieta vs cel W LOCIE (nad celem -> w dol + ped; z lewej -> mocno w prawo) ---');
clearGore();
spawnKineticGoreBurst(600, 350, {
  weaponType: 'rocket',
  originX: 600,
  originY: 290, // wybuch NAD lecaca postacia
  force: 1.2,
  isAirborne: true,
  victimVx: 5.0,
  victimVy: 3.0,
  isLethal: true
});
const avgDownVy = bodyGibs.reduce((s, g) => s + g.vy, 0) / bodyGibs.length;
const avgInheritedVx = bodyGibs.reduce((s, g) => s + g.vx, 0) / bodyGibs.length;
assert.ok(avgDownVy > 6.0, `Wybuch NAD lecaca postacia musi ciskac szczatki W DOL (avgVy=${avgDownVy.toFixed(2)})`);
assert.ok(avgInheritedVx > 0.5, `Szczatki w locie musza dziedziczyc ped ofiary vx=+5 (avgVx=${avgInheritedVx.toFixed(2)})`);

clearGore();
spawnKineticGoreBurst(600, 350, {
  weaponType: 'rocket',
  originX: 540,
  originY: 350, // wybuch Z LEWEJ strony lecacej postaci
  force: 1.2,
  isAirborne: true,
  victimVx: 2.0,
  victimVy: 0,
  isLethal: true
});
const avgRightVx = bodyGibs.reduce((s, g) => s + g.vx, 0) / bodyGibs.length;
assert.ok(avgRightVx > 6.0, `Wybuch Z LEWEJ strony musi ciskac szczatkami mocno W PRAWO (avgVx=${avgRightVx.toFixed(2)})`);

console.log('--- TEST 3: Granat (odrzut zywego celu na ziemi/w powietrzu + fala + odlamki + rygor GPU) ---');
clearGore();
explosionEffects.length = 0;
const groundedTarget = { id: 'g1', x: 540, y: 430, w: 26, h: 70, vx: 0, vy: 0, hp: 100, isDead: false, onGround: true, facing: 1 };
const airTarget = { id: 'a1', x: 488, y: 360, w: 26, h: 70, vx: 0, vy: 0, hp: 100, isDead: false, onGround: false, facing: 1 };
detonateGrenadeExplosion(500, 320, 220, null, 500, [], [], [groundedTarget, airTarget], null, 'GRENADE');
assert.ok(groundedTarget.vx > 2.0 && groundedTarget.vy < -2.0, `Granat musi odrzucic cel na ziemi w bok i w gore (vx=${groundedTarget.vx.toFixed(2)}, vy=${groundedTarget.vy.toFixed(2)})`);
assert.ok(airTarget.vy > 3.0, `Granat nad celem w powietrzu musi odrzucic go W DOL (vy=${airTarget.vy.toFixed(2)})`);
assert.ok(explosionEffects.length >= 1, 'Granat musi wygenerowac efekt wybuchu');
const ef = explosionEffects[explosionEffects.length - 1];
assert.ok(Array.isArray(ef.shrapnel) && ef.shrapnel.length >= 10, `Granat musi miec >= 10 odlamkow (ma ${ef.shrapnel?.length})`);
assert.ok(ef.shockwaveFrames > 0, 'Granat musi miec aktywny pierscien fali uderzeniowej');

camera.x = 100;
camera.y = 100;
camera.zoom = 1.0;
camera.viewWidth = 1113;
camera.viewHeight = 513;
updateExplosionEffects();
const gpuSpy = makeGpuSpyCtx();
drawExplosionEffects(gpuSpy.ctx);
assert.strictEqual(gpuSpy.spy.save, gpuSpy.spy.restore, `Niezbalansowane save/restore: ${gpuSpy.spy.save} vs ${gpuSpy.spy.restore}`);
assert.strictEqual(gpuSpy.spy.clip, 0, 'Zakaz ctx.clip() w drawExplosionEffects');
assert.strictEqual(gpuSpy.spy.createPattern, 0, 'Zakaz ctx.createPattern()');
assert.strictEqual(gpuSpy.spy.createLinearGradient, 0, 'Zakaz ctx.createLinearGradient()');
assert.strictEqual(gpuSpy.spy.createRadialGradient, 0, 'Zakaz ctx.createRadialGradient()');
assert.strictEqual(gpuSpy.spy.shadowBlurWrites, 0, 'Zakaz shadowBlur');
assert.strictEqual(gpuSpy.spy.filterWrites, 0, 'Zakaz filter');
assert.strictEqual(gpuSpy.spy.gcoChanges, 0, 'Zakaz zmian globalCompositeOperation');
assert.ok(gpuSpy.spy.strokes >= 2, 'Pierscien fali uderzeniowej i odlamki musza zostac narysowane');

console.log('--- TEST 4: Snajperka / strzelba (kierunkowy stozek wylotowy w prawo) ---');
clearGore();
spawnBloodSpurt(500, 400, 78, 0, 14, 1.85, { weaponType: 'sniper', dirX: 78, dirY: 0, isAirborne: true });
const sniperAvgVx = bloodParticles.reduce((s, p) => s + p.vx, 0) / bloodParticles.length;
assert.ok(sniperAvgVx > 5.0 && bloodParticles.every(p => p.vx > 0), `Strzal SNIPER w prawo musi generowac ciasny stozek wylotowy w prawo (avgVx=${sniperAvgVx.toFixed(2)})`);

clearGore();
spawnBloodSpurt(500, 400, 32, 0, 14, 1.5, { weaponType: 'shotgun', dirX: 32, dirY: 0, isAirborne: true });
const shotgunAvgVx = bloodParticles.reduce((s, p) => s + p.vx, 0) / bloodParticles.length;
assert.ok(shotgunAvgVx > 3.5, `Strzal SHOTGUN w prawo musi generowac rozbryzg w prawo (avgVx=${shotgunAvgVx.toFixed(2)})`);

console.log('--- TEST 5: Twarde limity puli pod mobile (FIFO po serii wybuchow) ---');
clearGore();
for (let i = 0; i < 12; i++) {
  spawnKineticGoreBurst(500 + i * 10, 400, {
    weaponType: 'rocket',
    originX: 480,
    originY: 400,
    force: 1.5,
    isAirborne: i % 2 === 0,
    isLethal: true
  });
}
assert.ok(bloodParticles.length <= MAX_BLOOD_PARTICLES, `bloodParticles (${bloodParticles.length}) > MAX (${MAX_BLOOD_PARTICLES})`);
assert.ok(bodyGibs.length <= MAX_BODY_GIBS, `bodyGibs (${bodyGibs.length}) > MAX (${MAX_BODY_GIBS})`);
assert.ok(headGibs.length <= MAX_HEAD_GIBS, `headGibs (${headGibs.length}) > MAX (${MAX_HEAD_GIBS})`);
clearGore();
explosionEffects.length = 0;

console.log('[OK] test-kinetic-gore: kinetyka ziemia vs powietrze, gradacja broni, wybuch granatu/rakiety, limity FIFO i rygor GPU zaliczone.');
