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
export const ARENA_4_TOP_EXIT_Y = 0;
export const ARENA_4_TOP_SOFT_BAND_Y = -360;
export const ARENA_4_TOP_SAFETY_Y = -540;

export function isArena4Id(arenaId) {
  if (!arenaId) return false;
  const s = String(arenaId).trim().toUpperCase();
  return s === 'ARENA_4' || s === 'ARENA-4' || s === '4' ||
    s === 'ARENA_4_ORBITAL_BELT' || s === 'ORBITAL_BELT' || s === 'PAS_ORBITALNY' ||
    s === 'ARENA_4_CANYON_DAM' || s === 'CANYON_DAM' ||
    s === 'ARENA_6' || s === 'ARENA-6';
}

export function isAboveArena4TopEdge(entity, arenaId = null, topEdgeY = ARENA_4_TOP_EXIT_Y) {
  if (!entity || typeof entity.y !== 'number' || !Number.isFinite(entity.y)) return false;
  const resolved = arenaId || (typeof window !== 'undefined' ? (window.getActiveArena?.()?.id || window.activeArenaId || '') : '');
  if (!isArena4Id(resolved)) return false;
  return entity.y < topEdgeY;
}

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
  planetoidP03: 'assets/arena4/planetoid_p03.webp',
  turretP01Cradle: 'assets/arena4/turret_p01_cradle.webp',
  turretP01Station: 'assets/arena4/turret_p01_station.webp',
  turretP01Barrel: 'assets/arena4/turret_p01_barrel.webp',
  turretP01RecoilBolt: 'assets/arena4/turret_p01_recoil_bolt.webp',
  turretP02Barrel: 'assets/arena4/turret_p02_barrel.webp',
  turretP03Barrel: 'assets/arena4/turret_p03_barrel.webp',
  turretAutocannonCasemate: 'assets/arena4/turret_autocannon_casemate.webp',
  turretAutocannonBarrel: 'assets/arena4/turret_autocannon_barrel.webp',
  turretMortarCasemate: 'assets/arena4/turret_mortar_casemate.webp',
  turretMortarBarrel: 'assets/arena4/turret_mortar_barrel.webp',
  turretRailgunCasemate: 'assets/arena4/turret_railgun_casemate.webp',
  turretRailgunBarrel: 'assets/arena4/turret_railgun_barrel.webp'
});

