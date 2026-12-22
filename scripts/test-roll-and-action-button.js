// =========================================================================
// TEST-ROLL-AND-ACTION-BUTTON.JS
// Test regresyjny: ground roll (brak i-frames, hitbox 30 px, sufit, cooldown),
// latajacy Spartan Kick oraz maszyna stanow mobilnego przycisku akcji (4 gesty).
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
globalThis.localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {}
};

const { CONFIG } = await import('../js/config.js');
await import('../js/world.js');
const { createPlayerInstance } = await import('../js/player/state.js');
const {
  ROLL_CONFIG,
  canStartRoll,
  startPlayerRoll,
  updatePlayerRoll,
  resetPlayerRollState,
  getRollPoseTransform
} = await import('../js/player/roll.js');
const { triggerSpartanKick, startKickCharge } = await import('../js/player/actions.js');
const {
  ACTION_BUTTON_CONFIG,
  mobileInput,
  pockets,
  leftStick,
  updateMobileControlStates,
  handleActionButtonTouchStart,
  tickActionButtonHold,
  handleActionButtonTouchMove,
  handleActionButtonTouchEnd,
  resetActionButtonState
} = await import('../js/mobileControls.js');
const {
  RaptorClass,
  applyRaptorJetpackThrust,
  updateRaptorAirJukeInput,
  triggerRaptorAirJuke,
  triggerRaptorButtonJuke,
  updateRaptorFlightTimers
} = await import('../js/classes/aero.js');
const { applyLandingFeedback } = await import('../js/player/movementFeel.js');
const { solve2BoneIK } = await import('../js/player/ik.js');
const { resolveBasePoseTargets } = await import('../js/player/renderer/poseTargets.js');
const { solveBootAnkleAndFlex } = await import('../js/player/limbs/legs.js');
const { jetpackParticles } = await import('../js/world/state.js');

function makePlayer(overrides = {}) {
  const p = createPlayerInstance({
    x: 400,
    y: 500 - 72,
    isBot: false,
    name: 'Tester',
    team: 'CYAN',
    currentClass: RaptorClass,
    onGround: true,
    isJumping: false,
    currentGroundY: 500,
    facing: 1,
    jetFuel: 100,
    ...overrides
  });
  RaptorClass.onInit(p);
  Object.assign(p, overrides);
  return p;
}

// Formuła AABB zgodna z js/weapons.js (linie 1453-1458)
function bulletHitsCharacterAABB(ch, bulletY) {
  const hitH = ch.h || 70;
  const charTop = ch.y - 25;
  const charBottom = ch.y + hitH;
  return bulletY >= charTop && bulletY <= charBottom;
}

