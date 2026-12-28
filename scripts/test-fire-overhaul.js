// =========================================================================
// SCRIPTS/TEST-FIRE-OVERHAUL.JS
// Testy regresyjne dla fizyczno-wizualnego liftingu ognia powierzchniowego:
// - TEST 1: Brak pionowych paskow WALL i przeskokow przez luki na ARENA_2 + kapanie z krawedzi
// - TEST 2: Limit sufitu (cache przy powstaniu + spłaszczenie plomienia i dymu w tunelu)
// - TEST 3: Podmuch (wake) od biegu postaci, jetpacka i bliskiej eksplozji + wygaszanie
// - TEST 4: Kontrakt GPU (0 NaN, 0 shadowBlur>0, 0 gradientow, 0 filter, bilans save/restore, gCO)
// - TEST 5: Kompatybilnosc pol activeSurfaceFires z botNavHeatmap.js i hasFireHazardInBox
// ZERO EMOJIS.
// =========================================================================

import assert from 'node:assert/strict';

// Minimalne mocki srodowiska przegladarki
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.document = {
  createElement: () => ({
    getContext: () => null,
    width: 64,
    height: 64
  }),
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
globalThis.performance = { now: () => Date.now() };
globalThis.requestAnimationFrame = () => 0;
globalThis.localStorage = {
  _map: new Map(),
  getItem(k) { return this._map.has(k) ? this._map.get(k) : null; },
  setItem(k, v) { this._map.set(k, String(v)); },
  removeItem(k) { this._map.delete(k); }
};

await import('../js/config.js');
await import('../js/world.js');
await import('../js/player/state.js');
const { ARENA_PLATFORMS, switchArena } = await import('../js/obstacles.js');
const { getActiveArena } = await import('../js/arenas/index.js');
const {
  activeSurfaceFires,
  activeFuelGlobs,
  clearFlamethrowerState,
  hasFireHazardInBox,
  spawnSurfaceFire,
  updateFlamethrower,
  drawSurfaceFires
} = await import('../js/weapons/flamethrower.js');
const { detonateMolotovExplosion } = await import('../js/weapons/molotov.js');
const {
  isWalkableFireNormal,
  countActiveFireDrips,
  fireVisualPools,
  triggerFireBlastWake,
  emitFireSmoke,
  emitFireEmber,
  spawnFireScorch,
  spawnFireEdgeDrip,
  drawOrganicBarrelFlame
} = await import('../js/hazards/fireVisuals.js');
const {
  resetBotNavHeatmap,
  tickBotNavHeatmap,
  getBotNavHeatmapBuffers
} = await import('../js/botNavHeatmap.js');

/**
 * Tworzy mock CanvasRenderingContext2D sledzacy wszystkie operacje GPU, bledy NaN,
 * bilans save/restore, globalCompositeOperation oraz zakres rysowanych wspolrzednych.
 */
function createFireGpuSpy() {
  const counts = {
    save: 0,
    restore: 0,
    beginPath: 0,
    fill: 0,
    stroke: 0,
    moveTo: 0,
    lineTo: 0,
    quadraticCurveTo: 0,
    bezierCurveTo: 0,
    ellipse: 0,
    arc: 0,
    createLinearGradient: 0,
    createRadialGradient: 0,
    createPattern: 0,
    lighterSwitches: 0
  };
  let nanCount = 0;
  let badShadowBlur = 0;
  let badFilter = 0;
  let minDrawnY = Infinity;
  let maxDrawnY = -Infinity;
  const drawnPointsX = [];
  const stateStack = [];

  const checkNums = (args) => {
    for (let i = 0; i < args.length; i++) {
      if (typeof args[i] === 'number' && !Number.isFinite(args[i])) {
        nanCount++;
      }
    }
  };

  const trackPoint = (x, y) => {
    if (Number.isFinite(x)) drawnPointsX.push(x);
    if (Number.isFinite(y)) {
      if (y < minDrawnY) minDrawnY = y;
      if (y > maxDrawnY) maxDrawnY = y;
    }
  };

  let _gco = 'source-over';
  let _alpha = 1.0;
  let _shadowBlur = 0;
  let _filter = 'none';

  const ctx = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    get globalCompositeOperation() { return _gco; },
    set globalCompositeOperation(v) {
      _gco = v;
      if (v === 'lighter') counts.lighterSwitches++;
    },
    get globalAlpha() { return _alpha; },
    set globalAlpha(v) {
      if (typeof v !== 'number' || !Number.isFinite(v)) nanCount++;
      _alpha = v;
    },
    get shadowBlur() { return _shadowBlur; },
    set shadowBlur(v) {
      if (typeof v !== 'number' || !Number.isFinite(v)) nanCount++;
      if (v > 0) badShadowBlur++;
      _shadowBlur = v;
    },
    get filter() { return _filter; },
    set filter(v) {
      if (v && v !== 'none') badFilter++;
      _filter = v;
    },
    save() {
      counts.save++;
      stateStack.push({ gco: _gco, alpha: _alpha });
    },
    restore() {
      counts.restore++;
      const prev = stateStack.pop();
      if (prev) {
        _gco = prev.gco;
        _alpha = prev.alpha;
      }
    },
    translate(...args) { checkNums(args); },
    rotate(...args) { checkNums(args); },
    scale(...args) { checkNums(args); },
    beginPath() { counts.beginPath(); },
    closePath() {},
    fill() { counts.fill++; },
    stroke() { counts.stroke++; },
    moveTo(x, y) { checkNums([x, y]); counts.moveTo++; trackPoint(x, y); },
    lineTo(x, y) { checkNums([x, y]); counts.lineTo++; trackPoint(x, y); },
    quadraticCurveTo(cpx, cpy, x, y) {
      checkNums([cpx, cpy, x, y]);
      counts.quadraticCurveTo++;
      trackPoint(cpx, cpy);
      trackPoint(x, y);
    },
    bezierCurveTo(cp1x, cp1y, cp2x, cp2y, x, y) {
      checkNums([cp1x, cp1y, cp2x, cp2y, x, y]);
      counts.bezierCurveTo++;
      trackPoint(x, y);
    },
    ellipse(x, y, rx, ry, rot, sa, ea) {
      checkNums([x, y, rx, ry, rot, sa, ea]);
      counts.ellipse++;
      trackPoint(x, y);
    },
    arc(x, y, r, sa, ea) {
      checkNums([x, y, r, sa, ea]);
      counts.arc++;
      trackPoint(x, y);
    },
    rect(...args) { checkNums(args); },
    fillRect(...args) { checkNums(args); },
    drawImage(...args) { checkNums(args); },
    createLinearGradient(...args) { checkNums(args); counts.createLinearGradient++; return { addColorStop() {} }; },
    createRadialGradient(...args) { checkNums(args); counts.createRadialGradient++; return { addColorStop() {} }; },
    createPattern() { counts.createPattern++; return {}; }
  };
  ctx.beginPath = () => { counts.beginPath++; };

  return {
    ctx,
    counts,
    drawnPointsX,
    getStats: () => ({
      nanCount,
      badShadowBlur,
      badFilter,
      minDrawnY,
      maxDrawnY,
      finalGco: _gco,
      finalAlpha: _alpha
    }),
    resetBounds: () => {
      minDrawnY = Infinity;
      maxDrawnY = -Infinity;
      drawnPointsX.length = 0;
    }
  };
}

