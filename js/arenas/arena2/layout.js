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
  { id: 'PIPE_01_H2', x: 756,  y: 240,  w: 780, h: 56 },
  { id: 'PIPE_01_H3', x: 1480, y: 580,  w: 356, h: 56 },
  { id: 'PIPE_02_H1', x: 140,  y: 1104, w: 576, h: 56 },
  { id: 'PIPE_02_H2', x: 684,  y: 1380, w: 276, h: 56 },
  { id: 'PIPE_03_H1', x: 1240, y: 920,  w: 576, h: 56 },
  { id: 'PIPE_03_H2', x: 1976, y: 920,  w: 520, h: 56 },
  { id: 'PIPE_04_H1', x: 1320, y: 1280, w: 556, h: 56 },
  { id: 'PIPE_04_H2', x: 1820, y: 1580, w: 336, h: 56 },
  { id: 'PIPE_05_H1', x: 2204, y: 1284, w: 292, h: 56 },
  { id: 'PIPE_05_H2', x: 2204, y: 1720, w: 372, h: 56 },
  { id: 'PIPE_06_H1', x: 2880, y: 340,  w: 456, h: 56 },
  { id: 'PIPE_06_H2', x: 3496, y: 340,  w: 340, h: 56 },
  { id: 'PIPE_07_H1', x: 3004, y: 1060, w: 832, h: 56 },
  { id: 'PIPE_08_H1', x: 2960, y: 1680, w: 576, h: 56 },
  { id: 'PIPE_08_H2', x: 3480, y: 2020, w: 356, h: 56 },
  { id: 'PIPE_08_H3', x: 2960, y: 2020, w: 360, h: 56 },
  { id: 'PIPE_09_H1', x: 420,  y: 1620, w: 196, h: 56 },
  { id: 'PIPE_09_H2', x: 776,  y: 1620, w: 184, h: 56 },
  { id: 'PIPE_09_H3', x: 464,  y: 1880, w: 492, h: 56 },
  { id: 'PIPE_10_H1', x: 2004, y: 180,  w: 512, h: 56 }
];

const V8_VERTICAL_PIPES = [
  { id: 'PIPE_01_V1', x: 1480, y: 296,  w: 56, h: 284 },
  { id: 'PIPE_04_V1', x: 1820, y: 1336, w: 56, h: 244 },
  { id: 'PIPE_05_V1', x: 2204, y: 1340, w: 56, h: 380 },
  { id: 'PIPE_06_V1', x: 3780, y: 396,  w: 56, h: 300 },
  { id: 'PIPE_08_V1', x: 3480, y: 1736, w: 56, h: 284 },
  { id: 'PIPE_10_V1', x: 2460, y: 236,  w: 56, h: 104 }
];

