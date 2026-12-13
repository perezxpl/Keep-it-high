// =========================================================================
// TEST-RAPTOR-FLIGHT-FEEL.JS
// Weryfikacja fizyki lotu Raptora, gestow Air Juke (Opcja B + PC),
// izolacji klas Striker/Enforcer oraz audytu GPU (zero createLinearGradient).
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
globalThis.performance = { now: () => Date.now() };
globalThis.localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {}
};

await import('../js/config.js');
await import('../js/world.js');
const { createPlayerInstance } = await import('../js/player/state.js');
const {
  RaptorClass,
  ensureRaptorFlightState,
  updateRaptorAirJukeInput,
  applyRaptorJetpackThrust,
  updateRaptorFlightTimers
} = await import('../js/classes/aero.js');
const { StrikerClass } = await import('../js/classes/striker.js');
const { EnforcerClass } = await import('../js/classes/enforcer.js');
const { drawJetpackThrustPlume, getJetpackFlamePalette } = await import('../js/player/jetpack.js');

function makeRaptor(overrides = {}) {
  const p = createPlayerInstance({ x: 400, y: 300, isBot: false, name: 'Raptor', team: 'CYAN', currentClass: RaptorClass, ...overrides });
  RaptorClass.onInit(p);
  Object.assign(p, overrides);
  return p;
}

// 1. Ignition Snap & cooldown + Fall-Arrest Braking
{
  const p = makeRaptor({ vy: 4.5, onGround: false, isJumping: true });
  const pNoIgnite = makeRaptor({ vy: 4.5, onGround: false, isJumping: true });
  ensureRaptorFlightState(pNoIgnite).ignitionCooldown = 20;

  applyRaptorJetpackThrust(p, {
    isFlightActive: true,
    isKeyFlight: true,
    keys: { up: true, left: false, right: false }
  });
  applyRaptorJetpackThrust(pNoIgnite, {
    isFlightActive: true,
    isKeyFlight: true,
    keys: { up: true, left: false, right: false }
  });

  assert.equal(p.raptorFlight.ignitionTimer, 6, 'Ignition Snap powinien ustawic ignitionTimer = 6');
  assert.equal(p.raptorFlight.ignitionCooldown, 28, 'Ignition Snap powinien ustawic cooldown = 28');
  assert.ok(p.vy < pNoIgnite.vy, 'Ignition Snap powinien dac wyraznie mocniejszy impuls w gore niz lot bez zaplonu');

  // Fall-Arrest Braking: wyhamowanie spadania (vy > 1.2) jest szybsze niz zwykly wznos
  const pFalling = makeRaptor({ vy: 3.5, onGround: false, isJumping: true });
  ensureRaptorFlightState(pFalling).ignitionCooldown = 20;
  ensureRaptorFlightState(pFalling).wasJetpacking = true;
  const pRising = makeRaptor({ vy: 0.2, onGround: false, isJumping: true });
  ensureRaptorFlightState(pRising).ignitionCooldown = 20;
  ensureRaptorFlightState(pRising).wasJetpacking = true;

  const dvFallingBefore = pFalling.vy;
  const dvRisingBefore = pRising.vy;
  applyRaptorJetpackThrust(pFalling, { isFlightActive: true, isKeyFlight: true, keys: { up: true } });
  applyRaptorJetpackThrust(pRising, { isFlightActive: true, isKeyFlight: true, keys: { up: true } });
  const deltaFall = dvFallingBefore - pFalling.vy;
  const deltaRise = dvRisingBefore - pRising.vy;
  assert.ok(deltaFall > deltaRise * 1.4, `Fall-Arrest powinien hamowac spadanie ~1.6x mocniej (fall=${deltaFall.toFixed(3)} vs rise=${deltaRise.toFixed(3)})`);
}

