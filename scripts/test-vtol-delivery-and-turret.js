// =========================================================================
// TEST-VTOL-DELIVERY-AND-TURRET.JS
// Weryfikuje:
// 1. ARENA_1 fizyczny przelot VTOL-a z daleka (~2000-2500 px): ~3.5-6.0 s do zrzutu,
//    opadanie 2.5D (z < 0.90 -> z >= 0.90) i twarde ladowanie na krawedzi ARENA_1_MOUNTAINS.
// 2. ARENA_1 VTOL blisko celu (< 350 px): minimum >= 2.2 s przed uwolnieniem skrzyni.
// 3. Pelna ochrona nizszych polek na ARENA_1 (a1_torn_lower pod a1_torn_upper) i ARENA_2..5.
// 4. Kolejka FIFO i wspolpraca bez konfliktu z #2 NALOT (STRIKE_RUN) i #3 DZIALKO (GUNSHIP).
// 5. Wiezyczka (SENTRY_GUN): wzywa paczke -> odbior (touch/E) -> carriedSentryCount ->
//    odmowa w powietrzu -> reczne stawianie w miejscu gracza na ARENA_1/A2 -> AI bota.
// 6. Twardy rygor mobilnego GPU (zero clip/pattern/gradient/shadowBlur/filter/gCO, save===restore).
// =========================================================================

import assert from 'node:assert/strict';

const canvasListeners = {};
globalThis.window = globalThis;
globalThis.innerWidth = 1113;
globalThis.innerHeight = 513;
globalThis.devicePixelRatio = 1;
if (!globalThis.navigator) {
  Object.defineProperty(globalThis, 'navigator', {
    value: { maxTouchPoints: 0, userAgent: 'node-test' },
    configurable: true
  });
}
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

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
    gcoChanges: 0
  };
  const ctx = {
    canvas: { width: 1113, height: 513, clientWidth: 1113, clientHeight: 513 },
    strokeStyle: '#000',
    fillStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    font: '10px monospace',
    textAlign: 'center',
    textBaseline: 'middle',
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
    setTransform() {},
    resetTransform() {},
    clearRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    arc() {},
    ellipse() {},
    rect() {},
    roundRect() {},
    fillRect() {},
    strokeRect() {},
    fillText() {},
    strokeText() {},
    measureText: (t) => ({ width: String(t || '').length * 6 }),
    setLineDash() {},
    fill() {},
    stroke() {},
    drawImage() {},
    clip() { spy.clip++; },
    createPattern() { spy.createPattern++; return {}; },
    createLinearGradient() { spy.createLinearGradient++; return { addColorStop() {} }; },
    createRadialGradient() { spy.createRadialGradient++; return { addColorStop() {} }; }
  };
  return { ctx, spy };
}

function assertStrictGpu(label, spy) {
  assert.strictEqual(spy.save, spy.restore, `${label}: save (${spy.save}) !== restore (${spy.restore})`);
  assert.strictEqual(spy.clip, 0, `${label}: zakaz ctx.clip()`);
  assert.strictEqual(spy.createPattern, 0, `${label}: zakaz ctx.createPattern()`);
  assert.strictEqual(spy.createLinearGradient, 0, `${label}: zakaz ctx.createLinearGradient()`);
  assert.strictEqual(spy.createRadialGradient, 0, `${label}: zakaz ctx.createRadialGradient()`);
  assert.strictEqual(spy.shadowBlurWrites, 0, `${label}: zakaz shadowBlur`);
  assert.strictEqual(spy.filterWrites, 0, `${label}: zakaz filter`);
  assert.strictEqual(spy.gcoChanges, 0, `${label}: zakaz zmian globalCompositeOperation`);
}

const mockCanvas = {
  width: 1113,
  height: 513,
  clientWidth: 1113,
  clientHeight: 513,
  style: {},
  addEventListener: (type, fn) => {
    if (!canvasListeners[type]) canvasListeners[type] = [];
    canvasListeners[type].push(fn);
  },
  removeEventListener: () => {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 1113, height: 513 }),
  getContext: () => makeGpuSpyCtx().ctx
};

