// =========================================================================
// TEST-ARENA3-BARRELS.JS - REGRESJA BECZEK NA ARENIE 3 (FIZYKA, RENDERING, KOLIZJE)
// =========================================================================

import assert from 'node:assert';

globalThis.window = globalThis;
globalThis.innerWidth = 1280;
globalThis.innerHeight = 720;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.document = {
  createElement: () => ({
    getContext: () => null,
    width: 0,
    height: 0
  }),
  addEventListener: () => {},
  removeEventListener: () => {}
};
globalThis.Image = class {
  constructor() {
    this.naturalWidth = 512;
    this.naturalHeight = 704;
    this.width = 512;
    this.height = 704;
    this.complete = true;
    this.src = '';
    this.onload = null;
  }
  set src(val) {
    this._src = val;
    if (typeof this.onload === 'function') this.onload();
  }
  get src() {
    return this._src || '';
  }
};
globalThis.performance = { now: () => Date.now() };

const { hazardsState, createBarrelInstance, resetHazardsState } = await import('../js/hazards/state.js');
const {
  initHazardsForArena,
  updateHazards,
  damageBarrel,
  getBarrelSurfaceY
} = await import('../js/hazards/logic.js');
const { drawHazards, initBarrelSpritesheet } = await import('../js/hazards/renderer.js');
const { arena5State } = await import('../js/arenas/arena5/state.js');
globalThis.arena5State = arena5State;

const { resetArena, checkPlayerPlatformLanding } = await import('../js/obstacles.js');
const { setActiveArena } = await import('../js/arenas/index.js');
const {
  ARENA_3_BRIDGE_BLOCKS,
  ARENA_3_SNIPER_SLABS,
  ARENA_3_TOWER_BLOCKS,
  breakBridgeBlock,
  breakSniperSlab,
  breakTowerBlock
} = await import('../js/arenas/arena3/state.js');

initBarrelSpritesheet();

function createMockCtx(initialAlpha = 1, initialGco = 'source-over') {
  const stack = [];
  const drawCalls = [];
  const ctx = {
    canvas: { width: 1280, height: 720, clientWidth: 1280, clientHeight: 720 },
    globalAlpha: initialAlpha,
    globalCompositeOperation: initialGco,
    shadowBlur: 12,
    shadowColor: '#ff0000',
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    save() {
      stack.push({
        globalAlpha: ctx.globalAlpha,
        globalCompositeOperation: ctx.globalCompositeOperation,
        shadowBlur: ctx.shadowBlur,
        shadowColor: ctx.shadowColor
      });
    },
    restore() {
      const s = stack.pop();
      if (s) {
        ctx.globalAlpha = s.globalAlpha;
        ctx.globalCompositeOperation = s.globalCompositeOperation;
        ctx.shadowBlur = s.shadowBlur;
        ctx.shadowColor = s.shadowColor;
      }
    },
    translate() {},
    rotate() {},
    scale() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    ellipse() {},
    quadraticCurveTo() {},
    fill() {},
    stroke() {},
    fillRect(x, y, w, h) {
      drawCalls.push({ kind: 'fillRect', alpha: ctx.globalAlpha, gco: ctx.globalCompositeOperation, shadowBlur: ctx.shadowBlur, x, y, w, h });
    },
    strokeRect() {},
    drawImage() {
      drawCalls.push({ kind: 'drawImage', alpha: ctx.globalAlpha, gco: ctx.globalCompositeOperation, shadowBlur: ctx.shadowBlur });
    }
  };
  return { ctx, drawCalls, getStackDepth: () => stack.length };
}

console.log('--- TEST 1: Arena 3 beczki przez 120 klatek z aktywnym arena5State w tle ---');
{
  // Testujemy kilkukrotnie, aby objac lewy brzeg, prawy brzeg, polki i wieze
  for (let run = 0; run < 5; run++) {
    setActiveArena('arena-3');
    resetArena();
    resetHazardsState();
    initHazardsForArena('arena-3', 1200);

    assert.ok(hazardsState.barrels.length >= 4 && hazardsState.barrels.length <= 5, `Oczekiwano 4-5 beczek, got ${hazardsState.barrels.length}`);
    const initialPositions = hazardsState.barrels.map(b => ({ id: b.id, x: b.x, y: b.y }));

    for (let f = 0; f < 120; f++) {
      updateHazards(1 / 60, [], 1200);
      for (const b of hazardsState.barrels) {
        const midX = b.x + b.w * 0.5;
        assert.ok(midX <= 750 || midX >= 3650, `Beczka ${b.id} uciekla do strefy zabronionej (x=${b.x.toFixed(1)}, midX=${midX.toFixed(1)})!`);
        assert.notStrictEqual(Math.round(b.x), 1574, `Beczka ${b.id} nie moze zawisnac na x=1574 pod lewa rampa!`);
        assert.strictEqual(b.onGround, true, `Beczka ${b.id} powinna stac stabilnie na podlozu (klatka ${f})`);
        assert.strictEqual(b.vy, 0, `Beczka ${b.id} nie moze opadac przez teren (vy=${b.vy})`);
        const surfY = getBarrelSurfaceY(midX, b.y + b.h, 1200, 'arena-3');
        assert.ok(Math.abs((b.y + b.h) - surfY) <= 1.5, `Beczka ${b.id} powinna spoczywac dokladnie na powierzchni (bottom=${b.y + b.h}, surfY=${surfY})`);
      }
    }

    // Pozycje nie moga teleportowac sie na startowych polach
    for (let i = 0; i < hazardsState.barrels.length; i++) {
      assert.ok(Math.abs(hazardsState.barrels[i].x - initialPositions[i].x) < 1, 'Spoczywajace beczki nie powinny sie samoczynnie przesuwac ani teleportowac');
    }
  }
  console.log('PASS: Wszystkie beczki na Arenie 3 stabilne przez 120 klatek (brak 1574/3600 i wiszenia pod rampa).');
}

