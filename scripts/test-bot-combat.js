// =========================================================================
// SCRIPTS/TEST-BOT-COMBAT.JS
// Testy jednostkowe i regresyjne Etapu 3 przebudowy AI botow:
// 1. Uczciwy loadout (brak magicznej podmiany broni, backup na pustym magu,
//    cooldown zmiany broni, aktualizacja slotu przy podniesieniu broni).
// 2. Balistyczny lead (predkosc pocisku + opad grawitacyjny), plynny obrot
//    katowy (maxTurnRadPerFrame), czas reakcji i skalowanie trudnosci.
// 3. Percepcja LOS (brak radaru przez sciany), zamrozone LKP z wektorem
//    ucieczki, bodzce sluchu/obrazen i zasieg walki niezalezny od kamery.
// 4. Bezpieczne i taktyczne uzycie granatu / Molotowa / RPG-7 (ochrona
//    toru, dystansu min., sojusznikow oraz lob na swieze LKP za oslona).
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
const { switchArena } = await import('../js/obstacles.js');
const { deathmatchState, DEATHMATCH_PHASES, setDeathmatchMode, DEATHMATCH_MODES } = await import('../js/deathmatch/state.js');
const { camera } = await import('../js/camera.js');
const { ARENA_1_MOUNTAINS, ARENA_1_COVERS } = await import('../js/arenas/arena1/layout.js');
const { resetHazardsState } = await import('../js/hazards/state.js');
const { activeProjectiles } = await import('../js/projectiles/state.js');
const { WEAPONS, bullets, getWeaponAmmo } = await import('../js/weapons/transform.js');
const { player } = await import('../js/player.js');
const { ensureBotBrainState } = await import('../js/botSensors.js');
const {
  initBotFairLoadout,
  registerBotPickedUpWeapon,
  selectBotFairWeapon,
  computeBallisticLeadPoint,
  stepBotAngularAim,
  isTargetWithinEngagementRange,
  detectCombatAudioStimulus,
  isFriendlyInBlastRadius,
  evaluateExplosiveShotSafety,
  tryBotGrenadeThrow
} = await import('../js/botCombat.js');
const {
  BOT_DIFFICULTY_CONFIG,
  acquireBotEnemyTarget,
  updateBotAwarenessAndReaction,
  updateBotAimAndFire
} = await import('../js/botTargeting.js');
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
  c.currentGroundY = y + (c.h || 70);
  c.currentPlatform = null;
  c.isJumping = false;
  c.isJetpacking = false;
  c.isRolling = false;
  c.isCrouching = false;
  c.isReloading = false;
  c.isTurboFlying = false;
  c.turboFlightHold = false;
  c.muzzleFlashTimer = 0;
  c.isShooting = false;
  c.weaponKickback = 0;
  c.shootPoseTimer = 0;
  c.shootCooldown = 0;
  c.grenadeCooldown = 0;
  c.decisionTimer = 0;
  c.throwAnim = null;
  c.jetFuel = 144;
  c.jetMax = 144;
  c.staggerTimer = 0;
  c.staggerRecoveryTimer = 0;
  c.lastAttacker = null;
  c._lockedTarget = null;
  c._targetScanTimer = 0;
  c.aimErrorAngle = 0;
  c.aimX = x + (c.w || 24) * 0.5 + facing * 160;
  c.aimY = y + 20;
  c.ammo = {};
  c._brain = null;
  return ensureBotBrainState(c);
}

function normAngleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

