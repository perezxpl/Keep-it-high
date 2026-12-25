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
const { isPolygonEdgeWalkable } = await import('../js/obstacles/polygonCollision.js');
const { getPolygonSignedArea2 } = await import('../js/dev/collisionEditorGeometry.js');
const {
  collisionEditorState,
  setCollisionPreviewEnabled,
  setCollisionEditorEnabled,
  moveMountainVertex,
  moveRectHandle,
  applyObjectCollisionPreset,
  setObjectCollisionFlags,
  createCustomDrawnLine,
  createCustomDrawnArc,
  moveCustomArcHandle,
  setCustomArcSegments,
  createCustomDrawnPolyline,
  createCustomDrawnPolygon,
  moveCustomLineHandle,
  setCustomLineThickness,
  deleteCustomDrawnLine,
  deleteCollisionObject,
  setCollisionSnapEnabled,
  resolveSnapPoint,
  generateAgentCollisionLog,
  undoCollisionEdit,
  exportModifiedCoords,
  drawUniversalCollisionOverlay,
  onCollisionEditorArenaSwitch,
  getCollisionDraftStorageKey,
  saveCollisionDraft,
  restoreCollisionDraft,
  clearCollisionDraft
} = await import('../js/dev/collisionEditor.js');
const { deathmatchState, DEATHMATCH_PHASES, resetDeathmatchState } = await import('../js/deathmatch/state.js');
const { initDeathmatch, updateDeathmatch } = await import('../js/deathmatch/logic.js');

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
assert.ok(Math.abs(rectPlat.x - Math.round(origX + 30)) <= 1, 'Przesuniecie srodkiem musi zaktualizowac x');
assert.ok(Math.abs(rectPlat.y - Math.round(origY - 20)) <= 1, 'Przesuniecie srodkiem musi zaktualizowac y');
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

assert.strictEqual(setObjectCollisionFlags('PIPE_04_H1', { blocksBullets: false }, true), true);
const pipe04H1 = ARENA_PLATFORMS.find(p => p && p.id === 'PIPE_04_H1');
assert.strictEqual(pipe04H1.blocksBullets, false);

console.log('--- TEST 5: Rysowanie nowej linii 2-pkt (A->B), przesuwanie, grubosc, fizyka i log dla agenta ---');
// Otwarty obszar testowy [1000..1240, 420..568] na Arenie 2 (>= 105 px nad custom_arc_1 [823..1177, 673..968])
const test5Blocked = ARENA_PLATFORMS.some(p => {
  if (!p) return false;
  const pts = p.polygon?.length ? p.polygon : [{ x: p.x, y: p.y }, { x: p.x + (p.w || 0), y: p.y + (p.h || 0) }];
  const minX = Math.min(...pts.map(pt => pt.x)), maxX = Math.max(...pts.map(pt => pt.x));
  const minY = Math.min(...pts.map(pt => pt.y)), maxY = Math.max(...pts.map(pt => pt.y));
  return maxX >= 1000 && minX <= 1240 && maxY >= 420 && minY <= 568;
});
assert.strictEqual(test5Blocked, false, 'Strefa testowa TEST 5 [1000..1240, 420..568] nie moze kolidowac ze statyczna geometria Areny 2');
const line = createCustomDrawnLine(1000, 500, 1200, 500, { presetKey: 'ONEWAY', thickness: 24 }, true);
assert.ok(line && line.isCustomDrawn, 'Nowa linia musi miec flage isCustomDrawn');
assert.strictEqual(line.polygon.length, 4, 'Linia musi tworzyc 4-punktowy zamkniety wielokat');
assert.deepStrictEqual(line.polygon[0], { x: 1000, y: 500 });
assert.deepStrictEqual(line.polygon[1], { x: 1200, y: 500 });
assert.deepStrictEqual(line.polygon[2], { x: 1200, y: 524 });

// Fizyka na narysowanej linii (stanie na gorze + przelot od spodu)
const testP = { x: 1088, y: 420, w: 24, h: 72, vx: 0, vy: 5, airVx: 0, onGround: false, isJumping: true, dropThroughTimer: 0, staggerTimer: 0 };
for (let f = 0; f < 6; f++) { testP.y += testP.vy; checkPlayerPlatformLanding(testP, 2400); }
assert.strictEqual(testP.onGround, true, 'Postac musi stanac na nowo narysowanej linii kolizji');
assert.strictEqual(Math.round(testP.y + testP.h), 500, 'Stopy musza stac dokladnie na odcinku A->B (y=500)');

