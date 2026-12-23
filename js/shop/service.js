// =========================================================================
// JS/SHOP/SERVICE.JS - WARSTWA ABSTRAKCJI PLATNOSCI (STRIPE + SUPABASE READY)
// Obsluguje pojedyncze przedmioty oraz zestawy (bundles).
// =========================================================================

import { getShopEntryById } from './catalog.js';
import {
  shopState,
  isItemOwned,
  unlockShopItem,
  equipShopItem
} from './state.js';

export const paymentConfig = {
  provider: 'sandbox', // 'sandbox' | 'stripe_supabase'
  checkoutEndpoint: null,
  supabaseTable: 'player_entitlements',
  customAdapter: null
};

export function registerPaymentAdapter(adapter) {
  if (adapter && typeof adapter.purchase === 'function') {
    paymentConfig.customAdapter = adapter;
    paymentConfig.provider = adapter.name || 'stripe_supabase';
    return true;
  }
  paymentConfig.customAdapter = null;
  paymentConfig.provider = 'sandbox';
  return false;
}

/**
 * Uruchamia zakup przedmiotu lub zestawu przez aktywny adapter.
 */
export async function requestPurchase(entryId) {
  const entry = getShopEntryById(entryId);
  if (!entry) {
    shopState.checkoutStatus = 'error';
    shopState.checkoutMessage = 'Nie znaleziono pozycji w katalogu.';
    return { ok: false, status: 'error', reason: 'NOT_FOUND' };
  }

  if (isItemOwned(entry.id)) {
    shopState.checkoutStatus = 'success';
    shopState.checkoutMessage = entry.isBundle
      ? 'Posiadasz już wszystkie elementy tego zestawu.'
      : 'Ten przedmiot znajduje się już w Twoim ekwipunku.';
    return { ok: true, status: 'already_owned', itemId: entry.id };
  }

  shopState.checkoutStatus = 'pending';
  shopState.checkoutMessage = 'Przetwarzanie transakcji...';

  if (paymentConfig.customAdapter && typeof paymentConfig.customAdapter.purchase === 'function') {
    try {
      const result = await paymentConfig.customAdapter.purchase(entry);
      if (result && result.ok) {
        unlockShopItem(entry.id, null, 'purchase');
        equipShopItem(entry.id);
        shopState.checkoutStatus = 'success';
        shopState.checkoutMessage = result.message || `Odblokowano i założono: ${entry.name}.`;
        shopState.lastTransaction = {
          itemId: entry.id,
          isBundle: !!entry.isBundle,
          provider: paymentConfig.provider,
          txId: result.txId || null,
          at: Date.now()
        };
        return { ok: true, status: 'completed', itemId: entry.id };
      }
      const cancelled = result?.status === 'cancelled';
      shopState.checkoutStatus = cancelled ? 'cancelled' : 'error';
      shopState.checkoutMessage = result?.message || (cancelled ? 'Transakcja została anulowana.' : 'Błąd transakcji.');
      return { ok: false, status: shopState.checkoutStatus, reason: result?.reason || 'DECLINED' };
    } catch (err) {
      shopState.checkoutStatus = 'error';
      shopState.checkoutMessage = 'Błąd połączenia z bramką płatności.';
      return { ok: false, status: 'error', error: String(err) };
    }
  }

  // Lokalny zakup natychmiastowy (do czasu podpiecia produkcyjnej bramki)
  unlockShopItem(entry.id, null, 'purchase');
  equipShopItem(entry.id);
  shopState.checkoutStatus = 'success';
  shopState.checkoutMessage = entry.isBundle
    ? `Odblokowano i założono cały zestaw: ${entry.name}.`
    : `Odblokowano i założono: ${entry.name}.`;
  shopState.lastTransaction = {
    itemId: entry.id,
    isBundle: !!entry.isBundle,
    provider: 'sandbox',
    txId: `sandbox_${entry.id}_${Date.now()}`,
    at: Date.now()
  };

  return { ok: true, status: 'completed', provider: 'sandbox', itemId: entry.id };
}

/**
 * Punkt integracji pod przyszłą synchronizację uprawnień z bazy.
 */
export async function syncEntitlementsFromRemote() {
  if (paymentConfig.customAdapter && typeof paymentConfig.customAdapter.fetchEntitlements === 'function') {
    const ids = await paymentConfig.customAdapter.fetchEntitlements();
    if (Array.isArray(ids)) {
      ids.forEach((id) => unlockShopItem(id, null, 'purchase'));
      return { ok: true, count: ids.length };
    }
  }
  return { ok: true, provider: 'sandbox', count: shopState.ownedIds.length };
}
