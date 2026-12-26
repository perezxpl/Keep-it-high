// =========================================================================
// TEST-BARREL-MECHANICS.JS - REGRESJA 5 MECHANIK WYBUCHOWYCH BECZEK
// 1. spawnSafeTimer (30 kl. / 0.5 s ochrony po spawnie/respawnie)
// 2. Hybryda dwustopniowa przy upadku (<100 / 100-240 / >=240 px + 1 strzal)
// 3. Automatyczne czyszczenie zakrytych tuneli Areny 2 (lont <= 36 kl.)
// 4. Taktyczny knockback od strzalow + inwalidacja _restValid
// 5. Respawn po 40 s (2400 kl.) z ochrona strefy 150 px
// 6. Kolejność warstw renderowania (drawBarrels < fg < drawBarrelTunnelWarnings)
// =========================================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';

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
  }
};
globalThis.performance = { now: () => 1000 };

const { hazardsState, createBarrelInstance, resetHazardsState } = await import('../js/hazards/state.js');
const {
  initHazardsForArena,
  updateHazards,
  damageBarrel,
  detonateBarrel
} = await import('../js/hazards/logic.js');
const { setActiveArena } = await import('../js/arenas/index.js');
const { ARENA_PLATFORMS } = await import('../js/obstacles/state.js');
const {
  BARREL_FALL_MEDIUM_PX,
  BARREL_FALL_HIGH_PX,
  BARREL_MEDIUM_FUSE_SEC,
  BARREL_TUNNEL_FUSE_SEC,
  BARREL_SPAWN_SAFE_FRAMES,
  BARREL_SPAWN_FADE_FRAMES,
  BARREL_RESPAWN_FRAMES,
  BARREL_SHOT_MAX_VX,
  isPointInCoveredTunnel,
  registerBarrelRespawnSlot
} = await import('../js/hazards/barrelMechanics.js');
const { drawBarrels, drawBarrelTunnelWarnings } = await import('../js/hazards/renderer.js');

const DT = 1 / 60;

function withFlatPlatform(id, x, y, w, fn) {
  const plat = { id, x, y, w, h: 40, solid: true, isPlatform: true, intact: true };
  ARENA_PLATFORMS.push(plat);
  try {
    fn(plat);
  } finally {
    const idx = ARENA_PLATFORMS.indexOf(plat);
    if (idx !== -1) ARENA_PLATFORMS.splice(idx, 1);
  }
}

function makeGpuSpyCtx() {
  const counts = {
    save: 0, restore: 0, clip: 0, createPattern: 0,
    createLinearGradient: 0, createRadialGradient: 0,
    shadowBlurGt0: 0, filterSet: 0, nonSourceOverGCO: 0, drawCalls: 0
  };
  let _sb = 0, _f = 'none', _gco = 'source-over';
  const ctx = {
    canvas: { width: 1280, height: 720, clientWidth: 1280, clientHeight: 720 },
    globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, shadowColor: 'transparent',
    get shadowBlur() { return _sb; },
    set shadowBlur(v) { _sb = v; if (v > 0) counts.shadowBlurGt0++; },
    get filter() { return _f; },
    set filter(v) { _f = v; if (v && v !== 'none') counts.filterSet++; },
    get globalCompositeOperation() { return _gco; },
    set globalCompositeOperation(v) { _gco = v; if (v && v !== 'source-over') counts.nonSourceOverGCO++; },
    save: () => { counts.save++; },
    restore: () => { counts.restore++; },
    translate: () => {}, rotate: () => {}, scale: () => {},
    clip: () => { counts.clip++; },
    createPattern: () => { counts.createPattern++; return {}; },
    createLinearGradient: () => { counts.createLinearGradient++; return { addColorStop: () => {} }; },
    createRadialGradient: () => { counts.createRadialGradient++; return { addColorStop: () => {} }; },
    beginPath: () => {}, closePath: () => {}, moveTo: () => {}, lineTo: () => {},
    quadraticCurveTo: () => {}, arc: () => {}, ellipse: () => {},
    fill: () => { counts.drawCalls++; },
    stroke: () => { counts.drawCalls++; },
    fillRect: () => { counts.drawCalls++; },
    strokeRect: () => { counts.drawCalls++; },
    drawImage: () => { counts.drawCalls++; }
  };
  return { ctx, counts };
}

