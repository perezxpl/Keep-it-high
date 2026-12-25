// =============================================================================
// ARENAS/ARENA3/TERRAINRENDERER.JS - Klify bazaltowe 2.5D, kratery i flora brzegu
// =============================================================================

import {
  GROUND_LEFT_POINTS,
  GROUND_RIGHT_POINTS,
  LEFT_OVAL_POINTS,
  RIGHT_OVAL_POINTS,
  GROUND_WATER_TABLE_Y,
  GROUND_BEDROCK_Y,
  isArena3CliffDirty,
  setArena3CliffDirty
} from './state.js';

import { drawRiverWaterZone, resetWaterRenderCache } from './water.js';

export { drawRiverWaterZone };

let _cachedPoolGrad = null;
let _leftCliffCache = null;
let _rightCliffCache = null;
let _leftShoreCapCache = null;
let _rightShoreCapCache = null;

let _cachedLeftOvalPoints = null;
let _cachedRightOvalPoints = null;

export function getLeftOvalPoints() {
  if (!_cachedLeftOvalPoints) {
    _cachedLeftOvalPoints = [
      ...GROUND_LEFT_POINTS,
      ...LEFT_OVAL_POINTS.slice(1)
    ];
  }
  return _cachedLeftOvalPoints;
}

export function getRightOvalPoints() {
  if (!_cachedRightOvalPoints) {
    _cachedRightOvalPoints = [
      ...RIGHT_OVAL_POINTS.slice(0, -1),
      ...GROUND_RIGHT_POINTS
    ];
  }
  return _cachedRightOvalPoints;
}

function drawGroundwaterPool(ctx, seg) {
  if (!seg || seg.length < 2) return;
  const xStart = seg[0].x - 2;
  const xEnd = seg[seg.length - 1].x + 2;

  ctx.save();
  if (!_cachedPoolGrad) {
    _cachedPoolGrad = ctx.createLinearGradient(0, GROUND_WATER_TABLE_Y, 0, GROUND_BEDROCK_Y);
    _cachedPoolGrad.addColorStop(0, 'rgba(14, 54, 68, 0.90)');
    _cachedPoolGrad.addColorStop(1, 'rgba(4, 18, 26, 0.98)');
  }
  ctx.fillStyle = _cachedPoolGrad;

  ctx.beginPath();
  ctx.moveTo(xStart, GROUND_WATER_TABLE_Y);
  for (let i = 0; i < seg.length; i++) {
    ctx.lineTo(seg[i].x, seg[i].y);
  }
  ctx.lineTo(xEnd, GROUND_WATER_TABLE_Y);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(154, 228, 242, 0.78)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(xStart, GROUND_WATER_TABLE_Y);
  ctx.lineTo(xEnd, GROUND_WATER_TABLE_Y);
  ctx.stroke();

  ctx.fillStyle = '#081014';
  ctx.fillRect(xStart - 1, GROUND_WATER_TABLE_Y - 1, 3, 3);
  ctx.fillRect(xEnd - 2, GROUND_WATER_TABLE_Y - 1, 3, 3);

  ctx.restore();
}

