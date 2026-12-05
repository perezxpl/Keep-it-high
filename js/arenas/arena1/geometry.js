// =========================================================================
// ARENAS/ARENA1/GEOMETRY.JS - BUFORY OFFSCREEN 6 GOR I OSLONY SKALNE
// 100% proceduralny Canvas 2D z deterministycznym PRNG, 1:1 wg m.polygon
// ZERO ctx.shadowBlur, ZERO ctx.filter, ZERO EMOJIS
// =========================================================================

import {
  ARENA_1_MOUNTAINS,
  ARENA_1_COVERS,
  samplePolylineY
} from './layout.js';

const _mountainCache = new Map();

function createRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashId(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function tracePolygonPath(ctx, poly, offX = 0, offY = 0) {
  ctx.beginPath();
  ctx.moveTo(poly[0].x + offX, poly[0].y + offY);
  for (let i = 1; i < poly.length; i++) {
    ctx.lineTo(poly[i].x + offX, poly[i].y + offY);
  }
  ctx.closePath();
}

function strokeTaperedCurve(ctx, x0, y0, cx, cy, x1, y1, w0, w1) {
  const steps = 6;
  let prevX = x0;
  let prevY = y0;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const nx = u * u * x0 + 2 * u * t * cx + t * t * x1;
    const ny = u * u * y0 + 2 * u * t * cy + t * t * y1;
    ctx.lineWidth = Math.max(1.2, w0 + (w1 - w0) * t);
    ctx.beginPath();
    ctx.moveTo(prevX, prevY);
    ctx.lineTo(nx, ny);
    ctx.stroke();
    prevX = nx;
    prevY = ny;
  }
}

