// =========================================================================
// ARENAS/ARENA2/LAYOUT.JS - TOKSYCZNE SCIEKI (4000x2400 PX)
// Architektura "Stalowych Estakad" ze 100% nieprzebijalnymi stropami (oneWay: false)
// Skalibrowana 1:1 do 5 modularnych sprite'ow WebP (0 importow, 0 cykli, ZERO EMOJIS)
// =========================================================================

function sampleSurfaceY(points, x) {
  if (!Array.isArray(points) || points.length === 0) return 1360;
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
  renderMode = 'tiled_deck',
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
    renderMode,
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
    blocksMovement: true,
    isPlatform: true,
    isGround: true,
    oneWay: false,
    allowDropThrough: false,
    isDropThrough: false,
    dropThrough: false,
    solid: true,
    blocksBullets: true,
    isCover: false,
    indestructible: true,
    ...extra
  };
}

// =========================================================================
// 1. TABLICA FIZYCZNYCH ESTAKAD I RAMP (6 STROPOW + 2 RAMPY ONE-WAY)
// =========================================================================
export const ARENA_2_STRUCTURES = [
  // 1. Dolny Tor Zachodni (X = -3..871, wpiety w lewa sciane X = 0)
  makeClosedStructure({
    id: 'gantry_low_west',
    name: 'Dolny Tor Zachodni',
    renderMode: 'tiled_deck',
    spriteUrl: 'assets/arena2/gantry_deck.webp',
    spriteRect: { x: 0, y: 1720, w: 880, h: 128 },
    topPoints: [
      { x: -3, y: 1736 },
      { x: 871, y: 1735 }
    ],
    bottomPoints: [
      { x: 880, y: 1832 },
      { x: 0, y: 1832 }
    ],
    extra: {
      steamVents: [
        { x: 820, y: 1735 }
      ]
    }
  }),

  // 2. Rampa Zachodnia: wznios / od (869, 1737) do (1595, 1379)
  makeClosedStructure({
    id: 'gantry_ramp_west',
    name: 'Rampa Zachodnia',
    type: 'industrial_ramp_polygon',
    renderMode: 'ramp',
    spriteUrl: 'assets/arena2/gantry_ramp.webp',
    spriteRect: { x: 880, y: 1377, w: 720, h: 456 },
    topPoints: [
      { x: 869, y: 1737 },
      { x: 1590, y: 1379 },
      { x: 1595, y: 1379 }
    ],
    bottomPoints: [
      { x: 1620, y: 1472 },
      { x: 1600, y: 1472 },
      { x: 880, y: 1832 },
      { x: 860, y: 1832 }
    ],
    extra: {
      isRamp: true,
      isSlope: true,
      blocksMovement: true,
      oneWay: true,
      allowDropThrough: true,
      isDropThrough: true,
      dropThrough: true,
      blocksBullets: false,
      blocksCeiling: false
    }
  }),

  // 3. Glowna Estakada (X = 1593..2476, 110 px nad peakY = 1480)
  makeClosedStructure({
    id: 'gantry_center_main',
    name: 'Glowna Estakada',
    renderMode: 'tiled_deck',
    spriteUrl: 'assets/arena2/gantry_deck.webp',
    spriteRect: { x: 1600, y: 1360, w: 880, h: 128 },
    topPoints: [
      { x: 1593, y: 1380 },
      { x: 1597, y: 1378 },
      { x: 2476, y: 1370 }
    ],
    bottomPoints: [
      { x: 2480, y: 1472 },
      { x: 1604, y: 1472 }
    ],
    extra: {
      valveMount: { x: 2280, y: 1372 }
    }
  }),

  // 4. Rampa Wschodnia: wznios / od (2476, 1374) do (3217, 1014)
  makeClosedStructure({
    id: 'gantry_ramp_east',
    name: 'Rampa Wschodnia',
    type: 'industrial_ramp_polygon',
    renderMode: 'ramp',
    spriteUrl: 'assets/arena2/gantry_ramp.webp',
    spriteRect: { x: 2480, y: 1017, w: 720, h: 456 },
    topPoints: [
      { x: 2476, y: 1374 },
      { x: 2477, y: 1374 },
      { x: 3196, y: 1018 },
      { x: 3217, y: 1014 }
    ],
    bottomPoints: [
      { x: 3220, y: 1112 },
      { x: 3200, y: 1112 },
      { x: 2480, y: 1472 },
      { x: 2460, y: 1472 }
    ],
    extra: {
      isRamp: true,
      isSlope: true,
      blocksMovement: true,
      oneWay: true,
      allowDropThrough: true,
      isDropThrough: true,
      dropThrough: true,
      blocksBullets: false,
      blocksCeiling: false
    }
  }),

  // 5. Gorny Tor Wschodni (X = 3204..4025, wpiety w prawa sciane X = 4000)
  makeClosedStructure({
    id: 'gantry_top_east',
    name: 'Gorny Tor Wschodni',
    renderMode: 'tiled_deck',
    spriteUrl: 'assets/arena2/gantry_deck.webp',
    spriteRect: { x: 3200, y: 1000, w: 800, h: 128 },
    topPoints: [
      { x: 3204, y: 1022 },
      { x: 3215, y: 1014 },
      { x: 4025, y: 1009 }
    ],
    bottomPoints: [
      { x: 4000, y: 1112 },
      { x: 3204, y: 1112 }
    ]
  }),

  // 6. Gorny Tor Zachodni (X = -9..1083, przeswit nad Dolnym Torem Zachodnim)
  makeClosedStructure({
    id: 'gantry_top_west',
    name: 'Gorny Tor Zachodni',
    renderMode: 'tiled_deck',
    spriteUrl: 'assets/arena2/gantry_deck.webp',
    spriteRect: { x: 0, y: 980, w: 1080, h: 128 },
    topPoints: [
      { x: -9, y: 991 },
      { x: 1083, y: 988 }
    ],
    bottomPoints: [
      { x: 1080, y: 1092 },
      { x: 0, y: 1092 }
    ]
  }),

  // 7. Dolny Tor Wschodni (X = 3201..3997, przeswit pod Gornym Torem Wschodnim)
  makeClosedStructure({
    id: 'gantry_low_east',
    name: 'Dolny Tor Wschodni',
    renderMode: 'tiled_deck',
    spriteUrl: 'assets/arena2/gantry_deck.webp',
    spriteRect: { x: 3200, y: 1720, w: 800, h: 128 },
    topPoints: [
      { x: 3201, y: 1731 },
      { x: 3997, y: 1729 }
    ],
    bottomPoints: [
      { x: 4000, y: 1832 },
      { x: 3200, y: 1832 }
    ],
    extra: {
      steamVents: [
        { x: 3250, y: 1731 }
      ]
    }
  }),

  // 8. Gorna Kladka Stropowa (X = 1636..2361, twardy nieprzebijalny strop oneWay: false)
  makeClosedStructure({
    id: 'gantry_high_mid',
    name: 'Gorna Kladka Stropowa',
    renderMode: 'tiled_deck',
    spriteUrl: 'assets/arena2/gantry_deck.webp',
    spriteRect: { x: 1640, y: 580, w: 720, h: 128 },
    topPoints: [
      { x: 1636, y: 592 },
      { x: 2361, y: 590 }
    ],
    bottomPoints: [
      { x: 2360, y: 692 },
      { x: 1640, y: 692 }
    ]
  })
];

