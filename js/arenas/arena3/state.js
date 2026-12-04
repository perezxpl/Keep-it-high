// ARENAS/ARENA3/STATE.JS - JUNGLE ARENA / MILITARNA DŻUNGLA (4400x1400 PX)
// Geometria, platformy, punkty terenu i fizyka zniszczeń (Strict DAG)
import { triggerScreenShake } from '../../camera.js';
import { resetWeatheredAssetsCache } from './weatheredAssets.js';
export const bgImg = null;

// 2. STAN ANIMACJI I EFEKTY RUCHOME
export let animTime = 0;
export function addArena3AnimTime(dt) { animTime += dt; }

// Cząsteczki opadających liści dżungli (wyłączone w nocnym motywie)
export const LEAF_PARTICLES = [];

// Bąbelki / pluski w strefie wody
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

// Aktywne spadające klocki Areny 3 podlegające obliczeniom fizyki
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

// 1B. DESTRUKCYJNE PODŁOŻE W STYLU WORMS / LIERO
export const GROUND_WATER_TABLE_Y = 1345;
export const GROUND_BEDROCK_Y = 1370;

export const ARENA_3_CRATERS = [];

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

export function carveTerrainCrater(expX, expY, radius = 140) {
  // Promień wycięcia leja w ziemi (skalowany z siły wybuchu, optymalny 38-64 px)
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
        // Płynna, ciągła czasza krateru (profil cosinusowy o zerowej pochodnej na krawędziach leja)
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
    // Wyrzucenie odłamków ziemi i skalnego pyłu
    spawnStoneDebris(expX, Math.min(1350, expY + 10), (Math.random() - 0.5) * 5, -3.5, 16);
    spawnBridgeSplinters(expX, Math.min(1350, expY + 10), (Math.random() - 0.5) * 6, -4.0, 12);

    // Jeśli wykopano rów aż do wody gruntowej -> rozbryzg wody i błota
    if (reachedWater) {
      spawnArena3WaterSplash(expX, GROUND_WATER_TABLE_Y, 20, false);
    }
  }

  return carvedAny;
}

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

// 24 modularne klocki drewniane mostu (rozpiętość X: 1750 do 2650, 900 px)
export const ARENA_3_BRIDGE_BLOCKS = [];
export const BRIDGE_BLOCK_COUNT = 24;
export const BRIDGE_START_X = 1750;
export const BRIDGE_TOTAL_W = 900;
export const BRIDGE_BLOCK_W = BRIDGE_TOTAL_W / BRIDGE_BLOCK_COUNT; // 37.5 px
export const BRIDGE_BASE_Y = 1000;
export const BRIDGE_BLOCK_H = 18;

for (let i = 0; i < BRIDGE_BLOCK_COUNT; i++) {
  const bx = BRIDGE_START_X + i * BRIDGE_BLOCK_W;
  ARENA_3_BRIDGE_BLOCKS.push({
    id: `bridge_block_${i}`,
    name: `Belka Mostu ${i + 1}`,
    type: 'platform',
    isBridgeBlock: true,
    blockIndex: i,
    origX: bx,
    origY: BRIDGE_BASE_Y,
    x: bx,
    y: BRIDGE_BASE_Y,
    w: BRIDGE_BLOCK_W,
    h: BRIDGE_BLOCK_H,
    thickness: BRIDGE_BLOCK_H,
    solid: true,
    isPlatform: true,
    oneWay: true,
    vx: 0,
    vy: 0,
    angle: 0,
    vRot: 0,
    intact: true,
    hp: 320,
    maxHp: 320,
    isAsleep: false,
    sleepTimer: 0,
    cableAttached: true,
    collapseDelay: 0,
    sag: 0,
    sagVel: 0,
    seed: (i * 37 + 13) % 100
  });
}

// =========================================================================
// 2B2. ZNISZCZALNE MODUŁOWE RAMPY PODEJŚCIOWE NA MOST (DESTRUCTIBLE RAMPS)
// Lewe podejście: X: 1150 do 1750 (10 segmentów po 60 px)
// Prawe podejście: X: 2650 do 3250 (10 segmentów po 60 px)
// =========================================================================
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

export const ARENA_3_RAMP_BLOCKS = [];
const RAMP_BLOCK_COUNT = 10;
const RAMP_BLOCK_W = 60;

// Rampy: Lewa (X: 1150..1750) i Prawa (X: 2650..3250)
for (const isLeft of [true, false]) {
  const startX = isLeft ? 1150 : 2650;
  const side = isLeft ? 'left' : 'right';
  for (let i = 0; i < RAMP_BLOCK_COUNT; i++) {
    const bx = startX + i * RAMP_BLOCK_W;
    const yStart = getApproachInclineY(bx, isLeft);
    const yEnd = getApproachInclineY(bx + RAMP_BLOCK_W, isLeft);
    const curY = Math.min(yStart, yEnd);
    ARENA_3_RAMP_BLOCKS.push({
      id: `ramp_${side}_block_${i}`,
      name: `Rampa ${isLeft ? 'Lewa' : 'Prawa'} - Segment ${i + 1}`,
      type: 'platform',
      isRampBlock: true,
      side,
      rampIndex: i,
      origX: bx, origY: curY, x: bx, y: curY,
      w: RAMP_BLOCK_W, h: 22, thickness: 22,
      solid: true, isPlatform: true, oneWay: true, isSlope: true,
      startY: yStart, endY: yEnd,
      surfacePoints: [{ x: bx, y: yStart }, { x: bx + RAMP_BLOCK_W, y: yEnd }],
      vx: 0, vy: 0, angle: 0, vRot: 0,
      intact: true, hp: 350, maxHp: 350,
      isAsleep: false, sleepTimer: 0, collapseDelay: 0,
      stiltX: bx + RAMP_BLOCK_W * 0.5,
      seed: (i * (isLeft ? 29 : 31) + (isLeft ? 17 : 43)) % 100
    });
  }
}

export function breakRampBlock(block, impulseX = 0, impulseY = 0, angularImpulse = 0) {
  if (!block || !block.intact) return;
  block.intact = false;
  registerActiveFallingBlock(block);
  block.isSlope = false;
  delete block.surfacePoints;
  // Po zniszczeniu traci właściwości platformy kolizyjnej i nie podpiera gracza
  block.solid = false;
  block.isPlatform = false;
  block.oneWay = false;
  block.vx += impulseX;
  block.vy += impulseY;
  block.vRot += angularImpulse;
  block.isAsleep = false;
  block.sleepTimer = 0;

  if (typeof window !== 'undefined' && Array.isArray(window.ARENA_PLATFORMS)) {
    const actBlock = window.ARENA_PLATFORMS.find(p => p && (p === block || p.id === block.id));
    if (actBlock) {
      actBlock.intact = false;
      actBlock.solid = false;
      actBlock.isPlatform = false;
      actBlock.oneWay = false;
      actBlock.x = block.x;
      actBlock.y = block.y;
      actBlock.vx = block.vx;
      actBlock.vy = block.vy;
      actBlock.isAsleep = false;
      actBlock.sleepTimer = 0;
    }
  }

  // Unieważnienie bufora canvas ramp podejściowych
  invalidateRampCanvas(block.side);

  spawnBridgeSplinters(block.x + block.w / 2, block.y + block.h / 2, impulseX, impulseY, 14);
  if (typeof triggerScreenShake === 'function') {
    triggerScreenShake(7);
  }
}

// Cząsteczki drzazg i odłamków drewna po wybuchach / strzałach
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

// Cząsteczki rozbryzgu wody w rzece Areny 3 (pociski, granaty, gejzery)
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

