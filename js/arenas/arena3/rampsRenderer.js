// =============================================================================
// ARENAS/ARENA3/RAMPSRENDERER.JS - Rampy podejściowe i platformy w koronach drzew
// =============================================================================

import {
  animTime,
  getRiverbankGroundY,
  getApproachInclineY,
  ARENA_3_RAMP_BLOCKS,
  ARENA_3_CANOPY_PLATFORMS,
  setRampCanvasInvalidator
} from './state.js';

import {
  drawWeatheredTimberDeck,
  drawWeatheredTimberPost
} from './weatheredAssets.js';

import {
  drawSplinteredWoodRubble,
  waterFoamEllipses
} from './rubbleRenderer.js';

let _cachedLeftStiltsCanvas = null;
let _cachedRightStiltsCanvas = null;
let _cachedLeftApproachDeckCanvas = null;
let _cachedRightApproachDeckCanvas = null;

let _rampLeftBlocks = null;
let _rampRightBlocks = null;

function getRampBlocks(isLeft) {
  if (!_rampLeftBlocks) {
    _rampLeftBlocks = ARENA_3_RAMP_BLOCKS.filter(b => b.side === 'left');
    _rampRightBlocks = ARENA_3_RAMP_BLOCKS.filter(b => b.side === 'right');
  }
  return isLeft ? _rampLeftBlocks : _rampRightBlocks;
}

export function invalidateRampCanvas(side) {
  if (!side || side === 'left' || side === 'all') {
    _cachedLeftStiltsCanvas = null;
    _cachedLeftApproachDeckCanvas = null;
  }
  if (!side || side === 'right' || side === 'all') {
    _cachedRightStiltsCanvas = null;
    _cachedRightApproachDeckCanvas = null;
  }
}

if (typeof setRampCanvasInvalidator === 'function') {
  setRampCanvasInvalidator(invalidateRampCanvas);
}

export function resetRampsRenderCache() {
  _cachedLeftStiltsCanvas = null;
  _cachedRightStiltsCanvas = null;
  _cachedLeftApproachDeckCanvas = null;
  _cachedRightApproachDeckCanvas = null;
}

function renderGentleApproachStiltsVectors(targetCtx, isLeft, rampBlocks, camL, camR, camT, camB) {
  for (let rIdx = 0; rIdx < rampBlocks.length; rIdx++) {
    const b = rampBlocks[rIdx];
    if (b.x + b.w + 40 < camL || b.x - 40 > camR) continue;
    if (!b.intact && (b.y > 1400 || b.y + b.h + 20 < camT || b.y - 20 > camB)) continue;

    const y1 = getApproachInclineY(b.origX, isLeft);
    const y2 = getApproachInclineY(b.origX + b.w, isLeft);
    const deckBottomY = Math.max(y1, y2) + 12;

    if (b.intact) {
      drawWeatheredTimberPost(targetCtx, b.stiltX - 5, deckBottomY, 10, 1400 - deckBottomY, {
        bandInterval: 95,
        isWet: true,
        seed: b.seed
      });

      targetCtx.fillStyle = '#1e293b';
      targetCtx.fillRect(b.stiltX - 8, deckBottomY + 2, 16, 8);
      targetCtx.strokeStyle = '#0f172a';
      targetCtx.lineWidth = 1.2;
      targetCtx.strokeRect(b.stiltX - 8, deckBottomY + 2, 16, 8);

      targetCtx.fillStyle = '#94a3b8';
      targetCtx.fillRect(b.stiltX - 6, deckBottomY + 4, 3, 3);
      targetCtx.fillRect(b.stiltX + 3, deckBottomY + 4, 3, 3);
    } else {
      const groundY = (typeof getRiverbankGroundY === 'function')
        ? getRiverbankGroundY(b.stiltX)
        : 1200;
      const stumpH = 12 + (b.seed % 10);
      const breakTopY = Math.min(1315, groundY - stumpH);

      targetCtx.strokeStyle = '#2d1808';
      targetCtx.lineWidth = 9;
      targetCtx.beginPath();
      targetCtx.moveTo(b.stiltX, breakTopY);
      targetCtx.lineTo(b.stiltX, 1400);
      targetCtx.stroke();

      targetCtx.strokeStyle = '#44260f';
      targetCtx.lineWidth = 2.2;
      targetCtx.beginPath();
      targetCtx.moveTo(b.stiltX - 3, breakTopY);
      targetCtx.lineTo(b.stiltX - 3, 1400);
      targetCtx.stroke();

      targetCtx.fillStyle = '#221104';
      targetCtx.beginPath();
      targetCtx.moveTo(b.stiltX - 5, breakTopY + 2);
      targetCtx.lineTo(b.stiltX - 2, breakTopY - 10);
      targetCtx.lineTo(b.stiltX + 1, breakTopY - 3);
      targetCtx.lineTo(b.stiltX + 4, breakTopY - 12);
      targetCtx.lineTo(b.stiltX + 5, breakTopY + 2);
      targetCtx.closePath();
      targetCtx.fill();

      targetCtx.fillStyle = 'rgba(8, 4, 1, 0.90)';
      targetCtx.fillRect(b.stiltX - 5, breakTopY - 3, 10, 8);
    }
  }
}

