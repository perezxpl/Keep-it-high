// ARENAS/ARENA3/LAYOUT.JS - Geometria bazowa, podloze, kratery, czasteczki i obiekty statyczne Areny 3
// Modul lisciowy (0 importow) dla zachowania czystego grafu zaleznosci (DAG)

export const bgImg = null;

// =========================================================================
// 1. STAN ANIMACJI I CZASTECZKI SRODOWISKOWE
// =========================================================================
export let animTime = 0;
export function addArena3AnimTime(dt) { animTime += dt; }

// Czasteczki opadajacych lisci dzungli (wylaczone w nocnym motywie)
export const LEAF_PARTICLES = [];

// Babelki / pluski w strefie wody
export const WATER_RIPPLES = [];
for (let i = 0; i < 14; i++) {
  WATER_RIPPLES.push({
    x: 1650 + Math.random() * 1100,
    y: 1300 + Math.random() * 80,
    r: 3 + Math.random() * 7,
    speed: 0.3 + Math.random() * 0.5,
    phase: Math.random() * Math.PI * 2
  });
}

// Aktywne spadajace klocki Areny 3 podlegajace obliczeniom fizyki
export const activeFallingBlocks = [];

export function registerActiveFallingBlock(b) {
  if (!b) return;
  if (b.startY === undefined) {
    b.startY = b.y;
  }
  if (!activeFallingBlocks.includes(b)) {
    activeFallingBlocks.push(b);
  }
}

// =========================================================================
// 2. FLAGI BRUDNEGO CACHE RENDERERA (KLIF, WIEZE, RAMPY)
// =========================================================================
let _arena3CliffDirty = true;
export function isArena3CliffDirty() {
  return _arena3CliffDirty;
}
export function setArena3CliffDirty(val) {
  _arena3CliffDirty = !!val;
}

let _towerCanvasInvalidator = null;
export function setTowerCanvasInvalidator(fn) {
  _towerCanvasInvalidator = fn;
}
export function invalidateTowerCanvas(side) {
  if (typeof _towerCanvasInvalidator === 'function') {
    _towerCanvasInvalidator(side);
  }
}

let _rampCanvasInvalidator = null;
export function setRampCanvasInvalidator(fn) {
  _rampCanvasInvalidator = fn;
}
export function invalidateRampCanvas(side) {
  if (typeof _rampCanvasInvalidator === 'function') {
    _rampCanvasInvalidator(side);
  }
}

// =========================================================================
// 3. DESTRUKCYJNE PODLOZE W STYLU WORMS / LIERO ORAZ CZASTECZKI ODLAMKOW
// =========================================================================
export const GROUND_WATER_TABLE_Y = 1345;
export const GROUND_BEDROCK_Y = 1370;

export const ARENA_3_CRATERS = [];

function createGroundPoints(startX, endX, step = 10, defaultY = 1200) {
  const pts = [];
  for (let x = startX; x <= endX; x += step) {
    pts.push({ x, y: defaultY, origY: defaultY });
  }
  if (pts[pts.length - 1].x < endX) {
    pts.push({ x: endX, y: defaultY, origY: defaultY });
  }
  return pts;
}

export const GROUND_LEFT_POINTS = createGroundPoints(0, 1150, 10, 1200);
export const GROUND_RIGHT_POINTS = createGroundPoints(3250, 4400, 10, 1200);

export const LEFT_OVAL_POINTS = [
  { x: 1150, y: 1200, origY: 1200 }, { x: 1300, y: 1225, origY: 1225 },
  { x: 1450, y: 1260, origY: 1260 }, { x: 1580, y: 1295, origY: 1295 },
  { x: 1680, y: 1320, origY: 1320 }, { x: 1750, y: 1335, origY: 1335 }
];

export const RIGHT_OVAL_POINTS = [
  { x: 2650, y: 1335, origY: 1335 }, { x: 2720, y: 1320, origY: 1320 },
  { x: 2820, y: 1295, origY: 1295 }, { x: 2950, y: 1260, origY: 1260 },
  { x: 3100, y: 1225, origY: 1225 }, { x: 3250, y: 1200, origY: 1200 }
];

export function getDestructibleGroundY(x) {
  if (x >= 0 && x <= 1150) {
    const idx = Math.floor(x / 10);
    if (idx >= 0 && idx < GROUND_LEFT_POINTS.length - 1) {
      const p0 = GROUND_LEFT_POINTS[idx];
      const p1 = GROUND_LEFT_POINTS[idx + 1];
      const dx = p1.x - p0.x;
      const t = dx > 0 ? (x - p0.x) / dx : 0;
      return p0.y + t * (p1.y - p0.y);
    }
    return 1200;
  }
  if (x >= 3250 && x <= 4400) {
    const idx = Math.floor((x - 3250) / 10);
    if (idx >= 0 && idx < GROUND_RIGHT_POINTS.length - 1) {
      const p0 = GROUND_RIGHT_POINTS[idx];
      const p1 = GROUND_RIGHT_POINTS[idx + 1];
      const dx = p1.x - p0.x;
      const t = dx > 0 ? (x - p0.x) / dx : 0;
      return p0.y + t * (p1.y - p0.y);
    }
    return 1200;
  }
  return 1200;
}