const flyUp = { x: 1010, y: 470, w: 24, h: 72, vx: 0, vy: -7, airVx: 0, onGround: false, isJumping: true, dropThroughTimer: 0, staggerTimer: 0 };
for (let f = 0; f < 10; f++) { flyUp.vy = -7; flyUp.y += flyUp.vy; checkPlayerPlatformLanding(flyUp, 2400); }
assert.ok(flyUp.y + flyUp.h < 490, 'Przelot od spodu przez nowa linie ONEWAY musi dzialac natychmiast');

// Edycja uchwytu B i grubosci
assert.strictEqual(moveCustomLineHandle(line.id, 'end', 1240, 460, true), true);
assert.strictEqual(setCustomLineThickness(line.id, 48, true), true);
assert.strictEqual(line.lineThickness, 48);
assert.strictEqual(line.polygon[2].y, 508);

// Log dla agenta
const agentLog = generateAgentCollisionLog();
assert.ok(agentLog.includes('js/arenas/arena2/layout.js'), 'Log musi wskazywac plik layout.js Areny 2');
assert.ok(agentLog.includes('[ZMIENIONE ISTNIEJACE KOLIZJE]') && agentLog.includes('PIPE_04_H1'), 'Log musi zawierac zmodyfikowana istniejaca kolizje PIPE_04_H1');
assert.ok(agentLog.includes('[NOWE NARYSOWANE KOLIZJE (LINIE / LUKI / WIELOKATY)]') && agentLog.includes(line.id) && agentLog.includes('A(1000, 500) -> B(1240, 460)'), 'Log musi zawierac nowa linie z A->B, gruboscia i poligonem');

// Usuniecie linii + czysty powrot
assert.strictEqual(deleteCustomDrawnLine(line.id, true), true);
assert.strictEqual(ARENA_PLATFORMS.some(p => p && p.id === line.id), false, 'Usunieta linia musi zniknac z ARENA_PLATFORMS');
assert.strictEqual(undoCollisionEdit(), true, 'Undo musi przywrocic usunieta linie');
assert.strictEqual(ARENA_PLATFORMS.some(p => p && p.id === line.id), true);
assert.strictEqual(deleteCustomDrawnLine(line.id, false), true);
while (undoCollisionEdit()) {}
assert.strictEqual(pipe04H1.blocksBullets, true);

console.log('--- TEST 6: Luk 3-pkt (kolanko rury), uchwyt C, segmenty 4/6/8 i kierunek nawijania CW ---');
{
  const arc = createCustomDrawnArc(1000, 900, 1000, 800, 1100, 800, { presetKey: 'PIPE_P1', thickness: 24, segments: 6 }, true);
  assert.ok(arc && arc.isCustomDrawn && arc.customKind === 'arc');
  assert.strictEqual(arc.polygon.length, 14, 'Luk 6-segmentowy musi miec 2 * (6 + 1) = 14 wierzcholkow');
  assert.ok(getPolygonSignedArea2(arc.polygon) <= 0, 'Wielokat luku musi miec nawijanie CW (area2 <= 0)');
  let walkableCount = 0;
  for (let k = 0; k < arc.polygon.length; k++) {
    if (isPolygonEdgeWalkable(arc.polygon, k)) walkableCount++;
  }
  assert.ok(walkableCount >= 3, 'Gorne krawedzie luku musza byc rozpoznawane jako chodzone (isPolygonEdgeWalkable)');

  assert.strictEqual(moveCustomArcHandle(arc.id, 'ctrl', 1020, 760, true), true);
  assert.strictEqual(arc.arcCtrl.x, 1020);
  assert.strictEqual(arc.arcCtrl.y, 760);

  assert.strictEqual(setCustomArcSegments(arc.id, 4, true), true);
  assert.strictEqual(arc.polygon.length, 10, 'Luk 4-segmentowy musi miec 10 wierzcholkow');
  assert.strictEqual(setCustomArcSegments(arc.id, 8, true), true);
  assert.strictEqual(arc.polygon.length, 18, 'Luk 8-segmentowy musi miec 18 wierzcholkow');
  assert.ok(getPolygonSignedArea2(arc.polygon) <= 0, 'Po zmianie segmentow nawijanie pozostaje CW');
}

