// =========================================================================
// ARENAS/ARENA4/PLASMABOREFX.JS - SUBTELNE ROZGRZEWANIE SKALY, ISKRY I OGNISKA P-03
// Czysty modul-lisc (0 importow, 0 cykli DAG):
// - ZERO kryjacej "zapalki", ZERO czarnej obwodki (#140d0c), ZERO bialej kulki na czole,
//   ZERO kielicha wlotowego i ZERO ciezkiej eksplozji dymu/kamieni!
// - Warstwa wewnetrzna (drawPlasmaBoreRockGlow, 1x ctx.clip() na planetoide):
//     1. Polprzezroczyste rozgrzewanie samej faktury kamienia (3-4 miekkie warstwy zaru:
//        szeroka poswiata boczna #991b1b -> sredni zar #dc2626/#ea580c -> waska os
//        #f97316/#fbbf24), plynnie zwezajace sie ku czolu boreDepthPx (tekstura skaly
//        caly czas przeswituje!).
//     2. Aktywne przebite kanaly (podczas przechodzenia wiazki na wylot) oraz
//        miekkie stygnace slady (~4.6 s) zakotwiczone w lokalnym ukladzie planetoidy.
// - Warstwa zewnetrzna (drawPlasmaBoreSplashRays, przestrzen swiata bez clip()):
//     1. Lekkie, oszczedne iskry przy przebiciu na druga strone i podczas suniecia
//        promienia po powierzchniach (prealokowana pula MAX_BORE_SPARKS = 64).
//     2. Lekkie ogniska powierzchniowe zakotwiczone w lokalnym ukladzie planetoidy
//        (MAX_SURFACE_FIRES = 24, min odstep 72 px, czas palenia 4.2..5.8 s, obracaja
//        sie 1:1 ze skala i podpalaja postacie wchodzace w plomienie).
// ZERO shadowBlur, ZERO gradientow, ZERO ctx.filter, ZERO alokacji w draw/update.
// ZERO EMOJIS.
// =========================================================================

export const MAX_BORE_SPARKS = 64;
export const MAX_BORE_SCARS = 16;
export const MAX_SURFACE_FIRES = 24;
export const MAX_ACTIVE_PIERCED_CHANNELS = 6;
export const BORE_SCAR_DURATION = 4.6;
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
  activePiercedChannels: 0,
  breakthroughCount: 0
};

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

// Prealokowana pula stygnacych pasm/plam rozgrzanej skaly w lokalnym ukladzie planetoidy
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
    pierced: false,
    life: 0,
    maxLife: BORE_SCAR_DURATION,
    seed: 0
  };
}

// Prealokowana pula aktywnie przebitych kanalow (swieca dopoki wiazka przez nie przechodzi)
export const activePiercedBoreChannels = new Array(MAX_ACTIVE_PIERCED_CHANNELS);
for (let i = 0; i < MAX_ACTIVE_PIERCED_CHANNELS; i++) {
  activePiercedBoreChannels[i] = {
    active: false,
    planetoidId: null,
    localX: 0,
    localY: 0,
    localAng: 0,
    thickness: 200,
    heat: 1.0,
    seed: 0
  };
}

// Prealokowana pula ognisk powierzchniowych zakotwiczonych w lokalnym ukladzie planetoidy (1:1 z obrotem)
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
const BAND_SAMPLES = 10;

// Prealokowane bufory geometrii pasm zaru i raycastu grubosci skaly (0 alokacji na klatke)
const _topX = new Float32Array(BAND_SAMPLES + 1);
const _topY = new Float32Array(BAND_SAMPLES + 1);
const _botX = new Float32Array(BAND_SAMPLES + 1);
const _botY = new Float32Array(BAND_SAMPLES + 1);
const _exitHitsBuf = new Float32Array(64);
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

/**
 * Wyznacza dokladna grubosc litej skaly (dystans do punktu wylotu po przeciwnej stronie)
 * wzdluz lokalnego promienia (localX, localY) + t * (localDirX, localDirY).
 * Odporna na szwy miedzy stykajacymi sie blokami kolizji i cienkie sciany. ZERO alokacji.
 */