// =========================================================================
// 2. ELEMENTY TAKTYCZNE: 4 OSLONY PRZEMYSLOWE, 4 BECZKI, ZAOPATRZENIE, ZAWOR
// =========================================================================
export const ARENA_2_COVERS = [
  { id: 'cover_A', name: 'Oslona Przemyslowa A', type: 'industrial_cover', x: 560,  y: 948,  w: 118, h: 42, blocksMovement: true, oneWay: false, allowDropThrough: false, isDropThrough: false, dropThrough: false, isCover: true, isPlatform: true, isSolid: true, solid: true, blocksBullets: true, intact: true, indestructible: true },
  { id: 'cover_B', name: 'Oslona Przemyslowa B', type: 'industrial_cover', x: 3403, y: 972,  w: 118, h: 42, blocksMovement: true, oneWay: false, allowDropThrough: false, isDropThrough: false, dropThrough: false, isCover: true, isPlatform: true, isSolid: true, solid: true, blocksBullets: true, intact: true, indestructible: true },
  { id: 'cover_C', name: 'Oslona Przemyslowa C', type: 'industrial_cover', x: 559,  y: 1691, w: 118, h: 42, blocksMovement: true, oneWay: false, allowDropThrough: false, isDropThrough: false, dropThrough: false, isCover: true, isPlatform: true, isSolid: true, solid: true, blocksBullets: true, intact: true, indestructible: true },
  { id: 'cover_D', name: 'Oslona Przemyslowa D', type: 'industrial_cover', x: 3480, y: 1688, w: 118, h: 42, blocksMovement: true, oneWay: false, allowDropThrough: false, isDropThrough: false, dropThrough: false, isCover: true, isPlatform: true, isSolid: true, solid: true, blocksBullets: true, intact: true, indestructible: true }
];

