// =========================================================================
// ARENAS/ARENA2/LAYOUT.JS - TOKSYCZNY LABIRYNT V6 (WARIANT B, 4000x2400 PX)
// Pelna fizyczna geometria rur 56 px, 6 tuneli-skrotow z wlazami 160 px,
// 12 rur wsporczych tla (bgRisers) oraz 5 statycznych obudow zaworow V1-V5.
// 0 importow, 0 cykli, 100% serializowalne JSON bryly kolizji, ZERO EMOJIS.
// =========================================================================

function makeSolidRect({
  id,
  name,
  kind,
  x,
  y,
  w,
  h,
  isCover = false,
  extra = null
}) {
  const obj = {
    id,
    name: name || id,
    type: isCover ? 'industrial_cover' : (kind || 'labyrinth_solid'),
    kind: kind || 'solid',
    x,
    y,
    w,
    h,
    width: w,
    height: h,
    thickness: h,
    solid: true,
    blocksMovement: true,
    blocksBullets: true,
    blocksCeiling: true,
    isPlatform: true,
    isGround: true,
    oneWay: false,
    allowDropThrough: false,
    isDropThrough: false,
    dropThrough: false,
    isCover: !!isCover,
    intact: true,
    indestructible: true
  };
  if (extra) {
    Object.assign(obj, extra);
  }
  return obj;
}

// =========================================================================
// 1. DANE WIZUALNE I STRUKTURALNE LABIRYNTU V6 (ARENA_2_LABYRINTH_V6)
// =========================================================================

const V6_BG_RISERS = [
  { id: 'BG-1',  x: 224,  y: 316,  w: 48, h: 2004 },
  { id: 'BG-2',  x: 824,  y: 0,    w: 48, h: 840  },
  { id: 'BG-3',  x: 1120, y: 1916, w: 48, h: 404  },
  { id: 'BG-4',  x: 1604, y: 1400, w: 48, h: 920  },
  { id: 'BG-5',  x: 1408, y: 0,    w: 48, h: 900  },
  { id: 'BG-6',  x: 1704, y: 956,  w: 48, h: 244  },
  { id: 'BG-7',  x: 2000, y: 1400, w: 48, h: 720  },
  { id: 'BG-8',  x: 2604, y: 0,    w: 48, h: 2120 },
  { id: 'BG-9',  x: 3104, y: 740,  w: 48, h: 800  },
  { id: 'BG-10', x: 3744, y: 876,  w: 48, h: 1444 },
  { id: 'BG-11', x: 3120, y: 1740, w: 48, h: 580  },
  { id: 'BG-12', x: 3544, y: 0,    w: 48, h: 240  }
];

