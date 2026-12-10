// =========================================================================
// TEST-COLLISION-EDITOR.JS - TESTY UNIWERSALNEGO PODGLADU I EDYTORA KOLIZJI
// Weryfikacja: ARENA_1 (poligon + Undo), ARENA_2 (prostokat: srodek + naroznik + Undo + eksport),
// 0 wywolan rysowania gdy WYL, bilans save === restore i 0 zakazanych operacji GPU gdy WL.
// =========================================================================

import assert from 'assert';

if (typeof globalThis.window === 'undefined') {
  globalThis.window = {
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    addEventListener: () => {},
    removeEventListener: () => {}
  };
}
if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    getElementById: () => null,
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

await import('../js/config.js');
await import('../js/world.js');
const { switchArena, ARENA_PLATFORMS, checkPlayerPlatformLanding, checkRayObstacleCollision } = await import('../js/obstacles.js');
const { ARENA_1_MOUNTAINS } = await import('../js/arenas/arena1/layout.js');
const {
  collisionEditorState,
  setCollisionPreviewEnabled,
  setCollisionEditorEnabled,
  moveMountainVertex,
  moveRectHandle,
  applyObjectCollisionPreset,
  setObjectCollisionFlags,
  createCustomDrawnLine,
  moveCustomLineHandle,
  setCustomLineThickness,
  deleteCustomDrawnLine,
  generateAgentCollisionLog,
  undoCollisionEdit,
  exportModifiedCoords,
  drawUniversalCollisionOverlay,
  onCollisionEditorArenaSwitch
} = await import('../js/dev/collisionEditor.js');

function makeGpuSpy() {
  const counts = { save: 0, restore: 0, fillRect: 0, strokeRect: 0, stroke: 0, fill: 0, arc: 0, clip: 0, createPattern: 0, createRadialGradient: 0, createLinearGradient: 0 };
  let shadowBad = 0, filterBad = 0, gcoBad = 0;
  const base = {
    canvas: { width: 1280, height: 720 },
    save() { counts.save++; },
    restore() { counts.restore++; },
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() { counts.arc++; },
    fill() { counts.fill++; },
    stroke() { counts.stroke++; },
    fillRect() { counts.fillRect++; },
    strokeRect() { counts.strokeRect++; },
    clip() { counts.clip++; },
    createPattern() { counts.createPattern++; return {}; },
    createRadialGradient() { counts.createRadialGradient++; return { addColorStop() {} }; },
    createLinearGradient() { counts.createLinearGradient++; return { addColorStop() {} }; },
    measureText(s) { return { width: String(s).length * 7 }; },
    fillText() {}
  };
  const ctx = new Proxy(base, {
    set(t, p, v) {
      if (p === 'shadowBlur' && v > 0) shadowBad++;
      if (p === 'filter' && v && v !== 'none') filterBad++;
      if (p === 'globalCompositeOperation' && v !== 'source-over') gcoBad++;
      t[p] = v;
      return true;
    }
  });
  return { ctx, counts, getBad: () => shadowBad + filterBad + gcoBad };
}

console.log('--- TEST 1: Zero narzutu rysowania gdy podglad i edytor sa wylaczone ---');
setCollisionEditorEnabled(false);
setCollisionPreviewEnabled(false);
const offSpy = makeGpuSpy();
drawUniversalCollisionOverlay(offSpy.ctx, { left: 0, right: 4000, top: 0, bottom: 4000 });
assert.strictEqual(offSpy.counts.save + offSpy.counts.restore + offSpy.counts.fillRect + offSpy.counts.strokeRect + offSpy.counts.arc, 0, 'Wylaczony podglad i edytor musza miec 0 wywolan rysowania');

console.log('--- TEST 2: Edycja i Undo na ARENA_1 ---');
switchArena('ARENA_1', null, []);
onCollisionEditorArenaSwitch();
setCollisionEditorEnabled(true);
const mtn = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_east_cliff_left');
const origMx = mtn.surfacePoints[1].x;
const origMy = mtn.surfacePoints[1].y;
assert.strictEqual(moveMountainVertex('a1_east_cliff_left', 1, origMx + 18, origMy - 12, true), true);
assert.strictEqual(mtn.surfacePoints[1].x, origMx + 18);
assert.strictEqual(mtn.polygon[1].y, origMy - 12);
const expA1 = exportModifiedCoords(false);
assert.ok(expA1.includes('// ARENA: ARENA_1') && expA1.includes('a1_east_cliff_left'), 'Eksport A1 musi zawierac naglowek ARENA_1 i zmodyfikowana gore');
assert.strictEqual(undoCollisionEdit(), true);
assert.strictEqual(mtn.surfacePoints[1].x, origMx);
assert.strictEqual(mtn.polygon[1].y, origMy);

