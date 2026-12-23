// =========================================================================
// SCRIPTS/TEST-BOT-MOBILITY.JS
// Testy jednostkowe i regresyjne Etapu 1 mobilnosci botow:
// 1. Taktyczny 2-etapowy przewrot (roll.js) + ochrona przed klifem
// 2. Air Juke (aero.js) z uczciwym kosztem paliwa i cooldownem
// 3. 360-deg Turbo lot (turboFlight.js) bez podwojnego spalania i z blokada ognia
// 4. Bezpieczny strafe (brak nadpisywania krawedzi, nawisu, roll i Turbo)
// 5. Normalizacja starych progow paliwa pod jetMax = 144
// =========================================================================

import assert from 'node:assert/strict';

function makeMockElement(id = '') {
  const classes = new Set();
  return {
    id,
    tagName: 'DIV',
    style: {},
    dataset: {},
    value: '',
    textContent: '',
    disabled: false,
    children: [],
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      toggle: (c, force) => {
        if (force === undefined) {
          if (classes.has(c)) { classes.delete(c); return false; }
          classes.add(c); return true;
        }
        if (force) classes.add(c); else classes.delete(c);
        return !!force;
      },
      contains: (c) => classes.has(c)
    },
    appendChild: () => {},
    addEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    getContext: () => null
  };
}

function setupEnv() {
  const store = new Map();
  globalThis.window = globalThis;
  globalThis.innerWidth = 1280;
  globalThis.innerHeight = 720;
  globalThis.devicePixelRatio = 1;
  globalThis.location = { search: '', hostname: 'localhost', pathname: '/' };
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  globalThis.CustomEvent = class CustomEvent {
    constructor(type, opts = {}) { this.type = type; this.detail = opts.detail; }
  };
  globalThis.dispatchEvent = () => {};
  globalThis.performance = globalThis.performance || { now: () => Date.now() };
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); }
  };
  globalThis.Image = class {
    constructor() {
      this.complete = true;
      this.naturalWidth = 128;
      this.naturalHeight = 128;
      this.src = '';
    }
  };
  globalThis.document = {
    createElement: (tag) => makeMockElement(tag),
    getElementById: (id) => makeMockElement(id),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };
}

setupEnv();

await import('../js/config.js');
await import('../js/world.js');
const { switchArena, ARENA_PLATFORMS } = await import('../js/obstacles.js');
const { deathmatchState, DEATHMATCH_PHASES } = await import('../js/deathmatch/state.js');
const { camera } = await import('../js/camera.js');
const { WEAPONS } = await import('../js/weapons/transform.js');
const { player } = await import('../js/player.js');
const { RAPTOR_JUKE_FUEL_COST, ensureRaptorFlightState } = await import('../js/classes/aero.js');
const { TURBO_FLIGHT_CONFIG, resolveTurboInputVector } = await import('../js/player/turboFlight.js');
const { ensureBotBrainState, evaluateLookAheadEdge, checkLookAheadEdge } = await import('../js/botSensors.js');
const { updateBotAimAndFire } = await import('../js/botTargeting.js');
const { updateBotClassAbilities, updateBotJetpackFlight, updateBotCombatStrafe } = await import('../js/botCombat.js');
const { evaluateArena2AcidEscapeTarget } = await import('../js/botNavigation.js');
const {
  BOT_MOBILITY_PROFILES,
  tryBotTacticalRoll,
  tryBotAirJuke,
  updateBotTurboFlightDecision,
  updateBotDamageTracker,
  resetBotMobilityState
} = await import('../js/botMobility.js');
const {
  createBotInstance,
  setBotDifficulty,
  applyBotClassAndConfig
} = await import('../js/bot.js');

