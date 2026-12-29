// =========================================================================
// ARENAS/ARENA4/LAYOUT.JS - SEKTOR 04: PAS ORBITALNY (7600x4400 PX)
// 3 znacznie powiekszone planetoidy (r = 680 / 900 / 1120) z rozbudowana siecia
// niekrzyzujacych sie, organicznych korytarzy oraz terminalami w izbach bojowych
// bezposrednio na plecach zamkow dzial (cienka gródz kazamaty ~58-62 px):
// - P-01 ODLAMEK (lewa gorna, r=680): 2 rozlaczne korytarze (gorny luk bojowy
//   przez izbe za zamkiem Podwojnego Dzialka + dolny kanal obejsciowy)
// - P-02 KOPALNIA (lewa dolna, r=900): 3 rozlaczne poziomy oddzielone litymi
//   przegrodami (Poziom 1 za Mozdzierzem, Poziom 2 krety chodnik kopalniany,
//   Poziom 3 dolna sztolnia z niskim skosnym stropem <136 px)
// - P-03 BASTION (prawa, r=1120): 4 rozlaczne strefy bez skrzyzowania +
//   (zachodni bunkier Railguna, gorny tunel grzbietowy, srodkowo-wschodnie
//   katakumby, dolno-wschodnia grota bazy Red CTF)
// Przeloty miedzy planetoidami wylacznie na jetpacku (ZERO strumieni wypychajacych).
// Formacja leci w lewy dol (-0.96, +0.28); ogon pasa i wyprzedzane odlamki suna w (+0.96, -0.28).
// Czysty modul lisciowy (0 importow, 0 cykli). ZERO EMOJIS.
// =========================================================================

export const ARENA_4_WORLD_W = 7600;
export const ARENA_4_WORLD_H = 4400;
export const ARENA_4_ABYSS_DEATH_Y = 4320;

// Wektor lotu formacji 3 planetoid (w strone lewego dolu) oraz przeciwny wektor ogona/wyprzedzania
export const ARENA_4_FLIGHT_DIR_X = -0.96;
export const ARENA_4_FLIGHT_DIR_Y = 0.28;
export const ARENA_4_TAIL_DIR_X = 0.96;
export const ARENA_4_TAIL_DIR_Y = -0.28;

export const ARENA_4_ASSET_URLS = Object.freeze({
  preview: 'assets/arena4_preview.webp'
});

// Bazy CTF: Blue na grzbiecie KOPALNI, Red w oslonietej dolno-wschodniej grocie BASTIONU
export const ARENA_4_CTF_BASES = Object.freeze({
  blue: Object.freeze({ x: 2130, y: 2298 }),
  red: Object.freeze({ x: 5490, y: 2406 })
});

const DEG_TO_RAD = Math.PI / 180;

