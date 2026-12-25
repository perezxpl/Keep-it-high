// =============================================================================
// ARENAS/ARENA3/RUBBLERENDERER.JS - Zniszczone elementy 2.5D, odlamki i piana
// =============================================================================

import {
  BRIDGE_SPLINTERS,
  STONE_DEBRIS,
  ARENA_3_WATER_SPLASHES
} from './state.js';

const _woodRubbleCanvases = new Map();
const _rockSlabCanvases = new Map();
export const waterFoamEllipses = [];

export function resetRubbleRenderCache() {
  _woodRubbleCanvases.clear();
  _rockSlabCanvases.clear();
}

function getSplinteredWoodCanvas(variant, isWet) {
  const key = `${variant}_${isWet ? 1 : 0}`;
  let c = _woodRubbleCanvases.get(key);
  if (!c && typeof document !== 'undefined') {
    c = document.createElement('canvas');
    c.width = 64;
    c.height = 44;
    const tctx = c.getContext('2d');
    if (tctx) {
      renderWoodRubbleVector(tctx, 32, 22, 40, 22, variant, isWet);
    }
    _woodRubbleCanvases.set(key, c);
  }
  return c;
}

function renderWoodRubbleVector(ctx, ox, oy, w, h, seed, isWet, hasMetal = true) {
  ctx.save();
  ctx.translate(ox, oy);
  const halfW = w / 2;
  const halfH = h / 2;
  const scorchSide = (seed % 2 === 0 ? 'left' : 'right');

  ctx.beginPath();
  ctx.moveTo(-halfW + 4, -halfH + ((seed % 3) - 1));
  ctx.lineTo(-halfW * 0.3, -halfH + ((seed % 2) - 0.5));
  ctx.lineTo(0, -halfH);
  ctx.lineTo(halfW * 0.4, -halfH + (((seed + 1) % 3) - 1));
  ctx.lineTo(halfW - 3, -halfH + 1);

  ctx.lineTo(halfW + 5, -halfH * 0.4);
  ctx.lineTo(halfW - 3, -halfH * 0.1);
  ctx.lineTo(halfW + 6, halfH * 0.2);
  ctx.lineTo(halfW - 2, halfH * 0.6);
  ctx.lineTo(halfW + 2, halfH);

  ctx.lineTo(halfW * 0.5, halfH + (((seed + 2) % 3) - 1));
  ctx.lineTo(0, halfH);
  ctx.lineTo(-halfW * 0.4, halfH - (seed % 2));
  ctx.lineTo(-halfW + 3, halfH);

  ctx.lineTo(-halfW - 3, halfH * 0.5);
  ctx.lineTo(-halfW + 4, halfH * 0.2);
  ctx.lineTo(-halfW - 5, -halfH * 0.2);
  ctx.lineTo(-halfW + 1, -halfH * 0.6);
  ctx.closePath();

  ctx.fillStyle = isWet ? '#201309' : '#3d2411';
  ctx.fill();

  const sx = scorchSide === 'left' ? -halfW + 4 : halfW - 4;
  ctx.fillStyle = 'rgba(10, 5, 2, 0.72)';
  ctx.beginPath();
  ctx.arc(sx, -halfH * 0.2, w * 0.45, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#0d0602';
  ctx.lineWidth = 2.0;
  ctx.stroke();

  if (!isWet) {
    ctx.strokeStyle = '#090301';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-halfW + 8, -halfH * 0.3);
    ctx.lineTo(halfW * 0.2, -halfH * 0.1);
    ctx.lineTo(halfW - 10, -halfH * 0.4);
    ctx.moveTo(-halfW + 12, halfH * 0.3);
    ctx.lineTo(-halfW * 0.1, halfH * 0.15);
    ctx.lineTo(halfW - 6, halfH * 0.4);
    ctx.stroke();

    // Swieze jasne odlamki + ksiezycowy rim na gornej krawedzi
    ctx.strokeStyle = 'rgba(168, 224, 238, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-halfW + 6, -halfH + 1);
    ctx.lineTo(halfW - 6, -halfH + 1);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(196, 158, 102, 0.65)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(halfW - 1, -halfH * 0.35);
    ctx.lineTo(halfW + 4, -halfH * 0.38);
    ctx.moveTo(halfW - 1, halfH * 0.18);
    ctx.lineTo(halfW + 5, halfH * 0.2);
    ctx.stroke();
  }

  if (!isWet && hasMetal) {
    const metalX = (seed % 2 === 0) ? -halfW + 7 : halfW - 11;
    ctx.fillStyle = '#243445';
    ctx.fillRect(metalX, -halfH - 2, 5, 7);
    ctx.strokeStyle = '#0b121b';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(metalX, -halfH - 2, 5, 7);

    ctx.strokeStyle = '#9ec5d8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(metalX + 2, -halfH - 2);
    ctx.lineTo(metalX + 3, -halfH - 6);
    ctx.lineTo(metalX + 6, -halfH - 7);
    ctx.stroke();

    ctx.fillStyle = 'rgba(154, 62, 16, 0.68)';
    ctx.fillRect(metalX + 1, -halfH + 4, 3, 2.5);
  }
  ctx.restore();
}

