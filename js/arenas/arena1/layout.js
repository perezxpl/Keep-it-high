// =========================================================================
// ARENAS/ARENA1/LAYOUT.JS - GORY ALLELUJA (4000x4000 PX)
// Jedno wspolne zrodlo prawdy dla geometrii, grafiki i kolizji (zamkniete wielokaty)
// Czysty modul lisciowy danych areny (0 importow, 0 cykli, ZERO EMOJIS)
// =========================================================================

export const ARENA_1_CLOUD_BACK_Y = 3600;
export const ARENA_1_CLOUD_FOG_Y = 3680;
export const ARENA_1_CLOUD_PLUNGE_Y = 3720;
export const ARENA_1_CLOUD_OPAQUE_Y = 3860;
export const ARENA_1_ABYSS_DEATH_Y = 3960;

export function samplePolylineY(points, x) {
  if (!Array.isArray(points) || points.length === 0) return 2100;
  if (x <= points[0].x) return points[0].y;
  const last = points[points.length - 1];
  if (x >= last.x) return last.y;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    if (x >= p0.x && x <= p1.x) {
      const dx = p1.x - p0.x;
      const t = dx > 0 ? (x - p0.x) / dx : 0;
      return p0.y + t * (p1.y - p0.y);
    }
  }
  return last.y;
}

function makeOrganicMountain({
  id,
  name,
  mountainGroup,
  topPoints,
  rightWallPoints = [],
  bottomPoints,
  leftWallPoints = [],
  chimneyWallPoints = [],
  chimneySide = null,
  rootWrapDensity = 0.65,
  blocksCeiling = true,
  hasDeepRoots = false
}) {
  const polygon = [...topPoints, ...rightWallPoints, ...bottomPoints, ...leftWallPoints];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < polygon.length; i++) {
    const pt = polygon[i];
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  const w = maxX - minX;
  const h = maxY - minY;
  return {
    id,
    name,
    type: 'rock_polygon',
    mountainGroup,
    isClosedPolygon: true,
    polygon,
    surfacePoints: topPoints,
    bottomPoints,
    chimneyWallPoints,
    chimneySide,
    rootWrapDensity,
    _polyBounds: { minX, maxX, minY, maxY },
    x: minX,
    y: minY,
    w,
    h,
    width: w,
    height: h,
    thickness: h,
    rockDepth: h,
    blocksCeiling,
    hasDeepRoots,
    isPlatform: true,
    isGround: true,
    oneWay: false,
    isDropThrough: false,
    dropThrough: false,
    solid: true,
    blocksBullets: true,
    indestructible: true
  };
}