// =========================================================================
// TEST 1: Brak pionowych paskow WALL i przeskokow na ARENA_2 + kapanie z krawedzi
// =========================================================================
console.log('--- TEST 1: Brak pionowych paskow WALL i przeskokow przez luki na ARENA_2 + kapanie z krawedzi ---');
{
  switchArena('ARENA_2');
  clearFlamethrowerState();

  const pipeH1 = ARENA_PLATFORMS.find((p) => p && p.id === 'PIPE_01_H1');
  const pipeH2 = ARENA_PLATFORMS.find((p) => p && p.id === 'PIPE_01_H2');
  const pipeV1 = ARENA_PLATFORMS.find((p) => p && p.id === 'PIPE_01_V1');
  assert.ok(pipeH1 && pipeH2 && pipeV1, 'ARENA_2 musi miec PIPE_01_H1, PIPE_01_H2 oraz PIPE_01_V1');

  const shooter = { id: 'p_mol', team: 'P1', x: 500, y: 170, w: 24, h: 70, vx: 0, vy: 0, isDead: false };

  // 1A. Bezposrednia proba spawnu na pionowej scianie i suficie musi zostac odrzucona i wygenerowac krople
  const wallResL = spawnSurfaceFire(pipeV1.x, pipeV1.y + 40, -1, 0, shooter, 'P1', 34, 220, 1.0);
  const wallResR = spawnSurfaceFire(pipeV1.x + pipeV1.w, pipeV1.y + 60, 1, 0, shooter, 'P1', 34, 220, 1.0);
  const ceilRes = spawnSurfaceFire(pipeH1.x + 120, pipeH1.y + pipeH1.h, 0, 1, shooter, 'P1', 34, 220, 1.0);
  assert.strictEqual(wallResL, null, 'Pionowa lewa sciana nie moze tworzyc SurfaceFire');
  assert.strictEqual(wallResR, null, 'Pionowa prawa sciana nie moze tworzyc SurfaceFire');
  assert.strictEqual(ceilRes, null, 'Sufit nie moze tworzyc SurfaceFire');
  assert.strictEqual(activeSurfaceFires.length, 0, 'Po probie spawnu na pionowych scianach activeSurfaceFires musi byc puste');
  assert.ok(countActiveFireDrips() >= 3, `Uderzenia w pionowe sciany/sufit musza generowac krople grawitacyjne (drips=${countActiveFireDrips()})`);

  // 1B. Rozbicie Molotowa tuz przy prawej krawedzi PIPE_01_H1 (przed 151px przerwa do PIPE_01_H2)
  clearFlamethrowerState();
  const edgeX = pipeH1.x + pipeH1.w - 6; // 599 (krawedz rury na 605, nastepna rura na 756)
  const edgeY = pipeH1.y;
  detonateMolotovExplosion(edgeX, edgeY, 140, shooter, 2400, ARENA_PLATFORMS, [], [shooter], null, { nx: 0, ny: -1 }, 3.5, 4.0);

  let peakDrips = countActiveFireDrips();
  let verticalFireViolations = 0;
  let overhangViolations = 0;

  for (let f = 0; f < 180; f++) {
    updateFlamethrower(2400, ARENA_PLATFORMS, [], [shooter], null);
    const curDrips = countActiveFireDrips();
    if (curDrips > peakDrips) peakDrips = curDrips;
    for (let i = 0; i < activeSurfaceFires.length; i++) {
      const sf = activeSurfaceFires[i];
      if (!isWalkableFireNormal(sf.nx, sf.ny)) {
        verticalFireViolations++;
      }
      if (sf.platformId === 'PIPE_01_H1' && sf.spanRight > pipeH1.x + pipeH1.w + 0.5) {
        overhangViolations++;
      }
    }
  }

  assert.strictEqual(verticalFireViolations, 0, 'Nigdy nie moga powstac pionowe paski ognia WALL');
  assert.strictEqual(overhangViolations, 0, 'Ogien na krawedzi PIPE_01_H1 nie moze wystawac za koniec rury');
  assert.ok(peakDrips > 0, `Przy krawedzi rury musza powstac spadajace krople grawitacyjne (peakDrips=${peakDrips})`);

  // 1C. Dwa ognie po dwoch stronach luki miedzy PIPE_01_H1 (koniec 605) i PIPE_01_H2 (start 756):
  // renderer nie moze polaczyc ich w jeden klaster ani rysowac punktow nad pusta luka (635..725)
  clearFlamethrowerState();
  const fLeft = spawnSurfaceFire(pipeH1.x + pipeH1.w - 14, pipeH1.y, 0, -1, shooter, 'P1', 36, 220, 1.0, { platforms: ARENA_PLATFORMS, groundY: 2400 });
  const fRight = spawnSurfaceFire(pipeH2.x + 14, pipeH2.y, 0, -1, shooter, 'P1', 36, 220, 1.0, { platforms: ARENA_PLATFORMS, groundY: 2400 });
  assert.ok(fLeft && fRight, 'Oba ogniska na sasiadujacych rurach musza powstac');
  assert.ok(fLeft.spanRight <= pipeH1.x + pipeH1.w, `Lewe ognisko musi byc przyciete do <= ${pipeH1.x + pipeH1.w}`);
  assert.ok(fRight.spanLeft >= pipeH2.x, `Prawe ognisko musi byc przyciete do >= ${pipeH2.x}`);

  // Symulacja 10 klatek w strefie spalania, nastepnie render z inspekcja pozycji X
  for (let f = 0; f < 10; f++) {
    fLeft.animTimer += 0.22;
    fRight.animTimer += 0.22;
    fLeft.life--;
    fRight.life--;
  }
  const gapSpy = createFireGpuSpy();
  drawSurfaceFires(gapSpy.ctx, { x: 400, y: 0, viewWidth: 600, viewHeight: 600, zoom: 1 });
  // Sprawdz czy nie ma zadnego narysowanego jezyka ognia po srodku pustej luki (645..715)
  let midGapPts = 0;
  for (let i = 0; i < gapSpy.drawnPointsX.length; i++) {
    const px = gapSpy.drawnPointsX[i];
    if (px > 645 && px < 715) midGapPts++;
  }
  assert.strictEqual(midGapPts, 0, `Plomien nie moze przeskakiwac przez pusta przerwe miedzy rurami (punkty w luce=${midGapPts})`);
  console.log(`PASS: TEST 1 zaliczony (0 pionowych paskow, 0 nawisow, 0 przeskokow nad luka, peakDrips=${peakDrips}).`);
}

