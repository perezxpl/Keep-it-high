// =========================================================================
// JS/SHOP/CATALOG.JS - KATALOG PRZEDMIOTOW LEGENDARNYCH MAD OPS
// Etap 1/2: 4 unikalne pozycje z gotowoscia pod Stripe + Supabase
// ZERO EMOTIKONOW
// =========================================================================

export const SHOP_CATEGORIES = Object.freeze([
  Object.freeze({ id: 'ALL', label: 'WSZYSTKIE' }),
  Object.freeze({ id: 'WINGS', label: 'SKRZYDŁA' }),
  Object.freeze({ id: 'BOOTS', label: 'BUTY' }),
  Object.freeze({ id: 'EFFECT', label: 'EFEKTY' })
]);

export const SHOP_CATALOG = Object.freeze([
  Object.freeze({
    id: 'angel_wings',
    name: 'SKRZYDŁA ANIOŁA',
    category: 'WINGS',
    mobilitySlot: 'jetpack',
    mobilityLabel: 'SLOT: JETPACK',
    rarity: 'LEGENDARY',
    pricePln: 19.99,
    currency: 'PLN',
    badgeText: 'LEGENDARY',
    description: 'Legendarny zamiennik wizualny jetpacka. Animowane skrzydła z biało-złotą smugą piór.',
    accentColor: '#facc15',
    secondaryColor: '#fef08a',
    iconType: 'angel_wings'
  }),
  Object.freeze({
    id: 'obsidian_cyber_wings',
    name: 'SKRZYDŁA UPADŁEGO',
    category: 'WINGS',
    mobilitySlot: 'jetpack',
    mobilityLabel: 'SLOT: JETPACK',
    rarity: 'LEGENDARY',
    pricePln: 19.99,
    currency: 'PLN',
    badgeText: 'LEGENDARY',
    description: 'Taktyczne skrzydła z ciemnego obsydianu z bursztynowym ciągiem energetycznym.',
    accentColor: '#ff8a00',
    secondaryColor: '#f59e0b',
    iconType: 'obsidian_cyber_wings'
  }),
  Object.freeze({
    id: 'hermes_boots',
    name: 'BUTY HERMESA',
    category: 'BOOTS',
    mobilitySlot: 'rocketBoots',
    mobilityLabel: 'SLOT: ROCKET BOOTS',
    rarity: 'LEGENDARY',
    pricePln: 19.99,
    currency: 'PLN',
    badgeText: 'LEGENDARY',
    description: 'Legendarny styl mobilności naziemnej (zamiast jetpacka). Złote skrzydełka przy kostkach i świetlista smuga prędkości.',
    accentColor: '#fbbf24',
    secondaryColor: '#fde68a',
    iconType: 'hermes_boots'
  }),
  Object.freeze({
    id: 'phoenix_trail',
    name: 'PLAZMA FENIKSA',
    category: 'EFFECT',
    mobilitySlot: 'any',
    mobilityLabel: 'SLOT: DOWOLNY',
    rarity: 'LEGENDARY',
    pricePln: 12.99,
    currency: 'PLN',
    badgeText: 'LEGENDARY',
    description: 'Unikalny efekt żaru przy wybiciu i złoty akcent eliminacji w killfeedzie.',
    accentColor: '#f97316',
    secondaryColor: '#facc15',
    iconType: 'phoenix_trail'
  })
]);

export function getShopItemById(itemId) {
  const key = String(itemId || '').trim();
  for (let i = 0; i < SHOP_CATALOG.length; i++) {
    if (SHOP_CATALOG[i].id === key) return SHOP_CATALOG[i];
  }
  return null;
}

export function getShopItemsByCategory(categoryId = 'ALL') {
  const cat = String(categoryId || 'ALL').toUpperCase();
  if (cat === 'ALL') return SHOP_CATALOG;
  return SHOP_CATALOG.filter((item) => item.category === cat);
}

export function formatShopPrice(pricePln, currency = 'PLN') {
  const num = Number(pricePln) || 0;
  return `${num.toFixed(2).replace('.', ',')} ${currency}`;
}
