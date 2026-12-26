// =========================================================================
// SCRIPTS/TEST-CROSSHAIR.JS
// Testy regresyjne systemu celownika:
// 1. localStorage: zapis, odczyt, reset i sanitacja blednych wartosci
// 2. Renderowanie 3 ksztaltow (default/dot/x_cross) z outline i dynamicSpread
//    + twarda weryfikacja: 0 shadowBlur, 0 gradientow, 0 ctx.filter
// 3. Dynamiczna celnosc FPS: SNIPER < SHOTGUN, bloom po strzale i wygaszanie,
//    kucanie zmniejsza rozrzut wzgledem ruchu/lotu
// 4. Brak blokowania pozycji na kolizjach przy myszce (PC) w frameRenderer.js
// 5. Spojnosc UI: renderCrosshairGraphic uzywane w frameRenderer i w kreatorze
// =========================================================================

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function createMockStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); }
  };
}

function createMockCtx() {
  const ops = [];
  let _shadowBlur = 0;
  let _filter = 'none';
  let _strokeStyle = '';
  let _fillStyle = '';
  let _lineWidth = 1;
  let _globalAlpha = 1;
  let shadowBlurWrites = 0;
  let filterWrites = 0;
  let linearGradCalls = 0;
  let radialGradCalls = 0;

  const ctx = {
    get ops() { return ops; },
    get shadowBlur() { return _shadowBlur; },
    set shadowBlur(v) { shadowBlurWrites++; _shadowBlur = v; },
    get filter() { return _filter; },
    set filter(v) { filterWrites++; _filter = v; },
    get strokeStyle() { return _strokeStyle; },
    set strokeStyle(v) { _strokeStyle = v; },
    get fillStyle() { return _fillStyle; },
    set fillStyle(v) { _fillStyle = v; },
    get lineWidth() { return _lineWidth; },
    set lineWidth(v) { _lineWidth = v; },
    get globalAlpha() { return _globalAlpha; },
    set globalAlpha(v) { _globalAlpha = v; },
    get stats() {
      return { shadowBlurWrites, filterWrites, linearGradCalls, radialGradCalls };
    },
    lineCap: 'butt',
    lineJoin: 'miter',
    save() { ops.push({ op: 'save' }); },
    restore() { ops.push({ op: 'restore' }); },
    beginPath() { ops.push({ op: 'beginPath' }); },
    moveTo(x, y) { ops.push({ op: 'moveTo', x, y }); },
    lineTo(x, y) { ops.push({ op: 'lineTo', x, y }); },
    arc(x, y, r, s, e) { ops.push({ op: 'arc', x, y, r, s, e }); },
    stroke() { ops.push({ op: 'stroke', color: _strokeStyle, lineWidth: _lineWidth, alpha: _globalAlpha }); },
    fill() { ops.push({ op: 'fill', color: _fillStyle, alpha: _globalAlpha }); },
    createLinearGradient() { linearGradCalls++; return { addColorStop() {} }; },
    createRadialGradient() { radialGradCalls++; return { addColorStop() {} }; }
  };
  return ctx;
}

const mockStorage = createMockStorage();
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.innerWidth = 1920;
globalThis.innerHeight = 1080;
globalThis.devicePixelRatio = 1;
globalThis.localStorage = mockStorage;
globalThis.performance = { now: () => Date.now() };
globalThis.document = {
  createElement: () => ({
    getContext: () => null,
    width: 1920,
    height: 1080
  }),
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  removeEventListener: () => {}
};
globalThis.Image = class {
  constructor() {
    this.naturalWidth = 64;
    this.naturalHeight = 64;
    this.width = 64;
    this.height = 64;
    this.complete = true;
    this.src = '';
  }
};

const {
  CROSSHAIR_STORAGE_KEY,
  CROSSHAIR_DEFAULTS,
  CROSSHAIR_COLORS,
  CROSSHAIR_SHAPES,
  CROSSHAIR_OUTLINE_COLOR,
  loadCrosshairSettings,
  saveCrosshairSettings,
  resetCrosshairSettings,
  computeTargetCrosshairSpread,
  updateCrosshairDynamicSpread,
  resetCrosshairDynamicSpread,
  renderCrosshairGraphic
} = await import('../js/game/crosshair.js');

const { WEAPONS } = await import('../js/weapons/transform.js');
const { resolveCrosshairPosition } = await import('../js/game/frameRenderer.js');

