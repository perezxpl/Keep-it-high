// =========================================================================
// ARENAS/ARENA4/PLASMABOREFX.JS - MIEKKIE PRZEWODZENIE CIEPLA, ISKRY I OGNISKA P-03
// Czysty modul-lisc (0 importow, 0 cykli DAG):
// - Jednorazowo wypieczony offscreen sprite miekkiego zaru 64x64 (2 warianty:
//   gleboka czerwien #991b1b/#dc2626 oraz cieply zar #ea580c/#f97316 z prawdziwym
//   radialnym zanikaniem alfa do 0; w headless Node lekki fallback bez canvasu).
// - Warstwa wewnetrzna (drawPlasmaBoreRockGlow, 1x ctx.clip() na planetoide):
//     1. Miekkie stemplowanie rozmytego sprite'a (ctx.drawImage w trybie lighter,
//        niska alfa 0.12..0.28) wzdluz odcinka 0..heatDepthPx — ZERO twardego klina,
//        ZERO spiczastego grota, ZERO kryjacej naklejki! Faktura skaly caly czas przeswituje.
//     2. Stygnace slady ciepla (~5.0 s: cieply pomarancz -> ciemna czerwien -> 0)
//        zakotwiczone 1:1 w lokalnym ukladzie planetoidy.
// - Warstwa zewnetrzna (drawPlasmaBoreSplashRays, przestrzen swiata bez clip()):
//     1. Ogniska powierzchniowe osadzone dokladnie na krawedzi kolizji (zarowno
//        zewnetrznej przy sunieciu, jak i wewnetrznej po dogrzaniu na wylot — z
//        dodatkowymi bocznymi jezykami ognia wzdluz krawedzi i miekka poswiata ze sprite'a).
//     2. Lekkie, oszczedne iskry przy dotarciu ciepla na druga strone i sunieciu
//        po powierzchniach (prealokowana pula MAX_BORE_SPARKS = 64).
// ZERO shadowBlur, ZERO gradientow w draw(), ZERO ctx.filter, ZERO alokacji w draw/update.
// ZERO EMOJIS.
// =========================================================================

export const GLOW_SPRITE_SIZE = 64;
export const MAX_BORE_SPARKS = 64;
export const MAX_BORE_SCARS = 16;
export const MAX_SURFACE_FIRES = 24;
export const BORE_SCAR_DURATION = 5.0;
export const SURFACE_FIRE_MIN_SPACING = 72;
export const SURFACE_FIRE_MIN_LIFE = 4.2;
export const SURFACE_FIRE_MAX_LIFE = 5.8;
export const SURFACE_FIRE_IGNITE_RADIUS = 48;
export const SURFACE_FIRE_IGNITE_COOLDOWN = 0.35;
export const SURFACE_FIRE_BURN_FRAMES = 120; // ~2.0 s odswiezane przy kontakcie z ogniem

export const plasmaBoreFxStats = {
  clipCalls: 0,
  activeScars: 0,
  activeSurfaceFires: 0,
  breakthroughCount: 0,
  glowSpriteBakeCount: 0
};

// Jednorazowo wypiekane offscreen sprite'y miekkiego zaru 64x64 (poza draw()!)
const RED_GLOW_STOPS = [
  [0.00, 'rgba(220, 38, 38, 0.92)'],
  [0.26, 'rgba(185, 28, 28, 0.58)'],
  [0.54, 'rgba(153, 27, 27, 0.24)'],
  [0.80, 'rgba(127, 29, 29, 0.06)'],
  [1.00, 'rgba(127, 29, 29, 0.00)']
];
const WARM_GLOW_STOPS = [
  [0.00, 'rgba(251, 146, 60, 0.95)'],
  [0.22, 'rgba(249, 115, 22, 0.64)'],
  [0.50, 'rgba(234, 88, 12, 0.27)'],
  [0.78, 'rgba(194, 65, 12, 0.06)'],
  [1.00, 'rgba(194, 65, 12, 0.00)']
];

let _glowSpriteRed = null;
let _glowSpriteWarm = null;
let _glowSpritesInitialized = false;
const _glowSpritesView = { red: null, warm: null };

function bakeRadialGlowSprite(stops) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const c = document.createElement('canvas');
  if (!c || typeof c.getContext !== 'function') return null;
  c.width = GLOW_SPRITE_SIZE;
  c.height = GLOW_SPRITE_SIZE;
  const gctx = c.getContext('2d');
  if (!gctx || typeof gctx.createRadialGradient !== 'function' || typeof gctx.fillRect !== 'function') return null;
  const half = GLOW_SPRITE_SIZE * 0.5;
  const grad = gctx.createRadialGradient(half, half, 0, half, half, half);
  if (!grad || typeof grad.addColorStop !== 'function') return null;
  for (let i = 0; i < stops.length; i++) {
    grad.addColorStop(stops[i][0], stops[i][1]);
  }
  if (typeof gctx.clearRect === 'function') {
    gctx.clearRect(0, 0, GLOW_SPRITE_SIZE, GLOW_SPRITE_SIZE);
  }
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, GLOW_SPRITE_SIZE, GLOW_SPRITE_SIZE);
  return c;
}

/**
 * Wypieka 2 offscreen sprite'y 64x64 RAZ w srodowisku z DOM/canvas.
 * W headless Node (brak document) natychmiast zwraca false bez tworzenia canvasu.
 */
export function ensurePlasmaGlowSprites() {
  if (_glowSpritesInitialized) return _glowSpriteRed !== null && _glowSpriteWarm !== null;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return false;
  _glowSpritesInitialized = true;
  const red = bakeRadialGlowSprite(RED_GLOW_STOPS);
  const warm = bakeRadialGlowSprite(WARM_GLOW_STOPS);
  if (red && warm) {
    _glowSpriteRed = red;
    _glowSpriteWarm = warm;
    _glowSpritesView.red = red;
    _glowSpritesView.warm = warm;
    plasmaBoreFxStats.glowSpriteBakeCount++;
    return true;
  }
  _glowSpriteRed = null;
  _glowSpriteWarm = null;
  _glowSpritesView.red = null;
  _glowSpritesView.warm = null;
  return false;
}

export function getPlasmaGlowSprites() {
  return _glowSpritesView;
}

export function resetPlasmaGlowSpritesForTest() {
  _glowSpriteRed = null;
  _glowSpriteWarm = null;
  _glowSpritesView.red = null;
  _glowSpritesView.warm = null;
  _glowSpritesInitialized = false;
  plasmaBoreFxStats.glowSpriteBakeCount = 0;
}

// Wypiek przy inicjalizacji modulu w przegladarce (poza draw(); w headless Node pomijany)
ensurePlasmaGlowSprites();

// Prealokowana pula lekkich iskier (kind: 0 = jasna iskierka/smuga, 1 = drobny zar)
export const orbitalPlasmaBoreSparks = new Array(MAX_BORE_SPARKS);
for (let i = 0; i < MAX_BORE_SPARKS; i++) {
  orbitalPlasmaBoreSparks[i] = {
    active: false,
    kind: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 0.24,
    size: 2.2,
    color: '#fbbf24'
  };
}