async function run() {
  switchArena('ARENA_1', player);
  deathmatchState.active = true;
  deathmatchState.matchPhase = DEATHMATCH_PHASES.ACTIVE;
  deathmatchState.countdownTimer = 0;
  setDeathmatchMode(DEATHMATCH_MODES.TDM);
  resetHazardsState();
  activeProjectiles.length = 0;
  bullets.length = 0;
  camera.x = 0;
  camera.y = 0;
  camera.zoom = 1;
  camera.viewWidth = 1280;
  camera.viewHeight = 720;

  console.log('--- TEST 1: Uczciwy loadout (zero magicznej podmiany, backup, cooldown, pickup) ---');
  {
    setBotDifficulty('medium');
    const b = createBotInstance(0, true);
    applyBotClassAndConfig(b, 'BREACHER', 'ORANGE');
    const br = resetActor(b, 1050, 1800, 'ORANGE', 1);
    initBotFairLoadout(b, 'BREACHER');
    br.loadout = ['SHOTGUN', 'GLOCK', 'KNIFE'];
    br.activeLoadoutIndex = 0;
    br.lastObservedWeaponId = 'SHOTGUN';
    b.loadout.pocket1.slots = ['SHOTGUN', 'GLOCK', 'KNIFE'];
    b.currentWeapon = WEAPONS.SHOTGUN;

    const shotAmmo = getWeaponAmmo(b, WEAPONS.SHOTGUN);
    shotAmmo.currentAmmo = 8;
    shotAmmo.reserveAmmo = 32;
    const glockAmmo = getWeaponAmmo(b, WEAPONS.GLOCK);
    glockAmmo.currentAmmo = 17;
    glockAmmo.reserveAmmo = 68;

    for (const d of [50, 250, 650]) {
      br.weaponSwitchCooldown = 0;
      selectBotFairWeapon(b, d, { hasLos: true, diffCfg: BOT_DIFFICULTY_CONFIG.medium, brain: br });
      assert.ok(
        br.loadout.includes(b.currentWeapon.id),
        `Bot na dystansie ${d} px nie moze wyczarowac broni spoza loadoutu (got ${b.currentWeapon.id})`
      );
      assert.notStrictEqual(b.currentWeapon.id, 'SNIPER', 'Breacher bez SNIPER nie moze go zmaterializowac');
      assert.notStrictEqual(b.currentWeapon.id, 'AK47', 'Breacher bez AK47 nie moze go zmaterializowac');
    }

    // Pusty magazynek broni glownej pod bliskim ostrzalem -> przelacza na posiadanego GLOCKA i ustawia cooldown
    b.currentWeapon = WEAPONS.AK47;
    br.loadout = ['AK47', 'GLOCK', 'KNIFE'];
    b.loadout.pocket1.slots = ['AK47', 'GLOCK', 'KNIFE'];
    br.activeLoadoutIndex = 0;
    br.lastObservedWeaponId = 'AK47';
    br.weaponSwitchCooldown = 0;
    const akAmmo = getWeaponAmmo(b, WEAPONS.AK47);
    akAmmo.currentAmmo = 0;
    akAmmo.reserveAmmo = 60;
    glockAmmo.currentAmmo = 17;
    b.isReloading = false;

    selectBotFairWeapon(b, 200, { hasLos: true, diffCfg: BOT_DIFFICULTY_CONFIG.medium, brain: br });
    assert.strictEqual(b.currentWeapon.id, 'GLOCK', 'Pusty magazynek AK47 pod bliskim ostrzalem musi przelaczyc na posiadanego GLOCKA');
    assert.ok(br.weaponSwitchCooldown > 0, 'Po zmianie broni musi zostac nalozony weaponSwitchCooldown');

    // Respektowanie cooldownu (nie przeskakuje od razu z powrotem mimo pelnego AK47)
    akAmmo.currentAmmo = 30;
    selectBotFairWeapon(b, 500, { hasLos: true, diffCfg: BOT_DIFFICULTY_CONFIG.medium, brain: br });
    assert.strictEqual(b.currentWeapon.id, 'GLOCK', 'Podczas aktywnego cooldownu bot nie moze przeskoczyc z powrotem');

    // Po wygasnieciu cooldownu bot moze wrocic do posiadanego AK47 na dalekim dystansie
    br.weaponSwitchCooldown = 0;
    selectBotFairWeapon(b, 500, { hasLos: true, diffCfg: BOT_DIFFICULTY_CONFIG.medium, brain: br });
    assert.strictEqual(b.currentWeapon.id, 'AK47', 'Po wygasnieciu cooldownu bot wraca do bardziej pasujacego posiadanego AK47');

    // Realny pickup aktualizuje posiadany slot i respektuje cooldown
    const picked = registerBotPickedUpWeapon(b, 'SNIPER', br);
    assert.strictEqual(picked, true);
    assert.strictEqual(b.currentWeapon.id, 'SNIPER');
    assert.ok(br.loadout.includes('SNIPER'), 'Podniesiona bron musi trafic do brain.loadout');
    assert.ok(br.loadout.includes('GLOCK'), 'Podniesienie broni glownej nie moze usunac pistoletu');
  }

  console.log('--- TEST 2: Balistyczny lead, kompensacja grawitacji, limit obrotu i czas reakcji ---');
  {
    const shooter = createBotInstance(0, true);
    resetActor(shooter, 1000, 1800, 'ORANGE', 1);
    const target = createBotInstance(1, true);
    resetActor(target, 1360, 1800, 'CYAN', -1); // 360 px dalej
    target.vx = 6;
    target.vy = 0;
    target.onGround = false;

    shooter.currentWeapon = WEAPONS.SNIPER;
    const leadSniper = { ...computeBallisticLeadPoint(shooter, target, 360, BOT_DIFFICULTY_CONFIG.hard, 'ARENA_1', 3960) };
    shooter.currentWeapon = WEAPONS.RPG7;
    const leadRpg = { ...computeBallisticLeadPoint(shooter, target, 360, BOT_DIFFICULTY_CONFIG.hard, 'ARENA_1', 3960) };
    shooter.currentWeapon = WEAPONS.FLAMETHROWER;
    const leadFlame = { ...computeBallisticLeadPoint(shooter, target, 360, BOT_DIFFICULTY_CONFIG.hard, 'ARENA_1', 3960) };

    const sniperDx = leadSniper.x - (target.x + 12);
    const rpgDx = leadRpg.x - (target.x + 12);
    assert.ok(
      rpgDx > sniperDx * 2.0,
      `Wolna rakieta RPG-7 (offset=${rpgDx.toFixed(1)}) musi miec wyraznie wiekszy lead niz SNIPER (${sniperDx.toFixed(1)})`
    );
    assert.ok(
      leadFlame.y < leadSniper.y,
      `Bron z duzym opadem grawitacyjnym (FLAMETHROWER y=${leadFlame.y.toFixed(1)}) musi celowac wyzej niz SNIPER (${leadSniper.y.toFixed(1)})`
    );

    // Skalowanie trudnosci
    const e = BOT_DIFFICULTY_CONFIG.easy;
    const m = BOT_DIFFICULTY_CONFIG.medium;
    const h = BOT_DIFFICULTY_CONFIG.hard;
    assert.ok(e.maxTurnRadPerFrame < m.maxTurnRadPerFrame && m.maxTurnRadPerFrame < h.maxTurnRadPerFrame, 'maxTurnRadPerFrame musi rosnac z poziomem trudnosci');
    assert.ok(e.targetAcquireFrames > m.targetAcquireFrames && m.targetAcquireFrames > h.targetAcquireFrames, 'targetAcquireFrames musi malec z poziomem trudnosci');
    assert.ok(e.leadPrediction < m.leadPrediction && m.leadPrediction < h.leadPrediction, 'leadPrediction musi rosnac z poziomem trudnosci');

    // Nagly cel 180 deg za plecami: zero przeskoku w 1 klatce + szacunek czasu reakcji
    const turnBot = createBotInstance(2, true);
    const brTurn = resetActor(turnBot, 1200, 1800, 'ORANGE', 1); // patrzy w prawo (0 rad)
    brTurn.aimAngle = 0;
    brTurn.aimInitialized = true;
    brTurn.hasLos = true;
    turnBot.currentWeapon = WEAPONS.AK47;

    const backEnemy = createBotInstance(3, true);
    resetActor(backEnemy, 960, 1800, 'CYAN', 1); // 180 deg za plecami (-X)

    const stepped = stepBotAngularAim(turnBot, Math.PI, h, brTurn, turnBot.x + 12, turnBot.y + 35);
    assert.ok(normAngleDiff(stepped, 0) <= h.maxTurnRadPerFrame + 1e-4, 'stepBotAngularAim musi ograniczac obrot do maxTurnRadPerFrame');

    brTurn.aimAngle = 0;
    brTurn.aimInitialized = true;
    let shotCount = 0;
    updateBotAwarenessAndReaction(turnBot, backEnemy, brTurn, h);
    assert.ok(brTurn.targetAcquireTimer > 0 && brTurn.reactionTimer > 0, 'Nowy cel musi wlaczyc timer czasu reakcji');

    updateBotAimAndFire(
      turnBot,
      backEnemy,
      { botCenterX: turnBot.x + 12, botCenterY: turnBot.y + 35, distToEnemy: 240, diffCfg: h, canEngageTarget: true, brain: brTurn, allCombatants: [turnBot, backEnemy], arenaId: 'ARENA_1', groundY: 3960 },
      { shootWeapon: () => { shotCount++; } }
    );
    const turnedAfter1 = normAngleDiff(brTurn.aimAngle, 0);
    assert.ok(turnedAfter1 <= h.maxTurnRadPerFrame + 1e-4, `Obrot w 1 klatce (${turnedAfter1.toFixed(3)} rad) nie moze przekroczyc maxTurnRadPerFrame (${h.maxTurnRadPerFrame})`);
    assert.strictEqual(shotCount, 0, 'Bot nie moze strzelac w 1. klatce po naglym pojawieniu sie celu za plecami');

    // Po odczekaniu czasu reakcji i wyrownaniu celownika bot otwiera ogien
    for (let f = 0; f < 45; f++) {
      if (turnBot.shootHesitationTimer > 0) turnBot.shootHesitationTimer--;
      updateBotAwarenessAndReaction(turnBot, backEnemy, brTurn, h);
      updateBotAimAndFire(
        turnBot,
        backEnemy,
        { botCenterX: turnBot.x + 12, botCenterY: turnBot.y + 35, distToEnemy: 240, diffCfg: h, canEngageTarget: true, brain: brTurn, allCombatants: [turnBot, backEnemy], arenaId: 'ARENA_1', groundY: 3960 },
        { shootWeapon: () => { shotCount++; } }
      );
      if (shotCount > 0) break;
    }
    assert.ok(shotCount > 0, 'Po czasie reakcji i wyrownaniu celownika bot musi oddac strzal');
  }

  console.log('--- TEST 3: Brak radaru przez sciany, zamrozone LKP, sluch/obrazenia i walka poza kamera ---');
  {
    const mtn = ARENA_1_MOUNTAINS.find((m) => m.id === 'a1_west_bastion');
    assert.ok(mtn, 'Musi istniec a1_west_bastion');
    const rockY = 1800; // sciana boczna a1_west_bastion przy minX=-18 ma zakres y=1732..1892

    const bot = createBotInstance(0, true);
    const br = resetActor(bot, mtn._polyBounds.minX - 60, rockY, 'ORANGE', -1);

    const hiddenNear = createBotInstance(1, true);
    resetActor(hiddenNear, mtn._polyBounds.minX + 80, rockY, 'CYAN', -1); // 140 px, za lita skala

    const visibleFar = createBotInstance(2, true);
    resetActor(visibleFar, mtn._polyBounds.minX - 410, rockY, 'CYAN', 1); // 350 px, czysty LOS

    const picked = acquireBotEnemyTarget(bot, null, [bot, hiddenNear, visibleFar], {
      arenaId: 'ARENA_1', groundY: 3960, brain: br, diffCfg: BOT_DIFFICULTY_CONFIG.medium
    });
    assert.strictEqual(picked, visibleFar, 'Bot musi wybrac widocznego wroga z LOS (350 px) zamiast blizszego za lita skala (140 px)');
    assert.strictEqual(br.hasLos, true);

    // Zamrozone LKP: po utracie wzroku przesuniecie cichego wroga za sciana NIE aktualizuje lastKnownX/Y
    const hunter = createBotInstance(3, true);
    const brHunt = resetActor(hunter, mtn._polyBounds.minX - 60, rockY, 'ORANGE', 1);
    const fugitive = createBotInstance(4, true);
    resetActor(fugitive, mtn._polyBounds.minX - 180, rockY, 'CYAN', 1);
    brHunt.hasLos = true;
    updateBotAwarenessAndReaction(hunter, fugitive, brHunt, BOT_DIFFICULTY_CONFIG.medium);
    const frozenX = brHunt.lastKnownX;
    const frozenY = brHunt.lastKnownY;

    brHunt.hasLos = false;
    fugitive.x = mtn._polyBounds.minX + 320;
    fugitive.y = rockY + 40;
    fugitive.muzzleFlashTimer = 0;
    fugitive.isShooting = false;
    for (let f = 0; f < 10; f++) {
      updateBotAwarenessAndReaction(hunter, fugitive, brHunt, BOT_DIFFICULTY_CONFIG.medium);
    }
    assert.strictEqual(brHunt.lastKnownX, frozenX, 'LKP X nie moze sledzic cichego wroga przez lita sciane');
    assert.strictEqual(brHunt.lastKnownY, frozenY, 'LKP Y nie moze sledzic cichego wroga przez lita sciane');
    assert.ok(brHunt.lastKnownTimer > 0 && brHunt.lastKnownTimer < BOT_DIFFICULTY_CONFIG.medium.memoryFrames, 'Timer LKP musi odliczac w dol bez LOS');

    // Sluch: glosny strzal za sciana w zasiegu sluchu odswieza swiadomosc zagrozenia
    const earBot = createBotInstance(5, true);
    const brEar = resetActor(earBot, mtn._polyBounds.minX - 60, rockY, 'ORANGE', 1);
    const loudEnemy = createBotInstance(6, true);
    resetActor(loudEnemy, mtn._polyBounds.minX + 180, rockY, 'CYAN', -1); // 240 px, za skala, w zasiegu sluchu
    loudEnemy.currentWeapon = WEAPONS.AK47;
    loudEnemy.muzzleFlashTimer = 3;
    const heard = detectCombatAudioStimulus(earBot, null, [earBot, loudEnemy], brEar, false);
    assert.strictEqual(heard, true, 'detectCombatAudioStimulus musi wykryc wystrzal w zasiegu sluchu');
    const heardTarget = acquireBotEnemyTarget(earBot, null, [earBot, loudEnemy], {
      arenaId: 'ARENA_1', groundY: 3960, brain: brEar, diffCfg: BOT_DIFFICULTY_CONFIG.medium
    });
    assert.strictEqual(heardTarget, loudEnemy, 'Strzal w zasiegu sluchu musi zwrocic uwage bota nawet bez LOS');

    // Obrazenia: trafienie od wroga aktualizuje swiadomosc i LKP nawet bez LOS
    const hurtBot = createBotInstance(7, true);
    const brHurt = resetActor(hurtBot, mtn._polyBounds.minX - 60, rockY, 'ORANGE', 1);
    brHurt.prevHp = 100;
    hurtBot.hp = 74;
    hurtBot.lastAttacker = loudEnemy;
    loudEnemy.muzzleFlashTimer = 0;
    updateBotAwarenessAndReaction(hurtBot, null, brHurt, BOT_DIFFICULTY_CONFIG.medium);
    assert.strictEqual(brHurt.recentAttackerRef, loudEnemy, 'Otrzymane obrazenia musza zarejestrowac napastnika');
    assert.strictEqual(brHurt.hasValidLkp, true);
    assert.ok(brHurt.attackerAwarenessTimer > 0);

    // Brak sztucznego ucinania walki na krawedzi kamery gracza
    camera.x = 3000;
    camera.y = 0;
    const offscreenBot = createBotInstance(8, true);
    const brOff = resetActor(offscreenBot, 1000, 1800, 'ORANGE', 1);
    const offscreenHuman = createBotInstance(9, true);
    resetActor(offscreenHuman, 1280, 1800, 'CYAN', -1);
    offscreenHuman.isBot = false;
    assert.strictEqual(
      isTargetWithinEngagementRange(offscreenBot, offscreenHuman, 280, brOff),
      true,
      'Bot poza viewportem kamery gracza nadal musi walczyc w przestrzeni swiata'
    );
  }

  console.log('--- TEST 4: Bezpieczenstwo i taktyczne uzycie granatu / Molotowa / RPG-7 ---');
  {
    const cover = ARENA_1_COVERS[0];
    assert.ok(cover, 'Musi istniec przeszkoda ARENA_1_COVERS[0]');
    const throwBot = createBotInstance(0, true);
    const br = resetActor(throwBot, cover.x - 45, cover.y + 4, 'ORANGE', 1);
    throwBot.decisionTimer = 0;
    throwBot.grenadeCooldown = 0;
    br.hasLos = true;

    // 4A. Sciana / glaz bezposrednio przed botem blokuje granat i RPG-7
    assert.strictEqual(
      evaluateExplosiveShotSafety(throwBot, cover.x + 280, cover.y + 20, { weaponType: 'GRENADE', arenaId: 'ARENA_1', groundY: 3960, brain: br }).safe,
      false,
      'Glaz bezposrednio przed botem musi zablokowac rzut granatem'
    );
    assert.strictEqual(
      evaluateExplosiveShotSafety(throwBot, cover.x + 280, cover.y + 20, { weaponType: 'RPG7', arenaId: 'ARENA_1', groundY: 3960, brain: br }).safe,
      false,
      'Glaz bezposrednio przed botem musi zablokowac wystrzal RPG-7'
    );

    // 4B. Zbyt bliski wrog (< minSafeDist) blokuje granat i RPG-7
    resetActor(throwBot, 1000, 1800, 'ORANGE', 1);
    assert.strictEqual(
      evaluateExplosiveShotSafety(throwBot, 1130, 1820, { weaponType: 'GRENADE', arenaId: 'ARENA_1', groundY: 3960 }).safe,
      false,
      'Rzut granatem na dystansie 130 px (< 175 px) musi byc zablokowany'
    );
    assert.strictEqual(
      evaluateExplosiveShotSafety(throwBot, 1150, 1820, { weaponType: 'RPG7', arenaId: 'ARENA_1', groundY: 3960 }).safe,
      false,
      'Strzal RPG-7 na dystansie 150 px (< 190 px) musi byc zablokowany'
    );

    // 4C. Sojusznik w strefie razenia blokuje granat, Molotow i RPG-7
    const ally = createBotInstance(1, true);
    resetActor(ally, 1340, 1800, 'ORANGE', -1);
    const enemy = createBotInstance(2, true);
    resetActor(enemy, 1310, 1800, 'CYAN', -1);
    const allUnits = [throwBot, ally, enemy];
    assert.strictEqual(isFriendlyInBlastRadius(throwBot, enemy.x + 12, enemy.y + 35, 145, allUnits), true, 'Sojusznik 30 px od celu blokuje granat/RPG');
    assert.strictEqual(isFriendlyInBlastRadius(throwBot, enemy.x + 12, enemy.y + 35, 140, allUnits), true, 'Sojusznik 30 px od celu blokuje Molotow');
    assert.strictEqual(
      evaluateExplosiveShotSafety(throwBot, enemy.x + 12, enemy.y + 35, { weaponType: 'MOLOTOV', arenaId: 'ARENA_1', groundY: 3960, allCombatants: allUnits }).safe,
      false,
      'Sojusznik w zasiegu Molotowa musi zablokowac rzut'
    );

    let thrownCount = 0;
    const origRand = Math.random;
    Math.random = () => 0.0;
    try {
      const brThrow = ensureBotBrainState(throwBot);
      brThrow.hasLos = true;
      const threwWithAlly = tryBotGrenadeThrow(
        throwBot,
        enemy,
        { canEngageTarget: true, distToEnemy: 310, diffCfg: BOT_DIFFICULTY_CONFIG.hard, brain: brThrow, allCombatants: allUnits, currentArenaId: 'ARENA_1', groundY: 3960 },
        { throwTacticalGrenade: () => { thrownCount++; } }
      );
      assert.strictEqual(threwWithAlly, false, 'tryBotGrenadeThrow musi wstrzymac rzut gdy przy celu stoi sojusznik');
      assert.strictEqual(thrownCount, 0);

      // 4D. Czysty lob nad oslona na swieze LKP bez sojusznikow -> DOZWOLONY
      const lobBot = createBotInstance(3, true);
      const brLob = resetActor(lobBot, 1020, 1800, 'ORANGE', 1);
      lobBot.decisionTimer = 0;
      lobBot.grenadeCooldown = 0;
      brLob.hasLos = false;
      brLob.hasValidLkp = true;
      brLob.lastKnownX = 1320;
      brLob.lastKnownY = 1835;
      brLob.lastKnownTimer = 180;
      brLob.memoryTimer = 180;

      const threwLob = tryBotGrenadeThrow(
        lobBot,
        enemy,
        { canEngageTarget: true, distToEnemy: 300, diffCfg: BOT_DIFFICULTY_CONFIG.hard, brain: brLob, allCombatants: [lobBot, enemy], currentArenaId: 'ARENA_1', groundY: 3960 },
        { throwTacticalGrenade: () => { thrownCount++; } }
      );
      assert.strictEqual(threwLob, true, 'Czysty lob na swieze LKP bez sojusznikow musi byc dozwolony');
      assert.strictEqual(thrownCount, 1);
    } finally {
      Math.random = origRand;
    }
  }

  console.log('\n[SUKCES] Wszystkie testy Etapu 3 walki AI botow (loadout, ballistic lead, LKP/LOS/sluch, bezpieczne granaty/Molotow/RPG-7) przeszly!');
}

run().catch((err) => {
  console.error('[BLAD TESTU BOT COMBAT]', err);
  process.exit(1);
});
