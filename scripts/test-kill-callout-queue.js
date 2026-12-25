// =========================================================================
// TEST-KILL-CALLOUT-QUEUE.JS - WERYFIKACJA KOLEJKI 800ms I ROZDZIELENIA CHMUREK
// =========================================================================

import assert from 'node:assert';

globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
const _storage = new Map();
globalThis.localStorage = {
  getItem: (k) => (_storage.has(k) ? _storage.get(k) : null),
  setItem: (k, v) => _storage.set(k, String(v)),
  removeItem: (k) => _storage.delete(k)
};
globalThis.document = {
  createElement: () => ({
    getContext: () => null,
    width: 0,
    height: 0
  }),
  addEventListener: () => {},
  removeEventListener: () => {}
};
globalThis.Image = class {
  constructor() {
    this.naturalWidth = 512;
    this.naturalHeight = 704;
    this.width = 512;
    this.height = 704;
    this.src = '';
  }
};

let fakeNowMs = 10000;
globalThis.performance = { now: () => fakeNowMs };

await import('../js/config.js');
await import('../js/world.js');
const { CALLOUT_CONFIG, calloutState } = await import('../js/callouts/state.js');
const {
  initCallouts,
  resetCalloutMatchState,
  clearPendingCallouts,
  onPlayerDeathCallout,
  registerCalloutKill,
  updateCallouts
} = await import('../js/callouts/logic.js');
const { resolveCalloutScreenPositions } = await import('../js/callouts/renderer.js');
const {
  COMBAT_FEED_CONFIG,
  combatFeedState,
  triggerCombatFeedEvent,
  updateCombatFeed,
  resetCombatFeed
} = await import('../js/ui/combatFeed.js');
const { player } = await import('../js/player/state.js');

function stepCalloutsMs(totalMs, dtSec = 1 / 60) {
  const stepMs = dtSec * 1000;
  let elapsed = 0;
  while (elapsed + 1e-6 < totalMs) {
    const chunkMs = Math.min(stepMs, totalMs - elapsed);
    fakeNowMs += chunkMs;
    updateCallouts(chunkMs / 1000);
    elapsed += chunkMs;
  }
}

function stepCombatFeedMs(totalMs, dtSec = 1 / 60) {
  const stepMs = dtSec * 1000;
  let elapsed = 0;
  while (elapsed + 1e-6 < totalMs) {
    const chunkMs = Math.min(stepMs, totalMs - elapsed);
    fakeNowMs += chunkMs;
    updateCombatFeed(chunkMs / 1000);
    elapsed += chunkMs;
  }
}