// Prealokowana pula stygnacych pasm rozgrzanej skaly w lokalnym ukladzie planetoidy
export const orbitalPlasmaBoreScars = new Array(MAX_BORE_SCARS);
for (let i = 0; i < MAX_BORE_SCARS; i++) {
  orbitalPlasmaBoreScars[i] = {
    active: false,
    planetoidId: null,
    localX: 0,
    localY: 0,
    localAng: 0,
    thickness: 240,
    reachedDepth: 120,
    peakHeat: 0.5,
    reachedExit: false,
    life: 0,
    maxLife: BORE_SCAR_DURATION,
    seed: 0
  };
}

// Prealokowana pula ognisk powierzchniowych zakotwiczonych na krawedziach kolizji (1:1 z obrotem planetoidy)
export const orbitalPlasmaSurfaceFires = new Array(MAX_SURFACE_FIRES);
for (let i = 0; i < MAX_SURFACE_FIRES; i++) {
  orbitalPlasmaSurfaceFires[i] = {
    active: false,
    planetoidId: null,
    localX: 0,
    localY: 0,
    localNx: 0,
    localNy: -1,
    worldX: 0,
    worldY: 0,
    worldNx: 0,
    worldNy: -1,
    radius: 26,
    isInnerExit: false,
    life: 0,
    maxLife: 5.0,
    seed: 0,
    owner: null,
    ownerTeam: null,
    igniteCooldown: 0,
    emberTimer: 0.25
  };
}

let _boreSparkCursor = 0;
let _boreScarCursor = 0;
let _surfaceFireCursor = 0;
let _boreRng = 0x51a7b0e3;
let _scarSeedSeq = 1;

const DEG = Math.PI / 180;

// Prealokowane bufory raycastu grubosci skaly i geometrii krawedzi wylotowej (0 alokacji na klatke)
const MAX_EXIT_HITS = 64;
const _exitHitsBuf = new Float32Array(MAX_EXIT_HITS);
const _exitNxBuf = new Float32Array(MAX_EXIT_HITS);
const _exitNyBuf = new Float32Array(MAX_EXIT_HITS);
const _exitTxBuf = new Float32Array(MAX_EXIT_HITS);
const _exitTyBuf = new Float32Array(MAX_EXIT_HITS);
const _exitSegLeftBuf = new Float32Array(MAX_EXIT_HITS);
const _exitSegRightBuf = new Float32Array(MAX_EXIT_HITS);
const _exitOrderBuf = new Int32Array(MAX_EXIT_HITS);
const _surfaceFireBurnOpts = Object.freeze({ maxDuration: 220, intensity: 0.62, maxIntensity: 1.0 });

function clamp01(v) {
  return v < 0 ? 0 : (v > 1 ? 1 : v);
}

function nextBoreRand() {
  _boreRng = (Math.imul(_boreRng, 1664525) + 1013904223) >>> 0;
  return _boreRng / 4294967296;
}

