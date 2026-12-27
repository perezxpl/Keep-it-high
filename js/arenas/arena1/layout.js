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

function getPolyVerticalSpanAtX(poly, px) {
  if (!Array.isArray(poly) || poly.length < 3) return null;
  let minY = Infinity;
  let maxY = -Infinity;
  let hitCount = 0;
  const n = poly.length;

  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const minEx = a.x < b.x ? a.x : b.x;
    const maxEx = a.x > b.x ? a.x : b.x;
    if (px < minEx - 1e-6 || px > maxEx + 1e-6) continue;

    const dx = b.x - a.x;
    if (Math.abs(dx) <= 1e-6) {
      if (a.y < minY) minY = a.y;
      if (a.y > maxY) maxY = a.y;
      if (b.y < minY) minY = b.y;
      if (b.y > maxY) maxY = b.y;
      hitCount++;
      continue;
    }

    const t = Math.max(0, Math.min(1, (px - a.x) / dx));
    const y = a.y + t * (b.y - a.y);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    hitCount++;
  }

  return (hitCount > 0 && minY <= maxY) ? { minY, maxY } : null;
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
// 1. 6 ORGANICZNYCH GOR W 9 BRYLACH KOLIZYJNYCH (KALIBRACJA 1:1 DO WEBP)
// =========================================================================
export const ARENA_1_MOUNTAINS = [
  // 1. Polnocny Szczyt (2 polowki rozdzielone kretym kominem "S" 142..190 px)
  makeOrganicMountain({
    id: 'a1_north_peak_west',
    name: 'Polnocny Szczyt (Zachod)',
    mountainGroup: 1,
    spriteUrl: 'assets/arena1/arena1_mtn_north_w.webp',
    spriteBox: { x: 97, y: 540, w: 895, h: 1000 },
    chimneySide: 'right',
    topPoints: [
      { x: 111, y: 878 },
      { x: 192, y: 840 },
      { x: 284, y: 828 },
      { x: 377, y: 779 },
      { x: 477, y: 747 },
      { x: 586, y: 741 },
      { x: 691, y: 690 },
      { x: 820, y: 646 },
      { x: 920, y: 630 }
    ],
    rightWallPoints: [
      { x: 866, y: 695 },
      { x: 839, y: 767 },
      { x: 800, y: 830 },
      { x: 769, y: 929 },
      { x: 807, y: 1014 },
      { x: 856, y: 1065 },
      { x: 861, y: 1111 },
      { x: 908, y: 1124 },
      { x: 923, y: 1216 },
      { x: 988, y: 1210 },
      { x: 967, y: 1292 },
      { x: 941, y: 1352 },
      { x: 919, y: 1418 }
    ],
    chimneyWallPoints: [
      { x: 920, y: 630 },
      { x: 866, y: 695 },
      { x: 839, y: 767 },
      { x: 800, y: 830 },
      { x: 769, y: 929 },
      { x: 807, y: 1014 },
      { x: 856, y: 1065 },
      { x: 861, y: 1111 },
      { x: 908, y: 1124 },
      { x: 923, y: 1216 },
      { x: 988, y: 1210 },
      { x: 967, y: 1292 },
      { x: 941, y: 1352 },
      { x: 919, y: 1418 },
      { x: 858, y: 1414 }
    ],
    bottomPoints: [
      { x: 858, y: 1414 },
      { x: 796, y: 1397 },
      { x: 747, y: 1385 },
      { x: 703, y: 1369 },
      { x: 630, y: 1299 },
      { x: 579, y: 1322 },
      { x: 522, y: 1289 },
      { x: 481, y: 1272 },
      { x: 413, y: 1216 },
      { x: 362, y: 1210 },
      { x: 329, y: 1255 },
      { x: 274, y: 1160 },
      { x: 219, y: 1085 },
      { x: 164, y: 975 },
      { x: 112, y: 875 }
    ]
  }),
  makeOrganicMountain({
    id: 'a1_north_peak_east',
    name: 'Polnocny Szczyt (Wschod)',
    mountainGroup: 1,
    spriteUrl: 'assets/arena1/arena1_mtn_north_e.webp',
    spriteBox: { x: 1005, y: 566, w: 895, h: 1000 },
    chimneySide: 'left',
    topPoints: [
      { x: 1099, y: 594 },
      { x: 1155, y: 592 },
      { x: 1204, y: 610 },
      { x: 1257, y: 622 },
      { x: 1313, y: 632 },
      { x: 1353, y: 647 },
      { x: 1407, y: 685 },
      { x: 1462, y: 725 },
      { x: 1515, y: 732 },
      { x: 1567, y: 737 },
      { x: 1628, y: 752 },
      { x: 1676, y: 763 },
      { x: 1743, y: 809 },
      { x: 1803, y: 813 },
      { x: 1857, y: 831 }
    ],
    bottomPoints: [
      { x: 1883, y: 857 },
      { x: 1846, y: 922 },
      { x: 1792, y: 1020 },
      { x: 1706, y: 1139 },
      { x: 1657, y: 1180 },
      { x: 1617, y: 1243 },
      { x: 1572, y: 1270 },
      { x: 1522, y: 1302 },
      { x: 1449, y: 1316 },
      { x: 1392, y: 1365 },
      { x: 1333, y: 1413 },
      { x: 1294, y: 1450 },
      { x: 1237, y: 1506 },
      { x: 1182, y: 1526 },
      { x: 1111, y: 1556 },
      { x: 1049, y: 1531 }
    ],
    leftWallPoints: [
      { x: 1073, y: 1451 },
      { x: 1104, y: 1375 },
      { x: 1122, y: 1332 },
      { x: 1154, y: 1321 },
      { x: 1176, y: 1204 },
      { x: 1180, y: 1140 },
      { x: 1150, y: 1072 },
      { x: 1092, y: 978 },
      { x: 1029, y: 972 },
      { x: 1014, y: 880 },
      { x: 1024, y: 818 },
      { x: 1046, y: 743 },
      { x: 1052, y: 685 },
      { x: 1074, y: 636 }
    ],
    chimneyWallPoints: [
      { x: 1099, y: 594 },
      { x: 1074, y: 636 },
      { x: 1052, y: 685 },
      { x: 1046, y: 743 },
      { x: 1024, y: 818 },
      { x: 1014, y: 880 },
      { x: 1029, y: 972 },
      { x: 1092, y: 978 },
      { x: 1150, y: 1072 },
      { x: 1180, y: 1140 },
      { x: 1176, y: 1204 },
      { x: 1154, y: 1321 },
      { x: 1122, y: 1332 },
      { x: 1104, y: 1375 },
      { x: 1073, y: 1451 },
      { x: 1049, y: 1531 }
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
      { x: 2534, y: 415 },
      { x: 2584, y: 406 },
      { x: 2637, y: 406 },
      { x: 2698, y: 411 },
      { x: 2748, y: 414 },
      { x: 2792, y: 414 },
      { x: 2845, y: 426 },
      { x: 2906, y: 427 },
      { x: 2963, y: 426 },
      { x: 3027, y: 420 },
      { x: 3084, y: 409 },
      { x: 3133, y: 391 },
      { x: 3190, y: 379 },
      { x: 3246, y: 382 },
      { x: 3322, y: 386 }
    ],
    bottomPoints: [
      { x: 3302, y: 545 },
      { x: 3266, y: 633 },
      { x: 3227, y: 750 },
      { x: 3166, y: 805 },
      { x: 3117, y: 820 },
      { x: 3060, y: 837 },
      { x: 3012, y: 863 },
      { x: 2960, y: 899 },
      { x: 2905, y: 906 },
      { x: 2849, y: 936 },
      { x: 2791, y: 846 },
      { x: 2720, y: 826 },
      { x: 2658, y: 811 },
      { x: 2602, y: 801 },
      { x: 2564, y: 782 },
      { x: 2536, y: 720 },
      { x: 2524, y: 585 },
      { x: 2514, y: 435 }
    ]
  }),
  makeOrganicMountain({
    id: 'a1_east_cliff_right',
    name: 'Wschodni Klif Wodospadowy (Prawy)',
    mountainGroup: 2,
    spriteUrl: 'assets/arena1/arena1_mtn_east_e.webp',
    spriteBox: { x: 3565, y: 295, w: 445, h: 725 },
    topPoints: [
      { x: 3577, y: 423 },
      { x: 3653, y: 404 },
      { x: 3723, y: 396 },
      { x: 3790, y: 409 },
      { x: 3861, y: 387 },
      { x: 3952, y: 369 },
      { x: 4007, y: 352 }
    ],
    bottomPoints: [
      { x: 4012, y: 708 },
      { x: 3954, y: 749 },
      { x: 3890, y: 801 },
      { x: 3863, y: 826 },
      { x: 3830, y: 857 },
      { x: 3797, y: 878 },
      { x: 3774, y: 915 },
      { x: 3745, y: 900 },
      { x: 3704, y: 860 },
      { x: 3640, y: 817 },
      { x: 3617, y: 713 },
      { x: 3578, y: 505 }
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
      { x: -18, y: 1732 },
      { x: 29, y: 1746 },
      { x: 86, y: 1748 },
      { x: 139, y: 1764 },
      { x: 226, y: 1782 },
      { x: 281, y: 1769 },
      { x: 326, y: 1759 },
      { x: 384, y: 1760 },
      { x: 444, y: 1774 },
      { x: 518, y: 1787 },
      { x: 575, y: 1788 },
      { x: 609, y: 1812 },
      { x: 671, y: 1821 },
      { x: 760, y: 1814 },
      { x: 789, y: 1845 },
      { x: 820, y: 1853 },
      { x: 877, y: 1858 },
      { x: 933, y: 1875 },
      { x: 1021, y: 1891 },
      { x: 1103, y: 1894 },
      { x: 1188, y: 1887 },
      { x: 1259, y: 1887 },
      { x: 1393, y: 1886 },
      { x: 1558, y: 1890 }
    ],
    bottomPoints: [
      { x: 1545, y: 1944 },
      { x: 1458, y: 2031 },
      { x: 1344, y: 2095 },
      { x: 1231, y: 2065 },
      { x: 1193, y: 2190 },
      { x: 1145, y: 2031 },
      { x: 1088, y: 2153 },
      { x: 1042, y: 2076 },
      { x: 969, y: 2133 },
      { x: 913, y: 2166 },
      { x: 859, y: 2233 },
      { x: 805, y: 2263 },
      { x: 752, y: 2280 },
      { x: 697, y: 2317 },
      { x: 642, y: 2425 },
      { x: 587, y: 2367 },
      { x: 532, y: 2279 },
      { x: 477, y: 2248 },
      { x: 422, y: 2256 },
      { x: 389, y: 2370 },
      { x: 312, y: 2194 },
      { x: 257, y: 2152 },
      { x: 147, y: 2078 },
      { x: 37, y: 2017 },
      { x: -18, y: 1892 }
    ]
  }),

  // 4. Rozerwana Gora (asymetryczne pekniecie 110..152 px, otwarty taras + nawis wschodni)
  makeOrganicMountain({
    id: 'a1_torn_upper',
    name: 'Rozerwana Gora (Czapa Gorna)',
    mountainGroup: 4,
    spriteUrl: 'assets/arena1/arena1_mtn_torn_upper.webp',
    spriteBox: { x: 2300, y: 1574, w: 1245, h: 472 },
    topPoints: [
      { x: 2592, y: 1592 },
      { x: 2645, y: 1592 },
      { x: 2700, y: 1605 },
      { x: 2738, y: 1609 },
      { x: 2744, y: 1631 },
      { x: 2765, y: 1657 },
      { x: 2782, y: 1696 },
      { x: 2802, y: 1718 },
      { x: 2845, y: 1726 },
      { x: 2895, y: 1754 },
      { x: 2950, y: 1774 },
      { x: 3000, y: 1778 },
      { x: 3050, y: 1790 },
      { x: 3100, y: 1804 },
      { x: 3150, y: 1815 },
      { x: 3200, y: 1820 },
      { x: 3250, y: 1818 },
      { x: 3300, y: 1813 },
      { x: 3350, y: 1808 },
      { x: 3400, y: 1808 },
      { x: 3450, y: 1811 },
      { x: 3534, y: 1803 }
    ],
    bottomPoints: [
      { x: 3501, y: 1836 },
      { x: 3450, y: 1865 },
      { x: 3356, y: 1891 },
      { x: 3285, y: 1917 },
      { x: 3211, y: 1917 },
      { x: 3143, y: 1908 },
      { x: 3056, y: 1931 },
      { x: 2950, y: 1962 },
      { x: 2840, y: 1978 },
      { x: 2764, y: 1987 },
      { x: 2688, y: 1996 },
      { x: 2621, y: 1989 },
      { x: 2545, y: 2010 },
      { x: 2450, y: 2035 },
      { x: 2334, y: 2024 }
    ],
    leftWallPoints: [
      { x: 2388, y: 1907 },
      { x: 2523, y: 1895 },
      { x: 2574, y: 1801 },
      { x: 2528, y: 1681 }
    ]
  }),
  makeOrganicMountain({
    id: 'a1_torn_lower',
    name: 'Rozerwana Gora (Podstawa Dolna)',
    mountainGroup: 4,
    spriteUrl: 'assets/arena1/arena1_mtn_torn_lower.webp',
    spriteBox: { x: 2020, y: 2050, w: 1354, h: 462 },
    topPoints: [
      { x: 2068, y: 2186 },
      { x: 2120, y: 2186 },
      { x: 2218, y: 2186 },
      { x: 2318, y: 2185 },
      { x: 2397, y: 2182 },
      { x: 2496, y: 2178 },
      { x: 2567, y: 2173 },
      { x: 2670, y: 2164 },
      { x: 2733, y: 2159 },
      { x: 2785, y: 2144 },
      { x: 2882, y: 2139 },
      { x: 2951, y: 2124 },
      { x: 3040, y: 2107 },
      { x: 3104, y: 2099 },
      { x: 3217, y: 2085 },
      { x: 3369, y: 2057 }
    ],
    bottomPoints: [
      { x: 3351, y: 2118 },
      { x: 3297, y: 2177 },
      { x: 3242, y: 2221 },
      { x: 3125, y: 2273 },
      { x: 3007, y: 2374 },
      { x: 2902, y: 2355 },
      { x: 2808, y: 2378 },
      { x: 2680, y: 2407 },
      { x: 2620, y: 2431 },
      { x: 2573, y: 2413 },
      { x: 2519, y: 2399 },
      { x: 2455, y: 2393 },
      { x: 2404, y: 2369 },
      { x: 2347, y: 2358 },
      { x: 2307, y: 2358 },
      { x: 2252, y: 2354 },
      { x: 2217, y: 2317 },
      { x: 2142, y: 2272 },
      { x: 2074, y: 2240 },
      { x: 2030, y: 2199 }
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
      { x: 446, y: 2977 },
      { x: 533, y: 2945 },
      { x: 638, y: 2950 },
      { x: 753, y: 2928 },
      { x: 833, y: 2934 },
      { x: 925, y: 2958 },
      { x: 1033, y: 2965 },
      { x: 1137, y: 2963 },
      { x: 1259, y: 2948 },
      { x: 1367, y: 2921 },
      { x: 1482, y: 2909 },
      { x: 1591, y: 2925 },
      { x: 1727, y: 2947 },
      { x: 1822, y: 2985 }
    ],
    bottomPoints: [
      { x: 1798, y: 3035 },
      { x: 1748, y: 3127 },
      { x: 1604, y: 3214 },
      { x: 1527, y: 3235 },
      { x: 1430, y: 3251 },
      { x: 1344, y: 3297 },
      { x: 1258, y: 3322 },
      { x: 1161, y: 3367 },
      { x: 1072, y: 3388 },
      { x: 988, y: 3361 },
      { x: 925, y: 3345 },
      { x: 843, y: 3311 },
      { x: 760, y: 3291 },
      { x: 650, y: 3228 },
      { x: 595, y: 3181 },
      { x: 540, y: 3129 },
      { x: 495, y: 3048 }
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
      { x: 2282, y: 3190 },
      { x: 2325, y: 3168 },
      { x: 2441, y: 3184 },
      { x: 2566, y: 3186 },
      { x: 2703, y: 3185 },
      { x: 2860, y: 3165 },
      { x: 2979, y: 3135 },
      { x: 3017, y: 3089 },
      { x: 3118, y: 3082 },
      { x: 3223, y: 3075 },
      { x: 3325, y: 3052 },
      { x: 3355, y: 3024 },
      { x: 3416, y: 3008 },
      { x: 3459, y: 2955 },
      { x: 3551, y: 2941 },
      { x: 3638, y: 2949 },
      { x: 3749, y: 2948 },
      { x: 3839, y: 2934 },
      { x: 3906, y: 2927 },
      { x: 3985, y: 2926 }
    ],
    bottomPoints: [
      { x: 3975, y: 2965 },
      { x: 3930, y: 3035 },
      { x: 3862, y: 3132 },
      { x: 3807, y: 3211 },
      { x: 3752, y: 3272 },
      { x: 3697, y: 3306 },
      { x: 3642, y: 3329 },
      { x: 3573, y: 3361 },
      { x: 3477, y: 3384 },
      { x: 3396, y: 3413 },
      { x: 3311, y: 3478 },
      { x: 3240, y: 3544 },
      { x: 3170, y: 3573 },
      { x: 3079, y: 3597 },
      { x: 2977, y: 3547 },
      { x: 2785, y: 3459 },
      { x: 2686, y: 3427 },
      { x: 2602, y: 3422 },
      { x: 2542, y: 3417 },
      { x: 2432, y: 3364 },
      { x: 2377, y: 3323 },
      { x: 2322, y: 3266 },
      { x: 2282, y: 3205 }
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
  makeMossyCover('a1_cover_north_west', 'Omszaly Glaz Zachodni', 715, 74, 54, 'a1_north_peak_west'),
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

function buildAnchoredVineChain({ id, name, leftMtn, leftX, rightMtn, rightX, sag, segmentCount = 5 }) {
  return buildCatenaryVineChain({
    id,
    name,
    x1: leftX,
    y1: Math.round(getMountainTopY(leftMtn, leftX)),
    x2: rightX,
    y2: Math.round(getMountainTopY(rightMtn, rightX)),
    sag,
    segmentCount
  });
}

export const ARENA_1_VINE_CHAINS = [
  buildCatenaryVineChain({
    id: 'a1_vine_north_to_east',
    name: 'Liana: Polnocny Szczyt -> Wschodni Klif',
    x1: 1859,
    y1: 835,
    x2: 2515,
    y2: 438,
    sag: 128,
    segmentCount: 5
  }),
  buildCatenaryVineChain({
    id: 'a1_vine_west_to_torn',
    name: 'Liana: Zachodni Bastion -> Rozerwana Gora',
    x1: 1557,
    y1: 1888,
    x2: 2074,
    y2: 2185,
    sag: 87,
    segmentCount: 5
  }),
  buildCatenaryVineChain({
    id: 'a1_vine_roots_to_se',
    name: 'Liana: Dolna Gora Korzeni -> Masyw SE',
    x1: 1819,
    y1: 2980,
    x2: 2289,
    y2: 3186,
    sag: 77,
    segmentCount: 5
  })
];

export const ARENA_1_VINES = ARENA_1_VINE_CHAINS.flatMap(ch => ch.segments);

export const ARENA_1_PLATFORMS = [
  ...ARENA_1_MOUNTAINS,
  ...ARENA_1_VINES,
  ...ARENA_1_COVERS
];

// Dekoracyjny wodospad zakotwiczony na prawej krawedzi i scianie a1_east_cliff_left (Wariant A, 0 kolizji)
function buildEastCliffWaterfallAnchor() {
  const cliff = getMountainById('a1_east_cliff_left');
  const w = 60;
  const insetPx = 18;
  if (!cliff || !Array.isArray(cliff.surfacePoints) || cliff.surfacePoints.length < 2) {
    return {
      anchorMountainId: 'a1_east_cliff_left',
      x: 3244,
      w,
      insetPx,
      topY: 384,
      rockDetachY: 750,
      bottomY: ARENA_1_CLOUD_OPAQUE_Y,
      splashPoints: [{ x: 3274, y: 545 }, { x: 3272, y: 642 }, { x: 3268, y: 750 }]
    };
  }
  const topPts = cliff.surfacePoints;
  const rightLip = topPts[topPts.length - 1];
  const x = Math.round(rightLip.x - insetPx - w);
  const centerX = x + w * 0.5;
  const topY = Math.round(samplePolylineY(topPts, centerX));
  const bottomPts = Array.isArray(cliff.bottomPoints) ? cliff.bottomPoints : [];
  const wallBreaks = bottomPts
    .filter(pt => pt.x >= x - 28 && pt.x <= rightLip.x + 6 && pt.y > topY + 60)
    .slice(0, 3);
  const rockDetachY = wallBreaks.length > 0
    ? Math.round(wallBreaks[wallBreaks.length - 1].y)
    : Math.round(cliff.y + cliff.h * 0.72);
  const splashPoints = wallBreaks.map(pt => ({
    x: Math.round(Math.max(x + 8, Math.min(x + w - 8, pt.x - 10))),
    y: Math.round(pt.y)
  }));
  return {
    anchorMountainId: cliff.id,
    x,
    w,
    insetPx,
    topY,
    rockDetachY,
    bottomY: ARENA_1_CLOUD_OPAQUE_Y,
    splashPoints
  };
}

export const ARENA_1_WATERFALL = buildEastCliffWaterfallAnchor();

// Reaktywna kurtyna lian w asymetrycznej szczelinie Rozerwanej Gory (scisle w otwartym przeswicie >= 90 px, 0 przebijania skaly)
function buildGapVineStrands(xs, isFront) {
  const tornUpper = getMountainById('a1_torn_upper');
  const tornLower = getMountainById('a1_torn_lower');
  const list = [];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    const upSpan = getPolyVerticalSpanAtX(tornUpper.polygon, x);
    const lowSpan = getPolyVerticalSpanAtX(tornLower.polygon, x);
    if (!upSpan || !lowSpan) continue;
    const clearance = lowSpan.minY - upSpan.maxY;
    if (clearance < 90) continue;

    const isEdgeRoot = (x <= 2490 || x >= 3240);
    const h = Math.abs(Math.sin(i * 12.9898 + (isFront ? 1.7 : 4.3)) * 43758.5453) % 1;
    const h2 = Math.abs(Math.sin(i * 78.233 + (isFront ? 2.9 : 0.7)) * 29143.21) % 1;
    const topY = Math.round(upSpan.maxY);
    const bottomY = Math.round(lowSpan.minY);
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
  rear: buildGapVineStrands([2445, 2555, 2685, 2835, 2975, 3115, 3235, 3295], false),
  front: buildGapVineStrands([
    2432, 2468,
    2595, 2640, 2705,
    2810, 2865, 2925,
    3055, 3125, 3185,
    3255, 3305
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
  name: 'Podniebne Szczyty',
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
    makeSpawn(590, 'a1_north_peak_west', 1, 'CYAN', 'POLNOCNY_SZCZYT_ZACH'),
    makeSpawn(1310, 'a1_north_peak_east', 1, 'CYAN', 'POLNOCNY_SZCZYT_WSCH'),
    makeSpawn(2790, 'a1_east_cliff_left', -1, 'ORANGE', 'KLIF_WODOSPADOWY_L'),
    makeSpawn(3820, 'a1_east_cliff_right', -1, 'ORANGE', 'KLIF_WODOSPADOWY_P'),
    makeSpawn(3210, 'a1_torn_upper', -1, 'ORANGE', 'ROZERWANA_GORA_SZCZYT'),
    makeSpawn(1160, 'a1_lower_roots', 1, 'CYAN', 'DOLNA_GORA_KORZENI')
  ]
};