export const ARENA_2_PLATFORMS = [
  ...ARENA_2_STRUCTURES,
  ...ARENA_2_COVERS
];

export const ARENA_2_BARRELS = [
  { id: 'barrel_A_edge', x: 860,  y: 951,  w: 26, h: 38, hp: 30, maxHp: 30, exploded: false },
  { id: 'barrel_B_edge', x: 3320, y: 975,  w: 26, h: 38, hp: 30, maxHp: 30, exploded: false },
  { id: 'barrel_C_mid',  x: 700,  y: 1697, w: 26, h: 38, hp: 30, maxHp: 30, exploded: false },
  { id: 'barrel_D_mid',  x: 3360, y: 1693, w: 26, h: 38, hp: 30, maxHp: 30, exploded: false }
];

export const ARENA_2_SUPPLY = {
  x: 1802,
  y: 1356,
  w: 36,
  h: 20,
  type: 'AMMO_MEDKIT',
  isAvailable: true,
  respawnTimer: 0,
  respawnDelay: 1200
};

export const ARENA_2_VALVE = {
  id: 'arena2_emergency_valve',
  x: 2252,
  y: 1272,
  w: 56,
  h: 100,
  cx: 2280,
  cy: 1322,
  hp: 90,
  maxHp: 90,
  state: 'READY', // 'READY' | 'TRIGGERED' | 'COOLDOWN'
  cooldownTimer: 0,
  cooldownDuration: 15.0,
  hitFlashTimer: 0,
  wheelAngle: 0,
  wheelSpinVel: 0
};

// Przelewy przemyslowe wbudowane w sciany oporowe (X=0 / X=4000) oraz pod spodem Glownej Estakady
export const ARENA_2_SLUICE_BAYS = [
  { id: 'sluice_west_wall',   mount: 'left_wall',  x: 0,    y: 1848, w: 96, h: 64, streamX: 68,   chuteY: 1912, streamWidth: 24 },
  { id: 'sluice_center_west', mount: 'deck',       x: 1788, y: 1472, w: 84, h: 52, streamX: 1830, chuteY: 1524, streamWidth: 26 },
  { id: 'sluice_center_east', mount: 'deck',       x: 2208, y: 1472, w: 84, h: 52, streamX: 2250, chuteY: 1524, streamWidth: 26 },
  { id: 'sluice_east_wall',   mount: 'right_wall', x: 3904, y: 1848, w: 96, h: 64, streamX: 3932, chuteY: 1912, streamWidth: 24 }
];

// Kratka wywiewu cisnieniowego na pokladzie Glownej Estakady (X=1920..2160, Y=590..1374)
export const ARENA_2_TURBINE_ZONE = {
  centerX: 2040,
  minX: 1920,
  maxX: 2160,
  topY: 590,
  taperY: 740,
  bottomY: 1374
};

export const ARENA_2_EMERGENCY_BEACONS = [
  { x: 1050, y: 964, id: 'beacon_1', label: 'BEACON-01' },
  { x: 3230, y: 990, id: 'beacon_4', label: 'BEACON-04' }
];

export const ARENA_2_STEAM_VENTS = [
  { id: 'vent_c1', x: 820,  y: 1735, w: 64, dockId: 'gantry_low_west', dirX: 1,  impulseVx: 6.5,   impulseVy: -17.6 },
  { id: 'vent_d1', x: 3250, y: 1731, w: 64, dockId: 'gantry_low_east', dirX: -1, impulseVx: -11.5, impulseVy: -14.8 }
];

// =========================================================================
// 3. PIONOWE FILARY WEZLOWE (gantry_pillar_joint.webp) ORAZ PODWIESZENIE STROPU
// =========================================================================
export const ARENA_2_SUPPORT_PILLARS = [
  { id: 'pillar_joint_low_west',    x: 880,  y: 1720, capY: 1720, bottomY: 2400, behindDecks: false },
  { id: 'pillar_joint_top_west',    x: 1040, y: 1060, capY: 1060, bottomY: 2400, behindDecks: true },
  { id: 'pillar_joint_center_west', x: 1600, y: 1392, capY: 1392, bottomY: 2400, behindDecks: false },
  { id: 'pillar_joint_center_east', x: 2480, y: 1360, capY: 1360, bottomY: 2400, behindDecks: false },
  { id: 'pillar_joint_east',        x: 3200, y: 1032, capY: 1032, lowCapY: 1720, bottomY: 2400, behindDecks: false }
];

export const ARENA_2_WALL_BRACKETS = [
  { wallX: 0,    anchorX: 180,  topY: 980,  botY: 1092, side: 'left' },
  { wallX: 0,    anchorX: 180,  topY: 1720, botY: 1832, side: 'left' },
  { wallX: 4000, anchorX: 3820, topY: 1000, botY: 1112, side: 'right' },
  { wallX: 4000, anchorX: 3820, topY: 1720, botY: 1832, side: 'right' }
];

