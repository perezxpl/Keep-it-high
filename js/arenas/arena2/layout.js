// =========================================================================
// ARENAS/ARENA2/LAYOUT.JS - TOKSYCZNY LABIRYNT V8 (2.5D // 4000x2400 PX)
// Dwuplanowa geometria v8 pod postac 70 px: 20 odcinkow Planu 2 (48 px, 0 kolizji),
// 10 nitek rur Planu 1 (56 px) z 6 przelotami 160 px, 4 lamane kanaly tunelowe 200 px
// (scianka 32 px, przeswit 136 px), 5 zaworow-oslon V1-V5 oraz 8 bezpiecznych spawnow.
// =========================================================================

function makeSolidRect({ id, name = null, kind = 'pipe', x, y, w, h, isCover = false, extra = null }) {
  const rect = {
    id,
    name: name || id,
    type: isCover ? 'industrial_cover' : (kind || 'labyrinth_solid'),
    x,
    y,
    w,
    h,
    width: w,
    height: h,
    thickness: h,
    kind,
    solid: true,
    isPlatform: true,
    isGround: true,
    isWall: false,
    oneWay: false,
    dropThrough: false,
    isDropThrough: false,
    allowDropThrough: false,
    blocksMovement: true,
    blocksBullets: true,
    blocksCeiling: true,
    blocksFire: true,
    isCover: !!isCover,
    intact: true,
    indestructible: true,
    color: 'transparent'
  };
  if (extra) Object.assign(rect, extra);
  return rect;
}

// =========================================================================
// 1. DANE WIZUALNE I STRUKTURALNE LABIRYNTU V8 (ARENA_2_LABYRINTH_V8)
// =========================================================================

const V8_PLAN2_PIPES = [
  { id: 'BG-01', x: 568,  y: 120,  w: 216, h: 148, orient: 'ARCH' },
  { id: 'BG-02', x: 1784, y: 636,  w: 48,  h: 312, orient: 'V' },
  { id: 'BG-03', x: 144,  y: 296,  w: 48,  h: 836, orient: 'V' },
  { id: 'BG-04', x: 688,  y: 1132, w: 48,  h: 276, orient: 'V' },
  { id: 'BG-05', x: 1244, y: 296,  w: 48,  h: 1012, orient: 'V' },
  { id: 'BG-06', x: 1788, y: 800,  w: 216, h: 148, orient: 'ARCH' },
  { id: 'BG-07', x: 2444, y: 976,  w: 48,  h: 336, orient: 'V' },
  { id: 'BG-08', x: 2104, y: 1636, w: 48,  h: 484, orient: 'V' },
  { id: 'BG-09', x: 2548, y: 1724, w: 132, h: 48,  orient: 'H' },
  { id: 'BG-10', x: 2884, y: 0,    w: 48,  h: 340, orient: 'V' },
  { id: 'BG-11', x: 3308, y: 220,  w: 216, h: 148, orient: 'ARCH' },
  { id: 'BG-12', x: 3784, y: 696,  w: 48,  h: 1624, orient: 'V' },
  { id: 'BG-13', x: 3008, y: 1116, w: 48,  h: 124, orient: 'V' },
  { id: 'BG-14', x: 2964, y: 1440, w: 48,  h: 240, orient: 'V' },
  { id: 'BG-15', x: 3292, y: 2024, w: 216, h: 48,  orient: 'H' },
  { id: 'BG-16', x: 2964, y: 2076, w: 48,  h: 244, orient: 'V' },
  { id: 'BG-17', x: 588,  y: 1516, w: 216, h: 132, orient: 'ARCH' },
  { id: 'BG-18', x: 468,  y: 1936, w: 48,  h: 184, orient: 'V' },
  { id: 'BG-19', x: 904,  y: 1936, w: 48,  h: 184, orient: 'V' },
  { id: 'BG-20', x: 2008, y: 0,    w: 48,  h: 180, orient: 'V' }
];

const V8_PLAN1_PIPES = [
  { id: 'FLOOR', x: 0, y: 2327, w: 4000, h: 80, kind: 'floor' },

  // Nitka T-01
  { id: 'P01-H1', x: 0,    y: 240,  w: 540, h: 56,  kind: 'pipe_h' },
  { id: 'P01-H2', x: 812,  y: 240,  w: 668, h: 56,  kind: 'pipe_h' },
  { id: 'P01-V1', x: 1480, y: 296,  w: 56,  h: 284, kind: 'pipe_v' },
  { id: 'P01-H3', x: 1536, y: 580,  w: 244, h: 56,  kind: 'pipe_h' },

  // Nitka T-02
  { id: 'P02-H1', x: 196,  y: 1104, w: 464, h: 56,  kind: 'pipe_h' },
  { id: 'P02-H2', x: 740,  y: 1380, w: 220, h: 56,  kind: 'pipe_h' },

  // Nitka T-03
  { id: 'P03-H1', x: 1296, y: 920,  w: 464, h: 56,  kind: 'pipe_h' },
  { id: 'P03-H2', x: 2032, y: 920,  w: 408, h: 56,  kind: 'pipe_h' },

  // Nitka T-04
  { id: 'P04-H1', x: 1376, y: 1280, w: 444, h: 56,  kind: 'pipe_h' },
  { id: 'P04-V1', x: 1820, y: 1336, w: 56,  h: 244, kind: 'pipe_v' },
  { id: 'P04-H2', x: 1876, y: 1580, w: 224, h: 56,  kind: 'pipe_h' },

  // Nitka T-05
  { id: 'P05-H1', x: 2260, y: 1284, w: 180, h: 56,  kind: 'pipe_h' },
  { id: 'P05-V1', x: 2204, y: 1340, w: 56,  h: 380, kind: 'pipe_v' },
  { id: 'P05-H2', x: 2260, y: 1720, w: 260, h: 56,  kind: 'pipe_h' },

  // Nitka T-06
  { id: 'P06-H1', x: 2936, y: 340,  w: 344, h: 56,  kind: 'pipe_h' },
  { id: 'P06-H2', x: 3552, y: 340,  w: 228, h: 56,  kind: 'pipe_h' },
  { id: 'P06-V1', x: 3780, y: 396,  w: 56,  h: 244, kind: 'pipe_v' },

  // Nitka T-07
  { id: 'P07-H1', x: 3060, y: 1060, w: 720, h: 56,  kind: 'pipe_h' },

  // Nitka T-08
  { id: 'P08-H1', x: 3016, y: 1680, w: 464, h: 56,  kind: 'pipe_h' },
  { id: 'P08-V1', x: 3480, y: 1736, w: 56,  h: 284, kind: 'pipe_v' },
  { id: 'P08-H2', x: 3536, y: 2020, w: 244, h: 56,  kind: 'pipe_h' },
  { id: 'P08-H3', x: 3016, y: 2020, w: 248, h: 56,  kind: 'pipe_h' },

  // Nitka T-09
  { id: 'P09-H1', x: 420,  y: 1620, w: 140, h: 56,  kind: 'pipe_h' },
  { id: 'P09-H2', x: 832,  y: 1620, w: 128, h: 56,  kind: 'pipe_h' },
  { id: 'P09-H3', x: 520,  y: 1880, w: 380, h: 56,  kind: 'pipe_h' },

  // Nitka T-10
  { id: 'P10-H1', x: 2060, y: 180,  w: 400, h: 56,  kind: 'pipe_h' },
  { id: 'P10-V1', x: 2460, y: 236,  w: 56,  h: 104, kind: 'pipe_v' }
];

