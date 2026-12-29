// =========================================================================
// ARENAS/ARENA4/LAYOUT.JS - SEKTOR 04: PRZECHYLONY WRAK (4000x1714 PX)
// Asymetryczny rozbity statek towarowy osiadly na sztormowej rafie (~10.5 deg).
// Kolizje wielokatowe dopasowane 1:1 do malowanych warstw WebP (assets/arena4/).
// Czysty modul lisciowy (0 importow, 0 cykli). ZERO EMOJIS.
// =========================================================================

export const ARENA_4_WORLD_W = 4000;
export const ARENA_4_WORLD_H = 1714;
export const WRECK_WATER_LINE_Y = 1565;

export const ARENA_4_ASSET_URLS = Object.freeze({
  sky: 'assets/arena4/sky.webp',
  seaFar: 'assets/arena4/sea_far.webp',
  hullInterior: 'assets/arena4/hull_interior.webp',
  deck0: 'assets/arena4/deck_0.webp',
  deck1: 'assets/arena4/deck_1.webp',
  foregroundFrame: 'assets/arena4/foreground_frame.webp',
  preview: 'assets/arena4_preview.webp'
});

export const ARENA_4_DECK_TILES = Object.freeze([
  Object.freeze({
    id: 'deck_0',
    url: ARENA_4_ASSET_URLS.deck0,
    x: 0,
    y: 0,
    w: 2000,
    h: ARENA_4_WORLD_H
  }),
  Object.freeze({
    id: 'deck_1',
    url: ARENA_4_ASSET_URLS.deck1,
    x: 2000,
    y: 0,
    w: 2000,
    h: ARENA_4_WORLD_H
  })
]);

export const ARENA_4_CTF_BASES = Object.freeze({
  blue: Object.freeze({ x: 240, y: 670 }),
  red: Object.freeze({ x: 3680, y: 1278 })
});

function makeSlopedPolygon({
  id,
  name,
  zone,
  type = 'wreck_steel',
  topLeft,
  topRight,
  botRight,
  botLeft,
  blocksBullets = true
}) {
  const polygon = [
    { x: topLeft[0], y: topLeft[1] },
    { x: topRight[0], y: topRight[1] },
    { x: botRight[0], y: botRight[1] },
    { x: botLeft[0], y: botLeft[1] }
  ];
  const minX = Math.min(topLeft[0], topRight[0], botRight[0], botLeft[0]);
  const maxX = Math.max(topLeft[0], topRight[0], botRight[0], botLeft[0]);
  const minY = Math.min(topLeft[1], topRight[1], botRight[1], botLeft[1]);
  const maxY = Math.max(topLeft[1], topRight[1], botRight[1], botLeft[1]);
  const w = maxX - minX;
  const h = maxY - minY;
  return {
    id,
    name,
    zone,
    type,
    isClosedPolygon: true,
    polygon,
    surfacePoints: [
      { x: topLeft[0], y: topLeft[1] },
      { x: topRight[0], y: topRight[1] }
    ],
    _polyBounds: { minX, maxX, minY, maxY },
    x: minX,
    y: minY,
    w,
    h,
    width: w,
    height: h,
    thickness: Math.round(((botLeft[1] - topLeft[1]) + (botRight[1] - topRight[1])) * 0.5),
    solid: true,
    isPlatform: true,
    isGround: true,
    oneWay: false,
    isDropThrough: false,
    allowDropThrough: false,
    blocksMovement: true,
    blocksBullets,
    blocksCeiling: true,
    indestructible: true
  };
}

/**
 * Pikselowo dopasowane wielokaty kolizyjne (blad sredni <= 0.65 px, max <= 2.63 px)
 * wyznaczone z nieprzezroczystych krawedzi assets/arena4/deck_0.webp i deck_1.webp.
 * Wszystkie poklady nachylone pod katem ~8.4 - 11.5 deg (ny <= -0.980).
 */