function isPointInsideLocalPolygon(poly, px, py) {
  let inside = false;
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i].localX;
    const yi = poly[i].localY;
    const xj = poly[j].localX;
    const yj = poly[j].localY;
    const intersect = ((yi > py) !== (yj > py)) &&
      (px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function isPointInsideWorldPolygon(poly, px, py) {
  let inside = false;
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = ((yi > py) !== (yj > py)) &&
      (px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function isPointInsideAnyRockPlatform(plats, px, py) {
  for (let pi = 0; pi < plats.length; pi++) {
    const plat = plats[pi];
    if (!plat || plat.isWall || plat.solid === false || !plat.isClosedPolygon) continue;
    const poly = plat.polygon;
    if (!Array.isArray(poly) || poly.length < 3) continue;
    if (isPointInsideLocalPolygon(poly, px, py)) return true;
  }
  return false;
}

function sortExitOrderByDist(hitCount) {
  for (let i = 0; i < hitCount; i++) _exitOrderBuf[i] = i;
  for (let i = 1; i < hitCount; i++) {
    const idxKey = _exitOrderBuf[i];
    const distKey = _exitHitsBuf[idxKey];
    let j = i - 1;
    while (j >= 0 && _exitHitsBuf[_exitOrderBuf[j]] > distKey) {
      _exitOrderBuf[j + 1] = _exitOrderBuf[j];
      j--;
    }
    _exitOrderBuf[j + 1] = idxKey;
  }
}

/**
 * Wyznacza dokladna grubosc litej skaly (dystans do punktu wyjscia ciepla na przeciwleglej
 * krawedzi kolizji) wzdluz lokalnego promienia (localX, localY) + t * (localDirX, localDirY).
 * Opcjonalnie zapisuje do outInfo normalna i styczna wewnetrznej krawedzi + dlugosci segmentu.
 * Odporna na szwy miedzy stykajacymi sie blokami kolizji. ZERO alokacji.
 */
export function computeLocalRockExitDistance(ps, localX, localY, localDirX, localDirY, maxDist = 2400, outInfo = null) {
  const safeMax = (Number.isFinite(maxDist) && maxDist > 16) ? maxDist : 2400;
  if (outInfo) outInfo.valid = false;
  if (!ps || !Array.isArray(ps.platforms) || ps.platforms.length === 0) return safeMax;
  if (!Number.isFinite(localX) || !Number.isFinite(localY) || !Number.isFinite(localDirX) || !Number.isFinite(localDirY)) {
    return safeMax;
  }
  const dLen = Math.hypot(localDirX, localDirY);
  if (dLen <= 1e-5) return safeMax;
  const dx = localDirX / dLen;
  const dy = localDirY / dLen;

  const plats = ps.platforms;
  let hitCount = 0;

  for (let pi = 0; pi < plats.length; pi++) {
    const plat = plats[pi];
    if (!plat || plat.isWall || plat.solid === false || !plat.isClosedPolygon) continue;
    const poly = plat.polygon;
    if (!Array.isArray(poly) || poly.length < 3) continue;
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      const ex = b.localX - a.localX;
      const ey = b.localY - a.localY;
      const edgeLen = Math.hypot(ex, ey);
      if (edgeLen < 1e-5) continue;
      const denom = dx * ey - dy * ex;
      if (Math.abs(denom) < 1e-7) continue;
      const qx = a.localX - localX;
      const qy = a.localY - localY;
      const t = (qx * ey - qy * ex) / denom;
      if (t <= 4 || t > safeMax) continue;
      const u = (qx * dy - qy * dx) / denom;
      if (u < -0.001 || u > 1.001) continue;
      if (hitCount < MAX_EXIT_HITS) {
        const tx = ex / edgeLen;
        const ty = ey / edgeLen;
        let nx = -ty;
        let ny = tx;
        if (nx * dx + ny * dy < 0) {
          nx = -nx;
          ny = -ny;
        }
        const uClamped = clamp01(u);
        _exitHitsBuf[hitCount] = t;
        _exitNxBuf[hitCount] = nx;
        _exitNyBuf[hitCount] = ny;
        _exitTxBuf[hitCount] = tx;
        _exitTyBuf[hitCount] = ty;
        _exitSegLeftBuf[hitCount] = Math.max(0, uClamped * edgeLen - 4);
        _exitSegRightBuf[hitCount] = Math.max(0, (1 - uClamped) * edgeLen - 4);
        hitCount++;
      }
    }
  }

  if (hitCount === 0) {
    if (!isPointInsideAnyRockPlatform(plats, localX + dx * 8, localY + dy * 8)) {
      if (outInfo) {
        outInfo.valid = true;
        outInfo.dist = 12;
        outInfo.nx = dx;
        outInfo.ny = dy;
        outInfo.tx = -dy;
        outInfo.ty = dx;
        outInfo.segLeft = 0;
        outInfo.segRight = 0;
      }
      return 12;
    }
    return safeMax;
  }

  sortExitOrderByDist(hitCount);

  // Pierwsze przeciecie, za ktorym (t + 6 px) promien opuszcza lita kolizje (wyjscie do jaskini lub kosmosu)
  for (let i = 0; i < hitCount; i++) {
    const idx = _exitOrderBuf[i];
    const t = _exitHitsBuf[idx];
    if (t < 6) continue;
    const probeX = localX + dx * (t + 6);
    const probeY = localY + dy * (t + 6);
    if (!isPointInsideAnyRockPlatform(plats, probeX, probeY)) {
      const clampedT = Math.max(1, Math.min(safeMax, t));
      if (outInfo) {
        outInfo.valid = true;
        outInfo.dist = clampedT;
        outInfo.nx = _exitNxBuf[idx];
        outInfo.ny = _exitNyBuf[idx];
        outInfo.tx = _exitTxBuf[idx];
        outInfo.ty = _exitTyBuf[idx];
        outInfo.segLeft = _exitSegLeftBuf[idx];
        outInfo.segRight = _exitSegRightBuf[idx];
      }
      return clampedT;
    }
  }

  return safeMax;
}

/**
 * Wyznacza grubosc pojedynczego zamknietego wielokata w przestrzeni swiata (np. dryfujaca asteroida).
 * ZERO alokacji na klatke.
 */
export function computeWorldPolygonExitDistance(poly, hitX, hitY, dirX, dirY, maxDist = 2400, outInfo = null) {
  const safeMax = (Number.isFinite(maxDist) && maxDist > 16) ? maxDist : 2400;
  if (outInfo) outInfo.valid = false;
  if (!Array.isArray(poly) || poly.length < 3) return safeMax;
  const dLen = Math.hypot(dirX, dirY);
  if (dLen <= 1e-5) return safeMax;
  const dx = dirX / dLen;
  const dy = dirY / dLen;

  let hitCount = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const edgeLen = Math.hypot(ex, ey);
    if (edgeLen < 1e-5) continue;
    const denom = dx * ey - dy * ex;
    if (Math.abs(denom) < 1e-7) continue;
    const qx = a.x - hitX;
    const qy = a.y - hitY;
    const t = (qx * ey - qy * ex) / denom;
    if (t <= 4 || t > safeMax) continue;
    const u = (qx * dy - qy * dx) / denom;
    if (u < -0.001 || u > 1.001) continue;
    if (hitCount < MAX_EXIT_HITS) {
      const tx = ex / edgeLen;
      const ty = ey / edgeLen;
      let nx = -ty;
      let ny = tx;
      if (nx * dx + ny * dy < 0) {
        nx = -nx;
        ny = -ny;
      }
      const uClamped = clamp01(u);
      _exitHitsBuf[hitCount] = t;
      _exitNxBuf[hitCount] = nx;
      _exitNyBuf[hitCount] = ny;
      _exitTxBuf[hitCount] = tx;
      _exitTyBuf[hitCount] = ty;
      _exitSegLeftBuf[hitCount] = Math.max(0, uClamped * edgeLen - 4);
      _exitSegRightBuf[hitCount] = Math.max(0, (1 - uClamped) * edgeLen - 4);
      hitCount++;
    }
  }

  if (hitCount === 0) {
    if (!isPointInsideWorldPolygon(poly, hitX + dx * 8, hitY + dy * 8)) {
      if (outInfo) {
        outInfo.valid = true;
        outInfo.dist = 12;
        outInfo.nx = dx;
        outInfo.ny = dy;
        outInfo.tx = -dy;
        outInfo.ty = dx;
        outInfo.segLeft = 0;
        outInfo.segRight = 0;
      }
      return 12;
    }
    return safeMax;
  }

  sortExitOrderByDist(hitCount);

  for (let i = 0; i < hitCount; i++) {
    const idx = _exitOrderBuf[i];
    const t = _exitHitsBuf[idx];
    if (t < 6) continue;
    if (!isPointInsideWorldPolygon(poly, hitX + dx * (t + 6), hitY + dy * (t + 6))) {
      const clampedT = Math.max(1, Math.min(safeMax, t));
      if (outInfo) {
        outInfo.valid = true;
        outInfo.dist = clampedT;
        outInfo.nx = _exitNxBuf[idx];
        outInfo.ny = _exitNyBuf[idx];
        outInfo.tx = _exitTxBuf[idx];
        outInfo.ty = _exitTyBuf[idx];
        outInfo.segLeft = _exitSegLeftBuf[idx];
        outInfo.segRight = _exitSegRightBuf[idx];
      }
      return clampedT;
    }
  }

  return safeMax;
}

export function hasActiveCoolingBoreScars() {
  return plasmaBoreFxStats.activeScars > 0;
}

/**
 * Zapisuje stygnacy slad rozgrzanej skaly w lokalnym ukladzie planetoidy (obraca sie z nia 1:1).
 */
export function spawnCoolingBoreScar(
  planetoidId,
  localX,
  localY,
  localDirX,
  localDirY,
  thickness,
  reachedDepth,
  peakHeat,
  reachedExit = false
) {
  if (!planetoidId || !Number.isFinite(localX) || !Number.isFinite(localY)) return;
  if (!Number.isFinite(reachedDepth) || reachedDepth <= 3) return;
  const dLen = Math.hypot(localDirX, localDirY);
  if (dLen <= 1e-5) return;

  const sc = orbitalPlasmaBoreScars[_boreScarCursor];
  _boreScarCursor = (_boreScarCursor + 1) % MAX_BORE_SCARS;

  const wasActive = sc.active;
  sc.active = true;
  sc.planetoidId = planetoidId;
  sc.localX = localX;
  sc.localY = localY;
  sc.localAng = Math.atan2(localDirY / dLen, localDirX / dLen);
  sc.thickness = (Number.isFinite(thickness) && thickness > 8) ? thickness : Math.max(24, reachedDepth);
  sc.reachedDepth = Math.min(sc.thickness, Math.max(8, reachedDepth));
  sc.peakHeat = clamp01(Number.isFinite(peakHeat) ? peakHeat : 0.45);
  sc.reachedExit = !!reachedExit;
  sc.maxLife = BORE_SCAR_DURATION;
  sc.life = BORE_SCAR_DURATION;
  sc.seed = (_scarSeedSeq++ * 1.73) % 100;

  if (!wasActive) {
    plasmaBoreFxStats.activeScars++;
  }
}

function allocBoreSpark() {
  const sp = orbitalPlasmaBoreSparks[_boreSparkCursor];
  _boreSparkCursor = (_boreSparkCursor + 1) % MAX_BORE_SPARKS;
  return sp;
}

/**
 * Lekkie, subtelne iskry odskakujace wzdluz stycznej i normalnej podczas suniecia
 * promienia po powierzchniach lub przy rozgrzanej wewnetrznej krawedzi. ZERO ciezkich bryl/dymu.
 */
export function spawnPlasmaBoreSparks(hitX, hitY, nx, ny, dirX, dirY, count = 2) {
  if (!Number.isFinite(hitX) || !Number.isFinite(hitY)) return;
  const nLen = Math.hypot(nx || 0, ny || 0);
  let unx = nLen > 1e-5 ? (nx / nLen) : 0;
  let uny = nLen > 1e-5 ? (ny / nLen) : -1;
  if (nLen <= 1e-5) {
    const dLen = Math.hypot(dirX || 0, dirY || 0);
    if (dLen > 1e-5) {
      unx = -dirX / dLen;
      uny = -dirY / dLen;
    }
  }
  const tx = -uny;
  const ty = unx;
  const safeCount = Math.min(4, Math.max(1, count | 0));

  for (let n = 0; n < safeCount; n++) {
    const sp = allocBoreSpark();
    const side = nextBoreRand() < 0.5 ? -1 : 1;
    const tangSpd = (135 + nextBoreRand() * 230) * side;
    const normSpd = 75 + nextBoreRand() * 155;
    const life = 0.14 + nextBoreRand() * 0.17;

    sp.active = true;
    sp.kind = nextBoreRand() < 0.78 ? 0 : 1;
    sp.x = hitX + unx * (2 + nextBoreRand() * 5) + tx * ((nextBoreRand() - 0.5) * 14);
    sp.y = hitY + uny * (2 + nextBoreRand() * 5) + ty * ((nextBoreRand() - 0.5) * 14);
    sp.vx = tx * tangSpd + unx * normSpd;
    sp.vy = ty * tangSpd + uny * normSpd;
    sp.life = life;
    sp.maxLife = life;
    sp.size = sp.kind === 0 ? (1.8 + nextBoreRand() * 1.4) : (2.2 + nextBoreRand() * 1.2);
    const colRoll = nextBoreRand();
    sp.color = colRoll < 0.35 ? '#fff7ed' : (colRoll < 0.78 ? '#fbbf24' : '#f97316');
  }
}

/**
 * Lekki rozprysk drobnych jasnych iskier w momencie dotarcia ciepla do wewnetrznej/przeciwleglej
 * krawedzi kolizji (exitPoint). Kierowany wzdluz normalnej krawedzi w strone jaskini/przestrzeni.
 */
export function triggerPlasmaBoreBreakthrough(exitX, exitY, outNx, outNy) {
  if (!Number.isFinite(exitX) || !Number.isFinite(exitY)) return;
  const dLen = Math.hypot(outNx, outNy);
  const ux = dLen > 1e-5 ? (outNx / dLen) : -1;
  const uy = dLen > 1e-5 ? (outNy / dLen) : 0;
  const outAng = Math.atan2(uy, ux);
  const px = -uy;
  const py = ux;

  plasmaBoreFxStats.breakthroughCount++;

  const coneHalf = 46 * DEG;
  const burstCount = 12;
  for (let i = 0; i < burstCount; i++) {
    const sp = allocBoreSpark();
    const spread = (nextBoreRand() * 2 - 1) * coneHalf;
    const ang = outAng + spread;
    const lat = (nextBoreRand() * 2 - 1) * 14;
    const spd = 195 + nextBoreRand() * 255;
    const life = 0.16 + nextBoreRand() * 0.22;

    sp.active = true;
    sp.kind = i < 9 ? 0 : 1;
    sp.x = exitX + ux * (2 + nextBoreRand() * 7) + px * lat;
    sp.y = exitY + uy * (2 + nextBoreRand() * 7) + py * lat;
    sp.vx = Math.cos(ang) * spd;
    sp.vy = Math.sin(ang) * spd;
    sp.life = life;
    sp.maxLife = life;
    sp.size = sp.kind === 0 ? (2.0 + nextBoreRand() * 1.5) : (2.6 + nextBoreRand() * 1.4);
    sp.color = (i % 3) === 0 ? '#fff7ed' : ((i % 3) === 1 ? '#fbbf24' : '#f97316');
  }
}

/**
 * Zapala zywe ognisko powierzchniowe zakotwiczone DOKLADNIE na krawedzi kolizji planetoidy
 * (lub w przestrzeni swiata dla obiektow bez planetoidId).
 * Pilnuje minimalnego odstepu przestrzennego (SURFACE_FIRE_MIN_SPACING = 72 px)
 * i limitu puli (MAX_SURFACE_FIRES = 24), zeby szybkie machanie promieniem nie zapychalo FPS.
 */
export function spawnPlasmaSurfaceFire(
  planetoidState,
  worldX,
  worldY,
  worldNx,
  worldNy,
  owner = null,
  ownerTeam = null,
  radius = 26,
  isInnerExit = false
) {
  if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) return false;
  const nLen = Math.hypot(worldNx || 0, worldNy || 0);
  const wnx = nLen > 1e-5 ? (worldNx / nLen) : 0;
  const wny = nLen > 1e-5 ? (worldNy / nLen) : -1;

  const pid = (planetoidState && planetoidState.id) ? planetoidState.id : null;
  let localX = worldX;
  let localY = worldY;
  let localNx = wnx;
  let localNy = wny;

  if (pid) {
    const cosP = Number.isFinite(planetoidState.cos) ? planetoidState.cos : Math.cos(planetoidState.angle || 0);
    const sinP = Number.isFinite(planetoidState.sin) ? planetoidState.sin : Math.sin(planetoidState.angle || 0);
    const relX = worldX - planetoidState.cx;
    const relY = worldY - planetoidState.cy;
    localX = relX * cosP + relY * sinP;
    localY = -relX * sinP + relY * cosP;
    localNx = wnx * cosP + wny * sinP;
    localNy = -wnx * sinP + wny * cosP;
  }

  const clampedR = Math.max(18, Math.min(36, Number.isFinite(radius) ? radius : 26));
  const minDistSq = SURFACE_FIRE_MIN_SPACING * SURFACE_FIRE_MIN_SPACING;
  let freeSlot = null;
  let oldestSlot = null;
  let oldestLife = Infinity;

  for (let i = 0; i < MAX_SURFACE_FIRES; i++) {
    const f = orbitalPlasmaSurfaceFires[i];
    if (!f.active) {
      if (!freeSlot) freeSlot = f;
      continue;
    }
    if (f.life < oldestLife) {
      oldestLife = f.life;
      oldestSlot = f;
    }
    if (f.planetoidId === pid) {
      const dx = pid ? (f.localX - localX) : (f.worldX - worldX);
      const dy = pid ? (f.localY - localY) : (f.worldY - worldY);
      if (dx * dx + dy * dy < minDistSq) {
        // Odswiez istniejace ognisko w poblizu zamiast dublowac sloty
        f.life = Math.max(f.life, f.maxLife * 0.94);
        if (isInnerExit) {
          f.isInnerExit = true;
          f.radius = Math.max(f.radius, clampedR);
        }
        if (owner) {
          f.owner = owner;
          f.ownerTeam = ownerTeam || null;
        }
        return false;
      }
    }
  }

  const slot = freeSlot || oldestSlot || orbitalPlasmaSurfaceFires[_surfaceFireCursor];
  _surfaceFireCursor = (_surfaceFireCursor + 1) % MAX_SURFACE_FIRES;

  const wasActive = slot.active;
  const maxLife = SURFACE_FIRE_MIN_LIFE + nextBoreRand() * (SURFACE_FIRE_MAX_LIFE - SURFACE_FIRE_MIN_LIFE);
  slot.active = true;
  slot.planetoidId = pid;
  slot.localX = localX;
  slot.localY = localY;
  slot.localNx = localNx;
  slot.localNy = localNy;
  slot.worldX = worldX;
  slot.worldY = worldY;
  slot.worldNx = wnx;
  slot.worldNy = wny;
  slot.radius = clampedR;
  slot.isInnerExit = !!isInnerExit;
  slot.life = maxLife;
  slot.maxLife = maxLife;
  slot.seed = nextBoreRand() * 62.83;
  slot.owner = owner || null;
  slot.ownerTeam = ownerTeam || null;
  slot.igniteCooldown = 0;
  slot.emberTimer = 0.20 + nextBoreRand() * 0.35;

  if (!wasActive) {
    plasmaBoreFxStats.activeSurfaceFires++;
  }
  return true;
}

