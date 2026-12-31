// =========================================================================
// ARENAS/ARENA4/PLASMASURFACEFIREFX.JS - OGNISKA POWIERZCHNIOWE, ROZLEWANIE
// NA BOKI I SCIEKANIE PLONACYCH KROPEL P-03 (ARENA 4)
// Czysty modul-lisc (0 importow, 0 cykli DAG):
// - Wiekszy, zywszy, wielowarstwowy plomien (1.5-1.8x szerszy, 1.4-1.6x wyzszy)
//   czytelny z bliska i z panoramy zoom=0.122 (reuzywa wypieczone sprite'y 64x64).
// - Naturalne rozlewanie sie ognia lekko na boki wzdluz krawedzi kolizji
//   (plynny wzrost spreadWidth + max 1 krok boczny spreadGen=0 -> 1 w granicach
//   rzeczywistej krawedzi wielokata, ZERO wiszenia w pustej przestrzeni).
// - Sciekanie plonacych kropel w dol (+Y) z sufitow (worldNy > 0.25) oraz
//   ze scian bocznych (worldNy > -0.45 && |worldNx| > 0.50) z uwzglednieniem
//   aktualnego obrotu planetoidy; plaska podloga (worldNy <= -0.55) NIE kapie.
// - Krople w locie podpalaja wrogow i po uderzeniu w dolna powierzchnie
//   zapalaja ognisko na podlodze/polce (limit kaskady dripGen <= 2).
// ZERO shadowBlur, ZERO gradientow w draw(), ZERO ctx.filter, ZERO alokacji.
// ZERO EMOJIS.
// =========================================================================

export const MAX_SURFACE_FIRES = 34;
export const MAX_DRIP_DROPS = 32;
export const SURFACE_FIRE_MIN_SPACING = 52;
export const SURFACE_FIRE_MIN_LIFE = 4.6;
export const SURFACE_FIRE_MAX_LIFE = 6.2;
export const SURFACE_FIRE_IGNITE_RADIUS = 56;
export const SURFACE_FIRE_IGNITE_COOLDOWN = 0.35;
export const SURFACE_FIRE_BURN_FRAMES = 120; // ~2.0 s odswiezane przy kontakcie z ogniem

export const SURFACE_FIRE_GROW_TIME = 0.80;
export const SURFACE_FIRE_BASE_WIDTH = 34;
export const SURFACE_FIRE_MAX_WIDTH = 86;
export const SURFACE_FIRE_SPREAD_DELAY_MIN = 0.35;
export const SURFACE_FIRE_SPREAD_DELAY_MAX = 0.55;
export const SURFACE_FIRE_SPREAD_OFFSET_MIN = 54;
export const SURFACE_FIRE_SPREAD_OFFSET_MAX = 66;
export const SURFACE_FIRE_MAX_SPREAD_GEN = 1;

export const DRIP_GRAVITY = 680; // px/s^2 w dol (+Y) w przestrzeni swiata ARENA_4
export const DRIP_MAX_LIFE = 2.2;
export const DRIP_MIN_TRAVEL_DIST = 26; // bezpieczenstwo przed natychmiastowym trafieniem wlasnej sciany/sufitu
export const DRIP_MAX_GEN = 2;
export const DRIP_CEILING_NY_MIN = 0.25;
export const DRIP_WALL_NY_MIN = -0.45;
export const DRIP_WALL_ABS_NX_MIN = 0.50;
export const DRIP_FLOOR_NY_MAX = -0.55;
export const DRIP_CEILING_INTERVAL_MIN = 0.26;
export const DRIP_CEILING_INTERVAL_MAX = 0.46;
export const DRIP_WALL_INTERVAL_MIN = 0.54;
export const DRIP_WALL_INTERVAL_MAX = 0.90;
export const DRIP_HIT_COMBATANT_PAD = 12;

export const surfaceFireFxStats = {
  activeSurfaceFires: 0,
  activeDrips: 0,
  totalDripsSpawned: 0,
  totalDripIgnitions: 0,
  totalSpreads: 0
};

// Prealokowana pula ognisk powierzchniowych zakotwiczonych 1:1 na krawedziach planetoid
export const orbitalPlasmaSurfaceFires = new Array(MAX_SURFACE_FIRES);
for (let i = 0; i < MAX_SURFACE_FIRES; i++) {
  orbitalPlasmaSurfaceFires[i] = {
    active: false,
    planetoidId: null,
    localX: 0,
    localY: 0,
    localNx: 0,
    localNy: -1,
    localTx: 1,
    localTy: 0,
    segLeft: 0,
    segRight: 0,
    worldX: 0,
    worldY: 0,
    worldNx: 0,
    worldNy: -1,
    worldTx: 1,
    worldTy: 0,
    radius: 30,
    baseWidth: SURFACE_FIRE_BASE_WIDTH,
    spreadWidth: SURFACE_FIRE_BASE_WIDTH,
    age: 0,
    life: 0,
    maxLife: 5.4,
    seed: 0,
    isInnerExit: false,
    spreadGen: 0,
    spreadDone: false,
    spreadTimer: 0.42,
    dripGen: 0,
    dripTimer: 0.40,
    owner: null,
    ownerTeam: null,
    igniteCooldown: 0,
    emberTimer: 0.25
  };
}

// Prealokowana pula sciekajacych plonacych kropel (0 alokacji na klatke)
export const orbitalPlasmaFireDrips = new Array(MAX_DRIP_DROPS);
for (let i = 0; i < MAX_DRIP_DROPS; i++) {
  orbitalPlasmaFireDrips[i] = {
    active: false,
    x: 0,
    y: 0,
    prevX: 0,
    prevY: 0,
    vx: 0,
    vy: 0,
    startX: 0,
    startY: 0,
    traveled: 0,
    life: 0,
    maxLife: DRIP_MAX_LIFE,
    size: 5.2,
    gen: 0,
    owner: null,
    ownerTeam: null,
    sparkTimer: 0.08,
    seed: 0
  };
}

