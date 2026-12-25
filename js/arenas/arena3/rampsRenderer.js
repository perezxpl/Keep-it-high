// =============================================================================
// ARENAS/ARENA3/RAMPSRENDERER.JS - Rampy 2.5D i platformy wiszace na lancuchach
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
  drawWeatheredTimberPost,
  drawHeavySteelChain
} from './weatheredAssets.js';

import {
  drawSplinteredWoodRubble,
  waterFoamEllipses
} from './rubbleRenderer.js';

let _cachedLeftStiltsCanvas = null;
let _cachedRightStiltsCanvas = null;
let _cachedLeftApproachDeckCanvas = null;
let _cachedRightApproachDeckCanvas = null;
let _cachedLeftStiltsSig = '';
let _cachedRightStiltsSig = '';
let _cachedLeftDeckSig = '';
let _cachedRightDeckSig = '';

let _rampLeftBlocks = null;
let _rampRightBlocks = null;

function getRampBlocks(isLeft) {
  if (!_rampLeftBlocks) {
    _rampLeftBlocks = ARENA_3_RAMP_BLOCKS.filter(b => b.side === 'left');
    _rampRightBlocks = ARENA_3_RAMP_BLOCKS.filter(b => b.side === 'right');
  }
  return isLeft ? _rampLeftBlocks : _rampRightBlocks;
}

function computeRampStiltsSig(blocks) {
  let sig = '';
  for (let i = 0; i < blocks.length; i++) {
    sig += blocks[i].intact ? '1' : '0';
  }
  return sig;
}

function computeRampDeckSig(blocks) {
  let sig = '';
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (!b.intact) sig += 'X';
    else if (b.hp >= b.maxHp) sig += '0';
    else if (b.hp > b.maxHp * 0.45) sig += '1';
    else sig += '2';
  }
  return sig;
}

export function invalidateRampCanvas(side) {
  if (!side || side === 'left' || side === 'all') {
    _cachedLeftStiltsCanvas = null;
    _cachedLeftApproachDeckCanvas = null;
    _cachedLeftStiltsSig = '';
    _cachedLeftDeckSig = '';
  }
  if (!side || side === 'right' || side === 'all') {
    _cachedRightStiltsCanvas = null;
    _cachedRightApproachDeckCanvas = null;
    _cachedRightStiltsSig = '';
    _cachedRightDeckSig = '';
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
  _cachedLeftStiltsSig = '';
  _cachedRightStiltsSig = '';
  _cachedLeftDeckSig = '';
  _cachedRightDeckSig = '';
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

      // Skosny zastrzal wspornika pod pomostem (2.5D wzmocnienie)
      if (rIdx % 2 === 1) {
        const braceDir = isLeft ? -1 : 1;
        targetCtx.strokeStyle = '#251509';
        targetCtx.lineWidth = 4.2;
        targetCtx.beginPath();
        targetCtx.moveTo(b.stiltX, deckBottomY + 42);
        targetCtx.lineTo(b.stiltX + braceDir * 24, deckBottomY + 4);
        targetCtx.stroke();
      }

      // Stalowa obejma glowicy pala z nitami i rdza
      targetCtx.fillStyle = '#1f2d3c';
      targetCtx.fillRect(b.stiltX - 8, deckBottomY + 2, 16, 9);
      targetCtx.fillStyle = 'rgba(164, 222, 238, 0.28)';
      targetCtx.fillRect(b.stiltX - 7, deckBottomY + 3, 14, 1.8);
      targetCtx.strokeStyle = '#0a111a';
      targetCtx.lineWidth = 1.2;
      targetCtx.strokeRect(b.stiltX - 8, deckBottomY + 2, 16, 9);

      targetCtx.fillStyle = '#9ec5d8';
      targetCtx.fillRect(b.stiltX - 6, deckBottomY + 5, 2.5, 2.5);
      targetCtx.fillRect(b.stiltX + 3.5, deckBottomY + 5, 2.5, 2.5);
      targetCtx.fillStyle = 'rgba(154, 62, 16, 0.55)';
      targetCtx.fillRect(b.stiltX - 5, deckBottomY + 11, 2, 5);
    } else {
      const groundY = (typeof getRiverbankGroundY === 'function')
        ? getRiverbankGroundY(b.stiltX)
        : 1200;
      const stumpH = 12 + (b.seed % 10);
      const breakTopY = Math.min(1315, groundY - stumpH);

      targetCtx.strokeStyle = '#241409';
      targetCtx.lineWidth = 9;
      targetCtx.beginPath();
      targetCtx.moveTo(b.stiltX, breakTopY);
      targetCtx.lineTo(b.stiltX, 1400);
      targetCtx.stroke();

      targetCtx.strokeStyle = 'rgba(154, 212, 226, 0.28)';
      targetCtx.lineWidth = 1.6;
      targetCtx.beginPath();
      targetCtx.moveTo(b.stiltX - 3.2, breakTopY);
      targetCtx.lineTo(b.stiltX - 3.2, 1400);
      targetCtx.stroke();

      targetCtx.fillStyle = '#1c0f06';
      targetCtx.beginPath();
      targetCtx.moveTo(b.stiltX - 5, breakTopY + 2);
      targetCtx.lineTo(b.stiltX - 2, breakTopY - 10);
      targetCtx.lineTo(b.stiltX + 1, breakTopY - 3);
      targetCtx.lineTo(b.stiltX + 4, breakTopY - 12);
      targetCtx.lineTo(b.stiltX + 5, breakTopY + 2);
      targetCtx.closePath();
      targetCtx.fill();

      targetCtx.fillStyle = 'rgba(8, 4, 2, 0.88)';
      targetCtx.fillRect(b.stiltX - 5, breakTopY - 3, 10, 8);
    }
  }
}