const V8_FITTINGS = [
  // T-01
  { id: 'D-01A', kind: 'depth_bend', dir: 'BG_R', x: 540,  y: 240,  w: 56, h: 56 },
  { id: 'D-01B', kind: 'depth_bend', dir: 'BG_L', x: 756,  y: 240,  w: 56, h: 56 },
  { id: 'E-01A', kind: 'elbow',      dir: 'TR',   x: 1480, y: 240,  w: 56, h: 56 },
  { id: 'E-01B', kind: 'elbow',      dir: 'BL',   x: 1480, y: 580,  w: 56, h: 56 },
  { id: 'D-01C', kind: 'depth_bend', dir: 'BG_R', x: 1780, y: 580,  w: 56, h: 56 },

  // T-02
  { id: 'D-02A', kind: 'depth_bend', dir: 'BG_L', x: 140,  y: 1104, w: 56, h: 56 },
  { id: 'D-02B', kind: 'depth_bend', dir: 'BG_R', x: 660,  y: 1104, w: 56, h: 56 },
  { id: 'D-02C', kind: 'depth_bend', dir: 'BG_L', x: 684,  y: 1380, w: 56, h: 56 },

  // T-03
  { id: 'D-03A', kind: 'depth_bend', dir: 'BG_L', x: 1240, y: 920,  w: 56, h: 56 },
  { id: 'D-03B', kind: 'depth_bend', dir: 'BG_R', x: 1760, y: 920,  w: 56, h: 56 },
  { id: 'D-03C', kind: 'depth_bend', dir: 'BG_L', x: 1976, y: 920,  w: 56, h: 56 },
  { id: 'D-03D', kind: 'depth_bend', dir: 'BG_R', x: 2440, y: 920,  w: 56, h: 56 },

  // T-04
  { id: 'D-04A', kind: 'depth_bend', dir: 'BG_L', x: 1320, y: 1280, w: 56, h: 56 },
  { id: 'E-04A', kind: 'elbow',      dir: 'TR',   x: 1820, y: 1280, w: 56, h: 56 },
  { id: 'E-04B', kind: 'elbow',      dir: 'BL',   x: 1820, y: 1580, w: 56, h: 56 },
  { id: 'D-04B', kind: 'depth_bend', dir: 'BG_R', x: 2100, y: 1580, w: 56, h: 56 },

  // T-05
  { id: 'D-05A', kind: 'depth_bend', dir: 'BG_R', x: 2440, y: 1284, w: 56, h: 56 },
  { id: 'E-05A', kind: 'elbow',      dir: 'TL',   x: 2204, y: 1284, w: 56, h: 56 },
  { id: 'E-05B', kind: 'elbow',      dir: 'BR',   x: 2204, y: 1720, w: 56, h: 56 },
  { id: 'D-05B', kind: 'depth_bend', dir: 'BG_R', x: 2520, y: 1720, w: 56, h: 56 },

  // T-06
  { id: 'D-06A', kind: 'depth_bend', dir: 'BG_L', x: 2880, y: 340,  w: 56, h: 56 },
  { id: 'D-06B', kind: 'depth_bend', dir: 'BG_R', x: 3280, y: 340,  w: 56, h: 56 },
  { id: 'D-06C', kind: 'depth_bend', dir: 'BG_L', x: 3496, y: 340,  w: 56, h: 56 },
  { id: 'E-06A', kind: 'elbow',      dir: 'TR',   x: 3780, y: 340,  w: 56, h: 56 },
  { id: 'D-06D', kind: 'depth_bend', dir: 'BG_V', x: 3780, y: 640,  w: 56, h: 56 },

  // T-07
  { id: 'D-07A', kind: 'depth_bend', dir: 'BG_R', x: 3780, y: 1060, w: 56, h: 56 },
  { id: 'D-07B', kind: 'depth_bend', dir: 'BG_L', x: 3004, y: 1060, w: 56, h: 56 },

  // T-08
  { id: 'D-08A', kind: 'depth_bend', dir: 'BG_L', x: 2960, y: 1680, w: 56, h: 56 },
  { id: 'E-08A', kind: 'elbow',      dir: 'TR',   x: 3480, y: 1680, w: 56, h: 56 },
  { id: 'E-08B', kind: 'elbow',      dir: 'BL',   x: 3480, y: 2020, w: 56, h: 56 },
  { id: 'D-08B', kind: 'depth_bend', dir: 'BG_R', x: 3780, y: 2020, w: 56, h: 56 },
  { id: 'D-08C', kind: 'depth_bend', dir: 'BG_L', x: 2960, y: 2020, w: 56, h: 56 },
  { id: 'D-08D', kind: 'depth_bend', dir: 'BG_R', x: 3264, y: 2020, w: 56, h: 56 },

  // T-09
  { id: 'D-09A', kind: 'depth_bend', dir: 'BG_R', x: 560,  y: 1620, w: 56, h: 56 },
  { id: 'D-09B', kind: 'depth_bend', dir: 'BG_L', x: 776,  y: 1620, w: 56, h: 56 },
  { id: 'D-09C', kind: 'depth_bend', dir: 'BG_L', x: 464,  y: 1880, w: 56, h: 56 },
  { id: 'D-09D', kind: 'depth_bend', dir: 'BG_R', x: 900,  y: 1880, w: 56, h: 56 },

  // T-10
  { id: 'D-10A', kind: 'depth_bend', dir: 'BG_L', x: 2004, y: 180,  w: 56, h: 56 },
  { id: 'E-10A', kind: 'elbow',      dir: 'TR',   x: 2460, y: 180,  w: 56, h: 56 }
];

const V8_BREACHES = [
  { id: 'BR-01', x: 596,  y: 240,  w: 160, h: 56 },
  { id: 'BR-02', x: 716,  y: 1104, w: 244, h: 56 },
  { id: 'BR-03', x: 1816, y: 920,  w: 160, h: 56 },
  { id: 'BR-04', x: 3336, y: 340,  w: 160, h: 56 },
  { id: 'BR-05', x: 3320, y: 2020, w: 160, h: 56 },
  { id: 'BR-06', x: 616,  y: 1620, w: 160, h: 56 }
];

const V8_TUNNEL_SEGMENTS = [
  // Duct-W
  { id: 'DW-H1',  network: 'Duct-W',  shape: 'straight', orient: 'H',  x: 220,  y: 680,  w: 740, h: 200, shellThickness: 32, interiorHeight: 136, startCap: 'ruptured', endCap: 'joint',    hatch: { side: 'top',    pos: 520,  size: 160 } },
  { id: 'DW-E1',  network: 'Duct-W',  shape: 'elbow',    orient: 'TR', x: 960,  y: 680,  w: 200, h: 200, shellThickness: 32, interiorHeight: 136, startCap: 'joint',    endCap: 'joint',    hatch: null },
  { id: 'DW-V1',  network: 'Duct-W',  shape: 'straight', orient: 'V',  x: 960,  y: 880,  w: 200, h: 720, shellThickness: 32, interiorHeight: 136, startCap: 'joint',    endCap: 'joint',    hatch: { side: 'right',  pos: 1180, size: 160 } },
  { id: 'DW-E2',  network: 'Duct-W',  shape: 'elbow',    orient: 'BL', x: 960,  y: 1600, w: 200, h: 200, shellThickness: 32, interiorHeight: 136, startCap: 'joint',    endCap: 'joint',    hatch: null },
  { id: 'DW-H2',  network: 'Duct-W',  shape: 'straight', orient: 'H',  x: 1160, y: 1600, w: 560, h: 200, shellThickness: 32, interiorHeight: 136, startCap: 'joint',    endCap: 'flange',   hatch: null },

  // Duct-SW
  { id: 'DSW-V1', network: 'Duct-SW', shape: 'straight', orient: 'V',  x: 220,  y: 1460, w: 200, h: 660, shellThickness: 32, interiorHeight: 136, startCap: 'flange',   endCap: 'joint',    hatch: { side: 'right',  pos: 1740, size: 160 } },
  { id: 'DSW-E1', network: 'Duct-SW', shape: 'elbow',    orient: 'BL', x: 220,  y: 2120, w: 200, h: 200, shellThickness: 32, interiorHeight: 136, startCap: 'joint',    endCap: 'joint',    hatch: null },
  { id: 'DSW-H1', network: 'Duct-SW', shape: 'straight', orient: 'H',  x: 420,  y: 2120, w: 860, h: 200, shellThickness: 32, interiorHeight: 136, startCap: 'joint',    endCap: 'ruptured', hatch: { side: 'top',    pos: 760,  size: 160 } },

  // Duct-C
  { id: 'DC-H1',  network: 'Duct-C',  shape: 'straight', orient: 'H',  x: 1920, y: 2120, w: 760, h: 200, shellThickness: 32, interiorHeight: 136, startCap: 'flange',   endCap: 'joint',    hatch: { side: 'top',    pos: 2220, size: 160 } },
  { id: 'DC-E1',  network: 'Duct-C',  shape: 'elbow',    orient: 'BR', x: 2680, y: 2120, w: 200, h: 200, shellThickness: 32, interiorHeight: 136, startCap: 'joint',    endCap: 'joint',    hatch: null },
  { id: 'DC-V1',  network: 'Duct-C',  shape: 'straight', orient: 'V',  x: 2680, y: 1440, w: 200, h: 680, shellThickness: 32, interiorHeight: 136, startCap: 'joint',    endCap: 'joint',    hatch: { side: 'left',   pos: 1700, size: 160 } },
  { id: 'DC-E2',  network: 'Duct-C',  shape: 'elbow',    orient: 'TL', x: 2680, y: 1240, w: 200, h: 200, shellThickness: 32, interiorHeight: 136, startCap: 'joint',    endCap: 'joint',    hatch: null },
  { id: 'DC-H2',  network: 'Duct-C',  shape: 'straight', orient: 'H',  x: 2880, y: 1240, w: 860, h: 200, shellThickness: 32, interiorHeight: 136, startCap: 'joint',    endCap: 'ruptured', hatch: { side: 'bottom', pos: 3240, size: 160 } },

  // Duct-E
  { id: 'DE-H1',  network: 'Duct-E',  shape: 'straight', orient: 'H',  x: 1840, y: 340,  w: 740, h: 200, shellThickness: 32, interiorHeight: 136, startCap: 'ruptured', endCap: 'joint',    hatch: { side: 'bottom', pos: 2140, size: 160 } },
  { id: 'DE-E1',  network: 'Duct-E',  shape: 'elbow',    orient: 'TR', x: 2580, y: 340,  w: 200, h: 200, shellThickness: 32, interiorHeight: 136, startCap: 'joint',    endCap: 'joint',    hatch: null },
  { id: 'DE-V1',  network: 'Duct-E',  shape: 'straight', orient: 'V',  x: 2580, y: 540,  w: 200, h: 200, shellThickness: 32, interiorHeight: 136, startCap: 'joint',    endCap: 'joint',    hatch: null },
  { id: 'DE-E2',  network: 'Duct-E',  shape: 'elbow',    orient: 'BL', x: 2580, y: 740,  w: 200, h: 200, shellThickness: 32, interiorHeight: 136, startCap: 'joint',    endCap: 'joint',    hatch: null },
  { id: 'DE-H2',  network: 'Duct-E',  shape: 'straight', orient: 'H',  x: 2780, y: 740,  w: 940, h: 200, shellThickness: 32, interiorHeight: 136, startCap: 'joint',    endCap: 'flange',   hatch: { side: 'top',    pos: 3160, size: 160 } }
];

