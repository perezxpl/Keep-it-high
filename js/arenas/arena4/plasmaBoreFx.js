// =========================================================================
// ARENAS/ARENA4/PLASMABOREFX.JS - VFX PRZEWIERTU TERMICZNEGO P-03 ("WRZACY RDZEN")
// Czysty modul-lisc (0 importow, 0 cykli DAG):
// - ZERO rozgalezien / zylek / korzeni!
// - Warstwa wewnetrzna (drawPlasmaBoreRockGlow, 1x ctx.clip() na planetoide):
//     1. Gruby, tepy, wrzacy kanal w osi wiazki (4 koncentryczne warstwy:
//        zweglona otoczka #140d0c -> magmowy brzeg #991b1b/#ea580c ->
//        wrzacy srodek #f97316/#facc15 -> bialo-zolty rdzen #fef08a/#ffffff
//        + skupione czolo wiercenia + 3 bable/fale zaru w glab kanalu).
//     2. Wewnetrzna poswiata "goracego punktu" na wylocie (boreProgress >= 0.72).
//     3. Stygnace blizny (4.6 s) zakotwiczone w lokalnym ukladzie planetoidy.
// - Warstwa zewnetrzna (drawPlasmaBoreSplashRays, przestrzen swiata bez clip()):
//     1. Kielich wlotowy (wywinieta, rozzarzona warga krateru na licu skaly).
//     2. Stozek odrzutu zuzlu (blowback, -dir +/-38 deg): iskry, krople magmy,
//        ciemne odlamki skaly i dym z prealokowanej puli MAX_BORE_SPARKS = 64.
//     3. Zewnetrzny "goracy punkt" na wylocie (0.72 -> 1.00) i blysk przebicia (100%).
// ZERO shadowBlur, ZERO gradientow, ZERO ctx.filter, ZERO alokacji w draw/update.
// ZERO EMOJIS.
// =========================================================================

export const MAX_BORE_SPARKS = 64;
export const MAX_BORE_SCARS = 12;
export const MAX_BORE_BURSTS = 4;
export const BORE_HOTSPOT_START = 0.72;
export const BORE_SCAR_DURATION = 4.6;

export const plasmaBoreFxStats = {
  clipCalls: 0,
  activeScars: 0,
  breakthroughCount: 0
};

// Prealokowana pula czastek odrzutu (blowback), dymu/iskier wylotu oraz eksplozji przebicia
// kind: 0 = iskra/smuga zaru, 1 = kropla stopionej magmy, 2 = ciemny odlamek skaly, 3 = dym termiczny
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
    maxLife: 0.30,
    size: 4.0,
    rot: 0,
    vrot: 0,
    color: '#fff7ed'
  };
}

// Prealokowana pula stygnacych blizn zakotwiczonych w lokalnym ukladzie planetoidy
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
    peakProgress: 0.5,
    pierced: false,
    life: 0,
    maxLife: BORE_SCAR_DURATION,
    seed: 0
  };
}

// Prealokowana pula jednorazowych blyskow kierunkowych wybuchu przebicia (100%)
export const orbitalPlasmaBoreBursts = new Array(MAX_BORE_BURSTS);
for (let i = 0; i < MAX_BORE_BURSTS; i++) {
  orbitalPlasmaBoreBursts[i] = {
    active: false,
    x: 0,
    y: 0,
    ux: -1,
    uy: 0,
    life: 0,
    maxLife: 0.34,
    radius: 118
  };
}

let _boreSparkCursor = 0;
let _boreScarCursor = 0;
let _boreBurstCursor = 0;
let _boreRng = 0x51a7b0e3;
let _scarSeedSeq = 1;

const DEG = Math.PI / 180;
const TUNNEL_SAMPLES = 10;
const CAP_STEPS = 7;

// Prealokowane bufory wierzcholkow profilu kanalu i raycastu grubosci skaly (0 alokacji na klatke)
const _topX = new Float32Array(TUNNEL_SAMPLES + 1);
const _topY = new Float32Array(TUNNEL_SAMPLES + 1);
const _botX = new Float32Array(TUNNEL_SAMPLES + 1);
const _botY = new Float32Array(TUNNEL_SAMPLES + 1);
const _capCos = new Float32Array(CAP_STEPS);
const _capSin = new Float32Array(CAP_STEPS);
for (let i = 0; i < CAP_STEPS; i++) {
  const ang = -Math.PI * 0.5 + (Math.PI * i) / (CAP_STEPS - 1);
  _capCos[i] = Math.cos(ang);
  _capSin[i] = Math.sin(ang);
}
const _exitHitsBuf = new Float32Array(32);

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
 * Odporna na szwy miedzy stykajacymi sie blokami kolizji. ZERO alokacji na klatke.
 */
export function computeLocalRockExitDistance(ps, localX, localY, localDirX, localDirY, maxDist = 420) {
  const safeMax = (Number.isFinite(maxDist) && maxDist > 48) ? maxDist : 420;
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
      if (t <= 14 || t > safeMax) continue;
      const u = (qx * dy - qy * dx) / denom;
      if (u < -0.001 || u > 1.001) continue;
      if (hitCount < _exitHitsBuf.length) {
        _exitHitsBuf[hitCount++] = t;
      }
    }
  }

  if (hitCount === 0) return safeMax;

  // Proste insertion sort bez alokacji
  for (let i = 1; i < hitCount; i++) {
    const key = _exitHitsBuf[i];
    let j = i - 1;
    while (j >= 0 && _exitHitsBuf[j] > key) {
      _exitHitsBuf[j + 1] = _exitHitsBuf[j];
      j--;
    }
    _exitHitsBuf[j + 1] = key;
  }

  // Pierwsze przeciecie, za ktorym (t + 7 px) promien opuszcza lita skale (wyjscie do jaskini lub kosmosu)
  for (let i = 0; i < hitCount; i++) {
    const t = _exitHitsBuf[i];
    if (t < 32) continue;
    const probeX = localX + dx * (t + 7);
    const probeY = localY + dy * (t + 7);
    if (!isPointInsideAnyRockPlatform(plats, probeX, probeY)) {
      return Math.max(48, Math.min(safeMax, t));
    }
  }

  return safeMax;
}

export function hasActiveCoolingBoreScars() {
  return plasmaBoreFxStats.activeScars > 0;
}

/**
 * Zapisuje stygnaca blizne przewiertu w lokalnym ukladzie planetoidy (obraca sie z nia 1:1).
 */
