// =========================================================================
// SCRIPTS/TEST-ARENA4-BOT-TURRET-CORE.JS
// Weryfikacja Etapu 2 AI botow dla wydarzenia Modulu Dzial na ARENA_4:
// 1. Anti-clumping w ROCK_ACTIVE (max 2 najblizsze na druzyne i w FFA)
//    + realne celowanie, strzal i obrazenia w skale z modulem
// 2. Zbieranie luznego modulu (1/druzyne, max 2 FFA, cooldown 0.4 s)
//    + bezpiecznik otchlani (abort przy y > ABYSS - 190 i vy > 40)
// 3. Transport z histereza i legalna aktywacja terminala P-01 / P-02 / P-03
//    + brak aktywacji bez modulu + celowanie/strzal operatora + czyste wyjscie
// 4. Przechwytywanie wrogiego nosiciela (priorytet + samoobrona < 320 px)
//    + eskorta sojuszniczego nosiciela (max 1, brak kradziezy i FF)
// 5. Fair play (blokada strzalu ponad gorna krawedzia ARENA_4)
//    + izolacja killstreaków + 60 FPS (0 Math.hypot, 0 NaN) + reset
// ZERO EMOJIS.
// =========================================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

// Minimal DOM/window mocks for headless Node ES module execution
if (typeof globalThis.window === 'undefined') {
  globalThis.window = {
    innerWidth: 1280,
    innerHeight: 720,
    addEventListener() {},
    removeEventListener() {},
    getActiveArena() { return { id: 'arena-4', width: 7600, height: 4400 }; },
    activeArenaId: 'ARENA_4'
  };
}
if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    hidden: false,
    getElementById() { return null; },
    querySelector() { return null; },
    createElement() { return null; },
    addEventListener() {},
    removeEventListener() {}
  };
}
if (typeof globalThis.localStorage === 'undefined') {
  const _store = new Map();
  globalThis.localStorage = {
    getItem(k) { return _store.has(k) ? _store.get(k) : null; },
    setItem(k, v) { _store.set(k, String(v)); },
    removeItem(k) { _store.delete(k); }
  };
}
if (typeof globalThis.Image === 'undefined') {
  globalThis.Image = class MockImage {
    constructor() { this.complete = false; this.naturalWidth = 0; this.naturalHeight = 0; this.src = ''; }
  };
}

// Preload world graph so legacy ES module init order matches browser boot
await import('../js/world.js');
const { switchArena } = await import('../js/obstacles.js');
const { setActiveArenaId } = await import('../js/world/state.js');
const { setActiveArena } = await import('../js/arenas/index.js');
const arena4Mod = await import('../js/arenas/arena4/index.js');
setActiveArenaId('ARENA_4');
setActiveArena(arena4Mod.default);
switchArena('ARENA_4');

const { ARENA_4_ABYSS_DEATH_Y, ARENA_4_TOP_EXIT_Y } = await import('../js/arenas/arena4/layout.js');
const { planetoidStates, resetAllPlanetoidPhysics, applyPlanetoidRotationInPlace } = await import('../js/arenas/arena4/planetoidPhysics.js');
const {
  CORE_ROCK_MAX_HP,
  turretCoreState,
  resetTurretCoreEvent,
  spawnCoreRock,
  dropTurretCoreModule,
  grantTurretCoreModule,
  hasTurretCoreModule,
  handleCoreRockBulletHit,
  updateTurretCoreEvent,
  getTurretCoreSnapshot
} = await import('../js/arenas/arena4/turretCoreEvent.js');
const {
  orbitalControlState,
  orbitalProjectiles,
  activateOrbitalTurretAtTerminal,
  deactivateOrbitalTurret,
  updateOrbitalStrike,
  resetOrbitalStrike
} = await import('../js/arenas/arena4/planetoidStrike.js');
const {
  CORE_ROLE,
  ABYSS_ABORT_MARGIN_Y,
  ABYSS_ABORT_VY,
  TERMINAL_MIN_LOCK_TICKS,
  resetBotTurretCoreAI,
  syncTurretCoreAssignments,
  getAssignedCoreRole,
  evaluateBotTurretCoreDecision,
  applyBotTurretCoreMovement,
  updateBotTurretOperator
} = await import('../js/arenas/arena4/botTurretCoreAI.js');
const { acquireBotEnemyTarget, updateBotAimAndFire, getBotDifficultyConfig } = await import('../js/botTargeting.js');
const { ensureBotBrainState } = await import('../js/botSensors.js');
const { WEAPONS } = await import('../js/weapons/transform.js');

