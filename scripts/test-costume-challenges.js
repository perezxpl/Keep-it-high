// =========================================================================
// TEST-COSTUME-CHALLENGES.JS
// Weryfikacja systemu 3 legendarnych kostiumow, wyzwan fair PvP, kompatybilnosci
// wstecznej localStorage oraz walidacji synchronizacji MP.
// =========================================================================

import assert from 'node:assert';

const storage = new Map();
globalThis.localStorage = {
  getItem: (k) => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => { storage.set(k, String(v)); },
  removeItem: (k) => { storage.delete(k); }
};
globalThis.window = globalThis;
globalThis.window.location = { search: '' };
globalThis.window.player = { id: 'local_p', peerId: 'local_p', isBot: false, isRemote: false, customVisuals: {} };

const {
  SHOP_STORAGE_KEY,
  loadShopState,
  resetShopInventory,
  isItemOwned,
  isItemEarnedByChallenge,
  getItemUnlockSource,
  equipShopItem,
  getEquippedShopCosmetics,
  syncShopCosmeticsToPlayer
} = await import('../js/shop/state.js');
const {
  isValidCostumeSkin,
  getShopItemById,
  getShopBundleById
} = await import('../js/shop/catalog.js');
const {
  COSTUME_CHALLENGES_STORAGE_KEY,
  loadCostumeChallenges,
  resetCostumeChallenges,
  getChallengeStatusForItem,
  isMeleeOrTomahawkWeapon,
  recordCostumeMatchWin,
  recordCostumeMeleeKill,
  recordCostumeJuggernautCall,
  advanceCostumeChallengesHalfwayForDev
} = await import('../js/shop/challenges.js');
const { requestPurchase } = await import('../js/shop/service.js');

function resetAll() {
  storage.clear();
  globalThis.window.location = { search: '' };
  globalThis.window.isMenuShowcase = false;
  resetShopInventory();
  resetCostumeChallenges();
}

const FAIR_MP_CTX = {
  isMultiplayer: true,
  botDifficulty: 2,
  botCount: 4,
  hasOtherHumanPlayer: true,
  localPlayer: globalThis.window.player
};

console.log('--- TEST 1: Kompatybilnosc wsteczna starego zapisu localStorage (bez costumeSkin i unlockSources) ---');
{
  resetAll();
  storage.set(SHOP_STORAGE_KEY, JSON.stringify({
    ownedIds: ['angel_wings', 'hermes_boots'],
    equipped: { jetpackSkin: 'angel_wings', bootsSkin: 'hermes_boots' }
  }));
  loadShopState();
  const eq = getEquippedShopCosmetics();
  assert.strictEqual(eq.jetpackSkin, 'angel_wings');
  assert.strictEqual(eq.bootsSkin, 'hermes_boots');
  assert.strictEqual(eq.costumeSkin, null);
  assert.strictEqual(isItemOwned('costume_seraphim'), false);
  assert.strictEqual(isValidCostumeSkin('costume_seraphim'), true);
  assert.strictEqual(isValidCostumeSkin('costume_cyber_ronin'), true);
  assert.strictEqual(isValidCostumeSkin('costume_reaper_ghost'), true);
  assert.strictEqual(isValidCostumeSkin('fake_costume'), false);
  console.log('PASS');
}

console.log('--- TEST 2: Bramka uczciwosci blokuje offline, boty easy, brak ludzi oraz ?aiTest=1 ---');
{
  resetAll();
  const offlineCtx = { isMultiplayer: false, botDifficulty: 3, botCount: 5, hasOtherHumanPlayer: false };
  const easyCtx = { isMultiplayer: true, botDifficulty: 1, botCount: 4, hasOtherHumanPlayer: true };
  const soloMpCtx = { isMultiplayer: true, botDifficulty: 2, botCount: 4, hasOtherHumanPlayer: false };

  assert.strictEqual(recordCostumeMatchWin(offlineCtx).updated, false);
  assert.strictEqual(recordCostumeMatchWin(easyCtx).updated, false);
  assert.strictEqual(recordCostumeMatchWin(soloMpCtx).updated, false);
  assert.strictEqual(recordCostumeMeleeKill('KNIFE', { isBot: true }, offlineCtx).updated, false);
  assert.strictEqual(recordCostumeMeleeKill('TOMAHAWK', { isBot: true }, easyCtx).updated, false);
  assert.strictEqual(recordCostumeJuggernautCall(offlineCtx).updated, false);

  // ?aiTest=1 musi blokowac nawet uczciwy kontekst MP
  globalThis.window.location = { search: '?arena=4&aiTest=1' };
  assert.strictEqual(recordCostumeMatchWin(FAIR_MP_CTX).updated, false);
  assert.strictEqual(recordCostumeMeleeKill('MACHETE', { isBot: false, isRemote: true }, FAIR_MP_CTX).updated, false);
  assert.strictEqual(recordCostumeJuggernautCall(FAIR_MP_CTX).updated, false);
  globalThis.window.location = { search: '' };

  assert.strictEqual(getChallengeStatusForItem('costume_seraphim').current, 0);
  assert.strictEqual(getChallengeStatusForItem('costume_cyber_ronin').current, 0);
  assert.strictEqual(getChallengeStatusForItem('costume_reaper_ghost').current, 0);
  console.log('PASS');
}