let _surfaceFireCursor = 0;
let _dripCursor = 0;
let _fireRng = 0x7c31d4a9;

const _surfaceFireBurnOpts = Object.freeze({ maxDuration: 220, intensity: 0.68, maxIntensity: 1.0 });
const _dripBurnOpts = Object.freeze({ maxDuration: 210, intensity: 0.64, maxIntensity: 1.0 });
const _edgeInfoScratch = { found: false, tx: 1, ty: 0, segLeft: 0, segRight: 0 };
const _dripHitScratch = {
  hit: false,
  t: 1.0001,
  x: 0,
  y: 0,
  nx: 0,
  ny: -1,
  tx: 1,
  ty: 0,
  segLeft: 0,
  segRight: 0,
  ps: null
};

function clamp01(v) {
  return v < 0 ? 0 : (v > 1 ? 1 : v);
}

function nextFireRand() {
  _fireRng = (Math.imul(_fireRng, 1664525) + 1013904223) >>> 0;
  return _fireRng / 4294967296;
}

/**
 * Znajduje najblizsza krawedz wielokata kolizji planetoidy w ukladzie lokalnym,
 * zeby wyznaczyc jej dokladny kierunek styczny (tx, ty) i dostepny zapas krawedzi
 * po lewej/prawej (segLeft, segRight). Dzieki temu rozlewajacy sie ogien NIGDY nie
 * wychodzi w pusta przestrzen poza bryle skaly. ZERO alokacji.
 */
function findNearestLocalEdgeInfo(ps, localX, localY, localNx, localNy, outInfo) {
  outInfo.found = false;
  outInfo.tx = -localNy;
  outInfo.ty = localNx;
  outInfo.segLeft = 0;
  outInfo.segRight = 0;
  if (!ps || !Array.isArray(ps.platforms) || ps.platforms.length === 0) return false;

  const plats = ps.platforms;
  let bestDistSq = 28 * 28;
  let found = false;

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
      const lenSq = ex * ex + ey * ey;
      if (lenSq < 1e-4) continue;
      const len = Math.sqrt(lenSq);
      const u = clamp01(((localX - a.localX) * ex + (localY - a.localY) * ey) / lenSq);
      const px = a.localX + ex * u;
      const py = a.localY + ey * u;
      const dx = localX - px;
      const dy = localY - py;
      const dSq = dx * dx + dy * dy;
      if (dSq > bestDistSq) continue;

      const tx = ex / len;
      const ty = ey / len;
      // Normalna krawedzi powinna byc zblizona kierunkiem do podanej normalnej (tolerancja naroznika)
      const nDot = Math.abs((-ty) * localNx + tx * localNy);
      if (nDot < 0.45 && dSq > 9 * 9) continue;

      bestDistSq = dSq;
      outInfo.tx = tx;
      outInfo.ty = ty;
      outInfo.segLeft = Math.max(0, u * len - 6);
      outInfo.segRight = Math.max(0, (1 - u) * len - 6);
      found = true;
    }
  }
  outInfo.found = found;
  return found;
}

/**
 * Bezalokacyjny test odcinka (x1, y1) -> (x2, y2) przeciwko zamknietym wielokatom
 * kolizji planetoid w przestrzeni swiata. Zwraca najblizsze trafienie z normalna,
 * styczna i zapasem krawedzi (segLeft, segRight).
 */
function raycastDripSegment(x1, y1, x2, y2, planetoids, outHit) {
  outHit.hit = false;
  outHit.t = 1.0001;
  outHit.ps = null;
  if (!Array.isArray(planetoids) || planetoids.length === 0) return false;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const segLen = Math.hypot(dx, dy);
  if (segLen < 1e-4) return false;
  const segMinX = x1 < x2 ? x1 : x2;
  const segMaxX = x1 > x2 ? x1 : x2;
  const segMinY = y1 < y2 ? y1 : y2;
  const segMaxY = y1 > y2 ? y1 : y2;

  for (let p = 0; p < planetoids.length; p++) {
    const ps = planetoids[p];
    if (!ps || !Array.isArray(ps.platforms)) continue;
    const plats = ps.platforms;
    for (let pi = 0; pi < plats.length; pi++) {
      const plat = plats[pi];
      if (!plat || plat.isWall || plat.solid === false || !plat.isClosedPolygon) continue;
      const b = plat._polyBounds;
      if (b && (segMaxX < b.minX - 2 || segMinX > b.maxX + 2 || segMaxY < b.minY - 2 || segMinY > b.maxY + 2)) {
        continue;
      }
      const poly = plat.polygon;
      if (!Array.isArray(poly) || poly.length < 3) continue;
      const n = poly.length;
      for (let i = 0; i < n; i++) {
        const a = poly[i];
        const c = poly[(i + 1) % n];
        const ex = c.x - a.x;
        const ey = c.y - a.y;
        const edgeLen = Math.hypot(ex, ey);
        if (edgeLen < 1e-4) continue;
        const denom = dx * ey - dy * ex;
        if (Math.abs(denom) < 1e-7) continue;
        const qx = a.x - x1;
        const qy = a.y - y1;
        const t = (qx * ey - qy * ex) / denom;
        if (t < 0 || t > 1 || t >= outHit.t) continue;
        const u = (qx * dy - qy * dx) / denom;
        if (u < -0.002 || u > 1.002) continue;

        const tx = ex / edgeLen;
        const ty = ey / edgeLen;
        let nx = -ty;
        let ny = tx;
        // Normalna skierowana przeciwnie do lotu kropli (na zewnatrz powierzchni)
        if (nx * dx + ny * dy > 0) {
          nx = -nx;
          ny = -ny;
        }
        const uClamped = clamp01(u);
        outHit.hit = true;
        outHit.t = t;
        outHit.x = x1 + dx * t;
        outHit.y = y1 + dy * t;
        outHit.nx = nx;
        outHit.ny = ny;
        outHit.tx = tx;
        outHit.ty = ty;
        outHit.segLeft = Math.max(0, uClamped * edgeLen - 6);
        outHit.segRight = Math.max(0, (1 - uClamped) * edgeLen - 6);
        outHit.ps = ps;
      }
    }
  }
  return outHit.hit;
}