console.log('--- TEST 3: Edycja prostokata (srodek + naroznik + Undo + eksport) i GPU na ARENA_2 ---');
switchArena('ARENA_2', null, []);
onCollisionEditorArenaSwitch();
setCollisionEditorEnabled(true);
const rectIdx = ARENA_PLATFORMS.findIndex(p => p && !p.polygon && !p.surfacePoints && typeof p.x === 'number' && (p.w || p.width || 0) >= 40 && (p.w || p.width || 0) < 4000);
assert.ok(rectIdx >= 0, 'ARENA_2 musi miec edytowalna prostokatna platforme');
const rectPlat = ARENA_PLATFORMS[rectIdx];
const rectKey = rectPlat.id ? String(rectPlat.id) : `plat_${rectIdx}`;
const origX = rectPlat.x, origY = rectPlat.y, origW = rectPlat.w ?? rectPlat.width, origH = rectPlat.h ?? rectPlat.height;

// Przesuniecie srodkiem
assert.strictEqual(moveRectHandle(rectKey, 'center', origX + origW * 0.5 + 30, origY + origH * 0.5 - 20, true), true);
assert.strictEqual(rectPlat.x, Math.round(origX + 30), 'Przesuniecie srodkiem musi zaktualizowac x');
assert.strictEqual(rectPlat.y, Math.round(origY - 20), 'Przesuniecie srodkiem musi zaktualizowac y');
assert.strictEqual(rectPlat.w, Math.round(origW), 'Przesuniecie srodkiem nie moze zmienic szerokosci');

// Zmiana rozmiaru prawym dolnym naroznikiem (SE)
const midX = rectPlat.x, midY = rectPlat.y;
assert.strictEqual(moveRectHandle(rectKey, 'se', midX + origW + 44, midY + origH + 16, true), true);
assert.strictEqual(rectPlat.w, Math.round(origW + 44), 'Przeciagniecie SE musi zwiekszyc szerokosc');
assert.strictEqual(rectPlat.h, Math.round(origH + 16), 'Przeciagniecie SE musi zwiekszyc wysokosc');

const expA2 = exportModifiedCoords(false);
assert.ok(expA2.includes('// ARENA: ARENA_2'), 'Eksport musi zawierac naglowek aktywnej areny ARENA_2');
assert.ok(expA2.includes(rectKey) && expA2.includes(`w: ${Math.round(origW + 44)}`), 'Eksport ARENA_2 musi zawierac zmieniony prostokat i nowe wymiary');

// Rysowanie kolorowego podgladu + uchwytow na ARENA_2 (bilans GPU)
collisionEditorState.selected = { kind: 'rect', id: rectKey, x: rectPlat.x, y: rectPlat.y, label: `${rectKey} [SE]` };
const gpuSpy = makeGpuSpy();
drawUniversalCollisionOverlay(gpuSpy.ctx, { left: -500, right: 5000, top: -500, bottom: 3000 });
assert.strictEqual(gpuSpy.counts.save, gpuSpy.counts.restore, 'Uniwersalny podglad/edytor musi zachowac bilans save === restore');
assert.ok(gpuSpy.counts.strokeRect > 0 && gpuSpy.counts.arc > 0, 'Na ARENA_2 musza sie narysowac prostokaty kolizji i uchwyty');
assert.strictEqual(gpuSpy.counts.clip + gpuSpy.counts.createPattern + gpuSpy.counts.createRadialGradient + gpuSpy.counts.createLinearGradient, 0, 'Zakaz clip/pattern/gradient w podgladzie/edytorze');
assert.strictEqual(gpuSpy.getBad(), 0, 'Zakaz shadowBlur/filter/gCO w podgladzie/edytorze');

// Undo x2 przywraca oryginalne x, y, w, h
assert.strictEqual(undoCollisionEdit(), true);
assert.strictEqual(undoCollisionEdit(), true);
assert.strictEqual(rectPlat.x, origX);
assert.strictEqual(rectPlat.y, origY);
assert.strictEqual(rectPlat.w, origW);
assert.strictEqual(rectPlat.h, origH);

console.log('--- TEST 4: Zmiana funkcji kolizji na zywo (presety, flagi, fizyka) ---');
assert.strictEqual(applyObjectCollisionPreset('PIPE_10_H1', 'ONEWAY', true), true);
const pipe10H1 = ARENA_PLATFORMS.find(p => p && p.id === 'PIPE_10_H1');
assert.strictEqual(pipe10H1.oneWay, true);
assert.strictEqual(pipe10H1.allowDropThrough, true);
assert.strictEqual(pipe10H1.blocksBullets, false);
assert.strictEqual(checkRayObstacleCollision(2200, 150, 2200, 260, 2400, null, { weaponId: 'AK47' }), null, 'Po przelaczeniu na ONEWAY pocisk przelatuje');
assert.strictEqual(undoCollisionEdit(), true);
assert.strictEqual(pipe10H1.oneWay, false);
assert.strictEqual(pipe10H1.blocksBullets, true);