// -------------------------------------------------------------------------
// 1. Przewrot: zachowanie stop, hitbox 30 px, brak i-frames, cooldown 60 kl.
// -------------------------------------------------------------------------
{
  const p = makePlayer({ jetFuel: 0, onGround: true, currentGroundY: 500, y: 428, h: 72, lastColH: 72 });
  const floorBefore = p.y + p.h;
  assert.equal(floorBefore, 500);
  assert.equal(bulletHitsCharacterAABB(p, 435), true, 'Stojaca postac powinna byc trafialna na wysokosci glowy (y=435)');

  assert.equal(ROLL_CONFIG.GROUND_ROLL_FRAMES, 22, 'GROUND_ROLL_FRAMES powinien wynosic 22 klatki');
  assert.ok(ROLL_CONFIG.INITIAL_SPEED >= 8.2 && ROLL_CONFIG.INITIAL_SPEED <= 9.0, 'INITIAL_SPEED w etapie DIVE ok. 8.6');
  assert.equal(canStartRoll(p), true, 'Przewrot musi dzialac nawet przy jetFuel = 0');
  assert.equal(startPlayerRoll(p, -1), true, 'Przewrot powinien wystartowac w lewo');
  assert.equal(p.isRolling, true);
  assert.equal(p.rollStage, 'DIVE', 'Na otwartym terenie przewrot startuje od etapu DIVE');
  assert.equal(p.rollDir, -1);
  assert.equal(p.facing, -1);
  assert.equal(p.h, ROLL_CONFIG.ROLL_HEIGHT);
  assert.equal(p.hitboxHeight, ROLL_CONFIG.ROLL_HEIGHT);
  assert.equal(p.y + p.h, floorBefore - 2, 'Mikro-oderwanie p.y -= 2 przy starcie szczupaka na otwartym terenie');
  assert.equal(p.lastColH, ROLL_CONFIG.ROLL_HEIGHT, 'lastColH musi byc zsynchronizowane z p.h');
  assert.ok(p.vx <= -8.2 && p.vx >= -9.0, 'Przewrot powinien dac mocny zryw w fazie lotu szczupaka');
  assert.ok(p.vy < -3.5 && p.vy >= -5.0, `Na otwartym terenie realny impuls szczupaka (got vy=${p.vy})`);
  assert.equal(p.onGround, false, 'Na starcie lotu szczupaka onGround powinno byc false');

  // Brak niepozanego landingSquat/cameraThump podczas kontaktu barku po mikro-wybiciu
  p.landingSquatTimer = 0;
  p.scaleY = 1.0;
  applyLandingFeedback(p, 4.5, { wasGrounded: false, floorY: 500, allowHardLandingPuff: true });
  assert.equal(p.landingSquatTimer, 0, 'Podczas przewrotu applyLandingFeedback nie moze ustawiac landingSquatTimer');
  assert.equal(p.scaleY, 1.0, 'Podczas przewrotu applyLandingFeedback nie moze odpalac ciezkiego squashu');

  // Brak i-frames: niski pocisk trafia, wysoki przelatuje nad zwinieta sylwetka
  assert.equal(bulletHitsCharacterAABB(p, 435), false, 'Pocisk na wysokosci glowy (y=435) powinien przeleciec nad zwinieta postacia');
  assert.equal(bulletHitsCharacterAABB(p, 480), true, 'Niski pocisk (y=480) MUSI trafic (brak i-frames)');

  // Blokada kopania i kolejnego przewrotu w trakcie rolla
  assert.equal(triggerSpartanKick(p, null), null, 'Spartan Kick musi byc zablokowany w trakcie przewrotu');
  assert.equal(startKickCharge(p), undefined);
  assert.equal(p.isCharging, false, 'Ladowanie kopa musi byc zablokowane w trakcie przewrotu');
  assert.equal(startPlayerRoll(p, 1), false, 'Nie mozna zaczac drugiego przewrotu podczas aktywnego');

  // Pelna symulacja 2-etapowego przewrotu: DIVE w powietrzu (bez salta!) -> ROLL na ziemi (22 kl.)
  const startFeetY = floorBefore;
  let shoulderPuffCount = 0;
  let totalDist = 0;
  let maxLiftPx = 0;
  let airFrames = 0;
  let groundFrames = 0;
  let maxAirAngleDeg = 0;
  let sawBallOnGround = false;
  const mockPuff = (_x, _y, opts) => {
    if (opts && opts.count === 8 && opts.dirX === 1) shoulderPuffCount++;
  };
  for (let i = 0; i < 60 && p.isRolling; i++) {
    const wasAir = !p.onGround;
    if (wasAir) {
      airFrames++;
    } else {
      groundFrames++;
    }
    updatePlayerRoll(p, () => true, { spawnGroundPuffFn: mockPuff });
    if (p.isRolling && p.rollStage === 'DIVE') {
      const divePose = getRollPoseTransform(p);
      assert.equal(divePose.stage, 'DIVE');
      assert.ok(Math.abs(divePose.angleDeg) <= 92, `Zakaz salta w powietrzu (got ${divePose.angleDeg})`);
      assert.ok(divePose.legTuck <= 0.30, `Brak zwijania w kulke w powietrzu (got ${divePose.legTuck})`);
      if (Math.abs(divePose.angleDeg) > maxAirAngleDeg) maxAirAngleDeg = Math.abs(divePose.angleDeg);
    } else if (p.isRolling && p.rollStage === 'ROLL') {
      const rollPose = getRollPoseTransform(p);
      if (rollPose.legTuck >= 0.95) sawBallOnGround = true;
    }
    if (p.isRolling && !p.onGround) {
      p.vy += CONFIG.GRAVITY;
      p.y += p.vy;
      const lift = startFeetY - (p.y + p.h);
      if (lift > maxLiftPx) maxLiftPx = lift;
      if (p.y + p.h >= startFeetY) {
        p.y = startFeetY - p.h;
        p.vy = 0;
        p.onGround = true;
      }
    }
    totalDist += Math.abs(p.vx);
  }
  assert.ok(maxLiftPx >= 10 && maxLiftPx <= 18, `Szczyt luku szczupaka w zakresie 10-18 px (got ${maxLiftPx.toFixed(2)} px)`);
  assert.ok(airFrames >= 8 && airFrames <= 14, `Czas w powietrzu w szczupaku 8-14 klatek (got ${airFrames})`);
  assert.ok(maxAirAngleDeg <= 92, `Maksymalny kat w powietrzu <= 92 deg (got ${maxAirAngleDeg})`);
  assert.ok(groundFrames >= 21 && groundFrames <= 24, `Czas toczenia po ziemi ok. 22 klatki (got ${groundFrames})`);
  assert.equal(sawBallOnGround, true, 'Zwinięcie w kulkę musi wystąpić na ziemi w etapie ROLL');
  assert.equal(shoulderPuffCount, 1, 'Kontakt barku z ziemia powinien wyzwolic dokladnie jeden mocny rozbryzg kurzu');
  assert.ok(totalDist >= 185 && totalDist <= 235, `Laczny dystans przewrotu w zakresie ~195-225 px (got ${totalDist.toFixed(1)})`);
  assert.equal(p.isRolling, false, 'Po zakonczeniu 2 etapow przewrot powinien sie zakonczyc');
  assert.equal(p.rollStage, 'NONE');
  assert.equal(p.h, 72, 'Po zakonczeniu bez sufitu wysokosc wraca do 72 px');
  assert.equal(p.y + p.h, 500, 'Stopy po zakonczeniu przewrotu nadal na 500');
  assert.equal(p.lastColH, 72);
  assert.equal(p.isCrouching, false);
  assert.ok(p.rollCooldown >= 25, 'Cooldown przewrotu powinien nadal trwac po zakonczeniu animacji');
  assert.equal(startPlayerRoll(p, 1), false, 'Cooldown musi blokowac kolejny przewrot');

  // Odczekanie pozostalego cooldownu (~1 s = 60 klatek lacznie)
  for (let i = 0; i < ROLL_CONFIG.COOLDOWN_FRAMES; i++) {
    updatePlayerRoll(p, () => true);
  }
  assert.equal(p.rollCooldown, 0);
  assert.equal(canStartRoll(p), true, 'Po uplywie cooldownu przewrot musi byc znowu gotowy');
}

// -------------------------------------------------------------------------
// 2. Przewrot pod niskim sufitem -> od razu ROLL bez podskoku + bezpieczne kucanie
// -------------------------------------------------------------------------
{
  const p = makePlayer({ onGround: true, currentGroundY: 500, y: 428, h: 72, lastColH: 72 });
  assert.equal(startPlayerRoll(p, 1, { isCeilingBlocked: true }), true);
  assert.equal(p.rollStage, 'ROLL', 'Pod niskim sufitem przewrot wchodzi od razu w etap ROLL');
  assert.ok(p.vy >= 0, 'Pod niskim sufitem mikro-wybicie szczupaka musi byc wyciszone (vy >= 0)');
  assert.equal(p.onGround, true, 'Pod niskim sufitem postac powinna pozostac na ziemi');
  for (let i = 0; i < ROLL_CONFIG.GROUND_ROLL_FRAMES; i++) {
    updatePlayerRoll(p, () => false); // sufit blokuje wstanie
  }
  assert.equal(p.isRolling, false);
  assert.equal(p.rollStage, 'NONE');
  assert.equal(p.isCrouching, true, 'Pod sufitem postac musi automatycznie przejsc w kucanie');
  assert.equal(p.crouchToggled, true, 'Pod sufitem kucanie musi byc zablokowane jako toggle');
  assert.equal(p.hitboxHeight, 45);
  assert.equal(p.h, 72);
  assert.equal(p.y + p.h, 500);
  resetPlayerRollState(p);
}

