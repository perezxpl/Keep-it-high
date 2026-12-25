// =============================================================================
// ARENAS/ARENA3/WATER.JS - WARSTWA 4: ZYWA NOCNA RZEKA ARENY 3
// Wielowarstwowa tafla z pre-baked glebia, podwodnymi pradami, dwoma falami,
// tanczacymi refleksami ksiezyca, falami wokol pylonow i dryfujaca mgla.
// ZERO ctx.shadowBlur, ZERO ctx.clip(), ZERO alokacji gradientow w petli draw().
// =============================================================================

import {
  animTime,
  WATER_RIPPLES
} from './state.js';

import { getArena3BackdropSprites } from './backdrop.js';

const waterCache = {
  ready: false,
  riverBodyStrip: null,
  surfaceMistStrip: null,
  causticTile: null
};

// Pre-alokowane dryfujace liscie / galazki na powierzchni rzeki (0 alokacji w draw)
const FLOATING_FOLIAGE = [
  { baseX: 1710, span: 90, speed: 0.28, phase: 0.4, rx: 9, ry: 3.2 },
  { baseX: 1940, span: 130, speed: 0.22, phase: 1.9, rx: 11, ry: 3.5 },
  { baseX: 2180, span: 150, speed: 0.25, phase: 3.2, rx: 8, ry: 2.8 },
  { baseX: 2410, span: 120, speed: 0.20, phase: 4.7, rx: 10, ry: 3.4 },
  { baseX: 2680, span: 85, speed: 0.30, phase: 5.5, rx: 8, ry: 3.0 }
];

// Podwodne glazy przy obu skarpach (widoczne przez polprzezroczysta wode)
const SUBMERGED_BOULDERS = [
  { x: 1650, y: 1358, rx: 46, ry: 24 },
  { x: 1730, y: 1372, rx: 58, ry: 26 },
  { x: 1845, y: 1384, rx: 44, ry: 18 },
  { x: 2555, y: 1382, rx: 48, ry: 19 },
  { x: 2670, y: 1370, rx: 56, ry: 25 },
  { x: 2748, y: 1356, rx: 44, ry: 22 }
];