export function computeLocalRockExitDistance(ps, localX, localY, localDirX, localDirY, maxDist = 2400) {
  const safeMax = (Number.isFinite(maxDist) && maxDist > 16) ? maxDist : 2400;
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
      const denom = dx * ey - dy * ex;
      if (Math.abs(denom) < 1e-7) continue;
      const qx = a.localX - localX;
      const qy = a.localY - localY;
      const t = (qx * ey - qy * ex) / denom;
      if (t <= 4 || t > safeMax) continue;
      const u = (qx * dy - qy * dx) / denom;
      if (u < -0.001 || u > 1.001) continue;
      if (hitCount < _exitHitsBuf.length) {
        _exitHitsBuf[hitCount++] = t;
      }
    }
  }

  if (hitCount === 0) {
    // Jesli promien musnal rog i juz 8 px dalej jest w pustej przestrzeni, zwroc minimalna grubosc
    if (!isPointInsideAnyRockPlatform(plats, localX + dx * 8, localY + dy * 8)) {
      return 12;
    }
    return safeMax;
  }

  // Insertion sort bez alokacji
  for (let i = 1; i < hitCount; i++) {
    const key = _exitHitsBuf[i];
    let j = i - 1;
    while (j >= 0 && _exitHitsBuf[j] > key) {
      _exitHitsBuf[j + 1] = _exitHitsBuf[j];
      j--;
    }
    _exitHitsBuf[j + 1] = key;
  }

  // Pierwsze przeciecie, za ktorym (t + 6 px) promien opuszcza lita kolizje (wyjscie do jaskini lub kosmosu)
  for (let i = 0; i < hitCount; i++) {
    const t = _exitHitsBuf[i];
    if (t < 6) continue;
    const probeX = localX + dx * (t + 6);
    const probeY = localY + dy * (t + 6);
    if (!isPointInsideAnyRockPlatform(plats, probeX, probeY)) {
      return Math.max(1, Math.min(safeMax, t));
    }
  }

  return safeMax;
}

/**
 * Wyznacza grubosc pojedynczego zamknietego wielokata w przestrzeni swiata (np. dryfujaca asteroida).
 * ZERO alokacji na klatke.
 */
export function computeWorldPolygonExitDistance(poly, hitX, hitY, dirX, dirY, maxDist = 2400) {
  const safeMax = (Number.isFinite(maxDist) && maxDist > 16) ? maxDist : 2400;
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
    const denom = dx * ey - dy * ex;
    if (Math.abs(denom) < 1e-7) continue;
    const qx = a.x - hitX;
    const qy = a.y - hitY;
    const t = (qx * ey - qy * ex) / denom;
    if (t <= 4 || t > safeMax) continue;
    const u = (qx * dy - qy * dx) / denom;
    if (u < -0.001 || u > 1.001) continue;
    if (hitCount < _exitHitsBuf.length) {
      _exitHitsBuf[hitCount++] = t;
    }
  }

  if (hitCount === 0) {
    if (!isPointInsideWorldPolygon(poly, hitX + dx * 8, hitY + dy * 8)) return 12;
    return safeMax;
  }

  for (let i = 1; i < hitCount; i++) {
    const key = _exitHitsBuf[i];
    let j = i - 1;
    while (j >= 0 && _exitHitsBuf[j] > key) {
      _exitHitsBuf[j + 1] = _exitHitsBuf[j];
      j--;
    }
    _exitHitsBuf[j + 1] = key;
  }

  for (let i = 0; i < hitCount; i++) {
    const t = _exitHitsBuf[i];
    if (t < 6) continue;
    if (!isPointInsideWorldPolygon(poly, hitX + dx * (t + 6), hitY + dy * (t + 6))) {
      return Math.max(1, Math.min(safeMax, t));
    }
  }

  return safeMax;
}

export function clearActivePiercedBoreChannels() {
  for (let i = 0; i < MAX_ACTIVE_PIERCED_CHANNELS; i++) {
    activePiercedBoreChannels[i].active = false;
    activePiercedBoreChannels[i].planetoidId = null;
  }
  plasmaBoreFxStats.activePiercedChannels = 0;
}