export const ARENA_2_LABYRINTH_V8 = {
  version: 8,
  width: 4000,
  height: 2400,
  pipeThickness: 56,
  plan2Width: 48,
  tunnelHeight: 200,
  tunnelShellThickness: 32,
  tunnelInteriorHeight: 136,
  hatchWidth: 160,
  plan2Pipes: V8_PLAN2_PIPES,
  plan1Pipes: V8_PLAN1_PIPES,
  fittings: V8_FITTINGS,
  breaches: V8_BREACHES,
  tunnelSegments: V8_TUNNEL_SEGMENTS
};

export const ARENA_2_LABYRINTH_V6 = ARENA_2_LABYRINTH_V8;

// =========================================================================
// 2. GENEROWANIE BEZSZWOWYCH BRYL KOLIZJI (ARENA_2_PLATFORMS)
// =========================================================================

const V8_MERGED_HORIZONTAL_PIPES = [
  { id: 'PIPE_01_H1', x: 0,    y: 241,  w: 605, h: 55 },
  { id: 'PIPE_01_H2', x: 756,  y: 241,  w: 670, h: 58 },
  { id: 'PIPE_01_H3', x: 1567, y: 581,  w: 269, h: 50 },
  { id: 'PIPE_02_H1', x: 140,  y: 1093, w: 580, h: 76 },
  { id: 'PIPE_02_H2', x: 680,  y: 1371, w: 280, h: 72 },
  { id: 'PIPE_03_H1', x: 1240, y: 920,  w: 576, h: 56 },
  { id: 'PIPE_03_H2', x: 1976, y: 920,  w: 520, h: 56 },
  { id: 'PIPE_04_H1', x: 1311, y: 1281, w: 448, h: 55 },
  { id: 'PIPE_04_H2', x: 1923, y: 1584, w: 233, h: 49 },
  { id: 'PIPE_05_H1', x: 2299, y: 1284, w: 197, h: 55 },
  { id: 'PIPE_05_H2', x: 2313, y: 1720, w: 263, h: 57 },
  { id: 'PIPE_06_H1', x: 2880, y: 340,  w: 456, h: 56 },
  { id: 'PIPE_06_H2', x: 3496, y: 346,  w: 238, h: 50 },
  { id: 'PIPE_07_H1', x: 3004, y: 1060, w: 832, h: 56 },
  { id: 'PIPE_08_H1', x: 2966, y: 1678, w: 453, h: 58 },
  { id: 'PIPE_08_H2', x: 3573, y: 2020, w: 263, h: 55 },
  { id: 'PIPE_08_H3', x: 2960, y: 2020, w: 360, h: 56 },
  { id: 'PIPE_09_H1', x: 420,  y: 1614, w: 201, h: 68 },
  { id: 'PIPE_09_H2', x: 776,  y: 1613, w: 209, h: 69 },
  { id: 'PIPE_09_H3', x: 464,  y: 1880, w: 523, h: 59 },
  { id: 'PIPE_10_H1', x: 2004, y: 179,  w: 399, h: 57 }
];

const V8_VERTICAL_PIPES = [
  { id: 'PIPE_01_V1', x: 1487, y: 340,  w: 50, h: 184 },
  { id: 'PIPE_04_V1', x: 1820, y: 1370, w: 58, h: 168 },
  { id: 'PIPE_05_V1', x: 2203, y: 1397, w: 60, h: 276 },
  { id: 'PIPE_06_V1', x: 3780, y: 434,  w: 53, h: 262 },
  { id: 'PIPE_08_V1', x: 3480, y: 1773, w: 54, h: 196 },
  { id: 'PIPE_10_V1', x: 2460, y: 273,  w: 55, h: 67 }
];

function makeCustomSolidPolygon({ id, customKind, arcStart = null, arcCtrl = null, arcEnd = null, arcSegments = 8, lineStart = null, lineEnd = null, lineThickness = 12, polygon }) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const pt = polygon[i];
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }
  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);
  const obj = {
    id,
    name: id,
    type: customKind === 'arc' ? 'custom_drawn_arc' : 'custom_drawn_line',
    isCustomDrawn: false,
    customKind,
    isClosedPolygon: true,
    x: minX,
    y: minY,
    w,
    h,
    width: w,
    height: h,
    thickness: lineThickness,
    lineThickness,
    solid: true,
    isPlatform: true,
    isGround: true,
    isWall: false,
    oneWay: false,
    dropThrough: false,
    isDropThrough: false,
    allowDropThrough: false,
    blocksMovement: true,
    blocksBullets: true,
    blocksCeiling: true,
    blocksFire: true,
    isCover: false,
    intact: true,
    indestructible: true,
    color: 'transparent',
    polygon,
    surfacePoints: []
  };
  if (customKind === 'arc') {
    obj.arcStart = arcStart;
    obj.arcCtrl = arcCtrl;
    obj.arcEnd = arcEnd;
    obj.arcSegments = arcSegments;
  } else if (customKind === 'line') {
    obj.lineStart = lineStart;
    obj.lineEnd = lineEnd;
  }
  return obj;
}

const V8_TUNNEL_COLLISION_RECTS = [
  { id: 'TUNNEL_DW_H1_TOP_L',   x: 220,  y: 673,  w: 303, h: 16 },
  { id: 'TUNNEL_DW_H1_TOP_R',   x: 672,  y: 673,  w: 151, h: 16 },
  { id: 'TUNNEL_DW_H1_BOT',     x: 220,  y: 864,  w: 606, h: 16 },
  { id: 'TUNNEL_DW_V1_LEFT',    x: 960,  y: 968,  w: 16,  h: 539 },
  { id: 'TUNNEL_DW_V1_RIGHT_T', x: 1155, y: 968,  w: 16,  h: 176 },
  { id: 'TUNNEL_DW_V1_RIGHT_B', x: 1155, y: 1361, w: 16,  h: 143 },
  { id: 'TUNNEL_DW_H2_TOP',     x: 1321, y: 1600, w: 399, h: 16 },
  { id: 'TUNNEL_DW_H2_BOT',     x: 1322, y: 1784, w: 398, h: 16 },
  { id: 'TUNNEL_DSW_V1_LEFT',   x: 220,  y: 1478, w: 16,  h: 530 },
  { id: 'TUNNEL_DSW_V1_RIGHT_T',x: 404,  y: 1479, w: 18,  h: 265 },
  { id: 'TUNNEL_DSW_V1_RIGHT_B',x: 404,  y: 1895, w: 16,  h: 112 },
  { id: 'TUNNEL_DSW_H1_TOP_L',  x: 560,  y: 2118, w: 288, h: 16 },
  { id: 'TUNNEL_DSW_H1_TOP_R',  x: 1008, y: 2120, w: 251, h: 16 },
  { id: 'TUNNEL_DSW_H1_BOT',    x: 554,  y: 2323, w: 724, h: 16 },
  { id: 'TUNNEL_DC_H1_TOP_L',   x: 1914, y: 2120, w: 276, h: 16 },
  { id: 'TUNNEL_DC_H1_TOP_R',   x: 2420, y: 2120, w: 184, h: 16 },
  { id: 'TUNNEL_DC_H1_BOT',     x: 1915, y: 2322, w: 684, h: 16 },
  { id: 'TUNNEL_DC_V1_LEFT_T',  x: 2679, y: 1564, w: 16,  h: 79 },
  { id: 'TUNNEL_DC_V1_LEFT_B',  x: 2680, y: 1901, w: 16,  h: 90 },
  { id: 'TUNNEL_DC_V1_RIGHT',   x: 2864, y: 1573, w: 16,  h: 414 },
  { id: 'TUNNEL_DC_H2_TOP',     x: 3009, y: 1243, w: 731, h: 16 },
  { id: 'TUNNEL_DC_H2_BOT_L',   x: 2993, y: 1418, w: 203, h: 17 },
  { id: 'TUNNEL_DC_H2_BOT_R',   x: 3418, y: 1424, w: 311, h: 16 },
  { id: 'TUNNEL_DE_H1_TOP',     x: 1832, y: 340,  w: 628, h: 16 },
  { id: 'TUNNEL_DE_H1_BOT_L',   x: 1834, y: 524,  w: 281, h: 16 },
  { id: 'TUNNEL_DE_H1_BOT_R',   x: 2315, y: 520,  w: 148, h: 16 },
  { id: 'TUNNEL_DE_H2_TOP_L',   x: 2919, y: 740,  w: 193, h: 16 },
  { id: 'TUNNEL_DE_H2_TOP_R',   x: 3360, y: 744,  w: 360, h: 16 },
  { id: 'TUNNEL_DE_H2_BOT',     x: 2944, y: 924,  w: 776, h: 16 }
];

