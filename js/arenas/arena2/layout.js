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
  { id: 'FLOOR', x: 0, y: 2320, w: 4000, h: 80, kind: 'floor' },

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

const V8_VALVES = [
  { id: 'V1', x: 1480, y: 1232, w: 88, h: 48, toggleCooldown: 1.5, isCover: true, targetEffect: { type: 'air_h',     dir: 1,  x: 1160, y: 1632, w: 544, h: 136 } },
  { id: 'V2', x: 520,  y: 1056, w: 88, h: 48, toggleCooldown: 1.5, isCover: true, targetEffect: { type: 'acid_drip',         x: 524,  y: 1160, w: 80,  h: 460 } },
  { id: 'V3', x: 2300, y: 1236, w: 88, h: 48, toggleCooldown: 1.5, isCover: true, targetEffect: { type: 'air_v',     dir: -1, centerX: 2780, x: 2712, y: 1280, w: 136, h: 968 } },
  { id: 'V4', x: 2220, y: 132,  w: 88, h: 48, toggleCooldown: 1.5, isCover: true, targetEffect: { type: 'air_h',     dir: -1, x: 1856, y: 372,  w: 708, h: 136 } },
  { id: 'V5', x: 3160, y: 1632, w: 88, h: 48, toggleCooldown: 1.5, isCover: true, targetEffect: { type: 'acid_drip',         x: 3164, y: 1736, w: 80,  h: 284 } }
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
  tunnelSegments: V8_TUNNEL_SEGMENTS,
  valves: V8_VALVES
};

export const ARENA_2_LABYRINTH_V6 = ARENA_2_LABYRINTH_V8;

// =========================================================================
// 2. GENEROWANIE BEZSZWOWYCH BRYL KOLIZJI (ARENA_2_PLATFORMS)
// =========================================================================

const V8_MERGED_HORIZONTAL_PIPES = [
  { id: 'PIPE_01_H1', x: 0,    y: 240,  w: 596, h: 56 },
  { id: 'PIPE_01_H2', x: 756,  y: 241,  w: 672, h: 55 },
  { id: 'PIPE_01_H3', x: 1567, y: 581,  w: 269, h: 50 },
  { id: 'PIPE_02_H1', x: 140,  y: 1104, w: 576, h: 56 },
  { id: 'PIPE_02_H2', x: 684,  y: 1380, w: 276, h: 56 },
  { id: 'PIPE_03_H1', x: 1240, y: 920,  w: 576, h: 56 },
  { id: 'PIPE_03_H2', x: 1976, y: 920,  w: 520, h: 56 },
  { id: 'PIPE_04_H1', x: 1320, y: 1281, w: 439, h: 55 },
  { id: 'PIPE_04_H2', x: 1923, y: 1584, w: 233, h: 49 },
  { id: 'PIPE_05_H1', x: 2299, y: 1284, w: 197, h: 55 },
  { id: 'PIPE_05_H2', x: 2313, y: 1720, w: 263, h: 57 },
  { id: 'PIPE_06_H1', x: 2880, y: 340,  w: 456, h: 56 },
  { id: 'PIPE_06_H2', x: 3496, y: 346,  w: 238, h: 50 },
  { id: 'PIPE_07_H1', x: 3004, y: 1060, w: 832, h: 56 },
  { id: 'PIPE_08_H1', x: 2966, y: 1678, w: 453, h: 58 },
  { id: 'PIPE_08_H2', x: 3573, y: 2020, w: 263, h: 55 },
  { id: 'PIPE_08_H3', x: 2960, y: 2020, w: 360, h: 56 },
  { id: 'PIPE_09_H1', x: 420,  y: 1620, w: 196, h: 56 },
  { id: 'PIPE_09_H2', x: 776,  y: 1620, w: 184, h: 56 },
  { id: 'PIPE_09_H3', x: 464,  y: 1880, w: 492, h: 56 },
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
  { id: 'TUNNEL_DW_H1_TOP_L',   x: 220,  y: 680,  w: 299, h: 16 },
  { id: 'TUNNEL_DW_H1_TOP_R',   x: 683,  y: 673,  w: 140, h: 16 },
  { id: 'TUNNEL_DW_H1_BOT',     x: 220,  y: 864,  w: 606, h: 16 },
  { id: 'TUNNEL_DW_V1_LEFT',    x: 960,  y: 968,  w: 16,  h: 539 },
  { id: 'TUNNEL_DW_V1_RIGHT_T', x: 1155, y: 968,  w: 16,  h: 207 },
  { id: 'TUNNEL_DW_V1_RIGHT_B', x: 1155, y: 1343, w: 16,  h: 161 },
  { id: 'TUNNEL_DW_H2_TOP',     x: 1321, y: 1600, w: 399, h: 16 },
  { id: 'TUNNEL_DW_H2_BOT',     x: 1322, y: 1784, w: 398, h: 16 },
  { id: 'TUNNEL_DSW_V1_LEFT',   x: 220,  y: 1469, w: 16,  h: 539 },
  { id: 'TUNNEL_DSW_V1_RIGHT_T',x: 404,  y: 1467, w: 16,  h: 278 },
  { id: 'TUNNEL_DSW_V1_RIGHT_B',x: 404,  y: 1895, w: 16,  h: 112 },
  { id: 'TUNNEL_DSW_H1_TOP_L',  x: 560,  y: 2118, w: 191, h: 16 },
  { id: 'TUNNEL_DSW_H1_TOP_R',  x: 922,  y: 2120, w: 358, h: 16 },
  { id: 'TUNNEL_DSW_H1_BOT',    x: 554,  y: 2304, w: 726, h: 16 },
  { id: 'TUNNEL_DC_H1_TOP_L',   x: 1920, y: 2120, w: 295, h: 16 },
  { id: 'TUNNEL_DC_H1_TOP_R',   x: 2380, y: 2120, w: 224, h: 16 },
  { id: 'TUNNEL_DC_H1_BOT',     x: 1920, y: 2304, w: 679, h: 16 },
  { id: 'TUNNEL_DC_V1_LEFT_T',  x: 2679, y: 1564, w: 17,  h: 136 },
  { id: 'TUNNEL_DC_V1_LEFT_B',  x: 2680, y: 1860, w: 18,  h: 131 },
  { id: 'TUNNEL_DC_V1_RIGHT',   x: 2864, y: 1562, w: 16,  h: 425 },
  { id: 'TUNNEL_DC_H2_TOP',     x: 3009, y: 1243, w: 731, h: 16 },
  { id: 'TUNNEL_DC_H2_BOT_L',   x: 2993, y: 1418, w: 234, h: 16 },
  { id: 'TUNNEL_DC_H2_BOT_R',   x: 3390, y: 1424, w: 345, h: 16 },
  { id: 'TUNNEL_DE_H1_TOP',     x: 1840, y: 340,  w: 620, h: 16 },
  { id: 'TUNNEL_DE_H1_BOT_L',   x: 1840, y: 524,  w: 275, h: 16 },
  { id: 'TUNNEL_DE_H1_BOT_R',   x: 2300, y: 524,  w: 163, h: 16 },
  { id: 'TUNNEL_DE_H2_TOP_L',   x: 2919, y: 740,  w: 241, h: 16 },
  { id: 'TUNNEL_DE_H2_TOP_R',   x: 3320, y: 740,  w: 400, h: 32 },
  { id: 'TUNNEL_DE_H2_BOT',     x: 2931, y: 924,  w: 789, h: 16 }
];

