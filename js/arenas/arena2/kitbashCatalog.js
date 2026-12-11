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
    "width": 2044,
    "height": 1940,
    "bytes": 727688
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
    "defaultW": 513,
    "defaultH": 120,
    "frames": {
      "0": {
        "sx": 500,
        "sy": 4,
        "sw": 513,
        "sh": 120
      },
      "0_fx": {
        "sx": 1017,
        "sy": 4,
        "sw": 513,
        "sh": 120
      },
      "90": {
        "sx": 4,
        "sy": 4,
        "sw": 120,
        "sh": 513
      },
      "90_fx": {
        "sx": 128,
        "sy": 4,
        "sw": 120,
        "sh": 513
      },
      "180": {
        "sx": 500,
        "sy": 128,
        "sw": 513,
        "sh": 120
      },
      "180_fx": {
        "sx": 1017,
        "sy": 128,
        "sw": 513,
        "sh": 120
      },
      "270": {
        "sx": 252,
        "sy": 4,
        "sw": 120,
        "sh": 513
      },
      "270_fx": {
        "sx": 376,
        "sy": 4,
        "sw": 120,
        "sh": 513
      }
    }
  },
  "p1_pipe_v": {
    "id": "p1_pipe_v",
    "label": "Rura P1 Pionowa",
    "group": "PLAN 1",
    "defaultLayer": "plan1",
    "atlas": "kitbash_pipes",
    "defaultW": 122,
    "defaultH": 407,
    "frames": {
      "0": {
        "sx": 500,
        "sy": 446,
        "sw": 122,
        "sh": 407
      },
      "0_fx": {
        "sx": 626,
        "sy": 446,
        "sw": 122,
        "sh": 407
      },
      "90": {
        "sx": 1004,
        "sy": 446,
        "sw": 407,
        "sh": 122
      },
      "90_fx": {
        "sx": 1415,
        "sy": 516,
        "sw": 407,
        "sh": 122
      },
      "180": {
        "sx": 752,
        "sy": 446,
        "sw": 122,
        "sh": 407
      },
      "180_fx": {
        "sx": 878,
        "sy": 446,
        "sw": 122,
        "sh": 407
      },
      "270": {
        "sx": 4,
        "sy": 521,
        "sw": 407,
        "sh": 122
      },
      "270_fx": {
        "sx": 1004,
        "sy": 572,
        "sw": 407,
        "sh": 122
      }
    }
  },
  "p1_elbow": {
    "id": "p1_elbow",
    "label": "Kolanko P1 90",
    "group": "PLAN 1",
    "defaultLayer": "plan1",
    "atlas": "kitbash_pipes",
    "defaultW": 207,
    "defaultH": 180,
    "frames": {
      "0": {
        "sx": 311,
        "sy": 980,
        "sw": 207,
        "sh": 180
      },
      "0_fx": {
        "sx": 522,
        "sy": 980,
        "sw": 207,
        "sh": 180
      },
      "90": {
        "sx": 811,
        "sy": 857,
        "sw": 180,
        "sh": 207
      },
      "90_fx": {
        "sx": 995,
        "sy": 904,
        "sw": 180,
        "sh": 207
      },
      "180": {
        "sx": 1621,
        "sy": 993,
        "sw": 207,
        "sh": 180
      },
      "180_fx": {
        "sx": 1832,
        "sy": 1040,
        "sw": 207,
        "sh": 180
      },
      "270": {
        "sx": 1179,
        "sy": 904,
        "sw": 180,
        "sh": 207
      },
      "270_fx": {
        "sx": 127,
        "sy": 976,
        "sw": 180,
        "sh": 207
      }
    }
  },
  "p1_depth": {
    "id": "p1_depth",
    "label": "Kolanko P1 2.5D",
    "group": "PLAN 1",
    "defaultLayer": "plan1",
    "atlas": "kitbash_pipes",
    "defaultW": 171,
    "defaultH": 186,
    "frames": {
      "0": {
        "sx": 1129,
        "sy": 1324,
        "sw": 171,
        "sh": 186
      },
      "0_fx": {
        "sx": 4,
        "sy": 1396,
        "sw": 171,
        "sh": 186
      },
      "90": {
        "sx": 1479,
        "sy": 1586,
        "sw": 186,
        "sh": 171
      },
      "90_fx": {
        "sx": 1669,
        "sy": 1624,
        "sw": 186,
        "sh": 171
      },
      "180": {
        "sx": 1304,
        "sy": 1455,
        "sw": 171,
        "sh": 186
      },
      "180_fx": {
        "sx": 622,
        "sy": 1477,
        "sw": 171,
        "sh": 186
      },
      "270": {
        "sx": 529,
        "sy": 1667,
        "sw": 186,
        "sh": 171
      },
      "270_fx": {
        "sx": 972,
        "sy": 1704,
        "sw": 186,
        "sh": 171
      }
    }
  },
  "p1_ruptured": {
    "id": "p1_ruptured",
    "label": "Zerwana Rura P1",
    "group": "PLAN 1",
    "defaultLayer": "plan1",
    "atlas": "kitbash_pipes",
    "defaultW": 224,
    "defaultH": 119,
    "frames": {
      "0": {
        "sx": 127,
        "sy": 853,
        "sw": 224,
        "sh": 119
      },
      "0_fx": {
        "sx": 355,
        "sy": 857,
        "sw": 224,
        "sh": 119
      },
      "90": {
        "sx": 1621,
        "sy": 642,
        "sw": 119,
        "sh": 224
      },
      "90_fx": {
        "sx": 1744,
        "sy": 642,
        "sw": 119,
        "sh": 224
      },
      "180": {
        "sx": 583,
        "sy": 857,
        "sw": 224,
        "sh": 119
      },
      "180_fx": {
        "sx": 1621,
        "sy": 870,
        "sw": 224,
        "sh": 119
      },
      "270": {
        "sx": 1867,
        "sy": 812,
        "sw": 119,
        "sh": 224
      },
      "270_fx": {
        "sx": 4,
        "sy": 853,
        "sw": 119,
        "sh": 224
      }
    }
  },
  "p1_valve_off": {
    "id": "p1_valve_off",
    "label": "Zawor OFF",
    "group": "PLAN 1",
    "defaultLayer": "plan1",
    "atlas": "kitbash_pipes",
    "defaultW": 205,
    "defaultH": 196,
    "frames": {
      "0": {
        "sx": 1763,
        "sy": 1224,
        "sw": 205,
        "sh": 196
      },
      "0_fx": {
        "sx": 1333,
        "sy": 1255,
        "sw": 205,
        "sh": 196
      },
      "90": {
        "sx": 1363,
        "sy": 1046,
        "sw": 196,
        "sh": 205
      },
      "90_fx": {
        "sx": 733,
        "sy": 1068,
        "sw": 196,
        "sh": 205
      },
      "180": {
        "sx": 711,
        "sy": 1277,
        "sw": 205,
        "sh": 196
      },
      "180_fx": {
        "sx": 920,
        "sy": 1324,
        "sw": 205,
        "sh": 196
      },
      "270": {
        "sx": 933,
        "sy": 1115,
        "sw": 196,
        "sh": 205
      },
      "270_fx": {
        "sx": 1133,
        "sy": 1115,
        "sw": 196,
        "sh": 205
      }
    }
  },
  "p1_valve_on": {
    "id": "p1_valve_on",
    "label": "Zawor ON",
    "group": "PLAN 1",
    "defaultLayer": "plan1",
    "atlas": "kitbash_pipes",
    "defaultW": 205,
    "defaultH": 196,
    "frames": {
      "0": {
        "sx": 204,
        "sy": 1373,
        "sw": 205,
        "sh": 196
      },
      "0_fx": {
        "sx": 413,
        "sy": 1373,
        "sw": 205,
        "sh": 196
      },
      "90": {
        "sx": 311,
        "sy": 1164,
        "sw": 196,
        "sh": 205
      },
      "90_fx": {
        "sx": 511,
        "sy": 1164,
        "sw": 196,
        "sh": 205
      },
      "180": {
        "sx": 1542,
        "sy": 1386,
        "sw": 205,
        "sh": 196
      },
      "180_fx": {
        "sx": 1751,
        "sy": 1424,
        "sw": 205,
        "sh": 196
      },
      "270": {
        "sx": 1563,
        "sy": 1177,
        "sw": 196,
        "sh": 205
      },
      "270_fx": {
        "sx": 4,
        "sy": 1187,
        "sw": 196,
        "sh": 205
      }
    }
  },
  "p2_pipe_h": {
    "id": "p2_pipe_h",
    "label": "Rura P2 Pozioma",
    "group": "PLAN 2",
    "defaultLayer": "plan2",
    "atlas": "kitbash_pipes",
    "defaultW": 508,
    "defaultH": 93,
    "frames": {
      "0": {
        "sx": 500,
        "sy": 252,
        "sw": 508,
        "sh": 93
      },
      "0_fx": {
        "sx": 1012,
        "sy": 252,
        "sw": 508,
        "sh": 93
      },
      "90": {
        "sx": 1534,
        "sy": 4,
        "sw": 93,
        "sh": 508
      },
      "90_fx": {
        "sx": 1631,
        "sy": 4,
        "sw": 93,
        "sh": 508
      },
      "180": {
        "sx": 500,
        "sy": 349,
        "sw": 508,
        "sh": 93
      },
      "180_fx": {
        "sx": 1012,
        "sy": 349,
        "sw": 508,
        "sh": 93
      },
      "270": {
        "sx": 1728,
        "sy": 4,
        "sw": 93,
        "sh": 508
      },
      "270_fx": {
        "sx": 1825,
        "sy": 4,
        "sw": 93,
        "sh": 508
      }
    }
  },
  "p2_pipe_v": {
    "id": "p2_pipe_v",
    "label": "Rura P2 Pionowa",
    "group": "PLAN 2",
    "defaultLayer": "plan2",
    "atlas": "kitbash_pipes",
    "defaultW": 99,
    "defaultH": 400,
    "frames": {
      "0": {
        "sx": 1922,
        "sy": 4,
        "sw": 99,
        "sh": 400
      },
      "0_fx": {
        "sx": 1922,
        "sy": 408,
        "sw": 99,
        "sh": 400
      },
      "90": {
        "sx": 4,
        "sy": 647,
        "sw": 400,
        "sh": 99
      },
      "90_fx": {
        "sx": 1004,
        "sy": 698,
        "sw": 400,
        "sh": 99
      },
      "180": {
        "sx": 1415,
        "sy": 642,
        "sw": 99,
        "sh": 400
      },
      "180_fx": {
        "sx": 1518,
        "sy": 642,
        "sw": 99,
        "sh": 400
      },
      "270": {
        "sx": 4,
        "sy": 750,
        "sw": 400,
        "sh": 99
      },
      "270_fx": {
        "sx": 1004,
        "sy": 801,
        "sw": 400,
        "sh": 99
      }
    }
  },
  "p2_elbow": {
    "id": "p2_elbow",
    "label": "Kolanko P2 90",
    "group": "PLAN 2",
    "defaultLayer": "plan2",
    "atlas": "kitbash_pipes",
    "defaultW": 171,
    "defaultH": 186,
    "frames": {
      "0": {
        "sx": 1129,
        "sy": 1514,
        "sw": 171,
        "sh": 186
      },
      "0_fx": {
        "sx": 797,
        "sy": 1524,
        "sw": 171,
        "sh": 186
      },
      "90": {
        "sx": 1162,
        "sy": 1704,
        "sw": 186,
        "sh": 171
      },
      "90_fx": {
        "sx": 719,
        "sy": 1714,
        "sw": 186,
        "sh": 171
      },
      "180": {
        "sx": 179,
        "sy": 1573,
        "sw": 171,
        "sh": 186
      },
      "180_fx": {
        "sx": 354,
        "sy": 1573,
        "sw": 171,
        "sh": 186
      },
      "270": {
        "sx": 1352,
        "sy": 1761,
        "sw": 186,
        "sh": 171
      },
      "270_fx": {
        "sx": 4,
        "sy": 1763,
        "sw": 186,
        "sh": 171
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
