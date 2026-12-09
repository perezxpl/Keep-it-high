// =========================================================================
// ARENAS/ARENA2/LAYOUT.JS - TOKSYCZNE SCIEKI (4000x2400 PX)
// Wielokatowa architektura 2.5D skalibrowana 1:1 do 7 sprite'ow WebP
// Czysty modul lisciowy danych areny (0 importow, 0 cykli, ZERO EMOJIS)
// =========================================================================

function sampleSurfaceY(points, x) {
  if (!Array.isArray(points) || points.length === 0) return 1320;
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

function makeClosedStructure({
  id,
  name,
  type = 'industrial_polygon',
  spriteUrl,
  spriteRect,
  flipX = false,
  topPoints,
  bottomPoints,
  blocksCeiling = true,
  extra = {}
}) {
  const polygon = [...topPoints, ...bottomPoints];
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
    type,
    sprite: spriteUrl,
    spriteUrl,
    spriteRect,
    spriteBox: spriteRect,
    flipX,
    isClosedPolygon: true,
    polygon,
    surfacePoints: topPoints,
    bottomPoints,
    _polyBounds: { minX, maxX, minY, maxY },
    x: minX,
    y: minY,
    w,
    h,
    width: w,
    height: h,
    thickness: h,
    blocksCeiling,
    isPlatform: true,
    isGround: true,
    oneWay: false,
    isDropThrough: false,
    dropThrough: false,
    solid: true,
    blocksBullets: true,
    indestructible: true,
    ...extra
  };
}

