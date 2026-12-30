// =========================================================================
// ARENAS/ARENA4/FLAKFX.JS - PULE HE-FLAK I GEOMETRIA ODCINKA DLA P-01 ODLAMEK
// Czysty modul-lisc (0 importow, 0 cykli DAG). ZERO alokacji w petli.
// ZERO EMOJIS.
// =========================================================================

export const MAX_FLAK_BLASTS = 24;
export const MAX_FLAK_PARTICLES = 160;

export const segHitScratch = { qx: 0, qy: 0, distSq: Infinity, hit: false };

let _flakRandState = 1337;
let _flakBlastCursor = 0;
let _flakParticleCursor = 0;
let _p01VentAccum = 0;

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

export function nextFlakRand() {
  _flakRandState = (_flakRandState * 1664525 + 1013904223) >>> 0;
  return _flakRandState / 4294967296;
}

export const orbitalFlakBlasts = new Array(MAX_FLAK_BLASTS);
for (let i = 0; i < MAX_FLAK_BLASTS; i++) {
  orbitalFlakBlasts[i] = {
    active: false,
    x: 0,
    y: 0,
    life: 0,
    maxLife: 0.30,
    radius: 96,
    isAirburst: false,
    nx: 0,
    ny: -1
  };
}

export const orbitalFlakParticles = new Array(MAX_FLAK_PARTICLES);
for (let i = 0; i < MAX_FLAK_PARTICLES; i++) {
  orbitalFlakParticles[i] = {
    active: false,
    kind: 0, // 0 = iskra/odlamek, 1 = ciemny dym flak, 2 = dymek/para z lufy
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 2,
    life: 0,
    maxLife: 0.35,
    color: '#fbbf24',
    drag: 0.94
  };
}

/**
 * Test przeciecia odcinka (slab method) z AABB + najblizszy punkt (pod airburst flak).
 * Eliminuje tunelowanie szybkich pociskow P-01 (44 px/kl.). ZERO alokacji.
 */
export function closestPointOnSegmentToBox(x1, y1, x2, y2, minX, minY, maxX, maxY, out) {
  const dx = x2 - x1;
  const dy = y2 - y1;

  let tMin = 0;
  let tMax = 1;
  if (Math.abs(dx) < 1e-6) {
    if (x1 < minX || x1 > maxX) tMin = 2;
  } else {
    const invDx = 1 / dx;
    let t1 = (minX - x1) * invDx;
    let t2 = (maxX - x1) * invDx;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
  }
  if (tMin <= tMax) {
    if (Math.abs(dy) < 1e-6) {
      if (y1 < minY || y1 > maxY) tMin = 2;
    } else {
      const invDy = 1 / dy;
      let t1 = (minY - y1) * invDy;
      let t2 = (maxY - y1) * invDy;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tMin) tMin = t1;
      if (t2 < tMax) tMax = t2;
    }
  }
  if (tMin <= tMax) {
    out.qx = x1 + dx * tMin;
    out.qy = y1 + dy * tMin;
    out.distSq = 0;
    out.hit = true;
    return out;
  }

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const lenSq = dx * dx + dy * dy;
  const bestT = lenSq > 1e-6 ? clamp(((cx - x1) * dx + (cy - y1) * dy) / lenSq, 0, 1) : 0;
  let bestQx = x1 + dx * bestT;
  let bestQy = y1 + dy * bestT;
  let clx = clamp(bestQx, minX, maxX);
  let cly = clamp(bestQy, minY, maxY);
  let bestDistSq = (bestQx - clx) * (bestQx - clx) + (bestQy - cly) * (bestQy - cly);

  clx = clamp(x1, minX, maxX);
  cly = clamp(y1, minY, maxY);
  const d0Sq = (x1 - clx) * (x1 - clx) + (y1 - cly) * (y1 - cly);
  if (d0Sq < bestDistSq) { bestDistSq = d0Sq; bestQx = x1; bestQy = y1; }

  clx = clamp(x2, minX, maxX);
  cly = clamp(y2, minY, maxY);
  const d1Sq = (x2 - clx) * (x2 - clx) + (y2 - cly) * (y2 - cly);
  if (d1Sq < bestDistSq) { bestDistSq = d1Sq; bestQx = x2; bestQy = y2; }

  out.qx = bestQx;
  out.qy = bestQy;
  out.distSq = bestDistSq;
  out.hit = false;
  return out;
}

export function spawnFlakParticle(kind, x, y, vx, vy, size, maxLife, color, drag) {
  const slot = orbitalFlakParticles[_flakParticleCursor];
  _flakParticleCursor = (_flakParticleCursor + 1) % MAX_FLAK_PARTICLES;
  slot.active = true;
  slot.kind = kind;
  slot.x = x;
  slot.y = y;
  slot.vx = vx;
  slot.vy = vy;
  slot.size = size;
  slot.life = maxLife;
  slot.maxLife = maxLife;
  slot.color = color;
  slot.drag = drag;
}