// Dwa przygaszone slupy trzonu gantry_pillar_joint podwieszajace Gorna Kladke Stropowa (Y=0..580)
export const ARENA_2_SUSPENSION_CABLES = [
  { x: 1720, topY: 0, bottomY: 580, thickness: 62 },
  { x: 2280, topY: 0, bottomY: 580, thickness: 62 }
];

// =========================================================================
// 4. KONFIGURACJA ARENY I 7 ZSYNCHRONIZOWANYCH SPAWNOW (4000 x 2400)
// =========================================================================
function getStructureSurfaceY(id, x) {
  const s = ARENA_2_STRUCTURES.find(p => p && p.id === id);
  if (!s) return 1360;
  if (Array.isArray(s.surfacePoints)) return sampleSurfaceY(s.surfacePoints, x);
  return s.y ?? 1360;
}

export const ARENA_2_CONFIG = {
  id: 'ARENA_2',
  alias: 'ARENA_2_SECTOR_X',
  name: 'Toksyczne Scieki',
  subtitle: 'Sektor X // Stalowe Estakady',
  width: 4000,
  height: 2400,
  bounds: { minX: 0, maxX: 4000, minY: 0, maxY: 2400 },
  hazardZoneY: 2160,
  abyssDeathY: 2260,
  mainDeckY: 1360,
  spawns: [
    { x: 240,  y: Math.round(getStructureSurfaceY('gantry_top_west', 252) - 72),    facing: 1 },
    { x: 3760, y: Math.round(getStructureSurfaceY('gantry_top_east', 3772) - 72),   facing: -1 },
    { x: 320,  y: Math.round(getStructureSurfaceY('gantry_low_west', 332) - 72),    facing: 1 },
    { x: 3680, y: Math.round(getStructureSurfaceY('gantry_low_east', 3692) - 72),   facing: -1 },
    { x: 1230, y: Math.round(getStructureSurfaceY('gantry_ramp_west', 1242) - 72),  facing: 1 },
    { x: 2830, y: Math.round(getStructureSurfaceY('gantry_ramp_east', 2842) - 72),  facing: -1 },
    { x: 1700, y: Math.round(getStructureSurfaceY('gantry_center_main', 1712) - 72), facing: 1 }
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
  { type: 'human_full', baseX: 650,  depth: 55, bobAmp: 9, bobSpeed: 0.65, driftAmp: 22, driftSpeed: 0.45, phase: 0.20, size: 38, tiltAmp: 0.14, facing: 1 },
  { type: 'human_full', baseX: 3350, depth: 55, bobAmp: 9, bobSpeed: 0.65, driftAmp: 22, driftSpeed: 0.45, phase: 0.20 + Math.PI, size: 38, tiltAmp: -0.14, facing: -1 },
  { type: 'mutant_fish', baseX: 1380, depth: 85, bobAmp: 14, bobSpeed: 0.55, driftAmp: 28, driftSpeed: 0.50, phase: 1.60, size: 64, tiltAmp: 0.18, swimSpeed: 2.8, facing: 1 },
  { type: 'mutant_fish', baseX: 2620, depth: 85, bobAmp: 14, bobSpeed: 0.55, driftAmp: 28, driftSpeed: 0.50, phase: 1.60 + Math.PI, size: 64, tiltAmp: -0.18, swimSpeed: 2.8, facing: -1 },
  { type: 'human_torso', baseX: 380, depth: 120, bobAmp: 10, bobSpeed: 0.55, driftAmp: 18, driftSpeed: 0.38, phase: 0.80, size: 34, tiltAmp: 0.20, facing: 1 },
  { type: 'human_torso', baseX: 3620, depth: 120, bobAmp: 10, bobSpeed: 0.55, driftAmp: 18, driftSpeed: 0.38, phase: 0.80 + Math.PI, size: 34, tiltAmp: -0.20, facing: -1 },
  { type: 'mutant_fish', baseX: 1920, depth: 65, bobAmp: 10, bobSpeed: 0.85, driftAmp: 20, driftSpeed: 0.65, phase: 3.50, size: 46, tiltAmp: 0.20, swimSpeed: 3.6, facing: 1 },
  { type: 'mutant_fish', baseX: 2140, depth: 65, bobAmp: 10, bobSpeed: 0.85, driftAmp: 20, driftSpeed: 0.65, phase: 3.50 + Math.PI, size: 46, tiltAmp: -0.20, swimSpeed: 3.6, facing: -1 }
];