export function drawGentleApproachStilts(ctx, isLeft, camL, camR, camT, camB) {
  const rx1 = isLeft ? 1150 : 2650;
  const rx2 = isLeft ? 1750 : 3250;
  if (rx2 < camL || rx1 > camR) return;

  const rampBlocks = getRampBlocks(isLeft);
  const isIntact = rampBlocks.every(b => b.intact && b.hp === b.maxHp);
  if (!isIntact) {
    if (isLeft) _cachedLeftStiltsCanvas = null;
    else _cachedRightStiltsCanvas = null;
  }
  if (isIntact && typeof document !== 'undefined') {
    let stiltsCanvas = isLeft ? _cachedLeftStiltsCanvas : _cachedRightStiltsCanvas;
    if (!stiltsCanvas) {
      stiltsCanvas = document.createElement('canvas');
      stiltsCanvas.width = 640;
      stiltsCanvas.height = 570;
      const sCtx = stiltsCanvas.getContext('2d');
      if (sCtx) {
        sCtx.save();
        sCtx.translate(-(rx1 - 20), -830);
        renderGentleApproachStiltsVectors(sCtx, isLeft, rampBlocks, rx1 - 40, rx2 + 40, -1000, 3000);
        sCtx.restore();
      }
      if (isLeft) _cachedLeftStiltsCanvas = stiltsCanvas;
      else _cachedRightStiltsCanvas = stiltsCanvas;
    }
    if (stiltsCanvas) {
      ctx.drawImage(stiltsCanvas, rx1 - 20, 830);
      return;
    }
  }

  ctx.save();
  renderGentleApproachStiltsVectors(ctx, isLeft, rampBlocks, camL, camR, camT, camB);
  ctx.restore();
}