function renderCraterSegment(ctx, seg) {
  if (seg.length < 2) return;
  ctx.save();

  ctx.strokeStyle = 'rgba(5, 8, 12, 0.95)';
  ctx.lineWidth = 7.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(seg[0].x, seg[0].y);
  for (let i = 1; i < seg.length; i++) {
    ctx.lineTo(seg[i].x, seg[i].y);
  }
  ctx.stroke();

  ctx.strokeStyle = '#16202a';
  ctx.lineWidth = 4.0;
  ctx.beginPath();
  ctx.moveTo(seg[0].x, seg[0].y);
  for (let i = 1; i < seg.length; i++) {
    ctx.lineTo(seg[i].x, seg[i].y);
  }
  ctx.stroke();

  ctx.strokeStyle = '#33485a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(seg[0].x, seg[0].y + 1);
  for (let i = 1; i < seg.length; i++) {
    const pt = seg[i];
    const jag = ((i % 2 === 0) ? 1.8 : -1.2);
    ctx.lineTo(pt.x, pt.y + 1 + jag);
  }
  ctx.stroke();

  ctx.fillStyle = '#0a1016';
  ctx.beginPath();
  for (let i = 1; i < seg.length - 1; i += 2) {
    const pt = seg[i];
    const bx = pt.x + ((i * 13) % 7 - 3);
    const by = pt.y - 1;
    const br = 2.5 + ((i * 7) % 3);
    ctx.moveTo(bx + br, by);
    ctx.arc(bx, by, br, 0, Math.PI * 2);
  }
  ctx.fill();

  const lipL = seg[0];
  const lipR = seg[seg.length - 1];
  ctx.fillStyle = 'rgba(12, 9, 6, 0.85)';
  ctx.beginPath();
  ctx.ellipse(lipL.x, lipL.y, 8, 3, 0, 0, Math.PI * 2);
  ctx.moveTo(lipR.x + 8, lipR.y);
  ctx.ellipse(lipR.x, lipR.y, 8, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawCraterWalls(ctx, ovalPoints) {
  if (!ovalPoints || ovalPoints.length < 2) return;

  let inCrater = false;
  let seg = [];

  for (let i = 0; i < ovalPoints.length; i++) {
    const pt = ovalPoints[i];
    const origY = (pt.origY !== undefined) ? pt.origY : 1200;
    if (pt.y > origY + 1.8) {
      if (!inCrater) {
        inCrater = true;
        if (i > 0) seg.push(ovalPoints[i - 1]);
      }
      seg.push(pt);
    } else {
      if (inCrater) {
        seg.push(pt);
        renderCraterSegment(ctx, seg);
        seg = [];
        inCrater = false;
      }
    }
  }
  if (seg.length >= 2) {
    renderCraterSegment(ctx, seg);
  }
}

function getSurfaceYFromPoints(pts, x) {
  if (x <= 1150) {
    const idx = Math.floor(x / 10);
    if (idx >= 0 && idx < GROUND_LEFT_POINTS.length - 1) {
      const p0 = GROUND_LEFT_POINTS[idx];
      const p1 = GROUND_LEFT_POINTS[idx + 1];
      const dx = p1.x - p0.x;
      const t = dx > 0 ? (x - p0.x) / dx : 0;
      return p0.y + t * (p1.y - p0.y);
    }
    return 1200;
  }
  if (x >= 3250) {
    const idx = Math.floor((x - 3250) / 10);
    if (idx >= 0 && idx < GROUND_RIGHT_POINTS.length - 1) {
      const p0 = GROUND_RIGHT_POINTS[idx];
      const p1 = GROUND_RIGHT_POINTS[idx + 1];
      const dx = p1.x - p0.x;
      const t = dx > 0 ? (x - p0.x) / dx : 0;
      return p0.y + t * (p1.y - p0.y);
    }
    return 1200;
  }
  if (x <= pts[0].x) return pts[0].y;
  if (x >= pts[pts.length - 1].x) return pts[pts.length - 1].y;
  for (let i = 0; i < pts.length - 1; i++) {
    if (x >= pts[i].x && x <= pts[i + 1].x) {
      const dx = pts[i + 1].x - pts[i].x;
      const t = dx > 0 ? (x - pts[i].x) / dx : 0;
      return pts[i].y + t * (pts[i + 1].y - pts[i].y);
    }
  }
  return 1200;
}

function getOrigSurfaceY(x, isL) {
  if (isL) {
    if (x <= 1150) return 1200;
    if (x >= 1750) return 1335;
    for (let i = 0; i < LEFT_OVAL_POINTS.length - 1; i++) {
      const p1 = LEFT_OVAL_POINTS[i];
      const p2 = LEFT_OVAL_POINTS[i + 1];
      if (x >= p1.x && x <= p2.x) {
        const t = (x - p1.x) / (p2.x - p1.x);
        return p1.origY + t * (p2.origY - p1.origY);
      }
    }
    return 1200;
  } else {
    if (x <= 2650) return 1335;
    if (x >= 3250) return 1200;
    for (let i = 0; i < RIGHT_OVAL_POINTS.length - 1; i++) {
      const p1 = RIGHT_OVAL_POINTS[i];
      const p2 = RIGHT_OVAL_POINTS[i + 1];
      if (x >= p1.x && x <= p2.x) {
        const t = (x - p1.x) / (p2.x - p1.x);
        return p1.origY + t * (p2.origY - p1.origY);
      }
    }
    return 1200;
  }
}

function drawJungleGrass(ctx, ovalPoints, isL, camL, camR) {
  if (!ovalPoints || ovalPoints.length < 2) return;

  const minX = isL ? 0 : 2650;
  const maxX = isL ? 1680 : 4400;
  const startX = Math.max(minX, camL - 20);
  const endX = Math.min(maxX, camR + 20);
  if (startX >= endX) return;

  ctx.save();

  // Gruba warstwa nocnej darni i mchu (z chlodnym swiatlem krawedziowym)
  ctx.strokeStyle = '#091610';
  ctx.lineWidth = 6.0;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  let inTurf = false;
  for (let i = 0; i < ovalPoints.length; i++) {
    const pt = ovalPoints[i];
    const pOrigY = (pt.origY !== undefined) ? pt.origY : 1200;
    if (pt.y <= pOrigY + 2.0 && pt.y < 1315 && pt.x >= startX - 20 && pt.x <= endX + 20) {
      if (!inTurf) {
        ctx.moveTo(pt.x, pt.y + 1);
        inTurf = true;
      } else {
        ctx.lineTo(pt.x, pt.y + 1);
      }
    } else {
      inTurf = false;
    }
  }
  ctx.stroke();

  ctx.strokeStyle = '#183c26';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  inTurf = false;
  for (let i = 0; i < ovalPoints.length; i++) {
    const pt = ovalPoints[i];
    const pOrigY = (pt.origY !== undefined) ? pt.origY : 1200;
    if (pt.y <= pOrigY + 2.0 && pt.y < 1315 && pt.x >= startX - 20 && pt.x <= endX + 20) {
      if (!inTurf) {
        ctx.moveTo(pt.x, pt.y - 0.6);
        inTurf = true;
      } else {
        ctx.lineTo(pt.x, pt.y - 0.6);
      }
    } else {
      inTurf = false;
    }
  }
  ctx.stroke();

  // Ksiezycowy rim-light na krawedzi trawiastego podloza (czytelna linia chodzenia!)
  ctx.strokeStyle = 'rgba(148, 224, 212, 0.42)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  inTurf = false;
  for (let i = 0; i < ovalPoints.length; i++) {
    const pt = ovalPoints[i];
    const pOrigY = (pt.origY !== undefined) ? pt.origY : 1200;
    if (pt.y <= pOrigY + 2.0 && pt.y < 1315 && pt.x >= startX - 20 && pt.x <= endX + 20) {
      if (!inTurf) {
        ctx.moveTo(pt.x, pt.y - 1.4);
        inTurf = true;
      } else {
        ctx.lineTo(pt.x, pt.y - 1.4);
      }
    } else {
      inTurf = false;
    }
  }
  ctx.stroke();

  const stubbles = [];
  const blades = [];
  const ferns = [];

  for (let x = startX; x <= endX; x += 8.0) {
    const y = getSurfaceYFromPoints(ovalPoints, x);
    const origY = getOrigSurfaceY(x, isL);
    if (y > origY + 2.0 || y > 1315) {
      continue;
    }

    const yL = getSurfaceYFromPoints(ovalPoints, x - 10);
    const yR = getSurfaceYFromPoints(ovalPoints, x + 10);
    const origYL = getOrigSurfaceY(x - 10, isL);
    const origYR = getOrigSurfaceY(x + 10, isL);
    const isNearCraterLip = (yL > origYL + 2.0 || yR > origYR + 2.0);

    if (isNearCraterLip) {
      const stubH = 2.5 + Math.abs(Math.sin(x * 7.7)) * 3.5;
      stubbles.push(x, y, x + (Math.sin(x * 3.1) * 2), y - stubH);
      continue;
    }

    const n1 = Math.sin(x * 12.9898 + (isL ? 0.0 : 42.1)) * 43758.5453;
    const f1 = n1 - Math.floor(n1);
    const n2 = Math.sin(x * 78.233 + (isL ? 1.0 : 53.7)) * 43758.5453;
    const f2 = n2 - Math.floor(n2);
    const n3 = Math.sin(x * 45.164 + (isL ? 2.0 : 64.3)) * 43758.5453;
    const f3 = n3 - Math.floor(n3);

    const bladeH = 8.5 + f1 * 12.5;
    const naturalBend = Math.sin(x * 0.17) * (bladeH * 0.28);
    const lean = (f2 - 0.5) * 5.0;
    const swayX = lean + naturalBend;

    blades.push(x, y, x + swayX, y - bladeH);

    if (f3 > 0.72 && x > minX + 30 && x < maxX - 30) {
      ferns.push({ x, y, f1, f2 });
    }
  }

  if (stubbles.length > 0) {
    ctx.strokeStyle = '#1b130d';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let si = 0; si < stubbles.length; si += 4) {
      ctx.moveTo(stubbles[si], stubbles[si + 1]);
      ctx.lineTo(stubbles[si + 2], stubbles[si + 3]);
    }
    ctx.stroke();
  }

  if (blades.length > 0) {
    ctx.strokeStyle = '#0f2d1c';
    ctx.lineWidth = 1.9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let bi = 0; bi < blades.length; bi += 4) {
      ctx.moveTo(blades[bi], blades[bi + 1]);
      ctx.lineTo(blades[bi + 2], blades[bi + 3]);
    }
    ctx.stroke();

    // Ksiezycowe srebrzysto-szmaragdowe koncowki zdzbel trawy
    ctx.strokeStyle = 'rgba(124, 212, 186, 0.58)';
    ctx.lineWidth = 1.05;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let bi = 0; bi < blades.length; bi += 4) {
      ctx.moveTo(blades[bi] + 0.8, blades[bi + 1] - 2);
      ctx.lineTo(blades[bi + 2] + 0.8, blades[bi + 3] - 1);
    }
    ctx.stroke();
  }

  if (ferns.length > 0) {
    ctx.strokeStyle = '#143822';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    for (let fi = 0; fi < ferns.length; fi++) {
      const fn = ferns[fi];
      const fernH = 15 + fn.f1 * 11;
      const dir = fn.f2 > 0.5 ? 1 : -1;
      const fSway = Math.sin(fn.x * 0.17) * 3.5;
      const endFx = fn.x + (dir * (fernH * 0.65)) + fSway;
      const endFy = fn.y - fernH;
      fn.endFx = endFx;
      fn.endFy = endFy;
      fn.dir = dir;
      fn.fSway = fSway;
      ctx.moveTo(fn.x, fn.y);
      ctx.quadraticCurveTo(fn.x + (dir * (fernH * 0.3)), fn.y - (fernH * 0.6), endFx, endFy);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(92, 186, 148, 0.72)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    for (let fi = 0; fi < ferns.length; fi++) {
      const fn = ferns[fi];
      for (let step = 0.35; step <= 0.9; step += 0.22) {
        const lx = fn.x + (fn.endFx - fn.x) * step;
        const ly = fn.y + (fn.endFy - fn.y) * step;
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx + fn.dir * 6 + fn.fSway * 0.3, ly - 3);
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx - fn.dir * 4 + fn.fSway * 0.3, ly - 2);
      }
    }
    ctx.stroke();
  }

  ctx.restore();
}

