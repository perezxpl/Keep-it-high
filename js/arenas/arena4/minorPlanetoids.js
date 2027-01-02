// =========================================================================
// ARENAS/ARENA4/MINORPLANETOIDS.JS - 4 MNIEJSZE PLANETOIDY PRZESIADKOWE (M-01..M-04)
// Zewnetrzny pierscien wokol P-01 / P-02 / P-03 (bez zaslaniania linii strzalow).
// Czysty modul DAG (0 cykli). ZERO shadowBlur, ZERO gradientow, ZERO ctx.filter,
// ZERO Math.hypot, ZERO alokacji w update() / draw(). ZERO EMOJIS.
// =========================================================================

import { ARENA_4_WORLD_W, ARENA_4_WORLD_H } from './layout.js';
import {
  WALKABLE_POLYGON_NY_THRESHOLD,
  resolveAABBvsClosedPolygon,
  intersectSegmentWithClosedPolygon,
  getPolygonEdgeOutwardNormal
} from '../../obstacles/polygonCollision.js';
import { getPlayerColliderHeight } from '../../player/postureClearance.js';
import { isDrawableImage } from './assets.js';

export const MINOR_PLANETOIDS_SPRITE_PATH = 'assets/arena4/minor_planetoids_sheet.webp';
export const MINOR_PLANETOIDS_SHEET_COLS = 2;
export const MINOR_PLANETOIDS_SHEET_ROWS = 2;
export const MINOR_PLANETOID_COUNT = 4;

let _minorSheetImg = null;
let _minorSheetLoading = false;

export function getMinorPlanetoidsSheetImage() {
  if (isDrawableImage(_minorSheetImg)) return _minorSheetImg;
  if (!_minorSheetLoading && typeof Image !== 'undefined') {
    _minorSheetLoading = true;
    const img = new Image();
    img.onload = () => {
      _minorSheetImg = img;
    };
    img.onerror = () => {};
    img.src = MINOR_PLANETOIDS_SPRITE_PATH;
    _minorSheetImg = img;
    if (isDrawableImage(img)) return img;
  }
  return null;
}

