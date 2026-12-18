// =========================================================================
// TEST-FAIR-PVP-STATS.JS
// Regresja dla uczciwego licznika statystyk PvP (v9J-fair-pvp-stats):
// 1. Offline (TYLKO BOTY) na dowolnym poziomie botow: zero zmian w statystykach (XP dziala).
// 2. Multiplayer z botami na poziomie 1 (easy): zero zmian w statystykach.
// 3. Multiplayer z botami na poziomie >= 2 oraz czysty PvP (0 botow) z udzialem zywego gracza:
//    poprawne zliczanie playerKills, botKills, pvpDeaths, pvpWins, pvpLosses, pvpMatches, K/D i WIN%.
// 4. Zgon od bota (nawet poziom 2+) lub zagrozenia/samobojstwa w MP NIE zwieksza pvpDeaths ani nie zmienia K/D.
// 5. Samotny pokoj MP z samymi botami (bez innego zywego gracza) NIE nabija wygranych/WIN%.
// 6. Migracja starego zapisu daje czyste '-' zamiast '0.02' / '57.00' i bez NaN.
// 7. Reset statystyk zeruje rowniez pvpDeaths, pvpWins, pvpLosses, pvpMatches.
// 8. Czyste etykiety jednowyrazowe w index.html (2x4 bez dopiskow PVP/AI).
// =========================================================================

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const storage = new Map();
globalThis.localStorage = {
  getItem: (k) => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => { storage.set(k, String(v)); },
  removeItem: (k) => { storage.delete(k); }
};
globalThis.window = globalThis;
globalThis.window.player = { id: 'local_p', peerId: 'local_p', isBot: false, isRemote: false };

const {
  isRankedStatsEligible,
  recordKill,
  recordDeath,
  recordMatchResult,
  resetPlayerStats,
  getPlayerStats,
  getPlayerStatsSummary,
  getPlayerXP
} = await import('../js/progression.js');

function resetAll() {
  storage.clear();
  resetPlayerStats();
  delete globalThis.window.wsState;
  delete globalThis.window.networkState;
  delete globalThis.window.getActiveBots;
  delete globalThis.window.getBotDifficulty;
  delete globalThis.window.isMatchActive;
  delete globalThis.window.deathmatchState;
}

console.log('--- TEST 1: Offline (TYLKO BOTY) blokuje wszystkie statystyki (XP bez zmian) ---');
{
  for (const diff of ['easy', 'medium', 'hard', 1, 2, 3]) {
    resetAll();
    const offlineCtx = { isMultiplayer: false, botDifficulty: diff, botCount: 5, hasOtherHumanPlayer: false };
    assert.strictEqual(isRankedStatsEligible(offlineCtx), false, `Offline (diff=${diff}) nie moze kwalifikowac sie`);
    recordKill({ id: `bot_${diff}`, isBot: true }, 1, offlineCtx);
    recordKill({ id: `p_${diff}`, peerId: `p_${diff}`, isRemote: true, isBot: false }, 1, offlineCtx);
    recordDeath({ killer: { id: 'p_x', peerId: 'p_x', isRemote: true, isBot: false }, localPlayer: window.player }, offlineCtx);
    recordMatchResult('WIN', offlineCtx);
    const s = getPlayerStatsSummary();
    assert.strictEqual(s.playerKills, 0);
    assert.strictEqual(s.botKills, 0);
    assert.strictEqual(s.pvpDeaths, 0);
    assert.strictEqual(s.pvpMatches, 0);
    assert.strictEqual(s.pvpWins, 0);
    assert.strictEqual(s.pvpLosses, 0);
    assert.strictEqual(s.pvpKdRatio, '-');
    assert.strictEqual(s.winRate, '-');
    assert.strictEqual(getPlayerXP(), 30, 'XP powinno nadal rosnac (5 bot + 25 gracz)');
  }
  console.log('PASS');
}

console.log('--- TEST 2: Multiplayer z botami na poziomie 1 (easy) blokuje statystyki ---');
{
  resetAll();
  const easyMpCtx = { isMultiplayer: true, botDifficulty: 'easy', botCount: 4, hasOtherHumanPlayer: true };
  assert.strictEqual(isRankedStatsEligible(easyMpCtx), false);
  assert.strictEqual(isRankedStatsEligible({ isMultiplayer: true, botDifficulty: 1, botCount: 2 }), false);
  recordKill({ id: 'p_2', peerId: 'p_2', isRemote: true, isBot: false }, 1, easyMpCtx);
  recordKill({ id: 'bot_1', isBot: true }, 1, easyMpCtx);
  recordDeath({ killer: { id: 'p_2', peerId: 'p_2', isRemote: true, isBot: false }, localPlayer: window.player }, easyMpCtx);
  recordMatchResult('WIN', easyMpCtx);
  const s = getPlayerStatsSummary();
  assert.strictEqual(s.playerKills, 0);
  assert.strictEqual(s.botKills, 0);
  assert.strictEqual(s.pvpDeaths, 0);
  assert.strictEqual(s.pvpMatches, 0);
  assert.strictEqual(s.pvpWins, 0);
  assert.strictEqual(s.pvpLosses, 0);
  assert.strictEqual(s.pvpKdRatio, '-');
  assert.strictEqual(s.winRate, '-');
  console.log('PASS');
}

