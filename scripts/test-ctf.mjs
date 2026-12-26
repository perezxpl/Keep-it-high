// =========================================================================
// SCRIPTS/TEST-CTF.MJS - TESTY JEDNOSTKOWE TRYBU CAPTURE THE FLAG (5v5, 10)
// Weryfikuje: kradziez, blokade przejecia bez wlasnej flagi, przejecie (+1),
// zwrot dotykiem sojusznika, auto-zwrot po 15s, natychmiastowy zwrot ze strefy
// smierci, rzut/podanie flaga z cooldownem 0.45s, zwyciestwo przy 10 pkt,
// oslabienie regeneracji jetpacka nosiciela (-25%), role AI 5v5 oraz sync MP.
// ZERO EMOJIS.
// =========================================================================

import assert from 'node:assert/strict';

globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.innerWidth = 1280;
globalThis.innerHeight = 720;
globalThis.devicePixelRatio = 1;
globalThis.requestAnimationFrame = () => 1;
globalThis.performance = globalThis.performance || { now: () => Date.now() };
globalThis.document = {
  createElement: () => ({ getContext: () => null, width: 1280, height: 720, style: {} }),
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {}
};
globalThis.Image = class { constructor() { this.complete = true; this.src = ''; } };
const _store = new Map();
globalThis.localStorage = {
  getItem: (k) => (_store.has(k) ? _store.get(k) : null),
  setItem: (k, v) => _store.set(k, String(v)),
  removeItem: (k) => _store.delete(k)
};

await import('../js/config.js');
await import('../js/world.js');
await import('../js/obstacles.js');
const { deathmatchState, DEATHMATCH_MODES, DEATHMATCH_PHASES, TEAMS, resetDeathmatchState } = await import('../js/deathmatch/state.js');
const {
  ctfState,
  CTF_SCORE_LIMIT,
  CTF_RETURN_TIMEOUT,
  CTF_FLAG_STATES,
  CTF_DROP_REGRAB_COOLDOWN
} = await import('../js/ctf/state.js');
const {
  initCtfMatch,
  stopCtfMatch,
  updateCtf,
  throwOrDropCarriedFlag,
  serializeCtfState,
  applyCtfStateSnapshot
} = await import('../js/ctf/logic.js');
const { applyLandingFeedback, MOVEMENT_FEEL_CONFIG } = await import('../js/player/movementFeel.js');

function makeCombatant(id, team, x, y, isBot = false) {
  return {
    id,
    name: id.toUpperCase(),
    team,
    x,
    y,
    w: 26,
    h: 70,
    vx: 0,
    vy: 0,
    facing: team === TEAMS.CYAN ? 1 : -1,
    isDead: false,
    isBot,
    active: true,
    carryingFlagTeam: null,
    jetFuel: 100,
    jetMax: 144,
    rocketBoots: null
  };
}

function setupActiveCtfArena(arenaKey = 'ARENA_3') {
  resetDeathmatchState();
  deathmatchState.active = true;
  deathmatchState.mode = DEATHMATCH_MODES.CTF;
  deathmatchState.matchPhase = DEATHMATCH_PHASES.ACTIVE;
  deathmatchState.playerTeam = TEAMS.CYAN;
  deathmatchState.matchEnded = false;
  const platforms = [
    { x: 0, y: 1200, w: 1500, h: 40, solid: true },
    { x: 2900, y: 1200, w: 1500, h: 40, solid: true }
  ];
  initCtfMatch(arenaKey, { width: 4400, height: 1400 }, platforms, 1200);
  return { groundY: 1200, platforms, activeArena: { width: 4400, height: 1400 } };
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`[PASS] ${name}`);
}

// 1. Kradziez flagi wroga
test('1. Steal enemy flag on touch (AT_BASE -> CARRIED)', () => {
  const env = setupActiveCtfArena('ARENA_3');
  const redFlag = ctfState.flags.red;
  const blueHero = makeCombatant('player', TEAMS.CYAN, redFlag.baseX - 13, redFlag.baseY - 45);
  updateCtf(1 / 60, [blueHero], env);

  assert.equal(redFlag.state, CTF_FLAG_STATES.CARRIED);
  assert.equal(redFlag.carrierId, 'player');
  assert.equal(blueHero.carryingFlagTeam, TEAMS.ORANGE);
});