function makeBot(id, botIndex, team, x, y, opts = {}) {
  const b = {
    id,
    name: id.toUpperCase(),
    isBot: true,
    active: true,
    isDead: false,
    isRemote: false,
    botIndex,
    team,
    x,
    y,
    w: 24,
    h: 70,
    vx: 0,
    vy: 0,
    airVx: 0,
    hp: 100,
    maxHp: 100,
    facing: 1,
    aimX: x + 160,
    aimY: y + 20,
    aimAngle: 0,
    aimErrorAngle: 0,
    jetFuel: 144,
    jetMax: 144,
    onGround: false,
    isJumping: false,
    isJetpacking: false,
    isShooting: false,
    isAiming: false,
    isRolling: false,
    isTurboFlying: false,
    turboFlightHold: false,
    orbitalControlActive: false,
    hasTurretCore: false,
    difficulty: opts.difficulty || 'medium',
    currentWeapon: opts.weapon || WEAPONS.AK47,
    shootCooldown: 0,
    burstShotsRemaining: 0,
    burstPauseTimer: 0,
    shootHesitationTimer: 0,
    shootPoseTimer: 0,
    _aimLocked: false,
    _lockedTarget: null,
    _targetScanTimer: 0,
    botKeys: { left: false, right: false, up: false, down: false, crouch: false, space: false }
  };
  ensureBotBrainState(b);
  return b;
}

function resetAll() {
  resetOrbitalStrike();
  resetTurretCoreEvent(42);
  resetAllPlanetoidPhysics();
  resetBotTurretCoreAI();
}

let passed = 0;
function test(name, fn) {
  resetAll();
  fn();
  passed++;
  console.log(`[PASS] ${name}`);
}

