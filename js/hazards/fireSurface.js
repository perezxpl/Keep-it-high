// =========================================================================
// HAZARDS/FIREVISUALS.JS - Organiczny ogien powierzchniowy, fizyka krawedzi,
// kapanie grawitacyjne, sufit, podmuch (wake), dym, iskry i spalenizna.
// Czysty modul bez zewnetrznych importow (0 cykli, 0 alokacji w petli,
// 0 shadowBlur, 0 gradientow, 0 ctx.filter, ZERO EMOJIS).
// =========================================================================

// Prog normalnej dla powierzchni zdolnej utrzymac plonace paliwo (ny <= -0.58 => nachylenie <= ~54.5 deg)
export const FIRE_WALKABLE_NY_THRESHOLD = -0.58;
export const FIRE_MAX_CEILING_PROBE = 136;

// Limity prealokowanych pul (staly budzet pod 60 FPS na Android Chrome)
export const MAX_FIRE_DRIPS = 48;
export const MAX_FIRE_SMOKE = 72;
export const MAX_FIRE_EMBERS = 84;
export const MAX_FIRE_SCORCH = 48;
export const MAX_FIRE_WAKES = 16;


// Prealokowane pule efektow (0 alokacji w petli klatki)
const _dripPool = new Array(MAX_FIRE_DRIPS);
for (let i = 0; i < MAX_FIRE_DRIPS; i++) {
  _dripPool[i] = {
    active: false,
    x: 0,
    y: 0,
    prevX: 0,
    prevY: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 1,
    fuel: 0.7,
    radius: 2.6,
    shooter: null,
    team: null,
    generation: 1,
    inheritedLife: 100,
    bounces: 0
  };
}

const _smokePool = new Array(MAX_FIRE_SMOKE);
for (let i = 0; i < MAX_FIRE_SMOKE; i++) {
  _smokePool[i] = {
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    r: 5,
    maxR: 16,
    life: 0,
    maxLife: 1,
    baseAlpha: 0.24,
    ceilingY: -Infinity,
    spreadDir: 1,
    warmTint: 0
  };
}

const _emberPool = new Array(MAX_FIRE_EMBERS);
for (let i = 0; i < MAX_FIRE_EMBERS; i++) {
  _emberPool[i] = {
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 1,
    size: 1.5,
    phase: 0,
    hot: 1,
    ceilingY: -Infinity
  };
}

const _scorchPool = new Array(MAX_FIRE_SCORCH);
for (let i = 0; i < MAX_FIRE_SCORCH; i++) {
  _scorchPool[i] = {
    active: false,
    x: 0,
    y: 0,
    leftX: 0,
    rightX: 0,
    angle: 0,
    life: 0,
    maxLife: 1,
    emberGlow: 0
  };
}

const _wakePool = new Array(MAX_FIRE_WAKES);
for (let i = 0; i < MAX_FIRE_WAKES; i++) {
  _wakePool[i] = {
    active: false,
    x: 0,
    y: 0,
    radius: 160,
    strength: 12,
    life: 0,
    maxLife: 1
  };
}

let _dripCursor = 0;
let _smokeCursor = 0;
let _emberCursor = 0;
let _scorchCursor = 0;
let _wakeCursor = 0;

// Prealokowane bufory robocze dla fizyki i renderowania (0 alokacji na klatke)
const _polyHitScratch = { hit: false, t: 0, x: 0, y: 0, hitX: 0, hitY: 0, nx: 0, ny: 0, edgeIndex: -1, walkable: false };



export const fireVisualPools = {
  drips: _dripPool,
  smoke: _smokePool,
  embers: _emberPool,
  scorch: _scorchPool,
  wakes: _wakePool
};

/**
 * Czysci wszystkie prealokowane pule efektow ognia (reset meczu / zmiana areny).
 */
export function clearFireVisualPools() {
  for (let i = 0; i < MAX_FIRE_DRIPS; i++) {
    _dripPool[i].active = false;
    _dripPool[i].shooter = null;
  }
  for (let i = 0; i < MAX_FIRE_SMOKE; i++) _smokePool[i].active = false;
  for (let i = 0; i < MAX_FIRE_EMBERS; i++) _emberPool[i].active = false;
  for (let i = 0; i < MAX_FIRE_SCORCH; i++) _scorchPool[i].active = false;
  for (let i = 0; i < MAX_FIRE_WAKES; i++) _wakePool[i].active = false;
  _dripCursor = 0;
  _smokeCursor = 0;
  _emberCursor = 0;
  _scorchCursor = 0;
  _wakeCursor = 0;
}

/**
 * Zwraca true wylacznie dla realnych gornych, poziomych lub lagodnie nachylonych
 * powierzchni (odrzuca pionowe scianki i sufity).
 */
export function isWalkableFireNormal(nx, ny) {
  const safeNx = Number.isFinite(nx) ? nx : 0;
  const safeNy = Number.isFinite(ny) ? ny : -1;
  const len = Math.hypot(safeNx, safeNy);
  if (len <= 1e-5) return true;
  const normNy = safeNy / len;
  return normNy <= FIRE_WALKABLE_NY_THRESHOLD;
}

/**
 * Zwraca liczbe aktywnych elementow w puli kropel (do diagnostyki i testow).
 */
export function countActiveFireDrips() {
  let c = 0;
  for (let i = 0; i < MAX_FIRE_DRIPS; i++) {
    if (_dripPool[i].active) c++;
  }
  return c;
}