console.log('--- TEST 7: Dowolny wielokat (normalizacja CCW->CW) oraz wstega polyline ---');
{
  const ccwPts = [{ x: 1400, y: 800 }, { x: 1400, y: 900 }, { x: 1520, y: 900 }, { x: 1520, y: 800 }];
  const polyObj = createCustomDrawnPolygon(ccwPts, { presetKey: 'SOLID' }, true);
  assert.ok(polyObj && polyObj.customKind === 'polygon');
  assert.ok(getPolygonSignedArea2(polyObj.polygon) <= 0, 'CCW wejsciowe musi zostac znormalizowane do CW');
  assert.strictEqual(isPolygonEdgeWalkable(polyObj.polygon, 0) || isPolygonEdgeWalkable(polyObj.polygon, 1) || isPolygonEdgeWalkable(polyObj.polygon, 2) || isPolygonEdgeWalkable(polyObj.polygon, 3), true);

  const rib = createCustomDrawnPolyline([{ x: 1600, y: 700 }, { x: 1720, y: 700 }, { x: 1800, y: 760 }], { presetKey: 'ONEWAY', thickness: 16 }, true);
  assert.ok(rib && rib.customKind === 'polyline');
  assert.strictEqual(rib.polygon.length, 6, '3-punktowa wstega musi miec 6 wierzcholkow');
  assert.ok(getPolygonSignedArea2(rib.polygon) <= 0);
  assert.strictEqual(setCustomLineThickness(rib.id, 36, true), true);
  assert.strictEqual(rib.lineThickness, 36);

  const testRibP = { x: 1648, y: 590, w: 24, h: 72, vx: 0, vy: 6, airVx: 0, onGround: false, isJumping: true, dropThroughTimer: 0, staggerTimer: 0 };
  for (let f = 0; f < 6 && !testRibP.onGround; f++) { testRibP.y += testRibP.vy; checkPlayerPlatformLanding(testRibP, 2400); }
  assert.strictEqual(testRibP.onGround, true, 'Postac musi stanac na wstedze polyline');
  assert.strictEqual(testRibP.currentPlatform?.id, rib.id);
}

console.log('--- TEST 8: Nowe presety PIPE_P1 (oneWay + blocksBullets) oraz BARRIER (ruch bez pociskow) ---');
{
  const pipeLine = createCustomDrawnLine(2000, 700, 2240, 700, { presetKey: 'PIPE_P1', thickness: 24 }, true);
  assert.strictEqual(pipeLine.oneWay, true);
  assert.strictEqual(pipeLine.allowDropThrough, true);
  assert.strictEqual(pipeLine.blocksBullets, true);
  const flyUpPipe = { x: 2100, y: 670, w: 24, h: 72, vx: 0, vy: -8, airVx: 0, onGround: false, isJumping: true, dropThroughTimer: 0, staggerTimer: 0 };
  for (let f = 0; f < 8; f++) { flyUpPipe.vy = -8; flyUpPipe.y += flyUpPipe.vy; checkPlayerPlatformLanding(flyUpPipe, 2400); }
  assert.ok(flyUpPipe.y + flyUpPipe.h < 695, 'PIPE_P1 musi przepuszczac skok od dolu');
  const bulletHitPipe = checkRayObstacleCollision(2120, 660, 2120, 760, 2400, null, { weaponId: 'AK47' });
  assert.ok(bulletHitPipe && bulletHitPipe.hit, 'PIPE_P1 musi zatrzymywac pociski mimo oneWay: true');

  const barrierLine = createCustomDrawnLine(2400, 700, 2500, 700, { presetKey: 'BARRIER', thickness: 24 }, true);
  assert.strictEqual(barrierLine.blocksMovement, true);
  assert.strictEqual(barrierLine.oneWay, false);
  assert.strictEqual(barrierLine.blocksBullets, false);
  const bulletPassBarrier = checkRayObstacleCollision(2450, 660, 2450, 760, 2400, null, { weaponId: 'AK47' });
  assert.strictEqual(bulletPassBarrier, null, 'BARRIER musi przepuszczac pociski');
}

