// =============================================================================
// ARENAS/ARENA3/TOWERSRENDERER.JS - Bloki kotwiace 2.5D, wieze i polki snajperskie
// =============================================================================

import {
  animTime,
  ARENA_3_SNIPER_SLABS,
  ARENA_3_TOWER_PILLARS,
  ARENA_3_TOWER_BLOCKS,
  ARENA_3_TOWER_ROOFS,
  setTowerCanvasInvalidator
} from './state.js';

import {
  drawWeatheredTimberDeck,
  drawWeatheredTimberPost,
  drawWeatheredStoneMasonry,
  drawWeatheredBalustrade
} from './weatheredAssets.js';

import {
  drawSplinteredWoodRubble,
  drawSplinteredRockSlab
} from './rubbleRenderer.js';

import { getArena3BackdropSprites } from './backdrop.js';

let _cachedLeftTowerCanvas = null;
let _cachedRightTowerCanvas = null;
let _cachedUpperTowerBlocksLeft = null;
let _cachedUpperTowerBlocksRight = null;

export function invalidateTowerCanvas(side) {
  if (!side || side === 'left') {
    _cachedLeftTowerCanvas = null;
  }
  if (!side || side === 'right') {
    _cachedRightTowerCanvas = null;
  }
}

if (typeof setTowerCanvasInvalidator === 'function') {
  setTowerCanvasInvalidator(invalidateTowerCanvas);
}

export function resetTowersRenderCache() {
  _cachedLeftTowerCanvas = null;
  _cachedRightTowerCanvas = null;
  _cachedUpperTowerBlocksLeft = null;
  _cachedUpperTowerBlocksRight = null;
}

