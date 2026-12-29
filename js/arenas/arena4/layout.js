// =========================================================================
// ARENAS/ARENA4/LAYOUT.JS - SEKTOR 04: PAS ORBITALNY (6600x3600 PX)
// 3 unikalne, masywne planetoidy z organicznymi jaskiniami/szczelinami w ukladzie trojkata:
// - P-01 ODLAMEK (lewa gorna, r=500): rozszczepiona ukosna szczelina + Podwojne Dzialko
// - P-02 KOPALNIA (lewa dolna, r=680): krety chodnik jaskiniowy z komora terminala,
//   pofalowanym dnem (4-12 deg) i niskim skosnym stropem (<136 px) + Mozdzierz Napalmowy
// - P-03 BASTION (prawa, r=860): asymetryczna grota centralna z ukosnymi arteriami
//   i naturalnym nawisem skalnym + Dzialo Szynowe Railgun
// Przeloty miedzy planetoidami wylacznie na jetpacku (ZERO strumieni wypychajacych).
// Formacja leci w lewy dol (-0.96, +0.28); ogon pasa i wyprzedzane odlamki suna w (+0.96, -0.28).
// Czysty modul lisciowy (0 importow, 0 cykli). ZERO EMOJIS.
// =========================================================================

export const ARENA_4_WORLD_W = 6600;
export const ARENA_4_WORLD_H = 3600;
export const ARENA_4_ABYSS_DEATH_Y = 3520;

// Wektor lotu formacji 3 planetoid (w strone lewego dolu) oraz przeciwny wektor ogona/wyprzedzania
export const ARENA_4_FLIGHT_DIR_X = -0.96;
export const ARENA_4_FLIGHT_DIR_Y = 0.28;
export const ARENA_4_TAIL_DIR_X = 0.96;
export const ARENA_4_TAIL_DIR_Y = -0.28;

export const ARENA_4_ASSET_URLS = Object.freeze({
  preview: 'assets/arena4_preview.webp'
});

// Bazy CTF: Blue na grzbiecie KOPALNI, Red w oslonietej wschodniej arterii BASTIONU
export const ARENA_4_CTF_BASES = Object.freeze({
  blue: Object.freeze({ x: 2300, y: 1986 }),
  red: Object.freeze({ x: 4865, y: 1788 })
});

const DEG_TO_RAD = Math.PI / 180;

