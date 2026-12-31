// =========================================================================
// ARENAS/ARENA4/ASSETS.JS - ASYNCHRONICZNY LOADER WEBP + WYPIEKANIE 1:1
// Zarzadza 10 malarskimi zasobami WebP dla Areny 4 (Pas Orbitalny):
// - rock_exterior_tile.webp (1024x1024) + cavern_interior_tile.webp (1024x1024)
// - debris_rocks_sheet.webp (1024x512, 4x2 = 8 wariantow bazaltowych bryl)
// - space_backdrop.webp (1600x900, mglawica tła)
// - 3 zestawy malowanych dzial (casemate + barrel) rejestrowane w turretRenderer.js
// Jednorazowo wypieka poza petla draw() po 2 warstwy offscreen na planetoide:
//   1) interiorCanvas (cieple wnetrze jaskin, AO od skal, wregi, cieple lampy wlotowe)
//   2) exteriorCanvas (lita chlodna skala bazaltowa 1:1 z wielokatami kolizji,
//      bez stalowych pomostow steel_catwalk!)
// Bezpieczny fallback w headless Node/testach (gdy brak Image lub document).
// Czysty modul DAG (importuje tylko layout.js i turretRenderer.js). ZERO EMOJIS.
// =========================================================================

import {
  ARENA_4_ASSET_URLS,
  ARENA_4_PLANETOID_DEFS,
  ARENA_4_PLATFORMS,
  ARENA_4_TACTICAL_PASSAGES
} from './layout.js';
import { setTurretSpriteRegistry } from './turretRenderer.js';

export const DEBRIS_SHEET_COLS = 4;
export const DEBRIS_SHEET_ROWS = 2;
export const DEBRIS_SHEET_VARIANTS = 8;
export const DEBRIS_SHEET_CELL_W = 256;
export const DEBRIS_SHEET_CELL_H = 256;

export const MAX_BAKE_CANVAS_DIM = 2048;

const PLANETOID_MAX_BAKE_DIM = Object.freeze({
  ODLAMEK: 1400,
  KOPALNIA: 1840,
  BASTION: 2048
});

export const ARENA4_ASSET_KEYS = Object.freeze([
  'rockExteriorTile',
  'cavernInteriorTile',
  'debrisRocksSheet',
  'spaceBackdrop',
  'planetoidP01',
  'planetoidP02',
  'planetoidP03',
  'turretP01Cradle',
  'turretP01Station',
  'turretP01Barrel',
  'turretP01RecoilBolt',
  'turretP02Barrel',
  'turretP03Barrel',
  'turretAutocannonCasemate',
  'turretAutocannonBarrel',
  'turretMortarCasemate',
  'turretMortarBarrel',
  'turretRailgunCasemate',
  'turretRailgunBarrel'
]);

const LIGHT_DIR_X = -0.64;
const LIGHT_DIR_Y = -0.77;
const BAKE_PAD_PX = 28;

const _images = {
  rockExteriorTile: null,
  cavernInteriorTile: null,
  debrisRocksSheet: null,
  spaceBackdrop: null,
  planetoidP01: null,
  planetoidP02: null,
  planetoidP03: null,
  turretP01Cradle: null,
  turretP01Station: null,
  turretP01Barrel: null,
  turretP01RecoilBolt: null,
  turretP02Barrel: null,
  turretP03Barrel: null,
  turretAutocannonCasemate: null,
  turretAutocannonBarrel: null,
  turretMortarCasemate: null,
  turretMortarBarrel: null,
  turretRailgunCasemate: null,
  turretRailgunBarrel: null
};

const _bakedPlanetoids = {
  ODLAMEK: null,
  KOPALNIA: null,
  BASTION: null
};

export const PANORAMA_MIPMAP_ZOOM_THRESHOLD = 0.28;
export const MID_MIPMAP_ZOOM_THRESHOLD = 0.56;
export const MOBILE_CANVAS_MIPMAP_CAP_DIM = 1280;
export const PLANETOID_MIPMAP_SIZE = 512;
export const PLANETOID_MID_MIPMAP_SIZE = 1024;

const _planetoidMipmaps = {
  ODLAMEK: null,
  KOPALNIA: null,
  BASTION: null
};

const _planetoidMidMipmaps = {
  ODLAMEK: null,
  KOPALNIA: null,
  BASTION: null
};

// Kolejka stopniowego wypiekania mipmap (max 1 tekstura na klatke, brak zaciec przy starcie)
const _mipmapBuildQueue = [];

function getPlanetoidIdByAssetKey(key) {
  if (key === 'planetoidP01') return 'ODLAMEK';
  if (key === 'planetoidP02') return 'KOPALNIA';
  if (key === 'planetoidP03') return 'BASTION';
  return null;
}

function getMipmapCacheForSize(size) {
  return size >= PLANETOID_MID_MIPMAP_SIZE ? _planetoidMidMipmaps : _planetoidMipmaps;
}