function resetActor(c, x, y, team = 'ORANGE', facing = 1) {
  c.x = x;
  c.y = y;
  c.prevX = x;
  c.prevY = y;
  c.oldX = x;
  c.oldY = y;
  c.vx = 0;
  c.vy = 0;
  c.airVx = 0;
  c.isDead = false;
  c.isAcidDying = false;
  c.active = true;
  c.frozen = false;
  c.hp = 100;
  c.maxHp = 100;
  c.team = team;
  c.facing = facing;
  c.onGround = true;
  c.currentGroundY = y + (c.h || 72);
  c.currentPlatform = null;
  c.isJumping = false;
  c.isJetpacking = false;
  c.isRolling = false;
  c.rollStage = 'NONE';
  c.rollCooldown = 0;
  c.isTurboFlying = false;
  c.turboFlightHold = false;
  c._botTurboDirX = 0;
  c._botTurboDirY = 0;
  c.jetFuel = 144;
  c.jetMax = 144;
  c.staggerTimer = 0;
  c.staggerRecoveryTimer = 0;
  c.aimX = x + (c.w || 26) * 0.5 + facing * 160;
  c.aimY = y + 20;
  c._brain = null;
  ensureRaptorFlightState(c);
  if (c.raptorFlight) {
    c.raptorFlight.jukeTimer = 0;
    c.raptorFlight.jukeCooldown = 0;
  }
  resetBotMobilityState(c, ensureBotBrainState(c));
  return c;
}