export function getRiverbankGroundY(x) {
  if (x <= 1150) return getDestructibleGroundY(x);
  if (x >= 3250) return getDestructibleGroundY(x);
  if (x >= 1150 && x <= 1750) {
    for (let i = 0; i < LEFT_OVAL_POINTS.length - 1; i++) {
      if (x >= LEFT_OVAL_POINTS[i].x && x <= LEFT_OVAL_POINTS[i + 1].x) {
        const t = (x - LEFT_OVAL_POINTS[i].x) / (LEFT_OVAL_POINTS[i + 1].x - LEFT_OVAL_POINTS[i].x);
        return LEFT_OVAL_POINTS[i].y + t * (LEFT_OVAL_POINTS[i + 1].y - LEFT_OVAL_POINTS[i].y);
      }
    }
    return 1335;
  }
  if (x >= 2650 && x <= 3250) {
    for (let i = 0; i < RIGHT_OVAL_POINTS.length - 1; i++) {
      if (x >= RIGHT_OVAL_POINTS[i].x && x <= RIGHT_OVAL_POINTS[i + 1].x) {
        const t = (x - RIGHT_OVAL_POINTS[i].x) / (RIGHT_OVAL_POINTS[i + 1].x - RIGHT_OVAL_POINTS[i].x);
        return RIGHT_OVAL_POINTS[i].y + t * (RIGHT_OVAL_POINTS[i + 1].y - RIGHT_OVAL_POINTS[i].y);
      }
    }
    return 1335;
  }
  return 1380; // Dno kanału rzeki
}

if (typeof window !== 'undefined') {
  window.getRiverbankGroundY = getRiverbankGroundY;
}

export function getApproachInclineY(x, isLeft) {
  if (isLeft) {
    if (x <= 1150) return 1200;
    if (x >= 1750) return 1000;
    const t = (x - 1150) / 600;
    return 1200 - t * 200;
  } else {
    if (x <= 2650) return 1000;
    if (x >= 3250) return 1200;
    const t = (x - 2650) / 600;
    return 1000 + t * 200;
  }
}

// Czasteczki drzazg i odlamkow drewna po wybuchach / strzalach
export const BRIDGE_SPLINTERS = [];

export function spawnBridgeSplinters(x, y, vxBase = 0, vyBase = 0, count = 8) {
  for (let i = 0; i < count; i++) {
    BRIDGE_SPLINTERS.push({
      x,
      y,
      vx: vxBase * 0.4 + (Math.random() - 0.5) * 7.5,
      vy: vyBase * 0.4 - Math.random() * 5.5 - 1.5,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.45,
      size: 3 + Math.random() * 5,
      life: 40 + Math.random() * 30,
      maxLife: 70,
      color: ['#785226', '#563814', '#362108', '#8b5a2b', '#2e1909'][Math.floor(Math.random() * 5)]
    });
  }
  if (BRIDGE_SPLINTERS.length > 40) {
    BRIDGE_SPLINTERS.splice(0, BRIDGE_SPLINTERS.length - 40);
  }
}

// Czasteczki rozbryzgu wody w rzece Areny 3 (pociski, granaty, gejzery)
export const ARENA_3_WATER_SPLASHES = [];
let _lastWaterSplashTime = 0;
let _lastWaterSplashX = -9999;

export function spawnArena3WaterSplash(x, y, count = 10, isGeyser = false) {
  const now = (typeof performance !== 'undefined') ? performance.now() : Date.now();
  if (!isGeyser && now - _lastWaterSplashTime < 40 && Math.abs(x - _lastWaterSplashX) < 90) {
    return;
  }
  _lastWaterSplashTime = now;
  _lastWaterSplashX = x;
  const num = isGeyser ? Math.round(count * 2.2) : Math.min(count, 8);
  for (let i = 0; i < num; i++) {
    ARENA_3_WATER_SPLASHES.push({
      x: x + (Math.random() - 0.5) * (isGeyser ? 44 : 14),
      y: y + (Math.random() - 0.5) * 4,
      vx: (Math.random() - 0.5) * (isGeyser ? 9.5 : 4.5),
      vy: isGeyser ? (-Math.random() * 12.0 - 5.5) : (-Math.random() * 5.5 - 2.2),
      size: isGeyser ? (3.5 + Math.random() * 5.0) : (2.0 + Math.random() * 3.5),
      alpha: 0.95,
      life: isGeyser ? (45 + Math.random() * 30) : (25 + Math.random() * 20),
      maxLife: isGeyser ? 75 : 45,
      color: ['#e0f2fe', '#bae6fd', '#7dd3fc', '#38bdf8', '#ffffff'][Math.floor(Math.random() * 5)]
    });
  }
  if (ARENA_3_WATER_SPLASHES.length > 24) {
    ARENA_3_WATER_SPLASHES.splice(0, ARENA_3_WATER_SPLASHES.length - 24);
  }
}

