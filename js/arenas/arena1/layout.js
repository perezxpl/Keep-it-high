// =========================================================================
// ARENAS/ARENA1/LAYOUT.JS - GORY ALLELUJA (4000x4000 PX)
// Czysty modul lisciowy danych areny (0 importow, 0 cycles)
// =========================================================================

export const ARENA_1_CONFIG = {
  id: 'ARENA_1',
  alias: 'HALLELUJAH_MOUNTAINS',
  name: 'Gory Alleluja',
  subtitle: 'Sektor 01 // Wiszace szczyty ponad chmurami',
  width: 4000,
  height: 4000,
  bounds: { minX: 0, maxX: 4000, minY: 0, maxY: 4000 },
  cloudFogY: 3680,
  abyssDeathY: 3860,
  mainDeckY: 2100,
  spawns: [
    // TDM CYAN (2 punkty na Zachodnim Bastionie, Y = 2100)
    { x: 1120, y: 2028, facing: 1,  team: 'CYAN',   label: 'ZACHODNI_BASTION_A' },
    { x: 1360, y: 2028, facing: 1,  team: 'CYAN',   label: 'ZACHODNI_BASTION_B' },
    // TDM ORANGE (2 punkty na Poludniowo-Wschodnim Masywie, Y = 3320)
    { x: 2520, y: 3248, facing: -1, team: 'ORANGE', label: 'MASYW_SE_A' },
    { x: 2680, y: 3248, facing: -1, team: 'ORANGE', label: 'MASYW_SE_B' },
    // FFA (rozlozone na wszystkich 6 gorach, lacznie 10 punktow)
    { x: 460,  y: 808,  facing: 1,  team: 'CYAN',   label: 'POLNOCNY_SZCZYT_ZACH' },
    { x: 1120, y: 808,  facing: 1,  team: 'CYAN',   label: 'POLNOCNY_SZCZYT_WSCH' },
    { x: 2980, y: 348,  facing: -1, team: 'ORANGE', label: 'KLIF_WODOSPADOWY_L' },
    { x: 3760, y: 348,  facing: -1, team: 'ORANGE', label: 'KLIF_WODOSPADOWY_P' },
    { x: 2800, y: 2108, facing: -1, team: 'ORANGE', label: 'ROZERWANA_GORA_PRZELOT' },
    { x: 820,  y: 2848, facing: 1,  team: 'CYAN',   label: 'DOLNA_GORA_KORZENI' }
  ]
};

// =========================================================================
// 1. 6 NIESYMETRYCZNYCH GOR O PLASKICH SZCZYTACH (AABB SOLID PLATFORMS)
// =========================================================================
function makeMountainSlab({
  id,
  name,
  x,
  y,
  w,
  h,
  mountainGroup,
  rockDepth,
  blocksCeiling = false,
  hasDeepRoots = false
}) {
  return {
    id,
    name,
    type: 'rock_slab',
    mountainGroup,
    x,
    y,
    w,
    h,
    width: w,
    height: h,
    thickness: h,
    rockDepth: rockDepth || h,
    blocksCeiling,
    hasDeepRoots,
    isPlatform: true,
    isGround: true,
    oneWay: false,
    isDropThrough: false,
    dropThrough: false,
    solid: true,
    blocksBullets: true,
    indestructible: true
  };
}