console.log('--- TEST 1: spawnSafeTimer chroni beczke przez 30 klatek po spawnie ---');
withFlatPlatform('bm_test_safe', 400, 600, 220, () => {
  setActiveArena('arena-2');
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';

  const b = createBarrelInstance({ id: 'safe_drop', type: 'EXPLOSIVE', x: 495, y: 600 - 38 - 180 });
  b.onGround = false;
  assert.strictEqual(b.spawnSafeTimer, BARREL_SPAWN_SAFE_FRAMES, 'Nowa beczka musi miec spawnSafeTimer = 30');
  hazardsState.barrels.push(b);

  // Spadek 180 px konczy sie przed uplywem 30 kl. (~26 kl.) -> zero lontu i zero detonacji
  for (let f = 0; f < 30; f++) updateHazards(DT, [], 2400);
  assert.strictEqual(b.isDead, false, 'Beczka w oknie spawnSafeTimer nie moze wybuchnac przy ladowaniu');
  assert.strictEqual(b.fuseTimer, 0, 'Beczka w oknie spawnSafeTimer nie moze odpalic lontu przy ladowaniu');
  assert.strictEqual(b.cracked, false, 'Beczka w oknie spawnSafeTimer nie moze sie rozszczelnic');
  console.log('PASS: spawnSafeTimer chroni beczke podczas ukladania po spawnie.');
});

console.log('--- TEST 2: Hybryda dwustopniowa przy upadku (60 px / 160 px / 280 px) ---');
withFlatPlatform('bm_test_fall', 400, 600, 260, () => {
  setActiveArena('arena-2');
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';

  // 2a. Maly spadek (60 px < 100 px) -> normalne ladowanie bez zaplonu
  const lowB = createBarrelInstance({ id: 'fall_low', type: 'EXPLOSIVE', x: 500, y: 600 - 38 - 60 });
  lowB.spawnSafeTimer = 0;
  lowB.onGround = false;
  hazardsState.barrels.push(lowB);
  for (let f = 0; f < 30; f++) updateHazards(DT, [], 2400);
  assert.strictEqual(lowB.isDead, false, 'Spadek 60 px nie moze detonowac beczki');
  assert.strictEqual(lowB.fuseTimer, 0, 'Spadek 60 px nie moze odpalic lontu');
  assert.strictEqual(lowB.cracked, false, 'Spadek 60 px nie moze rozszczelnic beczki');

  // 2b. Sredni spadek (160 px w [100, 240)) -> rozszczelnienie + lont ~0.9 s (54 kl.)
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';
  const midB = createBarrelInstance({ id: 'fall_mid', type: 'EXPLOSIVE', x: 500, y: 600 - 38 - 160 });
  midB.spawnSafeTimer = 0;
  midB.onGround = false;
  hazardsState.barrels.push(midB);
  let landedFrame = -1;
  for (let f = 0; f < 45; f++) {
    updateHazards(DT, [], 2400);
    if (midB.cracked && landedFrame === -1) landedFrame = f;
  }
  assert.ok(landedFrame >= 0, 'Spadek 160 px musi rozszczelnic beczke');
  assert.strictEqual(midB.isDead, false, 'Rozszczelniona beczka nie moze wybuchnac natychmiast przy upadku 160 px');
  assert.ok(midB.fuseTimer > 0 && midB.fuseTimer <= BARREL_MEDIUM_FUSE_SEC, `Lont sredniego upadku musi byc <= ${BARREL_MEDIUM_FUSE_SEC}s, jest ${midB.fuseTimer}`);

  // Pojedynczy lekki strzal detonuje rozszczelniona beczke natychmiast (w nastepnej klatce)
  damageBarrel(midB, 5, null, 30, 0);
  updateHazards(DT, [], 2400);
  assert.strictEqual(midB.isDead, true, 'Pojedynczy strzal musi natychmiast zdetonowac rozszczelniona beczke');

  // 2c. Duzy spadek (280 px >= 240 px) -> natychmiastowa detonacja w klatce uderzenia
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';
  const highB = createBarrelInstance({ id: 'fall_high', type: 'EXPLOSIVE', x: 500, y: 600 - 38 - 280 });
  highB.spawnSafeTimer = 0;
  highB.onGround = false;
  hazardsState.barrels.push(highB);
  for (let f = 0; f < 40 && !highB.isDead; f++) updateHazards(DT, [], 2400);
  assert.strictEqual(highB.isDead, true, `Spadek 280 px (>= ${BARREL_FALL_HIGH_PX} px) musi zdetonowac beczke przy uderzeniu`);
  console.log(`PASS: Hybryda upadkow OK (progi: ${BARREL_FALL_MEDIUM_PX}/${BARREL_FALL_HIGH_PX} px, lont: ${BARREL_MEDIUM_FUSE_SEC.toFixed(2)} s).`);
});

