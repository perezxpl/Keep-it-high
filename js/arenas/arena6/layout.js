// =========================================================================
// ARENAS/ARENA6/LAYOUT.JS - SEKTOR 06: ZAPORA KANIONU (4000x1714 PX)
// Symetryczna arena 2D zaprojektowana pod CTF 5v5, TDM i FFA.
// Czysty modul lisciowy (0 importow). ZERO EMOJIS.
// =========================================================================

export const ARENA_6_WORLD_W = 4000;
export const ARENA_6_WORLD_H = 1714; // Dokladna proporcja 2986:1280 obrazu arena6_canyon_ctf.webp

export const ARENA_6_CTF_BASES = Object.freeze({
  blue: Object.freeze({ x: 480, y: 975 }),
  red: Object.freeze({ x: 3520, y: 975 })
});

export const ARENA_6_CONFIG = {
  id: 'arena-6',
  alias: 'ARENA_6_CANYON_DAM',
  name: 'Zapora Kanionu',
  subtitle: 'Sektor 06 // Zapora Kanionu CTF 5v5',
  width: ARENA_6_WORLD_W,
  height: ARENA_6_WORLD_H,
  bounds: { minX: 0, maxX: ARENA_6_WORLD_W, minY: 0, maxY: ARENA_6_WORLD_H },
  mainDeckY: 1232,
  hazardZoneY: 1625,
  abyssDeathY: 1670,
  ctfBases: ARENA_6_CTF_BASES,
  // 10 symetrycznych punktow spawnu (5 Niebieskich w lewym bunkrze + 5 Czerwonych w prawym)
  // Konwencja Y = surfaceY - 72
  spawns: [
    // Niebiescy (CYAN - lewy bunkier i balkony)
    { x: 260,  y: 975 - 72,  facing: 1, team: 'CYAN' },
    { x: 260,  y: 708 - 72,  facing: 1, team: 'CYAN' },
    { x: 740,  y: 708 - 72,  facing: 1, team: 'CYAN' },
    { x: 280,  y: 1232 - 72, facing: 1, team: 'CYAN' },
    { x: 1120, y: 1254 - 72, facing: 1, team: 'CYAN' },
    // Czerwoni (ORANGE - prawy bunkier i balkony, dokladne lustro 4000 - x)
    { x: 3740, y: 975 - 72,  facing: -1, team: 'ORANGE' },
    { x: 3740, y: 708 - 72,  facing: -1, team: 'ORANGE' },
    { x: 3260, y: 708 - 72,  facing: -1, team: 'ORANGE' },
    { x: 3720, y: 1232 - 72, facing: -1, team: 'ORANGE' },
    { x: 2880, y: 1254 - 72, facing: -1, team: 'ORANGE' }
  ]
};

/**
 * Symetryczne platformy kolizyjne dopasowane 1:1 do malarskiego tla assets/arena6_canyon_ctf.webp.
 * Niewidoczne w renderze standardowym (cala grafika z .webp), w pelni wspierane przez
 * fizyke postaci, pociski, flagi CTF oraz automatyczny navgraph botow 5v5.
 */
