// =========================================================================
// DEV/COLLISIONEDITORGEOMETRY.JS - GEOMETRIA LUKOW, WIELOKATOW, SNAP I LOG
// Wydzielone funkcje matematyczne dla collisionEditor.js (ZERO EMOJIS).
// =========================================================================

const clamp = (v, lo, hi) => (v < lo ? lo : (v > hi ? hi : v));

export const COLLISION_PRESETS = {
  SOLID:   { label: 'Twardy strop',     tag: 'STROP',   blocksMovement: true,  oneWay: false, allowDropThrough: false, blocksBullets: true,  isCover: false },
  ONEWAY:  { label: 'Przelot + zeskok', tag: 'PRZELOT', blocksMovement: true,  oneWay: true,  allowDropThrough: true,  blocksBullets: false, isCover: false },
  PIPE_P1: { label: 'Rura P1',          tag: 'RURA P1', blocksMovement: true,  oneWay: true,  allowDropThrough: true,  blocksBullets: true,  isCover: false },
  COVER:   { label: 'Oslona (bloczek)', tag: 'OSLONA',  blocksMovement: true,  oneWay: false, allowDropThrough: false, blocksBullets: true,  isCover: true  },
  BARRIER: { label: 'Bariera',          tag: 'BARIERA', blocksMovement: true,  oneWay: false, allowDropThrough: false, blocksBullets: false, isCover: false },
  DECOR:   { label: 'Dekoracja',        tag: 'DEKOR',   blocksMovement: false, oneWay: false, allowDropThrough: false, blocksBullets: false, isCover: false }
};

export function getPresetForFlags(f) {
  if (!f.blocksMovement) return COLLISION_PRESETS.DECOR;
  if (f.isCover && !f.oneWay) return COLLISION_PRESETS.COVER;
  if (f.oneWay && f.allowDropThrough && f.blocksBullets) return COLLISION_PRESETS.PIPE_P1;
  if (f.oneWay && f.allowDropThrough && !f.blocksBullets) return COLLISION_PRESETS.ONEWAY;
  if (!f.oneWay && !f.blocksBullets && !f.isCover) return COLLISION_PRESETS.BARRIER;
  if (!f.oneWay && !f.allowDropThrough && f.blocksBullets && !f.isCover) return COLLISION_PRESETS.SOLID;
  return { label: 'Wlasne', tag: f.oneWay ? (f.blocksBullets ? 'RURA P1' : 'PRZELOT') : (f.isCover ? 'OSLONA' : (f.blocksBullets ? 'STROP' : 'BARIERA')) };
}

export function getFlagsStyle(f) {
  if (!f.blocksMovement) {
    return { stroke: 'rgba(148,163,184,0.85)', fill: 'rgba(148,163,184,0.08)', node: '#94a3b8', top: 'rgba(148,163,184,0.85)', tag: 'DEKOR', dashed: true };
  }
  if (f.isCover && !f.oneWay) {
    return { stroke: 'rgba(251,146,60,0.92)', fill: 'rgba(251,146,60,0.14)', node: '#fb923c', top: 'rgba(253,186,116,0.96)', tag: 'OSLONA', dashed: false };
  }
  if (f.oneWay && f.blocksBullets) {
    return { stroke: 'rgba(34,197,94,0.92)', fill: 'rgba(34,197,94,0.12)', node: '#22c55e', top: 'rgba(134,239,172,0.96)', tag: 'RURA P1', dashed: false };
  }
  if (f.oneWay) {
    return { stroke: 'rgba(56,189,248,0.92)', fill: 'rgba(56,189,248,0.10)', node: '#38bdf8', top: 'rgba(250,204,21,0.96)', tag: 'PRZELOT', dashed: false };
  }
  if (!f.blocksBullets) {
    return { stroke: 'rgba(168,85,247,0.92)', fill: 'rgba(168,85,247,0.12)', node: '#a855f7', top: 'rgba(216,180,254,0.96)', tag: 'BARIERA', dashed: false };
  }
  return { stroke: 'rgba(248,113,113,0.90)', fill: 'rgba(248,113,113,0.10)', node: '#f87171', top: 'rgba(205,255,64,0.96)', tag: 'STROP', dashed: false };
}