console.log('--- TEST 1: localStorage - zapis, odczyt, reset i sanitacja ---');
{
  const s = createMockStorage();
  assert.strictEqual(CROSSHAIR_SHAPES.length, 3, 'Musi byc dokladnie 3 ksztalty celownika');
  assert.strictEqual(CROSSHAIR_COLORS.length, 6, 'Musi byc dokladnie 6 presetow kolorow');

  // Uszkodzony JSON
  s.setItem(CROSSHAIR_STORAGE_KEY, '{not-valid-json');
  const fromBroken = loadCrosshairSettings(s);
  assert.strictEqual(fromBroken.shape, CROSSHAIR_DEFAULTS.shape);
  assert.strictEqual(fromBroken.color, CROSSHAIR_DEFAULTS.color);
  assert.strictEqual(fromBroken.size, CROSSHAIR_DEFAULTS.size);
  assert.strictEqual(fromBroken.thickness, CROSSHAIR_DEFAULTS.thickness);
  assert.strictEqual(fromBroken.outline, true);
  assert.strictEqual(fromBroken.dynamicSpread, true);

  // Niepoprawne wartosci spoza zakresu
  s.setItem(CROSSHAIR_STORAGE_KEY, JSON.stringify({
    shape: 'triangle_invalid',
    color: '#123456',
    size: 999,
    thickness: -4,
    outline: 'yes',
    dynamicSpread: 0
  }));
  const sanitized = loadCrosshairSettings(s);
  assert.strictEqual(sanitized.shape, 'default');
  assert.strictEqual(sanitized.color, '#00F5FF');
  assert.strictEqual(sanitized.size, 160, 'size=999 musi zostac zacisniety do max 160');
  assert.strictEqual(sanitized.thickness, 1.5, 'thickness=-4 musi zostac zacisniety do min 1.5');
  assert.strictEqual(sanitized.outline, true, 'nielogiczny outline musi spasc na domyslny true');
  assert.strictEqual(sanitized.dynamicSpread, true, 'nielogiczny dynamicSpread musi spasc na domyslny true');

  // Poprawny zapis i ponowny odczyt
  saveCrosshairSettings({
    shape: 'x_cross',
    color: '#39ff14',
    size: 130,
    thickness: 2.5,
    outline: false,
    dynamicSpread: false
  }, s);
  const reloaded = loadCrosshairSettings(s);
  assert.strictEqual(reloaded.shape, 'x_cross');
  assert.strictEqual(reloaded.color, '#39FF14');
  assert.strictEqual(reloaded.size, 130);
  assert.strictEqual(reloaded.thickness, 2.5);
  assert.strictEqual(reloaded.outline, false);
  assert.strictEqual(reloaded.dynamicSpread, false);

  // Reset do domyslnych
  const reset = resetCrosshairSettings(s);
  assert.strictEqual(reset.shape, CROSSHAIR_DEFAULTS.shape);
  assert.strictEqual(reset.color, CROSSHAIR_DEFAULTS.color);
  assert.strictEqual(reset.size, CROSSHAIR_DEFAULTS.size);
  assert.strictEqual(reset.thickness, CROSSHAIR_DEFAULTS.thickness);
  assert.strictEqual(reset.outline, true);
  assert.strictEqual(reset.dynamicSpread, true);
}

