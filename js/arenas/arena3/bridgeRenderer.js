// =============================================================================
// ARENAS/ARENA3/BRIDGERENDERER.JS - Pylony 2.5D, lampy sygnalizacyjne i most
// =============================================================================

import {
  animTime,
  ARENA_3_BRIDGE_BLOCKS,
  ARENA_3_BRIDGE_ROPES,
  ARENA_3_PYLONS
} from './state.js';

import {
  drawWeatheredTimberDeck,
  drawWeatheredTimberPost,
  drawWeatheredStoneMasonry
} from './weatheredAssets.js';

import {
  drawSplinteredWoodRubble,
  waterFoamEllipses
} from './rubbleRenderer.js';

import { getArena3BackdropSprites } from './backdrop.js';

let _cachedPylonLeftCanvas = null;
let _cachedPylonRightCanvas = null;

export function resetPylonsRenderCache() {
  _cachedPylonLeftCanvas = null;
  _cachedPylonRightCanvas = null;
}

function drawPylonSignalLamp(ctx, px, pylonTopY, pylonKey) {
  const lampY = pylonTopY - 22;
  // Stalowy klosz lampy sygnalizacyjnej na koronie pylonu
  ctx.fillStyle = '#1b2836';
  ctx.fillRect(px - 6, pylonTopY - 18, 12, 5);
  ctx.fillStyle = '#2f4357';
  ctx.fillRect(px - 4, lampY - 2, 8, 6);
  ctx.strokeStyle = '#091018';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(px - 4, lampY - 2, 8, 6);

  const phase = pylonKey === 'left' ? 0.0 : Math.PI * 0.85;
  const pulse = 0.40 + 0.60 * (0.5 + 0.5 * Math.sin(animTime * 2.8 + phase));
  const sprites = getArena3BackdropSprites();
  if (sprites.amberGlowSprite) {
    const sz = 24 + pulse * 10;
    ctx.save();
    ctx.globalAlpha = 0.55 + pulse * 0.40;
    ctx.drawImage(sprites.amberGlowSprite, px - sz * 0.5, lampY - sz * 0.5, sz, sz);
    ctx.restore();
  }
  ctx.fillStyle = pulse > 0.65 ? '#ffd68a' : '#ff8a00';
  ctx.beginPath();
  ctx.arc(px, lampY, 2.4, 0, Math.PI * 2);
  ctx.fill();
}

