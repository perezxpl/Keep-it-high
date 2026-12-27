// =========================================================================
// TEST-PLAYER-VISUAL-OVERHAUL.JS
// Regression test for the tactical 2D character visual overhaul:
// verifies IDLE, RUN, CROUCH, PRONE, ROLL and JETPACK states across both
// facings (+1 and -1), male/female, solid/camo outfits, headgear, glasses/masks
// and boots on a mock CanvasRenderingContext2D with strict GPU contract:
//   0 exceptions, 0 NaN args, balanced save/restore,
//   0 createLinearGradient, 0 createRadialGradient, 0 shadowBlur > 0, 0 ctx.filter.
// =========================================================================

import assert from 'node:assert/strict';

globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.innerWidth = 1280;
globalThis.innerHeight = 720;
globalThis.devicePixelRatio = 1;
globalThis.document = {
  createElement: () => ({
    getContext: () => ({
      fillStyle: '#000',
      fillRect() {},
      beginPath() {},
      ellipse() {},
      fill() {},
      createPattern() { return {}; }
    }),
    width: 1280,
    height: 720,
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
    this.complete = false;
    this.naturalWidth = 0;
    this.naturalHeight = 0;
    this.src = '';
  }
};
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
if (typeof globalThis.performance === 'undefined') {
  globalThis.performance = { now: () => 1000 };
}

await import('../js/config.js');
await import('../js/world.js');
const { camera } = await import('../js/camera.js');
const { createPlayerInstance } = await import('../js/player/state.js');
const { drawPlayer } = await import('../js/player/renderer.js');
const { WEAPONS } = await import('../js/weapons/transform.js');

function createStrictMockCtx() {
  const counts = {
    save: 0,
    restore: 0,
    linGrad: 0,
    radGrad: 0,
    shadowPos: 0,
    filterUsed: 0,
    nanArgs: 0,
    draws: 0
  };
  const gradObj = { addColorStop() {} };
  const checkFinite = (args) => {
    for (let i = 0; i < args.length; i++) {
      if (typeof args[i] === 'number' && !Number.isFinite(args[i])) {
        counts.nanArgs++;
      }
    }
  };
  const ctx = {
    font: '10px monospace',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    imageSmoothingEnabled: true,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    _sb: 0,
    get shadowBlur() { return this._sb; },
    set shadowBlur(v) { if (v > 0) counts.shadowPos++; this._sb = v; },
    _flt: 'none',
    get filter() { return this._flt; },
    set filter(v) { if (v && v !== 'none') counts.filterUsed++; this._flt = v; },
    save() { counts.save++; },
    restore() { counts.restore++; },
    createLinearGradient() { counts.linGrad++; return gradObj; },
    createRadialGradient() { counts.radGrad++; return gradObj; },
    createPattern() { return {}; },
    beginPath() {},
    closePath() {},
    moveTo(...a) { checkFinite(a); },
    lineTo(...a) { checkFinite(a); },
    quadraticCurveTo(...a) { checkFinite(a); },
    bezierCurveTo(...a) { checkFinite(a); },
    arc(...a) { checkFinite(a); },
    ellipse(...a) { checkFinite(a); },
    rect(...a) { checkFinite(a); },
    roundRect(...a) { checkFinite(a); },
    fill() { counts.draws++; },
    stroke() { counts.draws++; },
    fillRect(...a) { checkFinite(a); counts.draws++; },
    strokeRect(...a) { checkFinite(a); counts.draws++; },
    clearRect(...a) { checkFinite(a); },
    fillText() {},
    strokeText() {},
    measureText() { return { width: 40 }; },
    drawImage() {},
    clip() {},
    translate(...a) { checkFinite(a); },
    rotate(...a) { checkFinite(a); },
    scale(...a) { checkFinite(a); },
    setTransform() {},
    resetTransform() {},
    getTransform() { return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }; },
    setLineDash() {},
    getLineDash() { return []; }
  };
  return { ctx, counts };
}

