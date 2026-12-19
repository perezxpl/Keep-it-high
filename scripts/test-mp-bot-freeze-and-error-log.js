// =========================================================================
// SCRIPTS/TEST-MP-BOT-FREEZE-AND-ERROR-LOG.JS
// Test regresyjny v9M:
// 1. Brak bledu TDZ ReferenceError (targetX) w updateBotBrain przy
//    verticalFlankMode === 'DROP_DOWN' i martwym/brakujacym targetEnemy.
// 2. Poprawne dzialanie rejestratora bledow DEV (bufor max 25, deduplikacja,
//    licznik na przycisku KOPIUJ BLEDY (N), raport i czyszczenie).
// 3. Izolacja pojedynczego wyjatku bota w main.js oraz rejestracja w sieci.
// =========================================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';

function makeMockElement(id = '') {
  return {
    id,
    tagName: 'BUTTON',
    style: {},
    dataset: {},
    textContent: '',
    value: '',
    setAttribute: () => {},
    focus: () => {},
    select: () => {},
    appendChild: () => {},
    addEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    getContext: () => null,
    classList: { add: () => {}, remove: () => {}, toggle: () => false, contains: () => false }
  };
}

function setupEnv() {
  const store = new Map();
  const elements = new Map();
  const copyBtn = makeMockElement('dev-error-copy-btn');
  elements.set('dev-error-copy-btn', copyBtn);
  const listeners = new Map();

  globalThis.window = globalThis;
  globalThis.innerWidth = 1280;
  globalThis.innerHeight = 720;
  globalThis.devicePixelRatio = 1;
  globalThis.location = { search: '', hostname: 'localhost', pathname: '/' };
  globalThis.addEventListener = (type, fn) => {
    if (!listeners.has(type)) listeners.set(type, []);
    listeners.get(type).push(fn);
  };
  globalThis.removeEventListener = () => {};
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  globalThis.sessionStorage = globalThis.localStorage;
  globalThis.document = {
    body: { appendChild: () => {}, removeChild: () => {} },
    head: { appendChild: () => {} },
    getElementById: (id) => elements.get(id) || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: (tag) => makeMockElement(tag),
    execCommand: () => true,
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  globalThis.Image = class { constructor() { this.onload = null; this.onerror = null; } };
  globalThis.performance = globalThis.performance || { now: () => Date.now() };
  return { copyBtn, listeners };
}

async function run() {
  const { copyBtn, listeners } = setupEnv();

  // 1. Statyczna asercja kolejnosci deklaracji w js/bot.js (ochrona przed nawrotem TDZ)
  const botSrc = fs.readFileSync('js/bot.js', 'utf8');
  const idxDecl = botSrc.indexOf('let targetX = typeof botTarget.lastTargetX');
  const idxUse = botSrc.indexOf('const isDroppingDown = !!(');
  assert.ok(idxDecl > 0, 'Nie znaleziono deklaracji targetX w js/bot.js');
  assert.ok(idxUse > 0, 'Nie znaleziono isDroppingDown w js/bot.js');
  assert.ok(idxDecl < idxUse, 'targetX musi byc zadeklarowany PRZED isDroppingDown (TDZ bug)');

  // 2. Test wykonawczy updateBotBrain w warunkach wywolujacych dawny crash (DROP_DOWN + martwy/null cel)
  await import('../js/config.js');
  await import('../js/world.js');
  const obsMod = await import('../js/obstacles.js');
  const botMod = await import('../js/bot.js');
  const playerMod = await import('../js/player.js');
  const dmMod = await import('../js/deathmatch/index.js');

  globalThis.activeArenaId = 'ARENA_5';
  const attackerBot = botMod.createBotInstance(0, true);
  obsMod.switchArena('ARENA_5', playerMod.player, [attackerBot]);
  attackerBot.x = 600;
  attackerBot.y = 700;
  attackerBot.onGround = false;
  attackerBot.isJumping = true;
  attackerBot.vx = 2.5;
  attackerBot.vy = -1.0;
  attackerBot.jetFuel = 80;
  attackerBot.jetMax = 100;
  attackerBot.team = 'CYAN';
  attackerBot.lastTargetX = 640;

  // Wymuszamy dokladny stan sprzed crashu: DROP_DOWN + brak zywego przeciwnika
  const deadEnemy = botMod.createBotInstance(1, true);
  deadEnemy.team = 'ORANGE';
  deadEnemy.x = 620;
  deadEnemy.y = 950;
  deadEnemy.hp = 0;
  deadEnemy.isDead = true;

  const deadHuman = playerMod.player;
  deadHuman.team = 'ORANGE';
  deadHuman.hp = 0;
  deadHuman.isDead = true;

  attackerBot._aiBrain = {
    ...(attackerBot._aiBrain || {}),
    verticalFlankMode: 'DROP_DOWN',
    verticalFlankOriginY: 600,
    verticalFlankLockTimer: 40,
    gapCrossTimer: 0,
    hasLos: false,
    rescueActive: false,
    tickCounter: 20,
    memoryTimer: 0,
    state: 'FLANK',
    lastEnemy: deadEnemy
  };

  dmMod.deathmatchState.active = true;
  dmMod.deathmatchState.matchPhase = 'ACTIVE';

  assert.doesNotThrow(() => {
    botMod.updateBotBrain(null, deadHuman, 1200, () => {}, attackerBot, [deadHuman, attackerBot, deadEnemy]);
  }, 'updateBotBrain nie moze rzucac ReferenceError dla DROP_DOWN + dead enemy');

  // Rowniez przypadek bez zadnych przeciwnikow (targetEnemy === null)
  attackerBot._aiBrain.verticalFlankMode = 'DROP_DOWN';
  attackerBot._aiBrain.gapCrossTimer = 0;
  attackerBot._aiBrain.lastEnemy = null;
  assert.doesNotThrow(() => {
    botMod.updateBotBrain(null, null, 1200, () => {}, attackerBot, [attackerBot]);
  }, 'updateBotBrain nie moze rzucac ReferenceError dla DROP_DOWN + targetEnemy === null');

  // 3. Test rejestratora bledow DEV (js/dev/errorLog.js)
  const errLog = await import('../js/dev/errorLog.js');
  errLog.initDevErrorLog();
  errLog.registerDevErrorCopyButton(copyBtn);
  errLog.clearDevErrorLog();

  assert.equal(copyBtn.textContent, 'KOPIUJ B\u0141\u0118DY (0)');
  assert.equal(errLog.errorLogState.entries.length, 0);

  // Deduplikacja powtarzajacego sie bledu (nie wypycha starszych bledow z bufora)
  errLog.recordDevError('BOT_AI', new ReferenceError('first root cause'));
  errLog.recordDevError('BOT_AI', new ReferenceError('first root cause'));
  errLog.recordDevError('BOT_AI', new ReferenceError('first root cause'));
  assert.equal(errLog.errorLogState.totalCount, 3);
  assert.equal(errLog.errorLogState.entries.length, 1);
  assert.equal(errLog.errorLogState.entries[0].count, 3);
  assert.equal(copyBtn.textContent, 'KOPIUJ B\u0141\u0118DY (3)');

  // Przepelnienie bufora piercieniowego powyzej MAX_ERROR_LOG_ENTRIES (25)
  for (let i = 0; i < 30; i++) {
    errLog.recordDevError('NET_QUEUE', `Synthetic error #${i}`);
  }
  assert.equal(errLog.errorLogState.entries.length, errLog.MAX_ERROR_LOG_ENTRIES);
  assert.equal(errLog.errorLogState.totalCount, 33);
  assert.equal(copyBtn.textContent, 'KOPIUJ B\u0141\u0118DY (33)');

  const report = errLog.getDevErrorReport();
  assert.ok(report.includes('MAD OPS DEV ERROR LOG'));
  assert.ok(report.includes('Synthetic error #29'));
  assert.ok(!report.includes('Synthetic error #0'), 'Najstarsze wpisy powinny zostac usuniete z bufora 25');

  // Sprawdzenie nasluchu window error / unhandledrejection
  const errorListeners = listeners.get('error') || [];
  const rejListeners = listeners.get('unhandledrejection') || [];
  assert.ok(errorListeners.length >= 1, 'Brak nasluchu window error');
  assert.ok(rejListeners.length >= 1, 'Brak nasluchu unhandledrejection');
  errorListeners[0]({ message: 'window boom', filename: 'test.js', lineno: 10, colno: 5 });
  rejListeners[0]({ reason: new Error('promise boom') });
  assert.equal(errLog.errorLogState.totalCount, 35);

  errLog.clearDevErrorLog();
  assert.equal(copyBtn.textContent, 'KOPIUJ B\u0141\u0118DY (0)');
  assert.equal(errLog.errorLogState.entries.length, 0);

  // 4. Sprawdzenie podpiecia w js/main.js i js/dev/devPanel.js i js/networkQueue.js
  const mainSrc = fs.readFileSync('js/main.js', 'utf8');
  assert.ok(mainSrc.includes("recordDevError('BOT_AI'"), 'Brak izolacji i logowania BOT_AI w js/main.js');
  assert.ok(mainSrc.includes("recordDevError('LOOP_UPDATE'"), 'Brak logowania LOOP_UPDATE w js/main.js');
  const devSrc = fs.readFileSync('js/dev/devPanel.js', 'utf8');
  assert.ok(devSrc.includes('dev-error-copy-btn'), 'Brak przycisku KOPIUJ BLEDY w js/dev/devPanel.js');
  const nqSrc = fs.readFileSync('js/networkQueue.js', 'utf8');
  assert.ok(nqSrc.includes('recordDevError'), 'Brak logowania bledow sieci w js/networkQueue.js');

  console.log('[OK] test-mp-bot-freeze-and-error-log.js PASSED (TDZ fix + DEV error log + loop isolation)');
}

run().catch((err) => {
  console.error('[FAIL] test-mp-bot-freeze-and-error-log.js:', err);
  process.exit(1);
});
