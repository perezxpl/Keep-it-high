// =========================================================================
// ARENAS/ARENA4/LAYOUT.JS - SEKTOR 04: PAS ORBITALNY (7600x4400 PX)
// 3 organiczne, monolityczne planetoidy (r = 680 / 900 / 1120) ze skosnymi
// jaskiniami, sklepionymi grotami, ciasnymi przesmykami na kucaka (63 px)
// oraz szczelinami do czolgania (42 px) i terminalami bezposrednio za zamkami:
// - P-01 ODLAMEK (lewa gorna, r=680): skosnie rozlupana skala (SW -> grota ->
//   izba Podwojnego Dzialka -> komin NNE) + szczelina NW do czolgania (42 px)
//   + przesmyk SE na kucaka (63 px)
// - P-02 KOPALNIA (lewa dolna, r=900): skosny szyb NW -> sklepiona grota
//   srodkowa z glazem oslonowym -> galeria Mozdzierza + obejscie N na kucaka
//   (63 px) + osobna dolna jaskinia z niskim skosnym stropem (<136 px) i
//   szczelina SE do czolgania (42 px)
// - P-03 BASTION (prawa, r=1120): monolityczna twierdza z masywnym rdzeniem
//   (ZERO skrzyzowania +), zachodni bunkier Railguna, techniczna szczelina
//   do czolgania na plecy operatora (42 px), lukowa gorna jaskinia z
//   przewezeniem na kucaka (63 px) oraz wielopoziomowa grota wschodnia CTF
// Przeloty miedzy planetoidami wylacznie na jetpacku (ZERO strumieni wypychajacych).
// Formacja leci w lewy dol (-0.96, +0.28); ogon pasa i wyprzedzane odlamki suna w (+0.96, -0.28).
// Czysty modul lisciowy (0 importow, 0 cykli). ZERO EMOJIS.
// =========================================================================

export const ARENA_4_WORLD_W = 7600;
export const ARENA_4_WORLD_H = 4400;
export const ARENA_4_ABYSS_DEATH_Y = 4320;

// Wektor lotu formacji 3 planetoid (w strone lewego dolu) oraz przeciwny wektor ogona/wyprzedzania
export const ARENA_4_FLIGHT_DIR_X = -0.96;
export const ARENA_4_FLIGHT_DIR_Y = 0.28;
export const ARENA_4_TAIL_DIR_X = 0.96;
export const ARENA_4_TAIL_DIR_Y = -0.28;

export const ARENA_4_ASSET_URLS = Object.freeze({
  preview: 'assets/arena4_preview.webp',
  rockExteriorTile: 'assets/arena4/rock_exterior_tile.webp',
  cavernInteriorTile: 'assets/arena4/cavern_interior_tile.webp',
  debrisRocksSheet: 'assets/arena4/debris_rocks_sheet.webp',
  spaceBackdrop: 'assets/arena4/space_backdrop.webp',
  planetoidP01: 'assets/arena4/planetoid_p01.webp',
  planetoidP02: 'assets/arena4/planetoid_p02.webp',
  turretP01Cradle: 'assets/arena4/turret_p01_cradle.webp',
  turretP01Station: 'assets/arena4/turret_p01_station.webp',
  turretP01Barrel: 'assets/arena4/turret_p01_barrel.webp',
  turretP01RecoilBolt: 'assets/arena4/turret_p01_recoil_bolt.webp',
  turretP02Barrel: 'assets/arena4/turret_p02_barrel.webp',
  turretAutocannonCasemate: 'assets/arena4/turret_autocannon_casemate.webp',
  turretAutocannonBarrel: 'assets/arena4/turret_autocannon_barrel.webp',
  turretMortarCasemate: 'assets/arena4/turret_mortar_casemate.webp',
  turretMortarBarrel: 'assets/arena4/turret_mortar_barrel.webp',
  turretRailgunCasemate: 'assets/arena4/turret_railgun_casemate.webp',
  turretRailgunBarrel: 'assets/arena4/turret_railgun_barrel.webp'
});

// Bazy CTF: Blue na polnocnym grzbiecie KOPALNI, Red w oslonietej wschodniej grocie BASTIONU
export const ARENA_4_CTF_BASES = Object.freeze({
  blue: Object.freeze({ x: 2400, y: 2215 }),
  red: Object.freeze({ x: 5470, y: 2456 })
});

// Metadane taktycznych przesmykow na kucaka (crouchH=45 < h < standH=72)
// oraz szczelin do czolgania (crawlH=26 < h < crouchH=45) dla testow i audytu
export const ARENA_4_TACTICAL_PASSAGES = Object.freeze([
  Object.freeze({
    id: 'p1_nw_crawl_fissure',
    planetoidId: 'ODLAMEK',
    kind: 'CRAWL',
    localStartX: -545,
    localEndX: -320,
    throatMinX: -480,
    throatMaxX: -340,
    probeLocalX: -442,
    probeFloorLocalY: -152,
    nominalClearance: 42
  }),
  Object.freeze({
    id: 'p1_se_crouch_escape',
    planetoidId: 'ODLAMEK',
    kind: 'CROUCH',
    localStartX: 90,
    localEndX: 430,
    throatMinX: 120,
    throatMaxX: 400,
    probeLocalX: 265,
    probeFloorLocalY: 333,
    nominalClearance: 63
  }),
  Object.freeze({
    id: 'p2_north_crouch_bypass',
    planetoidId: 'KOPALNIA',
    kind: 'CROUCH',
    localStartX: -295,
    localEndX: 25,
    throatMinX: -200,
    throatMaxX: 15,
    probeLocalX: -90,
    probeFloorLocalY: -183,
    nominalClearance: 63
  }),
  Object.freeze({
    id: 'p2_se_crawl_vent',
    planetoidId: 'KOPALNIA',
    kind: 'CRAWL',
    localStartX: 55,
    localEndX: 300,
    throatMinX: 80,
    throatMaxX: 270,
    probeLocalX: 180,
    probeFloorLocalY: 282,
    nominalClearance: 42
  }),
  Object.freeze({
    id: 'p3_upper_crouch_pinch',
    planetoidId: 'BASTION',
    kind: 'CROUCH',
    localStartX: -165,
    localEndX: 185,
    throatMinX: -85,
    throatMaxX: 105,
    probeLocalX: 10,
    probeFloorLocalY: -451,
    nominalClearance: 63
  }),
  Object.freeze({
    id: 'p3_core_crawl_duct',
    planetoidId: 'BASTION',
    kind: 'CRAWL',
    localStartX: -545,
    localEndX: 115,
    throatMinX: -430,
    throatMaxX: 35,
    probeLocalX: -200,
    probeFloorLocalY: -32,
    nominalClearance: 42
  })
]);