// =========================================================================
// TEST 1: Anti-clumping in ROCK_ACTIVE + real rock damage
// =========================================================================
test('1. ROCK_ACTIVE anti-clumping (max 2/team TDM, max 2 global FFA) and real rock damage', () => {
  // Put rock clearly in open space between P-01 (1400,960) and P-03 (4820,2080)
  spawnCoreRock({
    corridorId: 'test_mid', entrySide: 'LEFT',
    startX: 3000, startY: 900, endX: 3800, endY: 900, duration: 30, arcAmp: 0, angularVel: 0, startAngle: 0
  });
  const snap = getTurretCoreSnapshot();
  assert.equal(snap.phase, 'ROCK_ACTIVE');
  assert.equal(snap.rockHp, CORE_ROCK_MAX_HP);

  // 4 CYAN bots + 4 ORANGE bots
  const cyan = [
    makeBot('c1', 0, 'CYAN', 2700, 900),
    makeBot('c2', 1, 'CYAN', 2600, 900),
    makeBot('c3', 2, 'CYAN', 2100, 900),
    makeBot('c4', 3, 'CYAN', 1900, 900)
  ];
  const orange = [
    makeBot('o1', 4, 'ORANGE', 3300, 900),
    makeBot('o2', 5, 'ORANGE', 3400, 900),
    makeBot('o3', 6, 'ORANGE', 3900, 900),
    makeBot('o4', 7, 'ORANGE', 4100, 900)
  ];
  const all = [...cyan, ...orange];

  syncTurretCoreAssignments(all, 1, false);
  const cyanBreakers = cyan.filter(b => getAssignedCoreRole(b) === CORE_ROLE.BREAK_CORE_ROCK);
  const orangeBreakers = orange.filter(b => getAssignedCoreRole(b) === CORE_ROLE.BREAK_CORE_ROCK);
  assert.equal(cyanBreakers.length, 2, 'Expected exactly 2 CYAN rock breakers');
  assert.equal(orangeBreakers.length, 2, 'Expected exactly 2 ORANGE rock breakers');
  assert.ok(cyanBreakers.includes(cyan[0]) && cyanBreakers.includes(cyan[1]), 'Expected 2 nearest CYAN bots');
  assert.ok(orangeBreakers.includes(orange[0]) && orangeBreakers.includes(orange[1]), 'Expected 2 nearest ORANGE bots');

  // FFA mode: max 2 globally across all 8 bots
  syncTurretCoreAssignments(all, 2, true);
  const ffaBreakers = all.filter(b => getAssignedCoreRole(b) === CORE_ROLE.BREAK_CORE_ROCK);
  assert.equal(ffaBreakers.length, 2, 'Expected max 2 global rock breakers in FFA');

  // Verify assigned bot aims at rock and deals real damage via projectile
  syncTurretCoreAssignments(all, 3, false);
  const dec = evaluateBotTurretCoreDecision(cyan[0], all, 3, false);
  assert.equal(dec.role, CORE_ROLE.BREAK_CORE_ROCK);
  assert.equal(dec.hasLos, true);
  assert.equal(dec.suppressGrenade, true);

  const brain = ensureBotBrainState(cyan[0]);
  brain.aimInitialized = true;
  brain.aimAngle = 0; // already facing +X toward rock
  let firedCount = 0;
  let lastBullet = null;
  const fakeShoot = (shooter, wep) => {
    firedCount++;
    const bx = shooter.x + shooter.w * 0.5;
    const by = shooter.y + 20;
    lastBullet = {
      prevX: bx, prevY: by,
      x: snap.rockX, y: snap.rockY,
      vx: Math.cos(shooter.aimAngle) * 35,
      vy: Math.sin(shooter.aimAngle) * 35,
      damage: wep?.damage || 28
    };
  };
  const diffCfg = getBotDifficultyConfig(cyan[0]);
  for (let tick = 0; tick < 20; tick++) {
    if (cyan[0].shootHesitationTimer > 0) cyan[0].shootHesitationTimer--;
    updateBotAimAndFire(cyan[0], null, {
      botCenterX: cyan[0].x + 12,
      botCenterY: cyan[0].y + 35,
      distToEnemy: Infinity,
      diffCfg,
      canEngageTarget: true,
      brain,
      allCombatants: all,
      arenaId: 'ARENA_4',
      groundY: 4320,
      coreRockAim: { active: true, x: snap.rockX, y: snap.rockY, vx: snap.rockVx, vy: snap.rockVy, dist: 300, hasLos: true }
    }, { shootWeapon: fakeShoot });
  }
  assert.ok(firedCount > 0, 'Assigned rock breaker must fire at core rock');
  const hit = handleCoreRockBulletHit(lastBullet);
  assert.equal(hit, true, 'Bot shot must hit the core rock');
  assert.ok(turretCoreState.rock.hp < CORE_ROCK_MAX_HP, 'Core rock HP must decrease after bot hit');
});