const V6_PIPES = [
  { id: 'FLOOR', x: 0, y: 2320, w: 4000, h: 80, kind: 'floor' },

  // Ciag A
  { id: 'A-H1', x: 276,  y: 260,  w: 804, h: 56,  kind: 'pipe_h' },
  { id: 'A-V1', x: 1080, y: 316,  w: 56,  h: 244, kind: 'pipe_v' },
  { id: 'A-H2', x: 1136, y: 560,  w: 144, h: 56,  kind: 'pipe_h' },
  { id: 'A-V2', x: 1280, y: 616,  w: 56,  h: 284, kind: 'pipe_v' },
  { id: 'A-H3', x: 1336, y: 900,  w: 364, h: 56,  kind: 'pipe_h' },

  // Ciag B
  { id: 'B-H1L', x: 276, y: 560,  w: 64,  h: 56,  kind: 'pipe_h' },
  { id: 'B-V1',  x: 340, y: 616,  w: 56,  h: 224, kind: 'pipe_v' },
  { id: 'B-H1R', x: 396, y: 560,  w: 424, h: 56,  kind: 'pipe_h' },

  // Ciag C
  { id: 'C-H1', x: 276,  y: 1280, w: 804, h: 56,  kind: 'pipe_h' },
  { id: 'C-V1', x: 1080, y: 1336, w: 56,  h: 264, kind: 'pipe_v' },
  { id: 'C-H2', x: 1136, y: 1600, w: 464, h: 56,  kind: 'pipe_h' },

  // Ciag D
  { id: 'D-H1', x: 276, y: 1600, w: 544, h: 56,  kind: 'pipe_h' },
  { id: 'D-V1', x: 820, y: 1656, w: 56,  h: 204, kind: 'pipe_v' },
  { id: 'D-V2', x: 820, y: 1916, w: 56,  h: 204, kind: 'pipe_v' },
  { id: 'D-H2', x: 876, y: 1860, w: 724, h: 56,  kind: 'pipe_h' },

  // Ciag E
  { id: 'E-H1', x: 1460, y: 260, w: 860, h: 56,  kind: 'pipe_h' },
  { id: 'E-V1', x: 2320, y: 316, w: 56,  h: 644, kind: 'pipe_v' },
  { id: 'E-H2', x: 2376, y: 960, w: 724, h: 56,  kind: 'pipe_h' },

  // Ciag F
  { id: 'F-H1', x: 2656, y: 240, w: 884, h: 56,  kind: 'pipe_h' },
  { id: 'F-V1', x: 3540, y: 296, w: 56,  h: 524, kind: 'pipe_v' },
  { id: 'F-H2', x: 3596, y: 820, w: 144, h: 56,  kind: 'pipe_h' },

  // Ciag G
  { id: 'G-H1', x: 2740, y: 1260, w: 980, h: 56,  kind: 'pipe_h' },
  { id: 'G-V1', x: 2684, y: 1316, w: 56,  h: 284, kind: 'pipe_v' },
  { id: 'G-H2', x: 2040, y: 1600, w: 644, h: 56,  kind: 'pipe_h' },

  // Ciag H
  { id: 'H-H1', x: 2516, y: 1860, w: 324, h: 56,  kind: 'pipe_h' },
  { id: 'H-V1', x: 2840, y: 1916, w: 56,  h: 124, kind: 'pipe_v' },
  { id: 'H-H2', x: 2896, y: 2040, w: 824, h: 56,  kind: 'pipe_h' }
];

const V6_FITTINGS = [
  // Ciag A
  { id: 'F-A1', kind: 'flange_bg', dir: null,      x: 220,  y: 260,  w: 56, h: 56 },
  { id: 'E-A1', kind: 'elbow',     dir: 'TR',      x: 1080, y: 260,  w: 56, h: 56 },
  { id: 'E-A2', kind: 'elbow',     dir: 'BL',      x: 1080, y: 560,  w: 56, h: 56 },
  { id: 'E-A3', kind: 'elbow',     dir: 'TR',      x: 1280, y: 560,  w: 56, h: 56 },
  { id: 'E-A4', kind: 'elbow',     dir: 'BL',      x: 1280, y: 900,  w: 56, h: 56 },
  { id: 'F-A2', kind: 'flange_bg', dir: null,      x: 1700, y: 900,  w: 56, h: 56 },

  // Ciag B
  { id: 'F-B1', kind: 'flange_bg', dir: null,      x: 220,  y: 560,  w: 56, h: 56 },
  { id: 'T-B1', kind: 'tee',       dir: 'T_DOWN',  x: 340,  y: 560,  w: 56, h: 56 },
  { id: 'F-B2', kind: 'flange_bg', dir: null,      x: 820,  y: 560,  w: 56, h: 56 },

  // Ciag C
  { id: 'F-C1', kind: 'flange_bg', dir: null,      x: 220,  y: 1280, w: 56, h: 56 },
  { id: 'E-C1', kind: 'elbow',     dir: 'TR',      x: 1080, y: 1280, w: 56, h: 56 },
  { id: 'E-C2', kind: 'elbow',     dir: 'BL',      x: 1080, y: 1600, w: 56, h: 56 },
  { id: 'F-C2', kind: 'flange_bg', dir: null,      x: 1600, y: 1600, w: 56, h: 56 },

  // Ciag D
  { id: 'F-D1', kind: 'flange_bg', dir: null,      x: 220,  y: 1600, w: 56, h: 56 },
  { id: 'E-D1', kind: 'elbow',     dir: 'TR',      x: 820,  y: 1600, w: 56, h: 56 },
  { id: 'T-D1', kind: 'tee',       dir: 'T_RIGHT', x: 820,  y: 1860, w: 56, h: 56 },
  { id: 'F-D2', kind: 'flange_bg', dir: null,      x: 1600, y: 1860, w: 56, h: 56 },

  // Ciag E
  { id: 'F-E1', kind: 'flange_bg', dir: null,      x: 1404, y: 260,  w: 56, h: 56 },
  { id: 'E-E1', kind: 'elbow',     dir: 'TR',      x: 2320, y: 260,  w: 56, h: 56 },
  { id: 'E-E2', kind: 'elbow',     dir: 'BL',      x: 2320, y: 960,  w: 56, h: 56 },
  { id: 'F-E2', kind: 'flange_bg', dir: null,      x: 3100, y: 960,  w: 56, h: 56 },

  // Ciag F
  { id: 'F-F1', kind: 'flange_bg', dir: null,      x: 2600, y: 240,  w: 56, h: 56 },
  { id: 'E-F1', kind: 'elbow',     dir: 'TR',      x: 3540, y: 240,  w: 56, h: 56 },
  { id: 'E-F2', kind: 'elbow',     dir: 'BL',      x: 3540, y: 820,  w: 56, h: 56 },
  { id: 'F-F2', kind: 'flange_bg', dir: null,      x: 3740, y: 820,  w: 56, h: 56 },

  // Ciag G
  { id: 'F-G1', kind: 'flange_bg', dir: null,      x: 3720, y: 1260, w: 56, h: 56 },
  { id: 'E-G1', kind: 'elbow',     dir: 'TL',      x: 2684, y: 1260, w: 56, h: 56 },
  { id: 'E-G2', kind: 'elbow',     dir: 'BR',      x: 2684, y: 1600, w: 56, h: 56 },
  { id: 'F-G2', kind: 'flange_bg', dir: null,      x: 1984, y: 1600, w: 56, h: 56 },

  // Ciag H
  { id: 'F-H1', kind: 'flange_bg', dir: null,      x: 2460, y: 1860, w: 56, h: 56 },
  { id: 'E-H1', kind: 'elbow',     dir: 'TR',      x: 2840, y: 1860, w: 56, h: 56 },
  { id: 'E-H2', kind: 'elbow',     dir: 'BL',      x: 2840, y: 2040, w: 56, h: 56 },
  { id: 'F-H2', kind: 'flange_bg', dir: null,      x: 3720, y: 2040, w: 56, h: 56 }
];