export const ARENA_4_PLATFORMS = [
  // === GRANICZNE GRODZIE KADLUBA (RUFA LEWO / DZIOB PRAWO) ===
  {
    id: 'a4_wall_left',
    name: 'Grodz Rufowa',
    zone: 'stern',
    x: 0,
    y: 0,
    w: 120,
    h: ARENA_4_WORLD_H,
    solid: true,
    isWall: true,
    isPlatform: false,
    blocksMovement: true,
    blocksBullets: true,
    indestructible: true
  },
  {
    id: 'a4_wall_right',
    name: 'Grodz Dziobowa',
    zone: 'hold',
    x: 3880,
    y: 0,
    w: 120,
    h: ARENA_4_WORLD_H,
    solid: true,
    isWall: true,
    isPlatform: false,
    blocksMovement: true,
    blocksBullets: true,
    indestructible: true
  },

  // === STREFA 1: LEWA / GORNA - OTWARTY POKLAD RUFOWY I NADBUDOWKA ===
  makeSlopedPolygon({
    id: 'a4_stern_bridge_roof',
    name: 'Dach Nadbudowki Rufowej',
    zone: 'stern',
    type: 'wreck_bridge',
    topLeft: [120, 387],
    topRight: [560, 469],
    botRight: [560, 515],
    botLeft: [120, 443]
  }),
  makeSlopedPolygon({
    id: 'a4_stern_upper_left',
    name: 'Poklad Rufowy Zachodni',
    zone: 'stern',
    type: 'wreck_deck',
    topLeft: [120, 647],
    topRight: [360, 692],
    botRight: [360, 742],
    botLeft: [120, 702]
  }),
  makeSlopedPolygon({
    id: 'a4_stern_upper_main',
    name: 'Otwarty Poklad Rufowy',
    zone: 'stern',
    type: 'wreck_deck',
    topLeft: [530, 723],
    topRight: [1480, 898],
    botRight: [1480, 956],
    botLeft: [530, 778]
  }),
  makeSlopedPolygon({
    id: 'a4_container_left',
    name: 'Przechylony Kontener Rdzawy',
    zone: 'stern',
    type: 'wreck_container',
    topLeft: [600, 651],
    topRight: [800, 687],
    botRight: [800, 771],
    botLeft: [600, 734]
  }),
  makeSlopedPolygon({
    id: 'a4_container_mid',
    name: 'Przechylony Kontener Granatowy',
    zone: 'stern',
    type: 'wreck_container',
    topLeft: [1080, 741],
    topRight: [1260, 774],
    botRight: [1260, 856],
    botLeft: [1080, 823]
  }),
  makeSlopedPolygon({
    id: 'a4_stern_lower_deck',
    name: 'Dolny Miedzypoklad Rufy',
    zone: 'stern',
    type: 'wreck_steel',
    topLeft: [120, 926],
    topRight: [1460, 1175],
    botRight: [1460, 1236],
    botLeft: [120, 998]
  }),

  // === STREFA 2: SRODEK - ZLAMANY KADLUB / SZYB LADOWNI (3 POZIOMY) ===
  {
    id: 'a4_center_upper_catwalk',
    name: 'Zerwana Kratownica Dzwigu',
    zone: 'fracture',
    type: 'catwalk',
    x: 1640,
    y: 652,
    w: 720,
    h: 132,
    startY: 652,
    endY: 784,
    thickness: 28,
    solid: true,
    isPlatform: true,
    isSlope: true,
    oneWay: true,
    isDropThrough: true,
    allowDropThrough: true,
    blocksMovement: true,
    blocksBullets: false,
    indestructible: true,
    surfacePoints: [
      { x: 1640, y: 652 },
      { x: 2360, y: 784 }
    ]
  },
  makeSlopedPolygon({
    id: 'a4_center_mid_gangway',
    name: 'Ukosny Zerwany Trap',
    zone: 'fracture',
    type: 'wreck_gangway',
    topLeft: [1630, 957],
    topRight: [2370, 1107],
    botRight: [2370, 1148],
    botLeft: [1630, 998]
  }),
  makeSlopedPolygon({
    id: 'a4_center_lower_left',
    name: 'Pekniety Kil Zachodni',
    zone: 'fracture',
    type: 'wreck_keel',
    topLeft: [1580, 1267],
    topRight: [1950, 1334],
    botRight: [1950, 1396],
    botLeft: [1580, 1327]
  }),
  makeSlopedPolygon({
    id: 'a4_center_lower_right',
    name: 'Pekniety Kil Wschodni',
    zone: 'fracture',
    type: 'wreck_keel',
    topLeft: [2080, 1358],
    topRight: [2480, 1433],
    botRight: [2480, 1496],
    botLeft: [2080, 1423]
  }),

  // === STREFA 3: PRAWA / DOLNA - ZADASZONA LADOWNIA I KORYTARZ FALOWY ===
  makeSlopedPolygon({
    id: 'a4_hold_roof_left',
    name: 'Strop Ladowni Zachodni',
    zone: 'hold',
    type: 'wreck_roof',
    topLeft: [2540, 881],
    topRight: [2870, 942],
    botRight: [2870, 995],
    botLeft: [2540, 935]
  }),
  makeSlopedPolygon({
    id: 'a4_hold_roof_right',
    name: 'Strop Ladowni Wschodni',
    zone: 'hold',
    type: 'wreck_roof',
    topLeft: [3070, 979],
    topRight: [3880, 1130],
    botRight: [3880, 1183],
    botLeft: [3070, 1032]
  }),
  makeSlopedPolygon({
    id: 'a4_hold_floor_left',
    name: 'Poklad Ladowni Zachodni',
    zone: 'hold',
    type: 'wreck_deck',
    topLeft: [2540, 1067],
    topRight: [3320, 1212],
    botRight: [3320, 1262],
    botLeft: [2540, 1118]
  }),
  makeSlopedPolygon({
    id: 'a4_hold_floor_right',
    name: 'Poklad Ladowni Wschodni',
    zone: 'hold',
    type: 'wreck_deck',
    topLeft: [3500, 1245],
    topRight: [3880, 1315],
    botRight: [3880, 1366],
    botLeft: [3500, 1296]
  }),
  makeSlopedPolygon({
    id: 'a4_wave_corridor_floor',
    name: 'Dolny Korytarz Nad Falami',
    zone: 'hold',
    type: 'wreck_keel',
    topLeft: [2560, 1320],
    topRight: [3880, 1516],
    botRight: [3880, 1578],
    botLeft: [2560, 1383]
  })
];

