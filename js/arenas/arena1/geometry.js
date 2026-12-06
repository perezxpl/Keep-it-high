// =========================================================================
// ARENAS/ARENA1/GEOMETRY.JS - HYBRYDOWY CACHE 6 GOR (TEKSTURY WEBP + CANVAS)
// Tiled skala (arena1_rock_tile.webp) + nieregularne skupiska korzeni (arena1_roots_sheet.webp)
// + stonowana darn 1:1 wzdluz m.surfacePoints + fasetowane glazy
// ZERO ctx.shadowBlur, ZERO ctx.filter, ZERO EMOJIS
// =========================================================================

import {
  ARENA_1_MOUNTAINS,
  ARENA_1_COVERS,
  ARENA_1_TREES,
  samplePolylineY
} from './layout.js';

const ROCK_TILE_URL = 'assets/arena1_rock_tile.webp';
const ROOTS_SHEET_URL = 'assets/arena1_roots_sheet.webp';
const TREES_SHEET_URL = 'assets/arena1_trees_sheet.webp';
const MOBILE_MAX_BUFFER_DIM = 960;

const _mountainCache = new Map();
const _coverCache = new Map();
let _rockTileImg = null;
let _rootsSheetImg = null;
let _treesSheetImg = null;
let _assetsInitDone = false;
let _cacheBuildCount = 0;
let _lastDrawnMountains = 0;
let _lastDrawnCovers = 0;