function drawTowerBeaconLight(ctx, antX, y) {
  const pulse = 0.5 + 0.5 * Math.sin(animTime * 4.5);
  const sprites = getArena3BackdropSprites();
  if (sprites.redGlowSprite) {
    const sz = 16 + pulse * 12;
    ctx.save();
    ctx.globalAlpha = 0.35 + pulse * 0.60;
    ctx.drawImage(sprites.redGlowSprite, antX - sz * 0.5, y - sz * 0.5, sz, sz);
    ctx.restore();
  }
  ctx.fillStyle = pulse > 0.45 ? '#ef4444' : '#4a0b0b';
  ctx.beginPath();
  ctx.arc(antX, y, 2.8, 0, Math.PI * 2);
  ctx.fill();
  if (pulse > 0.65) {
    ctx.fillStyle = '#ffe2e2';
    ctx.beginPath();
    ctx.arc(antX, y, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawAnchorBlock(ctx, ax, camL, camR) {
  if (ax + 50 < camL || ax - 50 > camR) return;
  ctx.save();
  const blockTopY = 1180;
  const blockBottomY = 1400;
  const blockW = 58;
  const blockLeft = ax - blockW / 2;
  const blockH = blockBottomY - blockTopY;

  drawWeatheredStoneMasonry(ctx, blockLeft, blockTopY, blockW, blockH, {
    courseHeight: 28,
    hasChamfer: true,
    hasCramps: true,
    seed: Math.floor(Math.abs(ax * 7)),
    mossTop: true
  });

  const bands = [16, 60, 110, 160];
  for (let i = 0; i < bands.length; i++) {
    const by = blockTopY + bands[i];
    ctx.fillStyle = '#1b2836';
    ctx.fillRect(blockLeft - 2, by, blockW + 4, 10);
    ctx.fillStyle = 'rgba(164, 222, 238, 0.24)';
    ctx.fillRect(blockLeft - 1, by + 1, blockW + 2, 1.6);
    ctx.strokeStyle = '#091018';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(blockLeft - 2, by, blockW + 4, 10);
  }

  ctx.fillStyle = '#9ec5d8';
  ctx.fillRect(blockLeft + 1, blockTopY + 19, 3, 4);
  ctx.fillRect(blockLeft + blockW - 4, blockTopY + 19, 3, 4);

  // Kute ucho kotwiace lin mostu
  ctx.fillStyle = '#223142';
  ctx.fillRect(ax - 8, blockTopY - 26, 16, 26);
  ctx.strokeStyle = '#091018';
  ctx.lineWidth = 2;
  ctx.strokeRect(ax - 8, blockTopY - 26, 16, 26);

  ctx.strokeStyle = '#7ba6be';
  ctx.lineWidth = 1.2;
  for (let ty = blockTopY - 23; ty <= blockTopY - 11; ty += 3.5) {
    ctx.beginPath();
    ctx.moveTo(ax - 6, ty);
    ctx.lineTo(ax + 6, ty);
    ctx.stroke();
  }

  ctx.fillStyle = '#091018';
  ctx.beginPath();
  ctx.arc(ax, blockTopY - 14, 4.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(154, 62, 16, 0.52)';
  ctx.fillRect(ax - 2.5, blockTopY, 5, 16);

  ctx.restore();
}

export function drawTowerStructure(ctx, isLeft, camL, camR, camT, camB) {
  const sideKey = isLeft ? 'left' : 'right';
  const pillar = ARENA_3_TOWER_PILLARS[sideKey];
  const tx = isLeft ? 185 : 4185;
  const tw = 30;
  const ty = 600;
  const th = 600;
  if (tx + tw + 160 < camL || tx - 160 > camR) return;

  ctx.save();
  const stoneTopY = ty + th - 60;
  const stoneBottomY = 1400;
  const stoneH = stoneBottomY - stoneTopY;
  const pillarDmgRatio = pillar ? (pillar.intact ? (1 - pillar.hp / pillar.maxHp) : 0.85) : 0;

  drawWeatheredStoneMasonry(ctx, tx - 14, stoneTopY, tw + 28, stoneH, {
    courseHeight: 26,
    hasChamfer: true,
    hasCramps: true,
    damageRatio: pillarDmgRatio,
    seed: isLeft ? 17 : 83,
    mossTop: true
  });

  if (pillar && pillar.intact) {
    drawWeatheredTimberPost(ctx, tx, ty, tw, th, {
      bandInterval: 80,
      damageRatio: pillarDmgRatio,
      seed: isLeft ? 29 : 71
    });
  } else if (pillar) {
    ctx.save();
    ctx.fillStyle = '#291709';
    ctx.beginPath();
    ctx.moveTo(tx - 10, ty + th - 60);
    ctx.lineTo(tx - 10, ty + th - 95);
    ctx.lineTo(tx - 3, ty + th - 120);
    ctx.lineTo(tx + 5, ty + th - 90);
    ctx.lineTo(tx + 14, ty + th - 130);
    ctx.lineTo(tx + 22, ty + th - 85);
    ctx.lineTo(tx + tw + 10, ty + th - 105);
    ctx.lineTo(tx + tw + 10, ty + th - 60);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(8, 4, 2, 0.85)';
    ctx.beginPath();
    ctx.moveTo(tx - 8, ty + th - 80);
    ctx.lineTo(tx + 14, ty + th - 120);
    ctx.lineTo(tx + tw + 8, ty + th - 75);
    ctx.lineTo(tx + tw + 5, ty + th - 60);
    ctx.lineTo(tx - 5, ty + th - 60);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#0c0502';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();

    const dropY = pillar.fallDropY || 0;
    const isL = (sideKey === 'left');
    const shiftX = isL ? dropY * 0.4 : -dropY * 0.4;
    ctx.save();
    ctx.translate(tx + tw / 2 + shiftX, ty + th - 70 + dropY);
    ctx.rotate(pillar.tiltAngle);

    const logLen = th - 90;
    ctx.beginPath();
    ctx.moveTo(-tw / 2, -logLen);
    ctx.lineTo(-tw / 2 + 6, -logLen - 12);
    ctx.lineTo(0, -logLen - 4);
    ctx.lineTo(tw / 2 - 4, -logLen - 15);
    ctx.lineTo(tw / 2, -logLen);
    ctx.lineTo(tw / 2, 0);
    ctx.lineTo(tw / 2 - 6, 14);
    ctx.lineTo(0, 5);
    ctx.lineTo(-tw / 2 + 5, 18);
    ctx.lineTo(-tw / 2, 0);
    ctx.closePath();

    ctx.fillStyle = '#311d0e';
    ctx.fill();

    ctx.strokeStyle = '#0e0703';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.strokeStyle = '#090401';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-tw * 0.2, -logLen + 30);
    ctx.lineTo(-tw * 0.1, -logLen * 0.5);
    ctx.lineTo(tw * 0.2, -30);
    ctx.moveTo(tw * 0.25, -logLen + 60);
    ctx.lineTo(tw * 0.15, -logLen * 0.3);
    ctx.stroke();

    for (let my = -logLen + 70; my < -30; my += 110) {
      ctx.fillStyle = '#243547';
      ctx.fillRect(-tw / 2 - 4, my, tw + 8, 10);
      ctx.strokeStyle = '#0a111a';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-tw / 2 - 4, my, tw + 8, 10);

      ctx.fillStyle = '#9ec5d8';
      ctx.fillRect(-tw / 2 - 2, my + 2.5, 3, 5);
      ctx.fillRect(tw / 2 - 1, my + 2.5, 3, 5);
    }

    ctx.restore();
  }

  for (let i = 0; i < ARENA_3_TOWER_BLOCKS.length; i++) {
    const b = ARENA_3_TOWER_BLOCKS[i];
    if (b.side !== sideKey || b.tier !== 'lower') continue;
    if (b.vanished || b.isDead || b._removedFromPlatforms) continue;
    if (b.x + b.w + 30 < camL || b.x - 30 > camR) continue;
    if (!b.intact && (b.y > 1400 || b.y + b.h + 20 < camT || b.y - 20 > camB)) continue;

    ctx.save();
    if (!b.intact && b.landDecay > 0) {
      ctx.globalAlpha = Math.max(0, 1 - (b.landDecay / 45));
    }
    if (b.intact) {
      const dmgRatio = 1 - (b.hp / b.maxHp);
      drawWeatheredTimberDeck(ctx, b.x, b.y, b.w, b.h, {
        seed: i * 37 + (isLeft ? 5 : 75),
        damageRatio: dmgRatio,
        plankCount: 2,
        hasGouges: true,
        hasMetal: true,
        hasMoss: true,
        animTime
      });

      ctx.strokeStyle = '#2d1a0b';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      const corbelStartX = b.x + b.w * 0.5;
      ctx.moveTo(corbelStartX, b.y + b.h);
      ctx.lineTo(tx + tw * 0.5, b.y + b.h + 36);
      ctx.stroke();

      ctx.fillStyle = '#1f2d3c';
      ctx.fillRect(corbelStartX - 2.5, b.y + b.h - 1, 5, 5);
    } else {
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      drawSplinteredWoodRubble(ctx, cx, cy, b.w, b.h, b.angle, i * 37);
    }
    ctx.restore();
  }

  ctx.restore();
}

function renderIntactTowerToBuffer(targetCtx, isLeft) {
  const cx = isLeft ? 200 : 4200;
  const stemX = isLeft ? 185 : 4185;
  const deckX = isLeft ? 100 : 4100;
  const deckY = 400;
  const deckW = 200;

  targetCtx.save();
  targetCtx.translate(-(deckX - 30), -260);

  const teamCol = isLeft ? '#38bdf8' : '#fb923c';
  const teamName = isLeft ? 'FORTRESS ALPHA' : 'OUTPOST BRAVO';

  drawWeatheredTimberPost(targetCtx, stemX, 400, 30, 200, {
    bandInterval: 50,
    seed: isLeft ? 43 : 89
  });

  const ladderX = isLeft ? 150 : 4230;
  targetCtx.strokeStyle = '#241408';
  targetCtx.lineWidth = 4;
  targetCtx.beginPath();
  targetCtx.moveTo(ladderX, 420);
  targetCtx.lineTo(ladderX, 600);
  targetCtx.moveTo(ladderX + 16, 420);
  targetCtx.lineTo(ladderX + 16, 600);
  targetCtx.stroke();

  targetCtx.strokeStyle = 'rgba(158, 220, 236, 0.35)';
  targetCtx.lineWidth = 1.0;
  targetCtx.beginPath();
  targetCtx.moveTo(ladderX + 1, 420);
  targetCtx.lineTo(ladderX + 1, 600);
  targetCtx.stroke();

  for (let ly = 435; ly < 595; ly += 18) {
    targetCtx.strokeStyle = '#3f2612';
    targetCtx.lineWidth = 3;
    targetCtx.beginPath();
    targetCtx.moveTo(ladderX, ly);
    targetCtx.lineTo(ladderX + 16, ly);
    targetCtx.stroke();

    targetCtx.strokeStyle = 'rgba(166, 224, 240, 0.50)';
    targetCtx.lineWidth = 1.1;
    targetCtx.beginPath();
    targetCtx.moveTo(ladderX + 4, ly - 0.6);
    targetCtx.lineTo(ladderX + 12, ly - 0.6);
    targetCtx.stroke();

    targetCtx.fillStyle = '#091018';
    targetCtx.fillRect(ladderX + 1, ly - 1, 1.5, 1.5);
    targetCtx.fillRect(ladderX + 13.5, ly - 1, 1.5, 1.5);
  }

  const upperBlocks = isLeft
    ? (_cachedUpperTowerBlocksLeft || (_cachedUpperTowerBlocksLeft = ARENA_3_TOWER_BLOCKS.filter(b => b.side === 'left' && b.tier === 'upper')))
    : (_cachedUpperTowerBlocksRight || (_cachedUpperTowerBlocksRight = ARENA_3_TOWER_BLOCKS.filter(b => b.side === 'right' && b.tier === 'upper')));

  for (let i = 0; i < upperBlocks.length; i++) {
    const b = upperBlocks[i];
    drawWeatheredTimberDeck(targetCtx, b.x, b.y, b.w, b.h, {
      seed: i * 43 + (isLeft ? 7 : 63),
      damageRatio: 0,
      plankCount: 2,
      hasGouges: true,
      hasMetal: true,
      hasMoss: true,
      animTime: 0
    });
    drawWeatheredBalustrade(targetCtx, b.x + 2, b.y - 30, b.w - 4, 30, {
      seed: i * 19,
      slitW: 18,
      slitH: 12
    });
  }

  drawTowerRoofStructure(targetCtx, deckX, deckY, deckW, teamCol, teamName, cx, isLeft, 0);

  targetCtx.restore();
}

function drawTowerRoofStructure(targetCtx, deckX, deckY, deckW, teamCol, teamName, cx, isLeft, animT = 0) {
  targetCtx.strokeStyle = '#241408';
  targetCtx.lineWidth = 5;
  targetCtx.beginPath();
  targetCtx.moveTo(deckX + 14, deckY - 32);
  targetCtx.lineTo(deckX + 14, deckY - 75);
  targetCtx.moveTo(deckX + deckW - 14, deckY - 32);
  targetCtx.lineTo(deckX + deckW - 14, deckY - 75);
  targetCtx.stroke();

  targetCtx.fillStyle = '#1f2d3c';
  targetCtx.fillRect(deckX + 11, deckY - 50, 6, 7);
  targetCtx.fillRect(deckX + deckW - 17, deckY - 50, 6, 7);

  // Daszek kamuflazowy z chlodnym rim-lightem ksiezycowym
  targetCtx.fillStyle = '#16301b';
  targetCtx.beginPath();
  targetCtx.moveTo(deckX - 8, deckY - 70);
  targetCtx.lineTo(deckX + deckW * 0.5, deckY - 86);
  targetCtx.lineTo(deckX + deckW + 8, deckY - 70);
  targetCtx.lineTo(deckX + deckW + 2, deckY - 75);
  targetCtx.lineTo(deckX + deckW * 0.5, deckY - 78);
  targetCtx.lineTo(deckX - 2, deckY - 75);
  targetCtx.closePath();
  targetCtx.fill();

  targetCtx.strokeStyle = 'rgba(154, 224, 236, 0.42)';
  targetCtx.lineWidth = 1.4;
  targetCtx.beginPath();
  targetCtx.moveTo(deckX - 7, deckY - 71);
  targetCtx.lineTo(deckX + deckW * 0.5, deckY - 85);
  targetCtx.lineTo(deckX + deckW + 7, deckY - 71);
  targetCtx.stroke();

  targetCtx.fillStyle = '#244b2b';
  for (let cxX = deckX; cxX < deckX + deckW; cxX += 16) {
    const tLen = animT > 0 ? (4 + Math.sin(cxX * 0.3 + animT * 2.0) * 2.5) : 5;
    targetCtx.fillRect(cxX, deckY - 70, 8, tLen);
  }
  targetCtx.strokeStyle = '#0c1b0e';
  targetCtx.lineWidth = 1.6;
  targetCtx.stroke();

  const antX = isLeft ? (deckX + 18) : (deckX + deckW - 18);
  targetCtx.strokeStyle = '#5a7488';
  targetCtx.lineWidth = 2.5;
  targetCtx.beginPath();
  targetCtx.moveTo(antX, deckY - 75);
  targetCtx.lineTo(antX, deckY - 120);
  targetCtx.stroke();

  targetCtx.strokeStyle = '#9ec5d8';
  targetCtx.lineWidth = 1.5;
  targetCtx.beginPath();
  targetCtx.moveTo(antX - 8, deckY - 110);
  targetCtx.lineTo(antX + 8, deckY - 110);
  targetCtx.moveTo(antX - 5, deckY - 100);
  targetCtx.lineTo(antX + 5, deckY - 100);
  targetCtx.stroke();

  const signW = 120;
  const signH = 18;
  const signX = cx - signW / 2;
  const signY = deckY - 26;

  targetCtx.fillStyle = 'rgba(9, 17, 26, 0.88)';
  targetCtx.fillRect(signX, signY, signW, signH);
  targetCtx.strokeStyle = teamCol;
  targetCtx.lineWidth = 1.4;
  targetCtx.strokeRect(signX, signY, signW, signH);

  targetCtx.font = '900 9.5px monospace';
  targetCtx.fillStyle = teamCol;
  targetCtx.textAlign = 'center';
  targetCtx.fillText(teamName, cx, signY + 12);
}

export function drawWatchtowerSniperNest(ctx, isLeft, camL, camR, camT, camB) {
  const sideKey = isLeft ? 'left' : 'right';
  const pillar = ARENA_3_TOWER_PILLARS[sideKey];
  const cx = isLeft ? 200 : 4200;
  const stemX = isLeft ? 185 : 4185;
  const deckX = isLeft ? 100 : 4100;
  const deckY = 400;
  const deckW = 200;

  if (cx + 250 < camL || cx - 250 > camR) return;

  const upperBlocks = isLeft
    ? (_cachedUpperTowerBlocksLeft || (_cachedUpperTowerBlocksLeft = ARENA_3_TOWER_BLOCKS.filter(b => b.side === 'left' && b.tier === 'upper')))
    : (_cachedUpperTowerBlocksRight || (_cachedUpperTowerBlocksRight = ARENA_3_TOWER_BLOCKS.filter(b => b.side === 'right' && b.tier === 'upper')));

  let allSideIntact = true;
  for (let i = 0; i < ARENA_3_TOWER_BLOCKS.length; i++) {
    const b = ARENA_3_TOWER_BLOCKS[i];
    if (b.side === sideKey && (!b.intact || b.hp < b.maxHp)) {
      allSideIntact = false;
      break;
    }
  }
  const isIntact = pillar && pillar.intact && (pillar.hp >= pillar.maxHp) && allSideIntact;
  if (!isIntact) {
    if (isLeft) _cachedLeftTowerCanvas = null;
    else _cachedRightTowerCanvas = null;
  }
  if (isIntact && typeof document !== 'undefined') {
    let towerCanvas = isLeft ? _cachedLeftTowerCanvas : _cachedRightTowerCanvas;
    if (!towerCanvas) {
      towerCanvas = document.createElement('canvas');
      towerCanvas.width = 260;
      towerCanvas.height = 360;
      const tCtx = towerCanvas.getContext('2d');
      if (tCtx) renderIntactTowerToBuffer(tCtx, isLeft);
      if (isLeft) _cachedLeftTowerCanvas = towerCanvas;
      else _cachedRightTowerCanvas = towerCanvas;
    }
    if (towerCanvas) {
      ctx.drawImage(towerCanvas, deckX - 30, 260);
      const antX = isLeft ? (deckX + 18) : (deckX + deckW - 18);
      drawTowerBeaconLight(ctx, antX, deckY - 121);
      return;
    }
  }

  ctx.save();
  const teamCol = isLeft ? '#38bdf8' : '#fb923c';
  const teamName = isLeft ? 'FORTRESS ALPHA' : 'OUTPOST BRAVO';

  if (pillar && pillar.intact) {
    drawWeatheredTimberPost(ctx, stemX, 400, 30, 200, {
      bandInterval: 50,
      damageRatio: 1 - (pillar.hp / pillar.maxHp),
      seed: isLeft ? 43 : 89
    });

    const ladderX = isLeft ? 150 : 4230;
    ctx.strokeStyle = '#241408';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ladderX, 420);
    ctx.lineTo(ladderX, 600);
    ctx.moveTo(ladderX + 16, 420);
    ctx.lineTo(ladderX + 16, 600);
    ctx.stroke();

    for (let ly = 435; ly < 595; ly += 18) {
      ctx.strokeStyle = '#3f2612';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(ladderX, ly);
      ctx.lineTo(ladderX + 16, ly);
      ctx.stroke();
    }
  }

  for (let i = 0; i < upperBlocks.length; i++) {
    const b = upperBlocks[i];
    if (b.vanished || b.isDead || b._removedFromPlatforms) continue;
    if (b.x + b.w + 30 < camL || b.x - 30 > camR) continue;
    if (!b.intact && (b.y > 1400 || b.y + b.h + 20 < camT || b.y - 20 > camB)) continue;

    ctx.save();
    if (!b.intact && b.landDecay > 0) {
      ctx.globalAlpha = Math.max(0, 1 - (b.landDecay / 45));
    }
    if (b.intact) {
      const dmgRatio = 1 - (b.hp / b.maxHp);
      drawWeatheredTimberDeck(ctx, b.x, b.y, b.w, b.h, {
        seed: i * 43 + (isLeft ? 7 : 63),
        damageRatio: dmgRatio,
        plankCount: 2,
        hasGouges: true,
        hasMetal: true,
        hasMoss: true,
        animTime
      });

      drawWeatheredBalustrade(ctx, b.x + 2, b.y - 30, b.w - 4, 30, {
        seed: i * 19,
        slitW: 18,
        slitH: 12
      });
    } else {
      const cxBlock = b.x + b.w / 2;
      const cyBlock = b.y + b.h / 2;
      drawSplinteredWoodRubble(ctx, cxBlock, cyBlock, b.w, b.h, b.angle, i * 43);
    }
    ctx.restore();
  }

  let hasIntactUpper = false;
  for (let i = 0; i < upperBlocks.length; i++) {
    if (upperBlocks[i].intact) {
      hasIntactUpper = true;
      break;
    }
  }
  const roof = ARENA_3_TOWER_ROOFS ? ARENA_3_TOWER_ROOFS[sideKey] : null;

  if (pillar && pillar.intact && hasIntactUpper && (!roof || roof.intact)) {
    drawTowerRoofStructure(ctx, deckX, deckY, deckW, teamCol, teamName, cx, isLeft, animTime);
    const antX = isLeft ? (deckX + 18) : (deckX + deckW - 18);
    drawTowerBeaconLight(ctx, antX, deckY - 121);
  } else if (roof && !roof.intact && !roof.vanished) {
    ctx.save();
    if (roof.landDecay > 0) {
      ctx.globalAlpha = Math.max(0, 1 - (roof.landDecay / 45));
    }
    const rcx = roof.x + roof.w * 0.5;
    const rcy = roof.y + roof.h * 0.5;
    ctx.translate(rcx, rcy);
    ctx.rotate(roof.angle);
    drawTowerRoofStructure(ctx, -roof.w * 0.5, 30, roof.w, teamCol, teamName, 0, isLeft, animTime);
    ctx.restore();
  }

  ctx.restore();
}

export function drawSniperSlabs(ctx, camL, camR, camT, camB) {
  for (let i = 0; i < ARENA_3_SNIPER_SLABS.length; i++) {
    const slab = ARENA_3_SNIPER_SLABS[i];
    if (slab.vanished || slab.isDead || slab._removedFromPlatforms) continue;
    if (slab.x + slab.w + 50 < camL || slab.x - 50 > camR) continue;
    if (!slab.intact && (slab.y > 1400 || slab.y + slab.h + 20 < camT || slab.y - 20 > camB)) continue;

    ctx.save();
    if (!slab.intact && slab.landDecay > 0) {
      ctx.globalAlpha = Math.max(0, 1 - (slab.landDecay / 45));
    }
    if (slab.intact) {
      const px = slab.x;
      const py = slab.y;
      const pw = slab.w;
      const ph = slab.h;
      const dmgRatio = 1 - (slab.hp / slab.maxHp);

      drawWeatheredStoneMasonry(ctx, px, py, pw, ph, {
        courseHeight: Math.min(22, ph),
        hasChamfer: true,
        hasCramps: true,
        damageRatio: dmgRatio,
        seed: i * 53,
        mossTop: true
      });

      // Glebszy cien 2.5D pod plyta i stalowe klamry boczne z rdza
      ctx.fillStyle = 'rgba(4, 9, 12, 0.36)';
      ctx.fillRect(px + 6, py + ph - 7, pw - 12, 6);

      ctx.fillStyle = '#1f2d3c';
      ctx.fillRect(px + 4, py + 6, 6, 8);
      ctx.fillRect(px + pw - 10, py + 6, 6, 8);
      ctx.fillStyle = '#9ec5d8';
      ctx.fillRect(px + 5.5, py + 7.5, 2, 2);
      ctx.fillRect(px + pw - 8.5, py + 7.5, 2, 2);
      ctx.fillStyle = 'rgba(154, 62, 16, 0.55)';
      ctx.fillRect(px + 6, py + 14, 2, 7);
      ctx.fillRect(px + pw - 8, py + 14, 2, 7);
    } else {
      drawSplinteredRockSlab(ctx, slab);
    }
    ctx.restore();
  }
}