export const ARENA_1_MOUNTAINS = [
  // 1. Polnocny Szczyt (gora-lewo)
  makeMountainSlab({
    id: 'a1_north_peak',
    name: 'Polnocny Szczyt',
    x: 160,
    y: 880,
    w: 1840,
    h: 110,
    mountainGroup: 1,
    rockDepth: 320
  }),

  // 2. Wschodni Klif Wodospadowy (gora-prawo, 2 polki ze szczelina 260 px: X 3320..3580)
  makeMountainSlab({
    id: 'a1_east_cliff_left',
    name: 'Wschodni Klif Wodospadowy (Lewa Polka)',
    x: 2700,
    y: 420,
    w: 620,
    h: 100,
    mountainGroup: 2,
    rockDepth: 260
  }),
  makeMountainSlab({
    id: 'a1_east_cliff_right',
    name: 'Wschodni Klif Wodospadowy (Prawa Polka)',
    x: 3580,
    y: 420,
    w: 420,
    h: 100,
    mountainGroup: 2,
    rockDepth: 280
  }),

  // 3. Zachodni Bastion (srodek-lewo, baza TDM CYAN)
  makeMountainSlab({
    id: 'a1_west_bastion_low',
    name: 'Zachodni Bastion (Taras Dolny)',
    x: 0,
    y: 2100,
    w: 1540,
    h: 130,
    mountainGroup: 3,
    rockDepth: 340
  }),
  makeMountainSlab({
    id: 'a1_west_bastion_mid',
    name: 'Zachodni Bastion (Taras Srodkowy)',
    x: 0,
    y: 1760,
    w: 960,
    h: 90,
    mountainGroup: 3,
    rockDepth: 190
  }),
  makeMountainSlab({
    id: 'a1_west_bastion_top',
    name: 'Zachodni Bastion (Taras Gorny)',
    x: 0,
    y: 1460,
    w: 460,
    h: 90,
    mountainGroup: 3,
    rockDepth: 160
  }),

  // 4. Rozerwana Gora (srodek-prawo: 2 oddzielne bloki AABB z przeswitem 290 px: Y 1890..2180)
  makeMountainSlab({
    id: 'a1_torn_upper',
    name: 'Rozerwana Gora (Czapa Gorna)',
    x: 2140,
    y: 1800,
    w: 1320,
    h: 90,
    mountainGroup: 4,
    rockDepth: 90,
    blocksCeiling: true
  }),
  makeMountainSlab({
    id: 'a1_torn_lower',
    name: 'Rozerwana Gora (Podstawa Dolna)',
    x: 2140,
    y: 2180,
    w: 1320,
    h: 140,
    mountainGroup: 4,
    rockDepth: 310
  }),

  // 5. Dolna Gora Korzeni (dol-lewo)
  makeMountainSlab({
    id: 'a1_lower_roots',
    name: 'Dolna Gora Korzeni',
    x: 480,
    y: 2920,
    w: 1380,
    h: 120,
    mountainGroup: 5,
    rockDepth: 360,
    hasDeepRoots: true
  }),

  // 6. Poludniowo-Wschodni Masyw (dol-prawo, baza TDM ORANGE)
  makeMountainSlab({
    id: 'a1_se_massif_low',
    name: 'Poludniowo-Wschodni Masyw (Taras Dolny)',
    x: 2300,
    y: 3320,
    w: 1700,
    h: 130,
    mountainGroup: 6,
    rockDepth: 300
  }),
  makeMountainSlab({
    id: 'a1_se_massif_mid',
    name: 'Poludniowo-Wschodni Masyw (Taras Srodkowy)',
    x: 2820,
    y: 3060,
    w: 1180,
    h: 90,
    mountainGroup: 6,
    rockDepth: 190
  }),
  makeMountainSlab({
    id: 'a1_se_massif_top',
    name: 'Poludniowo-Wschodni Masyw (Taras Gorny)',
    x: 3380,
    y: 2840,
    w: 620,
    h: 90,
    mountainGroup: 6,
    rockDepth: 160
  })
];

// =========================================================================
// 2. ZNISZCZALNE OMSZALE GLAZY NA POLNOCNYM SZCZYCIE (ISCOVER)
// =========================================================================
export const ARENA_1_COVERS = [
  {
    id: 'a1_cover_north_west',
    name: 'Omszaly Glaz Zachodni',
    type: 'mossy_boulder',
    x: 760,
    y: 828,
    w: 74,
    h: 52,
    width: 74,
    height: 52,
    thickness: 52,
    isCover: true,
    isPlatform: true,
    solid: true,
    blocksBullets: true,
    intact: true,
    hp: 140,
    maxHp: 140
  },
  {
    id: 'a1_cover_north_east',
    name: 'Omszaly Glaz Wschodni',
    type: 'mossy_boulder',
    x: 1580,
    y: 832,
    w: 68,
    h: 48,
    width: 68,
    height: 48,
    thickness: 48,
    isCover: true,
    isPlatform: true,
    solid: true,
    blocksBullets: true,
    intact: true,
    hp: 140,
    maxHp: 140
  }
];

