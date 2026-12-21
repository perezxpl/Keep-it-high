// =========================================================================
// TEST-RAPTOR-FLIGHT-FEEL.JS
// Weryfikacja fizyki lotu Raptora, przycisku akcji ZRYW (360 deg + PC Shift),
// braku przypadkowych gestow flick/double-tap, izolacji klas i audytu GPU.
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
  triggerRaptorButtonJuke,
  applyRaptorJetpackThrust,
  updateRaptorFlightTimers
} = await import('../js/classes/aero.js');
const { StrikerClass } = await import('../js/classes/striker.js');
const { CLASSES, normalizeGender } = await import('../js/classes/index.js');
const { drawJetpackThrustPlume, getJetpackFlamePalette } = await import('../js/player/jetpack.js');
const {
  pockets,
  leftStick,
  updateMobileControlStates,
  handleDynamicActionButtonPress
} = await import('../js/mobileControls.js');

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

// 2. Counter-Thrust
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

// 3. Brak samoistnego odpalania Air Juke z gestow lewego drazka (podwojny flick / whip-reversal)
{
  const p = makeRaptor({ onGround: false, isJumping: true, jetFuel: 150 });
  const keys = { left: false, right: false, shift: false, up: false };
  const stick = { active: true, axisX: 0.85, axisY: -0.80 };

  assert.equal(updateRaptorAirJukeInput(p, keys, stick, true, 1000), false);
  stick.axisX = 0.10;
  assert.equal(updateRaptorAirJukeInput(p, keys, stick, true, 1080), false);
  stick.axisX = 0.90;
  assert.equal(updateRaptorAirJukeInput(p, keys, stick, true, 1150), false, 'Podwojny flick axisX NIE moze juz odpalac Air Juke');
  stick.axisX = -0.90;
  assert.equal(updateRaptorAirJukeInput(p, keys, stick, true, 1220), false, 'Whip-Reversal NIE moze juz odpalac Air Juke');
  assert.equal(p.raptorFlight.jukeTimer, 0);
}

// 4. Przycisk akcji ZRYW (handleDynamicActionButtonPress / triggerRaptorButtonJuke) + 360 deg + kontekst HUD
{
  // 4a. Skos w gore i w prawo
  const pDiag = makeRaptor({ onGround: false, isJumping: true, jetFuel: 150, facing: 1 });
  leftStick.active = true;
  leftStick.axisX = 0.6;
  leftStick.axisY = -0.8;

  updateMobileControlStates(pDiag, leftStick);
  assert.equal(pockets.action.currentMode, 'JUKE', 'W powietrzu dla Raptora tryb przycisku akcji to JUKE');
  assert.equal(pockets.action.label, 'DASH', 'W powietrzu dla Raptora etykieta przycisku akcji to DASH');

  const okDiag = handleDynamicActionButtonPress(pDiag, null, 600);
  assert.equal(okDiag, true, 'Przycisk akcji w powietrzu powinien odpalic Air Juke');
  assert.equal(pDiag.jetFuel, 122, 'Air Juke powinien zuzyc 28 paliwa');
  assert.equal(pDiag.raptorFlight.jukeTimer, 10, 'jukeTimer powinien wynosic 10');
  assert.equal(pDiag.raptorFlight.jukeCooldown, 36, 'jukeCooldown powinien wynosic 36');
  const startSpeed = Math.hypot(pDiag.vx, pDiag.vy);
  assert.ok(startSpeed >= 14.5, `Predkosc startowa powinna wynosic >= 14.5 (otrzymano ${startSpeed.toFixed(2)})`);
  assert.ok(pDiag.vx > 8.0 && pDiag.vy < -11.0, 'Wektor 360 powinien skierowac zryw w skos gora-prawo');

  // 4b. Nurkowanie w dol
  const pDive = makeRaptor({ onGround: false, isJumping: true, jetFuel: 150 });
  const okDive = triggerRaptorButtonJuke(pDive, { active: true, axisX: 0.0, axisY: 1.0 });
  assert.equal(okDive, true);
  assert.ok(pDive.vy > 14.5 && Math.abs(pDive.vx) < 0.1, 'Wychylenie w dol powinno dac pionowe nurkowanie');

  // 4c. Neutralny drazek -> kierunek player.facing
  const pNeutral = makeRaptor({ onGround: false, isJumping: true, jetFuel: 150, facing: -1 });
  const okNeutral = triggerRaptorButtonJuke(pNeutral, { active: false, axisX: 0, axisY: 0 });
  assert.equal(okNeutral, true);
  assert.ok(pNeutral.vx < -14.0, 'Przy neutralnym drazku zryw powinien isc w strone player.facing');

  // 4d. Na ziemi wraca normalny kontekst przycisku akcji
  const pGrounded = makeRaptor({ onGround: true, isJumping: false, vy: 0, isCrouching: false, isProne: false });
  updateMobileControlStates(pGrounded, leftStick);
  assert.equal(pockets.action.currentMode, 'ROLL', 'Na ziemi Raptor wraca do trybu ROLL');
  assert.equal(pockets.action.label, 'ROLL');
  leftStick.active = false;
  leftStick.axisX = 0;
  leftStick.axisY = 0;
}