export function breakBridgeBlock(block, impulseX = 0, impulseY = 0, angularImpulse = 0) {
  if (!block || !block.intact) return;
  block.intact = false;
  registerActiveFallingBlock(block);
  // Zniszczona deska staje się namacalnym spadającym/pływającym obiektem (chyba że znajduje się już w wodzie)
  const isInWater = (block.y >= 1290 || (block.y + block.h >= 1295));
  block.solid = !isInWater;
  block.isPlatform = !isInWater;
  block.oneWay = true;
  block.cableAttached = false;
  block.vx += impulseX;
  block.vy += impulseY;
  block.vRot += angularImpulse;
  block.isAsleep = false;
  block.sleepTimer = 0;

  spawnBridgeSplinters(block.x + block.w / 2, block.y + block.h / 2, impulseX, impulseY, 10);

  if (typeof window !== 'undefined' && typeof window.isMatchHost === 'function' && window.isMatchHost() &&
      typeof window.isMatchActive === 'function' && window.isMatchActive() &&
      typeof window.broadcastNetworkPacket === 'function') {
    window.broadcastNetworkPacket({
      type: 'a3_block_break',
      idx: block.blockIndex,
      impX: Math.round(impulseX * 10) / 10,
      impY: Math.round(impulseY * 10) / 10,
      angImp: Math.round(angularImpulse * 100) / 100
    });
  }
}

// =========================================================================
// 2C. PYLONY NOŚNE MOSTU (DESTRUCTIBLE BRIDGE PYLONS - ANGRY BIRDS STYLE)
// Posadowione na potężnych kamiennych kesonach od 1100 do dna rzeki 1395 (NIGDY NIE LEWITUJĄ)
// =========================================================================
export const ARENA_3_PYLONS = {
  left: {
    id: 'pylon_left',
    name: 'Lewy Pylon Mostu',
    x: 1755,
    topY: 850,
    baseY: 1100, // Belki wieży stoją na kesonie kamiennym
    caissonBottomY: 1395, // Osadzony głęboko w litym dnie rzeki
    w: 56,
    h: 250,
    hp: 950,
    maxHp: 950,
    intact: true,
    tiltAngle: 0,
    vRot: 0,
    collapsed: false,
    fallDropY: 0,
    fallDropVy: 0
  },
  right: {
    id: 'pylon_right',
    name: 'Prawy Pylon Mostu',
    x: 2645,
    topY: 850,
    baseY: 1100,
    caissonBottomY: 1395,
    w: 56,
    h: 250,
    hp: 950,
    maxHp: 950,
    intact: true,
    tiltAngle: 0,
    vRot: 0,
    collapsed: false,
    fallDropY: 0,
    fallDropVy: 0
  }
};

// =========================================================================
// 2C-2. LINY NOŚNE I ODCIĄGOWE MOSTU WISZĄCEGO (ARENA_3_BRIDGE_ROPES)
// Liny odciągowe od bloków kotwiących do pylonów oraz główna lina nośna
// =========================================================================
export const ARENA_3_BRIDGE_ROPES = [
  {
    id: 'backstay_left',
    name: 'Lewa Lina Odciągowa',
    side: 'left',
    type: 'backstay',
    anchorX: 1140,
    anchorY: 1154,
    pylonX: 1755,
    pylonY: 844,
    intact: true,
    broken: false
  },
  {
    id: 'backstay_right',
    name: 'Prawa Lina Odciągowa',
    side: 'right',
    type: 'backstay',
    anchorX: 3260,
    anchorY: 1154,
    pylonX: 2645,
    pylonY: 844,
    intact: true,
    broken: false
  },
  {
    id: 'catenary_center',
    name: 'Główna Lina Nośna Mostu',
    side: 'center',
    type: 'catenary',
    pylonLeftX: 1755,
    pylonRightX: 2645,
    intact: true,
    broken: false
  }
];

export function destroyPylon(k) {
  const p = ARENA_3_PYLONS[k];
  if (!p || !p.intact) return;
  p.intact = false;
  p.vRot = (k === 'left' ? 0.022 : -0.022);
  p.fallDropY = 0;
  p.fallDropVy = 0;

  // Zerwanie lin bocznych odciągowych i olinowania pylonu w ARENA_3_BRIDGE_ROPES
  for (let i = 0; i < ARENA_3_BRIDGE_ROPES.length; i++) {
    const rope = ARENA_3_BRIDGE_ROPES[i];
    if (rope.side === k) {
      rope.intact = false;
      rope.broken = true;
    }
  }

  // Centralna lina traci stabilność po zburzeniu pylonu
  const centerRope = ARENA_3_BRIDGE_ROPES.find(r => r.side === 'center');
  if (centerRope && (!ARENA_3_PYLONS.left.intact || !ARENA_3_PYLONS.right.intact)) {
    centerRope.intact = false;
    centerRope.broken = true;
  }

  spawnBridgeSplinters(p.x, 1025, (k === 'left' ? 6 : -6), -4, 25);
  if (typeof triggerScreenShake === 'function') {
    triggerScreenShake(14);
  }
  // Odczep liny nośne z tej strony
  for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
    if ((k === 'left' && i < 14) || (k === 'right' && i >= 10)) {
      ARENA_3_BRIDGE_BLOCKS[i].cableAttached = false;
    }
  }
  evaluateBridgeIntegrity();

  if (typeof window !== 'undefined' && typeof window.isMatchHost === 'function' && window.isMatchHost() &&
      typeof window.isMatchActive === 'function' && window.isMatchActive() &&
      typeof window.broadcastNetworkPacket === 'function') {
    window.broadcastNetworkPacket({
      type: 'a3_pylon_destroy',
      side: k
    });
  }
}

// =========================================================================
// 2D. WISZĄCE POMOSTY W KORONACH DRZEW (DESTRUCTIBLE CANOPY PLATFORMS)
// Pełna fizyka dwuliniowego wahadła, kołysania, ugięcia i przechyłu pod ciężarem gracza
// =========================================================================
export const ARENA_3_CANOPY_PLATFORMS = [
  {
    id: 'bridge_skywalk_left',
    name: 'Wiszący Pomost Nad Mostem Lewy',
    origX: 1880,
    origY: 620,
    w: 260,
    h: 20,
    ropeLeft: { x: 1900, anchorX: 1900, anchorY: 0, intact: true, hp: 180, maxHp: 180 },
    ropeRight: { x: 2120, anchorX: 2120, anchorY: 0, intact: true, hp: 180, maxHp: 180 },
    swayX: 0,
    swayVx: 0,
    bounceY: 0,
    bounceVy: 0,
    tiltAngle: 0,
    vRot: 0,
    isSplit: false,
    _splitTriggered: false,
    leftTiltAngle: 0,
    leftVRot: 0,
    leftSwayX: 0,
    leftSwayVx: 0,
    leftBounceY: 0,
    leftBounceVy: 0,
    rightTiltAngle: 0,
    rightVRot: 0,
    rightSwayX: 0,
    rightSwayVx: 0,
    rightBounceY: 0,
    rightBounceVy: 0,
    blocks: []
  },
  {
    id: 'bridge_skywalk_right',
    name: 'Wiszący Pomost Nad Mostem Prawy',
    origX: 2260,
    origY: 620,
    w: 260,
    h: 20,
    ropeLeft: { x: 2280, anchorX: 2280, anchorY: 0, intact: true, hp: 180, maxHp: 180 },
    ropeRight: { x: 2500, anchorX: 2500, anchorY: 0, intact: true, hp: 180, maxHp: 180 },
    swayX: 0,
    swayVx: 0,
    bounceY: 0,
    bounceVy: 0,
    tiltAngle: 0,
    vRot: 0,
    isSplit: false,
    _splitTriggered: false,
    leftTiltAngle: 0,
    leftVRot: 0,
    leftSwayX: 0,
    leftSwayVx: 0,
    leftBounceY: 0,
    leftBounceVy: 0,
    rightTiltAngle: 0,
    rightVRot: 0,
    rightSwayX: 0,
    rightSwayVx: 0,
    rightBounceY: 0,
    rightBounceVy: 0,
    blocks: []
  },
  {
    id: 'bridge_skywalk_upper_left',
    name: 'Wiszący Pomost Górny Lewy (Flanka)',
    origX: 1400,
    origY: 430,
    w: 300,
    h: 20,
    ropeLeft: { x: 1420, anchorX: 1420, anchorY: 0, intact: true, hp: 180, maxHp: 180 },
    ropeRight: { x: 1680, anchorX: 1680, anchorY: 0, intact: true, hp: 180, maxHp: 180 },
    swayX: 0,
    swayVx: 0,
    bounceY: 0,
    bounceVy: 0,
    tiltAngle: 0,
    vRot: 0,
    isSplit: false,
    _splitTriggered: false,
    leftTiltAngle: 0,
    leftVRot: 0,
    leftSwayX: 0,
    leftSwayVx: 0,
    leftBounceY: 0,
    leftBounceVy: 0,
    rightTiltAngle: 0,
    rightVRot: 0,
    rightSwayX: 0,
    rightSwayVx: 0,
    rightBounceY: 0,
    rightBounceVy: 0,
    blocks: []
  },
  {
    id: 'bridge_skywalk_upper_right',
    name: 'Wiszący Pomost Górny Prawy (Flanka)',
    origX: 2700,
    origY: 430,
    w: 300,
    h: 20,
    ropeLeft: { x: 2720, anchorX: 2720, anchorY: 0, intact: true, hp: 180, maxHp: 180 },
    ropeRight: { x: 2980, anchorX: 2980, anchorY: 0, intact: true, hp: 180, maxHp: 180 },
    swayX: 0,
    swayVx: 0,
    bounceY: 0,
    bounceVy: 0,
    tiltAngle: 0,
    vRot: 0,
    isSplit: false,
    _splitTriggered: false,
    leftTiltAngle: 0,
    leftVRot: 0,
    leftSwayX: 0,
    leftSwayVx: 0,
    leftBounceY: 0,
    leftBounceVy: 0,
    rightTiltAngle: 0,
    rightVRot: 0,
    rightSwayX: 0,
    rightSwayVx: 0,
    rightBounceY: 0,
    rightBounceVy: 0,
    blocks: []
  }
];

