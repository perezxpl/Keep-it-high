// =========================================================================
// ARENAS/ARENA2/RENDERER.JS - KOORDYNATOR RENDEROWANIA (TOKSYCZNE SCIEKI)
// Czysty DAG: background.js + geometry.js + sewerPipes.js + submergedSkeletons.js
// ZERO ctx.clip(), ZERO createPattern(), ZERO gradients, ZERO shadowBlur, ZERO gCO!='source-over', ZERO EMOJIS
// =========================================================================

import {
  ARENA_2_CONFIG,
  _acidFlotsam
} from './layout.js';
import {
  ACID_SURGE_SYSTEM,
  _toxicVaporParticles,
  _surfaceBubbles,
  getAcidSurfaceY,
  drawAcidDeathEffects
} from './state.js';
import {
  drawArena2Background,
  drawPandoraBackground,
  drawMonumentalCenterTurbine,
  drawRotatingHazardBeacons
} from './background.js';
import {
  drawArena2SupportStructures,
  drawArena2PlatformsAndCovers
} from './geometry.js';
import {
  drawSewerPipes,
  drawSewerImpacts,
  ARENA_2_SEWER_PIPES
} from './sewerPipes.js';
import {
  drawSubmergedAcidSkeletons
} from './submergedSkeletons.js';

export {
  drawArena2Background,
  drawPandoraBackground,
  drawMonumentalCenterTurbine,
  drawRotatingHazardBeacons,
  drawSewerPipes,
  drawSewerImpacts,
  ARENA_2_SEWER_PIPES,
  drawSubmergedAcidSkeletons
};

const WORLD_W = ARENA_2_CONFIG.width || 4000;
const WORLD_H = ARENA_2_CONFIG.height || 2400;

// Pre-alokowany bufor fal kwasu (0 alokacji GC co klatke)
const WAVE_STEP = 20;
const MAX_WAVE_SAMPLES = Math.floor(WORLD_W / WAVE_STEP) + 2;
const _waveYBuffer = new Float64Array(MAX_WAVE_SAMPLES);

const _dockStrobeList = [
  { x: 150,  y: 1774 },
  { x: 890,  y: 1760 },
  { x: 3110, y: 1760 },
  { x: 3850, y: 1774 }
];

// =========================================================================
// 1. GLOWNA PROCEDURA RENDEROWANIA GEOMETRII I KWASU ARENY 2
// =========================================================================
export function drawArena2Geometry(ctx, camera) {
  if (!ctx) return;
  ctx.save();
  ctx.globalAlpha = 1.0;

  const time = performance.now() * 0.001;
  const canvasW = (ctx.canvas && ctx.canvas.width) || (typeof window !== 'undefined' ? window.innerWidth : 1920);
  const canvasH = (ctx.canvas && ctx.canvas.height) || (typeof window !== 'undefined' ? window.innerHeight : 1080);
  const camZoom = (camera && camera.zoom) ? camera.zoom : 1;
  const camX = (camera && typeof camera.x === 'number') ? camera.x : 0;
  const camY = (camera && typeof camera.y === 'number') ? camera.y : 0;
  const viewLeft = camX - 100;
  const viewRight = camX + (canvasW / camZoom) + 100;
  const bottomY = Math.max(WORLD_H, camY + (canvasH / camZoom) + 240);

  const curAcidY = Math.floor((typeof ACID_SURGE_SYSTEM !== 'undefined') ? ACID_SURGE_SYSTEM.currentY : 2160);

  // 1. Podklad ciemnej otchlani pod kwasem (bez wystawania poza swiat)
  ctx.fillStyle = '#010403';
  ctx.fillRect(0, curAcidY - 8, WORLD_W, (bottomY - curAcidY) + 120);

  // 2. Warstwa niekolizyjnych podpor konstrukcyjnych ZA bryłami platform
  drawArena2SupportStructures(ctx, viewLeft, viewRight, bottomY);

  // 3. Sprite'y WebP platform (rampy -> bastiony/doki/hub -> rury sufitowe -> oslony)
  drawArena2PlatformsAndCovers(ctx, viewLeft, viewRight);

  // 4. Zbiornik toksycznego kwasu i jego zawartosc
  drawAcidLevel(ctx, curAcidY, bottomY, camera);
  drawSubmergedAcidSkeletons(ctx, time, camera);
  drawAcidFlotsam(ctx, time, camera);
  drawSewerImpacts(ctx, time, camera);
  drawAcidSurfaceBubbles(ctx, time, camera, viewLeft, viewRight);
  drawAcidUpwardUnderglow(ctx, camera, viewLeft, viewRight);
  drawAcidDeathEffects(ctx, time, camera, viewLeft, viewRight);

  // 5. Krawedziowe akcenty swiatla na dokach i atmosferyczne opary
  drawPlatformRimLighting(ctx, viewLeft, viewRight);
  drawToxicVaporMotes(ctx, time, camera, viewLeft, viewRight);
  drawAcidVaporAndHazards(ctx, time, viewLeft, viewRight);
  drawAcidSurgeWarningBanner(ctx, time, camera);

  ctx.restore();
}