console.log('--- TEST 2: Renderowanie 3 ksztaltow (0 shadowBlur, 0 gradientow, dwuwarstwowy obrys) ---');
{
  const shapes = ['default', 'dot', 'x_cross'];
  for (const shape of shapes) {
    for (const outline of [true, false]) {
      for (const dynamicSpread of [true, false]) {
        const ctx = createMockCtx();
        const cfg = {
          shape,
          color: '#00F5FF',
          size: 100,
          thickness: 2.0,
          outline,
          dynamicSpread
        };
        renderCrosshairGraphic(ctx, 100, 50, cfg, 10, 0, null);

        assert.strictEqual(ctx.stats.shadowBlurWrites, 0, `${shape}: shadowBlur zabroniony`);
        assert.strictEqual(ctx.stats.filterWrites, 0, `${shape}: ctx.filter zabroniony`);
        assert.strictEqual(ctx.stats.linearGradCalls, 0, `${shape}: createLinearGradient zabroniony`);
        assert.strictEqual(ctx.stats.radialGradCalls, 0, `${shape}: createRadialGradient zabroniony`);

        const strokes = ctx.ops.filter((o) => o.op === 'stroke');
        const fills = ctx.ops.filter((o) => o.op === 'fill');
        const arcs = ctx.ops.filter((o) => o.op === 'arc');

        if (outline) {
          const hasDarkOutline = [...strokes, ...fills].some((o) => String(o.color).startsWith('rgba(6, 10, 14,'));
          assert.ok(hasDarkOutline, `${shape} z outline=true musi rysowac ciemny obrys`);
        }

        if (shape === 'dot') {
          if (!dynamicSpread) {
            assert.strictEqual(strokes.length, 0, 'dot bez dynamicSpread nie powinien rysowac okregu rozrzutu');
            assert.ok(fills.length >= 1, 'dot musi rysowac kropke');
          } else {
            assert.ok(strokes.length >= 1, 'dot z dynamicSpread musi rysowac okrag rozrzutu');
            assert.ok(arcs.length >= 2, 'dot z dynamicSpread musi miec okrag i kropke');
          }
        } else if (shape === 'x_cross') {
          const segs = ctx.ops.filter((o) => o.op === 'moveTo');
          assert.strictEqual(segs.length, 4, 'x_cross musi rysowac dokladnie 4 ramiona');
          // Kazde ramie musi miec otwarta dziure w srodku (odleglosc > 3 px od (100,50))
          for (const m of segs) {
            const dist = Math.hypot(m.x - 100, m.y - 50);
            assert.ok(dist > 3, `x_cross nie moze krzyzowac sie w srodku (dist=${dist.toFixed(2)})`);
          }
          if (outline) {
            assert.strictEqual(strokes[0].color, CROSSHAIR_OUTLINE_COLOR);
            assert.strictEqual(strokes[0].lineWidth, 4.0);
            assert.strictEqual(strokes[1].color, '#00F5FF');
            assert.strictEqual(strokes[1].lineWidth, 2.0);
          }
        } else {
          // default
          assert.ok(arcs.length >= 2, 'default musi rysowac pierscien i kropke');
          assert.ok(strokes.length >= 2, 'default musi rysowac pierscien i ramiona');
          if (outline) {
            assert.strictEqual(strokes[0].color, CROSSHAIR_OUTLINE_COLOR);
            assert.strictEqual(strokes[0].lineWidth, 4.0);
          }
        }
      }
    }
  }
}

console.log('--- TEST 3: Dynamiczna celnosc FPS (bron, bloom, wygaszanie, postawa) ---');
{
  const standPlayer = { isCrouching: false, isProne: false, onGround: true, isJetpacking: false, vx: 0, weaponKickback: 0, muzzleRise: 0, shootCooldown: 0 };
  const crouchPlayer = { ...standPlayer, isCrouching: true };
  const runPlayer = { ...standPlayer, vx: 7.5 };
  const jetPlayer = { ...standPlayer, onGround: false, isJetpacking: true, vx: 4.0 };

  const sniperBase = computeTargetCrosshairSpread(standPlayer, WEAPONS.SNIPER);
  const akBase = computeTargetCrosshairSpread(standPlayer, WEAPONS.AK47);
  const shotgunBase = computeTargetCrosshairSpread(standPlayer, WEAPONS.SHOTGUN);
  assert.ok(sniperBase < akBase, `SNIPER (${sniperBase.toFixed(2)}) musi byc ciasniejszy niz AK47 (${akBase.toFixed(2)})`);
  assert.ok(akBase < shotgunBase, `AK47 (${akBase.toFixed(2)}) musi byc ciasniejszy niz SHOTGUN (${shotgunBase.toFixed(2)})`);

  const akCrouch = computeTargetCrosshairSpread(crouchPlayer, WEAPONS.AK47);
  const akRun = computeTargetCrosshairSpread(runPlayer, WEAPONS.AK47);
  const akJet = computeTargetCrosshairSpread(jetPlayer, WEAPONS.AK47);
  assert.ok(akCrouch < akBase, 'Kucanie musi zmniejszac rozrzut');
  assert.ok(akBase < akRun, 'Bieg musi rozszerzac rozrzut');
  assert.ok(akBase < akJet, 'Lot jetpackiem musi rozszerzac rozrzut');

  // Impuls strzalu (bloom) i plynny powrot po zaprzestaniu ognia
  resetCrosshairDynamicSpread();
  const shooter = { ...standPlayer, currentWeapon: WEAPONS.AK47 };
  const settledBefore = updateCrosshairDynamicSpread(shooter, WEAPONS.AK47, 1);

  // Oddanie strzalu
  shooter.weaponKickback = WEAPONS.AK47.kickbackDistance;
  shooter.muzzleRise = WEAPONS.AK47.muzzleRise;
  shooter.shootCooldown = WEAPONS.AK47.fireRate;
  const afterShot1 = updateCrosshairDynamicSpread(shooter, WEAPONS.AK47, 1);
  assert.ok(afterShot1 > settledBefore + 1.5, `Po strzale rozrzut (${afterShot1.toFixed(2)}) musi wzrosnac wzgledem bazy (${settledBefore.toFixed(2)})`);

  // Wygaszanie po zaprzestaniu ognia (60 klatek = 1s)
  let current = afterShot1;
  for (let i = 0; i < 60; i++) {
    shooter.weaponKickback *= 0.65;
    shooter.muzzleRise *= 0.72;
    if (shooter.shootCooldown > 0) shooter.shootCooldown--;
    current = updateCrosshairDynamicSpread(shooter, WEAPONS.AK47, 1);
  }
  assert.ok(current < afterShot1, 'Rozrzut musi sie zwezac po zaprzestaniu ognia');
  assert.ok(Math.abs(current - settledBefore) < 0.5, `Po 1s rozrzut (${current.toFixed(2)}) powinien wrocic blisko bazy (${settledBefore.toFixed(2)})`);
}