// Definicje 3 powiekszonych planetoid (promienie 680 / 900 / 1120 <= 1150 pod WebP 2048px w Etapie 2B)
// Predkosci katowe przeskalowane w dol proporcjonalnie do promieni (predkosc liniowa krawedzi ~258-279 px/s)
// oraz ciezsze, wolniejsze naprowadzanie luf (P-01: 1.05 > P-02: 0.78 > P-03: 0.60 rad/s)
export const ARENA_4_PLANETOID_DEFS = Object.freeze([
  Object.freeze({
    id: 'ODLAMEK',
    code: 'P-01',
    name: 'ODLAMEK',
    role: 'ZWIADOWCZA',
    cx: 2640,
    cy: 1260,
    radius: 680,
    maxAngularSpeed: 0.41,        // ~23.5 deg/s (krawedz ~279 px/s)
    angularAccel: 0.62,           // ~0.66 s rozpedzania do pelnej predkosci
    angularDamping: 0.80,         // ~0.51 s ciezkiego wyhamowywania po puszczeniu sterowania
    returnDuration: 4.8,          // ~4.8 s plynny powrot do 0 deg
    rockFill: '#2c3545',
    rockStroke: '#64748b',
    rockRidgeColor: '#3f4d63',
    channelFill: '#0e1524',
    linerColor: '#38bdf8',
    accentColor: '#38bdf8',
    terminal: Object.freeze({
      localX: 482,
      localY: -84,
      interactRadius: 82,
      breechAnchor: Object.freeze({ localX: 510, localY: -108 }),
      cableWaypoints: Object.freeze([
        Object.freeze([482, -84]),
        Object.freeze([496, -84]),
        Object.freeze([505, -94]),
        Object.freeze([510, -108])
      ])
    }),
    turret: Object.freeze({
      type: 'TWIN_AUTOCANNON',
      name: 'PODWOJNE DZIALKO',
      short: 'DZIALKO',
      localX: 556,
      localY: -102,
      baseAngle: 0.14,
      maxArcRad: 38 * DEG_TO_RAD,
      maxArcDeg: 38,
      turretSlewSpeed: 1.05,      // rad/s (~60 deg/s, najlzejsze z 3 dzial)
      turretSlewAccel: 3.40,      // rad/s^2 plynny rozruch i hamowanie lufy
      barrelLen: 56,
      barrelSpacing: 8,
      recoilKick: 14,
      recoilReturnSec: 0.14,
      casemateAnchor: Object.freeze({ localX: 556, localY: -102 }),
      barrelPivot: Object.freeze({ localX: 556, localY: -102 }),
      recoilAxis: Object.freeze({ dx: -1, dy: 0 }),
      muzzleOffset: Object.freeze({ x: 56, y: 0 }),
      sprites: null,
      fireInterval: 0.115,
      projectileSpeed: 29,
      damage: 24,
      maxAmmo: 80,
      color: '#38bdf8'
    }),
    thrusters: Object.freeze([
      Object.freeze({ localX: -505, localY: -275, dirX: 0, dirY: -1, spinSign: 1 }),
      Object.freeze({ localX: 505, localY: 280, dirX: 0, dirY: 1, spinSign: 1 }),
      Object.freeze({ localX: 515, localY: -255, dirX: 0, dirY: -1, spinSign: -1 }),
      Object.freeze({ localX: -515, localY: 270, dirX: 0, dirY: 1, spinSign: -1 })
    ]),
    // 2 rozlaczne korytarze: [0] gorny luk bojowy za zamkiem dzialka, [1] dolny kanal obejsciowy
    cavePolygons: Object.freeze([
      Object.freeze([
        [-435, -268], [-415, -198], [-275, -214], [-120, -228], [30, -238], [185, -242],
        [190, -356], [340, -342], [344, -230], [510, -222], [510, -84],
        [420, -84], [280, -88], [100, -96], [-80, -88], [-260, -76], [-420, -58], [-560, -45]
      ]),
      Object.freeze([
        [-460, 92], [-340, 106], [-185, 96], [-30, 84], [130, 92], [290, 106], [445, 92],
        [615, 210], [518, 228], [370, 246], [210, 234], [50, 220], [-110, 228], [-270, 246], [-430, 240], [-635, 222]
      ])
    ]),
    caveBraces: Object.freeze([
      Object.freeze({ x1: -340, y1: -210, x2: -328, y2: -70 }),
      Object.freeze({ x1: -120, y1: -230, x2: -110, y2: -88 }),
      Object.freeze({ x1: 110, y1: -240, x2: 116, y2: -94 }),
      Object.freeze({ x1: 356, y1: -228, x2: 362, y2: -84 }),
      Object.freeze({ x1: -310, y1: 106, x2: -302, y2: 244 }),
      Object.freeze({ x1: 20, y1: 84, x2: 28, y2: 222 }),
      Object.freeze({ x1: 340, y1: 106, x2: 348, y2: 244 })
    ])
  }),
  Object.freeze({
    id: 'KOPALNIA',
    code: 'P-02',
    name: 'KOPALNIA',
    role: 'GORNICZA',
    cx: 2280,
    cy: 2860,
    radius: 900,
    maxAngularSpeed: 0.31,        // ~17.8 deg/s (krawedz ~279 px/s)
    angularAccel: 0.40,           // ~0.78 s rozpedzania do pelnej predkosci
    angularDamping: 0.52,         // ~0.60 s ciezkiego wyhamowywania
    returnDuration: 5.4,          // ~5.4 s plynny powrot do 0 deg
    rockFill: '#39312b',
    rockStroke: '#927962',
    rockRidgeColor: '#4e4239',
    channelFill: '#120f0d',
    linerColor: '#f97316',
    accentColor: '#f97316',
    terminal: Object.freeze({
      localX: 590,
      localY: -312,
      interactRadius: 82,
      breechAnchor: Object.freeze({ localX: 618, localY: -346 }),
      cableWaypoints: Object.freeze([
        Object.freeze([590, -312]),
        Object.freeze([604, -312]),
        Object.freeze([613, -324]),
        Object.freeze([618, -346])
      ])
    }),
    turret: Object.freeze({
      type: 'NAPALM_MORTAR',
      name: 'MOZDZIERZ NAPALMOWY',
      short: 'MOZDZIERZ',
      localX: 662,
      localY: -366,
      baseAngle: -0.34,
      maxArcRad: 35 * DEG_TO_RAD,
      maxArcDeg: 35,
      turretSlewSpeed: 0.78,      // rad/s (~44.7 deg/s, ciezki mozdzierz)
      turretSlewAccel: 2.30,      // rad/s^2
      barrelLen: 56,
      recoilKick: 20,
      recoilReturnSec: 0.38,
      casemateAnchor: Object.freeze({ localX: 662, localY: -366 }),
      barrelPivot: Object.freeze({ localX: 662, localY: -366 }),
      recoilAxis: Object.freeze({ dx: -1, dy: 0 }),
      muzzleOffset: Object.freeze({ x: 56, y: 0 }),
      sprites: null,
      fireInterval: 0.86,
      projectileSpeed: 20.4,
      gravity: 0.22,
      damage: 68,
      blastRadius: 145,
      maxAmmo: 18,
      color: '#f97316'
    }),
    thrusters: Object.freeze([
      Object.freeze({ localX: -660, localY: -340, dirX: 0, dirY: -1, spinSign: 1 }),
      Object.freeze({ localX: 660, localY: 430, dirX: 0, dirY: 1, spinSign: 1 }),
      Object.freeze({ localX: 645, localY: -415, dirX: 0, dirY: -1, spinSign: -1 }),
      Object.freeze({ localX: -655, localY: 425, dirX: 0, dirY: 1, spinSign: -1 })
    ]),
    // 3 calkowicie rozlaczne poziomy bez krzyzowania:
    // [0] Poziom 1 (gorna galeria za mozdzierzem), [1] Poziom 2 (srodkowy chodnik), [2] Poziom 3 (dolna sztolnia z niskim stropem <136px)
    cavePolygons: Object.freeze([
      Object.freeze([
        [-385, -468], [-365, -418], [-220, -422], [-65, -428], [65, -432], [170, -424],
        [190, -528], [420, -516], [452, -436], [616, -436], [618, -312],
        [540, -312], [420, -298], [240, -292], [60, -286], [-120, -290], [-300, -282], [-460, -286], [-615, -266]
      ]),
      Object.freeze([
        [-520, -136], [-390, -144], [-240, -126], [-90, -150], [70, -132], [230, -146], [390, -126], [530, -134],
        [752, 34], [610, 12], [460, 28], [310, 10], [160, 26], [0, 8], [-160, 24], [-320, 6], [-470, 28], [-600, 12], [-752, 34]
      ]),
      Object.freeze([
        [-605, 178], [-470, 190], [-320, 182], [-165, 192], [0, 184], [160, 232], [320, 248], [485, 212], [605, 174],
        [828, 346], [630, 340], [480, 352], [340, 366], [210, 358], [60, 338], [-110, 350], [-280, 334], [-450, 348], [-620, 336], [-828, 342]
      ])
    ]),
    caveBraces: Object.freeze([
      Object.freeze({ x1: -340, y1: -420, x2: -332, y2: -282 }),
      Object.freeze({ x1: -40, y1: -428, x2: -32, y2: -288 }),
      Object.freeze({ x1: 440, y1: -436, x2: 446, y2: -300 }),
      Object.freeze({ x1: -440, y1: -136, x2: -432, y2: 24 }),
      Object.freeze({ x1: -90, y1: -140, x2: -82, y2: 14 }),
      Object.freeze({ x1: 240, y1: -132, x2: 248, y2: 18 }),
      Object.freeze({ x1: 540, y1: -140, x2: 548, y2: 22 }),
      Object.freeze({ x1: -420, y1: 186, x2: -412, y2: 344 }),
      Object.freeze({ x1: -40, y1: 188, x2: -32, y2: 346 }),
      Object.freeze({ x1: 320, y1: 248, x2: 328, y2: 364 }),
      Object.freeze({ x1: 580, y1: 192, x2: 588, y2: 344 })
    ])
  }),
  Object.freeze({
    id: 'BASTION',
    code: 'P-03',
    name: 'BASTION',
    role: 'DOWODZENIA',
    cx: 4820,
    cy: 2080,
    radius: 1120,
    maxAngularSpeed: 0.23,        // ~13.2 deg/s (krawedz ~258 px/s, najciezszy kolos)
    angularAccel: 0.25,           // ~0.92 s rozpedzania do pelnej predkosci
    angularDamping: 0.34,         // ~0.68 s masywnego wyhamowywania
    returnDuration: 6.0,          // ~6.0 s ciezki powrot do 0 deg
    rockFill: '#263042',
    rockStroke: '#64748b',
    rockRidgeColor: '#37465f',
    channelFill: '#0c121e',
    linerColor: '#22d3ee',
    accentColor: '#a855f7',
    terminal: Object.freeze({
      localX: -880,
      localY: -132,
      interactRadius: 82,
      breechAnchor: Object.freeze({ localX: -908, localY: -158 }),
      cableWaypoints: Object.freeze([
        Object.freeze([-880, -132]),
        Object.freeze([-894, -132]),
        Object.freeze([-904, -142]),
        Object.freeze([-908, -158])
      ])
    }),
    turret: Object.freeze({
      type: 'RAILGUN',
      name: 'DZIALO SZYNOWE',
      short: 'RAILGUN',
      localX: -956,
      localY: -158,
      baseAngle: Math.PI,
      maxArcRad: 32 * DEG_TO_RAD,
      maxArcDeg: 32,
      turretSlewSpeed: 0.60,      // rad/s (~34.4 deg/s, najciezsze i najbardziej precyzyjne)
      turretSlewAccel: 1.65,      // rad/s^2
      barrelLen: 76,
      railGap: 10,
      recoilKick: 14,
      recoilReturnSec: 0.24,
      casemateAnchor: Object.freeze({ localX: -956, localY: -158 }),
      barrelPivot: Object.freeze({ localX: -956, localY: -158 }),
      recoilAxis: Object.freeze({ dx: -1, dy: 0 }),
      muzzleOffset: Object.freeze({ x: 76, y: 0 }),
      sprites: null,
      chargeTime: 0.42,
      fireInterval: 1.45,
      damage: 95,
      range: 5000,
      maxAmmo: 12,
      color: '#a855f7'
    }),
    thrusters: Object.freeze([
      Object.freeze({ localX: -860, localY: -475, dirX: 0, dirY: -1, spinSign: 1 }),
      Object.freeze({ localX: 845, localY: 455, dirX: 0, dirY: 1, spinSign: 1 }),
      Object.freeze({ localX: 825, localY: -465, dirX: 0, dirY: -1, spinSign: -1 }),
      Object.freeze({ localX: -845, localY: 455, dirX: 0, dirY: 1, spinSign: -1 })
    ]),
    // 4 rozlaczne strefy wnetrza oddzielone grubym litym rdzeniem (ZERO skrzyzowania +):
    // [0] zachodni bunkier Railguna, [1] gorny tunel grzbietowy, [2] srodkowo-wschodnie katakumby, [3] dolno-wschodnia grota CTF
    cavePolygons: Object.freeze([
      Object.freeze([
        [-850, -412], [-640, -338], [-566, -170], [-556, 20], [-560, 206],
        [-700, 212], [-870, 204], [-1048, 210], [-974, 48], [-908, 42], [-908, -132], [-908, -280]
      ]),
      Object.freeze([
        [-612, -510], [-480, -480], [-260, -504], [-20, -518], [220, -514], [460, -494], [648, -462],
        [560, -338], [380, -356], [180, -370], [-40, -378], [-260, -366], [-460, -346], [-640, -338]
      ]),
      Object.freeze([
        [560, -338], [725, -342], [715, -268], [645, -190], [700, -134], [835, -120],
        [930, 22], [840, 14], [730, 28], [610, 12], [460, 30], [310, 16], [165, 22], [210, -152], [400, -170], [540, -200]
      ]),
      Object.freeze([
        [160, 260], [210, 245], [340, 198], [500, 174], [660, 184], [815, 172],
        [1045, 328], [830, 324], [670, 326], [510, 342], [360, 372], [342, 535], [375, 668], [155, 565], [150, 360]
      ])
    ]),
    caveBraces: Object.freeze([
      Object.freeze({ x1: -908, y1: -260, x2: -580, y2: -248 }),
      Object.freeze({ x1: -724, y1: -56, x2: -556, y2: -46 }),
      Object.freeze({ x1: -870, y1: 42, x2: -862, y2: 204 }),
      Object.freeze({ x1: -340, y1: -494, x2: -332, y2: -356 }),
      Object.freeze({ x1: 60, y1: -516, x2: 68, y2: -374 }),
      Object.freeze({ x1: 420, y1: -496, x2: 428, y2: -352 }),
      Object.freeze({ x1: 460, y1: -176, x2: 468, y2: 28 }),
      Object.freeze({ x1: 760, y1: -126, x2: 768, y2: 26 }),
      Object.freeze({ x1: 520, y1: 176, x2: 528, y2: 342 }),
      Object.freeze({ x1: 820, y1: 172, x2: 828, y2: 324 }),
      Object.freeze({ x1: 158, y1: 410, x2: 350, y2: 422 })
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
  // PLANETOIDA 1: P-01 ODLAMEK (LEWA GORNA, ZWIADOWCZA) - cx=2640, cy=1260, r=680
  // 2 rozlaczne, niekrzyzujace sie korytarze oddzielone lita przegroda >= 160 px:
  // 1) Gorny luk bojowy (zachod -> izba za zamkiem Podwojnego Dzialka -> gorny wylot)
  // 2) Dolny kanal obejsciowy pod brzuchem Odlamka
  // =========================================================================
  makePlanetoidPolygon({
    id: 'a4_p1_nw_cap',
    name: 'Odlamek - Gorny Pancerz Zachodni',
    planetoidId: 'ODLAMEK',
    localPoints: [
      [-420, -338],
      [-265, -360],
      [-110, -372],
      [50, -368],
      [190, -356],
      [185, -242],
      [30, -238],
      [-120, -228],
      [-275, -214],
      [-415, -198],
      [-435, -268]
    ],
    surfaceIndices: [0, 1, 2, 3, 4]
  }),
  makePlanetoidPolygon({
    id: 'a4_p1_east_casemate',
    name: 'Odlamek - Wschodnia Kazamata Dzialka',
    planetoidId: 'ODLAMEK',
    localPoints: [
      [340, -342],
      [450, -318],
      [542, -282],
      [572, -162],
      [570, -48],
      [554, 18],
      [510, 12],
      [510, -84],
      [510, -222],
      [344, -230]
    ],
    surfaceIndices: [0, 1, 2]
  }),
  makePlanetoidPolygon({
    id: 'a4_p1_mid_divider',
    name: 'Odlamek - Lita Przegroda Miedzy Korytarzami',
    planetoidId: 'ODLAMEK',
    localPoints: [
      [-560, -45],
      [-420, -58],
      [-260, -76],
      [-80, -88],
      [100, -96],
      [280, -88],
      [420, -84],
      [510, -84],
      [510, 12],
      [554, 18],
      [525, 62],
      [445, 92],
      [290, 106],
      [130, 92],
      [-30, 84],
      [-185, 96],
      [-340, 106],
      [-460, 92],
      [-525, 32]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5, 6, 7]
  }),
  makePlanetoidPolygon({
    id: 'a4_p1_bottom',
    name: 'Odlamek - Podstawa i Podloga Dolnego Kanalu',
    planetoidId: 'ODLAMEK',
    localPoints: [
      [-635, 222],
      [-430, 240],
      [-270, 246],
      [-110, 228],
      [50, 220],
      [210, 234],
      [370, 246],
      [518, 228],
      [615, 210],
      [518, 342],
      [365, 442],
      [175, 502],
      [-25, 514],
      [-225, 492],
      [-405, 422],
      [-555, 326]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5, 6, 7, 8]
  }),

  // =========================================================================
  // PLANETOIDA 2: P-02 KOPALNIA (LEWA DOLNA, GORNICZA) - cx=2280, cy=2860, r=900
  // 3 calkowicie rozlaczne poziomy oddzielone 2 litymi przegrodami (ZERO szybow pionowych):
  // 1) Poziom 1: gorna galeria bojowa za zamkiem Mozdzierza + wylot na grzbiet
  // 2) Poziom 2: srodkowy krety chodnik kopalniany ze skalnymi oslonami
  // 3) Poziom 3: dolna gleboka sztolnia z lokalnym niskim skosnym stropem < 136 px
  // =========================================================================
  makePlanetoidPolygon({
    id: 'a4_p2_top_roof',
    name: 'Kopalnia - Gorny Grzbiet Zachodni',
    planetoidId: 'KOPALNIA',
    localPoints: [
      [-375, -522],
      [-260, -548],
      [-150, -562],
      [20, -558],
      [130, -542],
      [190, -528],
      [170, -424],
      [65, -432],
      [-65, -428],
      [-220, -422],
      [-365, -418],
      [-385, -468]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5]
  }),
  makePlanetoidPolygon({
    id: 'a4_p2_mortar_casemate',
    name: 'Kopalnia - Kazamata Mozdzierza Napalmowego',
    planetoidId: 'KOPALNIA',
    localPoints: [
      [420, -516],
      [545, -488],
      [648, -438],
      [682, -338],
      [668, -264],
      [618, -264],
      [618, -312],
      [616, -436],
      [452, -436]
    ],
    surfaceIndices: [0, 1, 2]
  }),
  makePlanetoidPolygon({
    id: 'a4_p2_upper_divider',
    name: 'Kopalnia - Gorna Lita Przegroda Skalna (Poziom 1 / Poziom 2)',
    planetoidId: 'KOPALNIA',
    localPoints: [
      [-615, -266],
      [-460, -286],
      [-300, -282],
      [-120, -290],
      [60, -286],
      [240, -292],
      [420, -298],
      [540, -312],
      [618, -312],
      [618, -264],
      [668, -264],
      [615, -196],
      [530, -134],
      [390, -126],
      [230, -146],
      [70, -132],
      [-90, -150],
      [-240, -126],
      [-390, -144],
      [-520, -136],
      [-565, -205]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5, 6, 7, 8]
  }),
  makePlanetoidPolygon({
    id: 'a4_p2_lower_divider',
    name: 'Kopalnia - Dolna Lita Przegroda Skalna (Poziom 2 / Poziom 3)',
    planetoidId: 'KOPALNIA',
    localPoints: [
      [-752, 34],
      [-600, 12],
      [-470, 28],
      [-320, 6],
      [-160, 24],
      [0, 8],
      [160, 26],
      [310, 10],
      [460, 28],
      [610, 12],
      [752, 34],
      [675, 112],
      [605, 174],
      [485, 212],
      [320, 248],
      [160, 232],
      [0, 184],
      [-165, 192],
      [-320, 182],
      [-470, 190],
      [-605, 178],
      [-675, 112]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
  }),
  makePlanetoidPolygon({
    id: 'a4_p2_bottom_base',
    name: 'Kopalnia - Pofalowane Dno Dolnej Sztolni (Poziom 3)',
    planetoidId: 'KOPALNIA',
    localPoints: [
      [-828, 342],
      [-620, 336],
      [-450, 348],
      [-280, 334],
      [-110, 350],
      [60, 338],
      [210, 358],
      [340, 366],
      [480, 352],
      [630, 340],
      [828, 346],
      [704, 472],
      [512, 578],
      [268, 636],
      [-10, 650],
      [-285, 622],
      [-525, 558],
      [-712, 464]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
  }),

  // =========================================================================
  // PLANETOIDA 3: P-03 BASTION (PRAWA, DOWODZENIA) - cx=4820, cy=2080, r=1120
  // 4 calkowicie rozlaczne strefy oddzielone grubym litym rdzeniem (ZERO skrzyzowan +):
  // 1) Zachodni bunkier bojowy Railguna (wejscie NW <-> izba za zamkiem <-> polka SW)
  // 2) Gorny tunel grzbietowy pod polnocna kopula
  // 3) Srodkowo-wschodnie katakumby flankujace
  // 4) Dolno-wschodnia grota bazy Red CTF
  // =========================================================================
  makePlanetoidPolygon({
    id: 'a4_p3_west_casemate',
    name: 'Bastion - Zachodnia Kazamata Railguna',
    planetoidId: 'BASTION',
    localPoints: [
      [-940, -396],
      [-850, -412],
      [-908, -280],
      [-908, -132],
      [-908, 42],
      [-974, 48],
      [-974, -62],
      [-968, -158],
      [-966, -286]
    ],
    surfaceIndices: [0, 1]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_bunker_shelf',
    name: 'Bastion - Polka Terminala Zachodniego Bunkra',
    planetoidId: 'BASTION',
    localPoints: [
      [-908, -132],
      [-736, -132],
      [-724, -54],
      [-780, 42],
      [-908, 42]
    ],
    surfaceIndices: [0, 1]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_sw_ledge',
    name: 'Bastion - Dolno-Zachodnia Polka Bunkra',
    planetoidId: 'BASTION',
    localPoints: [
      [-1052, 232],
      [-920, 204],
      [-700, 212],
      [-560, 206],
      [-525, 368],
      [-598, 535],
      [-748, 488],
      [-892, 402],
      [-1004, 298]
    ],
    surfaceIndices: [0, 1, 2, 3]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_north_dome',
    name: 'Bastion - Polnocna Kopula Gornego Tunelu',
    planetoidId: 'BASTION',
    localPoints: [
      [-580, -596],
      [-380, -642],
      [-160, -668],
      [80, -670],
      [320, -650],
      [540, -610],
      [680, -562],
      [648, -462],
      [460, -494],
      [220, -514],
      [-20, -518],
      [-260, -504],
      [-480, -480],
      [-612, -510]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5, 6]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_central_core',
    name: 'Bastion - Lity Rdzen Centralny',
    planetoidId: 'BASTION',
    localPoints: [
      [-640, -338],
      [-460, -346],
      [-260, -366],
      [-40, -378],
      [180, -370],
      [380, -356],
      [560, -338],
      [540, -200],
      [400, -170],
      [210, -152],
      [165, 22],
      [160, 260],
      [150, 360],
      [155, 565],
      [-30, 622],
      [-240, 616],
      [-440, 582],
      [-598, 535],
      [-525, 368],
      [-560, 206],
      [-556, 20],
      [-566, -170]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5, 6]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_ne_armor',
    name: 'Bastion - Polnocno-Wschodni Pancerz Katakumb',
    planetoidId: 'BASTION',
    localPoints: [
      [725, -342],
      [815, -288],
      [875, -212],
      [835, -120],
      [700, -134],
      [645, -190],
      [715, -268]
    ],
    surfaceIndices: [0, 1, 2]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_east_divider',
    name: 'Bastion - Wschodnia Przegroda (Katakumby / Grota CTF)',
    planetoidId: 'BASTION',
    localPoints: [
      [165, 22],
      [310, 16],
      [460, 30],
      [610, 12],
      [730, 28],
      [840, 14],
      [930, 22],
      [895, 108],
      [815, 172],
      [660, 184],
      [500, 174],
      [340, 198],
      [210, 245],
      [160, 260]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5, 6]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_se_floor',
    name: 'Bastion - Podloga Dolno-Wschodniej Groty CTF',
    planetoidId: 'BASTION',
    localPoints: [
      [360, 372],
      [510, 342],
      [670, 326],
      [830, 324],
      [1045, 328],
      [924, 466],
      [768, 578],
      [585, 646],
      [375, 668],
      [342, 535]
    ],
    surfaceIndices: [0, 1, 2, 3, 4]
  })
];

// 8 beczek wybuchowych rozmieszczonych w korytarzach i na polkach wszystkich 3 planetoid
// Konwencja: x = centerX - 13, y = surfaceY - 38 (BARREL_CONFIG: 26x38)
export const ARENA_4_BARREL_SPAWNS = Object.freeze([
  Object.freeze({ id: 'a4_barrel_shard_top',      type: 'EXPLOSIVE', planetoidId: 'ODLAMEK',  x: 2530 - 13, y: 888 - 38,  angle: 0 }),
  Object.freeze({ id: 'a4_barrel_shard_lower',    type: 'EXPLOSIVE', planetoidId: 'ODLAMEK',  x: 2690 - 13, y: 1480 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_mine_ridge',     type: 'EXPLOSIVE', planetoidId: 'KOPALNIA', x: 2300 - 13, y: 2302 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_mine_mid',       type: 'EXPLOSIVE', planetoidId: 'KOPALNIA', x: 2120 - 13, y: 2884 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_mine_deep',      type: 'EXPLOSIVE', planetoidId: 'KOPALNIA', x: 2170 - 13, y: 3210 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_bastion_north',  type: 'EXPLOSIVE', planetoidId: 'BASTION',  x: 5000 - 13, y: 1710 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_bastion_cat',    type: 'EXPLOSIVE', planetoidId: 'BASTION',  x: 5280 - 13, y: 2110 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_bastion_grotto', type: 'EXPLOSIVE', planetoidId: 'BASTION',  x: 5330 - 13, y: 2422 - 38, angle: 0 })
]);

// 8 punktow pojawiania sie broni / amunicji / power-upow na wszystkich 3 planetoidach
export const ARENA_4_PICKUP_SPAWNS = Object.freeze([
  Object.freeze({ id: 'a4_pickup_shard_top',      x: 2690, y: 892,  zone: 'odlamek' }),
  Object.freeze({ id: 'a4_pickup_shard_upper',    x: 2740, y: 1164, zone: 'odlamek' }),
  Object.freeze({ id: 'a4_pickup_mine_l1',        x: 2340, y: 2574, zone: 'kopalnia' }),
  Object.freeze({ id: 'a4_pickup_mine_l2',        x: 2740, y: 2888, zone: 'kopalnia' }),
  Object.freeze({ id: 'a4_pickup_mine_l3',        x: 2620, y: 3226, zone: 'kopalnia' }),
  Object.freeze({ id: 'a4_pickup_bastion_north',  x: 4660, y: 1412, zone: 'bastion' }),
  Object.freeze({ id: 'a4_pickup_bastion_sw',     x: 4120, y: 2292, zone: 'bastion' }),
  Object.freeze({ id: 'a4_pickup_bastion_cat',    x: 5550, y: 2108, zone: 'bastion' })
]);

export const ARENA_4_CONFIG = {
  id: 'arena-4',
  alias: 'ARENA_4_ORBITAL_BELT',
  name: 'Pas Orbitalny',
  subtitle: 'SEKTOR 04 // PAS ORBITALNY',
  width: ARENA_4_WORLD_W,
  height: ARENA_4_WORLD_H,
  bounds: { minX: 0, maxX: ARENA_4_WORLD_W, minY: 0, maxY: ARENA_4_WORLD_H },
  mainDeckY: 2298,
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
    { x: 2360, y: 900 - 72,  facing: 1,  team: 'CYAN' },
    { x: 3090, y: 942 - 72,  facing: 1,  team: 'CYAN' },
    { x: 2370, y: 1506 - 72, facing: 1,  team: 'CYAN' },
    { x: 1820, y: 2574 - 72, facing: 1,  team: 'CYAN' },
    { x: 2440, y: 2886 - 72, facing: 1,  team: 'CYAN' },
    { x: 2910, y: 3200 - 72, facing: 1,  team: 'CYAN' },
    // ORANGE (prawy Bastion: polnocna kopula, tunel grzbietowy, bunkier SW, katakumby, grota CTF)
    { x: 4440, y: 1438 - 72, facing: -1, team: 'ORANGE' },
    { x: 5140, y: 1430 - 72, facing: -1, team: 'ORANGE' },
    { x: 4780, y: 1702 - 72, facing: -1, team: 'ORANGE' },
    { x: 3900, y: 2284 - 72, facing: -1, team: 'ORANGE' },
    { x: 5430, y: 2092 - 72, facing: -1, team: 'ORANGE' },
    { x: 5650, y: 2404 - 72, facing: -1, team: 'ORANGE' }
  ]
};