// Strategiczne beczki wybuchowe ustawione na gornych pochylosciach, trapie i w ladowni
// Konwencja: x = centerX - 13, y = surfaceY - 38 (BARREL_CONFIG: 26x38)
export const ARENA_4_BARREL_SPAWNS = Object.freeze([
  Object.freeze({ id: 'a4_barrel_stern_container', type: 'EXPLOSIVE', x: 687,  y: 631,  angle: 0.18 }),
  Object.freeze({ id: 'a4_barrel_stern_lip',       type: 'EXPLOSIVE', x: 1367, y: 842,  angle: 0.18 }),
  Object.freeze({ id: 'a4_barrel_stern_lower',     type: 'EXPLOSIVE', x: 747,  y: 1007, angle: 0.18 }),
  Object.freeze({ id: 'a4_barrel_center_gangway',  type: 'EXPLOSIVE', x: 1847, y: 966,  angle: 0.20 }),
  Object.freeze({ id: 'a4_barrel_hold_mid',        type: 'EXPLOSIVE', x: 2747, y: 1070, angle: 0.18 }),
  Object.freeze({ id: 'a4_barrel_wave_corridor',   type: 'EXPLOSIVE', x: 3547, y: 1430, angle: 0.15 })
]);

// Punkty zrzutu / pojawiania sie skrzynek z zaopatrzeniem i power-upow
export const ARENA_4_PICKUP_SPAWNS = Object.freeze([
  Object.freeze({ id: 'a4_pickup_bridge',   x: 340,  y: 428,  zone: 'stern' }),
  Object.freeze({ id: 'a4_pickup_stern',    x: 930,  y: 797,  zone: 'stern' }),
  Object.freeze({ id: 'a4_pickup_catwalk',  x: 2000, y: 718,  zone: 'fracture' }),
  Object.freeze({ id: 'a4_pickup_keel',     x: 1765, y: 1300, zone: 'fracture' }),
  Object.freeze({ id: 'a4_pickup_hold',     x: 3120, y: 1175, zone: 'hold' }),
  Object.freeze({ id: 'a4_pickup_corridor', x: 2940, y: 1376, zone: 'hold' })
]);

