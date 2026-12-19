// =========================================================================
// JS/SHOP/INDEX.JS - PUBLICZNA FASADA PODSYSTEMU SKLEPU (ETAP 1/2)
// =========================================================================

import {
  SHOP_CATALOG,
  SHOP_CATEGORIES,
  getShopItemById,
  getShopItemsByCategory,
  formatShopPrice
} from './catalog.js';
import {
  SHOP_STORAGE_KEY,
  shopState,
  loadShopState,
  saveShopState,
  isItemOwned,
  isItemEquipped,
  unlockShopItem,
  equipShopItem,
  unequipShopItem,
  toggleEquipShopItem,
  resetShopInventory,
  getEquippedShopCosmetics,
  syncShopCosmeticsToPlayer
} from './state.js';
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
    getEquipped: getEquippedShopCosmetics,
    isOwned: isItemOwned,
    registerPaymentAdapter,
    resetInventory: () => {
      resetShopInventory();
      syncShopCosmeticsToPlayer();
      if (shopState.isOpen) renderShopUI();
    }
  };
}

export {
  SHOP_CATALOG,
  SHOP_CATEGORIES,
  SHOP_STORAGE_KEY,
  shopState,
  paymentConfig,
  getShopItemById,
  getShopItemsByCategory,
  formatShopPrice,
  loadShopState,
  saveShopState,
  isItemOwned,
  isItemEquipped,
  unlockShopItem,
  equipShopItem,
  unequipShopItem,
  toggleEquipShopItem,
  resetShopInventory,
  getEquippedShopCosmetics,
  syncShopCosmeticsToPlayer,
  registerPaymentAdapter,
  requestPurchase,
  syncEntitlementsFromRemote,
  renderShopUI
};
