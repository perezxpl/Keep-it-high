// =========================================================================
// ARENAS/ARENA1/LAYOUT.JS - GORY ALLELUJA (4000x4000 PX)
// Malarskie sprite'y WebP dopasowane 1:1 do zamknietych poligonow kolizyjnych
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
  spriteUrl,
  spriteBox,
  topPoints,
  rightWallPoints = [],
  bottomPoints,
  leftWallPoints = [],
  chimneyWallPoints = [],
  chimneySide = null,
  blocksCeiling = true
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
    spriteUrl,
    spriteBox,
    isClosedPolygon: true,
    polygon,
    surfacePoints: topPoints,
    bottomPoints,
    chimneyWallPoints,
    chimneySide,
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
// 1. 6 ORGANICZNYCH GOR W 9 BRYLACH KOLIZYJNYCH (ART-FIRST WEBP + POLIGONY)
// =========================================================================
export const ARENA_1_MOUNTAINS = [
  // 1. Polnocny Szczyt (2 polowki rozdzielone kretym kominem "S" 146.8..189.0 px)
  makeOrganicMountain({
    id: 'a1_north_peak_west',
    name: 'Polnocny Szczyt (Zachod)',
    mountainGroup: 1,
    spriteUrl: 'assets/arena1/arena1_mtn_north_w.webp',
    spriteBox: { x: 115, y: 540, w: 895, h: 1000 },
    chimneySide: 'right',
    topPoints: [
      { x: 125, y: 856 },
      { x: 305, y: 788 },
      { x: 491, y: 731 },
      { x: 694, y: 680 },
      { x: 915, y: 632 }
    ],
    rightWallPoints: [
      { x: 888, y: 739 },
      { x: 848, y: 852 },
      { x: 901, y: 980 },
      { x: 957, y: 1118 },
      { x: 984, y: 1263 },
      { x: 922, y: 1402 }
    ],
    chimneyWallPoints: [
      { x: 915, y: 632 },
      { x: 888, y: 739 },
      { x: 848, y: 852 },
      { x: 901, y: 980 },
      { x: 957, y: 1118 },
      { x: 984, y: 1263 },
      { x: 922, y: 1402 },
      { x: 860, y: 1458 }
    ],
    bottomPoints: [
      { x: 860, y: 1458 },
      { x: 736, y: 1458 },
      { x: 589, y: 1327 },
      { x: 434, y: 1270 },
      { x: 281, y: 1139 },
      { x: 181, y: 951 }
    ]
  }),
  makeOrganicMountain({
    id: 'a1_north_peak_east',
    name: 'Polnocny Szczyt (Wschod)',
    mountainGroup: 1,
    spriteUrl: 'assets/arena1/arena1_mtn_north_e.webp',
    spriteBox: { x: 984, y: 566, w: 895, h: 1000 },
    chimneySide: 'left',
    topPoints: [
      { x: 1100, y: 616 },
      { x: 1292, y: 662 },
      { x: 1477, y: 711 },
      { x: 1656, y: 775 },
      { x: 1854, y: 850 }
    ],
    bottomPoints: [
      { x: 1805, y: 995 },
      { x: 1725, y: 1137 },
      { x: 1606, y: 1268 },
      { x: 1474, y: 1389 },
      { x: 1298, y: 1460 },
      { x: 1077, y: 1516 }
    ],
    leftWallPoints: [
      { x: 1130, y: 1396 },
      { x: 1163, y: 1250 },
      { x: 1136, y: 1087 },
      { x: 1040, y: 963 },
      { x: 1020, y: 825 },
      { x: 1053, y: 694 }
    ],
    chimneyWallPoints: [
      { x: 1100, y: 616 },
      { x: 1053, y: 694 },
      { x: 1020, y: 825 },
      { x: 1040, y: 963 },
      { x: 1136, y: 1087 },
      { x: 1163, y: 1250 },
      { x: 1130, y: 1396 },
      { x: 1077, y: 1516 }
    ]
  }),

  // 2. Wschodni Klif Wodospadowy (gora-prawo, 2 czesci z otwarta szczelina wodospadu)
  makeOrganicMountain({
    id: 'a1_east_cliff_left',
    name: 'Wschodni Klif Wodospadowy (Lewy)',
    mountainGroup: 2,
    spriteUrl: 'assets/arena1/arena1_mtn_east_w.webp',
    spriteBox: { x: 2500, y: 295, w: 835, h: 750 },
    topPoints: [
      { x: 2529, y: 381 },
      { x: 2712, y: 396 },
      { x: 2907, y: 407 },
      { x: 3105, y: 389 },
      { x: 3313, y: 378 }
    ],
    bottomPoints: [
      { x: 3292, y: 525 },
      { x: 3231, y: 698 },
      { x: 3112, y: 831 },
      { x: 2979, y: 928 },
      { x: 2828, y: 1007 },
      { x: 2691, y: 878 },
      { x: 2576, y: 698 },
      { x: 2529, y: 518 }
    ]
  }),
  makeOrganicMountain({
    id: 'a1_east_cliff_right',
    name: 'Wschodni Klif Wodospadowy (Prawy)',
    mountainGroup: 2,
    spriteUrl: 'assets/arena1/arena1_mtn_east_e.webp',
    spriteBox: { x: 3565, y: 295, w: 445, h: 725 },
    topPoints: [
      { x: 3575, y: 394 },
      { x: 3716, y: 377 },
      { x: 3866, y: 357 },
      { x: 4000, y: 326 }
    ],
    bottomPoints: [
      { x: 4000, y: 705 },
      { x: 3955, y: 870 },
      { x: 3811, y: 993 },
      { x: 3726, y: 883 },
      { x: 3640, y: 678 },
      { x: 3575, y: 483 }
    ]
  }),

  // 3. Zachodni Bastion (srodek-lewo, baza TDM CYAN)
  makeOrganicMountain({
    id: 'a1_west_bastion',
    name: 'Zachodni Bastion',
    mountainGroup: 3,
    spriteUrl: 'assets/arena1/arena1_mtn_west.webp',
    spriteBox: { x: -85, y: 1440, w: 1660, h: 1016 },
    topPoints: [
      { x: 0, y: 1732 },
      { x: 280, y: 1720 },
      { x: 578, y: 1747 },
      { x: 885, y: 1820 },
      { x: 1193, y: 1870 },
      { x: 1481, y: 1878 }
    ],
    bottomPoints: [
      { x: 1444, y: 1962 },
      { x: 1302, y: 2081 },
      { x: 1102, y: 2124 },
      { x: 883, y: 2181 },
      { x: 649, y: 2185 },
      { x: 441, y: 2339 },
      { x: 253, y: 2139 },
      { x: 65, y: 1989 },
      { x: 0, y: 1824 }
    ]
  }),

  // 4. Rozerwana Gora (asymetryczne pekniecie: taras zachodni 324 px + nawis wschodni 193 px, szczelina 127..144 px)
  makeOrganicMountain({
    id: 'a1_torn_upper',
    name: 'Rozerwana Gora (Czapa Gorna)',
    mountainGroup: 4,
    spriteUrl: 'assets/arena1/arena1_mtn_torn_upper.webp',
    spriteBox: { x: 2300, y: 1602, w: 1245, h: 472 },
    topPoints: [
      { x: 2613, y: 1631 },
      { x: 2740, y: 1642 },
      { x: 2879, y: 1799 },
      { x: 3086, y: 1835 },
      { x: 3297, y: 1810 },
      { x: 3509, y: 1795 }
    ],
    bottomPoints: [
      { x: 3414, y: 1879 },
      { x: 3232, y: 1905 },
      { x: 3046, y: 1945 },
      { x: 2824, y: 1974 },
      { x: 2613, y: 2003 },
      { x: 2395, y: 2036 },
      { x: 2380, y: 1959 },
      { x: 2504, y: 1886 },
      { x: 2566, y: 1773 }
    ]
  }),
  makeOrganicMountain({
    id: 'a1_torn_lower',
    name: 'Rozerwana Gora (Podstawa Dolna)',
    mountainGroup: 4,
    spriteUrl: 'assets/arena1/arena1_mtn_torn_lower.webp',
    spriteBox: { x: 2020, y: 2018, w: 1354, h: 462 },
    topPoints: [
      { x: 2056, y: 2153 },
      { x: 2329, y: 2174 },
      { x: 2599, y: 2149 },
      { x: 2864, y: 2102 },
      { x: 3105, y: 2062 },
      { x: 3316, y: 2029 }
    ],
    bottomPoints: [
      { x: 3265, y: 2149 },
      { x: 3137, y: 2247 },
      { x: 2955, y: 2334 },
      { x: 2792, y: 2436 },
      { x: 2606, y: 2389 },
      { x: 2439, y: 2425 },
      { x: 2246, y: 2294 },
      { x: 2064, y: 2222 }
    ]
  }),

  // 5. Dolna Gora Korzeni (dol-lewo)
  makeOrganicMountain({
    id: 'a1_lower_roots',
    name: 'Dolna Gora Korzeni',
    mountainGroup: 5,
    spriteUrl: 'assets/arena1/arena1_mtn_lower.webp',
    spriteBox: { x: 420, y: 2580, w: 1442, h: 942 },
    topPoints: [
      { x: 516, y: 2922 },
      { x: 747, y: 2919 },
      { x: 994, y: 2944 },
      { x: 1244, y: 2926 },
      { x: 1498, y: 2900 },
      { x: 1759, y: 2930 }
    ],
    bottomPoints: [
      { x: 1737, y: 3025 },
      { x: 1627, y: 3154 },
      { x: 1417, y: 3246 },
      { x: 1204, y: 3353 },
      { x: 1005, y: 3452 },
      { x: 814, y: 3338 },
      { x: 637, y: 3180 },
      { x: 519, y: 3025 }
    ]
  }),

  // 6. Poludniowo-Wschodni Masyw (dol-prawo, baza TDM ORANGE)
  makeOrganicMountain({
    id: 'a1_se_massif',
    name: 'Poludniowo-Wschodni Masyw',
    mountainGroup: 6,
    spriteUrl: 'assets/arena1/arena1_mtn_se.webp',
    spriteBox: { x: 2255, y: 2560, w: 1765, h: 1140 },
    topPoints: [
      { x: 2289, y: 3212 },
      { x: 2576, y: 3235 },
      { x: 2855, y: 3216 },
      { x: 3057, y: 3140 },
      { x: 3264, y: 3098 },
      { x: 3452, y: 3032 },
      { x: 3684, y: 2995 },
      { x: 3959, y: 2991 }
    ],
    bottomPoints: [
      { x: 3944, y: 3105 },
      { x: 3795, y: 3223 },
      { x: 3542, y: 3372 },
      { x: 3279, y: 3464 },
      { x: 3076, y: 3628 },
      { x: 2778, y: 3498 },
      { x: 2530, y: 3422 },
      { x: 2324, y: 3296 }
    ]
  })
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
  makeMossyCover('a1_cover_north_west', 'Omszaly Glaz Zachodni', 735, 74, 54, 'a1_north_peak_west'),
  makeMossyCover('a1_cover_north_east', 'Omszaly Glaz Wschodni', 1480, 68, 50, 'a1_north_peak_east')
];