console.log('--- TEST 3: Multiplayer z botami >= 2 i czysty PvP (0 botow) licza uczciwie ---');
{
  resetAll();
  const rankedCtx = { isMultiplayer: true, botDifficulty: 'medium', botCount: 4, hasOtherHumanPlayer: true, localPlayer: window.player };
  const purePvpCtx = { isMultiplayer: true, botDifficulty: 'easy', botCount: 0, hasOtherHumanPlayer: true, localPlayer: window.player };
  assert.strictEqual(isRankedStatsEligible(rankedCtx), true);
  assert.strictEqual(isRankedStatsEligible({ isMultiplayer: true, botDifficulty: 3, botCount: 2 }), true);
  assert.strictEqual(isRankedStatsEligible(purePvpCtx), true, 'Czysty PvP z 0 botow musi byc dopuszczony niezaleznie od ustawienia botow');

  // 2 zabojstwa zywego gracza, 1 zabojstwo bota, 1 zgon od zywego gracza
  recordKill({ id: 'p_a', peerId: 'p_a', isRemote: true, isBot: false }, 1, rankedCtx);
  recordKill({ id: 'p_b', peerId: 'p_b', isRemote: true, isBot: false }, 1, purePvpCtx);
  recordKill({ id: 'bot_m1', isBot: true }, 1, rankedCtx);
  // Proba samozabojstwa / trafienia siebie nie powinna podbic playerKills ani pvpDeaths
  recordKill({ victim: { id: 'local_p', peerId: 'local_p', isRemote: false, isBot: false }, targetType: 'PLAYER' }, 1, rankedCtx);
  recordDeath({ killer: window.player, localPlayer: window.player }, rankedCtx);
  recordDeath({ killer: { id: 'p_a', peerId: 'p_a', isRemote: true, isBot: false }, localPlayer: window.player }, rankedCtx);

  // Zgon od bota (nawet na poziomie 2+) oraz od zagrozenia / samobojstwa NIE zwieksza pvpDeaths!
  recordDeath({ killer: { id: 'bot_m1', isBot: true }, localPlayer: window.player }, rankedCtx);
  recordDeath({ killer: null, isHazard: true, localPlayer: window.player }, rankedCtx);
  recordDeath(1, rankedCtx);

  // Wygrana z zywym graczem + przegrana z zywym graczem
  recordMatchResult('WIN', rankedCtx);
  recordMatchResult('LOSS', purePvpCtx);

  // Samotny pokoj MP z samymi botami NIE nabija wygranych ani WIN%
  const soloMpCtx = { isMultiplayer: true, botDifficulty: 'hard', botCount: 5, hasOtherHumanPlayer: false };
  recordMatchResult('WIN', soloMpCtx);

  const s = getPlayerStatsSummary();
  assert.strictEqual(s.playerKills, 2, 'playerKills powinno wynosic 2');
  assert.strictEqual(s.botKills, 1, 'botKills powinno wynosic 1');
  assert.strictEqual(s.pvpDeaths, 1, 'pvpDeaths powinno wynosic 1 (bez bota/hazarda/samobojstwa)');
  assert.strictEqual(s.pvpMatches, 2, 'pvpMatches powinno wynosic 2 (samotny pokoj MP z botami pominiety)');
  assert.strictEqual(s.pvpWins, 1);
  assert.strictEqual(s.pvpLosses, 1);
  assert.strictEqual(s.pvpKdRatio, '2.00', 'K/D powinno wynosic 2/1 = 2.00');
  assert.strictEqual(s.winRate, '50%', 'WIN% powinno wynosic 50%');
  console.log('PASS');
}

