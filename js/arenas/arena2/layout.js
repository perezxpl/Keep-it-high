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
// Asymetryczna Kaskada Grawitacyjna (1080 -> 1420 -> 1760) + gorna petla sufitowa
// =========================================================================
export const ARENA_2_STRUCTURES = [
  // GORNA PETLA POWROTNA (Prawo -> Lewo): 3 schodkowe magistrale sufitowe z fizyka uginania
  {
    id: 'ceil_pipe_left',
    name: 'Rura Sufitowa Zachodnia',
    type: 'hanging_pipe_bridge',
    sprite: 'assets/arena2/arena2_pipe_bridge.webp',
    spriteUrl: 'assets/arena2/arena2_pipe_bridge.webp',
    spriteOffset: { dx: 0, dy: -7, w: 680, h: 140 },
    x: 540,
    y: 720,
    baseY: 720,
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
    y: 560,
    baseY: 560,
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
    x: 2360,
    y: 720,
    baseY: 720,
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

  // 1. STREFA KADZI (X ~ 0..940, poklad Y = 1080, wpieta w lewa sciane X = 0)
  makeClosedStructure({
    id: 'plat_A_top_left',
    name: 'Strefa Kadzi (Bastion Zachodni)',
    spriteUrl: 'assets/arena2/arena2_bastion_west.webp',
    spriteRect: { x: -20, y: 834, w: 960, h: 540 },
    topPoints: [
      { x: 0, y: 1020 },
      { x: 20, y: 1020 },
      { x: 364, y: 1020 },
      { x: 436, y: 1050 },
      { x: 550, y: 1050 },
      { x: 620, y: 1080 },
      { x: 938, y: 1080 }
    ],
    bottomPoints: [
      { x: 938, y: 1100 },
      { x: 885, y: 1148 },
      { x: 815, y: 1224 },
      { x: 710, y: 1284 },
      { x: 595, y: 1289 },
      { x: 455, y: 1359 },
      { x: 375, y: 1314 },
      { x: 265, y: 1300 },
      { x: 145, y: 1238 },
      { x: 60, y: 1152 },
      { x: 0, y: 1068 }
    ]
  }),

  // 7. KOTLOWNIA Z SUWNICA (X ~ 3060..4000, poklad Y = 920, wpieta w prawa sciane X = 4000)
  makeClosedStructure({
    id: 'plat_B_top_right',
    name: 'Kotlownia z Suwnica (Bastion Wschodni)',
    spriteUrl: 'assets/arena2/arena2_bastion_east.webp',
    spriteRect: { x: 3060, y: 708, w: 960, h: 540 },
    topPoints: [
      { x: 3062, y: 920 },
      { x: 3508, y: 920 },
      { x: 3636, y: 960 },
      { x: 4000, y: 960 }
    ],
    bottomPoints: [
      { x: 4000, y: 1014 },
      { x: 3940, y: 1094 },
      { x: 3820, y: 1156 },
      { x: 3640, y: 1190 },
      { x: 3515, y: 1234 },
      { x: 3350, y: 1196 },
      { x: 3240, y: 1128 },
      { x: 3145, y: 1080 },
      { x: 3062, y: 954 }
    ]
  }),

  // 2. RAMPA KASKADOWA ZACHODNIA: spadek \ od (938, 1080) do (1542, 1420)
  makeClosedStructure({
    id: 'ramp_west_cascade',
    name: 'Rampa Kaskadowa Zachodnia',
    type: 'industrial_ramp_polygon',
    spriteUrl: 'assets/arena2/arena2_ramp_west.webp',
    spriteRect: { x: 910, y: 1020, w: 640, h: 536 },
    flipX: true,
    topPoints: [
      { x: 938, y: 1080 },
      { x: 1542, y: 1420 }
    ],
    bottomPoints: [
      { x: 1542, y: 1454 },
      { x: 1465, y: 1495 },
      { x: 1340, y: 1480 },
      { x: 1200, y: 1420 },
      { x: 1050, y: 1330 },
      { x: 938, y: 1190 }
    ],
    extra: { isRamp: true, isSlope: true }
  }),

  // 3. MOST KONTROLNY NAD ODPLYWEM (X ~ 1540..2460, poklad Y = 1420, 60 px nad peakY = 1480)
  makeClosedStructure({
    id: 'center_hub',
    name: 'Most Kontrolny nad Odplywem',
    spriteUrl: 'assets/arena2/arena2_center_hub.webp',
    spriteRect: { x: 1540, y: 1336, w: 920, h: 320 },
    topPoints: [
      { x: 1542, y: 1420 },
      { x: 2458, y: 1420 }
    ],
    bottomPoints: [
      { x: 2458, y: 1454 },
      { x: 2400, y: 1568 },
      { x: 2295, y: 1610 },
      { x: 1705, y: 1610 },
      { x: 1600, y: 1568 },
      { x: 1542, y: 1454 }
    ],
    extra: {
      valveMount: { x: 2140, y: 1420 }
    }
  }),

  // 4. RAMPA KASKADOWA WSCHODNIA: spadek \ od (2458, 1420) do (3042, 1760)
  makeClosedStructure({
    id: 'ramp_east_cascade',
    name: 'Rampa Kaskadowa Wschodnia',
    type: 'industrial_ramp_polygon',
    spriteUrl: 'assets/arena2/arena2_ramp_west.webp',
    spriteRect: { x: 2430, y: 1356, w: 640, h: 550 },
    flipX: true,
    topPoints: [
      { x: 2458, y: 1420 },
      { x: 3042, y: 1760 }
    ],
    bottomPoints: [
      { x: 3042, y: 1798 },
      { x: 2965, y: 1840 },
      { x: 2840, y: 1825 },
      { x: 2700, y: 1760 },
      { x: 2560, y: 1668 },
      { x: 2458, y: 1530 }
    ],
    extra: { isRamp: true, isSlope: true }
  }),

  // 6. DOLNY DOK WLOTOWY (X ~ 160..920, poklad Y = 1760, pod Strefa Kadzi)
  makeClosedStructure({
    id: 'plat_C_bot_left',
    name: 'Dolny Dok Wlotowy C (Zachod)',
    spriteUrl: 'assets/arena2/arena2_lower_dock_west.webp',
    spriteRect: { x: 160, y: 1674, w: 760, h: 360 },
    topPoints: [
      { x: 162, y: 1778 },
      { x: 216, y: 1760 },
      { x: 918, y: 1760 }
    ],
    bottomPoints: [
      { x: 918, y: 1796 },
      { x: 860, y: 1894 },
      { x: 800, y: 1978 },
      { x: 775, y: 1978 },
      { x: 775, y: 1900 },
      { x: 305, y: 1900 },
      { x: 305, y: 1978 },
      { x: 275, y: 1978 },
      { x: 225, y: 1894 },
      { x: 162, y: 1796 }
    ],
    extra: {
      steamVents: [
        { x: 870, y: 1760 }
      ]
    }
  }),

  // 5. DOLNY DOK POMP (X ~ 3040..3800, poklad Y = 1760, na koncu kaskady pod suwnica)
  makeClosedStructure({
    id: 'plat_D_bot_right',
    name: 'Dolny Dok Pomp D (Wschod)',
    spriteUrl: 'assets/arena2/arena2_lower_dock_east.webp',
    spriteRect: { x: 3040, y: 1672, w: 760, h: 360 },
    topPoints: [
      { x: 3042, y: 1760 },
      { x: 3744, y: 1760 },
      { x: 3798, y: 1778 }
    ],
    bottomPoints: [
      { x: 3798, y: 1798 },
      { x: 3725, y: 1894 },
      { x: 3600, y: 1954 },
      { x: 3480, y: 1974 },
      { x: 3360, y: 1974 },
      { x: 3240, y: 1954 },
      { x: 3115, y: 1894 },
      { x: 3042, y: 1798 }
    ],
    extra: {
      steamVents: [
        { x: 3110, y: 1760 }
      ]
    }
  })
];

// =========================================================================
// 2. ELEMENTY TAKTYCZNE: 4 OSLONY PRZEMYSLOWE, 4 BECZKI, ZAOPATRZENIE, KOGUTY
// =========================================================================
export const ARENA_2_COVERS = [
  { id: 'cover_A', name: 'Oslona Przemyslowa A', type: 'industrial_cover', x: 680,  y: 1038, w: 54, h: 42, isCover: true, isPlatform: true, isSolid: true, solid: true, blocksBullets: true, intact: true, indestructible: true },
  { id: 'cover_B', name: 'Oslona Przemyslowa B', type: 'industrial_cover', x: 3200, y: 878,  w: 54, h: 42, isCover: true, isPlatform: true, isSolid: true, solid: true, blocksBullets: true, intact: true, indestructible: true },
  { id: 'cover_C', name: 'Oslona Przemyslowa C', type: 'industrial_cover', x: 620,  y: 1718, w: 54, h: 42, isCover: true, isPlatform: true, isSolid: true, solid: true, blocksBullets: true, intact: true, indestructible: true },
  { id: 'cover_D', name: 'Oslona Przemyslowa D', type: 'industrial_cover', x: 3320, y: 1718, w: 54, h: 42, isCover: true, isPlatform: true, isSolid: true, solid: true, blocksBullets: true, intact: true, indestructible: true }
];

export const ARENA_2_PLATFORMS = [
  ...ARENA_2_STRUCTURES,
  ...ARENA_2_COVERS
];

export const ARENA_2_BARRELS = [
  { id: 'barrel_A_edge', x: 860,  y: 1042, w: 26, h: 38, hp: 30, maxHp: 30, exploded: false },
  { id: 'barrel_B_edge', x: 3120, y: 882,  w: 26, h: 38, hp: 30, maxHp: 30, exploded: false },
  { id: 'barrel_C_mid',  x: 740,  y: 1722, w: 26, h: 38, hp: 30, maxHp: 30, exploded: false },
  { id: 'barrel_D_mid',  x: 3230, y: 1722, w: 26, h: 38, hp: 30, maxHp: 30, exploded: false }
];

export const ARENA_2_SUPPLY = {
  x: 1862,
  y: 1400,
  w: 36,
  h: 20,
  type: 'AMMO_MEDKIT',
  isAvailable: true,
  respawnTimer: 0,
  respawnDelay: 1200
};

export const ARENA_2_VALVE = {
  id: 'arena2_emergency_valve',
  x: 2118,
  y: 1366,
  w: 44,
  h: 54,
  cx: 2140,
  cy: 1393,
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
  { id: 'sluice_west_outer',  x: 20,   y: 1280, w: 120, h: 780, streamX: 80,   chuteY: 1360, streamWidth: 30 },
  { id: 'sluice_west_inner',  x: 1250, y: 500,  w: 240, h: 980, streamX: 1370, chuteY: 580,  streamWidth: 36 },
  { id: 'sluice_east_inner',  x: 2560, y: 880,  w: 240, h: 760, streamX: 2680, chuteY: 960,  streamWidth: 36 },
  { id: 'sluice_east_outer',  x: 3840, y: 1260, w: 130, h: 800, streamX: 3905, chuteY: 1340, streamWidth: 30 }
];

export const ARENA_2_TURBINE_ZONE = {
  centerX: 2000,
  minX: 1830,
  maxX: 2170,
  topY: 560,
  taperY: 740,
  bottomY: 1420
};

export const ARENA_2_EMERGENCY_BEACONS = [
  { x: 920,  y: 1000, id: 'beacon_1', label: 'BEACON-01' },
  { x: 3080, y: 840,  id: 'beacon_4', label: 'BEACON-04' }
];

export const ARENA_2_STEAM_VENTS = [
  { id: 'vent_c1', x: 870,  y: 1760, w: 56, dockId: 'plat_C_bot_left',  dirX: 1,  impulseVx: 3.0,  impulseVy: -17.2 },
  { id: 'vent_d1', x: 3110, y: 1760, w: 56, dockId: 'plat_D_bot_right', dirX: -1, impulseVx: -3.6, impulseVy: -24.5 }
];

// =========================================================================
// 3. WARSTWA PODPOR KONSTRUKCYJNYCH (NIEKOLIZYJNA, ZA BRYLAMI PLATFORM)
// =========================================================================
export const ARENA_2_SUPPORT_PILLARS = [
  { x: 268,  y: 1894, w: 54, bottomY: 2400, hasBracing: false },
  { x: 760,  y: 1894, w: 54, bottomY: 2400, hasBracing: false },
  { x: 1628, y: 1560, w: 64, bottomY: 2400, hasBracing: false },
  { x: 2308, y: 1560, w: 64, bottomY: 2400, hasBracing: false },
  { x: 3176, y: 1894, w: 54, bottomY: 2400, hasBracing: false },
  { x: 3650, y: 1894, w: 54, bottomY: 2400, hasBracing: false }
];

export const ARENA_2_WALL_BRACKETS = [
  { wallX: 0,    anchorX: 240,  topY: 1020, botY: 1238, side: 'left' },
  { wallX: 4000, anchorX: 3740, topY: 960,  botY: 1190, side: 'right' }
];

export const ARENA_2_SUSPENSION_CABLES = [];

// =========================================================================
// 4. KONFIGURACJA ARENY I 7 ZSYNCHRONIZOWANYCH SPAWNOW (4000 x 2400)
// =========================================================================
function getStructureSurfaceY(id, x) {
  const s = ARENA_2_STRUCTURES.find(p => p && p.id === id);
  if (!s) return 1420;
  if (Array.isArray(s.surfacePoints)) return sampleSurfaceY(s.surfacePoints, x);
  return s.y ?? 1420;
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
  mainDeckY: 1420,
  spawns: [
    { x: 240,  y: Math.round(getStructureSurfaceY('plat_A_top_left', 252) - 72),    facing: 1 },
    { x: 3760, y: Math.round(getStructureSurfaceY('plat_B_top_right', 3772) - 72),  facing: -1 },
    { x: 420,  y: Math.round(getStructureSurfaceY('plat_C_bot_left', 432) - 72),    facing: 1 },
    { x: 3560, y: Math.round(getStructureSurfaceY('plat_D_bot_right', 3572) - 72),  facing: -1 },
    { x: 1230, y: Math.round(getStructureSurfaceY('ramp_west_cascade', 1242) - 72), facing: 1 },
    { x: 2740, y: Math.round(getStructureSurfaceY('ramp_east_cascade', 2752) - 72), facing: -1 },
    { x: 1988, y: Math.round(getStructureSurfaceY('center_hub', 2000) - 72),        facing: 1 }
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