// =========================================================================
// 1. 6 ORGANICZNYCH GOR O PELNYM OBRYSIE KOLIZYJNYM (ZAMKNIETE WIELOKATY)
// =========================================================================
export const ARENA_1_MOUNTAINS = [
  // 1. Polnocny Szczyt (gora-lewo: 2 zamkniete polowki z kretym kominem "S" o przeswicie 162 px)
  makeOrganicMountain({
    id: 'a1_north_peak_west',
    name: 'Polnocny Szczyt (Zachod)',
    mountainGroup: 1,
    rootWrapDensity: 0.72,
    chimneySide: 'right',
    topPoints: [
      { x: 160, y: 910 },
      { x: 380, y: 865 },
      { x: 600, y: 892 },
      { x: 810, y: 846 },
      { x: 980, y: 862 }
    ],
    rightWallPoints: [
      { x: 1035, y: 965 },
      { x: 1092, y: 1080 },
      { x: 1054, y: 1195 }
    ],
    chimneyWallPoints: [
      { x: 980, y: 862 },
      { x: 1035, y: 965 },
      { x: 1092, y: 1080 },
      { x: 1054, y: 1195 },
      { x: 1010, y: 1308 }
    ],
    bottomPoints: [
      { x: 1010, y: 1308 },
      { x: 785, y: 1248 },
      { x: 520, y: 1312 },
      { x: 290, y: 1148 },
      { x: 180, y: 1010 }
    ]
  }),
  makeOrganicMountain({
    id: 'a1_north_peak_east',
    name: 'Polnocny Szczyt (Wschod)',
    mountainGroup: 1,
    rootWrapDensity: 0.68,
    chimneySide: 'left',
    topPoints: [
      { x: 1142, y: 858 },
      { x: 1360, y: 832 },
      { x: 1620, y: 866 },
      { x: 1840, y: 896 },
      { x: 2020, y: 872 }
    ],
    bottomPoints: [
      { x: 1995, y: 990 },
      { x: 1840, y: 1140 },
      { x: 1580, y: 1295 },
      { x: 1365, y: 1218 },
      { x: 1174, y: 1305 }
    ],
    leftWallPoints: [
      { x: 1216, y: 1195 },
      { x: 1254, y: 1080 },
      { x: 1198, y: 965 }
    ],
    chimneyWallPoints: [
      { x: 1142, y: 858 },
      { x: 1198, y: 965 },
      { x: 1254, y: 1080 },
      { x: 1216, y: 1195 },
      { x: 1174, y: 1305 }
    ]
  }),

  // 2. Wschodni Klif Wodospadowy (gora-prawo, 2 czesci z otwarta szczelina wodospadu 260 px)
  makeOrganicMountain({
    id: 'a1_east_cliff_left',
    name: 'Wschodni Klif Wodospadowy (Lewy)',
    mountainGroup: 2,
    rootWrapDensity: 0.42,
    topPoints: [
      { x: 2660, y: 448 },
      { x: 2790, y: 412 },
      { x: 2940, y: 434 },
      { x: 3090, y: 396 },
      { x: 3220, y: 422 },
      { x: 3320, y: 444 }
    ],
    bottomPoints: [
      { x: 3310, y: 560 },
      { x: 3210, y: 690 },
      { x: 3040, y: 795 },
      { x: 2890, y: 710 },
      { x: 2750, y: 640 },
      { x: 2675, y: 535 }
    ]
  }),
  makeOrganicMountain({
    id: 'a1_east_cliff_right',
    name: 'Wschodni Klif Wodospadowy (Prawy)',
    mountainGroup: 2,
    rootWrapDensity: 0.35,
    topPoints: [
      { x: 3580, y: 444 },
      { x: 3685, y: 412 },
      { x: 3800, y: 432 },
      { x: 3910, y: 398 },
      { x: 4000, y: 416 }
    ],
    bottomPoints: [
      { x: 4000, y: 690 },
      { x: 3890, y: 790 },
      { x: 3730, y: 725 },
      { x: 3620, y: 620 },
      { x: 3588, y: 535 }
    ]
  }),

  // 3. Zachodni Bastion (srodek-lewo, baza TDM CYAN)
  makeOrganicMountain({
    id: 'a1_west_bastion',
    name: 'Zachodni Bastion',
    mountainGroup: 3,
    rootWrapDensity: 0.85,
    topPoints: [
      { x: 0, y: 1740 },
      { x: 200, y: 1770 },
      { x: 400, y: 1744 },
      { x: 660, y: 1824 },
      { x: 870, y: 1854 },
      { x: 1120, y: 1932 },
      { x: 1320, y: 1986 },
      { x: 1460, y: 2024 },
      { x: 1560, y: 2002 }
    ],
    bottomPoints: [
      { x: 1535, y: 2120 },
      { x: 1380, y: 2285 },
      { x: 1120, y: 2410 },
      { x: 840, y: 2345 },
      { x: 560, y: 2490 },
      { x: 280, y: 2380 },
      { x: 0, y: 2240 }
    ]
  }),

  // 4. Rozerwana Gora (asymetryczne pekniecie tektoniczne: otwarty taras zachodni ~270 px + nawis wschodni + skosna szczelina 129..134 px)
  makeOrganicMountain({
    id: 'a1_torn_upper',
    name: 'Rozerwana Gora (Czapa Gorna)',
    mountainGroup: 4,
    rootWrapDensity: 0.62,
    topPoints: [
      { x: 2410, y: 1852 },
      { x: 2595, y: 1790 },
      { x: 2810, y: 1748 },
      { x: 3035, y: 1806 },
      { x: 3240, y: 1862 },
      { x: 3430, y: 1900 },
      { x: 3590, y: 1924 }
    ],
    bottomPoints: [
      { x: 3578, y: 2018 },
      { x: 3460, y: 2046 },
      { x: 3300, y: 2064 },
      { x: 3090, y: 2036 },
      { x: 2860, y: 2052 },
      { x: 2640, y: 2028 },
      { x: 2420, y: 2006 },
      { x: 2410, y: 1962 }
    ]
  }),
  makeOrganicMountain({
    id: 'a1_torn_lower',
    name: 'Rozerwana Gora (Podstawa Dolna)',
    mountainGroup: 4,
    rootWrapDensity: 0.78,
    topPoints: [
      { x: 2140, y: 2134 },
      { x: 2285, y: 2116 },
      { x: 2420, y: 2138 },
      { x: 2640, y: 2158 },
      { x: 2860, y: 2184 },
      { x: 3090, y: 2166 },
      { x: 3300, y: 2196 },
      { x: 3460, y: 2178 }
    ],
    bottomPoints: [
      { x: 3425, y: 2335 },
      { x: 3220, y: 2490 },
      { x: 2950, y: 2620 },
      { x: 2710, y: 2530 },
      { x: 2450, y: 2625 },
      { x: 2260, y: 2445 },
      { x: 2162, y: 2278 }
    ]
  }),

  // 5. Dolna Gora Korzeni (dol-lewo)
  makeOrganicMountain({
    id: 'a1_lower_roots',
    name: 'Dolna Gora Korzeni',
    mountainGroup: 5,
    hasDeepRoots: true,
    rootWrapDensity: 1.0,
    topPoints: [
      { x: 460, y: 2948 },
      { x: 680, y: 2898 },
      { x: 920, y: 2932 },
      { x: 1180, y: 2882 },
      { x: 1440, y: 2918 },
      { x: 1660, y: 2956 },
      { x: 1860, y: 2986 }
    ],
    bottomPoints: [
      { x: 1835, y: 3110 },
      { x: 1660, y: 3260 },
      { x: 1410, y: 3420 },
      { x: 1160, y: 3310 },
      { x: 880, y: 3395 },
      { x: 630, y: 3240 },
      { x: 485, y: 3080 }
    ]
  }),

  // 6. Poludniowo-Wschodni Masyw (dol-prawo, baza TDM ORANGE)
  makeOrganicMountain({
    id: 'a1_se_massif',
    name: 'Poludniowo-Wschodni Masyw',
    mountainGroup: 6,
    rootWrapDensity: 0.75,
    topPoints: [
      { x: 2280, y: 3340 },
      { x: 2460, y: 3308 },
      { x: 2660, y: 3334 },
      { x: 2880, y: 3272 },
      { x: 3100, y: 3206 },
      { x: 3320, y: 3176 },
      { x: 3560, y: 3102 },
      { x: 3780, y: 3038 },
      { x: 4000, y: 3064 }
    ],
    bottomPoints: [
      { x: 4000, y: 3440 },
      { x: 3760, y: 3580 },
      { x: 3480, y: 3620 },
      { x: 3180, y: 3540 },
      { x: 2860, y: 3610 },
      { x: 2540, y: 3515 },
      { x: 2315, y: 3425 }
    ]
  })
];