const V8_CUSTOM_COLLISIONS = [
  makeCustomSolidPolygon({
    id: 'custom_arc_1', customKind: 'arc',
    arcStart: { x: 823, y: 679 }, arcCtrl: { x: 1151, y: 657 }, arcEnd: { x: 1171, y: 968 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 823, y: 673 }, { x: 876, y: 674 }, { x: 924, y: 677 }, { x: 969, y: 685 }, { x: 1009, y: 698 }, { x: 1045, y: 715 }, { x: 1077, y: 737 }, { x: 1104, y: 764 }, { x: 1127, y: 796 }, { x: 1145, y: 832 }, { x: 1160, y: 873 }, { x: 1169, y: 918 }, { x: 1175, y: 968 }, { x: 1167, y: 968 }, { x: 1162, y: 919 }, { x: 1152, y: 875 }, { x: 1138, y: 835 }, { x: 1120, y: 800 }, { x: 1098, y: 769 }, { x: 1071, y: 743 }, { x: 1041, y: 722 }, { x: 1006, y: 705 }, { x: 967, y: 693 }, { x: 923, y: 685 }, { x: 875, y: 682 }, { x: 823, y: 681 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_2', customKind: 'arc',
    arcStart: { x: 826, y: 870 }, arcCtrl: { x: 969, y: 848 }, arcEnd: { x: 960, y: 968 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 825, y: 864 }, { x: 848, y: 863 }, { x: 870, y: 863 }, { x: 889, y: 864 }, { x: 906, y: 867 }, { x: 920, y: 873 }, { x: 933, y: 880 }, { x: 944, y: 890 }, { x: 953, y: 902 }, { x: 959, y: 916 }, { x: 963, y: 931 }, { x: 964, y: 949 }, { x: 964, y: 968 }, { x: 956, y: 968 }, { x: 956, y: 949 }, { x: 955, y: 933 }, { x: 951, y: 918 }, { x: 946, y: 906 }, { x: 938, y: 895 }, { x: 929, y: 887 }, { x: 917, y: 880 }, { x: 903, y: 875 }, { x: 887, y: 872 }, { x: 869, y: 871 }, { x: 849, y: 871 }, { x: 827, y: 872 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_3', customKind: 'arc',
    arcStart: { x: 1424, y: 247 }, arcCtrl: { x: 1535, y: 239 }, arcEnd: { x: 1532, y: 337 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 1424, y: 241 }, { x: 1442, y: 242 }, { x: 1458, y: 243 }, { x: 1473, y: 246 }, { x: 1487, y: 250 }, { x: 1499, y: 255 }, { x: 1509, y: 262 }, { x: 1518, y: 271 }, { x: 1525, y: 281 }, { x: 1530, y: 293 }, { x: 1534, y: 306 }, { x: 1536, y: 321 }, { x: 1536, y: 337 }, { x: 1528, y: 337 }, { x: 1528, y: 322 }, { x: 1526, y: 308 }, { x: 1523, y: 296 }, { x: 1518, y: 285 }, { x: 1512, y: 276 }, { x: 1504, y: 269 }, { x: 1495, y: 262 }, { x: 1484, y: 257 }, { x: 1471, y: 254 }, { x: 1457, y: 251 }, { x: 1442, y: 250 }, { x: 1424, y: 249 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_4', customKind: 'arc',
    arcStart: { x: 1428, y: 296 }, arcCtrl: { x: 1496, y: 277 }, arcEnd: { x: 1487, y: 340 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 1426, y: 290 }, { x: 1443, y: 287 }, { x: 1457, y: 286 }, { x: 1470, y: 288 }, { x: 1480, y: 293 }, { x: 1488, y: 301 }, { x: 1493, y: 312 }, { x: 1494, y: 325 }, { x: 1493, y: 341 }, { x: 1481, y: 339 }, { x: 1482, y: 326 }, { x: 1481, y: 315 }, { x: 1478, y: 307 }, { x: 1473, y: 302 }, { x: 1466, y: 299 }, { x: 1457, y: 298 }, { x: 1445, y: 298 }, { x: 1430, y: 302 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_5', customKind: 'arc',
    arcStart: { x: 416, y: 2002 }, arcCtrl: { x: 408, y: 2142 }, arcEnd: { x: 563, y: 2124 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 420, y: 2002 }, { x: 420, y: 2024 }, { x: 422, y: 2044 }, { x: 426, y: 2061 }, { x: 432, y: 2076 }, { x: 441, y: 2089 }, { x: 451, y: 2099 }, { x: 464, y: 2108 }, { x: 479, y: 2118 }, { x: 496, y: 2122 }, { x: 516, y: 2122 }, { x: 538, y: 2122 }, { x: 563, y: 2120 }, { x: 563, y: 2128 }, { x: 538, y: 2130 }, { x: 516, y: 2130 }, { x: 495, y: 2127 }, { x: 476, y: 2122 }, { x: 460, y: 2115 }, { x: 446, y: 2106 }, { x: 435, y: 2094 }, { x: 425, y: 2080 }, { x: 418, y: 2063 }, { x: 414, y: 2045 }, { x: 412, y: 2024 }, { x: 412, y: 2002 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_6', customKind: 'arc',
    arcStart: { x: 220, y: 2008 }, arcCtrl: { x: 230, y: 2339 }, arcEnd: { x: 562, y: 2310 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 224, y: 2008 }, { x: 228, y: 2060 }, { x: 236, y: 2107 }, { x: 249, y: 2150 }, { x: 266, y: 2187 }, { x: 287, y: 2219 }, { x: 313, y: 2246 }, { x: 343, y: 2268 }, { x: 378, y: 2304 }, { x: 417, y: 2316 }, { x: 461, y: 2306 }, { x: 509, y: 2308 }, { x: 562, y: 2306 }, { x: 562, y: 2314 }, { x: 509, y: 2316 }, { x: 460, y: 2314 }, { x: 415, y: 2306 }, { x: 375, y: 2293 }, { x: 339, y: 2275 }, { x: 308, y: 2252 }, { x: 281, y: 2224 }, { x: 259, y: 2191 }, { x: 241, y: 2152 }, { x: 228, y: 2109 }, { x: 220, y: 2061 }, { x: 216, y: 2008 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_7', customKind: 'arc',
    arcStart: { x: 2870, y: 1988 }, arcCtrl: { x: 2879, y: 2321 }, arcEnd: { x: 2592, y: 2310 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2876, y: 1988 }, { x: 2874, y: 2066 }, { x: 2862, y: 2135 }, { x: 2840, y: 2192 }, { x: 2810, y: 2239 }, { x: 2769, y: 2275 }, { x: 2719, y: 2300 }, { x: 2660, y: 2313 }, { x: 2592, y: 2316 }, { x: 2592, y: 2304 }, { x: 2658, y: 2301 }, { x: 2715, y: 2288 }, { x: 2762, y: 2265 }, { x: 2800, y: 2231 }, { x: 2830, y: 2187 }, { x: 2850, y: 2131 }, { x: 2862, y: 2065 }, { x: 2864, y: 1988 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_9', customKind: 'arc',
    arcStart: { x: 2680, y: 1991 }, arcCtrl: { x: 2702, y: 2143 }, arcEnd: { x: 2583, y: 2126 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2684, y: 1990 }, { x: 2687, y: 2015 }, { x: 2687, y: 2037 }, { x: 2686, y: 2057 }, { x: 2683, y: 2075 }, { x: 2678, y: 2090 }, { x: 2670, y: 2103 }, { x: 2660, y: 2114 }, { x: 2649, y: 2120 }, { x: 2635, y: 2126 }, { x: 2619, y: 2131 }, { x: 2602, y: 2132 }, { x: 2582, y: 2130 }, { x: 2584, y: 2122 }, { x: 2602, y: 2124 }, { x: 2618, y: 2123 }, { x: 2633, y: 2120 }, { x: 2645, y: 2115 }, { x: 2655, y: 2108 }, { x: 2664, y: 2098 }, { x: 2670, y: 2087 }, { x: 2675, y: 2073 }, { x: 2678, y: 2056 }, { x: 2679, y: 2037 }, { x: 2679, y: 2015 }, { x: 2676, y: 1992 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_10', customKind: 'arc',
    arcStart: { x: 960, y: 1507 }, arcCtrl: { x: 964, y: 1821 }, arcEnd: { x: 1322, y: 1790 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 964, y: 1507 }, { x: 967, y: 1556 }, { x: 975, y: 1601 }, { x: 988, y: 1641 }, { x: 1005, y: 1676 }, { x: 1028, y: 1706 }, { x: 1055, y: 1732 }, { x: 1087, y: 1752 }, { x: 1124, y: 1784 }, { x: 1166, y: 1795 }, { x: 1213, y: 1787 }, { x: 1265, y: 1789 }, { x: 1322, y: 1786 }, { x: 1322, y: 1794 }, { x: 1265, y: 1797 }, { x: 1212, y: 1795 }, { x: 1164, y: 1788 }, { x: 1121, y: 1776 }, { x: 1083, y: 1759 }, { x: 1050, y: 1738 }, { x: 1022, y: 1711 }, { x: 999, y: 1680 }, { x: 980, y: 1644 }, { x: 967, y: 1603 }, { x: 959, y: 1557 }, { x: 956, y: 1507 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_11', customKind: 'arc',
    arcStart: { x: 1169, y: 1497 }, arcCtrl: { x: 1155, y: 1629 }, arcEnd: { x: 1334, y: 1606 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 1173, y: 1497 }, { x: 1172, y: 1518 }, { x: 1174, y: 1536 }, { x: 1178, y: 1552 }, { x: 1185, y: 1566 }, { x: 1194, y: 1577 }, { x: 1205, y: 1587 }, { x: 1220, y: 1595 }, { x: 1237, y: 1600 }, { x: 1257, y: 1604 }, { x: 1280, y: 1605 }, { x: 1305, y: 1605 }, { x: 1333, y: 1602 }, { x: 1335, y: 1610 }, { x: 1306, y: 1613 }, { x: 1280, y: 1613 }, { x: 1256, y: 1612 }, { x: 1235, y: 1608 }, { x: 1217, y: 1602 }, { x: 1201, y: 1594 }, { x: 1188, y: 1583 }, { x: 1178, y: 1570 }, { x: 1170, y: 1555 }, { x: 1166, y: 1537 }, { x: 1164, y: 1518 }, { x: 1165, y: 1497 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_13', customKind: 'arc',
    arcStart: { x: 2203, y: 1666 }, arcCtrl: { x: 2197, y: 1792 }, arcEnd: { x: 2313, y: 1777 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2209, y: 1666 }, { x: 2209, y: 1695 }, { x: 2213, y: 1719 }, { x: 2221, y: 1738 }, { x: 2232, y: 1753 }, { x: 2246, y: 1763 }, { x: 2264, y: 1770 }, { x: 2286, y: 1773 }, { x: 2312, y: 1771 }, { x: 2314, y: 1783 }, { x: 2286, y: 1785 }, { x: 2261, y: 1782 }, { x: 2240, y: 1774 }, { x: 2223, y: 1761 }, { x: 2210, y: 1744 }, { x: 2202, y: 1722 }, { x: 2197, y: 1696 }, { x: 2197, y: 1666 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_14', customKind: 'arc',
    arcStart: { x: 2261, y: 1669 }, arcCtrl: { x: 2249, y: 1734 }, arcEnd: { x: 2322, y: 1726 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2265, y: 1670 }, { x: 2264, y: 1680 }, { x: 2263, y: 1688 }, { x: 2264, y: 1696 }, { x: 2266, y: 1703 }, { x: 2269, y: 1708 }, { x: 2273, y: 1713 }, { x: 2278, y: 1717 }, { x: 2284, y: 1720 }, { x: 2292, y: 1723 }, { x: 2300, y: 1723 }, { x: 2310, y: 1723 }, { x: 2322, y: 1722 }, { x: 2322, y: 1730 }, { x: 2311, y: 1731 }, { x: 2300, y: 1731 }, { x: 2290, y: 1729 }, { x: 2281, y: 1727 }, { x: 2274, y: 1723 }, { x: 2268, y: 1719 }, { x: 2262, y: 1713 }, { x: 2259, y: 1706 }, { x: 2256, y: 1698 }, { x: 2255, y: 1689 }, { x: 2256, y: 1679 }, { x: 2257, y: 1668 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_15', customKind: 'arc',
    arcStart: { x: 1934, y: 1633 }, arcCtrl: { x: 1827, y: 1651 }, arcEnd: { x: 1820, y: 1538 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 1935, y: 1639 }, { x: 1909, y: 1641 }, { x: 1886, y: 1640 }, { x: 1865, y: 1634 }, { x: 1848, y: 1623 }, { x: 1834, y: 1608 }, { x: 1824, y: 1589 }, { x: 1817, y: 1565 }, { x: 1814, y: 1538 }, { x: 1826, y: 1538 }, { x: 1829, y: 1563 }, { x: 1835, y: 1584 }, { x: 1844, y: 1601 }, { x: 1856, y: 1614 }, { x: 1870, y: 1623 }, { x: 1888, y: 1628 }, { x: 1909, y: 1629 }, { x: 1933, y: 1627 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_16', customKind: 'arc',
    arcStart: { x: 1944, y: 1590 }, arcCtrl: { x: 1861, y: 1600 }, arcEnd: { x: 1879, y: 1530 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 1944, y: 1592 }, { x: 1931, y: 1595 }, { x: 1919, y: 1595 }, { x: 1908, y: 1594 }, { x: 1899, y: 1592 }, { x: 1890, y: 1588 }, { x: 1884, y: 1583 }, { x: 1878, y: 1577 }, { x: 1874, y: 1569 }, { x: 1872, y: 1561 }, { x: 1872, y: 1551 }, { x: 1873, y: 1541 }, { x: 1875, y: 1529 }, { x: 1883, y: 1531 }, { x: 1881, y: 1542 }, { x: 1880, y: 1551 }, { x: 1880, y: 1559 }, { x: 1882, y: 1566 }, { x: 1885, y: 1572 }, { x: 1889, y: 1577 }, { x: 1894, y: 1581 }, { x: 1901, y: 1584 }, { x: 1909, y: 1586 }, { x: 1919, y: 1587 }, { x: 1931, y: 1587 }, { x: 1944, y: 1584 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_17', customKind: 'arc',
    arcStart: { x: 1759, y: 1336 }, arcCtrl: { x: 1836, y: 1321 }, arcEnd: { x: 1820, y: 1370 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 1758, y: 1330 }, { x: 1776, y: 1327 }, { x: 1792, y: 1327 }, { x: 1805, y: 1328 }, { x: 1816, y: 1332 }, { x: 1824, y: 1339 }, { x: 1828, y: 1348 }, { x: 1829, y: 1359 }, { x: 1826, y: 1372 }, { x: 1814, y: 1368 }, { x: 1817, y: 1358 }, { x: 1816, y: 1351 }, { x: 1814, y: 1346 }, { x: 1810, y: 1342 }, { x: 1802, y: 1340 }, { x: 1792, y: 1338 }, { x: 1777, y: 1339 }, { x: 1760, y: 1342 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_18', customKind: 'arc',
    arcStart: { x: 1747, y: 1287 }, arcCtrl: { x: 1879, y: 1275 }, arcEnd: { x: 1873, y: 1378 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 1747, y: 1281 }, { x: 1768, y: 1282 }, { x: 1787, y: 1282 }, { x: 1805, y: 1284 }, { x: 1821, y: 1288 }, { x: 1835, y: 1293 }, { x: 1847, y: 1301 }, { x: 1857, y: 1309 }, { x: 1865, y: 1320 }, { x: 1871, y: 1332 }, { x: 1875, y: 1346 }, { x: 1877, y: 1361 }, { x: 1877, y: 1378 }, { x: 1869, y: 1378 }, { x: 1869, y: 1362 }, { x: 1867, y: 1348 }, { x: 1864, y: 1335 }, { x: 1858, y: 1324 }, { x: 1851, y: 1315 }, { x: 1842, y: 1307 }, { x: 1831, y: 1301 }, { x: 1818, y: 1296 }, { x: 1804, y: 1292 }, { x: 1787, y: 1290 }, { x: 1768, y: 1290 }, { x: 1747, y: 1289 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_19', customKind: 'arc',
    arcStart: { x: 1487, y: 524 }, arcCtrl: { x: 1477, y: 639 }, arcEnd: { x: 1575, y: 631 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 1493, y: 525 }, { x: 1492, y: 551 }, { x: 1495, y: 573 }, { x: 1500, y: 591 }, { x: 1509, y: 604 }, { x: 1520, y: 615 }, { x: 1535, y: 622 }, { x: 1553, y: 625 }, { x: 1575, y: 625 }, { x: 1575, y: 637 }, { x: 1552, y: 637 }, { x: 1531, y: 633 }, { x: 1513, y: 625 }, { x: 1499, y: 612 }, { x: 1489, y: 595 }, { x: 1483, y: 575 }, { x: 1480, y: 551 }, { x: 1481, y: 523 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_20', customKind: 'arc',
    arcStart: { x: 1535, y: 520 }, arcCtrl: { x: 1518, y: 599 }, arcEnd: { x: 1583, y: 587 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 1539, y: 521 }, { x: 1537, y: 533 }, { x: 1536, y: 544 }, { x: 1536, y: 554 }, { x: 1537, y: 562 }, { x: 1539, y: 568 }, { x: 1542, y: 574 }, { x: 1546, y: 578 }, { x: 1551, y: 581 }, { x: 1557, y: 583 }, { x: 1564, y: 584 }, { x: 1572, y: 584 }, { x: 1582, y: 583 }, { x: 1584, y: 591 }, { x: 1573, y: 592 }, { x: 1563, y: 592 }, { x: 1555, y: 591 }, { x: 1547, y: 588 }, { x: 1540, y: 584 }, { x: 1535, y: 579 }, { x: 1531, y: 572 }, { x: 1529, y: 563 }, { x: 1528, y: 554 }, { x: 1528, y: 544 }, { x: 1529, y: 532 }, { x: 1531, y: 519 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_21', customKind: 'arc',
    arcStart: { x: 2456, y: 346 }, arcCtrl: { x: 2775, y: 346 }, arcEnd: { x: 2777, y: 647 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2456, y: 340 }, { x: 2507, y: 344 }, { x: 2554, y: 350 }, { x: 2597, y: 361 }, { x: 2635, y: 376 }, { x: 2669, y: 395 }, { x: 2698, y: 418 }, { x: 2723, y: 446 }, { x: 2744, y: 478 }, { x: 2760, y: 514 }, { x: 2771, y: 554 }, { x: 2778, y: 599 }, { x: 2781, y: 647 }, { x: 2773, y: 647 }, { x: 2770, y: 599 }, { x: 2764, y: 556 }, { x: 2752, y: 517 }, { x: 2737, y: 482 }, { x: 2717, y: 451 }, { x: 2693, y: 424 }, { x: 2665, y: 402 }, { x: 2632, y: 383 }, { x: 2594, y: 369 }, { x: 2553, y: 358 }, { x: 2507, y: 352 }, { x: 2456, y: 348 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_22', customKind: 'arc',
    arcStart: { x: 2463, y: 530 }, arcCtrl: { x: 2601, y: 505 }, arcEnd: { x: 2585, y: 640 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2462, y: 524 }, { x: 2485, y: 523 }, { x: 2505, y: 522 }, { x: 2523, y: 524 }, { x: 2539, y: 527 }, { x: 2553, y: 533 }, { x: 2565, y: 542 }, { x: 2575, y: 553 }, { x: 2582, y: 566 }, { x: 2587, y: 582 }, { x: 2590, y: 599 }, { x: 2591, y: 619 }, { x: 2589, y: 640 }, { x: 2581, y: 640 }, { x: 2583, y: 619 }, { x: 2582, y: 600 }, { x: 2579, y: 583 }, { x: 2575, y: 569 }, { x: 2568, y: 558 }, { x: 2560, y: 548 }, { x: 2549, y: 540 }, { x: 2537, y: 535 }, { x: 2522, y: 531 }, { x: 2505, y: 530 }, { x: 2485, y: 531 }, { x: 2464, y: 532 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_23', customKind: 'arc',
    arcStart: { x: 2775, y: 627 }, arcCtrl: { x: 2758, y: 765 }, arcEnd: { x: 2935, y: 746 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2781, y: 628 }, { x: 2780, y: 659 }, { x: 2784, y: 684 }, { x: 2794, y: 705 }, { x: 2810, y: 721 }, { x: 2832, y: 733 }, { x: 2860, y: 740 }, { x: 2894, y: 742 }, { x: 2934, y: 740 }, { x: 2936, y: 752 }, { x: 2894, y: 754 }, { x: 2858, y: 752 }, { x: 2827, y: 744 }, { x: 2803, y: 731 }, { x: 2785, y: 712 }, { x: 2773, y: 688 }, { x: 2768, y: 659 }, { x: 2769, y: 626 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_24', customKind: 'arc',
    arcStart: { x: 2585, y: 640 }, arcCtrl: { x: 2570, y: 949 }, arcEnd: { x: 2944, y: 930 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2589, y: 640 }, { x: 2589, y: 689 }, { x: 2595, y: 733 }, { x: 2606, y: 773 }, { x: 2622, y: 808 }, { x: 2643, y: 838 }, { x: 2670, y: 864 }, { x: 2702, y: 885 }, { x: 2739, y: 924 }, { x: 2782, y: 937 }, { x: 2831, y: 923 }, { x: 2884, y: 927 }, { x: 2944, y: 926 }, { x: 2944, y: 934 }, { x: 2884, y: 935 }, { x: 2830, y: 931 }, { x: 2780, y: 923 }, { x: 2737, y: 910 }, { x: 2698, y: 892 }, { x: 2665, y: 870 }, { x: 2637, y: 843 }, { x: 2615, y: 812 }, { x: 2598, y: 775 }, { x: 2587, y: 735 }, { x: 2581, y: 689 }, { x: 2581, y: 640 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_25', customKind: 'arc',
    arcStart: { x: 3734, y: 352 }, arcCtrl: { x: 3830, y: 329 }, arcEnd: { x: 3833, y: 434 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 3733, y: 346 }, { x: 3749, y: 345 }, { x: 3763, y: 344 }, { x: 3777, y: 345 }, { x: 3789, y: 347 }, { x: 3800, y: 352 }, { x: 3809, y: 358 }, { x: 3817, y: 366 }, { x: 3824, y: 376 }, { x: 3829, y: 388 }, { x: 3833, y: 402 }, { x: 3836, y: 417 }, { x: 3837, y: 434 }, { x: 3829, y: 434 }, { x: 3828, y: 418 }, { x: 3826, y: 403 }, { x: 3822, y: 391 }, { x: 3817, y: 380 }, { x: 3811, y: 371 }, { x: 3804, y: 364 }, { x: 3796, y: 359 }, { x: 3787, y: 355 }, { x: 3776, y: 352 }, { x: 3763, y: 352 }, { x: 3750, y: 353 }, { x: 3735, y: 354 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_26', customKind: 'arc',
    arcStart: { x: 3734, y: 396 }, arcCtrl: { x: 3795, y: 386 }, arcEnd: { x: 3780, y: 434 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 3733, y: 390 }, { x: 3748, y: 388 }, { x: 3760, y: 389 }, { x: 3771, y: 391 }, { x: 3780, y: 396 }, { x: 3786, y: 403 }, { x: 3789, y: 413 }, { x: 3789, y: 424 }, { x: 3786, y: 436 }, { x: 3774, y: 432 }, { x: 3777, y: 422 }, { x: 3777, y: 414 }, { x: 3775, y: 409 }, { x: 3772, y: 405 }, { x: 3767, y: 402 }, { x: 3759, y: 401 }, { x: 3748, y: 400 }, { x: 3735, y: 402 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_27', customKind: 'arc',
    arcStart: { x: 2682, y: 1567 }, arcCtrl: { x: 2691, y: 1224 }, arcEnd: { x: 3014, y: 1249 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2678, y: 1567 }, { x: 2682, y: 1512 }, { x: 2690, y: 1462 }, { x: 2702, y: 1417 }, { x: 2719, y: 1377 }, { x: 2741, y: 1343 }, { x: 2767, y: 1313 }, { x: 2797, y: 1289 }, { x: 2832, y: 1257 }, { x: 2871, y: 1243 }, { x: 2915, y: 1247 }, { x: 2962, y: 1243 }, { x: 3014, y: 1245 }, { x: 3014, y: 1253 }, { x: 2962, y: 1251 }, { x: 2916, y: 1255 }, { x: 2873, y: 1263 }, { x: 2835, y: 1277 }, { x: 2802, y: 1295 }, { x: 2772, y: 1319 }, { x: 2747, y: 1347 }, { x: 2726, y: 1381 }, { x: 2710, y: 1420 }, { x: 2698, y: 1464 }, { x: 2690, y: 1513 }, { x: 2686, y: 1567 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_28', customKind: 'arc',
    arcStart: { x: 2880, y: 1562 }, arcCtrl: { x: 2854, y: 1400 }, arcEnd: { x: 2993, y: 1424 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2876, y: 1563 }, { x: 2873, y: 1537 }, { x: 2872, y: 1513 }, { x: 2873, y: 1492 }, { x: 2877, y: 1474 }, { x: 2883, y: 1457 }, { x: 2892, y: 1444 }, { x: 2903, y: 1433 }, { x: 2917, y: 1423 }, { x: 2933, y: 1418 }, { x: 2951, y: 1417 }, { x: 2971, y: 1417 }, { x: 2994, y: 1420 }, { x: 2992, y: 1428 }, { x: 2971, y: 1425 }, { x: 2952, y: 1425 }, { x: 2935, y: 1428 }, { x: 2920, y: 1432 }, { x: 2908, y: 1439 }, { x: 2898, y: 1449 }, { x: 2891, y: 1461 }, { x: 2885, y: 1476 }, { x: 2881, y: 1493 }, { x: 2880, y: 1513 }, { x: 2881, y: 1536 }, { x: 2884, y: 1561 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_29', customKind: 'arc',
    arcStart: { x: 3480, y: 1969 }, arcCtrl: { x: 3476, y: 2077 }, arcEnd: { x: 3573, y: 2075 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 3486, y: 1969 }, { x: 3487, y: 1994 }, { x: 3490, y: 2015 }, { x: 3497, y: 2032 }, { x: 3506, y: 2046 }, { x: 3518, y: 2056 }, { x: 3533, y: 2063 }, { x: 3551, y: 2068 }, { x: 3573, y: 2069 }, { x: 3573, y: 2081 }, { x: 3550, y: 2080 }, { x: 3529, y: 2075 }, { x: 3511, y: 2066 }, { x: 3497, y: 2053 }, { x: 3486, y: 2037 }, { x: 3479, y: 2018 }, { x: 3475, y: 1995 }, { x: 3474, y: 1969 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_30', customKind: 'arc',
    arcStart: { x: 3531, y: 1960 }, arcCtrl: { x: 3515, y: 2036 }, arcEnd: { x: 3584, y: 2026 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 3535, y: 1961 }, { x: 3533, y: 1973 }, { x: 3532, y: 1983 }, { x: 3532, y: 1992 }, { x: 3534, y: 2000 }, { x: 3536, y: 2007 }, { x: 3539, y: 2012 }, { x: 3544, y: 2016 }, { x: 3549, y: 2020 }, { x: 3556, y: 2023 }, { x: 3564, y: 2023 }, { x: 3573, y: 2023 }, { x: 3583, y: 2022 }, { x: 3585, y: 2030 }, { x: 3573, y: 2031 }, { x: 3563, y: 2031 }, { x: 3554, y: 2030 }, { x: 3546, y: 2027 }, { x: 3539, y: 2023 }, { x: 3533, y: 2017 }, { x: 3529, y: 2010 }, { x: 3526, y: 2002 }, { x: 3524, y: 1993 }, { x: 3524, y: 1983 }, { x: 3525, y: 1972 }, { x: 3527, y: 1959 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_31', customKind: 'arc',
    arcStart: { x: 3421, y: 1736 }, arcCtrl: { x: 3492, y: 1721 }, arcEnd: { x: 3480, y: 1773 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 3420, y: 1730 }, { x: 3437, y: 1727 }, { x: 3452, y: 1727 }, { x: 3464, y: 1728 }, { x: 3474, y: 1733 }, { x: 3482, y: 1740 }, { x: 3487, y: 1750 }, { x: 3488, y: 1761 }, { x: 3486, y: 1774 }, { x: 3474, y: 1772 }, { x: 3476, y: 1761 }, { x: 3475, y: 1753 }, { x: 3472, y: 1747 }, { x: 3468, y: 1743 }, { x: 3461, y: 1740 }, { x: 3451, y: 1739 }, { x: 3438, y: 1739 }, { x: 3422, y: 1742 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_32', customKind: 'arc',
    arcStart: { x: 3418, y: 1684 }, arcCtrl: { x: 3536, y: 1675 }, arcEnd: { x: 3528, y: 1774 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 3418, y: 1678 }, { x: 3446, y: 1677 }, { x: 3470, y: 1680 }, { x: 3491, y: 1687 }, { x: 3508, y: 1697 }, { x: 3521, y: 1712 }, { x: 3530, y: 1729 }, { x: 3534, y: 1750 }, { x: 3534, y: 1774 }, { x: 3522, y: 1774 }, { x: 3522, y: 1751 }, { x: 3518, y: 1733 }, { x: 3511, y: 1718 }, { x: 3501, y: 1707 }, { x: 3486, y: 1698 }, { x: 3468, y: 1692 }, { x: 3445, y: 1689 }, { x: 3418, y: 1690 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_33', customKind: 'arc',
    arcStart: { x: 2263, y: 1397 }, arcCtrl: { x: 2243, y: 1324 }, arcEnd: { x: 2299, y: 1339 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2257, y: 1399 }, { x: 2253, y: 1381 }, { x: 2252, y: 1366 }, { x: 2253, y: 1353 }, { x: 2257, y: 1343 }, { x: 2264, y: 1335 }, { x: 2275, y: 1331 }, { x: 2287, y: 1331 }, { x: 2301, y: 1333 }, { x: 2297, y: 1345 }, { x: 2286, y: 1343 }, { x: 2277, y: 1343 }, { x: 2271, y: 1345 }, { x: 2267, y: 1349 }, { x: 2265, y: 1356 }, { x: 2264, y: 1366 }, { x: 2265, y: 1379 }, { x: 2269, y: 1395 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_34', customKind: 'arc',
    arcStart: { x: 2203, y: 1397 }, arcCtrl: { x: 2197, y: 1283 }, arcEnd: { x: 2299, y: 1290 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2199, y: 1397 }, { x: 2199, y: 1379 }, { x: 2200, y: 1362 }, { x: 2203, y: 1347 }, { x: 2207, y: 1333 }, { x: 2213, y: 1321 }, { x: 2221, y: 1311 }, { x: 2230, y: 1302 }, { x: 2241, y: 1289 }, { x: 2254, y: 1284 }, { x: 2267, y: 1287 }, { x: 2283, y: 1286 }, { x: 2299, y: 1286 }, { x: 2299, y: 1294 }, { x: 2283, y: 1294 }, { x: 2269, y: 1295 }, { x: 2256, y: 1298 }, { x: 2245, y: 1302 }, { x: 2235, y: 1308 }, { x: 2227, y: 1316 }, { x: 2220, y: 1325 }, { x: 2215, y: 1336 }, { x: 2211, y: 1349 }, { x: 2208, y: 1363 }, { x: 2207, y: 1379 }, { x: 2207, y: 1397 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_35', customKind: 'arc',
    arcStart: { x: 2513, y: 281 }, arcCtrl: { x: 2516, y: 174 }, arcEnd: { x: 2390, y: 185 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2509, y: 281 }, { x: 2509, y: 264 }, { x: 2507, y: 249 }, { x: 2503, y: 236 }, { x: 2497, y: 225 }, { x: 2490, y: 215 }, { x: 2481, y: 207 }, { x: 2471, y: 200 }, { x: 2458, y: 183 }, { x: 2444, y: 179 }, { x: 2428, y: 189 }, { x: 2410, y: 188 }, { x: 2390, y: 189 }, { x: 2390, y: 181 }, { x: 2410, y: 180 }, { x: 2429, y: 181 }, { x: 2446, y: 183 }, { x: 2461, y: 187 }, { x: 2474, y: 193 }, { x: 2486, y: 200 }, { x: 2496, y: 210 }, { x: 2504, y: 221 }, { x: 2510, y: 233 }, { x: 2514, y: 248 }, { x: 2517, y: 264 }, { x: 2517, y: 281 } ]
  }),
  makeCustomSolidPolygon({
    id: 'custom_arc_36', customKind: 'arc',
    arcStart: { x: 2460, y: 273 }, arcCtrl: { x: 2477, y: 212 }, arcEnd: { x: 2403, y: 236 }, arcSegments: 8, lineThickness: 12,
    polygon: [ { x: 2454, y: 271 }, { x: 2457, y: 258 }, { x: 2457, y: 249 }, { x: 2455, y: 242 }, { x: 2451, y: 238 }, { x: 2445, y: 236 }, { x: 2435, y: 235 }, { x: 2421, y: 237 }, { x: 2405, y: 242 }, { x: 2401, y: 230 }, { x: 2419, y: 225 }, { x: 2434, y: 223 }, { x: 2447, y: 224 }, { x: 2458, y: 228 }, { x: 2465, y: 236 }, { x: 2469, y: 247 }, { x: 2469, y: 260 }, { x: 2466, y: 275 } ]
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
    { id: 'DW-H1',  x: 220,  y: 688,  w: 606, h: 184 },
    { id: 'DW-V1',  x: 968,  y: 968,  w: 195, h: 539 },
    { id: 'DW-H2',  x: 1321, y: 1608, w: 399, h: 184 },
    { id: 'DSW-V1', x: 228,  y: 1467, w: 184, h: 541 },
    { id: 'DSW-H1', x: 554,  y: 2126, w: 726, h: 186 },
    { id: 'DC-H1',  x: 1920, y: 2128, w: 684, h: 184 },
    { id: 'DC-V1',  x: 2687, y: 1562, w: 185, h: 429 },
    { id: 'DC-H2',  x: 2993, y: 1251, w: 747, h: 181 },
    { id: 'DE-H1',  x: 1840, y: 348,  w: 623, h: 184 },
    { id: 'DE-H2',  x: 2919, y: 748,  w: 801, h: 184 }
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
  y: 2320,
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

export const ARENA_2_COVERS = V8_VALVES.map((v) =>
  makeSolidRect({
    id: `VALVE_${v.id}`,
    name: `Obudowa Zaworu ${v.id}`,
    kind: 'valve_cover',
    x: v.x,
    y: v.y,
    w: v.w,
    h: v.h,
    isCover: true,
    extra: { valveId: v.id, toggleCooldown: v.toggleCooldown }
  })
);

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
  name: 'Toksyczne Scieki',
  subtitle: 'Sektor X // Toksyczny Labirynt v8',
  width: 4000,
  height: 2400,
  bounds: { minX: 0, maxX: 4000, minY: 0, maxY: 2400 },
  hazardZoneY: 2600,
  abyssDeathY: 2700,
  mainDeckY: 2320,
  spawns: [
    { x: 260,  y: 240 - 72,  facing: 1 },
    { x: 340,  y: 1104 - 72, facing: 1 },
    { x: 1120, y: 240 - 72,  facing: 1 },
    { x: 1520, y: 920 - 72,  facing: 1 },
    { x: 1600, y: 2320 - 72, facing: -1 },
    { x: 3100, y: 340 - 72,  facing: -1 },
    { x: 3520, y: 740 - 72,  facing: -1 },
    { x: 3640, y: 2320 - 72, facing: -1 }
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