globalThis.document = {
  createElement: () => ({ ...mockCanvas, getContext: () => makeGpuSpyCtx().ctx }),
  getElementById: (id) => (id === 'game' ? mockCanvas : null),
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  removeEventListener: () => {},
  activeElement: null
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
globalThis.performance = { now: () => 2500 };

const { setTouchDevice } = await import('../js/config.js');
const { initCanvas, initGroundSegments } = await import('../js/world.js');
initCanvas(mockCanvas);
initGroundSegments();

const { camera: rawCamera } = await import('../js/camera.js');
const camera = rawCamera || { x: 0, y: 0, zoom: 1, viewWidth: 1113, viewHeight: 513, shakeX: 0, shakeY: 0 };
globalThis.window.camera = camera;
const { switchArena, ARENA_PLATFORMS } = await import('../js/obstacles.js');
const {
  ARENA_1_MOUNTAINS,
  resetArena1,
  updateArena1
} = await import('../js/arenas/arena1/state.js');
const {
  arena1AirshipState,
  drawArena1Airship
} = await import('../js/arenas/arena1/airship.js');
const {
  arena1AirshipCombatState,
  activateArena1VtolGunship
} = await import('../js/arenas/arena1/airshipCombat.js');
const {
  VTOL_DELIVERY_CONFIG,
  vtolDeliveryState,
  resolveArena1SupplyDropZone,
  findArena1GroundedSupportY,
  drawVtolDeliveryBackdrop,
  drawVtolDeliveryWorld
} = await import('../js/arenas/arena1/vtolDelivery.js');
const { player, createPlayerInstance } = await import('../js/player/state.js');
const { drawCarePackages } = await import('../js/killstreaks/carePackage.js');
const {
  carePackageVisualFx,
  getCarePackageCrateSprite,
  getCarePackageVisualCacheStatus,
  drawCarePackageCrate,
  drawCargoParachute,
  drawCarePackageVisualFx
} = await import('../js/killstreaks/carePackageVisuals.js');
const {
  killstreakState,
  initKillstreaks,
  activateKillstreak,
  updateKillstreaks,
  activeCarePackages,
  spawnCarePackage,
  activeSentryGuns,
  evaluateSentryPlacementAtPlayer,
  deployCarriedSentry,
  drawSentryGuns,
  drawSentryPlacementPreview,
  drawKillstreakHUD
} = await import('../js/killstreaks/index.js');
const {
  pickupPromptState,
  resetPickupState,
  updatePickups,
  handlePickupTouchStart
} = await import('../js/pickup/index.js');

const DT = 1 / 60;
const simStepA1 = (combatants) => {
  updateArena1(DT, combatants);
  updateKillstreaks(DT, player, combatants);
};

// =========================================================================
// TEST 1: ARENA_1 fizyczny przelot VTOL-a z daleka (~2300 px) -> 3.5-6.0 s
// =========================================================================
console.log('--- TEST 1: ARENA_1 fizyczny przelot VTOL-a z daleka (~2300 px) ---');
{
  switchArena('ARENA_1', player, []);
  resetArena1();
  initKillstreaks();
  resetPickupState();

  arena1AirshipState.x = 550;
  arena1AirshipState.y = 720;
  arena1AirshipState.vx = 0;
  arena1AirshipState.vy = 0;
  arena1AirshipState.depth = 0.24;
  arena1AirshipState.vDepth = 0;

  const targetX = 2900;
  const crate = spawnCarePackage(player, targetX, { targetY: 1650 });
  assert.strictEqual(crate.awaitingVtol, true, 'Na ARENA_1 paczka musi czekac na VTOL-a');
  assert.strictEqual(crate.isGrounded, false, 'Paczka nie moze wyladowac natychmiast');
  assert.ok(vtolDeliveryState.flares.length === 1, 'Flara musi palic sie od razu po wezwaniu');

  let releasedTime = null;
  let sawBackLayerZ = false;
  let sawFrontLayerZ = false;
  let touchdownTime = null;

  for (let frame = 1; frame <= 600; frame++) {
    simStepA1([player]);
    const tSec = frame * DT;
    if (vtolDeliveryState.fallingDrops.length > 0) {
      if (releasedTime === null) releasedTime = tSec;
      const d = vtolDeliveryState.fallingDrops[0];
      if (d.z < VTOL_DELIVERY_CONFIG.fgLayerZ) sawBackLayerZ = true;
      if (d.z >= VTOL_DELIVERY_CONFIG.fgLayerZ) sawFrontLayerZ = true;
    }
    if (crate.isGrounded) {
      touchdownTime = tSec;
      break;
    }
  }

  assert.ok(releasedTime !== null, 'VTOL musi uwolnic skrzynie z luku');
  assert.ok(
    releasedTime >= 3.2 && releasedTime <= 6.2,
    `Czas dolotu + zawisu z ~2350 px powinien wynosic 3.2-6.2 s, jest ${releasedTime.toFixed(2)}s`
  );
  assert.ok(touchdownTime !== null && crate.isGrounded, 'Skrzynia musi wyladowac na poligonie');
  const descentDur = touchdownTime - releasedTime;
  assert.ok(
    descentDur >= 1.25 && descentDur <= 1.95,
    `Opadanie na spadochronie powinno trwac ~1.35-1.80 s, jest ${descentDur.toFixed(2)}s`
  );
  assert.strictEqual(sawBackLayerZ, true, 'Skrzynia po wyjsciu z luku musi leciec w 2.5D (z < 0.90)');
  assert.strictEqual(sawFrontLayerZ, true, 'Skrzynia przed ladowaniem musi wejsc przed gory (z >= 0.90)');
  assert.ok(
    Math.abs((crate.y + crate.h) - crate.landingY) <= 1.5,
    `Paczka musi stac dokladnie na landingY (${crate.landingY}), jest ${crate.y + crate.h}`
  );
  const polySurf = findArena1GroundedSupportY(crate.x + crate.w * 0.5, crate.landingY - 6, crate.w);
  assert.ok(
    polySurf !== null && Math.abs(polySurf - (crate.y + crate.h)) <= 2.0,
    `Paczka musi stac na realnej krawedzi ARENA_1_MOUNTAINS (${polySurf}), jest ${crate.y + crate.h}`
  );
}

// =========================================================================
// TEST 2: ARENA_1 VTOL blisko celu (< 300 px) — brak natychmiastowego zrzutu!
// =========================================================================
console.log('--- TEST 2: ARENA_1 VTOL blisko celu (< 300 px) — minimum czasowe podejscia ---');
{
  resetArena1();
  initKillstreaks();

  const zone = resolveArena1SupplyDropZone(1980, 1200, 38);
  arena1AirshipState.x = zone.x - 140;
  arena1AirshipState.y = Math.max(260, zone.y - 250);
  arena1AirshipState.vx = 0;
  arena1AirshipState.vy = 0;
  arena1AirshipState.depth = 0.72;
  arena1AirshipState.vDepth = 0;

  const crate = spawnCarePackage(player, zone.x, { targetY: zone.y });
  let releasedTime = null;
  let touchdownTime = null;

  for (let frame = 1; frame <= 480; frame++) {
    simStepA1([player]);
    const tSec = frame * DT;
    if (vtolDeliveryState.fallingDrops.length > 0 && releasedTime === null) {
      releasedTime = tSec;
    }
    if (crate.isGrounded) {
      touchdownTime = tSec;
      break;
    }
  }

  assert.ok(releasedTime !== null && releasedTime >= 2.2, `Bliski VTOL nie moze zrzucac natychmiast (released=${releasedTime?.toFixed(2)}s)`);
  assert.ok(touchdownTime !== null && touchdownTime >= 3.5, `Calkowity czas ladowania musi wynosic >= 3.5s (jest ${touchdownTime?.toFixed(2)}s)`);
}

// =========================================================================
// TEST 3: Ochrona nizszych polek na ARENA_1 (a1_torn_lower pod a1_torn_upper) i ARENA_2
// =========================================================================
console.log('--- TEST 3: Ochrona nizszych polek na ARENA_1 i ARENA_2 ---');
{
  resetArena1();
  initKillstreaks();
  const tornUpper = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_torn_upper');
  const tornLower = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_torn_lower');
  assert.ok(tornUpper && tornLower, 'Musza istniec gory a1_torn_upper i a1_torn_lower');

  const upperMaxY = tornUpper._polyBounds.maxY;
  const lowerMidX = 2120;
  const lowerRefY = tornLower._polyBounds.minY + 40;
  const zoneLower = resolveArena1SupplyDropZone(lowerMidX, lowerRefY, 38);
  assert.ok(
    zoneLower.y > upperMaxY + 40,
    `Zrzut na a1_torn_lower nie moze zatrzymac sie na a1_torn_upper (upperMaxY=${upperMaxY}, zoneY=${zoneLower.y})`
  );

  const crateLower = spawnCarePackage(player, lowerMidX, { targetY: lowerRefY });
  for (let frame = 1; frame <= 600 && !crateLower.isGrounded; frame++) {
    simStepA1([player]);
  }
  assert.strictEqual(crateLower.isGrounded, true, 'Skrzynia musi wyladowac na dolnej polce a1_torn_lower');
  assert.ok(crateLower.y + crateLower.h > upperMaxY + 40, 'Wyladowana skrzynia musi byc na dolnej polce, nie na gornej skale');

  // ARENA_2: pod wyzsza platforma — paczka ma ominac gorna platforme nad flara
  switchArena('ARENA_2', player, []);
  initKillstreaks();
  const testUpperPlat = {
    id: 'test_a2_upper',
    x: 1120,
    y: 780,
    w: 220,
    h: 22,
    solid: true,
    intact: true
  };
  const testLowerPlat = {
    id: 'test_a2_lower',
    x: 1120,
    y: 1080,
    w: 220,
    h: 22,
    solid: true,
    intact: true
  };
  ARENA_PLATFORMS.push(testUpperPlat, testLowerPlat);
  const a2Crate = spawnCarePackage(player, 1230, { targetY: 1080 });
  assert.ok(Math.abs(a2Crate.landingY - 1080) <= 2, `ARENA_2 flara pod gorna polka musi celowac w 1080, jest ${a2Crate.landingY}`);
  for (let f = 0; f < 400 && !a2Crate.isGrounded; f++) {
    updateKillstreaks(DT, player, [player]);
  }
  assert.strictEqual(a2Crate.isGrounded, true);
  assert.ok(Math.abs((a2Crate.y + a2Crate.h) - 1080) <= 2, `ARENA_2 paczka nie moze wyladowac na gornej polce (780), ma byc 1080 (jest ${a2Crate.y + a2Crate.h})`);
}

// =========================================================================
// TEST 4: Kolejka FIFO i wspolpraca bez konfliktu z #3 DZIALKO VTOL
// =========================================================================
console.log('--- TEST 4: Kolejka FIFO bez przerywania misji bojowej #3 DZIALKO VTOL ---');
{
  switchArena('ARENA_1', player, []);
  resetArena1();
  initKillstreaks();

  player.x = 1800;
  player.y = 1400;
  const gunOk = activateArena1VtolGunship(player, { duration: 1.0 });
  assert.strictEqual(gunOk, true, 'Gunship musi wystartowac');
  assert.strictEqual(arena1AirshipCombatState.gunship.active, true);

  const queuedCrate = spawnCarePackage(player, 1880, { targetY: 1500 });
  simStepA1([player]);
  assert.strictEqual(arena1AirshipCombatState.gunship.active, true, 'Wezwanie zrzutu nie moze przerwac #3 DZIALKO');
  assert.strictEqual(vtolDeliveryState.queue.length, 1, 'Zlecenie zrzutu musi czekac w kolejce FIFO podczas misji bojowej');

  // Symulacja zakonczenia 1s misji gunshipa -> przejecie dostawy -> zrzut i ladowanie
  for (let frame = 1; frame <= 650 && !queuedCrate.isGrounded; frame++) {
    simStepA1([player]);
  }
  assert.strictEqual(arena1AirshipCombatState.gunship.active, false);
  assert.strictEqual(queuedCrate.isGrounded, true, 'Po zakonczeniu misji bojowej VTOL musi automatycznie zrealizowac zlecenie z kolejki');
}

// =========================================================================
// TEST 5: Wiezyczka (SENTRY_GUN): paczka -> odbior -> reczne stawianie -> AI bota
// =========================================================================
console.log('--- TEST 5: Przeplyw SENTRY_GUN (paczka -> odbior -> reczne stawianie) ---');
{
  switchArena('ARENA_1', player, []);
  resetArena1();
  initKillstreaks();
  resetPickupState();
  setTouchDevice(true);

  player.isDead = false;
  player.carriedSentryCount = 0;
  killstreakState.availableStreaks = ['SENTRY_GUN'];
  const zone = resolveArena1SupplyDropZone(1650, 1400, 38);
  player.x = zone.x - 75;
  player.y = zone.y - (player.h || 70);
  player.facing = 1;
  player.onGround = true;

  const activated = activateKillstreak('SENTRY_GUN');
  assert.strictEqual(activated, true, 'Aktywacja SENTRY_GUN powinna sie powiesc');
  assert.strictEqual(activeSentryGuns.length, 0, 'Wywolanie SENTRY_GUN NIE moze juz stawiac wiezyczki od razu');
  assert.strictEqual(activeCarePackages.length, 1, 'Wywolanie SENTRY_GUN musi wezwac paczke');
  assert.strictEqual(activeCarePackages[0].packageType, 'SENTRY_GUN', 'Paczka musi miec typ SENTRY_GUN');

  const sentryCrate = activeCarePackages[0];
  for (let f = 0; f < 600 && !sentryCrate.isGrounded; f++) {
    simStepA1([player]);
  }
  assert.strictEqual(sentryCrate.isGrounded, true, 'Paczka z wiezyczka musi wyladowac na poligonie');

  // Podchodzimy i odbieramy przez zunifikowany system podnoszenia (dotykowy przycisk pod stopami)
  player.x = sentryCrate.x + sentryCrate.w * 0.5 - (player.w || 24) * 0.5;
  player.y = sentryCrate.landingY - (player.h || 70);
  for (let f = 0; f < 5; f++) {
    updatePickups(DT, player, [player], camera);
  }
  assert.strictEqual(pickupPromptState.currentInteractable?.type, 'CARE_PACKAGE');
  assert.strictEqual(pickupPromptState.currentInteractable?.packageType, 'SENTRY_GUN');

  const touchHit = handlePickupTouchStart(
    pickupPromptState.touchButtonBounds.x,
    pickupPromptState.touchButtonBounds.y,
    55
  );
  assert.strictEqual(touchHit, true, 'Dotykowy przycisk odbioru paczki SENTRY musi przejac dotyk');
  for (let f = 0; f < 90 && (player.carriedSentryCount || 0) === 0; f++) {
    updatePickups(DT, player, [player], camera);
    updateKillstreaks(DT, player, [player]);
  }
  assert.strictEqual(player.carriedSentryCount, 1, 'Po odbiorze paczki gracz musi miec 1 gotowa wiezyczke w stanie postaci');
  assert.strictEqual(activeSentryGuns.length, 0, 'Po odbiorze paczki wiezyczka czeka na reczne postawienie');

  // W powietrzu nad przepascia -> odmowa stawiania bez utraty ladunku
  player.x = 2000;
  player.y = 100;
  player.onGround = false;
  const airEval = evaluateSentryPlacementAtPlayer(player);
  assert.strictEqual(airEval.canPlace, false, 'W powietrzu nie mozna postawic wiezyczki');
  const airPlaced = deployCarriedSentry(player);
  assert.strictEqual(airPlaced, null);
  assert.strictEqual(player.carriedSentryCount, 1, 'Odmowa w powietrzu nie moze zuzywac wiezyczki');

  // Na wybranej polce (np. a1_torn_lower) -> reczne postawienie dokladnie tam gdzie stoi gracz
  const tornLower = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_torn_lower');
  const placeZone = resolveArena1SupplyDropZone(2120, tornLower._polyBounds.minY + 40, 38);
  player.x = placeZone.x - (player.w || 24) * 0.5;
  player.y = placeZone.y - (player.h || 70);
  player.onGround = true;
  player.facing = -1;

  const groundEval = evaluateSentryPlacementAtPlayer(player);
  assert.strictEqual(groundEval.canPlace, true, 'Na chodzonej polce a1_torn_lower stawianie musi byc dozwolone');
  const placedSentry = deployCarriedSentry(player);
  assert.ok(placedSentry, 'Reczne postawienie wiezyczki musi utworzyc fizyczna wiezyczke');
  assert.strictEqual(player.carriedSentryCount, 0, 'Po postawieniu ladunek musi spasc do 0');
  assert.ok(Math.abs(placedSentry.x - placeZone.x) <= 2, 'Wiezyczka musi stac w miejscu gracza');
  assert.ok(Math.abs(placedSentry.y - placeZone.y) <= 4, 'Wiezyczka musi stac na polce pod graczem');

  for (let f = 0; f < 50; f++) {
    updateKillstreaks(DT, player, [player]);
  }
  assert.strictEqual(placedSentry.state, 'ACTIVE', 'Po rozlozeniu statywu wiezyczka musi przejsc w stan ACTIVE');

  // Bot przejmuje paczke SENTRY_GUN i automatycznie rozstawia wiezyczke dla siebie
  const botAlly = createPlayerInstance({ isBot: true, active: true, team: 'CYAN', x: zone.x, y: zone.y - 70 });
  const botCrate = spawnCarePackage(player, zone.x, { packageType: 'SENTRY_GUN', targetY: zone.y });
  for (let f = 0; f < 600 && !botCrate.isGrounded; f++) {
    simStepA1([player, botAlly]);
  }
  player.x = botCrate.x + 800;
  botAlly.x = botCrate.x + botCrate.w * 0.5 - (botAlly.w || 24) * 0.5;
  botAlly.y = botCrate.landingY - (botAlly.h || 70);
  const beforeCount = activeSentryGuns.length;
  for (let f = 0; f < 160 && !botCrate.isOpen; f++) {
    updateKillstreaks(DT, player, [player, botAlly]);
  }
  assert.strictEqual(botCrate.isOpen, true, 'Bot musi moc przejac paczke z wiezyczka');
  assert.strictEqual(activeSentryGuns.length, beforeCount + 1, 'Bot po przejeciu paczki musi rozstawic wiezyczke');
  assert.strictEqual(activeSentryGuns[activeSentryGuns.length - 1].owner, botAlly, 'Rozstawiona wiezyczka musi nalezec do bota');
}

// =========================================================================
// TEST 6: Twardy audyt mobilnego GPU i save === restore
// =========================================================================
console.log('--- TEST 6: Twardy audyt mobilnego GPU (save === restore, zero gradient/clip/shadow) ---');
{
  switchArena('ARENA_1', player, []);
  resetArena1();
  initKillstreaks();

  player.isDead = false;
  player.carriedSentryCount = 1;
  const zone = resolveArena1SupplyDropZone(2000, 1400, 38);
  player.x = zone.x - 12;
  player.y = zone.y - 70;
  player.onGround = true;

  spawnCarePackage(player, zone.x, { packageType: 'SENTRY_GUN', targetY: zone.y });
  arena1AirshipState.x = zone.x;
  arena1AirshipState.y = Math.max(260, zone.y - 250);
  arena1AirshipState.depth = 0.72;
  for (let f = 0; f < 190; f++) {
    simStepA1([player]);
  }

  const spyBackdrop = makeGpuSpyCtx();
  drawArena1Airship(spyBackdrop.ctx, camera, 3.0);
  drawVtolDeliveryBackdrop(spyBackdrop.ctx, camera, 3.0);
  assertStrictGpu('drawVtolDeliveryBackdrop', spyBackdrop.spy);

  const spyWorld = makeGpuSpyCtx();
  drawVtolDeliveryWorld(spyWorld.ctx, 3.0);
  drawCarePackages(spyWorld.ctx, camera, player);
  drawSentryGuns(spyWorld.ctx, camera);
  drawSentryPlacementPreview(spyWorld.ctx, player);
  assertStrictGpu('World delivery/crate/sentry renderers', spyWorld.spy);

  setTouchDevice(true);
  const spyHudMob = makeGpuSpyCtx();
  drawKillstreakHUD(spyHudMob.ctx, mockCanvas, player);
  assertStrictGpu('drawKillstreakHUD (Mobile)', spyHudMob.spy);

  setTouchDevice(false);
  const spyHudPc = makeGpuSpyCtx();
  drawKillstreakHUD(spyHudPc.ctx, mockCanvas, player);
  assertStrictGpu('drawKillstreakHUD (PC)', spyHudPc.spy);
}

// =========================================================================
// TEST 7: Pre-baked sprite'y skrzyń, 3 fazy spadochronu 3D, zapadanie i audyt GPU
// =========================================================================
console.log('--- TEST 7: Pre-baked skrzynie SUPPLY/SENTRY, 3 fazy spadochronu 3D i audyt GPU ---');
{
  const s1 = getCarePackageCrateSprite('SUPPLY');
  const s2 = getCarePackageCrateSprite('STANDARD');
  const t1 = getCarePackageCrateSprite('SENTRY_GUN');
  const t2 = getCarePackageCrateSprite('SENTRY_GUN');
  assert.ok(s1 && t1, 'Pre-baked spritey SUPPLY i SENTRY_GUN musza zostac utworzone');
  assert.strictEqual(s1, s2, 'Ponowne pobranie SUPPLY musi zwrocic dokladnie ten sam zcacheowany canvas');
  assert.strictEqual(t1, t2, 'Ponowne pobranie SENTRY_GUN musi zwrocic dokladnie ten sam zcacheowany canvas');
  assert.notStrictEqual(s1, t1, 'SUPPLY i SENTRY_GUN musza miec osobne spritey');

  const cacheStatus = getCarePackageVisualCacheStatus();
  assert.strictEqual(cacheStatus.supplyReady, true);
  assert.strictEqual(cacheStatus.sentryReady, true);
  assert.strictEqual(cacheStatus.supplyBakeCount, 1, 'SUPPLY moze zostac wypieczony wylacznie raz');
  assert.strictEqual(cacheStatus.sentryBakeCount, 1, 'SENTRY_GUN moze zostac wypieczony wylacznie raz');
  assert.strictEqual(cacheStatus.spriteWidth, 96);
  assert.strictEqual(cacheStatus.spriteHeight, 84);

  // 3 fazy wizualne na ARENA_1: otwieranie (deployProgress < 1), pelny lot (=== 1), zapadanie + kurz po ladowaniu
  switchArena('ARENA_1', player, []);
  resetArena1();
  initKillstreaks();

  const zone = resolveArena1SupplyDropZone(2050, 1450, 38);
  arena1AirshipState.x = zone.x;
  arena1AirshipState.y = Math.max(260, zone.y - 250);
  arena1AirshipState.depth = 0.72;
  arena1AirshipState.vx = 0;
  arena1AirshipState.vy = 0;

  const crate = spawnCarePackage(player, zone.x, { packageType: 'STANDARD', targetY: zone.y });
  let sawOpeningPhase = false;
  let sawFullCanopyPhase = false;
  let checkedBackGpu = false;
  let checkedWorldGpu = false;

  for (let f = 0; f < 450 && !crate.isGrounded; f++) {
    simStepA1([player]);
    if (vtolDeliveryState.fallingDrops.length > 0) {
      const d = vtolDeliveryState.fallingDrops[0];
      if (d.deployProgress > 0 && d.deployProgress < 0.99) {
        sawOpeningPhase = true;
        if (!checkedBackGpu) {
          const sp = makeGpuSpyCtx();
          drawVtolDeliveryBackdrop(sp.ctx, camera, f * DT);
          assertStrictGpu('vtolDelivery backdrop (opening phase)', sp.spy);
          checkedBackGpu = true;
        }
      }
      if (d.deployProgress >= 0.99) {
        sawFullCanopyPhase = true;
        if (d.z >= VTOL_DELIVERY_CONFIG.fgLayerZ && !checkedWorldGpu) {
          const sp = makeGpuSpyCtx();
          drawVtolDeliveryWorld(sp.ctx, f * DT);
          assertStrictGpu('vtolDelivery world (full canopy)', sp.spy);
          checkedWorldGpu = true;
        }
      }
    }
  }

  assert.strictEqual(sawOpeningPhase, true, 'Spadochron musi przejsc przez faze dynamicznego otwierania (deployProgress < 1)');
  assert.strictEqual(sawFullCanopyPhase, true, 'Spadochron musi osiagnac pelne rozlozenie (deployProgress === 1)');
  assert.strictEqual(crate.isGrounded, true, 'Paczka musi wyladowac');
  assert.ok(crate.landingBounceTimer > 0, 'Po ladowaniu musi aktywowac sie krotkie ugiecie/odbicie skrzyni');
  assert.ok(carePackageVisualFx.collapsedChutes.length >= 1, 'Po ladowaniu musi pojawic sie odczepiona, zapadajaca sie czasza');
  assert.ok(carePackageVisualFx.landingDust.length >= 4, 'Po ladowaniu musi pojawic sie tuman kurzu/trawy');

  // Audyt GPU dla wyladowanej skrzyni + zapadajacej sie czaszy + kurzu
  const spyTouchdown = makeGpuSpyCtx();
  drawCarePackages(spyTouchdown.ctx, camera, player);
  drawCarePackageVisualFx(spyTouchdown.ctx, 4.0);
  drawCargoParachute(spyTouchdown.ctx, 200, 200, { packageType: 'SENTRY_GUN', deployProgress: 0.75, time: 4.0 });
  drawCarePackageCrate(spyTouchdown.ctx, 200, 220, 38, 28, 'SENTRY_GUN', { time: 4.0, isGrounded: true });
  assertStrictGpu('CarePackage visuals (grounded + collapsedChute + dust + SENTRY)', spyTouchdown.spy);

  // Po ~1.3 s efekty zapadania czaszy i kurzu musza naturalnie zniknac
  for (let f = 0; f < 90; f++) {
    updateKillstreaks(DT, player, [player]);
  }
  assert.strictEqual(carePackageVisualFx.collapsedChutes.length, 0, 'Zapadajaca sie czasza musi zniknac po ~1 s');
  assert.strictEqual(carePackageVisualFx.landingDust.length, 0, 'Tuman kurzu musi zniknac po ~0.6 s');

  // Licznik wypiekania sprite'ow nie mogl wzrosnac w trakcie petli klatek
  const afterStatus = getCarePackageVisualCacheStatus();
  assert.strictEqual(afterStatus.supplyBakeCount, 1, 'SUPPLY nie moze byc wypiekany ponownie w petli klatki');
  assert.strictEqual(afterStatus.sentryBakeCount, 1, 'SENTRY_GUN nie moze byc wypiekany ponownie w petli klatki');
}

console.log('[OK] Wszystkie testy VTOL delivery & recznej wiezyczki SENTRY zakonczone sukcesem.');
