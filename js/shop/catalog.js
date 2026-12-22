// =========================================================================
// JS/SHOP/CATALOG.JS - KATALOG PRZEDMIOTOW LEGENDARNYCH I ZESTAWOW MAD OPS
// Czyste polskie etykiety, indywidualny spotlight i zero emotikonow
// =========================================================================

export const SHOP_CATEGORIES = Object.freeze([
  Object.freeze({ id: 'ALL', label: 'WSZYSTKIE' }),
  Object.freeze({ id: 'BUNDLES', label: 'ZESTAWY' }),
  Object.freeze({ id: 'WINGS', label: 'SKRZYDŁA' }),
  Object.freeze({ id: 'HEAD', label: 'GŁOWA' }),
  Object.freeze({ id: 'BOOTS', label: 'BUTY' }),
  Object.freeze({ id: 'KILL_FX', label: 'ELIMINACJE' }),
  Object.freeze({ id: 'EFFECT', label: 'EFEKTY' })
]);

export const SHOP_CATALOG = Object.freeze([
  Object.freeze({
    id: 'angel_wings',
    name: 'SKRZYDŁA ANIOŁA',
    category: 'WINGS',
    categoryLabel: 'SKRZYDŁA',
    equipSlot: 'jetpackSkin',
    mobilitySlot: 'jetpack',
    mobilityLabel: 'ZAMIENNIK JETPACKA',
    shortSlotLabel: 'JETPACK',
    rarity: 'LEGENDARY',
    pricePln: 19.99,
    currency: 'PLN',
    badgeText: 'LEGENDARNY',
    description: 'Animowane skrzydła z biało-złotych piór zastępujące standardowy jetpack. Zostawiają świetlistą smugę piór w locie.',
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
    equipSlot: 'jetpackSkin',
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
    id: 'archangel_halo',
    name: 'AUREOLA ARCHANIOŁA',
    category: 'HEAD',
    categoryLabel: 'GŁOWA',
    equipSlot: 'headSkin',
    mobilitySlot: 'any',
    mobilityLabel: 'OZDOBA GŁOWY',
    shortSlotLabel: 'GŁOWA',
    rarity: 'LEGENDARY',
    pricePln: 14.99,
    currency: 'PLN',
    badgeText: 'LEGENDARNY',
    description: 'Lewitujący pierścień złotej energii nad hełmem operatora.',
    accentColor: '#f5c451',
    secondaryColor: '#fffbeb',
    spotlightColor: 'rgba(250, 204, 21, 0.25)',
    iconType: 'archangel_halo',
    iconUrl: './assets/shop/icon_archangel_halo.webp'
  }),
  Object.freeze({
    id: 'hermes_boots',
    name: 'BUTY HERMESA',
    category: 'BOOTS',
    categoryLabel: 'BUTY',
    equipSlot: 'bootsSkin',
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
    id: 'killfx_solar',
    name: 'SPOPIELENIE',
    category: 'KILL_FX',
    categoryLabel: 'ELIMINACJA',
    equipSlot: 'killFxSkin',
    mobilitySlot: 'any',
    mobilityLabel: 'EFEKT ELIMINACJI',
    shortSlotLabel: 'KILL FX',
    rarity: 'LEGENDARY',
    pricePln: 19.99,
    currency: 'PLN',
    badgeText: 'LEGENDARNY',
    description: 'Eliminacja rozbija cel w błysku złotego żaru i unoszącego się popiołu.',
    accentColor: '#ff8a00',
    secondaryColor: '#fef08a',
    spotlightColor: 'rgba(255, 138, 0, 0.26)',
    iconType: 'killfx_solar',
    iconUrl: './assets/shop/icon_killfx_solar.webp'
  }),
  Object.freeze({
    id: 'killfx_tesla',
    name: 'WYŁADOWANIE TESLI',
    category: 'KILL_FX',
    categoryLabel: 'ELIMINACJA',
    equipSlot: 'killFxSkin',
    mobilitySlot: 'any',
    mobilityLabel: 'EFEKT ELIMINACJI',
    shortSlotLabel: 'KILL FX',
    rarity: 'LEGENDARY',
    pricePln: 19.99,
    currency: 'PLN',
    badgeText: 'LEGENDARNY',
    description: 'Przy zabójstwie nad celem przeskakują ostre łuki elektryczne i iskry.',
    accentColor: '#22d3ee',
    secondaryColor: '#e0f2fe',
    spotlightColor: 'rgba(34, 211, 238, 0.24)',
    iconType: 'killfx_tesla',
    iconUrl: './assets/shop/icon_killfx_tesla.webp'
  }),
  Object.freeze({
    id: 'killfx_glitch',
    name: 'DEZINTEGRACJA GLITCH',
    category: 'KILL_FX',
    categoryLabel: 'ELIMINACJA',
    equipSlot: 'killFxSkin',
    mobilitySlot: 'any',
    mobilityLabel: 'EFEKT ELIMINACJI',
    shortSlotLabel: 'KILL FX',
    rarity: 'LEGENDARY',
    pricePln: 19.99,
    currency: 'PLN',
    badgeText: 'LEGENDARNY',
    description: 'Eliminacja rozkłada cel na cyfrowe piksele i cybernetyczne zakłócenia sygnału.',
    accentColor: '#d946ef',
    secondaryColor: '#22d3ee',
    spotlightColor: 'rgba(217, 70, 239, 0.24)',
    iconType: 'killfx_glitch',
    iconUrl: './assets/shop/icon_killfx_glitch.webp'
  }),
  Object.freeze({
    id: 'golden_tracers',
    name: 'ZŁOTE SMUGI',
    category: 'EFFECT',
    categoryLabel: 'POCISKI',
    equipSlot: 'tracerSkin',
    mobilitySlot: 'any',
    mobilityLabel: 'SMUGI POCISKÓW',
    shortSlotLabel: 'POCISKI',
    rarity: 'LEGENDARY',
    pricePln: 14.99,
    currency: 'PLN',
    badgeText: 'LEGENDARNY',
    description: 'Pociski wszystkich broni palnych ciągną świetliste złote smugi z jasnym grotem.',
    accentColor: '#facc15',
    secondaryColor: '#fffbeb',
    spotlightColor: 'rgba(250, 204, 21, 0.24)',
    iconType: 'golden_tracers',
    iconUrl: './assets/shop/icon_golden_tracers.webp'
  }),
  Object.freeze({
    id: 'phoenix_trail',
    name: 'PLAZMA FENIKSA',
    category: 'EFFECT',
    categoryLabel: 'EFEKT',
    equipSlot: 'effectSkin',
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

export const SHOP_BUNDLES = Object.freeze([
  Object.freeze({
    id: 'bundle_archangel',
    isBundle: true,
    name: 'ZESTAW ARCHANIOŁA',
    category: 'BUNDLES',
    categoryLabel: 'ZESTAW (4 ELEMENTY)',
    mobilityLabel: 'KOMPLET LEGENDARNY',
    shortSlotLabel: 'PAKIET 4w1',
    rarity: 'LEGENDARY',
    itemIds: Object.freeze(['angel_wings', 'archangel_halo', 'killfx_solar', 'golden_tracers']),
    pricePln: 49.99,
    regularPricePln: 69.96,
    discountLabel: '-29%',
    currency: 'PLN',
    badgeText: 'ZESTAW LEGENDARNY',
    description: 'Kompletny rynsztunek Archanioła: Skrzydła Anioła, Aureola Archanioła, efekt eliminacji Spopielenie oraz Złote Smugi pocisków.',
    accentColor: '#f5c451',
    secondaryColor: '#fffbeb',
    spotlightColor: 'rgba(255, 215, 102, 0.30)',
    iconType: 'bundle_archangel',
    iconUrl: './assets/shop/icon_bundle_archangel.webp'
  })
]);

export function getShopItemById(itemId) {
  const key = String(itemId || '').trim();
  for (let i = 0; i < SHOP_CATALOG.length; i++) {
    if (SHOP_CATALOG[i].id === key) return SHOP_CATALOG[i];
  }
  return null;
}

export function getShopBundleById(bundleId) {
  const key = String(bundleId || '').trim();
  for (let i = 0; i < SHOP_BUNDLES.length; i++) {
    if (SHOP_BUNDLES[i].id === key) return SHOP_BUNDLES[i];
  }
  return null;
}

export function getShopEntryById(entryId) {
  return getShopBundleById(entryId) || getShopItemById(entryId);
}

export function getBundleItems(bundleId) {
  const bundle = getShopBundleById(bundleId);
  if (!bundle) return [];
  return bundle.itemIds.map((id) => getShopItemById(id)).filter(Boolean);
}

export function getShopItemsByCategory(categoryId = 'ALL') {
  const cat = String(categoryId || 'ALL').toUpperCase();
  if (cat === 'BUNDLES') return [...SHOP_BUNDLES];
  if (cat === 'ALL') return [...SHOP_BUNDLES, ...SHOP_CATALOG];
  return SHOP_CATALOG.filter((item) => item.category === cat);
}

export function formatShopPrice(pricePln, currency = 'PLN') {
  const num = Number(pricePln) || 0;
  return `${num.toFixed(2).replace('.', ',')} ${currency}`;
}