export function setActivePiercedBoreChannel(index, planetoidId, localX, localY, localDirX, localDirY, thickness, heat = 1.0, seed = 0) {
  if (index < 0 || index >= MAX_ACTIVE_PIERCED_CHANNELS) return;
  const ch = activePiercedBoreChannels[index];
  if (!planetoidId || !Number.isFinite(localX) || !Number.isFinite(localY) || !Number.isFinite(thickness) || thickness < 4) {
    if (ch.active) {
      ch.active = false;
      ch.planetoidId = null;
      plasmaBoreFxStats.activePiercedChannels = Math.max(0, plasmaBoreFxStats.activePiercedChannels - 1);
    }
    return;
  }
  const dLen = Math.hypot(localDirX, localDirY);
  if (dLen <= 1e-5) return;
  const wasActive = ch.active;
  ch.active = true;
  ch.planetoidId = planetoidId;
  ch.localX = localX;
  ch.localY = localY;
  ch.localAng = Math.atan2(localDirY / dLen, localDirX / dLen);
  ch.thickness = thickness;
  ch.heat = clamp01(heat);
  ch.seed = seed;
  if (!wasActive) {
    plasmaBoreFxStats.activePiercedChannels++;
  }
}

export function hasActiveCoolingBoreScars() {
  return plasmaBoreFxStats.activeScars > 0 || plasmaBoreFxStats.activePiercedChannels > 0;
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
  pierced = false
) {
  if (!planetoidId || !Number.isFinite(localX) || !Number.isFinite(localY)) return;
  if (!Number.isFinite(reachedDepth) || reachedDepth <= 6) return;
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
  sc.reachedDepth = Math.min(sc.thickness, Math.max(10, reachedDepth));
  sc.peakHeat = clamp01(Number.isFinite(peakHeat) ? peakHeat : 0.45);
  sc.pierced = !!pierced;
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
 * Lekkie, subtelne iskry odskakujace wzdloz stycznej i normalnej podczas suniecia
 * promienia po powierzchniach (planetoida / krawedz / platforma). ZERO ciezki bryl i dymu.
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
    const tangSpd = (140 + nextBoreRand() * 240) * side;
    const normSpd = 65 + nextBoreRand() * 145;
    const life = 0.14 + nextBoreRand() * 0.16;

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
 * Lekki, krotki rozprysk drobnych jasnych iskier przy przebiciu na druga strone kolizji.
 * ZERO wielkiej kuli ognia, ZERO ciezkich bryl skaly i ZERO ciemnej chmury dymu.
 */
export function triggerPlasmaBoreBreakthrough(exitX, exitY, dirX, dirY) {
  if (!Number.isFinite(exitX) || !Number.isFinite(exitY)) return;
  const dLen = Math.hypot(dirX, dirY);
  const ux = dLen > 1e-5 ? (dirX / dLen) : -1;
  const uy = dLen > 1e-5 ? (dirY / dLen) : 0;
  const outAng = Math.atan2(uy, ux);
  const px = -uy;
  const py = ux;

  plasmaBoreFxStats.breakthroughCount++;

  const coneHalf = 42 * DEG;
  const burstCount = 12;
  for (let i = 0; i < burstCount; i++) {
    const sp = allocBoreSpark();
    const spread = (nextBoreRand() * 2 - 1) * coneHalf;
    const ang = outAng + spread;
    const lat = (nextBoreRand() * 2 - 1) * 12;
    const spd = 210 + nextBoreRand() * 270;
    const life = 0.16 + nextBoreRand() * 0.20;

    sp.active = true;
    sp.kind = i < 9 ? 0 : 1;
    sp.x = exitX + ux * (2 + nextBoreRand() * 8) + px * lat;
    sp.y = exitY + uy * (2 + nextBoreRand() * 8) + py * lat;
    sp.vx = Math.cos(ang) * spd;
    sp.vy = Math.sin(ang) * spd;
    sp.life = life;
    sp.maxLife = life;
    sp.size = sp.kind === 0 ? (2.0 + nextBoreRand() * 1.5) : (2.6 + nextBoreRand() * 1.4);
    sp.color = (i % 3) === 0 ? '#fff7ed' : ((i % 3) === 1 ? '#fbbf24' : '#f97316');
  }
}

/**
 * Zapala male, zywe ognisko powierzchniowe zakotwiczone w lokalnym ukladzie planetoidy
 * (lub przestrzeni swiata dla obiektow bez planetoidId).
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
  radius = 26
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

  // Sprawdz minimalny odstep (72 px) od istniejacych ognisk na tej samej powierzchni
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
        f.life = Math.max(f.life, f.maxLife * 0.92);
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
  slot.radius = Math.max(18, Math.min(36, Number.isFinite(radius) ? radius : 26));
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
    if (sp.life <= 0) {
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
    if (sc.life <= 0) {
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
    if (f.life <= 0) {
      f.active = false;
      f.life = 0;
      f.planetoidId = null;
      f.owner = null;
      f.ownerTeam = null;
      continue;
    }
    activeFires++;

    // Synchronizacja pozycji i normalnej z obracajaca sie planetoida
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

    // Rzadka, subtelna iskierka unoszaca sie z ognia (max 1/klatke lacznie dla calej puli)
    if (emberBudget > 0 && f.life > 0.6) {
      f.emberTimer -= dt;
      if (f.emberTimer <= 0) {
        f.emberTimer = 0.42 + nextBoreRand() * 0.55;
        emberBudget--;
        const sp = allocBoreSpark();
        const tx = -f.worldNy;
        const ty = f.worldNx;
        const lat = (nextBoreRand() - 0.5) * f.radius * 1.1;
        const outSpd = 45 + nextBoreRand() * 75;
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

    // Podpalanie postaci wchodzacych w plonacy fragment powierzchni (z lekkim cooldownem)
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
    f.owner = null;
    f.ownerTeam = null;
    f.igniteCooldown = 0;
  }
  clearActivePiercedBoreChannels();
  plasmaBoreFxStats.activeScars = 0;
  plasmaBoreFxStats.activeSurfaceFires = 0;
  _boreSparkCursor = 0;
  _boreScarCursor = 0;
  _surfaceFireCursor = 0;
  _boreRng = 0x51a7b0e3;
}

/**
 * Rysuje miekkie, polprzezroczyste pasmo rozgrzania kamienia wzdluz 0..depth,
 * ktore plynnie zweza sie i wygasa ku koncowi (ZERO twardej kulki/kapsla na czole!).
 * ZERO alokacji na klatke.
 */
function fillSoftThermalBand(
  ctx,
  depth,
  halfWEntry,
  halfWTip,
  taperStartFrac,
  wobbleAmp,
  phase,
  seed,
  color,
  alpha
) {
  if (depth <= 2 || halfWEntry <= 0.6 || alpha <= 0.008) return;
  const startX = -4;
  const spanX = Math.max(4, depth - startX);
  const tStart = clamp01(taperStartFrac);
  const tDenom = Math.max(0.05, 1 - tStart);

  for (let s = 0; s <= BAND_SAMPLES; s++) {
    const u = s / BAND_SAMPLES;
    const x = startX + u * spanX;
    let widthProfile = 1.0;
    if (u > tStart) {
      const k = (u - tStart) / tDenom; // 0 -> 1 na koncu pasma
      const smooth = 1 - k * k * (3 - 2 * k);
      widthProfile = Math.max(0, smooth);
    }
    const baseHalfW = halfWTip + (halfWEntry - halfWTip) * widthProfile;
    const endFade = (s === BAND_SAMPLES) ? 0.0 : (s === 0 ? 0.45 : widthProfile);
    const wTop = Math.sin(u * 6.4 + seed + phase) * wobbleAmp * endFade;
    const wBot = Math.cos(u * 5.9 - seed * 1.4 - phase * 0.7) * wobbleAmp * endFade;

    const hTop = Math.max(0.4, baseHalfW + wTop);
    const hBot = Math.max(0.4, baseHalfW + wBot);
    _topX[s] = x;
    _topY[s] = -hTop;
    _botX[s] = x;
    _botY[s] = hBot;
  }

  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(_topX[0], _topY[0]);
  for (let s = 1; s <= BAND_SAMPLES; s++) {
    ctx.lineTo(_topX[s], _topY[s]);
  }
  // Miekki, lekko zaokraglony czubek bez zadnej kulki
  ctx.lineTo(depth + 2, 0);
  for (let s = BAND_SAMPLES; s >= 0; s--) {
    ctx.lineTo(_botX[s], _botY[s]);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * Rysuje subtelne, polprzezroczyste rozgrzewanie samej skaly w linii promienia i miekko na boki.
 * Tekstura planetoidy caly czas przeswituje przez zar!
 * ZERO #140d0c, ZERO bialej kulki, ZERO kryjacego paska.
 */
function drawSubtleRockThermalGlowLocal(ctx, localX, localY, localAng, depth, heat, pierced, tNow, seed, coolAge = 0) {
  if (depth <= 3 || heat <= 0.02) return;
  const h = clamp01(heat);
  const pulse = 0.94 + 0.06 * Math.sin(tNow * 10.0 + seed);
  const phase = coolAge > 0 ? 0 : (tNow * 1.4);
  // Podczas przebicia na wylot pasmo nie zweza sie przed koncem (przechodzi cala grubosc)
  const taperWide = pierced ? 0.90 : 0.48;
  const taperMid = pierced ? 0.88 : 0.42;
  const taperCore = pierced ? 0.85 : 0.35;
  const tipScale = pierced ? 0.72 : 0.0;

  ctx.save();
  ctx.translate(localX, localY);
  ctx.rotate(localAng);

  // 1. Szeroka, polprzezroczysta poswiata boczna (cieplo rozlewa sie miekko na boki kamienia)
  const wideAlpha = (0.14 + 0.12 * h) * (1 - coolAge) * pulse;
  if (wideAlpha > 0.01) {
    ctx.globalCompositeOperation = 'source-over';
    const wideW = 54 + 24 * h;
    fillSoftThermalBand(ctx, depth, wideW, wideW * tipScale, taperWide, 2.4, phase * 0.4, seed + 0.3, '#991b1b', wideAlpha);
  }

  // 2. Sredni pas zaru termicznego (#dc2626 source-over + umiarkowany #ea580c lighter podswietlajacy fakture)
  if (coolAge < 0.82) {
    const midCool = 1 - coolAge / 0.82;
    const midRedAlpha = (0.16 + 0.14 * h) * midCool * pulse;
    if (midRedAlpha > 0.01) {
      ctx.globalCompositeOperation = 'source-over';
      const redW = 34 + 14 * h;
      fillSoftThermalBand(ctx, depth * (pierced ? 1.0 : 0.96), redW, redW * tipScale, taperMid, 1.9, phase * 0.7, seed + 1.1, '#dc2626', midRedAlpha);
    }

    const midOrgAlpha = (0.16 + 0.12 * h) * midCool * pulse;
    if (midOrgAlpha > 0.01) {
      ctx.globalCompositeOperation = 'lighter';
      const orgW = 24 + 10 * h;
      fillSoftThermalBand(ctx, depth * (pierced ? 1.0 : 0.92), orgW, orgW * tipScale, taperMid, 1.5, phase * 1.0, seed + 2.0, '#ea580c', midOrgAlpha);
    }
  }

  // 3. Waska goraca linia w samej osi promienia (#f97316 -> #fbbf24, umiarkowana alfa, ZERO kryjacej bieli)
  if (coolAge < 0.52) {
    const coreCool = 1 - coolAge / 0.52;
    ctx.globalCompositeOperation = 'lighter';
    const coreOrgAlpha = (0.20 + 0.18 * h) * coreCool * pulse;
    if (coreOrgAlpha > 0.01) {
      const wOrg = 13 + 7 * h;
      fillSoftThermalBand(ctx, depth * (pierced ? 1.0 : 0.88), wOrg, wOrg * tipScale, taperCore, 1.1, phase * 1.3, seed + 3.1, '#f97316', coreOrgAlpha);
    }

    if (coolAge < 0.34 && h > 0.18) {
      const goldCool = 1 - coolAge / 0.34;
      const goldAlpha = (0.18 + 0.20 * h) * goldCool * pulse;
      const wGold = 6.5 + 3.5 * h;
      fillSoftThermalBand(ctx, depth * (pierced ? 0.98 : 0.78), wGold, wGold * tipScale * 0.6, taperCore, 0.7, phase * 1.6, seed + 4.2, '#fbbf24', goldAlpha);
    }
  }

  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();
}

/**
 * Warstwa 1 (wewnatrz 1x ctx.clip() dla planetoidy w jej lokalnym ukladzie):
 * - stygnace slady rozgrzania skaly (~4.6 s),
 * - aktywne przebite kanaly (gdy wiazka przechodzi na wylot przez ta planetoide),
 * - biezacy rozgrzewany odcinek 0..boreDepthPx w blokujacej scianie.
 * Guard clip(): 0 wywolan clip(), jesli brak aktywnego grzania/przebitych kanalow/stygniecia.
 * ZERO shadowBlur, ZERO gradientow, ZERO ctx.filter, ZERO alokacji.
 */
export function drawPlasmaBoreRockGlow(ctx, ps, beams, nowTime) {
  if (!ctx || !ps || !ps.id) return;

  let activeBeam = null;
  if (Array.isArray(beams)) {
    for (let i = 0; i < beams.length; i++) {
      const bm = beams[i];
      if (bm && bm.active && bm.boreActive && !bm.borePierced && bm.borePlanetoidId === ps.id && bm.boreDepth > 4) {
        activeBeam = bm;
        break;
      }
    }
  }

  let hasPiercedForPs = false;
  if (plasmaBoreFxStats.activePiercedChannels > 0) {
    for (let i = 0; i < MAX_ACTIVE_PIERCED_CHANNELS; i++) {
      const ch = activePiercedBoreChannels[i];
      if (ch.active && ch.planetoidId === ps.id) {
        hasPiercedForPs = true;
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

  if (!activeBeam && !hasPiercedForPs && !hasScarForPs) return;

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

  // 1. Stygnace slady rozgrzania w lokalnym ukladzie planetoidy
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
        sc.pierced,
        tNow,
        sc.seed,
        age
      );
    }
  }

  // 2. Przebite kanaly na wylot, przez ktore wiazka aktualnie przechodzi
  if (hasPiercedForPs) {
    for (let i = 0; i < MAX_ACTIVE_PIERCED_CHANNELS; i++) {
      const ch = activePiercedBoreChannels[i];
      if (!ch.active || ch.planetoidId !== ps.id) continue;
      drawSubtleRockThermalGlowLocal(
        ctx,
        ch.localX,
        ch.localY,
        ch.localAng,
        ch.thickness,
        ch.heat,
        true,
        tNow,
        ch.seed,
        0
      );
    }
  }

  // 3. Aktualnie przepalany odcinek 0..boreDepthPx w blokujacej scianie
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
        const depth = Math.min(thickness, Math.max(6, activeBeam.boreDepth || (thickness * prog)));
        // Cieplo narasta miekko od momentu trafienia (czytelne juz po ~0.2 s, pelne przy przebiciu)
        const heat = clamp01(0.28 + 0.72 * Math.max(prog, Math.min(1, depth / 180)));

        drawSubtleRockThermalGlowLocal(ctx, localX, localY, localAng, depth, heat, false, tNow, 1.37, 0);
      }
    }
  }

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = prevComp;
  ctx.restore();
}