console.log('--- TEST 3: Lista broni bialych/Tomahawk + wykluczenie zombie + auto-unlock ZDOBYTO W WALCE ---');
{
  resetAll();
  for (const w of ['KNIFE', 'MACHETE', 'AXE', 'NANO_SABER', 'TOMAHAWK']) {
    assert.strictEqual(isMeleeOrTomahawkWeapon(w), true);
  }
  assert.strictEqual(isMeleeOrTomahawkWeapon('AK47'), false);
  assert.strictEqual(isMeleeOrTomahawkWeapon('GLOCK'), false);

  // Zombie i bron palna nie naliczaja wyzwania CYBER-RONIN
  assert.strictEqual(recordCostumeMeleeKill('KNIFE', { isZombie: true }, FAIR_MP_CTX).updated, false);
  assert.strictEqual(recordCostumeMeleeKill('AK47', { isRemote: true }, FAIR_MP_CTX).updated, false);

  // 5 wezwan JUGGERNAUT odblokowuje ZNIWIARZ z unlockSources = 'challenge'
  for (let i = 0; i < 4; i++) {
    const r = recordCostumeJuggernautCall(FAIR_MP_CTX);
    assert.strictEqual(r.updated, true);
    assert.strictEqual(r.unlocked, false);
  }
  const finalJug = recordCostumeJuggernautCall(FAIR_MP_CTX);
  assert.strictEqual(finalJug.unlocked, true);
  assert.strictEqual(isItemOwned('costume_reaper_ghost'), true);
  assert.strictEqual(isItemEarnedByChallenge('costume_reaper_ghost'), true);
  assert.strictEqual(getItemUnlockSource('costume_reaper_ghost'), 'challenge');

  // Persystencja w localStorage
  assert.ok(storage.has(COSTUME_CHALLENGES_STORAGE_KEY));
  loadCostumeChallenges();
  assert.strictEqual(getChallengeStatusForItem('costume_reaper_ghost').current, 5);
  console.log('PASS');
}

console.log('--- TEST 4: Zakup natychmiastowy zapisuje zrodlo purchase, a DEV +50% odblokowuje w 2 klikniecia ---');
{
  resetAll();
  const buyRes = await requestPurchase('costume_seraphim');
  assert.strictEqual(buyRes.ok, true);
  assert.strictEqual(isItemOwned('costume_seraphim'), true);
  assert.strictEqual(getItemUnlockSource('costume_seraphim'), 'purchase');
  assert.strictEqual(getEquippedShopCosmetics().costumeSkin, 'costume_seraphim');

  syncShopCosmeticsToPlayer(globalThis.window.player);
  assert.strictEqual(globalThis.window.player.customVisuals.costumeSkin, 'costume_seraphim');

  // 1. klikniecie DEV -> polowa celu, jeszcze nie odblokowuje cyber_ronin / reaper_ghost
  advanceCostumeChallengesHalfwayForDev();
  assert.strictEqual(getChallengeStatusForItem('costume_cyber_ronin').current, 25);
  assert.strictEqual(isItemOwned('costume_cyber_ronin'), false);
  // 2. klikniecie DEV -> pelny cel i odblokowanie jako 'challenge'
  advanceCostumeChallengesHalfwayForDev();
  assert.strictEqual(getChallengeStatusForItem('costume_cyber_ronin').current, 50);
  assert.strictEqual(isItemOwned('costume_cyber_ronin'), true);
  assert.strictEqual(isItemEarnedByChallenge('costume_cyber_ronin'), true);
  assert.strictEqual(equipShopItem('costume_cyber_ronin'), true);
  syncShopCosmeticsToPlayer(globalThis.window.player);
  assert.strictEqual(globalThis.window.player.customVisuals.costumeSkin, 'costume_cyber_ronin');
  console.log('PASS');
}

