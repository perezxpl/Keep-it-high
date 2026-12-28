// =========================================================================
// HAZARDS/FIREVISUALS.JS - Organiczny 3-warstwowy renderer ognia, poswiata
// powierzchniowa (lighter), dym, iskry, spalenizna i plomien beczki.
// 0 cykli, 0 alokacji w petli, 0 shadowBlur, 0 gradientow, 0 ctx.filter.
// =========================================================================

import {
  FIRE_MAX_CEILING_PROBE,
  MAX_FIRE_DRIPS,
  MAX_FIRE_SMOKE,
  MAX_FIRE_EMBERS,
  MAX_FIRE_SCORCH,
  fireVisualPools,
  isWalkableFireNormal
} from './fireSurface.js';

export {
  FIRE_WALKABLE_NY_THRESHOLD,
  FIRE_MAX_CEILING_PROBE,
  MAX_FIRE_DRIPS,
  MAX_FIRE_SMOKE,
  MAX_FIRE_EMBERS,
  MAX_FIRE_SCORCH,
  MAX_FIRE_WAKES,
  fireVisualPools,
  clearFireVisualPools,
  isWalkableFireNormal,
  countActiveFireDrips,
  computePlatformHorizontalSpan,
  measureCeilingClearance,
  spawnFireEdgeDrip,
  emitFireSmoke,
  emitFireEmber,
  spawnFireScorch,
  triggerFireBlastWake,
  applyFireWake,
  updateFireVisualPools
} from './fireSurface.js';

const _dripPool = fireVisualPools.drips;
const _smokePool = fireVisualPools.smoke;
const _emberPool = fireVisualPools.embers;
const _scorchPool = fireVisualPools.scorch;

const MAX_CLUSTER_FIRES = 96;
const MAX_SAMPLE_POINTS = 32;
const MAX_FLAME_LOBES = 24;

// Prealokowane bufory robocze dla renderera (0 alokacji na klatke)
const _visFires = new Array(MAX_CLUSTER_FIRES);
const _visVisited = new Uint8Array(MAX_CLUSTER_FIRES);
const _bfsQueue = new Int16Array(MAX_CLUSTER_FIRES);
const _clusterIndices = new Int16Array(MAX_CLUSTER_FIRES);

const _sampleX = new Float64Array(MAX_SAMPLE_POINTS + 1);
const _sampleY = new Float64Array(MAX_SAMPLE_POINTS + 1);
const _sampleHeat = new Float64Array(MAX_SAMPLE_POINTS + 1);
const _sampleH = new Float64Array(MAX_SAMPLE_POINTS + 1);
const _sampleCeil = new Float64Array(MAX_SAMPLE_POINTS + 1);
const _sampleSway = new Float64Array(MAX_SAMPLE_POINTS + 1);

const _lobeX = new Float64Array(MAX_FLAME_LOBES);
const _lobeY = new Float64Array(MAX_FLAME_LOBES);
const _lobeW = new Float64Array(MAX_FLAME_LOBES);
const _lobeH = new Float64Array(MAX_FLAME_LOBES);
const _lobeSway = new Float64Array(MAX_FLAME_LOBES);
const _lobeCeil = new Float64Array(MAX_FLAME_LOBES);
const _lobeHeat = new Float64Array(MAX_FLAME_LOBES);
const _lobePhase = new Float64Array(MAX_FLAME_LOBES);
const _lobeFlare = new Float64Array(MAX_FLAME_LOBES);
const _lobeEmberRatio = new Float64Array(MAX_FLAME_LOBES);

/**
 * Probkuje bazowa wysokosc podloza dla punktu wx wewnatrz klastra ognia (bez skokow nad przepascia).
 */
function sampleClusterBaseY(wx, clusterCount, platforms, isA3, getPlatformSurfaceYFn, getRiverYFn) {
  const refFire = _visFires[_clusterIndices[0]];
  const refY = refFire.y;

  if (isA3 && typeof getRiverYFn === 'function') {
    const rY = getRiverYFn(wx);
    if (Number.isFinite(rY) && Math.abs(rY - refY) < 42) return rY;
  }

  // Jesli klaster ma przypisane konkretne platformId, sprawdz najpierw jego platforme
  const pid = refFire.platformId;
  if (Array.isArray(platforms) && pid && pid !== '__ground__' && pid !== '__ground_a3__') {
    for (let i = 0; i < platforms.length; i++) {
      const plat = platforms[i];
      if (!plat || plat.intact === false || plat.destroyed || plat.solid === false) continue;
      if (plat !== pid && plat.id !== pid) continue;
      if (plat.isClosedPolygon || (Array.isArray(plat.polygon) && plat.polygon.length >= 3)) {
        if (typeof getPlatformSurfaceYFn === 'function') {
          const sy = getPlatformSurfaceYFn(plat, wx, 1200);
          if (typeof sy === 'number' && Number.isFinite(sy) && Math.abs(sy - refY) < 24) return sy;
        }
      } else {
        const isSloped = !!(plat.isSlope || (Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2));
        const sy = (isSloped && typeof getPlatformSurfaceYFn === 'function')
          ? getPlatformSurfaceYFn(plat, wx, 1200)
          : plat.y;
        if (typeof sy === 'number' && Number.isFinite(sy) && Math.abs(sy - refY) < 24) return sy;
      }
      break;
    }
  }

  let sumW = 0;
  let sumY = 0;
  for (let k = 0; k < clusterCount; k++) {
    const f = _visFires[_clusterIndices[k]];
    const dist = Math.abs(wx - f.x);
    const w = 1.0 / (dist * dist + 14.0);
    sumW += w;
    sumY += f.y * w;
  }
  return sumW > 0 ? (sumY / sumW) : refY;
}