function classifyDripSurface(worldNx, worldNy) {
  // 0 = brak kapania (podloga lub lagodny skos), 1 = sciana boczna, 2 = sufit/nawis
  if (worldNy > DRIP_CEILING_NY_MIN) return 2;
  if (worldNy > DRIP_WALL_NY_MIN && Math.abs(worldNx) > DRIP_WALL_ABS_NX_MIN) return 1;
  return 0;
}

function nextDripInterval(surfaceKind) {
  if (surfaceKind === 2) {
    return DRIP_CEILING_INTERVAL_MIN + nextFireRand() * (DRIP_CEILING_INTERVAL_MAX - DRIP_CEILING_INTERVAL_MIN);
  }
  return DRIP_WALL_INTERVAL_MIN + nextFireRand() * (DRIP_WALL_INTERVAL_MAX - DRIP_WALL_INTERVAL_MIN);
}

function emitDripSplashSparks(x, y, nx, ny, count, allocSparkFn) {
  if (typeof allocSparkFn !== 'function') return;
  const tx = -ny;
  const ty = nx;
  for (let i = 0; i < count; i++) {
    const sp = allocSparkFn();
    if (!sp) return;
    const side = (nextFireRand() * 2 - 1);
    const tangSpd = side * (65 + nextFireRand() * 145);
    const normSpd = 55 + nextFireRand() * 125;
    const life = 0.14 + nextFireRand() * 0.16;
    sp.active = true;
    sp.kind = i < 2 ? 0 : 1;
    sp.x = x + nx * 2;
    sp.y = y + ny * 2;
    sp.vx = tx * tangSpd + nx * normSpd;
    sp.vy = ty * tangSpd + ny * normSpd;
    sp.life = life;
    sp.maxLife = life;
    sp.size = sp.kind === 0 ? (1.8 + nextFireRand() * 1.2) : (2.1 + nextFireRand() * 1.1);
    sp.color = (i % 3) === 0 ? '#fef08a' : ((i % 3) === 1 ? '#fbbf24' : '#f97316');
  }
}

/**
 * Tworzy spadajaca krople ognia z sufitu lub sciany bocznej.
 * Szanuje limit kaskady DRIP_MAX_GEN (2) oraz stala pule MAX_DRIP_DROPS (32).
 */
export function spawnPlasmaFireDrip(x, y, worldNx, worldNy, gen = 0, owner = null, ownerTeam = null) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  if (gen > DRIP_MAX_GEN) return false;

  const nLen = Math.hypot(worldNx || 0, worldNy || 0);
  const wnx = nLen > 1e-5 ? (worldNx / nLen) : 0;
  const wny = nLen > 1e-5 ? (worldNy / nLen) : 1;
  const kind = classifyDripSurface(wnx, wny);
  if (kind === 0) return false;

  let freeSlot = null;
  let oldestSlot = null;
  let oldestLife = Infinity;
  for (let i = 0; i < MAX_DRIP_DROPS; i++) {
    const d = orbitalPlasmaFireDrips[i];
    if (!d.active) {
      freeSlot = d;
      break;
    }
    if (d.life < oldestLife) {
      oldestLife = d.life;
      oldestSlot = d;
    }
  }
  const slot = freeSlot || oldestSlot || orbitalPlasmaFireDrips[_dripCursor];
  _dripCursor = (_dripCursor + 1) % MAX_DRIP_DROPS;

  const wasActive = slot.active;
  const pushOff = kind === 2 ? 9 : 11;
  const sx = x + wnx * pushOff;
  const sy = y + wny * pushOff;

  slot.active = true;
  slot.x = sx;
  slot.y = sy;
  slot.prevX = sx;
  slot.prevY = sy;
  slot.startX = sx;
  slot.startY = sy;
  slot.traveled = 0;
  if (kind === 2) {
    // Sufit/nawis: lekkie oderwanie w dol + subtelny rozrzut
    slot.vx = wnx * (8 + nextFireRand() * 20) + (nextFireRand() - 0.5) * 34;
    slot.vy = 38 + nextFireRand() * 52;
  } else {
    // Sciana boczna: wypchniecie od krawedzi, by kropla czysto sie oderwala i spadla w dol
    slot.vx = wnx * (18 + nextFireRand() * 22) + (nextFireRand() - 0.5) * 18;
    slot.vy = 32 + nextFireRand() * 48;
  }
  slot.life = DRIP_MAX_LIFE;
  slot.maxLife = DRIP_MAX_LIFE;
  slot.size = 4.6 + nextFireRand() * 2.2;
  slot.gen = gen;
  slot.owner = owner || null;
  slot.ownerTeam = ownerTeam || null;
  slot.sparkTimer = 0.06 + nextFireRand() * 0.08;
  slot.seed = nextFireRand() * 62.83;

  surfaceFireFxStats.totalDripsSpawned++;
  if (!wasActive) {
    surfaceFireFxStats.activeDrips++;
  }
  return true;
}

/**
 * Zapala wieksze, zywe ognisko powierzchniowe zakotwiczone DOKLADNIE na krawedzi kolizji
 * planetoidy (obraca sie 1:1 z planetoida, plynnie rozrasta sie wzdluz stycznej, rozlewa
 * sie lekko na boki i kapie w dol ze scian/sufitow).
 * Kompatybilne wstecznie z 9 argumentami; opcjonalne parametry meta nie alokuja obiektow.
 */