function isImageReady(img) {
  return !!(img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
}

function ensureGeometryAssets() {
  if (_assetsInitDone || typeof Image === 'undefined') return;
  _assetsInitDone = true;

  const rockImg = new Image();
  rockImg.onload = () => {
    if (isImageReady(rockImg)) resetArena1GeometryCache();
  };
  rockImg.onerror = () => {};
  rockImg.src = ROCK_TILE_URL;
  _rockTileImg = rockImg;

  const rootsImg = new Image();
  rootsImg.onload = () => {
    if (isImageReady(rootsImg)) resetArena1GeometryCache();
  };
  rootsImg.onerror = () => {};
  rootsImg.src = ROOTS_SHEET_URL;
  _rootsSheetImg = rootsImg;

  const treesImg = new Image();
  treesImg.onload = () => {
    if (isImageReady(treesImg)) resetArena1GeometryCache();
  };
  treesImg.onerror = () => {};
  treesImg.src = TREES_SHEET_URL;
  _treesSheetImg = treesImg;
}

if (typeof window !== 'undefined') {
  ensureGeometryAssets();
}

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

function sampleBottomPoint(botPts, u) {
  const clamped = Math.max(0.04, Math.min(0.96, u));
  const fIdx = clamped * (botPts.length - 1);
  const i0 = Math.min(botPts.length - 1, Math.floor(fIdx));
  const i1 = Math.min(botPts.length - 1, i0 + 1);
  const t = fIdx - i0;
  return {
    x: botPts[i0].x + (botPts[i1].x - botPts[i0].x) * t,
    y: botPts[i0].y + (botPts[i1].y - botPts[i0].y) * t
  };
}

function drawFallbackRootCluster(ctx, anchorX, anchorY, scale, rng, isDeep) {
  const count = 2 + Math.floor(rng() * 2);
  ctx.save();
  ctx.lineCap = 'round';
  for (let k = 0; k < count; k++) {
    const rx = anchorX + (rng() - 0.5) * 26 * scale;
    const len = (isDeep ? 170 : 105) * scale * (0.7 + rng() * 0.6);
    const bend = (rng() - 0.5) * 42 * scale;
    ctx.strokeStyle = k % 2 === 0 ? '#2b1e14' : '#3d2c1d';
    ctx.lineWidth = Math.max(1.5, (5.5 - k * 1.4) * scale);
    ctx.beginPath();
    ctx.moveTo(rx, anchorY);
    ctx.quadraticCurveTo(rx + bend * 0.55, anchorY + len * 0.52, rx + bend, anchorY + len);
    ctx.stroke();
  }
  ctx.restore();
}

function drawClusteredRoots(ctx, m, offX, offY, rng) {
  const botPts = m.bottomPoints;
  if (!Array.isArray(botPts) || botPts.length < 2) return;

  const isTornUpper = (m.id === 'a1_torn_upper');
  const isDeep = !!m.hasDeepRoots;
  const hasSprite = isImageReady(_rootsSheetImg);
  const sheetW = hasSprite ? _rootsSheetImg.naturalWidth : 1024;
  const sheetH = hasSprite ? _rootsSheetImg.naturalHeight : 512;
  const cellW = sheetW / 6;

  // Zamiast rownomiernej petli: 2..4 nieregularne skupiska z przerwami golej skaly pomiedzy nimi
  let clusterAnchors;
  if (isTornUpper) {
    clusterAnchors = [0.12, 0.88];
  } else if (isDeep) {
    clusterAnchors = [0.14, 0.41, 0.68, 0.89];
  } else {
    const numClusters = 2 + Math.floor(rng() * 2);
    clusterAnchors = [];
    let cursor = 0.12 + rng() * 0.10;
    for (let c = 0; c < numClusters; c++) {
      if (cursor <= 0.88) clusterAnchors.push(cursor);
      cursor += 0.24 + rng() * 0.22;
    }
  }

  let prevVariant = -1;
  ctx.save();

  for (let c = 0; c < clusterAnchors.length; c++) {
    const centerU = Math.max(0.06, Math.min(0.94, clusterAnchors[c] + (rng() - 0.5) * 0.06));
    const itemsInCluster = isTornUpper ? 1 : (1 + Math.floor(rng() * (isDeep ? 3 : 2.3)));

    for (let k = 0; k < itemsInCluster; k++) {
      const localU = Math.max(0.04, Math.min(0.96, centerU + (k - (itemsInCluster - 1) * 0.5) * (0.045 + rng() * 0.03)));
      const pt = sampleBottomPoint(botPts, localU);
      const ax = pt.x + offX;
      const ay = pt.y + offY - (14 + rng() * 10); // wtopienie gornej nasady w skale

      let variant = Math.floor(rng() * 6);
      if (variant === prevVariant) variant = (variant + 1 + Math.floor(rng() * 4)) % 6;
      prevVariant = variant;

      const minScale = isTornUpper ? 0.18 : (isDeep ? 0.65 : 0.55);
      const maxScale = isTornUpper ? 0.26 : (isDeep ? 1.32 : 1.18);
      const scale = minScale + rng() * (maxScale - minScale);
      const flipX = rng() < 0.5 ? -1 : 1;
      const rotRad = ((rng() - 0.5) * 20) * (Math.PI / 180);

      // Subtelny cien stykowy pod krawedzia skaly przy nasadzie korzeni
      ctx.fillStyle = 'rgba(4, 8, 12, 0.38)';
      ctx.beginPath();
      ctx.ellipse(ax, ay + 12, Math.max(12, 30 * scale), Math.max(5, 11 * scale), 0, 0, Math.PI * 2);
      ctx.fill();

      if (hasSprite) {
        const drawW = cellW * scale;
        const drawH = sheetH * scale * 0.62;
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(rotRad);
        ctx.scale(flipX, 1);
        ctx.drawImage(
          _rootsSheetImg,
          variant * cellW + 1,
          0,
          cellW - 2,
          sheetH,
          -drawW * 0.5,
          0,
          drawW,
          drawH
        );
        ctx.restore();
      } else {
        drawFallbackRootCluster(ctx, ax, ay + 6, scale, rng, isDeep);
      }
    }
  }

  ctx.restore();
}

function stroke3DRootPolyline(ctx, pts, baseWidth, darkTone, highlightTone) {
  if (!Array.isArray(pts) || pts.length < 2) return;
  const traceCurve = (dx, dy) => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x + dx, pts[0].y + dy);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) * 0.5 + dx;
      const my = (pts[i].y + pts[i + 1].y) * 0.5 + dy;
      ctx.quadraticCurveTo(pts[i].x + dx, pts[i].y + dy, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last.x + dx, last.y + dy);
    ctx.stroke();
  };

  // 1. Cien kontaktowy przylegajacy do skaly
  ctx.strokeStyle = 'rgba(4, 7, 12, 0.58)';
  ctx.lineWidth = baseWidth + 2.6;
  traceCurve(2.0, 2.4);

  // 2. Glowny korpus korzenia (ciemna kora)
  ctx.strokeStyle = darkTone;
  ctx.lineWidth = baseWidth;
  traceCurve(0, 0);

  // 3. Cieplejszy grzbiet swiatla 3D
  ctx.strokeStyle = highlightTone;
  ctx.lineWidth = Math.max(1.0, baseWidth * 0.36);
  traceCurve(-0.9, -0.9);
}