export const ALL_CANOPY_BLOCKS = [];
const CANOPY_BLOCKS_PER_PLATFORM = 5;

for (let pIdx = 0; pIdx < ARENA_3_CANOPY_PLATFORMS.length; pIdx++) {
  const plat = ARENA_3_CANOPY_PLATFORMS[pIdx];
  const blockW = plat.w / CANOPY_BLOCKS_PER_PLATFORM;
  for (let bIdx = 0; bIdx < CANOPY_BLOCKS_PER_PLATFORM; bIdx++) {
    const bx = plat.origX + bIdx * blockW;
    const block = {
      id: `${plat.id}_block_${bIdx}`,
      name: `${plat.name} - Belka ${bIdx + 1}`,
      type: 'platform',
      isCanopyBlock: true,
      parentPlatId: plat.id,
      blockIndex: bIdx,
      origX: bx,
      origY: plat.origY,
      x: bx,
      y: plat.origY,
      w: blockW,
      h: plat.h,
      thickness: plat.h,
      solid: true,
      isPlatform: true,
      oneWay: true,
      vx: 0,
      vy: 0,
      angle: 0,
      vRot: 0,
      intact: true,
      hp: 280,
      maxHp: 280,
      isAsleep: false,
      sleepTimer: 0,
      collapseDelay: 0,
      seed: (pIdx * 31 + bIdx * 17) % 100
    };
    plat.blocks.push(block);
    ALL_CANOPY_BLOCKS.push(block);
  }
}

export function evaluateCanopyPlatformIntegrity(plat) {
  if (!plat || plat._evaluatingIntegrity) return;
  plat._evaluatingIntegrity = true;

  try {
    let leftChainEnd = -1;
    for (let i = 0; i < plat.blocks.length; i++) {
      if (plat.blocks[i].intact) {
        leftChainEnd = i;
      } else {
        break;
      }
    }

    let rightChainStart = plat.blocks.length;
    for (let i = plat.blocks.length - 1; i >= 0; i--) {
      if (plat.blocks[i].intact) {
        rightChainStart = i;
      } else {
        break;
      }
    }

    const isContinuous = (leftChainEnd >= rightChainStart - 1) && (leftChainEnd >= 0);

    // Klocki odcięte od obu lin odpadają natychmiast
    for (let i = 0; i < plat.blocks.length; i++) {
      const b = plat.blocks[i];
      if (b.intact) {
        const inLeft = (i <= leftChainEnd && plat.ropeLeft.intact);
        const inRight = (i >= rightChainStart && plat.ropeRight.intact);
        if (!inLeft && !inRight) {
          breakCanopyBlock(b, (Math.random() - 0.5) * 3, Math.random() * 2 + 1, (Math.random() - 0.5) * 0.2);
        }
      }
    }

    if (isContinuous) {
      plat.isSplit = false;
    } else {
      const hasLeftSegment = (leftChainEnd >= 0 && plat.ropeLeft.intact);
      const hasRightSegment = (rightChainStart < plat.blocks.length && plat.ropeRight.intact);

      if (hasLeftSegment && hasRightSegment) {
        plat.isSplit = true;
        if (!plat._splitTriggered) {
          plat._splitTriggered = true;
          plat.leftTiltAngle = plat.tiltAngle || 0;
          plat.rightTiltAngle = plat.tiltAngle || 0;
          plat.leftVRot = 0.85;
          plat.rightVRot = -0.85;
          plat.leftSwayX = plat.swayX || 0;
          plat.rightSwayX = plat.swayX || 0;
          plat.leftSwayVx = -1.6;
          plat.rightSwayVx = 1.6;
          plat.leftBounceY = plat.bounceY || 0;
          plat.rightBounceY = plat.bounceY || 0;
          if (typeof triggerScreenShake === 'function') {
            triggerScreenShake(7);
          }
          const breakX = plat.origX + (leftChainEnd + 1) * (plat.w / plat.blocks.length);
          spawnBridgeSplinters(breakX, plat.origY + 10, 0, -3, 16);
        }
      } else if (hasLeftSegment && !hasRightSegment) {
        if (plat.isSplit) {
          plat.tiltAngle = plat.leftTiltAngle || 0;
          plat.vRot = plat.leftVRot || 0;
          plat.swayX = plat.leftSwayX || 0;
          plat.swayVx = plat.leftSwayVx || 0;
          plat.bounceY = plat.leftBounceY || 0;
        }
        plat.isSplit = false;
        plat.ropeRight.intact = false;
      } else if (hasRightSegment && !hasLeftSegment) {
        if (plat.isSplit) {
          plat.tiltAngle = plat.rightTiltAngle || 0;
          plat.vRot = plat.rightVRot || 0;
          plat.swayX = plat.rightSwayX || 0;
          plat.swayVx = plat.rightSwayVx || 0;
          plat.bounceY = plat.rightBounceY || 0;
        }
        plat.isSplit = false;
        plat.ropeLeft.intact = false;
      } else {
        plat.isSplit = false;
        plat.ropeLeft.intact = false;
        plat.ropeRight.intact = false;
      }
    }
  } finally {
    plat._evaluatingIntegrity = false;
  }
}

export function onCanopyRopeSnapped(plat, side) {
  if (typeof triggerScreenShake === 'function') {
    triggerScreenShake(8);
  }
  const snapX = (side === 'left' ? (plat.attachLX ?? plat.ropeLeft.x) : (plat.attachRX ?? plat.ropeRight.x));
  const snapY = (side === 'left' ? (plat.attachLY ?? plat.origY) : (plat.attachRY ?? plat.origY));
  spawnBridgeSplinters(snapX, snapY, 0, -3, 14);

  if (!plat.ropeLeft.intact && !plat.ropeRight.intact) {
    for (let i = 0; i < plat.blocks.length; i++) {
      const b = plat.blocks[i];
      if (b.intact) {
        breakCanopyBlock(b, (Math.random() - 0.5) * 3, Math.random() * 2 + 1, (Math.random() - 0.5) * 0.2);
      }
    }
  } else {
    evaluateCanopyPlatformIntegrity(plat);
    // Impuls początkowy swobodnego wahadła po zerwaniu liny (opadanie od poziomu do pionu z bezwładnością)
    plat.vRot = (plat.vRot || 0) + (side === 'left' ? -0.95 : 0.95);
    plat.swayVx = (plat.swayVx || 0) + (side === 'left' ? 2.4 : -2.4);
    plat.bounceVy = (plat.bounceVy || 0) + 35.0;
  }
}

export function breakCanopyBlock(block, impulseX = 0, impulseY = 0, angularImpulse = 0) {
  if (!block || !block.intact) return;
  block.intact = false;
  registerActiveFallingBlock(block);
  // Pozostaje solidnym i namacalnym obiektem
  block.solid = true;
  block.isPlatform = true;
  block.oneWay = true;
  block.vx += impulseX;
  block.vy += impulseY;
  block.vRot += angularImpulse;
  block.isAsleep = false;
  block.sleepTimer = 0;

  spawnBridgeSplinters(block.x + block.w / 2, block.y + block.h / 2, impulseX, impulseY, 10);

  const parentPlat = ARENA_3_CANOPY_PLATFORMS.find(p => p.id === block.parentPlatId);
  if (parentPlat) {
    evaluateCanopyPlatformIntegrity(parentPlat);
  }
}

