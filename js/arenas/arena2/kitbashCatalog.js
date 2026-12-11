// =========================================================================
// ARENAS/ARENA2/KITBASHCATALOG.JS - METADANE ATLASOW KITBASHINGU ARENY 2
// Pre-obrocone klatki (0/90/180/270 + flipX) w lekkich atlasach WebP.
// ZERO alokacji w petli rysowania; 9-argumentowy ctx.drawImage.
// =========================================================================

export const KITBASH_ATLAS_URLS = {
  kitbash_tunnels: 'assets/arena2/kitbash_tunnels.webp',
  kitbash_pipes: 'assets/arena2/kitbash_pipes.webp',
  kitbash_connectors: 'assets/arena2/kitbash_connectors.webp'
};

export const KITBASH_ATLAS_INFO = {
  "kitbash_tunnels": {
    "width": 2044,
    "height": 1700,
    "bytes": 634686
  },
  "kitbash_pipes": {
    "width": 2036,
    "height": 1980,
    "bytes": 745426
  },
  "kitbash_connectors": {
    "width": 2000,
    "height": 904,
    "bytes": 339496
  }
};

export const KITBASH_SPRITE_ORDER = [
  "t_pipe_h",
  "t_pipe_v",
  "t_elbow",
  "t_flange",
  "t_ruptured",
  "t_hatch",
  "p1_pipe_h",
  "p1_pipe_v",
  "p1_elbow",
  "p1_depth",
  "p1_ruptured",
  "p1_valve_off",
  "p1_valve_on",
  "p2_pipe_h",
  "p2_pipe_v",
  "p2_elbow_open",
  "p2_elbow",
  "p1_depth_steep",
  "p1_depth_open_front",
  "p1_depth_open_back",
  "p1_open_flange",
  "p2_open_flange"
];