console.log('--- TEST 3: Automatyczne czyszczenie zakrytych tuneli Areny 2 ---');
{
  setActiveArena('arena-2');
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';

  // Wnetrze tunelu DW-H1: x=400, y=780
  assert.strictEqual(isPointInCoveredTunnel(400, 780, 'arena-2'), true, 'Punkt (400, 780) musi lezec w tunelu DW-H1');
  assert.strictEqual(isPointInCoveredTunnel(400, 780, 'arena-3'), false, 'Arena 3 nie ma tuneli Areny 2 (early-out)');

  const tunB = createBarrelInstance({ id: 'tunnel_barrel', type: 'EXPLOSIVE', x: 400 - 13, y: 780 - 19 });
  tunB.spawnSafeTimer = 0;
  tunB.onGround = true;
  hazardsState.barrels.push(tunB);

  updateHazards(DT, [], 2400);
  assert.strictEqual(tunB.inCoveredTunnel, true, 'Beczka w tunelu musi ustawic inCoveredTunnel = true');
  assert.ok(tunB.fuseTimer > 0 && tunB.fuseTimer <= BARREL_TUNNEL_FUSE_SEC, `Lont tunelowy musi byc <= ${BARREL_TUNNEL_FUSE_SEC}s`);

  // GPU spy dla znacznika ostrzegawczego nad fg
  const spy = makeGpuSpyCtx();
  drawBarrelTunnelWarnings(spy.ctx, { x: 0, y: 0, zoom: 1, viewWidth: 1280, viewHeight: 1200 });
  assert.strictEqual(spy.counts.save, spy.counts.restore, 'drawBarrelTunnelWarnings musi balansowac save/restore');
  assert.strictEqual(
    spy.counts.clip + spy.counts.createPattern + spy.counts.createLinearGradient +
    spy.counts.createRadialGradient + spy.counts.shadowBlurGt0 + spy.counts.filterSet +
    spy.counts.nonSourceOverGCO,
    0,
    'drawBarrelTunnelWarnings musi uzywac 0 zakazanych operacji mobilnego GPU'
  );
  assert.ok(spy.counts.drawCalls >= 4, 'drawBarrelTunnelWarnings musi narysowac znacznik ostrzegawczy');

  // Po <= 36 klatkach tunel jest wyczyszczony
  for (let f = 0; f < 40 && !tunB.isDead; f++) updateHazards(DT, [], 2400);
  assert.strictEqual(tunB.isDead, true, 'Beczka w tunelu musi eksplodowac i wyczyscic przejscie');

  // Losowy start rundy na Arenie 2 nie moze spawnowac beczek w zakrytych tunelach
  resetHazardsState();
  hazardsState.currentArenaId = null;
  initHazardsForArena('arena-2', 2400);
  for (const b of hazardsState.barrels) {
    assert.strictEqual(
      isPointInCoveredTunnel(b.x + b.w * 0.5, b.y + b.h * 0.5, 'arena-2'),
      false,
      `Beczka startowa ${b.id} nie moze pojawic sie w zakrytym tunelu`
    );
  }
  console.log('PASS: Czyszczenie tuneli Areny 2 i znacznik ostrzegawczy GPU OK.');
}

console.log('--- TEST 4: Taktyczny knockback od strzalow i inwalidacja _restValid ---');
withFlatPlatform('bm_test_kb', 300, 600, 400, () => {
  setActiveArena('arena-2');
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';

  const b = createBarrelInstance({ id: 'kb_barrel', type: 'EXPLOSIVE', x: 450, y: 600 - 38 });
  b.spawnSafeTimer = 0;
  b.onGround = true;
  hazardsState.barrels.push(b);

  // Ustabilizuj cache _restValid
  for (let f = 0; f < 3; f++) updateHazards(DT, [], 2400);
  assert.strictEqual(b._restValid, true, 'Stojaca beczka musi zbudowac cache _restValid');
  const startX = b.x;

  // Pojedynczy strzal z AK47 (13 dmg, vx = +39) pcha beczke w prawo bez natychmiastowego wybuchu
  damageBarrel(b, 13, null, 39, 0);
  assert.strictEqual(b._restValid, false, 'Strzal musi natychmiast zinwalidowac cache _restValid');
  assert.ok(b.vx > 2.5 && b.vx <= BARREL_SHOT_MAX_VX, `vx po strzale (${b.vx}) musi byc dodatnie i <= ${BARREL_SHOT_MAX_VX}`);
  assert.ok(b.vy <= -1.2 && b.vy >= -2.2, `Lekki podskok vy (${b.vy}) musi miescic sie w [-2.2, -1.2]`);
  assert.strictEqual(b.isDead, false, 'Pojedynczy strzal z AK47 nie moze od razu wysadzic beczki');
  assert.strictEqual(b.fuseTimer, 0, 'Pojedynczy strzal z AK47 nie moze odpalic lontu na zdrowej beczce');

  for (let f = 0; f < 40; f++) updateHazards(DT, [], 2400);
  const movedX = b.x - startX;
  assert.ok(movedX >= 35 && movedX <= 125, `Beczka powinna przesunac sie o ~40-100 px po strzale, przesunela sie o ${movedX.toFixed(1)} px`);
  console.log(`PASS: Knockback od strzalu przesunal beczke o ${movedX.toFixed(1)} px i wyczyscil _restValid.`);
});