// 12-wierzcholkowe scisle wypukle wielokaty CW zmierzone 1:1 z alfy minor_planetoids_sheet.webp
// (znormalizowane do polowy komorki 256 px, uklad +Y w dol, signedArea2 < 0).
export const MINOR_PLANETOID_DEFS = Object.freeze([
  Object.freeze({
    id: 'MINOR_01',
    code: 'M-01',
    name: 'Ostroga Zachodnia',
    spriteVariant: 0,
    baseX: 950,   // 12.5% szerokosci 7600
    baseY: 2360,  // 53.6% wysokosci 4400
    radius: 222,
    drawHalf: 224,
    angularVelocity: 0.036,
    swayAmpX: 18,
    swayAmpY: 22,
    swayFreqX: 0.21,
    swayFreqY: 0.17,
    phaseX: 0.0,
    phaseY: 1.2,
    fill: '#2c3442',
    ridge: '#3f4b5e',
    stroke: '#161c26',
    rim: '#8ea5c0',
    normPoly: Object.freeze([
      Object.freeze([-0.9141, -0.3867]), Object.freeze([-0.5898, -0.6016]),
      Object.freeze([-0.1641, -0.7031]), Object.freeze([0.3125, -0.6797]),
      Object.freeze([0.7266, -0.5547]),  Object.freeze([0.9062, -0.3945]),
      Object.freeze([0.8164, 0.0156]),   Object.freeze([0.6250, 0.3320]),
      Object.freeze([0.2461, 0.5938]),   Object.freeze([-0.0312, 0.6992]),
      Object.freeze([-0.6016, 0.3672]),  Object.freeze([-0.8203, 0.0117])
    ])
  }),
  Object.freeze({
    id: 'MINOR_02',
    code: 'M-02',
    name: 'Monolit Polnocny',
    spriteVariant: 1,
    baseX: 4080,  // 53.7% szerokosci 7600
    baseY: 710,   // 16.1% wysokosci 4400
    radius: 216,
    drawHalf: 235,
    angularVelocity: -0.042,
    swayAmpX: 22,
    swayAmpY: 16,
    swayFreqX: 0.19,
    swayFreqY: 0.23,
    phaseX: 1.7,
    phaseY: 2.2,
    fill: '#2e3645',
    ridge: '#424e62',
    stroke: '#161c26',
    rim: '#94aac4',
    normPoly: Object.freeze([
      Object.freeze([-0.6250, -0.6016]), Object.freeze([-0.2188, -0.7734]),
      Object.freeze([0.1211, -0.8203]),  Object.freeze([0.5938, -0.6797]),
      Object.freeze([0.8203, -0.3555]),  Object.freeze([0.9062, -0.0898]),
      Object.freeze([0.6289, 0.4844]),   Object.freeze([0.0078, 0.8125]),
      Object.freeze([-0.2734, 0.7031]),  Object.freeze([-0.6094, 0.4805]),
      Object.freeze([-0.8125, 0.2148]),  Object.freeze([-0.9141, -0.0977])
    ])
  }),
  Object.freeze({
    id: 'MINOR_03',
    code: 'M-03',
    name: 'Skarpa Wschodnia',
    spriteVariant: 2,
    baseX: 6520,  // 85.8% szerokosci 7600
    baseY: 940,   // 21.4% wysokosci 4400
    radius: 178,
    drawHalf: 195,
    angularVelocity: 0.056,
    swayAmpX: 20,
    swayAmpY: 16,
    swayFreqX: 0.25,
    swayFreqY: 0.20,
    phaseX: 3.1,
    phaseY: 2.6,
    fill: '#29313e',
    ridge: '#3c485a',
    stroke: '#161c26',
    rim: '#8ba2bd',
    normPoly: Object.freeze([
      Object.freeze([-0.6523, -0.5625]), Object.freeze([-0.2227, -0.7891]),
      Object.freeze([0.0508, -0.8672]),  Object.freeze([0.5312, -0.7148]),
      Object.freeze([0.8047, -0.3125]),  Object.freeze([0.9102, 0.0156]),
      Object.freeze([0.7422, 0.4258]),   Object.freeze([0.4297, 0.6797]),
      Object.freeze([0.0703, 0.8633]),   Object.freeze([-0.2891, 0.7344]),
      Object.freeze([-0.6602, 0.5000]),  Object.freeze([-0.9141, 0.0117])
    ])
  }),
  Object.freeze({
    id: 'MINOR_04',
    code: 'M-04',
    name: 'Plyta Poludniowa',
    spriteVariant: 3,
    baseX: 4540,  // 59.7% szerokosci 7600
    baseY: 3690,  // 83.9% wysokosci 4400
    radius: 218,
    drawHalf: 223,
    angularVelocity: -0.034,
    swayAmpX: 22,
    swayAmpY: 18,
    swayFreqX: 0.18,
    swayFreqY: 0.22,
    phaseX: 4.6,
    phaseY: 3.9,
    fill: '#303846',
    ridge: '#455164',
    stroke: '#161c26',
    rim: '#92a8c2',
    normPoly: Object.freeze([
      Object.freeze([-0.9141, -0.3008]), Object.freeze([-0.5703, -0.5547]),
      Object.freeze([-0.1875, -0.6523]), Object.freeze([0.2773, -0.6484]),
      Object.freeze([0.6953, -0.5312]),  Object.freeze([0.9102, -0.3516]),
      Object.freeze([0.8398, -0.0391]),  Object.freeze([0.6406, 0.3008]),
      Object.freeze([0.0664, 0.6406]),   Object.freeze([-0.2109, 0.5508]),
      Object.freeze([-0.5859, 0.3398]),  Object.freeze([-0.8750, -0.0859])
    ])
  })
]);

const _mtvScratch = { vy: 0, prevBottom: 0, prevX: 0, prevY: 0 };
const _rayHitScratch = {
  hit: false, t: 0, x: 0, y: 0, hitX: 0, hitY: 0, nx: 0, ny: 0, edgeIndex: -1, walkable: false
};