// -------------------------------------------------------------------------
// 2b. Skok szczupakiem w przepasc (floorY = +9999) -> plynne salto ROLL po 18 kl. (360 deg, 0 kurzu)
// -------------------------------------------------------------------------
{
  const p = makePlayer({ onGround: true, currentGroundY: 500, y: 428, h: 72, lastColH: 72 });
  let airShoulderPuffs = 0;
  let airMidPuffs = 0;
  let airTotalPuffs = 0;
  const mockAirPuff = (_x, _y, opts) => {
    airTotalPuffs++;
    if (opts && opts.count === 8) airShoulderPuffs++;
    if (opts && opts.count === 3) airMidPuffs++;
  };

  assert.equal(ROLL_CONFIG.AUTO_AIR_ROLL_FRAMES, 18, 'AUTO_AIR_ROLL_FRAMES musi wynosic 18 klatek');
  assert.equal(startPlayerRoll(p, 1, { isCeilingBlocked: false }), true);
  assert.equal(p.rollStage, 'DIVE');

  let lastDivePose = null;
  for (let i = 0; i < ROLL_CONFIG.AUTO_AIR_ROLL_FRAMES - 1; i++) {
    p.onGround = false;
    updatePlayerRoll(p, () => true, { spawnGroundPuffFn: mockAirPuff });
    p.vy += CONFIG.GRAVITY;
    p.y += p.vy;
    assert.equal(p.isRolling, true);
    assert.equal(p.rollStage, 'DIVE');
    lastDivePose = { ...getRollPoseTransform(p) };
  }

  // Klatka 18 bez ziemi: przejscie DIVE -> ROLL z ciagloscia C0/C1 (NIE abort do 0 deg!)
  p.onGround = false;
  updatePlayerRoll(p, () => true, { spawnGroundPuffFn: mockAirPuff });
  assert.equal(p.isRolling, true, 'Po 18 kl. w przepasci postac NIE moze przerywac przewrotu do stania');
  assert.equal(p.rollStage, 'ROLL', 'Po 18 kl. bez ziemi DIVE musi plynnie przejsc w salto ROLL');
  const airRollFrame0 = { ...getRollPoseTransform(p) };
  assert.ok(Math.abs(airRollFrame0.angleDeg - lastDivePose.angleDeg) <= 18, 'C0/C1 dAngleDeg <= 18 na wejsciu w salto');
  assert.ok(Math.abs(airRollFrame0.hipDropY - lastDivePose.hipDropY) <= 6, 'C0/C1 dHipDropY <= 6 na wejsciu w salto');
  assert.ok(Math.abs(airRollFrame0.legTuck - lastDivePose.legTuck) <= 0.18, 'C0/C1 dLegTuck <= 0.18 na wejsciu w salto');
  assert.equal(airTotalPuffs, 0, 'W przepasci podczas przejscia w salto nie moze byc zadnego kurzu');

  // 22 klatki salta w powietrzu: pelna kulka, brak DIVE_EXTRA_GRAVITY, pelne 360 deg, 0 kurzu
  let prevAngle = airRollFrame0.angleDeg;
  let maxAngle = prevAngle;
  let sawBall = false;
  let airRollSteps = 0;
  let checkedFirstStepC1 = false;
  for (let i = 0; i < 30 && p.isRolling; i++) {
    p.onGround = false;
    const vyBefore = p.vy;
    updatePlayerRoll(p, () => true, { spawnGroundPuffFn: mockAirPuff });
    assert.equal(p.vy, vyBefore, 'Podczas salta ROLL nie wolno juz dodawac DIVE_EXTRA_GRAVITY');
    airRollSteps++;
    if (p.isRolling) {
      const rp = getRollPoseTransform(p);
      if (!checkedFirstStepC1) {
        checkedFirstStepC1 = true;
        assert.ok(Math.abs(rp.angleDeg - lastDivePose.angleDeg) <= 18, `Salto frame1 |dAngleDeg| <= 18 (got ${Math.abs(rp.angleDeg - lastDivePose.angleDeg).toFixed(2)})`);
        assert.ok(Math.abs(rp.hipDropY - lastDivePose.hipDropY) <= 6, `Salto frame1 |dHipDropY| <= 6 (got ${Math.abs(rp.hipDropY - lastDivePose.hipDropY).toFixed(2)})`);
        assert.ok(Math.abs(rp.legTuck - lastDivePose.legTuck) <= 0.18, `Salto frame1 |dLegTuck| <= 0.18 (got ${Math.abs(rp.legTuck - lastDivePose.legTuck).toFixed(3)})`);
      }
      assert.ok(rp.angleDeg >= prevAngle - 1e-6, 'Kat obrotu podczas salta musi byc monotoniczny');
      prevAngle = rp.angleDeg;
      if (rp.angleDeg > maxAngle) maxAngle = rp.angleDeg;
      if (rp.legTuck >= 0.95) sawBall = true;
    }
    p.vy += CONFIG.GRAVITY;
    p.y += p.vy;
  }

  assert.equal(airRollSteps, ROLL_CONFIG.GROUND_ROLL_FRAMES, 'Salto w przepasci musi trwac dokladnie 22 klatki');
  assert.equal(sawBall, true, 'Salto w przepasci musi zwinac sylwetke w pelna kulke (legTuck >= 0.95)');
  assert.ok(maxAngle >= 355, `Salto w przepasci musi domknac pelny obrot ~360 deg (got ${maxAngle.toFixed(1)})`);
  assert.equal(airShoulderPuffs, 0, 'Zero kurzu barku w przepasci');
  assert.equal(airMidPuffs, 0, 'Zero kurzu w polowie salta w przepasci');
  assert.equal(airTotalPuffs, 0, 'Zero jakiegokolwiek kurzu podczas salta w przepasci');
  assert.equal(p.isRolling, false, 'Po 22 kl. salta przewrot konczy sie czysto');
  assert.equal(p.rollStage, 'NONE');
  assert.equal(p.state, 'JUMP', 'Po zakonczeniu salta w powietrzu stan wraca do JUMP');
  assert.equal(p.h, 72, 'Po zakonczeniu salta musi wrocic pelny hitbox');
  assert.ok(p.rollCooldown > 0, 'Cooldown przewrotu musi zostac naliczony po salcie');
  resetPlayerRollState(p);
}

// -------------------------------------------------------------------------
// 3. Latajacy Spartan Kick (w locie)
// -------------------------------------------------------------------------
{
  const p = makePlayer({ onGround: false, isJumping: true, vy: 2.5, vx: 0, facing: 1 });
  const mode = triggerSpartanKick(p, null);
  assert.equal(mode, 'SPARTAN', 'Spartan Kick musi dzialac w locie');
  assert.equal(p.kickState, 'SWING');
  assert.ok(p.vx >= 6.0 && p.airVx >= 6.0, 'Latajacy Spartan Kick musi dac impuls poziomy');
  assert.ok(p.vy <= -1.5, 'Latajacy Spartan Kick musi dac lekkie podtrzymanie pionowe');
}