// Dekoracyjne drzewa na otwartych odcinkach wybranych szczytow (100% BEZ KOLIZJI, wypalane w offscreen cache)
export const ARENA_1_TREES = [
  { id: 'a1_tree_north_w', mountainId: 'a1_north_peak_west', x: 245, variant: 0, scale: 0.94, flipX: 1, tiltDeg: -5 },
  { id: 'a1_tree_north_e', mountainId: 'a1_north_peak_east', x: 1835, variant: 3, scale: 0.86, flipX: -1, tiltDeg: 6 },
  { id: 'a1_tree_west_1', mountainId: 'a1_west_bastion', x: 275, variant: 1, scale: 1.08, flipX: 1, tiltDeg: -4 },
  { id: 'a1_tree_west_2', mountainId: 'a1_west_bastion', x: 770, variant: 2, scale: 0.92, flipX: -1, tiltDeg: 7 },
  { id: 'a1_tree_torn_up', mountainId: 'a1_torn_upper', x: 2595, variant: 3, scale: 0.88, flipX: 1, tiltDeg: -8 },
  { id: 'a1_tree_lower', mountainId: 'a1_lower_roots', x: 610, variant: 0, scale: 1.04, flipX: 1, tiltDeg: -5 },
  { id: 'a1_tree_se', mountainId: 'a1_se_massif', x: 3420, variant: 1, scale: 1.12, flipX: -1, tiltDeg: -7 }
];

