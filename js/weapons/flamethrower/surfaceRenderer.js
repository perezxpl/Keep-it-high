// =============================================================================
// WEAPONS/FLAMETHROWER/SURFACERENDERER.JS - Render ognia powierzchniowego i kropel
// =============================================================================

import { ARENA_PLATFORMS, getPlatformSurfaceY } from '../../obstacles.js';
import { getActiveArena } from '../../arenas/index.js';
import { getRiverbankGroundY } from '../../arenas/arena3/state.js';
import {
  activeSurfaceFires,
  activeFuelGlobs
} from './state.js';

let _charFireGlowCanvas = null;

export function getCharFireGlowSprite() {
  if (_charFireGlowCanvas) return _charFireGlowCanvas;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const gctx = c.getContext('2d');
  if (!gctx) return null;
  const grad = gctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  grad.addColorStop(0.0, 'rgba(255, 250, 220, 0.85)');
  grad.addColorStop(0.28, 'rgba(249, 115, 22, 0.60)');
  grad.addColorStop(0.62, 'rgba(220, 38, 38, 0.22)');
  grad.addColorStop(1.0, 'rgba(127, 29, 29, 0.0)');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, 64, 64);
  _charFireGlowCanvas = c;
  return _charFireGlowCanvas;
}

export function drawFuelGlobs(ctx, camera) {
  if (!ctx || activeFuelGlobs.length === 0) return;
  let minX = -10000, maxX = 10000, minY = -10000, maxY = 10000;
  if (camera && typeof camera.x === 'number' && typeof camera.y === 'number') {
    const zoom = camera.zoom || 1;
    const viewW = camera.viewWidth || (1920 / zoom);
    const viewH = camera.viewHeight || (1080 / zoom);
    const margin = 80;
    minX = camera.x - margin;
    maxX = camera.x + viewW + margin;
    minY = camera.y - margin;
    maxY = camera.y + viewH + margin;
  }
  for (let i = 0; i < activeFuelGlobs.length; i++) {
    const g = activeFuelGlobs[i];
    if (g.dead) continue;
    if (g.x < minX || g.x > maxX || g.y < minY || g.y > maxY) continue;
    g.draw(ctx);
  }
}

function sampleBaseY(wx, clusterFires, isA3) {
  if (isA3 && typeof getRiverbankGroundY === 'function') {
    const rY = getRiverbankGroundY(wx);
    if (Math.abs(rY - clusterFires[0].y) < 45) {
      return rY;
    }
  }
  if (Array.isArray(ARENA_PLATFORMS)) {
    for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
      const plat = ARENA_PLATFORMS[i];
      if (!plat || plat.intact === false || plat.destroyed || plat.solid === false) continue;
      if (plat.isClosedPolygon || (Array.isArray(plat.polygon) && plat.polygon.length >= 3)) {
        const surfY = getPlatformSurfaceY(plat, wx, 1200);
        if (typeof surfY === 'number' && !Number.isNaN(surfY) && Math.abs(surfY - clusterFires[0].y) < 22) {
          return surfY;
        }
        continue;
      }
      if (wx >= plat.x - 6 && wx <= plat.x + (plat.w || 0) + 6) {
        const topY = (plat.isSlope || (Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2))
          ? getPlatformSurfaceY(plat, wx, 1200)
          : plat.y;
        if (typeof topY === 'number' && !Number.isNaN(topY) && Math.abs(topY - clusterFires[0].y) < 22) {
          return topY;
        }
      }
    }
  }
  let sumWeight = 0;
  let sumY = 0;
  for (let k = 0; k < clusterFires.length; k++) {
    const f = clusterFires[k];
    const dist = Math.abs(wx - f.x);
    const w = 1 / (dist * dist + 16);
    sumWeight += w;
    sumY += f.y * w;
  }
  return sumWeight > 0 ? sumY / sumWeight : clusterFires[0].y;
}

