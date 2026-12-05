// =========================================================================
// OBSTACLES/POLYGONCOLLISION.JS - KOLIZJE ZAMKNIETYCH WIELOKATOW SKALNYCH
// Czysty modul matematyczny (0 importow, 0 cykli, ZERO EMOJIS)
// =========================================================================

export function computePolygonBounds(poly) {
  if (!Array.isArray(poly) || poly.length === 0) {
    return { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, maxX, minY, maxY };
}

function pointToSegmentDistSq(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-8) {
    const ex = px - ax;
    const ey = py - ay;
    return { distSq: ex * ex + ey * ey, qx: ax, qy: ay };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const qx = ax + t * dx;
  const qy = ay + t * dy;
  const ex = px - qx;
  const ey = py - qy;
  return { distSq: ex * ex + ey * ey, qx, qy };
}

export function pointInPolygon(px, py, poly) {
  if (!Array.isArray(poly) || poly.length < 3) return false;
  let inside = false;
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;

    // Punkt lezacy dokladnie na krawedzi uznajemy za bedacy wewnatrz
    if (pointToSegmentDistSq(px, py, xi, yi, xj, yj).distSq <= 1e-4) {
      return true;
    }

    const intersect = ((yi > py) !== (yj > py)) &&
      (px < ((xj - xi) * (py - yi)) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

export function getPolygonVerticalSpanAtX(poly, px) {
  if (!Array.isArray(poly) || poly.length < 3) return null;
  let minY = Infinity;
  let maxY = -Infinity;
  let hitCount = 0;
  const n = poly.length;

  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const minEx = a.x < b.x ? a.x : b.x;
    const maxEx = a.x > b.x ? a.x : b.x;
    if (px < minEx - 1e-6 || px > maxEx + 1e-6) continue;

    const dx = b.x - a.x;
    if (Math.abs(dx) <= 1e-6) {
      if (a.y < minY) minY = a.y;
      if (a.y > maxY) maxY = a.y;
      if (b.y < minY) minY = b.y;
      if (b.y > maxY) maxY = b.y;
      hitCount++;
      continue;
    }

    const t = Math.max(0, Math.min(1, (px - a.x) / dx));
    const y = a.y + t * (b.y - a.y);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    hitCount++;
  }

  return (hitCount > 0 && minY <= maxY) ? { minY, maxY } : null;
}

export function getPolygonHorizontalSpanAtY(poly, py) {
  const spans = getPolygonHorizontalSpansAtY(poly, py);
  if (spans.length === 0) return null;
  let minX = spans[0].minX;
  let maxX = spans[0].maxX;
  for (let i = 1; i < spans.length; i++) {
    if (spans[i].minX < minX) minX = spans[i].minX;
    if (spans[i].maxX > maxX) maxX = spans[i].maxX;
  }
  return { minX, maxX };
}

function getPolygonHorizontalSpansAtY(poly, py) {
  if (!Array.isArray(poly) || poly.length < 3) return [];
  const xs = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    if ((a.y <= py && b.y > py) || (b.y <= py && a.y > py)) {
      const t = (py - a.y) / (b.y - a.y);
      xs.push(a.x + t * (b.x - a.x));
    }
  }
  if (xs.length < 2) return [];
  xs.sort((u, v) => u - v);
  const spans = [];
  for (let i = 0; i + 1 < xs.length; i += 2) {
    spans.push({ minX: xs[i], maxX: xs[i + 1] });
  }
  return spans;
}

export function getSegmentPolygonIntersection(x1, y1, x2, y2, poly, bounds = null) {
  if (!Array.isArray(poly) || poly.length < 3) return null;
  const b = bounds || computePolygonBounds(poly);
  const rMinX = x1 < x2 ? x1 : x2;
  const rMaxX = x1 > x2 ? x1 : x2;
  const rMinY = y1 < y2 ? y1 : y2;
  const rMaxY = y1 > y2 ? y1 : y2;

  if (rMaxX < b.minX || rMinX > b.maxX || rMaxY < b.minY || rMinY > b.maxY) {
    return null;
  }

  if (pointInPolygon(x1, y1, poly)) {
    return { hit: true, t: 0, x: x1, y: y1, nx: 0, ny: -1 };
  }

  const d1x = x2 - x1;
  const d1y = y2 - y1;
  let bestHit = null;
  const n = poly.length;

  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const c = poly[(i + 1) % n];
    const d2x = c.x - a.x;
    const d2y = c.y - a.y;
    const denom = d1x * d2y - d1y * d2x;
    if (Math.abs(denom) < 1e-6) continue;

    const u = ((a.x - x1) * d2y - (a.y - y1) * d2x) / denom;
    const v = ((a.x - x1) * d1y - (a.y - y1) * d1x) / denom;
    if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
      if (!bestHit || u < bestHit.t) {
        const len = Math.hypot(d2x, d2y) || 1;
        // Dla wielokata o obiegu zgodnym z ruchem wskazowek zegara (Y w dol) normalna zewnetrzna = (d2y, -d2x)
        let nx = d2y / len;
        let ny = -d2x / len;
        if (nx * d1x + ny * d1y > 0) {
          nx = -nx;
          ny = -ny;
        }
        bestHit = {
          hit: true,
          t: u,
          x: x1 + d1x * u,
          y: y1 + d1y * u,
          nx,
          ny
        };
      }
    }
  }

  return bestHit;
}