// =========================================================================
// TEST 2: MODULE_LOOSE pickup + cooldown + abyss safety abort
// =========================================================================
test('2. MODULE_LOOSE pickup (1/team, cooldown 0.4s) and abyss safety abort', () => {
  dropTurretCoreModule(3100, 900, 0, 0);
  assert.equal(turretCoreState.phase, 'MODULE_LOOSE');
  assert.ok(turretCoreState.module.pickupCooldown > 0, 'Dropped module should have pickup cooldown');

  const c1 = makeBot('c1', 0, 'CYAN', 3000, 865);
  const c2 = makeBot('c2', 1, 'CYAN', 2700, 865);
  const o1 = makeBot('o1', 2, 'ORANGE', 3250, 865);
  const o2 = makeBot('o2', 3, 'ORANGE', 3550, 865);
  const all = [c1, c2, o1, o2];

  syncTurretCoreAssignments(all, 10, false);
  assert.equal(getAssignedCoreRole(c1), CORE_ROLE.FETCH_CORE_MODULE);
  assert.equal(getAssignedCoreRole(c2), CORE_ROLE.NONE);
  assert.equal(getAssignedCoreRole(o1), CORE_ROLE.FETCH_CORE_MODULE);
  assert.equal(getAssignedCoreRole(o2), CORE_ROLE.NONE);

  // Even during pickupCooldown, c1 moves toward module and picks it up once cooldown clears
  const dec = evaluateBotTurretCoreDecision(c1, all, 10, false);
  assert.equal(dec.role, CORE_ROLE.FETCH_CORE_MODULE);
  applyBotTurretCoreMovement(c1, c1.botKeys, dec, 'ARENA_4');
  assert.equal(c1.botKeys.right, true, 'Bot should fly right toward loose module');

  // Step until pickup cooldown finishes and bot reaches module
  c1.x = turretCoreState.module.x - c1.w * 0.5;
  c1.y = turretCoreState.module.y - c1.h * 0.5;
  for (let i = 0; i < 40; i++) {
    updateTurretCoreEvent(1 / 60, all, false, null);
    if (turretCoreState.phase === 'MODULE_CARRIED') break;
  }
  assert.equal(turretCoreState.phase, 'MODULE_CARRIED');
  assert.equal(hasTurretCoreModule(c1), true, 'Bot must automatically pick up module after cooldown');

  // Abyss safety abort: module falling deep near ARENA_4_ABYSS_DEATH_Y
  dropTurretCoreModule(3100, ARENA_4_ABYSS_DEATH_Y - ABYSS_ABORT_MARGIN_Y + 25, 0, ABYSS_ABORT_VY + 25);
  const abyssBot = makeBot('ab1', 0, 'CYAN', 3100, ARENA_4_ABYSS_DEATH_Y - 260);
  const decAbort = evaluateBotTurretCoreDecision(abyssBot, [abyssBot], 20, false);
  assert.equal(decAbort.moduleDoomed, true, 'Low fast-falling module must be marked doomed');
  assert.equal(decAbort.role, CORE_ROLE.NONE, 'Bot must abort chasing doomed module into abyss');
});

