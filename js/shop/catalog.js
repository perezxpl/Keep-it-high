// =========================================================================
// JS/SHOP/CATALOG.JS - KATALOG PRZEDMIOTOW LEGENDARNYCH, KOSTIUMOW I ZESTAWOW
// Czyste polskie etykiety, indywidualny spotlight i zero emotikonow
// =========================================================================

export const SHOP_CATEGORIES = Object.freeze([
  Object.freeze({ id: 'ALL', label: 'WSZYSTKIE' }),
  Object.freeze({ id: 'BUNDLES', label: 'ZESTAWY' }),
  Object.freeze({ id: 'COSTUME', label: 'KOSTIUMY' }),
  Object.freeze({ id: 'WINGS', label: 'SKRZYDŁA' }),
  Object.freeze({ id: 'HEAD', label: 'GŁOWA' }),
  Object.freeze({ id: 'BOOTS', label: 'BUTY' }),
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
    description: 'Biało-złoty egzopancerz ceramiczny z gładkim złotym wizjerem i rdzeniem energetycznym.',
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
    id: 'costume_reaper_ghost',
    name: 'ŻNIWIARZ',
    category: 'COSTUME',
    categoryLabel: 'KOSTIUM',
    equipSlot: 'costumeSkin',
    mobilitySlot: 'any',
    mobilityLabel: 'PEŁNY STRÓJ OPERATORA',
    shortSlotLabel: 'KOSTIUM',
    rarity: 'LEGENDARY',
    pricePln: 29.99,
    currency: 'PLN',
    badgeText: 'LEGENDARNY',
    challengeId: 'reaper_juggernaut',
    description: 'Elitarny pancerz Spec-Ops z balistyczną maską czaszki, wysokim kołnierzem i potrójnymi goglami NVG.',
    accentColor: '#ff9e1b',
    secondaryColor: '#e8e4d8',
    spotlightColor: 'rgba(232, 228, 216, 0.20)',
    iconType: 'costume_reaper_ghost'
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
    id: 'reaper_wings',
    name: 'SKRZYDŁA ŻNIWIARZA',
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
    description: 'Taktyczne skrzydła Żniwiarza z poszarpanych kruczych piór i kościanych ostrzy kosy. Zostawiają widmową smugę piór i popiołu w locie.',
    accentColor: '#ff9e1b',
    secondaryColor: '#e8e4d8',
    spotlightColor: 'rgba(232, 228, 216, 0.22)',
    iconType: 'reaper_wings',
    iconUrl: './assets/shop/icon_reaper_wings.webp'
  }),
  Object.freeze({
    id: 'archangel_halo',
    name: 'AUREOLA SERAFINA',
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
    id: 'ronin_halo',
    name: 'AUREOLA CYBER-RONINA',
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
    description: 'Lewitujący pierścień z czarnego karbonu i segmentów samurajskiego pancerza z żarzącym się bursztynowym rdzeniem.',
    accentColor: '#ff5c18',
    secondaryColor: '#ff9d2e',
    spotlightColor: 'rgba(255, 92, 24, 0.25)',
    iconType: 'ronin_halo',
    iconUrl: './assets/shop/icon_ronin_halo.webp'
  }),
  Object.freeze({
    id: 'reaper_halo',
    name: 'AUREOLA ŻNIWIARZA',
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
    description: 'Lewitująca korona z ciemnej stali i ostrych kościanych kolców z bursztynowym blaskiem NVG nad hełmem.',
    accentColor: '#ff9e1b',
    secondaryColor: '#e8e4d8',
    spotlightColor: 'rgba(232, 228, 216, 0.22)',
    iconType: 'reaper_halo',
    iconUrl: './assets/shop/icon_reaper_halo.webp'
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
    id: 'reaper_boots',
    name: 'BUTY ŻNIWIARZA',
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
    description: 'Elitarne buty Spec-Ops z kościanym pancerzem, ostrzami-lotkami Żniwiarza przy kostkach i widmową smugą przy zrywie.',
    accentColor: '#ff9e1b',
    secondaryColor: '#e8e4d8',
    spotlightColor: 'rgba(232, 228, 216, 0.22)',
    iconType: 'reaper_boots',
    iconUrl: './assets/shop/icon_reaper_boots.webp'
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
    categoryLabel: 'ZESTAW (4 ELEMENTY)',
    mobilityLabel: 'KOMPLET LEGENDARNY',
    shortSlotLabel: 'PAKIET 4w1',
    rarity: 'LEGENDARY',
    itemIds: Object.freeze(['costume_seraphim', 'angel_wings', 'archangel_halo', 'hermes_boots']),
    pricePln: 59.99,
    regularPricePln: 79.96,
    discountLabel: '-25%',
    currency: 'PLN',
    badgeText: 'ZESTAW LEGENDARNY',
    description: 'Kompletny rynsztunek Serafina: kostium SERAFIN, Skrzydła Serafina, Aureola Serafina oraz Buty Serafina.',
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
    categoryLabel: 'ZESTAW (4 ELEMENTY)',
    mobilityLabel: 'KOMPLET LEGENDARNY',
    shortSlotLabel: 'PAKIET 4w1',
    rarity: 'LEGENDARY',
    itemIds: Object.freeze(['costume_cyber_ronin', 'obsidian_cyber_wings', 'ronin_halo', 'ronin_boots']),
    pricePln: 59.99,
    regularPricePln: 79.96,
    discountLabel: '-25%',
    currency: 'PLN',
    badgeText: 'ZESTAW LEGENDARNY',
    description: 'Kompletny rynsztunek Cyber-Ronina: kostium CYBER-RONIN, Skrzydła Cyber-Ronina, Aureola Cyber-Ronina oraz Buty Cyber-Ronina.',
    accentColor: '#ff5c18',
    secondaryColor: '#ff9d2e',
    spotlightColor: 'rgba(255, 92, 24, 0.28)',
    iconType: 'bundle_cyber_ronin',
    iconUrl: './assets/shop/icon_bundle_cyber_ronin.webp'
  }),
  Object.freeze({
    id: 'bundle_reaper_ghost',
    isBundle: true,
    name: 'ZESTAW ŻNIWIARZA',
    category: 'BUNDLES',
    categoryLabel: 'ZESTAW (4 ELEMENTY)',
    mobilityLabel: 'KOMPLET LEGENDARNY',
    shortSlotLabel: 'PAKIET 4w1',
    rarity: 'LEGENDARY',
    itemIds: Object.freeze(['costume_reaper_ghost', 'reaper_wings', 'reaper_halo', 'reaper_boots']),
    pricePln: 63.99,
    regularPricePln: 84.96,
    discountLabel: '-25%',
    currency: 'PLN',
    badgeText: 'ZESTAW LEGENDARNY',
    description: 'Kompletny rynsztunek Żniwiarza: kostium ŻNIWIARZ, Skrzydła Żniwiarza, Aureola Żniwiarza oraz Buty Żniwiarza.',
    accentColor: '#ff9e1b',
    secondaryColor: '#e8e4d8',
    spotlightColor: 'rgba(232, 228, 216, 0.24)',
    iconType: 'bundle_reaper_ghost',
    iconUrl: './assets/shop/icon_bundle_reaper_ghost.webp'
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