function getMountainById(id) {
  return ARENA_1_MOUNTAINS.find(m => m.id === id);
}

function getMountainTopY(mountainId, x) {
  const m = getMountainById(mountainId);
  return m ? samplePolylineY(m.surfacePoints, x) : 2100;
}

// =========================================================================
// 2. ZNISZCZALNE OMSZALE GLAZY NA POLNOCNYM SZCZYCIE (ISCOVER)
// =========================================================================
function makeMossyCover(id, name, x, w, h, mountainId) {
  const ridgeY = samplePolylineY(getMountainById(mountainId).surfacePoints, x + w * 0.5);
  const y = Math.round(ridgeY - h + 6);
  return {
    id,
    name,
    type: 'mossy_boulder',
    x,
    y,
    w,
    h,
    width: w,
    height: h,
    thickness: h,
    isCover: true,
    isPlatform: true,
    solid: true,
    blocksBullets: true,
    intact: true,
    hp: 140,
    maxHp: 140
  };
}

export const ARENA_1_COVERS = [
  makeMossyCover('a1_cover_north_west', 'Omszaly Glaz Zachodni', 720, 74, 54, 'a1_north_peak_west'),
  makeMossyCover('a1_cover_north_east', 'Omszaly Glaz Wschodni', 1520, 68, 50, 'a1_north_peak_east')
];

// =========================================================================
// 3. 3 NIESYMETRYCZNE UGIETE LIANY (KRZYWA LANCUCHOWA, BEZ KOLIZJI Z POCISKAMI)
// =========================================================================
function makeVineSegment(id, name, chainId, xLeft, yLeft, xRight, yRight) {
  const w = xRight - xLeft;
  const minY = Math.min(yLeft, yRight);
  const spanY = Math.max(16, Math.abs(yRight - yLeft));
  return {
    id,
    name,
    type: 'vine_slope',
    isVine: true,
    vineChainId: chainId,
    x1: xLeft,
    y1: yLeft,
    x2: xRight,
    y2: yRight,
    x: xLeft,
    y: minY,
    w,
    h: spanY,
    width: w,
    height: spanY,
    thickness: 16,
    isSlope: true,
    isPlatform: true,
    oneWay: true,
    isDropThrough: true,
    dropThrough: true,
    solid: true,
    blocksBullets: false,
    ignoreProjectiles: true,
    passThroughBullets: true,
    indestructible: true,
    startY: yLeft,
    endY: yRight,
    surfacePoints: [
      { x: xLeft, y: yLeft },
      { x: xRight, y: yRight }
    ]
  };
}