export function getPolygonSignedArea2(poly) {
  if (!Array.isArray(poly) || poly.length < 3) return 0;
  let area2 = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    area2 += (b.x - a.x) * (b.y + a.y);
  }
  return area2;
}

export function ensureClockwisePolygon(poly) {
  if (!Array.isArray(poly)) return [];
  const clean = [];
  for (let i = 0; i < poly.length; i++) {
    const pt = { x: Math.round(poly[i].x), y: Math.round(poly[i].y) };
    const prev = clean[clean.length - 1];
    if (!prev || prev.x !== pt.x || prev.y !== pt.y) clean.push(pt);
  }
  if (clean.length > 2) {
    const first = clean[0], last = clean[clean.length - 1];
    if (first.x === last.x && first.y === last.y) clean.pop();
  }
  if (clean.length >= 3 && getPolygonSignedArea2(clean) > 0) clean.reverse();
  return clean;
}

export function computeCustomLinePolygon(start, end, thickness = 24) {
  const x1 = Math.round(start.x), y1 = Math.round(start.y), x2 = Math.round(end.x), y2 = Math.round(end.y);
  const t = Math.max(6, Math.round(Number(thickness) || 24));
  let p0, p1, p2, p3;
  if (Math.abs(x2 - x1) >= Math.abs(y2 - y1)) {
    const lf = x1 <= x2, lx = lf ? x1 : x2, ly = lf ? y1 : y2, rx = (lf ? x2 : x1), ry = lf ? y2 : y1;
    const adjRx = (rx === lx) ? lx + 4 : rx;
    p0 = { x: lx, y: ly }; p1 = { x: adjRx, y: ry }; p2 = { x: adjRx, y: ry + t }; p3 = { x: lx, y: ly + t };
  } else {
    const tf = y1 <= y2, tx = tf ? x1 : x2, ty = tf ? y1 : y2, bx = tf ? x2 : x1, by = tf ? y2 : y1;
    const adjBy = (by === ty) ? ty + 4 : by, half = Math.round(t * 0.5);
    p0 = { x: tx - half, y: ty }; p1 = { x: tx + half, y: ty }; p2 = { x: bx + half, y: adjBy }; p3 = { x: bx - half, y: adjBy };
  }
  return { polygon: ensureClockwisePolygon([p0, p1, p2, p3]), surfacePoints: [{ x: p0.x, y: p0.y }, { x: p1.x, y: p1.y }] };
}

export function computeDefaultArcControlPoint(start, end) {
  const dx = end.x - start.x, dy = end.y - start.y, len = Math.hypot(dx, dy);
  const mx = (start.x + end.x) * 0.5, my = (start.y + end.y) * 0.5;
  if (len < 1e-3) return { x: Math.round(mx), y: Math.round(my - 40) };
  let nx = dy / len, ny = -dx / len;
  if (ny > 0) { nx = -nx; ny = -ny; }
  const offset = clamp(len * 0.3, 28, 120);
  return { x: Math.round(mx + nx * offset), y: Math.round(my + ny * offset) };
}

export function sampleQuadraticBezier(start, ctrl, end, segments = 6) {
  const segs = clamp(Math.round(Number(segments) || 6), 2, 24);
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, u = 1 - t;
    pts.push({
      x: u * u * start.x + 2 * u * t * ctrl.x + t * t * end.x,
      y: u * u * start.y + 2 * u * t * ctrl.y + t * t * end.y
    });
  }
  return pts;
}

