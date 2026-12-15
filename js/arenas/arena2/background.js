// =========================================================================
// ARENAS/ARENA2/BACKGROUND.JS - MALOWANE TLO WEBP, SCIANY OPOROWE I KOGUTY
// Pelne pokrycie szerokiego ekranu (ZERO czarnej pustki po bokach X<0 i X>4000)
// ZERO lewitujacych niebieskich pudelek sluz i ZERO ciemnych prostokatow w powietrzu
// ZERO ctx.clip(), ZERO createPattern(), ZERO gradients, ZERO shadowBlur, ZERO gCO!='source-over', ZERO EMOJIS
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
  drawArena2Architecture
} from './renderer.js';
import {
  ARENA2_TURBINE_UV,
  getArena2TurbineAngle,
  drawArena2AmbientLife
} from './ambientLife.js';
import {
  getCanvasLogicalWidth,
  getCanvasLogicalHeight
} from '../../camera.js';

const BG_IMAGE_URL = 'assets/arena2_bg.webp';
const TURBINE_ROTOR_URL = 'assets/arena2/bg_turbine_rotor.webp';

let _bgImg = null;
let _turbineRotorImg = null;
let _bgMobileCanvas = null;
let _ambientStripCanvas = null;
let _ambientStripInit = false;
let _bgLoadInit = false;
let _bgCacheBuilds = 0;
let _lastBeaconsTime = -1;

const _bgRectScratch = { x: 0, y: 0, w: 0, h: 0 };

function getAmbientStripCanvas() {
  if (_ambientStripInit) return _ambientStripCanvas;
  _ambientStripInit = true;
  if (typeof document === 'undefined') return null;
  const off = document.createElement('canvas');
  off.width = 1;
  off.height = 128;
  const octx = off.getContext('2d');
  if (!octx || typeof octx.createLinearGradient !== 'function') return null;
  const grad = octx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, 'rgba(18, 25, 22, 0.14)');
  grad.addColorStop(0.18, 'rgba(18, 25, 22, 0.06)');
  grad.addColorStop(0.36, 'rgba(18, 25, 22, 0.0)');
  grad.addColorStop(0.68, 'rgba(20, 70, 53, 0.0)');
  grad.addColorStop(0.86, 'rgba(20, 70, 53, 0.04)');
  grad.addColorStop(1.0, 'rgba(20, 70, 53, 0.08)');
  octx.fillStyle = grad;
  octx.fillRect(0, 0, 1, 128);
  _ambientStripCanvas = off;
  return _ambientStripCanvas;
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

  const rotor = new Image();
  rotor.onerror = () => {};
  rotor.src = TURBINE_ROTOR_URL;
  _turbineRotorImg = rotor;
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

// Zachowane jako kompatybilny punkt wejscia: brak animacji na dalekiej turbinie w tle
// (wlasciwy pionowy ciag pochodzi z kratki na Glownej Estakadzie Y=1360)
export function drawMonumentalCenterTurbine(ctx, time, camera) {
  const zone = ARENA_2_TURBINE_ZONE;
  const turbPower = (typeof ACID_SURGE_SYSTEM !== 'undefined' && typeof ACID_SURGE_SYSTEM.turbinePower === 'number')
    ? ACID_SURGE_SYSTEM.turbinePower
    : 0;
  if (!zone || turbPower <= 0.04) return;
  if (camera) {
    const camZoom = camera.zoom || 1;
    const camX = (typeof camera.x === 'number') ? camera.x : 0;
    const canvasW = (ctx.canvas && ctx.canvas.width) ? ctx.canvas.width : 1920;
    const vLeft = camX - 120;
    const vRight = camX + (canvasW / camZoom) + 120;
    if (zone.maxX < vLeft || zone.minX > vRight) return;
  }
  const pulse = 0.55 + 0.45 * Math.sin(time * (2.8 + turbPower * 5.2));
  ctx.fillStyle = `rgba(78, 168, 116, ${0.035 * turbPower * pulse})`;
  ctx.fillRect(zone.minX + 16, 692, (zone.maxX - zone.minX) - 32, (zone.bottomY || 1360) - 692);
}

