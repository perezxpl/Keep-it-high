// =========================================================================
// TEST-MP-BOT-BACKFILL.JS
// Weryfikacja logiki dynamicznego backfillu botow w js/network/backfill.js:
// 1. Preferowanie usuniecia bota z tej samej druzyny TDM, martwego lub najdalszego.
// 2. Bezpieczne spawnowanie bota przy wyjsciu gracza (onGround, currentGroundY, groundY).
// 3. Zachowanie opcji botFillEnabled === false / 0 botow (brak samoczynnych botow).
// =========================================================================

import assert from 'node:assert';

const storage = new Map();
globalThis.localStorage = {
  getItem: (k) => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => { storage.set(k, String(v)); },
  removeItem: (k) => { storage.delete(k); }
};
globalThis.window = globalThis;
globalThis.window.addEventListener = () => {};
globalThis.window.removeEventListener = () => {};
globalThis.Image = class MockImage {
  set src(_) {}
};
globalThis.Audio = class MockAudio {
  play() { return Promise.resolve(); }
  pause() {}
};
if (!globalThis.document) {
  globalThis.document = {
    createElement: () => ({ getContext: () => null, style: {} }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => []
  };
}

const {
  selectBotIndexToRemove,
  computeDesiredBotCount,
  applyHostBotFillOnPlayerJoined,
  applyHostBotFillOnPlayerLeft
} = await import('../js/network/backfill.js');

function makeBot(id, team, x, y, isDead = false) {
  return {
    id,
    name: `BOT_${id}`,
    team,
    x,
    y,
    prevX: x,
    prevY: y,
    oldX: x,
    oldY: y,
    vx: 0,
    vy: 0,
    w: 30,
    h: 70,
    hp: isDead ? 0 : 100,
    maxHp: 100,
    isDead,
    active: true,
    onGround: true,
    groundY: 1000,
    currentGroundY: y + 70
  };
}

console.log('--- TEST 1: Priorytet usuwania bota (ta sama druzyna -> martwy -> najdalszy) ---');
{
  const humans = [{ x: 300, y: 700, isDead: false, team: 'CYAN' }];
  const activeBots = [
    makeBot(0, 'CYAN', 320, 700, false),   // blisko gracza
    makeBot(1, 'ORANGE', 900, 700, true),  // martwy, ale inna druzyna
    makeBot(2, 'CYAN', 850, 700, false),   // daleko od gracza, ta sama druzyna
    makeBot(3, 'CYAN', 400, 700, true)     // martwy, ta sama druzyna -> faworyt!
  ];

  const idxDeadSameTeam = selectBotIndexToRemove(activeBots, {
    mode: 'TEAMS',
    targetTeam: 'CYAN',
    humanCombatants: humans
  });
  assert.strictEqual(idxDeadSameTeam, 3, 'Musi najpierw usunac martwego bota z druzyny wchodzacego gracza');

  const aliveOnly = [
    makeBot(0, 'CYAN', 320, 700, false),
    makeBot(1, 'ORANGE', 1200, 700, false),
    makeBot(2, 'CYAN', 950, 700, false)
  ];
  const idxFarthestSameTeam = selectBotIndexToRemove(aliveOnly, {
    mode: 'TEAMS',
    targetTeam: 'CYAN',
    humanCombatants: humans
  });
  assert.strictEqual(idxFarthestSameTeam, 2, 'Wsrod zywych w tej druzynie powinien odpasc najdalszy od ludzi');
}

console.log('--- TEST 2: Join / Leave z dynamicznym backfillem i bez resetu ocalalych botow ---');
{
  const pool = [
    makeBot(0, 'CYAN', 250, 700, false),
    makeBot(1, 'CYAN', 800, 700, false),
    makeBot(2, 'ORANGE', 900, 700, false),
    makeBot(3, 'ORANGE', 980, 700, false),
    makeBot(4, 'ORANGE', 450, 700, false)
  ];
  // Dodatkowy slot nieaktywny w puli
  const slot5 = makeBot(5, 'ORANGE', 0, 0, false);
  slot5.active = false;
  pool.push(slot5);

  let enabledFlag = true;
  let currentCount = 5;

  const getActiveBots = () => pool.filter(b => b && b.active).slice(0, currentCount);
  const setBotEnabled = (v) => { enabledFlag = !!v; };
  const setBotCount = (cnt) => {
    currentCount = cnt;
    pool.forEach((b, i) => { b.active = i < cnt; });
  };

  const localPlayer = { x: 240, y: 700, team: 'CYAN', isDead: false };
  const remoteOrange = { id: 'p2', x: 960, y: 700, team: 'ORANGE', isDead: false };

  const joinRes = applyHostBotFillOnPlayerJoined({
    botsArray: pool,
    getActiveBots,
    setBotCount,
    setBotEnabled,
    botFillEnabled: true,
    maxPlayers: 6,
    humanCount: 2,
    mode: 'TEAMS',
    targetTeam: 'ORANGE',
    localPlayer,
    remotePlayersList: [remoteOrange],
    humanCombatants: [localPlayer, remoteOrange]
  });

  assert.strictEqual(joinRes.previousCount, 5);
  assert.strictEqual(joinRes.nextCount, 4);
  assert.strictEqual(currentCount, 4);
  assert.strictEqual(enabledFlag, true);
  // Ocalaly bot CYAN 0 powinien zachowac swoje X (bez resetu pozycji)
  const survivor = getActiveBots().find(b => b.x === 250);
  assert.ok(survivor, 'Ocalale boty nie moga byc resetowane przy podmianie 1 bota');

  // Wyjscie gracza -> przywrocenie 1 bota na bezpiecznym spawnie z poprawnym podlozem
  const fakeArena = {
    spawns: [
      { x: 500, y: 720, facing: 1 },
      { x: 1100, y: 680, facing: -1 }
    ],
    obstacles: []
  };

  const leaveRes = applyHostBotFillOnPlayerLeft({
    botsArray: pool,
    getActiveBots,
    setBotCount,
    setBotEnabled,
    botFillEnabled: true,
    maxPlayers: 6,
    humanCount: 1,
    mode: 'TEAMS',
    leftTeamHint: 'ORANGE',
    groundY: 1000,
    arena: fakeArena,
    localPlayer,
    remotePlayersList: [],
    humanCombatants: [localPlayer]
  });

  assert.strictEqual(leaveRes.previousCount, 4);
  assert.strictEqual(leaveRes.nextCount, 5);
  const restored = getActiveBots()[4];
  assert.strictEqual(restored.team, 'ORANGE', 'Przywrocony bot powinien wyrownac druzyne po wyjsciu gracza ORANGE');
  assert.strictEqual(restored.onGround, true, 'Przywrocony bot musi miec onGround = true');
  assert.strictEqual(restored.groundY, 1000, 'Przywrocony bot musi miec ustawione groundY');
  assert.strictEqual(restored.currentGroundY, restored.y + restored.h, 'currentGroundY musi odpowiadac stopom bota');
}

console.log('--- TEST 3: botFillEnabled === false lub targetBotCount === 0 utrzymuje 0 botow ---');
{
  assert.strictEqual(computeDesiredBotCount({ botFillEnabled: false, maxPlayers: 6, humanCount: 1 }), 0);
  assert.strictEqual(computeDesiredBotCount({ botFillEnabled: true, targetBotCount: 0, maxPlayers: 6, humanCount: 1 }), 0);

  const pool = [makeBot(0, 'CYAN', 100, 700), makeBot(1, 'ORANGE', 300, 700)];
  let currentCount = 0;
  pool.forEach(b => { b.active = false; });

  const res = applyHostBotFillOnPlayerLeft({
    botsArray: pool,
    getActiveBots: () => pool.filter(b => b.active).slice(0, currentCount),
    setBotCount: (cnt) => { currentCount = cnt; },
    setBotEnabled: () => {},
    botFillEnabled: false,
    maxPlayers: 6,
    humanCount: 1
  });
  assert.strictEqual(res.nextCount, 0, 'Gdy boty sa wylaczone, backfill nigdy ich nie wlacza');
  assert.strictEqual(currentCount, 0);
}

console.log('\n[SUKCES] Wszystkie testy host bot backfill przeszly pomyslnie!');