// Bazy CTF: Blue na polnocnym grzbiecie KOPALNI, Red w oslonietej wschodniej grocie BASTIONU
export const ARENA_4_CTF_BASES = Object.freeze({
  blue: Object.freeze({ x: 2400, y: 2229 }),
  red: Object.freeze({ x: 5360, y: 2431 })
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
    localStartX: -200,
    localEndX: 170,
    throatMinX: -150,
    throatMaxX: 165,
    probeLocalX: 15,
    probeFloorLocalY: -186,
    nominalClearance: 63
  }),
  Object.freeze({
    id: 'p3_core_crawl_duct',
    planetoidId: 'BASTION',
    kind: 'CRAWL',
    localStartX: -180,
    localEndX: 260,
    throatMinX: -115,
    throatMaxX: 260,
    probeLocalX: 80,
    probeFloorLocalY: 288,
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
      ledOffsetX: 31,
      ledOffsetY: -146,
      screenRect: Object.freeze({ x: -28, y: -170, w: 39, h: 29 }),
      screenQuad: Object.freeze([
        Object.freeze([-28, -170]),
        Object.freeze([1, -170]),
        Object.freeze([11, -141]),
        Object.freeze([-19, -141])
      ]),
      leds: Object.freeze([
        Object.freeze([14, -170]),
        Object.freeze([24, -170]),
        Object.freeze([18, -158]),
        Object.freeze([28, -158])
      ]),
      standbyLed: Object.freeze([31, -146]),
      theme: Object.freeze({
        screenBg: '#062619',
        screenMain: '#4ade80',
        screenAccent: '#fde047',
        glow: '#22c55e',
        standbyLed: '#b91c1c',
        ledColors: Object.freeze(['#4ade80', '#fde047', '#38bdf8', '#4ade80'])
      }),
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
      maxArcRad: 0,
      maxArcDeg: 0,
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
      fireInterval: 0.165,
      burstCount: 0,
      burstCooldown: 0,
      projectileSpeed: 44,
      damage: 72,
      splashDamage: 46,
      blastRadius: 96,
      airburstRadius: 40,
      airburstArmDist: 260,
      knockbackDirectX: 11.5,
      knockbackDirectY: 6.5,
      knockbackDirectLift: 3.4,
      knockbackSplashX: 8.5,
      knockbackSplashY: 5.5,
      knockbackSplashLift: 2.6,
      maxAmmo: 72,
      color: '#f59e0b'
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
      localY: 185,
      interactRadius: 88,
      ledOffsetX: 0,
      ledOffsetY: -102,
      screenRect: Object.freeze({ x: -21, y: -137, w: 35, h: 24 }),
      screenQuad: Object.freeze([
        Object.freeze([-21, -137]),
        Object.freeze([5, -137]),
        Object.freeze([14, -113]),
        Object.freeze([-13, -113])
      ]),
      leds: Object.freeze([
        Object.freeze([14, -138]),
        Object.freeze([23, -138]),
        Object.freeze([17, -129]),
        Object.freeze([26, -129])
      ]),
      standbyLed: Object.freeze([0, -102]),
      theme: Object.freeze({
        screenBg: '#2b1305',
        screenMain: '#fb923c',
        screenAccent: '#fef08a',
        glow: '#f97316',
        standbyLed: '#92400e',
        ledColors: Object.freeze(['#fb923c', '#fde047', '#4ade80', '#f97316'])
      }),
      promptOffsetY: -146,
      breechAnchor: Object.freeze({ localX: 468, localY: 48 }),
      cableWaypoints: Object.freeze([
        Object.freeze([212, 185]),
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
      maxArcRad: 0,
      maxArcDeg: 0,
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
      fireInterval: 1.48,
      projectileSpeed: 33,
      gravity: 0.29,
      damage: 130,
      splashDamage: 92,
      blastRadius: 210,
      knockbackDirectX: 16.5,
      knockbackDirectY: 9.0,
      knockbackDirectLift: 5.5,
      knockbackSplashX: 13.5,
      knockbackSplashY: 7.5,
      knockbackSplashLift: 4.8,
      clusterCount: 5,
      clusterDamage: 34,
      clusterRadius: 68,
      maxAmmo: 12,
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
    accentColor: '#38bdf8',
    unifiedSpriteUrl: 'assets/arena4/planetoid_p03.webp',
    unifiedSpriteWorldSize: 1920,
    unifiedSpriteOffsetX: 0,
    unifiedSpriteOffsetY: 0,
    hasBakedStation: true,
    terminal: Object.freeze({
      localX: -295,
      localY: 211,
      interactRadius: 88,
      ledOffsetX: -31,
      ledOffsetY: -135,
      screenRect: Object.freeze({ x: -11, y: -165, w: 52, h: 40 }),
      screenQuad: Object.freeze([
        Object.freeze([-3, -165]),
        Object.freeze([41, -163]),
        Object.freeze([35, -125]),
        Object.freeze([-11, -127])
      ]),
      leds: Object.freeze([
        Object.freeze([-29, -167]),
        Object.freeze([-21, -167]),
        Object.freeze([-14, -166]),
        Object.freeze([-31, -135])
      ]),
      standbyLed: Object.freeze([-31, -135]),
      theme: Object.freeze({
        screenBg: '#061d2e',
        screenMain: '#38bdf8',
        screenAccent: '#e0f2fe',
        glow: '#0ea5e9',
        standbyLed: '#b91c1c',
        ledColors: Object.freeze(['#38bdf8', '#22d3ee', '#4ade80', '#f97316'])
      }),
      promptOffsetY: -180,
      breechAnchor: Object.freeze({ localX: -556, localY: 68 }),
      cableWaypoints: Object.freeze([
        Object.freeze([-295, 211]),
        Object.freeze([-390, 182]),
        Object.freeze([-485, 148]),
        Object.freeze([-556, 68])
      ])
    }),
    turret: Object.freeze({
      type: 'RAILGUN',
      name: 'DZIALO PLAZMOWE',
      short: 'PLAZMA',
      localX: -822,
      localY: 68,
      baseAngle: Math.PI,
      maxArcRad: 0,
      maxArcDeg: 0,
      turretSlewSpeed: 0.60,      // rad/s (~34.4 deg/s, najciezsze i najbardziej precyzyjne)
      turretSlewAccel: 1.65,      // rad/s^2
      barrelLen: 285,
      railGap: 10,
      recoilKick: 34,
      recoilReturnSec: 0.40,
      barrelTipRestX: 285,
      barrelDrawW: 356,
      barrelDrawH: 140,
      casemateAnchor: Object.freeze({ localX: -822, localY: 68 }),
      barrelPivot: Object.freeze({ localX: -822, localY: 68 }),
      recoilAxis: Object.freeze({ dx: -1, dy: 0 }),
      muzzleOffset: Object.freeze({ x: 285, y: 0 }),
      sprites: null,
      chargeTime: 5.0,
      beamDuration: 30.0,
      cooldownDuration: 3.0,
      controlDuration: 42.0,
      fireInterval: 3.0,
      damage: 65,
      beamDps: 320,
      beamHalfWidth: 50,
      impactRadius: 145,
      impactDps: 130,
      range: 5600,
      maxAmmo: 1,
      color: '#38bdf8'
    }),
    thrusters: Object.freeze([
      Object.freeze({ localX: -480, localY: -475, dirX: 0, dirY: -1, spinSign: 1 }),
      Object.freeze({ localX: 520, localY: 515, dirX: 0, dirY: 1, spinSign: 1 }),
      Object.freeze({ localX: 515, localY: -555, dirX: 0, dirY: -1, spinSign: -1 }),
      Object.freeze({ localX: -345, localY: 565, dirX: 0, dirY: 1, spinSign: -1 })
    ]),
    // Fallback jaskin (gdy WebP planetoid_p03 sie laduje):
    // [0] zachodnia komora z konsola, [1] gorny przesmyk na kucaka (63 px),
    // [2] dolna szczelina do czolgania (42 px), [3] wschodnia grota CTF Red
    cavePolygons: Object.freeze([
      Object.freeze([
        [-585, -110], [-360, -130], [-200, -110], [-185, 186], [-562, 186]
      ]),
      Object.freeze([
        [-210, -260], [260, -249], [280, -186], [-180, -186]
      ]),
      Object.freeze([
        [-135, 246], [310, 246], [330, 288], [-135, 288]
      ]),
      Object.freeze([
        [340, 200], [720, 195], [705, 336], [335, 336]
      ])
    ]),
    caveBraces: Object.freeze([])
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
  // Czytelne bloki kolizji 1:1 pod nowa grafike planetoid_p03.webp (1920x1920):
  // - 5 osobnych blokow (CW area2 > 0, edge 0 chodliwa)
  // - Lity srodkowy rdzen rozdzielajacy gorny przesmyk na kucaka (63 px)
  //   oraz dolna szczeline do czolgania (42 px)
  // - Zintegrowana kazamata plazmowa po lewej (blokuje LOS z zewnatrz) + izba z konsola
  // - Oslonieta wschodnia grota dla bazy CTF Red
  // =========================================================================
  makePlanetoidPolygon({
    id: 'a4_p3_nw_shoulder',
    name: 'Bastion - Polnocno-Zachodnie Ramie Skalne',
    planetoidId: 'BASTION',
    localPoints: [
      [-572, -399],
      [-493, -425],
      [-402, -478],
      [-391, -414],
      [-346, -353],
      [-326, -285],
      [-278, -259],
      [-265, -194],
      [-320, -141],
      [-404, -135],
      [-470, -108],
      [-567, -62],
      [-725, -185],
      [-634, -241],
      [-620, -319]
    ],
    surfaceIndices: [0, 1, 2]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_north_cap',
    name: 'Bastion - Polnocna Czapa Skalna',
    planetoidId: 'BASTION',
    localPoints: [
      [-266, -531],
      [-150, -590],
      [-47, -618],
      [65, -659],
      [163, -690],
      [270, -667],
      [402, -641],
      [477, -554],
      [581, -524],
      [631, -464],
      [566, -380],
      [521, -328],
      [426, -250],
      [274, -205],
      [161, -293],
      [39, -297],
      [-38, -318],
      [-130, -320],
      [-196, -348],
      [-198, -427],
      [-227, -464]
    ],
    surfaceIndices: [0, 1, 2, 3, 4, 5]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_central_core',
    name: 'Bastion - Lity Srodkowy Rdzen Skalny',
    planetoidId: 'BASTION',
    localPoints: [
      [-91, -174],
      [55, -180],
      [157, -136],
      [231, -110],
      [334, -87],
      [385, -45],
      [349, 46],
      [336, 132],
      [279, 163],
      [216, 185],
      [143, 178],
      [61, 216],
      [-1, 235],
      [-59, 216],
      [-124, 231],
      [-190, 241],
      [-259, 287],
      [-324, 305],
      [-401, 355],
      [-468, 385],
      [-547, 417],
      [-602, 347],
      [-685, 309],
      [-718, 233],
      [-800, 202],
      [-831, 171],
      [-873, 155],
      [-873, -19],
      [-834, -13],
      [-832, -44],
      [-791, -84],
      [-736, -85],
      [-725, -185],
      [-567, -62],
      [-572, 201],
      [-526, 206],
      [-470, 216],
      [-425, 214],
      [-365, 218],
      [-243, 205],
      [-170, 174],
      [-138, 84],
      [-186, 29],
      [-203, -48],
      [-169, -87],
      [-128, -134]
    ],
    surfaceIndices: [0, 1]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_east_flank',
    name: 'Bastion - Wschodnia Flanka Skalna',
    planetoidId: 'BASTION',
    localPoints: [
      [566, -215],
      [662, -254],
      [726, -324],
      [756, -326],
      [802, -253],
      [803, -179],
      [843, -135],
      [858, -58],
      [843, 65],
      [789, 105],
      [772, 215],
      [699, 281],
      [628, 229],
      [579, 228],
      [524, 173],
      [468, 160],
      [448, 96],
      [482, 41],
      [505, -30],
      [481, -104],
      [492, -140],
      [541, -171]
    ],
    surfaceIndices: [0, 1, 2]
  }),
  makePlanetoidPolygon({
    id: 'a4_p3_south_mass',
    name: 'Bastion - Poludniowy Masyw i Grota CTF Red',
    planetoidId: 'BASTION',
    localPoints: [
      [-184, 361],
      [-108, 357],
      [16, 373],
      [155, 320],
      [259, 295],
      [369, 264],
      [426, 286],
      [479, 324],
      [518, 338],
      [580, 375],
      [626, 409],
      [577, 467],
      [557, 514],
      [485, 538],
      [380, 589],
      [276, 564],
      [172, 594],
      [105, 647],
      [-63, 700],
      [-156, 680],
      [-240, 640],
      [-309, 639],
      [-379, 585],
      [-417, 551],
      [-423, 514],
      [-342, 478],
      [-250, 403]
    ],
    surfaceIndices: [0, 1, 2, 3]
  })
];

// 8 beczek wybuchowych rozmieszczonych w grotach i na polkach wszystkich 3 planetoid
// Konwencja: x = centerX - 13, y = surfaceY - 38 (BARREL_CONFIG: 26x38)
export const ARENA_4_BARREL_SPAWNS = Object.freeze([
  Object.freeze({ id: 'a4_barrel_shard_top',      type: 'EXPLOSIVE', planetoidId: 'ODLAMEK',  x: 1195 - 13, y: 406 - 38,  angle: 0 }),
  Object.freeze({ id: 'a4_barrel_shard_grotto',   type: 'EXPLOSIVE', planetoidId: 'ODLAMEK',  x: 1369 - 13, y: 1115 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_mine_ridge',     type: 'EXPLOSIVE', planetoidId: 'KOPALNIA', x: 2560 - 13, y: 2242 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_mine_central',   type: 'EXPLOSIVE', planetoidId: 'KOPALNIA', x: 2380 - 13, y: 3050 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_mine_deep',      type: 'EXPLOSIVE', planetoidId: 'KOPALNIA', x: 1960 - 13, y: 3232 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_bastion_north',  type: 'EXPLOSIVE', planetoidId: 'BASTION',  x: 4935 - 13, y: 1405 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_bastion_pillar', type: 'EXPLOSIVE', planetoidId: 'BASTION',  x: 5460 - 13, y: 1835 - 38, angle: 0 }),
  Object.freeze({ id: 'a4_barrel_bastion_grotto', type: 'EXPLOSIVE', planetoidId: 'BASTION',  x: 5418 - 13, y: 2468 - 38, angle: 0 })
]);

// 8 punktow pojawiania sie broni / amunicji / power-upow na wszystkich 3 planetoidach
export const ARENA_4_PICKUP_SPAWNS = Object.freeze([
  Object.freeze({ id: 'a4_pickup_shard_top',      x: 1339, y: 352,  zone: 'odlamek' }),
  Object.freeze({ id: 'a4_pickup_shard_ramp',     x: 1614, y: 1119, zone: 'odlamek' }),
  Object.freeze({ id: 'a4_pickup_mine_boulder',   x: 2130, y: 2354, zone: 'kopalnia' }),
  Object.freeze({ id: 'a4_pickup_mine_gallery',   x: 2590, y: 3041, zone: 'kopalnia' }),
  Object.freeze({ id: 'a4_pickup_mine_deep',      x: 2160, y: 3134, zone: 'kopalnia' }),
  Object.freeze({ id: 'a4_pickup_bastion_north',  x: 5040, y: 1402, zone: 'bastion' }),
  Object.freeze({ id: 'a4_pickup_bastion_sw',     x: 4335, y: 1650, zone: 'bastion' }),
  Object.freeze({ id: 'a4_pickup_bastion_east',   x: 5265, y: 2380, zone: 'bastion' })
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
    { x: 2280, y: 2248 - 72, facing: 1,  team: 'CYAN' },
    { x: 1820, y: 2498 - 72, facing: 1,  team: 'CYAN' },
    { x: 2080, y: 3139 - 72, facing: 1,  team: 'CYAN' },
    // ORANGE (prawy Bastion: ramie NW, czapa polnocna, flanka wschodnia, izba z konsola, grota Red CTF)
    { x: 4380, y: 1624 - 72, facing: -1, team: 'ORANGE' },
    { x: 4800, y: 1452 - 72, facing: -1, team: 'ORANGE' },
    { x: 5180, y: 1431 - 72, facing: -1, team: 'ORANGE' },
    { x: 5385, y: 1865 - 72, facing: -1, team: 'ORANGE' },
    { x: 4575, y: 2285 - 72, facing: -1, team: 'ORANGE' },
    { x: 5285, y: 2394 - 72, facing: -1, team: 'ORANGE' }
  ]
};
