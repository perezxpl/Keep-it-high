// =============================================================================
// SCRIPTS/TEST-DRONE-PHYSICS.JS - TESTY FIZYKI 2. RZEDU DRONA BOJOWEGO (UAV-9)
// Weryfikuje bezwladnosc (brak "patyka"), przechyl, odrzut, histereze strony,
// twardy snap po teleporcie, omijanie skal ARENA_1 oraz rygor mobilnego GPU.
// =============================================================================

import assert from 'node:assert/strict';

// Minimalny shim srodowiska przegladarki dla modulow ES gry
globalThis.window = globalThis.window || {
  innerWidth: 1280,
  innerHeight: 720,
  devicePixelRatio: 1,
  addEventListener() {},
  removeEventListener() {},
  deathmatchState: { mode: 'TDM' }
};
globalThis.document = globalThis.document || {
  getElementById() { return null; },
  createElement() {
    return {
      width: 64,
      height: 64,
      getContext() { return null; }
    };
  }
};
globalThis.localStorage = globalThis.localStorage || {
  getItem() { return null; },
  setItem() {},
  removeItem() {}
};
globalThis.Image = globalThis.Image || class Image {
  constructor() {
    this.complete = false;
    this.naturalWidth = 0;
    this.naturalHeight = 0;
    this.src = '';
  }
};

await import('../js/world.js');
const { switchArena } = await import('../js/obstacles.js');
const { ARENA_1_MOUNTAINS } = await import('../js/arenas/arena1/layout.js');
const {
  DRONE_FLIGHT_CONFIG,
  DRONE_INBOUND_CONFIG,
  isDronePointBlocked,
  initDroneFlightState,
  applyDroneRecoilImpulse,
  stepDroneFlightPhysics
} = await import('../js/killstreaks/dronePhysics.js');
const {
  activeAttackDrones,
  spawnAttackDrone,
  updateAttackDrones,
  drawAttackDrones,
  drawAttackDronesBackdrop
} = await import('../js/killstreaks/supportStrikes.js');
const {
  arena1AirshipState,
  ARENA_1_AIRSHIP_ANCHORS,
  getAirshipAnchorWorldPos,
  setAirshipCombatDirective,
  clearAirshipCombatDirective
} = await import('../js/arenas/arena1/airship.js');
const { bullets } = await import('../js/weapons/transform.js');

function makeOwner(x, y, facing = 1) {
  return {
    id: 'p_local',
    x,
    y,
    w: 26,
    h: 58,
    vx: 0,
    vy: 0,
    facing,
    isDead: false,
    isBot: true,
    isRemote: false,
    team: 'BLUE'
  };
}

function createGpuSpyContext() {
  const stats = {
    saves: 0,
    restores: 0,
    clips: 0,
    patterns: 0,
    linearGradients: 0,
    radialGradients: 0,
    shadowBlurWrites: 0,
    filterWrites: 0,
    nonSourceOverGCO: 0,
    drawCalls: 0
  };
  let _shadowBlur = 0;
  let _filter = 'none';
  let _gco = 'source-over';

  const ctx = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    globalAlpha: 1,
    font: '10px monospace',
    get shadowBlur() { return _shadowBlur; },
    set shadowBlur(v) {
      _shadowBlur = v;
      if (v > 0) stats.shadowBlurWrites++;
    },
    get filter() { return _filter; },
    set filter(v) {
      _filter = v;
      if (v && v !== 'none') stats.filterWrites++;
    },
    get globalCompositeOperation() { return _gco; },
    set globalCompositeOperation(v) {
      _gco = v;
      if (v !== 'source-over') stats.nonSourceOverGCO++;
    },
    save() { stats.saves++; },
    restore() { stats.restores++; },
    clip() { stats.clips++; },
    createPattern() { stats.patterns++; return {}; },
    createLinearGradient() { stats.linearGradients++; return { addColorStop() {} }; },
    createRadialGradient() { stats.radialGradients++; return { addColorStop() {} }; },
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
    fill() { stats.drawCalls++; },
    stroke() { stats.drawCalls++; },
    fillRect() { stats.drawCalls++; },
    strokeRect() { stats.drawCalls++; },
    fillText() { stats.drawCalls++; },
    drawImage() { stats.drawCalls++; }
  };

  return { ctx, stats };
}

