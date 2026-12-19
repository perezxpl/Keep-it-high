// =========================================================================
// JS/SHOP/UI.JS - INTERFEJS SKLEPU LEGENDARNEGO (INDUSTRIAL HAZARD + GOLD)
// Cala tresc generowana dynamicznie w #shop-screen (nie obciaza index.html)
// ZERO emotikonow, ZERO backdrop-filter, pelne inline SVG
// =========================================================================

import { playUiClick, playUiHover } from '../audio/index.js';
import {
  SHOP_CATALOG,
  SHOP_CATEGORIES,
  getShopItemById,
  getShopItemsByCategory,
  formatShopPrice
} from './catalog.js';
import {
  shopState,
  isItemOwned,
  isItemEquipped,
  toggleEquipShopItem,
  syncShopCosmeticsToPlayer
} from './state.js';
import { requestPurchase, paymentConfig } from './service.js';

function getItemArtworkSvg(iconType, size = 76) {
  const s = size;
  if (iconType === 'angel_wings') {
    return (
      `<svg class="shop-item-svg" viewBox="0 0 128 96" width="${s}" height="${Math.round(s * 0.75)}" aria-hidden="true">` +
      `<path d="M62 46 C44 18, 18 14, 8 24 C16 32, 24 38, 30 44 C18 44, 12 48, 10 56 C22 54, 34 52, 42 54 C30 62, 24 70, 26 78 C40 70, 52 62, 62 56 Z" fill="#fef9c3" stroke="#facc15" stroke-width="2.4" stroke-linejoin="round"/>` +
      `<path d="M66 46 C84 18, 110 14, 120 24 C112 32, 104 38, 98 44 C110 44, 116 48, 118 56 C106 54, 94 52, 86 54 C98 62, 104 70, 102 78 C88 70, 76 62, 66 56 Z" fill="#fef9c3" stroke="#facc15" stroke-width="2.4" stroke-linejoin="round"/>` +
      `<path d="M58 44 L64 38 L70 44 L64 62 Z" fill="#f59e0b" stroke="#ffffff" stroke-width="1.4"/>` +
      `<line x1="20" y1="28" x2="54" y2="48" stroke="#f59e0b" stroke-width="1.6" stroke-opacity="0.7"/>` +
      `<line x1="108" y1="28" x2="74" y2="48" stroke="#f59e0b" stroke-width="1.6" stroke-opacity="0.7"/>` +
      `</svg>`
    );
  }
  if (iconType === 'obsidian_cyber_wings') {
    return (
      `<svg class="shop-item-svg" viewBox="0 0 128 96" width="${s}" height="${Math.round(s * 0.75)}" aria-hidden="true">` +
      `<polygon points="60,46 14,18 6,34 32,48 12,58 24,72 58,56" fill="#181b24" stroke="#ff8a00" stroke-width="2.4" stroke-linejoin="round"/>` +
      `<polygon points="68,46 114,18 122,34 96,48 116,58 104,72 70,56" fill="#181b24" stroke="#ff8a00" stroke-width="2.4" stroke-linejoin="round"/>` +
      `<line x1="18" y1="28" x2="54" y2="46" stroke="#facc15" stroke-width="2.2"/>` +
      `<line x1="110" y1="28" x2="74" y2="46" stroke="#facc15" stroke-width="2.2"/>` +
      `<polygon points="58,40 64,34 70,40 64,66" fill="#272c38" stroke="#facc15" stroke-width="1.8"/>` +
      `<rect x="61" y="42" width="6" height="14" fill="#ff8a00"/>` +
      `</svg>`
    );
  }
  if (iconType === 'hermes_boots') {
    return (
      `<svg class="shop-item-svg" viewBox="0 0 128 96" width="${s}" height="${Math.round(s * 0.75)}" aria-hidden="true">` +
      `<path d="M52 24 H76 V54 L98 62 Q106 66 106 76 H44 V56 L52 46 Z" fill="#1f2430" stroke="#facc15" stroke-width="2.5" stroke-linejoin="round"/>` +
      `<rect x="44" y="72" width="62" height="8" fill="#f59e0b" stroke="#fef08a" stroke-width="1.4"/>` +
      `<path d="M52 38 C32 22, 16 24, 12 34 C22 36, 30 40, 38 44 C26 46, 20 52, 22 60 C34 56, 44 52, 52 48 Z" fill="#fde68a" stroke="#f59e0b" stroke-width="2" stroke-linejoin="round"/>` +
      `<line x1="56" y1="36" x2="72" y2="36" stroke="#facc15" stroke-width="2"/>` +
      `<line x1="56" y1="45" x2="72" y2="45" stroke="#facc15" stroke-width="2"/>` +
      `</svg>`
    );
  }
  return (
    `<svg class="shop-item-svg" viewBox="0 0 128 96" width="${s}" height="${Math.round(s * 0.75)}" aria-hidden="true">` +
    `<path d="M64 12 C80 30, 96 42, 92 64 C88 80, 76 86, 64 86 C52 86, 40 80, 36 64 C32 42, 48 30, 64 12 Z" fill="#f97316" stroke="#facc15" stroke-width="2.2"/>` +
    `<path d="M64 28 C74 42, 82 52, 78 66 C75 76, 70 80, 64 80 C58 80, 53 76, 50 66 C46 52, 54 42, 64 28 Z" fill="#facc15"/>` +
    `<path d="M64 44 C69 54, 72 60, 70 68 C68 73, 66 75, 64 75 C62 75, 60 73, 58 68 C56 60, 59 54, 64 44 Z" fill="#fffbeb"/>` +
    `<rect x="24" y="54" width="6" height="6" fill="#facc15"/>` +
    `<rect x="98" y="42" width="5" height="5" fill="#f97316"/>` +
    `<rect x="86" y="20" width="4" height="4" fill="#fef08a"/>` +
    `</svg>`
  );
}

