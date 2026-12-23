// =========================================================================
// JS/SHOP/INDEX.JS - PUBLICZNA FASADA PODSYSTEMU SKLEPU I WYZWAN KOSTIUMOWYCH
// =========================================================================

import {
  SHOP_CATALOG,
  SHOP_BUNDLES,
  SHOP_CATEGORIES,
  getShopItemById,
  isValidCostumeSkin,
  isValidShopSkinForSlot,
  getShopBundleById,
  getShopEntryById,
  getBundleItems,
  getShopItemsByCategory,
  formatShopPrice
} from './catalog.js';
import {
  SHOP_STORAGE_KEY,
  shopState,
  loadShopState,
  saveShopState,
  isItemOwned,
  getItemUnlockSource,
  isItemEarnedByChallenge,
  isBundleOwned,
  getBundleOwnedCount,
  isItemEquipped,
  isBundleFullyEquipped,
  unlockShopItem,
  unlockShopBundle,
  equipShopItem,
  equipShopBundle,
  unequipShopItem,
  toggleEquipShopItem,
  resetShopInventory,
  getEquippedShopCosmetics,
  syncShopCosmeticsToPlayer
} from './state.js';
import {
  COSTUME_CHALLENGES_STORAGE_KEY,
  MELEE_CHALLENGE_WEAPONS,
  COSTUME_CHALLENGES,
  costumeChallengeState,
  getChallengeById,
  getChallengeByItemId,
  isFairChallengeContext,
  isMeleeOrTomahawkWeapon,
  loadCostumeChallenges,
  saveCostumeChallenges,
  getChallengeStatusForItem,
  recordCostumeMatchWin,
  recordCostumeMeleeKill,
  recordCostumeJuggernautCall,
  advanceCostumeChallengesHalfwayForDev,
  resetCostumeChallenges
} from './challenges.js';
import {
  paymentConfig,
  registerPaymentAdapter,
  requestPurchase,
  syncEntitlementsFromRemote
} from './service.js';
import { renderShopUI, stopShopPreviewLoop } from './ui.js';

export function initShop() {
  if (!shopState.isInitialized) {
    loadShopState();
    loadCostumeChallenges();
    shopState.isInitialized = true;
  }
  syncShopCosmeticsToPlayer();
  return shopState;
}

export function openShop() {
  initShop();
  shopState.isOpen = true;
  const root = typeof document !== 'undefined' ? document.getElementById('shop-screen') : null;
  if (root) {
    root.classList.remove('screen-hidden');
    root.style.display = 'flex';
  }
  renderShopUI();
}

export function closeShop() {
  shopState.isOpen = false;
  stopShopPreviewLoop();
  const root = typeof document !== 'undefined' ? document.getElementById('shop-screen') : null;
  if (root) {
    root.classList.add('screen-hidden');
    root.style.display = 'none';
  }
}

export function isShopOpen() {
  return !!shopState.isOpen;
}

if (typeof window !== 'undefined') {
  window.madOpsShop = {
    getCatalog: () => SHOP_CATALOG,
    getBundles: () => SHOP_BUNDLES,
    getChallenges: () => COSTUME_CHALLENGES,
    getChallengeStatus: getChallengeStatusForItem,
    getEquipped: getEquippedShopCosmetics,
    isOwned: isItemOwned,
    getUnlockSource: getItemUnlockSource,
    isBundleOwned,
    advanceChallengesForDev: () => {
      const res = advanceCostumeChallengesHalfwayForDev();
      syncShopCosmeticsToPlayer();
      if (shopState.isOpen) renderShopUI();
      return res;
    },
    equipBundle: (id) => {
      const ok = equipShopBundle(id);
      syncShopCosmeticsToPlayer();
      if (shopState.isOpen) renderShopUI();
      return ok;
    },
    registerPaymentAdapter,
    resetInventory: () => {
      resetShopInventory();
      resetCostumeChallenges();
      syncShopCosmeticsToPlayer();
      if (shopState.isOpen) renderShopUI();
    }
  };
}

export {
  SHOP_CATALOG,
  SHOP_BUNDLES,
  SHOP_CATEGORIES,
  SHOP_STORAGE_KEY,
  COSTUME_CHALLENGES_STORAGE_KEY,
  MELEE_CHALLENGE_WEAPONS,
  COSTUME_CHALLENGES,
  shopState,
  costumeChallengeState,
  paymentConfig,
  getShopItemById,
  isValidCostumeSkin,
  isValidShopSkinForSlot,
  getShopBundleById,
  getShopEntryById,
  getBundleItems,
  getShopItemsByCategory,
  formatShopPrice,
  loadShopState,
  saveShopState,
  isItemOwned,
  getItemUnlockSource,
  isItemEarnedByChallenge,
  isBundleOwned,
  getBundleOwnedCount,
  isItemEquipped,
  isBundleFullyEquipped,
  unlockShopItem,
  unlockShopBundle,
  equipShopItem,
  equipShopBundle,
  unequipShopItem,
  toggleEquipShopItem,
  resetShopInventory,
  getEquippedShopCosmetics,
  syncShopCosmeticsToPlayer,
  getChallengeById,
  getChallengeByItemId,
  isFairChallengeContext,
  isMeleeOrTomahawkWeapon,
  loadCostumeChallenges,
  saveCostumeChallenges,
  getChallengeStatusForItem,
  recordCostumeMatchWin,
  recordCostumeMeleeKill,
  recordCostumeJuggernautCall,
  advanceCostumeChallengesHalfwayForDev,
  resetCostumeChallenges,
  registerPaymentAdapter,
  requestPurchase,
  syncEntitlementsFromRemote,
  renderShopUI
};