// =========================================================================
// TEST 2: Limit sufitu (cache przy powstaniu + ograniczenie wysokosci w tunelu)
// =========================================================================
console.log('--- TEST 2: Limit sufitu w niskim tunelu (cache przy powstaniu + splaszczenie plomienia i dymu) ---');
{
  clearFlamethrowerState();
  const tunnelFloorY = 700;
  const tunnelCeilBottomY = 666; // przeswit = 34 px
  const tunnelPlats = [
    { id: 'TUN_FLOOR', x: 4500, y: tunnelFloorY, w: 300, h: 24, solid: true, isPlatform: true, intact: true },
    { id: 'TUN_CEIL', x: 4500, y: tunnelCeilBottomY - 24, w: 300, h: 24, solid: true, isPlatform: true, intact: true, oneWay: false, blocksBullets: true }
  ];

  const shooter = { id: 'p_tun', team: 'P1' };
  const fire = spawnSurfaceFire(4650, tunnelFloorY, 0, -1, shooter, 'P1', 42, 240, 1.2, {
    platforms: tunnelPlats,
    customObs: [],
    groundY: 1200
  });
  assert.ok(fire, 'Ogien w tunelu musi powstac');
  assert.ok(
    fire.ceilingClearance >= 30 && fire.ceilingClearance <= 36,
    `Przeswit do sufitu musi zostac zmierzony (~34px), otrzymano ${fire.ceilingClearance}`
  );
  assert.ok(
    Number.isFinite(fire.ceilingY) && Math.abs(fire.ceilingY - tunnelCeilBottomY) <= 2,
    `ceilingY musi odpowiadac stropowi (${tunnelCeilBottomY}), otrzymano ${fire.ceilingY}`
  );

  // Przesun czas do pelnego spalania i sprawdz czy krzywe plomienia nie przebijaja stropu
  fire.life = fire.maxLife - 20;
  fire.animTimer = 4.2;
  const tunnelSpy = createFireGpuSpy();
  drawSurfaceFires(tunnelSpy.ctx, { x: 4400, y: 500, viewWidth: 600, viewHeight: 400, zoom: 1 });
  const tStats = tunnelSpy.getStats();
  assert.ok(
    tStats.minDrawnY >= tunnelCeilBottomY - 3,
    `Plomien w niskim tunelu nie moze przebijac sufitu (minY=${tStats.minDrawnY.toFixed(1)}, ceilingY=${tunnelCeilBottomY})`
  );

  // Sprawdz czy dym w tunelu zatrzymuje sie pod sufitem i odplywa w bok
  emitFireSmoke(4650, tunnelFloorY - 12, 0, -1.2, 5.0, fire.ceilingY, 0.5);
  for (let f = 0; f < 40; f++) {
    updateFlamethrower(1200, tunnelPlats, [], [], null);
  }
  let checkedSmoke = 0;
  for (let i = 0; i < fireVisualPools.smoke.length; i++) {
    const s = fireVisualPools.smoke[i];
    if (!s.active) continue;
    checkedSmoke++;
    assert.ok(
      (s.y - s.r * 0.55) >= fire.ceilingY - 1.5,
      `Dym w tunelu nie moze przebijac stropu (topY=${(s.y - s.r * 0.55).toFixed(1)}, ceilingY=${fire.ceilingY})`
    );
  }
  assert.ok(checkedSmoke > 0, 'Dym w tunelu powinien byc aktywny do weryfikacji');
  console.log(`PASS: TEST 2 zaliczony (clearance=${fire.ceilingClearance}px, minDrawnY=${tStats.minDrawnY.toFixed(1)} >= ${tunnelCeilBottomY}).`);
}

