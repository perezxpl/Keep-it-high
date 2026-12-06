// =========================================================================
// ARENAS/ARENA1/BACKGROUND.JS - MALARSKIE TLO WEBP, WODOSPAD I MIEKKIE CHMURY
// Hybryda: arena1_bg.webp z paralaksa + organiczny wodospad + pierzaste chmury radialne
// ZERO ctx.shadowBlur, ZERO ctx.filter, ZERO EMOJIS
// =========================================================================

import {
  ARENA_1_CONFIG,
  ARENA_1_WATERFALL
} from './layout.js';

const BG_IMAGE_URL = 'assets/arena1_bg.webp';

// Punkt rozszerzenia dla przyszlego statku VTOL 2.5D (Etap 3) - rysowany ZA gorami, NA tle
export function drawArena1BackAirspace(ctx, camera, animTime) {}

let _bgImg = null;
let _bgLoadInit = false;
let _softPuffCanvas = null;

function isBgImageReady(img) {
  return !!(img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
}

function ensureBackgroundAsset() {
  if (_bgLoadInit || typeof Image === 'undefined') return;
  _bgLoadInit = true;
  const img = new Image();
  img.onerror = () => {};
  img.src = BG_IMAGE_URL;
  _bgImg = img;
}

if (typeof window !== 'undefined') {
  ensureBackgroundAsset();
}

function getSoftCloudPuffCanvas() {
  if (_softPuffCanvas || typeof document === 'undefined') return _softPuffCanvas;
  const size = 160;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  if (!octx) return null;

  const r = size * 0.5;
  const grad = octx.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0.00, 'rgba(220, 252, 246, 1.0)');
  grad.addColorStop(0.38, 'rgba(204, 251, 241, 0.72)');
  grad.addColorStop(0.72, 'rgba(153, 246, 228, 0.24)');
  grad.addColorStop(1.00, 'rgba(153, 246, 228, 0.0)');
  octx.fillStyle = grad;
  octx.fillRect(0, 0, size, size);

  _softPuffCanvas = off;
  return _softPuffCanvas;
}