console.log('--- TEST 4: Pozycja celownika PC (myszka) bez raycastu/clampingu ---');
{
  const cursorPlayer = { aimX: 987.5, aimY: 432.25 };
  const aimHitScratch = { blocked: false, x: 0, y: 0, dangerClose: false };
  const posOut = { x: 0, y: 0, dangerClose: false };
  let raycastCalls = 0;

  const mockRaycast = (_p, _tx, _ty, _opts, out) => {
    raycastCalls++;
    out.blocked = true;
    out.x = 500;
    out.y = 432.25;
    out.dangerClose = true;
    return out;
  };

  // PC (isTouch = false): dokladne wspolrzedne kursora, ZERO wywolan raycastu
  resolveCrosshairPosition(false, cursorPlayer, { clearanceRadius: 7.5, rpgSelfBlastRadius: 145 }, aimHitScratch, mockRaycast, posOut);
  assert.strictEqual(raycastCalls, 0, 'Dla myszki PC nie wolno wykonywac raycastu/clampingu o sciany');
  assert.strictEqual(posOut.x, 987.5, 'PC crosshair x musi rownac sie dokladnie player.aimX');
  assert.strictEqual(posOut.y, 432.25, 'PC crosshair y musi rownac sie dokladnie player.aimY');
  assert.strictEqual(posOut.dangerClose, false);

  // Mobile (isTouch = true): zachowane dotychczasowe zachowanie wskaznika kierunku/kolizji
  resolveCrosshairPosition(true, cursorPlayer, { clearanceRadius: 7.5, rpgSelfBlastRadius: 145 }, aimHitScratch, mockRaycast, posOut);
  assert.strictEqual(raycastCalls, 1, 'Dla mobile zachowujemy dotychczasowy wskaznik trajektorii');
  assert.strictEqual(posOut.x, 500);
  assert.strictEqual(posOut.y, 432.25);
  assert.strictEqual(posOut.dangerClose, true);
}

console.log('--- TEST 5: Spojnosc UI (wspolny renderer 1:1 w meczu i kreatorze) ---');
{
  const frameSrc = fs.readFileSync(path.join(rootDir, 'js/game/frameRenderer.js'), 'utf8');
  const creatorTabSrc = fs.readFileSync(path.join(rootDir, 'js/ui/crosshairCreatorTab.js'), 'utf8');
  const crosshairSrc = fs.readFileSync(path.join(rootDir, 'js/game/crosshair.js'), 'utf8');

  assert.ok(frameSrc.includes('renderCrosshairGraphic('), 'frameRenderer.js musi uzywac renderCrosshairGraphic');
  assert.ok(creatorTabSrc.includes('renderCrosshairGraphic('), 'crosshairCreatorTab.js musi uzywac renderCrosshairGraphic');
  assert.ok(creatorTabSrc.includes('#141920') && creatorTabSrc.includes('#D9A45B'), 'Podglad 50/50 musi miec dokladne kolory #141920 i #D9A45B');
  const crosshairCodeNoComments = crosshairSrc
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\r\n]*/g, '');
  assert.ok(!/shadowBlur|createLinearGradient|createRadialGradient|\.filter\s*=/.test(crosshairCodeNoComments), 'crosshair.js nie moze uzywac shadowBlur, gradientow ani ctx.filter');
}

console.log('\n[SUKCES] Wszystkie testy celownika (test-crosshair.js) przeszly!');
