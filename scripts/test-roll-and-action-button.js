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
const { RaptorClass } = await import('../js/classes/aero.js');
const { applyLandingFeedback } = await import('../js/player/movementFeel.js');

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
      assert.ok(Math.abs(divePose.angleDeg) <= 82, `Zakaz salta w powietrzu (got ${divePose.angleDeg})`);
      assert.ok(divePose.legTuck <= 0.20, `Brak zwijania w kulke w powietrzu (got ${divePose.legTuck})`);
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
  assert.ok(maxAirAngleDeg <= 82, `Maksymalny kat w powietrzu <= 82 deg (got ${maxAirAngleDeg})`);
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
// 2b. Skok szczupakiem z krawedzi klifu -> czyste przerwanie w locie po 18 kl.
// -------------------------------------------------------------------------
{
  const p = makePlayer({ onGround: true, currentGroundY: 500, y: 428, h: 72, lastColH: 72 });
  assert.equal(startPlayerRoll(p, 1, { isCeilingBlocked: false }), true);
  assert.equal(p.rollStage, 'DIVE');
  for (let i = 0; i < ROLL_CONFIG.MAX_DIVE_AIR_FRAMES; i++) {
    p.onGround = false; // brak ziemi pod soba (klif)
    updatePlayerRoll(p, () => true);
  }
  assert.equal(p.isRolling, false, 'Po 18 klatkach bez ziemi przewrot musi zakonczyc sie czysto w locie');
  assert.equal(p.rollStage, 'NONE');
  assert.equal(p.h, 72, 'Po przerwaniu na klifie musi wrocic pelny hitbox');
  assert.ok(p.rollCooldown > 0, 'Cooldown przewrotu musi zostac naliczony po przerwaniu na klifie');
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
    assert.ok(dive.backFootOffsetX * dir < -18, `Tylna stopa wyciagnieta mocno w tyl (got ${dive.backFootOffsetX * dir})`);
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

console.log('[PASS] test-roll-and-action-button: przewrot (5 faz IK, symetria +-1, blokada facing, bez i-frames, sufit, cooldown), latajacy Spartan Kick i 4 gesty przycisku akcji OK.');
