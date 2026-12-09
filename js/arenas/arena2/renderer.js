// =========================================================================
// ARENAS/ARENA2/RENDERER.JS - KOORDYNATOR RENDEROWANIA (TOKSYCZNE SCIEKI)
// Czysty DAG: background.js + geometry.js + sewerPipes.js + submergedSkeletons.js
// ZERO ctx.clip(), ZERO createPattern(), ZERO gradients, ZERO shadowBlur, ZERO gCO!='source-over', ZERO EMOJIS
// =========================================================================

import {
  ARENA_2_CONFIG,
  ARENA_2_STEAM_VENTS,
  ARENA_2_TURBINE_ZONE,
  _acidFlotsam
} from './layout.js';
import {
  ACID_SURGE_SYSTEM,
  _toxicVaporParticles,
  _surfaceBubbles,
  _acidSplashParticles,
  _acidDebrisList,
  _acidSmokeParticles,
  _acidBoilEmitters,
  _nearSurfaceSteamPool,
  _geyserSteamPool,
  isDockSteamGeyserActive,
  getAcidSurfaceY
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
  { x: 170,  y: 1774 },
  { x: 910,  y: 1760 },
  { x: 3050, y: 1760 },
  { x: 3790, y: 1774 }
];

const _turbineWindStreaks = [];
for (let i = 0; i < 22; i++) {
  _turbineWindStreaks.push({
    offsetX: -152 + ((i * 29.7) % 304),
    phase: (i * 0.173) % 1.0,
    speed: 1.05 + (i % 5) * 0.22,
    len: 42 + (i % 4) * 16,
    width: 1.4 + (i % 3) * 0.6
  });
}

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

  // 3. Sprite'y WebP platform (rampy -> bastiony/doki/hub -> rury sufitowe -> oslony -> zawor)
  drawArena2PlatformsAndCovers(ctx, viewLeft, viewRight);
  drawTurbineWindChimney(ctx, time, viewLeft, viewRight);
  drawDockSteamGeysers(ctx, time, viewLeft, viewRight);

  // 4. Zbiornik toksycznego kwasu i jego zawartosc
  drawAcidLevel(ctx, curAcidY, bottomY, camera);
  drawSubmergedAcidSkeletons(ctx, time, camera);
  drawAcidFlotsam(ctx, time, camera);
  drawAcidDrainVortex(ctx, time, viewLeft, viewRight);
  drawSewerImpacts(ctx, time, camera);
  drawAcidSurfaceBubbles(ctx, time, camera, viewLeft, viewRight);
  drawAcidUpwardUnderglow(ctx, camera, viewLeft, viewRight);
  drawAcidDeathEffects(ctx, time, camera, viewLeft, viewRight);
  drawNearSurfaceAcidSteam(ctx, viewLeft, viewRight);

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
  if (viewLeft === undefined || (920 >= viewLeft && 160 <= viewRight)) {
    ctx.moveTo(210, 1898);
    ctx.lineTo(860, 1898);
  }
  if (viewLeft === undefined || (3800 >= viewLeft && 3040 <= viewRight)) {
    ctx.moveTo(3100, 1898);
    ctx.lineTo(3750, 1898);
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

// =========================================================================
// 5. EFEKTY ETAPU 4: KOMIN WIATRU TURBINY, GEJZERY PARY, WIR ODPLYWU, SYK
// =========================================================================
export function drawTurbineWindChimney(ctx, time, viewLeft, viewRight) {
  const power = (typeof ACID_SURGE_SYSTEM !== 'undefined' && typeof ACID_SURGE_SYSTEM.turbinePower === 'number')
    ? ACID_SURGE_SYSTEM.turbinePower
    : 0;
  if (power <= 0.04) return;
  if (ARENA_2_TURBINE_ZONE.maxX < viewLeft || ARENA_2_TURBINE_ZONE.minX > viewRight) return;

  ctx.save();
  const cx = ARENA_2_TURBINE_ZONE.centerX;
  const topY = ARENA_2_TURBINE_ZONE.topY;
  const botY = ARENA_2_TURBINE_ZONE.bottomY || 1420;
  const spanY = botY - topY;

  ctx.fillStyle = `rgba(186, 230, 253, ${0.06 * power})`;
  ctx.fillRect(ARENA_2_TURBINE_ZONE.minX, topY, ARENA_2_TURBINE_ZONE.maxX - ARENA_2_TURBINE_ZONE.minX, spanY);

  ctx.lineCap = 'round';
  for (let i = 0; i < _turbineWindStreaks.length; i++) {
    const s = _turbineWindStreaks[i];
    const prog = ((time * s.speed + s.phase) % 1.0 + 1.0) % 1.0;
    const sy = botY - prog * spanY;
    const sx = cx + s.offsetX + Math.sin(time * 3.8 + i) * 6;
    const alpha = Math.sin(prog * Math.PI) * 0.42 * power;
    if (alpha <= 0.01) continue;

    ctx.strokeStyle = (i % 3 === 0) ? `rgba(167, 243, 208, ${alpha})` : `rgba(224, 242, 254, ${alpha})`;
    ctx.lineWidth = s.width;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx, sy - s.len);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawDockSteamGeysers(ctx, time, viewLeft, viewRight) {
  ctx.save();
  for (let v = 0; v < ARENA_2_STEAM_VENTS.length; v++) {
    const vent = ARENA_2_STEAM_VENTS[v];
    if (!isDockSteamGeyserActive(vent)) continue;
    if (vent.x + 70 < viewLeft || vent.x - 70 > viewRight) continue;

    // Pionowy rdzen strumienia bialej pary
    for (let k = 0; k < 5; k++) {
      const prog = ((time * 3.4 + k * 0.2 + v * 0.35) % 1.0 + 1.0) % 1.0;
      const py = vent.y - 6 - prog * 155;
      const px = vent.x + Math.sin(time * 9.0 + k * 2.1) * (4 + prog * 8);
      const pr = 8 + prog * 14;
      const pa = Math.sin(prog * Math.PI) * 0.48;
      ctx.fillStyle = `rgba(241, 245, 249, ${pa})`;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fillRect(vent.x - 10, vent.y - 120, 20, 116);
  }

  // Porywy pary z prealokowanej puli
  for (let i = 0; i < _geyserSteamPool.length; i++) {
    const g = _geyserSteamPool[i];
    if (!g.active) continue;
    if (g.x + g.r < viewLeft || g.x - g.r > viewRight) continue;
    const alpha = Math.max(0, (1.0 - g.life / g.maxLife) * 0.56);
    ctx.fillStyle = `rgba(248, 250, 252, ${alpha})`;
    ctx.beginPath();
    ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawAcidDrainVortex(ctx, time, viewLeft, viewRight) {
  const intensity = (typeof ACID_SURGE_SYSTEM !== 'undefined' && typeof ACID_SURGE_SYSTEM.vortexIntensity === 'number')
    ? ACID_SURGE_SYSTEM.vortexIntensity
    : ((typeof ACID_SURGE_SYSTEM !== 'undefined' && ACID_SURGE_SYSTEM.state === 'DRAINING') ? 1.0 : 0.0);
  if (intensity <= 0.03) return;

  const vx = 2000;
  if (vx + 220 < viewLeft || vx - 220 > viewRight) return;
  const surfaceY = getAcidSurfaceY(vx, time);

  ctx.save();
  // Ciemny lej ssacy na tafli kwasu pod center_hub
  ctx.fillStyle = `rgba(2, 18, 10, ${0.88 * intensity})`;
  ctx.beginPath();
  ctx.ellipse(vx, surfaceY + 4, 96 * intensity, 16 * intensity, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = `rgba(1, 8, 4, ${0.95 * intensity})`;
  ctx.beginPath();
  ctx.ellipse(vx, surfaceY + 7, 46 * intensity, 10 * intensity, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wirujace pierscienie odplywowe
  for (let r = 0; r < 3; r++) {
    const prog = ((time * 2.2 + r * 0.33) % 1.0 + 1.0) % 1.0;
    const radiusX = (140 - prog * 110) * intensity;
    const radiusY = (20 - prog * 14) * intensity;
    const alpha = Math.sin(prog * Math.PI) * 0.72 * intensity;
    ctx.strokeStyle = `rgba(134, 239, 172, ${alpha})`;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(vx, surfaceY + 3 + prog * 5, Math.max(4, radiusX), Math.max(2, radiusY), 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Smugi piany zasysane do leja
  ctx.strokeStyle = `rgba(240, 253, 244, ${0.75 * intensity})`;
  ctx.lineWidth = 1.6;
  for (let k = 0; k < 6; k++) {
    const ang = time * 5.2 + k * (Math.PI / 3);
    const x1 = vx + Math.cos(ang) * 118 * intensity;
    const y1 = surfaceY + Math.sin(ang) * 14 * intensity;
    const x2 = vx + Math.cos(ang + 0.55) * 44 * intensity;
    const y2 = surfaceY + 5 + Math.sin(ang + 0.55) * 7 * intensity;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawNearSurfaceAcidSteam(ctx, viewLeft, viewRight) {
  ctx.save();
  for (let i = 0; i < _nearSurfaceSteamPool.length; i++) {
    const s = _nearSurfaceSteamPool[i];
    if (!s.active) continue;
    if (s.x + s.r < viewLeft || s.x - s.r > viewRight) continue;
    ctx.fillStyle = `rgba(167, 243, 208, ${Math.max(0, s.alpha)})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawAcidDeathEffects(ctx, time, camera, viewLeft, viewRight) {
  ctx.save();

  let vL = viewLeft;
  let vR = viewRight;
  if (typeof vL !== 'number' || typeof vR !== 'number') {
    const camZoom = (camera && camera.zoom) ? camera.zoom : 1;
    const camX = (camera && typeof camera.x === 'number') ? camera.x : 0;
    const canvasW = (ctx.canvas && ctx.canvas.width) ? ctx.canvas.width : 1920;
    vL = camX - 100;
    vR = camX + (canvasW / camZoom) + 100;
  }

  // A. Emitery wrzenia na tafli kwasu
  for (let i = 0; i < _acidBoilEmitters.length; i++) {
    const em = _acidBoilEmitters[i];
    if (em.x + 80 < vL || em.x - 80 > vR) continue;
    for (let b = 0; b < em.bubbles.length; b++) {
      const bub = em.bubbles[b];
      if (bub.x < vL || bub.x > vR) continue;
      const surfaceY = getAcidSurfaceY(bub.x, time);
      const progress = bub.life / bub.maxLife;

      if (progress < 0.70) {
        const r = bub.maxR * (progress / 0.70);
        ctx.fillStyle = 'rgba(167, 243, 208, 0.85)';
        ctx.beginPath();
        ctx.arc(bub.x, surfaceY - r * 0.5, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(bub.x - r * 0.3, surfaceY - r * 0.7, r * 0.3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const popProg = (progress - 0.70) / 0.30;
        const ringR = bub.maxR + popProg * 4.0;
        ctx.strokeStyle = `rgba(110, 231, 183, ${Math.max(0, 0.6 * (1 - popProg))})`;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.arc(bub.x, surfaceY, ringR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = `rgba(167, 243, 208, ${Math.max(0, 0.8 * (1 - popProg))})`;
        for (let d = 0; d < bub.droplets.length; d++) {
          const dr = bub.droplets[d];
          const dx = bub.x + dr.vx * popProg * 8.0;
          if (dx < vL || dx > vR) continue;
          const dy = surfaceY + dr.vy * popProg * 10.0 + 0.5 * 18.0 * popProg * popProg;
          ctx.beginPath();
          ctx.arc(dx, dy, dr.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // B. Kropelki gejzeru (Acid Splash)
  for (let i = 0; i < _acidSplashParticles.length; i++) {
    const sp = _acidSplashParticles[i];
    if (sp.x < vL || sp.x > vR) continue;
    ctx.globalAlpha = sp.alpha;
    ctx.fillStyle = sp.color;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1.0;

  // C. Wyrzucone bronie / helmy (Debris)
  for (let i = 0; i < _acidDebrisList.length; i++) {
    const d = _acidDebrisList[i];
    if (d.x + 30 < vL || d.x - 30 > vR) continue;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rot);

    if (d.isHelmet) {
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(0, 0, 7, Math.PI, 0);
      ctx.lineTo(8, 3);
      ctx.lineTo(-8, 3);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#06b6d4';
      ctx.fillRect(-5, 0, 10, 2.5);
    } else {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-10, -2.5, 20, 5);
      ctx.fillStyle = '#475569';
      ctx.fillRect(10, -1.2, 8, 2.4);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-7, 2.5, 4, 6);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-6, -3, 8, 1.2);
    }

    ctx.restore();
  }

  // D. Czastki ulatujacego dymu
  for (let i = 0; i < _acidSmokeParticles.length; i++) {
    const sm = _acidSmokeParticles[i];
    if (sm.x + sm.radius < vL || sm.x - sm.radius > vR) continue;
    ctx.globalAlpha = Math.max(0, (sm.currentAlpha || 0.4) * 0.45);
    ctx.fillStyle = sm.color || '#4ade80';
    ctx.beginPath();
    ctx.arc(sm.x, sm.y, sm.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1.0;

  ctx.restore();
}