// 2. Counter-Thrust (ostre hamowanie przy zmianie kierunku w locie)
{
  const pCounter = makeRaptor({ vx: 6.5, airVx: 6.5, onGround: false, isJumping: true });
  const pDrift = makeRaptor({ vx: 6.5, airVx: 6.5, onGround: false, isJumping: true });

  applyRaptorJetpackThrust(pCounter, {
    isFlightActive: true,
    isKeyFlight: true,
    keys: { up: true, left: true, right: false }
  });
  applyRaptorJetpackThrust(pDrift, {
    isFlightActive: true,
    isKeyFlight: true,
    keys: { up: true, left: false, right: false }
  });

  assert.equal(pCounter.raptorFlight.isBraking, true, 'Counter-Thrust powinien ustawic isBraking = true');
  assert.equal(pDrift.raptorFlight.isBraking, false, 'Dryf neutralny nie powinien ustawiac isBraking');
  assert.ok(pCounter.vx < pDrift.vx - 2.0, `Counter-Thrust powinien wyhamowac vx znacznie szybciej niz dryf (${pCounter.vx.toFixed(2)} vs ${pDrift.vx.toFixed(2)})`);
}

// 3. Mobile Option B: podwojne szarpniecie axisX przy ciaglym trzymaniu axisY < -0.5
{
  const p = makeRaptor({ onGround: false, isJumping: true, jetFuel: 150 });
  const keys = { left: false, right: false, shift: false, up: false };
  const stick = { active: true, axisX: 0.80, axisY: -0.80 };

  assert.equal(updateRaptorAirJukeInput(p, keys, stick, true, 1000), false);
  stick.axisX = 0.15; // powrot poziomy przy ciaglym trzymaniu lotu w gore!
  assert.equal(updateRaptorAirJukeInput(p, keys, stick, true, 1080), false);
  stick.axisX = 0.85;
  const triggered = updateRaptorAirJukeInput(p, keys, stick, true, 1180);

  assert.equal(triggered, true, 'Podwojne szarpniecie axisX przy ciaglym axisY = -0.80 powinno odpalic Air Juke');
  assert.equal(p.jetFuel, 126, 'Air Juke powinien zuzyc 24 paliwa');
  assert.equal(p.raptorFlight.jukeTimer, 8, 'Air Juke powinien ustawic jukeTimer = 8');
  assert.equal(p.raptorFlight.jukeCooldown, 40, 'Air Juke powinien ustawic jukeCooldown = 40');
  assert.ok(p.vx > 8.0, 'Air Juke w prawo powinien nadac duza dodatnia predkosc vx');
}

// 4. Mobile Option B: Whip-Reversal (<= 180 ms) oraz ignorowanie szarpniecia w dol
{
  const p = makeRaptor({ onGround: false, isJumping: true, jetFuel: 150 });
  const keys = { left: false, right: false, shift: false, up: false };
  const stick = { active: true, axisX: -0.70, axisY: -0.60 };

  assert.equal(updateRaptorAirJukeInput(p, keys, stick, true, 2000), false);
  stick.axisX = 0.85;
  const triggeredWhip = updateRaptorAirJukeInput(p, keys, stick, true, 2120);
  assert.equal(triggeredWhip, true, 'Whip-Reversal w <= 180 ms powinien odpalic natychmiastowy Air Juke');
  assert.ok(p.raptorFlight.jukeDirX > 0, 'Whip-Reversal powinien skierowac unik w nowym kierunku');

  // Szarpniecie w dol NIE moze odpalic Air Juke (kolizja z drop-through)
  const pDown = makeRaptor({ onGround: false, isJumping: true, jetFuel: 150 });
  const stickDown = { active: true, axisX: 0.85, axisY: 0.70 };
  assert.equal(updateRaptorAirJukeInput(pDown, keys, stickDown, true, 3000), false);
  stickDown.axisX = 0.1;
  assert.equal(updateRaptorAirJukeInput(pDown, keys, stickDown, true, 3060), false);
  stickDown.axisX = 0.85;
  assert.equal(updateRaptorAirJukeInput(pDown, keys, stickDown, true, 3120), false, 'Szarpniecie przy axisY > 0.55 nie moze wyzwalac Air Juke');
}