function createOffscreen(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function initWaterCaches() {
  if (waterCache.ready || typeof document === 'undefined') return;

  // 1. Pre-baked pionowy profil glebi nocnej rzeki (1 x 110)
  const body = createOffscreen(1, 110);
  if (body) {
    const bctx = body.getContext('2d');
    if (bctx) {
      const g = bctx.createLinearGradient(0, 0, 0, 110);
      g.addColorStop(0.00, 'rgba(34, 124, 148, 0.74)');
      g.addColorStop(0.18, 'rgba(18, 78, 108, 0.86)');
      g.addColorStop(0.50, 'rgba(9, 42, 66, 0.94)');
      g.addColorStop(0.82, 'rgba(5, 22, 38, 0.97)');
      g.addColorStop(1.00, 'rgba(3, 12, 22, 0.99)');
      bctx.fillStyle = g;
      bctx.fillRect(0, 0, 1, 110);
    }
    waterCache.riverBodyStrip = body;
  }

  // 2. Pre-baked miekka poswiata wilgotnej mgly znad rzeki (1 x 72)
  const mist = createOffscreen(1, 72);
  if (mist) {
    const mctx = mist.getContext('2d');
    if (mctx) {
      const mg = mctx.createLinearGradient(0, 0, 0, 72);
      mg.addColorStop(0.00, 'rgba(116, 206, 222, 0.00)');
      mg.addColorStop(0.55, 'rgba(84, 178, 198, 0.07)');
      mg.addColorStop(1.00, 'rgba(128, 218, 232, 0.16)');
      mctx.fillStyle = mg;
      mctx.fillRect(0, 0, 1, 72);
    }
    waterCache.surfaceMistStrip = mist;
  }

  // 3. Pre-baked wstegi podwodnych pradow i załamań swiatla ksiezyca (600 x 80)
  const caustics = createOffscreen(600, 80);
  if (caustics) {
    const cctx = caustics.getContext('2d');
    if (cctx) {
      cctx.lineCap = 'round';
      for (let row = 0; row < 4; row++) {
        const yBase = 12 + row * 17;
        const alpha = 0.14 - row * 0.025;
        cctx.strokeStyle = `rgba(126, 222, 238, ${alpha.toFixed(3)})`;
        cctx.lineWidth = 3.2 - row * 0.5;
        cctx.beginPath();
        for (let seg = 0; seg < 6; seg++) {
          const sx = seg * 100 + (row % 2) * 35;
          cctx.moveTo(sx + 8, yBase);
          cctx.quadraticCurveTo(sx + 44, yBase + (row % 2 === 0 ? 5 : -5), sx + 82, yBase);
        }
        cctx.stroke();
      }
    }
    waterCache.causticTile = caustics;
  }

  waterCache.ready = true;
}

export function resetWaterRenderCache() {
  waterCache.ready = false;
  waterCache.riverBodyStrip = null;
  waterCache.surfaceMistStrip = null;
  waterCache.causticTile = null;
}

function getWaveY(wx, t) {
  return 1300 + Math.sin(wx * 0.021 + t * 2.5) * 4.2 + Math.cos(wx * 0.010 - t * 1.7) * 2.4;
}

export function drawRiverWaterZone(ctx, camL, camR) {
  if (camL >= 2850 || camR <= 1550) return;

  initWaterCaches();

  const x0 = Math.max(1600, Math.floor((camL - 40) / 40) * 40);
  const x1 = Math.min(2800, Math.ceil((camR + 40) / 40) * 40);
  const spanW = x1 - x0;
  if (spanW <= 0) return;

  ctx.save();

  // 1. Subtelna wilgotna poswiata unoszaca sie nad powierzchnia rzeki
  if (waterCache.surfaceMistStrip) {
    ctx.drawImage(waterCache.surfaceMistStrip, x0, 1236, spanW, 72);
  }

  // 2. Tylna, ciemniejsza fala na dalszym planie tafli
  ctx.fillStyle = 'rgba(11, 56, 82, 0.72)';
  ctx.beginPath();
  ctx.moveTo(x0, 1326);
  for (let wx = x0; wx <= x1; wx += 36) {
    const backY = 1296 + Math.sin(wx * 0.017 - animTime * 1.9 + 1.2) * 3.2;
    ctx.lineTo(wx, backY);
  }
  ctx.lineTo(x1, 1326);
  ctx.closePath();
  ctx.fill();

  // 3. Glowne cialo rzeki (pre-baked strip, ZERO per-frame gradient!)
  if (waterCache.riverBodyStrip) {
    ctx.drawImage(waterCache.riverBodyStrip, x0, 1298, spanW, 102);
  } else {
    ctx.fillStyle = 'rgba(14, 68, 98, 0.88)';
    ctx.fillRect(x0, 1298, spanW, 102);
  }

  // 4. Podwodne glazy przy skarpach widoczne w ciemnej toni
  ctx.fillStyle = 'rgba(4, 16, 24, 0.65)';
  ctx.beginPath();
  for (let i = 0; i < SUBMERGED_BOULDERS.length; i++) {
    const b = SUBMERGED_BOULDERS[i];
    if (b.x + b.rx < x0 || b.x - b.rx > x1) continue;
    ctx.moveTo(b.x + b.rx, b.y);
    ctx.ellipse(b.x, b.y, b.rx, b.ry, 0, 0, Math.PI * 2);
  }
  ctx.fill();

  // 5. Plynace podwodne pasma swiatla i pradu (pre-baked causticTile)
  if (waterCache.causticTile) {
    const drift = ((animTime * 22) % 600 + 600) % 600;
    const startTileX = 1600 - drift;
    for (let tx = startTileX; tx < 2800; tx += 600) {
      const drawL = Math.max(1600, tx);
      const drawR = Math.min(2800, tx + 600);
      const dw = drawR - drawL;
      if (dw <= 2 || drawR < x0 || drawL > x1) continue;
      const sx = drawL - tx;
      ctx.drawImage(waterCache.causticTile, sx, 0, dw, 80, drawL, 1310, dw, 78);
    }
  }

  // 6. Polprzezroczysta przednia fala tafli
  ctx.fillStyle = 'rgba(38, 142, 168, 0.42)';
  ctx.beginPath();
  ctx.moveTo(x0, 1336);
  for (let wx = x0; wx <= x1; wx += 28) {
    ctx.lineTo(wx, getWaveY(wx, animTime));
  }
  ctx.lineTo(x1, 1336);
  ctx.closePath();
  ctx.fill();

  // 7. Chlodny ksiezycowy grzbiet piany na linii fal (1 batch stroke)
  ctx.strokeStyle = 'rgba(186, 242, 252, 0.78)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  for (let wx = x0; wx <= x1; wx += 28) {
    const wy = getWaveY(wx, animTime);
    if (wx === x0) ctx.moveTo(wx, wy);
    else ctx.lineTo(wx, wy);
  }
  ctx.stroke();

  // 8. Tanczace ksiezycowe refleksy na tafli wody (1 batch stroke)
  ctx.strokeStyle = 'rgba(218, 250, 255, 0.46)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let wx = Math.max(1620, x0); wx < Math.min(2780, x1); wx += 54) {
    const wy = getWaveY(wx, animTime) + 4 + ((wx % 108) === 0 ? 4 : 0);
    const len = 14 + Math.sin(wx * 0.04 + animTime * 3.1) * 9;
    ctx.moveTo(wx, wy);
    ctx.lineTo(wx + len, wy);
  }
  ctx.stroke();

  // 9. Kregi fal wokol obu kesonow pylonow mostu (X=1755, X=2645)
  ctx.strokeStyle = 'rgba(176, 236, 248, 0.44)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  const pylonXs = [1755, 2645];
  for (let pi = 0; pi < pylonXs.length; pi++) {
    const px = pylonXs[pi];
    if (px + 70 < x0 || px - 70 > x1) continue;
    const pPhase1 = (animTime * 0.55 + pi * 0.5) % 1;
    const pPhase2 = (animTime * 0.55 + pi * 0.5 + 0.5) % 1;
    const r1 = 34 + pPhase1 * 32;
    const r2 = 34 + pPhase2 * 32;
    ctx.moveTo(px + r1, 1304);
    ctx.ellipse(px, 1304, r1, 4.5 + pPhase1 * 2.5, 0, 0, Math.PI * 2);
    ctx.moveTo(px + r2, 1305);
    ctx.ellipse(px, 1305, r2, 4.5 + pPhase2 * 2.5, 0, 0, Math.PI * 2);
  }
  ctx.stroke();

  // 10. Delikatne babelki / refleksy nurtu (WATER_RIPPLES)
  ctx.fillStyle = 'rgba(196, 244, 255, 0.34)';
  ctx.beginPath();
  for (let i = 0; i < WATER_RIPPLES.length; i++) {
    const rip = WATER_RIPPLES[i];
    if (rip.x < x0 - 10 || rip.x > x1 + 10) continue;
    const ry = rip.y + Math.sin(animTime * 2.0 + rip.phase) * 5;
    ctx.moveTo(rip.x + rip.r, ry);
    ctx.ellipse(rip.x, ry, rip.r * 1.15, rip.r * 0.45, 0, 0, Math.PI * 2);
  }
  ctx.fill();

  // 11. Dryfujace ciemne liscie wodne na fali
  ctx.fillStyle = '#0e2d1b';
  ctx.beginPath();
  for (let i = 0; i < FLOATING_FOLIAGE.length; i++) {
    const fl = FLOATING_FOLIAGE[i];
    const fx = fl.baseX + Math.sin(animTime * fl.speed + fl.phase) * fl.span;
    if (fx < x0 - 16 || fx > x1 + 16) continue;
    const fy = getWaveY(fx, animTime) + 1;
    ctx.moveTo(fx + fl.rx, fy);
    ctx.ellipse(fx, fy, fl.rx, fl.ry, 0, 0, Math.PI * 2);
  }
  ctx.fill();

  // 12. Niska dryfujaca mgla nad powierzchnia rzeki (pre-baked mistPuffSprite)
  const sprites = getArena3BackdropSprites();
  if (sprites.mistPuffSprite) {
    ctx.save();
    for (let m = 0; m < 3; m++) {
      const mx = 1760 + m * 420 + Math.sin(animTime * 0.24 + m * 2.1) * 75;
      if (mx + 220 < x0 || mx - 220 > x1) continue;
      ctx.globalAlpha = 0.20 + 0.06 * Math.sin(animTime * 0.6 + m);
      ctx.drawImage(sprites.mistPuffSprite, mx - 190, 1252, 380, 74);
    }
    ctx.restore();
  }

  // 13. Subtelny wojskowy napis ostrzegawczy na dnie kanalu
  if (2200 >= x0 - 180 && 2200 <= x1 + 180) {
    ctx.font = 'bold 14px monospace';
    ctx.fillStyle = 'rgba(226, 98, 98, 0.36)';
    ctx.textAlign = 'center';
    ctx.fillText('GLEBIA RZEKI // ZAGROZENIE', 2200, 1378);
  }

  ctx.restore();
}
