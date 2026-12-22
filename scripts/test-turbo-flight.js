// =========================================================================
// TEST-TURBO-FLIGHT.JS
// Weryfikacja: pojemnosci paliwa jetpacka (144), regeneracji (3.25),
// histerezy 8%, benchmarku 20 klatek w gore/poziomie, braku podwojnego poboru
// paliwa, wejsc PC (Shift hold >= 150ms) i mobile (turboFlightHold),
// resetow na ladowaniu/przewrocie, pozy w poseSolver, braku paska HUD,
// diegetycznych diod LED oraz audytu GPU VFX.
// =========================================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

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

// 1. Pojemnosc paliwa 144 (+25% -> +15%) i regeneracja 3.25
{
  assert.equal(CONFIG.JETPACK_MAX_FUEL, 144, 'CONFIG.JETPACK_MAX_FUEL powinno wynosic 144');
  assert.equal(TURBO_FLIGHT_CONFIG.BASE_MAX_FUEL, 144, 'TURBO_FLIGHT_CONFIG.BASE_MAX_FUEL powinno wynosic 144');
  assert.equal(StrikerClass.stats.jetMax, 144, 'StrikerClass.stats.jetMax powinno wynosic 144');
  assert.equal(RaptorClass.stats.jetMax, 144, 'RaptorClass.stats.jetMax powinno wynosic 144');
  assert.equal(MOVEMENT_FEEL_CONFIG.LANDING_JET_FUEL_REGEN, 3.25, 'LANDING_JET_FUEL_REGEN powinno wynosic 3.25');
  assert.equal(TURBO_FLIGHT_CONFIG.FUEL_BURN_PER_FRAME, 1.48, 'FUEL_BURN_PER_FRAME powinno wynosic 1.48');

  const fresh = createPlayerInstance({ x: 300, y: 300, currentClass: StrikerClass });
  assert.equal(fresh.jetMax, 144, 'Nowy gracz musi miec jetMax === 144');
  assert.equal(fresh.jetFuel, 144, 'Nowy gracz musi startowac z pelnym bakiem 144');

  fresh.jetFuel = 17;
  resetCombatantMatchState(fresh);
  assert.equal(fresh.jetMax, 144, 'Po resecie meczu jetMax musi wynosic 144');
  assert.equal(fresh.jetFuel, 144, 'Po resecie meczu jetFuel musi byc napelniony do 144');
  assert.equal(fresh.isTurboFlying, false, 'Po resecie meczu isTurboFlying musi byc false');
  assert.equal(fresh.turboIntensity, 0, 'Po resecie meczu turboIntensity musi byc 0');
}

