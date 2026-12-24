// =========================================================================
// SCRIPTS/TEST-BOT-ARENA2-NAV.JS
// Testy jednostkowe i regresyjne nawigacji botow na prawdziwej geometrii Areny 2:
// 1. Brak zamrazania w PATROL na krotkiej poziomej rurze (target = null)
// 2. Wyjscie z lewego dolnego szybu (VERTICAL_ESCAPE ponad TUNNEL_DSW_V1_LEFT)
// 3. Brak bicia glowa w spod rury pod bliskim celem (wybor otwartego konca kolanka)
// 4. Podrywanie lotu 360-deg Turbo przed wysoka pionowa rura Areny 2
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
const { switchArena, checkPlayerPlatformLanding } = await import('../js/obstacles.js');
const { deathmatchState, DEATHMATCH_PHASES, setDeathmatchMode, DEATHMATCH_MODES } = await import('../js/deathmatch/state.js');
const { camera } = await import('../js/camera.js');
const { player } = await import('../js/player.js');
const { ensureBotBrainState, evaluateBotLineOfSight } = await import('../js/botSensors.js');
const {
  evaluateTargetAboveBlocked,
  adjustTurboVectorForObstacles,
  probeTallWallAhead
} = await import('../js/botVerticalNav.js');
const { updateBotTurboFlightDecision, resetBotMobilityState } = await import('../js/botMobility.js');
const {
  createBotInstance,
  setBotDifficulty,
  applyBotClassAndConfig,
  updateBotBrain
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
  c.isCrouching = false;
  c.isTurboFlying = false;
  c.turboFlightHold = false;
  c._botTurboDirX = 0;
  c._botTurboDirY = 0;
  c.jetFuel = 144;
  c.jetMax = 144;
  c.staggerTimer = 0;
  c.staggerRecoveryTimer = 0;
  c.lastAttacker = null;
  c._lockedTarget = null;
  c.aimX = x + (c.w || 24) * 0.5 + facing * 160;
  c.aimY = y + 20;
  c._brain = null;
  resetBotMobilityState(c, ensureBotBrainState(c));
  return c;
}