console.log('--- TEST 9: SNAP, usuwanie istniejacej kolizji + Undo, 4-sekcyjny log i audyt GPU ---');
{
  setCollisionSnapEnabled(true);
  const snapHit = resolveSnapPoint(1004, 903, null);
  assert.strictEqual(snapHit.snapped, true, 'SNAP musi przyciagac w promieniu 14 px ekranowych');
  assert.strictEqual(snapHit.x, 1000);
  assert.strictEqual(snapHit.y, 900);
  const snapMiss = resolveSnapPoint(1060, 960, null);
  assert.strictEqual(snapMiss.snapped, false);
  setCollisionSnapEnabled(false);
  assert.strictEqual(resolveSnapPoint(1004, 903, null).snapped, false);
  setCollisionSnapEnabled(true);

  assert.strictEqual(deleteCollisionObject('PIPE_04_H1', true), true);
  assert.strictEqual(pipe04H1.deletedByEditor, true);
  assert.strictEqual(pipe04H1.blocksMovement, false);
  assert.strictEqual(pipe04H1.blocksBullets, false);

  const fullLog = generateAgentCollisionLog();
  assert.ok(fullLog.includes('[USUNIETE ISTNIEJACE KOLIZJE]') && fullLog.includes('PIPE_04_H1'), 'Log musi zawierac sekcje usunietych obiektow z PIPE_04_H1');
  assert.ok(fullLog.includes('[ZMIENIONE ISTNIEJACE KOLIZJE]'));
  assert.ok(fullLog.includes('[NOWE NARYSOWANE KOLIZJE (LINIE / LUKI / WIELOKATY)]'));
  assert.ok(fullLog.includes('customKind: "arc"') && fullLog.includes('customKind: "polygon"') && fullLog.includes('customKind: "polyline"'));

  const gpuSpy2 = makeGpuSpy();
  drawUniversalCollisionOverlay(gpuSpy2.ctx, { left: -500, right: 5000, top: -500, bottom: 3000 });
  assert.strictEqual(gpuSpy2.counts.save, gpuSpy2.counts.restore);
  assert.strictEqual(gpuSpy2.counts.clip + gpuSpy2.counts.createPattern + gpuSpy2.counts.createRadialGradient + gpuSpy2.counts.createLinearGradient + gpuSpy2.getBad(), 0);

  assert.strictEqual(undoCollisionEdit(), true, 'Undo musi przywrocic usuniety obiekt layout.js');
  assert.strictEqual(pipe04H1.deletedByEditor, false);
  assert.strictEqual(pipe04H1.blocksMovement, true);
  assert.strictEqual(pipe04H1.blocksBullets, true);

  while (undoCollisionEdit()) {}
}

setCollisionEditorEnabled(false);
setCollisionPreviewEnabled(false);

console.log('--- TEST 10: Zamrozenie zegara meczu w deathmatch/logic.js podczas edycji DEV ---');
const prevLocalStorage = globalThis.localStorage;
const mockStore = new Map();
globalThis.localStorage = {
  getItem: (k) => (mockStore.has(k) ? mockStore.get(k) : null),
  setItem: (k, v) => { mockStore.set(k, String(v)); },
  removeItem: (k) => { mockStore.delete(k); }
};