// =========================================================================
// TEST 3: Podmuch (wake) od przebiegajacej postaci, jetpacka i eksplozji
// =========================================================================
console.log('--- TEST 3: Podmuch (wake) od biegu postaci, jetpacka i eksplozji + plynne wygaszanie ---');
{
  clearFlamethrowerState();
  const flatPlats = [
    { id: 'WAKE_FLOOR', x: 0, y: 600, w: 800, h: 24, solid: true, isPlatform: true, intact: true }
  ];
  const shooter = { id: 'p_wake', team: 'P1' };
  const fire = spawnSurfaceFire(400, 600, 0, -1, shooter, 'P1', 42, 300, 1.0, {
    platforms: flatPlats,
    customObs: [],
    groundY: 600
  });
  assert.ok(fire, 'Ognisko testowe do wake musi powstac');
  assert.strictEqual(fire.sway, 0, 'Poczatkowy przechyl sway powinien wynosic 0');

  // 3A. Przebiegajaca postac z duza predkoscia pozioma (vx = 9.5)
  const runner = { x: 375, y: 530, w: 24, h: 70, vx: 9.5, vy: 0, onGround: true, isDead: false, team: 'P1' };
  for (let f = 0; f < 6; f++) {
    runner.x += 5;
    updateFlamethrower(600, flatPlats, [], [runner], null);
  }
  const swayAfterRun = fire.sway;
  assert.ok(swayAfterRun > 1.5, `Przebiegajaca postac w prawo musi pochylic plomien w prawo (sway=${swayAfterRun.toFixed(2)})`);

  // 3B. Oddalenie postaci -> sway musi plynnie wygasnac blisko 0
  runner.x = 1200;
  runner.vx = 0;
  for (let f = 0; f < 65; f++) {
    updateFlamethrower(600, flatPlats, [], [runner], null);
  }
  assert.ok(Math.abs(fire.sway) < 0.25, `Po oddaleniu postaci sway musi plynnie wygasnac (sway=${fire.sway.toFixed(3)})`);

  // 3C. Lot jetpackiem po prawej stronie ogniska -> odrzut odpycha plomien w lewo i podrywa iskry
  const jetter = { x: 430, y: 510, w: 24, h: 70, vx: -4.0, vy: -3.8, onGround: false, isJetpacking: true, isDead: false, team: 'P1' };
  for (let f = 0; f < 6; f++) {
    updateFlamethrower(600, flatPlats, [], [jetter], null);
  }
  const swayAfterJet = fire.sway;
  assert.ok(swayAfterJet < -1.8, `Jetpack z prawej strony musi odchylac plomien w lewo (sway=${swayAfterJet.toFixed(2)})`);

  // 3D. Bliska eksplozja z lewej strony -> podmuch w prawo
  fire.sway = 0;
  fire.windVx = 0;
  triggerFireBlastWake(340, 590, 220, 24);
  for (let f = 0; f < 4; f++) {
    updateFlamethrower(600, flatPlats, [], [], null);
  }
  assert.ok(fire.sway > 2.0, `Bliska eksplozja z lewej musi pochylic plomien w prawo (sway=${fire.sway.toFixed(2)})`);
  console.log(`PASS: TEST 3 zaliczony (runSway=${swayAfterRun.toFixed(2)}, jetSway=${swayAfterJet.toFixed(2)}, blastSway=${fire.sway.toFixed(2)}).`);
}