export const ARENA_6_PLATFORMS = [
  // === SCIANY KRAWEDZIOWE KANIONU ===
  {
    id: 'a6_wall_left',
    x: 0,
    y: 0,
    w: 110,
    h: ARENA_6_WORLD_H,
    solid: true,
    isWall: true,
    isPlatform: false,
    blocksMovement: true,
    blocksBullets: true
  },
  {
    id: 'a6_wall_right',
    x: 3890,
    y: 0,
    w: 110,
    h: ARENA_6_WORLD_H,
    solid: true,
    isWall: true,
    isPlatform: false,
    blocksMovement: true,
    blocksBullets: true
  },

  // === LEWY BUNKIER (BAZA NIEBIESKICH / CYAN) ===
  {
    id: 'a6_bunker_left_roof',
    x: 110,
    y: 375,
    w: 460,
    h: 72,
    solid: true,
    isPlatform: true,
    oneWay: false,
    blocksBullets: true
  },
  {
    id: 'a6_bunker_left_roof_lip',
    x: 570,
    y: 445,
    w: 155,
    h: 42,
    solid: true,
    isPlatform: true,
    oneWay: false,
    blocksBullets: true
  },
  {
    id: 'a6_bunker_left_floor3',
    x: 110,
    y: 708,
    w: 785,
    h: 20,
    solid: true,
    isPlatform: true,
    oneWay: true,
    blocksBullets: false
  },
  {
    id: 'a6_bunker_left_floor2',
    x: 110,
    y: 975,
    w: 885,
    h: 20,
    solid: true,
    isPlatform: true,
    oneWay: true,
    blocksBullets: false
  },
  {
    id: 'a6_bunker_left_floor1',
    x: 110,
    y: 1232,
    w: 680,
    h: 42,
    solid: true,
    isPlatform: true,
    oneWay: false,
    blocksBullets: true
  },
  {
    id: 'a6_bunker_left_tunnel_grate',
    x: 790,
    y: 1236,
    w: 165,
    h: 20,
    solid: true,
    isPlatform: true,
    oneWay: true,
    blocksBullets: false
  },
  {
    id: 'a6_rock_ledge_left',
    x: 955,
    y: 1254,
    w: 730,
    h: 74,
    solid: true,
    isPlatform: true,
    oneWay: false,
    blocksBullets: true
  },
  {
    id: 'a6_lower_dock_left',
    x: 1685,
    y: 1272,
    w: 230,
    h: 22,
    solid: true,
    isPlatform: true,
    oneWay: true,
    blocksBullets: false
  },
  {
    id: 'a6_cliff_lower_left',
    x: 0,
    y: 1274,
    w: 790,
    h: 440,
    solid: true,
    isWall: true,
    isPlatform: false,
    blocksMovement: true,
    blocksBullets: true
  },
  {
    id: 'a6_tunnel_left_floor',
    x: 790,
    y: 1572,
    w: 875,
    h: 64,
    solid: true,
    isPlatform: true,
    oneWay: false,
    blocksBullets: true
  },

  // === PRAWY BUNKIER (BAZA CZERWONYCH / ORANGE - LUSTRZANE ODBICIE) ===
  {
    id: 'a6_bunker_right_roof',
    x: 3430,
    y: 375,
    w: 460,
    h: 72,
    solid: true,
    isPlatform: true,
    oneWay: false,
    blocksBullets: true
  },
  {
    id: 'a6_bunker_right_roof_lip',
    x: 3275,
    y: 445,
    w: 155,
    h: 42,
    solid: true,
    isPlatform: true,
    oneWay: false,
    blocksBullets: true
  },
  {
    id: 'a6_bunker_right_floor3',
    x: 3105,
    y: 708,
    w: 785,
    h: 20,
    solid: true,
    isPlatform: true,
    oneWay: true,
    blocksBullets: false
  },
  {
    id: 'a6_bunker_right_floor2',
    x: 3005,
    y: 975,
    w: 885,
    h: 20,
    solid: true,
    isPlatform: true,
    oneWay: true,
    blocksBullets: false
  },
  {
    id: 'a6_bunker_right_floor1',
    x: 3210,
    y: 1232,
    w: 680,
    h: 42,
    solid: true,
    isPlatform: true,
    oneWay: false,
    blocksBullets: true
  },
  {
    id: 'a6_bunker_right_tunnel_grate',
    x: 3045,
    y: 1236,
    w: 165,
    h: 20,
    solid: true,
    isPlatform: true,
    oneWay: true,
    blocksBullets: false
  },
  {
    id: 'a6_rock_ledge_right',
    x: 2315,
    y: 1254,
    w: 730,
    h: 74,
    solid: true,
    isPlatform: true,
    oneWay: false,
    blocksBullets: true
  },
  {
    id: 'a6_lower_dock_right',
    x: 2085,
    y: 1272,
    w: 230,
    h: 22,
    solid: true,
    isPlatform: true,
    oneWay: true,
    blocksBullets: false
  },
  {
    id: 'a6_cliff_lower_right',
    x: 3210,
    y: 1274,
    w: 790,
    h: 440,
    solid: true,
    isWall: true,
    isPlatform: false,
    blocksMovement: true,
    blocksBullets: true
  },
  {
    id: 'a6_tunnel_right_floor',
    x: 2335,
    y: 1572,
    w: 875,
    h: 64,
    solid: true,
    isPlatform: true,
    oneWay: false,
    blocksBullets: true
  },

  // === CENTRUM: 3 TRASY CTF (GORNY MOST, KLADKI + RAMPA, DOLNY MOSTEK) ===
  {
    id: 'a6_bridge_top_left',
    x: 1040,
    y: 682,
    w: 825,
    h: 26,
    solid: true,
    isPlatform: true,
    oneWay: true,
    blocksBullets: false
  },
  {
    id: 'a6_bridge_top_right',
    x: 2135,
    y: 682,
    w: 825,
    h: 26,
    solid: true,
    isPlatform: true,
    oneWay: true,
    blocksBullets: false
  },
  {
    id: 'a6_catwalk_mid_left',
    x: 1390,
    y: 1016,
    w: 435,
    h: 20,
    solid: true,
    isPlatform: true,
    oneWay: true,
    blocksBullets: false
  },
  {
    id: 'a6_catwalk_mid_right',
    x: 2175,
    y: 1016,
    w: 435,
    h: 20,
    solid: true,
    isPlatform: true,
    oneWay: true,
    blocksBullets: false
  },
  {
    id: 'a6_ramp_mid_center',
    x: 1915,
    y: 1018,
    w: 300,
    h: 120,
    solid: true,
    isPlatform: true,
    oneWay: true,
    blocksBullets: false,
    surfacePoints: [
      { x: 1915, y: 1138 },
      { x: 2215, y: 1018 }
    ]
  },
  {
    id: 'a6_bridge_bottom_center',
    x: 1665,
    y: 1556,
    w: 670,
    h: 26,
    solid: true,
    isPlatform: true,
    oneWay: false,
    blocksBullets: true
  }
];