export function drawGentleApproachStilts(ctx, isLeft, camL, camR, camT, camB) {
  const rx1 = isLeft ? 1150 : 2650;
  const rx2 = isLeft ? 1750 : 3250;
  if (rx2 < camL || rx1 > camR) return;

  const rampBlocks = getRampBlocks(isLeft);
  if (typeof document !== 'undefined') {
    const sig = computeRampStiltsSig(rampBlocks);
    let stiltsCanvas = isLeft ? _cachedLeftStiltsCanvas : _cachedRightStiltsCanvas;
    const prevSig = isLeft ? _cachedLeftStiltsSig : _cachedRightStiltsSig;
    if (!stiltsCanvas || prevSig !== sig) {
      if (!stiltsCanvas) {
        stiltsCanvas = document.createElement('canvas');
        stiltsCanvas.width = 640;
        stiltsCanvas.height = 570;
      }
      const sCtx = stiltsCanvas.getContext('2d');
      if (sCtx) {
        sCtx.clearRect(0, 0, 640, 570);
        sCtx.save();
        sCtx.translate(-(rx1 - 20), -830);
        renderGentleApproachStiltsVectors(sCtx, isLeft, rampBlocks, rx1 - 40, rx2 + 40, -1000, 3000);
        sCtx.restore();
      }
      if (isLeft) {
        _cachedLeftStiltsCanvas = stiltsCanvas;
        _cachedLeftStiltsSig = sig;
      } else {
        _cachedRightStiltsCanvas = stiltsCanvas;
        _cachedRightStiltsSig = sig;
      }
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

function renderGentleBridgeApproachVectors(targetCtx, isLeft, rampBlocks, camL, camR, camT, camB, skipFalling = false) {
  for (let rIdx = 0; rIdx < rampBlocks.length; rIdx++) {
    const b = rampBlocks[rIdx];
    if (b.x + b.w + 40 < camL || b.x - 40 > camR) continue;
    if (!b.intact && (skipFalling || b.y > 1400 || b.y + b.h + 20 < camT || b.y - 20 > camB)) continue;

    const y1 = getApproachInclineY(b.origX, isLeft);
    const y2 = getApproachInclineY(b.origX + b.w, isLeft);

    if (b.intact) {
      const dmgRatio = 1 - (b.hp / b.maxHp);

      // 1. Korpus skosnej belki pomostu 2.5D (pelna grubosc boczna 22px)
      targetCtx.beginPath();
      targetCtx.moveTo(b.origX, y1);
      targetCtx.lineTo(b.origX + b.w, y2);
      targetCtx.lineTo(b.origX + b.w, y2 + 22);
      targetCtx.lineTo(b.origX, y1 + 22);
      targetCtx.closePath();
      targetCtx.fillStyle = '#361f0e';
      targetCtx.fill();

      // 2. Gorna plaszczyzna desek (2.5D faza chodzenia z chlodna patyna)
      targetCtx.beginPath();
      targetCtx.moveTo(b.origX, y1);
      targetCtx.lineTo(b.origX + b.w, y2);
      targetCtx.lineTo(b.origX + b.w, y2 + 6);
      targetCtx.lineTo(b.origX, y1 + 6);
      targetCtx.closePath();
      targetCtx.fillStyle = '#4e331c';
      targetCtx.fill();
      targetCtx.fillStyle = 'rgba(136, 206, 224, 0.12)';
      targetCtx.fill();

      // 3. Dolny cien pod belki 2.5D
      targetCtx.beginPath();
      targetCtx.moveTo(b.origX, y1 + 16);
      targetCtx.lineTo(b.origX + b.w, y2 + 16);
      targetCtx.lineTo(b.origX + b.w, y2 + 22);
      targetCtx.lineTo(b.origX, y1 + 22);
      targetCtx.closePath();
      targetCtx.fillStyle = 'rgba(8, 4, 2, 0.60)';
      targetCtx.fill();

      // 4. Sloje drewna i podzial na warstwowe deski boczne
      targetCtx.strokeStyle = 'rgba(12, 5, 2, 0.78)';
      targetCtx.lineWidth = 1.4;
      targetCtx.beginPath();
      targetCtx.moveTo(b.origX + 2, y1 + 7);
      targetCtx.lineTo(b.origX + b.w - 2, y2 + 7);
      targetCtx.moveTo(b.origX + 2, y1 + 14);
      targetCtx.lineTo(b.origX + b.w - 2, y2 + 14);
      targetCtx.stroke();

      // 5. Poprzeczne listwy antyposlizgowe + stalowe nity z chlodnym odbiciem
      for (let ax = b.origX + 12; ax <= b.origX + b.w - 8; ax += 18) {
        const ay = getApproachInclineY(ax, isLeft);
        targetCtx.fillStyle = '#251508';
        targetCtx.fillRect(ax - 2.2, ay - 1, 4.5, 6);
        targetCtx.fillStyle = '#1f2d3c';
        targetCtx.fillRect(ax - 2.2, ay + 6, 4.5, 13);
        targetCtx.fillStyle = '#9ec5d8';
        targetCtx.fillRect(ax - 1.0, ay + 8, 2.0, 2.0);
        targetCtx.fillRect(ax - 1.0, ay + 15, 2.0, 2.0);
        targetCtx.fillStyle = 'rgba(154, 62, 16, 0.48)';
        targetCtx.fillRect(ax - 0.8, ay + 10.5, 1.6, 3.5);
      }

      // 6. Organiczny mech i zwisajace kepki na krawedzi rampy
      targetCtx.strokeStyle = '#1a4220';
      targetCtx.lineWidth = 3.2;
      targetCtx.beginPath();
      targetCtx.moveTo(b.origX + 1, y1 + 2.2);
      targetCtx.lineTo(b.origX + b.w - 1, y2 + 2.2);
      targetCtx.stroke();

      targetCtx.fillStyle = '#265c2e';
      for (let mx = b.origX + 8; mx < b.origX + b.w - 6; mx += 16) {
        const my = getApproachInclineY(mx, isLeft);
        const mh = 3 + ((Math.round(mx) + rIdx * 7) % 4);
        targetCtx.fillRect(mx, my + 20, 3.5, mh);
      }

      // 7. Chlodny ksiezycowy rim-light na gornej linii chodzenia (czytelnosc w walce!)
      targetCtx.strokeStyle = dmgRatio > 0.55
        ? 'rgba(146, 206, 222, 0.55)'
        : 'rgba(176, 236, 248, 0.82)';
      targetCtx.lineWidth = 1.6;
      targetCtx.beginPath();
      targetCtx.moveTo(b.origX + 1, y1 + 0.8);
      targetCtx.lineTo(b.origX + b.w - 1, y2 + 0.8);
      targetCtx.stroke();

      // Obrys segmentu
      targetCtx.strokeStyle = '#0e0602';
      targetCtx.lineWidth = 1.9;
      targetCtx.beginPath();
      targetCtx.moveTo(b.origX, y1);
      targetCtx.lineTo(b.origX + b.w, y2);
      targetCtx.lineTo(b.origX + b.w, y2 + 22);
      targetCtx.lineTo(b.origX, y1 + 22);
      targetCtx.closePath();
      targetCtx.stroke();

      // 8. Wyrazne stany uszkodzen segmentu rampy
      if (b.hp < b.maxHp) {
        targetCtx.strokeStyle = 'rgba(186, 148, 96, 0.65)';
        targetCtx.lineWidth = 1.1;
        targetCtx.beginPath();
        targetCtx.moveTo(b.origX + b.w * 0.4 + 1.4, y1 + 2);
        targetCtx.lineTo(b.origX + b.w * 0.48 + 1.4, y1 + 14);
        targetCtx.stroke();

        targetCtx.strokeStyle = '#080301';
        targetCtx.lineWidth = 2.2 + dmgRatio * 1.2;
        targetCtx.beginPath();
        targetCtx.moveTo(b.origX + b.w * 0.4, y1 + 2);
        targetCtx.lineTo(b.origX + b.w * 0.48, y1 + 14);
        targetCtx.lineTo(b.origX + b.w * 0.43, y1 + 21);
        if (dmgRatio > 0.45) {
          targetCtx.moveTo(b.origX + b.w * 0.72, y2 + 2);
          targetCtx.lineTo(b.origX + b.w * 0.64, y2 + 16);
          targetCtx.lineTo(b.origX + b.w * 0.70, y2 + 21);
        }
        targetCtx.stroke();
      }

      // 9. Slupki i porecze rampy ze stalowymi okuciami i chlodnym rim-lightem
      const postX = b.stiltX;
      const postY = getApproachInclineY(postX, isLeft);
      const handrailH = 34;

      targetCtx.strokeStyle = '#261408';
      targetCtx.lineWidth = 5.0;
      targetCtx.beginPath();
      targetCtx.moveTo(postX, postY);
      targetCtx.lineTo(postX, postY - handrailH);
      targetCtx.stroke();

      targetCtx.strokeStyle = 'rgba(158, 220, 236, 0.36)';
      targetCtx.lineWidth = 1.0;
      targetCtx.beginPath();
      targetCtx.moveTo(postX - 1.4, postY);
      targetCtx.lineTo(postX - 1.4, postY - handrailH);
      targetCtx.stroke();

      targetCtx.fillStyle = '#1f2d3c';
      targetCtx.fillRect(postX - 3.8, postY - handrailH, 7.6, 7.6);
      targetCtx.fillStyle = '#9ec5d8';
      targetCtx.fillRect(postX - 1.5, postY - handrailH + 2, 3, 2);

      if (rIdx < rampBlocks.length - 1 && rampBlocks[rIdx + 1].intact) {
        const nextPostX = rampBlocks[rIdx + 1].stiltX;
        const nextPostY = getApproachInclineY(nextPostX, isLeft);

        targetCtx.strokeStyle = '#3c2512';
        targetCtx.lineWidth = 3.8;
        targetCtx.beginPath();
        targetCtx.moveTo(postX, postY - handrailH + 3);
        targetCtx.lineTo(nextPostX, nextPostY - handrailH + 3);
        targetCtx.stroke();

        targetCtx.strokeStyle = 'rgba(166, 226, 240, 0.38)';
        targetCtx.lineWidth = 1.0;
        targetCtx.beginPath();
        targetCtx.moveTo(postX, postY - handrailH + 1.5);
        targetCtx.lineTo(nextPostX, nextPostY - handrailH + 1.5);
        targetCtx.stroke();

        targetCtx.strokeStyle = '#253545';
        targetCtx.lineWidth = 1.8;
        targetCtx.beginPath();
        targetCtx.moveTo(postX, postY - handrailH * 0.5);
        targetCtx.lineTo(nextPostX, nextPostY - handrailH * 0.5);
        targetCtx.stroke();
      } else if (rIdx < rampBlocks.length - 1 && !rampBlocks[rIdx + 1].intact) {
        targetCtx.strokeStyle = '#3c2512';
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

  // Slupek wejsciowy rampy z kuta czapka stalowa
  const entryX = isLeft ? 1150 : 3250;
  const entryY = (typeof getRiverbankGroundY === 'function') ? getRiverbankGroundY(entryX) : 1200;
  targetCtx.fillStyle = '#301b0c';
  targetCtx.fillRect(entryX - 6, entryY - 45, 12, 45);
  targetCtx.fillStyle = 'rgba(154, 214, 230, 0.25)';
  targetCtx.fillRect(entryX - 5, entryY - 45, 3, 45);
  targetCtx.strokeStyle = '#0e0703';
  targetCtx.lineWidth = 2;
  targetCtx.strokeRect(entryX - 6, entryY - 45, 12, 45);

  targetCtx.fillStyle = '#1f2d3c';
  targetCtx.fillRect(entryX - 8, entryY - 51, 16, 7);
  targetCtx.fillStyle = 'rgba(176, 232, 246, 0.45)';
  targetCtx.fillRect(entryX - 7, entryY - 50, 14, 1.5);
}

export function drawGentleBridgeApproach(ctx, isLeft, camL, camR, camT, camB) {
  const rx1 = isLeft ? 1150 : 2650;
  const rx2 = isLeft ? 1750 : 3250;

  if (rx2 < camL || rx1 > camR) return;

  const rampBlocks = getRampBlocks(isLeft);
  if (typeof document !== 'undefined') {
    const sig = computeRampDeckSig(rampBlocks);
    let deckCanvas = isLeft ? _cachedLeftApproachDeckCanvas : _cachedRightApproachDeckCanvas;
    const prevSig = isLeft ? _cachedLeftDeckSig : _cachedRightDeckSig;
    if (!deckCanvas || prevSig !== sig) {
      if (!deckCanvas) {
        deckCanvas = document.createElement('canvas');
        deckCanvas.width = 640;
        deckCanvas.height = 420;
      }
      const dCtx = deckCanvas.getContext('2d');
      if (dCtx) {
        dCtx.clearRect(0, 0, 640, 420);
        dCtx.save();
        dCtx.translate(-(rx1 - 20), -820);
        renderGentleBridgeApproachVectors(dCtx, isLeft, rampBlocks, rx1 - 40, rx2 + 40, -1000, 3000, true);
        dCtx.restore();
      }
      if (isLeft) {
        _cachedLeftApproachDeckCanvas = deckCanvas;
        _cachedLeftDeckSig = sig;
      } else {
        _cachedRightApproachDeckCanvas = deckCanvas;
        _cachedRightDeckSig = sig;
      }
    }
    if (deckCanvas) {
      ctx.drawImage(deckCanvas, rx1 - 20, 820);
      // Dynamicznie rysujemy wylacznie spadajace/zniszczone fragmenty
      for (let rIdx = 0; rIdx < rampBlocks.length; rIdx++) {
        const b = rampBlocks[rIdx];
        if (b.intact || b.vanished || b.isDead) continue;
        if (b.x + b.w + 40 < camL || b.x - 40 > camR) continue;
        if (b.y > 1400 || b.y + b.h + 20 < camT || b.y - 20 > camB) continue;
        const bcx = b.x + b.w / 2;
        const bcy = b.y + b.h / 2;
        if (b.landDecay && b.landDecay > 0) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - b.landDecay / 45);
          drawSplinteredWoodRubble(ctx, bcx, bcy, b.w, b.h, b.angle, b.seed);
          ctx.restore();
        } else {
          drawSplinteredWoodRubble(ctx, bcx, bcy, b.w, b.h, b.angle, b.seed);
        }
        if (b.y + b.h >= 1300 && b.y <= 1360) {
          waterFoamEllipses.push(bcx, b.w * 0.7);
        }
      }
      return;
    }
  }

  ctx.save();
  renderGentleBridgeApproachVectors(ctx, isLeft, rampBlocks, camL, camR, camT, camB, false);
  ctx.restore();
}

function drawSnappedCanopyChain(ctx, anchorX, px, phaseOffset) {
  const smoothRopeTime = (typeof performance !== 'undefined' ? performance.now() : 0) * 0.0018;
  const vSway = Math.sin(smoothRopeTime * 2.6 + px * 0.05 + phaseOffset) * 10;
  drawHeavySteelChain(ctx, anchorX, 0, anchorX + vSway, 96, {
    isDamaged: true,
    drawShackle: false,
    linkPitch: 11
  });
  // Zerwane ostatnie ogniwo z hakiem
  ctx.strokeStyle = '#7c3a18';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(anchorX + vSway, 100, 4.5, Math.PI * 0.2, Math.PI * 1.6);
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

  // Ciezki stalowy lancuch z hakiem, szekla i rdzawa obejma (jak na Arenie 2)
  if (plat.ropeLeft.intact) {
    drawHeavySteelChain(ctx, anchorLX, 0, attachLX, attachLY, {
      isDamaged: plat.ropeLeft.hp < plat.ropeLeft.maxHp,
      drawShackle: true,
      linkPitch: 12
    });
  } else {
    drawSnappedCanopyChain(ctx, anchorLX, px, 0);
  }

  if (plat.ropeRight.intact) {
    drawHeavySteelChain(ctx, anchorRX, 0, attachRX, attachRY, {
      isDamaged: plat.ropeRight.hp < plat.ropeRight.maxHp,
      drawShackle: true,
      linkPitch: 12
    });
  } else {
    drawSnappedCanopyChain(ctx, anchorRX, px, 1.2);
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