export function updatePlasmaBoreFx(safeDt, planetoids = null, combatants = null, igniteFn = null, isHostileFn = null) {
  const dt = (typeof safeDt === 'number' && safeDt > 0 && safeDt < 0.1) ? safeDt : (1 / 60);
  const sparkDrag = Math.max(0.72, 1 - dt * 2.8);

  for (let i = 0; i < MAX_BORE_SPARKS; i++) {
    const sp = orbitalPlasmaBoreSparks[i];
    if (!sp.active) continue;
    sp.life -= dt;
    if (sp.life <= 1e-4) {
      sp.active = false;
      continue;
    }
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.vx *= sparkDrag;
    sp.vy *= sparkDrag;
  }

  let activeScars = 0;
  for (let i = 0; i < MAX_BORE_SCARS; i++) {
    const sc = orbitalPlasmaBoreScars[i];
    if (!sc.active) continue;
    sc.life -= dt;
    if (sc.life <= 1e-4) {
      sc.active = false;
      sc.life = 0;
      sc.planetoidId = null;
      continue;
    }
    activeScars++;
  }
  plasmaBoreFxStats.activeScars = activeScars;

  // Aktualizacja ognisk powierzchniowych (obrot 1:1 z planetoida, delikatne iskierki i podpalanie postaci)
  const hasPlanetoids = Array.isArray(planetoids) && planetoids.length > 0;
  const hasCombatants = Array.isArray(combatants) && combatants.length > 0 && typeof igniteFn === 'function';
  let activeFires = 0;
  let emberBudget = 1;

  for (let i = 0; i < MAX_SURFACE_FIRES; i++) {
    const f = orbitalPlasmaSurfaceFires[i];
    if (!f.active) continue;
    f.life -= dt;
    if (f.life <= 1e-4) {
      f.active = false;
      f.life = 0;
      f.planetoidId = null;
      f.isInnerExit = false;
      f.owner = null;
      f.ownerTeam = null;
      continue;
    }
    activeFires++;

    if (f.planetoidId && hasPlanetoids) {
      for (let p = 0; p < planetoids.length; p++) {
        const ps = planetoids[p];
        if (ps && ps.id === f.planetoidId) {
          const cosP = Number.isFinite(ps.cos) ? ps.cos : Math.cos(ps.angle || 0);
          const sinP = Number.isFinite(ps.sin) ? ps.sin : Math.sin(ps.angle || 0);
          f.worldX = ps.cx + f.localX * cosP - f.localY * sinP;
          f.worldY = ps.cy + f.localX * sinP + f.localY * cosP;
          f.worldNx = f.localNx * cosP - f.localNy * sinP;
          f.worldNy = f.localNx * sinP + f.localNy * cosP;
          break;
        }
      }
    }

    // Rzadka, oszczedna iskierka unoszaca sie z krawedzi ognia (max 1/klatke lacznie)
    if (emberBudget > 0 && f.life > 0.6) {
      f.emberTimer -= dt;
      if (f.emberTimer <= 0) {
        f.emberTimer = 0.40 + nextBoreRand() * 0.52;
        emberBudget--;
        const sp = allocBoreSpark();
        const tx = -f.worldNy;
        const ty = f.worldNx;
        const lat = (nextBoreRand() - 0.5) * f.radius * 1.25;
        const outSpd = 50 + nextBoreRand() * 80;
        const sideSpd = (nextBoreRand() - 0.5) * 45;
        const life = 0.22 + nextBoreRand() * 0.20;
        sp.active = true;
        sp.kind = 1;
        sp.x = f.worldX + tx * lat + f.worldNx * 4;
        sp.y = f.worldY + ty * lat + f.worldNy * 4;
        sp.vx = f.worldNx * outSpd + tx * sideSpd;
        sp.vy = f.worldNy * outSpd + ty * sideSpd;
        sp.life = life;
        sp.maxLife = life;
        sp.size = 1.8 + nextBoreRand() * 1.2;
        sp.color = nextBoreRand() < 0.55 ? '#fbbf24' : '#f97316';
      }
    }

    // Podpalanie postaci wchodzacych w plonaca krawedz (z lekkim cooldownem)
    if (f.igniteCooldown > 0) {
      f.igniteCooldown = Math.max(0, f.igniteCooldown - dt);
    } else if (hasCombatants) {
      const hitR = f.radius + 26;
      const hitRSq = hitR * hitR;
      let ignitedAny = false;
      for (let c = 0; c < combatants.length; c++) {
        const tgt = combatants[c];
        if (!tgt || tgt.isDead || tgt.active === false) continue;
        if (typeof isHostileFn === 'function' && !isHostileFn(tgt, f.owner, f.ownerTeam)) continue;
        const cx = tgt.x + (tgt.w || 24) * 0.5;
        const cy = tgt.y + (tgt.h || 70) * 0.60;
        const dx = cx - f.worldX;
        const dy = cy - f.worldY;
        if (dx * dx + dy * dy <= hitRSq) {
          igniteFn(tgt, f.owner, SURFACE_FIRE_BURN_FRAMES, _surfaceFireBurnOpts);
          ignitedAny = true;
        }
      }
      if (ignitedAny) {
        f.igniteCooldown = SURFACE_FIRE_IGNITE_COOLDOWN;
      }
    }
  }
  plasmaBoreFxStats.activeSurfaceFires = activeFires;
}