const DEG_TO_RAD = Math.PI / 180;

// Definicje 3 powiekszonych planetoid (promienie 680 / 900 / 1120 <= 1150 pod WebP 2048px w Etapie 2B)
// Predkosci katowe przeskalowane w dol proporcjonalnie do promieni (predkosc liniowa krawedzi ~258-279 px/s)
// oraz ciezsze, wolniejsze naprowadzanie luf (P-01: 1.05 > P-02: 0.78 > P-03: 0.60 rad/s)
export const ARENA_4_PLANETOID_DEFS = Object.freeze([
  Object.freeze({
    id: 'ODLAMEK',
    code: 'P-01',
    name: 'ODLAMEK',
    role: 'ZWIADOWCZA',
    cx: 1400,
    cy: 960,
    radius: 680,
    maxAngularSpeed: 0.41,        // ~23.5 deg/s (krawedz ~279 px/s)
    angularAccel: 0.62,           // ~0.66 s rozpedzania do pelnej predkosci
    angularDamping: 0.80,         // ~0.51 s ciezkiego wyhamowywania po puszczeniu sterowania
    returnDuration: 4.8,          // ~4.8 s plynny powrot do 0 deg
    rockFill: '#2c3340',
    rockStroke: '#505c6e',
    rockRidgeColor: '#3d4758',
    channelFill: '#221912',
    linerColor: '#69768a',
    accentColor: '#38bdf8',
    unifiedSpriteUrl: 'assets/arena4/planetoid_p01.webp',
    unifiedSpriteWorldSize: 1536,
    unifiedSpriteOffsetX: 0,
    unifiedSpriteOffsetY: 0,
    hasBakedStation: true,
    terminal: Object.freeze({
      localX: 72,
      localY: 166,
      interactRadius: 88,
      ledOffsetX: 10,
      ledOffsetY: -170,
      screenRect: Object.freeze({ x: -20, y: -176, w: 28, h: 28 }),
      promptOffsetY: -192,
      breechAnchor: Object.freeze({ localX: 386, localY: -2 }),
      cableWaypoints: Object.freeze([
        Object.freeze([72, 166]),
        Object.freeze([180, 146]),
        Object.freeze([310, 74]),
        Object.freeze([386, -2])
      ])
    }),
    turret: Object.freeze({
      type: 'TWIN_AUTOCANNON',
      name: 'PODWOJNE DZIALKO',
      short: 'DZIALKO',
      localX: 636,
      localY: -3,
      baseAngle: 0,
      maxArcRad: 30 * DEG_TO_RAD,
      maxArcDeg: 30,
      turretSlewSpeed: 1.05,      // rad/s (~60 deg/s, najlzejsze z 3 dzial)
      turretSlewAccel: 3.40,      // rad/s^2 plynny rozruch i hamowanie lufy
      barrelLen: 307,
      barrelSpacing: 30.0,
      recoilKick: 38,
      recoilReturnSec: 0.22,
      cradleDrawX: -70,
      cradleDrawW: 252,
      cradleDrawH: 158,
      barrelTipRestX: 91,
      barrelDrawW: 218,
      barrelDrawH: 35,
      casemateAnchor: Object.freeze({ localX: 636, localY: -3 }),
      barrelPivot: Object.freeze({ localX: 636, localY: -3 }),
      recoilAxis: Object.freeze({ dx: -1, dy: 0 }),
      muzzleOffset: Object.freeze({ x: 307, y: 0 }),
      sprites: null,
      fireInterval: 0.115,
      projectileSpeed: 29,
      damage: 24,
      maxAmmo: 80,
      color: '#38bdf8'
    }),
    thrusters: Object.freeze([
      Object.freeze({ localX: -395, localY: -410, dirX: 0, dirY: -1, spinSign: 1 }),
      Object.freeze({ localX: 350, localY: 475, dirX: 0, dirY: 1, spinSign: 1 }),
      Object.freeze({ localX: 445, localY: -355, dirX: 0, dirY: -1, spinSign: -1 }),
      Object.freeze({ localX: -390, localY: 455, dirX: 0, dirY: 1, spinSign: -1 })
    ]),
    // Tlo wycietych jaskin (fallback gdy WebP planetoid_p01 sie laduje):
    // [0] glowna skosna szczelina + sklepiona grota + izba bojowa + czysty komin NNE (bez polki),
    // [1] NW szczelina do czolgania (42 px), [2] SE przesmyk ucieczkowy na kucaka (63 px)
    cavePolygons: Object.freeze([
      Object.freeze([
        [-518, 102], [-435, 58], [-315, 6], [-208, -42], [-205, -185], [-98, -240],
        [42, -258], [126, -248], [166, -334], [184, -398], [336, -396], [378, -242],
        [496, -228], [514, -138], [512, -84], [368, -84], [265, -66], [155, -26],
        [65, 18], [70, 118], [-50, 95], [-170, 120], [-300, 185], [-435, 245], [-530, 276]
      ]),
      Object.freeze([
        [-512, -250], [-425, -218], [-350, -198], [-275, -178], [-205, -185],
        [-208, -108], [-275, -136], [-350, -156], [-425, -176], [-495, -188], [-512, -194]
      ]),
      Object.freeze([
        [65, 18], [95, 58], [155, 108], [240, 134], [340, 164], [430, 192], [512, 206],
        [516, 290], [430, 255], [340, 227], [240, 197], [155, 171], [70, 118]
      ])
    ]),
    caveBraces: Object.freeze([])
  }),
  Object.freeze({
    id: 'KOPALNIA',
    code: 'P-02',
    name: 'KOPALNIA',
    role: 'GORNICZA',
    cx: 2280,
    cy: 2860,
    radius: 900,
    maxAngularSpeed: 0.31,        // ~17.8 deg/s (krawedz ~279 px/s)
    angularAccel: 0.40,           // ~0.78 s rozpedzania do pelnej predkosci
    angularDamping: 0.52,         // ~0.60 s ciezkiego wyhamowywania
    returnDuration: 5.4,          // ~5.4 s plynny powrot do 0 deg
    rockFill: '#2c3340',
    rockStroke: '#505c6e',
    rockRidgeColor: '#3d4758',
    channelFill: '#221912',
    linerColor: '#69768a',
    accentColor: '#f97316',
    unifiedSpriteUrl: 'assets/arena4/planetoid_p02.webp',
    unifiedSpriteWorldSize: 1728,
    unifiedSpriteOffsetX: 0,
    unifiedSpriteOffsetY: 0,
    hasBakedStation: true,
    terminal: Object.freeze({
      localX: 212,
      localY: 174,
      interactRadius: 88,
      ledOffsetX: 8,
      ledOffsetY: -114,
      screenRect: Object.freeze({ x: -20, y: -116, w: 30, h: 24 }),
      promptOffsetY: -146,
      breechAnchor: Object.freeze({ localX: 468, localY: 48 }),
      cableWaypoints: Object.freeze([
        Object.freeze([212, 174]),
        Object.freeze([305, 168]),
        Object.freeze([398, 122]),
        Object.freeze([468, 48])
      ])
    }),
    turret: Object.freeze({
      type: 'NAPALM_MORTAR',
      name: 'MOZDZIERZ NAPALMOWY',
      short: 'MOZDZIERZ',
      localX: 706,
      localY: 48,
      baseAngle: 0,
      maxArcRad: 28 * DEG_TO_RAD,
      maxArcDeg: 28,
      turretSlewSpeed: 0.78,      // rad/s (~44.7 deg/s, ciezki mozdzierz)
      turretSlewAccel: 2.30,      // rad/s^2
      barrelLen: 150,
      recoilKick: 42,
      recoilReturnSec: 0.42,
      barrelTipRestX: -40,
      barrelDrawW: 190,
      barrelDrawH: 121,
      casemateAnchor: Object.freeze({ localX: 706, localY: 48 }),
      barrelPivot: Object.freeze({ localX: 706, localY: 48 }),
      recoilAxis: Object.freeze({ dx: -1, dy: 0 }),
      muzzleOffset: Object.freeze({ x: 150, y: 0 }),
      sprites: null,
      fireInterval: 0.86,
      projectileSpeed: 20.4,
      gravity: 0.22,
      damage: 68,
      blastRadius: 145,
      maxAmmo: 18,
      color: '#f97316'
    }),
    thrusters: Object.freeze([
      Object.freeze({ localX: -395, localY: -435, dirX: 0, dirY: -1, spinSign: 1 }),
      Object.freeze({ localX: 300, localY: 560, dirX: 0, dirY: 1, spinSign: 1 }),
      Object.freeze({ localX: 465, localY: -520, dirX: 0, dirY: -1, spinSign: -1 }),
      Object.freeze({ localX: -390, localY: 540, dirX: 0, dirY: 1, spinSign: -1 })
    ]),
    // Tlo wycietych jaskin (fallback gdy WebP planetoid_p02 sie laduje):
    // [0] glowna grota + izba mozdzierza, [1] gorna szczelina na kucaka (63 px),
    // [2] dolny przesmyk do czolgania (42 px)
    cavePolygons: Object.freeze([
      Object.freeze([
        [-465, 295], [-380, 260], [-375, 195], [-315, 70], [-312, -62], [-235, -46],
        [-80, -35], [65, -26], [170, -68], [200, -125], [160, -172], [340, -205],
        [480, -135], [496, -124], [496, 174], [-24, 174], [-72, 188], [-74, 226],
        [-45, 270], [-145, 256], [-265, 250]
      ]),
      Object.freeze([
        [-335, -355], [-265, -355], [-215, -246], [140, -246], [200, -172],
        [40, -183], [-150, -183], [-318, -183], [-315, -210]
      ]),
      Object.freeze([
        [-74, 226], [50, 240], [340, 240], [445, 355], [395, 315], [320, 282],
        [200, 282], [60, 282], [-45, 270]
      ])
    ]),
    caveBraces: Object.freeze([])
  }),
  Object.freeze({
    id: 'BASTION',
    code: 'P-03',
    name: 'BASTION',
    role: 'DOWODZENIA',
    cx: 4820,
    cy: 2080,
    radius: 1120,
    maxAngularSpeed: 0.23,        // ~13.2 deg/s (krawedz ~258 px/s, najciezszy kolos)
    angularAccel: 0.25,           // ~0.92 s rozpedzania do pelnej predkosci
    angularDamping: 0.34,         // ~0.68 s masywnego wyhamowywania
    returnDuration: 6.0,          // ~6.0 s ciezki powrot do 0 deg
    rockFill: '#2c3340',
    rockStroke: '#505c6e',
    rockRidgeColor: '#3d4758',
    channelFill: '#221912',
    linerColor: '#69768a',
    accentColor: '#a855f7',
    terminal: Object.freeze({
      localX: -880,
      localY: -132,
      interactRadius: 82,
      breechAnchor: Object.freeze({ localX: -908, localY: -158 }),
      cableWaypoints: Object.freeze([
        Object.freeze([-880, -132]),
        Object.freeze([-894, -132]),
        Object.freeze([-904, -142]),
        Object.freeze([-908, -158])
      ])
    }),
    turret: Object.freeze({
      type: 'RAILGUN',
      name: 'DZIALO SZYNOWE',
      short: 'RAILGUN',
      localX: -956,
      localY: -158,
      baseAngle: Math.PI,
      maxArcRad: 32 * DEG_TO_RAD,
      maxArcDeg: 32,
      turretSlewSpeed: 0.60,      // rad/s (~34.4 deg/s, najciezsze i najbardziej precyzyjne)
      turretSlewAccel: 1.65,      // rad/s^2
      barrelLen: 76,
      railGap: 10,
      recoilKick: 14,
      recoilReturnSec: 0.24,
      casemateAnchor: Object.freeze({ localX: -956, localY: -158 }),
      barrelPivot: Object.freeze({ localX: -956, localY: -158 }),
      recoilAxis: Object.freeze({ dx: -1, dy: 0 }),
      muzzleOffset: Object.freeze({ x: 76, y: 0 }),
      sprites: null,
      chargeTime: 0.42,
      fireInterval: 1.45,
      damage: 95,
      range: 5000,
      maxAmmo: 12,
      color: '#a855f7'
    }),
    thrusters: Object.freeze([
      Object.freeze({ localX: -595, localY: -645, dirX: 0, dirY: -1, spinSign: 1 }),
      Object.freeze({ localX: 625, localY: 725, dirX: 0, dirY: 1, spinSign: 1 }),
      Object.freeze({ localX: 550, localY: -645, dirX: 0, dirY: -1, spinSign: -1 }),
      Object.freeze({ localX: -565, localY: 595, dirX: 0, dirY: 1, spinSign: -1 })
    ]),
    // [0] zachodni bunkier Railguna, [1] techniczna szczelina do czolgania przez rdzen (42 px),
    // [2] lukowa gorna jaskinia z przewezeniem na kucaka (63 px),
    // [3] wielopoziomowa grota wschodnia z filarem i wneka Red CTF
    cavePolygons: Object.freeze([
      Object.freeze([
        [-810, -468], [-650, -395], [-615, -305], [-585, -195], [-580, -110],
        [-575, 45], [-560, 208], [-710, 218], [-890, 210], [-1020, 240],
        [-975, 55], [-908, 42], [-908, -132], [-908, -285], [-865, -365]
      ]),
      Object.freeze([
        [-585, -195], [-515, -145], [-440, -122], [-280, -90], [-120, -58], [40, -26],
        [120, -28], [185, -35], [220, 75], [140, 48], [40, 16], [-120, -16],
        [-280, -48], [-440, -80], [-515, -96], [-580, -110]
      ]),
      Object.freeze([
        [-640, -575], [-500, -565], [-340, -595], [-175, -575], [-90, -526], [10, -514],
        [110, -502], [185, -540], [330, -535], [440, -512], [505, -485], [660, -365],
        [615, -260], [525, -295], [360, -355], [210, -412], [110, -439], [10, -451],
        [-90, -463], [-180, -455], [-330, -430], [-490, -410], [-650, -395]
      ]),
      Object.freeze([
        [615, -305], [655, -445], [680, -385], [755, -372], [818, -398],
        [940, -260], [955, -45], [1055, 45], [990, 108], [880, 205],
        [770, 292], [660, 375], [570, 378], [410, 395], [232, 425],
        [210, 385], [175, 215], [195, 65], [185, -35], [230, -90], [400, -145], [515, -155]
      ])
    ]),
    caveBraces: Object.freeze([
      Object.freeze({ x1: -908, y1: -265, x2: -608, y2: -252 }),
      Object.freeze({ x1: -735, y1: -55, x2: -575, y2: -45 }),
      Object.freeze({ x1: -880, y1: 42, x2: -872, y2: 210 }),
      Object.freeze({ x1: -340, y1: -598, x2: -332, y2: -430 }),
      Object.freeze({ x1: 355, y1: -528, x2: 362, y2: -355 }),
      Object.freeze({ x1: -280, y1: -90, x2: -278, y2: -48 }),
      Object.freeze({ x1: 305, y1: -115, x2: 312, y2: 412 }),
      Object.freeze({ x1: 635, y1: 178, x2: 642, y2: 376 })
    ])
  })
]);