function buildCatenaryVineChain({ id, name, x1, y1, x2, y2, sag, segmentCount = 5 }) {
  const points = [];
  for (let i = 0; i <= segmentCount; i++) {
    const t = i / segmentCount;
    const px = Math.round((x1 + (x2 - x1) * t) * 10) / 10;
    const py = Math.round((y1 + (y2 - y1) * t + 4 * sag * t * (1 - t)) * 10) / 10;
    points.push({ x: px, y: py });
  }
  const segments = [];
  for (let i = 0; i < segmentCount; i++) {
    segments.push(makeVineSegment(
      `${id}_seg_${i + 1}`,
      `${name} (${i + 1}/${segmentCount})`,
      id,
      points[i].x,
      points[i].y,
      points[i + 1].x,
      points[i + 1].y
    ));
  }
  return { id, name, x1, y1, x2, y2, sag, segmentCount, points, segments };
}

export const ARENA_1_VINE_CHAINS = [
  buildCatenaryVineChain({
    id: 'a1_vine_north_to_east',
    name: 'Liana: Polnocny Szczyt -> Wschodni Klif',
    x1: 2015,
    y1: 872,
    x2: 2665,
    y2: 448,
    sag: 44,
    segmentCount: 5
  }),
  buildCatenaryVineChain({
    id: 'a1_vine_west_to_torn',
    name: 'Liana: Zachodni Bastion -> Rozerwana Gora',
    x1: 1555,
    y1: 2004,
    x2: 2145,
    y2: 2134,
    sag: 54,
    segmentCount: 5
  }),
  buildCatenaryVineChain({
    id: 'a1_vine_roots_to_se',
    name: 'Liana: Dolna Gora Korzeni -> Masyw SE',
    x1: 1855,
    y1: 2986,
    x2: 2285,
    y2: 3340,
    sag: 42,
    segmentCount: 5
  })
];

export const ARENA_1_VINES = ARENA_1_VINE_CHAINS.flatMap(ch => ch.segments);

export const ARENA_1_PLATFORMS = [
  ...ARENA_1_MOUNTAINS,
  ...ARENA_1_VINES,
  ...ARENA_1_COVERS
];

// Dekoracyjny wodospad w szczelinie Wschodniego Klifu (bez kolidera)
export const ARENA_1_WATERFALL = {
  x: 3320,
  w: 260,
  topY: 444,
  bottomY: 3860
};

// Kurtyna lian w asymetrycznej szczelinie Rozerwanej Gory (obszar nakladania X: 2420..3460, 0 kolizji)
// Grubsze korzenie spinajace przy obu krawedziach pekniecia + nieregularne kepy gaszczu
function buildGapVineStrands(xs, isFront) {
  const tornUpper = getMountainById('a1_torn_upper');
  const tornLower = getMountainById('a1_torn_lower');
  const upperBotLtoR = [...tornUpper.bottomPoints].reverse();
  const list = [];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    const isEdgeRoot = (x <= 2465 || x >= 3415);
    const h = Math.abs(Math.sin(i * 12.9898 + (isFront ? 1.7 : 4.3)) * 43758.5453) % 1;
    const h2 = Math.abs(Math.sin(i * 78.233 + (isFront ? 2.9 : 0.7)) * 29143.21) % 1;
    const topY = Math.round(samplePolylineY(upperBotLtoR, x) - (isEdgeRoot ? 8 : 4));
    const bottomY = Math.round(samplePolylineY(tornLower.surfacePoints, x) + (isEdgeRoot ? 8 : 4));
    list.push({
      x,
      topY,
      bottomY,
      isEdgeRoot,
      thickness: isEdgeRoot
        ? (isFront ? (5.2 + h * 2.4) : (3.8 + h * 1.8))
        : (isFront ? (1.8 + h * 2.6) : (1.4 + h * 1.6)),
      swayAmp: isEdgeRoot ? (0.6 + h2 * 0.7) : (isFront ? (3.0 + h2 * 3.8) : (1.8 + h2 * 2.2)),
      swayFreq: isFront ? (0.95 + h * 0.75) : (0.75 + h * 0.55),
      phase: (h * 6.283 + i * 0.71) % (Math.PI * 2),
      curveBias: (h - 0.5) * (isEdgeRoot ? 18 : 30),
      curveBias2: (h2 - 0.5) * (isEdgeRoot ? 16 : 24),
      tone: i % 3,
      hasCrossTendril: isFront && (isEdgeRoot || (i % 4 === 1) || (i % 5 === 2)),
      crossDx: (i % 2 === 0 ? 1 : -1) * (20 + Math.round(h2 * 22)),
      leafCount: isEdgeRoot ? 1 : (isFront ? (2 + Math.floor(h * 3)) : (1 + Math.floor(h2 * 2))),
      leafSeed: h * 10 + h2
    });
  }
  return list;
}