// =========================================================================
// 1. TABLICA FIZYCZNYCH PLATFORM (ARENA_2_PLATFORMS)
// 4-pietrowy uklad turniejowy w przestrzeni 4000 x 2400 px
// =========================================================================
export const ARENA_2_STRUCTURES = [
  // PIETRO 1 (Y ~ 610..650): 3 wiszace rury sufitowe z fizyka uginania i kolysania
  {
    id: 'ceil_pipe_left',
    name: 'Rura Sufitowa Zachodnia',
    type: 'hanging_pipe_bridge',
    sprite: 'assets/arena2/arena2_pipe_bridge.webp',
    spriteUrl: 'assets/arena2/arena2_pipe_bridge.webp',
    spriteOffset: { dx: 0, dy: -7, w: 680, h: 140 },
    x: 540,
    y: 650,
    baseY: 650,
    w: 680,
    h: 24,
    thickness: 24,
    isPlatform: true,
    isDropThrough: true,
    dropThrough: true,
    oneWay: true,
    solid: true,
    indestructible: true,
    blocksBullets: true,
    hangingPhysics: true,
    vy: 0,
    angle: 0,
    vAngle: 0,
    stiffness: 42.0,
    damping: 6.8,
    angularStiffness: 32.0,
    angularDamping: 6.2
  },
  {
    id: 'ceil_pipe_mid',
    name: 'Magistrala Sufitowa Centralna',
    type: 'hanging_pipe_bridge',
    sprite: 'assets/arena2/arena2_pipe_bridge.webp',
    spriteUrl: 'assets/arena2/arena2_pipe_bridge.webp',
    spriteOffset: { dx: 0, dy: -7, w: 680, h: 140 },
    x: 1660,
    y: 610,
    baseY: 610,
    w: 680,
    h: 24,
    thickness: 24,
    isPlatform: true,
    isDropThrough: true,
    dropThrough: true,
    oneWay: true,
    solid: true,
    indestructible: true,
    blocksBullets: true,
    hangingPhysics: true,
    vy: 0,
    angle: 0,
    vAngle: 0,
    stiffness: 42.0,
    damping: 6.8,
    angularStiffness: 32.0,
    angularDamping: 6.2
  },
  {
    id: 'ceil_pipe_right',
    name: 'Rura Sufitowa Wschodnia',
    type: 'hanging_pipe_bridge',
    sprite: 'assets/arena2/arena2_pipe_bridge.webp',
    spriteUrl: 'assets/arena2/arena2_pipe_bridge.webp',
    spriteOffset: { dx: 0, dy: -7, w: 680, h: 140 },
    x: 2780,
    y: 650,
    baseY: 650,
    w: 680,
    h: 24,
    thickness: 24,
    isPlatform: true,
    isDropThrough: true,
    dropThrough: true,
    oneWay: true,
    solid: true,
    indestructible: true,
    blocksBullets: true,
    hangingPhysics: true,
    vy: 0,
    angle: 0,
    vAngle: 0,
    stiffness: 42.0,
    damping: 6.8,
    angularStiffness: 32.0,
    angularDamping: 6.2
  },

  // PIETRO 2 (Y ~ 900..1000, styk ramp Y = 960): 2 gorne bastiony (rownowaga TDM przy asymetrycznej grafice)
  makeClosedStructure({
    id: 'plat_A_top_left',
    name: 'Bastion Gorny A (Zachod)',
    spriteUrl: 'assets/arena2/arena2_bastion_west.webp',
    spriteRect: { x: 60, y: 714, w: 960, h: 540 },
    topPoints: [
      { x: 62, y: 916 },
      { x: 100, y: 900 },
      { x: 444, y: 900 },
      { x: 516, y: 930 },
      { x: 630, y: 930 },
      { x: 700, y: 960 },
      { x: 1018, y: 960 }
    ],
    bottomPoints: [
      { x: 1018, y: 980 },
      { x: 965, y: 1028 },
      { x: 895, y: 1104 },
      { x: 790, y: 1164 },
      { x: 675, y: 1169 },
      { x: 535, y: 1239 },
      { x: 455, y: 1194 },
      { x: 345, y: 1180 },
      { x: 225, y: 1118 },
      { x: 140, y: 1032 },
      { x: 62, y: 936 }
    ]
  }),
  makeClosedStructure({
    id: 'plat_B_top_right',
    name: 'Bastion Gorny B (Wschod)',
    spriteUrl: 'assets/arena2/arena2_bastion_east.webp',
    spriteRect: { x: 2980, y: 748, w: 960, h: 540 },
    topPoints: [
      { x: 2982, y: 960 },
      { x: 3428, y: 960 },
      { x: 3556, y: 1000 },
      { x: 3918, y: 1000 },
      { x: 3938, y: 1014 }
    ],
    bottomPoints: [
      { x: 3938, y: 1054 },
      { x: 3860, y: 1134 },
      { x: 3740, y: 1196 },
      { x: 3560, y: 1230 },
      { x: 3435, y: 1274 },
      { x: 3270, y: 1236 },
      { x: 3160, y: 1168 },
      { x: 3065, y: 1120 },
      { x: 2982, y: 994 }
    ]
  }),

  // RAMPY GORNE (od (1018, 960) do (1542, 1320) oraz lustrzanie)
  makeClosedStructure({
    id: 'ramp_top_left',
    name: 'Rampa Gorna Zachodnia',
    type: 'industrial_ramp_polygon',
    spriteUrl: 'assets/arena2/arena2_ramp_west.webp',
    spriteRect: { x: 1000, y: 888, w: 560, h: 583 },
    flipX: true,
    topPoints: [
      { x: 1018, y: 960 },
      { x: 1542, y: 1320 }
    ],
    bottomPoints: [
      { x: 1542, y: 1352 },
      { x: 1455, y: 1350 },
      { x: 1320, y: 1295 },
      { x: 1180, y: 1210 },
      { x: 1018, y: 1085 }
    ],
    extra: { isRamp: true, isSlope: true }
  }),
  makeClosedStructure({
    id: 'ramp_top_right',
    name: 'Rampa Gorna Wschodnia',
    type: 'industrial_ramp_polygon',
    spriteUrl: 'assets/arena2/arena2_ramp_west.webp',
    spriteRect: { x: 2440, y: 888, w: 560, h: 583 },
    flipX: false,
    topPoints: [
      { x: 2458, y: 1320 },
      { x: 2982, y: 960 }
    ],
    bottomPoints: [
      { x: 2982, y: 1085 },
      { x: 2820, y: 1210 },
      { x: 2680, y: 1295 },
      { x: 2545, y: 1350 },
      { x: 2458, y: 1352 }
    ],
    extra: { isRamp: true, isSlope: true }
  }),

  // PIETRO 3 (Y = 1320, X = 1540..2460): Centralny Hub z punktem zaworu zrzutu pod Etap 4
  makeClosedStructure({
    id: 'center_hub',
    name: 'Centralny Hub Taktyczny',
    spriteUrl: 'assets/arena2/arena2_center_hub.webp',
    spriteRect: { x: 1540, y: 1236, w: 920, h: 320 },
    topPoints: [
      { x: 1542, y: 1320 },
      { x: 2458, y: 1320 }
    ],
    bottomPoints: [
      { x: 2458, y: 1354 },
      { x: 2400, y: 1468 },
      { x: 2295, y: 1510 },
      { x: 1705, y: 1510 },
      { x: 1600, y: 1468 },
      { x: 1542, y: 1354 }
    ],
    extra: {
      valveMount: { x: 2092, y: 1320 }
    }
  }),

  // RAMPY DOLNE (od (898, 1760) do (1542, 1320) oraz lustrzanie)
  makeClosedStructure({
    id: 'ramp_bot_left',
    name: 'Rampa Dolna Zachodnia',
    type: 'industrial_ramp_polygon',
    spriteUrl: 'assets/arena2/arena2_ramp_west.webp',
    spriteRect: { x: 876, y: 1232, w: 688, h: 712 },
    flipX: false,
    topPoints: [
      { x: 898, y: 1760 },
      { x: 1542, y: 1320 }
    ],
    bottomPoints: [
      { x: 1542, y: 1420 },
      { x: 1380, y: 1555 },
      { x: 1220, y: 1680 },
      { x: 1050, y: 1805 },
      { x: 898, y: 1850 }
    ],
    extra: { isRamp: true, isSlope: true }
  }),
  makeClosedStructure({
    id: 'ramp_bot_right',
    name: 'Rampa Dolna Wschodnia',
    type: 'industrial_ramp_polygon',
    spriteUrl: 'assets/arena2/arena2_ramp_west.webp',
    spriteRect: { x: 2436, y: 1232, w: 688, h: 712 },
    flipX: true,
    topPoints: [
      { x: 2458, y: 1320 },
      { x: 3102, y: 1760 }
    ],
    bottomPoints: [
      { x: 3102, y: 1850 },
      { x: 2950, y: 1805 },
      { x: 2780, y: 1680 },
      { x: 2620, y: 1555 },
      { x: 2458, y: 1420 }
    ],
    extra: { isRamp: true, isSlope: true }
  }),

  // PIETRO 4 (Y = 1760): 2 dolne doki nad kanalem kwasu (z koordynatami wylotow pary pod Etap 4)
  makeClosedStructure({
    id: 'plat_C_bot_left',
    name: 'Dok Dolny C (Zachod)',
    spriteUrl: 'assets/arena2/arena2_lower_dock_west.webp',
    spriteRect: { x: 140, y: 1674, w: 760, h: 360 },
    topPoints: [
      { x: 142, y: 1778 },
      { x: 196, y: 1760 },
      { x: 898, y: 1760 }
    ],
    bottomPoints: [
      { x: 898, y: 1796 },
      { x: 840, y: 1894 },
      { x: 780, y: 1978 },
      { x: 755, y: 1978 },
      { x: 755, y: 1900 },
      { x: 285, y: 1900 },
      { x: 285, y: 1978 },
      { x: 255, y: 1978 },
      { x: 205, y: 1894 },
      { x: 142, y: 1796 }
    ],
    extra: {
      steamVents: [
        { x: 565, y: 1760 }
      ]
    }
  }),
  makeClosedStructure({
    id: 'plat_D_bot_right',
    name: 'Dok Dolny D (Wschod)',
    spriteUrl: 'assets/arena2/arena2_lower_dock_east.webp',
    spriteRect: { x: 3100, y: 1672, w: 760, h: 360 },
    topPoints: [
      { x: 3102, y: 1760 },
      { x: 3804, y: 1760 },
      { x: 3858, y: 1778 }
    ],
    bottomPoints: [
      { x: 3858, y: 1798 },
      { x: 3785, y: 1894 },
      { x: 3660, y: 1954 },
      { x: 3540, y: 1974 },
      { x: 3420, y: 1974 },
      { x: 3300, y: 1954 },
      { x: 3175, y: 1894 },
      { x: 3102, y: 1798 }
    ],
    extra: {
      steamVents: [
        { x: 3435, y: 1760 }
      ]
    }
  })
];

