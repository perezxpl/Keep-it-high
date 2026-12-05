// ARENAS/ARENA3/STATE.JS - JUNGLE ARENA / MILITARNA DŻUNGLA (4400x1400 PX)
// Most wiszacy, rampy, pylony, reset meczowy, walidacja spawnu i snapshot sieciowy
import { triggerScreenShake } from '../../camera.js';
import { resetWeatheredAssetsCache } from './weatheredAssets.js';
import {
  activeFallingBlocks,
  registerActiveFallingBlock,
  ARENA_3_CRATERS,
  setArena3CliffDirty,
  invalidateTowerCanvas,
  invalidateRampCanvas,
  GROUND_LEFT_POINTS,
  GROUND_RIGHT_POINTS,
  LEFT_OVAL_POINTS,
  RIGHT_OVAL_POINTS,
  getRiverbankGroundY,
  getApproachInclineY,
  BRIDGE_SPLINTERS,
  spawnBridgeSplinters,
  ARENA_3_WATER_SPLASHES,
  STONE_DEBRIS,
  ARENA_3_PLATFORMS
} from './layout.js';
import {
  ARENA_3_CANOPY_PLATFORMS,
  ALL_CANOPY_BLOCKS,
  ARENA_3_SNIPER_SLABS,
  ARENA_3_TOWER_PILLARS,
  ARENA_3_TOWER_ROOFS,
  ARENA_3_TOWER_BLOCKS
} from './destructibles.js';

export * from './layout.js';
export * from './destructibles.js';

// =========================================================================
// 1. WISZACY MOST MODULOWY ORAZ MODULOWE RAMPY PODEJSCIOWE
// =========================================================================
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

export const ARENA_3_RAMP_BLOCKS = [];
const RAMP_BLOCK_COUNT = 10;
const RAMP_BLOCK_W = 60;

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

// Zachowanie dokladnej kolejnosci elementow w ARENA_3_PLATFORMS
ARENA_3_PLATFORMS.splice(3, 0, ...ARENA_3_RAMP_BLOCKS);
ARENA_3_PLATFORMS.push(
  ...ARENA_3_SNIPER_SLABS,
  ...ARENA_3_TOWER_BLOCKS,
  ...ARENA_3_BRIDGE_BLOCKS,
  ...ALL_CANOPY_BLOCKS
);

export const ALL_DESTRUCTIBLE_BLOCKS = [
  ...ARENA_3_BRIDGE_BLOCKS,
  ...ARENA_3_RAMP_BLOCKS,
  ...ALL_CANOPY_BLOCKS,
  ...ARENA_3_TOWER_BLOCKS,
  ...ARENA_3_SNIPER_SLABS
];

export function breakRampBlock(block, impulseX = 0, impulseY = 0, angularImpulse = 0) {
  if (!block || !block.intact) return;
  block.intact = false;
  registerActiveFallingBlock(block);
  block.isSlope = false;
  delete block.surfacePoints;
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

  invalidateRampCanvas(block.side);

  spawnBridgeSplinters(block.x + block.w / 2, block.y + block.h / 2, impulseX, impulseY, 14);
  if (typeof triggerScreenShake === 'function') {
    triggerScreenShake(7);
  }
}

export function breakBridgeBlock(block, impulseX = 0, impulseY = 0, angularImpulse = 0) {
  if (!block || !block.intact) return;
  block.intact = false;
  registerActiveFallingBlock(block);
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
// 2. PYLONY NOSNE I LINY MOSTU WISZACEGO (ARENA_3_PYLONS / ARENA_3_BRIDGE_ROPES)
// =========================================================================
export const ARENA_3_PYLONS = {
  left: {
    id: 'pylon_left',
    name: 'Lewy Pylon Mostu',
    x: 1755,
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

export function evaluateBridgeIntegrity() {
  let segStart = -1;
  const segments = [];
  for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
    if (ARENA_3_BRIDGE_BLOCKS[i].intact) {
      if (segStart === -1) segStart = i;
    } else if (segStart !== -1) {
      segments.push({ start: segStart, end: i - 1 });
      segStart = -1;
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

export function destroyPylon(k) {
  const p = ARENA_3_PYLONS[k];
  if (!p || !p.intact) return;
  p.intact = false;
  p.vRot = (k === 'left' ? 0.022 : -0.022);
  p.fallDropY = 0;
  p.fallDropVy = 0;

  for (let i = 0; i < ARENA_3_BRIDGE_ROPES.length; i++) {
    const rope = ARENA_3_BRIDGE_ROPES[i];
    if (rope.side === k) {
      rope.intact = false;
      rope.broken = true;
    }
  }

  const centerRope = ARENA_3_BRIDGE_ROPES.find(r => r.side === 'center');
  if (centerRope && (!ARENA_3_PYLONS.left.intact || !ARENA_3_PYLONS.right.intact)) {
    centerRope.intact = false;
    centerRope.broken = true;
  }

  spawnBridgeSplinters(p.x, 1025, (k === 'left' ? 6 : -6), -4, 25);
  if (typeof triggerScreenShake === 'function') {
    triggerScreenShake(14);
  }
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
// 3. PELNY RESET STANU ARENY 3
// =========================================================================
export function resetArena3() {
  setArena3CliffDirty(true);
  resetWeatheredAssetsCache();
  invalidateRampCanvas('all');
  invalidateTowerCanvas('all');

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
// 4. WALIDACJA BEZPIECZENSTWA SPAWNU I ZNISZCZEN NA ARENIE 3
// =========================================================================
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

      if (has3AdjacentIntact && bridgeSurfaceY !== null && bridgeSurfaceY < 1250) {
        return bridgeSurfaceY;
      }
    }

    return null;
  }

  if (y <= 850 && ((x >= 550 && x <= 1050) || (x >= 3350 && x <= 3850))) {
    const overlappingSlabs = ARENA_3_SNIPER_SLABS.filter(s =>
      Math.abs(s.origY - 800) < 60 &&
      s.origX < x + 12 && s.origX + s.w > x - 12
    );
    if (overlappingSlabs.length > 0) {
      for (const slab of overlappingSlabs) {
        if (!slab.intact || slab.solid === false || (slab.isAsleep === false && Math.abs(slab.vy) > 1.5)) {
          return null;
        }
      }
      return overlappingSlabs[0].y;
    }
  }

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

  const groundY = getRiverbankGroundY(x);
  if (groundY >= 1300) {
    return null;
  }
  return groundY;
}

export function isArena3SpawnSafe(spawn) {
  if (!spawn) return false;
  return getSafeSurfaceBelow(spawn.x, spawn.y, 'ARENA_3') !== null;
}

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

// =========================================================================
// 5. SNAPSHOT SIECIOWY I POWIAZANIA WINDOW
// =========================================================================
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
