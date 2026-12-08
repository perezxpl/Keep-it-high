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
import {
  drawVtolDeliveryBackdrop
} from './vtolDelivery.js';

const BG_IMAGE_URL = 'assets/arena1_bg.webp';

// Kotwice namalowanych dalekich wodospadow w przestrzeni obrazu assets/arena1_bg.webp (1920x1080)
// Znormalizowane prostokaty (u, v, uw, vh) w [0..1] — renderowane z tej samej paralaksy co bgSrc
export const ARENA_1_DISTANT_WATERFALLS = Object.freeze([
  Object.freeze({
    id: 'distant_wf_left',
    u: 0.2415,
    v: 0.492,
    uw: 0.0115,
    vh: 0.184,
    speed: 0.62,
    alpha: 0.56,
    phase: 0.4,
    mistScale: 1.15
  }),
  Object.freeze({
    id: 'distant_wf_center',
    u: 0.4385,
    v: 0.440,
    uw: 0.0110,
    vh: 0.240,
    speed: 0.56,
    alpha: 0.54,
    phase: 2.1,
    mistScale: 1.25
  }),
  Object.freeze({
    id: 'distant_wf_right',
    u: 0.8080,
    v: 0.376,
    uw: 0.0145,
    vh: 0.249,
    speed: 0.76,
    alpha: 0.66,
    phase: 4.3,
    mistScale: 1.35
  })
]);

// Pre-alokowana stala pula 8 odleglych ptakow w 3 luznych kluczach zakotwiczonych w glebi tla
// parallaxDelta = narzut paralaksy ponad bgScrollFactor (15 / 30 / 45 px na 1000 px ruchu kamery)
// Wyprane mgla atmosferyczna (zero czerni, niskie krycie <= 0.42), spokojny lot 14-28 px/s
export const ARENA_1_DISTANT_BIRDS = Object.freeze([
  Object.freeze({
    id: 'bird_f0_0', flock: 0, parallaxDelta: 0.015, baseX: 340, baseY: 220, speedX: 15,
    wingSpan: 7.0, lineWidth: 1.20, bobAmp: 4.8, bobFreq: 0.42, flapFreq: 2.25,
    phase: 0.2, glideBias: 0.15, alpha: 0.33, strokeStyle: 'rgba(76, 118, 138, 0.33)'
  }),
  Object.freeze({
    id: 'bird_f0_1', flock: 0, parallaxDelta: 0.015, baseX: 308, baseY: 234, speedX: 15,
    wingSpan: 6.5, lineWidth: 1.15, bobAmp: 4.4, bobFreq: 0.40, flapFreq: 2.35,
    phase: 1.7, glideBias: 0.48, alpha: 0.31, strokeStyle: 'rgba(76, 118, 138, 0.31)'
  }),
  Object.freeze({
    id: 'bird_f0_2', flock: 0, parallaxDelta: 0.015, baseX: 284, baseY: 210, speedX: 15,
    wingSpan: 6.2, lineWidth: 1.15, bobAmp: 4.2, bobFreq: 0.44, flapFreq: 2.18,
    phase: 3.1, glideBias: 0.72, alpha: 0.30, strokeStyle: 'rgba(76, 118, 138, 0.30)'
  }),
  Object.freeze({
    id: 'bird_f1_0', flock: 1, parallaxDelta: 0.045, baseX: 1620, baseY: 356, speedX: -26,
    wingSpan: 10.4, lineWidth: 1.55, bobAmp: 6.8, bobFreq: 0.36, flapFreq: 1.98,
    phase: 0.9, glideBias: 0.22, alpha: 0.42, strokeStyle: 'rgba(68, 108, 128, 0.42)'
  }),
  Object.freeze({
    id: 'bird_f1_1', flock: 1, parallaxDelta: 0.045, baseX: 1660, baseY: 338, speedX: -26,
    wingSpan: 9.6, lineWidth: 1.45, bobAmp: 6.4, bobFreq: 0.38, flapFreq: 2.08,
    phase: 2.4, glideBias: 0.55, alpha: 0.39, strokeStyle: 'rgba(68, 108, 128, 0.39)'
  }),
  Object.freeze({
    id: 'bird_f1_2', flock: 1, parallaxDelta: 0.045, baseX: 1692, baseY: 370, speedX: -26,
    wingSpan: 9.0, lineWidth: 1.40, bobAmp: 6.0, bobFreq: 0.35, flapFreq: 1.92,
    phase: 4.0, glideBias: 0.81, alpha: 0.37, strokeStyle: 'rgba(68, 108, 128, 0.37)'
  }),
  Object.freeze({
    id: 'bird_f2_0', flock: 2, parallaxDelta: 0.030, baseX: 1060, baseY: 178, speedX: 20,
    wingSpan: 8.2, lineWidth: 1.35, bobAmp: 5.6, bobFreq: 0.39, flapFreq: 2.12,
    phase: 1.3, glideBias: 0.33, alpha: 0.36, strokeStyle: 'rgba(74, 114, 134, 0.36)'
  }),
  Object.freeze({
    id: 'bird_f2_1', flock: 2, parallaxDelta: 0.030, baseX: 1024, baseY: 194, speedX: 20,
    wingSpan: 7.4, lineWidth: 1.25, bobAmp: 5.2, bobFreq: 0.41, flapFreq: 2.24,
    phase: 2.9, glideBias: 0.67, alpha: 0.34, strokeStyle: 'rgba(74, 114, 134, 0.34)'
  })
]);

