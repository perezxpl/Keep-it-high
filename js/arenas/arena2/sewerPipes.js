// =========================================================================
// ARENAS/ARENA2/SEWERPIPES.JS - KOLEKTORY SCIEKOWE I WYCIEKI W TLE
// Boczne/ukosne kolektory scienne (X ~ 40..120, X ~ 3880..3960) i nisze pod rampami
// Zero plaskich czarnych rur wiszacych z sufitu przez srodek malowanych bastionow
// ZERO ctx.clip(), ZERO gradients, ZERO shadowBlur, ZERO gCO!='source-over', ZERO alokacji GC
// =========================================================================

import { getAcidSurfaceY, ACID_SURGE_SYSTEM } from './state.js';
import { ARENA_2_SLUICE_BAYS } from './layout.js';

/**
 * Konfiguracja 6 kolektorow sciekowych w scianach bocznych oraz niszach pod rampami
 */
export const ARENA_2_SEWER_PIPES = [
  // 1. Lewa sciana hali (ponizej Strefy Kadzi, na lewo od Dolnego Doku Wlotowego)
  {
    id: 'sewer_wall_left_upper',
    mountSide: 'left',
    wallX: 0,
    x: 102,
    width: 44,
    topY: 1340,
    nozzleY: 1420,
    cycleDuration: 16.0,
    pourDuration: 5.0,
    phase: 0.0,
    streamWidth: 18,
    label: 'SEW-W1'
  },
  {
    id: 'sewer_wall_left_lower',
    mountSide: 'left',
    wallX: 0,
    x: 56,
    width: 38,
    topY: 1550,
    nozzleY: 1620,
    cycleDuration: 17.5,
    pourDuration: 5.2,
    phase: 6.0,
    streamWidth: 16,
    label: 'DRN-W2'
  },

  // 2. Wolne nisze pod rampami kaskadowymi (poza obrysem malowanych sprite'ow)
  {
    id: 'sewer_niche_west',
    mountSide: 'niche',
    x: 1180,
    width: 48,
    topY: 1450,
    nozzleY: 1555,
    cycleDuration: 16.8,
    pourDuration: 5.4,
    phase: 3.5,
    streamWidth: 20,
    label: 'COL-N1'
  },
  {
    id: 'sewer_niche_east',
    mountSide: 'niche',
    x: 2660,
    width: 48,
    topY: 1680,
    nozzleY: 1775,
    cycleDuration: 16.8,
    pourDuration: 5.4,
    phase: 10.5,
    streamWidth: 20,
    label: 'COL-N2'
  },

  // 3. Prawa sciana hali (ponizej Kotlowni z Suwnica, na prawo od Dolnego Doku Pomp)
  {
    id: 'sewer_wall_right_upper',
    mountSide: 'right',
    wallX: 4000,
    x: 3898,
    width: 44,
    topY: 1310,
    nozzleY: 1390,
    cycleDuration: 16.0,
    pourDuration: 5.0,
    phase: 8.0,
    streamWidth: 18,
    label: 'SEW-E1'
  },
  {
    id: 'sewer_wall_right_lower',
    mountSide: 'right',
    wallX: 4000,
    x: 3944,
    width: 38,
    topY: 1530,
    nozzleY: 1600,
    cycleDuration: 18.0,
    pourDuration: 4.8,
    phase: 13.0,
    streamWidth: 16,
    label: 'DRN-E2'
  }
];

/**
 * Główna funkcja renderująca kolektory ściekowe i wycieki w warstwie tła
 * Zawiera viewport culling na podstawie kamery
 */
