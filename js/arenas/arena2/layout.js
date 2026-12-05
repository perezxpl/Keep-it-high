// =========================================================================
// ARENAS/ARENA2/LAYOUT.JS - KONFIGURACJA, PLATFORMY, OSLONY, BECZKI I DETALE
// Czysty modul lisciowy danych areny (0 importow, 0 cycles)
// =========================================================================

// =========================================================================
// 1. KONFIGURACJA ARENY (ARENA_2_CONFIG)
// =========================================================================
export const ARENA_2_CONFIG = {
  id: 'ARENA_2',
  alias: 'ARENA_2_SECTOR_X',
  name: 'Toksyczna Rafineria',
  subtitle: 'Sektor X // Ciężki przemysłowy kompleks',
  width: 4000,
  height: 1600,
  bounds: { minX: 0, maxX: 4000, minY: 0, maxY: 1600 },
  hazardZoneY: 1440, // Poziom lustra toksycznego kwasu
  abyssDeathY: 1530,
  spawns: [
    { x: 530,  y: 350,  facing: 1 },  // Platforma A (Góra-Lewo)
    { x: 3470, y: 350,  facing: -1 }, // Platforma B (Góra-Prawo - lustrzane odbicie)
    { x: 540,  y: 1010, facing: 1 },  // Platforma C (Dół-Lewo)
    { x: 3460, y: 1010, facing: -1 }, // Platforma D (Dół-Prawo - lustrzane odbicie)
    { x: 1250, y: 513,  facing: 1 },  // Rampa Górna-Środkowa Lewa (na powierzchni rampy ~583)
    { x: 2750, y: 513,  facing: -1 }, // Rampa Górna-Środkowa Prawa (na powierzchni rampy ~583)
    { x: 2000, y: 650,  facing: 1 }   // Hub Centralny
  ]
};

export const ARENA_2_SECTOR_X = ARENA_2_CONFIG;
export const ARENA_2_PANDORA = ARENA_2_CONFIG; // Alias wstecznej kompatybilności