// 2. Blokada przejecia gdy wlasna flaga jest poza baza
test('2. Capture blocked while own flag is stolen or dropped', () => {
  const env = setupActiveCtfArena('ARENA_3');
  const blueFlag = ctfState.flags.blue;
  const redFlag = ctfState.flags.red;

  const blueHero = makeCombatant('player', TEAMS.CYAN, redFlag.baseX - 13, redFlag.baseY - 45);
  const redRaider = makeCombatant('bot_red_1', TEAMS.ORANGE, blueFlag.baseX - 13, blueFlag.baseY - 45, true);
  updateCtf(1 / 60, [blueHero, redRaider], env);
  assert.equal(redFlag.state, CTF_FLAG_STATES.CARRIED);
  assert.equal(blueFlag.state, CTF_FLAG_STATES.CARRIED);

  // Niebieski wraca do wlasnej bazy, gdy niebieska flaga jest skradziona
  blueHero.x = blueFlag.baseX - 13;
  blueHero.y = blueFlag.baseY - 45;
  redRaider.x = 2200;
  updateCtf(1 / 60, [blueHero, redRaider], env);

  assert.equal(ctfState.scores.CYAN, 0, 'Capture must be blocked while own flag is away');
  assert.equal(redFlag.state, CTF_FLAG_STATES.CARRIED);
});

// 3. Przejecie (+1) gdy wlasna flaga stoi w bazie
test('3. Capture succeeds (+1 score & enemy flag resets) when own flag is AT_BASE', () => {
  const env = setupActiveCtfArena('ARENA_3');
  const blueFlag = ctfState.flags.blue;
  const redFlag = ctfState.flags.red;
  const blueHero = makeCombatant('player', TEAMS.CYAN, redFlag.baseX - 13, redFlag.baseY - 45);

  updateCtf(1 / 60, [blueHero], env);
  assert.equal(redFlag.state, CTF_FLAG_STATES.CARRIED);

  blueHero.x = blueFlag.baseX - 13;
  blueHero.y = blueFlag.baseY - 45;
  updateCtf(1 / 60, [blueHero], env);

  assert.equal(ctfState.scores.CYAN, 1);
  assert.equal(deathmatchState.teamScores[TEAMS.CYAN], 1);
  assert.equal(redFlag.state, CTF_FLAG_STATES.AT_BASE);
  assert.equal(redFlag.carrierId, null);
  assert.equal(blueHero.carryingFlagTeam, null);
});

// 4. Smierc nosiciela upuszcza flage i zwrot po dotyku sojusznika
test('4. Carrier death drops flag; teammate touch immediately returns it to base', () => {
  const env = setupActiveCtfArena('ARENA_3');
  const redFlag = ctfState.flags.red;
  const blueHero = makeCombatant('player', TEAMS.CYAN, redFlag.baseX - 13, redFlag.baseY - 45);
  const redAlly = makeCombatant('bot_red_1', TEAMS.ORANGE, 3200, 1130, true);

  updateCtf(1 / 60, [blueHero, redAlly], env);
  assert.equal(redFlag.state, CTF_FLAG_STATES.CARRIED);

  // Niebieski ginie na platformie (x = 3400)
  blueHero.x = 3400;
  blueHero.y = 1130;
  updateCtf(1 / 60, [blueHero, redAlly], env);
  blueHero.isDead = true;
  updateCtf(1 / 60, [blueHero, redAlly], env);
  assert.equal(redFlag.state, CTF_FLAG_STATES.DROPPED);

  // Symulacja opadania na platforme
  for (let i = 0; i < 60; i++) {
    updateCtf(1 / 60, [blueHero, redAlly], env);
  }
  assert.equal(redFlag.state, CTF_FLAG_STATES.DROPPED);
  assert.ok(redFlag.y <= 1201, `Dropped flag should land on platform, got y=${redFlag.y}`);

  // Czerwony dotyka wlasnej upuszczonej flagi -> natychmiastowy zwrot
  redAlly.x = redFlag.x - 13;
  redAlly.y = redFlag.y - 45;
  updateCtf(1 / 60, [blueHero, redAlly], env);
  assert.equal(redFlag.state, CTF_FLAG_STATES.AT_BASE);
  assert.equal(redFlag.x, redFlag.baseX);
});

// 5. Auto-zwrot upuszczonej flagi po 15 sekundach
test('5. Dropped flag auto-returns to base after 15 seconds', () => {
  const env = setupActiveCtfArena('ARENA_3');
  const redFlag = ctfState.flags.red;
  redFlag.state = CTF_FLAG_STATES.DROPPED;
  redFlag.x = 1200;
  redFlag.y = 1200;
  redFlag.grounded = true;
  redFlag.returnTimer = CTF_RETURN_TIMEOUT;

  for (let i = 0; i < 280; i++) {
    updateCtf(0.05, [], env);
  }
  assert.equal(redFlag.state, CTF_FLAG_STATES.DROPPED, 'Should still be dropped at 14s');

  for (let i = 0; i < 25; i++) {
    updateCtf(0.05, [], env);
  }
  assert.equal(redFlag.state, CTF_FLAG_STATES.AT_BASE, 'Should auto-return after 15s');
});

