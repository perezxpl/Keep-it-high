// =========================================================================
// ARENAS/ARENA2/BACKGROUND.JS - MALOWANE TLO WEBP, TURBINA I KOGUTY (4000x2400)
// Hybryda: arena2_bg.webp z paralaksa + wielka turbina X=2000 + wnekowe sluzy + koguty
// ZERO ctx.clip(), ZERO createPattern(), ZERO createRadialGradient(),
// ZERO createLinearGradient(), ZERO shadowBlur, ZERO filter, ZERO gCO!='source-over', ZERO EMOJIS
// =========================================================================

import {
  ARENA_2_CONFIG,
  ARENA_2_EMERGENCY_BEACONS,
  ARENA_2_SLUICE_BAYS,
  ARENA_2_TURBINE_ZONE
} from './layout.js';
import {
  ACID_SURGE_SYSTEM,
  _industrialDust,
  getAcidSurfaceY
} from './state.js';
import {
  drawSewerPipes,
  drawToxicCascadeStream
} from './sewerPipes.js';
import {
  getCanvasLogicalWidth,
  getCanvasLogicalHeight
} from '../../camera.js';

const BG_IMAGE_URL = 'assets/arena2_bg.webp';

let _bgImg = null;
let _bgMobileCanvas = null;
let _bgLoadInit = false;
let _bgCacheBuilds = 0;

let _lastBeaconsTime = -1;

// Prealokowane smugi pedu powietrza w kominie namalowanej turbiny (0 alokacji GC)
const _bgTurbineStreaks = [];
for (let i = 0; i < 16; i++) {
  _bgTurbineStreaks.push({
    offsetX: -148 + ((i * 39.3) % 296),
    phase: (i * 0.137) % 1.0,
    speed: 0.72 + (i % 4) * 0.24,
    len: 38 + (i % 3) * 18,
    width: 1.4 + (i % 2) * 0.7
  });
}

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
  const maxH = 614;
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

export function prepareArena2BackgroundCache() {
  ensureBackgroundAsset();
  if (isBgImageReady(_bgImg) && isMobileBgViewport() && !_bgMobileCanvas) {
    bakeMobileBackgroundCanvas();
  }
}

export function getArena2BackgroundStatus() {
  const useMobile = isMobileBgViewport() && !!_bgMobileCanvas;
  const activeSrc = useMobile ? _bgMobileCanvas : (isBgImageReady(_bgImg) ? _bgImg : null);
  return {
    srcW: activeSrc ? (activeSrc.naturalWidth || activeSrc.width || 0) : 0,
    srcH: activeSrc ? (activeSrc.naturalHeight || activeSrc.height || 0) : 0,
    isMobileBaked: useMobile,
    cacheBuilds: _bgCacheBuilds
  };
}