async function run() {
  switchArena('ARENA_1', player);
  deathmatchState.active = true;
  deathmatchState.matchPhase = DEATHMATCH_PHASES.ACTIVE;
  deathmatchState.countdownTimer = 0;
  camera.x = 0;
  camera.y = 0;
  camera.zoom = 1;
  camera.viewWidth = 4000;
  camera.viewHeight = 4000;

  console.log('--- TEST 1: Taktyczny przewrot bota (roll.js) + blokada ognia + ochrona przed klifem ---');
  {
    setBotDifficulty('hard');
    const b = createBotInstance(0, true);
    applyBotClassAndConfig(b, 'STRIKER', 'ORANGE');
    // Bezpieczna szeroka polka na Zachodnim Bastionie ARENA_1 (powierzchnia Y ~ 1890 -> bot Y = 1818)
    resetActor(b, 1150, 1818, 'ORANGE', 1);
    b.difficulty = 'hard';
    const br = ensureBotBrainState(b);
    br.state = 'EVADE_HAZARD';
    br.hazardActive = true;
    br.hazardType = 'GRENADE';
    br.hazardX = 1120;
    br.hazardY = 1860;
    br.hazardSafeDir = 1;

    const bKeys = { left: false, right: false, up: false, down: false, space: false };
    const rolled = tryBotTacticalRoll(b, null, bKeys, {
      brain: br,
      currentArenaId: 'ARENA_1',
      distToEnemy: 400,
      targetY: b.y,
      rng: () => 0.0
    });
    assert.strictEqual(rolled, true, 'Bot w EVADE_HAZARD na bezpiecznej polce musi uruchomic przewrot');
    assert.strictEqual(b.isRolling, true, 'isRolling musi byc true');
    assert.strictEqual(b.rollStage, 'DIVE', 'Przewrot musi zaczac sie od etapu DIVE');
    assert.strictEqual(b.rollDir, 1, 'Przewrot musi isc od zagrozenia w prawo (+1)');
    assert.strictEqual(bKeys.right, true, 'Kierunek ucieczki musi pozostac aktywny w bKeys');
    assert.ok(br.mobilityRollCd >= BOT_MOBILITY_PROFILES.hard.rollCooldownMin, 'Cooldown AI przewrotu musi zostac ustawiony');

    // Blokada strzelania podczas przewrotu
    let shotCount = 0;
    const enemy = createBotInstance(1, true);
    resetActor(enemy, 1300, 1818, 'CYAN', -1);
    br.hasLos = true;
    updateBotAimAndFire(
      b,
      enemy,
      {
        botCenterX: b.x + 13,
        botCenterY: b.y + 15,
        distToEnemy: 150,
        diffCfg: { level: 3, leadPrediction: 0, aimLerp: 1, aimFocusRate: 1, aimMinFloorDeg: 0, shotHesitation: 0 },
        canEngageTarget: true,
        brain: br
      },
      { shootWeapon: () => { shotCount++; } }
    );
    assert.strictEqual(shotCount, 0, 'Bot nie moze strzelac podczas przewrotu');
    assert.strictEqual(b.isShooting, false);

    // Przewrot po otrzymaniu obrazen na hard
    resetActor(b, 1150, 1818, 'ORANGE', 1);
    const brDmg = ensureBotBrainState(b);
    brDmg.state = 'ENGAGE';
    brDmg.hasLos = true;
    b.hp = 100;
    updateBotDamageTracker(b, brDmg);
    b.hp = 78;
    updateBotDamageTracker(b, brDmg);
    assert.strictEqual(brDmg.recentDamageTimer, 18, 'Damage tracker musi ustawic okno 18 klatek po spadku HP');
    const dmgRolled = tryBotTacticalRoll(b, enemy, bKeys, {
      brain: brDmg,
      currentArenaId: 'ARENA_1',
      distToEnemy: 150,
      targetY: b.y,
      rng: () => 0.1
    });
    assert.strictEqual(dmgRolled, true, 'Bot hard pod ostrzalem musi wykonac przewrot taktyczny');
    assert.strictEqual(b.isRolling, true);
    assert.strictEqual(b.rollDir, -1, 'Bliski wróg na prawo -> przewrot od wroga w lewo (-1)');

    // Ochrona przed klifem: krawedz a1_lower_roots (ABYSS_CLIFF w prawo + granat w kierunku odwrotnym)
    const prevPlatforms = ARENA_PLATFORMS.slice();
    const cliffBot = createBotInstance(2, true);
    applyBotClassAndConfig(cliffBot, 'STRIKER', 'ORANGE');
    resetActor(cliffBot, 1787, 2904, 'ORANGE', 1);
    cliffBot.difficulty = 'hard';
    const brCliff = ensureBotBrainState(cliffBot);
    brCliff.state = 'EVADE_HAZARD';
    brCliff.hazardActive = true;
    brCliff.hazardType = 'GRENADE';
    brCliff.hazardX = 1660;
    brCliff.hazardY = 2945;
    brCliff.hazardSafeDir = 1; // w prawo jest ABYSS_CLIFF (krawedz a1_lower_roots ~1800)
    const cliffRolled = tryBotTacticalRoll(cliffBot, null, bKeys, {
      brain: brCliff,
      currentArenaId: 'ARENA_1',
      distToEnemy: 400,
      targetY: cliffBot.y,
      rng: () => 0.0
    });
    assert.strictEqual(cliffRolled, false, 'Bot przy krawedzi ABYSS_CLIFF nie moze wykonac samobojczego przewrotu w przepasc');
    assert.strictEqual(cliffBot.isRolling, false);
    assert.strictEqual(ARENA_PLATFORMS.length, prevPlatforms.length);
  }

  console.log('--- TEST 2: Air Juke (aero.js) - koszt paliwa, cooldown, rezerwa i skalowanie trudnosci ---');
  {
    const jb = createBotInstance(0, true);
    applyBotClassAndConfig(jb, 'STRIKER', 'ORANGE');
    resetActor(jb, 1200, 1750, 'ORANGE', 1);
    jb.onGround = false;
    jb.isJumping = true;
    jb.difficulty = 'hard';
    const br = ensureBotBrainState(jb);
    br.state = 'EVADE_HAZARD';
    br.hazardActive = true;
    br.hazardType = 'GRENADE';
    br.hazardX = 1170;
    br.hazardY = 1790;
    br.hazardSafeDir = 1;

    const jukeOk = tryBotAirJuke(jb, null, {
      brain: br,
      currentArenaId: 'ARENA_1',
      targetX: 1400,
      targetY: 1750,
      safeUnderFeet: 1980,
      rng: () => 0.0
    });
    assert.strictEqual(jukeOk, true, 'Bot w powietrzu w EVADE_HAZARD musi wykonac Air Juke');
    assert.strictEqual(jb.jetFuel, 144 - RAPTOR_JUKE_FUEL_COST, `Air Juke musi pobrac dokladnie ${RAPTOR_JUKE_FUEL_COST} paliwa`);
    assert.ok(jb.raptorFlight.jukeTimer > 0, 'raptorFlight.jukeTimer musi byc aktywny');
    assert.ok(jb.raptorFlight.jukeCooldown > 0, 'raptorFlight.jukeCooldown musi byc aktywny');
    assert.ok(br.mobilityJukeCd >= BOT_MOBILITY_PROFILES.hard.jukeCooldownMin);

    // Ponowna proba na cooldownie musi zostac odrzucona
    const jukeCooldownBlocked = tryBotAirJuke(jb, null, {
      brain: br,
      currentArenaId: 'ARENA_1',
      targetX: 1400,
      targetY: 1750,
      safeUnderFeet: 1980,
      rng: () => 0.0
    });
    assert.strictEqual(jukeCooldownBlocked, false, 'Air Juke nie moze odpalic sie na cooldownie');

    // Rezerwa paliwa w walce (bez EVADE_HAZARD)
    resetActor(jb, 1200, 1750, 'ORANGE', 1);
    jb.onGround = false;
    jb.isJumping = true;
    jb.difficulty = 'medium';
    jb.jetFuel = 30; // wiecej niz RAPTOR_JUKE_FUEL_COST (28), ale ponizej rezerwy medium (28% z 144 = 40.32)
    const brLow = ensureBotBrainState(jb);
    brLow.recentDamageTimer = 10;
    const enemy = createBotInstance(1, true);
    resetActor(enemy, 1400, 1750, 'CYAN', -1);
    const lowFuelBlocked = tryBotAirJuke(jb, enemy, {
      brain: brLow,
      currentArenaId: 'ARENA_1',
      targetX: 1400,
      targetY: 1750,
      safeUnderFeet: 1980,
      rng: () => 0.0
    });
    assert.strictEqual(lowFuelBlocked, false, 'Air Juke w walce musi respektowac rezerwe paliwa');

    // Easy ma 0% szans na juke po obrazeniach
    jb.difficulty = 'easy';
    jb.jetFuel = 144;
    const easyBlocked = tryBotAirJuke(jb, enemy, {
      brain: brLow,
      currentArenaId: 'ARENA_1',
      targetX: 1400,
      targetY: 1750,
      safeUnderFeet: 1980,
      rng: () => 0.0
    });
    assert.strictEqual(easyBlocked, false, 'Easy nie powinien wykonywac combat Air Juke po trafieniu');
  }

  console.log('--- TEST 3: 360-deg Turbo lot (turboFlight.js) - RECOVER, GAP_CROSS, zero podwojnego spalania, blokada ognia i histereza ---');
  {
    const tb = createBotInstance(0, true);
    applyBotClassAndConfig(tb, 'STRIKER', 'ORANGE');
    resetActor(tb, 2000, 3200, 'ORANGE', 1);
    tb.difficulty = 'medium';
    tb.onGround = false;
    tb.isJumping = true;
    tb.vy = 4.2;
    tb.jetFuel = 144;
    const br = ensureBotBrainState(tb);
    br.state = 'RECOVER';
    br.rescueActive = true;
    br.rescueTargetX = 2400;
    br.rescueTargetY = 2600;
    br.overheadBlocked = false;

    const bKeys = { left: false, right: true, up: false, down: false, space: false };
    const fuelBefore = tb.jetFuel;
    const turboOn = updateBotTurboFlightDecision(tb, null, bKeys, {
      brain: br,
      currentArenaId: 'ARENA_1',
      botCenterX: tb.x + 13,
      botCenterY: tb.y + 36,
      feetY: tb.y + 72,
      targetX: br.rescueTargetX,
      targetY: br.rescueTargetY - 40,
      safeUnderFeet: null,
      camera
    });
    assert.strictEqual(turboOn, true, 'Bot w RECOVER nad przepascia musi uruchomic 360-deg Turbo');
    assert.strictEqual(tb.turboFlightHold, true);
    assert.strictEqual(tb.isTurboFlying, true);
    assert.ok(tb._botTurboDirX > 0 && tb._botTurboDirY < 0, 'Wektor Turbo musi prowadzic w prawo-gore do polki ratunkowej');
    const resolved = resolveTurboInputVector(tb, null, null);
    assert.ok(Math.abs(Math.hypot(resolved.x, resolved.y) - 1) < 1e-4, 'resolveTurboInputVector musi zwracac znormalizowany wektor bota');
    assert.ok(tb.vx > 0, 'Turbo musi nadac realna predkosc pozioma w strone polki');

    // Wywolanie updateBotJetpackFlight w tej samej klatce NIE moze spalic dodatkowego paliwa!
    const fuelAfterTurbo = tb.jetFuel;
    assert.ok(Math.abs((fuelBefore - fuelAfterTurbo) - TURBO_FLIGHT_CONFIG.FUEL_BURN_PER_FRAME) < 1e-4,
      `Turbo musi spalic dokladnie ${TURBO_FLIGHT_CONFIG.FUEL_BURN_PER_FRAME} paliwa/kl.`);
    updateBotJetpackFlight(
      tb,
      null,
      bKeys,
      { isEnforcer: false, isRaptor: false, isAirborne: true, isA1: true, currentArenaId: 'ARENA_1', botCenterX: tb.x + 13, targetY: br.rescueTargetY - 40, brain: br },
      { shouldBotJetpackAssistStep: () => true, getSafeSurfaceBelow: () => null, getJetpackNozzlePos: () => ({ x: tb.x, y: tb.y, angle: 0 }), spawnJetpackSparks: () => {} }
    );
    assert.strictEqual(tb.jetFuel, fuelAfterTurbo, 'updateBotJetpackFlight nie moze podwojnie spalac paliwa podczas aktywnego Turbo');

    // Blokada strzelania podczas Turbo
    let turboShotCount = 0;
    const enemy = createBotInstance(1, true);
    resetActor(enemy, 2200, 3100, 'CYAN', -1);
    br.hasLos = true;
    updateBotAimAndFire(
      tb,
      enemy,
      {
        botCenterX: tb.x + 13,
        botCenterY: tb.y + 36,
        distToEnemy: 220,
        diffCfg: { level: 3, leadPrediction: 0, aimLerp: 1, aimFocusRate: 1, aimMinFloorDeg: 0, shotHesitation: 0 },
        canEngageTarget: true,
        brain: br
      },
      { shootWeapon: () => { turboShotCount++; } }
    );
    assert.strictEqual(turboShotCount, 0, 'Bot nie moze strzelac podczas lotu Turbo');
    assert.strictEqual(tb.isShooting, false);

    // GAP_CROSS uruchamia Turbo
    resetActor(tb, 1600, 1750, 'ORANGE', 1);
    tb.onGround = false;
    tb.isJumping = true;
    tb.jetFuel = 144;
    const brGap = ensureBotBrainState(tb);
    brGap.state = 'FLANK';
    brGap.verticalFlankMode = 'GAP_CROSS';
    brGap.gapCrossTimer = 50;
    brGap.gapCrossTargetX = 2100;
    brGap.gapCrossTargetY = 1780;
    brGap.overheadBlocked = false;
    const gapTurbo = updateBotTurboFlightDecision(tb, null, bKeys, {
      brain: brGap,
      currentArenaId: 'ARENA_1',
      botCenterX: tb.x + 13,
      botCenterY: tb.y + 36,
      feetY: tb.y + 72,
      targetX: brGap.gapCrossTargetX,
      targetY: brGap.gapCrossTargetY - 56,
      safeUnderFeet: null,
      camera
    });
    assert.strictEqual(gapTurbo, true, 'GAP_CROSS z paliwem >= 35% musi uruchomic Turbo');
    assert.strictEqual(tb.isTurboFlying, true);

    // Histereza wylaczenia przy niskim paliwie podczas rotacji
    resetActor(tb, 1000, 1750, 'ORANGE', 1);
    tb.onGround = false;
    tb.isJumping = true;
    tb.isTurboFlying = true;
    tb.turboFlightHold = true;
    tb.difficulty = 'medium';
    tb.jetFuel = 144 * 0.20; // ponizej progu wyjscia 28%
    const brRot = ensureBotBrainState(tb);
    brRot.state = 'PATROL';
    brRot.hasLos = false;
    const rotOff = updateBotTurboFlightDecision(tb, null, bKeys, {
      brain: brRot,
      currentArenaId: 'ARENA_1',
      botCenterX: tb.x + 13,
      botCenterY: tb.y + 36,
      feetY: tb.y + 72,
      targetX: 2500,
      targetY: 1750,
      safeUnderFeet: 1980,
      camera
    });
    assert.strictEqual(rotOff, false, 'Turbo rotacji musi wylaczyc sie ponizej progu histerezy paliwa');
    assert.strictEqual(tb.turboFlightHold, false);
    assert.strictEqual(tb.isTurboFlying, false);

    // Czyste wylaczenie po ladowaniu na ziemi
    tb.isTurboFlying = true;
    tb.turboFlightHold = true;
    tb.onGround = true;
    tb.isJumping = false;
    tb.jetFuel = 144;
    updateBotTurboFlightDecision(tb, null, bKeys, {
      brain: brRot,
      currentArenaId: 'ARENA_1',
      botCenterX: tb.x + 13,
      botCenterY: tb.y + 36,
      feetY: tb.y + 72,
      targetX: 2500,
      targetY: 1750,
      safeUnderFeet: 1980,
      camera
    });
    assert.strictEqual(tb.turboFlightHold, false);
    assert.strictEqual(tb.isTurboFlying, false);
  }

  console.log('--- TEST 4: Bezpieczny updateBotCombatStrafe (brak nadpisywania krawedzi, nawisu, roll i Turbo) ---');
  {
    const sb = createBotInstance(0, true);
    applyBotClassAndConfig(sb, 'STRIKER', 'ORANGE');
    const enemy = createBotInstance(1, true);
    resetActor(enemy, 1400, 1980, 'CYAN', -1);

    const guardCases = [
      { label: 'edgeBrakeTimer', setup: (b, br) => { br.edgeBrakeTimer = 8; } },
      { label: 'overheadBlocked', setup: (b, br) => { br.overheadBlocked = true; } },
      { label: 'isUnderFigure', setup: () => {}, extra: { isUnderFigure: true } },
      { label: 'unstuckActionTimer', setup: (b, br) => { br.unstuckActionTimer = 10; } },
      { label: 'isRolling', setup: (b) => { b.isRolling = true; } },
      { label: 'isTurboFlying', setup: (b) => { b.isTurboFlying = true; } }
    ];

    for (const tc of guardCases) {
      resetActor(sb, 1150, 1980, 'ORANGE', 1);
      sb.currentWeapon = WEAPONS.AK47;
      sb.strafeDir = 1;
      sb.strafeTimer = 15;
      sb.idleDecisionTimer = 20;
      const br = ensureBotBrainState(sb);
      br.hasLos = true;
      tc.setup(sb, br);
      const bKeys = { left: false, right: false, up: false, down: false, space: false };
      updateBotCombatStrafe(sb, enemy, bKeys, {
        distToEnemy: 250,
        diffCfg: { level: 3, strafeFreq: 1.0 },
        brain: br,
        currentArenaId: 'ARENA_1',
        checkLookAheadEdge,
        evaluateLookAheadEdge,
        ...(tc.extra || {})
      });
      assert.strictEqual(bKeys.left, false, `[${tc.label}] strafe nie moze nadpisac bKeys.left`);
      assert.strictEqual(bKeys.right, false, `[${tc.label}] strafe nie moze nadpisac bKeys.right`);
      assert.strictEqual(sb.strafeTimer, 0, `[${tc.label}] strafeTimer musi zostac wyzerowany`);
    }

    // Gdy kierunek strafe prowadzi w ABYSS_CLIFF, odwraca kierunek na bezpieczny
    resetActor(sb, 1150, 1980, 'ORANGE', 1);
    sb.currentWeapon = WEAPONS.AK47;
    sb.strafeDir = 1;
    sb.strafeTimer = 12;
    sb.idleDecisionTimer = 20;
    const brFlip = ensureBotBrainState(sb);
    brFlip.hasLos = true;
    const bKeysFlip = { left: false, right: false, up: false, down: false, space: false };
    updateBotCombatStrafe(sb, enemy, bKeysFlip, {
      distToEnemy: 250,
      diffCfg: { level: 3, strafeFreq: 1.0 },
      brain: brFlip,
      currentArenaId: 'ARENA_1',
      evaluateLookAheadEdge: (_b, dir) => (dir === 1 ? 'ABYSS_CLIFF' : 'SAFE_WALK')
    });
    assert.strictEqual(sb.strafeDir, -1, 'Strafe musi odwrocic kierunek gdy oryginalny prowadzi w ABYSS_CLIFF');
    assert.strictEqual(bKeysFlip.left, true);
    assert.strictEqual(bKeysFlip.right, false);

    // Gdy oba kierunki sa niebezpieczne, zatrzymuje strafe
    const bKeysStop = { left: false, right: false, up: false, down: false, space: false };
    updateBotCombatStrafe(sb, enemy, bKeysStop, {
      distToEnemy: 250,
      diffCfg: { level: 3, strafeFreq: 1.0 },
      brain: brFlip,
      currentArenaId: 'ARENA_1',
      evaluateLookAheadEdge: () => 'ABYSS_CLIFF'
    });
    assert.strictEqual(sb.strafeDir, 0);
    assert.strictEqual(bKeysStop.left, false);
    assert.strictEqual(bKeysStop.right, false);
  }

  console.log('--- TEST 5: Proporcjonalne progi paliwa wzgledem jetMax = 144 ---');
  {
    const fb = createBotInstance(0, true);
    applyBotClassAndConfig(fb, 'STRIKER', 'ORANGE');
    resetActor(fb, 1150, 1980, 'ORANGE', 1);
    fb.jetMax = 144;
    fb.strikerDashCooldown = 0;

    // Powietrzny dash wymaga 50% (72) - na paliwie 55 nie moze odpalic
    fb.onGround = false;
    fb.isJumping = true;
    fb.jetFuel = 55;
    let airDashCalls = 0;
    const brFuel = ensureBotBrainState(fb);
    brFuel.rescueActive = true;
    brFuel.rescueTargetX = 1200;
    brFuel.rescueTargetY = 1900;
    fb.vy = 1.5;
    updateBotClassAbilities(
      fb,
      null,
      { left: false, right: false, up: false, down: false },
      { isAirborne: true, isEnforcer: false, isStriker: true, botCenterX: 1163, botCenterY: 2016, distToEnemy: 500, diffCfg: { strikerAirCooldown: 100, strikerGroundCooldown: 100 }, brain: brFuel },
      { triggerEnforcerBlastJump: () => {}, triggerEnforcerGroundSlam: () => {}, triggerStrikerAirDash: () => { airDashCalls++; }, triggerStrikerGroundDash: () => {}, getSafeSurfaceBelow: () => 2050 }
    );
    assert.strictEqual(airDashCalls, 0, 'Striker air dash nie moze odpalic przy 55/144 (wymagane >= 72)');

    fb.jetFuel = 72;
    updateBotClassAbilities(
      fb,
      null,
      { left: false, right: false, up: false, down: false },
      { isAirborne: true, isEnforcer: false, isStriker: true, botCenterX: 1163, botCenterY: 2016, distToEnemy: 500, diffCfg: { strikerAirCooldown: 100, strikerGroundCooldown: 100 }, brain: brFuel },
      { triggerEnforcerBlastJump: () => {}, triggerEnforcerGroundSlam: () => {}, triggerStrikerAirDash: () => { airDashCalls++; }, triggerStrikerGroundDash: () => {}, getSafeSurfaceBelow: () => 2050 }
    );
    assert.strictEqual(airDashCalls, 1, 'Striker air dash musi odpalic przy 72/144 (50%)');
    assert.strictEqual(fb.jetFuel, 0, 'Koszt air dasha musi wynosic 50% jetMax (72)');

    // Naziemny dash wymaga 42% (60.48) - na paliwie 45 nie moze odpalic
    fb.onGround = true;
    fb.isJumping = false;
    fb.strikerDashCooldown = 0;
    fb.jetFuel = 45;
    brFuel.rescueActive = false;
    brFuel.hazardActive = true;
    brFuel.hazardUrgency = 2;
    brFuel.hazardSafeDir = 1;
    let groundDashCalls = 0;
    updateBotClassAbilities(
      fb,
      null,
      { left: false, right: false, up: false, down: false },
      { isAirborne: false, isEnforcer: false, isStriker: true, botCenterX: 1163, botCenterY: 2016, distToEnemy: 500, diffCfg: { strikerAirCooldown: 100, strikerGroundCooldown: 100 }, brain: brFuel },
      { triggerEnforcerBlastJump: () => {}, triggerEnforcerGroundSlam: () => {}, triggerStrikerAirDash: () => {}, triggerStrikerGroundDash: () => { groundDashCalls++; }, getSafeSurfaceBelow: () => 2050 }
    );
    assert.strictEqual(groundDashCalls, 0, 'Striker ground dash nie moze odpalic przy 45/144 (wymagane >= 60.48)');

    // Arena 2 acid escape skaluje prog 25% (36 przy jetMax=144)
    const mockArena2 = {
      getHazardEscapeState: (out) => {
        out.active = true;
        out.peakY = 1480;
        out.currentY = 1800;
        out.leftGeyserActive = false;
        out.rightGeyserActive = false;
        out.turbineActive = false;
        return out;
      }
    };
    fb.x = 700;
    fb.y = 1700;
    fb.onGround = false;
    fb.jetFuel = 30; // > 25 (stary prog), ale < 36 (25% z 144)
    const escLow = evaluateArena2AcidEscapeTarget(fb, mockArena2, brFuel);
    assert.strictEqual(escLow.targetX, 1220, 'Przy 30/144 bot w Arena 2 musi isc bezpieczna trasa naziemna zamiast leciec na starym progu 25');
    fb.jetFuel = 40; // > 36 (25% z 144)
    const escHigh = evaluateArena2AcidEscapeTarget(fb, mockArena2, brFuel);
    assert.strictEqual(escHigh.targetX, 820, 'Przy 40/144 (> 25%) bot w Arena 2 moze leciec w strone wentylacji 820');
  }

  console.log('\n[SUKCES] Wszystkie testy mobilnosci botow (przewrot, Air Juke, 360-deg Turbo, bezpieczny strafe, paliwo 144) przeszly!');
}

run().catch((err) => {
  console.error('[BLAD TESTU BOT MOBILITY]', err);
  process.exit(1);
});