let _backdropDroneDrawer = null;

export function registerArena1BackdropDroneDrawer(fn) {
  _backdropDroneDrawer = (typeof fn === 'function') ? fn : null;
}

// Etap 3/4: Statek szturmowy VTOL 2.5D w tle (ZA 9 gorami, PRZED arena1_bg.webp) + efekty bojowe kadluba
export function drawArena1BackAirspace(ctx, camera, animTime = 0) {
  drawArena1Airship(ctx, camera, animTime);
  drawArena1AirshipCombatBackdrop(ctx, camera, animTime);
  drawVtolDeliveryBackdrop(ctx, camera, animTime);
  if (_backdropDroneDrawer) {
    _backdropDroneDrawer(ctx, camera, animTime);
  }
}

let _bgImg = null;
let _bgMobileCanvas = null;
let _bgLoadInit = false;
let _bgCacheBuilds = 0;
let _softPuffCanvas = null;
let _softSprayPuffCanvas = null;
let _waterfallSheetCanvas = null;
let _waterfallTailCanvas = null;
let _distantWaterfallStripCanvas = null;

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
  getWaterfallSheetCanvas();
  getWaterfallTailCanvas();
  getDistantWaterfallStripCanvas();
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

function getWaterfallSheetCanvas() {
  if (_waterfallSheetCanvas || typeof document === 'undefined') return _waterfallSheetCanvas;
  const off = document.createElement('canvas');
  off.width = 64;
  off.height = 64;
  const octx = off.getContext('2d');
  if (!octx) return null;

  const grad = octx.createLinearGradient(0, 0, off.width, 0);
  grad.addColorStop(0.00, 'rgba(130, 206, 224, 0.0)');
  grad.addColorStop(0.16, 'rgba(154, 222, 236, 0.24)');
  grad.addColorStop(0.38, 'rgba(202, 240, 248, 0.44)');
  grad.addColorStop(0.54, 'rgba(232, 249, 253, 0.52)');
  grad.addColorStop(0.76, 'rgba(182, 232, 242, 0.34)');
  grad.addColorStop(0.90, 'rgba(138, 212, 226, 0.14)');
  grad.addColorStop(1.00, 'rgba(130, 206, 224, 0.0)');
  octx.fillStyle = grad;
  octx.fillRect(0, 0, off.width, off.height);

  _waterfallSheetCanvas = off;
  return _waterfallSheetCanvas;
}

function getWaterfallTailCanvas() {
  if (_waterfallTailCanvas || typeof document === 'undefined') return _waterfallTailCanvas;
  const off = document.createElement('canvas');
  off.width = 64;
  off.height = 64;
  const octx = off.getContext('2d');
  if (!octx) return null;

  const grad = octx.createLinearGradient(0, 0, 0, off.height);
  grad.addColorStop(0.00, 'rgba(226, 247, 252, 0.0)');
  grad.addColorStop(0.55, 'rgba(214, 248, 246, 0.18)');
  grad.addColorStop(1.00, 'rgba(204, 251, 241, 0.36)');
  octx.fillStyle = grad;
  octx.fillRect(0, 0, off.width, off.height);

  _waterfallTailCanvas = off;
  return _waterfallTailCanvas;
}