/**
 * Rysuje zywe, lekkie ogniska powierzchniowe zakotwiczone na planetoidach/przeszkodach:
 * delikatny zar u podstawy + 2-3 migoczace jezyki plomieni (czyste wielokaty, 0 shadowBlur, 0 gradientow).
 */
function drawPlasmaSurfaceFires(ctx, tNow) {
  const prevComp = ctx.globalCompositeOperation || 'source-over';

  for (let i = 0; i < MAX_SURFACE_FIRES; i++) {
    const f = orbitalPlasmaSurfaceFires[i];
    if (!f.active) continue;
    const frac = clamp01(f.life / Math.max(0.1, f.maxLife));
    const fade = frac < 0.25 ? (frac / 0.25) : 1.0;
    if (fade <= 0.01) continue;

    // Os -Y w ukladzie ogniska wskazuje wzdluz normalnej powierzchni na zewnatrz skaly
    const ang = Math.atan2(f.worldNy, f.worldNx) + Math.PI * 0.5;
    const r = f.radius * (0.78 + 0.22 * fade);
    const swayA = Math.sin(tNow * 14.0 + f.seed) * 4.5;
    const swayB = Math.cos(tNow * 19.5 + f.seed * 1.7) * 3.8;
    const hScale = 0.85 + 0.20 * Math.sin(tNow * 16.0 + f.seed * 0.6);

    ctx.save();
    ctx.translate(f.worldX, f.worldY);
    ctx.rotate(ang);

    // 1. Delikatny zar u podstawy na skale
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#b91c1c';
    ctx.globalAlpha = 0.28 * fade;
    ctx.beginPath();
    ctx.moveTo(-r * 0.95, 2);
    ctx.lineTo(0, -r * 0.24);
    ctx.lineTo(r * 0.95, 2);
    ctx.lineTo(0, r * 0.22);
    ctx.closePath();
    ctx.fill();

    // 2. 3 lekkie, migoczace jezyki plomieni (outer #ea580c -> mid #f97316 -> core #fde047)
    ctx.globalCompositeOperation = 'lighter';
    for (let t = 0; t < 3; t++) {
      const ox = (t === 0 ? -r * 0.34 : (t === 1 ? 0 : r * 0.34));
      const tw = r * (t === 1 ? 0.42 : 0.30);
      const th = r * (t === 1 ? 1.35 : (t === 0 ? 0.95 : 1.05)) * hScale;
      const sway = (t === 1 ? swayA : (t === 0 ? swayB : -swayB * 0.85));

      ctx.fillStyle = '#ea580c';
      ctx.globalAlpha = 0.48 * fade;
      ctx.beginPath();
      ctx.moveTo(ox - tw, 2);
      ctx.lineTo(ox - tw * 0.45 + sway * 0.4, -th * 0.55);
      ctx.lineTo(ox + sway, -th);
      ctx.lineTo(ox + tw * 0.45 + sway * 0.4, -th * 0.55);
      ctx.lineTo(ox + tw, 2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#f97316';
      ctx.globalAlpha = 0.56 * fade;
      ctx.beginPath();
      ctx.moveTo(ox - tw * 0.68, 1);
      ctx.lineTo(ox - tw * 0.28 + sway * 0.35, -th * 0.45);
      ctx.lineTo(ox + sway * 0.72, -th * 0.76);
      ctx.lineTo(ox + tw * 0.28 + sway * 0.35, -th * 0.45);
      ctx.lineTo(ox + tw * 0.68, 1);
      ctx.closePath();
      ctx.fill();

      if (t === 1 || fade > 0.45) {
        ctx.fillStyle = '#fde047';
        ctx.globalAlpha = 0.62 * fade;
        ctx.beginPath();
        ctx.moveTo(ox - tw * 0.36, 0);
        ctx.lineTo(ox + sway * 0.42, -th * 0.48);
        ctx.lineTo(ox + tw * 0.36, 0);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.restore();
  }

  ctx.globalCompositeOperation = prevComp;
}

/**
 * Warstwa 2 (przestrzen swiata, bez clip(), rysowana na wierzchu planetoid):
 * - lekkie, naturalne ogniska powierzchniowe (obracajace sie 1:1 z planetoidami),
 * - oszczedna pula lekkich iskier z przebicia i suniecia po powierzchni.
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