const V6_TUNNELS = [
  { id: 'T1', x: 240,  y: 840,  w: 660, h: 200, shellThickness: 32, interiorHeight: 136, hatch: { side: 'top',    x: 520,  w: 160 } },
  { id: 'T2', x: 260,  y: 2120, w: 720, h: 200, shellThickness: 32, interiorHeight: 136, hatch: { side: 'top',    x: 540,  w: 160 } },
  { id: 'T3', x: 1440, y: 1200, w: 680, h: 200, shellThickness: 32, interiorHeight: 136, hatch: { side: 'bottom', x: 1700, w: 160 } },
  { id: 'T4', x: 1920, y: 2120, w: 720, h: 200, shellThickness: 32, interiorHeight: 136, hatch: { side: 'top',    x: 2200, w: 160 } },
  { id: 'T5', x: 2620, y: 540,  w: 680, h: 200, shellThickness: 32, interiorHeight: 136, hatch: { side: 'top',    x: 2880, w: 160 } },
  { id: 'T6', x: 3000, y: 1540, w: 700, h: 200, shellThickness: 32, interiorHeight: 136, hatch: { side: 'bottom', x: 3260, w: 160 } }
];

const V6_VALVES = [
  { id: 'V1', x: 560,  y: 512,  w: 88, h: 48, toggleCooldown: 1.5, targetEffect: { type: 'air_h',     x: 256,  y: 880,  w: 628, h: 120  } },
  { id: 'V2', x: 560,  y: 1232, w: 88, h: 48, toggleCooldown: 1.5, targetEffect: { type: 'acid_drip', x: 564,  y: 1336, w: 80,  h: 264  } },
  { id: 'V3', x: 1500, y: 852,  w: 88, h: 48, toggleCooldown: 1.5, targetEffect: { type: 'air_v',     x: 1710, y: 1240, w: 140, h: 1080 } },
  { id: 'V4', x: 3140, y: 192,  w: 88, h: 48, toggleCooldown: 1.5, targetEffect: { type: 'air_h',     x: 2636, y: 580,  w: 648, h: 120  } },
  { id: 'V5', x: 3040, y: 1212, w: 88, h: 48, toggleCooldown: 1.5, targetEffect: { type: 'acid_drip', x: 3044, y: 1316, w: 80,  h: 224  } }
];