function renderIntactPylonToBuffer(targetCtx, pylonKey, pylonTopY) {
  const p = ARENA_3_PYLONS[pylonKey];
  if (!p) return;
  const px = p.x;
  const caissonTopY = 1100;
  const caissonBottomY = 1395;
  const caissonW = 64;
  const caissonLeft = px - caissonW / 2;

  targetCtx.save();
  targetCtx.translate(-(px - 44), -820);

  drawWeatheredStoneMasonry(targetCtx, caissonLeft, caissonTopY, caissonW, caissonBottomY - caissonTopY, {
    courseHeight: 30,
    waterLineY: 1300,
    hasChamfer: true,
    hasCramps: true,
    seed: (pylonKey === 'left' ? 31 : 67),
    mossTop: true
  });

  // Stalowe opaski kotwiace keson z ksiezycowym blyskiem i zaciekami rdzy
  const bandsY = [1130, 1210, 1290, 1345];
  for (let i = 0; i < bandsY.length; i++) {
    const by = bandsY[i];
    const bh = i >= 2 ? 12 : 10;
    targetCtx.fillStyle = '#1b2836';
    targetCtx.fillRect(caissonLeft - 2, by, caissonW + 4, bh);
    targetCtx.fillStyle = 'rgba(164, 222, 238, 0.25)';
    targetCtx.fillRect(caissonLeft - 1, by + 1, caissonW + 2, 1.8);
    targetCtx.strokeStyle = '#091018';
    targetCtx.lineWidth = 1.4;
    targetCtx.strokeRect(caissonLeft - 2, by, caissonW + 4, bh);

    targetCtx.fillStyle = '#9ec5d8';
    targetCtx.fillRect(caissonLeft + 1, by + 3, 3, 4);
    targetCtx.fillRect(caissonLeft + caissonW - 4, by + 3, 3, 4);
    targetCtx.fillStyle = 'rgba(154, 62, 16, 0.52)';
    targetCtx.fillRect(caissonLeft + 1, by + bh, 3, 7);
    targetCtx.fillRect(caissonLeft + caissonW - 4, by + bh, 3, 7);
  }

  drawWeatheredTimberPost(targetCtx, px - 24, pylonTopY, 18, caissonTopY - pylonTopY, {
    bandInterval: 75,
    damageRatio: 0,
    seed: (pylonKey === 'left' ? 13 : 47)
  });
  drawWeatheredTimberPost(targetCtx, px + 6, pylonTopY, 18, caissonTopY - pylonTopY, {
    bandInterval: 75,
    damageRatio: 0,
    seed: (pylonKey === 'left' ? 27 : 59)
  });

  for (let crossY = pylonTopY + 40; crossY < caissonTopY - 20; crossY += 75) {
    targetCtx.strokeStyle = '#2d1a0b';
    targetCtx.lineWidth = 6.5;
    targetCtx.beginPath();
    targetCtx.moveTo(px - 20, crossY);
    targetCtx.lineTo(px + 20, crossY + 60);
    targetCtx.moveTo(px + 20, crossY);
    targetCtx.lineTo(px - 20, crossY + 60);
    targetCtx.stroke();

    targetCtx.strokeStyle = 'rgba(158, 220, 236, 0.32)';
    targetCtx.lineWidth = 1.1;
    targetCtx.beginPath();
    targetCtx.moveTo(px - 19, crossY - 1);
    targetCtx.lineTo(px + 19, crossY + 59);
    targetCtx.stroke();

    targetCtx.fillStyle = '#1f2d3c';
    targetCtx.fillRect(px - 26, crossY - 4, 52, 9);
    targetCtx.fillStyle = 'rgba(164, 222, 238, 0.24)';
    targetCtx.fillRect(px - 25, crossY - 3, 50, 1.5);
    targetCtx.strokeStyle = '#091018';
    targetCtx.lineWidth = 1.2;
    targetCtx.strokeRect(px - 26, crossY - 4, 52, 9);

    targetCtx.fillStyle = '#9ec5d8';
    targetCtx.fillRect(px - 24, crossY - 2, 3, 4);
    targetCtx.fillRect(px + 21, crossY - 2, 3, 4);
    targetCtx.fillRect(px - 2, crossY - 2, 4, 4);
  }

  // Stalowa glowica siodla lin nosnych
  targetCtx.fillStyle = '#1b2734';
  targetCtx.fillRect(px - 32, pylonTopY - 14, 64, 16);
  targetCtx.strokeStyle = '#091018';
  targetCtx.lineWidth = 2;
  targetCtx.strokeRect(px - 32, pylonTopY - 14, 64, 16);

  targetCtx.strokeStyle = 'rgba(176, 234, 248, 0.58)';
  targetCtx.lineWidth = 1.4;
  targetCtx.beginPath();
  targetCtx.moveTo(px - 31, pylonTopY - 13);
  targetCtx.lineTo(px + 31, pylonTopY - 13);
  targetCtx.stroke();

  targetCtx.fillStyle = '#3b4f64';
  targetCtx.beginPath();
  targetCtx.arc(px - 11, pylonTopY - 6, 7, 0, Math.PI * 2);
  targetCtx.arc(px + 11, pylonTopY - 6, 7, 0, Math.PI * 2);
  targetCtx.fill();
  targetCtx.strokeStyle = '#0a111a';
  targetCtx.lineWidth = 1.5;
  targetCtx.stroke();

  targetCtx.fillStyle = '#091018';
  targetCtx.beginPath();
  targetCtx.arc(px - 11, pylonTopY - 6, 3, 0, Math.PI * 2);
  targetCtx.arc(px + 11, pylonTopY - 6, 3, 0, Math.PI * 2);
  targetCtx.fill();

  targetCtx.restore();
}

