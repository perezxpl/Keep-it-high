// =========================================================================
// ARENAS/ARENA2/KITBASHCATALOG.JS - METADANE ATLASOW KITBASHINGU ARENY 2
// Pre-obrocone klatki (0/90/180/270 + flipX) w lekkich atlasach WebP.
// ZERO alokacji w petli rysowania; 9-argumentowy ctx.drawImage.
// =========================================================================

export const KITBASH_ATLAS_URLS = {
  kitbash_tunnels: 'assets/arena2/kitbash_tunnels.webp',
  kitbash_pipes: 'assets/arena2/kitbash_pipes.webp'
};

export const KITBASH_ATLAS_INFO = {
  "kitbash_tunnels": {
    "width": 2020,
    "height": 1960,
    "bytes": 805010
  },
  "kitbash_pipes": {
    "width": 2040,
    "height": 1892,
    "bytes": 731294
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
  "p2_elbow"
];

export const KITBASH_SPRITES = {
  "t_pipe_h": {
    "id": "t_pipe_h",
    "label": "Tunel Poziomy",
    "group": "TUNELE",
    "defaultLayer": "foreground",
    "atlas": "kitbash_tunnels",
    "defaultW": 711,
    "defaultH": 179,
    "frames": {
      "0": {
        "sx": 736,
        "sy": 4,
        "sw": 711,
        "sh": 179
      },
      "0_fx": {
        "sx": 736,
        "sy": 187,
        "sw": 711,
        "sh": 179
      },
      "90": {
        "sx": 4,
        "sy": 4,
        "sw": 179,
        "sh": 711
      },
      "90_fx": {
        "sx": 187,
        "sy": 4,
        "sw": 179,
        "sh": 711
      },
      "180": {
        "sx": 736,
        "sy": 370,
        "sw": 711,
        "sh": 179
      },
      "180_fx": {
        "sx": 736,
        "sy": 553,
        "sw": 711,
        "sh": 179
      },
      "270": {
        "sx": 370,
        "sy": 4,
        "sw": 179,
        "sh": 711
      },
      "270_fx": {
        "sx": 553,
        "sy": 4,
        "sw": 179,
        "sh": 711
      }
    }
  },
  "t_pipe_v": {
    "id": "t_pipe_v",
    "label": "Tunel Pionowy",
    "group": "TUNELE",
    "defaultLayer": "foreground",
    "atlas": "kitbash_tunnels",
    "defaultW": 180,
    "defaultH": 581,
    "frames": {
      "0": {
        "sx": 1451,
        "sy": 4,
        "sw": 180,
        "sh": 581
      },
      "0_fx": {
        "sx": 1635,
        "sy": 4,
        "sw": 180,
        "sh": 581
      },
      "90": {
        "sx": 4,
        "sy": 719,
        "sw": 581,
        "sh": 180
      },
      "90_fx": {
        "sx": 589,
        "sy": 736,
        "sw": 581,
        "sh": 180
      },
      "180": {
        "sx": 1819,
        "sy": 4,
        "sw": 180,
        "sh": 581
      },
      "180_fx": {
        "sx": 1451,
        "sy": 589,
        "sw": 180,
        "sh": 581
      },
      "270": {
        "sx": 4,
        "sy": 903,
        "sw": 581,
        "sh": 180
      },
      "270_fx": {
        "sx": 589,
        "sy": 920,
        "sw": 581,
        "sh": 180
      }
    }
  },
  "t_elbow": {
    "id": "t_elbow",
    "label": "Kolanko Tunelu",
    "group": "TUNELE",
    "defaultLayer": "foreground",
    "atlas": "kitbash_tunnels",
    "defaultW": 292,
    "defaultH": 250,
    "frames": {
      "0": {
        "sx": 4,
        "sy": 1459,
        "sw": 292,
        "sh": 250
      },
      "0_fx": {
        "sx": 1208,
        "sy": 1470,
        "sw": 292,
        "sh": 250
      },
      "90": {
        "sx": 1360,
        "sy": 1174,
        "sw": 250,
        "sh": 292
      },
      "90_fx": {
        "sx": 446,
        "sy": 1290,
        "sw": 250,
        "sh": 292
      },
      "180": {
        "sx": 1504,
        "sy": 1473,
        "sw": 292,
        "sh": 250
      },
      "180_fx": {
        "sx": 300,
        "sy": 1586,
        "sw": 292,
        "sh": 250
      },
      "270": {
        "sx": 700,
        "sy": 1364,
        "sw": 250,
        "sh": 292
      },
      "270_fx": {
        "sx": 954,
        "sy": 1364,
        "sw": 250,
        "sh": 292
      }
    }
  },
  "t_flange": {
    "id": "t_flange",
    "label": "Flansza Tunelu",
    "group": "TUNELE",
    "defaultLayer": "foreground",
    "atlas": "kitbash_tunnels",
    "defaultW": 113,
    "defaultH": 158,
    "frames": {
      "0": {
        "sx": 1191,
        "sy": 1724,
        "sw": 113,
        "sh": 158
      },
      "0_fx": {
        "sx": 1308,
        "sy": 1724,
        "sw": 113,
        "sh": 158
      },
      "90": {
        "sx": 751,
        "sy": 1815,
        "sw": 158,
        "sh": 113
      },
      "90_fx": {
        "sx": 913,
        "sy": 1815,
        "sw": 158,
        "sh": 113
      },
      "180": {
        "sx": 1425,
        "sy": 1727,
        "sw": 113,
        "sh": 158
      },
      "180_fx": {
        "sx": 1542,
        "sy": 1727,
        "sw": 113,
        "sh": 158
      },
      "270": {
        "sx": 224,
        "sy": 1840,
        "sw": 158,
        "sh": 113
      },
      "270_fx": {
        "sx": 386,
        "sy": 1840,
        "sw": 158,
        "sh": 113
      }
    }
  },
  "t_ruptured": {
    "id": "t_ruptured",
    "label": "Zerwany Tunel",
    "group": "TUNELE",
    "defaultLayer": "foreground",
    "atlas": "kitbash_tunnels",
    "defaultW": 216,
    "defaultH": 151,
    "frames": {
      "0": {
        "sx": 751,
        "sy": 1660,
        "sw": 216,
        "sh": 151
      },
      "0_fx": {
        "sx": 971,
        "sy": 1660,
        "sw": 216,
        "sh": 151
      },
      "90": {
        "sx": 1821,
        "sy": 1031,
        "sw": 151,
        "sh": 216
      },
      "90_fx": {
        "sx": 1821,
        "sy": 1251,
        "sw": 151,
        "sh": 216
      },
      "180": {
        "sx": 1800,
        "sy": 1691,
        "sw": 216,
        "sh": 151
      },
      "180_fx": {
        "sx": 4,
        "sy": 1713,
        "sw": 216,
        "sh": 151
      },
      "270": {
        "sx": 1821,
        "sy": 1471,
        "sw": 151,
        "sh": 216
      },
      "270_fx": {
        "sx": 596,
        "sy": 1660,
        "sw": 151,
        "sh": 216
      }
    }
  },
  "t_hatch": {
    "id": "t_hatch",
    "label": "Ramka Wylomu",
    "group": "TUNELE",
    "defaultLayer": "foreground",
    "atlas": "kitbash_tunnels",
    "defaultW": 438,
    "defaultH": 182,
    "frames": {
      "0": {
        "sx": 4,
        "sy": 1087,
        "sw": 438,
        "sh": 182
      },
      "0_fx": {
        "sx": 446,
        "sy": 1104,
        "sw": 438,
        "sh": 182
      },
      "90": {
        "sx": 1635,
        "sy": 589,
        "sw": 182,
        "sh": 438
      },
      "90_fx": {
        "sx": 1821,
        "sy": 589,
        "sw": 182,
        "sh": 438
      },
      "180": {
        "sx": 888,
        "sy": 1178,
        "sw": 438,
        "sh": 182
      },
      "180_fx": {
        "sx": 4,
        "sy": 1273,
        "sw": 438,
        "sh": 182
      },
      "270": {
        "sx": 1174,
        "sy": 736,
        "sw": 182,
        "sh": 438
      },
      "270_fx": {
        "sx": 1635,
        "sy": 1031,
        "sw": 182,
        "sh": 438
      }
    }
  },
  "p1_pipe_h": {
    "id": "p1_pipe_h",
    "label": "Rura P1 Pozioma",
    "group": "PLAN 1",
    "defaultLayer": "plan1",
    "atlas": "kitbash_pipes",
    "defaultW": 490,
    "defaultH": 114,
    "frames": {
      "0": {
        "sx": 476,
        "sy": 4,
        "sw": 490,
        "sh": 114
      },
      "0_fx": {
        "sx": 970,
        "sy": 4,
        "sw": 490,
        "sh": 114
      },
      "90": {
        "sx": 4,
        "sy": 4,
        "sw": 114,
        "sh": 490
      },
      "90_fx": {
        "sx": 122,
        "sy": 4,
        "sw": 114,
        "sh": 490
      },
      "180": {
        "sx": 1464,
        "sy": 4,
        "sw": 490,
        "sh": 114
      },
      "180_fx": {
        "sx": 476,
        "sy": 122,
        "sw": 490,
        "sh": 114
      },
      "270": {
        "sx": 240,
        "sy": 4,
        "sw": 114,
        "sh": 490
      },
      "270_fx": {
        "sx": 358,
        "sy": 4,
        "sw": 114,
        "sh": 490
      }
    }
  },
  "p1_pipe_v": {
    "id": "p1_pipe_v",
    "label": "Rura P1 Pionowa",
    "group": "PLAN 1",
    "defaultLayer": "plan1",
    "atlas": "kitbash_pipes",
    "defaultW": 116,
    "defaultH": 389,
    "frames": {
      "0": {
        "sx": 1832,
        "sy": 122,
        "sw": 116,
        "sh": 389
      },
      "0_fx": {
        "sx": 476,
        "sy": 333,
        "sw": 116,
        "sh": 389
      },
      "90": {
        "sx": 1342,
        "sy": 401,
        "sw": 389,
        "sh": 116
      },
      "90_fx": {
        "sx": 4,
        "sy": 498,
        "sw": 389,
        "sh": 116
      },
      "180": {
        "sx": 596,
        "sy": 333,
        "sw": 116,
        "sh": 389
      },
      "180_fx": {
        "sx": 716,
        "sy": 333,
        "sw": 116,
        "sh": 389
      },
      "270": {
        "sx": 1342,
        "sy": 521,
        "sw": 389,
        "sh": 116
      },
      "270_fx": {
        "sx": 836,
        "sy": 612,
        "sw": 389,
        "sh": 116
      }
    }
  },
  "p1_elbow": {
    "id": "p1_elbow",
    "label": "Kolanko P1 90",
    "group": "PLAN 1",
    "defaultLayer": "plan1",
    "atlas": "kitbash_pipes",
    "defaultW": 197,
    "defaultH": 172,
    "frames": {
      "0": {
        "sx": 884,
        "sy": 950,
        "sw": 197,
        "sh": 172
      },
      "0_fx": {
        "sx": 1085,
        "sy": 998,
        "sw": 197,
        "sh": 172
      },
      "90": {
        "sx": 1445,
        "sy": 857,
        "sw": 172,
        "sh": 197
      },
      "90_fx": {
        "sx": 1621,
        "sy": 901,
        "sw": 172,
        "sh": 197
      },
      "180": {
        "sx": 1286,
        "sy": 1058,
        "sw": 197,
        "sh": 172
      },
      "180_fx": {
        "sx": 1487,
        "sy": 1102,
        "sw": 197,
        "sh": 172
      },
      "270": {
        "sx": 1797,
        "sy": 901,
        "sw": 172,
        "sh": 197
      },
      "270_fx": {
        "sx": 4,
        "sy": 932,
        "sw": 172,
        "sh": 197
      }
    }
  },
  "p1_depth": {
    "id": "p1_depth",
    "label": "Kolanko P1 2.5D",
    "group": "PLAN 1",
    "defaultLayer": "plan1",
    "atlas": "kitbash_pipes",
    "defaultW": 163,
    "defaultH": 178,
    "frames": {
      "0": {
        "sx": 604,
        "sy": 1351,
        "sw": 163,
        "sh": 178
      },
      "0_fx": {
        "sx": 771,
        "sy": 1502,
        "sw": 163,
        "sh": 178
      },
      "90": {
        "sx": 1272,
        "sy": 1669,
        "sw": 178,
        "sh": 163
      },
      "90_fx": {
        "sx": 1454,
        "sy": 1669,
        "sw": 178,
        "sh": 163
      },
      "180": {
        "sx": 4,
        "sy": 1510,
        "sw": 163,
        "sh": 178
      },
      "180_fx": {
        "sx": 171,
        "sy": 1510,
        "sw": 163,
        "sh": 178
      },
      "270": {
        "sx": 1636,
        "sy": 1669,
        "sw": 178,
        "sh": 163
      },
      "270_fx": {
        "sx": 1818,
        "sy": 1669,
        "sw": 178,
        "sh": 163
      }
    }
  },
  "p1_ruptured": {
    "id": "p1_ruptured",
    "label": "Zerwana Rura P1",
    "group": "PLAN 1",
    "defaultLayer": "plan1",
    "atlas": "kitbash_pipes",
    "defaultW": 214,
    "defaultH": 114,
    "frames": {
      "0": {
        "sx": 1445,
        "sy": 739,
        "sw": 214,
        "sh": 114
      },
      "0_fx": {
        "sx": 4,
        "sy": 814,
        "sw": 214,
        "sh": 114
      },
      "90": {
        "sx": 776,
        "sy": 732,
        "sw": 114,
        "sh": 214
      },
      "90_fx": {
        "sx": 894,
        "sy": 732,
        "sw": 114,
        "sh": 214
      },
      "180": {
        "sx": 222,
        "sy": 824,
        "sw": 214,
        "sh": 114
      },
      "180_fx": {
        "sx": 440,
        "sy": 824,
        "sw": 214,
        "sh": 114
      },
      "270": {
        "sx": 1012,
        "sy": 732,
        "sw": 114,
        "sh": 214
      },
      "270_fx": {
        "sx": 1327,
        "sy": 739,
        "sw": 114,
        "sh": 214
      }
    }
  },
  "p1_valve_off": {
    "id": "p1_valve_off",
    "label": "Zawor OFF",
    "group": "PLAN 1",
    "defaultLayer": "plan1",
    "atlas": "kitbash_pipes",
    "defaultW": 196,
    "defaultH": 187,
    "frames": {
      "0": {
        "sx": 4,
        "sy": 1319,
        "sw": 196,
        "sh": 187
      },
      "0_fx": {
        "sx": 204,
        "sy": 1319,
        "sw": 196,
        "sh": 187
      },
      "90": {
        "sx": 406,
        "sy": 1143,
        "sw": 187,
        "sh": 196
      },
      "90_fx": {
        "sx": 597,
        "sy": 1151,
        "sw": 187,
        "sh": 196
      },
      "180": {
        "sx": 404,
        "sy": 1351,
        "sw": 196,
        "sh": 187
      },
      "180_fx": {
        "sx": 979,
        "sy": 1374,
        "sw": 196,
        "sh": 187
      },
      "270": {
        "sx": 1085,
        "sy": 1174,
        "sw": 187,
        "sh": 196
      },
      "270_fx": {
        "sx": 1276,
        "sy": 1234,
        "sw": 187,
        "sh": 196
      }
    }
  },
  "p1_valve_on": {
    "id": "p1_valve_on",
    "label": "Zawor ON",
    "group": "PLAN 1",
    "defaultLayer": "plan1",
    "atlas": "kitbash_pipes",
    "defaultW": 196,
    "defaultH": 187,
    "frames": {
      "0": {
        "sx": 1179,
        "sy": 1434,
        "sw": 196,
        "sh": 187
      },
      "0_fx": {
        "sx": 1379,
        "sy": 1478,
        "sw": 196,
        "sh": 187
      },
      "90": {
        "sx": 1467,
        "sy": 1278,
        "sw": 187,
        "sh": 196
      },
      "90_fx": {
        "sx": 1658,
        "sy": 1278,
        "sw": 187,
        "sh": 196
      },
      "180": {
        "sx": 1579,
        "sy": 1478,
        "sw": 196,
        "sh": 187
      },
      "180_fx": {
        "sx": 1779,
        "sy": 1478,
        "sw": 196,
        "sh": 187
      },
      "270": {
        "sx": 1849,
        "sy": 1278,
        "sw": 187,
        "sh": 196
      },
      "270_fx": {
        "sx": 788,
        "sy": 1302,
        "sw": 187,
        "sh": 196
      }
    }
  },
  "p2_pipe_h": {
    "id": "p2_pipe_h",
    "label": "Rura P2 Pozioma",
    "group": "PLAN 2",
    "defaultLayer": "plan2",
    "atlas": "kitbash_pipes",
    "defaultW": 486,
    "defaultH": 89,
    "frames": {
      "0": {
        "sx": 1342,
        "sy": 122,
        "sw": 486,
        "sh": 89
      },
      "0_fx": {
        "sx": 1342,
        "sy": 215,
        "sw": 486,
        "sh": 89
      },
      "90": {
        "sx": 970,
        "sy": 122,
        "sw": 89,
        "sh": 486
      },
      "90_fx": {
        "sx": 1063,
        "sy": 122,
        "sw": 89,
        "sh": 486
      },
      "180": {
        "sx": 476,
        "sy": 240,
        "sw": 486,
        "sh": 89
      },
      "180_fx": {
        "sx": 1342,
        "sy": 308,
        "sw": 486,
        "sh": 89
      },
      "270": {
        "sx": 1156,
        "sy": 122,
        "sw": 89,
        "sh": 486
      },
      "270_fx": {
        "sx": 1249,
        "sy": 122,
        "sw": 89,
        "sh": 486
      }
    }
  },
  "p2_pipe_v": {
    "id": "p2_pipe_v",
    "label": "Rura P2 Pionowa",
    "group": "PLAN 2",
    "defaultLayer": "plan2",
    "atlas": "kitbash_pipes",
    "defaultW": 94,
    "defaultH": 382,
    "frames": {
      "0": {
        "sx": 1735,
        "sy": 515,
        "sw": 94,
        "sh": 382
      },
      "0_fx": {
        "sx": 1833,
        "sy": 515,
        "sw": 94,
        "sh": 382
      },
      "90": {
        "sx": 4,
        "sy": 618,
        "sw": 382,
        "sh": 94
      },
      "90_fx": {
        "sx": 1327,
        "sy": 641,
        "sw": 382,
        "sh": 94
      },
      "180": {
        "sx": 1931,
        "sy": 515,
        "sw": 94,
        "sh": 382
      },
      "180_fx": {
        "sx": 1229,
        "sy": 612,
        "sw": 94,
        "sh": 382
      },
      "270": {
        "sx": 4,
        "sy": 716,
        "sw": 382,
        "sh": 94
      },
      "270_fx": {
        "sx": 390,
        "sy": 726,
        "sw": 382,
        "sh": 94
      }
    }
  },
  "p2_elbow_open": {
    "id": "p2_elbow_open",
    "label": "Kolanko P2 Otwarte",
    "group": "PLAN 2",
    "defaultLayer": "plan2",
    "atlas": "kitbash_pipes",
    "defaultW": 197,
    "defaultH": 172,
    "frames": {
      "0": {
        "sx": 1688,
        "sy": 1102,
        "sw": 197,
        "sh": 172
      },
      "0_fx": {
        "sx": 884,
        "sy": 1126,
        "sw": 197,
        "sh": 172
      },
      "90": {
        "sx": 180,
        "sy": 942,
        "sw": 172,
        "sh": 197
      },
      "90_fx": {
        "sx": 356,
        "sy": 942,
        "sw": 172,
        "sh": 197
      },
      "180": {
        "sx": 4,
        "sy": 1143,
        "sw": 197,
        "sh": 172
      },
      "180_fx": {
        "sx": 205,
        "sy": 1143,
        "sw": 197,
        "sh": 172
      },
      "270": {
        "sx": 532,
        "sy": 942,
        "sw": 172,
        "sh": 197
      },
      "270_fx": {
        "sx": 708,
        "sy": 950,
        "sw": 172,
        "sh": 197
      }
    }
  },
  "p2_elbow": {
    "id": "p2_elbow",
    "label": "Kolanko P2 2.5D",
    "group": "PLAN 2",
    "defaultLayer": "plan2",
    "atlas": "kitbash_pipes",
    "defaultW": 163,
    "defaultH": 178,
    "frames": {
      "0": {
        "sx": 604,
        "sy": 1533,
        "sw": 163,
        "sh": 178
      },
      "0_fx": {
        "sx": 338,
        "sy": 1542,
        "sw": 163,
        "sh": 178
      },
      "90": {
        "sx": 4,
        "sy": 1692,
        "sw": 178,
        "sh": 163
      },
      "90_fx": {
        "sx": 505,
        "sy": 1715,
        "sw": 178,
        "sh": 163
      },
      "180": {
        "sx": 938,
        "sy": 1565,
        "sw": 163,
        "sh": 178
      },
      "180_fx": {
        "sx": 1105,
        "sy": 1625,
        "sw": 163,
        "sh": 178
      },
      "270": {
        "sx": 687,
        "sy": 1715,
        "sw": 178,
        "sh": 163
      },
      "270_fx": {
        "sx": 186,
        "sy": 1724,
        "sw": 178,
        "sh": 163
      }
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