// =========================================================================
// 2. ELEMENTY TAKTYCZNE: 4 OSLONY PRZEMYSLOWE, 4 BECZKI, ZAOPATRZENIE, KOGUTY
// =========================================================================
export const ARENA_2_COVERS = [
  { id: 'cover_A', name: 'Oslona Przemyslowa A', type: 'industrial_cover', x: 840, y: 918, w: 54, h: 42, isCover: true, isPlatform: true, isSolid: true, solid: true, blocksBullets: true, intact: true, indestructible: true },
  { id: 'cover_B', name: 'Oslona Przemyslowa B', type: 'industrial_cover', x: 3106, y: 918, w: 54, h: 42, isCover: true, isPlatform: true, isSolid: true, solid: true, blocksBullets: true, intact: true, indestructible: true },
  { id: 'cover_C', name: 'Oslona Przemyslowa C', type: 'industrial_cover', x: 640, y: 1718, w: 54, h: 42, isCover: true, isPlatform: true, isSolid: true, solid: true, blocksBullets: true, intact: true, indestructible: true },
  { id: 'cover_D', name: 'Oslona Przemyslowa D', type: 'industrial_cover', x: 3306, y: 1718, w: 54, h: 42, isCover: true, isPlatform: true, isSolid: true, solid: true, blocksBullets: true, intact: true, indestructible: true }
];