camera.x = 0;
camera.y = 0;
camera.zoom = 1.0;
camera.viewWidth = 1280;
camera.viewHeight = 720;

const FLOOR_Y = 500;
const POSES = [
  { name: 'IDLE', setup: (p) => { p.vx = 0; p.vy = 0; p.onGround = true; p.gaitMode = 'IDLE'; } },
  { name: 'RUN', setup: (p) => { p.vx = 4.5 * p.facing; p.vy = 0; p.onGround = true; p.gaitMode = 'RUN'; p.walkCycle = 1.4; } },
  { name: 'CROUCH', setup: (p) => { p.vx = 0; p.vy = 0; p.onGround = true; p.isCrouching = true; p.crouchBlend = 1; p.gaitMode = 'CROUCH'; p.pelvisY = 6.5; } },
  { name: 'PRONE', setup: (p) => { p.vx = 0; p.vy = 0; p.onGround = true; p.isProne = true; p.gaitMode = 'PRONE'; p.h = 26; p.y = FLOOR_Y - 26; } },
  { name: 'ROLL', setup: (p) => { p.vx = 6.0 * p.facing; p.onGround = true; p.isRolling = true; p.rollTimer = 10; p.rollDuration = 22; p.rollDir = p.facing; p.rollStage = 'ROLL'; } },
  { name: 'JETPACK', setup: (p) => { p.vx = 2.0 * p.facing; p.vy = -2.5; p.onGround = false; p.isJumping = true; p.isJetpacking = true; p.jetFuel = 110; p.jetMax = 144; p.y = FLOOR_Y - 130; } }
];

const LOADOUT_VARIANTS = [
  { label: 'default_tactical', customVisuals: { torsoStyle: 'short_sleeve', torsoColor: '#3f4830', pantsStyle: 'cargo_long', pantsColor: '#27272a', shoesStyle: 'combat_boots', shoesColor: '#18181b', headgearStyle: 'cap', headgearColor: '#3f4a3c', maskStyle: 'shades_dark', hasVest: true, hasHelmet: false } },
  { label: 'helmet_goggles_camo', customVisuals: { torsoStyle: 'camo_dark_long', pantsStyle: 'camo_dark_long', shoesStyle: 'high_boots', shoesColor: '#44382c', headgearStyle: 'balaclava', headgearColor: '#18181b', maskStyle: 'gasmask', hasVest: true, hasHelmet: true } },
  { label: 'female_shorts_fly', customVisuals: { gender: 'female', torsoStyle: 'sleeveless', torsoColor: '#334155', pantsStyle: 'shorts', pantsColor: '#715c44', shoesStyle: 'sneakers', shoesColor: '#e4e4e7', headgearStyle: 'goggles', headgearColor: '#5c4a38', maskStyle: 'shades_fly', hasVest: true, hasHelmet: false } },
  { label: 'beret_hockey_cleats', customVisuals: { torsoStyle: 'camo_light_short', pantsStyle: 'camo_light_shorts', shoesStyle: 'cleats', shoesColor: '#991b1b', headgearStyle: 'beret', headgearColor: '#7f1d1d', maskStyle: 'hockey', hasVest: false, hasHelmet: false } },
  { label: 'boonie_ballistic_hitops', customVisuals: { torsoStyle: 'long_sleeve', torsoColor: '#715c44', pantsStyle: 'cargo_long', pantsColor: '#334155', shoesStyle: 'hitops', shoesColor: '#27272a', headgearStyle: 'boonie', headgearColor: '#3f4a3c', maskStyle: 'ballistic', hasVest: true, hasHelmet: false } },
  { label: 'marcus_shemagh_respirator', customVisuals: { torsoStyle: 'sleeveless', torsoColor: '#18181b', pantsStyle: 'cargo_long', pantsColor: '#18181b', shoesStyle: 'combat_boots', shoesColor: '#2e3a24', headgearStyle: 'marcus_bandana', headgearColor: '#1e293b', maskStyle: 'shemagh', maskColor: '#5c4a38', hasVest: false, hasHelmet: false, sculptedMuscles: true } }
];