export function evaluateBridgeIntegrity() {
  let segStart = -1;
  const segments = [];
  for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
    if (ARENA_3_BRIDGE_BLOCKS[i].intact) {
      if (segStart === -1) segStart = i;
    } else {
      if (segStart !== -1) {
        segments.push({ start: segStart, end: i - 1 });
        segStart = -1;
      }
    }
  }
  if (segStart !== -1) {
    segments.push({ start: segStart, end: ARENA_3_BRIDGE_BLOCKS.length - 1 });
  }

  for (const seg of segments) {
    const anchoredLeft = (seg.start === 0 && ARENA_3_PYLONS.left.intact);
    const anchoredRight = (seg.end === ARENA_3_BRIDGE_BLOCKS.length - 1 && ARENA_3_PYLONS.right.intact);

    if (!anchoredLeft && !anchoredRight) {
      for (let i = seg.start; i <= seg.end; i++) {
        const b = ARENA_3_BRIDGE_BLOCKS[i];
        if (b.intact && b.collapseDelay === 0) {
          const distFromEdge = Math.min(i - seg.start, seg.end - i);
          b.collapseDelay = Math.max(1, distFromEdge * 3);
          registerActiveFallingBlock(b);
        }
      }
    } else {
      const segLen = (seg.end - seg.start + 1);
      if (segLen > 8) {
        if (anchoredLeft && !anchoredRight) {
          for (let i = seg.end; i > seg.start + 7; i--) {
            const b = ARENA_3_BRIDGE_BLOCKS[i];
            if (b.intact && b.collapseDelay === 0) {
              b.collapseDelay = (seg.end - i + 1) * 3;
              registerActiveFallingBlock(b);
            }
          }
        } else if (anchoredRight && !anchoredLeft) {
          for (let i = seg.start; i < seg.end - 7; i++) {
            const b = ARENA_3_BRIDGE_BLOCKS[i];
            if (b.intact && b.collapseDelay === 0) {
              b.collapseDelay = (i - seg.start + 1) * 3;
              registerActiveFallingBlock(b);
            }
          }
        }
      }
    }
  }
}

export function resetArena3() {
  setArena3CliffDirty(true);
  resetWeatheredAssetsCache();
  invalidateRampCanvas('all');
  invalidateTowerCanvas('all');
  // 0. Przywrócenie usuniętych zniszczonych platform do ARENA_3_PLATFORMS i window.ARENA_PLATFORMS
  if (typeof ALL_DESTRUCTIBLE_BLOCKS !== 'undefined' && Array.isArray(ALL_DESTRUCTIBLE_BLOCKS)) {
    for (let i = 0; i < ALL_DESTRUCTIBLE_BLOCKS.length; i++) {
      const b = ALL_DESTRUCTIBLE_BLOCKS[i];
      if (b) {
        b.startY = undefined;
        b._hitEntities = null;
        if (b._removedFromPlatforms) {
          if (!ARENA_3_PLATFORMS.includes(b)) {
            ARENA_3_PLATFORMS.push(b);
          }
          if (typeof window !== 'undefined' && Array.isArray(window.ARENA_PLATFORMS)) {
            if (!window.ARENA_PLATFORMS.includes(b)) {
              window.ARENA_PLATFORMS.push(b);
            }
          }
          b._removedFromPlatforms = false;
        }
      }
    }
  }
  activeFallingBlocks.length = 0;

  // 1. Reset pylonów i lin mostu ARENA_3_BRIDGE_ROPES
  for (let r = 0; r < ARENA_3_BRIDGE_ROPES.length; r++) {
    ARENA_3_BRIDGE_ROPES[r].intact = true;
    ARENA_3_BRIDGE_ROPES[r].broken = false;
  }
  for (const k of ['left', 'right']) {
    const p = ARENA_3_PYLONS[k];
    p.hp = p.maxHp;
    p.intact = true;
    p.tiltAngle = 0;
    p.vRot = 0;
    p.collapsed = false;
    p.fallDropY = 0;
    p.fallDropVy = 0;
  }

  // 2. Reset kładki mostu
  for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
    const b = ARENA_3_BRIDGE_BLOCKS[i];
    b.x = b.origX;
    b.y = b.origY;
    b.vx = 0;
    b.vy = 0;
    b.angle = 0;
    b.vRot = 0;
    b.intact = true;
    b.hp = b.maxHp;
    b.solid = true;
    b.isPlatform = true;
    b.oneWay = true;
    b.isAsleep = false;
    b.sleepTimer = 0;
    b.sinkTimer = 0;
    b.cableAttached = true;
    b.collapseDelay = 0;
    b.sag = 0;
    b.sagVel = 0;
  }

  // 2B. Reset ramp podejściowych
  for (let i = 0; i < ARENA_3_RAMP_BLOCKS.length; i++) {
    const b = ARENA_3_RAMP_BLOCKS[i];
    b.x = b.origX;
    b.y = b.origY;
    b.vx = 0;
    b.vy = 0;
    b.angle = 0;
    b.vRot = 0;
    b.intact = true;
    b.hp = b.maxHp;
    b.solid = true;
    b.isPlatform = true;
    b.oneWay = true;
    b.isSlope = true;
    b.isAsleep = false;
    b.sleepTimer = 0;
    b.sinkTimer = 0;
    b.collapseDelay = 0;
    const yStart = getApproachInclineY(b.origX, b.side === 'left');
    const yEnd = getApproachInclineY(b.origX + b.w, b.side === 'left');
    b.surfacePoints = [
      { x: b.origX, y: yStart },
      { x: b.origX + b.w, y: yEnd }
    ];
  }

  // 3. Reset pomostów wiszących
  for (let pIdx = 0; pIdx < ARENA_3_CANOPY_PLATFORMS.length; pIdx++) {
    const plat = ARENA_3_CANOPY_PLATFORMS[pIdx];
    plat.ropeLeft.intact = true;
    plat.ropeLeft.hp = plat.ropeLeft.maxHp;
    plat.ropeRight.intact = true;
    plat.ropeRight.hp = plat.ropeRight.maxHp;
    plat.swayX = 0;
    plat.swayVx = 0;
    plat.bounceY = 0;
    plat.bounceVy = 0;
    plat.tiltAngle = 0;
    plat.vRot = 0;
    plat.isSplit = false;
    plat._splitTriggered = false;
    plat.leftTiltAngle = 0;
    plat.leftVRot = 0;
    plat.leftSwayX = 0;
    plat.leftSwayVx = 0;
    plat.leftBounceY = 0;
    plat.leftBounceVy = 0;
    plat.rightTiltAngle = 0;
    plat.rightVRot = 0;
    plat.rightSwayX = 0;
    plat.rightSwayVx = 0;
    plat.rightBounceY = 0;
    plat.rightBounceVy = 0;
    plat.attachLX = plat.ropeLeft.x;
    plat.attachLY = plat.origY;
    plat.attachRX = plat.ropeRight.x;
    plat.attachRY = plat.origY;
    for (let bIdx = 0; bIdx < plat.blocks.length; bIdx++) {
      const b = plat.blocks[bIdx];
      b.x = b.origX;
      b.y = b.origY;
      b.vx = 0;
      b.vy = 0;
      b.angle = 0;
      b.vRot = 0;
      b.intact = true;
      b.hp = b.maxHp;
      b.solid = true;
      b.isPlatform = true;
      b.oneWay = true;
      b.isAsleep = false;
      b.sleepTimer = 0;
      b.sinkTimer = 0;
      b.collapseDelay = 0;
    }
  }

  // 4. Reset płyt skalnych snajperów
  for (let i = 0; i < ARENA_3_SNIPER_SLABS.length; i++) {
    const slab = ARENA_3_SNIPER_SLABS[i];
    slab.x = slab.origX;
    slab.y = slab.origY;
    slab.vx = 0;
    slab.vy = 0;
    slab.angle = 0;
    slab.vRot = 0;
    slab.intact = true;
    slab.hp = slab.maxHp;
    slab.solid = true;
    slab.isPlatform = true;
    slab.oneWay = true;
    slab.isAsleep = false;
    slab.sleepTimer = 0;
    slab.sinkTimer = 0;
    slab.landDecay = 0;
    slab.vanished = false;
    slab.isDead = false;
    slab.hasHitGround = false;
    slab._removedFromPlatforms = false;
  }

  // 5. Reset wież bojowych i podestów
  for (const side of ['left', 'right']) {
    const pillar = ARENA_3_TOWER_PILLARS[side];
    pillar.hp = pillar.maxHp;
    pillar.intact = true;
    pillar.tiltAngle = 0;
    pillar.vRot = 0;
    pillar.collapsed = false;
    pillar.fallDropY = 0;
    pillar.fallDropVy = 0;
  }
  for (let i = 0; i < ARENA_3_TOWER_BLOCKS.length; i++) {
    const b = ARENA_3_TOWER_BLOCKS[i];
    b.x = b.origX;
    b.y = b.origY;
    b.vx = 0;
    b.vy = 0;
    b.angle = 0;
    b.vRot = 0;
    b.intact = true;
    b.hp = b.maxHp;
    b.solid = true;
    b.isPlatform = true;
    b.oneWay = true;
    b.isAsleep = false;
    b.sleepTimer = 0;
    b.sinkTimer = 0;
    b.landDecay = 0;
    b.vanished = false;
    b.isDead = false;
    b.hasHitGround = false;
    b._removedFromPlatforms = false;
  }
  if (typeof ARENA_3_TOWER_ROOFS !== 'undefined') {
    for (const side of ['left', 'right']) {
      const roof = ARENA_3_TOWER_ROOFS[side];
      if (roof) {
        roof.x = roof.origX;
        roof.y = roof.origY;
        roof.vx = 0;
        roof.vy = 0;
        roof.angle = 0;
        roof.vRot = 0;
        roof.intact = true;
        roof.solid = false;
        roof.isPlatform = false;
        roof.isAsleep = false;
        roof.sleepTimer = 0;
        roof.landDecay = 0;
        roof.vanished = false;
        roof.isDead = false;
        roof.hasHitGround = false;
        roof._removedFromPlatforms = false;
      }
    }
  }
  invalidateTowerCanvas();
  const stemL = ARENA_3_PLATFORMS.find(p => p.id === 'tower_cyan_stem');
  if (stemL) {
    stemL.solid = true;
    stemL.isWall = true;
  }
  const stemR = ARENA_3_PLATFORMS.find(p => p.id === 'tower_orange_stem');
  if (stemR) {
    stemR.solid = true;
    stemR.isWall = true;
  }
  if (typeof window !== 'undefined' && Array.isArray(window.ARENA_PLATFORMS)) {
    const actStemL = window.ARENA_PLATFORMS.find(p => p && p.id === 'tower_cyan_stem');
    if (actStemL) {
      actStemL.solid = true;
      actStemL.isWall = true;
    }
    const actStemR = window.ARENA_PLATFORMS.find(p => p && p.id === 'tower_orange_stem');
    if (actStemR) {
      actStemR.solid = true;
      actStemR.isWall = true;
    }
  }

  // 6. Reset destrukcyjnego podłoża i kraterów
  for (let i = 0; i < GROUND_LEFT_POINTS.length; i++) {
    GROUND_LEFT_POINTS[i].y = GROUND_LEFT_POINTS[i].origY;
  }
  for (let i = 0; i < GROUND_RIGHT_POINTS.length; i++) {
    GROUND_RIGHT_POINTS[i].y = GROUND_RIGHT_POINTS[i].origY;
  }
  for (let i = 0; i < LEFT_OVAL_POINTS.length; i++) {
    LEFT_OVAL_POINTS[i].y = LEFT_OVAL_POINTS[i].origY;
  }
  for (let i = 0; i < RIGHT_OVAL_POINTS.length; i++) {
    RIGHT_OVAL_POINTS[i].y = RIGHT_OVAL_POINTS[i].origY;
  }
  if (LEFT_OVAL_POINTS.length > 0) {
    LEFT_OVAL_POINTS[0].y = 1200;
  }
  if (RIGHT_OVAL_POINTS.length > 0) {
    RIGHT_OVAL_POINTS[RIGHT_OVAL_POINTS.length - 1].y = 1200;
  }
  ARENA_3_CRATERS.length = 0;
  ARENA_3_WATER_SPLASHES.length = 0;
  BRIDGE_SPLINTERS.length = 0;
  STONE_DEBRIS.length = 0;
}