export function spawnPlasmaSurfaceFire(
  planetoidState,
  worldX,
  worldY,
  worldNx,
  worldNy,
  owner = null,
  ownerTeam = null,
  radius = 30,
  isInnerExit = false,
  spreadGen = 0,
  dripGen = 0,
  worldTx = NaN,
  worldTy = NaN,
  segLeftOverride = -1,
  segRightOverride = -1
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
  let cosP = 1;
  let sinP = 0;

  if (pid) {
    cosP = Number.isFinite(planetoidState.cos) ? planetoidState.cos : Math.cos(planetoidState.angle || 0);
    sinP = Number.isFinite(planetoidState.sin) ? planetoidState.sin : Math.sin(planetoidState.angle || 0);
    const relX = worldX - planetoidState.cx;
    const relY = worldY - planetoidState.cy;
    localX = relX * cosP + relY * sinP;
    localY = -relX * sinP + relY * cosP;
    localNx = wnx * cosP + wny * sinP;
    localNy = -wnx * sinP + wny * cosP;
  }

  // Wyznacz kierunek styczny krawedzi i dostepny zapas kamienia po lewej/prawej
  let localTx = -localNy;
  let localTy = localNx;
  let wtx = -wny;
  let wty = wnx;
  let segLeft = 0;
  let segRight = 0;

  if (Number.isFinite(worldTx) && Number.isFinite(worldTy) && segLeftOverride >= 0 && segRightOverride >= 0) {
    const tLen = Math.hypot(worldTx, worldTy) || 1;
    wtx = worldTx / tLen;
    wty = worldTy / tLen;
    localTx = pid ? (wtx * cosP + wty * sinP) : wtx;
    localTy = pid ? (-wtx * sinP + wty * cosP) : wty;
    segLeft = segLeftOverride;
    segRight = segRightOverride;
  } else if (pid && findNearestLocalEdgeInfo(planetoidState, localX, localY, localNx, localNy, _edgeInfoScratch)) {
    localTx = _edgeInfoScratch.tx;
    localTy = _edgeInfoScratch.ty;
    wtx = localTx * cosP - localTy * sinP;
    wty = localTx * sinP + localTy * cosP;
    segLeft = _edgeInfoScratch.segLeft;
    segRight = _edgeInfoScratch.segRight;
  }

  const clampedR = Math.max(24, Math.min(44, (Number.isFinite(radius) ? radius : 30) * (radius < 28 ? 1.18 : 1.12)));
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
        // Tylko bezposrednie grzanie/odswiezenie wiazka przedluza czas istniejacego ogniska.
        // Rozlewanie boczne (spreadGen > 0) i krople (dripGen > 0) NIE moga zapetlac palenia w nieskonczonosc!
        if (spreadGen === 0 && dripGen === 0) {
          f.life = Math.max(f.life, f.maxLife * 0.94);
          if (isInnerExit) {
            f.isInnerExit = true;
            f.radius = Math.max(f.radius, clampedR);
          }
          if (segLeft > f.segLeft) f.segLeft = segLeft;
          if (segRight > f.segRight) f.segRight = segRight;
          if (owner) {
            f.owner = owner;
            f.ownerTeam = ownerTeam || null;
          }
        }
        return false;
      }
    }
  }

  const slot = freeSlot || oldestSlot || orbitalPlasmaSurfaceFires[_surfaceFireCursor];
  _surfaceFireCursor = (_surfaceFireCursor + 1) % MAX_SURFACE_FIRES;

  const wasActive = slot.active;
  const maxLife = SURFACE_FIRE_MIN_LIFE + nextFireRand() * (SURFACE_FIRE_MAX_LIFE - SURFACE_FIRE_MIN_LIFE);
  const surfKind = classifyDripSurface(wnx, wny);

  slot.active = true;
  slot.planetoidId = pid;
  slot.localX = localX;
  slot.localY = localY;
  slot.localNx = localNx;
  slot.localNy = localNy;
  slot.localTx = localTx;
  slot.localTy = localTy;
  slot.segLeft = segLeft;
  slot.segRight = segRight;
  slot.worldX = worldX;
  slot.worldY = worldY;
  slot.worldNx = wnx;
  slot.worldNy = wny;
  slot.worldTx = wtx;
  slot.worldTy = wty;
  slot.radius = clampedR;
  slot.baseWidth = SURFACE_FIRE_BASE_WIDTH;
  slot.spreadWidth = SURFACE_FIRE_BASE_WIDTH;
  slot.age = 0;
  slot.life = maxLife;
  slot.maxLife = maxLife;
  slot.seed = nextFireRand() * 62.83;
  slot.isInnerExit = !!isInnerExit;
  slot.spreadGen = spreadGen | 0;
  slot.spreadDone = slot.spreadGen >= SURFACE_FIRE_MAX_SPREAD_GEN;
  slot.spreadTimer = SURFACE_FIRE_SPREAD_DELAY_MIN + nextFireRand() * (SURFACE_FIRE_SPREAD_DELAY_MAX - SURFACE_FIRE_SPREAD_DELAY_MIN);
  slot.dripGen = dripGen | 0;
  slot.dripTimer = surfKind > 0 ? (nextDripInterval(surfKind) * 0.55) : 0.45;
  slot.owner = owner || null;
  slot.ownerTeam = ownerTeam || null;
  slot.igniteCooldown = 0;
  slot.emberTimer = 0.16 + nextFireRand() * 0.28;

  if (!wasActive) {
    surfaceFireFxStats.activeSurfaceFires++;
  }
  return true;
}