console.log('--- TEST 1: Pacing 800ms przy szybkich wielokrotnych zabojstwach ---');
{
  assert.strictEqual(CALLOUT_CONFIG.MIN_CALLOUT_INTERVAL_MS, 800, 'MIN_CALLOUT_INTERVAL_MS musi wynosic 800ms');
  initCallouts();

  // Zabojstwo 1 (HEADSHOT) pojawia sie natychmiast
  registerCalloutKill(player, { id: 'v1', name: 'BOT_1', x: 400, y: 600 }, {
    victimId: 'v1',
    isHeadshot: true,
    x: 400,
    y: 550
  });
  assert.strictEqual(calloutState.bubbles.length, 1, 'Pierwszy dymek musi pojawic sie natychmiast');
  assert.strictEqual(calloutState.pendingQueue.length, 0, 'Kolejka po pierwszym dymku musi byc pusta');

  // Zabojstwo 2 (50ms pozniej): wyzwala MULTIKILL + HEADSHOT -> oba trafiaja do kolejki
  fakeNowMs += 50;
  registerCalloutKill(player, { id: 'v2', name: 'BOT_2', x: 410, y: 600 }, {
    victimId: 'v2',
    isHeadshot: true,
    x: 410,
    y: 550
  });
  assert.strictEqual(calloutState.bubbles.length, 1, 'Przed uplywem 800ms na ekranie ma byc nadal tylko 1 dymek');
  assert.strictEqual(calloutState.pendingQueue.length, 2, 'Dwa kolejne dymki (MULTIKILL + HEADSHOT) musza czekac w kolejce');

  // Po 400ms nadal tylko 1 aktywny dymek
  stepCalloutsMs(400);
  assert.strictEqual(calloutState.bubbles.length, 1, 'Po 400ms kolejny dymek nie moze jeszcze wyskoczyc');
  assert.strictEqual(calloutState.pendingQueue.length, 2);

  // Po kolejnych 400ms (razem 800ms) wypuszczany jest 2. dymek (MULTIKILL)
  stepCalloutsMs(400);
  assert.strictEqual(calloutState.bubbles.length, 2, 'Po 800ms powinien pojawic sie drugi dymek');
  assert.strictEqual(calloutState.bubbles[1].kind, 'MULTIKILL', 'Drugi wypuszczony dymek to MULTIKILL');
  assert.strictEqual(calloutState.pendingQueue.length, 1, 'W kolejce powinien zostac 1 dymek');

  // Sprawdz bezkolizyjny rozstaw pionowy w przestrzeni swiata (starszy dymek nadal widoczny)
  const b0 = calloutState.bubbles[0];
  const b1 = calloutState.bubbles[1];
  const distY = Math.abs((b1.worldY + b1.offsetY) - (b0.worldY + b0.offsetY));
  const minRequiredY = (b0.estHeight * 0.5) + (b1.estHeight * 0.5) + CALLOUT_CONFIG.MIN_VERTICAL_GAP_PX;
  assert.ok(distY >= minRequiredY - 0.5, `Dymki musza byc rozdzielone pionowo (distY=${distY}, min=${minRequiredY})`);

  // Po kolejnych 800ms (razem 1600ms) wypuszczany jest 3. dymek (HEADSHOT)
  stepCalloutsMs(800);
  assert.strictEqual(calloutState.bubbles.length, 3, 'Po 1600ms powinien pojawic sie trzeci dymek');
  assert.strictEqual(calloutState.bubbles[2].kind, 'HEADSHOT');
  assert.strictEqual(calloutState.pendingQueue.length, 0);
  console.log('PASS: Kolejka 800ms wypuszcza dymki pojedynczo i bez nakladania.');
}

console.log('--- TEST 2: Bezkolizyjny uklad ekranowy nawet przy clampie do gornej krawedzi ---');
{
  const gap = CALLOUT_CONFIG.MIN_VERTICAL_GAP_PX;
  const slots = [
    { bx: 400, by: 90, halfW: 80, halfH: 30, topPad: 10, safeTop: 84, safeBottom: 500 },
    { bx: 405, by: 90, halfW: 90, halfH: 34, topPad: 10, safeTop: 84, safeBottom: 500 },
    { bx: 398, by: 90, halfW: 82, halfH: 30, topPad: 10, safeTop: 84, safeBottom: 500 }
  ];

  resolveCalloutScreenPositions(slots, slots.length, gap);

  for (let i = 0; i < slots.length; i++) {
    assert.ok(slots[i].by >= slots[i].safeTop - 0.5, `Slot ${i} nie moze wyjsc ponad safeTop`);
    assert.ok(slots[i].by <= slots[i].safeBottom + 0.5, `Slot ${i} nie moze wyjsc ponizej safeBottom`);
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i];
      const b = slots[j];
      const minY = a.halfH + b.halfH + Math.max(a.topPad, b.topPad) + gap;
      const actualY = Math.abs(a.by - b.by);
      assert.ok(actualY >= minY - 0.5, `Sloty ${i} i ${j} nie moga sie nakladac (actualY=${actualY}, minY=${minY})`);
    }
  }
  console.log('PASS: Rozwiazywanie kolizji ekranowych rozsuwa dymki bez nakladania przy krawedziach.');
}