console.log('--- TEST 4: K/D przy 0 zgonow PvP i >= 1 meczu PvP oraz bez meczow ---');
{
  resetAll();
  const ctx = { isMultiplayer: true, botDifficulty: 2, botCount: 2, hasOtherHumanPlayer: true, localPlayer: window.player };
  recordKill({ id: 'p_1', peerId: 'p_1', isRemote: true, isBot: false }, 1, ctx);
  recordKill({ id: 'p_2', peerId: 'p_2', isRemote: true, isBot: false }, 1, ctx);
  recordKill({ id: 'p_3', peerId: 'p_3', isRemote: true, isBot: false }, 1, ctx);
  assert.strictEqual(getPlayerStatsSummary().pvpKdRatio, '-', 'Bez pvpDeaths i bez pvpMatches wyswietlamy -');
  recordMatchResult('WIN', ctx);
  assert.strictEqual(getPlayerStatsSummary().pvpKdRatio, '3.00', 'Przy pvpDeaths=0, pvpMatches>0 i playerKills=3 -> 3.00');
  assert.strictEqual(getPlayerStatsSummary().winRate, '100%');
  console.log('PASS');
}

console.log('--- TEST 5: Migracja starego zapisu daje czyste - bez 0.02, 57.00 i NaN ---');
{
  resetAll();
  storage.set('fragball_player_stats_v1', JSON.stringify({
    playerKills: 57,
    botKills: 6623,
    deaths: 3550,
    wins: 155,
    losses: 37,
    matches: 192
  }));
  const s = getPlayerStatsSummary();
  assert.strictEqual(s.playerKills, 57);
  assert.strictEqual(s.botKills, 6623);
  assert.strictEqual(s.pvpDeaths, 0);
  assert.strictEqual(s.pvpMatches, 0);
  assert.strictEqual(s.pvpWins, 0);
  assert.strictEqual(s.pvpLosses, 0);
  assert.strictEqual(s.pvpKdRatio, '-', 'Stary zapis nie moze pokazywac 0.02 ani 57.00');
  assert.strictEqual(s.kdRatio, '-');
  assert.strictEqual(s.winRate, '-', 'Stary zapis bez pvpMatches nie moze pokazywac winRate');
  assert.ok(!String(s.pvpKdRatio).includes('NaN'));
  assert.ok(!String(s.winRate).includes('NaN'));

  // Reset zeruje wszystkie pola pvp*
  const afterReset = resetPlayerStats();
  assert.strictEqual(afterReset.pvpDeaths, 0);
  assert.strictEqual(afterReset.pvpWins, 0);
  assert.strictEqual(afterReset.pvpLosses, 0);
  assert.strictEqual(afterReset.pvpMatches, 0);
  assert.strictEqual(getPlayerStats().playerKills, 0);
  console.log('PASS');
}

console.log('--- TEST 6: Live buildCurrentMatchStatsContext wykrywa easy bot w pokoju prywatnym ---');
{
  resetAll();
  globalThis.window.wsState = {
    connected: true,
    status: 'in_game',
    visibility: 'private',
    botDifficulty: 'easy',
    socketId: 'local_p',
    playersCount: 2,
    roomPlayers: [{ id: 'local_p', isBot: false }, { id: 'p_2', isBot: false }]
  };
  globalThis.window.getActiveBots = () => [{ active: true, isBot: true, difficulty: 'easy' }];
  assert.strictEqual(isRankedStatsEligible(), false, 'Prywatny MP z botami easy musi zwracac false');

  globalThis.window.wsState.botDifficulty = 'medium';
  globalThis.window.getActiveBots = () => [{ active: true, isBot: true, difficulty: 'medium' }];
  assert.strictEqual(isRankedStatsEligible(), true, 'Prywatny MP z botami medium musi zwracac true');

  globalThis.window.wsState.botDifficulty = 'medium';
  globalThis.window.getActiveBots = () => [{ active: true, isBot: true, difficulty: 'easy' }];
  assert.strictEqual(isRankedStatsEligible(), false, 'Nawet przy desyncu aktywny bot easy musi blokowac liczenie');
  console.log('PASS');
}

console.log('--- TEST 7: Czyste etykiety jednowyrazowe 2x4 w index.html ---');
{
  const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
  const cardMatch = html.match(/id="menu-player-card"[\s\S]*?<\/div>\s*<\/div>/);
  assert.ok(cardMatch, 'Brak sekcji #menu-player-card w index.html');
  const labels = [...cardMatch[0].matchAll(/class="stat-mini-lbl">([^<]+)</g)].map(m => m[1].trim());
  assert.deepStrictEqual(
    labels,
    ['K/D', 'GRACZE', 'BOTY', 'ZGONY', 'WIN%', 'WYGRANE', 'PORAŻKI', 'MECZE'],
    `Oczekiwano czystych jednowyrazowych etykiet 2x4, otrzymano: ${JSON.stringify(labels)}`
  );
  console.log('PASS');
}

console.log('\n[SUKCES] Wszystkie testy test-fair-pvp-stats.js przeszly!');