export const ARENA_2_LABYRINTH_V6 = {
  version: 6,
  variant: 'B',
  width: 4000,
  height: 2400,
  pipeThickness: 56,
  bgRiserWidth: 48,
  tunnelHeight: 200,
  tunnelShellThickness: 32,
  tunnelInteriorHeight: 136,
  hatchWidth: 160,
  bgRisers: V6_BG_RISERS,
  pipes: V6_PIPES,
  fittings: V6_FITTINGS,
  tunnels: V6_TUNNELS,
  valves: V6_VALVES
};

// =========================================================================
// 2. GENEROWANIE BEZSZWOWYCH BRYL KOLIZJI (ARENA_2_PLATFORMS)
// =========================================================================

const V6_MERGED_HORIZONTAL_PIPES = [
  { id: 'PIPE_A_H1', x: 220,  y: 260,  w: 916,  h: 56 },
  { id: 'PIPE_A_H2', x: 1080, y: 560,  w: 256,  h: 56 },
  { id: 'PIPE_A_H3', x: 1280, y: 900,  w: 476,  h: 56 },
  { id: 'PIPE_B_H1', x: 220,  y: 560,  w: 656,  h: 56 },
  { id: 'PIPE_C_H1', x: 220,  y: 1280, w: 916,  h: 56 },
  { id: 'PIPE_C_H2', x: 1080, y: 1600, w: 576,  h: 56 },
  { id: 'PIPE_D_H1', x: 220,  y: 1600, w: 656,  h: 56 },
  { id: 'PIPE_D_H2', x: 820,  y: 1860, w: 836,  h: 56 },
  { id: 'PIPE_E_H1', x: 1404, y: 260,  w: 972,  h: 56 },
  { id: 'PIPE_E_H2', x: 2320, y: 960,  w: 836,  h: 56 },
  { id: 'PIPE_F_H1', x: 2600, y: 240,  w: 996,  h: 56 },
  { id: 'PIPE_F_H2', x: 3540, y: 820,  w: 256,  h: 56 },
  { id: 'PIPE_G_H1', x: 2684, y: 1260, w: 1092, h: 56 },
  { id: 'PIPE_G_H2', x: 1984, y: 1600, w: 756,  h: 56 },
  { id: 'PIPE_H_H1', x: 2460, y: 1860, w: 436,  h: 56 },
  { id: 'PIPE_H_H2', x: 2840, y: 2040, w: 936,  h: 56 }
];

const V6_VERTICAL_PIPE_IDS = {
  'A-V1': 'PIPE_A_V1',
  'A-V2': 'PIPE_A_V2',
  'B-V1': 'PIPE_B_V1',
  'C-V1': 'PIPE_C_V1',
  'D-V1': 'PIPE_D_V1',
  'D-V2': 'PIPE_D_V2',
  'E-V1': 'PIPE_E_V1',
  'F-V1': 'PIPE_F_V1',
  'G-V1': 'PIPE_G_V1',
  'H-V1': 'PIPE_H_V1'
};

function buildTunnelCollisionRects() {
  const rects = [];
  for (let i = 0; i < V6_TUNNELS.length; i++) {
    const t = V6_TUNNELS[i];
    const shell = t.shellThickness || 32;
    const botY = t.y + t.h - shell;
    const hatchW = t.hatch.w || 160;

    if (t.hatch.side === 'top') {
      const leftW = t.hatch.x - t.x;
      const rightX = t.hatch.x + hatchW;
      const rightW = (t.x + t.w) - rightX;
      if (leftW > 0) {
        rects.push(makeSolidRect({ id: `TUNNEL_${t.id}_TOP_L`, kind: 'tunnel_shell', x: t.x, y: t.y, w: leftW, h: shell }));
      }
      if (rightW > 0) {
        rects.push(makeSolidRect({ id: `TUNNEL_${t.id}_TOP_R`, kind: 'tunnel_shell', x: rightX, y: t.y, w: rightW, h: shell }));
      }
      rects.push(makeSolidRect({ id: `TUNNEL_${t.id}_BOT`, kind: 'tunnel_shell', x: t.x, y: botY, w: t.w, h: shell }));
    } else {
      const leftW = t.hatch.x - t.x;
      const rightX = t.hatch.x + hatchW;
      const rightW = (t.x + t.w) - rightX;
      rects.push(makeSolidRect({ id: `TUNNEL_${t.id}_TOP`, kind: 'tunnel_shell', x: t.x, y: t.y, w: t.w, h: shell }));
      if (leftW > 0) {
        rects.push(makeSolidRect({ id: `TUNNEL_${t.id}_BOT_L`, kind: 'tunnel_shell', x: t.x, y: botY, w: leftW, h: shell }));
      }
      if (rightW > 0) {
        rects.push(makeSolidRect({ id: `TUNNEL_${t.id}_BOT_R`, kind: 'tunnel_shell', x: rightX, y: botY, w: rightW, h: shell }));
      }
    }
  }
  return rects;
}