export function spawnCoolingBoreScar(
  planetoidId,
  localX,
  localY,
  localDirX,
  localDirY,
  thickness,
  reachedDepth,
  peakProgress,
  pierced = false
) {
  if (!planetoidId || !Number.isFinite(localX) || !Number.isFinite(localY)) return;
  if (!Number.isFinite(reachedDepth) || reachedDepth <= 10) return;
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
  sc.thickness = (Number.isFinite(thickness) && thickness > 24) ? thickness : Math.max(48, reachedDepth);
  sc.reachedDepth = Math.min(sc.thickness, Math.max(12, reachedDepth));
  sc.peakProgress = clamp01(Number.isFinite(peakProgress) ? peakProgress : 0.35);
  sc.pierced = !!pierced;
  sc.maxLife = BORE_SCAR_DURATION;
  sc.life = BORE_SCAR_DURATION;
  sc.seed = (_scarSeedSeq++ * 1.73) % 100;

  if (!wasActive) {
    plasmaBoreFxStats.activeScars++;
  }
}

function allocBoreParticle() {
  const sp = orbitalPlasmaBoreSparks[_boreSparkCursor];
  _boreSparkCursor = (_boreSparkCursor + 1) % MAX_BORE_SPARKS;
  return sp;
}

/**
 * Stozek odrzutu zuzlu (blowback) z punktu wlotu NA ZEWNATRZ skaly (-dir +/-38 deg).
 * Miesza szybkie iskry/smugi, krople stopionej magmy, ciemne odlamki skaly i dym termiczny.
 */
export function spawnPlasmaBoreSparks(hitX, hitY, dirX, dirY, depth, halfAngle, progress, count = 2) {
  void halfAngle;
  if (!Number.isFinite(hitX) || !Number.isFinite(hitY) || !Number.isFinite(depth) || depth < 10) return;
  const dLen = Math.hypot(dirX, dirY);
  const ux = dLen > 1e-5 ? (dirX / dLen) : -1;
  const uy = dLen > 1e-5 ? (dirY / dLen) : 0;
  // Przeciwny kierunek do wiazki (na zewnatrz z kielicha wlotowego)
  const backAng = Math.atan2(-uy, -ux);
  const px = -uy;
  const py = ux;
  const prog = clamp01(Number.isFinite(progress) ? progress : 0);

  for (let n = 0; n < count; n++) {
    const sp = allocBoreParticle();
    const roll = nextBoreRand();
    const coneHalf = 38 * DEG;
    const spread = (nextBoreRand() * 2 - 1) * coneHalf;
    const ang = backAng + spread;
    const latOff = (nextBoreRand() * 2 - 1) * (16 + 18 * prog);

    sp.active = true;
    sp.x = hitX - ux * (4 + nextBoreRand() * 10) + px * latOff;
    sp.y = hitY - uy * (4 + nextBoreRand() * 10) + py * latOff;
    sp.rot = nextBoreRand() * Math.PI * 2;
    sp.vrot = (nextBoreRand() - 0.5) * 11;

    if (roll < 0.46) {
      // Szybkie, jasne iskry / smugi zaru
      const speed = 260 + nextBoreRand() * 290 + prog * 150;
      const life = 0.16 + nextBoreRand() * 0.18;
      sp.kind = 0;
      sp.vx = Math.cos(ang) * speed;
      sp.vy = Math.sin(ang) * speed;
      sp.life = life;
      sp.maxLife = life;
      sp.size = 3.0 + nextBoreRand() * 2.4 + prog * 1.4;
      sp.color = nextBoreRand() < 0.48 ? '#fff7ed' : '#fbbf24';
    } else if (roll < 0.72) {
      // Ciezsze krople stopionej magmy
      const speed = 135 + nextBoreRand() * 180 + prog * 85;
      const life = 0.28 + nextBoreRand() * 0.24;
      sp.kind = 1;
      sp.vx = Math.cos(ang) * speed;
      sp.vy = Math.sin(ang) * speed;
      sp.life = life;
      sp.maxLife = life;
      sp.size = 5.2 + nextBoreRand() * 4.4 + prog * 2.2;
      sp.color = nextBoreRand() < 0.55 ? '#f97316' : '#dc2626';
    } else if (roll < 0.88) {
      // Ciemne odlamki rozkruszanej skaly
      const speed = 120 + nextBoreRand() * 175 + prog * 65;
      const life = 0.30 + nextBoreRand() * 0.28;
      sp.kind = 2;
      sp.vx = Math.cos(ang) * speed;
      sp.vy = Math.sin(ang) * speed;
      sp.life = life;
      sp.maxLife = life;
      sp.size = 5.5 + nextBoreRand() * 5.0;
      sp.color = nextBoreRand() < 0.5 ? '#292524' : '#44403c';
    } else {
      // Lekkie kleby ciemnego dymu termicznego
      const speed = 65 + nextBoreRand() * 95 + prog * 40;
      const life = 0.42 + nextBoreRand() * 0.34;
      sp.kind = 3;
      sp.vx = Math.cos(ang) * speed;
      sp.vy = Math.sin(ang) * speed;
      sp.life = life;
      sp.maxLife = life;
      sp.size = 13 + nextBoreRand() * 12 + prog * 8;
      sp.color = nextBoreRand() < 0.5 ? '#1c1917' : '#292524';
    }
  }
}

/**
 * Emisja subtelnego dymku (t=0..0.45) oraz pojedynczych iskier (t>=0.45)
 * na "goracym punkcie" wylotowym po przeciwnej stronie skaly (boreProgress >= 0.72).
 */