function findPlanetoidByIdInList(planetoids, pid) {
  if (!pid || !Array.isArray(planetoids)) return null;
  for (let i = 0; i < planetoids.length; i++) {
    const ps = planetoids[i];
    if (ps && ps.id === pid) return ps;
  }
  return null;
}

/**
 * Aktualizuje ogniska powierzchniowe (obrot 1:1, plynny rozrost spreadWidth,
 * 1-krokowe rozlewanie na boki w granicach krawedzi skaly, kapanie z sufitow/scian,
 * podpalanie wrogow) oraz fizyke spadajacych kropel ognia (grawitacja +Y,
 * podpalanie wrogow w locie, uderzenie w dolne powierzchnie i podpalanie ich).
 * ZERO alokacji na klatke.
 */
export function updatePlasmaSurfaceFireFx(safeDt, planetoids = null, combatants = null, igniteFn = null, isHostileFn = null, allocSparkFn = null) {
  const dt = (typeof safeDt === 'number' && safeDt > 0 && safeDt < 0.1) ? safeDt : (1 / 60);
  const hasPlanetoids = Array.isArray(planetoids) && planetoids.length > 0;
  const hasCombatants = Array.isArray(combatants) && combatants.length > 0 && typeof igniteFn === 'function';

  let activeFires = 0;
  let emberBudget = 2;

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
    f.age += dt;

    // Plynne rozlewanie sie szerokosci plomienia (~34 px -> ~78..96 px w 0.8 s)
    const growT = clamp01(f.age / SURFACE_FIRE_GROW_TIME);
    const growEase = 1 - (1 - growT) * (1 - growT);
    const maxW = f.isInnerExit ? (SURFACE_FIRE_MAX_WIDTH + 10) : SURFACE_FIRE_MAX_WIDTH;
    f.spreadWidth = f.baseWidth + (maxW - f.baseWidth) * growEase;

    // Synchronizacja pozycji, normalnej i stycznej z aktualnym obrotem planetoidy
    let hostPs = null;
    if (f.planetoidId && hasPlanetoids) {
      hostPs = findPlanetoidByIdInList(planetoids, f.planetoidId);
      if (hostPs) {
        const cosP = Number.isFinite(hostPs.cos) ? hostPs.cos : Math.cos(hostPs.angle || 0);
        const sinP = Number.isFinite(hostPs.sin) ? hostPs.sin : Math.sin(hostPs.angle || 0);
        f.worldX = hostPs.cx + f.localX * cosP - f.localY * sinP;
        f.worldY = hostPs.cy + f.localX * sinP + f.localY * cosP;
        f.worldNx = f.localNx * cosP - f.localNy * sinP;
        f.worldNy = f.localNx * sinP + f.localNy * cosP;
        f.worldTx = f.localTx * cosP - f.localTy * sinP;
        f.worldTy = f.localTx * sinP + f.localTy * cosP;
      }
    }

    // 1-krokowe rozlewanie lekko na boki wzdluz zweryfikowanej krawedzi kolizji (spreadGen=0 -> 1)
    if (!f.spreadDone && f.spreadGen < SURFACE_FIRE_MAX_SPREAD_GEN && f.life > 1.6) {
      f.spreadTimer -= dt;
      if (f.spreadTimer <= 0) {
        f.spreadDone = true;
        const offL = SURFACE_FIRE_SPREAD_OFFSET_MIN + nextFireRand() * (SURFACE_FIRE_SPREAD_OFFSET_MAX - SURFACE_FIRE_SPREAD_OFFSET_MIN);
        const offR = SURFACE_FIRE_SPREAD_OFFSET_MIN + nextFireRand() * (SURFACE_FIRE_SPREAD_OFFSET_MAX - SURFACE_FIRE_SPREAD_OFFSET_MIN);
        if (f.segLeft >= offL + 6) {
          const sxL = f.worldX - f.worldTx * offL;
          const syL = f.worldY - f.worldTy * offL;
          if (spawnPlasmaSurfaceFire(hostPs, sxL, syL, f.worldNx, f.worldNy, f.owner, f.ownerTeam, f.radius * 0.88, false, f.spreadGen + 1, f.dripGen, f.worldTx, f.worldTy, Math.max(0, f.segLeft - offL), f.segRight + offL)) {
            surfaceFireFxStats.totalSpreads++;
          }
        }
        if (f.segRight >= offR + 6) {
          const sxR = f.worldX + f.worldTx * offR;
          const syR = f.worldY + f.worldTy * offR;
          if (spawnPlasmaSurfaceFire(hostPs, sxR, syR, f.worldNx, f.worldNy, f.owner, f.ownerTeam, f.radius * 0.88, false, f.spreadGen + 1, f.dripGen, f.worldTx, f.worldTy, f.segLeft + offR, Math.max(0, f.segRight - offR))) {
            surfaceFireFxStats.totalSpreads++;
          }
        }
      }
    }

    // Sciekanie plonacych kropel ze scian bocznych i sufitow/nawisow (podloga worldNy <= -0.55 NIE kapie!)
    if (f.dripGen < DRIP_MAX_GEN && f.life > 0.75) {
      const surfKind = classifyDripSurface(f.worldNx, f.worldNy);
      if (surfKind > 0) {
        f.dripTimer -= dt;
        if (f.dripTimer <= 0) {
          f.dripTimer = nextDripInterval(surfKind);
          const maxLat = Math.max(0, f.spreadWidth * 0.34);
          const lat = (nextFireRand() - 0.5) * 2 * maxLat;
          // Ogranicz przesuniecie wzdluz rzeczywistej krawedzi (nie kap z pustki)
          const clampedLat = Math.max(-f.segLeft, Math.min(f.segRight, lat));
          const dx = f.worldX + f.worldTx * clampedLat;
          const dy = f.worldY + f.worldTy * clampedLat;
          spawnPlasmaFireDrip(dx, dy, f.worldNx, f.worldNy, f.dripGen, f.owner, f.ownerTeam);
        }
      }
    }

    // Lekkie iskierki unoszace sie z czubkow plomieni (max 2/klatke lacznie)
    if (emberBudget > 0 && f.life > 0.6 && typeof allocSparkFn === 'function') {
      f.emberTimer -= dt;
      if (f.emberTimer <= 0) {
        f.emberTimer = 0.28 + nextFireRand() * 0.42;
        emberBudget--;
        const sp = allocSparkFn();
        if (sp) {
          const lat = (nextFireRand() - 0.5) * f.spreadWidth * 0.9;
          const outSpd = 60 + nextFireRand() * 90;
          const sideSpd = (nextFireRand() - 0.5) * 48;
          const life = 0.22 + nextFireRand() * 0.22;
          sp.active = true;
          sp.kind = 1;
          sp.x = f.worldX + f.worldTx * lat + f.worldNx * (10 + nextFireRand() * 14);
          sp.y = f.worldY + f.worldTy * lat + f.worldNy * (10 + nextFireRand() * 14);
          sp.vx = f.worldNx * outSpd + f.worldTx * sideSpd;
          sp.vy = f.worldNy * outSpd + f.worldTy * sideSpd;
          sp.life = life;
          sp.maxLife = life;
          sp.size = 1.8 + nextFireRand() * 1.4;
          sp.color = nextFireRand() < 0.52 ? '#fef08a' : '#f97316';
        }
      }
    }

    // Podpalanie wrogich postaci wchodzacych w plonaca krawedz (uwzglednia szerokosc spreadWidth)
    if (f.igniteCooldown > 0) {
      f.igniteCooldown = Math.max(0, f.igniteCooldown - dt);
    } else if (hasCombatants) {
      const hitR = Math.max(f.radius + 26, f.spreadWidth * 0.55 + 22);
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

  // Aktualizacja spadajacych kropel ognia (+Y grawitacja, trafienie wroga, podpalenie dolnej powierzchni)
  let activeDrips = 0;
  for (let i = 0; i < MAX_DRIP_DROPS; i++) {
    const d = orbitalPlasmaFireDrips[i];
    if (!d.active) continue;
    d.life -= dt;
    if (d.life <= 1e-4) {
      d.active = false;
      d.owner = null;
      d.ownerTeam = null;
      continue;
    }

    d.prevX = d.x;
    d.prevY = d.y;
    d.vy += DRIP_GRAVITY * dt;
    if (d.vy > 920) d.vy = 920;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.traveled = Math.hypot(d.x - d.startX, d.y - d.startY);

    // 1. Czy spadajaca kropla trafila wroga w locie?
    if (hasCombatants) {
      let hitEnemy = false;
      for (let c = 0; c < combatants.length; c++) {
        const tgt = combatants[c];
        if (!tgt || tgt.isDead || tgt.active === false) continue;
        if (typeof isHostileFn === 'function' && !isHostileFn(tgt, d.owner, d.ownerTeam)) continue;
        const minX = tgt.x - DRIP_HIT_COMBATANT_PAD;
        const maxX = tgt.x + (tgt.w || 24) + DRIP_HIT_COMBATANT_PAD;
        const minY = tgt.y - DRIP_HIT_COMBATANT_PAD;
        const maxY = tgt.y + (tgt.h || 70) + DRIP_HIT_COMBATANT_PAD;
        if (d.x >= minX && d.x <= maxX && d.y >= minY && d.y <= maxY) {
          igniteFn(tgt, d.owner, SURFACE_FIRE_BURN_FRAMES, _dripBurnOpts);
          emitDripSplashSparks(d.x, d.y, 0, -1, 4, allocSparkFn);
          d.active = false;
          d.owner = null;
          d.ownerTeam = null;
          hitEnemy = true;
          break;
        }
      }
      if (hitEnemy) continue;
    }

    // 2. Kolizja kropli z dolna powierzchnia planetoid (po oderwaniu >= DRIP_MIN_TRAVEL_DIST)
    if (hasPlanetoids && d.traveled >= DRIP_MIN_TRAVEL_DIST) {
      if (raycastDripSegment(d.prevX, d.prevY, d.x, d.y, planetoids, _dripHitScratch)) {
        const hx = _dripHitScratch.x;
        const hy = _dripHitScratch.y;
        const nx = _dripHitScratch.nx;
        const ny = _dripHitScratch.ny;
        const tx = _dripHitScratch.tx;
        const ty = _dripHitScratch.ty;
        const hitPs = _dripHitScratch.ps;

        emitDripSplashSparks(hx, hy, nx, ny, 4, allocSparkFn);
        const nextDripGen = d.gen + 1;
        // Ognisko na podlodze/polce zapala sie z spreadGen=0 (by samo tez rozlalo sie lekko na boki)
        spawnPlasmaSurfaceFire(
          hitPs, hx, hy, nx, ny, d.owner, d.ownerTeam, 28, false,
          0, nextDripGen, tx, ty, _dripHitScratch.segLeft, _dripHitScratch.segRight
        );
        surfaceFireFxStats.totalDripIgnitions++;

        d.active = false;
        d.owner = null;
        d.ownerTeam = null;
        continue;
      }
    }

    // Sporadyczna iskierka ciagnaca sie za spadajaca kropla
    if (typeof allocSparkFn === 'function') {
      d.sparkTimer -= dt;
      if (d.sparkTimer <= 0) {
        d.sparkTimer = 0.08 + nextFireRand() * 0.09;
        const sp = allocSparkFn();
        if (sp) {
          sp.active = true;
          sp.kind = 1;
          sp.x = d.x + (nextFireRand() - 0.5) * 4;
          sp.y = d.y - 2;
          sp.vx = -d.vx * 0.15 + (nextFireRand() - 0.5) * 28;
          sp.vy = -25 - nextFireRand() * 35;
          sp.life = 0.14 + nextFireRand() * 0.12;
          sp.maxLife = sp.life;
          sp.size = 1.6 + nextFireRand() * 1.0;
          sp.color = nextFireRand() < 0.5 ? '#fde047' : '#f97316';
        }
      }
    }

    activeDrips++;
  }

  // Zaktualizuj rzeczywista liczbe aktywnych ognisk (uwzgledniajac ogniska utworzone w tej klatce przez spread/drip)
  let finalActiveFires = 0;
  for (let i = 0; i < MAX_SURFACE_FIRES; i++) {
    if (orbitalPlasmaSurfaceFires[i].active) finalActiveFires++;
  }
  surfaceFireFxStats.activeSurfaceFires = finalActiveFires;
  surfaceFireFxStats.activeDrips = activeDrips;
  // Unused guard for static analyzers
  void activeFires;
}

export function resetPlasmaSurfaceFireFx() {
  for (let i = 0; i < MAX_SURFACE_FIRES; i++) {
    const f = orbitalPlasmaSurfaceFires[i];
    f.active = false;
    f.life = 0;
    f.age = 0;
    f.planetoidId = null;
    f.isInnerExit = false;
    f.spreadDone = false;
    f.spreadGen = 0;
    f.dripGen = 0;
    f.owner = null;
    f.ownerTeam = null;
    f.igniteCooldown = 0;
  }
  for (let i = 0; i < MAX_DRIP_DROPS; i++) {
    const d = orbitalPlasmaFireDrips[i];
    d.active = false;
    d.life = 0;
    d.traveled = 0;
    d.owner = null;
    d.ownerTeam = null;
  }
  surfaceFireFxStats.activeSurfaceFires = 0;
  surfaceFireFxStats.activeDrips = 0;
  surfaceFireFxStats.totalDripsSpawned = 0;
  surfaceFireFxStats.totalDripIgnitions = 0;
  surfaceFireFxStats.totalSpreads = 0;
  _surfaceFireCursor = 0;
  _dripCursor = 0;
  _fireRng = 0x7c31d4a9;
}

function drawFlameTongue(ctx, ox, tw, th, sway, fade, drawCore) {
  ctx.fillStyle = '#ea580c';
  ctx.globalAlpha = 0.56 * fade;
  ctx.beginPath();
  ctx.moveTo(ox - tw, 3);
  ctx.lineTo(ox - tw * 0.52 + sway * 0.38, -th * 0.56);
  ctx.lineTo(ox + sway, -th);
  ctx.lineTo(ox + tw * 0.52 + sway * 0.38, -th * 0.56);
  ctx.lineTo(ox + tw, 3);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f97316';
  ctx.globalAlpha = 0.68 * fade;
  ctx.beginPath();
  ctx.moveTo(ox - tw * 0.70, 2);
  ctx.lineTo(ox - tw * 0.30 + sway * 0.34, -th * 0.48);
  ctx.lineTo(ox + sway * 0.74, -th * 0.80);
  ctx.lineTo(ox + tw * 0.30 + sway * 0.34, -th * 0.48);
  ctx.lineTo(ox + tw * 0.70, 2);
  ctx.closePath();
  ctx.fill();

  if (drawCore) {
    ctx.fillStyle = '#fde047';
    ctx.globalAlpha = 0.78 * fade;
    ctx.beginPath();
    ctx.moveTo(ox - tw * 0.38, 1);
    ctx.lineTo(ox + sway * 0.44, -th * 0.54);
    ctx.lineTo(ox + tw * 0.38, 1);
    ctx.closePath();
    ctx.fill();
  }
}

/**
 * Rysuje wyrazny, bogaty plomien powierzchniowy (1.5-1.8x szerszy dzieki spreadWidth,
 * 1.4-1.6x wyzszy) osadzony dokladnie na krawedzi kolizji i czytelny nawet na panoramie 0.122.
 * Reuzywa wypieczone sprite'y 64x64 (0 shadowBlur, 0 gradientow w draw, 0 alokacji).
 */
export function drawPlasmaSurfaceFires(ctx, tNow, redSprite, warmSprite) {
  const prevComp = ctx.globalCompositeOperation || 'source-over';

  for (let i = 0; i < MAX_SURFACE_FIRES; i++) {
    const f = orbitalPlasmaSurfaceFires[i];
    if (!f.active) continue;
    const frac = clamp01(f.life / Math.max(0.1, f.maxLife));
    const fade = frac < 0.25 ? (frac / 0.25) : 1.0;
    if (fade <= 0.01) continue;

    // Os -Y wskazuje wzdluz normalnej krawedzi na zewnatrz skaly (lub do wnetrza jaskini)
    const ang = Math.atan2(f.worldNy, f.worldNx) + Math.PI * 0.5;
    const r = f.radius * (0.85 + 0.15 * fade);
    const halfSpan = Math.max(r * 0.85, f.spreadWidth * 0.5);
    const hBase = r * (f.isInnerExit ? 1.85 : 1.56);
    const swayA = Math.sin(tNow * 13.5 + f.seed) * 7.2;
    const swayB = Math.cos(tNow * 18.8 + f.seed * 1.7) * 5.8;
    const swayC = Math.sin(tNow * 16.2 + f.seed * 2.3) * 4.8;
    const hScale = 0.88 + 0.20 * Math.sin(tNow * 15.5 + f.seed * 0.6);

    ctx.save();
    ctx.translate(f.worldX, f.worldY);
    ctx.rotate(ang);
    ctx.globalCompositeOperation = 'lighter';

    // 1. Szeroka, miekka poswiata u podstawy rozlewajaca sie wzdluz krawedzi
    if (redSprite && warmSprite && typeof ctx.drawImage === 'function') {
      const rw = halfSpan * 1.72;
      const rh = hBase * 0.92;
      ctx.globalAlpha = 0.30 * fade;
      ctx.drawImage(redSprite, -rw, -rh * 1.15, rw * 2, rh * 2);

      const ww = halfSpan * 1.24;
      const wh = hBase * 0.72;
      ctx.globalAlpha = 0.28 * fade;
      ctx.drawImage(warmSprite, -ww, -wh * 1.22, ww * 2, wh * 2);
    } else {
      ctx.fillStyle = '#dc2626';
      ctx.globalAlpha = 0.26 * fade;
      ctx.beginPath();
      ctx.arc(0, -r * 0.22, halfSpan * 1.05, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Niski gleboko-pomaranczowy pasek rozlewajacego sie ognia u podstawy krawedzi
    ctx.fillStyle = '#dc2626';
    ctx.globalAlpha = 0.42 * fade;
    ctx.beginPath();
    ctx.moveTo(-halfSpan * 1.08, 3);
    ctx.lineTo(-halfSpan * 0.55, -r * 0.34);
    ctx.lineTo(0, -r * 0.42);
    ctx.lineTo(halfSpan * 0.55, -r * 0.34);
    ctx.lineTo(halfSpan * 1.08, 3);
    ctx.closePath();
    ctx.fill();

    // 3. Zywe, wyzsze jezyki plomieni rozlozone na calej szerokosci spreadWidth
    const twSide = r * 0.34;
    const twMid = r * 0.46;
    const twCenter = r * 0.58;
    drawFlameTongue(ctx, -halfSpan * 0.84, twSide, hBase * 0.78 * hScale, swayC, fade, false);
    drawFlameTongue(ctx, -halfSpan * 0.42, twMid, hBase * 1.04 * hScale, swayB, fade, fade > 0.35);
    drawFlameTongue(ctx, 0, twCenter, hBase * 1.38 * hScale, swayA, fade, true);
    drawFlameTongue(ctx, halfSpan * 0.42, twMid, hBase * 1.08 * hScale, -swayB * 0.88, fade, fade > 0.35);
    drawFlameTongue(ctx, halfSpan * 0.84, twSide, hBase * 0.80 * hScale, -swayC * 0.85, fade, false);

    // 4. Drobne gorace iskiereczki tanczace nad czubkami glownych jezykow
    if (fade > 0.35) {
      ctx.fillStyle = '#fef08a';
      ctx.globalAlpha = 0.76 * fade;
      const tipY1 = -hBase * (1.26 + 0.18 * Math.sin(tNow * 21.0 + f.seed));
      const tipY2 = -hBase * (0.98 + 0.20 * Math.cos(tNow * 19.0 + f.seed * 1.4));
      ctx.beginPath();
      ctx.arc(swayA * 0.92, tipY1, 2.3, 0, Math.PI * 2);
      ctx.arc(-halfSpan * 0.36 + swayB * 0.8, tipY2, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  ctx.globalCompositeOperation = prevComp;
}

/**
 * Rysuje spadajace, rozżarzone krople ognia (w przestrzeni swiata, 0 clipCalls):
 * miekka poswiata z _glowSpriteWarm + wydluzona wzdloz predkosci lezka #f97316 -> #fef08a.
 * ZERO shadowBlur, ZERO gradientow w draw(), ZERO alokacji.
 */
export function drawPlasmaFireDrips(ctx, tNow, warmSprite) {
  if (surfaceFireFxStats.activeDrips <= 0) return;
  const prevComp = ctx.globalCompositeOperation || 'source-over';
  ctx.globalCompositeOperation = 'lighter';

  for (let i = 0; i < MAX_DRIP_DROPS; i++) {
    const d = orbitalPlasmaFireDrips[i];
    if (!d.active) continue;
    const frac = clamp01(d.life / Math.max(0.1, d.maxLife));
    const fade = frac < 0.2 ? (frac / 0.2) : 1.0;
    const spd = Math.hypot(d.vx, d.vy);
    const ux = spd > 1e-4 ? (d.vx / spd) : 0;
    const uy = spd > 1e-4 ? (d.vy / spd) : 1;
    const px = -uy;
    const py = ux;
    const pulse = 0.90 + 0.14 * Math.sin(tNow * 24.0 + d.seed);
    const tailLen = Math.min(34, Math.max(12, spd * 0.068));
    const sz = d.size * pulse;

    // 1. Miekka rozmyta poswiata z wypieczonego sprite'a 64x64 (albo lekki fallback)
    if (warmSprite && typeof ctx.drawImage === 'function') {
      const hr = sz * 2.8;
      ctx.globalAlpha = 0.34 * fade;
      ctx.drawImage(warmSprite, d.x - hr, d.y - hr, hr * 2, hr * 2);
    } else {
      ctx.fillStyle = '#ea580c';
      ctx.globalAlpha = 0.36 * fade;
      ctx.beginPath();
      ctx.arc(d.x, d.y, sz * 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Wydluzona ognista lezka/smuga wzdluz wektora predkosci (#f97316 -> #fef08a)
    ctx.fillStyle = '#f97316';
    ctx.globalAlpha = 0.88 * fade;
    ctx.beginPath();
    ctx.moveTo(d.x + ux * sz * 1.1, d.y + uy * sz * 1.1);
    ctx.lineTo(d.x + px * sz * 0.92, d.y + py * sz * 0.92);
    ctx.lineTo(d.x - ux * tailLen, d.y - uy * tailLen);
    ctx.lineTo(d.x - px * sz * 0.92, d.y - py * sz * 0.92);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fef08a';
    ctx.globalAlpha = 0.96 * fade;
    ctx.beginPath();
    ctx.arc(d.x + ux * sz * 0.18, d.y + uy * sz * 0.18, Math.max(1.8, sz * 0.56), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = prevComp;
}