// =============================================================================
// TEST 1: Bezwladnosc i brak "patyka" (spring-damper 2. rzedu + stabilnosc dt)
// =============================================================================
switchArena('ARENA_1');
{
  const owner = makeOwner(1400, 380, 1);
  const drone = { x: owner.x - 38, y: owner.y - 72 };
  initDroneFlightState(drone, owner);
  const startX = drone.x;

  // Nagly skok gracza o +220 px w prawo
  owner.x += 220;
  stepDroneFlightPhysics(drone, owner, 1 / 60);

  const delta1Frame = drone.x - startX;
  assert.ok(delta1Frame > 0 && delta1Frame < 35, `Expected smooth inertia after 1 frame, got dx=${delta1Frame.toFixed(2)}`);
  assert.ok(drone.vx > 0, `Expected positive vx accelerating right, got vx=${drone.vx.toFixed(2)}`);

  // Symulacja 1.2 s (72 klatki przy 60 FPS) - musi stabilnie dogonic bez NaN i wybuchu
  let maxSpeedSeen = 0;
  let maxOvershootX = -Infinity;
  const targetAnchorX = owner.x + owner.w * 0.5 - DRONE_FLIGHT_CONFIG.anchorOffsetX;

  for (let f = 0; f < 72; f++) {
    stepDroneFlightPhysics(drone, owner, 1 / 60);
    assert.ok(Number.isFinite(drone.x) && Number.isFinite(drone.y), 'Drone position must remain finite');
    assert.ok(Number.isFinite(drone.vx) && Number.isFinite(drone.vy), 'Drone velocity must remain finite');
    assert.ok(Number.isFinite(drone.tiltAngle), 'Drone tiltAngle must remain finite');
    maxSpeedSeen = Math.max(maxSpeedSeen, Math.hypot(drone.vx, drone.vy));
    maxOvershootX = Math.max(maxOvershootX, drone.x - targetAnchorX);
  }

  const finalErrX = Math.abs(drone.x - targetAnchorX);
  assert.ok(finalErrX < 14, `Drone should settle near anchor within 1.2s (err=${finalErrX.toFixed(2)}px)`);
  assert.ok(maxSpeedSeen > 220 && maxSpeedSeen <= DRONE_FLIGHT_CONFIG.boostMaxSpeed + 5,
    `Drone peak speed should be realistic (${maxSpeedSeen.toFixed(1)} px/s)`);

  // Test odpornosci na lag spike (dt = 0.25s clampowane do <= 0.05s z substeps)
  stepDroneFlightPhysics(drone, owner, 0.25);
  assert.ok(Number.isFinite(drone.x) && Number.isFinite(drone.y) && Math.abs(drone.x - targetAnchorX) < 30,
    'Lag spike dt=0.25s must not explode drone physics');

  console.log(`  [PASS] Test 1: Spring-damper inertia & stability (1-frame dx=${delta1Frame.toFixed(2)}px, peak=${maxSpeedSeen.toFixed(0)}px/s, overshoot=${maxOvershootX.toFixed(1)}px, finalErr=${finalErrX.toFixed(2)}px)`);
}