// 6. Natychmiastowy zwrot po wpadnieciu do strefy smierci (rzeka na Arenie 3)
test('6. Dropped flag immediately returns when entering river death zone', () => {
  const env = setupActiveCtfArena('ARENA_3');
  const blueFlag = ctfState.flags.blue;
  blueFlag.state = CTF_FLAG_STATES.DROPPED;
  blueFlag.x = 2200; // srodek rzeki na Arenie 3 (1500..2900)
  blueFlag.y = 1280; // ponizej powierzchni wody (1245)
  blueFlag.grounded = true;
  blueFlag.returnTimer = CTF_RETURN_TIMEOUT;

  updateCtf(1 / 60, [], env);
  assert.equal(blueFlag.state, CTF_FLAG_STATES.AT_BASE);
  assert.equal(blueFlag.x, blueFlag.baseX);
});

// 7. Podanie / rzut flaga z cooldownem 0.45s ponownego podniesienia
test('7. Throw flag applies 0.45s self-regrab cooldown while teammate can catch it', () => {
  const env = setupActiveCtfArena('ARENA_3');
  const redFlag = ctfState.flags.red;
  const blueA = makeCombatant('player', TEAMS.CYAN, redFlag.baseX - 13, redFlag.baseY - 45);
  const blueB = makeCombatant('bot_blue_2', TEAMS.CYAN, 1000, 1130, true);

  updateCtf(1 / 60, [blueA, blueB], env);
  assert.equal(redFlag.carrierId, 'player');

  const threw = throwOrDropCarriedFlag(blueA, blueA.x - 200, blueA.y - 60, { authoritative: true });
  assert.equal(threw, true);
  assert.equal(redFlag.state, CTF_FLAG_STATES.DROPPED);
  assert.ok(redFlag.dropCooldown >= CTF_DROP_REGRAB_COOLDOWN - 0.01);

  // Rzucajacy nie moze natychmiast podniesc wlasnie rzuconej flagi
  updateCtf(1 / 60, [blueA, blueB], env);
  assert.equal(redFlag.state, CTF_FLAG_STATES.DROPPED);

  // Sojusznik moze natychmiast przejac podana flage
  blueB.x = redFlag.x - 13;
  blueB.y = redFlag.y - 45;
  updateCtf(1 / 60, [blueA, blueB], env);
  assert.equal(redFlag.state, CTF_FLAG_STATES.CARRIED);
  assert.equal(redFlag.carrierId, 'bot_blue_2');
});

// 8. Zwyciestwo przy 10 przejeciach (CTF_SCORE_LIMIT = 10)
test('8. Victory triggers at exactly 10 captures (CTF_CAPTURE_LIMIT)', () => {
  const env = setupActiveCtfArena('ARENA_3');
  const blueFlag = ctfState.flags.blue;
  const redFlag = ctfState.flags.red;
  const blueHero = makeCombatant('player', TEAMS.CYAN, redFlag.baseX - 13, redFlag.baseY - 45);

  for (let cap = 1; cap <= CTF_SCORE_LIMIT; cap++) {
    blueHero.x = redFlag.baseX - 13;
    blueHero.y = redFlag.baseY - 45;
    updateCtf(1 / 60, [blueHero], env);

    blueHero.x = blueFlag.baseX - 13;
    blueHero.y = blueFlag.baseY - 45;
    updateCtf(1 / 60, [blueHero], env);

    assert.equal(ctfState.scores.CYAN, cap);
    if (cap < CTF_SCORE_LIMIT) {
      assert.equal(deathmatchState.matchEnded, false);
    }
  }

  assert.equal(deathmatchState.matchEnded, true);
  assert.equal(deathmatchState.endReason, 'CTF_CAPTURE_LIMIT');
  assert.equal(deathmatchState.winningTeam, TEAMS.CYAN);
});

// 9. Balans mobilnosci: -25% regeneracji paliwa jetpacka podczas niesienia flagi
test('9. Flag carrier gets 25% slower jetpack fuel regeneration on landing', () => {
  const normal = makeCombatant('p1', TEAMS.CYAN, 400, 1130);
  const carrier = makeCombatant('p2', TEAMS.CYAN, 400, 1130);
  carrier.carryingFlagTeam = TEAMS.ORANGE;

  applyLandingFeedback(normal, 2, 1200, { wasGrounded: true, regenFuel: true });
  applyLandingFeedback(carrier, 2, 1200, { wasGrounded: true, regenFuel: true });

  const normalDelta = normal.jetFuel - 100;
  const carrierDelta = carrier.jetFuel - 100;
  assert.ok(Math.abs(normalDelta - MOVEMENT_FEEL_CONFIG.LANDING_JET_FUEL_REGEN) < 0.001);
  assert.ok(Math.abs(carrierDelta - MOVEMENT_FEEL_CONFIG.LANDING_JET_FUEL_REGEN * 0.75) < 0.001);
});