export function spawnFlakBlast(x, y, radius, isAirburst, nx, ny) {
  const b = orbitalFlakBlasts[_flakBlastCursor];
  _flakBlastCursor = (_flakBlastCursor + 1) % MAX_FLAK_BLASTS;
  b.active = true;
  b.x = x;
  b.y = y;
  b.life = isAirburst ? 0.28 : 0.34;
  b.maxLife = b.life;
  b.radius = radius;
  b.isAirburst = !!isAirburst;
  b.nx = nx;
  b.ny = ny;

  const sparkCount = isAirburst ? 12 : 10;
  const baseAngle = (!isAirburst && (nx !== 0 || ny !== 0)) ? Math.atan2(ny, nx) : 0;
  for (let i = 0; i < sparkCount; i++) {
    const spread = isAirburst
      ? (i / sparkCount) * Math.PI * 2 + (nextFlakRand() - 0.5) * 0.45
      : baseAngle + (nextFlakRand() - 0.5) * 2.15;
    const spd = 210 + nextFlakRand() * 440;
    const col = i % 3 === 0 ? '#fffbe6' : (i % 3 === 1 ? '#fbbf24' : '#f97316');
    spawnFlakParticle(0, x, y, Math.cos(spread) * spd, Math.sin(spread) * spd, 2.2 + nextFlakRand() * 2.4, 0.16 + nextFlakRand() * 0.18, col, 0.92);
  }

  const smokeCount = isAirburst ? 6 : 5;
  for (let i = 0; i < smokeCount; i++) {
    const ang = (i / smokeCount) * Math.PI * 2 + (nextFlakRand() - 0.5) * 0.6;
    const spd = 28 + nextFlakRand() * 72;
    const col = i % 2 === 0 ? '#1c1917' : '#334155';
    spawnFlakParticle(
      1,
      x + Math.cos(ang) * 6,
      y + Math.sin(ang) * 6,
      Math.cos(ang) * spd + (isAirburst ? 0 : nx * 42),
      Math.sin(ang) * spd + (isAirburst ? 0 : ny * 42),
      10 + nextFlakRand() * 11,
      0.42 + nextFlakRand() * 0.28,
      col,
      0.91
    );
  }
}

export function spawnMuzzleSmokePuffs(mx, my, cosA, sinA) {
  const px = -sinA;
  const py = cosA;
  for (let i = 0; i < 3; i++) {
    const side = i === 0 ? -1 : (i === 1 ? 1 : (nextFlakRand() < 0.5 ? -0.45 : 0.45));
    const fwdSpd = i === 2 ? (120 + nextFlakRand() * 65) : (18 + nextFlakRand() * 32);
    const sideSpd = side * (85 + nextFlakRand() * 55);
    spawnFlakParticle(
      2,
      mx - cosA * 4 + px * side * 6,
      my - sinA * 4 + py * side * 6,
      cosA * fwdSpd + px * sideSpd,
      sinA * fwdSpd + py * sideSpd,
      6 + nextFlakRand() * 5,
      0.24 + nextFlakRand() * 0.14,
      i === 2 ? '#a8a29e' : '#57534e',
      0.88
    );
  }
}

export function stepFlakFx(safeDt, stepScale) {
  for (let i = 0; i < MAX_FLAK_BLASTS; i++) {
    const fb = orbitalFlakBlasts[i];
    if (!fb.active) continue;
    fb.life -= safeDt;
    if (fb.life <= 0) fb.active = false;
  }

  for (let i = 0; i < MAX_FLAK_PARTICLES; i++) {
    const fp = orbitalFlakParticles[i];
    if (!fp.active) continue;
    fp.life -= safeDt;
    if (fp.life <= 0) { fp.active = false; continue; }
    fp.x += fp.vx * safeDt;
    fp.y += fp.vy * safeDt;
    const d = Math.pow(fp.drag, stepScale);
    fp.vx *= d;
    fp.vy *= d;
  }
}

export function tickP01BarrelVentSteam(safeDt, p1) {
  _p01VentAccum += safeDt;
  if (_p01VentAccum < 0.085) return;
  _p01VentAccum = 0;
  if (!p1 || !p1.def || !p1.def.turret || p1.def.turret.type !== 'TWIN_AUTOCANNON' || p1.muzzleFlashTimer > 0) return;

  const hL = p1.barrelHeatL || 0;
  const hR = p1.barrelHeatR || 0;
  if (hL <= 0.30 && hR <= 0.30) return;

  const tDef = p1.def.turret;
  const mLen = (tDef.muzzleOffset && tDef.muzzleOffset.x) || tDef.barrelLen || 307;
  const sp = tDef.barrelSpacing || 30;
  const ca = Math.cos(p1.turretWorldAngle);
  const sa = Math.sin(p1.turretWorldAngle);
  if (hL > 0.30 && nextFlakRand() < hL * 0.65) {
    const sx = p1.turretX + ca * (mLen - (p1.recoilL || 0)) + sa * sp;
    const sy = p1.turretY + sa * (mLen - (p1.recoilL || 0)) - ca * sp;
    spawnFlakParticle(2, sx, sy, ca * 18 + (nextFlakRand() - 0.5) * 16, sa * 18 - 22, 4.5 + hL * 4, 0.45 + nextFlakRand() * 0.25, '#94a3b8', 0.94);
  }
  if (hR > 0.30 && nextFlakRand() < hR * 0.65) {
    const sx = p1.turretX + ca * (mLen - (p1.recoilR || 0)) - sa * sp;
    const sy = p1.turretY + sa * (mLen - (p1.recoilR || 0)) + ca * sp;
    spawnFlakParticle(2, sx, sy, ca * 18 + (nextFlakRand() - 0.5) * 16, sa * 18 - 22, 4.5 + hR * 4, 0.45 + nextFlakRand() * 0.25, '#94a3b8', 0.94);
  }
}

export function resetFlakFx() {
  for (let i = 0; i < MAX_FLAK_BLASTS; i++) {
    orbitalFlakBlasts[i].active = false;
  }
  for (let i = 0; i < MAX_FLAK_PARTICLES; i++) {
    orbitalFlakParticles[i].active = false;
  }
  _flakBlastCursor = 0;
  _flakParticleCursor = 0;
  _p01VentAccum = 0;
}