// =========================================================================
// 3. 3 UGIETE LIANY (KRZYWA LANCUCHOWA, BEZ KOLIZJI Z POCISKAMI)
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
    x1: 1854,
    y1: 850,
    x2: 2529,
    y2: 381,
    sag: 46,
    segmentCount: 5
  }),
  buildCatenaryVineChain({
    id: 'a1_vine_west_to_torn',
    name: 'Liana: Zachodni Bastion -> Rozerwana Gora',
    x1: 1481,
    y1: 1878,
    x2: 2056,
    y2: 2153,
    sag: 52,
    segmentCount: 5
  }),
  buildCatenaryVineChain({
    id: 'a1_vine_roots_to_se',
    name: 'Liana: Dolna Gora Korzeni -> Masyw SE',
    x1: 1759,
    y1: 2930,
    x2: 2289,
    y2: 3212,
    sag: 44,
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
  x: 3340,
  w: 225,
  topY: 385,
  bottomY: 3860
};

// Reaktywna kurtyna lian w asymetrycznej szczelinie Rozerwanej Gory (X: 2410..3306, 0 kolizji)
function buildGapVineStrands(xs, isFront) {
  const tornUpper = getMountainById('a1_torn_upper');
  const tornLower = getMountainById('a1_torn_lower');
  const upperBotLtoR = [...tornUpper.bottomPoints].reverse();
  const list = [];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    const isEdgeRoot = (x <= 2450 || x >= 3270);
    const h = Math.abs(Math.sin(i * 12.9898 + (isFront ? 1.7 : 4.3)) * 43758.5453) % 1;
    const h2 = Math.abs(Math.sin(i * 78.233 + (isFront ? 2.9 : 0.7)) * 29143.21) % 1;
    const topY = Math.round(samplePolylineY(upperBotLtoR, x) - (isEdgeRoot ? 10 : 6));
    const bottomY = Math.round(samplePolylineY(tornLower.surfacePoints, x) + (isEdgeRoot ? 10 : 6));
    list.push({
      x,
      topY,
      bottomY,
      isEdgeRoot,
      variant: isEdgeRoot ? 0 : (1 + (i % 3)),
      thickness: isEdgeRoot
        ? (isFront ? (5.2 + h * 2.2) : (3.8 + h * 1.6))
        : (isFront ? (2.0 + h * 2.2) : (1.5 + h * 1.5)),
      swayAmp: isEdgeRoot ? (0.6 + h2 * 0.6) : (isFront ? (3.0 + h2 * 3.6) : (1.8 + h2 * 2.0)),
      swayFreq: isFront ? (0.95 + h * 0.75) : (0.75 + h * 0.55),
      phase: (h * 6.283 + i * 0.71) % (Math.PI * 2)
    });
  }
  return list;
}