function getShopContainer() {
  if (typeof document === 'undefined') return null;
  return document.getElementById('shop-screen');
}

function closeShopScreen() {
  playUiClick();
  if (typeof window !== 'undefined' && typeof window.setGameState === 'function') {
    const prev = window.GAME_STATE?.previous;
    const target = (prev && prev !== 'SHOP' && prev !== 'PLAYING') ? prev : 'MENU';
    window.setGameState(target);
  }
}

export function renderShopUI() {
  const root = getShopContainer();
  if (!root) return;

  const filteredItems = getShopItemsByCategory(shopState.activeCategory);
  let selectedItem = getShopItemById(shopState.selectedItemId);
  if (!selectedItem || !filteredItems.some((i) => i.id === selectedItem.id)) {
    selectedItem = filteredItems[0] || SHOP_CATALOG[0];
    shopState.selectedItemId = selectedItem.id;
  }

  const ownedCount = shopState.ownedIds.length;
  const totalCount = SHOP_CATALOG.length;
  const selectedOwned = isItemOwned(selectedItem.id);
  const selectedEquipped = isItemEquipped(selectedItem.id);
  const providerLabel = paymentConfig.provider === 'sandbox'
    ? 'TRYB PODGLĄDU // STRIPE READY'
    : 'SKLEP ONLINE';

  const tabsHtml = SHOP_CATEGORIES.map((cat) => {
    const active = shopState.activeCategory === cat.id ? ' active' : '';
    return `<button type="button" class="shop-cat-btn${active}" data-shop-cat="${cat.id}">${cat.label}</button>`;
  }).join('');

  const cardsHtml = filteredItems.map((item) => {
    const owned = isItemOwned(item.id);
    const equipped = isItemEquipped(item.id);
    const selected = item.id === selectedItem.id;
    const statusText = equipped ? 'ZAŁOŻONE' : (owned ? 'POSIADANE' : formatShopPrice(item.pricePln, item.currency));
    const statusCls = equipped ? 'is-equipped' : (owned ? 'is-owned' : 'is-price');
    return `
      <button type="button" class="shop-item-card${selected ? ' selected' : ''}${equipped ? ' equipped' : ''}" data-shop-item="${item.id}" style="--shop-accent:${item.accentColor};">
        <div class="shop-card-top">
          <span class="shop-rarity-tag">${item.badgeText}</span>
          <span class="shop-slot-tag">${item.mobilityLabel}</span>
        </div>
        <div class="shop-card-art">
          ${getItemArtworkSvg(item.iconType, 86)}
        </div>
        <div class="shop-card-bottom">
          <span class="shop-card-name">${item.name}</span>
          <span class="shop-card-status ${statusCls}">${statusText}</span>
        </div>
      </button>
    `;
  }).join('');

  let ctaLabel = `KUP ZA ${formatShopPrice(selectedItem.pricePln, selectedItem.currency)}`;
  if (paymentConfig.provider === 'sandbox' && !selectedOwned) {
    ctaLabel = `ODBLOKUJ (PODGLĄD) // ${formatShopPrice(selectedItem.pricePln, selectedItem.currency)}`;
  } else if (selectedEquipped) {
    ctaLabel = 'ZDEJMIJ';
  } else if (selectedOwned) {
    ctaLabel = 'ZAŁÓŻ';
  }

  const ctaClass = selectedEquipped ? 'shop-cta-btn is-secondary' : 'shop-cta-btn is-primary';
  const statusBanner = shopState.checkoutMessage
    ? `<div class="shop-status-banner status-${shopState.checkoutStatus}">${shopState.checkoutMessage}</div>`
    : '';

  root.innerHTML = `
    <div class="shop-shell">
      <header class="shop-header">
        <div class="shop-title-group">
          <span class="shop-eyebrow">MAD OPS // PRZEDMIOTY LEGENDARNE</span>
          <h2 class="shop-title">SKLEP</h2>
        </div>
        <div class="shop-header-meta">
          <span class="shop-owned-pill">POSIADANE: ${ownedCount} / ${totalCount}</span>
          <span class="shop-provider-pill">${providerLabel}</span>
          <button type="button" class="shop-back-btn" id="shop-close-btn">POWRÓT</button>
        </div>
      </header>

      <div class="shop-body">
        <section class="shop-catalog-col">
          <div class="shop-cats-bar" id="shop-cats-bar">${tabsHtml}</div>
          <div class="shop-cards-grid" id="shop-cards-grid">${cardsHtml}</div>
        </section>

        <aside class="shop-detail-col" style="--shop-accent:${selectedItem.accentColor};">
          <div class="shop-detail-top">
            <span class="shop-rarity-tag">${selectedItem.badgeText}</span>
            <span class="shop-slot-tag">${selectedItem.mobilityLabel}</span>
          </div>
          <div class="shop-detail-stage">
            ${getItemArtworkSvg(selectedItem.iconType, 168)}
          </div>
          <div class="shop-detail-info">
            <h3 class="shop-detail-name">${selectedItem.name}</h3>
            <p class="shop-detail-desc">${selectedItem.description}</p>
            <div class="shop-detail-specs">
              <div class="shop-spec-cell">
                <span class="shop-spec-lbl">KATEGORIA</span>
                <span class="shop-spec-val">${selectedItem.category}</span>
              </div>
              <div class="shop-spec-cell">
                <span class="shop-spec-lbl">CENA</span>
                <span class="shop-spec-val is-gold">${selectedOwned ? 'POSIADANE' : formatShopPrice(selectedItem.pricePln, selectedItem.currency)}</span>
              </div>
            </div>
            ${statusBanner}
            <button type="button" class="${ctaClass}" id="shop-primary-cta" data-item-id="${selectedItem.id}">
              ${ctaLabel}
            </button>
            <div class="shop-footnote">Etap 1/2: podgląd i lokalny ekwipunek. Płatności Stripe + Supabase oraz efekty w meczu pojawią się w Etapie 2.</div>
          </div>
        </aside>
      </div>
    </div>
  `;

  // Podpiecie zdarzen
  const closeBtn = root.querySelector('#shop-close-btn');
  if (closeBtn) {
    closeBtn.addEventListener('mouseenter', () => playUiHover());
    closeBtn.addEventListener('click', closeShopScreen);
  }

  root.querySelectorAll('[data-shop-cat]').forEach((btn) => {
    btn.addEventListener('mouseenter', () => playUiHover());
    btn.addEventListener('click', () => {
      playUiClick();
      shopState.activeCategory = btn.getAttribute('data-shop-cat') || 'ALL';
      shopState.checkoutMessage = '';
      renderShopUI();
    });
  });

  root.querySelectorAll('[data-shop-item]').forEach((btn) => {
    btn.addEventListener('mouseenter', () => playUiHover());
    btn.addEventListener('click', () => {
      playUiClick();
      shopState.selectedItemId = btn.getAttribute('data-shop-item') || SHOP_CATALOG[0].id;
      shopState.checkoutMessage = '';
      renderShopUI();
    });
  });

  const ctaBtn = root.querySelector('#shop-primary-cta');
  if (ctaBtn) {
    ctaBtn.addEventListener('mouseenter', () => playUiHover());
    ctaBtn.addEventListener('click', async () => {
      playUiClick();
      const id = ctaBtn.getAttribute('data-item-id');
      if (!id) return;
      if (isItemOwned(id)) {
        const wasEq = isItemEquipped(id);
        toggleEquipShopItem(id);
        syncShopCosmeticsToPlayer();
        shopState.checkoutStatus = 'success';
        shopState.checkoutMessage = wasEq
          ? `Zdjęto przedmiot: ${selectedItem.name}.`
          : `Założono przedmiot: ${selectedItem.name}.`;
        renderShopUI();
        return;
      }
      ctaBtn.disabled = true;
      await requestPurchase(id);
      syncShopCosmeticsToPlayer();
      renderShopUI();
    });
  }
}