export function drawBridgePylon(ctx, pylonKey, camL, camR, pylonTopY) {
  const p = ARENA_3_PYLONS[pylonKey];
  if (!p) return;
  const px = p.x;
  if (px + 95 < camL || px - 95 > camR) return;

  if (p.intact && p.hp === p.maxHp && typeof document !== 'undefined') {
    let pylonCanvas = (pylonKey === 'left') ? _cachedPylonLeftCanvas : _cachedPylonRightCanvas;
    if (!pylonCanvas) {
      pylonCanvas = document.createElement('canvas');
      pylonCanvas.width = 88;
      pylonCanvas.height = 585;
      const pCtx = pylonCanvas.getContext('2d');
      if (pCtx) {
        renderIntactPylonToBuffer(pCtx, pylonKey, pylonTopY);
      }
      if (pylonKey === 'left') _cachedPylonLeftCanvas = pylonCanvas;
      else _cachedPylonRightCanvas = pylonCanvas;
    }
    if (pylonCanvas) {
      ctx.drawImage(pylonCanvas, px - 44, 820);
      drawPylonSignalLamp(ctx, px, pylonTopY, pylonKey);
      return;
    }
  }

  ctx.save();
  const caissonTopY = 1100;
  const caissonBottomY = 1395;
  const caissonW = 64;
  const caissonLeft = px - caissonW / 2;
  const dmgRatio = p.intact ? (1 - (p.hp / p.maxHp)) : 0.85;

  drawWeatheredStoneMasonry(ctx, caissonLeft, caissonTopY, caissonW, caissonBottomY - caissonTopY, {
    courseHeight: 30,
    waterLineY: 1300,
    hasChamfer: true,
    hasCramps: true,
    damageRatio: dmgRatio,
    seed: (pylonKey === 'left' ? 31 : 67),
    mossTop: true
  });

  ctx.fillStyle = '#1b2836';
  ctx.fillRect(caissonLeft - 2, 1130, caissonW + 4, 10);
  ctx.fillRect(caissonLeft - 2, 1210, caissonW + 4, 10);
  ctx.fillRect(caissonLeft - 2, 1290, caissonW + 4, 12);
  ctx.fillRect(caissonLeft - 2, 1345, caissonW + 4, 12);

  ctx.strokeStyle = '#091018';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(caissonLeft - 2, 1130, caissonW + 4, 10);
  ctx.strokeRect(caissonLeft - 2, 1210, caissonW + 4, 10);

  ctx.fillStyle = '#9ec5d8';
  ctx.fillRect(caissonLeft + 1, 1133, 3, 4);
  ctx.fillRect(caissonLeft + caissonW - 4, 1133, 3, 4);
  ctx.fillRect(caissonLeft + 1, 1213, 3, 4);
  ctx.fillRect(caissonLeft + caissonW - 4, 1213, 3, 4);

  if (p.intact) {
    drawWeatheredTimberPost(ctx, px - 24, pylonTopY, 18, caissonTopY - pylonTopY, {
      bandInterval: 75,
      damageRatio: dmgRatio,
      seed: (pylonKey === 'left' ? 13 : 47)
    });
    drawWeatheredTimberPost(ctx, px + 6, pylonTopY, 18, caissonTopY - pylonTopY, {
      bandInterval: 75,
      damageRatio: dmgRatio,
      seed: (pylonKey === 'left' ? 27 : 59)
    });

    for (let crossY = pylonTopY + 40; crossY < caissonTopY - 20; crossY += 75) {
      ctx.strokeStyle = '#2d1a0b';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(px - 20, crossY);
      ctx.lineTo(px + 20, crossY + 60);
      ctx.moveTo(px + 20, crossY);
      ctx.lineTo(px - 20, crossY + 60);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(158, 220, 236, 0.32)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(px - 19, crossY - 1);
      ctx.lineTo(px + 19, crossY + 59);
      ctx.stroke();

      ctx.fillStyle = '#1f2d3c';
      ctx.fillRect(px - 26, crossY - 4, 52, 9);
      ctx.strokeStyle = '#091018';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(px - 26, crossY - 4, 52, 9);

      ctx.fillStyle = '#9ec5d8';
      ctx.fillRect(px - 24, crossY - 2, 3, 4);
      ctx.fillRect(px + 21, crossY - 2, 3, 4);
      ctx.fillRect(px - 2, crossY - 2, 4, 4);
    }

    if (p.hp < p.maxHp) {
      ctx.strokeStyle = 'rgba(186, 152, 102, 0.58)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(px - 14, 950);
      ctx.lineTo(px - 7, 990);
      ctx.lineTo(px - 13, 1040);
      ctx.stroke();

      ctx.strokeStyle = '#080402';
      ctx.lineWidth = 2.6 + dmgRatio * 1.4;
      ctx.beginPath();
      ctx.moveTo(px - 15, 950);
      ctx.lineTo(px - 8, 990);
      ctx.lineTo(px - 14, 1040);
      if (dmgRatio > 0.35) {
        ctx.moveTo(px + 12, 920);
        ctx.lineTo(px + 18, 970);
        ctx.lineTo(px + 10, 1020);
      }
      if (dmgRatio > 0.65) {
        ctx.moveTo(px - 22, 1060);
        ctx.lineTo(px + 18, 1082);
      }
      ctx.stroke();
    }

    ctx.fillStyle = '#1b2734';
    ctx.fillRect(px - 32, pylonTopY - 14, 64, 16);
    ctx.strokeStyle = '#091018';
    ctx.lineWidth = 2;
    ctx.strokeRect(px - 32, pylonTopY - 14, 64, 16);

    ctx.strokeStyle = 'rgba(176, 234, 248, 0.58)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(px - 31, pylonTopY - 13);
    ctx.lineTo(px + 31, pylonTopY - 13);
    ctx.stroke();

    ctx.fillStyle = '#3b4f64';
    ctx.beginPath();
    ctx.arc(px - 11, pylonTopY - 6, 7, 0, Math.PI * 2);
    ctx.arc(px + 11, pylonTopY - 6, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0a111a';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#091018';
    ctx.beginPath();
    ctx.arc(px - 11, pylonTopY - 6, 3, 0, Math.PI * 2);
    ctx.arc(px + 11, pylonTopY - 6, 3, 0, Math.PI * 2);
    ctx.fill();

    drawPylonSignalLamp(ctx, px, pylonTopY, pylonKey);
  } else {
    ctx.save();
    ctx.fillStyle = '#301b0c';
    ctx.beginPath();
    ctx.moveTo(px - 26, caissonTopY);
    ctx.lineTo(px - 26, caissonTopY - 32);
    ctx.lineTo(px - 20, caissonTopY - 55);
    ctx.lineTo(px - 14, caissonTopY - 22);
    ctx.lineTo(px - 8, caissonTopY - 45);
    ctx.lineTo(px - 4, caissonTopY - 18);
    ctx.lineTo(px - 4, caissonTopY);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(px + 4, caissonTopY);
    ctx.lineTo(px + 4, caissonTopY - 20);
    ctx.lineTo(px + 10, caissonTopY - 50);
    ctx.lineTo(px + 16, caissonTopY - 26);
    ctx.lineTo(px + 22, caissonTopY - 60);
    ctx.lineTo(px + 26, caissonTopY - 35);
    ctx.lineTo(px + 26, caissonTopY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(8, 4, 2, 0.85)';
    ctx.fillRect(px - 26, caissonTopY - 14, 22, 14);
    ctx.fillRect(px + 4, caissonTopY - 14, 22, 14);

    ctx.strokeStyle = '#0d0602';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();

    const dropY = p.fallDropY || 0;
    const isL = (pylonKey === 'left');
    const pivotX = px + (isL ? dropY * 0.35 : -dropY * 0.35);
    const pivotY = caissonTopY - 25 + dropY;

    ctx.save();
    ctx.translate(pivotX, pivotY);
    ctx.rotate(p.tiltAngle);

    const towerLen = caissonTopY - pylonTopY;
    ctx.fillStyle = '#311d0e';

    ctx.beginPath();
    ctx.moveTo(-24, -towerLen);
    ctx.lineTo(-6, -towerLen);
    ctx.lineTo(-6, -25);
    ctx.lineTo(-12, -10);
    ctx.lineTo(-18, -35);
    ctx.lineTo(-24, -18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0e0703';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(6, -towerLen);
    ctx.lineTo(24, -towerLen);
    ctx.lineTo(24, -20);
    ctx.lineTo(18, -38);
    ctx.lineTo(12, -12);
    ctx.lineTo(6, -28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#361f0e';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-20, -towerLen + 50);
    ctx.lineTo(10, -towerLen + 100);
    ctx.lineTo(18, -towerLen + 130);
    ctx.stroke();

    ctx.fillStyle = '#1b2734';
    ctx.fillRect(-32, -towerLen - 14, 64, 16);
    ctx.strokeStyle = '#091018';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(-32, -towerLen - 14, 64, 16);

    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-20, -towerLen - 14);
    ctx.quadraticCurveTo(-35, -towerLen + 20, -45, -towerLen + 55);
    ctx.moveTo(20, -towerLen - 14);
    ctx.quadraticCurveTo(35, -towerLen + 20, 48, -towerLen + 60);
    ctx.stroke();
    ctx.restore();

    if (p.collapsed || pivotY >= 1260) {
      const waterImpactX = px + (isL ? 170 : -170);
      ctx.save();
      ctx.strokeStyle = 'rgba(182, 238, 250, 0.72)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(waterImpactX, 1306, 70, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(waterImpactX + (isL ? -40 : 40), 1308, 45, 4.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore();
}

export function drawAnchorCables(ctx, anchorLeftX, anchorRightX, pylonLeftX, pylonRightX, pylonTopY) {
  let leftRope = null;
  let rightRope = null;
  if (typeof ARENA_3_BRIDGE_ROPES !== 'undefined' && Array.isArray(ARENA_3_BRIDGE_ROPES)) {
    for (let i = 0; i < ARENA_3_BRIDGE_ROPES.length; i++) {
      const r = ARENA_3_BRIDGE_ROPES[i];
      if (r.side === 'left') leftRope = r;
      else if (r.side === 'right') rightRope = r;
    }
  }

  const isLeftIntact = ARENA_3_PYLONS.left.intact && (!leftRope || (leftRope.intact && !leftRope.broken));
  const isRightIntact = ARENA_3_PYLONS.right.intact && (!rightRope || (rightRope.intact && !rightRope.broken));

  if (!isLeftIntact && !isRightIntact) {
    return;
  }

  ctx.save();
  const anchorCableY = 1154;

  // Ciezka stalowo-konopna lina odciagowa z ksiezycowym grzbietem
  ctx.strokeStyle = '#182430';
  ctx.lineWidth = 6.2;
  ctx.beginPath();
  if (isLeftIntact) {
    ctx.moveTo(pylonLeftX, pylonTopY - 6);
    ctx.lineTo(anchorLeftX, anchorCableY);
  }
  if (isRightIntact) {
    ctx.moveTo(pylonRightX, pylonTopY - 6);
    ctx.lineTo(anchorRightX, anchorCableY);
  }
  ctx.stroke();

  ctx.strokeStyle = '#36485a';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  if (isLeftIntact) {
    ctx.moveTo(pylonLeftX, pylonTopY - 6);
    ctx.lineTo(anchorLeftX, anchorCableY);
  }
  if (isRightIntact) {
    ctx.moveTo(pylonRightX, pylonTopY - 6);
    ctx.lineTo(anchorRightX, anchorCableY);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(176, 232, 246, 0.44)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  if (isLeftIntact) {
    ctx.moveTo(pylonLeftX - 1, pylonTopY - 7.5);
    ctx.lineTo(anchorLeftX - 1, anchorCableY - 1.5);
  }
  if (isRightIntact) {
    ctx.moveTo(pylonRightX + 1, pylonTopY - 7.5);
    ctx.lineTo(anchorRightX + 1, anchorCableY - 1.5);
  }
  ctx.stroke();
  ctx.restore();
}

function addRectPath(ctx, x, y, w, h) {
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
}

export function drawBridgeMainCables(ctx, camL, camR, pylonLeftX, pylonRightX, pylonTopY) {
  const bridgeX1 = 1750;
  const bridgeX2 = 2650;
  if (bridgeX2 + 80 < camL || bridgeX1 - 80 > camR) return;

  ctx.save();

  const totalBlocks = ARENA_3_BRIDGE_BLOCKS.length;
  let intactBlockCount = 0;
  for (let i = 0; i < totalBlocks; i++) {
    if (ARENA_3_BRIDGE_BLOCKS[i].intact) intactBlockCount++;
  }
  const destroyedRatio = 1 - (intactBlockCount / (totalBlocks || 1));
  const leftPylonIntact = !!ARENA_3_PYLONS.left.intact;
  const rightPylonIntact = !!ARENA_3_PYLONS.right.intact;

  if (!leftPylonIntact && !rightPylonIntact) {
    ctx.restore();
    return;
  }

  if (leftPylonIntact && !rightPylonIntact) {
    ctx.strokeStyle = '#1c2a38';
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(pylonLeftX, pylonTopY - 6);
    ctx.quadraticCurveTo(pylonLeftX + 25, 1150, pylonLeftX + 50, 1310);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(154, 212, 228, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pylonLeftX - 1, pylonTopY - 7);
    ctx.quadraticCurveTo(pylonLeftX + 24, 1149, pylonLeftX + 49, 1310);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (!leftPylonIntact && rightPylonIntact) {
    ctx.strokeStyle = '#1c2a38';
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(pylonRightX, pylonTopY - 6);
    ctx.quadraticCurveTo(pylonRightX - 25, 1150, pylonRightX - 50, 1310);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(154, 212, 228, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pylonRightX + 1, pylonTopY - 7);
    ctx.quadraticCurveTo(pylonRightX - 24, 1149, pylonRightX - 49, 1310);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (destroyedRatio >= 0.60) {
    ctx.strokeStyle = '#1c2a38';
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(pylonLeftX, pylonTopY - 6);
    ctx.quadraticCurveTo(pylonLeftX + 45, 1120, pylonLeftX + 85, 1310);
    ctx.moveTo(pylonRightX, pylonTopY - 6);
    ctx.quadraticCurveTo(pylonRightX - 45, 1120, pylonRightX - 85, 1310);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const leftAnchorX = pylonLeftX;
  const leftAnchorY = pylonTopY - 6;
  const rightAnchorX = pylonRightX;
  const rightAnchorY = pylonTopY - 6;
  const midSagY = 970;

  // Glowna stalowa lina nosna mostu
  ctx.strokeStyle = '#111b25';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(leftAnchorX, leftAnchorY);
  ctx.quadraticCurveTo(2200, midSagY, rightAnchorX, rightAnchorY);
  ctx.stroke();

  ctx.strokeStyle = '#33485c';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(leftAnchorX, leftAnchorY);
  ctx.quadraticCurveTo(2200, midSagY, rightAnchorX, rightAnchorY);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(176, 232, 246, 0.50)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(leftAnchorX, leftAnchorY - 1.5);
  ctx.quadraticCurveTo(2200, midSagY - 1.5, rightAnchorX, rightAnchorY - 1.5);
  ctx.stroke();

  // Porecz linowa wzdluz pomostu
  ctx.strokeStyle = '#382210';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
    const b = ARENA_3_BRIDGE_BLOCKS[i];
    if (b.intact) {
      const nextB = ARENA_3_BRIDGE_BLOCKS[i + 1];
      const bY = b.y + (b.sag || 0) - 35;
      if (nextB && nextB.intact) {
        const nextBY = nextB.y + (nextB.sag || 0) - 35;
        ctx.moveTo(b.x, bY);
        ctx.lineTo(nextB.x + nextB.w, nextBY);
      } else {
        ctx.moveTo(b.x, bY);
        ctx.lineTo(b.x + b.w + 4, bY + 5);
      }
    }
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(166, 224, 238, 0.34)';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
    const b = ARENA_3_BRIDGE_BLOCKS[i];
    if (b.intact) {
      const nextB = ARENA_3_BRIDGE_BLOCKS[i + 1];
      const bY = b.y + (b.sag || 0) - 36;
      if (nextB && nextB.intact) {
        const nextBY = nextB.y + (nextB.sag || 0) - 36;
        ctx.moveTo(b.x, bY);
        ctx.lineTo(nextB.x + nextB.w, nextBY);
      }
    }
  }
  ctx.stroke();

  // Pionowe wieszaki stalowe z obejmami i szeklami
  ctx.strokeStyle = '#2c3f52';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
    const b = ARENA_3_BRIDGE_BLOCKS[i];
    if (b.intact && b.cableAttached) {
      const hx = b.origX + b.w / 2;
      const u = (hx - pylonLeftX) / (pylonRightX - pylonLeftX);
      const cableY = (1 - u) * (1 - u) * leftAnchorY + 2 * (1 - u) * u * midSagY + u * u * rightAnchorY;
      const currentY = b.y + (b.sag || 0);
      ctx.moveTo(hx, cableY);
      ctx.lineTo(hx, currentY);
    }
  }
  ctx.stroke();

  // Stalowe klamry na glownej linie oraz szekle przy pomoscie (zgrupowane w 2 fill!)
  ctx.fillStyle = '#1f2d3c';
  ctx.beginPath();
  for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
    const b = ARENA_3_BRIDGE_BLOCKS[i];
    if (b.intact && b.cableAttached) {
      const hx = b.origX + b.w / 2;
      const u = (hx - pylonLeftX) / (pylonRightX - pylonLeftX);
      const cableY = (1 - u) * (1 - u) * leftAnchorY + 2 * (1 - u) * u * midSagY + u * u * rightAnchorY;
      const currentY = b.y + (b.sag || 0);
      addRectPath(ctx, hx - 2.5, cableY - 3, 5, 6);
      addRectPath(ctx, hx - 2.5, currentY - 3, 5, 6);
    }
  }
  ctx.fill();

  ctx.fillStyle = '#9ec5d8';
  ctx.beginPath();
  for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
    const b = ARENA_3_BRIDGE_BLOCKS[i];
    if (b.intact && b.cableAttached) {
      const hx = b.origX + b.w / 2;
      const u = (hx - pylonLeftX) / (pylonRightX - pylonLeftX);
      const cableY = (1 - u) * (1 - u) * leftAnchorY + 2 * (1 - u) * u * midSagY + u * u * rightAnchorY;
      addRectPath(ctx, hx - 1, cableY - 1.5, 2, 2);
    }
  }
  ctx.fill();

  // Zerwane koncowki wieszakow
  ctx.strokeStyle = '#384c60';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  let hasBrokenCables = false;
  for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
    const b = ARENA_3_BRIDGE_BLOCKS[i];
    if (!b.intact || !b.cableAttached) {
      hasBrokenCables = true;
      const hx = b.origX + b.w / 2;
      const u = (hx - pylonLeftX) / (pylonRightX - pylonLeftX);
      const cableY = (1 - u) * (1 - u) * leftAnchorY + 2 * (1 - u) * u * midSagY + u * u * rightAnchorY;
      const stubLen = 14 + (b.seed ? (b.seed % 5) : (i % 5));
      const smoothBridgeTime = (typeof performance !== 'undefined' ? performance.now() : 0) * 0.0018;
      const vSway = Math.sin(smoothBridgeTime * 3.5 + i * 0.8) * 3;
      ctx.moveTo(hx, cableY);
      ctx.lineTo(hx + vSway, cableY + stubLen);
    }
  }
  if (hasBrokenCables) {
    ctx.stroke();
  }

  ctx.restore();
}

export function drawBridgeBlocks(ctx, camL, camR, camT, camB) {
  const showHangers = !!(ARENA_3_PYLONS.left.intact && ARENA_3_PYLONS.right.intact);
  let hasHangers = false;

  for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
    const b = ARENA_3_BRIDGE_BLOCKS[i];
    if (b.x + b.w + 40 < camL || b.x - 40 > camR) continue;
    if (!b.intact && (b.y > 1400 || b.y + b.h + 20 < camT || b.y - 20 > camB)) continue;

    if (b.intact) {
      const currentY = b.y + (b.sag || 0);
      const dmgRatio = 1 - (b.hp / b.maxHp);
      drawWeatheredTimberDeck(ctx, b.x, currentY, b.w, b.h, {
        seed: i * 23,
        damageRatio: dmgRatio,
        plankCount: 2,
        hasGouges: true,
        hasMetal: true,
        hasMoss: true,
        isWet: (currentY + b.h >= 1290),
        animTime
      });
      if (showHangers && b.cableAttached) hasHangers = true;
    } else {
      if (b.vanished || b.isDead) continue;
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      if (b.landDecay && b.landDecay > 0) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - b.landDecay / 45);
        drawSplinteredWoodRubble(ctx, cx, cy, b.w, b.h, b.angle, i * 23);
        ctx.restore();
      } else {
        drawSplinteredWoodRubble(ctx, cx, cy, b.w, b.h, b.angle, i * 23);
      }

      if (b.y + b.h >= 1300 && b.y <= 1360) {
        waterFoamEllipses.push(cx, b.w * 0.75);
      }
    }
  }

  // Zgrupowane siodla wieszakow na pomoscie (2 fill + 1 stroke zamiast 72 wywolan!)
  if (hasHangers) {
    ctx.fillStyle = '#1f2d3c';
    ctx.strokeStyle = '#091018';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
      const b = ARENA_3_BRIDGE_BLOCKS[i];
      if (!b.intact || !b.cableAttached || b.x + b.w + 40 < camL || b.x - 40 > camR) continue;
      const hx = b.origX + b.w / 2;
      const currentY = b.y + (b.sag || 0);
      addRectPath(ctx, hx - 3.5, currentY - 3, 7, 7);
    }
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#9ec5d8';
    ctx.beginPath();
    for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
      const b = ARENA_3_BRIDGE_BLOCKS[i];
      if (!b.intact || !b.cableAttached || b.x + b.w + 40 < camL || b.x - 40 > camR) continue;
      const hx = b.origX + b.w / 2;
      const currentY = b.y + (b.sag || 0);
      addRectPath(ctx, hx - 1.2, currentY - 1, 2.4, 2.4);
    }
    ctx.fill();
  }
}