function enqueuePlanetoidMipmaps(planetoidId, img) {
  if (!planetoidId || !isDrawableImage(img)) return;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return;
  const sizes = [PLANETOID_MIPMAP_SIZE, PLANETOID_MID_MIPMAP_SIZE];
  for (let s = 0; s < sizes.length; s++) {
    const size = sizes[s];
    const cache = getMipmapCacheForSize(size);
    const existing = cache[planetoidId];
    if (existing && existing._sourceImg === img) continue;
    let queued = false;
    for (let q = 0; q < _mipmapBuildQueue.length; q++) {
      const item = _mipmapBuildQueue[q];
      if (item.planetoidId === planetoidId && item.size === size && item.img === img) {
        queued = true;
        break;
      }
    }
    if (!queued) {
      _mipmapBuildQueue.push({ planetoidId, img, size });
    }
  }
}

function buildPlanetoidMipmap(planetoidId, img, size = PLANETOID_MIPMAP_SIZE) {
  if (!planetoidId || !isDrawableImage(img)) return null;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  const cache = getMipmapCacheForSize(size);
  const existing = cache[planetoidId];
  if (existing && existing._sourceImg === img) return existing.canvas;

  const surface = createOffscreenCanvas(size, size);
  if (!surface || !surface.ctx || typeof surface.ctx.drawImage !== 'function') {
    return null;
  }
  try {
    surface.ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in surface.ctx) {
      surface.ctx.imageSmoothingQuality = 'high';
    }
    surface.ctx.clearRect(0, 0, size, size);
    surface.ctx.drawImage(img, 0, 0, size, size);
    cache[planetoidId] = {
      canvas: surface.canvas,
      _sourceImg: img,
      width: size,
      height: size
    };
    return surface.canvas;
  } catch (_) {
    return null;
  }
}

/**
 * Wypieka maksymalnie 1 oczekujaca mipmape (512 lub 1024) w biezacej klatce,
 * aby nie kumulowac 6 operacji skalowania GPU w jednej klatce gry.
 */
export function stepArena4MipmapBake() {
  while (_mipmapBuildQueue.length > 0) {
    const item = _mipmapBuildQueue.shift();
    if (!item || !isDrawableImage(item.img)) continue;
    const cache = getMipmapCacheForSize(item.size);
    const existing = cache[item.planetoidId];
    if (existing && existing._sourceImg === item.img) continue;
    buildPlanetoidMipmap(item.planetoidId, item.img, item.size);
    return true;
  }
  return false;
}

const _turretRegistry = {
  ODLAMEK: { cradle: null, station: null, recoilBolt: null, casemateShield: null, barrelLeft: null, barrelRight: null, barrel: null },
  KOPALNIA: { casemateShield: null, barrel: null },
  BASTION: { casemateShield: null, barrel: null }
};

let _initialized = false;
let _bakedSignature = '';

