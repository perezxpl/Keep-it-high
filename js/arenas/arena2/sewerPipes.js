// =========================================================================
// ARENAS/ARENA2/SEWERPIPES.JS - WYLOTY ZRZUTU KWASU I SPENIONE KASKADY
// Wylacznie fizyczne miejsca: sciany oporowe (X=0 / X=4000) oraz przelewy pod estakadami
// ZERO wiszacych w prozni rur, ZERO neonowych laserow, stonowana szmaragdowa piana
// ZERO ctx.clip(), ZERO gradients, ZERO shadowBlur, ZERO gCO!='source-over', ZERO alokacji GC
// =========================================================================

import { getAcidSurfaceY, ACID_SURGE_SYSTEM } from './state.js';
import { ARENA_2_SLUICE_BAYS } from './layout.js';

/**
 * 6 fizycznie zakotwiczonych wylotow zrzutu (sciany oporowe X=0/4000 oraz spod estakad)
 */
export const ARENA_2_SEWER_PIPES = [
  // 1. Lewa sciana oporowa ponizej Dolnego Toru Zachodniego
  {
    id: 'sewer_wall_left_lower',
    mountSide: 'left',
    wallX: 0,
    x: 56,
    width: 38,
    topY: 1844,
    nozzleY: 1902,
    cycleDuration: 16.0,
    pourDuration: 5.0,
    phase: 0.0,
    streamWidth: 16,
    label: 'DRN-W1'
  },
  // 2. Przelew bezposrednio pod spodem Dolnego Toru Zachodniego (Y=1832)
  {
    id: 'sewer_deck_low_west',
    mountSide: 'deck',
    x: 520,
    width: 42,
    topY: 1832,
    nozzleY: 1882,
    cycleDuration: 17.5,
    pourDuration: 5.2,
    phase: 5.5,
    streamWidth: 18,
    label: 'OVF-W2'
  },
  // 3. Przelew pod spodem Glownej Estakady (strona zachodnia, Y=1472)
  {
    id: 'sewer_deck_center_west',
    mountSide: 'deck',
    x: 1730,
    width: 46,
    topY: 1472,
    nozzleY: 1522,
    cycleDuration: 16.8,
    pourDuration: 5.4,
    phase: 3.0,
    streamWidth: 20,
    label: 'COL-C1'
  },
  // 4. Przelew pod spodem Glownej Estakady (strona wschodnia, Y=1472)
  {
    id: 'sewer_deck_center_east',
    mountSide: 'deck',
    x: 2350,
    width: 46,
    topY: 1472,
    nozzleY: 1522,
    cycleDuration: 16.8,
    pourDuration: 5.4,
    phase: 10.5,
    streamWidth: 20,
    label: 'COL-C2'
  },
  // 5. Przelew bezposrednio pod spodem Dolnego Toru Wschodniego (Y=1832)
  {
    id: 'sewer_deck_low_east',
    mountSide: 'deck',
    x: 3520,
    width: 42,
    topY: 1832,
    nozzleY: 1882,
    cycleDuration: 17.5,
    pourDuration: 5.0,
    phase: 8.0,
    streamWidth: 18,
    label: 'OVF-E2'
  },
  // 6. Prawa sciana oporowa ponizej Dolnego Toru Wschodniego
  {
    id: 'sewer_wall_right_lower',
    mountSide: 'right',
    wallX: 4000,
    x: 3944,
    width: 38,
    topY: 1844,
    nozzleY: 1902,
    cycleDuration: 16.0,
    pourDuration: 4.8,
    phase: 13.0,
    streamWidth: 16,
    label: 'DRN-E1'
  }
];

