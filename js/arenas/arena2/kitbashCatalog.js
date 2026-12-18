// =========================================================================
// ARENAS/ARENA2/KITBASHCATALOG.JS - METADANE ATLASOW KITBASHINGU ARENY 2
// Pre-obrocone klatki (0/90/180/270 + flipX) w lekkich atlasach WebP.
// ZERO alokacji w petli rysowania; 9-argumentowy ctx.drawImage.
// =========================================================================

export const KITBASH_ATLAS_URLS = {
  kitbash_pipes_basic: 'assets/arena2/kitbash_pipes_basic.webp',
  kitbash_pipes_damaged: 'assets/arena2/kitbash_pipes_damaged.webp',
  kitbash_pipes_fittings: 'assets/arena2/kitbash_pipes_fittings.webp',
  kitbash_breaches_top: 'assets/arena2/kitbash_breaches_top.webp',
  kitbash_breaches_bot: 'assets/arena2/kitbash_breaches_bot.webp',
  kitbash_breaches_win: 'assets/arena2/kitbash_breaches_win.webp',
  kitbash_endcaps: 'assets/arena2/kitbash_endcaps.webp',
  kitbash_decals_moss: 'assets/arena2/kitbash_decals_moss.webp',
  kitbash_decals_details: 'assets/arena2/kitbash_decals_details.webp'
};

export const KITBASH_ATLAS_INFO = {
  "kitbash_pipes_basic": {
    "width": 2016,
    "height": 1933,
    "bytes": 675638
  },
  "kitbash_pipes_damaged": {
    "width": 1927,
    "height": 1762,
    "bytes": 542696
  },
  "kitbash_pipes_fittings": { "width": 1992, "height": 463, "bytes": 253898 },
  "kitbash_breaches_top": { "width": 1228, "height": 1986, "bytes": 370046 },
  "kitbash_breaches_bot": { "width": 1756, "height": 1974, "bytes": 469584 },
  "kitbash_breaches_win": { "width": 1532, "height": 2044, "bytes": 436108 },
  "kitbash_endcaps": { "width": 1520, "height": 1182, "bytes": 321350 },
  "kitbash_decals_moss": { "width": 1276, "height": 2038, "bytes": 776848 },
  "kitbash_decals_details": { "width": 957, "height": 849, "bytes": 282430 }
};

export const KITBASH_SPRITE_ORDER = [
  "cu_pipe",
  "cu_elbow",
  "cu_tee",
  "st_pipe",
  "st_elbow",
  "st_tee",
  "weld_ring",
  "cu_clamp",
  "st_clamp",
  "cu_flange",
  "cu_rupture_end",
  "cu_breach_top",
  "cu_breach_bot",
  "st_rupture_end",
  "cu_weld_ring",
  "cu_collar_riveted",
  "cu_band_clamp",
  "cu_end_cap",
  "st_weld_ring",
  "st_collar_riveted",
  "st_band_clamp",
  "st_end_cap",
  "breach_top_2",
  "breach_top_3",
  "breach_top_4",
  "breach_bot_2",
  "breach_bot_3",
  "breach_bot_4",
  "breach_win_1",
  "breach_win_2",
  "breach_win_3",
  "endcap_flange",
  "endcap_blind",
  "endcap_grille",
  "endcap_torn_1",
  "endcap_crushed",
  "endcap_thin_torn",
  "decal_moss_top_1",
  "decal_moss_top_2",
  "decal_moss_top_3",
  "decal_moss_hang_1",
  "decal_moss_hang_2",
  "decal_moss_hang_3",
  "decal_moss_flat_1",
  "decal_moss_flat_2",
  "decal_moss_patch_1",
  "decal_moss_patch_2",
  "decal_vine_wrap_1",
  "decal_patina_1",
  "decal_patina_2",
  "decal_gauge_broken",
  "decal_cables_torn"
];