// 5. PC Air Juke: Shift oraz podwojny tap A/D
{
  const pShift = makeRaptor({ onGround: false, isJumping: true, jetFuel: 150, facing: 1 });
  const keys = { left: false, right: true, shift: true, up: false };
  assert.equal(updateRaptorAirJukeInput(pShift, keys, null, true, 4000), true, 'Shift w powietrzu powinien odpalic Air Juke');
  assert.equal(pShift.raptorFlight.jukeTimer, 8);

  const pDoubleTap = makeRaptor({ onGround: false, isJumping: true, jetFuel: 150 });
  const kTap = { left: false, right: false, shift: false, up: false };
  kTap.left = true;
  assert.equal(updateRaptorAirJukeInput(pDoubleTap, kTap, null, true, 5000), false);
  kTap.left = false;
  assert.equal(updateRaptorAirJukeInput(pDoubleTap, kTap, null, true, 5060), false);
  kTap.left = true;
  assert.equal(updateRaptorAirJukeInput(pDoubleTap, kTap, null, true, 5160), true, 'Podwojny tap A w <= 280 ms powinien odpalic Air Juke w lewo');
  assert.ok(pDoubleTap.raptorFlight.jukeDirX < 0);
}

// 6. Izolacja klas: Striker i Enforcer nie wyzwalaja raptorFlight
{
  const striker = createPlayerInstance({ x: 400, y: 300, isBot: false, name: 'Striker', team: 'CYAN', currentClass: StrikerClass });
  StrikerClass.onInit(striker);
  const enforcer = createPlayerInstance({ x: 400, y: 300, isBot: false, name: 'Enforcer', team: 'CYAN', currentClass: EnforcerClass });
  EnforcerClass.onInit(enforcer);

  const keys = { left: false, right: true, shift: true, up: true };
  assert.equal(updateRaptorAirJukeInput(striker, keys, null, true, 6000), false);
  assert.equal(updateRaptorAirJukeInput(enforcer, keys, null, true, 6000), false);
  applyRaptorJetpackThrust(striker, { isFlightActive: true, isKeyFlight: true, keys });
  applyRaptorJetpackThrust(enforcer, { isFlightActive: true, isKeyFlight: true, keys });
  assert.equal(striker.raptorFlight, undefined, 'STRIKER nie moze miec zainicjalizowanego raptorFlight');
  assert.equal(enforcer.raptorFlight, undefined, 'ENFORCER nie moze miec zainicjalizowanego raptorFlight');
}

// 7. Audyt mobilnego GPU: zero createLinearGradient / createRadialGradient / shadowBlur > 0 w drawJetpackThrustPlume
{
  let linearGradCalls = 0;
  let radialGradCalls = 0;
  let maxShadowBlur = 0;
  const mockCtx = {
    _shadowBlur: 0,
    set shadowBlur(v) {
      this._shadowBlur = v;
      if (v > maxShadowBlur) maxShadowBlur = v;
    },
    get shadowBlur() { return this._shadowBlur; },
    createLinearGradient() { linearGradCalls++; return { addColorStop() {} }; },
    createRadialGradient() { radialGradCalls++; return { addColorStop() {} }; },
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
    fill() {}
  };

  const pal = getJetpackFlamePalette('#00e5ff');
  drawJetpackThrustPlume(mockCtx, 100, 100, 6.0, Math.PI / 2, 1.0, pal, { dynamicRaptor: true, boost: true });
  assert.equal(linearGradCalls, 0, 'drawJetpackThrustPlume nie moze wywolywac createLinearGradient');
  assert.equal(radialGradCalls, 0, 'drawJetpackThrustPlume nie moze wywolywac createRadialGradient');
  assert.equal(maxShadowBlur, 0, 'drawJetpackThrustPlume nie moze ustawiac shadowBlur > 0');

  // Symulacja ring buffera afterimage (zero nowych tablic podczas tickow)
  const p = makeRaptor({ onGround: false, isJumping: true, jetFuel: 150 });
  updateRaptorAirJukeInput(p, { right: true, shift: true }, null, true, 7000);
  const ptsRef = p.raptorFlight.afterimagePoints;
  for (let i = 0; i < 8; i++) {
    updateRaptorFlightTimers(p);
  }
  assert.equal(p.raptorFlight.afterimagePoints, ptsRef, 'Pula afterimagePoints musi byc stala referencja (zero alokacji)');
  assert.equal(p.raptorFlight.jukeTimer, 0, 'Po 8 klatkach jukeTimer powinien wygasnac do 0');
}

console.log('[PASS] test-raptor-flight-feel: wszystkie asercje fizyki, gestow Opcji B, izolacji klas i audytu GPU zakonczone sukcesem.');