function buildMinorPlanetoidSlot(def, idx) {
  const np = def.normPoly;
  const polygon = new Array(np.length);
  for (let v = 0; v < np.length; v++) {
    const lx = np[v][0] * def.drawHalf;
    const ly = np[v][1] * def.drawHalf;
    polygon[v] = { x: def.baseX + lx, y: def.baseY + ly, localX: lx, localY: ly };
  }

  const platform = {
    id: `a4_minor_${idx + 1}`,
    name: `${def.code} ${def.name}`,
    zone: 'minor_planetoid',
    type: 'orbital_rock',
    isClosedPolygon: true,
    isOrbitalRock: true,
    isMinorPlanetoid: true,
    isDriftingAsteroid: false,
    isDynamicDebris: false,
    isCoreRock: false,
    excludeFromNavGraph: true,
    minorIndex: idx,
    polygon,
    surfacePoints: null,
    _polyBounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
    _minX: 0,
    _maxX: 0,
    _minY: 0,
    _maxY: 0,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    width: 0,
    height: 0,
    thickness: def.radius * 2,
    angle: 0,
    solid: true,
    isPlatform: true,
    isGround: true,
    oneWay: false,
    isDropThrough: false,
    allowDropThrough: false,
    blocksMovement: true,
    blocksBullets: true,
    blocksCeiling: true,
    ignoreProjectiles: false,
    indestructible: true
  };

  return {
    index: idx,
    id: def.id,
    code: def.code,
    def,
    cx: def.baseX,
    cy: def.baseY,
    prevCx: def.baseX,
    prevCy: def.baseY,
    vx: 0,
    vy: 0,
    radius: def.radius,
    drawHalf: def.drawHalf,
    angle: 0,
    prevAngle: 0,
    angularVelocity: def.angularVelocity,
    elapsed: 0,
    platform,
    platforms: [platform]
  };
}

export const minorPlanetoidStates = new Array(MINOR_PLANETOID_COUNT);
export const MINOR_PLANETOID_PLATFORMS = new Array(MINOR_PLANETOID_COUNT);
for (let i = 0; i < MINOR_PLANETOID_COUNT; i++) {
  const st = buildMinorPlanetoidSlot(MINOR_PLANETOID_DEFS[i], i);
  minorPlanetoidStates[i] = st;
  MINOR_PLANETOID_PLATFORMS[i] = st.platform;
}

export const minorPlanetoidPerfStats = {
  drawnCount: 0,
  culledCount: 0
};

function syncMinorPolygonInPlace(mp) {
  const plat = mp.platform;
  const poly = plat.polygon;
  const b = plat._polyBounds;
  const cx = mp.cx;
  const cy = mp.cy;
  const c = Math.cos(mp.angle);
  const s = Math.sin(mp.angle);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let v = 0; v < poly.length; v++) {
    const pt = poly[v];
    const wx = cx + pt.localX * c - pt.localY * s;
    const wy = cy + pt.localX * s + pt.localY * c;
    pt.x = wx;
    pt.y = wy;
    if (wx < minX) minX = wx;
    if (wx > maxX) maxX = wx;
    if (wy < minY) minY = wy;
    if (wy > maxY) maxY = wy;
  }

  b.minX = minX;
  b.maxX = maxX;
  b.minY = minY;
  b.maxY = maxY;
  plat._minX = minX;
  plat._maxX = maxX;
  plat._minY = minY;
  plat._maxY = maxY;
  const w = maxX - minX;
  const h = maxY - minY;
  plat.x = minX;
  plat.y = minY;
  plat.w = w;
  plat.h = h;
  plat.width = w;
  plat.height = h;
  plat.solid = true;
  plat.blocksMovement = true;
  plat.blocksBullets = true;
  plat.ignoreProjectiles = false;
}

export function resetMinorPlanetoids() {
  for (let i = 0; i < MINOR_PLANETOID_COUNT; i++) {
    const mp = minorPlanetoidStates[i];
    const def = mp.def;
    mp.elapsed = 0;
    mp.angle = 0;
    mp.prevAngle = 0;
    mp.angularVelocity = def.angularVelocity;
    mp.cx = def.baseX + Math.sin(def.phaseX) * def.swayAmpX;
    mp.cy = def.baseY + Math.cos(def.phaseY) * def.swayAmpY;
    mp.prevCx = mp.cx;
    mp.prevCy = mp.cy;
    mp.vx = 0;
    mp.vy = 0;
    syncMinorPolygonInPlace(mp);
  }
  minorPlanetoidPerfStats.drawnCount = 0;
  minorPlanetoidPerfStats.culledCount = 0;
}

export function getMinorPlanetoidById(id) {
  for (let i = 0; i < MINOR_PLANETOID_COUNT; i++) {
    const mp = minorPlanetoidStates[i];
    if (mp.id === id || mp.code === id) return mp;
  }
  return null;
}