console.log('Running tactical player visual overhaul GPU & pose regression tests...');

let totalCases = 0;
for (const poseSpec of POSES) {
  for (const facing of [1, -1]) {
    for (const variant of LOADOUT_VARIANTS) {
      const { ctx, counts } = createStrictMockCtx();
      const p = createPlayerInstance({
        x: 420,
        y: FLOOR_Y - 70,
        w: 24,
        h: 70,
        facing,
        yaw: facing < 0 ? Math.PI : 0,
        onGround: true,
        currentGroundY: FLOOR_Y,
        hp: 100,
        maxHp: 100,
        hasVest: !!variant.customVisuals.hasVest,
        hasHelmet: !!variant.customVisuals.hasHelmet,
        currentWeapon: WEAPONS.M4A1,
        aimX: 420 + facing * 220,
        aimY: FLOOR_Y - 46,
        customVisuals: { ...variant.customVisuals }
      });
      if (variant.customVisuals.gender) p.gender = variant.customVisuals.gender;
      poseSpec.setup(p);

      // Frame 1 (cold): verify no exceptions/NaN/shadow/radGrad/filter and zero uncached gradients in overhauled modules
      drawPlayer(ctx, FLOOR_Y, p);
      const tag = `${poseSpec.name} facing=${facing} ${variant.label}`;
      assert.strictEqual(counts.save, counts.restore, `${tag} cold: save/restore mismatch (${counts.save} vs ${counts.restore})`);
      assert.strictEqual(counts.nanArgs, 0, `${tag} cold: emitted ${counts.nanArgs} NaN/Infinity args`);
      assert.ok(counts.linGrad <= 1, `${tag} cold: unexpected createLinearGradient=${counts.linGrad} (only hair cache <=1 allowed)`);
      assert.strictEqual(counts.radGrad, 0, `${tag} cold: expected 0 createRadialGradient, got ${counts.radGrad}`);
      assert.strictEqual(counts.shadowPos, 0, `${tag} cold: expected 0 shadowBlur > 0, got ${counts.shadowPos}`);
      assert.strictEqual(counts.filterUsed, 0, `${tag} cold: expected 0 ctx.filter usages, got ${counts.filterUsed}`);

      // Frame 2 (steady state): strict GPU contract linGrad=0, radGrad=0, shadowPos=0, filter=0, nan=0
      counts.save = 0;
      counts.restore = 0;
      counts.linGrad = 0;
      counts.radGrad = 0;
      counts.shadowPos = 0;
      counts.filterUsed = 0;
      counts.nanArgs = 0;
      counts.draws = 0;

      drawPlayer(ctx, FLOOR_Y, p);

      assert.strictEqual(counts.save, counts.restore, `${tag}: save/restore mismatch (${counts.save} vs ${counts.restore})`);
      assert.strictEqual(counts.nanArgs, 0, `${tag}: emitted ${counts.nanArgs} NaN/Infinity args`);
      assert.strictEqual(counts.linGrad, 0, `${tag}: expected 0 createLinearGradient, got ${counts.linGrad}`);
      assert.strictEqual(counts.radGrad, 0, `${tag}: expected 0 createRadialGradient, got ${counts.radGrad}`);
      assert.strictEqual(counts.shadowPos, 0, `${tag}: expected 0 shadowBlur > 0, got ${counts.shadowPos}`);
      assert.strictEqual(counts.filterUsed, 0, `${tag}: expected 0 ctx.filter usages, got ${counts.filterUsed}`);
      assert.ok(counts.draws > 20, `${tag}: expected character draw calls > 20, got ${counts.draws}`);
      totalCases++;
    }
  }
}

console.log(`  PASS: ${totalCases} pose/facing/skin combinations verified (linGrad=0, radGrad=0, shadowPos=0, filter=0, nan=0).`);
