// =========================================================================
// TEST-QUICKMATCH-BOTS-AI.JS
// Weryfikacja failoveru symulacji botow dla klienta MP / Szybkiego Meczu,
// aby boty nigdy nie pozostawaly zamrozone bez pakietow bots_state od hosta.
// =========================================================================

import assert from 'node:assert';

function setupEnv() {
  const store = new Map();
  globalThis.window = globalThis;
  globalThis.location = { search: '', hostname: 'localhost' };
  globalThis.KIH_SERVER_URL = 'ws://127.0.0.1:39999';
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  globalThis.innerWidth = 1280;
  globalThis.innerHeight = 720;
  globalThis.devicePixelRatio = 1;
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  globalThis.document = {
    createElement: () => ({ getContext: () => null, width: 1280, height: 720, style: {} }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  globalThis.Image = class {
    constructor() {
      this.naturalWidth = 128;
      this.naturalHeight = 128;
      this.width = 128;
      this.height = 128;
      this.complete = true;
      this.src = '';
    }
  };
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); }
  };
  globalThis.performance = globalThis.performance || { now: () => Date.now() };
}

setupEnv();

await import('../js/config.js');
await import('../js/world.js');
await import('../js/player/state.js');
const {
  networkState,
  wsState,
  isMatchClient,
  markBotsStateReceived,
  shouldClientRunLocalBotFallback
} = await import('../js/network.js');
const { CLIENT_BOT_SYNC_GRACE_MS, CLIENT_BOT_SYNC_STALE_MS } = await import('../js/network/state.js');
const { resetAllMatchState } = await import('../js/player/matchReset.js');

function run() {
  console.log('--- TEST 1: Offline / Host nigdy nie uzywa failoveru klienta ---');
  wsState.connected = false;
  wsState.isHost = false;
  networkState.isConnected = false;
  networkState.isHost = false;
  assert.strictEqual(isMatchClient(), false);
  assert.strictEqual(shouldClientRunLocalBotFallback(5000), false);

  wsState.connected = true;
  wsState.isHost = true;
  assert.strictEqual(isMatchClient(), false);
  assert.strictEqual(shouldClientRunLocalBotFallback(5000), false);

  console.log('--- TEST 2: Klient MP bez pakietow bots_state odblokowuje AI po oknie laski ---');
  wsState.connected = true;
  wsState.isHost = false;
  wsState.status = 'in_game';
  wsState.matchEnteredAt = 1000;
  wsState.lastBotsStateReceivedAt = 0;
  networkState.matchEnteredAt = 1000;
  networkState.lastBotsStateReceivedAt = 0;

  assert.strictEqual(isMatchClient(), true);
  assert.strictEqual(
    shouldClientRunLocalBotFallback(1000 + CLIENT_BOT_SYNC_GRACE_MS - 100),
    false,
    'W krotkim oknie startowym klient czeka na pierwszy pakiet bots_state od hosta'
  );
  assert.strictEqual(
    shouldClientRunLocalBotFallback(1000 + CLIENT_BOT_SYNC_GRACE_MS + 50),
    true,
    'Gdy host nie przyslal bots_state, klient musi uruchomic lokalny fallback AI zamiast zamrazac boty'
  );

  console.log('--- TEST 3: Odbior bots_state oddaje wladze hostowi, a zanik strumienia wznawia AI ---');
  const tPacket = 2500;
  markBotsStateReceived(tPacket);
  assert.strictEqual(
    shouldClientRunLocalBotFallback(tPacket + 100),
    false,
    'Swiezy pakiet bots_state od hosta wylacza fallback lokalny'
  );
  assert.strictEqual(
    shouldClientRunLocalBotFallback(tPacket + CLIENT_BOT_SYNC_STALE_MS + 10),
    true,
    'Zanik strumienia bots_state od hosta w trakcie meczu wlacza ponownie lokalne AI botow'
  );

  console.log('--- TEST 4: resetAllMatchState zeruje znaczniki czasu bots_state ---');
  resetAllMatchState({ networkState });
  assert.strictEqual(networkState.lastBotsStateReceivedAt, 0);
  assert.strictEqual(networkState.matchEnteredAt, 0);

  console.log('[SUKCES] Wszystkie testy failoveru AI botow w Szybkim Meczu i MP przeszly!');
}

run();