export function raycastMinorPlanetoids(x1, y1, x2, y2, outHit = _rayHitScratch) {
  let bestT = 1.0001;
  let hitAny = false;
  let bx = x2;
  let by = y2;
  let bnx = 0;
  let bny = -1;
  let bPlat = null;

  for (let i = 0; i < MINOR_PLANETOID_COUNT; i++) {
    const mp = minorPlanetoidStates[i];
    const plat = mp.platform;
    const h = intersectSegmentWithClosedPolygon(x1, y1, x2, y2, plat.polygon, plat._polyBounds, _rayHitScratch);
    if (h && h.hit && h.t < bestT) {
      bestT = h.t;
      bx = h.x;
      by = h.y;
      bnx = h.nx;
      bny = h.ny;
      bPlat = plat;
      hitAny = true;
    }
  }

  if (!outHit) return hitAny;
  outHit.hit = hitAny;
  outHit.t = bestT;
  outHit.x = bx;
  outHit.y = by;
  outHit.hitX = bx;
  outHit.hitY = by;
  outHit.nx = bnx;
  outHit.ny = bny;
  outHit.platform = bPlat;
  return hitAny;
}

function resolveCombatantsAgainstMinorPlanetoid(mp, combatants, pinnedOperator) {
  if (!Array.isArray(combatants) || combatants.length === 0) return;

  const plat = mp.platform;
  const poly = plat.polygon;
  const b = plat._polyBounds;
  const stepDx = mp.cx - mp.prevCx;
  const stepDy = mp.cy - mp.prevCy;
  const stepDAng = mp.angle - mp.prevAngle;
  const cosD = Math.cos(stepDAng);
  const sinD = Math.sin(stepDAng);

  for (let ci = 0; ci < combatants.length; ci++) {
    const c = combatants[ci];
    if (!c || c.isDead || c.isRemote || (pinnedOperator && c === pinnedOperator)) continue;
    if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) continue;

    const pW = c.w || 24;
    const pH = getPlayerColliderHeight(c);
    const standingOnThis = !!(c.onGround && c.currentPlatform === plat);

    if (standingOnThis) {
      const feetRelX = (c.x + pW * 0.5) - mp.prevCx;
      const feetRelY = (c.y + pH) - mp.prevCy;
      const rotDx = feetRelX * (cosD - 1) - feetRelY * sinD;
      const rotDy = feetRelX * sinD + feetRelY * (cosD - 1);
      c.x += stepDx + rotDx;
      c.y += stepDy + rotDy;
    }

    if (
      c.x + pW <= b.minX - 2 ||
      c.x >= b.maxX + 2 ||
      c.y + pH <= b.minY - 2 ||
      c.y >= b.maxY + 2
    ) {
      continue;
    }

    _mtvScratch.vy = c.vy || 0;
    _mtvScratch.prevBottom = c.y + pH;
    _mtvScratch.prevX = c.x;
    _mtvScratch.prevY = c.y;
    const res = resolveAABBvsClosedPolygon(c.x, c.y, pW, pH, poly, b, _mtvScratch);
    if (!res || !res.hit) continue;

    c.x += res.dx;
    c.y += res.dy;

    if (res.ny < WALKABLE_POLYGON_NY_THRESHOLD && (c.vy || 0) >= -0.5) {
      c.vy = 0;
      c.onGround = true;
      c.currentPlatform = plat;
    } else if (res.ny > 0.5 && (c.vy || 0) < 0) {
      c.vy = 0;
    }

    if (c.x < 64) c.x = 64;
    else if (c.x + pW > ARENA_4_WORLD_W - 64) c.x = ARENA_4_WORLD_W - 64 - pW;
    if (c.y < 16) c.y = 16;
    else if (c.y > ARENA_4_WORLD_H + 100) c.y = ARENA_4_WORLD_H + 100;
  }
}