// -------------------------------------------------------------------------
// 4. Maszyna stanow mobilnego przycisku akcji (4 gesty + wielodotyk)
// -------------------------------------------------------------------------
{
  // 4a. Tap stojac -> ROLL
  const pStand = makePlayer({ onGround: true, isJumping: false, vy: 0, isCrouching: false, isProne: false });
  leftStick.active = true;
  leftStick.axisX = -1;
  resetActionButtonState(pStand);
  updateMobileControlStates(pStand, leftStick);
  assert.equal(pockets.action.currentMode, 'ROLL');
  assert.equal(pockets.action.label, 'ROLL');
  assert.equal(handleActionButtonTouchStart(10, 500, 500, pStand, 1000), true);
  // Inny palec nie przejmuje aktywnego przycisku
  assert.equal(handleActionButtonTouchStart(99, 502, 502, pStand, 1020), false);
  const resRoll = handleActionButtonTouchEnd(10, false, pStand, null, 500, { leftStick });
  assert.equal(resRoll, 'ROLL');
  assert.equal(pStand.isRolling, true);
  assert.equal(pStand.rollDir, -1, 'Kierunek przewrotu z lewego drazka');
  leftStick.active = false;
  leftStick.axisX = 0;

  // 4b. Tap kucajac -> PRONE, Tap lezac -> STAND
  const pCrouch = makePlayer({ onGround: true, isCrouching: true, isProne: false });
  updateMobileControlStates(pCrouch, leftStick);
  assert.equal(pockets.action.currentMode, 'PRONE');
  handleActionButtonTouchStart(11, 500, 500, pCrouch, 2000);
  assert.equal(handleActionButtonTouchEnd(11, false, pCrouch, null, 500), 'PRONE');
  assert.equal(pCrouch.isProne, true);

  updateMobileControlStates(pCrouch, leftStick);
  assert.equal(pockets.action.currentMode, 'STAND');
  handleActionButtonTouchStart(12, 500, 500, pCrouch, 2100);
  assert.equal(handleActionButtonTouchEnd(12, false, pCrouch, null, 500), 'STAND');
  assert.equal(pCrouch.isProne, false);

  // 4c. Tap w locie -> Air Juke / DASH
  const pAir = makePlayer({ onGround: false, isJumping: true, vy: -1, jetFuel: 100 });
  updateMobileControlStates(pAir, leftStick);
  assert.equal(pockets.action.currentMode, 'JUKE');
  assert.equal(pockets.action.label, 'DASH');
  handleActionButtonTouchStart(13, 500, 500, pAir, 3000);
  assert.equal(handleActionButtonTouchEnd(13, false, pAir, null, 500, { leftStick }), true);
  assert.equal(pAir.raptorFlight.jukeTimer, 10);

  // 4d. Hold >= 170ms w locie -> turboFlightHold = true, bez Dasha na touchend
  const pTurbo = makePlayer({ onGround: false, isJumping: true, vy: -1, jetFuel: 100 });
  handleActionButtonTouchStart(14, 500, 500, pTurbo, 4000);
  assert.equal(tickActionButtonHold(pTurbo, 4000 + ACTION_BUTTON_CONFIG.HOLD_THRESHOLD_MS - 10), false);
  assert.equal(tickActionButtonHold(pTurbo, 4000 + ACTION_BUTTON_CONFIG.HOLD_THRESHOLD_MS), true);
  assert.equal(pockets.action.gestureState, 'HOLDING_TURBO');
  assert.equal(mobileInput.turboFlightHold, true);
  assert.equal(pTurbo.turboFlightHold, true);
  assert.equal(handleActionButtonTouchEnd(14, false, pTurbo, null, 500), 'TURBO_END');
  assert.equal(mobileInput.turboFlightHold, false);
  assert.equal(pTurbo.turboFlightHold, false);
  assert.equal(pTurbo.raptorFlight?.jukeTimer || 0, 0, 'Hold Turbo nie moze odpalic Dasha na touchend');

  // 4e. Drag >= 22 px -> Release >= 14 px -> KICK (na ziemi i w locie)
  const pKickGround = makePlayer({ onGround: true, isJumping: false });
  handleActionButtonTouchStart(15, 500, 500, pKickGround, 5000);
  handleActionButtonTouchMove(15, 500 + 28, 500, pKickGround, 5020);
  assert.equal(pockets.action.gestureState, 'ARMED_KICK');
  assert.equal(pockets.action.label, 'KICK');
  assert.ok(pockets.action.knobOffsetX > 20 && pockets.action.knobOffsetX <= ACTION_BUTTON_CONFIG.KNOB_MAX_OFFSET_PX);
  assert.equal(handleActionButtonTouchEnd(15, false, pKickGround, null, 500), 'KICK');
  assert.equal(pKickGround.kickState, 'SWING');

  const pKickAir = makePlayer({ onGround: false, isJumping: true, vy: 1.5 });
  handleActionButtonTouchStart(16, 500, 500, pKickAir, 5200);
  handleActionButtonTouchMove(16, 500, 500 - 40, pKickAir, 5220);
  assert.equal(pockets.action.knobOffsetY, -ACTION_BUTTON_CONFIG.KNOB_MAX_OFFSET_PX, 'Offset galki musi byc ograniczony do KNOB_MAX_OFFSET_PX');
  assert.equal(handleActionButtonTouchEnd(16, false, pKickAir, null, 500), 'KICK');
  assert.equal(pKickAir.kickState, 'SWING', 'Drag->Release w locie odpala latajacy Spartan Kick');

  // 4f. Drag >= 22 px -> powrot < 14 px -> Release -> CANCEL (0 akcji)
  const pCancel = makePlayer({ onGround: true, isJumping: false });
  handleActionButtonTouchStart(17, 500, 500, pCancel, 6000);
  handleActionButtonTouchMove(17, 500 + 26, 500, pCancel, 6020);
  assert.equal(pockets.action.gestureState, 'ARMED_KICK');
  handleActionButtonTouchMove(17, 500 + 6, 500, pCancel, 6040);
  assert.equal(pockets.action.gestureState, 'CANCELLED_DRAG');
  assert.equal(handleActionButtonTouchEnd(17, false, pCancel, null, 500), 'CANCELLED');
  assert.equal(pCancel.kickState, 'IDLE');
  assert.equal(pCancel.isRolling, false);

  // 4g. Hold Turbo -> Drag >= 22 px -> natychmiastowe wylaczenie Turbo -> Release -> KICK
  const pTurboToKick = makePlayer({ onGround: false, isJumping: true, vy: -1, jetFuel: 100 });
  handleActionButtonTouchStart(18, 500, 500, pTurboToKick, 7000);
  assert.equal(tickActionButtonHold(pTurboToKick, 7200), true);
  assert.equal(mobileInput.turboFlightHold, true);
  handleActionButtonTouchMove(18, 500 + 25, 500, pTurboToKick, 7220);
  assert.equal(mobileInput.turboFlightHold, false, 'Odciagniecie >= 22 px musi natychmiast wylaczyc turboFlightHold');
  assert.equal(pTurboToKick.turboFlightHold, false);
  assert.equal(pockets.action.gestureState, 'ARMED_KICK');
  assert.equal(handleActionButtonTouchEnd(18, false, pTurboToKick, null, 500), 'KICK');
  assert.equal(pTurboToKick.kickState, 'SWING');

  // 4h. touchcancel zawsze anuluje
  const pTouchCancel = makePlayer({ onGround: false, isJumping: true });
  handleActionButtonTouchStart(19, 500, 500, pTouchCancel, 8000);
  tickActionButtonHold(pTouchCancel, 8200);
  assert.equal(handleActionButtonTouchEnd(19, true, pTouchCancel, null, 500), 'CANCELLED');
  assert.equal(mobileInput.turboFlightHold, false);
  assert.equal(pTouchCancel.turboFlightHold, false);
}

