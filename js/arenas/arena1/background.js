// =========================================================================
// ARENAS/ARENA1/BACKGROUND.JS - MALARSKIE TLO WEBP, WODOSPAD I MIEKKIE CHMURY
// Hybryda: arena1_bg.webp z paralaksa + organiczny wodospad + pierzaste chmury radialne
// ZERO ctx.shadowBlur, ZERO ctx.filter, ZERO EMOJIS
// =========================================================================

import {
  ARENA_1_CONFIG,
  ARENA_1_WATERFALL
} from './layout.js';
import {
  drawArena1Airship,
  prepareArena1AirshipBuffers
} from './airship.js';
import {
  drawArena1AirshipCombatBackdrop,
  prepareArena1AirshipCombatBuffers
} from './airshipCombat.js';

const BG_IMAGE_URL = 'assets/arena1_bg.webp';

// Etap 3/4: Statek szturmowy VTOL 2.5D w tle (ZA 9 gorami, PRZED arena1_bg.webp) + efekty bojowe kadluba
export function drawArena1BackAirspace(ctx, camera, animTime = 0) {
  drawArena1Airship(ctx, camera, animTime);
  drawArena1AirshipCombatBackdrop(ctx, camera, animTime);
}

let _bgImg = null;
let _bgMobileCanvas = null;
let _bgLoadInit = false;
let _bgCacheBuilds = 0;
let _softPuffCanvas = null;
let _softSprayPuffCanvas = null;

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
  prepareArena1AirshipBuffers();
  prepareArena1AirshipCombatBuffers();
  if (typeof document === 'undefined') return;
  getSoftCloudPuffCanvas();
  getSoftSprayPuffCanvas();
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
    hasSprayCache: !!_softSprayPuffCanvas,
    hasSillCache: false,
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

function getSoftSprayPuffCanvas() {
  if (_softSprayPuffCanvas || typeof document === 'undefined') return _softSprayPuffCanvas;
  const size = 128;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  if (!octx) return null;

  const r = size * 0.5;
  const grad = octx.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0.00, 'rgba(244, 251, 255, 1.0)');
  grad.addColorStop(0.36, 'rgba(202, 238, 245, 0.72)');
  grad.addColorStop(0.72, 'rgba(148, 214, 226, 0.22)');
  grad.addColorStop(1.00, 'rgba(148, 214, 226, 0.0)');
  octx.fillStyle = grad;
  octx.fillRect(0, 0, size, size);

  _softSprayPuffCanvas = off;
  return _softSprayPuffCanvas;
}

