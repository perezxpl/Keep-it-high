// =========================================================================
// ARENAS/ARENA4/LAYOUT.JS - SEKTOR 04: PAS ORBITALNY (6600x3600 PX)
// 3 unikalne, masywne planetoidy z niekrzyzujacymi sie, organicznymi kanalami:
// - P-01 ODLAMEK (lewa gorna, r=500): jedna wygieta szczelina (S-luk) od zachodu
//   przez komore terminala za zamkiem wschodniego Podwojnego Dzialka na gorny grzbiet
// - P-02 KOPALNIA (lewa dolna, r=680): 2 calkowicie rozlaczne poziomy oddzielone lita
//   przegroda skalna (gorny chodnik bojowy za Mozdzierzem + dolna pofalowana sztolnia
//   ze skosnym niskim stropem <136 px)
// - P-03 BASTION (prawa, r=860): 2 calkowicie rozlaczne strefy oddzielone grubym litym
//   rdzeniem (zachodni bunkier za Railgunem + wschodnia grota lukowa z baza Red CTF)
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

// Bazy CTF: Blue na grzbiecie KOPALNI, Red w oslonietej wschodniej grocie lukowej BASTIONU
export const ARENA_4_CTF_BASES = Object.freeze({
  blue: Object.freeze({ x: 2145, y: 1852 }),
  red: Object.freeze({ x: 4815, y: 1834 })
});

const DEG_TO_RAD = Math.PI / 180;

