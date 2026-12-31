// =========================================================================
// ARENAS/ARENA4/COREROCKSHATTER.JS - ORGANICZNE CIECIE SKALY NA 3 KAWALKI
// Czysty modul-lisc (0 importow, 0 cykli DAG). ZERO EMOJIS.
//
// Jednorazowo wypieka (poza petla draw()):
// - 3 poszarpane linie pekniec z przesunietego epicentrum (nieregularne katy,
//   7-10 odcinkow na szczeline, asymetryczny midpoint displacement + zeby)
// - 3 zazebiajace sie jak puzzle offscreen canvasy (shards[0..2]) z ciemnym
//   rantem skalnym wzdluz wewnetrznych krawedzi przelomu
// - osobny sprite zarzacych sie szczelin (crackGlowCanvas)
// - miekki pre-baked sprite poswiaty rdzenia (coreGlowCanvas, 0 gradientow!)
// Bezpieczny fallback dla headless Node / mock-canvasu (zwrot samej geometrii).
// =========================================================================

// Single 1:1 swap point for a future dedicated standalone core-rock sprite
// (e.g. PNG/WebP matching the planetoid art style).
// When replacing with a standalone single-image sprite, set CORE_ROCK_SPRITE_CROP = null.
export const CORE_ROCK_SPRITE_PATH = 'assets/arena4/debris_rocks_sheet.webp';
export const CORE_ROCK_SPRITE_CROP = Object.freeze({ col: 0, row: 0, cols: 4, rows: 2 });

export const CORE_ROCK_DEFAULT_SIZE = 256;
export const CORE_ROCK_DEFAULT_SEED = 4091;
export const CORE_ROCK_GLOW_SIZE = 128;

const BASE_ANGULAR_GAPS_DEG = [102, 134, 124];
const TWO_PI = Math.PI * 2;
const DEG_TO_RAD = Math.PI / 180;

function createSeededRng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pointToSegmentPerpDistance(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return Math.hypot(px - x1, py - y1);
  return Math.abs((px - x1) * dy - (py - y1) * dx) / len;
}

function buildJaggedCrackPolyline(epicenter, angle, outerRadius, segmentCount, rng) {
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  const perpX = -dirY;
  const perpY = dirX;

  const endX = epicenter.x + dirX * outerRadius;
  const endY = epicenter.y + dirY * outerRadius;

  // Deterministic midpoint displacement values across segmentCount intervals
  const offsets = new Array(segmentCount + 1);
  offsets[0] = 0;
  offsets[segmentCount] = (rng() - 0.5) * outerRadius * 0.08;

  // Coarse midpoint anchors first (creates natural macro bend away from straight line)
  const midIdx = Math.floor(segmentCount * 0.5);
  const macroSign = rng() < 0.5 ? 1 : -1;
  const macroAmp = outerRadius * (0.095 + rng() * 0.06); // ~9.5-15.5% of radius
  offsets[midIdx] = macroSign * macroAmp;

  // Recursive-style 2-pass subdivision offset + asymmetric sharp rock teeth
  const q1 = Math.max(1, Math.floor(midIdx * 0.5));
  const q3 = Math.min(segmentCount - 1, Math.floor((midIdx + segmentCount) * 0.5));
  if (q1 > 0 && q1 < midIdx) {
    const toothSign = rng() < 0.72 ? -macroSign : macroSign;
    offsets[q1] = (offsets[0] + offsets[midIdx]) * 0.5 + toothSign * outerRadius * (0.08 + rng() * 0.06);
  }
  if (q3 > midIdx && q3 < segmentCount) {
    const toothSign = rng() < 0.72 ? -macroSign : macroSign;
    offsets[q3] = (offsets[midIdx] + offsets[segmentCount]) * 0.5 + toothSign * outerRadius * (0.085 + rng() * 0.065);
  }

  for (let i = 1; i < segmentCount; i++) {
    if (offsets[i] !== undefined) continue;
    // Interpolate neighbors
    let prev = i - 1;
    while (prev > 0 && offsets[prev] === undefined) prev--;
    let next = i + 1;
    while (next < segmentCount && offsets[next] === undefined) next++;
    const localT = (i - prev) / Math.max(1, next - prev);
    const interp = offsets[prev] + (offsets[next] - offsets[prev]) * localT;
    const jagSign = ((i & 1) === 0 ? 1 : -1) * (rng() < 0.35 ? -1 : 1);
    const jagAmp = outerRadius * (0.055 + rng() * 0.085); // sharp local tooth
    let v = interp + jagSign * jagAmp;
    // Clamp offset within +/- 16% of radius so shards remain physically plausible
    const maxOff = outerRadius * 0.16;
    if (v > maxOff) v = maxOff;
    if (v < -maxOff) v = -maxOff;
    offsets[i] = v;
  }

  const pts = new Array(segmentCount + 1);
  let maxDeviation = 0;
  for (let i = 0; i <= segmentCount; i++) {
    const frac = i / segmentCount;
    // Slight longitudinal jitter on interior vertices for organic rock step lengths
    const jitterAlong = (i === 0 || i === segmentCount) ? 0 : (rng() - 0.5) * (outerRadius / segmentCount) * 0.34;
    const dist = Math.max(0, frac * outerRadius + jitterAlong);
    const px = epicenter.x + dirX * dist + perpX * offsets[i];
    const py = epicenter.y + dirY * dist + perpY * offsets[i];
    pts[i] = { x: px, y: py };
    if (i > 0 && i < segmentCount) {
      const dev = pointToSegmentPerpDistance(px, py, epicenter.x, epicenter.y, endX, endY);
      if (dev > maxDeviation) maxDeviation = dev;
    }
  }

  return {
    angle,
    endAngle: Math.atan2(pts[segmentCount].y - epicenter.y, pts[segmentCount].x - epicenter.x),
    segmentCount,
    maxDeviation,
    points: pts
  };
}