console.log('--- TEST 5: Respawn beczek co 40 s (2400 kl.) z ochrona promienia 150 px ---');
withFlatPlatform('bm_test_respawn', 400, 600, 220, () => {
  setActiveArena('arena-2');
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';

  const b = createBarrelInstance({ id: 'respawn_b', type: 'TOXIC', x: 495, y: 600 - 38 });
  b.onGround = true;
  registerBarrelRespawnSlot(hazardsState.respawnSlots, b, 'arena-2');
  hazardsState.barrels.push(b);

  detonateBarrel(b, [], 2400);
  assert.strictEqual(hazardsState.barrels.length, 0, 'Wybuch usuwa beczke z aktywnych');
  assert.strictEqual(hazardsState.respawnSlots[0].active, true, 'Slot respawnu musi sie aktywowac');
  assert.strictEqual(hazardsState.respawnSlots[0].timer, BARREL_RESPAWN_FRAMES, 'Timer respawnu musi wynosic 2400 kl.');

  // Gracz stoi w odleglosci 80 px (< 150 px) -> po 2400 kl. respawn zostaje odroczony
  const blocker = { x: 495 + 80, y: 600 - 70, w: 24, h: 70, hp: 100, isDead: false };
  for (let f = 0; f < BARREL_RESPAWN_FRAMES; f++) updateHazards(DT, [blocker], 2400);
  assert.strictEqual(hazardsState.barrels.length, 0, 'Respawn musi byc wstrzymany gdy gracz stoi < 150 px');
  assert.ok(hazardsState.respawnSlots[0].timer > 0, 'Odroczony slot musi otrzymac nowy timer ponownej proby');

  // Po oczyszczeniu strefy (> 150 px) beczka odradza sie w (originX, originY)
  for (let f = 0; f < 40 && hazardsState.barrels.length === 0; f++) updateHazards(DT, [], 2400);
  assert.strictEqual(hazardsState.barrels.length, 1, 'Beczka musi sie odrodzic po opuszczeniu strefy 150 px');
  const rb = hazardsState.barrels[0];
  assert.strictEqual(rb.x, 495, 'Odrodzona beczka musi miec oryginalne originX');
  assert.strictEqual(rb.y, 600 - 38, 'Odrodzona beczka musi miec oryginalne originY');
  assert.strictEqual(rb.hp, rb.maxHp, 'Odrodzona beczka musi miec pelne HP');
  assert.strictEqual(rb.type, 'TOXIC', 'Odrodzona beczka musi zachowac swoj typ');
  assert.strictEqual(rb.spawnSafeTimer, BARREL_SPAWN_SAFE_FRAMES, 'Odrodzona beczka musi miec spawnSafeTimer = 30');
  assert.strictEqual(rb.spawnFadeTimer, BARREL_SPAWN_FADE_FRAMES, 'Odrodzona beczka musi miec spawnFadeTimer = 18');
  assert.strictEqual(rb._restValid, false, 'Odrodzona beczka musi miec czysty cache _restValid');

  // GPU spy dla drawBarrels z spawnFadeTimer
  const spy = makeGpuSpyCtx();
  drawBarrels(spy.ctx, { x: 0, y: 0, zoom: 1, viewWidth: 1280, viewHeight: 1200 });
  assert.strictEqual(spy.counts.save, spy.counts.restore, 'drawBarrels musi balansowac save/restore');
  assert.strictEqual(
    spy.counts.clip + spy.counts.createPattern + spy.counts.createLinearGradient +
    spy.counts.createRadialGradient + spy.counts.shadowBlurGt0 + spy.counts.filterSet +
    spy.counts.nonSourceOverGCO,
    0,
    'drawBarrels musi uzywac 0 zakazanych operacji mobilnego GPU'
  );
  console.log('PASS: Respawn 40 s z ochrona promienia 150 px dziala poprawnie.');
});