function drawRockWrappingRoots(ctx, m, offX, offY, bounds, rng, mountainTrees) {
  const minX = bounds.minX + offX;
  const maxX = bounds.maxX + offX;
  const minY = bounds.minY + offY;
  const maxY = bounds.maxY + offY;
  const spanW = maxX - minX;
  const spanH = maxY - minY;
  const density = (typeof m.rootWrapDensity === 'number') ? m.rootWrapDensity : 0.65;
  const topPts = m.surfacePoints;
  if (!Array.isArray(topPts) || topPts.length < 2) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // A. Grubsze korzenie splywajace bezposrednio spod podstawy drzew po froncie skaly ku dolnej krawedzi
  for (let ti = 0; ti < mountainTrees.length; ti++) {
    const tr = mountainTrees[ti];
    const baseX = tr.x + offX;
    const baseY = samplePolylineY(topPts, tr.x) + offY + 6;
    const strands = 3;
    for (let s = 0; s < strands; s++) {
      const spreadDir = (s - 1) * (16 + rng() * 14);
      const pts = [{ x: baseX + (s - 1) * 9, y: baseY }];
      let cx = baseX + spreadDir;
      let cy = baseY + 26 + rng() * 18;
      const steps = 4 + Math.floor(rng() * 3);
      const stepY = Math.max(42, (maxY - baseY) / steps);
      for (let st = 0; st < steps; st++) {
        cx += (rng() - 0.48) * 54 + spreadDir * 0.25;
        cy += stepY * (0.78 + rng() * 0.42);
        pts.push({ x: cx, y: Math.min(maxY + 12, cy) });
      }
      const w = (s === 1 ? 6.8 : 4.6) + rng() * 1.8;
      stroke3DRootPolyline(ctx, pts, w, '#2b1e14', '#5c432d');

      // Boczne rozgalezienie w szczelinie skaly
      if (pts.length >= 3) {
        const bStart = pts[1 + Math.floor(rng() * (pts.length - 2))];
        const bDir = (rng() < 0.5 ? -1 : 1);
        const branchPts = [
          { x: bStart.x, y: bStart.y },
          { x: bStart.x + bDir * (28 + rng() * 26), y: bStart.y + 24 + rng() * 22 },
          { x: bStart.x + bDir * (54 + rng() * 36), y: bStart.y + 62 + rng() * 36 }
        ];
        stroke3DRootPolyline(ctx, branchPts, Math.max(2.2, w * 0.52), '#241810', '#4f3a26');
      }
    }
  }

  // B. Nieregularne boczne sieci korzeni oplatajacych wybrane strefy skaly (z surowymi przerwami)
  const webClusters = Math.max(1, Math.round((spanW / 440) * density));
  for (let c = 0; c < webClusters; c++) {
    const u = 0.12 + ((c + 0.2 + rng() * 0.55) / webClusters) * 0.76;
    const anchorWorldX = topPts[0].x + u * (topPts[topPts.length - 1].x - topPts[0].x);
    const startX = anchorWorldX + offX;
    const startY = samplePolylineY(topPts, anchorWorldX) + offY + 14 + rng() * (spanH * 0.22);
    const rootsInCluster = 2 + Math.floor(rng() * 2);

    for (let k = 0; k < rootsInCluster; k++) {
      const diag = (rng() - 0.5) * 90;
      const pts = [{ x: startX + (rng() - 0.5) * 28, y: startY }];
      let rx = pts[0].x;
      let ry = pts[0].y;
      const segs = 3 + Math.floor(rng() * 3);
      for (let sg = 0; sg < segs; sg++) {
        rx += diag * 0.35 + (rng() - 0.5) * 48;
        ry += (36 + rng() * 44) * (m.id === 'a1_torn_upper' ? 0.55 : 1.0);
        pts.push({ x: rx, y: Math.min(maxY + 8, ry) });
      }
      const w = 2.6 + rng() * 3.4;
      const darkTone = k % 2 === 0 ? '#271b12' : '#332417';
      const hiTone = k % 2 === 0 ? '#543e2a' : '#4a5330';
      stroke3DRootPolyline(ctx, pts, w, darkTone, hiTone);
    }
  }

  ctx.restore();
}

function drawChimneyOverhangRoots(ctx, m, offX, offY, rng) {
  const wallPts = m.chimneyWallPoints;
  if (!Array.isArray(wallPts) || wallPts.length < 3) return;
  const dir = m.chimneySide === 'right' ? 1 : -1;

  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 1; i < wallPts.length - 1; i++) {
    const pt = wallPts[i];
    const ax = pt.x + offX - dir * 4;
    const ay = pt.y + offY;
    const count = 2;
    for (let k = 0; k < count; k++) {
      const outX = dir * (14 + rng() * 18);
      const dropY = 38 + rng() * 46;
      const pts = [
        { x: ax, y: ay + k * 8 },
        { x: ax + outX * 0.7, y: ay + dropY * 0.45 },
        { x: ax + outX * 0.45, y: ay + dropY }
      ];
      stroke3DRootPolyline(ctx, pts, 2.2 + rng() * 1.4, '#291c12', '#523c28');
    }
  }
  ctx.restore();
}