/**
 * Wyznacza ciagly przedzial poziomy [leftX, rightX] na rzeczywistej powierzchni pod (x, y),
 * bez przeskakiwania przez puste szczeliny miedzy platformami/rurami.
 * Zapisuje wynik do przekazanego obiektu outSpan (zero alokacji).
 */
export function computePlatformHorizontalSpan(
  x,
  y,
  halfW,
  groundY,
  platforms,
  arenaId,
  getPlatformSurfaceYFn,
  getRiverbankGroundYFn,
  outSpan
) {
  const safeHalf = (Number.isFinite(halfW) && halfW > 4) ? halfW : 18;
  outSpan.valid = false;
  outSpan.leftX = x - safeHalf;
  outSpan.rightX = x + safeHalf;
  outSpan.clippedLeft = false;
  outSpan.clippedRight = false;
  outSpan.edgeLeftY = y;
  outSpan.edgeRightY = y;
  outSpan.platformId = null;

  if (!Number.isFinite(x) || !Number.isFinite(y)) return outSpan;

  const isA1 = (arenaId === 'arena-1');
  const isA2 = (arenaId === 'arena-2');
  const isA3 = (arenaId === 'arena-3');

  // 1. Szukanie platformy (prostokatnej, rampy lub zamknietego wielokata) bezposrednio pod (x, y)
  if (Array.isArray(platforms)) {
    let bestPlat = null;
    let bestDy = 18;
    let bestTopY = y;
    let bestPolyLeft = x - safeHalf;
    let bestPolyRight = x + safeHalf;
    let bestPolyLeftY = y;
    let bestPolyRightY = y;

    for (let i = 0; i < platforms.length; i++) {
      const plat = platforms[i];
      if (!plat || plat.intact === false || plat.destroyed || plat.solid === false || plat.isPlatform === false || plat.type === 'water') {
        continue;
      }
      if (plat.ignoreProjectiles || plat.passThroughBullets || plat.isVine) continue;

      if (plat.isClosedPolygon || (Array.isArray(plat.polygon) && plat.polygon.length >= 3)) {
        const poly = plat.polygon;
        if (!Array.isArray(poly) || poly.length < 3) continue;
        const b = plat._polyBounds;
        if (b && (x < b.minX - 6 || x > b.maxX + 6 || y < b.minY - 18 || y > b.maxY + 18)) continue;

        // Znajdz chodzona krawedz (ny <= FIRE_WALKABLE_NY_THRESHOLD) najblizsza (x, y)
        const n = poly.length;
        let hitEdge = -1;
        let hitY = y;
        let minEdgeDy = bestDy;

        for (let e = 0; e < n; e++) {
          const a = poly[e];
          const c = poly[(e + 1) % n];
          const edx = c.x - a.x;
          const edy = c.y - a.y;
          const elen = Math.hypot(edx, edy);
          if (elen < 1e-4) continue;
          // Dla CW w ukladzie canvas (Y w dol) normalna zewnetrzna krawedzi to (edy, -edx)/elen
          const ny = -edx / elen;
          if (ny > FIRE_WALKABLE_NY_THRESHOLD) continue;
          const minEx = a.x < c.x ? a.x : c.x;
          const maxEx = a.x > c.x ? a.x : c.x;
          if (x < minEx - 4 || x > maxEx + 4) continue;
          const t = Math.abs(edx) > 1e-4 ? Math.max(0, Math.min(1, (x - a.x) / edx)) : 0.5;
          const sy = a.y + edy * t;
          const dy = Math.abs(sy - y);
          if (dy < minEdgeDy) {
            minEdgeDy = dy;
            hitEdge = e;
            hitY = sy;
          }
        }

        if (hitEdge >= 0) {
          // Rozszerz ciagly lancuch sasiadujacych chodzonych krawedzi w obie strony
          let minSpanX = Math.min(poly[hitEdge].x, poly[(hitEdge + 1) % n].x);
          let maxSpanX = Math.max(poly[hitEdge].x, poly[(hitEdge + 1) % n].x);
          let leftEdgeY = poly[hitEdge].x <= poly[(hitEdge + 1) % n].x ? poly[hitEdge].y : poly[(hitEdge + 1) % n].y;
          let rightEdgeY = poly[hitEdge].x >= poly[(hitEdge + 1) % n].x ? poly[hitEdge].y : poly[(hitEdge + 1) % n].y;

          // Wstecz po indeksach krawedzi
          for (let step = 1; step < n; step++) {
            const idx = (hitEdge - step + n) % n;
            const a = poly[idx];
            const c = poly[(idx + 1) % n];
            const edx = c.x - a.x;
            const edy = c.y - a.y;
            const elen = Math.hypot(edx, edy);
            if (elen < 1e-4) break;
            if ((-edx / elen) > FIRE_WALKABLE_NY_THRESHOLD) break;
            if (a.x < minSpanX) { minSpanX = a.x; leftEdgeY = a.y; }
            if (c.x < minSpanX) { minSpanX = c.x; leftEdgeY = c.y; }
            if (a.x > maxSpanX) { maxSpanX = a.x; rightEdgeY = a.y; }
            if (c.x > maxSpanX) { maxSpanX = c.x; rightEdgeY = c.y; }
            if (minSpanX <= x - safeHalf && maxSpanX >= x + safeHalf) break;
          }
          // W przod po indeksach krawedzi
          for (let step = 1; step < n; step++) {
            const idx = (hitEdge + step) % n;
            const a = poly[idx];
            const c = poly[(idx + 1) % n];
            const edx = c.x - a.x;
            const edy = c.y - a.y;
            const elen = Math.hypot(edx, edy);
            if (elen < 1e-4) break;
            if ((-edx / elen) > FIRE_WALKABLE_NY_THRESHOLD) break;
            if (a.x < minSpanX) { minSpanX = a.x; leftEdgeY = a.y; }
            if (c.x < minSpanX) { minSpanX = c.x; leftEdgeY = c.y; }
            if (a.x > maxSpanX) { maxSpanX = a.x; rightEdgeY = a.y; }
            if (c.x > maxSpanX) { maxSpanX = c.x; rightEdgeY = c.y; }
            if (minSpanX <= x - safeHalf && maxSpanX >= x + safeHalf) break;
          }

          bestDy = minEdgeDy;
          bestPlat = plat;
          bestTopY = hitY;
          bestPolyLeft = minSpanX;
          bestPolyRight = maxSpanX;
          bestPolyLeftY = leftEdgeY;
          bestPolyRightY = rightEdgeY;
        }
        continue;
      }

      const pw = plat.w ?? plat.width ?? 0;
      if (pw <= 4) continue;
      if (x < plat.x - 4 || x > plat.x + pw + 4) continue;

      const isSloped = !!(plat.isSlope || (Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2));
      const topY = (isSloped && typeof getPlatformSurfaceYFn === 'function')
        ? getPlatformSurfaceYFn(plat, x, groundY)
        : (plat.y !== undefined ? plat.y : (groundY - (plat.relY || 0)));

      if (typeof topY !== 'number' || !Number.isFinite(topY)) continue;
      const dy = Math.abs(topY - y);
      if (dy < bestDy) {
        bestDy = dy;
        bestPlat = plat;
        bestTopY = topY;
      }
    }

    if (bestPlat) {
      let surfLeft;
      let surfRight;
      let leftEdgeY = bestTopY;
      let rightEdgeY = bestTopY;

      if (bestPlat.isClosedPolygon || (Array.isArray(bestPlat.polygon) && bestPlat.polygon.length >= 3)) {
        surfLeft = bestPolyLeft;
        surfRight = bestPolyRight;
        leftEdgeY = bestPolyLeftY;
        rightEdgeY = bestPolyRightY;
      } else {
        const pw = bestPlat.w ?? bestPlat.width ?? 0;
        surfLeft = bestPlat.x;
        surfRight = bestPlat.x + pw;

        // Rozszerz tylko o bezposrednio stykajace sie platformy na tym samym poziomie (gap <= 4 px)
        for (let k = 0; k < platforms.length; k++) {
          const nb = platforms[k];
          if (!nb || nb === bestPlat || nb.intact === false || nb.destroyed || nb.solid === false || nb.isPlatform === false) continue;
          if (nb.isClosedPolygon || nb.type === 'water') continue;
          const nbW = nb.w ?? nb.width ?? 0;
          if (nbW <= 4) continue;
          const nbY = nb.y !== undefined ? nb.y : (groundY - (nb.relY || 0));
          if (!Number.isFinite(nbY) || Math.abs(nbY - bestTopY) > 6) continue;
          const nbLeft = nb.x;
          const nbRight = nb.x + nbW;
          if (Math.abs(nbRight - surfLeft) <= 4) {
            surfLeft = Math.min(surfLeft, nbLeft);
          } else if (Math.abs(nbLeft - surfRight) <= 4) {
            surfRight = Math.max(surfRight, nbRight);
          }
        }

        const isSloped = !!(bestPlat.isSlope || (Array.isArray(bestPlat.surfacePoints) && bestPlat.surfacePoints.length >= 2));
        if (isSloped && typeof getPlatformSurfaceYFn === 'function') {
          const ly = getPlatformSurfaceYFn(bestPlat, surfLeft, groundY);
          const ry = getPlatformSurfaceYFn(bestPlat, surfRight, groundY);
          if (typeof ly === 'number' && Number.isFinite(ly)) leftEdgeY = ly;
          if (typeof ry === 'number' && Number.isFinite(ry)) rightEdgeY = ry;
        }
      }

      const inset = Math.min(2.5, Math.max(0.5, (surfRight - surfLeft) * 0.08));
      const clampedSurfLeft = surfLeft + inset;
      const clampedSurfRight = surfRight - inset;
      const desiredLeft = x - safeHalf;
      const desiredRight = x + safeHalf;

      const finalLeft = desiredLeft < clampedSurfLeft ? clampedSurfLeft : desiredLeft;
      const finalRight = desiredRight > clampedSurfRight ? clampedSurfRight : desiredRight;

      outSpan.valid = (finalRight - finalLeft) >= 4;
      outSpan.leftX = finalLeft;
      outSpan.rightX = Math.max(finalLeft + 4, finalRight);
      outSpan.clippedLeft = desiredLeft < clampedSurfLeft - 1;
      outSpan.clippedRight = desiredRight > clampedSurfRight + 1;
      outSpan.edgeLeftY = leftEdgeY;
      outSpan.edgeRightY = rightEdgeY;
      outSpan.platformId = bestPlat.id || bestPlat;
      return outSpan;
    }
  }

  // 2. Teren ciagly Areny 3 (brzeg rzeki)
  if (isA3 && typeof getRiverbankGroundYFn === 'function') {
    const terrY = getRiverbankGroundYFn(x);
    if (Number.isFinite(terrY) && Math.abs(terrY - y) < 18 && terrY < 1300) {
      let lx = x - safeHalf;
      let rx = x + safeHalf;
      const leftTerr = getRiverbankGroundYFn(lx);
      const rightTerr = getRiverbankGroundYFn(rx);
      if (leftTerr >= 1300) {
        lx = x - safeHalf * 0.35;
        outSpan.clippedLeft = true;
      }
      if (rightTerr >= 1300) {
        rx = x + safeHalf * 0.35;
        outSpan.clippedRight = true;
      }
      outSpan.valid = true;
      outSpan.leftX = lx;
      outSpan.rightX = rx;
      outSpan.edgeLeftY = Number.isFinite(leftTerr) ? leftTerr : y;
      outSpan.edgeRightY = Number.isFinite(rightTerr) ? rightTerr : y;
      outSpan.platformId = '__ground_a3__';
      return outSpan;
    }
  }

  // 3. Plaski grunt (poza A1 i A2, ktore nie maja podlogi w przepasci/kwasie)
  if (!isA1 && !isA2 && Number.isFinite(groundY) && Math.abs(y - groundY) < 18) {
    outSpan.valid = true;
    outSpan.leftX = x - safeHalf;
    outSpan.rightX = x + safeHalf;
    outSpan.edgeLeftY = groundY;
    outSpan.edgeRightY = groundY;
    outSpan.platformId = '__ground__';
    return outSpan;
  }

  return outSpan;
}