export const KITBASH_SPRITES = {
  "cu_pipe": {
    "id": "cu_pipe", "label": "Miedz Prosta", "group": "MIEDZ",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes_basic", "defaultW": 332, "defaultH": 96,
    "frames": {
      "0": { "sx": 1060, "sy": 1451, "sw": 412, "sh": 119 },
      "0_fx": { "sx": 1476, "sy": 1451, "sw": 412, "sh": 119 },
      "90": { "sx": 1596, "sy": 4, "sw": 119, "sh": 412 },
      "90_fx": { "sx": 1719, "sy": 4, "sw": 119, "sh": 412 },
      "180": { "sx": 4, "sy": 1599, "sw": 412, "sh": 119 },
      "180_fx": { "sx": 420, "sy": 1599, "sw": 412, "sh": 119 },
      "270": { "sx": 1842, "sy": 4, "sw": 119, "sh": 412 },
      "270_fx": { "sx": 4, "sy": 420, "sw": 119, "sh": 412 }
    }
  },
  "cu_elbow": {
    "id": "cu_elbow", "label": "Miedz Kolanko", "group": "MIEDZ",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes_basic", "defaultW": 172, "defaultH": 157,
    "frames": {
      "0": { "sx": 1668, "sy": 1054, "sw": 214, "sh": 194 },
      "0_fx": { "sx": 4, "sy": 1253, "sw": 214, "sh": 194 },
      "90": { "sx": 619, "sy": 420, "sw": 194, "sh": 214 },
      "90_fx": { "sx": 817, "sy": 420, "sw": 194, "sh": 214 },
      "180": { "sx": 222, "sy": 1253, "sw": 214, "sh": 194 },
      "180_fx": { "sx": 440, "sy": 1253, "sw": 214, "sh": 194 },
      "270": { "sx": 1015, "sy": 420, "sw": 194, "sh": 214 },
      "270_fx": { "sx": 1213, "sy": 420, "sw": 194, "sh": 214 }
    }
  },
  "cu_tee": {
    "id": "cu_tee", "label": "Miedz Trojnik", "group": "MIEDZ",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes_basic", "defaultW": 332, "defaultH": 157,
    "frames": {
      "0": { "sx": 202, "sy": 836, "sw": 412, "sh": 195 },
      "0_fx": { "sx": 618, "sy": 836, "sw": 412, "sh": 195 },
      "90": { "sx": 4, "sy": 4, "sw": 195, "sh": 412 },
      "90_fx": { "sx": 203, "sy": 4, "sw": 195, "sh": 412 },
      "180": { "sx": 1034, "sy": 836, "sw": 412, "sh": 195 },
      "180_fx": { "sx": 1450, "sy": 836, "sw": 412, "sh": 195 },
      "270": { "sx": 402, "sy": 4, "sw": 195, "sh": 412 },
      "270_fx": { "sx": 601, "sy": 4, "sw": 195, "sh": 412 }
    }
  },
  "st_pipe": {
    "id": "st_pipe", "label": "Stal Prosta", "group": "STAL",
    "defaultLayer": "plan2", "atlas": "kitbash_pipes_basic", "defaultW": 332, "defaultH": 96,
    "frames": {
      "0": { "sx": 836, "sy": 1599, "sw": 412, "sh": 119 },
      "0_fx": { "sx": 1252, "sy": 1599, "sw": 412, "sh": 119 },
      "90": { "sx": 127, "sy": 420, "sw": 119, "sh": 412 },
      "90_fx": { "sx": 250, "sy": 420, "sw": 119, "sh": 412 },
      "180": { "sx": 4, "sy": 1722, "sw": 412, "sh": 119 },
      "180_fx": { "sx": 420, "sy": 1722, "sw": 412, "sh": 119 },
      "270": { "sx": 373, "sy": 420, "sw": 119, "sh": 412 },
      "270_fx": { "sx": 496, "sy": 420, "sw": 119, "sh": 412 }
    }
  },
  "st_elbow": {
    "id": "st_elbow", "label": "Stal Kolanko", "group": "STAL",
    "defaultLayer": "plan2", "atlas": "kitbash_pipes_basic", "defaultW": 172, "defaultH": 157,
    "frames": {
      "0": { "sx": 658, "sy": 1253, "sw": 214, "sh": 194 },
      "0_fx": { "sx": 876, "sy": 1253, "sw": 214, "sh": 194 },
      "90": { "sx": 1411, "sy": 420, "sw": 194, "sh": 214 },
      "90_fx": { "sx": 1609, "sy": 420, "sw": 194, "sh": 214 },
      "180": { "sx": 1094, "sy": 1253, "sw": 214, "sh": 194 },
      "180_fx": { "sx": 1312, "sy": 1253, "sw": 214, "sh": 194 },
      "270": { "sx": 1807, "sy": 420, "sw": 194, "sh": 214 },
      "270_fx": { "sx": 4, "sy": 836, "sw": 194, "sh": 214 }
    }
  },
  "st_tee": {
    "id": "st_tee", "label": "Stal Trojnik", "group": "STAL",
    "defaultLayer": "plan2", "atlas": "kitbash_pipes_basic", "defaultW": 332, "defaultH": 157,
    "frames": {
      "0": { "sx": 4, "sy": 1054, "sw": 412, "sh": 195 },
      "0_fx": { "sx": 420, "sy": 1054, "sw": 412, "sh": 195 },
      "90": { "sx": 800, "sy": 4, "sw": 195, "sh": 412 },
      "90_fx": { "sx": 999, "sy": 4, "sw": 195, "sh": 412 },
      "180": { "sx": 836, "sy": 1054, "sw": 412, "sh": 195 },
      "180_fx": { "sx": 1252, "sy": 1054, "sw": 412, "sh": 195 },
      "270": { "sx": 1198, "sy": 4, "sw": 195, "sh": 412 },
      "270_fx": { "sx": 1397, "sy": 4, "sw": 195, "sh": 412 }
    }
  },
  "weld_ring": {
    "id": "weld_ring", "label": "Spaw Spoina", "group": "ZLACZA",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes_basic", "defaultW": 42, "defaultH": 107,
    "frames": {
      "0": { "sx": 356, "sy": 1451, "sw": 52, "sh": 132 },
      "0_fx": { "sx": 412, "sy": 1451, "sw": 52, "sh": 132 },
      "90": { "sx": 596, "sy": 1845, "sw": 132, "sh": 52 },
      "90_fx": { "sx": 732, "sy": 1845, "sw": 132, "sh": 52 },
      "180": { "sx": 468, "sy": 1451, "sw": 52, "sh": 132 },
      "180_fx": { "sx": 524, "sy": 1451, "sw": 52, "sh": 132 },
      "270": { "sx": 868, "sy": 1845, "sw": 132, "sh": 52 },
      "270_fx": { "sx": 1004, "sy": 1845, "sw": 132, "sh": 52 }
    }
  },
  "cu_clamp": {
    "id": "cu_clamp", "label": "Obejma Miedz", "group": "ZLACZA",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes_basic", "defaultW": 92, "defaultH": 125,
    "frames": {
      "0": { "sx": 1530, "sy": 1253, "sw": 114, "sh": 156 },
      "0_fx": { "sx": 1648, "sy": 1253, "sw": 114, "sh": 156 },
      "90": { "sx": 1376, "sy": 1722, "sw": 156, "sh": 114 },
      "90_fx": { "sx": 1536, "sy": 1722, "sw": 156, "sh": 114 },
      "180": { "sx": 1766, "sy": 1253, "sw": 114, "sh": 156 },
      "180_fx": { "sx": 1884, "sy": 1253, "sw": 114, "sh": 156 },
      "270": { "sx": 1696, "sy": 1722, "sw": 156, "sh": 114 },
      "270_fx": { "sx": 1856, "sy": 1722, "sw": 156, "sh": 114 }
    }
  },
  "st_clamp": {
    "id": "st_clamp", "label": "Obejma Stal", "group": "ZLACZA",
    "defaultLayer": "plan2", "atlas": "kitbash_pipes_basic", "defaultW": 93, "defaultH": 106,
    "frames": {
      "0": { "sx": 580, "sy": 1451, "sw": 116, "sh": 131 },
      "0_fx": { "sx": 700, "sy": 1451, "sw": 116, "sh": 131 },
      "90": { "sx": 836, "sy": 1722, "sw": 131, "sh": 116 },
      "90_fx": { "sx": 971, "sy": 1722, "sw": 131, "sh": 116 },
      "180": { "sx": 820, "sy": 1451, "sw": 116, "sh": 131 },
      "180_fx": { "sx": 940, "sy": 1451, "sw": 116, "sh": 131 },
      "270": { "sx": 1106, "sy": 1722, "sw": 131, "sh": 116 },
      "270_fx": { "sx": 1241, "sy": 1722, "sw": 131, "sh": 116 }
    }
  },
  "cu_flange": {
    "id": "cu_flange", "label": "Flansza Miedz", "group": "ZLACZA",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes_basic", "defaultW": 67, "defaultH": 116,
    "frames": {
      "0": { "sx": 4, "sy": 1451, "sw": 84, "sh": 144 },
      "0_fx": { "sx": 92, "sy": 1451, "sw": 84, "sh": 144 },
      "90": { "sx": 4, "sy": 1845, "sw": 144, "sh": 84 },
      "90_fx": { "sx": 152, "sy": 1845, "sw": 144, "sh": 84 },
      "180": { "sx": 180, "sy": 1451, "sw": 84, "sh": 144 },
      "180_fx": { "sx": 268, "sy": 1451, "sw": 84, "sh": 144 },
      "270": { "sx": 300, "sy": 1845, "sw": 144, "sh": 84 },
      "270_fx": { "sx": 448, "sy": 1845, "sw": 144, "sh": 84 }
    }
  },
  "cu_rupture_end": {
    "id": "cu_rupture_end", "label": "Miedz Peknieta", "group": "USZKODZONE",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes_damaged", "defaultW": 336, "defaultH": 96,
    "backSprite": "cu_rupture_end_back",
    "breachHoleNorm": { "x": 0.7024, "y": 0.0, "w": 0.2976, "h": 1.0 },
    "frames": {
      "0": { "sx": 4, "sy": 852, "sw": 420, "sh": 120 },
      "0_fx": { "sx": 428, "sy": 852, "sw": 420, "sh": 120 },
      "90": { "sx": 4, "sy": 4, "sw": 120, "sh": 420 },
      "90_fx": { "sx": 128, "sy": 4, "sw": 120, "sh": 420 },
      "180": { "sx": 852, "sy": 852, "sw": 420, "sh": 120 },
      "180_fx": { "sx": 1276, "sy": 852, "sw": 420, "sh": 120 },
      "270": { "sx": 252, "sy": 4, "sw": 120, "sh": 420 },
      "270_fx": { "sx": 376, "sy": 4, "sw": 120, "sh": 420 }
    }
  },
  "cu_rupture_end_back": {
    "id": "cu_rupture_end_back", "label": "Miedz Peknieta (Tlo)", "group": "USZKODZONE",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes_damaged", "defaultW": 336, "defaultH": 96,
    "frames": {
      "0": { "sx": 4, "sy": 976, "sw": 420, "sh": 120 },
      "0_fx": { "sx": 428, "sy": 976, "sw": 420, "sh": 120 },
      "90": { "sx": 500, "sy": 4, "sw": 120, "sh": 420 },
      "90_fx": { "sx": 624, "sy": 4, "sw": 120, "sh": 420 },
      "180": { "sx": 852, "sy": 976, "sw": 420, "sh": 120 },
      "180_fx": { "sx": 1276, "sy": 976, "sw": 420, "sh": 120 },
      "270": { "sx": 748, "sy": 4, "sw": 120, "sh": 420 },
      "270_fx": { "sx": 872, "sy": 4, "sw": 120, "sh": 420 }
    }
  },
  "cu_breach_top": {
    "id": "cu_breach_top", "label": "Miedz Dziura Gora", "group": "USZKODZONE",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes_damaged", "defaultW": 335, "defaultH": 103,
    "backSprite": "cu_breach_top_back",
    "breachHoleNorm": { "x": 0.2315, "y": 0.0, "w": 0.5442, "h": 0.6899 },
    "frames": {
      "0": { "sx": 4, "sy": 1100, "sw": 419, "sh": 129 },
      "0_fx": { "sx": 427, "sy": 1100, "sw": 419, "sh": 129 },
      "90": { "sx": 996, "sy": 4, "sw": 129, "sh": 419 },
      "90_fx": { "sx": 1129, "sy": 4, "sw": 129, "sh": 419 },
      "180": { "sx": 850, "sy": 1100, "sw": 419, "sh": 129 },
      "180_fx": { "sx": 1273, "sy": 1100, "sw": 419, "sh": 129 },
      "270": { "sx": 1262, "sy": 4, "sw": 129, "sh": 419 },
      "270_fx": { "sx": 1395, "sy": 4, "sw": 129, "sh": 419 }
    }
  },
  "cu_breach_top_back": {
    "id": "cu_breach_top_back", "label": "Miedz Dziura Gora (Tlo)", "group": "USZKODZONE",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes_damaged", "defaultW": 335, "defaultH": 103,
    "frames": {
      "0": { "sx": 4, "sy": 1233, "sw": 419, "sh": 129 },
      "0_fx": { "sx": 427, "sy": 1233, "sw": 419, "sh": 129 },
      "90": { "sx": 1528, "sy": 4, "sw": 129, "sh": 419 },
      "90_fx": { "sx": 1661, "sy": 4, "sw": 129, "sh": 419 },
      "180": { "sx": 850, "sy": 1233, "sw": 419, "sh": 129 },
      "180_fx": { "sx": 1273, "sy": 1233, "sw": 419, "sh": 129 },
      "270": { "sx": 1794, "sy": 4, "sw": 129, "sh": 419 },
      "270_fx": { "sx": 4, "sy": 428, "sw": 129, "sh": 419 }
    }
  },
  "cu_breach_bot": {
    "id": "cu_breach_bot", "label": "Miedz Dziura Dol", "group": "USZKODZONE",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes_damaged", "defaultW": 336, "defaultH": 105,
    "backSprite": "cu_breach_bot_back",
    "breachHoleNorm": { "x": 0.2262, "y": 0.3182, "w": 0.55, "h": 0.6818 },
    "frames": {
      "0": { "sx": 4, "sy": 1366, "sw": 420, "sh": 132 },
      "0_fx": { "sx": 428, "sy": 1366, "sw": 420, "sh": 132 },
      "90": { "sx": 137, "sy": 428, "sw": 132, "sh": 420 },
      "90_fx": { "sx": 273, "sy": 428, "sw": 132, "sh": 420 },
      "180": { "sx": 852, "sy": 1366, "sw": 420, "sh": 132 },
      "180_fx": { "sx": 1276, "sy": 1366, "sw": 420, "sh": 132 },
      "270": { "sx": 409, "sy": 428, "sw": 132, "sh": 420 },
      "270_fx": { "sx": 545, "sy": 428, "sw": 132, "sh": 420 }
    }
  },
  "cu_breach_bot_back": {
    "id": "cu_breach_bot_back", "label": "Miedz Dziura Dol (Tlo)", "group": "USZKODZONE",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes_damaged", "defaultW": 336, "defaultH": 105,
    "frames": {
      "0": { "sx": 4, "sy": 1502, "sw": 420, "sh": 132 },
      "0_fx": { "sx": 428, "sy": 1502, "sw": 420, "sh": 132 },
      "90": { "sx": 681, "sy": 428, "sw": 132, "sh": 420 },
      "90_fx": { "sx": 817, "sy": 428, "sw": 132, "sh": 420 },
      "180": { "sx": 852, "sy": 1502, "sw": 420, "sh": 132 },
      "180_fx": { "sx": 1276, "sy": 1502, "sw": 420, "sh": 132 },
      "270": { "sx": 953, "sy": 428, "sw": 132, "sh": 420 },
      "270_fx": { "sx": 1089, "sy": 428, "sw": 132, "sh": 420 }
    }
  },
  "st_rupture_end": {
    "id": "st_rupture_end", "label": "Stal Peknieta", "group": "USZKODZONE",
    "defaultLayer": "plan2", "atlas": "kitbash_pipes_damaged", "defaultW": 336, "defaultH": 96,
    "frames": {
      "0": { "sx": 4, "sy": 1638, "sw": 420, "sh": 120 },
      "0_fx": { "sx": 428, "sy": 1638, "sw": 420, "sh": 120 },
      "90": { "sx": 1225, "sy": 428, "sw": 120, "sh": 420 },
      "90_fx": { "sx": 1349, "sy": 428, "sw": 120, "sh": 420 },
      "180": { "sx": 852, "sy": 1638, "sw": 420, "sh": 120 },
      "180_fx": { "sx": 1276, "sy": 1638, "sw": 420, "sh": 120 },
      "270": { "sx": 1473, "sy": 428, "sw": 120, "sh": 420 },
      "270_fx": { "sx": 1597, "sy": 428, "sw": 120, "sh": 420 }
    }
  },
  "cu_weld_ring": {
    "id": "cu_weld_ring", "label": "Spaw Miedz", "group": "ZLACZA",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes_fittings", "defaultW": 26, "defaultH": 106,
    "frames": {
      "0": { "sx": 128, "sy": 176, "sw": 34, "sh": 138 },
      "0_fx": { "sx": 166, "sy": 176, "sw": 34, "sh": 138 },
      "90": { "sx": 348, "sy": 400, "sw": 138, "sh": 34 },
      "90_fx": { "sx": 490, "sy": 400, "sw": 138, "sh": 34 },
      "180": { "sx": 204, "sy": 176, "sw": 34, "sh": 138 },
      "180_fx": { "sx": 242, "sy": 176, "sw": 34, "sh": 138 },
      "270": { "sx": 632, "sy": 400, "sw": 138, "sh": 34 },
      "270_fx": { "sx": 774, "sy": 400, "sw": 138, "sh": 34 }
    }
  },
  "cu_collar_riveted": {
    "id": "cu_collar_riveted", "label": "Mufa Miedz", "group": "ZLACZA",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes_fittings", "defaultW": 92, "defaultH": 110,
    "frames": {
      "0": { "sx": 1124, "sy": 4, "sw": 120, "sh": 143 },
      "0_fx": { "sx": 1248, "sy": 4, "sw": 120, "sh": 143 },
      "90": { "sx": 432, "sy": 176, "sw": 143, "sh": 120 },
      "90_fx": { "sx": 579, "sy": 176, "sw": 143, "sh": 120 },
      "180": { "sx": 1372, "sy": 4, "sw": 120, "sh": 143 },
      "180_fx": { "sx": 1496, "sy": 4, "sw": 120, "sh": 143 },
      "270": { "sx": 726, "sy": 176, "sw": 143, "sh": 120 },
      "270_fx": { "sx": 873, "sy": 176, "sw": 143, "sh": 120 }
    }
  },
  "cu_band_clamp": {
    "id": "cu_band_clamp", "label": "Opaska Miedz", "group": "ZLACZA",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes_fittings", "defaultW": 45, "defaultH": 129,
    "frames": {
      "0": { "sx": 4, "sy": 4, "sw": 59, "sh": 168 },
      "0_fx": { "sx": 67, "sy": 4, "sw": 59, "sh": 168 },
      "90": { "sx": 934, "sy": 323, "sw": 168, "sh": 59 },
      "90_fx": { "sx": 1106, "sy": 323, "sw": 168, "sh": 59 },
      "180": { "sx": 130, "sy": 4, "sw": 59, "sh": 168 },
      "180_fx": { "sx": 193, "sy": 4, "sw": 59, "sh": 168 },
      "270": { "sx": 1278, "sy": 323, "sw": 168, "sh": 59 },
      "270_fx": { "sx": 1450, "sy": 323, "sw": 168, "sh": 59 }
    }
  },
  "cu_end_cap": {
    "id": "cu_end_cap", "label": "Zaslepka Miedz", "group": "ZLACZA",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes_fittings", "defaultW": 56, "defaultH": 116,
    "frames": {
      "0": { "sx": 508, "sy": 4, "sw": 73, "sh": 151 },
      "0_fx": { "sx": 585, "sy": 4, "sw": 73, "sh": 151 },
      "90": { "sx": 1608, "sy": 176, "sw": 151, "sh": 73 },
      "90_fx": { "sx": 1763, "sy": 176, "sw": 151, "sh": 73 },
      "180": { "sx": 662, "sy": 4, "sw": 73, "sh": 151 },
      "180_fx": { "sx": 739, "sy": 4, "sw": 73, "sh": 151 },
      "270": { "sx": 4, "sy": 323, "sw": 151, "sh": 73 },
      "270_fx": { "sx": 159, "sy": 323, "sw": 151, "sh": 73 }
    }
  },
  "st_weld_ring": {
    "id": "st_weld_ring", "label": "Spaw Stal", "group": "ZLACZA",
    "defaultLayer": "plan2", "atlas": "kitbash_pipes_fittings", "defaultW": 26, "defaultH": 106,
    "frames": {
      "0": { "sx": 280, "sy": 176, "sw": 34, "sh": 138 },
      "0_fx": { "sx": 318, "sy": 176, "sw": 34, "sh": 138 },
      "90": { "sx": 916, "sy": 400, "sw": 138, "sh": 34 },
      "90_fx": { "sx": 1058, "sy": 400, "sw": 138, "sh": 34 },
      "180": { "sx": 356, "sy": 176, "sw": 34, "sh": 138 },
      "180_fx": { "sx": 394, "sy": 176, "sw": 34, "sh": 138 },
      "270": { "sx": 1200, "sy": 400, "sw": 138, "sh": 34 },
      "270_fx": { "sx": 1342, "sy": 400, "sw": 138, "sh": 34 }
    }
  },
  "st_collar_riveted": {
    "id": "st_collar_riveted", "label": "Mufa Stal", "group": "ZLACZA",
    "defaultLayer": "plan2", "atlas": "kitbash_pipes_fittings", "defaultW": 92, "defaultH": 110,
    "frames": {
      "0": { "sx": 1620, "sy": 4, "sw": 120, "sh": 143 },
      "0_fx": { "sx": 1744, "sy": 4, "sw": 120, "sh": 143 },
      "90": { "sx": 1020, "sy": 176, "sw": 143, "sh": 120 },
      "90_fx": { "sx": 1167, "sy": 176, "sw": 143, "sh": 120 },
      "180": { "sx": 1868, "sy": 4, "sw": 120, "sh": 143 },
      "180_fx": { "sx": 4, "sy": 176, "sw": 120, "sh": 143 },
      "270": { "sx": 1314, "sy": 176, "sw": 143, "sh": 120 },
      "270_fx": { "sx": 1461, "sy": 176, "sw": 143, "sh": 120 }
    }
  },
  "st_band_clamp": {
    "id": "st_band_clamp", "label": "Opaska Stal", "group": "ZLACZA",
    "defaultLayer": "plan2", "atlas": "kitbash_pipes_fittings", "defaultW": 45, "defaultH": 129,
    "frames": {
      "0": { "sx": 256, "sy": 4, "sw": 59, "sh": 168 },
      "0_fx": { "sx": 319, "sy": 4, "sw": 59, "sh": 168 },
      "90": { "sx": 1622, "sy": 323, "sw": 168, "sh": 59 },
      "90_fx": { "sx": 1794, "sy": 323, "sw": 168, "sh": 59 },
      "180": { "sx": 382, "sy": 4, "sw": 59, "sh": 168 },
      "180_fx": { "sx": 445, "sy": 4, "sw": 59, "sh": 168 },
      "270": { "sx": 4, "sy": 400, "sw": 168, "sh": 59 },
      "270_fx": { "sx": 176, "sy": 400, "sw": 168, "sh": 59 }
    }
  },
  "st_end_cap": {
    "id": "st_end_cap", "label": "Zaslepka Stal", "group": "ZLACZA",
    "defaultLayer": "plan2", "atlas": "kitbash_pipes_fittings", "defaultW": 56, "defaultH": 116,
    "frames": {
      "0": { "sx": 816, "sy": 4, "sw": 73, "sh": 151 },
      "0_fx": { "sx": 893, "sy": 4, "sw": 73, "sh": 151 },
      "90": { "sx": 314, "sy": 323, "sw": 151, "sh": 73 },
      "90_fx": { "sx": 469, "sy": 323, "sw": 151, "sh": 73 },
      "180": { "sx": 970, "sy": 4, "sw": 73, "sh": 151 },
      "180_fx": { "sx": 1047, "sy": 4, "sw": 73, "sh": 151 },
      "270": { "sx": 624, "sy": 323, "sw": 151, "sh": 73 },
      "270_fx": { "sx": 779, "sy": 323, "sw": 151, "sh": 73 }
    }
  },
  "breach_top_2": {
    "id": "breach_top_2", "label": "Wyrwa Gora 2", "group": "USZKODZONE", "defaultLayer": "foreground",
    "atlas": "kitbash_breaches_top", "defaultW": 314, "defaultH": 111, "backSprite": "breach_top_2_back", "breachHoleNorm": { "x": 0.2401, "y": 0.0, "w": 0.4993, "h": 0.5975 },
    "frames": {
      "0": { "sx": 4, "sy": 540, "sw": 340, "sh": 120 }, "0_fx": { "sx": 348, "sy": 540, "sw": 340, "sh": 120 }, "90": { "sx": 4, "sy": 664, "sw": 120, "sh": 340 }, "90_fx": { "sx": 128, "sy": 664, "sw": 120, "sh": 340 },
      "180": { "sx": 252, "sy": 664, "sw": 340, "sh": 120 }, "180_fx": { "sx": 596, "sy": 692, "sw": 340, "sh": 120 }, "270": { "sx": 940, "sy": 692, "sw": 120, "sh": 340 }, "270_fx": { "sx": 1064, "sy": 692, "sw": 120, "sh": 340 }
    }
  },
  "breach_top_2_back": {
    "id": "breach_top_2_back", "label": "Wyrwa Gora 2 (Tlo)", "group": "USZKODZONE", "defaultLayer": "foreground",
    "atlas": "kitbash_breaches_top", "defaultW": 314, "defaultH": 111,
    "frames": {
      "0": { "sx": 252, "sy": 788, "sw": 340, "sh": 120 }, "0_fx": { "sx": 596, "sy": 816, "sw": 340, "sh": 120 }, "90": { "sx": 252, "sy": 912, "sw": 120, "sh": 340 }, "90_fx": { "sx": 376, "sy": 912, "sw": 120, "sh": 340 },
      "180": { "sx": 500, "sy": 940, "sw": 340, "sh": 120 }, "180_fx": { "sx": 844, "sy": 1036, "sw": 340, "sh": 120 }, "270": { "sx": 4, "sy": 1008, "sw": 120, "sh": 340 }, "270_fx": { "sx": 128, "sy": 1008, "sw": 120, "sh": 340 }
    }
  },
  "breach_top_3": {
    "id": "breach_top_3", "label": "Wyrwa Gora 3", "group": "USZKODZONE", "defaultLayer": "foreground",
    "atlas": "kitbash_breaches_top", "defaultW": 314, "defaultH": 120, "backSprite": "breach_top_3_back", "breachHoleNorm": { "x": 0.4536, "y": 0.0, "w": 0.4035, "h": 0.6 },
    "frames": {
      "0": { "sx": 4, "sy": 4, "sw": 340, "sh": 130 }, "0_fx": { "sx": 348, "sy": 4, "sw": 340, "sh": 130 }, "90": { "sx": 692, "sy": 4, "sw": 130, "sh": 340 }, "90_fx": { "sx": 826, "sy": 4, "sw": 130, "sh": 340 },
      "180": { "sx": 4, "sy": 138, "sw": 340, "sh": 130 }, "180_fx": { "sx": 348, "sy": 138, "sw": 340, "sh": 130 }, "270": { "sx": 960, "sy": 4, "sw": 130, "sh": 340 }, "270_fx": { "sx": 1094, "sy": 4, "sw": 130, "sh": 340 }
    }
  },
  "breach_top_3_back": {
    "id": "breach_top_3_back", "label": "Wyrwa Gora 3 (Tlo)", "group": "USZKODZONE", "defaultLayer": "foreground",
    "atlas": "kitbash_breaches_top", "defaultW": 314, "defaultH": 120,
    "frames": {
      "0": { "sx": 4, "sy": 272, "sw": 340, "sh": 130 }, "0_fx": { "sx": 348, "sy": 272, "sw": 340, "sh": 130 }, "90": { "sx": 692, "sy": 348, "sw": 130, "sh": 340 }, "90_fx": { "sx": 826, "sy": 348, "sw": 130, "sh": 340 },
      "180": { "sx": 4, "sy": 406, "sw": 340, "sh": 130 }, "180_fx": { "sx": 348, "sy": 406, "sw": 340, "sh": 130 }, "270": { "sx": 960, "sy": 348, "sw": 130, "sh": 340 }, "270_fx": { "sx": 1094, "sy": 348, "sw": 130, "sh": 340 }
    }
  },
  "breach_top_4": {
    "id": "breach_top_4", "label": "Wyrwa Gora 4", "group": "USZKODZONE", "defaultLayer": "foreground",
    "atlas": "kitbash_breaches_top", "defaultW": 312, "defaultH": 108, "backSprite": "breach_top_4_back", "breachHoleNorm": { "x": 0.1403, "y": 0.0, "w": 0.7164, "h": 0.6795 },
    "frames": {
      "0": { "sx": 500, "sy": 1064, "sw": 338, "sh": 117 }, "0_fx": { "sx": 842, "sy": 1160, "sw": 338, "sh": 117 }, "90": { "sx": 500, "sy": 1185, "sw": 117, "sh": 338 }, "90_fx": { "sx": 621, "sy": 1185, "sw": 117, "sh": 338 },
      "180": { "sx": 4, "sy": 1352, "sw": 338, "sh": 117 }, "180_fx": { "sx": 4, "sy": 1473, "sw": 338, "sh": 117 }, "270": { "sx": 346, "sy": 1256, "sw": 117, "sh": 338 }, "270_fx": { "sx": 4, "sy": 1598, "sw": 117, "sh": 338 }
    }
  },
  "breach_top_4_back": {
    "id": "breach_top_4_back", "label": "Wyrwa Gora 4 (Tlo)", "group": "USZKODZONE", "defaultLayer": "foreground",
    "atlas": "kitbash_breaches_top", "defaultW": 312, "defaultH": 108,
    "frames": {
      "0": { "sx": 742, "sy": 1281, "sw": 338, "sh": 117 }, "0_fx": { "sx": 742, "sy": 1402, "sw": 338, "sh": 117 }, "90": { "sx": 1084, "sy": 1281, "sw": 117, "sh": 338 }, "90_fx": { "sx": 125, "sy": 1623, "sw": 117, "sh": 338 },
      "180": { "sx": 742, "sy": 1523, "sw": 338, "sh": 117 }, "180_fx": { "sx": 246, "sy": 1598, "sw": 338, "sh": 117 }, "270": { "sx": 588, "sy": 1527, "sw": 117, "sh": 338 }, "270_fx": { "sx": 709, "sy": 1644, "sw": 117, "sh": 338 }
    }
  },
  "breach_bot_2": {
    "id": "breach_bot_2", "label": "Wyrwa Dol 2", "group": "USZKODZONE", "defaultLayer": "foreground",
    "atlas": "kitbash_breaches_bot", "defaultW": 347, "defaultH": 137, "backSprite": "breach_bot_2_back", "breachHoleNorm": { "x": 0.237, "y": 0.3041, "w": 0.5459, "h": 0.6959 },
    "frames": {
      "0": { "sx": 4, "sy": 4, "sw": 376, "sh": 148 }, "0_fx": { "sx": 384, "sy": 4, "sw": 376, "sh": 148 }, "90": { "sx": 764, "sy": 4, "sw": 148, "sh": 376 }, "90_fx": { "sx": 4, "sy": 156, "sw": 148, "sh": 376 },
      "180": { "sx": 156, "sy": 156, "sw": 376, "sh": 148 }, "180_fx": { "sx": 156, "sy": 308, "sw": 376, "sh": 148 }, "270": { "sx": 536, "sy": 156, "sw": 148, "sh": 376 }, "270_fx": { "sx": 156, "sy": 460, "sw": 148, "sh": 376 }
    }
  },
  "breach_bot_2_back": {
    "id": "breach_bot_2_back", "label": "Wyrwa Dol 2 (Tlo)", "group": "USZKODZONE", "defaultLayer": "foreground",
    "atlas": "kitbash_breaches_bot", "defaultW": 347, "defaultH": 137,
    "frames": {
      "0": { "sx": 916, "sy": 4, "sw": 376, "sh": 148 }, "0_fx": { "sx": 1296, "sy": 4, "sw": 376, "sh": 148 }, "90": { "sx": 4, "sy": 536, "sw": 148, "sh": 376 }, "90_fx": { "sx": 308, "sy": 460, "sw": 148, "sh": 376 },
      "180": { "sx": 916, "sy": 156, "sw": 376, "sh": 148 }, "180_fx": { "sx": 1296, "sy": 156, "sw": 376, "sh": 148 }, "270": { "sx": 916, "sy": 308, "sw": 148, "sh": 376 }, "270_fx": { "sx": 688, "sy": 384, "sw": 148, "sh": 376 }
    }
  },
  "breach_bot_3": {
    "id": "breach_bot_3", "label": "Wyrwa Dol 3", "group": "USZKODZONE", "defaultLayer": "foreground",
    "atlas": "kitbash_breaches_bot", "defaultW": 345, "defaultH": 138, "backSprite": "breach_bot_3_back", "breachHoleNorm": { "x": 0.4326, "y": 0.3233, "w": 0.4312, "h": 0.6767 },
    "frames": {
      "0": { "sx": 466, "sy": 1074, "sw": 374, "sh": 150 }, "0_fx": { "sx": 993, "sy": 773, "sw": 374, "sh": 150 }, "90": { "sx": 382, "sy": 1447, "sw": 150, "sh": 374 }, "90_fx": { "sx": 536, "sy": 1447, "sw": 150, "sh": 374 },
      "180": { "sx": 537, "sy": 1228, "sw": 374, "sh": 150 }, "180_fx": { "sx": 844, "sy": 1064, "sw": 374, "sh": 150 }, "270": { "sx": 1222, "sy": 927, "sw": 150, "sh": 374 }, "270_fx": { "sx": 915, "sy": 1218, "sw": 150, "sh": 374 }
    }
  },
  "breach_bot_3_back": {
    "id": "breach_bot_3_back", "label": "Wyrwa Dol 3 (Tlo)", "group": "USZKODZONE", "defaultLayer": "foreground",
    "atlas": "kitbash_breaches_bot", "defaultW": 345, "defaultH": 138,
    "frames": {
      "0": { "sx": 1376, "sy": 1064, "sw": 374, "sh": 150 }, "0_fx": { "sx": 1376, "sy": 1218, "sw": 374, "sh": 150 }, "90": { "sx": 690, "sy": 1596, "sw": 150, "sh": 374 }, "90_fx": { "sx": 844, "sy": 1596, "sw": 150, "sh": 374 },
      "180": { "sx": 998, "sy": 1596, "sw": 374, "sh": 150 }, "180_fx": { "sx": 1376, "sy": 1372, "sw": 374, "sh": 150 }, "270": { "sx": 1376, "sy": 1526, "sw": 150, "sh": 374 }, "270_fx": { "sx": 1530, "sy": 1526, "sw": 150, "sh": 374 }
    }
  },
  "breach_bot_4": {
    "id": "breach_bot_4", "label": "Wyrwa Dol 4", "group": "USZKODZONE", "defaultLayer": "foreground",
    "atlas": "kitbash_breaches_bot", "defaultW": 345, "defaultH": 139, "backSprite": "breach_bot_4_back", "breachHoleNorm": { "x": 0.2383, "y": 0.255, "w": 0.5636, "h": 0.745 },
    "frames": {
      "0": { "sx": 1068, "sy": 308, "sw": 374, "sh": 151 }, "0_fx": { "sx": 1068, "sy": 463, "sw": 374, "sh": 151 }, "90": { "sx": 460, "sy": 536, "sw": 151, "sh": 374 }, "90_fx": { "sx": 156, "sy": 840, "sw": 151, "sh": 374 },
      "180": { "sx": 1068, "sy": 618, "sw": 374, "sh": 151 }, "180_fx": { "sx": 615, "sy": 764, "sw": 374, "sh": 151 }, "270": { "sx": 311, "sy": 914, "sw": 151, "sh": 374 }, "270_fx": { "sx": 4, "sy": 1218, "sw": 151, "sh": 374 }
    }
  },
  "breach_bot_4_back": {
    "id": "breach_bot_4_back", "label": "Wyrwa Dol 4 (Tlo)", "group": "USZKODZONE", "defaultLayer": "foreground",
    "atlas": "kitbash_breaches_bot", "defaultW": 345, "defaultH": 139,
    "frames": {
      "0": { "sx": 4, "sy": 1596, "sw": 374, "sh": 151 }, "0_fx": { "sx": 4, "sy": 1751, "sw": 374, "sh": 151 }, "90": { "sx": 1446, "sy": 308, "sw": 151, "sh": 374 }, "90_fx": { "sx": 1601, "sy": 308, "sw": 151, "sh": 374 },
      "180": { "sx": 159, "sy": 1292, "sw": 374, "sh": 151 }, "180_fx": { "sx": 466, "sy": 919, "sw": 374, "sh": 151 }, "270": { "sx": 1446, "sy": 686, "sw": 151, "sh": 374 }, "270_fx": { "sx": 1601, "sy": 686, "sw": 151, "sh": 374 }
    }
  },
  "breach_win_1": {
    "id": "breach_win_1", "label": "Okno Boczne 1", "group": "OKNA", "defaultLayer": "foreground",
    "atlas": "kitbash_breaches_win", "defaultW": 365, "defaultH": 136, "backSprite": "breach_win_1_back", "breachHoleNorm": { "x": 0.2329, "y": 0.1871, "w": 0.5304, "h": 0.568 },
    "frames": {
      "0": { "sx": 4, "sy": 4, "sw": 395, "sh": 147 }, "0_fx": { "sx": 403, "sy": 4, "sw": 395, "sh": 147 }, "90": { "sx": 802, "sy": 4, "sw": 147, "sh": 395 }, "90_fx": { "sx": 953, "sy": 4, "sw": 147, "sh": 395 },
      "180": { "sx": 1104, "sy": 4, "sw": 395, "sh": 147 }, "180_fx": { "sx": 1104, "sy": 155, "sw": 395, "sh": 147 }, "270": { "sx": 1104, "sy": 306, "sw": 147, "sh": 395 }, "270_fx": { "sx": 1255, "sy": 306, "sw": 147, "sh": 395 }
    }
  },
  "breach_win_1_back": {
    "id": "breach_win_1_back", "label": "Okno Boczne 1 (Tlo)", "group": "OKNA", "defaultLayer": "foreground",
    "atlas": "kitbash_breaches_win", "defaultW": 365, "defaultH": 136,
    "frames": {
      "0": { "sx": 4, "sy": 155, "sw": 395, "sh": 147 }, "0_fx": { "sx": 403, "sy": 155, "sw": 395, "sh": 147 }, "90": { "sx": 4, "sy": 306, "sw": 147, "sh": 395 }, "90_fx": { "sx": 155, "sy": 306, "sw": 147, "sh": 395 },
      "180": { "sx": 306, "sy": 306, "sw": 395, "sh": 147 }, "180_fx": { "sx": 705, "sy": 403, "sw": 395, "sh": 147 }, "270": { "sx": 306, "sy": 457, "sw": 147, "sh": 395 }, "270_fx": { "sx": 457, "sy": 457, "sw": 147, "sh": 395 }
    }
  },
  "breach_win_2": {
    "id": "breach_win_2", "label": "Okno Boczne 2", "group": "OKNA", "defaultLayer": "foreground",
    "atlas": "kitbash_breaches_win", "defaultW": 364, "defaultH": 128, "backSprite": "breach_win_2_back", "breachHoleNorm": { "x": 0.4023, "y": 0.1691, "w": 0.3008, "h": 0.5899 },
    "frames": {
      "0": { "sx": 256, "sy": 1184, "sw": 394, "sh": 139 }, "0_fx": { "sx": 256, "sy": 1327, "sw": 394, "sh": 139 }, "90": { "sx": 4, "sy": 1503, "sw": 139, "sh": 394 }, "90_fx": { "sx": 147, "sy": 1503, "sw": 139, "sh": 394 },
      "180": { "sx": 4, "sy": 1901, "sw": 394, "sh": 139 }, "180_fx": { "sx": 907, "sy": 1083, "sw": 394, "sh": 139 }, "270": { "sx": 290, "sy": 1470, "sw": 139, "sh": 394 }, "270_fx": { "sx": 1305, "sy": 1104, "sw": 139, "sh": 394 }
    }
  },
  "breach_win_2_back": {
    "id": "breach_win_2_back", "label": "Okno Boczne 2 (Tlo)", "group": "OKNA", "defaultLayer": "foreground",
    "atlas": "kitbash_breaches_win", "defaultW": 364, "defaultH": 128,
    "frames": {
      "0": { "sx": 907, "sy": 1226, "sw": 394, "sh": 139 }, "0_fx": { "sx": 402, "sy": 1868, "sw": 394, "sh": 139 }, "90": { "sx": 433, "sy": 1470, "sw": 139, "sh": 394 }, "90_fx": { "sx": 576, "sy": 1470, "sw": 139, "sh": 394 },
      "180": { "sx": 800, "sy": 1369, "sw": 394, "sh": 139 }, "180_fx": { "sx": 719, "sy": 1512, "sw": 394, "sh": 139 }, "270": { "sx": 1117, "sy": 1512, "sw": 139, "sh": 394 }, "270_fx": { "sx": 1260, "sy": 1502, "sw": 139, "sh": 394 }
    }
  },
  "breach_win_3": {
    "id": "breach_win_3", "label": "Okno Boczne 3", "group": "OKNA", "defaultLayer": "foreground",
    "atlas": "kitbash_breaches_win", "defaultW": 365, "defaultH": 113, "backSprite": "breach_win_3_back", "breachHoleNorm": { "x": 0.2506, "y": 0.1029, "w": 0.5101, "h": 0.7407 },
    "frames": {
      "0": { "sx": 608, "sy": 554, "sw": 395, "sh": 122 }, "0_fx": { "sx": 608, "sy": 680, "sw": 395, "sh": 122 }, "90": { "sx": 1406, "sy": 306, "sw": 122, "sh": 395 }, "90_fx": { "sx": 4, "sy": 705, "sw": 122, "sh": 395 },
      "180": { "sx": 1007, "sy": 705, "sw": 395, "sh": 122 }, "180_fx": { "sx": 608, "sy": 806, "sw": 395, "sh": 122 }, "270": { "sx": 1406, "sy": 705, "sw": 122, "sh": 395 }, "270_fx": { "sx": 130, "sy": 705, "sw": 122, "sh": 395 }
    }
  },
  "breach_win_3_back": {
    "id": "breach_win_3_back", "label": "Okno Boczne 3 (Tlo)", "group": "OKNA", "defaultLayer": "foreground",
    "atlas": "kitbash_breaches_win", "defaultW": 365, "defaultH": 113,
    "frames": {
      "0": { "sx": 1007, "sy": 831, "sw": 395, "sh": 122 }, "0_fx": { "sx": 256, "sy": 932, "sw": 395, "sh": 122 }, "90": { "sx": 655, "sy": 932, "sw": 122, "sh": 395 }, "90_fx": { "sx": 781, "sy": 932, "sw": 122, "sh": 395 },
      "180": { "sx": 256, "sy": 1058, "sw": 395, "sh": 122 }, "180_fx": { "sx": 907, "sy": 957, "sw": 395, "sh": 122 }, "270": { "sx": 4, "sy": 1104, "sw": 122, "sh": 395 }, "270_fx": { "sx": 130, "sy": 1104, "sw": 122, "sh": 395 }
    }
  },
  "endcap_flange": {
    "id": "endcap_flange", "label": "Koncowka Kolnierz", "group": "KONCOWKI", "defaultLayer": "plan1",
    "atlas": "kitbash_endcaps", "defaultW": 131, "defaultH": 127, "backSprite": "endcap_flange_back", "breachHoleNorm": { "x": 0.8662, "y": 0.0, "w": 0.1338, "h": 1.0 },
    "frames": {
      "0": { "sx": 694, "sy": 589, "sw": 142, "sh": 138 }, "0_fx": { "sx": 840, "sy": 589, "sw": 142, "sh": 138 }, "90": { "sx": 860, "sy": 151, "sw": 138, "sh": 142 }, "90_fx": { "sx": 1002, "sy": 151, "sw": 138, "sh": 142 },
      "180": { "sx": 986, "sy": 589, "sw": 142, "sh": 138 }, "180_fx": { "sx": 1132, "sy": 589, "sw": 142, "sh": 138 }, "270": { "sx": 576, "sy": 151, "sw": 138, "sh": 142 }, "270_fx": { "sx": 718, "sy": 151, "sw": 138, "sh": 142 }
    }
  },
  "endcap_flange_back": {
    "id": "endcap_flange_back", "label": "Koncowka Kolnierz (Tlo)", "group": "KONCOWKI", "defaultLayer": "plan1",
    "atlas": "kitbash_endcaps", "defaultW": 131, "defaultH": 127,
    "frames": {
      "0": { "sx": 1278, "sy": 589, "sw": 142, "sh": 138 }, "0_fx": { "sx": 4, "sy": 732, "sw": 142, "sh": 138 }, "90": { "sx": 4, "sy": 297, "sw": 138, "sh": 142 }, "90_fx": { "sx": 146, "sy": 297, "sw": 138, "sh": 142 },
      "180": { "sx": 150, "sy": 732, "sw": 142, "sh": 138 }, "180_fx": { "sx": 296, "sy": 732, "sw": 142, "sh": 138 }, "270": { "sx": 1144, "sy": 151, "sw": 138, "sh": 142 }, "270_fx": { "sx": 1286, "sy": 151, "sw": 138, "sh": 142 }
    }
  },
  "endcap_blind": {
    "id": "endcap_blind", "label": "Koncowka Zaslepka", "group": "KONCOWKI", "defaultLayer": "plan1",
    "atlas": "kitbash_endcaps", "defaultW": 131, "defaultH": 125,
    "frames": {
      "0": { "sx": 442, "sy": 732, "sw": 142, "sh": 135 }, "0_fx": { "sx": 588, "sy": 732, "sw": 142, "sh": 135 }, "90": { "sx": 566, "sy": 297, "sw": 135, "sh": 142 }, "90_fx": { "sx": 705, "sy": 297, "sw": 135, "sh": 142 },
      "180": { "sx": 734, "sy": 732, "sw": 142, "sh": 135 }, "180_fx": { "sx": 880, "sy": 732, "sw": 142, "sh": 135 }, "270": { "sx": 288, "sy": 297, "sw": 135, "sh": 142 }, "270_fx": { "sx": 427, "sy": 297, "sw": 135, "sh": 142 }
    }
  },
  "endcap_grille": {
    "id": "endcap_grille", "label": "Koncowka Kratka", "group": "KONCOWKI", "defaultLayer": "plan1",
    "atlas": "kitbash_endcaps", "defaultW": 131, "defaultH": 128, "backSprite": "endcap_grille_back", "breachHoleNorm": { "x": 0.8028, "y": 0.1295, "w": 0.1549, "h": 0.741 },
    "frames": {
      "0": { "sx": 370, "sy": 443, "sw": 142, "sh": 139 }, "0_fx": { "sx": 516, "sy": 443, "sw": 142, "sh": 139 }, "90": { "sx": 1234, "sy": 4, "sw": 139, "sh": 142 }, "90_fx": { "sx": 1377, "sy": 4, "sw": 139, "sh": 142 },
      "180": { "sx": 662, "sy": 443, "sw": 142, "sh": 139 }, "180_fx": { "sx": 808, "sy": 443, "sw": 142, "sh": 139 }, "270": { "sx": 948, "sy": 4, "sw": 139, "sh": 142 }, "270_fx": { "sx": 1091, "sy": 4, "sw": 139, "sh": 142 }
    }
  },
  "endcap_grille_back": {
    "id": "endcap_grille_back", "label": "Koncowka Kratka (Tlo)", "group": "KONCOWKI", "defaultLayer": "plan1",
    "atlas": "kitbash_endcaps", "defaultW": 131, "defaultH": 128,
    "frames": {
      "0": { "sx": 954, "sy": 443, "sw": 142, "sh": 139 }, "0_fx": { "sx": 1100, "sy": 443, "sw": 142, "sh": 139 }, "90": { "sx": 290, "sy": 151, "sw": 139, "sh": 142 }, "90_fx": { "sx": 433, "sy": 151, "sw": 139, "sh": 142 },
      "180": { "sx": 1246, "sy": 443, "sw": 142, "sh": 139 }, "180_fx": { "sx": 4, "sy": 589, "sw": 142, "sh": 139 }, "270": { "sx": 4, "sy": 151, "sw": 139, "sh": 142 }, "270_fx": { "sx": 147, "sy": 151, "sw": 139, "sh": 142 }
    }
  },
  "endcap_torn_1": {
    "id": "endcap_torn_1", "label": "Koncowka Poszarpana", "group": "KONCOWKI", "defaultLayer": "plan1",
    "atlas": "kitbash_endcaps", "defaultW": 131, "defaultH": 109, "backSprite": "endcap_torn_1_back", "breachHoleNorm": { "x": 0.662, "y": 0.0, "w": 0.338, "h": 1.0 },
    "frames": {
      "0": { "sx": 1026, "sy": 732, "sw": 142, "sh": 118 }, "0_fx": { "sx": 1172, "sy": 732, "sw": 142, "sh": 118 }, "90": { "sx": 1088, "sy": 297, "sw": 118, "sh": 142 }, "90_fx": { "sx": 1210, "sy": 297, "sw": 118, "sh": 142 },
      "180": { "sx": 1318, "sy": 732, "sw": 142, "sh": 118 }, "180_fx": { "sx": 4, "sy": 874, "sw": 142, "sh": 118 }, "270": { "sx": 844, "sy": 297, "sw": 118, "sh": 142 }, "270_fx": { "sx": 966, "sy": 297, "sw": 118, "sh": 142 }
    }
  },
  "endcap_torn_1_back": {
    "id": "endcap_torn_1_back", "label": "Koncowka Poszarpana (Tlo)", "group": "KONCOWKI", "defaultLayer": "plan1",
    "atlas": "kitbash_endcaps", "defaultW": 131, "defaultH": 109,
    "frames": {
      "0": { "sx": 150, "sy": 874, "sw": 142, "sh": 118 }, "0_fx": { "sx": 296, "sy": 874, "sw": 142, "sh": 118 }, "90": { "sx": 126, "sy": 443, "sw": 118, "sh": 142 }, "90_fx": { "sx": 248, "sy": 443, "sw": 118, "sh": 142 },
      "180": { "sx": 442, "sy": 874, "sw": 142, "sh": 118 }, "180_fx": { "sx": 588, "sy": 874, "sw": 142, "sh": 118 }, "270": { "sx": 1332, "sy": 297, "sw": 118, "sh": 142 }, "270_fx": { "sx": 4, "sy": 443, "sw": 118, "sh": 142 }
    }
  },
  "endcap_crushed": {
    "id": "endcap_crushed", "label": "Koncowka Wgnieciona", "group": "KONCOWKI", "defaultLayer": "plan1",
    "atlas": "kitbash_endcaps", "defaultW": 132, "defaultH": 105, "backSprite": "endcap_crushed_back", "breachHoleNorm": { "x": 0.7832, "y": 0.0, "w": 0.2168, "h": 1.0 },
    "frames": {
      "0": { "sx": 734, "sy": 874, "sw": 143, "sh": 114 }, "0_fx": { "sx": 881, "sy": 874, "sw": 143, "sh": 114 }, "90": { "sx": 240, "sy": 4, "sw": 114, "sh": 143 }, "90_fx": { "sx": 358, "sy": 4, "sw": 114, "sh": 143 },
      "180": { "sx": 1028, "sy": 874, "sw": 143, "sh": 114 }, "180_fx": { "sx": 1175, "sy": 874, "sw": 143, "sh": 114 }, "270": { "sx": 4, "sy": 4, "sw": 114, "sh": 143 }, "270_fx": { "sx": 122, "sy": 4, "sw": 114, "sh": 143 }
    }
  },
  "endcap_crushed_back": {
    "id": "endcap_crushed_back", "label": "Koncowka Wgnieciona (Tlo)", "group": "KONCOWKI", "defaultLayer": "plan1",
    "atlas": "kitbash_endcaps", "defaultW": 132, "defaultH": 105,
    "frames": {
      "0": { "sx": 1322, "sy": 874, "sw": 143, "sh": 114 }, "0_fx": { "sx": 4, "sy": 996, "sw": 143, "sh": 114 }, "90": { "sx": 712, "sy": 4, "sw": 114, "sh": 143 }, "90_fx": { "sx": 830, "sy": 4, "sw": 114, "sh": 143 },
      "180": { "sx": 151, "sy": 996, "sw": 143, "sh": 114 }, "180_fx": { "sx": 298, "sy": 996, "sw": 143, "sh": 114 }, "270": { "sx": 476, "sy": 4, "sw": 114, "sh": 143 }, "270_fx": { "sx": 594, "sy": 4, "sw": 114, "sh": 143 }
    }
  },
  "endcap_thin_torn": {
    "id": "endcap_thin_torn", "label": "Koncowka Cienka", "group": "KONCOWKI", "defaultLayer": "plan1",
    "atlas": "kitbash_endcaps", "defaultW": 128, "defaultH": 59, "backSprite": "endcap_thin_torn_back", "breachHoleNorm": { "x": 0.7626, "y": 0.0, "w": 0.2374, "h": 1.0 },
    "frames": {
      "0": { "sx": 445, "sy": 996, "sw": 139, "sh": 64 }, "0_fx": { "sx": 588, "sy": 996, "sw": 139, "sh": 64 }, "90": { "sx": 286, "sy": 589, "sw": 64, "sh": 139 }, "90_fx": { "sx": 354, "sy": 589, "sw": 64, "sh": 139 },
      "180": { "sx": 731, "sy": 996, "sw": 139, "sh": 64 }, "180_fx": { "sx": 874, "sy": 996, "sw": 139, "sh": 64 }, "270": { "sx": 150, "sy": 589, "sw": 64, "sh": 139 }, "270_fx": { "sx": 218, "sy": 589, "sw": 64, "sh": 139 }
    }
  },
  "endcap_thin_torn_back": {
    "id": "endcap_thin_torn_back", "label": "Koncowka Cienka (Tlo)", "group": "KONCOWKI", "defaultLayer": "plan1",
    "atlas": "kitbash_endcaps", "defaultW": 128, "defaultH": 59,
    "frames": {
      "0": { "sx": 1017, "sy": 996, "sw": 139, "sh": 64 }, "0_fx": { "sx": 1160, "sy": 996, "sw": 139, "sh": 64 }, "90": { "sx": 558, "sy": 589, "sw": 64, "sh": 139 }, "90_fx": { "sx": 626, "sy": 589, "sw": 64, "sh": 139 },
      "180": { "sx": 1303, "sy": 996, "sw": 139, "sh": 64 }, "180_fx": { "sx": 4, "sy": 1114, "sw": 139, "sh": 64 }, "270": { "sx": 422, "sy": 589, "sw": 64, "sh": 139 }, "270_fx": { "sx": 490, "sy": 589, "sw": 64, "sh": 139 }
    }
  },
  "decal_moss_top_1": {
    "id": "decal_moss_top_1", "label": "Mech Gora 1", "group": "DEKORACJE", "defaultLayer": "plan1",
    "atlas": "kitbash_decals_moss", "defaultW": 218, "defaultH": 48, "isDecal": true,
    "frames": {
      "0": { "sx": 637, "sy": 64, "sw": 236, "sh": 52 }, "0_fx": { "sx": 877, "sy": 64, "sw": 236, "sh": 52 }, "90": { "sx": 637, "sy": 120, "sw": 52, "sh": 236 }, "90_fx": { "sx": 577, "sy": 244, "sw": 52, "sh": 236 },
      "180": { "sx": 311, "sy": 324, "sw": 236, "sh": 52 }, "180_fx": { "sx": 64, "sy": 325, "sw": 236, "sh": 52 }, "270": { "sx": 304, "sy": 380, "sw": 52, "sh": 236 }, "270_fx": { "sx": 360, "sy": 380, "sw": 52, "sh": 236 }
    }
  },
  "decal_moss_top_2": {
    "id": "decal_moss_top_2", "label": "Mech Gora 2", "group": "DEKORACJE", "defaultLayer": "plan1",
    "atlas": "kitbash_decals_moss", "defaultW": 230, "defaultH": 58, "isDecal": true,
    "frames": {
      "0": { "sx": 4, "sy": 4, "sw": 249, "sh": 63 }, "0_fx": { "sx": 257, "sy": 4, "sw": 249, "sh": 63 }, "90": { "sx": 510, "sy": 4, "sw": 63, "sh": 249 }, "90_fx": { "sx": 4, "sy": 71, "sw": 63, "sh": 249 },
      "180": { "sx": 71, "sy": 71, "sw": 249, "sh": 63 }, "180_fx": { "sx": 71, "sy": 138, "sw": 249, "sh": 63 }, "270": { "sx": 324, "sy": 71, "sw": 63, "sh": 249 }, "270_fx": { "sx": 391, "sy": 71, "sw": 63, "sh": 249 }
    }
  },
  "decal_moss_top_3": {
    "id": "decal_moss_top_3", "label": "Mech Gora 3", "group": "DEKORACJE", "defaultLayer": "plan1",
    "atlas": "kitbash_decals_moss", "defaultW": 218, "defaultH": 52, "isDecal": true,
    "frames": {
      "0": { "sx": 71, "sy": 205, "sw": 236, "sh": 56 }, "0_fx": { "sx": 71, "sy": 265, "sw": 236, "sh": 56 }, "90": { "sx": 4, "sy": 324, "sw": 56, "sh": 236 }, "90_fx": { "sx": 577, "sy": 4, "sw": 56, "sh": 236 },
      "180": { "sx": 637, "sy": 4, "sw": 236, "sh": 56 }, "180_fx": { "sx": 877, "sy": 4, "sw": 236, "sh": 56 }, "270": { "sx": 1117, "sy": 4, "sw": 56, "sh": 236 }, "270_fx": { "sx": 1177, "sy": 4, "sw": 56, "sh": 236 }
    }
  },
  "decal_moss_hang_1": {
    "id": "decal_moss_hang_1", "label": "Pnacza Zwis 1", "group": "DEKORACJE", "defaultLayer": "plan1",
    "atlas": "kitbash_decals_moss", "defaultW": 199, "defaultH": 132, "isDecal": true,
    "frames": {
      "0": { "sx": 662, "sy": 939, "sw": 216, "sh": 143 }, "0_fx": { "sx": 882, "sy": 951, "sw": 216, "sh": 143 }, "90": { "sx": 1102, "sy": 951, "sw": 143, "sh": 216 }, "90_fx": { "sx": 474, "sy": 1063, "sw": 143, "sh": 216 },
      "180": { "sx": 239, "sy": 1138, "sw": 216, "sh": 143 }, "180_fx": { "sx": 4, "sy": 1251, "sw": 216, "sh": 143 }, "270": { "sx": 621, "sy": 1086, "sw": 143, "sh": 216 }, "270_fx": { "sx": 459, "sy": 1283, "sw": 143, "sh": 216 }
    }
  },
  "decal_moss_hang_2": {
    "id": "decal_moss_hang_2", "label": "Pnacza Zwis 2", "group": "DEKORACJE", "defaultLayer": "plan1",
    "atlas": "kitbash_decals_moss", "defaultW": 214, "defaultH": 137, "isDecal": true,
    "frames": {
      "0": { "sx": 64, "sy": 381, "sw": 232, "sh": 148 }, "0_fx": { "sx": 64, "sy": 533, "sw": 232, "sh": 148 }, "90": { "sx": 416, "sy": 380, "sw": 148, "sh": 232 }, "90_fx": { "sx": 693, "sy": 120, "sw": 148, "sh": 232 },
      "180": { "sx": 845, "sy": 120, "sw": 232, "sh": 148 }, "180_fx": { "sx": 845, "sy": 272, "sw": 232, "sh": 148 }, "270": { "sx": 693, "sy": 356, "sw": 148, "sh": 232 }, "270_fx": { "sx": 1081, "sy": 244, "sw": 148, "sh": 232 }
    }
  },
  "decal_moss_hang_3": {
    "id": "decal_moss_hang_3", "label": "Pnacza Zwis 3", "group": "DEKORACJE", "defaultLayer": "plan1",
    "atlas": "kitbash_decals_moss", "defaultW": 197, "defaultH": 135, "isDecal": true,
    "frames": {
      "0": { "sx": 768, "sy": 1228, "sw": 213, "sh": 146 }, "0_fx": { "sx": 606, "sy": 1378, "sw": 213, "sh": 146 }, "90": { "sx": 823, "sy": 1378, "sw": 146, "sh": 213 }, "90_fx": { "sx": 352, "sy": 1503, "sw": 146, "sh": 213 },
      "180": { "sx": 973, "sy": 1389, "sw": 213, "sh": 146 }, "180_fx": { "sx": 973, "sy": 1539, "sw": 213, "sh": 146 }, "270": { "sx": 4, "sy": 1720, "sw": 146, "sh": 213 }, "270_fx": { "sx": 154, "sy": 1658, "sw": 146, "sh": 213 }
    }
  },
  "decal_moss_flat_1": {
    "id": "decal_moss_flat_1", "label": "Zwis Prosty 1", "group": "DEKORACJE", "defaultLayer": "plan1",
    "atlas": "kitbash_decals_moss", "defaultW": 214, "defaultH": 126, "isDecal": true,
    "frames": {
      "0": { "sx": 845, "sy": 424, "sw": 232, "sh": 136 }, "0_fx": { "sx": 845, "sy": 564, "sw": 232, "sh": 136 }, "90": { "sx": 1081, "sy": 480, "sw": 136, "sh": 232 }, "90_fx": { "sx": 568, "sy": 592, "sw": 136, "sh": 232 },
      "180": { "sx": 300, "sy": 620, "sw": 232, "sh": 136 }, "180_fx": { "sx": 4, "sy": 685, "sw": 232, "sh": 136 }, "270": { "sx": 240, "sy": 760, "sw": 136, "sh": 232 }, "270_fx": { "sx": 380, "sy": 760, "sw": 136, "sh": 232 }
    }
  },
  "decal_moss_flat_2": {
    "id": "decal_moss_flat_2", "label": "Zwis Prosty 2", "group": "DEKORACJE", "defaultLayer": "plan1",
    "atlas": "kitbash_decals_moss", "defaultW": 213, "defaultH": 127, "isDecal": true,
    "frames": {
      "0": { "sx": 4, "sy": 825, "sw": 231, "sh": 138 }, "0_fx": { "sx": 4, "sy": 967, "sw": 231, "sh": 138 }, "90": { "sx": 708, "sy": 704, "sw": 138, "sh": 231 }, "90_fx": { "sx": 520, "sy": 828, "sw": 138, "sh": 231 },
      "180": { "sx": 239, "sy": 996, "sw": 231, "sh": 138 }, "180_fx": { "sx": 4, "sy": 1109, "sw": 231, "sh": 138 }, "270": { "sx": 850, "sy": 704, "sw": 138, "sh": 231 }, "270_fx": { "sx": 992, "sy": 716, "sw": 138, "sh": 231 }
    }
  },
  "decal_moss_patch_1": {
    "id": "decal_moss_patch_1", "label": "Lata Mchu 1", "group": "DEKORACJE", "defaultLayer": "plan1",
    "atlas": "kitbash_decals_moss", "defaultW": 188, "defaultH": 90, "isDecal": true,
    "frames": {
      "0": { "sx": 4, "sy": 1937, "sw": 204, "sh": 97 }, "0_fx": { "sx": 212, "sy": 1875, "sw": 204, "sh": 97 }, "90": { "sx": 502, "sy": 1503, "sw": 97, "sh": 204 }, "90_fx": { "sx": 420, "sy": 1720, "sw": 97, "sh": 204 },
      "180": { "sx": 603, "sy": 1528, "sw": 204, "sh": 97 }, "180_fx": { "sx": 420, "sy": 1928, "sw": 204, "sh": 97 }, "270": { "sx": 521, "sy": 1711, "sw": 97, "sh": 204 }, "270_fx": { "sx": 622, "sy": 1689, "sw": 97, "sh": 204 }
    }
  },
  "decal_moss_patch_2": {
    "id": "decal_moss_patch_2", "label": "Lata Mchu 2", "group": "DEKORACJE", "defaultLayer": "plan1",
    "atlas": "kitbash_decals_moss", "defaultW": 198, "defaultH": 116, "isDecal": true,
    "frames": {
      "0": { "sx": 224, "sy": 1285, "sw": 214, "sh": 126 }, "0_fx": { "sx": 4, "sy": 1398, "sw": 214, "sh": 126 }, "90": { "sx": 1134, "sy": 716, "sw": 126, "sh": 214 }, "90_fx": { "sx": 222, "sy": 1415, "sw": 126, "sh": 214 },
      "180": { "sx": 4, "sy": 1528, "sw": 214, "sh": 126 }, "180_fx": { "sx": 768, "sy": 1098, "sw": 214, "sh": 126 }, "270": { "sx": 986, "sy": 1171, "sw": 126, "sh": 214 }, "270_fx": { "sx": 1116, "sy": 1171, "sw": 126, "sh": 214 }
    }
  },
  "decal_vine_wrap_1": {
    "id": "decal_vine_wrap_1", "label": "Oplot Pnacza", "group": "DEKORACJE", "defaultLayer": "plan1",
    "atlas": "kitbash_decals_moss", "defaultW": 76, "defaultH": 175, "isDecal": true,
    "frames": {
      "0": { "sx": 1190, "sy": 1389, "sw": 82, "sh": 190 }, "0_fx": { "sx": 1190, "sy": 1583, "sw": 82, "sh": 190 }, "90": { "sx": 723, "sy": 1629, "sw": 190, "sh": 82 }, "90_fx": { "sx": 628, "sy": 1897, "sw": 190, "sh": 82 },
      "180": { "sx": 822, "sy": 1777, "sw": 82, "sh": 190 }, "180_fx": { "sx": 908, "sy": 1777, "sw": 82, "sh": 190 }, "270": { "sx": 917, "sy": 1689, "sw": 190, "sh": 82 }, "270_fx": { "sx": 994, "sy": 1775, "sw": 190, "sh": 82 }
    }
  },
  "decal_patina_1": {
    "id": "decal_patina_1", "label": "Grynszpan 1", "group": "DEKORACJE", "defaultLayer": "plan1",
    "atlas": "kitbash_decals_details", "defaultW": 162, "defaultH": 157, "isDecal": true,
    "frames": {
      "0": { "sx": 4, "sy": 4, "sw": 175, "sh": 170 }, "0_fx": { "sx": 183, "sy": 4, "sw": 175, "sh": 170 }, "90": { "sx": 362, "sy": 4, "sw": 170, "sh": 175 }, "90_fx": { "sx": 4, "sy": 178, "sw": 170, "sh": 175 },
      "180": { "sx": 178, "sy": 178, "sw": 175, "sh": 170 }, "180_fx": { "sx": 536, "sy": 4, "sw": 175, "sh": 170 }, "270": { "sx": 715, "sy": 4, "sw": 170, "sh": 175 }, "270_fx": { "sx": 536, "sy": 178, "sw": 170, "sh": 175 }
    }
  },
  "decal_patina_2": {
    "id": "decal_patina_2", "label": "Grynszpan 2", "group": "DEKORACJE", "defaultLayer": "plan1",
    "atlas": "kitbash_decals_details", "defaultW": 151, "defaultH": 161, "isDecal": true,
    "frames": {
      "0": { "sx": 357, "sy": 183, "sw": 164, "sh": 174 }, "0_fx": { "sx": 178, "sy": 352, "sw": 164, "sh": 174 }, "90": { "sx": 710, "sy": 183, "sw": 174, "sh": 164 }, "90_fx": { "sx": 710, "sy": 351, "sw": 174, "sh": 164 },
      "180": { "sx": 4, "sy": 357, "sw": 164, "sh": 174 }, "180_fx": { "sx": 525, "sy": 357, "sw": 164, "sh": 174 }, "270": { "sx": 346, "sy": 361, "sw": 174, "sh": 164 }, "270_fx": { "sx": 346, "sy": 529, "sw": 174, "sh": 164 }
    }
  },
  "decal_gauge_broken": {
    "id": "decal_gauge_broken", "label": "Manometr Rozbity", "group": "DEKORACJE", "defaultLayer": "plan1",
    "atlas": "kitbash_decals_details", "defaultW": 86, "defaultH": 126, "isDecal": true,
    "frames": {
      "0": { "sx": 156, "sy": 666, "sw": 93, "sh": 136 }, "0_fx": { "sx": 4, "sy": 671, "sw": 93, "sh": 136 }, "90": { "sx": 693, "sy": 519, "sw": 136, "sh": 93 }, "90_fx": { "sx": 524, "sy": 535, "sw": 136, "sh": 93 },
      "180": { "sx": 833, "sy": 612, "sw": 93, "sh": 136 }, "180_fx": { "sx": 664, "sy": 616, "sw": 93, "sh": 136 }, "270": { "sx": 524, "sy": 632, "sw": 136, "sh": 93 }, "270_fx": { "sx": 761, "sy": 752, "sw": 136, "sh": 93 }
    }
  },
  "decal_cables_torn": {
    "id": "decal_cables_torn", "label": "Kable Urwane", "group": "DEKORACJE", "defaultLayer": "plan1",
    "atlas": "kitbash_decals_details", "defaultW": 59, "defaultH": 137, "isDecal": true,
    "frames": {
      "0": { "sx": 889, "sy": 4, "sw": 64, "sh": 148 }, "0_fx": { "sx": 889, "sy": 156, "sw": 64, "sh": 148 }, "90": { "sx": 172, "sy": 530, "sw": 148, "sh": 64 }, "90_fx": { "sx": 4, "sy": 535, "sw": 148, "sh": 64 },
      "180": { "sx": 888, "sy": 308, "sw": 64, "sh": 148 }, "180_fx": { "sx": 888, "sy": 460, "sw": 64, "sh": 148 }, "270": { "sx": 156, "sy": 598, "sw": 148, "sh": 64 }, "270_fx": { "sx": 4, "sy": 603, "sw": 148, "sh": 64 }
    }
  }
};