function sampleLocalHeat(wx, clusterFires) {
  let heat = 0;
  for (let k = 0; k < clusterFires.length; k++) {
    const f = clusterFires[k];
    const dist = Math.abs(wx - f.x);
    const radius = f.width * 0.85;
    if (dist < radius) {
      const norm = dist / radius;
      const bell = 0.5 * (1 + Math.cos(norm * Math.PI));
      const fadeIn = Math.min(1.0, (f.maxLife - f.life) / 12);
      const fadeOut = Math.min(1.0, f.life / 36);
      const nodeAlpha = fadeIn * fadeOut;
      const nodeIntensity = f.intensity || 0.85;
      heat += bell * bell * nodeIntensity * nodeAlpha;
    }
  }
  return heat;
}

function renderGroundCluster(ctx, cluster) {
  const { fires, avgTimer, maxLifeRatio, clusterSeed } = cluster;
  if (!fires || fires.length === 0 || maxLifeRatio <= 0.01) return;

  const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const isA3 = curArena?.id === 'arena-3';

  let minX = Infinity;
  let maxX = -Infinity;
  for (let i = 0; i < fires.length; i++) {
    const f = fires[i];
    const half = f.width * 0.75;
    if (f.x - half < minX) minX = f.x - half;
    if (f.x + half > maxX) maxX = f.x + half;
  }
  const clusterW = maxX - minX;
  if (clusterW <= 4) return;

  const numSteps = Math.max(8, Math.min(26, Math.ceil(clusterW / 8.5)));
  const stepW = clusterW / numSteps;

  const groundPoints = new Array(numSteps + 1);
  const crestPoints = new Array(numSteps + 1);

  for (let i = 0; i <= numSteps; i++) {
    const wx = minX + i * stepW;
    const baseY = sampleBaseY(wx, fires, isA3);
    const heat = sampleLocalHeat(wx, fires);

    const edgeDist = Math.min(wx - minX, maxX - wx);
    let taper = Math.min(1.0, Math.max(0.0, edgeDist / 18));
    taper = taper * taper * (3 - 2 * taper);

    const w1 = Math.sin(wx * 0.065 + avgTimer * 3.2 + clusterSeed);
    const w2 = Math.sin(wx * 0.14 - avgTimer * 4.1 + clusterSeed * 1.7);
    const w3 = Math.cos(wx * 0.032 + avgTimer * 1.8);
    const w4 = Math.sin(wx * 0.28 - avgTimer * 6.5);
    const noise = (w1 * 0.40 + w2 * 0.30 + w3 * 0.20 + w4 * 0.10);

    const effHeat = Math.min(1.8, heat * taper);
    const flameH = effHeat > 0.02 ? Math.max(3, (22 + effHeat * 22) * (0.82 + 0.36 * noise)) : 0;

    groundPoints[i] = { wx, y: baseY };
    crestPoints[i] = { wx, y: baseY - flameH, h: flameH, effHeat };
  }

  ctx.save();

  // WARSTWA 1: Płonący stop napalmowy na podłożu
  ctx.globalAlpha = Math.min(0.95, maxLifeRatio * 0.95);
  ctx.strokeStyle = '#220303';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  for (let i = 0; i <= numSteps; i++) {
    if (i === 0) ctx.moveTo(groundPoints[i].wx, groundPoints[i].y + 1.2);
    else ctx.lineTo(groundPoints[i].wx, groundPoints[i].y + 1.2);
  }
  ctx.stroke();

  ctx.strokeStyle = '#ea580c';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let i = 0; i <= numSteps; i++) {
    if (i === 0) ctx.moveTo(groundPoints[i].wx, groundPoints[i].y + 0.4);
    else ctx.lineTo(groundPoints[i].wx, groundPoints[i].y + 0.4);
  }
  ctx.stroke();

  // WARSTWA 2: Ciągły płaszcz ognia
  ctx.globalAlpha = Math.min(0.92, maxLifeRatio * 0.90);
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.moveTo(groundPoints[0].wx, groundPoints[0].y);
  for (let i = 0; i <= numSteps; i++) {
    ctx.lineTo(crestPoints[i].wx, crestPoints[i].y);
  }
  for (let i = numSteps; i >= 0; i--) {
    ctx.lineTo(groundPoints[i].wx, groundPoints[i].y);
  }
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = Math.min(0.96, maxLifeRatio * 0.94);
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.moveTo(groundPoints[0].wx, groundPoints[0].y);
  for (let i = 0; i <= numSteps; i++) {
    const midY = groundPoints[i].y - crestPoints[i].h * 0.70;
    ctx.lineTo(crestPoints[i].wx, midY);
  }
  for (let i = numSteps; i >= 0; i--) {
    ctx.lineTo(groundPoints[i].wx, groundPoints[i].y);
  }
  ctx.closePath();
  ctx.fill();

  // 2C. Addytywne rozświetlenie rdzenia ('lighter')
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  ctx.globalAlpha = Math.min(0.85, maxLifeRatio * 0.75);
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.moveTo(groundPoints[0].wx, groundPoints[0].y);
  for (let i = 0; i <= numSteps; i++) {
    const goldY = groundPoints[i].y - crestPoints[i].h * 0.42;
    ctx.lineTo(crestPoints[i].wx, goldY);
  }
  for (let i = numSteps; i >= 0; i--) {
    ctx.lineTo(groundPoints[i].wx, groundPoints[i].y);
  }
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = Math.min(0.70, maxLifeRatio * 0.58);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(groundPoints[0].wx, groundPoints[0].y);
  for (let i = 0; i <= numSteps; i++) {
    const whiteY = groundPoints[i].y - crestPoints[i].h * 0.18;
    ctx.lineTo(crestPoints[i].wx, whiteY);
  }
  for (let i = numSteps; i >= 0; i--) {
    ctx.lineTo(groundPoints[i].wx, groundPoints[i].y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // WARSTWA 3: Strzeliste języki ognia
  const numTongues = Math.max(2, Math.min(6, Math.floor(clusterW / 26)));
  const tongueInterval = clusterW / (numTongues + 1);
  const validTongues = [];

  for (let k = 1; k <= numTongues; k++) {
    const jitter = Math.sin(k * 5.41 + clusterSeed) * 5;
    const tX = minX + k * tongueInterval + jitter;
    const tBaseY = sampleBaseY(tX, fires, isA3);
    const tHeat = sampleLocalHeat(tX, fires);
    if (tHeat <= 0.12) continue;

    const edgeDist = Math.min(tX - minX, maxX - tX);
    let tTaper = Math.min(1.0, Math.max(0.0, edgeDist / 18));
    tTaper = tTaper * tTaper * (3 - 2 * tTaper);

    const tongueH = tTaper * tHeat * (34 + Math.sin(avgTimer * 4.8 + k * 2.3) * 12 + Math.cos(avgTimer * 7.5 + k * 1.5) * 6);
    if (tongueH < 6) continue;

    const sway = Math.sin(avgTimer * 3.9 + k * 1.9) * 6;
    const tongueW = 5 + Math.sin(k * 3.1) * 2;
    validTongues.push({ tX, tBaseY, tongueH, sway, tongueW });
  }

  if (validTongues.length > 0) {
    ctx.globalAlpha = Math.min(0.95, maxLifeRatio * 0.92);
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    for (let k = 0; k < validTongues.length; k++) {
      const { tX, tBaseY, tongueH, sway, tongueW } = validTongues[k];
      ctx.moveTo(tX - tongueW, tBaseY);
      ctx.quadraticCurveTo(tX + sway * 0.5, tBaseY - tongueH * 0.65, tX + sway, tBaseY - tongueH);
      ctx.quadraticCurveTo(tX + sway * 0.5 + tongueW * 0.2, tBaseY - tongueH * 0.45, tX + tongueW, tBaseY);
    }
    ctx.fill();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    for (let k = 0; k < validTongues.length; k++) {
      const { tX, tBaseY, tongueH, sway, tongueW } = validTongues[k];
      ctx.moveTo(tX - tongueW * 0.5, tBaseY);
      ctx.quadraticCurveTo(tX + sway * 0.4, tBaseY - tongueH * 0.50, tX + sway * 0.7, tBaseY - tongueH * 0.72);
      ctx.quadraticCurveTo(tX + sway * 0.4 + tongueW * 0.1, tBaseY - tongueH * 0.35, tX + tongueW * 0.5, tBaseY);
    }
    ctx.fill();
  }

  // WARSTWA 4: Iskry
  const numWisps = Math.min(5, Math.max(2, Math.floor(clusterW / 22)));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(0.90, maxLifeRatio * 0.85);
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  for (let w = 0; w < numWisps; w++) {
    const wSeed = clusterSeed + w * 37.19;
    const wCycle = (avgTimer * 0.08 + w * 0.23) % 1.0;
    const wProgress = wCycle < 0 ? wCycle + 1.0 : wCycle;
    const rndNorm = (Math.sin(wSeed) * 0.5 + 0.5);
    const wX = minX + 10 + rndNorm * (clusterW - 20) + Math.sin(wProgress * 6.28 + w) * 6;
    const wBaseY = sampleBaseY(wX, fires, isA3);
    const wHeat = sampleLocalHeat(wX, fires);
    if (wHeat <= 0.08) continue;

    const wY = wBaseY - 18 - wProgress * (34 + Math.sin(wSeed * 2) * 12);
    ctx.moveTo(wX + 1.3, wY);
    ctx.arc(wX, wY, 1.3, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();

  // WARSTWA 5: Dym
  const numSmoke = Math.min(3, Math.max(1, Math.floor(clusterW / 45)));
  ctx.save();
  ctx.fillStyle = 'rgba(28, 22, 22, 0.20)';
  ctx.globalAlpha = Math.min(0.25, maxLifeRatio * 0.22);
  ctx.beginPath();
  for (let s = 0; s < numSmoke; s++) {
    const sSeed = clusterSeed + s * 49.33;
    const sCycle = (avgTimer * 0.042 + s * 0.31) % 1.0;
    const sProgress = sCycle < 0 ? sCycle + 1.0 : sCycle;
    const sX = minX + 14 + ((Math.cos(sSeed) * 0.5 + 0.5) * (clusterW - 28)) + Math.sin(sProgress * 4.0 + s) * 9;
    const sBaseY = sampleBaseY(sX, fires, isA3);
    const sY = sBaseY - 36 - sProgress * 26;
    const sRad = 4 + sProgress * 8;
    ctx.moveTo(sX + sRad, sY);
    ctx.arc(sX, sY, sRad, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

function traceWallFlameLick(ctx, wallX, anchorY, baseH, reachOutX, tipX, tipY, dir, curlShift) {
  ctx.moveTo(wallX - dir * 1.5, anchorY + baseH * 0.55);
  ctx.bezierCurveTo(
    wallX + reachOutX * 0.95, anchorY + baseH * 0.15,
    tipX + reachOutX * 0.45 + curlShift, (anchorY + tipY) * 0.52,
    tipX, tipY
  );
  ctx.bezierCurveTo(
    wallX + reachOutX * 0.20 + curlShift * 0.5, (anchorY + tipY) * 0.55,
    wallX + dir * 2.0, anchorY - baseH * 0.35,
    wallX - dir * 1.5, anchorY - baseH * 0.65
  );
  ctx.closePath();
}

function renderWallCluster(ctx, cluster) {
  const { fires, surfaceAngle, avgTimer, maxLifeRatio, clusterSeed } = cluster;
  if (!fires || fires.length === 0 || maxLifeRatio <= 0.01) return;

  const refFire = fires[0];
  const nx = (typeof refFire.nx === 'number' && Math.abs(refFire.nx) > 0.1) ? refFire.nx : (surfaceAngle > 0 ? 1 : -1);
  const dir = nx >= 0 ? 1 : -1;
  const wallX = refFire.x;

  let minY = Infinity;
  let maxY = -Infinity;
  let maxIntensity = 0.7;
  for (let i = 0; i < fires.length; i++) {
    const f = fires[i];
    const half = (f.width || 30) * 0.52;
    if (f.y - half < minY) minY = f.y - half;
    if (f.y + half > maxY) maxY = f.y + half;
    if ((f.intensity || 0) > maxIntensity) maxIntensity = f.intensity;
  }
  const clusterH = maxY - minY;
  if (clusterH <= 4) return;

  const heatScale = Math.min(1.45, 0.78 + maxIntensity * 0.42);
  const midY = (minY + maxY) * 0.5;

  ctx.save();

  const numSmoke = Math.max(1, Math.min(3, Math.ceil(clusterH / 38)));
  ctx.fillStyle = '#18181b';
  ctx.globalAlpha = Math.min(0.20, maxLifeRatio * 0.18);
  ctx.beginPath();
  for (let s = 0; s < numSmoke; s++) {
    const cycle = (avgTimer * 0.045 + s * (1 / numSmoke) + clusterSeed * 0.17) % 1.0;
    const prog = cycle < 0 ? cycle + 1.0 : cycle;
    const sx = wallX + dir * (6 + prog * 14) + Math.sin(prog * 5.0 + s * 2.1 + clusterSeed) * 4;
    const sy = minY - 6 - prog * 34;
    const sr = 3.5 + prog * 6.5;
    ctx.moveTo(sx + sr, sy);
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
  }
  ctx.fill();

  const streakSteps = Math.max(5, Math.min(12, Math.ceil(clusterH / 10)));
  ctx.globalAlpha = Math.min(0.92, maxLifeRatio * 0.90);
  ctx.fillStyle = '#220303';
  ctx.beginPath();
  ctx.moveTo(wallX - dir * 1.2, minY);
  for (let i = 0; i <= streakSteps; i++) {
    const u = i / streakSteps;
    const wy = minY + u * clusterH;
    const bulb = Math.sin(u * Math.PI) * 1.8 + (u > 0.78 ? (1.0 - (u - 0.78) / 0.22) * 2.2 : 0);
    const wobble = Math.sin(wy * 0.16 - avgTimer * 1.4 + clusterSeed) * 0.8;
    ctx.lineTo(wallX + dir * Math.max(1.2, 1.5 + bulb + wobble), wy);
  }
  ctx.lineTo(wallX - dir * 1.2, maxY + 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ea580c';
  ctx.beginPath();
  ctx.moveTo(wallX - dir * 0.5, minY + 3);
  for (let i = 0; i <= streakSteps; i++) {
    const u = i / streakSteps;
    const wy = minY + 3 + u * Math.max(2, clusterH - 5);
    const bulb = Math.sin(u * Math.PI) * 1.2;
    ctx.lineTo(wallX + dir * Math.max(0.8, 1.0 + bulb), wy);
  }
  ctx.lineTo(wallX - dir * 0.5, maxY);
  ctx.closePath();
  ctx.fill();

  const numTongues = Math.max(3, Math.min(7, Math.ceil(clusterH / 16) + 1));
  const tongues = new Array(numTongues);
  for (let k = 0; k < numTongues; k++) {
    const u = numTongues === 1 ? 0.5 : (k / (numTongues - 1));
    const anchorY = minY + 6 + u * Math.max(6, clusterH - 10);
    const phase = avgTimer * (0.95 + (k % 3) * 0.18) + k * 2.31 + clusterSeed;
    const flickerA = Math.sin(phase);
    const flickerB = Math.cos(phase * 1.57);
    const upRise = (22 + Math.sin(u * Math.PI) * 14 + flickerA * 8) * heatScale;
    const reachOut = dir * ((9 + Math.sin(u * Math.PI) * 5 + flickerB * 3.0) * heatScale);
    const tipX = wallX + reachOut * (0.45 + Math.abs(flickerA) * 0.35) + dir * 2;
    const tipY = anchorY - upRise;
    const baseH = (11 + Math.sin(u * Math.PI) * 4) * heatScale;
    const curlShift = dir * Math.sin(phase * 1.3) * 3.2;
    tongues[k] = { anchorY, baseH, reachOut, tipX, tipY, curlShift };
  }

  ctx.fillStyle = '#dc2626';
  ctx.globalAlpha = Math.min(0.86, maxLifeRatio * 0.82);
  ctx.beginPath();
  for (let k = 0; k < tongues.length; k++) {
    const t = tongues[k];
    traceWallFlameLick(ctx, wallX, t.anchorY, t.baseH, t.reachOut, t.tipX, t.tipY, dir, t.curlShift);
  }
  ctx.fill();

  ctx.fillStyle = '#f97316';
  ctx.globalAlpha = Math.min(0.92, maxLifeRatio * 0.90);
  ctx.beginPath();
  for (let k = 0; k < tongues.length; k++) {
    const t = tongues[k];
    const midTipX = wallX + (t.tipX - wallX) * 0.78;
    const midTipY = t.anchorY + (t.tipY - t.anchorY) * 0.78;
    traceWallFlameLick(ctx, wallX, t.anchorY, t.baseH * 0.72, t.reachOut * 0.74, midTipX, midTipY, dir, t.curlShift * 0.8);
  }
  ctx.fill();

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  const glowSprite = getCharFireGlowSprite();
  if (glowSprite) {
    const glowW = 36 + heatScale * 14;
    const glowH = clusterH + 46;
    ctx.globalAlpha = Math.min(0.45, maxLifeRatio * 0.42);
    ctx.drawImage(glowSprite, wallX + dir * 7 - glowW * 0.5, midY - glowH * 0.5 - 8, glowW, glowH);
  }

  ctx.fillStyle = '#fde047';
  ctx.globalAlpha = Math.min(0.85, maxLifeRatio * 0.78);
  ctx.beginPath();
  for (let k = 0; k < tongues.length; k++) {
    const t = tongues[k];
    const coreTipX = wallX + (t.tipX - wallX) * 0.52;
    const coreTipY = t.anchorY + (t.tipY - t.anchorY) * 0.54;
    traceWallFlameLick(ctx, wallX, t.anchorY, t.baseH * 0.44, t.reachOut * 0.46, coreTipX, coreTipY, dir, t.curlShift * 0.5);
  }
  ctx.fill();

  ctx.fillStyle = '#fef08a';
  ctx.globalAlpha = Math.min(0.90, maxLifeRatio * 0.82);
  ctx.beginPath();
  const numEmbers = Math.min(6, Math.max(2, Math.floor(clusterH / 16) + 1));
  for (let e = 0; e < numEmbers; e++) {
    const eProgress = (avgTimer * 0.08 + e * (1 / numEmbers) + clusterSeed * 0.11) % 1.0;
    const prog = eProgress < 0 ? eProgress + 1.0 : eProgress;
    const ey = maxY - prog * (clusterH + 34);
    const ex = wallX + dir * (3 + prog * 9 + Math.sin(prog * 7.2 + e * 2.1 + clusterSeed) * 4.5);
    const er = 1.3 * (1.0 - prog * 0.4);
    ctx.moveTo(ex + er, ey);
    ctx.arc(ex, ey, er, 0, Math.PI * 2);
  }
  ctx.fill();

  ctx.restore();
  ctx.restore();
}

export function renderFireCluster(ctx, cluster) {
  const isWall = Math.abs(cluster.nx ?? Math.sin(cluster.surfaceAngle)) > 0.55;
  if (isWall) {
    renderWallCluster(ctx, cluster);
  } else {
    renderGroundCluster(ctx, cluster);
  }
}

/**
 * Renderowanie rozlanego ognia na powierzchniach z 2D Cullingiem i łączeniem w spójne klastry
 */
export function drawSurfaceFires(ctx, camera) {
  if (!ctx) return;

  drawFuelGlobs(ctx, camera);

  if (activeSurfaceFires.length === 0) return;

  let minX = -10000, maxX = 10000, minY = -10000, maxY = 10000;
  if (camera && typeof camera.x === 'number' && typeof camera.y === 'number') {
    const zoom = camera.zoom || 1;
    const viewW = camera.viewWidth || (1920 / zoom);
    const viewH = camera.viewHeight || (1080 / zoom);
    const margin = 100;
    minX = camera.x - margin;
    maxX = camera.x + viewW + margin;
    minY = camera.y - margin;
    maxY = camera.y + viewH + margin;
  }

  const visibleFires = [];
  for (let i = 0; i < activeSurfaceFires.length; i++) {
    const f = activeSurfaceFires[i];
    if (f.dead) continue;
    if (f.x + f.width < minX || f.x - f.width > maxX || f.y + f.width < minY || f.y - 75 > maxY) {
      continue;
    }
    visibleFires.push(f);
  }

  if (visibleFires.length === 0) return;

  const visited = new Uint8Array(visibleFires.length);
  const clusters = [];

  for (let i = 0; i < visibleFires.length; i++) {
    if (visited[i]) continue;
    visited[i] = 1;

    const clusterFires = [visibleFires[i]];
    const queue = [visibleFires[i]];

    while (queue.length > 0) {
      const cur = queue.pop();
      for (let j = 0; j < visibleFires.length; j++) {
        if (visited[j]) continue;
        const other = visibleFires[j];

        let angDiff = Math.abs(cur.surfaceAngle - other.surfaceAngle);
        while (angDiff > Math.PI) angDiff -= Math.PI * 2;
        angDiff = Math.abs(angDiff);
        if (angDiff > 0.40) continue;

        const dx = other.x - cur.x;
        const dy = other.y - cur.y;
        const dist = Math.hypot(dx, dy);
        const maxConnectDist = Math.max(42, (cur.width + other.width) * 0.78);

        if (dist <= maxConnectDist) {
          visited[j] = 1;
          clusterFires.push(other);
          queue.push(other);
        }
      }
    }

    const refFire = clusterFires[0];
    const surfaceAngle = refFire.surfaceAngle;
    const tangX = Math.cos(surfaceAngle);
    const tangY = Math.sin(surfaceAngle);

    let minT = Infinity;
    let maxT = -Infinity;
    let sumTimer = 0;
    let maxLifeRatio = 0;

    for (let k = 0; k < clusterFires.length; k++) {
      const f = clusterFires[k];
      const relX = f.x - refFire.x;
      const relY = f.y - refFire.y;
      const t = relX * tangX + relY * tangY;
      const halfW = f.width * 0.65;
      if (t - halfW < minT) minT = t - halfW;
      if (t + halfW > maxT) maxT = t + halfW;
      sumTimer += f.animTimer;

      const fadeIn = Math.min(1.0, (f.maxLife - f.life) / 12);
      const fadeOut = Math.min(1.0, f.life / 36);
      const ratio = fadeIn * fadeOut;
      if (ratio > maxLifeRatio) maxLifeRatio = ratio;
    }

    const totalW = maxT - minT;
    const midT = (minT + maxT) * 0.5;
    const cx = refFire.x + tangX * midT;
    const cy = refFire.y + tangY * midT;
    const avgTimer = sumTimer / clusterFires.length;
    const clusterSeed = Math.abs(refFire.x * 12.9898 + refFire.y * 78.233) % 1000;

    clusters.push({
      fires: clusterFires,
      surfaceAngle,
      nx: refFire.nx || 0,
      cx,
      cy,
      minT,
      maxT,
      totalW,
      avgTimer,
      maxLifeRatio,
      clusterSeed
    });
  }

  for (let c = 0; c < clusters.length; c++) {
    renderFireCluster(ctx, clusters[c]);
  }
}