export function resetPlasmaBoreFx() {
  for (let i = 0; i < MAX_BORE_SPARKS; i++) {
    orbitalPlasmaBoreSparks[i].active = false;
  }
  for (let i = 0; i < MAX_BORE_SCARS; i++) {
    orbitalPlasmaBoreScars[i].active = false;
    orbitalPlasmaBoreScars[i].life = 0;
    orbitalPlasmaBoreScars[i].planetoidId = null;
  }
  for (let i = 0; i < MAX_SURFACE_FIRES; i++) {
    const f = orbitalPlasmaSurfaceFires[i];
    f.active = false;
    f.life = 0;
    f.planetoidId = null;
    f.isInnerExit = false;
    f.owner = null;
    f.ownerTeam = null;
    f.igniteCooldown = 0;
  }
  plasmaBoreFxStats.activeScars = 0;
  plasmaBoreFxStats.activeSurfaceFires = 0;
  _boreSparkCursor = 0;
  _boreScarCursor = 0;
  _surfaceFireCursor = 0;
  _boreRng = 0x51a7b0e3;
}

/**
 * Stempluje pojedynczy miekki punkt zaru:
 * - w przegladarce: ctx.drawImage(prebakedSprite, ...) z idealnym radialnym zanikaniem alfa do 0,
 * - w headless Node (brak sprite'a): miekki polprzezroczysty okrag (ZERO spiczastych wielokatow).
 */