// =============================================================================
// TEST 2: Dynamiczny przechyl (banking/flare) oraz impuls odrzutu przy strzale
// =============================================================================
{
  const owner = makeOwner(1400, 380, 1);
  const drone = { x: owner.x - 38, y: owner.y - 72 };
  initDroneFlightState(drone, owner);

  // Gracz sprintuje w prawo -> dron przyspiesza i pochyla sie w prawo (tiltAngle > 0.08 rad)
  let maxRightTilt = 0;
  for (let f = 0; f < 22; f++) {
    owner.x += 12;
    owner.vx = 12;
    stepDroneFlightPhysics(drone, owner, 1 / 60);
    maxRightTilt = Math.max(maxRightTilt, drone.tiltAngle);
  }
  assert.ok(maxRightTilt > 0.08 && maxRightTilt <= DRONE_FLIGHT_CONFIG.maxTiltRad + 1e-4,
    `Expected banking tilt > 0.08 rad on rightward chase, got ${maxRightTilt.toFixed(3)} rad`);

  // Gwatowne hamowanie: gracz zatrzymuje sie, a dron lekko go wyprzedza i odgina nos w druga strone (flare)
  owner.vx = 0;
  let minBrakeTilt = maxRightTilt;
  for (let f = 0; f < 30; f++) {
    stepDroneFlightPhysics(drone, owner, 1 / 60);
    minBrakeTilt = Math.min(minBrakeTilt, drone.tiltAngle);
  }
  assert.ok(minBrakeTilt < maxRightTilt - 0.10,
    `Expected banking flare reduction on braking (peak=${maxRightTilt.toFixed(3)}, min=${minBrakeTilt.toFixed(3)})`);

  // Impuls odrzutu przy strzale w prawo (aimDir = +1, 0) musi kopnac vx w lewo (< 0)
  drone.vx = 0;
  drone.vy = 0;
  drone.tiltAngle = 0;
  drone.tiltVel = 0;
  applyDroneRecoilImpulse(drone, 1, 0, 1.0);
  assert.ok(drone.vx < -80, `Expected strong negative vx recoil when firing right, got vx=${drone.vx.toFixed(2)}`);
  assert.ok(drone.tiltAngle < 0 && drone.tiltVel < 0,
    `Expected nose-back tilt kick on rightward fire, got tilt=${drone.tiltAngle.toFixed(3)}, tiltVel=${drone.tiltVel.toFixed(2)}`);

  console.log(`  [PASS] Test 2: Banking tilt & recoil (chaseTilt=${maxRightTilt.toFixed(3)}rad, brakeMin=${minBrakeTilt.toFixed(3)}rad, recoilVx=${drone.vx.toFixed(1)}px/s)`);
}

// =============================================================================
// TEST 3: Histereza zmiany strony, luk nad glowa oraz twardy snap po teleporcie
// =============================================================================
{
  const owner = makeOwner(1400, 380, 1);
  const drone = { x: owner.x - 38, y: owner.y - 72 };
  initDroneFlightState(drone, owner);
  assert.equal(drone.anchorSide, -1, 'Initial anchorSide for facing=+1 should be -1 (left shoulder)');

  // Krotkie migniecie facing=-1 przez 0.12s (< 0.22s histerezy) NIE moze zmienic strony
  owner.facing = -1;
  for (let f = 0; f < 7; f++) {
    stepDroneFlightPhysics(drone, owner, 1 / 60);
  }
  assert.equal(drone.anchorSide, -1, 'Brief facing flicker < 0.22s must NOT flip anchorSide');

  // Przytrzymanie facing=-1 przez 0.30s (>= 0.22s) musi uruchomic plynna zmiane strony z lukiem nad glowa
  let sawSwapArc = false;
  let minYDuringSwap = Infinity;
  const baseAnchorY = owner.y + DRONE_FLIGHT_CONFIG.anchorOffsetY;
  for (let f = 0; f < 30; f++) {
    stepDroneFlightPhysics(drone, owner, 1 / 60);
    if (drone.isSwappingSide && drone.anchorSide === 1) {
      sawSwapArc = true;
    }
    minYDuringSwap = Math.min(minYDuringSwap, drone.y);
  }
  assert.equal(drone.anchorSide, 1, 'Holding facing=-1 >= 0.22s must flip anchorSide to +1');
  assert.ok(sawSwapArc, 'Drone should execute smooth overhead arc transition during side switch');
  assert.ok(minYDuringSwap < baseAnchorY - 8,
    `Drone should lift overhead during side swap (minY=${minYDuringSwap.toFixed(1)}, baseY=${baseAnchorY})`);

  // Teleport / respawn wlasciciela o +1200 px (> 750 px progu) -> natychmiastowy snap z wyzerowanym vx/vy/tilt
  owner.x += 1200;
  drone.vx = 400;
  drone.vy = -250;
  drone.tiltAngle = 0.32;
  stepDroneFlightPhysics(drone, owner, 1 / 60);

  const distAfterTeleport = Math.hypot(drone.x - owner.x, drone.y - owner.y);
  assert.ok(distAfterTeleport < 140, `Expected immediate snap after +1200px teleport, dist=${distAfterTeleport.toFixed(1)}`);
  assert.equal(drone.vx, 0, 'vx must be zeroed on teleport snap');
  assert.equal(drone.vy, 0, 'vy must be zeroed on teleport snap');
  assert.equal(drone.tiltAngle, 0, 'tiltAngle must be zeroed on teleport snap');

  console.log(`  [PASS] Test 3: Side-switch hysteresis, overhead arc & teleport snap (minSwapY=${minYDuringSwap.toFixed(1)}, postTeleportDist=${distAfterTeleport.toFixed(1)}px)`);
}