// 5. PC: czysty Shift (8-kierunkowy) i brak odpalania z podwojnego A/D
{
  const pDoubleTap = makeRaptor({ onGround: false, isJumping: true, jetFuel: 150 });
  const kTap = { left: false, right: false, shift: false, up: false, down: false };
  kTap.left = true;
  assert.equal(updateRaptorAirJukeInput(pDoubleTap, kTap, null, true, 5000), false);
  kTap.left = false;
  assert.equal(updateRaptorAirJukeInput(pDoubleTap, kTap, null, true, 5060), false);
  kTap.left = true;
  assert.equal(updateRaptorAirJukeInput(pDoubleTap, kTap, null, true, 5140), false, 'Podwojny tap A NIE moze juz odpalac Air Juke');

  const pShift = makeRaptor({ onGround: false, isJumping: true, jetFuel: 150, facing: 1 });
  const kShift = { left: false, right: true, shift: true, up: true, down: false };
  assert.equal(updateRaptorAirJukeInput(pShift, kShift, null, true, 5200), true, 'Shift + W + D powinien odpalic Air Juke w skos gora-prawo');
  assert.ok(pShift.vx > 10.0 && pShift.vy < -10.0);
}

// 6. Ujednolicony profil bazowy: jetpack: true / rocketBoots: false dla obu plci + migracja starych klas
{
  const keys = { left: false, right: true, shift: true, up: true };

  // 6a. Migracja: stare classId (RAPTOR/ENFORCER) wskazuja ten sam ujednolicony profil STRIKER
  assert.equal(CLASSES.RAPTOR, StrikerClass, 'RAPTOR migruje do profilu bazowego STRIKER');
  assert.equal(CLASSES.ENFORCER, StrikerClass, 'ENFORCER migruje do profilu bazowego STRIKER');
  assert.equal(normalizeGender('ENFORCER'), 'male', 'Stary classId bez plci migruje do male');
  assert.equal(normalizeGender('female'), 'female');

  // 6b. Bazowy lot jetpacka dziala identycznie dla male i female (rocketBoots wylaczone domyslnie)
  let nowMs = 6000;
  for (const gender of ['male', 'female']) {
    const op = makeRaptor({ onGround: false, isJumping: true, jetFuel: 150, facing: 1, gender });
    assert.equal(op.gender, gender, `Plec ${gender} musi zostac zachowana`);
    assert.equal(op.equipment.jetpack, true, `${gender}: jetpack domyslnie true`);
    assert.equal(op.equipment.rocketBoots, false, `${gender}: rocketBoots domyslnie false`);
    nowMs += 500;
    assert.equal(updateRaptorAirJukeInput(op, keys, null, true, nowMs), true, `${gender}: bazowy Air Juke jetpacka musi dzialac`);
    assert.ok(op.raptorFlight, `${gender}: raptorFlight musi zostac zainicjalizowany dla jetpacka`);
  }

  // 6c. Izolacja: po jawnym wlaczeniu rocketBoots i wylaczeniu jetpacka mechanika Air Juke jetpacka jest blokowana
  const boots = createPlayerInstance({ x: 400, y: 300, isBot: false, name: 'Boots', team: 'CYAN', currentClass: StrikerClass, equipment: { jetpack: false, rocketBoots: true } });
  StrikerClass.onInit(boots);
  boots.onGround = false;
  boots.isJumping = true;
  assert.equal(updateRaptorAirJukeInput(boots, keys, null, true, 8000), false);
  assert.equal(triggerRaptorButtonJuke(boots, leftStick), false);
  updateMobileControlStates(boots, leftStick);
  assert.notEqual(pockets.action.currentMode, 'JUKE', 'rocketBoots bez jetpacka nie moze przejac trybu JUKE na przycisku akcji');
  applyRaptorJetpackThrust(boots, { isFlightActive: true, isKeyFlight: true, keys });
  assert.equal(boots.raptorFlight, undefined, 'rocketBoots bez jetpacka nie moze miec zainicjalizowanego raptorFlight');
}

// 7. Audyt GPU: zero createLinearGradient / createRadialGradient / shadowBlur > 0 w drawJetpackThrustPlume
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
  drawJetpackThrustPlume(mockCtx, 100, 100, 6.0, Math.PI / 2, 1.0, pal, { dynamicRaptor: true, boost: true, jukeBoost: true });
  assert.equal(linearGradCalls, 0, 'drawJetpackThrustPlume nie moze wywolywac createLinearGradient');
  assert.equal(radialGradCalls, 0, 'drawJetpackThrustPlume nie moze wywolywac createRadialGradient');
  assert.equal(maxShadowBlur, 0, 'drawJetpackThrustPlume nie moze ustawiac shadowBlur > 0');

  const p = makeRaptor({ onGround: false, isJumping: true, jetFuel: 150 });
  updateRaptorAirJukeInput(p, { right: true, shift: true }, null, true, 7000);
  const ptsRef = p.raptorFlight.afterimagePoints;
  assert.equal(ptsRef.length, 6, 'Pula afterimagePoints powinna miec 6 wpisow');
  for (let i = 0; i < 10; i++) {
    updateRaptorFlightTimers(p);
  }
  assert.equal(p.raptorFlight.afterimagePoints, ptsRef, 'Pula afterimagePoints musi byc stala referencja (zero alokacji)');
  assert.equal(p.raptorFlight.jukeTimer, 0, 'Po 10 klatkach jukeTimer powinien wygasnac do 0');
}

console.log('[PASS] test-raptor-flight-feel: wszystkie asercje ZRYW (360 deg + Shift), braku flickow, izolacji ekwipunku (jetpack / rocketBoots), migracji klas i GPU zakonczone sukcesem.');