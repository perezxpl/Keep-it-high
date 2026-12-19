// =========================================================================
// JS/SHOP/STATE.JS - STAN SKLEPU I LOKALNEGO EKWIPUNKU
// Wspoldzielony stan wylacznie jako wlasciwosci obiektu shopState (brak export let)
// =========================================================================

import { SHOP_CATALOG, getShopItemById } from './catalog.js';

export const SHOP_STORAGE_KEY = 'kih_shop_state_v1';

export const shopState = {
  isInitialized: false,
  isOpen: false,
  activeCategory: 'ALL',
  selectedItemId: SHOP_CATALOG[0].id,
  ownedIds: [],
  equipped: {
    WINGS: null,
    BOOTS: null,
    EFFECT: null
  },
  checkoutStatus: 'idle', // 'idle' | 'pending' | 'success' | 'cancelled' | 'error'
  checkoutMessage: '',
  lastTransaction: null
};

function getSafeStorage(storageOverride) {
  if (storageOverride) return storageOverride;
  if (typeof localStorage !== 'undefined') return localStorage;
  return null;
}

function sanitizeOwnedIds(rawList) {
  if (!Array.isArray(rawList)) return [];
  const valid = [];
  for (let i = 0; i < rawList.length; i++) {
    const id = String(rawList[i] || '').trim();
    if (getShopItemById(id) && !valid.includes(id)) {
      valid.push(id);
    }
  }
  return valid;
}

function sanitizeEquipped(rawEq, ownedIds) {
  const clean = { WINGS: null, BOOTS: null, EFFECT: null };
  if (!rawEq || typeof rawEq !== 'object') return clean;
  for (const cat of ['WINGS', 'BOOTS', 'EFFECT']) {
    const id = rawEq[cat] ? String(rawEq[cat]).trim() : null;
    if (id && ownedIds.includes(id)) {
      const item = getShopItemById(id);
      if (item && item.category === cat) {
        clean[cat] = id;
      }
    }
  }
  return clean;
}

export function loadShopState(storageOverride = null) {
  const storage = getSafeStorage(storageOverride);
  if (!storage || typeof storage.getItem !== 'function') return shopState;
  try {
    const raw = storage.getItem(SHOP_STORAGE_KEY);
    if (!raw) return shopState;
    const parsed = JSON.parse(raw);
    const owned = sanitizeOwnedIds(parsed?.ownedIds);
    shopState.ownedIds = owned;
    shopState.equipped = sanitizeEquipped(parsed?.equipped, owned);
    if (parsed?.selectedItemId && getShopItemById(parsed.selectedItemId)) {
      shopState.selectedItemId = parsed.selectedItemId;
    }
  } catch (_) {}
  return shopState;
}

export function saveShopState(storageOverride = null) {
  const storage = getSafeStorage(storageOverride);
  if (!storage || typeof storage.setItem !== 'function') return false;
  try {
    storage.setItem(SHOP_STORAGE_KEY, JSON.stringify({
      ownedIds: shopState.ownedIds,
      equipped: shopState.equipped,
      selectedItemId: shopState.selectedItemId
    }));
    return true;
  } catch (_) {
    return false;
  }
}

export function isItemOwned(itemId) {
  return shopState.ownedIds.includes(String(itemId || ''));
}

export function isItemEquipped(itemId) {
  const item = getShopItemById(itemId);
  if (!item) return false;
  return shopState.equipped[item.category] === item.id;
}

export function unlockShopItem(itemId, storageOverride = null) {
  const item = getShopItemById(itemId);
  if (!item) return false;
  if (!shopState.ownedIds.includes(item.id)) {
    shopState.ownedIds.push(item.id);
    saveShopState(storageOverride);
  }
  return true;
}

export function equipShopItem(itemId, storageOverride = null) {
  const item = getShopItemById(itemId);
  if (!item || !isItemOwned(item.id)) return false;
  shopState.equipped[item.category] = item.id;
  saveShopState(storageOverride);
  return true;
}

export function unequipShopItem(itemId, storageOverride = null) {
  const item = getShopItemById(itemId);
  if (!item) return false;
  if (shopState.equipped[item.category] === item.id) {
    shopState.equipped[item.category] = null;
    saveShopState(storageOverride);
    return true;
  }
  return false;
}

export function toggleEquipShopItem(itemId, storageOverride = null) {
  if (isItemEquipped(itemId)) {
    return unequipShopItem(itemId, storageOverride);
  }
  return equipShopItem(itemId, storageOverride);
}

export function resetShopInventory(storageOverride = null) {
  shopState.ownedIds = [];
  shopState.equipped = { WINGS: null, BOOTS: null, EFFECT: null };
  shopState.checkoutStatus = 'idle';
  shopState.checkoutMessage = '';
  shopState.lastTransaction = null;
  saveShopState(storageOverride);
}

export function getEquippedShopCosmetics() {
  return {
    wingsId: shopState.equipped.WINGS || null,
    bootsId: shopState.equipped.BOOTS || null,
    effectId: shopState.equipped.EFFECT || null
  };
}

/**
 * Synchronizuje zalozone kosmetyki legendarne na obiekcie gracza (zero zmian statystyk/hitboxa).
 * Przez customVisuals trafia automatycznie do p_state / init_sync w Multiplayer.
 */
export function syncShopCosmeticsToPlayer(targetPlayer = (typeof window !== 'undefined' ? window.player : null)) {
  if (!targetPlayer || targetPlayer.isZombie) return null;
  if (!targetPlayer.customVisuals || typeof targetPlayer.customVisuals !== 'object') {
    targetPlayer.customVisuals = {};
  }
  const eq = getEquippedShopCosmetics();
  targetPlayer.customVisuals.jetpackSkin = eq.wingsId;
  targetPlayer.customVisuals.bootsSkin = eq.bootsId;
  targetPlayer.customVisuals.trailEffect = eq.effectId;
  targetPlayer._visualsDirty = true;
  return eq;
}