console.log('--- TEST 2: Brak przecieku arena5State na Arenach 2 i 3 ---');
{
  for (const aId of ['arena-2', 'arena-3']) {
    setActiveArena(aId);
    resetArena();
    resetHazardsState();
    hazardsState.currentArenaId = aId;

    const testX = (aId === 'arena-2') ? 2400 : 3900;
    const testY = (aId === 'arena-2') ? 1112 : 1162;
    const b = createBarrelInstance({ type: 'EXPLOSIVE', x: testX, y: testY });
    b.onGround = true;
    hazardsState.barrels.push(b);

    for (let f = 0; f < 30; f++) {
      updateHazards(1 / 60, [], 1200);
    }
    assert.ok(Math.abs(b.x - testX) < 5, `Na ${aId} beczka przy X=${testX} nie moze zderzac sie z niewidzialna sciana a5_wall_right (obecnie x=${b.x})`);
  }
  console.log('PASS: Areny 2 i 3 wolne od przecieku sciany Areny 5.');
}

console.log('--- TEST 3: Renderowanie wieloklatkowe (desktop + mobile 844x390 + overscroll + brudny globalAlpha) ---');
{
  setActiveArena('arena-3');
  resetArena();
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-3';

  const bLeft = createBarrelInstance({ type: 'EXPLOSIVE', x: 420, y: 1162 });
  const bRight = createBarrelInstance({ type: 'TOXIC', x: 3820, y: 1162 });
  bLeft.onGround = true;
  bRight.onGround = true;
  hazardsState.barrels.push(bLeft, bRight);

  const cameras = [
    { name: 'desktop-left', cam: { x: 0, y: 200, zoom: 0.6, viewWidth: 1280 / 0.6, viewHeight: 720 / 0.6 } },
    { name: 'desktop-right-overscroll', cam: { x: 2600, y: 200, zoom: 0.6, viewWidth: 1280 / 0.6, viewHeight: 720 / 0.6 } },
    { name: 'mobile-844x390-left-overscroll', cam: { x: -110, y: 740, zoom: 0.45, viewWidth: 844 / 0.45, viewHeight: 390 / 0.45 } },
    { name: 'mobile-844x390-right-overscroll', cam: { x: 2680, y: 740, zoom: 0.45, viewWidth: 844 / 0.45, viewHeight: 390 / 0.45 } }
  ];

  const dirtyAlphas = [0.0, 0.17, 0.42, 0.65, 1.0];
  for (const scenario of cameras) {
    for (let f = 0; f < 30; f++) {
      const preAlpha = dirtyAlphas[f % dirtyAlphas.length];
      const preGco = (f % 3 === 0) ? 'lighter' : 'source-over';
      const { ctx, drawCalls, getStackDepth } = createMockCtx(preAlpha, preGco);
      drawHazards(ctx, scenario.cam);

      assert.strictEqual(getStackDepth(), 0, `Stos ctx.save/restore musi pozostac wyrownany (${scenario.name})`);
      assert.strictEqual(ctx.globalAlpha, preAlpha, 'drawHazards nie moze nadpisac zewnetrznego ctx.globalAlpha');
      assert.strictEqual(ctx.globalCompositeOperation, preGco, 'drawHazards nie moze nadpisac zewnetrznego GCO');

      const imgDraws = drawCalls.filter(c => c.kind === 'drawImage');
      assert.strictEqual(imgDraws.length, 1, `Widoczna beczka musi rysowac sie w kazdej klatce w ${scenario.name} (klatka ${f})`);
      assert.strictEqual(imgDraws[0].alpha, 1.0, `Beczka musi miec wymuszone globalAlpha === 1.0 mimo wejsciowego alpha=${preAlpha}`);
      assert.strictEqual(imgDraws[0].gco, 'source-over', 'Beczka musi miec globalCompositeOperation === source-over');
      assert.strictEqual(imgDraws[0].shadowBlur, 0, 'Beczka musi miec shadowBlur === 0');
    }
  }
  console.log('PASS: Renderowanie beczek izolowane i 100% widoczne na desktopie, mobile 844x390 oraz w overscrollu.');
}