// =============================================================================
// TEST 4: Miekkie omijanie skal ARENA_1 oraz rygor mobilnego GPU (drawAttackDrones)
// =============================================================================
{
  switchArena('ARENA_1');
  // Wybierz skale z ARENA_1_MOUNTAINS i ustaw gracza tak, aby domyslna kotwica drona
  // wpadala prosto w wielokat skaly (test omijania bez przenikania przez skale).
  const peak = ARENA_1_MOUNTAINS.find((m) => m && m.id === 'a1_north_peak_east') || ARENA_1_MOUNTAINS[0];
  assert.ok(peak && Array.isArray(peak.polygon) && peak.polygon.length >= 3, 'ARENA_1_MOUNTAINS polygon must be loaded');

  // Znajdz krawedz skaly, gdzie gracz stoi w otwartym powietrzu tuz przy scianie,
  // a domyslna kotwica drona za plecami wpada w wnetrze poligonu skaly.
  let edgeX = 995;
  let edgeY = 890;
  let foundEdge = false;
  for (let probeX = 940; probeX <= 1120 && !foundEdge; probeX += 4) {
    const ownerOpen = !isDronePointBlocked(probeX + 13, 890, 8);
    const rawAnchorBlocked = isDronePointBlocked(probeX + 13 + 38, 890 - 72, 12);
    if (ownerOpen && rawAnchorBlocked) {
      edgeX = probeX;
      edgeY = 890;
      foundEdge = true;
    }
  }
  assert.ok(foundEdge, 'Should find cliff-hugging position where owner is open and raw drone anchor is inside rock');

  const owner = makeOwner(edgeX, edgeY, -1); // patrzy w lewo -> plecy przy skale po prawej
  const drone = { x: edgeX + 13 + 38, y: edgeY - 72 };
  initDroneFlightState(drone, owner);

  // Po 45 klatkach (~0.75s) dron musi wyleciec ze skaly i utrzymac sie w wolnej przestrzeni
  for (let f = 0; f < 45; f++) {
    stepDroneFlightPhysics(drone, owner, 1 / 60);
  }
  assert.equal(isDronePointBlocked(drone.x, drone.y, 10), false,
    `Drone must avoid ARENA_1 rock polygon and settle in open air (pos=${drone.x.toFixed(1)}, ${drone.y.toFixed(1)})`);

  // Audyt GPU: spawnAttackDrone + updateAttackDrones + drawAttackDrones (ESCORT)
  activeAttackDrones.length = 0;
  const combatOwner = makeOwner(1400, 380, 1);
  const enemy = { id: 'e1', x: 1620, y: 380, w: 26, h: 58, isDead: false, active: true, team: 'RED' };
  spawnAttackDrone(combatOwner, { fromNetwork: true, skipVtolInbound: true });
  assert.equal(activeAttackDrones.length, 1, 'spawnAttackDrone should register 1 drone');

  // Krok aktualizacji z namierzeniem i strzalem (generuje luski + odrzut + ciag)
  for (let f = 0; f < 35; f++) {
    combatOwner.x += 5;
    updateAttackDrones(1 / 60, [combatOwner, enemy]);
  }

  const { ctx, stats } = createGpuSpyContext();
  drawAttackDrones(ctx, { x: 0, y: 0 });

  assert.equal(stats.saves, stats.restores, `save/restore mismatch: saves=${stats.saves}, restores=${stats.restores}`);
  assert.equal(stats.clips, 0, 'ZERO ctx.clip() allowed');
  assert.equal(stats.patterns, 0, 'ZERO ctx.createPattern() allowed');
  assert.equal(stats.linearGradients, 0, 'ZERO ctx.createLinearGradient() allowed');
  assert.equal(stats.radialGradients, 0, 'ZERO ctx.createRadialGradient() allowed');
  assert.equal(stats.shadowBlurWrites, 0, 'ZERO ctx.shadowBlur > 0 allowed');
  assert.equal(stats.filterWrites, 0, 'ZERO ctx.filter allowed');
  assert.equal(stats.nonSourceOverGCO, 0, 'ZERO non-source-over globalCompositeOperation allowed');
  assert.ok(stats.drawCalls > 15, `Expected drone render draw calls, got ${stats.drawCalls}`);

  activeAttackDrones.length = 0;

  console.log(`  [PASS] Test 4: ARENA_1 rock avoidance & mobile GPU audit (save=${stats.saves}/restore=${stats.restores}, forbidden=0, drawCalls=${stats.drawCalls})`);
}