// =========================================================================
// 2E. CZĄSTECZKI ODŁAMKÓW SKALNYCH I PYŁU (STONE DEBRIS)
// =========================================================================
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

// =========================================================================
// 2F. ZNISZCZALNE PÓŁKI SKALNE SNAJPERÓW (DESTRUCTIBLE SNIPER ROCK SLABS)
// 4 modularne płyty skalne na lewej półce (X: 600-1000, Y: 800)
// 4 modularne płyty skalne na prawej półce (X: 3400-3800, Y: 800)
// =========================================================================
export const ARENA_3_SNIPER_SLABS = [];
const SNIPER_SLABS_CONFIG = [
  { side: 'left', id: 'sniper_shelf_left', startX: 600, y: 800, w: 400, h: 34, count: 4, name: 'Półka Snajperska Lewa' },
  { side: 'right', id: 'sniper_shelf_right', startX: 3400, y: 800, w: 400, h: 34, count: 4, name: 'Prawa Półka Snajperska' }
];

for (const cfg of SNIPER_SLABS_CONFIG) {
  const slabW = cfg.w / cfg.count;
  for (let i = 0; i < cfg.count; i++) {
    const sx = cfg.startX + i * slabW;
    ARENA_3_SNIPER_SLABS.push({
      id: `${cfg.id}_slab_${i}`,
      name: `${cfg.name} - Płyta ${i + 1}`,
      type: 'platform',
      isSniperSlab: true,
      side: cfg.side,
      slabIndex: i,
      origX: sx,
      origY: cfg.y,
      x: sx,
      y: cfg.y,
      w: slabW,
      h: cfg.h,
      thickness: cfg.h,
      solid: true,
      isPlatform: true,
      oneWay: true,
      vx: 0,
      vy: 0,
      angle: 0,
      vRot: 0,
      intact: true,
      hp: 500,
      maxHp: 500,
      isAsleep: false,
      sleepTimer: 0,
      seed: (i * 29 + (cfg.side === 'left' ? 7 : 43)) % 100
    });
  }
}

export function breakSniperSlab(slab, impulseX = 0, impulseY = 0, angularImpulse = 0) {
  if (!slab || !slab.intact) return;
  slab.intact = false;
  registerActiveFallingBlock(slab);
  slab.solid = false;
  slab.isPlatform = false;
  slab.oneWay = false;
  slab.vx += impulseX;
  slab.vy += impulseY;
  slab.vRot += angularImpulse;
  slab.isAsleep = false;
  slab.sleepTimer = 0;

  if (typeof window !== 'undefined' && Array.isArray(window.ARENA_PLATFORMS)) {
    const actSlab = window.ARENA_PLATFORMS.find(p => p && (p === slab || p.id === slab.id));
    if (actSlab) {
      actSlab.intact = false;
      actSlab.solid = false;
      actSlab.isPlatform = false;
      actSlab.oneWay = false;
      actSlab.x = slab.x;
      actSlab.y = slab.y;
      actSlab.vx = slab.vx;
      actSlab.vy = slab.vy;
      actSlab.isAsleep = false;
      actSlab.sleepTimer = 0;
    }
  }

  spawnStoneDebris(slab.x + slab.w / 2, slab.y + slab.h / 2, impulseX, impulseY, 15);
  if (typeof triggerScreenShake === 'function') {
    triggerScreenShake(8);
  }
}