export const ARENA_1_GAP_VINES = {
  rear: buildGapVineStrands([2422, 2444, 2580, 2740, 2915, 3095, 3260, 3294], false),
  front: buildGapVineStrands([
    2416, 2436, 2468,
    2622, 2656, 2690,
    2870, 2905, 2942,
    3120, 3156, 3192,
    3278, 3302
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
    makeSpawn(1020, 'a1_west_bastion', 1, 'CYAN', 'ZACHODNI_BASTION_A'),
    makeSpawn(1280, 'a1_west_bastion', 1, 'CYAN', 'ZACHODNI_BASTION_B'),
    // TDM ORANGE (2 punkty na Poludniowo-Wschodnim Masywie)
    makeSpawn(2540, 'a1_se_massif', -1, 'ORANGE', 'MASYW_SE_A'),
    makeSpawn(2820, 'a1_se_massif', -1, 'ORANGE', 'MASYW_SE_B'),
    // FFA (10 punktow na otwartych grzbietach z dala od komina, drzew i szczelin)
    makeSpawn(610, 'a1_north_peak_west', 1, 'CYAN', 'POLNOCNY_SZCZYT_ZACH'),
    makeSpawn(1310, 'a1_north_peak_east', 1, 'CYAN', 'POLNOCNY_SZCZYT_WSCH'),
    makeSpawn(2790, 'a1_east_cliff_left', -1, 'ORANGE', 'KLIF_WODOSPADOWY_L'),
    makeSpawn(3820, 'a1_east_cliff_right', -1, 'ORANGE', 'KLIF_WODOSPADOWY_P'),
    makeSpawn(3210, 'a1_torn_upper', -1, 'ORANGE', 'ROZERWANA_GORA_SZCZYT'),
    makeSpawn(1160, 'a1_lower_roots', 1, 'CYAN', 'DOLNA_GORA_KORZENI')
  ]
};
