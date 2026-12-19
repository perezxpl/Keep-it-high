// =========================================================================
// JS/SHOP/SERVICE.JS - WARSTWA ABSTRAKCJI PLATNOSCI (STRIPE + SUPABASE READY)
// Etap 1/2: lokalny adapter sandbox bez prawdziwych kluczy ani pobierania oplat.
// W Etapie 2 wystarczy zarejestrowac adapter Stripe/Supabase przez registerPaymentAdapter().
// =========================================================================

import { getShopItemById } from './catalog.js';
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
 * Uruchamia zakup przedmiotu przez aktywny adapter (sandbox lub docelowy Stripe + Supabase).
 */
export async function requestPurchase(itemId) {
  const item = getShopItemById(itemId);
  if (!item) {
    shopState.checkoutStatus = 'error';
    shopState.checkoutMessage = 'Nie znaleziono przedmiotu w katalogu.';
    return { ok: false, status: 'error', reason: 'NOT_FOUND' };
  }

  if (isItemOwned(item.id)) {
    shopState.checkoutStatus = 'success';
    shopState.checkoutMessage = 'Ten przedmiot znajduje się już w Twoim ekwipunku.';
    return { ok: true, status: 'already_owned', itemId: item.id };
  }

  shopState.checkoutStatus = 'pending';
  shopState.checkoutMessage = 'Przetwarzanie transakcji...';

  if (paymentConfig.customAdapter && typeof paymentConfig.customAdapter.purchase === 'function') {
    try {
      const result = await paymentConfig.customAdapter.purchase(item);
      if (result && result.ok) {
        unlockShopItem(item.id);
        equipShopItem(item.id);
        shopState.checkoutStatus = 'success';
        shopState.checkoutMessage = result.message || `Odblokowano i założono: ${item.name}`;
        shopState.lastTransaction = {
          itemId: item.id,
          provider: paymentConfig.provider,
          txId: result.txId || null,
          at: Date.now()
        };
        return { ok: true, status: 'completed', itemId: item.id };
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

  // Adapter sandbox (Etap 1/2): lokalne odblokowanie bez obciążania konta
  unlockShopItem(item.id);
  equipShopItem(item.id);
  shopState.checkoutStatus = 'success';
  shopState.checkoutMessage = `Tryb podglądu (Sandbox): odblokowano i założono ${item.name}.`;
  shopState.lastTransaction = {
    itemId: item.id,
    provider: 'sandbox',
    txId: `sandbox_${item.id}_${Date.now()}`,
    at: Date.now()
  };

  return { ok: true, status: 'completed', provider: 'sandbox', itemId: item.id };
}

/**
 * Punkt integracji pod przyszłą synchronizację uprawnień z bazy Supabase.
 */
export async function syncEntitlementsFromRemote() {
  if (paymentConfig.customAdapter && typeof paymentConfig.customAdapter.fetchEntitlements === 'function') {
    const ids = await paymentConfig.customAdapter.fetchEntitlements();
    if (Array.isArray(ids)) {
      ids.forEach((id) => unlockShopItem(id));
      return { ok: true, count: ids.length };
    }
  }
  return { ok: true, provider: 'sandbox', count: shopState.ownedIds.length };
}