// Definicje 3 unikalnych planetoid (promienie <= 880 px pod bezszwowe WebP <= 2048 px w Etapie 2B)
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
      localX: 268,
      localY: -42,
      interactRadius: 86,
      breechAnchor: Object.freeze({ localX: 318, localY: -66 }),
      cableWaypoints: Object.freeze([
        Object.freeze([268, -42]),
        Object.freeze([292, -42]),
        Object.freeze([312, -50]),
        Object.freeze([318, -66])
      ])
    }),
    turret: Object.freeze({
      type: 'TWIN_AUTOCANNON',
      name: 'PODWOJNE DZIALKO',
      short: 'DZIALKO',
      localX: 416,
      localY: -58,
      baseAngle: 0.14,
      maxArcRad: 38 * DEG_TO_RAD,
      maxArcDeg: 38,
      barrelLen: 52,
      barrelSpacing: 8,
      recoilKick: 14,
      recoilReturnSec: 0.14,
      casemateAnchor: Object.freeze({ localX: 416, localY: -58 }),
      barrelPivot: Object.freeze({ localX: 416, localY: -58 }),
      recoilAxis: Object.freeze({ dx: -1, dy: 0 }),
      muzzleOffset: Object.freeze({ x: 52, y: 0 }),
      sprites: null,
      fireInterval: 0.115,
      projectileSpeed: 29,
      damage: 24,
      maxAmmo: 80,
      color: '#38bdf8'
    }),
    thrusters: Object.freeze([
      Object.freeze({ localX: -375, localY: -195, dirX: 0, dirY: -1, spinSign: 1 }),
      Object.freeze({ localX: 385, localY: 184, dirX: 0, dirY: 1, spinSign: 1 }),
      Object.freeze({ localX: 392, localY: -186, dirX: 0, dirY: -1, spinSign: -1 }),
      Object.freeze({ localX: -385, localY: 194, dirX: 0, dirY: 1, spinSign: -1 })
    ]),
    // Jedna wygieta szczelina (S-luk): zachod -> komora terminala za zamkiem -> gorny wylot
    cavePolygons: Object.freeze([
      Object.freeze([
        [-382, -88], [-245, -104], [-105, -126], [48, -154], [55, -242],
        [218, -232], [214, -172], [312, -162], [318, -42],
        [195, -42], [75, -18], [-65, 8], [-205, 34], [-345, 60], [-465, 82]
      ])
    ]),
    caveBraces: Object.freeze([
      Object.freeze({ x1: -265, y1: -98, x2: -250, y2: 44 }),
      Object.freeze({ x1: -108, y1: -124, x2: -94, y2: 14 }),
      Object.freeze({ x1: 38, y1: -152, x2: 52, y2: -14 }),
      Object.freeze({ x1: 218, y1: -170, x2: 224, y2: -42 })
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
      localX: 404,
      localY: -158,
      interactRadius: 86,
      breechAnchor: Object.freeze({ localX: 448, localY: -206 }),
      cableWaypoints: Object.freeze([
        Object.freeze([404, -158]),
        Object.freeze([428, -158]),
        Object.freeze([444, -172]),
        Object.freeze([448, -206])
      ])
    }),
    turret: Object.freeze({
      type: 'NAPALM_MORTAR',
      name: 'MOZDZIERZ NAPALMOWY',
      short: 'MOZDZIERZ',
      localX: 540,
      localY: -222,
      baseAngle: -0.34,
      maxArcRad: 35 * DEG_TO_RAD,
      maxArcDeg: 35,
      barrelLen: 52,
      recoilKick: 20,
      recoilReturnSec: 0.38,
      casemateAnchor: Object.freeze({ localX: 540, localY: -222 }),
      barrelPivot: Object.freeze({ localX: 540, localY: -222 }),
      recoilAxis: Object.freeze({ dx: -1, dy: 0 }),
      muzzleOffset: Object.freeze({ x: 52, y: 0 }),
      sprites: null,
      fireInterval: 0.86,
      projectileSpeed: 19.2,
      gravity: 0.22,
      damage: 68,
      blastRadius: 145,
      maxAmmo: 18,
      color: '#f97316'
    }),
    thrusters: Object.freeze([
      Object.freeze({ localX: -545, localY: -215, dirX: 0, dirY: -1, spinSign: 1 }),
      Object.freeze({ localX: 515, localY: 318, dirX: 0, dirY: 1, spinSign: 1 }),
      Object.freeze({ localX: 510, localY: -292, dirX: 0, dirY: -1, spinSign: -1 }),
      Object.freeze({ localX: -510, localY: 288, dirX: 0, dirY: 1, spinSign: -1 })
    ]),
    // Dwa calkowicie rozlaczne poziomy: [0] gorny chodnik bojowy, [1] dolna sztolnia wydobywcza
    cavePolygons: Object.freeze([
      Object.freeze([
        [-305, -296], [-210, -298], [-105, -300], [5, -302], [128, -296], [136, -388],
        [324, -376], [326, -294], [448, -286], [450, -158],
        [318, -158], [175, -162], [20, -156], [-140, -160], [-300, -152], [-445, -156]
      ]),
      Object.freeze([
        [-508, 34], [-380, 44], [-225, 48], [-75, 38], [75, 42],
        [205, 92], [345, 86], [468, 48], [520, 38],
        [652, 204], [525, 200], [395, 198], [265, 212], [145, 206],
        [5, 196], [-145, 206], [-295, 192], [-445, 198], [-648, 202]
      ])
    ]),
    caveBraces: Object.freeze([
      Object.freeze({ x1: -275, y1: -294, x2: -268, y2: -154 }),
      Object.freeze({ x1: -35, y1: -300, x2: -26, y2: -158 }),
      Object.freeze({ x1: 332, y1: -292, x2: 338, y2: -158 }),
      Object.freeze({ x1: -315, y1: 46, x2: -304, y2: 192 }),
      Object.freeze({ x1: -45, y1: 39, x2: -34, y2: 198 }),
      Object.freeze({ x1: 268, y1: 89, x2: 278, y2: 210 }),
      Object.freeze({ x1: 468, y1: 48, x2: 480, y2: 204 })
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
      localX: -628,
      localY: -116,
      interactRadius: 86,
      breechAnchor: Object.freeze({ localX: -670, localY: -142 }),
      cableWaypoints: Object.freeze([
        Object.freeze([-628, -116]),
        Object.freeze([-652, -116]),
        Object.freeze([-666, -124]),
        Object.freeze([-670, -142])
      ])
    }),
    turret: Object.freeze({
      type: 'RAILGUN',
      name: 'DZIALO SZYNOWE',
      short: 'RAILGUN',
      localX: -764,
      localY: -142,
      baseAngle: Math.PI,
      maxArcRad: 32 * DEG_TO_RAD,
      maxArcDeg: 32,
      barrelLen: 72,
      railGap: 10,
      recoilKick: 14,
      recoilReturnSec: 0.24,
      casemateAnchor: Object.freeze({ localX: -764, localY: -142 }),
      barrelPivot: Object.freeze({ localX: -764, localY: -142 }),
      recoilAxis: Object.freeze({ dx: -1, dy: 0 }),
      muzzleOffset: Object.freeze({ x: 72, y: 0 }),
      sprites: null,
      chargeTime: 0.42,
      fireInterval: 1.45,
      damage: 95,
      range: 4200,
      maxAmmo: 12,
      color: '#a855f7'
    }),
    thrusters: Object.freeze([
      Object.freeze({ localX: -725, localY: -328, dirX: 0, dirY: -1, spinSign: 1 }),
      Object.freeze({ localX: 695, localY: 308, dirX: 0, dirY: 1, spinSign: 1 }),
      Object.freeze({ localX: 685, localY: -355, dirX: 0, dirY: -1, spinSign: -1 }),
      Object.freeze({ localX: -675, localY: 342, dirX: 0, dirY: 1, spinSign: -1 })
    ]),
    // Dwie rozlaczne strefy wnetrza oddzielone grubym litym rdzeniem:
    // [0] zachodni bunkier railguna, [1] wschodnia grota lukowa
    cavePolygons: Object.freeze([
      Object.freeze([
        [-676, -342], [-475, -372], [-398, -225], [-388, -45], [-395, 154],
        [-515, 162], [-655, 158], [-805, 164], [-758, 26], [-670, 18], [-670, -116], [-668, -218]
      ]),
      Object.freeze([
        [690, -24], [595, -22], [475, -30], [325, -18], [185, 38], [92, 138], [62, 285], [68, 435],
        [275, 448], [238, 345], [245, 224], [375, 168], [515, 134], [665, 132], [812, 136]
      ])
    ]),
    caveBraces: Object.freeze([
      Object.freeze({ x1: -668, y1: -222, x2: -398, y2: -212 }),
      Object.freeze({ x1: -518, y1: -62, x2: -388, y2: -54 }),
      Object.freeze({ x1: -655, y1: 22, x2: -645, y2: 158 }),
      Object.freeze({ x1: 585, y1: -24, x2: 598, y2: 132 }),
      Object.freeze({ x1: 355, y1: -14, x2: 372, y2: 168 }),
      Object.freeze({ x1: 72, y1: 298, x2: 242, y2: 308 })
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
  // PLANETOIDA 1: P-01 ODLAMEK (LEWA GORNA, ZWIADOWCZA) - cx=2420, cy=1105, r=500
  // Jedna niekrzyzujaca sie, wygieta szczelina (S-luk): wejscie od zachodu
  // z wysunieta polka ladowiskowa, komora terminala tuz za zamkiem i gorny wylot.
  // =========================================================================
  makePlanetoidPolygon({
    id: 'a4_p1_nw_cap',
    name: 'Odlamek - Gorny Pancerz Zachodni',
    planetoidId: 'ODLAMEK',
    localPoints: [
      [-348, -222],
      [-215, -242],
      [-85, -252],
      [55, -242],
      [48, -154],
      [-105, -126],
      [-245, -104],
      [-382, -88],
      [-392, -158]
    ],
    surfaceIndices: [0, 1, 2, 3]
  }),
  makePlanetoidPolygon({
    id: 'a4_p1_east_casemate',
    name: 'Odlamek - Wschodnia Kazamata Dzialka',
    planetoidId: 'ODLAMEK',
    localPoints: [
      [218, -232],
      [345, -214],
      [428, -198],
      [454, -22],
      [415, 86],
      [318, 74],
      [318, -42],
      [312, -162],
      [214, -172]
    ],
    surfaceIndices: [0, 1, 2]
  }),
  makePlanetoidPolygon({
    id: 'a4_p1_bottom',
    name: 'Odlamek - Podstawa i Podloga S-Kanalu',
    planetoidId: 'ODLAMEK',
    localPoints: [
      [-465, 82],
      [-345, 60],
      [-205, 34],
      [-65, 8],
      [75, -18],
      [195, -42],
      [318, -42],
      [318, 74],
      [415, 86],
      [378, 186],
      [248, 268],
      [75, 298],
      [-115, 292],
      [-288, 248],
      [-435, 168]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5, 6]
  }),

  // =========================================================================
  // PLANETOIDA 2: P-02 KOPALNIA (LEWA DOLNA, GORNICZA) - cx=2140, cy=2260, r=680
  // Dwa calkowicie rozlaczne poziomy oddzielone lita przegroda skalna (0 pionowych szybow):
  // 1) Gorny chodnik bojowy (NW -> komora terminala za mozdzierzem + gorny wylot ewakuacyjny)
  // 2) Dolna sztolnia wydobywcza (W <-> E, pofalowane dno + niski skosny strop <136 px)
  // =========================================================================
  makePlanetoidPolygon({
    id: 'a4_p2_top_roof',
    name: 'Kopalnia - Gorny Grzbiet Zachodni',
    planetoidId: 'KOPALNIA',
    localPoints: [
      [-310, -396],
      [-210, -398],
      [-105, -408],
      [5, -408],
      [136, -388],
      [128, -296],
      [5, -302],
      [-105, -300],
      [-210, -298],
      [-305, -296]
    ],
    surfaceIndices: [0, 1, 2, 3, 4]
  }),
  makePlanetoidPolygon({
    id: 'a4_p2_mortar_casemate',
    name: 'Kopalnia - Kazamata Mozdzierza Napalmowego',
    planetoidId: 'KOPALNIA',
    localPoints: [
      [324, -376],
      [445, -352],
      [548, -330],
      [592, -172],
      [574, -104],
      [454, -118],
      [450, -158],
      [448, -286],
      [326, -294]
    ],
    surfaceIndices: [0, 1, 2]
  }),
  makePlanetoidPolygon({
    id: 'a4_p2_mid_divider',
    name: 'Kopalnia - Lita Przegroda Skalna Miedzy Poziomami',
    planetoidId: 'KOPALNIA',
    localPoints: [
      [-580, -150],
      [-445, -156],
      [-300, -152],
      [-140, -160],
      [20, -156],
      [175, -162],
      [318, -158],
      [450, -158],
      [454, -118],
      [574, -104],
      [568, -36],
      [520, 38],
      [468, 48],
      [345, 86],
      [205, 92],
      [75, 42],
      [-75, 38],
      [-225, 48],
      [-380, 44],
      [-508, 34],
      [-548, -52]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5, 6, 7]
  }),
  makePlanetoidPolygon({
    id: 'a4_p2_bottom_base',
    name: 'Kopalnia - Pofalowane Dno Dolnej Sztolni',
    planetoidId: 'KOPALNIA',
    localPoints: [
      [-648, 202],
      [-445, 198],
      [-295, 192],
      [-145, 206],
      [5, 196],
      [145, 206],
      [265, 212],
      [395, 198],
      [525, 200],
      [648, 204],
      [564, 292],
      [424, 366],
      [215, 398],
      [-25, 402],
      [-265, 374],
      [-465, 308],
      [-612, 255]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
  }),

  // =========================================================================
  // PLANETOIDA 3: P-03 BASTION (PRAWA, DOWODZENIA) - cx=4300, cy=1700, r=860
  // Dwie calkowicie rozlaczne strefy oddzielone grubym litym rdzeniem (0 skrzyzowan +):
  // 1) Zachodni bunkier railguna: wejscie NW -> komora terminala za zamkiem -> wyjscie SW
  // 2) Wschodnia grota lukowa: wschodnie wejscie -> baza Red CTF -> poludniowy wylot SE
  // =========================================================================
  makePlanetoidPolygon({
    id: 'a4_p3_west_casemate',
    name: 'Bastion - Zachodnia Kazamata Railguna',
    planetoidId: 'BASTION',
    localPoints: [
      [-760, -328],
      [-676, -342],
      [-668, -218],
      [-670, -116],
      [-670, 18],
      [-748, 26],
      [-790, -56],
      [-794, -168]
    ],
    surfaceIndices: [0, 1]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_bunker_shelf',
    name: 'Bastion - Polka Terminala Zachodniego Bunkra',
    planetoidId: 'BASTION',
    localPoints: [
      [-670, -116],
      [-528, -116],
      [-518, -44],
      [-565, 18],
      [-670, 18]
    ],
    surfaceIndices: [0, 1]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_sw_ledge',
    name: 'Bastion - Dolno-Zachodnia Polka Bunkra',
    planetoidId: 'BASTION',
    localPoints: [
      [-838, 164],
      [-655, 158],
      [-515, 162],
      [-395, 154],
      [-352, 295],
      [-428, 428],
      [-576, 385],
      [-706, 312],
      [-810, 232]
    ],
    surfaceIndices: [0, 1, 2, 3]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_central_core',
    name: 'Bastion - Lity Rdzen Centralny i Strop Wschodniej Groty',
    planetoidId: 'BASTION',
    localPoints: [
      [-475, -372],
      [-318, -420],
      [-155, -445],
      [15, -445],
      [185, -442],
      [355, -432],
      [515, -406],
      [625, -398],
      [718, -392],
      [708, -135],
      [690, -24],
      [595, -22],
      [475, -30],
      [325, -18],
      [185, 38],
      [92, 138],
      [62, 285],
      [68, 435],
      [-85, 488],
      [-265, 472],
      [-428, 428],
      [-352, 295],
      [-395, 154],
      [-388, -45],
      [-398, -225]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5, 6, 7, 8]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_se_floor',
    name: 'Bastion - Podloga Wschodniej Groty Lukowej',
    planetoidId: 'BASTION',
    localPoints: [
      [245, 224],
      [375, 168],
      [515, 134],
      [665, 132],
      [812, 136],
      [745, 255],
      [618, 358],
      [455, 428],
      [275, 448],
      [238, 345]
    ],
    surfaceIndices: [0, 1, 2, 3, 4]
  })
];

// 8 beczek wybuchowych rozmieszczonych na wszystkich 3 planetoidach
// Konwencja: x = centerX - 13, y = surfaceY - 38 (BARREL_CONFIG: 26x38)
export const ARENA_4_BARREL_SPAWNS = Object.freeze([
  Object.freeze({ id: 'a4_barrel_shard_top',    type: 'EXPLOSIVE', planetoidId: 'ODLAMEK',  x: 2335 - 13, y: 853 - 38,  angle: 0 }),
  Object.freeze({ id: 'a4_barrel_shard_shelf',  type: 'EXPLOSIVE', planetoidId: 'ODLAMEK',  x: 2495 - 13, y: 1087 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_mine_ridge_w', type: 'EXPLOSIVE', planetoidId: 'KOPALNIA', x: 2030 - 13, y: 1852 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_mine_ridge_e', type: 'EXPLOSIVE', planetoidId: 'KOPALNIA', x: 2315 - 13, y: 2098 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_mine_cave',    type: 'EXPLOSIVE', planetoidId: 'KOPALNIA', x: 1995 - 13, y: 2466 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_bastion_nw',   type: 'EXPLOSIVE', planetoidId: 'BASTION',  x: 4145 - 13, y: 1255 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_bastion_ne',   type: 'EXPLOSIVE', planetoidId: 'BASTION',  x: 4815 - 13, y: 1294 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_bastion_low',  type: 'EXPLOSIVE', planetoidId: 'BASTION',  x: 4675 - 13, y: 1868 - 38, angle: 0 })
]);

// 8 punktow pojawiania sie broni / amunicji / power-upow na wszystkich 3 planetoidach
export const ARENA_4_PICKUP_SPAWNS = Object.freeze([
  Object.freeze({ id: 'a4_pickup_shard_top',     x: 2425, y: 859,  zone: 'odlamek' }),
  Object.freeze({ id: 'a4_pickup_shard_fissure', x: 2215, y: 1139, zone: 'odlamek' }),
  Object.freeze({ id: 'a4_pickup_mine_west',     x: 1920, y: 1862, zone: 'kopalnia' }),
  Object.freeze({ id: 'a4_pickup_mine_top',      x: 2000, y: 2100, zone: 'kopalnia' }),
  Object.freeze({ id: 'a4_pickup_mine_cave',     x: 2405, y: 2472, zone: 'kopalnia' }),
  Object.freeze({ id: 'a4_pickup_bastion_ne',    x: 4485, y: 1258, zone: 'bastion' }),
  Object.freeze({ id: 'a4_pickup_bastion_sw',    x: 3785, y: 1862, zone: 'bastion' }),
  Object.freeze({ id: 'a4_pickup_bastion_low',   x: 4545, y: 1924, zone: 'bastion' })
]);

export const ARENA_4_CONFIG = {
  id: 'arena-4',
  alias: 'ARENA_4_ORBITAL_BELT',
  name: 'Pas Orbitalny',
  subtitle: 'SEKTOR 04 // PAS ORBITALNY',
  width: ARENA_4_WORLD_W,
  height: ARENA_4_WORLD_H,
  bounds: { minX: 0, maxX: ARENA_4_WORLD_W, minY: 0, maxY: ARENA_4_WORLD_H },
  mainDeckY: 1852,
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
    { x: 2205, y: 863 - 72,  facing: 1,  team: 'CYAN' },
    { x: 2765, y: 891 - 72,  facing: 1,  team: 'CYAN' },
    { x: 2075, y: 1165 - 72, facing: 1,  team: 'CYAN' },
    { x: 1695, y: 2104 - 72, facing: 1,  team: 'CYAN' },
    { x: 2585, y: 1908 - 72, facing: 1,  team: 'CYAN' },
    { x: 2535, y: 2458 - 72, facing: 1,  team: 'CYAN' },
    // ORANGE (prawy Bastion: gorne grzbiety, dolno-zachodnia polka, wschodnia grota lukowa)
    { x: 3982, y: 1280 - 72, facing: -1, team: 'ORANGE' },
    { x: 4655, y: 1268 - 72, facing: -1, team: 'ORANGE' },
    { x: 3645, y: 1858 - 72, facing: -1, team: 'ORANGE' },
    { x: 4675, y: 1868 - 72, facing: -1, team: 'ORANGE' },
    { x: 4965, y: 1832 - 72, facing: -1, team: 'ORANGE' },
    { x: 4315, y: 1255 - 72, facing: -1, team: 'ORANGE' }
  ]
};