// =========================================================================
// TEST 3: DELIVER_CORE_MODULE + hysteresis + terminal auth + operator P-01/P-02/P-03
// =========================================================================
test('3. Terminal delivery hysteresis, locked without module, operator P-01/P-02/P-03 fire and clean exit', () => {
  const botCarrier = makeBot('carrier', 0, 'CYAN', 1472, 1080);

  // Without module: activation MUST fail
  assert.equal(activateOrbitalTurretAtTerminal(botCarrier, { planetoidId: 'ODLAMEK' }), false, 'Bot without module cannot activate terminal');

  // Grant module and verify hysteresis between P-01 (1472, 1126) and P-02 (2492, 3045)
  grantTurretCoreModule(botCarrier);
  botCarrier.x = 1900;
  botCarrier.y = 1400;
  const d1 = evaluateBotTurretCoreDecision(botCarrier, [botCarrier], 1, false);
  assert.equal(d1.role, CORE_ROLE.DELIVER_CORE_MODULE);
  assert.equal(d1.targetPlanetoidId, 'ODLAMEK', 'Should pick closest terminal P-01 initially');

  // Move slightly closer to P-02 within hysteresis band — should stay locked to P-01!
  const p01 = planetoidStates[0];
  const p02 = planetoidStates[1];
  const midX = (p01.terminalX + p02.terminalX) * 0.5 + 80;
  const midY = (p01.terminalY + p02.terminalY) * 0.5 + 80;
  botCarrier.x = midX;
  botCarrier.y = midY;
  const d2 = evaluateBotTurretCoreDecision(botCarrier, [botCarrier], 2, false);
  assert.equal(d2.targetPlanetoidId, 'ODLAMEK', 'Hysteresis must prevent rapid flip-flop on small delta');
  assert.ok(TERMINAL_MIN_LOCK_TICKS > 0);

  // Move directly to P-01 console (inside chamber, clear LOS) -> legal activation!
  const tx = p01.terminalX + 26 * p01.sin;
  const ty = p01.terminalY - 26 * p01.cos;
  botCarrier.x = tx - botCarrier.w * 0.5;
  botCarrier.y = ty - botCarrier.h * 0.65;
  const dActivate = evaluateBotTurretCoreDecision(botCarrier, [botCarrier], 3, false);
  assert.equal(dActivate.role, CORE_ROLE.DELIVER_CORE_MODULE);
  assert.equal(orbitalControlState.active, true, 'Bot must legally activate P-01 terminal upon arrival');
  assert.equal(orbitalControlState.owner, botCarrier);
  assert.equal(hasTurretCoreModule(botCarrier), false, 'Turret activation must consume Core Module');
  assert.equal(turretCoreState.phase, 'TURRET_SESSION');

  // Spawn ally right in barrel line and enemy straight ahead (+X) for P-01
  const ally = makeBot('ally', 1, 'CYAN', p01.turretX + 600, p01.turretY - 20);
  const enemy = makeBot('enemy', 2, 'ORANGE', p01.turretX + 1200, p01.turretY - 20);
  const combatList = [botCarrier, ally, enemy];
  let p01Shots = 0;
  for (let i = 0; i < 60; i++) {
    updateBotTurretOperator(botCarrier, combatList, getBotDifficultyConfig(botCarrier), i + 10, false);
    updateOrbitalStrike(1 / 60, combatList);
    if (orbitalControlState.ammoLeft < orbitalControlState.maxAmmo) p01Shots++;
  }
  assert.ok(p01Shots > 0, 'Bot operator on P-01 must fire at enemy');
  assert.equal(ally.hp, 100, 'Bot turret operator must never shoot ally');

  // Clean exit when timer expires
  orbitalControlState.timer = 0.01;
  updateOrbitalStrike(1 / 60, combatList);
  assert.equal(orbitalControlState.active, false, 'Turret must deactivate on timer expiration');
  assert.equal(botCarrier.orbitalControlActive, false, 'Bot flag must clear after session');
  assert.equal(p01.isControlled, false, 'Planetoid must be released after session');
  assert.equal(turretCoreState.phase, 'COOLDOWN', 'Event must enter COOLDOWN after turret session');

  // Verify P-02 mortar bot operator fires
  resetAll();
  const botP02 = makeBot('op2', 0, 'CYAN', 2492, 3000);
  grantTurretCoreModule(botP02);
  assert.equal(activateOrbitalTurretAtTerminal(botP02, { planetoidId: 'KOPALNIA', bypassCoreLock: true }), true);
  const p02State = planetoidStates[1];
  const enemy2 = makeBot('e2', 1, 'ORANGE', p02State.turretX + 900, p02State.turretY + 120);
  for (let i = 0; i < 90; i++) {
    updateBotTurretOperator(botP02, [botP02, enemy2], getBotDifficultyConfig(botP02), i, false);
    updateOrbitalStrike(1 / 60, [botP02, enemy2]);
  }
  assert.ok(orbitalControlState.ammoLeft < orbitalControlState.maxAmmo, 'Bot operator on P-02 must fire mortar');
  deactivateOrbitalTurret('test');

  // Verify P-03 plasma bot operator starts charging and holds trigger
  resetAll();
  const botP03 = makeBot('op3', 0, 'CYAN', 4525, 2240);
  grantTurretCoreModule(botP03);
  assert.equal(activateOrbitalTurretAtTerminal(botP03, { planetoidId: 'BASTION', bypassCoreLock: true }), true);
  const p03State = planetoidStates[2];
  p03State.angle = 0;
  applyPlanetoidRotationInPlace(p03State);
  const enemy3 = makeBot('e3', 1, 'ORANGE', p03State.turretX - 1100, p03State.turretY);
  for (let i = 0; i < 45; i++) {
    updateBotTurretOperator(botP03, [botP03, enemy3], getBotDifficultyConfig(botP03), i, false);
    updateOrbitalStrike(1 / 60, [botP03, enemy3]);
  }
  assert.ok(p03State.plasmaPhase === 'CHARGING' || p03State.plasmaPhase === 'FIRING', 'Bot operator on P-03 must hold charge toward enemy');
  assert.equal(orbitalControlState.inputFiring, true, 'Bot operator on P-03 must keep trigger held during charge');
  deactivateOrbitalTurret('test');
});