// 2. Histereza 8% (11.52 / 144) oraz blokady na ziemi / w przewrocie / po smierci
{
  const onGroundP = makeFlyer({ onGround: true, isJumping: false, jetFuel: 144 });
  assert.equal(
    updatePlayerTurboFlight(onGroundP, { turboHoldActive: true, keys: { right: true } }),
    false,
    'Turbo lot nie moze wlaczyc sie na ziemi'
  );
  assert.equal(onGroundP.isTurboFlying, false);

  const rollingP = makeFlyer({ isRolling: true, jetFuel: 144 });
  assert.equal(
    updatePlayerTurboFlight(rollingP, { turboHoldActive: true, keys: { right: true } }),
    false,
    'Turbo lot nie moze wlaczyc sie podczas przewrotu'
  );
  assert.equal(rollingP.isTurboFlying, false);

  const deadP = makeFlyer({ isDead: true, jetFuel: 144 });
  assert.equal(
    updatePlayerTurboFlight(deadP, { turboHoldActive: true, keys: { right: true } }),
    false,
    'Turbo lot nie moze wlaczyc sie po smierci'
  );

  // Ponizej 8% (11.52 dla baku 144) nie startuje
  const belowMin = makeFlyer({ jetFuel: 11.4 });
  assert.equal(
    updatePlayerTurboFlight(belowMin, { turboHoldActive: true, keys: { right: true } }),
    false,
    'Turbo lot nie moze wystartowac ponizej progu 8% (11.4 / 144)'
  );
  assert.equal(belowMin.isTurboFlying, false);

  // Na dokladnie 8% (11.52 / 144) startuje i dziala plynnie do zera
  const atMin = makeFlyer({ jetFuel: 11.52 });
  let activeFrames = 0;
  for (let i = 0; i < 20; i++) {
    const active = updatePlayerTurboFlight(atMin, { turboHoldActive: true, keys: { right: true } });
    if (active) activeFrames++;
    else break;
  }
  assert.ok(activeFrames >= 7 && activeFrames <= 9, `Turbo z 11.52 paliwa powinno dzialac 7-9 klatek (bylo: ${activeFrames})`);
  assert.equal(atMin.jetFuel, 0, 'Po wyczerpaniu paliwa jetFuel === 0');
  assert.equal(atMin.isTurboFlying, false, 'Po wyczerpaniu paliwa isTurboFlying === false');

  // Ramp-up (6-8 klatek) i ramp-down (~6 klatek) turboIntensity
  const rampP = makeFlyer({ jetFuel: 144 });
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

// 3. Benchmark 20 klatek (wznoszenie, poziom, spalanie, brak podwojnego poboru, fall-arrest, prog w dol)
{
  function run20FrameFlight(mode) {
    const p = makeFlyer({ jetFuel: 144, y: 1000, vx: 0, vy: 0 });
    const startY = p.y;
    let minVy = 0;
    let maxVx = 0;
    for (let i = 0; i < 20; i++) {
      updateRaptorFlightTimers(p);
      if (mode === 'normal_pc') {
        applyRaptorJetpackThrust(p, { isFlightActive: true, isKeyFlight: true, keys: { up: true } });
      } else if (mode === 'normal_horiz') {
        applyRaptorJetpackThrust(p, { isFlightActive: true, isKeyFlight: true, keys: { up: true, right: true } });
      } else if (mode === 'turbo_neutral') {
        assert.equal(updatePlayerTurboFlight(p, { turboHoldActive: true, keys: {} }), true);
        // Brak podwojnego poboru paliwa przy jednoczesnym wywolaniu applyRaptorJetpackThrust
        applyRaptorJetpackThrust(p, { isFlightActive: true, isKeyFlight: true, keys: { up: true } });
      } else if (mode === 'turbo_up') {
        assert.equal(updatePlayerTurboFlight(p, { turboHoldActive: true, keys: { up: true } }), true);
      } else if (mode === 'turbo_horiz') {
        assert.equal(updatePlayerTurboFlight(p, { turboHoldActive: true, keys: { right: true } }), true);
      }
      p.vy += CONFIG.GRAVITY;
      p.x += p.vx;
      p.y += p.vy;
      assert.ok(Number.isFinite(p.vx) && Number.isFinite(p.vy), 'Lot nie moze produkowac NaN');
      if (p.vy < minVy) minVy = p.vy;
      if (p.vx > maxVx) maxVx = p.vx;
    }
    return {
      climbedPx: startY - p.y,
      peakVy: minVy,
      peakVx: maxVx,
      fuelUsed: 144 - p.jetFuel
    };
  }

  const normalPc = run20FrameFlight('normal_pc');
  const turboNeutral = run20FrameFlight('turbo_neutral');
  const turboUp = run20FrameFlight('turbo_up');
  const normalHoriz = run20FrameFlight('normal_horiz');
  const turboHoriz = run20FrameFlight('turbo_horiz');

  assert.ok(
    turboNeutral.climbedPx >= normalPc.climbedPx * 1.65,
    `Turbo neutral (${turboNeutral.climbedPx.toFixed(2)}px) musi wznosic >= 1.65x wyzej niz zwykly PC (${normalPc.climbedPx.toFixed(2)}px)`
  );
  assert.ok(
    Math.abs(turboNeutral.peakVy) >= 9.2,
    `Turbo neutral peak |vy| (${Math.abs(turboNeutral.peakVy).toFixed(2)}) musi byc >= 9.2`
  );
  assert.ok(
    turboUp.climbedPx >= normalPc.climbedPx * 1.65 && turboUp.climbedPx > turboNeutral.climbedPx,
    `Turbo up (${turboUp.climbedPx.toFixed(2)}px) musi byc >= 1.65x normalPc i wyzej niz neutral (${turboNeutral.climbedPx.toFixed(2)}px)`
  );
  assert.ok(
    Math.abs(turboUp.peakVy) >= 10.2,
    `Turbo up peak |vy| (${Math.abs(turboUp.peakVy).toFixed(2)}) musi byc >= 10.2`
  );
  assert.ok(
    turboHoriz.peakVx >= normalHoriz.peakVx * 1.75,
    `Turbo horiz peak vx (${turboHoriz.peakVx.toFixed(2)}) musi byc >= 1.75x normal (${normalHoriz.peakVx.toFixed(2)})`
  );
  assert.ok(
    Math.abs(turboNeutral.fuelUsed - 20 * 1.48) < 0.05,
    `Brak podwojnego poboru paliwa (zuzyto ${turboNeutral.fuelUsed.toFixed(2)}, oczekiwano ${(20 * 1.48).toFixed(2)})`
  );
  const burnRatio = turboNeutral.fuelUsed / normalPc.fuelUsed;
  assert.ok(burnRatio >= 1.9 && burnRatio <= 2.3, `Turbo burn ratio powinno byc w 1.9x..2.3x (bylo: ${burnRatio.toFixed(2)})`);

  // Szybkie wyhamowanie spadania (fall arrest)
  const fallP = makeFlyer({ jetFuel: 144, y: 600, vx: 0, vy: 6.0 });
  let reversedIn = 0;
  for (let i = 1; i <= 10; i++) {
    updatePlayerTurboFlight(fallP, { turboHoldActive: true, keys: {} });
    fallP.vy += CONFIG.GRAVITY;
    if (fallP.vy < 0 && reversedIn === 0) reversedIn = i;
  }
  assert.ok(reversedIn > 0 && reversedIn <= 5, `Turbo powinno wyhamowac spadanie vy=+6.0 w <= 5 klatek (bylo: ${reversedIn})`);

  // Mobile drift w dol (axisY = 0.30 <= 0.45) nadal wznosi!
  const driftP = makeFlyer({ jetFuel: 144, y: 800, vx: 0, vy: 0 });
  for (let i = 0; i < 15; i++) {
    updatePlayerTurboFlight(driftP, {
      turboHoldActive: true,
      leftStick: { active: true, axisX: 0.9, axisY: 0.30 }
    });
    driftP.vy += CONFIG.GRAVITY;
  }
  assert.ok(driftP.vy < -4.0, `Lekkie omskniecie kciuka w dol (0.30) nadal powinno wznosic (vy=${driftP.vy.toFixed(2)})`);

  // Kontrolowany lot poziomy / lekkie nurkowanie przy S (down) lub axisY > 0.45
  const diveP = makeFlyer({ jetFuel: 144, y: 400, vx: 0, vy: -3.5 });
  for (let i = 0; i < 20; i++) {
    updatePlayerTurboFlight(diveP, { turboHoldActive: true, keys: { right: true, down: true } });
    diveP.vy += CONFIG.GRAVITY;
  }
  assert.ok(diveP.vy >= 0 && diveP.vy <= 3.0, `Turbo + S powinno pozwalac na lekkie kontrolowane nurkowanie (vy=${diveP.vy.toFixed(2)})`);
  assert.ok(diveP.vx > 10.0, `Turbo + S + D powinno utrzymywac wysoka predkosc pozioma (vx=${diveP.vx.toFixed(2)})`);

  const stickDiveP = makeFlyer({ jetFuel: 144, y: 400, vx: 0, vy: -2.0 });
  for (let i = 0; i < 20; i++) {
    updatePlayerTurboFlight(stickDiveP, {
      turboHoldActive: true,
      leftStick: { active: true, axisX: 0.6, axisY: 0.70 }
    });
    stickDiveP.vy += CONFIG.GRAVITY;
  }
  assert.ok(stickDiveP.vy >= 0 && stickDiveP.vy <= 3.0, `Turbo + stick axisY=0.70 powinno pozwalac na lekkie nurkowanie (vy=${stickDiveP.vy.toFixed(2)})`);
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
  const mp = makeFlyer({ jetFuel: 144 });
  handleActionButtonTouchStart(77, 100, 100, mp, 2000);
  assert.equal(tickActionButtonHold(mp, 2100), false);
  assert.equal(tickActionButtonHold(mp, 2180), true, 'Przytrzymanie przycisku akcji >= 170ms wlacza turboFlightHold');
  assert.equal(mp.turboFlightHold, true);
  assert.equal(updatePlayerTurboFlight(mp, { turboHoldActive: mp.turboFlightHold }), true);
  assert.equal(mp.isTurboFlying, true);
  handleActionButtonTouchEnd(77, false, mp);
  assert.equal(mp.turboFlightHold, false);

  // Ladowanie resetuje isTurboFlying i turboIntensity
  const landP = makeFlyer({ jetFuel: 144 });
  updatePlayerTurboFlight(landP, { turboHoldActive: true, keys: { right: true } });
  assert.equal(landP.isTurboFlying, true);
  landP.onGround = true;
  applyLandingFeedback(landP, 4.0, { wasGrounded: false, regenFuel: false });
  assert.equal(landP.isTurboFlying, false);
  assert.equal(landP.turboIntensity, 0);

  // Start przewrotu (na ziemi i wymuszony w locie) + syncTurboFlightLifecycle resetuje isTurboFlying i turboIntensity
  const rollP = makeFlyer({ jetFuel: 144, onGround: false, isJumping: true });
  updatePlayerTurboFlight(rollP, { turboHoldActive: true, keys: { right: true } });
  assert.equal(rollP.isTurboFlying, true);
  rollP.isRolling = true;
  syncTurboFlightLifecycle(rollP);
  assert.equal(rollP.isTurboFlying, false);
  assert.equal(rollP.turboIntensity, 0);

  const groundRollP = makeFlyer({ jetFuel: 144, onGround: true, isJumping: false });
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
  const p = makeFlyer({ jetFuel: 144, vx: 10, vy: -2, facing: 1, yaw: 0 });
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

// 7. Audyt statyczny: brak ekranowego paska paliwa w HUD + diegetyczne diody LED na jetpacku
{
  const hudSrc = fs.readFileSync(path.join(ROOT_DIR, 'js/ui/hudCanvas.js'), 'utf8');
  const mobileHudSrc = fs.readFileSync(path.join(ROOT_DIR, 'js/ui/mobileTopHud.js'), 'utf8');
  const equipSrc = fs.readFileSync(path.join(ROOT_DIR, 'js/player/limbs/equipment.js'), 'utf8');

  for (const forbidden of ['showJetBar', 'isTurboHud', 'PASEK PALIWA JETPACK']) {
    assert.ok(!hudSrc.includes(forbidden), `hudCanvas.js nie moze zawierac ${forbidden}`);
    assert.ok(!mobileHudSrc.includes(forbidden), `mobileTopHud.js nie moze zawierac ${forbidden}`);
  }
  assert.ok(equipSrc.includes('p.jetMax || 144'), 'equipment.js musi uzywac fallbacku p.jetMax || 144');
  assert.ok(
    equipSrc.includes('turboInt > 0.15') && equipSrc.includes('#7ef9ff') && equipSrc.includes('#00e5ff'),
    'equipment.js musi przelaczac diody LED na cyjan (#7ef9ff / #00e5ff) podczas Turbo'
  );
}

console.log('[PASS] test-turbo-flight: wszystkie asercje 144 paliwa, regeneracji 3.25, benchmarku wznoszenia/poziomu, histerezy, wejsc PC/mobile, braku paska HUD, diod LED i audytu GPU zakonczone sukcesem.');