// =========================================================================
// KOTWICE POD ETAP 2 (ZYWA POGODA, DESZCZ, SZKWALY, LAMPY, ISKRY, PARA, FALE)
// Prealokowane, zamrozone tablice bez alokacji w petli gry.
// =========================================================================

// Strefy zadaszone, pod ktorymi deszcz Etapu 2 nie pada (ladownia + miedzypoklady)
export const WRECK_ROOF_ZONES = Object.freeze([
  Object.freeze({
    id: 'roof_hold_west',
    x: 2540,
    y: 935,
    w: 330,
    h: 640,
    polygon: Object.freeze([
      Object.freeze({ x: 2540, y: 935 }),
      Object.freeze({ x: 2870, y: 995 }),
      Object.freeze({ x: 2870, y: 1565 }),
      Object.freeze({ x: 2540, y: 1565 })
    ])
  }),
  Object.freeze({
    id: 'roof_hold_east',
    x: 3070,
    y: 1032,
    w: 810,
    h: 540,
    polygon: Object.freeze([
      Object.freeze({ x: 3070, y: 1032 }),
      Object.freeze({ x: 3880, y: 1183 }),
      Object.freeze({ x: 3880, y: 1565 }),
      Object.freeze({ x: 3070, y: 1565 })
    ])
  }),
  Object.freeze({
    id: 'roof_stern_bridge',
    x: 120,
    y: 443,
    w: 440,
    h: 310,
    polygon: Object.freeze([
      Object.freeze({ x: 120, y: 443 }),
      Object.freeze({ x: 560, y: 515 }),
      Object.freeze({ x: 560, y: 740 }),
      Object.freeze({ x: 120, y: 702 })
    ])
  }),
  Object.freeze({
    id: 'roof_stern_subdeck',
    x: 530,
    y: 778,
    w: 950,
    h: 460,
    polygon: Object.freeze([
      Object.freeze({ x: 530, y: 778 }),
      Object.freeze({ x: 1480, y: 956 }),
      Object.freeze({ x: 1480, y: 1236 }),
      Object.freeze({ x: 530, y: 1080 })
    ])
  })
]);

// Strefy otwartego pokladu narazone na cykliczne szkwaly wiatru sztormowego
export const WRECK_WIND_ZONES = Object.freeze([
  Object.freeze({ id: 'wind_stern_open',     x: 120,  y: 80,  w: 1380, h: 780, dirX: 0.96, dirY: 0.28, strength: 1.0 }),
  Object.freeze({ id: 'wind_center_shaft',   x: 1500, y: 120, w: 1040, h: 1140, dirX: 0.92, dirY: 0.39, strength: 0.85 }),
  Object.freeze({ id: 'wind_foredeck_roof',  x: 2540, y: 240, w: 1340, h: 860, dirX: 0.95, dirY: 0.31, strength: 0.95 })
]);

// Punkty zawieszenia kolyszacych sie lamp awaryjnych (kierunek swiatla i barwa)
export const WRECK_SWING_LIGHTS = Object.freeze([
  Object.freeze({ id: 'light_stern_bridge', x: 310,  y: 478,  ropeLen: 34, dirX: 0.18, dirY: 0.98, color: '#f59e0b', radius: 190, phase: 0.4 }),
  Object.freeze({ id: 'light_stern_lower',  x: 960,  y: 858,  ropeLen: 38, dirX: 0.18, dirY: 0.98, color: '#38bdf8', radius: 210, phase: 1.9 }),
  Object.freeze({ id: 'light_hold_west',    x: 2710, y: 966,  ropeLen: 30, dirX: 0.18, dirY: 0.98, color: '#f97316', radius: 205, phase: 3.1 }),
  Object.freeze({ id: 'light_hold_east',    x: 3460, y: 1104, ropeLen: 32, dirX: 0.18, dirY: 0.98, color: '#fb923c', radius: 220, phase: 4.7 })
]);

