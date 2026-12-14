// =========================================================================
// ARENAS/ARENA2/KITBASHCATALOG.JS - METADANE ATLASOW KITBASHINGU ARENY 2
// Pre-obrocone klatki (0/90/180/270 + flipX) w lekkich atlasach WebP.
// ZERO alokacji w petli rysowania; 9-argumentowy ctx.drawImage.
// =========================================================================

export const KITBASH_ATLAS_URLS = {
  kitbash_pipes_basic: 'assets/arena2/kitbash_pipes_basic.webp',
  kitbash_pipes_damaged: 'assets/arena2/kitbash_pipes_damaged.webp',
  kitbash_pipes_fittings: 'assets/arena2/kitbash_pipes_fittings.webp'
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
  "kitbash_pipes_fittings": {
      "width": 1992,
      "height": 463,
      "bytes": 253898
  }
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
  "st_end_cap"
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