// Definicje 3 unikalnych planetoid (promienie <= 880 px pod bezszwowe WebP <= 2048 px w Etapie 2)
// Ciezka fizyka obrotu z realna bezwladnoscia: Odlamek (~30 deg/s) > Kopalnia (~22 deg/s) > Bastion (~16.6 deg/s)
export const ARENA_4_PLANETOID_DEFS = Object.freeze([
  Object.freeze({
    id: 'ODLAMEK',
    code: 'P-01',
    name: 'ODLAMEK',
    role: 'ZWIADOWCZA',
    cx: 2420,
    cy: 1105,
    radius: 500,
    maxAngularSpeed: 0.52,        // ~29.8 deg/s (najlzejsza z 3 skal)
    angularAccel: 0.84,           // ~0.62 s rozpedzania do pelnej predkosci
    angularDamping: 1.08,         // ~0.48 s ciezkiego wyhamowywania po puszczeniu sterowania
    returnDuration: 4.6,          // ~4.6 s plynny powrot do 0 deg
    rockFill: '#2c3545',
    rockStroke: '#64748b',
    rockRidgeColor: '#3f4d63',
    channelFill: '#0e1524',
    linerColor: '#38bdf8',
    accentColor: '#38bdf8',
    terminal: Object.freeze({
      localX: -45,
      localY: 97,
      interactRadius: 92
    }),
    turret: Object.freeze({
      type: 'TWIN_AUTOCANNON',
      name: 'PODWOJNE DZIALKO',
      short: 'DZIALKO',
      localX: 405,
      localY: -152,
      baseAngle: 0.14,
      maxArcRad: 38 * DEG_TO_RAD,
      maxArcDeg: 38,
      barrelLen: 48,
      fireInterval: 0.115,
      projectileSpeed: 29,
      damage: 24,
      maxAmmo: 80,
      color: '#38bdf8'
    }),
    thrusters: Object.freeze([
      Object.freeze({ localX: -420, localY: -148, dirX: 0, dirY: -1, spinSign: 1 }),
      Object.freeze({ localX: 410, localY: 174, dirX: 0, dirY: 1, spinSign: 1 }),
      Object.freeze({ localX: 418, localY: -136, dirX: 0, dirY: -1, spinSign: -1 }),
      Object.freeze({ localX: -395, localY: 176, dirX: 0, dirY: 1, spinSign: -1 })
    ]),
    // Organiczne wnetrze rozszczepionej szczeliny (wielokaty tla cutaway)
    cavePolygons: Object.freeze([
      Object.freeze([
        [-435, -108], [-260, -64], [-110, -36], [35, -24], [175, -34], [310, -48], [445, -62],
        [445, 108], [385, 102], [275, 112], [262, 188], [130, 192], [105, 108],
        [-15, 98], [-155, 92], [-310, 86], [-440, 78]
      ])
    ]),
    // Oszczedne, nierowne wregi wzmacniajace przy rdzeniu (bez prostych rur)
    caveBraces: Object.freeze([
      Object.freeze({ x1: -185, y1: -48, x2: -172, y2: 91 }),
      Object.freeze({ x1: -92, y1: -34, x2: -84, y2: 94 }),
      Object.freeze({ x1: 68, y1: -26, x2: 78, y2: 105 }),
      Object.freeze({ x1: 288, y1: -46, x2: 298, y2: 110 })
    ])
  }),
  Object.freeze({
    id: 'KOPALNIA',
    code: 'P-02',
    name: 'KOPALNIA',
    role: 'GORNICZA',
    cx: 2140,
    cy: 2260,
    radius: 680,
    maxAngularSpeed: 0.39,        // ~22.3 deg/s (srednia masa gornicza)
    angularAccel: 0.52,           // ~0.75 s rozpedzania do pelnej predkosci
    angularDamping: 0.67,         // ~0.58 s ciezkiego wyhamowywania
    returnDuration: 5.2,          // ~5.2 s plynny powrot do 0 deg
    rockFill: '#39312b',
    rockStroke: '#927962',
    rockRidgeColor: '#4e4239',
    channelFill: '#120f0d',
    linerColor: '#f97316',
    accentColor: '#f97316',
    terminal: Object.freeze({
      localX: 40,
      localY: 129,
      interactRadius: 94
    }),
    turret: Object.freeze({
      type: 'NAPALM_MORTAR',
      name: 'MOZDZIERZ NAPALMOWY',
      short: 'MOZDZIERZ',
      localX: 525,
      localY: -232,
      baseAngle: -0.34,
      maxArcRad: 35 * DEG_TO_RAD,
      maxArcDeg: 35,
      barrelLen: 50,
      fireInterval: 0.86,
      projectileSpeed: 19.2,
      gravity: 0.22,
      damage: 68,
      blastRadius: 145,
      maxAmmo: 18,
      color: '#f97316'
    }),
    thrusters: Object.freeze([
      Object.freeze({ localX: -600, localY: -192, dirX: 0, dirY: -1, spinSign: 1 }),
      Object.freeze({ localX: 575, localY: 230, dirX: 0, dirY: 1, spinSign: 1 }),
      Object.freeze({ localX: 585, localY: -178, dirX: 0, dirY: -1, spinSign: -1 }),
      Object.freeze({ localX: -545, localY: 212, dirX: 0, dirY: 1, spinSign: -1 })
    ]),
    // Organiczny, krety chodnik jaskiniowy L z komora terminala i skosnym niskim stropem
    cavePolygons: Object.freeze([
      Object.freeze([
        [-330, -252], [-140, -265], [-122, -135], [-135, -10], [-35, -56], [110, -48],
        [225, 16], [365, 10], [495, -22], [615, -42],
        [625, 128], [545, 138], [400, 120], [255, 138], [115, 134], [-30, 124], [-175, 144],
        [-310, 128], [-332, -20], [-305, -140]
      ])
    ]),
    caveBraces: Object.freeze([
      Object.freeze({ x1: -292, y1: -115, x2: -132, y2: -102 }),
      Object.freeze({ x1: -102, y1: -26, x2: -88, y2: 132 }),
      Object.freeze({ x1: 118, y1: -44, x2: 126, y2: 134 }),
      Object.freeze({ x1: 312, y1: 13, x2: 325, y2: 130 }),
      Object.freeze({ x1: 482, y1: -18, x2: 496, y2: 132 })
    ])
  }),
  Object.freeze({
    id: 'BASTION',
    code: 'P-03',
    name: 'BASTION',
    role: 'DOWODZENIA',
    cx: 4300,
    cy: 1700,
    radius: 860,
    maxAngularSpeed: 0.29,        // ~16.6 deg/s (najciezszy kolos)
    angularAccel: 0.33,           // ~0.88 s rozpedzania do pelnej predkosci
    angularDamping: 0.43,         // ~0.67 s masywnego wyhamowywania
    returnDuration: 5.8,          // ~5.8 s ciezki powrot do 0 deg
    rockFill: '#263042',
    rockStroke: '#64748b',
    rockRidgeColor: '#37465f',
    channelFill: '#0c121e',
    linerColor: '#22d3ee',
    accentColor: '#a855f7',
    terminal: Object.freeze({
      localX: 5,
      localY: 84,
      interactRadius: 96
    }),
    turret: Object.freeze({
      type: 'RAILGUN',
      name: 'DZIALO SZYNOWE',
      short: 'RAILGUN',
      localX: -748,
      localY: -222,
      baseAngle: Math.PI,
      maxArcRad: 32 * DEG_TO_RAD,
      maxArcDeg: 32,
      barrelLen: 60,
      chargeTime: 0.42,
      fireInterval: 1.45,
      damage: 95,
      range: 4200,
      maxAmmo: 12,
      color: '#a855f7'
    }),
    thrusters: Object.freeze([
      Object.freeze({ localX: -762, localY: -312, dirX: 0, dirY: -1, spinSign: 1 }),
      Object.freeze({ localX: 735, localY: 242, dirX: 0, dirY: 1, spinSign: 1 }),
      Object.freeze({ localX: 752, localY: -274, dirX: 0, dirY: -1, spinSign: -1 }),
      Object.freeze({ localX: -740, localY: 222, dirX: 0, dirY: 1, spinSign: -1 })
    ]),
    // Asymetryczna grota centralna z ukosnymi arteriami i dolna komora
    cavePolygons: Object.freeze([
      Object.freeze([
        [-785, -148], [-655, -108], [-495, -96], [-335, -128], [-195, -185], [-155, -305],
        [-125, -432], [95, -448], [65, -335], [115, -225], [195, -158], [335, -82],
        [505, -56], [665, -78], [810, -118],
        [810, 84], [705, 70], [565, 88], [415, 74], [265, 92], [125, 84],
        [105, 205], [205, 272], [235, 392], [-245, 385], [-255, 285], [-145, 220],
        [-115, 84], [-245, 76], [-375, 46], [-525, 62], [-685, 48], [-795, 58]
      ])
    ]),
    caveBraces: Object.freeze([
      Object.freeze({ x1: -595, y1: -102, x2: -578, y2: 56 }),
      Object.freeze({ x1: -302, y1: -140, x2: -286, y2: 66 }),
      Object.freeze({ x1: -148, y1: -332, x2: 72, y2: -322 }),
      Object.freeze({ x1: 288, y1: -105, x2: 304, y2: 86 }),
      Object.freeze({ x1: 608, y1: -72, x2: 622, y2: 80 }),
      Object.freeze({ x1: -138, y1: 245, x2: 118, y2: 238 })
    ])
  })
]);

