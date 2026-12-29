// =========================================================================
// ARENAS/ARENA4/LAYOUT.JS - SEKTOR 04: PAS ORBITALNY (3800x1700 PX)
// 3 unikalne, uzbrojone planetoidy z wewnetrznymi kanalami w ukladzie trojkata:
// - ODLAMEK (lewa gorna, Zwiadowcza): tunel przelotowy + dolny wlaz + Podwojne Dzialko (+/-38 deg)
// - KOPALNIA (lewa dolna, Gornicza): ciasny kanal L (<136 px) + beczki + Mozdzierz Napalmowy (+/-35 deg)
// - BASTION (prawa, Dowodzenia): skrzyzowanie 2 kanalow + dolny poklad + Dzialo Szynowe Railgun (+/-32 deg)
// Czysty modul lisciowy (0 importow, 0 cykli). ZERO EMOJIS.
// =========================================================================

export const ARENA_4_WORLD_W = 3800;
export const ARENA_4_WORLD_H = 1700;
export const ARENA_4_ABYSS_DEATH_Y = 1655;

export const ARENA_4_ASSET_URLS = Object.freeze({
  preview: 'assets/arena4_preview.webp'
});

export const ARENA_4_CTF_BASES = Object.freeze({
  blue: Object.freeze({ x: 1160, y: 990 }),
  red: Object.freeze({ x: 3240, y: 922 })
});

const DEG_TO_RAD = Math.PI / 180;