export function updateMinorPlanetoids(dt, combatants = null, pinnedOperator = null) {
  const safeDt = (typeof dt === 'number' && dt > 0 && dt < 0.1) ? dt : (1 / 60);
  const invDt = 1 / safeDt;

  for (let i = 0; i < MINOR_PLANETOID_COUNT; i++) {
    const mp = minorPlanetoidStates[i];
    const def = mp.def;
    mp.prevCx = mp.cx;
    mp.prevCy = mp.cy;
    mp.prevAngle = mp.angle;

    mp.elapsed += safeDt;
    mp.angle += def.angularVelocity * safeDt;
    mp.cx = def.baseX + Math.sin(mp.elapsed * def.swayFreqX + def.phaseX) * def.swayAmpX;
    mp.cy = def.baseY + Math.cos(mp.elapsed * def.swayFreqY + def.phaseY) * def.swayAmpY;
    mp.vx = (mp.cx - mp.prevCx) * invDt;
    mp.vy = (mp.cy - mp.prevCy) * invDt;

    syncMinorPolygonInPlace(mp);
    resolveCombatantsAgainstMinorPlanetoid(mp, combatants, pinnedOperator);
  }
}

/**
 * Renderuje 4 mniejsze planetoidy przesiadkowe z frustum cullingiem.
 * ZERO shadowBlur, ZERO gradientow, ZERO ctx.filter, ZERO alokacji.
 */
export function drawMinorPlanetoids(
  ctx,
  viewLeft = -Infinity,
  viewTop = -Infinity,
  viewRight = Infinity,
  viewBottom = Infinity
) {
  if (!ctx) return;

  const sheet = getMinorPlanetoidsSheetImage();
  const useSheet = !!(sheet && typeof ctx.drawImage === 'function');
  const cellW = useSheet ? (sheet.naturalWidth / MINOR_PLANETOIDS_SHEET_COLS) : 0;
  const cellH = useSheet ? (sheet.naturalHeight / MINOR_PLANETOIDS_SHEET_ROWS) : 0;

  let drawn = 0;
  let culled = 0;

  for (let i = 0; i < MINOR_PLANETOID_COUNT; i++) {
    const mp = minorPlanetoidStates[i];
    const cullR = mp.drawHalf + 24;
    if (
      mp.cx + cullR < viewLeft ||
      mp.cx - cullR > viewRight ||
      mp.cy + cullR < viewTop ||
      mp.cy - cullR > viewBottom
    ) {
      culled++;
      continue;
    }
    drawn++;

    if (useSheet) {
      const variant = mp.def.spriteVariant & 3;
      const col = variant & 1;
      const row = variant >> 1;
      const dh = mp.drawHalf;
      ctx.save();
      ctx.translate(mp.cx, mp.cy);
      ctx.rotate(mp.angle);
      ctx.drawImage(
        sheet,
        col * cellW,
        row * cellH,
        cellW,
        cellH,
        -dh,
        -dh,
        dh * 2,
        dh * 2
      );
      ctx.restore();
      continue;
    }

    // Fallback Canvas2D 1:1 gdy WebP jeszcze sie laduje lub w headless Node
    const poly = mp.platform.polygon;
    const n = poly.length;
    ctx.beginPath();
    ctx.moveTo(poly[0].x, poly[0].y);
    for (let v = 1; v < n; v++) {
      ctx.lineTo(poly[v].x, poly[v].y);
    }
    ctx.closePath();
    ctx.fillStyle = mp.def.fill;
    ctx.fill();

    ctx.strokeStyle = mp.def.ridge;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(poly[1].x * 0.65 + mp.cx * 0.35, poly[1].y * 0.65 + mp.cy * 0.35);
    ctx.lineTo(poly[n >> 1].x * 0.55 + mp.cx * 0.45, poly[n >> 1].y * 0.55 + mp.cy * 0.45);
    ctx.lineTo(poly[n - 2].x * 0.62 + mp.cx * 0.38, poly[n - 2].y * 0.62 + mp.cy * 0.38);
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.strokeStyle = mp.def.stroke;
    ctx.lineWidth = 3.0;
    ctx.stroke();

    ctx.strokeStyle = mp.def.rim;
    ctx.globalAlpha = 0.58;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let e = 0; e < n; e++) {
      const norm = getPolygonEdgeOutwardNormal(poly, e, 1);
      if (norm && norm.ny < WALKABLE_POLYGON_NY_THRESHOLD) {
        const p0 = poly[e];
        const p1 = poly[(e + 1) % n];
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
      }
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  minorPlanetoidPerfStats.drawnCount = drawn;
  minorPlanetoidPerfStats.culledCount = culled;
}

// Inicjalizacja pozycji poczatkowych
resetMinorPlanetoids();