export function isDrawableImage(img) {
  return !!(img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
}

function syncTurretSpriteRegistry() {
  const p01Barrel = isDrawableImage(_images.turretP01Barrel)
    ? _images.turretP01Barrel
    : _images.turretAutocannonBarrel;
  _turretRegistry.ODLAMEK.cradle = _images.turretP01Cradle;
  _turretRegistry.ODLAMEK.station = _images.turretP01Station;
  _turretRegistry.ODLAMEK.recoilBolt = _images.turretP01RecoilBolt;
  _turretRegistry.ODLAMEK.casemateShield = _images.turretAutocannonCasemate;
  _turretRegistry.ODLAMEK.barrelLeft = p01Barrel;
  _turretRegistry.ODLAMEK.barrelRight = p01Barrel;
  _turretRegistry.ODLAMEK.barrel = p01Barrel;

  const p02Barrel = isDrawableImage(_images.turretP02Barrel)
    ? _images.turretP02Barrel
    : _images.turretMortarBarrel;
  _turretRegistry.KOPALNIA.casemateShield = _images.turretMortarCasemate;
  _turretRegistry.KOPALNIA.barrel = p02Barrel;

  const p03Barrel = isDrawableImage(_images.turretP03Barrel)
    ? _images.turretP03Barrel
    : _images.turretRailgunBarrel;
  _turretRegistry.BASTION.casemateShield = _images.turretRailgunCasemate;
  _turretRegistry.BASTION.barrel = p03Barrel;

  setTurretSpriteRegistry(_turretRegistry);
}

function computePlanetoidLocalBounds(def, rockPlatforms) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const caves = def.cavePolygons;
  if (Array.isArray(caves)) {
    for (let i = 0; i < caves.length; i++) {
      const poly = caves[i];
      if (!Array.isArray(poly)) continue;
      for (let v = 0; v < poly.length; v++) {
        const x = poly[v][0];
        const y = poly[v][1];
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  for (let i = 0; i < rockPlatforms.length; i++) {
    const poly = rockPlatforms[i].polygon;
    if (!Array.isArray(poly)) continue;
    for (let v = 0; v < poly.length; v++) {
      const x = poly[v].localX;
      const y = poly[v].localY;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  if (!Number.isFinite(minX)) {
    const r = def.radius || 700;
    minX = -r;
    maxX = r;
    minY = -r;
    maxY = r;
  }

  minX -= BAKE_PAD_PX;
  maxX += BAKE_PAD_PX;
  minY -= BAKE_PAD_PX;
  maxY += BAKE_PAD_PX;

  const worldW = Math.max(1, maxX - minX);
  const worldH = Math.max(1, maxY - minY);
  const maxDim = Math.min(MAX_BAKE_CANVAS_DIM, PLANETOID_MAX_BAKE_DIM[def.id] || 1840);
  const scale = Math.min(1.08, maxDim / Math.max(worldW, worldH));
  const canvasW = Math.min(MAX_BAKE_CANVAS_DIM, Math.max(64, Math.ceil(worldW * scale)));
  const canvasH = Math.min(MAX_BAKE_CANVAS_DIM, Math.max(64, Math.ceil(worldH * scale)));

  return { localMinX: minX, localMinY: minY, worldW, worldH, scale, canvasW, canvasH };
}

function createOffscreenCanvas(w, h) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    return { canvas, ctx };
  } catch (_) {
    return null;
  }
}

function traceLocalCavePolygons(ctx, caves) {
  ctx.beginPath();
  if (!Array.isArray(caves)) return;
  for (let ci = 0; ci < caves.length; ci++) {
    const poly = caves[ci];
    if (!Array.isArray(poly) || poly.length < 3) continue;
    ctx.moveTo(poly[0][0], poly[0][1]);
    for (let v = 1; v < poly.length; v++) {
      ctx.lineTo(poly[v][0], poly[v][1]);
    }
    ctx.closePath();
  }
}

function traceLocalRockPolygon(ctx, poly) {
  ctx.beginPath();
  ctx.moveTo(poly[0].localX, poly[0].localY);
  for (let v = 1; v < poly.length; v++) {
    ctx.lineTo(poly[v].localX, poly[v].localY);
  }
  ctx.closePath();
}

function paintWarmLampPool(ctx, x, y, radius, peakAlpha, coreRadius = 6) {
  if (typeof ctx.createRadialGradient === 'function') {
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
    grad.addColorStop(0.0, `rgba(255, 198, 92, ${(peakAlpha * 1.15).toFixed(3)})`);
    grad.addColorStop(0.28, `rgba(255, 148, 48, ${(peakAlpha * 0.72).toFixed(3)})`);
    grad.addColorStop(0.65, `rgba(214, 96, 26, ${(peakAlpha * 0.24).toFixed(3)})`);
    grad.addColorStop(1.0, 'rgba(92, 42, 16, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  // Oprawa lampy gorniczej z klatka stalowa
  ctx.fillStyle = '#2d3440';
  ctx.fillRect(x - coreRadius - 3, y - coreRadius * 0.75 - 2, (coreRadius + 3) * 2, coreRadius * 1.5 + 4);
  ctx.fillStyle = '#ffbf54';
  ctx.fillRect(x - coreRadius, y - coreRadius * 0.55, coreRadius * 2, coreRadius * 1.1);
  ctx.fillStyle = '#fff3cf';
  ctx.fillRect(x - coreRadius * 0.55, y - coreRadius * 0.30, coreRadius * 1.1, coreRadius * 0.60);
}

function paintPassagePortalFrame(ctx, tp) {
  const floorY = tp.probeFloorLocalY;
  const clearH = tp.nominalClearance || 48;
  const midY = floorY - clearH * 0.5;
  const ends = [tp.localStartX, tp.localEndX];
  for (let i = 0; i < ends.length; i++) {
    const ex = ends[i];
    // Ciepla poswiata przy wlocie do przesmyku na kucaka / szczeliny do czolgania
    paintWarmLampPool(ctx, ex, midY, tp.kind === 'CRAWL' ? 88 : 112, 0.34, 4.5);
    // Techniczne stalowe okucie wlotu (ramka z pasem ostrzegawczym)
    ctx.fillStyle = '#363e4a';
    ctx.fillRect(ex - 5, floorY - clearH - 5, 10, 7);
    ctx.fillStyle = '#d98a2b';
    ctx.fillRect(ex - 4, floorY - clearH - 3, 8, 3);
  }
  // Dodatkowe subtelne oswietlenie srodka kanalu zeby gracz natychmiast widzial droge
  paintWarmLampPool(ctx, tp.probeLocalX, midY, tp.kind === 'CRAWL' ? 76 : 98, 0.28, 3.8);
}

function bakePlanetoidInterior(def, rockPlatforms, bounds) {
  const surface = createOffscreenCanvas(bounds.canvasW, bounds.canvasH);
  if (!surface) return null;
  const { canvas, ctx } = surface;
  const caveImg = _images.cavernInteriorTile;

  ctx.save();
  ctx.scale(bounds.scale, bounds.scale);
  ctx.translate(-bounds.localMinX, -bounds.localMinY);

  // 1. Maska wnetrza jaskin (wyciete korytarze i komory)
  traceLocalCavePolygons(ctx, def.cavePolygons);
  ctx.save();
  ctx.clip();

  // 2. Baza cieplego brazowo-bursztynowego wyrobiska + bezszwowa tekstura cavern_interior_tile.webp
  ctx.fillStyle = '#201711';
  ctx.fillRect(bounds.localMinX, bounds.localMinY, bounds.worldW, bounds.worldH);

  if (isDrawableImage(caveImg) && typeof ctx.createPattern === 'function') {
    const pat = ctx.createPattern(caveImg, 'repeat');
    if (pat) {
      ctx.save();
      const tileScale = 0.54;
      ctx.scale(tileScale, tileScale);
      ctx.fillStyle = pat;
      ctx.fillRect(
        bounds.localMinX / tileScale,
        bounds.localMinY / tileScale,
        bounds.worldW / tileScale,
        bounds.worldH / tileScale
      );
      ctx.restore();
    }
  }

  // Delikatne cieple podbicie kontrastu wyrobiska wzgledem chlodnego bazaltu
  ctx.fillStyle = 'rgba(54, 34, 18, 0.24)';
  ctx.fillRect(bounds.localMinX, bounds.localMinY, bounds.worldW, bounds.worldH);

  // 3. Industrialne stalowe wregi, zastrzaly i rury w glebi jaskini
  const braces = def.caveBraces;
  if (Array.isArray(braces)) {
    for (let bi = 0; bi < braces.length; bi++) {
      const br = braces[bi];
      // Glowna stalowa belka nosna (gunmetal)
      ctx.strokeStyle = '#1b2028';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(br.x1, br.y1);
      ctx.lineTo(br.x2, br.y2);
      ctx.stroke();

      ctx.strokeStyle = '#47515f';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(br.x1, br.y1);
      ctx.lineTo(br.x2, br.y2);
      ctx.stroke();

      ctx.strokeStyle = '#707d91';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(br.x1 - 2, br.y1);
      ctx.lineTo(br.x2 - 2, br.y2);
      ctx.stroke();

      // Bolted anchor gussets na obu koncach
      ctx.fillStyle = '#38404c';
      ctx.fillRect(br.x1 - 9, br.y1 - 5, 18, 10);
      ctx.fillRect(br.x2 - 9, br.y2 - 5, 18, 10);
      ctx.fillStyle = '#9aa6b8';
      ctx.fillRect(br.x1 - 6, br.y1 - 2, 3, 3);
      ctx.fillRect(br.x1 + 3, br.y1 - 2, 3, 3);
      ctx.fillRect(br.x2 - 6, br.y2 - 2, 3, 3);
      ctx.fillRect(br.x2 + 3, br.y2 - 2, 3, 3);

      // Ciepla lampa robocza pod stropem przy kazdym zebrze
      const lx = br.x1 * 0.82 + br.x2 * 0.18;
      const ly = br.y1 * 0.82 + br.y2 * 0.18;
      paintWarmLampPool(ctx, lx, ly, 155, 0.34, 5.5);
    }
  }

  // 4. Ciepla poswiata przy kazdym wlocie do przesmyku (kucak 63px / czolganie 42px)
  for (let i = 0; i < ARENA_4_TACTICAL_PASSAGES.length; i++) {
    const tp = ARENA_4_TACTICAL_PASSAGES[i];
    if (tp.planetoidId === def.id) {
      paintPassagePortalFrame(ctx, tp);
    }
  }

  // 5. Wyrazna ciepla iluminacja komory bojowej za zamkiem dziala
  if (def.terminal) {
    paintWarmLampPool(ctx, def.terminal.localX, def.terminal.localY - 38, 195, 0.44, 6.5);
    if (def.terminal.breechAnchor) {
      paintWarmLampPool(ctx, def.terminal.breechAnchor.localX, def.terminal.breechAnchor.localY, 130, 0.28, 4.5);
    }
  }

  // 6. Wypieczony cien glebi (AO) rzucany od krawedzi litej skaly do wnetrza jaskini
  ctx.lineJoin = 'round';
  for (let pi = 0; pi < rockPlatforms.length; pi++) {
    const poly = rockPlatforms[pi].polygon;
    if (!Array.isArray(poly) || poly.length < 3) continue;
    traceLocalRockPolygon(ctx, poly);
    ctx.strokeStyle = 'rgba(8, 5, 3, 0.42)';
    ctx.lineWidth = 44;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(6, 4, 2, 0.58)';
    ctx.lineWidth = 18;
    ctx.stroke();
  }

  ctx.restore();
  ctx.restore();
  return canvas;
}

function bakePlanetoidExterior(def, rockPlatforms, bounds) {
  const surface = createOffscreenCanvas(bounds.canvasW, bounds.canvasH);
  if (!surface) return null;
  const { canvas, ctx } = surface;
  const rockImg = _images.rockExteriorTile;
  let rockPattern = null;
  if (isDrawableImage(rockImg) && typeof ctx.createPattern === 'function') {
    rockPattern = ctx.createPattern(rockImg, 'repeat');
  }

  ctx.save();
  ctx.scale(bounds.scale, bounds.scale);
  ctx.translate(-bounds.localMinX, -bounds.localMinY);

  // Jednolita chlodna skala bazaltowa 1:1 do wielokatow kolizji (z pominieciem steel_catwalk)
  for (let pi = 0; pi < rockPlatforms.length; pi++) {
    const plat = rockPlatforms[pi];
    const poly = plat.polygon;
    if (!Array.isArray(poly) || poly.length < 3) continue;

    // Zakres lokalny wielokata pod kierunkowe swiatlo z lewej-gory
    let pMinX = Infinity, pMaxX = -Infinity, pMinY = Infinity, pMaxY = -Infinity;
    let cx = 0, cy = 0;
    for (let v = 0; v < poly.length; v++) {
      const x = poly[v].localX;
      const y = poly[v].localY;
      cx += x;
      cy += y;
      if (x < pMinX) pMinX = x;
      if (x > pMaxX) pMaxX = x;
      if (y < pMinY) pMinY = y;
      if (y > pMaxY) pMaxY = y;
    }
    cx /= poly.length;
    cy /= poly.length;

    ctx.save();
    traceLocalRockPolygon(ctx, poly);
    ctx.clip();

    // 1. Bazowe wypelnienie ciemnym chlodnym bazaltem + tekstura rock_exterior_tile.webp
    ctx.fillStyle = '#28303c';
    ctx.fillRect(pMinX - 4, pMinY - 4, (pMaxX - pMinX) + 8, (pMaxY - pMinY) + 8);

    if (rockPattern) {
      ctx.save();
      const tileScale = 0.56;
      ctx.scale(tileScale, tileScale);
      ctx.fillStyle = rockPattern;
      ctx.fillRect(
        (pMinX - 4) / tileScale,
        (pMinY - 4) / tileScale,
        ((pMaxX - pMinX) + 8) / tileScale,
        ((pMaxY - pMinY) + 8) / tileScale
      );
      ctx.restore();
    }

    // 2. Jednorazowe kierunkowe cieniowanie (lewa-gora chlodny srebrny blask, prawa-dol gleboki cien)
    if (typeof ctx.createLinearGradient === 'function') {
      const grad = ctx.createLinearGradient(pMinX, pMinY, pMaxX, pMaxY);
      grad.addColorStop(0.0, 'rgba(176, 206, 238, 0.16)');
      grad.addColorStop(0.45, 'rgba(38, 46, 58, 0.04)');
      grad.addColorStop(1.0, 'rgba(9, 13, 20, 0.48)');
      ctx.fillStyle = grad;
      ctx.fillRect(pMinX - 4, pMinY - 4, (pMaxX - pMinX) + 8, (pMaxY - pMinY) + 8);
    }

    // 3. Kierunkowe fazy krawedzi (ostry chlodny rant od lewej-gory, gleboki cien od dolu)
    const n = poly.length;
    ctx.lineCap = 'round';
    for (let e = 0; e < n; e++) {
      const p0 = poly[e];
      const p1 = poly[(e + 1) % n];
      const ex = p1.localX - p0.localX;
      const ey = p1.localY - p0.localY;
      const len = Math.hypot(ex, ey) || 1;
      let nx = ey / len;
      let ny = -ex / len;
      const midX = (p0.localX + p1.localX) * 0.5 - cx;
      const midY = (p0.localY + p1.localY) * 0.5 - cy;
      if (nx * midX + ny * midY < 0) {
        nx = -nx;
        ny = -ny;
      }
      const lightDot = nx * LIGHT_DIR_X + ny * LIGHT_DIR_Y;
      if (lightDot > 0.20) {
        ctx.strokeStyle = 'rgba(154, 184, 214, 0.58)';
        ctx.lineWidth = 7.0;
        ctx.beginPath();
        ctx.moveTo(p0.localX, p0.localY);
        ctx.lineTo(p1.localX, p1.localY);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(208, 226, 246, 0.45)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(p0.localX, p0.localY);
        ctx.lineTo(p1.localX, p1.localY);
        ctx.stroke();
      } else if (lightDot < -0.15) {
        ctx.strokeStyle = 'rgba(8, 12, 19, 0.72)';
        ctx.lineWidth = 10.0;
        ctx.beginPath();
        ctx.moveTo(p0.localX, p0.localY);
        ctx.lineTo(p1.localX, p1.localY);
        ctx.stroke();
      }
    }

    ctx.restore();

    // 4. Wyrazna ciemna obwodka krawedzi litych blokow (odcina skale od cieplych tuneli, 42px i 63px!)
    traceLocalRockPolygon(ctx, poly);
    ctx.strokeStyle = 'rgba(14, 19, 27, 0.94)';
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  ctx.restore();
  return canvas;
}

export function bakeAllPlanetoidLayers(force = false) {
  const hasRock = isDrawableImage(_images.rockExteriorTile);
  const hasCavern = isDrawableImage(_images.cavernInteriorTile);
  const hasP01Unified = isDrawableImage(_images.planetoidP01);
  const hasP02Unified = isDrawableImage(_images.planetoidP02);
  const hasP03Unified = isDrawableImage(_images.planetoidP03);
  if (!force && !hasRock && !hasCavern) {
    return false;
  }

  const sig = `${hasRock ? 'R1' : 'R0'}_${hasCavern ? 'C1' : 'C0'}_${hasP01Unified ? 'P1U' : 'P1B'}_${hasP02Unified ? 'P2U' : 'P2B'}_${hasP03Unified ? 'P3U' : 'P3B'}`;
  const oReady = hasP01Unified || !!_bakedPlanetoids.ODLAMEK;
  const kReady = hasP02Unified || !!_bakedPlanetoids.KOPALNIA;
  const bReady = hasP03Unified || !!_bakedPlanetoids.BASTION;
  if (!force && sig === _bakedSignature && oReady && kReady && bReady) {
    return true;
  }

  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return false;
  }

  let bakedAny = false;
  for (let i = 0; i < ARENA_4_PLANETOID_DEFS.length; i++) {
    const def = ARENA_4_PLANETOID_DEFS[i];
    // Jesli planetoida korzysta z pelnej malowanej grafiki unifiedSpriteUrl (np. P-01)
    // i jest juz zaladowana, nie marnuj pamieci offscreen na wypiekanie exterior/interiorCanvas!
    if (def.unifiedSpriteUrl && getPlanetoidUnifiedSprite(def.id)) {
      _bakedPlanetoids[def.id] = null;
      continue;
    }
    const rockPlatforms = [];
    for (let pi = 0; pi < ARENA_4_PLATFORMS.length; pi++) {
      const plat = ARENA_4_PLATFORMS[pi];
      if (
        plat &&
        plat.planetoidId === def.id &&
        plat.isClosedPolygon &&
        plat.surfaceStyle !== 'steel_catwalk'
      ) {
        rockPlatforms.push(plat);
      }
    }

    const bounds = computePlanetoidLocalBounds(def, rockPlatforms);
    const interiorCanvas = bakePlanetoidInterior(def, rockPlatforms, bounds);
    const exteriorCanvas = bakePlanetoidExterior(def, rockPlatforms, bounds);
    if (interiorCanvas && exteriorCanvas) {
      _bakedPlanetoids[def.id] = {
        planetoidId: def.id,
        interiorCanvas,
        exteriorCanvas,
        localMinX: bounds.localMinX,
        localMinY: bounds.localMinY,
        worldW: bounds.worldW,
        worldH: bounds.worldH,
        canvasW: bounds.canvasW,
        canvasH: bounds.canvasH,
        scale: bounds.scale,
        baked: true
      };
      bakedAny = true;
    }
  }

  if (bakedAny) {
    _bakedSignature = sig;
  }
  return bakedAny;
}

function loadSingleAsset(key, url) {
  if (typeof Image === 'undefined') return null;
  const img = new Image();
  const onReady = () => {
    syncTurretSpriteRegistry();
    const mipPid = getPlanetoidIdByAssetKey(key);
    if (mipPid) {
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {}).then(() => enqueuePlanetoidMipmaps(mipPid, img));
      } else {
        enqueuePlanetoidMipmaps(mipPid, img);
      }
    }
    if (key === 'rockExteriorTile' || key === 'cavernInteriorTile') {
      bakeAllPlanetoidLayers(false);
    }
  };
  img.onload = onReady;
  img.onerror = () => {};
  img.src = url;
  _images[key] = img;
  if (isDrawableImage(img)) {
    onReady();
  }
  return img;
}

export function initArena4Assets() {
  if (_initialized) {
    syncTurretSpriteRegistry();
    bakeAllPlanetoidLayers(false);
    return _images;
  }
  _initialized = true;

  if (typeof Image === 'undefined') {
    syncTurretSpriteRegistry();
    return _images;
  }

  for (let i = 0; i < ARENA4_ASSET_KEYS.length; i++) {
    const key = ARENA4_ASSET_KEYS[i];
    const url = ARENA_4_ASSET_URLS[key];
    if (url) {
      loadSingleAsset(key, url);
    }
  }

  syncTurretSpriteRegistry();
  bakeAllPlanetoidLayers(false);
  return _images;
}

export function getArena4Assets() {
  return _images;
}

export function getSpaceBackdropImage() {
  return isDrawableImage(_images.spaceBackdrop) ? _images.spaceBackdrop : null;
}

export function getDebrisRocksSheetImage() {
  return isDrawableImage(_images.debrisRocksSheet) ? _images.debrisRocksSheet : null;
}

export function getRockExteriorTileImage() {
  return isDrawableImage(_images.rockExteriorTile) ? _images.rockExteriorTile : null;
}

export function getCavernInteriorTileImage() {
  return isDrawableImage(_images.cavernInteriorTile) ? _images.cavernInteriorTile : null;
}

export function getPlanetoidUnifiedSprite(planetoidId) {
  if (planetoidId === 'ODLAMEK' && isDrawableImage(_images.planetoidP01)) {
    return _images.planetoidP01;
  }
  if (planetoidId === 'KOPALNIA' && isDrawableImage(_images.planetoidP02)) {
    return _images.planetoidP02;
  }
  if (planetoidId === 'BASTION' && isDrawableImage(_images.planetoidP03)) {
    return _images.planetoidP03;
  }
  return null;
}

export function getPlanetoidMipmap(planetoidId) {
  const entry = _planetoidMipmaps[planetoidId];
  return (entry && entry.canvas) ? entry.canvas : null;
}

export function getPlanetoidMidMipmap(planetoidId) {
  const entry = _planetoidMidMipmaps[planetoidId];
  return (entry && entry.canvas) ? entry.canvas : null;
}

const _spritePickScratch = { sprite: null, isMipmap: false, mipLevel: 0 };

/**
 * 3-stopniowy selektor mipmap planetoid (bezpieczny fallback w headless Node):
 * - zoom < 0.28 -> mipmapa 512x512
 * - 0.28 <= zoom < 0.56 (lub maly canvas mobile <= 1280px) -> mipmapa 1024x1024
 * - zoom >= 0.56 na duzym ekranie desktop -> pelny sprite WebP 1536..1920px
 */
export function getPlanetoidSpriteForZoom(planetoidId, zoom = 1, canvasMaxDim = 0) {
  const fullSprite = getPlanetoidUnifiedSprite(planetoidId);
  _spritePickScratch.sprite = fullSprite;
  _spritePickScratch.isMipmap = false;
  _spritePickScratch.mipLevel = 0;
  if (!fullSprite) return _spritePickScratch;

  const validZoom = (typeof zoom === 'number' && Number.isFinite(zoom) && zoom > 0) ? zoom : 1;
  const isSmallMobileCanvas = (typeof canvasMaxDim === 'number' && canvasMaxDim > 0 && canvasMaxDim <= MOBILE_CANVAS_MIPMAP_CAP_DIM);

  if (validZoom < PANORAMA_MIPMAP_ZOOM_THRESHOLD) {
    const mip512 = getPlanetoidMipmap(planetoidId);
    if (mip512) {
      _spritePickScratch.sprite = mip512;
      _spritePickScratch.isMipmap = true;
      _spritePickScratch.mipLevel = PLANETOID_MIPMAP_SIZE;
      return _spritePickScratch;
    }
    const mip1024 = getPlanetoidMidMipmap(planetoidId);
    if (mip1024) {
      _spritePickScratch.sprite = mip1024;
      _spritePickScratch.isMipmap = true;
      _spritePickScratch.mipLevel = PLANETOID_MID_MIPMAP_SIZE;
      return _spritePickScratch;
    }
    return _spritePickScratch;
  }

  if (validZoom < MID_MIPMAP_ZOOM_THRESHOLD || isSmallMobileCanvas) {
    const mip1024 = getPlanetoidMidMipmap(planetoidId);
    if (mip1024) {
      _spritePickScratch.sprite = mip1024;
      _spritePickScratch.isMipmap = true;
      _spritePickScratch.mipLevel = PLANETOID_MID_MIPMAP_SIZE;
      return _spritePickScratch;
    }
  }
  return _spritePickScratch;
}

export function getPlanetoidBakedLayers(planetoidId) {
  return _bakedPlanetoids[planetoidId] || null;
}

export function getArena4AssetStatus() {
  let loadedCount = 0;
  for (let i = 0; i < ARENA4_ASSET_KEYS.length; i++) {
    if (isDrawableImage(_images[ARENA4_ASSET_KEYS[i]])) loadedCount++;
  }
  return {
    initialized: _initialized,
    totalCount: ARENA4_ASSET_KEYS.length,
    loadedCount,
    unifiedPlanetoids: {
      ODLAMEK: !!getPlanetoidUnifiedSprite('ODLAMEK'),
      KOPALNIA: !!getPlanetoidUnifiedSprite('KOPALNIA'),
      BASTION: !!getPlanetoidUnifiedSprite('BASTION')
    },
    mipmaps: {
      ODLAMEK: !!getPlanetoidMipmap('ODLAMEK'),
      KOPALNIA: !!getPlanetoidMipmap('KOPALNIA'),
      BASTION: !!getPlanetoidMipmap('BASTION')
    },
    midMipmaps: {
      ODLAMEK: !!getPlanetoidMidMipmap('ODLAMEK'),
      KOPALNIA: !!getPlanetoidMidMipmap('KOPALNIA'),
      BASTION: !!getPlanetoidMidMipmap('BASTION')
    },
    bakedPlanetoids: {
      ODLAMEK: !!(_bakedPlanetoids.ODLAMEK && _bakedPlanetoids.ODLAMEK.baked),
      KOPALNIA: !!(_bakedPlanetoids.KOPALNIA && _bakedPlanetoids.KOPALNIA.baked),
      BASTION: !!(_bakedPlanetoids.BASTION && _bakedPlanetoids.BASTION.baked)
    },
    bakedDimensions: {
      ODLAMEK: _bakedPlanetoids.ODLAMEK ? { w: _bakedPlanetoids.ODLAMEK.canvasW, h: _bakedPlanetoids.ODLAMEK.canvasH } : null,
      KOPALNIA: _bakedPlanetoids.KOPALNIA ? { w: _bakedPlanetoids.KOPALNIA.canvasW, h: _bakedPlanetoids.KOPALNIA.canvasH } : null,
      BASTION: _bakedPlanetoids.BASTION ? { w: _bakedPlanetoids.BASTION.canvasW, h: _bakedPlanetoids.BASTION.canvasH } : null
    }
  };
}

export function setArena4AssetsForTest(overrides = null) {
  if (!overrides || typeof overrides !== 'object') return;
  for (let i = 0; i < ARENA4_ASSET_KEYS.length; i++) {
    const key = ARENA4_ASSET_KEYS[i];
    if (Object.prototype.hasOwnProperty.call(overrides, key)) {
      _images[key] = overrides[key];
      const mipPid = getPlanetoidIdByAssetKey(key);
      if (mipPid) {
        _planetoidMipmaps[mipPid] = null;
        _planetoidMidMipmaps[mipPid] = null;
      }
    }
  }
  if (overrides.bakedPlanetoids && typeof overrides.bakedPlanetoids === 'object') {
    for (const pid of ['ODLAMEK', 'KOPALNIA', 'BASTION']) {
      if (Object.prototype.hasOwnProperty.call(overrides.bakedPlanetoids, pid)) {
        _bakedPlanetoids[pid] = overrides.bakedPlanetoids[pid];
      }
    }
  }
  if (overrides.mipmaps && typeof overrides.mipmaps === 'object') {
    for (const pid of ['ODLAMEK', 'KOPALNIA', 'BASTION']) {
      if (Object.prototype.hasOwnProperty.call(overrides.mipmaps, pid)) {
        const m = overrides.mipmaps[pid];
        _planetoidMipmaps[pid] = m ? { canvas: m, _sourceImg: null, width: m.width || PLANETOID_MIPMAP_SIZE, height: m.height || PLANETOID_MIPMAP_SIZE } : null;
      }
    }
  }
  if (overrides.midMipmaps && typeof overrides.midMipmaps === 'object') {
    for (const pid of ['ODLAMEK', 'KOPALNIA', 'BASTION']) {
      if (Object.prototype.hasOwnProperty.call(overrides.midMipmaps, pid)) {
        const m = overrides.midMipmaps[pid];
        _planetoidMidMipmaps[pid] = m ? { canvas: m, _sourceImg: null, width: m.width || PLANETOID_MID_MIPMAP_SIZE, height: m.height || PLANETOID_MID_MIPMAP_SIZE } : null;
      }
    }
  }
  syncTurretSpriteRegistry();
  if (!overrides.bakedPlanetoids) {
    bakeAllPlanetoidLayers(false);
  }
}

export function resetArena4Assets() {
  _initialized = false;
  _bakedSignature = '';
  _mipmapBuildQueue.length = 0;
  for (let i = 0; i < ARENA4_ASSET_KEYS.length; i++) {
    _images[ARENA4_ASSET_KEYS[i]] = null;
  }
  _bakedPlanetoids.ODLAMEK = null;
  _bakedPlanetoids.KOPALNIA = null;
  _bakedPlanetoids.BASTION = null;
  _planetoidMipmaps.ODLAMEK = null;
  _planetoidMipmaps.KOPALNIA = null;
  _planetoidMipmaps.BASTION = null;
  _planetoidMidMipmaps.ODLAMEK = null;
  _planetoidMidMipmaps.KOPALNIA = null;
  _planetoidMidMipmaps.BASTION = null;
  syncTurretSpriteRegistry();
}
