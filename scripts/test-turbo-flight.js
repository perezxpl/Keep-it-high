// =========================================================================
// TEST-TURBO-FLIGHT.JS
// Weryfikacja: +25% pojemnosci paliwa jetpacka (125), regeneracji (+14%),
// histerezy 8%, fizyki Turbo lotu vs standardowy lot, braku podwojnego poboru
// paliwa, wejsc PC (Shift hold >= 150ms) i mobile (turboFlightHold),
// resetow na ladowaniu/przewrocie, pozy w poseSolver oraz audytu GPU VFX.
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
    getContext: () => null,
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
    this.naturalWidth = 64;
    this.naturalHeight = 64;
    this.width = 64;
    this.height = 64;
    this.complete = true;
    this.src = '';
  }
};
globalThis.performance = { now: () => 1000 };
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

const { CONFIG } = await import('../js/config.js');
await import('../js/world.js');
const { createPlayerInstance } = await import('../js/player/state.js');
const { RaptorClass, applyRaptorJetpackThrust, ensureRaptorFlightState, updateRaptorFlightTimers } = await import('../js/classes/aero.js');
const { StrikerClass } = await import('../js/classes/striker.js');
const { MOVEMENT_FEEL_CONFIG, applyLandingFeedback } = await import('../js/player/movementFeel.js');
const { resetCombatantMatchState } = await import('../js/player/matchReset.js');
const {
  TURBO_FLIGHT_CONFIG,
  resetTurboFlightState,
  updatePcShiftTurboHold,
  syncTurboFlightLifecycle,
  updatePlayerTurboFlight
} = await import('../js/player/turboFlight.js');
const { startPlayerRoll } = await import('../js/player/roll.js');
const {
  pockets,
  handleActionButtonTouchStart,
  tickActionButtonHold,
  handleActionButtonTouchEnd
} = await import('../js/mobileControls.js');
const { resolveBasePoseTargets } = await import('../js/player/renderer/poseTargets.js');
const { smoothAndFinalizePose } = await import('../js/player/renderer/poseSolver.js');
const { drawJetpackThrustPlume, getJetpackFlamePalette } = await import('../js/player/jetpack.js');

function makeFlyer(overrides = {}) {
  const p = createPlayerInstance({
    x: 500,
    y: 420,
    w: 26,
    h: 72,
    vx: 0,
    vy: 0,
    facing: 1,
    onGround: false,
    isJumping: true,
    isBot: false,
    name: 'TurboTester',
    team: 'CYAN',
    currentClass: StrikerClass,
    equipment: { jetpack: true, rocketBoots: false },
    ...overrides
  });
  ensureRaptorFlightState(p);
  return p;
}

// 1. +25% pojemnosci paliwa i regeneracja
{
  assert.equal(CONFIG.JETPACK_MAX_FUEL, 125, 'CONFIG.JETPACK_MAX_FUEL powinno wynosic 125 (+25% z 100)');
  assert.equal(TURBO_FLIGHT_CONFIG.BASE_MAX_FUEL, 125, 'TURBO_FLIGHT_CONFIG.BASE_MAX_FUEL powinno wynosic 125');
  assert.equal(StrikerClass.stats.jetMax, 125, 'StrikerClass.stats.jetMax powinno wynosic 125');
  assert.equal(RaptorClass.stats.jetMax, 125, 'RaptorClass.stats.jetMax powinno wynosic 125');
  assert.ok(
    MOVEMENT_FEEL_CONFIG.LANDING_JET_FUEL_REGEN >= 2.8 && MOVEMENT_FEEL_CONFIG.LANDING_JET_FUEL_REGEN <= 2.9,
    'LANDING_JET_FUEL_REGEN powinno byc podbite o ~12-15% (2.85)'
  );

  const fresh = createPlayerInstance({ x: 300, y: 300, currentClass: StrikerClass });
  assert.equal(fresh.jetMax, 125, 'Nowy gracz musi miec jetMax === 125');
  assert.equal(fresh.jetFuel, 125, 'Nowy gracz musi startowac z pelnym bakiem 125');

  fresh.jetFuel = 17;
  resetCombatantMatchState(fresh);
  assert.equal(fresh.jetMax, 125, 'Po resecie meczu jetMax musi wynosic 125');
  assert.equal(fresh.jetFuel, 125, 'Po resecie meczu jetFuel musi byc napelniony do 125');
  assert.equal(fresh.isTurboFlying, false, 'Po resecie meczu isTurboFlying musi byc false');
  assert.equal(fresh.turboIntensity, 0, 'Po resecie meczu turboIntensity musi byc 0');
}

