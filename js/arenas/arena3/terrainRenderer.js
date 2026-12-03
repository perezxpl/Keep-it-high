// =============================================================================
// ARENAS/ARENA3/TERRAINRENDERER.JS - Klify bazaltowe, kratery, trawa i rzeka
// =============================================================================

import {
  animTime,
  WATER_RIPPLES,
  GROUND_LEFT_POINTS,
  GROUND_RIGHT_POINTS,
  LEFT_OVAL_POINTS,
  RIGHT_OVAL_POINTS,
  GROUND_WATER_TABLE_Y,
  GROUND_BEDROCK_Y,
  isArena3CliffDirty,
  setArena3CliffDirty
} from './state.js';

let _cachedShoreGrad = null;
let _cachedDeepAbyssGrad = null;
let _cachedSurfGrad = null;
let _cachedPoolGrad = null;

let _leftCliffCache = null;
let _rightCliffCache = null;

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
    _cachedPoolGrad.addColorStop(0, 'rgba(10, 42, 48, 0.88)');
    _cachedPoolGrad.addColorStop(1, 'rgba(4, 18, 22, 0.98)');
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

  ctx.strokeStyle = 'rgba(125, 215, 235, 0.75)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(xStart, GROUND_WATER_TABLE_Y);
  ctx.lineTo(xEnd, GROUND_WATER_TABLE_Y);
  ctx.stroke();

  ctx.fillStyle = '#0a1012';
  ctx.fillRect(xStart - 1, GROUND_WATER_TABLE_Y - 1, 3, 3);
  ctx.fillRect(xEnd - 2, GROUND_WATER_TABLE_Y - 1, 3, 3);

  ctx.restore();
}