export function drawRotatingHazardBeacons(ctx, time, camera, force = false) {
  if (!force && _lastBeaconsTime === time) return;
  _lastBeaconsTime = time;

  ctx.save();

  const state = (typeof ACID_SURGE_SYSTEM !== 'undefined') ? ACID_SURGE_SYSTEM.state : 'CALM';
  const isAlarm = (state === 'WARNING' || state === 'RISING' || state === 'FLOODED');
  const rotSpeed = (state === 'WARNING' || state === 'RISING') ? 9.6 : (isAlarm ? 6.8 : 3.8);

  const beamLength = 155;
  const spread = 42 * Math.PI / 180;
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

    ctx.fillStyle = '#1b2220';
    ctx.fillRect(bx - 3, by - 22, 6, 46);
    ctx.strokeStyle = '#33403b';
    ctx.lineWidth = 1.0;
    ctx.strokeRect(bx - 3, by - 22, 6, 46);

    ctx.beginPath();
    ctx.moveTo(bx, by - 2);
    ctx.arc(bx, by - 2, beamLength, angle - halfSpread, angle + halfSpread);
    ctx.closePath();
    ctx.fillStyle = isAlarm ? 'rgba(239, 68, 68, 0.16)' : 'rgba(245, 158, 11, 0.12)';
    ctx.fill();

    const innerHalfSpread = halfSpread * 0.42;
    ctx.beginPath();
    ctx.moveTo(bx, by - 2);
    ctx.arc(bx, by - 2, beamLength * 0.72, angle - innerHalfSpread, angle + innerHalfSpread);
    ctx.closePath();
    ctx.fillStyle = isAlarm ? 'rgba(254, 202, 202, 0.22)' : 'rgba(254, 240, 138, 0.18)';
    ctx.fill();

    ctx.fillStyle = isAlarm ? 'rgba(239, 68, 68, 0.28)' : 'rgba(245, 158, 11, 0.24)';
    ctx.beginPath();
    ctx.arc(bx, by - 2, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1f2825';
    ctx.fillRect(bx - 6, by + 1, 12, 8);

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
    ctx.arc(bx, by - 2.5, 3.0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// Boczne sciany oporowe hali po bokach X<=0 i X>=4000 (eliminuja czarna pustke na 20:9 i przy krawedziach)
function drawSideRetainingWalls(ctx, camX, viewW, camY, viewH) {
  const wallDepth = 760;
  const topY = Math.min(-300, Math.floor(camY - 200));
  const botY = Math.max(2700, Math.ceil(camY + viewH + 200));
  const wallH = botY - topY;
  const viewLeft = camX - 120;
  const viewRight = camX + viewW + 120;

  if (viewLeft < 40) {
    const lx = -wallDepth;
    ctx.fillStyle = '#1b2421';
    ctx.fillRect(lx, topY, wallDepth, wallH);
    ctx.fillStyle = '#242f2b';
    ctx.fillRect(-56, topY, 56, wallH);
    ctx.fillStyle = '#2d3b36';
    ctx.fillRect(-14, topY, 14, wallH);
    ctx.fillStyle = '#141b19';
    ctx.fillRect(-34, topY, 8, wallH);
    ctx.fillStyle = '#2c3833';
    for (let ry = 160; ry < 2440; ry += 220) {
      ctx.fillRect(-wallDepth, ry, wallDepth, 16);
      ctx.fillStyle = '#161e1b';
      ctx.fillRect(-wallDepth, ry + 16, wallDepth, 6);
      ctx.fillStyle = '#2c3833';
    }
  }

  if (viewRight > 3960) {
    ctx.fillStyle = '#1b2421';
    ctx.fillRect(4000, topY, wallDepth, wallH);
    ctx.fillStyle = '#242f2b';
    ctx.fillRect(4000, topY, 56, wallH);
    ctx.fillStyle = '#2d3b36';
    ctx.fillRect(4000, topY, 14, wallH);
    ctx.fillStyle = '#141b19';
    ctx.fillRect(4026, topY, 8, wallH);
    ctx.fillStyle = '#2c3833';
    for (let ry = 160; ry < 2440; ry += 220) {
      ctx.fillRect(4000, ry, wallDepth, 16);
      ctx.fillStyle = '#161e1b';
      ctx.fillRect(4000, ry + 16, wallDepth, 6);
      ctx.fillStyle = '#2c3833';
    }
  }
}

// Przelewy zrzutu wbudowane wylacznie w sciany oporowe lub pod spodem Glownej Estakady
function drawEmbeddedSluiceOutlets(ctx, time, camera) {
  if (typeof ACID_SURGE_SYSTEM !== 'undefined' && ACID_SURGE_SYSTEM.disabled) return;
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
    if (bay.x + bay.w + 40 < vLeft || bay.x - 40 > vRight) continue;

    // Kompaktowy wylot przelewowy z rozsuwanymi zasuwami (zero lewitujacych pudelek)
    const chuteW = Math.round(bay.w * 0.64);
    const chuteH = Math.min(44, bay.h);
    const chuteX = bay.streamX - chuteW * 0.5;
    const chuteTopY = bay.chuteY - chuteH;

    ctx.fillStyle = '#1b2320';
    ctx.fillRect(chuteX - 6, chuteTopY - 6, chuteW + 12, chuteH + 6);
    ctx.fillStyle = '#07120e';
    ctx.fillRect(chuteX, chuteTopY, chuteW, chuteH);

    if (gateOpen > 0.05) {
      ctx.fillStyle = `rgba(37, 107, 77, ${0.34 * gateOpen})`;
      ctx.fillRect(chuteX + 4, chuteTopY + 4, chuteW - 8, chuteH - 6);
    }

    const halfDoorW = chuteW * 0.5;
    const slide = gateOpen * (halfDoorW - 6);
    ctx.fillStyle = '#27322e';
    ctx.fillRect(chuteX - slide, chuteTopY, halfDoorW, chuteH);
    ctx.fillRect(chuteX + halfDoorW + slide, chuteTopY, halfDoorW, chuteH);

    ctx.fillStyle = isAlarm ? '#d97706' : '#4a5953';
    ctx.fillRect(chuteX - slide + halfDoorW - 5, chuteTopY + 4, 3, chuteH - 8);
    ctx.fillRect(chuteX + halfDoorW + slide + 2, chuteTopY + 4, 3, chuteH - 8);

    ctx.strokeStyle = '#36433e';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(chuteX, chuteTopY, chuteW, chuteH);

    const flash = isAlarm ? (0.45 + 0.55 * Math.sin(time * 16.0 + i * 1.4)) : 0.16;
    ctx.fillStyle = isAlarm ? `rgba(239, 68, 68, ${flash})` : 'rgba(100, 116, 110, 0.45)';
    ctx.beginPath();
    ctx.arc(bay.streamX, chuteTopY - 8, isAlarm ? 5.0 : 3.2, 0, Math.PI * 2);
    ctx.fill();

    if (streamInt > 0.03) {
      const surfaceY = getAcidSurfaceY(bay.streamX, time);
      drawToxicCascadeStream(
        ctx,
        bay.streamX,
        bay.chuteY - 2,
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

  // Warstwa 0: Spojne podbicie tła w palecie hali (ZERO czarnej pustki)
  const bgOver = 8;
  const destX = -bgOver;
  const destY = -bgOver;
  const destW = Math.ceil(W) + bgOver * 2;
  const destH = Math.ceil(H) + bgOver * 2;
  ctx.fillStyle = '#242f2b';
  ctx.fillRect(destX, destY, destW, destH);

  // Warstwa 1: Malowane tlo assets/arena2_bg.webp pokrywajace pelny ekran z paralaksa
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
      const targetW = Math.max(W * 1.22, destW + 8);
      const targetH = Math.max(H * 1.22, destH + 8);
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

      const scaleX = destW / sw;
      const scaleY = destH / sh;
      const bgW = srcW * scaleX;
      const bgH = srcH * scaleY;
      const bgX = destX - sx * scaleX;
      const bgY = destY - sy * scaleY;
      _bgRectScratch.x = bgX;
      _bgRectScratch.y = bgY;
      _bgRectScratch.w = bgW;
      _bgRectScratch.h = bgH;

      // Kanapka turbiny (0 ctx.clip()): 1. ciemny szyb -> 2. obracajacy sie wirnik -> 3. tlo z wycietym otworem
      const tCx = bgX + ARENA2_TURBINE_UV.cxU * bgW;
      const tCy = bgY + ARENA2_TURBINE_UV.cyV * bgH;
      const tHoleR = Math.max(ARENA2_TURBINE_UV.holeRU * bgW, ARENA2_TURBINE_UV.holeRV * bgH);
      if (
        tCx + tHoleR >= destX &&
        tCx - tHoleR <= destX + destW &&
        tCy + tHoleR >= destY &&
        tCy - tHoleR <= destY + destH
      ) {
        // 1. Gleboki cien szybu za otworem turbiny (zabezpiecza tez czas ladowania wirnika)
        ctx.fillStyle = '#14211f';
        ctx.beginPath();
        ctx.arc(tCx, tCy, tHoleR + 3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#0e1817';
        ctx.beginPath();
        ctx.arc(tCx, tCy, tHoleR * 0.48, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#1d2f2c';
        ctx.lineWidth = Math.max(1.5, tHoleR * 0.045);
        ctx.beginPath();
        ctx.arc(tCx, tCy, tHoleR * 0.64, 0, Math.PI * 2);
        ctx.stroke();

        // 2. Obracajacy sie malarski wirnik bg_turbine_rotor.webp (9-arg drawImage)
        if (isBgImageReady(_turbineRotorImg)) {
          const rw = _turbineRotorImg.naturalWidth || _turbineRotorImg.width || 320;
          const rh = _turbineRotorImg.naturalHeight || _turbineRotorImg.height || 320;
          const rHalfW = ARENA2_TURBINE_UV.rotorHalfU * bgW;
          const rHalfH = ARENA2_TURBINE_UV.rotorHalfV * bgH;
          ctx.save();
          ctx.translate(tCx, tCy);
          ctx.rotate(getArena2TurbineAngle());
          ctx.drawImage(_turbineRotorImg, 0, 0, rw, rh, -rHalfW, -rHalfH, rHalfW * 2, rHalfH * 2);
          ctx.restore();
        }
      }

      // 3. Malowane tlo na wierzchu (obudowa turbiny idealnie zaslania krawedzie lopatek)
      ctx.drawImage(bgSrc, sx, sy, sw, sh, destX, destY, destW, destH);

      // 4. Subtelne zycie tla (1:1 wspolrzedne paralaksy, PRZED rurami visualProps i graczami)
      drawArena2AmbientLife(ctx, _bgRectScratch);
    }
  } else {
    ctx.fillStyle = '#2d3934';
    ctx.fillRect(0, 0, W, H * 0.72);
    ctx.fillStyle = '#183328';
    ctx.fillRect(0, H * 0.72, W, H * 0.28);
  }

  // Delikatny, plynny ambient hali z jednorazowo skeszowanego offscreen paska (ZERO twardych pasow fillRect i ZERO gradientow w petli)
  const ambientStrip = getAmbientStripCanvas();
  if (ambientStrip && W > 0 && H > 0) {
    ctx.drawImage(ambientStrip, 0, 0, 1, 128, 0, 0, W, H);
  }

  // Warstwa 2: Sciany oporowe, przelewy w scianach/pod estakada, kolektory, koguty oraz cala architektura PRZED postaciami
  ctx.save();
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);

  drawSideRetainingWalls(ctx, camX, viewW, camY, viewH);
  drawEmbeddedSluiceOutlets(ctx, time, camera);
  drawMonumentalCenterTurbine(ctx, time, camera);
  drawSewerPipes(ctx, time, camera);
  drawRotatingHazardBeacons(ctx, time, camera);
  drawArena2Architecture(ctx, camera);

  ctx.restore();

  // Warstwa 3: Pyl i drobiny przemyslowe (3 batche path, 0 alokacji GC)
  ctx.fillStyle = 'rgba(245, 158, 11, 0.34)';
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

  ctx.fillStyle = 'rgba(148, 163, 184, 0.24)';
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

  ctx.fillStyle = 'rgba(78, 168, 116, 0.34)';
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
