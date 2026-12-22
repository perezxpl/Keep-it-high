// =========================================================================
// JS/SHOP/STATE.JS - STAN SKLEPU, NOWYCH SLOTOW I ZESTAWOW (BUNDLES)
// Wspoldzielony stan wylacznie jako wlasciwosci obiektu shopState (brak export let)
// Pelna kompatybilnosc wsteczna ze starym zapisem localStorage (WINGS/BOOTS/EFFECT)
// =========================================================================

import {
  SHOP_CATALOG,
  SHOP_BUNDLES,
  getShopItemById,
  getShopBundleById,
  getShopEntryById
} from './catalog.js';

export const SHOP_STORAGE_KEY = 'kih_shop_state_v1';

const EQUIP_SLOTS = ['jetpackSkin', 'bootsSkin', 'effectSkin', 'headSkin', 'killFxSkin', 'tracerSkin'];

function createEmptyEquipped() {
  return {
    jetpackSkin: null,
    bootsSkin: null,
    effectSkin: null,
    headSkin: null,
    killFxSkin: null,
    tracerSkin: null
  };
}

export const shopState = {
  isInitialized: false,
  isOpen: false,
  activeCategory: 'ALL',
  selectedItemId: SHOP_BUNDLES[0]?.id || SHOP_CATALOG[0].id,
  ownedIds: [],
  equipped: createEmptyEquipped(),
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
  const clean = createEmptyEquipped();
  if (!rawEq || typeof rawEq !== 'object') return clean;

  // Kompatybilnosc wsteczna: stare klucze WINGS / BOOTS / EFFECT -> nowe klucze slotow
  const legacyMap = {
    WINGS: 'jetpackSkin',
    BOOTS: 'bootsSkin',
    EFFECT: 'effectSkin',
    HEAD: 'headSkin',
    KILL_FX: 'killFxSkin',
    TRACER: 'tracerSkin'
  };

  const candidates = {};
  for (const [oldKey, slotKey] of Object.entries(legacyMap)) {
    if (rawEq[oldKey]) candidates[slotKey] = rawEq[oldKey];
  }
  for (const slotKey of EQUIP_SLOTS) {
    if (rawEq[slotKey] !== undefined && rawEq[slotKey] !== null) {
      candidates[slotKey] = rawEq[slotKey];
    }
  }

  for (const slotKey of EQUIP_SLOTS) {
    const id = candidates[slotKey] ? String(candidates[slotKey]).trim() : null;
    if (id && ownedIds.includes(id)) {
      const item = getShopItemById(id);
      if (item && item.equipSlot === slotKey) {
        clean[slotKey] = id;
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
    if (parsed?.selectedItemId && getShopEntryById(parsed.selectedItemId)) {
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
  const bundle = getShopBundleById(itemId);
  if (bundle) return isBundleOwned(bundle.id);
  return shopState.ownedIds.includes(String(itemId || ''));
}

export function isBundleOwned(bundleId) {
  const bundle = getShopBundleById(bundleId);
  if (!bundle || !Array.isArray(bundle.itemIds) || bundle.itemIds.length === 0) return false;
  for (let i = 0; i < bundle.itemIds.length; i++) {
    if (!shopState.ownedIds.includes(bundle.itemIds[i])) return false;
  }
  return true;
}

export function getBundleOwnedCount(bundleId) {
  const bundle = getShopBundleById(bundleId);
  if (!bundle) return 0;
  let count = 0;
  for (let i = 0; i < bundle.itemIds.length; i++) {
    if (shopState.ownedIds.includes(bundle.itemIds[i])) count++;
  }
  return count;
}

export function isItemEquipped(itemId) {
  const bundle = getShopBundleById(itemId);
  if (bundle) return isBundleFullyEquipped(bundle.id);
  const item = getShopItemById(itemId);
  if (!item || !item.equipSlot) return false;
  return shopState.equipped[item.equipSlot] === item.id;
}

export function isBundleFullyEquipped(bundleId) {
  const bundle = getShopBundleById(bundleId);
  if (!bundle || !isBundleOwned(bundle.id)) return false;
  for (let i = 0; i < bundle.itemIds.length; i++) {
    if (!isItemEquipped(bundle.itemIds[i])) return false;
  }
  return true;
}

export function unlockShopItem(itemId, storageOverride = null) {
  const bundle = getShopBundleById(itemId);
  if (bundle) return unlockShopBundle(bundle.id, storageOverride);
  const item = getShopItemById(itemId);
  if (!item) return false;
  if (!shopState.ownedIds.includes(item.id)) {
    shopState.ownedIds.push(item.id);
    saveShopState(storageOverride);
  }
  return true;
}

export function unlockShopBundle(bundleId, storageOverride = null) {
  const bundle = getShopBundleById(bundleId);
  if (!bundle) return false;
  let changed = false;
  for (let i = 0; i < bundle.itemIds.length; i++) {
    const id = bundle.itemIds[i];
    if (getShopItemById(id) && !shopState.ownedIds.includes(id)) {
      shopState.ownedIds.push(id);
      changed = true;
    }
  }
  if (changed) saveShopState(storageOverride);
  return true;
}

export function equipShopItem(itemId, storageOverride = null) {
  const bundle = getShopBundleById(itemId);
  if (bundle) return equipShopBundle(bundle.id, storageOverride);
  const item = getShopItemById(itemId);
  if (!item || !item.equipSlot || !isItemOwned(item.id)) return false;
  shopState.equipped[item.equipSlot] = item.id;
  saveShopState(storageOverride);
  return true;
}

export function equipShopBundle(bundleId, storageOverride = null) {
  const bundle = getShopBundleById(bundleId);
  if (!bundle) return false;
  let equippedAny = false;
  for (let i = 0; i < bundle.itemIds.length; i++) {
    const item = getShopItemById(bundle.itemIds[i]);
    if (item && item.equipSlot && shopState.ownedIds.includes(item.id)) {
      shopState.equipped[item.equipSlot] = item.id;
      equippedAny = true;
    }
  }
  if (equippedAny) saveShopState(storageOverride);
  return equippedAny;
}

export function unequipShopItem(itemId, storageOverride = null) {
  const bundle = getShopBundleById(itemId);
  if (bundle) {
    let changed = false;
    for (let i = 0; i < bundle.itemIds.length; i++) {
      const item = getShopItemById(bundle.itemIds[i]);
      if (item && item.equipSlot && shopState.equipped[item.equipSlot] === item.id) {
        shopState.equipped[item.equipSlot] = null;
        changed = true;
      }
    }
    if (changed) saveShopState(storageOverride);
    return changed;
  }
  const item = getShopItemById(itemId);
  if (!item || !item.equipSlot) return false;
  if (shopState.equipped[item.equipSlot] === item.id) {
    shopState.equipped[item.equipSlot] = null;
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
  shopState.equipped = createEmptyEquipped();
  shopState.checkoutStatus = 'idle';
  shopState.checkoutMessage = '';
  shopState.lastTransaction = null;
  saveShopState(storageOverride);
}

export function getEquippedShopCosmetics() {
  const eq = shopState.equipped;
  return {
    // Klucze wstecznie kompatybilne
    wingsId: eq.jetpackSkin || null,
    bootsId: eq.bootsSkin || null,
    effectId: eq.effectSkin || null,
    headId: eq.headSkin || null,
    killFxId: eq.killFxSkin || null,
    tracerId: eq.tracerSkin || null,
    // Kanoniczne nazwy slotow
    jetpackSkin: eq.jetpackSkin || null,
    bootsSkin: eq.bootsSkin || null,
    effectSkin: eq.effectSkin || null,
    headSkin: eq.headSkin || null,
    killFxSkin: eq.killFxSkin || null,
    tracerSkin: eq.tracerSkin || null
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
  targetPlayer.customVisuals.jetpackSkin = eq.jetpackSkin;
  targetPlayer.customVisuals.bootsSkin = eq.bootsSkin;
  targetPlayer.customVisuals.trailEffect = eq.effectSkin;
  targetPlayer.customVisuals.headSkin = eq.headSkin;
  targetPlayer.customVisuals.killFxSkin = eq.killFxSkin;
  targetPlayer.customVisuals.tracerSkin = eq.tracerSkin;
  targetPlayer._visualsDirty = true;
  return eq;
}