// Czasteczki odlamkow skalnych i pylu (Stone Debris)
export const STONE_DEBRIS = [];
let _lastStoneDebrisTime = 0;
let _lastStoneDebrisX = -9999;

export function spawnStoneDebris(x, y, vxBase = 0, vyBase = 0, count = 10) {
  const now = (typeof performance !== 'undefined') ? performance.now() : Date.now();
  if (now - _lastStoneDebrisTime < 40 && Math.abs(x - _lastStoneDebrisX) < 90) {
    return;
  }
  _lastStoneDebrisTime = now;
  _lastStoneDebrisX = x;
  const num = Math.min(count, 8);
  for (let i = 0; i < num; i++) {
    STONE_DEBRIS.push({
      x,
      y,
      vx: vxBase * 0.4 + (Math.random() - 0.5) * 8.5,
      vy: vyBase * 0.4 - Math.random() * 5.5 - 2.0,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.35,
      size: 4 + Math.random() * 6,
      life: 50 + Math.random() * 35,
      maxLife: 85,
      color: ['#475569', '#334155', '#1e293b', '#64748b', '#3f4738', '#52525b'][Math.floor(Math.random() * 6)]
    });
  }
  if (STONE_DEBRIS.length > 18) {
    STONE_DEBRIS.splice(0, STONE_DEBRIS.length - 18);
  }
}

export function carveTerrainCrater(expX, expY, radius = 140) {
  // Promien wyciecia leja w ziemi (skalowany z sily wybuchu, optymalny 38-64 px)
  const carveR = Math.min(64, Math.max(38, radius * 0.38));
  let carvedAny = false;
  let reachedWater = false;

  const targetPointSets = [];
  if (expX - carveR <= 1200) targetPointSets.push(GROUND_LEFT_POINTS);
  if (expX + carveR >= 1150 && expX - carveR <= 1800) targetPointSets.push(LEFT_OVAL_POINTS);
  if (expX + carveR >= 2600 && expX - carveR <= 3250) targetPointSets.push(RIGHT_OVAL_POINTS);
  if (expX + carveR >= 3200) targetPointSets.push(GROUND_RIGHT_POINTS);

  const maxDepth = Math.min(42, Math.max(18, carveR * 0.65));

  for (const pts of targetPointSets) {
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      const distH = Math.abs(pt.x - expX);
      if (distH < carveR) {
        // Plynna, ciagla czasza krateru (profil cosinusowy o zerowej pochodnej na krawedziach leja)
        const depthFactor = 0.5 * (1 + Math.cos(Math.PI * (distH / carveR)));
        const targetY = (pt.origY || pt.y) + maxDepth * depthFactor;
        if (targetY > pt.y) {
          pt.y = Math.min(GROUND_BEDROCK_Y, Math.max(pt.y, targetY));
          carvedAny = true;
          if (pt.y >= GROUND_WATER_TABLE_Y) {
            reachedWater = true;
          }
        }
      }
    }
  }

  if (carvedAny) {
    setArena3CliffDirty(true);
    if (GROUND_LEFT_POINTS.length > 0 && LEFT_OVAL_POINTS.length > 0) {
      LEFT_OVAL_POINTS[0].y = GROUND_LEFT_POINTS[GROUND_LEFT_POINTS.length - 1].y;
    }
    if (GROUND_RIGHT_POINTS.length > 0 && RIGHT_OVAL_POINTS.length > 0) {
      RIGHT_OVAL_POINTS[RIGHT_OVAL_POINTS.length - 1].y = GROUND_RIGHT_POINTS[0].y;
    }
    ARENA_3_CRATERS.push({
      x: expX,
      y: expY,
      r: carveR,
      life: 900 // 15 sekund przy 60 FPS
    });
    while (ARENA_3_CRATERS.length > 25) {
      ARENA_3_CRATERS.shift();
    }
    // Wyrzucenie odlamkow ziemi i skalnego pylu
    spawnStoneDebris(expX, Math.min(1350, expY + 10), (Math.random() - 0.5) * 5, -3.5, 16);
    spawnBridgeSplinters(expX, Math.min(1350, expY + 10), (Math.random() - 0.5) * 6, -4.0, 12);

    // Jesli wykopano row az do wody gruntowej -> rozbryzg wody i blota
    if (reachedWater) {
      spawnArena3WaterSplash(expX, GROUND_WATER_TABLE_Y, 20, false);
    }
  }

  return carvedAny;
}

