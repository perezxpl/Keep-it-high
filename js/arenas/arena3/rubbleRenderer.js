// =============================================================================
// ARENAS/ARENA3/RUBBLERENDERER.JS - Zroznicowany gruz mostowy 2.5D i delikatna piana
// Bez przelewajacych sie czarnych kolek i ostrych bialych elips na wodzie.
// 4 asymetryczne, zbuforowane warianty gruzu: nasiakniete belki z gwozdziami,
// polamane deski, omszale odlamki/glazy i pogiety stalowy zlom z nitami.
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
    c.width = 72;
    c.height = 48;
    const tctx = c.getContext('2d');
    if (tctx) {
      renderDebrisVariantVector(tctx, 36, 24, 42, 20, variant, isWet);
    }
    _woodRubbleCanvases.set(key, c);
  }
  return c;
}

/**
 * Rysuje 4 wyraznie zroznicowane, asymetryczne warianty gruzu mostowego (0 czarnych kolek!):
 * 0: Nasiaknieta, popekana belka drewniana ze slojami i wygiętymi gwozdziami
 * 1: Poszarpana podwojna deska ze stalowym okuciem, rdza i mchem
 * 2: Na wpol zanurzony omszaly glaz / fragment betonowego przyczolka
 * 3: Pogiety stalowy katownik / zlom kratownicy z nitami i rdzawymi zaciekami
 */