console.log('--- TEST 3: Limit dlugosci kolejki z priorytetem i czyszczenie przy restarcie ---');
{
  initCallouts();
  onPlayerDeathCallout({ id: 'nemesis', name: 'NEMESIS' }, { killerId: 'nemesis', killerName: 'NEMESIS' });

  // Wypelnij aktywny slot + kolejke ponad MAX_PENDING_QUEUE samymi HEADSHOT (priorytet 1)
  for (let i = 0; i < CALLOUT_CONFIG.MAX_PENDING_QUEUE + 4; i++) {
    fakeNowMs += 20;
    registerCalloutKill(player, { id: `hs_${i}`, name: `BOT_${i}`, x: 300, y: 500 }, {
      victimId: `hs_${i}`,
      isHeadshot: true,
      x: 300,
      y: 460
    });
  }
  assert.strictEqual(calloutState.pendingQueue.length, CALLOUT_CONFIG.MAX_PENDING_QUEUE, 'Kolejka nie moze przekroczyc MAX_PENDING_QUEUE');

  // Teraz zabojstwo NEMESIS (REVENGE, priorytet 4) musi zmiescic sie w kolejce wypierajac nizszy priorytet
  fakeNowMs += 20;
  registerCalloutKill(player, { id: 'nemesis', name: 'NEMESIS', x: 320, y: 500 }, {
    victimId: 'nemesis',
    victimName: 'NEMESIS',
    isHeadshot: false,
    x: 320,
    y: 460
  });
  assert.strictEqual(calloutState.pendingQueue.length, CALLOUT_CONFIG.MAX_PENDING_QUEUE);
  assert.ok(calloutState.pendingQueue.some((e) => e.descriptor.kind === 'REVENGE'), 'ZEMSTA (wyzszy priorytet) musi zostac zachowana w kolejce');

  // Czyszczenie kolejki po koncu rundy / restarcie
  clearPendingCallouts();
  assert.strictEqual(calloutState.pendingQueue.length, 0, 'clearPendingCallouts musi oproznic kolejke');
  assert.strictEqual(calloutState.releaseCooldownMs, 0);

  resetCalloutMatchState();
  assert.strictEqual(calloutState.bubbles.length, 0);
  assert.strictEqual(calloutState.pendingQueue.length, 0);
  console.log('PASS: Limit kolejki, priorytety i czyszczenie dzialaja poprawnie.');
}

console.log('--- TEST 4: Kolejkowanie 800ms w dolnym banerze eliminacji (combatFeed) ---');
{
  assert.strictEqual(COMBAT_FEED_CONFIG.MIN_DISPLAY_MS, 800);
  resetCombatFeed();

  triggerCombatFeedEvent({ type: 'PLAYER_KILL', killer: player, victimName: 'ALFA' });
  triggerCombatFeedEvent({ type: 'PLAYER_KILL', killer: player, victimName: 'BRAVO' });
  triggerCombatFeedEvent({ type: 'PLAYER_KILL', killer: player, victimName: 'CHARLIE' });

  assert.strictEqual(combatFeedState.active, true);
  assert.strictEqual(combatFeedState.victimName, 'ALFA', 'Pierwsze zabojstwo musi byc widoczne natychmiast bez nadpisania');
  assert.strictEqual(combatFeedState.queue.length, 2, 'Kolejne dwa zabojstwa czekaja w kolejce');

  stepCombatFeedMs(400);
  assert.strictEqual(combatFeedState.victimName, 'ALFA', 'Po 400ms nadal widoczne jest pierwsze zabojstwo');

  stepCombatFeedMs(420);
  assert.strictEqual(combatFeedState.victimName, 'BRAVO', 'Po ~800ms wyswietla sie drugie zabojstwo');
  assert.strictEqual(combatFeedState.queue.length, 1);

  stepCombatFeedMs(820);
  assert.strictEqual(combatFeedState.victimName, 'CHARLIE', 'Po kolejnych ~800ms wyswietla sie trzecie zabojstwo');
  assert.strictEqual(combatFeedState.queue.length, 0);

  resetCombatFeed();
  assert.strictEqual(combatFeedState.active, false);
  assert.strictEqual(combatFeedState.queue.length, 0);
  console.log('PASS: Dolny baner eliminacji nie nadpisuje szybkich zabojstw i zachowuje odstep 800ms.');
}

console.log('\n[SUKCES] Wszystkie testy kolejki 800ms i rozdzielenia chmurek zabojstw zaliczone!');