// =========================================================================
// 2G. ZNISZCZALNE WIEŻE STRAŻNICZE ALPHA I BRAVO (WATCHTOWERS & SNIPER NESTS)
// Słupy nośne (filary tekowego drewna) oraz modularne podesty inspekcyjne i snajperskie
// =========================================================================
export const ARENA_3_TOWER_PILLARS = {
  left: {
    id: 'tower_pillar_left',
    side: 'left',
    name: 'Wieża Alfa - Główny Filar Nośny',
    stemX: 185,
    topY: 400,
    baseY: 1200,
    w: 30,
    h: 800,
    hp: 750,
    maxHp: 750,
    intact: true,
    tiltAngle: 0,
    vRot: 0,
    collapsed: false,
    fallDropY: 0,
    fallDropVy: 0
  },
  right: {
    id: 'tower_pillar_right',
    side: 'right',
    name: 'Wieża Bravo - Główny Filar Nośny',
    stemX: 4185,
    topY: 400,
    baseY: 1200,
    w: 30,
    h: 800,
    hp: 750,
    maxHp: 750,
    intact: true,
    tiltAngle: 0,
    vRot: 0,
    collapsed: false,
    fallDropY: 0,
    fallDropVy: 0
  }
};

export const ARENA_3_TOWER_ROOFS = {
  left: {
    id: 'tower_cyan_roof',
    side: 'left',
    name: 'Wieża Alfa - Zadaszenie i Maszt',
    isTowerRoof: true,
    origX: 100,
    origY: 325,
    x: 100,
    y: 325,
    w: 200,
    h: 75,
    vx: 0,
    vy: 0,
    angle: 0,
    vRot: 0,
    intact: true,
    solid: false,
    isPlatform: false,
    isAsleep: false,
    sleepTimer: 0,
    landDecay: 0,
    vanished: false
  },
  right: {
    id: 'tower_orange_roof',
    side: 'right',
    name: 'Wieża Bravo - Zadaszenie i Maszt',
    isTowerRoof: true,
    origX: 4100,
    origY: 325,
    x: 4100,
    y: 325,
    w: 200,
    h: 75,
    vx: 0,
    vy: 0,
    angle: 0,
    vRot: 0,
    intact: true,
    solid: false,
    isPlatform: false,
    isAsleep: false,
    sleepTimer: 0,
    landDecay: 0,
    vanished: false
  }
};

export function breakTowerRoof(side, impulseX = 0, impulseY = 0, angularImpulse = 0) {
  const roof = ARENA_3_TOWER_ROOFS[side];
  if (!roof || !roof.intact) return;
  roof.intact = false;
  roof.solid = false;
  roof.isPlatform = false;
  registerActiveFallingBlock(roof);
  roof.vx += impulseX;
  roof.vy += impulseY;
  roof.vRot += angularImpulse;
  roof.isAsleep = false;
  roof.sleepTimer = 0;
  spawnBridgeSplinters(roof.x + roof.w / 2, roof.y + roof.h / 2, impulseX, impulseY, 14);
}

export const ARENA_3_TOWER_BLOCKS = [];

const TOWER_DECKS_CONFIG = [
  // Wieża Lewa (Alfa)
  { side: 'left', tier: 'lower', id: 'tower_cyan_deck', startX: 120, y: 600, w: 160, h: 24, count: 2, name: 'Wieża Alfa - Pomost Dolny' },
  { side: 'left', tier: 'upper', id: 'tower_cyan_sniper_deck', startX: 100, y: 400, w: 200, h: 22, count: 3, name: 'Wieża Alfa - Pomost Snajperski' },
  // Wieża Prawa (Bravo)
  { side: 'right', tier: 'lower', id: 'tower_orange_deck', startX: 4120, y: 600, w: 160, h: 24, count: 2, name: 'Wieża Bravo - Pomost Dolny' },
  { side: 'right', tier: 'upper', id: 'tower_orange_sniper_deck', startX: 4100, y: 400, w: 200, h: 22, count: 3, name: 'Wieża Bravo - Pomost Snajperski' }
];

for (const deckCfg of TOWER_DECKS_CONFIG) {
  const blockW = deckCfg.w / deckCfg.count;
  for (let i = 0; i < deckCfg.count; i++) {
    const bx = deckCfg.startX + i * blockW;
    ARENA_3_TOWER_BLOCKS.push({
      id: `${deckCfg.id}_block_${i}`,
      name: `${deckCfg.name} - Segment ${i + 1}`,
      type: 'platform',
      isTowerBlock: true,
      side: deckCfg.side,
      tier: deckCfg.tier,
      deckIndex: i,
      origX: bx,
      origY: deckCfg.y,
      x: bx,
      y: deckCfg.y,
      w: blockW,
      h: deckCfg.h,
      thickness: deckCfg.h,
      solid: true,
      isPlatform: true,
      oneWay: true,
      vx: 0,
      vy: 0,
      angle: 0,
      vRot: 0,
      intact: true,
      hp: 300,
      maxHp: 300,
      isAsleep: false,
      sleepTimer: 0,
      seed: (i * 23 + (deckCfg.side === 'left' ? 11 : 67)) % 100
    });
  }
}

export function breakTowerBlock(block, impulseX = 0, impulseY = 0, angularImpulse = 0) {
  if (!block || !block.intact) return;
  block.intact = false;
  registerActiveFallingBlock(block);
  block.solid = false;
  block.isPlatform = false;
  block.oneWay = false;
  block.vx += impulseX;
  block.vy += impulseY;
  block.vRot += angularImpulse;
  block.isAsleep = false;
  block.sleepTimer = 0;

  if (typeof window !== 'undefined' && Array.isArray(window.ARENA_PLATFORMS)) {
    const actBlock = window.ARENA_PLATFORMS.find(p => p && (p === block || p.id === block.id));
    if (actBlock) {
      actBlock.intact = false;
      actBlock.solid = false;
      actBlock.isPlatform = false;
      actBlock.oneWay = false;
      actBlock.x = block.x;
      actBlock.y = block.y;
      actBlock.vx = block.vx;
      actBlock.vy = block.vy;
      actBlock.isAsleep = false;
      actBlock.sleepTimer = 0;
    }
  }

  // Unieważnienie bufora canvas wieży
  invalidateTowerCanvas(block.side);

  // Kaskada: zniszczenie dolnej podpory (tier === 'lower') natychmiast zawala gniazdo snajperskie i daszek
  if (block.tier === 'lower') {
    for (let j = 0; j < ARENA_3_TOWER_BLOCKS.length; j++) {
      const other = ARENA_3_TOWER_BLOCKS[j];
      if (other.side === block.side && other.tier === 'upper' && other.intact) {
        const cascadeDirX = (block.side === 'left' ? -2.2 : 2.2) + (Math.random() - 0.5) * 2;
        const cascadeVy = Math.random() * 2.0 + 1.2;
        const cascadeVrot = (block.side === 'left' ? -0.12 : 0.12) + (Math.random() - 0.5) * 0.08;
        breakTowerBlock(other, cascadeDirX, cascadeVy, cascadeVrot);
      }
    }
    breakTowerRoof(block.side, (block.side === 'left' ? -2.5 : 2.5), 1.6, (block.side === 'left' ? -0.09 : 0.09));
  } else if (block.tier === 'upper') {
    // Sprawdzenie czy wszystkie górne elementy zostały zniszczone -> zawalenie daszka
    const upperRemaining = ARENA_3_TOWER_BLOCKS.filter(b => b.side === block.side && b.tier === 'upper' && b.intact && b !== block);
    if (upperRemaining.length === 0) {
      breakTowerRoof(block.side, (block.side === 'left' ? -1.8 : 1.8), 1.5, (block.side === 'left' ? -0.07 : 0.07));
    }
  }

  spawnBridgeSplinters(block.x + block.w / 2, block.y + block.h / 2, impulseX, impulseY, 12);
  if (typeof triggerScreenShake === 'function') {
    triggerScreenShake(6);
  }
}