// -------------------------------------------------------------------------
// 5. 5-fazowa animacja IK przewrotu (rollDir = +1 i -1, symetria, brak NaN)
// -------------------------------------------------------------------------
{
  const samples = [0.0, 0.14, 0.32, 0.56, 0.80, 0.94, 1.0];
  const posesByDir = {};

  for (const dir of [1, -1]) {
    const p = makePlayer({ onGround: true, currentGroundY: 500, y: 428, h: 72, lastColH: 72, facing: -dir });
    assert.equal(startPlayerRoll(p, dir), true);
    assert.equal(p.rollDir, dir);
    assert.equal(p.facing, dir);
    assert.equal(p.facingDir, dir);

    // Próba odwrócenia celu w trakcie przewrotu NIE może zmienić facing/facingDir
    p.aimX = p.x - dir * 400;
    p.facing = -dir;
    updatePlayerRoll(p, () => true);
    assert.equal(p.facing, dir, `facing musi pozostac zablokowane na rollDir=${dir} przez caly przewrot`);
    assert.equal(p.facingDir, dir, `facingDir musi pozostac zablokowane na rollDir=${dir}`);
    assert.equal(p.yaw, dir < 0 ? Math.PI : 0, `yaw musi pozostac zgodne z rollDir=${dir}`);

    let prevAbsAngle = -1;
    const captured = [];
    for (const t of samples) {
      p.rollProgress = t;
      p.rollStage = t < 0.28 ? 'DIVE' : 'ROLL';
      const pose = getRollPoseTransform(p);
      // Kopia pól ze wspoldzielonego bufora przed kolejna probka
      const snap = { ...pose };
      for (const [k, v] of Object.entries(snap)) {
        if (k === 'stage') continue;
        assert.ok(Number.isFinite(v), `Brak NaN/Infinity dla ${k} (dir=${dir}, t=${t})`);
      }
      assert.equal(snap.dir, dir);
      const absAngle = Math.abs(snap.angle);
      assert.ok(absAngle >= prevAbsAngle - 1e-9, `Obrót musi być monotoniczny (dir=${dir}, t=${t}, prev=${prevAbsAngle}, cur=${absAngle})`);
      prevAbsAngle = absAngle;
      if (t > 0) {
        assert.equal(Math.sign(snap.angle), dir, `Znak obrotu musi odpowiadac rollDir=${dir} (t=${t})`);
      }
      captured.push(snap);
    }

    // t = 0.0 -> 0 deg
    assert.equal(captured[0].angle, 0);
    // t = 0.14 -> szczyt szczupaka (biodra wysoko, poziome wyciagniecie, obie stopy za biodrami)
    const dive = captured[1];
    assert.equal(dive.phase, 1);
    assert.ok(dive.hipDropY <= 4, `W szczycie szczupaka hipDropY <= 4 (got ${dive.hipDropY})`);
    assert.ok(dive.legTuck <= 0.20, `W szczycie szczupaka legTuck <= 0.20 (got ${dive.legTuck})`);
    assert.ok(dive.torsoCurl <= 0.40, `W szczycie szczupaka torsoCurl <= 0.40 (got ${dive.torsoCurl})`);
    assert.ok(Math.abs(dive.angleDeg) >= 35 && Math.abs(dive.angleDeg) <= 65, `|bodyAngle| w szczycie szczupaka 35-65 deg (got ${dive.angleDeg.toFixed(1)})`);
    assert.ok(dive.backFootOffsetX * dir < -10, `Tylna stopa cofnieta wzdluz osi ciala (got ${dive.backFootOffsetX * dir})`);
    assert.ok(dive.frontFootOffsetX * dir < 0, `Przednia stopa cofnieta za/pod biodrami (got ${dive.frontFootOffsetX * dir})`);
    // t = 0.56 -> szczyt zwinietej kulki
    const mid = captured[3];
    assert.equal(mid.phase, 3);
    assert.ok(mid.legTuck >= 0.95, `legTuck w szczycie >= 0.95 (got ${mid.legTuck})`);
    assert.ok(mid.weaponTuck >= 0.95, `weaponTuck w szczycie >= 0.95 (got ${mid.weaponTuck})`);
    assert.ok(mid.hipDropY >= 28, `hipDropY w szczycie kulki >= 28 px (got ${mid.hipDropY})`);
    assert.ok(mid.headTuckPitch > 0.7, `headTuckPitch w szczycie > 0.7 rad (got ${mid.headTuckPitch})`);
    assert.ok(mid.pivotOffsetY >= 15 && mid.pivotOffsetY <= 18, `pivotOffsetY blisko floorY (got ${mid.pivotOffsetY})`);

    // t = 1.0 -> czysty powrot do gotowosci (+-2*PI, legTuck=0, weaponTuck=0)
    const end = captured[captured.length - 1];
    assert.ok(Math.abs(end.angle - dir * Math.PI * 2) < 1e-6, `Kąt końcowy musi wynosić ${dir}*2π`);
    assert.equal(end.legTuck, 0);
    assert.equal(end.weaponTuck, 0);
    assert.equal(end.hipDropY, 0);
    assert.equal(end.torsoCurl, 0);
    assert.equal(end.headTuckPitch, 0);

    posesByDir[dir] = captured;
    resetPlayerRollState(p);
  }

  // Dokladna lustrzana symetria miedzy rollDir = +1 i rollDir = -1
  for (let i = 0; i < samples.length; i++) {
    const pos = posesByDir[1][i];
    const neg = posesByDir[-1][i];
    assert.ok(Math.abs(pos.angle + neg.angle) < 1e-9, `Symetria angle dla t=${samples[i]}`);
    assert.ok(Math.abs(pos.hipBackOffsetX + neg.hipBackOffsetX) < 1e-9, `Symetria hipBackOffsetX dla t=${samples[i]}`);
    assert.ok(Math.abs(pos.frontFootOffsetX + neg.frontFootOffsetX) < 1e-9, `Symetria frontFootOffsetX dla t=${samples[i]}`);
    assert.ok(Math.abs(pos.backFootOffsetX + neg.backFootOffsetX) < 1e-9, `Symetria backFootOffsetX dla t=${samples[i]}`);
    assert.equal(pos.hipDropY, neg.hipDropY);
    assert.equal(pos.legTuck, neg.legTuck);
    assert.equal(pos.weaponTuck, neg.weaponTuck);
    assert.equal(pos.headTuckPitch, neg.headTuckPitch);
    assert.equal(pos.pivotOffsetY, neg.pivotOffsetY);
  }
}