export function spawnPlasmaBoreHotspotFx(exitX, exitY, dirX, dirY, hotspotT) {
  if (!Number.isFinite(exitX) || !Number.isFinite(exitY)) return;
  const t = clamp01(Number.isFinite(hotspotT) ? hotspotT : 0);
  const dLen = Math.hypot(dirX, dirY);
  const ux = dLen > 1e-5 ? (dirX / dLen) : -1;
  const uy = dLen > 1e-5 ? (dirY / dLen) : 0;
  const outAng = Math.atan2(uy, ux);
  const px = -uy;
  const py = ux;

  // Subtelny ciemny dymek uchodzacy ze sciany wylotowej
  if (nextBoreRand() < (t < 0.45 ? 0.42 : 0.32)) {
    const sm = allocBoreParticle();
    const ang = outAng + (nextBoreRand() * 2 - 1) * (32 * DEG);
    const spd = 45 + nextBoreRand() * 75 + t * 40;
    const life = 0.38 + nextBoreRand() * 0.30;
    sm.active = true;
    sm.kind = 3;
    sm.x = exitX + ux * 6 + px * ((nextBoreRand() * 2 - 1) * 14);
    sm.y = exitY + uy * 6 + py * ((nextBoreRand() * 2 - 1) * 14);
    sm.vx = Math.cos(ang) * spd;
    sm.vy = Math.sin(ang) * spd;
    sm.life = life;
    sm.maxLife = life;
    sm.size = 11 + nextBoreRand() * 10 + t * 6;
    sm.rot = 0;
    sm.vrot = 0;
    sm.color = '#1c1917';
  }

  // Od t >= 0.45 pierwsze pojedyncze iskry wyrywajace sie na zewnatrz
  if (t >= 0.45 && nextBoreRand() < (0.35 + (t - 0.45) * 1.1)) {
    const sp = allocBoreParticle();
    const ang = outAng + (nextBoreRand() * 2 - 1) * (36 * DEG);
    const spd = 190 + nextBoreRand() * 240 + t * 140;
    const life = 0.16 + nextBoreRand() * 0.16;
    sp.active = true;
    sp.kind = nextBoreRand() < 0.72 ? 0 : 1;
    sp.x = exitX + ux * 5 + px * ((nextBoreRand() * 2 - 1) * 10);
    sp.y = exitY + uy * 5 + py * ((nextBoreRand() * 2 - 1) * 10);
    sp.vx = Math.cos(ang) * spd;
    sp.vy = Math.sin(ang) * spd;
    sp.life = life;
    sp.maxLife = life;
    sp.size = sp.kind === 0 ? (3.2 + nextBoreRand() * 2.2) : (5.0 + nextBoreRand() * 3.0);
    sp.rot = 0;
    sp.vrot = 0;
    sp.color = sp.kind === 0 ? (t > 0.85 ? '#ffffff' : '#fbbf24') : '#f97316';
  }
}

/**
 * Jednorazowa eksplozja kierunkowa przebicia (100%) w punkcie wylotu (+dir +/-45 deg):
 * chmura ciemnego dymu, gesty wystrzal jasnych iskier, kropli magmy i bryl skaly.
 */
export function triggerPlasmaBoreBreakthrough(exitX, exitY, dirX, dirY) {
  if (!Number.isFinite(exitX) || !Number.isFinite(exitY)) return;
  const dLen = Math.hypot(dirX, dirY);
  const ux = dLen > 1e-5 ? (dirX / dLen) : -1;
  const uy = dLen > 1e-5 ? (dirY / dLen) : 0;
  const outAng = Math.atan2(uy, ux);
  const px = -uy;
  const py = ux;

  const br = orbitalPlasmaBoreBursts[_boreBurstCursor];
  _boreBurstCursor = (_boreBurstCursor + 1) % MAX_BORE_BURSTS;
  br.active = true;
  br.x = exitX;
  br.y = exitY;
  br.ux = ux;
  br.uy = uy;
  br.life = 0.34;
  br.maxLife = 0.34;
  br.radius = 128;

  plasmaBoreFxStats.breakthroughCount++;

  const coneHalf = 45 * DEG;
  const burstCount = 24;
  for (let i = 0; i < burstCount; i++) {
    const sp = allocBoreParticle();
    const spread = (nextBoreRand() * 2 - 1) * coneHalf;
    const ang = outAng + spread;
    const lat = (nextBoreRand() * 2 - 1) * 18;
    sp.active = true;
    sp.x = exitX + ux * (4 + nextBoreRand() * 14) + px * lat;
    sp.y = exitY + uy * (4 + nextBoreRand() * 14) + py * lat;
    sp.rot = nextBoreRand() * Math.PI * 2;
    sp.vrot = (nextBoreRand() - 0.5) * 14;

    if (i < 6) {
      // Chmura ciemnego dymu
      const spd = 85 + nextBoreRand() * 155;
      const life = 0.55 + nextBoreRand() * 0.42;
      sp.kind = 3;
      sp.vx = Math.cos(ang) * spd;
      sp.vy = Math.sin(ang) * spd;
      sp.life = life;
      sp.maxLife = life;
      sp.size = 20 + nextBoreRand() * 18;
      sp.color = (i & 1) === 0 ? '#1c1917' : '#292524';
    } else if (i < 16) {
      // Gesty wystrzal jasnych iskier
      const spd = 340 + nextBoreRand() * 440;
      const life = 0.20 + nextBoreRand() * 0.24;
      sp.kind = 0;
      sp.vx = Math.cos(ang) * spd;
      sp.vy = Math.sin(ang) * spd;
      sp.life = life;
      sp.maxLife = life;
      sp.size = 4.2 + nextBoreRand() * 3.0;
      sp.color = (i % 3) === 0 ? '#ffffff' : ((i % 3) === 1 ? '#fff7ed' : '#fbbf24');
    } else if (i < 21) {
      // Rozzarzone krople magmy
      const spd = 190 + nextBoreRand() * 260;
      const life = 0.36 + nextBoreRand() * 0.28;
      sp.kind = 1;
      sp.vx = Math.cos(ang) * spd;
      sp.vy = Math.sin(ang) * spd;
      sp.life = life;
      sp.maxLife = life;
      sp.size = 7.5 + nextBoreRand() * 5.5;
      sp.color = (i & 1) === 0 ? '#f97316' : '#dc2626';
    } else {
      // Rozkruszone bryly skaly
      const spd = 160 + nextBoreRand() * 230;
      const life = 0.44 + nextBoreRand() * 0.34;
      sp.kind = 2;
      sp.vx = Math.cos(ang) * spd;
      sp.vy = Math.sin(ang) * spd;
      sp.life = life;
      sp.maxLife = life;
      sp.size = 9.0 + nextBoreRand() * 6.5;
      sp.color = (i & 1) === 0 ? '#292524' : '#44403c';
    }
  }
}