// =========================================================================
// 4. STATYCZNA GEOMETRIA ARENY 3 (uzupelniana o moduly dynamiczne w state.js)
// Uklad wspolrzednych: [0,0] w lewym gornym rogu; [4400, 1400] w prawym dolnym.
// =========================================================================
export const ARENA_3_PLATFORMS = [
  {
    id: 'world_boundary_left',
    name: 'Lewa Krawędź Świata',
    x: -60,
    y: 0,
    w: 60,
    h: 1400,
    solid: true,
    isPlatform: false,
    isWall: true,
    pushSide: 'right'
  },
  {
    id: 'world_boundary_right',
    name: 'Prawa Krawędź Świata',
    x: 4400,
    y: 0,
    w: 60,
    h: 1400,
    solid: true,
    isPlatform: false,
    isWall: true,
    pushSide: 'left'
  },
  {
    id: 'ground_left',
    name: 'Lewy Brzeg - Podłoże',
    x: 0,
    y: 1200,
    w: 1150,
    h: 200,
    thickness: 200,
    solid: true,
    isPlatform: true,
    surfacePoints: GROUND_LEFT_POINTS
  },
  {
    id: 'riverbank_left_oval',
    name: 'Lewy Brzeg - Owalny Stok Schodzący do Wody',
    x: 1150,
    y: 1200,
    w: 600,
    h: 200,
    thickness: 200,
    solid: true,
    isPlatform: true,
    surfacePoints: [
      { x: 1150, y: 1200 },
      { x: 1300, y: 1225 },
      { x: 1450, y: 1260 },
      { x: 1580, y: 1295 },
      { x: 1680, y: 1320 },
      { x: 1750, y: 1335 }
    ]
  },
  {
    id: 'riverbank_right_oval',
    name: 'Prawy Brzeg - Owalny Stok Schodzący do Wody',
    x: 2650,
    y: 1200,
    w: 600,
    h: 200,
    thickness: 200,
    solid: true,
    isPlatform: true,
    surfacePoints: [
      { x: 2650, y: 1335 },
      { x: 2720, y: 1320 },
      { x: 2820, y: 1295 },
      { x: 2950, y: 1260 },
      { x: 3100, y: 1225 },
      { x: 3250, y: 1200 }
    ]
  },
  {
    id: 'ground_right',
    name: 'Prawy Brzeg - Podłoże',
    x: 3250,
    y: 1200,
    w: 1150,
    h: 200,
    thickness: 200,
    solid: true,
    isPlatform: true,
    surfacePoints: GROUND_RIGHT_POINTS
  },
  {
    id: 'water_zone',
    name: 'Rzeka / Strefa Wody (Śmiertelna)',
    type: 'water',
    x: 1600,
    y: 1300,
    w: 1200,
    h: 100,
    solid: false,
    isPlatform: false,
    passBall: true,
    waterDrag: 0.6
  },
  {
    id: 'tower_cyan_stem',
    name: 'Drewniana Wieża Lewa - Filar Nośny',
    x: 185,
    y: 624,
    w: 30,
    h: 776,
    solid: true,
    isPlatform: false,
    isWall: true
  },
  {
    id: 'tower_orange_stem',
    name: 'Drewniana Wieża Prawa - Filar Nośny',
    x: 4185,
    y: 624,
    w: 30,
    h: 776,
    solid: true,
    isPlatform: false,
    isWall: true
  }
];

export function removeDeadPlatform(b) {
  if (!b || b._removedFromPlatforms) return;
  b._removedFromPlatforms = true;
  b.solid = false;
  b.isPlatform = false;

  const idxA3 = ARENA_3_PLATFORMS.findIndex(p => p && (p === b || p.id === b.id));
  if (idxA3 !== -1) {
    ARENA_3_PLATFORMS.splice(idxA3, 1);
  }

  if (typeof window !== 'undefined' && Array.isArray(window.ARENA_PLATFORMS)) {
    const idxWin = window.ARENA_PLATFORMS.findIndex(p => p && (p === b || p.id === b.id));
    if (idxWin !== -1) {
      window.ARENA_PLATFORMS.splice(idxWin, 1);
    }
  }
}

export const ARENA_3_CUSTOM_OBJECTS = [];

export const ARENA_3_SPAWNS = {
  teamA: [
    { x: 1050, y: 1130 },
    { x: 800, y: 730 }
  ],
  teamB: [
    { x: 3350, y: 1130 },
    { x: 3600, y: 730 }
  ]
};

export const ARENA_3_MINECARTS = [];

export function resetArena3Minecarts() {}
export function resetArena3Breaches() {}