// Definicje 3 unikalnych planetoid (srodek obrotu, terminal w rdzeniu, dzialo, silniki korekcyjne)
export const ARENA_4_PLANETOID_DEFS = Object.freeze([
  Object.freeze({
    id: 'ODLAMEK',
    code: 'P-01',
    name: 'ODLAMEK',
    role: 'ZWIADOWCZA',
    cx: 920,
    cy: 490,
    radius: 380,
    maxAngularSpeed: 1.24,        // ~71 deg/s (najlzejsza, najbardziej zwrotna)
    angularAccel: 4.8,
    angularDamping: 4.2,
    returnDuration: 3.1,
    rockFill: '#2f3848',
    rockStroke: '#64748b',
    channelFill: '#111827',
    linerColor: '#38bdf8',
    accentColor: '#38bdf8',
    terminal: Object.freeze({
      localX: -55,
      localY: 64,
      interactRadius: 86
    }),
    turret: Object.freeze({
      type: 'TWIN_AUTOCANNON',
      name: 'PODWOJNE DZIALKO',
      short: 'DZIALKO',
      localX: 310,
      localY: -120,
      baseAngle: 0.14,
      maxArcRad: 38 * DEG_TO_RAD,
      maxArcDeg: 38,
      barrelLen: 44,
      fireInterval: 0.115,
      projectileSpeed: 27,
      damage: 24,
      maxAmmo: 64,
      color: '#38bdf8'
    }),
    thrusters: Object.freeze([
      Object.freeze({ localX: -320, localY: -115, dirX: 0, dirY: -1, spinSign: 1 }),
      Object.freeze({ localX: 300, localY: 130, dirX: 0, dirY: 1, spinSign: 1 }),
      Object.freeze({ localX: 305, localY: -118, dirX: 0, dirY: -1, spinSign: -1 }),
      Object.freeze({ localX: -295, localY: 145, dirX: 0, dirY: 1, spinSign: -1 })
    ]),
    channelZones: Object.freeze([
      Object.freeze({ localX: -342, localY: -54, w: 684, h: 118 }),
      Object.freeze({ localX: 85, localY: 64, w: 140, h: 108 })
    ])
  }),
  Object.freeze({
    id: 'KOPALNIA',
    code: 'P-02',
    name: 'KOPALNIA',
    role: 'GORNICZA',
    cx: 1150,
    cy: 1190,
    radius: 510,
    maxAngularSpeed: 1.12,        // ~64 deg/s
    angularAccel: 4.1,
    angularDamping: 3.9,
    returnDuration: 3.4,
    rockFill: '#3b332d',
    rockStroke: '#927962',
    channelFill: '#141210',
    linerColor: '#f97316',
    accentColor: '#f97316',
    terminal: Object.freeze({
      localX: 40,
      localY: 102,
      interactRadius: 88
    }),
    turret: Object.freeze({
      type: 'NAPALM_MORTAR',
      name: 'MOZDZIERZ NAPALMOWY',
      short: 'MOZDZIERZ',
      localX: 385,
      localY: -200,
      baseAngle: -0.34,
      maxArcRad: 35 * DEG_TO_RAD,
      maxArcDeg: 35,
      barrelLen: 46,
      fireInterval: 0.86,
      projectileSpeed: 16.5,
      gravity: 0.24,
      damage: 68,
      blastRadius: 135,
      maxAmmo: 14,
      color: '#f97316'
    }),
    thrusters: Object.freeze([
      Object.freeze({ localX: -455, localY: -155, dirX: 0, dirY: -1, spinSign: 1 }),
      Object.freeze({ localX: 425, localY: 180, dirX: 0, dirY: 1, spinSign: 1 }),
      Object.freeze({ localX: 430, localY: -185, dirX: 0, dirY: -1, spinSign: -1 }),
      Object.freeze({ localX: -410, localY: 182, dirX: 0, dirY: 1, spinSign: -1 })
    ]),
    channelZones: Object.freeze([
      Object.freeze({ localX: -255, localY: -200, w: 150, h: 302 }),
      Object.freeze({ localX: -105, localY: -12, w: 565, h: 114 })
    ])
  }),
  Object.freeze({
    id: 'BASTION',
    code: 'P-03',
    name: 'BASTION',
    role: 'DOWODZENIA',
    cx: 2820,
    cy: 860,
    radius: 660,
    maxAngularSpeed: 1.05,        // ~60 deg/s (najmasywniejsza)
    angularAccel: 3.6,
    angularDamping: 3.7,
    returnDuration: 3.7,
    rockFill: '#293244',
    rockStroke: '#64748b',
    channelFill: '#0e1420',
    linerColor: '#22d3ee',
    accentColor: '#a855f7',
    terminal: Object.freeze({
      localX: 0,
      localY: 62,
      interactRadius: 90
    }),
    turret: Object.freeze({
      type: 'RAILGUN',
      name: 'DZIALO SZYNOWE',
      short: 'RAILGUN',
      localX: -585,
      localY: -165,
      baseAngle: Math.PI,
      maxArcRad: 32 * DEG_TO_RAD,
      maxArcDeg: 32,
      barrelLen: 56,
      chargeTime: 0.42,
      fireInterval: 1.45,
      damage: 95,
      range: 2600,
      maxAmmo: 9,
      color: '#a855f7'
    }),
    thrusters: Object.freeze([
      Object.freeze({ localX: -575, localY: -245, dirX: 0, dirY: -1, spinSign: 1 }),
      Object.freeze({ localX: 565, localY: 205, dirX: 0, dirY: 1, spinSign: 1 }),
      Object.freeze({ localX: 585, localY: -235, dirX: 0, dirY: -1, spinSign: -1 }),
      Object.freeze({ localX: -555, localY: 205, dirX: 0, dirY: 1, spinSign: -1 })
    ]),
    channelZones: Object.freeze([
      Object.freeze({ localX: -608, localY: -62, w: 1220, h: 124 }),
      Object.freeze({ localX: -90, localY: -348, w: 180, h: 653 })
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
  // PLANETOIDA 1: ODLAMEK (LEWA GORNA, ZWIADOWCZA) - cx=920, cy=490
  // Prosty tunel przelotowy (-54..+64 = 118 px) + dolny wlaz (+85..+225 = 140 px)
  // =========================================================================
  makePlanetoidPolygon({
    id: 'a4_p1_top',
    name: 'Odlamek - Gorny Pancerz Skalny',
    planetoidId: 'ODLAMEK',
    localPoints: [
      [-260, -175],
      [230, -175],
      [335, -112],
      [345, -54],
      [-345, -54],
      [-335, -112]
    ],
    surfaceIndices: [0, 1]
  }),
  makePlanetoidPolygon({
    id: 'a4_p1_bot_left',
    name: 'Odlamek - Podstawa Rdzenia',
    planetoidId: 'ODLAMEK',
    localPoints: [
      [-345, 64],
      [85, 64],
      [75, 168],
      [-165, 192],
      [-310, 146]
    ],
    surfaceIndices: [0, 1]
  }),
  makePlanetoidPolygon({
    id: 'a4_p1_bot_right',
    name: 'Odlamek - Podstawa Wschodnia Za Wlazem',
    planetoidId: 'ODLAMEK',
    localPoints: [
      [225, 64],
      [345, 64],
      [310, 146],
      [232, 164]
    ],
    surfaceIndices: [0, 1]
  }),

  // =========================================================================
  // PLANETOIDA 2: KOPALNIA (LEWA DOLNA, GORNICZA) - cx=1150, cy=1190
  // Ciasny kanal serwisowy L (pionowy szyb -255..-105 + poziomy -12..+102 = 114 px < 136 px)
  // =========================================================================
  makePlanetoidPolygon({
    id: 'a4_p2_west_pillar',
    name: 'Kopalnia - Zachodni Filar Szybu',
    planetoidId: 'KOPALNIA',
    localPoints: [
      [-455, -192],
      [-255, -192],
      [-255, 102],
      [-445, 102],
      [-490, -45]
    ],
    surfaceIndices: [0, 1]
  }),
  makePlanetoidPolygon({
    id: 'a4_p2_top_roof',
    name: 'Kopalnia - Grzbiet Nad Kanalem L',
    planetoidId: 'KOPALNIA',
    localPoints: [
      [-105, -200],
      [435, -200],
      [470, -112],
      [455, -12],
      [-105, -12]
    ],
    surfaceIndices: [0, 1]
  }),
  makePlanetoidPolygon({
    id: 'a4_p2_bottom_base',
    name: 'Kopalnia - Dno Kanalu L',
    planetoidId: 'KOPALNIA',
    localPoints: [
      [-445, 102],
      [460, 102],
      [420, 212],
      [120, 248],
      [-210, 240],
      [-420, 186]
    ],
    surfaceIndices: [0, 1]
  }),

  // =========================================================================
  // PLANETOIDA 3: BASTION (PRAWA, DOWODZENIA) - cx=2820, cy=860
  // Skrzyzowanie 2 kanalow: poziomy (-62..+62 = 124 px) + pionowy szyb (-90..+90 = 180 px)
  // + centralna kratownica oneWay (+62) + dolny poklad (+305)
  // =========================================================================
  makePlanetoidPolygon({
    id: 'a4_p3_nw',
    name: 'Bastion - Sektor Polnocno-Zachodni',
    planetoidId: 'BASTION',
    localPoints: [
      [-475, -345],
      [-90, -345],
      [-90, -62],
      [-610, -62],
      [-592, -245]
    ],
    surfaceIndices: [0, 1]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_ne',
    name: 'Bastion - Sektor Polnocno-Wschodni',
    planetoidId: 'BASTION',
    localPoints: [
      [90, -345],
      [485, -345],
      [605, -242],
      [615, -62],
      [90, -62]
    ],
    surfaceIndices: [0, 1]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_sw',
    name: 'Bastion - Sektor Poludniowo-Zachodni',
    planetoidId: 'BASTION',
    localPoints: [
      [-600, 62],
      [-90, 62],
      [-90, 174],
      [-285, 226],
      [-562, 194]
    ],
    surfaceIndices: [0, 1]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_se',
    name: 'Bastion - Sektor Poludniowo-Wschodni',
    planetoidId: 'BASTION',
    localPoints: [
      [90, 62],
      [610, 62],
      [570, 198],
      [290, 228],
      [90, 174]
    ],
    surfaceIndices: [0, 1]
  }),
  makePlanetoidGrate({
    id: 'a4_p3_core_grate',
    name: 'Bastion - Kratownica Rdzenia',
    planetoidId: 'BASTION',
    localLeftX: -90,
    localRightX: 90,
    localY: 62
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_lower_deck',
    name: 'Bastion - Dolny Poklad Szybu',
    planetoidId: 'BASTION',
    localPoints: [
      [-175, 305],
      [175, 305],
      [140, 396],
      [-140, 396]
    ],
    surfaceIndices: [0, 1]
  })
];

// 3 kierunkowe strumienie grawitacyjne / wyrzutnie (jump-streams) laczace wszystkie 3 planetoidy
export const ARENA_4_JUMP_STREAMS = Object.freeze([
  Object.freeze({
    id: 'stream_mine_to_shard',
    label: 'STRUMIEN KOPALNIA -> ODLAMEK',
    x: 685,
    y: 910,
    w: 96,
    h: 96,
    toX: 720,
    toY: 540,
    vx: 1.4,
    vy: -14.8,
    color: '#38bdf8'
  }),
  Object.freeze({
    id: 'stream_mine_to_bastion',
    label: 'STRUMIEN KOPALNIA -> BASTION',
    x: 1625,
    y: 1215,
    w: 112,
    h: 112,
    toX: 2225,
    toY: 880,
    vx: 15.8,
    vy: -10.2,
    color: '#22d3ee'
  }),
  Object.freeze({
    id: 'stream_bastion_to_shard',
    label: 'STRUMIEN BASTION -> ODLAMEK',
    x: 2265,
    y: 575,
    w: 112,
    h: 108,
    toX: 1275,
    toY: 465,
    vx: -16.8,
    vy: -7.4,
    color: '#a855f7'
  })
]);

// Beczki wybuchowe (w tym na grzbiecie KOPALNI oraz na ODLAMKU i BASTIONIE)
// Konwencja: x = centerX - 13, y = surfaceY - 38 (BARREL_CONFIG: 26x38)
export const ARENA_4_BARREL_SPAWNS = Object.freeze([
  Object.freeze({ id: 'a4_barrel_mine_ridge_w', type: 'EXPLOSIVE', planetoidId: 'KOPALNIA', x: 1255 - 13, y: 990 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_mine_ridge_e', type: 'EXPLOSIVE', planetoidId: 'KOPALNIA', x: 1455 - 13, y: 990 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_shard_top',    type: 'EXPLOSIVE', planetoidId: 'ODLAMEK',  x: 920 - 13,  y: 315 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_bastion_nw',   type: 'EXPLOSIVE', planetoidId: 'BASTION',  x: 2655 - 13, y: 515 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_bastion_ne',   type: 'EXPLOSIVE', planetoidId: 'BASTION',  x: 3010 - 13, y: 515 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_bastion_low',  type: 'EXPLOSIVE', planetoidId: 'BASTION',  x: 2740 - 13, y: 1165 - 38, angle: 0 })
]);

// Punkty pojawiania sie broni / amunicji / power-upow na wszystkich 3 planetoidach
export const ARENA_4_PICKUP_SPAWNS = Object.freeze([
  Object.freeze({ id: 'a4_pickup_shard_top',    x: 840,  y: 315,  zone: 'odlamek' }),
  Object.freeze({ id: 'a4_pickup_shard_tunnel', x: 760,  y: 554,  zone: 'odlamek' }),
  Object.freeze({ id: 'a4_pickup_mine_top',     x: 1360, y: 990,  zone: 'kopalnia' }),
  Object.freeze({ id: 'a4_pickup_mine_channel', x: 1340, y: 1292, zone: 'kopalnia' }),
  Object.freeze({ id: 'a4_pickup_bastion_ne',   x: 3180, y: 515,  zone: 'bastion' }),
  Object.freeze({ id: 'a4_pickup_bastion_low',  x: 2900, y: 1165, zone: 'bastion' })
]);

export const ARENA_4_CONFIG = {
  id: 'arena-4',
  alias: 'ARENA_4_ORBITAL_BELT',
  name: 'Pas Orbitalny',
  subtitle: 'SEKTOR 04 // PAS ORBITALNY',
  width: ARENA_4_WORLD_W,
  height: ARENA_4_WORLD_H,
  bounds: { minX: 0, maxX: ARENA_4_WORLD_W, minY: 0, maxY: ARENA_4_WORLD_H },
  mainDeckY: 990,
  waterLineY: ARENA_4_ABYSS_DEATH_Y,
  hazardZoneY: ARENA_4_ABYSS_DEATH_Y,
  abyssDeathY: ARENA_4_ABYSS_DEATH_Y,
  ctfBases: ARENA_4_CTF_BASES,
  barrelSpawns: ARENA_4_BARREL_SPAWNS,
  pickupSpawns: ARENA_4_PICKUP_SPAWNS,
  planetoids: ARENA_4_PLANETOID_DEFS,
  jumpStreams: ARENA_4_JUMP_STREAMS,
  // 12 zbalansowanych punktow spawnu (6 CYAN: Odlamek + Kopalnia, 6 ORANGE: Bastion)
  // Konwencja: y = surfaceY - 72
  spawns: [
    // CYAN (lewe planetoidy: Odlamek + Kopalnia)
    { x: 760,  y: 315 - 72,  facing: 1,  team: 'CYAN' },
    { x: 1040, y: 315 - 72,  facing: 1,  team: 'CYAN' },
    { x: 700,  y: 554 - 72,  facing: 1,  team: 'CYAN' },
    { x: 775,  y: 998 - 72,  facing: 1,  team: 'CYAN' },
    { x: 1320, y: 990 - 72,  facing: 1,  team: 'CYAN' },
    { x: 1410, y: 1292 - 72, facing: 1,  team: 'CYAN' },
    // ORANGE (prawy Bastion: gorne poklady, poziomy tunel, dolny poklad)
    { x: 2560, y: 515 - 72,  facing: -1, team: 'ORANGE' },
    { x: 3120, y: 515 - 72,  facing: -1, team: 'ORANGE' },
    { x: 2440, y: 922 - 72,  facing: -1, team: 'ORANGE' },
    { x: 3040, y: 922 - 72,  facing: -1, team: 'ORANGE' },
    { x: 3330, y: 922 - 72,  facing: -1, team: 'ORANGE' },
    { x: 2820, y: 1165 - 72, facing: -1, team: 'ORANGE' }
  ]
};