/**
 * Jednorazowy (cache'owany przy tworzeniu segmentu) pomiar wolnego przeswitu do sufitu nad (x, y).
 * Zwraca liczbe pikseli [12 .. maxProbe].
 */
export function measureCeilingClearance(x, y, groundY, platforms, obs, raycastFn, maxProbe = FIRE_MAX_CEILING_PROBE) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return maxProbe;
  let clearance = maxProbe;

  // 1. Raycast w gore przez system przeszkod i wielokatow
  if (typeof raycastFn === 'function') {
    const startY = y - 5;
    const endY = y - maxProbe;
    const hit = raycastFn(x, startY, x, endY, groundY, obs || null, null);
    if (hit && hit.hit && Number.isFinite(hit.y) && hit.y < y - 4) {
      const dist = y - hit.y;
      if (dist < clearance) clearance = dist;
    }
  }

  // 2. Bezposrednie sprawdzenie spodow platform nad segmentem (takze gdy platforms przekazane recznie w testach)
  if (Array.isArray(platforms)) {
    for (let i = 0; i < platforms.length; i++) {
      const plat = platforms[i];
      if (!plat || plat.intact === false || plat.destroyed || plat.solid === false || plat.isPlatform === false || plat.type === 'water') {
        continue;
      }
      if (plat.oneWay && !plat.blocksBullets) continue;

      if (plat.isClosedPolygon || (Array.isArray(plat.polygon) && plat.polygon.length >= 3)) {
        const poly = plat.polygon;
        if (!Array.isArray(poly) || poly.length < 3) continue;
        const b = plat._polyBounds;
        if (b && (x < b.minX || x > b.maxX || b.maxY > y - 4 || b.maxY < y - clearance)) continue;
        const n = poly.length;
        for (let e = 0; e < n; e++) {
          const a = poly[e];
          const c = poly[(e + 1) % n];
          const edx = c.x - a.x;
          if (Math.abs(edx) < 1e-4) continue;
          const minEx = a.x < c.x ? a.x : c.x;
          const maxEx = a.x > c.x ? a.x : c.x;
          if (x < minEx || x > maxEx) continue;
          const t = (x - a.x) / edx;
          const iy = a.y + (c.y - a.y) * t;
          if (iy < y - 6) {
            const dist = y - iy;
            if (dist < clearance) clearance = dist;
          }
        }
        continue;
      }

      const pw = plat.w ?? plat.width ?? 0;
      if (x < plat.x || x > plat.x + pw) continue;
      const topY = plat.y !== undefined ? plat.y : (groundY - (plat.relY || 0));
      if (!Number.isFinite(topY)) continue;
      const thick = plat.h ?? plat.height ?? plat.thickness ?? 24;
      const bottomY = topY + thick;
      if (bottomY < y - 6) {
        const dist = y - bottomY;
        if (dist < clearance) clearance = dist;
      }
    }
  }

  // 3. Bezposrednie sprawdzenie prostokatnych przeszkod obs (gdy raycastFn pominie reczne pudelka)
  if (Array.isArray(obs)) {
    for (let i = 0; i < obs.length; i++) {
      const o = obs[i];
      if (!o || o.destroyed || o.intact === false) continue;
      const ow = o.w ?? o.width ?? 0;
      const oh = o.h ?? o.height ?? 0;
      if (ow <= 0 || oh <= 0) continue;
      if (x < o.x || x > o.x + ow) continue;
      const bottomY = o.y + oh;
      if (bottomY < y - 6) {
        const dist = y - bottomY;
        if (dist < clearance) clearance = dist;
      }
    }
  }

  return Math.max(12, Math.min(maxProbe, clearance));
}