export function drawSewerPipes(ctx, time, camera) {
  if (!ctx) return;
  ctx.save();

  // Viewport culling w układzie współrzędnych świata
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

/**
 * Rysuje pojedynczy boczny/ukosny kolektor scienny lub niszowy wraz z wyciekiem
 */
function drawSingleSewerPipe(ctx, pipe, time) {
  const px = pipe.x;
  const pw = pipe.width;
  const halfW = pw * 0.5;
  const nozzleY = pipe.nozzleY;
  const topY = pipe.topY || (nozzleY - 80);
  const pipeH = Math.max(48, nozzleY - topY);
  const side = pipe.mountSide || 'niche';

  // 1. KOLANKO / RAMIE SCIENNE LUB WSPORNIK NISZY (dopasowane do palety WebP, bez czystej czerni)
  if (side === 'left' || side === 'right') {
    const wallX = (side === 'left') ? (pipe.wallX ?? 0) : (pipe.wallX ?? 4000);
    const armY = topY + 6;
    const armH = Math.round(pw * 0.86);
    const startX = (side === 'left') ? wallX : (px - halfW);
    const armW = (side === 'left') ? Math.max(24, px + halfW - wallX) : Math.max(24, wallX - (px - halfW));

    // Plyta kotwiczaca przy scianie hali
    ctx.fillStyle = '#293540';
    const plateX = (side === 'left') ? wallX : (wallX - 14);
    ctx.fillRect(plateX, armY - 12, 14, armH + 24);
    ctx.fillStyle = '#3b2b22';
    ctx.fillRect(plateX + 3, armY - 8, 8, armH + 16);

    // Poziome ramie kolektora ze sciany do kolanka zrzutowego
    ctx.fillStyle = '#1c252e';
    ctx.fillRect(startX, armY, armW, armH);
    ctx.fillStyle = '#293540';
    ctx.fillRect(startX, armY + 4, armW, Math.max(6, Math.round(armH * 0.25)));
    ctx.fillStyle = '#3b2b22';
    ctx.fillRect(startX, armY + armH - 7, armW, 5);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(startX, armY, armW, armH);

    // Ukosny wspornik pod rura scienna
    ctx.strokeStyle = '#293540';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(wallX, armY + armH + 26);
    ctx.lineTo(px, armY + armH);
    ctx.stroke();
  } else {
    // Wspornik niszowy pod rampa
    ctx.fillStyle = '#293540';
    ctx.fillRect(px - halfW - 10, topY, pw + 20, 14);
    ctx.fillStyle = '#3b2b22';
    ctx.fillRect(px - halfW - 6, topY + 3, pw + 12, 6);
  }

  // 2. PIONOWA DYSZA SPUSTOWA KOLEKTORA
  ctx.fillStyle = '#1c252e';
  ctx.fillRect(px - halfW, topY, pw, pipeH);
  ctx.fillStyle = '#293540';
  ctx.fillRect(px - halfW * 0.45, topY, Math.max(8, pw * 0.28), pipeH);
  ctx.fillStyle = '#141d26';
  ctx.fillRect(px + halfW - 7, topY, 7, pipeH);
  ctx.strokeStyle = '#293540';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(px - halfW, topY, pw, pipeH);

  // Kolnierz srodkowy ze srubami
  const flangeY = topY + Math.round(pipeH * 0.38);
  ctx.fillStyle = '#293540';
  ctx.fillRect(px - halfW - 4, flangeY, pw + 8, 11);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(px - halfW, flangeY + 4, 3, 3);
  ctx.fillRect(px + halfW - 3, flangeY + 4, 3, 3);

  // 3. ZACIEKI CHEMICZNEJ KOROZJI NA PANCERZU
  ctx.fillStyle = 'rgba(34, 197, 94, 0.16)';
  ctx.fillRect(px - 6, nozzleY - 38, 12, 38);
  ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
  ctx.fillRect(px - 2, nozzleY - 24, 5, 24);

  // 4. KIELICH WYLOTOWY (SEWER DISCHARGE SPOUT)
  const bellH = 20;
  const bellExtra = 14;
  const bellX = px - halfW - bellExtra * 0.5;
  const bellW = pw + bellExtra;

  ctx.fillStyle = '#293540';
  ctx.beginPath();
  ctx.moveTo(px - halfW, nozzleY - bellH);
  ctx.lineTo(px + halfW, nozzleY - bellH);
  ctx.lineTo(bellX + bellW, nozzleY);
  ctx.lineTo(bellX, nozzleY);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  for (let bx = bellX + 4; bx <= bellX + bellW - 4; bx += 8) {
    ctx.fillRect(bx, nozzleY - 4, 2.2, 2.2);
  }

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(px, nozzleY, bellW * 0.44, 4.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.font = '900 8px monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'center';
  ctx.fillText(pipe.label, px, nozzleY - 8);

  // 5. OBSŁUGA CYKLU ZRZUTU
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
    const widthScale = surgeActive ? (0.85 + 0.35 * intensity) : intensity;
    drawToxicCascadeStream(ctx, px, nozzleY, surfaceY, pipe.streamWidth * widthScale, time, intensity);
  } else {
    drawToxicNozzleDrips(ctx, px, nozzleY, surfaceY, time, pipe.phase);
  }
}

/**
 * Rysuje PŁYNNY, laminarny, organiczny strumień zielonego kwasu
 * Bez schodków, bez kanciastych segmentów, z ruchem falującym w dół (zgodnym z grawitacją)
 */
export function drawToxicCascadeStream(ctx, x, startY, endY, streamWidth, time, intensity) {
  if (intensity <= 0.01) return;

  // Gdy wylot rury zalała wysoka fala kwasu (Y = 600)
  if (endY <= startY + 8) {
    drawSubmergedNozzleBoil(ctx, x, endY, time, intensity);
    return;
  }

  const sW = Math.max(2.5, streamWidth);
  const halfSW = sW * 0.5;
  const height = endY - startY;
  if (height <= 4) return;

  // Krok próbkowania 28px zapewnia płynną, organiczną krzywiznę przy maksymalnym FPS
  const step = 28;
  const numSteps = Math.ceil(height / step);

  // -------------------------------------------------------------------------
  // 1. GŁÓWNY PŁYNNY KORPUS SZLAMU (CIEMNOZIELONA GĘSTA CIECZ PIANKOWA)
  // Laminarny spływ: fale przemieszczają się W DÓŁ (czas * 10 - y * 0.02)
  // Czysty, organiczny strumień bez kanciastej poświaty/ramki w tle
  // -------------------------------------------------------------------------
  ctx.save();
  ctx.fillStyle = `rgba(16, 185, 129, ${0.88 * intensity})`;
  ctx.beginPath();

  // Płynny menisk wylewowy na wylocie rury
  ctx.moveTo(x - halfSW * 1.25, startY);

  // Lewa krawędź strumienia opadająca w dół z grawitacyjnym zwężeniem
  for (let i = 0; i <= numSteps; i++) {
    const cy = Math.min(endY, startY + i * step);
    const prog = (cy - startY) / height;
    // Grawitacja: przyspieszająca ciecz naturalnie zwęża się w połowie wysokości
    const gravityTaper = 1.0 - 0.28 * Math.sin(prog * Math.PI * 0.9);
    // Płynna fala w dół z sumy dwóch harmonicznych
    const wave = Math.sin(time * 9.5 - cy * 0.020) * (1.6 * intensity) +
                 Math.sin(time * 15.0 - cy * 0.038) * (0.8 * intensity);
    ctx.lineTo(x - (halfSW * gravityTaper) + wave, cy);
  }

  // Podstawa na tafli kwasu (lekkie rozszerzenie przed zderzeniem)
  ctx.lineTo(x + halfSW * 1.15, endY);

  // Prawa krawędź wznosząca się ku dyszy
  for (let i = numSteps; i >= 0; i--) {
    const cy = Math.min(endY, startY + i * step);
    const prog = (cy - startY) / height;
    const gravityTaper = 1.0 - 0.28 * Math.sin(prog * Math.PI * 0.9);
    const wave = Math.sin(time * 9.5 - cy * 0.020) * (1.6 * intensity) +
                 Math.sin(time * 15.0 - cy * 0.038) * (0.8 * intensity);
    ctx.lineTo(x + (halfSW * gravityTaper) + wave, cy);
  }

  ctx.closePath();
  ctx.fill();

  // -------------------------------------------------------------------------
  // 3. JASKRAWY RADIOAKTYWNY RDZEŃ STRUMIENIA (#86efac)
  // Zapewnia głębię 3D i efekt płynącego ciekłego neonu
  // -------------------------------------------------------------------------
  const coreW = halfSW * 0.45;
  ctx.fillStyle = `rgba(134, 239, 172, ${0.92 * intensity})`;
  ctx.beginPath();
  ctx.moveTo(x - coreW, startY);

  for (let i = 0; i <= numSteps; i++) {
    const cy = Math.min(endY, startY + i * step);
    const wave = Math.sin(time * 9.5 - cy * 0.020 + 0.3) * (1.4 * intensity);
    ctx.lineTo(x - coreW + wave, cy);
  }
  ctx.lineTo(x + coreW, endY);
  for (let i = numSteps; i >= 0; i--) {
    const cy = Math.min(endY, startY + i * step);
    const wave = Math.sin(time * 9.5 - cy * 0.020 + 0.3) * (1.4 * intensity);
    ctx.lineTo(x + coreW + wave, cy);
  }
  ctx.closePath();
  ctx.fill();

  // -------------------------------------------------------------------------
  // 4. LŚNIĄCA WSTĘGA LAMINARNA (SPECULAR FLUID RIBBON)
  // Cienka biało-limonkowa linia płynąca w centrum strumienia
  // -------------------------------------------------------------------------
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.60 * intensity})`;
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i <= numSteps; i++) {
    const cy = Math.min(endY, startY + i * step);
    const wave = Math.sin(time * 9.5 - cy * 0.020) * (1.5 * intensity);
    if (i === 0) ctx.moveTo(x + wave, cy);
    else ctx.lineTo(x + wave, cy);
  }
  ctx.stroke();

  ctx.restore();
}

/**
 * Rysuje piane, bąble i rozbryzgi w miejscu uderzenia strumienia w kwas
 * Wywoływane w warstwie geometrii (drawArena2Geometry) bezpośrednio na tafli kwasu
 */
export function drawSewerImpacts(ctx, time, camera) {
  if (!ctx) return;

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

    // Viewport culling strefy uderzenia
    if (pipe.x + 80 < viewLeft || pipe.x - 80 > viewRight) {
      continue;
    }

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
      const widthScale = surgeActive ? (0.85 + 0.35 * intensity) : intensity;
      if (surfaceY > pipe.nozzleY + 8) {
        drawAcidImpactZone(ctx, pipe.x, surfaceY, pipe.streamWidth * widthScale, time, intensity);
      } else {
        drawSubmergedNozzleBoil(ctx, pipe.x, surfaceY, time, intensity);
      }
    }
  }

  // Piana i rozbryzgi na tafli kwasu pod otwartymi sluzami zrzutowymi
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

/**
 * Rysuje strefę uderzenia cieczy w kwas (bez alokacji gradientów)
 */
function drawAcidImpactZone(ctx, x, surfaceY, streamWidth, time, intensity) {
  ctx.save();
  const impactR = Math.max(14, streamWidth * 2.0);

  // 1. ŁUNA ROZBLYSKU NA TAFLE (PŁYNNA I WYDAJNA BEZ TRYBU SCREEN)
  ctx.fillStyle = `rgba(34, 197, 94, ${0.30 * intensity})`;
  ctx.beginPath();
  ctx.ellipse(x, surfaceY, impactR * 1.5, 7.0, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = `rgba(134, 239, 172, ${0.45 * intensity})`;
  ctx.beginPath();
  ctx.ellipse(x, surfaceY, impactR * 0.85, 4.0, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. ROZSZERZAJĄCE SIĘ PIERŚCIENIE PIANY (SHOCKWAVE RINGS)
  const ringProgress1 = (time * 2.8) % 1.0;
  const ringR1 = 6 + ringProgress1 * (impactR * 1.15);
  const ringA1 = (1.0 - ringProgress1) * 0.70 * intensity;
  ctx.strokeStyle = `rgba(167, 243, 208, ${ringA1})`;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.ellipse(x, surfaceY, ringR1 * 1.35, 4.0, 0, 0, Math.PI * 2);
  ctx.stroke();

  const ringProgress2 = (time * 2.8 + 0.5) % 1.0;
  const ringR2 = 6 + ringProgress2 * (impactR * 1.15);
  const ringA2 = (1.0 - ringProgress2) * 0.65 * intensity;
  ctx.strokeStyle = `rgba(134, 239, 172, ${ringA2})`;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(x, surfaceY, ringR2 * 1.35, 4.0, 0, 0, Math.PI * 2);
  ctx.stroke();

  // 3. PIENIĄCY SIĘ GRZEBIEŃ WRZENIA (FOAM CREST)
  ctx.fillStyle = `rgba(240, 253, 244, ${0.92 * intensity})`;
  const foamW = streamWidth * 1.3;
  ctx.beginPath();
  ctx.ellipse(x, surfaceY - 0.5, foamW, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // 4. KROPLE ROZPRYSKU W WYNIKU UDERZENIA (4 stałe trajektorie, 0 alokacji)
  ctx.fillStyle = '#86efac';
  for (let d = 0; d < 4; d++) {
    const dProg = ((time * 4.0 + d * 0.25) % 1.0);
    const sign = (d % 2 === 0 ? -1 : 1);
    const dDist = 5 + dProg * 22;
    const dropX = x + sign * dDist * (0.8 + d * 0.1);
    const dropY = surfaceY - Math.sin(dProg * Math.PI) * 14;
    const dropR = (1.0 - dProg) * 2.0 * intensity;

    if (dropR > 0.4) {
      ctx.beginPath();
      ctx.arc(dropX, dropY, dropR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 5. BULGOCZĄCE BĄBLE PIANY WOKÓŁ PUNKTU UDERZENIA
  for (let b = 0; b < 4; b++) {
    const bProg = ((time * 1.6 + b * 0.25) % 1.0);
    const bx = x + Math.sin(b * 2.3 + time * 2) * (streamWidth * 1.1);
    const by = surfaceY + Math.cos(b * 1.9) * 1.5;
    const br = 1.2 + bProg * 2.2;
    const bAlpha = (1.0 - bProg * 0.4) * 0.85 * intensity;

    ctx.fillStyle = `rgba(167, 243, 208, ${bAlpha})`;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();

    // Punktowy biały błysk
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(bx - br * 0.3, by - br * 0.3, br * 0.32, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Płynne skapywanie kropel w fazie spoczynku (trajektoria paraboliczna przyspieszenia)
 */
function drawToxicNozzleDrips(ctx, x, startY, surfaceY, time, phase) {
  if (surfaceY <= startY + 4) return;

  const dripCycle = ((time * 1.35 + phase) % 1.0);
  // Przyspieszenie grawitacyjne kropli
  const dropY = startY + (dripCycle * dripCycle) * Math.min(260, surfaceY - startY);

  if (dropY < surfaceY) {
    ctx.save();
    ctx.fillStyle = '#86efac';
    ctx.beginPath();
    ctx.arc(x, dropY, 2.0, 0, Math.PI * 2);
    ctx.fill();

    // Płynny smukły ogon kropli
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.40)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, dropY);
    ctx.lineTo(x, dropY - 6 * dripCycle);
    ctx.stroke();
    ctx.restore();
  }

  // Zaciek na dolnej wardze dyszy
  ctx.save();
  ctx.fillStyle = 'rgba(74, 222, 128, 0.85)';
  ctx.beginPath();
  ctx.arc(x, startY + 1.2, 2.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Efekt bąbli i gejzeru, gdy dysza jest całkowicie zalana wysokim kwasem (Y = 600)
 */
function drawSubmergedNozzleBoil(ctx, x, surfaceY, time, intensity) {
  ctx.save();

  for (let b = 0; b < 5; b++) {
    const bProg = ((time * 2.4 + b * 0.2) % 1.0);
    const bx = x + Math.sin(time * 3 + b) * 12;
    const by = surfaceY - (1.0 - bProg) * 7;
    const br = 1.5 + bProg * 3.2;

    ctx.fillStyle = `rgba(110, 231, 183, ${(1.0 - bProg) * 0.70 * intensity})`;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