// 2. Histereza 8% oraz blokady na ziemi / w przewrocie / po smierci
{
  const onGroundP = makeFlyer({ onGround: true, isJumping: false, jetFuel: 125 });
  assert.equal(
    updatePlayerTurboFlight(onGroundP, { turboHoldActive: true, keys: { right: true } }),
    false,
    'Turbo lot nie moze wlaczyc sie na ziemi'
  );
  assert.equal(onGroundP.isTurboFlying, false);

  const rollingP = makeFlyer({ isRolling: true, jetFuel: 125 });
  assert.equal(
    updatePlayerTurboFlight(rollingP, { turboHoldActive: true, keys: { right: true } }),
    false,
    'Turbo lot nie moze wlaczyc sie podczas przewrotu'
  );
  assert.equal(rollingP.isTurboFlying, false);

  const deadP = makeFlyer({ isDead: true, jetFuel: 125 });
  assert.equal(
    updatePlayerTurboFlight(deadP, { turboHoldActive: true, keys: { right: true } }),
    false,
    'Turbo lot nie moze wlaczyc sie po smierci'
  );

  // Ponizej 8% (10.0 dla baku 125) nie startuje
  const belowMin = makeFlyer({ jetFuel: 9.9 });
  assert.equal(
    updatePlayerTurboFlight(belowMin, { turboHoldActive: true, keys: { right: true } }),
    false,
    'Turbo lot nie moze wystartowac ponizej progu 8% (9.9 / 125)'
  );
  assert.equal(belowMin.isTurboFlying, false);

  // Na dokladnie 8% (10.0 / 125) startuje i dziala plynnie do zera
  const atMin = makeFlyer({ jetFuel: 10.0 });
  let activeFrames = 0;
  for (let i = 0; i < 20; i++) {
    const active = updatePlayerTurboFlight(atMin, { turboHoldActive: true, keys: { right: true } });
    if (active) activeFrames++;
    else break;
  }
  assert.ok(activeFrames >= 6 && activeFrames <= 8, `Turbo z 10.0 paliwa powinno dzialac 6-8 klatek (bylo: ${activeFrames})`);
  assert.equal(atMin.jetFuel, 0, 'Po wyczerpaniu paliwa jetFuel === 0');
  assert.equal(atMin.isTurboFlying, false, 'Po wyczerpaniu paliwa isTurboFlying === false');

  // Ramp-up (6-8 klatek) i ramp-down (~6 klatek) turboIntensity
  const rampP = makeFlyer({ jetFuel: 125 });
  for (let f = 0; f < 5; f++) {
    updatePlayerTurboFlight(rampP, { turboHoldActive: true, keys: { right: true } });
  }
  assert.ok(rampP.turboIntensity > 0.6 && rampP.turboIntensity < 1.0, `turboIntensity po 5 klatkach powinno rosnac plynnie (bylo: ${rampP.turboIntensity})`);
  for (let f = 0; f < 3; f++) {
    updatePlayerTurboFlight(rampP, { turboHoldActive: true, keys: { right: true } });
  }
  assert.equal(rampP.turboIntensity, 1, 'turboIntensity po 8 klatkach powinno osiagnac 1.0');
  for (let f = 0; f < 6; f++) {
    updatePlayerTurboFlight(rampP, { turboHoldActive: false, keys: {} });
  }
  assert.equal(rampP.turboIntensity, 0, 'turboIntensity po 6 klatkach wygaszania powinno spasc do 0');
}