/**
 * Dodaje spadajaca grawitacyjnie krople plonacego paliwa do prealokowanej puli (0 alokacji).
 */
export function spawnFireEdgeDrip(x, y, vx, vy, shooter, team, fuel = 0.75, inheritedLife = 110, generation = 1) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (generation > 2 || (Number.isFinite(inheritedLife) && inheritedLife <= 16)) return null;

  let slot = null;
  for (let i = 0; i < MAX_FIRE_DRIPS; i++) {
    const idx = (_dripCursor + i) % MAX_FIRE_DRIPS;
    if (!_dripPool[idx].active) {
      slot = _dripPool[idx];
      _dripCursor = (idx + 1) % MAX_FIRE_DRIPS;
      break;
    }
  }
  if (!slot) {
    slot = _dripPool[_dripCursor];
    _dripCursor = (_dripCursor + 1) % MAX_FIRE_DRIPS;
  }

  slot.active = true;
  slot.x = x;
  slot.y = y;
  slot.prevX = x;
  slot.prevY = y;
  slot.vx = Number.isFinite(vx) ? vx : 0;
  slot.vy = Number.isFinite(vy) ? vy : 0.8;
  slot.life = 54 + Math.floor(Math.random() * 34);
  slot.maxLife = slot.life;
  slot.fuel = Math.max(0.35, Math.min(1.5, Number.isFinite(fuel) ? fuel : 0.75));
  slot.radius = 2.0 + Math.min(1.8, slot.fuel * 1.1);
  slot.shooter = shooter || null;
  slot.team = team || null;
  slot.generation = generation;
  slot.inheritedLife = Number.isFinite(inheritedLife) ? inheritedLife : 100;
  slot.bounces = 0;
  return slot;
}

