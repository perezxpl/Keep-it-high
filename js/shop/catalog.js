// =========================================================================
// JS/SHOP/CATALOG.JS - KATALOG PRZEDMIOTOW LEGENDARNYCH MAD OPS
// Czyste polskie etykiety, indywidualny spotlight i zero emotikonow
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
    categoryLabel: 'SKRZYDŁA',
    mobilitySlot: 'jetpack',
    mobilityLabel: 'ZAMIENNIK JETPACKA',
    shortSlotLabel: 'JETPACK',
    rarity: 'LEGENDARY',
    pricePln: 19.99,
    currency: 'PLN',
    badgeText: 'LEGENDARNY',
    description: 'Animowane skrzydła z biało-złotych piór zastępujące standardowy jetpack. Zostawiają świetlistą smugę w locie.',
    accentColor: '#f5c451',
    secondaryColor: '#fff3c4',
    spotlightColor: 'rgba(255, 232, 168, 0.22)',
    iconType: 'angel_wings',
    iconUrl: './assets/shop/icon_angel_wings.webp'
  }),
  Object.freeze({
    id: 'obsidian_cyber_wings',
    name: 'SKRZYDŁA UPADŁEGO',
    category: 'WINGS',
    categoryLabel: 'SKRZYDŁA',
    mobilitySlot: 'jetpack',
    mobilityLabel: 'ZAMIENNIK JETPACKA',
    shortSlotLabel: 'JETPACK',
    rarity: 'LEGENDARY',
    pricePln: 19.99,
    currency: 'PLN',
    badgeText: 'LEGENDARNY',
    description: 'Taktyczne skrzydła z ciemnego obsydianu o ostrych segmentowanych ostrzach i bursztynowym ciągu energetycznym.',
    accentColor: '#ff5c18',
    secondaryColor: '#ff9d2e',
    spotlightColor: 'rgba(255, 92, 24, 0.24)',
    iconType: 'obsidian_cyber_wings',
    iconUrl: './assets/shop/icon_obsidian_wings.webp'
  }),
  Object.freeze({
    id: 'hermes_boots',
    name: 'BUTY HERMESA',
    category: 'BOOTS',
    categoryLabel: 'BUTY',
    mobilitySlot: 'rocketBoots',
    mobilityLabel: 'MOBILNOŚĆ NAZIEMNA',
    shortSlotLabel: 'BUTY',
    rarity: 'LEGENDARY',
    pricePln: 19.99,
    currency: 'PLN',
    badgeText: 'LEGENDARNY',
    description: 'Legendarny styl mobilności naziemnej. Złote skrzydełka przy kostkach i świetlista smuga prędkości przy zrywie.',
    accentColor: '#f5c451',
    secondaryColor: '#fde68a',
    spotlightColor: 'rgba(245, 196, 81, 0.24)',
    iconType: 'hermes_boots',
    iconUrl: './assets/shop/icon_hermes_boots.webp'
  }),
  Object.freeze({
    id: 'phoenix_trail',
    name: 'PLAZMA FENIKSA',
    category: 'EFFECT',
    categoryLabel: 'EFEKT',
    mobilitySlot: 'any',
    mobilityLabel: 'EFEKT BOJOWY',
    shortSlotLabel: 'EFEKT',
    rarity: 'LEGENDARY',
    pricePln: 12.99,
    currency: 'PLN',
    badgeText: 'LEGENDARNY',
    description: 'Unikalny efekt złotego żaru przy wybiciu oraz wyróżniony bursztynowo-złoty baner eliminacji w killfeedzie.',
    accentColor: '#ff7614',
    secondaryColor: '#facc15',
    spotlightColor: 'rgba(255, 118, 20, 0.26)',
    iconType: 'phoenix_trail',
    iconUrl: './assets/shop/icon_phoenix_trail.webp'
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