// =============================================================================
// TEST 5: Fizyczny wylot drona z VTOL-a na ARENA_1 (3.0-4.0s, warstwy 2.5D, GPU)
// =============================================================================
{
  switchArena('ARENA_1');
  activeAttackDrones.length = 0;
  bullets.length = 0;

  arena1AirshipState.x = 2100;
  arena1AirshipState.y = 740;
  arena1AirshipState.depth = 0.72;
  arena1AirshipState.visible = true;
  arena1AirshipState.lastDrawMetrics = null;
  setAirshipCombatDirective({ mode: 'STRIKE_RUN', x: 2250, y: 760, depth: 0.72 });

  const owner = makeOwner(1480, 1180, 1);
  const closeEnemy = { id: 'e_vtol', x: 1850, y: 1180, w: 26, h: 58, isDead: false, active: true, team: 'RED' };
  const expectedBay = getAirshipAnchorWorldPos(ARENA_1_AIRSHIP_ANCHORS.cargoBay, { x: 1000, y: 500, zoom: 1 });
  globalThis.window.camera = { x: 1000, y: 500, zoom: 1 };

  spawnAttackDrone(owner, { fromNetwork: true });
  assert.equal(activeAttackDrones.length, 1, 'Expected 1 VTOL-launched drone');
  const drone = activeAttackDrones[0];

  // Nie wolno przejmowac ani przerywac biezacej misji bojowej VTOL-a!
  assert.equal(arena1AirshipState.combatDirective?.mode, 'STRIKE_RUN', 'Drone launch must NOT interrupt active VTOL STRIKE_RUN');
  assert.equal(drone.flightPhase, 'INBOUND', 'ARENA_1 drone must start in INBOUND phase');
  assert.ok(drone.z < DRONE_INBOUND_CONFIG.fgLayerZ, `Drone must spawn in backdrop depth (< 0.90), got z=${drone.z}`);
  assert.ok(drone.inboundDuration >= 3.0 && drone.inboundDuration <= 4.0,
    `Inbound duration must be in [3.0, 4.0]s, got ${drone.inboundDuration.toFixed(3)}s`);
  assert.ok(expectedBay && Math.hypot(drone.x - expectedBay.x, drone.y - expectedBay.y) < 120,
    'Drone must spawn near VTOL cargoBay');

  // Pierwsze klatki: dron rysowany WYLACZNIE w warstwie tla (backdrop), NIE w world
  const backSpyInit = createGpuSpyContext();
  const worldSpyInit = createGpuSpyContext();
  drawAttackDronesBackdrop(backSpyInit.ctx, { x: 1000, y: 500, zoom: 1 });
  drawAttackDrones(worldSpyInit.ctx, { x: 1000, y: 500, zoom: 1 });
  assert.ok(backSpyInit.stats.drawCalls > 5, 'Backdrop layer must draw INBOUND drone when z < 0.90');
  assert.equal(worldSpyInit.stats.drawCalls, 0, 'World layer must NOT draw INBOUND drone when z < 0.90');

  let transitionToWorldFrame = -1;
  let arrivalFrame = -1;
  let maxSubZBullets = 0;
  let preTransitionPos = null;
  let postTransitionPos = null;
  const maxFrames = Math.ceil(4.2 * 60);

  for (let f = 0; f < maxFrames; f++) {
    owner.x += 2.2; // wlasciciel biegnie podczas dolotu -> dron goni na zywo
    const prevWasInbound = (drone.flightPhase === 'INBOUND');
    const prevPos = { x: drone.x, y: drone.y };

    updateAttackDrones(1 / 60, [owner, closeEnemy]);

    if (drone.z < DRONE_INBOUND_CONFIG.fireUnlockZ) {
      maxSubZBullets = Math.max(maxSubZBullets, bullets.length);
      assert.equal(drone.lockedTarget, null, 'Drone must NOT lock target while z < 0.94');
    }

    if (drone.flightPhase === 'INBOUND') {
      assert.equal(drone.life, 25.0, 'Combat timer (25s) must NOT burn down during VTOL INBOUND flight');
    }

    if (transitionToWorldFrame === -1 && drone.z >= DRONE_INBOUND_CONFIG.fgLayerZ) {
      transitionToWorldFrame = f;
      const backAtCross = createGpuSpyContext();
      const worldAtCross = createGpuSpyContext();
      drawAttackDronesBackdrop(backAtCross.ctx, { x: 1000, y: 500, zoom: 1 });
      drawAttackDrones(worldAtCross.ctx, { x: 1000, y: 500, zoom: 1 });
      assert.ok(worldAtCross.stats.drawCalls > 10, 'World layer must draw drone once z >= 0.90');
      assert.equal(backAtCross.stats.clips + backAtCross.stats.patterns + backAtCross.stats.linearGradients +
        backAtCross.stats.radialGradients + backAtCross.stats.shadowBlurWrites + backAtCross.stats.filterWrites +
        backAtCross.stats.nonSourceOverGCO, 0, 'Backdrop GPU must remain 100% clean');
      assert.equal(backAtCross.stats.saves, backAtCross.stats.restores, 'Backdrop save/restore parity');
    }

    if (prevWasInbound && drone.flightPhase === 'ESCORT' && arrivalFrame === -1) {
      arrivalFrame = f;
      preTransitionPos = prevPos;
      postTransitionPos = { x: drone.x, y: drone.y };
    }
  }

  assert.equal(maxSubZBullets, 0, 'Drone must fire 0 bullets while z < 0.94 in backdrop/descent');
  assert.ok(transitionToWorldFrame > 60, `Expected transition from backdrop to world after >1s, got frame ${transitionToWorldFrame}`);
  assert.ok(arrivalFrame >= 175 && arrivalFrame <= 250, `Expected arrival in 3.0-4.0s (~180-240 frames), got frame ${arrivalFrame}`);
  assert.equal(drone.flightPhase, 'ESCORT', 'Drone must transition to ESCORT after inbound flight');

  const transitionJump = Math.hypot(postTransitionPos.x - preTransitionPos.x, postTransitionPos.y - preTransitionPos.y);
  assert.ok(transitionJump < 28, `Seamless handoff must have zero position jump, got ${transitionJump.toFixed(2)}px`);

  // Po dolocie do gracza w ESCORT dron ma namierzyc bliskiego wroga i oddac strzal + podazyc do kotwicy
  for (let f = 0; f < 25; f++) {
    updateAttackDrones(1 / 60, [owner, closeEnemy]);
  }
  assert.ok(bullets.length > 0, 'After INBOUND completes into ESCORT, drone must lock and fire at nearby enemy');

  // Audyt GPU obu warstw po calym cyklu
  const finalBackSpy = createGpuSpyContext();
  const finalWorldSpy = createGpuSpyContext();
  drawAttackDronesBackdrop(finalBackSpy.ctx, { x: 1000, y: 500, zoom: 1 });
  drawAttackDrones(finalWorldSpy.ctx, { x: 1000, y: 500, zoom: 1 });
  for (const spy of [finalBackSpy.stats, finalWorldSpy.stats]) {
    assert.equal(spy.saves, spy.restores, 'save/restore mismatch');
    assert.equal(spy.clips + spy.patterns + spy.linearGradients + spy.radialGradients +
      spy.shadowBlurWrites + spy.filterWrites + spy.nonSourceOverGCO, 0, 'Strict mobile GPU discipline violated');
  }

  // Zgon wlasciciela w trakcie dolotu INBOUND bezpiecznie usuwa drona
  activeAttackDrones.length = 0;
  spawnAttackDrone(owner, { fromNetwork: true });
  assert.equal(activeAttackDrones[0].flightPhase, 'INBOUND');
  owner.isDead = true;
  updateAttackDrones(1 / 60, [owner, closeEnemy]);
  assert.equal(activeAttackDrones.length, 0, 'Owner death during INBOUND must cleanly remove drone');

  clearAirshipCombatDirective();
  delete globalThis.window.camera;
  bullets.length = 0;
  activeAttackDrones.length = 0;

  console.log(`  [PASS] Test 5: ARENA_1 VTOL 2.5D drone launch (duration=${drone.inboundDuration.toFixed(2)}s, z>=0.90@f${transitionToWorldFrame}, arrive@f${arrivalFrame}, jump=${transitionJump.toFixed(1)}px, 0 shots in backdrop)`);
}

console.log('ALL DRONE PHYSICS TESTS PASSED!');