/**
 * Dodaje kleb dymu do prealokowanej puli (0 alokacji).
 */
export function emitFireSmoke(x, y, vx, vy, radius, ceilingY = -Infinity, warmTint = 0.35) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  let slot = null;
  for (let i = 0; i < MAX_FIRE_SMOKE; i++) {
    const idx = (_smokeCursor + i) % MAX_FIRE_SMOKE;
    if (!_smokePool[idx].active) {
      slot = _smokePool[idx];
      _smokeCursor = (idx + 1) % MAX_FIRE_SMOKE;
      break;
    }
  }
  if (!slot) {
    slot = _smokePool[_smokeCursor];
    _smokeCursor = (_smokeCursor + 1) % MAX_FIRE_SMOKE;
  }
  slot.active = true;
  slot.x = x;
  slot.y = y;
  slot.vx = Number.isFinite(vx) ? vx : 0;
  slot.vy = Number.isFinite(vy) ? vy : -0.65;
  slot.r = Math.max(3.5, Number.isFinite(radius) ? radius : 5.5);
  slot.maxR = slot.r * (2.3 + Math.random() * 0.9);
  slot.life = 46 + Math.floor(Math.random() * 34);
  slot.maxLife = slot.life;
  slot.baseAlpha = 0.22 + Math.random() * 0.14;
  slot.ceilingY = Number.isFinite(ceilingY) ? ceilingY : -Infinity;
  slot.spreadDir = (Math.abs(slot.vx) > 0.12) ? (slot.vx > 0 ? 1 : -1) : (Math.random() < 0.5 ? -1 : 1);
  slot.warmTint = warmTint;
}

/**
 * Dodaje unoszaca sie iskre do prealokowanej puli (0 alokacji).
 */
export function emitFireEmber(x, y, vx, vy, ceilingY = -Infinity, hot = 1) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  let slot = null;
  for (let i = 0; i < MAX_FIRE_EMBERS; i++) {
    const idx = (_emberCursor + i) % MAX_FIRE_EMBERS;
    if (!_emberPool[idx].active) {
      slot = _emberPool[idx];
      _emberCursor = (idx + 1) % MAX_FIRE_EMBERS;
      break;
    }
  }
  if (!slot) {
    slot = _emberPool[_emberCursor];
    _emberCursor = (_emberCursor + 1) % MAX_FIRE_EMBERS;
  }
  slot.active = true;
  slot.x = x;
  slot.y = y;
  slot.vx = Number.isFinite(vx) ? vx : (Math.random() - 0.5) * 0.9;
  slot.vy = Number.isFinite(vy) ? vy : (-0.9 - Math.random() * 1.1);
  slot.life = 28 + Math.floor(Math.random() * 34);
  slot.maxLife = slot.life;
  slot.size = 1.0 + Math.random() * 1.1;
  slot.phase = Math.random() * 6.283;
  slot.hot = hot;
  slot.ceilingY = Number.isFinite(ceilingY) ? ceilingY : -Infinity;
}

/**
 * Dodaje slad spalenizny / gasnacego zaru na powierzchni (0 alokacji).
 */
export function spawnFireScorch(x, y, leftX, rightX, angle = 0) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const spanL = Number.isFinite(leftX) ? leftX : (x - 16);
  const spanR = Number.isFinite(rightX) ? rightX : (x + 16);
  if (spanR - spanL < 4) return;

  // Odswiez istniejacy slad w poblizu zamiast mnozyc nakladki
  for (let i = 0; i < MAX_FIRE_SCORCH; i++) {
    const s = _scorchPool[i];
    if (!s.active) continue;
    if (Math.abs(s.x - x) < 20 && Math.abs(s.y - y) < 10) {
      s.leftX = Math.min(s.leftX, spanL);
      s.rightX = Math.max(s.rightX, spanR);
      s.life = Math.max(s.life, 180);
      s.maxLife = Math.max(s.maxLife, 180);
      s.emberGlow = 1.0;
      return;
    }
  }

  let slot = null;
  for (let i = 0; i < MAX_FIRE_SCORCH; i++) {
    const idx = (_scorchCursor + i) % MAX_FIRE_SCORCH;
    if (!_scorchPool[idx].active) {
      slot = _scorchPool[idx];
      _scorchCursor = (idx + 1) % MAX_FIRE_SCORCH;
      break;
    }
  }
  if (!slot) {
    slot = _scorchPool[_scorchCursor];
    _scorchCursor = (_scorchCursor + 1) % MAX_FIRE_SCORCH;
  }

  slot.active = true;
  slot.x = x;
  slot.y = y;
  slot.leftX = spanL;
  slot.rightX = spanR;
  slot.angle = Number.isFinite(angle) ? angle : 0;
  slot.life = 210;
  slot.maxLife = 210;
  slot.emberGlow = 1.0;
}