export const ARENA_1_GAP_VINES = {
  rear: buildGapVineStrands([2434, 2456, 2610, 2765, 2940, 3130, 3295, 3426, 3444], false),
  front: buildGapVineStrands([
    2430, 2448, 2478,
    2648, 2676, 2708,
    2915, 2944, 2978,
    3185, 3214, 3246,
    3396, 3424, 3446
  ], true)
};

// =========================================================================
// 4. KONFIGURACJA ARENY I 10 PUNKTOW SPAWNU NA OTWARTYCH GRZBIETACH GOR
// =========================================================================
function makeSpawn(x, mountainId, facing, team, label) {
  const topY = getMountainTopY(mountainId, x);
  return {
    x,
    y: Math.round(topY - 72),
    facing,
    team,
    label
  };
}

export const ARENA_1_CONFIG = {
  id: 'ARENA_1',
  alias: 'HALLELUJAH_MOUNTAINS',
  name: 'Gory Alleluja',
  subtitle: 'Sektor 01 // Wiszace szczyty ponad chmurami',
  width: 4000,
  height: 4000,
  bounds: { minX: 0, maxX: 4000, minY: 0, maxY: 4000 },
  cloudBackY: ARENA_1_CLOUD_BACK_Y,
  cloudFogY: ARENA_1_CLOUD_FOG_Y,
  cloudPlungeY: ARENA_1_CLOUD_PLUNGE_Y,
  cloudOpaqueY: ARENA_1_CLOUD_OPAQUE_Y,
  abyssDeathY: ARENA_1_ABYSS_DEATH_Y,
  mainDeckY: 2000,
  spawns: [
    // TDM CYAN (2 punkty na Zachodnim Bastionie)
    makeSpawn(1180, 'a1_west_bastion', 1, 'CYAN', 'ZACHODNI_BASTION_A'),
    makeSpawn(1380, 'a1_west_bastion', 1, 'CYAN', 'ZACHODNI_BASTION_B'),
    // TDM ORANGE (2 punkty na Poludniowo-Wschodnim Masywie)
    makeSpawn(2500, 'a1_se_massif', -1, 'ORANGE', 'MASYW_SE_A'),
    makeSpawn(2660, 'a1_se_massif', -1, 'ORANGE', 'MASYW_SE_B'),
    // FFA (rozlozone na otwartych grzbietach 6 gor, lacznie 10 punktow - z dala od komina i szczeliny)
    makeSpawn(460, 'a1_north_peak_west', 1, 'CYAN', 'POLNOCNY_SZCZYT_ZACH'),
    makeSpawn(1360, 'a1_north_peak_east', 1, 'CYAN', 'POLNOCNY_SZCZYT_WSCH'),
    makeSpawn(2980, 'a1_east_cliff_left', -1, 'ORANGE', 'KLIF_WODOSPADOWY_L'),
    makeSpawn(3780, 'a1_east_cliff_right', -1, 'ORANGE', 'KLIF_WODOSPADOWY_P'),
    makeSpawn(2820, 'a1_torn_upper', -1, 'ORANGE', 'ROZERWANA_GORA_SZCZYT'),
    makeSpawn(980, 'a1_lower_roots', 1, 'CYAN', 'DOLNA_GORA_KORZENI')
  ]
};