export function destroyTowerPillar(side) {
  const pillar = ARENA_3_TOWER_PILLARS[side];
  if (!pillar || !pillar.intact) return;
  pillar.intact = false;
  pillar.collapsed = true;
  pillar.vRot = (side === 'left' ? 0.024 : -0.024);
  pillar.fallDropY = 0;
  pillar.fallDropVy = 0;

  invalidateTowerCanvas(side);

  spawnBridgeSplinters(pillar.stemX, 600, (side === 'left' ? 7 : -7), -4, 28);
  if (typeof triggerScreenShake === 'function') {
    triggerScreenShake(14);
  }

  // Odłamanie wszystkich podestów i daszka na tej wieży
  for (let i = 0; i < ARENA_3_TOWER_BLOCKS.length; i++) {
    const b = ARENA_3_TOWER_BLOCKS[i];
    if (b.side === side && b.intact) {
      breakTowerBlock(b, (side === 'left' ? -4.5 : 4.5) + (Math.random() - 0.5) * 2, Math.random() * 2 + 1.2, (side === 'left' ? -0.16 : 0.16));
    }
  }
  breakTowerRoof(side, (side === 'left' ? -4.0 : 4.0), 2.0, (side === 'left' ? -0.14 : 0.14));

  // Dezaktywacja i trwałe usunięcie ściany filaru z platform kolizyjnych
  const stemId = (side === 'left' ? 'tower_cyan_stem' : 'tower_orange_stem');
  const stemObj = ARENA_3_PLATFORMS.find(p => p.id === stemId);
  if (stemObj) {
    stemObj.solid = false;
    stemObj.isWall = false;
    removeDeadPlatform(stemObj);
  }
  if (typeof window !== 'undefined' && Array.isArray(window.ARENA_PLATFORMS)) {
    const actStem = window.ARENA_PLATFORMS.find(p => p && p.id === stemId);
    if (actStem) {
      actStem.solid = false;
      actStem.isWall = false;
      removeDeadPlatform(actStem);
    }
  }
}

// =========================================================================
// 3. STATYCZNA GEOMETRIA I PLATFORMY KOLIZYJNE (ARENA_3_PLATFORMS)
//
// Układ współrzędnych: [0,0] w lewym górnym rogu; [4400, 1400] w prawym dolnym.
// =========================================================================
export const ARENA_3_PLATFORMS = [

  // -----------------------------------------------------------------------
  // GRANICE ŚWIATA (Ściany boczne zapobiegające wypadnięciu poza canvas 4400 px)
  // -----------------------------------------------------------------------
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

  // -----------------------------------------------------------------------
  // A. PODŁOŻE, ŁAGODNE PODEJŚCIA NA MOST I OWALNE STOKI DO WODY
  // - Płaski grunt główny (X: 0-1150 oraz X: 3250-4400, Y: 1200)
  // - Łagodne podejścia na most (X: 1150-1750 oraz X: 2650-3250, Y: 1200 do 1000)
  // - Owalne brzegi rzeczne schodzące do wody (X: 1150-1750 oraz X: 2650-3250, Y: 1200 do 1335)
  // -----------------------------------------------------------------------
  // -----------------------------------------------------------------------
  // LEWY BRZEG (SEKTOR ALFA / CYAN) - DESTRUKCYJNE PODŁOŻE (X: 0 do 1150, Y: 1200)
  // -----------------------------------------------------------------------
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
  // -----------------------------------------------------------------------
  // ZNISZCZALNE MODUŁOWE RAMPY PODEJŚCIOWE NA MOST (X: 1150-1750 oraz 2650-3250)
  // -----------------------------------------------------------------------
  ...ARENA_3_RAMP_BLOCKS,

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
  // -----------------------------------------------------------------------
  // PRAWY BRZEG (SEKTOR BRAVO / ORANGE) - DESTRUKCYJNE PODŁOŻE (X: 3250 do 4400, Y: 1200)
  // -----------------------------------------------------------------------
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

  // -----------------------------------------------------------------------
  // A. STREFA WODY (TRIGGER AREA - X: 1600 do 2800, Y: 1300 do 1400)
  // Śmiertelna głębia: gracz tonie, piłka natychmiast wraca na środek
  // -----------------------------------------------------------------------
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

  // -----------------------------------------------------------------------
  // B. DREWNIANE WIEŻE NOŚNE (Główne pionowe słupy nośne)
  // -----------------------------------------------------------------------
  // Wieża Lewa (Alfa - Team A):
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
  // Wieża Prawa (Bravo - Team B):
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
  },

  // -----------------------------------------------------------------------
  // B. ZNISZCZALNE MODUŁOWE PÓŁKI SKALNE SNAJPERÓW (X: 600 i X: 3400, Y: 800)
  // 8 modularnych płyt skalnych rozpadających się pod ogniem i wybuchami
  // -----------------------------------------------------------------------
  ...ARENA_3_SNIPER_SLABS,

  // -----------------------------------------------------------------------
  // C. ZNISZCZALNE POMOSTY WIEŻ STRAŻNICZYCH (Y: 600 dolne oraz Y: 400 górne)
  // Modularne segmenty drewnianych podestów baz Alfa i Bravo
  // -----------------------------------------------------------------------
  ...ARENA_3_TOWER_BLOCKS,

  // -----------------------------------------------------------------------
  // D. WISZĄCY MOST MODUŁOWY (Angry Birds Style Physics Blocks)
  // Przęsło rozpięte od X: 1750 do 2650 (24 zniszczalne drewniane belki/klocki)
  // -----------------------------------------------------------------------
  ...ARENA_3_BRIDGE_BLOCKS,

  // -----------------------------------------------------------------------
  // E. PLATFORMY W KORONACH DRZEW (POZIOM ŚREDNI Y: 620 ORAZ NAJWYŻSZY Y: 430)
  // Zniszczalne modułowe pomosty taktyczne w koronach drzew (Angry Birds Physics)
  // -----------------------------------------------------------------------
  ...ALL_CANOPY_BLOCKS
];