const V8_CUSTOM_COLLISIONS = [
  makeCustomSolidPolygon({
    id: 'custom_arc_1', customKind: 'arc',
    arcStart: { x: 823, y: 679 }, arcCtrl: { x: 1151, y: 657 }, arcEnd: { x: 1171, y: 968 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 823, y: 673 }, { x: 901, y: 673 }, { x: 969, y: 683 }, { x: 1028, y: 704 }, { x: 1078, y: 736 }, { x: 1118, y: 778 }, { x: 1147, y: 831 }, { x: 1167, y: 894 }, { x: 1177, y: 968 }, { x: 1165, y: 968 }, { x: 1155, y: 897 }, { x: 1136, y: 836 }, { x: 1108, y: 785 }, { x: 1070, y: 745 }, { x: 1023, y: 715 }, { x: 966, y: 695 }, { x: 900, y: 685 }, { x: 823, y: 685 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_2', customKind: 'arc',
    arcStart: { x: 826, y: 870 }, arcCtrl: { x: 969, y: 848 }, arcEnd: { x: 960, y: 968 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 825, y: 864 }, { x: 859, y: 861 }, { x: 889, y: 862 }, { x: 914, y: 868 }, { x: 935, y: 879 }, { x: 950, y: 894 }, { x: 961, y: 915 }, { x: 966, y: 940 }, { x: 966, y: 968 }, { x: 954, y: 968 }, { x: 954, y: 941 }, { x: 949, y: 919 }, { x: 941, y: 901 }, { x: 927, y: 888 }, { x: 910, y: 879 }, { x: 887, y: 874 }, { x: 860, y: 873 }, { x: 827, y: 876 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_3', customKind: 'arc',
    arcStart: { x: 1424, y: 247 }, arcCtrl: { x: 1535, y: 239 }, arcEnd: { x: 1531, y: 340 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 1424, y: 241 }, { x: 1450, y: 241 }, { x: 1474, y: 244 }, { x: 1494, y: 251 }, { x: 1510, y: 262 }, { x: 1523, y: 276 }, { x: 1532, y: 294 }, { x: 1536, y: 316 }, { x: 1537, y: 340 }, { x: 1525, y: 340 }, { x: 1524, y: 317 }, { x: 1520, y: 298 }, { x: 1513, y: 283 }, { x: 1502, y: 271 }, { x: 1488, y: 262 }, { x: 1471, y: 256 }, { x: 1450, y: 253 }, { x: 1424, y: 253 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_4', customKind: 'arc',
    arcStart: { x: 1428, y: 296 }, arcCtrl: { x: 1496, y: 277 }, arcEnd: { x: 1487, y: 340 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 1424, y: 241 }, { x: 1450, y: 241 }, { x: 1474, y: 244 }, { x: 1494, y: 251 }, { x: 1510, y: 262 }, { x: 1523, y: 276 }, { x: 1532, y: 294 }, { x: 1536, y: 316 }, { x: 1537, y: 340 }, { x: 1481, y: 339 }, { x: 1482, y: 326 }, { x: 1481, y: 315 }, { x: 1478, y: 307 }, { x: 1473, y: 302 }, { x: 1466, y: 299 }, { x: 1457, y: 298 }, { x: 1445, y: 298 }, { x: 1430, y: 302 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_5', customKind: 'arc',
    arcStart: { x: 412, y: 2002 }, arcCtrl: { x: 408, y: 2142 }, arcEnd: { x: 563, y: 2124 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 418, y: 2002 }, { x: 419, y: 2034 }, { x: 426, y: 2060 }, { x: 436, y: 2081 }, { x: 452, y: 2098 }, { x: 471, y: 2110 }, { x: 497, y: 2117 }, { x: 527, y: 2120 }, { x: 562, y: 2118 }, { x: 564, y: 2130 }, { x: 527, y: 2132 }, { x: 494, y: 2129 }, { x: 467, y: 2121 }, { x: 444, y: 2107 }, { x: 426, y: 2088 }, { x: 414, y: 2064 }, { x: 408, y: 2035 }, { x: 406, y: 2002 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_6', customKind: 'arc',
    arcStart: { x: 228, y: 2008 }, arcCtrl: { x: 230, y: 2339 }, arcEnd: { x: 554, y: 2331 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 234, y: 2008 }, { x: 240, y: 2084 }, { x: 255, y: 2149 }, { x: 281, y: 2202 }, { x: 317, y: 2245 }, { x: 362, y: 2276 }, { x: 418, y: 2296 }, { x: 481, y: 2314 }, { x: 554, y: 2323 }, { x: 554, y: 2339 }, { x: 479, y: 2328 }, { x: 415, y: 2308 }, { x: 357, y: 2286 }, { x: 308, y: 2253 }, { x: 271, y: 2209 }, { x: 244, y: 2153 }, { x: 228, y: 2086 }, { x: 222, y: 2008 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_7', customKind: 'arc',
    arcStart: { x: 2870, y: 1987 }, arcCtrl: { x: 2879, y: 2321 }, arcEnd: { x: 2599, y: 2330 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2876, y: 1987 }, { x: 2874, y: 2066 }, { x: 2862, y: 2134 }, { x: 2840, y: 2192 }, { x: 2810, y: 2239 }, { x: 2769, y: 2275 }, { x: 2719, y: 2300 }, { x: 2660, y: 2323 }, { x: 2599, y: 2338 }, { x: 2599, y: 2322 }, { x: 2654, y: 2309 }, { x: 2715, y: 2288 }, { x: 2762, y: 2265 }, { x: 2800, y: 2231 }, { x: 2830, y: 2186 }, { x: 2850, y: 2131 }, { x: 2862, y: 2065 }, { x: 2864, y: 1987 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_9', customKind: 'arc',
    arcStart: { x: 2688, y: 1991 }, arcCtrl: { x: 2702, y: 2143 }, arcEnd: { x: 2583, y: 2126 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2694, y: 1990 }, { x: 2695, y: 2026 }, { x: 2693, y: 2057 }, { x: 2685, y: 2083 }, { x: 2673, y: 2104 }, { x: 2657, y: 2120 }, { x: 2636, y: 2130 }, { x: 2611, y: 2134 }, { x: 2582, y: 2132 }, { x: 2584, y: 2120 }, { x: 2610, y: 2122 }, { x: 2632, y: 2118 }, { x: 2650, y: 2110 }, { x: 2664, y: 2097 }, { x: 2674, y: 2079 }, { x: 2681, y: 2055 }, { x: 2683, y: 2026 }, { x: 2682, y: 1992 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_10', customKind: 'arc',
    arcStart: { x: 968, y: 1507 }, arcCtrl: { x: 964, y: 1821 }, arcEnd: { x: 1322, y: 1790 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 974, y: 1507 }, { x: 979, y: 1579 }, { x: 994, y: 1640 }, { x: 1021, y: 1690 }, { x: 1058, y: 1730 }, { x: 1107, y: 1759 }, { x: 1167, y: 1778 }, { x: 1238, y: 1786 }, { x: 1321, y: 1784 }, { x: 1323, y: 1796 }, { x: 1238, y: 1798 }, { x: 1164, y: 1790 }, { x: 1102, y: 1770 }, { x: 1051, y: 1739 }, { x: 1011, y: 1697 }, { x: 983, y: 1645 }, { x: 967, y: 1581 }, { x: 962, y: 1507 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_11', customKind: 'arc',
    arcStart: { x: 1163, y: 1497 }, arcCtrl: { x: 1155, y: 1629 }, arcEnd: { x: 1334, y: 1606 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 1169, y: 1497 }, { x: 1170, y: 1527 }, { x: 1176, y: 1551 }, { x: 1188, y: 1570 }, { x: 1205, y: 1585 }, { x: 1228, y: 1596 }, { x: 1257, y: 1602 }, { x: 1292, y: 1603 }, { x: 1333, y: 1600 }, { x: 1335, y: 1612 }, { x: 1292, y: 1615 }, { x: 1255, y: 1614 }, { x: 1224, y: 1607 }, { x: 1199, y: 1595 }, { x: 1179, y: 1578 }, { x: 1165, y: 1556 }, { x: 1158, y: 1528 }, { x: 1157, y: 1497 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_13', customKind: 'arc',
    arcStart: { x: 2209, y: 1666 }, arcCtrl: { x: 2197, y: 1792 }, arcEnd: { x: 2313, y: 1777 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2263, y: 1670 }, { x: 2262, y: 1684 }, { x: 2264, y: 1695 }, { x: 2268, y: 1704 }, { x: 2273, y: 1711 }, { x: 2281, y: 1716 }, { x: 2292, y: 1720 }, { x: 2305, y: 1721 }, { x: 2321, y: 1720 }, { x: 2314, y: 1783 }, { x: 2286, y: 1785 }, { x: 2262, y: 1782 }, { x: 2241, y: 1774 }, { x: 2225, y: 1761 }, { x: 2213, y: 1743 }, { x: 2205, y: 1721 }, { x: 2202, y: 1696 }, { x: 2203, y: 1665 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_14', customKind: 'arc',
    arcStart: { x: 2257, y: 1669 }, arcCtrl: { x: 2249, y: 1734 }, arcEnd: { x: 2322, y: 1726 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2263, y: 1670 }, { x: 2262, y: 1684 }, { x: 2264, y: 1695 }, { x: 2268, y: 1704 }, { x: 2273, y: 1711 }, { x: 2281, y: 1716 }, { x: 2292, y: 1720 }, { x: 2305, y: 1721 }, { x: 2321, y: 1720 }, { x: 2323, y: 1732 }, { x: 2305, y: 1733 }, { x: 2289, y: 1731 }, { x: 2276, y: 1727 }, { x: 2265, y: 1720 }, { x: 2257, y: 1711 }, { x: 2252, y: 1698 }, { x: 2250, y: 1684 }, { x: 2251, y: 1668 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_15', customKind: 'arc',
    arcStart: { x: 1934, y: 1633 }, arcCtrl: { x: 1827, y: 1651 }, arcEnd: { x: 1826, y: 1538 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 1935, y: 1639 }, { x: 1909, y: 1641 }, { x: 1886, y: 1640 }, { x: 1866, y: 1634 }, { x: 1850, y: 1623 }, { x: 1837, y: 1608 }, { x: 1827, y: 1588 }, { x: 1822, y: 1565 }, { x: 1820, y: 1538 }, { x: 1878, y: 1531 }, { x: 1877, y: 1546 }, { x: 1878, y: 1559 }, { x: 1882, y: 1568 }, { x: 1888, y: 1575 }, { x: 1897, y: 1581 }, { x: 1909, y: 1584 }, { x: 1925, y: 1585 }, { x: 1943, y: 1584 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_16', customKind: 'arc',
    arcStart: { x: 1944, y: 1590 }, arcCtrl: { x: 1861, y: 1600 }, arcEnd: { x: 1872, y: 1530 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 1945, y: 1596 }, { x: 1925, y: 1597 }, { x: 1907, y: 1596 }, { x: 1893, y: 1592 }, { x: 1881, y: 1585 }, { x: 1872, y: 1574 }, { x: 1867, y: 1561 }, { x: 1865, y: 1546 }, { x: 1866, y: 1529 }, { x: 1878, y: 1531 }, { x: 1877, y: 1546 }, { x: 1878, y: 1559 }, { x: 1882, y: 1568 }, { x: 1888, y: 1575 }, { x: 1897, y: 1581 }, { x: 1909, y: 1584 }, { x: 1925, y: 1585 }, { x: 1943, y: 1584 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_17', customKind: 'arc',
    arcStart: { x: 1759, y: 1336 }, arcCtrl: { x: 1836, y: 1321 }, arcEnd: { x: 1820, y: 1370 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 1746, y: 1281 }, { x: 1778, y: 1280 }, { x: 1805, y: 1282 }, { x: 1829, y: 1289 }, { x: 1848, y: 1299 }, { x: 1863, y: 1313 }, { x: 1873, y: 1332 }, { x: 1878, y: 1353 }, { x: 1879, y: 1378 }, { x: 1814, y: 1368 }, { x: 1817, y: 1358 }, { x: 1816, y: 1351 }, { x: 1814, y: 1346 }, { x: 1810, y: 1342 }, { x: 1802, y: 1340 }, { x: 1792, y: 1338 }, { x: 1777, y: 1339 }, { x: 1760, y: 1342 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_18', customKind: 'arc',
    arcStart: { x: 1747, y: 1287 }, arcCtrl: { x: 1879, y: 1275 }, arcEnd: { x: 1873, y: 1378 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 1746, y: 1281 }, { x: 1778, y: 1280 }, { x: 1805, y: 1282 }, { x: 1829, y: 1289 }, { x: 1848, y: 1299 }, { x: 1863, y: 1313 }, { x: 1873, y: 1332 }, { x: 1878, y: 1353 }, { x: 1879, y: 1378 }, { x: 1867, y: 1378 }, { x: 1866, y: 1355 }, { x: 1862, y: 1336 }, { x: 1853, y: 1321 }, { x: 1841, y: 1309 }, { x: 1824, y: 1300 }, { x: 1803, y: 1294 }, { x: 1778, y: 1292 }, { x: 1748, y: 1293 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_19', customKind: 'arc',
    arcStart: { x: 1493, y: 524 }, arcCtrl: { x: 1477, y: 639 }, arcEnd: { x: 1575, y: 631 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 1537, y: 521 }, { x: 1535, y: 539 }, { x: 1535, y: 553 }, { x: 1538, y: 564 }, { x: 1542, y: 573 }, { x: 1548, y: 578 }, { x: 1557, y: 581 }, { x: 1568, y: 583 }, { x: 1582, y: 581 }, { x: 1575, y: 637 }, { x: 1552, y: 637 }, { x: 1531, y: 633 }, { x: 1514, y: 625 }, { x: 1501, y: 612 }, { x: 1491, y: 595 }, { x: 1486, y: 575 }, { x: 1485, y: 551 }, { x: 1487, y: 523 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_20', customKind: 'arc',
    arcStart: { x: 1531, y: 520 }, arcCtrl: { x: 1518, y: 599 }, arcEnd: { x: 1583, y: 587 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 1537, y: 521 }, { x: 1535, y: 539 }, { x: 1535, y: 553 }, { x: 1538, y: 564 }, { x: 1542, y: 573 }, { x: 1548, y: 578 }, { x: 1557, y: 581 }, { x: 1568, y: 583 }, { x: 1582, y: 581 }, { x: 1584, y: 593 }, { x: 1568, y: 595 }, { x: 1554, y: 593 }, { x: 1542, y: 588 }, { x: 1533, y: 580 }, { x: 1527, y: 568 }, { x: 1523, y: 555 }, { x: 1523, y: 538 }, { x: 1525, y: 519 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_21', customKind: 'arc',
    arcStart: { x: 2456, y: 346 }, arcCtrl: { x: 2775, y: 346 }, arcEnd: { x: 2777, y: 647 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2456, y: 340 }, { x: 2532, y: 345 }, { x: 2597, y: 359 }, { x: 2654, y: 383 }, { x: 2700, y: 417 }, { x: 2736, y: 460 }, { x: 2762, y: 513 }, { x: 2777, y: 576 }, { x: 2783, y: 647 }, { x: 2771, y: 647 }, { x: 2766, y: 577 }, { x: 2751, y: 517 }, { x: 2726, y: 467 }, { x: 2692, y: 426 }, { x: 2648, y: 394 }, { x: 2594, y: 371 }, { x: 2530, y: 357 }, { x: 2456, y: 352 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_22', customKind: 'arc',
    arcStart: { x: 2463, y: 530 }, arcCtrl: { x: 2601, y: 505 }, arcEnd: { x: 2585, y: 640 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2462, y: 524 }, { x: 2495, y: 520 }, { x: 2523, y: 522 }, { x: 2547, y: 528 }, { x: 2567, y: 541 }, { x: 2581, y: 558 }, { x: 2589, y: 581 }, { x: 2593, y: 609 }, { x: 2591, y: 641 }, { x: 2579, y: 639 }, { x: 2581, y: 609 }, { x: 2578, y: 584 }, { x: 2570, y: 564 }, { x: 2558, y: 549 }, { x: 2542, y: 539 }, { x: 2521, y: 533 }, { x: 2495, y: 532 }, { x: 2464, y: 536 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_23', customKind: 'arc',
    arcStart: { x: 2775, y: 627 }, arcCtrl: { x: 2758, y: 765 }, arcEnd: { x: 2935, y: 746 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2781, y: 628 }, { x: 2780, y: 659 }, { x: 2784, y: 684 }, { x: 2794, y: 705 }, { x: 2810, y: 721 }, { x: 2832, y: 733 }, { x: 2860, y: 740 }, { x: 2894, y: 742 }, { x: 2934, y: 740 }, { x: 2936, y: 752 }, { x: 2894, y: 754 }, { x: 2858, y: 752 }, { x: 2827, y: 744 }, { x: 2803, y: 731 }, { x: 2785, y: 712 }, { x: 2773, y: 688 }, { x: 2768, y: 659 }, { x: 2769, y: 626 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_24', customKind: 'arc',
    arcStart: { x: 2585, y: 640 }, arcCtrl: { x: 2570, y: 949 }, arcEnd: { x: 2944, y: 930 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2591, y: 640 }, { x: 2593, y: 711 }, { x: 2607, y: 772 }, { x: 2633, y: 822 }, { x: 2671, y: 862 }, { x: 2721, y: 893 }, { x: 2783, y: 913 }, { x: 2857, y: 924 }, { x: 2940, y: 923 }, { x: 2938, y: 939 }, { x: 2859, y: 935 }, { x: 2780, y: 925 }, { x: 2716, y: 904 }, { x: 2663, y: 872 }, { x: 2624, y: 829 }, { x: 2596, y: 776 }, { x: 2581, y: 713 }, { x: 2579, y: 640 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_25', customKind: 'arc',
    arcStart: { x: 3734, y: 352 }, arcCtrl: { x: 3830, y: 329 }, arcEnd: { x: 3833, y: 434 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 3733, y: 346 }, { x: 3756, y: 342 }, { x: 3777, y: 343 }, { x: 3795, y: 347 }, { x: 3811, y: 356 }, { x: 3823, y: 370 }, { x: 3831, y: 387 }, { x: 3837, y: 409 }, { x: 3839, y: 434 }, { x: 3827, y: 434 }, { x: 3825, y: 411 }, { x: 3820, y: 392 }, { x: 3813, y: 377 }, { x: 3803, y: 366 }, { x: 3791, y: 358 }, { x: 3775, y: 354 }, { x: 3757, y: 354 }, { x: 3735, y: 358 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_26', customKind: 'arc',
    arcStart: { x: 3734, y: 396 }, arcCtrl: { x: 3795, y: 386 }, arcEnd: { x: 3780, y: 434 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 3733, y: 346 }, { x: 3756, y: 342 }, { x: 3777, y: 343 }, { x: 3795, y: 347 }, { x: 3811, y: 356 }, { x: 3823, y: 370 }, { x: 3831, y: 387 }, { x: 3837, y: 409 }, { x: 3839, y: 434 }, { x: 3774, y: 432 }, { x: 3777, y: 422 }, { x: 3777, y: 414 }, { x: 3775, y: 409 }, { x: 3772, y: 405 }, { x: 3767, y: 402 }, { x: 3759, y: 401 }, { x: 3748, y: 400 }, { x: 3735, y: 402 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_27', customKind: 'arc',
    arcStart: { x: 2682, y: 1567 }, arcCtrl: { x: 2691, y: 1224 }, arcEnd: { x: 3014, y: 1249 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2676, y: 1567 }, { x: 2683, y: 1486 }, { x: 2700, y: 1417 }, { x: 2728, y: 1358 }, { x: 2765, y: 1312 }, { x: 2813, y: 1277 }, { x: 2871, y: 1254 }, { x: 2938, y: 1243 }, { x: 3014, y: 1243 }, { x: 3014, y: 1255 }, { x: 2939, y: 1254 }, { x: 2874, y: 1265 }, { x: 2819, y: 1287 }, { x: 2774, y: 1320 }, { x: 2738, y: 1365 }, { x: 2712, y: 1420 }, { x: 2695, y: 1488 }, { x: 2688, y: 1567 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_28', customKind: 'arc',
    arcStart: { x: 2880, y: 1562 }, arcCtrl: { x: 2854, y: 1400 }, arcEnd: { x: 2993, y: 1424 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2865, y: 1572 }, { x: 2867, y: 1533 }, { x: 2871, y: 1492 }, { x: 2878, y: 1464 }, { x: 2891, y: 1443 }, { x: 2909, y: 1427 }, { x: 2932, y: 1418 }, { x: 2961, y: 1415 }, { x: 2994, y: 1418 }, { x: 2992, y: 1430 }, { x: 2961, y: 1427 }, { x: 2935, y: 1429 }, { x: 2915, y: 1437 }, { x: 2900, y: 1450 }, { x: 2889, y: 1469 }, { x: 2883, y: 1493 }, { x: 2882, y: 1524 }, { x: 2880, y: 1573 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_29', customKind: 'arc',
    arcStart: { x: 3486, y: 1969 }, arcCtrl: { x: 3476, y: 2077 }, arcEnd: { x: 3573, y: 2075 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 3534, y: 1961 }, { x: 3532, y: 1978 }, { x: 3533, y: 1992 }, { x: 3535, y: 2003 }, { x: 3540, y: 2011 }, { x: 3547, y: 2016 }, { x: 3556, y: 2020 }, { x: 3568, y: 2021 }, { x: 3583, y: 2020 }, { x: 3573, y: 2081 }, { x: 3550, y: 2080 }, { x: 3529, y: 2075 }, { x: 3512, y: 2066 }, { x: 3498, y: 2053 }, { x: 3488, y: 2037 }, { x: 3482, y: 2017 }, { x: 3479, y: 1994 }, { x: 3480, y: 1968 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_30', customKind: 'arc',
    arcStart: { x: 3528, y: 1960 }, arcCtrl: { x: 3515, y: 2036 }, arcEnd: { x: 3584, y: 2026 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 3534, y: 1961 }, { x: 3532, y: 1978 }, { x: 3533, y: 1992 }, { x: 3535, y: 2003 }, { x: 3540, y: 2011 }, { x: 3547, y: 2016 }, { x: 3556, y: 2020 }, { x: 3568, y: 2021 }, { x: 3583, y: 2020 }, { x: 3585, y: 2032 }, { x: 3568, y: 2033 }, { x: 3553, y: 2031 }, { x: 3541, y: 2027 }, { x: 3531, y: 2018 }, { x: 3524, y: 2007 }, { x: 3521, y: 1993 }, { x: 3520, y: 1977 }, { x: 3522, y: 1959 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_31', customKind: 'arc',
    arcStart: { x: 3419, y: 1736 }, arcCtrl: { x: 3492, y: 1721 }, arcEnd: { x: 3480, y: 1773 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 3418, y: 1678 }, { x: 3446, y: 1677 }, { x: 3470, y: 1680 }, { x: 3491, y: 1687 }, { x: 3508, y: 1697 }, { x: 3521, y: 1712 }, { x: 3530, y: 1729 }, { x: 3534, y: 1750 }, { x: 3534, y: 1774 }, { x: 3474, y: 1772 }, { x: 3476, y: 1761 }, { x: 3475, y: 1753 }, { x: 3472, y: 1747 }, { x: 3468, y: 1743 }, { x: 3460, y: 1740 }, { x: 3450, y: 1739 }, { x: 3437, y: 1739 }, { x: 3420, y: 1742 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_32', customKind: 'arc',
    arcStart: { x: 3418, y: 1684 }, arcCtrl: { x: 3536, y: 1675 }, arcEnd: { x: 3528, y: 1774 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 3418, y: 1678 }, { x: 3446, y: 1677 }, { x: 3470, y: 1680 }, { x: 3491, y: 1687 }, { x: 3508, y: 1697 }, { x: 3521, y: 1712 }, { x: 3530, y: 1729 }, { x: 3534, y: 1750 }, { x: 3534, y: 1774 }, { x: 3522, y: 1774 }, { x: 3522, y: 1751 }, { x: 3518, y: 1733 }, { x: 3511, y: 1718 }, { x: 3501, y: 1707 }, { x: 3486, y: 1698 }, { x: 3468, y: 1692 }, { x: 3445, y: 1689 }, { x: 3418, y: 1690 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_33', customKind: 'arc',
    arcStart: { x: 2263, y: 1397 }, arcCtrl: { x: 2243, y: 1324 }, arcEnd: { x: 2299, y: 1339 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2197, y: 1397 }, { x: 2197, y: 1370 }, { x: 2201, y: 1346 }, { x: 2208, y: 1326 }, { x: 2220, y: 1309 }, { x: 2235, y: 1297 }, { x: 2253, y: 1288 }, { x: 2275, y: 1284 }, { x: 2299, y: 1284 }, { x: 2297, y: 1345 }, { x: 2286, y: 1343 }, { x: 2277, y: 1343 }, { x: 2271, y: 1345 }, { x: 2267, y: 1349 }, { x: 2265, y: 1356 }, { x: 2264, y: 1366 }, { x: 2265, y: 1379 }, { x: 2269, y: 1395 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_34', customKind: 'arc',
    arcStart: { x: 2203, y: 1397 }, arcCtrl: { x: 2197, y: 1283 }, arcEnd: { x: 2299, y: 1290 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2197, y: 1397 }, { x: 2197, y: 1370 }, { x: 2201, y: 1346 }, { x: 2208, y: 1326 }, { x: 2220, y: 1309 }, { x: 2235, y: 1297 }, { x: 2253, y: 1288 }, { x: 2275, y: 1284 }, { x: 2299, y: 1284 }, { x: 2299, y: 1296 }, { x: 2276, y: 1296 }, { x: 2257, y: 1300 }, { x: 2241, y: 1307 }, { x: 2228, y: 1317 }, { x: 2219, y: 1331 }, { x: 2213, y: 1349 }, { x: 2209, y: 1371 }, { x: 2209, y: 1397 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_35', customKind: 'arc',
    arcStart: { x: 2513, y: 281 }, arcCtrl: { x: 2516, y: 174 }, arcEnd: { x: 2390, y: 185 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2507, y: 281 }, { x: 2506, y: 257 }, { x: 2501, y: 237 }, { x: 2492, y: 221 }, { x: 2480, y: 208 }, { x: 2464, y: 199 }, { x: 2444, y: 193 }, { x: 2419, y: 190 }, { x: 2391, y: 191 }, { x: 2389, y: 179 }, { x: 2420, y: 178 }, { x: 2446, y: 181 }, { x: 2469, y: 188 }, { x: 2487, y: 199 }, { x: 2502, y: 214 }, { x: 2512, y: 233 }, { x: 2518, y: 255 }, { x: 2519, y: 281 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_36', customKind: 'arc',
    arcStart: { x: 2460, y: 273 }, arcCtrl: { x: 2477, y: 212 }, arcEnd: { x: 2403, y: 236 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2454, y: 271 }, { x: 2457, y: 258 }, { x: 2457, y: 249 }, { x: 2455, y: 242 }, { x: 2451, y: 238 }, { x: 2445, y: 236 }, { x: 2435, y: 235 }, { x: 2421, y: 237 }, { x: 2405, y: 242 }, { x: 2389, y: 179 }, { x: 2420, y: 178 }, { x: 2446, y: 181 }, { x: 2469, y: 188 }, { x: 2487, y: 199 }, { x: 2502, y: 214 }, { x: 2512, y: 233 }, { x: 2518, y: 255 }, { x: 2519, y: 281 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_39', customKind: 'line',
    lineStart: { x: 3167, y: 1736 }, lineEnd: { x: 3235, y: 1736 }, lineThickness: 12,
    polygon: [ { x: 3167, y: 1736 }, { x: 3235, y: 1736 }, { x: 3235, y: 1748 }, { x: 3167, y: 1748 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_40', customKind: 'line',
    lineStart: { x: 3167, y: 1754 }, lineEnd: { x: 3171, y: 1786 }, lineThickness: 12,
    polygon: [ { x: 3161, y: 1754 }, { x: 3173, y: 1754 }, { x: 3177, y: 1786 }, { x: 3165, y: 1786 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_44', customKind: 'line',
    lineStart: { x: 3165, y: 1786 }, lineEnd: { x: 3240, y: 1790 }, lineThickness: 12,
    polygon: [ { x: 3165, y: 1786 }, { x: 3240, y: 1790 }, { x: 3240, y: 1802 }, { x: 3165, y: 1798 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_45', customKind: 'line',
    lineStart: { x: 3240, y: 1790 }, lineEnd: { x: 3235, y: 1749 }, lineThickness: 12,
    polygon: [ { x: 3229, y: 1749 }, { x: 3241, y: 1749 }, { x: 3246, y: 1790 }, { x: 3234, y: 1790 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_3', customKind: 'line',
    lineStart: { x: 1404, y: 2121 }, lineEnd: { x: 1761, y: 2125 }, lineThickness: 12,
    polygon: [ { x: 1404, y: 2121 }, { x: 1761, y: 2125 }, { x: 1761, y: 2137 }, { x: 1404, y: 2133 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_6', customKind: 'line',
    lineStart: { x: 2190, y: 2120 }, lineEnd: { x: 2238, y: 2111 }, lineThickness: 12,
    polygon: [ { x: 2190, y: 2120 }, { x: 2238, y: 2111 }, { x: 2238, y: 2123 }, { x: 2190, y: 2132 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_7', customKind: 'line',
    lineStart: { x: 1914, y: 2120 }, lineEnd: { x: 1879, y: 2113 }, lineThickness: 12,
    polygon: [ { x: 1879, y: 2113 }, { x: 1914, y: 2120 }, { x: 1914, y: 2132 }, { x: 1879, y: 2125 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_8', customKind: 'line',
    lineStart: { x: 1259, y: 2120 }, lineEnd: { x: 1300, y: 2109 }, lineThickness: 12,
    polygon: [ { x: 1259, y: 2120 }, { x: 1300, y: 2109 }, { x: 1300, y: 2121 }, { x: 1259, y: 2132 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_9', customKind: 'line',
    lineStart: { x: 761, y: 2103 }, lineEnd: { x: 796, y: 2104 }, lineThickness: 12,
    polygon: [ { x: 761, y: 2103 }, { x: 796, y: 2104 }, { x: 796, y: 2116 }, { x: 761, y: 2115 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_10', customKind: 'line',
    lineStart: { x: 556, y: 2103 }, lineEnd: { x: 654, y: 2103 }, lineThickness: 12,
    polygon: [ { x: 556, y: 2103 }, { x: 654, y: 2103 }, { x: 654, y: 2115 }, { x: 556, y: 2115 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_11', customKind: 'line',
    lineStart: { x: 422, y: 1479 }, lineEnd: { x: 453, y: 1479 }, lineThickness: 24,
    polygon: [ { x: 422, y: 1479 }, { x: 453, y: 1479 }, { x: 453, y: 1503 }, { x: 422, y: 1503 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_13', customKind: 'line',
    lineStart: { x: 220, y: 1478 }, lineEnd: { x: 197, y: 1478 }, lineThickness: 24,
    polygon: [ { x: 197, y: 1478 }, { x: 220, y: 1478 }, { x: 220, y: 1502 }, { x: 197, y: 1502 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_14', customKind: 'line',
    lineStart: { x: 523, y: 673 }, lineEnd: { x: 548, y: 657 }, lineThickness: 12,
    polygon: [ { x: 523, y: 673 }, { x: 548, y: 657 }, { x: 548, y: 669 }, { x: 523, y: 685 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_15', customKind: 'line',
    lineStart: { x: 672, y: 673 }, lineEnd: { x: 658, y: 658 }, lineThickness: 12,
    polygon: [ { x: 652, y: 658 }, { x: 664, y: 658 }, { x: 678, y: 673 }, { x: 666, y: 673 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_16', customKind: 'line',
    lineStart: { x: 1164, y: 1146 }, lineEnd: { x: 1180, y: 1193 }, lineThickness: 24,
    polygon: [ { x: 1152, y: 1146 }, { x: 1176, y: 1146 }, { x: 1192, y: 1193 }, { x: 1168, y: 1193 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_17', customKind: 'line',
    lineStart: { x: 1163, y: 1361 }, lineEnd: { x: 1180, y: 1311 }, lineThickness: 16,
    polygon: [ { x: 1172, y: 1311 }, { x: 1188, y: 1311 }, { x: 1171, y: 1361 }, { x: 1155, y: 1361 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_18', customKind: 'line',
    lineStart: { x: 2420, y: 2121 }, lineEnd: { x: 2368, y: 2106 }, lineThickness: 12,
    polygon: [ { x: 2368, y: 2106 }, { x: 2420, y: 2121 }, { x: 2420, y: 2133 }, { x: 2368, y: 2118 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_19', customKind: 'line',
    lineStart: { x: 3419, y: 1424 }, lineEnd: { x: 3359, y: 1448 }, lineThickness: 12,
    polygon: [ { x: 3359, y: 1448 }, { x: 3419, y: 1424 }, { x: 3419, y: 1436 }, { x: 3359, y: 1460 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_20', customKind: 'line',
    lineStart: { x: 3194, y: 1421 }, lineEnd: { x: 3249, y: 1445 }, lineThickness: 12,
    polygon: [ { x: 3194, y: 1421 }, { x: 3249, y: 1445 }, { x: 3249, y: 1457 }, { x: 3194, y: 1433 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_21', customKind: 'line',
    lineStart: { x: 3358, y: 743 }, lineEnd: { x: 3298, y: 727 }, lineThickness: 16,
    polygon: [ { x: 3298, y: 727 }, { x: 3358, y: 743 }, { x: 3358, y: 759 }, { x: 3298, y: 743 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_22', customKind: 'line',
    lineStart: { x: 3109, y: 742 }, lineEnd: { x: 3171, y: 730 }, lineThickness: 16,
    polygon: [ { x: 3109, y: 742 }, { x: 3171, y: 730 }, { x: 3171, y: 746 }, { x: 3109, y: 758 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_23', customKind: 'line',
    lineStart: { x: 2314, y: 520 }, lineEnd: { x: 2258, y: 542 }, lineThickness: 12,
    polygon: [ { x: 2258, y: 542 }, { x: 2314, y: 520 }, { x: 2314, y: 532 }, { x: 2258, y: 554 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_24', customKind: 'line',
    lineStart: { x: 2113, y: 525 }, lineEnd: { x: 2161, y: 543 }, lineThickness: 12,
    polygon: [ { x: 2113, y: 525 }, { x: 2161, y: 543 }, { x: 2161, y: 555 }, { x: 2113, y: 537 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_26', customKind: 'line',
    lineStart: { x: 1679, y: 1597 }, lineEnd: { x: 1691, y: 1568 }, lineThickness: 48,
    polygon: [ { x: 1667, y: 1568 }, { x: 1715, y: 1568 }, { x: 1703, y: 1597 }, { x: 1655, y: 1597 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_line_27', customKind: 'line',
    lineStart: { x: 1679, y: 1799 }, lineEnd: { x: 1691, y: 1834 }, lineThickness: 48,
    polygon: [ { x: 1655, y: 1799 }, { x: 1703, y: 1799 }, { x: 1715, y: 1834 }, { x: 1667, y: 1834 } ]
  })
];

function sampleQuadBezierPoints(a, c, b, segments = 8) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const u = 1 - t;
    pts.push({
      x: Math.round(u * u * a.x + 2 * u * t * c.x + t * t * b.x),
      y: Math.round(u * u * a.y + 2 * u * t * c.y + t * t * b.y)
    });
  }
  return pts;
}

function buildTunnelElbowZone(id, outerArcId, innerArcId) {
  const outer = V8_CUSTOM_COLLISIONS.find(c => c.id === outerArcId);
  const inner = V8_CUSTOM_COLLISIONS.find(c => c.id === innerArcId);
  const outerPts = sampleQuadBezierPoints(outer.arcStart, outer.arcCtrl, outer.arcEnd, outer.arcSegments || 8);
  const innerPts = sampleQuadBezierPoints(inner.arcStart, inner.arcCtrl, inner.arcEnd, inner.arcSegments || 8);
  const polygon = [...outerPts, ...innerPts.reverse()];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const pt = polygon[i];
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }
  return { id, minX, maxX, minY, maxY, polygon };
}

export const ARENA_2_TUNNEL_INTERIOR_ZONES = {
  rects: [
    { id: 'DW-H1',  x: 220,  y: 684,  w: 610,  h: 186 },
    { id: 'DW-V1',  x: 968,  y: 964,  w: 195,  h: 547 },
    { id: 'DW-H2',  x: 1318, y: 1608, w: 404,  h: 184 },
    { id: 'DSW-V1', x: 228,  y: 1467, w: 184,  h: 545 },
    { id: 'DSW-H1', x: 550,  y: 2124, w: 1215, h: 207 },
    { id: 'DC-H1',  x: 1879, y: 2126, w: 725,  h: 205 },
    { id: 'DC-V1',  x: 2687, y: 1558, w: 185,  h: 437 },
    { id: 'DC-H2',  x: 2990, y: 1251, w: 750,  h: 181 },
    { id: 'DE-H1',  x: 1832, y: 348,  w: 635,  h: 184 },
    { id: 'DE-H2',  x: 2919, y: 748,  w: 805,  h: 184 }
  ],
  elbows: [
    buildTunnelElbowZone('DW-E1',  'custom_arc_1',  'custom_arc_2'),
    buildTunnelElbowZone('DW-E2',  'custom_arc_10', 'custom_arc_11'),
    buildTunnelElbowZone('DSW-E1', 'custom_arc_6',  'custom_arc_5'),
    buildTunnelElbowZone('DC-E1',  'custom_arc_7',  'custom_arc_9'),
    buildTunnelElbowZone('DC-E2',  'custom_arc_27', 'custom_arc_28'),
    buildTunnelElbowZone('DE-E1',  'custom_arc_21', 'custom_arc_22'),
    buildTunnelElbowZone('DE-E2',  'custom_arc_24', 'custom_arc_23')
  ]
};

const V8_FLOOR_RECT = makeSolidRect({
  id: 'FLOOR',
  name: 'Dno Labiryntu',
  kind: 'floor',
  x: 0,
  y: 2327,
  w: 4000,
  h: 80
});

const V8_PIPE_H_RECTS = V8_MERGED_HORIZONTAL_PIPES.map((p) =>
  makeSolidRect({ id: p.id, kind: 'pipe_h', x: p.x, y: p.y, w: p.w, h: p.h })
);

const V8_PIPE_V_RECTS = V8_VERTICAL_PIPES.map((p) =>
  makeSolidRect({ id: p.id, kind: 'pipe_v', x: p.x, y: p.y, w: p.w, h: p.h })
);

const V8_TUNNEL_RECTS = V8_TUNNEL_COLLISION_RECTS.map((r) =>
  makeSolidRect({ id: r.id, kind: 'tunnel_shell', x: r.x, y: r.y, w: r.w, h: r.h })
);

export const ARENA_2_COVERS = [];

export const ARENA_2_STRUCTURES = [
  V8_FLOOR_RECT,
  ...V8_PIPE_H_RECTS,
  ...V8_PIPE_V_RECTS,
  ...V8_TUNNEL_RECTS,
  ...V8_CUSTOM_COLLISIONS
];

export const ARENA_2_PLATFORMS = [
  ...ARENA_2_STRUCTURES,
  ...ARENA_2_COVERS
];

// =========================================================================
// 3. ZAKRESY KOMPATYBILNOSCI ZACHOWANE DLA SUBSYSTEMOW I TESTOW
// =========================================================================

export const ARENA_2_BARRELS = [];

export const ARENA_2_SUPPLY = {
  x: 2240,
  y: 160,
  w: 36,
  h: 20,
  type: 'AMMO_MEDKIT',
  isAvailable: true,
  respawnTimer: 0,
  respawnDelay: 1200
};

export const ARENA_2_VALVE = {
  id: 'arena2_emergency_valve',
  x: 1480,
  y: 1232,
  w: 88,
  h: 48,
  cx: 1524,
  cy: 1256,
  hp: 0,
  maxHp: 90,
  state: 'DISABLED',
  disabled: true,
  cooldownTimer: 0,
  cooldownDuration: 15.0,
  hitFlashTimer: 0,
  wheelAngle: 0,
  wheelSpinVel: 0
};

export const ARENA_2_SLUICE_BAYS = [];
export const ARENA_2_TURBINE_ZONE = {
  centerX: 2780,
  minX: 2712,
  maxX: 2848,
  topY: 1280,
  taperY: 1350,
  bottomY: 2248
};
export const ARENA_2_EMERGENCY_BEACONS = [];
export const ARENA_2_STEAM_VENTS = [];
export const ARENA_2_SUPPORT_PILLARS = [];
export const ARENA_2_WALL_BRACKETS = [];
export const ARENA_2_SUSPENSION_CABLES = [];

// =========================================================================
// 4. KONFIGURACJA ARENY I 8 BEZPIECZNYCH SPAWNOW (KONWENCJA Y = SURFACE - 72)
// =========================================================================

export const ARENA_2_CONFIG = {
  id: 'ARENA_2',
  alias: 'ARENA_2_SECTOR_X',
  name: 'Toksyczny Labirynt',
  subtitle: 'Sektor 02 // Toksyczny Labirynt v8',
  width: 4000,
  height: 2400,
  bounds: { minX: 0, maxX: 4000, minY: 0, maxY: 2400 },
  hazardZoneY: 2600,
  abyssDeathY: 2700,
  mainDeckY: 2327,
  spawns: [
    { x: 260,  y: 240 - 72,  facing: 1 },
    { x: 170,  y: 1093 - 72, facing: 1 },
    { x: 1120, y: 240 - 72,  facing: 1 },
    { x: 1520, y: 920 - 72,  facing: 1 },
    { x: 1350, y: 2327 - 72, facing: -1 },
    { x: 3100, y: 340 - 72,  facing: -1 },
    { x: 3520, y: 740 - 72,  facing: -1 },
    { x: 3640, y: 2327 - 72, facing: -1 }
  ]
};

export const ARENA_2_SECTOR_X = ARENA_2_CONFIG;
export const ARENA_2_PANDORA = ARENA_2_CONFIG;

export const ARENA_2_HANGING_PIPES = [];

export function getActiveHangingPipes() {
  return ARENA_2_HANGING_PIPES;
}

// Aliasy wstecznej kompatybilnosci
export const ARENA_2_PANDORA_PLATFORMS = ARENA_2_PLATFORMS;
export const ARENA_CYBER_STADIUM_PLATFORMS = ARENA_2_PLATFORMS;
export const ARENA_2_PANDORA_GOALS = [];
export const ARENA_CYBER_STADIUM_GOALS = [];
export const ARENA_CYBER_STADIUM_BARRICADES = [];
export const ARENA_2_BRIDGES = [];
export const LEFT_VINE_BRIDGE_POINTS = [];
export const RIGHT_VINE_BRIDGE_POINTS = [];

export function resetArena2Bridges() {}
export function applyPandoraUpdraft() { return false; }
export function checkPandoraUpdraft() { return false; }

export const _acidFlotsam = [];
export const _submergedSkeletons = [];