function buildTunnelCollisionRects() {
  const rects = [];
  for (let i = 0; i < V8_TUNNEL_SEGMENTS.length; i++) {
    const t = V8_TUNNEL_SEGMENTS[i];
    const shell = t.shellThickness || 32;
    const tag = t.id.replace(/-/g, '_');

    if (t.shape === 'elbow') {
      if (t.orient === 'TR') {
        rects.push(makeSolidRect({ id: `TUNNEL_${tag}_TOP`, kind: 'tunnel_shell', x: t.x, y: t.y, w: t.w, h: shell }));
        rects.push(makeSolidRect({ id: `TUNNEL_${tag}_RIGHT`, kind: 'tunnel_shell', x: t.x + t.w - shell, y: t.y + shell, w: shell, h: t.h - shell }));
        rects.push(makeSolidRect({ id: `TUNNEL_${tag}_CORNER_BL`, kind: 'tunnel_shell', x: t.x, y: t.y + t.h - shell, w: shell, h: shell }));
      } else if (t.orient === 'BL') {
        rects.push(makeSolidRect({ id: `TUNNEL_${tag}_LEFT`, kind: 'tunnel_shell', x: t.x, y: t.y, w: shell, h: t.h }));
        rects.push(makeSolidRect({ id: `TUNNEL_${tag}_BOT`, kind: 'tunnel_shell', x: t.x + shell, y: t.y + t.h - shell, w: t.w - shell, h: shell }));
        rects.push(makeSolidRect({ id: `TUNNEL_${tag}_CORNER_TR`, kind: 'tunnel_shell', x: t.x + t.w - shell, y: t.y, w: shell, h: shell }));
      } else if (t.orient === 'BR') {
        rects.push(makeSolidRect({ id: `TUNNEL_${tag}_RIGHT`, kind: 'tunnel_shell', x: t.x + t.w - shell, y: t.y, w: shell, h: t.h }));
        rects.push(makeSolidRect({ id: `TUNNEL_${tag}_BOT`, kind: 'tunnel_shell', x: t.x, y: t.y + t.h - shell, w: t.w - shell, h: shell }));
        rects.push(makeSolidRect({ id: `TUNNEL_${tag}_CORNER_TL`, kind: 'tunnel_shell', x: t.x, y: t.y, w: shell, h: shell }));
      } else if (t.orient === 'TL') {
        rects.push(makeSolidRect({ id: `TUNNEL_${tag}_TOP`, kind: 'tunnel_shell', x: t.x, y: t.y, w: t.w, h: shell }));
        rects.push(makeSolidRect({ id: `TUNNEL_${tag}_LEFT`, kind: 'tunnel_shell', x: t.x, y: t.y + shell, w: shell, h: t.h - shell }));
        rects.push(makeSolidRect({ id: `TUNNEL_${tag}_CORNER_BR`, kind: 'tunnel_shell', x: t.x + t.w - shell, y: t.y + t.h - shell, w: shell, h: shell }));
      }
      continue;
    }

    if (t.orient === 'H') {
      const botY = t.y + t.h - shell;
      if (t.hatch && t.hatch.side === 'top') {
        const leftW = t.hatch.pos - t.x;
        const rightX = t.hatch.pos + t.hatch.size;
        const rightW = (t.x + t.w) - rightX;
        if (leftW > 0) rects.push(makeSolidRect({ id: `TUNNEL_${tag}_TOP_L`, kind: 'tunnel_shell', x: t.x, y: t.y, w: leftW, h: shell }));
        if (rightW > 0) rects.push(makeSolidRect({ id: `TUNNEL_${tag}_TOP_R`, kind: 'tunnel_shell', x: rightX, y: t.y, w: rightW, h: shell }));
        rects.push(makeSolidRect({ id: `TUNNEL_${tag}_BOT`, kind: 'tunnel_shell', x: t.x, y: botY, w: t.w, h: shell }));
      } else if (t.hatch && t.hatch.side === 'bottom') {
        const leftW = t.hatch.pos - t.x;
        const rightX = t.hatch.pos + t.hatch.size;
        const rightW = (t.x + t.w) - rightX;
        rects.push(makeSolidRect({ id: `TUNNEL_${tag}_TOP`, kind: 'tunnel_shell', x: t.x, y: t.y, w: t.w, h: shell }));
        if (leftW > 0) rects.push(makeSolidRect({ id: `TUNNEL_${tag}_BOT_L`, kind: 'tunnel_shell', x: t.x, y: botY, w: leftW, h: shell }));
        if (rightW > 0) rects.push(makeSolidRect({ id: `TUNNEL_${tag}_BOT_R`, kind: 'tunnel_shell', x: rightX, y: botY, w: rightW, h: shell }));
      } else {
        rects.push(makeSolidRect({ id: `TUNNEL_${tag}_TOP`, kind: 'tunnel_shell', x: t.x, y: t.y, w: t.w, h: shell }));
        rects.push(makeSolidRect({ id: `TUNNEL_${tag}_BOT`, kind: 'tunnel_shell', x: t.x, y: botY, w: t.w, h: shell }));
      }
    } else {
      const rightX = t.x + t.w - shell;
      if (t.hatch && t.hatch.side === 'left') {
        const topH = t.hatch.pos - t.y;
        const botY = t.hatch.pos + t.hatch.size;
        const botH = (t.y + t.h) - botY;
        if (topH > 0) rects.push(makeSolidRect({ id: `TUNNEL_${tag}_LEFT_T`, kind: 'tunnel_shell', x: t.x, y: t.y, w: shell, h: topH }));
        if (botH > 0) rects.push(makeSolidRect({ id: `TUNNEL_${tag}_LEFT_B`, kind: 'tunnel_shell', x: t.x, y: botY, w: shell, h: botH }));
        rects.push(makeSolidRect({ id: `TUNNEL_${tag}_RIGHT`, kind: 'tunnel_shell', x: rightX, y: t.y, w: shell, h: t.h }));
      } else if (t.hatch && t.hatch.side === 'right') {
        const topH = t.hatch.pos - t.y;
        const botY = t.hatch.pos + t.hatch.size;
        const botH = (t.y + t.h) - botY;
        rects.push(makeSolidRect({ id: `TUNNEL_${tag}_LEFT`, kind: 'tunnel_shell', x: t.x, y: t.y, w: shell, h: t.h }));
        if (topH > 0) rects.push(makeSolidRect({ id: `TUNNEL_${tag}_RIGHT_T`, kind: 'tunnel_shell', x: rightX, y: t.y, w: shell, h: topH }));
        if (botH > 0) rects.push(makeSolidRect({ id: `TUNNEL_${tag}_RIGHT_B`, kind: 'tunnel_shell', x: rightX, y: botY, w: shell, h: botH }));
      } else {
        rects.push(makeSolidRect({ id: `TUNNEL_${tag}_LEFT`, kind: 'tunnel_shell', x: t.x, y: t.y, w: shell, h: t.h }));
        rects.push(makeSolidRect({ id: `TUNNEL_${tag}_RIGHT`, kind: 'tunnel_shell', x: rightX, y: t.y, w: shell, h: t.h }));
      }
    }
  }
  return rects;
}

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

const V8_TUNNEL_RECTS = buildTunnelCollisionRects();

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
  ...V8_TUNNEL_RECTS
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