function renderGentleBridgeApproachVectors(targetCtx, isLeft, rampBlocks, camL, camR, camT, camB) {
  for (let rIdx = 0; rIdx < rampBlocks.length; rIdx++) {
    const b = rampBlocks[rIdx];
    if (b.x + b.w + 40 < camL || b.x - 40 > camR) continue;
    if (!b.intact && (b.y > 1400 || b.y + b.h + 20 < camT || b.y - 20 > camB)) continue;

    const y1 = getApproachInclineY(b.origX, isLeft);
    const y2 = getApproachInclineY(b.origX + b.w, isLeft);

    if (b.intact) {
      const dmgRatio = 1 - (b.hp / b.maxHp);
      targetCtx.beginPath();
      targetCtx.moveTo(b.origX, y1);
      targetCtx.lineTo(b.origX + b.w, y2);
      targetCtx.lineTo(b.origX + b.w, y2 + 20);
      targetCtx.lineTo(b.origX, y1 + 20);
      targetCtx.closePath();

      targetCtx.fillStyle = '#4a2c10';
      targetCtx.fill();

      targetCtx.strokeStyle = '#180a02';
      targetCtx.lineWidth = 2.0;
      targetCtx.stroke();

      targetCtx.strokeStyle = 'rgba(14, 6, 2, 0.70)';
      targetCtx.lineWidth = 1.4;
      targetCtx.beginPath();
      targetCtx.moveTo(b.origX + 2, y1 + 10);
      targetCtx.lineTo(b.origX + b.w - 2, y2 + 10);
      targetCtx.stroke();

      targetCtx.fillStyle = '#3a200a';
      targetCtx.strokeStyle = 'rgba(235, 195, 105, 0.85)';
      targetCtx.lineWidth = 1.8;
      targetCtx.beginPath();
      for (let ax = b.origX + 14; ax <= b.origX + b.w - 10; ax += 20) {
        const ay = getApproachInclineY(ax, isLeft);
        targetCtx.fillRect(ax - 2, ay - 1, 4, 6);
        targetCtx.moveTo(ax - 4, ay);
        targetCtx.lineTo(ax + 4, ay + (isLeft ? -1.5 : 1.5));
      }
      targetCtx.stroke();

      targetCtx.fillStyle = '#0f172a';
      for (let ax = b.origX + 14; ax <= b.origX + b.w - 10; ax += 20) {
        const ay = getApproachInclineY(ax, isLeft);
        targetCtx.fillRect(ax - 1, ay + 2, 2.5, 2.5);
      }

      targetCtx.strokeStyle = '#3d6820';
      targetCtx.lineWidth = 3.2;
      targetCtx.beginPath();
      targetCtx.moveTo(b.origX, y1 + 1);
      targetCtx.lineTo(b.origX + b.w, y2 + 1);
      targetCtx.stroke();
      targetCtx.strokeStyle = '#629e30';
      targetCtx.lineWidth = 1.8;
      targetCtx.beginPath();
      targetCtx.moveTo(b.origX + 3, y1 + 0.6);
      targetCtx.lineTo(b.origX + b.w - 3, y2 + 0.6);
      targetCtx.stroke();

      if (b.hp < b.maxHp) {
        targetCtx.strokeStyle = '#0c0401';
        targetCtx.lineWidth = 2.0;
        targetCtx.beginPath();
        targetCtx.moveTo(b.origX + b.w * 0.4, y1 + 4);
        targetCtx.lineTo(b.origX + b.w * 0.48, y1 + 12);
        if (dmgRatio > 0.5) {
          targetCtx.moveTo(b.origX + b.w * 0.72, y2 + 3);
          targetCtx.lineTo(b.origX + b.w * 0.64, y2 + 15);
        }
        targetCtx.stroke();
      }

      const postX = b.stiltX;
      const postY = getApproachInclineY(postX, isLeft);
      const handrailH = 34;

      targetCtx.strokeStyle = '#321908';
      targetCtx.lineWidth = 4.5;
      targetCtx.beginPath();
      targetCtx.moveTo(postX, postY);
      targetCtx.lineTo(postX, postY - handrailH);
      targetCtx.stroke();

      targetCtx.strokeStyle = 'rgba(215, 175, 95, 0.45)';
      targetCtx.lineWidth = 1.0;
      targetCtx.beginPath();
      targetCtx.moveTo(postX - 1, postY);
      targetCtx.lineTo(postX - 1, postY - handrailH);
      targetCtx.stroke();

      targetCtx.fillStyle = '#1e293b';
      targetCtx.fillRect(postX - 3.5, postY - handrailH, 7, 7);

      if (rIdx < rampBlocks.length - 1 && rampBlocks[rIdx + 1].intact) {
        const nextPostX = rampBlocks[rIdx + 1].stiltX;
        const nextPostY = getApproachInclineY(nextPostX, isLeft);

        targetCtx.strokeStyle = '#533718';
        targetCtx.lineWidth = 3.5;
        targetCtx.beginPath();
        targetCtx.moveTo(postX, postY - handrailH + 3);
        targetCtx.lineTo(nextPostX, nextPostY - handrailH + 3);
        targetCtx.stroke();

        targetCtx.strokeStyle = '#2d1808';
        targetCtx.lineWidth = 1.8;
        targetCtx.beginPath();
        targetCtx.moveTo(postX, postY - handrailH * 0.5);
        targetCtx.lineTo(nextPostX, nextPostY - handrailH * 0.5);
        targetCtx.stroke();
      } else if (rIdx < rampBlocks.length - 1 && !rampBlocks[rIdx + 1].intact) {
        targetCtx.strokeStyle = '#533718';
        targetCtx.lineWidth = 3.0;
        targetCtx.beginPath();
        targetCtx.moveTo(postX, postY - handrailH + 3);
        targetCtx.quadraticCurveTo(postX + (isLeft ? 8 : -8), postY - handrailH + 10, postX + (isLeft ? 12 : -12), postY - handrailH + 18);
        targetCtx.stroke();
      }
    } else {
      if (!b.vanished && !b.isDead) {
        const bcx = b.x + b.w / 2;
        const bcy = b.y + b.h / 2;
        if (b.landDecay && b.landDecay > 0) {
          targetCtx.save();
          targetCtx.globalAlpha = Math.max(0, 1 - b.landDecay / 45);
          drawSplinteredWoodRubble(targetCtx, bcx, bcy, b.w, b.h, b.angle, b.seed);
          targetCtx.restore();
        } else {
          drawSplinteredWoodRubble(targetCtx, bcx, bcy, b.w, b.h, b.angle, b.seed);
        }
      }

      if (!b.vanished && b.y + b.h >= 1300 && b.y <= 1360) {
        const bcx = b.x + b.w / 2;
        waterFoamEllipses.push(bcx, b.w * 0.7);
      }
    }
  }

  const entryX = isLeft ? 1150 : 3250;
  const entryY = (typeof getRiverbankGroundY === 'function') ? getRiverbankGroundY(entryX) : 1200;
  targetCtx.fillStyle = '#3a200a';
  targetCtx.fillRect(entryX - 6, entryY - 45, 12, 45);
  targetCtx.strokeStyle = '#1a0e05';
  targetCtx.lineWidth = 2;
  targetCtx.strokeRect(entryX - 6, entryY - 45, 12, 45);

  targetCtx.fillStyle = '#1e293b';
  targetCtx.fillRect(entryX - 8, entryY - 50, 16, 6);
}