export function renderPandoraTerrain(ctx, camera) {
  drawArena2Geometry(ctx, camera);
}

export function drawArena2Foreground(ctx, camera) {
  drawArena2Geometry(ctx, camera);
}

// =========================================================================
// 2. ZBIORNIK KWASU (WARSTWY GLEBI BEZ CREATE_LINEAR_GRADIENT)
// =========================================================================
export function drawAcidLevel(ctx, currentY, bottomY = WORLD_H, camera) {
  const curY = (currentY !== undefined && currentY !== null)
    ? currentY
    : ((typeof ACID_SURGE_SYSTEM !== 'undefined') ? ACID_SURGE_SYSTEM.currentY : 2160);
  const BOTTOM_Y = Math.max(WORLD_H, bottomY || WORLD_H);
  const time = performance.now() * 0.001;

  ctx.save();
  ctx.globalAlpha = 1.0;

  const camZoom = (camera && camera.zoom) ? camera.zoom : 1;
  const camX = (camera && typeof camera.x === 'number') ? camera.x : 0;
  const canvasW = (ctx.canvas && ctx.canvas.width) ? ctx.canvas.width : 1920;
  const rawLeft = Math.max(0, Math.floor((camX - 60) / WAVE_STEP) * WAVE_STEP);
  const rawRight = Math.min(WORLD_W, Math.ceil((camX + canvasW / camZoom + 60) / WAVE_STEP) * WAVE_STEP);
  const startX = (rawRight > rawLeft && rawLeft >= 0 && rawRight <= WORLD_W) ? rawLeft : 0;
  const endX = (rawRight > rawLeft && rawLeft >= 0 && rawRight <= WORLD_W) ? rawRight : WORLD_W;

  let count = 0;
  for (let x = startX; x <= endX && count < MAX_WAVE_SAMPLES; x += WAVE_STEP) {
    _waveYBuffer[count++] = curY + Math.sin(time * 3.0 + x * 0.02) * 5.0;
  }
  if (count < 2) {
    ctx.restore();
    return;
  }

  // Dno zbiornika (100% krycie)
  ctx.fillStyle = '#010a05';
  ctx.fillRect(startX, curY + 110, endX - startX, Math.max(0, BOTTOM_Y - (curY + 110)));

  // Warstwa glebinowa kwasu
  ctx.fillStyle = '#052e16';
  ctx.beginPath();
  ctx.moveTo(startX, curY + 120);
  for (let i = 0; i < count; i++) {
    ctx.lineTo(startX + i * WAVE_STEP, _waveYBuffer[i]);
  }
  ctx.lineTo(startX + (count - 1) * WAVE_STEP, curY + 120);
  ctx.closePath();
  ctx.fill();

  // Warstwa srodkowa
  ctx.fillStyle = '#15803d';
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const x = startX + i * WAVE_STEP;
    if (i === 0) ctx.moveTo(x, _waveYBuffer[i]);
    else ctx.lineTo(x, _waveYBuffer[i]);
  }
  for (let i = count - 1; i >= 0; i--) {
    ctx.lineTo(startX + i * WAVE_STEP, _waveYBuffer[i] + 54);
  }
  ctx.closePath();
  ctx.fill();

  // Przypowierzchniowa warstwa toksycznej zieleni
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const x = startX + i * WAVE_STEP;
    if (i === 0) ctx.moveTo(x, _waveYBuffer[i]);
    else ctx.lineTo(x, _waveYBuffer[i]);
  }
  for (let i = count - 1; i >= 0; i--) {
    ctx.lineTo(startX + i * WAVE_STEP, _waveYBuffer[i] + 16);
  }
  ctx.closePath();
  ctx.fill();

  // Grzbiet fali
  ctx.strokeStyle = '#86efac';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const x = startX + i * WAVE_STEP;
    if (i === 0) ctx.moveTo(x, _waveYBuffer[i]);
    else ctx.lineTo(x, _waveYBuffer[i]);
  }
  ctx.stroke();

  ctx.restore();
}