function buildRibbonFromCenterline(curvePts, tangents, thickness) {
  const half = clamp(Math.round(Number(thickness) || 24), 6, 200) * 0.5;
  const sideA = [], sideB = [];
  for (let i = 0; i < curvePts.length; i++) {
    const pt = curvePts[i], tg = tangents[i];
    const len = Math.hypot(tg.x, tg.y) || 1;
    const nx = tg.y / len, ny = -tg.x / len;
    const scale = typeof tg.miter === 'number' ? tg.miter : 1;
    sideA.push({ x: Math.round(pt.x + nx * half * scale), y: Math.round(pt.y + ny * half * scale) });
    sideB.push({ x: Math.round(pt.x - nx * half * scale), y: Math.round(pt.y - ny * half * scale) });
  }
  const avgYA = sideA.reduce((s, p) => s + p.y, 0) / Math.max(1, sideA.length);
  const avgYB = sideB.reduce((s, p) => s + p.y, 0) / Math.max(1, sideB.length);
  const topSide = (avgYA <= avgYB ? sideA : sideB).map(p => ({ x: p.x, y: p.y }));
  if (topSide.length >= 2 && topSide[0].x > topSide[topSide.length - 1].x) topSide.reverse();
  const poly = ensureClockwisePolygon([...sideA, ...sideB.slice().reverse()]);
  return { polygon: poly, surfacePoints: topSide };
}

export function computeCustomArcPolygon(start, ctrl, end, thickness = 24, segments = 6) {
  const segs = clamp(Math.round(Number(segments) || 6), 2, 24);
  const curvePoints = sampleQuadraticBezier(start, ctrl, end, segs);
  const chordX = end.x - start.x, chordY = end.y - start.y;
  const tangents = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, u = 1 - t;
    let tx = 2 * u * (ctrl.x - start.x) + 2 * t * (end.x - ctrl.x);
    let ty = 2 * u * (ctrl.y - start.y) + 2 * t * (end.y - ctrl.y);
    if (Math.hypot(tx, ty) < 1e-4) { tx = chordX; ty = chordY; }
    if (Math.hypot(tx, ty) < 1e-4) { tx = 1; ty = 0; }
    tangents.push({ x: tx, y: ty, miter: 1 });
  }
  const { polygon, surfacePoints } = buildRibbonFromCenterline(curvePoints, tangents, thickness);
  return { polygon, surfacePoints, curvePoints };
}

export function computeCustomPolylineRibbon(points, thickness = 24) {
  if (!Array.isArray(points) || points.length < 2) return { polygon: [], surfacePoints: [] };
  const clean = points.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) }));
  const tangents = [];
  for (let i = 0; i < clean.length; i++) {
    if (i === 0) {
      const dx = clean[1].x - clean[0].x, dy = clean[1].y - clean[0].y;
      tangents.push({ x: Math.hypot(dx, dy) > 1e-4 ? dx : 1, y: Math.hypot(dx, dy) > 1e-4 ? dy : 0, miter: 1 });
    } else if (i === clean.length - 1) {
      const dx = clean[i].x - clean[i - 1].x, dy = clean[i].y - clean[i - 1].y;
      tangents.push({ x: Math.hypot(dx, dy) > 1e-4 ? dx : 1, y: Math.hypot(dx, dy) > 1e-4 ? dy : 0, miter: 1 });
    } else {
      const d1x = clean[i].x - clean[i - 1].x, d1y = clean[i].y - clean[i - 1].y;
      const d2x = clean[i + 1].x - clean[i].x, d2y = clean[i + 1].y - clean[i].y;
      const l1 = Math.hypot(d1x, d1y) || 1, l2 = Math.hypot(d2x, d2y) || 1;
      const u1x = d1x / l1, u1y = d1y / l1, u2x = d2x / l2, u2y = d2y / l2;
      let tx = u1x + u2x, ty = u1y + u2y;
      const tl = Math.hypot(tx, ty);
      if (tl < 1e-3) {
        tangents.push({ x: u1x, y: u1y, miter: 1 });
      } else {
        tx /= tl; ty /= tl;
        const n1x = u1y, n1y = -u1x, mx = ty, my = -tx;
        const dot = Math.abs(mx * n1x + my * n1y);
        const miter = dot > 0.2 ? Math.min(2.2, 1 / dot) : 2.2;
        tangents.push({ x: tx, y: ty, miter });
      }
    }
  }
  return buildRibbonFromCenterline(clean, tangents, thickness);
}