// -------------------------------------------------------------------------
// 6. Brak pozy "skorpiona" w szczycie DIVE (rollDir = +1 i -1)
// -------------------------------------------------------------------------
{
  function kneeBendDeg(hipX, hipY, ik) {
    const ux = ik.kneeX - hipX;
    const uy = ik.kneeY - hipY;
    const sx = ik.footX - ik.kneeX;
    const sy = ik.footY - ik.kneeY;
    const uLen = Math.hypot(ux, uy);
    const sLen = Math.hypot(sx, sy);
    const cosA = Math.max(-1, Math.min(1, (ux * sx + uy * sy) / (uLen * sLen)));
    return Math.acos(cosA) * (180 / Math.PI);
  }

  for (const dir of [1, -1]) {
    const p = makePlayer({ onGround: true, currentGroundY: 500, y: 428, h: 72, lastColH: 72, facing: dir });
    assert.equal(startPlayerRoll(p, dir), true);
    p.rollStage = 'DIVE';
    p.rollProgress = 0.28 * 0.58; // szczyt lotu (vy ~ 0)

    const rollPose = getRollPoseTransform(p);
    const floorY = p.y + p.h;
    const plantFloorY = floorY - 3.5;
    const centerX = p.x + p.w * 0.5;
    const hipX = centerX + rollPose.hipBackOffsetX;
    const hipY = floorY - 51.8 + rollPose.hipDropY;
    const targets = resolveBasePoseTargets(
      p, centerX, hipX, hipY, floorY, plantFloorY, floorY,
      Math.abs(p.vx), false, dir, dir >= 0, dir, 0, false
    );

    const l1 = p.thighLen || 25.2;
    const l2 = p.shinLen || 24.2;
    const fullLegLen = l1 + l2;
    const backIK = solve2BoneIK(targets.hipX, targets.hipY, targets.footBackX, targets.footBackY, l1, l2, dir, -1, false);
    const frontIK = solve2BoneIK(targets.hipX, targets.hipY, targets.footFrontX, targets.footFrontY, l1, l2, dir, -1, false);

    const backReachRatio = Math.hypot(backIK.footX - targets.hipX, backIK.footY - targets.hipY) / fullLegLen;
    const frontReachRatio = Math.hypot(frontIK.footX - targets.hipX, frontIK.footY - targets.hipY) / fullLegLen;
    const backBend = kneeBendDeg(targets.hipX, targets.hipY, backIK);
    const frontBend = kneeBendDeg(targets.hipX, targets.hipY, frontIK);

    assert.ok(backReachRatio >= 0.85, `Tylna noga w szczycie DIVE musi byc wyprostowana >= 85% (dir=${dir}, got ${(backReachRatio * 100).toFixed(1)}%)`);
    assert.ok(frontReachRatio >= 0.80, `Przednia noga w szczycie DIVE musi byc rozciagnieta >= 80% (dir=${dir}, got ${(frontReachRatio * 100).toFixed(1)}%)`);
    assert.ok(backBend >= 10 && backBend <= 24, `Tylne kolano w DIVE ugięcie 10-24 deg bez skorpiona (dir=${dir}, got ${backBend.toFixed(1)} deg)`);
    assert.ok(frontBend >= 24 && frontBend <= 40, `Przednie kolano w DIVE ugiecie 24-40 deg (dir=${dir}, got ${frontBend.toFixed(1)} deg)`);

    // Transformacja w swiat po obrocie rollPose.angle
    const cosA = Math.cos(rollPose.angle);
    const sinA = Math.sin(rollPose.angle);
    const backFootLocalX = backIK.footX - targets.hipX;
    const backFootLocalY = backIK.footY - targets.hipY;
    const backFootWorldDx = backFootLocalX * cosA - backFootLocalY * sinA;
    const backFootWorldDy = backFootLocalX * sinA + backFootLocalY * cosA;

    const backShinLocalX = backIK.footX - backIK.kneeX;
    const backShinLocalY = backIK.footY - backIK.kneeY;
    const backShinWorldDy = backShinLocalX * sinA + backShinLocalY * cosA;

    assert.ok(backFootWorldDx * dir < -35, `Tylna stopa w swiecie ciagnie sie za biodrem (dir=${dir}, dx=${(backFootWorldDx * dir).toFixed(1)})`);
    assert.ok(backFootWorldDy >= -6, `Tylna stopa NIE moze sterczec wysoko nad biodrem jak skorpion (dir=${dir}, dy=${backFootWorldDy.toFixed(1)})`);
    assert.ok(backShinWorldDy > -8, `Tylna lydka NIE moze sterczec pionowo w niebo (dir=${dir}, shinWorldDy=${backShinWorldDy.toFixed(1)})`);

    // But w DIVE lekko obciagniety (plantarflexja) z toeBend = 0
    const localShinAng = Math.atan2(backIK.footY - backIK.kneeY, (backIK.footX - backIK.kneeX) * dir);
    const bootPose = solveBootAnkleAndFlex(localShinAng, targets.footBackAnkle, dir, p, targets.footBackY);
    assert.equal(bootPose.targetToeBend, 0, 'W DIVE toeBend musi wynosic 0');
    assert.equal(bootPose.targetFlex, 0, 'W DIVE flex musi wynosic 0');
    assert.ok(bootPose.targetLocalFootAngle > (localShinAng - Math.PI / 2) + 0.35, 'But w DIVE powinien byc lekko obciagniety wzdluz piszczeli');

    resetPlayerRollState(p);
  }
}