/**
 * Rejestruje krotki podmuch od bliskiej eksplozji (granat, beczka, RPG, Molotow).
 */
export function triggerFireBlastWake(x, y, radius = 180, strength = 18) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  let slot = null;
  for (let i = 0; i < MAX_FIRE_WAKES; i++) {
    const idx = (_wakeCursor + i) % MAX_FIRE_WAKES;
    if (!_wakePool[idx].active) {
      slot = _wakePool[idx];
      _wakeCursor = (idx + 1) % MAX_FIRE_WAKES;
      break;
    }
  }
  if (!slot) {
    slot = _wakePool[_wakeCursor];
    _wakeCursor = (_wakeCursor + 1) % MAX_FIRE_WAKES;
  }
  slot.active = true;
  slot.x = x;
  slot.y = y;
  slot.radius = Math.max(60, Number.isFinite(radius) ? radius : 180);
  slot.strength = Math.max(4, Math.min(34, Number.isFinite(strength) ? strength : 18));
  slot.life = 14;
  slot.maxLife = 14;
}

/**
 * Aktualizuje wektor przechylu (sway / windVx) aktywnych ognisk w reakcji na:
 * - przebiegajace / skaczace postacie,
 * - odrzut jetpacka / turbo / rocket dasha,
 * - bliskie eksplozje z _wakePool.
 * Zero alokacji.
 */
export function applyFireWake(fires, combatants) {
  if (!Array.isArray(fires) || fires.length === 0) {
    for (let w = 0; w < MAX_FIRE_WAKES; w++) {
      if (_wakePool[w].active) {
        _wakePool[w].life--;
        if (_wakePool[w].life <= 0) _wakePool[w].active = false;
      }
    }
    return;
  }

  const hasTargets = Array.isArray(combatants) && combatants.length > 0;

  for (let i = 0; i < fires.length; i++) {
    const f = fires[i];
    if (!f || f.dead) continue;

    let windVx = Number.isFinite(f.windVx) ? f.windVx : 0;
    let sway = Number.isFinite(f.sway) ? f.sway : 0;
    let wakeStir = Number.isFinite(f.wakeStir) ? f.wakeStir : 0;

    // Naturalne wygaszanie podmuchu
    windVx *= 0.87;
    wakeStir *= 0.90;
    if (Math.abs(windVx) < 0.02) windVx = 0;
    if (wakeStir < 0.01) wakeStir = 0;

    const fx = f.x;
    const fy = f.y;
    const fHalf = (f.width || 32) * 0.5;
    const ceilY = Number.isFinite(f.ceilingY) ? f.ceilingY : -Infinity;

    // 1. Reakcja na ruch postaci i ciag jetpacka/turbo
    if (hasTargets) {
      for (let j = 0; j < combatants.length; j++) {
        const ch = combatants[j];
        if (!ch || ch.isDead) continue;
        const chW = ch.w || 24;
        const chH = ch.h || 70;
        const chCx = ch.x + chW * 0.5;
        const chFeetY = ch.y + chH;
        const dx = fx - chCx;
        const dy = fy - chFeetY;

        const isJet = !!(
          ch.isJetpacking ||
          ch.jetpackActive ||
          ch.jetpackThrusting ||
          ch.turboActive ||
          ch.isTurboFlying ||
          ch.isDashing ||
          (ch.rocketDashTimer && ch.rocketDashTimer > 0) ||
          (ch.jetpackFuel !== undefined && !ch.onGround && (ch.vy || 0) < -2.4)
        );

        const maxDistX = fHalf + (isJet ? 125 : 88);
        if (Math.abs(dx) > maxDistX) continue;
        if (dy < -42 || dy > (isJet ? 155 : 75)) continue;

        const proxX = 1.0 - Math.abs(dx) / maxDistX;
        const proxY = 1.0 - Math.max(0, Math.abs(dy) - 18) / (isJet ? 140 : 70);
        const prox = proxX * Math.max(0.15, proxY);
        if (prox <= 0.02) continue;

        const cvx = Number.isFinite(ch.vx) ? ch.vx : 0;
        if (Math.abs(cvx) > 0.8) {
          windVx += cvx * 0.58 * prox;
          wakeStir = Math.min(1.0, wakeStir + Math.min(0.65, Math.abs(cvx) * 0.08 * prox));
        }

        if (isJet) {
          // Odrzut jetpacka rozdmuchuje plomienie na zewnatrz od dyszy i porywa iskry
          const pushDir = Math.abs(dx) > 4 ? (dx > 0 ? 1 : -1) : (cvx >= 0 ? 1 : -1);
          windVx += (pushDir * 5.2 + cvx * 0.45) * prox;
          wakeStir = Math.min(1.0, wakeStir + 0.55 * prox);
          if (Math.random() < 0.42 * prox) {
            emitFireEmber(
              fx + (Math.random() - 0.5) * fHalf,
              fy - 6 - Math.random() * 14,
              pushDir * (1.8 + Math.random() * 2.2) + cvx * 0.25,
              -1.6 - Math.random() * 1.8,
              ceilY,
              1
            );
          }
        } else if (Math.abs(cvx) > 2.8 && Math.random() < 0.22 * prox) {
          emitFireEmber(
            fx + (Math.random() - 0.5) * fHalf,
            fy - 5 - Math.random() * 10,
            cvx * 0.35 + (Math.random() - 0.5) * 0.8,
            -1.2 - Math.random() * 1.4,
            ceilY,
            1
          );
        }
      }
    }

    // 2. Reakcja na pobliskie eksplozje z _wakePool
    for (let w = 0; w < MAX_FIRE_WAKES; w++) {
      const wk = _wakePool[w];
      if (!wk.active) continue;
      const dx = fx - wk.x;
      const dy = fy - wk.y;
      const dist = Math.hypot(dx, dy);
      if (dist > wk.radius) continue;
      const falloff = (1.0 - dist / wk.radius) * (wk.life / wk.maxLife);
      const dir = Math.abs(dx) > 3 ? (dx > 0 ? 1 : -1) : (Math.sin(f.seed || 1) >= 0 ? 1 : -1);
      windVx += dir * wk.strength * 0.42 * falloff;
      wakeStir = Math.min(1.0, wakeStir + 0.7 * falloff);
      if (wk.life >= wk.maxLife - 2 && Math.random() < 0.55) {
        emitFireEmber(
          fx + (Math.random() - 0.5) * fHalf,
          fy - 8 - Math.random() * 14,
          dir * (2.2 + Math.random() * 2.6),
          -1.8 - Math.random() * 2.0,
          ceilY,
          1
        );
      }
    }

    // Limit bezpieczenstwa i plynne podazanie sway za windVx
    if (windVx > 24) windVx = 24;
    else if (windVx < -24) windVx = -24;
    sway += (windVx - sway) * 0.28;
    if (Math.abs(sway) < 0.02 && windVx === 0) sway = 0;

    f.windVx = windVx;
    f.sway = sway;
    f.wakeStir = wakeStir;
  }

  for (let w = 0; w < MAX_FIRE_WAKES; w++) {
    if (_wakePool[w].active) {
      _wakePool[w].life--;
      if (_wakePool[w].life <= 0) _wakePool[w].active = false;
    }
  }
}

