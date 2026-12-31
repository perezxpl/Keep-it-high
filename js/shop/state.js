// =========================================================================
// JS/SHOP/STATE.JS - STAN SKLEPU, SLOTOW (W TYM KOSTIUMOW) I ZESTAWOW
// Wspoldzielony stan wylacznie jako wlasciwosci obiektu shopState (brak export let)
// Pelna kompatybilnosc wsteczna ze starym zapisem localStorage
// =========================================================================

import {
  SHOP_CATALOG,
  SHOP_BUNDLES,
  getShopItemById,
  getShopBundleById,
  getShopEntryById
} from './catalog.js';

export const SHOP_STORAGE_KEY = 'kih_shop_state_v1';

const EQUIP_SLOTS = ['jetpackSkin', 'bootsSkin', 'effectSkin', 'headSkin', 'costumeSkin', 'killFxSkin'];
const VALID_UNLOCK_SOURCES = { challenge: true, purchase: true, dev: true };

function createEmptyEquipped() {
  return {
    jetpackSkin: null,
    bootsSkin: null,
    effectSkin: null,
    headSkin: null,
    costumeSkin: null,
    killFxSkin: null
  };
}

export const shopState = {
  isInitialized: false,
  isOpen: false,
  activeCategory: 'ALL',
  selectedItemId: SHOP_BUNDLES[0]?.id || SHOP_CATALOG[0].id,
  ownedIds: [],
  unlockSources: {}, // { [itemId]: 'challenge' | 'purchase' | 'dev' }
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

function sanitizeUnlockSources(rawSources, ownedIds) {
  const clean = {};
  if (!rawSources || typeof rawSources !== 'object') return clean;
  for (let i = 0; i < ownedIds.length; i++) {
    const id = ownedIds[i];
    const src = rawSources[id];
    if (typeof src === 'string' && VALID_UNLOCK_SOURCES[src]) {
      clean[id] = src;
    }
  }
  return clean;
}

function sanitizeEquipped(rawEq, ownedIds) {
  const clean = createEmptyEquipped();
  if (!rawEq || typeof rawEq !== 'object') return clean;

  // Kompatybilnosc wsteczna: stare klucze WINGS / BOOTS / EFFECT / HEAD / COSTUME / KILL_FX -> nowe klucze slotow
  const legacyMap = {
    WINGS: 'jetpackSkin',
    BOOTS: 'bootsSkin',
    EFFECT: 'effectSkin',
    HEAD: 'headSkin',
    COSTUME: 'costumeSkin',
    KILL_FX: 'killFxSkin'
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
    shopState.unlockSources = sanitizeUnlockSources(parsed?.unlockSources, owned);
    shopState.equipped = sanitizeEquipped(parsed?.equipped, owned);
    if (parsed?.selectedItemId && getShopEntryById(parsed.selectedItemId)) {
      shopState.selectedItemId = parsed.selectedItemId;
    } else if (!getShopEntryById(shopState.selectedItemId)) {
      shopState.selectedItemId = SHOP_BUNDLES[0]?.id || SHOP_CATALOG[0].id;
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
      unlockSources: shopState.unlockSources,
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

export function getItemUnlockSource(itemId) {
  const key = String(itemId || '').trim();
  const src = shopState.unlockSources?.[key];
  return (typeof src === 'string' && VALID_UNLOCK_SOURCES[src]) ? src : null;
}

export function isItemEarnedByChallenge(itemId) {
  return getItemUnlockSource(itemId) === 'challenge';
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

export function unlockShopItem(itemId, storageOverride = null, source = null) {
  const bundle = getShopBundleById(itemId);
  if (bundle) return unlockShopBundle(bundle.id, storageOverride, source);
  const item = getShopItemById(itemId);
  if (!item) return false;

  const validSource = (typeof source === 'string' && VALID_UNLOCK_SOURCES[source]) ? source : null;
  let changed = false;
  if (!shopState.ownedIds.includes(item.id)) {
    shopState.ownedIds.push(item.id);
    if (validSource) {
      shopState.unlockSources[item.id] = validSource;
    }
    changed = true;
  } else if (validSource === 'challenge' && shopState.unlockSources[item.id] !== 'challenge') {
    // Jesli gracz wywalczyl przedmiot wyzwaniem, nadajemy prestizowa odznake ZDOBYTO W WALCE
    shopState.unlockSources[item.id] = 'challenge';
    changed = true;
  } else if (validSource && !shopState.unlockSources[item.id]) {
    shopState.unlockSources[item.id] = validSource;
    changed = true;
  }
  if (changed) saveShopState(storageOverride);
  return true;
}

export function unlockShopBundle(bundleId, storageOverride = null, source = null) {
  const bundle = getShopBundleById(bundleId);
  if (!bundle) return false;
  const validSource = (typeof source === 'string' && VALID_UNLOCK_SOURCES[source]) ? source : null;
  let changed = false;
  for (let i = 0; i < bundle.itemIds.length; i++) {
    const id = bundle.itemIds[i];
    if (getShopItemById(id)) {
      if (!shopState.ownedIds.includes(id)) {
        shopState.ownedIds.push(id);
        if (validSource) shopState.unlockSources[id] = validSource;
        changed = true;
      } else if (validSource && !shopState.unlockSources[id]) {
        shopState.unlockSources[id] = validSource;
        changed = true;
      }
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
  shopState.unlockSources = {};
  shopState.equipped = createEmptyEquipped();
  shopState.checkoutStatus = 'idle';
  shopState.checkoutMessage = '';
  shopState.lastTransaction = null;
  saveShopState(storageOverride);
}

const _equippedCosmeticsOut = {
  wingsId: null, bootsId: null, effectId: null, headId: null, costumeId: null, killFxId: null,
  jetpackSkin: null, bootsSkin: null, effectSkin: null, headSkin: null, costumeSkin: null, killFxSkin: null
};

export function getEquippedShopCosmetics() {
  const eq = shopState.equipped;
  const out = _equippedCosmeticsOut;
  out.wingsId = out.jetpackSkin = eq.jetpackSkin || null;
  out.bootsId = out.bootsSkin = eq.bootsSkin || null;
  out.effectId = out.effectSkin = eq.effectSkin || null;
  out.headId = out.headSkin = eq.headSkin || null;
  out.costumeId = out.costumeSkin = eq.costumeSkin || null;
  out.killFxId = out.killFxSkin = eq.killFxSkin || null;
  return out;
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
  targetPlayer.customVisuals.costumeSkin = eq.costumeSkin;
  targetPlayer.customVisuals.killFxSkin = eq.killFxSkin;
  delete targetPlayer.customVisuals.tracerSkin;
  targetPlayer._visualsDirty = true;
  if (typeof window !== 'undefined' && typeof window.refreshLobbyHeroPreview === 'function') {
    window.refreshLobbyHeroPreview();
  }
  return eq;
}
