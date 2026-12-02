// =============================================================================
// ARENAS/ARENA3/BRIDGERENDERER.JS - Pylony mostu, liny nośne i przęsło mostu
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

let _cachedPylonLeftCanvas = null;
let _cachedPylonRightCanvas = null;

export function resetPylonsRenderCache() {
  _cachedPylonLeftCanvas = null;
  _cachedPylonRightCanvas = null;
}

function renderIntactPylonToBuffer(targetCtx, pylonKey, pylonTopY) {
  const p = ARENA_3_PYLONS[pylonKey];
  if (!p) return;
  const px = p.x;
  const caissonTopY = 1100;
  const caissonBottomY = 1395;
  const caissonW = 62;
  const caissonLeft = px - caissonW / 2;

  targetCtx.save();
  targetCtx.translate(-(px - 40), -830);

  drawWeatheredStoneMasonry(targetCtx, caissonLeft, caissonTopY, caissonW, caissonBottomY - caissonTopY, {
    courseHeight: 32,
    waterLineY: 1300,
    hasChamfer: true,
    hasCramps: true,
    seed: (pylonKey === 'left' ? 31 : 67),
    mossTop: true
  });

  targetCtx.fillStyle = '#1e293b';
  targetCtx.fillRect(caissonLeft - 2, 1130, caissonW + 4, 10);
  targetCtx.fillRect(caissonLeft - 2, 1210, caissonW + 4, 10);
  targetCtx.fillRect(caissonLeft - 2, 1290, caissonW + 4, 12);
  targetCtx.fillRect(caissonLeft - 2, 1345, caissonW + 4, 12);

  targetCtx.strokeStyle = '#0f172a';
  targetCtx.lineWidth = 1.4;
  targetCtx.strokeRect(caissonLeft - 2, 1130, caissonW + 4, 10);
  targetCtx.strokeRect(caissonLeft - 2, 1210, caissonW + 4, 10);

  targetCtx.fillStyle = '#94a3b8';
  targetCtx.fillRect(caissonLeft, 1133, 3, 4);
  targetCtx.fillRect(caissonLeft + caissonW - 3, 1133, 3, 4);
  targetCtx.fillRect(caissonLeft, 1213, 3, 4);
  targetCtx.fillRect(caissonLeft + caissonW - 3, 1213, 3, 4);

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

  targetCtx.strokeStyle = '#38200c';
  targetCtx.lineWidth = 6;
  for (let crossY = pylonTopY + 40; crossY < caissonTopY - 20; crossY += 75) {
    targetCtx.beginPath();
    targetCtx.moveTo(px - 20, crossY);
    targetCtx.lineTo(px + 20, crossY + 60);
    targetCtx.moveTo(px + 20, crossY);
    targetCtx.lineTo(px - 20, crossY + 60);
    targetCtx.stroke();

    targetCtx.strokeStyle = 'rgba(215, 175, 95, 0.40)';
    targetCtx.lineWidth = 1.0;
    targetCtx.beginPath();
    targetCtx.moveTo(px - 19, crossY - 1);
    targetCtx.lineTo(px + 19, crossY + 59);
    targetCtx.stroke();

    targetCtx.fillStyle = '#222d3d';
    targetCtx.fillRect(px - 26, crossY - 4, 52, 9);
    targetCtx.strokeStyle = '#0f172a';
    targetCtx.lineWidth = 1.2;
    targetCtx.strokeRect(px - 26, crossY - 4, 52, 9);

    targetCtx.fillStyle = '#94a3b8';
    targetCtx.fillRect(px - 24, crossY - 2, 3, 4);
    targetCtx.fillRect(px + 21, crossY - 2, 3, 4);
    targetCtx.fillRect(px - 2, crossY - 2, 4, 4);
  }

  targetCtx.fillStyle = '#1c2430';
  targetCtx.fillRect(px - 30, pylonTopY - 14, 60, 16);
  targetCtx.strokeStyle = '#0b1017';
  targetCtx.lineWidth = 2;
  targetCtx.strokeRect(px - 30, pylonTopY - 14, 60, 16);

  targetCtx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  targetCtx.lineWidth = 1.2;
  targetCtx.beginPath();
  targetCtx.moveTo(px - 29, pylonTopY - 13);
  targetCtx.lineTo(px + 29, pylonTopY - 13);
  targetCtx.stroke();

  targetCtx.fillStyle = '#475569';
  targetCtx.beginPath();
  targetCtx.arc(px - 10, pylonTopY - 6, 7, 0, Math.PI * 2);
  targetCtx.arc(px + 10, pylonTopY - 6, 7, 0, Math.PI * 2);
  targetCtx.fill();
  targetCtx.strokeStyle = '#0f172a';
  targetCtx.lineWidth = 1.5;
  targetCtx.stroke();

  targetCtx.fillStyle = '#0f172a';
  targetCtx.beginPath();
  targetCtx.arc(px - 10, pylonTopY - 6, 3, 0, Math.PI * 2);
  targetCtx.arc(px + 10, pylonTopY - 6, 3, 0, Math.PI * 2);
  targetCtx.fill();

  targetCtx.restore();
}