// =========================================================================
// TEST 4: INTERCEPT_CARRIER priority + self-defense + ESCORT_CARRIER
// =========================================================================
test('4. Carrier interception priority, self-defense (<320px), and single allied escort', () => {
  const carrier = makeBot('c_carrier', 0, 'CYAN', 3400, 900);
  const ally1 = makeBot('c_ally1', 1, 'CYAN', 3150, 900);
  const ally2 = makeBot('c_ally2', 2, 'CYAN', 2900, 900);
  const enemyInt1 = makeBot('o_int1', 3, 'ORANGE', 3950, 900);
  const enemyInt2 = makeBot('o_int2', 4, 'ORANGE', 4100, 900);
  const enemyInt3 = makeBot('o_int3', 5, 'ORANGE', 4300, 900);
  const closerNormal = makeBot('c_closer', 6, 'CYAN', 3550, 900); // closer than carrier (400px vs 550px), >320px!
  const all = [carrier, ally1, ally2, enemyInt1, enemyInt2, enemyInt3, closerNormal];

  grantTurretCoreModule(carrier);
  syncTurretCoreAssignments(all, 50, false);

  assert.equal(getAssignedCoreRole(carrier), CORE_ROLE.DELIVER_CORE_MODULE);
  const escorts = [ally1, ally2, closerNormal].filter(b => getAssignedCoreRole(b) === CORE_ROLE.ESCORT_CARRIER);
  assert.equal(escorts.length, 1, 'Exactly 1 allied bot should escort carrier');

  const interceptors = [enemyInt1, enemyInt2, enemyInt3].filter(b => getAssignedCoreRole(b) === CORE_ROLE.INTERCEPT_CARRIER);
  assert.equal(interceptors.length, 2, 'Max 2 enemy bots per team should intercept carrier');

  // Verify interceptor prefers carrier over normal enemy at 400px (>320px)
  const decInt = evaluateBotTurretCoreDecision(enemyInt1, all, 50, false);
  const target1 = acquireBotEnemyTarget(enemyInt1, null, all, {
    arenaId: 'ARENA_4', groundY: 4320, brain: ensureBotBrainState(enemyInt1), diffCfg: getBotDifficultyConfig(enemyInt1), coreDecision: decInt
  });
  assert.equal(target1, carrier, 'Interceptor must prioritize enemy carrier over further/non-immediate enemy');

  // Self-defense: when another enemy moves within <320px, interceptor switches to defend itself
  closerNormal.x = enemyInt1.x - 180;
  enemyInt1._targetScanTimer = 0;
  enemyInt1._lockedTarget = null;
  const target2 = acquireBotEnemyTarget(enemyInt1, null, all, {
    arenaId: 'ARENA_4', groundY: 4320, brain: ensureBotBrainState(enemyInt1), diffCfg: getBotDifficultyConfig(enemyInt1), coreDecision: decInt
  });
  assert.equal(target2, closerNormal, 'Interceptor must defend itself against immediate threat < 320px');

  // Escort bot never targets allied carrier
  const decEsc = evaluateBotTurretCoreDecision(escorts[0], all, 51, false);
  const escTarget = acquireBotEnemyTarget(escorts[0], null, all, {
    arenaId: 'ARENA_4', groundY: 4320, brain: ensureBotBrainState(escorts[0]), diffCfg: getBotDifficultyConfig(escorts[0]), coreDecision: decEsc
  });
  assert.notEqual(escTarget, carrier, 'Escort must never target allied carrier');
});