// =========================================================================
// 3. 5 SKOSNYCH POLACZEN Z LIAN (ISSLOPE + DROPTHROUGH, KAT 22-35 STOPNI)
// =========================================================================
function makeVineSlope(id, name, xLeft, yLeft, xRight, yRight) {
  const w = xRight - xLeft;
  const minY = Math.min(yLeft, yRight);
  const spanY = Math.max(18, Math.abs(yRight - yLeft));
  return {
    id,
    name,
    type: 'vine_slope',
    x1: xLeft,
    y1: yLeft,
    x2: xRight,
    y2: yRight,
    x: xLeft,
    y: minY,
    w,
    h: spanY,
    width: w,
    height: spanY,
    thickness: 18,
    isSlope: true,
    isPlatform: true,
    oneWay: true,
    isDropThrough: true,
    dropThrough: true,
    solid: true,
    blocksBullets: true,
    indestructible: true,
    startY: yLeft,
    endY: yRight,
    surfacePoints: [
      { x: xLeft, y: yLeft },
      { x: xRight, y: yRight }
    ]
  };
}

export const ARENA_1_VINES = [
  // 1. Polnocny Szczyt -> Wschodni Klif (33.3 deg)
  makeVineSlope('a1_vine_north_to_east', 'Liana: Polnocny Szczyt -> Wschodni Klif', 2000, 880, 2700, 420),
  // 2. Polnocny Szczyt -> gorna polowka Rozerwanej Gory (32.9 deg)
  makeVineSlope('a1_vine_north_to_torn', 'Liana: Polnocny Szczyt -> Rozerwana Gora', 2000, 880, 3420, 1800),
  // 3. Zachodni Bastion -> Polnocny Szczyt (29.6 deg)
  makeVineSlope('a1_vine_west_to_north', 'Liana: Zachodni Bastion -> Polnocny Szczyt', 460, 1460, 1480, 880),
  // 4. Dolna Gora Korzeni -> dolna polowka Rozerwanej Gory (31.7 deg)
  makeVineSlope('a1_vine_roots_to_torn', 'Liana: Gora Korzeni -> Rozerwana Gora', 1020, 2920, 2220, 2180),
  // 5. Dolna Gora Korzeni -> Poludniowo-Wschodni Masyw (32.8 deg)
  makeVineSlope('a1_vine_roots_to_se', 'Liana: Gora Korzeni -> Poludniowo-Wschodni Masyw', 1800, 2920, 2420, 3320)
];

export const ARENA_1_PLATFORMS = [
  ...ARENA_1_MOUNTAINS,
  ...ARENA_1_VINES,
  ...ARENA_1_COVERS
];

// Dekoracyjny wodospad w szczelinie Wschodniego Klifu (bez kolidera)
export const ARENA_1_WATERFALL = {
  x: 3320,
  w: 260,
  topY: 420,
  bottomY: 3860
};

// Kurtyna lian w szczelinie Rozerwanej Gory (warstwa tylna przed graczem i przednia po graczu)
function buildGapVineStrands(count, startX, endX, isFront) {
  const list = [];
  const step = (endX - startX) / Math.max(1, count - 1);
  for (let i = 0; i < count; i++) {
    const x = Math.round(startX + i * step + Math.sin(i * 2.1 + (isFront ? 0.6 : 1.7)) * 18);
    list.push({
      x,
      topY: 1888,
      bottomY: 2184,
      thickness: isFront ? (3.4 + (i % 3) * 1.4) : (2.2 + (i % 2) * 1.0),
      swayAmp: isFront ? (7 + (i % 4) * 3) : (4 + (i % 3) * 2),
      swayFreq: isFront ? (1.1 + (i % 5) * 0.16) : (0.85 + (i % 4) * 0.14),
      phase: (i * 0.87) % (Math.PI * 2),
      curveBias: Math.sin(i * 1.9) * 14,
      leafCount: isFront ? (4 + (i % 4)) : (2 + (i % 2))
    });
  }
  return list;
}

export const ARENA_1_GAP_VINES = {
  rear: buildGapVineStrands(10, 2190, 3410, false),
  front: buildGapVineStrands(18, 2170, 3430, true)
};