/**
 * Aktualizuje wszystkie pule efektow ognia (krople grawitacyjne, dym, iskry, spalenizne).
 * Zero alokacji.
 */
export function updateFireVisualPools(
  groundY,
  platforms,
  obs,
  arena,
  raycastFn,
  polySegFn,
  polyCircleFn,
  getSurfInfoFn,
  getRiverYFn,
  onDripIgniteSurface
) {
  const arenaId = arena?.id || null;
  const isA1 = (arenaId === 'arena-1');
  const isA2 = (arenaId === 'arena-2');
  const isA3 = (arenaId === 'arena-3');
  const acidY = isA2
    ? ((typeof arena?.acidSurge?.currentY === 'number') ? arena.acidSurge.currentY : (arena?.hazardZoneY ?? 2400))
    : Infinity;
  const abyssY = isA1 ? (arena?.abyssDeathY ?? 3960) : Infinity;

  // 1. Grawitacyjne krople paliwa z krawedzi
  for (let i = 0; i < MAX_FIRE_DRIPS; i++) {
    const d = _dripPool[i];
    if (!d.active) continue;

    d.prevX = d.x;
    d.prevY = d.y;
    d.vy += 0.34;
    d.vx *= 0.99;
    d.x += d.vx;
    d.y += d.vy;
    d.life--;

    if (d.life <= 0 || !Number.isFinite(d.x) || !Number.isFinite(d.y)) {
      d.active = false;
      continue;
    }
    if (isA1 && d.y >= abyssY) { d.active = false; continue; }
    if (isA2 && d.y >= acidY) { d.active = false; continue; }
    if (isA3 && typeof getRiverYFn === 'function') {
      const inRiver = (d.x >= 1650 && d.x <= 2750);
      const terrY = getRiverYFn(d.x);
      if ((inRiver && d.y >= 1305) || (!inRiver && terrY >= 1345 && d.y >= 1345)) {
        d.active = false;
        continue;
      }
    }

    let hitX = 0;
    let hitY = 0;
    let hitNx = 0;
    let hitNy = -1;
    let hasHit = false;

    if (typeof raycastFn === 'function') {
      const rHit = raycastFn(d.prevX, d.prevY, d.x, d.y, groundY, obs || null, null);
      if (rHit && rHit.hit) {
        hasHit = true;
        hitX = rHit.x;
        hitY = rHit.y;
        hitNx = rHit.nx || 0;
        hitNy = rHit.ny !== undefined ? rHit.ny : -1;
      }
    }

    if (!hasHit && Array.isArray(platforms)) {
      for (let pi = 0; pi < platforms.length; pi++) {
        const plat = platforms[pi];
        if (!plat || plat.intact === false || plat.destroyed || plat.solid === false || plat.isPlatform === false || plat.type === 'water') {
          continue;
        }
        if (plat.ignoreProjectiles || plat.passThroughBullets || plat.isVine) continue;

        if (plat.isClosedPolygon || (Array.isArray(plat.polygon) && plat.polygon.length >= 3)) {
          if (Array.isArray(plat.polygon) && plat.polygon.length >= 3 && typeof polySegFn === 'function') {
            const ph = polySegFn(d.prevX, d.prevY, d.x, d.y, plat.polygon, plat._polyBounds || null, _polyHitScratch)
              || (typeof polyCircleFn === 'function'
                ? polyCircleFn(d.x, d.y, 2.5, plat.polygon, plat._polyBounds || null, _polyHitScratch)
                : null);
            if (ph) {
              hasHit = true;
              hitX = ph.hitX;
              hitY = ph.hitY;
              hitNx = ph.nx;
              hitNy = ph.ny;
              break;
            }
          }
          continue;
        }

        const pw = plat.w ?? plat.width ?? 0;
        if (d.x >= plat.x && d.x <= plat.x + pw) {
          const isSloped = !!(plat.isSlope || (Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2));
          const surf = (isSloped && typeof getSurfInfoFn === 'function') ? getSurfInfoFn(plat, d.x, groundY) : null;
          const topY = surf ? surf.surfaceY : (plat.y !== undefined ? plat.y : (groundY - (plat.relY || 0)));
          if (d.vy > 0 && d.prevY <= topY + 6 && d.y >= topY - 2) {
            hasHit = true;
            hitX = d.x;
            hitY = topY;
            hitNx = surf ? (surf.nx || 0) : 0;
            hitNy = surf ? (surf.ny !== undefined ? surf.ny : -1) : -1;
            break;
          }
        }
      }
    }

    if (!hasHit) {
      if (isA3 && typeof getRiverYFn === 'function') {
        const ty = getRiverYFn(d.x);
        if (d.y >= ty && ty < 1300) {
          hasHit = true;
          hitX = d.x;
          hitY = ty;
          const sl = (getRiverYFn(d.x + 4) - getRiverYFn(d.x - 4)) / 8;
          const slLen = Math.hypot(sl, 1);
          hitNx = sl / slLen;
          hitNy = -1 / slLen;
        }
      } else if (!isA1 && !isA2 && Number.isFinite(groundY) && d.y >= groundY) {
        hasHit = true;
        hitX = d.x;
        hitY = groundY;
        hitNx = 0;
        hitNy = -1;
      }
    }

    if (hasHit) {
      if (isWalkableFireNormal(hitNx, hitNy)) {
        // Zapal nizsza polke (bez pionowych paskow!)
        if (typeof onDripIgniteSurface === 'function' && d.inheritedLife > 16 && d.generation <= 2) {
          onDripIgniteSurface(hitX, hitY, hitNx, hitNy, d);
        }
        emitFireEmber(hitX, hitY - 3, (Math.random() - 0.5) * 1.4, -1.2 - Math.random() * 1.0, -Infinity, 1);
        d.active = false;
      } else {
        // Pionowa sciana lub sufit: kropla nie przykleja sie, tylko spada grawitacyjnie dalej
        d.bounces++;
        if (d.bounces >= 2 || d.fuel < 0.25) {
          emitFireEmber(hitX, hitY, hitNx * 0.8, -0.6, -Infinity, 0);
          d.active = false;
        } else {
          d.x = hitX + hitNx * 2.5;
          d.y = hitY + (hitNy > 0.4 ? 2.5 : 1.0);
          d.vx = hitNx * (0.35 + Math.random() * 0.45);
          d.vy = Math.max(1.1, d.vy * 0.45);
          d.fuel *= 0.65;
          d.life = Math.min(d.life, 28);
        }
      }
    }
  }

  // 2. Dym unoszacy sie i rozplywajacy wzdloz sufitu
  for (let i = 0; i < MAX_FIRE_SMOKE; i++) {
    const s = _smokePool[i];
    if (!s.active) continue;
    s.life--;
    if (s.life <= 0) {
      s.active = false;
      continue;
    }
    const prog = 1.0 - (s.life / s.maxLife);
    s.x += s.vx;
    s.y += s.vy;
    s.vx *= 0.975;
    s.vy = Math.max(-1.05, s.vy - 0.008);
    s.r += (s.maxR - s.r) * 0.032;

    if (Number.isFinite(s.ceilingY) && (s.y - s.r * 0.55) <= s.ceilingY) {
      s.y = s.ceilingY + s.r * 0.55;
      s.vy = 0;
      s.vx += s.spreadDir * 0.10;
      if (s.vx > 1.8) s.vx = 1.8;
      else if (s.vx < -1.8) s.vx = -1.8;
    } else {
      s.vx += Math.sin(prog * 6.0 + i * 1.7) * 0.025;
    }
  }

  // 3. Iskry z wyporem i falowaniem na boki
  for (let i = 0; i < MAX_FIRE_EMBERS; i++) {
    const e = _emberPool[i];
    if (!e.active) continue;
    e.life--;
    if (e.life <= 0) {
      e.active = false;
      continue;
    }
    e.phase += 0.24;
    e.x += e.vx + Math.sin(e.phase) * 0.32;
    e.y += e.vy;
    e.vx *= 0.96;
    e.vy = Math.max(-2.2, e.vy - 0.015);
    if (Number.isFinite(e.ceilingY) && e.y <= e.ceilingY + 2) {
      e.y = e.ceilingY + 2;
      e.vy = 0;
      e.vx += (e.vx >= 0 ? 0.14 : -0.14);
    }
  }

  // 4. Slady spalenizny / dogasajacego zaru
  for (let i = 0; i < MAX_FIRE_SCORCH; i++) {
    const sc = _scorchPool[i];
    if (!sc.active) continue;
    sc.life--;
    sc.emberGlow *= 0.955;
    if (sc.life <= 0) {
      sc.active = false;
    }
  }
}

/**
 * Probkuje bazowa wysokosc podloza dla punktu wx wewnatrz klastra ognia (bez skokow nad przepascia).
 */