// =========================================================================
// TEST 4: Kontrakt GPU i zero NaN (zaplon, spalanie, dogasanie, pule, beczka)
// =========================================================================
console.log('--- TEST 4: Kontrakt GPU i zero NaN (3 fazy zycia + dym, iskry, krople, spalenizna, beczka) ---');
{
  clearFlamethrowerState();
  const flatPlats = [
    { id: 'GPU_FLOOR', x: 0, y: 500, w: 900, h: 24, solid: true, isPlatform: true, intact: true }
  ];
  const fFlare = spawnSurfaceFire(200, 500, 0, -1, null, 'P1', 40, 240, 1.1, { platforms: flatPlats, groundY: 500 });
  const fBurn = spawnSurfaceFire(350, 500, 0, -1, null, 'P1', 46, 240, 1.2, { platforms: flatPlats, groundY: 500 });
  const fFade = spawnSurfaceFire(500, 500, 0, -1, null, 'P1', 38, 240, 0.9, { platforms: flatPlats, groundY: 500 });

  // Ustaw 3 fazy cyklu zycia
  fFlare.life = fFlare.maxLife - 3;  // Zaplon (flare-in)
  fBurn.life = Math.floor(fBurn.maxLife * 0.55); // Zywe spalanie
  fFade.life = 16;                   // Dogasanie (niski zar)

  // Zapelnij wszystkie pule do przetestowania pelnej sciezki renderowania
  emitFireSmoke(350, 470, 0.2, -0.7, 7, -Infinity, 0.5);
  emitFireEmber(355, 468, 0.5, -1.4, -Infinity, 1);
  spawnFireScorch(500, 500, 480, 520, 0);
  spawnFireEdgeDrip(600, 502, 0.8, 1.1, null, 'P1', 0.8, 100, 1);

  const gpuSpy = createFireGpuSpy();
  for (let step = 0; step < 5; step++) {
    fFlare.animTimer += 0.22;
    fBurn.animTimer += 0.22;
    fFade.animTimer += 0.22;
    drawSurfaceFires(gpuSpy.ctx, { x: 0, y: 0, viewWidth: 1280, viewHeight: 720, zoom: 1 });
  }
  // Rowniez organiczny plomien na beczce
  drawOrganicBarrelFlame(gpuSpy.ctx, { x: 250, y: 460 }, 26, 38);

  const stats = gpuSpy.getStats();
  assert.strictEqual(stats.nanCount, 0, 'ZERO NaN/Infinity w argumentach Canvas');
  assert.strictEqual(stats.badShadowBlur, 0, 'ZERO shadowBlur > 0 w rendererze ognia');
  assert.strictEqual(stats.badFilter, 0, 'ZERO ctx.filter w rendererze ognia');
  assert.strictEqual(gpuSpy.counts.createLinearGradient, 0, 'ZERO createLinearGradient w rendererze ognia');
  assert.strictEqual(gpuSpy.counts.createRadialGradient, 0, 'ZERO createRadialGradient w rendererze ognia');
  assert.strictEqual(gpuSpy.counts.createPattern, 0, 'ZERO createPattern w rendererze ognia');
  assert.strictEqual(gpuSpy.counts.save, gpuSpy.counts.restore, 'Bilans save/restore musi byc rowny');
  assert.strictEqual(stats.finalGco, 'source-over', 'globalCompositeOperation musi wrocic do source-over');
  assert.strictEqual(stats.finalAlpha, 1.0, 'globalAlpha musi wrocic do 1.0');
  assert.ok(gpuSpy.counts.quadraticCurveTo > 40, `Organiczny ogien musi rysowac krzywe quadraticCurveTo (calls=${gpuSpy.counts.quadraticCurveTo})`);
  assert.ok(gpuSpy.counts.ellipse > 20, `Ciepla poswiata i zar musza uzywac elips (calls=${gpuSpy.counts.ellipse})`);
  assert.ok(gpuSpy.counts.lighterSwitches > 0, 'Poswiata i rdzen musza korzystac z globalCompositeOperation = lighter');
  console.log(`PASS: TEST 4 zaliczony (quadCurves=${gpuSpy.counts.quadraticCurveTo}, ellipses=${gpuSpy.counts.ellipse}, 0 NaN/shadowBlur/gradients/filter).`);
}