function getDistantWaterfallStripCanvas() {
  if (_distantWaterfallStripCanvas || typeof document === 'undefined') return _distantWaterfallStripCanvas;
  const w = 32;
  const h = 128;
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const octx = off.getContext('2d');
  if (!octx) return null;

  // Miekka baza kolumny wody (zanikajace boki, lekki chlodny ton turkusowy)
  const baseGrad = octx.createLinearGradient(0, 0, w, 0);
  baseGrad.addColorStop(0.00, 'rgba(64, 138, 162, 0.0)');
  baseGrad.addColorStop(0.18, 'rgba(64, 138, 162, 0.34)');
  baseGrad.addColorStop(0.50, 'rgba(84, 164, 188, 0.42)');
  baseGrad.addColorStop(0.82, 'rgba(64, 138, 162, 0.32)');
  baseGrad.addColorStop(1.00, 'rgba(64, 138, 162, 0.0)');
  octx.fillStyle = baseGrad;
  octx.fillRect(0, 0, w, h);

  // Helper bezszwowego kafelkowania pionowego modulo 128 px
  const drawTiledBar = (x, y, bw, bh, style) => {
    octx.fillStyle = style;
    const yy = ((y % h) + h) % h;
    octx.fillRect(x, yy, bw, bh);
    if (yy + bh > h) {
      octx.fillRect(x, yy - h, bw, bh);
    }
  };

  // 1. Wyrazne, nieregularne pionowe pasma chlodnego cienia wody (kontrast na jasnym tle)
  const shadowRibs = [
    [5, 4, 4, 34], [11, 28, 5, 42], [18, 10, 4, 38], [23, 52, 4, 32],
    [6, 68, 5, 36], [14, 92, 4, 34], [21, 98, 4, 28], [9, 110, 4, 26]
  ];
  for (let i = 0; i < shadowRibs.length; i++) {
    const r = shadowRibs[i];
    drawTiledBar(r[0], r[1], r[2], r[3], i % 2 === 0 ? 'rgba(54, 128, 154, 0.56)' : 'rgba(64, 138, 162, 0.48)');
  }

  // 2. Jasne, poszarpane smugi bialej piany i blyskow (czytelny ruch w dol)
  const foamStreaks = [
    [7, 12, 3, 22], [13, 4, 4, 28], [19, 34, 3, 24], [24, 18, 2, 18],
    [10, 54, 3, 26], [16, 66, 4, 30], [22, 74, 3, 20], [8, 94, 3, 24],
    [15, 106, 3, 22], [20, 114, 3, 18], [12, 38, 2, 14], [18, 88, 2, 16]
  ];
  for (let i = 0; i < foamStreaks.length; i++) {
    const f = foamStreaks[i];
    drawTiledBar(f[0], f[1], f[2], f[3], i % 3 === 0 ? 'rgba(245, 253, 255, 0.92)' : 'rgba(222, 248, 255, 0.78)');
  }

  // 3. Drobne blyski piany rozbijajace jednolitosc kolumny
  const foamSpecks = [
    [9, 20, 2, 6], [15, 48, 2, 7], [21, 60, 2, 5], [11, 82, 2, 6],
    [17, 118, 2, 6], [23, 36, 2, 5], [7, 72, 2, 5], [14, 14, 2, 5]
  ];
  for (let i = 0; i < foamSpecks.length; i++) {
    const s = foamSpecks[i];
    drawTiledBar(s[0], s[1], s[2], s[3], 'rgba(250, 254, 255, 0.94)');
  }

  _distantWaterfallStripCanvas = off;
  return _distantWaterfallStripCanvas;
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

const DISTANT_WF_FALLBACK_STYLE = 'rgba(84, 164, 188, 0.44)';
const DISTANT_WF_STREAK_STYLE = 'rgba(245, 253, 255, 0.72)';

function drawScrollingWaterfallStrip(ctx, strip, dx, visT, dw, visH, wy, wh, phaseFrac) {
  const texW = strip.width || 32;
  const texH = strip.height || 128;
  if (texW <= 0 || texH <= 0 || dw <= 0.5 || visH <= 0.5 || wh <= 0.5) return;

  const p = ((phaseFrac % 1) + 1) % 1;
  // Przewijanie w dol: rosnacy czas zmniejsza vTop w teksturze zrodlowej
  const vTop = (1 - p) * texH;
  const topTrim = Math.max(0, (visT - wy) / wh);
  const visFrac = Math.max(0.01, Math.min(1, visH / wh));
  const spanTex = Math.max(1, Math.min(texH, visFrac * texH));
  let sy0 = ((vTop + topTrim * texH) % texH + texH) % texH;
  if (sy0 > texH - 0.5) sy0 = 0;

  const sh1 = Math.min(spanTex, texH - sy0);
  const dh1 = (sh1 / spanTex) * visH;
  if (sh1 >= 0.5 && dh1 >= 0.5) {
    ctx.drawImage(strip, 0, sy0, texW, sh1, dx, visT, dw, dh1);
  }

  const sh2 = spanTex - sh1;
  const dh2 = visH - dh1;
  if (sh2 >= 0.5 && dh2 >= 0.5) {
    ctx.drawImage(strip, 0, 0, texW, sh2, dx, visT + dh1, dw, dh2);
  }
}

export function drawArena1DistantWaterfalls(ctx, bgX, bgY, drawW, drawH, clipL, clipT, clipR, clipB, animTime = 0) {
  if (!ctx || drawW <= 0 || drawH <= 0 || clipR <= clipL || clipB <= clipT) return;

  const stripCanvas = getDistantWaterfallStripCanvas();
  const tailCanvas = getWaterfallTailCanvas();
  const t = Number.isFinite(animTime) ? animTime : 0;

  ctx.save();
  try {
    const baseGlobalAlpha = ctx.globalAlpha;
    ctx.lineCap = 'round';

    for (let i = 0; i < ARENA_1_DISTANT_WATERFALLS.length; i++) {
      const wf = ARENA_1_DISTANT_WATERFALLS[i];
      const wx = bgX + wf.u * drawW;
      const wy = bgY + wf.v * drawH;
      const ww = wf.uw * drawW;
      const wh = wf.vh * drawH;

      if (wx + ww < clipL || wx > clipR || wy + wh < clipT || wy > clipB) continue;

      const visL = Math.max(wx, clipL);
      const visR = Math.min(wx + ww, clipR);
      const visT = Math.max(wy, clipT);
      const visB = Math.min(wy + wh, clipB);
      const visW = visR - visL;
      const visH = visB - visT;
      if (visW <= 0.5 || visH <= 0.5) continue;

      const pulse = 0.92 + 0.08 * Math.sin(t * 1.45 + wf.phase);
      const wfAlpha = wf.alpha * pulse;
      const sway = Math.sin(t * 1.1 + wf.phase) * Math.min(1.4, ww * 0.06);

      // 1. 2 przesuniete fazowo, przewijane w dol warstwy ze sprite'a 32x128 (ZERO clip, ZERO gradientow)
      if (stripCanvas) {
        const sheetL = Math.max(clipL, wx - ww * 0.08 + sway);
        const sheetR = Math.min(clipR, wx + ww * 1.08 + sway);
        const sheetW = sheetR - sheetL;
        if (sheetW > 0.5) {
          ctx.globalAlpha = baseGlobalAlpha * wfAlpha * 0.88;
          drawScrollingWaterfallStrip(
            ctx, stripCanvas, sheetL, visT, sheetW, visH, wy, wh,
            t * wf.speed + wf.phase * 0.13
          );

          const sheet2L = Math.max(clipL, wx + ww * 0.04 - sway * 0.5);
          const sheet2R = Math.min(clipR, wx + ww * 0.96 - sway * 0.5);
          const sheet2W = sheet2R - sheet2L;
          if (sheet2W > 0.5) {
            ctx.globalAlpha = baseGlobalAlpha * wfAlpha * 0.56;
            drawScrollingWaterfallStrip(
              ctx, stripCanvas, sheet2L, visT, sheet2W, visH, wy, wh,
              t * (wf.speed * 0.68) + wf.phase * 0.29 + 0.43
            );
          }
        }
      } else {
        ctx.globalAlpha = baseGlobalAlpha * wfAlpha;
        ctx.fillStyle = DISTANT_WF_FALLBACK_STYLE;
        ctx.fillRect(visL, visT, visW, visH);
      }

      // 2. Wyrazne, plynace w dol biale pasma piany (czyste ctx.stroke)
      ctx.globalAlpha = baseGlobalAlpha * (wfAlpha * 0.82);
      ctx.strokeStyle = DISTANT_WF_STREAK_STYLE;
      ctx.lineWidth = Math.max(1.2, Math.min(2.6, ww * 0.13));
      ctx.beginPath();
      for (let s = 0; s < 2; s++) {
        const sx = wx + ww * (s === 0 ? 0.36 : 0.64) + sway * 0.5;
        if (sx < clipL || sx > clipR) continue;
        const rawF = (t * (wf.speed * (s === 0 ? 1.05 : 0.82)) + s * 0.51 + wf.phase * 0.17) % 1;
        const f = rawF < 0 ? rawF + 1 : rawF;
        const segLen = wh * 0.22;
        const y0 = Math.max(visT, wy + f * wh - segLen * 0.25);
        const y1 = Math.min(visB, y0 + segLen);
        if (y1 > y0 + 1) {
          ctx.moveTo(sx, y0);
          ctx.lineTo(sx, y1);
        }
      }
      ctx.stroke();

      // 3. Miekko pulsujaca i lekko unoszaca sie mgielka u podstawy wodospadu
      const tailTop = Math.max(visT, wy + wh * 0.72);
      if (tailCanvas && visB > tailTop + 0.5) {
        const tailL = Math.max(clipL, wx - ww * 0.28);
        const tailR = Math.min(clipR, wx + ww * 1.28);
        const tailW = tailR - tailL;
        if (tailW > 0.5) {
          ctx.globalAlpha = baseGlobalAlpha * wfAlpha * (0.72 + 0.18 * Math.sin(t * 1.1 + wf.phase));
          ctx.drawImage(tailCanvas, tailL, tailTop, tailW, visB - tailTop);
        }
      }

      const baseX = wx + ww * 0.5;
      const baseY = wy + wh;
      if (baseX >= clipL - ww * 1.5 && baseX <= clipR + ww * 1.5 && baseY >= clipT - ww && baseY <= clipB + ww * 1.5) {
        ctx.globalAlpha = baseGlobalAlpha;
        const mistRx = Math.max(12, ww * 1.22 * wf.mistScale);
        const mistRy = Math.max(7, ww * 0.56 * wf.mistScale);
        for (let m = 0; m < 2; m++) {
          const riseFrac = ((t * 0.26 + wf.phase * 0.19 + m * 0.5) % 1 + 1) % 1;
          const riseY = -riseFrac * (mistRy * 0.65);
          const driftX = Math.sin(t * 0.85 + wf.phase + m * 1.9) * (ww * 0.28);
          const fadeBell = Math.sin(riseFrac * Math.PI);
          const mistAlpha = wfAlpha * (0.42 + 0.30 * fadeBell);
          drawFeatheredSprayPuff(
            ctx,
            baseX + (m === 0 ? -ww * 0.20 : ww * 0.20) + driftX,
            baseY - mistRy * 0.10 + riseY,
            mistRx * (0.92 + 0.18 * riseFrac),
            mistRy * (0.92 + 0.16 * riseFrac),
            mistAlpha
          );
        }
      }
    }
    ctx.globalAlpha = baseGlobalAlpha;
  } finally {
    ctx.restore();
  }
}

export function computeArena1BgScrollFactors(viewportW, viewportH, viewW, viewH, srcW = 1920, srcH = 1080) {
  const W = viewportW > 0 ? viewportW : 1920;
  const H = viewportH > 0 ? viewportH : 1080;
  const sW = srcW > 0 ? srcW : 1920;
  const sH = srcH > 0 ? srcH : 1080;
  const worldW = ARENA_1_CONFIG.width || 4000;
  const worldH = ARENA_1_CONFIG.height || 4000;
  const vW = viewW > 0 ? viewW : W;
  const vH = viewH > 0 ? viewH : H;

  const coverScale = Math.max((W * 1.24) / sW, (H * 1.24) / sH);
  const drawW = sW * coverScale;
  const drawH = sH * coverScale;
  const maxCamX = Math.max(1, worldW - vW);
  const maxCamY = Math.max(1, worldH - vH);
  return {
    bgScrollFactorX: (drawW - W) / maxCamX,
    bgScrollFactorY: (drawH - H) / maxCamY
  };
}

export function computeDistantBirdState(
  bird,
  animTime,
  camX,
  camY,
  viewportW,
  viewportH,
  bgScrollFactorX,
  bgScrollFactorY
) {
  const t = Number.isFinite(animTime) ? animTime : 0;
  const W = viewportW > 0 ? viewportW : 1920;
  const H = viewportH > 0 ? viewportH : 1080;
  const spanW = Math.max(W + 320, 2240);

  let scrollX = bgScrollFactorX;
  let scrollY = bgScrollFactorY;
  if (!Number.isFinite(scrollX) || !Number.isFinite(scrollY)) {
    const f = computeArena1BgScrollFactors(W, H, W, H);
    scrollX = f.bgScrollFactorX;
    scrollY = f.bgScrollFactorY;
  }

  const effParallaxX = scrollX + bird.parallaxDelta;
  const effParallaxY = scrollY + bird.parallaxDelta * 0.45;
  const rawX = bird.baseX + t * bird.speedX - camX * effParallaxX;
  const x = (((rawX + 120) % spanW) + spanW) % spanW - 120;
  const baseScreenY = (bird.baseY / 1080) * H - camY * effParallaxY;
  const y = baseScreenY + Math.sin(t * bird.bobFreq + bird.phase) * bird.bobAmp;

  const rawGlide = (t * 0.22 + bird.glideBias) % 1;
  const glideCycle = rawGlide < 0 ? rawGlide + 1 : rawGlide;
  let glideBlend = 0;
  if (glideCycle > 0.62 && glideCycle < 0.96) {
    if (glideCycle < 0.70) glideBlend = (glideCycle - 0.62) / 0.08;
    else if (glideCycle > 0.88) glideBlend = (0.96 - glideCycle) / 0.08;
    else glideBlend = 1;
  }

  const half = bird.wingSpan * 0.5;
  const activeFlap = Math.sin(t * bird.flapFreq * Math.PI + bird.phase) * (half * 0.52);
  const glideDihedral = half * 0.22;
  const wingLift = activeFlap * (1 - glideBlend * 0.85) + glideDihedral * glideBlend;
  return { x, y, wingLift };
}

export function drawArena1DistantBirds(
  ctx,
  camera,
  animTime = 0,
  clipL = 0,
  clipT = 0,
  clipR = 1920,
  clipB = 1080,
  bgScrollFactorX = NaN,
  bgScrollFactorY = NaN
) {
  if (!ctx || clipR <= clipL || clipB <= clipT) return;

  const W = (ctx.canvas && ctx.canvas.clientWidth) ? ctx.canvas.clientWidth : (ctx.canvas?.width || 1920);
  const H = (ctx.canvas && ctx.canvas.clientHeight) ? ctx.canvas.clientHeight : (ctx.canvas?.height || 1080);
  const camX = camera ? (camera.x || 0) : 0;
  const camY = camera ? (camera.y || 0) : 0;
  const zoom = (camera && camera.zoom) ? camera.zoom : 1;
  const viewW = (camera && typeof camera.viewWidth === 'number' && camera.viewWidth > 0) ? camera.viewWidth : (W / zoom);
  const viewH = (camera && typeof camera.viewHeight === 'number' && camera.viewHeight > 0) ? camera.viewHeight : (H / zoom);
  const t = Number.isFinite(animTime) ? animTime : 0;
  const spanW = Math.max(W + 320, 2240);

  let scrollX = bgScrollFactorX;
  let scrollY = bgScrollFactorY;
  if (!Number.isFinite(scrollX) || !Number.isFinite(scrollY)) {
    const worldW = ARENA_1_CONFIG.width || 4000;
    const worldH = ARENA_1_CONFIG.height || 4000;
    const coverScale = Math.max((W * 1.24) / 1920, (H * 1.24) / 1080);
    scrollX = (1920 * coverScale - W) / Math.max(1, worldW - viewW);
    scrollY = (1080 * coverScale - H) / Math.max(1, worldH - viewH);
  }

  ctx.save();
  try {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < ARENA_1_DISTANT_BIRDS.length; i++) {
      const b = ARENA_1_DISTANT_BIRDS[i];
      const effParallaxX = scrollX + b.parallaxDelta;
      const effParallaxY = scrollY + b.parallaxDelta * 0.45;
      const rawX = b.baseX + t * b.speedX - camX * effParallaxX;
      const bx = (((rawX + 120) % spanW) + spanW) % spanW - 120;
      const baseScreenY = (b.baseY / 1080) * H - camY * effParallaxY;
      const by = baseScreenY + Math.sin(t * b.bobFreq + b.phase) * b.bobAmp;
      const half = b.wingSpan * 0.5;

      if (bx + half < clipL || bx - half > clipR || by + half < clipT || by - half > clipB) {
        continue;
      }

      const rawGlide = (t * 0.22 + b.glideBias) % 1;
      const glideCycle = rawGlide < 0 ? rawGlide + 1 : rawGlide;
      let glideBlend = 0;
      if (glideCycle > 0.62 && glideCycle < 0.96) {
        if (glideCycle < 0.70) glideBlend = (glideCycle - 0.62) / 0.08;
        else if (glideCycle > 0.88) glideBlend = (0.96 - glideCycle) / 0.08;
        else glideBlend = 1;
      }

      const activeFlap = Math.sin(t * b.flapFreq * Math.PI + b.phase) * (half * 0.52);
      const wingLift = activeFlap * (1 - glideBlend * 0.85) + (half * 0.22) * glideBlend;
      const tipY = by - wingLift;
      const ctrlY = by - half * 0.34 - wingLift * 0.45;

      ctx.strokeStyle = b.strokeStyle;
      ctx.lineWidth = b.lineWidth;
      ctx.beginPath();
      ctx.moveTo(bx - half, tipY);
      ctx.quadraticCurveTo(bx - half * 0.48, ctrlY, bx, by);
      ctx.quadraticCurveTo(bx + half * 0.48, ctrlY, bx + half, tipY);
      ctx.stroke();
    }
  } finally {
    ctx.restore();
  }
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

        // Ozywienie namalowanych wodospadow w dalekim tle (dokladnie ta sama transformacja paralaksy co bgSrc)
        const bgDrawW = (srcW / sw) * destW;
        const bgDrawH = (srcH / sh) * destH;
        const bgX = destX - (sx / sw) * destW;
        const bgY = destY - (sy / sh) * destH;
        const bgScrollFactorX = (drawW - W) / maxCamX;
        const bgScrollFactorY = (drawH - H) / maxCamY;
        drawArena1DistantWaterfalls(ctx, bgX, bgY, bgDrawW, bgDrawH, destX, destY, destX + destW, destY + destH, animTime);
        drawArena1DistantBirds(
          ctx, camera, animTime, destX, destY, destX + destW, destY + destH,
          bgScrollFactorX, bgScrollFactorY
        );
      }
    }
  } else {
    drawFallbackAltitudeGradient(ctx, W, H, camY, viewH);
    drawArena1DistantBirds(ctx, camera, animTime, 0, 0, W, H);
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

  // Frustum culling calego wodospadu zakotwiczonego na a1_east_cliff_left
  if (
    view.right < wf.x - 48 ||
    view.left > wf.x + wf.w + 48 ||
    view.bottom < wf.topY - 36 ||
    view.top > wf.bottomY + 120
  ) {
    return;
  }

  ctx.save();
  try {
    const streamMidX = wf.x + wf.w * 0.5;
    const detachY = wf.rockDetachY || (wf.topY + 360);
    const fallH = wf.bottomY - wf.topY;
    const visTopY = Math.max(wf.topY + 2, view.top - 90);
    const visBotY = Math.min(wf.bottomY, view.bottom + 90);

    // 1. Krotki, mokry pas skaly pod progiem przelewu + zaokraglona krawedz zalamania na trawiastym grzbiecie
    if (view.top < wf.topY + 220 && view.bottom > wf.topY - 36) {
      ctx.fillStyle = 'rgba(14, 44, 54, 0.30)';
      ctx.beginPath();
      ctx.moveTo(wf.x - 6, wf.topY + 4);
      ctx.quadraticCurveTo(streamMidX, wf.topY - 5, wf.x + wf.w + 6, wf.topY + 5);
      ctx.lineTo(wf.x + wf.w + 2, wf.topY + 36);
      ctx.quadraticCurveTo(streamMidX, wf.topY + 44, wf.x - 2, wf.topY + 36);
      ctx.closePath();
      ctx.fill();
    }

    // 2. Polprzezroczysta tafla wodospadu (pre-baked offscreen sprite, ZERO gradientow w petli klatki)
    if (visBotY > visTopY) {
      const sheetCanvas = getWaterfallSheetCanvas();
      const rockTop = Math.max(visTopY, wf.topY + 3);
      const rockBot = Math.min(visBotY, detachY);
      const freeTop = Math.max(visTopY, detachY);
      const freeBot = visBotY;

      if (sheetCanvas) {
        const prevAlpha = ctx.globalAlpha;
        // Odcinek na scianie skaly (umiarkowana przezroczystosc, aby przebijala faktura skaly i korzeni)
        if (rockBot > rockTop) {
          const sway = Math.sin(time * 2.1) * 1.8;
          ctx.globalAlpha = prevAlpha * 0.68;
          ctx.drawImage(sheetCanvas, wf.x - 6 + sway, rockTop, wf.w + 12, rockBot - rockTop);
        }
        // Odcinek swobodnego spadku w przepasc (lekko rozproszony ponizej oderwania od spodu skaly)
        if (freeBot > freeTop) {
          const swayFree = Math.cos(time * 1.8) * 3.2;
          ctx.globalAlpha = prevAlpha * 0.56;
          ctx.drawImage(sheetCanvas, wf.x - 14 + swayFree, freeTop, wf.w + 28, freeBot - freeTop);
        }
        ctx.globalAlpha = prevAlpha;
      } else {
        ctx.fillStyle = 'rgba(182, 232, 242, 0.30)';
        ctx.fillRect(wf.x, visTopY, wf.w, visBotY - visTopY);
      }

      // 3. Animowane pionowe strugi wody (3 warstwy glebokosci, czyste ctx.stroke)
      const ribbonSpecs = [
        { speed: 185, alpha: 0.22, width: 7.5, count: 3, phaseMul: 0.011 },
        { speed: 275, alpha: 0.38, width: 3.8, count: 4, phaseMul: 0.016 },
        { speed: 375, alpha: 0.54, width: 1.8, count: 5, phaseMul: 0.023 }
      ];
      ctx.lineCap = 'round';
      for (let r = 0; r < ribbonSpecs.length; r++) {
        const sp = ribbonSpecs[r];
        ctx.strokeStyle = `rgba(244, 251, 255, ${sp.alpha})`;
        ctx.lineWidth = sp.width;
        ctx.beginPath();
        for (let s = 0; s < sp.count; s++) {
          const frac = (s + 0.5) / sp.count;
          const baseX = wf.x + 8 + frac * (wf.w - 16);
          const offset = (time * sp.speed + s * 79 + r * 37) % 210;
          const firstStep = Math.max(0, Math.floor((visTopY - (wf.topY + 4 + offset)) / 210));
          const startY = wf.topY + 4 + offset + firstStep * 210;
          const maxY = Math.min(wf.bottomY - 70, visBotY);
          for (let y = startY; y < maxY; y += 210) {
            const yEnd = Math.min(wf.bottomY, y + 76);
            const spread = y > detachY ? 1.35 : 0.65;
            const w0 = Math.sin(y * sp.phaseMul - time * 2.8 + s) * 3.5 * spread;
            const w1 = Math.sin(yEnd * sp.phaseMul - time * 2.8 + s) * 3.5 * spread;
            ctx.moveTo(baseX + w0, y);
            ctx.lineTo(baseX + w1, yEnd);
          }
        }
        ctx.stroke();
      }
    }

    // 4. Biala piana na krawedzi przelewu (wpuszczona w skraj trawy i skaly, zero szpary)
    if (view.top < wf.topY + 180 && view.bottom > wf.topY - 36) {
      for (let c = 0; c < 4; c++) {
        const frac = (c + 0.5) / 4;
        const cx = wf.x + 6 + frac * (wf.w - 12) + Math.sin(time * 2.4 + c * 1.4) * 3;
        const cy = wf.topY + 6 + Math.cos(time * 2.9 + c) * 2.5;
        drawFeatheredSprayPuff(ctx, cx, cy, 18 + (c % 2) * 5, 9 + (c % 2) * 3, 0.52 + 0.1 * Math.sin(time * 2.6 + c));
      }

      ctx.strokeStyle = 'rgba(248, 253, 255, 0.66)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let a = 0; a < 3; a++) {
        const arcX = wf.x + 12 + a * ((wf.w - 24) / 2);
        const waveY = wf.topY + 4 + Math.sin(time * 3.2 + a * 1.5) * 2.5;
        ctx.moveTo(arcX - 11, waveY + 1);
        ctx.quadraticCurveTo(arcX, waveY - 4, arcX + 11, waveY + 4);
      }
      ctx.stroke();
    }

    // 5. Subtelne rozbryzgi piany w miejscach zalaman skalnej sciany i oderwania od spodu klifu
    const splashPts = Array.isArray(wf.splashPoints) ? wf.splashPoints : [];
    for (let i = 0; i < splashPts.length; i++) {
      const sp = splashPts[i];
      if (sp.y < view.top - 50 || sp.y > view.bottom + 50) continue;
      const isDetach = i === splashPts.length - 1;
      const pulse = 0.34 + 0.12 * Math.sin(time * 3.1 + i * 1.7);
      const sx = sp.x + Math.sin(time * 2.3 + i) * 3;
      const sy = sp.y + Math.cos(time * 2.7 + i) * 2;
      drawFeatheredSprayPuff(ctx, sx, sy, isDetach ? 32 : 22, isDetach ? 14 : 10, pulse);
    }

    // 6. Drobne krople rozbryzgu przy gornej czesci kaskady i oderwaniu
    if (view.top < detachY + 140 && view.bottom > wf.topY - 20) {
      ctx.fillStyle = 'rgba(238, 249, 255, 0.58)';
      ctx.beginPath();
      for (let d = 0; d < 8; d++) {
        const tDrop = (time * 1.2 + d * 0.23) % 1;
        const dx = wf.x + 6 + ((d * 23) % Math.max(12, wf.w - 12)) + Math.sin(d + time * 3.4) * 5;
        const dy = wf.topY + 8 + tDrop * (detachY - wf.topY + 70);
        if (dy < view.top - 10 || dy > view.bottom + 10) continue;
        const rad = 1.5 + (d % 3) * 0.6;
        ctx.moveTo(dx + rad, dy);
        ctx.arc(dx, dy, rad, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    // 7. Zanikajaca mgielka u podstawy wodospadu w morzu chmur (pre-baked tail, ZERO gradientow)
    if (view.bottom > wf.bottomY - 320) {
      const mistBaseY = (ARENA_1_CONFIG.cloudFogY || 3680) + 48;
      for (let m = 0; m < 3; m++) {
        const mx = streamMidX + (m - 1) * 32 + Math.sin(time * 1.2 + m * 1.5) * 12;
        const my = mistBaseY + Math.cos(time * 1.6 + m) * 10;
        const pulse = 0.40 + 0.12 * Math.sin(time * 2.0 + m * 0.9);
        drawFeatheredSprayPuff(ctx, mx, my, 58 + (m % 2) * 16, 32, pulse);
      }

      const tailCanvas = getWaterfallTailCanvas();
      const tailTop = wf.bottomY - Math.min(260, fallH * 0.15);
      if (tailCanvas) {
        ctx.drawImage(tailCanvas, wf.x - 16, tailTop, wf.w + 32, wf.bottomY - tailTop);
      }
    }
  } finally {
    ctx.restore();
  }
}