console.log('--- TEST 6: Kolejnosc warstw w frameRenderer.js (drawBarrels < fg < drawBarrelTunnelWarnings) ---');
{
  const src = fs.readFileSync('js/game/frameRenderer.js', 'utf8');
  const idxBarrels = src.indexOf('drawBarrels(ctx, camera);');
  const idxFgStart = src.indexOf("beginSection('fg');");
  const idxFgCall = src.indexOf('renderArenaForeground(ctx, camera);');
  const idxHazStart = src.indexOf("beginSection('fx_hazards');");
  const idxWarnings = src.indexOf('drawBarrelTunnelWarnings(ctx, camera);');
  const idxHazEnd = src.indexOf("endSection('fx_hazards');");

  assert.ok(idxBarrels > 0, 'frameRenderer.js musi wywolywac drawBarrels');
  assert.ok(idxFgStart > idxBarrels, 'drawBarrels musi byc PRZED sekcja fg');
  assert.ok(idxFgCall > idxFgStart, 'renderArenaForeground musi byc wewnatrz fg');
  assert.ok(idxHazStart > idxFgCall, 'fx_hazards musi byc PO renderArenaForeground');
  assert.ok(idxWarnings > idxHazStart && idxWarnings < idxHazEnd, 'drawBarrelTunnelWarnings musi byc wewnatrz fx_hazards');
  console.log('PASS: Kolejnosc warstw renderowania (drawBarrels < fg < drawBarrelTunnelWarnings) OK.');
}

console.log('--- TEST 7: Kontakt boczny postaci z beczka (regresja ReferenceError: midX is not defined) ---');
withFlatPlatform('bm_test_side_contact', 300, 600, 400, () => {
  setActiveArena('arena-2');
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';

  // 7a. Beczka w szybkim cache _restFast, postac wbiega z lewej strony (cMidX < bMidX)
  const bLeft = createBarrelInstance({ id: 'side_left', type: 'EXPLOSIVE', x: 500, y: 600 - 38 });
  bLeft.spawnSafeTimer = 0;
  bLeft.onGround = true;
  hazardsState.barrels.push(bLeft);
  for (let f = 0; f < 3; f++) updateHazards(DT, [], 2400);
  assert.strictEqual(bLeft._restValid, true, 'Beczka musi wejsc w cache _restValid przed testem kontaktu bocznego');

  const runnerL = { x: 482, y: 600 - 70, w: 24, h: 70, vx: 4.0, vy: 0, hp: 100, isDead: false, onGround: true };
  updateHazards(DT, [runnerL], 2400);
  assert.ok(bLeft.vx > 0, `Beczka powinna zostac popchnieta w prawo (vx=${bLeft.vx})`);
  assert.ok(runnerL.x + runnerL.w <= bLeft.x + 1e-6, 'Separacja AABB powinna wypchnac postac na lewo od beczki');
  assert.strictEqual(runnerL.vx, 0, 'Predkosc pozioma postaci powinna zostac wyzerowana po kontakcie z lewej');

  // 7b. Beczka poza cache _restFast, postac wbiega z prawej strony (cMidX > bMidX)
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';
  const bRight = createBarrelInstance({ id: 'side_right', type: 'EXPLOSIVE', x: 500, y: 600 - 38 });
  bRight.spawnSafeTimer = 0;
  bRight.onGround = true;
  bRight._restValid = false;
  hazardsState.barrels.push(bRight);

  const runnerR = { x: 520, y: 600 - 70, w: 24, h: 70, vx: -4.0, vy: 0, hp: 100, isDead: false, onGround: true };
  updateHazards(DT, [runnerR], 2400);
  assert.ok(bRight.vx < 0, `Beczka powinna zostac popchnieta w lewo (vx=${bRight.vx})`);
  assert.ok(runnerR.x >= bRight.x + bRight.w - 1e-6, 'Separacja AABB powinna wypchnac postac na prawo od beczki');
  assert.strictEqual(runnerR.vx, 0, 'Predkosc pozioma postaci powinna zostac wyzerowana po kontakcie z prawej');

  console.log('PASS: Kontakt boczny postaci z beczka dziala poprawnie w obu kierunkach (_restFast i poza nim).');
});

console.log('\n[SUKCES] Wszystkie 7 testow regresyjnych mechaniki beczek zakonczone sukcesem!');