const V6_FLOOR_RECT = makeSolidRect({
  id: 'FLOOR',
  name: 'Dno Labiryntu',
  kind: 'floor',
  x: 0,
  y: 2320,
  w: 4000,
  h: 80
});

const V6_PIPE_H_RECTS = V6_MERGED_HORIZONTAL_PIPES.map((p) =>
  makeSolidRect({ id: p.id, kind: 'pipe_h', x: p.x, y: p.y, w: p.w, h: p.h })
);

const V6_PIPE_V_RECTS = V6_PIPES
  .filter((p) => p.kind === 'pipe_v')
  .map((p) => makeSolidRect({
    id: V6_VERTICAL_PIPE_IDS[p.id] || `PIPE_${p.id}`,
    kind: 'pipe_v',
    x: p.x,
    y: p.y,
    w: p.w,
    h: p.h
  }));

const V6_TUNNEL_RECTS = buildTunnelCollisionRects();

export const ARENA_2_COVERS = V6_VALVES.map((v) =>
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
  V6_FLOOR_RECT,
  ...V6_PIPE_H_RECTS,
  ...V6_PIPE_V_RECTS,
  ...V6_TUNNEL_RECTS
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
  x: 1880,
  y: 240,
  w: 36,
  h: 20,
  type: 'AMMO_MEDKIT',
  isAvailable: true,
  respawnTimer: 0,
  respawnDelay: 1200
};

export const ARENA_2_VALVE = {
  id: 'arena2_emergency_valve',
  x: 1500,
  y: 852,
  w: 88,
  h: 48,
  cx: 1544,
  cy: 876,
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
  centerX: 1780,
  minX: 1710,
  maxX: 1850,
  topY: 1240,
  taperY: 1360,
  bottomY: 2320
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
  subtitle: 'Sektor X // Toksyczny Labirynt',
  width: 4000,
  height: 2400,
  bounds: { minX: 0, maxX: 4000, minY: 0, maxY: 2400 },
  hazardZoneY: 2600,
  abyssDeathY: 2700,
  mainDeckY: 2320,
  spawns: [
    // Zachod gora (nad PIPE_A_H1 Y=260, min. 260 px przeswitu)
    { x: 720,  y: 260 - 72,  facing: 1 },
    // Zachod dol (nad PIPE_D_H1 Y=1600, min. 264 px przeswitu)
    { x: 520,  y: 1600 - 72, facing: 1 },
    // Centrum gora / Korona Turbiny (nad PIPE_E_H1 Y=260, min. 260 px przeswitu)
    { x: 1880, y: 260 - 72,  facing: -1 },
    // Centrum przed Turbina (nad PIPE_A_H3 Y=900, min. 584 px przeswitu)
    { x: 1420, y: 900 - 72,  facing: 1 },
    // Centrum dol / podloga (nad FLOOR Y=2320, min. 404 px przeswitu)
    { x: 1420, y: 2320 - 72, facing: 1 },
    // Wschod gora (nad PIPE_F_H1 Y=240, min. 240 px przeswitu)
    { x: 2880, y: 240 - 72,  facing: -1 },
    // Wschod srodek (nad PIPE_G_H1 Y=1260, min. 964 px przeswitu)
    { x: 3360, y: 1260 - 72, facing: -1 },
    // Wschod dol (nad PIPE_H_H2 Y=2040, min. 300 px przeswitu)
    { x: 3360, y: 2040 - 72, facing: -1 }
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