function renderCraterSegment(ctx, seg) {
  if (seg.length < 2) return;
  ctx.save();

  ctx.strokeStyle = 'rgba(5, 7, 10, 0.95)';
  ctx.lineWidth = 7.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(seg[0].x, seg[0].y);
  for (let i = 1; i < seg.length; i++) {
    ctx.lineTo(seg[i].x, seg[i].y);
  }
  ctx.stroke();

  ctx.strokeStyle = '#151c24';
  ctx.lineWidth = 4.0;
  ctx.beginPath();
  ctx.moveTo(seg[0].x, seg[0].y);
  for (let i = 1; i < seg.length; i++) {
    ctx.lineTo(seg[i].x, seg[i].y);
  }
  ctx.stroke();

  ctx.strokeStyle = '#273444';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(seg[0].x, seg[0].y + 1);
  for (let i = 1; i < seg.length; i++) {
    const pt = seg[i];
    const jag = ((i % 2 === 0) ? 1.8 : -1.2);
    ctx.lineTo(pt.x, pt.y + 1 + jag);
  }
  ctx.stroke();

  ctx.fillStyle = '#0a0f15';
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
  ctx.fillStyle = 'rgba(15, 10, 5, 0.85)';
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

  ctx.strokeStyle = '#0a160d';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  let inTurf = false;
  for (let i = 0; i < ovalPoints.length; i++) {
    const pt = ovalPoints[i];
    const pOrigY = (pt.origY !== undefined) ? pt.origY : 1200;
    if (pt.y <= pOrigY + 2.0 && pt.y < 1315 && pt.x >= startX - 20 && pt.x <= endX + 20) {
      if (!inTurf) {
        ctx.moveTo(pt.x, pt.y);
        inTurf = true;
      } else {
        ctx.lineTo(pt.x, pt.y);
      }
    } else {
      inTurf = false;
    }
  }
  ctx.stroke();

  ctx.strokeStyle = '#142d1b';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  inTurf = false;
  for (let i = 0; i < ovalPoints.length; i++) {
    const pt = ovalPoints[i];
    const pOrigY = (pt.origY !== undefined) ? pt.origY : 1200;
    if (pt.y <= pOrigY + 2.0 && pt.y < 1315 && pt.x >= startX - 20 && pt.x <= endX + 20) {
      if (!inTurf) {
        ctx.moveTo(pt.x, pt.y - 1);
        inTurf = true;
      } else {
        ctx.lineTo(pt.x, pt.y - 1);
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

    const bladeH = 9.0 + f1 * 13.0;
    const naturalBend = Math.sin(x * 0.17) * (bladeH * 0.28);
    const lean = (f2 - 0.5) * 5.0;
    const swayX = lean + naturalBend;

    blades.push(x, y, x + swayX, y - bladeH);

    if (f3 > 0.74 && x > minX + 30 && x < maxX - 30) {
      ferns.push({ x, y, f1, f2 });
    }
  }

  if (stubbles.length > 0) {
    ctx.strokeStyle = '#1e140d';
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
    ctx.strokeStyle = '#112f18';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let bi = 0; bi < blades.length; bi += 4) {
      ctx.moveTo(blades[bi], blades[bi + 1]);
      ctx.lineTo(blades[bi + 2], blades[bi + 3]);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(126, 212, 146, 0.70)';
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let bi = 0; bi < blades.length; bi += 4) {
      ctx.moveTo(blades[bi] + 0.8, blades[bi + 1] - 2);
      ctx.lineTo(blades[bi + 2] + 0.8, blades[bi + 3] - 1);
    }
    ctx.stroke();
  }

  if (ferns.length > 0) {
    ctx.strokeStyle = '#173c1f';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    for (let fi = 0; fi < ferns.length; fi++) {
      const fn = ferns[fi];
      const fernH = 15 + fn.f1 * 10;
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

    ctx.strokeStyle = 'rgba(82, 168, 102, 0.85)';
    ctx.lineWidth = 1.3;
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
  { x: 1620, y: 1290, rx: 14, ry: 8 },
  { x: 1655, y: 1298, rx: 16, ry: 9 },
  { x: 1690, y: 1308, rx: 18, ry: 10 },
  { x: 1725, y: 1320, rx: 20, ry: 11 },
  { x: 1745, y: 1332, rx: 15, ry: 9 }
];

const RIGHT_RIVER_STONES = [
  { x: 2660, y: 1332, rx: 15, ry: 9 },
  { x: 2685, y: 1320, rx: 19, ry: 11 },
  { x: 2720, y: 1308, rx: 17, ry: 10 },
  { x: 2755, y: 1298, rx: 16, ry: 9 },
  { x: 2790, y: 1290, rx: 14, ry: 8 }
];

const STRATA_Y = [1235, 1275, 1315, 1355];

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

  const cGrad = targetCtx.createLinearGradient(0, 1200, 0, 1400);
  cGrad.addColorStop(0.00, '#131c26');
  cGrad.addColorStop(0.20, '#0e161f');
  cGrad.addColorStop(0.55, '#090e13');
  cGrad.addColorStop(1.00, '#04070a');
  targetCtx.fillStyle = cGrad;
  targetCtx.fill();

  targetCtx.strokeStyle = 'rgba(4, 7, 10, 0.70)';
  targetCtx.lineWidth = 2.4;
  for (let si = 0; si < STRATA_Y.length; si++) {
    const sy = STRATA_Y[si];
    targetCtx.beginPath();
    const x0 = isL ? 0 : 2700;
    const x1 = isL ? 1700 : 4400;
    targetCtx.moveTo(x0, sy);
    for (let sx = x0; sx <= x1; sx += 80) {
      const wave = Math.sin(sx * 0.015 + sy) * 5;
      targetCtx.lineTo(sx, sy + wave);
    }
    targetCtx.stroke();
  }

  drawCraterWalls(targetCtx, ovalPoints);

  const drainX = isL ? 1520 : 2880;
  const drainY = 1310;
  targetCtx.save();
  targetCtx.fillStyle = '#1e293b';
  targetCtx.strokeStyle = '#0f172a';
  targetCtx.lineWidth = 2.5;
  targetCtx.beginPath();
  targetCtx.arc(drainX, drainY, 15, 0, Math.PI * 2);
  targetCtx.fill();
  targetCtx.stroke();

  targetCtx.fillStyle = '#020408';
  targetCtx.beginPath();
  targetCtx.arc(drainX, drainY, 11, 0, Math.PI * 2);
  targetCtx.fill();

  targetCtx.strokeStyle = '#475569';
  targetCtx.lineWidth = 1.8;
  targetCtx.beginPath();
  targetCtx.moveTo(drainX - 11, drainY);
  targetCtx.lineTo(drainX + 11, drainY);
  targetCtx.moveTo(drainX, drainY - 11);
  targetCtx.lineTo(drainX, drainY + 11);
  targetCtx.stroke();

  targetCtx.fillStyle = '#94a3b8';
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 3) {
    targetCtx.fillRect(drainX + Math.cos(a) * 13 - 1, drainY + Math.sin(a) * 13 - 1, 2, 2);
  }

  targetCtx.strokeStyle = 'rgba(30, 80, 115, 0.40)';
  targetCtx.lineWidth = 2.2;
  targetCtx.beginPath();
  targetCtx.moveTo(drainX, drainY + 11);
  targetCtx.quadraticCurveTo(drainX + (isL ? 8 : -8), drainY + 25, drainX + (isL ? 15 : -15), 1345);
  targetCtx.stroke();
  targetCtx.restore();

  const riverStones = isL ? LEFT_RIVER_STONES : RIGHT_RIVER_STONES;
  targetCtx.save();
  for (let i = 0; i < riverStones.length; i++) {
    const st = riverStones[i];
    targetCtx.fillStyle = '#16202b';
    targetCtx.strokeStyle = '#090e14';
    targetCtx.lineWidth = 1.4;
    targetCtx.beginPath();
    targetCtx.ellipse(st.x, st.y, st.rx, st.ry, isL ? 0.1 : -0.1, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.stroke();

    targetCtx.strokeStyle = 'rgba(186, 230, 253, 0.25)';
    targetCtx.lineWidth = 1.0;
    targetCtx.beginPath();
    targetCtx.arc(st.x, st.y - 1, st.rx * 0.65, Math.PI * 1.1, Math.PI * 1.9);
    targetCtx.stroke();
  }
  targetCtx.restore();

  targetCtx.strokeStyle = '#05080c';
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

export function drawRiverWaterZone(ctx, camL, camR) {
  if (camL >= 2850 || camR <= 1550) return;

  if (!_cachedShoreGrad) {
    _cachedShoreGrad = ctx.createLinearGradient(1600, 1300, 1600, 1400);
    _cachedShoreGrad.addColorStop(0.0, 'rgba(28, 120, 180, 0.70)');
    _cachedShoreGrad.addColorStop(0.5, 'rgba(16, 85, 145, 0.82)');
    _cachedShoreGrad.addColorStop(1.0, 'rgba(8, 48, 92, 0.90)');

    _cachedDeepAbyssGrad = ctx.createLinearGradient(2200, 1315, 2200, 1400);
    _cachedDeepAbyssGrad.addColorStop(0.0, 'rgba(12, 55, 95, 0.75)');
    _cachedDeepAbyssGrad.addColorStop(0.3, 'rgba(6, 32, 65, 0.92)');
    _cachedDeepAbyssGrad.addColorStop(1.0, 'rgba(3, 14, 34, 0.98)');

    _cachedSurfGrad = ctx.createLinearGradient(1600, 1292, 1600, 1340);
    _cachedSurfGrad.addColorStop(0.0, 'rgba(96, 210, 255, 0.92)');
    _cachedSurfGrad.addColorStop(0.4, 'rgba(32, 150, 220, 0.75)');
    _cachedSurfGrad.addColorStop(1.0, 'rgba(16, 90, 160, 0.50)');
  }

  ctx.fillStyle = _cachedShoreGrad;
  ctx.fillRect(1600, 1300, 1200, 100);

  ctx.fillStyle = _cachedDeepAbyssGrad;
  ctx.fillRect(1750, 1315, 900, 85);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(1600, 1300);
  const waveStep = 30;
  for (let wx = 1600; wx <= 2800; wx += waveStep) {
    const wave1 = Math.sin((wx * 0.022) + animTime * 2.8) * 5.5;
    const wave2 = Math.cos((wx * 0.011) - animTime * 1.9) * 3.5;
    ctx.lineTo(wx, 1300 + wave1 + wave2);
  }
  ctx.lineTo(2800, 1400);
  ctx.lineTo(1600, 1400);
  ctx.closePath();

  ctx.fillStyle = _cachedSurfGrad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(200, 245, 255, 0.85)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (let wx = 1630; wx < 2770; wx += 95) {
    const wy = 1300 + Math.sin((wx * 0.022) + animTime * 2.8) * 5.5;
    ctx.moveTo(wx, wy);
    ctx.lineTo(wx + 45, wy - 1);
  }
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.beginPath();
  for (let i = 0; i < WATER_RIPPLES.length; i++) {
    const rip = WATER_RIPPLES[i];
    const ry = rip.y + Math.sin(animTime * 2 + rip.phase) * 6;
    ctx.moveTo(rip.x + rip.r, ry);
    ctx.arc(rip.x, ry, rip.r, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.font = 'bold 20px monospace';
  ctx.fillStyle = 'rgba(239, 68, 68, 0.50)';
  ctx.textAlign = 'center';
  ctx.fillText('GŁĘBIA RZEKI (ŚMIERTELNA)', 2200, 1370);
  ctx.restore();
}

let _cachedCliffExtGrad = null;

function drawOuterCliffExtension(ctx, x0, x1, bottomY) {
  if (x1 <= x0) return;
  if (!_cachedCliffExtGrad) {
    _cachedCliffExtGrad = ctx.createLinearGradient(0, 1200, 0, 1400);
    _cachedCliffExtGrad.addColorStop(0.00, '#131c26');
    _cachedCliffExtGrad.addColorStop(0.20, '#0e161f');
    _cachedCliffExtGrad.addColorStop(0.55, '#090e13');
    _cachedCliffExtGrad.addColorStop(1.00, '#04070a');
  }
  const midBottom = Math.min(1400, bottomY);
  if (midBottom > 1200) {
    ctx.fillStyle = _cachedCliffExtGrad;
    ctx.fillRect(x0, 1200, x1 - x0, midBottom - 1200);
  }
  if (bottomY > 1400) {
    ctx.fillStyle = '#04070a';
    ctx.fillRect(x0, 1400, x1 - x0, bottomY - 1400);
  }

  // Ciagla warstwa murawy na poziomie gruntu Y = 1200
  ctx.strokeStyle = '#0a160d';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(x0, 1200);
  ctx.lineTo(x1, 1200);
  ctx.stroke();

  ctx.strokeStyle = '#142d1b';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x0, 1199);
  ctx.lineTo(x1, 1199);
  ctx.stroke();
}

/**
 * Wypelnia krawedzie poza 0..4400 oraz ponizej Y = 1400 przy mobilnym overscrollu kamery.
 */
export function drawArena3EdgeOverscroll(ctx, camL, camR, camB) {
  const bottomY = Math.max(1450, Math.ceil(camB || 1450));
  ctx.save();

  if (camL < 2) {
    drawOuterCliffExtension(ctx, Math.floor(camL - 60), 2, bottomY);
    // Dyskretny bazaltowy slupek graniczny przy X = 0
    ctx.fillStyle = '#141d26';
    ctx.fillRect(-14, 1142, 14, 58);
    ctx.fillStyle = '#263342';
    ctx.fillRect(-2, 1142, 2, 58);
  }

  if (camR > 4398) {
    drawOuterCliffExtension(ctx, 4398, Math.ceil(camR + 60), bottomY);
    // Dyskretny bazaltowy slupek graniczny przy X = 4400
    ctx.fillStyle = '#141d26';
    ctx.fillRect(4400, 1142, 14, 58);
    ctx.fillStyle = '#263342';
    ctx.fillRect(4400, 1142, 2, 58);
  }

  if (bottomY > 1400) {
    // Przedluzenie glebi skalnej pod lewym i prawym brzegiem
    if (camL < 1750) {
      const lStart = Math.max(0, Math.floor(camL));
      const lEnd = Math.min(1750, Math.ceil(camR));
      if (lEnd > lStart) {
        ctx.fillStyle = '#04070a';
        ctx.fillRect(lStart, 1399, lEnd - lStart, bottomY - 1399);
      }
    }
    if (camR > 2650) {
      const rStart = Math.max(2650, Math.floor(camL));
      const rEnd = Math.min(4400, Math.ceil(camR));
      if (rEnd > rStart) {
        ctx.fillStyle = '#04070a';
        ctx.fillRect(rStart, 1399, rEnd - rStart, bottomY - 1399);
      }
    }
    // Przedluzenie glebi wody pod rzeka (X: 1600..2800)
    const wStart = Math.max(1600, Math.floor(camL));
    const wEnd = Math.min(2800, Math.ceil(camR));
    if (wEnd > wStart) {
      ctx.fillStyle = 'rgba(3, 14, 34, 0.98)';
      ctx.fillRect(wStart, 1399, wEnd - wStart, bottomY - 1399);
    }
  }

  ctx.restore();
}

export function resetTerrainRenderCache() {
  _leftCliffCache = null;
  _rightCliffCache = null;
  _cachedLeftOvalPoints = null;
  _cachedRightOvalPoints = null;
  _cachedCliffExtGrad = null;
}