// 3. Fizyka vs standardowy lot (poziom, pion, nurkowanie, spalanie, brak podwojnego poboru, brak NaN)
{
  const normalP = makeFlyer({ jetFuel: 125, y: 500, vx: 0, vy: 0 });
  const turboP = makeFlyer({ jetFuel: 125, y: 500, vx: 0, vy: 0 });
  const normalKeys = { up: true, right: true };
  const turboKeys = { right: true }; // samodzielny ciag bez trzymania W!

  const FRAMES = 18;
  for (let i = 0; i < FRAMES; i++) {
    updateRaptorFlightTimers(normalP);
    applyRaptorJetpackThrust(normalP, { isFlightActive: true, isKeyFlight: true, keys: normalKeys });
    normalP.vy += CONFIG.GRAVITY;
    normalP.x += normalP.vx;
    normalP.y += normalP.vy;

    updateRaptorFlightTimers(turboP);
    const turboActive = updatePlayerTurboFlight(turboP, { turboHoldActive: true, keys: turboKeys });
    assert.equal(turboActive, true);
    // Wywolanie applyRaptorJetpackThrust w tej samej klatce NIE moze podwojnie spalic paliwa!
    applyRaptorJetpackThrust(turboP, { isFlightActive: true, isKeyFlight: true, keys: normalKeys });
    turboP.vy += CONFIG.GRAVITY;
    turboP.x += turboP.vx;
    turboP.y += turboP.vy;

    assert.ok(Number.isFinite(turboP.vx) && Number.isFinite(turboP.vy), 'Turbo nie moze produkowac NaN');
  }

  const vxRatio = turboP.vx / normalP.vx;
  const normalBurn = 125 - normalP.jetFuel;
  const turboBurn = 125 - turboP.jetFuel;
  const burnRatio = turboBurn / normalBurn;

  assert.ok(vxRatio >= 1.4, `Turbo vx (${turboP.vx.toFixed(2)}) powinno byc >= 1.4x standardowego (${normalP.vx.toFixed(2)}), ratio=${vxRatio.toFixed(2)}`);
  assert.ok(burnRatio >= 1.9 && burnRatio <= 2.5, `Turbo burn ratio powinno byc w 1.9x..2.5x (bylo: ${burnRatio.toFixed(2)})`);
  assert.ok(Math.abs(turboBurn - FRAMES * 0.70 * 2.15) < 0.05, 'Brak podwojnego poboru paliwa przy wywolaniu applyRaptorJetpackThrust');
  assert.ok(turboP.vy < normalP.vy || turboP.y < normalP.y, 'Turbo lot bez S powinien dawac mocniejsze wznoszenie niz zwykly lot');

  // Kontrolowany lot poziomy / lekkie nurkowanie przy S (down)
  const diveP = makeFlyer({ jetFuel: 125, y: 400, vx: 0, vy: -3.5 });
  for (let i = 0; i < 20; i++) {
    updatePlayerTurboFlight(diveP, { turboHoldActive: true, keys: { right: true, down: true } });
    diveP.vy += CONFIG.GRAVITY;
  }
  assert.ok(diveP.vy > 0 && diveP.vy <= 3.1, `Turbo + S powinno pozwalac na lekkie kontrolowane nurkowanie (vy=${diveP.vy.toFixed(2)})`);
  assert.ok(diveP.vx > 8.0, `Turbo + S + D powinno utrzymywac wysoka predkosc pozioma (vx=${diveP.vx.toFixed(2)})`);
}

// 4. Wejscia PC (Shift hold >= 150ms) i mobile (turboFlightHold) + resety ladowanie/przewrot
{
  const session = { shiftAirHoldStart: -1, shiftTurboHold: false, shiftTurboLockedUntilRelease: false };
  const keys = { shift: true };
  assert.equal(updatePcShiftTurboHold(session, keys, true, false, 1000), false, 'Krotki tap Shift nie uruchamia Turbo');
  assert.equal(updatePcShiftTurboHold(session, keys, true, false, 1140), false, '140ms < 150ms nie uruchamia Turbo');
  assert.equal(updatePcShiftTurboHold(session, keys, true, false, 1150), true, '150ms >= 150ms uruchamia Turbo');
  assert.equal(updatePcShiftTurboHold(session, keys, false, false, 1200), false, 'Ladowanie natychmiast wylacza PC Shift Turbo');
  keys.shift = false;
  assert.equal(updatePcShiftTurboHold(session, keys, true, false, 1250), false, 'Puszczenie Shift czysci stan');

  // Mobile action button hold -> turboFlightHold
  const mp = makeFlyer({ jetFuel: 125 });
  handleActionButtonTouchStart(77, 100, 100, mp, 2000);
  assert.equal(tickActionButtonHold(mp, 2100), false);
  assert.equal(tickActionButtonHold(mp, 2180), true, 'Przytrzymanie przycisku akcji >= 170ms wlacza turboFlightHold');
  assert.equal(mp.turboFlightHold, true);
  assert.equal(updatePlayerTurboFlight(mp, { turboHoldActive: mp.turboFlightHold }), true);
  assert.equal(mp.isTurboFlying, true);
  handleActionButtonTouchEnd(77, false, mp);
  assert.equal(mp.turboFlightHold, false);

  // Ladowanie resetuje isTurboFlying i turboIntensity
  const landP = makeFlyer({ jetFuel: 125 });
  updatePlayerTurboFlight(landP, { turboHoldActive: true, keys: { right: true } });
  assert.equal(landP.isTurboFlying, true);
  landP.onGround = true;
  applyLandingFeedback(landP, 4.0, { wasGrounded: false, regenFuel: false });
  assert.equal(landP.isTurboFlying, false);
  assert.equal(landP.turboIntensity, 0);

  // Start przewrotu (na ziemi i wymuszony w locie) + syncTurboFlightLifecycle resetuje isTurboFlying i turboIntensity
  const rollP = makeFlyer({ jetFuel: 125, onGround: false, isJumping: true });
  updatePlayerTurboFlight(rollP, { turboHoldActive: true, keys: { right: true } });
  assert.equal(rollP.isTurboFlying, true);
  rollP.isRolling = true;
  syncTurboFlightLifecycle(rollP);
  assert.equal(rollP.isTurboFlying, false);
  assert.equal(rollP.turboIntensity, 0);

  const groundRollP = makeFlyer({ jetFuel: 125, onGround: true, isJumping: false });
  groundRollP.isTurboFlying = true;
  groundRollP.turboIntensity = 0.8;
  assert.equal(startPlayerRoll(groundRollP, 1), true, 'Przewrot startuje normalnie na ziemi');
  syncTurboFlightLifecycle(groundRollP);
  assert.equal(groundRollP.isTurboFlying, false);
  assert.equal(groundRollP.turboIntensity, 0);
  resetTurboFlightState(rollP);
}

