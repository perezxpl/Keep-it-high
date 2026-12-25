// =========================================================================
// JS/SHOP/CATALOG.JS - KATALOG PRZEDMIOTOW LEGENDARNYCH, KOSTIUMOW I ZESTAWOW
// Czyste polskie etykiety, indywidualny spotlight i zero emotikonow
// =========================================================================

export const SHOP_CATEGORIES = Object.freeze([
  Object.freeze({ id: 'ALL', label: 'WSZYSTKIE' }),
  Object.freeze({ id: 'BUNDLES', label: 'ZESTAWY' }),
  Object.freeze({ id: 'COSTUME', label: 'KOSTIUMY' }),
  Object.freeze({ id: 'WINGS', label: 'SKRZYDŁA' }),
  Object.freeze({ id: 'BOOTS', label: 'BUTY' }),
  Object.freeze({ id: 'KILL_FX', label: 'ELIMINACJE' }),
  Object.freeze({ id: 'EFFECT', label: 'EFEKTY' })
]);

export const SHOP_CATALOG = Object.freeze([
  Object.freeze({
    id: 'costume_seraphim',
    name: 'SERAFIN',
    category: 'COSTUME',
    categoryLabel: 'KOSTIUM',
    equipSlot: 'costumeSkin',
    mobilitySlot: 'any',
    mobilityLabel: 'PEŁNY STRÓJ OPERATORA',
    shortSlotLabel: 'KOSTIUM',
    rarity: 'LEGENDARY',
    pricePln: 24.99,
    currency: 'PLN',
    badgeText: 'LEGENDARNY',
    challengeId: 'seraphim_wins',
    description: 'Biało-złoty egzopancerz ceramiczny ze skrzydlatym hełmem bojowym Serafina, złotym diademem i rdzeniem energetycznym.',
    accentColor: '#f5c451',
    secondaryColor: '#edeae0',
    spotlightColor: 'rgba(255, 232, 168, 0.24)',
    iconType: 'costume_seraphim'
  }),
  Object.freeze({
    id: 'costume_cyber_ronin',
    name: 'CYBER-RONIN',
    category: 'COSTUME',
    categoryLabel: 'KOSTIUM',
    equipSlot: 'costumeSkin',
    mobilitySlot: 'any',
    mobilityLabel: 'PEŁNY STRÓJ OPERATORA',
    shortSlotLabel: 'KOSTIUM',
    rarity: 'LEGENDARY',
    pricePln: 24.99,
    currency: 'PLN',
    badgeText: 'LEGENDARNY',
    challengeId: 'ronin_melee',
    description: 'Karbonowy pancerz taktycznego samuraja z półmaską Oni, bursztynowym wizjerem i naramiennikami.',
    accentColor: '#ff8a00',
    secondaryColor: '#ff5c18',
    spotlightColor: 'rgba(255, 92, 24, 0.24)',
    iconType: 'costume_cyber_ronin'
  }),
  Object.freeze({
    id: 'angel_wings',
    name: 'SKRZYDŁA SERAFINA',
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
    description: 'Animowane skrzydła Serafina z biało-złotych piór zastępujące standardowy jetpack. Zostawiają świetlistą smugę piór w locie.',
    accentColor: '#f5c451',
    secondaryColor: '#fff3c4',
    spotlightColor: 'rgba(255, 232, 168, 0.22)',
    iconType: 'angel_wings',
    iconUrl: './assets/shop/icon_angel_wings.webp'
  }),
  Object.freeze({
    id: 'obsidian_cyber_wings',
    name: 'SKRZYDŁA CYBER-RONINA',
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
    description: 'Taktyczne skrzydła Cyber-Ronina z ciemnego karbonu o ostrych segmentowanych ostrzach i bursztynowym ciągu energetycznym.',
    accentColor: '#ff5c18',
    secondaryColor: '#ff9d2e',
    spotlightColor: 'rgba(255, 92, 24, 0.24)',
    iconType: 'obsidian_cyber_wings',
    iconUrl: './assets/shop/icon_obsidian_wings.webp'
  }),
  Object.freeze({
    id: 'hermes_boots',
    name: 'BUTY SERAFINA',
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
    description: 'Legendarny styl mobilności naziemnej. Złote skrzydełka Serafina przy kostkach i świetlista smuga prędkości przy zrywie.',
    accentColor: '#f5c451',
    secondaryColor: '#fde68a',
    spotlightColor: 'rgba(245, 196, 81, 0.24)',
    iconType: 'hermes_boots',
    iconUrl: './assets/shop/icon_hermes_boots.webp'
  }),
  Object.freeze({
    id: 'ronin_boots',
    name: 'BUTY CYBER-RONINA',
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
    description: 'Karbonowe buty taktycznego samuraja z ostrymi cyber-lotkami przy kostkach i bursztynową smugą plazmową przy zrywie.',
    accentColor: '#ff5c18',
    secondaryColor: '#ff9d2e',
    spotlightColor: 'rgba(255, 92, 24, 0.24)',
    iconType: 'ronin_boots',
    iconUrl: './assets/shop/icon_ronin_boots.webp'
  }),
  Object.freeze({
    id: 'killfx_gravity',
    name: 'IMPLOZJA GRAWITACYJNA',
    category: 'KILL_FX',
    categoryLabel: 'ELIMINACJA',
    equipSlot: 'killFxSkin',
    mobilitySlot: 'any',
    mobilityLabel: 'EFEKT ELIMINACJI',
    shortSlotLabel: 'ELIMINACJA',
    rarity: 'LEGENDARY',
    pricePln: 19.99,
    currency: 'PLN',
    badgeText: 'LEGENDARNY',
    description: 'Eliminacja zasysa otoczenie do punktu osobliwości i zapada się z falą uderzeniową.',
    accentColor: '#a855f7',
    secondaryColor: '#f3e8ff',
    spotlightColor: 'rgba(139, 92, 246, 0.30)',
    iconType: 'killfx_gravity'
  }),
  Object.freeze({
    id: 'killfx_katana',
    name: 'CIĘCIE KATANY',
    category: 'KILL_FX',
    categoryLabel: 'ELIMINACJA',
    equipSlot: 'killFxSkin',
    mobilitySlot: 'any',
    mobilityLabel: 'EFEKT ELIMINACJI',
    shortSlotLabel: 'ELIMINACJA',
    rarity: 'LEGENDARY',
    pricePln: 19.99,
    currency: 'PLN',
    badgeText: 'LEGENDARNY',
    description: 'Przez cel przechodzą błyskawiczne szramy ostrza zostawiające karmazynowe iskry.',
    accentColor: '#e11d48',
    secondaryColor: '#ff6b1a',
    spotlightColor: 'rgba(225, 29, 72, 0.30)',
    iconType: 'killfx_katana'
  }),
  Object.freeze({
    id: 'killfx_cryo',
    name: 'KRIOGENICZNE ROZBICIE',
    category: 'KILL_FX',
    categoryLabel: 'ELIMINACJA',
    equipSlot: 'killFxSkin',
    mobilitySlot: 'any',
    mobilityLabel: 'EFEKT ELIMINACJI',
    shortSlotLabel: 'ELIMINACJA',
    rarity: 'LEGENDARY',
    pricePln: 19.99,
    currency: 'PLN',
    badgeText: 'LEGENDARNY',
    description: 'Cel zamarza w krystalicznym błysku i rozpada się na wirujące odłamki lodu.',
    accentColor: '#38bdf8',
    secondaryColor: '#e0f7ff',
    spotlightColor: 'rgba(56, 189, 248, 0.30)',
    iconType: 'killfx_cryo'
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
    name: 'ZESTAW SERAFINA',
    category: 'BUNDLES',
    categoryLabel: 'ZESTAW (3 ELEMENTY)',
    mobilityLabel: 'KOMPLET LEGENDARNY',
    shortSlotLabel: 'PAKIET 3w1',
    rarity: 'LEGENDARY',
    itemIds: Object.freeze(['costume_seraphim', 'angel_wings', 'hermes_boots']),
    pricePln: 48.99,
    regularPricePln: 64.97,
    discountLabel: '-25%',
    currency: 'PLN',
    badgeText: 'ZESTAW LEGENDARNY',
    description: 'Kompletny rynsztunek Serafina: kostium SERAFIN, Skrzydła Serafina oraz Buty Serafina.',
    accentColor: '#f5c451',
    secondaryColor: '#fffbeb',
    spotlightColor: 'rgba(255, 215, 102, 0.30)',
    iconType: 'bundle_archangel',
    iconUrl: './assets/shop/icon_bundle_archangel.webp'
  }),
  Object.freeze({
    id: 'bundle_cyber_ronin',
    isBundle: true,
    name: 'ZESTAW CYBER-RONINA',
    category: 'BUNDLES',
    categoryLabel: 'ZESTAW (3 ELEMENTY)',
    mobilityLabel: 'KOMPLET LEGENDARNY',
    shortSlotLabel: 'PAKIET 3w1',
    rarity: 'LEGENDARY',
    itemIds: Object.freeze(['costume_cyber_ronin', 'obsidian_cyber_wings', 'ronin_boots']),
    pricePln: 48.99,
    regularPricePln: 64.97,
    discountLabel: '-25%',
    currency: 'PLN',
    badgeText: 'ZESTAW LEGENDARNY',
    description: 'Kompletny rynsztunek Cyber-Ronina: kostium CYBER-RONIN, Skrzydła Cyber-Ronina oraz Buty Cyber-Ronina.',
    accentColor: '#ff5c18',
    secondaryColor: '#ff9d2e',
    spotlightColor: 'rgba(255, 92, 24, 0.28)',
    iconType: 'bundle_cyber_ronin',
    iconUrl: './assets/shop/icon_bundle_cyber_ronin.webp'
  })
]);

export function getShopItemById(itemId) {
  const key = String(itemId || '').trim();
  for (let i = 0; i < SHOP_CATALOG.length; i++) {
    if (SHOP_CATALOG[i].id === key) return SHOP_CATALOG[i];
  }
  return null;
}

export function isValidCostumeSkin(id) {
  const item = getShopItemById(id);
  return !!(item && item.equipSlot === 'costumeSkin');
}

export function isValidKillFxSkin(id) {
  const item = getShopItemById(id);
  return !!(item && item.equipSlot === 'killFxSkin');
}

export function isValidShopSkinForSlot(equipSlot, id) {
  const item = getShopItemById(id);
  return !!(item && item.equipSlot === equipSlot);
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