function drawFallbackTreeSilhouette(ctx, drawW, drawH) {
  ctx.fillStyle = '#2d2015';
  ctx.beginPath();
  ctx.moveTo(-drawW * 0.14, 0);
  ctx.quadraticCurveTo(-drawW * 0.06, -drawH * 0.42, -drawW * 0.03, -drawH * 0.68);
  ctx.lineTo(drawW * 0.05, -drawH * 0.68);
  ctx.quadraticCurveTo(drawW * 0.08, -drawH * 0.36, drawW * 0.16, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#274d2e';
  ctx.beginPath();
  ctx.ellipse(0, -drawH * 0.72, drawW * 0.42, drawH * 0.20, 0, 0, Math.PI * 2);
  ctx.ellipse(-drawW * 0.18, -drawH * 0.58, drawW * 0.28, drawH * 0.14, -0.15, 0, Math.PI * 2);
  ctx.ellipse(drawW * 0.20, -drawH * 0.60, drawW * 0.26, drawH * 0.13, 0.15, 0, Math.PI * 2);
  ctx.fill();
}

function drawBakedMountainTrees(ctx, m, offX, offY, mountainTrees) {
  if (!Array.isArray(mountainTrees) || mountainTrees.length === 0) return;
  const topPts = m.surfacePoints;
  if (!Array.isArray(topPts) || topPts.length < 2) return;

  const hasSheet = isImageReady(_treesSheetImg);
  const sheetW = hasSheet ? _treesSheetImg.naturalWidth : 1024;
  const sheetH = hasSheet ? _treesSheetImg.naturalHeight : 512;
  const cellW = sheetW / 4;

  ctx.save();
  for (let i = 0; i < mountainTrees.length; i++) {
    const tr = mountainTrees[i];
    const baseX = tr.x + offX;
    const baseY = samplePolylineY(topPts, tr.x) + offY + 14;
    const scale = tr.scale || 1.0;
    const drawH = 224 * scale;
    const drawW = 112 * scale;
    const rotRad = ((tr.tiltDeg || 0) * Math.PI) / 180;
    const flipX = tr.flipX < 0 ? -1 : 1;
    const variant = ((tr.variant || 0) % 4 + 4) % 4;

    // Cien stykowy korzeni wtopiony w darn grzbietu
    ctx.fillStyle = 'rgba(5, 10, 8, 0.36)';
    ctx.beginPath();
    ctx.ellipse(baseX, baseY - 6, drawW * 0.34, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(baseX, baseY);
    ctx.rotate(rotRad);
    ctx.scale(flipX, 1);
    if (hasSheet) {
      ctx.drawImage(
        _treesSheetImg,
        variant * cellW + 2,
        0,
        cellW - 4,
        sheetH,
        -drawW * 0.5,
        -drawH,
        drawW,
        drawH
      );
    } else {
      drawFallbackTreeSilhouette(ctx, drawW, drawH);
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawRockInteriorShading(ctx, m, offX, offY, bounds, rng, mountainTrees) {
  const minX = bounds.minX + offX;
  const maxX = bounds.maxX + offX;
  const minY = bounds.minY + offY;
  const maxY = bounds.maxY + offY;
  const spanW = maxX - minX;
  const spanH = maxY - minY;

  // 1. Bazowe wypelnienie bezszwowa tekstura skaly (createPattern z losowym przesunieciem)
  if (isImageReady(_rockTileImg)) {
    const pattern = ctx.createPattern(_rockTileImg, 'repeat');
    if (pattern) {
      const patOffX = Math.floor(rng() * 512);
      const patOffY = Math.floor(rng() * 512);
      ctx.save();
      ctx.translate(-patOffX, -patOffY);
      ctx.fillStyle = pattern;
      ctx.fillRect(minX + patOffX - 4, minY + patOffY - 4, spanW + 8, spanH + 8);
      ctx.restore();
    }
  }

  // 2. Kierunkowy gradient swiatla z gory (slonce) -> chlodny cien u dolu (AO)
  const shadeGrad = ctx.createLinearGradient(0, minY, 0, maxY);
  shadeGrad.addColorStop(0.00, 'rgba(205, 224, 215, 0.14)');
  shadeGrad.addColorStop(0.30, 'rgba(18, 28, 34, 0.18)');
  shadeGrad.addColorStop(0.72, 'rgba(9, 15, 22, 0.48)');
  shadeGrad.addColorStop(1.00, 'rgba(4, 7, 12, 0.78)');
  ctx.fillStyle = shadeGrad;
  ctx.fillRect(minX - 2, minY - 2, spanW + 4, spanH + 4);

  // 3. Ciemniejsze rozlamy geologiczne dodajace glebi 2.5D
  const crackCount = Math.max(3, Math.floor(spanW / 240));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let c = 0; c < crackCount; c++) {
    let cx = minX + (spanW * (c + 0.4 + rng() * 0.25)) / crackCount;
    let cy = minY + 26 + rng() * 50;
    const pts = [{ x: cx, y: cy }];
    const segs = 3 + Math.floor(rng() * 2);
    for (let s = 0; s < segs; s++) {
      cx += (rng() - 0.5) * 44;
      cy += 36 + rng() * 52;
      pts.push({ x: cx, y: cy });
    }
    ctx.strokeStyle = 'rgba(5, 8, 14, 0.55)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let s = 1; s < pts.length; s++) ctx.lineTo(pts[s].x, pts[s].y);
    ctx.stroke();
  }

  // 3.5. Korzenie oplatajace front skaly (wewnatrz clipu poligonu, przed koncowym cieniowaniem)
  drawRockWrappingRoots(ctx, m, offX, offY, bounds, rng, mountainTrees);

  // 4. Cieply rim-light wzdluz naslonecznionych krawedzi oraz organiczne zwisy mchu
  const topPts = m.surfacePoints;
  if (Array.isArray(topPts) && topPts.length >= 2) {
    ctx.strokeStyle = 'rgba(220, 238, 214, 0.16)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(topPts[0].x + offX, topPts[0].y + offY + 12);
    for (let i = 1; i < topPts.length; i++) {
      ctx.lineTo(topPts[i].x + offX, topPts[i].y + offY + 12);
    }
    ctx.stroke();

    // Organiczne, poszarpane platy mchu (zero powtarzalnych trojkatow)
    const patchCount = Math.max(4, Math.floor(spanW / 145));
    for (let p = 0; p < patchCount; p++) {
      const spanTop = Math.max(40, (topPts[topPts.length - 1].x - topPts[0].x) - 70);
      const mx = topPts[0].x + 35 + ((p + rng() * 0.7) / patchCount) * spanTop;
      const my = samplePolylineY(topPts, mx) + offY + 5;
      const halfW = 16 + rng() * 28;
      const drop1 = 16 + rng() * 28;
      const drop2 = 12 + rng() * 32;

      ctx.fillStyle = p % 2 === 0 ? 'rgba(28, 66, 40, 0.88)' : 'rgba(41, 86, 46, 0.85)';
      ctx.beginPath();
      ctx.moveTo(mx - halfW + offX, my);
      ctx.quadraticCurveTo(mx - halfW * 0.55 + offX, my + drop1 * 0.9, mx - halfW * 0.15 + offX, my + drop1);
      ctx.quadraticCurveTo(mx + halfW * 0.15 + offX, my + (drop1 + drop2) * 0.42, mx + halfW * 0.45 + offX, my + drop2);
      ctx.quadraticCurveTo(mx + halfW * 0.85 + offX, my + drop2 * 0.55, mx + halfW + offX, my);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawNaturalJungleTurf(ctx, m, offX, offY, rng) {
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

  // Stonowana, wielotonowa paleta dzungli (1:1 z linia kolizji grzbietu)
  drawRibbon(7.5, 9.5, '#2b2016');
  drawRibbon(4.5, 8.0, '#1e462a');
  drawRibbon(2.0, 5.2, '#3a6e3c');
  drawRibbon(0.4, 2.2, '#739856');

  // Nieregularne kepki trawy i paproci w skupiskach ponad linia grzbietu
  const startX = topPts[0].x + 22;
  const endX = topPts[topPts.length - 1].x - 22;
  let gx = startX + rng() * 24;
  while (gx < endX) {
    const clusterBlades = 2 + Math.floor(rng() * 4);
    const ty = samplePolylineY(topPts, gx) + offY;
    for (let b = 0; b < clusterBlades; b++) {
      const bx = gx + (rng() - 0.5) * 18;
      const by = samplePolylineY(topPts, bx) + offY;
      const lean = (rng() - 0.5) * 14;
      const bh = 5 + rng() * 11;
      ctx.strokeStyle = rng() < 0.45 ? '#2d5a34' : (rng() < 0.7 ? '#4a7a42' : '#6c9350');
      ctx.lineWidth = 1.4 + rng() * 1.4;
      ctx.beginPath();
      ctx.moveTo(bx + offX, by + 2);
      ctx.quadraticCurveTo(bx + offX + lean * 0.4, by - bh * 0.55, bx + offX + lean, by - bh);
      ctx.stroke();
    }
    gx += 28 + rng() * 52;
  }
  ctx.restore();
}

function renderMountainToContext(ctx, m, offX, offY) {
  const poly = m.polygon;
  if (!Array.isArray(poly) || poly.length < 3) return;
  const bounds = m._polyBounds || { minX: m.x, maxX: m.x + m.w, minY: m.y, maxY: m.y + m.h };
  const rng = createRng(hashId(m.id || m.name || 'a1_mount'));
  const mountainTrees = ARENA_1_TREES.filter(t => t && t.mountainId === m.id);

  // 0. Dekoracyjne drzewa bez kolizji (wypalone ZA grzbietem trawy w buforze offscreen)
  drawBakedMountainTrees(ctx, m, offX, offY, mountainTrees);

  // 1. Nieregularne kepy zwisajacych korzeni (pod spodem skaly) + korzenie na nawisach komina
  drawClusteredRoots(ctx, m, offX, offY, rng);
  drawChimneyOverhangRoots(ctx, m, offX, offY, rng);

  // 2. Wypelnienie wielokata gory (fallback gradient + pattern wewnatrz clip)
  const rockGrad = ctx.createLinearGradient(0, bounds.minY + offY, 0, bounds.maxY + offY);
  rockGrad.addColorStop(0.00, '#36414a');
  rockGrad.addColorStop(0.35, '#252f37');
  rockGrad.addColorStop(1.00, '#10171d');

  tracePolygonPath(ctx, poly, offX, offY);
  ctx.fillStyle = rockGrad;
  ctx.fill();

  // 3. Tekstura skaly, swiatlocien, pekania, korzenie oplatajace skale i mech przyciete do m.polygon
  ctx.save();
  tracePolygonPath(ctx, poly, offX, offY);
  ctx.clip();
  drawRockInteriorShading(ctx, m, offX, offY, bounds, rng, mountainTrees);
  ctx.restore();

  // 4. Swieza sciezka pod kontur bryly skalnej
  tracePolygonPath(ctx, poly, offX, offY);
  ctx.strokeStyle = '#091017';
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // 5. Stonowana darn wzdluz m.surfacePoints (1:1 z kolizja, wtapia podstawe drzew)
  drawNaturalJungleTurf(ctx, m, offX, offY, rng);
}

function isMobileArena1Viewport() {
  if (typeof window === 'undefined') return false;
  const minDim = Math.min(window.innerWidth || 1920, window.innerHeight || 1080);
  return (
    ('ontouchstart' in window) ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
    minDim <= 768
  );
}

function getMountainCacheScale(logicalW = 1920, logicalH = 1080) {
  if (!isMobileArena1Viewport()) return 0.58;
  const maxLogical = Math.max(1, logicalW, logicalH);
  return Math.min(0.52, MOBILE_MAX_BUFFER_DIM / maxLogical);
}

function getCameraWorldView(ctx, camera, padX = 80, padY = 100) {
  if (!camera) {
    return { left: -200, right: 4200, top: -200, bottom: 4200 };
  }
  const zoom = camera.zoom || 1;
  const cw = (ctx?.canvas?.clientWidth) || (ctx?.canvas?.width) || 1920;
  const ch = (ctx?.canvas?.clientHeight) || (ctx?.canvas?.height) || 1080;
  const viewW = (typeof camera.viewWidth === 'number' && camera.viewWidth > 0) ? camera.viewWidth : (cw / zoom);
  const viewH = (typeof camera.viewHeight === 'number' && camera.viewHeight > 0) ? camera.viewHeight : (ch / zoom);
  const camX = camera.x || 0;
  const camY = camera.y || 0;
  return {
    left: camX - padX,
    right: camX + viewW + padX,
    top: camY - padY,
    bottom: camY + viewH + padY
  };
}

function computeMountainTreeTopPad(m, bounds) {
  const mountainTrees = ARENA_1_TREES.filter(t => t && t.mountainId === m.id);
  if (mountainTrees.length === 0) return 24;
  let required = 24;
  for (let i = 0; i < mountainTrees.length; i++) {
    const tr = mountainTrees[i];
    const baseY = samplePolylineY(m.surfacePoints, tr.x) + 14;
    const topY = baseY - 224 * (tr.scale || 1.0) - 18;
    const needed = Math.ceil(bounds.minY - topY);
    if (needed > required) required = needed;
  }
  return required;
}

function buildMountainCacheEntry(m) {
  if (typeof document === 'undefined') return null;
  const bounds = m._polyBounds || { minX: m.x, maxX: m.x + m.w, minY: m.y, maxY: m.y + m.h };
  const padLeft = m.chimneySide === 'left' ? 44 : 34;
  const padRight = m.chimneySide === 'right' ? 44 : 34;
  const padTop = computeMountainTreeTopPad(m, bounds);
  const padBottom = m.id === 'a1_torn_upper' ? 95 : (m.hasDeepRoots ? 310 : 240);

  const logicalW = Math.ceil((bounds.maxX - bounds.minX) + padLeft + padRight);
  const logicalH = Math.ceil((bounds.maxY - bounds.minY) + padTop + padBottom);
  const worldX = bounds.minX - padLeft;
  const worldY = bounds.minY - padTop;

  const isMobile = isMobileArena1Viewport();
  const scale = getMountainCacheScale(logicalW, logicalH);

  const canvas = document.createElement('canvas');
  let pixelW = Math.max(1, Math.round(logicalW * scale));
  let pixelH = Math.max(1, Math.round(logicalH * scale));
  if (isMobile) {
    pixelW = Math.min(MOBILE_MAX_BUFFER_DIM, pixelW);
    pixelH = Math.min(MOBILE_MAX_BUFFER_DIM, pixelH);
  }
  canvas.width = pixelW;
  canvas.height = pixelH;
  const octx = canvas.getContext('2d');
  if (!octx) return null;

  const scaleX = pixelW / logicalW;
  const scaleY = pixelH / logicalH;
  if (scaleX !== 1.0 || scaleY !== 1.0) {
    octx.scale(scaleX, scaleY);
  }
  renderMountainToContext(octx, m, -worldX, -worldY);
  _cacheBuildCount++;

  return {
    canvas,
    worldX,
    worldY,
    logicalW,
    logicalH,
    pixelW,
    pixelH,
    scale: Math.min(scaleX, scaleY)
  };
}

function renderCoverStageToContext(ctx, w, h, pad, damageTier) {
  const ox = pad;
  const oy = pad;

  ctx.beginPath();
  ctx.moveTo(ox + 5, oy + h);
  ctx.lineTo(ox, oy + h * 0.44);
  ctx.lineTo(ox + w * 0.20, oy + 3);
  ctx.lineTo(ox + w * 0.56, oy);
  ctx.lineTo(ox + w * 0.86, oy + 5);
  ctx.lineTo(ox + w, oy + h * 0.48);
  ctx.lineTo(ox + w - 4, oy + h);
  ctx.closePath();

  const bGrad = ctx.createLinearGradient(ox, oy, ox, oy + h);
  bGrad.addColorStop(0.0, '#475569');
  bGrad.addColorStop(1.0, '#1e293b');
  ctx.fillStyle = bGrad;
  ctx.fill();

  if (isImageReady(_rockTileImg)) {
    const pat = ctx.createPattern(_rockTileImg, 'repeat');
    if (pat) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = pat;
      ctx.fillRect(ox - 4, oy - 4, w + 8, h + 8);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.30)';
      ctx.fillRect(ox, oy + h * 0.45, w, h * 0.55);
      ctx.restore();
    }
  }

  ctx.strokeStyle = '#091017';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Czapa naturalnego mchu na szczycie glazu
  ctx.fillStyle = '#255231';
  ctx.beginPath();
  ctx.moveTo(ox + w * 0.14, oy + 8);
  ctx.quadraticCurveTo(ox + w * 0.48, oy - 2, ox + w * 0.88, oy + 9);
  ctx.quadraticCurveTo(ox + w * 0.72, oy + 18, ox + w * 0.54, oy + 12);
  ctx.quadraticCurveTo(ox + w * 0.34, oy + 20, ox + w * 0.14, oy + 8);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#6c9350';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(ox + w * 0.20, oy + 4);
  ctx.lineTo(ox + w * 0.56, oy + 1);
  ctx.lineTo(ox + w * 0.83, oy + 5);
  ctx.stroke();

  if (damageTier >= 1) {
    ctx.strokeStyle = '#090d14';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ox + w * 0.48, oy + 6);
    ctx.lineTo(ox + w * 0.36, oy + h * 0.52);
    ctx.lineTo(ox + w * 0.54, oy + h - 4);
    if (damageTier >= 2) {
      ctx.moveTo(ox + w * 0.72, oy + 12);
      ctx.lineTo(ox + w * 0.58, oy + h * 0.58);
    }
    ctx.stroke();
  }
}

function buildCoverCacheEntry(cov) {
  if (typeof document === 'undefined' || !cov) return null;
  const pad = 8;
  const logicalW = Math.ceil((cov.w || 72) + pad * 2);
  const logicalH = Math.ceil((cov.h || 52) + pad * 2);
  const stages = [];

  for (let tier = 0; tier < 3; tier++) {
    const canvas = document.createElement('canvas');
    canvas.width = logicalW;
    canvas.height = logicalH;
    const octx = canvas.getContext('2d');
    if (!octx) return null;
    renderCoverStageToContext(octx, cov.w || 72, cov.h || 52, pad, tier);
    stages.push(canvas);
  }
  _cacheBuildCount++;
  return { stages, pad, logicalW, logicalH };
}

export function initArena1GeometryCache() {
  ensureGeometryAssets();
  if (typeof document === 'undefined') return _mountainCache;
  for (let i = 0; i < ARENA_1_MOUNTAINS.length; i++) {
    const m = ARENA_1_MOUNTAINS[i];
    if (!m || _mountainCache.has(m.id)) continue;
    const entry = buildMountainCacheEntry(m);
    if (entry) _mountainCache.set(m.id, entry);
  }
  for (let i = 0; i < ARENA_1_COVERS.length; i++) {
    const cov = ARENA_1_COVERS[i];
    if (!cov || _coverCache.has(cov.id)) continue;
    const entry = buildCoverCacheEntry(cov);
    if (entry) _coverCache.set(cov.id, entry);
  }
  return _mountainCache;
}

export function resetArena1GeometryCache() {
  _mountainCache.clear();
  _coverCache.clear();
  return initArena1GeometryCache();
}

export function getArena1MountainCacheStatus() {
  let totalPixels = 0;
  let maxBufferDim = 0;
  const buffers = [];
  for (const [id, entry] of _mountainCache.entries()) {
    const w = entry?.pixelW || entry?.canvas?.width || 0;
    const h = entry?.pixelH || entry?.canvas?.height || 0;
    const pixels = w * h;
    totalPixels += pixels;
    if (w > maxBufferDim) maxBufferDim = w;
    if (h > maxBufferDim) maxBufferDim = h;
    buffers.push({ id, width: w, height: h, pixels, bytes: pixels * 4 });
  }
  return {
    totalMountains: ARENA_1_MOUNTAINS.length,
    cachedCount: _mountainCache.size,
    coverCachedCount: _coverCache.size,
    keys: Array.from(_mountainCache.keys()),
    totalPixels,
    estimatedGpuBytes: totalPixels * 4,
    maxBufferDim,
    cacheBuilds: _cacheBuildCount,
    lastDrawnMountains: _lastDrawnMountains,
    lastDrawnCovers: _lastDrawnCovers,
    buffers,
    rockTileLoaded: isImageReady(_rockTileImg),
    rootsSheetLoaded: isImageReady(_rootsSheetImg),
    treesSheetLoaded: isImageReady(_treesSheetImg)
  };
}

export function drawArena1Mountains(ctx, camera) {
  if (!ctx) return;
  ensureGeometryAssets();
  const view = getCameraWorldView(ctx, camera, 80, 120);
  let drawn = 0;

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
        entry.worldX + entry.logicalW < view.left ||
        entry.worldX > view.right ||
        entry.worldY + entry.logicalH < view.top ||
        entry.worldY > view.bottom
      ) {
        continue;
      }
      ctx.drawImage(entry.canvas, entry.worldX, entry.worldY, entry.logicalW, entry.logicalH);
      drawn++;
    } else {
      const b = m._polyBounds || { minX: m.x, maxX: m.x + m.w, minY: m.y, maxY: m.y + m.h };
      if (
        b.maxX + 30 < view.left ||
        b.minX - 30 > view.right ||
        b.maxY + 320 < view.top ||
        b.minY - 30 > view.bottom
      ) {
        continue;
      }
      renderMountainToContext(ctx, m, 0, 0);
      drawn++;
    }
  }
  _lastDrawnMountains = drawn;
}

export function drawArena1MossyCovers(ctx, camera) {
  if (!ctx) return;
  const activeList = (typeof window !== 'undefined' && Array.isArray(window.ARENA_PLATFORMS))
    ? window.ARENA_PLATFORMS.filter(p => p && p.isCover && p.type === 'mossy_boulder')
    : ARENA_1_COVERS;

  const view = getCameraWorldView(ctx, camera, 40, 40);
  let drawn = 0;

  for (let i = 0; i < activeList.length; i++) {
    const c = activeList[i];
    if (!c || c.intact === false || c.solid === false || c.hp <= 0) continue;
    if (
      c.x + c.w < view.left ||
      c.x > view.right ||
      c.y + c.h < view.top ||
      c.y > view.bottom
    ) {
      continue;
    }

    let entry = _coverCache.get(c.id);
    if (!entry && typeof document !== 'undefined') {
      entry = buildCoverCacheEntry(c);
      if (entry) _coverCache.set(c.id, entry);
    }

    const hpRatio = c.maxHp > 0 ? (c.hp / c.maxHp) : 1;
    const tier = hpRatio < 0.40 ? 2 : (hpRatio < 0.75 ? 1 : 0);

    if (entry && entry.stages[tier]) {
      // ZERO ctx.clip(), ZERO createPattern(), ZERO gradientow na glownym canvasie!
      ctx.drawImage(entry.stages[tier], c.x - entry.pad, c.y - entry.pad, entry.logicalW, entry.logicalH);
      drawn++;
    } else {
      // Prosty fallback bez clip() i bez createPattern() dla srodowisk bez DOM
      ctx.fillStyle = '#334155';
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
      ctx.strokeStyle = '#091017';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      drawn++;
    }
  }
  _lastDrawnCovers = drawn;
}