/**
 * Rysuje pojedynczy miekki, organiczny jezyk ognia za pomoca krzywych quadraticCurveTo
 * z zaokraglonym, falujacym czubkiem (zero ostrych trojkatow).
 */
function traceOrganicLobe(ctx, bx, by, halfW, height, swayX, ceilDist, phase) {
  if (height <= 1.2 || halfW <= 0.8) return;

  const isCapped = Number.isFinite(ceilDist) && ceilDist < height + 6;
  const effH = isCapped ? Math.max(5, Math.min(height, ceilDist - 3)) : height;
  const spreadMult = isCapped ? (1.0 + Math.min(0.65, (height - effH) / Math.max(12, height)) * 0.9) : 1.0;

  const wBase = halfW * spreadMult;
  const wMid = halfW * (0.78 + 0.14 * Math.sin(phase * 1.3)) * spreadMult;
  const tipX = bx + swayX * (isCapped ? 1.35 : 1.0) + Math.sin(phase * 1.7) * (halfW * 0.24);
  const tipY = by - effH;
  const midY = by - effH * 0.56;
  const shoulderY = by - effH * 0.24;
  const tipRound = Math.max(1.8, Math.min(wBase * 0.34, effH * 0.18));

  ctx.moveTo(bx - wBase, by + 1.0);
  ctx.quadraticCurveTo(
    bx - wBase * 1.04 + swayX * 0.18,
    shoulderY,
    bx - wMid * 0.62 + swayX * 0.55,
    midY
  );
  // Miekka zaokraglona korona zamiast ostrego szpiczastego wierzcholka
  ctx.quadraticCurveTo(
    tipX - tipRound,
    tipY + tipRound * 0.25,
    tipX,
    tipY
  );
  ctx.quadraticCurveTo(
    tipX + tipRound,
    tipY + tipRound * 0.25,
    bx + wMid * 0.62 + swayX * 0.55,
    midY
  );
  ctx.quadraticCurveTo(
    bx + wBase * 1.04 + swayX * 0.18,
    shoulderY,
    bx + wBase,
    by + 1.0
  );
  ctx.closePath();
}

/**
 * Renderuje spojny poziomy klaster ognia za pomoca 3 warstw organicznych krzywych,
 * cieplej poswiaty powierzchniowej ('lighter') oraz nadpalenia/zaru u podstawy.
 * Zero alokacji, zero shadowBlur, zero gradientow, zero ctx.filter.
 */