// -------------------------------------------------------------------------
// 7. Szczupak z gorki (groundSlope = +-0.45, ~24 deg) i pod gore vs klif
// -------------------------------------------------------------------------
{
  function simulateSlopeRoll(dir, groundSlope) {
    const startX = 400;
    const startFloorY = 500;
    const p = makePlayer({
      x: startX,
      y: startFloorY - 72,
      h: 72,
      lastColH: 72,
      onGround: true,
      currentGroundY: startFloorY,
      groundSlope,
      facing: dir
    });
    assert.equal(startPlayerRoll(p, dir), true);
    const initVy = p.vy;
    let airFrames = 0;
    let enteredRoll = false;
    let sawFullBall = false;
    let maxClearanceAboveSlope = 0;

    for (let i = 0; i < 65 && p.isRolling; i++) {
      const wasDive = p.rollStage === 'DIVE';
      updatePlayerRoll(p, () => true);
      if (p.isRolling && p.rollStage === 'ROLL') {
        enteredRoll = true;
        if (getRollPoseTransform(p).legTuck >= 0.95) sawFullBall = true;
      }
      if (p.isRolling) {
        p.x += p.vx;
        const slopeFloorY = startFloorY + (p.x - startX) * groundSlope;
        if (!p.onGround) {
          if (wasDive) airFrames++;
          p.vy += CONFIG.GRAVITY;
          p.y += p.vy;
          const clearance = slopeFloorY - (p.y + p.h);
          if (clearance > maxClearanceAboveSlope) maxClearanceAboveSlope = clearance;
          if (p.y + p.h >= slopeFloorY) {
            p.y = slopeFloorY - p.h;
            p.vy = 0;
            p.onGround = true;
            p.currentGroundY = slopeFloorY;
          }
        } else {
          p.y = slopeFloorY - p.h;
          p.currentGroundY = slopeFloorY;
        }
      }
    }
    return { p, initVy, airFrames, enteredRoll, sawFullBall, maxClearanceAboveSlope };
  }

  // Z gorki 24 deg w obu kierunkach (+1 i -1)
  for (const dir of [1, -1]) {
    const groundSlope = 0.45 * dir; // localSlope = +0.45 (z gorki)
    const sim = simulateSlopeRoll(dir, groundSlope);
    assert.ok(Math.abs(sim.initVy) < 2.5 && Math.abs(sim.initVy) > 1.4, `Z gorki |vy| musi byc zmniejszone (~1.8-2.2, dir=${dir}, got ${sim.initVy.toFixed(2)})`);
    assert.ok(sim.airFrames >= 8 && sim.airFrames <= 16, `Z gorki ladowanie w <= 16 klatek bez abortu (dir=${dir}, got ${sim.airFrames})`);
    assert.equal(sim.enteredRoll, true, `Z gorki musi przejsc w etap ROLL (dir=${dir})`);
    assert.equal(sim.sawFullBall, true, `Z gorki musi wykonac pelna kulke na zboczu (dir=${dir})`);
    assert.equal(sim.p.isRolling, false, `Przewrot z gorki musi sie zakonczyc czysto (dir=${dir})`);
    assert.equal(sim.p.rollStage, 'NONE');
  }

  // Pod gore 24 deg: nie zahacza w 1-2 klatce i przechodzi w pelny ROLL
  const uphillSim = simulateSlopeRoll(1, -0.45);
  assert.ok(uphillSim.airFrames >= 3 && uphillSim.airFrames <= 10, `Pod gore czyste wyjscie 3-10 kl. (got ${uphillSim.airFrames})`);
  assert.equal(uphillSim.enteredRoll, true, 'Pod gore musi przejsc w ROLL');
  assert.equal(uphillSim.sawFullBall, true, 'Pod gore musi wykonac pelna kulke');

  // Zeskok z gzymsu (ledgeDrop = 35 px oraz 75 px, stopien 15 px przed graczem):
  // niezaleznie czy ladowanie wypada przed czy po 18. kl., postac wchodzi w ROLL,
  // emituje dokladnie 1 rozbryzg barku bez resetu kata i domyka pelne 360 deg.
  for (const ledgeDrop of [35, 75]) {
    const startX = 400;
    const upperFloorY = 500;
    const lowerFloorY = upperFloorY + ledgeDrop;
    const ledgeEdgeX = startX + 15;
    const p = makePlayer({
      x: startX,
      y: upperFloorY - 72,
      h: 72,
      lastColH: 72,
      onGround: true,
      currentGroundY: upperFloorY,
      groundSlope: 0,
      facing: 1
    });
    let shoulderPuffs = 0;
    const mockLedgePuff = (_x, _y, opts) => {
      if (opts && opts.count === 8 && opts.dirX === -1) shoulderPuffs++;
    };
    assert.equal(startPlayerRoll(p, 1), true);

    let enteredRoll = false;
    let landingFrame = -1;
    let prevAngle = 0;
    let maxAngle = 0;
    let sawBall = false;

    for (let frame = 1; frame <= 65 && p.isRolling; frame++) {
      updatePlayerRoll(p, () => true, { spawnGroundPuffFn: mockLedgePuff });
      if (p.isRolling) {
        if (p.rollStage === 'ROLL') enteredRoll = true;
        const rp = getRollPoseTransform(p);
        assert.ok(rp.angleDeg >= prevAngle - 1e-6, `Ledge ${ledgeDrop}px: kat obrotu nie moze sie cofnac ani zresetowac przy ladowaniu (f=${frame}, prev=${prevAngle.toFixed(1)}, cur=${rp.angleDeg.toFixed(1)})`);
        prevAngle = rp.angleDeg;
        if (rp.angleDeg > maxAngle) maxAngle = rp.angleDeg;
        if (rp.legTuck >= 0.95) sawBall = true;

        p.x += p.vx;
        const floorAtX = p.x >= ledgeEdgeX ? lowerFloorY : upperFloorY;
        if (!p.onGround) {
          p.vy += CONFIG.GRAVITY;
          p.y += p.vy;
          if (p.y + p.h >= floorAtX) {
            p.y = floorAtX - p.h;
            p.vy = 0;
            p.onGround = true;
            p.currentGroundY = floorAtX;
            if (landingFrame < 0) landingFrame = frame;
          }
        } else {
          p.y = floorAtX - p.h;
          p.currentGroundY = floorAtX;
        }
      }
    }

    assert.equal(enteredRoll, true, `Ledge ${ledgeDrop}px: postac musi wejsc w ROLL bez abortu do stania`);
    assert.ok(landingFrame > 0, `Ledge ${ledgeDrop}px: postac musi wyladowac na dolnym gzymsie`);
    assert.equal(shoulderPuffs, 1, `Ledge ${ledgeDrop}px: dokladnie 1 rozbryzg barku przy kontakcie z dolnym poziomem (got ${shoulderPuffs})`);
    assert.equal(sawBall, true, `Ledge ${ledgeDrop}px: pelna kulka podczas przewrotu`);
    assert.ok(maxAngle >= 355, `Ledge ${ledgeDrop}px: domkniecie pelnych ~360 deg (got ${maxAngle.toFixed(1)})`);
    assert.equal(p.isRolling, false, `Ledge ${ledgeDrop}px: czyste zakonczenie przewrotu`);
    assert.equal(p.h, 72);
    assert.equal(p.y + p.h, lowerFloorY, `Ledge ${ledgeDrop}px: stopy na dolnym poziomie`);
    resetPlayerRollState(p);
  }
}