export function drawBridgePylon(ctx, pylonKey, camL, camR, pylonTopY) {
  const p = ARENA_3_PYLONS[pylonKey];
  if (!p) return;
  const px = p.x;
  if (px + 90 < camL || px - 90 > camR) return;

  if (p.intact && p.hp === p.maxHp && typeof document !== 'undefined') {
    let pylonCanvas = (pylonKey === 'left') ? _cachedPylonLeftCanvas : _cachedPylonRightCanvas;
    if (!pylonCanvas) {
      pylonCanvas = document.createElement('canvas');
      pylonCanvas.width = 80;
      pylonCanvas.height = 575;
      const pCtx = pylonCanvas.getContext('2d');
      if (pCtx) {
        renderIntactPylonToBuffer(pCtx, pylonKey, pylonTopY);
      }
      if (pylonKey === 'left') _cachedPylonLeftCanvas = pylonCanvas;
      else _cachedPylonRightCanvas = pylonCanvas;
    }
    if (pylonCanvas) {
      ctx.drawImage(pylonCanvas, px - 40, 830);
      return;
    }
  }

  ctx.save();
  const caissonTopY = 1100;
  const caissonBottomY = 1395;
  const caissonW = 62;
  const caissonLeft = px - caissonW / 2;

  drawWeatheredStoneMasonry(ctx, caissonLeft, caissonTopY, caissonW, caissonBottomY - caissonTopY, {
    courseHeight: 32,
    waterLineY: 1300,
    hasChamfer: true,
    hasCramps: true,
    seed: (pylonKey === 'left' ? 31 : 67),
    mossTop: true
  });

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(caissonLeft - 2, 1130, caissonW + 4, 10);
  ctx.fillRect(caissonLeft - 2, 1210, caissonW + 4, 10);
  ctx.fillRect(caissonLeft - 2, 1290, caissonW + 4, 12);
  ctx.fillRect(caissonLeft - 2, 1345, caissonW + 4, 12);

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(caissonLeft - 2, 1130, caissonW + 4, 10);
  ctx.strokeRect(caissonLeft - 2, 1210, caissonW + 4, 10);

  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(caissonLeft, 1133, 3, 4);
  ctx.fillRect(caissonLeft + caissonW - 3, 1133, 3, 4);
  ctx.fillRect(caissonLeft, 1213, 3, 4);
  ctx.fillRect(caissonLeft + caissonW - 3, 1213, 3, 4);

  if (p.intact) {
    const dmgRatio = 1 - (p.hp / p.maxHp);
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

    ctx.strokeStyle = '#38200c';
    ctx.lineWidth = 6;
    for (let crossY = pylonTopY + 40; crossY < caissonTopY - 20; crossY += 75) {
      ctx.beginPath();
      ctx.moveTo(px - 20, crossY);
      ctx.lineTo(px + 20, crossY + 60);
      ctx.moveTo(px + 20, crossY);
      ctx.lineTo(px - 20, crossY + 60);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(215, 175, 95, 0.40)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(px - 19, crossY - 1);
      targetLineToHelper(ctx, px + 19, crossY + 59);
      ctx.stroke();

      ctx.fillStyle = '#222d3d';
      ctx.fillRect(px - 26, crossY - 4, 52, 9);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(px - 26, crossY - 4, 52, 9);

      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(px - 24, crossY - 2, 3, 4);
      ctx.fillRect(px + 21, crossY - 2, 3, 4);
      ctx.fillRect(px - 2, crossY - 2, 4, 4);
    }

    if (p.hp < p.maxHp) {
      ctx.strokeStyle = '#0a0502';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(px - 15, 950);
      ctx.lineTo(px - 8, 990);
      ctx.lineTo(px - 14, 1040);
      if (dmgRatio > 0.4) {
        ctx.moveTo(px + 12, 920);
        ctx.lineTo(px + 18, 970);
        ctx.lineTo(px + 10, 1020);
      }
      if (dmgRatio > 0.7) {
        ctx.moveTo(px - 20, 1060);
        ctx.lineTo(px + 15, 1080);
      }
      ctx.stroke();
    }

    ctx.fillStyle = '#1c2430';
    ctx.fillRect(px - 30, pylonTopY - 14, 60, 16);
    ctx.strokeStyle = '#0b1017';
    ctx.lineWidth = 2;
    ctx.strokeRect(px - 30, pylonTopY - 14, 60, 16);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px - 29, pylonTopY - 13);
    ctx.lineTo(px + 29, pylonTopY - 13);
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(px - 10, pylonTopY - 6, 7, 0, Math.PI * 2);
    ctx.arc(px + 10, pylonTopY - 6, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(px - 10, pylonTopY - 6, 3, 0, Math.PI * 2);
    ctx.arc(px + 10, pylonTopY - 6, 3, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.save();
    ctx.fillStyle = '#3a210b';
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

    ctx.fillStyle = 'rgba(10, 5, 2, 0.85)';
    ctx.fillRect(px - 26, caissonTopY - 14, 22, 14);
    ctx.fillRect(px + 4, caissonTopY - 14, 22, 14);

    ctx.strokeStyle = '#120702';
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
    ctx.fillStyle = '#3b220e';

    ctx.beginPath();
    ctx.moveTo(-24, -towerLen);
    ctx.lineTo(-6, -towerLen);
    ctx.lineTo(-6, -25);
    ctx.lineTo(-12, -10);
    ctx.lineTo(-18, -35);
    ctx.lineTo(-24, -18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#150902';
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

    ctx.strokeStyle = '#3e240e';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-20, -towerLen + 50);
    ctx.lineTo(10, -towerLen + 100);
    ctx.lineTo(18, -towerLen + 130);
    ctx.stroke();

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-30, -towerLen - 14, 60, 16);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(-30, -towerLen - 14, 60, 16);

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
      ctx.strokeStyle = 'rgba(195, 240, 255, 0.75)';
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

function targetLineToHelper(ctx, x, y) {
  ctx.lineTo(x, y);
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

  ctx.strokeStyle = '#4e3316';
  ctx.lineWidth = 5;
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

  ctx.strokeStyle = '#2d1c0a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  if (isLeftIntact) {
    ctx.moveTo(pylonLeftX + 4, pylonTopY - 6);
    ctx.lineTo(anchorLeftX + 3, anchorCableY);
  }
  if (isRightIntact) {
    ctx.moveTo(pylonRightX - 4, pylonTopY - 6);
    ctx.lineTo(anchorRightX - 3, anchorCableY);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(215, 175, 95, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  if (isLeftIntact) {
    ctx.moveTo(pylonLeftX - 1, pylonTopY - 7);
    ctx.lineTo(anchorLeftX - 1, anchorCableY);
  }
  if (isRightIntact) {
    ctx.moveTo(pylonRightX + 1, pylonTopY - 7);
    ctx.lineTo(anchorRightX + 1, anchorCableY);
  }
  ctx.stroke();
  ctx.restore();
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
    ctx.strokeStyle = '#5a3b19';
    ctx.lineWidth = 5.0;
    ctx.beginPath();
    ctx.moveTo(pylonLeftX, pylonTopY - 6);
    ctx.quadraticCurveTo(pylonLeftX + 25, 1150, pylonLeftX + 50, 1310);
    ctx.stroke();

    ctx.strokeStyle = '#2c1a0a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pylonLeftX, pylonTopY - 3);
    ctx.quadraticCurveTo(pylonLeftX + 25, 1153, pylonLeftX + 50, 1310);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (!leftPylonIntact && rightPylonIntact) {
    ctx.strokeStyle = '#5a3b19';
    ctx.lineWidth = 5.0;
    ctx.beginPath();
    ctx.moveTo(pylonRightX, pylonTopY - 6);
    ctx.quadraticCurveTo(pylonRightX - 25, 1150, pylonRightX - 50, 1310);
    ctx.stroke();

    ctx.strokeStyle = '#2c1a0a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pylonRightX, pylonTopY - 3);
    ctx.quadraticCurveTo(pylonRightX - 25, 1153, pylonRightX - 50, 1310);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (destroyedRatio >= 0.60) {
    ctx.strokeStyle = '#5a3b19';
    ctx.lineWidth = 5.0;
    ctx.beginPath();
    ctx.moveTo(pylonLeftX, pylonTopY - 6);
    ctx.quadraticCurveTo(pylonLeftX + 45, 1120, pylonLeftX + 85, 1310);
    ctx.moveTo(pylonRightX, pylonTopY - 6);
    ctx.quadraticCurveTo(pylonRightX - 45, 1120, pylonRightX - 85, 1310);
    ctx.stroke();

    ctx.strokeStyle = '#2c1a0a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pylonLeftX, pylonTopY - 3);
    ctx.quadraticCurveTo(pylonLeftX + 45, 1123, pylonLeftX + 85, 1310);
    ctx.moveTo(pylonRightX, pylonTopY - 3);
    ctx.quadraticCurveTo(pylonRightX - 45, 1123, pylonRightX - 85, 1310);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const leftAnchorX = pylonLeftX;
  const leftAnchorY = pylonTopY - 6;
  const rightAnchorX = pylonRightX;
  const rightAnchorY = pylonTopY - 6;
  const midSagY = 970;

  ctx.strokeStyle = '#5a3b19';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(leftAnchorX, leftAnchorY);
  ctx.quadraticCurveTo(2200, midSagY, rightAnchorX, rightAnchorY);
  ctx.stroke();

  ctx.strokeStyle = '#2c1a0a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(leftAnchorX, leftAnchorY + 3);
  ctx.quadraticCurveTo(2200, midSagY + 3, rightAnchorX, rightAnchorY + 3);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(215, 175, 95, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(leftAnchorX, leftAnchorY - 1);
  ctx.quadraticCurveTo(2200, midSagY - 1, rightAnchorX, rightAnchorY - 1);
  ctx.stroke();

  ctx.strokeStyle = '#432910';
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

  ctx.strokeStyle = 'rgba(215, 175, 95, 0.35)';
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

  ctx.strokeStyle = 'rgba(115, 78, 38, 0.85)';
  ctx.lineWidth = 2;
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

  ctx.fillStyle = '#334155';
  for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
    const b = ARENA_3_BRIDGE_BLOCKS[i];
    if (b.intact && b.cableAttached) {
      const hx = b.origX + b.w / 2;
      const currentY = b.y + (b.sag || 0);
      ctx.fillRect(hx - 2, currentY - 2, 4, 6);
    }
  }

  ctx.strokeStyle = 'rgba(115, 78, 38, 0.85)';
  ctx.lineWidth = 2;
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
  for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
    const b = ARENA_3_BRIDGE_BLOCKS[i];
    if (b.x + b.w + 40 < camL || b.x - 40 > camR) continue;
    if (!b.intact && (b.y > 1400 || b.y + b.h + 20 < camT || b.y - 20 > camB)) continue;

    ctx.save();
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

      if (b.cableAttached && ARENA_3_PYLONS.left.intact && ARENA_3_PYLONS.right.intact) {
        const hx = b.origX + b.w / 2;
        ctx.fillStyle = '#222d3d';
        ctx.fillRect(hx - 3, currentY - 2, 6, 6);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.0;
        ctx.strokeRect(hx - 3, currentY - 2, 6, 6);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(hx - 1, currentY, 2, 2);
      }

      ctx.restore();
    } else {
      if (b.vanished || b.isDead) {
        ctx.restore();
        continue;
      }
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      ctx.restore();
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
}