console.log('--- TEST 4: Zawalenie mostu / polki snajperskiej / wiezy zrzuca beczke oraz trafienie usuwa bez resztek ---');
{
  setActiveArena('arena-3');
  resetArena();
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-3';

  // Beczka na segmencie mostu, polce snajperskiej oraz podeście wieży
  const brBlock = ARENA_3_BRIDGE_BLOCKS[4];
  const bBridge = createBarrelInstance({ type: 'EXPLOSIVE', x: brBlock.x + 5, y: brBlock.y - 38 });
  bBridge.onGround = true;

  const slab = ARENA_3_SNIPER_SLABS[1];
  const bSlab = createBarrelInstance({ type: 'EXPLOSIVE', x: slab.x + 30, y: slab.y - 38 });
  bSlab.onGround = true;

  const towerBlock = ARENA_3_TOWER_BLOCKS[0];
  const bTower = createBarrelInstance({ type: 'ORDNANCE', x: towerBlock.x + 25, y: towerBlock.y - 38 });
  bTower.onGround = true;

  hazardsState.barrels.push(bBridge, bSlab, bTower);

  // Zniszczenie podpór
  breakBridgeBlock(brBlock, 0, 2, 0.1);
  breakSniperSlab(slab, 0, 2, 0.1);
  breakTowerBlock(towerBlock, 0, 2, 0.1);

  for (let f = 0; f < 10; f++) {
    updateHazards(1 / 60, [], 1200);
  }

  assert.strictEqual(bBridge.onGround, false, 'Po zniszczeniu mostu beczka nie moze wisiec w powietrzu');
  assert.ok(bBridge.y > brBlock.y - 38 + 5, 'Beczka z zawalonego mostu musi spasc pod wplywem grawitacji');
  assert.strictEqual(bSlab.onGround, false, 'Po zniszczeniu polki snajperskiej beczka musi spasc');
  assert.ok(bSlab.y > slab.y - 38 + 5, 'Beczka z polki snajperskiej musi spadac w dol');
  assert.strictEqual(bTower.onGround, false, 'Po zniszczeniu podestu wiezy beczka musi spasc');
  assert.ok(bTower.y > towerBlock.y - 38 + 5, 'Beczka z wiezy musi spadac w dol');

  // Trafienie i detonacja po 70ms lontu usuwaja beczke calkowicie bez pozostalosci
  const beforeLen = hazardsState.barrels.length;
  damageBarrel(bSlab, 999, null, 0, 0);
  for (let f = 0; f < 8; f++) {
    updateHazards(1 / 60, [], 1200);
  }
  assert.strictEqual(hazardsState.barrels.length, beforeLen - 1, 'Zdetonowana beczka musi zostac trwale usunieta z hazardsState.barrels');
  assert.ok(!hazardsState.barrels.includes(bSlab), 'Zdetonowana beczka nie moze pozostac w tablicy');
  console.log('PASS: Zawalenia konstrukcji poprawnie zrzucaja beczki, a trafienia usuwaja je bez wiszacych obiektow.');
}

console.log('--- TEST 5: Kolizja gracza z beczka (skok nad beczka i stanie na wierzchu) ---');
{
  setActiveArena('arena-3');
  resetArena();
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-3';

  const barrel = createBarrelInstance({ type: 'EXPLOSIVE', x: 500, y: 1162 });
  barrel.onGround = true;
  hazardsState.barrels.push(barrel);

  // Gracz opada z wyskoku na wierzch beczki (feet -> 1162)
  const player = {
    x: 501,
    y: 1162 - 70 + 2,
    w: 24,
    h: 70,
    vx: 3.0,
    vy: 2.5,
    onGround: false,
    isJumping: true
  };

  checkPlayerPlatformLanding(player, 1200);
  updateHazards(1 / 60, [player], 1200);

  assert.strictEqual(player.onGround, true, 'Gracz skaczacy na beczke powinien moc na niej stanac');
  assert.strictEqual(Math.round(player.y + player.h), 1162, 'Stopy gracza stojacego na beczce powinny spoczywac dokladnie na gornej krawedzi beczki (1162)');
  assert.strictEqual(Math.round(player.x), 501, 'Gracz stojacy/przeskakujacy nad gora beczki nie moze zostac odrzucony w bok');

  // Gracz przeskakujacy 3px nad beczka nie moze zahaczyc o jej bok
  const jumper = {
    x: 498,
    y: 1162 - 70 - 3,
    w: 24,
    h: 70,
    vx: 5.0,
    vy: -2.0,
    onGround: false,
    isJumping: true
  };
  updateHazards(1 / 60, [jumper], 1200);
  assert.strictEqual(jumper.x, 498, 'Skok nad wierzchem beczki nie moze cofac ani wypychac gracza poziomo');
  assert.strictEqual(jumper.vx, 5.0, 'Skok nad beczka musi zachowac predkosc pozioma gracza');
  console.log('PASS: Kolizja stania i przeskakiwania nad beczka dziala prawidlowo.');
}

console.log('=== WSZYSTKIE TESTY BECZEK NA ARENIE 3 ZAKONCZONE SUKCESEM ===');