export function drawAcidLake(ctx, time, bottomY, camera) {
  const curY = (typeof ACID_SURGE_SYSTEM !== 'undefined') ? ACID_SURGE_SYSTEM.currentY : 2160;
  drawAcidLevel(ctx, curY, bottomY, camera);
}

// =========================================================================
// 3. DETALE NA TAFLI KWASU (BECZKI, CZASZKI, KOSCI - ZERO 'screen')
// =========================================================================
export function drawAcidFlotsam(ctx, time, camera) {
  if (!ctx || !_acidFlotsam || _acidFlotsam.length === 0) return;

  const camZoom = (camera && camera.zoom) ? camera.zoom : 1;
  const camX = (camera && typeof camera.x === 'number') ? camera.x : 0;
  const canvasW = (ctx.canvas && ctx.canvas.width) ? ctx.canvas.width : 1920;
  const viewLeft = camX - 70;
  const viewRight = camX + (canvasW / camZoom) + 70;

  ctx.save();

  for (let i = 0; i < _acidFlotsam.length; i++) {
    const item = _acidFlotsam[i];
    const curX = item.baseX + Math.sin(time * item.driftSpeed + item.phase) * item.driftAmp;
    if (curX + 60 < viewLeft || curX - 60 > viewRight) continue;

    const curY = getAcidSurfaceY(curX, time) + (item.yOffset || 0);
    const yL = getAcidSurfaceY(curX - 14, time);
    const yR = getAcidSurfaceY(curX + 14, time);
    const totalAngle = Math.atan2(yR - yL, 28) + Math.sin(time * 2.2 + item.phase) * item.tiltAmp;

    ctx.save();
    ctx.translate(curX, curY);
    ctx.rotate(totalAngle);

    switch (item.type) {
      case 'barrel':
        drawFloatingBarrel(ctx, item.size, time, item);
        break;
      case 'skull':
        drawFloatingSkull(ctx, item.size);
        break;
      case 'bones':
        drawFloatingBones(ctx, item.size);
        break;
      case 'fish_skeleton':
        drawFloatingFishBones(ctx, item.size);
        break;
    }

    ctx.restore();
  }

  ctx.restore();
}