export function updatePlasmaBoreFx(safeDt) {
  const dt = (typeof safeDt === 'number' && safeDt > 0 && safeDt < 0.1) ? safeDt : (1 / 60);
  const sparkDrag = Math.max(0.68, 1 - dt * 2.5);
  const smokeDrag = Math.max(0.65, 1 - dt * 3.2);
  const magmaDrop = 95 * dt;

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
    if (sp.kind === 3) {
      sp.vx *= smokeDrag;
      sp.vy *= smokeDrag;
    } else if (sp.kind === 1) {
      sp.vx *= sparkDrag;
      sp.vy = sp.vy * sparkDrag + magmaDrop;
    } else if (sp.kind === 2) {
      sp.vx *= sparkDrag;
      sp.vy = sp.vy * sparkDrag + magmaDrop * 0.55;
      sp.rot += sp.vrot * dt;
    } else {
      sp.vx *= sparkDrag;
      sp.vy *= sparkDrag;
    }
  }

  let activeScars = 0;
  for (let i = 0; i < MAX_BORE_SCARS; i++) {
    const sc = orbitalPlasmaBoreScars[i];
    if (!sc.active) continue;
    sc.life -= dt;
    if (sc.life <= 0) {
      sc.active = false;
      sc.life = 0;
      continue;
    }
    activeScars++;
  }
  plasmaBoreFxStats.activeScars = activeScars;

  for (let i = 0; i < MAX_BORE_BURSTS; i++) {
    const br = orbitalPlasmaBoreBursts[i];
    if (!br.active) continue;
    br.life -= dt;
    if (br.life <= 0) {
      br.active = false;
      br.life = 0;
    }
  }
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
  for (let i = 0; i < MAX_BORE_BURSTS; i++) {
    orbitalPlasmaBoreBursts[i].active = false;
    orbitalPlasmaBoreBursts[i].life = 0;
  }
  plasmaBoreFxStats.activeScars = 0;
  _boreSparkCursor = 0;
  _boreScarCursor = 0;
  _boreBurstCursor = 0;
  _boreRng = 0x51a7b0e3;
}

/**
 * Rysuje pojedyncza, gruba, tepo zakonczona warstwe kanalu bez jakichkolwiek rozgalezien.
 * Delikatna niskoczestotliwosciowa nieregularnosc brzegow + lejek wlotowy + zaokraglone czolo.
 * ZERO alokacji na klatke.
 */
function fillMoltenChannelLayer(
  ctx,
  depth,
  baseHalfW,
  funnelBoost,
  tipRound,
  wobbleAmp,
  wobblePhase,
  seed,
  color,
  alpha
) {
  if (depth <= 2 || baseHalfW <= 0.8 || alpha <= 0.01) return;
  const effTip = Math.min(tipRound, depth * 0.55);
  const bodyEnd = Math.max(0, depth - effTip);
  const startX = -10;
  const spanX = Math.max(4, bodyEnd - startX);

  for (let s = 0; s <= TUNNEL_SAMPLES; s++) {
    const u = s / TUNNEL_SAMPLES;
    const x = startX + u * spanX;
    // Lejek wlotowy przy pierwszych ~34% dlugosci
    const funnelT = u < 0.34 ? (1 - u / 0.34) : 0;
    const funnel = funnelBoost * funnelT * funnelT;
    // Wygaszanie falowania u samego czola, aby gladko zamknac polkule
    const tipEnv = s === TUNNEL_SAMPLES ? 0.15 : (s === 0 ? 0.40 : 1.0);
    const wTop = (
      Math.sin(u * 5.8 + seed + wobblePhase) * 0.65
      + Math.cos(u * 9.4 - seed * 1.3) * 0.35
    ) * wobbleAmp * tipEnv;
    const wBot = (
      Math.sin(u * 6.3 + seed * 1.6 - wobblePhase * 0.75) * 0.65
      + Math.cos(u * 8.9 + seed) * 0.35
    ) * wobbleAmp * tipEnv;

    const halfTop = Math.max(1.2, baseHalfW + funnel + wTop);
    const halfBot = Math.max(1.2, baseHalfW + funnel + wBot);
    _topX[s] = x;
    _topY[s] = -halfTop;
    _botX[s] = x;
    _botY[s] = halfBot;
  }

  const endRy = Math.max(1.5, (-_topY[TUNNEL_SAMPLES] + _botY[TUNNEL_SAMPLES]) * 0.5);
  const endMidY = (_topY[TUNNEL_SAMPLES] + _botY[TUNNEL_SAMPLES]) * 0.5;

  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(_topX[0], _topY[0]);
  for (let s = 1; s <= TUNNEL_SAMPLES; s++) {
    ctx.lineTo(_topX[s], _topY[s]);
  }
  // Tepe, zaokraglone czolo wiercenia (polkole / polelipsa bez szpicow i rozgalezien)
  for (let c = 1; c < CAP_STEPS - 1; c++) {
    ctx.lineTo(bodyEnd + _capCos[c] * effTip, endMidY + _capSin[c] * endRy);
  }
  for (let s = TUNNEL_SAMPLES; s >= 0; s--) {
    ctx.lineTo(_botX[s], _botY[s]);
  }
  ctx.closePath();
  ctx.fill();
}