const PLANETOID_BY_ID = Object.freeze({
  ODLAMEK: ARENA_4_PLANETOID_DEFS[0],
  KOPALNIA: ARENA_4_PLANETOID_DEFS[1],
  BASTION: ARENA_4_PLANETOID_DEFS[2]
});

/**
 * Buduje zamkniety wielokat skalny przypisany do konkretnej planetoidy.
 * Kazdy wierzcholek przechowuje localX/localY wzgledem srodka planetoidy (cx, cy),
 * co umozliwia bezalokacyjna rotacje w miejscu jednym cos/sin.
 */
function makePlanetoidPolygon({
  id,
  name,
  planetoidId,
  type = 'orbital_rock',
  surfaceStyle = 'rock',
  catwalkSupports = null,
  localPoints,
  surfaceIndices = null,
  blocksBullets = true
}) {
  const pDef = PLANETOID_BY_ID[planetoidId];
  const cx = pDef.cx;
  const cy = pDef.cy;
  const polygon = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < localPoints.length; i++) {
    const lx = localPoints[i][0];
    const ly = localPoints[i][1];
    const wx = cx + lx;
    const wy = cy + ly;
    polygon.push({ x: wx, y: wy, localX: lx, localY: ly });
    if (wx < minX) minX = wx;
    if (wx > maxX) maxX = wx;
    if (wy < minY) minY = wy;
    if (wy > maxY) maxY = wy;
  }

  const surfIdxs = Array.isArray(surfaceIndices) && surfaceIndices.length >= 2
    ? surfaceIndices
    : [0, 1];
  const surfacePoints = [];
  for (let i = 0; i < surfIdxs.length; i++) {
    const idx = surfIdxs[i];
    const v = polygon[idx];
    surfacePoints.push({ x: v.x, y: v.y, localX: v.localX, localY: v.localY });
  }

  const w = maxX - minX;
  const h = maxY - minY;
  return {
    id,
    name,
    zone: planetoidId.toLowerCase(),
    planetoidId,
    type,
    surfaceStyle,
    catwalkSupports,
    isClosedPolygon: true,
    isOrbitalRock: true,
    polygon,
    surfacePoints,
    _polyBounds: { minX, maxX, minY, maxY },
    x: minX,
    y: minY,
    w,
    h,
    width: w,
    height: h,
    thickness: Math.round(h),
    solid: true,
    isPlatform: true,
    isGround: true,
    oneWay: false,
    isDropThrough: false,
    allowDropThrough: false,
    blocksMovement: true,
    blocksBullets,
    blocksCeiling: true,
    indestructible: true
  };
}