// -------------------------------------------------------------------------
// 8. Ciaglosc C0/C1 na granicy DIVE -> ROLL (wczesne i standardowe ladowanie)
// -------------------------------------------------------------------------
{
  for (const scenario of [{ name: 'early_6f', diveSteps: 6 }, { name: 'flat_12f', diveSteps: 12 }]) {
    const p = makePlayer({ onGround: true, currentGroundY: 500, y: 428, h: 72, lastColH: 72, facing: 1 });
    assert.equal(startPlayerRoll(p, 1), true);
    let lastDivePose = null;
    for (let i = 0; i < scenario.diveSteps; i++) {
      p.onGround = false;
      updatePlayerRoll(p, () => true);
      p.vy += CONFIG.GRAVITY;
      p.y += p.vy;
      lastDivePose = { ...getRollPoseTransform(p) };
    }
    assert.equal(p.rollStage, 'DIVE');

    // Klatka ladowania -> przejscie w ROLL (groundT = 0)
    p.onGround = true;
    p.vy = 0;
    updatePlayerRoll(p, () => true);
    assert.equal(p.rollStage, 'ROLL');
    const rollFrame0 = { ...getRollPoseTransform(p) };

    // Pierwsza klatka toczenia po ziemi (rollStageFrames = 1)
    updatePlayerRoll(p, () => true);
    const rollFrame1 = { ...getRollPoseTransform(p) };

    for (const [label, rPose] of [['frame0', rollFrame0], ['frame1', rollFrame1]]) {
      const dAngle = Math.abs(rPose.angleDeg - lastDivePose.angleDeg);
      const dHip = Math.abs(rPose.hipDropY - lastDivePose.hipDropY);
      const dTuck = Math.abs(rPose.legTuck - lastDivePose.legTuck);
      assert.ok(dAngle <= 18, `${scenario.name} ${label}: |dAngleDeg| <= 18 (got ${dAngle.toFixed(2)})`);
      assert.ok(dHip <= 6, `${scenario.name} ${label}: |dHipDropY| <= 6 (got ${dHip.toFixed(2)})`);
      assert.ok(dTuck <= 0.18, `${scenario.name} ${label}: |dLegTuck| <= 0.18 (got ${dTuck.toFixed(3)})`);
    }
    resetPlayerRollState(p);
  }
}

// -------------------------------------------------------------------------
// 9. Twarda blokada jetpacka i iskier podczas isRolling (DIVE i ROLL)
// -------------------------------------------------------------------------
{
  const p = makePlayer({ onGround: true, currentGroundY: 500, y: 428, h: 72, lastColH: 72, jetFuel: 100 });
  p.isJetpacking = true;
  p.jetpackPower = 1.0;
  p.raptorFlight.ignitionTimer = 5;
  p.raptorFlight.wasJetpacking = true;

  assert.equal(startPlayerRoll(p, 1), true);
  assert.equal(p.isJetpacking, false, 'Start przewrotu musi natychmiast wylaczyc isJetpacking');
  assert.equal(p.jetpackPower, 0, 'Start przewrotu musi wyzerowac jetpackPower');
  assert.equal(p.raptorFlight.ignitionTimer, 0, 'Start przewrotu musi wyzerowac ignitionTimer');

  const sparksBefore = jetpackParticles.length;
  for (const stage of ['DIVE', 'ROLL']) {
    p.rollStage = stage;
    p.onGround = (stage === 'ROLL');
    applyRaptorJetpackThrust(p, {
      isFlightActive: true,
      isKeyFlight: true,
      keys: { up: true, KeyW: true },
      isHost: true
    });
    const jukeByInput = updateRaptorAirJukeInput(p, { shift: true, ShiftLeft: true }, null, true, 2000, true);
    const jukeDirect = triggerRaptorAirJuke(p, 1, -0.2, true);
    const jukeBtn = triggerRaptorButtonJuke(p, null, true);
    updateRaptorFlightTimers(p);

    assert.equal(jukeByInput, false, `Air Juke przez Shift musi byc zablokowany w ${stage}`);
    assert.equal(jukeDirect, false, `Bezposredni Air Juke musi byc zablokowany w ${stage}`);
    assert.equal(jukeBtn, false, `Przycisk Air Juke musi byc zablokowany w ${stage}`);
    assert.equal(p.isJetpacking, false, `isJetpacking musi pozostac false w ${stage}`);
    assert.equal(p.jetpackPower, 0, `jetpackPower musi pozostac 0 w ${stage}`);
    assert.equal(p.raptorFlight.jukeTimer, 0, `jukeTimer musi pozostac 0 w ${stage}`);
    assert.equal(p.raptorFlight.ignitionTimer, 0, `ignitionTimer musi pozostac 0 w ${stage}`);
  }
  assert.equal(jetpackParticles.length, sparksBefore, 'Podczas przewrotu nie moga pojawic sie zadne iskry jetpacka');
  resetPlayerRollState(p);
}

console.log('[PASS] test-roll-and-action-button: przewrot (DIVE bez skorpiona, zbocza +-24 deg, ciaglosc DIVE->ROLL, blokada jetpacka, symetria +-1), latajacy Spartan Kick i 4 gesty przycisku akcji OK.');