async function run() {
  switchArena('ARENA_2', player);
  setDeathmatchMode(DEATHMATCH_MODES.TDM);
  deathmatchState.active = true;
  deathmatchState.matchPhase = DEATHMATCH_PHASES.ACTIVE;
  deathmatchState.countdownTimer = 0;
  camera.x = 0;
  camera.y = 0;
  camera.zoom = 1;
  camera.viewWidth = 4000;
  camera.viewHeight = 2400;

  console.log('--- TEST 1: Brak zamrazania w PATROL na krotkiej poziomej rurze Areny 2 ---');
  {
    setBotDifficulty('medium');
    const patrolBot = createBotInstance(0, true);
    applyBotClassAndConfig(patrolBot, 'STRIKER', 'ORANGE');
    // PIPE_09_H1: x=420, y=1614, w=201, h=68
    const startX = 480;
    const startY = 1614 - (patrolBot.h || 72);
    resetActor(patrolBot, startX, startY, 'ORANGE', 1);

    const deadEnemy = createBotInstance(1, true);
    resetActor(deadEnemy, 2000, 900, 'CYAN', -1);
    deadEnemy.isDead = true;

    const br = ensureBotBrainState(patrolBot);
    let maxMoved = 0;
    for (let f = 0; f < 180; f++) {
      updateBotBrain(null, deadEnemy, 2400, () => {}, patrolBot, [patrolBot]);
      checkPlayerPlatformLanding(patrolBot, 2400);
      const moved = Math.hypot(patrolBot.x - startX, patrolBot.y - startY);
      if (moved > maxMoved) maxMoved = moved;
    }

    const endDist = Math.hypot(patrolBot.x - startX, patrolBot.y - startY);
    console.log(`[TEST 1] start=(${startX},${startY}) -> end=(${Math.round(patrolBot.x)},${Math.round(patrolBot.y)}), endDist=${Math.round(endDist)}, maxMoved=${Math.round(maxMoved)}, wp=(${Math.round(br.patrolTargetX)},${Math.round(br.patrolTargetY)})`);

    assert.strictEqual(patrolBot.isDead, false, 'Bot w patrolu na krotkiej rurze nie moze zginac');
    assert.strictEqual(br.state, 'PATROL', 'Bot bez wrogow powinien byc w stanie PATROL');
    assert.strictEqual(br.patrolWaypointActive, true, 'Bot w PATROL musi miec aktywny wielopoziomowy waypoint');
    assert.ok(endDist > 140 || maxMoved > 140, `Bot w PATROL nie moze stac zamrozony (endDist=${Math.round(endDist)}, maxMoved=${Math.round(maxMoved)})`);
  }

  console.log('--- TEST 2: VERTICAL_ESCAPE z lewego dolnego szybu Areny 2 (x=0..220) ---');
  {
    setBotDifficulty('medium');
    const shaftBot = createBotInstance(0, true);
    applyBotClassAndConfig(shaftBot, 'STRIKER', 'ORANGE');
    // FLOOR: y=2327, lewa sciana swiata x=0, prawa sciana szybu TUNNEL_DSW_V1_LEFT / custom_arc_6 x=220, top=1478
    const startX = 95;
    const startY = 2327 - (shaftBot.h || 72);
    resetActor(shaftBot, startX, startY, 'ORANGE', 1);

    const wallProbe = probeTallWallAhead(shaftBot, 1, 240, 'ARENA_2');
    assert.strictEqual(wallProbe.hit, true, 'Sonda musi wykryc pionowa rure DSW-V1 na prawo od bota');
    assert.ok(wallProbe.wallHeight > 500, `Rura DSW-V1 powinna miec duza wysokosc (got ${Math.round(wallProbe.wallHeight)})`);
    assert.ok(wallProbe.wallTopY <= 1520, `wallTopY powinien siegac szczytu DSW-V1 (~1478), got ${Math.round(wallProbe.wallTopY)}`);

    const farEnemy = createBotInstance(1, true);
    resetActor(farEnemy, 1400, 1600, 'CYAN', -1);
    const br = ensureBotBrainState(shaftBot);
    br.hasValidLkp = true;
    br.lastKnownTargetRef = farEnemy;
    br.lastKnownX = 1400;
    br.lastKnownY = 1600;
    br.lastKnownTimer = 240;

    let enteredEscape = false;
    let minY = shaftBot.y;
    let maxX = shaftBot.x;
    for (let f = 0; f < 220; f++) {
      farEnemy.x = 1400;
      farEnemy.y = 1600;
      farEnemy.isDead = false;
      farEnemy.hp = 100;
      updateBotBrain(null, farEnemy, 2400, () => {}, shaftBot, [farEnemy, shaftBot]);
      checkPlayerPlatformLanding(shaftBot, 2400);
      if (br.verticalEscapeActive) enteredEscape = true;
      if (shaftBot.y < minY) minY = shaftBot.y;
      if (shaftBot.x > maxX) maxX = shaftBot.x;
    }

    console.log(`[TEST 2] start=(${startX},${startY}) -> end=(${Math.round(shaftBot.x)},${Math.round(shaftBot.y)}), minY=${Math.round(minY)}, maxX=${Math.round(maxX)}, enteredEscape=${enteredEscape}, phase=${br.verticalEscapePhase}`);

    assert.strictEqual(shaftBot.isDead, false, 'Bot uciekajacy z lewego szybu nie moze zginac');
    assert.strictEqual(enteredEscape, true, 'Bot w ciasnym lewym szybie Areny 2 musi aktywowac VERTICAL_ESCAPE');
    assert.ok(minY < startY - 500, `Bot musi wzbic sie wysoko ponad dno szybu (minY=${Math.round(minY)} vs startY=${startY})`);
    assert.ok(maxX > 250 || minY < 1460, `Bot musi opuscic szyb lub minac gorna krawedz rury (maxX=${Math.round(maxX)}, minY=${Math.round(minY)})`);
  }

  console.log('--- TEST 3: Brak walenia glowa w spod rury pod bliskim celem (wybor otwartego konca kolanka) ---');
  {
    setBotDifficulty('medium');
    const underBot = createBotInstance(0, true);
    applyBotClassAndConfig(underBot, 'STRIKER', 'ORANGE');
    // PIPE_08_H1: x=2966..3419, y=1678..1736; PIPE_08_V1: x=3480..3534, y=1773..1969 (zamyka prawa strone!)
    // PIPE_08_H3: x=2960..3320, y=2020..2076 (podloga pod lewa czescia kolanka)
    const pipeTopY = 1678;
    const startX = 3240;
    const startY = 2020 - (underBot.h || 72);
    resetActor(underBot, startX, startY, 'ORANGE', 1);

    const enemyAbove = createBotInstance(1, true);
    const enemyX = 3260;
    const enemyY = 1678 - 72;
    resetActor(enemyAbove, enemyX, enemyY, 'CYAN', -1);

    const br = ensureBotBrainState(underBot);
    const losNow = evaluateBotLineOfSight(underBot, enemyX + 12, enemyY + 28, 'ARENA_2', 2400, br);
    assert.strictEqual(losNow, false, 'traceArena1Ray musi wykryc pozioma rure PIPE_08_H1 blokujaca LOS');

    const ceilInfo = evaluateTargetAboveBlocked(underBot, enemyX + 12, enemyY, 'ARENA_2', br);
    assert.strictEqual(ceilInfo.blocked, true, 'Bot pod PIPE_08_H1 z celem nad soba musi ustawic targetAboveBlocked = true');
    assert.strictEqual(ceilInfo.rightOpen, false, 'Prawa strona kolanka (zamknieta przez PIPE_08_V1) musi byc odrzucona');
    assert.strictEqual(ceilInfo.leftOpen, true, 'Lewa strona PIPE_08_H1 powinna byc otwarta');
    assert.strictEqual(ceilInfo.chosenDir, -1, 'Bot musi wybrac otwarty lewy wylot kolanka');

    // Symuluj poscig po LKP (bot pamieta wroga nad rura)
    br.hasValidLkp = true;
    br.lastKnownTargetRef = enemyAbove;
    br.lastKnownX = enemyX + 12;
    br.lastKnownY = enemyY + 20;
    br.lastKnownTimer = 260;
    br.memoryTimer = 260;

    let minX = underBot.x;
    let minY = underBot.y;
    let maxBonks = 0;
    let bonkWhileUnderPipe = 0;
    for (let f = 0; f < 220; f++) {
      enemyAbove.x = enemyX;
      enemyAbove.y = enemyY;
      enemyAbove.vx = 0;
      enemyAbove.vy = 0;
      enemyAbove.isDead = false;
      enemyAbove.hp = 100;

      updateBotBrain(null, enemyAbove, 2400, () => {}, underBot, [enemyAbove, underBot]);
      checkPlayerPlatformLanding(underBot, 2400);

      if (underBot.x < minX) minX = underBot.x;
      if (underBot.y < minY) minY = underBot.y;
      if ((br.headBonkCount || 0) > maxBonks) maxBonks = br.headBonkCount;
      if (underBot.x > 2966 && underBot.x < 3419 && underBot.y > 1736 && underBot.y < 1765 && (underBot.vy || 0) < -1.0) {
        bonkWhileUnderPipe++;
      }
    }

    console.log(`[TEST 3] start=(${startX},${startY}) -> end=(${Math.round(underBot.x)},${Math.round(underBot.y)}), minX=${Math.round(minX)}, minY=${Math.round(minY)}, maxBonks=${maxBonks}, bonkWhileUnderPipe=${bonkWhileUnderPipe}`);

    assert.ok(maxBonks <= 1, `Bot nie moze cyklicznie walic glowa w spod rury (maxBonks=${maxBonks})`);
    assert.ok(bonkWhileUnderPipe <= 2, `Bot nie moze podlatywac w spod rury pod celem (bonkWhileUnderPipe=${bonkWhileUnderPipe})`);
    assert.ok(minX < 2966, `Bot musi wyjsc w lewo poza krawedz PIPE_08_H1 (minX=${Math.round(minX)})`);
    assert.ok(minY < pipeTopY, `Bot po wyjsciu z otwartego wylotu musi wzniesc sie ponad rure (minY=${Math.round(minY)} vs ${pipeTopY})`);
  }

  console.log('--- TEST 4: Podrywanie lotu 360-deg Turbo przed pionowa rura Areny 2 ---');
  {
    setBotDifficulty('hard');
    const turboBot = createBotInstance(0, true);
    applyBotClassAndConfig(turboBot, 'STRIKER', 'ORANGE');
    // Przed pionowa rura PIPE_05_V1: x=2203..2263, y=1397..1673 (nad nia wolne niebo)
    resetActor(turboBot, 2105, 1520, 'ORANGE', 1);
    turboBot.onGround = false;
    turboBot.isJumping = true;
    turboBot.vx = 11.5;
    turboBot.vy = 0;
    turboBot.jetFuel = 144;
    turboBot.isTurboFlying = true;
    turboBot.turboFlightHold = true;

    const br = ensureBotBrainState(turboBot);
    br.state = 'FLANK';
    br.hasLos = false;
    br.overheadBlocked = false;
    br.targetAboveBlocked = false;

    const avoid = adjustTurboVectorForObstacles(turboBot, 320, 0, 'ARENA_2', br);
    assert.strictEqual(avoid.adjusted, true, 'Sonda wyprzedzajaca musi wykryc pionowa rure PIPE_05_V1');
    assert.strictEqual(avoid.wallHit, true, 'Flaga wallHit musi byc true przed PIPE_05_V1');
    assert.ok(avoid.vecY < -80, `Wektor lotu musi zostac poderwany w gore (vecY=${Math.round(avoid.vecY)})`);

    const tKeys = { left: false, right: true, up: false, down: false, space: false };
    const active = updateBotTurboFlightDecision(turboBot, null, tKeys, {
      brain: br,
      currentArenaId: 'ARENA_2',
      botCenterX: turboBot.x + (turboBot.w || 24) * 0.5,
      botCenterY: turboBot.y + (turboBot.h || 70) * 0.5,
      feetY: turboBot.y + (turboBot.h || 70),
      targetX: 2800,
      targetY: 1520,
      safeUnderFeet: 2327
    });

    console.log(`[TEST 4] active=${active}, turboDir=(${turboBot._botTurboDirX.toFixed(2)}, ${turboBot._botTurboDirY.toFixed(2)}), wallTopY=${Math.round(avoid.wallTopY)}`);

    assert.strictEqual(active, true, 'Lot 360-deg Turbo powinien pozostac aktywny przy podrywaniu nad rura');
    assert.ok(turboBot._botTurboDirY < -0.35, `Bot w Turbo musi poderwac nos w gore przed rura (_botTurboDirY=${turboBot._botTurboDirY.toFixed(2)})`);
  }

  console.log('--- TEST 5: Nawis grubej rury przy lewej granicy swiata Areny 2 ---');
  {
    setBotDifficulty('medium');
    // 5A: Bot + sojusznik na PIPE_02_H1 (x=140..720, y=1093) pod DW-H1 (x=220..960, y=673..880), wrog na gorze DW-H1
    const edgeBot = createBotInstance(0, true);
    applyBotClassAndConfig(edgeBot, 'STRIKER', 'ORANGE');
    const startX = 235;
    const startY = 1093 - (edgeBot.h || 72);
    resetActor(edgeBot, startX, startY, 'ORANGE', -1);

    const allyBot = createBotInstance(2, true);
    applyBotClassAndConfig(allyBot, 'STRIKER', 'ORANGE');
    resetActor(allyBot, 275, startY, 'ORANGE', -1);

    const enemyTop = createBotInstance(1, true);
    resetActor(enemyTop, 310, 673 - (enemyTop.h || 72), 'CYAN', -1);

    const br = ensureBotBrainState(edgeBot);
    const ceilInfo = evaluateTargetAboveBlocked(edgeBot, enemyTop.x + 12, enemyTop.y, 'ARENA_2', br);
    console.log(`[TEST 5A geom] blocked=${ceilInfo.blocked}, leftOpen=${ceilInfo.leftOpen}, rightOpen=${ceilInfo.rightOpen}, chosenDir=${ceilInfo.chosenDir}, chosenExitX=${Math.round(ceilInfo.chosenExitX)}, isBorderShaft=${ceilInfo.isBorderShaft}`);
    assert.strictEqual(ceilInfo.blocked, true, 'Bot pod DW-H1 musi wykryc targetAboveBlocked');
    assert.strictEqual(ceilInfo.leftOpen, true, 'Lewa szczelina x=0..220 przy DW-H1 musi byc uznana za otwarta');
    assert.strictEqual(ceilInfo.rightOpen, false, 'Prawa strona DW-H1 (zamknieta kolankiem) musi byc odrzucona');
    assert.strictEqual(ceilInfo.chosenDir, -1, 'Bot musi wybrac lewy komin x=0..220');
    assert.ok(ceilInfo.chosenExitX > 18 && ceilInfo.chosenExitX < 220, `chosenExitX musi lezec w szczelinie (got ${ceilInfo.chosenExitX})`);

    br.hasValidLkp = true;
    br.lastKnownTargetRef = enemyTop;
    br.lastKnownX = enemyTop.x + 12;
    br.lastKnownY = enemyTop.y + 20;
    br.lastKnownTimer = 260;
    br.memoryTimer = 260;

    let minY = edgeBot.y;
    let lastDir = 0;
    let oscillationFlips = 0;
    for (let f = 0; f < 240; f++) {
      enemyTop.x = 310;
      enemyTop.y = 673 - (enemyTop.h || 72);
      enemyTop.vx = 0;
      enemyTop.vy = 0;
      enemyTop.isDead = false;
      enemyTop.hp = 100;

      updateBotBrain(null, enemyTop, 2400, () => {}, edgeBot, [enemyTop, edgeBot, allyBot]);
      checkPlayerPlatformLanding(edgeBot, 2400);
      if (edgeBot.y < minY) minY = edgeBot.y;
      if (edgeBot.x < 240 && edgeBot.y > 880) {
        const curDir = edgeBot.botKeys.left ? -1 : (edgeBot.botKeys.right ? 1 : 0);
        if (curDir !== 0 && lastDir !== 0 && curDir !== lastDir) oscillationFlips++;
        if (curDir !== 0) lastDir = curDir;
      }
    }
    console.log(`[TEST 5A sim] end=(${Math.round(edgeBot.x)},${Math.round(edgeBot.y)}), minY=${Math.round(minY)}, oscillationFlips=${oscillationFlips}`);
    assert.strictEqual(edgeBot.isDead, false, 'Bot pod nawisem przy krawedzi nie moze zginac');
    assert.ok(minY < 680, `Bot powinien wyleciec przez lewa szczeline ponad DW-H1 (minY=${Math.round(minY)})`);
    assert.ok(oscillationFlips <= 4, `Bot nie moze oscylowac lewo-prawo w lewej kieszonce (oscillationFlips=${oscillationFlips})`);

    // 5B: PIPE_01_H1 (x=0..605, y=241..296, gapWidth=0 przy lewej granicy) -> lewa strona musi byc odrzucona
    const flushBot = createBotInstance(3, true);
    applyBotClassAndConfig(flushBot, 'STRIKER', 'ORANGE');
    resetActor(flushBot, 140, 500, 'ORANGE', -1);
    const brFlush = ensureBotBrainState(flushBot);
    const flushCeil = evaluateTargetAboveBlocked(flushBot, 220, 169, 'ARENA_2', brFlush);
    console.log(`[TEST 5B geom] blocked=${flushCeil.blocked}, leftOpen=${flushCeil.leftOpen}, rightOpen=${flushCeil.rightOpen}, chosenDir=${flushCeil.chosenDir}, chosenExitX=${Math.round(flushCeil.chosenExitX)}`);
    assert.strictEqual(flushCeil.blocked, true, 'Bot pod PIPE_01_H1 musi wykryc targetAboveBlocked');
    assert.strictEqual(flushCeil.leftOpen, false, 'Zerowa szczelina przy x=0 pod PIPE_01_H1 musi byc odrzucona');
    assert.strictEqual(flushCeil.rightOpen, true, 'Prawa strona PIPE_01_H1 powinna byc otwarta');
    assert.strictEqual(flushCeil.chosenDir, 1, 'Bot musi zdecydowanie wyjsc w prawo pod PIPE_01_H1');
  }

  console.log('\n[SUKCES] Wszystkie testy nawigacji botow na Arenie 2 przeszly!');
}

run().catch((err) => {
  console.error('[BLAD TESTU BOT ARENA2 NAV]', err);
  process.exit(1);
});