// 5. Poza sylwetki (lean ~12-18 deg bez psucia headPitch)
{
  const p = makeFlyer({ jetFuel: 125, vx: 10, vy: -2, facing: 1, yaw: 0 });
  p.isTurboFlying = true;
  p.turboIntensity = 1.0;
  p.isAiming = true;
  p.shootPoseTimer = 10;
  p.aimX = p.x + 250;
  p.aimY = p.y - 20;
  const floorY = 600;
  for (let i = 0; i < 40; i++) {
    p.torsoTilt = 0;
    const hipX = p.x + p.w * 0.5;
    const hipY = p.y + p.h - 40 + (p.pelvisY ?? -11.8);
    const targets = resolveBasePoseTargets(p, hipX, hipX, hipY, floorY, floorY - 3.5, floorY, Math.abs(p.vx), false, 1, true, 1, 0, false);
    smoothAndFinalizePose(p, targets, hipX, floorY - 3.5, Math.abs(p.vx), false, 1, 0, 1, true);
  }
  const leanDeg = p.pose.torsoTilt * (180 / Math.PI);
  assert.ok(leanDeg >= 12 && leanDeg <= 18.5, `Turbo lean powinien byc w zakresie 12-18 deg (bylo: ${leanDeg.toFixed(2)} deg)`);
  assert.ok(Number.isFinite(p.pose.headPitch), 'headPitch musi pozostac skonczony');
}

// 6. Audyt GPU dla plazmowego plomienia Turbo (zero gradientow, shadowBlur, ctx.filter, setTransform)
{
  let linearGradCalls = 0;
  let radialGradCalls = 0;
  let maxShadowBlur = 0;
  let filterSet = 0;
  let setTransformCalls = 0;
  let strokeCalls = 0;
  const mockCtx = {
    _shadowBlur: 0,
    set shadowBlur(v) {
      this._shadowBlur = v;
      if (v > maxShadowBlur) maxShadowBlur = v;
    },
    get shadowBlur() { return this._shadowBlur; },
    set filter(_v) { filterSet++; },
    createLinearGradient() { linearGradCalls++; return { addColorStop() {} }; },
    createRadialGradient() { radialGradCalls++; return { addColorStop() {} }; },
    setTransform() { setTransformCalls++; },
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    ellipse() {},
    closePath() {},
    fill() {},
    stroke() { strokeCalls++; }
  };

  const pal = getJetpackFlamePalette('#f97316');
  drawJetpackThrustPlume(mockCtx, 100, 100, 6.4, Math.PI / 2, 1.3, pal, {
    dynamicRaptor: true,
    boost: true,
    jukeBoost: false,
    turboIntensity: 1.0
  });
  assert.equal(linearGradCalls, 0, 'Brak createLinearGradient w trybie Turbo');
  assert.equal(radialGradCalls, 0, 'Brak createRadialGradient w trybie Turbo');
  assert.equal(maxShadowBlur, 0, 'Brak shadowBlur > 0 w trybie Turbo');
  assert.equal(filterSet, 0, 'Brak ctx.filter w trybie Turbo');
  assert.equal(setTransformCalls, 0, 'Brak setTransform w trybie Turbo');
  assert.ok(strokeCalls >= 1, 'W trybie Turbo powinny byc rysowane lekkie pierscienie / smugi pedu');
}

console.log('[PASS] test-turbo-flight: wszystkie asercje +25% paliwa, histerezy, fizyki, wejsc PC/mobile, pozy i audytu GPU zakonczone sukcesem.');