// =========================================================================
// TEST 5: Kompatybilnosc activeSurfaceFires z botNavHeatmap.js i hasFireHazardInBox
// =========================================================================
console.log('--- TEST 5: Kompatybilnosc activeSurfaceFires z botNavHeatmap.js i hasFireHazardInBox ---');
{
  clearFlamethrowerState();
  const flatPlats = [
    { id: 'COMPAT_FLOOR', x: 0, y: 500, w: 600, h: 24, solid: true, isPlatform: true, intact: true }
  ];
  const f = spawnSurfaceFire(250, 500, 0, -1, null, 'P1', 40, 200, 1.0, { platforms: flatPlats, groundY: 500 });
  assert.ok(f, 'Ognisko musi powstac');

  // Wymagane pola kontraktu
  for (const field of ['x', 'y', 'nx', 'ny', 'width', 'life', 'maxLife', 'intensity', 'surfaceAngle']) {
    assert.ok(typeof f[field] === 'number' && Number.isFinite(f[field]), `Pole ${field} musi byc skonczona liczba`);
  }
  assert.strictEqual(f.dead, false, 'Pole dead musi byc false');
  assert.strictEqual(hasFireHazardInBox(235, 470, 265, 505), true, 'hasFireHazardInBox musi wykryc aktywny ogien');

  // Weryfikacja integracji z botNavHeatmap.js
  const mockGraph = {
    nodeCount: 2,
    nodeX: new Float32Array([250, 1200]),
    nodeY: new Float32Array([500, 500]),
    edgeOffsets: new Int32Array([0, 0, 0]),
    edgeTargets: new Int32Array(0)
  };
  resetBotNavHeatmap('TEST_ARENA', 2);
  tickBotNavHeatmap(mockGraph, [], false, 60, null, { activeSurfaceFires });
  const hmBuf = getBotNavHeatmapBuffers();
  const heatAtFire = hmBuf.combatHeat[0];
  const heatFar = hmBuf.combatHeat[1];
  assert.ok(heatAtFire > 0, `botNavHeatmap musi podbic combatHeat w wezle z ogniem (heat=${heatAtFire})`);
  assert.strictEqual(heatFar, 0, 'Odlegly wezel bez ognia musi miec heat = 0');

  clearFlamethrowerState();
  assert.strictEqual(activeSurfaceFires.length, 0, 'clearFlamethrowerState musi wyczyscic activeSurfaceFires');
  assert.strictEqual(countActiveFireDrips(), 0, 'clearFlamethrowerState musi wyczyscic pule kropel');
  console.log(`PASS: TEST 5 zaliczony (heatAtFire=${heatAtFire.toFixed(3)}, kontrakt activeSurfaceFires zachowany).`);
}

console.log('\n[SUKCES] Wszystkie 5 testow regresyjnych test-fire-overhaul.js zaliczone!');