export function resolveAABBvsClosedPolygon(boxX, boxY, boxW, boxH, poly, bounds = null, opts = {}) {
  if (!Array.isArray(poly) || poly.length < 3) return null;
  const b = bounds || computePolygonBounds(poly);
  const boxRight = boxX + boxW;
  const boxBottom = boxY + boxH;

  if (boxRight <= b.minX || boxX >= b.maxX || boxBottom <= b.minY || boxY >= b.maxY) {
    return null;
  }

  // Zbierz punkty probkowania X wewnatrz szerokosci AABB + wierzcholki wielokata w tym przedziale
  const sampleXs = [
    Math.max(b.minX + 0.5, boxX + 1),
    boxX + boxW * 0.5,
    Math.min(b.maxX - 0.5, boxRight - 1)
  ];
  for (let i = 0; i < poly.length; i++) {
    const vx = poly[i].x;
    if (vx > boxX + 0.5 && vx < boxRight - 0.5) {
      sampleXs.push(vx);
    }
  }

  let minPolyTopY = Infinity;
  let maxPolyBotY = -Infinity;
  let hasOverlap = false;

  for (let i = 0; i < sampleXs.length; i++) {
    const sx = sampleXs[i];
    if (sx < boxX || sx > boxRight) continue;
    const span = getPolygonVerticalSpanAtX(poly, sx);
    if (!span) continue;
    if (boxBottom > span.minY + 1 && boxY < span.maxY - 1) {
      hasOverlap = true;
      if (span.minY < minPolyTopY) minPolyTopY = span.minY;
      if (span.maxY > maxPolyBotY) maxPolyBotY = span.maxY;
    }
  }

  if (!hasOverlap) return null;

  // Ochrona plynnego chodu po pofaldowanym grzbiecie gornym (5-18 deg): brak haczenia w fazie X
  if (boxBottom <= minPolyTopY + 16 && boxY < minPolyTopY) {
    return null;
  }

  const pushDown = maxPolyBotY - boxY;
  const pushUp = boxBottom - minPolyTopY;
  const prevBottom = (typeof opts.prevBottom === 'number') ? opts.prevBottom : boxBottom;
  const prevTop = (typeof opts.prevTop === 'number') ? opts.prevTop : boxY;
  const vy = (typeof opts.vy === 'number') ? opts.vy : 0;

  // Probkowanie poziomych przedzialow na wysokosci AABB + wewnetrznych wierzcholkow
  const sampleYs = [boxY + 3, boxY + boxH * 0.5, boxBottom - 3];
  for (let i = 0; i < poly.length; i++) {
    const vyPt = poly[i].y;
    if (vyPt > boxY + 1 && vyPt < boxBottom - 1) {
      sampleYs.push(vyPt);
    }
  }

  let bestPushLeft = 0;
  let bestPushRight = 0;
  let hasHorizontalPush = false;

  for (let i = 0; i < sampleYs.length; i++) {
    const sy = sampleYs[i];
    const hSpans = getPolygonHorizontalSpansAtY(poly, sy);
    for (let s = 0; s < hSpans.length; s++) {
      const sp = hSpans[s];
      if (boxRight > sp.minX + 0.5 && boxX < sp.maxX - 0.5) {
        hasHorizontalPush = true;
        const pLeft = boxRight - sp.minX;
        const pRight = sp.maxX - boxX;
        if (pLeft > bestPushLeft) bestPushLeft = pLeft;
        if (pRight > bestPushRight) bestPushRight = pRight;
      }
    }
  }

  // Wybierz minimalne wypchniecie sposrod poprawnych kierunkow
  let best = { hit: true, axis: 'y', dx: 0, dy: pushDown, pen: pushDown };

  // Jesli gracz lecial w gore i uderzyl w sufit skaly, preferuj wypchniecie w dol
  if (vy < 0 && prevTop >= maxPolyBotY - 24 && pushDown <= 42) {
    return { hit: true, axis: 'y', dx: 0, dy: pushDown };
  }

  const allowPushUp = (pushUp > 0 && pushUp <= 26 && prevBottom <= minPolyTopY + 26 && vy >= -1);
  if (allowPushUp && pushUp < best.pen) {
    best = { hit: true, axis: 'y', dx: 0, dy: -pushUp, pen: pushUp };
  }

  if (hasHorizontalPush) {
    if (bestPushLeft > 0 && bestPushLeft < best.pen) {
      best = { hit: true, axis: 'x', dx: -bestPushLeft, dy: 0, pen: bestPushLeft };
    }
    if (bestPushRight > 0 && bestPushRight < best.pen) {
      best = { hit: true, axis: 'x', dx: bestPushRight, dy: 0, pen: bestPushRight };
    }
  }

  return { hit: true, axis: best.axis, dx: best.dx, dy: best.dy };
}