function drawCoolingBoreScarLocal(ctx, sc) {
  const frac = clamp01(sc.life / Math.max(0.1, sc.maxLife));
  const age = 1 - frac; // 0 = swiezy, 1 = wygaszony
  const scale = 0.68 + 0.32 * sc.peakProgress;
  const depth = sc.reachedDepth;
  const seed = sc.seed;

  ctx.save();
  ctx.translate(sc.localX, sc.localY);
  ctx.rotate(sc.localAng);
  ctx.globalCompositeOperation = 'source-over';

  // 1. Zweglona otoczka utrzymuje sie najdluzej i gasnie plynnie pod koniec (~3..4.6 s)
  const charAlpha = age < 0.65 ? 0.88 : Math.max(0, 0.88 * (1 - (age - 0.65) / 0.35));
  if (charAlpha > 0.015) {
    fillMoltenChannelLayer(ctx, depth, 52 * scale, 22 * scale, 32 * scale, 3.8, 0, seed, '#140d0c', charAlpha);
  }

  // 2. Ciemnoczerwony zar krawedzi (gasnie do ~3.5 s, age ~ 0.76)
  if (age < 0.78) {
    const redF = 1 - age / 0.78;
    fillMoltenChannelLayer(ctx, depth, 39 * scale, 17 * scale, 26 * scale, 3.0, 0, seed + 0.7, '#991b1b', 0.86 * redF);
    if (age < 0.56) {
      const magF = 1 - age / 0.56;
      fillMoltenChannelLayer(ctx, depth, 29 * scale, 13 * scale, 21 * scale, 2.4, 0, seed + 1.4, '#ea580c', 0.86 * magF);
    }
  }

  // 3. Pomaranczowo-zloty srodek (gasnie do ~2.0 s, age ~ 0.44)
  if (age < 0.45) {
    const orgF = 1 - age / 0.45;
    fillMoltenChannelLayer(ctx, depth, 21 * scale, 9 * scale, 16 * scale, 1.8, 0, seed + 2.1, '#f97316', 0.88 * orgF);
  }

  // 4. Bialy rdzen gasnie w pierwszej sekundzie (age < 0.22)
  if (age < 0.22) {
    const coreF = 1 - age / 0.22;
    fillMoltenChannelLayer(ctx, depth, 11 * scale, 5 * scale, 10 * scale, 1.0, 0, seed + 2.9, '#fef08a', 0.90 * coreF);
    fillMoltenChannelLayer(ctx, depth, 6 * scale, 2.5 * scale, 6 * scale, 0.5, 0, seed + 3.4, '#ffffff', 0.80 * coreF);
  }

  // Jesli blizna byla przebita, delikatnie stygnacy krater wylotowy
  if (sc.pierced && age < 0.65) {
    const exitF = 1 - age / 0.65;
    ctx.fillStyle = '#140d0c';
    ctx.globalAlpha = 0.78 * exitF;
    ctx.beginPath();
    ctx.arc(sc.thickness, 0, 42 * scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#991b1b';
    ctx.globalAlpha = 0.72 * exitF * exitF;
    ctx.beginPath();
    ctx.arc(sc.thickness, 0, 26 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawActiveMoltenChannelLocal(ctx, localX, localY, localAng, thickness, prog, tNow) {
  const depth = Math.max(12, thickness * prog);
  const scale = 0.68 + 0.32 * prog;
  const pulse = 0.5 + 0.5 * Math.sin(tNow * 14.0);
  const boilPhase = tNow * 2.4;

  ctx.save();
  ctx.translate(localX, localY);
  ctx.rotate(localAng);
  ctx.globalCompositeOperation = 'source-over';

  // WARSTWA 1: Zweglona otoczka spalonej skaly (ostro odcina goracy tunel od szarego kamienia)
  fillMoltenChannelLayer(
    ctx, depth,
    54 * scale, 24 * scale, 34 * scale, 4.2, boilPhase * 0.25, 0.3,
    '#140d0c', 0.92
  );

  // WARSTWA 2: Ciemnoczerwony / magmowy brzeg topienia (#991b1b -> #ea580c)
  fillMoltenChannelLayer(
    ctx, depth,
    41 * scale, 19 * scale, 28 * scale, 3.6, boilPhase * 0.55, 1.1,
    '#991b1b', 0.94
  );
  fillMoltenChannelLayer(
    ctx, depth,
    31 * scale, 15 * scale, 23 * scale, 3.0, boilPhase * 0.85, 2.2,
    '#ea580c', 0.92
  );

  // WARSTWA 3: Wrzacy, pomaranczowo-zloty srodek (#f97316 -> #facc15) z subtelnym tetnieniem jasnosci
  fillMoltenChannelLayer(
    ctx, depth,
    23 * scale, 11 * scale, 18 * scale, 2.3, boilPhase * 1.15, 3.4,
    '#f97316', 0.96
  );
  fillMoltenChannelLayer(
    ctx, depth,
    15.5 * scale, 7.5 * scale, 13 * scale, 1.7, boilPhase * 1.45, 4.6,
    '#facc15', 0.84 + 0.14 * pulse
  );

  // WARSTWA 4: Bialo-zolty rdzen i skupione czolo wiercenia (#fef08a -> #ffffff)
  fillMoltenChannelLayer(
    ctx, depth,
    9.5 * scale, 4.5 * scale, 9.5 * scale, 1.0, boilPhase * 1.8, 5.8,
    '#fef08a', 0.95
  );

  // 3 geste bable / fale zaru przesuwajace sie w glab kanalu
  if (depth > 36) {
    const travelMax = Math.max(14, depth - 16 * scale);
    for (let b = 0; b < 3; b++) {
      const ph = (tNow * 1.35 + b / 3) % 1.0;
      const bx = ph * travelMax;
      const by = Math.sin(ph * 8.0 + b * 2.15) * (4.2 * scale);
      const bR = (10.5 + 4.5 * Math.sin(ph * Math.PI)) * scale;
      ctx.fillStyle = '#fef08a';
      ctx.globalAlpha = 0.72 * (0.55 + 0.45 * Math.sin(ph * Math.PI));
      ctx.beginPath();
      ctx.arc(bx, by, bR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Najjasniejszy rdzen i skupiona polkula czola topienia (umiarkowany lighter, natychmiast przywracany)
  ctx.globalCompositeOperation = 'lighter';
  fillMoltenChannelLayer(
    ctx, depth,
    5.2 * scale, 2.5 * scale, 6.5 * scale, 0.5, boilPhase * 2.0, 6.9,
    '#ffffff', 0.78 + 0.16 * pulse
  );

  const tipX = Math.max(6, depth - 8 * scale);
  const tipR = (20 + 6 * pulse) * scale;
  ctx.fillStyle = '#facc15';
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.arc(tipX, 0, tipR * 1.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fef08a';
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.arc(tipX, 0, tipR * 0.82, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 0.94;
  ctx.beginPath();
  ctx.arc(tipX, 0, tipR * 0.46, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalCompositeOperation = 'source-over';

  // Wewnetrzna plama "goracego punktu" na wylocie przycieta do krawedzi skaly (boreProgress >= 0.72 -> 1.00)
  if (prog >= BORE_HOTSPOT_START) {
    const ht = clamp01((prog - BORE_HOTSPOT_START) / (1 - BORE_HOTSPOT_START));
    const exitX = thickness;
    const hotPulse = 0.88 + 0.12 * Math.sin(tNow * 28.0);
    const outerR = (28 + 44 * ht) * hotPulse;

    ctx.fillStyle = '#7f1d1d';
    ctx.globalAlpha = Math.min(0.86, 0.34 + 0.52 * ht);
    ctx.beginPath();
    ctx.arc(exitX, 0, outerR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#dc2626';
    ctx.globalAlpha = Math.min(0.92, 0.32 + 0.60 * ht);
    ctx.beginPath();
    ctx.arc(exitX, 0, outerR * 0.72, 0, Math.PI * 2);
    ctx.fill();

    if (ht >= 0.35) {
      const mT = clamp01((ht - 0.35) / 0.65);
      ctx.fillStyle = '#f97316';
      ctx.globalAlpha = 0.90 * mT;
      ctx.beginPath();
      ctx.arc(exitX, 0, outerR * 0.50, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#facc15';
      ctx.globalAlpha = 0.92 * mT;
      ctx.beginPath();
      ctx.arc(exitX, 0, outerR * 0.32, 0, Math.PI * 2);
      ctx.fill();
    }

    if (ht >= 0.78) {
      const cT = clamp01((ht - 0.78) / 0.22);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.95 * cT;
      ctx.beginPath();
      ctx.arc(exitX, 0, (14 + 12 * cT) * hotPulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  ctx.restore();
}

/**
 * Warstwa 1 (wewnatrz 1x ctx.clip() dla planetoidy w jej lokalnym ukladzie):
 * - stygnace blizny dla tej planetoidy,
 * - aktywny 4-warstwowy gruby, tepy, wrzacy kanal przewiertu + wewnetrzna poswiata goracego punktu.
 * Guard clip(): 0 wywolan clip(), jesli na planetoidzie nie ma ani aktywnego przewiertu, ani blizn.
 * ZERO shadowBlur, ZERO gradientow, ZERO ctx.filter, ZERO alokacji.
 */
export function drawPlasmaBoreRockGlow(ctx, ps, beams, nowTime) {
  if (!ctx || !ps || !ps.id) return;

  let activeBeam = null;
  if (Array.isArray(beams)) {
    for (let i = 0; i < beams.length; i++) {
      const bm = beams[i];
      if (bm && bm.active && bm.boreActive && bm.borePlanetoidId === ps.id && bm.boreProgress > 0.04 && bm.boreDepth > 8) {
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

  // 1. Stygnace blizny zakotwiczone w lokalnym ukladzie planetoidy
  if (hasScarForPs) {
    for (let i = 0; i < MAX_BORE_SCARS; i++) {
      const sc = orbitalPlasmaBoreScars[i];
      if (sc.active && sc.planetoidId === ps.id) {
        drawCoolingBoreScarLocal(ctx, sc);
      }
    }
  }

  // 2. Aktywny gruby, tepy, wrzacy kanal przewiertu (ZERO rozgalezien)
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
        const thickness = (Number.isFinite(activeBeam.boreRockThickness) && activeBeam.boreRockThickness > 24)
          ? activeBeam.boreRockThickness
          : computeLocalRockExitDistance(ps, localX, localY, localDirX, localDirY, 420);

        drawActiveMoltenChannelLocal(ctx, localX, localY, localAng, thickness, prog, tNow);
      }
    }
  }

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = prevComp;
  ctx.restore();
}

/**
 * Kielich wlotowy na licu skaly: wywinieta ciemna nadpalona krawedz + jasny pomaranczowo-bialy luk zaru.
 */
function drawEntryCraterLip(ctx, hx, hy, ang, prog, tNow) {
  const scale = 0.72 + 0.28 * prog;
  const pulse = 0.88 + 0.12 * Math.sin(tNow * 22.0);
  const flareY = 66 * scale;
  const backX = -26 * scale;

  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(ang);
  ctx.globalCompositeOperation = 'source-over';

  // Ciemna nadpalona wywinieta warga krateru obejmujaca wlot
  ctx.fillStyle = '#140d0c';
  ctx.globalAlpha = 0.90;
  ctx.beginPath();
  ctx.moveTo(14 * scale, -flareY * 1.12);
  ctx.lineTo(backX * 1.15, -flareY * 0.92);
  ctx.lineTo(backX * 0.45, -flareY * 0.50);
  ctx.lineTo(backX * 0.45, flareY * 0.50);
  ctx.lineTo(backX * 1.15, flareY * 0.92);
  ctx.lineTo(14 * scale, flareY * 1.12);
  ctx.lineTo(24 * scale, flareY * 0.78);
  ctx.lineTo(10 * scale, 0);
  ctx.lineTo(24 * scale, -flareY * 0.78);
  ctx.closePath();
  ctx.fill();

  // Magmowy luk kielicha (#991b1b -> #ea580c -> #f97316)
  ctx.fillStyle = '#991b1b';
  ctx.globalAlpha = 0.90;
  ctx.beginPath();
  ctx.moveTo(10 * scale, -flareY * 0.94);
  ctx.lineTo(backX * 0.88, -flareY * 0.76);
  ctx.lineTo(backX * 0.25, 0);
  ctx.lineTo(backX * 0.88, flareY * 0.76);
  ctx.lineTo(10 * scale, flareY * 0.94);
  ctx.lineTo(18 * scale, flareY * 0.62);
  ctx.lineTo(6 * scale, 0);
  ctx.lineTo(18 * scale, -flareY * 0.62);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f97316';
  ctx.globalAlpha = 0.92 * pulse;
  ctx.beginPath();
  ctx.moveTo(6 * scale, -flareY * 0.72);
  ctx.lineTo(backX * 0.58, -flareY * 0.56);
  ctx.lineTo(backX * 0.14, 0);
  ctx.lineTo(backX * 0.58, flareY * 0.56);
  ctx.lineTo(6 * scale, flareY * 0.72);
  ctx.lineTo(13 * scale, flareY * 0.44);
  ctx.lineTo(4 * scale, 0);
  ctx.lineTo(13 * scale, -flareY * 0.44);
  ctx.closePath();
  ctx.fill();

  // Jasny pomaranczowo-bialy luk zaru wewnatrz kielicha (umiarkowany lighter)
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = '#fef08a';
  ctx.globalAlpha = 0.82 * pulse;
  ctx.beginPath();
  ctx.moveTo(4 * scale, -flareY * 0.48);
  ctx.lineTo(backX * 0.34, -flareY * 0.36);
  ctx.lineTo(backX * 0.06, 0);
  ctx.lineTo(backX * 0.34, flareY * 0.36);
  ctx.lineTo(4 * scale, flareY * 0.48);
  ctx.lineTo(10 * scale, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.globalAlpha = 0.76 * pulse;
  ctx.beginPath();
  ctx.arc(2 * scale, 0, 14 * scale * pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();
}

/**
 * Zewnetrzny "goracy punkt" na wylocie po przeciwnej stronie planetoidy (boreProgress >= 0.72 -> 1.00):
 * - t = 0.00..0.45: ciemnoczerwona, rozszerzajaca sie plama zaru,
 * - t = 0.45..0.85: intensywny pomaranczowo-zolty zar + drgajaca wypuklosc na krawedzi skaly,
 * - t = 0.85..1.00: oslepiajaco jasny bialo-zolty punkt krytyczny (czytelny z panoramy 0.122 i z bliska).
 */
function drawExitHotspotExterior(ctx, exitX, exitY, ang, prog, tNow) {
  if (prog < BORE_HOTSPOT_START) return;
  const ht = clamp01((prog - BORE_HOTSPOT_START) / (1 - BORE_HOTSPOT_START));
  const vib = ht >= 0.45 ? Math.sin(tNow * 62.0) * (3.5 * ht) : 0;
  const pulse = 0.90 + 0.10 * Math.sin(tNow * 26.0);

  ctx.save();
  ctx.translate(exitX, exitY);
  ctx.rotate(ang);
  ctx.globalCompositeOperation = 'source-over';

  // Faza 1 (t = 0.00 -> 1.00): ciemnoczerwona plama i zwęglony pierscien na krawedzi wylotu
  const rOuter = (22 + 34 * ht) * pulse;
  ctx.fillStyle = '#140d0c';
  ctx.globalAlpha = 0.40 + 0.45 * ht;
  ctx.beginPath();
  ctx.arc(2 + vib * 0.3, 0, rOuter * 1.12, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#991b1b';
  ctx.globalAlpha = 0.48 + 0.48 * ht;
  ctx.beginPath();
  ctx.arc(4 + vib * 0.4, 0, rOuter * 0.88, 0, Math.PI * 2);
  ctx.fill();

  // Faza 2 (t >= 0.45): intensywny pomaranczowo-zolty zar + drgajaca wypuklosc na zewnatrz skaly (+X)
  if (ht >= 0.40) {
    const mT = clamp01((ht - 0.40) / 0.45);
    const bulgeX = (10 + 18 * mT) + vib;
    const bulgeY = (20 + 18 * mT) * pulse;

    ctx.fillStyle = '#ea580c';
    ctx.globalAlpha = 0.88 * mT;
    ctx.beginPath();
    ctx.moveTo(-6, -bulgeY);
    ctx.lineTo(bulgeX * 0.75, -bulgeY * 0.65);
    ctx.lineTo(bulgeX * 1.25, 0);
    ctx.lineTo(bulgeX * 0.75, bulgeY * 0.65);
    ctx.lineTo(-6, bulgeY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f97316';
    ctx.globalAlpha = 0.94 * mT;
    ctx.beginPath();
    ctx.arc(6 + vib * 0.6, 0, (16 + 16 * mT) * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#facc15';
    ctx.globalAlpha = 0.96 * mT;
    ctx.beginPath();
    ctx.arc(8 + vib * 0.7, 0, (10 + 12 * mT) * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  // Faza 3 (t >= 0.85 -> 1.00): oslepiajaco jasny bialo-zolty punkt krytyczny (czytelny z panoramy 0.122!)
  if (ht >= 0.80) {
    const cT = clamp01((ht - 0.80) / 0.20);
    ctx.globalCompositeOperation = 'lighter';

    ctx.fillStyle = '#fef08a';
    ctx.globalAlpha = 0.90 * cT;
    ctx.beginPath();
    ctx.arc(10 + vib, 0, (24 + 20 * cT) * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Wyrazna flara krytyczna dla panoramy i kryjacych sie graczy/botow
    const flareLen = (52 + 48 * cT) * pulse;
    const flareW = (10 + 8 * cT) * pulse;
    ctx.fillStyle = '#fef08a';
    ctx.globalAlpha = 0.82 * cT;
    ctx.beginPath();
    ctx.moveTo(10 + flareLen * 0.75, 0);
    ctx.lineTo(10, -flareW);
    ctx.lineTo(10 - flareLen * 0.35, 0);
    ctx.lineTo(10, flareW);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(10, -flareLen);
    ctx.lineTo(10 + flareW, 0);
    ctx.lineTo(10, flareLen);
    ctx.lineTo(10 - flareW, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 1.0 * cT;
    ctx.beginPath();
    ctx.arc(10 + vib, 0, (14 + 10 * cT) * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalCompositeOperation = 'source-over';
  }

  ctx.restore();
}

/**
 * Krotki, kierunkowy blysk i fala wybuchu przebicia (100%) na wylocie (+dir).
 */
function drawBreakthroughBursts(ctx) {
  for (let i = 0; i < MAX_BORE_BURSTS; i++) {
    const br = orbitalPlasmaBoreBursts[i];
    if (!br.active) continue;
    const frac = clamp01(br.life / Math.max(0.05, br.maxLife));
    const age = 1 - frac;
    const ang = Math.atan2(br.uy, br.ux);

    ctx.save();
    ctx.translate(br.x, br.y);
    ctx.rotate(ang);

    // Krotka ciemna chmura pylowo-dymna u nasady
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#1c1917';
    ctx.globalAlpha = frac * 0.56;
    ctx.beginPath();
    ctx.arc(18 + age * 44, 0, 28 + age * 52, 0, Math.PI * 2);
    ctx.fill();

    // Kierunkowy stozek ognia i blysk przebicia
    ctx.globalCompositeOperation = 'lighter';
    const coneLen = 46 + age * br.radius * 1.45;
    const coneHalfW = 26 + age * br.radius * 0.72;
    ctx.fillStyle = '#ea580c';
    ctx.globalAlpha = frac * 0.76;
    ctx.beginPath();
    ctx.moveTo(-6, -18 * frac);
    ctx.lineTo(coneLen, -coneHalfW);
    ctx.lineTo(coneLen * 1.15, 0);
    ctx.lineTo(coneLen, coneHalfW);
    ctx.lineTo(-6, 18 * frac);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#facc15';
    ctx.globalAlpha = frac * 0.88;
    ctx.beginPath();
    ctx.moveTo(-2, -12 * frac);
    ctx.lineTo(coneLen * 0.72, -coneHalfW * 0.55);
    ctx.lineTo(coneLen * 0.86, 0);
    ctx.lineTo(coneLen * 0.72, coneHalfW * 0.55);
    ctx.lineTo(-2, 12 * frac);
    ctx.closePath();
    ctx.fill();

    if (age < 0.45) {
      const fCore = 1 - age / 0.45;
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = fCore;
      ctx.beginPath();
      ctx.arc(12 + age * 22, 0, 26 * fCore + 12, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  }
}

/**
 * Warstwa 2 (przestrzen swiata, bez clip(), rysowana na wierzchu planetoid i promienia):
 * - kielich wlotowy na powierzchni skaly,
 * - zewnetrzny "goracy punkt" na wylocie (boreProgress >= 0.72 -> 1.00),
 * - kierunkowy blysk przebicia (100%),
 * - prealokowana pula czastek odrzutu/wylotu/przebicia (dym, odlamki, krople magmy, smugi iskier).
 * ZERO rozgalezien, ZERO shadowBlur, ZERO gradientow, ZERO ctx.filter, ZERO alokacji.
 */
export function drawPlasmaBoreSplashRays(ctx, beams, nowTime) {
  if (!ctx) return;

  let hasAnyBeam = false;
  if (Array.isArray(beams)) {
    for (let i = 0; i < beams.length; i++) {
      const bm = beams[i];
      if (bm && bm.active && bm.boreActive && bm.boreProgress > 0.04 && bm.boreDepth > 8) {
        hasAnyBeam = true;
        break;
      }
    }
  }

  let hasAnyParticle = false;
  for (let i = 0; i < MAX_BORE_SPARKS; i++) {
    if (orbitalPlasmaBoreSparks[i].active) {
      hasAnyParticle = true;
      break;
    }
  }

  let hasAnyBurst = false;
  for (let i = 0; i < MAX_BORE_BURSTS; i++) {
    if (orbitalPlasmaBoreBursts[i].active) {
      hasAnyBurst = true;
      break;
    }
  }

  if (!hasAnyBeam && !hasAnyParticle && !hasAnyBurst) return;

  const prevComp = ctx.globalCompositeOperation || 'source-over';
  const prevCap = ctx.lineCap || 'butt';
  const tNow = Number.isFinite(nowTime) ? nowTime : 0;

  // 1. Kielich wlotowy i zewnetrzny "goracy punkt" na wylocie dla aktywnych przewiertow
  if (hasAnyBeam) {
    for (let i = 0; i < beams.length; i++) {
      const bm = beams[i];
      if (!bm || !bm.active || !bm.boreActive || bm.boreProgress <= 0.04 || bm.boreDepth <= 8) continue;

      const hx = bm.boreHitX;
      const hy = bm.boreHitY;
      const dx = bm.boreDirX;
      const dy = bm.boreDirY;
      if (!Number.isFinite(hx) || !Number.isFinite(hy) || !Number.isFinite(dx) || !Number.isFinite(dy)) continue;

      const dLen = Math.hypot(dx, dy);
      if (dLen <= 1e-5) continue;
      const ux = dx / dLen;
      const uy = dy / dLen;
      const ang = Math.atan2(uy, ux);
      const prog = clamp01(bm.boreProgress || 0);

      drawEntryCraterLip(ctx, hx, hy, ang, prog, tNow);

      if (prog >= BORE_HOTSPOT_START) {
        let ex = bm.boreExitX;
        let ey = bm.boreExitY;
        if (!Number.isFinite(ex) || !Number.isFinite(ey) || !(Number.isFinite(bm.boreRockThickness) && bm.boreRockThickness > 16)) {
          const estThick = Math.min(420, Math.max(48, (bm.boreDepth || 120) / Math.max(0.05, prog)));
          ex = hx + ux * estThick;
          ey = hy + uy * estThick;
        }
        drawExitHotspotExterior(ctx, ex, ey, ang, prog, tNow);
      }
    }
  }

  // 2. Jednorazowy kierunkowy blysk przebicia (100%)
  if (hasAnyBurst) {
    drawBreakthroughBursts(ctx);
  }

  // 3. Czastki z prealokowanej puli MAX_BORE_SPARKS:
  //    a) ciemny dym termiczny i ciemne odlamki skaly (source-over)
  if (hasAnyParticle) {
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < MAX_BORE_SPARKS; i++) {
      const sp = orbitalPlasmaBoreSparks[i];
      if (!sp.active) continue;
      if (sp.kind === 3) {
        const frac = clamp01(sp.life / Math.max(0.05, sp.maxLife));
        const age = 1 - frac;
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = frac * 0.50;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * (0.72 + age * 1.15), 0, Math.PI * 2);
        ctx.fill();
      } else if (sp.kind === 2) {
        const frac = clamp01(sp.life / Math.max(0.05, sp.maxLife));
        const r = sp.size * (0.55 + 0.45 * frac);
        const c = Math.cos(sp.rot);
        const s = Math.sin(sp.rot);
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = Math.min(0.95, frac * 1.25);
        ctx.beginPath();
        ctx.moveTo(sp.x + c * r, sp.y + s * r);
        ctx.lineTo(sp.x - s * r * 0.78, sp.y + c * r * 0.78);
        ctx.lineTo(sp.x - c * r * 0.90, sp.y - s * r * 0.90);
        ctx.lineTo(sp.x + s * r * 0.65, sp.y - c * r * 0.65);
        ctx.closePath();
        ctx.fill();
      } else if (sp.kind === 1) {
        // Krople stopionej magmy (ciemniejszy rdzen w source-over + goracy blysk)
        const frac = clamp01(sp.life / Math.max(0.05, sp.maxLife));
        const r = Math.max(2.0, sp.size * (0.42 + 0.58 * frac));
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = Math.min(0.96, frac * 1.15);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // b) szybkie, jasne iskry / smugi zaru (umiarkowany lighter)
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < MAX_BORE_SPARKS; i++) {
      const sp = orbitalPlasmaBoreSparks[i];
      if (!sp.active || sp.kind !== 0) continue;
      const frac = clamp01(sp.life / Math.max(0.05, sp.maxLife));
      ctx.strokeStyle = sp.color;
      ctx.globalAlpha = frac;
      ctx.lineWidth = Math.max(2.0, sp.size * (0.45 + 0.55 * frac));
      ctx.beginPath();
      ctx.moveTo(sp.x - sp.vx * 0.036, sp.y - sp.vy * 0.036);
      ctx.lineTo(sp.x, sp.y);
      ctx.stroke();
    }
  }

  ctx.globalAlpha = 1;
  ctx.lineCap = prevCap;
  ctx.globalCompositeOperation = prevComp;
}