export const KITBASH_SPRITES = {
  "t_pipe_h": {
    "id": "t_pipe_h", "label": "Tunel Poziomy", "group": "TUNELE",
    "defaultLayer": "foreground", "atlas": "kitbash_tunnels", "defaultW": 740, "defaultH": 245,
    "frames": {
      "0": { "sx": 724, "sy": 4, "sw": 530, "sh": 176 },
      "0_fx": { "sx": 1258, "sy": 4, "sw": 530, "sh": 176 },
      "90": { "sx": 4, "sy": 4, "sw": 176, "sh": 530 },
      "90_fx": { "sx": 184, "sy": 4, "sw": 176, "sh": 530 },
      "180": { "sx": 724, "sy": 184, "sw": 530, "sh": 176 },
      "180_fx": { "sx": 1258, "sy": 184, "sw": 530, "sh": 176 },
      "270": { "sx": 364, "sy": 4, "sw": 176, "sh": 530 },
      "270_fx": { "sx": 544, "sy": 4, "sw": 176, "sh": 530 }
    }
  },
  "t_pipe_v": {
    "id": "t_pipe_v", "label": "Tunel Pionowy", "group": "TUNELE",
    "defaultLayer": "foreground", "atlas": "kitbash_tunnels", "defaultW": 245, "defaultH": 670,
    "frames": {
      "0": { "sx": 1792, "sy": 4, "sw": 176, "sh": 480 },
      "0_fx": { "sx": 724, "sy": 364, "sw": 176, "sh": 480 },
      "90": { "sx": 1264, "sy": 364, "sw": 480, "sh": 176 },
      "90_fx": { "sx": 4, "sy": 538, "sw": 480, "sh": 176 },
      "180": { "sx": 904, "sy": 364, "sw": 176, "sh": 480 },
      "180_fx": { "sx": 1084, "sy": 364, "sw": 176, "sh": 480 },
      "270": { "sx": 1264, "sy": 544, "sw": 480, "sh": 176 },
      "270_fx": { "sx": 4, "sy": 718, "sw": 480, "sh": 176 }
    }
  },
  "t_elbow": {
    "id": "t_elbow", "label": "Kolanko Tunelu", "group": "TUNELE",
    "defaultLayer": "foreground", "atlas": "kitbash_tunnels", "defaultW": 289, "defaultH": 309,
    "frames": {
      "0": { "sx": 1748, "sy": 488, "sw": 275, "sh": 294 },
      "0_fx": { "sx": 1264, "sy": 724, "sw": 275, "sh": 294 },
      "90": { "sx": 767, "sy": 848, "sw": 294, "sh": 275 },
      "90_fx": { "sx": 4, "sy": 898, "sw": 294, "sh": 275 },
      "180": { "sx": 1543, "sy": 786, "sw": 275, "sh": 294 },
      "180_fx": { "sx": 488, "sy": 848, "sw": 275, "sh": 294 },
      "270": { "sx": 1065, "sy": 1022, "sw": 294, "sh": 275 },
      "270_fx": { "sx": 1363, "sy": 1084, "sw": 294, "sh": 275 }
    }
  },
  "t_flange": {
    "id": "t_flange", "label": "Flansza Tunelu", "group": "TUNELE",
    "defaultLayer": "foreground", "atlas": "kitbash_tunnels", "defaultW": 171, "defaultH": 245,
    "frames": {
      "0": { "sx": 1916, "sy": 1324, "sw": 122, "sh": 176 },
      "0_fx": { "sx": 259, "sy": 1432, "sw": 122, "sh": 176 },
      "90": { "sx": 1615, "sy": 1533, "sw": 176, "sh": 122 },
      "90_fx": { "sx": 1360, "sy": 1543, "sw": 176, "sh": 122 },
      "180": { "sx": 1916, "sy": 1504, "sw": 122, "sh": 176 },
      "180_fx": { "sx": 4, "sy": 1517, "sw": 122, "sh": 176 },
      "270": { "sx": 888, "sy": 1556, "sw": 176, "sh": 122 },
      "270_fx": { "sx": 1068, "sy": 1556, "sw": 176, "sh": 122 }
    }
  },
  "t_ruptured": {
    "id": "t_ruptured", "label": "Zerwany Tunel", "group": "TUNELE",
    "defaultLayer": "foreground", "atlas": "kitbash_tunnels", "defaultW": 351, "defaultH": 245,
    "frames": {
      "0": { "sx": 4, "sy": 1337, "sw": 251, "sh": 176 },
      "0_fx": { "sx": 1661, "sy": 1353, "sw": 251, "sh": 176 },
      "90": { "sx": 273, "sy": 1177, "sw": 176, "sh": 251 },
      "90_fx": { "sx": 1000, "sy": 1301, "sw": 176, "sh": 251 },
      "180": { "sx": 1360, "sy": 1363, "sw": 251, "sh": 176 },
      "180_fx": { "sx": 633, "sy": 1447, "sw": 251, "sh": 176 },
      "270": { "sx": 1180, "sy": 1301, "sw": 176, "sh": 251 },
      "270_fx": { "sx": 453, "sy": 1306, "sw": 176, "sh": 251 }
    }
  },
  "t_hatch": {
    "id": "t_hatch", "label": "Ramka Wylomu", "group": "TUNELE",
    "defaultLayer": "foreground", "atlas": "kitbash_tunnels", "defaultW": 361, "defaultH": 213,
    "frames": {
      "0": { "sx": 767, "sy": 1127, "sw": 265, "sh": 156 },
      "0_fx": { "sx": 462, "sy": 1146, "sw": 265, "sh": 156 },
      "90": { "sx": 1822, "sy": 786, "sw": 156, "sh": 265 },
      "90_fx": { "sx": 302, "sy": 898, "sw": 156, "sh": 265 },
      "180": { "sx": 4, "sy": 1177, "sw": 265, "sh": 156 },
      "180_fx": { "sx": 731, "sy": 1287, "sw": 265, "sh": 156 },
      "270": { "sx": 1822, "sy": 1055, "sw": 156, "sh": 265 },
      "270_fx": { "sx": 1661, "sy": 1084, "sw": 156, "sh": 265 }
    }
  },
  "p1_pipe_h": {
    "id": "p1_pipe_h", "label": "Rura P1 Pozioma", "group": "PLAN 1",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes", "defaultW": 214, "defaultH": 84,
    "frames": {
      "0": { "sx": 536, "sy": 4, "sw": 327, "sh": 129 },
      "0_fx": { "sx": 867, "sy": 4, "sw": 327, "sh": 129 },
      "90": { "sx": 4, "sy": 4, "sw": 129, "sh": 327 },
      "90_fx": { "sx": 137, "sy": 4, "sw": 129, "sh": 327 },
      "180": { "sx": 1198, "sy": 4, "sw": 327, "sh": 129 },
      "180_fx": { "sx": 1529, "sy": 4, "sw": 327, "sh": 129 },
      "270": { "sx": 270, "sy": 4, "sw": 129, "sh": 327 },
      "270_fx": { "sx": 403, "sy": 4, "sw": 129, "sh": 327 }
    }
  },
  "p1_pipe_v": {
    "id": "p1_pipe_v", "label": "Rura P1 Pionowa", "group": "PLAN 1",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes", "defaultW": 84, "defaultH": 212,
    "frames": {
      "0": { "sx": 1860, "sy": 4, "sw": 129, "sh": 324 },
      "0_fx": { "sx": 536, "sy": 137, "sw": 129, "sh": 324 },
      "90": { "sx": 935, "sy": 137, "sw": 324, "sh": 129 },
      "90_fx": { "sx": 1263, "sy": 137, "sw": 324, "sh": 129 },
      "180": { "sx": 669, "sy": 137, "sw": 129, "sh": 324 },
      "180_fx": { "sx": 802, "sy": 137, "sw": 129, "sh": 324 },
      "270": { "sx": 935, "sy": 270, "sw": 324, "sh": 129 },
      "270_fx": { "sx": 1263, "sy": 270, "sw": 324, "sh": 129 }
    }
  },
  "p1_elbow": {
    "id": "p1_elbow", "label": "Kolanko P1 90", "group": "PLAN 1",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes", "defaultW": 136, "defaultH": 131,
    "frames": {
      "0": { "sx": 620, "sy": 1462, "sw": 207, "sh": 201 },
      "0_fx": { "sx": 831, "sy": 1462, "sw": 207, "sh": 201 },
      "90": { "sx": 415, "sy": 1266, "sw": 201, "sh": 207 },
      "90_fx": { "sx": 1492, "sy": 1448, "sw": 201, "sh": 207 },
      "180": { "sx": 217, "sy": 1477, "sw": 207, "sh": 201 },
      "180_fx": { "sx": 1253, "sy": 1478, "sw": 207, "sh": 201 },
      "270": { "sx": 1697, "sy": 1448, "sw": 201, "sh": 207 },
      "270_fx": { "sx": 1048, "sy": 1455, "sw": 201, "sh": 207 }
    }
  },
  "p1_depth": {
    "id": "p1_depth", "label": "Kolanko P1 2.5D", "group": "PLAN 1",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes", "defaultW": 147, "defaultH": 110,
    "frames": {
      "0": { "sx": 1202, "sy": 635, "sw": 246, "sh": 183 },
      "0_fx": { "sx": 1452, "sy": 658, "sw": 246, "sh": 183 },
      "90": { "sx": 641, "sy": 581, "sw": 183, "sh": 246 },
      "90_fx": { "sx": 1789, "sy": 621, "sw": 183, "sh": 246 },
      "180": { "sx": 4, "sy": 738, "sw": 246, "sh": 183 },
      "180_fx": { "sx": 254, "sy": 738, "sw": 246, "sh": 183 },
      "270": { "sx": 828, "sy": 635, "sw": 183, "sh": 246 },
      "270_fx": { "sx": 1015, "sy": 635, "sw": 183, "sh": 246 }
    }
  },
  "p1_ruptured": {
    "id": "p1_ruptured", "label": "Zerwana Rura P1", "group": "PLAN 1",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes", "defaultW": 126, "defaultH": 84,
    "frames": {
      "0": { "sx": 1464, "sy": 1659, "sw": 193, "sh": 129 },
      "0_fx": { "sx": 1661, "sy": 1659, "sw": 193, "sh": 129 },
      "90": { "sx": 1902, "sy": 1448, "sw": 129, "sh": 193 },
      "90_fx": { "sx": 428, "sy": 1477, "sw": 129, "sh": 193 },
      "180": { "sx": 1042, "sy": 1666, "sw": 193, "sh": 129 },
      "180_fx": { "sx": 561, "sy": 1667, "sw": 193, "sh": 129 },
      "270": { "sx": 4, "sy": 1534, "sw": 129, "sh": 193 },
      "270_fx": { "sx": 1902, "sy": 1645, "sw": 129, "sh": 193 }
    }
  },
  "p1_valve_off": {
    "id": "p1_valve_off", "label": "Zawor OFF", "group": "PLAN 1",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes", "defaultW": 88, "defaultH": 94,
    "frames": {
      "0": { "sx": 226, "sy": 925, "sw": 194, "sh": 209 },
      "0_fx": { "sx": 1700, "sy": 1037, "sw": 194, "sh": 209 },
      "90": { "sx": 202, "sy": 1138, "sw": 209, "sh": 194 },
      "90_fx": { "sx": 1510, "sy": 1250, "sw": 209, "sh": 194 },
      "180": { "sx": 1114, "sy": 1044, "sw": 194, "sh": 209 },
      "180_fx": { "sx": 670, "sy": 1051, "sw": 194, "sh": 209 },
      "270": { "sx": 1723, "sy": 1250, "sw": 209, "sh": 194 },
      "270_fx": { "sx": 1066, "sy": 1257, "sw": 209, "sh": 194 }
    }
  },
  "p1_valve_on": {
    "id": "p1_valve_on", "label": "Zawor ON", "group": "PLAN 1",
    "defaultLayer": "plan1", "atlas": "kitbash_pipes", "defaultW": 88, "defaultH": 94,
    "frames": {
      "0": { "sx": 868, "sy": 1051, "sw": 194, "sh": 209 },
      "0_fx": { "sx": 424, "sy": 1053, "sw": 194, "sh": 209 },
      "90": { "sx": 622, "sy": 1264, "sw": 209, "sh": 194 },
      "90_fx": { "sx": 835, "sy": 1264, "sw": 209, "sh": 194 },
      "180": { "sx": 1312, "sy": 1067, "sw": 194, "sh": 209 },
      "180_fx": { "sx": 4, "sy": 1091, "sw": 194, "sh": 209 },
      "270": { "sx": 1279, "sy": 1280, "sw": 209, "sh": 194 },
      "270_fx": { "sx": 4, "sy": 1336, "sw": 209, "sh": 194 }
    }
  },
  "p2_pipe_h": {
    "id": "p2_pipe_h", "label": "Rura P2 Pozioma", "group": "PLAN 2",
    "defaultLayer": "plan2", "atlas": "kitbash_pipes", "defaultW": 167, "defaultH": 66,
    "frames": {
      "0": { "sx": 120, "sy": 335, "sw": 285, "sh": 112 },
      "0_fx": { "sx": 935, "sy": 403, "sw": 285, "sh": 112 },
      "90": { "sx": 1591, "sy": 137, "sw": 112, "sh": 285 },
      "90_fx": { "sx": 1707, "sy": 137, "sw": 112, "sh": 285 },
      "180": { "sx": 1224, "sy": 403, "sw": 285, "sh": 112 },
      "180_fx": { "sx": 1513, "sy": 426, "sw": 285, "sh": 112 },
      "270": { "sx": 1823, "sy": 332, "sw": 112, "sh": 285 },
      "270_fx": { "sx": 4, "sy": 335, "sw": 112, "sh": 285 }
    }
  },
  "p2_pipe_v": {
    "id": "p2_pipe_v", "label": "Rura P2 Pionowa", "group": "PLAN 2",
    "defaultLayer": "plan2", "atlas": "kitbash_pipes", "defaultW": 66, "defaultH": 165,
    "frames": {
      "0": { "sx": 409, "sy": 335, "sw": 112, "sh": 283 },
      "0_fx": { "sx": 120, "sy": 451, "sw": 112, "sh": 283 },
      "90": { "sx": 641, "sy": 465, "sw": 283, "sh": 112 },
      "90_fx": { "sx": 928, "sy": 519, "sw": 283, "sh": 112 },
      "180": { "sx": 236, "sy": 451, "sw": 112, "sh": 283 },
      "180_fx": { "sx": 525, "sy": 465, "sw": 112, "sh": 283 },
      "270": { "sx": 1215, "sy": 519, "sw": 283, "sh": 112 },
      "270_fx": { "sx": 1502, "sy": 542, "sw": 283, "sh": 112 }
    }
  },
  "p2_elbow_open": {
    "id": "p2_elbow_open", "label": "Kolanko P2 Otwarte", "group": "PLAN 2",
    "defaultLayer": "plan2", "atlas": "kitbash_pipes", "defaultW": 106, "defaultH": 103,
    "frames": {
      "0": { "sx": 1418, "sy": 1792, "sw": 181, "sh": 175 },
      "0_fx": { "sx": 1603, "sy": 1792, "sw": 181, "sh": 175 },
      "90": { "sx": 758, "sy": 1667, "sw": 175, "sh": 181 },
      "90_fx": { "sx": 137, "sy": 1682, "sw": 175, "sh": 181 },
      "180": { "sx": 937, "sy": 1799, "sw": 181, "sh": 175 },
      "180_fx": { "sx": 495, "sy": 1800, "sw": 181, "sh": 175 },
      "270": { "sx": 316, "sy": 1682, "sw": 175, "sh": 181 },
      "270_fx": { "sx": 1239, "sy": 1683, "sw": 175, "sh": 181 }
    }
  },
  "p2_elbow": {
    "id": "p2_elbow", "label": "Kolanko P2 2.5D", "group": "PLAN 2",
    "defaultLayer": "plan2", "atlas": "kitbash_pipes", "defaultW": 115, "defaultH": 86,
    "frames": {
      "0": { "sx": 1700, "sy": 871, "sw": 218, "sh": 162 },
      "0_fx": { "sx": 670, "sy": 885, "sw": 218, "sh": 162 },
      "90": { "sx": 1202, "sy": 822, "sw": 162, "sh": 218 },
      "90_fx": { "sx": 504, "sy": 831, "sw": 162, "sh": 218 },
      "180": { "sx": 892, "sy": 885, "sw": 218, "sh": 162 },
      "180_fx": { "sx": 4, "sy": 925, "sw": 218, "sh": 162 },
      "270": { "sx": 1368, "sy": 845, "sw": 162, "sh": 218 },
      "270_fx": { "sx": 1534, "sy": 845, "sw": 162, "sh": 218 }
    }
  },
  "p1_depth_steep": {
    "id": "p1_depth_steep", "label": "Kolanko Glab Strome", "group": "LACZNIKI",
    "defaultLayer": "plan1", "atlas": "kitbash_connectors", "defaultW": 147, "defaultH": 110,
    "frames": {
      "0": { "sx": 776, "sy": 4, "sw": 253, "sh": 189 },
      "0_fx": { "sx": 1033, "sy": 4, "sw": 253, "sh": 189 },
      "90": { "sx": 4, "sy": 4, "sw": 189, "sh": 253 },
      "90_fx": { "sx": 197, "sy": 4, "sw": 189, "sh": 253 },
      "180": { "sx": 1290, "sy": 4, "sw": 253, "sh": 189 },
      "180_fx": { "sx": 1547, "sy": 4, "sw": 253, "sh": 189 },
      "270": { "sx": 390, "sy": 4, "sw": 189, "sh": 253 },
      "270_fx": { "sx": 583, "sy": 4, "sw": 189, "sh": 253 }
    }
  },
  "p1_depth_open_front": {
    "id": "p1_depth_open_front", "label": "Kolanko Glab Otw.P1", "group": "LACZNIKI",
    "defaultLayer": "plan1", "atlas": "kitbash_connectors", "defaultW": 135, "defaultH": 106,
    "frames": {
      "0": { "sx": 1553, "sy": 453, "sw": 247, "sh": 194 },
      "0_fx": { "sx": 4, "sy": 454, "sw": 247, "sh": 194 },
      "90": { "sx": 516, "sy": 261, "sw": 194, "sh": 247 },
      "90_fx": { "sx": 1355, "sy": 390, "sw": 194, "sh": 247 },
      "180": { "sx": 255, "sy": 454, "sw": 247, "sh": 194 },
      "180_fx": { "sx": 1110, "sy": 641, "sw": 247, "sh": 194 },
      "270": { "sx": 714, "sy": 453, "sw": 194, "sh": 247 },
      "270_fx": { "sx": 912, "sy": 453, "sw": 194, "sh": 247 }
    }
  },
  "p1_depth_open_back": {
    "id": "p1_depth_open_back", "label": "Kolanko Glab Otw.P2", "group": "LACZNIKI",
    "defaultLayer": "plan1", "atlas": "kitbash_connectors", "defaultW": 147, "defaultH": 110,
    "frames": {
      "0": { "sx": 1355, "sy": 197, "sw": 252, "sh": 189 },
      "0_fx": { "sx": 1611, "sy": 260, "sw": 252, "sh": 189 },
      "90": { "sx": 1804, "sy": 4, "sw": 189, "sh": 252 },
      "90_fx": { "sx": 776, "sy": 197, "sw": 189, "sh": 252 },
      "180": { "sx": 4, "sy": 261, "sw": 252, "sh": 189 },
      "180_fx": { "sx": 260, "sy": 261, "sw": 252, "sh": 189 },
      "270": { "sx": 969, "sy": 197, "sw": 189, "sh": 252 },
      "270_fx": { "sx": 1162, "sy": 197, "sw": 189, "sh": 252 }
    }
  },
  "p1_open_flange": {
    "id": "p1_open_flange", "label": "Flansza Otwarta P1", "group": "LACZNIKI",
    "defaultLayer": "plan1", "atlas": "kitbash_connectors", "defaultW": 55, "defaultH": 79,
    "frames": {
      "0": { "sx": 1867, "sy": 260, "sw": 125, "sh": 179 },
      "0_fx": { "sx": 1867, "sy": 443, "sw": 125, "sh": 179 },
      "90": { "sx": 1361, "sy": 641, "sw": 179, "sh": 125 },
      "90_fx": { "sx": 1544, "sy": 651, "sw": 179, "sh": 125 },
      "180": { "sx": 506, "sy": 512, "sw": 125, "sh": 179 },
      "180_fx": { "sx": 1804, "sy": 626, "sw": 125, "sh": 179 },
      "270": { "sx": 4, "sy": 652, "sw": 179, "sh": 125 },
      "270_fx": { "sx": 187, "sy": 652, "sw": 179, "sh": 125 }
    }
  },
  "p2_open_flange": {
    "id": "p2_open_flange", "label": "Flansza Otwarta P2", "group": "LACZNIKI",
    "defaultLayer": "plan2", "atlas": "kitbash_connectors", "defaultW": 43, "defaultH": 61,
    "frames": {
      "0": { "sx": 370, "sy": 652, "sw": 116, "sh": 166 },
      "0_fx": { "sx": 490, "sy": 695, "sw": 116, "sh": 166 },
      "90": { "sx": 850, "sy": 704, "sw": 166, "sh": 116 },
      "90_fx": { "sx": 1361, "sy": 770, "sw": 166, "sh": 116 },
      "180": { "sx": 610, "sy": 704, "sw": 116, "sh": 166 },
      "180_fx": { "sx": 730, "sy": 704, "sw": 116, "sh": 166 },
      "270": { "sx": 1531, "sy": 780, "sw": 166, "sh": 116 },
      "270_fx": { "sx": 4, "sy": 781, "sw": 166, "sh": 116 }
    }
  }
};

export function getKitbashSpriteDef(spriteId) {
  return (spriteId && KITBASH_SPRITES[spriteId]) ? KITBASH_SPRITES[spriteId] : null;
}

export function getKitbashSpriteFrame(spriteId, rot = 0, flipX = false) {
  const def = getKitbashSpriteDef(spriteId);
  if (!def || !def.frames) return null;
  const normRot = ((Math.round(Number(rot) || 0) % 360) + 360) % 360;
  const snappedRot = (normRot === 90 || normRot === 180 || normRot === 270) ? normRot : 0;
  const key = flipX ? `${snappedRot}_fx` : `${snappedRot}`;
  return def.frames[key] || def.frames['0'] || null;
}