export function resolveCircleVsClosedPolygon(cx, cy, r, poly, bounds = null) {
  if (!Array.isArray(poly) || poly.length < 3) return null;
  const b = bounds || computePolygonBounds(poly);
  if (cx + r < b.minX || cx - r > b.maxX || cy + r < b.minY || cy - r > b.maxY) {
    return null;
  }

  let minDistSq = Infinity;
  let closestX = cx;
  let closestY = cy;
  const n = poly.length;

  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const c = poly[(i + 1) % n];
    const res = pointToSegmentDistSq(cx, cy, a.x, a.y, c.x, c.y);
    if (res.distSq < minDistSq) {
      minDistSq = res.distSq;
      closestX = res.qx;
      closestY = res.qy;
    }
  }

  const minDist = Math.sqrt(minDistSq);
  const inside = pointInPolygon(cx, cy, poly);
  if (!inside && minDist >= r) return null;

  let nx = cx - closestX;
  let ny = cy - closestY;
  const nLen = Math.hypot(nx, ny);
  if (nLen > 1e-5) {
    nx /= nLen;
    ny /= nLen;
    if (inside) {
      nx = -nx;
      ny = -ny;
    }
  } else {
    nx = 0;
    ny = -1;
  }

  const pen = inside ? (r + minDist) : (r - minDist);
  return {
    hit: true,
    nx,
    ny,
    pen,
    hitX: closestX,
    hitY: closestY
  };
}