export function computeCustomClosedPolygon(points) {
  if (!Array.isArray(points) || points.length < 3) return { polygon: [], surfacePoints: [] };
  const polygon = ensureClockwisePolygon(points);
  const surfacePoints = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    const ex = b.x - a.x, ey = b.y - a.y, len = Math.hypot(ex, ey);
    if (len > 1e-4 && (-ex / len) < -0.55) {
      if (surfacePoints.length === 0) surfacePoints.push({ x: a.x, y: a.y });
      surfacePoints.push({ x: b.x, y: b.y });
    }
  }
  return { polygon, surfacePoints };
}

export function findSnapTarget(wx, wy, snapRadiusWorld, platformsList, getPlatformKey, excludeKey = null, extraPoints = null) {
  let best = null, bestDist = snapRadiusWorld;
  const checkPt = (x, y, sourceKey) => {
    const d = Math.hypot(wx - x, wy - y);
    if (d <= bestDist) { bestDist = d; best = { x: Math.round(x), y: Math.round(y), sourceKey }; }
  };
  if (Array.isArray(extraPoints)) {
    for (let i = 0; i < extraPoints.length; i++) checkPt(extraPoints[i].x, extraPoints[i].y, 'pending');
  }
  if (Array.isArray(platformsList)) {
    for (let i = 0; i < platformsList.length; i++) {
      const p = platformsList[i];
      if (!p || p.deletedByEditor || p.intact === false || p.destroyed) continue;
      const key = getPlatformKey(p, i);
      if (excludeKey && key === excludeKey) continue;
      if (p.lineStart && p.lineEnd) { checkPt(p.lineStart.x, p.lineStart.y, key); checkPt(p.lineEnd.x, p.lineEnd.y, key); }
      if (p.arcStart && p.arcEnd) { checkPt(p.arcStart.x, p.arcStart.y, key); checkPt(p.arcEnd.x, p.arcEnd.y, key); }
      if (Array.isArray(p.polyPoints)) {
        for (let k = 0; k < p.polyPoints.length; k++) checkPt(p.polyPoints[k].x, p.polyPoints[k].y, key);
      }
      if (Array.isArray(p.polygon)) {
        for (let k = 0; k < p.polygon.length; k++) checkPt(p.polygon[k].x, p.polygon[k].y, key);
      } else if (Array.isArray(p.surfacePoints)) {
        for (let k = 0; k < p.surfacePoints.length; k++) checkPt(p.surfacePoints[k].x, p.surfacePoints[k].y, key);
      } else if (typeof p.x === 'number' && typeof p.y === 'number') {
        const w = p.w ?? p.width ?? 0, h = p.h ?? p.height ?? 0;
        if (w > 0 && h > 0 && w <= 12000 && h <= 12000) {
          checkPt(p.x, p.y, key); checkPt(p.x + w, p.y, key);
          checkPt(p.x + w, p.y + h, key); checkPt(p.x, p.y + h, key);
        }
      }
    }
  }
  return best;
}

const ptsEqual = (a, b) => (!Array.isArray(a) && !Array.isArray(b)) || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((pt, i) => Math.round(pt.x) === Math.round(b[i].x) && Math.round(pt.y) === Math.round(b[i].y)));
const flagsEqual = (a, b) => a.blocksMovement === b.blocksMovement && a.oneWay === b.oneWay && a.allowDropThrough === b.allowDropThrough && a.blocksBullets === b.blocksBullets && a.isCover === b.isCover;
export const fmtPtsInline = (arr) => arr.map(pt => `{ x: ${Math.round(pt.x)}, y: ${Math.round(pt.y)} }`).join(', ');
const fmtFlags = (f) => `blocksMovement: ${f.blocksMovement}, oneWay: ${f.oneWay}, allowDropThrough: ${f.allowDropThrough}, blocksBullets: ${f.blocksBullets}, isCover: ${f.isCover}`;