export function drawFeatheredCloudPuff(ctx, cx, cy, rx, ry, alpha = 0.55) {
  if (!ctx || alpha <= 0.005) return;
  const puffCanvas = getSoftCloudPuffCanvas();
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  if (puffCanvas) {
    ctx.drawImage(puffCanvas, cx - rx, cy - ry, rx * 2, ry * 2);
  } else {
    const r = Math.max(rx, ry);
    ctx.translate(cx, cy);
    ctx.scale(rx / Math.max(1, r), ry / Math.max(1, r));
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    grad.addColorStop(0.0, 'rgba(220, 252, 246, 1)');
    grad.addColorStop(0.55, 'rgba(153, 246, 228, 0.45)');
    grad.addColorStop(1.0, 'rgba(153, 246, 228, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFallbackAltitudeGradient(ctx, W, H, camY, viewH) {
  const worldTopY = camY;
  const worldBotY = camY + viewH;
  const spanY = Math.max(1, worldBotY - worldTopY);
  const skyStartY = ((0 - worldTopY) / spanY) * H;
  const skyEndY = ((4000 - worldTopY) / spanY) * H;

  const skyGrad = ctx.createLinearGradient(0, skyStartY, 0, skyEndY);
  skyGrad.addColorStop(0.00, '#7dd3fc');
  skyGrad.addColorStop(0.24, '#38bdf8');
  skyGrad.addColorStop(0.54, '#0e7490');
  skyGrad.addColorStop(0.84, '#115e59');
  skyGrad.addColorStop(1.00, '#ccfbf1');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, W, H);
}

export function drawArena1BackgroundLayers(ctx, camera, animTime = 0) {
  if (!ctx) return;
  ensureBackgroundAsset();

  const W = (ctx.canvas && ctx.canvas.clientWidth) ? ctx.canvas.clientWidth : (ctx.canvas?.width || 1920);
  const H = (ctx.canvas && ctx.canvas.clientHeight) ? ctx.canvas.clientHeight : (ctx.canvas?.height || 1080);
  const camX = camera ? (camera.x || 0) : 0;
  const camY = camera ? (camera.y || 0) : 0;
  const zoom = (camera && camera.zoom) ? camera.zoom : 1;
  const viewW = (camera && typeof camera.viewWidth === 'number' && camera.viewWidth > 0) ? camera.viewWidth : (W / zoom);
  const viewH = (camera && typeof camera.viewHeight === 'number' && camera.viewHeight > 0) ? camera.viewHeight : (H / zoom);

  drawFallbackAltitudeGradient(ctx, W, H, camY, viewH);

  // Malarskie tlo arena1_bg.webp z plynna paralaksa bez ucinania i bez deformacji proporcji
  if (isBgImageReady(_bgImg)) {
    const iw = _bgImg.naturalWidth;
    const ih = _bgImg.naturalHeight;
    const targetW = W * 1.24;
    const targetH = H * 1.24;
    const coverScale = Math.max(targetW / iw, targetH / ih);
    const drawW = iw * coverScale;
    const drawH = ih * coverScale;

    const maxCamX = Math.max(1, (ARENA_1_CONFIG.width || 4000) - viewW);
    const maxCamY = Math.max(1, (ARENA_1_CONFIG.height || 4000) - viewH);
    const nx = Math.max(0, Math.min(1, camX / maxCamX));
    const ny = Math.max(0, Math.min(1, camY / maxCamY));

    const dx = -nx * (drawW - W);
    const dy = -ny * (drawH - H);
    ctx.drawImage(_bgImg, dx, dy, drawW, drawH);
  }

  // KRYTYCZNY HOOK ETAPU 3: statek VTOL 2.5D za 6 gorami planu gry, przed calym tlem
  drawArena1BackAirspace(ctx, camera, animTime);
}

export function drawArena1BackClouds(ctx, animTime = 0) {
  if (!ctx) return;
  const backY = ARENA_1_CONFIG.cloudBackY || 3600;
  const height = ARENA_1_CONFIG.height || 4000;
  const worldW = ARENA_1_CONFIG.width || 4000;

  // Lagodny gradient bazowy za postaciami
  const backGrad = ctx.createLinearGradient(0, backY, 0, height);
  backGrad.addColorStop(0.00, 'rgba(94, 234, 212, 0)');
  backGrad.addColorStop(0.32, 'rgba(94, 234, 212, 0.28)');
  backGrad.addColorStop(0.70, 'rgba(153, 246, 228, 0.72)');
  backGrad.addColorStop(1.00, 'rgba(204, 251, 241, 0.96)');
  ctx.fillStyle = backGrad;
  ctx.fillRect(0, backY, worldW, height - backY + 80);

  // Miekkie pierzaste chmury z radialnych gradientow (zero ostrych elips)
  for (let i = 0; i < 14; i++) {
    const baseX = i * 310 - 60;
    const drift = Math.sin(animTime * 0.28 + i * 0.9) * 44;
    const bob = Math.cos(animTime * 0.36 + i * 1.1) * 14;
    const rx = 210 + (i % 3) * 65;
    const ry = 76 + (i % 2) * 24;
    drawFeatheredCloudPuff(ctx, baseX + drift, backY + 150 + bob, rx, ry, 0.42);
  }
}

export function drawArena1WaterfallAndLedge(ctx, animTime = 0) {
  if (!ctx) return;
  const wf = ARENA_1_WATERFALL;
  const ledgeLeft = wf.x - 28;
  const ledgeRight = wf.x + wf.w + 28;
  const ledgeTop = wf.topY - 12;

  ctx.save();
  // 1. Cofniety w glab 2.5D skalny prog i koryto rzeczne (BEZ kolizji - pelny przelot!)
  const sillGrad = ctx.createLinearGradient(0, ledgeTop, 0, ledgeTop + 260);
  sillGrad.addColorStop(0.0, '#1e3c47');
  sillGrad.addColorStop(0.55, '#132a33');
  sillGrad.addColorStop(1.0, '#0a1921');

  ctx.beginPath();
  ctx.moveTo(ledgeLeft, ledgeTop + 8);
  ctx.lineTo(wf.x + 48, ledgeTop);
  ctx.lineTo(wf.x + wf.w * 0.5, ledgeTop + 6);
  ctx.lineTo(wf.x + wf.w - 44, ledgeTop - 2);
  ctx.lineTo(ledgeRight, ledgeTop + 10);
  ctx.lineTo(ledgeRight - 20, ledgeTop + 165);
  ctx.lineTo(wf.x + wf.w * 0.65, ledgeTop + 245);
  ctx.lineTo(wf.x + wf.w * 0.28, ledgeTop + 218);
  ctx.lineTo(ledgeLeft + 24, ledgeTop + 145);
  ctx.closePath();
  ctx.fillStyle = sillGrad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(94, 234, 212, 0.12)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Omszale glazy koryta na cofniętym progu
  ctx.fillStyle = 'rgba(20, 72, 42, 0.72)';
  ctx.beginPath();
  ctx.ellipse(wf.x + 44, ledgeTop + 14, 34, 11, -0.08, 0, Math.PI * 2);
  ctx.ellipse(wf.x + wf.w - 46, ledgeTop + 12, 36, 12, 0.08, 0, Math.PI * 2);
  ctx.fill();

  // Woda naplywajaca w korycie nad progiem
  ctx.fillStyle = 'rgba(125, 211, 252, 0.36)';
  ctx.beginPath();
  ctx.moveTo(wf.x + 34, ledgeTop + 2);
  ctx.lineTo(wf.x + wf.w - 34, ledgeTop + 2);
  ctx.lineTo(wf.x + wf.w - 22, wf.topY + 12);
  ctx.lineTo(wf.x + 22, wf.topY + 12);
  ctx.closePath();
  ctx.fill();

  // 2. Organiczny wodospad o zmiekczonych krawedziach bocznych (koniec ze "szklanym szybem")
  const streamLeft = wf.x + 6;
  const streamW = wf.w - 12;
  const streamMidX = wf.x + wf.w * 0.5;
  const fallH = wf.bottomY - wf.topY;

  // Poziomy gradient zmiekczajacy krawedzie wodospadu do alpha = 0 po obu stronach
  const horizFade = ctx.createLinearGradient(streamLeft, 0, streamLeft + streamW, 0);
  horizFade.addColorStop(0.00, 'rgba(125, 211, 252, 0)');
  horizFade.addColorStop(0.18, 'rgba(125, 211, 252, 0.28)');
  horizFade.addColorStop(0.50, 'rgba(186, 230, 253, 0.52)');
  horizFade.addColorStop(0.82, 'rgba(94, 234, 212, 0.28)');
  horizFade.addColorStop(1.00, 'rgba(94, 234, 212, 0)');
  ctx.fillStyle = horizFade;

  // Falowany, nieregularnie poszarpany kontur calego strumienia
  const stepY = 120;
  ctx.beginPath();
  ctx.moveTo(streamLeft + 24, wf.topY + 2);
  for (let y = wf.topY + 40; y <= wf.bottomY; y += stepY) {
    const waveR = Math.sin(y * 0.009 - animTime * 3.1) * 14 + Math.cos(y * 0.021) * 6;
    ctx.lineTo(streamLeft + streamW - 18 + waveR, y);
  }
  for (let y = wf.bottomY; y >= wf.topY + 40; y -= stepY) {
    const waveL = Math.cos(y * 0.008 - animTime * 2.8) * 14 + Math.sin(y * 0.019) * 6;
    ctx.lineTo(streamLeft + 18 + waveL, y);
  }
  ctx.closePath();
  ctx.fill();

  // 3. Falujace wstegi piany splywajace z roznymi predkosciami
  const ribbonSpecs = [
    { speed: 175, alpha: 0.26, width: 10, count: 4, phaseMul: 0.008 },
    { speed: 265, alpha: 0.42, width: 5, count: 6, phaseMul: 0.014 },
    { speed: 365, alpha: 0.58, width: 2.2, count: 8, phaseMul: 0.021 }
  ];
  ctx.lineCap = 'round';
  for (let r = 0; r < ribbonSpecs.length; r++) {
    const sp = ribbonSpecs[r];
    ctx.strokeStyle = `rgba(240, 249, 255, ${sp.alpha})`;
    ctx.lineWidth = sp.width;
    for (let s = 0; s < sp.count; s++) {
      const frac = (s + 0.5) / sp.count;
      const baseX = wf.x + 34 + frac * (wf.w - 68);
      const offset = (animTime * sp.speed + s * 91 + r * 43) % 240;
      ctx.beginPath();
      for (let y = wf.topY + 8 + offset; y < wf.bottomY - 80; y += 240) {
        const yEnd = Math.min(wf.bottomY, y + 78);
        const w0 = Math.sin(y * sp.phaseMul - animTime * 2.6 + s) * 8;
        const w1 = Math.sin(yEnd * sp.phaseMul - animTime * 2.6 + s) * 8;
        ctx.moveTo(baseX + w0, y);
        ctx.lineTo(baseX + w1, yEnd);
      }
      ctx.stroke();
    }
  }

  // Spieniona korona na krawedzi skaly i drobne krople/rozbryzgi
  drawFeatheredCloudPuff(ctx, streamMidX, wf.topY + 12, wf.w * 0.42, 22, 0.55);
  ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
  for (let d = 0; d < 14; d++) {
    const tDrop = (animTime * 1.15 + d * 0.21) % 1;
    const dx = wf.x + 26 + ((d * 47) % (wf.w - 52)) + Math.sin(d + animTime * 3.2) * 8;
    const dy = wf.topY + 10 + tDrop * 155;
    ctx.beginPath();
    ctx.arc(dx, dy, 1.8 + (d % 3) * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gesta pulsujaca mgielka u podstawy wodospadu przy wejsciu w morze chmur
  const mistBaseY = (ARENA_1_CONFIG.cloudFogY || 3680) + 52;
  for (let m = 0; m < 5; m++) {
    const mx = wf.x + 25 + m * 52 + Math.sin(animTime * 1.1 + m * 1.4) * 20;
    const my = mistBaseY + Math.cos(animTime * 1.5 + m) * 14;
    const pulse = 0.40 + 0.14 * Math.sin(animTime * 1.9 + m * 0.8);
    drawFeatheredCloudPuff(ctx, mx, my, 85 + (m % 2) * 25, 42, pulse);
  }

  // Pionowe wygladzenie dolu strumienia przed morzem chmur (bez ostrej poziomej krawedzi)
  const tailFade = ctx.createLinearGradient(0, wf.bottomY - Math.min(260, fallH * 0.15), 0, wf.bottomY);
  tailFade.addColorStop(0.0, 'rgba(204, 251, 241, 0)');
  tailFade.addColorStop(1.0, 'rgba(204, 251, 241, 0.28)');
  ctx.fillStyle = tailFade;
  ctx.fillRect(streamLeft, wf.bottomY - 260, streamW, 260);

  ctx.restore();
}