export const ARENA_2_PLATFORMS = [
  ...ARENA_2_STRUCTURES,
  ...ARENA_2_COVERS
];

export const ARENA_2_BARRELS = [
  { id: 'barrel_A_edge', x: 935, y: 922, w: 26, h: 38, hp: 30, maxHp: 30, exploded: false },
  { id: 'barrel_B_edge', x: 3039, y: 922, w: 26, h: 38, hp: 30, maxHp: 30, exploded: false },
  { id: 'barrel_C_mid', x: 760, y: 1722, w: 26, h: 38, hp: 30, maxHp: 30, exploded: false },
  { id: 'barrel_D_mid', x: 3214, y: 1722, w: 26, h: 38, hp: 30, maxHp: 30, exploded: false }
];

export const ARENA_2_SUPPLY = {
  x: 1982,
  y: 1300,
  w: 36,
  h: 20,
  type: 'AMMO_MEDKIT',
  isAvailable: true,
  respawnTimer: 0,
  respawnDelay: 1200
};

export const ARENA_2_VALVE = {
  id: 'arena2_emergency_valve',
  x: 2070,
  y: 1266,
  w: 44,
  h: 54,
  cx: 2092,
  cy: 1293,
  hp: 90,
  maxHp: 90,
  state: 'READY', // 'READY' | 'TRIGGERED' | 'COOLDOWN'
  cooldownTimer: 0,
  cooldownDuration: 15.0,
  hitFlashTimer: 0,
  wheelAngle: 0,
  wheelSpinVel: 0
};

export const ARENA_2_SLUICE_BAYS = [
  { id: 'sluice_west_outer',  x: 340,  y: 520, w: 220, h: 980,  streamX: 450,  chuteY: 600, streamWidth: 32 },
  { id: 'sluice_west_inner',  x: 1120, y: 480, w: 240, h: 1020, streamX: 1240, chuteY: 560, streamWidth: 36 },
  { id: 'sluice_east_inner',  x: 2640, y: 480, w: 240, h: 1020, streamX: 2760, chuteY: 560, streamWidth: 36 },
  { id: 'sluice_east_outer',  x: 3440, y: 520, w: 220, h: 980,  streamX: 3550, chuteY: 600, streamWidth: 32 }
];

export const ARENA_2_TURBINE_ZONE = {
  centerX: 2000,
  minX: 1830,
  maxX: 2170,
  topY: 460,
  taperY: 660,
  bottomY: 1336
};

export const ARENA_2_EMERGENCY_BEACONS = [
  { x: 1000, y: 840, id: 'beacon_1', label: 'BEACON-01' },
  { x: 3000, y: 840, id: 'beacon_4', label: 'BEACON-04' }
];

export const ARENA_2_STEAM_VENTS = [
  { id: 'vent_c1', x: 565,  y: 1760, w: 56, dockId: 'plat_C_bot_left',  dirX: 1 },
  { id: 'vent_d1', x: 3435, y: 1760, w: 56, dockId: 'plat_D_bot_right', dirX: -1 }
];