function drawGnarledRoots(ctx, m, offX, offY, rng) {
  const botPts = m.bottomPoints;
  if (!Array.isArray(botPts) || botPts.length < 2) return;

  const isDeep = !!m.hasDeepRoots;
  const rootCount = isDeep ? 11 : 5;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let r = 0; r < rootCount; r++) {
    const u = r / Math.max(1, rootCount - 1);
    const fIdx = u * (botPts.length - 1);
    const idx0 = Math.min(botPts.length - 1, Math.floor(fIdx));
    const idx1 = Math.min(botPts.length - 1, idx0 + 1);
    const frac = fIdx - idx0;
    const rx = botPts[idx0].x + (botPts[idx1].x - botPts[idx0].x) * frac + offX;
    const ry = botPts[idx0].y + (botPts[idx1].y - botPts[idx0].y) * frac + offY - 8;

    const len = (isDeep ? 180 : 62) + rng() * (isDeep ? 115 : 52);
    const bend1 = (rng() - 0.5) * (isDeep ? 75 : 44);
    const endX = rx + (rng() - 0.5) * (isDeep ? 64 : 36);
    const endY = ry + len;
    const baseThick = (isDeep ? 11.5 : 7.5) + rng() * 3.0;

    // Ciemny pien korzenia
    ctx.strokeStyle = isDeep ? '#3a281b' : '#2c2017';
    strokeTaperedCurve(ctx, rx, ry, rx + bend1, ry + len * 0.48, endX, endY, baseThick, 1.8);

    // Oswietlona krawedz kory po lewej/gornej stronie
    ctx.strokeStyle = isDeep ? '#5c412d' : '#4a3525';
    strokeTaperedCurve(ctx, rx - 1.5, ry, rx + bend1 - 1.5, ry + len * 0.48, endX - 0.5, endY, baseThick * 0.45, 1.0);

    // Rozgalezienia boczne i cienkie wasy
    const branchCount = isDeep ? 3 : 2;
    for (let b = 0; b < branchCount; b++) {
      const bt = 0.28 + b * 0.26 + rng() * 0.1;
      const bu = 1 - bt;
      const bx = bu * bu * rx + 2 * bu * bt * (rx + bend1) + bt * bt * endX;
      const by = bu * bu * ry + 2 * bu * bt * (ry + len * 0.48) + bt * bt * endY;
      const bSide = (b % 2 === 0 ? -1 : 1) * (18 + rng() * 32);
      const bDrop = 28 + rng() * (isDeep ? 62 : 28);
      ctx.strokeStyle = '#362518';
      strokeTaperedCurve(ctx, bx, by, bx + bSide * 0.4, by + bDrop * 0.55, bx + bSide, by + bDrop, baseThick * (0.45 - b * 0.08), 1.1);

      if (rng() < 0.7) {
        ctx.fillStyle = '#15803d';
        ctx.beginPath();
        ctx.ellipse(bx + bSide * 0.65, by + bDrop * 0.6, 3.5, 6.0, 0.35 * (bSide >= 0 ? 1 : -1), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawRockInteriorDetails(ctx, m, offX, offY, bounds, rng) {
  const minX = bounds.minX + offX;
  const maxX = bounds.maxX + offX;
  const minY = bounds.minY + offY;
  const maxY = bounds.maxY + offY;
  const spanW = maxX - minX;
  const spanH = maxY - minY;

  // 1. Warstwy geologiczne (ukosne sedymenty skalne)
  ctx.fillStyle = 'rgba(148, 163, 184, 0.06)';
  const bandCount = Math.max(3, Math.floor(spanH / 75));
  for (let b = 0; b < bandCount; b++) {
    const by = minY + (b + 0.35) * (spanH / bandCount);
    const tilt = (rng() - 0.5) * 42;
    ctx.beginPath();
    ctx.moveTo(minX - 10, by);
    ctx.lineTo(maxX + 10, by + tilt);
    ctx.lineTo(maxX + 10, by + tilt + 16 + rng() * 14);
    ctx.lineTo(minX - 10, by + 18 + rng() * 14);
    ctx.closePath();
    ctx.fill();
  }

  // 2. Fasetowane platy skalne (cieple swiatlo z gory/lewa vs chlodny cien)
  const facetCols = Math.max(4, Math.floor(spanW / 140));
  for (let i = 0; i < facetCols; i++) {
    const fx = minX + (spanW * i) / facetCols + (rng() - 0.5) * 28;
    const fw = 55 + rng() * 115;
    const fy = minY + 18 + rng() * (spanH * 0.35);
    const fh = 75 + rng() * (spanH * 0.55);
    const isLit = (i % 2 === 0);
    ctx.fillStyle = isLit ? 'rgba(100, 116, 139, 0.16)' : 'rgba(9, 14, 22, 0.36)';
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + fw * 0.72, fy - 10);
    ctx.lineTo(fx + fw, fy + fh * 0.45);
    ctx.lineTo(fx + fw * 0.58, fy + fh);
    ctx.lineTo(fx - fw * 0.14, fy + fh * 0.62);
    ctx.closePath();
    ctx.fill();
  }

  // 3. Spekania tektoniczne i zrosty z ambient occlusion
  const crackCount = Math.max(4, Math.floor(spanW / 210));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let c = 0; c < crackCount; c++) {
    let cx = minX + (spanW * (c + 0.5)) / crackCount + (rng() - 0.5) * 50;
    let cy = minY + 28 + rng() * 45;
    const segs = 3 + Math.floor(rng() * 3);

    const pts = [{ x: cx, y: cy }];
    for (let s = 0; s < segs; s++) {
      cx += (rng() - 0.5) * 46;
      cy += 34 + rng() * 48;
      pts.push({ x: cx, y: cy });
    }

    // Jasniejsza krawedz przelomu kamienia
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(pts[0].x + 1.5, pts[0].y);
    for (let s = 1; s < pts.length; s++) ctx.lineTo(pts[s].x + 1.5, pts[s].y);
    ctx.stroke();

    // Ciemna rysa szczeliny
    ctx.strokeStyle = 'rgba(6, 10, 16, 0.72)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let s = 1; s < pts.length; s++) ctx.lineTo(pts[s].x, pts[s].y);
    ctx.stroke();
  }

  // 4. Drobne ziarno mineralne kamienia
  const speckCount = Math.min(220, Math.floor((spanW * spanH) / 2200));
  for (let i = 0; i < speckCount; i++) {
    const sx = minX + rng() * spanW;
    const sy = minY + rng() * spanH;
    const sz = 1.5 + rng() * 3.0;
    ctx.fillStyle = rng() < 0.45 ? 'rgba(148, 163, 184, 0.10)' : 'rgba(8, 12, 19, 0.25)';
    ctx.fillRect(sx, sy, sz, sz * 0.75);
  }

  // 5. Gleboki cien pod spodem bryly (ambient occlusion)
  const botAoGrad = ctx.createLinearGradient(0, maxY - spanH * 0.42, 0, maxY);
  botAoGrad.addColorStop(0.0, 'rgba(6, 10, 16, 0)');
  botAoGrad.addColorStop(1.0, 'rgba(5, 9, 15, 0.68)');
  ctx.fillStyle = botAoGrad;
  ctx.fillRect(minX, maxY - spanH * 0.42, spanW, spanH * 0.44);

  // 6. Cieply rim-light pod gornym grzbietem i zwisajace platy mchu
  const topPts = m.surfacePoints;
  if (Array.isArray(topPts) && topPts.length >= 2) {
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.18)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(topPts[0].x + offX, topPts[0].y + offY + 13);
    for (let i = 1; i < topPts.length; i++) {
      ctx.lineTo(topPts[i].x + offX, topPts[i].y + offY + 13);
    }
    ctx.stroke();

    const drapeCount = Math.max(6, Math.floor(spanW / 95));
    for (let d = 0; d < drapeCount; d++) {
      const mx = topPts[0].x + 28 + rng() * Math.max(20, (topPts[topPts.length - 1].x - topPts[0].x) - 56);
      const my = samplePolylineY(topPts, mx) + offY + 6;
      const mw = 18 + rng() * 30;
      const mh = 20 + rng() * 40;
      ctx.fillStyle = rng() < 0.5 ? '#14532d' : '#166534';
      ctx.beginPath();
      ctx.moveTo(mx - mw * 0.5 + offX, my);
      ctx.lineTo(mx + mw * 0.5 + offX, my);
      ctx.quadraticCurveTo(mx + mw * 0.35 + offX, my + mh * 0.72, mx + offX, my + mh);
      ctx.quadraticCurveTo(mx - mw * 0.35 + offX, my + mh * 0.65, mx - mw * 0.5 + offX, my);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawLivingTopTurf(ctx, m, offX, offY, rng) {
  const topPts = m.surfacePoints;
  if (!Array.isArray(topPts) || topPts.length < 2) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawRibbon = (dy, width, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(topPts[0].x + offX, topPts[0].y + offY + dy);
    for (let i = 1; i < topPts.length; i++) {
      ctx.lineTo(topPts[i].x + offX, topPts[i].y + offY + dy);
    }
    ctx.stroke();
  };

  // Warstwa podciecia ziemi, gliny i zielonej darni (1:1 wzdłuż grzbietu kolizyjnego)
  drawRibbon(7.5, 9, '#3f2e21');
  drawRibbon(4.5, 8.5, '#15803d');
  drawRibbon(2.0, 5.0, '#22c55e');
  drawRibbon(0.5, 2.0, '#86efac');

  // Kepy trawy i paprotki delikatnie ponad linia grzbietu (czysty detal wizualny)
  const startX = topPts[0].x + 16;
  const endX = topPts[topPts.length - 1].x - 16;
  const tuftStep = 34;
  for (let gx = startX; gx <= endX; gx += tuftStep) {
    if (rng() < 0.25) continue;
    const tx = gx + (rng() - 0.5) * 14;
    const ty = samplePolylineY(topPts, tx) + offY;
    const blades = 2 + Math.floor(rng() * 3);
    ctx.strokeStyle = rng() < 0.5 ? '#22c55e' : '#4ade80';
    ctx.lineWidth = 2.0;
    for (let b = 0; b < blades; b++) {
      const lean = (b - (blades - 1) * 0.5) * 5 + (rng() - 0.5) * 3;
      const bh = 6 + rng() * 9;
      ctx.beginPath();
      ctx.moveTo(tx + offX, ty + 2);
      ctx.quadraticCurveTo(tx + offX + lean * 0.45, ty - bh * 0.55, tx + offX + lean, ty - bh);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function renderMountainToContext(ctx, m, offX, offY) {
  const poly = m.polygon;
  if (!Array.isArray(poly) || poly.length < 3) return;
  const bounds = m._polyBounds || { minX: m.x, maxX: m.x + m.w, minY: m.y, maxY: m.y + m.h };
  const rng = createRng(hashId(m.id || m.name || 'a1_mount'));

  // 1. Poskrecane korzenie ponizej bryly skalnej
  drawGnarledRoots(ctx, m, offX, offY, rng);

  // 2. Wypelnienie wielokata gory
  const rockGrad = ctx.createLinearGradient(0, bounds.minY + offY, 0, bounds.maxY + offY);
  rockGrad.addColorStop(0.00, '#334155');
  rockGrad.addColorStop(0.28, '#263344');
  rockGrad.addColorStop(0.68, '#192330');
  rockGrad.addColorStop(1.00, '#0b111a');

  tracePolygonPath(ctx, poly, offX, offY);
  ctx.fillStyle = rockGrad;
  ctx.fill();

  // 3. Fasetowanie, pekania, ziarno, rim-light i mech scisle przyciete do m.polygon
  ctx.save();
  tracePolygonPath(ctx, poly, offX, offY);
  ctx.clip();
  drawRockInteriorDetails(ctx, m, offX, offY, bounds, rng);
  ctx.restore();

  // 4. Swieza sciezka pod obrys wielokata (eliminuje artefakt prostokatow z Etapu 1)
  tracePolygonPath(ctx, poly, offX, offY);
  ctx.strokeStyle = '#090e15';
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // 5. Zywa darn wzdluz m.surfacePoints (1:1 z kolizja)
  drawLivingTopTurf(ctx, m, offX, offY, rng);
}

function buildMountainCacheEntry(m) {
  if (typeof document === 'undefined') return null;
  const bounds = m._polyBounds || { minX: m.x, maxX: m.x + m.w, minY: m.y, maxY: m.y + m.h };
  const padLeft = 18;
  const padRight = 18;
  const padTop = 26;
  const padBottom = m.hasDeepRoots ? 310 : 145;

  const logicalW = Math.ceil((bounds.maxX - bounds.minX) + padLeft + padRight);
  const logicalH = Math.ceil((bounds.maxY - bounds.minY) + padTop + padBottom);
  const worldX = bounds.minX - padLeft;
  const worldY = bounds.minY - padTop;

  const isTouchMobile = (typeof window !== 'undefined') &&
    ((window.innerWidth <= 1024) && (('ontouchstart' in window) || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0)));
  const scale = isTouchMobile ? 0.75 : 1.0;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(logicalW * scale));
  canvas.height = Math.max(1, Math.round(logicalH * scale));
  const octx = canvas.getContext('2d');
  if (!octx) return null;

  if (scale !== 1.0) {
    octx.scale(scale, scale);
  }
  renderMountainToContext(octx, m, -worldX, -worldY);

  return { canvas, worldX, worldY, logicalW, logicalH };
}

export function initArena1GeometryCache() {
  if (typeof document === 'undefined') return _mountainCache;
  for (let i = 0; i < ARENA_1_MOUNTAINS.length; i++) {
    const m = ARENA_1_MOUNTAINS[i];
    if (!m || _mountainCache.has(m.id)) continue;
    const entry = buildMountainCacheEntry(m);
    if (entry) _mountainCache.set(m.id, entry);
  }
  return _mountainCache;
}

export function resetArena1GeometryCache() {
  _mountainCache.clear();
  return initArena1GeometryCache();
}

export function getArena1MountainCacheStatus() {
  return {
    totalMountains: ARENA_1_MOUNTAINS.length,
    cachedCount: _mountainCache.size,
    keys: Array.from(_mountainCache.keys())
  };
}

export function drawArena1Mountains(ctx, camera) {
  if (!ctx) return;
  const viewLeft = camera ? (camera.x || 0) - 80 : -200;
  const viewRight = camera ? (camera.x || 0) + (camera.viewWidth || 1920) + 80 : 4200;
  const viewTop = camera ? (camera.y || 0) - 80 : -200;
  const viewBot = camera ? (camera.y || 0) + (camera.viewHeight || 1080) + 120 : 4200;

  for (let i = 0; i < ARENA_1_MOUNTAINS.length; i++) {
    const m = ARENA_1_MOUNTAINS[i];
    if (!m) continue;

    let entry = _mountainCache.get(m.id);
    if (!entry && typeof document !== 'undefined') {
      entry = buildMountainCacheEntry(m);
      if (entry) _mountainCache.set(m.id, entry);
    }

    if (entry) {
      if (
        entry.worldX + entry.logicalW < viewLeft ||
        entry.worldX > viewRight ||
        entry.worldY + entry.logicalH < viewTop ||
        entry.worldY > viewBot
      ) {
        continue;
      }
      ctx.drawImage(entry.canvas, entry.worldX, entry.worldY, entry.logicalW, entry.logicalH);
    } else {
      renderMountainToContext(ctx, m, 0, 0);
    }
  }
}

export function drawArena1MossyCovers(ctx) {
  if (!ctx) return;
  const activeList = (typeof window !== 'undefined' && Array.isArray(window.ARENA_PLATFORMS))
    ? window.ARENA_PLATFORMS.filter(p => p && p.isCover && p.type === 'mossy_boulder')
    : ARENA_1_COVERS;

  for (let i = 0; i < activeList.length; i++) {
    const c = activeList[i];
    if (!c || c.intact === false || c.solid === false || c.hp <= 0) continue;

    ctx.save();
    // Fasetowana bryla glazu skalnego
    const bGrad = ctx.createLinearGradient(c.x, c.y, c.x, c.y + c.h);
    bGrad.addColorStop(0.0, '#475569');
    bGrad.addColorStop(0.55, '#334155');
    bGrad.addColorStop(1.0, '#1e293b');
    ctx.fillStyle = bGrad;
    ctx.strokeStyle = '#090e15';
    ctx.lineWidth = 2.2;

    ctx.beginPath();
    ctx.moveTo(c.x + 5, c.y + c.h);
    ctx.lineTo(c.x, c.y + c.h * 0.44);
    ctx.lineTo(c.x + c.w * 0.20, c.y + 3);
    ctx.lineTo(c.x + c.w * 0.56, c.y);
    ctx.lineTo(c.x + c.w * 0.86, c.y + 5);
    ctx.lineTo(c.x + c.w, c.y + c.h * 0.48);
    ctx.lineTo(c.x + c.w - 4, c.y + c.h);
    ctx.closePath();
    ctx.fill();

    // Platy fasetu oswietlone i cieniste
    ctx.fillStyle = 'rgba(148, 163, 184, 0.20)';
    ctx.beginPath();
    ctx.moveTo(c.x + c.w * 0.20, c.y + 3);
    ctx.lineTo(c.x + c.w * 0.56, c.y);
    ctx.lineTo(c.x + c.w * 0.44, c.y + c.h * 0.56);
    ctx.lineTo(c.x + 2, c.y + c.h * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Czapa mchu na szczycie glazu
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.moveTo(c.x + c.w * 0.14, c.y + 8);
    ctx.quadraticCurveTo(c.x + c.w * 0.48, c.y - 2, c.x + c.w * 0.88, c.y + 9);
    ctx.quadraticCurveTo(c.x + c.w * 0.72, c.y + 18, c.x + c.w * 0.54, c.y + 12);
    ctx.quadraticCurveTo(c.x + c.w * 0.34, c.y + 20, c.x + c.w * 0.14, c.y + 8);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(c.x + c.w * 0.20, c.y + 4);
    ctx.lineTo(c.x + c.w * 0.56, c.y + 1);
    ctx.lineTo(c.x + c.w * 0.83, c.y + 5);
    ctx.stroke();

    // Progresywne pekniecia przy uszkodzeniach
    if (c.hp < c.maxHp * 0.75) {
      ctx.strokeStyle = '#090d14';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(c.x + c.w * 0.48, c.y + 6);
      ctx.lineTo(c.x + c.w * 0.36, c.y + c.h * 0.52);
      ctx.lineTo(c.x + c.w * 0.54, c.y + c.h - 4);
      if (c.hp < c.maxHp * 0.4) {
        ctx.moveTo(c.x + c.w * 0.72, c.y + 12);
        ctx.lineTo(c.x + c.w * 0.58, c.y + c.h * 0.58);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}