console.log('--- TEST 5: ZESTAW SERAFINA (4w1: kostium SERAFIN + Skrzydla Serafina + Aureola Serafina + Buty Serafina) ---');
{
  resetAll();
  const wings = getShopItemById('angel_wings');
  const halo = getShopItemById('archangel_halo');
  const boots = getShopItemById('hermes_boots');
  const bundle = getShopBundleById('bundle_archangel');

  assert.strictEqual(wings?.name, 'SKRZYDŁA SERAFINA');
  assert.strictEqual(halo?.name, 'AUREOLA SERAFINA');
  assert.strictEqual(boots?.name, 'BUTY SERAFINA');
  assert.strictEqual(bundle?.name, 'ZESTAW SERAFINA');
  assert.deepStrictEqual(bundle?.itemIds, ['costume_seraphim', 'angel_wings', 'archangel_halo', 'hermes_boots']);
  assert.strictEqual(bundle?.pricePln, 59.99);
  assert.strictEqual(bundle?.regularPricePln, 79.96);
  assert.strictEqual(bundle?.discountLabel, '-25%');

  const res = await requestPurchase('bundle_archangel');
  assert.strictEqual(res.ok, true);
  assert.strictEqual(isItemOwned('bundle_archangel'), true);
  assert.strictEqual(isItemOwned('costume_seraphim'), true);
  assert.strictEqual(isItemOwned('angel_wings'), true);
  assert.strictEqual(isItemOwned('archangel_halo'), true);
  assert.strictEqual(isItemOwned('hermes_boots'), true);

  const eq = getEquippedShopCosmetics();
  assert.strictEqual(eq.costumeSkin, 'costume_seraphim');
  assert.strictEqual(eq.jetpackSkin, 'angel_wings');
  assert.strictEqual(eq.headSkin, 'archangel_halo');
  assert.strictEqual(eq.bootsSkin, 'hermes_boots');

  syncShopCosmeticsToPlayer(globalThis.window.player);
  assert.strictEqual(globalThis.window.player.customVisuals.costumeSkin, 'costume_seraphim');
  assert.strictEqual(globalThis.window.player.customVisuals.jetpackSkin, 'angel_wings');
  assert.strictEqual(globalThis.window.player.customVisuals.headSkin, 'archangel_halo');
  assert.strictEqual(globalThis.window.player.customVisuals.bootsSkin, 'hermes_boots');
  console.log('PASS');
}

console.log('--- TEST 6: ZESTAW CYBER-RONINA i ZESTAW ZNIWIARZA (pelne pakiety 4w1 + nowe skrzydla, aureole i buty) ---');
{
  resetAll();
  const roninBundle = getShopBundleById('bundle_cyber_ronin');
  const reaperBundle = getShopBundleById('bundle_reaper_ghost');

  assert.strictEqual(roninBundle?.name, 'ZESTAW CYBER-RONINA');
  assert.deepStrictEqual(roninBundle?.itemIds, ['costume_cyber_ronin', 'obsidian_cyber_wings', 'ronin_halo', 'ronin_boots']);
  assert.strictEqual(roninBundle?.pricePln, 59.99);
  assert.strictEqual(roninBundle?.regularPricePln, 79.96);

  assert.strictEqual(reaperBundle?.name, 'ZESTAW ŻNIWIARZA');
  assert.deepStrictEqual(reaperBundle?.itemIds, ['costume_reaper_ghost', 'reaper_wings', 'reaper_halo', 'reaper_boots']);
  assert.strictEqual(reaperBundle?.pricePln, 63.99);
  assert.strictEqual(reaperBundle?.regularPricePln, 84.96);

  assert.strictEqual(getShopItemById('obsidian_cyber_wings')?.name, 'SKRZYDŁA CYBER-RONINA');
  assert.strictEqual(getShopItemById('ronin_halo')?.name, 'AUREOLA CYBER-RONINA');
  assert.strictEqual(getShopItemById('ronin_boots')?.name, 'BUTY CYBER-RONINA');
  assert.strictEqual(getShopItemById('reaper_wings')?.name, 'SKRZYDŁA ŻNIWIARZA');
  assert.strictEqual(getShopItemById('reaper_halo')?.name, 'AUREOLA ŻNIWIARZA');
  assert.strictEqual(getShopItemById('reaper_boots')?.name, 'BUTY ŻNIWIARZA');

  // Zakup i zalozenie ZESTAWU CYBER-RONINA
  const buyRonin = await requestPurchase('bundle_cyber_ronin');
  assert.strictEqual(buyRonin.ok, true);
  assert.strictEqual(isItemOwned('bundle_cyber_ronin'), true);
  syncShopCosmeticsToPlayer(globalThis.window.player);
  assert.strictEqual(globalThis.window.player.customVisuals.costumeSkin, 'costume_cyber_ronin');
  assert.strictEqual(globalThis.window.player.customVisuals.jetpackSkin, 'obsidian_cyber_wings');
  assert.strictEqual(globalThis.window.player.customVisuals.headSkin, 'ronin_halo');
  assert.strictEqual(globalThis.window.player.customVisuals.bootsSkin, 'ronin_boots');

  // Zakup i zalozenie ZESTAWU ZNIWIARZA
  const buyReaper = await requestPurchase('bundle_reaper_ghost');
  assert.strictEqual(buyReaper.ok, true);
  assert.strictEqual(isItemOwned('bundle_reaper_ghost'), true);
  syncShopCosmeticsToPlayer(globalThis.window.player);
  assert.strictEqual(globalThis.window.player.customVisuals.costumeSkin, 'costume_reaper_ghost');
  assert.strictEqual(globalThis.window.player.customVisuals.jetpackSkin, 'reaper_wings');
  assert.strictEqual(globalThis.window.player.customVisuals.headSkin, 'reaper_halo');
  assert.strictEqual(globalThis.window.player.customVisuals.bootsSkin, 'reaper_boots');
  console.log('PASS');
}

console.log('ALL COSTUME CHALLENGE TESTS PASSED');