// =========================================================================
// 3. WARSTWA PODPOR KONSTRUKCYJNYCH (NIEKOLIZYJNA, ZA BRYLAMI PLATFORM)
// =========================================================================
export const ARENA_2_SUPPORT_PILLARS = [
  { x: 256, y: 1900, w: 34, bottomY: 2400, hasBracing: true },
  { x: 750, y: 1900, w: 34, bottomY: 2400, hasBracing: true },
  { x: 1790, y: 1498, w: 46, bottomY: 2400, hasBracing: true, pairX: 2164 },
  { x: 2164, y: 1498, w: 46, bottomY: 2400, hasBracing: false },
  { x: 3216, y: 1900, w: 34, bottomY: 2400, hasBracing: true },
  { x: 3710, y: 1900, w: 34, bottomY: 2400, hasBracing: true }
];

export const ARENA_2_WALL_BRACKETS = [
  { wallX: 0, anchorX: 190, topY: 916, botY: 1110, side: 'left' },
  { wallX: 4000, anchorX: 3810, topY: 1014, botY: 1200, side: 'right' }
];

export const ARENA_2_SUSPENSION_CABLES = [
  { x: 240, topY: 0, bottomY: 910, thickness: 4 },
  { x: 760, topY: 0, bottomY: 965, thickness: 4 },
  { x: 1620, topY: 0, bottomY: 1330, thickness: 5 },
  { x: 2380, topY: 0, bottomY: 1330, thickness: 5 },
  { x: 3240, topY: 0, bottomY: 965, thickness: 4 },
  { x: 3760, topY: 0, bottomY: 1005, thickness: 4 }
];

// =========================================================================
// 4. KONFIGURACJA ARENY I 7 ZSYNCHRONIZOWANYCH SPAWNOW (4000 x 2400)
// =========================================================================
function getStructureSurfaceY(id, x) {
  const s = ARENA_2_STRUCTURES.find(p => p && p.id === id);
  if (!s) return 1320;
  if (Array.isArray(s.surfacePoints)) return sampleSurfaceY(s.surfacePoints, x);
  return s.y ?? 1320;
}

export const ARENA_2_CONFIG = {
  id: 'ARENA_2',
  alias: 'ARENA_2_SECTOR_X',
  name: 'Toksyczne Scieki',
  subtitle: 'Sektor X // Kompleks kanalowy',
  width: 4000,
  height: 2400,
  bounds: { minX: 0, maxX: 4000, minY: 0, maxY: 2400 },
  hazardZoneY: 2160,
  abyssDeathY: 2260,
  mainDeckY: 1320,
  spawns: [
    { x: 320,  y: Math.round(getStructureSurfaceY('plat_A_top_left', 333) - 72),  facing: 1 },
    { x: 3654, y: Math.round(getStructureSurfaceY('plat_B_top_right', 3667) - 72), facing: -1 },
    { x: 480,  y: Math.round(getStructureSurfaceY('plat_C_bot_left', 493) - 72),   facing: 1 },
    { x: 3494, y: Math.round(getStructureSurfaceY('plat_D_bot_right', 3507) - 72), facing: -1 },
    { x: 1260, y: Math.round(getStructureSurfaceY('ramp_top_left', 1273) - 72),    facing: 1 },
    { x: 2714, y: Math.round(getStructureSurfaceY('ramp_top_right', 2727) - 72),   facing: -1 },
    { x: 1987, y: Math.round(getStructureSurfaceY('center_hub', 2000) - 72),       facing: 1 }
  ]
};

export const ARENA_2_SECTOR_X = ARENA_2_CONFIG;
export const ARENA_2_PANDORA = ARENA_2_CONFIG;

// Platformy wiszace z fizyka uginania i blokowaniem strzalow
export const ARENA_2_HANGING_PIPES = ARENA_2_STRUCTURES.filter(p => p.hangingPhysics);