/**
 * Generates deterministic organic fracture geometry for splitting one square rock sprite
 * into 3 interlocking jagged shards (zero straight-line "pizza slice" cuts).
 * Pure math — safe in headless Node with no DOM/Canvas.
 */
export function generateCoreRockFractureGeometry(size = CORE_ROCK_DEFAULT_SIZE, seed = CORE_ROCK_DEFAULT_SEED) {
  const safeSize = (typeof size === 'number' && size > 32) ? size : CORE_ROCK_DEFAULT_SIZE;
  const half = safeSize * 0.5;
  const rng = createSeededRng(seed);

  // 1. Epicenter shifted from geometric center by 6-10% of sprite size
  const epiOffsetMag = safeSize * (0.06 + rng() * 0.04);
  const epiOffsetAng = rng() * TWO_PI;
  const epicenter = {
    x: half + Math.cos(epiOffsetAng) * epiOffsetMag,
    y: half + Math.sin(epiOffsetAng) * epiOffsetMag
  };

  // 2. Irregular angular gaps around ~102 / 134 / 124 deg (never equal 120 deg)
  const rawGaps = [
    BASE_ANGULAR_GAPS_DEG[0] + (rng() - 0.5) * 6,
    BASE_ANGULAR_GAPS_DEG[1] + (rng() - 0.5) * 6,
    BASE_ANGULAR_GAPS_DEG[2] + (rng() - 0.5) * 6
  ];
  const rawSum = rawGaps[0] + rawGaps[1] + rawGaps[2];
  const scale = 360 / rawSum;
  const gapsDeg = [
    rawGaps[0] * scale,
    rawGaps[1] * scale,
    rawGaps[2] * scale
  ];
  // Guarantee clear asymmetry away from 120 deg
  const gapSpreadDeg = Math.max(gapsDeg[0], gapsDeg[1], gapsDeg[2]) - Math.min(gapsDeg[0], gapsDeg[1], gapsDeg[2]);
  if (gapSpreadDeg < 14) {
    gapsDeg[0] = 102;
    gapsDeg[1] = 134;
    gapsDeg[2] = 124;
  }

  const baseAngle = rng() * TWO_PI;
  const angles = [
    baseAngle,
    baseAngle + gapsDeg[0] * DEG_TO_RAD,
    baseAngle + (gapsDeg[0] + gapsDeg[1]) * DEG_TO_RAD
  ];

  // 3. Build 3 jagged rock fracture polylines (7-10 segments each)
  const crackReach = safeSize * 0.62;
  const outerClipR = safeSize * 0.88;
  const cracks = new Array(3);
  for (let k = 0; k < 3; k++) {
    const segCount = 8 + Math.floor(rng() * 3); // 8, 9, or 10 segments (>= 7)
    cracks[k] = buildJaggedCrackPolyline(epicenter, angles[k], crackReach, segCount, rng);
  }

  // 4. Build 3 interlocking shard polygons sharing exact crack vertex objects
  const shards = new Array(3);
  const spinBaseSign = rng() < 0.5 ? 1 : -1;
  for (let k = 0; k < 3; k++) {
    const nextK = (k + 1) % 3;
    const crackA = cracks[k];
    const crackB = cracks[nextK];
    const ptsA = crackA.points;
    const ptsB = crackB.points;

    const clipPolygon = [];
    // Epicenter -> crackA outward
    for (let i = 0; i < ptsA.length; i++) {
      clipPolygon.push(ptsA[i]);
    }
    // Outer margin arc sweeping CCW from crackA end to crackB end (prevents clipping rock corners)
    const aStart = crackA.endAngle;
    let aEnd = crackB.endAngle;
    while (aEnd <= aStart) aEnd += TWO_PI;
    const arcSteps = 6;
    for (let s = 0; s <= arcSteps; s++) {
      const a = aStart + (aEnd - aStart) * (s / arcSteps);
      clipPolygon.push({
        x: epicenter.x + Math.cos(a) * outerClipR,
        y: epicenter.y + Math.sin(a) * outerClipR
      });
    }
    // crackB reversed back toward epicenter (stop at index 1 since index 0 is shared epicenter)
    for (let i = ptsB.length - 1; i >= 1; i--) {
      clipPolygon.push(ptsB[i]);
    }

    // Outward bisector direction for separation
    const midAngle = angles[k] + (gapsDeg[k] * 0.5) * DEG_TO_RAD;
    const dirX = Math.cos(midAngle);
    const dirY = Math.sin(midAngle);

    // Approximate centroid offset relative to sprite center
    const estDist = safeSize * 0.22;
    const centroid = {
      x: (epicenter.x + dirX * estDist) - half,
      y: (epicenter.y + dirY * estDist) - half
    };

    const rotSign = (k === 1 ? -spinBaseSign : spinBaseSign);
    const rotSpeed = 0.42 + rng() * 0.36;

    shards[k] = {
      index: k,
      crackAIndex: k,
      crackBIndex: nextK,
      innerCrackA: ptsA,
      innerCrackB: ptsB,
      clipPolygon,
      gapDeg: gapsDeg[k],
      dirX,
      dirY,
      rotSign,
      rotSpeed,
      centroid,
      canvas: null
    };
  }

  return {
    size: safeSize,
    seed,
    epicenter,
    epicenterLocal: { x: epicenter.x - half, y: epicenter.y - half },
    gapsDeg,
    angles,
    cracks,
    shards
  };
}