// =========================================================================
// 2. TABLICA FIZYCZNYCH PLATFORM (ARENA_2_PLATFORMS)
// Turniejowy układ „X / Klepsydra” ze zjazdami pochyłymi (slopes) - 100% symetria X = 2000
// =========================================================================
export const ARENA_2_PLATFORMS = [
  // 1. SUFIT: Wiszące belki techniczne i kratownice (z fizyką uginania, kołysania i blokowaniem strzałów)
  {
    id: 'ceil_pipe_left',
    name: 'Kratownica Sufitowa Lewa',
    x: 650,
    y: 180,
    baseY: 180,
    w: 550,
    h: 16,
    isPlatform: true,
    isDropThrough: true,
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
    name: 'Magistrala Sufitowa Środek',
    x: 1700,
    y: 150,
    baseY: 150,
    w: 600,
    h: 16,
    isPlatform: true,
    isDropThrough: true,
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
    name: 'Kratownica Sufitowa Prawa',
    x: 2800,
    y: 180,
    baseY: 180,
    w: 550,
    h: 16,
    isPlatform: true,
    isDropThrough: true,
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

  // 2. GÓRNE BASTIONY A i B (Pancerne kładki bojowe drop-through)
  {
    id: 'plat_A_top_left',
    name: 'Bastion Górny A (Lewy)',
    x: 180,
    y: 420,
    w: 700,
    h: 32,
    thickness: 32,
    isPlatform: true,
    isDropThrough: true,
    oneWay: true,
    solid: true,
    blocksBullets: true,
    indestructible: true
  },
  {
    id: 'plat_B_top_right',
    name: 'Bastion Górny B (Prawy)',
    x: 3120,
    y: 420,
    w: 700,
    h: 32,
    thickness: 32,
    isPlatform: true,
    isDropThrough: true,
    oneWay: true,
    solid: true,
    blocksBullets: true,
    indestructible: true
  },

  // 3. RAMPY GÓRNE (Ukośne zjazdy łączące bastiony ze środkiem)
  // Z Platformy A ku centrum: od (880, 420) do (1560, 720)
  {
    id: 'ramp_top_left',
    name: 'Rampa Górna Lewa',
    x1: 880,
    y1: 420,
    x2: 1560,
    y2: 720,
    thickness: 18,
    isSlope: true,
    isPlatform: true,
    oneWay: true,
    solid: true,
    blocksBullets: true,
    indestructible: true,
    isDropThrough: true,
    x: 880,
    w: 680,
    y: 420,
    h: 300,
    startY: 420,
    endY: 720,
    surfacePoints: [
      { x: 880, y: 420 },
      { x: 1560, y: 720 }
    ]
  },
  // Z Platformy B ku centrum (lustrzane odbicie): od (3120, 420) do (2440, 720)
  {
    id: 'ramp_top_right',
    name: 'Rampa Górna Prawa',
    x1: 3120,
    y1: 420,
    x2: 2440,
    y2: 720,
    thickness: 18,
    isSlope: true,
    isPlatform: true,
    oneWay: true,
    solid: true,
    blocksBullets: true,
    indestructible: true,
    isDropThrough: true,
    x: 2440,
    w: 680,
    y: 420,
    h: 300,
    startY: 720,
    endY: 420,
    surfacePoints: [
      { x: 2440, y: 720 },
      { x: 3120, y: 420 }
    ]
  },

  // 4. [ŚRODEK] - Centralny hub taktyczny (kratownica nad jeziorem kwasu, idealnie wyśrodkowany X: 1560-2440)
  {
    id: 'center_hub',
    name: 'Centralny Hub Taktyczny',
    x: 1560,
    y: 720,
    w: 880,
    h: 26,
    thickness: 26,
    isPlatform: true,
    isDropThrough: true,
    oneWay: true,
    solid: true,
    blocksBullets: true,
    indestructible: true
  },

  // 5. RAMPY DOLNE (Ukośne zjazdy ze środka na dolne platformy)
  // Ze Środka do Platformy C: od (1560, 720) do (900, 1080)
  {
    id: 'ramp_bot_left',
    name: 'Rampa Dolna Lewa',
    x1: 1560,
    y1: 720,
    x2: 900,
    y2: 1080,
    thickness: 18,
    isSlope: true,
    isPlatform: true,
    oneWay: true,
    solid: true,
    blocksBullets: true,
    indestructible: true,
    isDropThrough: true,
    x: 900,
    w: 660,
    y: 720,
    h: 360,
    startY: 1080,
    endY: 720,
    surfacePoints: [
      { x: 900, y: 1080 },
      { x: 1560, y: 720 }
    ]
  },
  // Ze Środka do Platformy D (lustrzane odbicie): od (2440, 720) do (3100, 1080)
  {
    id: 'ramp_bot_right',
    name: 'Rampa Dolna Prawa',
    x1: 2440,
    y1: 720,
    x2: 3100,
    y2: 1080,
    thickness: 18,
    isSlope: true,
    isPlatform: true,
    oneWay: true,
    solid: true,
    blocksBullets: true,
    indestructible: true,
    isDropThrough: true,
    x: 2440,
    w: 660,
    y: 720,
    h: 360,
    startY: 720,
    endY: 1080,
    surfacePoints: [
      { x: 2440, y: 720 },
      { x: 3100, y: 1080 }
    ]
  },

  // 6. DOLNE BASTIONY C i D (Pozycje obronne bezpośrednio nad kwasem)
  {
    id: 'plat_C_bot_left',
    name: 'Bastion Dolny C (Lewy)',
    x: 180,
    y: 1080,
    w: 720,
    h: 32,
    thickness: 32,
    isPlatform: true,
    isDropThrough: true,
    oneWay: true,
    solid: true,
    blocksBullets: true,
    indestructible: true
  },
  {
    id: 'plat_D_bot_right',
    name: 'Bastion Dolny D (Prawy)',
    x: 3100,
    y: 1080,
    w: 720,
    h: 32,
    thickness: 32,
    isPlatform: true,
    isDropThrough: true,
    oneWay: true,
    solid: true,
    blocksBullets: true,
    indestructible: true
  }
];

// Platformy wiszące z fizyką uginania i blokowaniem strzałów
export const ARENA_2_HANGING_PIPES = ARENA_2_PLATFORMS.filter(p => p.hangingPhysics);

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

// Aliasy wstecznej kompatybilności dla fizyki i orkiestratora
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
// 2B. ELEMENTY TAKTYCZNE I OSŁONY (LEVEL DESIGN - SEKTOR X)
// =========================================================================

// 1. METALOWE SKRZYNIE / OSŁONY BALISTYCZNE (Blokują pociski i graczy - symetria X = 2000)
export const ARENA_2_COVERS = [
  // Bastion górny lewy (A) - osłona od strony środka
  { id: 'cover_A', x: 740, y: 378, w: 54, h: 42, isSolid: true, blocksBullets: true },
  // Bastion górny prawy (B) - osłona od strony środka (idealny mirror: 4000 - (740 + 54) = 3206)
  { id: 'cover_B', x: 3206, y: 378, w: 54, h: 42, isSolid: true, blocksBullets: true },
  // Bastion dolny lewy (C)
  { id: 'cover_C', x: 580, y: 1038, w: 54, h: 42, isSolid: true, blocksBullets: true },
  // Bastion dolny prawy (D) (idealny mirror: 4000 - (580 + 54) = 3366)
  { id: 'cover_D', x: 3366, y: 1038, w: 54, h: 42, isSolid: true, blocksBullets: true }
];

// 2. WYBUCHOWE BECZKI Z TOKSYNAMI (Niszczalne przeszkody środowiskowe - symetria X = 2000)
export const ARENA_2_BARRELS = [
  { id: 'barrel_A_edge', x: 830, y: 384, w: 26, h: 36, hp: 30, maxHp: 30, exploded: false },
  { id: 'barrel_B_edge', x: 3144, y: 384, w: 26, h: 36, hp: 30, maxHp: 30, exploded: false },
  { id: 'barrel_C_mid',  x: 820, y: 1044, w: 26, h: 36, hp: 30, maxHp: 30, exploded: false },
  { id: 'barrel_D_mid',  x: 3154, y: 1044, w: 26, h: 36, hp: 30, maxHp: 30, exploded: false }
];

// 3. CENTRALNY TERMINAL ZAOPATRZENIA (Pick-up w sercu areny: X = 2000)
export const ARENA_2_SUPPLY = {
  x: 1982,
  y: 700,
  w: 36,
  h: 20,
  type: 'AMMO_MEDKIT',
  isAvailable: true,
  respawnTimer: 0,
  respawnDelay: 1200 // 20 sekund przy 60 FPS
};

// Górne przemysłowe koguty alarmowe (Rotating Emergency Beacons) na ścianach w tle (symetria X = 2000)
export const ARENA_2_EMERGENCY_BEACONS = [
  { x: 1000, y: 560, id: 'beacon_1', label: 'BEACON-01' }, // pod górną lewą rampą
  { x: 3000, y: 560, id: 'beacon_4', label: 'BEACON-04' }  // pod górną prawą rampą (lustrzane odbicie)
];

// =========================================================================
// DETALE WIZUALNE KWASU - UNOSZĄCE SIĘ OBIEKTY (ACID FLOTSAM)
// 100% symetria osiowa względem X = 2000 (prealokowane obiekty, 0 alokacji GC w pętli renderującej)
// =========================================================================
export const _acidFlotsam = [
  // 1. Toksyczne beczki z wyciekiem i dymem (symetria X = 2000: |X - 2000| = 1480)
  { type: 'barrel', baseX: 520,  driftAmp: 16, driftSpeed: 0.60, phase: 0.00, tiltAmp: 0.15, size: 28, yOffset: 6 },
  { type: 'barrel', baseX: 3480, driftAmp: 16, driftSpeed: 0.60, phase: Math.PI, tiltAmp: -0.15, size: 28, yOffset: 6 },

  // 2. Dryfujące ludzkie czaszki (symetria X = 2000: |X - 2000| = 820)
  { type: 'skull',  baseX: 1180, driftAmp: 12, driftSpeed: 0.80, phase: 0.70, tiltAmp: 0.12, size: 18, yOffset: 4 },
  { type: 'skull',  baseX: 2820, driftAmp: 12, driftSpeed: 0.80, phase: 0.70 + Math.PI, tiltAmp: -0.12, size: 18, yOffset: 4 },

  // 3. Dryfujące ludzkie kości (symetria X = 2000: |X - 2000| = 1280)
  { type: 'bones',  baseX: 720,  driftAmp: 14, driftSpeed: 0.65, phase: 1.10, tiltAmp: 0.20, size: 22, yOffset: 2 },
  { type: 'bones',  baseX: 3280, driftAmp: 14, driftSpeed: 0.65, phase: 1.10 + Math.PI, tiltAmp: -0.20, size: 22, yOffset: 2 },

  // 4. Ości ryb / szkielety rybie (symetria X = 2000: |X - 2000| = 350)
  { type: 'fish_skeleton', baseX: 1650, driftAmp: 10, driftSpeed: 0.85, phase: 2.70, tiltAmp: 0.20, size: 20, yOffset: 2 },
  { type: 'fish_skeleton', baseX: 2350, driftAmp: 10, driftSpeed: 0.85, phase: 2.70 + Math.PI, tiltAmp: -0.20, size: 20, yOffset: 2 }
];

// =========================================================================
// ZANURZONE SZKIELETY W GŁĘBI KWASU (SUBMERGED SKELETONS - LUDZKIE I RYBIE)
// Pływają w toni cieczy (50-130px pod taflą) z dynamicznym falowaniem i prądem
// 100% symetria osiowa względem X = 2000 (0 alokacji GC w pętli renderującej)
// =========================================================================
export const _submergedSkeletons = [
  // 1. Zatopiony pełny ludzki szkielet (para 1: symetria |X - 2000| = 1150)
  {
    type: 'human_full',
    baseX: 850,
    depth: 55,
    bobAmp: 9,
    bobSpeed: 0.65,
    driftAmp: 22,
    driftSpeed: 0.45,
    phase: 0.20,
    size: 38,
    tiltAmp: 0.14,
    facing: 1
  },
  {
    type: 'human_full',
    baseX: 3150,
    depth: 55,
    bobAmp: 9,
    bobSpeed: 0.65,
    driftAmp: 22,
    driftSpeed: 0.45,
    phase: 0.20 + Math.PI,
    size: 38,
    tiltAmp: -0.14,
    facing: -1
  },

  // 2. Duży prehistoryczny szkielet zmutowanej ryby kwasowej (para 2: symetria |X - 2000| = 580)
  {
    type: 'mutant_fish',
    baseX: 1420,
    depth: 85,
    bobAmp: 14,
    bobSpeed: 0.55,
    driftAmp: 28,
    driftSpeed: 0.50,
    phase: 1.60,
    size: 64,
    tiltAmp: 0.18,
    swimSpeed: 2.8,
    facing: 1
  },
  {
    type: 'mutant_fish',
    baseX: 2580,
    depth: 85,
    bobAmp: 14,
    bobSpeed: 0.55,
    driftAmp: 28,
    driftSpeed: 0.50,
    phase: 1.60 + Math.PI,
    size: 64,
    tiltAmp: -0.18,
    swimSpeed: 2.8,
    facing: -1
  },

  // 3. Zanurzony korpus ludzki na skrajach areny (para 3: symetria |X - 2000| = 1580)
  {
    type: 'human_torso',
    baseX: 420,
    depth: 120,
    bobAmp: 10,
    bobSpeed: 0.55,
    driftAmp: 18,
    driftSpeed: 0.38,
    phase: 0.80,
    size: 34,
    tiltAmp: 0.20,
    facing: 1
  },
  {
    type: 'human_torso',
    baseX: 3580,
    depth: 120,
    bobAmp: 10,
    bobSpeed: 0.55,
    driftAmp: 18,
    driftSpeed: 0.38,
    phase: 0.80 + Math.PI,
    size: 34,
    tiltAmp: -0.20,
    facing: -1
  },

  // 4. Szybki szkielet ryby w pobliżu centrum (para 4: symetria |X - 2000| = 80)
  {
    type: 'mutant_fish',
    baseX: 1920,
    depth: 65,
    bobAmp: 10,
    bobSpeed: 0.85,
    driftAmp: 20,
    driftSpeed: 0.65,
    phase: 3.50,
    size: 46,
    tiltAmp: 0.20,
    swimSpeed: 3.6,
    facing: 1
  },
  {
    type: 'mutant_fish',
    baseX: 2080,
    depth: 65,
    bobAmp: 10,
    bobSpeed: 0.85,
    driftAmp: 20,
    driftSpeed: 0.65,
    phase: 3.50 + Math.PI,
    size: 46,
    tiltAmp: -0.20,
    swimSpeed: 3.6,
    facing: -1
  }
];