export function drawGentleBridgeApproach(ctx, isLeft, camL, camR, camT, camB) {
  const rx1 = isLeft ? 1150 : 2650;
  const rx2 = isLeft ? 1750 : 3250;

  if (rx2 < camL || rx1 > camR) return;

  const rampBlocks = getRampBlocks(isLeft);
  const isIntact = rampBlocks.every(b => b.intact && b.hp === b.maxHp);
  if (!isIntact) {
    if (isLeft) _cachedLeftApproachDeckCanvas = null;
    else _cachedRightApproachDeckCanvas = null;
  }
  if (isIntact && typeof document !== 'undefined') {
    let deckCanvas = isLeft ? _cachedLeftApproachDeckCanvas : _cachedRightApproachDeckCanvas;
    if (!deckCanvas) {
      deckCanvas = document.createElement('canvas');
      deckCanvas.width = 640;
      deckCanvas.height = 420;
      const dCtx = deckCanvas.getContext('2d');
      if (dCtx) {
        dCtx.save();
        dCtx.translate(-(rx1 - 20), -820);
        renderGentleBridgeApproachVectors(dCtx, isLeft, rampBlocks, rx1 - 40, rx2 + 40, -1000, 3000);
        dCtx.restore();
      }
      if (isLeft) _cachedLeftApproachDeckCanvas = deckCanvas;
      else _cachedRightApproachDeckCanvas = deckCanvas;
    }
    if (deckCanvas) {
      ctx.drawImage(deckCanvas, rx1 - 20, 820);
      return;
    }
  }

  ctx.save();
  renderGentleBridgeApproachVectors(ctx, isLeft, rampBlocks, camL, camR, camT, camB);
  ctx.restore();
}

function drawFrayedCanopyRope(ctx, anchorX, px, phaseOffset) {
  const smoothRopeTime = (typeof performance !== 'undefined' ? performance.now() : 0) * 0.0018;
  const vSway = Math.sin(smoothRopeTime * 3.0 + px * 0.05 + phaseOffset) * 8;
  ctx.strokeStyle = '#3a200a';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(anchorX, 0);
  ctx.quadraticCurveTo(anchorX + vSway * 0.5, 45, anchorX + vSway, 85);
  ctx.stroke();

  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(anchorX + vSway, 85);
  ctx.lineTo(anchorX + vSway - 5, 96);
  ctx.moveTo(anchorX + vSway, 85);
  ctx.lineTo(anchorX + vSway, 98);
  ctx.moveTo(anchorX + vSway, 85);
  ctx.lineTo(anchorX + vSway + 6, 95);
  ctx.stroke();
}