function renderOrganicCluster(ctx, clusterCount, platforms, isA3, getPlatformSurfaceYFn, getRiverYFn) {
  if (clusterCount <= 0) return;

  let minX = Infinity;
  let maxX = -Infinity;
  let sumTimer = 0;
  let maxAlpha = 0;
  let maxFlare = 0;
  let sumSway = 0;
  let minCeil = FIRE_MAX_CEILING_PROBE;
  let maxEmberOnly = 1;

  for (let k = 0; k < clusterCount; k++) {
    const f = _visFires[_clusterIndices[k]];
    const half = (f.width || 32) * 0.52;
    const lx = Number.isFinite(f.spanLeft) ? f.spanLeft : (f.x - half);
    const rx = Number.isFinite(f.spanRight) ? f.spanRight : (f.x + half);
    if (lx < minX) minX = lx;
    if (rx > maxX) maxX = rx;
    sumTimer += (Number.isFinite(f.animTimer) ? f.animTimer : 0);
    sumSway += (Number.isFinite(f.sway) ? f.sway : 0);

    const age = Math.max(0, (f.maxLife || 240) - (f.life || 0));
    const fadeIn = Math.min(1.0, age / 8.0);
    const fadeOut = Math.min(1.0, (f.life || 0) / 48.0);
    const ratio = fadeIn * fadeOut;
    if (ratio > maxAlpha) maxAlpha = ratio;

    // Cykl zaplonu (flare-in)
    if (age < 16) {
      const fl = Math.sin((age / 16) * Math.PI);
      if (fl > maxFlare) maxFlare = fl;
    }
    if (fadeOut < maxEmberOnly) maxEmberOnly = fadeOut;

    const cc = Number.isFinite(f.ceilingClearance) ? f.ceilingClearance : FIRE_MAX_CEILING_PROBE;
    if (cc < minCeil) minCeil = cc;
  }

  const clusterW = maxX - minX;
  if (!Number.isFinite(clusterW) || clusterW < 4 || maxAlpha <= 0.015) return;

  const avgTimer = sumTimer / clusterCount;
  const avgSway = sumSway / clusterCount;
  const refFire = _visFires[_clusterIndices[0]];
  const clusterSeed = Math.abs((refFire.x || 0) * 12.9898 + (refFire.y || 0) * 78.233) % 1000;

  // Probkowanie krzywizny podloza i lokalnego ciepla (0 alokacji)
  const numSteps = Math.max(4, Math.min(MAX_SAMPLE_POINTS, Math.ceil(clusterW / 10)));
  const stepW = clusterW / numSteps;

  let midBaseY = 0;
  let maxClusterH = 0;

  for (let i = 0; i <= numSteps; i++) {
    const wx = minX + i * stepW;
    const by = sampleClusterBaseY(wx, clusterCount, platforms, isA3, getPlatformSurfaceYFn, getRiverYFn);

    let heat = 0;
    let localSway = 0;
    let swayW = 0;
    let localCeil = FIRE_MAX_CEILING_PROBE;

    for (let k = 0; k < clusterCount; k++) {
      const f = _visFires[_clusterIndices[k]];
      const dist = Math.abs(wx - f.x);
      const rad = Math.max(12, (f.width || 32) * 0.85);
      if (dist < rad) {
        const norm = dist / rad;
        const bell = 0.5 * (1.0 + Math.cos(norm * Math.PI));
        const age = Math.max(0, (f.maxLife || 240) - (f.life || 0));
        const fIn = Math.min(1.0, age / 8.0);
        const fOut = Math.min(1.0, (f.life || 0) / 48.0);
        const flareMult = age < 14 ? (1.0 + 0.34 * Math.sin((age / 14) * Math.PI)) : 1.0;
        const hVal = bell * bell * (f.intensity || 0.85) * fIn * fOut * flareMult;
        heat += hVal;
        localSway += (f.sway || 0) * bell;
        swayW += bell;
        const fc = Number.isFinite(f.ceilingClearance) ? f.ceilingClearance : FIRE_MAX_CEILING_PROBE;
        if (fc < localCeil) localCeil = fc;
      }
    }

    const edgeDist = Math.min(wx - minX, maxX - wx);
    let taper = Math.min(1.0, Math.max(0.0, edgeDist / Math.min(16, clusterW * 0.35)));
    taper = taper * taper * (3.0 - 2.0 * taper);

    const effHeat = Math.min(1.65, heat * (0.25 + 0.75 * taper));
    const wave = 0.84 + 0.16 * Math.sin(wx * 0.08 + avgTimer * 2.4 + clusterSeed)
      + 0.10 * Math.cos(wx * 0.17 - avgTimer * 3.7 + clusterSeed * 1.4);
    let h = effHeat > 0.02 ? Math.max(4, (16 + effHeat * 26) * wave) : 0;
    if (h > localCeil - 3) h = Math.max(4, localCeil - 3);

    _sampleX[i] = wx;
    _sampleY[i] = by;
    _sampleHeat[i] = effHeat;
    _sampleH[i] = h;
    _sampleCeil[i] = localCeil;
    _sampleSway[i] = swayW > 0 ? (localSway / swayW) : avgSway;

    midBaseY += by;
    if (h > maxClusterH) maxClusterH = h;
  }
  midBaseY /= (numSteps + 1);

  // Wyznaczenie organicznych, niezsynchronizowanych jezykow plomienia (0 alokacji)
  const lobeCount = Math.max(3, Math.min(MAX_FLAME_LOBES, Math.ceil(clusterW / 11) + 1));
  let validLobes = 0;

  for (let l = 0; l < lobeCount; l++) {
    const u = lobeCount === 1 ? 0.5 : (l / (lobeCount - 1));
    const jitter = Math.sin(l * 4.73 + clusterSeed) * Math.min(4.5, clusterW * 0.08);
    let lx = minX + 4 + u * Math.max(2, clusterW - 8) + jitter;
    if (lx < minX + 3) lx = minX + 3;
    if (lx > maxX - 3) lx = maxX - 3;

    // Interpolacja z probek
    const fIdx = Math.max(0, Math.min(numSteps - 1, Math.floor(((lx - minX) / clusterW) * numSteps)));
    const ly = _sampleY[fIdx];
    const lHeat = _sampleHeat[fIdx];
    const lCeil = _sampleCeil[fIdx];
    const lSway = _sampleSway[fIdx];
    if (lHeat <= 0.03) continue;

    // Wielofazowe, niezsynchronizowane falowanie dla kazdego jezyka
    const freqA = 1.65 + (l % 3) * 0.42;
    const freqB = 2.85 + ((l * 7) % 5) * 0.31;
    const ph = avgTimer * freqA + l * 2.17 + clusterSeed * 0.73;
    const ph2 = avgTimer * freqB - l * 1.53 + clusterSeed * 1.19;

    const edgeFade = Math.sin(Math.max(0.08, Math.min(0.92, u)) * Math.PI);
    const heightMod = 0.72 + 0.34 * Math.sin(ph) + 0.18 * Math.cos(ph2);
    const heightTier = (l % 2 === 0) ? 1.14 : 0.86;
    const rawH = (16 + lHeat * 30) * heightMod * heightTier * (0.55 + 0.45 * edgeFade);
    const cappedH = Math.min(rawH, Math.max(7, lCeil - 3));
    if (cappedH < 4) continue;

    const lW = Math.max(5.5, Math.min(16.5, (7.5 + lHeat * 5.2) * (0.85 + 0.25 * Math.cos(ph * 0.7))));
    const naturalSway = Math.sin(ph * 0.9) * 3.8 + Math.cos(ph2 * 0.65) * 2.1;

    _lobeX[validLobes] = lx;
    _lobeY[validLobes] = ly;
    _lobeW[validLobes] = lW;
    _lobeH[validLobes] = cappedH;
    _lobeSway[validLobes] = naturalSway + lSway * (0.75 + 0.25 * (cappedH / 38));
    _lobeCeil[validLobes] = lCeil;
    _lobeHeat[validLobes] = lHeat;
    _lobePhase[validLobes] = ph;
    _lobeFlare[validLobes] = maxFlare;
    _lobeEmberRatio[validLobes] = maxAlpha;
    validLobes++;
  }

  if (validLobes === 0) return;

  const prevGco = ctx.globalCompositeOperation;
  const prevAlpha = ctx.globalAlpha;

  // =========================================================================
  // WARSTWA 0: Subtelne ciemne nadpalenie i baza zaru scisle na powierzchni
  // =========================================================================
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = Math.min(0.58, maxAlpha * 0.56);
  ctx.fillStyle = '#1c110c';
  ctx.beginPath();
  ctx.moveTo(_sampleX[0], _sampleY[0] + 0.5);
  for (let i = 1; i <= numSteps; i++) {
    ctx.lineTo(_sampleX[i], _sampleY[i] + 0.5);
  }
  for (let i = numSteps; i >= 0; i--) {
    const bulge = 2.6 + Math.min(2.2, _sampleHeat[i] * 1.4);
    ctx.lineTo(_sampleX[i], _sampleY[i] + bulge);
  }
  ctx.closePath();
  ctx.fill();

  // Cieply zar u nasady (widoczny szczegolnie dobrze przy dogasaniu)
  ctx.globalAlpha = Math.min(0.76, (0.28 + maxAlpha * 0.48));
  ctx.fillStyle = '#b45309';
  ctx.beginPath();
  for (let l = 0; l < validLobes; l++) {
    const gw = _lobeW[l] * 0.92;
    const gh = 2.2 + Math.min(2.4, _lobeHeat[l] * 1.5);
    ctx.moveTo(_lobeX[l] + gw, _lobeY[l] + 0.6);
    ctx.ellipse(_lobeX[l], _lobeY[l] + 0.6, gw, gh, 0, 0, Math.PI * 2);
  }
  ctx.fill();

  // =========================================================================
  // WARSTWA 1: Ciepla poswiata na powierzchni ('lighter' - bez shadowBlur i gradientow!)
  // =========================================================================
  const cx = (minX + maxX) * 0.5 + avgSway * 0.25;
  const glowPulse = 0.90 + 0.10 * Math.sin(avgTimer * 3.1 + clusterSeed) + maxFlare * 0.25;
  const glowRx = Math.max(26, clusterW * 0.68 + 18) * glowPulse;
  const glowRy = Math.min(Math.max(14, maxClusterH * 0.58 + 8), minCeil * 0.72) * glowPulse;

  ctx.globalCompositeOperation = 'lighter';

  // Szeroka bursztynowa poswiata rzucana na miedź, trawe i nogi postaci
  ctx.globalAlpha = Math.min(0.16, maxAlpha * 0.14 * glowPulse);
  ctx.fillStyle = '#ea580c';
  ctx.beginPath();
  ctx.ellipse(cx, midBaseY - glowRy * 0.22, glowRx * 1.25, glowRy * 1.12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Srodkowa ciepla poswiata u nasady
  ctx.globalAlpha = Math.min(0.20, maxAlpha * 0.17 * glowPulse);
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.ellipse(cx, midBaseY - glowRy * 0.18, glowRx * 0.82, glowRy * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();

  // Jasne odbicie swiatla bezposrednio na podlozu pod ogniem
  ctx.globalAlpha = Math.min(0.16, maxAlpha * 0.13 * glowPulse);
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.ellipse(cx, midBaseY + 1.5, Math.max(16, clusterW * 0.52), 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // =========================================================================
  // WARSTWA 2: Szeroka, miekka warstwa zewnetrzna (rdzawy pomarancz / ciemna czerwien)
  // =========================================================================
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = Math.min(0.54, maxAlpha * 0.50);
  ctx.fillStyle = '#b83214';
  ctx.beginPath();
  for (let l = 0; l < validLobes; l++) {
    traceOrganicLobe(
      ctx,
      _lobeX[l],
      _lobeY[l],
      _lobeW[l] * 1.24,
      _lobeH[l] * 1.12,
      _lobeSway[l] * 1.08,
      _lobeCeil[l],
      _lobePhase[l]
    );
  }
  ctx.fill();

  // =========================================================================
  // WARSTWA 3: Pulsujace, zakrzywione jezyki glowne (gleboki pomarancz -> bursztyn)
  // =========================================================================
  ctx.globalAlpha = Math.min(0.74, maxAlpha * 0.70);
  ctx.fillStyle = '#ea6418';
  ctx.beginPath();
  for (let l = 0; l < validLobes; l++) {
    traceOrganicLobe(
      ctx,
      _lobeX[l],
      _lobeY[l],
      _lobeW[l] * 0.94,
      _lobeH[l] * 0.92,
      _lobeSway[l] * 0.94,
      _lobeCeil[l],
      _lobePhase[l] + 0.45
    );
  }
  ctx.fill();

  // Drugi odcien bursztynowy dla malarskiej glebi + oderwane koncowki (wisps)
  ctx.globalAlpha = Math.min(0.68, maxAlpha * 0.64);
  ctx.fillStyle = '#f69f28';
  ctx.beginPath();
  for (let l = 0; l < validLobes; l++) {
    traceOrganicLobe(
      ctx,
      _lobeX[l] + _lobeSway[l] * 0.08,
      _lobeY[l],
      _lobeW[l] * 0.68,
      _lobeH[l] * 0.74,
      _lobeSway[l] * 0.78,
      _lobeCeil[l],
      _lobePhase[l] + 1.1
    );

    // Miekka oderwana koncowka nad co drugim wysokim jezykiem
    if ((l & 1) === 0 && _lobeH[l] > 18 && _lobeCeil[l] > _lobeH[l] + 12) {
      const wispCycle = ((avgTimer * 0.14 + l * 0.37 + clusterSeed * 0.03) % 1.0 + 1.0) % 1.0;
      const wispLift = _lobeH[l] * (0.94 + wispCycle * 0.34);
      const wx = _lobeX[l] + _lobeSway[l] * (1.05 + wispCycle * 0.35) + Math.sin(wispCycle * 5.0 + l) * 3.0;
      const wy = _lobeY[l] - Math.min(wispLift, _lobeCeil[l] - 4);
      const wrx = Math.max(1.4, _lobeW[l] * 0.24 * (1.0 - wispCycle * 0.65));
      const wry = Math.max(1.8, wrx * 1.45);
      ctx.moveTo(wx + wrx, wy);
      ctx.ellipse(wx, wy, wrx, wry, _lobeSway[l] * 0.03, 0, Math.PI * 2);
    }
  }
  ctx.fill();

  // =========================================================================
  // WARSTWA 4: Nizsze, zywe jadro przy samym podlozu (cieply jasnozolty / kremowy rdzen)
  // =========================================================================
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(0.62, maxAlpha * (0.52 + maxFlare * 0.18));
  ctx.fillStyle = '#fde078';
  ctx.beginPath();
  for (let l = 0; l < validLobes; l++) {
    traceOrganicLobe(
      ctx,
      _lobeX[l],
      _lobeY[l],
      _lobeW[l] * 0.48,
      _lobeH[l] * 0.48,
      _lobeSway[l] * 0.45,
      _lobeCeil[l],
      _lobePhase[l] + 1.9
    );
  }
  ctx.fill();

  // Kremowy rdzen przy samym styku z paliwem
  ctx.globalAlpha = Math.min(0.46, maxAlpha * (0.36 + maxFlare * 0.18));
  ctx.fillStyle = '#fff7d6';
  ctx.beginPath();
  for (let l = 0; l < validLobes; l++) {
    const crx = Math.max(2.0, _lobeW[l] * 0.36);
    const cry = Math.max(2.0, Math.min(_lobeH[l] * 0.22, 6.5));
    const cy = _lobeY[l] - cry * 0.65;
    ctx.moveTo(_lobeX[l] + crx, cy);
    ctx.ellipse(_lobeX[l] + _lobeSway[l] * 0.12, cy, crx, cry, 0, 0, Math.PI * 2);
  }
  ctx.fill();

  ctx.globalCompositeOperation = prevGco;
  ctx.globalAlpha = prevAlpha;
}

/**
 * Rysuje wszystkie pule efektow wokol ognia:
 * - spalenizne i dogasajacy zar na powierzchni (scorch),
 * - dym unoszacy sie i rozplywajacy pod sufitem (smoke),
 * - grawitacyjne krople spadajace z krawedzi (drips),
 * - jasne iskry z wyporem (embers).
 * Zero alokacji, zero shadowBlur, zero gradientow, zero ctx.filter.
 */
function drawScorchAndSmokeLayer(ctx, minX, maxX, minY, maxY) {
  // 1. Slady spalenizny i dogasajacego zaru (scorch)
  let setSourceOver = false;
  for (let i = 0; i < MAX_FIRE_SCORCH; i++) {
    const sc = _scorchPool[i];
    if (!sc.active) continue;
    if (sc.rightX < minX || sc.leftX > maxX || sc.y + 12 < minY || sc.y - 12 > maxY) continue;
    if (!setSourceOver) {
      if (ctx.globalCompositeOperation !== 'source-over') ctx.globalCompositeOperation = 'source-over';
      setSourceOver = true;
    }
    const fade = Math.min(1.0, sc.life / 70);
    const rx = Math.max(5, (sc.rightX - sc.leftX) * 0.5);
    const cx = (sc.leftX + sc.rightX) * 0.5;
    ctx.globalAlpha = fade * 0.42;
    ctx.fillStyle = '#18100c';
    ctx.beginPath();
    ctx.ellipse(cx, sc.y + 1.2, rx, 2.8, sc.angle, 0, Math.PI * 2);
    ctx.fill();

    if (sc.emberGlow > 0.04) {
      ctx.globalAlpha = fade * sc.emberGlow * 0.48;
      ctx.fillStyle = '#c2410c';
      ctx.beginPath();
      ctx.ellipse(cx, sc.y + 0.6, rx * 0.65, 1.8, sc.angle, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. Dym unoszacy sie nad ogniem (ciemnoszary / lekko brunatny, czytelny na A1 i A2)
  for (let i = 0; i < MAX_FIRE_SMOKE; i++) {
    const s = _smokePool[i];
    if (!s.active) continue;
    if (s.x + s.r < minX || s.x - s.r > maxX || s.y + s.r < minY || s.y - s.r > maxY) continue;
    const lifeRatio = s.life / s.maxLife;
    const fadeIn = Math.min(1.0, (1.0 - lifeRatio) * 4.5);
    const fadeOut = Math.min(1.0, lifeRatio * 1.6);
    const alpha = s.baseAlpha * fadeIn * fadeOut;
    if (alpha <= 0.01) continue;

    if (!setSourceOver) {
      if (ctx.globalCompositeOperation !== 'source-over') ctx.globalCompositeOperation = 'source-over';
      setSourceOver = true;
    }

    ctx.globalAlpha = alpha * 0.62;
    ctx.fillStyle = '#2b2422';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = alpha * 0.48;
    ctx.fillStyle = (s.warmTint > 0.25 && lifeRatio > 0.55) ? '#574238' : '#443c39';
    ctx.beginPath();
    ctx.arc(s.x - s.r * 0.18, s.y + s.r * 0.14, s.r * 0.64, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDripsAndEmbersLayer(ctx, minX, maxX, minY, maxY) {
  // 3. Spadajace grawitacyjnie plonace krople (drips)
  for (let i = 0; i < MAX_FIRE_DRIPS; i++) {
    const d = _dripPool[i];
    if (!d.active) continue;
    if (d.x < minX || d.x > maxX || d.y < minY || d.y > maxY) continue;
    const alpha = Math.min(1.0, (d.life / d.maxLife) * 1.4);
    const spd = Math.hypot(d.vx, d.vy);
    const ang = Math.atan2(d.vy, d.vx);
    const len = Math.max(3.4, Math.min(9.5, spd * 0.52 + 2.2));
    const rad = d.radius;

    if (ctx.globalCompositeOperation !== 'source-over') ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha * 0.88;
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.ellipse(d.x, d.y, len, rad * 0.78, ang, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * 0.82;
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.ellipse(d.x, d.y, len * 0.52, rad * 0.46, ang, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Jasne iskry z wyporem ('lighter' ustawiane wylacznie gdy istnieje aktywna iskra w kadrze)
  let setLighter = false;
  for (let i = 0; i < MAX_FIRE_EMBERS; i++) {
    const e = _emberPool[i];
    if (!e.active) continue;
    if (e.x < minX || e.x > maxX || e.y < minY || e.y > maxY) continue;
    const lr = e.life / e.maxLife;
    const flicker = 0.65 + 0.35 * Math.sin(e.phase * 2.5);
    const alpha = Math.min(0.92, lr * 1.25 * flicker);
    if (alpha <= 0.02) continue;

    if (!setLighter) {
      if (ctx.globalCompositeOperation !== 'lighter') ctx.globalCompositeOperation = 'lighter';
      setLighter = true;
    }

    ctx.globalAlpha = alpha * 0.45;
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.size * 1.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = alpha;
    ctx.fillStyle = e.hot ? '#fef3c7' : '#fdba74';
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function hasAnyActivePoolItems() {
  for (let i = 0; i < MAX_FIRE_DRIPS; i++) if (_dripPool[i].active) return true;
  for (let i = 0; i < MAX_FIRE_SMOKE; i++) if (_smokePool[i].active) return true;
  for (let i = 0; i < MAX_FIRE_EMBERS; i++) if (_emberPool[i].active) return true;
  for (let i = 0; i < MAX_FIRE_SCORCH; i++) if (_scorchPool[i].active) return true;
  return false;
}

export function drawFireVisualPools(ctx, camera) {
  if (!ctx || !hasAnyActivePoolItems()) return;

  let minX = -10000;
  let maxX = 10000;
  let minY = -10000;
  let maxY = 10000;
  if (camera && typeof camera.x === 'number' && typeof camera.y === 'number') {
    const zoom = (camera.zoom && camera.zoom > 0) ? camera.zoom : 1;
    const viewW = camera.viewWidth || (1920 / zoom);
    const viewH = camera.viewHeight || (1080 / zoom);
    const margin = 120;
    minX = camera.x - margin;
    maxX = camera.x + viewW + margin;
    minY = camera.y - margin;
    maxY = camera.y + viewH + margin;
  }

  const prevGco = ctx.globalCompositeOperation;
  const prevAlpha = ctx.globalAlpha;
  try {
    drawScorchAndSmokeLayer(ctx, minX, maxX, minY, maxY);
    drawDripsAndEmbersLayer(ctx, minX, maxX, minY, maxY);
  } finally {
    if (ctx.globalCompositeOperation !== prevGco) ctx.globalCompositeOperation = prevGco;
    if (ctx.globalAlpha !== prevAlpha) ctx.globalAlpha = prevAlpha;
  }
}

/**
 * Glowny, bezalokacyjny renderer ognia powierzchniowego (zastepuje stare kanciaste trojkaty i paski WALL).
 * Laczy w klastry wylacznie ognie lezace na tej samej ciaglej powierzchni bez pustych przerw.
 */
export function drawSurfaceFireOrganic(ctx, camera, fires, platforms, arena, getPlatformSurfaceYFn, getRiverYFn) {
  if (!ctx) return;

  const isA3 = (arena?.id === 'arena-3');

  let minX = -10000;
  let maxX = 10000;
  let minY = -10000;
  let maxY = 10000;
  if (camera && typeof camera.x === 'number' && typeof camera.y === 'number') {
    const zoom = (camera.zoom && camera.zoom > 0) ? camera.zoom : 1;
    const viewW = camera.viewWidth || (1920 / zoom);
    const viewH = camera.viewHeight || (1080 / zoom);
    const margin = 120;
    minX = camera.x - margin;
    maxX = camera.x + viewW + margin;
    minY = camera.y - margin;
    maxY = camera.y + viewH + margin;
  }

  // Zbierz widoczne, nie-pionowe segmenty ognia do prealokowanego bufora _visFires
  let visCount = 0;
  if (Array.isArray(fires)) {
    for (let i = 0; i < fires.length && visCount < MAX_CLUSTER_FIRES; i++) {
      const f = fires[i];
      if (!f || f.dead || (f.life !== undefined && f.life <= 0)) continue;
      // Nigdy nie renderuj pionowych paskow przyklejonych do scian
      if (!isWalkableFireNormal(f.nx, f.ny)) continue;
      const w = f.width || 34;
      if (f.x + w < minX || f.x - w > maxX || f.y + 30 < minY || f.y - 95 > maxY) continue;
      _visFires[visCount] = f;
      _visVisited[visCount] = 0;
      visCount++;
    }
  }

  const prevGco = ctx.globalCompositeOperation;
  const prevAlpha = ctx.globalAlpha;

  try {
    // 1. Spalenizna na powierzchni i dym wyłaniający się zza płomieni
    drawScorchAndSmokeLayer(ctx, minX, maxX, minY, maxY);

    // 2. Klasteryzacja BFS (0 alokacji) — laczy wylacznie stykajace sie segmenty na tej samej ciaglej powierzchni!
    for (let i = 0; i < visCount; i++) {
      if (_visVisited[i]) continue;
      _visVisited[i] = 1;

      let qHead = 0;
      let qTail = 0;
      let cCount = 0;
      _bfsQueue[qTail++] = i;
      _clusterIndices[cCount++] = i;

      while (qHead < qTail) {
        const curIdx = _bfsQueue[qHead++];
        const cur = _visFires[curIdx];
        const curL = Number.isFinite(cur.spanLeft) ? cur.spanLeft : (cur.x - (cur.width || 32) * 0.5);
        const curR = Number.isFinite(cur.spanRight) ? cur.spanRight : (cur.x + (cur.width || 32) * 0.5);

        for (let j = 0; j < visCount; j++) {
          if (_visVisited[j]) continue;
          const other = _visFires[j];

          let angDiff = Math.abs((cur.surfaceAngle || 0) - (other.surfaceAngle || 0));
          while (angDiff > Math.PI) angDiff -= Math.PI * 2;
          if (Math.abs(angDiff) > 0.36) continue;
          if (Math.abs(cur.y - other.y) > 20) continue;

          if (cur.platformId && other.platformId && cur.platformId !== other.platformId) {
            const oL = Number.isFinite(other.spanLeft) ? other.spanLeft : (other.x - (other.width || 32) * 0.5);
            const oR = Number.isFinite(other.spanRight) ? other.spanRight : (other.x + (other.width || 32) * 0.5);
            const gap = Math.max(oL - curR, curL - oR);
            if (gap > 4) continue;
          } else {
            const oL = Number.isFinite(other.spanLeft) ? other.spanLeft : (other.x - (other.width || 32) * 0.5);
            const oR = Number.isFinite(other.spanRight) ? other.spanRight : (other.x + (other.width || 32) * 0.5);
            const gap = Math.max(oL - curR, curL - oR);
            if (gap > 6) continue;
          }

          _visVisited[j] = 1;
          _bfsQueue[qTail++] = j;
          _clusterIndices[cCount++] = j;
        }
      }

      renderOrganicCluster(ctx, cCount, platforms, isA3, getPlatformSurfaceYFn, getRiverYFn);
    }

    // 3. Krople grawitacyjne i jasne iskry na pierwszym planie
    drawDripsAndEmbersLayer(ctx, minX, maxX, minY, maxY);
  } finally {
    ctx.globalCompositeOperation = prevGco;
    ctx.globalAlpha = prevAlpha;
  }
}

/**
 * Rysuje miekki, 3-warstwowy organiczny plomien na podpalonej beczce (spojny ze stylem ognia powierzchniowego).
 * Zero alokacji, zero shadowBlur, zero gradientow.
 */
export function drawOrganicBarrelFlame(ctx, barrel, w, h) {
  if (!ctx || !barrel) return;
  const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.011;
  const bx = barrel.x || 0;
  const sway = Math.sin(now * 1.4 + bx * 0.1) * 3.4;
  const flameH = 16 + Math.cos(now * 2.1 + bx * 0.07) * 4.2;
  const baseY = -h * 0.34;

  const prevGco = ctx.globalCompositeOperation;
  const prevAlpha = ctx.globalAlpha;

  // Ciepla poswiata na gorze beczki
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.ellipse(sway * 0.35, baseY - flameH * 0.35, w * 0.56, flameH * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();

  // Zewnetrzny rdzawy jezyk
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 0.58;
  ctx.fillStyle = '#b83214';
  ctx.beginPath();
  traceOrganicLobe(ctx, 0, baseY, w * 0.42, flameH * 1.12, sway * 1.1, FIRE_MAX_CEILING_PROBE, now);
  ctx.fill();

  // Glowny pomaranczowy jezyk
  ctx.globalAlpha = 0.78;
  ctx.fillStyle = '#ea6418';
  ctx.beginPath();
  traceOrganicLobe(ctx, 0, baseY, w * 0.32, flameH * 0.88, sway * 0.9, FIRE_MAX_CEILING_PROBE, now + 0.8);
  ctx.fill();

  // Jasne jadro
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.72;
  ctx.fillStyle = '#fde078';
  ctx.beginPath();
  traceOrganicLobe(ctx, 0, baseY, w * 0.18, flameH * 0.52, sway * 0.5, FIRE_MAX_CEILING_PROBE, now + 1.5);
  ctx.fill();

  ctx.globalCompositeOperation = prevGco;
  ctx.globalAlpha = prevAlpha;
}