export function formatAgentCollisionLog({ arenaKey, arenaId, targetFile, list, baselines, readCollisionFlags, getPlatformKey }) {
  const deletedIds = [], changedLines = [], customLines = [];
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p) continue;
    const key = getPlatformKey(p, i);
    if (p.deletedByEditor) { deletedIds.push(`- ${key}`); continue; }
    const curFlags = readCollisionFlags(p), curPreset = getPresetForFlags(curFlags).label;
    if (p.isCustomDrawn) {
      const kind = p.customKind || 'line';
      let ctrlInfo = '';
      if (kind === 'arc') {
        const a = p.arcStart || { x: p.x, y: p.y }, c = p.arcCtrl || a, b = p.arcEnd || a;
        ctrlInfo = `customKind: "arc", A(${Math.round(a.x)}, ${Math.round(a.y)}), C(${Math.round(c.x)}, ${Math.round(c.y)}), B(${Math.round(b.x)}, ${Math.round(b.y)}), segments: ${p.arcSegments || 6}, thickness: ${p.lineThickness || 24}`;
      } else if (kind === 'polyline') {
        ctrlInfo = `customKind: "polyline", points: ${(p.polyPoints || []).length}, thickness: ${p.lineThickness || 24}`;
      } else if (kind === 'polygon') {
        ctrlInfo = `customKind: "polygon", vertices: ${(p.polygon || []).length}`;
      } else {
        const a = p.lineStart || { x: p.x, y: p.y }, b = p.lineEnd || { x: p.x + p.w, y: p.y };
        ctrlInfo = `customKind: "line", A(${Math.round(a.x)}, ${Math.round(a.y)}) -> B(${Math.round(b.x)}, ${Math.round(b.y)}), thickness: ${p.lineThickness || 24}`;
      }
      customLines.push(`- ${key}: ${ctrlInfo}, preset: "${curPreset}"\n  flags: { ${fmtFlags(curFlags)} }\n  polygon: [ ${fmtPtsInline(p.polygon || [])} ]`);
      continue;
    }
    const base = baselines.get(`${arenaKey}:${key}`);
    if (!base) continue;
    const fChanged = !flagsEqual(base.flags, curFlags);
    const cChanged = base.kind === 'poly' ? (!ptsEqual(base.polygon, p.polygon) || !ptsEqual(base.surfacePoints, p.surfacePoints))
      : (base.x !== Math.round(p.x) || base.y !== Math.round(p.y) || base.w !== Math.round(p.w ?? p.width ?? 0) || base.h !== Math.round(p.h ?? p.height ?? 0));
    if (!fChanged && !cChanged) continue;
    let entry = `- ${key}:`;
    if (fChanged) entry += `\n  preset/flagi: "${getPresetForFlags(base.flags).label}" -> "${curPreset}" | { ${fmtFlags(curFlags)} }`;
    if (cChanged || !fChanged) {
      entry += Array.isArray(p.polygon) && p.polygon.length >= 3
        ? `\n  polygon: [ ${fmtPtsInline(p.polygon)} ]`
        : `\n  rect: { x: ${Math.round(p.x)}, y: ${Math.round(p.y)}, w: ${Math.round(p.w ?? p.width ?? 0)}, h: ${Math.round(p.h ?? p.height ?? 0)} }`;
    }
    changedLines.push(entry);
  }
  return [
    `Zastosuj ponizsze zmiany kolizji w pliku ${targetFile} dla areny ${arenaKey} (${arenaId}):`, '',
    '[USUNIETE ISTNIEJACE KOLIZJE]', deletedIds.length ? deletedIds.join('\n') : '(brak usunietych kolizji)', '',
    '[ZMIENIONE ISTNIEJACE KOLIZJE]', changedLines.length ? changedLines.join('\n') : '(brak zmian istniejacych obiektow)', '',
    '[NOWE NARYSOWANE KOLIZJE (LINIE / LUKI / WIELOKATY)]', customLines.length ? customLines.join('\n') : '(brak nowych ksztaltow)'
  ].join('\n');
}