const PLANETOID_BY_ID = Object.freeze({
  ODLAMEK: ARENA_4_PLANETOID_DEFS[0],
  KOPALNIA: ARENA_4_PLANETOID_DEFS[1],
  BASTION: ARENA_4_PLANETOID_DEFS[2]
});

/**
 * Buduje zamkniety wielokat skalny przypisany do konkretnej planetoidy.
 * Kazdy wierzcholek przechowuje localX/localY wzgledem srodka planetoidy (cx, cy),
 * co umozliwia bezalokacyjna rotacje w miejscu jednym cos/sin.
 */
function makePlanetoidPolygon({
  id,
  name,
  planetoidId,
  type = 'orbital_rock',
  localPoints,
  surfaceIndices = null,
  blocksBullets = true
}) {
  const pDef = PLANETOID_BY_ID[planetoidId];
  const cx = pDef.cx;
  const cy = pDef.cy;
  const polygon = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < localPoints.length; i++) {
    const lx = localPoints[i][0];
    const ly = localPoints[i][1];
    const wx = cx + lx;
    const wy = cy + ly;
    polygon.push({ x: wx, y: wy, localX: lx, localY: ly });
    if (wx < minX) minX = wx;
    if (wx > maxX) maxX = wx;
    if (wy < minY) minY = wy;
    if (wy > maxY) maxY = wy;
  }

  const surfIdxs = Array.isArray(surfaceIndices) && surfaceIndices.length >= 2
    ? surfaceIndices
    : [0, 1];
  const surfacePoints = [];
  for (let i = 0; i < surfIdxs.length; i++) {
    const idx = surfIdxs[i];
    const v = polygon[idx];
    surfacePoints.push({ x: v.x, y: v.y, localX: v.localX, localY: v.localY });
  }

  const w = maxX - minX;
  const h = maxY - minY;
  return {
    id,
    name,
    zone: planetoidId.toLowerCase(),
    planetoidId,
    type,
    isClosedPolygon: true,
    isOrbitalRock: true,
    polygon,
    surfacePoints,
    _polyBounds: { minX, maxX, minY, maxY },
    x: minX,
    y: minY,
    w,
    h,
    width: w,
    height: h,
    thickness: Math.round(h),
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

function makePlanetoidGrate({ id, name, planetoidId, localLeftX, localRightX, localY }) {
  const pDef = PLANETOID_BY_ID[planetoidId];
  const cx = pDef.cx;
  const cy = pDef.cy;
  const x0 = cx + localLeftX;
  const x1 = cx + localRightX;
  const y0 = cy + localY;
  return {
    id,
    name,
    zone: planetoidId.toLowerCase(),
    planetoidId,
    type: 'catwalk',
    isOrbitalGrate: true,
    x: x0,
    y: y0,
    w: x1 - x0,
    h: 18,
    width: x1 - x0,
    height: 18,
    thickness: 18,
    startY: y0,
    endY: y0,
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
      { x: x0, y: y0, localX: localLeftX, localY },
      { x: x1, y: y0, localX: localRightX, localY }
    ]
  };
}