function drawFloatingBarrel(ctx, size, time, item) {
  const w = size;
  const h = size * 1.3;
  const halfW = w * 0.5;
  const halfH = h * 0.5;

  const leakPulse = 0.55 + 0.45 * Math.sin(time * 3.5 + item.phase);
  ctx.fillStyle = `rgba(74, 222, 128, ${0.30 * leakPulse})`;
  ctx.beginPath();
  ctx.ellipse(0, 4, w * 1.2, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#b45309';
  ctx.fillRect(-halfW, -halfH, w, h);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-halfW * 0.2, -halfH, halfW * 0.5, h);
  ctx.fillStyle = '#78350f';
  ctx.fillRect(-halfW, -halfH, halfW * 0.35, h);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(-halfW, -halfH, w, h);

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-halfW, -halfH * 0.55);
  ctx.lineTo(halfW, -halfH * 0.55);
  ctx.moveTo(-halfW, 0);
  ctx.lineTo(halfW, 0);
  ctx.moveTo(-halfW, halfH * 0.55);
  ctx.lineTo(halfW, halfH * 0.55);
  ctx.stroke();

  ctx.fillStyle = 'rgba(21, 128, 61, 0.80)';
  ctx.fillRect(-halfW - 0.5, 0, w + 1, halfH + 1);

  for (let s = 0; s < 3; s++) {
    const sProg = ((time * 0.75 + s * 0.33 + item.phase) % 1.0 + 1.0) % 1.0;
    const smX = (halfW * 0.45) + Math.sin(time * 3.5 + s * 2) * (3.5 + sProg * 7);
    const smY = -halfH * 0.3 - sProg * 28;
    const smR = 2.4 + sProg * 6.5;
    const smA = Math.sin(sProg * Math.PI) * 0.34;
    ctx.fillStyle = `rgba(74, 222, 128, ${smA})`;
    ctx.beginPath();
    ctx.arc(smX, smY, smR, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(134, 239, 172, 0.75)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(0, 0, halfW + 3.0, 2.5, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function drawFloatingSkull(ctx, size) {
  const r = size * 0.5;
  ctx.fillStyle = 'rgba(74, 222, 128, 0.16)';
  ctx.beginPath();
  ctx.ellipse(0, 1, r * 1.5, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#cbd5e1';
  ctx.beginPath();
  ctx.arc(0, -r * 0.25, r * 0.75, Math.PI, 0);
  ctx.lineTo(r * 0.55, r * 0.35);
  ctx.lineTo(r * 0.35, r * 0.65);
  ctx.lineTo(-r * 0.35, r * 0.65);
  ctx.lineTo(-r * 0.55, r * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.0;
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(-r * 0.32, -r * 0.12, r * 0.22, 0, Math.PI * 2);
  ctx.arc(r * 0.32, -r * 0.12, r * 0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(74, 222, 128, 0.85)';
  ctx.beginPath();
  ctx.arc(-r * 0.32, -r * 0.10, 1.2, 0, Math.PI * 2);
  ctx.arc(r * 0.32, -r * 0.10, 1.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(21, 128, 61, 0.78)';
  ctx.fillRect(-r * 0.6, 0, r * 1.2, r * 0.85);
}

function drawFloatingBones(ctx, size) {
  const halfLen = size * 0.5;
  ctx.fillStyle = 'rgba(74, 222, 128, 0.16)';
  ctx.beginPath();
  ctx.ellipse(0, 0, halfLen + 4, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#334155';
  ctx.fillStyle = '#cbd5e1';
  ctx.lineWidth = 0.9;
  for (let k = 0; k < 2; k++) {
    ctx.save();
    ctx.rotate(k === 0 ? 0.28 : -0.35);
    ctx.fillRect(-halfLen * 0.7, -2.0, halfLen * 1.4, 4.0);
    ctx.strokeRect(-halfLen * 0.7, -2.0, halfLen * 1.4, 4.0);
    ctx.restore();
  }
}

function drawFloatingFishBones(ctx, size) {
  const halfLen = size * 0.5;
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-halfLen + 5, 0);
  ctx.lineTo(halfLen - 4, 0);
  for (let r = 0; r < 5; r++) {
    const rx = -halfLen + 7 + r * 3.5;
    ctx.moveTo(rx, -4);
    ctx.lineTo(rx + 1.5, 4);
  }
  ctx.stroke();
}

// =========================================================================
// 4. SWIATLO OD KWASU, OPARY, BABELKI I BANER ALARMU (ZERO GRAD/SCREEN/BLUR)
// =========================================================================
export function drawAcidUpwardUnderglow(ctx, camera, viewLeft, viewRight) {
  const curY = (typeof ACID_SURGE_SYSTEM !== 'undefined') ? ACID_SURGE_SYSTEM.currentY : 2160;
  const left = (typeof viewLeft === 'number') ? viewLeft : -100;
  const right = (typeof viewRight === 'number') ? viewRight : 4100;
  const w = Math.max(100, right - left);

  ctx.fillStyle = 'rgba(34, 197, 94, 0.12)';
  ctx.fillRect(left, curY - 70, w, 70);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.06)';
  ctx.fillRect(left, curY - 170, w, 100);
}

export function drawPlatformRimLighting(ctx, viewLeft, viewRight) {
  ctx.strokeStyle = 'rgba(74, 222, 128, 0.34)';
  ctx.lineWidth = 2.0;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (viewLeft === undefined || (900 >= viewLeft && 140 <= viewRight)) {
    ctx.moveTo(190, 1898);
    ctx.lineTo(840, 1898);
  }
  if (viewLeft === undefined || (3860 >= viewLeft && 3100 <= viewRight)) {
    ctx.moveTo(3160, 1898);
    ctx.lineTo(3810, 1898);
  }
  ctx.stroke();
}

export function drawToxicVaporMotes(ctx, time, camera, viewLeft, viewRight) {
  ctx.save();
  const curY = (typeof ACID_SURGE_SYSTEM !== 'undefined') ? ACID_SURGE_SYSTEM.currentY : 2160;
  const left = (viewLeft !== undefined) ? viewLeft - 30 : -100;
  const right = (viewRight !== undefined) ? viewRight + 30 : 4100;

  for (let i = 0; i < _toxicVaporParticles.length; i++) {
    const p = _toxicVaporParticles[i];
    if (p.baseX < left || p.baseX > right) continue;
    const progress = ((time * p.driftSpeed + p.phase) % 1.0 + 1.0) % 1.0;
    const y = curY - progress * 190;
    const x = p.baseX + Math.sin(time * p.speed + p.phase) * p.amp;
    const r = p.radius * (0.85 + 0.35 * progress);
    const alpha = Math.sin(progress * Math.PI) * 0.14;
    if (alpha <= 0.005) continue;

    ctx.fillStyle = `rgba(52, 211, 153, ${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawAcidSurfaceBubbles(ctx, time, camera, viewLeft, viewRight) {
  ctx.save();
  const left = (viewLeft !== undefined) ? viewLeft - 20 : -100;
  const right = (viewRight !== undefined) ? viewRight + 20 : 4100;

  for (let i = 0; i < _surfaceBubbles.length; i++) {
    const b = _surfaceBubbles[i];
    if (b.x < left || b.x > right) continue;

    const cycleTime = (time + b.phase) % b.cycleDuration;
    const cycleProgress = cycleTime / b.cycleDuration;
    const surfaceY = getAcidSurfaceY(b.x, time);

    if (cycleProgress < 0.72) {
      const growProgress = cycleProgress / 0.72;
      const r = 0.8 + (b.maxRadius - 0.8) * growProgress;
      const bubbleY = surfaceY - r * 0.45;

      ctx.fillStyle = 'rgba(167, 243, 208, 0.72)';
      ctx.beginPath();
      ctx.arc(b.x, bubbleY, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x - r * 0.3, bubbleY - r * 0.35, r * 0.35, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const popProgress = (cycleProgress - 0.72) / 0.28;
      if (popProgress < 0.35) {
        const burstR = b.maxRadius + popProgress * 9.0;
        const ringAlpha = (1.0 - popProgress / 0.35) * 0.60;
        ctx.strokeStyle = `rgba(110, 231, 183, ${ringAlpha})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(b.x, surfaceY, burstR, 0, Math.PI * 2);
        ctx.stroke();
      }

      const dropAlpha = (1.0 - popProgress) * 0.80;
      ctx.fillStyle = `rgba(167, 243, 208, ${dropAlpha})`;
      for (let d = 0; d < b.droplets.length; d++) {
        const dr = b.droplets[d];
        const dtSeconds = popProgress * 0.45;
        const dropX = b.x + dr.vx * dtSeconds;
        const dropY = surfaceY + dr.vy * dtSeconds + 0.5 * 180 * dtSeconds * dtSeconds;
        ctx.beginPath();
        ctx.arc(dropX, dropY, dr.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

function drawAcidVaporAndHazards(ctx, time, viewLeft, viewRight) {
  ctx.save();
  for (let sIdx = 0; sIdx < _dockStrobeList.length; sIdx++) {
    const st = _dockStrobeList[sIdx];
    if (viewLeft !== undefined && (st.x < viewLeft || st.x > viewRight)) continue;
    const flash = Math.pow(Math.sin(time * 4.0 + sIdx * 1.57), 8);
    ctx.fillStyle = `rgba(239, 68, 68, ${0.24 + flash * 0.72})`;
    ctx.beginPath();
    ctx.arc(st.x, st.y - 4, 3.5, 0, Math.PI * 2);
    ctx.fill();

    if (flash > 0.4) {
      ctx.fillStyle = `rgba(254, 202, 202, ${flash})`;
      ctx.beginPath();
      ctx.arc(st.x, st.y - 4, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawAcidSurgeWarningBanner(ctx, time, camera) {
  const state = (typeof ACID_SURGE_SYSTEM !== 'undefined') ? ACID_SURGE_SYSTEM.state : 'CALM';
  if (state !== 'WARNING' && state !== 'FLOODED') return;

  ctx.save();

  const canvasW = (ctx.canvas && ctx.canvas.width) || (typeof window !== 'undefined' ? window.innerWidth : 1920);
  const camZoom = (camera && camera.zoom) ? camera.zoom : 1;
  const camX = (camera && typeof camera.x === 'number') ? camera.x : 0;
  const camY = (camera && typeof camera.y === 'number') ? camera.y : 0;

  const screenCenterX = camX + (canvasW / camZoom) * 0.5;
  const bannerY = camY + 80 / camZoom;

  if (state === 'WARNING') {
    const pulse = 0.5 + 0.5 * Math.sin(time * 14.0);
    const bannerW = 600;
    const bannerH = 46;
    const bx = screenCenterX - bannerW * 0.5;
    const by = bannerY;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fillRect(bx, by, bannerW, bannerH);
    ctx.strokeStyle = `rgba(245, 158, 11, ${0.4 + 0.6 * pulse})`;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(bx, by, bannerW, bannerH);

    ctx.fillStyle = `rgba(245, 158, 11, ${0.8 * pulse})`;
    for (let sx = bx + 4; sx < bx + 36; sx += 8) {
      ctx.fillRect(sx, by + 4, 4, bannerH - 8);
    }
    for (let sx = bx + bannerW - 36; sx < bx + bannerW - 4; sx += 8) {
      ctx.fillRect(sx, by + 4, 4, bannerH - 8);
    }

    ctx.font = '900 13px monospace';
    ctx.fillStyle = `rgba(254, 240, 138, ${0.9 + 0.1 * pulse})`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ALARM: ZRZUT KWASU // EWAKUACJA DOLNYCH DOKOW', screenCenterX, by + 16);

    ctx.font = '700 11px monospace';
    ctx.fillStyle = '#f59e0b';
    ctx.fillText(`POZIOM ZAGROZENIA ROSNIE ZA: ${Math.max(0, ACID_SURGE_SYSTEM.timer).toFixed(1)}s`, screenCenterX, by + 33);
  } else if (state === 'FLOODED') {
    const pulse = 0.6 + 0.4 * Math.sin(time * 3.5);
    const bannerW = 440;
    const bannerH = 26;
    const bx = screenCenterX - bannerW * 0.5;
    const by = bannerY;

    ctx.fillStyle = 'rgba(6, 30, 20, 0.85)';
    ctx.fillRect(bx, by, bannerW, bannerH);
    ctx.strokeStyle = `rgba(16, 185, 129, ${0.5 * pulse})`;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, bannerW, bannerH);

    ctx.font = '900 11px monospace';
    ctx.fillStyle = `rgba(167, 243, 208, ${0.9 * pulse})`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`DOLNE DOKI ZALANE // CZAS DO ODPLYWU: ${Math.max(0, ACID_SURGE_SYSTEM.timer).toFixed(0)}s`, screenCenterX, by + 13);
  }

  ctx.restore();
}