try {
  const dmPlayer = { active: true, x: 200, y: 200, vx: 0, vy: 0, airVx: 0, isDead: false, team: 'CYAN' };
  window._collisionEditorActive = false;
  window._propEditorActive = false;
  window._devFreezeMatchTimer = false;
  initDeathmatch(dmPlayer, [], []);
  deathmatchState.matchPhase = DEATHMATCH_PHASES.ACTIVE;
  deathmatchState.winCondition = 'BOTH';
  deathmatchState.timeRemaining = 1.0;

  window._collisionEditorActive = true;
  updateDeathmatch(0.5, dmPlayer, [], []);
  updateDeathmatch(0.5, dmPlayer, [], []);
  assert.strictEqual(deathmatchState.timeRemaining, 1.0, 'Przy _collisionEditorActive = true czas meczu nie moze spadac');
  assert.strictEqual(deathmatchState.matchEnded, false);

  deathmatchState.timeRemaining = 0;
  updateDeathmatch(0.5, dmPlayer, [], []);
  assert.strictEqual(deathmatchState.matchEnded, false, 'Przy aktywnym edytorze czas 0 nie moze konczyc meczu');

  window._collisionEditorActive = false;
  window._devFreezeMatchTimer = true;
  deathmatchState.timeRemaining = 1.0;
  updateDeathmatch(0.5, dmPlayer, [], []);
  assert.strictEqual(deathmatchState.timeRemaining, 1.0, 'W trybie TESTUJ (_devFreezeMatchTimer = true) zegar nadal stoi');
  assert.strictEqual(deathmatchState.matchEnded, false);

  window._devFreezeMatchTimer = false;
  updateDeathmatch(0.5, dmPlayer, [], []);
  assert.strictEqual(deathmatchState.timeRemaining, 0.5, 'Po zdjeciu flag czas meczu musi spadac normalnie');
  updateDeathmatch(0.5, dmPlayer, [], []);
  assert.strictEqual(deathmatchState.matchEnded, true);
  assert.strictEqual(deathmatchState.endReason, 'TIME_LIMIT');
  resetDeathmatchState();

  console.log('--- TEST 11: Pelny cykl autozapisu i odtwarzania szkicu (localStorage mock) ---');
  switchArena('ARENA_2', null, []);
  onCollisionEditorArenaSwitch();
  setCollisionEditorEnabled(true);

  const l1 = createCustomDrawnLine(1050, 720, 1250, 720, { presetKey: 'ONEWAY', thickness: 24 }, true);
  const a1 = createCustomDrawnArc(1300, 820, 1360, 740, 1440, 820, { presetKey: 'PIPE_P1', thickness: 24, segments: 6 }, true);
  assert.strictEqual(moveCustomArcHandle(a1.id, 'ctrl', 1365, 710, true), true);
  assert.strictEqual(setCustomArcSegments(a1.id, 8, true), true);
  const r1 = createCustomDrawnPolyline([{ x: 1500, y: 700 }, { x: 1620, y: 700 }, { x: 1700, y: 760 }], { presetKey: 'ONEWAY', thickness: 18 }, true);
  const p1 = createCustomDrawnPolygon([{ x: 1800, y: 780 }, { x: 1900, y: 780 }, { x: 1900, y: 860 }, { x: 1800, y: 860 }], { presetKey: 'SOLID' }, true);
  assert.strictEqual(applyObjectCollisionPreset('PIPE_10_H1', 'ONEWAY', true), true);
  assert.strictEqual(deleteCollisionObject('PIPE_04_H1', true), true);

  const draftKey = getCollisionDraftStorageKey('ARENA_2');
  const rawSaved = globalThis.localStorage.getItem(draftKey);
  assert.ok(rawSaved && rawSaved.includes(a1.id) && rawSaved.includes('PIPE_04_H1'), 'Autozapis musi trafic do localStorage pod kluczem areny');
  const parsedSaved = JSON.parse(rawSaved);
  assert.ok(typeof parsedSaved.baseSignature === 'string' && parsedSaved.baseSignature.includes(':'), 'Autozapis musi zawierac baseSignature ukladu bazowego');

  // Symulacja wyjscia z areny / odswiezenia strony
  setCollisionEditorEnabled(false);
  switchArena('ARENA_2', null, []);
  onCollisionEditorArenaSwitch();
  assert.strictEqual(ARENA_PLATFORMS.some(p => p && p.id === l1.id), false, 'Po resecie areny przed otwarciem edytora nie ma jeszcze narysowanych linii');

  // Ponowne otwarcie edytora powinno automatycznie odtworzyc szkic
  setCollisionEditorEnabled(true);
  assert.ok(collisionEditorState.lastStatusMsg.includes('PRZYWROCONO SZKIC'), 'Status powinien informowac o przywroceniu szkicu');

  const restoredLine = ARENA_PLATFORMS.find(p => p && p.id === l1.id);
  const restoredArc = ARENA_PLATFORMS.find(p => p && p.id === a1.id);
  const restoredPoly = ARENA_PLATFORMS.find(p => p && p.id === r1.id);
  const restoredShape = ARENA_PLATFORMS.find(p => p && p.id === p1.id);
  const restoredPipe = ARENA_PLATFORMS.find(p => p && p.id === 'PIPE_10_H1');
  const restoredPipe04 = ARENA_PLATFORMS.find(p => p && p.id === 'PIPE_04_H1');

  assert.ok(restoredLine && restoredLine.isCustomDrawn, 'Linia musi zostac odtworzona');
  assert.ok(restoredArc && restoredArc.arcCtrl.x === 1365 && restoredArc.arcCtrl.y === 710 && restoredArc.arcSegments === 8, 'Luk 3-pkt musi odtworzyc uchwyt C i liczbe segmentow');
  assert.ok(restoredPoly && restoredPoly.customKind === 'polyline', 'Wstega polyline musi zostac odtworzona');
  assert.ok(restoredShape && restoredShape.customKind === 'polygon', 'Wielokat polygon musi zostac odtworzony');
  assert.strictEqual(restoredPipe.oneWay, true, 'Zmodyfikowany obiekt bazowy PIPE_10_H1 musi odtworzyc flagi');
  assert.strictEqual(restoredPipe04.deletedByEditor, true, 'Usuniety obiekt bazowy PIPE_04_H1 musi zostac oznaczony jako usuniety');

  const restoredLog = generateAgentCollisionLog();
  assert.ok(restoredLog.includes('[USUNIETE ISTNIEJACE KOLIZJE]') && restoredLog.includes('PIPE_04_H1'));
  assert.ok(restoredLog.includes('[ZMIENIONE ISTNIEJACE KOLIZJE]') && restoredLog.includes('PIPE_10_H1'));
  assert.ok(restoredLog.includes('[NOWE NARYSOWANE KOLIZJE (LINIE / LUKI / WIELOKATY)]') && restoredLog.includes(a1.id));

  const nextLine = createCustomDrawnLine(2000, 700, 2100, 700, {}, false);
  assert.notStrictEqual(nextLine.id, l1.id, 'Nowy obiekt po odtworzeniu nie moze dublowac ID');

  // 11B. Auto-uniewaznianie starego szkicu bez baseSignature
  setCollisionEditorEnabled(false);
  switchArena('ARENA_2', null, []);
  onCollisionEditorArenaSwitch();
  const legacyDraft = JSON.parse(globalThis.localStorage.getItem(draftKey));
  delete legacyDraft.baseSignature;
  globalThis.localStorage.setItem(draftKey, JSON.stringify(legacyDraft));
  setCollisionEditorEnabled(true);
  assert.strictEqual(globalThis.localStorage.getItem(draftKey), null, 'Szkic bez baseSignature musi zostac usuniety z localStorage');
  assert.strictEqual(collisionEditorState.lastStatusMsg, 'WYCZYSZCZONO STARY SZKIC');
  assert.strictEqual(ARENA_PLATFORMS.some(p => p && p.id === l1.id), false, 'Po odrzuceniu starego szkicu nie wolno dodawac starych obiektow');

  // 11C. Auto-uniewaznianie szkicu po zmianie bazowego layout.js (niezgodne baseSignature)
  setCollisionEditorEnabled(false);
  switchArena('ARENA_2', null, []);
  onCollisionEditorArenaSwitch();
  const staleDraft = { ...legacyDraft, baseSignature: '999:deadbeef' };
  globalThis.localStorage.setItem(draftKey, JSON.stringify(staleDraft));
  setCollisionEditorEnabled(true);
  assert.strictEqual(globalThis.localStorage.getItem(draftKey), null, 'Szkic z niezgodna sygnatura musi zostac usuniety z localStorage');
  assert.strictEqual(collisionEditorState.lastStatusMsg, 'WYCZYSZCZONO STARY SZKIC');
  assert.strictEqual(ARENA_PLATFORMS.some(p => p && p.id === l1.id), false, 'Po uniewaznieniu nieaktualnego szkicu nie wolno nakladac duplikatow');

  console.log('--- TEST 12: Czyszczenie zapisu szkicu (clearCollisionDraft) ---');
  assert.strictEqual(clearCollisionDraft('ARENA_2'), true);
  assert.strictEqual(globalThis.localStorage.getItem(draftKey), null, 'clearCollisionDraft musi usunac klucz z localStorage');
} finally {
  setCollisionEditorEnabled(false);
  setCollisionPreviewEnabled(false);
  window._collisionEditorActive = false;
  window._propEditorActive = false;
  window._devFreezeMatchTimer = false;
  if (prevLocalStorage === undefined) delete globalThis.localStorage;
  else globalThis.localStorage = prevLocalStorage;
}

console.log('[OK] test-collision-editor: uniwersalny podglad/edytor na ARENA_1 i ARENA_2 (luki 3-pkt, wielokaty/wstegi, PIPE_P1/BARRIER, SNAP, usuwanie, log 4-sekcyjny, Undo, GPU, timer freeze, autozapis/odtwarzanie) zaliczony.');
