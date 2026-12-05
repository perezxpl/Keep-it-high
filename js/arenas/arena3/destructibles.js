// ARENAS/ARENA3/DESTRUCTIBLES.JS - Wiszace pomosty w koronach drzew, polki snajperskie i wieze straznicze
import { triggerScreenShake } from '../../camera.js';
import {
  ARENA_3_PLATFORMS,
  registerActiveFallingBlock,
  removeDeadPlatform,
  invalidateTowerCanvas,
  spawnBridgeSplinters,
  spawnStoneDebris
} from './layout.js';

// =========================================================================
// 1. WISZACE POMOSTY W KORONACH DRZEW (DESTRUCTIBLE CANOPY PLATFORMS)
// Pelna fizyka dwuliniowego wahadla, kolysania, ugiecia i przechylu pod ciezarem gracza
// =========================================================================
function createCanopyPlatform(id, name, origX, origY, w, ropeLeftX, ropeRightX) {
  return {
    id,
    name,
    origX,
    origY,
    w,
    h: 20,
    ropeLeft: { x: ropeLeftX, anchorX: ropeLeftX, anchorY: 0, intact: true, hp: 180, maxHp: 180 },
    ropeRight: { x: ropeRightX, anchorX: ropeRightX, anchorY: 0, intact: true, hp: 180, maxHp: 180 },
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
  };
}

export const ARENA_3_CANOPY_PLATFORMS = [
  createCanopyPlatform('bridge_skywalk_left', 'Wiszący Pomost Nad Mostem Lewy', 1880, 620, 260, 1900, 2120),
  createCanopyPlatform('bridge_skywalk_right', 'Wiszący Pomost Nad Mostem Prawy', 2260, 620, 260, 2280, 2500),
  createCanopyPlatform('bridge_skywalk_upper_left', 'Wiszący Pomost Górny Lewy (Flanka)', 1400, 430, 300, 1420, 1680),
  createCanopyPlatform('bridge_skywalk_upper_right', 'Wiszący Pomost Górny Prawy (Flanka)', 2700, 430, 300, 2720, 2980)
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
    plat.vRot = (plat.vRot || 0) + (side === 'left' ? -0.95 : 0.95);
    plat.swayVx = (plat.swayVx || 0) + (side === 'left' ? 2.4 : -2.4);
    plat.bounceVy = (plat.bounceVy || 0) + 35.0;
  }
}

export function breakCanopyBlock(block, impulseX = 0, impulseY = 0, angularImpulse = 0) {
  if (!block || !block.intact) return;
  block.intact = false;
  registerActiveFallingBlock(block);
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

// =========================================================================
// 2. ZNISZCZALNE POLKI SKALNE SNAJPEROW (DESTRUCTIBLE SNIPER ROCK SLABS)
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

function syncBrokenPlatformToActive(block) {
  if (typeof window === 'undefined' || !Array.isArray(window.ARENA_PLATFORMS)) return;
  const active = window.ARENA_PLATFORMS.find(p => p && (p === block || p.id === block.id));
  if (!active) return;
  active.intact = false;
  active.solid = false;
  active.isPlatform = false;
  active.oneWay = false;
  active.x = block.x;
  active.y = block.y;
  active.vx = block.vx;
  active.vy = block.vy;
  active.isAsleep = false;
  active.sleepTimer = 0;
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

  syncBrokenPlatformToActive(slab);

  spawnStoneDebris(slab.x + slab.w / 2, slab.y + slab.h / 2, impulseX, impulseY, 15);
  if (typeof triggerScreenShake === 'function') {
    triggerScreenShake(8);
  }
}

// =========================================================================
// 3. ZNISZCZALNE WIEZE STRAZNICZE ALPHA I BRAVO (WATCHTOWERS & SNIPER NESTS)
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
  { side: 'left', tier: 'lower', id: 'tower_cyan_deck', startX: 120, y: 600, w: 160, h: 24, count: 2, name: 'Wieża Alfa - Pomost Dolny' },
  { side: 'left', tier: 'upper', id: 'tower_cyan_sniper_deck', startX: 100, y: 400, w: 200, h: 22, count: 3, name: 'Wieża Alfa - Pomost Snajperski' },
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

  syncBrokenPlatformToActive(block);
  invalidateTowerCanvas(block.side);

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

  for (let i = 0; i < ARENA_3_TOWER_BLOCKS.length; i++) {
    const b = ARENA_3_TOWER_BLOCKS[i];
    if (b.side === side && b.intact) {
      breakTowerBlock(b, (side === 'left' ? -4.5 : 4.5) + (Math.random() - 0.5) * 2, Math.random() * 2 + 1.2, (side === 'left' ? -0.16 : 0.16));
    }
  }
  breakTowerRoof(side, (side === 'left' ? -4.0 : 4.0), 2.0, (side === 'left' ? -0.14 : 0.14));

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