assert.strictEqual(setObjectCollisionFlags('VALVE_V1', { blocksBullets: false }, true), true);
const valveV1 = ARENA_PLATFORMS.find(p => p && p.id === 'VALVE_V1');
assert.strictEqual(valveV1.blocksBullets, false);

console.log('--- TEST 5: Rysowanie nowej linii 2-pkt (A->B), przesuwanie, grubosc, fizyka i log dla agenta ---');
const line = createCustomDrawnLine(1000, 800, 1200, 800, { presetKey: 'ONEWAY', thickness: 24 }, true);
assert.ok(line && line.isCustomDrawn, 'Nowa linia musi miec flage isCustomDrawn');
assert.strictEqual(line.polygon.length, 4, 'Linia musi tworzyc 4-punktowy zamkniety wielokat');
assert.deepStrictEqual(line.polygon[0], { x: 1000, y: 800 });
assert.deepStrictEqual(line.polygon[1], { x: 1200, y: 800 });
assert.deepStrictEqual(line.polygon[2], { x: 1200, y: 824 });

// Fizyka na narysowanej linii (stanie na gorze + przelot od spodu)
const testP = { x: 1088, y: 720, w: 24, h: 72, vx: 0, vy: 5, airVx: 0, onGround: false, isJumping: true, dropThroughTimer: 0, staggerTimer: 0 };
for (let f = 0; f < 6; f++) { testP.y += testP.vy; checkPlayerPlatformLanding(testP, 2400); }
assert.strictEqual(testP.onGround, true, 'Postac musi stanac na nowo narysowanej linii kolizji');
assert.strictEqual(Math.round(testP.y + testP.h), 800, 'Stopy musza stac dokladnie na odcinku A->B (y=800)');

const flyUp = { x: 1088, y: 770, w: 24, h: 72, vx: 0, vy: -7, airVx: 0, onGround: false, isJumping: true, dropThroughTimer: 0, staggerTimer: 0 };
for (let f = 0; f < 10; f++) { flyUp.vy = -7; flyUp.y += flyUp.vy; checkPlayerPlatformLanding(flyUp, 2400); }
assert.ok(flyUp.y + flyUp.h < 790, 'Przelot od spodu przez nowa linie ONEWAY musi dzialac natychmiast');

// Edycja uchwytu B i grubosci
assert.strictEqual(moveCustomLineHandle(line.id, 'end', 1240, 760, true), true);
assert.strictEqual(setCustomLineThickness(line.id, 48, true), true);
assert.strictEqual(line.lineThickness, 48);
assert.strictEqual(line.polygon[2].y, 808);

// Log dla agenta
const agentLog = generateAgentCollisionLog();
assert.ok(agentLog.includes('js/arenas/arena2/layout.js'), 'Log musi wskazywac plik layout.js Areny 2');
assert.ok(agentLog.includes('[ZMIENIONE ISTNIEJACE KOLIZJE]') && agentLog.includes('VALVE_V1'), 'Log musi zawierac zmodyfikowana istniejaca kolizje VALVE_V1');
assert.ok(agentLog.includes('[NOWE NARYSOWANE LINIE KOLIZJI]') && agentLog.includes(line.id) && agentLog.includes('A(1000, 800) -> B(1240, 760)'), 'Log musi zawierac nowa linie z A->B, gruboscia i poligonem');

// Usuniecie linii + czysty powrot
assert.strictEqual(deleteCustomDrawnLine(line.id, true), true);
assert.strictEqual(ARENA_PLATFORMS.some(p => p && p.id === line.id), false, 'Usunieta linia musi zniknac z ARENA_PLATFORMS');
assert.strictEqual(undoCollisionEdit(), true, 'Undo musi przywrocic usunieta linie');
assert.strictEqual(ARENA_PLATFORMS.some(p => p && p.id === line.id), true);
assert.strictEqual(deleteCustomDrawnLine(line.id, false), true);
while (undoCollisionEdit()) {}
assert.strictEqual(valveV1.blocksBullets, true);

setCollisionEditorEnabled(false);
setCollisionPreviewEnabled(false);
console.log('[OK] test-collision-editor: uniwersalny podglad/edytor na ARENA_1 i ARENA_2 (poligony, prostokaty, presety, 2-pkt linie, log dla agenta, Undo, GPU) zaliczony.');