function drawFeatheredSprayPuff(ctx, cx, cy, rx, ry, alpha = 0.55) {
  if (!ctx || alpha <= 0.005) return;
  const sprayCanvas = getSoftSprayPuffCanvas();
  const clampedAlpha = Math.max(0, Math.min(1, alpha));
  if (sprayCanvas) {
    const prevAlpha = ctx.globalAlpha;
    ctx.globalAlpha = prevAlpha * clampedAlpha;
    ctx.drawImage(sprayCanvas, cx - rx, cy - ry, rx * 2, ry * 2);
    ctx.globalAlpha = prevAlpha;
    return;
  }
  ctx.save();
  ctx.globalAlpha = clampedAlpha;
  ctx.fillStyle = 'rgba(226, 247, 252, 0.65)';
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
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

  // 1. Organiczny, miekko wtopiony strumien wodospadu za omszalymi brzegami Wschodniego Klifu
  //    (zero geometrycznego klina, plynny zanik poziomy do alpha=0 po obu stronach)
  const streamLeft = wf.x - 12;
  const streamW = wf.w + 24;
  const streamMidX = wf.x + wf.w * 0.5;
  const fallH = wf.bottomY - wf.topY;
  const visTopY = Math.max(wf.topY + 4, Math.floor((view.top - 120) / 120) * 120);
  const visBotY = Math.min(wf.bottomY, Math.ceil((view.bottom + 120) / 120) * 120);

  if (visBotY > visTopY) {
    const horizFade = ctx.createLinearGradient(streamLeft, 0, streamLeft + streamW, 0);
    horizFade.addColorStop(0.00, 'rgba(148, 214, 226, 0)');
    horizFade.addColorStop(0.15, 'rgba(148, 214, 226, 0.14)');
    horizFade.addColorStop(0.36, 'rgba(192, 236, 245, 0.34)');
    horizFade.addColorStop(0.50, 'rgba(226, 247, 252, 0.44)');
    horizFade.addColorStop(0.66, 'rgba(186, 233, 242, 0.32)');
    horizFade.addColorStop(0.85, 'rgba(148, 214, 226, 0.14)');
    horizFade.addColorStop(1.00, 'rgba(148, 214, 226, 0)');
    ctx.fillStyle = horizFade;

    const stepY = 120;
    ctx.beginPath();
    if (visTopY <= wf.topY + 20) {
      ctx.moveTo(streamLeft + 18, wf.topY + 14);
      ctx.quadraticCurveTo(streamMidX, wf.topY - 2, streamLeft + streamW - 18, wf.topY + 16);
    } else {
      ctx.moveTo(streamLeft + 16, visTopY);
      ctx.lineTo(streamLeft + streamW - 16, visTopY);
    }
    for (let y = visTopY + 40; y <= visBotY; y += stepY) {
      const waveR = Math.sin(y * 0.009 - time * 3.1) * 14 + Math.cos(y * 0.021) * 6;
      ctx.lineTo(streamLeft + streamW - 14 + waveR, y);
    }
    for (let y = visBotY; y >= visTopY + 40; y -= stepY) {
      const waveL = Math.cos(y * 0.008 - time * 2.8) * 14 + Math.sin(y * 0.019) * 6;
      ctx.lineTo(streamLeft + 14 + waveL, y);
    }
    ctx.closePath();
    ctx.fill();

    // 2. Polprzezroczyste falujace strugi splywajace w dol (3 warstwy glebokosci)
    const ribbonSpecs = [
      { speed: 175, alpha: 0.24, width: 11, count: 5, phaseMul: 0.008 },
      { speed: 265, alpha: 0.38, width: 5.5, count: 6, phaseMul: 0.014 },
      { speed: 365, alpha: 0.56, width: 2.2, count: 7, phaseMul: 0.021 }
    ];
    ctx.lineCap = 'round';
    for (let r = 0; r < ribbonSpecs.length; r++) {
      const sp = ribbonSpecs[r];
      ctx.strokeStyle = `rgba(244, 251, 255, ${sp.alpha})`;
      ctx.lineWidth = sp.width;
      ctx.beginPath();
      for (let s = 0; s < sp.count; s++) {
        const frac = (s + 0.5) / sp.count;
        const baseX = wf.x + 24 + frac * (wf.w - 48);
        const offset = (time * sp.speed + s * 91 + r * 43) % 240;
        const firstStep = Math.max(0, Math.floor((visTopY - (wf.topY + 8 + offset)) / 240));
        const startY = wf.topY + 8 + offset + firstStep * 240;
        const maxY = Math.min(wf.bottomY - 80, visBotY);
        for (let y = startY; y < maxY; y += 240) {
          const yEnd = Math.min(wf.bottomY, y + 84);
          const w0 = Math.sin(y * sp.phaseMul - time * 2.6 + s) * 8;
          const w1 = Math.sin(yEnd * sp.phaseMul - time * 2.6 + s) * 8;
          ctx.moveTo(baseX + w0, y);
          ctx.lineTo(baseX + w1, yEnd);
        }
      }
      ctx.stroke();
    }
  }

  // 3. Biala spieniona grzywa na krawedzi przelewu (lekko ponizej linii trawy obu klifow) i rozbryzgi
  if (view.top < wf.topY + 210 && view.bottom > wf.topY - 50) {
    for (let c = 0; c < 6; c++) {
      const frac = (c + 0.5) / 6;
      const cx = wf.x + 18 + frac * (wf.w - 36) + Math.sin(time * 2.1 + c * 1.3) * 6;
      const cy = wf.topY + 10 + Math.cos(time * 2.7 + c) * 4;
      drawFeatheredSprayPuff(ctx, cx, cy, 42 + (c % 2) * 14, 18 + (c % 3) * 4, 0.48 + 0.1 * Math.sin(time * 2.4 + c));
    }
    drawFeatheredSprayPuff(ctx, streamMidX, wf.topY + 14, wf.w * 0.44, 22, 0.46);

    ctx.strokeStyle = 'rgba(248, 253, 255, 0.58)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let a = 0; a < 5; a++) {
      const arcX = wf.x + 28 + a * ((wf.w - 56) / 4);
      const waveY = wf.topY + 8 + Math.sin(time * 3.1 + a * 1.4) * 4;
      ctx.moveTo(arcX - 18, waveY);
      ctx.quadraticCurveTo(arcX, waveY - 6, arcX + 18, waveY + 5);
    }
    ctx.stroke();

    ctx.fillStyle = 'rgba(238, 249, 255, 0.62)';
    ctx.beginPath();
    for (let d = 0; d < 12; d++) {
      const tDrop = (time * 1.15 + d * 0.19) % 1;
      const dx = wf.x + 20 + ((d * 47) % Math.max(20, wf.w - 40)) + Math.sin(d + time * 3.2) * 8;
      const dy = wf.topY + 8 + tDrop * 165;
      const rad = 1.8 + (d % 3) * 0.7;
      ctx.moveTo(dx + rad, dy);
      ctx.arc(dx, dy, rad, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  // 4. Mgielka rozbryzgow w kolorze nieba/chmur u podstawy wodospadu
  if (view.bottom > wf.bottomY - 320) {
    const mistBaseY = (ARENA_1_CONFIG.cloudFogY || 3680) + 52;
    for (let m = 0; m < 5; m++) {
      const mx = wf.x + 12 + m * 56 + Math.sin(time * 1.1 + m * 1.4) * 20;
      const my = mistBaseY + Math.cos(time * 1.5 + m) * 14;
      const pulse = 0.42 + 0.14 * Math.sin(time * 1.9 + m * 0.8);
      drawFeatheredSprayPuff(ctx, mx, my, 92 + (m % 2) * 24, 44, pulse);
    }

    const tailTop = wf.bottomY - Math.min(260, fallH * 0.15);
    const tailFade = ctx.createLinearGradient(0, tailTop, 0, wf.bottomY);
    tailFade.addColorStop(0.0, 'rgba(226, 247, 252, 0)');
    tailFade.addColorStop(1.0, 'rgba(204, 251, 241, 0.34)');
    ctx.fillStyle = tailFade;
    ctx.fillRect(streamLeft, tailTop, streamW, wf.bottomY - tailTop);
  }

  ctx.restore();
}