export const ARENA_4_PLATFORMS = [
  // === GRANICE SEKTORA KOSMICZNEGO (LEWA / PRAWA SCIANA POLA SILOWEGO) ===
  {
    id: 'a4_wall_left',
    name: 'Granica Sektora Zachodnia',
    zone: 'boundary',
    x: 0,
    y: 0,
    w: 60,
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
    name: 'Granica Sektora Wschodnia',
    zone: 'boundary',
    x: ARENA_4_WORLD_W - 60,
    y: 0,
    w: 60,
    h: ARENA_4_WORLD_H,
    solid: true,
    isWall: true,
    isPlatform: false,
    blocksMovement: true,
    blocksBullets: true,
    indestructible: true
  },

  // =========================================================================
  // PLANETOIDA 1: P-01 ODLAMEK (LEWA GORNA, ZWIADOWCZA) - cx=2420, cy=1105, r=500
  // Rozszczepiona, lekko ukosna szczelina z rozszerzonymi wlotami, lekkim
  // przewezeniem przy rdzeniu (~123 px) i lagodnie zalamanym zejsciem ku Kopalni
  // =========================================================================
  makePlanetoidPolygon({
    id: 'a4_p1_top',
    name: 'Odlamek - Gorny Pancerz Skalny',
    planetoidId: 'ODLAMEK',
    localPoints: [
      [-350, -218],
      [-210, -238],
      [-65, -245],
      [95, -232],
      [240, -218],
      [360, -202],
      [445, -104],
      [445, -62],
      [310, -48],
      [175, -34],
      [35, -24],
      [-110, -36],
      [-260, -64],
      [-425, -108],
      [-442, -162]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5]
  }),
  makePlanetoidPolygon({
    id: 'a4_p1_bot_left',
    name: 'Odlamek - Podstawa Rdzenia',
    planetoidId: 'ODLAMEK',
    localPoints: [
      [-455, 76],
      [-310, 86],
      [-155, 92],
      [-15, 98],
      [105, 108],
      [135, 186],
      [45, 248],
      [-125, 265],
      [-295, 232],
      [-420, 165]
    ],
    surfaceIndices: [0, 1, 2, 3, 4]
  }),
  makePlanetoidPolygon({
    id: 'a4_p1_bot_right',
    name: 'Odlamek - Polka Wschodnia Za Zejsciem',
    planetoidId: 'ODLAMEK',
    localPoints: [
      [275, 112],
      [385, 102],
      [485, 114],
      [445, 186],
      [315, 212],
      [255, 178]
    ],
    surfaceIndices: [0, 1, 2]
  }),

  // =========================================================================
  // PLANETOIDA 2: P-02 KOPALNIA (LEWA DOLNA, GORNICZA) - cx=2140, cy=2260, r=680
  // Krety chodnik jaskiniowy z komora terminala, pofalowanym dnem (4-12 deg)
  // i lokalnie schodzacym skosnym stropem skalnym (~117-122 px < 136 px)
  // =========================================================================
  makePlanetoidPolygon({
    id: 'a4_p2_west_pillar',
    name: 'Kopalnia - Zachodni Filar Szybu',
    planetoidId: 'KOPALNIA',
    localPoints: [
      [-595, -242],
      [-465, -264],
      [-330, -252],
      [-305, -140],
      [-332, -20],
      [-310, 118],
      [-445, 134],
      [-575, 102],
      [-650, -35],
      [-635, -155]
    ],
    surfaceIndices: [0, 1, 2]
  }),
  makePlanetoidPolygon({
    id: 'a4_p2_top_roof',
    name: 'Kopalnia - Grzbiet Nad Chodnikiem',
    planetoidId: 'KOPALNIA',
    localPoints: [
      [-140, -265],
      [5, -280],
      [160, -274],
      [315, -260],
      [465, -245],
      [595, -202],
      [640, -112],
      [615, -42],
      [495, -22],
      [365, 10],
      [225, 16],
      [110, -48],
      [-35, -56],
      [-135, -10],
      [-122, -135]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5]
  }),
  makePlanetoidPolygon({
    id: 'a4_p2_bottom_base',
    name: 'Kopalnia - Pofalowane Dno Chodnika',
    planetoidId: 'KOPALNIA',
    localPoints: [
      [-575, 118],
      [-310, 128],
      [-175, 144],
      [-30, 124],
      [115, 134],
      [255, 138],
      [400, 120],
      [545, 138],
      [655, 124],
      [615, 226],
      [460, 298],
      [240, 332],
      [-35, 335],
      [-285, 310],
      [-490, 248],
      [-590, 185]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5, 6, 7, 8]
  }),

  // =========================================================================
  // PLANETOIDA 3: P-03 BASTION (PRAWA, DOWODZENIA) - cx=4300, cy=1700, r=860
  // Asymetryczna wydrazona grota centralna z ukosnymi arteriami, naturalnym
  // nawisem skalnym jako oslona, wysunieta polka zachodnia i dolnym pokladem
  // =========================================================================
  makePlanetoidPolygon({
    id: 'a4_p3_nw',
    name: 'Bastion - Masyw Polnocno-Zachodni',
    planetoidId: 'BASTION',
    localPoints: [
      [-660, -428],
      [-505, -442],
      [-365, -428],
      [-240, -440],
      [-125, -432],
      [-155, -305],
      [-195, -185],
      [-335, -128],
      [-495, -96],
      [-655, -108],
      [-785, -148],
      [-785, -252]
    ],
    surfaceIndices: [0, 1, 2, 3, 4]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_ne',
    name: 'Bastion - Masyw Polnocno-Wschodni',
    planetoidId: 'BASTION',
    localPoints: [
      [95, -448],
      [245, -460],
      [395, -438],
      [545, -412],
      [675, -356],
      [795, -238],
      [810, -118],
      [665, -78],
      [505, -56],
      [335, -82],
      [195, -158],
      [115, -225],
      [65, -335]
    ],
    surfaceIndices: [0, 1, 2, 3, 4]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_sw',
    name: 'Bastion - Polka i Arteria Poludniowo-Zachodnia',
    planetoidId: 'BASTION',
    localPoints: [
      [-835, 62],
      [-685, 48],
      [-525, 62],
      [-375, 46],
      [-245, 76],
      [-115, 84],
      [-145, 220],
      [-255, 285],
      [-445, 305],
      [-645, 265],
      [-785, 178]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_se',
    name: 'Bastion - Arteria Poludniowo-Wschodnia',
    planetoidId: 'BASTION',
    localPoints: [
      [125, 84],
      [265, 92],
      [415, 74],
      [565, 88],
      [705, 70],
      [825, 86],
      [775, 215],
      [615, 292],
      [405, 315],
      [205, 272],
      [105, 205]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5]
  }),
  makePlanetoidGrate({
    id: 'a4_p3_core_grate',
    name: 'Bastion - Kratownica Groty Centralnej',
    planetoidId: 'BASTION',
    localLeftX: -115,
    localRightX: 125,
    localY: 84
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_lower_deck',
    name: 'Bastion - Dolna Polka Groty',
    planetoidId: 'BASTION',
    localPoints: [
      [-245, 385],
      [-85, 372],
      [95, 378],
      [235, 392],
      [195, 488],
      [25, 515],
      [-175, 495]
    ],
    surfaceIndices: [0, 1, 2, 3]
  })
];

// 8 beczek wybuchowych rozmieszczonych na wszystkich 3 planetoidach
// Konwencja: x = centerX - 13, y = surfaceY - 38 (BARREL_CONFIG: 26x38)
export const ARENA_4_BARREL_SPAWNS = Object.freeze([
  Object.freeze({ id: 'a4_barrel_shard_top',    type: 'EXPLOSIVE', planetoidId: 'ODLAMEK',  x: 2355 - 13, y: 860 - 38,  angle: 0 }),
  Object.freeze({ id: 'a4_barrel_shard_shelf',  type: 'EXPLOSIVE', planetoidId: 'ODLAMEK',  x: 2805 - 13, y: 1207 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_mine_ridge_w', type: 'EXPLOSIVE', planetoidId: 'KOPALNIA', x: 2145 - 13, y: 1980 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_mine_ridge_e', type: 'EXPLOSIVE', planetoidId: 'KOPALNIA', x: 2605 - 13, y: 2015 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_mine_cave',    type: 'EXPLOSIVE', planetoidId: 'KOPALNIA', x: 1965 - 13, y: 2404 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_bastion_nw',   type: 'EXPLOSIVE', planetoidId: 'BASTION',  x: 3935 - 13, y: 1272 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_bastion_ne',   type: 'EXPLOSIVE', planetoidId: 'BASTION',  x: 4545 - 13, y: 1240 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_bastion_low',  type: 'EXPLOSIVE', planetoidId: 'BASTION',  x: 4395 - 13, y: 2078 - 38, angle: 0 })
]);

// 8 punktow pojawiania sie broni / amunicji / power-upow na wszystkich 3 planetoidach
export const ARENA_4_PICKUP_SPAWNS = Object.freeze([
  Object.freeze({ id: 'a4_pickup_shard_top',     x: 2660, y: 887,  zone: 'odlamek' }),
  Object.freeze({ id: 'a4_pickup_shard_fissure', x: 2265, y: 1197, zone: 'odlamek' }),
  Object.freeze({ id: 'a4_pickup_mine_west',     x: 1675, y: 1996, zone: 'kopalnia' }),
  Object.freeze({ id: 'a4_pickup_mine_top',      x: 2455, y: 2000, zone: 'kopalnia' }),
  Object.freeze({ id: 'a4_pickup_mine_cave',     x: 2395, y: 2398, zone: 'kopalnia' }),
  Object.freeze({ id: 'a4_pickup_bastion_ne',    x: 4845, y: 1288, zone: 'bastion' }),
  Object.freeze({ id: 'a4_pickup_bastion_sw',    x: 3925, y: 1746, zone: 'bastion' }),
  Object.freeze({ id: 'a4_pickup_bastion_low',   x: 4215, y: 2072, zone: 'bastion' })
]);

export const ARENA_4_CONFIG = {
  id: 'arena-4',
  alias: 'ARENA_4_ORBITAL_BELT',
  name: 'Pas Orbitalny',
  subtitle: 'SEKTOR 04 // PAS ORBITALNY',
  width: ARENA_4_WORLD_W,
  height: ARENA_4_WORLD_H,
  bounds: { minX: 0, maxX: ARENA_4_WORLD_W, minY: 0, maxY: ARENA_4_WORLD_H },
  mainDeckY: 1986,
  waterLineY: ARENA_4_ABYSS_DEATH_Y,
  hazardZoneY: ARENA_4_ABYSS_DEATH_Y,
  abyssDeathY: ARENA_4_ABYSS_DEATH_Y,
  ctfBases: ARENA_4_CTF_BASES,
  barrelSpawns: ARENA_4_BARREL_SPAWNS,
  pickupSpawns: ARENA_4_PICKUP_SPAWNS,
  planetoids: ARENA_4_PLANETOID_DEFS,
  // 12 zbalansowanych punktow spawnu (6 CYAN: Odlamek + Kopalnia, 6 ORANGE: Bastion)
  // Konwencja: y = surfaceY - 72
  spawns: [
    // CYAN (lewe planetoidy: Odlamek + Kopalnia)
    { x: 2210, y: 867 - 72,  facing: 1,  team: 'CYAN' },
    { x: 2515, y: 873 - 72,  facing: 1,  team: 'CYAN' },
    { x: 2110, y: 1191 - 72, facing: 1,  team: 'CYAN' },
    { x: 1675, y: 1996 - 72, facing: 1,  team: 'CYAN' },
    { x: 2455, y: 2000 - 72, facing: 1,  team: 'CYAN' },
    { x: 2540, y: 2380 - 72, facing: 1,  team: 'CYAN' },
    // ORANGE (prawy Bastion: gorne grzbiety, arterie, dolna polka groty)
    { x: 3795, y: 1258 - 72, facing: -1, team: 'ORANGE' },
    { x: 4695, y: 1262 - 72, facing: -1, team: 'ORANGE' },
    { x: 3775, y: 1762 - 72, facing: -1, team: 'ORANGE' },
    { x: 4565, y: 1792 - 72, facing: -1, team: 'ORANGE' },
    { x: 5005, y: 1770 - 72, facing: -1, team: 'ORANGE' },
    { x: 4215, y: 2072 - 72, facing: -1, team: 'ORANGE' }
  ]
};