// 10. Dynamiczne przydzielanie rol AI 5v5 (CARRIER, INTERCEPT, DEFEND, ATTACK)
test('10. 5v5 AI dynamically assigns CARRIER, INTERCEPT (up to 2), DEFEND, and ATTACK roles', () => {
  const env = setupActiveCtfArena('ARENA_3');
  const blueTeam = Array.from({ length: 5 }, (_, i) => makeCombatant(`b_blue_${i}`, TEAMS.CYAN, 600 + i * 90, 1130, true));
  const redTeam = Array.from({ length: 5 }, (_, i) => makeCombatant(`b_red_${i}`, TEAMS.ORANGE, 3400 + i * 90, 1130, true));

  // Czerwony kradnie niebieska flage, a pierwszy niebieski kradnie czerwona
  ctfState.flags.blue.state = CTF_FLAG_STATES.CARRIED;
  ctfState.flags.blue.carrierId = 'b_red_0';
  ctfState.flags.blue.carrierRef = redTeam[0];
  ctfState.flags.red.state = CTF_FLAG_STATES.CARRIED;
  ctfState.flags.red.carrierId = 'b_blue_0';
  ctfState.flags.red.carrierRef = blueTeam[0];

  ctfState.roleRefreshTimer = 0;
  updateCtf(1 / 60, [...blueTeam, ...redTeam], env);

  const blueRoles = blueTeam.map(b => ctfState.botRoles[b.id]?.role);
  assert.equal(blueRoles[0], 'CARRIER');
  assert.equal(blueRoles.filter(r => r === 'INTERCEPT').length, 2);
  assert.equal(blueRoles.filter(r => r === 'DEFEND').length, 1);
  assert.equal(blueRoles.filter(r => r === 'ATTACK' || r === 'ESCORT').length, 1);

  // Gdy obie flagi stoja w bazach: 1 DEFEND + 4 ATTACK
  ctfState.flags.blue.state = CTF_FLAG_STATES.AT_BASE;
  ctfState.flags.blue.x = ctfState.flags.blue.baseX;
  ctfState.flags.blue.y = ctfState.flags.blue.baseY;
  ctfState.flags.blue.carrierId = null;
  ctfState.flags.blue.carrierRef = null;
  ctfState.flags.red.state = CTF_FLAG_STATES.AT_BASE;
  ctfState.flags.red.x = ctfState.flags.red.baseX;
  ctfState.flags.red.y = ctfState.flags.red.baseY;
  ctfState.flags.red.carrierId = null;
  ctfState.flags.red.carrierRef = null;
  ctfState.roleRefreshTimer = 0;
  updateCtf(1 / 60, [...blueTeam, ...redTeam], env);
  const calmRoles = blueTeam.map(b => ctfState.botRoles[b.id]?.role);
  assert.equal(calmRoles.filter(r => r === 'DEFEND').length, 1);
  assert.equal(calmRoles.filter(r => r === 'ATTACK').length, 4);
});

// 11. Kompaktowa serializacja i odtwarzanie migawki MP
test('11. Compact CTF snapshot stays tiny (< 220 B) and syncs client state accurately', () => {
  const env = setupActiveCtfArena('ARENA_2');
  ctfState.scores.CYAN = 4;
  ctfState.scores.ORANGE = 2;
  ctfState.flags.red.state = CTF_FLAG_STATES.DROPPED;
  ctfState.flags.red.x = 1850;
  ctfState.flags.red.y = 640;
  ctfState.flags.red.returnTimer = 9.4;

  const snap = serializeCtfState();
  const wireBytes = JSON.stringify({ type: 'ctf_sync', snapshot: snap }).length;
  assert.ok(wireBytes < 220, `CTF sync packet too large: ${wireBytes} B`);

  stopCtfMatch();
  assert.equal(ctfState.active, false);

  applyCtfStateSnapshot(snap, []);
  assert.equal(ctfState.active, true);
  assert.equal(ctfState.scores.CYAN, 4);
  assert.equal(ctfState.scores.ORANGE, 2);
  assert.equal(ctfState.flags.red.state, CTF_FLAG_STATES.DROPPED);
  assert.equal(ctfState.flags.red.x, 1850);
  assert.ok(Math.abs(ctfState.flags.red.returnTimer - 9.4) < 0.15);
});

stopCtfMatch();
console.log(`\nAll ${passed} CTF unit tests PASSED.`);