// Bez rysowania drugiej turbiny — oddaje dynamike namalowanej turbiny z arena2_bg.webp
// przez polprzezroczyste smugi pedu powietrza w pionowym kominie oraz delikatny puls swiatla.
export function drawMonumentalCenterTurbine(ctx, time, camera) {
  const zone = ARENA_2_TURBINE_ZONE;
  const fanCenterX = zone.centerX || 2000;
  const minX = zone.minX || 1830;
  const maxX = zone.maxX || 2170;
  const topY = zone.topY || 560;
  const botY = zone.bottomY || 1420;
  const turbPower = (typeof ACID_SURGE_SYSTEM !== 'undefined' && typeof ACID_SURGE_SYSTEM.turbinePower === 'number')
    ? ACID_SURGE_SYSTEM.turbinePower
    : 0;

  if (camera) {
    const camZoom = camera.zoom || 1;
    const camX = (typeof camera.x === 'number') ? camera.x : 0;
    const canvasW = (ctx.canvas && ctx.canvas.width) ? ctx.canvas.width : 1920;
    const vLeft = camX - 120;
    const vRight = camX + (canvasW / camZoom) + 120;
    if (maxX < vLeft || minX > vRight) {
      return;
    }
  }

  ctx.save();
  const pulse = 0.55 + 0.45 * Math.sin(time * (2.6 + turbPower * 5.8));
  const shaftW = maxX - minX;
  const spanY = botY - topY;

  // Delikatny puls swiatla w osi komina turbiny
  const glowAlpha = (0.025 + turbPower * 0.065) * pulse;
  ctx.fillStyle = `rgba(56, 189, 248, ${glowAlpha})`;
  ctx.fillRect(minX + 24, topY, shaftW - 48, spanY);

  if (turbPower > 0.03) {
    ctx.fillStyle = `rgba(167, 243, 208, ${0.045 * turbPower * pulse})`;
    ctx.fillRect(fanCenterX - 52, topY + 20, 104, spanY - 20);

    // Lekkie polprzezroczyste smugi pedu powietrza w pionowym kominie
    ctx.lineCap = 'round';
    const speedMult = 1.0 + turbPower * 2.2;
    for (let i = 0; i < _bgTurbineStreaks.length; i++) {
      const s = _bgTurbineStreaks[i];
      const prog = ((time * s.speed * speedMult + s.phase) % 1.0 + 1.0) % 1.0;
      const sy = botY - prog * spanY;
      const sx = fanCenterX + s.offsetX + Math.sin(time * 2.8 + i) * 5;
      const alpha = Math.sin(prog * Math.PI) * (0.14 + turbPower * 0.24);
      if (alpha <= 0.01) continue;

      ctx.strokeStyle = (i % 2 === 0) ? `rgba(186, 230, 253, ${alpha})` : `rgba(167, 243, 208, ${alpha})`;
      ctx.lineWidth = s.width;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy - s.len);
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function drawRotatingHazardBeacons(ctx, time, camera, force = false) {
  if (!force && _lastBeaconsTime === time) return;
  _lastBeaconsTime = time;

  ctx.save();

  const state = (typeof ACID_SURGE_SYSTEM !== 'undefined') ? ACID_SURGE_SYSTEM.state : 'CALM';
  const isAlarm = (state === 'WARNING' || state === 'RISING' || state === 'FLOODED');
  const rotSpeed = (state === 'WARNING' || state === 'RISING') ? 9.6 : (isAlarm ? 6.8 : 3.8);

  const beamLength = 165;
  const spread = 45 * Math.PI / 180;
  const halfSpread = spread * 0.5;

  const camZoom = (camera && camera.zoom) ? camera.zoom : 1;
  const camX = (camera && typeof camera.x === 'number') ? camera.x : 0;
  const canvasW = (ctx.canvas && ctx.canvas.width) ? ctx.canvas.width : 1920;
  const viewLeft = camX - 180;
  const viewRight = camX + (canvasW / camZoom) + 180;

  for (let i = 0; i < ARENA_2_EMERGENCY_BEACONS.length; i++) {
    const beacon = ARENA_2_EMERGENCY_BEACONS[i];
    const bx = beacon.x;
    const by = beacon.y;

    if (bx + beamLength < viewLeft || bx - beamLength > viewRight) continue;

    const angle = (time * rotSpeed + i * 1.57) % (Math.PI * 2);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(bx - 3, by - 24, 6, 48);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.0;
    ctx.strokeRect(bx - 3, by - 24, 6, 48);

    ctx.fillStyle = '#475569';
    ctx.fillRect(bx - 1.5, by - 20, 3, 3);
    ctx.fillRect(bx - 1.5, by + 18, 3, 3);

    // Snop swiatla (source-over bez screen i bez gradientow)
    ctx.beginPath();
    ctx.moveTo(bx, by - 2);
    ctx.arc(bx, by - 2, beamLength, angle - halfSpread, angle + halfSpread);
    ctx.closePath();
    ctx.fillStyle = isAlarm ? 'rgba(239, 68, 68, 0.18)' : 'rgba(245, 158, 11, 0.14)';
    ctx.fill();

    const innerHalfSpread = halfSpread * 0.42;
    ctx.beginPath();
    ctx.moveTo(bx, by - 2);
    ctx.arc(bx, by - 2, beamLength * 0.75, angle - innerHalfSpread, angle + innerHalfSpread);
    ctx.closePath();
    ctx.fillStyle = isAlarm ? 'rgba(254, 202, 202, 0.24)' : 'rgba(254, 240, 138, 0.20)';
    ctx.fill();

    ctx.fillStyle = isAlarm ? 'rgba(239, 68, 68, 0.32)' : 'rgba(245, 158, 11, 0.26)';
    ctx.beginPath();
    ctx.arc(bx, by - 2, 13, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(bx - 6, by + 1, 12, 8);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(bx - 6, by + 1, 12, 8);

    ctx.fillStyle = isAlarm ? 'rgba(239, 68, 68, 0.88)' : 'rgba(245, 158, 11, 0.82)';
    ctx.beginPath();
    ctx.moveTo(bx - 5, by + 1);
    ctx.lineTo(bx - 5, by - 3);
    ctx.quadraticCurveTo(bx - 5, by - 7, bx, by - 7);
    ctx.quadraticCurveTo(bx + 5, by - 7, bx + 5, by - 3);
    ctx.lineTo(bx + 5, by + 1);
    ctx.closePath();
    ctx.fill();

    const bulbPulse = 0.70 + 0.30 * Math.sin(time * (isAlarm ? 15.0 : 7.6) + i * 1.57);
    ctx.fillStyle = isAlarm ? `rgba(239, 68, 68, ${0.90 * bulbPulse})` : `rgba(245, 158, 11, ${0.85 * bulbPulse})`;
    ctx.beginPath();
    ctx.arc(bx, by - 2.5, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(255, 255, 255, ${bulbPulse})`;
    ctx.beginPath();
    ctx.arc(bx, by - 2.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawRecessedSluiceBays(ctx, time, camera) {
  const camZoom = (camera && camera.zoom) ? camera.zoom : 1;
  const camX = (camera && typeof camera.x === 'number') ? camera.x : 0;
  const canvasW = (ctx.canvas && ctx.canvas.width) ? ctx.canvas.width : 1920;
  const vLeft = camX - 100;
  const vRight = camX + (canvasW / camZoom) + 100;

  const st = (typeof ACID_SURGE_SYSTEM !== 'undefined') ? ACID_SURGE_SYSTEM.state : 'CALM';
  const isAlarm = (st === 'WARNING' || st === 'RISING' || st === 'FLOODED');
  const gateOpen = (typeof ACID_SURGE_SYSTEM !== 'undefined' && typeof ACID_SURGE_SYSTEM.sluiceOpen === 'number')
    ? ACID_SURGE_SYSTEM.sluiceOpen
    : (isAlarm ? 1.0 : 0.0);
  const streamInt = (typeof ACID_SURGE_SYSTEM !== 'undefined' && typeof ACID_SURGE_SYSTEM.sluiceStreamIntensity === 'number')
    ? ACID_SURGE_SYSTEM.sluiceStreamIntensity
    : (st === 'WARNING' ? 0.72 : (isAlarm ? 1.0 : 0.0));

  for (let i = 0; i < ARENA_2_SLUICE_BAYS.length; i++) {
    const bay = ARENA_2_SLUICE_BAYS[i];
    if (bay.x + bay.w < vLeft || bay.x > vRight) continue;

    ctx.fillStyle = 'rgba(7, 12, 18, 0.36)';
    ctx.fillRect(bay.x, bay.y, bay.w, bay.h);
    ctx.strokeStyle = 'rgba(30, 44, 58, 0.42)';
    ctx.lineWidth = 3;
    ctx.strokeRect(bay.x, bay.y, bay.w, bay.h);

    // Komora zrzutowa z animowanymi zasuwami (otwierana fizycznie w WARNING/RISING/FLOODED)
    const chuteW = Math.round(bay.w * 0.56);
    const chuteH = 74;
    const chuteX = bay.streamX - chuteW * 0.5;
    const chuteTopY = bay.chuteY - chuteH;

    ctx.fillStyle = '#04080d';
    ctx.fillRect(chuteX, chuteTopY, chuteW, chuteH);
    if (gateOpen > 0.05) {
      ctx.fillStyle = `rgba(16, 185, 129, ${0.26 * gateOpen})`;
      ctx.fillRect(chuteX + 6, chuteTopY + 6, chuteW - 12, chuteH - 10);
    }

    // Dwie rozsuwane zasuwy pancerne
    const halfDoorW = chuteW * 0.5;
    const slide = gateOpen * (halfDoorW - 8);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(chuteX - slide, chuteTopY, halfDoorW, chuteH);
    ctx.fillRect(chuteX + halfDoorW + slide, chuteTopY, halfDoorW, chuteH);

    // Paski ostrzegawcze na zasuwach
    ctx.fillStyle = isAlarm ? '#f59e0b' : '#475569';
    ctx.fillRect(chuteX - slide + halfDoorW - 6, chuteTopY + 4, 4, chuteH - 8);
    ctx.fillRect(chuteX + halfDoorW + slide + 2, chuteTopY + 4, 4, chuteH - 8);

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.strokeRect(chuteX, chuteTopY, chuteW, chuteH);

    // Kogut alarmowy nad sluza
    const flash = isAlarm ? (0.45 + 0.55 * Math.sin(time * 16.0 + i * 1.4)) : 0.15;
    ctx.fillStyle = isAlarm ? `rgba(239, 68, 68, ${flash})` : 'rgba(100, 116, 139, 0.45)';
    ctx.beginPath();
    ctx.arc(bay.streamX, chuteTopY - 12, isAlarm ? 6.5 : 4.0, 0, Math.PI * 2);
    ctx.fill();
    if (isAlarm && flash > 0.65) {
      ctx.fillStyle = `rgba(254, 202, 202, ${flash})`;
      ctx.beginPath();
      ctx.arc(bay.streamX, chuteTopY - 12, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Gruba, jasna struga kwasu lejacego sie ze sluzy az do tafli currentY
    if (streamInt > 0.03) {
      const surfaceY = getAcidSurfaceY(bay.streamX, time);
      drawToxicCascadeStream(
        ctx,
        bay.streamX,
        bay.chuteY - 4,
        surfaceY,
        bay.streamWidth * streamInt,
        time,
        streamInt
      );
    }
  }
}

export function drawArena2Background(ctx, camera) {
  if (!ctx) return;
  ensureBackgroundAsset();

  ctx.save();
  ctx.globalAlpha = 1.0;

  const W = (typeof getCanvasLogicalWidth === 'function') ? getCanvasLogicalWidth() : (window.innerWidth || 1920);
  const H = (typeof getCanvasLogicalHeight === 'function') ? getCanvasLogicalHeight() : (window.innerHeight || 1080);
  const time = performance.now() * 0.001;

  const camX = camera ? (camera.x || 0) : 0;
  const camY = camera ? (camera.y || 0) : 0;
  const zoom = (camera && camera.zoom) ? camera.zoom : 1;
  const viewW = (camera && typeof camera.viewWidth === 'number' && camera.viewWidth > 0) ? camera.viewWidth : (W / zoom);
  const viewH = (camera && typeof camera.viewHeight === 'number' && camera.viewHeight > 0) ? camera.viewHeight : (H / zoom);

  // Warstwa 0: Spojne podbicie tła bez migotania krawedzi i bez gradientow
  const bgOver = 6;
  const destX = -bgOver;
  const destY = -bgOver;
  const destW = Math.ceil(W) + bgOver * 2;
  const destH = Math.ceil(H) + bgOver * 2;
  ctx.fillStyle = '#070b10';
  ctx.fillRect(destX, destY, destW, destH);

  // Warstwa 1: Malowane tlo assets/arena2_bg.webp z paralaksa i 1px marginesem zrodla
  let bgSrc = null;
  if (isBgImageReady(_bgImg)) {
    bgSrc = isMobileBgViewport() ? (_bgMobileCanvas || bakeMobileBackgroundCanvas() || _bgImg) : _bgImg;
  }

  if (bgSrc) {
    const srcW = bgSrc.naturalWidth || bgSrc.width || 0;
    const srcH = bgSrc.naturalHeight || bgSrc.height || 0;
    const worldW = ARENA_2_CONFIG.width || 4000;
    const worldH = ARENA_2_CONFIG.height || 2400;

    if (srcW > 0 && srcH > 0 && destW > 0 && destH > 0) {
      const targetW = Math.max(W * 1.22, destW + 4);
      const targetH = Math.max(H * 1.22, destH + 4);
      const coverScale = Math.max(targetW / srcW, targetH / srcH);
      const drawW = srcW * coverScale;
      const drawH = srcH * coverScale;

      const maxCamX = Math.max(1, worldW - viewW);
      const maxCamY = Math.max(1, worldH - viewH);
      const nx = Math.max(0, Math.min(1, camX / maxCamX));
      const ny = Math.max(0, Math.min(1, camY / maxCamY));

      const rawSw = destW / coverScale;
      const rawSh = destH / coverScale;
      const rawSx = (nx * Math.max(0, drawW - destW)) / coverScale;
      const rawSy = (ny * Math.max(0, drawH - destH)) / coverScale;

      const minInsetX = srcW >= 4 ? 1 : 0;
      const minInsetY = srcH >= 4 ? 1 : 0;
      const sw = Math.max(1, Math.min(srcW - minInsetX * 2, rawSw));
      const sh = Math.max(1, Math.min(srcH - minInsetY * 2, rawSh));
      const sx = Math.max(minInsetX, Math.min(srcW - minInsetX - sw, rawSx));
      const sy = Math.max(minInsetY, Math.min(srcH - minInsetY - sh, rawSy));

      ctx.drawImage(bgSrc, sx, sy, sw, sh, destX, destY, destW, destH);
    }
  } else {
    ctx.fillStyle = '#0b131b';
    ctx.fillRect(0, H * 0.30, W, H * 0.45);
    ctx.fillStyle = '#071813';
    ctx.fillRect(0, H * 0.75, W, H * 0.25);
  }

  // Lekki ambient atmosferyczny w hali (proste pasy alfa bez gradientow)
  ctx.fillStyle = 'rgba(6, 10, 14, 0.22)';
  ctx.fillRect(0, 0, W, H * 0.28);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.05)';
  ctx.fillRect(0, H * 0.72, W, H * 0.28);

  // Warstwa 2: Elementy architektoniczne w przestrzeni swiata (wnekowe sluzy, kolektory, turbina, koguty)
  ctx.save();
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);

  drawRecessedSluiceBays(ctx, time, camera);
  drawMonumentalCenterTurbine(ctx, time, camera);
  drawSewerPipes(ctx, time, camera);
  drawRotatingHazardBeacons(ctx, time, camera);

  ctx.restore();

  // Warstwa 3: Pyl i drobiny przemyslowe (3 batche path, 0 alokacji GC)
  ctx.fillStyle = 'rgba(245, 158, 11, 0.40)';
  ctx.beginPath();
  for (let i = 0; i < _industrialDust.length; i++) {
    const d = _industrialDust[i];
    if (d.colorType !== 0) continue;
    const dx = (d.baseX + Math.sin(time * 1.2 + d.phase) * 20 - camX * 0.03 % W + W) % W;
    const dy = ((d.baseY + time * d.speedY) % H + H) % H;
    ctx.moveTo(dx + d.size, dy);
    ctx.arc(dx, dy, d.size, 0, Math.PI * 2);
  }
  ctx.fill();

  ctx.fillStyle = 'rgba(148, 163, 184, 0.30)';
  ctx.beginPath();
  for (let i = 0; i < _industrialDust.length; i++) {
    const d = _industrialDust[i];
    if (d.colorType !== 1) continue;
    const dx = (d.baseX + Math.sin(time * 1.2 + d.phase) * 20 - camX * 0.03 % W + W) % W;
    const dy = ((d.baseY + time * d.speedY) % H + H) % H;
    ctx.moveTo(dx + d.size, dy);
    ctx.arc(dx, dy, d.size, 0, Math.PI * 2);
  }
  ctx.fill();

  ctx.fillStyle = 'rgba(52, 211, 153, 0.44)';
  ctx.beginPath();
  for (let i = 0; i < _industrialDust.length; i++) {
    const d = _industrialDust[i];
    if (d.colorType !== 2) continue;
    const dx = (d.baseX + Math.sin(time * 1.2 + d.phase) * 20 - camX * 0.03 % W + W) % W;
    const dy = ((d.baseY + time * d.speedY) % H + H) % H;
    ctx.moveTo(dx + d.size, dy);
    ctx.arc(dx, dy, d.size, 0, Math.PI * 2);
  }
  ctx.fill();

  ctx.restore();
}

export function drawPandoraBackground(ctx, camera) {
  drawArena2Background(ctx, camera);
}