export function drawSewerPipes(ctx, time, camera) {
  if (!ctx || (typeof ACID_SURGE_SYSTEM !== 'undefined' && ACID_SURGE_SYSTEM.disabled)) return;
  ctx.save();

  const camZoom = (camera && camera.zoom) ? camera.zoom : 1;
  const camX = (camera && typeof camera.x === 'number') ? camera.x : 0;
  const canvasW = (ctx.canvas && ctx.canvas.width) ? ctx.canvas.width : 1920;
  const viewLeft = camX - 160;
  const viewRight = camX + (canvasW / camZoom) + 160;

  for (let i = 0; i < ARENA_2_SEWER_PIPES.length; i++) {
    const pipe = ARENA_2_SEWER_PIPES[i];
    if (pipe.x + pipe.width * 0.5 + 120 < viewLeft || pipe.x - pipe.width * 0.5 - 120 > viewRight) {
      continue;
    }
    drawSingleSewerPipe(ctx, pipe, time);
  }

  ctx.restore();
}

function drawSingleSewerPipe(ctx, pipe, time) {
  const px = pipe.x;
  const pw = pipe.width;
  const halfW = pw * 0.5;
  const nozzleY = pipe.nozzleY;
  const topY = pipe.topY || (nozzleY - 52);
  const pipeH = Math.max(36, nozzleY - topY);
  const side = pipe.mountSide || 'deck';

  if (side === 'left' || side === 'right') {
    const wallX = (side === 'left') ? (pipe.wallX ?? 0) : (pipe.wallX ?? 4000);
    const armY = topY + 4;
    const armH = Math.round(pw * 0.78);
    const startX = (side === 'left') ? wallX : (px - halfW);
    const armW = (side === 'left') ? Math.max(20, px + halfW - wallX) : Math.max(20, wallX - (px - halfW));

    ctx.fillStyle = '#242f2b';
    const plateX = (side === 'left') ? wallX : (wallX - 12);
    ctx.fillRect(plateX, armY - 10, 12, armH + 20);

    ctx.fillStyle = '#1b2320';
    ctx.fillRect(startX, armY, armW, armH);
    ctx.fillStyle = '#293530';
    ctx.fillRect(startX, armY + 3, armW, Math.max(5, Math.round(armH * 0.25)));
    ctx.strokeStyle = '#33403b';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(startX, armY, armW, armH);
  } else {
    // Przelew wbudowany bezposrednio pod spodem stalowej estakady
    ctx.fillStyle = '#242f2b';
    ctx.fillRect(px - halfW - 10, topY - 2, pw + 20, 12);
    ctx.fillStyle = '#372c24';
    ctx.fillRect(px - halfW - 6, topY + 2, pw + 12, 5);
  }

  // Krotka komora przelewowa
  ctx.fillStyle = '#1b2320';
  ctx.fillRect(px - halfW, topY, pw, pipeH);
  ctx.fillStyle = '#27322e';
  ctx.fillRect(px - halfW * 0.45, topY, Math.max(7, pw * 0.28), pipeH);
  ctx.strokeStyle = '#313d38';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(px - halfW, topY, pw, pipeH);

  // Kolnierz i zacieki korozji
  const flangeY = topY + Math.round(pipeH * 0.42);
  ctx.fillStyle = '#293530';
  ctx.fillRect(px - halfW - 3, flangeY, pw + 6, 9);
  ctx.fillStyle = 'rgba(78, 168, 116, 0.16)';
  ctx.fillRect(px - 5, nozzleY - 24, 10, 24);

  // Kielich wylotowy
  const bellH = 16;
  const bellExtra = 12;
  const bellX = px - halfW - bellExtra * 0.5;
  const bellW = pw + bellExtra;

  ctx.fillStyle = '#242f2b';
  ctx.beginPath();
  ctx.moveTo(px - halfW, nozzleY - bellH);
  ctx.lineTo(px + halfW, nozzleY - bellH);
  ctx.lineTo(bellX + bellW, nozzleY);
  ctx.lineTo(bellX, nozzleY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#3b4843';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = '#08130f';
  ctx.beginPath();
  ctx.ellipse(px, nozzleY, bellW * 0.44, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '900 8px monospace';
  ctx.fillStyle = '#788882';
  ctx.textAlign = 'center';
  ctx.fillText(pipe.label, px, nozzleY - 6);

  // Obsluga cyklu zrzutu
  const st = (typeof ACID_SURGE_SYSTEM !== 'undefined') ? ACID_SURGE_SYSTEM.state : 'CALM';
  const surgeActive = (st === 'WARNING' || st === 'RISING' || st === 'FLOODED');
  const surgeInt = (typeof ACID_SURGE_SYSTEM !== 'undefined' && typeof ACID_SURGE_SYSTEM.sluiceStreamIntensity === 'number')
    ? ACID_SURGE_SYSTEM.sluiceStreamIntensity
    : (st === 'WARNING' ? 0.72 : (surgeActive ? 1.0 : 0.0));

  const cycleTime = ((time + pipe.phase) % pipe.cycleDuration + pipe.cycleDuration) % pipe.cycleDuration;
  const surfaceY = getAcidSurfaceY(px, time);
  let cycleInt = 0;
  if (st !== 'DRAINING' && cycleTime < pipe.pourDuration) {
    const pourProgress = cycleTime / pipe.pourDuration;
    const rawSin = Math.sin(pourProgress * Math.PI);
    cycleInt = rawSin * rawSin * (3.0 - 2.0 * rawSin);
  }
  const intensity = surgeActive ? Math.max(cycleInt, surgeInt) : cycleInt;

  if (intensity > 0.02) {
    const widthScale = surgeActive ? (0.85 + 0.32 * intensity) : intensity;
    drawToxicCascadeStream(ctx, px, nozzleY, surfaceY, pipe.streamWidth * widthScale, time, intensity);
  } else {
    drawToxicNozzleDrips(ctx, px, nozzleY, surfaceY, time, pipe.phase);
  }
}

/**
 * Wielowarstwowa, lekko falujaca i spieniona kaskada w stonowanym szmaragdzie (bez neonowego lasera)
 */
export function drawToxicCascadeStream(ctx, x, startY, endY, streamWidth, time, intensity) {
  if (intensity <= 0.01) return;

  if (endY <= startY + 8) {
    drawSubmergedNozzleBoil(ctx, x, endY, time, intensity);
    return;
  }

  const sW = Math.max(3.5, streamWidth);
  const halfSW = sW * 0.5;
  const height = endY - startY;
  if (height <= 4) return;

  const step = 24;
  const numSteps = Math.ceil(height / step);

  ctx.save();

  // 1. Zewnetrzny korpus kaskady w glebokim szmaragdzie (#144635)
  ctx.fillStyle = `rgba(20, 70, 53, ${0.84 * intensity})`;
  ctx.beginPath();
  ctx.moveTo(x - halfSW * 1.25, startY);
  for (let i = 0; i <= numSteps; i++) {
    const cy = Math.min(endY, startY + i * step);
    const prog = (cy - startY) / height;
    const swell = 1.0 - 0.16 * Math.sin(prog * Math.PI * 0.85) + 0.08 * Math.sin(time * 7.0 - cy * 0.04);
    const wave = Math.sin(time * 8.2 - cy * 0.024) * (2.4 * intensity) +
                 Math.sin(time * 13.5 - cy * 0.045) * (1.2 * intensity);
    ctx.lineTo(x - (halfSW * swell) + wave, cy);
  }
  ctx.lineTo(x + halfSW * 1.22, endY);
  for (let i = numSteps; i >= 0; i--) {
    const cy = Math.min(endY, startY + i * step);
    const prog = (cy - startY) / height;
    const swell = 1.0 - 0.16 * Math.sin(prog * Math.PI * 0.85) + 0.08 * Math.cos(time * 6.8 - cy * 0.04);
    const wave = Math.sin(time * 8.2 - cy * 0.024) * (2.4 * intensity) +
                 Math.sin(time * 13.5 - cy * 0.045) * (1.2 * intensity);
    ctx.lineTo(x + (halfSW * swell) + wave, cy);
  }
  ctx.closePath();
  ctx.fill();

  // 2. Srodkowy nurt spienionej cieczy (#256b4d / #3c8c65)
  const midW = halfSW * 0.56;
  ctx.fillStyle = `rgba(60, 140, 101, ${0.72 * intensity})`;
  ctx.beginPath();
  ctx.moveTo(x - midW, startY);
  for (let i = 0; i <= numSteps; i++) {
    const cy = Math.min(endY, startY + i * step);
    const wave = Math.sin(time * 9.0 - cy * 0.026 + 0.45) * (2.1 * intensity);
    ctx.lineTo(x - midW + wave, cy);
  }
  ctx.lineTo(x + midW, endY);
  for (let i = numSteps; i >= 0; i--) {
    const cy = Math.min(endY, startY + i * step);
    const wave = Math.sin(time * 9.0 - cy * 0.026 + 0.45) * (2.1 * intensity);
    ctx.lineTo(x + midW + wave, cy);
  }
  ctx.closePath();
  ctx.fill();

  // 3. Spienione smugi i bable kaskady opadajace z nurtem (zamiast sztywnego lasera)
  const foamCount = Math.max(4, Math.min(10, Math.floor(height / 48)));
  ctx.fillStyle = `rgba(143, 217, 168, ${0.44 * intensity})`;
  for (let f = 0; f < foamCount; f++) {
    const fProg = ((time * 1.85 + f / foamCount) % 1.0 + 1.0) % 1.0;
    const fy = startY + fProg * height;
    const fWave = Math.sin(time * 8.5 - fy * 0.024 + f) * (halfSW * 0.38);
    const frX = Math.max(1.5, halfSW * (0.28 + (f % 3) * 0.12));
    const frY = 7 + (f % 3) * 4;
    ctx.beginPath();
    ctx.ellipse(x + fWave, fy, frX, frY, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function drawSewerImpacts(ctx, time, camera) {
  if (!ctx || (typeof ACID_SURGE_SYSTEM !== 'undefined' && ACID_SURGE_SYSTEM.disabled)) return;

  const camZoom = (camera && camera.zoom) ? camera.zoom : 1;
  const camX = (camera && typeof camera.x === 'number') ? camera.x : 0;
  const canvasW = (ctx.canvas && ctx.canvas.width) ? ctx.canvas.width : 1920;
  const viewLeft = camX - 100;
  const viewRight = camX + (canvasW / camZoom) + 100;

  const st = (typeof ACID_SURGE_SYSTEM !== 'undefined') ? ACID_SURGE_SYSTEM.state : 'CALM';
  const surgeActive = (st === 'WARNING' || st === 'RISING' || st === 'FLOODED');
  const surgeInt = (typeof ACID_SURGE_SYSTEM !== 'undefined' && typeof ACID_SURGE_SYSTEM.sluiceStreamIntensity === 'number')
    ? ACID_SURGE_SYSTEM.sluiceStreamIntensity
    : (st === 'WARNING' ? 0.72 : (surgeActive ? 1.0 : 0.0));

  for (let i = 0; i < ARENA_2_SEWER_PIPES.length; i++) {
    const pipe = ARENA_2_SEWER_PIPES[i];
    if (pipe.x + 80 < viewLeft || pipe.x - 80 > viewRight) continue;

    const cycleTime = ((time + pipe.phase) % pipe.cycleDuration + pipe.cycleDuration) % pipe.cycleDuration;
    let cycleInt = 0;
    if (st !== 'DRAINING' && cycleTime < pipe.pourDuration) {
      const pourProgress = cycleTime / pipe.pourDuration;
      const rawSin = Math.sin(pourProgress * Math.PI);
      cycleInt = rawSin * rawSin * (3.0 - 2.0 * rawSin);
    }
    const intensity = surgeActive ? Math.max(cycleInt, surgeInt) : cycleInt;

    if (intensity > 0.02) {
      const surfaceY = getAcidSurfaceY(pipe.x, time);
      const widthScale = surgeActive ? (0.85 + 0.32 * intensity) : intensity;
      if (surfaceY > pipe.nozzleY + 8) {
        drawAcidImpactZone(ctx, pipe.x, surfaceY, pipe.streamWidth * widthScale, time, intensity);
      } else {
        drawSubmergedNozzleBoil(ctx, pipe.x, surfaceY, time, intensity);
      }
    }
  }

  if (surgeInt > 0.04) {
    for (let i = 0; i < ARENA_2_SLUICE_BAYS.length; i++) {
      const bay = ARENA_2_SLUICE_BAYS[i];
      if (bay.streamX + 100 < viewLeft || bay.streamX - 100 > viewRight) continue;
      const surfaceY = getAcidSurfaceY(bay.streamX, time);
      if (surfaceY > bay.chuteY + 8) {
        drawAcidImpactZone(ctx, bay.streamX, surfaceY, bay.streamWidth * surgeInt, time, surgeInt);
      } else {
        drawSubmergedNozzleBoil(ctx, bay.streamX, surfaceY, time, surgeInt);
      }
    }
  }
}

function drawAcidImpactZone(ctx, x, surfaceY, streamWidth, time, intensity) {
  ctx.save();
  const impactR = Math.max(14, streamWidth * 1.9);

  ctx.fillStyle = `rgba(37, 107, 77, ${0.32 * intensity})`;
  ctx.beginPath();
  ctx.ellipse(x, surfaceY, impactR * 1.4, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = `rgba(78, 168, 116, ${0.42 * intensity})`;
  ctx.beginPath();
  ctx.ellipse(x, surfaceY, impactR * 0.85, 4.0, 0, 0, Math.PI * 2);
  ctx.fill();

  for (let r = 0; r < 2; r++) {
    const ringProgress = (time * 2.6 + r * 0.5) % 1.0;
    const ringR = 6 + ringProgress * (impactR * 1.1);
    const ringA = (1.0 - ringProgress) * 0.55 * intensity;
    ctx.strokeStyle = `rgba(143, 217, 168, ${ringA})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(x, surfaceY, ringR * 1.35, 3.8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = `rgba(190, 235, 206, ${0.72 * intensity})`;
  ctx.beginPath();
  ctx.ellipse(x, surfaceY - 0.5, streamWidth * 1.25, 3.0, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#6cc490';
  for (let d = 0; d < 4; d++) {
    const dProg = ((time * 3.8 + d * 0.25) % 1.0);
    const sign = (d % 2 === 0 ? -1 : 1);
    const dDist = 5 + dProg * 20;
    const dropX = x + sign * dDist * (0.8 + d * 0.1);
    const dropY = surfaceY - Math.sin(dProg * Math.PI) * 12;
    const dropR = (1.0 - dProg) * 1.8 * intensity;
    if (dropR > 0.4) {
      ctx.beginPath();
      ctx.arc(dropX, dropY, dropR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (let b = 0; b < 4; b++) {
    const bProg = ((time * 1.6 + b * 0.25) % 1.0);
    const bx = x + Math.sin(b * 2.3 + time * 2) * (streamWidth * 1.05);
    const by = surfaceY + Math.cos(b * 1.9) * 1.5;
    const br = 1.2 + bProg * 2.0;
    const bAlpha = (1.0 - bProg * 0.4) * 0.70 * intensity;
    ctx.fillStyle = `rgba(143, 217, 168, ${bAlpha})`;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawToxicNozzleDrips(ctx, x, startY, surfaceY, time, phase) {
  if (surfaceY <= startY + 4) return;
  const dripCycle = ((time * 1.35 + phase) % 1.0);
  const dropY = startY + (dripCycle * dripCycle) * Math.min(260, surfaceY - startY);

  ctx.save();
  if (dropY < surfaceY) {
    ctx.fillStyle = '#6cc490';
    ctx.beginPath();
    ctx.arc(x, dropY, 1.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(78, 168, 116, 0.35)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x, dropY);
    ctx.lineTo(x, dropY - 6 * dripCycle);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(78, 168, 116, 0.72)';
  ctx.beginPath();
  ctx.arc(x, startY + 1.2, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSubmergedNozzleBoil(ctx, x, surfaceY, time, intensity) {
  ctx.save();
  for (let b = 0; b < 5; b++) {
    const bProg = ((time * 2.4 + b * 0.2) % 1.0);
    const bx = x + Math.sin(time * 3 + b) * 12;
    const by = surfaceY - (1.0 - bProg) * 7;
    const br = 1.5 + bProg * 3.0;
    ctx.fillStyle = `rgba(116, 196, 150, ${(1.0 - bProg) * 0.60 * intensity})`;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