// Miejsca zerwanych kabli elektrycznych przy peknieciu kadluba (iskry Etapu 2)
export const WRECK_SPARK_NODES = Object.freeze([
  Object.freeze({ id: 'spark_stern_lip',   x: 1478, y: 924, dirX: 0.86,  dirY: 0.51, interval: 2.4, phase: 0.2 }),
  Object.freeze({ id: 'spark_hold_breach', x: 2872, y: 970, dirX: 0.45,  dirY: 0.89, interval: 3.1, phase: 1.5 }),
  Object.freeze({ id: 'spark_hold_entry',  x: 2542, y: 908, dirX: -0.82, dirY: 0.57, interval: 2.8, phase: 2.9 })
]);

// Zawory parowe w ladowni i dolnym korytarzu falowym
export const WRECK_STEAM_VENTS = Object.freeze([
  Object.freeze({ id: 'steam_hold_bulkhead', x: 2640, y: 1086, dirX: 0.88, dirY: -0.47, interval: 4.2, phase: 0.6 }),
  Object.freeze({ id: 'steam_wave_corridor', x: 3420, y: 1448, dirX: -0.45, dirY: -0.89, interval: 3.6, phase: 2.1 })
]);

export const WRECK_STAGE2_ANCHORS = Object.freeze({
  waterLineY: WRECK_WATER_LINE_Y,
  roofZones: WRECK_ROOF_ZONES,
  windZones: WRECK_WIND_ZONES,
  swingLights: WRECK_SWING_LIGHTS,
  sparkNodes: WRECK_SPARK_NODES,
  steamVents: WRECK_STEAM_VENTS
});

export const ARENA_4_CONFIG = {
  id: 'arena-4',
  alias: 'ARENA_4_TILTED_WRECK',
  name: 'Przechylony Wrak',
  subtitle: 'SEKTOR 04 // PRZECHYLONY WRAK',
  width: ARENA_4_WORLD_W,
  height: ARENA_4_WORLD_H,
  bounds: { minX: 0, maxX: ARENA_4_WORLD_W, minY: 0, maxY: ARENA_4_WORLD_H },
  mainDeckY: 1067,
  waterLineY: WRECK_WATER_LINE_Y,
  hazardZoneY: WRECK_WATER_LINE_Y,
  abyssDeathY: 1640,
  ctfBases: ARENA_4_CTF_BASES,
  barrelSpawns: ARENA_4_BARREL_SPAWNS,
  pickupSpawns: ARENA_4_PICKUP_SPAWNS,
  anchors: WRECK_STAGE2_ANCHORS,
  // 12 punktow spawnu (6 CYAN: rufa/srodek-lewo + 6 ORANGE: ladownia/dziob/srodek-prawo)
  // Pelne pokrycie TDM, CTF 5v5 oraz FFA po wszystkich 3 strefach wraku (konwencja Y = surfaceY - 72)
  spawns: [
    // Niebiescy (CYAN - otwarta rufa, nadbudowka, miedzypoklad i zachodni kil)
    { x: 220,  y: 406 - 72,  facing: 1,  team: 'CYAN' },
    { x: 280,  y: 677 - 72,  facing: 1,  team: 'CYAN' },
    { x: 920,  y: 795 - 72,  facing: 1,  team: 'CYAN' },
    { x: 320,  y: 963 - 72,  facing: 1,  team: 'CYAN' },
    { x: 1180, y: 1123 - 72, facing: 1,  team: 'CYAN' },
    { x: 1760, y: 1300 - 72, facing: 1,  team: 'CYAN' },
    // Pomaranczowi / Czerwoni (ORANGE - zadaszona ladownia, strop, korytarz falowy i wschodni trap)
    { x: 3560, y: 1256 - 72, facing: -1, team: 'ORANGE' },
    { x: 2980, y: 1149 - 72, facing: -1, team: 'ORANGE' },
    { x: 3440, y: 1048 - 72, facing: -1, team: 'ORANGE' },
    { x: 2700, y: 911 - 72,  facing: -1, team: 'ORANGE' },
    { x: 3180, y: 1412 - 72, facing: -1, team: 'ORANGE' },
    { x: 2240, y: 1081 - 72, facing: -1, team: 'ORANGE' }
  ]
};