function createOffscreen(width, height) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  const canvas = document.createElement('canvas');
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof ctx.beginPath !== 'function' || typeof ctx.fill !== 'function') {
    return null;
  }
  return { canvas, ctx };
}

function isDrawable(img) {
  return !!(img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
}

function tracePolyline(ctx, pts) {
  if (!pts || pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
}

function drawProceduralRockFallback(ctx, size, seed) {
  const half = size * 0.5;
  const rng = createSeededRng((seed ^ 0x9e3779b9) >>> 0);
  const verts = 14;
  const poly = new Array(verts);
  for (let i = 0; i < verts; i++) {
    const a = (i / verts) * TWO_PI;
    const r = size * (0.37 + rng() * 0.09);
    poly[i] = { x: half + Math.cos(a) * r, y: half + Math.sin(a) * r };
  }

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(poly[0].x, poly[0].y);
  for (let i = 1; i < verts; i++) ctx.lineTo(poly[i].x, poly[i].y);
  ctx.closePath();
  ctx.fillStyle = '#333d4b';
  ctx.fill();

  if (typeof ctx.clip === 'function') {
    ctx.clip();
    // Subtle sunlit upper-left bevel & shadow lower-right plane
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(size * 0.85, 0);
    ctx.lineTo(size * 0.42, size * 0.56);
    ctx.lineTo(0, size * 0.78);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#1e2530';
    ctx.beginPath();
    ctx.moveTo(size, size);
    ctx.lineTo(size * 0.18, size);
    ctx.lineTo(size * 0.56, size * 0.52);
    ctx.lineTo(size, size * 0.24);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(2, size * 0.016);
  ctx.beginPath();
  ctx.moveTo(poly[0].x, poly[0].y);
  for (let i = 1; i < verts; i++) ctx.lineTo(poly[i].x, poly[i].y);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function bakeCoreGlowSprite(glowSize = CORE_ROCK_GLOW_SIZE) {
  const surf = createOffscreen(glowSize, glowSize);
  if (!surf || typeof surf.ctx.arc !== 'function') return null;
  const { canvas, ctx } = surf;
  const c = glowSize * 0.5;
  ctx.clearRect(0, 0, glowSize, glowSize);

  // Soft concentric halo baked once (0 gradients, 0 shadowBlur!)
  const layers = [
    { r: 0.48, color: '#06b6d4', alpha: 0.07 },
    { r: 0.40, color: '#22d3ee', alpha: 0.11 },
    { r: 0.32, color: '#38bdf8', alpha: 0.15 },
    { r: 0.23, color: '#f59e0b', alpha: 0.18 },
    { r: 0.16, color: '#fbbf24', alpha: 0.26 },
    { r: 0.10, color: '#e0f2fe', alpha: 0.42 },
    { r: 0.055, color: '#ffffff', alpha: 0.72 }
  ];
  for (let i = 0; i < layers.length; i++) {
    const L = layers[i];
    ctx.fillStyle = L.color;
    ctx.globalAlpha = L.alpha;
    ctx.beginPath();
    ctx.arc(c, c, glowSize * L.r, 0, TWO_PI);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return canvas;
}

function bakeCrackGlowCanvas(geometry) {
  const size = geometry.size;
  const surf = createOffscreen(size, size);
  if (!surf || typeof surf.ctx.stroke !== 'function') return null;
  const { canvas, ctx } = surf;
  ctx.clearRect(0, 0, size, size);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const prevComp = ctx.globalCompositeOperation || 'source-over';
  ctx.globalCompositeOperation = 'lighter';

  const cracks = geometry.cracks;
  const passes = [
    { width: size * 0.068, color: '#06b6d4', alpha: 0.20 },
    { width: size * 0.036, color: '#22d3ee', alpha: 0.46 },
    { width: size * 0.019, color: '#fb923c', alpha: 0.68 },
    { width: size * 0.0085, color: '#e0f2fe', alpha: 0.96 }
  ];

  for (let p = 0; p < passes.length; p++) {
    const pass = passes[p];
    ctx.strokeStyle = pass.color;
    ctx.globalAlpha = pass.alpha;
    ctx.lineWidth = Math.max(1, pass.width);
    for (let k = 0; k < cracks.length; k++) {
      tracePolyline(ctx, cracks[k].points);
      ctx.stroke();
    }
  }

  // Hot amber-cyan molten core knot at epicenter
  if (typeof ctx.arc === 'function') {
    const ex = geometry.epicenter.x;
    const ey = geometry.epicenter.y;
    ctx.fillStyle = '#38bdf8';
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.arc(ex, ey, size * 0.065, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.arc(ex, ey, size * 0.042, 0, TWO_PI);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.96;
    ctx.beginPath();
    ctx.arc(ex, ey, size * 0.02, 0, TWO_PI);
    ctx.fill();
  }

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = prevComp;
  return canvas;
}

/**
 * One-time offscreen processor that slices a single rock sprite into 3 organically
 * interlocking shard canvases with pre-baked fracture stone rims, fissure glow sprite,
 * and soft core energy halo sprite.
 * Safe in headless Node: returns pure geometry + baked:false when Canvas2D is unavailable.
 */
export function bakeCoreRockShatter(sourceImg = null, size = CORE_ROCK_DEFAULT_SIZE, options = {}) {
  const seed = (typeof options.seed === 'number') ? options.seed : CORE_ROCK_DEFAULT_SEED;
  const crop = options.crop !== undefined ? options.crop : CORE_ROCK_SPRITE_CROP;
  const geometry = generateCoreRockFractureGeometry(size, seed);
  const safeSize = geometry.size;

  const intactSurf = createOffscreen(safeSize, safeSize);
  if (!intactSurf || typeof intactSurf.ctx.drawImage !== 'function') {
    return {
      size: safeSize,
      geometry,
      intactCanvas: null,
      crackGlowCanvas: null,
      coreGlowCanvas: null,
      shards: geometry.shards,
      baked: false,
      usesSourceImage: false
    };
  }

  const { canvas: intactCanvas, ctx: intactCtx } = intactSurf;
  intactCtx.clearRect(0, 0, safeSize, safeSize);
  const useSource = isDrawable(sourceImg);
  if (useSource) {
    if (crop && crop.cols > 0 && crop.rows > 0) {
      const cw = sourceImg.naturalWidth / crop.cols;
      const ch = sourceImg.naturalHeight / crop.rows;
      const sx = (crop.col || 0) * cw;
      const sy = (crop.row || 0) * ch;
      intactCtx.drawImage(sourceImg, sx, sy, cw, ch, 0, 0, safeSize, safeSize);
    } else {
      intactCtx.drawImage(sourceImg, 0, 0, safeSize, safeSize);
    }
  } else {
    drawProceduralRockFallback(intactCtx, safeSize, seed);
  }

  const canClip = typeof intactCtx.clip === 'function';
  let bakedShardsOk = canClip;
  if (canClip) {
    for (let k = 0; k < 3; k++) {
      const sh = geometry.shards[k];
      const sSurf = createOffscreen(safeSize, safeSize);
      if (!sSurf || typeof sSurf.ctx.drawImage !== 'function' || typeof sSurf.ctx.clip !== 'function') {
        bakedShardsOk = false;
        sh.canvas = null;
        continue;
      }
      const { canvas: sCanvas, ctx: sCtx } = sSurf;
      sCtx.clearRect(0, 0, safeSize, safeSize);
      sCtx.save();
      tracePolyline(sCtx, sh.clipPolygon);
      sCtx.closePath();
      sCtx.clip();

      sCtx.drawImage(intactCanvas, 0, 0);

      // Pre-baked dark basalt stone rim along both inner fracture edges
      // so separated chunks read as solid rock slabs instead of flat cutouts
      sCtx.lineJoin = 'round';
      sCtx.lineCap = 'round';
      if (typeof sCtx.stroke === 'function') {
        const rimPasses = [
          { width: Math.max(4, safeSize * 0.036), color: '#0b0f17', alpha: 0.94 },
          { width: Math.max(2, safeSize * 0.018), color: '#273142', alpha: 0.88 },
          { width: Math.max(1, safeSize * 0.007), color: '#94a3b8', alpha: 0.52 }
        ];
        for (let rp = 0; rp < rimPasses.length; rp++) {
          const r = rimPasses[rp];
          sCtx.strokeStyle = r.color;
          sCtx.globalAlpha = r.alpha;
          sCtx.lineWidth = r.width;
          tracePolyline(sCtx, sh.innerCrackA);
          sCtx.stroke();
          tracePolyline(sCtx, sh.innerCrackB);
          sCtx.stroke();
        }
        sCtx.globalAlpha = 1;
      }

      sCtx.restore();
      sh.canvas = sCanvas;
    }
  }

  const crackGlowCanvas = bakeCrackGlowCanvas(geometry);
  const coreGlowCanvas = bakeCoreGlowSprite(CORE_ROCK_GLOW_SIZE);

  return {
    size: safeSize,
    geometry,
    intactCanvas,
    crackGlowCanvas,
    coreGlowCanvas,
    shards: geometry.shards,
    baked: !!(canClip && bakedShardsOk),
    usesSourceImage: useSource
  };
}