export const ARENA_4_PLATFORMS = [
  // === GRANICE SEKTORA KOSMICZNEGO (LEWA / PRAWA SCIANA POLA SILOWEGO) ===
  {
    id: 'a4_wall_left',
    name: 'Granica Sektora Zachodnia',
    zone: 'boundary',
    x: 0,
    y: 0,
    w: 60,
    h: ARENA_4_WORLD_H,
    solid: true,
    isWall: true,
    isPlatform: false,
    blocksMovement: true,
    blocksBullets: true,
    indestructible: true
  },
  {
    id: 'a4_wall_right',
    name: 'Granica Sektora Wschodnia',
    zone: 'boundary',
    x: ARENA_4_WORLD_W - 60,
    y: 0,
    w: 60,
    h: ARENA_4_WORLD_H,
    solid: true,
    isWall: true,
    isPlatform: false,
    blocksMovement: true,
    blocksBullets: true,
    indestructible: true
  },

  // =========================================================================
  // PLANETOIDA 1: P-01 ODLAMEK (LEWA GORNA, ZWIADOWCZA) - cx=1400, cy=960, r=680
  // Czytelne bloki kolizji 1:1 pod nowa grafike planetoid_p01.webp (1536x1536):
  // - 5 osobnych blokow (CW area2 < 0, edge 0 chodliwa)
  // - Otwarty glowny wlot SW + otwarty gorny komin NNE (bez lewitujacej polki)
  // - Szczelina NW do czolgania (42 px) + przesmyk SE na kucaka (63 px)
  // - Lita pancerna kazamata blokujaca aktywacje terminala z zewnatrz
  // =========================================================================
  makePlanetoidPolygon({
    id: 'a4_p1_north_cap',
    name: 'Odlamek - Polnocna Czapa Skalna',
    planetoidId: 'ODLAMEK',
    localPoints: [
      [-434, -486],
      [-316, -551],
      [-225, -542],
      [-134, -598],
      [20, -619],
      [110, -593],
      [153, -563],
      [134, -540],
      [112, -508],
      [95, -481],
      [96, -414],
      [36, -370],
      [45, -336],
      [24, -284],
      [-29, -264],
      [-88, -263],
      [-136, -247],
      [-198, -212],
      [-244, -180],
      [-332, -201],
      [-399, -199],
      [-439, -229],
      [-480, -240],
      [-504, -237],
      [-557, -253],
      [-585, -284],
      [-546, -358],
      [-496, -393]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5, 6]
  }),
  makePlanetoidPolygon({
    id: 'a4_p1_ne_cap',
    name: 'Odlamek - Polnocno-Wschodnia Skala Nad Kazamata',
    planetoidId: 'ODLAMEK',
    localPoints: [
      [273, -524],
      [396, -498],
      [472, -406],
      [501, -324],
      [540, -291],
      [562, -239],
      [566, -170],
      [440, -186],
      [386, -160],
      [306, -149],
      [261, -174],
      [198, -172],
      [151, -227],
      [160, -281],
      [199, -329],
      [208, -397],
      [245, -446]
    ],
    surfaceIndices: [0, 1, 2]
  }),
  makePlanetoidPolygon({
    id: 'a4_p1_west_block',
    name: 'Odlamek - Zachodni Blok Skalny',
    planetoidId: 'ODLAMEK',
    localPoints: [
      [-608, -165],
      [-550, -144],
      [-468, -137],
      [-424, -115],
      [-386, -104],
      [-336, -117],
      [-279, -85],
      [-241, -34],
      [-215, 46],
      [-272, 118],
      [-363, 177],
      [-465, 252],
      [-513, 296],
      [-558, 296],
      [-624, 176],
      [-646, 72],
      [-666, -26],
      [-637, -90],
      [-633, -129]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5]
  }),
  makePlanetoidPolygon({
    id: 'a4_p1_casemate_armor',
    name: 'Odlamek - Stalowy Pancerz Kazamaty',
    planetoidId: 'ODLAMEK',
    localPoints: [
      [386, -160],
      [440, -186],
      [566, -170],
      [648, -119],
      [664, -79],
      [672, -30],
      [672, 82],
      [645, 119],
      [566, 158],
      [440, 184],
      [396, 166]
    ],
    surfaceIndices: [0, 1, 2]
  }),
  makePlanetoidPolygon({
    id: 'a4_p1_south_mass',
    name: 'Odlamek - Poludniowy Masyw i Dno Wlotu SW',
    planetoidId: 'ODLAMEK',
    localPoints: [
      [-394, 448],
      [-347, 416],
      [-301, 376],
      [-245, 324],
      [-201, 312],
      [-144, 268],
      [-118, 237],
      [-82, 205],
      [-46, 154],
      [-2, 158],
      [80, 167],
      [147, 151],
      [244, 162],
      [396, 166],
      [440, 184],
      [566, 158],
      [561, 237],
      [527, 288],
      [443, 283],
      [363, 291],
      [317, 274],
      [260, 280],
      [219, 271],
      [150, 283],
      [115, 324],
      [128, 362],
      [163, 376],
      [210, 385],
      [272, 376],
      [323, 384],
      [376, 386],
      [413, 383],
      [454, 399],
      [442, 434],
      [404, 491],
      [330, 524],
      [186, 566],
      [2, 623],
      [-194, 588],
      [-328, 533],
      [-390, 477]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]
  }),

  // =========================================================================
  // PLANETOIDA 2: P-02 KOPALNIA (LEWA DOLNA, GORNICZA) - cx=2280, cy=2860, r=900
  // Czytelne bloki kolizji 1:1 pod nowa grafike planetoid_p02.webp (1728x1728):
  // - 6 osobnych blokow (CW area2 < 0, edge 0 chodliwa)
  // - Otwarty komin NW + szeroki skosny wlot SW + gorna szczelina na kucaka (63 px)
  // - Waski niski przesmyk podlogowy u dolu po prawej do czolgania (42 px)
  // - Lita pancerna kazamata blokujaca aktywacje terminala z zewnatrz
  // =========================================================================
  makePlanetoidPolygon({
    id: 'a4_p2_north_crest',
    name: 'Kopalnia - Gorny Grzbiet z Kraterami i Baza CTF',
    planetoidId: 'KOPALNIA',
    localPoints: [
      [-245, -452],
      [-213, -492],
      [-130, -511],
      [-81, -581],
      [7, -615],
      [73, -617],
      [171, -646],
      [278, -620],
      [364, -557],
      [422, -526],
      [490, -510],
      [568, -405],
      [595, -337],
      [615, -270],
      [649, -196],
      [645, -105],
      [496, -124],
      [450, -169],
      [359, -184],
      [265, -192],
      [167, -269],
      [48, -265],
      [-35, -279],
      [-123, -280],
      [-178, -311],
      [-198, -371]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
  }),
  makePlanetoidPolygon({
    id: 'a4_p2_west_lobe',
    name: 'Kopalnia - Lewy Wyoblony Bok',
    planetoidId: 'KOPALNIA',
    localPoints: [
      [-521, -353],
      [-468, -357],
      [-398, -399],
      [-363, -330],
      [-335, -290],
      [-318, -183],
      [-305, -60],
      [-298, 37],
      [-337, 174],
      [-447, 252],
      [-551, 326],
      [-629, 262],
      [-656, 182],
      [-680, 125],
      [-717, 78],
      [-725, -47],
      [-685, -142],
      [-626, -196],
      [-607, -270],
      [-573, -315]
    ],
    surfaceIndices: [0, 1, 2]
  }),
  makePlanetoidPolygon({
    id: 'a4_p2_central_arch',
    name: 'Kopalnia - Wewnetrzny Filar i Sklepienie Jaskin',
    planetoidId: 'KOPALNIA',
    localPoints: [
      [-318, -183],
      [-211, -154],
      [-118, -160],
      [-54, -151],
      [46, -163],
      [122, -130],
      [152, -93],
      [144, -46],
      [88, -21],
      [-5, -3],
      [-89, -21],
      [-159, -16],
      [-245, 5],
      [-298, 37],
      [-312, -62]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5]
  }),
  makePlanetoidPolygon({
    id: 'a4_p2_casemate_bunker',
    name: 'Kopalnia - Pancerna Kazamata Mozdzierza',
    planetoidId: 'KOPALNIA',
    localPoints: [
      [496, -124],
      [645, -105],
      [692, -30],
      [734, -18],
      [734, 114],
      [673, 153],
      [614, 267],
      [531, 329],
      [472, 273]
    ],
    surfaceIndices: [0, 1, 2]
  }),
  makePlanetoidPolygon({
    id: 'a4_p2_east_chamber_floor',
    name: 'Kopalnia - Plaska Podloga Izby Bojowej',
    planetoidId: 'KOPALNIA',
    localPoints: [
      [117, 189],
      [498, 174],
      [472, 273],
      [416, 251],
      [349, 231],
      [271, 244],
      [222, 253],
      [149, 231],
      [117, 224]
    ],
    surfaceIndices: [0, 1]
  }),
  {
    ...makePlanetoidPolygon({
      id: 'a4_p2_custom_shape_1',
      name: 'Kopalnia - Przelot Podlogowy Izby Bojowej',
      planetoidId: 'KOPALNIA',
      localPoints: [
        [9, 196],
        [117, 189],
        [117, 224],
        [-18, 213]
      ],
      surfaceIndices: [0, 1],
      blocksBullets: false
    }),
    oneWay: true,
    isDropThrough: true,
    allowDropThrough: true,
    blocksMovement: true,
    blocksBullets: false,
    blocksCeiling: false,
    isCover: false
  },
  makePlanetoidPolygon({
    id: 'a4_p2_south_mass',
    name: 'Kopalnia - Masywny Nieregularny Dol i Wlot SW',
    planetoidId: 'KOPALNIA',
    localPoints: [
      [-370, 421],
      [-298, 351],
      [-233, 280],
      [-149, 277],
      [-87, 271],
      [-34, 277],
      [36, 288],
      [96, 325],
      [179, 351],
      [256, 347],
      [341, 337],
      [391, 379],
      [446, 396],
      [416, 451],
      [310, 509],
      [215, 522],
      [132, 589],
      [27, 610],
      [-25, 640],
      [-135, 659],
      [-202, 627],
      [-281, 614],
      [-325, 551],
      [-392, 522],
      [-435, 446]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
  }),

  // =========================================================================
  // PLANETOIDA 3: P-03 BASTION (PRAWA, DOWODZENIA) - cx=4820, cy=2080, r=1120
  // Monolityczna twierdza skalna z masywnym rdzeniem (ZERO skrzyzowania +):
  // - Zachodni bunkier Railguna z organicznymi okapami NW/SW
  // - Techniczna szczelina do czolgania (42 px) ze wschodniej groty na plecy operatora Railguna
  // - Skosna, lukowa gorna jaskinia z centralnym przewezeniem na kucaka (63 px)
  // - Wielopoziomowa grota wschodnia z filarem skalnym i oslonieta baza Red CTF
  // =========================================================================
  makePlanetoidPolygon({
    id: 'a4_p3_west_casemate',
    name: 'Bastion - Zachodnia Kazamata Railguna',
    planetoidId: 'BASTION',
    localPoints: [
      [-950, -445],
      [-810, -468],
      [-865, -365],
      [-908, -285],
      [-908, -132],
      [-908, 42],
      [-985, 58],
      [-1035, -35],
      [-1015, -158],
      [-1025, -295],
      [-995, -390]
    ],
    surfaceIndices: [0, 1]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_bunker_shelf',
    name: 'Bastion - Polka Terminala Zachodniego Bunkra',
    planetoidId: 'BASTION',
    localPoints: [
      [-908, -132],
      [-735, -132],
      [-715, -45],
      [-775, 42],
      [-908, 42]
    ],
    surfaceIndices: [0, 1]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_sw_ledge',
    name: 'Bastion - Dolno-Zachodnia Polka Bunkra',
    planetoidId: 'BASTION',
    localPoints: [
      [-1035, 245],
      [-890, 210],
      [-710, 218],
      [-560, 208],
      [-530, 380],
      [-575, 585],
      [-745, 520],
      [-905, 420],
      [-1005, 325]
    ],
    surfaceIndices: [0, 1, 2, 3]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_north_dome',
    name: 'Bastion - Polnocna Kopula Lukowej Jaskini',
    planetoidId: 'BASTION',
    localPoints: [
      [-630, -650],
      [-430, -694],
      [-210, -732],
      [20, -745],
      [245, -728],
      [455, -686],
      [545, -595],
      [555, -530],
      [505, -485],
      [440, -512],
      [330, -535],
      [185, -540],
      [110, -502],
      [10, -514],
      [-90, -526],
      [-175, -575],
      [-340, -595],
      [-500, -565],
      [-640, -575]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5, 6]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_upper_core',
    name: 'Bastion - Gorny Masyw Rdzenia Centralnego',
    planetoidId: 'BASTION',
    localPoints: [
      [-650, -395],
      [-490, -410],
      [-330, -430],
      [-180, -455],
      [-90, -463],
      [10, -451],
      [110, -439],
      [210, -412],
      [360, -365],
      [525, -326],
      [615, -305],
      [515, -155],
      [400, -145],
      [230, -90],
      [185, -35],
      [120, -28],
      [40, -26],
      [-120, -58],
      [-280, -90],
      [-440, -122],
      [-515, -145],
      [-585, -195],
      [-615, -305]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_lower_core',
    name: 'Bastion - Dolny Masyw Rdzenia i Kil Centralny',
    planetoidId: 'BASTION',
    localPoints: [
      [-580, -110],
      [-515, -96],
      [-440, -80],
      [-280, -48],
      [-120, -16],
      [40, 16],
      [140, 48],
      [195, 65],
      [175, 215],
      [210, 385],
      [245, 575],
      [265, 725],
      [70, 795],
      [-165, 815],
      [-395, 760],
      [-575, 585],
      [-530, 380],
      [-560, 208],
      [-575, 45]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5, 6, 7]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_ne_brow',
    name: 'Bastion - Polnocno-Wschodni Okap Krateru',
    planetoidId: 'BASTION',
    localPoints: [
      [665, -525],
      [745, -460],
      [818, -398],
      [755, -372],
      [680, -385],
      [655, -445]
    ],
    surfaceIndices: [0, 1, 2]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_east_ledge',
    name: 'Bastion - Stalowy Balkon Wschodniej Groty',
    planetoidId: 'BASTION',
    surfaceStyle: 'steel_catwalk',
    catwalkSupports: Object.freeze([
      Object.freeze({ x1: 988, y1: -262, x2: 912, y2: -200 }),
      Object.freeze({ x1: 1030, y1: -262, x2: 944, y2: -162 }),
      Object.freeze({ x1: 974, y1: -294, x2: 896, y2: -328 })
    ]),
    localPoints: [
      [965, -303],
      [1055, -303],
      [1035, -260],
      [985, -260]
    ],
    surfaceIndices: [0, 1]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_east_step',
    name: 'Bastion - Stalowy Taras Wschodniej Groty',
    planetoidId: 'BASTION',
    surfaceStyle: 'steel_catwalk',
    catwalkSupports: Object.freeze([
      Object.freeze({ x1: 892, y1: -32, x2: 800, y2: -62 }),
      Object.freeze({ x1: 894, y1: -56, x2: 814, y2: -120 }),
      Object.freeze({ x1: 940, y1: -32, x2: 982, y2: 44 })
    ]),
    localPoints: [
      [870, -73],
      [965, -73],
      [945, -29],
      [890, -29]
    ],
    surfaceIndices: [0, 1]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_east_pillar',
    name: 'Bastion - Filar Skalny Wschodniej Groty',
    planetoidId: 'BASTION',
    localPoints: [
      [640, -192],
      [830, -192],
      [790, -58],
      [735, -28],
      [675, -60]
    ],
    surfaceIndices: [0, 1]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_se_floor',
    name: 'Bastion - Podloga Dolno-Wschodniej Groty CTF',
    planetoidId: 'BASTION',
    localPoints: [
      [232, 425],
      [410, 395],
      [570, 378],
      [660, 375],
      [770, 292],
      [880, 205],
      [990, 108],
      [1082, 10],
      [1015, 395],
      [825, 605],
      [635, 725],
      [425, 775],
      [265, 725],
      [245, 575]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5, 6, 7]
  })
];

// 8 beczek wybuchowych rozmieszczonych w grotach i na polkach wszystkich 3 planetoid
// Konwencja: x = centerX - 13, y = surfaceY - 38 (BARREL_CONFIG: 26x38)
export const ARENA_4_BARREL_SPAWNS = Object.freeze([
  Object.freeze({ id: 'a4_barrel_shard_top',      type: 'EXPLOSIVE', planetoidId: 'ODLAMEK',  x: 1195 - 13, y: 406 - 38,  angle: 0 }),
  Object.freeze({ id: 'a4_barrel_shard_grotto',   type: 'EXPLOSIVE', planetoidId: 'ODLAMEK',  x: 1369 - 13, y: 1115 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_mine_ridge',     type: 'EXPLOSIVE', planetoidId: 'KOPALNIA', x: 2560 - 13, y: 2237 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_mine_central',   type: 'EXPLOSIVE', planetoidId: 'KOPALNIA', x: 2380 - 13, y: 3034 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_mine_deep',      type: 'EXPLOSIVE', planetoidId: 'KOPALNIA', x: 1960 - 13, y: 3099 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_bastion_north',  type: 'EXPLOSIVE', planetoidId: 'BASTION',  x: 4490 - 13, y: 1650 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_bastion_pillar', type: 'EXPLOSIVE', planetoidId: 'BASTION',  x: 5555 - 13, y: 1888 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_bastion_grotto', type: 'EXPLOSIVE', planetoidId: 'BASTION',  x: 5230 - 13, y: 2475 - 38, angle: 0 })
]);

// 8 punktow pojawiania sie broni / amunicji / power-upow na wszystkich 3 planetoidach
export const ARENA_4_PICKUP_SPAWNS = Object.freeze([
  Object.freeze({ id: 'a4_pickup_shard_top',      x: 1339, y: 352,  zone: 'odlamek' }),
  Object.freeze({ id: 'a4_pickup_shard_ramp',     x: 1614, y: 1119, zone: 'odlamek' }),
  Object.freeze({ id: 'a4_pickup_mine_boulder',   x: 2130, y: 2281, zone: 'kopalnia' }),
  Object.freeze({ id: 'a4_pickup_mine_gallery',   x: 2590, y: 3034, zone: 'kopalnia' }),
  Object.freeze({ id: 'a4_pickup_mine_deep',      x: 2160, y: 3115, zone: 'kopalnia' }),
  Object.freeze({ id: 'a4_pickup_bastion_north',  x: 4840, y: 1335, zone: 'bastion' }),
  Object.freeze({ id: 'a4_pickup_bastion_sw',     x: 4110, y: 2298, zone: 'bastion' }),
  Object.freeze({ id: 'a4_pickup_bastion_east',   x: 5390, y: 2458, zone: 'bastion' })
]);

export const ARENA_4_CONFIG = {
  id: 'arena-4',
  alias: 'ARENA_4_ORBITAL_BELT',
  name: 'Pas Orbitalny',
  subtitle: 'SEKTOR 04 // PAS ORBITALNY',
  width: ARENA_4_WORLD_W,
  height: ARENA_4_WORLD_H,
  bounds: { minX: 0, maxX: ARENA_4_WORLD_W, minY: 0, maxY: ARENA_4_WORLD_H },
  mainDeckY: 2225,
  waterLineY: ARENA_4_ABYSS_DEATH_Y,
  hazardZoneY: ARENA_4_ABYSS_DEATH_Y,
  abyssDeathY: ARENA_4_ABYSS_DEATH_Y,
  ctfBases: ARENA_4_CTF_BASES,
  barrelSpawns: ARENA_4_BARREL_SPAWNS,
  pickupSpawns: ARENA_4_PICKUP_SPAWNS,
  planetoids: ARENA_4_PLANETOID_DEFS,
  // 12 zbalansowanych punktow spawnu (6 CYAN: Odlamek + Kopalnia, 6 ORANGE: Bastion)
  // Kazdy spawn w pelnej wysokosci stojacej (>= standH), nigdy w ciasnej szczelinie!
  // Konwencja: y = surfaceY - 72
  spawns: [
    // CYAN (lewe planetoidy: Odlamek + Kopalnia)
    { x: 1100, y: 411 - 72,  facing: 1,  team: 'CYAN' },
    { x: 1379, y: 1116 - 72, facing: 1,  team: 'CYAN' },
    { x: 1118, y: 1318 - 72, facing: 1,  team: 'CYAN' },
    { x: 2280, y: 2224 - 72, facing: 1,  team: 'CYAN' },
    { x: 1820, y: 2468 - 72, facing: 1,  team: 'CYAN' },
    { x: 2080, y: 3105 - 72, facing: 1,  team: 'CYAN' },
    // ORANGE (prawy Bastion: polnocna kopula, gorna jaskinia E, bunkier SW, filar wschodni, grota Red CTF)
    { x: 4390, y: 1386 - 72, facing: -1, team: 'ORANGE' },
    { x: 5275, y: 1394 - 72, facing: -1, team: 'ORANGE' },
    { x: 5180, y: 1715 - 72, facing: -1, team: 'ORANGE' },
    { x: 3930, y: 2290 - 72, facing: -1, team: 'ORANGE' },
    { x: 5555, y: 1888 - 72, facing: -1, team: 'ORANGE' },
    { x: 5560, y: 2394 - 72, facing: -1, team: 'ORANGE' }
  ]
};