export const ALL_DESTRUCTIBLE_BLOCKS = [
  ...ARENA_3_BRIDGE_BLOCKS,
  ...ARENA_3_RAMP_BLOCKS,
  ...ALL_CANOPY_BLOCKS,
  ...ARENA_3_TOWER_BLOCKS,
  ...ARENA_3_SNIPER_SLABS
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

// =========================================================================
// 4. OBIEKTY SPECJALNE (CUSTOM OBJECTS)
// Czysty tryb bojowy / Tactical Combat - brak bramek piłkarskich
// =========================================================================
export const ARENA_3_CUSTOM_OBJECTS = [];

// =========================================================================
// PUNKTY ODRODZEŃ (SPAWNERS)
// =========================================================================
export const ARENA_3_SPAWNS = {
  teamA: [
    { x: 1050, y: 1130 }, // Na płaskim gruncie tuż przed wejściem na rampę mostu (X: 1050, Y: 1130)
    { x: 800, y: 730 }    // Na platformie snajperskiej Y: 800
  ],
  teamB: [
    { x: 3350, y: 1130 }, // Na płaskim gruncie tuż przed wejściem na prawe podejście (X: 3350, Y: 1130)
    { x: 3600, y: 730 }   // Na platformie snajperskiej Y: 800
  ]
};

// =========================================================================
// WALIDACJA BEZPIECZEŃSTWA SPAWNU I ZNISZCZEŃ NA ARENIE 3
// =========================================================================

/**
 * Sprawdza, czy pod danym punktem (x, y) znajduje się stabilne, nienaruszone podłoże.
 * Zwraca Y powierzchni (number) lub null, gdy punkt wisi nad wodą, przepaścią lub zniszczonym mostem/płytą.
 */
export function getSafeSurfaceBelow(x, y, arenaId = 'ARENA_3') {
  const isA3 = (arenaId === 'ARENA_3' || arenaId === 'arena-3' || arenaId === 'JUNGLE_ARENA' || arenaId === 'ARENA_FOUNDRY');
  if (!isA3) {
    if (typeof ARENA_PLATFORMS !== 'undefined' && Array.isArray(ARENA_PLATFORMS)) {
      for (const plat of ARENA_PLATFORMS) {
        if (plat.isWall || plat.solid === false || plat.isPlatform === false || plat.type === 'water') continue;
        const pw = plat.w !== undefined ? plat.w : 100;
        if (x >= plat.x - 6 && x <= plat.x + pw + 6 && y <= plat.y + 20) {
          return plat.y;
        }
      }
    }
    return 580;
  }

  // ARENA 3:
  // 1. Sprawdzenie kanału rzeki (X: 1560 .. 2840)
  // Nigdy nie wybieraj punktu spawnu nad kanałem rzeki, jeśli pod nim nie ma co najmniej 3 sąsiadujących, nienaruszonych bloków mostu
  if (x >= 1560 && x <= 2840) {
    if (x >= BRIDGE_START_X && x <= BRIDGE_START_X + BRIDGE_TOTAL_W && Array.isArray(ARENA_3_BRIDGE_BLOCKS)) {
      const bIdx = Math.floor((x - BRIDGE_START_X) / BRIDGE_BLOCK_W);
      let has3AdjacentIntact = false;
      let bridgeSurfaceY = null;

      if (bIdx >= 0 && bIdx < ARENA_3_BRIDGE_BLOCKS.length) {
        const minStart = Math.max(0, bIdx - 2);
        const maxStart = Math.min(ARENA_3_BRIDGE_BLOCKS.length - 3, bIdx);
        for (let s = minStart; s <= maxStart; s++) {
          const b0 = ARENA_3_BRIDGE_BLOCKS[s];
          const b1 = ARENA_3_BRIDGE_BLOCKS[s + 1];
          const b2 = ARENA_3_BRIDGE_BLOCKS[s + 2];
          if (b0 && b1 && b2 &&
              b0.intact === true && b1.intact === true && b2.intact === true &&
              b0.solid !== false && b1.solid !== false && b2.solid !== false &&
              !b0.collapseDelay && !b1.collapseDelay && !b2.collapseDelay) {
            has3AdjacentIntact = true;
            bridgeSurfaceY = ARENA_3_BRIDGE_BLOCKS[bIdx].y;
            break;
          }
        }
      }

      // Bezpieczny most musi być nienaruszony i znajdować się powyżej toni wodnej (Y < 1250)
      if (has3AdjacentIntact && bridgeSurfaceY !== null && bridgeSurfaceY < 1250) {
        return bridgeSurfaceY;
      }
    }

    // Brak co najmniej 3 sąsiadujących, nienaruszonych bloków mostu nad kanałem rzeki = ŚMIERTELNA PRZEPAŚĆ / WODA
    return null;
  }

  // 2. Sprawdzenie płyt skalnych snajperów (ARENA_3_SNIPER_SLABS)
  // Lewa półka: X: 600..1000, Y: 800; Prawa półka: X: 3400..3800, Y: 800
  if (y <= 850 && ((x >= 550 && x <= 1050) || (x >= 3350 && x <= 3850))) {
    const overlappingSlabs = ARENA_3_SNIPER_SLABS.filter(s =>
      Math.abs(s.origY - 800) < 60 &&
      s.origX < x + 12 && s.origX + s.w > x - 12
    );
    if (overlappingSlabs.length > 0) {
      // Wszystkie płyty pod stopami postaci muszą być w 100% nienaruszone i stabilne
      for (const slab of overlappingSlabs) {
        if (!slab.intact || slab.solid === false || (slab.isAsleep === false && Math.abs(slab.vy) > 1.5)) {
          return null;
        }
      }
      return overlappingSlabs[0].y;
    }
  }

  // 3. Sprawdzenie pomostów wież strażniczych (ARENA_3_TOWER_BLOCKS)
  if (y <= 650 && ((x >= 80 && x <= 320) || (x >= 4080 && x <= 4320))) {
    const tb = ARENA_3_TOWER_BLOCKS.find(b =>
      x >= b.origX - 6 && x <= b.origX + b.w + 6 &&
      y <= b.origY + 20 && y >= b.origY - 80
    );
    if (tb) {
      if (!tb.intact || tb.solid === false) return null;
      return tb.y;
    }
  }

  // 4. Sprawdzenie ramp podejściowych (ARENA_3_RAMP_BLOCKS)
  if ((x >= 1140 && x < 1560) || (x > 2840 && x <= 3260)) {
    const ramp = ARENA_3_RAMP_BLOCKS.find(r => x >= r.origX - 4 && x <= r.origX + r.w + 4);
    if (ramp) {
      if (ramp.intact && ramp.solid !== false) {
        const t = ramp.w > 0 ? Math.max(0, Math.min(1, (x - ramp.origX) / ramp.w)) : 0;
        const rampY = (ramp.startY !== undefined && ramp.endY !== undefined)
          ? ramp.startY + t * (ramp.endY - ramp.startY)
          : ramp.y;
        return rampY;
      }
    }
  }

  // 5. Podłoże lądowe (dynamiczne kratery w ziemi z carveTerrainCrater)
  const groundY = getRiverbankGroundY(x);
  if (groundY >= 1300) {
    // Krater zalany wodą gruntową lub zbyt głęboki rów
    return null;
  }
  return groundY;
}

/**
 * Sprawdza, czy punkt spawnu jest bezpieczny do odrodzenia na Arenie 3
 */
export function isArena3SpawnSafe(spawn) {
  if (!spawn) return false;
  return getSafeSurfaceBelow(spawn.x, spawn.y, 'ARENA_3') !== null;
}

/**
 * Waliduje i dopasowuje punkt odrodzenia na Arenie 3:
 * - Odrzuca punkty nad zniszczonym mostem, rozbitą półką snajperską lub zalanym kraterem
 * - Dopasowuje współrzędną Y do aktualnego gruntu (kraterów) / desek mostu (player.y = groundY - charH)
 * - Jeśli punkt jest niebezpieczny, opcjonalnie zwraca pewny spawn awaryjny dla danej drużyny
 */
export function getSafeArena3Spawn(spawn, charH = 72, fallbackTeam = null) {
  if (!spawn) return null;
  const surfaceY = getSafeSurfaceBelow(spawn.x, spawn.y, 'ARENA_3');
  if (surfaceY !== null) {
    return {
      x: spawn.x,
      y: surfaceY - charH,
      facing: spawn.facing !== undefined ? spawn.facing : (spawn.x < 2200 ? 1 : -1)
    };
  }

  // W przypadku zniszczonego podłoża (zniszczony most, rozbita półka, zalany krater)
  if (fallbackTeam) {
    const isCyan = (fallbackTeam === 'CYAN' || fallbackTeam === 'alpha' || fallbackTeam === 'Team A');
    const safeX = isCyan ? 450 : 3950;
    const safeGroundY = getRiverbankGroundY(safeX);
    return {
      x: safeX,
      y: safeGroundY - charH,
      facing: isCyan ? 1 : -1
    };
  }

  return null;
}

export const ARENA_3_MINECARTS = [];

export function resetArena3Minecarts() {}
export function resetArena3Breaches() {}

export function serializeArena3State() {
  return {
    bridge: ARENA_3_BRIDGE_BLOCKS.map(b => b.intact ? 1 : 0),
    pylons: {
      left: ARENA_3_PYLONS.left ? !!ARENA_3_PYLONS.left.intact : true,
      right: ARENA_3_PYLONS.right ? !!ARENA_3_PYLONS.right.intact : true
    }
  };
}

export function applyArena3StateSnapshot(snapshot) {
  if (!snapshot) return;
  if (Array.isArray(snapshot.bridge)) {
    for (let i = 0; i < snapshot.bridge.length && i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
      if (!snapshot.bridge[i] && ARENA_3_BRIDGE_BLOCKS[i].intact) {
        breakBridgeBlock(ARENA_3_BRIDGE_BLOCKS[i], 0, 0, 0);
      }
    }
  }
  if (snapshot.pylons) {
    if (!snapshot.pylons.left && ARENA_3_PYLONS.left?.intact) destroyPylon('left');
    if (!snapshot.pylons.right && ARENA_3_PYLONS.right?.intact) destroyPylon('right');
  }
}

if (typeof window !== 'undefined') {
  window.ARENA_3_BRIDGE_BLOCKS = ARENA_3_BRIDGE_BLOCKS;
  window.ARENA_3_RAMP_BLOCKS = ARENA_3_RAMP_BLOCKS;
  window.ARENA_3_PYLONS = ARENA_3_PYLONS;
  window.ARENA_3_BRIDGE_ROPES = ARENA_3_BRIDGE_ROPES;
  window.breakBridgeBlock = breakBridgeBlock;
  window.breakRampBlock = breakRampBlock;
  window.destroyPylon = destroyPylon;
  window.invalidateRampCanvas = invalidateRampCanvas;
  window.serializeArena3State = serializeArena3State;
  window.applyArena3StateSnapshot = applyArena3StateSnapshot;
  window.getSafeSurfaceBelow = getSafeSurfaceBelow;
  window.isArena3SpawnSafe = isArena3SpawnSafe;
  window.getSafeArena3Spawn = getSafeArena3Spawn;
}