export function getActiveHangingPipes() {
  const activePlats = (typeof globalThis !== 'undefined' && Array.isArray(globalThis.ARENA_PLATFORMS))
    ? globalThis.ARENA_PLATFORMS
    : ((typeof globalThis !== 'undefined' && globalThis.world && Array.isArray(globalThis.world.platforms))
      ? globalThis.world.platforms
      : null);
  if (activePlats) {
    const livePipes = activePlats.filter(p => p && p.hangingPhysics);
    if (livePipes.length > 0) return livePipes;
  }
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

// =========================================================================
// 5. PREALOKOWANE DETALE WIZUALNE KWASU (0 ALOKACJI GC W PETLI KLATKI)
// =========================================================================
export const _acidFlotsam = [
  { type: 'barrel', baseX: 520,  driftAmp: 16, driftSpeed: 0.60, phase: 0.00, tiltAmp: 0.15, size: 28, yOffset: 6 },
  { type: 'barrel', baseX: 3480, driftAmp: 16, driftSpeed: 0.60, phase: Math.PI, tiltAmp: -0.15, size: 28, yOffset: 6 },
  { type: 'skull',  baseX: 1180, driftAmp: 12, driftSpeed: 0.80, phase: 0.70, tiltAmp: 0.12, size: 18, yOffset: 4 },
  { type: 'skull',  baseX: 2820, driftAmp: 12, driftSpeed: 0.80, phase: 0.70 + Math.PI, tiltAmp: -0.12, size: 18, yOffset: 4 },
  { type: 'bones',  baseX: 720,  driftAmp: 14, driftSpeed: 0.65, phase: 1.10, tiltAmp: 0.20, size: 22, yOffset: 2 },
  { type: 'bones',  baseX: 3280, driftAmp: 14, driftSpeed: 0.65, phase: 1.10 + Math.PI, tiltAmp: -0.20, size: 22, yOffset: 2 },
  { type: 'fish_skeleton', baseX: 1650, driftAmp: 10, driftSpeed: 0.85, phase: 2.70, tiltAmp: 0.20, size: 20, yOffset: 2 },
  { type: 'fish_skeleton', baseX: 2350, driftAmp: 10, driftSpeed: 0.85, phase: 2.70 + Math.PI, tiltAmp: -0.20, size: 20, yOffset: 2 }
];

export const _submergedSkeletons = [
  { type: 'human_full', baseX: 850, depth: 55, bobAmp: 9, bobSpeed: 0.65, driftAmp: 22, driftSpeed: 0.45, phase: 0.20, size: 38, tiltAmp: 0.14, facing: 1 },
  { type: 'human_full', baseX: 3150, depth: 55, bobAmp: 9, bobSpeed: 0.65, driftAmp: 22, driftSpeed: 0.45, phase: 0.20 + Math.PI, size: 38, tiltAmp: -0.14, facing: -1 },
  { type: 'mutant_fish', baseX: 1420, depth: 85, bobAmp: 14, bobSpeed: 0.55, driftAmp: 28, driftSpeed: 0.50, phase: 1.60, size: 64, tiltAmp: 0.18, swimSpeed: 2.8, facing: 1 },
  { type: 'mutant_fish', baseX: 2580, depth: 85, bobAmp: 14, bobSpeed: 0.55, driftAmp: 28, driftSpeed: 0.50, phase: 1.60 + Math.PI, size: 64, tiltAmp: -0.18, swimSpeed: 2.8, facing: -1 },
  { type: 'human_torso', baseX: 420, depth: 120, bobAmp: 10, bobSpeed: 0.55, driftAmp: 18, driftSpeed: 0.38, phase: 0.80, size: 34, tiltAmp: 0.20, facing: 1 },
  { type: 'human_torso', baseX: 3580, depth: 120, bobAmp: 10, bobSpeed: 0.55, driftAmp: 18, driftSpeed: 0.38, phase: 0.80 + Math.PI, size: 34, tiltAmp: -0.20, facing: -1 },
  { type: 'mutant_fish', baseX: 1920, depth: 65, bobAmp: 10, bobSpeed: 0.85, driftAmp: 20, driftSpeed: 0.65, phase: 3.50, size: 46, tiltAmp: 0.20, swimSpeed: 3.6, facing: 1 },
  { type: 'mutant_fish', baseX: 2080, depth: 65, bobAmp: 10, bobSpeed: 0.85, driftAmp: 20, driftSpeed: 0.65, phase: 3.50 + Math.PI, size: 46, tiltAmp: -0.20, swimSpeed: 3.6, facing: -1 }
];
