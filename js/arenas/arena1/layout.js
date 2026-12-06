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
      { x: 112, y: 852 },
      { x: 164, y: 834 },
      { x: 219, y: 810 },
      { x: 274, y: 786 },
      { x: 329, y: 768 },
      { x: 384, y: 752 },
      { x: 439, y: 736 },
      { x: 494, y: 727 },
      { x: 549, y: 727 },
      { x: 604, y: 714 },
      { x: 659, y: 691 },
      { x: 714, y: 669 },
      { x: 769, y: 656 },
      { x: 824, y: 639 },
      { x: 874, y: 634 },
      { x: 912, y: 638 }
    ],
    rightWallPoints: [
      { x: 917, y: 665 },
      { x: 896, y: 710 },
      { x: 875, y: 780 },
      { x: 845, y: 860 },
      { x: 846, y: 940 },
      { x: 878, y: 1015 },
      { x: 946, y: 1095 },
      { x: 976, y: 1175 },
      { x: 986, y: 1230 },
      { x: 976, y: 1280 },
      { x: 956, y: 1345 },
      { x: 928, y: 1420 }
    ],
    chimneyWallPoints: [
      { x: 912, y: 638 },
      { x: 917, y: 665 },
      { x: 896, y: 710 },
      { x: 875, y: 780 },
      { x: 845, y: 860 },
      { x: 846, y: 940 },
      { x: 878, y: 1015 },
      { x: 946, y: 1095 },
      { x: 976, y: 1175 },
      { x: 986, y: 1230 },
      { x: 976, y: 1280 },
      { x: 956, y: 1345 },
      { x: 928, y: 1420 },
      { x: 890, y: 1475 }
    ],
    bottomPoints: [
      { x: 890, y: 1475 },
      { x: 824, y: 1488 },
      { x: 769, y: 1480 },
      { x: 714, y: 1442 },
      { x: 659, y: 1403 },
      { x: 604, y: 1362 },
      { x: 549, y: 1400 },
      { x: 494, y: 1368 },
      { x: 439, y: 1293 },
      { x: 384, y: 1272 },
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
      { x: 1118, y: 582 },
      { x: 1160, y: 586 },
      { x: 1210, y: 599 },
      { x: 1265, y: 611 },
      { x: 1320, y: 624 },
      { x: 1375, y: 648 },
      { x: 1430, y: 672 },
      { x: 1485, y: 695 },
      { x: 1540, y: 718 },
      { x: 1595, y: 728 },
      { x: 1650, y: 738 },
      { x: 1705, y: 746 },
      { x: 1760, y: 767 },
      { x: 1810, y: 789 },
      { x: 1855, y: 808 }
    ],
    bottomPoints: [
      { x: 1846, y: 922 },
      { x: 1792, y: 1020 },
      { x: 1732, y: 1122 },
      { x: 1677, y: 1202 },
      { x: 1622, y: 1315 },
      { x: 1567, y: 1360 },
      { x: 1512, y: 1394 },
      { x: 1457, y: 1381 },
      { x: 1402, y: 1438 },
      { x: 1347, y: 1476 },
      { x: 1292, y: 1484 },
      { x: 1237, y: 1506 },
      { x: 1182, y: 1526 },
      { x: 1104, y: 1524 }
    ],
    leftWallPoints: [
      { x: 1082, y: 1420 },
      { x: 1104, y: 1375 },
      { x: 1132, y: 1295 },
      { x: 1144, y: 1220 },
      { x: 1148, y: 1165 },
      { x: 1126, y: 1095 },
      { x: 1074, y: 1020 },
      { x: 1024, y: 945 },
      { x: 1010, y: 885 },
      { x: 1016, y: 815 },
      { x: 1034, y: 745 },
      { x: 1052, y: 685 },
      { x: 1074, y: 636 }
    ],
    chimneyWallPoints: [
      { x: 1118, y: 582 },
      { x: 1074, y: 636 },
      { x: 1052, y: 685 },
      { x: 1034, y: 745 },
      { x: 1016, y: 815 },
      { x: 1010, y: 885 },
      { x: 1024, y: 945 },
      { x: 1074, y: 1020 },
      { x: 1126, y: 1095 },
      { x: 1148, y: 1165 },
      { x: 1144, y: 1220 },
      { x: 1132, y: 1295 },
      { x: 1104, y: 1375 },
      { x: 1082, y: 1420 },
      { x: 1104, y: 1524 }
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
      { x: 2518, y: 379 },
      { x: 2565, y: 376 },
      { x: 2620, y: 372 },
      { x: 2675, y: 376 },
      { x: 2730, y: 380 },
      { x: 2785, y: 376 },
      { x: 2840, y: 390 },
      { x: 2895, y: 395 },
      { x: 2950, y: 395 },
      { x: 3005, y: 389 },
      { x: 3060, y: 373 },
      { x: 3115, y: 356 },
      { x: 3170, y: 350 },
      { x: 3225, y: 354 },
      { x: 3285, y: 358 },
      { x: 3318, y: 368 }
    ],
    bottomPoints: [
      { x: 3302, y: 545 },
      { x: 3282, y: 642 },
      { x: 3227, y: 750 },
      { x: 3172, y: 845 },
      { x: 3117, y: 895 },
      { x: 3062, y: 882 },
      { x: 3007, y: 902 },
      { x: 2952, y: 981 },
      { x: 2897, y: 1032 },
      { x: 2842, y: 987 },
      { x: 2787, y: 938 },
      { x: 2732, y: 900 },
      { x: 2677, y: 909 },
      { x: 2622, y: 862 },
      { x: 2567, y: 848 },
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
      { x: 3582, y: 392 },
      { x: 3622, y: 390 },
      { x: 3662, y: 382 },
      { x: 3702, y: 371 },
      { x: 3742, y: 367 },
      { x: 3782, y: 361 },
      { x: 3822, y: 352 },
      { x: 3862, y: 346 },
      { x: 3902, y: 339 },
      { x: 3945, y: 334 },
      { x: 4000, y: 326 }
    ],
    bottomPoints: [
      { x: 4000, y: 775 },
      { x: 3977, y: 809 },
      { x: 3937, y: 831 },
      { x: 3897, y: 870 },
      { x: 3857, y: 900 },
      { x: 3817, y: 951 },
      { x: 3777, y: 1004 },
      { x: 3737, y: 963 },
      { x: 3697, y: 903 },
      { x: 3657, y: 828 },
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
      { x: 40, y: 1728 },
      { x: 100, y: 1722 },
      { x: 160, y: 1716 },
      { x: 220, y: 1715 },
      { x: 280, y: 1719 },
      { x: 340, y: 1730 },
      { x: 400, y: 1744 },
      { x: 460, y: 1756 },
      { x: 520, y: 1762 },
      { x: 580, y: 1779 },
      { x: 640, y: 1785 },
      { x: 700, y: 1810 },
      { x: 760, y: 1814 },
      { x: 820, y: 1840 },
      { x: 880, y: 1841 },
      { x: 950, y: 1854 },
      { x: 1020, y: 1870 },
      { x: 1100, y: 1874 },
      { x: 1180, y: 1869 },
      { x: 1260, y: 1874 },
      { x: 1340, y: 1876 },
      { x: 1420, y: 1880 },
      { x: 1490, y: 1884 },
      { x: 1545, y: 1887 }
    ],
    bottomPoints: [
      { x: 1545, y: 1944 },
      { x: 1467, y: 2026 },
      { x: 1357, y: 2082 },
      { x: 1247, y: 2205 },
      { x: 1192, y: 2284 },
      { x: 1137, y: 2269 },
      { x: 1082, y: 2204 },
      { x: 972, y: 2232 },
      { x: 880, y: 2384 },
      { x: 807, y: 2360 },
      { x: 752, y: 2280 },
      { x: 697, y: 2317 },
      { x: 642, y: 2425 },
      { x: 587, y: 2367 },
      { x: 532, y: 2279 },
      { x: 477, y: 2248 },
      { x: 422, y: 2256 },
      { x: 367, y: 2300 },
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
      { x: 2745, y: 1628 },
      { x: 2795, y: 1675 },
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
      { x: 3495, y: 1814 }
    ],
    bottomPoints: [
      { x: 3490, y: 1842 },
      { x: 3450, y: 1865 },
      { x: 3400, y: 1885 },
      { x: 3350, y: 1907 },
      { x: 3300, y: 1930 },
      { x: 3250, y: 1940 },
      { x: 3200, y: 1936 },
      { x: 3150, y: 1925 },
      { x: 3100, y: 1934 },
      { x: 3050, y: 1943 },
      { x: 3000, y: 1953 },
      { x: 2950, y: 1962 },
      { x: 2900, y: 1967 },
      { x: 2850, y: 1984 },
      { x: 2800, y: 1996 },
      { x: 2750, y: 2000 },
      { x: 2700, y: 2006 },
      { x: 2650, y: 2015 },
      { x: 2600, y: 2011 },
      { x: 2550, y: 2017 },
      { x: 2500, y: 2024 },
      { x: 2450, y: 2035 },
      { x: 2398, y: 2029 },
      { x: 2390, y: 1975 }
    ],
    leftWallPoints: [
      { x: 2395, y: 1905 },
      { x: 2450, y: 1865 },
      { x: 2502, y: 1775 },
      { x: 2550, y: 1670 }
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
      { x: 2115, y: 2178 },
      { x: 2165, y: 2173 },
      { x: 2220, y: 2174 },
      { x: 2275, y: 2172 },
      { x: 2330, y: 2168 },
      { x: 2385, y: 2159 },
      { x: 2440, y: 2152 },
      { x: 2495, y: 2152 },
      { x: 2550, y: 2158 },
      { x: 2605, y: 2154 },
      { x: 2660, y: 2144 },
      { x: 2715, y: 2134 },
      { x: 2770, y: 2128 },
      { x: 2825, y: 2128 },
      { x: 2880, y: 2125 },
      { x: 2935, y: 2116 },
      { x: 2990, y: 2100 },
      { x: 3045, y: 2086 },
      { x: 3100, y: 2080 },
      { x: 3155, y: 2076 },
      { x: 3210, y: 2073 },
      { x: 3265, y: 2067 },
      { x: 3335, y: 2060 }
    ],
    bottomPoints: [
      { x: 3340, y: 2102 },
      { x: 3297, y: 2177 },
      { x: 3242, y: 2221 },
      { x: 3187, y: 2328 },
      { x: 3132, y: 2336 },
      { x: 3077, y: 2406 },
      { x: 3022, y: 2468 },
      { x: 2967, y: 2504 },
      { x: 2912, y: 2459 },
      { x: 2857, y: 2449 },
      { x: 2802, y: 2468 },
      { x: 2747, y: 2475 },
      { x: 2692, y: 2488 },
      { x: 2637, y: 2468 },
      { x: 2582, y: 2446 },
      { x: 2527, y: 2438 },
      { x: 2472, y: 2437 },
      { x: 2417, y: 2406 },
      { x: 2362, y: 2387 },
      { x: 2307, y: 2358 },
      { x: 2252, y: 2354 },
      { x: 2197, y: 2330 },
      { x: 2142, y: 2272 },
      { x: 2074, y: 2240 }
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
      { x: 504, y: 2920 },
      { x: 545, y: 2908 },
      { x: 600, y: 2900 },
      { x: 655, y: 2898 },
      { x: 710, y: 2898 },
      { x: 765, y: 2900 },
      { x: 820, y: 2904 },
      { x: 875, y: 2914 },
      { x: 930, y: 2910 },
      { x: 985, y: 2922 },
      { x: 1040, y: 2942 },
      { x: 1095, y: 2936 },
      { x: 1150, y: 2938 },
      { x: 1205, y: 2925 },
      { x: 1260, y: 2923 },
      { x: 1315, y: 2908 },
      { x: 1370, y: 2900 },
      { x: 1425, y: 2892 },
      { x: 1480, y: 2890 },
      { x: 1535, y: 2898 },
      { x: 1590, y: 2908 },
      { x: 1645, y: 2912 },
      { x: 1700, y: 2922 },
      { x: 1755, y: 2936 },
      { x: 1798, y: 2948 }
    ],
    bottomPoints: [
      { x: 1798, y: 3035 },
      { x: 1748, y: 3127 },
      { x: 1695, y: 3175 },
      { x: 1640, y: 3238 },
      { x: 1585, y: 3273 },
      { x: 1530, y: 3287 },
      { x: 1475, y: 3271 },
      { x: 1420, y: 3306 },
      { x: 1365, y: 3322 },
      { x: 1310, y: 3398 },
      { x: 1255, y: 3416 },
      { x: 1200, y: 3440 },
      { x: 1145, y: 3485 },
      { x: 1090, y: 3483 },
      { x: 1035, y: 3439 },
      { x: 980, y: 3391 },
      { x: 925, y: 3345 },
      { x: 870, y: 3357 },
      { x: 815, y: 3335 },
      { x: 760, y: 3291 },
      { x: 705, y: 3271 },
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
      { x: 2380, y: 3164 },
      { x: 2435, y: 3155 },
      { x: 2490, y: 3157 },
      { x: 2545, y: 3154 },
      { x: 2600, y: 3154 },
      { x: 2655, y: 3150 },
      { x: 2710, y: 3150 },
      { x: 2765, y: 3145 },
      { x: 2820, y: 3144 },
      { x: 2875, y: 3130 },
      { x: 2925, y: 3110 },
      { x: 2985, y: 3070 },
      { x: 3040, y: 3064 },
      { x: 3095, y: 3058 },
      { x: 3150, y: 3050 },
      { x: 3205, y: 3049 },
      { x: 3260, y: 3038 },
      { x: 3345, y: 3002 },
      { x: 3425, y: 2948 },
      { x: 3480, y: 2935 },
      { x: 3535, y: 2928 },
      { x: 3590, y: 2922 },
      { x: 3650, y: 2920 },
      { x: 3720, y: 2920 },
      { x: 3790, y: 2921 },
      { x: 3860, y: 2922 },
      { x: 3930, y: 2924 },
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
      { x: 3587, y: 3367 },
      { x: 3532, y: 3413 },
      { x: 3477, y: 3432 },
      { x: 3422, y: 3444 },
      { x: 3367, y: 3520 },
      { x: 3312, y: 3577 },
      { x: 3257, y: 3627 },
      { x: 3202, y: 3644 },
      { x: 3147, y: 3690 },
      { x: 3092, y: 3640 },
      { x: 3037, y: 3608 },
      { x: 2982, y: 3553 },
      { x: 2927, y: 3539 },
      { x: 2872, y: 3501 },
      { x: 2817, y: 3470 },
      { x: 2762, y: 3467 },
      { x: 2707, y: 3434 },
      { x: 2652, y: 3438 },
      { x: 2597, y: 3440 },
      { x: 2542, y: 3417 },
      { x: 2487, y: 3396 },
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
  buildAnchoredVineChain({
    id: 'a1_vine_north_to_east',
    name: 'Liana: Polnocny Szczyt -> Wschodni Klif',
    leftMtn: 'a1_north_peak_east',
    leftX: 1850,
    rightMtn: 'a1_east_cliff_left',
    rightX: 2522,
    sag: 46,
    segmentCount: 5
  }),
  buildAnchoredVineChain({
    id: 'a1_vine_west_to_torn',
    name: 'Liana: Zachodni Bastion -> Rozerwana Gora',
    leftMtn: 'a1_west_bastion',
    leftX: 1538,
    rightMtn: 'a1_torn_lower',
    rightX: 2074,
    sag: 52,
    segmentCount: 5
  }),
  buildAnchoredVineChain({
    id: 'a1_vine_roots_to_se',
    name: 'Liana: Dolna Gora Korzeni -> Masyw SE',
    leftMtn: 'a1_lower_roots',
    leftX: 1796,
    rightMtn: 'a1_se_massif',
    rightX: 2290,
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
  x: 3328,
  w: 244,
  topY: 382,
  bottomY: 3860
};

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
    makeSpawn(590, 'a1_north_peak_west', 1, 'CYAN', 'POLNOCNY_SZCZYT_ZACH'),
    makeSpawn(1310, 'a1_north_peak_east', 1, 'CYAN', 'POLNOCNY_SZCZYT_WSCH'),
    makeSpawn(2790, 'a1_east_cliff_left', -1, 'ORANGE', 'KLIF_WODOSPADOWY_L'),
    makeSpawn(3820, 'a1_east_cliff_right', -1, 'ORANGE', 'KLIF_WODOSPADOWY_P'),
    makeSpawn(3210, 'a1_torn_upper', -1, 'ORANGE', 'ROZERWANA_GORA_SZCZYT'),
    makeSpawn(1160, 'a1_lower_roots', 1, 'CYAN', 'DOLNA_GORA_KORZENI')
  ]
};