function stampSoftGlow(ctx, sprite, fallbackOuterColor, fallbackInnerColor, x, y, radius, alpha) {
  if (radius <= 1.5 || alpha <= 0.006) return;
  if (sprite && typeof ctx.drawImage === 'function') {
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
    return;
  }
  // Lekki fallback dla headless Node (0 gradientow, 0 canvasow, 0 ostrych krawedzi)
  ctx.fillStyle = fallbackOuterColor;
  ctx.globalAlpha = alpha * 0.55;
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.92, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = fallbackInnerColor;
  ctx.globalAlpha = alpha * 0.58;
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.52, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Rysuje bardzo miekkie, rozproszone rozgrzewanie skaly w linii promienia i delikatnie na boki
 * przez geste stemplowanie wypieczonego sprite'a 64x64 w trybie lighter (niska alfa 0.12..0.28).
 * Efekt barwi i rozgrzewa fakture kamienia od srodka — ZERO twardego "olowka/klina",
 * ZERO #140d0c, ZERO bialej kulki, ZERO gradientow w draw(), ZERO alokacji.
 */
function drawSubtleRockThermalGlowLocal(ctx, localX, localY, localAng, depth, heat, reachedExit, tNow, seed, coolAge = 0) {
  if (depth <= 2 || heat <= 0.02) return;
  if (!_glowSpritesInitialized) ensurePlasmaGlowSprites();

  const h = clamp01(heat);
  const coolFade = clamp01(1 - coolAge);
  if (coolFade <= 0.01) return;

  const pulse = 0.94 + 0.06 * Math.sin(tNow * 8.5 + seed);
  const redSprite = _glowSpriteRed;
  const warmSprite = _glowSpriteWarm;

  ctx.save();
  ctx.translate(localX, localY);
  ctx.rotate(localAng);
  ctx.globalCompositeOperation = 'lighter';

  // 1. Szeroka, delikatna boczna poswiata ciemnej czerwieni (#991b1b / #dc2626) wnikajaca w skale
  const redBaseR = 54 + 22 * h;
  const redCount = Math.min(26, Math.max(3, Math.ceil(depth / 26)));
  const redAlphaBase = (0.12 + 0.08 * h) * coolFade * pulse;

  if (redAlphaBase > 0.008) {
    for (let s = 0; s <= redCount; s++) {
      const u = s / redCount;
      const x = u * depth;
      const dy = Math.sin(u * 5.2 + seed) * 4.2;
      const longFade = reachedExit
        ? (0.74 + 0.26 * (1 - u * 0.32))
        : (0.16 + 0.84 * Math.pow(1 - u, 0.78));
      const radScale = reachedExit
        ? (0.90 + 0.14 * Math.sin(u * Math.PI))
        : (1.0 - u * 0.28);
      const r = redBaseR * radScale;
      const a = Math.min(0.24, redAlphaBase * longFade);
      stampSoftGlow(ctx, redSprite, '#991b1b', '#dc2626', x, dy, r, a);
    }
    // Miekki rozblysk rozgrzania przy kontakcie zewnetrznym (x = 0) i wewnetrznym (x = depth)
    stampSoftGlow(ctx, redSprite, '#991b1b', '#dc2626', 0, 0, redBaseR * 1.12, Math.min(0.26, redAlphaBase * 1.18));
    if (reachedExit) {
      stampSoftGlow(ctx, redSprite, '#991b1b', '#dc2626', depth, 0, redBaseR * 1.16, Math.min(0.28, redAlphaBase * 1.24));
    }
  }

  // 2. Wezsze, cieplejsze polprzezroczyste pasmo w osi promienia (#ea580c / #f97316)
  // Podczas stygniecia wygasa szybciej (do coolAge=0.68), przechodzac w ciemna czerwien
  if (coolAge < 0.68) {
    const warmCool = clamp01(1 - coolAge / 0.68);
    const warmDepth = reachedExit ? depth : (depth * 0.90);
    const warmBaseR = 26 + 11 * h;
    const warmCount = Math.min(24, Math.max(3, Math.ceil(warmDepth / 22)));
    const warmAlphaBase = (0.13 + 0.11 * h) * warmCool * pulse;

    if (warmAlphaBase > 0.008 && warmDepth > 1.5) {
      for (let s = 0; s <= warmCount; s++) {
        const u = s / warmCount;
        const x = u * warmDepth;
        const dy = Math.sin(u * 5.2 + seed) * 2.6;
        const longFade = reachedExit
          ? (0.70 + 0.30 * (1 - u * 0.28))
          : Math.pow(1 - u, 0.90);
        const radScale = reachedExit
          ? (0.92 + 0.12 * Math.sin(u * Math.PI))
          : (1.0 - u * 0.32);
        const r = warmBaseR * radScale;
        const a = Math.min(0.28, warmAlphaBase * longFade);
        stampSoftGlow(ctx, warmSprite, '#ea580c', '#f97316', x, dy, r, a);
      }
      stampSoftGlow(ctx, warmSprite, '#ea580c', '#f97316', 0, 0, warmBaseR * 1.28, Math.min(0.30, warmAlphaBase * 1.20));
      if (reachedExit) {
        stampSoftGlow(ctx, warmSprite, '#ea580c', '#f97316', depth, 0, warmBaseR * 1.38, Math.min(0.32, warmAlphaBase * 1.32));
      }
    }
  }

  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();
}

/**
 * Warstwa 1 (wewnatrz 1x ctx.clip() dla planetoidy w jej lokalnym ukladzie):
 * - stygnace slady rozgrzania skaly (~5.0 s),
 * - biezacy rozgrzewany odcinek 0..heatDepthPx (lacznie ze stanem pelnego dogrzania do wewnetrznej sciany).
 * Guard clip(): 0 wywolan clip(), jesli brak aktywnego grzania/stygniecia.
 * ZERO shadowBlur, ZERO gradientow w draw(), ZERO ctx.filter, ZERO alokacji.
 */
export function drawPlasmaBoreRockGlow(ctx, ps, beams, nowTime) {
  if (!ctx || !ps || !ps.id) return;

  let activeBeam = null;
  if (Array.isArray(beams)) {
    for (let i = 0; i < beams.length; i++) {
      const bm = beams[i];
      if (bm && bm.active && bm.boreActive && bm.borePlanetoidId === ps.id && bm.boreDepth > 3) {
        activeBeam = bm;
        break;
      }
    }
  }

  let hasScarForPs = false;
  if (plasmaBoreFxStats.activeScars > 0) {
    for (let i = 0; i < MAX_BORE_SCARS; i++) {
      const sc = orbitalPlasmaBoreScars[i];
      if (sc.active && sc.planetoidId === ps.id) {
        hasScarForPs = true;
        break;
      }
    }
  }

  if (!activeBeam && !hasScarForPs) return;

  const plats = ps.platforms;
  if (!Array.isArray(plats) || plats.length === 0) return;

  ctx.save();
  ctx.beginPath();
  let clippedAny = false;
  for (let pi = 0; pi < plats.length; pi++) {
    const plat = plats[pi];
    if (!plat || plat.isWall || plat.solid === false || !plat.isClosedPolygon) continue;
    const poly = plat.polygon;
    if (!Array.isArray(poly) || poly.length < 3) continue;
    ctx.moveTo(poly[0].localX, poly[0].localY);
    for (let v = 1; v < poly.length; v++) {
      ctx.lineTo(poly[v].localX, poly[v].localY);
    }
    ctx.closePath();
    clippedAny = true;
  }
  if (!clippedAny) {
    ctx.restore();
    return;
  }
  if (typeof ctx.clip === 'function') {
    plasmaBoreFxStats.clipCalls++;
    ctx.clip();
  }

  const prevComp = ctx.globalCompositeOperation || 'source-over';
  const tNow = Number.isFinite(nowTime) ? nowTime : 0;

  // 1. Stygnace slady rozgrzania w lokalnym ukladzie planetoidy (~5.0 s)
  if (hasScarForPs) {
    for (let i = 0; i < MAX_BORE_SCARS; i++) {
      const sc = orbitalPlasmaBoreScars[i];
      if (!sc.active || sc.planetoidId !== ps.id) continue;
      const frac = clamp01(sc.life / Math.max(0.1, sc.maxLife));
      const age = 1 - frac;
      drawSubtleRockThermalGlowLocal(
        ctx,
        sc.localX,
        sc.localY,
        sc.localAng,
        sc.reachedDepth,
        sc.peakHeat,
        sc.reachedExit,
        tNow,
        sc.seed,
        age
      );
    }
  }

  // 2. Aktualnie nagrzewany (lub dogrzany na wylot) odcinek 0..heatDepthPx w blokujacej scianie
  if (activeBeam) {
    const bx = activeBeam.boreHitX;
    const by = activeBeam.boreHitY;
    const bdx = activeBeam.boreDirX;
    const bdy = activeBeam.boreDirY;
    if (Number.isFinite(bx) && Number.isFinite(by) && Number.isFinite(bdx) && Number.isFinite(bdy)) {
      const dLen = Math.hypot(bdx, bdy);
      if (dLen > 1e-5) {
        const uxW = bdx / dLen;
        const uyW = bdy / dLen;
        const cosP = Number.isFinite(ps.cos) ? ps.cos : Math.cos(ps.angle || 0);
        const sinP = Number.isFinite(ps.sin) ? ps.sin : Math.sin(ps.angle || 0);
        const relX = bx - ps.cx;
        const relY = by - ps.cy;
        const localX = relX * cosP + relY * sinP;
        const localY = -relX * sinP + relY * cosP;
        const localDirX = uxW * cosP + uyW * sinP;
        const localDirY = -uxW * sinP + uyW * cosP;
        const localAng = Math.atan2(localDirY, localDirX);
        const prog = clamp01(activeBeam.boreProgress || 0);
        const thickness = (Number.isFinite(activeBeam.boreRockThickness) && activeBeam.boreRockThickness > 4)
          ? activeBeam.boreRockThickness
          : computeLocalRockExitDistance(ps, localX, localY, localDirX, localDirY, 2400);
        const depth = Math.min(thickness, Math.max(4, activeBeam.boreDepth || (thickness * prog)));
        const reachedExit = !!(activeBeam.heatReachedExit || activeBeam.borePierced || prog >= 0.999);
        const heat = clamp01(0.30 + 0.70 * Math.max(prog, Math.min(1, depth / 170)));

        drawSubtleRockThermalGlowLocal(ctx, localX, localY, localAng, depth, heat, reachedExit, tNow, 1.37, 0);
      }
    }
  }

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = prevComp;
  ctx.restore();
}

function drawFlameTongue(ctx, ox, tw, th, sway, fade, drawCore) {
  ctx.fillStyle = '#ea580c';
  ctx.globalAlpha = 0.54 * fade;
  ctx.beginPath();
  ctx.moveTo(ox - tw, 2);
  ctx.lineTo(ox - tw * 0.48 + sway * 0.38, -th * 0.54);
  ctx.lineTo(ox + sway, -th);
  ctx.lineTo(ox + tw * 0.48 + sway * 0.38, -th * 0.54);
  ctx.lineTo(ox + tw, 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f97316';
  ctx.globalAlpha = 0.64 * fade;
  ctx.beginPath();
  ctx.moveTo(ox - tw * 0.68, 1);
  ctx.lineTo(ox - tw * 0.28 + sway * 0.34, -th * 0.46);
  ctx.lineTo(ox + sway * 0.72, -th * 0.78);
  ctx.lineTo(ox + tw * 0.28 + sway * 0.34, -th * 0.46);
  ctx.lineTo(ox + tw * 0.68, 1);
  ctx.closePath();
  ctx.fill();

  if (drawCore) {
    ctx.fillStyle = '#fde047';
    ctx.globalAlpha = 0.72 * fade;
    ctx.beginPath();
    ctx.moveTo(ox - tw * 0.38, 0);
    ctx.lineTo(ox + sway * 0.44, -th * 0.50);
    ctx.lineTo(ox + tw * 0.38, 0);
    ctx.closePath();
    ctx.fill();
  }
}

/**
 * Rysuje zywe, wyrazne ogniska osadzone DOKLADNIE na krawedzi kolizji (czytelne z bliska
 * i z panoramy zoom=0.122): miekka poswiata z wypieczonego sprite'a + 3-5 migoczacych jezykow
 * plomieni skierowanych wzdluz normalnej od powierzchni na zewnatrz / do jaskini.
 * ZERO shadowBlur, ZERO gradientow w draw(), ZERO alokacji.
 */
function drawPlasmaSurfaceFires(ctx, tNow) {
  if (!_glowSpritesInitialized) ensurePlasmaGlowSprites();
  const prevComp = ctx.globalCompositeOperation || 'source-over';
  const redSprite = _glowSpriteRed;
  const warmSprite = _glowSpriteWarm;

  for (let i = 0; i < MAX_SURFACE_FIRES; i++) {
    const f = orbitalPlasmaSurfaceFires[i];
    if (!f.active) continue;
    const frac = clamp01(f.life / Math.max(0.1, f.maxLife));
    const fade = frac < 0.25 ? (frac / 0.25) : 1.0;
    if (fade <= 0.01) continue;

    // Os -Y wskazuje wzdluz normalnej krawedzi na zewnatrz skaly (lub do wnetrza jaskini)
    const ang = Math.atan2(f.worldNy, f.worldNx) + Math.PI * 0.5;
    const r = f.radius * (0.82 + 0.18 * fade);
    const swayA = Math.sin(tNow * 14.0 + f.seed) * 5.0;
    const swayB = Math.cos(tNow * 19.5 + f.seed * 1.7) * 4.2;
    const hScale = 0.86 + 0.22 * Math.sin(tNow * 16.0 + f.seed * 0.6);

    ctx.save();
    ctx.translate(f.worldX, f.worldY);
    ctx.rotate(ang);
    ctx.globalCompositeOperation = 'lighter';

    // 1. Miekka, ciepla poswiata u podstawy na samej krawedzi (z wypieczonego sprite'a 64x64)
    const haloScale = f.isInnerExit ? 1.25 : 1.0;
    if (redSprite && warmSprite && typeof ctx.drawImage === 'function') {
      const rw = r * 1.65 * haloScale;
      const rh = r * 1.05 * haloScale;
      ctx.globalAlpha = 0.28 * fade;
      ctx.drawImage(redSprite, -rw, -rh * 1.15, rw * 2, rh * 2);

      const ww = r * 1.15 * haloScale;
      const wh = r * 0.85 * haloScale;
      ctx.globalAlpha = 0.26 * fade;
      ctx.drawImage(warmSprite, -ww, -wh * 1.25, ww * 2, wh * 2);
    } else {
      ctx.fillStyle = '#b91c1c';
      ctx.globalAlpha = 0.26 * fade;
      ctx.beginPath();
      ctx.arc(0, -r * 0.15, r * 0.92 * haloScale, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Migoczace jezyki plomieni rozlewajace sie wzdluz krawedzi kolizji
    if (f.isInnerExit) {
      // Glowne ognisko na wewnetrznej krawedzi + 2 mniejsze boczne jezyki wzdluz powierzchni
      drawFlameTongue(ctx, -r * 0.92, r * 0.28, r * 0.92 * hScale, swayB * 0.9, fade, false);
      drawFlameTongue(ctx, -r * 0.42, r * 0.36, r * 1.22 * hScale, -swayB * 0.75, fade, fade > 0.4);
      drawFlameTongue(ctx, 0, r * 0.50, r * 1.68 * hScale, swayA, fade, true);
      drawFlameTongue(ctx, r * 0.42, r * 0.36, r * 1.26 * hScale, swayB * 0.8, fade, fade > 0.4);
      drawFlameTongue(ctx, r * 0.92, r * 0.28, r * 0.96 * hScale, -swayA * 0.7, fade, false);
    } else {
      drawFlameTongue(ctx, -r * 0.38, r * 0.34, r * 1.08 * hScale, swayB, fade, fade > 0.45);
      drawFlameTongue(ctx, 0, r * 0.46, r * 1.50 * hScale, swayA, fade, true);
      drawFlameTongue(ctx, r * 0.38, r * 0.34, r * 1.15 * hScale, -swayB * 0.85, fade, fade > 0.45);
    }

    ctx.restore();
  }

  ctx.globalCompositeOperation = prevComp;
}

/**
 * Warstwa 2 (przestrzen swiata, bez clip(), rysowana na wierzchu planetoid):
 * - wyrazne, estetyczne ogniska na krawedziach kolizji (obracajace sie 1:1 z planetoidami),
 * - oszczedna pula lekkich iskier z wewnetrznego wylotu ciepla i suniecia po powierzchni.
 * ZERO kielicha wlotowego, ZERO wybuchu/kuli ognia, ZERO shadowBlur, ZERO gradientow, ZERO alokacji.
 */
export function drawPlasmaBoreSplashRays(ctx, beams, nowTime) {
  void beams;
  if (!ctx) return;

  const hasFires = plasmaBoreFxStats.activeSurfaceFires > 0;
  let hasAnySpark = false;
  for (let i = 0; i < MAX_BORE_SPARKS; i++) {
    if (orbitalPlasmaBoreSparks[i].active) {
      hasAnySpark = true;
      break;
    }
  }

  if (!hasFires && !hasAnySpark) return;

  const prevComp = ctx.globalCompositeOperation || 'source-over';
  const prevCap = ctx.lineCap || 'butt';
  const tNow = Number.isFinite(nowTime) ? nowTime : 0;

  if (hasFires) {
    drawPlasmaSurfaceFires(ctx, tNow);
  }

  if (hasAnySpark) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < MAX_BORE_SPARKS; i++) {
      const sp = orbitalPlasmaBoreSparks[i];
      if (!sp.active) continue;
      const frac = clamp01(sp.life / Math.max(0.05, sp.maxLife));
      if (sp.kind === 0) {
        ctx.strokeStyle = sp.color;
        ctx.globalAlpha = frac * 0.92;
        ctx.lineWidth = Math.max(1.2, sp.size * (0.45 + 0.55 * frac));
        ctx.beginPath();
        ctx.moveTo(sp.x - sp.vx * 0.028, sp.y - sp.vy * 0.028);
        ctx.lineTo(sp.x, sp.y);
        ctx.stroke();
      } else {
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = frac * 0.85;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, Math.max(1.0, sp.size * (0.40 + 0.60 * frac)), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.globalAlpha = 1;
  ctx.lineCap = prevCap;
  ctx.globalCompositeOperation = prevComp;
}