function renderDebrisVariantVector(ctx, ox, oy, w, h, variant, isWet) {
  ctx.save();
  ctx.translate(ox, oy);
  const hw = w * 0.5;
  const hh = h * 0.5;
  const v = Math.abs(variant) % 4;

  if (v === 2) {
    // Wariant 2: Asymetryczny omszaly glaz / fragment kamiennego bloku mostu
    ctx.beginPath();
    ctx.moveTo(-hw * 0.85, hh * 0.35);
    ctx.lineTo(-hw * 0.95, -hh * 0.25);
    ctx.lineTo(-hw * 0.42, -hh * 0.88);
    ctx.lineTo(hw * 0.28, -hh * 0.72);
    ctx.lineTo(hw * 0.92, -hh * 0.15);
    ctx.lineTo(hw * 0.76, hh * 0.52);
    ctx.lineTo(-hw * 0.15, hh * 0.65);
    ctx.closePath();

    ctx.fillStyle = isWet ? '#1b282c' : '#2c393a';
    ctx.fill();

    // Faza ksiezycowa gornej krawedzi
    ctx.fillStyle = 'rgba(154, 214, 226, 0.20)';
    ctx.beginPath();
    ctx.moveTo(-hw * 0.90, -hh * 0.22);
    ctx.lineTo(-hw * 0.42, -hh * 0.88);
    ctx.lineTo(hw * 0.28, -hh * 0.72);
    ctx.lineTo(hw * 0.10, -hh * 0.25);
    ctx.lineTo(-hw * 0.55, -hh * 0.18);
    ctx.closePath();
    ctx.fill();

    // Ciemna strefa dolna (zamoczona)
    ctx.fillStyle = 'rgba(6, 13, 17, 0.52)';
    ctx.fillRect(-hw * 0.82, hh * 0.10, hw * 1.56, hh * 0.48);

    // Pekniecie na kamieniu
    ctx.strokeStyle = '#070d10';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.25, -hh * 0.72);
    ctx.lineTo(-hw * 0.05, -hh * 0.05);
    ctx.lineTo(hw * 0.24, hh * 0.32);
    ctx.stroke();

    // Kepy ciemnego mchu na grzbiecie
    ctx.fillStyle = '#1e4b27';
    ctx.fillRect(-hw * 0.52, -hh * 0.78, hw * 0.68, 3.2);
    ctx.fillStyle = '#3b7d44';
    ctx.fillRect(-hw * 0.44, -hh * 0.78, hw * 0.44, 1.8);

    ctx.strokeStyle = '#070d10';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.85, hh * 0.35);
    ctx.lineTo(-hw * 0.95, -hh * 0.25);
    ctx.lineTo(-hw * 0.42, -hh * 0.88);
    ctx.lineTo(hw * 0.28, -hh * 0.72);
    ctx.lineTo(hw * 0.92, -hh * 0.15);
    ctx.lineTo(hw * 0.76, hh * 0.52);
    ctx.lineTo(-hw * 0.15, hh * 0.65);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (v === 3) {
    // Wariant 3: Pogiety stalowy katownik / zlom kratownicy z nitami i rdza
    ctx.beginPath();
    ctx.moveTo(-hw * 1.02, -hh * 0.35);
    ctx.lineTo(-hw * 0.10, -hh * 0.62);
    ctx.lineTo(hw * 0.98, -hh * 0.12);
    ctx.lineTo(hw * 0.88, hh * 0.48);
    ctx.lineTo(-hw * 0.14, hh * 0.12);
    ctx.lineTo(-hw * 0.92, hh * 0.36);
    ctx.closePath();

    ctx.fillStyle = isWet ? '#1a2733' : '#253646';
    ctx.fill();

    // Rdzawe plamy na stali
    ctx.fillStyle = 'rgba(138, 56, 18, 0.58)';
    ctx.fillRect(-hw * 0.65, -hh * 0.32, hw * 0.42, hh * 0.48);
    ctx.fillRect(hw * 0.20, -hh * 0.16, hw * 0.38, hh * 0.40);

    // Chlodny metaliczny blysk krawedzi
    ctx.strokeStyle = 'rgba(166, 224, 240, 0.48)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.96, -hh * 0.32);
    ctx.lineTo(-hw * 0.10, -hh * 0.58);
    ctx.lineTo(hw * 0.92, -hh * 0.10);
    ctx.stroke();

    // Kute nity
    ctx.fillStyle = '#9ec5d8';
    ctx.fillRect(-hw * 0.72, -hh * 0.12, 2.2, 2.2);
    ctx.fillRect(-hw * 0.14, -hh * 0.28, 2.2, 2.2);
    ctx.fillRect(hw * 0.52, -hh * 0.04, 2.2, 2.2);

    ctx.strokeStyle = '#081018';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-hw * 1.02, -hh * 0.35);
    ctx.lineTo(-hw * 0.10, -hh * 0.62);
    ctx.lineTo(hw * 0.98, -hh * 0.12);
    ctx.lineTo(hw * 0.88, hh * 0.48);
    ctx.lineTo(-hw * 0.14, hh * 0.12);
    ctx.lineTo(-hw * 0.92, hh * 0.36);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Warianty 0 i 1: Asymetryczne, popekane, nasiakniete belki drewniane ze slojami i gwozdziami
  const flip = (v === 1) ? -1 : 1;
  if (flip < 0 && typeof ctx.scale === 'function') {
    ctx.scale(-1, 1);
  }

  ctx.beginPath();
  ctx.moveTo(-hw + 2, -hh * 0.68);
  ctx.lineTo(-hw * 0.18, -hh * 0.84);
  ctx.lineTo(hw * 0.52, -hh * 0.64);
  ctx.lineTo(hw + 4, -hh * 0.36);
  ctx.lineTo(hw - 4, -hh * 0.04);
  ctx.lineTo(hw + 6, hh * 0.24);
  ctx.lineTo(hw - 3, hh * 0.68);
  ctx.lineTo(hw * 0.10, hh * 0.76);
  ctx.lineTo(-hw * 0.62, hh * 0.60);
  ctx.lineTo(-hw - 3, hh * 0.28);
  ctx.lineTo(-hw + 3, -hh * 0.10);
  ctx.lineTo(-hw - 4, -hh * 0.40);
  ctx.closePath();

  ctx.fillStyle = isWet ? '#23160d' : '#3d2513';
  ctx.fill();

  // Dolny cien grubosci 2.5D (nasiaknieta spodnia czesc belki)
  ctx.fillStyle = 'rgba(7, 4, 2, 0.56)';
  ctx.fillRect(-hw + 1, hh * 0.15, w - 3, hh * 0.55);

  // Sloje drewna i glebokie pekniecia wzdluzne
  ctx.strokeStyle = '#0b0502';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-hw + 5, -hh * 0.28);
  ctx.lineTo(hw * 0.25, -hh * 0.12);
  ctx.lineTo(hw - 6, -hh * 0.34);
  ctx.moveTo(-hw + 9, hh * 0.24);
  ctx.lineTo(hw * 0.45, hh * 0.34);
  ctx.stroke();

  // Jasniejsze wlokna przy zlamanych drzazgach
  ctx.strokeStyle = isWet ? 'rgba(136, 114, 88, 0.44)' : 'rgba(196, 158, 106, 0.58)';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(hw - 3, -hh * 0.30);
  ctx.lineTo(hw + 3, -hh * 0.33);
  ctx.moveTo(hw - 2, hh * 0.20);
  ctx.lineTo(hw + 5, hh * 0.22);
  ctx.stroke();

  // Ksiezycowy chlodny rim-light wzdluz gornej krawedzi
  ctx.strokeStyle = 'rgba(164, 224, 240, 0.45)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-hw + 3, -hh * 0.65);
  ctx.lineTo(-hw * 0.18, -hh * 0.80);
  ctx.lineTo(hw * 0.50, -hh * 0.60);
  ctx.stroke();

  // Stalowa obejma / wygiete wystajace gwozdzie z rdza
  const metalX = (v === 0) ? (-hw * 0.55) : (hw * 0.22);
  ctx.fillStyle = '#20303f';
  ctx.fillRect(metalX, -hh * 0.72, 4.5, h * 0.70);
  ctx.strokeStyle = '#091018';
  ctx.lineWidth = 1.0;
  ctx.strokeRect(metalX, -hh * 0.72, 4.5, h * 0.70);

  // Wystajace wygiete gwozdzie
  ctx.strokeStyle = '#8eb8cc';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(metalX + 2, -hh * 0.72);
  ctx.lineTo(metalX + 4, -hh * 1.12);
  ctx.lineTo(metalX + 7, -hh * 1.18);
  if (v === 0) {
    ctx.moveTo(hw * 0.42, -hh * 0.62);
    ctx.lineTo(hw * 0.48, -hh * 1.02);
  }
  ctx.stroke();

  // Rdza i mokry mech przy okuciu
  ctx.fillStyle = 'rgba(148, 60, 16, 0.56)';
  ctx.fillRect(metalX + 0.5, -hh * 0.15, 3, 5);
  if (v === 1) {
    ctx.fillStyle = '#1f5028';
    ctx.fillRect(-hw * 0.60, -hh * 0.78, 12, 3.0);
  }

  // Glowny ciemny obrys belki
  ctx.strokeStyle = '#0b0502';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-hw + 2, -hh * 0.68);
  ctx.lineTo(-hw * 0.18, -hh * 0.84);
  ctx.lineTo(hw * 0.52, -hh * 0.64);
  ctx.lineTo(hw + 4, -hh * 0.36);
  ctx.lineTo(hw - 4, -hh * 0.04);
  ctx.lineTo(hw + 6, hh * 0.24);
  ctx.lineTo(hw - 3, hh * 0.68);
  ctx.lineTo(hw * 0.10, hh * 0.76);
  ctx.lineTo(-hw * 0.62, hh * 0.60);
  ctx.lineTo(-hw - 3, hh * 0.28);
  ctx.lineTo(-hw + 3, -hh * 0.10);
  ctx.lineTo(-hw - 4, -hh * 0.40);
  ctx.closePath();
  ctx.stroke();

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
    const scaleX = (w || 42) / 42;
    const scaleY = (h || 20) / 20;
    ctx.scale(scaleX, scaleY);
    ctx.drawImage(canv, -36, -24);
  } else {
    renderDebrisVariantVector(ctx, 0, 0, w || 42, h || 20, variant, isWet);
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

  ctx.fillStyle = 'rgba(5, 10, 12, 0.56)';
  ctx.beginPath();
  ctx.moveTo(-halfW - 5, halfH - 4);
  ctx.lineTo(halfW - 4, halfH - 2);
  ctx.lineTo(halfW * 0.2, halfH + 4);
  ctx.lineTo(-halfW * 0.3, halfH + 2);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#091112';
  ctx.lineWidth = 2.4;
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

/**
 * Delikatna, naturalna piana wodna (alpha ~0.28-0.36) oplywajaca wylacznie
 * przednia linie styku unoszacego sie gruzu z tafla rzeki (bez bialych elips!).
 */
export function flushWaterFoamEllipses(ctx) {
  if (waterFoamEllipses.length > 0) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(205, 242, 250, 0.34)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let fi = 0; fi < waterFoamEllipses.length; fi += 2) {
      const fx = waterFoamEllipses[fi];
      const fw = Math.min(28, waterFoamEllipses[fi + 1] * 0.65);
      ctx.moveTo(fx - fw, 1303);
      ctx.quadraticCurveTo(fx, 1305.5, fx + fw, 1302.5);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(182, 232, 244, 0.20)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let fi = 0; fi < waterFoamEllipses.length; fi += 2) {
      const fx = waterFoamEllipses[fi];
      const fw = Math.min(20, waterFoamEllipses[fi + 1] * 0.45);
      ctx.moveTo(fx - fw * 0.8, 1306.5);
      ctx.lineTo(fx + fw * 0.6, 1306.5);
    }
    ctx.stroke();
    ctx.restore();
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