function drawHighCanopyPlatform(ctx, plat, camL, camR, camT, camB) {
  if (!plat) return;
  const px = plat.origX;
  const pw = plat.w;

  if (px + pw * 2 + 80 < camL || px - pw - 80 > camR) return;

  ctx.save();
  const anchorLX = plat.ropeLeft.anchorX || plat.ropeLeft.x;
  const anchorRX = plat.ropeRight.anchorX || plat.ropeRight.x;
  let attachLX = plat.attachLX;
  let attachLY = plat.attachLY;
  let attachRX = plat.attachRX;
  let attachRY = plat.attachRY;

  if (attachLX === undefined || attachLY === undefined || attachRX === undefined || attachRY === undefined) {
    const ropeLen = plat.origY;
    if (plat.isSplit) {
      const swayLX = plat.leftSwayX || 0;
      const swayRX = plat.rightSwayX || 0;
      attachLX = anchorLX + swayLX;
      attachLY = Math.sqrt(Math.max(3600, ropeLen * ropeLen - swayLX * swayLX)) + (plat.leftBounceY || 0);
      attachRX = anchorRX + swayRX;
      attachRY = Math.sqrt(Math.max(3600, ropeLen * ropeLen - swayRX * swayRX)) + (plat.rightBounceY || 0);
    } else if (plat.ropeLeft.intact && !plat.ropeRight.intact) {
      const swayX = plat.swayX || 0;
      attachLX = anchorLX + swayX;
      attachLY = Math.sqrt(Math.max(3600, ropeLen * ropeLen - swayX * swayX)) + (plat.bounceY || 0);
      const relRX = plat.ropeRight.x - plat.ropeLeft.x;
      attachRX = attachLX + relRX * Math.cos(plat.tiltAngle);
      attachRY = attachLY + relRX * Math.sin(plat.tiltAngle);
    } else if (!plat.ropeLeft.intact && plat.ropeRight.intact) {
      const swayX = plat.swayX || 0;
      attachRX = anchorRX + swayX;
      attachRY = Math.sqrt(Math.max(3600, ropeLen * ropeLen - swayX * swayX)) + (plat.bounceY || 0);
      const relLX = plat.ropeLeft.x - plat.ropeRight.x;
      attachLX = attachRX + relLX * Math.cos(plat.tiltAngle);
      attachLY = attachRY + relLX * Math.sin(plat.tiltAngle);
    } else {
      const platCenterX = plat.origX + plat.w * 0.5 + (plat.swayX || 0);
      const platCenterY = plat.origY + (plat.bounceY || 0);
      const cosA = Math.cos(plat.tiltAngle);
      const sinA = Math.sin(plat.tiltAngle);
      const relLX = plat.ropeLeft.x - (plat.origX + plat.w * 0.5);
      attachLX = platCenterX + relLX * cosA;
      attachLY = platCenterY + relLX * sinA;
      const relRX = plat.ropeRight.x - (plat.origX + plat.w * 0.5);
      attachRX = platCenterX + relRX * cosA;
      attachRY = platCenterY + relRX * sinA;
    }
  }

  if (plat.ropeLeft.intact) {
    ctx.strokeStyle = '#4e3316';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(anchorLX, 0);
    ctx.lineTo(attachLX, attachLY);
    ctx.stroke();

    if (plat.ropeLeft.hp < plat.ropeLeft.maxHp) {
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 2;
      ctx.strokeRect(attachLX - 3, attachLY - 25, 6, 12);
    }
  } else {
    drawFrayedCanopyRope(ctx, anchorLX, px, 0);
  }

  if (plat.ropeRight.intact) {
    ctx.strokeStyle = '#4e3316';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(anchorRX, 0);
    ctx.lineTo(attachRX, attachRY);
    ctx.stroke();

    if (plat.ropeRight.hp < plat.ropeRight.maxHp) {
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 2;
      ctx.strokeRect(attachRX - 3, attachRY - 25, 6, 12);
    }
  } else {
    drawFrayedCanopyRope(ctx, anchorRX, px, 1.2);
  }

  for (let bIdx = 0; bIdx < plat.blocks.length; bIdx++) {
    const b = plat.blocks[bIdx];
    if (b.x + b.w + 20 < camL || b.x - 20 > camR) continue;
    if (!b.intact && (b.y > 1400 || b.y + b.h + 20 < camT || b.y - 20 > camB)) continue;

    ctx.save();
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    ctx.translate(cx, cy);
    if (b.angle) {
      ctx.rotate(b.angle);
    }
    const halfW = b.w / 2;
    const halfH = b.h / 2;

    if (b.intact) {
      const dmgRatio = 1 - (b.hp / b.maxHp);
      drawWeatheredTimberDeck(ctx, -halfW, -halfH, b.w, b.h, {
        seed: Math.floor(Math.abs(cx * 3)),
        damageRatio: dmgRatio,
        plankCount: 2,
        hasGouges: true,
        hasMetal: true,
        hasMoss: true,
        hangingVines: true,
        animTime
      });

      ctx.strokeStyle = '#6a431a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-halfW + 3, -halfH);
      ctx.lineTo(-halfW + 3, halfH);
      ctx.moveTo(halfW - 3, -halfH);
      ctx.lineTo(halfW - 3, halfH);
      ctx.stroke();

      ctx.restore();
    } else {
      ctx.restore();
      drawSplinteredWoodRubble(ctx, cx, cy, b.w, b.h, b.angle, Math.floor(Math.abs(cx * 3)));
    }

    if (!b.intact && b.y + b.h >= 1300 && b.y <= 1360) {
      waterFoamEllipses.push(cx, b.w * 0.7);
    }
  }

  ctx.restore();
}

export function drawAllHighCanopyPlatforms(ctx, camL, camR, camT, camB) {
  for (let pIdx = 0; pIdx < ARENA_3_CANOPY_PLATFORMS.length; pIdx++) {
    drawHighCanopyPlatform(ctx, ARENA_3_CANOPY_PLATFORMS[pIdx], camL, camR, camT, camB);
  }
}