export function getKitbashSpriteDef(spriteId) {
  return (spriteId && KITBASH_SPRITES[spriteId]) ? KITBASH_SPRITES[spriteId] : null;
}

export function getKitbashSpriteFrame(spriteId, rot = 0, flipX = false) {
  const def = getKitbashSpriteDef(spriteId);
  if (!def) return null;
  const normRot = ((Math.round(Number(rot) || 0) % 360) + 360) % 360;
  const rKey = (normRot === 90 || normRot === 180 || normRot === 270) ? normRot : 0;
  const key = flipX ? `${rKey}_fx` : `${rKey}`;
  return def.frames[key] || def.frames['0'] || null;
}

export const KITBASH_VARIANT_GROUPS = [
  ['cu_breach_top', 'breach_top_2', 'breach_top_3', 'breach_top_4'],
  ['cu_breach_bot', 'breach_bot_2', 'breach_bot_3', 'breach_bot_4'],
  ['cu_pipe', 'breach_win_1', 'breach_win_2', 'breach_win_3'],
  ['cu_end_cap', 'cu_rupture_end', 'endcap_flange', 'endcap_blind', 'endcap_grille', 'endcap_torn_1', 'endcap_crushed', 'endcap_thin_torn'],
  ['decal_moss_top_1', 'decal_moss_top_2', 'decal_moss_top_3'],
  ['decal_moss_hang_1', 'decal_moss_hang_2', 'decal_moss_hang_3', 'decal_moss_flat_1', 'decal_moss_flat_2'],
  ['decal_moss_patch_1', 'decal_moss_patch_2', 'decal_vine_wrap_1'],
  ['decal_patina_1', 'decal_patina_2', 'decal_gauge_broken', 'decal_cables_torn'],
  ['st_pipe', 'st_rupture_end'],
  ['cu_weld_ring', 'cu_collar_riveted', 'cu_band_clamp', 'cu_flange', 'cu_clamp'],
  ['st_weld_ring', 'st_collar_riveted', 'st_band_clamp', 'st_clamp', 'st_end_cap']
];

export function getVariantGroupForSprite(spriteId) {
  if (!spriteId) return null;
  for (let i = 0; i < KITBASH_VARIANT_GROUPS.length; i++) {
    const grp = KITBASH_VARIANT_GROUPS[i];
    if (grp.includes(spriteId)) return grp;
  }
  return null;
}

export function getNextVariantSpriteId(spriteId, delta = 1) {
  const grp = getVariantGroupForSprite(spriteId);
  if (!grp || grp.length < 2) return null;
  const idx = grp.indexOf(spriteId);
  if (idx < 0) return null;
  const step = delta < 0 ? -1 : 1;
  return grp[(idx + step + grp.length) % grp.length];
}