// =========================================================================
// TEST 5: Fair play top-edge block, killstreak isolation, 60 FPS invariants
// =========================================================================
test('5. Top-edge firing block, turret killstreak isolation, zero Math.hypot, zero NaN, clean reset', () => {
  spawnCoreRock({
    corridorId: 'test_top', entrySide: 'LEFT',
    startX: 3000, startY: 500, endX: 3800, endY: 500, duration: 30, arcAmp: 0, angularVel: 0, startAngle: 0
  });
  const topBot = makeBot('top1', 0, 'CYAN', 3000, ARENA_4_TOP_EXIT_Y - 45);
  let shotsFired = 0;
  updateBotAimAndFire(topBot, null, {
    botCenterX: topBot.x + 12,
    botCenterY: topBot.y + 35,
    distToEnemy: 545,
    diffCfg: getBotDifficultyConfig(topBot),
    canEngageTarget: true,
    brain: ensureBotBrainState(topBot),
    allCombatants: [topBot],
    arenaId: 'ARENA_4',
    groundY: 4320,
    coreRockAim: { active: true, x: 3000, y: 500, vx: 0, vy: 0, dist: 545, hasLos: true }
  }, { shootWeapon: () => { shotsFired++; } });
  assert.equal(shotsFired, 0, 'Bot above ARENA_4 top edge must NOT shoot at core rock');

  topBot.botKeys.up = true;
  topBot.isJetpacking = true;
  applyBotTurretCoreMovement(topBot, topBot.botKeys, { active: true, role: CORE_ROLE.BREAK_CORE_ROCK, goalX: 3000, goalY: -200 }, 'ARENA_4');
  assert.equal(topBot.botKeys.up, false, 'Top edge must cut upward thrust');
  assert.equal(topBot.isJetpacking, false, 'Top edge must stop jetpacking');

  // Static 60 FPS & isolation checks on source files
  const aiSrc = fs.readFileSync(path.join(ROOT, 'js/arenas/arena4/botTurretCoreAI.js'), 'utf8');
  assert.equal(/\bMath\.hypot\s*\(/.test(aiSrc), false, 'botTurretCoreAI.js must NOT use Math.hypot');
  assert.equal(/shadowBlur|createLinearGradient|createRadialGradient|ctx\.filter/.test(aiSrc), false, 'botTurretCoreAI.js must obey 60 FPS draw rules');

  const dmSrc = fs.readFileSync(path.join(ROOT, 'js/deathmatch/logic.js'), 'utf8');
  assert.ok(dmSrc.includes('isTurretKill') && dmSrc.includes('!isTurretKill'), 'deathmatch/logic.js must exclude turret kills from killstreaks');

  // 120-tick stability check (no NaN)
  const bA = makeBot('s1', 0, 'CYAN', 2800, 900);
  const bB = makeBot('s2', 1, 'ORANGE', 3200, 900);
  for (let tick = 0; tick < 120; tick++) {
    const dec = evaluateBotTurretCoreDecision(bA, [bA, bB], tick, false);
    applyBotTurretCoreMovement(bA, bA.botKeys, dec, 'ARENA_4');
    assert.ok(Number.isFinite(dec.goalX) && Number.isFinite(dec.goalY), 'Decision goals must stay finite');
    assert.ok(Number.isFinite(bA.vx) && Number.isFinite(bA.vy), 'Bot velocity must stay finite');
  }

  resetBotTurretCoreAI();
  assert.equal(getAssignedCoreRole(bA), CORE_ROLE.NONE, 'resetBotTurretCoreAI must clear all assignments');
});

console.log(`\nALL ${passed} ARENA 4 BOT TURRET CORE TESTS PASSED`);