const LEFT_RIVER_STONES = [
  { x: 1620, y: 1290, rx: 15, ry: 8.5 },
  { x: 1655, y: 1298, rx: 17, ry: 9.5 },
  { x: 1690, y: 1308, rx: 19, ry: 10.5 },
  { x: 1725, y: 1320, rx: 21, ry: 11.5 },
  { x: 1745, y: 1332, rx: 16, ry: 9 }
];

const RIGHT_RIVER_STONES = [
  { x: 2660, y: 1332, rx: 16, ry: 9 },
  { x: 2685, y: 1320, rx: 20, ry: 11.5 },
  { x: 2720, y: 1308, rx: 18, ry: 10.5 },
  { x: 2755, y: 1298, rx: 17, ry: 9.5 },
  { x: 2790, y: 1290, rx: 15, ry: 8.5 }
];

const STRATA_Y = [1232, 1272, 1314, 1356];

function renderBasaltCliffVectors(targetCtx, isL, ovalPoints) {
  const startX = isL ? 0 : 4400;
  const edgeX = isL ? 1750 : 2650;
  const startY = isL ? ovalPoints[0].y : ovalPoints[ovalPoints.length - 1].y;

  targetCtx.save();
  targetCtx.beginPath();
  targetCtx.moveTo(startX, 1400);
  targetCtx.lineTo(startX, startY);
  if (isL) {
    for (let i = 1; i < ovalPoints.length; i++) {
      targetCtx.lineTo(ovalPoints[i].x, ovalPoints[i].y);
    }
  } else {
    for (let i = ovalPoints.length - 1; i >= 0; i--) {
      targetCtx.lineTo(ovalPoints[i].x, ovalPoints[i].y);
    }
  }
  targetCtx.lineTo(edgeX, 1400);
  targetCtx.closePath();

  // Bogatszy profil skalno-bazaltowy 2.5D (chlodny nocny bazalt -> glebia podloza)
  const cGrad = targetCtx.createLinearGradient(0, 1196, 0, 1400);
  cGrad.addColorStop(0.00, '#16242d');
  cGrad.addColorStop(0.18, '#101b24');
  cGrad.addColorStop(0.54, '#0a1219');
  cGrad.addColorStop(1.00, '#04080c');
  targetCtx.fillStyle = cGrad;
  targetCtx.fill();

  // Fasetowane polki skalne i warstwy geologiczne (2.5D)
  const xMin = isL ? 0 : 2700;
  const xMax = isL ? 1700 : 4400;

  for (let si = 0; si < STRATA_Y.length; si++) {
    const sy = STRATA_Y[si];
    // Ciemna szczelina warstwy
    targetCtx.strokeStyle = 'rgba(4, 8, 12, 0.78)';
    targetCtx.lineWidth = 2.6;
    targetCtx.beginPath();
    targetCtx.moveTo(xMin, sy);
    for (let sx = xMin; sx <= xMax; sx += 75) {
      const wave = Math.sin(sx * 0.015 + sy) * 5.5;
      targetCtx.lineTo(sx, sy + wave);
    }
    targetCtx.stroke();

    // Chlodny fasetowy grzbiet zaraz pod szczelina
    targetCtx.strokeStyle = 'rgba(128, 186, 204, 0.11)';
    targetCtx.lineWidth = 1.2;
    targetCtx.beginPath();
    targetCtx.moveTo(xMin, sy + 2.5);
    for (let sx = xMin; sx <= xMax; sx += 75) {
      const wave = Math.sin(sx * 0.015 + sy) * 5.5;
      targetCtx.lineTo(sx, sy + wave + 2.5);
    }
    targetCtx.stroke();
  }

  // Pionowe ciosy bazaltowe i splywajace korzenie pod linia darni
  targetCtx.strokeStyle = 'rgba(5, 10, 14, 0.72)';
  targetCtx.lineWidth = 1.8;
  targetCtx.beginPath();
  for (let bx = xMin + 45; bx < xMax - 30; bx += 92) {
    const sy = getSurfaceYFromPoints(ovalPoints, bx);
    if (sy > 1300) continue;
    const hCrack = 26 + ((bx * 7) % 34);
    targetCtx.moveTo(bx, sy + 4);
    targetCtx.lineTo(bx + ((bx % 184) === 45 ? 6 : -6), sy + hCrack * 0.55);
    targetCtx.lineTo(bx + 2, sy + hCrack);
  }
  targetCtx.stroke();

  // Zwisajace korzenie dżungli pod gornej krawedzia skarpy
  targetCtx.strokeStyle = '#1b150e';
  targetCtx.lineWidth = 2.2;
  targetCtx.beginPath();
  for (let rx = xMin + 80; rx < xMax - 60; rx += 145) {
    const sy = getSurfaceYFromPoints(ovalPoints, rx);
    if (sy > 1280) continue;
    targetCtx.moveTo(rx, sy + 2);
    targetCtx.quadraticCurveTo(rx + 8, sy + 18, rx - 4, sy + 32);
  }
  targetCtx.stroke();

  drawCraterWalls(targetCtx, ovalPoints);

  // Masywna zardzewiala rura odplywowa wmurowana w betonowa obudowe z krata i struzka wody
  const drainX = isL ? 1516 : 2884;
  const drainY = 1316;
  const outDir = isL ? 1 : -1;
  targetCtx.save();

  // Betonowo-kamienna obudowa przyczolka odplywu z pionowymi zaciekami wilgoci
  targetCtx.fillStyle = '#253134';
  targetCtx.fillRect(drainX - 24, drainY - 20, 48, 40);
  targetCtx.fillStyle = '#334245';
  targetCtx.fillRect(drainX - 26, drainY - 22, 52, 6);
  targetCtx.fillStyle = 'rgba(7, 13, 16, 0.52)';
  targetCtx.fillRect(drainX - 24, drainY + 12, 48, 8);
  // Pionowe slady wilgoci i rdzy na betonie
  targetCtx.fillStyle = 'rgba(6, 14, 18, 0.45)';
  targetCtx.fillRect(drainX - 18, drainY - 14, 4, 34);
  targetCtx.fillRect(drainX + 12, drainY - 14, 5, 34);
  targetCtx.fillStyle = 'rgba(138, 56, 16, 0.42)';
  targetCtx.fillRect(drainX - 20, drainY + 6, 4, 14);
  targetCtx.fillRect(drainX + 16, drainY + 4, 4, 16);
  targetCtx.strokeStyle = '#091014';
  targetCtx.lineWidth = 2.0;
  targetCtx.strokeRect(drainX - 24, drainY - 20, 48, 40);

  // Kute stalowe sruby i mech na gzymsie obudowy
  targetCtx.fillStyle = '#8db4c4';
  targetCtx.fillRect(drainX - 21, drainY - 16, 2.5, 2.5);
  targetCtx.fillRect(drainX + 18.5, drainY - 16, 2.5, 2.5);
  targetCtx.fillStyle = '#1c4723';
  targetCtx.fillRect(drainX - 25, drainY - 23, 50, 4);
  targetCtx.fillStyle = '#377a42';
  targetCtx.fillRect(drainX - 18, drainY - 23, 28, 2);

  // Masywny zardzewialy kolnierz rury + ciemne wnetrze kanalu
  targetCtx.fillStyle = '#202d38';
  targetCtx.strokeStyle = '#080e14';
  targetCtx.lineWidth = 2.4;
  targetCtx.beginPath();
  targetCtx.arc(drainX, drainY + 1, 14.5, 0, Math.PI * 2);
  targetCtx.fill();
  targetCtx.stroke();

  targetCtx.fillStyle = '#03070b';
  targetCtx.beginPath();
  targetCtx.arc(drainX, drainY + 1, 11.2, 0, Math.PI * 2);
  targetCtx.fill();

  // Ciezka pionowa krata stalowa (3 grube prety zamiast cienkiego krzyzyka)
  targetCtx.strokeStyle = '#3c5162';
  targetCtx.lineWidth = 2.4;
  targetCtx.beginPath();
  targetCtx.moveTo(drainX - 5.5, drainY - 9);
  targetCtx.lineTo(drainX - 5.5, drainY + 11);
  targetCtx.moveTo(drainX, drainY - 10);
  targetCtx.lineTo(drainX, drainY + 12);
  targetCtx.moveTo(drainX + 5.5, drainY - 9);
  targetCtx.lineTo(drainX + 5.5, drainY + 11);
  targetCtx.stroke();

  // Zacieki rdzy pod kolnierzem i cienka struzka sciekajacej wody do rzeki
  targetCtx.fillStyle = 'rgba(146, 58, 16, 0.56)';
  targetCtx.fillRect(drainX - 9, drainY + 12, 18, 6);
  targetCtx.strokeStyle = 'rgba(136, 214, 232, 0.42)';
  targetCtx.lineWidth = 2.2;
  targetCtx.beginPath();
  targetCtx.moveTo(drainX + outDir * 2, drainY + 11);
  targetCtx.quadraticCurveTo(drainX + outDir * 14, drainY + 26, drainX + outDir * 26, 1362);
  targetCtx.stroke();
  targetCtx.restore();

  // Mokre glazy rzeczne z chlodnym polyskiem ksiezycowym
  const riverStones = isL ? LEFT_RIVER_STONES : RIGHT_RIVER_STONES;
  targetCtx.save();
  for (let i = 0; i < riverStones.length; i++) {
    const st = riverStones[i];
    targetCtx.fillStyle = '#182630';
    targetCtx.strokeStyle = '#070d12';
    targetCtx.lineWidth = 1.5;
    targetCtx.beginPath();
    targetCtx.ellipse(st.x, st.y, st.rx, st.ry, isL ? 0.1 : -0.1, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.stroke();

    targetCtx.strokeStyle = 'rgba(176, 232, 246, 0.36)';
    targetCtx.lineWidth = 1.2;
    targetCtx.beginPath();
    targetCtx.arc(st.x, st.y - 1.2, st.rx * 0.68, Math.PI * 1.1, Math.PI * 1.9);
    targetCtx.stroke();
  }
  targetCtx.restore();

  // Glowna linia obrysu skarpy
  targetCtx.strokeStyle = '#050a0e';
  targetCtx.lineWidth = 2.5;
  targetCtx.beginPath();
  targetCtx.moveTo(startX, startY);
  if (isL) {
    for (let i = 1; i < ovalPoints.length; i++) targetCtx.lineTo(ovalPoints[i].x, ovalPoints[i].y);
  } else {
    for (let i = ovalPoints.length - 1; i >= 0; i--) targetCtx.lineTo(ovalPoints[i].x, ovalPoints[i].y);
  }
  targetCtx.lineTo(edgeX, 1400);
  targetCtx.stroke();

  drawJungleGrass(targetCtx, ovalPoints, isL, isL ? 0 : 2650, isL ? 1750 : 4400);

  const groundPts = isL ? GROUND_LEFT_POINTS : GROUND_RIGHT_POINTS;
  let poolSeg = [];
  for (let i = 0; i < groundPts.length; i++) {
    const pt = groundPts[i];
    if (pt.y > GROUND_WATER_TABLE_Y) {
      if (poolSeg.length === 0 && i > 0) {
        const prev = groundPts[i - 1];
        const frac = (GROUND_WATER_TABLE_Y - prev.y) / (pt.y - prev.y);
        poolSeg.push({ x: prev.x + (pt.x - prev.x) * frac, y: GROUND_WATER_TABLE_Y });
      }
      poolSeg.push(pt);
    } else if (poolSeg.length > 0) {
      const prev = poolSeg[poolSeg.length - 1];
      const frac = (GROUND_WATER_TABLE_Y - prev.y) / (pt.y - prev.y);
      poolSeg.push({ x: prev.x + (pt.x - prev.x) * frac, y: GROUND_WATER_TABLE_Y });
      drawGroundwaterPool(targetCtx, poolSeg);
      poolSeg = [];
    }
  }
  if (poolSeg.length > 0) {
    drawGroundwaterPool(targetCtx, poolSeg);
  }

  targetCtx.restore();
}

function ensureCliffCaches(leftOval, rightOval) {
  if (typeof document === 'undefined') return;
  if (!_leftCliffCache) {
    _leftCliffCache = document.createElement('canvas');
    _leftCliffCache.width = 1760;
    _leftCliffCache.height = 250;
  }
  if (!_rightCliffCache) {
    _rightCliffCache = document.createElement('canvas');
    _rightCliffCache.width = 1760;
    _rightCliffCache.height = 250;
  }

  if (isArena3CliffDirty()) {
    const lCtx = _leftCliffCache.getContext('2d');
    if (lCtx) {
      lCtx.clearRect(0, 0, 1760, 250);
      lCtx.save();
      lCtx.translate(0, -1165);
      renderBasaltCliffVectors(lCtx, true, leftOval);
      lCtx.restore();
    }

    const rCtx = _rightCliffCache.getContext('2d');
    if (rCtx) {
      rCtx.clearRect(0, 0, 1760, 250);
      rCtx.save();
      rCtx.translate(-2640, -1165);
      renderBasaltCliffVectors(rCtx, false, rightOval);
      rCtx.restore();
    }

    setArena3CliffDirty(false);
  }
}

export function drawBasaltRiverCliff(ctx, isLeft, ovalPoints, leftOvalPoints, rightOvalPoints) {
  ensureCliffCaches(leftOvalPoints, rightOvalPoints);

  if (isLeft && _leftCliffCache) {
    ctx.drawImage(_leftCliffCache, 0, 1165);
  } else if (!isLeft && _rightCliffCache) {
    ctx.drawImage(_rightCliffCache, 2640, 1165);
  } else {
    renderBasaltCliffVectors(ctx, isLeft, ovalPoints);
  }
}

/**
 * Pre-baked nakladka naturalnego polaczenia obu brzegow z rzeka (rysowana PO rzece):
 * betonowo-stalowe przyczolki ze sladami wilgoci, mokre omszale glazy, zwisajace
 * korzenie oraz kepy trzcin i paproci lekko nachodzace na krawedz tafli wody.
 * Calkowicie likwiduje ostre pionowe 90-stopniowe odciecie wody od brzegow!
 */
function buildShorelineCapCanvas(isLeft) {
  if (typeof document === 'undefined') return null;
  const w = 270;
  const h = 150;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const baseX = isLeft ? 1520 : 2610;
  const baseY = 1255;
  const lx = (wx) => wx - baseX;
  const ly = (wy) => wy - baseY;

  ctx.save();

  // 1. Betonowo-stalowy przyczolek oporowy na zejsciu skarpy ku rzece
  const abX = isLeft ? 1564 : 2786;
  const abY = 1292;
  ctx.fillStyle = '#243034';
  ctx.beginPath();
  if (isLeft) {
    ctx.moveTo(lx(abX), ly(abY));
    ctx.lineTo(lx(abX + 54), ly(abY + 10));
    ctx.lineTo(lx(abX + 68), ly(abY + 62));
    ctx.lineTo(lx(abX - 6), ly(abY + 62));
  } else {
    ctx.moveTo(lx(abX + 50), ly(abY));
    ctx.lineTo(lx(abX - 4), ly(abY + 10));
    ctx.lineTo(lx(abX - 18), ly(abY + 62));
    ctx.lineTo(lx(abX + 56), ly(abY + 62));
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#081014';
  ctx.lineWidth = 2.0;
  ctx.stroke();

  // Pionowe slady wilgoci i stalowe klamry na przyczolku
  ctx.fillStyle = 'rgba(5, 13, 18, 0.50)';
  ctx.fillRect(lx(abX + 8), ly(abY + 10), 6, 48);
  ctx.fillRect(lx(abX + 26), ly(abY + 12), 8, 46);
  ctx.fillStyle = '#1e2c3a';
  ctx.fillRect(lx(abX + 4), ly(abY + 16), 40, 6);
  ctx.fillStyle = 'rgba(154, 62, 16, 0.50)';
  ctx.fillRect(lx(abX + 10), ly(abY + 22), 3, 12);
  ctx.fillRect(lx(abX + 34), ly(abY + 22), 3, 14);

  // 2. Wielowarstwowe ciemne mokre glazy porośnięte mchem nachodzace na krawedz wody
  const boulders = isLeft
    ? [
        { x: 1588, y: 1304, rx: 24, ry: 13, rot: 0.14 },
        { x: 1622, y: 1312, rx: 28, ry: 15, rot: 0.20 },
        { x: 1662, y: 1322, rx: 24, ry: 13, rot: 0.16 },
        { x: 1700, y: 1334, rx: 22, ry: 12, rot: 0.12 },
        { x: 1602, y: 1338, rx: 32, ry: 17, rot: 0.08 },
        { x: 1646, y: 1352, rx: 30, ry: 16, rot: 0.10 }
      ]
    : [
        { x: 2812, y: 1304, rx: 24, ry: 13, rot: -0.14 },
        { x: 2778, y: 1312, rx: 28, ry: 15, rot: -0.20 },
        { x: 2738, y: 1322, rx: 24, ry: 13, rot: -0.16 },
        { x: 2700, y: 1334, rx: 22, ry: 12, rot: -0.12 },
        { x: 2798, y: 1338, rx: 32, ry: 17, rot: -0.08 },
        { x: 2754, y: 1352, rx: 30, ry: 16, rot: -0.10 }
      ];

  for (let i = 0; i < boulders.length; i++) {
    const b = boulders[i];
    const bx = lx(b.x);
    const by = ly(b.y);

    ctx.fillStyle = (i % 2 === 0) ? '#15222a' : '#1b2b32';
    ctx.strokeStyle = '#060c10';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(bx, by, b.rx, b.ry, b.rot, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Mokry blysk ksiezycowy na gornej krawedzi glazu
    ctx.strokeStyle = 'rgba(154, 218, 232, 0.30)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(bx, by - 1, b.rx * 0.62, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    // Mech na wyzszych glazach nad lustrem wody
    if (b.y <= 1324) {
      ctx.fillStyle = '#1d4d27';
      ctx.beginPath();
      ctx.ellipse(bx - 2, by - b.ry * 0.55, b.rx * 0.58, 3.8, b.rot, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3b7f46';
      ctx.fillRect(bx - b.rx * 0.35, by - b.ry * 0.68, b.rx * 0.52, 1.8);
    }
  }

  // 3. Zwisajace korzenie ze skarpy nad mokrymi glazami
  ctx.strokeStyle = '#1b140d';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  const rootXs = isLeft ? [1560, 1582, 1606] : [2840, 2818, 2794];
  const rDir = isLeft ? 1 : -1;
  for (let i = 0; i < rootXs.length; i++) {
    const rx = lx(rootXs[i]);
    const ry = ly(1288 + i * 5);
    ctx.moveTo(rx, ry);
    ctx.quadraticCurveTo(rx + rDir * 12, ry + 18, rx + rDir * (18 + i * 4), ry + 32);
  }
  ctx.stroke();

  // 4. Kepy trzcin i paproci lekko nachodzace na krawedz tafli wody
  const reedXs = isLeft ? [1574, 1594, 1612, 1632, 1650] : [2826, 2806, 2788, 2768, 2750];
  for (let i = 0; i < reedXs.length; i++) {
    const rx = lx(reedXs[i]);
    const ry = ly(1296 + i * 4);
    const lean = rDir * (5 + (i % 3) * 4);
    const reedH = 22 + (i % 3) * 9;

    ctx.strokeStyle = '#0f2f1c';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(rx, ry + 4);
    ctx.quadraticCurveTo(rx + lean * 0.4, ry - reedH * 0.5, rx + lean, ry - reedH);
    ctx.moveTo(rx + rDir * 4, ry + 5);
    ctx.quadraticCurveTo(rx + rDir * 4 + lean * 0.6, ry - reedH * 0.35, rx + rDir * 4 + lean * 1.15, ry - reedH * 0.78);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(116, 206, 178, 0.44)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(rx + lean * 0.5, ry - reedH * 0.55);
    ctx.lineTo(rx + lean, ry - reedH);
    ctx.stroke();
  }

  // 5. Delikatna piana obmywajaca kamienie na linii styku z woda (alpha ~0.28)
  ctx.strokeStyle = 'rgba(192, 238, 248, 0.28)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  if (isLeft) {
    ctx.moveTo(lx(1584), ly(1303));
    ctx.quadraticCurveTo(lx(1624), ly(1307), lx(1668), ly(1304));
  } else {
    ctx.moveTo(lx(2816), ly(1303));
    ctx.quadraticCurveTo(lx(2776), ly(1307), lx(2732), ly(1304));
  }
  ctx.stroke();

  ctx.restore();
  return c;
}

export function drawShorelineEmbankmentCaps(ctx, camL, camR) {
  if (typeof document === 'undefined') return;
  if (camL < 1800 && camR > 1500) {
    if (!_leftShoreCapCache) _leftShoreCapCache = buildShorelineCapCanvas(true);
    if (_leftShoreCapCache) ctx.drawImage(_leftShoreCapCache, 1520, 1255);
  }
  if (camL < 2900 && camR > 2600) {
    if (!_rightShoreCapCache) _rightShoreCapCache = buildShorelineCapCanvas(false);
    if (_rightShoreCapCache) ctx.drawImage(_rightShoreCapCache, 2610, 1255);
  }
}

export function resetTerrainRenderCache() {
  _leftCliffCache = null;
  _rightCliffCache = null;
  _leftShoreCapCache = null;
  _rightShoreCapCache = null;
  _cachedLeftOvalPoints = null;
  _cachedRightOvalPoints = null;
  _cachedPoolGrad = null;
  resetWaterRenderCache();
}
