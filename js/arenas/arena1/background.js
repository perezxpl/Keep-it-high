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
let _bgMobileCanvas = null;
let _bgLoadInit = false;
let _bgCacheBuilds = 0;
let _softPuffCanvas = null;
let _waterfallSillCanvas = null;

function isBgImageReady(img) {
  return !!(img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
}

function isMobileBgViewport() {
  if (typeof window === 'undefined') return false;
  const minDim = Math.min(window.innerWidth || 1920, window.innerHeight || 1080);
  return (
    ('ontouchstart' in window) ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
    minDim <= 768
  );
}

function bakeMobileBackgroundCanvas() {
  if (!isBgImageReady(_bgImg) || typeof document === 'undefined') return null;
  if (_bgMobileCanvas) return _bgMobileCanvas;
  const maxW = 1024;
  const maxH = 576;
  const iw = _bgImg.naturalWidth;
  const ih = _bgImg.naturalHeight;
  const ratio = Math.min(1, maxW / iw, maxH / ih);
  const tw = Math.max(1, Math.round(iw * ratio));
  const th = Math.max(1, Math.round(ih * ratio));
  const off = document.createElement('canvas');
  off.width = tw;
  off.height = th;
  const octx = off.getContext('2d');
  if (!octx) return null;
  octx.drawImage(_bgImg, 0, 0, iw, ih, 0, 0, tw, th);
  _bgMobileCanvas = off;
  _bgCacheBuilds++;
  return _bgMobileCanvas;
}

function ensureBackgroundAsset() {
  if (_bgLoadInit || typeof Image === 'undefined') return;
  _bgLoadInit = true;
  const img = new Image();
  img.onload = () => {
    if (isBgImageReady(img) && isMobileBgViewport()) {
      bakeMobileBackgroundCanvas();
    }
  };
  img.onerror = () => {};
  img.src = BG_IMAGE_URL;
  _bgImg = img;
}

if (typeof window !== 'undefined') {
  ensureBackgroundAsset();
}

export function prepareArena1BackgroundCache() {
  ensureBackgroundAsset();
  if (typeof document === 'undefined') return;
  getSoftCloudPuffCanvas();
  getWaterfallSillCanvas(ARENA_1_WATERFALL);
  if (isBgImageReady(_bgImg) && isMobileBgViewport() && !_bgMobileCanvas) {
    bakeMobileBackgroundCanvas();
  }
}

export function getArena1BackgroundStatus() {
  const useMobile = isMobileBgViewport() && !!_bgMobileCanvas;
  const activeSrc = useMobile ? _bgMobileCanvas : (isBgImageReady(_bgImg) ? _bgImg : null);
  const srcW = activeSrc ? (activeSrc.naturalWidth || activeSrc.width || 0) : 0;
  const srcH = activeSrc ? (activeSrc.naturalHeight || activeSrc.height || 0) : 0;
  return {
    srcW,
    srcH,
    isMobileBaked: useMobile,
    hasPuffCache: !!_softPuffCanvas,
    hasSillCache: !!_waterfallSillCanvas,
    cacheBuilds: _bgCacheBuilds
  };
}

function getWorldViewBounds(ctx, camera, padX = 80, padY = 80) {
  if (!camera || typeof camera !== 'object') {
    return { left: -200, right: 4200, top: -200, bottom: 4200 };
  }
  const zoom = camera.zoom || 1;
  const cw = (ctx?.canvas?.clientWidth) || (ctx?.canvas?.width) || 1920;
  const ch = (ctx?.canvas?.clientHeight) || (ctx?.canvas?.height) || 1080;
  const viewW = (typeof camera.viewWidth === 'number' && camera.viewWidth > 0) ? camera.viewWidth : (cw / zoom);
  const viewH = (typeof camera.viewHeight === 'number' && camera.viewHeight > 0) ? camera.viewHeight : (ch / zoom);
  const camX = camera.x || 0;
  const camY = camera.y || 0;
  return {
    left: camX - padX,
    right: camX + viewW + padX,
    top: camY - padY,
    bottom: camY + viewH + padY
  };
}

function getSoftCloudPuffCanvas() {
  if (_softPuffCanvas || typeof document === 'undefined') return _softPuffCanvas;
  const size = 128;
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

function getWaterfallSillCanvas(wf) {
  if (_waterfallSillCanvas || typeof document === 'undefined') return _waterfallSillCanvas;
  const padX = 34;
  const padTop = 20;
  const sillW = Math.ceil(wf.w + padX * 2);
  const sillH = 276;
  const off = document.createElement('canvas');
  off.width = sillW;
  off.height = sillH;
  const octx = off.getContext('2d');
  if (!octx) return null;

  const ox = padX;
  const ledgeLeft = ox - 28;
  const ledgeRight = ox + wf.w + 28;
  const ledgeTop = padTop - 12;

  const sillGrad = octx.createLinearGradient(0, ledgeTop, 0, ledgeTop + 260);
  sillGrad.addColorStop(0.0, '#1e3c47');
  sillGrad.addColorStop(0.55, '#132a33');
  sillGrad.addColorStop(1.0, '#0a1921');

  octx.beginPath();
  octx.moveTo(ledgeLeft, ledgeTop + 8);
  octx.lineTo(ox + 48, ledgeTop);
  octx.lineTo(ox + wf.w * 0.5, ledgeTop + 6);
  octx.lineTo(ox + wf.w - 44, ledgeTop - 2);
  octx.lineTo(ledgeRight, ledgeTop + 10);
  octx.lineTo(ledgeRight - 20, ledgeTop + 165);
  octx.lineTo(ox + wf.w * 0.65, ledgeTop + 245);
  octx.lineTo(ox + wf.w * 0.28, ledgeTop + 218);
  octx.lineTo(ledgeLeft + 24, ledgeTop + 145);
  octx.closePath();
  octx.fillStyle = sillGrad;
  octx.fill();

  octx.strokeStyle = 'rgba(94, 234, 212, 0.12)';
  octx.lineWidth = 2;
  octx.stroke();

  // Omszale glazy koryta na cofnietym progu
  octx.fillStyle = 'rgba(20, 72, 42, 0.72)';
  octx.beginPath();
  octx.ellipse(ox + 44, ledgeTop + 14, 34, 11, -0.08, 0, Math.PI * 2);
  octx.ellipse(ox + wf.w - 46, ledgeTop + 12, 36, 12, 0.08, 0, Math.PI * 2);
  octx.fill();

  // Woda naplywajaca w korycie nad progiem
  octx.fillStyle = 'rgba(125, 211, 252, 0.36)';
  octx.beginPath();
  octx.moveTo(ox + 34, ledgeTop + 2);
  octx.lineTo(ox + wf.w - 34, ledgeTop + 2);
  octx.lineTo(ox + wf.w - 22, padTop + 12);
  octx.lineTo(ox + 22, padTop + 12);
  octx.closePath();
  octx.fill();

  _waterfallSillCanvas = { canvas: off, offX: -padX, offY: -padTop, w: sillW, h: sillH };
  return _waterfallSillCanvas;
}

export function drawFeatheredCloudPuff(ctx, cx, cy, rx, ry, alpha = 0.55) {
  if (!ctx || alpha <= 0.005) return;
  const puffCanvas = getSoftCloudPuffCanvas();
  const clampedAlpha = Math.max(0, Math.min(1, alpha));
  if (puffCanvas) {
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * clampedAlpha;
    ctx.drawImage(puffCanvas, cx - rx, cy - ry, rx * 2, ry * 2);
    ctx.globalAlpha = prevAlpha;
    return;
  }
  ctx.save();
  ctx.globalAlpha = clampedAlpha;
  ctx.fillStyle = 'rgba(204, 251, 241, 0.65)';
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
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

  // Malarskie tlo arena1_bg.webp z przycinaniem do granic swiata [0..4000] i twardym clampem zrodla
  let bgSrc = null;
  if (isBgImageReady(_bgImg)) {
    if (isMobileBgViewport()) {
      bgSrc = _bgMobileCanvas || bakeMobileBackgroundCanvas() || _bgImg;
    } else {
      bgSrc = _bgImg;
    }
  }

  if (bgSrc) {
    const srcW = bgSrc.naturalWidth || bgSrc.width || 0;
    const srcH = bgSrc.naturalHeight || bgSrc.height || 0;
    const worldW = ARENA_1_CONFIG.width || 4000;
    const worldH = ARENA_1_CONFIG.height || 4000;

    // Przytnij widoczny obszar swiata do [0..worldW, 0..worldH] (nie rysuj tla pod czarnym marginesem dotykowym)
    const visWorldL = Math.max(0, camX);
    const visWorldR = Math.min(worldW, camX + viewW);
    const visWorldT = Math.max(0, camY);
    const visWorldB = Math.min(worldH, camY + viewH);

    if (srcW > 0 && srcH > 0 && visWorldR > visWorldL && visWorldB > visWorldT) {
      const destX = Math.max(0, ((visWorldL - camX) / Math.max(1, viewW)) * W);
      const destY = Math.max(0, ((visWorldT - camY) / Math.max(1, viewH)) * H);
      const destR = Math.min(W, ((visWorldR - camX) / Math.max(1, viewW)) * W);
      const destB = Math.min(H, ((visWorldB - camY) / Math.max(1, viewH)) * H);
      const destW = destR - destX;
      const destH = destB - destY;

      if (destW > 0.5 && destH > 0.5) {
        const targetW = W * 1.24;
        const targetH = H * 1.24;
        const coverScale = Math.max(targetW / srcW, targetH / srcH);
        const drawW = srcW * coverScale;
        const drawH = srcH * coverScale;

        const maxCamX = Math.max(1, worldW - viewW);
        const maxCamY = Math.max(1, worldH - viewH);
        const nx = Math.max(0, Math.min(1, camX / maxCamX));
        const ny = Math.max(0, Math.min(1, camY / maxCamY));

        const rawSx = (nx * (drawW - W) + destX) / coverScale;
        const rawSy = (ny * (drawH - H) + destY) / coverScale;
        const rawSw = destW / coverScale;
        const rawSh = destH / coverScale;

        const sx = Math.max(0, Math.min(srcW - 1, rawSx));
        const sy = Math.max(0, Math.min(srcH - 1, rawSy));
        const sw = Math.max(1, Math.min(srcW - sx, rawSw));
        const sh = Math.max(1, Math.min(srcH - sy, rawSh));

        ctx.drawImage(bgSrc, sx, sy, sw, sh, destX, destY, destW, destH);
      }
    }
  } else {
    drawFallbackAltitudeGradient(ctx, W, H, camY, viewH);
  }

  // KRYTYCZNY HOOK ETAPU 3: statek VTOL 2.5D za 6 gorami planu gry, przed calym tlem
  drawArena1BackAirspace(ctx, camera, animTime);
}

export function drawArena1BackClouds(ctx, cameraOrTime, animTime = 0) {
  if (!ctx) return;
  const hasCam = cameraOrTime && typeof cameraOrTime === 'object';
  const camera = hasCam ? cameraOrTime : null;
  const time = hasCam ? animTime : (typeof cameraOrTime === 'number' ? cameraOrTime : 0);

  const backY = ARENA_1_CONFIG.cloudBackY || 3600;
  const height = ARENA_1_CONFIG.height || 4000;
  const worldW = ARENA_1_CONFIG.width || 4000;
  const view = getWorldViewBounds(ctx, camera, 100, 100);

  if (view.bottom < backY - 40) return;

  const spanL = Math.max(0, view.left);
  const spanR = Math.min(worldW, view.right);
  if (spanR <= spanL) return;

  // Lagodny gradient bazowy za postaciami (tylko dla widocznego wycinka X)
  const backGrad = ctx.createLinearGradient(0, backY, 0, height);
  backGrad.addColorStop(0.00, 'rgba(94, 234, 212, 0)');
  backGrad.addColorStop(0.32, 'rgba(94, 234, 212, 0.28)');
  backGrad.addColorStop(0.70, 'rgba(153, 246, 228, 0.72)');
  backGrad.addColorStop(1.00, 'rgba(204, 251, 241, 0.96)');
  ctx.fillStyle = backGrad;
  ctx.fillRect(spanL, backY, spanR - spanL, height - backY + 80);

  // Miekkie pierzaste chmury z frustum cullingiem per-puff
  for (let i = 0; i < 11; i++) {
    const baseX = i * 390 - 40;
    const drift = Math.sin(time * 0.28 + i * 0.9) * 44;
    const cx = baseX + drift;
    const rx = 215 + (i % 3) * 60;
    if (cx + rx < view.left || cx - rx > view.right) continue;
    const bob = Math.cos(time * 0.36 + i * 1.1) * 14;
    const ry = 76 + (i % 2) * 24;
    drawFeatheredCloudPuff(ctx, cx, backY + 150 + bob, rx, ry, 0.42);
  }
}

export function drawArena1WaterfallAndLedge(ctx, cameraOrTime, animTime = 0) {
  if (!ctx) return;
  const hasCam = cameraOrTime && typeof cameraOrTime === 'object';
  const camera = hasCam ? cameraOrTime : null;
  const time = hasCam ? animTime : (typeof cameraOrTime === 'number' ? cameraOrTime : 0);

  const wf = ARENA_1_WATERFALL;
  const view = getWorldViewBounds(ctx, camera, 80, 80);

  // Frustum culling calego wodospadu i progu skalnego
  if (
    view.right < wf.x - 60 ||
    view.left > wf.x + wf.w + 60 ||
    view.bottom < wf.topY - 40 ||
    view.top > wf.bottomY + 120
  ) {
    return;
  }

  ctx.save();

  // 1. Cofniety w glab 2.5D skalny prog (wypieczony 1x do offscreen canvasu)
  if (view.top < wf.topY + 270 && view.bottom > wf.topY - 30) {
    const sill = getWaterfallSillCanvas(wf);
    if (sill) {
      ctx.drawImage(sill.canvas, wf.x + sill.offX, wf.topY + sill.offY, sill.w, sill.h);
    }
  }

  // 2. Organiczny wodospad o zmiekczonych krawedziach - przyciety pionowo do widoku kamery
  const streamLeft = wf.x + 6;
  const streamW = wf.w - 12;
  const streamMidX = wf.x + wf.w * 0.5;
  const fallH = wf.bottomY - wf.topY;
  const visTopY = Math.max(wf.topY + 2, Math.floor((view.top - 120) / 120) * 120);
  const visBotY = Math.min(wf.bottomY, Math.ceil((view.bottom + 120) / 120) * 120);

  if (visBotY > visTopY) {
    const horizFade = ctx.createLinearGradient(streamLeft, 0, streamLeft + streamW, 0);
    horizFade.addColorStop(0.00, 'rgba(125, 211, 252, 0)');
    horizFade.addColorStop(0.18, 'rgba(125, 211, 252, 0.28)');
    horizFade.addColorStop(0.50, 'rgba(186, 230, 253, 0.52)');
    horizFade.addColorStop(0.82, 'rgba(94, 234, 212, 0.28)');
    horizFade.addColorStop(1.00, 'rgba(94, 234, 212, 0)');
    ctx.fillStyle = horizFade;

    const stepY = 120;
    ctx.beginPath();
    ctx.moveTo(streamLeft + 24, visTopY);
    for (let y = visTopY + 40; y <= visBotY; y += stepY) {
      const waveR = Math.sin(y * 0.009 - time * 3.1) * 14 + Math.cos(y * 0.021) * 6;
      ctx.lineTo(streamLeft + streamW - 18 + waveR, y);
    }
    for (let y = visBotY; y >= visTopY + 40; y -= stepY) {
      const waveL = Math.cos(y * 0.008 - time * 2.8) * 14 + Math.sin(y * 0.019) * 6;
      ctx.lineTo(streamLeft + 18 + waveL, y);
    }
    ctx.closePath();
    ctx.fill();

    // 3. Falujace wstegi piany - rysowane tylko w widocznym zakresie Y
    const ribbonSpecs = [
      { speed: 175, alpha: 0.26, width: 10, count: 4, phaseMul: 0.008 },
      { speed: 265, alpha: 0.42, width: 5, count: 5, phaseMul: 0.014 },
      { speed: 365, alpha: 0.58, width: 2.2, count: 6, phaseMul: 0.021 }
    ];
    ctx.lineCap = 'round';
    for (let r = 0; r < ribbonSpecs.length; r++) {
      const sp = ribbonSpecs[r];
      ctx.strokeStyle = `rgba(240, 249, 255, ${sp.alpha})`;
      ctx.lineWidth = sp.width;
      ctx.beginPath();
      for (let s = 0; s < sp.count; s++) {
        const frac = (s + 0.5) / sp.count;
        const baseX = wf.x + 34 + frac * (wf.w - 68);
        const offset = (time * sp.speed + s * 91 + r * 43) % 240;
        const firstStep = Math.max(0, Math.floor((visTopY - (wf.topY + 8 + offset)) / 240));
        const startY = wf.topY + 8 + offset + firstStep * 240;
        const maxY = Math.min(wf.bottomY - 80, visBotY);
        for (let y = startY; y < maxY; y += 240) {
          const yEnd = Math.min(wf.bottomY, y + 78);
          const w0 = Math.sin(y * sp.phaseMul - time * 2.6 + s) * 8;
          const w1 = Math.sin(yEnd * sp.phaseMul - time * 2.6 + s) * 8;
          ctx.moveTo(baseX + w0, y);
          ctx.lineTo(baseX + w1, yEnd);
        }
      }
      ctx.stroke();
    }
  }

  // Spieniona korona na krawedzi skaly i drobne krople (tylko gdy gora wodospadu w widoku)
  if (view.top < wf.topY + 200 && view.bottom > wf.topY - 40) {
    drawFeatheredCloudPuff(ctx, streamMidX, wf.topY + 12, wf.w * 0.42, 22, 0.55);
    ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
    ctx.beginPath();
    for (let d = 0; d < 10; d++) {
      const tDrop = (time * 1.15 + d * 0.21) % 1;
      const dx = wf.x + 26 + ((d * 47) % (wf.w - 52)) + Math.sin(d + time * 3.2) * 8;
      const dy = wf.topY + 10 + tDrop * 155;
      const rad = 1.8 + (d % 3) * 0.7;
      ctx.moveTo(dx + rad, dy);
      ctx.arc(dx, dy, rad, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  // Gesta pulsujaca mgielka u podstawy wodospadu (tylko gdy dol wodospadu w widoku)
  if (view.bottom > wf.bottomY - 320) {
    const mistBaseY = (ARENA_1_CONFIG.cloudFogY || 3680) + 52;
    for (let m = 0; m < 4; m++) {
      const mx = wf.x + 30 + m * 64 + Math.sin(time * 1.1 + m * 1.4) * 20;
      const my = mistBaseY + Math.cos(time * 1.5 + m) * 14;
      const pulse = 0.40 + 0.14 * Math.sin(time * 1.9 + m * 0.8);
      drawFeatheredCloudPuff(ctx, mx, my, 88 + (m % 2) * 24, 42, pulse);
    }

    const tailTop = wf.bottomY - Math.min(260, fallH * 0.15);
    const tailFade = ctx.createLinearGradient(0, tailTop, 0, wf.bottomY);
    tailFade.addColorStop(0.0, 'rgba(204, 251, 241, 0)');
    tailFade.addColorStop(1.0, 'rgba(204, 251, 241, 0.28)');
    ctx.fillStyle = tailFade;
    ctx.fillRect(streamLeft, tailTop, streamW, wf.bottomY - tailTop);
  }

  ctx.restore();
}