export function drawSplinteredWoodRubble(ctx, cx, cy, w, h, angle, seedArg) {
  const seed = seedArg !== undefined ? seedArg : Math.floor(Math.abs(cx * 7 + cy * 13) % 100);
  const variant = Math.abs(seed) % 4;
  const isWet = (cy + h / 2 >= 1290);
  const canv = getSplinteredWoodCanvas(variant, isWet);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle || 0);
  if (canv) {
    const scaleX = (w || 40) / 40;
    const scaleY = (h || 22) / 22;
    ctx.scale(scaleX, scaleY);
    ctx.drawImage(canv, -32, -22);
  } else {
    renderWoodRubbleVector(ctx, 0, 0, w, h, seed, isWet, true);
  }
  ctx.restore();
}

function getSplinteredRockCanvas(variant) {
  let c = _rockSlabCanvases.get(variant);
  if (!c && typeof document !== 'undefined') {
    c = document.createElement('canvas');
    c.width = 124;
    c.height = 56;
    const tctx = c.getContext('2d');
    if (tctx) {
      renderRockSlabVector(tctx, 62, 28, 100, 34);
    }
    _rockSlabCanvases.set(variant, c);
  }
  return c;
}

function renderRockSlabVector(ctx, ox, oy, w, h) {
  ctx.save();
  ctx.translate(ox, oy);
  const halfW = w / 2;
  const halfH = h / 2;

  ctx.beginPath();
  ctx.moveTo(-halfW + 10, -halfH + 2);
  ctx.lineTo(-halfW * 0.2, -halfH - 3);
  ctx.lineTo(halfW * 0.4, -halfH + 1);
  ctx.lineTo(halfW - 6, -halfH + 5);
  ctx.lineTo(halfW + 4, 0);
  ctx.lineTo(halfW - 4, halfH - 2);
  ctx.lineTo(halfW * 0.2, halfH + 4);
  ctx.lineTo(-halfW * 0.3, halfH + 2);
  ctx.lineTo(-halfW - 5, halfH - 4);
  ctx.lineTo(-halfW - 2, -halfH * 0.2);
  ctx.closePath();

  ctx.fillStyle = '#2d3a39';
  ctx.fill();

  // Chlodna ksiezycowa faza gornej sciany odlamu
  ctx.fillStyle = 'rgba(154, 214, 226, 0.24)';
  ctx.beginPath();
  ctx.moveTo(-halfW + 10, -halfH + 2);
  ctx.lineTo(halfW - 6, -halfH + 5);
  ctx.lineTo(halfW * 0.3, -halfH * 0.15);
  ctx.lineTo(-halfW * 0.2, -halfH * 0.08);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(5, 10, 12, 0.58)';
  ctx.beginPath();
  ctx.moveTo(-halfW - 5, halfH - 4);
  ctx.lineTo(halfW - 4, halfH - 2);
  ctx.lineTo(halfW * 0.2, halfH + 4);
  ctx.lineTo(-halfW * 0.3, halfH + 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(8, 13, 14, 0.62)';
  ctx.beginPath();
  ctx.arc(-halfW * 0.3, -halfH * 0.3, halfW * 0.52, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#091112';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.strokeStyle = '#060a0b';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(-halfW + 12, -halfH + 6);
  ctx.lineTo(0, -halfH * 0.1);
  ctx.lineTo(halfW * 0.5, -halfH * 0.3);
  ctx.moveTo(0, -halfH * 0.1);
  ctx.lineTo(-halfW * 0.1, halfH * 0.4);
  ctx.stroke();

  ctx.fillStyle = '#245229';
  ctx.fillRect(-halfW + 14, -halfH + 3, 16, 3);
  ctx.fillStyle = '#4a8e50';
  ctx.fillRect(-halfW + 16, -halfH + 3, 10, 1.8);
  ctx.restore();
}

export function drawSplinteredRockSlab(ctx, slab) {
  const cx = slab.x + slab.w / 2;
  const cy = slab.y + slab.h / 2;
  const variant = Math.abs(slab.slabIndex !== undefined ? slab.slabIndex : (slab.seed || 0)) % 2;
  const canv = getSplinteredRockCanvas(variant);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(slab.angle || 0);
  if (canv) {
    const scaleX = (slab.w || 100) / 100;
    const scaleY = (slab.h || 34) / 34;
    ctx.scale(scaleX, scaleY);
    ctx.drawImage(canv, -62, -28);
  } else {
    renderRockSlabVector(ctx, 0, 0, slab.w, slab.h);
  }
  ctx.restore();
}

export function flushWaterFoamEllipses(ctx) {
  if (waterFoamEllipses.length > 0) {
    ctx.strokeStyle = 'rgba(186, 238, 250, 0.72)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let fi = 0; fi < waterFoamEllipses.length; fi += 2) {
      ctx.ellipse(waterFoamEllipses[fi], 1306, waterFoamEllipses[fi + 1], 4.2, 0, 0, Math.PI * 2);
    }
    ctx.stroke();
    waterFoamEllipses.length = 0;
  }
}

export function drawArena3DebrisParticles(ctx, camL, camR) {
  if (BRIDGE_SPLINTERS.length > 0) {
    ctx.strokeStyle = '#7c4d24';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < BRIDGE_SPLINTERS.length; i++) {
      const sp = BRIDGE_SPLINTERS[i];
      if (sp.x < camL - 20 || sp.x > camR + 20) continue;
      const cos = Math.cos(sp.rot);
      const sin = Math.sin(sp.rot);
      const halfL = (sp.size || 6) * 0.7;
      ctx.moveTo(sp.x - cos * halfL, sp.y - sin * halfL);
      ctx.lineTo(sp.x + cos * halfL, sp.y + sin * halfL);
    }
    ctx.stroke();
  }

  if (STONE_DEBRIS.length > 0) {
    ctx.fillStyle = '#4e6064';
    for (let i = 0; i < STONE_DEBRIS.length; i++) {
      const sd = STONE_DEBRIS[i];
      if (sd.x < camL - 20 || sd.x > camR + 20) continue;
      const s = (sd.size || 5) * 0.5;
      ctx.fillRect(sd.x - s, sd.y - s * 0.8, s * 2, s * 1.6);
    }
  }

  if (ARENA_3_WATER_SPLASHES.length > 0) {
    ctx.fillStyle = 'rgba(148, 228, 245, 0.78)';
    for (let i = 0; i < ARENA_3_WATER_SPLASHES.length; i++) {
      const ws = ARENA_3_WATER_SPLASHES[i];
      if (ws.x < camL - 20 || ws.x > camR + 20) continue;
      const sz = ws.size || 3;
      ctx.fillRect(ws.x - sz * 0.5, ws.y - sz * 0.5, sz, sz);
    }
  }
}
